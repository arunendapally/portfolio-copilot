<!-- Task lane. Owner: builder agent; the pre-reviewer agent writes Pre-review. Gate: a CODEOWNER engineer, asked with "sdlc ask <feature>"; under autonomy it passes on its checks.
     No new behaviour: a dependency bump, config, a refactor, docs, tooling. If a user could notice the
     change, stop: it is a bug or a feature. This file is the PR body; the line limit is in tasks.md Budget.
     A required section with only a comment in it is empty, and the gate refuses it. Keep every "## " heading
     exactly as written; never start a line with "# " or "## " inside a section.
     Every line states a fact with its source: a test, a command run on this commit, a file:line or a link;
     end one you did not check with [unconfirmed]. -->

## Summary

Move CLAUDE.md from the repo root (the plugin root) to .claude/CLAUDE.md, so `claude plugin validate . --strict` passes again on main.

## Change

CLAUDE.md to .claude/CLAUDE.md: same text, moved (git mv)
.gitignore: `.claude/` becomes `.claude/*` with `!.claude/CLAUDE.md`, so the file is tracked and every other session file under .claude stays ignored
specs/claude-md-location/: this task's document and state

## Why

CI run 48713642493 on main (db57974, #59) failed the validate job: `claude plugin validate . --strict` warned "root: CLAUDE.md at the plugin root is not loaded as project context", and --strict treats warnings as errors. The four test jobs passed. Claude Code reads .claude/CLAUDE.md as project instructions too, so the rule in #59 still reaches Claude Code sessions in this repo [unconfirmed: not checked in a fresh Claude Code session].

## Behaviour change

None, because the file's text is unchanged, it was never shipped (scripts/build.js packs only the listed plugin folders, README.md and plugin.json) and no test reads it; the 298 tests pass unchanged and no test file is in the diff.

## Test results

Validate: `claude plugin validate . --strict` failed on db57974 with the CLAUDE.md warning (reproduced locally) and passes on this commit ("Validation passed")
Suite: 298 passed, 0 failed, 0 skipped (baseline 298), `node --test tests/*.test.js`
Gate: green, PR size 0 of 200 code lines (sdlc gate claude-md-location)
Removed, skipped or quarantined: none

## Pre-review

Risk: low, because only a markdown file moves and .gitignore changes; no shipped file changes
Open findings: 0
Look here first: .gitignore:13 (is tracking only .claude/CLAUDE.md, and ignoring the rest of .claude, what you want?)
Lenses run: correctness (builder self-review, small change)
Revert: git revert of the merge commit; no data to back out
Checked mechanically: validator failure reproduced on db57974 and gone on this commit; suite and gate green; build output unaffected (CLAUDE.md is not in scripts/build.js's file list)
Could not check: that a new Claude Code session in this repo shows the rule from .claude/CLAUDE.md

## Not verified

That Claude Code loads .claude/CLAUDE.md in this repo: documented Claude Code behaviour, not tried in a session here.
