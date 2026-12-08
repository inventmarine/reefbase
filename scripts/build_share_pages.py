#!/usr/bin/env python3
"""Build link-preview pages for sharing species and variant pages.

The site is a hash-routed single page (#/s/<id>). Link-preview crawlers (WhatsApp, Facebook, Telegram, X, Slack...)
do not run JavaScript and never send the #fragment, so every shared #/s/... link previews as the home page.

This writes, for every species and variant, a small static page with its own Open Graph tags that sends visitors on
to the app:

    s/<id>/index.html            -> #/s/<id>
    s/<id>/v/<slug>/index.html   -> #/s/<id>/v/<slug>
    og/<id>.jpg                  1200x630 preview image made from the hero (records without a hero use og/default.jpg)

The share URL is <base_url>s/<id>/ ; the Share button on species pages copies it.
The output is generated at deploy time (see .github/workflows/pages.yml) and is not committed.

Usage: python3 scripts/build_share_pages.py [--site site] [--out site]
"""
import argparse, html, json, os, sys

from PIL import Image, ImageFilter

CATEGORIES = ['fish', 'coral', 'invertebrate', 'anemone', 'macroalgae']
OG_W, OG_H = 1200, 630
# Heroes used for the default card (records without their own hero), in order of preference.
DEFAULT_CARD = ['amphiprion-ocellaris', 'paracanthurus-hepatus', 'lysmata-amboinensis', 'fimbriaphyllia-ancora',
                'zoanthus-sp', 'entacmaea-quadricolor']
SITE_DESC = 'An open, community-built catalog of reef aquarium fish, corals and invertebrates with care facts in metric units.'


def hero(rec):
    return next((m for m in rec.get('media', []) if m.get('role') == 'hero'), None)


def og_image(src, dst):
    """The hero, whole, centred on a blurred and darkened copy of itself, at 1200x630."""
    im = Image.open(src).convert('RGB')
    bg = im.copy()
    scale = max(OG_W / bg.width, OG_H / bg.height)
    bg = bg.resize((round(bg.width * scale), round(bg.height * scale)), Image.LANCZOS)
    left, top = (bg.width - OG_W) // 2, (bg.height - OG_H) // 2
    bg = bg.crop((left, top, left + OG_W, top + OG_H)).filter(ImageFilter.GaussianBlur(28))
    bg = Image.blend(bg, Image.new('RGB', bg.size, (10, 30, 50)), 0.35)
    scale = min(OG_W / im.width, OG_H / im.height)
    fg = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
    bg.paste(fg, ((OG_W - fg.width) // 2, (OG_H - fg.height) // 2))
    bg.save(dst, 'JPEG', quality=82, optimize=True, progressive=True)


def default_card(heroes, dst):
    """Up to three heroes side by side."""
    picks = [heroes[i] for i in DEFAULT_CARD if i in heroes][:3]
    card = Image.new('RGB', (OG_W, OG_H), (18, 53, 91))
    if picks:
        w = OG_W // len(picks)
        for n, p in enumerate(picks):
            im = Image.open(p).convert('RGB')
            scale = max(w / im.width, OG_H / im.height)
            im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
            left, top = (im.width - w) // 2, (im.height - OG_H) // 2
            card.paste(im.crop((left, top, left + w, top + OG_H)), (n * w, 0))
    card.save(dst, 'JPEG', quality=82, optimize=True, progressive=True)


def page(base, depth, route, title, desc, image, alt, url):
    e = lambda s: html.escape(s or '', quote=True)
    up = '../' * depth
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{e(url)}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="ReefBase">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{e(url)}">
<meta property="og:image" content="{e(image)}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="{OG_W}">
<meta property="og:image:height" content="{OG_H}">
<meta property="og:image:alt" content="{e(alt)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="robots" content="noindex, follow">
<script>location.replace('{up}' + (location.hash.length > 1 ? location.hash : '#{route}'));</script>
</head>
<body><p><a href="{up}#{e(route)}">{e(title)}</a></p></body>
</html>
'''


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--site', default='site')
    ap.add_argument('--out', default=None, help='output root (default: the site folder)')
    a = ap.parse_args()
    site, out = a.site, a.out or a.site
    base = json.load(open(os.path.join(site, 'data/index.json')))['base_url'].rstrip('/') + '/'
    os.makedirs(os.path.join(out, 'og'), exist_ok=True)

    recs = []
    for c in CATEGORIES:
        p = os.path.join(site, 'data', f'{c}.json')
        if os.path.exists(p):
            recs += json.load(open(p))
    heroes = {r['id']: os.path.join(site, hero(r)['file']) for r in recs if hero(r)}
    default_card(heroes, os.path.join(out, 'og/default.jpg'))

    def image_for(rid, h):
        if h and os.path.exists(os.path.join(site, h['file'])):
            dst = os.path.join(out, 'og', f'{rid}.jpg')
            og_image(os.path.join(site, h['file']), dst)
            return f'{base}og/{rid}.jpg', (h.get('alt') or {}).get('en', '')
        return f'{base}og/default.jpg', 'Reef aquarium fish, corals and invertebrates'

    n = imgs = 0
    for r in recs:
        en = (r.get('content') or {}).get('en') or {}
        sci = r.get('scientific_name') or r['id']
        common = (en.get('common_names') or [None])[0]
        title = f'{common} ({sci}) · ReefBase' if common and common != sci else f'{sci} · ReefBase'
        desc = en.get('summary') or SITE_DESC
        h = hero(r)
        image, alt = image_for(r['id'], h)
        imgs += bool(h)
        route = f'/s/{r["id"]}'
        d = os.path.join(out, 's', r['id'])
        os.makedirs(d, exist_ok=True)
        open(os.path.join(d, 'index.html'), 'w').write(page(base, 2, route, title, desc, image, alt, f'{base}s/{r["id"]}/'))
        n += 1
        for v in r.get('variants') or []:
            slug = v['id'][len(r['id']) + 2:]
            ven = (v.get('content') or {}).get('en') or {}
            vname = (ven.get('common_names') or [slug])[0]
            vh = hero(v)
            vimage, valt = image_for(v['id'], vh) if vh else (image, alt)
            imgs += bool(vh)
            route = f'/s/{r["id"]}/v/{slug}'
            d = os.path.join(out, 's', r['id'], 'v', slug)
            os.makedirs(d, exist_ok=True)
            open(os.path.join(d, 'index.html'), 'w').write(page(
                base, 4, route, f'{vname} ({sci}) · ReefBase', ven.get('summary') or desc, vimage, valt,
                f'{base}s/{r["id"]}/v/{slug}/'))
            n += 1
    print(f'share pages: {n} pages, {imgs} preview images, default card from {len([i for i in DEFAULT_CARD if i in heroes][:3])} heroes')


if __name__ == '__main__':
    sys.exit(main())
