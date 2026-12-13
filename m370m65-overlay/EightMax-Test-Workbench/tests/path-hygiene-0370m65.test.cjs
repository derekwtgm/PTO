'use strict';
// EightMax Test Workbench 0.37.0 Milestone 6.5: no development-machine path (home folder, scratch folder, development trees, temporary
// folders) in the files Milestone 6.5 adds (release-0370-m65.json, written by tools/make-release-0370m65.py record), inside .gz and
// .tgz files too. A changed Milestone 6.4 file may keep the occurrences its 6.4 version had (tests/fixtures/m65/path-hygiene-inherited-0370m65.json).
// Synthetic arguments in tests ('--out /tmp/a') are allowed: under tests/ (not tests/fixtures/) only the home, scratch and development
// folders count. The same rule as the development tool m370m65-dev/tools/path-hygiene-0370m65.py of the PTO repository (not shipped), which
// rewrites the files (fix) and writes the inherited counts.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib');

const ROOT = path.resolve(__dirname, '..');
const REC = JSON.parse(fs.readFileSync(path.join(ROOT, 'release-0370-m65.json'), 'utf8'));
const INH = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/m65/path-hygiene-inherited-0370m65.json'), 'utf8')).counts;
const NEW_KEYS = ['newModules', 'newTools', 'newTests', 'newTestFixtures', 'newData', 'newDocuments', 'newLaunchers', 'otherNewFiles'];
const SELF = new Set(['tests/path-hygiene-0370m65.test.cjs']);   // its own rule examples
const STRICT = /\/home\/user|\/tmp\/claude|claude-0\/|(?<![A-Za-z0-9_.])\/root\//g;
const LOOSE_TMP = /(?<![A-Za-z0-9_.<>-])\/tmp\//g;
const isTest = (rel) => rel.startsWith('tests/') && !rel.startsWith('tests/fixtures/');

function scanBytes(rel, buf) {
  // latin1 keeps every byte as one character, so a tar archive or binary data is scanned as it is
  const s = buf.toString('latin1');
  return (s.match(STRICT) || []).length + (isTest(rel) ? 0 : (s.match(LOOSE_TMP) || []).length);
}
function count(rel) {
  const raw = fs.readFileSync(path.join(ROOT, rel));
  const body = raw[0] === 0x1f && raw[1] === 0x8b ? zlib.gunzipSync(raw) : raw;   // .gz and .tgz (the tar inside is plain)
  return scanBytes(rel, body);
}

test('M6.5 path hygiene: the release record lists the new and changed files this test reads', () => {
  for (const k of NEW_KEYS.concat(['changedModules'])) assert.ok(Array.isArray(REC[k]), k);
  assert.ok(NEW_KEYS.reduce((n, k) => n + REC[k].length, 0) > 100);
  for (const rel of Object.keys(INH)) assert.ok(REC.changedModules.includes(rel), rel + ' is a changed 6.4 file');
});

test('M6.5 path hygiene: no new 6.5 file names a development-machine path (inside .gz and .tgz too)', () => {
  const bad = [];
  for (const rel of [...new Set(NEW_KEYS.flatMap((k) => REC[k]))]) {
    if (SELF.has(rel) || !fs.existsSync(path.join(ROOT, rel))) continue;
    const n = count(rel); if (n) bad.push(rel + ': ' + n);
  }
  assert.deepEqual(bad, [], 'run the development tool path-hygiene-0370m65.py fix (PTO m370m65-dev/tools), then make-release-0370m65.py record and manifest');
});

test('M6.5 path hygiene: a changed 6.4 file has no more development-machine paths than its 6.4 version', () => {
  const bad = [];
  for (const rel of REC.changedModules) {
    if (!fs.existsSync(path.join(ROOT, rel))) continue;
    const n = count(rel), allowed = INH[rel] || 0; if (n > allowed) bad.push(rel + ': ' + n + ' (6.4: ' + allowed + ')');
  }
  assert.deepEqual(bad, []);
});

test('M6.5 path hygiene: the rule finds what it must and allows synthetic test arguments', () => {
  const b = (s) => Buffer.from(s);
  const found = (rel, s) => scanBytes(rel, b(s)) > 0;
  assert.ok(found('evidence/x.json', '"/home/user/work/em536/x"'));
  assert.ok(found('evidence/x.json', '"/tmp/claude-0/s/1/scratchpad/a"'));
  assert.ok(found('evidence/x.log', 'state in /tmp/em-x/y'));
  assert.ok(found('docs/x.md', '/root/.claude/a'));
  assert.ok(!found('tests/x.test.cjs', "['--out', '/tmp/a']"));
  assert.ok(found('tests/x.test.cjs', "'/home/user/a'"));
  assert.ok(found('tests/fixtures/m65/x.json', '/tmp/a'));
  assert.ok(!found('docs/x.md', '<tmp>/a <scratch>/b <dev>/c <home>/d sub/tmp/e'));
  assert.ok(scanBytes('evidence/x.tgz', zlib.gunzipSync(zlib.gzipSync(b('x/home/user/y')))) > 0);
});
