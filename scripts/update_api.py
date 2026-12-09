#!/usr/bin/env python3
"""Keep the public JSON API in site/data consistent, or check that it is.

The JSON files the website loads are the ReefBase API (docs/api.md). This script
maintains the parts of it that are derived from the records:

  - every record's `updated_at`, from a content hash kept in data/changes.json:
    a record whose content changed gets today's date, an unchanged one keeps its date;
  - data/changes.json: every live id with category, profile, updated_at and hash,
    plus the retired ids from data/aliases.json;
  - data/index.json: the manifest (API version, dates, license, schemas, files, counts).

Curated records (data/species/<group>/<id>.json) get the same `updated_at` as
their copy in site/data, so the two stay identical.

Usage:
  python3 scripts/update_api.py                     update the derived files in place
  python3 scripts/update_api.py --check             change nothing; exit 1 on any problem (CI)
  python3 scripts/update_api.py --check --base-ref origin/main
                                                    also check that no id published at that ref
                                                    disappeared without an alias

Checks (both modes): schema validity of every API file, unique ids across all
files (species and variants), variant ids prefixed by their species id, the
`profile` field matches data/species, curated records equal their data/species
file, aliases point to live ids (or null) and never equal a live id, synonyms
resolve to their record, web-photo, video and article files belong to live species, and
(in --check) the derived files and dates are up to date.
"""
import argparse, collections, datetime, glob, hashlib, json, os, re, subprocess, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
SITE = os.path.join(ROOT, 'site')
DATA = os.path.join(SITE, 'data')
API_VERSION = 1
BASE_URL = 'https://inventmarine.github.io/reefbase/'
REPO = 'https://github.com/inventmarine/reefbase'
CATEGORIES = {'fish': 'Fish', 'coral': 'Corals', 'invertebrate': 'Invertebrates', 'anemone': 'Anemones',
              'macroalgae': 'Macroalgae', 'sponge': 'Sponges'}
SCHEMAS = {'index': 'schema/index.schema.json', 'species': 'schema/species.schema.json',
           'aliases': 'schema/aliases.schema.json', 'changes': 'schema/changes.schema.json',
           'web_photos': 'schema/web-photos.schema.json', 'videos': 'schema/videos.schema.json',
           'articles': 'schema/articles.schema.json'}
THIRD_PARTY = ('Not covered by the ReefBase licenses: data/web-photos/*, data/videos/* and data/articles/* link to photos, '
               'videos and articles owned by others (shown with their attribution), and a contributed photo (a media item with '
               '"credit") is licensed by its photographer under the license in its "license" field and must be '
               'credited as given there.')
slug = lambda n: re.sub(r'[^a-z0-9]+', '-', n.lower()).strip('-')


def load(path):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def rel(path):
    return os.path.relpath(path, ROOT)


def record_hash(rec):
    body = {k: v for k, v in rec.items() if k != 'updated_at'}
    canon = json.dumps(body, ensure_ascii=False, sort_keys=True, separators=(',', ':'))
    return hashlib.sha256(canon.encode('utf-8')).hexdigest()[:16]


def dump_category(items):
    return json.dumps(items, ensure_ascii=False, separators=(',', ':'))


def dump_changes(doc):
    """One record per line, so a diff shows exactly which records changed."""
    line = lambda x: json.dumps(x, ensure_ascii=False, separators=(', ', ': '))
    head = ',\n'.join(f'  {json.dumps(k)}: {json.dumps(doc[k])}' for k in ('api_version', 'updated_at'))
    recs = ',\n'.join('    ' + line(r) for r in doc['records'])
    rem = ',\n'.join('    ' + line(r) for r in doc['removed'])
    return f'{{\n{head},\n  "records": [\n{recs}\n  ],\n  "removed": [{chr(10) + rem + chr(10) + "  " if rem else ""}]\n}}\n'


def dump_pretty(doc):
    return json.dumps(doc, ensure_ascii=False, indent=2) + '\n'


def category_files():
    """Category files in manifest order; unknown category files are an error."""
    present = {os.path.basename(p)[:-5] for p in glob.glob(os.path.join(DATA, '*.json'))}
    present -= {'index', 'defaults', 'aliases', 'changes'}
    return [c for c in CATEGORIES if c in present], sorted(present - set(CATEGORIES))


def git_show(ref, path):
    try:
        return json.loads(subprocess.check_output(['git', 'show', f'{ref}:{path}'], cwd=ROOT, stderr=subprocess.DEVNULL))
    except (subprocess.CalledProcessError, json.JSONDecodeError):
        return None


def published_ids(changes):
    """Species and variant ids listed in a changes document."""
    if not changes:
        return set()
    return {r['id'] for r in changes['records']} | {v for r in changes['records'] for v in r.get('variants', [])}


def ids_at_ref(ref):
    """Species and variant ids published at a git ref: from its changes.json, else from its category files."""
    ch = git_show(ref, 'site/data/changes.json')
    if ch:
        return published_ids(ch)
    ids = set()
    for c in CATEGORIES:
        for r in git_show(ref, f'site/data/{c}.json') or []:
            ids.add(r['id'])
            ids.update(v['id'] for v in r.get('variants', []))
    return ids


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--check', action='store_true', help='verify only; exit 1 on any problem')
    ap.add_argument('--base-ref', help='git ref whose published ids must all still be live or aliased')
    ap.add_argument('--today', default=datetime.date.today().isoformat(), help=argparse.SUPPRESS)
    args = ap.parse_args()
    errors = []
    err = errors.append

    cats, unknown = category_files()
    for u in unknown:
        err(f'site/data/{u}.json: not a known category ({", ".join(CATEGORIES)})')
    data = {c: load(os.path.join(DATA, f'{c}.json')) for c in cats}
    aliases_doc = load(os.path.join(DATA, 'aliases.json'))
    aliases = aliases_doc['aliases']
    changes_path = os.path.join(DATA, 'changes.json')
    old_changes = load(changes_path) if os.path.exists(changes_path) else None
    prev = {r['id']: r for r in old_changes['records']} if old_changes else {}

    curated = {}
    for f in sorted(glob.glob(os.path.join(ROOT, 'data', 'species', '*', '*.json'))):
        r = load(f)
        curated[r['id']] = (f, r)

    # ---- ids: unique, variant prefixes, profile
    species_ids, variant_ids, where = set(), set(), {}
    for c, items in data.items():
        for r in items:
            sid = r.get('id')
            if sid in where:
                err(f'duplicate id {sid} in {where[sid]} and {c}.json')
            where[sid] = f'{c}.json'
            species_ids.add(sid)
            if r.get('group') != c:
                err(f'{c}.json: {sid}: group is {r.get("group")!r}')
            want = 'curated' if sid in curated else 'basic'
            if r.get('profile') != want:
                err(f'{c}.json: {sid}: profile is {r.get("profile")!r}, expected {want!r}'
                    f' ({"has" if want == "curated" else "no"} data/species file)')
            for v in r.get('variants', []):
                vid = v.get('id')
                if vid in where:
                    err(f'duplicate id {vid} in {where[vid]} and {c}.json')
                where[vid] = f'{c}.json'
                variant_ids.add(vid)
                if not str(vid).startswith(f'{sid}--'):
                    err(f'{c}.json: variant {vid} does not start with {sid}--')
    live = species_ids | variant_ids
    for sid in curated:
        if sid not in species_ids:
            err(f'{rel(curated[sid][0])}: curated record missing from site/data (run build_temp_data.py)')

    # ---- aliases
    for old, a in sorted(aliases.items()):
        if old in live:
            err(f'aliases.json: {old} is a live id; an alias must be a retired id')
        tgt = a.get('replaced_by')
        if tgt is not None and tgt not in live:
            err(f'aliases.json: {old} -> {tgt}: target is not a live id'
                + (' (it is an alias; point to its target instead)' if tgt in aliases else ''))
    for c, items in data.items():
        for r in items:
            for syn in r.get('synonyms', []):
                s = slug(syn)
                if s != r['id'] and (aliases.get(s) or {}).get('replaced_by') != r['id']:
                    err(f'{c}.json: {r["id"]}: synonym "{syn}" needs an alias {s} -> {r["id"]} in aliases.json')

    # ---- permanence: ids published before must still be live or aliased
    for label, before in (('data/changes.json', published_ids(old_changes)),
                          (f'{args.base_ref}:site/data', ids_at_ref(args.base_ref) if args.base_ref else set())):
        for gone in sorted(before - live - set(aliases)):
            err(f'id {gone} was published ({label}) and is gone: ids are permanent; restore it or add it to aliases.json')

    # ---- updated_at from content hashes
    stale = []
    rows = []
    for c, items in data.items():
        for r in items:
            h = record_hash(r)
            p = prev.get(r['id'])
            if p and p['hash'] == h:
                want = p['updated_at']
            elif p is None and old_changes is None:
                want = r.get('updated_at') or args.today  # first run: keep the dates the records carry
            else:
                want = args.today
            if r.get('updated_at') != want:
                stale.append(f'{c}.json: {r["id"]}: updated_at {r.get("updated_at")} should be {want}')
                r['updated_at'] = want
            row = {'id': r['id'], 'category': c, 'profile': r.get('profile'), 'updated_at': r['updated_at'], 'hash': h}
            if r.get('variants'):
                row['variants'] = [v['id'] for v in r['variants']]
            rows.append(row)
            if r['id'] in curated and curated[r['id']][1] != r:
                cf, cr = curated[r['id']]
                if {k: v for k, v in cr.items() if k != 'updated_at'} == {k: v for k, v in r.items() if k != 'updated_at'}:
                    stale.append(f'{rel(cf)}: updated_at {cr.get("updated_at")} should be {r["updated_at"]}')
                else:
                    err(f'{rel(cf)}: differs from its copy in site/data/{c}.json (run build_temp_data.py, or copy the file over)')
    rows.sort(key=lambda x: x['id'])
    removed = [{'id': k, 'replaced_by': v['replaced_by'], 'since': v['since']} for k, v in sorted(aliases.items())]
    updated = max([r['updated_at'] for r in rows] + [a['since'] for a in aliases.values()])
    changes = {'api_version': API_VERSION, 'updated_at': updated, 'records': rows, 'removed': removed}

    article_paths = sorted(p for p in glob.glob(os.path.join(DATA, 'articles', '*.json'))
                           if os.path.basename(p) != 'index.json')
    article_ids = [os.path.basename(p)[:-5] for p in article_paths]

    # ---- manifest
    def count_files(sub):
        idx = os.path.join(DATA, sub, 'index.json')
        return len(load(idx)['species']) if os.path.exists(idx) else 0
    manifest = {
        'name': 'ReefBase',
        'description': 'Open catalog of reef aquarium livestock: taxonomy, care facts in metric units, texts and images. '
                       'These static JSON files are the API; the website reads the same files.',
        'api_version': API_VERSION,
        'updated_at': updated,
        'base_url': BASE_URL,
        'docs': {'html': BASE_URL + 'developers/', 'markdown': f'{REPO}/blob/main/docs/api.md',
                 'llms_txt': BASE_URL + 'llms.txt', 'openapi': BASE_URL + 'openapi.json'},
        'license': {
            'data': {'id': 'CC-BY-4.0', 'url': 'https://creativecommons.org/licenses/by/4.0/',
                     'covers': 'Records, texts and ReefBase\'s own images (media items with "generation").'},
            'code': {'id': 'MIT', 'url': f'{REPO}/blob/main/LICENSE'},
            'attribution': f'Data: ReefBase (CC BY 4.0), {BASE_URL}',
            'third_party': THIRD_PARTY,
        },
        'schemas': SCHEMAS,
        'categories': [],
        'files': {
            'changes': {'path': 'data/changes.json', 'count': len(rows), 'schema': SCHEMAS['changes'],
                        'description': 'Every live species id with category, profile, updated_at, content hash and variant ids, '
                                       'plus retired ids. Fetch this to sync.'},
            'aliases': {'path': 'data/aliases.json', 'count': len(aliases), 'schema': SCHEMAS['aliases'],
                        'description': 'Retired id -> live id (or null). Resolve any stored id that is not live through it.'},
            'defaults': {'path': 'data/defaults.json',
                         'description': 'Typical water parameters per group; a record lists tank_requirements.water only where it differs.'},
            'web_photos': {'path': 'data/web-photos/index.json', 'count': count_files('web-photos'), 'schema': SCHEMAS['web_photos'],
                           'third_party': True,
                           'description': 'Species with a web-photo file at data/web-photos/<id>.json: links to photos owned by others.'},
            'videos': {'path': 'data/videos/index.json', 'count': count_files('videos'), 'schema': SCHEMAS['videos'],
                       'third_party': True,
                       'description': 'Species with a video file at data/videos/<id>.json: YouTube ids and attribution only.'},
            'articles': {'path': 'data/articles/index.json', 'count': len(article_ids), 'schema': SCHEMAS['articles'],
                         'third_party': True,
                         'description': 'Species with featured articles at data/articles/<id>.json: links, attribution and bilingual descriptions.'},
        },
    }
    for c in cats:
        items = data[c]
        subs = collections.Counter(i.get('subgroup') or 'other' for i in items)
        manifest['categories'].append({
            'id': c, 'label': CATEGORIES[c], 'path': f'data/{c}.json', 'file': f'{c}.json', 'count': len(items),
            'variants': sum(len(i.get('variants', [])) for i in items),
            'profiles': dict(sorted(collections.Counter(i.get('profile') for i in items).items())),
            'subgroups': dict(sorted(subs.items(), key=lambda kv: (-kv[1], kv[0]))),
        })

    # ---- schemas
    try:
        import jsonschema
    except ImportError:
        sys.exit('pip install jsonschema')
    from referencing import Registry, Resource
    schemas = {k: load(os.path.join(SITE, p)) for k, p in SCHEMAS.items()}
    registry = Registry().with_resources((s['$id'], Resource.from_contents(s)) for s in schemas.values())
    V = {k: jsonschema.Draft202012Validator(s, registry=registry, format_checker=jsonschema.FormatChecker()) for k, s in schemas.items()}
    for c, items in data.items():
        for r in items:
            for e in V['species'].iter_errors(r):
                err(f'{c}.json: {r.get("id")}: {"/".join(map(str, e.absolute_path))}: {e.message}')
    for f, r in curated.values():
        for e in V['species'].iter_errors(r):
            err(f'{rel(f)}: {"/".join(map(str, e.absolute_path))}: {e.message}')
    for name, doc in (('index.json', manifest), ('aliases.json', aliases_doc), ('changes.json', changes)):
        key = name[:-5]
        for e in V[key].iter_errors(doc):
            err(f'{name}: {"/".join(map(str, e.absolute_path))}: {e.message}')

    # ---- web photos and videos (third-party link files)
    for sub, key in (('web-photos', 'web_photos'), ('videos', 'videos')):
        idx = os.path.join(DATA, sub, 'index.json')
        listed = set(load(idx)['species']) if os.path.exists(idx) else set()
        files = set()
        for f in sorted(glob.glob(os.path.join(DATA, sub, '*.json'))):
            if f.endswith('index.json'):
                continue
            doc = load(f)
            sid = doc.get('species_id')
            files.add(sid)
            msgs = [e.message for e in V[key].iter_errors(doc)]
            if sub == 'web-photos':
                morphs = {x['id'] for x in doc.get('filters', [])}
                msgs += [f"photo morph '{p['morph']}' has no filter" for p in doc.get('photos', []) if p.get('morph') not in morphs]
            if os.path.basename(f) != f'{sid}.json':
                msgs.append(f'file name does not match species_id {sid}')
            if sid not in listed:
                msgs.append(f'species_id missing from {sub}/index.json')
            if sid not in species_ids:
                msgs.append(f'species_id {sid} is not a live species id' + (f' (alias of {aliases[sid]["replaced_by"]})' if sid in aliases else ''))
            for m in msgs:
                err(f'{rel(f)}: {m}')
        for sid in sorted(listed - files):
            err(f'site/data/{sub}/index.json: lists {sid} but {sid}.json does not exist')

    # ---- featured articles (species ids come from filenames)
    for path, sid in zip(article_paths, article_ids):
        articles = load(path)
        if sid not in species_ids:
            err(f'{rel(path)}: {sid} is not a live species id')
        schema_errors = list(V['articles'].iter_errors(articles))
        for e in schema_errors:
            err(f'{rel(path)}: {"/".join(map(str, e.absolute_path))}: {e.message}')
        if not schema_errors:
            for article in articles:
                variant = article.get('variant')
                if variant and (variant not in variant_ids or not variant.startswith(f'{sid}--')):
                    err(f'{rel(path)}: {variant} is not a variant of {sid}')

    # ---- write or compare derived files
    outputs = {os.path.join(DATA, f'{c}.json'): dump_category(data[c]) for c in cats}
    outputs[os.path.join(DATA, 'articles', 'index.json')] = dump_pretty({'species': article_ids})
    outputs[changes_path] = dump_changes(changes)
    outputs[os.path.join(DATA, 'index.json')] = dump_pretty(manifest)
    html_path = os.path.join(SITE, 'index.html')
    outputs[html_path] = stamp_assets(open(html_path, encoding='utf-8').read())
    for sid, (f, cr) in curated.items():
        site_rec = next(r for r in data[cr['group']] if r['id'] == sid) if cr.get('group') in data and sid in species_ids else None
        if site_rec and {k: v for k, v in cr.items() if k != 'updated_at'} == {k: v for k, v in site_rec.items() if k != 'updated_at'}:
            outputs[f] = dump_pretty(site_rec)
    drift = []
    for path, text in outputs.items():
        cur = open(path, encoding='utf-8').read() if os.path.exists(path) else None
        if cur != text:
            drift.append(path)
            if not args.check and not errors:
                with open(path, 'w', encoding='utf-8') as fh:
                    fh.write(text)
    if errors:
        print('\n'.join(errors), file=sys.stderr)
        print(f'{len(errors)} problem(s); nothing written.' if not args.check else f'{len(errors)} problem(s).', file=sys.stderr)
        sys.exit(1)
    if args.check:
        if drift or stale:
            for s in stale[:20]:
                print(s, file=sys.stderr)
            for p in drift:
                print(f'{rel(p)}: out of date', file=sys.stderr)
            print('Derived API files are out of date: run python3 scripts/update_api.py and commit the result.', file=sys.stderr)
            sys.exit(1)
        print(f'API OK: {len(species_ids)} species, {len(variant_ids)} variants, {len(aliases)} aliases, api_version {API_VERSION}.')
    else:
        for p in drift:
            print(f'wrote {rel(p)}')
        print(f'{len(species_ids)} species, {len(variant_ids)} variants, {len(aliases)} aliases; '
              f'{len([s for s in stale if s.startswith(tuple(cats))])} updated_at changed.')


def stamp_assets(html):
    """Give every local script, stylesheet and icon in index.html a ?v=<content hash> query, so a browser that
    cached an older copy (GitHub Pages allows 10 minutes) always loads the code that matches the current data."""
    def repl(m):
        path = os.path.join(SITE, m.group(2))
        if not os.path.exists(path):
            return m.group(0)
        h = hashlib.sha256(open(path, 'rb').read()).hexdigest()[:8]
        return f'{m.group(1)}{m.group(2)}?v={h}"'
    return re.sub(r'((?:src|href)=")(assets/[\w./-]+\.(?:js|css|svg))(?:\?v=[\w]+)?"', repl, html)


if __name__ == '__main__':
    main()
