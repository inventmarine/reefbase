#!/usr/bin/env python3
"""Fail if a profile's text reuses wording from the reference descriptions.

Usage: python3 tools/profile/check_originality.py <species.json> <context.json> [--n 7]

Compares every text field under content.* (all locales, including variants) with every
reference description in the private context, using word n-grams (default 7). Any shared
n-gram is reported and the exit code is 1. Scientific names and numbers are ignored.
"""
import json, re, sys, unicodedata

def norm(t):
    t = unicodedata.normalize('NFKD', t.lower())
    t = ''.join(c for c in t if not unicodedata.combining(c))
    return re.findall(r'[a-z]+', t)

def grams(words, n): return {' '.join(words[i:i + n]) for i in range(len(words) - n + 1)}

def texts(obj, path=''):
    if isinstance(obj, str): yield path, obj
    elif isinstance(obj, dict):
        for k, v in obj.items():
            if k in ('generation', 'common_names'): continue
            yield from texts(v, f'{path}.{k}')
    elif isinstance(obj, list):
        for i, v in enumerate(obj): yield from texts(v, f'{path}[{i}]')

def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    n = int(sys.argv[sys.argv.index('--n') + 1]) if '--n' in sys.argv else 7
    if '--n' in sys.argv: args = [a for a in args if a != str(n)]
    if len(args) != 2: sys.exit(__doc__)
    prof, ctx = json.load(open(args[0])), json.load(open(args[1]))
    sci = set(norm(prof.get('scientific_name', '')))
    ref = set()
    for l in ctx['listings']: ref |= grams([w for w in norm(l.get('description', '')) if w not in sci], n)
    fields = list(texts(prof.get('content', {}), 'content'))
    for v in prof.get('variants', []): fields += list(texts(v.get('content', {}), f'variants[{v["id"]}].content'))
    hits = []
    for path, t in fields:
        for g in grams([w for w in norm(t) if w not in sci], n) & ref: hits.append((path, g))
    for p, g in hits: print(f'REUSED  {p}: "{g}"')
    words = sum(len(norm(t)) for _, t in fields)
    print(f'checked {len(fields)} text fields, {words} words, n={n}: {"FAIL" if hits else "OK"} ({len(hits)} shared n-grams)')
    sys.exit(1 if hits else 0)

if __name__ == '__main__':
    main()
