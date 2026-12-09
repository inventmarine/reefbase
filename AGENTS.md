# ReefBase: notes for Codex

The project's agent instructions live in the Claude Code layout; Codex reads them through symlinks.

- Skills: `.agents/skills/` holds the shared skills. `create-profile/SKILL.md` is the real file and
  `.claude/commands/create-profile.md` is a symlink to it (Claude Code's /create-profile); where it says `$ARGUMENTS`,
  use the species id you were given. `codex-image` is a symlink to `.claude/skills/codex-image`.
- Environment: the workflows expect `REEFBASE_PRIVATE_DIR`, `REEFBASE_GEMINI_PROJECT` and `REEFBASE_GEMINI_ACCOUNT`.
  Codex does not load `.claude/settings.local.json`; read their values from its `env` block (the file is gitignored)
  and export them in your shell commands. Never commit that file.
- Fish heroes use the user-level `reefbase-fish-hero` skill (`~/.agents/skills/reefbase-fish-hero`).
