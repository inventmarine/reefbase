#!/usr/bin/env python3
"""Build the private working context for one species profile.

Usage: python3 tools/profile/context.py <species-id>

Reads the private baseline configured in $REEFBASE_PRIVATE_DIR/profile-config.json and
writes $REEFBASE_PRIVATE_DIR/profile-work/<species-id>/context.json (never inside the repo).
Prints a short summary. Sources are anonymised as "A", "B", "C"...
"""
import glob, hashlib, json, os, re, sys

def main(sid):
    priv = os.environ.get('REEFBASE_PRIVATE_DIR') or sys.exit('REEFBASE_PRIVATE_DIR not set')
    cfg = json.load(open(os.path.join(priv, 'profile-config.json')))
    species = json.load(open(os.path.join(priv, cfg['merged_species'])))
    by = {s['id']: s for s in species}
    rec = by.get(sid)
    if not rec:  # a curated id that follows a genus rename: find the baseline under a synonym
        root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
        for f in glob.glob(os.path.join(root, 'data', 'species', '*', f'{sid}.json')):
            for n in json.load(open(f)).get('synonyms', []):
                rec = rec or by.get(re.sub(r'[^a-z0-9]+', '-', n.lower()).strip('-'))
    rec = rec or sys.exit(f'unknown species id: {sid}')
    style_src = cfg['style_reference_source']
    dumps = os.path.join(priv, cfg['dumps_dir'])

    alias = {}
    def anon(src): return alias.setdefault(src, chr(ord('A') + len(alias)))

    listings = []
    for l in rec.get('_listings', []):
        listings.append({'source': anon(l['src']), 'name': l['name'], 'lang': l.get('lang'), 'colors': l.get('colors'),
                         'description': l.get('description', ''), 'images': [p for p in l.get('images', []) if os.path.exists(p)],
                         'is_style_source': l['src'] == style_src})
    # subject refs: first image per listing, never from the style source, no duplicate files
    # near-duplicates (the same photo re-encoded or resized by another source) are caught with a perceptual hash
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'photo'))
    from generate import dhash
    from PIL import Image
    seen, subject_refs = [], []
    for l in listings:
        if l['is_style_source'] or not l['images']: continue
        try: h = dhash(Image.open(l['images'][0]).convert('RGB'))
        except Exception: continue
        if any(sum(a == b for a, b in zip(h, o)) / len(h) >= 0.90 for o in seen): continue
        seen.append(h); subject_refs.append({'source': l['source'], 'name': l['name'], 'image': l['images'][0]})
    # style refs: images from the style source of OTHER species in the same subgroup (then group)
    def style_pool(match):
        out = []
        for s in species:
            if s['id'] == sid or not match(s): continue
            for l in s.get('_listings', []):
                if l['src'] == style_src and l.get('images') and os.path.exists(l['images'][0]):
                    out.append({'species': s['id'], 'name': l['name'], 'image': l['images'][0]}); break
        return out
    same_genus = lambda s: s['scientific_name'].split()[0] == rec['scientific_name'].split()[0]
    pool = style_pool(lambda s: s.get('subgroup') == rec.get('subgroup') and not same_genus(s)) + \
        style_pool(lambda s: s.get('group') == rec.get('group') and s.get('subgroup') != rec.get('subgroup'))
    pool = pool[:12]
    # published catalog heroes: always valid style references (they ARE the catalog look)
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
    heroes = []
    for f in sorted(glob.glob(os.path.join(root, 'data', 'species', '*', '*.json'))):
        r = json.load(open(f))
        if r['id'] == sid: continue
        for m in r.get('media', []):
            if m['role'] == 'hero':
                heroes.append({'species': r['id'], 'group': r['group'], 'image': os.path.normpath(os.path.join(root, 'site', m['file']))})
    heroes.sort(key=lambda h: h['group'] != rec.get('group'))
    public = {k: v for k, v in rec.items() if not k.startswith('_')}
    evidence = {f: [[anon(src), v] for src, v in votes] for f, votes in rec.get('_evidence', {}).items()}
    ctx = {'species_id': sid, 'baseline': public, 'evidence': evidence,
           'listing_qualifiers': rec.get('_listing_qualifiers', {}), 'listings': listings,
           'subject_ref_candidates': subject_refs, 'style_ref_candidates': pool, 'catalog_hero_refs': heroes}
    out = os.path.join(priv, 'profile-work', sid); os.makedirs(out, exist_ok=True)
    path = os.path.join(out, 'context.json')
    json.dump(ctx, open(path, 'w'), ensure_ascii=False, indent=1)
    print(json.dumps({'context': path, 'work_dir': out, 'listings': len(listings),
                      'sources': sorted(alias.values()), 'subject_ref_candidates': len(subject_refs),
                      'style_ref_candidates': len(pool), 'catalog_hero_refs': len(heroes)}, indent=1))

if __name__ == '__main__':
    if len(sys.argv) != 2: sys.exit(__doc__)
    main(sys.argv[1])
