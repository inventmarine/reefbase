# Coral hero: draft-assisted re-render (default for corals)

Since 2026-12-09 this is the default route for coral heroes, generated with the Codex built-in image tool (user decision); `reference-rephoto` with Gemini is the fallback. A December 2026 trial of *Euphyllia cristata* with Codex's built-in image tool preserved the reference's colony layout and colour better than its reference-rephoto candidate. This is one example, not validation across coral forms. Choose either method for each coral, and keep using `reference-rephoto` when it is a better fit. Both may use Gemini; draft-assisted re-render can also use the built-in image tool directly inside a Codex agent.

## Prepare

Use an already screened, full-size reference, and inspect it for logos and watermarks. Do not alter the reference. In a private work directory, run (requires Python with OpenCV and NumPy):

```sh
W="$REEFBASE_PRIVATE_DIR/profile-work/<id>/coral-draft"
python3 tools/photo/coral-draft/prepare.py <reference.jpg> --box x0,y0,x1,y1 --out "$W"
```

The box is in original-image pixels and must surround the whole colony. The tool mirrors the cut-out draft left-to-right before generation; the original reference stays untouched. Open `draft.png`: all tentacles must remain and unwanted material should be minimal. Adjust the box, choose a better reference, or use reference-rephoto if the cut-out is unsuitable. The draft is an input only, never the finished hero. `prompt.txt` is the tested draft prompt; adapt it when necessary for a coral's morphology or lighting and record changes. The current trial used a blue-lit reference and preserves its colour; do not infer daylight colour from it.

## Generate: choose one route

**Codex agent:** use the built-in image generation tool directly, with the full text of `prompt.txt` and these images in this order: `draft.png`, the untouched reference, and `~/.agents/skills/reefbase-fish-hero/assets/style-muted-reef.webp`. Ask for a square image. The built-in tool may not support Gemini's exact size settings. Do not launch a nested Codex CLI when the built-in tool is available.

**Gemini:** the existing fish-hero generator accepts the same prompt and images; it uses the paid API. Load the project environment as documented in AGENTS.md and fetch the key inline, never print or save it:

```sh
S="$HOME/.agents/skills/reefbase-fish-hero"
GEMINI_API_KEY=$(gcloud secrets versions access latest --secret=GEMINI_API_KEY --project="$REEFBASE_GEMINI_PROJECT" --account="$REEFBASE_GEMINI_ACCOUNT") \
  python3 "$S/scripts/gen.py" --prompt "$W/prompt.txt" --image "$W/draft.png" \
  --image <reference.jpg> --image "$S/assets/style-muted-reef.webp" \
  --aspect 1:1 --size 2K --out "$W/candidate.png" --log "$W/logs"
```

For the previous method, follow `create-profile` step 5 and `tools/photo/batchgen.py` with `reference-rephoto`. Do not send the draft or style image with that method.

## Review and publication

Show the original and candidate side by side, and check the mirrored orientation, colony anatomy, density, colour and growth form, cut-out edges, realism, unwanted objects, framing and lighting. The draft method deliberately preserves composition closely: assess whether it is too close to the source and follow the project's rights and image-review rules before publishing. A reference's blue cast can carry through; the existing profile workflow requires neutral aquarium daylight for published coral heroes. These are generated images, not source-photo edits; retain prompts, inputs, generator/model and candidate in private work files. Follow `create-profile` step 5 for review, retry limits, metadata and publication. For this experimental route record the actual generator and method; do not label a Codex image as Gemini or reference-rephoto.
