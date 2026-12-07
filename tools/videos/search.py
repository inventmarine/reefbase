#!/usr/bin/env python3
"""Find YouTube video candidates for one species' Videos panel (through SerpApi's YouTube engine).

  SERP_API_KEY=... python3 tools/videos/search.py <species-id> --out DIR \
      --en "yellow tang" --sci "Zebrasoma flavescens" [--pt "cirurgião-amarelo"] \
      [--exclude-names FILE] [--dry-run]

Searches (about 3 to 5 per species): "<en> care", "<sci> aquarium", and for every language with a name the
trusted channels of that language in tools/videos/channels.json ("<channel query> <name>").
Raw responses are cached in DIR/<id>/raw/, so a re-run never spends a search twice.

Output  DIR/<id>/candidates.json and candidates.md: every long-form video, newest search order kept, with
        trusted = true when the channel is in channels.json. Dropped: shorts, videos under 1 minute or over
        30 minutes, and channels or descriptions matching --exclude-names. Choosing the videos is a human (or
        Claude) step: see tools/videos/README.md.
"""
import argparse, json, os, re, sys, urllib.parse, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))


def seconds(length):
    parts = [int(p) for p in (length or '').split(':') if p.isdigit()]
    s = 0
    for p in parts:
        s = s * 60 + p
    return s


def youtube(q, key, lang):
    params = {'engine': 'youtube', 'search_query': q, 'api_key': key}
    if lang == 'pt-BR':
        params.update({'hl': 'pt', 'gl': 'br'})
    url = 'https://serpapi.com/search.json?' + urllib.parse.urlencode(params)
    with urllib.request.urlopen(url, timeout=90) as r:
        return json.load(r)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('species_id'); ap.add_argument('--out', required=True)
    ap.add_argument('--en', required=True, help='English common name'); ap.add_argument('--sci', required=True)
    ap.add_argument('--pt', help='Brazilian Portuguese common name')
    ap.add_argument('--exclude-names'); ap.add_argument('--dry-run', action='store_true')
    a = ap.parse_args()
    channels = json.load(open(os.path.join(HERE, 'channels.json')))['channels']
    trusted = {c['handle'].lower(): c for c in channels}
    pats = [re.compile(l.strip(), re.I) for l in open(a.exclude_names) if l.strip() and not l.startswith('#')] if a.exclude_names else []

    queries = [('en', f'{a.en} care'), ('en', f'{a.sci} aquarium')]
    names = {'en': a.en, 'pt-BR': a.pt}
    for c in channels:
        if c.get('query') and names.get(c['lang']):
            queries.append((c['lang'], f"{c['query']} {names[c['lang']]}"))

    key = os.environ.get('SERP_API_KEY')
    raw_dir = os.path.join(a.out, a.species_id, 'raw'); os.makedirs(raw_dir, exist_ok=True)
    spent, seen, cands = 0, set(), []
    for lang, q in queries:
        path = os.path.join(raw_dir, re.sub(r'[^a-z0-9]+', '-', q.lower()).strip('-') + '.json')
        if not os.path.exists(path):
            if a.dry_run:
                print('  would search:', q); spent += 1; continue
            if not key:
                sys.exit('SERP_API_KEY not set')
            json.dump(youtube(q, key, lang), open(path, 'w')); spent += 1
        for r in json.load(open(path)).get('video_results', []):
            vid, ch = r.get('video_id'), r.get('channel') or {}
            if not vid or vid in seen:
                continue
            seen.add(vid)
            secs = seconds(r.get('length'))
            if not 60 <= secs <= 1800:
                continue
            handle = (ch.get('link') or '').rstrip('/').rsplit('/', 1)[-1].lower()
            if any(p.search(f"{ch.get('name', '')} {ch.get('link', '')} {r.get('description', '')}") for p in pats):
                continue
            cands.append({'id': vid, 'title': r.get('title'), 'channel': ch.get('name'), 'channel_url': ch.get('link'),
                          'trusted': handle in trusted, 'query_lang': lang, 'duration': r.get('length'),
                          'published_ago': r.get('published_date'), 'views': r.get('views'),
                          'description': r.get('description'), 'query': q})
    if a.dry_run:
        print(f'searches needed: {spent}'); return
    cands.sort(key=lambda c: (not c['trusted'], -(c['views'] or 0)))
    base = os.path.join(a.out, a.species_id)
    json.dump(cands, open(os.path.join(base, 'candidates.json'), 'w'), indent=1, ensure_ascii=False)
    with open(os.path.join(base, 'candidates.md'), 'w') as f:
        for c in cands:
            f.write(f"- {'★ ' if c['trusted'] else ''}[{c['title']}](https://www.youtube.com/watch?v={c['id']}) — "
                    f"{c['channel']} · {c['duration']} · {c['published_ago']} · {c['views']} views · {c['query_lang']}\n")
    print(f'{a.species_id}: {len(cands)} candidates ({sum(c["trusted"] for c in cands)} from trusted channels); searches spent: {spent}')


if __name__ == '__main__':
    main()
