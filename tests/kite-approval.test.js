'use strict';
// Claude Duet (and any chat without AskUserQuestion): a Kite order passes the gate when it matches
// a row of a draft the engine recorded and the call asks Kite to review it on its own approval
// page (approval_method "browser"). The investor's yes is their approval on Kite's page; the
// inline click stays the other way in. Every other protection is unchanged.
const test = require('node:test');
const assert = require('node:assert');
const { tmpEnv, fixture, writeProfile, fakeBrokers, ctxAt } = require('./helpers');
const { callTool } = require('../core/tools');
const drafts = require('../core/lib/drafts');
const approve = require('../hooks/approve');
const gate = require('../hooks/order-gate');

const BUY = { variety: 'regular', exchange: 'NSE', tradingsymbol: 'GOLDBEES', transaction_type: 'BUY', quantity: 419, product: 'CNC', order_type: 'LIMIT', price: 102.4 };
const KITE = 'mcp__kite__orders';

async function drafted(rows = [{ broker: 'kite', op: 'place', symbol: 'GOLDBEES', args: BUY }]) {
  const { folder } = tmpEnv();
  writeProfile(folder, fixture('profile.json'));
  const ctx = ctxAt(new Date().toISOString(), fakeBrokers());
  const d = await callTool('draft_orders', { folder, rows }, ctx);
  assert.ok(d.ok, d.text);
  return { folder, ctx, code: d.code, text: d.text, row: drafts.load(folder, d.code).rows[0] };
}
const call = (folder, args, now = new Date(), tool = KITE, opts) => gate.decide({ tool_name: tool, tool_input: args }, [folder], now, opts);

test("repro: a drafted Kite order with no inline click passes once when Kite's own approval page is the yes", async () => {
  const { folder, row } = await drafted();
  assert.strictEqual(row.tool, 'orders');
  assert.deepStrictEqual(row.args, { mode: 'place', ...BUY });
  const browser = { ...row.args, approval_method: 'browser' };
  assert.strictEqual(call(folder, browser).allow, true);
  const again = call(folder, browser);
  assert.strictEqual(again.allow, false, 'each row runs once');
  assert.match(again.reason, /already used once/);
  assert.strictEqual(call(folder, browser, new Date(), 'mcp__claude_ai_Kite__orders').allow, false, 'not again under another prefix');
});

test('without approval_method browser the unclicked draft does not pass: auto or the future-orders permission could skip the review', async () => {
  const { folder, row } = await drafted();
  for (const args of [row.args, { ...row.args, approval_method: 'auto' }, { ...row.args, approval_method: 'BROWSER ' }]) {
    const d = call(folder, args);
    assert.strictEqual(d.allow, false, JSON.stringify(args));
    assert.match(d.reason, /approval_method "browser"/);
  }
  assert.strictEqual(call(folder, { ...row.args, approval_method: 'browser' }).allow, true, 'the row was not used by the denied calls');
});

test('any changed field, an extra argument or another mode is denied on the Kite route too', async () => {
  const { folder, row } = await drafted();
  const b = { ...row.args, approval_method: 'browser' };
  assert.strictEqual(call(folder, { ...b, quantity: 420 }).allow, false);
  assert.strictEqual(call(folder, { ...b, price: 103 }).allow, false);
  assert.strictEqual(call(folder, { ...b, transaction_type: 'SELL' }).allow, false);
  assert.strictEqual(call(folder, { ...b, order_type: 'MARKET', price: undefined }).allow, false);
  assert.strictEqual(call(folder, { ...b, autoslice: true }).allow, false);
  assert.strictEqual(call(folder, { ...b, mode: 'modify' }).allow, false);
  assert.strictEqual(call(folder, { mode: 'permissions', approval_method: 'browser' }).allow, false, 'the future-orders permission is never drafted');
});

test('a draft older than 24 hours, or edited after it was made, is not a match', async () => {
  const { folder, code, row } = await drafted();
  const b = { ...row.args, approval_method: 'browser' };
  assert.strictEqual(call(folder, b, new Date(Date.now() + 25 * 3600 * 1000)).allow, false);
  const d = drafts.load(folder, code);
  d.rows[0].args.quantity = 4190;
  drafts.save(folder, d);
  assert.strictEqual(call(folder, { ...b, quantity: 4190 }).allow, false, 'edited rows are not what the engine drafted');
  assert.strictEqual(call(folder, b).allow, false, 'nor are the old rows');
});

test('GTTs, first-generation Kite tools and other brokers have no Kite approval page, so they still need the inline click', async () => {
  const { folder } = tmpEnv();
  writeProfile(folder, fixture('profile.json'));
  const gtt = { mode: 'place', exchange: 'NSE', tradingsymbol: 'ALPHA', transaction_type: 'SELL', product: 'CNC', trigger_type: 'single', trigger_value: 390, quantity: 40, limit_price: 388 };
  const ibkr = { contract_id_ex: '8314', side: 'BUY', quantity: 2, order_type: 'LIMIT', limit_price: 150.5, time_in_force: 'DAY' };
  const old = { variety: 'regular', order_id: '2610140001' };
  drafts.create(folder, 'test', [{ step: 1, tool: 'gtt', args: gtt }, { step: 2, tool: 'create_order_instruction', args: ibkr }, { step: 3, tool: 'cancel_order', args: old }]);
  assert.strictEqual(call(folder, { ...gtt, approval_method: 'browser' }, new Date(), 'mcp__kite__gtt').allow, false);
  assert.strictEqual(call(folder, { ...ibkr, approval_method: 'browser' }, new Date(), 'mcp__claude_ai_Interactive_Brokers_IBKR__create_order_instruction').allow, false);
  assert.strictEqual(call(folder, { ...old, approval_method: 'browser' }, new Date(), 'mcp__kite__cancel_order').allow, false);
});

test('a row used through one route cannot be used through the other', async () => {
  const { folder, code, row } = await drafted();
  assert.strictEqual(call(folder, { ...row.args, approval_method: 'browser' }).allow, true);
  approve.run({ tool_name: 'AskUserQuestion', cwd: folder, tool_input: {}, tool_response: { questions: [{ header: code, question: `Place ${code}?`, options: [{ label: "No, don't place" }, { label: `Yes, place ${code}` }] }], answers: { [`Place ${code}?`]: `Yes, place ${code}` } } });
  assert.strictEqual(drafts.load(folder, code).status, 'approved');
  const d = call(folder, row.args);
  assert.strictEqual(d.allow, false);
  assert.match(d.reason, /already used once/);
});

test('the inline click still works as before, with any approval method', async () => {
  const { folder, code, row } = await drafted();
  drafts.approve(folder, code, new Date());
  assert.strictEqual(call(folder, { ...row.args, approval_method: 'auto' }).allow, true);
});

test('the lite gate still denies every write, Kite route included', async () => {
  const { folder, row } = await drafted();
  const d = call(folder, { ...row.args, approval_method: 'browser' }, new Date(), KITE, { edition: 'lite' });
  assert.strictEqual(d.allow, false);
  assert.match(d.reason, /lite edition never places/);
});

test('order and basket drafts say how to use the Kite approval page where the inline question is missing; GTT plans do not', async () => {
  const { text } = await drafted();
  assert.match(text, /Yes, place D/);
  assert.match(text, /"approval_method":"browser"/);
  assert.match(text, /approval_url/);
  assert.match(text, /never approve it yourself/);
  const ibkr = await drafted([{ broker: 'ibkr', op: 'place', args: { contract_id_ex: '8314', side: 'BUY', quantity: 2 } }]);
  assert.doesNotMatch(ibkr.text, /approval_method/);

  const { folder } = tmpEnv();
  writeProfile(folder, fixture('profile.json'));
  const ctx = ctxAt('2026-10-14T05:00:00Z', fakeBrokers({ kite: { data: fixture('kite-book.json'), gen2: true }, kotak: { status: { status: 'disabled' } } }));
  await callTool('refresh', { folder }, ctx);
  const b = await callTool('draft_basket', { folder, amount: 100000 }, ctx);
  assert.ok(b.ok, b.text);
  assert.match(b.text, /"approval_method":"browser"/);
  const g = await callTool('draft_gtt_plan', { folder }, ctx);
  assert.ok(g.ok, g.text);
  assert.doesNotMatch(g.text, /approval_method/);
});
