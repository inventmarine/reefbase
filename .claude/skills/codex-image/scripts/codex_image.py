#!/usr/bin/env python3
"""Generate or edit images with the Codex CLI's built-in image tool, billed to the user's ChatGPT plan ($0 per image).

Examples
  codex_image.py --prompt "a flat-vector reef fish icon" --out icon.png
  codex_image.py --prompt-file brief.txt --ref style.jpg --ref subject.jpg --out out/ --n 3 --parallel 3
  codex_image.py --edit old-photo.jpg --prompt "remove the scratches, keep everything else" --out fixed.png

Output: one JSON line per image on stdout: {"file", "source", "width", "height", "seconds"} or {"error", ...}.
--out is a file (n=1) or a directory (files named <stem>-01.png ...). Existing files are never overwritten.
"""
import argparse, concurrent.futures as cf, json, os, shutil, subprocess, sys, tempfile, time

ASPECT = {'1:1': 'square (1:1)', '3:2': 'landscape (3:2)', '2:3': 'portrait (2:3)',
          '16:9': 'wide landscape (16:9)', '9:16': 'tall portrait (9:16)', '4:3': 'landscape (4:3)', '3:4': 'portrait (3:4)'}


def check_login():
    try:
        s = subprocess.run(['codex', 'login', 'status'], capture_output=True, text=True, timeout=30)
    except FileNotFoundError:
        sys.exit('codex CLI not found; install it and run `codex login`')
    txt = (s.stdout + s.stderr).strip()
    if 'ChatGPT' not in txt:
        sys.exit(f'codex is not signed in with a ChatGPT plan ({txt or "no status"}); run `codex login` first')


def prep_refs(paths, work):
    """Copy references into the run's work dir, downscaled to 1024 px when Pillow is available."""
    out = []
    for k, p in enumerate(paths):
        if not os.path.isfile(p): sys.exit(f'reference not found: {p}')
        dst = os.path.join(work, f'ref{k + 1}.jpg')
        try:
            from PIL import Image
            im = Image.open(p).convert('RGB'); im.thumbnail((1024, 1024)); im.save(dst, quality=90)
        except ImportError:
            dst = os.path.join(work, f'ref{k + 1}{os.path.splitext(p)[1]}'); shutil.copy(p, dst)
        out.append(dst)
    return out


def instructions(prompt, aspect, n_refs, edit):
    head = ('Use your built-in image generation tool exactly once to create ONE image at the highest quality the tool allows, '
            f'{ASPECT.get(aspect, aspect)} format. Do not write code, run shell commands or edit files. '
            'When the image is saved, reply with only its absolute file path and nothing else.')
    if edit:
        head += (' The first attached image is the PHOTO TO EDIT: change only what the brief asks, keep composition, '
                 'subject, colours and every other detail as they are, and do not invent new details.')
        if n_refs > 1: head += f' The other {n_refs - 1} attached image(s) are references, used only as the brief says.'
    elif n_refs:
        head += f' The {n_refs} attached image(s) are references; use them only as the brief says.'
    return head + '\n\nBRIEF:\n' + prompt


def run_one(prompt, refs, aspect, edit, dest, timeout):
    t0 = time.time()
    work = tempfile.mkdtemp(prefix='codex-image-')
    try:
        imgs = prep_refs(([edit] if edit else []) + refs, work)
        last = os.path.join(work, 'last.txt')
        cmd = ['codex', 'exec', '--skip-git-repo-check', '-s', 'read-only', '-C', work, '-o', last]
        for p in imgs: cmd += ['-i', p]
        cmd += ['--', instructions(prompt, aspect, len(imgs), bool(edit))]
        p = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
        # The reply is the only reliable link to this run's image: never diff ~/.codex/generated_images (unsafe in parallel).
        src = open(last).read().strip().splitlines()[-1].strip().strip('`"\'') if os.path.exists(last) else ''
        if not os.path.isfile(src):
            return {'error': 'no image returned', 'reply': src[:300], 'stderr': p.stderr[-400:], 'seconds': round(time.time() - t0)}
        os.makedirs(os.path.dirname(os.path.abspath(dest)), exist_ok=True)
        shutil.copy(src, dest)
        info = {'file': os.path.abspath(dest), 'source': src, 'seconds': round(time.time() - t0)}
        try:
            from PIL import Image
            info['width'], info['height'] = Image.open(dest).size
        except Exception:
            pass
        return info
    except subprocess.TimeoutExpired:
        return {'error': f'timed out after {timeout}s', 'seconds': round(time.time() - t0)}
    finally:
        shutil.rmtree(work, ignore_errors=True)


def destinations(out, n):
    """Pick free file names; never overwrite."""
    if n == 1 and os.path.splitext(out)[1]:
        base, ext = os.path.splitext(out); cand, k = out, 2
        while os.path.exists(cand): cand, k = f'{base}-{k}{ext}', k + 1
        return [cand]
    os.makedirs(out, exist_ok=True)
    res, k = [], 1
    while len(res) < n:
        f = os.path.join(out, f'codex-{k:02d}.png')
        if not os.path.exists(f): res.append(f)
        k += 1
    return res


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument('--prompt'); g.add_argument('--prompt-file')
    ap.add_argument('--ref', action='append', default=[], help='reference image (repeatable)')
    ap.add_argument('--edit', help='photo to edit (attached first, conservative edit instructions added)')
    ap.add_argument('--out', required=True, help='output file (n=1) or directory')
    ap.add_argument('--aspect', default='1:1', help='1:1, 3:2, 2:3, 16:9, 9:16, 4:3, 3:4 (a hint; the tool picks exact pixels)')
    ap.add_argument('--n', type=int, default=1); ap.add_argument('--parallel', type=int, default=1)
    ap.add_argument('--timeout', type=int, default=900)
    a = ap.parse_args()
    prompt = a.prompt if a.prompt is not None else open(a.prompt_file).read()
    check_login()
    dests = destinations(a.out, a.n)
    with cf.ThreadPoolExecutor(max(1, min(a.parallel, a.n))) as ex:
        futs = [ex.submit(run_one, prompt, a.ref, a.aspect, a.edit, d, a.timeout) for d in dests]
        for f in cf.as_completed(futs):
            print(json.dumps(f.result()), flush=True)


if __name__ == '__main__':
    main()
