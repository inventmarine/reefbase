# ReefBase

An open, community-built catalog of reef aquarium livestock (equipment to follow).
Each species has structured care facts in metric units, plus texts and images
made for ReefBase.

## Layout

| Path | What |
|---|---|
| `docs/data-model.md` | The data model: species, variants, care, tank requirements, content, media |
| `schema/species.schema.json` | JSON Schema every species record must pass |
| `data/species/<group>/<id>.json` | The curated catalog (one file per species) |
| `site/` | The static website (GitHub Pages), no build step |
| `site/data/<category>.json` | **Temporary** test data store used by the site while the curated catalog is written |
| `scripts/build_temp_data.py` | Regenerates the temporary data store from a merged baseline file |
| `site/data/web-photos/<id>.json` | Curated web photos for a species' Colour variants carousel (links only) |
| `tools/web_photos/` | Collects and builds those web-photo files from Google Images |

## Run the site locally

```sh
cd site && python3 -m http.server 8000
# open http://localhost:8000
```

The site fetches its JSON, so open it over HTTP rather than as a `file://` page.

## Deploy

`.github/workflows/pages.yml` validates `site/data/*.json` against the schema and
publishes `site/` to GitHub Pages on every push to `main`. In the repository
settings, set **Pages → Source** to **GitHub Actions** once.
