#!/usr/bin/env python3
"""Build the per-category API files site/data/<category>.json from the merged
baseline: a `basic` fact record per species, replaced by the `curated` profile
in data/species where one exists.

Usage: python3 scripts/build_temp_data.py <path/to/merged/species.json>

Only public, factual fields are kept (taxonomy, care enums, sizes, names).
Private fields (anything starting with "_": evidence, listings, texts, images,
prices) are dropped. The summary is generated here from the facts.

Curated records in data/species/<group>/<id>.json (written by /create-profile)
replace the generated record with the same id, unchanged. A curated record whose
genus was renamed also replaces the generated records named by its synonyms.

Afterwards it runs scripts/update_api.py, which sets updated_at (unchanged records
keep their date), refreshes data/changes.json and the data/index.json manifest, and
refuses to finish if a published id disappeared without an entry in data/aliases.json.
"""
import datetime, glob, json, os, re, subprocess, sys, collections

ROOT = os.path.join(os.path.dirname(__file__), '..')
OUT = os.path.join(ROOT, 'site', 'data')
GROUPS = {'fish': 'Fish', 'coral': 'Corals', 'invertebrate': 'Invertebrates', 'anemone': 'Anemones', 'macroalgae': 'Macroalgae', 'sponge': 'Sponges'}
PUBLIC = ['id', 'scientific_name', 'rank', 'family', 'group', 'subgroup', 'other_names', 'native_range', 'origin_types', 'colors', 'tank_requirements', 'care']
NOISE = re.compile(r'\b(captive[- ]bred|aquacultured|expert only|wysiwyg|pair|male|female|juvenile|adult|quarantined|frag|small|medium|large|xl)\b|\d', re.I)
# names carrying a cultivar suffix (' - Name') or a seller's own prefix/brand are retail labels, not common names
RETAIL = re.compile(r'\s[-–]\s|®|™|\b(LPS|SPS|softie)\b', re.I)
BRANDISH = re.compile(r'\b[A-Z]{2,5}\b')  # all-caps tokens such as seller prefixes
LEVEL = {'easy': 'easy', 'moderate': 'moderately demanding', 'difficult': 'demanding', 'expert': 'expert-only'}
TEMPER = {'peaceful': 'peaceful', 'semi_aggressive': 'semi-aggressive', 'aggressive': 'aggressive'}
REEF = {'yes': 'reef safe', 'with_caution': 'reef safe with caution', 'no': 'not reef safe'}
SUB_NOUN = {'sps': 'SPS coral', 'lps': 'LPS coral', 'soft': 'soft coral', 'zoanthid_palythoa': 'zoanthid', 'mushroom': 'mushroom coral',
            'host_anemone': 'host anemone', 'dwarf_angelfish': 'dwarf angelfish', 'seahorse_pipefish': 'seahorse or pipefish',
            'shark_ray': 'shark or ray', 'nudibranch_slug': 'sea slug', 'other': None}
# Genera whose subgroup the sources get wrong (they file Ricordea under soft corals, scorpionfish under lionfish).
SUBGROUP_BY_GENUS = {'Ricordea': 'mushroom', **{g: 'scorpionfish' for g in ['Synanceia', 'Choridactylus', 'Inimicus', 'Rhinopias', 'Ablabys', 'Sebastapistes', 'Scorpaenopsis', 'Scorpaena', 'Taenianotus', 'Pteroidichthys', 'Parascorpaena']}}

def lo(v): return v['min'] if isinstance(v, dict) else v
def hi(v): return v['max'] if isinstance(v, dict) else v

def display_names(rec):
    seen, out = set(), []
    for n in rec.get('other_names', []):
        name = n['name'].strip()
        if NOISE.search(name) or RETAIL.search(name) or BRANDISH.search(name) or len(name) > 40: continue
        k = name.lower()
        if k in seen: continue
        seen.add(k); out.append({'name': name, 'lang': n.get('lang', 'en'), 'kind': 'common'})
    return out

def pick_display(rec, names):
    """Prefer a name shared by several listings/sources, then one containing the species epithet, then the shortest.
    SPS corals go by their scientific name in the hobby (Montipora digitata, not "Branched Montipora"); shop names for
    them are colour morphs, so a species shows its binomial and a genus record its genus name."""
    if rec.get('subgroup') == 'sps' and not rec['scientific_name'].startswith('Spirobranchus'):  # Christmas tree worm rock keeps its trade name
        return rec['scientific_name'].split(' ')[0] if rec.get('rank') == 'genus' else rec['scientific_name']
    en = [n['name'] for n in names if n['lang'] == 'en'] or [n['name'] for n in names]
    if not en: return rec['scientific_name']
    srcs = collections.defaultdict(set); hits = collections.Counter()
    for l in rec.get('_listings', []):
        k = re.sub(r'\s*[-–,].*$', '', l.get('name', '')).strip().lower()
        srcs[k].add(l.get('src')); hits[k] += 1
    epithet = rec['scientific_name'].split()[-1].lower() if rec.get('rank') == 'species' else '~'
    def score(n):
        k = n.lower()
        return (-(epithet in k), -len(srcs.get(k, ())), -hits.get(k, 0), len(n))
    return sorted(en, key=score)[0]

def summary(rec, name):
    c, t = rec.get('care', {}), rec.get('tank_requirements', {})
    noun = SUB_NOUN.get(rec.get('subgroup'), (rec.get('subgroup') or rec['group']).replace('_', ' ')) or {'fish': 'reef fish', 'coral': 'coral', 'invertebrate': 'invertebrate'}.get(rec['group'], rec['group'])
    parts = []
    if c.get('care_level'): parts.append(LEVEL[hi(c['care_level'])])
    if c.get('temperament') and rec['group'] == 'fish': parts.append(TEMPER[c['temperament']])
    s = f"{' and '.join(parts).capitalize() + ' ' if parts else 'A '}{noun}"
    if c.get('max_size_cm'): s += f" reaching about {c['max_size_cm']:g} cm"
    s += '.'
    bits = []
    if c.get('reef_safe'): bits.append(REEF[c['reef_safe']].capitalize())
    if t.get('min_tank_size'): bits.append(f"needs at least {t['min_tank_size']:g} L")
    if bits: s += ' ' + ', '.join(bits) + '.'
    return s[:160]

def main(src):
    recs = json.load(open(src))
    today = datetime.date.today().isoformat()
    by = collections.defaultdict(list)
    retired = set(json.load(open(os.path.join(OUT, 'aliases.json')))['aliases'])
    for r in recs:
        if r.get('group') not in GROUPS or r['id'] in retired: continue
        if r.get('scientific_name', '').split(' ')[0] in SUBGROUP_BY_GENUS:
            r = {**r, 'subgroup': SUBGROUP_BY_GENUS[r['scientific_name'].split(' ')[0]]}
        pub = {k: r[k] for k in PUBLIC if r.get(k) not in (None, [], {})}
        pub = {'id': pub['id'], 'profile': 'basic', **pub}
        care = dict(r.get('care') or {})
        if r['group'] not in ('coral', 'anemone'):
            for k in ('lighting', 'par', 'flow', 'growth_rate', 'growth_form', 'aggression', 'supplements', 'fluorescence'): care.pop(k, None)
            if 'placement' in care: care['swim_zone'] = care.pop('placement')
        pub['care'] = care
        names = display_names(r)
        display = pick_display(r, names)
        pub['other_names'] = [n for n in names if n['name'] != display]
        pub['family'] = r.get('family') or 'Unknown'
        pub['content'] = {'en': {'common_names': [display], 'summary': summary(r, display),
                                 'generation': {'model': 'template', 'status': 'draft'}}}
        pub['media'] = []
        pub['updated_at'] = today
        by[r['group']].append(pub)
    curated = {}
    for f in sorted(glob.glob(os.path.join(ROOT, 'data', 'species', '*', '*.json'))):
        rec = json.load(open(f)); curated[rec['id']] = rec
    slug = lambda n: re.sub(r'[^a-z0-9]+', '-', n.lower()).strip('-')
    replaced = set(curated) | {slug(n) for r in curated.values() for n in r.get('synonyms', [])}
    for g in list(by):
        by[g] = [x for x in by[g] if x['id'] not in replaced]
    for rec in curated.values():
        by[rec['group']].append(rec)
    print('curated', len(curated))
    os.makedirs(OUT, exist_ok=True)
    for g in GROUPS:
        items = sorted(by.get(g, []), key=lambda x: x['content']['en']['common_names'][0].lower())
        if not items: continue
        with open(os.path.join(OUT, f'{g}.json'), 'w') as f: json.dump(items, f, ensure_ascii=False, separators=(',', ':'))
        print(g, len(items))
    with open(os.path.join(OUT, 'defaults.json'), 'w') as f: json.dump(json.load(open(os.path.join(ROOT, 'data', 'defaults.json'))), f, ensure_ascii=False, indent=1)
    # updated_at, data/changes.json and the data/index.json manifest
    sys.exit(subprocess.call([sys.executable, os.path.join(ROOT, 'scripts', 'update_api.py')]))

if __name__ == '__main__':
    if len(sys.argv) != 2: sys.exit(__doc__)
    main(sys.argv[1])
