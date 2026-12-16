'use strict';
// 0.37.0 Milestone 6.6 (package W1, design 5.4): the release identity 0.37.0-m6.6. Version 2 analysis results are made as 0.37.0-m6.6
// and the validator accepts the SET {0.37.0-m6.5, 0.37.0-m6.6} (a saved Milestone 6.5 result stays valid; Milestone 6.5 required
// equality with 0.37.0-m6.5); version 1 results keep 0.37.0-m6.4; the analysis report, the strategy store and the service status name
// 0.37.0-m6.6; the user-facing headings name Milestone 6.6.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const R = require('../src/solver-analysis-result.js'), REP = require('../src/solver-analysis-report-0370m65.js');
const ROOT = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

const refusalV2 = (wb) => {
  const r = R.makeV2({ source: { kind: 'none', label: 'Unsupported: x', detail: { code: 'x' } }, coverage: { status: 'unsupported', warnings: [] }, resultClass: 'unsupported',
    errors: [{ code: 'x', message: 'y' }], request: { source: 'auto', allowApproximation: false }, input: { actionIndex: 0 } });
  if (wb !== undefined) r.createdBy.workbench = wb;
  return r;
};

test('M6.6 version: the constants - current 0.37.0-m6.6, version 2 accepts {6.5, 6.6}, version 1 stays 0.37.0-m6.4', () => {
  assert.equal(R.WORKBENCH_66, '0.37.0-m6.6'); assert.equal(R.WORKBENCH_CURRENT, '0.37.0-m6.6'); assert.equal(R.WORKBENCH_65, '0.37.0-m6.5');
  assert.deepEqual([...R.WORKBENCHES_V2], ['0.37.0-m6.5', '0.37.0-m6.6']); assert.ok(Object.isFrozen(R.WORKBENCHES_V2));
  assert.equal(R.WORKBENCH, '0.37.0-m6.4', 'version 1 results are made and validated exactly as before');
  assert.equal(REP.WORKBENCH, '0.37.0-m6.6', 'analysis reports');
});

test('M6.6 version: a new version 2 result is 0.37.0-m6.6 and valid; a 6.5 result stays valid; any other version is refused', () => {
  const r = refusalV2(); assert.equal(r.createdBy.workbench, '0.37.0-m6.6'); assert.deepEqual(R.validate(r), { ok: true, problems: [] });
  assert.deepEqual(R.validate(refusalV2('0.37.0-m6.5')), { ok: true, problems: [] }, 'a saved Milestone 6.5 result');
  for (const wb of ['0.37.0-m6.4', '0.37.0-m6.7', '0.37.0-M6.6', '', null, 66]) {
    const v = R.validate(refusalV2(wb)); assert.equal(v.ok, false, String(wb)); assert.ok(v.problems.some((p) => p.code === 'created-by'), String(wb));
  }
  const x = refusalV2(); delete x.createdBy; assert.ok(R.validate(x).problems.some((p) => p.code === 'created-by'));
});

test('M6.6 version: the store, the linked analyzer and the service take the current version from one place; headings name 6.6', () => {
  assert.ok(!/'0\.37\.0-m6\.5'/.test(read('analysis/strategy-store.cjs')), 'no 6.5 literal in the strategy store');
  assert.match(read('analysis/strategy-store.cjs'), /WORKBENCH_CURRENT/);
  assert.match(read('analysis/linked-analyzer.cjs'), /createdBy: \{ workbench: R\.WORKBENCH_CURRENT/);
  assert.match(read('analysis/service.cjs'), /workbench: R\.WORKBENCH_CURRENT/);
  for (const f of ['dashboard.html', 'START.html']) assert.ok(read(f).includes('Solver analysis (EightMax Test Workbench 0.37.0 Milestone 6.6)</h2>'), f);
  assert.match(read('READ-ME-FIRST.txt'), /^EIGHTMAX TEST WORKBENCH 0\.37\.0 MILESTONE 6\.6 /);
  assert.match(read('docs/CHANGELOG.md'), /^# 0\.37\.0 Milestone 6\.6 /); assert.match(read('docs/CHANGELOG.md'), /\n# 0\.37\.0 Milestone 6\.5 /);
  assert.match(read('ENGINES.cmd'), /^rem EightMax Test Workbench 0\.37\.0 Milestone 6\.6 - ENGINES/m);
});

test('M6.6 skipped tests: docs/SKIPPED-TESTS-0.37.0-M6.6.md lists the skips and the CI changes for FFmpeg and EIGHTMAX_TEST_CLI', () => {
  const d = read('docs/SKIPPED-TESTS-0.37.0-M6.6.md');
  for (const s of ['EIGHTMAX_TEST_CLI', 'video-replay-026.test.cjs', 'apt-get install', 'ffmpeg', 'native\\mwcli.exe', 'B3E675BFE2AE231E7D637DE07886AF6B511905D5225DB96FE12CE2C3CCAB2F72']) assert.ok(d.includes(s), s);
  for (const f of ['convergence', 'input-driver-035', 'runner-0362m31', 'wgc-027', 'engine-inspector-0370m4']) assert.ok(fs.existsSync(path.join(ROOT, 'tests', f + '.test.cjs')) && d.includes(f + '.test.cjs'), f);
});

// 0.37.0 M6.6 fix pass (review M1): the group counts of the skip list must agree with their own tables and with the stated total
test('M6.6 skipped tests: every group heading equals the sum of its table, and the groups sum to the stated total and equation', () => {
  const d = read('docs/SKIPPED-TESTS-0.37.0-M6.6.md');
  const body = d.slice(d.indexOf('## Every skip, by dependency'), d.indexOf('### Total:'));
  const groups = body.split(/^### /m).slice(1).map((g) => {
    const head = /^(.*): (\d+) tests?$/m.exec(g); assert.ok(head, 'group heading: ' + g.split('\n')[0]);
    const rows = g.split('\n').filter((l) => /^\| [\w.-]+\.test\.cjs \| \d+ \|/.test(l)).map((l) => Number(l.split('|')[2]));
    return { name: head[1], n: Number(head[2]), sum: rows.reduce((a, b) => a + b, 0) };
  });
  assert.equal(groups.length, 6);
  for (const g of groups) assert.equal(g.sum, g.n, g.name + ': table sums to ' + g.sum + ', heading says ' + g.n);
  const total = Number(/^### Total: (\d+) tests$/m.exec(d)[1]), eq = /sums to (\d+) = ([\d +]+)\./.exec(d);
  assert.equal(groups.reduce((a, g) => a + g.n, 0), total);
  assert.equal(Number(eq[1]), total); assert.deepEqual(eq[2].split('+').map((x) => Number(x.trim())), groups.map((g) => g.n));
  assert.equal(groups[0].n, 44, 'the EIGHTMAX_TEST_CLI group: 44 skips in the TAP of the local full suite');
});

// 0.37.0 M6.6 fix pass (review m7): the engine-manifest tool names the Workbench that makes a manifest with --workbench; without it
// the stamp stays 0.37.0-m6.5, so the three bundled manifests still regenerate byte for byte (tests/engine-manager-0370m65.test.cjs)
test('M6.6 engine-manifest tool: --workbench sets createdBy.workbench; default 0.37.0-m6.5 (bundled manifests reproducible)', async () => {
  const MF = require('../tools/engine-manifest-0370m65.cjs'), os = require('node:os');
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'm66-mf-')), folder = path.join(d, 'eightmax-9.99');
  try {
    fs.mkdirSync(folder); fs.writeFileSync(path.join(folder, 'mwcli.exe'), 'not a program');
    const base = { engineId: 'eightmax-9.99', engineVersion: '9.99', program: 'mwcli.exe', platform: 'windows-x64', build: '0123456789abcdef', apiVersion: null, run: false };
    const def = await MF.makeManifest(folder, base), m66 = await MF.makeManifest(folder, Object.assign({ workbench: R.WORKBENCH_CURRENT }, base));
    assert.equal(def.ok, true, JSON.stringify(def)); assert.equal(m66.ok, true, JSON.stringify(m66));
    assert.equal(def.manifest.createdBy.workbench, '0.37.0-m6.5'); assert.equal(m66.manifest.createdBy.workbench, '0.37.0-m6.6');
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});
