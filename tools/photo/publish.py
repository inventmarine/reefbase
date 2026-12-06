#!/usr/bin/env python3
"""Publish one chosen photo candidate into the site and the species record.

Usage: python3 tools/photo/publish.py <cand-XX.webp> <data/species/<group>/<id>.json> [--role hero] [--alt-en "..."] [--alt-pt "..."]

Copies the candidate to site/media/<id>/<role>-NN-<hash>.webp (the content hash changes the URL
whenever a photo is replaced, so browsers and CDNs never show a stale copy) and adds (or replaces, for role hero)
the media entry in the species record, using the candidate's public metadata (cand-XX.json).
"""
import argparse, hashlib, json, os, re, shutil

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('cand'); ap.add_argument('record')
    ap.add_argument('--role', default='hero'); ap.add_argument('--alt-en', default=''); ap.add_argument('--alt-pt', default='')
    ap.add_argument('--license', default='CC-BY-4.0')
    a = ap.parse_args()
    meta = json.load(open(a.cand[:-5] + '.json'))
    if meta.get('near_copy'): raise SystemExit('refused: candidate is flagged as a near-copy of a reference image')
    rec = json.load(open(a.record))
    sid = rec['id']
    media = [m for m in rec.get('media', []) if not (a.role == 'hero' and m['role'] == 'hero')]
    n = 1 + sum(1 for m in media if m['role'] == a.role)
    h = hashlib.sha256(open(a.cand, 'rb').read()).hexdigest()[:8]
    rel = f'media/{sid}/{a.role}-{n:02d}-{h}.webp'
    dst = os.path.join(ROOT, 'site', rel); os.makedirs(os.path.dirname(dst), exist_ok=True)
    if a.role == 'hero':  # remove the replaced hero file(s)
        for m in rec.get('media', []):
            old_f = os.path.join(ROOT, 'site', m['file'])
            if m['role'] == 'hero' and os.path.exists(old_f) and m['file'] != rel: os.remove(old_f)
    shutil.copyfile(a.cand, dst)
    alt = {k: v for k, v in (('en', a.alt_en), ('pt-BR', a.alt_pt)) if v}
    entry = {'id': f'{sid}-{a.role}-{n:02d}', 'role': a.role, 'file': rel, 'width': meta['width'], 'height': meta['height'],
             **({'alt': alt} if alt else {}), 'license': a.license,
             'generation': {'model': meta['model'], 'prompt_id': f"{meta['style']}-v{meta['style_version']}",
                            'generated_at': meta['generated_at'], 'status': 'approved'}}
    rec['media'] = ([entry] if a.role == 'hero' else []) + media + ([] if a.role == 'hero' else [entry])
    text = json.dumps(rec, ensure_ascii=False, indent=2) + '\n'
    open(a.record, 'w').write(text)
    print(json.dumps({'file': dst, 'media': entry}, indent=1))


if __name__ == '__main__':
    main()
