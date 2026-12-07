---
description: Create or refresh one species profile (text in en and pt-BR, the hero photo, the Variants carousel and the Videos panel)
argument-hint: <species-id> [--text-only | --photo-only | --web-photos-only | --videos-only]
---

Create the ReefBase profile for species `$ARGUMENTS` (a baseline id; it may be an old genus name).

The output is `data/species/<group>/<id>.json` (valid against `site/schema/species.schema.json`)
and `site/media/<id>/hero-01-<hash8>.webp` (the content hash in the name changes the URL when a photo is replaced). Work in the order below. Stop and report if a step fails.

## 0. Preconditions

- `REEFBASE_PRIVATE_DIR`, `REEFBASE_GEMINI_PROJECT` and `REEFBASE_GEMINI_ACCOUNT` are set (in the gitignored `.claude/settings.local.json`). All reference material and
  working files live there, never in the repository.
- The image step needs `GEMINI_API_KEY`. Fetch it only inline in the command that uses it:
  `GEMINI_API_KEY=$(gcloud secrets versions access latest --secret=GEMINI_API_KEY --project=$REEFBASE_GEMINI_PROJECT --account=$REEFBASE_GEMINI_ACCOUNT) python3 tools/photo/generate.py ...`
  Never write the key to a file or print it.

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
  Named zoanthid strains are the only exception (see step 6). When a photo-less variant turns up in an existing record,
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

The photo component is `tools/photo/generate.py`. It takes the subject facts, a style id and reference photos.

1. Write `$REEFBASE_PRIVATE_DIR/profile-work/<id>/subject.json` (format in the `generate.py` docstring):
   - `appearance`: start with body proportions in numbers (for example "about 5 times as long as deep, head no
     deeper than the body"), then the exact visual facts for the group (see the `generate.py` docstring): counts and
     positions of bars, spots, legs and antennae; fin, tentacle or polyp shapes; spine counts where they tell similar
     species apart. For corals, anemones and clams give the daylight colours, because reference photos are blue-lit.
   - `scene`: the habitat cue from the style guide (sand for bottom-dwellers, host anemone for clownfish, rock for corals).
     For corals, anemones, clams and bottom-dwelling fish, ask for bare rock or sand around the subject, with no other
     corals or polyps in the foreground.
   - `avoid`: the mistakes that would turn the image into a look-alike species or a morph, plus the group's usual
     defects (antennae past the frame edge for shrimp, bare skeleton for corals).
   - Long-antenna animals (shrimp): put the framing in the first `--note`: body at about 40–50 % of the frame width in
     the lower half, antennae arching back over the body and fully inside the frame, head pointing right.
2. References (look at every image before choosing):
   - `--style-ref`: 2 images of animals with the same body plan as the subject (long and low, deep-bodied, shrimp,
     coral colony...). Prefer `catalog_hero_refs` of that body plan; use `style_ref_candidates` only when they match the
     style guide (side view, daylight, no text, no hands). Never use an image of the subject species, even under
     another id or genus name, and never a hero of a close look-alike (another species in the same genus or subgroup
     with a similar shape), because the result becomes a near-copy of it.
   - `--subject-ref`: 2 different images from `subject_ref_candidates` that show the standard form clearly, from the side
     for fish and crustaceans. `context.py` already leaves out the style source and near-identical photos.
     Never use a listing that shows a different species from the one it is filed under.
3. Run `generate.py --style catalog-hero --n 1 --out $REEFBASE_PRIVATE_DIR/profile-work/<id>/photos` (one image per round).
   The default model is Nano Banana 2.1 (`gemini-nano-banana-2.1`, 2K).
4. Review every candidate. Reject it for:
   - wrong anatomy: counts of bars, spots, legs or antennae; fin, tentacle or tip shapes; a look-alike species;
   - anything cut off by the frame edge, including antennae and tail tips;
   - the wrong view for the group (style guide, "Per group");
   - a second animal or coral in focus, text, hands, or blue-only light.
   The similarity score and `near_copy` flag are information for the review, not a reason to reject.
   Framing alone is not a reason to run another round.
5. If the candidate fails, run again with `--note` naming the defect. At most 3 rounds (3 images).
   If the second 2.1 round still has wrong anatomy, run the third round with `--model gemini-3-pro-image` (Nano Banana Pro).
   If none passes, publish the text only and report the defect.
6. Publish the chosen one with
   `python3 tools/photo/publish.py <cand.webp> data/species/<group>/<id>.json --alt-en "..." --alt-pt "..."`.
   Alt text describes what the photo shows, in one sentence.

## 6. Variants carousel (web photos)

Every species gets a Variants carousel of Google Images photos, like the yellow tang. Follow
`tools/web_photos/README.md`: add the species to `tools/web_photos/species.json`, run `search.py` and
`sheets.py`, screen with a subagent and `screen-brief.md`, then build `site/data/web-photos/<id>.json`.

- Variants: always `standard` (the usual look), then established strain names (used by several stores or
  hobby-wide, mapped from store marketing names), colours where no strain name covers the look, and life stages
  or sex forms for fish where they look different. Drop variants with fewer than 2 good photos.
- Build straight from the screening agent's picks; the user trusts its judgement and does not review them.
  `review.py` stays available for a manual check when the user asks for one.
- If a species has fewer than 4 good photos, write no file.

### Zoanthids are managed by strain

*Zoanthus* and *Palythoa* (zoanthids) are profiled through their named strains, not colours:

a. **Strains, not colours.** The genus record (`zoanthus-sp`, `protopalythoa-sp`) holds each named strain
   (Utter Chaos, Rasta, Red People Eater...) as a `morph` variant with its own page, listed on `#/zoanthid-strains`.
   Find strains in the scraped catalogs (names used by 2+ stores) and in the owner's shop; get the strain list
   approved by the user before searching. A new strain is a new variant on the genus record, never a new species.
c0. **Strain texts describe what the photos show.** Base a strain's look on its photos (the owner's photo first,
   then the screened web photos), compare it only with strains whose records or photos you checked, and make no claim
   about a strain's fame, age, origin or relation to another strain unless a source says so.
b. **Every strain gets a Google Images search.** Each strain is a filter in `species.json` with its own query
   in `queries` ("<strain> zoanthids", or "<strain> palythoa"), so one search per strain, screened and built into the
   genus web-photo file under the morph id (variant slug with `_` for `-`). The strain page shows those photos
   and a "See more on Google" link for the strain; a strain whose search finds no trustworthy photos still shows a
   "Search Google Images" link, so never drop a strain from the record only because its search came back empty.
c. **No search budget left?** The product photos on the store pages that sell the strain (from the scraped dumps)
   can stand in: put them in the curated list with `thumb` (a small image URL) instead of `tbn`, keeping `page`,
   `site` and `title` for attribution. Drop combo packs, duplicates, circle-cropped or vignetted product shots and photos that don't show the strain's polyps.

## 7. Videos

Follow `tools/videos/README.md`: search with `tools/videos/search.py` (3 to 5 SerpApi searches, key in `SERP_API_KEY`,
loaded inline like the Gemini key), then choose the videos and write `site/data/videos/<id>.json`.

- Only videos specifically about this animal, from reputable channels, with at least one in Brazilian Portuguese
  when one passes the rules.
- No video is a normal outcome (most designer clownfish, rare or little-kept species). Then write no file and say so
  in the report. Never pad the list with videos about the group or the hobby in general.
- Keep the curation notes in `$REEFBASE_PRIVATE_DIR/videos/<id>/curation.md`.

## 8. Site

- `python3 scripts/build_temp_data.py $REEFBASE_PRIVATE_DIR/dumps/_merged/species.json`. Curated records replace the generated ones.
  It ends by running `scripts/update_api.py`, which sets `updated_at`, rewrites `site/data/changes.json` and the manifest
  `site/data/index.json`, and copies `updated_at` back into the profile file. `python3 scripts/update_api.py --check` must print `API OK`.
- Open `#/s/<id>` on the local site and check the photo, the texts, the tables, the Variants carousel (open one photo) and the Videos panel (press one card).
- Run the source-name check before staging: `git diff --cached` (except the attribution files in `site/data/web-photos/` and `site/data/videos/`) must not contain any pattern from
  `$REEFBASE_PRIVATE_DIR/.blocked-names`. The pre-commit hook enforces this.

## 9. Report

List the decided facts that differ from the baseline, with the reason, the originality and schema results,
the chosen photo and the number of rounds, the web photos per variant, the videos kept (or why there are none), and open questions for the user. Do not commit.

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
- The Gemini image API is paid first from the monthly Google AI Pro plan credit (US$10), then from prepaid credit on its Google project. Promotional credit only applies while the prepaid balance is above zero. An HTTP 402 `RESOURCE_EXHAUSTED` error means both are used up; it is not a prompt problem.
- Image cost at 2K: Nano Banana 2.1 about US$0.05, Nano Banana Pro US$0.134. In the model test 2.1 matched Pro on fish, shrimp and the hammer coral.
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
- Named zoanthid strains (*Zoanthus*, *Palythoa*) are variants of the genus record (see step 6, "Zoanthids are managed by strain"). They get no AI image; `media` only holds the owner's own photo of that strain (credit, CC BY 4.0). The variant page shows the strain's web photos under it. A known strain originator goes in the variant's `originator {name, url}`. Variant slugs equal the web-photo morph ids with `_` replaced by `-`. People Eater strains are *Palythoa*.
- `protopalythoa-sp` was published before WoRMS's *Palythoa* name was applied, so it keeps its id and holds *Palythoa* sp.
- The merged dump can be out of step with the published data, so `build_temp_data.py` may drop published ids and fail `update_api.py`. Then splice the curated record into its `site/data/<group>.json` (replacing the record with the same id, sorted by display name) and run `update_api.py`.
