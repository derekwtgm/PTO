'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.5 (package Q, design section 4): QUALITY CHECKS and RESULT CLASSES of a solver result.
 *
 * Pure computation (Node only, no process, no file): every function takes engine OUTPUTS (mwcli --node / --ev / --gain / --ranges JSON,
 * --hu-solve / --hu-check64 JSON) or numbers measured from them, and returns a check {id, status, measured, threshold, unit, method,
 * detail}. Status is PASS, FAIL or NOT RUN; a NOT RUN check is never counted as passed.
 *
 * Checks (CHECKS, thresholds named in THRESHOLDS):
 *   row-trained              the hero hand has a stored row (key found) whose average is not exactly uniform (the starting strategy)
 *   visits                   the node was visited in training and no action leads to an unvisited decision child
 *   seed-stability           K >= MIN_SEEDS independent training seeds: the largest spread (max - min) of an action frequency <= SEED_SPREAD_MAX
 *                            (the convergence tool applies it to the range aggregate and, by default, to EVERY hand row that reaches the node
 *                            with own probability >= STABILITY_ROW_REACH_MIN, plus the hero row; same rows for budget-stability)
 *   budget-stability         frequencies at budget B and 2B (seed means): largest absolute difference <= BUDGET_DIFF_MAX
 *   ev-ci95                  the half-width of the EV 95 % interval (engine's sampled ci95, or Student t over seeds) <= EV_CI95_HALF_MAX_PCT_POT % of the pot
 *   continuation-fallback    --ev coverage.maxActionFallbackShare (EV mass through states without a stored strategy) < CONTINUATION_FALLBACK_MAX
 *   range-fallback           uniform-fallback mass share of every seat's range (--ranges uniformMass / mass, or --node reachUsesUniform) <= RANGE_FALLBACK_MAX
 *   hu-exploitability        two seats, chip: EXACT best response (--gain exact / exact-hu, or the DCFR exploitability of the stored strategy):
 *                            exploitability = NashConv / 2 in bb and in % of the starting pot <= HU_EXPLOITABILITY_MAX_PCT_POT
 *   multiway-deviation-gain  more than two seats: --gain sampled (one-decision deviation) gain with its 95 % interval: a LOWER BOUND on the
 *                            seat's best-response gain. FAIL when the lower end of the interval is above DEVIATION_GAIN_MAX_PCT_POT % of the
 *                            pot (the strategy is shown to be exploitable); a PASS does not show the strategy is close to equilibrium.
 *   value-stability          0.37.0 Milestone 6.6 (package Q, design 3.2 item 3; REPORTED, NOT GATING - REPORTED_CHECKS): K >= MIN_SEEDS
 *                            independent seeds of one decision: the 95 % half width of ONE run's value implied by the seed spread,
 *                            t(K-1) x sd x sqrt(1 + 1/K) (a prediction interval), of the hero hand's node value and of the EV of every action
 *                            whose mean average frequency is >= VALUE_STABILITY.ACTION_FREQ_MIN, against the FROZEN ev-ci95 threshold
 *                            EV_CI95_HALF_MAX_PCT_POT % of the pot. classify() never lets this check change a result class; the 6.5 gate is
 *                            unchanged. Multiway: labelled "no uniqueness theorem; stability, not accuracy" (docs/EV-AND-FALLBACK-0.37.0-M6.6.md).
 *
 * Result classes (RESULT_CLASSES, design 0.3 item 2 and section 4), decided by classify() in this order (RULES):
 *   unsupported              the model cannot represent the spot (a refusal code is given)
 *   precomputed              a chart / precomputed strategy (source kind precomputed)
 *   exact                    an independently derived closed form / exhaustive enumeration, or an exact best response whose gain is
 *                            <= EXACT_GAIN_TOL (1e-9 bb) for every seat
 *   insufficiently-trained   a native result where a REQUIRED check (row-trained, visits) is not PASS, or any check that ran FAILED
 *   approximate              a native result whose required checks passed and no check failed (checks not run are listed, not passed)
 * No result is ever given a "GTO percentage"; nothing here computes one. */
const A = require('./analyzer.cjs'), L = require('./linked-analyzer.cjs');

const RESULT_CLASSES = Object.freeze(['exact', 'approximate', 'precomputed', 'insufficiently-trained', 'unsupported']);
const STATUS = Object.freeze({ PASS: 'PASS', FAIL: 'FAIL', NOT_RUN: 'NOT RUN' });
const CHECKS = Object.freeze({
  ROW_TRAINED: 'row-trained', VISITS: 'visits', SEED_STABILITY: 'seed-stability', BUDGET_STABILITY: 'budget-stability', EV_CI95: 'ev-ci95',
  CONTINUATION_FALLBACK: 'continuation-fallback', RANGE_FALLBACK: 'range-fallback', HU_EXPLOITABILITY: 'hu-exploitability', MULTIWAY_DEVIATION_GAIN: 'multiway-deviation-gain',
  VALUE_STABILITY: 'value-stability',            // 0.37.0 Milestone 6.6: reported, not gating (REPORTED_CHECKS)
});
const REQUIRED_CHECKS = Object.freeze([CHECKS.ROW_TRAINED, CHECKS.VISITS]);
// 0.37.0 Milestone 6.6 (design 3.2 item 3): checks that are measured and reported but never change a result class (the gate stays as in 6.5)
const REPORTED_CHECKS = Object.freeze([CHECKS.VALUE_STABILITY]);
// the action selection of value-stability (design 3.2 item 3: "every action whose average frequency >= 0.05"); not a quality threshold:
// the threshold of the check is the frozen THRESHOLDS.EV_CI95_HALF_MAX_PCT_POT
const VALUE_STABILITY = Object.freeze({ ACTION_FREQ_MIN: 0.05 });
const THRESHOLDS = Object.freeze({
  MIN_SEEDS: 3,                                   // seed stability needs at least this many independent seeds
  SEED_SPREAD_MAX: 0.05,                          // largest (max - min) of an action frequency over the seeds
  BUDGET_DIFF_MAX: 0.05,                          // largest |f(2B) - f(B)| of an action frequency (seed means)
  EV_CI95_HALF_MAX_PCT_POT: 2,                    // EV 95 % half-width, % of the starting pot
  CONTINUATION_FALLBACK_MAX: A.FALLBACK_HIGH,     // 0.25, the 6.4 EV fallback rule (fails at >= this share)
  RANGE_FALLBACK_MAX: L.THRESHOLDS.RANGE_FALLBACK_MAX,             // 0.25, design 3 item 4 (fails above this share)
  HU_EXPLOITABILITY_MAX_PCT_POT: L.THRESHOLDS.HU_EXPLOITABILITY_MAX_PCT,  // 1 % of the pot, the linked analysis' DCFR rule
  DEVIATION_GAIN_MAX_PCT_POT: 1,                  // sampled lower bound: its 95 % lower end above this % of the pot -> FAIL
  EXACT_GAIN_TOL: 1e-9,                           // design 4: exact best response with gain 0 within 1e-9 (bb)
  UNIFORM_TOLERANCE: L.THRESHOLDS.UNIFORM_TOLERANCE,  // 1e-12: an exactly uniform average is the starting strategy
  STABILITY_ROW_REACH_MIN: 0.01,                  // stability rows: every hand that reaches the node with own probability >= this (reach / weight)
});
const RULES = Object.freeze([
  { resultClass: 'unsupported', rule: 'R1 unsupported: a refusal code (the model cannot represent the spot)' },
  { resultClass: 'precomputed', rule: 'R2 precomputed: the strategy comes from a chart / precomputed source' },
  { resultClass: 'exact', rule: 'R3 exact: an independent closed form or exhaustive enumeration, or an exact best response with every seat gain <= EXACT_GAIN_TOL' },
  { resultClass: 'insufficiently-trained', rule: 'R4 insufficiently-trained: a required check (row-trained, visits) not PASS, or a check that ran FAILED' },
  { resultClass: 'approximate', rule: 'R5 approximate: a trained native result whose required checks passed and no check failed' },
]);

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const check = (id, status, o) => Object.assign({ id, status, measured: null, threshold: null, unit: null, method: null, detail: null }, o || {});
const notRun = (id, why) => check(id, STATUS.NOT_RUN, { detail: why });

// ---------------------------------------------------------------------------------------------------------------- statistics
// Student t 0.975 quantiles, df 1..30 (standard table); above 30 the normal 1.96 is used.
const T975 = Object.freeze([12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.16, 2.145, 2.131, 2.12, 2.11, 2.101, 2.093, 2.086,
  2.08, 2.074, 2.069, 2.064, 2.06, 2.056, 2.052, 2.048, 2.045, 2.042]);
const t975 = (df) => (df >= 1 && df <= 30 ? T975[df - 1] : 1.96);
/** mean, sample standard deviation, min, max, spread and the Student-t 95 % interval of the mean of independent values. */
function summary(values) {
  const v = values.filter(fin), n = v.length;
  if (!n) return { n: 0, mean: null, sd: null, min: null, max: null, spread: null, ci95: null, halfWidth: null };
  const mean = v.reduce((a, b) => a + b, 0) / n, sd = n > 1 ? Math.sqrt(v.reduce((a, b) => a + (b - mean) * (b - mean), 0) / (n - 1)) : 0;
  const hw = n > 1 ? (t975(n - 1) * sd) / Math.sqrt(n) : null;
  return { n, mean, sd, min: Math.min(...v), max: Math.max(...v), spread: Math.max(...v) - Math.min(...v), ci95: hw === null ? null : [mean - hw, mean + hw], halfWidth: hw };
}
/** Per action: summary over K frequency vectors (one per seed). maxSpread = the largest spread of any action. */
function frequencySpread(vectors) {
  const vs = (vectors || []).filter((x) => Array.isArray(x) && x.length);
  if (!vs.length) return { seeds: 0, actions: [], maxSpread: null };
  const nA = vs[0].length; if (vs.some((x) => x.length !== nA)) throw new Error('frequency vectors differ in length');
  const actions = []; for (let a = 0; a < nA; a++) actions.push(summary(vs.map((x) => x[a])));
  return { seeds: vs.length, actions, maxSpread: Math.max(...actions.map((s) => s.spread)) };
}

// ---------------------------------------------------------------------------------------------------------------- checks
/** row-trained: the hand item of an mwcli --node output (by range index i, or the only item) has a found key / stored row and a
 *  non-uniform average. */
function checkRowTrained(nodeOut, i) {
  const items = nodeOut && nodeOut.hands && Array.isArray(nodeOut.hands.items) ? nodeOut.hands.items : null;
  if (!items) return notRun(CHECKS.ROW_TRAINED, 'no --node hand items');
  const it = i === undefined ? (items.length === 1 ? items[0] : null) : items.find((x) => x.i === i);
  if (!it) return check(CHECKS.ROW_TRAINED, STATUS.FAIL, { detail: 'the hand is not in the node output' });
  if (it.blocked) return check(CHECKS.ROW_TRAINED, STATUS.FAIL, { detail: 'the hand is blocked by the board' });
  const found = it.key ? it.key.found === true : it.row === true;
  if (!found || it.row === false) return check(CHECKS.ROW_TRAINED, STATUS.FAIL, { measured: { found, row: it.row }, detail: 'no stored strategy row for the hand' });
  const av = it.average;
  if (!Array.isArray(av) || av.length < 1 || av.some((p) => !fin(p))) return check(CHECKS.ROW_TRAINED, STATUS.FAIL, { detail: 'no average strategy' });
  const uniform = av.length >= 2 && av.every((p) => Math.abs(p - 1 / av.length) <= THRESHOLDS.UNIFORM_TOLERANCE);
  return check(CHECKS.ROW_TRAINED, uniform ? STATUS.FAIL : STATUS.PASS, { measured: { average: av }, threshold: THRESHOLDS.UNIFORM_TOLERANCE, method: 'stored average strategy of the hand',
    detail: uniform ? 'the stored average is exactly uniform (the starting strategy)' : 'stored, non-uniform average' });
}
/** visits: node.visited and no decision child left unvisited (childVisited false). */
function checkVisits(nodeOut) {
  const n = nodeOut && nodeOut.node; if (!isObj(n)) return notRun(CHECKS.VISITS, 'no --node output');
  const unvisited = (nodeOut.actions || []).filter((a) => a.childVisited === false).map((a) => a.slot);
  const ok = n.visited === true && unvisited.length === 0;
  return check(CHECKS.VISITS, ok ? STATUS.PASS : STATUS.FAIL, { measured: { visited: n.visited === true, unvisitedChildSlots: unvisited }, method: 'mwcli --node visited / childVisited',
    detail: ok ? 'node and every decision child visited' : n.visited !== true ? 'the node was never visited in training' : 'decision children never visited: slots ' + unvisited.join(', ') });
}
/** seed-stability over K frequency vectors (aggregate or one hand, one per seed). */
function checkSeedStability(vectors, opts) {
  const thr = (opts && opts.max) || THRESHOLDS.SEED_SPREAD_MAX, minSeeds = (opts && opts.minSeeds) || THRESHOLDS.MIN_SEEDS, s = frequencySpread(vectors);
  if (s.seeds < minSeeds) return notRun(CHECKS.SEED_STABILITY, s.seeds + ' seed(s); at least ' + minSeeds + ' independent seeds are needed');
  return check(CHECKS.SEED_STABILITY, s.maxSpread <= thr ? STATUS.PASS : STATUS.FAIL, { measured: s.maxSpread, threshold: thr, unit: 'frequency (0..1)', method: 'max - min of an action frequency over ' + s.seeds + ' seeds', detail: s });
}
/** budget-stability: frequencies (seed means) at B and at 2B. */
function checkBudgetStability(freqB, freq2B, opts) {
  const thr = (opts && opts.max) || THRESHOLDS.BUDGET_DIFF_MAX;
  if (!Array.isArray(freqB) || !Array.isArray(freq2B)) return notRun(CHECKS.BUDGET_STABILITY, 'needs frequencies at budget B and 2B');
  if (freqB.length !== freq2B.length) throw new Error('frequency vectors differ in length');
  if ((opts && opts.budget !== undefined && opts.budget2 !== undefined) && opts.budget2 !== 2 * opts.budget) return notRun(CHECKS.BUDGET_STABILITY, 'the second budget is not 2B');
  const d = Math.max(...freqB.map((f, a) => Math.abs(freq2B[a] - f)));
  return check(CHECKS.BUDGET_STABILITY, d <= thr ? STATUS.PASS : STATUS.FAIL, { measured: d, threshold: thr, unit: 'frequency (0..1)', method: 'max |f(2B) - f(B)| of an action frequency', detail: { freqB, freq2B, budget: opts && opts.budget, budget2: opts && opts.budget2 } });
}
/** ev-ci95: from one --ev output (sampled: the engine's ci95 of every action of the range, or of every hand) or from per-seed EVs
 *  ({seedEvs: [[ev per action] per seed]}: Student t over the seeds). pot: the starting pot in bb. */
function checkEvCi95(input, pot) {
  if (!(fin(pot) && pot > 0)) throw new Error('pot must be > 0 bb');
  const thrBb = (THRESHOLDS.EV_CI95_HALF_MAX_PCT_POT / 100) * pot;
  let hw = null, method = null;
  if (input && Array.isArray(input.seedEvs)) {
    const nA = input.seedEvs[0] ? input.seedEvs[0].length : 0, per = [];
    for (let a = 0; a < nA; a++) per.push(summary(input.seedEvs.map((e) => e[a])));
    if (per.some((s) => s.halfWidth === null)) return notRun(CHECKS.EV_CI95, 'fewer than 2 seeds');
    hw = Math.max(...per.map((s) => s.halfWidth)); method = 'Student t 95 % interval of the mean EV over ' + input.seedEvs.length + ' seeds (each action)';
  } else if (input && isObj(input.ev)) {
    const ev = input.ev, rows = ev.range ? [ev.range] : (ev.hands || []);
    if (ev.status !== 'completed') return check(CHECKS.EV_CI95, STATUS.FAIL, { detail: 'the EV did not complete (status ' + ev.status + ')' });
    const exact = rows.length && rows.every((r) => r.method === 'exact');
    if (exact) return check(CHECKS.EV_CI95, STATUS.PASS, { measured: 0, threshold: thrBb, unit: 'bb', method: 'exact EV (enumerated, no sampling error)' });
    const widths = []; for (const r of rows) for (const c of r.ci95 || []) if (Array.isArray(c) && fin(c[0]) && fin(c[1])) widths.push((c[1] - c[0]) / 2);
    if (!widths.length) return notRun(CHECKS.EV_CI95, 'no ci95 in the EV output');
    hw = Math.max(...widths); method = 'engine sampled EV ci95 (per action, unadjusted)';
  } else return notRun(CHECKS.EV_CI95, 'no EV');
  return check(CHECKS.EV_CI95, hw <= thrBb ? STATUS.PASS : STATUS.FAIL, { measured: hw, threshold: thrBb, unit: 'bb', method, detail: { halfWidthPctPot: (100 * hw) / pot, thresholdPctPot: THRESHOLDS.EV_CI95_HALF_MAX_PCT_POT } });
}
/** continuation-fallback: the share of EV probability mass that passed through states without a stored average (uniform substituted). */
function checkContinuationFallback(evOut) {
  const cov = evOut && evOut.coverage; if (!isObj(cov)) return notRun(CHECKS.CONTINUATION_FALLBACK, 'no --ev coverage');
  let share = fin(cov.maxActionFallbackShare) ? cov.maxActionFallbackShare : null;
  if (share === null) { const s = []; for (const h of (evOut.hands || []).concat(evOut.range ? [evOut.range] : [])) for (const x of h.fallbackShare || []) if (fin(x)) s.push(x); share = s.length ? Math.max(...s) : null; }
  if (share === null) return notRun(CHECKS.CONTINUATION_FALLBACK, 'no fallback share in the EV output');
  return check(CHECKS.CONTINUATION_FALLBACK, share < THRESHOLDS.CONTINUATION_FALLBACK_MAX ? STATUS.PASS : STATUS.FAIL, { measured: share, threshold: THRESHOLDS.CONTINUATION_FALLBACK_MAX, unit: 'share of EV mass',
    method: '--ev coverage.maxActionFallbackShare', detail: { influence: cov.influence || null } });
}
/** Range fallback share of one seat: from a --ranges seat entry ({mass, uniformMass}) or from --node hand items (reach, reachUsesUniform). */
function rangeFallbackShare(x) {
  if (isObj(x) && fin(x.mass) && fin(x.uniformMass)) return { mass: x.mass, uniformMass: x.uniformMass, share: x.mass > 0 ? x.uniformMass / x.mass : 0, method: '--ranges uniformMass / mass' };
  const items = x && x.hands && Array.isArray(x.hands.items) ? x.hands.items : Array.isArray(x) ? x : null;
  if (!items) return null;
  let mass = 0, uni = 0; for (const it of items) { if (!fin(it.reach)) continue; mass += it.reach; if (it.reachUsesUniform) uni += it.reach; }
  return { mass, uniformMass: uni, share: mass > 0 ? uni / mass : 0, method: '--node reach / reachUsesUniform' };
}
/** range-fallback over every seat given (array of --ranges seat entries or --node outputs). */
function checkRangeFallback(seats) {
  const shares = (seats || []).map(rangeFallbackShare).filter(Boolean);
  if (!shares.length) return notRun(CHECKS.RANGE_FALLBACK, 'no range output');
  const m = Math.max(...shares.map((s) => s.share));
  return check(CHECKS.RANGE_FALLBACK, m <= THRESHOLDS.RANGE_FALLBACK_MAX ? STATUS.PASS : STATUS.FAIL, { measured: m, threshold: THRESHOLDS.RANGE_FALLBACK_MAX, unit: 'share of range mass', method: shares[0].method, detail: shares });
}
/** Exploitability from an exact --gain output (method exact or exact-hu, two seats, chip): NashConv / 2 in bb and in % of the pot. */
function exploitabilityFromGain(gainOut, pot) {
  if (!isObj(gainOut) || !Array.isArray(gainOut.seats)) return null;
  const m = gainOut.method;
  if (!(m === 'exact' || m === 'exact-hu') || gainOut.seats.length !== 2 || !(fin(pot) && pot > 0)) return null;
  const gains = gainOut.seats.map((s) => s.gain); if (!gains.every(fin)) return null;
  const nc = fin(gainOut.nashConv) ? gainOut.nashConv : gains[0] + gains[1], bb = fin(gainOut.exploitability) ? gainOut.exploitability : nc / 2;
  return { bb, pctPot: (100 * bb) / pot, nashConv: nc, seatGains: gains, unit: 'bb', potBb: pot,
    method: m === 'exact-hu' ? 'exact best response (mwcli --gain exact-hu, heads-up vector best response)' : 'exact best response (mwcli --gain exact)' };
}
/** Exploitability of a DCFR solution (--hu-solve / --hu-check64): % of the pot as the solver reports it (within the bet-size tree). */
function exploitabilityFromDcfr(solveOut, check64Out, pot) {
  if (!isObj(solveOut) || !fin(solveOut.exploitabilityPct)) return null;
  const d = check64Out && isObj(check64Out.double) ? check64Out.double : null;
  return { bb: solveOut.exploitabilityChips, pctPot: solveOut.exploitabilityPct, double: d ? { bb: d.chips, pctPot: d.pct } : null, unit: 'bb', potBb: pot === undefined ? null : pot,
    method: 'exact best response of the DCFR solver (exploitability within the solved bet-size tree' + (d ? '; --hu-check64 double precision' : '') + ')' };
}
/** hu-exploitability check from exploitabilityFromGain / exploitabilityFromDcfr. */
function checkHuExploitability(expl) {
  if (!expl) return notRun(CHECKS.HU_EXPLOITABILITY, 'no exact best response (needs two seats, chip utility, method exact / exact-hu, or a DCFR solution)');
  const pct = expl.double ? Math.max(expl.pctPot, expl.double.pctPot) : expl.pctPot;
  return check(CHECKS.HU_EXPLOITABILITY, pct <= THRESHOLDS.HU_EXPLOITABILITY_MAX_PCT_POT ? STATUS.PASS : STATUS.FAIL, { measured: pct, threshold: THRESHOLDS.HU_EXPLOITABILITY_MAX_PCT_POT, unit: '% of the pot', method: expl.method,
    detail: { bb: expl.bb, pctPot: expl.pctPot, double: expl.double || null } });
}
/** Multiway one-decision deviation gains from a --gain sampled output: per seat mean, stdErr, ci95 (bb and % of the pot), LOWER BOUND. */
function deviationGains(gainOut, pot) {
  if (!isObj(gainOut) || gainOut.method !== 'sampled' || !Array.isArray(gainOut.seats) || !(fin(pot) && pot > 0)) return null;
  return gainOut.seats.filter((s) => isObj(s.gain) && fin(s.gain.mean)).map((s) => ({ seat: s.seat, node: s.node || null, mean: s.gain.mean, stdErr: s.gain.stdErr, ci95: s.gain.ci95,
    pctPot: { mean: (100 * s.gain.mean) / pot, ci95: Array.isArray(s.gain.ci95) ? s.gain.ci95.map((x) => (100 * x) / pot) : null }, unit: 'bb', potBb: pot,
    bound: 'lower bound', method: 'sampled one-decision deviation gain (mwcli --gain sampled): a lower bound on the seat best-response gain, not exploitability' }));
}
function checkMultiwayDeviationGain(gains) {
  if (!gains || !gains.length) return notRun(CHECKS.MULTIWAY_DEVIATION_GAIN, 'no sampled deviation gain');
  const lows = gains.map((g) => (g.pctPot.ci95 ? g.pctPot.ci95[0] : g.pctPot.mean)), worst = Math.max(...lows);
  return check(CHECKS.MULTIWAY_DEVIATION_GAIN, worst > THRESHOLDS.DEVIATION_GAIN_MAX_PCT_POT ? STATUS.FAIL : STATUS.PASS, { measured: worst, threshold: THRESHOLDS.DEVIATION_GAIN_MAX_PCT_POT, unit: '% of the pot (lower end of the 95 % interval)',
    method: gains[0].method, detail: { seats: gains, note: 'lower bound: a PASS does not show that the strategy is close to equilibrium' } });
}

/** value-stability (0.37.0 Milestone 6.6, design 3.2 item 3; reported, not gating). input: {seeds: [{seed, nodeValue (bb, the hero hand's
 *  value at the node under the stored policy), actions: [{id, frequency, ev}]}], players: 2 | n, route}. pot: the starting pot (bb).
 *  Per series (node value, and each action whose mean frequency over the seeds is >= VALUE_STABILITY.ACTION_FREQ_MIN): the Student-t
 *  prediction half width t975(K-1) x sd x sqrt(1 + 1/K) of one run's value; measured = the largest; PASS when <= 2 % of the pot. */
function checkValueStability(input, pot, opts) {
  const x = isObj(input) ? input : {}, seeds = Array.isArray(x.seeds) ? x.seeds.filter(isObj) : [], minSeeds = (opts && opts.minSeeds) || THRESHOLDS.MIN_SEEDS;
  if (!(fin(pot) && pot > 0)) throw new Error('pot must be > 0 bb');
  const thrBb = (THRESHOLDS.EV_CI95_HALF_MAX_PCT_POT / 100) * pot, multiway = fin(x.players) && x.players > 2;
  // two players are zero-sum only with chip payoffs and no rake (rake removes chips; ICM payouts are not zero-sum in chips): the
  // uniqueness of the GAME value is stated only then; payoff / rake not given = zero-sum not established
  const zeroSum = x.payoff === 'chip' && x.rake === false;
  const label = multiway ? 'multiway: no uniqueness theorem; stability, not accuracy'
    : zeroSum ? 'two players, zero-sum: the game value is unique; per-hand node values and action EVs are equal across equilibria only in special cases (docs/EV-AND-FALLBACK-0.37.0-M6.6.md section 4) - a spread measures non-convergence OR several equilibria; stability, not accuracy'
      : 'two players, not established as chip zero-sum (' + (x.payoff === undefined || x.payoff === null ? 'payoff not given' : 'payoff ' + x.payoff) + ', ' + (x.rake === true ? 'rake' : x.rake === false ? 'no rake' : 'rake not given') + '): no uniqueness theorem; stability, not accuracy';
  if (seeds.length < minSeeds) return check(CHECKS.VALUE_STABILITY, STATUS.NOT_RUN, { detail: seeds.length + ' seed(s); at least ' + minSeeds + ' independent seeds are needed', unit: 'bb' });
  const series = [], half = (v) => { const s = summary(v); return s.n >= 2 ? Object.assign(s, { predictionHalfWidth: t975(s.n - 1) * s.sd * Math.sqrt(1 + 1 / s.n) }) : Object.assign(s, { predictionHalfWidth: null }); };
  const nv = seeds.map((s) => s.nodeValue);
  if (nv.every(fin)) series.push(Object.assign({ what: 'node value (hero hand)', id: null, values: nv }, half(nv)));
  const ids = []; for (const s of seeds) for (const a of s.actions || []) if (isObj(a) && typeof a.id === 'string' && !ids.includes(a.id)) ids.push(a.id);
  const skipped = [];
  for (const id of ids) {
    const per = seeds.map((s) => (s.actions || []).find((a) => isObj(a) && a.id === id) || null);
    const fr = per.map((a) => (a && fin(a.frequency) ? a.frequency : null)), ev = per.map((a) => (a && fin(a.ev) ? a.ev : null));
    const meanF = fr.every(fin) ? fr.reduce((p, q) => p + q, 0) / fr.length : null;
    if (!(fin(meanF) && meanF >= VALUE_STABILITY.ACTION_FREQ_MIN)) { skipped.push({ id, meanFrequency: meanF, reason: meanF === null ? 'frequency missing in a seed' : 'mean average frequency below ' + VALUE_STABILITY.ACTION_FREQ_MIN }); continue; }
    if (!ev.every(fin)) { skipped.push({ id, meanFrequency: meanF, reason: 'EV missing in a seed' }); continue; }
    series.push(Object.assign({ what: 'action EV', id, meanFrequency: meanF, values: ev }, half(ev)));
  }
  const hws = series.map((s) => s.predictionHalfWidth).filter(fin);
  if (!hws.length) return check(CHECKS.VALUE_STABILITY, STATUS.NOT_RUN, { detail: 'no value series with a number in every seed', unit: 'bb' });
  const m = Math.max(...hws);
  return check(CHECKS.VALUE_STABILITY, m <= thrBb ? STATUS.PASS : STATUS.FAIL, { measured: m, threshold: thrBb, unit: 'bb',
    method: 'Student-t 95 % prediction half width of one run, t975(K-1) x sd x sqrt(1 + 1/K), over ' + seeds.length + ' independent seeds (node value of the hero hand and EV of every action with mean frequency >= ' + VALUE_STABILITY.ACTION_FREQ_MIN + '); reported, not gating',
    detail: { label, players: fin(x.players) ? x.players : null, zeroSum: multiway ? false : zeroSum, route: x.route || null, seeds: seeds.map((s) => s.seed), series, skipped, thresholdPctPot: THRESHOLDS.EV_CI95_HALF_MAX_PCT_POT, halfWidthPctPot: (100 * m) / pot, gating: false } });
}

// ---------------------------------------------------------------------------------------------------------------- classes
/** classify({unsupported: code?, source: 'native'|'precomputed', closedForm: bool, exactGains: [bb per seat] (exact best response),
 *            checks: [check]}) -> {resultClass, rule, reasons, required, failed, notRun}. Rules R1..R5 in RULES order. */
function classify(input) {
  const x = isObj(input) ? input : {}, checks = Array.isArray(x.checks) ? x.checks : [];
  const failed = checks.filter((c) => c.status === STATUS.FAIL).map((c) => c.id), notRunIds = checks.filter((c) => c.status === STATUS.NOT_RUN).map((c) => c.id);
  const out = (cls, reasons) => ({ resultClass: cls, rule: RULES.find((r) => r.resultClass === cls).rule, reasons, failed, notRun: notRunIds, gtoClaim: false, accuracyVerified: false });
  if (x.unsupported) return out('unsupported', ['refusal code ' + x.unsupported]);
  if (x.source === 'precomputed') return out('precomputed', ['precomputed strategy']);
  if (x.closedForm === true) return out('exact', ['independent closed form / exhaustive enumeration']);
  if (Array.isArray(x.exactGains) && x.exactGains.length && x.exactGains.every((g) => fin(g) && Math.abs(g) <= THRESHOLDS.EXACT_GAIN_TOL)) return out('exact', ['exact best response: every seat gain within ' + THRESHOLDS.EXACT_GAIN_TOL + ' bb']);
  const reasons = [];
  for (const id of REQUIRED_CHECKS) { const c = checks.find((k) => k.id === id); if (!c) reasons.push('required check ' + id + ' missing'); else if (c.status !== STATUS.PASS) reasons.push('required check ' + id + ' ' + c.status); }
  for (const id of failed) if (!REQUIRED_CHECKS.includes(id) && !REPORTED_CHECKS.includes(id)) reasons.push('check ' + id + ' FAIL');   // 6.6: reported checks never gate
  if (reasons.length) return out('insufficiently-trained', reasons);
  return out('approximate', ['trained native result; required checks passed; no check failed' + (notRunIds.length ? ' (not run: ' + notRunIds.join(', ') + ')' : '')]);
}

module.exports = Object.freeze({ RESULT_CLASSES, STATUS, CHECKS, REQUIRED_CHECKS, REPORTED_CHECKS, VALUE_STABILITY, THRESHOLDS, RULES, T975, t975, summary, frequencySpread, checkValueStability,
  checkRowTrained, checkVisits, checkSeedStability, checkBudgetStability, checkEvCi95, checkContinuationFallback, rangeFallbackShare, checkRangeFallback,
  exploitabilityFromGain, exploitabilityFromDcfr, checkHuExploitability, deviationGains, checkMultiwayDeviationGain, classify });
