---
name: codex-image
description: Generate or edit images for free with the OpenAI Codex CLI's built-in image tool (GPT Image), billed to the user's ChatGPT plan instead of API credit. Use when the user asks to make an image "with Codex", "with ChatGPT", "with my plan", "for free", or wants a no-cost draft, icon, illustration, mock-up or photo edit/restoration. Not for reefbase catalog hero photos (the user rejected Codex there as too uniform; reefbase uses Nano Banana 2.1 via tools/photo), and not when exact model, size or quality control is needed (use the paid OpenAI or Gemini API for that).
---

# Codex image (free, ChatGPT plan)

Runs `codex exec` with the built-in image generation tool. Each image costs $0 and counts against the
ChatGPT plan's usage limits. It is GPT Image under the hood (it matched `gpt-image-2.6-sunburst` in side-by-side tests),
but you cannot pick the model, quality tier or exact pixel size.

## Run it

```bash
S=.claude/skills/codex-image/scripts/codex_image.py   # from the repo root
python3 $S --prompt "flat-vector icon of a clownfish, white background" --out icon.png
python3 $S --prompt-file brief.txt --ref style.jpg --ref subject.jpg --out outdir/ --n 3 --parallel 3
python3 $S --edit old.jpg --prompt "remove dust and scratches; keep everything else exactly" --out fixed.png
```

- `--ref` (repeatable): reference images; say in the prompt what each one is for (style vs subject).
- `--edit PATH`: edit an existing photo. The script adds conservative instructions (change only what is asked, invent nothing).
  This beat Nano Banana for photo restoration in the user's earlier tests.
- `--aspect`: 1:1 (default), 3:2, 2:3, 16:9, 9:16, 4:3, 3:4. It is a hint; square comes out about 1254 x 1254.
- `--n` / `--parallel`: several candidates at once. Parallel runs are safe (see below).
- Output: one JSON line per image (`file`, `source`, `width`, `height`, `seconds`, or `error`). Existing files are never overwritten.

Show the user the result (Read the PNG) before using it anywhere.

## Facts learned the hard way

- **Take the image path from Codex's reply, never from the folder.** Codex saves to `~/.codex/generated_images/<session>/*.png`.
  Picking "the newest file" mixed up images between parallel runs; the script reads the path from `codex exec -o`.
- Runs use `-s read-only` and a throwaway work dir, so Codex cannot edit the user's files.
- About 40–50 s per image. Needs `codex login` with a ChatGPT account (`codex login status` shows "Logged in using ChatGPT").
- If a run returns no image, it is usually the plan's usage limit or a refused prompt: check the `reply` and `stderr` fields.

## When not to use it

- Photoreal catalog photos where uniform, "too perfect" rendering shows: the user judged Codex output "obviously AI-generated" for reefbase heroes.
- When the exact model, resolution or quality tier matters, or for more than a few dozen images: use the API
  (OpenAI `gpt-image-2.6-*` via `/v1/images/edits`, or Gemini via reefbase `tools/photo/generate.py` / `batchgen.py`).
