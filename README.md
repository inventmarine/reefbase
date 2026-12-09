# ReefBase

An open, community-built catalog of reef aquarium livestock (equipment to follow).
Each species has structured care facts in metric units, plus texts and images
made for ReefBase.

## Layout

| Path | What |
|---|---|
| `docs/data-model.md` | The data model: species, variants, care, tank requirements, content, media |
| `docs/api.md` | The public JSON API: files, ids, sync, license |
| `site/schema/*.schema.json` | JSON Schemas, published with the site (species records, manifest, changes, aliases, web photos, videos) |
| `data/species/<group>/<id>.json` | Curated profiles (one file per species), copied into the category files |
| `site/` | The static website and public API |
| `site/data/index.json` | API manifest: version, date, license, schemas, files and counts |
| `site/data/<category>.json` | The catalog, one file per category: `curated` profiles plus `basic` generated fact records |
| `site/data/changes.json`, `site/data/aliases.json` | Sync listing (ids, dates, hashes) and retired ids |
| `scripts/update_api.py` | Updates `updated_at`, `changes.json` and the manifest; `--check` is the CI check |
| `scripts/build_temp_data.py` | Rebuilds the category files from a merged baseline file and the curated profiles |
| `site/data/web-photos/<id>.json` | Curated web photos for a species' Variants carousel (links only) |
| `tools/web_photos/` | Collects and builds those web-photo files from Google Images |
| `site/data/videos/<id>.json` | Hand-picked YouTube videos for a species' Videos panel (ids and attribution only) |

## Public API

The JSON files the site loads are a public API for apps (livestock and tank journals, for example)
and AI agents. Start from the manifest:

```sh
curl -s https://reefbase.inventmarine.com/data/index.json
```

- Base URL `https://reefbase.inventmarine.com/`; every path in the data is relative to it.
- One file per category (`data/fish.json`, …), `data/changes.json` to sync cheaply, `data/aliases.json`
  for retired ids. Schemas at `schema/*.schema.json`, plus `openapi.json` and `llms.txt`.
- Ids are permanent; `api_version` goes up only on breaking changes.
- Details: [`docs/api.md`](docs/api.md) and the site's [Developers page](https://reefbase.inventmarine.com/developers/).

After changing anything in `site/data/` or `data/species/`, run `python3 scripts/update_api.py`
and commit what it writes; CI runs it with `--check`.

## License

Data, texts and ReefBase's own images: [CC BY 4.0](LICENSE-DATA). Credit as
"Data: ReefBase (CC BY 4.0), https://reefbase.inventmarine.com/". Code: [MIT](LICENSE).
Web photos (`site/data/web-photos/`), videos (`site/data/videos/`) and contributed photos keep
their owners' rights and are not covered; see `LICENSE-DATA`.

## Run the site locally

```sh
cd site && python3 -m http.server 8000
# open http://localhost:8000
```

The site fetches its JSON, so open it over HTTP rather than as a `file://` page.

## Deploy

Run `scripts/deploy_cloudflare.sh` locally with Python 3, Pillow, jsonschema, Node.js and an
authenticated Wrangler session. The script exports `origin/main`, builds link-preview pages,
checks the API and deploys to the `reefbase` Cloudflare Pages project.

Set `GA_API_SECRET` as a secret in the Cloudflare Pages project to enable API request analytics.
