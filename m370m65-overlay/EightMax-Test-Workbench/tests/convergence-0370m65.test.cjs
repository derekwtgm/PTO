'use strict';
// EightMax Test Workbench 0.37.0 Milestone 6.5 (package Q, design 4): tools/convergence-0370m65.cjs - seeds, cells, summaries (seed and
// budget stability, classes) without an engine; with a real Linux mwcli (EIGHTMAX_M65_MWCLI, else EIGHTMAX_M64_MWCLI) the reference
// games run through the engine and the engine's exact best response must equal the independent one of tools/reference-games-0370m65.cjs.
// A heads-up DCFR program with the design 7.1 verbs (EIGHTMAX_M65_HU) runs the river games through DCFR. Without them: skipped.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const CV = require('../tools/convergence-0370m65.cjs'), RG = require('../tools/reference-games-0370m65.cjs'), Q = require('../analysis/quality.cjs');
const REF = path.join(__dirname, 'fixtures', 'm65', 'reference');
const MW = process.env.EIGHTMAX_M65_MWCLI || process.env.EIGHTMAX_M64_MWCLI || '', HU = process.env.EIGHTMAX_M65_HU || '';
const usable = (p) => p && path.isAbsolute(p) && fs.existsSync(p);
const workBase = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'em-q-conv-')); fs.chmodSync(d, 0o700); return d; };

test('M6.5 Q convergence: applySeed changes only the two training streams; cells are validated', () => {
  const spec = JSON.parse(fs.readFileSync(path.join(REF, 'clairvoyance-s050.spec.json'), 'utf8')), s7 = CV.applySeed(spec, 7);
  assert.equal(s7.state.rng, 7); assert.equal(s7.actionSeed, CV.mixSeed(7)); assert.equal(s7.state.actionRng, CV.mixSeed(7)); assert.equal(CV.mixSeed(7) % 2, 1);
  const strip = (x) => { const y = JSON.parse(JSON.stringify(x)); delete y.state; delete y.actionSeed; return y; };
  assert.deepEqual(strip(s7), strip(spec)); assert.notEqual(CV.mixSeed(1), CV.mixSeed(2));
  assert.deepEqual(RG.mccfrSpec(RG.gameOf('clairvoyance-s050'), 1), spec, 'the fixture is seed 1');
  assert.throws(() => CV.applySeed(spec, 0)); assert.throws(() => CV.applySeed(spec, 1.5));
  assert.throws(() => CV.loadCell({ id: 'x', engine: 'mccfr', pot: 10, nodes: [{ path: [] }] }), /spec, budgets, seeds/);
  assert.throws(() => CV.loadCell({ id: 'x', engine: 'other', pot: 10, nodes: [{ path: [] }] }), /engine mccfr\|dcfr/);
  const doc = JSON.parse(fs.readFileSync(path.join(REF, 'convergence-cells.json'), 'utf8'));
  assert.equal(doc.format, 'eightmax-convergence-cells');
  for (const c of doc.cells) assert.equal(CV.loadCell(c, REF).id, c.id);
});

// synthetic runs: aggregate frequencies per seed and budget
function fakeRun(budget, seed, agg, extra) {
  const node = { ok: true, aggregate: agg, hands: [{ average: agg }], checks: { visits: { id: 'visits', status: 'PASS' }, rowTrained: { id: 'row-trained', status: 'PASS' } } };
  return Object.assign({ budget, seed, ok: true, nodes: [node], ranges: [], gains: [], ev: null }, extra || {});
}
test('M6.5 Q convergence: summaries - seed spread, B vs 2B, exploitability units, classes', () => {
  const cell = { id: 'c', engine: 'mccfr', pot: 10, budgets: [1000, 2000, 3000], seeds: [1, 2, 3], nodes: [{ path: [], seat: 0 }], hero: { node: 0, i: 0 } };
  cell.hero.node = 0;
  const ex = (bb) => ({ gains: [{ ok: true, method: 'exact', exploitability: { bb, pctPot: bb * 10, unit: 'bb', method: 'exact best response (mwcli --gain exact)' } }] });
  const runs = [fakeRun(1000, 1, [0.5, 0.5], ex(0.2)), fakeRun(1000, 2, [0.6, 0.4], ex(0.3)), fakeRun(1000, 3, [0.55, 0.45], ex(0.25)),
    fakeRun(2000, 1, [0.52, 0.48], ex(0.05)), fakeRun(2000, 2, [0.53, 0.47], ex(0.06)), fakeRun(2000, 3, [0.51, 0.49], ex(0.04)),
    fakeRun(3000, 1, [0.52, 0.48], ex(0.05))];
  // summariseMccfr reads hero/visits from the node objects: same references as the cell's nodes
  const s = CV.summariseMccfr(Object.assign({}, cell, { nodes: cell.nodes, hero: undefined }), runs);
  const b1 = s[0], b2 = s[1], b3 = s[2], ck = (row, id) => row.checks.find((c) => c.id === id);
  assert.ok(Math.abs(b1.nodes[0].aggregate.maxSpread - 0.1) < 1e-12); assert.equal(ck(b1, 'seed-stability').status, 'FAIL');
  assert.equal(ck(b2, 'seed-stability').status, 'PASS');
  assert.equal(ck(b1, 'budget-stability').status, 'PASS', '1000 vs 2000: |0.55 - 0.52| = 0.03'); assert.equal(ck(b2, 'budget-stability').status, 'NOT RUN', 'no 4000 run');
  assert.equal(ck(b3, 'seed-stability').status, 'NOT RUN', 'one seed');
  assert.equal(ck(b1, 'row-trained').status, 'NOT RUN', 'no hero in this cell');
  assert.equal(b1.quality.resultClass, 'insufficiently-trained');
  assert.ok(Math.abs(b1.exploitability.bb.mean - 0.25) < 1e-12); assert.match(b1.exploitability.unit, /bb and % of the starting pot/); assert.match(b1.exploitability.method, /^exact best response/);
  assert.equal(ck(b1, 'hu-exploitability').status, 'FAIL', 'worst seed 3 % of the pot'); assert.equal(ck(b2, 'hu-exploitability').status, 'PASS');
  const withHero = CV.summariseMccfr(Object.assign({}, cell, { hero: { node: 0, i: 0 } }), runs.map((r) => Object.assign(r, { nodes: r.nodes })));
  assert.equal(withHero[1].checks.find((c) => c.id === 'row-trained').status, 'PASS'); assert.equal(withHero[1].quality.resultClass, 'approximate');
  // DCFR: deterministic, seeds not applicable; I vs 2I
  const dc = { id: 'd', engine: 'dcfr', pot: 10, iterations: [10, 20], nodes: [{ path: [] }] };
  const dr = (it, strat, pct) => ({ iterations: it, ok: true, iterationsRun: it, exploitability: { bb: pct / 10, pctPot: pct, double: null, unit: 'bb', method: 'exact best response of the DCFR solver (exploitability within the solved bet-size tree)' }, nodes: [{ ok: true, strategy: strat }] });
  const ds = CV.summariseDcfr(dc, [dr(10, [0.5, 0.5], 3), dr(20, [0.52, 0.48], 0.8)]);
  assert.equal(ds[0].checks.find((c) => c.id === 'seed-stability').status, 'NOT RUN'); assert.match(ds[0].seeds, /deterministic/);
  assert.equal(ds[0].quality.resultClass, 'insufficiently-trained'); assert.equal(ds[1].quality.resultClass, 'approximate');
});

test('M6.5 Q convergence: seed and budget stability cover the hand rows (default: every reached row; opt-in: hero only, all), not only the range aggregate', () => {
  // two hands; the aggregate is identical in every seed, the hands move by 0.2 between seeds: seed-stability must FAIL at the hero hand
  const cell = { id: 'h', engine: 'mccfr', pot: 10, budgets: [1000, 2000], seeds: [1, 2, 3], nodes: [{ path: [], seat: 0 }], hero: { node: 0, i: 0 } };
  const run = (budget, seed, h0, h1) => { const r = fakeRun(budget, seed, [0.5, 0.5]); r.nodes[0].hands = [{ i: 0, cards: 'AhAd', average: h0 }, { i: 1, cards: 'KhKd', average: h1 }]; return r; };
  const runs = [run(1000, 1, [0.4, 0.6], [0.6, 0.4]), run(1000, 2, [0.5, 0.5], [0.5, 0.5]), run(1000, 3, [0.6, 0.4], [0.4, 0.6]),
    run(2000, 1, [0.5, 0.5], [0.5, 0.5]), run(2000, 2, [0.5, 0.5], [0.5, 0.5]), run(2000, 3, [0.5, 0.5], [0.5, 0.5])];
  const s = CV.summariseMccfr(cell, runs), ck = (row, id) => row.checks.find((c) => c.id === id);
  assert.equal(s[0].nodes[0].aggregate.maxSpread, 0, 'the aggregate alone is perfectly stable');
  const f = ck(s[0], 'seed-stability');
  assert.equal(f.status, 'FAIL'); assert.ok(Math.abs(f.measured - 0.2) < 1e-12); assert.equal(f.at.row, 'hand AhAd', 'the first failing row is named');
  assert.equal(ck(s[1], 'seed-stability').status, 'PASS');
  // budget: seed means of each hand at 1000 equal those at 2000 here; move hand KhKd at 2000 by 0.1 -> FAIL at that row
  const runs2 = runs.slice(0, 3).concat([run(2000, 1, [0.5, 0.5], [0.6, 0.4]), run(2000, 2, [0.5, 0.5], [0.6, 0.4]), run(2000, 3, [0.5, 0.5], [0.6, 0.4])]);
  // default rows ('reached'): KhKd is played (no reach given -> kept), so its move fails budget stability although it is not the hero
  const d = ck(CV.summariseMccfr(cell, runs2)[0], 'budget-stability');
  assert.equal(d.status, 'FAIL'); assert.ok(Math.abs(d.measured - 0.1) < 1e-12); assert.equal(d.at.row, 'hand KhKd'); assert.equal(CV.summariseMccfr(cell, runs2)[0].stabilityRows, 'reached');
  const heroOnly = Object.assign({}, cell, { stabilityRows: 'hero' });
  assert.equal(ck(CV.summariseMccfr(heroOnly, runs2)[0], 'budget-stability').status, 'PASS', 'opt-in hero rows: hero AhAd did not move; KhKd is not checked');
  const all = Object.assign({}, cell, { stabilityRows: 'all' }), b = ck(CV.summariseMccfr(all, runs2)[0], 'budget-stability');
  assert.equal(b.status, 'FAIL'); assert.ok(Math.abs(b.measured - 0.1) < 1e-12); assert.equal(b.at.row, 'hand KhKd');
  assert.equal(ck(CV.summariseMccfr(all, runs)[0], 'budget-stability').status, 'PASS');
  // hero rows with the hero KhKd: its budget move is caught; without a hero, 'hero' rows check only the aggregate
  assert.equal(ck(CV.summariseMccfr(Object.assign({}, heroOnly, { hero: { node: 0, i: 1 } }), runs2)[0], 'budget-stability').status, 'FAIL');
  const noHero = Object.assign({}, heroOnly); delete noHero.hero;
  assert.equal(ck(CV.summariseMccfr(noHero, runs)[0], 'seed-stability').status, 'PASS', 'aggregate only');
  const noHeroDefault = Object.assign({}, cell); delete noHeroDefault.hero;
  assert.equal(ck(CV.summariseMccfr(noHeroDefault, runs)[0], 'seed-stability').status, 'FAIL', 'default rows without a hero still check every played hand');
  assert.throws(() => CV.summariseMccfr(Object.assign({}, cell, { stabilityRows: 'some' }), runs), /reached, hero or all/);
});

test('M6.5 Q convergence: default stability rows - a hand that does not reach the node (reach / weight below the threshold, or weight 0) is not checked', () => {
  const cell = { id: 'r', engine: 'mccfr', pot: 10, budgets: [1000], seeds: [1, 2, 3], nodes: [{ path: [1], seat: 0 }], hero: { node: 0, i: 0 } };
  const lo = Q.THRESHOLDS.STABILITY_ROW_REACH_MIN;
  assert.equal(lo, 0.01);
  const run = (seed, h1, reach1, w1) => { const r = fakeRun(1000, seed, [0.5, 0.5]);
    r.nodes[0].hands = [{ i: 0, cards: 'AhAd', weight: 1, reach: 1, average: [0.5, 0.5] }, { i: 1, cards: 'KhKd', weight: w1, reach: reach1, average: h1 }]; return r; };
  // KhKd moves by 0.4 between seeds but reaches the node with own probability 0.005 < 0.01 in every seed: not a played row
  const rare = [run(1, [0.3, 0.7], 0.005, 1), run(2, [0.7, 0.3], 0.005, 1), run(3, [0.5, 0.5], 0.004, 1)];
  assert.equal(CV.summariseMccfr(cell, rare)[0].checks.find((c) => c.id === 'seed-stability').status, 'PASS');
  // the same hand reaching with 0.02 in one seed is checked (the union over seeds) -> FAIL
  const once = [run(1, [0.3, 0.7], 0.02, 1), run(2, [0.7, 0.3], 0.005, 1), run(3, [0.5, 0.5], 0.004, 1)];
  const f = CV.summariseMccfr(cell, once)[0].checks.find((c) => c.id === 'seed-stability');
  assert.equal(f.status, 'FAIL'); assert.equal(f.at.row, 'hand KhKd');
  // weight 0 (board-blocked): never checked; 'all' checks it anyway
  const blocked = [run(1, [0.3, 0.7], 0, 0), run(2, [0.7, 0.3], 0, 0), run(3, [0.5, 0.5], 0, 0)];
  assert.equal(CV.summariseMccfr(cell, blocked)[0].checks.find((c) => c.id === 'seed-stability').status, 'PASS');
  assert.equal(CV.summariseMccfr(Object.assign({}, cell, { stabilityRows: 'all' }), blocked)[0].checks.find((c) => c.id === 'seed-stability').status, 'FAIL');
});

test('M6.5 Q convergence: a partial or failed sampled EV is never used - ev-ci95 FAILs, the EV summary keeps only completed EVs (design 0.3 item 6)', () => {
  const cell = { id: 'e', engine: 'mccfr', pot: 10, budgets: [1000], seeds: [1, 2, 3], nodes: [{ path: [], seat: 0 }], hero: { node: 0, i: 0 }, ev: { path: [], hands: [0], range: true, samples: 1000 } };
  const evOf = (status, ev) => ({ ok: true, status, method: 'sampled', range: { ev, ci95: ev.map((x) => [x - 0.01, x + 0.01]) }, hands: [],
    continuationFallback: { id: 'continuation-fallback', status: 'PASS', measured: 0 },
    ci: status === 'completed' ? { id: 'ev-ci95', status: 'PASS', measured: 0.01 } : { id: 'ev-ci95', status: 'FAIL', detail: 'the EV did not complete (status ' + status + ')' } });
  const mk = (statuses) => statuses.map((st, k) => fakeRun(1000, k + 1, [0.5, 0.5], { ev: evOf(st, [1 + k * 0.001, 2]) }));
  const ok = CV.summariseMccfr(cell, mk(['completed', 'completed', 'completed']))[0];
  assert.equal(ok.checks.find((c) => c.id === 'ev-ci95').status, 'PASS'); assert.equal(ok.ev.seeds, 3); assert.equal(ok.quality.resultClass, 'approximate');
  const part = CV.summariseMccfr(cell, mk(['partial', 'partial', 'partial']))[0], k = part.checks.find((c) => c.id === 'ev-ci95');
  assert.equal(k.status, 'FAIL'); assert.match(k.detail, /3 of 3 seeds have no completed EV/); assert.equal(part.ev.seeds, 0); assert.equal(part.ev.rangeEv, null, 'no partial EV in the summary');
  assert.equal(part.quality.resultClass, 'insufficiently-trained');
  const one = CV.summariseMccfr(cell, mk(['completed', 'partial', 'completed']))[0];
  assert.equal(one.checks.find((c) => c.id === 'ev-ci95').status, 'FAIL'); assert.equal(one.ev.seeds, 2); assert.equal(one.ev.rangeEv[0].n, 2, 'only the completed EVs');
  // an EV query that failed in one seed: FAIL as well (not left out)
  const failed = mk(['completed', 'completed', 'completed']); failed[1].ev = { ok: false, code: 'engine-failed' };
  assert.equal(CV.summariseMccfr(cell, failed)[0].checks.find((c) => c.id === 'ev-ci95').status, 'FAIL');
  assert.equal(CV.summariseMccfr(cell, failed)[0].checks.find((c) => c.id === 'continuation-fallback').status, 'FAIL');
  // a per-run engine ci95 that fails (sampling error too wide) fails the check even when the seeds agree
  const wide = mk(['completed', 'completed', 'completed']); wide[0].ev.ci = { id: 'ev-ci95', status: 'FAIL', measured: 5 };
  assert.equal(CV.summariseMccfr(cell, wide)[0].checks.find((c) => c.id === 'ev-ci95').status, 'FAIL');
});

test('M6.5 Q convergence: failed seeds, the hero node and NOT RUN rows are not hidden by the summary', () => {
  const cell = { id: 'f', engine: 'mccfr', pot: 10, budgets: [1000], seeds: [1, 2, 3, 4], nodes: [{ path: [], seat: 0 }, { path: [1], seat: 1 }], hero: { node: 1, i: 0 } };
  const run = (seed) => { const r = fakeRun(1000, seed, [0.5, 0.5]); r.nodes.push(JSON.parse(JSON.stringify(r.nodes[0]))); return r; };
  const base = [1, 2, 3, 4].map(run), ck = (row, id) => row.checks.find((c) => c.id === id);
  assert.equal(CV.summariseMccfr(cell, base)[0].quality.resultClass, 'approximate');
  // (b) one seed's training failed: the required checks FAIL (not computed over the 3 that worked)
  const oneFailed = base.slice(0, 3).concat([{ budget: 1000, seed: 4, ok: false, code: 'engine-failed', nodes: [], ranges: [], gains: [], ev: null }]);
  const s1 = CV.summariseMccfr(cell, oneFailed)[0];
  assert.equal(s1.seedsFailed, 1); assert.equal(ck(s1, 'row-trained').status, 'FAIL'); assert.equal(ck(s1, 'visits').status, 'FAIL'); assert.match(ck(s1, 'visits').detail, /1 of 4 seeds/);
  assert.equal(s1.quality.resultClass, 'insufficiently-trained');
  // (a) visits is read at the hero node (node 1), not node 0
  const unvisited = [1, 2, 3, 4].map(run); unvisited[2].nodes[1].checks.visits = { id: 'visits', status: 'FAIL', detail: 'the node was never visited in training' };
  const s2 = CV.summariseMccfr(cell, unvisited)[0];
  assert.equal(ck(s2, 'visits').status, 'FAIL'); assert.deepEqual(ck(s2, 'visits').at, { node: 1 }); assert.equal(s2.quality.resultClass, 'insufficiently-trained');
  // (c) node 1 could not be read in two seeds: its rows have 2 seeds (< MIN_SEEDS) -> seed-stability NOT RUN, never PASS
  const unread = [1, 2, 3, 4].map(run); for (const k of [0, 1]) unread[k].nodes[1] = { ok: false, code: 'engine-failed' };
  const s3 = CV.summariseMccfr(Object.assign({}, cell, { hero: { node: 0, i: 0 } }), unread)[0];
  assert.equal(ck(s3, 'seed-stability').status, 'NOT RUN'); assert.ok(s3.quality.notRun.includes('seed-stability'));
});

test('M6.5 Q convergence: DCFR summaries name the thread count of the runs; resummarise recomputes summaries from stored runs only', () => {
  const dc = { id: 'd', engine: 'dcfr', pot: 10, iterations: [10, 20], nodes: [{ path: [] }] };
  const dr = (it, extra) => Object.assign({ iterations: it, ok: true, iterationsRun: it, exploitability: { bb: 0.01, pctPot: 0.1, double: null, unit: 'bb', method: 'exact best response of the DCFR solver' }, nodes: [{ ok: true, strategy: [0.5, 0.5] }] }, extra || {});
  assert.match(CV.summariseDcfr(dc, [dr(10), dr(20)], { threads: 2 })[0].seeds, /threads 2\)/);
  assert.match(CV.summariseDcfr(dc, [dr(10, { threads: 3 }), dr(20)], { threads: 2 })[0].seeds, /threads 3\)/, 'the run records what the solver reported');
  assert.match(CV.summariseDcfr(dc, [dr(10), dr(20)])[0].seeds, /threads not recorded/);
  // resummarise: a run file whose summaries were written by older rules (hero rows) is summarised again by the current code
  const cell = { id: 'h', engine: 'mccfr', pot: 10, budgets: [1000], seeds: [1, 2, 3], nodes: [{ path: [], seat: 0 }], hero: { node: 0, i: 0 } };
  const run = (seed, h1) => { const r = fakeRun(1000, seed, [0.5, 0.5]); r.nodes[0].hands = [{ i: 0, cards: 'AhAd', average: [0.5, 0.5] }, { i: 1, cards: 'KhKd', average: h1 }]; return r; };
  const runs = [run(1, [0.3, 0.7]), run(2, [0.5, 0.5]), run(3, [0.7, 0.3])];
  const doc = { format: 'eightmax-convergence', cells: [{ id: 'h', engine: 'mccfr', pot: 10, budgets: [1000], seeds: [1, 2, 3], threads: 1, runs, summary: CV.summariseMccfr(Object.assign({}, cell, { stabilityRows: 'hero' }), runs) }] };
  assert.equal(doc.cells[0].summary[0].quality.resultClass, 'approximate', 'hero rows: KhKd not checked');
  assert.throws(() => CV.resummarise(doc, {}), /no cell definition for h/);
  const re = CV.resummarise(doc, { cells: [cell], sourceSha256: 'ab' });
  assert.equal(re.cells[0].summary[0].quality.resultClass, 'insufficiently-trained'); assert.equal(re.cells[0].summary[0].stabilityRows, 'reached');
  assert.deepEqual(re.cells[0].runs, doc.cells[0].runs, 'runs unchanged'); assert.equal(re.resummarised.sourceJsonSha256, 'ab'); assert.match(re.resummarised.note, /unchanged/);
  assert.equal(doc.cells[0].summary[0].quality.resultClass, 'approximate', 'the input is not modified');
  assert.equal(CV.resummarise(doc, { cells: [cell], stabilityRows: 'hero' }).cells[0].summary[0].quality.resultClass, 'approximate');
  const withDef = { cells: [Object.assign({}, doc.cells[0], { definition: CV.definitionOf(cell) })] };
  assert.equal(CV.resummarise(withDef, {}).cells[0].summary[0].quality.resultClass, 'insufficiently-trained', 'the stored definition is used');
});

test('M6.5 Q convergence: every sampled --gain request of a multiway cell is summarised and checked (not only the first)', () => {
  const cell = { id: 'm', engine: 'mccfr', pot: 15, budgets: [1000], seeds: [1, 2, 3], nodes: [{ path: [], seat: 0 }] };
  const dev = (seat, p, mean, lo, hi) => Q.deviationGains({ method: 'sampled', seats: [{ seat, node: { path: p }, gain: { mean, stdErr: 0.01, ci95: [lo, hi] } }] }, 15);
  // seat 0 at the root is harmless; seat 1 after action 1 gains at least 0.3 bb = 2 % of the pot in every seed -> the check must FAIL
  const runs = [1, 2, 3].map((sd) => fakeRun(1000, sd, [0.5, 0.5], { gains: [{ ok: true, method: 'sampled', deviation: dev(0, [], 0.01, -0.02, 0.04) }, { ok: true, method: 'sampled', deviation: dev(1, [1], 0.4, 0.3, 0.5) }] }));
  const s = CV.summariseMccfr(cell, runs)[0];
  assert.deepEqual(s.deviationGain.seats.map((g) => [g.seat, g.path]), [[0, []], [1, [1]]]);
  assert.equal(s.deviationGain.bound, 'lower bound'); assert.ok(Math.abs(s.deviationGain.seats[1].mean.mean - 0.4) < 1e-12);
  const k = s.checks.find((c) => c.id === 'multiway-deviation-gain');
  assert.equal(k.status, 'FAIL'); assert.ok(Math.abs(k.measured - 2) < 1e-12, '0.3 bb / 15 bb = 2 % of the pot'); assert.equal(s.quality.resultClass, 'insufficiently-trained');
});

test('M6.5 Q convergence: reference games through the real mwcli - engine exact best response == independent best response; convergence with the budget', { skip: usable(MW) ? false : 'no Linux mwcli (set EIGHTMAX_M65_MWCLI or EIGHTMAX_M64_MWCLI)', timeout: 600000 }, async () => {
  const wb = workBase();
  try {
    const r = await CV.runReference({ mwcli: MW, seeds: 3, budgets: '10000,640000', games: 'akq-river,clairvoyance-s050,pushfold-5bb', threads: 1, memMiB: 256, workBase: wb });
    assert.ok(r.ok, 'every run completed');
    for (const c of r.result.cells) {
      assert.ok(c.engineInfo.build && c.engineInfo.programSha256, 'engine identity recorded');
      for (const run of c.runs) {
        assert.ok(run.reference && run.reference.ok, c.id + ' ' + run.budget + ' mapped onto the model: ' + JSON.stringify(run.reference && run.reference.problems));
        assert.ok(Math.abs(run.reference.engineVsIndependentDiffBb) <= 1e-9, c.id + ' ' + run.budget + '/' + run.seed + ': mwcli --gain exact ' + run.reference.engineExploitabilityBb + ' vs independent ' + run.reference.exploitabilityBb);
        const hu = run.gains.find((g) => g.method === 'exact-hu'), exa = run.gains.find((g) => g.method === 'exact');
        if (hu) assert.ok(Math.abs(hu.exploitability.bb - exa.exploitability.bb) <= 1e-12, 'exact-hu == exact');
      }
      const [lo, hi] = c.summary;
      assert.ok(hi.exploitability.bb.mean < lo.exploitability.bb.mean, c.id + ': exploitability falls from 10k to 640k deals (' + lo.exploitability.bb.mean + ' -> ' + hi.exploitability.bb.mean + ' bb)');
      assert.ok(hi.reference.maxDistance.mean < lo.reference.maxDistance.mean, c.id + ': distance to the known answer falls');
    }
    const cl = r.result.cells.find((c) => c.id === 'clairvoyance-s050:mccfr').summary[1];
    assert.ok(cl.reference.aggregateMaxDistance.max <= 0.05, 'clairvoyance s = 0.5 at 640k deals: bet share and call share within 0.05 of the closed form (' + cl.reference.aggregateMaxDistance.max + ')');
  } finally { fs.rmSync(wb, { recursive: true, force: true }); }
});

test('M6.5 Q convergence: a multiway cell - sampled deviation gain labelled as a lower bound, classes per budget', { skip: usable(MW) ? false : 'no Linux mwcli', timeout: 600000 }, async () => {
  const wb = workBase();
  try {
    const doc = JSON.parse(fs.readFileSync(path.join(REF, 'convergence-cells.json'), 'utf8')), cell = Object.assign({}, doc.cells.find((c) => c.id === 'mw3-river'), { budgets: [20000, 40000], seeds: [1, 2, 3] });
    const r = await CV.runCells([cell], { mwcli: MW, threads: 1, memMiB: 256, baseDir: REF, workBase: wb });
    const c = r.cells[0]; assert.equal(c.runs.length, 6); assert.ok(c.runs.every((x) => x.ok));
    for (const s of c.summary) {
      assert.equal(s.deviationGain.bound, 'lower bound'); assert.match(s.deviationGain.method, /lower bound/); assert.ok(!s.exploitability, 'no exploitability for three seats');
      assert.deepEqual(s.deviationGain.seats.map((g) => [g.seat, g.path]), cell.gains.map((g) => [g.seats[0], g.path]), 'one summary per requested --gain sampled (seat, path)');
      assert.ok(Q.RESULT_CLASSES.includes(s.quality.resultClass)); assert.ok(s.checks.find((k) => k.id === 'multiway-deviation-gain'));
    }
    assert.equal(r.gtoClaim, false); assert.equal(r.accuracyVerified, false);
    assert.deepEqual(fs.readdirSync(wb).filter((f) => f !== '.'), [], 'no work files left');
  } finally { fs.rmSync(wb, { recursive: true, force: true }); }
});

test('M6.5 Q convergence: river reference games through the heads-up DCFR solver', { skip: usable(HU) ? false : 'no heads-up DCFR program with the design 7.1 verbs (set EIGHTMAX_M65_HU)', timeout: 600000 }, async () => {
  const wb = workBase();
  try {
    const r = await CV.runReference({ hu: HU, huIters: '10,640', games: 'akq-river,clairvoyance-s200', threads: 1, workBase: wb });
    for (const c of r.result.cells) {
      const [lo, hi] = c.summary;
      assert.ok(hi.exploitability.pctPot < lo.exploitability.pctPot, c.id + ' exploitability falls with the iterations');
      for (const run of c.runs) assert.ok(Math.abs(run.reference.engineVsIndependentDiffBb) <= 5e-3, c.id + ': DCFR exploitability vs independent best response of its 4-decimal strategy ' + run.reference.engineVsIndependentDiffBb);
      assert.ok(hi.reference.aggregateMaxDistance <= 0.02, c.id + ' 640 iterations: aggregates within 0.02 of the answer (' + hi.reference.aggregateMaxDistance + ')');
    }
  } finally { fs.rmSync(wb, { recursive: true, force: true }); }
});
