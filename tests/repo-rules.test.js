'use strict';
// Rules for working on this repo, enforced here instead of in prose. Each check is also shown
// failing on a violation.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { SHIPPED, fullFiles, zip, crc32 } = require('../scripts/build');

const ROOT = path.join(__dirname, '..');
const gitIn = (cwd) => (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe', env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });

// Shipped files that differ from the release tag of the version in plugin.json. Empty when that
// version is not released yet. CI clones without tags, so a missing tag is looked up on origin;
// if origin cannot be reached this throws rather than passing.
function changedSinceRelease(root) {
  const git = gitIn(root);
  const tag = `v${JSON.parse(fs.readFileSync(path.join(root, '.claude-plugin', 'plugin.json'), 'utf8')).version}`;
  if (!git('tag', '--list', tag).trim()) {
    if (!git('ls-remote', '--tags', 'origin', `refs/tags/${tag}`).trim()) return [];
    // --depth would cut the history of a full clone.
    const depth = git('rev-parse', '--is-shallow-repository').trim() === 'true' ? ['--depth=1'] : [];
    git('fetch', ...depth, 'origin', `refs/tags/${tag}:refs/tags/${tag}`);
  }
  return git('diff', '--name-only', tag, '--', ...SHIPPED).split('\n').filter(Boolean);
}

test('shipped files changed since the last release carry a new version', () => {
  assert.deepStrictEqual(changedSinceRelease(ROOT), [], 'this version is already released: bump it (docs/release.md, step 1), then npm run build');
});

test('version check fails on a shipped change under a released version, and passes once bumped', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pc-version-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const origin = path.join(dir, 'origin');
  const clone = path.join(dir, 'clone');
  const write = (root, f, s) => { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), s); };
  const version = (root, v) => write(root, '.claude-plugin/plugin.json', JSON.stringify({ version: v }));
  for (const f of SHIPPED) write(origin, fs.statSync(path.join(ROOT, f)).isDirectory() ? `${f}/x.js` : f, 'old');
  version(origin, '1.0.0');
  write(origin, 'docs/a.md', 'old');
  const git = gitIn(origin);
  git('init', '-q');
  git('add', '.');
  git('-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', 'commit', '-qm', 'release');
  gitIn(dir)('clone', '-q', origin, clone);
  assert.deepStrictEqual(changedSinceRelease(clone), [], 'not released yet');
  git('tag', '--no-sign', 'v1.0.0');

  write(clone, 'docs/a.md', 'new');
  assert.deepStrictEqual(changedSinceRelease(clone), [], 'docs are not shipped');
  write(clone, 'core/x.js', 'new');
  assert.deepStrictEqual(changedSinceRelease(clone), ['core/x.js']);
  version(clone, '1.0.1');
  assert.deepStrictEqual(changedSinceRelease(clone), [], 'bumped');
});

// Compares names and checksums, not bytes: compressed output can differ between Node versions.
function bundleDrift(files, buf) {
  const packed = new Map();
  const end = buf.length - 22;
  for (let i = 0, p = buf.readUInt32LE(end + 16); i < buf.readUInt16LE(end + 10); i++) {
    const n = buf.readUInt16LE(p + 28);
    packed.set(buf.toString('utf8', p + 46, p + 46 + n), buf.readUInt32LE(p + 16));
    p += 46 + n;
  }
  return [...new Set([...files.keys(), ...packed.keys()])].filter((f) => !files.has(f) || packed.get(f) !== crc32(files.get(f)));
}

test('the committed .plugin file is built from the current source', () => {
  const drift = bundleDrift(fullFiles(), fs.readFileSync(path.join(ROOT, 'portfolio-copilot.plugin')));
  assert.deepStrictEqual(drift, [], 'portfolio-copilot.plugin is out of date: npm run build');
});

test('bundle check fails on an edited, an added and a removed file', () => {
  const built = zip(new Map([['a', Buffer.from('1')], ['b', Buffer.from('2')], ['gone', Buffer.from('3')]]));
  const now = new Map([['a', Buffer.from('1')], ['b', Buffer.from('edited')], ['new', Buffer.from('4')]]);
  assert.deepStrictEqual(bundleDrift(now, built).sort(), ['b', 'gone', 'new']);
});

test('CLAUDE.md and AGENTS.md stay within 100 lines together', () => {
  const lines = ['CLAUDE.md', '.claude/CLAUDE.md', 'AGENTS.md'].map((f) => path.join(ROOT, f)).filter((f) => fs.existsSync(f))
    .reduce((n, f) => n + fs.readFileSync(f, 'utf8').trimEnd().split('\n').length, 0);
  assert.ok(lines <= 100, `${lines} lines: turn a rule into a check, or cut it`);
});
