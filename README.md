# portfolio-copilot

> **Disclaimer**: This plugin provides portfolio analysis and information, NOT investment advice. It is not SEBI-registered. It never suggests which stocks to buy; it analyzes what you hold or explicitly ask about. All decisions and orders are yours. See [DISCLAIMER.md](DISCLAIMER.md).

An analysis-and-drafting copilot for DIY Indian investors. It connects to your brokers, tells you in plain language what needs attention, audits your GTT stop-losses against your own policy, and drafts GTT plans and baskets. You decide and you execute.

**You stay in control**: every order is first a draft. In the full edition it runs only after you click "Yes, place <code>" in an inline question that lists that exact draft (enforced by code in hooks, not by the model's judgment). The lite edition cannot place orders at all.

Why it exists and how it was built: [How I Manage My Stock Portfolio in 5 Minutes a Day With AI](https://arunendapally.com/posts/portfolio-copilot-claude-plugin/).

## Install

In Claude Code or Claude Cowork:

```
/plugin marketplace add arunendapally/portfolio-copilot
/plugin install portfolio-copilot@portfolio-copilot-marketplace
```


Or download [`portfolio-copilot.plugin`](https://github.com/arunendapally/portfolio-copilot/raw/main/portfolio-copilot.plugin) and open it in the Claude desktop app. Needs Node 18 or later.

Then say **"get started"** in a new chat.

## What you can say

| Say | Get |
|---|---|
| "get started" | Profile setup (or import your existing notes), broker connection, first check |
| "review" | The guided daily review: connects every broker first (all logins asked at once), pulls, researches what your rules need, then at most five tasks with the rule and numbers behind each. Approve, defer or decline each; approved ones are drafted (or given as steps), checked with a fresh read, and logged. Resumes if you stop |
| "end of day" / "Friday review" | The same run: end of day lists tasks without acting; Friday is the full run |
| "check my portfolio" / "daily briefing" / "EOD analysis" | All brokers in one book: totals, cash vs buffer, alerts, trades that contradict your rules, what changed since last time, allocation drift |
| "audit my GTTs" | Per-symbol quantity gaps, policy violations, crash test at -10%/-20%, corporate-action risk; then a GTT plan to approve |
| "risk check" / "review my MFs" / "basket for ₹1L" | Concentration with its base, rate sensitivity, fund screen, basket rows to enter |
| "crash mode" | Which stops fire, which would force-sell names you keep, which stage of your own deployment plan is reached |
| "analyze <stock>" | Sourced fundamentals for a stock you hold or name |
| "what is due" | What your own rules flag today (GTT gaps, tripwires, limits, drift, plan path), outside a review. Saves nothing |
| "load my tradebook" | Tax lots built from your tradebook and fund statement (CSV), reconciled to what you hold |
| "update the dashboard" | Positions and cash files for your dashboard, from the latest snapshot |

## How it works

```
Broker MCPs (Kite, Kotak Neo, IBKR)   your own connections; the plugin holds no broker login
              │ a hook saves every read, so no number is retyped
pc.js (bundled script, Node, zero deps)   normalize · snapshot · audit · policy · drafts
              │ small, pre-computed results
Skills (6, thin)                       when to run what, what to show, what to ask
```

- **Numbers come from code.** The model never parses broker payloads or does portfolio arithmetic, so the same data gives the same answer every time.
- **One login per broker, yours.** The plugin has no broker client and no server, except the optional local engine, so there is no second session to expire. Status is reported per broker: live, needs login (with the broker MCP's own login), not connected, or outage.
- **Your rules, in one place.** `portfolio-copilot/profile.json` in your working folder holds your thresholds, GTT policy, where your cash buffer lives, allocation targets, staged deployment plan and per-stock verdicts. Snapshots and a small rotating log sit next to it. Broker session ids stay in `~/.portfolio-copilot/`.

### Default GTT policy (change any of it in your profile)

1. Index and commodity ETFs: target only, no stop.
2. Hold/add stocks: crash-floor stop about 25% below price, never closer than 20%.
3. EXIT/REDUCE verdicts: a single exit at the written level, no stop.
4. Every audit runs a crash test; no hold/add name should fire at -20%.
5. GTT quantity equals held quantity.
6. Profit lock (off until you save every value; no defaults): for stocks in scope, never funds, past your first threshold the stop goes up to cost, past your second a slice is sold, and after that the stop follows the highest close. Stops only move up. Try values with `profit_lock_dryrun` on today's book and `node core/bin/backtest-profit-lock.js` on your own tradebook.

Stops protect against a broken thesis, not a market-wide fall.

## Brokers

| Broker | How |
|---|---|
| Zerodha | Connect the Kite MCP in your chat; reads and GTT or order writes use it |
| Kotak Neo | Connect the Kotak Neo MCP (UCC + QR); read only, it has no GTTs or orders |
| Interactive Brokers | Add the IBKR connector; the check skill passes its summary to the engine |
| Any other | Holdings CSV: say "import my holdings" |

The plugin works on the broker MCPs you already have, in a plain claude.ai chat or in Claude Code, and matches their tools by capability (holdings, GTTs, orders, ...) through one tool map, `core/lib/brokers/toolmap.js`, so any prefix and both Kite tool generations work. The order gate covers every Kite and IBKR write and blocks Kite and IBKR tools the map does not know. `pc doctor` names the exact read and write calls for each connected broker.

## Guardrails

1. **Orders only from approved drafts.**
   - A `PostToolUse` hook records an approval only from your own click ("Yes, place D7K2") in an inline question listing the draft. The approval is bound to a hash of the draft.
   - A `PreToolUse` hook lets a broker write call through only if its arguments match a row of an approved draft exactly, and only once per row. Anything else is blocked, as are approval questions sent with their answers already filled in. Fails closed. Drafts and approvals live in the same chat as the calls, so there is nothing to approve across machines.
   - Chats with no inline question (Claude Duet, other cloud chats): a Kite order (place, modify or cancel an order, not a GTT) also passes when its arguments match a row of a draft the engine made in the last 24 hours and the call carries `approval_method: "browser"`. Kite then places nothing until you sign in on its approval page and approve that exact order there; `auto`, which can use a saved future-orders permission and skip that page, is denied. Each row still runs once, whichever way it was approved. GTT plans, first-generation Kite tools and IBKR still need the inline click.
   - The lite edition's gate denies every broker write.
   - Approvals and used-row markers are kept outside your investor folder, in the per-machine folder `~/.portfolio-copilot/`, sealed with a key only the hooks read. A state guard hook blocks file and shell tools from writing drafts and from touching that per-machine folder.
   - Limit: if a Kite MCP delete fails, the skill deletes the approved ids in Kite web in your logged-in tab. A hook cannot see browser clicks, so that step is checked by the skill (planned count) and by the audit that follows.
2. **Always-on house rules** injected at session start.
3. **No stale data presented as live**: every figure carries its time; carried data is labelled with how many runs it has gone unverified.
4. **Analysis audit**: the fundamentals-analyst output is checked for sourced numbers and no buy/sell language. A blocked primary source is reported in a fixed `Data gaps` line and marks the analysis PARTIAL.

   In cloud sessions the analyst's web fetches ask for permission and can time out. Allow its sources once in your Claude settings (`permissions.allow`): `WebFetch(domain:www.screener.in)`, `WebFetch(domain:www.nseindia.com)`, `WebFetch(domain:www.bseindia.com)`, `WebFetch(domain:www.morningstar.in)`.

## Claude Duet and other cloud chats

The engine needs your investor folder (`profile.json`; drafts refuse without it). A cloud chat does not see your computer, so give it a copy:

1. On your computer: `state_export` with `out` set to a file (profile, last two snapshots, open drafts, today's runs, journal tail, log).
2. Attach that file in the chat and ask Claude to restore it with `state_import` into a folder that lasts (in Claude Duet, one under `/mnt/project-files/`), and to use that folder as `--folder`.
3. Before you finish, `state_writeback` lists the files that changed, to copy back to your computer.

Orders there use Kite's approval page (see Guardrails 1). Used-row markers live in the chat's own per-machine folder, which a cloud chat can lose when it restarts; Kite's page still asks you to approve every order.

## Local engine (optional)

A small read-only process on your computer that pulls your brokers without the model, so a review spends tokens only on research and wording. It never places, changes or deletes an order; approved drafts still run in chat behind the order gate.

1. Kite: create a Kite Connect app on the free Personal plan at developers.kite.trade, with a redirect address on localhost. Save `{ "api_key": "...", "api_secret": "..." }` in `~/.portfolio-copilot/secrets/kite.json`. Each trading day you log in once: open the link the engine gives, copy the `request_token` from the address your browser lands on, and pass it back (in chat, or `node local/collect.js --login kite --request-token <token>`).
2. IBKR (optional): in Client Portal enable the Flex Web Service, create a token and a Flex Query with Open Positions, Cash Report and Conversion Rates. Save `{ "token": "...", "query_id": "..." }` in `~/.portfolio-copilot/secrets/ibkr.json`.
3. Kotak Neo stays in chat (QR login); the engine uses what the chat reads.
4. Add the engine to your Claude desktop config as a local MCP server: command `node`, args `["<plugin folder>/local/server.js", "--folder", "<your investor folder>"]`. Cloud chats reach it through the desktop link.
5. Optional daily pull: `node local/collect.js --folder <your investor folder> --daily 08:45` (weekdays, IST; if a login is due it records that and waits).

Secrets stay in `~/.portfolio-copilot/secrets/`, never in your investor folder, the repo, or any tool result. The lite edition does not include the engine. Without it, everything works through the broker tools in chat.

## What it does not do

It does not watch prices in the background, and Indian broker logins expire daily, so a scheduled run with you away gives the macro read and your last snapshot. GTTs at your broker are the always-on protection, which is why the GTT audit exists.

## Development

```bash
node --test tests/*.test.js
```

```bash
node scripts/build.js
```

```bash
python evals/run-evals.py
```

Specs (Spec Kit) are in [`specs/001-v05-rebuild/`](specs/001-v05-rebuild/) and [`specs/002-guided-review/`](specs/002-guided-review/), the architecture review in [`docs/specs/architecture-review.md`](docs/specs/architecture-review.md), evals in [`evals/README.md`](evals/README.md), and the release checklist in [`docs/release.md`](docs/release.md).

## License

MIT, see [LICENSE](LICENSE).
