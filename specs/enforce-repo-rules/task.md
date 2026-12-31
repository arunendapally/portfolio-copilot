<!-- The task's one document and its PR body. Aim for 150 words: say each thing once, and leave out a line that would only say "none".
     If a user could notice the change, stop: it is a bug or a feature. -->

## Summary

<!-- What changed, in one sentence. -->

## Change

<!-- Only what the summary does not say: each choice the request left open, and what was left alone. -->

## Why

<!-- One line: what it prevents or unblocks, with its link. -->

## Behaviour change

<!-- None, because <evidence>. -->

## Test results

<!-- Example:
Suite: 140 passed (baseline 138); the 2 new tests fail without the change -->

## Pre-review

<!-- Keep each prefix as written: the gate reads them. Risk is medium for any code. Example:
Risk: medium
Open findings: 0
Look here first: src/config.ts:4 (should a bad value stop the start?)
Lenses run: correctness, tests
Revert: git revert of the merge; no data to back out -->

## Not verified

<!-- What nobody checked, one line each, or: None, because <reason>. -->
