'use strict';
// EightMax Test Workbench 0.37.0 Milestone 6.4: the solver ANALYSIS RESULT format (src/solver-analysis-result.js).
//  - the committed example results (native calculation, precomputed strategy, approximation, refusal) pass validate();
//  - the honesty rules: gtoClaim and accuracyVerified are always false; a refusal lists no actions; an approximation needs
//    allowApproximation and names its mapping; a native calculation is 'exact' (quality problems are warnings), records its hashes,
//    EV bits, seeds and a verified solver identity; a result that failed the decision validation is never exact;
//  - canonical({stable}) ignores timings, resources, the program path and cache hits; summary() and the small helpers.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const R = require('../src/solver-analysis-result.js');
const RH = require('../src/recorded-hand.js'), HR = require('../src/hand-replay.js');

const ROOT = path.join(__dirname, '..'), FI = path.join(ROOT, 'examples', 'solver-analysis', 'first-integration');
const load = (f) => JSON.parse(fs.readFileSync(path.join(FI, f), 'utf8'));
const clone = (x) => JSON.parse(JSON.stringify(x));
const codes = (r) => R.validate(r).problems.map((p) => p.code);
const code = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"\\])\/\/.*$/gm, '$1');

test('module: constants, frozen exports, pure (no I/O, no process, no network, no global state)', () => {
  assert.equal(R.FORMAT, 'eightmax-workbench-solver-analysis'); assert.equal(R.VERSION, 1); assert.equal(R.WORKBENCH, '0.37.0-m6.4');
  assert.deepEqual([...R.SOURCE_KINDS], ['native-calculation', 'precomputed-strategy', 'approximation', 'none']);
  assert.deepEqual([...R.STATUS], ['exact', 'approximate', 'unsupported', 'error']);
  assert.deepEqual([...R.REQUEST_SOURCES], ['auto', 'native', 'precomputed']);
  assert.deepEqual([...R.INFLUENCE], ['none', 'minor', 'notable', 'substantial']);
  assert.ok(Object.isFrozen(R) && Object.isFrozen(R.KEYS) && Object.isFrozen(R.WARNING_CODES));
  assert.equal(R.KEYS[R.KEYS.length - 2], 'gtoClaim'); assert.equal(R.KEYS[R.KEYS.length - 1], 'accuracyVerified');
  const src = code(fs.readFileSync(path.join(ROOT, 'src', 'solver-analysis-result.js'), 'utf8'));
  for (const w of ['require(', 'fetch(', 'XMLHttpRequest', 'WebSocket', 'child_process', 'localStorage', 'document.', 'window.', 'eval(', 'new Function', '127.0.0.1', 'localhost'])
    assert.ok(!src.includes(w), 'must not contain ' + w);
  assert.match(src, /gtoClaim\s*:\s*false/); assert.match(src, /accuracyVerified\s*:\s*false/);
});

test('the committed example results are valid results of each kind', () => {
  const want = { 'workbench-result.json': ['native-calculation', 'exact'], 'precomputed-2.0-result.json': ['precomputed-strategy', 'exact'],
    'approximation-2.5-result.json': ['approximation', 'approximate'], 'chart-refusal-2.5-result.json': ['none', 'unsupported'] };
  for (const [f, [kind, status]] of Object.entries(want)) {
    const r = load(f), v = R.validate(r);
    assert.equal(v.ok, true, f + ': ' + JSON.stringify(v.problems));
    assert.equal(r.source.kind, kind, f); assert.equal(r.coverage.status, status, f);
    assert.deepEqual(Object.keys(r), [...R.KEYS], f + ' key order');
    assert.equal(r.gtoClaim, false); assert.equal(r.accuracyVerified, false);
  }
  const n = load('workbench-result.json');
  assert.equal(n.solver.identityVerified, true); assert.match(n.solver.build, /^[0-9a-f]{16}$/);
  assert.equal(n.actions.reduce((s, a) => s + a.frequency, 0).toFixed(9), '1.000000000');
  assert.ok(n.coverage.warnings.some((w) => w.code === 'influence-substantial'), 'the quality problem is a warning, the status stays exact');
  assert.equal(load('chart-refusal-2.5-result.json').actions.length, 0);
  assert.match(load('approximation-2.5-result.json').source.label, /^APPROXIMATION/);
});

test('honesty rules: no GTO / accuracy claim, refusals list nothing, approximations only when allowed and with their mapping', () => {
  const n = load('workbench-result.json'), a = load('approximation-2.5-result.json'), u = load('chart-refusal-2.5-result.json');
  let x = clone(n); x.gtoClaim = true; assert.ok(codes(x).includes('gto-claim'));
  x = clone(n); x.accuracyVerified = true; assert.ok(codes(x).includes('accuracy-claim'));
  x = clone(n); delete x.gtoClaim; assert.ok(codes(x).includes('missing-block') && codes(x).includes('gto-claim'));
  x = clone(u); x.actions = clone(n.actions); assert.ok(codes(x).includes('actions-on-refusal'));
  x = clone(u); x.errors = []; assert.ok(codes(x).includes('errors-shape'), 'a refusal names its reason');
  x = clone(a); x.request.allowApproximation = false; assert.ok(codes(x).includes('approximation-not-allowed'));
  x = clone(a); delete x.source.detail.mapping; assert.ok(codes(x).includes('approximation-mapping'));
  x = clone(a); x.coverage.status = 'exact'; assert.ok(codes(x).includes('status-source'));
  x = clone(n); x.coverage.status = 'approximate'; assert.ok(codes(x).includes('status-source'), 'a native calculation of the exact line stays exact');
  x = clone(u); x.coverage.status = 'exact'; assert.ok(codes(x).includes('status-source'));
  x = clone(n); x.source.label = ' '; assert.ok(codes(x).includes('source-label'));
  x = clone(n); x.source.kind = 'gto'; assert.ok(codes(x).includes('source-kind'));
  x = clone(n); x.createdBy.workbench = '0.36'; assert.ok(codes(x).includes('created-by'));
});

test('actions: kinds, ids, frequencies (finite, 0..1, sum 1), EVs, whole chips, legality, the decision validation', () => {
  const n = load('workbench-result.json');
  const bad = (mut, c) => { const x = clone(n); mut(x); assert.ok(codes(x).includes(c), c + ' expected, got ' + JSON.stringify(codes(x))); };
  bad((x) => { x.actions[0].kind = 'bet'; }, 'action-kind');
  bad((x) => { x.actions[1].id = x.actions[0].id; }, 'duplicate-id');
  bad((x) => { x.actions[0].frequency = NaN; }, 'frequency');
  bad((x) => { x.actions[0].frequency = 1.5; }, 'frequency');
  bad((x) => { x.actions[0].frequency += 0.01; }, 'frequency-sum');
  bad((x) => { x.actions[1].evBB = Infinity; }, 'ev');
  bad((x) => { x.actions[1].evStdErr = -1; }, 'ev');
  bad((x) => { x.actions[2].toChips = 750.5; }, 'action-amount');
  bad((x) => { x.actions[2].legal = false; }, 'action-illegal');
  bad((x) => { delete x.actions[2].legal; }, 'action-legal');
  bad((x) => { x.actions = []; }, 'no-actions');
  bad((x) => { x.validation = { ok: false, problems: [{ code: 'x', message: 'y' }] }; }, 'validation-failed');
  bad((x) => { x.validation = { ok: true, problems: [{ code: 'x', message: 'y' }] }; }, 'validation-shape');
  bad((x) => { x.betSizes = [NaN]; }, 'bet-sizes');
});

test('native calculation: hashes, EV bits, seeds, build and a verified identity are required', () => {
  const n = load('workbench-result.json');
  const bad = (mut, c) => { const x = clone(n); mut(x); assert.ok(codes(x).includes(c), c + ' expected, got ' + JSON.stringify(codes(x))); };
  bad((x) => { x.reproducibility.stateSha256 = null; }, 'reproducibility');
  bad((x) => { x.reproducibility.specSha256 = 'abc'; }, 'reproducibility');
  bad((x) => { x.reproducibility.evBits = ['xyz']; }, 'ev-bits');
  bad((x) => { delete x.reproducibility.seeds; }, 'reproducibility');
  bad((x) => { x.solver.build = 'unknown'; }, 'solver-build');
  bad((x) => { x.solver.identityVerified = false; }, 'identity-not-verified');
  bad((x) => { x.timing.trainMs = -5; }, 'timing');
  bad((x) => { x.input.recordSha256 = 'nope'; }, 'input');
  const p = clone(load('precomputed-2.0-result.json')); p.source.detail.sha256 = null; assert.ok(codes(p).includes('chart-file'));
  assert.deepEqual(codes(null), ['invalid-result']); assert.deepEqual(codes('x'), ['invalid-result']);
});

test('make(): fixed key order, the claims forced false, labels filled, unvalidated results marked', () => {
  const r = R.make({ gtoClaim: true, accuracyVerified: true, source: { kind: 'none', label: 'x' }, actions: [{ kind: 'raise', toBB: 7.5 }, { kind: 'call', toBB: 2.5 }, { kind: 'fold' }] });
  assert.deepEqual(Object.keys(r), [...R.KEYS]);
  assert.equal(r.gtoClaim, false); assert.equal(r.accuracyVerified, false);
  assert.deepEqual(r.actions.map((a) => a.label), ['Raise to 7.5', 'Call 2.5', 'Fold']);
  assert.equal(r.validation.ok, false); assert.equal(r.coverage.status, 'error');
  assert.deepEqual(R.make(null).errors, []); assert.equal(R.make(null).format, R.FORMAT);
});

test('canonical({stable}): timings, resources, the program path, cache hits and the EV output bytes do not count', () => {
  const n = load('workbench-result.json'), x = clone(n);
  x.timing.trainMs = 1; x.resources.peakRssMiB = 1; x.solver.program = '/elsewhere/mwcli'; x.solver.programSha256 = 'f'.repeat(64); x.reproducibility.evOutputSha256 = '0'.repeat(64);
  x.source.detail.cacheHit = true; x.coverage.warnings.push({ code: 'cache-hit', message: 'from the cache' });
  assert.equal(R.canonical(x, { stable: true }), R.canonical(n, { stable: true }));
  assert.notEqual(R.canonical(x), R.canonical(n));
  const y = clone(n); y.actions[0].frequency = 0.5; assert.notEqual(R.canonical(y, { stable: true }), R.canonical(n, { stable: true }));
  // sorted keys: key order of the input does not matter
  const z = {}; for (const k of Object.keys(n).reverse()) z[k] = n[k];
  assert.equal(R.canonical(z), R.canonical(n));
});

test('summary(), decisionPointSummary(), actionLabel(), heroClassName(), statusOf()', () => {
  const n = load('workbench-result.json'), s = R.summary(n);
  assert.equal(s.status, 'exact'); assert.equal(s.sourceKind, 'native-calculation'); assert.equal(s.hero, 'BB 5d5h');
  assert.equal(s.mostFrequent.id, 'raise:750'); assert.equal(s.actions.length, 4);
  assert.ok(s.text[0].startsWith('Status: exact - EightMax 5.35 native calculation')); assert.equal(s.text[s.text.length - 1], 'No GTO claim; accuracy not verified.');
  assert.ok(s.text.some((l) => /^WARNING influence-substantial/.test(l)));
  const u = R.summary(load('chart-refusal-2.5-result.json')); assert.equal(u.mostFrequent, null); assert.deepEqual(u.errors, ['no-exact-precomputed-strategy']);
  assert.deepEqual(R.summary(null).actions, []);
  const rec = RH.parseJsonl(fs.readFileSync(path.join(ROOT, 'examples', 'solver-analysis', 'hands', 'first-integration-bb-vs-co-open-2.5.jsonl'), 'utf8')).records[0];
  const dp = HR.decisionPoint(rec, 7), d = R.decisionPointSummary(dp, { tags: HR.classify(dp) });
  assert.deepEqual(d, n.input.decisionPoint, 'the saved decision point is the reconstructed one');
  assert.equal(d.potBB, 4.8); assert.equal(d.currentBetBB, 2.5); assert.equal(d.legal.toCallBB, 1.5); assert.equal(d.legal.minRaiseToBB, 4); assert.equal(d.legal.maxRaiseToBB, 24.9);
  assert.equal(d.effectiveStackBB, 24.9); assert.deepEqual(d.recordedAction, { type: 'call', toBB: 2.5 }); assert.equal(d.line.length, 7);
  assert.equal(R.decisionPointSummary(HR.decisionPoint(rec, 99)).ok, false); assert.equal(R.decisionPointSummary(null), null);
  assert.equal(R.actionLabel({ kind: 'check' }), 'Check'); assert.equal(R.actionLabel({ kind: 'all-in', toBB: 24.9 }), 'All-in 24.9'); assert.equal(R.actionLabel(null), '');
  assert.equal(R.heroClassName(['5d', '5h']), '55'); assert.equal(R.heroClassName(['Kh', 'Ah']), 'AKs'); assert.equal(R.heroClassName(['2c', 'Ah']), 'A2o'); assert.equal(R.heroClassName(['x']), null);
  assert.equal(R.statusOf('native-calculation'), 'exact'); assert.equal(R.statusOf('approximation'), 'approximate'); assert.equal(R.statusOf('none', true), 'unsupported'); assert.equal(R.statusOf('none'), 'error');
});
