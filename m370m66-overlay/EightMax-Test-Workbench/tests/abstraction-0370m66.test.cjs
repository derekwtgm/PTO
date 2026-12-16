'use strict';
// EightMax Test Workbench 0.37.0 Milestone 6.6 (package H, design section 4 item 4): the LABELLED abstraction of a heads-up DCFR tree
// that does not fit memory (analysis/abstraction-0370m66.cjs; settings abstractUpstreamWhenOverMemory / abstractLaterStreetsWhenOverMemory
// of analysis/linked-analyzer.cjs; result class approximate-abstracted in src/solver-analysis-result.js).
//  - defaults OFF in the product, ON only in the labelled benchmark settings;
//  - the ladders (U1..U6 for an intermediate stage, F1..F4 for the later streets of the final stage) and the mappings;
//  - a STUB engine (tests/fixtures/m65/fake-engines/fake-hu-abs.sh -> tests/fixtures/m66/fake-engines/fake-hu-abs.cjs) whose turn tree
//    estimate the test controls: OFF -> hu-memory-refused (unchanged 6.5 behaviour); ON -> the first fitting level is used, its cfg is
//    sent to the engine, every mapping is listed, the warning abstracted-tree is given; ON with nothing fitting -> hu-memory-refused with
//    every attempt listed;
//  - the result rules: an abstracted result must be approximate-abstracted (never approximate) and must list its mappings.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');

const ROOT = path.resolve(__dirname, '..');
const AB = require('../analysis/abstraction-0370m66.cjs'), L = require('../analysis/linked-analyzer.cjs'), EM = require('../analysis/engine-manager.cjs');
const R = require('../src/solver-analysis-result.js'), T6 = require('../src/solver-translate-536.js'), HR = require('../src/hand-replay.js'), REC = require('../tools/record-hands-0370m64.cjs');

const SCEN = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/m64/translate/scenarios.json'), 'utf8')).scenarios;
const FAKES = path.join(ROOT, 'tests/fixtures/m65/fake-engines');
const NO_SH = process.platform === 'win32' ? 'the fake engines are /bin/sh scripts (Linux CI)' : false;
const shaFile = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const record = (name) => { const s = SCEN.find((x) => x.name === name); return REC.runScenario(Object.assign({ label: s.name }, s.script)).record; };
const CHAIN_OPTS = { budgets: { preflop: 200000, flop: 50000, turn: 20000, river: 20000 }, hu: { maxIter: 200, targetPct: 0.5, memMiB: 64 }, limits: { threads: 2, memMiB: 2048, evSamples: 2000 } };

test('M6.6 H abstraction: settings default OFF; the benchmark settings turn the upstream one ON with a label', () => {
  assert.deepEqual({ ...AB.SETTINGS_DEFAULTS }, { abstractUpstreamWhenOverMemory: false, abstractLaterStreetsWhenOverMemory: false });
  const d = L.normaliseLinked({}); assert.equal(d.ok, true);
  assert.equal(d.linked.abstractUpstreamWhenOverMemory, false); assert.equal(d.linked.abstractLaterStreetsWhenOverMemory, false);
  assert.equal(L.DEFAULTS.abstractUpstreamWhenOverMemory, false);
  assert.equal(AB.BENCHMARK_SETTINGS.abstractUpstreamWhenOverMemory, true); assert.match(AB.BENCHMARK_SETTINGS.label, /benchmark/);
  assert.equal(AB.BENCHMARK_SETTINGS.abstractLaterStreetsWhenOverMemory, false);
  assert.equal(L.normaliseLinked({ abstractUpstreamWhenOverMemory: 'yes' }).ok, false);
  assert.equal(L.normaliseLinked({ abstractLaterStreetsWhenOverMemory: 1 }).ok, false);
  assert.equal(L.normaliseLinked({ abstractUpstreamWhenOverMemory: true }).linked.abstractUpstreamWhenOverMemory, true);
  assert.equal(AB.RESULT_CLASS, 'approximate-abstracted'); assert.equal(R.ABSTRACTED, AB.RESULT_CLASS); assert.ok(R.RESULT_CLASSES.includes(AB.RESULT_CLASS));
});

test('M6.6 H abstraction: ladders (cumulative, never the exact tree, duplicates dropped)', () => {
  const B = T6.HU_DEFAULT_SIZES, mb = T6.HU_DEFAULTS.maxBets;
  assert.equal(AB.oneSize('33,66,a'), '66,a'); assert.equal(AB.oneSize('a'), 'a'); assert.equal(AB.oneSize(''), ''); assert.equal(AB.oneSize('75'), '75');
  const up = AB.ladder('upstream', 'flop', B, mb);
  assert.deepEqual(up.map((x) => x.id), ['U1', 'U2', 'U3', 'U4', 'U5', 'U6']);
  assert.equal(up[0].huSizes.turn.raise, 'a'); assert.equal(up[0].huSizes.river.raise, 'a'); assert.equal(up[0].huSizes.flop.bet, B.flop.bet); assert.equal(up[0].maxBets, mb);
  assert.equal(up[1].maxBets, Math.min(mb, 2));
  assert.equal(up[2].huSizes.flop.bet, AB.oneSize(B.flop.bet)); assert.equal(up[2].huSizes.flop.raise, 'a');
  assert.equal(up[3].huSizes.turn.bet, 'a'); assert.equal(up[4].huSizes.river.bet, ''); assert.equal(up[5].maxBets, 1);
  // each level is at least as coarse as the one before: size tokens never rise
  const n = (lv) => Object.values(lv.huSizes).reduce((a, s) => a + [s.bet, s.raise].join(',').split(',').filter(Boolean).length, 0) * lv.maxBets;
  for (let i = 1; i < up.length; i++) assert.ok(n(up[i]) <= n(up[i - 1]), up[i].id);
  const ut = AB.ladder('upstream', 'turn', B, mb); assert.equal(ut[0].huSizes.flop.bet, B.flop.bet, 'streets before the stage are untouched');
  const ur = AB.ladder('upstream', 'river', B, mb); assert.ok(ur.every((x) => x.huSizes.flop.bet === B.flop.bet && x.huSizes.turn.bet === B.turn.bet));
  // the default turn and river menus already hold one size + all-in, so F2 (one size on later streets) equals F1 and is dropped
  const f = AB.ladder('later-streets', 'flop', B, mb);
  assert.deepEqual(f.map((x) => x.id), ['F1', 'F3', 'F4']);
  for (const lv of f) { assert.equal(lv.huSizes.flop.bet, B.flop.bet); assert.equal(lv.huSizes.flop.raise, B.flop.raise); assert.equal(lv.maxBets, mb, 'the decision street keeps its exact menu and cap'); }
  const wide = { flop: B.flop, turn: { bet: '33,66,100,a', raise: '3x,a' }, river: { bet: '50,75,a', raise: '3x,a' } };
  const fw = AB.ladder('later-streets', 'flop', wide, mb);
  assert.deepEqual(fw.map((x) => x.id), ['F1', 'F2', 'F3', 'F4']);
  assert.equal(fw[1].huSizes.turn.bet, '100,a'); assert.equal(fw[1].huSizes.river.bet, '75,a');
  const ft = AB.ladder('later-streets', 'turn', B, mb);
  assert.deepEqual(ft.map((x) => x.id), ['F1', 'F3', 'F4']);
  for (const lv of ft) { assert.equal(lv.huSizes.turn.bet, B.turn.bet); assert.equal(lv.huSizes.turn.raise, B.turn.raise); }
  assert.deepEqual(AB.ladder('later-streets', 'river', B, mb), [], 'a river decision has no later street');
  assert.deepEqual(AB.ladder('upstream', 'preflop', B, mb), []);
});

test('M6.6 H abstraction: mappings list every size list, the raise cap and every recorded action', () => {
  const rec = record('multiway-flop-raise'), dp = HR.decisionPoint(rec, 15);
  const live = T6.rootOf(dp, 'turn').live, ranges = Object.fromEntries(live.map((x) => [x.seat, { weights: new Array(1326).fill(1), source: { kind: 'uniform' } }]));
  const ex = T6.translate536(dp, { rootStreet: 'turn', ranges });
  assert.equal(ex.ok, true, JSON.stringify(ex));
  const lv = AB.ladder('upstream', 'turn', T6.HU_DEFAULT_SIZES, T6.HU_DEFAULTS.maxBets)[1];
  const ab = T6.translate536(dp, { rootStreet: 'turn', ranges, huSizes: lv.huSizes, maxBets: lv.maxBets });
  assert.equal(ab.ok, true);
  const m = AB.mappings(ex, ab);
  assert.equal(m.sizeLists.length, 2 * 2 * 2, 'turn + river, bet + raise, OOP + IP');
  const rr = m.sizeLists.filter((l) => l.street === 'river' && l.which === 'raise');
  for (const l of rr) { assert.equal(l.changed, true); assert.equal(l.abstracted, 'a'); assert.ok(l.removed.length >= 1 && l.removed.every((x) => x.mappedTo === null && /removed/.test(x.note))); }
  assert.deepEqual(m.maxBets, { exact: ex.maxBets, abstracted: ab.maxBets });
  assert.equal(m.recordedActions.length, (ex.steps || []).length);
  assert.equal(m.allRecordedActionsExact, true);
  const r = AB.record('upstream', lv, ex, ab, [{ level: 'exact', estimateMiB: 78, fits: false }], 64);
  assert.equal(r.applied, true); assert.equal(r.resultClass, 'approximate-abstracted'); assert.match(r.label, /^ABSTRACTED upstream turn tree/);
  // a changed recorded amount is detected
  const ab2 = JSON.parse(JSON.stringify(ab)); if (ab2.steps && ab2.steps.length) { ab2.steps[0].engineTo = Number(ab2.steps[0].engineTo) + 1; assert.equal(AB.mappings(ex, ab2).allRecordedActionsExact, false); }
  assert.equal(AB.summary([], {}), null);
});

// ------------------------------------------------------------------------------------------------ analyzer with the stub engine
function world(childEnv) {
  const program = path.join(FAKES, 'fake-hu-abs.sh');
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'm66-abs-')), data = path.join(base, 'data'), work = path.join(base, 'work'), log = path.join(base, 'calls.jsonl');
  fs.mkdirSync(data); fs.mkdirSync(work);
  const m = EM.createManager({ root: ROOT, dataDir: data, workBase: work, env: { EIGHTMAX_M65_MWCLI: program, EIGHTMAX_M65_MWCLI_SHA256: shaFile(program) }, buildIdTimeoutMs: 8000, capabilitiesTimeoutMs: 8000,
    childEnv: Object.assign({ FAKE_ABS_NODE: process.execPath, FAKE_ABS_LOG: log, FAKE_ABS_UNIT: '1' }, childEnv || {}) });
  return { run: (o) => L.analyzeLinked(record('multiway-flop-raise'), 15, Object.assign({}, CHAIN_OPTS, o || {}), { engineManager: m, root: ROOT, workBase: work }),
    calls: () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []),
    reset: () => { if (fs.existsSync(log)) fs.unlinkSync(log); }, done: () => fs.rmSync(base, { recursive: true, force: true }) };
}

test('M6.6 H abstraction: OFF (the product default) - a turn stage over memory is refused, nothing abstracted', { skip: NO_SH }, async () => {
  const w = world();
  try {
    const r = await w.run();
    assert.equal(r.resultClass, 'error'); assert.equal(r.errors[0].code, 'hu-memory-refused', JSON.stringify(r.errors));
    assert.ok(R.validate(r).ok, JSON.stringify(R.validate(r).problems));
    assert.equal(AB.isAbstracted(r), false); assert.ok(!r.linked || !r.linked.abstraction);
    const est = w.calls().filter((c) => c.verb === '--hu-estimate');
    assert.equal(est.length, 1, 'one estimate of the exact turn tree'); assert.equal(est[0].memMB, 78);
  } finally { w.done(); }
});

test('M6.6 H abstraction: ON - the first fitting level (U2) is sent to the engine; every mapping and attempt is listed', { skip: NO_SH }, async () => {
  const w = world();
  try {
    const r = await w.run({ abstractUpstreamWhenOverMemory: true });
    // the stub does not solve abstracted trees (it has no recording for them): the solve refusal must carry the abstraction
    assert.equal(r.resultClass, 'error'); assert.equal(r.errors[0].code, 'solver-refused', JSON.stringify(r.errors));
    assert.ok(R.validate(r).ok, JSON.stringify(R.validate(r).problems));
    const calls = w.calls(), est = calls.filter((c) => c.verb === '--hu-estimate'), sol = calls.filter((c) => c.verb === '--hu-solve');
    assert.deepEqual(est.map((c) => c.memMB), [78, 72, 48], 'exact, U1, U2');
    assert.equal(sol.length, 1); assert.equal(sol[0].memMB, 48); assert.equal(sol[0].maxBets, 2);
    assert.deepEqual(sol[0].sizes.raise[2], ['a', 'a'], 'river raises all-in only in the tree sent');
    const A = r.linked.abstraction;
    assert.equal(A.applied, true); assert.equal(A.resultClass, 'approximate-abstracted'); assert.equal(A.settings.abstractUpstreamWhenOverMemory, true);
    assert.equal(A.stages.length, 1); assert.equal(A.stages[0].street, 'turn'); assert.equal(A.stages[0].level, 'U2'); assert.match(A.stages[0].label, /^ABSTRACTED/);
    const st = r.linked.stages.find((s) => s.index === A.stages[0].index);
    assert.ok(st && st.abstraction, 'the stage record lists the abstraction');
    assert.deepEqual(st.abstraction.attempts.map((a) => [a.level, a.estimateMiB, a.fits]), [['exact', 78, false], ['U1', 72, false], ['U2', 48, true]]);
    assert.equal(st.abstraction.memoryLimitMiB, 64); assert.equal(st.abstraction.exactEstimateMiB, 78);
    assert.ok(st.abstraction.mappings.sizeLists.some((l) => l.changed)); assert.deepEqual(st.abstraction.mappings.maxBets, { exact: 3, abstracted: 2 });
    assert.equal(st.abstraction.mappings.allRecordedActionsExact, true);
    assert.ok(r.source.detail && r.source.detail.abstraction && r.source.detail.abstraction.level === 'U2', 'the refusal names the abstraction');
    assert.ok(r.coverage.warnings.some((x) => x.code === 'abstracted-tree' && /U2/.test(x.message)));
  } finally { w.done(); }
});

test('M6.6 H abstraction: ON - SUCCESS path (the fake answers the abstracted tree with the recorded exact-tree solve): approximate-abstracted, labelled, propagated', { skip: NO_SH }, async () => {
  // FAKE_ABS_SOLVE_AS: the stub answers the abstracted turn cfg with the RECORDED solve of the exact turn cfg (75b77f4ae3453b83) - not a
  // solve of the abstracted tree; it drives the analyzer's success path (label, class, range propagation, hero node) as a regression guard
  const w = world({ FAKE_ABS_SOLVE_AS: '75b77f4ae3453b83' });
  try {
    const r = await w.run({ abstractUpstreamWhenOverMemory: true });
    assert.equal(r.resultClass, 'approximate-abstracted', JSON.stringify(r.errors));
    assert.ok(R.validate(r).ok, JSON.stringify(R.validate(r).problems));
    assert.equal(AB.isAbstracted(r), true); assert.equal(R.isAbstracted(r), true); assert.equal(R.classOf(r), 'approximate-abstracted');
    assert.ok(w.calls().some((c) => c.verb === 'fake-solve-as'), 'the abstracted tree was answered by the fake');
    const A = r.linked.abstraction; assert.equal(A.applied, true); assert.equal(A.stages.length, 1); assert.equal(A.stages[0].level, 'U2');
    const st = r.linked.stages.find((s) => s.index === A.stages[0].index);
    assert.equal(st.abstraction.mappings.allRecordedActionsExact, true);
    assert.match(String(r.source.label), /ABSTRACTED upstream turn tree/); assert.match(String(r.source.label), /approximate-abstracted/);
    assert.ok(r.coverage.warnings.some((x) => x.code === 'abstracted-tree' && /U2/.test(x.message)));
    // the abstracted stage still propagates ranges to the next stage, which is solved on its exact tree
    const later = r.linked.stages.filter((s) => s.index > st.index);
    assert.ok(later.length >= 1, 'a later stage follows the abstracted one');
    for (const s of later) assert.ok(!s.abstraction, 'stage ' + s.index + ' is exact');
    // the hand CLI gives the class its own exit code 4 (review finding 6), never the error code 1
    const CLI = require('../tools/analyze-hand-0370m65.cjs');
    assert.equal(CLI.exitOf(r), 4); assert.equal(CLI.exitOf({ resultClass: 'approximate' }), 0); assert.equal(CLI.exitOf({ resultClass: 'error' }), 1);
  } finally { w.done(); }
});

test('M6.6 H abstraction: ON, a level fits the Workbench limit but the engine guard refuses it - the message names the level sent (never "no level fits")', { skip: NO_SH }, async () => {
  const w = world({ FAKE_ABS_GUARD: '40' });   // U2 (48 MiB) fits hu.memMiB 64, the fake guard (40 MiB) refuses it
  try {
    const r = await w.run({ abstractUpstreamWhenOverMemory: true });
    assert.equal(r.resultClass, 'error'); assert.equal(r.errors[0].code, 'hu-memory-refused', JSON.stringify(r.errors));
    assert.doesNotMatch(r.errors[0].message, /no abstraction level fits/);
    assert.match(r.errors[0].message, /level U2/); assert.match(r.errors[0].message, /EIGHTMAX_MEMORY_MIB/);
    assert.equal(r.source.detail.abstraction.applied, true); assert.equal(r.source.detail.abstraction.level, 'U2');
    assert.ok(R.validate(r).ok, JSON.stringify(R.validate(r).problems));
  } finally { w.done(); }
});

test('M6.6 H abstraction: ON but no level fits - hu-memory-refused listing every attempt (no silent substitution)', { skip: NO_SH }, async () => {
  const w = world({ FAKE_ABS_UNIT: '100' });
  try {
    const r = await w.run({ abstractUpstreamWhenOverMemory: true });
    assert.equal(r.resultClass, 'error'); assert.equal(r.errors[0].code, 'hu-memory-refused', JSON.stringify(r.errors));
    assert.match(r.errors[0].message, /no abstraction level fits/); assert.match(r.errors[0].message, /U6/);
    const ab = r.source.detail.abstraction; assert.equal(ab.applied, false); assert.ok(ab.attempts.length >= 5);
    assert.equal(AB.isAbstracted(r), false);
    const sol = w.calls().filter((c) => c.verb === '--hu-solve'); assert.equal(sol.length, 1); assert.equal(sol[0].memMB, ab.attempts[0].estimateMiB, 'the EXACT tree was sent');
    assert.ok(R.validate(r).ok);
  } finally { w.done(); }
});

test('M6.6 H abstraction: result rules - an abstracted native result is approximate-abstracted and lists its mappings', () => {
  // a native approximate river result of the 6.5 fixtures, then marked abstracted by hand (the class rules only)
  const base = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/m66/abstraction-result-base.json'), 'utf8'));
  assert.equal(R.validate(base).ok, true, JSON.stringify(R.validate(base).problems)); assert.equal(base.resultClass, 'approximate');
  const st = base.linked.stages[0];
  const ex = { rootStreet: 'river', cfg: { sizes: { bet: [['x', 'x'], ['x', 'x'], ['75,a', '75,a']], raise: [['x', 'x'], ['x', 'x'], ['3x,a', '3x,a']] } }, maxBets: 3, steps: [] };
  const abT = { rootStreet: 'river', cfg: { sizes: { bet: [['x', 'x'], ['x', 'x'], ['75,a', '75,a']], raise: [['x', 'x'], ['x', 'x'], ['a', 'a']] } }, maxBets: 3, steps: [] };
  const mark = (r) => { const s = r.linked.stages.find((x) => x.index === st.index); s.abstraction = AB.record('later-streets', { id: 'X1', text: 'test' }, ex, abT, [], 64); r.linked.abstraction = AB.summary(r.linked.stages, { abstractLaterStreetsWhenOverMemory: true }); return r; };
  const a1 = mark(JSON.parse(JSON.stringify(base)));
  assert.equal(R.validate(a1).ok, false, 'class approximate with an abstracted tree is refused');
  assert.equal(R.classOf(a1), 'approximate-abstracted');
  a1.resultClass = 'approximate-abstracted';
  assert.equal(R.validate(a1).ok, true, JSON.stringify(R.validate(a1).problems)); assert.equal(R.isAbstracted(a1), true);
  const a2 = JSON.parse(JSON.stringify(a1)); delete a2.linked.stages.find((x) => x.index === st.index).abstraction.mappings;
  assert.equal(R.validate(a2).ok, false, 'the mappings are required');
  // the report and the panel rows (src/solver-analysis-report-0370m65.js): the mapping is shown, never silent; the time limit too
  const REP = require('../src/solver-analysis-report-0370m65.js');
  const ab = REP.abstractionRows(a1); assert.equal(ab.abstracted, true); assert.match(ab.text, /^ABSTRACTED/); assert.match(ab.text, /SEPARATELY/);
  assert.deepEqual(ab.rows.map((x) => x[4]), ['river / OOP / raise', 'river / IP / raise']); assert.equal(ab.rows[0][7], '3x');
  assert.equal(REP.abstractionRows(base).abstracted, false);
  const tl = REP.timeLimitRows(base); assert.equal(tl.available, true); assert.equal(tl.rows.length, 1); assert.equal(tl.rows[0][2], 'resource');
  assert.ok(REP.limitations(a1, {}).assumptions.length >= 0);
  const html = REP.reportHtml(REP.buildReport({ result: a1, stages: REP.stageRows(a1) }));
  assert.match(html, /<h3>Tree abstraction<\/h3><p class="banner">ABSTRACTED/); assert.match(html, /Heads-up DCFR time limit/); assert.match(html, /approximate-abstracted/);
  const a3 = JSON.parse(JSON.stringify(base)); a3.resultClass = 'approximate-abstracted';
  assert.equal(R.validate(a3).ok, false, 'approximate-abstracted without an abstraction is refused');
});

// ------------------------------------------------------------------------------------------------ real 5.37 (optional, review finding 3)
const M37 = process.env.EIGHTMAX_M66_MWCLI_537 ? path.resolve(process.env.EIGHTMAX_M66_MWCLI_537) : null;
const NO_537 = !M37 || !fs.existsSync(M37) || process.platform !== 'linux' ? 'EIGHTMAX_M66_MWCLI_537 (a Linux 5.37 mwcli) not set' : false;
test('M6.6 H abstraction REAL 5.37: river-bet decision 13, hu.memMiB 200, abstractUpstreamWhenOverMemory on -> approximate-abstracted (about 30-45 s, 2 threads)', { skip: NO_537 }, async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'm66-abs37-')), data = path.join(base, 'data'), work = path.join(base, 'work');
  fs.mkdirSync(data); fs.mkdirSync(work);
  try {
    const m = EM.createManager({ root: ROOT, dataDir: data, workBase: work, env: { EIGHTMAX_M65_MWCLI: M37, EIGHTMAX_M65_MWCLI_SHA256: shaFile(M37) }, buildIdTimeoutMs: 8000, capabilitiesTimeoutMs: 8000 });
    const r = await L.analyzeLinked(record('river-bet'), 13, { abstractUpstreamWhenOverMemory: true, hu: { memMiB: 200 }, limits: { threads: 2, memMiB: 2048 } }, { engineManager: m, root: ROOT, workBase: work });
    assert.equal(r.resultClass, 'approximate-abstracted', JSON.stringify(r.errors));
    assert.ok(R.validate(r).ok, JSON.stringify(R.validate(r).problems));
    const ab = r.linked.stages.filter((s) => s.abstraction && s.abstraction.applied);
    assert.equal(ab.length, 1); assert.equal(ab[0].street, 'flop'); assert.equal(ab[0].abstraction.mappings.allRecordedActionsExact, true);
    const used = ab[0].abstraction.attempts[ab[0].abstraction.attempts.length - 1];
    assert.equal(used.fits, true); assert.ok(used.estimateMiB <= 200); assert.ok(ab[0].abstraction.attempts.slice(0, -1).every((a) => a.fits === false || a.fits === undefined));
    for (const s of r.linked.stages.filter((x) => x.index > ab[0].index)) assert.ok(!s.abstraction, 'stage ' + s.index + ' is solved on its exact tree');
    assert.match(String(r.source.label), /ABSTRACTED upstream flop tree/);
    assert.ok(r.coverage.warnings.some((x) => x.code === 'abstracted-tree'));
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
});
