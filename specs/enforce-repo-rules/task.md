<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_016MpykdyHaMq9cMY8X2Lih9?thread=cmsg_016MpykdyHaMq9cMY8X2Lih9JMpTynayBKfFCD6K3LNgWu)_

## Summary

Three rules that lived only in prose now fail the test suite when broken.

## Change

| Rule | Check in `tests/repo-rules.test.js` |
|---|---|
| Every change to shipped files bumps the version (docs/release.md) | Shipped files are compared with the release tag of the version in plugin.json |
| The root `.plugin` file is rebuilt (docs/release.md, step 3) | Its contents are compared with the source by checksum |
| CLAUDE.md stays short | CLAUDE.md and AGENTS.md together: at most 100 lines |

- README.md ships in the bundle, so a README-only edit after a release also needs a new version.
- `.claude/CLAUDE.md` is unchanged: 3 lines, one rule, specific to this repo.

## Why

The version rule was missed in merged PRs #56, #57 and #67, and #57 also left the bundle stale. The new checks fail on those commits and pass on the 1.2.0 release (#70).

## Behaviour change

None, because no shipped file changes; `node scripts/build.js` gives the same `.plugin` file.

## Test results

Suite: 312 passed (baseline 307)
Version: editing `core/lib/crash.js` fails; rebuilding alone still fails; bumping to 1.2.1 and rebuilding passes
Bundle: the same edit fails until `node scripts/build.js` is run
CLAUDE.md: 103 lines fails; restored, it passes

## Pre-review

Risk: medium
Open findings: 0
Look here first: tests/repo-rules.test.js:20 (is it fine that this test asks GitHub for the release tag when the clone has none, and fails if it cannot?)
Lenses run: correctness, tests, simplicity (builder self-review, 4 code lines)
Revert: git revert of the merge; no data to back out

## Not verified

The rule against live broker calls is still prose: its hook belongs in `.claude/settings.json`, which a person has to add.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01D7nWp7j9Vi5pUk3P55pduv
