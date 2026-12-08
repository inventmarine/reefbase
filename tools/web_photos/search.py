#!/usr/bin/env python3
"""Search Google Images (through SerpApi) for web-photo candidates.

For each species in the config: one search for "base", plus one per colour filter ("<colour> <colour_term>").
Raw responses are cached in OUT/<id>/raw/, so a re-run never spends a search twice; cached searches that are no
longer in the config still contribute their results.

Output  OUT/<id>/candidates.json  in the extract.js format (morph empty, query_morph = the colour searched),
        after dropping: duplicates, titles that name none of "match", and sources matching --exclude-names.

  SERP_API_KEY=... python3 tools/web_photos/search.py tools/web_photos/species.json --out DIR \
      [--only id,id] [--per-query 30] [--exclude-names FILE] [--dry-run]
"""
import argparse, json, os, re, sys, urllib.parse, urllib.request

TBN = re.compile(r'tbn:([A-Za-z0-9_-]+)')


def queries(sp):
    qs = [('', sp['base'])]
    for f in sp['filters'].split(','):
        fid, label = f.split(':', 1)
        if fid in sp.get('queries', {}):  # strain names and other filters with their own search
            qs.append((fid, sp['queries'][fid])); continue
        if fid == 'standard':  # the typical look: covered by the base search
            continue
        word = re.split(r'[ &]', label.strip())[0].lower()
        qs.append((fid, f'{word} {sp["colour_term"]}'))
    return qs


def serpapi(q, key):
    url = 'https://serpapi.com/search.json?' + urllib.parse.urlencode({'engine': 'google_images', 'q': q, 'hl': 'en', 'gl': 'us', 'api_key': key})
    with urllib.request.urlopen(url, timeout=90) as r:
        return json.load(r)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('config'); ap.add_argument('--out', required=True)
    ap.add_argument('--only', default=''); ap.add_argument('--per-query', type=int, default=30, help='top results kept per search')
    ap.add_argument('--exclude-names'); ap.add_argument('--dry-run', action='store_true')
    a = ap.parse_args()
    cfg = json.load(open(a.config))['species']
    if a.only:
        keep = set(a.only.split(',')); cfg = [s for s in cfg if s['id'] in keep]
    pats = [re.compile(l.strip(), re.I) for l in open(a.exclude_names) if l.strip() and not l.startswith('#')] if a.exclude_names else []
    key = os.environ.get('SERP_API_KEY')
    spent = 0
    for sp in cfg:
        raw_dir = os.path.join(a.out, sp['id'], 'raw'); os.makedirs(raw_dir, exist_ok=True)
        cands, seen, stats = [], set(), {'results': 0, 'dup': 0, 'title': 0, 'excluded': 0}
        match = [m.lower() for m in sp['match']]
        plan = [(m, q, os.path.join(raw_dir, re.sub(r'[^a-z0-9]+', '-', q.lower()).strip('-') + '.json')) for m, q in queries(sp)]
        planned = {p for _, _, p in plan}  # earlier searches no longer in the config still add their (free) results
        plan += [('', '', os.path.join(raw_dir, f)) for f in sorted(os.listdir(raw_dir)) if f.endswith('.json') and os.path.join(raw_dir, f) not in planned]
        for morph, q, path in plan:
            if not os.path.exists(path):
                if a.dry_run:
                    print('  would search:', q); spent += 1; continue
                if not key: sys.exit('SERP_API_KEY not set')
                data = serpapi(q, key); spent += 1
                json.dump(data, open(path, 'w'))
            data = json.load(open(path))
            for r in data.get('images_results', [])[:a.per_query]:
                stats['results'] += 1
                img = r.get('original') or ''
                if not img or img in seen:
                    stats['dup'] += 1; continue
                seen.add(img)
                title, site, page = r.get('title') or '', r.get('source') or '', r.get('link') or ''
                if not any(m in title.lower() for m in match):
                    stats['title'] += 1; continue
                if any(p.search(f'{site} {page} {img}') for p in pats):
                    stats['excluded'] += 1; continue
                t = TBN.search(r.get('thumbnail') or '')
                if not t:
                    continue
                cands.append({'morph': '', 'query_morph': morph, 'tbn': t.group(1), 'thumb_width': None, 'thumb_height': None,
                              'image': img, 'width': r.get('original_width'), 'height': r.get('original_height'),
                              'page': page, 'site': site, 'title': title})
        if not a.dry_run:
            json.dump(cands, open(os.path.join(a.out, sp['id'], 'candidates.json'), 'w'), indent=1, ensure_ascii=False)
        print(f'{sp["id"]}: {len(cands)} candidates  {stats}')
    print(f'searches {"needed" if a.dry_run else "spent"}: {spent}')


if __name__ == '__main__':
    main()
