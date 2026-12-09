# ReefBase API

The ReefBase catalog is published as static JSON files on GitHub Pages. **Those files are the
API**: the website at <https://inventmarine.github.io/reefbase/> loads exactly the files an app or
an AI agent loads. There is no second copy, no key and no sign-up. GitHub Pages serves every file
with `Access-Control-Allow-Origin: *`, gzip and an `ETag`.

The same content, shorter, is on the site at [`developers/`](https://inventmarine.github.io/reefbase/developers/),
and for language models in [`llms.txt`](https://inventmarine.github.io/reefbase/llms.txt).

## Base URL and paths

```
https://inventmarine.github.io/reefbase/
```

The manifest repeats it as `base_url`. Every path in the API is relative to the base URL: the
`path` of a file in the manifest, and the `file` of every media item in a record
(`media/amphiprion-ocellaris/hero-01-1a2b3c4d.webp`). A full URL is always `base_url + path`, so an
app can build every URL from the manifest alone. Image file names carry a content hash, so a
replaced photo gets a new URL.

## Files

| URL path | Schema | What |
|---|---|---|
| `data/index.json` | [`index`](../site/schema/index.schema.json) | **Manifest, start here.** API version, last update, base URL, license and attribution, schema links, the category files with record counts, and the other files |
| `data/fish.json`, `data/coral.json`, `data/invertebrate.json`, `data/anemone.json`, `data/macroalgae.json` | [`species`](../site/schema/species.schema.json) (one per array item) | One JSON array per category: every species record with its variants nested inside |
| `data/changes.json` | [`changes`](../site/schema/changes.schema.json) | Every live species id with category, `profile`, `updated_at`, a content `hash` and its variant ids; plus every retired id (`removed`) |
| `data/aliases.json` | [`aliases`](../site/schema/aliases.schema.json) | Retired id → live id, or `null` |
| `data/defaults.json` | — | Typical water parameters per group; a record lists `tank_requirements.water` only where it differs |
| `data/web-photos/index.json`, `data/web-photos/<id>.json` | [`web-photos`](../site/schema/web-photos.schema.json) | **Third-party.** Links to photos of a species found through an image search |
| `data/videos/index.json`, `data/videos/<id>.json` | [`videos`](../site/schema/videos.schema.json) | **Third-party.** YouTube video ids and channel attribution |
| `data/articles/index.json`, `data/articles/<id>.json` | [`articles`](../site/schema/articles.schema.json) | Featured article links, publisher attribution and bilingual descriptions |
| `schema/*.schema.json` | | JSON Schemas, Draft 2020-12, with `$id` at `https://inventmarine.github.io/reefbase/schema/<name>` |
| `openapi.json` | | OpenAPI 3.1 description of the endpoints above |
| `llms.txt` | | Short index for language models |

The articles index lists species ids in its `species` array. Each species file is an array of
entries with `url`, `title`, `site`, `published` (YYYY-MM-DD), and `description` with
`en` and `pt-BR` text. An optional `variant` holds the full id of a variant of that species.

Which categories exist, and their file paths, come from `categories` in the manifest. Read them
from there rather than hard-coding the list; a `sponge` category, for example, may appear.

### Why no per-species files

Each category is one file because the website needs all of them at once (search, filters and the
home page work across the whole catalog), and the whole catalog is under 200 kB gzipped. A
per-species file would be a second copy of each record that the website does not use, so it could
drift unnoticed. To fetch one species, look its id up in `changes.json` (about 30 kB gzipped) to
learn its category, then fetch that category file.

## The manifest

```json
{
  "name": "ReefBase",
  "api_version": 1,
  "updated_at": "2026-12-07",
  "base_url": "https://inventmarine.github.io/reefbase/",
  "docs": {"html": "…/developers/", "markdown": "…/docs/api.md", "llms_txt": "…/llms.txt", "openapi": "…/openapi.json"},
  "license": {
    "data": {"id": "CC-BY-4.0", "url": "https://creativecommons.org/licenses/by/4.0/", "covers": "…"},
    "code": {"id": "MIT", "url": "…/LICENSE"},
    "attribution": "Data: ReefBase (CC BY 4.0), https://inventmarine.github.io/reefbase/",
    "third_party": "Not covered by the ReefBase licenses: …"
  },
  "schemas": {"species": "schema/species.schema.json", "index": "…", "changes": "…", "aliases": "…", "web_photos": "…", "videos": "…"},
  "categories": [
    {"id": "fish", "label": "Fish", "path": "data/fish.json", "count": 870, "variants": 33,
     "profiles": {"basic": 847, "curated": 23}, "subgroups": {"wrasse": 133, "…": 0}}
  ],
  "files": {
    "changes": {"path": "data/changes.json", "count": 1228, "schema": "schema/changes.schema.json", "description": "…"},
    "aliases": {"path": "data/aliases.json", "count": 5, "schema": "schema/aliases.schema.json", "description": "…"},
    "defaults": {"path": "data/defaults.json", "description": "…"},
    "web_photos": {"path": "data/web-photos/index.json", "count": 8, "third_party": true, "description": "…"},
    "videos": {"path": "data/videos/index.json", "count": 1, "third_party": true, "description": "…"},
    "articles": {"path": "data/articles/index.json", "count": 1, "third_party": true, "description": "…"}
  }
}
```

- `api_version` is an integer that goes up **only on a breaking change** (a field removed or
  renamed, a type or meaning changed, a file moved). New fields, new files, new categories and new
  enum values are not breaking: ignore what you do not know.
- `updated_at` is the latest `updated_at` of any record or alias.
- `count` is the number of species records in a category; `variants` the number of variants nested
  in them; `profiles` the records per `profile` value.

## Records

A record is one species, a genus-level *sp.* entry, or a hybrid. The full field list is in
[`data-model.md`](data-model.md) and the schema. The fields an app usually needs:

| Field | Notes |
|---|---|
| `id` | Permanent id (see below) |
| `profile` | `curated`: hand-written profile with checked facts, texts in English and Brazilian Portuguese, usually a ReefBase photo. `basic`: fact record generated from reference data, with a template English summary and no photo yet. A basic record becomes curated when its profile is written; the id stays. |
| `updated_at` | Date the record, including its variants, last changed |
| `scientific_name`, `rank`, `family`, `taxonomy`, `synonyms`, `worms_aphia_id` | Taxonomy, following WoRMS |
| `group`, `subgroup` | Category and trade group |
| `content.<locale>` | `common_names` (the first is the display name), `summary`, and for curated records `description`, `care`, `feeding`, `behaviour` |
| `other_names` | Every other name in any language, for search |
| `care`, `tank_requirements` | Facts, metric units |
| `media` | Images: `role` (`hero`, `gallery`, …), `file` (relative path), `width`, `height`, `alt`, `license`, and `generation` (made for ReefBase) or `credit` (contributed photo) |
| `variants` | Morphs, cultivars, sexes, life stages: `id`, `kind`, `content`, `media`, and only the facts that differ from the species |

## Ids are permanent

- A species id is the slug of its accepted scientific name when the record is created:
  `amphiprion-ocellaris`, `acropora-sp`, `amphiprion-ocellaris-x-percula`.
- A variant id is `<species-id>--<variant-slug>`: `amphiprion-ocellaris--snowflake`.
- **Once published, an id never changes and is never deleted.** When WoRMS reclassifies a species,
  the record keeps its id; `scientific_name` and `taxonomy` change, and the old name goes into
  `synonyms` and into `other_names` with kind `former`. So an id may no longer match the current
  name; treat it as an opaque key.
- Ids that changed or disappeared before this rule, and any record withdrawn later, are in
  `data/aliases.json`:

```json
{
  "api_version": 1,
  "aliases": {
    "premnas-biaculeatus": {"replaced_by": "amphiprion-biaculeatus", "since": "2026-12-07",
                            "reason": "Former name: WoRMS moved Premnas biaculeatus to Amphiprion."}
  }
}
```

  `replaced_by` is always a live species or variant id (never another alias), or `null` when a
  record was withdrawn with nothing to replace it. An alias is never also a live id. The website
  follows aliases as well: `s/premnas-biaculeatus/` opens the live page.

## Syncing a local copy

1. **First run.** Fetch `data/index.json`, then every category `path`. Store the records, and store
   ReefBase ids in your own data (a tank's livestock entry points to `amphiprion-ocellaris` or to
   `amphiprion-ocellaris--snowflake`). Keep the `ETag` of each file.
2. **Later runs.** Fetch `data/changes.json` with `If-None-Match`; a `304` means nothing changed.
   Otherwise compare each record's `hash` (or `updated_at`) with what you stored. Re-download only
   the categories that hold a changed or new record, again with `If-None-Match`.
3. **Resolve ids.** For any stored id that is not live (not in `records` or their `variants`), look
   it up in `removed` (or `data/aliases.json`) and replace it with `replaced_by`. A `null` target
   means the record was withdrawn: keep your own copy or let the user pick another.
4. **Check `api_version`** in the manifest before parsing; stop syncing and keep the old data if it
   is higher than the version your app understands.

```js
const BASE = 'https://inventmarine.github.io/reefbase/';
async function sync(local) {            // local: {etag, hashes: {id: hash}, records: {id: record}}
  const r = await fetch(BASE + 'data/changes.json', {headers: local.etag ? {'If-None-Match': local.etag} : {}});
  if (r.status === 304) return local;
  const changes = await r.json();
  const stale = new Set(changes.records.filter((x) => local.hashes[x.id] !== x.hash).map((x) => x.category));
  const index = await (await fetch(BASE + 'data/index.json')).json();
  for (const c of index.categories.filter((c) => stale.has(c.id))) {
    for (const rec of await (await fetch(BASE + c.path)).json()) local.records[rec.id] = rec;
  }
  changes.records.forEach((x) => (local.hashes[x.id] = x.hash));
  local.aliases = Object.fromEntries(changes.removed.map((a) => [a.id, a.replaced_by]));
  local.etag = r.headers.get('ETag');
  return local;
}
const resolve = (local, id) => (id in local.aliases ? local.aliases[id] : id);
```

```sh
curl -s https://inventmarine.github.io/reefbase/data/index.json | jq '.categories[] | {id, path, count}'
curl -s --compressed https://inventmarine.github.io/reefbase/data/changes.json \
  | jq -r '.records[] | select(.updated_at >= "2026-12-01") | .id'
curl -s --compressed https://inventmarine.github.io/reefbase/data/fish.json \
  | jq '.[] | select(.id == "amphiprion-ocellaris") | {name: .content.en.common_names[0], care}'
```

`hash` is opaque: compare it for equality only. It covers the whole record except `updated_at`, so
it changes exactly when the record changes, and `updated_at` is set from it (see below).

## Caching and fair use

The API is static files on GitHub Pages. There are no rate limits of our own, but GitHub's usage
limits for Pages apply, and responses carry `Cache-Control: max-age=600` (about 10 minutes). Data
changes a few times a week at most. Please:

- cache locally and sync at most once a day, not on every app start;
- use `If-None-Match` so unchanged files cost a `304`;
- cache images on your side instead of hotlinking them from every device.

## License and attribution

- **Data, texts and ReefBase's own images** (media items with `generation`): CC BY 4.0
  ([`LICENSE-DATA`](../LICENSE-DATA)). Credit ReefBase where you show the data, for example
  `Data: ReefBase (CC BY 4.0), https://inventmarine.github.io/reefbase/`, and say if you changed it.
- **Code**: MIT ([`LICENSE`](../LICENSE)).
- **Not covered, third-party material:**
  - `data/web-photos/*` only link to photos owned by others. ReefBase grants no rights to them;
    keep their attribution or leave them out.
  - `data/videos/*` are YouTube video ids; the videos belong to their channels.
  - `data/articles/*` links to articles owned by their publishers and provides attribution.
  - A contributed photo (media item with `credit`) is licensed by its photographer, who keeps the
    copyright, under its `license`; credit the name in `credit`.

## How the API is kept consistent

Maintainers: the derived parts are written by `scripts/update_api.py`, never by hand.

- `python3 scripts/update_api.py` sets each record's `updated_at` (today if the record's content
  hash changed, otherwise the stored date), rewrites `data/changes.json` and the manifest counts,
  and copies `updated_at` into the curated source file in `data/species/`.
  `scripts/build_temp_data.py` runs it at the end.
- It refuses to write when a published id disappeared without an alias, ids collide, an alias is
  broken, or a file fails its schema.
- CI (`.github/workflows/pages.yml`) runs `python3 scripts/update_api.py --check --base-ref <base>`
  on every pull request and before every deploy: schema validity of every file, unique ids across
  all files, every alias points to a live id (or `null`) and none equals a live id, synonyms resolve,
  `profile` matches `data/species`, curated records equal their source file, web-photo and video
  files belong to live species, no id published at the base ref is gone, and the manifest,
  `changes.json` and every `updated_at` are up to date.
- A breaking change bumps `API_VERSION` in `scripts/update_api.py` and is announced in the README.
