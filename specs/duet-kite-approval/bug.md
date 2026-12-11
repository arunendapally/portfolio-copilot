## Repro

Test: tests/kite-approval.test.js "repro: a drafted Kite order with no inline click passes once when Kite's own approval page is the yes" (and 3 more red on the base: approval_method rule, one use across both routes, draft text)
Steps: in Claude Duet (no AskUserQuestion), draft_orders drafts a Kite place (419 GOLDBEES LIMIT 102.40 CNC); the chat sends that exact mcp__kite__orders call
Report: Arun, Claude Duet portfolio channel, 11 Dec 2026: the order gate blocked the call and the order had to be placed by hand in Kite

## Expected and actual

Expected: the call goes to Kite, which places nothing until the investor approves that exact order on its own approval page
Actual: "Blocked mcp__kite__orders: its arguments do not match any row of a draft the investor approved", because the only approval the gate knows is the AskUserQuestion click, which Claude Duet cannot show

## Root cause

hooks/order-gate.js (base 31f6406, decide) matches a write only against drafts.approvedDrafts, and hooks/approve.js records an approval only from an AskUserQuestion result, assuming every chat can ask an inline question. Kite's second-generation orders tool already gates place, modify and cancel behind its own approval page (approval_required with approval_url), which the gate did not count.
Trap: a human check tied to one surface's UI, with no route on surfaces that lack it [unconfirmed: not added to standards/traps.md, the repo has none]

## Fix

core/lib/drafts.js: openDrafts lists drafts as the engine wrote them (rows hash equals created_hash) under 24 hours old, approved or not (8 lines). hooks/order-gate.js: when no approved row matches, a Kite generation-2 orders call in mode place, modify or cancel with approval_method exactly "browser" may claim a matching row of an open draft; "auto" is refused because it can use a saved future-orders permission and skip Kite's page. Matching and claiming are one shared function, so both routes use the same once-per-row markers (claimMatch). core/tools.js: order and basket drafts with Kite orders rows add how to use the route. context/house-rules.md rule 1, README Guardrails and a new "Claude Duet and other cloud chats" section (state_export, state_import, state_writeback), CHANGELOG. Left alone: the inline click, pre-filled answer block, lite denial, GTT writes (no Kite approval page), first-generation Kite tools, IBKR, and the version (the bug lane refuses package.json; docs/release.md makes this a MINOR release, 1.2.0).

## Test results

Repro: tests/kite-approval.test.js, 4 of 9 tests red on the base (31f6406), all 9 green on this commit; `sdlc proof duet-kite-approval --files tests/kite-approval.test.js` passed against 31f6406; the other 5 are guards (changed fields, 24-hour expiry, edited draft, GTT, gen-1 and IBKR stay click-only, lite)
Suite: 307 passed, 0 failed, 0 skipped after merging main (302 before; baseline 293 on 31f6406), `node --test tests/*.test.js`
Gate: green, PR size 66 of 200 code lines (sdlc gate duet-kite-approval)
Build: `node scripts/build.js` rebuilt portfolio-copilot.plugin; `--check` up to date
Removed, skipped or quarantined: none

## Pre-review

Risk: high, because hooks/order-gate.js is the order safety gate for real money, though not a path the risk list names
Open findings: 0 (F1 kept open everywhere by the investor's choice; F4 fixed in constitution 2.1.0)
Look here first: hooks/order-gate.js:75 (the Kite route, open in Claude Duet and Claude Code as the investor decided), .specify/memory/constitution.md:31 (Principle I now names Kite's approval page)
Lenses run: correctness, security (approval bypass, forged or edited drafts, replay across routes and prefixes), tests; self-review by the builder session, no separate reviewer agent
Revert: git revert of the merge commit, then node scripts/build.js; no data to back out (no profile, draft or state format change)
Checked mechanically: drafts cannot be hand-written (hooks/state-guard.js DRAFTS rule) and an edited draft fails the created_hash check (test); approval_method must be exactly "browser" (test: missing, "auto" and "BROWSER " denied); a row used on either route is refused on the other (test); every pre-existing order and gate test passes unchanged; no new dependency; no secrets
Could not check: a live Kite call; that approval_method browser shows Kite's page even when the investor has turned on the future-orders permission (Kite's tool description says auto honours that permission and browser asks for another review)

## Not verified

A live run in Claude Duet against Kite: no order was placed while building this, as asked. Only the hook logic ran, on test fixtures.
Kite's behaviour with approval_method browser when future_orders_allowed is true: taken from the Kite MCP tool description, not observed.
Claude Duet picking this up: installed copies sync by version, so it reaches Claude Duet only after a 1.2.0 release (docs/release.md).
