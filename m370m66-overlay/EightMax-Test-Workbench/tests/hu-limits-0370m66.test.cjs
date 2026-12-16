'use strict';
// EightMax Test Workbench 0.37.0 Milestone 6.6 (package H, design section 4 item 6): the resource-aware heads-up DCFR time limit.
//  - analysis/hu-time-limit-0370m66.cjs: options, the prediction (floats x ns per float per iteration / speed-up, checks, fixed part),
//    limit = clamp(safety x predicted, floor, ceiling), the fixed mode, no estimate -> the floor (labelled);
//  - the committed model analysis/hu-time-model-0370m66.json is exactly the fit of the committed evidence, and IN-SAMPLE it never
//    predicts LESS than one of the fitted runs (every residual ratio >= 1; true by construction of the max rules, NOT a bound for other
//    runs or larger trees: a re-measurement of a fitted cfg can be slower than its fitted run, and trees above the measured sizes are extrapolated);
//  - the bridge accepts a --hu-solve limit up to 4 h (other verbs keep the 6.4 maximum of 7,200,000 ms);
//  - the analyzer with a STUB engine (tests/fixtures/m65/fake-engines/fake-hu-time.sh): the limit is recorded in the stage, passed to the
//    bridge, the floor / the ceiling / the fixed mode, and the analysis deadline rule (cap = default, exempt = labelled opt-in).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');

const ROOT = path.resolve(__dirname, '..');
const HT = require('../analysis/hu-time-limit-0370m66.cjs'), L = require('../analysis/linked-analyzer.cjs'), EM = require('../analysis/engine-manager.cjs'), MB = require('../analysis/mwcli-bridge.cjs');
const R = require('../src/solver-analysis-result.js'), REC = require('../tools/record-hands-0370m64.cjs'), TM = require('../tools/hu-time-model-0370m66.cjs');

const SCEN = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/m64/translate/scenarios.json'), 'utf8')).scenarios;
const FAKES = path.join(ROOT, 'tests/fixtures/m65/fake-engines'), HUFIX = path.join(ROOT, 'tests/fixtures/m65/hu-fake');
const EVID = path.join(ROOT, 'evidence/0.37.0-m66/hu-time-model');
const NO_SH = process.platform === 'win32' ? 'the fake engines are /bin/sh scripts (Linux CI)' : false;
const shaFile = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const record = (name) => { const s = SCEN.find((x) => x.name === name); return REC.runScenario(Object.assign({ label: s.name }, s.script)).record; };

// a small model with round numbers (the pure tests do not depend on the measured one)
const M = { format: 'eightmax-hu-time-model', version: 1, id: 'test', storage: { float32: { nsPerFloatIteration: 10 }, compressed16: { nsPerFloatIteration: 20 } },
  checkCostIterations: 1, fixedSeconds: 5, speedup: [{ threads: 2, speedup: 1.6 }, { threads: 2, speedup: 1.5 }, { threads: 4, speedup: 2.5 }] };

test('M6.6 H time limit: defaults, option checks', () => {
  assert.deepEqual({ ...HT.DEFAULTS }, { mode: 'resource', safety: 1.5, floorSeconds: 3600, ceilingSeconds: 14400, fixedSeconds: 3600, analysisDeadline: 'cap' });
  assert.equal(HT.normalise(undefined).ok, true);
  assert.deepEqual(HT.normalise({}).value, { ...HT.DEFAULTS });
  for (const bad of [{ mode: 'auto' }, { safety: 0.5 }, { safety: 11 }, { floorSeconds: 10 }, { ceilingSeconds: 20000 }, { floorSeconds: 7200, ceilingSeconds: 3600 }, { fixedSeconds: 'x' }, { analysisDeadline: 'none' }, { other: 1 }]) {
    assert.equal(HT.normalise(bad).ok, false, JSON.stringify(bad));
  }
  const n = L.normaliseLinked({}); assert.equal(n.ok, true);
  assert.deepEqual(n.linked.huTimeLimit, { ...HT.DEFAULTS });
  assert.equal(L.normaliseLinked({ huTimeLimit: { safety: 0 } }).ok, false);
  assert.equal(L.normaliseLinked({ huTimeLimit: { mode: 'fixed', fixedSeconds: 600 } }).linked.huTimeLimit.fixedSeconds, 600);
});

test('M6.6 H time limit: prediction terms and speed-up choice (conservative)', () => {
  const p = HT.predict({ stats: { floats: 1e8, compressed: false }, threads: 1, maxIter: 100, checkEvery: 10 }, M);
  assert.equal(p.ok, true);
  // 1e8 floats x 10 ns = 1 s per iteration; 100 iterations + 10 checks x 1 iteration + 5 s fixed = 115 s
  assert.equal(p.secondsPerIteration, 1); assert.equal(p.terms.checks, 10); assert.equal(p.seconds, 115);
  const c = HT.predict({ stats: { floats: 1e8, compressed: true }, threads: 1, maxIter: 100, checkEvery: 10 }, M);
  assert.equal(c.secondsPerIteration, 2); assert.equal(c.seconds, 225);
  // two threads: the LOWER of the two measured 2-thread speed-ups (1.5)
  assert.equal(HT.speedupFor(M, 2).speedup, 1.5);
  // 3 threads are not measured: the largest measured count below (2) is used; 8 threads -> the 4-thread value
  assert.equal(HT.speedupFor(M, 3).speedup, 1.5); assert.match(HT.speedupFor(M, 3).note, /not measured/);
  assert.equal(HT.speedupFor(M, 8).speedup, 2.5);
  assert.equal(HT.speedupFor({ storage: M.storage, speedup: [] }, 4).speedup, 1);
  // no checkEvery: every 10 iterations is assumed and labelled
  const d = HT.predict({ stats: { floats: 1e8, compressed: false }, threads: 1, maxIter: 95 }, M);
  assert.equal(d.terms.checkEveryAssumed, true); assert.equal(d.terms.checks, 10);
  assert.equal(HT.predict({ stats: null }, M).ok, false);
  assert.equal(HT.predict({ stats: { floats: 1, compressed: true } }, { storage: { float32: { nsPerFloatIteration: 1 } } }).ok, false, 'no compressed measurement');
});

test('M6.6 H time limit: limit = clamp(1.5 x predicted, 3,600 s, 14,400 s); fixed mode; no estimate -> floor', () => {
  const x = (floats, maxIter) => ({ stats: { floats, compressed: false }, threads: 1, maxIter, checkEvery: 10 });
  const small = HT.limitFor(x(1e6, 100), {}, M);
  assert.equal(small.clamped, 'floor'); assert.equal(small.seconds, 3600); assert.equal(small.timeoutMs, 3600000); assert.match(small.basis, /raised to the floor/);
  assert.equal(small.model.id, 'test');
  // 1e9 floats: 10 s/it; 300 iterations + 30 checks -> 3305 s predicted; x 1.5 = 4957.5 s
  const mid = HT.limitFor(x(1e9, 300), {}, M);
  assert.equal(mid.clamped, null); assert.equal(mid.predicted.seconds, 3305); assert.equal(mid.raw, 4957.5); assert.equal(mid.seconds, 4957.5); assert.equal(mid.timeoutMs, 4957500);
  const big = HT.limitFor(x(1e10, 1000), {}, M);
  assert.equal(big.clamped, 'ceiling'); assert.equal(big.seconds, 14400); assert.equal(big.timeoutMs, 14400000); assert.match(big.basis, /ceiling/);
  // configurable: safety, floor, ceiling
  const cfg = HT.limitFor(x(1e9, 300), { safety: 2, floorSeconds: 600, ceilingSeconds: 6000 }, M);
  assert.equal(cfg.raw, 6610); assert.equal(cfg.seconds, 6000); assert.equal(cfg.clamped, 'ceiling');
  const fx = HT.limitFor(x(1e10, 1000), { mode: 'fixed', fixedSeconds: 3600 }, M);
  assert.equal(fx.mode, 'fixed'); assert.equal(fx.timeoutMs, 3600000); assert.equal(fx.predicted, null); assert.match(fx.basis, /fixed limit/);
  const none = HT.limitFor({ stats: null, threads: 2, maxIter: 1000 }, {}, M);
  assert.equal(none.seconds, 3600); assert.equal(none.clamped, 'floor'); assert.match(none.basis, /no prediction/);
  // a model given in the settings wins over the file
  assert.equal(HT.limitFor(x(1e9, 300), { model: Object.assign({}, M, { id: 'given' }) }).model.id, 'given');
});

test('M6.6 H time model: the committed model is the fit of the committed evidence; in-sample it never predicts less than a measured run (the fitted runs only)', () => {
  const L0 = HT.loadModel(); assert.equal(L0.ok, true, JSON.stringify(L0.problems));
  const m = L0.model;
  assert.equal(m.format, 'eightmax-hu-time-model'); assert.equal(m.gtoClaim, false); assert.equal(m.accuracyVerified, false);
  assert.deepEqual(HT.checkModel(m), []);
  const ins = ['measure-local.json', 'runs-ci-sweep-a2.json'].map((f) => path.join(EVID, f));
  for (const f of ins) assert.ok(fs.existsSync(f), f);
  const again = TM.fit({ inputs: ins, id: m.id });
  const strip = (o) => JSON.parse(JSON.stringify(o, (k, v) => (k === 'evidence' || k === 'measuredOn' ? undefined : v)));
  assert.deepEqual(strip(again), strip(m), 'analysis/hu-time-model-0370m66.json = fit of the evidence files');
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(EVID, 'model.json'), 'utf8')), m, 'the evidence copy is the committed model');
  const runs = ins.flatMap((f) => JSON.parse(fs.readFileSync(f, 'utf8')).runs);
  const res = HT.residuals(runs, m);
  assert.ok(res.length >= 10, 'measured runs: ' + res.length);
  for (const r of res) assert.ok(r.ratio >= 1 - 1e-9, 'prediction below a measured run: ' + JSON.stringify(r));
  // no local absolute paths in the evidence
  for (const f of fs.readdirSync(EVID, { recursive: true }).map((x) => path.join(EVID, String(x))).filter((x) => fs.statSync(x).isFile())) {
    assert.doesNotMatch(fs.readFileSync(f, 'utf8'), /\/home\/|\/tmp\/|\/root\/|[A-Z]:\\\\/, f);
  }
});

test('M6.6 H bridge: --hu-solve accepts a limit up to 4 h; other verbs keep 7,200,000 ms', async () => {
  assert.equal(MB.HU_DEFAULTS.solveTimeoutMaxMs, 14400000); assert.equal(MB.LIMITS.timeoutMs.max, 7200000);
  const wb = fs.mkdtempSync(path.join(os.tmpdir(), 'm66-hl-')), b = MB.create({ program: path.join(os.tmpdir(), 'no-such-mwcli-' + process.pid), workBase: wb });
  const cfg = JSON.parse(fs.readFileSync(path.join(HUFIX, 'cfg.json'), 'utf8'));
  try {
    const over = await b.huSolve(cfg, { threads: 2, timeoutMs: 14400001 });
    assert.equal(over.code, MB.CODES.limits); assert.match(over.message, /14400000/);
    const ok = await b.huSolve(cfg, { threads: 2, timeoutMs: 14400000 });
    assert.notEqual(ok.code, MB.CODES.limits, 'accepted: it reaches the (missing) program');
    assert.equal((await b.huSolve(cfg, { threads: 2, timeoutMs: 1.5 })).code, MB.CODES.limits);
    assert.equal((await b.huEstimate(cfg, { timeoutMs: 7200001 })).code, MB.CODES.limits);
  } finally { fs.rmSync(wb, { recursive: true, force: true }); }
});

// ------------------------------------------------------------------------------------------------ analyzer with the stub engine
function world(childEnv) {
  const program = path.join(FAKES, 'fake-hu-time.sh');
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'm66-hl-')), data = path.join(base, 'data'), work = path.join(base, 'work');
  fs.mkdirSync(data); fs.mkdirSync(work);
  const m = EM.createManager({ root: ROOT, dataDir: data, workBase: work, env: { EIGHTMAX_M65_MWCLI: program, EIGHTMAX_M65_MWCLI_SHA256: shaFile(program) }, buildIdTimeoutMs: 8000, capabilitiesTimeoutMs: 8000, childEnv: childEnv || {} });
  return {
    run: async (o) => { const taps = []; const r = await L.analyzeLinked(record('bb-vs-co-2.5'), 12, Object.assign({ budgets: { preflop: 20000, flop: 20000, turn: 20000, river: 20000 }, limits: { threads: 2, memMiB: 2048, evSamples: 2000 },
      rootStreet: 'river', rootRanges: 'uniform', hu: { maxIter: 200, targetPct: 0.5 }, onEngineOutputs: (k, v) => { if (k === 'huSolve') taps.push(v); } }, o || {}), { engineManager: m, root: ROOT, workBase: work }); return { r, taps }; },
    done: () => fs.rmSync(base, { recursive: true, force: true }) };
}
const hst = (r) => r.linked.stages.find((s) => s.route === 'hu-dcfr');

test('M6.6 H analyzer: the limit is computed from the estimate, passed to the bridge and recorded (floor, ceiling, fixed)', { skip: NO_SH }, async () => {
  const w = world();
  try {
    // default analysisDeadline cap: limits.timeoutMs 7,200,000 ms leaves more than the 3,600 s floor, so the floor is what the bridge gets
    const { r, taps } = await w.run({ limits: { threads: 2, memMiB: 2048, evSamples: 2000, timeoutMs: 7200000 } });
    assert.equal(r.resultClass, 'approximate', JSON.stringify(r.errors));
    assert.equal(R.validate(r).ok, true, JSON.stringify(R.validate(r).problems));
    const st = hst(r);
    assert.equal(st.timeLimit.mode, 'resource'); assert.equal(st.timeLimit.clamped, 'floor'); assert.equal(st.timeLimit.timeoutMs, 3600000);
    assert.equal(st.timeLimit.predicted.terms.floats, 34592); assert.ok(st.timeLimit.model && st.timeLimit.model.source);
    assert.equal(taps.length, 1); assert.equal(taps[0].timeoutMs, 3600000);
    assert.ok(r.coverage.warnings.some((x) => x.code === 'hu-time-limit' && /3600 s/.test(x.message) && /analysisDeadline cap/.test(x.message)));
    assert.deepEqual(st.measurements.timeLimitApplied, { timeoutMs: 3600000, limitedBy: null, chargedToAnalysisLimit: true });
  } finally { w.done(); }
  const w2 = world({ FAKE_HU_FLOATS: '50000000000' });
  try {
    // the 4 h ceiling reaches the bridge only with the labelled opt-in analysisDeadline exempt (limits.timeoutMs is at most 2 h)
    const { r, taps } = await w2.run({ huTimeLimit: { analysisDeadline: 'exempt' } });
    assert.equal(r.resultClass, 'approximate', JSON.stringify(r.errors));
    const st = hst(r);
    assert.equal(st.timeLimit.clamped, 'ceiling'); assert.equal(st.timeLimit.timeoutMs, 14400000); assert.equal(taps[0].timeoutMs, 14400000, 'the bridge accepted 4 h');
    // the same tree under the default (cap): the computed limit is still 4 h (recorded), the applied one is the remaining analysis time
    const { r: rc, taps: tc } = await w2.run();
    assert.equal(rc.resultClass, 'approximate', JSON.stringify(rc.errors));
    assert.equal(hst(rc).timeLimit.timeoutMs, 14400000); assert.ok(tc[0].timeoutMs <= 900000, 'cut to the remaining analysis time (default limits.timeoutMs 900,000)');
    assert.match(hst(rc).measurements.timeLimitApplied.limitedBy, /remaining analysis time/);
    // the warning (part of the stable form) names the computed limit, never the wall-clock dependent applied value (review finding 5)
    const wm = rc.coverage.warnings.find((x) => x.code === 'hu-time-limit').message;
    assert.match(wm, /DCFR time limit 14400 s/); assert.doesNotMatch(wm, new RegExp(' ' + Math.round(tc[0].timeoutMs / 1000) + ' s'));
    const { r: rf, taps: tf } = await w2.run({ huTimeLimit: { mode: 'fixed', fixedSeconds: 900 }, limits: { threads: 2, memMiB: 2048, evSamples: 2000, timeoutMs: 7200000 } });
    assert.equal(hst(rf).timeLimit.mode, 'fixed'); assert.equal(tf[0].timeoutMs, 900000);
  } finally { w2.done(); }
});

test('M6.6 H analyzer: analysisDeadline cap (default) charges the solve to limits.timeoutMs; exempt (labelled opt-in) does not', { skip: NO_SH }, async () => {
  const w = world({ FAKE_HU_SLEEP: '3' });
  try {
    const ex = await w.run({ limits: { threads: 2, memMiB: 2048, evSamples: 2000, timeoutMs: 2500 }, huTimeLimit: { analysisDeadline: 'exempt' } });
    assert.equal(ex.r.resultClass, 'approximate', JSON.stringify(ex.r.errors));
    assert.equal(hst(ex.r).timeLimit.analysisDeadline, 'exempt'); assert.equal(ex.taps[0].timeoutMs, 3600000);
    assert.ok(ex.r.coverage.warnings.some((x) => x.code === 'hu-time-limit' && /exempt \(labelled opt-in\)/.test(x.message)));
    const cap = await w.run({ limits: { threads: 2, memMiB: 2048, evSamples: 2000, timeoutMs: 2500 } });
    assert.equal(cap.r.resultClass, 'error');
    assert.ok(cap.taps.length === 0 || cap.taps[0].timeoutMs < 2500, 'cut to the remaining analysis time');
    assert.ok(['solver-timeout', 'analysis-timeout'].includes(cap.r.errors[0].code), JSON.stringify(cap.r.errors));
  } finally { w.done(); }
});

test('M6.6 H coverage tools: --hu-time-exempt is the labelled opt-in of analysisDeadline exempt; default cap (review finding 1)', () => {
  const S = require('../tools/solver-coverage-0370m65.cjs'), D = require('../tools/decisions62-0370m65.cjs');
  const out = path.join(os.tmpdir(), 'm66-hl-args.jsonl');
  assert.equal(S.parseArgs(['--out', out]).huTimeExempt, undefined); assert.equal(S.parseArgs(['--out', out, '--hu-time-exempt']).huTimeExempt, true);
  assert.equal(D.parseArgs(['--out', out]).huTimeExempt, undefined); assert.equal(D.parseArgs(['--out', out, '--hu-time-exempt']).huTimeExempt, true);
  assert.equal(HT.DEFAULTS.analysisDeadline, 'cap', 'the product default bounds every solve by limits.timeoutMs');
});
