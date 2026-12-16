'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.6 (package Q, design section 3.2 item 3): VALUE STABILITY of decisions over K >= 3
 * independent seeds.
 *
 * For every decision (a cell of the 6.4 matrix, tools/solver-coverage-0370m64.cjs, or of a decisions62 cells file) the linked analyzer
 * (analysis/linked-analyzer.cjs, qualityGate 'record') runs once per seed s with the training action seed AND the training deal stream
 * seed AND the EV seed derived from s (seedOptions: all three streams change, so the K runs are independent trainings). Per seed it keeps
 *   - the node value of the hero hand: sum over actions of frequency x EV (bb; the policy's mixed strategy at the decision),
 *   - every action's frequency and EV (bb), the result class, the ev-ci95 status, the route, and for the heads-up DCFR route the
 *     exploitability the engine measured (hu-exploitability check, % of the pot).
 * Per decision it reports
 *   - value-stability (analysis/quality.cjs checkValueStability): the Student-t 95 % prediction half width of one run over the K seeds for
 *     the node value and for the EV of every action with mean frequency >= 0.05, against the FROZEN EV threshold (2 % of the pot). REPORTED,
 *     NOT GATING (quality.cjs REPORTED_CHECKS: classify never counts it). Multiway decisions are labelled "multiway: no uniqueness theorem;
 *     stability, not accuracy"; two-player decisions carry the honest label of docs/EV-AND-FALLBACK-0.37.0-M6.6.md section 4 (only the GAME
 *     value is unique across equilibria; per-hand values are not in general);
 *   - the 6.5 seed-stability (strategy: max - min frequency over the seeds, quality.cjs checkSeedStability) for comparison;
 *   - for the heads-up DCFR route: the exploitability per seed and its maximum. DCFR itself has no random seed, but with rootRanges
 *     'linked' (the default) its root ranges come from the SEEDED upstream MCCFR stages (the preflop stage at least), so the K DCFR
 *     solves start from different ranges and their value spread measures the seeded upstream stages; it is 0 by construction only
 *     with given or uniform root ranges (no seeded stage). Each row records the root-range mode and the number of linked stages;
 *   - the EV random streams of every EV run of every seed (both stages of the two-stage EV): equal block-stream starts and window
 *     overlaps across all runs (analysis/ev-two-stage-0370m66.cjs streamOverlap), so a reuse of streams between seeds is visible.
 * Scope: the node value and action EVs are those of the RECORDED hero hand (the --ev query of the analysis), not of the whole hero
 * range.
 * Every number in the output was measured by this run; nothing is estimated. gtoClaim false, accuracyVerified false; no GTO percentage.
 *
 * LONG RUNS: K seeds x one linked analysis each (minutes to hours per decision). They belong on CI or a dedicated machine
 * (.github/workflows: the package B benchmark jobs); this shared machine runs only short labelled checks (<= 2 threads).
 *
 *   node tools/stability-0370m66.cjs --out OUT.json (--ids a,b | --cells CELLS.json [--ids a,b]) [--seeds 1,2,3] [--budget 200000]
 *        [--threads 1] [--mem 1024] [--ev-samples N] [--no-ev-two-stage] [--ev-policy auto|average|averageThenCurrent] [--run-hu]
 *        [--timeout-s 3600] [--md OUT.md] [--quiet]
 *   package B (design 6): --set-file SET.json (the decisions of an unseen set, tools/bench-unseen-0370m66.cjs) or --subset cov134 (the
 *   134-cell native sample of tools/solver-coverage-0370m65.cjs) instead of --ids / --cells; --shard i/n keeps every n-th decision from i
 *   (1-based) so CI shards cover a set without overlap. The output is REWRITTEN AFTER EVERY DECISION (atomically: a temporary file and
 *   a rename) with partial true and the planned ids of the run, and once more at the end with partial false, so a shard stopped at its
 *   time limit keeps every decision it finished (review finding B-5).
 * Library: seedOptions(seed), playersOf(dp), nodeValueOf(actions), seedRow(result, seed, extra), summariseDecision(decision, rows),
 *          runStability({analyze, decisions, seeds, options, log}), buildReport(rows, meta), renderMarkdown(report), parseArgs, main. */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const Q = require('../analysis/quality.cjs');

const TOOL = 'tools/stability-0370m66.cjs';
const FORMAT = 'eightmax-value-stability';
const VERSION = 1;
const ROOT = path.resolve(__dirname, '..');
const DEFAULTS = Object.freeze({ seeds: Object.freeze([1, 2, 3]), budget: 200000, threads: 1, memMiB: 1024, timeoutMs: 3600000 });
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const fin = (v) => typeof v === 'number' && Number.isFinite(v);

/** The three streams of seed s: training action seed (spec actionSeed / state.actionRng), training deal stream (state.rng) and EV seed.
 *  s in 1..2^31-1. The action seed is an odd 32-bit mix of s (as tools/convergence-0370m65.cjs mixSeed) so that seed 1 is not the 6.5
 *  default stream; rng = s; evSeed = evSeedOf(s), another 32-bit mix (a bijection of s, other constants than the action seed).
 *  The EV seeds of different s are spread over the 32-bit range: ev-two-stage takes the second-run seed as evSeed + k (k <= 1000), so
 *  consecutive EV seeds (the earlier s + 1000003) made seed s's second run reuse seed s+1's first-run streams (review M1). */
const evSeedOf = (seed) => (Math.imul((Math.imul(seed >>> 0, 0x85ebca6b) ^ 0xc2b2ae35) >>> 0, 0x27d4eb2f) ^ 0x165667b1) >>> 0;
function seedOptions(seed) {
  if (!(Number.isSafeInteger(seed) && seed >= 1 && seed <= 0x7fffffff)) throw new Error('seed must be a whole number 1..2147483647');
  let x = (Math.imul(seed >>> 0, 2654435761) ^ 0x9e3779b9) >>> 0; x = (x | 1) >>> 0;
  return { seed: x, rng: seed, evSeed: evSeedOf(seed) };
}
/** Players still in the hand at the decision (seats dealt in and not folded). */
function playersOf(dp) { return isObj(dp) && Array.isArray(dp.seats) ? dp.seats.filter((s) => s && s.dealtIn !== false && s.status !== 'folded').length : null; }
/** Node value of the hero hand = sum frequency x EV over the actions (bb); null when an action with frequency > 0 has no EV. */
function nodeValueOf(actions) {
  const a = (actions || []).filter(isObj);
  if (!a.length || !a.every((x) => fin(x.frequency))) return null;
  let v = 0; for (const x of a) { if (x.frequency === 0) continue; if (!fin(x.evBB)) return null; v += x.frequency * x.evBB; }
  return v;
}
const checkOf = (r, id) => { const q = r && r.coverage && r.coverage.quality; return q && Array.isArray(q.checks) ? q.checks.find((c) => c.id === id) || null : null; };

/** One seed's row from a linked / analysis result. */
function seedRow(r, seed, extra) {
  const so = seedOptions(seed), ok = isObj(r) && Array.isArray(r.actions) && r.actions.length > 0;
  const row = Object.assign({ seed, streams: so, ok, resultClass: isObj(r) ? r.resultClass || null : null, route: isObj(r) ? r.route || null : null,
    code: ok ? null : (isObj(r) && Array.isArray(r.errors) && r.errors[0] ? r.errors[0].code || null : null) || (isObj(r) ? r.code || null : null) }, extra || {});
  if (!ok) return row;
  const q = (r.coverage && r.coverage.quality) || {};
  row.potBB = r.node && fin(r.node.pot) ? r.node.pot : null;
  row.actions = r.actions.map((a) => ({ id: a.id, frequency: fin(a.frequency) ? a.frequency : null, ev: fin(a.evBB) ? a.evBB : null }));
  row.nodeValue = nodeValueOf(r.actions);
  row.qualityClass = q.qualityClass || null;
  const ev = checkOf(r, Q.CHECKS.EV_CI95), hx = checkOf(r, Q.CHECKS.HU_EXPLOITABILITY);
  row.evCi95 = ev ? { status: ev.status, measured: fin(ev.measured) ? ev.measured : null, threshold: fin(ev.threshold) ? ev.threshold : null } : null;
  row.huExploitabilityPct = hx && fin(hx.measured) ? hx.measured : null;
  row.evPolicy = q.evPolicy || null;
  row.evTwoStage = q.evTwoStage ? { decision: q.evTwoStage.decision, judged: q.evTwoStage.judged } : null;
  row.maxFallbackShare = fin(q.maxFallbackShare) ? q.maxFallbackShare : null;
  // every EV run (both stages) with its seed, sample count and hero hand index: the cross-seed stream check of summariseDecision
  row.evRuns = Array.isArray(q.evRuns) ? q.evRuns.filter(isObj).map((x) => ({ role: x.role || null, seed: Number.isSafeInteger(x.seed) ? x.seed : null, samples: Number.isSafeInteger(x.samplesRequested) ? x.samplesRequested : null, hand: Number.isSafeInteger(x.hand) ? x.hand : null })) : [];
  row.rootRanges = isObj(r.linked) ? r.linked.mode || null : null;
  row.linkedStages = isObj(r.linked) && Array.isArray(r.linked.stages) ? r.linked.stages.length : null;
  return row;
}

/** Per decision: value-stability (reported, not gating), the 6.5 seed-stability for comparison, DCFR exploitability. */
function summariseDecision(d, rows) {
  const ok = rows.filter((r) => r.ok), pot = ok.map((r) => r.potBB).find(fin) || null;
  const out = { id: d.id, players: d.players, seeds: rows.map((r) => r.seed), seedsOk: ok.length, routes: [...new Set(ok.map((r) => r.route))], potBB: pot };
  if (ok.length !== rows.length) out.failedSeeds = rows.filter((r) => !r.ok).map((r) => ({ seed: r.seed, code: r.code }));
  if (!pot) { out.valueStability = { id: Q.CHECKS.VALUE_STABILITY, status: Q.STATUS.NOT_RUN, detail: 'no successful run with a pot' }; out.seedStability65 = null; return out; }
  out.valueStability = Q.checkValueStability({ seeds: ok.map((r) => ({ seed: r.seed, nodeValue: r.nodeValue, actions: r.actions })), players: d.players, route: out.routes.join('+') || null,
    payoff: d.payoff === undefined ? null : d.payoff, rake: d.rake === undefined ? null : d.rake }, pot);
  out.evStreams = evStreamsOf(ok);
  if (out.evStreams.available && out.evStreams.equalStarts > 0 && isObj(out.valueStability.detail))
    out.valueStability.detail.independence = out.evStreams.equalStarts + ' pair(s) of EV block streams of different runs start at the same state (the same random numbers): the seeds are not fully independent there';
  // the 6.5 strategy measurement: frequency vectors in one action order (the first run's ids; a run with other ids is left out, recorded)
  const ids = ok.length ? ok[0].actions.map((a) => a.id) : [], same = ok.filter((r) => r.actions.length === ids.length && r.actions.every((a, i) => a.id === ids[i]));
  out.seedStability65 = Q.checkSeedStability(same.map((r) => r.actions.map((a) => a.frequency)));
  if (same.length !== ok.length) out.seedStability65Note = (ok.length - same.length) + ' run(s) with another action list left out';
  const hx = ok.map((r) => r.huExploitabilityPct).filter(fin);
  if (hx.length) {
    const modes = [...new Set(ok.map((r) => r.rootRanges))], seeded = modes.includes('linked');
    out.huExploitability = { perSeedPct: ok.map((r) => r.huExploitabilityPct), maxPct: Math.max(...hx), threshold: Q.THRESHOLDS.HU_EXPLOITABILITY_MAX_PCT_POT, rootRanges: modes,
      note: seeded ? 'heads-up DCFR has no random seed itself, but its root ranges come from the seeded upstream MCCFR stages (rootRanges linked): the K solves start from different ranges, so the value spread reflects the seeded upstream stages; the exploitability (exact best response within the tree, for those ranges) is the convergence measure of the DCFR stage'
        : 'heads-up DCFR with ' + (modes.join(', ') || 'unrecorded') + ' root ranges (no seeded stage recorded): the K runs repeat one deterministic solve, so a value spread of 0 is by construction and says nothing; the exploitability (exact best response within the tree) is the measure' };
  }
  return out;
}
/** The EV block streams of every EV run of every seed of one decision (both stages): equal starts and window overlaps across all runs
 *  (analysis/ev-two-stage-0370m66.cjs streamOverlap). */
function evStreamsOf(rows) {
  const ET = require('../analysis/ev-two-stage-0370m66.cjs');
  const runs = rows.flatMap((r) => (r.evRuns || []).map((x) => ({ seed: x.seed, samples: x.samples, hand: x.hand, stabilitySeed: r.seed, role: x.role })));
  if (!runs.length) return { available: false, reason: 'no EV run recorded (no --ev, or a route without it)' };
  const ov = ET.streamOverlap(runs.map((x) => ({ seed: x.seed, samples: x.samples, hand: x.hand })));
  return Object.assign({}, ov, { runs: runs.map((x) => ({ stabilitySeed: x.stabilitySeed, role: x.role, seed: x.seed, samples: x.samples, hand: x.hand })),
    distinctSeeds: new Set(runs.map((x) => x.seed)).size === runs.length });
}

/** Run every decision over every seed through an analyze(record, actionIndex, opts) function (the linked analyzer, or a fake in tests). */
async function runStability(a) {
  const seeds = a.seeds || DEFAULTS.seeds, log = a.log || (() => {}), decisions = [], rows = [];
  if (!Array.isArray(seeds) || seeds.length < Q.THRESHOLDS.MIN_SEEDS || new Set(seeds).size !== seeds.length) throw new Error('at least ' + Q.THRESHOLDS.MIN_SEEDS + ' different seeds are needed');
  for (const s of seeds) seedOptions(s);
  for (const d of a.decisions) {
    const per = [];
    for (const s of seeds) {
      const so = seedOptions(s), base = a.options || {};
      const opts = Object.assign({}, base, { seed: so.seed, rng: so.rng, qualityGate: 'record', limits: Object.assign({}, base.limits || {}, { evSeed: so.evSeed }) }, d.payoff ? { payoff: d.payoff } : {});
      const t0 = Date.now(); let r;
      try { r = await a.analyze(d.record, d.actionIndex, opts); } catch (e) { r = { code: 'tool-error', message: String(e && e.message || e) }; }
      const row = seedRow(r, s, { id: d.id, wallMs: Date.now() - t0 });
      per.push(row); rows.push(row);
      log(d.id + ' seed ' + s + ': ' + (row.ok ? 'node value ' + (fin(row.nodeValue) ? row.nodeValue.toFixed(4) : '-') + ' bb, class ' + row.resultClass : 'no result (' + row.code + ')'));
    }
    decisions.push(summariseDecision(d, per));
    if (a.onDecision) a.onDecision({ decisions, rows });
  }
  return { decisions, rows };
}

function buildReport(res, meta) {
  const m = meta || {}, ds = res.decisions, vs = (st) => ds.filter((d) => d.valueStability && d.valueStability.status === st).length;
  return { format: FORMAT, version: VERSION, createdBy: { workbench: '0.37.0-m6.6', tool: TOOL }, offlineOnly: true, gtoClaim: false, accuracyVerified: false,
    gating: false, note: 'value-stability is REPORTED, not gating (analysis/quality.cjs REPORTED_CHECKS); the quality gate is the 6.5 gate',
    threshold: { evCi95HalfMaxPctPot: Q.THRESHOLDS.EV_CI95_HALF_MAX_PCT_POT, actionFreqMin: Q.VALUE_STABILITY.ACTION_FREQ_MIN, minSeeds: Q.THRESHOLDS.MIN_SEEDS },
    engine: m.engine || null, machine: m.machine || null, run: m.run || null, seeds: m.seeds || null,
    tally: { decisions: ds.length, valueStabilityPass: vs('PASS'), valueStabilityFail: vs('FAIL'), valueStabilityNotRun: vs('NOT RUN'),
      seedStability65Pass: ds.filter((d) => d.seedStability65 && d.seedStability65.status === 'PASS').length, multiway: ds.filter((d) => fin(d.players) && d.players > 2).length,
      evStreamsEqualStarts: ds.reduce((a, d) => a + (d.evStreams && d.evStreams.available ? d.evStreams.equalStarts : 0), 0) },
    decisions: ds, rows: res.rows };
}
function renderMarkdown(rep) {
  const f = (v, n) => (fin(v) ? v.toFixed(n === undefined ? 4 : n) : '-');
  const o = ['# Value stability - EightMax Test Workbench 0.37.0 Milestone 6.6', '', 'Generated by `' + TOOL + '`. OFFLINE replay. gtoClaim false, accuracyVerified false; no GTO percentage. value-stability is REPORTED, NOT GATING. Seeds: ' + JSON.stringify(rep.seeds) + '. Run: ' + JSON.stringify(rep.run) + '. Engine: ' + (rep.engine ? rep.engine.version + ' build `' + rep.engine.build + '`' : 'not recorded') + '.', ''];
  o.push('Tally: ' + JSON.stringify(rep.tally) + '.', '', '| decision | players | routes | pot bb | value-stability | max 95 % prediction half width bb (% pot) | 6.5 seed-stability (max freq spread) | DCFR exploitability max % | EV streams: runs, equal starts, cross-run pairs < 1e3 / 1e4 / 1e5 steps | label |', '|---|---:|---|---:|---|---|---|---:|---|---|');
  for (const d of rep.decisions) {
    const v = d.valueStability || {}, s = d.seedStability65 || {};
    o.push('| `' + d.id + '` | ' + (d.players === null || d.players === undefined ? '-' : d.players) + ' | ' + d.routes.join(', ') + ' | ' + f(d.potBB, 2) + ' | ' + v.status + ' | ' + f(v.measured) + (v.detail && fin(v.detail.halfWidthPctPot) ? ' (' + f(v.detail.halfWidthPctPot, 2) + ' %)' : '') + ' | ' + (s.status || '-') + ' ' + f(s.measured) + ' | ' + (d.huExploitability ? f(d.huExploitability.maxPct, 3) : '-') + ' | ' + (d.evStreams && d.evStreams.available ? d.evStreams.runs.length + ', ' + d.evStreams.equalStarts + ', ' + d.evStreams.windows.map((w) => d.evStreams.crossRunWithin[w]).join(' / ') : '-') + ' | ' + (v.detail && v.detail.label ? v.detail.label : (typeof v.detail === 'string' ? v.detail : '-')) + ' |');
  }
  return o.join('\n') + '\n';
}

// ------------------------------------------------------------------------------------------------------------------- CLI
function usage(m) { return Object.assign(new Error(m), { usage: true }); }
function parseArgs(argv) {
  const o = { seeds: DEFAULTS.seeds.slice(), budget: DEFAULTS.budget, threads: DEFAULTS.threads, memMiB: DEFAULTS.memMiB, timeoutMs: DEFAULTS.timeoutMs, evTwoStage: true, evPolicy: 'auto' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], next = () => { if (i + 1 >= argv.length) throw usage(a + ' needs a value'); return argv[++i]; };
    if (a === '--out') o.out = next(); else if (a === '--md') o.md = next(); else if (a === '--cells') o.cells = next(); else if (a === '--ids') o.ids = next().split(',').filter(Boolean);
    else if (a === '--seeds') { o.seeds = next().split(',').filter(Boolean).map(Number); for (const s of o.seeds) { try { seedOptions(s); } catch (e) { throw usage('--seeds: ' + e.message); } } if (o.seeds.length < Q.THRESHOLDS.MIN_SEEDS || new Set(o.seeds).size !== o.seeds.length) throw usage('--seeds needs at least ' + Q.THRESHOLDS.MIN_SEEDS + ' different seeds'); }
    else if (a === '--budget') { o.budget = Number(next()); if (!(Number.isInteger(o.budget) && o.budget >= 1000 && o.budget <= 10000000)) throw usage('--budget 1000..10000000 deals'); }
    else if (a === '--threads') { o.threads = Number(next()); if (!(Number.isInteger(o.threads) && o.threads >= 1 && o.threads <= 64)) throw usage('--threads 1..64'); }
    else if (a === '--mem') { o.memMiB = Number(next()); if (!(Number.isInteger(o.memMiB) && o.memMiB >= 64 && o.memMiB <= 16384)) throw usage('--mem 64..16384 MiB'); }
    else if (a === '--ev-samples') { o.evSamples = Number(next()); if (!(Number.isInteger(o.evSamples) && o.evSamples >= 1)) throw usage('--ev-samples N'); }
    else if (a === '--no-ev-two-stage') o.evTwoStage = false;
    else if (a === '--ev-policy') { o.evPolicy = next(); if (!['auto', 'average', 'averageThenCurrent'].includes(o.evPolicy)) throw usage('--ev-policy auto|average|averageThenCurrent'); }
    else if (a === '--run-hu') o.runHu = true; else if (a === '--quiet') o.quiet = true;
    else if (a === '--set-file') o.setFile = next();   // package B
    else if (a === '--subset') { o.subset = next(); if (o.subset !== 'cov134') throw usage('--subset cov134'); }
    else if (a === '--shard') { const m = /^(\d+)\/(\d+)$/.exec(next()); if (!m || +m[1] < 1 || +m[1] > +m[2]) throw usage('--shard i/n with 1 <= i <= n'); o.shard = { i: +m[1], n: +m[2] }; }
    else if (a === '--timeout-s') { o.timeoutMs = Number(next()) * 1000; if (!(Number.isInteger(o.timeoutMs) && o.timeoutMs >= 60000 && o.timeoutMs <= 14400000)) throw usage('--timeout-s 60..14400'); }
    else throw usage('unknown argument ' + a);
  }
  if (!o.out) throw usage('--out OUT.json is required');
  if (!o.ids && !o.cells && !o.setFile && !o.subset) throw usage('--ids, --cells, --set-file or --subset is required');
  if (o.setFile && (o.cells || o.subset)) throw usage('--set-file goes alone (with --ids to pick from it)');
  for (const f of [o.out, o.md].filter(Boolean)) { const rel = path.relative(ROOT, path.resolve(f)); if (!rel.startsWith('..') && !path.isAbsolute(rel)) throw usage('outputs go outside the application folder: ' + f); }
  return o;
}
/** Decisions of the 6.4 matrix (cell ids), optionally restricted to a decisions62 cells file. */
function decisionsOf(o) {
  const all = decisionsAll(o);
  return o.shard ? all.filter((_, i) => i % o.shard.n === o.shard.i - 1) : all;
}
function decisionsAll(o) {
  if (o.setFile) {   // package B: an unseen set (the records are in the file)
    const U = require('./bench-unseen-0370m66.cjs'), doc = U.loadSet(o.setFile), HR = require('../src/hand-replay.js');
    const ds = doc.decisions.filter((x) => !o.ids || o.ids.includes(x.id));
    if (o.ids) { const unknown = o.ids.filter((id) => !ds.some((x) => x.id === id)); if (unknown.length) throw usage('unknown decision id(s) in the set: ' + unknown.join(', ')); }
    return ds.map((x) => { const dp = HR.decisionPoint(x.record, x.actionIndex); return { id: x.id, record: x.record, actionIndex: x.actionIndex, payoff: x.payoff || 'chip', rake: !!(x.blinds && x.blinds.rake), players: playersOf(dp), street: dp.street }; });
  }
  if (o.subset === 'cov134' && !o.ids) o = Object.assign({}, o, { ids: require('./solver-coverage-0370m65.cjs').cellsOf().subset });
  const RHT = require('./record-hands-0370m64.cjs'), C64 = require('./solver-coverage-0370m64.cjs'), HR = require('../src/hand-replay.js');
  const matrix = new Map(C64.buildMatrix().cells.map((c) => [c.id, c]));
  let ids = o.ids;
  if (o.cells) { const D = require('./decisions62-0370m65.cjs'), cd = D.loadCells(o.cells); ids = cd.cells.map((c) => c.id).filter((id) => !o.ids || o.ids.includes(id)); }
  const unknown = ids.filter((id) => !matrix.has(id)); if (unknown.length) throw usage('unknown cell id(s): ' + unknown.join(', '));
  return ids.map((id) => { const cell = matrix.get(id), rec = RHT.runScenario(cell.script), k = rec.summary.heroActionIndex, dp = HR.decisionPoint(rec.record, k);
    return { id, record: rec.record, actionIndex: k, payoff: cell.payoff, rake: Array.isArray(cell.features) && cell.features.includes('rake'), players: playersOf(dp), street: dp.street }; });
}
function metaOf(o, engine) {
  return { engine, machine: machine(), seeds: o.seeds, run: { budget: o.budget, threads: o.threads, memMiB: o.memMiB, evSamples: o.evSamples || 'route default', evTwoStage: o.evTwoStage, evPolicy: o.evPolicy, runHu: o.runHu === true, timeoutMs: o.timeoutMs, set: o.setFile ? 'set-file ' + path.basename(o.setFile) : o.subset || (o.cells ? 'cells ' + path.basename(o.cells) : 'ids'), shard: o.shard ? o.shard.i + '/' + o.shard.n : null } };
}
function writeAtomic(file, text) { const t = file + '.part'; fs.writeFileSync(t, text); fs.renameSync(t, file); }
function machine() { const c = os.cpus(); return { cpuModel: c[0] ? c[0].model.trim() : null, cpus: c.length, ramGiB: Math.round(os.totalmem() / 2 ** 30), platform: process.platform + '-' + process.arch, node: process.version }; }
async function main(argv, io) {
  const out = (io && io.out) || ((t) => process.stdout.write(t)), err = (io && io.err) || ((t) => process.stderr.write(t));
  let o, decisions; try { o = parseArgs(argv); decisions = decisionsOf(o); } catch (e) { err('usage: ' + e.message + '\n'); return 2; }
  const EM = require('../analysis/engine-manager.cjs'), LA = require('../analysis/linked-analyzer.cjs');
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'm66-stability-')), data = path.join(base, 'data'), work = path.join(base, 'work');
  fs.mkdirSync(data, { recursive: true }); fs.mkdirSync(work, { recursive: true });
  let res, engine = null;
  try {
    const mgr = EM.createManager({ root: ROOT, dataDir: data, workBase: work, env: process.env });
    const cur = await mgr.current({});
    if (!cur.ok) { err('no engine: ' + cur.code + ' ' + (cur.message || '') + '\n'); return 3; }
    const e = cur.engine; engine = { engineId: e.engineId, version: e.engineVersion || (e.capabilities && e.capabilities.version) || null, build: e.build, programSha256: e.programSha256 || null, huSolver: e.has('huSolver') };
    const la = LA.createLinkedAnalyzer({ engineManager: mgr, root: ROOT, workBase: work, tool: TOOL });
    const budgets = { preflop: o.budget, flop: o.budget, turn: o.budget, river: o.budget };
    const options = { source: 'native', budgets, budgetStepDown: false, tool: TOOL, evTwoStage: o.evTwoStage, evPolicy: o.evPolicy,
      limits: Object.assign({ threads: o.threads, memMiB: o.memMiB, timeoutMs: o.timeoutMs }, o.evSamples ? { evSamples: o.evSamples } : {}), huFallback: o.runHu ? 'mw-mccfr' : 'mw-mccfr-always' };
    const partial = (r) => writeAtomic(o.out, JSON.stringify(Object.assign(buildReport(r, metaOf(o, engine)), { partial: true, planned: decisions.map((d) => d.id) }), null, 1) + '\n');
    try { res = await runStability({ analyze: (rec, k, op) => la.analyze(rec, k, op), decisions, seeds: o.seeds, options, log: o.quiet ? null : (t) => err(t + '\n'), onDecision: partial }); }
    finally { la.close(); }
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
  const rep = Object.assign(buildReport(res, metaOf(o, engine)), { partial: false, planned: decisions.map((d) => d.id) });
  writeAtomic(o.out, JSON.stringify(rep, null, 1) + '\n');
  if (o.md) fs.writeFileSync(o.md, renderMarkdown(rep));
  out('RESULT: value stability: ' + rep.tally.decisions + ' decisions, value-stability PASS ' + rep.tally.valueStabilityPass + ', FAIL ' + rep.tally.valueStabilityFail + ', NOT RUN ' + rep.tally.valueStabilityNotRun + ' (reported, not gating)\n');
  return 0;
}

module.exports = Object.freeze({ TOOL, FORMAT, VERSION, DEFAULTS, evSeedOf, seedOptions, evStreamsOf, playersOf, nodeValueOf, seedRow, summariseDecision, runStability, buildReport, renderMarkdown, parseArgs, decisionsOf, decisionsAll, main });

if (require.main === module) main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (e) => { process.stderr.write(String(e && e.stack || e) + '\n'); process.exitCode = 2; });
