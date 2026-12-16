#!/usr/bin/env node
'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.5 (package C, design sections 3 and 7): the 134-cell NATIVE SAMPLE of 6.4 re-run with the 6.5
 * routing (analysis/linked-analyzer.cjs), OFFLINE replay only.
 *
 * The cells are the 6.4 native subset (tools/solver-coverage-0370m64.cjs buildMatrix + nativeSubset: the same ids, the same scripts, the
 * same record keys as the 6.4 PC run, which is checked against --pc FILE when given). Each cell is analysed with the 6.5 route of its
 * decision street:
 *   preflop                        -> preflop-mccfr (the 6.4 analysis, translate535 byte-identical, wrapped into a version-2 result)
 *   postflop, 3..6 live at the root -> mw-mccfr-postflop (linked: stage 0 preflop MCCFR -> ranges -> street stages -> final)
 *   postflop, 2 live at the root    -> hu-dcfr: NOT RUN unless --run-hu (and the engine lists capabilities.huSolver, the mwcli --hu-* verbs
 *                                      of package S2; checked, never assumed). --hu-mw-fallback runs them with huFallback 'mw-mccfr-always'
 *                                      (labelled mw-route-for-heads-up) as a SEPARATE comparison row; it is never counted as the hu-dcfr row.
 *   more than 6 live postflop       -> the translator refuses (unsupported-players), not run.
 * Profiles (--profile):
 *   m64          the 6.4 PC settings: every stage 20,000 deals; a budget refusal (no-strategy-row, strategy-not-trained, or the 6.5 class
 *                insufficiently-trained) is retried ONCE with every stage at 100,000 deals (the 6.4 maxDeals); evSamples 2000, evSeed 7,
 *                memMiB 1024, threads 1 (the PC asked for 2 and used 1: the 5.35 shared action streams train on one thread)
 *   m65-default  the 6.5 default budgets of analysis/linked-analyzer.cjs DEFAULTS (preflop 500,000, flop / turn / river 200,000), no retry,
 *                memory 2048 MiB (the analyzer default; at 1024 MiB, 500,000 preflop deals reached the engine's table limit)
 * Two usable columns (fix pass C-R2; design 0.3 item 2 / section 4: approximate = trained AND the quality checks pass):
 *   usable (package T rule)       the result carries a recommendation (actions) with resultClass approximate (or exact / precomputed) and
 *                                 passed the decision validation (src/decision-validator.js, inside the analyzer), with qualityGate 'record'
 *   usable with quality checks    the same AND no one-run check of analysis/quality.cjs failed (row-trained, visits, ev-ci95, continuation /
 *                                 range fallback): exactly the result the default qualityGate 'enforce' would show. With --gate enforce the
 *                                 cells are run under 'enforce' (a failed check is then a budget refusal: the m64 retry at 100,000 applies)
 * Seed and budget stability are NOT RUN here (one training per cell).
 * Every attempt records its trainings (stage, deals reached, rows, table MiB, peak RSS, limitReached, refusal code; C-R3), so a refused
 * training (solver-training-incomplete: the table limit) shows how far it got.
 * Before = the 6.4 PC file (Windows, EightMax 5.35 Windows build, i7-13700F); after = this machine (Linux, the 5.36 Linux mwcli named by
 * EIGHTMAX_M65_MWCLI + EIGHTMAX_M65_MWCLI_SHA256). The platform and version differ: a stated difference, not a controlled comparison.
 *
 *   node tools/solver-coverage-0370m65.cjs --out RUN.jsonl [--profile m64|m65-default] [--ids a,b|--ids-file F] [--pc PC-coverage.json]
 *        [--run-hu] [--hu-mw-fallback] [--gate record|enforce] [--limit N] [--data DIR] [--report OUT.json] [--md OUT.md] [--report-only]
 *        [--ev-two-stage] [--ev-policy auto|average|averageThenCurrent]
 *        [--abstract-upstream] [--hu-time-exempt]   (0.37.0 Milestone 6.6 package H; both labelled opt-ins, default off / cap)
 *   0.37.0 Milestone 6.6 (package Q): the runs keep the 6.5 one-run EV with policy average (evTwoStage false, evPolicy average: the 6.5
 *   settings this tool measures) unless --ev-two-stage / --ev-policy are given; the choice is in every result's request.evStages
 *   0.37.0 Milestone 6.6 (package H, design 4 items 4 and 6): --abstract-upstream turns on abstractUpstreamWhenOverMemory (the labelled
 *   benchmark setting of analysis/abstraction-0370m66.cjs; default OFF). Results on an abstracted heads-up tree (approximate-abstracted)
 *   are NEVER counted in the usable columns: every row has usableAbstracted and abstraction, the tables a separate column and paragraph.
 *   Heads-up rows record the DCFR time limit (timeLimitSeconds, timeLimitBasis). The report names the current Workbench version.
 *   --hu-time-exempt (labelled opt-in, review of package H finding 1): huTimeLimit.analysisDeadline exempt, i.e. a heads-up DCFR solve is
 *   bounded by its resource-aware limit (up to 4 h) and NOT by the cell budget limits.timeoutMs / --timeout-s; default cap (the 6.5 rule:
 *   the cell budget bounds every solve, so shard and job times planned on it stay valid). Every row records huTimeDeadline.
 *   RUN.jsonl is appended one line per cell; a cell already in it (same id, profile and row kind) is skipped (resume).
 *   --report-only builds the report from RUN.jsonl (and --pc) without running anything; --engine-of REPORT.json takes the engine block
 *   (build, program SHA-256, huSolver) from an earlier report of the same run, because the rows do not repeat it.
 *   0.37.0 Milestone 6.6 (package B, design 6): --set-file SET.json runs the decisions of an unseen validation set
 *   (tools/bench-unseen-0370m66.cjs; the records are in the file) instead of the 134 cells, with the same profile and options;
 *   --ev-time-budget-s N sets evTwoStage.timeBudgetMs (default 600 s, the analyzer default; only with --ev-two-stage). Every row carries
 *   settings (the options given to the analyzer and the request it recorded) and bench (tools/bench-row-0370m66.cjs: engine build, checks,
 *   EV policy, two-stage decision, EV runs, fallback by action, average / current shares), read by tools/bench-report-0370m66.cjs.
 * Exit codes: 0 ok; 1 a cell failed to replay / an id or record key differs from the PC file; 2 usage error; 3 no engine.
 * Exports: TOOL, PROFILES, ROUTE_OF, cellsOf, routeFor, budgetsOf, analyzeOptionsOf (package P: the options of one attempt), usableOf, usableAbstractedOf, abstractionOf, rowOf, runCells, readJsonl, beforeFromPc, buildReport, renderMarkdown, main.
 * This tool starts no process itself: the engine manager and the bridge start mwcli (one at a time). */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto');
const ROOT = path.join(__dirname, '..');
const RHT = require('./record-hands-0370m64.cjs'), C64 = require('./solver-coverage-0370m64.cjs');
const HR = require('../src/hand-replay.js'), T5 = require('../src/solver-translate-535.js'), T6 = require('../src/solver-translate-536.js');
const R = require('../src/solver-analysis-result.js'), ABS = require('../analysis/abstraction-0370m66.cjs');   // 0.37.0 Milestone 6.6 (package H)
const BR = require('./bench-row-0370m66.cjs');   // 0.37.0 Milestone 6.6 (package B): per-cell settings and benchmark fields
const ABSTRACTED_CLASS = ABS.RESULT_CLASS;

const TOOL = 'tools/solver-coverage-0370m65.cjs';
const REPORT_FORMAT = 'eightmax-workbench-solver-coverage-m65', REPORT_VERSION = 1;
const STREETS = Object.freeze(['preflop', 'flop', 'turn', 'river']);
const BUDGET_CODES = Object.freeze(['no-strategy-row', 'strategy-not-trained', 'insufficiently-trained']);
const LIMITS = Object.freeze({ threads: 1, memMiB: 1024, evSamples: 2000, evSeed: 7, timeoutMs: 1200000 });
const PROFILES = Object.freeze({
  m64: Object.freeze({ id: 'm64', label: '6.4 PC settings: 20,000 deals per stage, one retry at 100,000 (maxDeals); memory 1024 MiB', ladder: Object.freeze([20000, 100000]), memMiB: 1024 }),
  // memory 2048 MiB (the analyzer default and the cap on this shared machine): at 1024 MiB, 500,000 preflop deals reached the table limit (measured: 3 of the first 6 cells, all preflop)
  'm65-default': Object.freeze({ id: 'm65-default', label: '6.5 default budgets (analysis/linked-analyzer.cjs DEFAULTS: preflop 500,000, postflop 200,000), no retry; memory 2048 MiB', ladder: Object.freeze(['defaults']), memMiB: 2048 }),
  // package M2: the 6.5 DEFAULTS of the linked analyzer as the Workbench uses them - budgets, the EV sample counts (DEFAULTS.evSamples by
  // route; no --ev-samples given), the budget step-down at the table limit, the heads-up DCFR options and memory (hu.memMiB from the hardware
  // rule unless --hu-mem); MCCFR memory 2048 MiB (the analysis default), 1 thread
  'm65-m2': Object.freeze({ id: 'm65-m2', label: '6.5 defaults (package M2): linked-analyzer DEFAULTS (budgets preflop 500,000 / postflop 200,000, evSamples by route, budget step-down at the table limit, hu options), no retry; MCCFR memory 2048 MiB; heads-up DCFR memory hu.memMiB (hardware rule unless --hu-mem)', ladder: Object.freeze(['defaults']), memMiB: 2048, defaultEvSamples: true, stepDown: true, hu: Object.freeze({ memMiB: 'hardware' }) }),
});
const ROUTE_OF = Object.freeze({ preflop: 'preflop-mccfr', multiway: 'mw-mccfr-postflop', headsUp: 'hu-dcfr', tooMany: 'unsupported-players' });
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const sha256 = (t) => crypto.createHash('sha256').update(t).digest('hex');
const r3 = (x) => (typeof x === 'number' && Number.isFinite(x) ? Math.round(x * 1000) / 1000 : null);

// ------------------------------------------------------------------------------------------------------------------- cells
/** The 6.4 cells by id and the 6.4 native subset (same ids and order as the PC run). Offline; ~20 s (the 6.4 matrix is evaluated). */
function cellsOf() {
  const m = C64.buildMatrix(), byId = new Map(m.cells.map((c) => [c.id, c]));
  const ev = C64.evaluateMatrix(m);
  return { byId, subset: C64.nativeSubset(ev.cells), fingerprint: C64.fingerprint(ev.cells) };
}
/** package B: the decisions of an unseen set file (tools/bench-unseen-0370m66.cjs) as cells {byId, subset, fingerprint}. */
function setCellsOf(file) {
  const U = require('./bench-unseen-0370m66.cjs'), doc = U.loadSet(file), byId = U.cellsOfSet(doc);
  return { byId, subset: [...byId.keys()], fingerprint: doc.fingerprint };
}
/** The 6.5 route of a decision (static; the translator decides refusals). */
function routeFor(dp) {
  if (dp.street === 'preflop') return { route: ROUTE_OF.preflop, live: dp.seats.filter((s) => s.status !== 'folded').length };
  const n = T6.rootOf(dp, dp.street).live.length;
  return { route: n === 2 ? ROUTE_OF.headsUp : n > 6 ? ROUTE_OF.tooMany : ROUTE_OF.multiway, live: n };
}
const budgetsOf = (step) => (step === 'defaults' ? undefined : { preflop: step, flop: step, turn: step, river: step });
/** usable: a recommendation that passed the validation, class approximate / exact / precomputed. */
function usableOf(r) { return !!(r && Array.isArray(r.actions) && r.actions.length > 0 && ['approximate', 'exact', 'precomputed'].includes(r.resultClass) && !(r.errors || []).length); }
/** 0.37.0 Milestone 6.6 (package H, design 4 item 4): a recommendation on an EXPLICITLY ABSTRACTED heads-up tree (class approximate-abstracted;
 *  opt-in --abstract-upstream). NEVER counted as usable above: the tables give it a column of its own. r: a result or a JSONL row. */
function usableAbstractedOf(r) {
  if (!r) return false;
  if (typeof r.usableAbstracted === 'boolean') return r.usableAbstracted;
  return !!(Array.isArray(r.actions) && r.actions.length > 0 && r.resultClass === ABSTRACTED_CLASS && !(r.errors || []).length);
}
/** The abstraction of a result in a row (null when none was tried): per stage the level and its label, plus the stages that did not fit. */
function abstractionOf(r) {
  const A = r && r.linked && r.linked.abstraction; if (!A) return null;
  return { applied: A.applied === true, stages: (A.stages || []).map((x) => ({ index: x.index, street: x.street, scope: x.scope, level: x.level, label: x.label, changedLists: x.changedLists, maxBets: x.maxBets })),
    notFitting: (A.notFitting || []).map((x) => ({ index: x.index, street: x.street, attempts: (x.attempts || []).map((a) => a.level + ':' + (a.estimateMiB === undefined ? '-' : a.estimateMiB)) })) };
}
/** usable with the quality checks (C-R2): usable and no failed one-run check, i.e. what qualityGate 'enforce' shows. r: a result, or a JSONL
 *  row / attempt ({usable, warnings: [codes]}) of either gate (under 'enforce' a failed check already made it not usable). */
function usableWithQualityOf(r) {
  if (!r) return false;
  const usable = typeof r.usable === 'boolean' ? r.usable : usableOf(r);
  const codes = (r.warnings || (r.coverage && r.coverage.warnings) || []).map((w) => (typeof w === 'string' ? w : w.code));
  return usable && !codes.includes('quality-check-failed');
}
const fin = (v) => typeof v === 'number' && Number.isFinite(v);
/** The compact record of one training the analyzer reported (onEngineOutputs 'train'), refused or not (C-R3). */
function trainingOf(t) {
  const i = (t && t.info) || {};
  return { stage: t.stage === undefined ? 0 : t.stage, street: t.street || 'preflop', ok: t.ok === true, code: t.ok ? null : t.code || null,
    dealsRequested: fin(t.deals) ? t.deals : null, dealsReached: fin(t.totalDeals) ? t.totalDeals : fin(i.trainingDeals) ? i.trainingDeals : null, limitReached: i.limitReached === true,
    rows: fin(i.rows) ? i.rows : null, states: fin(i.states) ? i.states : null, tableMiB: fin(i.tableMiB) ? i.tableMiB : null,
    peakRssMiB: fin(t.peakRssMiB) ? t.peakRssMiB : fin(i.processPeakRssMiB) ? i.processPeakRssMiB : null, wallSeconds: fin(t.wallSeconds) ? t.wallSeconds : fin(i.wallSeconds) ? i.wallSeconds : null };
}
function errCode(r) { return r && r.errors && r.errors[0] ? r.errors[0].code : null; }

/** The compact row of one analysis attempt. */
function attemptOf(r, budget, ms, trains) {
  const q = (r.coverage && r.coverage.quality) || {};
  return { budget, resultClass: r.resultClass, error: errCode(r), usable: usableOf(r), usableWithQuality: usableWithQualityOf(r), usableAbstracted: usableAbstractedOf(r), qualityClass: q.qualityClass || null, gate: q.gate || null, wallMs: Math.round(ms),
    warnings: [...new Set(((r.coverage && r.coverage.warnings) || []).map((w) => w.code))], trainings: (trains || []).map(trainingOf) };
}
function rowOf(cell, meta, r, attempts, extra) {
  const q = (r && r.coverage && r.coverage.quality) || {}, lk = (r && r.linked) || {};
  const stages = Array.isArray(lk.stages) ? lk.stages.map((s) => ({ index: s.index, street: s.street, route: s.route, budget: s.budget === undefined ? null : s.budget, trainingDeals: s.trainingDeals === undefined ? null : s.trainingDeals,
    rows: s.rows === undefined ? null : s.rows, rangesMethod: s.rangesMethod || null, rangeFallbackMaxShare: s.rangeFallbackMaxShare === undefined ? null : r3(s.rangeFallbackMaxShare),
    heroRow: s.heroRow || null, specSha256: s.specSha256 || null, stateSha256: s.stateSha256 || null, wallSeconds: s.measurements ? s.measurements.wallSeconds : null, peakRssMiB: s.measurements ? s.measurements.peakRssMiB : null,
    budgetStepDown: Array.isArray(s.budgetStepDown) ? s.budgetStepDown : null,
    hu: s.route === 'hu-dcfr' ? { iterations: s.iterations === undefined ? null : s.iterations, exploitabilityPct: s.exploitabilityPct === undefined ? null : r3(s.exploitabilityPct), targetReached: s.targetReached === undefined ? null : s.targetReached,
      memMiB: s.memory ? s.memory.memMiB : null, memorySource: s.memory ? s.memory.source : null, estimateMiB: s.memory ? s.memory.estimateMiB : null, threads: s.threads === undefined ? null : s.threads,
      timeLimitSeconds: s.timeLimit && fin(s.timeLimit.seconds) ? s.timeLimit.seconds : null, timeLimitBasis: s.timeLimit ? s.timeLimit.basis || null : null, abstractionLevel: s.abstraction && s.abstraction.applied ? s.abstraction.level : null,
      seconds: s.measurements && fin(s.measurements.seconds) ? s.measurements.seconds : null, secondsPerIteration: s.measurements && fin(s.measurements.secondsPerIteration) ? s.measurements.secondsPerIteration : null, peakRssMiB: s.measurements && fin(s.measurements.peakRssMiB) ? s.measurements.peakRssMiB : null } : null })) : [];
  const det = (r && r.source && r.source.detail) || {};
  return Object.assign({ id: cell.id, street: meta.street, live: meta.live, route: meta.route, recordKey: meta.recordKey, actionIndex: meta.actionIndex, ran: true,
    attempts, resultClass: r.resultClass, usable: usableOf(r), usableWithQuality: usableWithQualityOf(r), usableAbstracted: usableAbstractedOf(r), abstraction: abstractionOf(r), gate: q.gate || null, error: errCode(r), errors: (r.errors || []).map((e) => e.code), errorMessage: r.errors && r.errors[0] ? String(r.errors[0].message || '').slice(0, 300) : null,
    routeUsed: r.route || null, rootStreet: r.rootStreet || null, sourceKind: r.source ? r.source.kind : null,
    actions: (r.actions || []).map((a) => ({ id: a.id, kind: a.kind, toChips: a.toChips, frequency: r3(a.frequency), evBB: r3(a.evBB), evStatus: a.evStatus || null })),
    withheld: r.source && r.source.detail && r.source.detail.withheld ? { actions: (r.source.detail.withheld.actions || []).length } : null,
    quality: { qualityClass: q.qualityClass || null, rule: q.qualityClassification ? q.qualityClassification.rule : null, checks: Array.isArray(q.checks) ? q.checks.map((c) => ({ id: c.id, status: c.status, measured: typeof c.measured === 'number' ? r3(c.measured) : typeof c.measured === 'boolean' ? c.measured : null, threshold: typeof c.threshold === 'number' ? r3(c.threshold) : null })) : [],
      visited: q.visited === undefined ? null : q.visited, rowFound: q.rowFound === undefined ? null : q.rowFound, keyFound: q.keyFound === undefined ? null : q.keyFound, evStatus: q.evStatus || null, maxFallbackShare: q.maxFallbackShare === undefined ? null : q.maxFallbackShare },
    warnings: [...new Set(((r.coverage && r.coverage.warnings) || []).map((w) => w.code))], stages,
    trainings: attempts.length && attempts[attempts.length - 1].trainings ? attempts[attempts.length - 1].trainings : [],
    specSha256: r.reproducibility ? r.reproducibility.specSha256 || null : null, stateSha256: r.reproducibility ? r.reproducibility.stateSha256 || null : null,
    timing: r.timing ? { totalMs: r.timing.totalMs === undefined ? null : r.timing.totalMs } : null, resources: r.resources ? { threadsUsed: r.resources.threadsUsed, peakRssMiB: r.resources.peakRssMiB } : null,
    huMemoryRefusal: errCode(r) === 'hu-memory-refused' ? { stage: det.stage === undefined ? null : det.stage, street: det.street || null, estimateMiB: fin(det.estimateMiB) ? det.estimateMiB : null, memMiB: fin(det.memMiB) ? det.memMiB : null, memorySource: det.memorySource || null, engineGuardMiB: fin(det.engineGuardMiB) ? det.engineGuardMiB : null, aboveEngineMaximum: det.aboveEngineMaximum === true } : null,
    evSamples: r.request && r.request.limits ? r.request.limits.evSamples : null,
    gtoClaim: r.gtoClaim, accuracyVerified: r.accuracyVerified }, extra || {});
}

// ------------------------------------------------------------------------------------------------------------------- run
function readJsonl(file) {
  if (!file || !fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').split('\n').filter((l) => l.trim()).map((l, i) => { try { return JSON.parse(l); } catch (e) { return { bad: true, line: i + 1 }; } });
}
const rowKey = (x) => x.profile + '|' + x.rowKind + '|' + x.id;

/** Run the cells (ids) one at a time; append one JSONL line per (cell, row kind). o: {profile, gate, runHu, huMwFallback, limit, analyzer, engine, out, log}. */
/** The analyze options of one attempt of a cell (profile prof, budget step, run options o, row-kind options kdOpts, engine-output tap).
 *  0.37.0 Milestone 6.6 (package P): a function of its own (was inline in runCells, unchanged) so that tools/hu-cfg-export-0370m66.cjs
 *  sends the analyzer EXACTLY the options of a coverage row. */
function analyzeOptionsOf(prof, cell, step, o, kdOpts, tap) {
  const lim = Object.assign({}, LIMITS, { memMiB: prof.memMiB }, o.timeoutMs ? { timeoutMs: o.timeoutMs } : {});
  if (prof.defaultEvSamples) delete lim.evSamples;   // package M2: the analyzer default (DEFAULTS.evSamples by route)
  const hu = Object.assign({}, prof.hu || {}, o.hu || {});
  return Object.assign({ source: 'native', payoff: cell.payoff, limits: lim, budgets: budgetsOf(step), qualityGate: o.gate || 'record', budgetStepDown: prof.stepDown === true, tool: TOOL, onEngineOutputs: tap,
    evTwoStage: o.evTwoStage === true ? (o.evTimeBudgetMs ? { enabled: true, timeBudgetMs: o.evTimeBudgetMs } : true) : false, evPolicy: o.evPolicy || 'average' },   // 0.37.0 Milestone 6.6: the 6.5 EV unless asked
    o.abstractUpstream ? { abstractUpstreamWhenOverMemory: true } : {},   // package H: the labelled benchmark setting (--abstract-upstream), off by default
    o.huTimeExempt ? { huTimeLimit: { analysisDeadline: 'exempt' } } : {},   // package H review finding 1: labelled opt-in (--hu-time-exempt)
    Object.keys(hu).length ? { hu } : {}, kdOpts || {});
}
async function runCells(cells, ids, o) {
  const prof = PROFILES[o.profile || 'm64'], log = o.log || (() => {}), done = new Set(readJsonl(o.out).filter((x) => !x.bad).map(rowKey));
  const huAvail = !!(o.engine && o.engine.huSolver);
  let ran = 0;
  for (const id of ids) {
    const cell = cells.get(id);
    const kinds = [];
    if (!cell) { append(o.out, { profile: prof.id, rowKind: 'route', id, ran: false, reason: 'no such cell in the 6.4 matrix' }); continue; }
    // package B: a cell of an unseen set file carries its record (no script)
    const rec = cell.record ? { record: cell.record, summary: { heroActionIndex: cell.actionIndex, recordKey: cell.recordKey } } : RHT.runScenario(cell.script), k = rec.summary.heroActionIndex, dp = HR.decisionPoint(rec.record, k);
    const rt = routeFor(dp), meta = { street: dp.street, live: rt.live, route: rt.route, recordKey: rec.summary.recordKey, actionIndex: k };
    if (rt.route === ROUTE_OF.headsUp) {
      kinds.push({ rowKind: 'route', run: !!(o.runHu && huAvail), why: !o.runHu ? 'NOT RUN: heads-up postflop (hu-dcfr route); the DCFR verbs (package S2) are run only with --run-hu' : 'NOT RUN: --run-hu given, but the engine does not list capabilities.huSolver (the mwcli --hu-* verbs of package S2)', opts: {} });
      if (o.huMwFallback) kinds.push({ rowKind: 'hu-mw-fallback', run: true, opts: { huFallback: 'mw-mccfr-always' } });   // package M2: 'mw-mccfr' runs DCFR on an engine that has it
    } else if (rt.route === ROUTE_OF.tooMany) kinds.push({ rowKind: 'route', run: false, why: 'NOT RUN: ' + rt.live + ' live seats postflop (the translator refuses unsupported-players)', opts: {} });
    else kinds.push({ rowKind: 'route', run: true, opts: {} });
    for (const kd of kinds) {
      const key = prof.id + '|' + kd.rowKind + '|' + id;
      if (done.has(key)) { log(id + ' ' + kd.rowKind + ': already in ' + o.out + ' (resume)'); continue; }
      if (!kd.run) { append(o.out, Object.assign({ profile: prof.id, rowKind: kd.rowKind, id, ran: false, reason: kd.why }, meta)); continue; }
      if (o.limit !== undefined && ran >= o.limit) { log('limit of ' + o.limit + ' runs reached'); return ran; }
      const attempts = []; let r = null, aopts = null;
      for (const step of prof.ladder) {
        const t0 = Date.now(), trains = [];
        const tap = (kind, v) => { if (kind === 'train' && v) trains.push(v); };
        aopts = analyzeOptionsOf(prof, cell, step, o, kd.opts, tap);
        r = await o.analyzer.analyze(rec.record, k, aopts);
        attempts.push(attemptOf(r, step, Date.now() - t0, trains));
        const c = errCode(r);
        if (!(BUDGET_CODES.includes(c) || r.resultClass === 'insufficiently-trained')) break;
      }
      ran++;
      const row = Object.assign({ profile: prof.id, rowKind: kd.rowKind, abstractUpstream: o.abstractUpstream === true, huTimeDeadline: o.huTimeExempt ? 'exempt' : 'cap', label: kd.rowKind === 'hu-mw-fallback' ? 'heads-up solved by the MCCFR postflop route (huFallback mw-mccfr): a labelled comparison, NOT the hu-dcfr route' : null }, rowOf(cell, meta, r, attempts),
        { set: cell.set || 'cov134', settings: BR.settingsOf(aopts, r), bench: BR.benchOf(r) });   // package B: per-cell settings and benchmark fields
      append(o.out, row);
      log(id + ' ' + kd.rowKind + ' ' + row.resultClass + (row.error ? ' ' + row.error : '') + ' usable ' + row.usable + ' usableWithQuality ' + row.usableWithQuality + ' q ' + row.quality.qualityClass + ' ' + attempts.map((a) => a.budget + ':' + a.wallMs + 'ms').join(' '));
    }
  }
  return ran;
}
function append(file, obj) { fs.appendFileSync(file, JSON.stringify(obj) + '\n'); }

// ------------------------------------------------------------------------------------------------------------------- report
/** The 6.4 PC rows by id (status exact = usable there) and the street of each id from the PC matrix cells. */
function beforeFromPc(pc) {
  const street = new Map((pc.cells || []).map((c) => [c.id, c])), out = new Map();
  for (const r of (pc.native && pc.native.cells) || []) {
    const c = street.get(r.id) || {};
    out.set(r.id, { id: r.id, street: c.street || null, recordKey: c.recordKey || null, ran: r.ran, usable: r.ran && r.status === 'exact' && r.recommendation === true && r.validatorOk === true, status: r.status || null, error: r.errors && r.errors[0] ? r.errors[0] : null,
      deals: r.deals || null, specSha256: r.hashes ? r.hashes.specSha256 : null });
  }
  return { rows: out, settings: pc.native ? pc.native.settings : null, identity: pc.native ? pc.native.identity : null, machine: pc.machine || null };
}
function perStreet(rows, pick, withQuality) {
  const blank = () => Object.assign({ cells: 0, ran: 0, usable: 0 }, withQuality ? { usableWithQuality: 0 } : {}, { notRun: 0, byOutcome: {} });
  const t = {}; for (const s of STREETS) t[s] = blank();
  for (const r of rows) {
    const s = t[r.street] || (t[r.street] = blank()); s.cells++;
    if (!r.ran) { s.notRun++; continue; }
    s.ran++; if (r.usable) s.usable++; if (withQuality && usableWithQualityOf(r)) s.usableWithQuality++;
    if (withQuality && usableAbstractedOf(r)) s.usableAbstracted = (s.usableAbstracted || 0) + 1;   // package H: counted apart, never in usable
    const k = pick(r); s.byOutcome[k] = (s.byOutcome[k] || 0) + 1;
  }
  return t;
}
/** package M2: the heads-up memory refusals by street, the largest continuation (uniform) fallback share and the largest stage-range
 *  fallback share (where and how many cells are above the 0.25 check threshold), the budget step-downs, and the failed quality checks. */
function fallbackAndRefusals(ran) {
  const mem = { cells: 0, byStreet: {}, list: [] }, steps = [], failed = {};
  let fbMax = null, fbAt = null, fbOver = 0, rgMax = null, rgAt = null, rgOver = 0;
  for (const r of ran) {
    if (r.huMemoryRefusal) { mem.cells++; mem.byStreet[r.street] = (mem.byStreet[r.street] || 0) + 1; mem.list.push(Object.assign({ id: r.id }, r.huMemoryRefusal)); }
    const f = r.quality ? r.quality.maxFallbackShare : null;
    if (fin(f)) { if (fbMax === null || f > fbMax) { fbMax = f; fbAt = r.id; } if (f > 0.25) fbOver++; }
    for (const st of r.stages || []) {
      if (fin(st.rangeFallbackMaxShare)) { if (rgMax === null || st.rangeFallbackMaxShare > rgMax) { rgMax = st.rangeFallbackMaxShare; rgAt = r.id + ' stage ' + st.index; } }
      if (Array.isArray(st.budgetStepDown)) for (const x of st.budgetStepDown) steps.push(Object.assign({ id: r.id, stage: st.index, street: st.street }, x));
    }
    if ((r.stages || []).some((st) => fin(st.rangeFallbackMaxShare) && st.rangeFallbackMaxShare > 0.25)) rgOver++;
    for (const c of (r.quality && r.quality.checks) || []) if (c.status === 'FAIL') failed[c.id] = (failed[c.id] || 0) + 1;
  }
  return { huMemoryRefusals: mem, continuationFallback: { maxShare: fbMax === null ? null : r3(fbMax), at: fbAt, cellsAbove025: fbOver, measured: ran.filter((r) => r.quality && fin(r.quality.maxFallbackShare)).length },
    stageRangeFallback: { maxShare: rgMax === null ? null : r3(rgMax), at: rgAt, cellsAbove025: rgOver }, budgetStepDowns: steps, failedQualityChecks: failed };
}
function buildReport(lines, pcBefore, meta) {
  const m = meta || {}, profiles = [...new Set(lines.map((x) => x.profile))];
  const out = { format: REPORT_FORMAT, version: REPORT_VERSION, createdBy: { workbench: R.WORKBENCH_CURRENT, tool: TOOL }, offlineOnly: true, gtoClaim: false, accuracyVerified: false,
    engine: m.engine || null, machine: m.machine || null, limits: LIMITS, profiles: {}, before: null, problems: [] };
  if (pcBefore) {
    const rows = [...pcBefore.rows.values()];
    out.before = { source: m.pcFile || null, settings: pcBefore.settings, identity: pcBefore.identity, machine: pcBefore.machine, perStreet: perStreet(rows, (r) => (r.usable ? 'usable' : r.error || r.status)),
      total: { cells: rows.length, usable: rows.filter((r) => r.usable).length } };
  }
  for (const p of profiles) {
    const L = lines.filter((x) => x.profile === p && !x.bad), route = L.filter((x) => x.rowKind === 'route'), fb = L.filter((x) => x.rowKind === 'hu-mw-fallback');
    const outcome = (r) => (r.usable ? 'usable (' + r.resultClass + (usableWithQualityOf(r) ? ', quality checks pass' : ', a quality check failed') + ')' : r.resultClass + (r.error && r.error !== r.resultClass ? ' ' + r.error : ''));
    const ranRows = route.concat(fb).filter((r) => r.ran), gates = [...new Set(route.filter((r) => r.ran).map((r) => r.gate || 'record'))];
    const trainWall = ranRows.reduce((a, r) => a + (r.stages || []).reduce((b, s) => b + (fin(s.wallSeconds) ? s.wallSeconds : 0), 0), 0);
    const P = { profile: PROFILES[p] ? PROFILES[p].label : p, gate: gates.length === 1 ? gates[0] : gates, perStreet: perStreet(route, outcome, true), perStreetHuMwFallback: fb.length ? perStreet(fb, outcome, true) : null,
      total: { cells: route.length, ran: route.filter((r) => r.ran).length, usable: route.filter((r) => r.usable).length, usableWithQuality: route.filter((r) => r.ran && usableWithQualityOf(r)).length, notRun: route.filter((r) => !r.ran).length },
      // package H: results on an abstracted heads-up tree (approximate-abstracted), SEPARATE from the exact-tree columns above
      abstracted: { setting: route.some((r) => r.abstractUpstream) ? ABS.BENCHMARK_SETTINGS.label : 'off (abstractUpstreamWhenOverMemory false: no tree was abstracted)',
        usable: route.filter((r) => r.ran && usableAbstractedOf(r)).length, ran: route.filter((r) => r.ran && r.abstraction && r.abstraction.applied).length,
        notFitting: route.filter((r) => r.ran && r.abstraction && !r.abstraction.applied).length, levels: {} },
      byRoute: {}, qualityClass: {}, retries: route.filter((r) => r.ran && r.attempts.length > 1).length, notRunReasons: {},
      // C-R11: the whole analyze() call of every attempt (training + node + EV + translation), not engine time
      analysisWallSeconds: Math.round(ranRows.reduce((a, r) => a + r.attempts.reduce((b, x) => b + x.wallMs, 0), 0) / 100) / 10,
      // the engine-reported training wall time of the FINAL attempt's stages (refused stages are not in r.stages: see trainingsRefused)
      finalStagesTrainingWallSeconds: Math.round(trainWall * 10) / 10,
      trainingsRefused: [] };
    for (const r of route.filter((x) => x.ran)) for (const a of r.attempts || []) for (const t of a.trainings || []) if (!t.ok) P.trainingsRefused.push(Object.assign({ id: r.id, budget: a.budget }, t));
    Object.assign(P, fallbackAndRefusals(route.filter((r) => r.ran)));
    for (const r of route) for (const x of (r.ran && r.abstraction && r.abstraction.stages) || []) { const k = x.street + ' ' + x.level; P.abstracted.levels[k] = (P.abstracted.levels[k] || 0) + 1; }
    for (const r of route) {
      const b = P.byRoute[r.route] || (P.byRoute[r.route] = { cells: 0, ran: 0, usable: 0, usableWithQuality: 0 }); b.cells++; if (r.ran) b.ran++; if (r.usable) b.usable++; if (r.ran && usableWithQualityOf(r)) b.usableWithQuality++;
      if (r.ran) { const q = (r.quality && r.quality.qualityClass) || 'none'; P.qualityClass[q] = (P.qualityClass[q] || 0) + 1; } else P.notRunReasons[r.reason] = (P.notRunReasons[r.reason] || 0) + 1;
    }
    if (pcBefore) {
      const trans = {}, transQ = {}, keyDiff = [], specSame = { compared: 0, same: 0 };
      for (const r of route) {
        const b = pcBefore.rows.get(r.id); if (!b) { out.problems.push({ id: r.id, problem: 'not in the PC file' }); continue; }
        if (b.recordKey && r.recordKey && b.recordKey !== r.recordKey) keyDiff.push(r.id);
        const k = (b.usable ? 'usable' : 'not usable') + ' (6.4 PC) -> ' + (!r.ran ? 'NOT RUN' : r.usable ? 'usable' : 'not usable') + ' (6.5 Linux)';
        trans[k] = (trans[k] || 0) + 1;
        const kq = (b.usable ? 'usable' : 'not usable') + ' (6.4 PC) -> ' + (!r.ran ? 'NOT RUN' : usableWithQualityOf(r) ? 'usable' : 'not usable') + ' (6.5 Linux, with the quality checks)';
        transQ[kq] = (transQ[kq] || 0) + 1;
        if (r.route === ROUTE_OF.preflop && r.ran && r.specSha256 && b.specSha256 && r.attempts.length === 1 && b.deals === 20000) { specSame.compared++; if (r.specSha256 === b.specSha256) specSame.same++; }
      }
      P.transition = trans; P.transitionWithQuality = transQ; P.recordKeyDifferences = keyDiff; P.preflopSpecSha256SameAsPc = specSame;
      for (const id of keyDiff) out.problems.push({ id, problem: 'record key differs from the PC file' });
    }
    out.profiles[p] = P;
  }
  return out;
}
function renderMarkdown(rep) {
  const o = [];
  o.push('# 134-cell native sample, 6.4 (PC) vs 6.5+ (Linux) - EightMax Test Workbench ' + ((rep.createdBy && rep.createdBy.workbench) || R.WORKBENCH_CURRENT), '');
  o.push('Generated by `' + TOOL + '`. OFFLINE replay. No GTO percentage; gtoClaim false, accuracyVerified false. After: ' + (rep.engine ? 'EightMax ' + rep.engine.version + ' build `' + rep.engine.build + '`, program SHA-256 `' + rep.engine.programSha256 + '`, huSolver ' + rep.engine.huSolver : 'engine not recorded') + (rep.machine ? '; ' + rep.machine.cpuModel + ', ' + rep.machine.platform : '') + '.');
  if (rep.before) o.push('Before: `' + rep.before.source + '` (' + (rep.before.identity ? rep.before.identity.kind + ' build ' + rep.before.identity.build : '') + (rep.before.machine ? ', ' + rep.before.machine.cpuModel + ', ' + rep.before.machine.platform : '') + '; settings ' + JSON.stringify(rep.before.settings) + '). Linux vs Windows and 5.36 vs 5.35 is a STATED difference.', '');
  const head = '| street | cells | before: usable (6.4 PC) | after: ran | after: usable (package T rule) | after: usable with quality checks | after: NOT RUN | after: usable on an ABSTRACTED tree (approximate-abstracted, separate) | after outcomes |', sep = '|---|---:|---:|---:|---:|---:|---:|---:|---|';
  for (const [p, P] of Object.entries(rep.profiles)) {
    o.push('## Profile ' + p + ': ' + P.profile, '', 'Quality gate of the runs: ' + JSON.stringify(P.gate || 'record') + '. "usable (package T rule)": a recommendation with result class approximate that passed the decision validation (qualityGate record). "usable with quality checks": the same and no one-run quality check (analysis/quality.cjs) failed, which is what the default qualityGate enforce shows (design 0.3 item 2).', '', head, sep);
    for (const s of Object.keys(P.perStreet)) {
      const a = P.perStreet[s], b = rep.before ? rep.before.perStreet[s] : null;
      o.push('| ' + s + ' | ' + a.cells + ' | ' + (b ? b.usable + ' / ' + b.cells : '-') + ' | ' + a.ran + ' | ' + a.usable + ' | ' + (a.usableWithQuality === undefined ? '-' : a.usableWithQuality) + ' | ' + a.notRun + ' | ' + (a.usableAbstracted || 0) + ' | ' + Object.entries(a.byOutcome).map(([k, v]) => k + ' ' + v).join('; ') + ' |');
    }
    o.push('| total | ' + P.total.cells + ' | ' + (rep.before ? rep.before.total.usable + ' / ' + rep.before.total.cells : '-') + ' | ' + P.total.ran + ' | ' + P.total.usable + ' | ' + P.total.usableWithQuality + ' | ' + P.total.notRun + ' | ' + (P.abstracted ? P.abstracted.usable : 0) + ' | retries ' + P.retries + ', analysis wall time ' + P.analysisWallSeconds + ' s (whole analyze() calls; training wall time of the final stages ' + P.finalStagesTrainingWallSeconds + ' s) |', '');
    if (P.abstracted) o.push('Abstracted heads-up trees (package H; NOT in the usable columns): setting ' + P.abstracted.setting + '. ' + P.abstracted.ran + ' cells ran on an abstracted tree, ' + P.abstracted.usable + ' usable as approximate-abstracted; '
      + P.abstracted.notFitting + ' cells where no abstraction level fitted (refused hu-memory-refused). Levels: ' + (Object.keys(P.abstracted.levels).length ? Object.entries(P.abstracted.levels).map(([k, v]) => k + ' ' + v).join('; ') : 'none') + '. Every mapping is in the result (linked.abstraction); the quality checks are computed as for any result.', '');
    o.push('By route: ' + Object.entries(P.byRoute).map(([k, v]) => k + ' ' + v.usable + ' usable (T rule) / ' + v.usableWithQuality + ' with quality checks, of ' + v.ran + ' run / ' + v.cells).join('; ') + '. Quality class (analysis/quality.cjs, one run): ' + JSON.stringify(P.qualityClass) + '.', '');
    if (P.continuationFallback) {
      o.push('Fallback (package M2): the largest continuation (uniform) fallback share of the hero node is ' + P.continuationFallback.maxShare + ' (' + (P.continuationFallback.at || '-') + '; ' + P.continuationFallback.cellsAbove025 + ' of ' + P.continuationFallback.measured + ' measured cells above 0.25); the largest stage-range fallback share is ' + P.stageRangeFallback.maxShare + ' (' + (P.stageRangeFallback.at || '-') + '; ' + P.stageRangeFallback.cellsAbove025 + ' cells above 0.25). Failed quality checks: ' + JSON.stringify(P.failedQualityChecks) + '.', '');
      o.push('Heads-up DCFR memory refusals (hu-memory-refused, the engine refused before allocating): ' + P.huMemoryRefusals.cells + ' cells ' + JSON.stringify(P.huMemoryRefusals.byStreet) + (P.huMemoryRefusals.list.length ? ': ' + P.huMemoryRefusals.list.map((x) => '`' + x.id + '` ' + x.street + ' estimate ' + x.estimateMiB + ' MiB > ' + x.memMiB + ' MiB (' + x.memorySource + ')').join('; ') : '') + '.', '');
      o.push('Budget step-downs at the table limit (warning "budget reduced: table limit"): ' + (P.budgetStepDowns.length ? P.budgetStepDowns.map((x) => '`' + x.id + '` stage ' + x.stage + ' ' + JSON.stringify(x)).join('; ') : 'none') + '.', '');
    }
    if (P.trainingsRefused.length) {
      o.push('Refused trainings (deals reached, rows, table MiB, peak RSS MiB at the memory argument of the profile):', '', '| cell | budget | stage | code | deals requested | deals reached | limit reached | rows | table MiB | peak RSS MiB |', '|---|---|---|---|---:|---:|---|---:|---:|---:|');
      for (const t of P.trainingsRefused) o.push('| `' + t.id + '` | ' + t.budget + ' | ' + t.stage + ' ' + t.street + ' | ' + t.code + ' | ' + t.dealsRequested + ' | ' + t.dealsReached + ' | ' + t.limitReached + ' | ' + t.rows + ' | ' + t.tableMiB + ' | ' + t.peakRssMiB + ' |');
      o.push('');
    }
    for (const [k, v] of Object.entries(P.notRunReasons)) o.push('- ' + v + ' ' + k);
    if (P.transition) { o.push('', '| transition | cells |', '|---|---:|'); for (const [k, v] of Object.entries(P.transition)) o.push('| ' + k + ' | ' + v + ' |'); for (const [k, v] of Object.entries(P.transitionWithQuality || {})) o.push('| ' + k + ' | ' + v + ' |'); o.push('', 'Preflop spec SHA-256 equal to the PC (translate535 byte-identical, first budget): ' + P.preflopSpecSha256SameAsPc.same + ' of ' + P.preflopSpecSha256SameAsPc.compared + '. Record keys different from the PC: ' + P.recordKeyDifferences.length + '.'); }
    if (P.perStreetHuMwFallback) { o.push('', 'Heads-up comparison rows (huFallback mw-mccfr, labelled; NOT the hu-dcfr route):', '', '| street | cells | usable (T rule) | usable with quality checks | outcomes |', '|---|---:|---:|---:|---|'); for (const [s, a] of Object.entries(P.perStreetHuMwFallback)) if (a.cells) o.push('| ' + s + ' | ' + a.cells + ' | ' + a.usable + ' | ' + a.usableWithQuality + ' | ' + Object.entries(a.byOutcome).map(([k, v]) => k + ' ' + v).join('; ') + ' |'); }
    o.push('');
  }
  if (rep.problems.length) { o.push('## PROBLEMS', ''); for (const p of rep.problems) o.push('- `' + p.id + '` ' + p.problem); }
  return o.join('\n') + '\n';
}

// ------------------------------------------------------------------------------------------------------------------- CLI
function parseArgs(argv) {
  const o = { profile: 'm64' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], next = () => { if (i + 1 >= argv.length) throw Object.assign(new Error(a + ' needs a value'), { usage: true }); return argv[++i]; };
    if (a === '--out') o.out = next(); else if (a === '--profile') o.profile = next(); else if (a === '--ids') o.ids = next().split(',').filter(Boolean); else if (a === '--ids-file') o.idsFile = next();
    else if (a === '--pc') o.pc = next(); else if (a === '--gate') { o.gate = next(); if (!['record', 'enforce'].includes(o.gate)) throw Object.assign(new Error('--gate record|enforce'), { usage: true }); } else if (a === '--run-hu') o.runHu = true; else if (a === '--hu-mw-fallback') o.huMwFallback = true; else if (a === '--limit') o.limit = Number(next());
    else if (a === '--ev-two-stage') o.evTwoStage = true; else if (a === '--ev-policy') { o.evPolicy = next(); if (!['auto', 'average', 'averageThenCurrent'].includes(o.evPolicy)) throw Object.assign(new Error('--ev-policy auto|average|averageThenCurrent'), { usage: true }); }
    else if (a === '--shard') { const m = /^(\d+)\/(\d+)$/.exec(next()); if (!m || +m[1] < 1 || +m[1] > +m[2]) throw Object.assign(new Error('--shard i/n with 1 <= i <= n'), { usage: true }); o.shard = { i: +m[1], n: +m[2] }; }
    else if (a === '--hu-mem') { const v = next(); (o.hu = o.hu || {}).memMiB = v === 'auto' || v === 'hardware' ? v : Number(v); if (!(typeof o.hu.memMiB === 'string' || (Number.isInteger(o.hu.memMiB) && o.hu.memMiB >= 64 && o.hu.memMiB <= 16384))) throw Object.assign(new Error('--hu-mem auto|hardware|64..16384'), { usage: true }); }
    else if (a === '--hu-threads') { const v = next(); (o.hu = o.hu || {}).threads = v === 'auto' ? v : Number(v); if (!(o.hu.threads === 'auto' || (Number.isInteger(o.hu.threads) && o.hu.threads >= 1 && o.hu.threads <= 64))) throw Object.assign(new Error('--hu-threads auto|1..64'), { usage: true }); }
    else if (a === '--timeout-s') { o.timeoutMs = Number(next()) * 1000; if (!(Number.isInteger(o.timeoutMs) && o.timeoutMs >= 60000 && o.timeoutMs <= 7200000)) throw Object.assign(new Error('--timeout-s 60..7200'), { usage: true }); }
    else if (a === '--dedicated') o.dedicated = true; else if (a === '--abstract-upstream') o.abstractUpstream = true;   // package H: the labelled benchmark setting
    else if (a === '--hu-time-exempt') o.huTimeExempt = true;   // package H review finding 1: labelled opt-in, default cap
    else if (a === '--set-file') o.setFile = next();   // package B: the decisions of an unseen set file
    else if (a === '--ev-time-budget-s') { o.evTimeBudgetMs = Number(next()) * 1000; if (!(Number.isInteger(o.evTimeBudgetMs) && o.evTimeBudgetMs >= 1000 && o.evTimeBudgetMs <= 3600000)) throw Object.assign(new Error('--ev-time-budget-s 1..3600'), { usage: true }); }
    else if (a === '--data') o.data = next(); else if (a === '--report') o.report = next(); else if (a === '--md') o.md = next(); else if (a === '--report-only') o.reportOnly = true; else if (a === '--quiet') o.quiet = true; else if (a === '--engine-of') o.engineOf = next();
    else throw Object.assign(new Error('unknown argument ' + a), { usage: true });
  }
  if (!o.out) throw Object.assign(new Error('--out RUN.jsonl is required'), { usage: true });
  if (o.evTimeBudgetMs && !o.evTwoStage) throw Object.assign(new Error('--ev-time-budget-s needs --ev-two-stage'), { usage: true });
  if (o.setFile && o.pc) throw Object.assign(new Error('--set-file takes its decisions from the file (no --pc; --ids picks decisions of the set)'), { usage: true });
  if (!PROFILES[o.profile]) throw Object.assign(new Error('--profile is one of ' + Object.keys(PROFILES).join(', ')), { usage: true });
  if (o.hu && Number.isInteger(o.hu.memMiB) && o.hu.memMiB > 3072 && !o.dedicated) throw Object.assign(new Error('--hu-mem above 3072 MiB needs --dedicated (a machine that runs nothing else)'), { usage: true });
  if (o.limit !== undefined && !(Number.isInteger(o.limit) && o.limit >= 0)) throw Object.assign(new Error('--limit needs a whole number'), { usage: true });
  for (const f of [o.out, o.report, o.md, o.data].filter(Boolean)) { const rel = path.relative(ROOT, path.resolve(f)); if (!rel.startsWith('..') && !path.isAbsolute(rel)) throw Object.assign(new Error('outputs and the data folder go outside the application folder: ' + f), { usage: true }); }
  return o;
}
function machine() { const c = os.cpus(); return { cpuModel: c[0] ? c[0].model.trim() : null, cpus: c.length, ramGiB: Math.round(os.totalmem() / 2 ** 30), platform: process.platform + '-' + process.arch, node: process.version }; }
async function main(argv, io) {
  const out = (io && io.out) || ((t) => process.stdout.write(t)), err = (io && io.err) || ((t) => process.stderr.write(t));
  let o; try { o = parseArgs(argv); } catch (e) { err('usage: ' + e.message + '\n'); return 2; }
  const pc = o.pc ? JSON.parse(fs.readFileSync(o.pc, 'utf8')) : null, before = pc ? beforeFromPc(pc) : null;
  let engine = null, problems = [];
  if (!o.reportOnly) {
    const t0 = Date.now(), C = o.setFile ? setCellsOf(o.setFile) : cellsOf(), all = o.ids || (o.idsFile ? JSON.parse(fs.readFileSync(o.idsFile, 'utf8')) : C.subset);
    const ids = o.shard ? all.filter((_, i) => i % o.shard.n === o.shard.i - 1) : all;   // package M2: --shard i/n (every n-th cell from i)
    if (!o.quiet) err((o.setFile ? 'set file ' + o.setFile + ' fingerprint ' : '6.4 matrix fingerprint ') + C.fingerprint + ', ' + ids.length + ' ids (' + ((Date.now() - t0) / 1000).toFixed(1) + ' s)\n');
    if (before && !o.ids && !o.idsFile && !o.shard) { const pcIds = [...before.rows.keys()]; if (JSON.stringify(pcIds) !== JSON.stringify(ids)) problems.push('the native subset differs from the PC file ids'); }
    const EM = require('../analysis/engine-manager.cjs'), LA = require('../analysis/linked-analyzer.cjs');
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'm65-solver-coverage-')), data = o.data || path.join(base, 'data'), work = path.join(base, 'work');
    fs.mkdirSync(data, { recursive: true }); fs.mkdirSync(work, { recursive: true });
    const mgr = EM.createManager({ root: ROOT, dataDir: data, workBase: work, env: process.env });
    try {
      const cur = await mgr.current({});
      if (!cur.ok) { err('no engine: ' + cur.code + ' ' + (cur.message || '') + '\n'); return 3; }
      const e = cur.engine;
      engine = { engineId: e.engineId, version: e.engineVersion || (e.capabilities && e.capabilities.version) || null, build: e.build, programSha256: e.programSha256 || null, huSolver: e.has('huSolver'), label: e.label || null };
      const an = LA.createLinkedAnalyzer({ engineManager: mgr, root: ROOT, workBase: work, tool: TOOL });
      try { await runCells(C.byId, ids, { profile: o.profile, gate: o.gate, evTwoStage: o.evTwoStage, evTimeBudgetMs: o.evTimeBudgetMs, evPolicy: o.evPolicy, runHu: o.runHu, huMwFallback: o.huMwFallback, abstractUpstream: o.abstractUpstream === true, huTimeExempt: o.huTimeExempt === true, limit: o.limit, analyzer: an, engine, out: o.out, hu: o.hu || null, timeoutMs: o.timeoutMs, log: o.quiet ? null : (t) => err(t + '\n') }); }
      finally { an.close(); }
    } finally { fs.rmSync(base, { recursive: true, force: true }); }
  }
  const lines = readJsonl(o.out);
  const engineOf = o.engineOf ? (JSON.parse(fs.readFileSync(o.engineOf, 'utf8')).engine || null) : null;
  const rep = buildReport(lines, before, { engine: engine || engineOf || (lines.find((x) => x.engine) || {}).engine || null, machine: machine(), pcFile: o.pc || null });
  for (const p of problems) rep.problems.push({ id: '-', problem: p });
  if (o.report) fs.writeFileSync(o.report, JSON.stringify(rep, null, 1) + '\n');
  if (o.md) fs.writeFileSync(o.md, renderMarkdown(rep));
  const P = rep.profiles[o.profile];
  out('RESULT: ' + (rep.problems.length ? 'FAIL' : 'PASS') + ' 134-cell sample (' + o.profile + '): ' + (P ? P.total.usable + ' usable (package T rule), ' + P.total.usableWithQuality + ' usable with quality checks, of ' + P.total.ran + ' run, ' + P.total.notRun + ' NOT RUN' + (P.abstracted && P.abstracted.ran ? '; SEPARATELY ' + P.abstracted.usable + ' usable on an abstracted tree (approximate-abstracted)' : '') : 'no rows') + (rep.before ? '; before (PC) ' + rep.before.total.usable + ' usable of ' + rep.before.total.cells : '') + '\n');
  return rep.problems.length ? 1 : 0;
}

module.exports = Object.freeze({ TOOL, PROFILES, ROUTE_OF, BUDGET_CODES, LIMITS, cellsOf, setCellsOf, routeFor, budgetsOf, analyzeOptionsOf, usableOf, usableWithQualityOf, usableAbstractedOf, abstractionOf, trainingOf, rowOf, attemptOf, runCells, readJsonl, beforeFromPc, buildReport, renderMarkdown, parseArgs, main });

if (require.main === module) main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (e) => { process.stderr.write(String(e && e.stack || e) + '\n'); process.exitCode = 2; });
