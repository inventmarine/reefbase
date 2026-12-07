# Web photos: the Variants carousel

A species page can show a carousel of real photos from Google Images, filtered by variant (a colour, an
established strain name or a life stage), so readers see how much one species varies. ReefBase stores links only:
the carousel shows Google's thumbnail, the enlarged view loads the original image from its site, and every photo
links to the page it comes from. The site reads `site/data/web-photos/<id>.json`; the format is in
`docs/data-model.md` ("Web photos").

## Add or refresh a species

Work files go to a private folder outside the repository (`$REEFBASE_PRIVATE_DIR/web-photos/`, called DIR below).

1. **Configure.** Add the species to `species.json`: the base query, the colour term, title fragments that must
   appear (`match`) and the variant filters. Always include `standard` (the species' usual look). Use established
   strain names where the hobby has them (several stores or hobby-wide), never one store's marketing name.
2. **Search** (one SerpApi search for the base query plus one per filter; the free plan has 250 a month):

   ```sh
   SERP_API_KEY=... python3 tools/web_photos/search.py tools/web_photos/species.json --out DIR --only <id>
   ```

   It keeps the top 30 results per search, drops duplicates and titles that name none of `match`, and writes
   `DIR/<id>/candidates.json`. Raw responses are cached, so a re-run spends nothing.
3. **Contact sheets.** `python3 tools/web_photos/sheets.py DIR --only <id>` downloads the thumbnails and writes
   numbered sheets of 20.
4. **Screen.** Give a Claude subagent `screen-brief.md` with the species' look-alikes. It looks at every sheet and
   writes `DIR/<id>/screen-numbers.json` (keep, variant, confidence and reason per tile). In the pilot it never
   kept a wrong species; people mostly corrected variant names.
5. **Review (optional).** The screening agent's picks are built as they are. For a manual check,
   `python3 tools/web_photos/review.py DIR` serves a page on `http://127.0.0.1:8750/`. Check the
   AI's picks, click photos to keep or reject, fix variants ("+ new variant…" adds a named one) and Save. That
   writes `DIR/<id>/curated.json` (and `variants.json` for added names).
6. **Build.**

   ```sh
   python3 tools/web_photos/build.py <id> DIR/<id>/curated.json --query "<base query>" \
       --filters "standard:Standard,green_splatter:Green Splatter,..."
   ```

   Every photo keeps its attribution (site name and page link), whatever the site. `--exclude-names` (a file of
   regular expressions) is only for dropping sites you do not want to show. The script removes tracking parameters
   from page links, drops duplicates, interleaves the variants for the "All" view and adds the species to
   `index.json`. Filters with no photos are left out.
7. **Check.** Serve `site/`, open the species page and click through a few photos.

For a one-off without an API key, `extract.js` copies the results of a Google Images page opened in the browser
(paste it in the console) in the same format as `candidates.json`.

## Notes

- Google thumbnails (`encrypted-tbn0.gstatic.com`) are stable for a long time but not forever. If some
  stop loading, refresh the species.
- `extract.js` reads Google's undocumented page data. If it copies 0 results, Google has changed its format.
- To remove a photo on request, delete its entry from the species file (or from `curated.json` and rebuild).

After adding or removing a file, run `python3 scripts/update_api.py` so the API manifest counts stay right (CI checks them).
