# Videos: the species page's Videos panel

A short list of YouTube videos about one species, from reputable channels, in English and Brazilian Portuguese.
Data format: `docs/data-model.md` ("Videos") and `site/schema/videos.schema.json`.

## Steps

1. Search (about 3 to 5 SerpApi searches; the free plan has 250 a month):

   ```
   SERP_API_KEY=... python3 tools/videos/search.py <id> --out $REEFBASE_PRIVATE_DIR/videos/ \
       --en "<English common name>" --sci "<scientific name>" --pt "<name Brazilian hobbyists use>"
   ```

   Read `candidates.md`. ★ marks channels from `channels.json`.
2. Choose at most 8 videos with the rules below (none is a valid outcome). For each one, open the watch page
   (`https://www.youtube.com/watch?v=<id>`, no key needed) and take the exact upload date, the length, whether
   embedding is allowed, and the channel's subscriber count.
3. Write `site/data/videos/<id>.json` and add the id to `site/data/videos/index.json`. Validate it against the schema.
   Order: the best English care video first, then other English videos, then other languages.
4. Open `#/s/<id>` on the local site: the panel shows, and pressing a card plays the video in place.

## Rules

- **About this species.** The video is mainly about this animal: care, feeding, behaviour, disease, breeding, a
  species spotlight or a documentary. Videos about a whole group ("5 tangs for your tank") are left out.
- **Reputable channel.** A channel from `channels.json`, a public aquarium, a research institute, or an established
  hobby channel (roughly 10k subscribers or more, several years of reef videos). Never stores, wholesalers or
  breeders selling the animal.
- **Long-form.** 1 to 30 minutes. No shorts, live streams, tank tours, compilations, re-uploads or unboxings.
- **Agrees with the profile.** Skip videos whose advice contradicts the profile (for example "great for
  beginners" for a species the profile rates moderate), and clickbait titles.
- **At least one Brazilian Portuguese video** when one passes the rules; Reef Show is the first place to look.
- **None is a normal result.** Many animals have no video specific to them: most designer clownfish, and
  peculiar or little-kept species. Then write no file; the page simply has no Videos panel. One or two good
  videos are fine too. A video that is not specifically about this animal never goes on the page.
- `why`: one line, at most 160 characters, on what the viewer learns. Write it from the title, the description
  and the channel; watch long videos before they go in.
- Add a channel to `channels.json` only after several of its species videos have passed these rules.
- Keep the curation notes (kept and rejected videos, with reasons) in `$REEFBASE_PRIVATE_DIR/videos/<id>/curation.md`.

After adding or removing a file, run `python3 scripts/update_api.py` so the API manifest counts stay right (CI checks them).
