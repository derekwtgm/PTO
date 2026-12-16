'use strict';
// EightMax Test Workbench 0.37.0 Milestone 6.5 (package T): linked analysis (analysis/linked-analyzer.cjs, analyzeLinked / analyze536),
// the version-2 result (src/solver-analysis-result.js), the decision validator with a root street (src/decision-validator.js) and the
// heads-up verbs of the bridge (analysis/mwcli-bridge.cjs VERBS_HU).
//  - options, thresholds, the v2 result rules; 6.4 results still validate;
//  - fake engines (tests/fixtures/m65/fake-engines/*.sh, Linux): refusals before training (engine-feature-missing, unsupported-players);
//    a heads-up DCFR river decision end to end with fake-hu.sh, which replays outputs recorded in tests/fixtures/m65/hu-fake/;
//  - REAL engines (skipped when absent): EightMax 5.35 (EIGHTMAX_M64_MWCLI, pinned; ranges by --node per seat) and 5.36
//    (EIGHTMAX_M65_MWCLI; ranges by --ranges): a linked preflop -> flop run with identical stage-0 weights on both, a turn decision with
//    the heads-up fallback (insufficiently-trained, then the override), and a heads-up DCFR run when the engine lists capabilities.huSolver.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');

const ROOT = path.resolve(__dirname, '..');
const L = require('../analysis/linked-analyzer.cjs'), EM = require('../analysis/engine-manager.cjs'), MB = require('../analysis/mwcli-bridge.cjs'), SI = require('../analysis/solver-identity.cjs');
const R = require('../src/solver-analysis-result.js'), DV = require('../src/decision-validator.js'), HR = require('../src/hand-replay.js'), T6 = require('../src/solver-translate-536.js');
const REC = require('../tools/record-hands-0370m64.cjs');

const SCEN = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/m64/translate/scenarios.json'), 'utf8')).scenarios;
const FAKES = path.join(ROOT, 'tests/fixtures/m65/fake-engines'), HUFIX = path.join(ROOT, 'tests/fixtures/m65/hu-fake');
const NO_SH = process.platform === 'win32' ? 'the fake engines are /bin/sh scripts (Linux CI)' : false;
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex'), shaFile = (f) => sha(fs.readFileSync(f));
const record = (name) => { const s = SCEN.find((x) => x.name === name); return REC.runScenario(Object.assign({ label: s.name }, s.script)).record; };
const HU_MEM = 3072;   // MiB for the REAL heads-up DCFR stages (estimate about 2229 MiB for bb-vs-co-2.5 on the flop)
const SMALL = { budgets: { preflop: 20000, flop: 20000, turn: 20000, river: 20000 }, limits: { threads: 2, memMiB: 2048, evSamples: 2000 } };

/** A temporary data / work dir and an engine manager on the dev override (EIGHTMAX_M65_MWCLI + its SHA-256). */
function world(program, childEnv) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'm65-linked-')), data = path.join(base, 'data'), work = path.join(base, 'work');
  fs.mkdirSync(data); fs.mkdirSync(work);
  const m = EM.createManager({ root: ROOT, dataDir: data, workBase: work, env: { EIGHTMAX_M65_MWCLI: program, EIGHTMAX_M65_MWCLI_SHA256: shaFile(program) }, buildIdTimeoutMs: 8000, capabilitiesTimeoutMs: 8000, childEnv: childEnv || {} });
  return { base, work, m, run: (rec, k, o) => L.analyzeLinked(rec, k, Object.assign({}, SMALL, o || {}), { engineManager: m, root: ROOT, workBase: work }), done: () => fs.rmSync(base, { recursive: true, force: true }) };
}
const leftovers = (w) => { const out = []; const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else out.push(p); } }; walk(w.work); return out; };
function checkCommon(r) {
  assert.equal(r.version, R.VERSION_2); assert.equal(r.gtoClaim, false); assert.equal(r.accuracyVerified, false);
  assert.deepEqual(Object.keys(r), [...R.KEYS_V2]);
  const v = R.validate(r); assert.equal(v.ok, true, JSON.stringify(v.problems));
  assert.ok(R.RESULT_CLASSES.includes(r.resultClass)); assert.equal(R.classOf(r), r.resultClass);
}

// ------------------------------------------------------------------------------------------------ options, constants, results
test('M6.5 T linked: exports, thresholds, defaults, option checks', () => {
  assert.ok(Object.isFrozen(L) && Object.isFrozen(L.THRESHOLDS) && Object.isFrozen(L.DEFAULTS));
  assert.equal(L.analyze536, L.analyzeLinked);
  assert.deepEqual(L.THRESHOLDS, { RANGE_FALLBACK_MAX: 0.25, EV_FALLBACK_HIGH: 0.25, HU_EXPLOITABILITY_MAX_PCT: 1.0, HU_FREQ_SUM_TOL: 0.005, RANGE_PROPAGATION_TOL: 2e-3,
    REACH_PRINT_ABS: 5e-6, STRATEGY_PRINT_ABS: 5e-5, UNIFORM_TOLERANCE: 1e-12 });
  // per-combo propagation tolerance: the reach print + one strategy rounding per recorded action, scaled by the start weight; capped
  assert.ok(Math.abs(L.propagationTol(0, 3) - (5e-6 + 1e-9)) <= 1e-15);
  assert.ok(Math.abs(L.propagationTol(1, 2) - (5e-6 + 2 * 5e-5 * 1.001 + 1e-6 + 1e-9)) <= 1e-15);
  assert.ok(L.propagationTol(0.01, 1) < 6e-6 && L.propagationTol(1e6, 1) === L.THRESHOLDS.RANGE_PROPAGATION_TOL);
  const d = L.normaliseLinked({}); assert.equal(d.ok, true);
  assert.deepEqual(d.linked.budgets, { preflop: 500000, flop: 200000, turn: 200000, river: 200000 });
  assert.equal(d.linked.huFallback, 'refuse'); assert.equal(d.linked.rangeMethod, 'auto'); assert.equal(d.linked.rootStreet, 'auto'); assert.equal(d.linked.rootRanges, 'linked');
  assert.equal(d.linked.overrideRangeFallback, false); assert.equal(d.linked.heroFloor, T6.HERO_FLOOR);
  for (const bad of [{ budgets: { flop: 0 } }, { budgets: { flop: 1.5 } }, { hu: { maxIter: 0 } }, { hu: { targetPct: -1 } }, { hu: { core: 'x' } }, { huFallback: 'yes' }, { rangeMethod: 'guess' },
    { rootStreet: 'preflop2' }, { rootRanges: 'some' }, { overrideRangeFallback: 'yes' }, { heroFloor: 0 }]) {
    const n = L.normaliseLinked(bad); assert.equal(n.ok, false, JSON.stringify(bad)); assert.ok(n.problems.length > 0);
  }
  assert.equal(L.normaliseLinked({ rootRanges: { 3: { weights: [], source: { kind: 'user' } } } }).linked.rootRanges, 'given');
});

test('M6.5 T linked: result version 2 constants; the 6.4 example results still validate unchanged', () => {
  assert.deepEqual([...R.RESULT_CLASSES], ['exact', 'approximate', 'precomputed', 'insufficiently-trained', 'unsupported', 'error', 'approximate-abstracted']);   // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md)
  assert.deepEqual([...R.ROUTES], ['preflop-mccfr', 'mw-mccfr-postflop', 'hu-dcfr']);
  assert.ok(R.STATUS_2.includes('insufficiently-trained'));
  for (const c of ['range-fallback', 'range-fallback-override', 'hero-floor', 'frequencies-renormalised', 'hu-exploitability', 'size-not-in-tree', 'mw-route-for-heads-up']) assert.ok(R.WARNING_CODES[c], c);
  const FI = path.join(ROOT, 'examples', 'solver-analysis', 'first-integration');
  for (const f of ['workbench-result.json', 'precomputed-2.0-result.json', 'approximation-2.5-result.json', 'chart-refusal-2.5-result.json']) {
    const r = JSON.parse(fs.readFileSync(path.join(FI, f), 'utf8')), v = R.validate(r);
    assert.equal(v.ok, true, f + ' ' + JSON.stringify(v.problems)); assert.equal(r.version, R.VERSION);
  }
});

test('M6.5 T linked: invalid input is refused without an engine (invalid-request, no-decision)', async () => {
  const r1 = await L.analyzeLinked(record('first-in-CO'), 8, { hu: { maxIter: -3 } }, { root: ROOT, env: {} });
  assert.equal(r1.coverage.status, 'error'); assert.equal(r1.errors[0].code, 'invalid-request'); checkCommon(r1); assert.equal(r1.resultClass, 'error');
  const r2 = await L.analyzeLinked(record('first-in-CO'), 999, {}, { root: ROOT, env: {} });
  assert.equal(r2.source.kind, 'none'); checkCommon(r2);
});

// ------------------------------------------------------------------------------------------------ the bridge heads-up verbs
test('M6.5 T linked: bridge heads-up verbs: separate verb list, schemas, limits checked before any process', async () => {
  assert.deepEqual([...MB.VERBS_HU], ['huEstimate', 'huSolve', 'huNode', 'huCheck64']);
  assert.deepEqual(MB.VERBS, ['buildId', 'train', 'node', 'ev', 'gain', 'cudaInfo', 'stateInfo']); assert.deepEqual(MB.VERBS_65, ['capabilities', 'hardware', 'ranges']);
  const ok = JSON.parse(fs.readFileSync(path.join(HUFIX, 'hu-solve.out'), 'utf8'));
  assert.deepEqual(MB.checkSchema('huSolve', ok), []);
  assert.ok(MB.checkSchema('huSolve', Object.assign({}, ok, { format: 'x' })).length > 0);
  assert.ok(MB.checkSchema('huSolve', Object.assign({}, ok, { exploitabilityPct: -1 })).length > 0);
  const node = JSON.parse(fs.readFileSync(path.join(HUFIX, 'hu-node.out'), 'utf8'));
  assert.deepEqual(MB.checkSchema('huNode', node), []);
  assert.ok(MB.checkSchema('huNode', Object.assign({}, node, { street: 3 })).length > 0);
  assert.ok(MB.checkSchema('huNode', Object.assign({}, node, { strategy: [2] })).length > 0);
  assert.deepEqual(MB.checkSchema('huEstimate', JSON.parse(fs.readFileSync(path.join(HUFIX, 'hu-estimate.out'), 'utf8'))), []);
  // refusals before a process: a program that does not exist is never reached
  const wb = fs.mkdtempSync(path.join(os.tmpdir(), 'm65-hub-')), b = MB.create({ program: path.join(os.tmpdir(), 'no-such-mwcli-' + process.pid), workBase: wb });
  const cfg = JSON.parse(fs.readFileSync(path.join(HUFIX, 'cfg.json'), 'utf8'));
  assert.equal((await b.huSolve(cfg, {})).code, MB.CODES.limits, 'threads are required');
  assert.equal((await b.huSolve(cfg, { threads: 2, maxIter: 0 })).code, MB.CODES.limits);
  assert.equal((await b.huSolve(cfg, { threads: 2, targetPct: 1000 })).code, MB.CODES.limits);
  assert.equal((await b.huSolve(cfg, { threads: 2, core: 'cuda' })).code, MB.CODES.limits);
  assert.equal((await b.huSolve(Object.assign({}, cfg, { ranges: [[]] }), { threads: 2 })).code, MB.CODES.badRequest);
  assert.equal((await b.huNode('/x/solution.husol', { path: [60] }, {})).code, MB.CODES.badRequest);
  fs.rmSync(wb, { recursive: true, force: true });
});

// ------------------------------------------------------------------------------------------------ fake engines
test('M6.5 T linked: engine without capabilities.huSolver: a heads-up street is refused before any training; > 6 seats unsupported', { skip: NO_SH }, async () => {
  const w = world(path.join(FAKES, 'fake-536.sh'));
  try {
    const r = await w.run(record('multiway-flop-raise'), 13, {});   // turn decision, heads-up from the turn
    checkCommon(r); assert.equal(r.resultClass, 'unsupported'); assert.equal(r.errors[0].code, 'engine-feature-missing');
    assert.match(r.errors[0].message, /huSolver/); assert.ok(r.linked === null || r.linked.stages.length === 0, 'nothing trained');
    const r7 = await w.run(record('first-in-UTG+1'), 8, {});
    checkCommon(r7); assert.equal(r7.resultClass, 'unsupported'); assert.equal(r7.errors[0].code, 'unsupported-players'); assert.ok(r7.linked === null || r7.linked.stages.length === 0);
    assert.deepEqual(leftovers(w).filter((f) => !/\.json$|\.log$/.test(f) || /state|husol/.test(f)), []);
  } finally { w.done(); }
});

test('M6.5 T linked: heads-up DCFR river decision end to end (fake-hu.sh replays recorded DCFR outputs)', { skip: NO_SH }, async () => {
  const w = world(path.join(FAKES, 'fake-hu.sh')), rec = record('bb-vs-co-2.5');
  try {
    const r = await w.run(rec, 12, { rootStreet: 'river', rootRanges: 'uniform', hu: { maxIter: 200, targetPct: 0.5 } });
    checkCommon(r);
    assert.equal(r.route, 'hu-dcfr'); assert.equal(r.rootStreet, 'river'); assert.equal(r.resultClass, 'approximate', JSON.stringify(r.errors));
    assert.equal(r.source.kind, 'native-calculation'); assert.match(r.source.label, /heads-up DCFR/); assert.match(r.source.label, /uniform ranges/);
    assert.deepEqual(r.actions.map((a) => a.id), ['check', 'raise:473', 'all-in']);
    const node = JSON.parse(fs.readFileSync(path.join(HUFIX, 'hu-node.out'), 'utf8')), nq = node.strategy.length / node.actions.length;
    const dp0 = HR.decisionPoint(rec, 12), tr0 = T6.translate536(dp0, { rootStreet: 'river', ranges: Object.fromEntries(T6.rootOf(dp0, 'river').live.map((x) => [x.seat, { weights: new Array(1326).fill(1), source: { kind: 'uniform' } }])) });
    const hi = tr0.heroRangeIndex; assert.ok(Number.isInteger(hi) && hi >= 0 && hi < nq);
    const raw = node.actions.map((a, i) => node.strategy[i * nq + hi]), sum = raw.reduce((a, b) => a + b, 0);
    r.actions.forEach((a, i) => { assert.ok(Math.abs(a.frequency - raw[i] / sum) <= 1e-12, a.id); assert.equal(a.evBB, node.evActions[i][hi]); assert.equal(a.evStatus, 'completed'); });
    assert.ok(Math.abs(r.actions.reduce((a, x) => a + x.frequency, 0) - 1) <= 1e-9);
    // stage record
    assert.equal(r.linked.stages.length, 1); const st = r.linked.stages[0];
    assert.equal(st.route, 'hu-dcfr'); assert.equal(st.iterations, 60); assert.equal(st.exploitabilityPct, 0.383619);
    assert.equal(st.cfgSha256, shaFile(path.join(HUFIX, 'cfg.json')), 'the cfg the bridge wrote is the recorded cfg');
    assert.equal(st.solutionSha256, sha('FAKE-HUSOL recorded fixture\n')); assert.ok(st.check64 && st.check64.zeroSum === true);
    assert.ok(r.coverage.warnings.some((x) => x.code === 'hu-exploitability'));
    assert.ok(r.coverage.warnings.some((x) => x.code === 'model-assumption' && /uniform/.test(x.message)));
    // the decision validator with the root street; a tampered history fails
    const dp = HR.decisionPoint(rec, 12);
    assert.deepEqual(DV.validate(dp, r, { rootStreet: 'river' }).problems, []);
    const bad = JSON.parse(JSON.stringify(r)); bad.node.history = bad.node.history.concat([{ historyIndex: 3 }]);
    assert.equal(DV.validate(dp, bad, { rootStreet: 'river' }).ok, false);
    assert.equal(DV.validate(dp, r, { rootStreet: 'showdown' }).ok, false);
    // a result class that does not fit the source fails the v2 validation
    const bc = JSON.parse(JSON.stringify(r)); bc.resultClass = 'precomputed'; assert.equal(R.validate(bc).ok, false);
    const br = JSON.parse(JSON.stringify(r)); br.route = 'preflop-mccfr'; assert.equal(R.validate(br).ok, false);
    const bh = JSON.parse(JSON.stringify(r)); bh.linked.stages[0].cfgSha256 = 'xyz'; assert.equal(R.validate(bh).ok, false);
    assert.equal(R.canonical(r), R.canonical(JSON.parse(JSON.stringify(r))));
    assert.equal(R.summary(r).resultClass, 'approximate'); assert.ok(R.summary(r).text.some((l) => /^Result class: approximate \(route hu-dcfr, root river\)/.test(l)));
    assert.deepEqual(leftovers(w).filter((f) => /husol|state/.test(f)), [], 'no solution file left');
  } finally { w.done(); }
});

// a linked chain with a DCFR INTERMEDIATE stage (review finding T-1): fake-hu-chain.sh replays tests/fixtures/m65/hu-chain/ (a recorded run of
// the real 5.36 mwcli for the MCCFR stages and the scratch DCFR harness for the heads-up stages; see its README)
const CHAIN = path.join(ROOT, 'tests/fixtures/m65/hu-chain');
const CHAIN_OPTS = { budgets: { preflop: 200000, flop: 50000, turn: 20000, river: 20000 }, hu: { maxIter: 200, targetPct: 0.5 }, limits: { threads: 2, memMiB: 2048, evSamples: 2000 } };
const COMBO = (() => { const c = []; for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) c.push([a, b]); return c; })();   // comboId order (a < b)
function chainFiles(dir) {
  const bySha = new Map();
  for (const f of fs.readdirSync(dir)) bySha.set(shaFile(path.join(dir, f)), f);
  const read = (h) => { const f = bySha.get(h); assert.ok(f, 'no fixture file with sha256 ' + h); return { name: f, value: JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) }; };
  return { read };
}
test('M6.5 T linked: heads-up chain with a DCFR intermediate stage: preflop MCCFR -> flop MCCFR -> turn DCFR -> river DCFR (fake-hu-chain.sh replays a recorded run)', { skip: NO_SH }, async () => {
  const rec = record('multiway-flop-raise'), dp = HR.decisionPoint(rec, 15), w = world(path.join(FAKES, 'fake-hu-chain.sh'));
  let r;
  try { r = await w.run(rec, 15, CHAIN_OPTS); assert.deepEqual(leftovers(w).filter((f) => /husol|\.state$/.test(f)), [], 'no state / solution file left'); } finally { w.done(); }
  checkCommon(r);
  assert.equal(r.resultClass, 'approximate', JSON.stringify(r.errors)); assert.equal(r.route, 'hu-dcfr'); assert.equal(r.rootStreet, 'river');
  const st = r.linked.stages;
  assert.deepEqual(st.map((x) => [x.street, x.route]), [['preflop', 'preflop-mccfr'], ['flop', 'mw-mccfr-postflop'], ['turn', 'hu-dcfr'], ['river', 'hu-dcfr']]);
  assert.deepEqual(r.linked.lineCoverage.missing, [], 'every recorded action before the river is covered by a stage');
  // the DCFR intermediate stage (turn)
  const T = st[2]; assert.equal(T.kind, 'dcfr'); assert.ok(!T.final); assert.match(T.rangesMethod, /^dcfr-propagation/);
  assert.deepEqual(T.propagationFactors, [1, 1], 'one recorded turn action per side'); assert.equal(T.iterations, 30); assert.equal(T.targetReached, true);
  assert.ok(T.assumptions.some((a) => /range propagation: weights = the turn-root weights x the node_info strategy probability/.test(a)));
  assert.ok(r.coverage.warnings.some((x) => x.code === 'model-assumption' && /Stage 2 \(turn\): range propagation/.test(x.message)));
  // recompute the propagation from the recorded files: turn cfg weights x the strategy of each recorded turn action, the river card removed
  const F = chainFiles(CHAIN), turnCfg = F.read(T.cfgSha256).value, riverCfg = F.read(st[3].cfgSha256).value;
  const nodes = T.rangesOutputSha256s.map((h) => F.read(h)), cross = nodes[nodes.length - 1];
  const crossReq = JSON.parse(fs.readFileSync(path.join(CHAIN, cross.name.replace(/\.out$/, '.req.json')), 'utf8')), card = crossReq.path[crossReq.path.length - 1];
  assert.equal(nodes.length, 3); assert.equal(crossReq.path.length, 3);
  const board = new Set(turnCfg.board), list = (side) => COMBO.map((c, id) => id).filter((id) => turnCfg.ranges[side][id] > 0 && !board.has(COMBO[id][0]) && !board.has(COMBO[id][1]));
  const w0 = [turnCfg.ranges[0].slice(), turnCfg.ranges[1].slice()], wp = [w0[0].slice(), w0[1].slice()];
  nodes.slice(0, -1).forEach((n, i) => { const side = n.value.player, L = list(side), slot = crossReq.path[i]; L.forEach((id, h) => { wp[side][id] = wp[side][id] * n.value.strategy[slot * L.length + h]; }); });
  for (let side = 0; side < 2; side++) for (let id = 0; id < 1326; id++) if (COMBO[id].includes(card)) wp[side][id] = 0;
  const heroCombo = r.hero.comboId, heroSide = T6.translate536(dp, { rootStreet: 'river', ranges: { 6: { weights: wp[0], source: { kind: 'user' } }, 7: { weights: wp[1], source: { kind: 'user' } } } }).heroSide;
  for (let side = 0; side < 2; side++) for (let id = 0; id < 1326; id++) {
    if (side === heroSide && id === heroCombo) continue;   // the hero floor may raise the hero hand (labelled hero-floor)
    assert.equal(riverCfg.ranges[side][id], wp[side][id], 'river cfg weight side ' + side + ' combo ' + id + ' = turn weight x recorded strategy');
  }
  assert.ok(riverCfg.ranges[heroSide][heroCombo] >= wp[heroSide][heroCombo]);
  // the reach cross-check: every combo within its tolerance; the recorded max difference is the recomputed one
  let maxDiff = 0;
  for (let side = 0; side < 2; side++) list(side).forEach((id, h) => {
    const d = Math.abs(cross.value.reach[side][h] - wp[side][id]); maxDiff = Math.max(maxDiff, d);
    assert.ok(d <= L.propagationTol(w0[side][id], 1), 'side ' + side + ' combo ' + id + ': ' + d + ' > ' + L.propagationTol(w0[side][id], 1));
  });
  assert.equal(T.propagationMaxAbsDiff, maxDiff); assert.ok(maxDiff > 0 && maxDiff < 1e-4);
  assert.equal(T.propagationIso.matchedWith, 'identity', 'the river card of this chain is canonical'); assert.equal(T.propagationIso.card, card);
  // the final DCFR stage is fed with the linked ranges
  const F3 = st[3]; assert.equal(F3.final, true); assert.equal(F3.iterations, 40);
  for (const seat of ['6', '7']) { assert.equal(F3.rangesIn[seat].source.kind, 'native-linked'); assert.equal(F3.rangesIn[seat].source.stage, 2); assert.equal(F3.rangesIn[seat].source.method, 'dcfr-propagation'); }
  assert.deepEqual(DV.validate(dp, r, { rootStreet: 'river' }).problems, []);
  assert.ok(Math.abs(r.actions.reduce((a, x) => a + x.frequency, 0) - 1) <= 1e-9);
  // DCFR reproducibility (review finding T-5): measured, not assumed; 2 threads are labelled as not bit-for-bit repeatable
  assert.match(r.reproducibility.seeds.dcfr, /core gen, threads 2 \(recorded\); bit-for-bit repeatable only with 1 thread/);
  assert.equal(r.reproducibility.seeds.core, 'gen'); assert.equal(r.reproducibility.seeds.threads, 2); assert.equal(r.reproducibility.seeds.bitReproducibleExpected, false);
  assert.ok(st.slice(2).every((x) => x.bitReproducibleExpected === false));
  assert.ok(r.coverage.warnings.some((x) => x.code === 'model-assumption' && /Stage 2 \(turn\) DCFR with 2 threads: bit-for-bit repeatable only with 1 thread/.test(x.message)));

  // TAMPERED copies: (a) the engine reach of one combo off by 1e-3 (inside the old absolute 2e-3, outside the per-combo bound);
  // (b) one recorded turn strategy probability changed. Both: range-propagation-mismatch before the river stage, no recommendation.
  const tamper = async (edit) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'm65-chain-')); for (const f of fs.readdirSync(CHAIN)) fs.copyFileSync(path.join(CHAIN, f), path.join(dir, f));
    edit(dir); const tw = world(path.join(FAKES, 'fake-hu-chain.sh'), { FIX_DIR: dir });
    try { return await tw.run(rec, 15, CHAIN_OPTS); } finally { tw.done(); fs.rmSync(dir, { recursive: true, force: true }); }
  };
  const L0 = list(0), big = L0.reduce((b, id) => (w0[0][id] > w0[0][b] ? id : b), L0[0]), hBig = L0.indexOf(big);
  assert.ok(w0[0][big] > 1e-2 && L.propagationTol(w0[0][big], 1) < 1e-4, String(w0[0][big]));
  const ra = await tamper((dir) => { const f = path.join(dir, cross.name), o = JSON.parse(fs.readFileSync(f, 'utf8')); o.reach[0][hBig] += 1e-3; fs.writeFileSync(f, JSON.stringify(o) + '\n'); });
  const rb = await tamper((dir) => { const f = path.join(dir, nodes[0].name), o = JSON.parse(fs.readFileSync(f, 'utf8')), L = list(o.player), id = L.reduce((b, x) => (w0[o.player][x] > w0[o.player][b] ? x : b), L[0]);
    const i = crossReq.path[0] * L.length + L.indexOf(id); o.strategy[i] = Math.max(0, o.strategy[i] - 0.01); fs.writeFileSync(f, JSON.stringify(o) + '\n'); });
  for (const x of [ra, rb]) {
    checkCommon(x); assert.equal(x.resultClass, 'error'); assert.equal(x.errors[0].code, 'range-propagation-mismatch', JSON.stringify(x.errors)); assert.deepEqual(x.actions, []);
    assert.equal(x.source.kind, 'none'); assert.ok(x.linked.stages.length === 3 && x.linked.stages.every((s) => s.street !== 'river'), 'the river stage is never run');
  }
});

const CHAIN_ISO = path.join(ROOT, 'tests/fixtures/m65/hu-chain-iso');
const CHAIN_ISO_OPTS = { budgets: { preflop: 200000, flop: 20000, turn: 20000, river: 20000 }, hu: { maxIter: 100, targetPct: 0.5, checkEvery: 10, core: 'auto' }, limits: { threads: 2, memMiB: 2048, evSamples: 2000, timeoutMs: 3000000 } };
test('M6.5 T linked: suit isomorphism: a non-canonical next card (As, twin of Ad) - the cross-check compares each hand with its suit twin (recorded 5.36 + scratch DCFR chain)', { skip: NO_SH }, async () => {
  const rec = record('bb-vs-co-2.5'), dp = HR.decisionPoint(rec, 12), run = async (dir) => { const w = world(path.join(FAKES, 'fake-hu-chain.sh'), { FIX_DIR: dir }); try { return await w.run(rec, 12, CHAIN_ISO_OPTS); } finally { w.done(); } };
  const r = await run(CHAIN_ISO);
  checkCommon(r);
  assert.equal(r.resultClass, 'approximate', JSON.stringify(r.errors)); assert.equal(r.route, 'hu-dcfr'); assert.equal(r.rootStreet, 'river');
  const st = r.linked.stages;
  assert.deepEqual(st.map((x) => [x.street, x.route]), [['preflop', 'preflop-mccfr'], ['flop', 'hu-dcfr'], ['turn', 'hu-dcfr'], ['river', 'hu-dcfr']]);
  const S = st[1], card = T6.cardIndex('As');
  assert.deepEqual(r.node.board, ['8c', 'Jc', '4h', 'As', '2h']);
  assert.equal(S.propagationIso.card, card); assert.equal(S.propagationIso.canonical, T6.cardIndex('Ad')); assert.match(S.propagationIso.matchedWith, /^suit twin \(permutation cshd of cdhs\)$/); assert.equal(S.propagationIso.pid, 5);
  assert.ok(S.propagationIso.identityMaxTolRatio > 1, 'without the twin rule the check fails'); assert.ok(S.propagationMaxTolRatio <= 1);
  assert.ok(S.assumptions.some((a) => /the turn card 51 is the suit twin of card 49 \(solver\.c suit isomorphism\)/.test(a)));
  assert.equal(st[2].propagationIso.matchedWith, 'identity', 'the river card 2h is canonical');
  // recompute from the recorded files, with a d <-> s swap written here (not T6): own propagation, the engine reach = the twin's
  const F = chainFiles(CHAIN_ISO), flopCfg = F.read(S.cfgSha256).value, turnCfg = F.read(st[2].cfgSha256).value;
  const nodes = S.rangesOutputSha256s.map((h) => F.read(h)), cross = nodes[nodes.length - 1];
  const crossReq = JSON.parse(fs.readFileSync(path.join(CHAIN_ISO, cross.name.replace(/\.out$/, '.req.json')), 'utf8'));
  assert.equal(crossReq.path[crossReq.path.length - 1], card); assert.equal(nodes.length, 3);
  const swap = (c) => ((c & 3) === 1 ? c + 2 : (c & 3) === 3 ? c - 2 : c), twin = (id) => { const a = swap(COMBO[id][0]), b = swap(COMBO[id][1]); return COMBO.findIndex((x) => x[0] === Math.min(a, b) && x[1] === Math.max(a, b)); };
  const board = new Set(flopCfg.board), list = (side) => COMBO.map((c, id) => id).filter((id) => flopCfg.ranges[side][id] > 0 && !board.has(COMBO[id][0]) && !board.has(COMBO[id][1]));
  for (let side = 0; side < 2; side++) for (let id = 0; id < 1326; id++) assert.equal(flopCfg.ranges[side][id], flopCfg.ranges[side][twin(id)], 'the flop ranges are d <-> s symmetric');
  const w0 = [flopCfg.ranges[0].slice(), flopCfg.ranges[1].slice()], wp = [w0[0].slice(), w0[1].slice()];
  nodes.slice(0, -1).forEach((n, i) => { const side = n.value.player, Ls = list(side), slot = crossReq.path[i]; Ls.forEach((id, h) => { wp[side][id] = wp[side][id] * n.value.strategy[slot * Ls.length + h]; }); });
  const holds = (id) => COMBO[id].includes(card);
  let identityOver = 0, asym = 0, maxDiff = 0, big = null;
  for (let side = 0; side < 2; side++) list(side).forEach((id, h) => {
    const R = cross.value.reach[side][h], own = holds(id) ? 0 : wp[side][id], tw = holds(id) ? 0 : wp[side][twin(id)];
    if (Math.abs(R - own) > L.propagationTol(w0[side][id], 1)) identityOver++;
    const d = Math.abs(R - tw); maxDiff = Math.max(maxDiff, d);
    assert.ok(d <= L.propagationTol(w0[side][twin(id)], 1), 'side ' + side + ' combo ' + id + ': reach ' + R + ' vs twin ' + tw);
    if (!holds(id) && Math.abs(own - tw) > asym) { asym = Math.abs(own - tw); big = { side, id, h, own }; }
  });
  assert.ok(identityOver > 0, 'the engine prints the twin reach (some hands differ from their own propagation beyond the bound)');
  assert.equal(S.propagationMaxAbsDiff, maxDiff); assert.ok(asym > 5e-5 && Math.abs(S.propagationIso.asymmetryMaxAbs - Math.round(asym * 1e6) / 1e6) < 2e-6, String(asym));
  // the turn stage receives each combo's OWN propagated weight (not the twin's); the hero combo may be raised by the hero floor
  const heroSide = T6.translate536(dp, { rootStreet: 'turn', ranges: Object.fromEntries(T6.rootOf(dp, 'turn').live.map((x) => [x.seat, { weights: new Array(1326).fill(1), source: { kind: 'uniform' } }])) }).heroSide;
  for (let side = 0; side < 2; side++) for (let id = 0; id < 1326; id++) {
    const want = holds(id) ? 0 : wp[side][id];
    if (side === heroSide && id === r.hero.comboId) { assert.ok(turnCfg.ranges[side][id] >= want); continue; }
    assert.equal(turnCfg.ranges[side][id], want, 'turn cfg weight side ' + side + ' combo ' + id);
  }
  assert.deepEqual(DV.validate(dp, r, { rootStreet: 'river' }).problems, []);
  // TAMPERED: the most asymmetric hand's engine reach set to its OWN propagated weight -> neither identity nor twin matches
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'm65-iso-'));
  try {
    for (const f of fs.readdirSync(CHAIN_ISO)) fs.copyFileSync(path.join(CHAIN_ISO, f), path.join(dir, f));
    const f = path.join(dir, cross.name), o = JSON.parse(fs.readFileSync(f, 'utf8')); o.reach[big.side][big.h] = Math.round(big.own * 1e5) / 1e5; fs.writeFileSync(f, JSON.stringify(o) + '\n');
    const x = await run(dir);
    checkCommon(x); assert.equal(x.resultClass, 'error'); assert.equal(x.errors[0].code, 'range-propagation-mismatch', JSON.stringify(x.errors));
    assert.match(x.errors[0].message, /\(suit twin \d+ of the turn card 51, canonical 49\)/); assert.deepEqual(x.actions, []); assert.equal(x.linked.stages.length, 2);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('M6.5 T linked: the engine capability flags reach the translation: no features.postflopRoot / weightedRanges -> multiway postflop refused before training', { skip: NO_SH }, async () => {
  // review finding T-10: the analyzer passes {huSolver, postflopRoot, weightedRanges} to src/solver-translate-536.js and checks them before stage 0
  const caps = JSON.parse(fs.readFileSync(path.join(CHAIN, 'capabilities.json'), 'utf8'));
  for (const flag of ['postflopRoot', 'weightedRanges']) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'm65-caps-')), c = JSON.parse(JSON.stringify(caps)); c.features[flag] = false;
    fs.writeFileSync(path.join(dir, 'capabilities.json'), JSON.stringify(c) + '\n');
    const w = world(path.join(FAKES, 'fake-hu-chain.sh'), { FIX_DIR: dir });
    try {
      for (const [name, k] of [['first-in-CO', 8], ['multiway-flop-raise', 15]]) {
        const r = await w.run(record(name), k, CHAIN_OPTS);
        checkCommon(r); assert.equal(r.resultClass, 'unsupported', name); assert.equal(r.errors[0].code, 'engine-feature-missing'); assert.match(r.errors[0].message, /features\.postflopRoot and features\.weightedRanges/);
        assert.ok(r.linked === null || r.linked.stages.length === 0, 'nothing trained');
      }
    } finally { w.done(); fs.rmSync(dir, { recursive: true, force: true }); }
  }
  const dp = HR.decisionPoint(record('first-in-CO'), 8), W = Object.fromEntries(T6.rootOf(dp, 'flop').live.map((x) => [x.seat, { weights: new Array(1326).fill(1), source: { kind: 'uniform' } }]));
  assert.equal(T6.translate536(dp, { rootStreet: 'flop', ranges: W, features: { postflopRoot: true, weightedRanges: false } }).code, 'engine-feature-missing');
  assert.equal(T6.translate536(dp, { rootStreet: 'flop', ranges: W, features: { postflopRoot: true, weightedRanges: true } }).ok, true);
  const dh = HR.decisionPoint(record('bb-vs-co-2.5'), 12), WH = Object.fromEntries(T6.rootOf(dh, 'river').live.map((x) => [x.seat, { weights: new Array(1326).fill(1), source: { kind: 'uniform' } }]));
  assert.equal(T6.translate536(dh, { rootStreet: 'river', ranges: WH, features: { huSolver: false } }).code, 'engine-feature-missing');
  assert.equal(T6.translate536(dh, { rootStreet: 'river', ranges: WH, features: { huSolver: true, postflopRoot: false } }).ok, true);
});

// ------------------------------------------------------------------------------------------------ REAL engines
const M35 = process.env.EIGHTMAX_M64_MWCLI ? path.resolve(process.env.EIGHTMAX_M64_MWCLI) : null;
const REAL35 = !!(M35 && fs.existsSync(M35) && process.platform === 'linux' && shaFile(M35) === SI.PINNED.linuxMwcli.sha256);
const M36 = process.env.EIGHTMAX_M65_MWCLI && path.isAbsolute(process.env.EIGHTMAX_M65_MWCLI) && fs.existsSync(process.env.EIGHTMAX_M65_MWCLI) ? process.env.EIGHTMAX_M65_MWCLI : null;
const REAL36 = !!(M36 && process.platform === 'linux' && (!process.env.EIGHTMAX_M65_MWCLI_SHA256 || process.env.EIGHTMAX_M65_MWCLI_SHA256 === shaFile(M36)));
const NO35 = REAL35 ? false : 'EIGHTMAX_M64_MWCLI is not set to the pinned Linux mwcli build of EightMax 5.35';
const NO36 = REAL36 ? false : 'EIGHTMAX_M65_MWCLI is not set to an EightMax 5.36 mwcli (absolute path)';

async function linkedFlop(program) {
  const w = world(program);
  try {
    // qualityGate 'record' (package C fix pass C-R2, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md): this test checks the linked ROUTE at 20,000
    // deals; under the default 'enforce' its failed one-run quality check (ev-ci95) withholds the result (tests/linked-quality-0370m65.test.cjs)
    const rec = record('first-in-CO'), r = await w.run(rec, 8, { qualityGate: 'record' });
    checkCommon(r); assert.equal(r.coverage.quality.gate, 'record');
    if (r.coverage.quality.qualityClass === 'insufficiently-trained') assert.ok(r.coverage.warnings.some((x) => x.code === 'quality-check-failed'), 'a failed check is reported');
    assert.equal(r.route, 'mw-mccfr-postflop'); assert.equal(r.rootStreet, 'flop'); assert.equal(r.resultClass, 'approximate', JSON.stringify(r.errors));
    assert.equal(r.linked.stages.length, 2); const [s0, s1] = r.linked.stages;
    assert.equal(s0.street, 'preflop'); assert.equal(s0.trainingDeals, 20000); assert.match(s0.stateSha256, /^[0-9a-f]{64}$/);
    for (const seat of Object.keys(s0.rangesOut)) { assert.ok(s0.rangeFallbackShare[seat] >= 0 && s0.rangeFallbackShare[seat] <= L.THRESHOLDS.RANGE_FALLBACK_MAX); assert.ok(s0.rangeMasses[seat] > 0); }
    assert.equal(s1.street, 'flop'); assert.equal(s1.final, true); assert.ok(s1.heroRow && s1.heroRow.rowFound === true);
    assert.deepEqual(r.linked.lineCoverage.missing, [], 'every recorded preflop action is covered by stage 0');
    assert.equal(r.coverage.quality.evStatus, 'completed');
    assert.ok(r.actions.every((a) => a.evStatus === 'completed' && Number.isFinite(a.evBB)));
    assert.deepEqual(DV.validate(HR.decisionPoint(rec, 8), r, { rootStreet: 'flop' }).problems, []);
    assert.deepEqual(leftovers(w).filter((f) => /\.state$/.test(f)), [], 'no state file left');
    return r;
  } finally { w.done(); }
}
let FLOP35 = null, FLOP36 = null;
test('M6.5 T linked: REAL 5.35 linked preflop -> flop (ranges by --node per seat)', { skip: NO35, timeout: 900000 }, async () => {
  FLOP35 = await linkedFlop(M35); assert.equal(FLOP35.linked.stages[0].rangesMethod, '--node');
});
test('M6.5 T linked: REAL 5.36 linked preflop -> flop (ranges by --ranges)', { skip: NO36, timeout: 900000 }, async () => {
  FLOP36 = await linkedFlop(M36); assert.equal(FLOP36.linked.stages[0].rangesMethod, '--ranges');
});
test('M6.5 T linked: 5.35 (--node) and 5.36 (--ranges) give the same stage-0 state and identical range weights', { skip: NO35 || NO36, timeout: 60000 }, () => {
  assert.ok(FLOP35 && FLOP36, 'both runs above completed');
  const a = FLOP35.linked.stages[0], b = FLOP36.linked.stages[0];
  assert.equal(a.specSha256, b.specSha256); assert.equal(a.stateSha256, b.stateSha256);
  assert.deepEqual(Object.keys(a.rangesOut).sort(), Object.keys(b.rangesOut).sort());
  for (const s of Object.keys(a.rangesOut)) assert.equal(a.rangesOut[s].weightsSha256, b.rangesOut[s].weightsSha256, 'seat ' + s + ' weights');
  assert.equal(FLOP35.linked.stages[1].specSha256, FLOP36.linked.stages[1].specSha256, 'the flop spec built from those ranges');
});

// huFallback 'mw-mccfr' applies only to an engine WITHOUT capabilities.huSolver (design 3.2): the pinned 5.35, or a 5.36 build before S2.
// An engine that lists huSolver routes the heads-up stage to DCFR instead; that is asserted by the next test, not skipped silently.
async function hasHu(program) { const w = world(program); try { const r = await w.m.current({}); return !!(r.ok && r.engine.has('huSolver')); } finally { w.done(); } }
test('M6.5 T linked: REAL heads-up turn with the MCCFR fallback: insufficiently-trained (range fallback), then the labelled override', { timeout: 900000 }, async (t) => {
  const prog = REAL35 ? M35 : REAL36 && !(await hasHu(M36)) ? M36 : null;
  if (!prog) { t.skip(REAL36 ? 'EIGHTMAX_M65_MWCLI lists capabilities.huSolver, so the MCCFR fallback is not taken; set EIGHTMAX_M64_MWCLI to the pinned 5.35 mwcli' : 'neither EIGHTMAX_M64_MWCLI (pinned 5.35) nor EIGHTMAX_M65_MWCLI (5.36) is set'); return; }
  const w = world(prog), rec = record('multiway-flop-raise');
  try {
    const r = await w.run(rec, 13, { huFallback: 'mw-mccfr' });
    checkCommon(r); assert.equal(r.resultClass, 'insufficiently-trained'); assert.equal(r.source.kind, 'none'); assert.deepEqual(r.actions, []);
    assert.ok(r.source.detail && r.source.detail.withheld && r.source.detail.withheld.actions.length > 0, 'the numbers are kept only as withheld detail');
    assert.ok(r.linked.stages.some((s) => s.rangeFallbackMaxShare > L.THRESHOLDS.RANGE_FALLBACK_MAX));
    assert.ok(r.coverage.warnings.some((x) => x.code === 'mw-route-for-heads-up') && r.coverage.warnings.some((x) => x.code === 'range-fallback'));
    // qualityGate 'record' (package C fix pass C-R2): the override of the range-fallback rule is tested here, not the one-run quality checks
    const o = await w.run(rec, 13, { huFallback: 'mw-mccfr', overrideRangeFallback: true, qualityGate: 'record' });
    checkCommon(o); assert.equal(o.resultClass, 'approximate'); assert.ok(o.actions.length > 0); assert.equal(o.coverage.quality.gate, 'record');
    assert.ok(o.coverage.warnings.some((x) => x.code === 'range-fallback-override'));
    assert.equal(o.linked.stages.length, 3); assert.deepEqual(o.linked.stages.map((s) => s.street), ['preflop', 'flop', 'turn']);
    assert.deepEqual(DV.validate(HR.decisionPoint(rec, 13), o, { rootStreet: 'turn' }).problems, []);
  } finally { w.done(); }
});

// the S2 verbs: asked through the engine manager (capabilities.huSolver), not assumed
async function hu36() { return REAL36 ? hasHu(M36) : false; }
test('M6.5 T linked: REAL 5.36 with capabilities.huSolver: huFallback mw-mccfr is not taken, the heads-up turn goes to DCFR (no mw-route-for-heads-up)', { timeout: 900000 }, async (t) => {
  if (!(await hu36())) { t.skip('no EightMax 5.36 mwcli that lists capabilities.huSolver (the S2 verbs) is set in EIGHTMAX_M65_MWCLI'); return; }
  const w = world(M36), rec = record('multiway-flop-raise');
  try {
    const r = await w.run(rec, 13, { huFallback: 'mw-mccfr', limits: Object.assign({}, SMALL.limits, { memMiB: HU_MEM }) });
    checkCommon(r); assert.equal(r.route, 'hu-dcfr');
    assert.ok(!r.coverage.warnings.some((x) => x.code === 'mw-route-for-heads-up'));
    assert.deepEqual(r.linked.stages.map((s) => s.street), ['preflop', 'flop', 'turn']); assert.equal(r.linked.stages[2].route, 'hu-dcfr');
    assert.ok(['approximate', 'insufficiently-trained'].includes(r.resultClass), r.resultClass);
  } finally { w.done(); }
});
test('M6.5 T linked: REAL heads-up DCFR (--hu-solve / --hu-node) linked preflop -> flop', { timeout: 1800000 }, async (t) => {
  if (!(await hu36())) { t.skip('no EightMax 5.36 mwcli that lists capabilities.huSolver (the S2 verbs) is set in EIGHTMAX_M65_MWCLI'); return; }
  const w = world(M36), rec = record('bb-vs-co-2.5');
  try {
    // the flop DCFR solve of this spot is estimated at about 2229 MiB (--hu-estimate), above the 2048 of SMALL: the refusal before allocating
    // is the engine's correct answer at 2048 and is tested in the S2 suite; here the stage runs with HU_MEM (the PC has 16 GB)
    const r = await w.run(rec, 8, { hu: { maxIter: 200, targetPct: 1 }, limits: Object.assign({}, SMALL.limits, { memMiB: HU_MEM }) });
    checkCommon(r); assert.equal(r.route, 'hu-dcfr'); assert.ok(['approximate', 'insufficiently-trained'].includes(r.resultClass), r.resultClass);
    const st = r.linked.stages[r.linked.stages.length - 1]; assert.equal(st.route, 'hu-dcfr'); assert.ok(Number.isFinite(st.exploitabilityPct));
    if (r.resultClass === 'approximate') assert.deepEqual(DV.validate(HR.decisionPoint(rec, 8), r, { rootStreet: 'flop' }).problems, []);
    assert.deepEqual(leftovers(w).filter((f) => /husol|\.state$/.test(f)), []);
  } finally { w.done(); }
});

// ------------------------------------------------------------------------------------------------ the command line
test('M6.5 T linked: tools/analyze-hand-0370m65.cjs: usage errors, a fake heads-up run printed as result JSON', { skip: NO_SH }, async () => {
  const CLI = require('../tools/analyze-hand-0370m65.cjs'), base = fs.mkdtempSync(path.join(os.tmpdir(), 'm65-cli-'));
  const sink = () => { const b = []; return { write: (t) => { b.push(String(t)); return true; }, text: () => b.join('') }; };
  try {
    const hands = path.join(base, 'hands.jsonl'), s = SCEN.find((x) => x.name === 'bb-vs-co-2.5');
    fs.writeFileSync(hands, REC.runScenario(Object.assign({ label: s.name }, s.script)).text);
    for (const argv of [[], [hands], [hands, '--action', 'x'], [hands, '--action', '12', '--bogus'], [hands, '--action', '12', '--record', '5'], [hands, '--action', '12', '--root', 'showdown'],
      [hands, '--action', '12', '--budget', 'flop=-1'], [hands, '--action', '12', '--out', path.join(ROOT, 'x.json')]]) {
      const e = sink(); assert.equal(await CLI.main(argv, { stdout: sink(), stderr: e, env: {} }), 2, JSON.stringify(argv.slice(1))); assert.match(e.text(), /^usage: /);
    }
    const fake = path.join(FAKES, 'fake-hu.sh'), out = sink(), err = sink(), file = path.join(base, 'result.json');
    const code = await CLI.main([hands, '--action', '12', '--root', 'river', '--ranges', 'uniform', '--hu-max-iter', '200', '--threads', '2', '--data-dir', path.join(base, 'data'),
      '--work-dir', path.join(base, 'work'), '--out', file, '--summary'], { stdout: out, stderr: err, env: { EIGHTMAX_M65_MWCLI: fake, EIGHTMAX_M65_MWCLI_SHA256: shaFile(fake) } });
    assert.equal(code, 0, out.text().slice(0, 400));
    const r = JSON.parse(out.text()); checkCommon(r); assert.equal(r.resultClass, 'approximate'); assert.equal(r.route, 'hu-dcfr');
    assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), r); assert.match(err.text(), /Result class: approximate/);
    assert.equal(r.createdBy.tool, 'tools/analyze-hand-0370m65.cjs'); assert.equal(r.createdBy.workbench, R.WORKBENCH_CURRENT); assert.equal(R.WORKBENCH_CURRENT, '0.37.0-m6.6');   // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md)
    assert.equal(CLI.exitOf({ resultClass: 'insufficiently-trained' }), 3); assert.equal(CLI.exitOf({ resultClass: 'unsupported' }), 1);
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
});
