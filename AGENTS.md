# ReefBase: notes for Codex

The project's agent instructions live in the Claude Code layout; Codex reads them through symlinks.

- Skills: `.agents/skills/` holds the shared skills. `create-profile/SKILL.md` is the real file and
  `.claude/commands/create-profile.md` is a symlink to it (Claude Code's /create-profile); where it says `$ARGUMENTS`,
  use the species id you were given. `codex-image` is a symlink to `.claude/skills/codex-image`.
- Environment: the workflows expect `REEFBASE_PRIVATE_DIR`, `REEFBASE_GEMINI_PROJECT` and `REEFBASE_GEMINI_ACCOUNT`.
  Codex does not load `.claude/settings.local.json`; read their values from its `env` block (the file is gitignored)
  and export them in your shell commands. Never commit that file.
- Fish heroes use the user-level `reefbase-fish-hero` skill (`~/.agents/skills/reefbase-fish-hero`).

## Website text

The site is written for reef keepers. Do not put technicalities about how it runs on its pages (analytics, cookies,
hosting, build or deploy details). API details belong on the Developers page and in `docs/`.

## Profile work (create-profile)

Every profile task (new record, refresh, carousel, videos or hero for a species, genus or variant) runs through the
`create-profile` skill, exactly as Claude Code's `/create-profile` does:

- Before your first record, read `.agents/skills/create-profile/SKILL.md` in full, including its Rules section and the
  READMEs it points to (`tools/web_photos/README.md`, `tools/videos/README.md`, `tools/photo/generate.py` docstring).
  Re-read it after every `git merge origin/main` that changes it. Do not work from a brief's summary of it.
- Run the steps in its order for each record: 0 preconditions, 1 `context.py`, 2 facts, 3 text, 4 text checks,
  6 web photos, 5 hero (fish: the `reefbase-fish-hero` skill), 7 videos, 8 site and 9 report.
- Hero-only work on a record that is already curated (a hero backlog list, a regeneration) runs step 5 (and step 6
  when the record has no clean web photos) and steps 8-9; it does not need steps 1-4. Build the hero inputs from the
  record itself. Records written by hand (no entry in the private baseline, so `context.py` stops with "unknown
  species id") never need `context.py` for a hero; if their facts or text need a fix, use WoRMS and nameable
  sources and say so in the step 9 report.
- Screening (step 6) follows `tools/web_photos/screen-brief.md`; Claude ran it in a subagent, you may run it yourself.
- Put each record's step 9 report in the PR body: facts decided against the baseline with the reason, originality and
  schema results, hero (rounds, sheet path) or why there is none, web photos per variant, videos or why none,
  open questions.
- Open every changed page in your worktree's preview (step 8) before you report the PR.
