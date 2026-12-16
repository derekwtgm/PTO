#!/usr/bin/env node
'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.5 (package C, design sections 3 and 7): the 62-DECISION STUDY - the 62 cells of the 6.4 PC
 * native sample that were refused (57 no-strategy-row + 5 strategy-not-trained at 20,000 and 100,000 deals), studied over budgets and
 * roots. OFFLINE replay only.
 *
 * Entries = cell x study x budget:
 *   studies   preflop-rooted   the 6.4 analysis (analysis/analyzer.cjs createAnalyzer65; src/solver-translate-535.js: one preflop-rooted
 *                              tree for the whole hand, whatever the decision street), budget = training deals
 *             postflop-rooted  the 6.5 linked analysis (analysis/linked-analyzer.cjs) for a postflop cell with 3..6 live seats at the
 *                              decision street: every stage (preflop MCCFR, the street stages, the final) at the budget
 *             hu-dcfr          a heads-up postflop cell: the DCFR route; NOT RUN unless --run-hu and the engine lists capabilities.huSolver
 *                              (the mwcli --hu-* verbs of package S2). Never assumed. Its BUDGET is the MCCFR deals of stage 0 (preflop)
 *                              and of any MCCFR street stage before the heads-up street; the DCFR stages are not budgeted in deals: they
 *                              use the analyzer's hu options (maxIter 1000, target 0.5 % of the pot, checkEvery 10), the same for every
 *                              budget (HU_DCFR_BUDGET, recorded in each hu-dcfr row as budgetMeaning)
 *             hu-mccfr         a heads-up postflop cell, the COMPARISON row: the linked analysis with huFallback 'mw-mccfr-always' (MCCFR postflop
 *                              root, labelled mw-route-for-heads-up); never counted as the hu-dcfr row
 *   budgets   100,000 250,000 500,000 1,000,000 2,000,000 (4,000,000 with --budgets ...,4000000 where it fits: the memory argument is at
 *             most 2048 MiB on this shared machine; a run that reaches the engine's table limit is recorded with the deals it reached)
 * Every entry records: usable (package T rule) and usableWithQuality (no one-run quality check failed: what the default qualityGate
 * 'enforce' shows; C-R2), the effective memory argument and threads (C-R8), wall time, peak RSS, the hero node (visited, unvisited child slots; the engine prints no visit COUNT), the
 * hero row (row / key found, uniform), rows, action frequencies, EVs and the EV ci95 half width, the continuation fallback share (--ev
 * coverage) and the range fallback share (linked stages), the analysis/quality.cjs one-run checks and class, deals reached, the table
 * limit, and the SPECIFIC reason when it is not usable. The report adds budget stability (analysis/quality.cjs checkBudgetStability on
 * the budget pairs B / 2B of one study) and the first usable budget.
 * The 731,132-deal limit check (--limit-check): the same spec and budget (1,000,000 deals, 2048 MiB, 1 thread) trained by the 5.35 and
 * the 5.36 Linux mwcli through analysis/mwcli-bridge.cjs train (the state is removed by the bridge); reached deals, rows, table MiB, peak RSS.
 *
 *   node tools/decisions62-0370m65.cjs --out RUN.jsonl [--cells F] [--ids a,b] [--budgets 100000,250000] [--studies a,b] [--shard i/n]
 *        [--threads 1] [--mem 2048] [--ev-samples 2000] [--run-hu] [--data DIR] [--limit N] [--dedicated] [--timeout-s 3600]
 *        [--ev-two-stage] [--ev-policy auto|average|averageThenCurrent]   (0.37.0 Milestone 6.6: default is the 6.5 one-run EV, policy average)
 *        [--hu-mem auto|hardware|N] [--hu-threads auto|N] [--hu-max-iter N] [--hu-target X] [--hu-check-every N] [--abstract-upstream] [--hu-time-exempt]
 *   0.37.0 Milestone 6.6 (package H): --abstract-upstream = abstractUpstreamWhenOverMemory (the labelled benchmark setting; default OFF);
 *   rows carry usableAbstracted / abstraction / huTimeLimits; the report counts abstracted results in tallyAbstracted, never in tally.
 *   --hu-time-exempt (labelled opt-in, review of package H finding 1): huTimeLimit.analysisDeadline exempt (a DCFR solve is bounded by its
 *   resource-aware limit, up to 4 h, not by --timeout-s); default cap (the 6.5 rule). Rows record huTimeDeadline.
 *   0.37.0 Milestone 6.6 (package B, design 6): every entry carries settings (the options given to the analyzer and the request it
 *   recorded) and bench (tools/bench-row-0370m66.cjs). --ev-two-stage / --ev-policy now also reach the preflop-rooted study (the 6.4
 *   analyzer takes them since package Q; without the flags its request is the 6.5 request, byte for byte); --ev-time-budget-s N sets
 *   evTwoStage.timeBudgetMs (default 600 s; only with --ev-two-stage).
 *   package M2: --dedicated (a machine that runs nothing else: the CI runners) allows --mem up to 16384 MiB (this shared machine: 2048);
 *   --hu-* are the DCFR options of the hu-dcfr stages (default: analysis/linked-analyzer.cjs DEFAULTS.hu; hu.memMiB auto = the --mem
 *   argument); the linked studies run with budgetStepDown false (the requested budget is what is measured; a table limit is recorded).
 *   node tools/decisions62-0370m65.cjs --report-only --out RUN.jsonl [--report OUT.json] [--md OUT.md] [--plan-budgets 100000,...] [--limit-check-file LC.json]
 *   node tools/decisions62-0370m65.cjs --limit-check OUT.json --mwcli535 PATH --mwcli536 PATH [--spot fi|CELL-ID[,CELL-ID...]] [--deals 1000000] [--mem 2048]
 *        (several spots: one check per spot, run one after another, OUT.json = {checks: [...]}; --limit-check-file F1,F2 merges files)
 *   RUN.jsonl gets one line per entry; an entry already in it (same key) is skipped (resume). --shard i/n takes every n-th entry from i
 *   (1-based) of the full entry list, so n machines (or n runs one after another) cover it without overlap.
 * Engines: the run uses the engine manager (EIGHTMAX_M65_MWCLI + EIGHTMAX_M65_MWCLI_SHA256 on Linux). Exit: 0 ok; 1 problems; 2 usage; 3 no engine.
 * Exports: TOOL, BUDGETS, STUDIES, SMOKE, loadCells, entriesOf, shardOf, entryKey, studiesFor, summariseEntry, reasonOf, convergence,
 *          costEstimate, buildReport, renderMarkdown, limitCheck, parseArgs, main.
 * This tool starts no process itself: the engine manager and the bridge start mwcli, one run at a time. */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto');
const ROOT = path.join(__dirname, '..');
const R = require('../src/solver-analysis-result.js'), ABS = require('../analysis/abstraction-0370m66.cjs');   // 0.37.0 Milestone 6.6 (package H)
const BR = require('./bench-row-0370m66.cjs');   // 0.37.0 Milestone 6.6 (package B): per-entry settings and benchmark fields

const TOOL = 'tools/decisions62-0370m65.cjs';
const REPORT_FORMAT = 'eightmax-workbench-decisions62-m65', REPORT_VERSION = 1;
const DEFAULT_CELLS = 'tests/fixtures/m65/coverage/cells62.json';
const BUDGETS = Object.freeze([100000, 250000, 500000, 1000000, 2000000]);
const BUDGET_4M = 4000000;
const STUDIES = Object.freeze(['preflop-rooted', 'postflop-rooted', 'hu-dcfr', 'hu-mccfr']);
// the smoke subset: 6 cells (preflop, flop / turn / river, heads-up and 3-live, tournament and cash with rake) x 100k / 250k, 1 thread
const SMOKE = Object.freeze({ ids: Object.freeze(['C:t8:25bb:facing-3bet', 'B:t8:25bb:flop:3bet:facing-bet', 'B:t8:25bb:flop:multiway:first', 'B:t8:25bb:turn:multiway:facing-bet', 'B:t8:25bb:river:single-raised:first', 'C:c6:100bb:rake:river-multiway-facing-bet']), budgets: Object.freeze([100000, 250000]) });
const FIRST_INTEGRATION = Object.freeze({ file: 'examples/solver-analysis/hands/first-integration-bb-vs-co-open-2.5.jsonl', action: 7 });
const RUN = Object.freeze({ threads: 1, memMiB: 2048, evSamples: 2000, evSeed: 7, timeoutMs: 3600000 });   // the DEFAULTS of the command line (--threads / --mem / --ev-samples)
const huBudgetText = (h) => 'budget = MCCFR deals of stage 0 (preflop) and of any MCCFR street stage before the heads-up street; the DCFR stages use the analyzer hu options (maxIter ' + h.maxIter + ', target ' + h.targetPct + ' % of the pot, checkEvery ' + h.checkEvery + ') at every budget';
const HU_DCFR_BUDGET = huBudgetText(require('../analysis/linked-analyzer.cjs').DEFAULTS.hu);
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const r4 = (x) => (fin(x) ? Math.round(x * 10000) / 10000 : null);
const sha256 = (t) => crypto.createHash('sha256').update(t).digest('hex');
const usage = (m) => Object.assign(new Error(m), { usage: true });

// ------------------------------------------------------------------------------------------------------------------- entries
function loadCells(file) {
  const f = file || DEFAULT_CELLS, abs = path.isAbsolute(f) ? f : path.join(ROOT, f), d = JSON.parse(fs.readFileSync(abs, 'utf8'));
  const cells = Array.isArray(d) ? d : d.cells;
  if (!Array.isArray(cells) || !cells.every((c) => isObj(c) && typeof c.id === 'string' && typeof c.street === 'string' && Number.isInteger(c.live))) throw new Error(f + ': not a cell list {cells: [{id, street, live, ...}]}');
  return { source: d.source || f, cells };
}
/** The studies of a cell: preflop-rooted always; postflop cells add postflop-rooted (3..6 live) or hu-dcfr + hu-mccfr (2 live). */
function studiesFor(cell) {
  if (cell.street === 'preflop') return ['preflop-rooted'];
  if (cell.live === 2) return ['preflop-rooted', 'hu-dcfr', 'hu-mccfr'];
  if (cell.live >= 3 && cell.live <= 6) return ['preflop-rooted', 'postflop-rooted'];
  return ['preflop-rooted'];
}
const entryKey = (e) => e.id + '|' + e.study + '|' + e.budget;
function entriesOf(cells, budgets, studies) {
  const out = [];
  for (const c of cells) for (const st of studiesFor(c)) { if (studies && !studies.includes(st)) continue; for (const b of budgets) out.push({ id: c.id, study: st, budget: b, street: c.street, live: c.live }); }
  return out;
}
function shardOf(entries, shard) { if (!shard) return entries; return entries.filter((_, i) => i % shard.n === shard.i - 1); }

// ------------------------------------------------------------------------------------------------------------------- one entry
const LIMITS_NOTE = 'the engine prints no visit count: visits are the --node visited / childVisited flags';
function freqOf(actions) { return (actions || []).map((a) => ({ id: a.id, kind: a.kind, toChips: a.toChips === undefined ? null : a.toChips, frequency: r4(a.frequency), evBB: r4(a.evBB), evStatus: a.evStatus || null })); }
function ciOf(evOut) {
  if (!isObj(evOut)) return null;
  const rows = evOut.range ? [evOut.range] : evOut.hands || [];
  const w = []; for (const r of rows) for (const c of r.ci95 || []) if (Array.isArray(c) && fin(c[0]) && fin(c[1])) w.push((c[1] - c[0]) / 2);
  return w.length ? r4(Math.max(...w)) : null;
}
/** The specific reason an entry is not usable (null when usable). */
function reasonOf(e) {
  if (!e.ran) return e.reason || 'NOT RUN';
  if (e.usable) return null;
  const h = e.hero || {}, parts = [];
  if (e.huMemoryRefusal) { const m = e.huMemoryRefusal; parts.push('the DCFR ' + (m.street || '') + ' stage needs an estimated ' + m.estimateMiB + ' MiB, above ' + (m.estimateMiB > m.memMiB ? 'the memory argument ' + m.memMiB + ' MiB' : 'the solver allocation guard ' + m.engineGuardMiB + ' MiB') + (m.aboveEngineMaximum ? ' (above the 8192 MiB guard maximum: not solvable by this engine)' : '') + ' (the engine refused before allocating)'); }
  if (e.limitReached) parts.push('the engine reached its table limit at ' + (e.dealsReached === null ? '?' : e.dealsReached) + ' deals (memory argument ' + e.memMiB + ' MiB)');
  if (h.visited === false) parts.push('the hero node was never visited in ' + e.budget + ' deals');
  else if (h.unvisitedChildSlots && h.unvisitedChildSlots.length) parts.push('decision children never visited: slots ' + h.unvisitedChildSlots.join(', '));
  if (h.rowFound === false) parts.push(h.keyFound === false ? 'the hero hand has no stored row (its key was never created)' : 'the hero hand has a key but no stored row');
  else if (h.rowFound === true && (h.averagePresent === false || (h.averagePresent === undefined && h.uniform === null && e.error === 'no-strategy-row'))) parts.push('the hero hand has a stored row but no average strategy (--node: row true, no average)');
  else if (h.uniform === true) parts.push('the stored average is exactly uniform (the starting strategy)');
  if (fin(e.rangeFallbackMaxShare) && e.rangeFallbackMaxShare > 0.25) parts.push('a stage range has a uniform-fallback share of ' + e.rangeFallbackMaxShare + ' (> 0.25) at stage ' + e.rangeFallbackStage);
  if (!parts.length) parts.push(e.error ? e.error + (e.errorMessage ? ': ' + e.errorMessage : '') : 'result class ' + e.resultClass);
  return parts.join('; ');
}
/** Compact, comparable record of one finished analysis. kind 'v1' (6.4 analyzer) or 'v2' (linked); cap = the captured engine outputs. */
function summariseEntry(entry, r, cap, kind, wallMs, oneRun, limits) {
  const LA = require('../analysis/linked-analyzer.cjs');
  const lim = isObj(limits) ? limits : RUN;   // C-R8: the limits the analysis was given (--mem / --threads / --ev-samples), not the defaults
  const e = Object.assign({}, entry, { ran: true, wallMs: Math.round(wallMs), memMiB: fin(lim.memMiB) ? lim.memMiB : RUN.memMiB, threads: fin(lim.threads) ? lim.threads : RUN.threads, evSamples: fin(lim.evSamples) ? lim.evSamples : r && r.request && r.request.limits && fin(r.request.limits.evSamples) ? r.request.limits.evSamples : RUN.evSamples });
  if (lim.evSamples === 'default') e.evSamplesSource = 'the 6.5 route default (analysis/linked-analyzer.cjs DEFAULTS.evSamples)';
  const q = (r.coverage && r.coverage.quality) || {};
  e.errors = (r.errors || []).map((x) => x.code); e.error = e.errors[0] || null; e.errorMessage = r.errors && r.errors[0] ? String(r.errors[0].message || '').slice(0, 300) : null;
  if (kind === 'v1') { e.status = r.coverage ? r.coverage.status : null; e.resultClass = r.source && r.source.kind === 'native-calculation' && !e.errors.length ? 'approximate' : e.error ? 'error' : null; }
  else e.resultClass = r.resultClass;
  e.usable = !!(r.actions && r.actions.length && !e.errors.length && (kind === 'v1' ? r.source.kind === 'native-calculation' : ['approximate', 'exact', 'precomputed'].includes(r.resultClass)));
  // package H: a recommendation on an abstracted heads-up tree (approximate-abstracted) is never usable above; it is counted apart
  e.usableAbstracted = !!(kind === 'v2' && r.actions && r.actions.length && !e.errors.length && r.resultClass === ABS.RESULT_CLASS);
  const A = kind === 'v2' && r.linked ? r.linked.abstraction : null;
  e.abstraction = A ? { applied: A.applied === true, stages: (A.stages || []).map((x) => ({ index: x.index, street: x.street, scope: x.scope, level: x.level, label: x.label })), notFitting: (A.notFitting || []).length } : null;
  const hs = kind === 'v2' && r.linked && Array.isArray(r.linked.stages) ? r.linked.stages.filter((x) => x.route === 'hu-dcfr' && x.timeLimit) : [];
  e.huTimeLimits = hs.length ? hs.map((x) => ({ stage: x.index, seconds: x.timeLimit.seconds, mode: x.timeLimit.mode, clamped: x.timeLimit.clamped })) : null;
  e.actions = freqOf(r.actions && r.actions.length ? r.actions : r.source && r.source.detail && r.source.detail.withheld ? r.source.detail.withheld.actions : []);
  e.actionsWithheld = !(r.actions && r.actions.length) && e.actions.length > 0;
  const trains = cap.trains || [];
  const last = trains[trains.length - 1] || null;
  e.limitReached = trains.some((t) => t && (t.code === 'solver-training-incomplete' || (t.info && t.info.limitReached === true)));
  e.dealsReached = last ? (fin(last.totalDeals) ? last.totalDeals : last.info && fin(last.info.trainingDeals) ? last.info.trainingDeals : null) : null;
  e.stagesTrained = trains.map((t) => ({ stage: t.stage === undefined ? 0 : t.stage, street: t.street || 'preflop', ok: t.ok, code: t.ok ? null : t.code, deals: fin(t.totalDeals) ? t.totalDeals : t.info && fin(t.info.trainingDeals) ? t.info.trainingDeals : null,
    rows: t.info && fin(t.info.rows) ? t.info.rows : null, tableMiB: t.info && fin(t.info.tableMiB) ? t.info.tableMiB : null, wallSeconds: fin(t.wallSeconds) ? t.wallSeconds : t.info && fin(t.info.wallSeconds) ? t.info.wallSeconds : null,
    peakRssMiB: fin(t.peakRssMiB) ? t.peakRssMiB : t.info && fin(t.info.processPeakRssMiB) ? t.info.processPeakRssMiB : null }));
  const rss = e.stagesTrained.map((s) => s.peakRssMiB).filter(fin);
  e.peakRssMiB = rss.length ? Math.max(...rss) : r.resources && fin(r.resources.peakRssMiB) ? r.resources.peakRssMiB : null;
  e.rows = last && last.info && fin(last.info.rows) ? last.info.rows : r.resources && fin(r.resources.rows) ? r.resources.rows : null;
  const node = cap.node || null, it = node && node.hands && Array.isArray(node.hands.items) ? node.hands.items.find((x) => cap.heroRangeIndex === undefined || x.i === cap.heroRangeIndex) || node.hands.items[0] : null;
  e.hero = { visited: node && node.node ? node.node.visited === true : q.visited === undefined ? null : q.visited, unvisitedChildSlots: node ? (node.actions || []).filter((a) => a.childVisited === false).map((a) => a.slot) : null,
    rowFound: it ? it.row === true : q.rowFound === undefined ? null : q.rowFound, keyFound: it && it.key ? it.key.found === true : q.keyFound === undefined ? null : q.keyFound,
    averagePresent: it ? Array.isArray(it.average) && it.average.length > 0 : null,
    uniform: it && Array.isArray(it.average) && it.average.length >= 2 ? it.average.every((p) => Math.abs(p - 1 / it.average.length) <= 1e-12) : null, studyRows: node && node.study && fin(node.study.rows) ? node.study.rows : null, note: LIMITS_NOTE };
  e.evStatus = cap.ev ? cap.ev.status || null : q.evStatus || null;
  // C-R1: the half width is in the EV's own unit (bb for chip; ICM: payout units) - never labelled bb for a non-chip utility
  const evUtil = cap.ev && isObj(cap.ev.utility) ? cap.ev.utility : null;
  e.evUnit = evUtil ? evUtil.unit || evUtil.model || null : cap.ev ? 'BB' : null;
  const chipEv = !evUtil || (evUtil.model === 'chip' && (!evUtil.unit || String(evUtil.unit).toLowerCase() === 'bb'));
  e.evCi95HalfMaxBB = chipEv ? ciOf(cap.ev) : null; e.evCi95HalfMax = ciOf(cap.ev);
  e.continuationFallbackShare = q.maxFallbackShare === undefined ? null : r4(q.maxFallbackShare);
  const stages = (r.linked && r.linked.stages) || [];
  const shares = stages.map((s) => (fin(s.rangeFallbackMaxShare) ? s.rangeFallbackMaxShare : null));
  const mx = shares.filter(fin);
  e.rangeFallbackMaxShare = mx.length ? r4(Math.max(...mx)) : null; e.rangeFallbackStage = mx.length ? shares.indexOf(Math.max(...mx)) : null;
  const qc = oneRun || (Array.isArray(q.checks) ? { checks: q.checks, classification: { resultClass: q.qualityClass, rule: q.qualityClassification ? q.qualityClassification.rule : null } } : null);
  e.quality = qc ? { qualityClass: qc.classification.resultClass || null, rule: qc.classification.rule || null, checks: qc.checks.map((c) => ({ id: c.id, status: c.status, measured: fin(c.measured) ? r4(c.measured) : typeof c.measured === 'boolean' ? c.measured : null, threshold: fin(c.threshold) ? r4(c.threshold) : null })) } : null;
  e.specSha256 = r.reproducibility ? r.reproducibility.specSha256 || null : null; e.stateSha256 = r.reproducibility ? r.reproducibility.stateSha256 || null : null;
  e.warnings = [...new Set(((r.coverage && r.coverage.warnings) || []).map((w) => w.code))];
  e.gtoClaim = r.gtoClaim === true; e.accuracyVerified = r.accuracyVerified === true;
  // C-R2: usable with the quality checks = usable and no one-run check failed (the default qualityGate 'enforce' would withhold it otherwise)
  e.usableWithQuality = !!(e.usable && e.quality && !e.quality.checks.some((c) => c.status === 'FAIL'));
  if (entry.study === 'hu-dcfr') e.budgetMeaning = lim.hu ? huBudgetText(Object.assign({}, LA.DEFAULTS.hu, lim.hu)) : HU_DCFR_BUDGET;
  // package M2: the DCFR stages (memory argument and its source, the engine estimate, iterations, exploitability, time) and a memory refusal
  e.huStages = stages.filter((s) => s.route === 'hu-dcfr').map((s) => ({ index: s.index, street: s.street, iterations: fin(s.iterations) ? s.iterations : null, exploitabilityPct: fin(s.exploitabilityPct) ? r4(s.exploitabilityPct) : null,
    targetReached: s.targetReached === undefined ? null : s.targetReached, memMiB: s.memory ? s.memory.memMiB : null, memorySource: s.memory ? s.memory.source : null, estimateMiB: s.memory ? s.memory.estimateMiB : null,
    threads: s.threads === undefined ? null : s.threads, seconds: s.measurements && fin(s.measurements.seconds) ? s.measurements.seconds : null, peakRssMiB: s.measurements && fin(s.measurements.peakRssMiB) ? s.measurements.peakRssMiB : null }));
  const hd = r.source && r.source.detail ? r.source.detail : {};
  e.huMemoryRefusal = e.error === 'hu-memory-refused' ? { stage: hd.stage === undefined ? null : hd.stage, street: hd.street || null, estimateMiB: fin(hd.estimateMiB) ? hd.estimateMiB : null, memMiB: fin(hd.memMiB) ? hd.memMiB : null, memorySource: hd.memorySource || null, engineGuardMiB: fin(hd.engineGuardMiB) ? hd.engineGuardMiB : null, aboveEngineMaximum: hd.aboveEngineMaximum === true } : null;
  e.budgetStepDown = stages.filter((s) => Array.isArray(s.budgetStepDown)).flatMap((s) => s.budgetStepDown.map((x) => Object.assign({ stage: s.index, street: s.street }, x)));
  e.reasonUnresolved = reasonOf(e);
  void LA;
  return e;
}

// ------------------------------------------------------------------------------------------------------------------- report
function readJsonl(file) {
  if (!file || !fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').split('\n').filter((l) => l.trim()).map((l) => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean);
}
/** Budget stability (analysis/quality.cjs) of one cell x study over its budgets: every pair (B, 2B), frequencies matched by action id. */
function convergence(rows) {
  const Q = require('../analysis/quality.cjs');
  const by = new Map(rows.filter((r) => r.ran && r.actions && r.actions.length).map((r) => [r.budget, r]));
  const pairs = [];
  for (const [b, r] of by) {
    const r2 = by.get(2 * b); if (!r2) continue;
    const ids = r.actions.map((a) => a.id);
    if (JSON.stringify(ids) !== JSON.stringify(r2.actions.map((a) => a.id))) { pairs.push({ budget: b, budget2: 2 * b, status: 'NOT RUN', detail: 'the action lists differ' }); continue; }
    const c = Q.checkBudgetStability(r.actions.map((a) => a.frequency), r2.actions.map((a) => a.frequency), { budget: b, budget2: 2 * b });
    pairs.push({ budget: b, budget2: 2 * b, status: c.status, measured: r4(c.measured), threshold: c.threshold, bothUsable: !!(r.usable && r2.usable) });
  }
  const usable = rows.filter((r) => r.usable).map((r) => r.budget).sort((a, b) => a - b);
  return { pairs, firstUsableBudget: usable.length ? usable[0] : null };
}
/** Total-cost estimate from measured smoke rows: wall time per deal per (cell, study) from its largest measured budget, scaled
 *  linearly to every planned budget (an EXTRAPOLATION, labelled; the table growth is not linear and memory limits are not predicted). */
function costEstimate(lines, cells, planBudgets) {
  const per = new Map();
  for (const r of lines.filter((x) => x.ran && fin(x.wallMs))) { const k = r.id + '|' + r.study, p = per.get(k); if (!p || r.budget > p.budget) per.set(k, { budget: r.budget, wallMs: r.wallMs }); }
  const ratesByStudyStreet = {};
  for (const [k, p] of per) { const [id, st] = k.split('|'); const c = cells.find((x) => x.id === id); const kk = st + ' ' + (c ? c.street : '?'); (ratesByStudyStreet[kk] = ratesByStudyStreet[kk] || []).push(p.wallMs / p.budget); }
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  let totalMs = 0, entries = 0, unknown = 0, otherStreet = 0;
  for (const c of cells) for (const st of studiesFor(c)) {
    if (st === 'hu-dcfr') continue;
    const k = c.id + '|' + st, kk = st + ' ' + c.street, other = Object.entries(ratesByStudyStreet).filter(([x]) => x.startsWith(st + ' ')).flatMap(([, a]) => a);
    const rate = per.has(k) ? per.get(k).wallMs / per.get(k).budget : ratesByStudyStreet[kk] ? mean(ratesByStudyStreet[kk]) : other.length ? mean(other) : null;
    const borrowed = !per.has(k) && !ratesByStudyStreet[kk] && rate !== null;
    for (const b of planBudgets) { entries++; if (rate === null) unknown++; else { totalMs += rate * b; if (borrowed) otherStreet++; } }
  }
  return { method: 'linear extrapolation of the measured wall time per deal (largest measured budget of the same cell and study, else the mean of the same study and street, else the mean of the same study on the other streets); hu-dcfr entries NOT RUN are excluded', planBudgets: planBudgets.slice(), entries, entriesWithoutRate: unknown, entriesWithOtherStreetRate: otherStreet, estimatedWallHours: Math.round(totalMs / 3600000 * 10) / 10, ratesByStudyStreetMsPerDeal: Object.fromEntries(Object.entries(ratesByStudyStreet).map(([k, a]) => [k, Number(mean(a).toExponential(3))])) };
}
/** usable with quality checks of a row (rows written before the fix pass have no usableWithQuality: derived from their checks). */
function usableQ(r) { if (typeof r.usableWithQuality === 'boolean') return r.usableWithQuality; return !!(r.usable && r.quality && Array.isArray(r.quality.checks) && !r.quality.checks.some((c) => c.status === 'FAIL')); }
/** The run settings of a report (C-R8): the given ones (a run), else the distinct values recorded in the entries, else the defaults. */
function runOf(lines, given) {
  if (isObj(given)) return Object.assign({ source: 'this run (command line)' }, given);
  const ran = lines.filter((x) => x.ran), one = (k) => { const v = [...new Set(ran.map((x) => x[k]).filter(fin))]; return v.length === 1 ? v[0] : v.length ? v : null; };
  if (!ran.length || one('memMiB') === null) return Object.assign({ source: 'defaults (no entry records its limits)' }, RUN);
  return { source: 'the entries', threads: one('threads'), memMiB: one('memMiB'), evSamples: one('evSamples') === null ? RUN.evSamples : one('evSamples'), evSeed: RUN.evSeed, timeoutMs: RUN.timeoutMs };
}
function buildReport(lines, cellsDoc, meta) {
  const m = meta || {}, cells = cellsDoc.cells, groups = new Map();
  for (const r of lines) { const k = r.id + '|' + r.study; (groups.get(k) || groups.set(k, []).get(k)).push(r); }
  const perCell = [];
  for (const c of cells) for (const st of studiesFor(c)) {
    const rows = (groups.get(c.id + '|' + st) || []).sort((a, b) => a.budget - b.budget);
    if (!rows.length) continue;
    perCell.push({ id: c.id, street: c.street, live: c.live, study: st, pcCodes: c.pcCodes || null, budgets: rows.map((r) => ({ budget: r.budget, ran: r.ran, usable: !!r.usable, usableWithQuality: usableQ(r), resultClass: r.resultClass || null, qualityClass: r.quality ? r.quality.qualityClass : null,
      wallMs: r.wallMs === undefined ? null : r.wallMs, peakRssMiB: r.peakRssMiB === undefined ? null : r.peakRssMiB, dealsReached: r.dealsReached === undefined ? null : r.dealsReached, limitReached: !!r.limitReached, reason: r.ran ? reasonOf(r) : r.reason })), convergence: convergence(rows) });
  }
  const tally = {};
  for (const r of lines) { const k = r.study + ' @ ' + r.budget; const t = tally[k] || (tally[k] = { entries: 0, ran: 0, usable: 0, usableWithQuality: 0, notRun: 0, limitReached: 0 }); t.entries++; if (r.ran) t.ran++; else t.notRun++; if (r.usable) t.usable++; if (usableQ(r)) t.usableWithQuality++; if (r.limitReached) t.limitReached++; }
  // package H: results on an abstracted heads-up tree, SEPARATE from the tally above (which counts exact trees only)
  const tallyAbstracted = {};
  for (const r of lines.filter((x) => x.ran && (x.abstraction || x.usableAbstracted))) { const k = r.study + ' @ ' + r.budget; const t = tallyAbstracted[k] || (tallyAbstracted[k] = { ranAbstracted: 0, usableAbstracted: 0, notFitting: 0 }); if (r.abstraction && r.abstraction.applied) t.ranAbstracted++; if (r.usableAbstracted) t.usableAbstracted++; if (r.abstraction && !r.abstraction.applied) t.notFitting++; }
  const reasons = {};
  for (const r of lines.filter((x) => !x.usable)) { const k = r.study + ': ' + String(r.ran ? reasonOf(r) : r.reason).replace(/\b[0-9][0-9.,]*/g, 'N'); reasons[k] = (reasons[k] || 0) + 1; }
  return { format: REPORT_FORMAT, version: REPORT_VERSION, createdBy: { workbench: R.WORKBENCH_CURRENT, tool: TOOL }, offlineOnly: true, gtoClaim: false, accuracyVerified: false,
    cellsSource: cellsDoc.source, cells: cells.length, engine: m.engine || null, machine: m.machine || null, run: runOf(lines, m.run), entries: lines.length, tally, tallyAbstracted,
    abstractionSetting: lines.some((x) => x.abstractUpstream) ? ABS.BENCHMARK_SETTINGS.label : 'off (abstractUpstreamWhenOverMemory false: no tree was abstracted)', reasons, perCell, huDcfrBudget: HU_DCFR_BUDGET,
    cost: costEstimate(lines, m.costCells || cells, m.planBudgets || BUDGETS), costCells: (m.costCells || cells).length, limitCheck: m.limitCheck || null };
}
function renderMarkdown(rep) {
  const o = ['# 62-decision study - EightMax Test Workbench ' + ((rep.createdBy && rep.createdBy.workbench) || R.WORKBENCH_CURRENT), ''];
  o.push('Generated by `' + TOOL + '`. OFFLINE replay. gtoClaim false, accuracyVerified false; no GTO percentage. Cells: ' + rep.cells + ' (`' + rep.cellsSource + '`). Engine: ' + (rep.engine ? 'EightMax ' + rep.engine.version + ' build `' + rep.engine.build + '` (huSolver ' + rep.engine.huSolver + ')' : 'not recorded') + '. Run settings: ' + JSON.stringify(rep.run) + '.', '');
  o.push('## Entries by study and budget', '', '"usable (T rule)": a recommendation with class approximate (qualityGate record). "with quality checks": and no one-run quality check failed (what the default qualityGate enforce shows). hu-dcfr: ' + rep.huDcfrBudget + '.', '', '| study @ budget | entries | ran | usable (T rule) | usable with quality checks | NOT RUN | table limit reached |', '|---|---:|---:|---:|---:|---:|---:|');
  for (const [k, t] of Object.entries(rep.tally)) o.push('| ' + k + ' | ' + t.entries + ' | ' + t.ran + ' | ' + t.usable + ' | ' + (t.usableWithQuality === undefined ? '-' : t.usableWithQuality) + ' | ' + t.notRun + ' | ' + t.limitReached + ' |');
  o.push('', '## Abstracted heads-up trees (package H; counted SEPARATELY, never in the columns above)', '', 'Setting: ' + (rep.abstractionSetting || 'off') + '. A result on an abstracted tree has the class approximate-abstracted and lists every mapping (linked.abstraction); its quality checks are computed as usual.', '');
  const ta = Object.entries(rep.tallyAbstracted || {});
  if (ta.length) { o.push('| study @ budget | ran on an abstracted tree | usable (approximate-abstracted) | no level fitted |', '|---|---:|---:|---:|'); for (const [k, t] of ta) o.push('| ' + k + ' | ' + t.ranAbstracted + ' | ' + t.usableAbstracted + ' | ' + t.notFitting + ' |'); }
  else o.push('None.');
  o.push('', '## Not usable: reasons', '');
  for (const [k, v] of Object.entries(rep.reasons).sort((a, b) => b[1] - a[1])) o.push('- ' + v + ' ' + k);
  o.push('', '## Per cell', '', '| cell | street | live | study | budget: outcome (quality class, analysis wall s, peak RSS MiB) | budget stability (B -> 2B) |', '|---|---|---:|---|---|---|');
  for (const c of rep.perCell) o.push('| `' + c.id + '` | ' + c.street + ' | ' + c.live + ' | ' + c.study + ' | ' + c.budgets.map((b) => b.budget / 1000 + 'k: ' + (!b.ran ? 'NOT RUN' : b.usable ? (b.usableWithQuality ? 'usable' : 'usable (T rule only)') : 'not usable') + (b.ran ? ' (' + b.qualityClass + ', ' + (b.wallMs / 1000).toFixed(1) + ' s, ' + b.peakRssMiB + ')' : '')).join('; ') + ' | ' + (c.convergence.pairs.map((p) => p.budget / 1000 + 'k: ' + p.status + (fin(p.measured) ? ' ' + p.measured : '')).join('; ') || '-') + ' |');
  o.push('', '## Cost estimate (extrapolation, not measured)', '', '- ' + rep.cost.method, '- ' + rep.cost.entries + ' entries (' + rep.costCells + ' cells) over budgets ' + rep.cost.planBudgets.join(', ') + ': about ' + rep.cost.estimatedWallHours + ' h of analysis wall time at ' + JSON.stringify(rep.run.threads) + ' thread(s), memory ' + JSON.stringify(rep.run.memMiB) + ' MiB (' + rep.cost.entriesWithoutRate + ' entries without a measured rate). Rates (ms per deal): ' + JSON.stringify(rep.cost.ratesByStudyStreetMsPerDeal) + '.');
  if (rep.limitCheck) {
    o.push('', '## 731,132-deal limit check (5.35 vs 5.36, same spec and budget)', '', '| spot | deals | memory MiB | engine | build | program SHA-256 | completed | deals reached | rows | log2 rows | table MiB | peak RSS MiB | wall s |', '|---|---:|---:|---|---|---|---|---:|---:|---:|---:|---:|---:|');
    for (const lc of limitChecksOf(rep.limitCheck)) for (const r of lc.runs) o.push('| ' + lc.spot + ' (spec `' + String(lc.specSha256).slice(0, 12) + '...`) | ' + lc.deals + ' | ' + lc.memMiB + ' | ' + r.engine + ' | ' + r.build + ' | `' + String(r.programSha256).slice(0, 16) + '...` | ' + r.completed + ' | ' + r.dealsReached + ' | ' + r.rows + ' | ' + (fin(r.rows) && r.rows > 0 ? (Math.log2(r.rows)).toFixed(6) : '-') + ' | ' + r.tableMiB + ' | ' + r.peakRssMiB + ' | ' + r.wallSeconds + ' |');
  }
  return o.join('\n') + '\n';
}

// ------------------------------------------------------------------------------------------------------------------- engines
async function runEntries(entries, o) {
  const RHT = require('./record-hands-0370m64.cjs'), C64 = require('./solver-coverage-0370m64.cjs'), HR = require('../src/hand-replay.js');
  const LA = require('../analysis/linked-analyzer.cjs');
  const matrix = new Map(C64.buildMatrix().cells.map((c) => [c.id, c]));
  const done = new Set(readJsonl(o.out).map(entryKey)), log = o.log || (() => {});
  const huAvail = !!(o.engine && o.engine.huSolver);
  let ran = 0;
  for (const en of entries) {
    if (done.has(entryKey(en))) { log(entryKey(en) + ': already in the output (resume)'); continue; }
    const cell = matrix.get(en.id);
    if (!cell) { append(o.out, Object.assign({}, en, { ran: false, reason: 'NOT RUN: no such cell in the 6.4 matrix' })); continue; }
    if (en.study === 'hu-dcfr' && !(o.runHu && huAvail)) { append(o.out, Object.assign({}, en, { ran: false, reason: !o.runHu ? 'NOT RUN: the hu-dcfr route (mwcli --hu-* verbs of package S2) is run only with --run-hu' : 'NOT RUN: the engine does not list capabilities.huSolver (the S2 verbs)' })); continue; }
    if (o.limit !== undefined && ran >= o.limit) { log('limit of ' + o.limit + ' runs reached'); break; }
    const rec = RHT.runScenario(cell.script), k = rec.summary.heroActionIndex, dp = HR.decisionPoint(rec.record, k);
    if (rec.summary.recordKey !== cell.recordKey && cell.recordKey) log('WARNING ' + en.id + ': record key differs from the 6.4 matrix');
    const cap = { trains: [] };
    const tap = (kind, v) => { if (kind === 'train') cap.trains.push(v); else if (kind === 'translation') { cap.translation = v; cap.heroRangeIndex = v && v.heroRangeIndex; } else cap[kind] = v; };
    const lim = { deals: en.budget, threads: o.threads, memMiB: o.memMiB, evSamples: o.evSamples, evSeed: RUN.evSeed, timeoutMs: o.timeoutMs || RUN.timeoutMs, hu: o.hu || null };
    // package M2: --ev-samples default = the 6.5 route default (preflop-rooted: DEFAULTS.evSamples.preflop given explicitly to the 6.4
    // analyzer; linked studies: no evSamples, the linked analyzer applies its route default and records it in request.limits)
    const evDefault = o.evSamples === 'default', evPre = evDefault ? LA.DEFAULTS.evSamples.preflop : o.evSamples;
    const t0 = Date.now(); let r, kind, oneRun = null, aopts;
    // package B: the EV options only when given (--ev-two-stage / --ev-policy), so a B0 request keeps its 6.5 bytes
    const evOpts = Object.assign({}, o.evTwoStage === true ? { evTwoStage: o.evTimeBudgetMs ? { enabled: true, timeBudgetMs: o.evTimeBudgetMs } : true } : {}, o.evPolicy ? { evPolicy: o.evPolicy } : {});
    if (en.study === 'preflop-rooted') {
      aopts = Object.assign({ source: 'native', payoff: cell.payoff, limits: Object.assign({}, limNoHu(lim), { evSamples: evPre }), useCache: false, embedRecord: false, tool: TOOL, onEngineOutputs: tap }, evOpts);
      r = await o.analyzer64.analyze(rec.record, k, aopts);
      kind = 'v1';
      if (cap.node && cap.translation) oneRun = LA.oneRunChecks({ kind: 'mccfr', nodeOut: cap.node, heroRangeIndex: cap.translation.heroRangeIndex, evOut: cap.ev || null, evWhy: 'the EV was not run',
        potBB: cap.translation.spec.rules.pot0 + cap.translation.spec.rules.posted.reduce((a, b) => a + b, 0), utility: cap.translation.spec.icm ? 'icm' : 'chip', stages: [], rootStreet: 'preflop' });
    } else {
      const budgets = { preflop: en.budget, flop: en.budget, turn: en.budget, river: en.budget };
      aopts = Object.assign({ source: 'native', payoff: cell.payoff, limits: Object.assign({ threads: lim.threads, memMiB: lim.memMiB, evSeed: lim.evSeed, timeoutMs: lim.timeoutMs }, evDefault ? {} : { evSamples: lim.evSamples }), budgets, qualityGate: 'record', budgetStepDown: false, tool: TOOL, onEngineOutputs: tap,
        evTwoStage: o.evTwoStage === true ? (o.evTimeBudgetMs ? { enabled: true, timeBudgetMs: o.evTimeBudgetMs } : true) : false, evPolicy: o.evPolicy || 'average' },   // 0.37.0 Milestone 6.6: the 6.5 one-run EV (policy average) unless --ev-two-stage / --ev-policy
        o.hu ? { hu: o.hu } : {}, o.abstractUpstream ? { abstractUpstreamWhenOverMemory: true } : {}, o.huTimeExempt ? { huTimeLimit: { analysisDeadline: 'exempt' } } : {}, en.study === 'hu-mccfr' ? { huFallback: 'mw-mccfr-always' } : {});
      r = await o.linked.analyze(rec.record, k, aopts);   // package M2: 'mw-mccfr' would run DCFR on an engine that has it
      kind = 'v2';
    }
    const row = summariseEntry(Object.assign({}, en, { abstractUpstream: o.abstractUpstream === true && en.study !== 'preflop-rooted', huTimeDeadline: o.huTimeExempt ? 'exempt' : 'cap', label: en.study === 'hu-mccfr' ? 'heads-up by the MCCFR postflop route (huFallback mw-mccfr-always): the comparison row, NOT the hu-dcfr route' : null, recordKey: rec.summary.recordKey, actionIndex: k, decisionStreet: dp.street }), r, cap, kind, Date.now() - t0, oneRun, en.study === 'preflop-rooted' && evDefault ? Object.assign({}, lim, { evSamples: evPre }) : lim);
    row.settings = BR.settingsOf(aopts, r); row.bench = BR.benchOf(r);   // package B
    if (evDefault) row.evSamplesSource = 'the 6.5 route default (analysis/linked-analyzer.cjs DEFAULTS.evSamples: preflop ' + LA.DEFAULTS.evSamples.preflop + ', postflop ' + LA.DEFAULTS.evSamples.postflop + ')';
    append(o.out, row); ran++;
    log(entryKey(en) + ' ' + (row.usable ? 'usable' : 'NOT usable: ' + row.reasonUnresolved) + ' q ' + (row.quality ? row.quality.qualityClass : '-') + ' ' + (row.wallMs / 1000).toFixed(1) + ' s rss ' + row.peakRssMiB);
  }
  return ran;
}
// package M2 fix: the 6.4 analyzer takes no hu limit (round b1 refused every preflop-rooted entry with 'unknown limit hu' when --hu-* was given)
function limNoHu(lim) { const o = Object.assign({}, lim); delete o.hu; return o; }
function append(file, obj) { fs.appendFileSync(file, JSON.stringify(obj) + '\n'); }

/** The limit checks of a report: one check ({spot, runs}), a {checks: [...]} file, or a list of either. */
function limitChecksOf(x) { if (!x) return []; if (Array.isArray(x)) return x.flatMap(limitChecksOf); if (Array.isArray(x.checks)) return x.checks; return [x]; }
/** Several spots, one after another (one engine run at a time). */
async function limitChecks(o) {
  const spots = String(o.spot || 'fi').split(',').filter(Boolean), checks = [];
  for (const spot of spots) checks.push(await limitCheck(Object.assign({}, o, { spot })));
  return spots.length === 1 ? checks[0] : { format: 'eightmax-workbench-limit-checks', checks };
}
/** 5.35 vs 5.36 on the same spec and budget, through the bridge (state removed by the bridge). */
async function limitCheck(o) {
  const MB = require('../analysis/mwcli-bridge.cjs'), HR = require('../src/hand-replay.js'), T5 = require('../src/solver-translate-535.js');
  let dp, spot;
  if (!o.spot || o.spot === 'fi') {
    const text = fs.readFileSync(path.join(ROOT, FIRST_INTEGRATION.file), 'utf8').split('\n').filter((l) => l.trim())[0];
    const pr = require('../analysis/analyzer.cjs').parseRecord(text); if (!pr.ok) throw new Error(FIRST_INTEGRATION.file + ': ' + pr.message);
    dp = HR.decisionPoint(pr.record, FIRST_INTEGRATION.action); spot = FIRST_INTEGRATION.file + ' action ' + FIRST_INTEGRATION.action + ' (the first-integration tree, default menus)';
  } else {
    const RHT = require('./record-hands-0370m64.cjs'), C64 = require('./solver-coverage-0370m64.cjs');
    const cell = C64.buildMatrix().cells.find((c) => c.id === o.spot); if (!cell) throw usage('no such cell ' + o.spot);
    const r = RHT.runScenario(cell.script); dp = HR.decisionPoint(r.record, r.summary.heroActionIndex); spot = o.spot + ' (preflop-rooted tree, src/solver-translate-535.js)';
  }
  if (!dp.ok) throw new Error('the limit-check spot does not reconstruct');
  const tr = T5.translate(dp, {}); if (!tr.ok) throw new Error('the limit-check spot does not translate: ' + tr.code);
  const specText = JSON.stringify(tr.spec), runs = [];
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'm65-limit-'));
  try {
    for (const [engine, program] of [['5.35', o.mwcli535], ['5.36', o.mwcli536]]) {
      const b = MB.create({ program, workBase: work });
      const id = await b.buildId({});
      const h = await MB.sha256File(program);
      const t = await b.train({ specText }, { deals: o.deals, threads: 1, memMiB: o.memMiB, keep: false, timeoutMs: RUN.timeoutMs });
      const info = t.info || {};
      runs.push({ engine, program, programSha256: h.ok ? h.sha256 : null, build: id.ok ? id.build : null, ok: t.ok, code: t.ok ? null : t.code, completed: t.ok === true,
        dealsReached: fin(info.trainingDeals) ? info.trainingDeals : null, limitReached: info.limitReached === true, rows: fin(info.rows) ? info.rows : null, states: fin(info.states) ? info.states : null, tableMiB: fin(info.tableMiB) ? info.tableMiB : null,
        peakRssMiB: fin(info.processPeakRssMiB) ? info.processPeakRssMiB : null, wallSeconds: fin(info.wallSeconds) ? info.wallSeconds : null, stateSha256: t.stateSha256 || null, stateBytes: t.stateBytes || null, message: t.ok ? null : String(t.message || '').slice(0, 300) });
      b.cleanupAll();
    }
  } finally { fs.rmSync(work, { recursive: true, force: true }); }
  return { spot, specSha256: sha256(specText), deals: o.deals, memMiB: o.memMiB, threads: 1, runs, workDirRemoved: !fs.existsSync(work) };
}

// ------------------------------------------------------------------------------------------------------------------- CLI
const list = (v, name) => { const a = String(v).split(',').filter(Boolean).map(Number); if (!a.length || !a.every((x) => Number.isInteger(x) && x >= 1000 && x <= 10000000)) throw usage(name + ' needs whole deal counts 1000..10000000'); return a; };
function parseArgs(argv) {
  const o = { threads: RUN.threads, memMiB: RUN.memMiB, evSamples: RUN.evSamples, budgets: BUDGETS.slice(), deals: 1000000 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], next = () => { if (i + 1 >= argv.length) throw usage(a + ' needs a value'); return argv[++i]; };
    if (a === '--out') o.out = next(); else if (a === '--cells') o.cells = next(); else if (a === '--ids') o.ids = next().split(',').filter(Boolean); else if (a === '--smoke') o.smoke = true;
    else if (a === '--budgets') o.budgets = list(next(), a); else if (a === '--plan-budgets') o.planBudgets = list(next(), a);
    else if (a === '--studies') { o.studies = next().split(',').filter(Boolean); for (const s of o.studies) if (!STUDIES.includes(s)) throw usage('unknown study ' + s); }
    else if (a === '--shard') { const m = /^(\d+)\/(\d+)$/.exec(next()); if (!m || +m[1] < 1 || +m[1] > +m[2]) throw usage('--shard i/n with 1 <= i <= n'); o.shard = { i: +m[1], n: +m[2] }; }
    else if (a === '--threads') { o.threads = Number(next()); if (!(Number.isInteger(o.threads) && o.threads >= 1 && o.threads <= 64)) throw usage('--threads 1..64'); }
    else if (a === '--mem') { o.memMiB = Number(next()); if (!(Number.isInteger(o.memMiB) && o.memMiB >= 64 && o.memMiB <= 16384)) throw usage('--mem 64..2048 (MiB; at most 2048 on this shared machine; up to 16384 with --dedicated)'); }
    else if (a === '--dedicated') o.dedicated = true; else if (a === '--abstract-upstream') o.abstractUpstream = true;   // package H: labelled benchmark setting
    else if (a === '--hu-time-exempt') o.huTimeExempt = true;   // package H review finding 1: labelled opt-in, default cap
    else if (a === '--timeout-s') { o.timeoutMs = Number(next()) * 1000; if (!(Number.isInteger(o.timeoutMs) && o.timeoutMs >= 60000 && o.timeoutMs <= 7200000)) throw usage('--timeout-s 60..7200'); }
    else if (a === '--hu-mem') { const v = next(); (o.hu = o.hu || {}).memMiB = v === 'auto' || v === 'hardware' ? v : Number(v); if (!(typeof o.hu.memMiB === 'string' || (Number.isInteger(o.hu.memMiB) && o.hu.memMiB >= 64 && o.hu.memMiB <= 16384))) throw usage('--hu-mem auto|hardware|64..16384'); }
    else if (a === '--hu-threads') { const v = next(); (o.hu = o.hu || {}).threads = v === 'auto' ? v : Number(v); if (!(o.hu.threads === 'auto' || (Number.isInteger(o.hu.threads) && o.hu.threads >= 1 && o.hu.threads <= 64))) throw usage('--hu-threads auto|1..64'); }
    else if (a === '--hu-max-iter') { (o.hu = o.hu || {}).maxIter = Number(next()); if (!(Number.isInteger(o.hu.maxIter) && o.hu.maxIter >= 1 && o.hu.maxIter <= 49000)) throw usage('--hu-max-iter 1..49000'); }
    else if (a === '--hu-target') { (o.hu = o.hu || {}).targetPct = Number(next()); if (!(o.hu.targetPct > 0 && o.hu.targetPct <= 100)) throw usage('--hu-target 0..100'); }
    else if (a === '--hu-check-every') { (o.hu = o.hu || {}).checkEvery = Number(next()); if (!(Number.isInteger(o.hu.checkEvery) && o.hu.checkEvery >= 1 && o.hu.checkEvery <= 49000)) throw usage('--hu-check-every 1..49000'); }
    else if (a === '--ev-samples') { const v = next(); o.evSamples = v === 'default' ? 'default' : Number(v); if (!(o.evSamples === 'default' || (Number.isInteger(o.evSamples) && o.evSamples >= 1))) throw usage('--ev-samples N|default'); } else if (a === '--run-hu') o.runHu = true; else if (a === '--data') o.data = next(); else if (a === '--limit') o.limit = Number(next());
    else if (a === '--ev-time-budget-s') { o.evTimeBudgetMs = Number(next()) * 1000; if (!(Number.isInteger(o.evTimeBudgetMs) && o.evTimeBudgetMs >= 1000 && o.evTimeBudgetMs <= 3600000)) throw usage('--ev-time-budget-s 1..3600'); }
    else if (a === '--ev-two-stage') o.evTwoStage = true; else if (a === '--ev-policy') { o.evPolicy = next(); if (!['auto', 'average', 'averageThenCurrent'].includes(o.evPolicy)) throw usage('--ev-policy auto|average|averageThenCurrent'); }
    else if (a === '--report-only') o.reportOnly = true; else if (a === '--report') o.report = next(); else if (a === '--md') o.md = next();
    else if (a === '--limit-check') o.limitCheck = next(); else if (a === '--limit-check-file') o.limitCheckFile = next(); else if (a === '--mwcli535') o.mwcli535 = next(); else if (a === '--mwcli536') o.mwcli536 = next(); else if (a === '--spot') o.spot = next();
    else if (a === '--deals') o.deals = list(next(), a)[0]; else if (a === '--quiet') o.quiet = true;
    else throw usage('unknown argument ' + a);
  }
  if (o.evTimeBudgetMs && !o.evTwoStage) throw usage('--ev-time-budget-s needs --ev-two-stage');
  if (o.smoke) { o.ids = o.ids || SMOKE.ids.slice(); if (!argv.includes('--budgets')) o.budgets = SMOKE.budgets.slice(); }
  if (o.limitCheck) { if (!o.mwcli535 || !o.mwcli536 || !path.isAbsolute(o.mwcli535) || !path.isAbsolute(o.mwcli536)) throw usage('--limit-check needs --mwcli535 and --mwcli536 (absolute paths)'); }
  else if (!o.out) throw usage('--out RUN.jsonl is required');
  if (o.memMiB > 2048 && !o.dedicated) throw usage('--mem 64..2048 (MiB; at most 2048 on this shared machine; up to 16384 with --dedicated)');
  if (o.hu && Number.isInteger(o.hu.memMiB) && o.hu.memMiB > 3072 && !o.dedicated) throw usage('--hu-mem above 3072 MiB needs --dedicated');
  if (o.threads > 1) o.threadsLabel = 'more than one thread: a short labelled check only (shared machine)';
  for (const f of [o.out, o.report, o.md, o.data, o.limitCheck].filter(Boolean)) { const rel = path.relative(ROOT, path.resolve(f)); if (!rel.startsWith('..') && !path.isAbsolute(rel)) throw usage('outputs go outside the application folder: ' + f); }
  return o;
}
function machine() { const c = os.cpus(); return { cpuModel: c[0] ? c[0].model.trim() : null, cpus: c.length, ramGiB: Math.round(os.totalmem() / 2 ** 30), platform: process.platform + '-' + process.arch, node: process.version }; }
async function main(argv, io) {
  const out = (io && io.out) || ((t) => process.stdout.write(t)), err = (io && io.err) || ((t) => process.stderr.write(t));
  let o; try { o = parseArgs(argv); } catch (e) { err('usage: ' + e.message + '\n'); return 2; }
  if (o.limitCheck) {
    const lc = await limitChecks(o); fs.writeFileSync(o.limitCheck, JSON.stringify(lc, null, 1) + '\n');
    for (const c of limitChecksOf(lc)) out('RESULT: limit check ' + c.spot.split(' ')[0] + ': ' + c.runs.map((r) => r.engine + ' ' + (r.completed ? 'completed ' : 'stopped at ') + r.dealsReached).join(', ') + ' (' + c.deals + ' deals, ' + c.memMiB + ' MiB)\n');
    return 0;
  }
  let cd; try { cd = loadCells(o.cells); } catch (e) { err('cells: ' + e.message + '\n'); return 2; }
  const cells = o.ids ? cd.cells.filter((c) => o.ids.includes(c.id)) : cd.cells;
  if (o.ids && cells.length !== o.ids.length) { err('usage: unknown cell id(s): ' + o.ids.filter((x) => !cd.cells.some((c) => c.id === x)).join(', ') + '\n'); return 2; }
  let engine = null;
  if (!o.reportOnly) {
    const entries = shardOf(entriesOf(cells, o.budgets, o.studies), o.shard);
    if (!o.quiet) err(entries.length + ' entries' + (o.shard ? ' (shard ' + o.shard.i + '/' + o.shard.n + ')' : '') + '\n');
    const EM = require('../analysis/engine-manager.cjs'), A = require('../analysis/analyzer.cjs'), LA = require('../analysis/linked-analyzer.cjs');
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'm65-decisions62-')), data = o.data || path.join(base, 'data'), work = path.join(base, 'work');
    fs.mkdirSync(data, { recursive: true }); fs.mkdirSync(work, { recursive: true });
    const mgr = EM.createManager({ root: ROOT, dataDir: data, workBase: work, env: process.env });
    try {
      const cur = await mgr.current({});
      if (!cur.ok) { err('no engine: ' + cur.code + ' ' + (cur.message || '') + '\n'); return 3; }
      const e = cur.engine; engine = { engineId: e.engineId, version: e.engineVersion || (e.capabilities && e.capabilities.version) || null, build: e.build, programSha256: e.programSha256 || null, huSolver: e.has('huSolver') };
      const a64 = A.createAnalyzer65({ engineManager: mgr, root: ROOT, workBase: work, cache: false }), la = LA.createLinkedAnalyzer({ engineManager: mgr, root: ROOT, workBase: work, tool: TOOL });
      try { await runEntries(entries, { out: o.out, analyzer64: a64, linked: la, engine, evTwoStage: o.evTwoStage, evTimeBudgetMs: o.evTimeBudgetMs, evPolicy: o.evPolicy, runHu: o.runHu, abstractUpstream: o.abstractUpstream === true, huTimeExempt: o.huTimeExempt === true, limit: o.limit, threads: o.threads, memMiB: o.memMiB, evSamples: o.evSamples, hu: o.hu || null, timeoutMs: o.timeoutMs, log: o.quiet ? null : (t) => err(t + '\n') }); }
      finally { a64.close(); la.close(); }
    } finally { fs.rmSync(base, { recursive: true, force: true }); }
  }
  const lines = readJsonl(o.out);
  const lcFiles = o.limitCheckFile ? String(o.limitCheckFile).split(',').filter((f) => f && fs.existsSync(f)) : [];
  const lc = lcFiles.length ? lcFiles.map((f) => JSON.parse(fs.readFileSync(f, 'utf8'))) : null;
  const rep = buildReport(lines, { source: cd.source, cells }, { engine, machine: machine(), planBudgets: o.planBudgets || BUDGETS, limitCheck: lc, costCells: cd.cells, run: o.reportOnly ? null : { threads: o.threads, memMiB: o.memMiB, evSamples: o.evSamples, evSeed: RUN.evSeed, timeoutMs: o.timeoutMs || RUN.timeoutMs, hu: o.hu || null } });
  if (o.report) fs.writeFileSync(o.report, JSON.stringify(rep, null, 1) + '\n');
  if (o.md) fs.writeFileSync(o.md, renderMarkdown(rep));
  out('RESULT: 62-decision study: ' + lines.length + ' entries, ' + lines.filter((x) => x.usable).length + ' usable (T rule), ' + lines.filter(usableQ).length + ' usable with quality checks, ' + lines.filter((x) => !x.ran).length + ' NOT RUN; estimated full cost ' + rep.cost.estimatedWallHours + ' h (extrapolation)\n');
  return 0;
}

module.exports = Object.freeze({ TOOL, BUDGETS, BUDGET_4M, STUDIES, SMOKE, RUN, HU_DCFR_BUDGET, huBudgetText, FIRST_INTEGRATION, usableQ, runOf, DEFAULT_CELLS, loadCells, entriesOf, shardOf, entryKey, studiesFor, summariseEntry, reasonOf, readJsonl, convergence, runEntries,
  costEstimate, buildReport, renderMarkdown, limitCheck, limitChecks, limitChecksOf, parseArgs, main });

if (require.main === module) main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (e) => { process.stderr.write(String(e && e.stack || e) + '\n'); process.exitCode = 2; });
