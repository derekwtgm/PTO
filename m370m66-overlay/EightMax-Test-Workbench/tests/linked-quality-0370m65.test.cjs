'use strict';
// EightMax Test Workbench 0.37.0 Milestone 6.5 (package C, review finding Q-4): the linked / analysis result carries the analysis/quality.cjs
// one-run checks and quality class (analysis/linked-analyzer.cjs oneRunChecks / attachQuality, opts.qualityGate 'record' | 'enforce').
//  - oneRunChecks on RECORDED engine outputs (tests/fixtures/m65/reference/engine-outputs: a 5.36 --node and a sampled --ev);
//  - the option: default 'enforce' (fix pass C-R2: design 0.3 item 2), 'record' accepted, anything else refused; the T thresholds unchanged;
//  - an ICM --ev output (payout units, recorded from 5.36): ev-ci95 NOT RUN, never judged against a bb threshold (fix pass C-R1);
//  - fake engines (Linux): a heads-up DCFR result carries the checks, record and enforce agree when every check passes (fake-hu.sh); a DCFR
//    result whose double-precision exploitability fails the check (tampered copy of hu-fake); the multiway postflop route replayed from a
//    recorded 5.36 chain (fake-mw-chain.sh, tests/fixtures/m65/mw-chain) whose ev-ci95 fails: record vs enforce vs the default (C-R10);
//  - REAL engine (skipped without EIGHTMAX_M65_MWCLI + EIGHTMAX_M65_MWCLI_SHA256): a 20,000-deal preflop run whose sampled EV ci95 is wider
//    than 2 % of the pot: 'record' keeps the approximate class with the warning quality-check-failed, 'enforce' withholds it.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');

const ROOT = path.resolve(__dirname, '..');
const L = require('../analysis/linked-analyzer.cjs'), Q = require('../analysis/quality.cjs'), EM = require('../analysis/engine-manager.cjs');
const R = require('../src/solver-analysis-result.js'), REC = require('../tools/record-hands-0370m64.cjs');
const OUT = path.join(ROOT, 'tests/fixtures/m65/reference/engine-outputs');
const SCEN = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/m64/translate/scenarios.json'), 'utf8')).scenarios;
const NO_SH = process.platform === 'win32' ? 'the fake engines are /bin/sh scripts (Linux CI)' : false;
const M36 = process.env.EIGHTMAX_M65_MWCLI, NO36 = M36 && process.env.EIGHTMAX_M65_MWCLI_SHA256 ? false : 'EIGHTMAX_M65_MWCLI + EIGHTMAX_M65_MWCLI_SHA256 (a 5.36 mwcli) not set';
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const read = (f) => JSON.parse(fs.readFileSync(path.join(OUT, f), 'utf8'));
const record = (name) => { const s = SCEN.find((x) => x.name === name); return REC.runScenario(Object.assign({ label: s.name }, s.script)).record; };
const ids = (qc) => qc.checks.map((c) => c.id);
const st = (qc, id) => qc.checks.find((c) => c.id === id).status;

function world(program, sum) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'm65-lq-')), data = path.join(base, 'data'), work = path.join(base, 'work');
  fs.mkdirSync(data); fs.mkdirSync(work);
  const m = EM.createManager({ root: ROOT, dataDir: data, workBase: work, env: { EIGHTMAX_M65_MWCLI: program, EIGHTMAX_M65_MWCLI_SHA256: sum || sha(fs.readFileSync(program)) }, buildIdTimeoutMs: 8000, capabilitiesTimeoutMs: 8000 });
  return { run: (rec, k, o) => L.analyzeLinked(rec, k, o, { engineManager: m, root: ROOT, workBase: work }), done: () => fs.rmSync(base, { recursive: true, force: true }) };
}

test('M6.5 C quality: oneRunChecks on recorded MCCFR outputs - every check id, required checks measured, the rest NOT RUN with a reason', () => {
  const node = read('akq-node-1.json'), ev = read('mw3-ev-root-sampled.json');
  const qc = L.oneRunChecks({ kind: 'mccfr', nodeOut: node, heroRangeIndex: 0, evOut: ev, potBB: 15, stages: [], rootStreet: 'river' });
  assert.deepEqual(ids(qc).slice().sort(), Object.values(Q.CHECKS).slice().sort(), 'one entry per quality.cjs check');
  assert.equal(st(qc, Q.CHECKS.ROW_TRAINED), 'PASS'); assert.equal(st(qc, Q.CHECKS.VISITS), 'PASS');
  assert.deepEqual(qc.checks.find((c) => c.id === Q.CHECKS.ROW_TRAINED).measured.average, node.hands.items[0].average);
  // the sampled EV ci95 against 2 % of the pot, exactly as quality.cjs computes it
  assert.deepEqual(qc.checks.find((c) => c.id === Q.CHECKS.EV_CI95), Q.checkEvCi95({ ev }, 15));
  assert.deepEqual(qc.checks.find((c) => c.id === Q.CHECKS.CONTINUATION_FALLBACK), Q.checkContinuationFallback(ev));
  for (const id of [Q.CHECKS.SEED_STABILITY, Q.CHECKS.BUDGET_STABILITY]) { const c = qc.checks.find((x) => x.id === id); assert.equal(c.status, 'NOT RUN'); assert.match(c.detail, /study tools/); }
  assert.equal(st(qc, Q.CHECKS.HU_EXPLOITABILITY), 'NOT RUN'); assert.equal(st(qc, Q.CHECKS.MULTIWAY_DEVIATION_GAIN), 'NOT RUN');
  assert.match(qc.checks.find((c) => c.id === Q.CHECKS.RANGE_FALLBACK).detail, /no linked range/);
  assert.deepEqual(qc.classification, Q.classify({ source: 'native', checks: qc.checks }), 'the class is quality.cjs classify of these checks');
  assert.ok(Q.RESULT_CLASSES.includes(qc.classification.resultClass));
});

test('M6.5 C quality: oneRunChecks failures - no node, a uniform row, an unvisited node, a stage range over the fallback limit', () => {
  const none = L.oneRunChecks({ kind: 'mccfr', nodeOut: null, evOut: null, evWhy: 'the EV was not run', potBB: 2, stages: [], rootStreet: 'preflop' });
  assert.equal(st(none, Q.CHECKS.ROW_TRAINED), 'NOT RUN'); assert.equal(st(none, Q.CHECKS.EV_CI95), 'NOT RUN');
  assert.equal(none.checks.find((c) => c.id === Q.CHECKS.EV_CI95).detail, 'the EV was not run');
  assert.match(none.checks.find((c) => c.id === Q.CHECKS.RANGE_FALLBACK).detail, /preflop root/);
  assert.equal(none.classification.resultClass, 'insufficiently-trained', 'a required check NOT RUN');
  const node = read('akq-node-1.json'), uni = JSON.parse(JSON.stringify(node)); uni.hands.items[0].average = [0.5, 0.5];
  assert.equal(st(L.oneRunChecks({ kind: 'mccfr', nodeOut: uni, heroRangeIndex: 0, potBB: 20, stages: [] }), Q.CHECKS.ROW_TRAINED), 'FAIL');
  const unv = JSON.parse(JSON.stringify(node)); unv.node.visited = false;
  const qv = L.oneRunChecks({ kind: 'mccfr', nodeOut: unv, heroRangeIndex: 0, potBB: 20, stages: [] });
  assert.equal(st(qv, Q.CHECKS.VISITS), 'FAIL'); assert.equal(qv.classification.resultClass, 'insufficiently-trained');
  const stages = [{ index: 0, rangeMasses: { 3: 100, 5: 80 }, rangeFallbackShare: { 3: 0.1, 5: 0.4 } }];
  const qr = L.oneRunChecks({ kind: 'mccfr', nodeOut: node, heroRangeIndex: 0, potBB: 20, stages, rootStreet: 'flop' });
  assert.equal(st(qr, Q.CHECKS.RANGE_FALLBACK), 'FAIL');
  assert.deepEqual(qr.checks.find((c) => c.id === Q.CHECKS.RANGE_FALLBACK), Q.checkRangeFallback([{ mass: 100, uniformMass: 10, stage: 0, seat: 3 }, { mass: 80, uniformMass: 32, stage: 0, seat: 5 }]));
});

test('M6.5 C quality: attachQuality, the qualityGate option (default enforce), package T thresholds unchanged', () => {
  assert.equal(L.DEFAULTS.qualityGate, 'enforce', 'design 0.3 item 2: a failed quality check makes the result insufficiently-trained');
  assert.equal(L.normaliseLinked({}).linked.qualityGate, 'enforce');
  assert.equal(L.normaliseLinked({ qualityGate: 'record' }).linked.qualityGate, 'record');
  const bad = L.normaliseLinked({ qualityGate: 'strict' }); assert.equal(bad.ok, false); assert.ok(bad.problems.some((p) => /qualityGate/.test(p)));
  assert.equal(L.THRESHOLDS.RANGE_FALLBACK_MAX, 0.25); assert.equal(L.THRESHOLDS.HU_EXPLOITABILITY_MAX_PCT, 1.0);
  const qc = L.oneRunChecks({ kind: 'mccfr', nodeOut: read('akq-node-1.json'), heroRangeIndex: 0, potBB: 20, stages: [] });
  const q = L.attachQuality({ visited: true }, qc);
  assert.equal(q.gate, undefined); assert.equal(L.attachQuality({}, qc, 'record').gate, 'record');
  assert.equal(q.visited, true); assert.equal(q.checks, qc.checks); assert.equal(q.qualityClass, qc.classification.resultClass);
  assert.deepEqual(Object.keys(q.qualityClassification), ['rule', 'reasons', 'failed', 'notRun']);
  assert.equal(L.attachQuality(null, qc), null); const same = { a: 1 }; assert.equal(L.attachQuality(same, null), same);
});

test('M6.5 C quality: fake heads-up DCFR result carries the checks and class; record and enforce agree when nothing fails', { skip: NO_SH }, async () => {
  const prog = path.join(ROOT, 'tests/fixtures/m65/fake-engines/fake-hu.sh'), rec = record('bb-vs-co-2.5');
  for (const gate of ['record', 'enforce']) {
    const w = world(prog);
    try {
      const r = await w.run(rec, 12, { rootStreet: 'river', rootRanges: 'uniform', hu: { maxIter: 200, targetPct: 0.5 }, qualityGate: gate, limits: { threads: 1, memMiB: 1024, evSamples: 2000 } });
      assert.equal(R.validate(r).ok, true); assert.equal(r.resultClass, 'approximate'); assert.equal(r.gtoClaim, false); assert.equal(r.accuracyVerified, false);
      const q = r.coverage.quality;
      assert.deepEqual(q.checks.map((c) => c.id).sort(), Object.values(Q.CHECKS).slice().sort());
      assert.equal(q.checks.find((c) => c.id === Q.CHECKS.HU_EXPLOITABILITY).status, 'PASS');
      assert.equal(q.checks.find((c) => c.id === Q.CHECKS.HU_EXPLOITABILITY).measured, 0.383619, 'the recorded DCFR exploitability (% of the pot)');
      assert.equal(q.checks.find((c) => c.id === Q.CHECKS.EV_CI95).measured, 0);
      assert.equal(q.qualityClass, 'approximate'); assert.ok(!r.coverage.warnings.some((x) => x.code === 'quality-check-failed'));
      assert.equal(r.request.linked.qualityGate, gate);
    } finally { w.done(); }
  }
});

test('M6.5 C quality: REAL 5.36 preflop at 20,000 deals: a failed one-run check is a warning under record and withholds the result under enforce', { skip: NO36, timeout: 600000 }, async () => {
  // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md) Q-2: evTwoStage false added. This test
  // is about the gate on a failed ONE-RUN check; with the 6.6 default (two-stage EV) the needed ~1.3 M samples fit the 5.36 cap and an
  // independent second run can pass ev-ci95 (measured with the 5.37 WIP build: 0.0422 vs 0.046 bb). The two-stage path is tested in
  // tests/ev-two-stage-0370m66.test.cjs.
  const rec = record('first-in-CO'), o = { source: 'native', evTwoStage: false, budgets: { preflop: 20000 }, limits: { threads: 1, memMiB: 1024, evSamples: 2000, evSeed: 7 } };
  const w = world(M36, process.env.EIGHTMAX_M65_MWCLI_SHA256);
  try {
    const a = await w.run(rec, 4, Object.assign({}, o, { qualityGate: 'record' }));
    assert.equal(R.validate(a).ok, true);
    const q = a.coverage.quality, failed = q.checks.filter((c) => c.status === 'FAIL').map((c) => c.id);
    assert.deepEqual(q.checks.map((c) => c.id).sort(), Object.values(Q.CHECKS).slice().sort());
    assert.ok(failed.includes(Q.CHECKS.EV_CI95), 'the 20,000-deal sampled EV (2000 samples) is wider than 2 % of the pot (measured on 5.36: 1.099 vs 0.046 bb): ' + JSON.stringify(failed));
    assert.equal(a.resultClass, 'approximate', 'record keeps the package T class'); assert.ok(a.actions.length > 0);
    assert.ok(a.coverage.warnings.some((x) => x.code === 'quality-check-failed' && failed.every((id) => x.message.includes(id))));
    assert.equal(q.qualityClass, 'insufficiently-trained');
    for (const b of [await w.run(rec, 4, Object.assign({}, o, { qualityGate: 'enforce' })), await w.run(rec, 4, o)]) {   // enforce, and the default
      assert.equal(R.validate(b).ok, true); assert.equal(b.resultClass, 'insufficiently-trained'); assert.deepEqual(b.actions, []);
      assert.ok(b.source.detail && b.source.detail.withheld && b.source.detail.withheld.actions.length === a.actions.length, 'the numbers are kept only as withheld detail');
      assert.equal(b.request.linked.qualityGate, 'enforce');
    }
  } finally { w.done(); }
});

test('M6.5 C quality: an ICM --ev output (payout units) makes ev-ci95 NOT RUN, never judged against the bb threshold (C-R1)', () => {
  const fx = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/m65/coverage/ev-icm-C-t6-10bb-facing-jam.json'), 'utf8')), ev = fx.evOutput;
  assert.equal(ev.utility.model, 'icm'); assert.equal(ev.utility.unit, 'payout units'); assert.equal(ev.status, 'completed');
  const node = read('akq-node-1.json');
  const qc = L.oneRunChecks({ kind: 'mccfr', nodeOut: node, heroRangeIndex: 0, evOut: ev, potBB: fx.potBB, utility: 'icm', stages: [], rootStreet: 'preflop' });
  const c = qc.checks.find((x) => x.id === Q.CHECKS.EV_CI95);
  assert.equal(c.status, 'NOT RUN'); assert.equal(c.measured, null); assert.equal(c.threshold, null); assert.match(c.detail, /utility icm \(unit payout units\)/);
  assert.deepEqual(qc.checks.find((x) => x.id === Q.CHECKS.CONTINUATION_FALLBACK), Q.checkContinuationFallback(ev), 'the fallback share has no unit: still checked');
  // what the check said before the fix: the payout-unit half width against 2 % of the pot in bb
  assert.equal(Q.checkEvCi95({ ev }, fx.potBB).status, 'FAIL');
  // the utility named by the caller alone (an output without a utility block) is enough; a chip output is still checked
  const bare = JSON.parse(JSON.stringify(ev)); delete bare.utility;
  assert.equal(L.oneRunChecks({ kind: 'mccfr', nodeOut: node, heroRangeIndex: 0, evOut: bare, potBB: fx.potBB, utility: 'icm', stages: [] }).checks.find((x) => x.id === Q.CHECKS.EV_CI95).status, 'NOT RUN');
  const chip = read('mw3-ev-root-sampled.json');
  assert.deepEqual(L.oneRunChecks({ kind: 'mccfr', nodeOut: node, heroRangeIndex: 0, evOut: chip, potBB: 15, utility: 'chip', stages: [] }).checks.find((x) => x.id === Q.CHECKS.EV_CI95), Q.checkEvCi95({ ev: chip }, 15));
});

test('M6.5 C quality: fake DCFR result whose double-precision exploitability fails the check - record keeps approximate, enforce and the default withhold (C-R10)', { skip: NO_SH }, async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'm65-lq-hu-')), fe = path.join(tmp, 'fake-engines'), hf = path.join(tmp, 'hu-fake');
  fs.mkdirSync(fe); fs.cpSync(path.join(ROOT, 'tests/fixtures/m65/hu-fake'), hf, { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'tests/fixtures/m65/fake-engines/fake-hu.sh'), path.join(fe, 'fake-hu.sh')); fs.chmodSync(path.join(fe, 'fake-hu.sh'), 0o755);
  const c64 = JSON.parse(fs.readFileSync(path.join(hf, 'hu-check64.out'), 'utf8')); c64.double.pct = 1.5;   // tampered: above HU_EXPLOITABILITY_MAX_PCT_POT (1 %)
  fs.writeFileSync(path.join(hf, 'hu-check64.out'), JSON.stringify(c64) + '\n');
  const rec = record('bb-vs-co-2.5'), o = { rootStreet: 'river', rootRanges: 'uniform', hu: { maxIter: 200, targetPct: 0.5 }, limits: { threads: 1, memMiB: 1024, evSamples: 2000 } };
  try {
    const out = {};
    for (const gate of ['record', 'enforce', null]) {
      const w = world(path.join(fe, 'fake-hu.sh'));
      try { out[gate] = await w.run(rec, 12, gate ? Object.assign({ qualityGate: gate }, o) : o); } finally { w.done(); }
      assert.equal(R.validate(out[gate]).ok, true);
    }
    const a = out.record, hx = a.coverage.quality.checks.find((c) => c.id === Q.CHECKS.HU_EXPLOITABILITY);
    assert.equal(hx.status, 'FAIL'); assert.equal(hx.measured, 1.5); assert.equal(a.coverage.quality.qualityClass, 'insufficiently-trained');
    assert.equal(a.resultClass, 'approximate', 'the package T rule reads the float exploitability 0.383619 % only'); assert.ok(a.actions.length > 0);
    assert.ok(a.coverage.warnings.some((x) => x.code === 'quality-check-failed' && /hu-exploitability/.test(x.message)));
    for (const b of [out.enforce, out[null]]) {
      assert.equal(b.resultClass, 'insufficiently-trained'); assert.deepEqual(b.actions, []); assert.equal(b.route, 'hu-dcfr');
      assert.match(b.errors[0].message, /quality check failed \(analysis\/quality\.cjs\): hu-exploitability \(measured 1\.5, threshold 1/);
      assert.equal(b.source.detail.withheld.actions.length, a.actions.length); assert.equal(b.coverage.quality.gate, 'enforce');
    }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('M6.5 C quality: fake multiway postflop chain (recorded 5.36 outputs) with a failing ev-ci95 - record vs enforce vs the default (C-R10)', { skip: NO_SH }, async () => {
  const prog = path.join(ROOT, 'tests/fixtures/m65/fake-engines/fake-mw-chain.sh'), rec = record('first-in-CO');
  const o = { budgets: { preflop: 20000, flop: 20000, turn: 20000, river: 20000 }, limits: { threads: 1, memMiB: 1024, evSamples: 2000, evSeed: 7 } };
  const out = {};
  for (const gate of ['record', 'enforce', null]) {
    const w = world(prog);
    try { out[gate] = await w.run(rec, 8, gate ? Object.assign({ qualityGate: gate }, o) : o); } finally { w.done(); }
    assert.equal(R.validate(out[gate]).ok, true, JSON.stringify(R.validate(out[gate]).problems)); assert.equal(out[gate].route, 'mw-mccfr-postflop'); assert.equal(out[gate].rootStreet, 'flop');
    assert.equal(out[gate].linked.stages.length, 2);
  }
  const a = out.record, q = a.coverage.quality, ev = q.checks.find((c) => c.id === Q.CHECKS.EV_CI95);
  assert.equal(ev.status, 'FAIL'); assert.equal(ev.measured, 1.0011278663484662, 'the recorded sampled EV half width (bb)'); assert.equal(ev.threshold, 0.166, '2 % of the 8.3 bb flop pot');
  assert.deepEqual(q.checks.filter((c) => c.status === 'FAIL').map((c) => c.id), [Q.CHECKS.EV_CI95]);
  assert.equal(q.checks.find((c) => c.id === Q.CHECKS.RANGE_FALLBACK).status, 'PASS');
  assert.equal(a.resultClass, 'approximate'); assert.equal(q.qualityClass, 'insufficiently-trained'); assert.equal(q.gate, 'record'); assert.ok(a.actions.length > 0);
  assert.ok(a.coverage.warnings.some((x) => x.code === 'quality-check-failed' && /ev-ci95/.test(x.message)));
  for (const b of [out.enforce, out[null]]) {
    assert.equal(b.resultClass, 'insufficiently-trained'); assert.equal(b.source.kind, 'none'); assert.deepEqual(b.actions, []);
    assert.match(b.errors[0].message, /quality check failed \(analysis\/quality\.cjs\): ev-ci95 \(measured 1\.001128, threshold 0\.166 bb\)/);
    assert.equal(b.source.detail.withheld.actions.length, a.actions.length); assert.equal(b.coverage.quality.gate, 'enforce');
    assert.ok(!b.coverage.warnings.some((x) => x.code === 'quality-check-failed'));
    assert.deepEqual(b.linked.stages.map((s) => s.stateSha256), a.linked.stages.map((s) => s.stateSha256), 'the same trainings');
  }
});
