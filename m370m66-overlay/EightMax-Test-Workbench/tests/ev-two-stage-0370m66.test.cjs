'use strict';
// EightMax Test Workbench 0.37.0 Milestone 6.6 (package Q, design section 3.2 items 1, 2 and 4): two-stage EV, the EV policy and the
// per-action fallback contribution (analysis/ev-two-stage-0370m66.cjs; analysis/linked-analyzer.cjs, analysis/analyzer.cjs; the report and
// panel rows of src/solver-analysis-report-0370m65.js).
//  - sizing, seeds, time cap, capabilities and policy choice (pure functions);
//  - runEvStages with a STUB runEv: every decision (not needed, second run judged alone, capped by the engine maximum, capped by the
//    time budget, second run failed, second run partial, EV not in bb, switched off, stage 1 incomplete); the runs are never pooled;
//  - the linked analyzer with the FAKE engine tests/fixtures/m65/fake-engines/fake-ev-537.sh (Linux; a replay of the recorded 5.36 chain
//    whose --ev is synthesised): profile 5.37 (averageThenCurrent, second run PASS), the 5.37 sample cap below the needed N (ev-ci95 FAIL
//    with the needed N), a failed second run (stage-1 FAIL stands), profile 5.36 (auto = average, the 2,000,000 cap) and an explicit
//    averageThenCurrent on 5.36 (refused engine-feature-missing before any engine run); evTwoStage false = the 6.5 one-run EV;
//  - fallbackByAction in the result, the offline HTML report and the panel rows (the panel uses the same row builders);
//  - a short REAL check with the 5.37 mwcli when EIGHTMAX_M66_MWCLI_537 names one whose --capabilities lists averageThenCurrent
//    (2 threads, small budgets); skipped otherwise.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');

const ROOT = path.resolve(__dirname, '..');
const ET = require('../analysis/ev-two-stage-0370m66.cjs'), Q = require('../analysis/quality.cjs'), L = require('../analysis/linked-analyzer.cjs');
const A = require('../analysis/analyzer.cjs'), EM = require('../analysis/engine-manager.cjs'), REC = require('../tools/record-hands-0370m64.cjs');
const R = require('../src/solver-analysis-result.js'), REP = require('../src/solver-analysis-report-0370m65.js');
const SCEN = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/m64/translate/scenarios.json'), 'utf8')).scenarios;
const TEMPLATE = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/m65/mw-chain/evo-f09fb7f1a497b4c3-8ebb673853c99184.out'), 'utf8'));
const FAKE = path.join(ROOT, 'tests/fixtures/m65/fake-engines/fake-ev-537.sh');
const NO_SH = process.platform !== 'linux' ? 'the fake engine is a /bin/sh wrapper (Linux CI)' : false;
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const record = (name) => { const s = SCEN.find((x) => x.name === name); return REC.runScenario(Object.assign({ label: s.name }, s.script)).record; };
const clone = (x) => JSON.parse(JSON.stringify(x));

// ------------------------------------------------------------------------------------------------------------- pure functions
test('M6.6 Q EV: N2 = ceil(N1 (h/t)^2 x 1.2); invalid inputs give null', () => {
  assert.equal(ET.MARGIN, 1.2);
  assert.equal(ET.neededSamples(2000, 1.0011278663484662, 0.166), Math.ceil(2000 * (1.0011278663484662 / 0.166) ** 2 * 1.2));
  assert.equal(ET.neededSamples(2000, 1.0011278663484662, 0.166), 87292);
  assert.equal(ET.neededSamples(1000, 0.2, 0.1), 4800);
  for (const bad of [[0, 1, 1], [1000, 0, 1], [1000, 1, 0], [1.5, 1, 1], [1000, NaN, 1]]) assert.equal(ET.neededSamples(...bad), null);
});

test('M6.6 Q EV: the second seed - no block stream starts where a stage-1 stream starts; a constructed collision is detected', () => {
  const s = ET.secondSeed(7, 2000, 87292);
  assert.deepEqual(s, { seed: 8, offset: 1, disjoint: true });
  assert.equal(ET.streamsDisjoint(7, 2000, 8, 87292), true);
  // same role, s2 = s1 ^ P(0) ^ P(1): block 0 of run 1 equals block 1 of run 2 (deriveSeed of mw_es.hpp)
  const P = (i) => Math.imul(i + 1, 0x9e3779b1) >>> 0, s2 = (7 ^ P(0) ^ P(1)) >>> 0;
  assert.equal(ET.streamsDisjoint(7, 2000, s2, 2000), false);
  assert.equal(ET.streamsDisjoint(7, 256, s2, 256), true, 'one block each: block 1 is not drawn');
  for (const s1 of [0, 1, 12345, 4294967295]) { const r = ET.secondSeed(s1, 20000, 2000000); assert.equal(r.disjoint, true); assert.ok(ET.streamsDisjoint(s1, 20000, r.seed, 2000000)); }
});

test('M6.6 Q EV: streamOverlap - Weyl distances of block-stream starts (exact, equals a brute-force count); the counts of review M3', () => {
  assert.equal(Math.imul(ET.WEYL_INC, ET.WEYL_INV) >>> 0, 1, 'WEYL_INV is the inverse of 0x6d2b79f5 mod 2^32');
  // brute force on small runs: every pair of streams of different runs, cyclic distance (start2 - start1) x WEYL_INV mod 2^32
  const brute = (runs, L) => {
    const st = runs.map((r) => Array.from(ET.blockStarts(r.seed, r.samples, r.hand)));
    const cnt = L.map(() => 0); let eq = 0, min = null;
    for (let i = 0; i < st.length; i++) for (let j = i + 1; j < st.length; j++) for (const x of st[i]) for (const y of st[j]) {
      const k = Number((BigInt((y - x) >>> 0) * BigInt(ET.WEYL_INV)) % 4294967296n), d = Math.min(k, 4294967296 - k);
      if (d === 0) eq++; L.forEach((w, q) => { if (d < w) cnt[q]++; }); if (min === null || d < min) min = d;
    }
    return { cnt, eq, min };
  };
  const P = (i) => Math.imul(i + 1, 0x9e3779b1) >>> 0;
  for (const runs of [[{ seed: 7, samples: 20000, hand: 3 }, { seed: 8, samples: 60000, hand: 3 }], [{ seed: 1, samples: 5000, hand: 0 }, { seed: 99, samples: 7000, hand: 0 }, { seed: 12345, samples: 3000, hand: 0 }],
    [{ seed: 7, samples: 2000, hand: 0 }, { seed: (7 ^ P(0) ^ P(1)) >>> 0, samples: 2000, hand: 0 }]]) {
    const W = [1000, 1e6, 1e8], o = ET.streamOverlap(runs, W), b = brute(runs, W);
    assert.equal(o.available, true); assert.deepEqual(W.map((w) => o.crossRunWithin[w]), b.cnt); assert.equal(o.equalStarts, b.eq); assert.equal(o.minCrossDistance, b.min);
  }
  assert.equal(ET.streamOverlap([{ seed: 7, samples: 2000, hand: 0 }, { seed: (7 ^ P(0) ^ P(1)) >>> 0, samples: 2000, hand: 0 }]).equalStarts > 0, true, 'a shared stream is an equal start');
  // the review's counts (seed 7, hand 0, s2 = secondSeed): distinct starts, but shifted windows overlap
  const a = ET.streamOverlap([{ seed: 7, samples: 200000, hand: 0 }, { seed: ET.secondSeed(7, 200000, 1329320).seed, samples: 1329320, hand: 0 }]);
  assert.equal(a.equalStarts, 0); assert.equal(a.crossRunPairs, 16243704); assert.deepEqual(a.windows.map((w) => a.crossRunWithin[w]), [12, 86, 721]);
  const b = ET.streamOverlap([{ seed: 7, samples: 2000, hand: 0 }, { seed: ET.secondSeed(7, 2000, 1329320).seed, samples: 1329320, hand: 0 }]);
  assert.deepEqual(b.windows.map((w) => b.crossRunWithin[w]), [0, 2, 4]);
  assert.equal(ET.streamOverlap([{ seed: 7, samples: 2000 }]).available, false, 'a run without a hand index');
});

test('M6.6 Q EV stages: the stage-2 record carries the stream overlap; no time left -> capped by the time budget (review m1); no disjoint seed -> warning (review m8)', async () => {
  const { res } = await stages((req, i) => ok(evOut(req.samples, req.seed, i === 1 ? 0.5 : 0.15)));
  const so = res.twoStage.streamOverlap; assert.equal(so.available, true); assert.equal(so.runs, 2); assert.equal(so.equalStarts, 0);
  assert.deepEqual(res.runs.map((r) => r.hand), [0, 0]);
  // remaining time <= 5 s: budget 0 -> capped, capBy time-budget, the engine maximum is not taken as the cap; no second run
  const z = await stages((req) => ok(evOut(req.samples, req.seed, 0.5)), { remainingMs: () => 4000 });
  assert.equal(z.calls.length, 1); assert.equal(z.res.twoStage.decision, 'capped'); assert.equal(z.res.twoStage.capBy, 'time-budget'); assert.equal(z.res.twoStage.cap, 0); assert.equal(z.res.twoStage.timeCapSamples, 0);
  // secondSeed that finds no disjoint seed (recorded) -> ev-second-seed-shared
  const fake = { twoStage: Object.assign({}, res.twoStage, { streamsDisjoint: false }), runs: res.runs };
  const w = ET.stageWarnings(fake).map((x) => x.code); assert.deepEqual(w, ['ev-second-run', 'ev-second-seed-shared']); assert.ok(Object.keys(R.WARNING_CODES).includes('ev-second-seed-shared'));
  assert.deepEqual(ET.stageWarnings(res).map((x) => x.code), ['ev-second-run']);
});

test('M6.6 Q EV: time cap from the stage-1 work time; options; capabilities fallback (5.36) and 5.37 listing; policy choice', () => {
  const tc = ET.timeCap(2000, 1000, 800, 600000);
  assert.equal(tc.perSampleMs, 0.4); assert.equal(tc.overheadMs, 200); assert.equal(tc.maxSamples, Math.floor((600000 / 1.25 - 200) / 0.4));
  assert.match(ET.timeCap(2000, 1000, null, 600000).basis, /wall time/); assert.equal(ET.timeCap(2000, 1000, null, 600000).maxSamples, Math.floor((600000 / 1.25) / 0.5));
  assert.equal(ET.timeCap(0, 1000, 800, 1000).maxSamples, null);
  assert.deepEqual(ET.normaliseOptions(undefined, undefined), { ok: true, problems: [], value: { enabled: true, timeBudgetMs: 600000, policy: 'auto' } });
  assert.equal(ET.normaliseOptions(false).value.enabled, false);
  assert.equal(ET.normaliseOptions({ timeBudgetMs: 120000 }).value.timeBudgetMs, 120000);
  for (const [ts, pol] of [[{ timeBudgetMs: 10 }, undefined], [{ x: 1 }, undefined], ['yes', undefined], [undefined, 'current'], [{ enabled: 1 }, undefined]]) assert.equal(ET.normaliseOptions(ts, pol).ok, false);
  const c36 = ET.evCapabilities(null);
  assert.deepEqual(c36.policies, ['average', 'current']); assert.equal(c36.maxSamples, 2000000); assert.match(c36.maxSamplesSource, /not listed/);
  const c37 = ET.evCapabilities({ format: 'eightmax-solver-capabilities', features: { evPolicies: ['average', 'current', 'averageThenCurrent'], evMaxSamples: 64000000 } });
  assert.equal(c37.maxSamples, 64000000); assert.equal(c37.policiesSource, 'capabilities features.evPolicies');
  assert.equal(ET.evCapabilities({ capabilities: { features: {}, limits: { evMaxSamples: 1000000 } } }).maxSamples, 1000000);
  assert.equal(ET.choosePolicy('auto', c37).policy, 'averageThenCurrent');
  assert.equal(ET.choosePolicy('auto', c36).policy, 'average'); assert.match(ET.choosePolicy('auto', c36).label, /6\.5/);
  assert.equal(ET.choosePolicy('average', c37).policy, 'average');
  const ref = ET.choosePolicy('averageThenCurrent', c36, 'EightMax 5.36');
  assert.equal(ref.ok, false); assert.equal(ref.code, 'engine-feature-missing'); assert.match(ref.message, /never emulated/);
});

// ------------------------------------------------------------------------------------------------------------- runEvStages (stub)
/** An --ev output from the recorded template with every ci95 half width = hw (bb), samples n, seed s. */
function evOut(n, seed, hw, extra) {
  const o = clone(TEMPLATE); o.seed = seed; o.samplesRequested = n;
  for (const h of o.hands) { h.samples = n; h.ci95 = h.ev.map((e) => [e - hw, e + hw]); }
  o.deadline.phasesMs.workBegin = 0; o.deadline.phasesMs.workEnd = 0.5 * n;   // 0.5 ms per sample
  return Object.assign(o, extra || {});
}
/** runEvStages with a stub engine: answers(req) -> bridge result; the clock advances 0.5 ms per sample + 100 ms per run. */
async function stages(answers, o) {
  const calls = []; let t = 0;
  const res = await ET.runEvStages(Object.assign({ request: { samples: 2000, seed: 7, policy: 'average', timeLimitMs: 600000, method: 'sampled' }, potBB: 10, heroIndex: 0,
    caps: ET.evCapabilities(null), options: {}, nowMs: () => t,
    runEv: async (req) => { calls.push(req); t += 100 + 0.5 * req.samples; return answers(req, calls.length); } }, o || {}));
  return { res, calls };
}
const ok = (out) => ({ ok: true, output: out, requestSha256: 'r' + out.seed, outputSha256: 'o' + out.seed });

test('M6.6 Q EV stages: stage 1 passes -> no second run', async () => {
  const { res, calls } = await stages((req) => ok(evOut(req.samples, req.seed, 0.1)));
  assert.equal(calls.length, 1); assert.equal(res.twoStage.decision, 'notNeeded'); assert.equal(res.twoStage.judged, 'first'); assert.equal(res.runs.length, 1); assert.equal(res.runs[0].judged, true);
  assert.equal(res.runs[0].evCi95, 'PASS'); assert.equal(res.twoStage.pooled, false);
});

test('M6.6 Q EV stages: stage 1 fails -> an independent second run with N2 samples and a disjoint seed, judged ALONE (never pooled)', async () => {
  // h1 = 0.5 bb vs t = 0.2 bb (2 % of 10 bb): N2 = ceil(2000 x 2.5^2 x 1.2) = 15000; the second run reports 0.15 bb
  const { res, calls } = await stages((req, i) => ok(evOut(req.samples, req.seed, i === 1 ? 0.5 : 0.15)));
  assert.equal(calls.length, 2); assert.equal(calls[1].samples, 15000); assert.equal(calls[1].seed, 8); assert.equal(calls[1].policy, 'average');
  assert.equal(res.twoStage.decision, 'secondRun'); assert.equal(res.twoStage.judged, 'second'); assert.equal(res.twoStage.neededSamples, 15000); assert.equal(res.twoStage.streamsDisjoint, true);
  assert.equal(res.final.output.seed, 8, 'the judged output is the second run itself');
  assert.deepEqual(res.runs.map((r) => [r.role, r.judged, r.evCi95]), [['first', false, 'FAIL'], ['second', true, 'PASS']]);
  assert.ok(Math.abs(res.runs[0].halfWidthBB - 0.5) < 1e-12 && Math.abs(res.runs[1].halfWidthBB - 0.15) < 1e-12);
  assert.equal(res.twoStage.pooled, false);
  // the judged check is quality.cjs of the second output alone
  const c = ET.annotateEvCheck(Q.checkEvCi95({ ev: res.final.output }, 10), res.twoStage);
  assert.equal(c.status, 'PASS'); assert.ok(Math.abs(c.measured - 0.15) < 1e-12); assert.match(c.method, /second EV run alone/); assert.equal(c.detail.twoStage.pooled, false);
  const w = ET.stageWarnings(res); assert.equal(w.length, 1); assert.equal(w[0].code, 'ev-second-run'); assert.ok(Object.keys(R.WARNING_CODES).includes('ev-second-run'));
  // the second run's own FAIL is judged as such (stage 1 is not consulted)
  const f = (await stages((req, i) => ok(evOut(req.samples, req.seed, i === 1 ? 0.5 : 0.25)))).res;
  assert.equal(f.twoStage.decision, 'secondRun'); assert.equal(f.runs[1].evCi95, 'FAIL'); assert.ok(Math.abs(Q.checkEvCi95({ ev: f.final.output }, 10).measured - 0.25) < 1e-12);
});

test('M6.6 Q EV stages: needed N above the engine maximum or the time budget -> no second run, FAIL with the needed N', async () => {
  const caps = Object.assign({}, ET.evCapabilities(null), { maxSamples: 10000, maxSamplesSource: 'test' });
  const e = await stages((req) => ok(evOut(req.samples, req.seed, 0.5)), { caps });
  assert.equal(e.calls.length, 1); assert.equal(e.res.twoStage.decision, 'capped'); assert.equal(e.res.twoStage.capBy, 'engine-maximum'); assert.equal(e.res.twoStage.neededSamples, 15000); assert.equal(e.res.twoStage.cap, 10000);
  const c = ET.annotateEvCheck(Q.checkEvCi95({ ev: e.res.final.output }, 10), e.res.twoStage);
  assert.equal(c.status, 'FAIL'); assert.equal(c.detail.twoStage.neededSamples, 15000); assert.match(c.method, /samples needed 15000 > cap 10000/);
  assert.equal(ET.stageWarnings(e.res)[0].code, 'ev-samples-capped'); assert.ok(Object.keys(R.WARNING_CODES).includes('ev-samples-capped'));
  // time: stage 1 = 1,100 ms wall, 1,000 ms work (0.5 ms/sample), budget 5 s: (5000/1.25 - 100) / 0.5 = 7800 samples < 15000
  const t = await stages((req) => ok(evOut(req.samples, req.seed, 0.5)), { options: { timeBudgetMs: 5000 } });
  assert.equal(t.calls.length, 1); assert.equal(t.res.twoStage.decision, 'capped'); assert.equal(t.res.twoStage.capBy, 'time-budget'); assert.equal(t.res.twoStage.timeCapSamples, 7800);
  // the analysis time that remains also caps it
  const r = await stages((req) => ok(evOut(req.samples, req.seed, 0.5)), { remainingMs: () => 10000 });
  assert.equal(r.res.twoStage.decision, 'capped'); assert.equal(r.res.twoStage.timeBudgetEffectiveMs, 5000);
});

test('M6.6 Q EV stages: a failed or partial second run -> the stage-1 FAIL stands; both runs recorded', async () => {
  const f = await stages((req, i) => (i === 1 ? ok(evOut(req.samples, req.seed, 0.5)) : { ok: false, code: 'solver-failed', message: 'boom' }));
  assert.equal(f.res.twoStage.decision, 'secondFailed'); assert.equal(f.res.twoStage.judged, 'first'); assert.equal(f.res.final.output.seed, 7);
  assert.deepEqual(f.res.runs.map((r) => [r.role, r.judged, r.ok, r.code]), [['first', true, true, null], ['second', false, false, 'solver-failed']]);
  assert.equal(ET.stageWarnings(f.res)[0].code, 'ev-second-run-failed'); assert.ok(Object.keys(R.WARNING_CODES).includes('ev-second-run-failed'));
  const p = await stages((req, i) => { const o = evOut(req.samples, req.seed, i === 1 ? 0.5 : 0.1); if (i === 2) o.hands[0].status = 'partial'; return ok(o); });
  assert.equal(p.res.twoStage.decision, 'secondFailed'); assert.equal(p.res.final.output.seed, 7, 'a partial second run is never judged, even with a narrow interval');
});

test('M6.6 Q EV stages: EV not in bb, switched off, stage 1 incomplete or refused -> no second run', async () => {
  const nb = await stages((req) => ok(evOut(req.samples, req.seed, 0.5)), { nonBb: () => 'EV utility icm' });
  assert.equal(nb.calls.length, 1); assert.equal(nb.res.twoStage.decision, 'notApplicable'); assert.equal(nb.res.runs[0].evCi95, 'NOT RUN');
  const off = await stages((req) => ok(evOut(req.samples, req.seed, 0.5)), { options: { enabled: false } });
  assert.equal(off.calls.length, 1); assert.equal(off.res.twoStage.decision, 'disabled');
  const inc = await stages((req) => { const o = evOut(req.samples, req.seed, 0.5); o.status = 'partial'; return ok(o); });
  assert.equal(inc.calls.length, 1); assert.equal(inc.res.twoStage.decision, 'incomplete');
  const ref = await stages(() => ({ ok: false, code: 'solver-failed', message: 'x' }));
  assert.equal(ref.calls.length, 1); assert.equal(ref.res.twoStage.decision, 'notApplicable'); assert.equal(ref.res.twoStage.judged, null);
});

test('M6.6 Q fallbackByAction: shares and contributions (policy average: averageShare derived; averageThenCurrent: engine shares); not available', () => {
  const h = TEMPLATE.hands[0], acts = h.fallbackShare.map((_, i) => ({ id: 'a' + i, label: 'A' + i, slot: i, frequency: [0.5, 0.2, 0.1, 0.1, 0.1][i] }));
  const f = ET.fallbackByAction(h, TEMPLATE.coverage, acts, 'average', 'first');
  assert.equal(f.available, true); assert.equal(f.actions.length, 5);
  assert.equal(f.actions[0].fallbackShare, 0.2025); assert.equal(f.actions[0].currentShare, 0); assert.equal(f.actions[0].averageShare, 1 - 0.2025); assert.match(f.actions[0].averageShareSource, /derived/);
  assert.equal(f.actions[0].contribution, 0.5 * 0.2025);
  assert.ok(Math.abs(f.nodeFallbackShare - acts.reduce((s, a, i) => s + a.frequency * h.fallbackShare[i], 0)) < 1e-15);
  assert.equal(f.maxActionFallbackShare, TEMPLATE.coverage.maxActionFallbackShare);
  assert.deepEqual(ET.currentContinuation(f), { reported: true, gating: false, policy: 'average', maxActionCurrentShare: 0, nodeCurrentShare: 0, detail: 'policy average: no current-strategy rows are used (0 by construction)' });
  const h2 = Object.assign(clone(h), { fallbackShare: [0.01, 0, 0, 0, 0], currentShare: [0.3, 0.1, 0, 0, 0], averageShare: [0.69, 0.9, 1, 1, 1] });
  const g = ET.fallbackByAction(h2, { maxActionFallbackShare: 0.01, maxActionCurrentShare: 0.3 }, acts, 'averageThenCurrent', 'second');
  assert.equal(g.actions[0].averageShareSource, 'engine'); assert.equal(g.actions[0].currentContribution, 0.5 * 0.3); assert.equal(g.maxActionCurrentShare, 0.3); assert.equal(g.evRun, 'second');
  assert.equal(ET.currentContinuation(g).gating, false);
  assert.equal(ET.fallbackByAction(null, null, acts, 'average').available, false);
});

// ------------------------------------------------------------------------------------------------------------- linked analyzer + fake engine
function world(profile, env) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'm66-ev-')), data = path.join(base, 'data'), work = path.join(base, 'work'), log = path.join(base, 'ev.log');
  fs.mkdirSync(data); fs.mkdirSync(work);
  const keys = ['FAKE_EV_NODE', 'FAKE_EV_PROFILE', 'FAKE_EV_LOG', 'FAKE_EV_MAX', 'FAKE_EV_FAIL_ABOVE', 'FAKE_EV_PARTIAL_ABOVE'], saved = {};
  for (const k of keys) { saved[k] = process.env[k]; delete process.env[k]; }
  Object.assign(process.env, { FAKE_EV_NODE: process.execPath, FAKE_EV_PROFILE: profile, FAKE_EV_LOG: log }, env || {});
  const m = EM.createManager({ root: ROOT, dataDir: data, workBase: work, env: { EIGHTMAX_M65_MWCLI: FAKE, EIGHTMAX_M65_MWCLI_SHA256: sha(fs.readFileSync(FAKE)) }, buildIdTimeoutMs: 8000, capabilitiesTimeoutMs: 8000 });
  return { run: (o) => L.analyzeLinked(record('first-in-CO'), 8, Object.assign({ qualityGate: 'record', budgets: { preflop: 20000, flop: 20000, turn: 20000, river: 20000 }, limits: { threads: 1, memMiB: 1024, evSamples: 2000, evSeed: 7 } }, o || {}), { engineManager: m, root: ROOT, workBase: work }),
    log: () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []),
    done: () => { for (const k of keys) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; } fs.rmSync(base, { recursive: true, force: true }); } };
}
const chk = (r, id) => r.coverage.quality.checks.find((c) => c.id === id);
const codes = (r) => r.coverage.warnings.map((w) => w.code);

test('M6.6 Q EV linked (fake 5.37): auto = averageThenCurrent; stage 1 FAIL -> second run 87,292 samples seed 8 PASS, judged alone; fallbackByAction everywhere', { skip: NO_SH }, async () => {
  const w = world('537');
  try {
    const r = await w.run();
    const q = r.coverage.quality;
    assert.equal(q.evPolicy.used, 'averageThenCurrent'); assert.equal(q.evPolicy.requested, 'auto'); assert.equal(q.evPolicy.source, 'capabilities features.evPolicies');
    assert.deepEqual(w.log(), [{ samples: 2000, seed: 7, policy: 'averageThenCurrent' }, { samples: 87292, seed: 8, policy: 'averageThenCurrent' }]);
    assert.equal(q.evTwoStage.decision, 'secondRun'); assert.equal(q.evTwoStage.engineMaxSamples, 64000000); assert.equal(q.evTwoStage.engineMaxSamplesSource, 'capabilities features.evMaxSamples');
    assert.equal(q.evRuns.length, 2); assert.deepEqual(q.evRuns.map((x) => x.judged), [false, true]);
    assert.equal(r.reproducibility.evRuns.length, 2); assert.equal(r.reproducibility.evRequestSha256, q.evRuns[1].requestSha256, 'the reproducibility block names the judged request');
    const c = chk(r, 'ev-ci95'); assert.equal(c.status, 'PASS'); assert.equal(c.detail.twoStage.judged, 'second');
    // fake law: 1.0011278663484662 x sqrt(2000 / 87292)
    assert.ok(Math.abs(c.measured - 1.0011278663484662 * Math.sqrt(2000 / 87292)) < 1e-12);
    assert.ok(codes(r).includes('ev-second-run'));
    // continuation-fallback stays on the TRUE fallback share with the frozen 0.25; current share reported, not gating
    assert.equal(chk(r, 'continuation-fallback').threshold, 0.25);
    assert.equal(q.fallbackByAction.available, true); assert.equal(q.fallbackByAction.policy, 'averageThenCurrent'); assert.equal(q.fallbackByAction.evRun, 'second');
    assert.equal(q.currentContinuation.gating, false); assert.ok(q.currentContinuation.maxActionCurrentShare > 0);
    assert.ok(r.actions.every((a) => typeof a.currentShare === 'number' && typeof a.averageShare === 'number'));
    assert.ok(Math.abs(q.fallbackByAction.actions[0].fallbackShare - 0.2 * 0.2025) < 1e-15);
    // report HTML and panel rows
    const fr = REP.fallbackByActionRows(r), er = REP.evRunRows(r);
    assert.equal(fr.available, true); assert.equal(fr.rows.length, r.actions.length); assert.match(fr.text, /averageThenCurrent/);
    assert.equal(er.rows.length, 2); assert.match(er.text, /never pooled/);
    const html = REP.reportHtml(REP.buildReport({ result: r }));
    assert.match(html, /Fallback by action/); assert.match(html, /EV runs/); assert.match(html, /Contribution \(frequency x fallback\)/);
    const ui = fs.readFileSync(path.join(ROOT, 'src/solver-analysis-ui-0370m65.js'), 'utf8');
    for (const id of ['sa66-fallback-text', 'sa66-fallback-by-action', 'sa66-ev-runs-text', 'sa66-ev-runs']) assert.ok(ui.includes("'" + id + "'"), 'the panel renders ' + id);
    assert.ok(/REP\.fallbackByActionRows\(r\)/.test(ui) && /REP\.evRunRows\(r\)/.test(ui), 'the panel uses the report row builders');
  } finally { w.done(); }
});

test('M6.6 Q EV linked (fake 5.37): two identical analyses give the identical STABLE result (EV run times and output hashes are measurements)', { skip: NO_SH }, async () => {
  const w = world('537');
  try {
    const a = await w.run(), b = await w.run();
    assert.equal(a.coverage.quality.evTwoStage.decision, 'secondRun');
    assert.equal(R.canonical(a, { stable: true }), R.canonical(b, { stable: true }));
    assert.deepEqual(a.reproducibility.evRequest, b.reproducibility.evRequest, 'the judged request does not depend on the elapsed time');
    assert.equal(a.reproducibility.evRequest.timeLimitMs, 600000, 'stage 2 time limit = the configured budget');
  } finally { w.done(); }
});

test('M6.6 Q EV linked (fake 5.37): the engine maximum below the needed N -> no second run, ev-ci95 FAIL records the needed N', { skip: NO_SH }, async () => {
  const w = world('537', { FAKE_EV_MAX: '50000' });
  try {
    const r = await w.run(), q = r.coverage.quality;
    assert.equal(w.log().length, 1); assert.equal(q.evTwoStage.decision, 'capped'); assert.equal(q.evTwoStage.capBy, 'engine-maximum'); assert.equal(q.evTwoStage.cap, 50000);
    const c = chk(r, 'ev-ci95'); assert.equal(c.status, 'FAIL'); assert.equal(c.detail.twoStage.neededSamples, 87292);
    assert.ok(codes(r).includes('ev-samples-capped'));
    assert.equal(r.coverage.quality.qualityClass, 'insufficiently-trained');
  } finally { w.done(); }
});

test('M6.6 Q EV linked (fake 5.37): a failed or partial second run -> the stage-1 FAIL stands', { skip: NO_SH }, async () => {
  for (const env of [{ FAKE_EV_FAIL_ABOVE: '2000' }, { FAKE_EV_PARTIAL_ABOVE: '2000' }]) {
    const w = world('537', env);
    try {
      const r = await w.run(), q = r.coverage.quality;
      assert.equal(w.log().length, 2); assert.equal(q.evTwoStage.decision, 'secondFailed'); assert.equal(q.evTwoStage.judged, 'first');
      const c = chk(r, 'ev-ci95'); assert.equal(c.status, 'FAIL'); assert.ok(Math.abs(c.measured - 1.0011278663484662) < 1e-12);
      assert.ok(codes(r).includes('ev-second-run-failed'));
      assert.equal(q.fallbackByAction.evRun, 'first');
    } finally { w.done(); }
  }
});

test('M6.6 Q EV linked (fake 5.36 profile): auto = average (labelled), cap 2,000,000; explicit averageThenCurrent refused before any engine run', { skip: NO_SH }, async () => {
  const w = world('536');
  try {
    const r = await w.run(), q = r.coverage.quality;
    assert.equal(q.evPolicy.used, 'average'); assert.match(q.evPolicy.label, /6\.5/); assert.match(q.evPolicy.engineEvPoliciesSource, /not listed/);
    assert.equal(q.evTwoStage.engineMaxSamples, 2000000); assert.equal(q.evTwoStage.decision, 'secondRun');
    assert.deepEqual(w.log(), [{ samples: 2000, seed: 7, policy: 'average' }, { samples: 87292, seed: 8, policy: 'average' }]);
    assert.equal(q.fallbackByAction.policy, 'average'); assert.equal(q.currentContinuation.maxActionCurrentShare, 0);
  } finally { w.done(); }
  const w2 = world('536');
  try {
    const r = await w2.run({ evPolicy: 'averageThenCurrent' });
    assert.equal(r.resultClass, 'unsupported'); assert.equal(r.errors[0].code, 'engine-feature-missing'); assert.match(r.errors[0].message, /averageThenCurrent/);
    assert.equal(w2.log().length, 0, 'no EV ran');
    assert.ok(r.linked === null || r.linked.stages.length === 0, 'nothing trained'); assert.match(r.errors[0].message, /Nothing was trained/);
  } finally { w2.done(); }
});

test('M6.6 Q EV linked: evTwoStage false and evPolicy average = the 6.5 one-run EV (the recorded 6.5 request bytes replay on fake-mw-chain.sh)', { skip: NO_SH }, async () => {
  const prog = path.join(ROOT, 'tests/fixtures/m65/fake-engines/fake-mw-chain.sh');
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'm66-ev65-')), data = path.join(base, 'data'), work = path.join(base, 'work');
  fs.mkdirSync(data); fs.mkdirSync(work);
  try {
    const m = EM.createManager({ root: ROOT, dataDir: data, workBase: work, env: { EIGHTMAX_M65_MWCLI: prog, EIGHTMAX_M65_MWCLI_SHA256: sha(fs.readFileSync(prog)) }, buildIdTimeoutMs: 8000, capabilitiesTimeoutMs: 8000 });
    const r = await L.analyzeLinked(record('first-in-CO'), 8, { qualityGate: 'record', evTwoStage: false, evPolicy: 'average', budgets: { preflop: 20000, flop: 20000, turn: 20000, river: 20000 }, limits: { threads: 1, memMiB: 1024, evSamples: 2000, evSeed: 7 } }, { engineManager: m, root: ROOT, workBase: work });
    const q = r.coverage.quality;
    assert.equal(q.evTwoStage.decision, 'disabled'); assert.equal(q.evRuns.length, 1); assert.equal(chk(r, 'ev-ci95').status, 'FAIL');
    assert.equal(q.fallbackByAction.available, true); assert.equal(q.fallbackByAction.policy, 'average');
    assert.equal(r.request.evStages.enabled, false);
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
});

test('M6.6 Q EV: the 6.4 request keeps its 6.5 keys unless evTwoStage / evPolicy / rng are given; invalid values refused', () => {
  const r0 = A.normaliseRequest({}); assert.equal(r0.ok, true); assert.equal('evStages' in r0.request, false); assert.equal('rng' in r0.request, false);
  assert.equal('rng' in A.translateOpts(r0.request), false);
  const r1 = A.normaliseRequest({ evTwoStage: { timeBudgetMs: 120000 }, evPolicy: 'average', rng: 5 });
  assert.deepEqual(r1.request.evStages, { enabled: true, timeBudgetMs: 120000, policy: 'average' }); assert.equal(r1.request.rng, 5); assert.equal(A.translateOpts(r1.request).rng, 5);
  for (const bad of [{ evTwoStage: 3 }, { evPolicy: 'x' }, { rng: 0 }, { rng: 1.5 }]) assert.equal(A.normaliseRequest(bad).ok, false);
  const l = L.normaliseLinked({}); assert.deepEqual(l.request.evStages, { enabled: true, timeBudgetMs: 600000, policy: 'auto' }, 'the linked analyzer: two-stage on, policy auto');
});

// ------------------------------------------------------------------------------------------------------------- real 5.37 (optional)
const M37 = process.env.EIGHTMAX_M66_MWCLI_537 ? path.resolve(process.env.EIGHTMAX_M66_MWCLI_537) : null;
function has537() {
  if (!M37 || !fs.existsSync(M37) || process.platform !== 'linux') return 'EIGHTMAX_M66_MWCLI_537 (a Linux 5.37 mwcli) not set';
  try { const c = JSON.parse(require('node:child_process').execFileSync(M37, ['--capabilities'], { timeout: 10000 }).toString()); return c.features && Array.isArray(c.features.evPolicies) && c.features.evPolicies.includes('averageThenCurrent') ? false : 'the mwcli does not list averageThenCurrent'; } catch (e) { return 'the mwcli does not answer --capabilities'; }
}
test('M6.6 Q EV REAL 5.37: the linked flop decision first-in-CO action 8 with policy auto = averageThenCurrent (2 threads, 20,000 deals per stage): shares recorded, runs never pooled', { skip: has537() }, async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'm66-ev37-')), data = path.join(base, 'data'), work = path.join(base, 'work');
  fs.mkdirSync(data); fs.mkdirSync(work);
  try {
    const m = EM.createManager({ root: ROOT, dataDir: data, workBase: work, env: { EIGHTMAX_M65_MWCLI: M37, EIGHTMAX_M65_MWCLI_SHA256: sha(fs.readFileSync(M37)) }, buildIdTimeoutMs: 8000, capabilitiesTimeoutMs: 8000 });
    const r = await L.analyzeLinked(record('first-in-CO'), 8, { qualityGate: 'record', evTwoStage: { timeBudgetMs: 120000 }, budgets: { preflop: 20000, flop: 20000, turn: 20000, river: 20000 }, limits: { threads: 2, memMiB: 2048, evSamples: 2000, evSeed: 7 } }, { engineManager: m, root: ROOT, workBase: work });
    const q = r.coverage.quality;
    assert.equal(q.evPolicy.used, 'averageThenCurrent');
    assert.ok(q.evRuns.length >= 1); assert.ok(q.evRuns.every((x) => x.policy === 'averageThenCurrent'));
    assert.equal(q.fallbackByAction.available, true); assert.equal(q.fallbackByAction.policy, 'averageThenCurrent');
    assert.ok(r.actions.every((a) => typeof a.currentShare === 'number'), 'the 5.37 engine prints currentShare per action');
    assert.equal(q.evTwoStage.pooled, false);
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
});
