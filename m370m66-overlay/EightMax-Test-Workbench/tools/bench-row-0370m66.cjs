'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.6 (package B, design section 6 item 3): the PER-CELL BENCHMARK FIELDS that every row of the
 * benchmark tools carries (tools/solver-coverage-0370m65.cjs rows, tools/decisions62-0370m65.cjs entries; the unseen set runs through
 * solver-coverage). They are taken from the analysis result as it is; nothing is computed that the result does not hold.
 *
 *   settingsOf(opts, r)  the analysis options the tool passed (functions removed) and the request the analyzer normalised
 *                        (request.limits, budgets, evStages, hu, linked options): the settings of THIS cell, recorded per cell
 *   benchOf(r)           engine build and version, result and quality class, every check (status / measured / threshold), the EV policy
 *                        used, the two-stage decision, every EV run (role, judged, seed, samples requested / evaluated, half width,
 *                        threshold, status, wall seconds), fallback by action (frequency, fallback / current / average share, contribution),
 *                        node fallback and current shares, the continuation-fallback share (the frozen check's measured value)
 * Exports: FORMAT, settingsOf, benchOf. Pure (no process, no file). */
const FORMAT = 'eightmax-bench-row-m66';
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const r6 = (x) => (fin(x) ? Math.round(x * 1e6) / 1e6 : null);

/** A JSON copy of plain data (functions and undefined left out). */
function plain(v) { return v === undefined ? null : JSON.parse(JSON.stringify(v, (k, x) => (typeof x === 'function' ? undefined : x))); }

/** The settings of one cell: the options given to analyze() and the request the analyzer recorded. */
function settingsOf(opts, r) {
  const o = plain(opts || {}) || {}, req = r && isObj(r.request) ? r.request : {};
  delete o.tool;
  return { given: o, request: { limits: plain(req.limits), budgets: plain(req.budgets), evStages: plain(req.evStages), qualityGate: req.qualityGate === undefined ? null : req.qualityGate,
    hu: plain(req.hu), linked: plain(req.linked), payoff: req.payoff === undefined ? null : req.payoff, source: req.source === undefined ? null : req.source } };
}

/** The per-cell benchmark fields of a result (v1 or v2). Missing parts are null, never guessed. */
function benchOf(r) {
  const res = isObj(r) ? r : {}, q = isObj(res.coverage) && isObj(res.coverage.quality) ? res.coverage.quality : {};
  const checks = Array.isArray(q.checks) ? q.checks.map((c) => ({ id: c.id, status: c.status, measured: fin(c.measured) ? r6(c.measured) : typeof c.measured === 'boolean' ? c.measured : null, threshold: fin(c.threshold) ? r6(c.threshold) : null })) : [];
  const chk = (id) => checks.find((c) => c.id === id) || null;
  const ts = isObj(q.evTwoStage) ? q.evTwoStage : null, fba = isObj(q.fallbackByAction) ? q.fallbackByAction : null, cc = isObj(q.currentContinuation) ? q.currentContinuation : null;
  const solver = isObj(res.solver) ? res.solver : {};
  const ev = chk('ev-ci95'), cf = chk('continuation-fallback');
  return {
    format: FORMAT,
    engine: { build: solver.build || null, version: solver.version || null, programSha256: solver.programSha256 || null, kind: solver.kind || null },
    resultClass: res.resultClass || null, qualityClass: q.qualityClass || null, checks,
    evPolicy: isObj(q.evPolicy) ? { used: q.evPolicy.used || null, requested: q.evPolicy.requested || null, source: q.evPolicy.source || null } : null,
    evTwoStage: ts ? { decision: ts.decision || null, judged: ts.judged || null, firstSamples: fin(ts.firstSamples) ? ts.firstSamples : null, neededSamples: fin(ts.neededSamples) ? ts.neededSamples : null,
      cap: fin(ts.cap) ? ts.cap : null, capBy: ts.capBy || null, secondSamples: fin(ts.secondSamples) ? ts.secondSamples : null, pooled: ts.pooled === undefined ? null : ts.pooled } : null,
    evRuns: Array.isArray(q.evRuns) ? q.evRuns.map((x) => ({ role: x.role || null, judged: x.judged === true, seed: fin(x.seed) ? x.seed : null, policy: x.policy || null, samplesRequested: fin(x.samplesRequested) ? x.samplesRequested : null,
      samplesEvaluated: fin(x.samplesEvaluated) ? x.samplesEvaluated : null, status: x.status || null, ok: x.ok === true, halfWidthBB: r6(x.halfWidthBB), thresholdBB: r6(x.thresholdBB), evCi95: x.evCi95 || null,
      wallSeconds: fin(x.wallMs) ? Math.round(x.wallMs / 10) / 100 : null })) : [],
    evCi95: ev ? { status: ev.status, halfWidthBB: ev.measured, thresholdBB: ev.threshold } : null,
    continuationFallback: cf ? { status: cf.status, measured: cf.measured, threshold: cf.threshold } : null,
    fallbackByAction: fba ? { available: fba.available === true, notApplicable: fba.notApplicable === true, policy: fba.policy || null, evRun: fba.evRun || null,
      nodeFallbackShare: r6(fba.nodeFallbackShare), nodeCurrentShare: r6(fba.nodeCurrentShare), maxActionFallbackShare: r6(fba.maxActionFallbackShare), maxActionCurrentShare: r6(fba.maxActionCurrentShare),
      actions: (fba.actions || []).map((a) => ({ id: a.id, frequency: r6(a.frequency), fallbackShare: r6(a.fallbackShare), currentShare: r6(a.currentShare), averageShare: r6(a.averageShare),
        averageShareSource: a.averageShareSource === 'engine' || a.averageShareSource === null || a.averageShareSource === undefined ? a.averageShareSource || null : 'derived', contribution: r6(a.contribution) })) } : null,
    currentContinuation: cc ? { maxActionCurrentShare: r6(cc.maxActionCurrentShare), nodeCurrentShare: r6(cc.nodeCurrentShare), gating: false } : null,
    gtoClaim: res.gtoClaim === undefined ? null : res.gtoClaim, accuracyVerified: res.accuracyVerified === undefined ? null : res.accuracyVerified };
}

module.exports = Object.freeze({ FORMAT, settingsOf, benchOf, plain });
