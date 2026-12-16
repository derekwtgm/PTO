'use strict';
// EightMax Test Workbench 0.37.0 Milestone 6.6, dev round 3 defect: tools/make-manifest.py left out EVERY file named SHA256SUMS.txt,
// not only the top-level manifest, so the fixture examples/engine-fixtures/engine-folders/eightmax-5.25-identity-only/SHA256SUMS.txt
// (and evidence/0.37.0-m66/hu-cfgs/SHA256SUMS.txt) were unlisted. tools/release-integrity.cjs then reported "file not in the release
// manifest" as a WARNING, and M3.1 scenario M (runner-0362m31.test.cjs) failed on Linux CI with 'WARNING' !== 'PASS'.
// These checks fail directly when a release file is missing from SHA256SUMS.txt.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..'), RI = require('../tools/release-integrity.cjs');

test('M6.6 round 3: the release tree has no file that SHA256SUMS.txt does not list (release-integrity: no unlisted file)', () => {
  const r = RI.check(ROOT);
  assert.deepEqual(r.failures, [], 'integrity failures');
  assert.deepEqual(r.unexpectedOther, [], 'files not in the release manifest');
  assert.deepEqual(r.unexpectedExecutables || [], [], 'executables not in the release manifest');
});

test('M6.6 round 3: nested SHA256SUMS.txt files are listed; only the top-level manifest is left out', () => {
  const listed = new Set(fs.readFileSync(path.join(ROOT, 'SHA256SUMS.txt'), 'utf8').split(/\r?\n/).filter(Boolean).map((l) => l.slice(66).replace(/^\*/, '')));
  assert.equal(listed.has('SHA256SUMS.txt'), false);
  assert.ok(listed.has('examples/engine-fixtures/engine-folders/eightmax-5.25-identity-only/SHA256SUMS.txt'));
  const tool = fs.readFileSync(path.join(ROOT, 'tools/make-manifest.py'), 'utf8');
  assert.doesNotMatch(tool.split('\n').filter((l) => !l.trim().startsWith('#')).join('\n'), /p\.name != 'SHA256SUMS\.txt'/, 'make-manifest.py must not drop nested SHA256SUMS.txt files');
});
