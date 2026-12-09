#!/usr/bin/env python3
"""Build the "Variants" web-photo file for one species.

Input   a curated JSON list (from tools/web_photos/extract.js, with "morph" filled in on every photo to keep):
          [{"morph": "green", "tbn": "ANd9Gc...", "thumb_width": 300, "thumb_height": 300,
            "image": "https://...", "width": 800, "height": 800,
            "page": "https://...", "site": "Site name", "title": "Page title"}, ...]
Output  site/data/web-photos/<species-id>.json, and the species id added to site/data/web-photos/index.json.

A photo taken straight from a store page (not from Google) gives "thumb" (a small image URL) instead of "tbn".

Photos keep their order within a morph; the "All" view interleaves the morphs so every colour shows early.

  python3 tools/web_photos/build.py <species-id> curated.json --query "Trachyphyllia geoffroyi coral" \
      [--filters green:Green,red:Red,...] [--exclude-names FILE] [--retrieved YYYY-MM-DD]

--exclude-names takes a file of regular expressions (one per line). Photos whose site, page or image
matches any of them are dropped. Use it only for sites that should not be shown; every photo kept keeps its attribution.
"""
import argparse, datetime, json, os, re, sys
from urllib.parse import urlsplit, urlunsplit, parse_qsl, urlencode

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT_DIR = os.path.join(ROOT, 'site', 'data', 'web-photos')
TRACKING = re.compile(r'^(srsltid|utm_\w+|gclid|fbclid)$')


def clean_url(u):
    """Drop tracking parameters that Google adds to result links."""
    p = urlsplit(u)
    q = [(k, v) for k, v in parse_qsl(p.query, keep_blank_values=True) if not TRACKING.match(k)]
    return urlunsplit((p.scheme, p.netloc, p.path, urlencode(q), ''))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('species_id'); ap.add_argument('curated')
    ap.add_argument('--query', required=True, help='the Google Images query the "See more" link repeats')
    ap.add_argument('--source', choices=('google_images', 'wikimedia_commons', 'inaturalist'), default='google_images')
    ap.add_argument('--filters', default='', help='ordered morph:Label pairs; default: morphs in input order, capitalised')
    ap.add_argument('--exclude-names', help='file of regular expressions; matching photos are dropped')
    ap.add_argument('--retrieved', default=datetime.date.today().isoformat())
    a = ap.parse_args()

    rows = json.load(open(a.curated))
    pats = []
    if a.exclude_names:
        pats = [re.compile(l.strip(), re.I) for l in open(a.exclude_names) if l.strip() and not l.startswith('#')]

    photos, seen, dropped = [], set(), 0
    for r in rows:
        if not r.get('morph'):
            continue
        blob = ' '.join(str(r.get(k, '')) for k in ('site', 'page', 'image', 'title'))
        if any(p.search(blob) for p in pats):
            dropped += 1; continue
        for k in ('image', 'page', 'site'):
            if not r.get(k):
                sys.exit(f'photo {r.get("image")} has no {k}')
        if not (r.get('tbn') or r.get('thumb')):
            sys.exit(f'photo {r.get("image")} has no tbn or thumb')
        if r['image'] in seen:
            continue
        seen.add(r['image'])
        photos.append({
            'morph': r['morph'],
            'thumb': r.get('thumb') or f'https://encrypted-tbn0.gstatic.com/images?q=tbn:{r["tbn"]}',
            'thumb_width': r.get('thumb_width'), 'thumb_height': r.get('thumb_height'),
            'image': r['image'], 'width': r.get('width'), 'height': r.get('height'),
            'page': clean_url(r['page']), 'site': r['site'].strip(), 'title': (r.get('title') or '').strip(),
        })
        for key in ('credit', 'license', 'license_url'):
            if r.get(key):
                photos[-1][key] = r[key]

    morphs = list(dict.fromkeys(p['morph'] for p in photos))
    if a.filters:
        filters = [dict(zip(('id', 'label'), f.split(':', 1))) for f in a.filters.split(',')]
        unknown = set(morphs) - {f['id'] for f in filters}
        if unknown:
            sys.exit(f'morphs without a filter: {sorted(unknown)}')
        filters = [f for f in filters if f['id'] in morphs]
    else:
        filters = [{'id': m, 'label': m.replace('_', ' ').capitalize()} for m in morphs]

    # interleave morphs for the "All" view
    buckets = {f['id']: [p for p in photos if p['morph'] == f['id']] for f in filters}
    ordered = []
    while any(buckets.values()):
        for f in filters:
            if buckets[f['id']]:
                ordered.append(buckets[f['id']].pop(0))

    os.makedirs(OUT_DIR, exist_ok=True)
    doc = {'species_id': a.species_id, 'source': a.source, 'query': a.query, 'retrieved': a.retrieved,
           'filters': filters, 'photos': ordered}
    with open(os.path.join(OUT_DIR, f'{a.species_id}.json'), 'w') as f:
        json.dump(doc, f, indent=1, ensure_ascii=False); f.write('\n')

    idx_path = os.path.join(OUT_DIR, 'index.json')
    idx = json.load(open(idx_path)) if os.path.exists(idx_path) else {'species': []}
    idx['species'] = sorted(set(idx['species']) | {a.species_id})
    with open(idx_path, 'w') as f:
        json.dump(idx, f, indent=1); f.write('\n')

    counts = ', '.join(f'{f["id"]} {sum(p["morph"] == f["id"] for p in ordered)}' for f in filters)
    print(f'{a.species_id}: {len(ordered)} photos ({counts}); {dropped} dropped by --exclude-names')


if __name__ == '__main__':
    main()
