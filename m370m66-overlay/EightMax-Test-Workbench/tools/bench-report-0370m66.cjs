#!/usr/bin/env node
'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.6 (package B, design section 6 items 3 and 4): the BENCHMARK MERGE AND REPORT. It reads the
 * JSONL outputs of the benchmark runs (one or several files per input: CI shards are merged here, one line per key, the last one wins)
 * and builds the tables. OFFLINE: nothing is run.
 *
 * Inputs (each a comma-separated list of files; every one optional):
 *   --cov134-b0 / --cov134-b1   tools/solver-coverage-0370m65.cjs rows of the 134-cell sample (B0 = 6.5 settings with 5.36 7f8469d8;
 *                               B1 = 6.6 settings)
 *   --unseen-b0 / --unseen-b1   the same tool with --set-file (the unseen validation set, tools/bench-unseen-0370m66.cjs)
 *   --d62-b0 / --d62-b1         tools/decisions62-0370m65.cjs entries (62 decisions x study x budget)
 *   --stability                 tools/stability-0370m66.cjs reports (JSON; one per shard; REPORTED, never a gate)
 *   --engine-b0 / --engine-b1   the engine of a round as the request names it ("5.36:7f8469d8a33cab7f"); a row's own bench.engine wins
 *   --matrix-b0 / --matrix-b1   tools/coverage-matrix-0370m65.cjs JSON reports (the 2,776-situation matrix; STATIC support classes, no
 *                               training: B0 = the recorded 5.36 7f8469d8 capabilities, B1 = the capabilities of the engine of the run)
 *   --expected FILE             the PLANNED decisions per input (tools/bench-ci-0370m66.cjs expected: format m66-bench-expected): the
 *                               denominator of every table is the planned set, and a planned decision without a row is counted as
 *                               'not run' (absent from the results: a missing, timed-out or unfinished shard). Without it the
 *                               denominator is the rows present and the report says so (review finding B-2: a lost shard must lower,
 *                               never raise, a percentage)
 *   --shard-status FILE         the shard status of the run (SUMMARY.json of tools/bench-ci-0370m66.cjs merge, or its sets list):
 *                               missing / timed-out / failed / unfinished shards are listed in the report and mark it INCOMPLETE
 * Classes of a decision (exactly one; per set and per street):
 *   produced                a recommendation on the EXACT tree (class approximate / exact / precomputed, actions, no error: the package T
 *                           rule, column usable of the 6.5 tools)
 *   quality-approved        produced AND no one-run quality check failed (column usableWithQuality: what the default gate shows); a
 *                           subset of produced, counted inside it
 *   approximate-abstracted  a recommendation on an EXPLICITLY ABSTRACTED heads-up tree (package H, labelled); never counted as produced
 *   refused                 ran, no recommendation (the refusal / error code is listed)
 *   not run                 not run (the reason is listed)
 * The 62-decision study has entries per study and budget: its tables use the decision's own route (preflop decision: preflop-rooted;
 * postflop with 2 players: hu-dcfr; postflop with 3 or more: postflop-rooted) per budget; the comparison rows (hu-mccfr) are not counted.
 * Per cell (B1, and B0 where the 6.5 row holds it): class, every check, fallback by action, average / current shares, EV 95 % half width
 * and threshold, EV runs and samples, deals, seconds, peak memory, engine build, EV policy.
 * TARGETS (design owner's targets for 6.6) are shown as the target next to the measured value; they are NEVER shown as a pass:
 *   availability (produced / decisions) 95 %; quality-approved / decisions 75 % overall, by street preflop 80 %, flop 75 %, turn 75 %,
 *   river 90 %; median continuation-fallback share (the frozen check's measured value, decisions where it was measured) below 15 %.
 * gtoClaim false, accuracyVerified false; no GTO percentage.
 *
 *   node tools/bench-report-0370m66.cjs [--cov134-b0 F[,F]] [--cov134-b1 F] [--unseen-b0 F] [--unseen-b1 F] [--d62-b0 F] [--d62-b1 F]
 *        [--matrix-b0 F] [--matrix-b1 F] [--stability F[,F]] [--expected F] [--shard-status F] [--engine-b0 V:BUILD] [--engine-b1 V:BUILD]
 *        [--title T] --out REPORT.json [--md REPORT.md] [--merged-dir DIR]
 *   --merged-dir writes each merged input as one JSONL (cov134-b1.jsonl, ...), the form pushed to the results branch.
 * Exit: 0 report written; 2 usage error / unreadable input.
 * Exports: TOOL, FORMAT, TARGETS, STREETS, ABSENT, readRows, keyOf, classOf, d62Primary, tally, cellRow, setSummary, d62Summary,
 *          stabilitySummary, streetOfId, matrixSummary, shardStatus, buildReport, renderMarkdown, median, parseArgs, main. */
const fs = require('node:fs'), path = require('node:path');

const TOOL = 'tools/bench-report-0370m66.cjs';
const FORMAT = 'eightmax-bench-report-m66', VERSION = 1;
const STREETS = Object.freeze(['preflop', 'flop', 'turn', 'river']);
const CLASSES = Object.freeze(['quality-approved', 'produced', 'approximate-abstracted', 'refused', 'not run']);
const TARGETS = Object.freeze({ availabilityPct: 95, qualityPct: 75, qualityByStreetPct: Object.freeze({ preflop: 80, flop: 75, turn: 75, river: 90 }), medianContinuationFallbackPctBelow: 15 });
const TARGET_NOTE = 'targets are shown with the measured value; a target is not a test and is never reported as a pass';
const ABSENT = 'absent from the results (planned; missing, timed-out or unfinished shard)';
const NO_EXPECTED = 'denominator = the rows present (no planned set given: a lost shard would not be counted)';
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const pct = (a, b) => (b > 0 ? Math.round((a / b) * 1000) / 10 : null);
const r3 = (x) => (fin(x) ? Math.round(x * 1000) / 1000 : null);
const usage = (m) => Object.assign(new Error(m), { usage: true });

// ------------------------------------------------------------------------------------------------------------------- read
function keyOf(x) {
  if (x.study !== undefined && x.budget !== undefined) return 'd62|' + x.id + '|' + x.study + '|' + x.budget;
  return 'cell|' + (x.profile || '') + '|' + (x.rowKind || 'route') + '|' + x.id;
}
/** Rows of one or several JSONL files, merged by key (the last line wins), in first-seen order. Bad lines are counted, not used. */
function readRows(files) {
  const by = new Map(); let bad = 0; const sources = [];
  for (const f of files || []) {
    const text = fs.readFileSync(f, 'utf8'); sources.push({ file: path.basename(f), lines: 0 });
    for (const l of text.split('\n')) { if (!l.trim()) continue; let j; try { j = JSON.parse(l); } catch (e) { bad++; continue; } if (!isObj(j) || typeof j.id !== 'string') { bad++; continue; } sources[sources.length - 1].lines++; const k = keyOf(j); if (by.has(k)) by.delete(k); by.set(k, j); }
  }
  return { rows: [...by.values()], bad, sources };
}

// ------------------------------------------------------------------------------------------------------------------- classify
function streetOf(x) { return x.decisionStreet || x.street || null; }
/** The class of a row (see the header) and its refusal / not-run reason. */
function classOf(x) {
  if (x.ran === false) return { cls: 'not run', why: x.reason || 'not run' };
  if (x.usableAbstracted === true) return { cls: 'approximate-abstracted', why: null };
  if (x.usable === true) return { cls: x.usableWithQuality === true ? 'quality-approved' : 'produced', why: null };
  return { cls: 'refused', why: x.error || (x.resultClass && x.resultClass !== 'error' ? x.resultClass : null) || 'no recommendation' };
}
/** The study of a decision's own route in the 62-decision study. */
function d62Primary(x) { const st = streetOf(x); if (st === 'preflop' || !(x.live >= 2 && x.live <= 6)) return 'preflop-rooted'; return x.live === 2 ? 'hu-dcfr' : 'postflop-rooted'; }   // the studies of tools/decisions62-0370m65.cjs studiesFor
function blankTally() { return { decisions: 0, produced: 0, qualityApproved: 0, approximateAbstracted: 0, refused: 0, notRun: 0, refusalCodes: {}, notRunReasons: {} }; }
/** Counts per street and in total. produced includes quality-approved; the classes add up to the decisions. */
function tally(rows) {
  const by = {}, total = blankTally();
  for (const s of STREETS) by[s] = blankTally();
  for (const x of rows) {
    const st = streetOf(x), T = [total, by[st] || (by[st] = blankTally())], c = classOf(x);
    for (const t of T) {
      t.decisions++;
      if (c.cls === 'quality-approved') { t.produced++; t.qualityApproved++; }
      else if (c.cls === 'produced') t.produced++;
      else if (c.cls === 'approximate-abstracted') t.approximateAbstracted++;
      else if (c.cls === 'refused') { t.refused++; t.refusalCodes[c.why] = (t.refusalCodes[c.why] || 0) + 1; }
      else { t.notRun++; const k = String(c.why).slice(0, 120); t.notRunReasons[k] = (t.notRunReasons[k] || 0) + 1; }
    }
  }
  return { byStreet: by, total };
}
function median(a) { const v = a.filter(fin).sort((x, y) => x - y); if (!v.length) return null; const m = Math.floor(v.length / 2); return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; }

// ------------------------------------------------------------------------------------------------------------------- per cell
function checksOf(x) { const q = (x.bench && x.bench.checks) || (x.quality && x.quality.checks) || []; return q.map((c) => ({ id: c.id, status: c.status, measured: c.measured === undefined ? null : c.measured, threshold: c.threshold === undefined ? null : c.threshold })); }
function contFallbackOf(x) {
  if (x.bench && x.bench.continuationFallback && fin(x.bench.continuationFallback.measured)) return x.bench.continuationFallback.measured;
  const c = checksOf(x).find((k) => k.id === 'continuation-fallback'); if (c && fin(c.measured)) return c.measured;
  if (fin(x.continuationFallbackShare)) return x.continuationFallbackShare;
  return null;
}
function dealsOf(x) {
  const t = Array.isArray(x.trainings) ? x.trainings : Array.isArray(x.stagesTrained) ? x.stagesTrained : [];
  const d = t.map((s) => (fin(s.dealsReached) ? s.dealsReached : fin(s.deals) ? s.deals : null)).filter(fin);
  const hu = (Array.isArray(x.stages) ? x.stages : []).map((s) => (s.hu && fin(s.hu.iterations) ? s.hu.iterations : null)).filter(fin);
  return { mccfrDeals: d.length ? d.reduce((a, b) => a + b, 0) : null, dcfrIterations: hu.length ? hu.reduce((a, b) => a + b, 0) : null };
}
function secondsOf(x) { if (x.timing && fin(x.timing.totalMs)) return Math.round(x.timing.totalMs / 100) / 10; if (fin(x.wallMs)) return Math.round(x.wallMs / 100) / 10; return null; }
function memoryOf(x) {
  const v = [x.resources && x.resources.peakRssMiB, x.peakRssMiB].concat((x.stages || []).map((s) => s.peakRssMiB), (x.stages || []).map((s) => s.hu && s.hu.peakRssMiB), (x.trainings || x.stagesTrained || []).map((s) => s.peakRssMiB)).filter(fin);
  return v.length ? Math.max(...v) : null;
}
/** The per-cell row of the report (one decision of one round). */
function cellRow(x, engine) {
  const c = classOf(x), b = x.bench || null, ev = b && b.evCi95 ? b.evCi95 : (() => { const k = checksOf(x).find((y) => y.id === 'ev-ci95'); return k ? { status: k.status, halfWidthBB: k.measured, thresholdBB: k.threshold } : null; })();
  const fba = b && b.fallbackByAction ? b.fallbackByAction : null;
  const runs = b ? b.evRuns : null;
  return { id: x.id, study: x.study || null, budget: x.budget === undefined ? null : x.budget, street: streetOf(x), live: x.live === undefined ? null : x.live, route: x.routeUsed || x.route || x.study || null,
    class: c.cls, reason: c.why, resultClass: x.resultClass || null, qualityClass: x.quality ? x.quality.qualityClass || null : null,
    checks: checksOf(x).map((k) => k.id + ':' + k.status).join(' '), checkList: checksOf(x),
    evCi95: ev, evSamples: runs && runs.length ? runs.map((r) => (r.role || '?') + ':' + (r.samplesRequested === null ? '-' : r.samplesRequested) + (r.judged ? '*' : '')).join(' ') : fin(x.evSamples) ? String(x.evSamples) : null,
    evRuns: runs, evPolicy: b && b.evPolicy ? b.evPolicy.used : (x.bench === undefined ? 'average (6.5 row)' : null), evTwoStage: b && b.evTwoStage ? b.evTwoStage.decision : null,
    continuationFallback: contFallbackOf(x),
    fallbackByAction: fba ? (fba.notApplicable ? 'not applicable (DCFR)' : fba.available ? fba.actions.map((a) => a.id + ' f' + r3(a.frequency) + ' fb' + r3(a.fallbackShare) + ' cur' + r3(a.currentShare) + ' avg' + r3(a.averageShare)).join('; ') : 'not available') : (x.bench === undefined ? 'not recorded (6.5 row)' : null),
    nodeFallbackShare: fba ? fba.nodeFallbackShare : null, nodeCurrentShare: fba ? fba.nodeCurrentShare : null, maxActionCurrentShare: fba ? fba.maxActionCurrentShare : null,
    deals: dealsOf(x), seconds: secondsOf(x), peakMemoryMiB: memoryOf(x),
    engineBuild: (b && b.engine && b.engine.build) || (engine && engine.build) || null, engineBuildSource: b && b.engine && b.engine.build ? 'row' : engine && engine.build ? 'request' : null,
    settings: x.settings || null, abstraction: x.abstraction || null };
}

// ------------------------------------------------------------------------------------------------------------------- summaries
function targetsOf(t, rows) {
  const cfs = rows.filter((x) => x.ran !== false).map(contFallbackOf).filter(fin);
  const med = median(cfs);
  const by = {};
  for (const s of STREETS) { const u = t.byStreet[s]; by[s] = { target: TARGETS.qualityByStreetPct[s], measured: pct(u.qualityApproved, u.decisions), of: u.qualityApproved + ' / ' + u.decisions }; }
  return { note: TARGET_NOTE,
    availability: { target: TARGETS.availabilityPct, measured: pct(t.total.produced, t.total.decisions), of: t.total.produced + ' / ' + t.total.decisions, unit: '% of decisions, exact-tree recommendations (abstracted results not counted)' },
    quality: { target: TARGETS.qualityPct, measured: pct(t.total.qualityApproved, t.total.decisions), of: t.total.qualityApproved + ' / ' + t.total.decisions, unit: '% of decisions' },
    qualityByStreet: by,
    medianContinuationFallback: { targetBelow: TARGETS.medianContinuationFallbackPctBelow, measured: fin(med) ? Math.round(med * 1000) / 10 : null, of: cfs.length + ' decisions with a measured continuation-fallback share', unit: '%' } };
}
function aggregates(rows) {
  const ran = rows.filter((x) => x.ran !== false), cr = ran.map((x) => cellRow(x));
  const sum = (a) => a.filter(fin).reduce((p, q) => p + q, 0);
  const builds = {}; for (const x of ran) { const b = x.bench && x.bench.engine && x.bench.engine.build; if (b) builds[b] = (builds[b] || 0) + 1; }
  const pol = {}, ts = {}; for (const c of cr) { if (c.evPolicy) pol[c.evPolicy] = (pol[c.evPolicy] || 0) + 1; if (c.evTwoStage) ts[c.evTwoStage] = (ts[c.evTwoStage] || 0) + 1; }
  return { ran: ran.length, seconds: Math.round(sum(cr.map((c) => c.seconds)) * 10) / 10, maxPeakMemoryMiB: cr.map((c) => c.peakMemoryMiB).filter(fin).reduce((a, b) => Math.max(a, b), 0) || null,
    mccfrDeals: sum(cr.map((c) => c.deals.mccfrDeals)), dcfrIterations: sum(cr.map((c) => c.deals.dcfrIterations)), engineBuildsInRows: builds, evPolicies: pol, evTwoStageDecisions: ts,
    medianNodeCurrentShare: r3(median(cr.map((c) => c.nodeCurrentShare))), medianNodeFallbackShare: r3(median(cr.map((c) => c.nodeFallbackShare))),
    fallbackByActionAvailable: cr.filter((c) => typeof c.fallbackByAction === 'string' && c.fallbackByAction.includes(' fb')).length };
}
/** A cell set (134 cells or the unseen set): rows of kind route only (the hu-mw-fallback comparison rows are listed apart). */
function setSummary(rd, engine, exp) {
  if (!rd && !exp) return null;
  const all = rd ? rd.rows : [], rows = all.filter((x) => (x.rowKind || 'route') === 'route'), comparison = all.length - rows.length;
  // the planned set is the denominator: a planned id without a route row is 'not run' (absent); a row outside the plan is listed
  let absent = [], unplanned = [];
  if (exp && Array.isArray(exp.ids)) {
    const have = new Set(rows.map((x) => x.id)), plan = new Set(exp.ids);
    absent = exp.ids.filter((id) => !have.has(id)); unplanned = rows.filter((x) => !plan.has(x.id)).map((x) => x.id);
    for (const id of absent) rows.push({ id, street: (exp.street && exp.street[id]) || 'unknown', live: exp.live && fin(exp.live[id]) ? exp.live[id] : undefined, ran: false, reason: ABSENT, absent: true });
  }
  const t = tally(rows);
  return { files: rd ? rd.sources : [], badLines: rd ? rd.bad : 0, comparisonRows: comparison, engine: engine || null, planned: exp && Array.isArray(exp.ids) ? exp.ids.length : null,
    denominator: exp && Array.isArray(exp.ids) ? 'planned decisions (' + exp.ids.length + ')' : NO_EXPECTED, absent, unplanned, scope: exp && exp.route ? scopeOf(rows, exp) : null,
    tally: t, targets: targetsOf(t, rows), aggregates: aggregates(rows), cells: rows.map((x) => cellRow(x, engine)) };
}
/** Per street: decisions outside every route BY DESIGN (postflop with more than 6 live players at the street root: the translator refuses
 *  unsupported-players), from the planned routes of the set (review finding B-7: availability on a set with such decisions is not
 *  comparable with a set without them). Shown, never removed from the denominator. */
function scopeOf(rows, exp) {
  const by = {}, total = { decisions: 0, outOfScope: 0, routes: {} };
  for (const x of rows) {
    const st = streetOf(x) || 'unknown', r = exp.route[x.id] || 'unknown', u = by[st] || (by[st] = { decisions: 0, outOfScope: 0, routes: {} });
    for (const t of [u, total]) { t.decisions++; t.routes[r] = (t.routes[r] || 0) + 1; if (r === 'unsupported-players') t.outOfScope++; }
  }
  return { note: 'routes planned from the recorded decision (live players at the street root); unsupported-players = outside every route by design', byStreet: by, total };
}
/** The 62-decision study: per budget, the decision's own route (d62Primary). */
function d62Summary(rd, engine, exp) {
  if (!rd && !exp) return null;
  rd = rd || { rows: [], bad: 0, sources: [] };
  const prim = rd.rows.filter((x) => x.study === d62Primary(x));
  const budgets = [...new Set(prim.map((x) => x.budget).concat(exp && Array.isArray(exp.budgets) ? exp.budgets : []))].sort((a, b) => a - b);
  const perBudget = {};
  // every decision seen in any entry counts at every budget: a decision without its own-route entry at a budget (a missing shard, an
  // entry not planned) is 'not run' with that reason, never left out of the denominator
  // with a planned set (--expected) the planned decisions are the denominator, so a decision whose every shard was lost still counts
  const planned = exp && Array.isArray(exp.ids) ? exp.ids : [];
  const ids = [...new Set(planned.concat(rd.rows.map((x) => x.id)))], first = new Map();
  for (const id of planned) first.set(id, { id, street: (exp.street && exp.street[id]) || 'unknown', live: exp.live ? exp.live[id] : undefined });
  for (const x of rd.rows) if (!first.has(x.id)) first.set(x.id, x);
  const missing = {};
  for (const b of budgets) {
    const rows = prim.filter((x) => x.budget === b);
    for (const id of ids) if (!rows.some((x) => x.id === id)) { const f = first.get(id); rows.push({ id, study: d62Primary(f), budget: b, street: streetOf(f), decisionStreet: streetOf(f), live: f.live, ran: false, reason: 'no entry of the own route at this budget (shard missing or not planned)' }); missing[b] = (missing[b] || 0) + 1; }
    const t = tally(rows); perBudget[b] = { tally: t, targets: targetsOf(t, rows), aggregates: aggregates(rows) };
  }
  return { files: rd.sources, badLines: rd.bad, engine: engine || null, planned: planned.length || null, denominator: planned.length ? 'planned decisions (' + planned.length + ') x budgets' : NO_EXPECTED, decisions: ids.length, entries: rd.rows.length, primaryEntries: prim.length, missingOwnRouteEntries: missing, budgets, perBudget, cells: prim.map((x) => cellRow(x, engine)) };
}
/** The street of an id when no row or plan names it: the id's own street field (':preflop:' / ':flop:' / ... between colons, as in the
 *  unseen-set ids U66:t8:preflop:03 and the matrix ids B:t8:25bb:flop:...), else 'unknown'. Never a substring match (review finding B-4:
 *  /(flop|turn|river)/ put 'preflop' under 'flop'). */
function streetOfId(id) { const m = /(?:^|:)(preflop|flop|turn|river)(?::|$)/.exec(String(id)); return m ? m[1] : 'unknown'; }
function stabilityStreet(id, streetById) { if (streetById.has(id)) return { street: streetById.get(id), source: 'row' }; return { street: streetOfId(id), source: 'id' }; }
/** Value stability (reported, not gating) from stability reports. */
function stabilitySummary(files, streetById, exp) {
  if ((!files || !files.length) && !exp) return null;
  const ds = new Map(), meta = [];
  for (const f of files || []) { const j = JSON.parse(fs.readFileSync(f, 'utf8')); meta.push({ file: path.basename(f), engine: j.engine || null, run: j.run || null, seeds: j.seeds || null, partial: j.partial === true, planned: Array.isArray(j.planned) ? j.planned.length : null }); for (const d of j.decisions || []) ds.set(d.id, d); }
  // planned decisions without a stability result (a lost or stopped shard) are NOT RUN, in the denominator (review finding B-2)
  const absent = [];
  if (exp && Array.isArray(exp.ids)) for (const id of exp.ids) if (!ds.has(id)) { absent.push(id); ds.set(id, { id, absent: true, players: null, routes: [], valueStability: null }); }
  const sb = new Map(streetById || []); if (exp && exp.street) for (const [k, v] of Object.entries(exp.street)) if (!sb.has(k)) sb.set(k, v);
  streetById = sb;
  const by = {}, total = { decisions: 0, PASS: 0, FAIL: 0, 'NOT RUN': 0, absent: 0, multiway: 0 };
  for (const d of ds.values()) {
    const s = stabilityStreet(d.id, streetById || new Map()).street, st = d.valueStability ? d.valueStability.status : 'NOT RUN';
    for (const t of [total, by[s] || (by[s] = { decisions: 0, PASS: 0, FAIL: 0, 'NOT RUN': 0, absent: 0, multiway: 0 })]) { t.decisions++; t[st] = (t[st] || 0) + 1; if (d.absent) t.absent++; if (fin(d.players) && d.players > 2) t.multiway++; }
  }
  return { gating: false, note: 'value-stability is REPORTED, not gating; multiway: no uniqueness theorem (stability, not accuracy)', files: meta, total, byStreet: by,
    planned: exp && Array.isArray(exp.ids) ? exp.ids.length : null, denominator: exp && Array.isArray(exp.ids) ? 'planned decisions (' + exp.ids.length + ')' : NO_EXPECTED, absent, partialFiles: meta.filter((m) => m.partial).map((m) => m.file),
    decisions: [...ds.values()].map((d) => ({ id: d.id, street: stabilityStreet(d.id, streetById).street, absent: d.absent === true, players: d.players, routes: d.routes, status: d.valueStability ? d.valueStability.status : 'NOT RUN', halfWidthBB: d.valueStability && fin(d.valueStability.measured) ? r3(d.valueStability.measured) : null,
      seedStability65: d.seedStability65 ? d.seedStability65.status : null, huExploitabilityMaxPct: d.huExploitability ? r3(d.huExploitability.maxPct) : null })) };
}
/** The 2,776-situation matrix (tools/coverage-matrix-0370m65.cjs JSON): STATIC support classes per street and the default-path class;
 *  no training (design 6.2: the matrix with the B1 engine's capabilities; produced / quality-approved need a training and are not
 *  given for the matrix). */
function matrixSummary(file) {
  if (!file) return null;
  const j = JSON.parse(fs.readFileSync(file, 'utf8')), cells = Array.isArray(j.cells) ? j.cells : [];
  const by = {}, total = { cells: 0, status: {}, defaultPath: {} };
  for (const c of cells) { const st = c.street || 'unknown', u = by[st] || (by[st] = { cells: 0, status: {}, defaultPath: {} }); for (const t of [u, total]) { t.cells++; t.status[c.status] = (t.status[c.status] || 0) + 1; t.defaultPath[c.defaultPathClass] = (t.defaultPath[c.defaultPathClass] || 0) + 1; } }
  const sm = j.summary || {};
  return { file: path.basename(file), static: true, note: 'STATIC support classes (no training): exact / precomputed / approximate / unsupported; defaultPathClass precomputed / trained / unsupported',
    capabilitiesFrom: j.capabilitiesFrom || null, engine: sm.engine ? { version: sm.engine.version || null, build: sm.engine.build || null, huSolver: sm.engine.huSolver === true, source: sm.engine.source || null } : null,
    cells: cells.length, cellsInSummary: fin(sm.cells) ? sm.cells : null, skipped: Array.isArray(j.skipped) ? j.skipped.length : null, notProduced: Array.isArray(j.notProduced) ? j.notProduced.length : null, notRun: Array.isArray(j.notRun) ? j.notRun.length : null,
    fingerprint: sm.fingerprint || null, recordKeysSha256: sm.recordKeysSha256 || null, byStreet: by, total, classById: Object.fromEntries(cells.map((c) => [c.id, c.status + '/' + c.defaultPathClass])) };
}
function matrixCompare(a, b) {
  if (!a || !b) return null;
  const moves = {}; let both = 0;
  for (const [id, k] of Object.entries(b.classById)) { if (!(id in a.classById)) continue; both++; if (a.classById[id] !== k) { const m = a.classById[id] + ' -> ' + k; moves[m] = (moves[m] || 0) + 1; } }
  return { cellsInBoth: both, unchanged: both - Object.values(moves).reduce((p, q) => p + q, 0), moves, sameFingerprint: a.fingerprint !== null && a.fingerprint === b.fingerprint };
}
/** Shard status of a run (SUMMARY.json of the merge, or its sets list): incomplete when a planned shard is missing, timed out, failed or
 *  unfinished. */
function shardStatus(file) {
  if (!file) return null;
  const j = JSON.parse(fs.readFileSync(file, 'utf8')), sets = Array.isArray(j) ? j : Array.isArray(j.sets) ? j.sets : [];
  const rows = sets.map((x) => ({ id: x.id, shards: x.shards, found: x.shardsFound, missing: x.shardsMissing || [], timedOut: x.shardsTimedOut || [], failed: (x.shardsFailed || []).map((y) => y.shard + ' (exit ' + y.exitCode + ')'), unfinished: x.shardsUnfinished || [], maxWallSeconds: x.maxWallSeconds === undefined ? null : x.maxWallSeconds }));
  const bad = rows.filter((x) => x.missing.length || x.timedOut.length || x.failed.length || x.unfinished.length);
  return { complete: bad.length === 0, incompleteSets: bad.map((x) => x.id), sets: rows };
}
function parseEngine(s) { if (!s) return null; const m = /^([0-9.]+):([0-9a-f]{16})$/.exec(s); if (!m) throw usage('--engine-b0/--engine-b1 VERSION:BUILD16 (e.g. 5.36:7f8469d8a33cab7f)'); return { version: m[1], build: m[2], source: 'request' }; }

function buildReport(inp, meta) {
  const m = meta || {}, e0 = m.engineB0 || null, e1 = m.engineB1 || null, X = (m.expected && m.expected.inputs) || {};
  const streetById = new Map(); for (const k of ['cov134B1', 'cov134B0', 'unseenB1', 'unseenB0', 'd62B1', 'd62B0']) for (const x of (inp[k] && inp[k].rows) || []) if (!streetById.has(x.id) && streetOf(x)) streetById.set(x.id, streetOf(x));
  const rep = { format: FORMAT, version: VERSION, createdBy: { workbench: '0.37.0-m6.6', tool: TOOL }, title: m.title || 'EightMax Test Workbench 0.37.0 Milestone 6.6 benchmark', offlineOnly: true, gtoClaim: false, accuracyVerified: false,
    targets: TARGETS, targetNote: TARGET_NOTE, classes: CLASSES,
    // a planned input (X[...]) is reported even without a file: every planned decision is then 'not run' (absent)
    expected: m.expected ? { inputs: Object.keys(X).sort(), note: 'the denominators are the planned decisions; a planned decision without a row is not run (absent)' } : { inputs: [], note: NO_EXPECTED },
    shards: m.shardStatus || null, complete: m.shardStatus ? m.shardStatus.complete : null,
    cov134: { b0: setSummary(inp.cov134B0, e0, inp.cov134B0 ? X['cov134-b0'] : null), b1: setSummary(inp.cov134B1, e1, X['cov134-b1']) },
    unseen: { b0: setSummary(inp.unseenB0, e0, inp.unseenB0 ? X['unseen-b0'] : null), b1: setSummary(inp.unseenB1, e1, X['unseen-b1']) },
    d62: { b0: d62Summary(inp.d62B0, e0, inp.d62B0 ? X['d62-b0'] : null), b1: d62Summary(inp.d62B1, e1, X['d62-b1']) },
    matrix: { b0: matrixSummary(inp.matrixB0), b1: matrixSummary(inp.matrixB1) },
    stability: stabilitySummary(inp.stability, streetById, X.stability) };
  rep.comparison = { cov134: compare(rep.cov134.b0, rep.cov134.b1), unseen: compare(rep.unseen.b0, rep.unseen.b1), matrix: matrixCompare(rep.matrix.b0, rep.matrix.b1) };
  for (const k of ['b0', 'b1']) if (rep.matrix[k]) delete rep.matrix[k].classById;
  return rep;
}
/** Cell by cell B0 -> B1 class changes (same ids). */
function compare(a, b) {
  if (!a || !b) return null;
  const A = new Map(a.cells.map((c) => [c.id, c.class])), moves = {};
  let both = 0;
  for (const c of b.cells) { if (!A.has(c.id)) continue; both++; const k = A.get(c.id) + ' -> ' + c.class; moves[k] = (moves[k] || 0) + 1; }
  return { decisionsInBoth: both, onlyB0: a.cells.filter((c) => !b.cells.some((d) => d.id === c.id)).length, onlyB1: b.cells.filter((c) => !A.has(c.id)).length, classMoves: moves };
}

// ------------------------------------------------------------------------------------------------------------------- markdown
const f1 = (v) => (fin(v) ? String(v) : '-');
function streetTable(o, label, t) {
  o.push('| ' + label + ' | decisions | produced (exact tree) | of which quality-approved | approximate-abstracted (separate) | refused | not run | refusal codes |', '|---|---:|---:|---:|---:|---:|---:|---|');
  for (const s of STREETS.concat(Object.keys(t.byStreet).filter((k) => !STREETS.includes(k)), ['total'])) {
    const u = s === 'total' ? t.total : t.byStreet[s]; if (!u) continue;
    o.push('| ' + s + ' | ' + u.decisions + ' | ' + u.produced + ' (' + f1(pct(u.produced, u.decisions)) + ' %) | ' + u.qualityApproved + ' (' + f1(pct(u.qualityApproved, u.decisions)) + ' %) | ' + u.approximateAbstracted + ' | ' + u.refused + ' | ' + u.notRun + ' | ' + (Object.entries(u.refusalCodes).map(([k, v]) => k + ' ' + v).join('; ') || '-') + ' |');
  }
  o.push('');
}
function notRunTable(o, t) {
  const rs = Object.entries(t.total.notRunReasons); if (!rs.length) return;
  o.push('Not run, by reason and street:', '', '| reason | ' + STREETS.join(' | ') + ' | total |', '|---|' + STREETS.map(() => '---:|').join('') + '---:|');
  for (const [k, v] of rs.sort((a, b) => b[1] - a[1])) o.push('| ' + k.replace(/\|/g, '/') + ' | ' + STREETS.map((s) => (t.byStreet[s] && t.byStreet[s].notRunReasons[k]) || 0).join(' | ') + ' | ' + v + ' |');
  o.push('');
}
function renderMatrix(o, M, cmp) {
  o.push('## 2,776-situation matrix (STATIC support, no training)', '', 'Classes are the static support classes of `tools/coverage-matrix-0370m65.cjs` (exact / precomputed / approximate / unsupported) and the default-path class (precomputed / trained / unsupported). The matrix is NOT trained: produced and quality-approved are not defined for it.', '');
  for (const [ph, m] of [['B0', M.b0], ['B1', M.b1]]) {
    if (!m) { o.push('### matrix ' + ph + ': NOT RUN (no input)', ''); continue; }
    o.push('### matrix ' + ph + ' (capabilities: ' + (m.engine ? m.engine.version + ' `' + m.engine.build + '`, huSolver ' + m.engine.huSolver : 'not recorded') + '; ' + (m.capabilitiesFrom || '-') + ')', '', 'Cells ' + m.cells + ', skipped ' + f1(m.skipped) + ', not produced by the simulator ' + f1(m.notProduced) + ', not run ' + f1(m.notRun) + '; fingerprint `' + (m.fingerprint || '-') + '`.', '');
    o.push('| street | cells | exact | precomputed | approximate | unsupported | default path: precomputed | trained | unsupported |', '|---|---:|---:|---:|---:|---:|---:|---:|---:|');
    for (const s of STREETS.concat(Object.keys(m.byStreet).filter((k) => !STREETS.includes(k)), ['total'])) { const u = s === 'total' ? m.total : m.byStreet[s]; if (!u) continue; o.push('| ' + s + ' | ' + u.cells + ' | ' + ['exact', 'precomputed', 'approximate', 'unsupported'].map((k) => u.status[k] || 0).join(' | ') + ' | ' + ['precomputed', 'trained', 'unsupported'].map((k) => u.defaultPath[k] || 0).join(' | ') + ' |'); }
    o.push('');
  }
  if (cmp) o.push('B0 -> B1 (same cells): ' + cmp.cellsInBoth + ' cells, ' + cmp.unchanged + ' unchanged, moves ' + JSON.stringify(cmp.moves) + '; same fingerprint (same recorded hands): ' + cmp.sameFingerprint + '.', '');
}
function targetTable(o, tg) {
  o.push('| figure | target | measured | of |', '|---|---|---:|---|');
  o.push('| availability (produced, exact tree) | >= ' + tg.availability.target + ' % | ' + f1(tg.availability.measured) + ' % | ' + tg.availability.of + ' |');
  o.push('| quality-approved, all streets | >= ' + tg.quality.target + ' % | ' + f1(tg.quality.measured) + ' % | ' + tg.quality.of + ' |');
  for (const s of STREETS) o.push('| quality-approved, ' + s + ' | >= ' + tg.qualityByStreet[s].target + ' % | ' + f1(tg.qualityByStreet[s].measured) + ' % | ' + tg.qualityByStreet[s].of + ' |');
  o.push('| median continuation-fallback share | < ' + tg.medianContinuationFallback.targetBelow + ' % | ' + f1(tg.medianContinuationFallback.measured) + ' % | ' + tg.medianContinuationFallback.of + ' |', '', '(' + TARGET_NOTE + '.)', '');
}
function cellTable(o, cells) {
  o.push('| decision | street | live | route | class (reason) | checks | EV 95 % half width / threshold bb | EV runs (role:samples, * judged) | policy / two-stage | continuation fallback | fallback by action (f frequency, fb fallback, cur current, avg average share) | node current share | MCCFR deals / DCFR iterations | seconds | peak MiB | engine build |',
    '|---|---|---:|---|---|---|---|---|---|---:|---|---:|---|---:|---:|---|');
  for (const c of cells) o.push('| `' + c.id + '`' + (c.budget !== null ? ' @' + c.budget : '') + ' | ' + c.street + ' | ' + f1(c.live) + ' | ' + c.route + ' | ' + c.class + (c.reason ? ' (' + String(c.reason).slice(0, 60) + ')' : '') + ' | ' + (c.checks || '-') + ' | ' + (c.evCi95 ? c.evCi95.status + ' ' + f1(c.evCi95.halfWidthBB) + ' / ' + f1(c.evCi95.thresholdBB) : '-') + ' | ' + (c.evSamples || '-') + ' | ' + (c.evPolicy || '-') + ' / ' + (c.evTwoStage || '-') + ' | ' + f1(r3(c.continuationFallback)) + ' | ' + (c.fallbackByAction || '-') + ' | ' + f1(c.nodeCurrentShare) + ' | ' + f1(c.deals.mccfrDeals) + ' / ' + f1(c.deals.dcfrIterations) + ' | ' + f1(c.seconds) + ' | ' + f1(c.peakMemoryMiB) + ' | ' + (c.engineBuild ? '`' + c.engineBuild + '`' + (c.engineBuildSource === 'request' ? ' (request)' : '') : '-') + ' |');
  o.push('');
}
function renderSet(o, name, S) {
  for (const [ph, s] of [['B0', S.b0], ['B1', S.b1]]) {
    if (!s) { o.push('### ' + name + ' ' + ph + ': NOT RUN (no input)', ''); continue; }
    o.push('### ' + name + ' ' + ph + (s.engine ? ' (engine ' + s.engine.version + ' `' + s.engine.build + '`, from the request)' : ''), '', 'Files: ' + s.files.map((f) => '`' + f.file + '` (' + f.lines + ' lines)').join(', ') + '; bad lines ' + s.badLines + '; comparison rows (hu-mw-fallback, not counted) ' + s.comparisonRows + '.', '');
    o.push('Denominator: ' + s.denominator + '.' + (s.absent && s.absent.length ? ' ABSENT (planned, no row; counted as not run): ' + s.absent.length + ' - ' + s.absent.slice(0, 40).map((x) => '`' + x + '`').join(', ') + (s.absent.length > 40 ? ', ...' : '') + '.' : '') + (s.unplanned && s.unplanned.length ? ' Rows outside the plan (counted): ' + s.unplanned.length + '.' : ''), '');
    streetTable(o, 'street', s.tally); notRunTable(o, s.tally);
    if (s.scope) { o.push('Decisions outside every route BY DESIGN (postflop, more than 6 live players: unsupported-players), counted in the denominator: ' + STREETS.map((k) => k + ' ' + (s.scope.byStreet[k] ? s.scope.byStreet[k].outOfScope + ' of ' + s.scope.byStreet[k].decisions : '0 of 0')).join(', ') + '; total ' + s.scope.total.outOfScope + ' of ' + s.scope.total.decisions + '. Availability on this set is therefore not comparable with the 134-cell figure. Planned routes: ' + JSON.stringify(s.scope.total.routes) + '.', ''); }
    targetTable(o, s.targets);
    const a = s.aggregates; o.push('Aggregates: ran ' + a.ran + ', analysis seconds ' + a.seconds + ', MCCFR deals ' + a.mccfrDeals + ', DCFR iterations ' + a.dcfrIterations + ', max peak memory ' + f1(a.maxPeakMemoryMiB) + ' MiB, engine builds in the rows ' + JSON.stringify(a.engineBuildsInRows) + ', EV policies ' + JSON.stringify(a.evPolicies) + ', two-stage decisions ' + JSON.stringify(a.evTwoStageDecisions) + ', median node current share ' + f1(a.medianNodeCurrentShare) + ', median node fallback share ' + f1(a.medianNodeFallbackShare) + '.', '');
  }
}
function renderMarkdown(rep) {
  const o = ['# ' + rep.title, '', 'Generated by `' + TOOL + '`. OFFLINE: built from the benchmark outputs; nothing was run here. gtoClaim false, accuracyVerified false; no GTO percentage. Classes: produced (exact tree, includes quality-approved), approximate-abstracted (separate, never produced), refused, not run. ' + TARGET_NOTE + '.', ''];
  if (rep.shards) {
    o.push('## Shards', '', rep.shards.complete ? 'Every planned shard finished.' : '**INCOMPLETE RUN**: shards missing, timed out, failed or unfinished in ' + rep.shards.incompleteSets.join(', ') + '. Their planned decisions are counted as not run (absent).', '', '| set | shards | found | missing | timed out | failed | unfinished | max wall s |', '|---|---:|---:|---|---|---|---|---:|');
    for (const x of rep.shards.sets) o.push('| ' + x.id + ' | ' + x.shards + ' | ' + x.found + ' | ' + (x.missing.join(', ') || '-') + ' | ' + (x.timedOut.join(', ') || '-') + ' | ' + (x.failed.join(', ') || '-') + ' | ' + (x.unfinished.join(', ') || '-') + ' | ' + f1(x.maxWallSeconds) + ' |');
    o.push('');
  }
  o.push('Denominators: ' + rep.expected.note + (rep.expected.inputs.length ? ' (planned inputs: ' + rep.expected.inputs.join(', ') + ')' : '') + '.', '');
  o.push('## 134-cell sample', ''); renderSet(o, '134 cells', rep.cov134);
  if (rep.comparison.cov134) o.push('B0 -> B1 class moves (same decisions): ' + JSON.stringify(rep.comparison.cov134.classMoves) + '.', '');
  o.push('## Unseen validation set', ''); renderSet(o, 'unseen', rep.unseen);
  if (rep.comparison.unseen) o.push('B0 -> B1 class moves: ' + JSON.stringify(rep.comparison.unseen.classMoves) + '.', '');
  o.push('## 62-decision study (the decision\'s own route, per budget)', '');
  for (const [ph, d] of [['B0', rep.d62.b0], ['B1', rep.d62.b1]]) {
    if (!d) { o.push('### 62 decisions ' + ph + ': NOT RUN (no input)', ''); continue; }
    o.push('### 62 decisions ' + ph, '', 'Denominator: ' + d.denominator + '. ' + d.decisions + ' decisions, ' + d.entries + ' entries, ' + d.primaryEntries + ' on the decision\'s own route; budgets ' + d.budgets.join(', ') + '. Own-route entries missing (counted as not run): ' + (Object.keys(d.missingOwnRouteEntries).length ? JSON.stringify(d.missingOwnRouteEntries) : 'none') + '.', '');
    for (const b of d.budgets) { o.push('#### budget ' + b, ''); streetTable(o, 'street', d.perBudget[b].tally); targetTable(o, d.perBudget[b].targets); }
  }
  renderMatrix(o, rep.matrix, rep.comparison.matrix);
  o.push('## Value stability (reported, not gating)', '');
  if (!rep.stability) o.push('NOT RUN (no input).', '');
  else {
    const S = rep.stability, order = STREETS.concat(Object.keys(S.byStreet).filter((k) => !STREETS.includes(k))).filter((k) => S.byStreet[k]);
    o.push(S.note + '. Denominator: ' + S.denominator + '.' + (S.partialFiles.length ? ' Partial files (shard stopped before its last decision): ' + S.partialFiles.join(', ') + '.' : ''), '', '| street | decisions | PASS | FAIL | NOT RUN | of which absent (no result file entry) | multiway |', '|---|---:|---:|---:|---:|---:|---:|');
    for (const [s, t] of order.map((k) => [k, S.byStreet[k]]).concat([['total', S.total]])) o.push('| ' + s + ' | ' + t.decisions + ' | ' + (t.PASS || 0) + ' | ' + (t.FAIL || 0) + ' | ' + (t['NOT RUN'] || 0) + ' | ' + (t.absent || 0) + ' | ' + t.multiway + ' |');
    o.push('');
  }
  o.push('## Per-cell tables', '');
  for (const [name, s] of [['134 cells B1', rep.cov134.b1], ['134 cells B0', rep.cov134.b0], ['unseen B1', rep.unseen.b1], ['unseen B0', rep.unseen.b0], ['62 decisions B1', rep.d62.b1], ['62 decisions B0', rep.d62.b0]]) { if (!s) continue; o.push('### ' + name, ''); cellTable(o, s.cells); }
  return o.join('\n') + '\n';
}

// ------------------------------------------------------------------------------------------------------------------- CLI
const INPUTS = Object.freeze({ '--cov134-b0': 'cov134B0', '--cov134-b1': 'cov134B1', '--unseen-b0': 'unseenB0', '--unseen-b1': 'unseenB1', '--d62-b0': 'd62B0', '--d62-b1': 'd62B1' });
const JSON_INPUTS = Object.freeze({ '--matrix-b0': 'matrixB0', '--matrix-b1': 'matrixB1' });
function parseArgs(argv) {
  const o = { files: {} };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], next = () => { if (i + 1 >= argv.length) throw usage(a + ' needs a value'); return argv[++i]; };
    if (INPUTS[a]) o.files[INPUTS[a]] = next().split(',').filter(Boolean);
    else if (JSON_INPUTS[a]) o[JSON_INPUTS[a]] = next();
    else if (a === '--expected') o.expected = next(); else if (a === '--shard-status') o.shardStatus = next();
    else if (a === '--stability') o.stability = next().split(',').filter(Boolean);
    else if (a === '--engine-b0') o.engineB0 = parseEngine(next()); else if (a === '--engine-b1') o.engineB1 = parseEngine(next());
    else if (a === '--out') o.out = next(); else if (a === '--md') o.md = next(); else if (a === '--title') o.title = next(); else if (a === '--merged-dir') o.mergedDir = next();
    else throw usage('unknown argument ' + a);
  }
  if (!o.out) throw usage('--out REPORT.json is required');
  return o;
}
function main(argv, io) {
  const out = (io && io.out) || ((t) => process.stdout.write(t)), err = (io && io.err) || ((t) => process.stderr.write(t));
  let o, inp = {};
  try {
    o = parseArgs(argv);
    for (const [k, fs0] of Object.entries(o.files)) inp[k] = readRows(fs0);
    inp.stability = o.stability || null;
    for (const k of Object.values(JSON_INPUTS)) inp[k] = o[k] || null;
    if (o.expected) { o.expectedDoc = JSON.parse(fs.readFileSync(o.expected, 'utf8')); if (!o.expectedDoc || o.expectedDoc.format !== 'm66-bench-expected') throw usage('--expected: not an m66-bench-expected file'); }
    if (o.shardStatus) o.shardStatusDoc = shardStatus(o.shardStatus);
  } catch (e) { err('usage: ' + e.message + '\n'); return 2; }
  if (o.mergedDir) { fs.mkdirSync(o.mergedDir, { recursive: true }); for (const [flag, k] of Object.entries(INPUTS)) if (inp[k]) fs.writeFileSync(path.join(o.mergedDir, flag.slice(2) + '.jsonl'), inp[k].rows.map((x) => JSON.stringify(x)).join('\n') + (inp[k].rows.length ? '\n' : '')); }
  const rep = buildReport(inp, { engineB0: o.engineB0, engineB1: o.engineB1, title: o.title, expected: o.expectedDoc || null, shardStatus: o.shardStatusDoc || null });
  fs.writeFileSync(o.out, JSON.stringify(rep, null, 1) + '\n');
  if (o.md) fs.writeFileSync(o.md, renderMarkdown(rep));
  const line = (n, s) => (s ? n + ' ' + s.tally.total.produced + ' produced / ' + s.tally.total.qualityApproved + ' quality-approved / ' + s.tally.total.approximateAbstracted + ' abstracted / ' + s.tally.total.refused + ' refused / ' + s.tally.total.notRun + ' not run of ' + s.tally.total.decisions : n + ' NOT RUN');
  out('REPORT (targets shown, never passes): ' + [line('134 B0', rep.cov134.b0), line('134 B1', rep.cov134.b1), line('unseen B1', rep.unseen.b1)].join('; ') + (rep.expected.inputs.length ? '' : ' [' + NO_EXPECTED + ']') + (rep.complete === false ? ' [INCOMPLETE RUN: ' + rep.shards.incompleteSets.join(', ') + ']' : '') + '\n');
  return 0;
}

module.exports = Object.freeze({ TOOL, FORMAT, VERSION, TARGETS, TARGET_NOTE, STREETS, CLASSES, ABSENT, NO_EXPECTED, readRows, keyOf, classOf, d62Primary, tally, cellRow, setSummary, d62Summary, stabilitySummary, streetOfId, matrixSummary, matrixCompare, shardStatus, compare, buildReport, renderMarkdown, median, parseArgs, parseEngine, main });

if (require.main === module) process.exitCode = main(process.argv.slice(2));
