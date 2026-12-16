'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.5 (package T): LINKED ANALYSIS - one recorded decision on any street (Node only, OFFLINE replay).
 *
 * Design sections 3 and 7.2. A preflop decision is the 6.4 analysis (analysis/analyzer.cjs createAnalyzer65) wrapped into a version-2
 * result (route preflop-mccfr). A postflop decision on street X with root street R (opts.rootStreet, default X) is solved by STAGES:
 *   stage 0   preflop MCCFR study of the recorded preflop line (src/solver-translate-535.js, budget budgets.preflop) -> each flop seat's
 *             range at the first flop decision: engine.ranges (--ranges when the engine lists it, else one --node per seat), path = the
 *             recorded preflop slots, board = the flop cards. weight(combo) = the engine's reach (combo weight x the seat's own average
 *             strategy probabilities on the path; the uniform fallback where a row has no average: rangeFallbackShare = uniformMass / mass)
 *   stage s   (flop .. the street before R) a study rooted at s with those ranges (src/solver-translate-536.js):
 *             3..6 live seats: MCCFR postflop root, ranges at the next street's first decision as in stage 0;
 *             2 live seats: the DCFR solver (--hu-solve), ranges propagated along the recorded actions of the street
 *             (weight x the combo's average-strategy probability of each recorded action, --hu-node per recorded node; the card dealt
 *             next removes the combos it blocks), cross-checked against the reach the engine prints at the next street's first node
 *   final     the study rooted at R with those ranges: MCCFR (--node hero row, --ev status completed) or DCFR (--hu-node: strategy row,
 *             action EVs from evActions; exploitability of the stored strategy from --hu-solve and --hu-check64)
 * opts.rootRanges 'uniform' or {tableSeat: {weights, source}} replaces the chain: one study at R with those ranges (labelled).
 *
 * Every stage records spec / cfg SHA-256, state / solution SHA-256, deals or iterations, time, memory, rows, range masses, the range
 * fallback share of every seat, the hero row status (final stage) and, for DCFR, the exploitability. Result: src/solver-analysis-result.js
 * version 2 (route, rootStreet, resultClass, linked.stages); every recommendation passes src/decision-validator.js (rootStreet R: the
 * node history is the recorded line from R; the earlier streets are covered by the stages, checked in linked.lineCoverage).
 *
 * Result classes (THRESHOLDS, named): a native result is 'approximate' (a trained strategy; never 'exact' here). It becomes
 * 'insufficiently-trained' (source none, no actions; the numbers only in source.detail.withheld) when
 *   - a stage range has rangeFallbackShare > RANGE_FALLBACK_MAX (0.25) for any seat (design 3 item 4) - unless opts.overrideRangeFallback
 *     (then kept, warning range-fallback-override, labelled in the source label),
 *   - the hero node was not visited or the hero hand has no trained row (MCCFR), or
 *   - the DCFR exploitability is above HU_EXPLOITABILITY_MAX_PCT (1 % of the pot) after maxIter.
 * Anything the model cannot represent is 'unsupported' with the translator's code (missing-ranges, unsupported-players, unsupported-size,
 * engine-feature-missing, engine-rules-mismatch, no-decision, ...). A heads-up stage needs capabilities.huSolver; without it the stage is
 * refused engine-feature-missing unless opts.huFallback 'mw-mccfr' (MCCFR postflop route, labelled mw-route-for-heads-up); 'mw-mccfr-always' (package M2, study comparison rows) uses that route even when the engine has DCFR.
 *
 * API: createLinkedAnalyzer(cfg) -> {analyze(record, k, opts), close(), manager}; analyzeLinked(record, k, opts, cfg); normaliseLinked(opts);
 *      THRESHOLDS, DEFAULTS. cfg: {engineManager | engine | root, env, dataDir, platform, engineChildEnv, workBase, tool}.
 *      opts: the 6.4 options (source, limits{threads, memMiB, timeoutMs, evSamples, evSeed}, evMethod, ev, seed, menus) plus
 *      budgets{preflop, flop, turn, river} (MCCFR deals per stage), hu{maxIter, targetPct, checkEvery, core}, huFallback 'refuse'|'mw-mccfr'|'mw-mccfr-always',
 *      rangeMethod 'auto'|'ranges'|'node', rootStreet 'auto'|'flop'|'turn'|'river', rootRanges 'linked'|'uniform'|{seat:{weights,source}},
 *      overrideRangeFallback, heroFloor, keepFiles (tests: keep nothing else; default false), signal, onProgress, tool.
 *      opts.store / cfg.store (package P, optional): the hook of analysis/strategy-store.cjs analysisHook(store) {get, put} by key fields.
 *      An MCCFR stage state is reused only under design 2.4 (same canonical spec, deals, streams, seeds; a build the engine can reuse),
 *      or a smaller stored state of that spec is resumed to the stage budget; trained states are stored (copied). The outcome is in
 *      stage.measurements.store {hit: exact|resumed|trained, key, fromKey, fromDeals, origin, entryBuild, stored}; DCFR solutions and preflop decisions
 *      (6.4 path) are not stored. MCCFR stage thread counts are measurements (threadsRequested / threadsUsed of this analysis, null on a stored state).
 * 0.37.0 Milestone 6.6 (package H): opts.huTimeLimit {mode resource|fixed, safety, floorSeconds, ceilingSeconds, fixedSeconds,
 *      analysisDeadline exempt|cap} (analysis/hu-time-limit-0370m66.cjs; default: 1.5 x the measured time model, 3,600..14,400 s, the solve
 *      at most the remaining analysis time limits.timeoutMs (analysisDeadline cap, default; exempt = labelled opt-in of the benchmark
 *      tools); was a fixed 3,600 s), recorded in stage.timeLimit; opts.abstractUpstreamWhenOverMemory /
 *      abstractLaterStreetsWhenOverMemory (default false; analysis/abstraction-0370m66.cjs): a heads-up tree over memory is solved on a
 *      LABELLED abstracted tree (result class approximate-abstracted, warning abstracted-tree, every mapping in stage.abstraction and
 *      linked.abstraction); nothing fitting -> hu-memory-refused with every attempt listed.
 * No process is started here: the bridge starts mwcli. Never rejects. */
const path = require('node:path'), crypto = require('node:crypto');
const RH = require('../src/recorded-hand.js'), HR = require('../src/hand-replay.js'), T5 = require('../src/solver-translate-535.js'), T6 = require('../src/solver-translate-536.js');
const DV = require('../src/decision-validator.js'), R = require('../src/solver-analysis-result.js');
const MB = require('./mwcli-bridge.cjs'), EM = require('./engine-manager.cjs'), A = require('./analyzer.cjs');
const HWR = require('./hardware-rule-0370m65.cjs'), os = require('node:os');
const ET = require('./ev-two-stage-0370m66.cjs');   // 0.37.0 Milestone 6.6 (package Q): two-stage EV, EV policy, fallback by action
const HT = require('./hu-time-limit-0370m66.cjs'), AB = require('./abstraction-0370m66.cjs');   // 0.37.0 Milestone 6.6 (package H): DCFR time limit, labelled abstraction

const TOOL = 'analysis/linked-analyzer.cjs';
const THRESHOLDS = Object.freeze({
  RANGE_FALLBACK_MAX: 0.25,          // design 3 item 4: a stage range built with more uniform-fallback mass than this -> insufficiently-trained
  EV_FALLBACK_HIGH: A.FALLBACK_HIGH,  // the 6.4 EV continuation fallback warning (0.25)
  HU_EXPLOITABILITY_MAX_PCT: 1.0,     // DCFR: exploitability of the stored strategy (% of the pot) above this -> insufficiently-trained
  HU_FREQ_SUM_TOL: 0.005,             // node_info prints strategies with 4 decimals: |sum - 1| up to this is renormalised (labelled)
  RANGE_PROPAGATION_TOL: 2e-3,        // DCFR propagated weights vs the engine's reach print: never more than this (absolute cap)
  REACH_PRINT_ABS: 5e-6,              // node_info prints reach with 5 decimals (half a unit of the last place)
  STRATEGY_PRINT_ABS: 5e-5,           // node_info prints strategies with 4 decimals (half a unit of the last place)
  UNIFORM_TOLERANCE: 1e-12,           // an exactly uniform MCCFR average is the starting strategy (6.4 rule)
});
const DEFAULTS = Object.freeze({
  budgets: Object.freeze({ preflop: 500000, flop: 200000, turn: 200000, river: 200000 }),
  // heads-up DCFR stages (package M2, measured: docs/PERFORMANCE-0.37.0-M6.5.md section 9): threads 'auto' = limits.threads when the caller gives
  // it, else the measured DCFR thread rule (analysis/hardware-rule-0370m65.cjs recommendHuThreads); memMiB 'auto' =
  // limits.memMiB when the caller gives it, else 'hardware' (analysis/hardware-rule-0370m65.cjs recommendHuMemory: the hardware rule with a
  // 3072 MiB floor, never above its ceiling); a stage whose --hu-estimate is above memMiB is refused by the engine (hu-memory-refused, labelled)
  hu: Object.freeze({ maxIter: 1000, targetPct: 0.5, checkEvery: 10, core: 'auto', threads: 'auto', memMiB: 'auto' }),
  // package M2 (package C open decision a): a MCCFR training stopped by the engine's table limit (solver-training-incomplete, limitReached) is
  // retried at the next LOWER step of this ladder (labelled: warning budget-reduced-table-limit 'budget reduced: table limit', recorded in the
  // stage as budgetStepDown); budgetStepDown false refuses instead (the study tools measure the requested budget)
  budgetStepDown: Object.freeze([500000, 250000, 100000]),
  // package M2 (package C open decision b): EV samples of the final --ev when the caller gives no limits.evSamples, by the route of the final
  // stage (measured EV time and ci95 half width vs samples on CI, tools/ev-samples-0370m65.cjs: docs/PERFORMANCE-0.37.0-M6.5.md section 10).
  // 200,000 preflop: the slowest measured preflop EV took 58 s (A:t8:25bb:BB:facing-co-open, 1 thread; 138 s at 500,000), and a ci95
  // half width falls as N^-0.5; 200,000 postflop: every measured postflop cell passes ev-ci95 there, EV at most 2.2 s. qualityGate stays 'enforce'.
  evSamples: Object.freeze({ preflop: 200000, postflop: 200000 }),
  // 0.37.0 Milestone 6.6 (package Q, design 3.2 items 1 and 2): two-stage EV on (time budget of the second run 600,000 ms, configurable:
  // evTwoStage {enabled, timeBudgetMs}); EV policy auto = averageThenCurrent on an engine that lists it (5.37), else average (6.5)
  evTwoStage: Object.freeze({ enabled: true, timeBudgetMs: ET.DEFAULTS.timeBudgetMs }), evPolicy: 'auto',
  huFallback: 'refuse', rangeMethod: 'auto', rootStreet: 'auto', rootRanges: 'linked', overrideRangeFallback: false,
  // 0.37.0 Milestone 6.6 (package H, design 4 item 6): the DCFR solve limit from the measured time model (analysis/hu-time-limit-0370m66.cjs:
  // mode resource, safety 1.5, floor 3,600 s, ceiling 4 h, the solve at most the remaining limits.timeoutMs: analysisDeadline cap; exempt is a labelled opt-in); huTimeLimit {mode: 'fixed', fixedSeconds}
  // gives a fixed limit (6.5: 3,600 s)
  huTimeLimit: HT.DEFAULTS,
  // 0.37.0 Milestone 6.6 (package H, design 4 item 4): labelled abstraction of a heads-up tree that does not fit memory, OFF in the product
  // (analysis/abstraction-0370m66.cjs; BENCHMARK_SETTINGS turns the upstream one on for the package B benchmark, labelled)
  abstractUpstreamWhenOverMemory: AB.SETTINGS_DEFAULTS.abstractUpstreamWhenOverMemory, abstractLaterStreetsWhenOverMemory: AB.SETTINGS_DEFAULTS.abstractLaterStreetsWhenOverMemory,
  qualityGate: 'enforce',             // package C (Q-4, fix C-R2): 'enforce' (default, design 0.3 item 2 and section 4) = a failed analysis/quality.cjs check
                                      // makes the result insufficiently-trained; 'record' (opt-in, labelled) = the checks and class are attached, the
                                      // package T class is kept and a failed check is only the warning quality-check-failed (study tools, comparisons)
  intermediateHeroFloor: 1e-12,       // the actor of an intermediate stage's node is not the hero: its hand is kept only so the node is reported
});
// DCFR reproducibility, MEASURED with the scratch harness (solver.c of the 5.36 tree, generic core; docs/POSTFLOP-0.37.0-M6.5.md): 1 thread
// repeats bit for bit; with 2 or 4 threads a turn-rooted solve (chance nodes) gave a different solution on every run (solver.c pool_run:
// per-thread partial sums over dynamically claimed items), river-rooted solves were identical for 1/2/4 threads. Other cores: not measured.
const DCFR_REPRO = 'bit-for-bit repeatable only with 1 thread (measured, scratch harness, generic core: with 2 or 4 threads a solve with chance nodes differs from run to run); other cores not measured';
// package M2: the S2 build (det 1, fixed-order sums) repeats bit for bit for ANY thread count when checkEvery is set (schedule 'every': the check
// iterations do not depend on time); with the host schedule the check iterations depend on time (docs/PERFORMANCE-0.37.0-M6.5.md section 9)
const STREETS = Object.freeze(['preflop', 'flop', 'turn', 'river']), LEN = Object.freeze({ preflop: 0, flop: 3, turn: 4, river: 5 });
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const isInt = (v) => Number.isSafeInteger(v);
const sha256 = (t) => crypto.createHash('sha256').update(t).digest('hex');
const nowMs = () => Number(process.hrtime.bigint()) / 1e6;
const ms2 = (x) => Math.round(x * 100) / 100;
const r6 = (x) => (fin(x) ? Math.round(x * 1e6) / 1e6 : null);
const msgOf = (e) => (e && e.message ? e.message : String(e));
const warn = (code, message, extra) => Object.assign({ code, message: message || R.WARNING_CODES[code] || code }, extra || {});
const weightsSha = (w) => sha256(JSON.stringify(w));

/** Per-combo tolerance of a propagated weight vs the engine reach: w0 = the combo's weight at the street root, k = recorded actions of its side. */
const propagationTol = (w0, k) => Math.min(THRESHOLDS.RANGE_PROPAGATION_TOL, THRESHOLDS.REACH_PRINT_ABS + w0 * (k * THRESHOLDS.STRATEGY_PRINT_ABS * 1.001 + 1e-6) + 1e-9);

class StageRefusal extends Error { constructor(status, code, message, detail) { super(message); this.status = status; this.code = code; this.detail = detail || {}; } }
const refuseStage = (status, code, message, detail) => { throw new StageRefusal(status, code, message, detail); };


// ---------------------------------------------------------------------------------------------------------------- quality (Q-4)
// Package C (review finding Q-4 of package Q): every native result of the linked analysis carries the analysis/quality.cjs checks that
// ONE training can give, and the quality.cjs result class, in coverage.quality.checks / qualityClass / qualityClassification.
//   row-trained, visits            from the final --node output (MCCFR); DCFR: every combo of the solved tree has a strategy row and the
//                                  whole tree is solved (no sampling), so both PASS by construction (method says so)
//   ev-ci95, continuation-fallback from the final --ev output (status completed only; a partial EV FAILS ev-ci95; no EV run: NOT RUN;
//                                  an EV not in bb - ICM 'payout units' - makes ev-ci95 NOT RUN, its threshold is in bb: C-R1);
//                                  DCFR action EVs are exact within the tree (ev-ci95 PASS, measured 0); continuation: NOT RUN (no uniform fallback)
//   range-fallback                 every linked stage range ({mass, uniformMass} per seat); a preflop root: NOT RUN (full ranges, nothing built)
//   hu-exploitability              DCFR: the solver's exploitability of the stored strategy (and --hu-check64); MCCFR: NOT RUN (needs --gain)
//   multiway-deviation-gain        NOT RUN (needs a --gain sampled run)
//   seed-stability, budget-stability  NOT RUN here: they need several trainings (tools/decisions62-0370m65.cjs, tools/convergence-0370m65.cjs)
// qualityGate 'enforce' (default since the package C fix pass, finding C-R2; design 0.3 item 2: strategies whose quality checks fail are
// insufficiently-trained, section 4: approximate = trained AND the quality checks pass): a failed check (quality.cjs class
// insufficiently-trained) -> the result is insufficiently-trained (reasons listed, the numbers only as withheld detail).
// qualityGate 'record' (opt-in): the checks and class are attached, a failed check is the warning quality-check-failed and the package T
// class is kept; coverage.quality.gate says which gate was applied (the study tools use 'record' to report both columns).
const Qm = () => require('./quality.cjs');   // lazy: quality.cjs requires this module
/** C-R1: ev-ci95 compares the EV half-width with a threshold in bb (a share of the pot in bb). An EV in other units (ICM: 'payout units',
 *  the tournament equity of mw.cpp) cannot be compared with it: the check is NOT RUN (reason returned), never judged in the wrong unit. */
function nonBbUtility(evOut, utility) {
  const u = isObj(evOut) && isObj(evOut.utility) ? evOut.utility : null;
  const model = u && typeof u.model === 'string' ? u.model : utility || null, unit = u && typeof u.unit === 'string' ? u.unit : null;
  if (model && model !== 'chip') return 'EV utility ' + model + (unit ? ' (unit ' + unit + ')' : '') + ': the ev-ci95 threshold is in bb (' + 'a share of the pot), so the check cannot be judged in this unit';
  if (unit && unit.toLowerCase() !== 'bb') return 'EV unit ' + unit + ': the ev-ci95 threshold is in bb';
  return null;
}
const STUDY_ONLY = 'needs several trainings (K seeds / budgets B and 2B): run by the study tools (tools/decisions62-0370m65.cjs, tools/convergence-0370m65.cjs), not by one analysis';
function oneRunChecks(x) {
  const Q = Qm(), C = Q.CHECKS, nr = (id, why) => ({ id, status: Q.STATUS.NOT_RUN, measured: null, threshold: null, unit: null, method: null, detail: why });
  const pass = (id, method, detail, measured) => ({ id, status: Q.STATUS.PASS, measured: measured === undefined ? null : measured, threshold: null, unit: null, method, detail });
  const checks = [];
  if (x.kind === 'dcfr') {
    checks.push(pass(C.ROW_TRAINED, 'DCFR stores a strategy row for every combo of the solved tree', 'hero row sum ' + x.heroRowSum));
    checks.push(pass(C.VISITS, 'DCFR solves the whole bet-size tree (no sampling): every node is updated in every iteration', null));
    checks.push(x.evAvailable ? pass(C.EV_CI95, 'DCFR node_info evActions: exact within the solved tree (no sampling error)', null, 0) : nr(C.EV_CI95, 'no DCFR action EVs'));
    checks.push(nr(C.CONTINUATION_FALLBACK, 'not applicable: the DCFR strategy has no uniform fallback'));
  } else {
    checks.push(x.nodeOut ? Q.checkRowTrained(x.nodeOut, x.heroRangeIndex) : nr(C.ROW_TRAINED, 'no --node output'));
    checks.push(x.nodeOut ? Q.checkVisits(x.nodeOut) : nr(C.VISITS, 'no --node output'));
    const nb = x.evOut ? nonBbUtility(x.evOut, x.utility) : null;
    if (x.evOut && nb) { checks.push(nr(C.EV_CI95, nb)); checks.push(Q.checkContinuationFallback(x.evOut)); }
    else if (x.evOut && fin(x.potBB) && x.potBB > 0) { checks.push(x.evTwoStage ? ET.annotateEvCheck(Q.checkEvCi95({ ev: x.evOut }, x.potBB), x.evTwoStage) : Q.checkEvCi95({ ev: x.evOut }, x.potBB)); checks.push(Q.checkContinuationFallback(x.evOut)); }
    else { checks.push(nr(C.EV_CI95, x.evWhy || 'no EV run')); checks.push(nr(C.CONTINUATION_FALLBACK, x.evWhy || 'no EV run')); }
  }
  const seats = [];
  for (const st of x.stages || []) for (const [seat, m] of Object.entries(st.rangeMasses || {})) { const sh = (st.rangeFallbackShare || {})[seat]; if (fin(m) && fin(sh)) seats.push({ mass: m, uniformMass: sh * m, stage: st.index, seat: Number(seat) }); }
  checks.push(seats.length ? Q.checkRangeFallback(seats) : nr(C.RANGE_FALLBACK, x.rootStreet === 'preflop' ? 'preflop root: full 1326-hand ranges, no range was built' : 'no linked range (root ranges given or uniform)'));
  if (x.kind === 'dcfr') checks.push(Q.checkHuExploitability(Q.exploitabilityFromDcfr(x.solve, x.check64 && isObj(x.check64) ? { double: fin(x.check64.pct) ? { chips: x.check64.chips, pct: x.check64.pct } : (isObj(x.check64.double) ? x.check64.double : null) } : null, x.potBB)));
  else checks.push(nr(C.HU_EXPLOITABILITY, 'not computed by one analysis (needs --gain exact-hu on two chip seats)'));
  checks.push(nr(C.MULTIWAY_DEVIATION_GAIN, 'not computed by one analysis (needs --gain sampled)'));
  checks.push(nr(C.SEED_STABILITY, STUDY_ONLY)); checks.push(nr(C.BUDGET_STABILITY, STUDY_ONLY));
  // 0.37.0 Milestone 6.6 (design 3.2 item 3): value-stability needs >= 3 seeds (tools/stability-0370m66.cjs); reported, never gating
  checks.push(nr(C.VALUE_STABILITY, 'needs several independent seeds of the decision: run by tools/stability-0370m66.cjs (reported, not gating), not by one analysis'));
  const classification = Q.classify({ source: 'native', checks });
  return { checks, classification };
}
function attachQuality(quality, qc, gate) {
  if (!isObj(quality) || !qc) return quality;
  if (gate) quality.gate = gate;
  quality.checks = qc.checks; quality.qualityClass = qc.classification.resultClass; quality.qualityClassification = { rule: qc.classification.rule, reasons: qc.classification.reasons, failed: qc.classification.failed, notRun: qc.classification.notRun };
  return quality;
}
/** opts.onEngineOutputs(kind, value) (package C, additive): raw engine outputs for the study tools; never part of the result. */
function tapOut(ctx, kind, value) { if (typeof ctx.onEngineOutputs === 'function') { try { ctx.onEngineOutputs(kind, value); } catch (e) { /* ignored */ } } }
const failedChecks = (qc) => qc.checks.filter((c) => c.status === 'FAIL').map((c) => c.id + (fin(c.measured) ? ' (measured ' + r6(c.measured) + (fin(c.threshold) ? ', threshold ' + r6(c.threshold) : '') + (c.unit ? ' ' + c.unit : '') + ')' : ''));

/** Checks and completes the linked options (on top of the 6.4 request). {ok, request, linked, problems}. */
function normaliseLinked(opts) {
  const o = isObj(opts) ? opts : {}, problems = [];
  // 0.37.0 Milestone 6.6 (package Q, design 3.2 items 1-2): the linked analysis runs the two-stage EV and the EV policy 'auto' by default
  // (DEFAULTS.evTwoStage / evPolicy; request.evStages); evTwoStage false gives the one-run 6.5 EV
  const base = A.normaliseRequest(Object.assign({}, o, { source: o.source === undefined ? 'native' : o.source, evTwoStage: o.evTwoStage === undefined ? DEFAULTS.evTwoStage : o.evTwoStage, evPolicy: o.evPolicy === undefined ? DEFAULTS.evPolicy : o.evPolicy }));
  problems.push(...base.problems);
  const budgets = Object.assign({}, DEFAULTS.budgets);
  if (o.budgets !== undefined && !isObj(o.budgets)) problems.push('budgets must be an object');
  for (const [k, v] of Object.entries(isObj(o.budgets) ? o.budgets : {})) {
    if (!(k in budgets)) { problems.push('unknown budget ' + k); continue; }
    if (!isInt(v) || v < MB.LIMITS.deals.min || v > MB.LIMITS.deals.max) problems.push('budgets.' + k + ' must be ' + MB.LIMITS.deals.min + '..' + MB.LIMITS.deals.max + ' deals'); else budgets[k] = v;
  }
  const hu = Object.assign({}, DEFAULTS.hu);
  if (o.hu !== undefined && !isObj(o.hu)) problems.push('hu must be an object');
  for (const [k, v] of Object.entries(isObj(o.hu) ? o.hu : {})) {
    if (k === 'maxIter') { if (!isInt(v) || v < MB.HU_DEFAULTS.maxIter.min || v > MB.HU_DEFAULTS.maxIter.max) problems.push('hu.maxIter must be 1..49000'); else hu.maxIter = v; }
    else if (k === 'targetPct') { if (!fin(v) || v < MB.HU_DEFAULTS.targetPct.min || v > MB.HU_DEFAULTS.targetPct.max) problems.push('hu.targetPct must be 0.001..100'); else hu.targetPct = v; }
    else if (k === 'checkEvery') { if (!isInt(v) || v < 1 || v > 49000) problems.push('hu.checkEvery must be 1..49000'); else hu.checkEvery = v; }
    else if (k === 'core') { if (!MB.HU_DEFAULTS.cores.includes(v)) problems.push('hu.core must be ' + MB.HU_DEFAULTS.cores.join(', ')); else hu.core = v; }
    else if (k === 'threads') { if (!(v === 'auto' || (isInt(v) && v >= MB.LIMITS.threads.min && v <= MB.LIMITS.threads.max))) problems.push('hu.threads must be auto or ' + MB.LIMITS.threads.min + '..' + MB.LIMITS.threads.max); else hu.threads = v; }
    else if (k === 'memMiB') { if (!(v === 'auto' || v === 'hardware' || (isInt(v) && v >= MB.LIMITS.memMiB.min && v <= MB.LIMITS.memMiB.max))) problems.push('hu.memMiB must be auto, hardware or ' + MB.LIMITS.memMiB.min + '..' + MB.LIMITS.memMiB.max); else hu.memMiB = v; }
    else if (k === 'memCapMiB') { if (!(isInt(v) && v >= MB.LIMITS.memMiB.min && v <= MB.LIMITS.memMiB.max)) problems.push('hu.memCapMiB must be ' + MB.LIMITS.memMiB.min + '..' + MB.LIMITS.memMiB.max); else hu.memCapMiB = v; }
    else problems.push('unknown hu option ' + k);
  }
  const pick = (k, values) => { const v = o[k] === undefined ? DEFAULTS[k] : o[k]; if (!values.includes(v)) problems.push(k + ' must be ' + values.join(', ')); return v; };
  const huFallback = pick('huFallback', ['refuse', 'mw-mccfr', 'mw-mccfr-always']), rangeMethod = pick('rangeMethod', ['auto', 'ranges', 'node']), qualityGate = pick('qualityGate', ['enforce', 'record']);
  const rootStreet = pick('rootStreet', ['auto', 'preflop', 'flop', 'turn', 'river']);
  let rootRanges = o.rootRanges === undefined ? DEFAULTS.rootRanges : o.rootRanges;
  if (!(rootRanges === 'linked' || rootRanges === 'uniform' || isObj(rootRanges))) problems.push('rootRanges must be linked, uniform or {tableSeat: {weights, source}}');
  const overrideRangeFallback = o.overrideRangeFallback === undefined ? false : o.overrideRangeFallback;
  if (typeof overrideRangeFallback !== 'boolean') problems.push('overrideRangeFallback must be true or false');
  if (o.heroFloor !== undefined && !(fin(o.heroFloor) && o.heroFloor > 0 && o.heroFloor <= 1)) problems.push('heroFloor must be in (0, 1]');
  if (base.request.source === 'precomputed') problems.push('the linked analysis is native (source auto or native)');
  const budgetStepDown = o.budgetStepDown === undefined ? true : o.budgetStepDown;
  if (typeof budgetStepDown !== 'boolean') problems.push('budgetStepDown must be true or false');
  // 0.37.0 Milestone 6.6 (package H): the DCFR time limit and the opt-in abstraction settings
  const htl = HT.normalise(o.huTimeLimit); problems.push(...htl.problems);
  const abFlag = (k) => { const v = o[k] === undefined ? DEFAULTS[k] : o[k]; if (typeof v !== 'boolean') problems.push(k + ' must be true or false'); return v === true; };
  const abstractUpstreamWhenOverMemory = abFlag('abstractUpstreamWhenOverMemory'), abstractLaterStreetsWhenOverMemory = abFlag('abstractLaterStreetsWhenOverMemory');
  const linked = { budgets, hu, huFallback, rangeMethod, rootStreet, rootRanges: isObj(rootRanges) ? 'given' : rootRanges, overrideRangeFallback, heroFloor: o.heroFloor === undefined ? T6.HERO_FLOOR : o.heroFloor, qualityGate,
    budgetStepDown: budgetStepDown ? DEFAULTS.budgetStepDown.slice() : false,
    huTimeLimit: Object.assign({}, htl.value, htl.value.model ? { model: htl.value.model } : {}), abstractUpstreamWhenOverMemory, abstractLaterStreetsWhenOverMemory };
  return { ok: problems.length === 0, request: base.request, linked, givenRanges: isObj(rootRanges) ? rootRanges : null, problems };
}

/** The first history index on a street (-1: none). */
const firstOn = (dp, st) => dp.history.findIndex((h) => h.street === st);
const lastOn = (dp, st) => { let j = -1; dp.history.forEach((h, i) => { if (h.street === st) j = i; }); return j; };
const uniformRanges = (seats) => Object.fromEntries(seats.map((s) => [s, { weights: new Array(1326).fill(1), source: { kind: 'uniform' } }]));

/** package M2: a training refused because the engine's table limit stopped it (mwcli: limitReached; bridge code solver-training-incomplete). */
const isTableLimit = (t) => !!t && t.ok !== true && t.code === MB.CODES.incomplete && !!(t.info && t.info.limitReached === true);
function stepRecord(t, requested, next, memMiB) {
  const i = (t && t.info) || {};
  const reached = fin(t.totalDeals) ? t.totalDeals : fin(i.trainingDeals) ? i.trainingDeals : null;
  return { requested, used: next, dealsReachedAtLimit: reached, rows: fin(i.rows) ? i.rows : null, tableMiB: fin(i.tableMiB) ? i.tableMiB : null, memMiB,
    text: 'the requested ' + requested + ' deals stopped at the engine table limit after ' + (reached === null ? '?' : reached) + ' deals (rows ' + (fin(i.rows) ? i.rows : '?') + ', memory argument ' + memMiB + ' MiB); trained ' + next + ' deals instead' };
}
/** package M2: the memory argument and threads of a heads-up DCFR stage (DEFAULTS.hu threads / memMiB). */
async function huResources(ctx) {
  if (ctx.huResources) return ctx.huResources;
  const h = ctx.linkedOpts.hu, lim = ctx.request.limits;
  let hwDone = false, hw = null;
  const machineNow = async () => {
    if (!hwDone) { hwDone = true; if (ctx.engine && ctx.engine.has && ctx.engine.has('hardware') && typeof ctx.bridge.hardware === 'function') { const r = await ctx.bridge.hardware({}); if (r.ok) hw = r.info; } }
    return hw ? { logicalProcessors: hw.logicalProcessors, availableMemoryMiB: hw.availableMemoryMiB, engineMemoryMiB: hw.recommended && fin(hw.recommended.memoryMiB) ? hw.recommended.memoryMiB : undefined, source: 'engine --hardware' }
      : { logicalProcessors: (os.cpus() || []).length, availableMemoryMiB: Math.floor(os.freemem() / 1048576), source: 'Node os (the engine has no --hardware verb)' };
  };
  // threads 'auto' (package M2): limits.threads when the caller gives it, else the measured heads-up DCFR thread rule (recommendHuThreads)
  let threads, threadsSource, threadRule = null;
  if (isInt(h.threads)) { threads = h.threads; threadsSource = 'hu.threads'; }
  else if (ctx.threadsExplicit) { threads = lim.threads; threadsSource = 'limits.threads (given by the caller)'; }
  else { const machine = await machineNow(); threadRule = Object.assign({ machine }, HWR.recommendHuThreads(machine, {})); threads = Math.min(MB.LIMITS.threads.max, Math.max(MB.LIMITS.threads.min, threadRule.threads)); threadsSource = 'heads-up DCFR thread rule (analysis/hardware-rule-0370m65.cjs recommendHuThreads)'; }
  let memMiB, source, rule = null;
  if (isInt(h.memMiB)) { memMiB = h.memMiB; source = 'hu.memMiB'; }
  else if (h.memMiB === 'auto' && ctx.memExplicit) { memMiB = lim.memMiB; source = 'limits.memMiB (given by the caller)'; }
  else {
    const machine = await machineNow();
    rule = Object.assign({ machine }, HWR.recommendHuMemory(machine, { memCapMiB: h.memCapMiB }));
    memMiB = rule.memMiB === null ? lim.memMiB : Math.min(MB.LIMITS.memMiB.max, Math.max(MB.LIMITS.memMiB.min, rule.memMiB)); source = 'hardware rule (analysis/hardware-rule-0370m65.cjs recommendHuMemory)';
  }
  ctx.huResources = { threads, threadsSource, threadRule, memMiB, memorySource: source, rule };
  return ctx.huResources;
}

function createLinkedAnalyzer(cfg) {
  const c = isObj(cfg) ? Object.assign({}, cfg) : {};
  const root = path.resolve(c.root || A.APP_ROOT);
  const workBase = c.workBase ? path.resolve(c.workBase) : MB.defaultWorkBase();
  if (!c.engine && !c.engineManager) c.engineManager = EM.createManager({ root: c.root, env: c.env, dataDir: c.dataDir, platform: c.platform, childEnv: c.engineChildEnv, workBase });
  const inner = A.createAnalyzer65(Object.assign({}, c, { cache: c.cache === undefined ? false : c.cache }));   // preflop decisions: the 6.4 path
  let closed = false; const bridges = new Set();

  async function engineNow() {
    const r = c.engine ? await c.engine.recheck() : await c.engineManager.current({});
    if (!r.ok) return { ok: false, code: r.code || 'engine-none-usable', message: r.message || 'No usable engine' };
    return { ok: true, engine: r.engine };
  }
  // 0.37.0 Milestone 6.6 (package U, design 8.3): an optional detail object (the heads-up solve limit and its time model, for the panel's ETA)
  function progress(ctx, stage, message, detail) { if (typeof ctx.onProgress === 'function') { try { ctx.onProgress(Object.assign({ stage, message, atMs: ms2(nowMs() - ctx.t0) }, detail ? { detail } : {})); } catch (e) { /* listener errors never break the analysis */ } } }

  // ---------------------------------------------------------------------------------------------------------- result builders
  function base(ctx) {
    return { createdBy: { workbench: R.WORKBENCH_CURRENT, tool: ctx.tool },   // 0.37.0 Milestone 6.6: '0.37.0-m6.6'
      solver: ctx.solver || { name: 'EightMax', version: null, build: null, program: null, programSha256: null, identityVerified: false, kind: null },
      input: ctx.input, request: ctx.requestBlock, route: ctx.route || null, rootStreet: ctx.rootStreet || null, linked: ctx.stages.length || ctx.lineCoverage ? linkedBlock(ctx) : null };
  }
  function linkedBlock(ctx) {
    return { mode: ctx.linkedOpts ? ctx.linkedOpts.rootRanges : null, stages: ctx.stages.map((s) => s.record), thresholds: Object.assign({}, THRESHOLDS),
      rangeFallbackMax: ctx.stages.reduce((m, s) => Math.max(m, s.record.rangeFallbackMaxShare || 0), 0), lineCoverage: ctx.lineCoverage || null,
      fallbackMeasures: { rangeConstruction: ctx.stages.map((s) => ({ index: s.record.index, street: s.record.street, rangeFallbackShare: s.record.rangeFallbackShare || null })), evContinuation: ctx.evFallback || null },
      // 0.37.0 Milestone 6.6 (package H): the abstracted stages (or the levels tried when none fitted); null when no stage needed one
      abstraction: AB.summary(ctx.stages.map((s) => s.record), ctx.linkedOpts ? { abstractUpstreamWhenOverMemory: ctx.linkedOpts.abstractUpstreamWhenOverMemory, abstractLaterStreetsWhenOverMemory: ctx.linkedOpts.abstractLaterStreetsWhenOverMemory } : null) };
  }
  function finish(ctx, parts) {
    ctx.timing.totalMs = ms2(nowMs() - ctx.t0);
    const res = R.makeV2(Object.assign(base(ctx), parts, { timing: Object.assign({}, ctx.timing) }));
    const sv = R.validate(res);
    if (sv.ok) { progress(ctx, 'done', res.resultClass); return res; }
    return R.makeV2(Object.assign(base(ctx), {
      source: { kind: 'none', label: 'No result: the analysis result failed its own format check', detail: { rejected: { sourceKind: res.source && res.source.kind, problems: sv.problems } } },
      coverage: { status: 'error', quality: null, warnings: [] }, resultClass: 'error', errors: [{ code: 'result-invalid', message: sv.problems.slice(0, 6).map((p) => p.code + ': ' + p.message).join('; ') }],
      validation: { ok: false, problems: sv.problems }, timing: Object.assign({}, ctx.timing), resources: null,
    }));
  }
  function refusal(ctx, status, code, message, detail, more) {
    const m = more || {};
    return finish(ctx, {
      source: { kind: 'none', label: (status === 'unsupported' ? 'Unsupported: ' : status === 'insufficiently-trained' ? 'Insufficiently trained: ' : 'Error: ') + code, detail: Object.assign({ code, reason: message }, detail || {}) },
      node: null, hero: ctx.dp && ctx.dp.ok ? heroOf(ctx.dp) : null, actions: [], betSizes: [], aggregate: null, resultClass: status === 'error' ? 'error' : status,
      coverage: { status, quality: m.quality || null, warnings: m.warnings || [] }, reproducibility: m.reproducibility || null,
      errors: [{ code, message }].concat(m.errors || []),
      validation: ctx.dp && ctx.dp.ok ? DV.validate(ctx.dp, { source: { kind: 'none', label: 'none' }, actions: [] }) : { ok: false, problems: [{ code: 'invalid-decision-point', message: 'no valid decision point' }] },
      resources: m.resources || null,
    });
  }
  function heroOf(dp, extra) {
    const a = T5.cardIndex(dp.hero.cards[0]), b = T5.cardIndex(dp.hero.cards[1]);
    return Object.assign({ cards: dp.hero.cards.slice(), comboId: T5.comboId(Math.min(a, b), Math.max(a, b)), rangeIndex: null, class169: R.heroClassName(dp.hero.cards) }, extra || {});
  }

  // ---------------------------------------------------------------------------------------------------------- engine calls
  function bridgeOf(eng) { const b = eng.bridge({ workBase, appRoot: root }); bridges.add(b); return b; }
  const remaining = (ctx) => Math.floor(ctx.deadline - nowMs());
  const tmo = (ctx, cap) => { const r = remaining(ctx); if (r < 1000) refuseStage('error', 'analysis-timeout', 'The analysis time limit (' + ctx.request.limits.timeoutMs + ' ms) was reached'); return Math.min(r, cap); };
  const aborted = (ctx) => { if (ctx.signal && ctx.signal.aborted) refuseStage('error', 'analysis-cancelled', 'The analysis was cancelled'); };

  async function trainMW(ctx, stage, spec, deals) {
    const lim = ctx.request.limits, specText = JSON.stringify(spec);
    aborted(ctx); progress(ctx, 'train', 'stage ' + stage.index + ' (' + stage.street + '): training ' + deals + ' deals');
    const t0 = nowMs();
    let sh, hit, t;
    for (;;) {
      // 0.37.0 M6.5 package P: opts.store (analysis/strategy-store.cjs analysisHook) - reuse a stored state (design 2.4) or resume a smaller one
      sh = ctx.store ? await ctx.store.get({ specText, deals, engine: ctx.engine }) : null; hit = sh && sh.ok ? sh : null;
      if (hit) ctx.leases.push(hit.release);
      t = hit && hit.hit === 'exact' ? Object.assign({ ok: true, jobDir: null, statePath: hit.statePath }, hit.train)
        : await ctx.bridge.train({ specText }, { deals: hit ? deals - hit.deals : deals, resumeFrom: hit ? hit.statePath : undefined, threads: lim.threads, memMiB: lim.memMiB, keep: true, signal: ctx.signal, timeoutMs: tmo(ctx, MB.LIMITS.timeoutMs.max) });
      // package M2: the table limit -> the next lower budget step (labelled, recorded), never silent
      const next = !t.ok && isTableLimit(t) && ctx.linkedOpts.budgetStepDown ? ctx.linkedOpts.budgetStepDown.find((b) => b < deals) : undefined;
      if (next === undefined) break;
      tapOut(ctx, 'train', Object.assign({ stage: stage.index, street: stage.street, steppedDown: true }, t));
      const sd = stepRecord(t, deals, next, lim.memMiB);
      (stage.record.budgetStepDown = stage.record.budgetStepDown || []).push(sd);
      ctx.warnings.push(warn('budget-reduced-table-limit', 'budget reduced: table limit - stage ' + stage.index + ' (' + stage.street + '): ' + sd.text));
      deals = next; stage.record.budget = next;
    }
    stage.measurements.trainMs = ms2(nowMs() - t0);
    if (ctx.store && t.ok) {
      const p = hit && hit.hit === 'exact' ? null : await ctx.store.put({ specText, deals, engine: ctx.engine, statePath: t.statePath, train: t, threads: lim.threads, memMiB: lim.memMiB, resumedFrom: hit,
        upstream: ctx.stages.map((s) => s.record.measurements.store && s.record.measurements.store.key).filter(Boolean) });
      if (p && !p.ok && p.fatal) refuseStage('error', p.code, 'Stage ' + stage.index + ' (' + stage.street + '): ' + p.message, { stage: stage.index });
      stage.measurements.store = { hit: hit ? (hit.hit === 'exact' ? 'exact' : 'resumed') : 'trained', key: hit && hit.hit === 'exact' ? hit.key : p && p.ok ? p.key : null,
        fromKey: hit && hit.hit !== 'exact' ? hit.key : null, fromDeals: hit && hit.hit !== 'exact' ? hit.deals : null, putCode: p && !p.ok ? p.code : null, lookupCode: sh && !sh.ok ? sh.code : null,
        origin: hit ? hit.origin || null : null, entryBuild: hit ? hit.entryBuild || null : null, stored: hit && hit.stored ? hit.stored : null };   // origin trained|imported, the producing build
    }
    if (!t.ok) tapOut(ctx, 'train', Object.assign({ stage: stage.index, street: stage.street }, t));   // package C: a refused training is recorded too
    if (!t.ok) refuseStage('error', t.code === 'solver-cancelled' && ctx.signal && ctx.signal.aborted ? 'analysis-cancelled' : t.code, 'Stage ' + stage.index + ' (' + stage.street + ') training failed: ' + t.message, { stage: stage.index, stderr: String(t.stderr || '').slice(0, 400) });
    ctx.jobDirs.push(t.jobDir); tapOut(ctx, 'train', Object.assign({ stage: stage.index, street: stage.street }, t));
    const info = t.info || {};
    Object.assign(stage.record, { specSha256: sha256(specText), stateSha256: t.stateSha256, stateBytes: t.stateBytes, deals, trainingDeals: t.totalDeals, iterations: t.totalIterations,
      rows: fin(info.rows) ? info.rows : null, states: fin(info.states) ? info.states : null, tableMiB: fin(info.tableMiB) ? info.tableMiB : null });
    // run figures of THIS analysis (measurements: not in the stable result; the thread count does not change the state bytes): none on a stored state
    const ran = !(hit && hit.hit === 'exact');
    Object.assign(stage.measurements, { wallSeconds: ran && t.wallSeconds !== undefined ? t.wallSeconds : null, peakRssMiB: ran && t.peakRssMiB !== undefined ? t.peakRssMiB : null,
      threadsRequested: lim.threads, threadsUsed: ran && t.threadsUsed !== undefined ? t.threadsUsed : null });
    return { specText, statePath: t.statePath, jobDir: t.jobDir };
  }
  /** Ranges at a node of an MCCFR stage -> {tableSeat: weights[1326]} for the given table seats. */
  async function rangesMW(ctx, stage, specText, spec, statePath, req, liveSeats, wantSeats, streetNext) {
    aborted(ctx); progress(ctx, 'ranges', 'stage ' + stage.index + ': ranges at the ' + streetNext);
    const t0 = nowMs();
    const rr = await ctx.engine.ranges({ specText }, statePath, req, { method: ctx.linkedOpts.rangeMethod, memMiB: ctx.request.limits.memMiB, timeoutMs: tmo(ctx, MB.DEFAULTS.timeoutMs.node), signal: ctx.signal, workBase, appRoot: root });
    stage.measurements.rangesMs = ms2(nowMs() - t0);
    if (!rr.ok) refuseStage('error', rr.code || 'ranges-failed', 'Stage ' + stage.index + ' ranges failed: ' + rr.message, { stage: stage.index });
    const node = rr.output.node || {};
    if (node.kind !== 'decision' || node.street !== streetNext) refuseStage('error', 'ranges-node-mismatch', 'Stage ' + stage.index + ': the ranges node is ' + node.kind + ' on the ' + node.street + ', expected the first ' + streetNext + ' decision', { stage: stage.index, node });
    const out = {}, masses = {}, share = {}, uses = {};
    for (const ts of wantSeats) {
      const ls = liveSeats.find((x) => x.tableSeat === ts); if (!ls) refuseStage('error', 'ranges-seat-missing', 'Stage ' + stage.index + ': table seat ' + ts + ' is not in the study', { stage: stage.index });
      const so = rr.output.seats.find((x) => x.seat === ls.engineSeat); if (!so) refuseStage('error', 'ranges-seat-missing', 'Stage ' + stage.index + ': no range for engine seat ' + ls.engineSeat, { stage: stage.index });
      const hands = spec.hands[ls.engineSeat];
      if (!Array.isArray(hands) || hands.length !== so.total) refuseStage('error', 'ranges-shape', 'Stage ' + stage.index + ': seat ' + ls.engineSeat + ' range has ' + so.total + ' hands, the spec ' + (hands ? hands.length : 0), { stage: stage.index });
      const w = new Array(1326).fill(0); hands.forEach((h, i) => { w[h[0]] = so.reach[i]; });
      if (!(so.mass > 0)) refuseStage('insufficiently-trained', 'range-empty', 'Stage ' + stage.index + ': the range of seat ' + ts + ' has no mass at the ' + streetNext, { stage: stage.index });
      out[ts] = { weights: w, source: { kind: 'native-linked', stage: stage.index, street: stage.street, method: rr.method } };
      masses[ts] = so.mass; share[ts] = so.uniformMass / so.mass; uses[ts] = so.usesUniform.length;
    }
    Object.assign(stage.record, { rangesMethod: rr.method, rangesCalls: rr.calls, rangesOutputSha256s: rr.outputSha256s, rangesNode: { street: node.street, actor: node.actor, stateId: node.stateId === undefined ? null : node.stateId },
      rangeMasses: masses, rangeFallbackShare: share, rangeUniformHands: uses, rangeFallbackMaxShare: Math.max(0, ...Object.values(share)),
      rangesOut: Object.fromEntries(Object.entries(out).map(([s, r]) => [s, { weightsSha256: weightsSha(r.weights), mass: masses[s] }])) });
    return out;
  }

  function newStage(ctx, street, route, kind) {
    const s = { record: { index: ctx.stages.length, street, route, kind, budget: null, measurements: {} }, measurements: null };
    s.measurements = s.record.measurements; s.index = s.record.index; s.street = street; ctx.stages.push(s); return s;
  }

  // ---------------------------------------------------------------------------------------------------------- stages
  async function stagePreflop(ctx, rec) {
    const dp = ctx.dp, jp = lastOn(dp, 'preflop');
    if (jp < 0) refuseStage('unsupported', 'no-decision', 'The record has no preflop action');
    const st = newStage(ctx, 'preflop', 'preflop-mccfr', 'mccfr-preflop'); st.record.budget = ctx.linkedOpts.budgets.preflop;
    const dpPre = HR.decisionPoint(rec, jp);
    if (!dpPre.ok) refuseStage('error', 'invalid-decision-point', 'Stage 0: the last preflop decision cannot be reconstructed', { stage: 0, problems: dpPre.problems });
    const tr = T5.translate(dpPre, A.translateOpts(ctx.request));
    if (!tr.ok) refuseStage('unsupported', tr.code, 'Stage 0 (preflop study): ' + tr.reason, { stage: 0 });
    const ra = tr.recordedAction;
    if (!ra || ra.slot === null) refuseStage('unsupported', 'unsupported-size', 'Stage 0: the last recorded preflop action is not in the preflop tree', { stage: 0, recordedAction: ra || null });
    const t = await trainMW(ctx, st, tr.spec, st.record.budget);
    const flopSeats = T6.rootOf(dp, 'flop').live.map((x) => x.seat);
    const req = { path: tr.node.path.concat([ra.slot]), board: dp.board.slice(0, 3).map(T5.cardIndex) };
    st.record.rangesRequest = req;
    const rg = await rangesMW(ctx, st, t.specText, tr.spec, t.statePath, req, tr.liveSeats, flopSeats, 'flop');
    st.record.line = tr.steps.map((x) => x.historyIndex).concat([jp]);
    st.record.assumptions = tr.model.assumptions.slice();
    ctx.bridge.cleanup(t.jobDir);
    return rg;
  }
  /** An intermediate postflop stage rooted at street s: ranges at the next street's first decision. */
  async function stageStreet(ctx, rec, s, W) {
    const dp = ctx.dp, next = STREETS[STREETS.indexOf(s) + 1], j0 = firstOn(dp, next), jn = j0 >= 0 ? j0 : dp.street === next ? dp.actionIndex : -1;   // the decision itself may be the first
    if (jn < 0) refuseStage('error', 'no-decision', 'No recorded action on the ' + next + ' before the decision');
    const dpN = HR.decisionPoint(rec, jn);
    if (!dpN.ok) refuseStage('error', 'invalid-decision-point', 'The first ' + next + ' decision cannot be reconstructed', { problems: dpN.problems });
    const live = T6.rootOf(dp, s).live, nextSeats = T6.rootOf(dp, next).live.map((x) => x.seat);
    const hu = live.length === 2;
    const route = hu && !(ctx.huAvailable) && ctx.linkedOpts.huFallback !== 'refuse' ? 'mw-mccfr-postflop' : hu ? 'hu-dcfr' : 'mw-mccfr-postflop';
    if (hu && route === 'hu-dcfr' && !ctx.huAvailable) refuseStage('unsupported', 'engine-feature-missing', 'The ' + s + ' is heads-up: it needs the DCFR solver (capabilities.huSolver), which engine ' + ctx.engine.engineId + ' (' + ctx.engine.engineVersion + ') does not list; huFallback "mw-mccfr" uses the MCCFR postflop route instead (labelled)');
    const topts = Object.assign(A.translateOpts(ctx.request), { rootStreet: s, ranges: W, heroFloor: DEFAULTS.intermediateHeroFloor, route, features: Object.assign({}, ctx.features) });
    let tr = T6.translate536(dpN, topts);
    if (!tr.ok) refuseStage('unsupported', tr.code, 'Stage ' + ctx.stages.length + ' (' + s + ' root): ' + tr.reason, { stage: ctx.stages.length, details: tr.details || null });
    if (hu && route === 'mw-mccfr-postflop') ctx.warnings.push(warn('mw-route-for-heads-up', 'Stage ' + ctx.stages.length + ' (' + s + '): heads-up solved with the MCCFR postflop route (' + (ctx.huForcedMw ? 'huFallback mw-mccfr-always: chosen by the caller for a comparison, the DCFR solver is not used' : 'huFallback mw-mccfr; the DCFR solver is not available') + ')'));
    if (route === 'mw-mccfr-postflop') {
      const st = newStage(ctx, s, route, 'mccfr-postflop'); st.record.budget = ctx.linkedOpts.budgets[s];
      const t = await trainMW(ctx, st, tr.spec, st.record.budget);
      const req = { path: tr.node.path.slice(), board: tr.node.board.slice() }; st.record.rangesRequest = req;
      const rg = await rangesMW(ctx, st, t.specText, tr.spec, t.statePath, req, tr.liveSeats, nextSeats, next);
      st.record.line = tr.steps.filter((x) => x.street === s).map((x) => x.historyIndex);
      st.record.assumptions = tr.model.assumptions.slice(); st.record.rangesIn = Object.fromEntries(tr.ranges.map((r) => [r.tableSeat, { source: r.source, count: r.count, mass: r.mass }]));
      ctx.bridge.cleanup(t.jobDir);
      return rg;
    }
    // heads-up: DCFR stage, ranges propagated along the recorded actions of the street
    const st = newStage(ctx, s, 'hu-dcfr', 'dcfr');
    // 0.37.0 Milestone 6.6 (package H): an upstream tree above the memory -> a labelled abstracted tree when abstractUpstreamWhenOverMemory is on
    const fit = await fitTree(ctx, st, tr, 'upstream', (x) => T6.translate536(dpN, Object.assign({}, topts, x)), s);
    tr = fit.tr;
    const sol = await solveHU(ctx, st, tr, fit);
    const sb = tr.streets.find((x) => x.street === s);
    const w0 = [tr.cfg.ranges[0].slice(), tr.cfg.ranges[1].slice()];
    let w = [w0[0].slice(), w0[1].slice()];
    const nodeShas = [], factors = [0, 0];
    let rounding = null;
    for (const a of sb.actions) {
      const prefix = tr.node.path.slice(0, a.pathIndex);
      const nd = await huNode(ctx, st, sol.solutionPath, prefix);
      nodeShas.push(nd.outputSha256);
      const nx = T6.nextStreetWeights(w[a.side], nd.output, a.slot, a.side, tr);
      if (!nx.ok) refuseStage('error', 'range-propagation-failed', 'Stage ' + st.index + ': ' + nx.reason, { stage: st.index });
      w[a.side] = nx.weights; factors[a.side]++; rounding = nx.rounding;
    }
    const card = sb.nextCard;
    if (!isInt(card)) refuseStage('error', 'range-propagation-failed', 'Stage ' + st.index + ': no card after the ' + s);
    const wPre = w;
    w = [T6.chanceWeights(w[0], [card]), T6.chanceWeights(w[1], [card])];
    // cross-check against the engine's reach at the next street's first node (path through the street and the card)
    const cut = sb.actions.length ? sb.actions[sb.actions.length - 1].pathIndex + 1 : 0;
    const chk = await huNode(ctx, st, sol.solutionPath, tr.node.path.slice(0, cut).concat([card]));
    nodeShas.push(chk.outputSha256);
    // per-combo bound: the reach print (5 decimals) + the start weight x (one 4-decimal strategy rounding per recorded action of the side
    // + float32 slack); never above RANGE_PROPAGATION_TOL. Combos the 4-decimal rounding drops (product 0, engine reach > 0) are counted.
    // Suit isomorphism (solver.c, cfg.iso): after a non-canonical card the engine prints each hand's reach as that of its suit twin in the
    // shared subtree (the canonical card's subtree, where the twin is not blocked unless h holds the dealt card); the cross-check then
    // compares the engine reach of hand h with the propagated weight (before the card) of twin(h), 0 for a hand holding the card
    // (T6.huChanceIso: only permutations that keep the board and both ranges unchanged). The propagated weights stay per combo (design 7.2).
    const iso = T6.huChanceIso(tr.cfg, card);
    if (!(Array.isArray(chk.output.reach) && chk.output.reach.length === 2)) refuseStage('error', 'range-propagation-failed', 'Stage ' + st.index + ': the engine printed no reach at the ' + next + ' node');
    const lists = [T6.listOfCfg(tr.cfg, 0), T6.listOfCfg(tr.cfg, 1)];
    for (let side = 0; side < 2; side++) { const rch = chk.output.reach[side]; if (!Array.isArray(rch) || rch.length !== lists[side].length || !rch.every(fin)) refuseStage('error', 'range-propagation-failed', 'Stage ' + st.index + ': reach of side ' + side + ' has ' + (Array.isArray(rch) ? rch.length : 0) + ' entries (numbers), the list ' + lists[side].length); }
    const holdsCard = (id) => { const c = T6.comboCards(id); return c[0] === card || c[1] === card; };
    const expectedOf = (perm, side, id) => (!perm ? w[side][id] : holdsCard(id) ? 0 : wPre[side][T6.permCombo(perm, id)]);
    const compare = (perm) => {
      let maxDiff = 0, maxRatio = 0, worst = null, asym = 0;
      for (let side = 0; side < 2; side++) lists[side].forEach((id, h) => {
        const t = perm ? T6.permCombo(perm, id) : id, e = expectedOf(perm, side, id), rch = chk.output.reach[side][h], d = Math.abs(rch - e), tol = propagationTol(w0[side][t], factors[side]);
        maxDiff = Math.max(maxDiff, d); if (perm && w[side][id] > 0) asym = Math.max(asym, Math.abs(e - w[side][id]));
        if (d / tol > maxRatio) { maxRatio = d / tol; worst = { side, comboId: id, comparedWith: t, propagated: e, engineReach: rch, diff: d, tolerance: tol }; }
      });
      return { perm: perm || null, maxDiff, maxRatio, worst, asymmetryMaxAbs: asym };
    };
    // a non-canonical card: compare with exactly the engine's twin map (no choice); the identity ratio is recorded for review
    const ident = compare(null), best = iso.stored ? compare(iso.stored) : ident;
    if (best.maxRatio > 1) { const x = best.worst; refuseStage('error', 'range-propagation-mismatch', 'Stage ' + st.index + ': the propagated weight of combo ' + x.comboId + (iso.stored ? ' (suit twin ' + x.comparedWith + ' of the ' + next + ' card ' + card + ', canonical ' + iso.canonical + ')' : '') + ' (side ' + x.side + ') is ' + x.propagated + ', the engine reach ' + x.engineReach + ': difference ' + x.diff + ' > tolerance ' + x.tolerance, { stage: st.index, worst: x, isoPid: iso.pid }); }
    const maxDiff = best.maxDiff, maxRatio = best.maxRatio, worst = best.worst, dropped = { count: 0, reachMass: 0, perSide: [0, 0] };
    for (let side = 0; side < 2; side++) lists[side].forEach((id, h) => { const rch = chk.output.reach[side][h], t = best.perm ? T6.permCombo(best.perm, id) : id; if (expectedOf(best.perm, side, id) === 0 && rch > 0 && w0[side][t] > 0) { dropped.count++; dropped.perSide[side]++; dropped.reachMass += rch; } });
    const isoRecord = { cfgIso: iso.iso, card, canonical: iso.canonical, group: iso.group.length, pid: iso.pid, matchedWith: best.perm ? 'suit twin (permutation ' + best.perm.map((x) => 'cdhs'[x]).join('') + ' of cdhs)' : 'identity',
      identityMaxTolRatio: ident.maxRatio, asymmetryMaxAbs: best.perm ? best.asymmetryMaxAbs : 0 };
    const out = {}, masses = {}, share = {};
    for (let side = 0; side < 2; side++) {
      const ts = tr.liveSeats[side].tableSeat; if (!nextSeats.includes(ts)) continue;
      const m = w[side].reduce((a, x) => a + x, 0); if (!(m > 0)) refuseStage('insufficiently-trained', 'range-empty', 'Stage ' + st.index + ': the range of seat ' + ts + ' has no mass at the ' + next, { stage: st.index });
      out[ts] = { weights: w[side], source: { kind: 'native-linked', stage: st.index, street: s, method: 'dcfr-propagation' } }; masses[ts] = m; share[ts] = 0;
    }
    const roundingNote = 'range propagation: weights = the ' + s + '-root weights x the node_info strategy probability of each recorded action (' + (rounding || 'node_info prints strategies with 4 decimals') + '); '
      + dropped.count + ' combo(s) with engine reach > 0 dropped to weight 0 by that rounding (engine reach mass ' + r6(dropped.reachMass) + '); cross-checked per combo against the engine reach (5 decimals), max difference ' + maxDiff
      + (best.perm ? '; the ' + next + ' card ' + card + ' is the suit twin of card ' + iso.canonical + ' (solver.c suit isomorphism): the engine reach is compared with each hand\'s twin, whose propagated weight differs from the hand\'s own by at most ' + r6(best.asymmetryMaxAbs) + ' (the engine merges the two subtrees; the weights used are each combo\'s own)' : '');
    ctx.warnings.push(warn('model-assumption', 'Stage ' + st.index + ' (' + s + '): ' + roundingNote));
    Object.assign(st.record, { rangesMethod: 'dcfr-propagation (--hu-node per recorded node)', rangesOutputSha256s: nodeShas, rangeMasses: masses, rangeFallbackShare: share, rangeFallbackMaxShare: 0,
      propagationMaxAbsDiff: maxDiff, propagationMaxTolRatio: maxRatio, propagationWorst: worst, propagationFactors: factors.slice(), propagationDropped: dropped, propagationIso: isoRecord,
      line: tr.steps.filter((x) => x.street === s).map((x) => x.historyIndex), assumptions: tr.model.assumptions.concat([roundingNote]),
      rangesOut: Object.fromEntries(Object.entries(out).map(([sx, r]) => [sx, { weightsSha256: weightsSha(r.weights), mass: masses[sx] }])) });
    ctx.bridge.cleanup(sol.jobDir);
    return out;
  }
  /** 0.37.0 Milestone 6.6 (package H, design 4 item 4): the tree of a heads-up stage, abstracted (labelled) when it does not fit memory and
   *  the setting of its scope is on. scope 'upstream' (an intermediate stage) or 'later-streets' (the final stage); retranslate(extraOpts) ->
   *  a translate536 result with opts.huSizes / opts.maxBets; street: the stage street (upstream) or the decision street (later-streets: only the
   *  streets after it are abstracted). Returns {tr, est} (est = the --hu-estimate of the tree used). */
  async function fitTree(ctx, st, tr, scope, retranslate, street) {
    const on = scope === 'upstream' ? ctx.linkedOpts.abstractUpstreamWhenOverMemory : ctx.linkedOpts.abstractLaterStreetsWhenOverMemory;
    const estOf = (t) => ctx.bridge.huEstimate({ cfgText: JSON.stringify(t.cfg) }, { signal: ctx.signal, timeoutMs: tmo(ctx, MB.HU_DEFAULTS.timeoutMs.huEstimate) });
    const est = await estOf(tr);
    if (!on || !est.ok || !(est.output.stats && fin(est.output.stats.memMB))) return { tr, est };
    const res = await huResources(ctx), limitMiB = Math.min(res.memMiB, MB.HU_GUARD.maxMiB), mem0 = est.output.stats.memMB;
    if (mem0 <= limitMiB) return { tr, est };
    const attempts = [{ level: 'exact', estimateMiB: mem0, fits: false, cfgSha256: sha256(JSON.stringify(tr.cfg)) }];
    for (const lv of AB.ladder(scope, street, T6.HU_DEFAULT_SIZES, T6.HU_DEFAULTS.maxBets)) {
      aborted(ctx);
      const t2 = retranslate({ huSizes: lv.huSizes, maxBets: lv.maxBets });
      if (!t2.ok) { attempts.push({ level: lv.id, translated: false, code: t2.code, reason: t2.reason }); continue; }
      const e2 = await estOf(t2), m2 = e2.ok && e2.output.stats && fin(e2.output.stats.memMB) ? e2.output.stats.memMB : null;
      attempts.push({ level: lv.id, estimateMiB: m2, fits: m2 !== null && m2 <= limitMiB, cfgSha256: sha256(JSON.stringify(t2.cfg)), maxBets: t2.maxBets, code: e2.ok ? null : e2.code });
      if (m2 !== null && m2 <= limitMiB) {
        const rec = AB.record(scope, lv, tr, t2, attempts, limitMiB);
        if (!rec.mappings.allRecordedActionsExact) refuseStage('error', 'abstraction-mapping-failed', 'Stage ' + st.index + ': the abstracted tree (level ' + lv.id + ') does not keep every recorded action at its exact amount', { stage: st.index, mappings: rec.mappings.recordedActions });
        st.record.abstraction = Object.assign(rec, { exactCfgSha256: attempts[0].cfgSha256, exactEstimateMiB: mem0, memMiB: res.memMiB, memorySource: res.memorySource });
        ctx.warnings.push(warn('abstracted-tree', 'Stage ' + st.index + ' (' + st.street + '): ' + rec.label + '. The exact tree needs an estimated ' + mem0 + ' MiB, above ' + limitMiB + ' MiB; the abstracted tree ' + m2 + ' MiB. Setting '
          + rec.setting + ' (opt-in). Every mapping is listed in linked.stages[' + st.index + '].abstraction; the result class is approximate-abstracted'));
        return { tr: t2, est: e2 };
      }
    }
    // nothing fits: recorded, then the exact tree goes to the engine, which refuses it as without the setting (hu-memory-refused)
    st.record.abstraction = { applied: false, scope, setting: scope === 'upstream' ? 'abstractUpstreamWhenOverMemory' : 'abstractLaterStreetsWhenOverMemory', memoryLimitMiB: limitMiB, attempts,
      note: 'no abstraction level fits; the exact tree is sent and refused by the engine (no smaller tree substituted silently)' };
    return { tr, est };
  }
  async function solveHU(ctx, st, tr, pre) {
    const lim = ctx.request.limits, h = ctx.linkedOpts.hu, cfgText = JSON.stringify(tr.cfg);
    aborted(ctx); progress(ctx, 'hu-solve', 'stage ' + st.index + ' (' + st.street + '): DCFR, at most ' + h.maxIter + ' iterations, target ' + h.targetPct + ' % of the pot');
    const t0 = nowMs();
    const est = pre && pre.est ? pre.est : await ctx.bridge.huEstimate({ cfgText }, { signal: ctx.signal, timeoutMs: tmo(ctx, MB.HU_DEFAULTS.timeoutMs.huEstimate) });
    if (est.ok) st.record.estimate = est.output.stats || null;
    const res = await huResources(ctx);
    st.record.memory = { memMiB: res.memMiB, source: res.memorySource, rule: res.rule ? { base: res.rule.base, ceiling: res.rule.ceiling, floorMiB: res.rule.floorMiB, floorApplied: res.rule.floorApplied, availableMemoryMiB: res.rule.availableMemoryMiB, machineSource: res.rule.machine.source } : null,
      estimateMiB: est.ok && est.output.stats && fin(est.output.stats.memMB) ? est.output.stats.memMB : null };
    st.record.threadChoice = { threads: res.threads, source: res.threadsSource, rule: res.threadRule ? { threads: res.threadRule.threads, speedup: res.threadRule.speedup, logicalProcessors: res.threadRule.logicalProcessors, machineSource: res.threadRule.machine.source } : null };
    // 0.37.0 Milestone 6.6 (package H, design 4 item 6): the solve limit from the measured time model (was a fixed 3,600 s), recorded
    const tl = HT.limitFor({ stats: est.ok ? est.output.stats : null, threads: res.threads, maxIter: h.maxIter, checkEvery: h.checkEvery }, ctx.linkedOpts.huTimeLimit);
    st.record.timeLimit = tl;
    let solveTimeoutMs = tl.timeoutMs, limitedBy = null;
    if (tl.analysisDeadline === 'cap') { const rem = remaining(ctx); if (rem < 1000) refuseStage('error', 'analysis-timeout', 'The analysis time limit (' + lim.timeoutMs + ' ms) was reached'); if (rem < solveTimeoutMs) { solveTimeoutMs = rem; limitedBy = 'the remaining analysis time (limits.timeoutMs; huTimeLimit.analysisDeadline cap)'; } }
    else aborted(ctx);
    st.measurements.timeLimitApplied = { timeoutMs: solveTimeoutMs, limitedBy, chargedToAnalysisLimit: tl.analysisDeadline === 'cap' };
    // 0.37.0 Milestone 6.6 (package U): the panel shows the resource-aware limit and the model's prediction while the solve runs (ETA, labelled)
    const pd = isObj(tl.predicted) && tl.predicted.ok !== false ? tl.predicted : null;
    progress(ctx, 'hu-solve', 'stage ' + st.index + ' (' + st.street + '): DCFR solving, time limit ' + Math.round(solveTimeoutMs / 1000) + ' s (' + tl.mode + ')', { hu: { stage: st.index, street: st.street, maxIter: h.maxIter, targetPct: h.targetPct,
      threads: res.threads, mode: tl.mode, limitSeconds: tl.seconds, appliedSeconds: Math.round(solveTimeoutMs / 1000), limitedBy, safety: tl.safety, floorSeconds: tl.floorSeconds, ceilingSeconds: tl.ceilingSeconds,
      predictedSeconds: pd && fin(pd.seconds) ? pd.seconds : null, iterationsPerSecond: pd && fin(pd.iterationsPerSecond) ? pd.iterationsPerSecond : null, basis: tl.basis || null } });
    // the warning is part of the stable form: it names the computed limit only (no wall-clock value); the applied limit (cut to the remaining
    // analysis time under cap) is in measurements.timeLimitApplied (review of package H, finding 5)
    ctx.warnings.push(warn('hu-time-limit', 'Stage ' + st.index + ' (' + st.street + ') DCFR time limit ' + tl.seconds + ' s: ' + tl.basis + (tl.analysisDeadline === 'exempt'
      ? '; huTimeLimit.analysisDeadline exempt (labelled opt-in): the solve time is not charged to the analysis time limit limits.timeoutMs'
      : '; at most the remaining analysis time (limits.timeoutMs, huTimeLimit.analysisDeadline cap); the applied limit is in measurements.timeLimitApplied')));
    const ts = nowMs();
    const r = await ctx.bridge.huSolve({ cfgText }, { maxIter: h.maxIter, targetPct: h.targetPct, checkEvery: h.checkEvery, core: h.core, threads: res.threads, memMiB: res.memMiB, keep: true, signal: ctx.signal, timeoutMs: solveTimeoutMs });
    if (tl.analysisDeadline === 'exempt') ctx.deadline += nowMs() - ts;   // the solve is governed by its own limit (design 4 item 6)
    st.measurements.solveMs = ms2(nowMs() - t0);
    tapOut(ctx, 'huSolve', { stage: st.index, street: st.street, ok: r.ok, code: r.ok ? null : r.code, message: r.ok ? null : r.message, output: r.ok ? r.output : null, estimate: est.ok ? est.output : null, memMiB: res.memMiB, memorySource: res.memorySource, engineGuardMiB: fin(r.engineGuardMiB) ? r.engineGuardMiB : null, threads: res.threads, solveMs: st.measurements.solveMs, timeoutMs: solveTimeoutMs, timeLimit: tl });
    // package M2: the engine refuses before allocating when its estimate is above the memory argument: a LABELLED refusal (never a smaller tree)
    st.record.memory.engineGuardMiB = fin(r.engineGuardMiB) ? r.engineGuardMiB : null;
    const guardHit = !r.ok && r.code === MB.CODES.refused && /exceeds EIGHTMAX_MEMORY_MIB limit/.test(String(r.message || ''));
    if (!r.ok && r.code === MB.CODES.refused && st.record.memory.estimateMiB !== null && (st.record.memory.estimateMiB > res.memMiB || guardHit)) {
      const beyond = st.record.memory.estimateMiB > MB.HU_GUARD.maxMiB;
      refuseStage('error', 'hu-memory-refused', 'Stage ' + st.index + ' (' + st.street + ') DCFR refused by the engine before allocating: the solve needs an estimated ' + st.record.memory.estimateMiB + ' MiB (--hu-estimate), above '
        + (st.record.memory.estimateMiB > res.memMiB ? 'the memory argument ' + res.memMiB + ' MiB (' + res.memorySource + ')' : 'the solver allocation guard ' + st.record.memory.engineGuardMiB + ' MiB (EIGHTMAX_MEMORY_MIB)')
        + (beyond ? '; the engine guard accepts at most ' + MB.HU_GUARD.maxMiB + ' MiB, so this tree cannot be solved by this engine at any memory setting' : '')
        + '. Nothing was allocated and no smaller tree is substituted' + (beyond ? '' : '; more memory (hu.memMiB) is needed')
        + (!st.record.abstraction ? '' : st.record.abstraction.applied
          // review of package H, finding 4: a level fitted the Workbench limit but the engine still refused the abstracted tree
          ? '; ' + st.record.abstraction.setting + ' is on and the abstracted tree of level ' + st.record.abstraction.level + ' (estimated ' + st.record.memory.estimateMiB + ' MiB, within the Workbench limit '
            + st.record.abstraction.memoryLimitMiB + ' MiB) was sent, but the engine refused it (its allocation guard EIGHTMAX_MEMORY_MIB'
            + (st.record.memory.engineGuardMiB !== null ? ' ' + st.record.memory.engineGuardMiB + ' MiB' : '') + ' or its memory argument is lower); attempts: '
            + st.record.abstraction.attempts.map((a) => a.level + ' ' + (a.estimateMiB === undefined ? 'not translated' : a.estimateMiB + ' MiB')).join(', ')
          : '; ' + st.record.abstraction.setting + ' is on but no abstraction level fits (' + st.record.abstraction.attempts.map((a) => a.level + ' ' + (a.estimateMiB === undefined ? 'not translated' : a.estimateMiB + ' MiB')).join(', ') + ', limit ' + st.record.abstraction.memoryLimitMiB + ' MiB)')
        + '. Engine: ' + r.message,
        { stage: st.index, street: st.street, estimateMiB: st.record.memory.estimateMiB, memMiB: res.memMiB, memorySource: res.memorySource, engineGuardMiB: st.record.memory.engineGuardMiB, aboveEngineMaximum: beyond,
          abstraction: st.record.abstraction || null });
    }
    if (!r.ok) refuseStage('error', r.code, 'Stage ' + st.index + ' DCFR solve failed: ' + r.message + (r.code === MB.CODES.timeout ? ' (time limit ' + Math.round(solveTimeoutMs / 1000) + ' s: ' + tl.basis + (limitedBy ? '; cut to ' + limitedBy : '') + ')' : ''),
      { stage: st.index, stderr: String(r.stderr || '').slice(0, 400), timeLimit: r.code === MB.CODES.timeout ? Object.assign({}, tl, { appliedTimeoutMs: solveTimeoutMs, limitedBy }) : undefined, abstraction: st.record.abstraction || undefined });
    ctx.jobDirs.push(r.jobDir);
    const c64 = await ctx.bridge.huCheck64(r.solutionPath, { memMiB: res.memMiB, signal: ctx.signal, timeoutMs: tmo(ctx, MB.HU_DEFAULTS.timeoutMs.huCheck64) });
    Object.assign(st.record, { cfgSha256: sha256(cfgText), cfgCanonicalSha256: sha256(tr.cfgCanonical), solutionSha256: r.solutionSha256, solutionBytes: r.solutionBytes, iterations: r.iterations,
      exploitabilityPct: r.exploitabilityPct, exploitabilityChipsBB: r.exploitabilityChips, targetReached: r.targetReached, maxIter: h.maxIter, targetPct: h.targetPct,
      check64: c64.ok ? c64.output : null, check64OutputSha256: c64.ok ? c64.outputSha256 : null, effectiveStackBB: tr.effectiveStackBB, sizes: tr.sizes, maxBets: tr.maxBets,
      threads: r.output.threads === undefined ? null : r.output.threads, core: r.output.core === undefined ? null : r.output.core, memMB: r.output.memMB === undefined ? null : r.output.memMB,
      checkEvery: h.checkEvery, schedule: r.output.schedule === undefined ? null : r.output.schedule });
    Object.assign(st.measurements, { seconds: r.output.seconds === undefined ? null : r.output.seconds, secondsPerIteration: fin(r.output.secondsPerIteration) ? r.output.secondsPerIteration : null,
      peakRssMiB: fin(r.output.processPeakRssMiB) ? r.output.processPeakRssMiB : null });
    st.record.bitReproducibleExpected = st.record.threads === 1 || (isInt(h.checkEvery) && r.output.schedule === 'every' && r.output.det === 1);
    if (!st.record.bitReproducibleExpected) ctx.warnings.push(warn('model-assumption', 'Stage ' + st.index + ' (' + st.street + ') DCFR with ' + st.record.threads + ' threads: ' + DCFR_REPRO));
    return r;
  }
  async function huNode(ctx, st, solutionPath, p) {
    const r = await ctx.bridge.huNode(solutionPath, { path: p }, { memMiB: ctx.huResources ? ctx.huResources.memMiB : undefined, signal: ctx.signal, timeoutMs: tmo(ctx, MB.HU_DEFAULTS.timeoutMs.huNode) });
    if (!r.ok) refuseStage('error', r.code, 'Stage ' + st.index + ' --hu-node failed at ' + JSON.stringify(p) + ': ' + r.message, { stage: st.index });
    return r;
  }

  // ---------------------------------------------------------------------------------------------------------- final stage
  async function finalStage(ctx, Rs, W) {
    const dp = ctx.dp, rq = ctx.request, lim = rq.limits, bb = dp.format.bb, warnings = ctx.warnings;
    const live = T6.rootOf(dp, Rs).live, hu = live.length === 2;
    const route = hu && !ctx.huAvailable && ctx.linkedOpts.huFallback !== 'refuse' ? 'mw-mccfr-postflop' : undefined;
    if (hu && !route && !ctx.huAvailable) refuseStage('unsupported', 'engine-feature-missing', 'The decision is heads-up on the ' + Rs + ': it needs the DCFR solver (capabilities.huSolver), which engine ' + ctx.engine.engineId + ' (' + ctx.engine.engineVersion + ') does not list; huFallback "mw-mccfr" uses the MCCFR postflop route instead (labelled)');
    const fopts = Object.assign(A.translateOpts(rq), { rootStreet: Rs, ranges: W, heroFloor: ctx.linkedOpts.heroFloor, route, features: Object.assign({}, ctx.features) });
    const tr = T6.translate536(dp, fopts);
    ctx.retranslateFinal = (x) => T6.translate536(dp, Object.assign({}, fopts, x));   // package H: the final tree with abstracted later streets
    if (!tr.ok) refuseStage('unsupported', tr.code, 'Final stage (' + Rs + ' root): ' + tr.reason, { stage: ctx.stages.length, details: tr.details || null });
    ctx.route = tr.route;
    if (hu && tr.route === 'mw-mccfr-postflop') warnings.push(ctx.huForcedMw ? warn('mw-route-for-heads-up', 'MCCFR postflop route used for a heads-up spot (huFallback mw-mccfr-always: chosen by the caller for a comparison, the DCFR solver is not used)') : warn('mw-route-for-heads-up'));
    for (const a of tr.model.assumptions) warnings.push(warn('model-assumption', a));
    for (const r of tr.ranges) if (r.heroFloored) warnings.push(warn('hero-floor', 'hero hand weight ' + r.heroFloored.original + ' raised to ' + r.heroFloored.used + ' (floor ' + ctx.linkedOpts.heroFloor + ' x the mean weight)'));
    return tr.route === 'hu-dcfr' ? finalHU(ctx, tr) : finalMW(ctx, tr);
  }
  function rangeBlock(tr) { return Object.fromEntries(tr.ranges.map((r) => [r.tableSeat, { source: r.source, count: r.count, mass: r.mass, heroFloored: r.heroFloored || null }])); }

  async function finalMW(ctx, tr) {
    const dp = ctx.dp, rq = ctx.request, lim = rq.limits, bb = dp.format.bb, warnings = ctx.warnings;
    const st = newStage(ctx, tr.rootStreet, 'mw-mccfr-postflop', 'mccfr-postflop'); st.record.budget = ctx.linkedOpts.budgets[tr.rootStreet]; st.record.final = true;
    st.record.rangesIn = rangeBlock(tr); st.record.line = tr.steps.map((x) => x.historyIndex); st.record.assumptions = tr.model.assumptions.slice();
    const t = await trainMW(ctx, st, tr.spec, st.record.budget);
    aborted(ctx); progress(ctx, 'node', 'reading the hero decision (mwcli --node)');
    const t3 = nowMs(), nd = await ctx.bridge.node({ specText: t.specText }, t.statePath, tr.node, { memMiB: lim.memMiB, signal: ctx.signal, timeoutMs: tmo(ctx, MB.DEFAULTS.timeoutMs.node) });
    ctx.timing.nodeMs = ms2(nowMs() - t3);
    if (!nd.ok) refuseStage('error', nd.code, 'Node query failed: ' + nd.message, { stage: st.index });
    const out = nd.output; st.record.nodeOutputSha256 = nd.outputSha256; tapOut(ctx, 'node', out);
    const chk = T6.checkNode536(tr, out, {});
    if (!chk.ok) refuseStage('error', 'node-mismatch', 'The engine node is not the recorded decision: ' + chk.problems.slice(0, 4).map((p) => p.code + ' ' + p.message).join('; '), { stage: st.index, problems: chk.problems });
    const it = out.hands.items.find((h) => h.i === tr.heroRangeIndex);
    const quality = { visited: out.node.visited === true, rowFound: it.row === true, keyFound: !!(it.key && it.key.found), reachUsesUniform: it.reachUsesUniform === true, evStatus: rq.ev ? 'not-run' : 'not-requested',
      evMethod: null, influence: null, maxFallbackShare: null, sampleFallbackShare: null, actionFallbackShare: null };
    st.record.heroRow = { visited: quality.visited, rowFound: quality.rowFound, keyFound: quality.keyFound, reachUsesUniform: quality.reachUsesUniform };
    const repro = { specSha256: st.record.specSha256, specCanonicalSha256: sha256(tr.specCanonical), stateSha256: st.record.stateSha256, nodeRequest: tr.node, nodeRequestSha256: sha256(JSON.stringify(tr.node)),
      nodeOutputSha256: nd.outputSha256, nodeOutputSha256Lf: nd.outputSha256Lf || null, evRequest: null, evRequestSha256: null, evBits: [], seeds: { actionSeed: tr.spec.actionSeed, rng: tr.spec.state.rng, actionRng: tr.spec.state.actionRng, evSeed: lim.evSeed, evSamples: lim.evSamples },
      build: ctx.engine.build, stages: ctx.stages.map((s) => ({ index: s.index, street: s.street, specSha256: s.record.specSha256 || null, stateSha256: s.record.stateSha256 || null, cfgSha256: s.record.cfgSha256 || null, solutionSha256: s.record.solutionSha256 || null })) };
    const insuff = [];
    if (!quality.visited) { warnings.push(warn('node-not-visited')); insuff.push('the hero node was not visited in training'); }
    if (!quality.rowFound || !Array.isArray(it.average)) { warnings.push(warn('row-missing')); insuff.push('the hero hand has no stored strategy row'); }
    if (quality.reachUsesUniform) warnings.push(warn('reach-uses-uniform'));
    if (Array.isArray(it.average) && it.average.length >= 2 && it.average.every((p) => fin(p) && Math.abs(p - 1 / it.average.length) <= THRESHOLDS.UNIFORM_TOLERANCE)) insuff.push('the stored average is exactly uniform (the starting strategy)');
    const map = Array.isArray(it.average) ? T5.mapNodeActions(dp, out) : { actions: [], notInTree: [], problems: [] };
    let evOut = null, evFull = null, evWhy = rq.ev ? 'the EV was not run (the hero row failed a required check)' : 'EV not requested';
    const evPol = ctx.evPolicy || { policy: 'average', requested: null, source: 'the 6.5 request', label: 'average strategy (6.5)' };
    let stg = null;
    if (rq.ev && !insuff.length) {
      // 0.37.0 Milestone 6.6 (package Q, design 3.2 items 1-2): the policy chosen from the capabilities (ctx.evPolicy) and the two-stage EV
      const evReq = Object.assign({}, tr.ev, { method: rq.evMethod, samples: lim.evSamples, seed: lim.evSeed, timeLimitMs: Math.min(A.DEFAULTS.evTimeLimitMs, lim.timeoutMs), threads: lim.threads }, evPol.policy !== (tr.ev && tr.ev.policy) ? { policy: evPol.policy } : {});
      repro.evRequest = evReq; repro.evRequestSha256 = sha256(JSON.stringify(evReq));
      aborted(ctx); progress(ctx, 'ev', 'action EVs (mwcli --ev' + (evPol.policy !== 'average' ? ', policy ' + evPol.policy : '') + ')');
      const es = rq.evStages || { enabled: false }, t4 = nowMs();
      stg = await ET.runEvStages({ request: evReq, potBB: tr.spec.rules.pot0, heroIndex: tr.heroRangeIndex, caps: ctx.evCaps || ET.evCapabilities(ctx.engine), options: es,
        nonBb: (o2) => nonBbUtility(o2, tr.spec.icm ? 'icm' : 'chip'), remainingMs: () => ctx.deadline - nowMs(), bridgeTimeoutMs: tmo(ctx, MB.DEFAULTS.timeoutMs.ev),
        runEv: async (req2, ro) => {
          if (req2 !== evReq) { if (ctx.signal && ctx.signal.aborted) return { ok: false, code: 'solver-cancelled', message: 'The analysis was cancelled' }; progress(ctx, 'ev', 'second EV run (independent seed ' + req2.seed + ', ' + req2.samples + ' samples)'); }
          return ctx.bridge.ev({ specText: t.specText }, t.statePath, req2, { memMiB: lim.memMiB, threads: lim.threads, signal: ctx.signal, timeoutMs: req2 === evReq ? ro.timeoutMs : tmo(ctx, ro.timeoutMs) });
        } });
      const ev = stg.final;
      ctx.timing.evMs = ms2(nowMs() - t4);
      repro.evRequest = stg.finalRequest; repro.evRequestSha256 = sha256(JSON.stringify(stg.finalRequest));
      if (rq.evStages) {
        quality.evTwoStage = stg.twoStage; quality.evRuns = stg.runs;
        repro.evRuns = stg.runs.map((x) => ({ role: x.role, judged: x.judged, seed: x.seed, samplesRequested: x.samplesRequested, policy: x.policy, status: x.status, requestSha256: x.requestSha256, outputSha256: x.outputSha256, evBits: x.evBits }));
        for (const w of ET.stageWarnings(stg)) warnings.push(warn(w.code, w.message));
      }
      tapOut(ctx, 'ev-stages', stg);
      if (!ev.ok) { quality.evStatus = 'error'; evWhy = 'the EV query failed (' + ev.code + ')'; warnings.push(warn('ev-unavailable', 'EV query failed (' + ev.code + '): ' + ev.message)); ctx.extraErrors.push({ code: ev.code, message: 'EV query failed: ' + ev.message }); }
      else {
        repro.evOutputSha256 = ev.outputSha256; evFull = ev.output; tapOut(ctx, 'ev', ev.output);
        const h = ev.output.hands.find((x) => x.i === tr.heroRangeIndex) || ev.output.hands[0], cov = ev.output.coverage || {};
        quality.evStatus = ev.output.status; quality.evMethod = h ? h.method || ev.output.method : ev.output.method;
        quality.influence = R.INFLUENCE.includes(cov.influence) ? cov.influence : null; quality.maxFallbackShare = fin(cov.maxActionFallbackShare) ? cov.maxActionFallbackShare : null;
        quality.sampleFallbackShare = fin(cov.sampleFallbackShare) ? cov.sampleFallbackShare : null; quality.actionFallbackShare = h && Array.isArray(h.fallbackShare) ? h.fallbackShare.slice() : null;
        quality.maxCurrentShare = fin(cov.maxActionCurrentShare) ? cov.maxActionCurrentShare : null; quality.evCoverage = { maxActionFallbackShare: quality.maxFallbackShare, maxActionCurrentShare: quality.maxCurrentShare };
        ctx.evFallback = { influence: quality.influence, maxActionFallbackShare: quality.maxFallbackShare, sampleFallbackShare: quality.sampleFallbackShare };
        if (ev.output.status !== 'completed' || !h || h.available === false || h.status === 'partial') { warnings.push(warn('ev-incomplete', 'The EV calculation ended ' + ev.output.status + ': its numbers are not used')); ctx.extraErrors.push({ code: 'ev-incomplete', message: 'mwcli --ev status ' + ev.output.status + '; EVs withheld' }); }
        else {
          if (quality.influence === 'substantial') warnings.push(warn('influence-substantial', cov.warning || null)); else if (quality.influence === 'notable') warnings.push(warn('influence-notable', cov.warning || null));
          const high = (quality.actionFallbackShare || []).map((s, i) => [s, i]).filter(([s]) => fin(s) && s >= THRESHOLDS.EV_FALLBACK_HIGH);
          if (high.length) warnings.push(warn('fallback-share-high'));
          repro.evBits = map.actions.map((a) => (Array.isArray(h.evBits) ? h.evBits[a.slot] || null : null));
          evOut = h;
        }
      }
    } else if (!rq.ev) warnings.push(warn('ev-not-run'));
    ctx.bridge.cleanup(t.jobDir);
    const actions = map.actions.map((a) => {
      const evOk = evOut && Array.isArray(evOut.ev) && fin(evOut.ev[a.slot]);
      return { id: a.id, kind: a.kind, toChips: a.toChips, toBB: a.toChips === null ? null : a.toChips / bb, frequency: Array.isArray(it.average) ? it.average[a.slot] : null,
        evBB: evOk ? evOut.ev[a.slot] : null, evStdErr: evOk && Array.isArray(evOut.stdErr) && fin(evOut.stdErr[a.slot]) ? evOut.stdErr[a.slot] : null, evStatus: evOk ? 'completed' : quality.evStatus,
        legal: a.legal, label: null, slot: a.slot, engineName: a.name, engineToBB: a.engineTo, exactChips: a.exactChips, rounded: a.rounded,
        fallbackShare: evOk && Array.isArray(evOut.fallbackShare) && fin(evOut.fallbackShare[a.slot]) ? evOut.fallbackShare[a.slot] : null };
    });
    for (const a of actions) a.label = R.actionLabel(a);
    // 0.37.0 Milestone 6.6 (package Q, design 3.2 items 2 and 4): per-action shares, fallback contribution, the reported current figure
    for (const a of actions) Object.assign(a, evOut ? ET.actionShares(evOut, a.slot) : { averageShare: null, currentShare: null });
    quality.evPolicy = { used: evPol.policy, requested: evPol.requested, source: evPol.source, label: evPol.label, engineEvPolicies: ctx.evCaps ? ctx.evCaps.policies.slice() : null, engineEvPoliciesSource: ctx.evCaps ? ctx.evCaps.policiesSource : null };
    quality.fallbackByAction = evOut ? ET.fallbackByAction(evOut, quality.evCoverage || null, actions, evPol.policy, quality.evTwoStage ? quality.evTwoStage.judged : 'first')
      : { available: false, reason: rq.ev ? 'no completed EV (' + quality.evStatus + ')' : 'EV not requested', policy: evPol.policy, actions: [] };
    quality.currentContinuation = ET.currentContinuation(quality.fallbackByAction);
    if (actions.some((a) => a.rounded)) warnings.push(warn('rounded-size'));
    for (const x of map.notInTree) warnings.push(warn('not-in-tree', x.id + ': ' + x.reason));
    const history = (out.history || []).filter((h) => !h.chance).map((h, i) => Object.assign({}, h, { historyIndex: tr.steps[i] ? tr.steps[i].historyIndex : null, tableSeat: tr.steps[i] ? tr.steps[i].tableSeat : null }));
    const node = { path: tr.node.path.slice(), board: dp.board.slice(), street: dp.street, pot: out.node.pot, price: out.node.price, heroStack: out.node.behind[out.node.actor], effectiveStack: r6(dp.effectiveStack / bb),
      history, matchesRecordedLine: true, stateId: out.node.stateId, actor: out.node.actor, facing: out.node.facing, visited: out.node.visited, notInTree: map.notInTree };
    const detail = { engine: 'EightMax ' + ctx.engine.engineVersion + ' multiway MCCFR, postflop root (' + tr.rootStreet + ')', build: ctx.engine.build, deals: st.record.budget, trainingDeals: st.record.trainingDeals, protocol: tr.spec.protocol, n: tr.spec.n,
      liveSeats: tr.liveSeats, model: tr.model, menus: tr.menus, changes: tr.changes, recordedAction: tr.recordedAction, ranges: rangeBlock(tr),
      evConvention: evOut ? 'evBB = the engine\'s action EV in big blinds: net chips of the hero relative to the postflop study root (chips committed before the root are sunk)' : null };
    const qc = oneRunChecks({ kind: 'mccfr', nodeOut: out, heroRangeIndex: tr.heroRangeIndex, evOut: evFull, evWhy, potBB: tr.spec.rules.pot0, utility: tr.spec.icm ? 'icm' : 'chip', stages: ctx.stages.map((s) => s.record), rootStreet: tr.rootStreet, evTwoStage: quality.evTwoStage || null });
    attachQuality(quality, qc, ctx.linkedOpts.qualityGate);
    return { tr, actions, quality, repro, node, detail, insuff, map, qc, heroExtra: { rangeIndex: tr.heroRangeIndex, rangeSeat: tr.node.rangeSeat, key: it.key || null } };
  }

  async function finalHU(ctx, tr) {
    const dp = ctx.dp, bb = dp.format.bb, warnings = ctx.warnings;
    const st = newStage(ctx, tr.rootStreet, 'hu-dcfr', 'dcfr'); st.record.final = true;
    // 0.37.0 Milestone 6.6 (package H): a final tree above the memory -> later streets abstracted (labelled) when abstractLaterStreetsWhenOverMemory is on
    const fit = await fitTree(ctx, st, tr, 'later-streets', ctx.retranslateFinal, ctx.dp.street);
    tr = fit.tr;
    st.record.rangesIn = rangeBlock(tr); st.record.line = tr.steps.map((x) => x.historyIndex); st.record.assumptions = tr.model.assumptions.slice();
    const sol = await solveHU(ctx, st, tr, fit);
    const t3 = nowMs(), nd = await huNode(ctx, st, sol.solutionPath, tr.node.path); ctx.timing.nodeMs = ms2(nowMs() - t3);
    ctx.bridge.cleanup(sol.jobDir);
    const out = nd.output; st.record.nodeOutputSha256 = nd.outputSha256;
    const chk = T6.checkNode536(tr, out, {});
    if (!chk.ok) refuseStage('error', 'node-mismatch', 'The DCFR node is not the recorded decision: ' + chk.problems.slice(0, 4).map((p) => p.code + ' ' + p.message).join('; '), { stage: st.index, problems: chk.problems });
    const nA = out.actions.length, nq = tr.ranges[out.player].count, hi = tr.heroRangeIndex;
    if (!Array.isArray(out.strategy) || out.strategy.length !== nA * nq) refuseStage('error', 'node-mismatch', 'The DCFR node has no strategy for ' + nq + ' hands x ' + nA + ' actions', { stage: st.index });
    const raw = out.actions.map((a, i) => out.strategy[i * nq + hi]), sum = raw.reduce((x, y) => x + y, 0);
    if (!(Math.abs(sum - 1) <= THRESHOLDS.HU_FREQ_SUM_TOL)) refuseStage('error', 'strategy-invalid', 'The hero strategy row sums to ' + sum, { stage: st.index, raw });
    const freq = raw.map((x) => x / sum);
    if (sum !== 1) warnings.push(warn('frequencies-renormalised', 'node_info prints 4 decimals: the hero row ' + JSON.stringify(raw) + ' (sum ' + sum + ') was divided by its sum'));
    const map = T6.mapNodeActionsHU(dp, tr, out);
    const insuff = [];
    if (sol.exploitabilityPct > THRESHOLDS.HU_EXPLOITABILITY_MAX_PCT) insuff.push('the DCFR exploitability ' + sol.exploitabilityPct + ' % of the pot is above ' + THRESHOLDS.HU_EXPLOITABILITY_MAX_PCT + ' % after ' + sol.iterations + ' iterations');
    warnings.push(warn('hu-exploitability', 'Exploitability of the stored strategy within the solved bet-size tree: ' + sol.exploitabilityPct + ' % of the pot (' + sol.exploitabilityChips + ' bb) after ' + sol.iterations + ' iterations' + (st.record.check64 && fin(st.record.check64.pct) ? '; double-precision check ' + st.record.check64.pct + ' %' : '') + ' (not a GTO claim for the real game)'));
    const evs = Array.isArray(out.evActions) ? out.evActions.map((row) => (Array.isArray(row) && fin(row[hi]) ? row[hi] : null)) : [];
    const repro = { specSha256: st.record.cfgSha256, specCanonicalSha256: st.record.cfgCanonicalSha256, cfgSha256: st.record.cfgSha256, stateSha256: sol.solutionSha256, solutionSha256: sol.solutionSha256,
      nodeRequest: { path: tr.node.path.slice() }, nodeRequestSha256: sha256(JSON.stringify({ path: tr.node.path })), nodeOutputSha256: nd.outputSha256, nodeOutputSha256Lf: nd.outputSha256Lf || null,
      evBits: map.actions.map((a) => (fin(evs[a.slot]) ? MB.bitsOf(evs[a.slot]) : null)), seeds: { dcfr: 'no random seed; core ' + st.record.core + ', threads ' + st.record.threads + ' (recorded); ' + DCFR_REPRO + '; maxIter ' + ctx.linkedOpts.hu.maxIter + ', target ' + ctx.linkedOpts.hu.targetPct + ' %, checkEvery ' + ctx.linkedOpts.hu.checkEvery,
        core: st.record.core, threads: st.record.threads, coreRequested: ctx.linkedOpts.hu.core, bitReproducibleExpected: st.record.bitReproducibleExpected === true },
      build: ctx.engine.build, iterations: sol.iterations, exploitabilityPct: sol.exploitabilityPct,
      stages: ctx.stages.map((s) => ({ index: s.index, street: s.street, specSha256: s.record.specSha256 || null, stateSha256: s.record.stateSha256 || null, cfgSha256: s.record.cfgSha256 || null, solutionSha256: s.record.solutionSha256 || null })) };
    const actions = map.actions.map((a) => ({ id: a.id, kind: a.kind, toChips: a.toChips, toBB: a.toChips === null ? null : a.toChips / bb, frequency: freq[a.slot], frequencyPrinted: raw[a.slot],
      evBB: fin(evs[a.slot]) ? evs[a.slot] : null, evStdErr: null, evStatus: fin(evs[a.slot]) ? 'completed' : 'unavailable', legal: a.legal, label: null, slot: a.slot, engineName: a.name, engineToBB: a.engineTo,
      exactChips: a.exactChips, rounded: a.rounded, note: a.note || null }));
    for (const a of actions) a.label = R.actionLabel(a);
    for (const x of map.notInTree) warnings.push(warn('not-in-tree', x.id + ': ' + x.reason));
    const line = (out.line || []).filter((l) => l.card === undefined);
    const history = line.map((l, i) => Object.assign({}, l, { historyIndex: tr.steps[i] ? tr.steps[i].historyIndex : null, tableSeat: tr.steps[i] ? tr.steps[i].tableSeat : null }));
    const excess = tr.expected && fin(tr.expected.uncalledExcessBB) ? tr.expected.uncalledExcessBB : 0;
    // pot / price / hero stack FROM THE ENGINE (src/solver-translate-536.js huNodeValues: snapped to whole chips), so the decision validator
    // compares the engine's node with the decision point
    const nv = T6.huNodeValues(tr, out, bb);
    if (!nv.ok) refuseStage('error', 'node-mismatch', 'The DCFR node values cannot be read: ' + nv.problems.map((p) => p.code + ' ' + p.message).join('; '), { stage: st.index });
    const node = { path: tr.node.path.slice(), board: dp.board.slice(), street: dp.street, pot: nv.pot, price: nv.price, heroStack: nv.heroStack, effectiveStack: r6(dp.effectiveStack / bb),
      history, matchesRecordedLine: true, engine: { pot: out.pot, c: out.c, toCall: out.toCall, stack: out.stack, player: out.player, street: out.street, uncalledExcessBB: excess, derived: nv.engine,
        note: 'node.pot / price / heroStack are the engine values (pot + the uncalled excess above the effective stack; the hero street wager + toCall + excess; the effective stack left + the hero chips above it), snapped to whole chips (node_info prints 3 decimals)' },
      notInTree: map.notInTree };
    const detail = { engine: 'EightMax ' + ctx.engine.engineVersion + ' heads-up DCFR (cfg.c), postflop root (' + tr.rootStreet + ')', build: ctx.engine.build, iterations: sol.iterations, exploitabilityPct: sol.exploitabilityPct,
      exploitabilityChipsBB: sol.exploitabilityChips, targetReached: sol.targetReached, check64: st.record.check64, effectiveStackBB: tr.effectiveStackBB, sizes: tr.sizes, maxBets: tr.maxBets, changes: tr.changes,
      model: tr.model, liveSeats: tr.liveSeats, ranges: rangeBlock(tr),
      evConvention: 'evBB = the DCFR action EV of node_info evActions in big blinds: the hero\'s expected chips at the end of the hand relative to folding at this decision (fold = 0)' };
    const quality = { visited: null, rowFound: true, keyFound: null, reachUsesUniform: null, evStatus: evs.some(fin) ? 'completed' : 'unavailable', evMethod: 'dcfr-exact-tree', influence: null, maxFallbackShare: null,
      exploitabilityPct: sol.exploitabilityPct, check64: st.record.check64 };
    // 0.37.0 Milestone 6.6 (package Q, design 3.2 item 4): fallbackByAction in every result; DCFR stores a row for every combo of the solved
    // tree and has no fallback policy, so there is nothing to attribute (continuation-fallback is NOT RUN for the same reason)
    quality.fallbackByAction = { available: false, notApplicable: true, reason: 'not applicable: the DCFR solution has a strategy row for every combo of the solved tree (no fallback policy); its action EVs are exact within the tree', policy: 'dcfr', actions: [] };
    quality.currentContinuation = ET.currentContinuation(quality.fallbackByAction);
    st.record.heroRow = { strategyRow: raw, sum };
    const qc = oneRunChecks({ kind: 'dcfr', heroRowSum: sum, evAvailable: evs.some(fin), potBB: tr.cfg.pot, solve: { exploitabilityPct: sol.exploitabilityPct, exploitabilityChips: sol.exploitabilityChips }, check64: st.record.check64, stages: ctx.stages.map((s) => s.record), rootStreet: tr.rootStreet });
    attachQuality(quality, qc, ctx.linkedOpts.qualityGate);
    return { tr, actions, quality, repro, node, detail, insuff, map, qc, heroExtra: { rangeIndex: hi, side: tr.heroSide } };
  }

  // ---------------------------------------------------------------------------------------------------------- analyze
  async function analyzeOne(record, k, opts) {
    const o = isObj(opts) ? opts : {};
    const ctx = { t0: nowMs(), tool: o.tool || c.tool || TOOL, timing: { identityMs: null, replayMs: null, nodeMs: null, evMs: null, totalMs: null }, signal: o.signal || null, onProgress: o.onProgress, onEngineOutputs: o.onEngineOutputs || null,
      stages: [], warnings: [], extraErrors: [], jobDirs: [], leases: [], store: o.store || c.store || null, dp: null, solver: null, input: null, requestBlock: null, route: null, rootStreet: null };
    const nl = normaliseLinked(o);
    ctx.request = nl.request; ctx.linkedOpts = nl.linked;
    ctx.requestBlock = Object.assign({}, nl.request, { useCache: false, linked: nl.linked });
    ctx.input = { recordKey: null, recordSha256: null, actionIndex: isInt(k) && k >= 0 ? k : null, decisionPoint: null, record: null };
    ctx.deadline = ctx.t0 + nl.request.limits.timeoutMs;
    ctx.memExplicit = isObj(o.limits) && o.limits.memMiB !== undefined;
    ctx.threadsExplicit = isObj(o.limits) && o.limits.threads !== undefined;
    ctx.evExplicit = isObj(o.limits) && o.limits.evSamples !== undefined;
    try {
      if (closed) return refusal(ctx, 'error', 'analyzer-closed', 'The analyzer was closed');
      if (!nl.ok) { ctx.requestBlock = Object.assign({}, A.normaliseRequest({}).request, { useCache: false, linked: normaliseLinked({}).linked }); return refusal(ctx, 'error', 'invalid-request', 'Invalid request: ' + nl.problems.join('; '), { problems: nl.problems }); }
      const t1 = nowMs(), pr = A.parseRecord(record);
      if (!pr.ok) return refusal(ctx, 'error', 'invalid-record', pr.message);
      const rec = pr.record, rv = RH.validate(rec);
      ctx.input.recordKey = RH.recordKey(rec); ctx.input.recordSha256 = rv.ok ? sha256(RH.toLine(rec)) : null;
      if (o.embedRecord !== false && rv.ok) ctx.input.record = RH.canonical(rec);
      if (!rv.ok) return refusal(ctx, 'error', 'invalid-record', 'The record does not validate: ' + rv.errors.slice(0, 4).map((e) => e.code + ' ' + e.message).join('; '));
      if (!isInt(k) || k < 0) return refusal(ctx, 'error', 'invalid-action-index', 'The action index must be a whole number >= 0');
      const dp = HR.decisionPoint(rec, k); ctx.timing.replayMs = ms2(nowMs() - t1);
      ctx.dp = dp.ok ? dp : null;
      ctx.input.decisionPoint = R.decisionPointSummary(dp, { tags: dp.ok ? HR.classify(dp) : [] });
      if (!dp.ok) return refusal(ctx, 'error', 'invalid-decision-point', 'The decision point cannot be reconstructed: ' + (dp.problems || []).slice(0, 4).map((p) => p.code + ' ' + p.message).join('; '));
      const Rs = nl.linked.rootStreet === 'auto' ? dp.street : nl.linked.rootStreet;
      if (STREETS.indexOf(Rs) > STREETS.indexOf(dp.street)) return refusal(ctx, 'unsupported', 'unsupported-street-root', 'The root street ' + Rs + ' is after the decision street ' + dp.street);
      ctx.rootStreet = Rs;
      // package M2: the 6.5 EV sample default by route (only when the caller gave none)
      if (!ctx.evExplicit) { ctx.request.limits.evSamples = Rs === 'preflop' ? DEFAULTS.evSamples.preflop : DEFAULTS.evSamples.postflop; ctx.requestBlock.limits = Object.assign({}, ctx.request.limits); }
      if (Rs === 'preflop') return wrapPreflop(ctx, record, k, ctx.evExplicit ? o : Object.assign({}, o, { limits: Object.assign({}, o.limits || {}, { evSamples: DEFAULTS.evSamples.preflop }) }));
      // engine (identity verified before anything is trained)
      const t2 = nowMs(), en = await engineNow(); ctx.timing.identityMs = ms2(nowMs() - t2);
      if (!en.ok) return refusal(ctx, 'error', en.code, en.message);
      const eng = en.engine; ctx.engine = eng; ctx.solver = A.engineResultSummary(eng, root);
      if (eng.identityVerified !== true) return refusal(ctx, 'error', 'identity-not-verified', 'The engine ' + eng.engineId + ' (' + eng.label + ', build ' + eng.build + ') has no verified identity (' + eng.identityBasis + '); nothing is trained with it');
      if (!eng.has('node')) return refusal(ctx, 'unsupported', 'engine-feature-missing', 'The engine ' + eng.engineId + ' does not answer node queries (--node)');
      // the engine's capability flags go to every translation (src/solver-translate-536.js opts.features refuses a route the engine lacks)
      ctx.features = { huSolver: eng.has('huSolver'), postflopRoot: eng.has('postflopRoot'), weightedRanges: eng.has('weightedRanges') };
      // package M2: huFallback 'mw-mccfr-always' (study comparison rows only, labelled) uses the MCCFR postflop route for heads-up stages even
      // when the engine has the DCFR solver; 'mw-mccfr' uses it only when the engine lacks it
      ctx.huForcedMw = nl.linked.huFallback === 'mw-mccfr-always';
      ctx.huAvailable = ctx.features.huSolver && !ctx.huForcedMw; ctx.bridge = bridgeOf(eng);
      // before anything is trained: every heads-up stage needs the DCFR solver (or the labelled MCCFR fallback); > 6 live seats is refused
      for (let s = nl.linked.rootRanges === 'linked' ? 1 : STREETS.indexOf(Rs); s <= STREETS.indexOf(Rs); s++) {
        const n = T6.rootOf(dp, STREETS[s]).live.length;
        if (n > T6.MAX_POSTFLOP_SEATS) return refusal(ctx, 'unsupported', 'unsupported-players', n + ' live seats at the ' + STREETS[s] + ' (a postflop study has at most ' + T6.MAX_POSTFLOP_SEATS + ')');
        const mwStage = n > 2 || (n === 2 && !ctx.huAvailable);
        if (mwStage && !(ctx.features.postflopRoot && ctx.features.weightedRanges)) return refusal(ctx, 'unsupported', 'engine-feature-missing', 'The ' + STREETS[s] + ' needs a multiway postflop root with weighted ranges (capabilities features.postflopRoot and features.weightedRanges), which engine ' + eng.engineId + ' (' + eng.engineVersion + ', build ' + eng.build + ') does not list. Nothing was trained', { stage: null, street: STREETS[s], features: Object.assign({}, ctx.features) });
        if (n === 2 && !ctx.huAvailable && nl.linked.huFallback === 'refuse') return refusal(ctx, 'unsupported', 'engine-feature-missing', 'The ' + STREETS[s] + ' is heads-up: it needs the DCFR solver (capabilities.huSolver), which engine ' + eng.engineId + ' (' + eng.engineVersion + ', build ' + eng.build + ') does not list. Nothing was trained. huFallback "mw-mccfr" uses the MCCFR postflop route instead (labelled)', { stage: null, street: STREETS[s] });
      }
      // 0.37.0 Milestone 6.6 (package Q, design 3.2 item 2): the EV policy from the engine's capabilities; an explicit averageThenCurrent on
      // an engine that does not list it is refused before anything is trained when the final stage uses --ev (MCCFR; DCFR needs no --ev)
      ctx.evCaps = ET.evCapabilities(eng);
      if (nl.request.evStages) {
        const pol = ET.choosePolicy(nl.request.evStages.policy, ctx.evCaps, 'engine ' + eng.engineId + ' (' + eng.engineVersion + ', build ' + eng.build + ')');
        const nR = T6.rootOf(dp, Rs).live.length, mwFinal = nR > 2 || (nR === 2 && !ctx.huAvailable);
        if (!pol.ok && nl.request.ev && mwFinal) return refusal(ctx, 'unsupported', pol.code, pol.message + '. Nothing was trained', { stage: null, requested: pol.requested, evPolicies: ctx.evCaps.policies.slice() });
        ctx.evPolicy = pol.ok ? pol : null;
      }
      // ranges at the root
      let W;
      try {
        if (nl.linked.rootRanges === 'linked') {
          W = await stagePreflop(ctx, rec);
          for (let s = 1; s < STREETS.indexOf(Rs); s++) W = await stageStreet(ctx, rec, STREETS[s], W);
        } else {
          const seats = T6.rootOf(dp, Rs).live.map((x) => x.seat);
          W = nl.linked.rootRanges === 'uniform' ? uniformRanges(seats) : nl.givenRanges;
        }
        // line coverage: the stages together cover the recorded line before the root (every action after the early preflop folds)
        if (nl.linked.rootRanges === 'linked') {
          const before = firstOn(dp, Rs) < 0 ? dp.history.length : firstOn(dp, Rs), fv = dp.history.findIndex((h) => h.street === 'preflop' && h.type !== 'fold');
          const covered = new Set(ctx.stages.flatMap((s) => s.record.line || [])), missing = [];
          for (let j = Math.max(0, fv); j < before; j++) if (!covered.has(j)) missing.push(j);
          ctx.lineCoverage = { before, covered: [...covered].sort((a, b) => a - b), missing };
          if (missing.length) refuseStage('error', 'line-not-covered', 'The linked stages do not cover recorded actions ' + JSON.stringify(missing));
        }
        const fr = await finalStage(ctx, Rs, W);
        return complete(ctx, fr);
      } catch (e) {
        if (e instanceof StageRefusal) return refusal(ctx, e.status, e.code, e.message, Object.assign({ stage: e.detail.stage === undefined ? null : e.detail.stage }, e.detail), { warnings: ctx.warnings });
        throw e;
      } finally { for (const d of ctx.jobDirs) if (d) ctx.bridge.cleanup(d); for (const rl of ctx.leases) rl(); }
    } catch (e) {
      return refusal(ctx, 'error', 'analyzer-error', 'Linked analyzer error: ' + msgOf(e));
    }
  }

  function complete(ctx, fr) {
    const dp = ctx.dp, warnings = ctx.warnings, R0 = ctx.rootStreet;
    const over = ctx.stages.filter((s) => (s.record.rangeFallbackMaxShare || 0) > THRESHOLDS.RANGE_FALLBACK_MAX);
    const insuff = fr.insuff.slice();
    for (const s of ctx.stages) for (const [seat, sh] of Object.entries(s.record.rangeFallbackShare || {})) if (sh > 0) warnings.push(warn('range-fallback', 'Stage ' + s.index + ' (' + s.street + '): seat ' + seat + ' range built with ' + (sh * 100).toFixed(2) + ' % uniform-fallback mass'));
    let overridden = false;
    if (over.length) {
      if (ctx.linkedOpts.overrideRangeFallback) { overridden = true; warnings.push(warn('range-fallback-override', 'OVERRIDE (user flag overrideRangeFallback): range fallback share above ' + THRESHOLDS.RANGE_FALLBACK_MAX + ' in stage ' + over.map((s) => s.index).join(', ') + ' accepted; the result is not established as trained')); }
      else insuff.push('the range fallback share is above ' + THRESHOLDS.RANGE_FALLBACK_MAX + ' in stage ' + over.map((s) => s.index + ' (' + s.street + ', max ' + s.record.rangeFallbackMaxShare.toFixed(4) + ')').join(', '));
    }
    if (fr.qc) {
      // range-fallback is the package T rule above (with its override); the other failed checks are gated here (Q-4)
      const qcFail = fr.qc.checks.filter((c) => c.status === 'FAIL' && !(c.id === 'range-fallback' && (overridden || over.length)) && !Qm().REPORTED_CHECKS.includes(c.id));   // 6.6: reported checks never gate
      if (qcFail.length && fr.qc.classification.resultClass === 'insufficiently-trained') {
        const txt = failedChecks({ checks: qcFail }).join('; ');
        if (ctx.linkedOpts.qualityGate === 'enforce') insuff.push('quality check failed (analysis/quality.cjs): ' + txt);
        else warnings.push(warn('quality-check-failed', 'Quality check failed (analysis/quality.cjs, qualityGate record: the result class is NOT changed): ' + txt));
      }
    }
    if (ctx.linkedOpts.rootRanges !== 'linked') warnings.push(warn('model-assumption', 'root ranges ' + (ctx.linkedOpts.rootRanges === 'uniform' ? 'uniform (assumption: uniform ranges; the recorded line before the ' + R0 + ' is not solved)' : 'given by the caller (not solved here)')));
    const stableStages = ctx.stages.map((s) => s.record);
    const abst = ctx.stages.filter((s) => s.record.abstraction && s.record.abstraction.applied === true);   // package H: never silent
    const label = 'EightMax ' + ctx.engine.engineVersion + ' ' + (fr.tr.route === 'hu-dcfr' ? 'heads-up DCFR' : 'MCCFR postflop') + ' native calculation, ' + R0 + ' root' + (ctx.linkedOpts.rootRanges === 'linked' ? ', linked over ' + ctx.stages.length + ' stage' + (ctx.stages.length === 1 ? '' : 's') : ', ' + ctx.linkedOpts.rootRanges + ' ranges')
      + ' (mwcli build ' + ctx.engine.build + (ctx.engine.devOverride ? ', dev-override' : '') + ')' + (overridden ? ' / OVERRIDE: range fallback above threshold' : '')
      + (abst.length ? ' / ' + abst.map((s) => 'stage ' + s.index + ' ' + s.record.abstraction.label).join('; ') + ' (approximate-abstracted)' : '');
    const source = { kind: 'native-calculation', label, detail: Object.assign({}, fr.detail, { stages: stableStages.length }) };
    if (insuff.length) {
      return refusal(ctx, 'insufficiently-trained', 'insufficiently-trained', 'The quality checks failed: ' + insuff.join('; ') + '. No recommendation is shown (raise the budgets)',
        { withheld: { actions: fr.actions, node: fr.node, label }, reasons: insuff }, { quality: fr.quality, warnings, reproducibility: fr.repro });
    }
    const parts = {
      source, node: fr.node, hero: heroOf(dp, fr.heroExtra), actions: fr.actions, betSizes: fr.actions.filter((a) => a.kind === 'raise' || a.kind === 'all-in').map((a) => a.toBB), aggregate: null,
      resultClass: abst.length ? AB.RESULT_CLASS : 'approximate', coverage: { status: 'exact', quality: fr.quality, warnings }, reproducibility: fr.repro, resources: { stages: ctx.stages.length },
      errors: ctx.extraErrors.slice(),
    };
    const v = DV.validate(dp, parts, { rootStreet: R0 }), problems = v.problems.concat(fr.map.problems.filter((p) => p.code !== 'engine-action-illegal'));
    if (problems.length) {
      return refusal(ctx, 'error', 'decision-validation-failed', 'The native output failed the decision validation (' + problems.slice(0, 4).map((p) => p.code).join(', ') + '); it is not shown as a recommendation',
        { rejected: { actions: fr.actions, node: fr.node, problems } }, { quality: fr.quality, warnings, reproducibility: fr.repro, errors: problems.slice(0, 20).map((p) => ({ code: p.code, message: p.message })) });
    }
    parts.validation = { ok: true, problems: [] };
    return finish(ctx, parts);
  }

  /** A preflop decision: the 6.4 analysis, as a version-2 result (route preflop-mccfr, one stage). */
  async function wrapPreflop(ctx, record, k, o) {
    let cap = {}, r, deals = (o.budgets && o.budgets.preflop) || (o.limits && o.limits.deals) || DEFAULTS.budgets.preflop;
    const stepDown = [];
    for (;;) {
      cap = {};
      const onOut = (kind, v) => { cap[kind] = v; tapOut(ctx, kind, v); };
      const es = ctx.request.evStages;   // 0.37.0 Milestone 6.6 (package Q): the normalised two-stage EV / EV policy go to the 6.4 path
      r = await inner.analyze(record, k, Object.assign({}, o, { tool: ctx.tool, budgets: undefined, hu: undefined, huFallback: undefined, rangeMethod: undefined, rootStreet: undefined, rootRanges: undefined, overrideRangeFallback: undefined, heroFloor: undefined, keepFiles: undefined, qualityGate: undefined, budgetStepDown: undefined, onEngineOutputs: onOut,
        limits: Object.assign({}, o.limits || {}, { deals }), evTwoStage: es ? { enabled: es.enabled, timeBudgetMs: es.timeBudgetMs } : undefined, evPolicy: es ? es.policy : undefined }));
      // package M2: the table limit -> the next lower budget step, labelled and recorded (never silent)
      const code = r.errors && r.errors[0] ? r.errors[0].code : null, lim = (r.request && r.request.limits) || {};
      const next = code === MB.CODES.incomplete && isTableLimit(cap.train) && ctx.linkedOpts.budgetStepDown ? ctx.linkedOpts.budgetStepDown.find((b) => b < deals) : undefined;
      if (next === undefined) break;
      const sd = stepRecord(cap.train, deals, next, lim.memMiB === undefined ? null : lim.memMiB);
      stepDown.push(sd); deals = next;
    }
    ctx.route = 'preflop-mccfr'; ctx.solver = r.solver; ctx.timing = Object.assign({}, r.timing);
    if (stepDown.length && r.coverage) r.coverage.warnings = (r.coverage.warnings || []).concat(stepDown.map((sd) => warn('budget-reduced-table-limit', 'budget reduced: table limit - stage 0 (preflop): ' + sd.text)));
    ctx.requestBlock = Object.assign({}, r.request, { linked: ctx.linkedOpts });
    const q = r.coverage && r.coverage.quality, kind = r.source && r.source.kind;
    const rp = r.reproducibility || {};
    if (kind === 'native-calculation' || (kind === 'none' && rp.specSha256)) {
      const st = newStage(ctx, 'preflop', 'preflop-mccfr', 'mccfr-preflop'); st.record.final = true; st.record.budget = rp.deals || null;
      if (stepDown.length) st.record.budgetStepDown = stepDown;
      Object.assign(st.record, { specSha256: rp.specSha256 || null, stateSha256: rp.stateSha256 || null, trainingDeals: rp.training ? rp.training.trainingDeals : null, iterations: rp.training ? rp.training.iterations : null,
        nodeOutputSha256: rp.nodeOutputSha256 || null, rows: r.resources ? r.resources.rows : null, states: r.resources ? r.resources.states : null, tableMiB: r.resources ? r.resources.tableMiB : null,
        heroRow: q ? { visited: q.visited, rowFound: q.rowFound, keyFound: q.keyFound, reachUsesUniform: q.reachUsesUniform } : null });
      Object.assign(st.measurements, { wallSeconds: r.resources ? r.resources.wallSeconds : null, peakRssMiB: r.resources ? r.resources.peakRssMiB : null });
    }
    // Q-4: the one-run quality checks of the 6.4 path, from its raw --node / --ev outputs (a cache hit has no fresh outputs: node / EV NOT RUN)
    let qc = null;
    if (q && (kind === 'native-calculation' || (kind === 'none' && cap.node))) {
      const tr = cap.translation;
      qc = oneRunChecks({ kind: 'mccfr', nodeOut: cap.node || null, heroRangeIndex: tr ? tr.heroRangeIndex : undefined, evOut: cap.ev || null, evWhy: cap.node ? 'the EV was not run' : 'no fresh engine output (cache hit or no node query)', evTwoStage: q.evTwoStage || null,
        potBB: tr ? tr.spec.rules.pot0 + tr.spec.rules.posted.reduce((a, b) => a + b, 0) : null, utility: tr && tr.spec.icm ? 'icm' : 'chip', stages: [], rootStreet: 'preflop' });
      r.coverage.quality = attachQuality(Object.assign({}, q), qc, ctx.linkedOpts.qualityGate);
    }
    const parts = { source: r.source, node: r.node, hero: r.hero, actions: r.actions, betSizes: r.betSizes, aggregate: r.aggregate, coverage: r.coverage, reproducibility: r.reproducibility, resources: r.resources, validation: r.validation, errors: r.errors };
    if (kind === 'native-calculation' && qc) {
      const qcFail = qc.checks.filter((x) => x.status === 'FAIL' && !Qm().REPORTED_CHECKS.includes(x.id));   // 6.6: reported checks never gate
      if (qcFail.length && qc.classification.resultClass === 'insufficiently-trained') {
        const txt = failedChecks({ checks: qcFail }).join('; ');
        if (ctx.linkedOpts.qualityGate === 'enforce') {
          return refusal(ctx, 'insufficiently-trained', 'insufficiently-trained', 'The quality checks failed: quality check failed (analysis/quality.cjs): ' + txt + '. No recommendation is shown',
            { withheld: { actions: r.actions, node: r.node, label: r.source.label }, reasons: ['quality check failed (analysis/quality.cjs): ' + txt] }, { quality: r.coverage.quality, warnings: r.coverage.warnings, reproducibility: r.reproducibility });
        }
        r.coverage.warnings = r.coverage.warnings.concat([warn('quality-check-failed', 'Quality check failed (analysis/quality.cjs, qualityGate record: the result class is NOT changed): ' + txt)]);
      }
    }
    if (kind === 'native-calculation' && q && (q.visited === false || q.rowFound === false)) {
      return refusal(ctx, 'insufficiently-trained', 'insufficiently-trained', 'The quality checks failed: ' + [q.visited === false ? 'the hero node was not visited' : null, q.rowFound === false ? 'the hero hand has no stored row' : null].filter(Boolean).join('; ') + '. No recommendation is shown',
        { withheld: { actions: r.actions, node: r.node, label: r.source.label } }, { quality: q, warnings: r.coverage.warnings, reproducibility: r.reproducibility });
    }
    parts.resultClass = kind === 'native-calculation' ? 'approximate' : kind === 'precomputed-strategy' ? 'precomputed' : kind === 'approximation' ? 'approximate' : r.coverage.status === 'unsupported' ? 'unsupported' : 'error';
    if (kind !== 'none') { const v = DV.validate(ctx.dp, parts); if (!v.ok) return refusal(ctx, 'error', 'decision-validation-failed', 'The preflop result failed the decision validation', { problems: v.problems }); }
    ctx.timing.totalMs = r.timing ? r.timing.totalMs : null;
    const res = R.makeV2(Object.assign(base(ctx), parts, { timing: Object.assign({}, ctx.timing) }));   // package M2: the 6.4 timings kept (not in the stable form)
    const sv = R.validate(res);
    return sv.ok ? res : refusal(ctx, 'error', 'result-invalid', sv.problems.slice(0, 6).map((p) => p.code + ': ' + p.message).join('; '));
  }

  function close() { closed = true; for (const b of bridges) b.cleanupAll(); inner.close(); }
  return Object.freeze({ analyze: analyzeOne, close, manager: c.engineManager || null, config: Object.freeze({ root, workBase }) });
}

/** One-off linked analysis with a fresh analyzer. Never rejects. */
async function analyzeLinked(record, k, opts, cfg) {
  const a = createLinkedAnalyzer(cfg || {});
  try { return await a.analyze(record, k, opts); } finally { a.close(); }
}

module.exports = Object.freeze({ TOOL, THRESHOLDS, DEFAULTS, propagationTol, normaliseLinked, oneRunChecks, attachQuality, createLinkedAnalyzer, analyzeLinked, analyze536: analyzeLinked });
