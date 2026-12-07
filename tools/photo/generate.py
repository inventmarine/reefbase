#!/usr/bin/env python3
"""ReefBase photo generator: one self-contained component.

Inputs
  --subject  subject.json  facts about the animal (see SUBJECT below)
  --style    style id      tools/photo/styles/<id>.md (composition, light, format)
  --style-ref PATH  (0..3)  example photos whose *look* to match (never copied)
  --subject-ref PATH (0..3) photos of the same species, for anatomy and markings only
  --out DIR                 candidates are written here as cand-01.webp ...
  --n N                     number of candidates (default 1)

Outputs
  DIR/cand-XX.webp     1:1 WebP at the style's output size
  DIR/cand-XX.json     public metadata: model, style id/version, prompt hash, date, similarity check
  If REEFBASE_PRIVATE_DIR is set, the full prompt and reference paths are logged there (never in the repo).

SUBJECT (json)
  {"id": "...", "scientific_name": "...", "common_name": "...", "variant": null,
   "group": "fish", "subgroup": "clownfish", "adult_size_cm": 8,
   "appearance": "precise visual description. Fish: body shape, base colour, bars/spots with counts and positions, fin shapes
                  and edges, eye colour. Crustaceans: body colours, stripes, leg and antenna count and length, claws.
                  Corals/anemones: colony form, polyp or tentacle shape and tip shape, colours, how much skeleton shows",
   "scene": "habitat cue, e.g. in front of a bubble-tip anemone",
   "avoid": ["species-specific mistakes to prevent"]}

Key: GEMINI_API_KEY env var. Model: gemini-nano-banana-2.1 (override with --model; fallback gemini-3-pro-image).
"""
import argparse, base64, datetime, hashlib, io, json, os, re, sys, urllib.error, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
MODEL = 'gemini-nano-banana-2.1'


def load_style(sid):
    raw = open(os.path.join(HERE, 'styles', f'{sid}.md')).read()
    m = re.match(r'---\n(.*?)\n---\n(.*)', raw, re.S)
    meta = dict(re.findall(r'^(\w+):\s*"?([^"\n]+)"?$', m.group(1), re.M))
    return meta, m.group(2).strip()


def img_part(path, max_px=1024):
    from PIL import Image
    im = Image.open(path).convert('RGB'); im.thumbnail((max_px, max_px))
    b = io.BytesIO(); im.save(b, 'JPEG', quality=88)
    return {'inlineData': {'mimeType': 'image/jpeg', 'data': base64.b64encode(b.getvalue()).decode()}}


def build_prompt(subject, style_text, n_style, n_subject, subject_ref_mode='anatomy'):
    s = subject
    name = s['common_name'] + (f" ({s['variant']} variant)" if s.get('variant') else '')
    lines = []
    if n_style:
        lines.append(f'The first {n_style} attached image(s) are STYLE REFERENCES. Match their photographic look only: '
                     'lighting, depth of field, background treatment, framing and colour grading. They show other animals; '
                     'do not copy their animal, pose, background layout or any detail.')
    if n_subject and subject_ref_mode == 'faithful':
        # Styles with `subject_ref_mode: faithful` (macroalgae): the reference is the specimen to re-photograph.
        lines.append(f'The next {n_subject} attached image(s) show the SUBJECT SPECIES. Re-photograph that same kind of '
                     'specimen as a new photo: keep its growth form, density, branching, frond or segment shapes, '
                     'texture and true colours close to the reference, but do not copy it pixel for pixel. Follow the '
                     'STYLE GUIDE for viewpoint, mirroring, background and light.')
    elif n_subject:
        lines.append(f'The next {n_subject} attached image(s) show the SUBJECT SPECIES. Use them only to get anatomy, '
                     'proportions, markings and colours right. Do not copy their pose, background, framing or lighting. '
                     'Create a new, original photograph.')
    lines.append(f'Create an original photorealistic catalog photo of a {name}, {s["scientific_name"]}.')
    if s.get('appearance'): lines.append('Subject facts (must be exact): ' + s['appearance'])
    if s.get('adult_size_cm'): lines.append(f'It is about {s["adult_size_cm"]} cm across; render scale cues (sand grains, rock texture, nearby polyps) accordingly.')
    if s.get('scene'): lines.append('Scene: ' + s['scene'])
    if s.get('avoid'): lines.append('Avoid these species-specific mistakes: ' + '; '.join(s['avoid']) + '.')
    lines.append('STYLE GUIDE:\n' + style_text)
    return '\n\n'.join(lines)


def request_body(parts, aspect, size):
    """The generationConfig body for one image request. Shared by the realtime call and the batch route."""
    img_cfg = {'aspectRatio': aspect}
    if size and size != 'none': img_cfg['imageSize'] = size
    return {'contents': [{'role': 'user', 'parts': parts}],
            'generationConfig': {'responseModalities': ['IMAGE'], 'imageConfig': img_cfg}}


def image_from_candidates(data):
    """Pull the first inline image out of a generateContent response (or one batch inlinedResponse)."""
    for p in data.get('candidates', [{}])[0].get('content', {}).get('parts', []):
        if 'inlineData' in p: return base64.b64decode(p['inlineData']['data'])
    return None


def call(key, model, parts, aspect, size):
    body = request_body(parts, aspect, size)
    req = urllib.request.Request(f'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent',
                                 data=json.dumps(body).encode(), headers={'Content-Type': 'application/json', 'x-goog-api-key': key})
    try:
        with urllib.request.urlopen(req, timeout=300) as r: data = json.load(r)
    except urllib.error.HTTPError as e:
        raise SystemExit(f'API error {e.code}: {e.read()[:400].decode(errors="replace")}')
    raw = image_from_candidates(data)
    if raw is None: raise SystemExit('no image returned: ' + json.dumps(data)[:400])
    return raw


def dhash(img, n=16):
    g = img.convert('L').resize((n + 1, n))
    px = list(g.getdata())
    return [px[r * (n + 1) + c] > px[r * (n + 1) + c + 1] for r in range(n) for c in range(n)]


def similarity(a, b):
    """1.0 = identical structure. Generated images above ~0.80 vs a reference are near-copies."""
    ha, hb = dhash(a), dhash(b)
    return round(sum(x == y for x, y in zip(ha, hb)) / len(ha), 3)


def prep(subject, style, style_ref, subject_ref, note=''):
    """Build everything one subject needs: (subject, meta, style_text, prompt, parts, ref_images, style_ref3, subject_ref3).
    At most 3 style refs and 3 subject refs are used. `subject` may be a path or a loaded dict."""
    from PIL import Image
    if isinstance(subject, str): subject = json.load(open(subject))
    meta, style_text = load_style(style)
    sr, ur = style_ref[:3], subject_ref[:3]
    prompt = build_prompt(subject, style_text, len(sr), len(ur), meta.get('subject_ref_mode', 'anatomy'))
    if note: prompt += '\n\nCORRECTION FOR THIS RUN: ' + note
    parts = [img_part(p) for p in sr + ur] + [{'text': prompt}]
    ref_images = [Image.open(p).convert('RGB') for p in sr + ur]
    return subject, meta, style_text, prompt, parts, ref_images, sr, ur


def save_candidate(raw, out_dir, idx, meta, model, size, prompt, ref_images, subject, style, style_refs, subject_refs):
    """Resize the raw bytes to the style's output size, write cand-NN.webp + .json, and log the full prompt
    privately if REEFBASE_PRIVATE_DIR is set. Returns (path, public_info). Shared by the realtime and batch routes."""
    from PIL import Image
    px = int(meta.get('output_px', 1200))
    im = Image.open(io.BytesIO(raw)).convert('RGB'); im = im.resize((px, round(px * im.height / im.width)), Image.LANCZOS)
    path = os.path.join(out_dir, f'cand-{idx:02d}.webp'); im.save(path, 'WEBP', quality=86, method=6)
    sim = max([similarity(im, r) for r in ref_images] or [0])
    info = {'model': model, 'size': size, 'style': style, 'style_version': int(meta.get('version', 1)),
            'prompt_sha256': hashlib.sha256(prompt.encode()).hexdigest()[:16], 'reference_count': len(ref_images),
            'max_reference_similarity': sim, 'near_copy': sim >= 0.80,
            'generated_at': datetime.date.today().isoformat(), 'width': im.width, 'height': im.height}
    json.dump(info, open(path[:-5] + '.json', 'w'), indent=1)
    priv = os.environ.get('REEFBASE_PRIVATE_DIR')
    if priv:
        log = os.path.join(priv, 'generation-log', subject.get('id', 'unknown')); os.makedirs(log, exist_ok=True)
        with open(os.path.join(log, 'runs.jsonl'), 'a') as f:
            f.write(json.dumps({**info, 'file': os.path.abspath(path), 'prompt': prompt,
                                'style_refs': style_refs, 'subject_refs': subject_refs}) + '\n')
    return path, info


def next_index(out_dir):
    """The next free cand-NN index in out_dir (so repeated runs append)."""
    os.makedirs(out_dir, exist_ok=True)
    return len([f for f in os.listdir(out_dir) if re.match(r'cand-\d+\.webp$', f)]) + 1


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--subject', required=True); ap.add_argument('--style', default='catalog-hero')
    ap.add_argument('--style-ref', action='append', default=[]); ap.add_argument('--subject-ref', action='append', default=[])
    ap.add_argument('--out', required=True); ap.add_argument('--n', type=int, default=1); ap.add_argument('--model', default=MODEL)
    ap.add_argument('--size', default=None, help="override the style's image size (1K, 2K, 4K, or none for models without the option)")
    ap.add_argument('--note', default='', help='extra one-off correction for this run, e.g. "the tail was cropped"')
    a = ap.parse_args()
    key = os.environ.get('GEMINI_API_KEY') or sys.exit('GEMINI_API_KEY not set')
    subject, meta, style_text, prompt, parts, refs, sr, ur = prep(a.subject, a.style, a.style_ref, a.subject_ref, a.note)
    size = a.size or meta.get('size', '2K')
    start = next_index(a.out)
    for i in range(start, start + a.n):
        raw = call(key, a.model, parts, meta.get('aspect', '1:1'), size)
        path, info = save_candidate(raw, a.out, i, meta, a.model, size, prompt, refs, subject, a.style, sr, ur)
        print(json.dumps({'file': path, **info}))


if __name__ == '__main__':
    main()
