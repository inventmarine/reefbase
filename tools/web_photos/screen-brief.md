# Screening brief: web photos for a species' Variants carousel

You screen candidate photos from Google Images for one or more species. The kept photos appear on a
public reef-catalog page in a carousel, filtered by colour, so readers see how much the species varies.
Precision matters more than recall: a wrong species on the page is much worse than a missed good photo.

## Input, per species (DIR = the working folder given in your task)
- `DIR/<id>/sheets/sheet-NN.jpg`: numbered contact sheets, 20 tiles each. Look at every sheet (Read tool).
- `DIR/<id>/candidates.json`: the same photos in order (tile number = list position + 1), with the page
  `title`, `site` and `query_morph` (the colour that was searched). Titles help, but the photo decides.

## Decide for every tile
1. **Species.** Keep only if the photo clearly shows the target. For genus-level records (`...-sp`), any
   species of that genus counts. Watch the look-alikes named in your task.
2. **Photo quality.** Keep: one specimen, or one colony, filling a good part of the frame, sharp enough to see
   its structure, natural-looking colour (normal reef lighting or moderate blue). Reject: illustrations,
   diagrams, AI art, 3D models, skeletons only, collages of several specimens, photos cropped into a circle or with a
   round vignette (small thumbnails hide this: check the original when a store shows products on round backgrounds), frag trays or full tanks where the target
   is small, heavily blurred photos, and photos where blue actinic light hides the real colour.
   Do not judge logos here; step 6 does.
   AI art also hides in ordinary shop listings: reject a photo whose image file name starts with `hf_` and a date,
   or contains `ChatGPT`, `Gemini_Generated`, `DALL-E` or `Midjourney`, and one with a small four-pointed star in the
   bottom right corner.
3. **Duplicates.** If several tiles show the same specimen (same shape and pattern, even when cropped or
   lit differently), keep only the best one.
4. **Variant.** For kept photos, pick one filter id from the species' filter list. Use `standard` for the
   species' common, typical look (what most specimens in the trade look like). Use a colour only when the
   specimen clearly differs from that typical look; then pick the dominant colour of the
   tissue as it would look under normal reef light. Use rainbow or multicolour only for three or more
   distinct colours. Ignore the searched colour if the photo shows something else.
5. **Confidence.** high = clearly right; medium = probably right; low = doubtful (prefer rejecting).
6. **Logos.** Mark every tile that shows a logo, watermark or store name drawn on the image (`"logo": true`).
   Then count the photos that pass steps 1 to 3 (right species, good quality, not a duplicate), logos included:
   - **More than 40:** there is an abundance; reject photos with a logo (reason: "logo; enough clean photos"),
     except in a variant that would be left with fewer than 4 clean photos: there, keep its best logo photos
     up to 4 (reason starting "kept despite logo").
   - **40 or fewer:** a logo is never a reason to reject.
   Apply this before choosing the best photos per variant.

Aim for the best 4 to 10 photos per colour, not every acceptable one. When a colour has many good photos,
keep the most distinct specimens.

## Output, per species
Write `DIR/<id>/screen-numbers.json`, with one entry for **every** tile number:

```json
{"1": {"keep": true, "morph": "green", "confidence": "high", "logo": false, "reason": "neon green, sharp, single specimen"},
 "2": {"keep": false, "morph": "", "confidence": "high", "logo": true, "reason": "frogspawn, not hammer"}}
```

Keep each reason under 12 words. Write the file with a short Python one-off or the Write tool, and check that
it is valid JSON with one entry per tile. Do not change any other file.

Finally reply with one line per species: `<id>: kept N of M (per colour: ...); passing photos P, logo rule applied yes/no; main rejection reasons; doubts`.
