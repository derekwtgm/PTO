'use strict';
// EightMax Test Workbench 0.37.0 Milestone 6.6 (package Q, design section 3.2 item 3): the value-stability check (analysis/quality.cjs,
// REPORTED, NOT GATING) and tools/stability-0370m66.cjs.
//  - checkValueStability: the Student-t 95 % prediction half width over K >= 3 seeds against the FROZEN 2 % of the pot; node value and
//    every action with mean frequency >= 0.05; NOT RUN below 3 seeds; the multiway label; classify never counts a value-stability FAIL;
//    the quality thresholds are unchanged;
//  - the tool with a STUB analyzer (no engine): seed streams (action seed, deal stream, EV seed all differ per seed), the node value,
//    one row per seed, the per-decision summary (value-stability, the 6.5 seed-stability for comparison, DCFR exploitability), the report
//    and its markdown, a failed seed, the CLI argument checks (>= 3 different seeds, outputs outside the application folder).
// Real runs are long (K linked analyses per decision): they run on CI / a dedicated machine, not in this suite.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path'), os = require('node:os');

const Q = require('../analysis/quality.cjs'), ST = require('../tools/stability-0370m66.cjs'), A = require('../analysis/analyzer.cjs');

test('M6.6 Q value-stability: prediction half width over seeds vs 2 % of the pot; NOT RUN below 3 seeds; reported, never gating', () => {
  assert.equal(Q.THRESHOLDS.EV_CI95_HALF_MAX_PCT_POT, 2, 'the frozen EV threshold'); assert.equal(Q.THRESHOLDS.MIN_SEEDS, 3);
  assert.ok(Q.REPORTED_CHECKS.includes('value-stability')); assert.ok(!Q.REQUIRED_CHECKS.includes('value-stability'));
  const seeds = [{ seed: 1, nodeValue: 1.00, actions: [{ id: 'c', frequency: 0.7, ev: 1.2 }, { id: 'r', frequency: 0.3, ev: 0.5 }, { id: 'f', frequency: 0.0, ev: 0 }] },
    { seed: 2, nodeValue: 1.02, actions: [{ id: 'c', frequency: 0.72, ev: 1.21 }, { id: 'r', frequency: 0.28, ev: 0.52 }, { id: 'f', frequency: 0.0, ev: 9 }] },
    { seed: 3, nodeValue: 0.99, actions: [{ id: 'c', frequency: 0.69, ev: 1.19 }, { id: 'r', frequency: 0.31, ev: 0.49 }, { id: 'f', frequency: 0.0, ev: -9 }] }];
  const c = Q.checkValueStability({ seeds, players: 3, route: 'mw-mccfr-postflop' }, 10);
  // by hand: largest series = action r EVs 0.5, 0.52, 0.49: sd = 0.015275..., t975(2) = 4.302653, sqrt(1 + 1/3)
  const v = [0.5, 0.52, 0.49], m = v.reduce((a, b) => a + b) / 3, sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / 2);
  assert.ok(Math.abs(c.measured - Q.t975(2) * sd * Math.sqrt(4 / 3)) < 1e-12);
  assert.equal(c.threshold, 0.2); assert.equal(c.status, 'PASS'); assert.equal(c.detail.gating, false);
  assert.equal(c.detail.label, 'multiway: no uniqueness theorem; stability, not accuracy');
  assert.deepEqual(c.detail.skipped.map((x) => x.id), ['f'], 'actions below mean frequency 0.05 are not judged');
  assert.equal(c.detail.series.length, 3, 'node value + 2 actions');
  const hu = Q.checkValueStability({ seeds, players: 2, payoff: 'chip', rake: false }, 10); assert.match(hu.detail.label, /zero-sum: the game value is unique/); assert.match(hu.detail.label, /not accuracy/); assert.equal(hu.detail.zeroSum, true);
  // review m2: rake or ICM payoffs with two players are not chip zero-sum; payoff / rake not given = not established (no uniqueness claimed)
  for (const [o, re] of [[{ payoff: 'chip', rake: true }, /payoff chip, rake\): no uniqueness theorem/], [{ payoff: 'icm', rake: false }, /payoff icm, no rake\): no uniqueness theorem/], [{}, /payoff not given, rake not given\): no uniqueness theorem/]]) {
    const c2 = Q.checkValueStability(Object.assign({ seeds, players: 2 }, o), 10); assert.match(c2.detail.label, re); assert.doesNotMatch(c2.detail.label, /game value is unique/); assert.equal(c2.detail.zeroSum, false);
  }
  const wide = Q.checkValueStability({ seeds: seeds.map((s, i) => Object.assign({}, s, { nodeValue: [0, 1, 2][i] })), players: 3 }, 10);
  assert.equal(wide.status, 'FAIL');
  assert.equal(Q.checkValueStability({ seeds: seeds.slice(0, 2), players: 3 }, 10).status, 'NOT RUN');
  assert.throws(() => Q.checkValueStability({ seeds }, 0), /pot/);
  // classify: a value-stability FAIL never changes the class
  const req = Q.REQUIRED_CHECKS.map((id) => ({ id, status: 'PASS' }));
  assert.equal(Q.classify({ source: 'native', checks: req.concat([wide]) }).resultClass, 'approximate');
  assert.equal(Q.classify({ source: 'native', checks: req.concat([{ id: 'seed-stability', status: 'FAIL' }]) }).resultClass, 'insufficiently-trained', 'other checks still gate as in 6.5');
});

test('M6.6 Q stability tool: seed streams, node value, players', () => {
  const a = ST.seedOptions(1), b = ST.seedOptions(2);
  assert.equal(a.rng, 1); assert.equal(b.rng, 2); assert.notEqual(a.seed, b.seed); assert.equal(a.seed % 2, 1); assert.notEqual(a.evSeed, b.evSeed);
  assert.notEqual(a.seed, 1899539349, 'not the 6.5 default action seed');
  assert.equal(a.evSeed, ST.evSeedOf(1)); assert.ok(a.evSeed >= 0 && a.evSeed <= 4294967295);
  for (const bad of [0, -1, 1.5, 2 ** 31]) assert.throws(() => ST.seedOptions(bad));
  assert.equal(A.normaliseRequest({ seed: a.seed, rng: a.rng, limits: { evSeed: a.evSeed } }).ok, true, 'the analyzer accepts the three streams');
  assert.equal(ST.nodeValueOf([{ frequency: 0.25, evBB: 2 }, { frequency: 0.75, evBB: -1 }]), -0.25);
  assert.equal(ST.nodeValueOf([{ frequency: 0, evBB: null }, { frequency: 1, evBB: 3 }]), 3, 'an action never taken needs no EV');
  assert.equal(ST.nodeValueOf([{ frequency: 0.5, evBB: null }, { frequency: 0.5, evBB: 3 }]), null);
  assert.equal(ST.playersOf({ seats: [{ status: 'folded' }, { status: 'active' }, { status: 'allin' }, { dealtIn: false }] }), 2);
});

test('M6.6 Q stability tool: the EV seeds of K seeds x 2 stages are pairwise far apart and their block streams start at no common state (review M1)', () => {
  const ET = require('../analysis/ev-two-stage-0370m66.cjs');
  // the earlier evSeed = s + 1000003 made seed s's second-run seed (evSeed + 1) equal seed s+1's first-run seed: the same streams
  const old = (s) => s + 1000003;
  assert.equal(ET.secondSeed(old(1), 20000, 87292).seed, old(2), 'the reviewed defect, reproduced');
  // now: for K = 10 seeds, first stage N1 in {2,000, 20,000 (the analyzer default), 200,000} and a second stage N2 in {87,292, 1,329,320}
  const K = 10, seeds = Array.from({ length: K }, (_, i) => i + 1);
  for (const n1 of [2000, 20000, 200000]) for (const n2 of [87292, 1329320]) {
    const runs = [];
    for (const s of seeds) { const e = ST.seedOptions(s).evSeed, sd = ET.secondSeed(e, n1, n2); assert.equal(sd.disjoint, true); runs.push({ seed: e, samples: n1, hand: 0 }, { seed: sd.seed, samples: n2, hand: 0 }); }
    // every pair of the 2K seeds differs by more than the 1,000 offsets secondSeed may try (no seed's second run lands on another's seed)
    for (let i = 0; i < runs.length; i++) for (let j = i + 1; j < runs.length; j++) {
      const d = Math.abs(runs[i].seed - runs[j].seed);
      if (Math.floor(i / 2) !== Math.floor(j / 2)) assert.ok(Math.min(d, 4294967296 - d) > 1000, 'seeds ' + runs[i].seed + ' and ' + runs[j].seed);
    }
    // the K = 3 default seeds: no two block streams of the 6 EV runs start at the same state (every pair of runs checked)
    const three = runs.slice(0, 6);
    for (let i = 0; i < three.length; i++) for (let j = i + 1; j < three.length; j++) assert.ok(ET.streamsDisjoint(three[i].seed, three[i].samples, three[j].seed, three[j].samples), n1 + '/' + n2 + ' runs ' + i + ', ' + j);
    assert.equal(ET.streamOverlap(three).equalStarts, 0);
  }
});

/** A stub analyzer: per seed (rng) a result with the given node EVs; the request options are recorded. */
function stub(evsBySeed, extra) {
  const calls = [];
  const analyze = async (rec, k, opts) => {
    calls.push(opts);
    const e = evsBySeed[opts.rng];
    if (e === 'fail') return { resultClass: 'unsupported', errors: [{ code: 'solver-failed' }], actions: [] };
    return Object.assign({ resultClass: 'approximate', route: 'mw-mccfr-postflop', node: { pot: 10 },
      actions: [{ id: 'check', frequency: e[0], evBB: e[1] }, { id: 'bet', frequency: 1 - e[0], evBB: e[2] }],
      coverage: { quality: { qualityClass: 'approximate', maxFallbackShare: 0.01, evPolicy: { used: 'average' }, evTwoStage: { decision: 'notNeeded', judged: 'first' },
        evRuns: [{ role: 'first', judged: true, seed: opts.limits.evSeed, samplesRequested: 20000, hand: 5 }],
        checks: [{ id: 'ev-ci95', status: 'PASS', measured: 0.1, threshold: 0.2 }, { id: 'hu-exploitability', status: 'NOT RUN' }] } } }, extra || {});
  };
  return { analyze, calls };
}

test('M6.6 Q stability tool: runStability with a stub analyzer - one run per seed, value-stability + the 6.5 seed-stability, report', async () => {
  const s = stub({ 1: [0.6, 1.0, 0.5], 2: [0.62, 1.01, 0.52], 3: [0.59, 0.99, 0.49] });
  const res = await ST.runStability({ analyze: s.analyze, decisions: [{ id: 'd1', record: {}, actionIndex: 4, payoff: 'chip', players: 3 }], seeds: [1, 2, 3], options: { limits: { threads: 2 }, evTwoStage: true } });
  assert.equal(s.calls.length, 3);
  assert.deepEqual(s.calls.map((c) => [c.rng, c.seed, c.limits.evSeed, c.limits.threads, c.qualityGate, c.payoff]), [1, 2, 3].map((x) => { const o = ST.seedOptions(x); return [x, o.seed, o.evSeed, 2, 'record', 'chip']; }));
  assert.equal(res.rows.length, 3); assert.ok(Math.abs(res.rows[0].nodeValue - (0.6 * 1.0 + 0.4 * 0.5)) < 1e-15);
  const d = res.decisions[0];
  assert.equal(d.seedsOk, 3); assert.equal(d.potBB, 10); assert.equal(d.valueStability.id, 'value-stability'); assert.equal(d.valueStability.detail.gating, false);
  assert.equal(d.valueStability.threshold, 0.2); assert.match(d.valueStability.detail.label, /multiway/);
  assert.equal(d.seedStability65.id, 'seed-stability'); assert.ok(Math.abs(d.seedStability65.measured - 0.03) < 1e-12, 'max - min frequency');
  const rep = ST.buildReport(res, { seeds: [1, 2, 3], run: { budget: 1000 } });
  assert.equal(rep.format, 'eightmax-value-stability'); assert.equal(rep.gtoClaim, false); assert.equal(rep.accuracyVerified, false); assert.equal(rep.gating, false);
  assert.equal(rep.tally.decisions, 1); assert.equal(rep.tally.valueStabilityPass + rep.tally.valueStabilityFail, 1); assert.equal(rep.tally.multiway, 1);
  // review M1: every EV run of every seed is checked for shared streams
  assert.equal(d.evStreams.available, true); assert.equal(d.evStreams.runs.length, 3); assert.equal(d.evStreams.distinctSeeds, true); assert.equal(d.evStreams.equalStarts, 0);
  assert.deepEqual(d.evStreams.runs.map((x) => x.seed), [1, 2, 3].map((x) => ST.seedOptions(x).evSeed));
  const md = ST.renderMarkdown(rep); assert.match(md, /REPORTED, NOT GATING/); assert.match(md, /`d1`/); assert.doesNotMatch(md, /GTO %|GTO percentage:/);
});

test('M6.6 Q stability tool: a failed seed is recorded and left out; DCFR exploitability per seed; too few seeds refused', async () => {
  const s = stub({ 1: [0.5, 1, 0], 2: 'fail', 3: [0.5, 1, 0] });
  const res = await ST.runStability({ analyze: s.analyze, decisions: [{ id: 'd', record: {}, actionIndex: 1, players: 2 }], seeds: [1, 2, 3] });
  const d = res.decisions[0];
  assert.equal(d.seedsOk, 2); assert.deepEqual(d.failedSeeds, [{ seed: 2, code: 'solver-failed' }]); assert.equal(d.valueStability.status, 'NOT RUN', 'two seeds are not enough');
  // heads-up DCFR (review M2): with rootRanges linked the root ranges come from SEEDED upstream MCCFR stages, so the K solves differ
  // (here the stub's values differ per seed) and the note says so; only with given / uniform ranges do the K runs repeat one solve
  const withX = (evs, mode) => { const h = stub(evs, { route: 'hu-dcfr', linked: { mode, stages: mode === 'linked' ? [{}, {}] : [{}] } });
    return async (r, k, o) => { const x = await h.analyze(r, k, o); x.coverage.quality.evRuns = []; x.coverage.quality.checks[1] = { id: 'hu-exploitability', status: 'PASS', measured: 0.3, threshold: 0.5 }; return x; }; };
  const rl = await ST.runStability({ analyze: withX({ 1: [0.5, 1, 0], 2: [0.52, 1.05, 0.01], 3: [0.49, 0.97, -0.01] }, 'linked'), decisions: [{ id: 'h', record: {}, actionIndex: 1, players: 2, payoff: 'chip', rake: false }], seeds: [1, 2, 3] });
  const hl = rl.decisions[0];
  assert.deepEqual(hl.huExploitability.perSeedPct, [0.3, 0.3, 0.3]); assert.equal(hl.huExploitability.maxPct, 0.3); assert.deepEqual(hl.huExploitability.rootRanges, ['linked']);
  assert.match(hl.huExploitability.note, /seeded upstream MCCFR stages/); assert.doesNotMatch(hl.huExploitability.note, /by construction/);
  assert.ok(hl.valueStability.measured > 0, 'a spread from the seeded upstream stages is measured'); assert.deepEqual(rl.rows.map((r) => r.linkedStages), [2, 2, 2]);
  assert.equal(hl.evStreams.available, false, 'no EV run on the DCFR route');
  const rg = await ST.runStability({ analyze: withX({ 1: [0.5, 1, 0], 2: [0.5, 1, 0], 3: [0.5, 1, 0] }, 'given'), decisions: [{ id: 'g', record: {}, actionIndex: 1, players: 2 }], seeds: [1, 2, 3] });
  assert.equal(rg.decisions[0].valueStability.measured, 0); assert.match(rg.decisions[0].huExploitability.note, /given root ranges \(no seeded stage recorded\).*by construction/);
  const hu = stub({}).analyze;
  await assert.rejects(ST.runStability({ analyze: hu, decisions: [], seeds: [1, 2] }), /at least 3/);
  await assert.rejects(ST.runStability({ analyze: hu, decisions: [], seeds: [1, 1, 2] }), /at least 3/);
  const thrown = await ST.runStability({ analyze: async () => { throw new Error('x'); }, decisions: [{ id: 'e', record: {}, actionIndex: 0, players: 3 }], seeds: [1, 2, 3] });
  assert.equal(thrown.rows[0].ok, false); assert.equal(thrown.rows[0].code, 'tool-error');
});

test('M6.6 Q stability tool: CLI arguments', async () => {
  const out = path.join(os.tmpdir(), 'm66-stab.json');
  assert.deepEqual(ST.parseArgs(['--out', out, '--ids', 'a,b']).seeds, [1, 2, 3]);
  const o = ST.parseArgs(['--out', out, '--ids', 'a', '--seeds', '4,5,6,7', '--budget', '50000', '--threads', '2', '--no-ev-two-stage', '--ev-policy', 'average']);
  assert.deepEqual(o.seeds, [4, 5, 6, 7]); assert.equal(o.budget, 50000); assert.equal(o.threads, 2); assert.equal(o.evTwoStage, false); assert.equal(o.evPolicy, 'average');
  for (const bad of [['--ids', 'a'], ['--out', out], ['--out', out, '--ids', 'a', '--seeds', '1,2'], ['--out', out, '--ids', 'a', '--seeds', '1,1,2'], ['--out', out, '--ids', 'a', '--ev-policy', 'x'],
    ['--out', path.join(__dirname, '..', 'x.json'), '--ids', 'a'], ['--out', out, '--ids', 'a', '--bogus']]) assert.throws(() => ST.parseArgs(bad), /./, bad.join(' '));
  const err = []; assert.equal(await ST.main(['--out', out, '--ids', 'no-such-cell'], { err: (t) => err.push(t), out: () => {} }), 2); assert.match(err.join(''), /unknown cell/);
});
