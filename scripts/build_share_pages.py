#!/usr/bin/env python3
"""Build a copy of index.html at every page path, with that page's own link-preview tags.

The site is a single page app with clean paths (s/<id>/, c/fish/, about/...). Each path gets its own static index.html: a copy of the app shell with <base href> pointing at the site root, and its own
<title>, description and Open Graph tags. Link-preview crawlers (WhatsApp, Facebook, Telegram, X, Slack...) do not run
JavaScript, so these tags are what they show.

    s/<id>/index.html, s/<id>/v/<slug>/index.html   species and variants, og:image = og/<id>.jpg
    c/<cat>/, search/, g/<genus>/, about/, contribute/, developers/, designer-clownfish/, zoanthid-strains/, acropora-strains/, montipora-strains/, scolymia-strains/
    404.html                                         any other path (absolute <base>), the app shows "Not found"
    og/<id>.jpg                                      1200x630 preview image from the hero; og/default.jpg otherwise

The output is generated at deploy time by scripts/deploy_cloudflare.sh and is not committed.
Local previews run it with --fast (no images).

Usage: python3 scripts/build_share_pages.py [--site site] [--out site] [--fast]
"""
import argparse, html, json, os, re, sys, tempfile, urllib.request
from urllib.parse import quote, urlparse

from PIL import Image, ImageFilter

CATEGORIES = ['fish', 'coral', 'invertebrate', 'anemone', 'macroalgae']
OG_W, OG_H = 1200, 630
# Heroes used for the default card (records without their own hero), in order of preference.
DEFAULT_CARD = ['amphiprion-ocellaris', 'paracanthurus-hepatus', 'lysmata-amboinensis', 'fimbriaphyllia-ancora',
                'zoanthus-sp', 'entacmaea-quadricolor']
UA = 'ReefBase-build/1.0 (https://github.com/inventmarine/reefbase)'  # Wikimedia asks clients to name themselves


def commons_thumb(url):
    """A 960 px thumbnail URL for a Wikimedia Commons file, or None for any other host."""
    m = re.match(r'https://upload\.wikimedia\.org/wikipedia/commons/(thumb/)?([0-9a-f])/([0-9a-f]{2})/([^/?]+)', url or '')
    if not m:
        return None
    name = m.group(4)
    return f'https://upload.wikimedia.org/wikipedia/commons/thumb/{m.group(2)}/{m.group(3)}/{name}/960px-{name}'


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


def shell(template, base_href, title, desc, image, alt, url, kind='article'):
    """index.html with its own base, title, description and Open Graph tags.

    """
    e = lambda x: html.escape(x or '', quote=True)
    head = f'''<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{e(url)}">
<meta property="og:type" content="{kind}">
<meta property="og:site_name" content="ReefBase">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{e(url)}">
<meta property="og:image" content="{e(image)}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="{OG_W}">
<meta property="og:image:height" content="{OG_H}">
<meta property="og:image:alt" content="{e(alt)}">
<meta name="twitter:card" content="summary_large_image">'''
    out = template.replace('<head>\n', f'<head>\n<base href="{e(base_href)}">\n', 1)
    out = re.sub(r'<title>.*?</title>\n<meta name="description"[^>]*>', lambda m: '@@HEAD@@', out, count=1, flags=re.S)
    out = re.sub(r'<meta property="og:type".*?<meta name="twitter:card"[^>]*>\n?', '', out, count=1, flags=re.S)
    assert '@@HEAD@@' in out and '<base ' in out, 'index.html head layout changed'
    return out.replace('@@HEAD@@', head)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--site', default='site')
    ap.add_argument('--out', default=None, help='output root (default: the site folder)')
    ap.add_argument('--fast', action='store_true', help='skip the preview images (local previews)')
    a = ap.parse_args()
    site, out = a.site, a.out or a.site
    base = json.load(open(os.path.join(site, 'data/index.json')))['base_url'].rstrip('/') + '/'
    template = open(os.path.join(site, 'index.html')).read()
    os.makedirs(os.path.join(out, 'og'), exist_ok=True)

    recs = []
    for c in CATEGORIES:
        p = os.path.join(site, 'data', f'{c}.json')
        if os.path.exists(p):
            recs += json.load(open(p))
    heroes = {r['id']: os.path.join(site, hero(r)['file']) for r in recs if hero(r)}
    if not a.fast:
        default_card(heroes, os.path.join(out, 'og/default.jpg'))
    DEFAULT = (f'{base}og/default.jpg', 'Reef aquarium fish, corals and invertebrates')

    def web_photo(rid):
        """With no hero, the page shows the first web photo as the main photo. When that photo is on Wikimedia
        Commons (free licences only), its preview image is made from a 960 px copy. Other web photos are shop or
        site photos that the catalog only links to; they are never copied, so those records keep the default card."""
        p = os.path.join(site, 'data/web-photos', f'{rid}.json')
        if not os.path.exists(p):
            return None
        photos = json.load(open(p)).get('photos', [])
        # The first Commons photo of the standard form, else the first Commons photo.
        ph = next((x for x in photos if x.get('morph') in (None, 'standard') and commons_thumb(x.get('image'))), None) \
            or next((x for x in photos if commons_thumb(x.get('image'))), None)
        src = commons_thumb(ph and ph['image'])
        if not src:
            return None
        dst = os.path.join(out, 'og', f'{rid}.jpg')
        if not a.fast:
            try:
                req = urllib.request.Request(src, headers={'User-Agent': UA})
                with urllib.request.urlopen(req, timeout=30) as resp, tempfile.NamedTemporaryFile(suffix='.img') as tmp:
                    tmp.write(resp.read()); tmp.flush()
                    og_image(tmp.name, dst)
            except Exception as err:
                print(f'  web photo for {rid} not fetched ({err}); default card', file=sys.stderr)
                return None
        return f'{base}og/{rid}.jpg', f'{ph.get("title") or rid} (Wikimedia Commons)'

    def image_for(rid, h):
        nonlocal n_web
        if h and os.path.exists(os.path.join(site, h['file'])):
            if not a.fast:
                og_image(os.path.join(site, h['file']), os.path.join(out, 'og', f'{rid}.jpg'))
            return f'{base}og/{rid}.jpg', (h.get('alt') or {}).get('en', '')
        wp = web_photo(rid)
        n_web += bool(wp)
        return wp or DEFAULT

    n = imgs = n_web = 0
    meta = {}  # record id -> (path, depth, title, desc, image, alt), for the alias pages
    def write(path, depth, *args, canonical=None, **kw):
        nonlocal n
        d = os.path.join(out, path)
        os.makedirs(d, exist_ok=True)
        open(os.path.join(d, 'index.html'), 'w').write(shell(template, '../' * depth, *args, url=f'{base}{canonical or path}/', **kw))
        n += 1

    for r in recs:
        en = (r.get('content') or {}).get('en') or {}
        sci = r.get('scientific_name') or r['id']
        common = (en.get('common_names') or [None])[0]
        title = f'{common} ({sci}) · ReefBase' if common and common != sci else f'{sci} · ReefBase'
        desc = en.get('summary') or SITE_DESC
        h = hero(r)
        image, alt = image_for(r['id'], h)
        imgs += bool(h)
        write(f's/{r["id"]}', 2, title, desc, image, alt)
        meta[r['id']] = (f's/{r["id"]}', title, desc, image, alt)
        for v in r.get('variants') or []:
            slug = v['id'][len(r['id']) + 2:]
            ven = (v.get('content') or {}).get('en') or {}
            vname = (ven.get('common_names') or [slug])[0]
            vh = hero(v)
            vimage, valt = image_for(v['id'], vh) if vh else (image, alt)
            imgs += bool(vh)
            write(f's/{r["id"]}/v/{slug}', 4, f'{vname} ({sci}) · ReefBase', ven.get('summary') or desc, vimage, valt)
            meta[v['id']] = (f's/{r["id"]}/v/{slug}', f'{vname} ({sci}) · ReefBase', ven.get('summary') or desc, vimage, valt)

    # Retired ids (data/aliases.json): the page at the old path previews as the record that replaced it, with that
    # record's canonical URL; the app then moves the visitor to the live path. Withdrawn ids fall to 404.html.
    aliases = json.load(open(os.path.join(site, 'data/aliases.json'))).get('aliases', {})
    n_alias = 0
    for old, al in aliases.items():
        target = al.get('replaced_by')
        if not target or target not in meta:
            continue
        sp, _, vslug = old.partition('--')
        path = f's/{sp}/v/{vslug}' if vslug else f's/{sp}'
        if old in meta:
            continue  # never overwrite a live record's page
        tpath, *rest = meta[target]
        write(path, path.count('/') + 1, *rest, canonical=tpath)
        n_alias += 1

    # Other pages: their own title, the site description and the default card.
    index = json.load(open(os.path.join(site, 'data/index.json')))
    pages = [(f'c/{c["id"]}', f'{c.get("label") or c["id"]} · ReefBase') for c in index['categories']]
    pages += [('search', 'All species · ReefBase'), ('about', 'About ReefBase'), ('contribute', 'Contribute · ReefBase'),
              ('developers', 'Developers and AI agents · ReefBase'), ('designer-clownfish', 'Designer clownfish · ReefBase'),
              ('zoanthid-strains', 'Zoanthid strains · ReefBase'), ('acropora-strains', 'Acropora strains · ReefBase'),
              ('montipora-strains', 'Montipora strains · ReefBase'),
              ('scolymia-strains', 'Scolymia & Homophyllia strains · ReefBase')]
    genera = sorted({(r.get('scientific_name') or '').split()[0] for r in recs if r.get('scientific_name')})
    pages += [(f'g/{quote(g.lower())}', f'{g} · ReefBase') for g in genera]
    for path, title in pages:
        write(path, path.count('/') + 1, title, SITE_DESC, *DEFAULT, kind='website')
    # Any other path: absolute base, the app shows "Not found" (or follows an alias).
    open(os.path.join(out, '404.html'), 'w').write(
        shell(template, urlparse(base).path, 'Not found · ReefBase', SITE_DESC, *DEFAULT, url=base, kind='website'))
    print(f'pages: {n} paths ({n_alias} for retired ids) + 404.html, {imgs} preview images from heroes, {n_web} from Wikimedia Commons photos{" (skipped, --fast)" if a.fast else ""}')


if __name__ == '__main__':
    sys.exit(main())
