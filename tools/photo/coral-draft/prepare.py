#!/usr/bin/env python3
"""Prepare a rough coral cut-out draft and prompt for image generation.

Requires OpenCV and NumPy. The source image is never modified. Inspect the draft
before generation; segmentation can drop tentacles or retain unwanted material.
"""
import argparse
from pathlib import Path

import cv2
import numpy as np

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('reference', type=Path)
parser.add_argument('--out', type=Path, required=True, help='directory for draft.png and prompt.txt')
parser.add_argument('--box', required=True, help='x0,y0,x1,y1 in source image pixels, surrounding the colony')
args = parser.parse_args()
im = cv2.imread(str(args.reference), cv2.IMREAD_COLOR)
if im is None:
    parser.error('reference could not be read')
try:
    x0, y0, x1, y1 = map(int, args.box.split(','))
except ValueError:
    parser.error('--box requires four comma-separated integer coordinates')
h, w = im.shape[:2]
if not (0 <= x0 < x1 <= w and 0 <= y0 < y1 <= h):
    parser.error('box must be inside the source image and have positive area')
mask = np.zeros((h, w), np.uint8)
cv2.grabCut(im, mask, (x0, y0, x1-x0, y1-y0), np.zeros((1,65), np.float64), np.zeros((1,65), np.float64), 8, cv2.GC_INIT_WITH_RECT)
alpha = np.isin(mask, (cv2.GC_FGD, cv2.GC_PR_FGD)).astype(np.float32)[..., None]
background = np.full_like(im, (115, 105, 115))
draft = (im * alpha + background * (1-alpha)).astype(np.uint8)
draft = cv2.flip(draft, 1)
args.out.mkdir(parents=True, exist_ok=True)
if not cv2.imwrite(str(args.out / 'draft.png'), draft):
    raise SystemExit('could not write draft.png')
prompt = Path(__file__).with_name('prompt.txt').read_text()
(args.out / 'prompt.txt').write_text(prompt)
print(f'Wrote {args.out / "draft.png"} and {args.out / "prompt.txt"}; inspect the draft before generating.')
