# Release checklist

1. Bump `version` in `.claude-plugin/plugin.json` and `package.json` (same value), and add a `## [X.Y.Z] - date` section to `CHANGELOG.md`. The version handshake reads it from `plugin.json`.
2. `node --test tests/*.test.js`: all pass.
3. `node scripts/build.js`: regenerates `dist/portfolio-copilot.plugin` and the root `.plugin` file. The tests fail while the root file is out of date.
4. `claude plugin validate . --strict`.
5. `python evals/run-evals.py` (T0-T2); `--probes T3` with a symbol you have not used recently. All PASS.
6. Manual smoke with a real broker (read-only): `specs/001-v05-rebuild/quickstart.md`.
7. Merge to main with green CI. Tag `vX.Y.Z` on that commit and push the tag. The `release` workflow checks the tag against `plugin.json`, `package.json` and `CHANGELOG.md`, runs the tests, builds `portfolio-copilot.plugin` and attaches it to the GitHub Release `vX.Y.Z`.
8. claude.ai syncs the plugin from this repo's marketplace: no manual upload. In claude.ai, the plugin's Files tab should show `Portfolio copilot X.Y.Z · synced <date> · current`. In a fresh cloud Cowork session run T0's checklist:
   - The `portfolio-copilot hooks:` line reads `version X.Y.Z`, the version just tagged. An older version means the sync has not happened yet: the release is not done until it reads the new version.
   - Skills listed, house rules present.

   The `.plugin` file on the GitHub Release is a fallback for a manual upload if the sync fails.

## Versioning policy

Semantic versioning, `MAJOR.MINOR.PATCH`. While the plugin is 0.x, MINOR also carries breaking changes.

- **PATCH**: fixes only. No new tools, skills, profile fields or behaviour.
- **MINOR**: new tools, skills, profile fields or hooks; any change to how orders are approved or executed. While 0.x, breaking changes (a removed or renamed tool, a profile field that changes meaning) also bump MINOR and are listed under **Breaking** in the changelog.
- **MAJOR**: from 1.0 on, breaking changes.
- Every change to shipped files bumps the version. Claude Code caches an installed plugin by its version, so a change under an old number is not picked up. The tests enforce this.
- Hooks and the `pc.js` engine ship together; `broker_status` warns when a chat has hooks from a different version.
- Version is declared once in `.claude-plugin/plugin.json` (the marketplace entries carry none, so they cannot drift).
- Each release has a changelog entry and a `vX.Y.Z` tag.
