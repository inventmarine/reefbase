#!/usr/bin/env python3
"""Make numbered contact sheets of web-photo candidates for screening.

  python3 tools/web_photos/sheets.py DIR [--only id,id] [--per-sheet 20]

For each DIR/<id>/candidates.json: downloads the Google thumbnails to DIR/<id>/thumbs/ (cached), then writes
DIR/<id>/sheets/sheet-NN.jpg (5 columns, each tile numbered) and DIR/<id>/sheets/index.json (number -> image URL).
"""
import argparse, io, json, os, urllib.request
from PIL import Image, ImageDraw, ImageFont

TILE, COLS = 300, 5


def font(size):
    for p in ('/System/Library/Fonts/Helvetica.ttc', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'):
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('dir'); ap.add_argument('--only', default=''); ap.add_argument('--per-sheet', type=int, default=20)
    a = ap.parse_args()
    f = font(34)
    ids = a.only.split(',') if a.only else sorted(d for d in os.listdir(a.dir) if os.path.exists(os.path.join(a.dir, d, 'candidates.json')))
    for sid in ids:
        base = os.path.join(a.dir, sid)
        cands = json.load(open(os.path.join(base, 'candidates.json')))
        os.makedirs(os.path.join(base, 'thumbs'), exist_ok=True); os.makedirs(os.path.join(base, 'sheets'), exist_ok=True)
        tiles, index = [], {}
        for c in cands:
            p = os.path.join(base, 'thumbs', c['tbn'][:40] + '.jpg')
            if not os.path.exists(p):
                try:
                    raw = urllib.request.urlopen(f'https://encrypted-tbn0.gstatic.com/images?q=tbn:{c["tbn"]}', timeout=30).read()
                    Image.open(io.BytesIO(raw)).convert('RGB').save(p, 'JPEG', quality=88)
                except Exception as e:
                    print(f'  {sid}: thumbnail failed ({e})'); continue
            n = len(tiles) + 1
            tiles.append(p); index[n] = c['image']
        nsheets = 0
        for s in range(0, len(tiles), a.per_sheet):
            chunk = tiles[s:s + a.per_sheet]
            rows = (len(chunk) + COLS - 1) // COLS
            sheet = Image.new('RGB', (COLS * TILE, rows * TILE), 'white'); d = ImageDraw.Draw(sheet)
            for k, p in enumerate(chunk):
                im = Image.open(p); im.thumbnail((TILE - 8, TILE - 8))
                x, y = (k % COLS) * TILE, (k // COLS) * TILE
                sheet.paste(im, (x + (TILE - im.width) // 2, y + (TILE - im.height) // 2))
                label = str(s + k + 1)
                d.rectangle((x + 4, y + 4, x + 18 + 21 * len(label), y + 46), fill='black'); d.text((x + 10, y + 6), label, fill='yellow', font=f)
            nsheets += 1
            sheet.save(os.path.join(base, 'sheets', f'sheet-{nsheets:02d}.jpg'), 'JPEG', quality=85)
        json.dump(index, open(os.path.join(base, 'sheets', 'index.json'), 'w'), indent=1)
        print(f'{sid}: {len(tiles)} tiles on {nsheets} sheets')


if __name__ == '__main__':
    main()
