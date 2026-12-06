# Web photos: the Colour variants carousel

A species page can show a carousel of real photos from Google Images, filtered by colour, so readers
see how much one species varies. reefbase stores links only: the carousel shows Google's thumbnail, the
enlarged view loads the original image from its site, and every photo links to the page it comes from.
The site reads `site/data/web-photos/<id>.json`; the format is in `docs/data-model.md` ("Web photos").

## Add or refresh a species

1. **Search.** Open Google Images (`google.com/search?udm=2&q=...`) and run one search per colour
   (for example `green trachyphyllia coral`, `red trachyphyllia coral`) plus one plain species search.
2. **Extract.** On each results page, open the browser console and paste `extract.js`. It copies the
   results as JSON. Merge the pastes into one file, kept outside the repository (in your private working
   directory): this is raw search output.
3. **Curate.** Open the photos and keep the good ones:
   - Only this species, sharp, the whole animal visible, colours not distorted by filters.
   - Set `morph` on each photo you keep, by what the photo shows rather than which search found it.
   - Delete the rest (or leave `morph` empty).
   - Aim for 3 to 10 photos per morph, with no near-duplicates of the same specimen.
4. **Build.**

   ```sh
   python3 tools/web_photos/build.py trachyphyllia-geoffroyi curated.json \
       --query "Trachyphyllia geoffroyi coral" \
       --filters "green:Green,red:Red,orange:Orange,pink:Pink,blue:Blue & purple,rainbow:Rainbow" \
       --exclude-names "$PRIVATE_LIST"
   ```

   `--exclude-names` takes the private list of reference sources (one regular expression per line). Photos from those
   sources are dropped, so the file passes the commit guard. The script removes tracking parameters from
   page links, drops duplicates, interleaves the morphs for the "All" view and adds the species to `index.json`.
5. **Check.** Serve `site/`, open the species page and click through a few photos. Then commit.

## Notes

- Google thumbnails (`encrypted-tbn0.gstatic.com`) are stable for a long time but not forever. If some
  stop loading, refresh the species.
- `extract.js` reads Google's undocumented page data. If it copies 0 results, Google has changed its format.
- To remove a photo on request, delete its entry from the species file (or from `curated.json` and rebuild).
