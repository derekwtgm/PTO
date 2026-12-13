'use strict';
// EightMax Test Workbench 0.37.0 Milestone 6.5 (package Q, design 4): analysis/quality.cjs - every check (PASS / FAIL / NOT RUN) and
// every result-class rule (R1..R5). Real engine output shapes come from tests/fixtures/m65/reference/engine-outputs (mwcli 5.36).
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const Q = require('../analysis/quality.cjs'), A = require('../analysis/analyzer.cjs'), L = require('../analysis/linked-analyzer.cjs'), R = require('../src/solver-analysis-result.js');
const OUT = path.join(__dirname, 'fixtures', 'm65', 'reference', 'engine-outputs'), rd = (f) => JSON.parse(fs.readFileSync(path.join(OUT, f), 'utf8'));
const clone = (x) => JSON.parse(JSON.stringify(x));
const { PASS, FAIL } = Q.STATUS, NOT_RUN = Q.STATUS.NOT_RUN;

test('M6.5 Q quality: the five result classes of design 4, named constants, thresholds shared with the 6.4 and linked analyses', () => {
  assert.deepEqual(Q.RESULT_CLASSES, ['exact', 'approximate', 'precomputed', 'insufficiently-trained', 'unsupported']);
  for (const c of Q.RESULT_CLASSES) assert.ok(R.RESULT_CLASSES.includes(c), c + ' is a result class of src/solver-analysis-result.js');
  assert.deepEqual(Q.RULES.map((r) => r.resultClass), ['unsupported', 'precomputed', 'exact', 'insufficiently-trained', 'approximate']);
  assert.equal(Q.THRESHOLDS.CONTINUATION_FALLBACK_MAX, A.FALLBACK_HIGH);
  assert.equal(Q.THRESHOLDS.RANGE_FALLBACK_MAX, L.THRESHOLDS.RANGE_FALLBACK_MAX);
  assert.equal(Q.THRESHOLDS.HU_EXPLOITABILITY_MAX_PCT_POT, L.THRESHOLDS.HU_EXPLOITABILITY_MAX_PCT);
  assert.equal(Q.THRESHOLDS.EXACT_GAIN_TOL, 1e-9);
  assert.ok(Object.isFrozen(Q.THRESHOLDS) && Object.isFrozen(Q.CHECKS) && Object.isFrozen(Q.RULES));
  assert.deepEqual(Q.REQUIRED_CHECKS, ['row-trained', 'visits']);
});

test('M6.5 Q quality: statistics - Student t intervals and frequency spreads', () => {
  const s = Q.summary([1, 2, 3, 4, 5]);
  assert.equal(s.mean, 3); assert.equal(s.spread, 4); assert.ok(Math.abs(s.sd - Math.sqrt(2.5)) < 1e-15);
  assert.ok(Math.abs(s.halfWidth - (2.776 * Math.sqrt(2.5)) / Math.sqrt(5)) < 1e-12, 't(4) = 2.776');
  assert.equal(Q.t975(1), 12.706); assert.equal(Q.t975(31), 1.96); assert.equal(Q.summary([7]).halfWidth, null);
  const f = Q.frequencySpread([[0.5, 0.5], [0.4, 0.6], [0.45, 0.55]]);
  assert.equal(f.seeds, 3); assert.ok(Math.abs(f.maxSpread - 0.1) < 1e-12);
  assert.throws(() => Q.frequencySpread([[1], [0.5, 0.5]]));
});

test('M6.5 Q quality: row-trained and visits on a real --node output', () => {
  const n = rd('akq-node-1.json');
  assert.equal(Q.checkRowTrained(n, 0).status, PASS);
  const u = clone(n); u.hands.items[0].average = [0.5, 0.5]; assert.equal(Q.checkRowTrained(u, 0).status, FAIL, 'exactly uniform = the starting strategy');
  const nf = clone(n); nf.hands.items[0].key.found = false; nf.hands.items[0].row = false; assert.equal(Q.checkRowTrained(nf, 0).status, FAIL, 'no row');
  assert.equal(Q.checkRowTrained(n, 99).status, FAIL, 'hand not in the output');
  assert.equal(Q.checkRowTrained({}, 0).status, NOT_RUN);
  assert.equal(Q.checkVisits(n).status, PASS);
  const nv = clone(n); nv.node.visited = false; assert.equal(Q.checkVisits(nv).status, FAIL);
  const nc = clone(n); nc.actions[1].childVisited = false; assert.equal(Q.checkVisits(nc).status, FAIL, 'an unvisited decision child');
  assert.equal(Q.checkVisits(null).status, NOT_RUN);
});

test('M6.5 Q quality: seed stability needs MIN_SEEDS seeds; budget stability compares B with 2B', () => {
  assert.equal(Q.checkSeedStability([[0.5, 0.5], [0.52, 0.48]]).status, NOT_RUN, 'two seeds are not enough');
  const ok = Q.checkSeedStability([[0.5, 0.5], [0.52, 0.48], [0.49, 0.51]]); assert.equal(ok.status, PASS); assert.ok(Math.abs(ok.measured - 0.03) < 1e-12); assert.equal(ok.unit, 'frequency (0..1)');
  assert.equal(Q.checkSeedStability([[0.5, 0.5], [0.6, 0.4], [0.49, 0.51]]).status, FAIL);
  assert.equal(Q.checkBudgetStability([0.5, 0.5], [0.52, 0.48], { budget: 1000, budget2: 2000 }).status, PASS);
  assert.equal(Q.checkBudgetStability([0.5, 0.5], [0.6, 0.4], { budget: 1000, budget2: 2000 }).status, FAIL);
  assert.equal(Q.checkBudgetStability([0.5, 0.5], [0.5, 0.5], { budget: 1000, budget2: 3000 }).status, NOT_RUN, 'only B vs 2B');
  assert.equal(Q.checkBudgetStability(null, [1]).status, NOT_RUN);
});

test('M6.5 Q quality: EV CI95 (exact, engine sampled, over seeds), continuation and range fallback shares on real outputs', () => {
  const ex = rd('akq-ev-1-exact.json');
  const e = Q.checkEvCi95({ ev: ex }, 10); assert.equal(e.status, PASS); assert.equal(e.measured, 0); assert.match(e.method, /exact/);
  const sm = rd('mw3-ev-root-sampled.json'), s = Q.checkEvCi95({ ev: sm }, 15);
  const hw = Math.max(...sm.range.ci95.map((c) => (c[1] - c[0]) / 2));
  assert.ok(Math.abs(s.measured - hw) < 1e-12); assert.equal(s.unit, 'bb'); assert.equal(s.status, hw <= 0.3 ? PASS : FAIL, '2 % of the 15 bb pot');
  assert.equal(Q.checkEvCi95({ ev: Object.assign(clone(sm), { status: 'partial' }) }, 15).status, FAIL, 'a partial EV is never used');
  assert.equal(Q.checkEvCi95({ seedEvs: [[1, 2], [1.02, 2.02], [0.98, 1.98]] }, 10).status, PASS, "t(2) 4.303 x 0.02 / sqrt 3 = 0.05 bb <= 0.2 bb");
  assert.equal(Q.checkEvCi95({ seedEvs: [[1, 2], [3, 2.1], [-1, 1.9]] }, 10).status, FAIL);
  assert.equal(Q.checkEvCi95({ seedEvs: [[1, 2]] }, 10).status, NOT_RUN);
  assert.throws(() => Q.checkEvCi95({ ev: ex }, 0));
  assert.equal(Q.checkContinuationFallback(ex).status, PASS); assert.equal(Q.checkContinuationFallback(ex).measured, 0);
  const fb = clone(ex); fb.coverage.maxActionFallbackShare = 0.25; assert.equal(Q.checkContinuationFallback(fb).status, FAIL, '0.25 fails (the 6.4 rule: >= FALLBACK_HIGH)');
  assert.equal(Q.checkContinuationFallback({}).status, NOT_RUN);
  const rg = rd('akq-ranges-1.json');
  assert.equal(Q.rangeFallbackShare(rg.seats[0]).share, 0); assert.equal(Q.checkRangeFallback(rg.seats).status, PASS);
  const ru = clone(rg.seats[0]); ru.uniformMass = 0.3 * ru.mass; assert.equal(Q.checkRangeFallback([ru]).status, FAIL);
  const nodeLike = { hands: { items: [{ reach: 1, reachUsesUniform: true }, { reach: 3, reachUsesUniform: false }] } };
  assert.equal(Q.rangeFallbackShare(nodeLike).share, 0.25); assert.equal(Q.checkRangeFallback([nodeLike]).status, PASS, '0.25 passes (design 3: above 0.25 fails)');
  assert.equal(Q.checkRangeFallback([]).status, NOT_RUN);
});

test('M6.5 Q quality: heads-up exploitability is an exact best response in bb and % of the pot; multiway gain is a labelled lower bound', () => {
  for (const f of ['akq-gain-exact.json', 'akq-gain-exact-hu.json']) {
    const g = rd(f), x = Q.exploitabilityFromGain(g, 10);
    assert.equal(x.bb, g.exploitability); assert.ok(Math.abs(x.pctPot - g.exploitability * 10) < 1e-12); assert.equal(x.unit, 'bb'); assert.match(x.method, /^exact best response/);
    assert.ok(Math.abs(x.nashConv - (g.seats[0].gain + g.seats[1].gain)) < 1e-12);
    assert.equal(Q.checkHuExploitability(x).status, x.pctPot <= 1 ? PASS : FAIL); assert.equal(Q.checkHuExploitability(x).unit, '% of the pot');
  }
  assert.equal(Q.exploitabilityFromGain(rd('akq-gain-sampled-1.json'), 10), null, 'a sampled gain is never called exploitability');
  assert.equal(Q.checkHuExploitability(null).status, NOT_RUN);
  const big = Q.exploitabilityFromGain(Object.assign(rd('akq-gain-exact.json'), { exploitability: 0.2 }), 10); assert.equal(Q.checkHuExploitability(big).status, FAIL, '2 % of the pot');
  const dc = Q.exploitabilityFromDcfr({ exploitabilityPct: 0.4, exploitabilityChips: 0.04 }, { double: { pct: 0.41, chips: 0.041 } }, 10);
  assert.equal(dc.pctPot, 0.4); assert.equal(dc.double.pctPot, 0.41); assert.match(dc.method, /within the solved bet-size tree/); assert.equal(Q.checkHuExploitability(dc).measured, 0.41, 'the larger of float32 and double');
  const mw = rd('mw3-gain-sampled-root.json'), d = Q.deviationGains(mw, 15);
  assert.equal(d.length, 1); assert.equal(d[0].bound, 'lower bound'); assert.match(d[0].method, /lower bound/); assert.ok(Math.abs(d[0].pctPot.mean - (100 * mw.seats[0].gain.mean) / 15) < 1e-12);
  const c = Q.checkMultiwayDeviationGain(d); assert.match(c.detail.note, /does not show/); assert.equal(c.status, d[0].pctPot.ci95[0] > 1 ? FAIL : PASS);
  const hi = clone(d); hi[0].pctPot.ci95 = [1.5, 2.5]; assert.equal(Q.checkMultiwayDeviationGain(hi).status, FAIL, 'shown to be exploitable');
  assert.equal(Q.checkMultiwayDeviationGain([]).status, NOT_RUN);
  assert.equal(Q.deviationGains(rd('akq-gain-exact.json'), 10), null);
});

test('M6.5 Q quality: classify - rule R1 unsupported, R2 precomputed, R3 exact, R4 insufficiently-trained, R5 approximate', () => {
  const pass = (id) => ({ id, status: PASS }), fail = (id) => ({ id, status: FAIL }), nr = (id) => ({ id, status: NOT_RUN });
  const req = [pass('row-trained'), pass('visits')];
  // R1: a refusal code wins over everything
  assert.equal(Q.classify({ unsupported: 'unsupported-players', closedForm: true, checks: req }).resultClass, 'unsupported');
  // R2
  assert.equal(Q.classify({ source: 'precomputed', checks: [] }).resultClass, 'precomputed');
  // R3: closed form, or an exact best response with every gain within 1e-9 bb
  assert.equal(Q.classify({ closedForm: true }).resultClass, 'exact');
  assert.equal(Q.classify({ exactGains: [1e-10, -5e-10], checks: [] }).resultClass, 'exact');
  assert.notEqual(Q.classify({ exactGains: [2e-9, 0], checks: req }).resultClass, 'exact', 'a gain of 2e-9 bb is not exact');
  // R4: a required check missing or not PASS, or any check FAIL
  assert.equal(Q.classify({ source: 'native', checks: [pass('visits')] }).resultClass, 'insufficiently-trained', 'row-trained missing');
  assert.equal(Q.classify({ source: 'native', checks: [nr('row-trained'), pass('visits')] }).resultClass, 'insufficiently-trained', 'NOT RUN is never a pass');
  assert.equal(Q.classify({ source: 'native', checks: req.concat([fail('seed-stability')]) }).resultClass, 'insufficiently-trained');
  assert.deepEqual(Q.classify({ source: 'native', checks: req.concat([fail('hu-exploitability')]) }).failed, ['hu-exploitability']);
  // R5
  const ap = Q.classify({ source: 'native', checks: req.concat([pass('seed-stability'), nr('budget-stability')]) });
  assert.equal(ap.resultClass, 'approximate'); assert.deepEqual(ap.notRun, ['budget-stability']); assert.match(ap.rule, /^R5/);
  for (const c of [ap, Q.classify({ closedForm: true })]) { assert.equal(c.gtoClaim, false); assert.equal(c.accuracyVerified, false); }
});

test('M6.5 Q quality: no GTO percentage is computed or printed by the package Q files', () => {
  for (const f of ['analysis/quality.cjs', 'tools/reference-games-0370m65.cjs', 'tools/convergence-0370m65.cjs']) {
    const c = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
    assert.ok(!/gto\s*%|%\s*gto|gto\s*percent(age)?\s*[:=]|gtoPct|gtoPercent/i.test(c.replace(/No GTO percentage|no GTO percentage|a "GTO percentage"|GTO percentage anywhere/g, '')), f);
    assert.doesNotMatch(c, /gtoClaim\s*:\s*true|accuracyVerified\s*:\s*true/);
  }
});

test('M6.5 Q quality: the recorded engine outputs ran single-threaded (this round: solver threads 1)', () => {
  const found = [];
  const walk = (x, f, p) => { if (Array.isArray(x)) x.forEach((y, i) => walk(y, f, p + '[' + i + ']')); else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) {
    if ((k === 'threads' || k === 'threadBudget') && typeof v === 'number') found.push([f, p + '.' + k, v]); walk(v, f, p + '.' + k); } };
  for (const f of fs.readdirSync(OUT).filter((n) => n.endsWith('.json'))) walk(rd(f), f, '');
  assert.ok(found.length >= 8, 'thread fields present in the recorded outputs');
  assert.deepEqual(found.filter((x) => x[2] !== 1), [], 'every thread count / thread budget is 1');
});
