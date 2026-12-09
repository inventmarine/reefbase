#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."
git fetch origin main
build_dir=$(mktemp -d)
trap 'rm -rf "$build_dir"' EXIT
git archive origin/main | tar -xf - -C "$build_dir"

# Wrangler discovers functions/ in the working directory alongside site/.
cd "$build_dir"
python3 scripts/build_share_pages.py
python3 scripts/update_api.py --check
npx --yes wrangler@3 pages deploy site --project-name reefbase --branch main --commit-dirty=true
