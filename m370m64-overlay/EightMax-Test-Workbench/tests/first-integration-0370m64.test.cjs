'use strict';
// EightMax Test Workbench 0.37.0 Milestone 6.4: the FIRST INTEGRATION TEST (tools/first-integration-0370m64.cjs, the standalone path
// tools/standalone-run-0370m64.cjs + tools/standalone-spec-0370m64.py, the committed expectations in
// examples/solver-analysis/first-integration/ and the Windows launchers).
//  Always: the committed expectations are complete and consistent with each other (file hashes, state / node / EV hashes, frequencies,
//  the Workbench translation of the record, the Python reference when python3 is available); the standalone path uses no Workbench
//  module; the launchers are ASCII with CRLF and the standalone check starts mwcli.exe directly.
//  With the real EightMax 5.35 mwcli (EIGHTMAX_M64_MWCLI, the pinned Linux build): the whole comparison is run again at the committed
//  settings and must be identical (Workbench == standalone, and both == the committed outputs).
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto'), cp = require('node:child_process');
const T = require('../src/solver-translate-535.js'), RH = require('../src/recorded-hand.js'), HR = require('../src/hand-replay.js'), R = require('../src/solver-analysis-result.js');
const MB = require('../analysis/mwcli-bridge.cjs'), SI = require('../analysis/solver-identity.cjs'), FIT = require('../tools/first-integration-0370m64.cjs');

const ROOT = path.join(__dirname, '..'), FI = path.join(ROOT, 'examples', 'solver-analysis', 'first-integration');
const REC = path.join(ROOT, 'examples', 'solver-analysis', 'hands', 'first-integration-bb-vs-co-open-2.5.jsonl');
const rd = (f) => fs.readFileSync(path.join(FI, f)), js = (f) => JSON.parse(rd(f).toString('utf8'));
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const tmp = (p) => fs.mkdtempSync(path.join(os.tmpdir(), p));
const rm = (d) => fs.rmSync(d, { recursive: true, force: true });
const code = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"\\])\/\/.*$/gm, '$1');
const MW = process.env.EIGHTMAX_M64_MWCLI ? path.resolve(process.env.EIGHTMAX_M64_MWCLI) : null;
const REAL = !!(MW && fs.existsSync(MW) && sha(fs.readFileSync(MW)) === SI.PINNED.linuxMwcli.sha256);
const PY = (() => { try { const r = cp.spawnSync('python3', ['--version'], { encoding: 'utf8', timeout: 10000 }); return r.status === 0; } catch (e) { return false; } })();
const decision = () => HR.decisionPoint(RH.parseJsonl(fs.readFileSync(REC, 'utf8')).records.find((r) => r.hand === 1), 7);

const FILES = ['README.txt', 'standalone-spec.json', 'standalone-node-request.json', 'standalone-ev-request.json', 'standalone-python-summary.json', 'expected-node-output.json', 'expected-ev-output.json',
  'expected-sha256.txt', 'expected.json', 'comparison.json', 'comparison.md', 'workbench-result.json', 'precomputed-2.0-result.json', 'chart-refusal-2.5-result.json', 'approximation-2.5-result.json'];

test('committed expectations: every file present, file hashes as recorded, no state file, no machine paths', () => {
  assert.deepEqual(fs.readdirSync(FI).sort(), [...FILES].sort());
  const E = js('expected.json');
  assert.equal(E.format, 'eightmax-workbench-first-integration-expected');
  for (const [f, v] of Object.entries(E.files)) { assert.equal(sha(rd(f)), v.sha256, f); assert.equal(rd(f).length, v.bytes, f); }
  assert.deepEqual(Object.keys(E.files).sort(), ['expected-ev-output.json', 'expected-node-output.json', 'expected-sha256.txt', 'standalone-ev-request.json', 'standalone-node-request.json', 'standalone-python-summary.json', 'standalone-spec.json']);
  assert.deepEqual(E.settings, { deals: 500000, threads: 2, memMiB: 2048, evSamples: 20000, evSeed: 7, evMethod: 'auto', seed: T.DEFAULTS.seed, menus: 'default', payoff: 'chip' });
  assert.equal(E.programSha256, SI.PINNED.linuxMwcli.sha256); assert.equal(E.build, 'EightMaxBuild=' + SI.PINNED.build);
  for (const f of FILES) {
    const t = rd(f).toString('utf8');
    assert.ok(!/\/home\/|\/tmp\/|[A-Z]:\\\\Users/.test(t), f + ' holds no machine path');
    if (/\.(txt|md)$/.test(f)) assert.ok(/^[\x09\x0a\x0d\x20-\x7e]*$/.test(t), f + ' is ASCII');
  }
  assert.ok(!fs.readdirSync(FI).some((f) => /\.state$/.test(f)));
});

test('committed expectations agree with each other: hashes, frequencies, EV bits, bet sizes, the comparison', () => {
  const E = js('expected.json'), node = js('expected-node-output.json'), ev = js('expected-ev-output.json'), W = js('workbench-result.json'), C = js('comparison.json');
  const txt = Object.fromEntries(rd('expected-sha256.txt').toString('ascii').trim().split('\r\n').map((l) => l.split(' ')));
  assert.deepEqual(txt, { deals: '500000', state: E.stateSha256, node: E.nodeOutputSha256, nodecrlf: E.nodeOutputSha256Crlf, evbits: E.evBits.join(','), program: E.programSha256 });
  // Windows mwcli.exe writes the --node JSON with CRLF line ends (follow-up 5a): both hashes are committed; the LF one is the file's
  assert.equal(E.nodeOutputSha256, '3bec7cce69e91ed9e0f2f106fbcfe0bfdbf44ebf359d98aac7683c35371aae8e');
  assert.equal(E.nodeOutputSha256Crlf, 'b32c6963c711fe87cc5af49864ab6b1f4bde60062305501ebef8cfbb63683952');
  assert.equal(sha(Buffer.from(rd('expected-node-output.json').toString('utf8').replace(/\n/g, '\r\n'), 'utf8')), E.nodeOutputSha256Crlf);
  const lf = rd('expected-node-output.json'), crlf = Buffer.from(lf.toString('utf8').replace(/\n/g, '\r\n'), 'utf8');
  assert.equal(FIT.nodeOutputMatch(E.nodeOutputSha256, lf), 'byte-identical');
  assert.equal(FIT.nodeOutputMatch(E.nodeOutputSha256, crlf), 'identical apart from the line ending (CRLF)');
  assert.equal(FIT.nodeOutputMatch(E.nodeOutputSha256, Buffer.from(lf.toString('utf8').replace('"stateId"', '"stateID"'))), 'different');
  assert.equal(FIT.nodeOutputMatch(E.nodeOutputSha256, Buffer.concat([crlf, Buffer.from(' ')])), 'different');
  assert.deepEqual(MB.EV_VOLATILE_FIELDS, ['elapsedMs', 'deadline', 'execution', 'work'], 'EV output comparisons leave out the run times and the work counters');
  assert.equal(MB.evOutputStable(js('expected-ev-output.json')).work, undefined);
  // inference statistics computed through the C library may differ in the last places on another CPU / C library (round 7: one Holm
  // p-value ...494 vs ...493 on a GitHub Linux runner); that alone is accepted and listed, never an EV, EV bit, strategy or count
  {
    const ev0 = js('expected-ev-output.json'), cp = () => JSON.parse(JSON.stringify(ev0));
    assert.deepEqual(MB.EV_LIBM_FIELDS, ['multipleComparisons', 'bounded']); assert.equal(MB.EV_LIBM_REL_TOLERANCE, 1e-12);
    const same0 = MB.evOutputCompare(ev0, cp()); assert.equal(same0.identical, true); assert.equal(same0.withinRounding, true);
    const vol = cp(); vol.elapsedMs = 1; vol.work = { treeVisits: 1 }; assert.equal(MB.evOutputCompare(ev0, vol).identical, true, 'volatile fields are left out');
    const holm = cp(); holm.hands[0].multipleComparisons.holmAdjustedPvsHighest[3] = 0.006107846109778493;
    assert.equal(ev0.hands[0].multipleComparisons.holmAdjustedPvsHighest[3], 0.006107846109778494, 'the committed value of round 7');
    const h = MB.evOutputCompare(ev0, holm); assert.equal(h.identical, false); assert.equal(h.withinRounding, true);
    assert.deepEqual(h.rounding.map((r) => r.path), ['.hands[0].multipleComparisons.holmAdjustedPvsHighest[3]']); assert.ok(h.maxRel > 0 && h.maxRel < 1e-15);
    const bnd = cp(); bnd.hands[0].bounded.pairStdErr[0][1] += bnd.hands[0].bounded.pairStdErr[0][1] * Number.EPSILON; assert.equal(MB.evOutputCompare(ev0, bnd).withinRounding, true);
    const far = cp(); far.hands[0].multipleComparisons.criticalValue *= 1 + 1e-9; assert.equal(MB.evOutputCompare(ev0, far).withinRounding, false, 'more than rounding');
    for (const mut of [(x) => { x.hands[0].ev[1] += Math.abs(x.hands[0].ev[1]) * Number.EPSILON; }, (x) => { x.hands[0].evBits[1] = '3fe253bce0a8112c'; }, (x) => { x.hands[0].strategy[2] += x.hands[0].strategy[2] * Number.EPSILON; },
      (x) => { x.hands[0].stdErr[1] += x.hands[0].stdErr[1] * Number.EPSILON; }, (x) => { x.hands[0].samples += 1; }, (x) => { x.coverage.policyLookups += 1; }, (x) => { x.multipleComparisons = { criticalValue: 1 }; }, (x) => { delete x.hands[0].multipleComparisons.pairs; }]) {
      const m = cp(); mut(m); const r = MB.evOutputCompare(ev0, m);
      assert.equal(r.withinRounding, false, 'a change outside the inference statistics is a difference: ' + JSON.stringify(r.differences.slice(0, 2)));
    }
  }
  assert.match(rd('expected-sha256.txt').toString('ascii'), /^[^\n]*\r\n([^\n]*\r\n)*$/, 'CRLF lines (read by the .cmd)');
  assert.equal(sha(rd('expected-node-output.json')), E.nodeOutputSha256);
  assert.equal(sha(rd('standalone-spec.json')), E.specSha256Python); assert.equal(sha(rd('standalone-node-request.json')), E.nodeRequestSha256); assert.equal(sha(rd('standalone-ev-request.json')), E.evRequestSha256);
  // node output: the decision, the hero hand, the frequencies
  const it = node.hands.items[0];
  assert.equal(node.node.stateId, 10); assert.deepEqual(node.history.map((h) => [h.seat, h.action, h.to]), [[0, 'Raise to', 2.5], [1, 'Fold', 0], [2, 'Fold', 0.5]]);
  assert.deepEqual(node.actions.map((a) => [a.name, a.to]), [['Fold', 1], ['Call', 2.5], ['Raise to', 7.5], ['All-in', 24.9]]);
  assert.deepEqual(it.cards.map(FIT.cardOf), ['5d', '5h']); assert.equal(it.i, 585); assert.equal(it.row, true);
  assert.deepEqual(it.average.map(MB.bitsOf), E.frequencyBits); assert.deepEqual(E.betSizesBB, [7.5, 24.9]);
  assert.ok(Math.abs(it.average.reduce((s, x) => s + x, 0) - 1) < 1e-9);
  // EV output: completed, the committed bits
  assert.equal(ev.status, 'completed'); const h = ev.hands.find((x) => x.i === 585);
  assert.deepEqual(h.evBits, E.evBits); assert.deepEqual(h.ev.map(MB.bitsOf), E.evBits); assert.equal(h.status, 'completed');
  // the Workbench result of the same run
  assert.equal(R.validate(W).ok, true);
  const rp = W.reproducibility;
  assert.equal(rp.stateSha256, E.stateSha256); assert.equal(rp.nodeOutputSha256, E.nodeOutputSha256); assert.deepEqual(rp.evBits, E.evBits);
  assert.equal(rp.specCanonicalSha256, E.specCanonicalSha256); assert.equal(rp.evRequestSha256, E.evRequestSha256); assert.equal(rp.deals, 500000);
  assert.deepEqual(W.actions.map((a) => MB.bitsOf(a.frequency)), W.actions.map((a) => MB.bitsOf(it.average[a.slot])));
  assert.equal(JSON.stringify(rp.evRequest), rd('standalone-ev-request.json').toString('utf8'), 'the Workbench EV request is byte-identical to the standalone one');
  // the comparison of that run
  assert.equal(C.ok, true); assert.deepEqual(C.differences, []); assert.deepEqual(C.problems, []);
  assert.ok(C.facts.length >= 19 && C.facts.every((f) => f.ok)); assert.ok(C.comparisons.length >= 23 && C.comparisons.every((c) => c.ok));
  assert.equal(C.precomputed.ok, true); assert.ok(C.precomputed.checks.every((c) => c.ok));
  for (const n of ['trained state SHA-256', 'node output SHA-256 (raw mwcli stdout)', 'EV bits', 'hero frequencies (IEEE-754 bits)', 'bet sizes (raise / all-in, bb)', 'node history (seat, slot, action, to)'])
    assert.ok(C.comparisons.some((c) => c.name === n && c.ok), n);
  assert.equal(C.hashes.stateSha256, E.stateSha256);
  assert.match(rd('comparison.md').toString('utf8'), /^Result: \*\*PASS\*\*/m);
});

test('the committed spec and requests are what the Workbench translation of the record gives (canonically and byte for byte)', () => {
  const E = js('expected.json'), dp = decision();
  assert.equal(dp.ok, true);
  const tr = T.translate(dp);
  assert.equal(tr.ok, true);
  assert.equal(sha(tr.specCanonical), E.specCanonicalSha256);
  assert.equal(sha(T.canonicalJSON(js('standalone-spec.json'))), E.specCanonicalSha256, 'the Python spec, canonicalised, is the Workbench spec');
  assert.equal(JSON.stringify(tr.node), rd('standalone-node-request.json').toString('utf8'));
  assert.equal(sha(JSON.stringify(tr.spec)), E.specSha256Workbench);
  const ps = js('standalone-python-summary.json');
  assert.equal(ps.canonicalSha256, E.specCanonicalSha256); assert.deepEqual(ps.node, tr.node); assert.deepEqual(ps.liveSeats, [7, 0, 1, 2]);
  // the hand-written facts of the tool are the reconstructed decision
  const X = FIT.EXPECTED;
  assert.deepEqual([dp.pot, dp.currentBet, dp.legal.toCall, dp.legal.minRaiseTo, dp.legal.maxRaiseTo, dp.effectiveStack], [X.pot, X.currentBet, X.toCall, X.minRaiseTo, X.maxRaiseTo, X.effectiveStack]);
  assert.deepEqual(ps.expected.behind, X.engine.behind); assert.deepEqual(ps.expected.committed, X.engine.committed);
});

test('the Python reference reproduces the committed spec and node request byte for byte', { skip: PY ? false : 'python3 not available' }, () => {
  const d = tmp('m64-fi-py-');
  try {
    const r = cp.spawnSync('python3', [path.join(ROOT, 'tools', 'standalone-spec-0370m64.py'), REC, '--hand', '1', '--action', '7', '--out-spec', path.join(d, 's.json'), '--out-node', path.join(d, 'n.json'), '--deals', '500000'], { encoding: 'utf8', timeout: 120000 });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.ok(fs.readFileSync(path.join(d, 's.json')).equals(rd('standalone-spec.json')), 'spec bytes');
    assert.ok(fs.readFileSync(path.join(d, 'n.json')).equals(rd('standalone-node-request.json')), 'node request bytes');
    const s = JSON.parse(r.stdout); delete s.run; assert.deepEqual(s, js('standalone-python-summary.json'));
  } finally { rm(d); }
});

test('the standalone path uses no Workbench module; it refuses an unpinned program and output inside the app folder', () => {
  const src = fs.readFileSync(path.join(ROOT, 'tools', 'standalone-run-0370m64.cjs'), 'utf8'), c = code(src);
  const reqs = [...c.matchAll(/require\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1]);
  assert.deepEqual(reqs.sort(), ['node:child_process', 'node:crypto', 'node:fs', 'node:path']);
  for (const w of ['../src', '../analysis', 'src/', 'analysis/', 'import(', 'shell: true']) assert.ok(!c.includes(w), 'standalone-run must not contain ' + w);
  assert.match(c, /shell: false/); assert.match(c, /standalone-spec-0370m64\.py/);
  // the first integration test starts it as its own process
  const fi = code(fs.readFileSync(path.join(ROOT, 'tools', 'first-integration-0370m64.cjs'), 'utf8'));
  assert.match(fi, /'standalone-run-0370m64\.cjs'/); assert.ok(!/require\([^)]*standalone-run/.test(fi));
  const node = process.execPath, tool = path.join(ROOT, 'tools', 'standalone-run-0370m64.cjs'), d = tmp('m64-fi-sa-');
  try {
    let r = cp.spawnSync(node, [tool, '--spec-from', 'committed', '--out', path.join(ROOT, 'tmp-standalone-out')], { encoding: 'utf8', timeout: 60000 });
    assert.equal(r.status, 2); assert.match(r.stderr, /outside the application folder/); assert.equal(fs.existsSync(path.join(ROOT, 'tmp-standalone-out')), false);
    r = cp.spawnSync(node, [tool, '--spec-from', 'committed', '--out', d, '--mwcli', node], { encoding: 'utf8', timeout: 60000 });
    assert.equal(r.status, 1);
    const s = JSON.parse(fs.readFileSync(path.join(d, 'summary.json'), 'utf8'));
    assert.equal(s.ok, false); assert.equal(s.usesWorkbenchModules, false); assert.ok(s.problems[0].startsWith('solver program SHA-256 is a pinned EightMax 5.35 build'), s.problems[0]);
    assert.ok(!fs.existsSync(path.join(d, 'train.json')), 'an unpinned program is never started for training');
    r = cp.spawnSync(node, [tool, '--spec-from', 'committed', '--out', d, '--mwcli', path.join(d, 'missing-mwcli')], { encoding: 'utf8', timeout: 60000 });
    assert.equal(r.status, 1);
    r = cp.spawnSync(node, [tool, '--out', d, '--deals', 'x'], { encoding: 'utf8', timeout: 60000 }); assert.equal(r.status, 2);
    r = cp.spawnSync(node, [path.join(ROOT, 'tools', 'first-integration-0370m64.cjs'), '--out', path.join(ROOT, 'tmp-fi-out')], { encoding: 'utf8', timeout: 60000 });
    assert.equal(r.status, 2); assert.equal(fs.existsSync(path.join(ROOT, 'tmp-fi-out')), false);
  } finally { rm(d); }
});

test('the launchers: ASCII with CRLF; the standalone check starts mwcli.exe directly (no Node.js, no Workbench code) and deletes the state', () => {
  for (const f of ['RUN-SOLVER-ANALYSIS.cmd', 'STANDALONE-SOLVER-CHECK.cmd']) {
    const b = fs.readFileSync(path.join(ROOT, f)), t = b.toString('latin1');
    assert.ok(/^[\x09\x0a\x0d\x20-\x7e]*$/.test(t), f + ' is ASCII');
    assert.equal((t.match(/\n/g) || []).length, (t.match(/\r\n/g) || []).length, f + ' uses CRLF only');
    assert.match(t, /^@echo off\r\n/);
  }
  const sc = fs.readFileSync(path.join(ROOT, 'STANDALONE-SOLVER-CHECK.cmd'), 'latin1'), lines = sc.split('\r\n').filter((l) => !/^\s*rem\b/i.test(l));
  for (const l of lines) { assert.ok(!/node\.exe|runtime\\node|%EM_NODE%|"EM_NODE=/i.test(l), 'no Node.js: ' + l); assert.ok(!/\\tools\\|\\src\\|\\analysis\\/i.test(l), 'no Workbench code: ' + l); }
  assert.match(sc, /set "EM_EXE=%EM_APP%\\solvers\\eightmax-5\.35\\mwcli\.exe"/);
  assert.match(sc, /"%EM_EXE%" "%EM_FI%\\standalone-spec\.json" %EM_DEALS% 2 "%EM_OUT%\\study\.state" 2048/);
  assert.match(sc, /"%EM_EXE%" --node "%EM_FI%\\standalone-spec\.json" "%EM_OUT%\\study\.state" "%EM_FI%\\standalone-node-request\.json" 2048/);
  assert.match(sc, /"%EM_EXE%" --ev "%EM_FI%\\standalone-spec\.json" "%EM_OUT%\\study\.state" "%EM_FI%\\standalone-ev-request\.json" 2048/);
  assert.match(sc, /set "EM_PINNED=621f81b13ddfd69b30ad144f3a6f83dabadb167b578ef6352e1704f6cf43a841"/); assert.equal(SI.PINNED.windowsMwcli.sha256, '621f81b13ddfd69b30ad144f3a6f83dabadb167b578ef6352e1704f6cf43a841');
  // the node output: byte-identical (LF) or identical apart from the line ending (CRLF, mwcli.exe on Windows), reported which
  assert.match(sc, /if \/i "%EM_NODESHA%"=="%EM_X_node%" set "EM_NODEMATCH=lf"/);
  assert.match(sc, /if not defined EM_NODEMATCH if defined EM_X_nodecrlf if \/i "%EM_NODESHA%"=="%EM_X_nodecrlf%" set "EM_NODEMATCH=crlf"/);
  assert.match(sc, /echo ok   node output identical apart from the line ending: CRLF %EM_NODESHA% = LF %EM_X_node%/);
  assert.match(sc, /if not defined EM_NODEMATCH \(\r\n  echo DIFFERENT node output/); assert.ok(!/fc \/b/.test(sc), 'no byte comparison that fails on CRLF');
  assert.match(sc, /del \/q "%EM_OUT%\\study\.state"/);
  assert.match(sc, /LOCALAPPDATA%\\EightMax-Test-Workbench\\StandaloneSolverCheck/);
  const ra = fs.readFileSync(path.join(ROOT, 'RUN-SOLVER-ANALYSIS.cmd'), 'latin1');
  assert.match(ra, /set "EM_NODE=%EM_APP%\\runtime\\node\\node\.exe"/);
  for (const v of ['serve', 'analyze', 'first-test', 'standalone', 'identity', 'verify']) assert.match(ra, new RegExp('if /i "%EM_VERB%"=="' + v + '" goto'));
  assert.match(ra, /wait-ready --port %EM_PORT%/); assert.match(ra, /start "" "http:\/\/127\.0\.0\.1:%EM_PORT%\/"/); assert.match(ra, /set "EM_PORT=48764"/);
  assert.match(ra, /call "%EM_APP%\\STANDALONE-SOLVER-CHECK\.cmd"/);
});

test('real mwcli: the first integration test at the committed settings - Workbench == standalone == committed, bit for bit', { skip: REAL ? false : 'EIGHTMAX_M64_MWCLI is not set to the pinned Linux mwcli build of EightMax 5.35', timeout: 1800000 }, () => {
  const d = tmp('m64-fi-real-');
  try {
    const t0 = Date.now();
    const r = cp.spawnSync(process.execPath, [path.join(ROOT, 'tools', 'first-integration-0370m64.cjs'), '--out', d], { encoding: 'utf8', timeout: 1700000, env: process.env });
    const s = (Date.now() - t0) / 1000;
    const J = JSON.parse(fs.readFileSync(path.join(d, 'first-integration.json'), 'utf8'));
    assert.equal(r.status, 0, r.stdout + r.stderr + JSON.stringify(J.differences) + JSON.stringify(J.problems));
    assert.equal(J.ok, true); assert.deepEqual(J.differences, []); assert.equal(J.temporaryFolderRemoved, true);
    assert.equal(J.committed.present, true); assert.equal(J.committed.sameProgram, true); assert.equal(J.committed.sameSettings, true); assert.equal(J.committed.identical, true);
    assert.equal(J.hashes.stateSha256, js('expected.json').stateSha256);
    assert.ok(s < 600, 'the default budget runs in minutes (' + s + ' s)');
    for (const f of ['first-integration.md', 'workbench-result.json', 'precomputed-2.0-result.json', 'chart-refusal-2.5-result.json', 'approximation-2.5-result.json', 'standalone/summary.json', 'standalone/node.json', 'standalone/ev.json'])
      assert.ok(fs.existsSync(path.join(d, f)), f);
    assert.ok(!fs.existsSync(path.join(d, 'standalone', 'study.state')), 'the state file is deleted');
    process.stdout.write('# first integration (real mwcli): ' + J.summary + '\n');
  } finally { rm(d); }
});
