# ReefBase data model (livestock, v0.1)

ReefBase is an open catalog of reef aquarium livestock and, later, equipment. All
text and images in it are written or generated for ReefBase. The model keeps
**facts** (taxonomy, care ranges) apart from **content** (descriptions, images),
so each can be checked and licensed separately.

## Entities

```
Taxon (genus/family/order…)  ◄── Species ──► Variant (morph / cultivar / trade form)
                                   │  │
                    CareProfile ◄──┘  └──► Content (per locale)
                                   │
                                Media (images we own, per species or variant)
```

| Entity | What it is | Example |
|---|---|---|
| **Species** | One biological species, or a genus-level "sp." entry when the species is not pinned down. Also covers hybrids. The unit of knowledge. | *Amphiprion ocellaris* |
| **Variant** | A form people buy and talk about by name: a captive-bred colour morph, a named coral cultivar, a sex or life stage that looks very different. It inherits everything from its species and overrides only what differs. | "Mocha Storm" ocellaris; "Juvenile" *Pomacanthus imperator* |
| **CareProfile** | Facts about the animal: care level, temperament, reef safety, diet, size, behaviour. Stored on the species and optionally overridden on a variant. Metric units only. | easy, 8 cm max, reef safe |
| **TankRequirements** | What the aquarium must provide: `min_tank_size` (litres), lid, water ranges, features such as a sand bed. | 75 L, no lid needed |
| **Content** | Text written for ReefBase, one block per locale (`en`, `pt-BR`, …). | summary, description, care, feeding, behaviour |
| **Media** | Images and videos ReefBase owns, with generation provenance. | hero illustration, gallery shots |
| **Taxon** | A light taxonomy tree, keyed to WoRMS AphiaIDs so names and synonyms can be checked against an open authority. | Pomacentridae → *Amphiprion* |

Retail data such as price and stock is **not** part of the published model. A
private crosswalk outside this repo links reference records to ReefBase IDs. Any
price figure that ships is an aggregate (`market_price`: min, median and max in
one currency, plus an as-of date) with no per-store detail.

## Identity and files

- A new ID is the slug of the accepted scientific name at creation time:
  `amphiprion-ocellaris`, `acropora-sp`, `acanthurus-leucosternon-x-nigricans`.
  A variant ID is `<species-id>--<variant-slug>`.
- **IDs are permanent.** Once published, a species or variant ID never changes and
  is never deleted: apps store them. When WoRMS reclassifies a species, keep the ID,
  update `scientific_name`, `authority`, `family` and `taxonomy`, and put the old
  name in `synonyms` and in `other_names` with kind `former`. A record that has to
  go (a duplicate, a bogus record) is listed in `site/data/aliases.json` with the
  live ID that replaces it, or `null` and a reason. Every synonym, slugified, is the
  record's own ID or an alias of it. See [`api.md`](api.md).
- Storage is one JSON file per species, holding its variants:
  `data/species/<group>/<species-id>.json`. Media files go in
  `site/media/<species-id>/`. Small files keep PR reviews readable.
- The published catalog is one file per category, `site/data/<category>.json`,
  holding each curated profile unchanged plus a generated record for every other
  species. `profile` says which: `curated` (a file in `data/species/`) or `basic`
  (a fact record with a template summary, built by `scripts/build_temp_data.py`).
- `updated_at` is maintained by `scripts/update_api.py` from a content hash: it
  changes exactly when the record (or one of its variants) changes.
- `site/schema/species.schema.json` validates every record in CI. The schemas are
  published with the site at `https://inventmarine.github.io/reefbase/schema/`.

## Classification

`group` is the top-level filter. `subgroup` is the trade category hobbyists
browse by.

| group | subgroups (initial) |
|---|---|
| `fish` | angelfish, dwarf_angelfish, anthias, basslet, blenny, butterflyfish, cardinalfish, clownfish, damselfish, dottyback, dragonet, eel, filefish, frogfish, goby, grouper, hawkfish, hogfish, jawfish, lionfish, scorpionfish, puffer, rabbitfish, seahorse_pipefish, shark_ray, tang, triggerfish, wrasse, other |
| `coral` | sps, lps, soft, zoanthid_palythoa, mushroom, gorgonian, non_photosynthetic, other |
| `anemone` | host_anemone, rock_anemone, other |
| `invertebrate` | shrimp, crab, snail, starfish, urchin, clam, cucumber, nudibranch_slug, cephalopod, worm, other |
| `macroalgae` | refugium, display |
| `sponge` | — |

`origin_type` is one of `wild`, `captive_bred` (animals) or `aquacultured` /
`maricultured` (corals). A species lists every type it is available as, and a
variant can pin one.

## Top-level identity fields

| Field | Type | Notes |
|---|---|---|
| `id` | slug | permanent (see above) |
| `profile` | enum | `curated` · `basic`: how complete the record is |
| `scientific_name` | string | `Genus species`, `Genus sp.` or `Genus a x Genus b` |
| `rank` | enum | `species` · `genus` · `hybrid` |
| `family` | string | required, e.g. `Pomacentridae`; higher ranks go in `taxonomy` |
| `other_names` | list of `{name, lang, kind}` | every other name used for the animal, in any language: common names, trade names, misspellings, former names. Feeds search. `kind` is `common` · `trade` · `misspelling` · `former` |

## Tank requirements

Tank requirements describe the **aquarium**; CareProfile (below) describes the
**animal**.

| Field | Type | Values / unit |
|---|---|---|
| `tank_requirements.min_tank_size` | number | litres |
| `tank_requirements.lid_required` | enum | `no` · `recommended` · `yes` (jumping risk) |
| `tank_requirements.water` | object | `temp_c`, `sg`, `ph`, `dkh` ranges; omitted when it matches the group default |
| `tank_requirements.features` | set | `sand_bed`, `deep_sand_bed`, `mature_tank`, `live_rock_grazing`, `copepod_population`, `low_flow`, `host_anemone`, `caves`, `refugium`, `species_only` |

## CareProfile fields

Ranges are `{min, max}` and enums allow a range (`{min: "easy", max: "moderate"}`),
because the reference data often says things like "Easy, Moderate" or "Média/Alta".

| Field | Type | Values / unit |
|---|---|---|
| `care_level` | enum range | `easy` · `moderate` · `difficult` · `expert` |
| `temperament` | enum | `peaceful` · `semi_aggressive` · `aggressive` |
| `reef_safe` | enum | `yes` · `no` · `with_caution` |
| `reef_safe_risks` | set | `nips_corals`, `eats_sps`, `eats_lps`, `eats_zoanthids`, `eats_clams`, `eats_ornamental_shrimp`, `eats_small_crustaceans`, `eats_snails`, `eats_small_fish`, `knocks_over_rock`, `stings` |
| `diet` | set | `carnivore`, `herbivore`, `omnivore`, `planktivore`, `filter_feeder`, `detritivore`, `corallivore`, `photosynthetic` |
| `feeding` | object | `frequency_per_day` range, `foods` set (`pellet`, `flake`, `frozen_mysis`, `frozen_brine`, `live_brine`, `copepods`, `nori`, `phyto`, `target_feed`), `notes` |
| `max_size_cm` | number | adult size; for corals, typical colony size |
| `swim_zone` / `placement` | set | `bottom` · `middle` · `top` (fish swim zone; coral placement) |
| `venomous` | bool | |
| `behaviour` | set | `schooling`, `pair_forming`, `harem`, `territorial`, `conspecific_aggressive`, `burrower`, `sand_sifter`, `cleaner`, `nocturnal`, `hides`, `hosts_anemone`, `needs_host`, `algae_grazer`, `pest_control` |
| `reproduction` | enum | `easy_captive_breeding` · `breeds_in_captivity` · `not_bred` (optional) |

Coral and anemone extras:

| Field | Type | Values / unit |
|---|---|---|
| `lighting` | enum range + `par` range | `low` · `moderate` · `high`; PAR in µmol/m²/s |
| `flow` | enum range | `low` · `moderate` · `high` |
| `growth_rate` | enum range | `slow` · `moderate` · `fast` |
| `growth_form` | set | `branching`, `plating`, `encrusting`, `massive`, `solitary`, `colonial_polyps`, `mat`, `leather` |
| `aggression` | object | `sweeper_tentacles` (bool), `chemical_warfare` (bool), `spacing_cm` |
| `supplements` | set | `calcium`, `alkalinity`, `magnesium`, `strontium`, `iodine`, `trace_elements`, `amino_acids` |
| `fluorescence` | bool | |
| `colors` (top level) | list of colour words | daylight colours of the standard form, most visible first; required for corals and anemones |

## Content (per locale)

```json
"content": {
  "en": {
    "common_names": ["Ocellaris Clownfish", "False Percula Clownfish"],
    "summary": "≤160 chars, card text",
    "description": "why the animal is interesting: its most striking fact, appeal, natural history, look-alikes by name",
    "care": "husbandry guidance",
    "feeding": "...",
    "behaviour": "temperament, compatibility, social structure",
    "colour": "corals and anemones only: one phrase (≤160 chars) on tissue, polyp, disc and mouth colours in daylight",
    "generation": {"model": "claude-…", "generated_at": "2026-12-06", "reviewed_by": null, "status": "draft|reviewed|published"}
  }
}
```

`content.<locale>.common_names[0]` is the display name for that language.
`other_names` at the top level is the full alias list across languages.
Every text block records which model wrote it and its review status.

## Media

```json
{
  "id": "amphiprion-ocellaris-hero-01",
  "subject": "amphiprion-ocellaris",
  "role": "hero | gallery | illustration | silhouette",
  "file": "media/amphiprion-ocellaris/hero-01-<hash8>.webp",
  "width": 1600, "height": 1200,
  "alt": {"en": "...", "pt-BR": "..."},
  "license": "CC-BY-4.0",
  "generation": {"model": "gemini-nano-banana-2.1", "prompt_id": "fish-hero-v1", "seed": null,
                  "generated_at": "2026-12-06", "status": "draft|approved|rejected"}
}
```

Media `file` paths are relative to the site's base URL
(`https://inventmarine.github.io/reefbase/`), which the API manifest repeats as `base_url`.

Prompts are versioned templates (`prompt_id`) kept in `prompts/`, so a style
change can be re-run over the whole catalog.

A real photo contributed by a reef keeper has `credit` instead of `generation`:

```json
{
  "id": "amphiprion-ocellaris-gallery-02",
  "role": "gallery",
  "file": "media/amphiprion-ocellaris/gallery-02-<hash8>.webp",
  "alt": {"en": "...", "pt-BR": "..."},
  "license": "CC-BY-4.0",
  "credit": {"name": "Jane Reefer", "url": "https://example.org", "contributed_at": "2026-12-08"}
}
```

The site captions it "Photo by Jane Reefer (CC BY 4.0)", and anyone reusing it must credit it the same way. The photographer keeps the copyright and
licenses the photo under CC BY 4.0. Only the credit name and optional link are stored: never an
email address or other contact data, because git history is permanent. Location and camera
metadata (EXIF) are removed before the file is committed.

## Web photos (Variants)

Some species vary so much in colour that one hero photo cannot show them. Their pages get a
**Variants** carousel of real photos found through Google Images. These photos are not
ReefBase content: the site stores only links, shows the search engine's thumbnail, hotlinks the
original in the enlarged view and always links to the page the photo appears on.

One file per species, `site/data/web-photos/<id>.json` (schema `site/schema/web-photos.schema.json`),
listed in `site/data/web-photos/index.json`. Species without a file show no carousel.

```json
{
  "species_id": "trachyphyllia-geoffroyi",
  "source": "google_images",
  "query": "Trachyphyllia geoffroyi coral",
  "retrieved": "2026-12-07",
  "filters": [{"id": "green", "label": "Green"}, {"id": "red", "label": "Red"}],
  "photos": [{"morph": "green", "thumb": "https://encrypted-tbn0.gstatic.com/images?q=tbn:...",
              "image": "https://.../original.jpg", "page": "https://.../article",
              "site": "Site name", "title": "Page title"}]
}
```

`filters` are the colour chips, in display order; every photo's `morph` is one of them. Filters are
free per species and do not have to match `variants`. Curate with `tools/web_photos/` (see its README).

These files, and the video files below, are the one place where store and site names are allowed in the
repository: they are the attribution shown with each photo, and every photo keeps it. They are
**third-party material**: the CC BY 4.0 data license does not cover the photos or videos they link to
(see `LICENSE-DATA`).

## Videos

A species page can show a short **Videos** panel: four to eight YouTube videos specifically about
that animal (care, feeding, behaviour, disease, breeding, a good species spotlight) from established
reef channels, public aquariums or researchers. The list is curated by hand; precision matters more
than recall, so shorts, tank tours, compilations, re-uploads and sales listings are left out.

One file per species, `site/data/videos/<id>.json` (schema `site/schema/videos.schema.json`), listed in
`site/data/videos/index.json`. Species without a file show no panel.

```json
{
  "species_id": "zebrasoma-flavescens",
  "retrieved": "2026-12-07",
  "videos": [{"id": "RP44G2mWu8o", "title": "Keeping a Yellow Tang", "channel": "MileHighReefers",
              "channel_url": "https://www.youtube.com/@MileHighReefers", "lang": "en",
              "duration": "9:18", "published": "2017-07-10",
              "why": "A practical care guide: tank, diet and temperament."}]
}
```

`id` is the YouTube video id, `lang` the spoken language (BCP 47: `en`, `pt-BR`, ...), `duration`
`m:ss` or `h:mm:ss`, `published` a date or a year, and `why` one short line on why it is worth
watching. `retrieved` is when the list was last checked. ReefBase stores only ids and attribution:
cards show YouTube's still thumbnail, and the player (`youtube-nocookie.com`) loads only when the
visitor presses play.

## Group defaults

To keep species files short, `data/defaults.json` holds water parameters and
typical values for each group (for example reef fish at 24–27 °C, SG 1.023–1.026,
pH 8.0–8.4, dKH 7–11). A species lists only what differs.

## What the reference data supports

| Field family | Coverage in reference data | Notes |
|---|---|---|
| scientific name, family, group, subgroup | high | needs normalising ("sp."/"spp.", hybrids, typos) and a WoRMS check |
| care_level, temperament, reef_safe, diet | high | small vocabularies that map cleanly to the enums above |
| max size, `min_tank_size` | high | mixed units (in/gal and cm/L), converted to metric |
| coral lighting, flow, placement, PAR | medium | |
| behaviour, tank features, reef_safe_risks | low | mostly buried in free text; extract it with an LLM |
| `tank_requirements.water` | uniform | almost identical per group, so handled by group defaults |
