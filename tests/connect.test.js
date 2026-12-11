'use strict';
// Spec 002 US2 (T026): connect drives every broker to live or skipped, one round at a time.
const test = require('node:test');
const assert = require('node:assert');
const { tmpEnv, fixture, writeProfile } = require('./helpers');
const capture = require('../hooks/capture');
const { callTool } = require('../core/tools');

const NOW = '2026-11-16T05:00:00Z';
const ctx = (iso = NOW) => ({ edition: 'full', now: () => new Date(iso) });
const g2 = (name) => fixture(`kite-gen2/${name}`);
const hook = (tool_name, tool_input, payload, iso = NOW, isError = false) => capture.run({
  hook_event_name: isError ? 'PostToolUseFailure' : 'PostToolUse', tool_name, tool_input,
  ...(isError ? { error: payload } : { tool_response: JSON.stringify(payload) }),
}, new Date(iso));

const KITE = ['mcp__kite__session', 'mcp__kite__portfolio', 'mcp__kite__gtt', 'mcp__kite__orders', 'mcp__kite__mutual_funds', 'mcp__kite__market'];
const KOTAK = ['mcp__kotak__get_login', 'mcp__kotak__validate_login', 'mcp__kotak__get_holdings', 'mcp__kotak__get_limits'];

function setup(brokers = { kite: { enabled: true }, kotak: { enabled: true, ucc: 'UCC1' } }) {
  const { folder } = tmpEnv();
  writeProfile(folder, { schema_version: 2, brokers });
  return folder;
}

function kiteReads(iso = NOW) {
  hook('mcp__kite__portfolio', { mode: 'holdings', type: 'full', limit: 500 }, g2('holdings-full.json'), iso);
  hook('mcp__kite__gtt', { mode: 'list', limit: 500 }, g2('gtts.json'), iso);
  hook('mcp__kite__portfolio', { mode: 'margins' }, g2('margins.json'), iso);
}

test('Kite generation 2: session check first, then the full reads by their full names', async () => {
  const folder = setup({ kite: { enabled: true } });
  const a = await callTool('connect', { folder, tools: KITE }, ctx());
  assert.strictEqual(a.ready, false);
  assert.deepStrictEqual(a.next, [{ do: 'call', tool: 'mcp__kite__session', args: { mode: 'status' }, why: 'check whether Kite renews by itself' }]);
  hook('mcp__kite__session', { mode: 'status' }, g2('session-expired-refreshable.json'));
  const b = await callTool('connect', { folder, tools: KITE }, ctx());
  assert.deepStrictEqual(b.next.map((s) => [s.tool, s.args.mode]), [['mcp__kite__portfolio', 'holdings'], ['mcp__kite__gtt', 'list'], ['mcp__kite__portfolio', 'margins']]);
  assert.strictEqual(b.manual.length, 0, 'a refreshable session needs no login');
  kiteReads();
  const c = await callTool('connect', { folder, tools: KITE }, ctx());
  assert.strictEqual(c.ready, true);
  assert.strictEqual(c.brokers.kite.status, 'live');
  assert.match(c.text, /All connected/);
});

test('a login is asked only after a read failed with a login error, and all manual steps come at once', async () => {
  const folder = setup();
  hook('mcp__kite__session', { mode: 'status' }, { authenticated: false, kite_session_expired: true, refresh_available: false });
  hook('mcp__kotak__get_holdings', {}, 'Session expired, please login again', NOW, true);
  const r = await callTool('connect', { folder, tools: [...KITE, ...KOTAK] }, ctx());
  assert.strictEqual(r.ready, false);
  assert.strictEqual(r.brokers.kite.status, 'needs_login');
  assert.strictEqual(r.brokers.kotak.status, 'needs_login');
  assert.deepStrictEqual(r.manual.map((m) => m.broker), ['kite', 'kotak']);
  assert.deepStrictEqual(r.next, [{ do: 'call', tool: 'mcp__kotak__get_login', args: { ucc: 'UCC1' }, why: 'start the Kotak Neo QR login' }]);
  assert.match(r.text, /Needs you, all at once/);
});

test('Kotak with no session validated asks for the QR login with every step, not reads', async () => {
  const folder = setup({ kite: { enabled: false }, kotak: { enabled: true, ucc: 'UCC1' } });
  const r = await callTool('broker_status', { folder, tools: KOTAK }, ctx());
  assert.strictEqual(r.brokers.kotak.status, 'needs_login');
  assert.deepStrictEqual(r.next, [{ do: 'call', tool: 'mcp__kotak__get_login', args: { ucc: 'UCC1' }, why: 'start the Kotak Neo QR login' }]);
  assert.match(r.brokers.kotak.detail, /get_login with your UCC.*scan the QR.*validate_login with the sessionid.*get_holdings, get_limits/);
  assert.strictEqual(r.manual.length, 1);
});

test('Kotak login walks get_login, validate_login, then reads with the same sessionid on the same server', async () => {
  const session = require('../core/lib/session');
  const folder = setup({ kite: { enabled: false }, kotak: { enabled: true, ucc: 'UCC1' } });
  hook('mcp__kotak__get_login', { ucc: 'UCC1' }, { sessionid: 'SECRET-SID', link: 'https://example.invalid/qr' });
  const a = await callTool('connect', { folder, tools: KOTAK }, ctx());
  assert.strictEqual(a.brokers.kotak.status, 'needs_login');
  assert.deepStrictEqual(a.next.map((s) => s.tool), ['mcp__kotak__validate_login']);
  assert.doesNotMatch(JSON.stringify(session.read('kotak', 'login')), /SECRET-SID/, 'the session id is never stored');
  hook('mcp__kotak__validate_login', { sessionid: 'SECRET-SID' }, 'Success', '2026-11-16T05:01:00Z');
  assert.doesNotMatch(JSON.stringify(session.read('kotak', 'session')), /SECRET-SID/);
  const b = await callTool('connect', { folder, tools: KOTAK }, ctx('2026-11-16T05:02:00Z'));
  assert.deepStrictEqual(b.next.map((s) => s.tool), ['mcp__kotak__get_holdings', 'mcp__kotak__get_limits']);
  assert.ok(b.next.every((s) => /sessionid/.test(s.args.sessionid)));
  assert.deepStrictEqual(b.manual, []);
});

test('issue #52: reads saying Session Expired right after a validated login are not another login', async () => {
  const folder = setup({ kite: { enabled: false }, kotak: { enabled: true, ucc: 'UCC1' } });
  hook('mcp__kotak__get_login', { ucc: 'UCC1' }, { ok: true }, '2026-11-16T04:59:00Z');
  hook('mcp__kotak__validate_login', { sessionid: 'S1' }, 'Success', '2026-11-16T05:00:00Z');
  hook('mcp__kotak__get_holdings', { sessionid: 'S1' }, 'Session Expired, Please login again.', '2026-11-16T05:01:00Z', true);
  const same = await callTool('connect', { folder, tools: KOTAK }, ctx('2026-11-16T05:02:00Z'));
  assert.strictEqual(same.brokers.kotak.status, 'outage');
  assert.match(same.brokers.kotak.detail, /#52/);
  assert.ok(same.next.every((s) => !/get_login/.test(s.tool)));
  assert.strictEqual(same.ready, true);
  hook('mcp__kotak__get_holdings', { sessionid: 'OLD' }, 'Session Expired, Please login again.', '2026-11-16T05:03:00Z', true);
  const other = await callTool('connect', { folder, tools: KOTAK }, ctx('2026-11-16T05:04:00Z'));
  assert.strictEqual(other.brokers.kotak.status, 'reading');
  assert.match(other.brokers.kotak.detail, /different sessionid/);
});

test('issue #52: a read sent to the other Kotak server is re-read on the server that was validated', async () => {
  const folder = setup({ kite: { enabled: false }, kotak: { enabled: true, ucc: 'UCC1' } });
  const both = [...KOTAK, 'mcp__kotak-neo__get_login', 'mcp__kotak-neo__validate_login', 'mcp__kotak-neo__get_holdings', 'mcp__kotak-neo__get_limits'];
  hook('mcp__kotak-neo__validate_login', { sessionid: 'S1' }, 'Success', '2026-11-16T05:00:00Z');
  hook('mcp__kotak__get_holdings', { sessionid: 'S1' }, 'Session Expired, Please login again.', '2026-11-16T05:01:00Z', true);
  const r = await callTool('connect', { folder, tools: both }, ctx('2026-11-16T05:02:00Z'));
  assert.strictEqual(r.brokers.kotak.status, 'reading');
  assert.deepStrictEqual(r.next.map((s) => s.tool), ['mcp__kotak-neo__get_holdings', 'mcp__kotak-neo__get_limits']);
});

test('a fresh logged-out chat is told to log in to both brokers', async () => {
  const folder = setup();
  const a = await callTool('broker_status', { folder, tools: [...KITE, ...KOTAK] }, ctx());
  assert.strictEqual(a.brokers.kotak.status, 'needs_login');
  hook('mcp__kite__session', { mode: 'status' }, 'Error: unknown tool "session"', NOW, true);
  const b = await callTool('broker_status', { folder, tools: [...KITE, ...KOTAK] }, ctx());
  assert.strictEqual(b.brokers.kite.status, 'needs_login');
  assert.strictEqual(b.brokers.kotak.status, 'needs_login');
  assert.deepStrictEqual(b.manual.map((m) => m.broker), ['kite', 'kotak']);
  assert.doesNotMatch(b.text, /outage|tools changed/i);
});

test('the Kite MCP calling a current tool unknown is a login, not an outage or a rename', async () => {
  const folder = setup({ kite: { enabled: true } });
  hook('mcp__kite__session', { mode: 'status' }, g2('session-ok.json'));
  hook('mcp__kite__portfolio', { mode: 'holdings', type: 'full', limit: 500 }, 'unknown tool "portfolio"', NOW, true);
  const r = await callTool('connect', { folder, tools: KITE }, ctx());
  assert.strictEqual(r.brokers.kite.status, 'needs_login');
  assert.strictEqual(r.ready, false);
});

test('skip carries the broker with the age of its last data', async () => {
  const folder = setup();
  kiteReads('2026-11-16T04:50:00Z');
  hook('mcp__kotak__get_holdings', {}, 'x', '2026-11-15T05:00:00Z');
  const r = await callTool('connect', { folder, tools: [...KITE, ...KOTAK], skip: ['kotak'] }, ctx());
  assert.strictEqual(r.ready, true);
  assert.strictEqual(r.brokers.kotak.status, 'skipped');
  assert.match(r.text, /Connected: kite · skipped: kotak \(data from /);
});

test('unattended never asks for a login and is ready with each non-live broker skipped', async () => {
  const folder = setup();
  hook('mcp__kite__session', { mode: 'status' }, { kite_session_expired: true, refresh_available: false });
  hook('mcp__kotak__get_holdings', {}, 'Session expired, please login again', NOW, true);
  const r = await callTool('connect', { folder, tools: [...KITE, ...KOTAK], unattended: true }, ctx());
  assert.strictEqual(r.ready, true);
  assert.deepStrictEqual(r.manual, []);
  assert.ok(r.next.every((s) => !/login/.test(s.tool)));
  assert.strictEqual(r.brokers.kite.status, 'skipped');
  assert.strictEqual(r.brokers.kotak.status, 'skipped');
});

test('a broker whose MCP is not in the chat is not_connected, with one manual step', async () => {
  const folder = setup();
  kiteReads();
  const r = await callTool('connect', { folder, tools: KITE }, ctx());
  assert.strictEqual(r.brokers.kite.status, 'live');
  assert.strictEqual(r.brokers.kotak.status, 'not_connected');
  assert.match(r.manual[0].steps[0], /Connect the Kotak Neo MCP/);
});

test('an outage is reported and does not hold up ready', async () => {
  const folder = setup({ kite: { enabled: true } });
  hook('mcp__kite__session', { mode: 'status' }, g2('session-ok.json'));
  hook('mcp__kite__portfolio', { mode: 'holdings', type: 'full', limit: 500 }, 'upstream 502 bad gateway', NOW, true);
  hook('mcp__kite__gtt', { mode: 'list', limit: 500 }, g2('gtts.json'));
  hook('mcp__kite__portfolio', { mode: 'margins' }, g2('margins.json'));
  const r = await callTool('connect', { folder, tools: KITE }, ctx());
  assert.strictEqual(r.brokers.kite.status, 'outage');
  assert.strictEqual(r.ready, true);
  assert.match(r.text, /do not log in again/);
});

test('connect needs the tool names', async () => {
  const folder = setup();
  const r = await callTool('connect', { folder }, ctx());
  assert.strictEqual(r.ok, false);
});

test('a broker read by the local engine is live even with no broker tools in the chat', async () => {
  const folder = setup({ kite: { enabled: true } });
  const session = require('../core/lib/session');
  const now = new Date(NOW);
  session.saveLocal('kite', 'holdings', JSON.stringify(g2('holdings-full.json').data), { now });
  session.saveLocal('kite', 'gtts', JSON.stringify(g2('gtts.json').data), { now });
  session.saveLocal('kite', 'margins', JSON.stringify(g2('margins.json')), { now });
  const r = await callTool('connect', { folder, tools: ['mcp__portfolio-local__portfolio_status'] }, ctx());
  assert.strictEqual(r.brokers.kite.status, 'live', r.text);
  assert.strictEqual(r.ready, true);
});
