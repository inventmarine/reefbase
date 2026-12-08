#!/usr/bin/env python3
"""ReefBase bulk image generator with an automatic realtime/batch switch.

Give it a manifest of jobs (one subject each). It counts the total images and picks the route:
  - 10 images or fewer  -> the realtime generateContent API (same as generate.py), returned in seconds.
  - more than 10 images -> the Gemini Batch API: ~50 % of the realtime price, runs asynchronously
    (usually minutes, up to 24 h), one job per model. The switch is announced on stderr; it is never asked.

Each image is saved exactly like generate.py: cand-NN.webp + .json in the job's out dir, and the full prompt
is logged to REEFBASE_PRIVATE_DIR/generation-log/<id>/runs.jsonl when that env var is set.

Manifest: JSON list, or JSONL (one object per line). Each job:
  {"subject": "path/to/subject.json",      # or an inline subject object
   "out": "path/to/out-dir",               # required
   "style": "catalog-hero",                # optional, default catalog-hero
   "style_ref": ["..."], "subject_ref": ["..."],   # optional, up to 3 each
   "n": 1,                                  # optional candidates, default 1
   "note": "", "model": "<id>", "size": "2K"}       # optional overrides

Usage:
  python3 tools/photo/batchgen.py --manifest jobs.jsonl
  python3 tools/photo/batchgen.py --manifest jobs.jsonl --dry-run        # just print the routing decision
  python3 tools/photo/batchgen.py --manifest jobs.jsonl --force-batch    # or --force-realtime
  --threshold N  images strictly greater than N go to batch (default 10)
  --resume batches/...   poll a batch this manifest already created (after an interrupted run) instead of paying again

Key: GEMINI_API_KEY. Default model: gemini-nano-banana-2.1 (ReefBase default).
"""
import argparse, json, os, sys, time, urllib.error, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import generate as g

API = 'https://generativelanguage.googleapis.com/v1beta'
POLL_FIRST, POLL_MAX = 8, 30


def load_manifest(path):
    raw = open(path).read().strip()
    if raw[:1] == '[':
        return json.loads(raw)
    return [json.loads(l) for l in raw.splitlines() if l.strip()]


def build(job):
    """Resolve one manifest job into everything needed to render its candidates."""
    subject, meta, style_text, prompt, parts, refs, sr, ur = g.prep(
        job['subject'], job.get('style', 'catalog-hero'), job.get('style_ref', []), job.get('subject_ref', []), job.get('note', ''))
    return {
        'job': job, 'subject': subject, 'meta': meta, 'prompt': prompt, 'parts': parts, 'refs': refs,
        'sr': sr, 'ur': ur, 'out': job['out'], 'style': job.get('style', 'catalog-hero'),
        'model': job.get('model', g.MODEL), 'size': job.get('size') or meta.get('size', '2K'),
        'aspect': meta.get('aspect', '1:1'), 'n': int(job.get('n', 1)),
    }


def units(builts):
    """Flatten jobs into one record per image, giving each a unique cand index. Jobs that share an out
    folder keep counting up from where the folder already is, so they never overwrite each other."""
    nxt, out = {}, []
    for b in builts:
        o = b['out']
        if o not in nxt: nxt[o] = g.next_index(o)
        for _ in range(b['n']):
            idx = nxt[o]; nxt[o] += 1
            out.append({**b, 'idx': idx, 'key': f'{o}:{idx}'})
    return out


def save_unit(u, raw):
    path, info = g.save_candidate(raw, u['out'], u['idx'], u['meta'], u['model'], u['size'],
                                  u['prompt'], u['refs'], u['subject'], u['style'], u['sr'], u['ur'])
    return path, info


def run_realtime(key, us):
    for u in us:
        raw = g.call(key, u['model'], u['parts'], u['aspect'], u['size'])
        path, info = save_unit(u, raw)
        print(json.dumps({'route': 'realtime', 'file': path, **info}))


def _post(url, key, body):
    req = urllib.request.Request(url, data=json.dumps(body).encode(),
                                 headers={'Content-Type': 'application/json', 'x-goog-api-key': key})
    with urllib.request.urlopen(req, timeout=300) as r:
        return json.load(r)


def _get(url, key):
    req = urllib.request.Request(url, headers={'x-goog-api-key': key})
    with urllib.request.urlopen(req, timeout=300) as r:
        return json.load(r)


def _get_retry(url, key, tries=8):
    """GET that rides out transient errors (5xx, 429, network): a hiccup while polling must not lose a paid batch."""
    for t in range(tries):
        try:
            return _get(url, key)
        except urllib.error.HTTPError as e:
            if e.code < 500 and e.code != 429 or t == tries - 1: raise
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            if t == tries - 1: raise
        time.sleep(min(300, 15 * 2 ** t))


def run_batch(key, us, resume=None):
    """One Batch API job per (model, size, aspect) group; poll each to completion and save in input order.
    resume: the name of a batch already created for this manifest (batches/...), polled instead of creating a new one."""
    groups = {}
    for u in us:
        groups.setdefault((u['model'], u['size'], u['aspect']), []).append(u)
    for (model, size, aspect), gus in groups.items():
        if resume:
            if len(groups) > 1: sys.exit('--resume needs a manifest with a single model/size/aspect group')
            name = resume
            print(f'   resuming {name} ({len(gus)} image(s)); polling...', file=sys.stderr)
        else:
            name = None
        reqs = [{'request': g.request_body(u['parts'], aspect, size), 'metadata': {'key': u['key']}} for u in gus]
        body = {'batch': {'display_name': f'reefbase-{int(time.time())}',
                          'input_config': {'requests': {'requests': reqs}}}}
        if not name:
            try:
                op = _post(f'{API}/models/{model}:batchGenerateContent', key, body)
            except urllib.error.HTTPError as e:
                sys.exit(f'batch create failed {e.code}: {e.read()[:400].decode(errors="replace")}')
            name = op['name']
            print(f'   batch {name} created for {model} ({len(gus)} image(s)); polling... (if interrupted: --resume {name})', file=sys.stderr)
        delay = POLL_FIRST
        while True:
            time.sleep(delay); delay = min(POLL_MAX, delay + 4)
            st = _get_retry(f'{API}/{name}', key)
            state = st.get('metadata', {}).get('state', '')
            if state in ('BATCH_STATE_SUCCEEDED', 'BATCH_STATE_FAILED', 'BATCH_STATE_CANCELLED', 'BATCH_STATE_EXPIRED'):
                break
            print(f'   {name}: {state}', file=sys.stderr)
        if state != 'BATCH_STATE_SUCCEEDED':
            sys.exit(f'batch {name} ended in {state}: {json.dumps(st)[:400]}')
        inl = st['response']['inlinedResponses']['inlinedResponses']
        by_key = {}
        for i, r in enumerate(inl):
            k = (r.get('metadata') or {}).get('key')
            by_key[k if k is not None else i] = r
        for i, u in enumerate(gus):
            r = by_key.get(u['key'], by_key.get(i, inl[i] if i < len(inl) else {}))
            if 'error' in r:
                print(json.dumps({'route': 'batch', 'out': u['out'], 'idx': u['idx'], 'error': r['error']})); continue
            raw = g.image_from_candidates(r.get('response', {}))
            if raw is None:
                print(json.dumps({'route': 'batch', 'out': u['out'], 'idx': u['idx'], 'error': 'no image in response'})); continue
            path, info = save_unit(u, raw)
            print(json.dumps({'route': 'batch', 'batch': name, 'file': path, **info}))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--manifest', required=True)
    ap.add_argument('--threshold', type=int, default=10, help='more than this many images uses the Batch API (default 10)')
    ap.add_argument('--force-batch', action='store_true'); ap.add_argument('--force-realtime', action='store_true')
    ap.add_argument('--dry-run', action='store_true', help='print the routing decision and exit')
    ap.add_argument('--resume', metavar='BATCH', help='poll an existing batch (batches/...) made from this manifest instead of creating one')
    a = ap.parse_args()
    builts = [build(j) for j in load_manifest(a.manifest)]
    us = units(builts)
    total = len(us)
    batch = (a.force_batch or total > a.threshold) and not a.force_realtime
    route = 'batch' if batch else 'realtime'
    msg = (f'{total} image(s) across {len(builts)} job(s) -> {route} route'
           + (f' (more than {a.threshold}; Batch API is ~50% cheaper and runs asynchronously)' if batch and not a.force_batch else ''))
    print(('⚡ Switching to Batch API: ' if batch and not a.force_batch else '-> ') + msg, file=sys.stderr)
    if a.dry_run:
        print(json.dumps({'route': route, 'total_images': total, 'jobs': len(builts),
                          'models': sorted({u['model'] for u in us})})); return
    key = os.environ.get('GEMINI_API_KEY') or sys.exit('GEMINI_API_KEY not set')
    if a.resume: run_batch(key, us, a.resume)
    else: (run_batch if batch else run_realtime)(key, us)


if __name__ == '__main__':
    main()
