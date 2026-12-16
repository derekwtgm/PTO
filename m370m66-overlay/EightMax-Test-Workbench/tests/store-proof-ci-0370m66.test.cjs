'use strict';
// EightMax Test Workbench 0.37.0 Milestone 6.6 (package P review fix pass): static checks of the CI drafts and of the reproducibility
// evidence of package P. Nothing here runs an engine or a CI job (a draft is NOT RUN until it runs).
//  - finding 1: every CI-draft step that judges a TAP with tools/bench-ci-0370m66.cjs tap-summary runs under `set -euo pipefail`, so
//    the judge's exit code is the step's (a "| tee" without pipefail returned tee's 0 and the job was green on a failed test);
//  - finding 2: every evidence folder that a test run from the packed Workbench tree reads is in PACK_PATHS (the tests of
//    ci-drafts/m66-store-proof.yml and the realTests of every request draft);
//  - finding 7: evidence/0.37.0-m66/hu-cfgs-repro-0370m66.json is the comparison of the two committed index files;
//  - finding 6: the Wine 5.1 evidence names its tool, which is in the tree, and holds no local path.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..'), BC = require('../tools/bench-ci-0370m66.cjs'), CMP = require('../tools/hu-cfg-compare-0370m66.cjs');
const DRAFTS = path.join(ROOT, 'ci-drafts');
const yml = () => fs.readdirSync(DRAFTS).filter((f) => /\.ya?ml$/.test(f)).map((f) => ({ f, text: fs.readFileSync(path.join(DRAFTS, f), 'utf8') }));

/** The steps of a workflow text: blocks that start at a "- name:" / "- uses:" line (comments dropped). */
function steps(text) {
  const lines = text.split('\n'), out = []; let cur = null;
  for (const l of lines) {
    if (/^\s*#/.test(l)) continue;
    if (/^\s+- (name|uses):/.test(l)) { cur = { lines: [l] }; out.push(cur); } else if (/^\S/.test(l) || /^ {2}[a-z][\w-]*:\s*$/.test(l)) cur = null; else if (cur) cur.lines.push(l);
  }
  return out.map((s) => s.lines.join('\n'));
}

test('M6.6 P review finding 1: every tap-summary judge step of the CI drafts fails with the judge (set -euo pipefail, no masked exit code)', () => {
  let n = 0;
  for (const { f, text } of yml()) for (const s of steps(text).filter((x) => /tap-summary/.test(x))) {
    n++;
    assert.match(s, /set -euo pipefail|^\s+shell: bash\s*$/m, f + ': a judge step without pipefail and -e:\n' + s);
    assert.doesNotMatch(s, /set -uo pipefail/, f + ': -e missing');
  }
  assert.ok(n >= 2, 'the store-proof and q537 judge steps were found (' + n + ')');
});

test('M6.6 P review finding 2: every evidence folder read by a test run from the packed tree is in PACK_PATHS', () => {
  const store = fs.readFileSync(path.join(DRAFTS, 'm66-store-proof.yml'), 'utf8');
  const files = new Set((store.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n').match(/tests\/[a-z0-9.-]+\.test\.cjs/g) || []));
  for (const f of fs.readdirSync(DRAFTS).filter((x) => /request.*\.json$/.test(x))) for (const t of JSON.parse(fs.readFileSync(path.join(DRAFTS, f), 'utf8')).realTests || []) files.add(t);
  assert.ok(files.has('tests/hu-cfg-export-0370m66.test.cjs') && files.has('tests/strategy-store-0370m66.test.cjs') && files.has('tests/engine-manifest-537-0370m66.test.cjs'), [...files].join(' '));
  const covered = (p) => BC.PACK_PATHS.some((q) => p === q || p.startsWith(q + '/'));
  const missing = [];
  for (const t of files) {
    assert.ok(covered(t), t + ' itself is packed');
    const c = fs.readFileSync(path.join(ROOT, t), 'utf8');
    // evidence/0.37.0-m66/<folder> as a path string or as path.join arguments ('evidence', '0.37.0-m66', '<folder>')
    const re = /evidence(?:\/|['"],\s*['"])0\.37\.0-m66(?:\/|['"],\s*['"])([A-Za-z0-9_-]+)/g;
    for (let m; (m = re.exec(c));) { const p = 'evidence/0.37.0-m66/' + m[1]; if (fs.existsSync(path.join(ROOT, p)) && fs.statSync(path.join(ROOT, p)).isDirectory() && !covered(p)) missing.push(t + ' reads ' + p); }
    for (const m of c.matchAll(/require\('\.\.\/([^/']+)\//g)) assert.ok(covered(m[1]), t + ' requires ' + m[1] + '/, which is not packed');
  }
  assert.deepEqual(missing, [], 'evidence folders read by CI-run tests but not packed');
  assert.ok(BC.PACK_PATHS.includes('evidence/0.37.0-m66/hu-cfgs'));
});

test('M6.6 P review finding 7: the hu-cfg reproducibility record is the comparison of the two committed index files (16 of 16 the same)', () => {
  const E = path.join(ROOT, 'evidence', '0.37.0-m66');
  const rec = JSON.parse(fs.readFileSync(path.join(E, 'hu-cfgs-repro-0370m66.json'), 'utf8'));
  const a = JSON.parse(fs.readFileSync(path.join(E, 'hu-cfgs-earlier-run-index.json'), 'utf8')), b = JSON.parse(fs.readFileSync(path.join(E, 'hu-cfgs', 'index.json'), 'utf8'));
  const again = CMP.compare(a, b);
  assert.deepEqual({ cells: rec.cells, same: rec.same, differ: rec.differ, onlyA: rec.onlyA, onlyB: rec.onlyB, allSame: rec.allSame }, again);
  assert.equal(again.allSame, true); assert.equal(again.same, 16);
  assert.notEqual(a.created, b.created, 'two different runs');
  // a difference is found (the comparison is not vacuous)
  const b2 = JSON.parse(JSON.stringify(b)); b2.cells[0].cfgSha256 = '0'.repeat(64);
  assert.deepEqual(CMP.compare(a, b2).cells[0].differs, ['cfgSha256']);
  for (const f of ['hu-cfgs-repro-0370m66.json', 'hu-cfgs-earlier-run-index.json']) assert.doesNotMatch(fs.readFileSync(path.join(E, f), 'utf8'), /\/home\/|\/tmp\/|\/root\/|[A-Z]:\\\\/, f);
});

test('M6.6 P review finding 6: the Wine 5.1 functional evidence names its tool (in the tree), is labelled NOT a Windows PASS and holds no local path', () => {
  const f = path.join(ROOT, 'evidence', '0.37.0-m66', 'store', 'store-resume-wine-51-functional.json'), t = fs.readFileSync(f, 'utf8'), w = JSON.parse(t);
  assert.equal(w.tool, 'tests/fixtures/m66/store/wine51-resume-check.cjs'); assert.ok(fs.existsSync(path.join(ROOT, w.tool)));
  assert.match(w.label, /NOT a Windows PASS/); assert.equal(w.allIdentical, w.cases.every((c) => c.identical));
  assert.doesNotMatch(t, /\/home\/|\/tmp\/|\/root\/|[A-Z]:\\\\/);
  const W = require('../tests/fixtures/m66/store/wine51-resume-check.cjs');
  assert.throws(() => W.parseArgs(['--work', '/x']), /--wineprefix/);
  assert.deepEqual(W.parseArgs(['--work', '/x', '--wineprefix', '/y', '--pairs', '1000+2000']).pairs, [[1000, 2000]]);
});
