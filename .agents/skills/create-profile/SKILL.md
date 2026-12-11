---
name: create-profile
description: Create or refresh one species profile (text in en and pt-BR, the hero photo, the Variants carousel and the Videos panel)
argument-hint: <species-id> [--text-only | --photo-only | --web-photos-only | --videos-only]
---

Create the ReefBase profile for species `$ARGUMENTS` (a baseline id; it may be an old genus name).

The output is `data/species/<group>/<id>.json` (valid against `site/schema/species.schema.json`)
and `site/media/<id>/hero-01-<hash8>.webp` (the content hash in the name changes the URL when a photo is replaced). Work in the order below, except that step 6 (web photos) runs before step 5 (photo), because the hero reference comes from the web photos. Stop and report if a step fails.

## 0. Preconditions

- `REEFBASE_PRIVATE_DIR`, `REEFBASE_GEMINI_PROJECT` and `REEFBASE_GEMINI_ACCOUNT` are set (in the gitignored `.claude/settings.local.json`). All reference material and
  working files live there, never in the repository.
- The image step needs `GEMINI_API_KEY`. Fetch it only inline in the command that uses it:
  `GEMINI_API_KEY=$(gcloud secrets versions access latest --secret=GEMINI_API_KEY --project=$REEFBASE_GEMINI_PROJECT --account=$REEFBASE_GEMINI_ACCOUNT) python3 tools/photo/generate.py ...`
  Never write the key to a file or print it.
- The web-photo and video searches need `SERP_API_KEY`. It lives in the macOS Keychain (service `SERP_API_KEY`), so
  every worktree can read it; fetch it only inline:
  `SERP_API_KEY=$(security find-generic-password -s SERP_API_KEY -w) python3 tools/web_photos/search.py ...`
  Never copy it into a `.env`, a file or the output.

## 1. Context

Run `python3 tools/profile/context.py <id>`. Read the resulting `context.json`:
`baseline` (consensus facts), `evidence` (per-source votes, sources anonymised as A, B, C),
`listings` (reference names, descriptions and images) and the photo reference candidates.

## 2. Facts

Decide every structured field from the evidence plus your own knowledge of the species.

- Sources are evidence, not votes. When they disagree, decide the value yourself:
  1. Write down what each source says and what you know about the species (husbandry literature, FishBase, WoRMS).
  2. Ask which value is true for a typical captive animal kept by a typical hobbyist. Shop values lean toward
     selling (smaller tanks, easier care) or toward caution (expert-only labels on hardy animals); weigh them as such.
  3. Pick the value you can defend in one sentence. Majority and caution break a tie only when your own
     knowledge does not settle it.
  4. Make the text agree with the value: a `care_level` of `moderate` cannot sit next to "a good choice for a beginner".
  5. Report every field you decided against the majority, with its one-sentence reason.
- `care_level` means: `easy` = hardy, eats prepared food, suits a first stable tank; `moderate` = needs a mature
  tank, stable water or some feeding effort; `difficult` = specialised diet, sensitive or large-system needs;
  `expert` = most specimens die in captivity even with good care.
- Correct values that are wrong for the species even if all sources agree.
- `scientific_name`, `authority`, `family` and `taxonomy` follow the accepted name in WoRMS.
- Ids are permanent: once published, an id never changes and is never deleted (apps store them; see `docs/api.md`).
  A new record's `id` is the slug of the accepted scientific name at creation time (`fimbriaphyllia-ancora`).
  When WoRMS has moved a species that already has a record, keep its id and file name, update `scientific_name`,
  `authority`, `family` and `taxonomy`, and put the old combination in `synonyms` and in `other_names` with kind
  `former`. When the baseline id is an old name with no published record yet, write the record under the accepted
  name and add the old id to `site/data/aliases.json` (`replaced_by` the new id); every synonym, slugified, must be
  the record's own id or an alias of it. `build_temp_data.py` and the normalizer read `synonyms`, so listings and the
  generated record under the old name fold into the record. A published record that has to go (duplicate, bogus)
  is removed only with an alias entry; `scripts/update_api.py` refuses otherwise.
- Set `"profile": "curated"` (right after `id`).
- Check `native_range` against WoRMS or FishBase. Baseline ranges can be wrong.
- `min_tank_size` is in litres and rounded to 5 L (to 10 L above 100 L).
- `max_size_cm` is the typical adult size in aquariums (colony diameter for corals). Mention the wild maximum in the text only if it differs a lot.
- `other_names` holds only names of the base species: common names, trade names and names in other languages.
  It never repeats the display name. Morph and locality names go to `variants`. Remove listing titles, breeder line
  names and shop-branded names (®, ™, a shop prefix, "- Wild", "& Shrimp Pair").
- Never create a variant record without its own hero photo in `media`. The site must never show a text-only variant
  (a name and a summary with no photo). Juveniles, sexes, colour forms and localities without a photo go in the species
  text and, when there are at least 2 good web photos, as a chip in the Variants carousel (step 6), never in `variants`.
  Named zoanthid, Acropora and Montipora strains are the only exceptions (see step 6). When a photo-less variant turns up in an existing record,
  remove it and alias its id to the species in `site/data/aliases.json`.
- Variants use the name hobbyists search for: a generic phenotype name (black, snowflake, misbar, longfin...) or an
  established hobby nickname (Black Ice, Frostbite, Lightning, Forest Fire). Drop ® and ™, shop or breeder prefixes,
  and shop- or breeder-branded line suffixes and grade names.
- One variant per morph family. Modifiers (black, extreme, semi, special, bullet holes, wide-bar, longfin when combined
  with a pattern) are not variants of their own: list the combined names in the variant's `content.<lang>.common_names`
  (the first is the display name) and explain the modifiers in its `description`.
- A variant's `content.<lang>.description` says how it differs from the wild form; the site shows it on the variant page.
  Care, tank and behaviour stay on the species; a variant sets `care` or `tank_requirements` only when they really differ.
- Crosses between two species (ocellaris x percula) get their own record with `rank: "hybrid"` and `hybrid_of`,
  in the group folder of the parents. Their morphs are variants of the hybrid record.
- `data/defaults.json` holds the water ranges per group. Leave `tank_requirements.water` out when the species fits them.
- Fields by group:
  - Fish: `swim_zone`, `lid_required`, `venomous`, `behaviour`.
  - Invertebrates: `swim_zone` (bottom for crawling animals), `lid_required`, `behaviour`. No coral fields such as `growth_rate`.
  - Corals and anemones: `lighting`, `par`, `flow`, `placement`, `growth_rate`, `growth_form`, `diet`, `aggression`,
    `supplements`, `fluorescence`, plus `colors` (daylight colours of the standard form, most visible first) and
    `content.<lang>.colour` (one phrase, at most 160 characters: tissue, polyp or tentacle, disc and mouth colours in
    daylight, and the main colour forms). All are required; the site shows them in the "Coral care" panel.
    No `swim_zone`, `lid_required` or `venomous`.

## 3. Text

Write `content.en` and `content.pt-BR`: `common_names`, `summary`, `description`, `care`, `feeding`, `behaviour`.

- Write from the facts, not from the reference descriptions. Do not paraphrase them sentence by sentence.
- `summary`: one sentence, at most 160 characters. Variant summaries have the same limit.
- `description`: why this animal is interesting, in plain prose.
  - Open with its most striking fact: fame (films, popularity in the hobby), a remarkable symbiosis, an unusual
    biology or a reputation. Every species has a different hook; pick the strongest one you can back with the evidence or a nameable source.
  - Then what makes it appealing or notable to reef keepers, and its natural history.
  - Name the species it is commonly confused with, by name only, without telling-apart details.
  - Do not describe its looks (colours, bars, fins, size). The photo shows that, and size is in the facts table.
- `care`: who it suits, minimum tank, captive-bred vs wild, the one thing that most often goes wrong, and by group:
  how many to keep together (fish, invertebrates); acclimation, copper and moulting (crustaceans);
  light, flow, spacing from neighbours and placement (corals and anemones).
- `feeding`: what, how often, and any feeding difficulty.
- `behaviour`: social structure, aggression, and breeding if relevant.
- **Never make up information.** Every statement comes from the evidence (the facts, the sources, the photos you
  actually looked at) or is well established and could be backed by a source you can name. Do not invent history,
  originators, dates, popularity or rankings ("classic", "better-known", "most common", "famous", "first"), links
  between strains, or comparisons with animals or strains whose look you have not checked. When unsure, leave it out.
  Subagents that write text get this rule in their brief, and their output is checked for it before publishing.
- Plain, direct sentences. Metric units. No marketing language. No source names, shop names or prices.
- pt-BR is written for Brazilian hobbyists, using their usual terms (ração, artêmia, aquário marinho), not a literal translation.

## 4. Text checks

- `python3 tools/profile/check_originality.py data/species/<group>/<id>.json $REEFBASE_PRIVATE_DIR/profile-work/<id>/context.json`
  must print OK. If it fails, rewrite the reported passages.
- Validate the record against `site/schema/species.schema.json` (Draft 2020-12) with `jsonschema`.

## 5. Photo

**Fish: use the `reefbase-fish-hero` skill instead of everything below** (`/reefbase-fish-hero <id>`, after step 6).
It makes the 4:3 hero from the curated web photos, fully automated. It runs in pair mode (male above, female below)
when the curated photos have both sexes and they look clearly different, and in single mode otherwise. It picks its
own photos, makes one image (at most two), checks it itself and publishes it (record, `site/data/fish.json`,
`update_api.py`). There is no before/after sheet and no wait for a go: the user decided on 2026-12-08 that fish heroes
are automated and reviewed afterwards. Put its report (mode, photos chosen, generations, drifts) in the step 9 report.
If it can't make a hero (no curated photos), the page keeps no hero and shows its first web photo.

Bottom-dwelling fish get their own pose (user, 2026-12-09). Scorpionfish, stonefish, stingfish and waspfish (subgroup
`scorpionfish`), coral crouchers, frogfish, batfish, seamoths and flatheads have no swim bladder and rest on the bottom:
their hero shows the fish resting on sand or rock, never floating. Flatfish and rays are shown from directly above.
The `reefbase-fish-hero` skill picks the matching prompt template (`prompt-single-bottom.md`, `prompt-single-flat.md`);
review rejects a bottom fish that floats or hovers.
Eels (morays, ribbon eels, snake eels; not garden eels) never hover either: their hero shows the whole eel out in the
open, moving along the sand with the body touching it, never inside a cave, which would hide the body needed for
identification (`prompt-single-eel.md`). Flying gurnards use the bottom template too.

Everything below in this step applies to the other groups (corals, anemones, invertebrates, macroalgae).

The photo component is `tools/photo/generate.py`. It takes the subject facts, a style id and reference photos.
Run step 6 (web photos) first: the hero is generated from the best screened web photo.

For corals (stony and soft), the default since 2026-12-09 (user decision) is the draft-assisted re-render in `tools/photo/coral-draft/README.md`, generated with the built-in image tool of a Codex session (no Gemini credit needed). Mirror the cut-out draft left-to-right before generation and keep the original reference untouched; verify the candidate retains that mirrored orientation. Use `reference-rephoto` with Gemini only when the cut-out draft is unsuitable or the Codex result fails review. Review and publication rules below still apply; record the real generator and method.

Two styles:
- `reference-rephoto` (the default for macroalgae, corals, anemones and any organic, irregular subject where
  generated catalog portraits look like plastic decor): the best real photo of the species is the only reference,
  and the result is a new, super-realistic photo that stays close to it: same growth form, density, shapes,
  texture and true colours, with the composition mirrored, the camera moved slightly and the background replaced
  by a clean reef tank. The style sets `subject_ref_mode: faithful`.
- `catalog-hero` (shrimp and other mobile invertebrates; fish use `reefbase-fish-hero`, above): `--style-ref` for the look, `--subject-ref` for anatomy only.

1. Write `$REEFBASE_PRIVATE_DIR/profile-work/<id>/subject.json` (format in the `generate.py` docstring):
   - `appearance`: start with proportions in numbers, then the exact visual facts for the group (counts and positions
     of bars, spots, legs and antennae; fin, tentacle, polyp, frond, branch, bladder or segment shapes; daylight colours).
   - `scene`: the habitat cue (sand or bare rock for sessile subjects and bottom-dwellers, host anemone for clownfish),
     with nothing else in the foreground.
   - `avoid`: the mistakes that would turn the image into a look-alike species or a morph, plus the group's usual
     defects.
   - Long-antenna animals (shrimp): put the framing in the first `--note`: body at about 40–50 % of the frame width in
     the lower half, antennae arching back over the body and fully inside the frame, head pointing right.
2. Choose the reference (`reference-rephoto`):
   - Make a contact sheet of the screened keeps for each species (`DIR/<id>/screen-numbers.json` and `DIR/<id>/thumbs/`,
     with the tile number on each thumbnail; a thumbnail's file name is the start of the candidate's `tbn`), and look at it.
   - Pick the best one: no logo, watermark or text overlay; sharp; the subject fills a good part of the frame and is
     clearly shown in its typical, standard form; daylight colours preferred. Prefer an aquarium photo to a cut-out
     on white, and a large original to a small one.
   - Download the full-size original into its own folder, `$REEFBASE_PRIVATE_DIR/profile-work/_refs-<batch>/`
     (`curl -sL -A 'Mozilla/5.0'`; Python's `urllib` fails on some certificates), convert it to JPEG (max 2048 px) with
     `python3 -I` and PIL, and look at it at full size: watermarks are often invisible on the thumbnail. If it has
     one, pick the next photo.
   - If the best original is small (under about 600 px) or shows only part of the form, add a second reference
     (two `--subject-ref`), and say in the `--note` which features both share.
   - Never edit, crop, flip or clean the reference itself; it is only sent to the generator.
3. Generate all heroes of a batch with one `tools/photo/batchgen.py` manifest (JSONL, one job per species:
   `{"subject": ".../subject.json", "out": ".../photos-rN", "style": "reference-rephoto", "subject_ref": ["..."], "n": 1}`),
   with no `style_ref`. Generate one image per species (`"n": 1`), never a sample to choose from. Run `--dry-run`
   first; 10 images or fewer run in realtime, more go to the Batch API (half price, minutes to hours). An image the user supplies goes in as it is (point 7).
4. Make a before/after contact sheet: for each species the reference on the left and the candidate on the right,
   labelled with the similarity to the reference and to its left-right mirror (`similarity` and `dhash` in
   `generate.py`; the tool's `near_copy` flag compares only the unmirrored reference). Review every candidate. Reject it for:
   - wrong anatomy or growth form, or a look-alike species;
   - an artificial look: a neat, symmetric, arranged plant on a pedestal rock, plastic decor, a 3D-render look;
   - anything carried over from the reference that is not the organism (logo, text, jar, plug, hand, glass edge);
   - blue-only light, a second organism in focus, text or hands.
   The similarity scores and the `near_copy` flag are shown on the sheet for information only; they are not a
   reason to reject, and `publish.py` does not check them.
   Framing alone is not a reason to run another round.
5. Do not ask the user to review the candidates and do not wait for a go: publish every candidate that passes your
   own review (point 7). The user decided on 2026-12-08 that heroes of every group are published first and reviewed
   afterwards. The user reports a hero they don't like and asks for a regeneration. Put the sheet's path in the step 9 report.
6. Rerun only what fails, with a better reference or a `--note` naming the defect, again with one image (`--n 1`).
   If a species has more than one passing candidate (an older round, say), publish the one closest to the reference.
   At most 3 rounds; round 3 may use `--model gemini-3-pro-image`. If none passes, the page keeps no hero (the site
   then shows the first web photo in the photo slot), and the report says why.
7. Publish the chosen one with
   `python3 tools/photo/publish.py <cand.webp> data/species/<group>/<id>.json --alt-en "..." --alt-pt "..."`.
   Alt text describes what the photo shows, in one sentence. For an image the user supplies, convert it to WebP and
   write a `.json` next to it (`model: "user-supplied"`, `style: "user"`, `style_version: 1`, `generated_at`, `width`,
   `height`), then publish it the same way.
8. Copy the updated record into `site/data/<group>.json` (replace the record with the same id), run
   `python3 scripts/update_api.py` and `--check`, and open the page.

## 6. Variants carousel (web photos)

Every species gets a Variants carousel of Google Images photos, like the yellow tang. Follow
`tools/web_photos/README.md`: add the species to `tools/web_photos/species.json`, run `search.py` and
`sheets.py`, screen with a subagent and `screen-brief.md`, then build `site/data/web-photos/<id>.json`.

- Variants: always `standard` (the usual look), then established strain names (used by several stores or
  hobby-wide, mapped from store marketing names), colours where no strain name covers the look, and life stages
  or sex forms for fish where they look different. Drop variants with fewer than 2 good photos.
- Build straight from the screening agent's picks; the user trusts its judgement and does not review them.
  `review.py` stays available for a manual check when the user asks for one.
- No photo with a logo, watermark or text overlay goes into a carousel, even when the screener kept it; the first photo becomes the card image.
- If a species has fewer than 4 good photos, ship the clean ones anyway (even one), best photo first. Write no file only when
  there is no clean photo at all (user, 2026-12-09).

### Zoanthids are managed by strain

*Zoanthus* and *Palythoa* (zoanthids) are profiled through their named strains, not colours:

a. **Strains, not colours.** The genus record (`zoanthus-sp`, `protopalythoa-sp`) holds each named strain
   (Utter Chaos, Rasta, Red People Eater...) as a `morph` variant with its own page, listed on `#/zoanthid-strains`.
   Find strains in the scraped catalogs (names used by 2+ stores) and in the owner's shop; get the strain list
   approved by the user before searching. A new strain is a new variant on the genus record, never a new species.
c0. **Strain texts are profiles, not photo captions.** Build each strain's about from the scraped store listings that
   sell it (species label, colour wording, grafted or not, other names it is sold under, how many sellers list it) and
   from the page titles of its web photos; use the photos only to confirm colours. Open with what the strain is (a
   trade name for a <colour> <species>, or a graft of ...), then its look as a fact about the coral, then other names
   and label disagreements, then a short caveat. Never write "the photos show", "in the photos" or any photo/picture
   wording. Compare it only with strains whose records you read, and make no claim about a strain's fame, age, origin
   or relation to another strain unless a source says so.
b. **Every strain gets a Google Images search.** Each strain is a filter in `species.json` with its own query
   in `queries` ("<strain> zoanthids", or "<strain> palythoa"), so one search per strain, screened and built into the
   genus web-photo file under the morph id (variant slug with `_` for `-`). The strain page shows those photos
   and a "See more on Google" link for the strain; a strain whose search finds no trustworthy photos still shows a
   "Search Google Images" link, so never drop a strain from the record only because its search came back empty.
c. **No search budget left?** The product photos on the store pages that sell the strain (from the scraped dumps)
   can stand in: put them in the curated list with `thumb` (a small image URL) instead of `tbn`, keeping `page`,
   `site` and `title` for attribution. Drop combo packs, duplicates, circle-cropped or vignetted product shots and photos that don't show the strain's polyps.

### Acropora and Montipora are managed by strain too

Acropora and Montipora strains follow the zoanthid rules above (c0, b, c), with these differences:

- A strain is a `morph` variant on the **species** it is sold as (Royal Flush on `acropora-millepora`, Cherry Bomb
  on `acropora-tenuis`); a strain whose species the trade does not agree on goes on the genus record `acropora-sp`.
  They are listed by species on `#/acropora-strains`. Montipora works the same way (Forest Fire on
  `montipora-digitata`, genus-level strains on `montipora-sp`), listed on `#/montipora-strains`.
- The scraped catalogs give few names used by 2+ stores (most SPS listings come from one store), so the strain list
  is a shortlist of hobby-wide names drafted from the dumps and trimmed by the user.
- Search queries are "<strain> <epithet> acropora" ("<strain> acropora" for genus-level strains and names that already
  carry the nickname, such as "Oregon Blue Tort"); "<strain> montipora" for Montipora. Grafted pieces (several
  strains joined on one frag) are not strains, unless the trade sells the graft under one established name
  (Contraband Digitata); then its text says it is a graft and names the corals joined.

## 7. Videos

Follow `tools/videos/README.md`: search with `tools/videos/search.py` (3 to 5 SerpApi searches, key in `SERP_API_KEY`,
loaded inline from the Keychain, see step 0), then choose the videos and write `site/data/videos/<id>.json`.

- Only videos specifically about this animal, from reputable channels, with at least one in Brazilian Portuguese
  when one passes the rules.
- No video is a normal outcome (most designer clownfish, rare or little-kept species). Then write no file and say so
  in the report. Never pad the list with videos about the group or the hobby in general.
- Keep the curation notes in `$REEFBASE_PRIVATE_DIR/videos/<id>/curation.md`.

## 7a. Featured articles (optional)

Add an article when the user names it or when a reputable publication has a clearly species-specific article.
Verify the link, title, publisher and date, then write a short original description in English and Brazilian
Portuguese in `site/data/articles/<id>.json`. Never invent an entry. The API updater generates the articles index.

## 8. Site

- `python3 scripts/build_temp_data.py $REEFBASE_PRIVATE_DIR/dumps/_merged/species.json`. Curated records replace the generated ones.
  It ends by running `scripts/update_api.py`, which sets `updated_at`, rewrites `site/data/changes.json` and the manifest
  `site/data/index.json`, and copies `updated_at` back into the profile file. `python3 scripts/update_api.py --check` must print `API OK`.
- Open `#/s/<id>` on the local site and check the photo, the texts, the tables, the Variants carousel (open one photo) and the Videos panel (press one card). Check the Featured articles panel when present.
- Run the source-name check before staging: `git diff --cached` (except the attribution files in `site/data/web-photos/`, `site/data/videos/` and `site/data/articles/`) must not contain any pattern from
  `$REEFBASE_PRIVATE_DIR/.blocked-names`. The pre-commit hook enforces this.

## 9. Report

List the decided facts that differ from the baseline, with the reason, the originality and schema results,
the published photo, the number of rounds and the before/after sheet's path (for the user to check afterwards), the web photos per variant, the videos kept (or why there are none), and open questions for the user. Do not commit.

## Rules

Facts that apply to every profile. Keep this list current: add a rule when a run shows a new one,
and edit or delete a rule when it stops being true. State the fact only, not how it was found.

- The schema limits `summary` to 160 characters for species and variants.
- Visual identification belongs to the photo and to `subject.json`, not to the profile text. Variant summaries follow the same rule: every variant has its own photo.
- Anatomical details such as spine counts or edging thickness confuse readers. Use them only in `subject.json`.
- `context.py` source letters change per species. A letter never identifies the same source across species.
- The style source (`is_style_source: true`) is used for the look of photos only. Its texts and facts count as evidence like any other source.
- Reference images of the subject species from the style source are never sent to the generator, so the output cannot be a near-copy of a published image.
- Generated free-swimming fish fill about 85–90 % of the frame width. `--note` corrections do not change framing.
- Style-source coral photos are top-down, blue-lit shots on black with text captions, so they are not usable as style references.
- Published heroes (`catalog_hero_refs`) are valid style references for any group.
- Reference temperament votes for clownfish split between peaceful and semi-aggressive. Clownfish are `peaceful` with `territorial` and `conspecific_aggressive` behaviours.
- Shop listings give minimum tank sizes that differ by up to 10× for the same species (20–100 L for clownfish, 250–800 L for tangs, 10 L for cleaner shrimp). Use the size that suits an adult pair or the adult animal, not the smallest value: at least 75 L for any shrimp or small fish, and at least 600 L and 180 cm length for tangs over 20 cm.
- Shrimp gobies and tangs jump. Their `lid_required` is `yes` or `recommended` even when the baseline says `no`.
- A variant has one `origin_type`. Leave it out when the variant is sold both wild and captive-bred.
- In side view a caridean shrimp shows three pairs of walking legs on the ground, with the two front pairs and the third maxillipeds held forward.
- WoRMS family names often differ from the trade's: *Lysmata* is in Lysmatidae, hammer, frogspawn and branching octopus corals are in *Fimbriaphyllia*.
- Branching "hammer" corals in the trade are often *Fimbriaphyllia paraancora*, a different species, not a variant.
- The schema has no value for goby–shrimp partnerships, copper sensitivity, moulting, feeding less than daily, or coral propagation by fragging. These go in the text only.
- The Gemini image API is paid first from the monthly Google AI Pro plan credit (10 US dollars), then from prepaid credit on its Google project. Promotional credit only applies while the prepaid balance is above zero. An HTTP 402 `RESOURCE_EXHAUSTED` error means both are used up; it is not a prompt problem. Credit must be bought on the project that owns the API key (find it with `gcloud services api-keys lookup`); credit on another project does not help.
- Image cost at 2K: Nano Banana 2.1 about 5 US cents, Nano Banana Pro about 13 US cents. In the model test 2.1 matched Pro on fish, shrimp and the hammer coral.
- No invented information, anywhere: no made-up facts, history, originators, popularity, rankings or strain relations. A claim that can't be traced to the evidence, a photo you checked or a nameable source is removed (see step 3). Before publishing, scan the texts for words like "classic", "better-known", "famous", "most common", "original" and check each one.
- Facts in the text that are not in the evidence must be well established. Dates, counts, named studies and court cases need a source you can name (WoRMS, FishBase, a paper); otherwise leave them out.
- Fish and invertebrate records have no `growth_rate`, `growth_form`, `aggression` or `fluorescence`; baseline values for them come from shop fields and are dropped. Anemones, corals and clams have no `venomous`.
- Photosynthetic invertebrates (giant clams) also use `lighting`, `par`, `flow`, `placement` and `supplements`.
- Baseline `water` blocks are shop boilerplate (22.2–25.6 °C, SG 1.020–1.025). Use the group defaults unless the species really differs.
- Baseline `native_range` is often empty or wrong: `central_pacific`, `indo_pacific` or `coral_sea` appear for species that do not reach them, and `red_sea` and `indian_ocean` are missing for widespread species. Set it from WoRMS or FishBase on every profile. Invasive ranges (lionfish in the Atlantic) go in the text only.
- Baseline `other_names` can hold names of other species ("Blue Chromis" is *Chromis cyanea*; "Yellow Scopas Tang" is *Zebrasoma scopas*). Drop them.
- Species whose sexes look different show both sexes as chips in the Variants carousel (step 6). They get a `sex` variant record only when that sex has its own approved hero photo. The species hero shows the sex with the most distinctive form.
- Behaviour defaults: anthias and cleaner wrasses are `peaceful` with `harem` and `conspecific_aggressive`; tangs are at least `moderate` (white spot and velvet quarantine, algae diet); bicolor blennies are `reef_safe: with_caution` with `nips_corals`.
- Jumpers: hawkfish (`yes`); tangs, combtooth blennies, firefish and shrimp gobies (at least `recommended`).
- Feeding intervals longer than a day (adult lionfish, other large predators, corals fed weekly) go in the text, not in `frequency_per_day`. Planktivores and cleaner wrasses eat 3–5 times a day.
- `reproduction` is left out when captive rearing of the species cannot be confirmed.
- WoRMS families that differ from the trade: Grammatidae (not Grammidae), Lysmatidae (*Lysmata*), Cardiidae (*Tridacna*), Merulinidae (*Trachyphyllia*; synonym *Wellsophyllia radiata*), Sphenopidae (*Palythoa*, not Zoanthidae; *Protopalythoa* is a synonym of *Palythoa*).
- *Stenopus* is not a caridean shrimp: its third leg pair is enlarged into long banded claws, and its antennae are several times the body length.
- Gemini draws deep, short bodies for long-bodied fish (blennies) unless the proportions come first in `appearance` and the style references have the same long, low shape.
- A giant clam is shown broadside with its long axis left to right; seen end-on it renders as a tall V.
- *Duncanopsammia* renders best as a compact, dense colony: 15–20 crowded polyps hiding most of the short lime-green stalks, each polyp a fluffy pom-pom of many soft tentacles (blue-violet under reef lighting) around a pale centre. Sparse colonies with long bare stalks, single neat flower heads and thin spiky tentacles look wrong; without the stalks it renders as Palythoa.
- A reference photo the user supplies takes priority over listing photos as `--subject-ref`. Blue-lit references need a `--note` asking for daylight colours.
- Style-source photos of anthias, corals and anemones have blue-water or blue-lit black backgrounds, so they are not usable as style references.
- The Gemini project has a monthly spend cap. HTTP 429 "rate-limited to prevent exceeding its monthly spending cap" means the cap is reached.
- Photos supplied as references are never edited, cropped, flipped or de-watermarked into catalog images. They are only used as `--subject-ref`, and the published image is a new generation that passes the near-copy check.
- Named Acropora and Montipora strains are variants of their species record (genus record `acropora-sp` or `montipora-sp` when the species is unsettled); see step 6, "Acropora and Montipora are managed by strain too". They get no AI image either.
- Named zoanthid strains (*Zoanthus*, *Palythoa*) are variants of the genus record (see step 6, "Zoanthids are managed by strain"). They get no AI image; `media` only holds the owner's own photo of that strain (credit, CC BY 4.0). The variant page shows the strain's web photos under it. A known strain originator goes in the variant's `originator {name, url}`. Variant slugs equal the web-photo morph ids with `_` replaced by `-`. People Eater strains are *Palythoa*.
- `protopalythoa-sp` was published before WoRMS's *Palythoa* name was applied, so it keeps its id and holds *Palythoa* sp.
- The merged dump can be out of step with the published data, so `build_temp_data.py` may drop published ids and fail `update_api.py`. Then splice the curated record into its `site/data/<group>.json` (replacing the record with the same id, sorted by display name) and run `update_api.py`.
- Text-only generations of macroalgae (catalog-hero, no real reference) look like plastic aquarium decor and were all rejected. A chosen web photo as the only `--subject-ref` with `reference-rephoto` gives realistic results in one round.
- A `--style-ref` (even a published hero) pulls `reference-rephoto` results back toward the arranged catalog look. Use no style reference with it.
- Screening thumbnails hide watermarks. Check the full-size original of every reference before generating.
- Species without a hero show their first web photo in the photo slot and on their cards (site behaviour), so a page with web photos is never photo-less.
- Web-photo searches with a long base query ("<name> macroalgae aquarium") can return mostly look-alikes. If fewer than 4 photos pass, search again once with the bare scientific name; `search.py` merges the new candidates into the old ones, so screen the whole set again.
- SerpApi HTTP 429 means the plan's searches are used up. Stop searching and report it; do not retry.
- Rewrite `tools/web_photos/species.json` with `json.dumps(d, indent=1, ensure_ascii=False)` plus a newline, or the whole file shows as changed.
- When merging main, `tools/web_photos/species.json` and `site/data/web-photos/index.json` conflict as two lists that both grew: take main's version and add your entries. For `site/data/index.json` take main's version. Then run `update_api.py`, which also restamps the asset versions in `index.html`.
- A giant clam's mantle shows at most two siphon openings: one round, raised exhalant siphon and one slit-shaped incurrent siphon with a fringed edge along the midline. Say so in `appearance`, `avoid` and the `note`, and count the openings on every candidate; a third hole is a rejection.
- The display name (`common_names[0]`) is the name hobbyists use most (Teardrop Clam), not the vernacular name from Wikipedia or a paper (Noah's Giant Clam); the other goes to `other_names`.
- A junior synonym (*Tridacna ningaloo*) goes in `synonyms`, in `other_names` with kind `former`, and in `site/data/aliases.json`. A place name in it is not a common name unless a source uses it as one.
- When a species is not captive-bred or aquacultured, `care` says that every specimen sold is wild-collected.
- Shop product pages: their photos almost always carry a watermark, and their descriptions can contradict their own title (a "maxima x squamosa" page describing crocea). Check that each page or article is about the same species or cross before using it; use shop facts only as evidence, never as a source to name.
- A genus record (`rank: genus` or a name ending in "sp.") becomes a genus index page when other records share its genus: it shows the species list instead of a carousel and videos. Set its representative species in `GENUS_COVER` in `site/assets/app.js`.
- A new subgroup needs a label in `SUB` and a position in `SECTIONS` in `site/assets/app.js`. Invertebrate bivalves: `clam` ("Tridacna clams") holds *Tridacna* and *Hippopus*; `scallop` ("Scallops") holds the file clams (Limidae) and *Spondylus*.
- `batchgen.py` retries transient HTTP errors. A Batch API job that still stops can be picked up with `--resume <batch name>`; do not start a new batch.
- Caulerpa: the legal status (California has banned the whole genus since 1 January 2024, Fish and Game Code §2300) and the "going sexual" risk belong in the content of every Caulerpa profile.
- Pests and nuisance algae (bubble algae, Bryopsis, Dictyota) get no records; they appear only as hitchhiker warnings in the text.
- Scorpionfish, stonefish, waspfish, coral crouchers, frogfish, batfish, seamoths and flatheads have no swim bladder and rest on the bottom; their heroes show them on the substrate. Flatfish and rays are photographed from above.
- Eels are shown out in the open moving along the sand, whole body visible; cave shots hide the body and are not used as hero references.
