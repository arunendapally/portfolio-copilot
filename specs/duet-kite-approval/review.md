# Review: <feature>

<!-- Verify. Owner: pre-reviewer agent. Gate: with pr.md; the gate reads every row and refuses an open blocker, major or minor.
     The findings ledger: one table row per finding, from the pre-reviewer, every lens and every human.
     Replace <feature> above. No findings is a valid ledger; the PR's "Lenses run:" line says what was looked at.

     Example:
| F1 | major | src/lists/save.ts:58 | 6 | Saving twice adds two rows: no unique key on (shopper, item). A replayed POST shows it. | fixed: 5d6e7f8 | pre-review |
| F2 | minor | src/stock/events.ts:12 | 25 | Hand-rolled retry loop where src/lib/retry.ts exists. | wontfix: src/lib/retry.ts retries 5xx only and this call must retry 409 | pre-review |
| F3 | nit | src/lists/save.ts:20 | 22 | Unrelated reformat of the import block. | open | lens:tests |
| H1 | major | src/web/SavedList.tsx:44 | 11 | Sold out is checked in the UI only; the API still saves a sold-out item. Confirmed by Ana. | fixed: 9c8d7e6 | human |

     Each cell, and what the gate refuses:
     ID        F1, F2 ... for agents; H1, H2 ... for humans. Take the next number. Never reuse, renumber or delete a row.
     Severity  blocker: wrong or unsafe, cannot ship. major: a real defect or a missing test. minor: fix before merge. nit: taste, may stay open.
     Location  file:line from the repo root, no spaces, where the code is now. When the code moves, move the line.
     Checklist the item number only from standards/code-review-checklist.md: 6, not "B6" or "idempotent". The gate finds repeats by it.
     Finding   what is wrong, why it matters, how to see it. Never type a pipe character: it splits the row and the gate refuses it.
     Status    open | fixed: <sha of the commit that fixed it> | wontfix: <reason>. On a high-risk change the commit must change
               the Location file. A blocker is never wontfix.
     Source    pre-review | human | lens:<name>, no space after the colon: lens:security, lens:tests, lens:data, lens:performance.

     A finding seen before: set its old row back to open; a new row on the same file and checklist item as a closed one is refused.
     A bug with siblings: one row that names the class and lists every place.
     Humans: agree with an agent row by adding "Confirmed by <name>." to its Finding. Add your own as an H row with source
     human; sdlc retro reads H rows to learn what the pre-review misses. -->

| ID | Severity | Location | Checklist | Finding | Status | Source |
|---|---|---|---|---|---|---|
| F1 | nit | hooks/order-gate.js:75 | 2 | Question for the human, not a defect: the Kite route is open on every surface, Claude Code included, so a model there could skip the inline question and send a drafted Kite order with approval_method browser. The investor still approves that exact order on Kite's page, and every listed Claude Code protection (one use per row, no pre-filled answers, lite denies) holds. Hooks get no reliable signal that AskUserQuestion is missing. Decide whether to keep it open everywhere. | wontfix: the investor chose on 11 Dec 2026 to keep the route in Claude Duet and Claude Code | pre-review |
| F2 | nit | core/lib/approvals.js:43 | 6 | Used-row markers live in the per-machine folder; a cloud chat container that restarts loses them, so within the draft's 24 hours a row could be sent to Kite a second time. Kite's page still asks for a fresh approval each time, so no order is placed without the investor. Documented in README (Claude Duet and other cloud chats). | wontfix: Kite's approval page is the check on every send; moving markers into the investor folder would let file tools reset them | pre-review |
| F3 | nit | core/tools.js:258 | 2 | Pre-existing: basket rows carry no step, so the calls block prints "undefined." before each basket call. Not touched (surgical change). | wontfix: unrelated to approval; a separate fix | pre-review |
| F4 | nit | .specify/memory/constitution.md:30 | 2 | Question for the human: Principle I says the hook allows an order call only if it matches an approved draft. On the Kite route the hook lets through a request that matches an engine draft, and the approval of that exact order happens on Kite's page before anything is placed. Decide whether Principle I needs an amendment saying so. | fixed: a0c3304 | pre-review |
