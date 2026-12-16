/* EightMax Test Workbench 0.37.0 Milestone 6.5 (package U): REPORT HELPERS of the Solver Analysis panel (pure; Node and the browser).
 *
 * No I/O, no network, no timers: every function takes analysis results (src/solver-analysis-result.js, version 1 or 2) and the job
 * views of analysis/service-0370m65.cjs, and returns plain data or text. Used by the 6.5 section of the panel
 * (src/solver-analysis-ui-0370m65.js) and by the service (report export), so the browser and Node show the same figures.
 *   strategySource(result, ctx)    -> {kind, text, detail}: native-calculation | precomputed-chart | store-hit | saved-result | imported | approximation | none
 *   limitations(result, ctx)       -> {assumptions[], refusals[{code, message}], notRun[]}: everything the result does NOT establish
 *   evInterval(action)             -> [lo, hi] | null: the 95 % interval of an EV from the engine's standard error (normal approximation)
 *   stageRows(result)              -> one row per linked stage (street, route, budget, deals, time, memory, rows, ranges, store)
 *   compareResults(a, b, labels)   -> side by side figures of two results of the SAME decision and every difference found
 *   buildReport(parts)             -> the complete report document {format eightmax-workbench-analysis-report, version 1, ...}
 *   reportHtml(report)             -> one self-contained HTML page (inline CSS, no script, no external asset, no link)
 *   abstractionRows(result)        -> 0.37.0 Milestone 6.6 (package H): every size-list mapping and attempt of an ABSTRACTED heads-up tree
 *   timeLimitRows(result)          -> 0.37.0 Milestone 6.6 (package H): the DCFR time limit of every heads-up stage (model, safety, clamp)
 *   0.37.0 Milestone 6.6 (package U): the report also carries the active solver and how it was chosen, which EV run was judged, the
 *   convergence summary (heads-up exploitability, value stability), the measured rates per stage and the plain-language explanation of
 *   every code of the result (src/solver-explain-0370m66.js, src/solver-analysis-view-0370m66.js); the HTML page shows them
 * Nothing here claims game-theory-optimal play: every report carries gtoClaim false and accuracyVerified false. */
(function (root, factory) {
  // 0.37.0 Milestone 6.6 (package U): the explanation table and the view helpers (pure modules, loaded before this one)
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./solver-explain-0370m66.js'), require('./solver-analysis-view-0370m66.js'));
  else root.WorkbenchSolverAnalysisReport65 = factory(root.WorkbenchSolverExplain66, root.WorkbenchSolverAnalysisView66);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (X, V) {
  'use strict';

  const REPORT_FORMAT = 'eightmax-workbench-analysis-report', REPORT_VERSION = 1, WORKBENCH = '0.37.0-m6.6';   // 0.37.0 Milestone 6.6 (was '0.37.0-m6.5'; the report format is unchanged)
  const Z95 = 1.959963984540054;   // two-sided 95 % normal quantile
  const SOURCE_KINDS = Object.freeze(['native-calculation', 'precomputed-chart', 'store-hit', 'saved-result', 'imported', 'approximation', 'none']);
  const SOURCE_TEXT = Object.freeze({ 'native-calculation': 'native calculation', 'precomputed-chart': 'precomputed chart', 'store-hit': 'store hit',
    'saved-result': 'saved result', imported: 'imported', approximation: 'APPROXIMATION', none: 'no strategy' });
  const ROUTE_TEXT = Object.freeze({ 'preflop-mccfr': 'MCCFR (preflop root)', 'mw-mccfr-postflop': 'MCCFR (postflop root, multiway)', 'hu-dcfr': 'DCFR (heads-up postflop)' });
  const HONESTY = 'Offline analysis of a recorded hand. These are the solver\'s numbers for its own model at the stated budget: no claim of game-theory-optimal play (gtoClaim false), accuracy not verified (accuracyVerified false). Nothing is sent to a table.';
  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const fin = (v) => typeof v === 'number' && Number.isFinite(v);
  const arr = (v) => (Array.isArray(v) ? v : []);

  // ------------------------------------------------------------------------------------------------------------ formatting
  function fmtNum(x, d) { if (!fin(x)) return '-'; const s = x.toFixed(d === undefined ? 3 : d); return s === '-0.000' || s === '-0.0' || s === '-0' ? s.slice(1) : s; }
  const pct = (f, d) => (fin(f) ? (f * 100).toFixed(d === undefined ? 2 : d) + ' %' : '-');
  const int = (x) => (fin(x) ? String(Math.round(x)).replace(/\B(?=(\d{3})+(?!\d))/g, ',') : '-');
  const short = (h) => (typeof h === 'string' && h.length > 16 ? h.slice(0, 12) + '...' : h || '-');
  function textOf(v) { try { return typeof v === 'string' ? v : JSON.stringify(v); } catch (e) { return String(v); } }

  // ------------------------------------------------------------------------------------------------------------ result facts
  const stagesOf = (r) => (isObj(r) && isObj(r.linked) ? arr(r.linked.stages) : []);
  const engineOf = (r) => {
    const s = isObj(r) && isObj(r.solver) ? r.solver : {};
    return { engineId: s.engineId || null, version: s.version || null, build: s.build || null, label: s.label || null, identityVerified: s.identityVerified === true, devOverride: s.devOverride === true };
  };
  /** The deal budget of each stage (linked) or the 6.4 deals. */
  function budgetsOf(r) {
    const st = stagesOf(r);
    if (st.length) return st.map((s) => ({ stage: s.index, street: s.street, route: s.route, budget: fin(s.budget) ? s.budget : null, deals: fin(s.trainingDeals) ? s.trainingDeals : fin(s.deals) ? s.deals : null }));
    const lim = isObj(r) && isObj(r.request) && isObj(r.request.limits) ? r.request.limits : {};
    return fin(lim.deals) ? [{ stage: 0, street: isObj(r.input) && isObj(r.input.decisionPoint) ? r.input.decisionPoint.street : null, route: r.route || null, budget: lim.deals, deals: isObj(r.resources) && fin(r.resources.trainingDeals) ? r.resources.trainingDeals : null }] : [];
  }
  const warningsOf = (r) => (isObj(r) && isObj(r.coverage) ? arr(r.coverage.warnings) : []);

  /** The strategy source shown with a result. ctx: {origin:'job'|'file'|'saved', job:{trainings:[{key, how}]}, saved:{storeKeys:[...], storeChecks:[{key, ok, code}]}}.
   *  A saved result (a JSON file in <data dir>/analysis-results) is a 'store hit' only when it kept strategy-store states and every one of
   *  them was found present and intact when it was loaded; otherwise it is a 'saved result' with the reason. */
  function strategySource(result, ctx) {
    const c = isObj(ctx) ? ctx : {}, r = isObj(result) ? result : {}, kind = isObj(r.source) ? r.source.kind : 'none';
    const status = isObj(r.coverage) ? r.coverage.status : null;
    if (kind === 'precomputed-strategy') return { kind: 'precomputed-chart', text: 'precomputed chart' + (c.origin === 'file' ? ' (result imported from a file)' : ''), detail: { label: r.source.label } };
    if (kind === 'approximation') return { kind: 'approximation', text: 'APPROXIMATION (a nearby chart situation, every mapping listed)', detail: { label: r.source.label } };
    if (kind !== 'native-calculation') return { kind: 'none', text: 'no strategy (' + (status === 'unsupported' ? 'unsupported' : status === 'insufficiently-trained' ? 'insufficiently trained' : 'error') + ')', detail: { label: r.source ? r.source.label : null } };
    const stores = stagesOf(r).map((s) => (isObj(s.measurements) && isObj(s.measurements.store) ? s.measurements.store : null)).filter(Boolean);
    const trainings = isObj(c.job) ? arr(c.job.trainings) : [];
    const trainedNow = trainings.filter((t) => t.how === 'trained' || t.how === 'resumed' || t.how === 'continued');
    const importedEntries = stores.filter((s) => s.origin === 'imported').length + trainings.filter((t) => t.how === 'store-imported').length;
    const cacheHit = warningsOf(r).some((w) => w && w.code === 'cache-hit') || (isObj(r.source.detail) && r.source.detail.cacheHit === true);
    const detail = { label: r.source.label, stagesTrainedInThisJob: trainedNow.length, storeEntries: stores.length, importedEntries, origin: c.origin || null };
    if (c.origin === 'saved') {
      const sv = isObj(c.saved) ? c.saved : {}, keys = arr(sv.storeKeys), checks = arr(sv.storeChecks);
      const okKeys = keys.filter((k) => checks.some((x) => isObj(x) && x.key === k && x.ok === true));
      detail.storeKeys = keys.length; detail.storeStatesIntact = okKeys.length;
      if (keys.length && okKeys.length === keys.length) return { kind: 'store-hit', text: 'store hit: a saved result whose ' + keys.length + ' strategy-store state(s) are present and intact (SHA-256 checked when loaded; a native calculation of an earlier run; nothing calculated now)', detail };
      const bad = checks.filter((x) => isObj(x) && x.ok !== true).map((x) => short(x.key) + ' ' + (x.code || 'failed'));
      const why = !keys.length ? 'it kept no strategy-store state (scratch store)' : !checks.length ? 'its ' + keys.length + ' strategy-store state(s) were not checked' : (keys.length - okKeys.length) + ' of its ' + keys.length + ' strategy-store state(s) missing or failed' + (bad.length ? ' (' + bad.join(', ') + ')' : '');
      return { kind: 'saved-result', text: 'saved result: loaded from the saved results (<data dir>/analysis-results), not from the strategy store - ' + why + '; a native calculation of an earlier run; nothing calculated now', detail };
    }
    if (c.origin === 'file') return { kind: 'imported', text: 'imported (a saved result file; ' + (stores.length || cacheHit ? 'its states came from a store / cache' : 'native calculation when it was made') + ')', detail };
    if (trainedNow.length) return { kind: 'native-calculation', text: 'native calculation (' + trainedNow.length + ' training' + (trainedNow.length === 1 ? '' : 's') + ' in this job' + (trainings.length > trainedNow.length ? ', ' + (trainings.length - trainedNow.length) + ' state(s) from the strategy store' : '') + ')', detail };
    if (importedEntries) return { kind: 'imported', text: 'imported (states from an imported strategy-store bundle)', detail };
    const hits = stores.filter((s) => s.hit === 'exact').length;
    if ((stores.length && hits === stores.length) || (trainings.length && trainings.every((t) => t.how === 'store-hit')) || cacheHit) return { kind: 'store-hit', text: 'store hit (trained states reused from the strategy store; nothing trained now)', detail };
    return { kind: 'native-calculation', text: 'native calculation', detail };
  }

  /** The 95 % interval of an action EV from the engine's standard error (normal approximation), or null. */
  function evInterval(a) { return isObj(a) && fin(a.evBB) && fin(a.evStdErr) ? [a.evBB - Z95 * a.evStdErr, a.evBB + Z95 * a.evStdErr] : null; }
  // 0.37.0 Milestone 6.6 (package Q, design 3.2 items 1, 2 and 4): the rows shown by the report and the panel (one definition for both)
  const FBA_HEAD = Object.freeze(['Action', 'Frequency', 'Fallback share', 'Current-strategy share', 'Average-only share', 'Contribution (frequency x fallback)']);
  /** Fallback by action of a result (coverage.quality.fallbackByAction): {available, text, head, rows}. */
  function fallbackByActionRows(r) {
    const q = isObj(r) && isObj(r.coverage) && isObj(r.coverage.quality) ? r.coverage.quality : {}, f = isObj(q.fallbackByAction) ? q.fallbackByAction : null;
    if (!f) return { available: false, text: 'Fallback by action: not recorded (a result made before 0.37.0 Milestone 6.6)', head: FBA_HEAD, rows: [] };
    if (!f.available) return { available: false, text: 'Fallback by action: ' + (f.reason || 'not available'), head: FBA_HEAD, rows: [] };
    const rows = arr(f.actions).map((a) => [a.label || a.id, pct(a.frequency), pct(a.fallbackShare), pct(a.currentShare), pct(a.averageShare) + (a.averageShareSource && a.averageShareSource !== 'engine' ? ' (derived)' : ''), pct(a.contribution)]);
    const text = 'EV policy ' + f.policy + ' (EV run: ' + (f.evRun || 'first') + '). Largest action fallback share ' + pct(f.maxActionFallbackShare) + ' (the continuation-fallback check, threshold 25 %); hero fallback share at this node ' + pct(f.nodeFallbackShare)
      + '; largest current-strategy share ' + pct(f.maxActionCurrentShare) + ' (reported, not a gate).'
      + (f.policy === 'averageThenCurrent' ? ' Under averageThenCurrent a row with no positive average sum but trained regrets is a current-strategy row, not a fallback: the fallback share measures a smaller set than under policy average and is not comparable with 0.37.0 Milestone 6.5 figures.' : '');
    return { available: true, text, head: FBA_HEAD, rows, policy: f.policy };
  }
  const EVR_HEAD = Object.freeze(['Run', 'Judged', 'Samples', 'Seed', 'Policy', 'Status', '95 % half width (bb)', 'Threshold (bb)', 'ev-ci95', 'Largest fallback share', 'Time (s)']);
  /** The EV runs of a two-stage EV (coverage.quality.evRuns / evTwoStage): {available, text, head, rows}. */
  function evRunRows(r) {
    const q = isObj(r) && isObj(r.coverage) && isObj(r.coverage.quality) ? r.coverage.quality : {}, ts = isObj(q.evTwoStage) ? q.evTwoStage : null, runs = arr(q.evRuns);
    const pol = isObj(q.evPolicy) ? 'EV policy ' + q.evPolicy.used + ' - ' + (q.evPolicy.label || '') : null;
    if (!ts) return { available: false, text: (pol ? pol + '. ' : '') + 'Two-stage EV: not used for this result (one EV run, as in 6.5).', head: EVR_HEAD, rows: [] };
    const rows = runs.map((x) => [x.role, x.judged ? 'yes' : 'no', int(x.samplesRequested), x.seed, x.policy || '-', x.ok ? x.status : 'failed (' + (x.code || '?') + ')', fmtNum(x.halfWidthBB, 4), fmtNum(x.thresholdBB, 4), x.evCi95 || '-', pct(x.maxActionFallbackShare), fin(x.wallMs) ? (x.wallMs / 1000).toFixed(2) : '-']);
    const text = (pol ? pol + '. ' : '') + 'Two-stage EV: ' + (ts.decisionText || ts.decision) + (fin(ts.neededSamples) ? '. Samples needed ' + int(ts.neededSamples) + ' (' + ts.formula + ')' : '') + (fin(ts.cap) ? ', cap ' + int(ts.cap) + (ts.capBy ? ' (' + ts.capBy + ')' : '') : '')
      + '. Engine maximum ' + int(ts.engineMaxSamples) + ' (' + ts.engineMaxSamplesSource + '); time budget ' + (fin(ts.timeBudgetMs) ? (ts.timeBudgetMs / 1000) + ' s' : '-') + '. The runs are never pooled.';
    return { available: true, text, head: EVR_HEAD, rows, decision: ts.decision };
  }

  // 0.37.0 Milestone 6.6 (package H, design 4 items 4 and 6): the abstraction of a heads-up tree and the DCFR time limit, for the report
  // and the panel (one definition for both). An abstracted result is never shown as an exact-tree result.
  const ABS_HEAD = Object.freeze(['Stage', 'Street', 'Scope', 'Level', 'Street / side / list', 'Exact sizes', 'Abstracted sizes', 'Removed (mapped to nothing)']);
  /** {abstracted, text, head, rows, attempts}: every size-list mapping of every abstracted stage (linked.stages[i].abstraction). */
  function abstractionRows(r) {
    const A = isObj(r) && isObj(r.linked) && isObj(r.linked.abstraction) ? r.linked.abstraction : null;
    if (!A) return { abstracted: false, text: 'Abstraction: none (every heads-up tree was the exact tree; the settings abstractUpstreamWhenOverMemory / abstractLaterStreetsWhenOverMemory are off by default).', head: ABS_HEAD, rows: [], attempts: [] };
    const rows = [], attempts = [];
    for (const s of stagesOf(r)) {
      const a = isObj(s.abstraction) ? s.abstraction : null; if (!a) continue;
      for (const x of arr(a.attempts)) attempts.push([s.index, s.street, x.level, fin(x.estimateMiB) ? x.estimateMiB + ' MiB' : x.translated === false ? 'not translated (' + (x.code || '?') + ')' : '-', x.fits ? 'fits' : 'does not fit', fin(a.memoryLimitMiB) ? a.memoryLimitMiB + ' MiB' : '-']);
      if (!a.applied || !isObj(a.mappings)) continue;
      for (const l of arr(a.mappings.sizeLists).filter((x) => x.changed)) rows.push([s.index, s.street, a.scope, a.level, l.street + ' / ' + l.side + ' / ' + l.which, l.exact || '(none)', l.abstracted || '(none)', arr(l.removed).map((x) => x.size).join(', ') || '-']);
      if (isObj(a.mappings.maxBets) && a.mappings.maxBets.exact !== a.mappings.maxBets.abstracted) rows.push([s.index, s.street, a.scope, a.level, 'raise cap (bets per street)', a.mappings.maxBets.exact, a.mappings.maxBets.abstracted, '-']);
    }
    const text = A.applied ? 'ABSTRACTED heads-up tree (result class approximate-abstracted; opt-in setting ' + Object.keys(A.settings || {}).filter((k) => A.settings[k] === true).join(', ') + '): '
      + arr(A.stages).map((x) => x.label).join('; ') + '. Every recorded action stays at its exact amount; the sizes removed do not exist in the abstracted tree. The quality checks are computed as for any result. Counted SEPARATELY from exact-tree results in every coverage table.'
      : 'Abstraction was tried but no level fitted the memory: the exact tree was sent and refused (no smaller tree was substituted).';
    return { abstracted: A.applied === true, text, head: ABS_HEAD, rows, attempts };
  }
  const TL_HEAD = Object.freeze(['Stage', 'Street', 'Mode', 'Limit (s)', 'Predicted (s)', 'Safety', 'Floor / ceiling (s)', 'Clamped', 'Charged to the analysis limit', 'Basis']);
  /** The DCFR time limit of every heads-up stage (linked.stages[i].timeLimit): {available, text, head, rows}. */
  function timeLimitRows(r) {
    const rows = stagesOf(r).filter((s) => isObj(s.timeLimit)).map((s) => { const t = s.timeLimit, m = isObj(s.measurements) && isObj(s.measurements.timeLimitApplied) ? s.measurements.timeLimitApplied : {};
      return [s.index, s.street, t.mode, fin(m.timeoutMs) ? fmtNum(m.timeoutMs / 1000, 0) : fmtNum(t.seconds, 0), isObj(t.predicted) ? fmtNum(t.predicted.seconds, 1) : '-', t.mode === 'fixed' ? '-' : t.safety, t.floorSeconds + ' / ' + t.ceilingSeconds, t.clamped || '-', m.chargedToAnalysisLimit === true ? 'yes (cap)' : 'no (exempt)', t.basis + (m.limitedBy ? '; cut to ' + m.limitedBy : '')]; });
    return { available: rows.length > 0, text: rows.length ? 'Heads-up DCFR time limit: the measured time model (analysis/hu-time-model-0370m66.json) x safety, between the floor and the ceiling (0.37.0 Milestone 6.6; was a fixed 3,600 s).' : 'Heads-up DCFR time limit: no heads-up DCFR stage (or a result made before 0.37.0 Milestone 6.6).', head: TL_HEAD, rows };
  }

  /** What the result does not establish. ctx: {convergence:{checks}, verification:{checks}, gpu:{used:false, text}, notRun:[text]}. */
  function limitations(result, ctx) {
    const c = isObj(ctx) ? ctx : {}, r = isObj(result) ? result : {};
    const assumptions = [], seen = new Set(), add = (t) => { const s = String(t); if (!seen.has(s)) { seen.add(s); assumptions.push(s); } };
    for (const w of warningsOf(r)) if (w && (w.code === 'model-assumption' || w.code === 'abstracted-tree')) add(w.message);   // package H: an abstracted tree is an assumption
    for (const s of stagesOf(r)) for (const a of arr(s.assumptions)) add('stage ' + s.index + ' (' + s.street + '): ' + a);
    const det = isObj(r.source) && isObj(r.source.detail) ? r.source.detail : {};
    if (isObj(det.model) && Array.isArray(det.model.assumptions)) for (const a of det.model.assumptions) add(a);
    const refusals = arr(r.errors).filter(isObj).map((e) => ({ code: String(e.code || 'error'), message: String(e.message || '') }));
    if (det.code && !refusals.some((x) => x.code === det.code)) refusals.push({ code: String(det.code), message: String(det.reason || '') });
    const notRun = [];
    const conv = isObj(c.convergence) ? arr(c.convergence.checks) : [];
    for (const k of conv) if (k && k.status === 'NOT RUN') notRun.push('quality check ' + k.id + ': NOT RUN - ' + (k.detail || ''));
    if (!conv.length) notRun.push(isObj(c.convergence) && isObj(c.convergence.classification) ? 'quality checks (analysis/quality.cjs): none applies - the result has no strategy (class ' + c.convergence.classification.resultClass + ')'
      : 'quality checks (analysis/quality.cjs): NOT RUN for this result (computed by the service for its own jobs)');
    const ver = isObj(c.verification) ? arr(c.verification.checks) : [];
    for (const k of ver) if (k && k.notCheckable) notRun.push('verification: ' + k.name + ' - ' + (k.detail || 'not checkable here'));
    if (isObj(c.gpu) && c.gpu.used === false) notRun.push('GPU: not used (' + (c.gpu.text || 'the calculation is CPU-only') + ')');
    for (const t of arr(c.notRun)) notRun.push(String(t));
    return { assumptions, refusals, notRun };
  }

  /** One row per linked stage (or the single 6.4 calculation). */
  function stageRows(result) {
    const r = isObj(result) ? result : {}, st = stagesOf(r);
    if (!st.length) {
      const rs = isObj(r.resources) ? r.resources : {}, rp = isObj(r.reproducibility) ? r.reproducibility : {}, tm = isObj(r.timing) ? r.timing : {};
      if (!(isObj(r.source) && r.source.kind === 'native-calculation')) return [];
      return [{ index: 0, street: isObj(r.input) && isObj(r.input.decisionPoint) ? r.input.decisionPoint.street : '-', route: r.route || 'preflop-mccfr', routeText: ROUTE_TEXT[r.route || 'preflop-mccfr'], budget: isObj(r.request) && isObj(r.request.limits) ? r.request.limits.deals : null,
        deals: rs.trainingDeals, trainMs: tm.trainMs, peakRssMiB: rs.peakRssMiB, rows: rs.rows, tableMiB: rs.tableMiB, threadsRequested: rs.threadsRequested, threadsUsed: rs.threadsUsed, specSha256: rp.specSha256, stateSha256: rp.stateSha256,
        rangeFallback: null, store: isObj(r.source.detail) && r.source.detail.cacheHit ? 'cache hit' : null, exploitabilityPct: null, final: true }];
    }
    return st.map((s) => {
      const m = isObj(s.measurements) ? s.measurements : {}, sh = isObj(s.rangeFallbackShare) ? s.rangeFallbackShare : null;
      return { index: s.index, street: s.street, route: s.route, routeText: ROUTE_TEXT[s.route] || s.route, budget: s.budget, deals: fin(s.trainingDeals) ? s.trainingDeals : s.deals, iterations: s.iterations,
        trainMs: fin(m.trainMs) ? m.trainMs : fin(m.solveMs) ? m.solveMs : null, peakRssMiB: m.peakRssMiB, rows: s.rows, tableMiB: s.tableMiB, threadsRequested: m.threadsRequested, threadsUsed: m.threadsUsed, specSha256: s.specSha256 || s.cfgSha256 || null,
        stateSha256: s.stateSha256 || s.solutionSha256 || null, rangeFallback: sh, rangeFallbackMax: s.rangeFallbackMaxShare, rangeMasses: s.rangeMasses || null, rangesMethod: s.rangesMethod || null,
        store: isObj(m.store) ? m.store.hit + (m.store.origin ? ' (' + m.store.origin + ')' : '') : null, storeKey: isObj(m.store) ? m.store.key : null,
        exploitabilityPct: fin(s.exploitabilityPct) ? s.exploitabilityPct : null, targetReached: s.targetReached === undefined ? null : s.targetReached, heroRow: s.heroRow || null, final: s.final === true,
        abstraction: isObj(s.abstraction) && s.abstraction.applied ? s.abstraction.level : null, timeLimitSeconds: isObj(s.timeLimit) && fin(s.timeLimit.seconds) ? s.timeLimit.seconds : null };   // package H
    });
  }

  // ------------------------------------------------------------------------------------------------------------ compare
  function sideOf(r, label) {
    const e = engineOf(r), q = isObj(r.coverage) && isObj(r.coverage.quality) ? r.coverage.quality : {};
    return { label: label || null, engine: e, route: r.route || (r.version === 1 ? 'preflop-mccfr' : null), rootStreet: r.rootStreet || (r.version === 1 ? 'preflop' : null), resultClass: r.resultClass || null,
      sourceKind: isObj(r.source) ? r.source.kind : null, sourceLabel: isObj(r.source) ? r.source.label : null, status: isObj(r.coverage) ? r.coverage.status : null, budgets: budgetsOf(r),
      stateSha256s: stagesOf(r).length ? stagesOf(r).map((s) => s.stateSha256 || null) : [isObj(r.reproducibility) ? r.reproducibility.stateSha256 || null : null],
      specSha256s: stagesOf(r).length ? stagesOf(r).map((s) => s.specSha256 || null) : [isObj(r.reproducibility) ? r.reproducibility.specSha256 || null : null],
      totalMs: isObj(r.timing) ? r.timing.totalMs : null, influence: q.influence || null, maxFallbackShare: fin(q.maxFallbackShare) ? q.maxFallbackShare : null, evStatus: q.evStatus || null,
      // 0.37.0 Milestone 6.6 (package U): the EV run judged, the EV policy, the true fallback share by action, abstraction and heads-up exploitability
      evJudged: V ? V.evJudged(r).judged : null, evPolicy: isObj(q.evPolicy) ? q.evPolicy.used || null : null,
      maxActionFallbackShare: isObj(q.fallbackByAction) && fin(q.fallbackByAction.maxActionFallbackShare) ? q.fallbackByAction.maxActionFallbackShare : null,
      abstracted: isObj(r.linked) && isObj(r.linked.abstraction) ? r.linked.abstraction.applied === true : false,
      huExploitabilityPct: (() => { const h = stagesOf(r).find((s) => s.final && s.route === 'hu-dcfr'); return h && fin(h.exploitabilityPct) ? h.exploitabilityPct : null; })() };
  }
  /** Side by side figures of two results of the same decision and every difference. Never throws. */
  function compareResults(a, b, labels) {
    const L = arr(labels), out = { ok: false, sameDecision: false, decision: null, sides: [], actions: [], differences: [], maxFreqDiff: null, maxEvDiff: null, statesIdentical: null, specsIdentical: null, problems: [] };
    if (!isObj(a) || !isObj(b)) { out.problems.push('two results are needed'); return out; }
    const ka = isObj(a.input) ? [a.input.recordKey, a.input.actionIndex] : [null, null], kb = isObj(b.input) ? [b.input.recordKey, b.input.actionIndex] : [null, null];
    out.sameDecision = ka[0] !== null && ka[0] === kb[0] && ka[1] === kb[1];
    out.decision = { recordKey: ka[0], actionIndex: ka[1], otherRecordKey: kb[0], otherActionIndex: kb[1] };
    if (!out.sameDecision) out.problems.push('the two results are not of the same decision (' + ka.join(' action ') + ' vs ' + kb.join(' action ') + ')');
    const sa = sideOf(a, L[0] || 'A'), sb = sideOf(b, L[1] || 'B'); out.sides = [sa, sb];
    const D = (what, x, y) => { if (textOf(x) !== textOf(y)) out.differences.push({ what, a: x, b: y }); };
    D('engine', sa.engine.engineId + ' ' + sa.engine.version + ' build ' + sa.engine.build, sb.engine.engineId + ' ' + sb.engine.version + ' build ' + sb.engine.build);
    D('route', sa.route, sb.route); D('root street', sa.rootStreet, sb.rootStreet); D('result class', sa.resultClass, sb.resultClass); D('strategy source', sa.sourceKind, sb.sourceKind);
    D('budgets (deals per stage)', sa.budgets.map((x) => x.street + ' ' + x.budget), sb.budgets.map((x) => x.street + ' ' + x.budget));
    out.specsIdentical = sa.specSha256s.length === sb.specSha256s.length && sa.specSha256s.every((h, i) => h && h === sb.specSha256s[i]);
    out.statesIdentical = sa.stateSha256s.length === sb.stateSha256s.length && sa.stateSha256s.every((h, i) => h && h === sb.stateSha256s[i]);
    D('spec SHA-256 per stage', sa.specSha256s.map(short), sb.specSha256s.map(short)); D('state SHA-256 per stage', sa.stateSha256s.map(short), sb.stateSha256s.map(short));
    D('EV fallback influence', sa.influence, sb.influence);
    D('EV run judged', sa.evJudged, sb.evJudged); D('EV policy', sa.evPolicy, sb.evPolicy); D('abstracted tree', sa.abstracted, sb.abstracted);   // 0.37.0 Milestone 6.6 (package U)
    const acts = (r) => (Array.isArray(r.actions) && r.actions.length ? r.actions : isObj(r.source) && isObj(r.source.detail) && isObj(r.source.detail.withheld) ? arr(r.source.detail.withheld.actions) : []);
    const A = acts(a), B = acts(b), ids = [...new Set(A.map((x) => x.id).concat(B.map((x) => x.id)))];
    let mf = null, me = null;
    for (const id of ids) {
      const x = A.find((y) => y.id === id) || null, y = B.find((z) => z.id === id) || null;
      const fd = x && y && fin(x.frequency) && fin(y.frequency) ? y.frequency - x.frequency : null, ed = x && y && fin(x.evBB) && fin(y.evBB) ? y.evBB - x.evBB : null;
      const ia = evInterval(x), ib = evInterval(y), overlap = ia && ib ? ia[0] <= ib[1] && ib[0] <= ia[1] : null;
      if (fin(fd)) mf = mf === null ? Math.abs(fd) : Math.max(mf, Math.abs(fd)); if (fin(ed)) me = me === null ? Math.abs(ed) : Math.max(me, Math.abs(ed));
      out.actions.push({ id, label: (x || y).label || id, inA: !!x, inB: !!y, freqA: x ? x.frequency : null, freqB: y ? y.frequency : null, freqDiff: fd, evA: x ? x.evBB : null, evB: y ? y.evBB : null, evDiff: ed,
        ciA: ia, ciB: ib, intervalsOverlap: overlap, withheldA: !(Array.isArray(a.actions) && a.actions.length), withheldB: !(Array.isArray(b.actions) && b.actions.length) });
      if (!x || !y) out.differences.push({ what: 'action ' + id, a: x ? 'present' : 'absent', b: y ? 'present' : 'absent' });
    }
    out.maxFreqDiff = mf; out.maxEvDiff = me;
    if (fin(mf) && mf > 0) out.differences.push({ what: 'largest action frequency difference', a: null, b: pct(mf) });
    if (fin(me) && me > 0) out.differences.push({ what: 'largest action EV difference (bb)', a: null, b: fmtNum(me, 4) });
    out.ok = out.sameDecision;
    return out;
  }

  // ------------------------------------------------------------------------------------------------------------ report
  /** The complete report document. parts: {result, job, convergence, verification, hardware, engines, compare, strategySource, limitations, origin, saved, createdAt, tool}. */
  function buildReport(parts) {
    const p = isObj(parts) ? parts : {}, r = isObj(p.result) ? p.result : null;
    const src = p.strategySource || (r ? strategySource(r, { origin: p.origin, job: p.job, saved: p.saved }) : null);
    const lim = p.limitations || (r ? limitations(r, { convergence: p.convergence, verification: p.verification, gpu: p.gpu, notRun: p.notRun }) : null);
    return { format: REPORT_FORMAT, version: REPORT_VERSION, createdBy: { workbench: WORKBENCH, tool: p.tool || 'src/solver-analysis-report-0370m65.js' }, createdAt: p.createdAt || null,
      decision: r && isObj(r.input) ? { recordKey: r.input.recordKey, recordSha256: r.input.recordSha256, actionIndex: r.input.actionIndex, decisionPoint: r.input.decisionPoint || null } : p.compare ? p.compare.decision : null,
      engine: r ? engineOf(r) : null, engines: p.engines || null, hardware: p.hardware || null, gpu: p.gpu || null, job: p.job || null, strategySource: src, stages: r ? stageRows(r) : [],
      convergence: p.convergence || null, verification: p.verification || null, limitations: lim, compare: p.compare || null, result: r, results: arr(p.results),
      // 0.37.0 Milestone 6.6 (package U): additive fields (the report format version stays 1)
      engineInEffect: p.engineInEffect || null, evJudged: r && V ? V.evJudged(r) : null, convergenceSummary: r && V ? { head: V.CONV_HEAD, rows: V.convergenceRows(r, p.convergence) } : null,
      stageRates: r && V ? { head: V.RATE_HEAD, rows: V.stageRates(r, isObj(p.job) ? p.job.trainings : null) } : null,
      explanations: V ? V.explanationRows(r, p.convergence, lim ? lim.refusals.map((x) => ({ code: x.code, where: 'refusal / error', message: x.message })) : []) : null,
      honesty: HONESTY, gtoClaim: false, accuracyVerified: false };
  }

  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (s) => String(s === undefined || s === null ? '-' : s).replace(/[&<>"']/g, (c) => ESC[c]);
  function htmlTable(head, rows) {
    return '<table><tr>' + head.map((h) => '<th>' + esc(h) + '</th>').join('') + '</tr>' + rows.map((r) => '<tr>' + r.map((x) => '<td>' + esc(x) + '</td>').join('') + '</tr>').join('') + '</table>';
  }
  const kvTable = (rows) => '<table>' + rows.map(([k, v]) => '<tr><th>' + esc(k) + '</th><td>' + esc(v) + '</td></tr>').join('') + '</table>';
  function actionsHtml(r) {
    const acts = Array.isArray(r.actions) ? r.actions : [];
    if (!acts.length) return '<p>No action frequencies: ' + esc(isObj(r.coverage) ? r.coverage.status : 'none') + ' (no recommendation is shown).</p>';
    return htmlTable(['Action', 'Frequency', 'EV (bb)', 'Std error', '95 % interval (bb)', 'EV status', 'Fallback share'], acts.map((a) => { const ci = evInterval(a); return [a.label || a.id, pct(a.frequency), fmtNum(a.evBB, 4), fmtNum(a.evStdErr, 5), ci ? fmtNum(ci[0], 4) + ' .. ' + fmtNum(ci[1], 4) : '-', a.evStatus || '-', fin(a.fallbackShare) ? pct(a.fallbackShare) : '-']; }));
  }
  /** One self-contained HTML page for a report (inline CSS only; no script, no image, no link, no external asset). */
  function reportHtml(report) {
    const rp = isObj(report) ? report : {}, r = isObj(rp.result) ? rp.result : null, parts = [];
    parts.push('<h1>EightMax Workbench analysis report</h1>');
    parts.push('<p class="banner">' + esc(rp.honesty || HONESTY) + '</p>');
    const d = rp.decision || {};
    parts.push('<h2>Decision</h2>' + kvTable([['Record key', d.recordKey], ['Record SHA-256', d.recordSha256], ['Action index', d.actionIndex], ['Street', isObj(d.decisionPoint) ? d.decisionPoint.street : null],
      ['Hero', isObj(d.decisionPoint) && isObj(d.decisionPoint.hero) ? d.decisionPoint.hero.position + ' ' + arr(d.decisionPoint.hero.cards).join('') : null], ['Report created', rp.createdAt]]));
    if (rp.engine) parts.push('<h2>Engine</h2>' + kvTable([['Engine', (rp.engine.engineId || '-') + ' (EightMax ' + (rp.engine.version || '?') + ', build ' + (rp.engine.build || '?') + ')'], ['Label', rp.engine.label], ['Identity verified', rp.engine.identityVerified ? 'yes' : 'no']]));
    if (isObj(rp.engineInEffect)) parts.push('<h2>Active solver</h2><p>' + esc(rp.engineInEffect.text) + '</p>');   // 0.37.0 Milestone 6.6 (package U)
    if (isObj(rp.job)) {
      const j = rp.job, pr = isObj(j.progress) ? j.progress : {};
      parts.push('<h2>Calculation</h2>' + kvTable([['Job', j.id], ['State', j.state], ['Mode', j.mode], ['Budgets (deals)', isObj(j.request) ? textOf(j.request.budgets) : null], ['Threads requested / used', (pr.threadsRequested === undefined ? '-' : pr.threadsRequested) + ' / ' + (pr.threadsUsed === null || pr.threadsUsed === undefined ? '-' : pr.threadsUsed)],
        ['Deals completed', int(pr.dealsCompleted)], ['Elapsed', fin(pr.elapsedMs) ? (pr.elapsedMs / 1000).toFixed(1) + ' s' : '-'], ['Peak memory of the solver (last chunk)', fin(pr.peakRssMiB) ? pr.peakRssMiB + ' MiB' : '-'], ['CPU (machine, all processes)', fin(pr.cpuBusyShare) ? pct(pr.cpuBusyShare, 0) : '-'],
        ['GPU', isObj(rp.gpu) ? rp.gpu.text : '-']]));
      if (arr(j.trainings).length) parts.push(htmlTable(['Training', 'How', 'Deals', 'Chunks', 'Store key'], j.trainings.map((t, i) => [i + 1, t.how, int(t.deals), t.chunks === undefined ? '-' : t.chunks, short(t.key)])));
    }
    if (isObj(rp.hardware)) parts.push('<h2>Hardware</h2><pre>' + esc(JSON.stringify(rp.hardware, null, 1)) + '</pre>');
    if (rp.strategySource) parts.push('<h2>Strategy source</h2><p>' + esc(rp.strategySource.text) + '</p>');
    if (r) {
      parts.push('<h2>Result</h2>' + kvTable([['Source label', isObj(r.source) ? r.source.label : null], ['Route', r.route ? ROUTE_TEXT[r.route] || r.route : null], ['Root street', r.rootStreet], ['Result class', r.resultClass || null], ['Coverage status', isObj(r.coverage) ? r.coverage.status : null]]));
      parts.push('<h3>Action frequencies and EVs</h3>' + actionsHtml(r));
      const q = isObj(r.coverage) && isObj(r.coverage.quality) ? r.coverage.quality : {};
      parts.push('<h3>Fallback influence</h3>' + kvTable([['EV fallback influence', q.influence], ['Largest EV fallback share', fin(q.maxFallbackShare) ? pct(q.maxFallbackShare) : '-'], ['EV status', q.evStatus], ['EV method', q.evMethod]]));
      const fba = fallbackByActionRows(r), evr = evRunRows(r);   // 0.37.0 Milestone 6.6 (package Q)
      parts.push('<h3>Fallback by action</h3><p>' + esc(fba.text) + '</p>' + (fba.rows.length ? htmlTable(fba.head, fba.rows) : ''));
      parts.push('<h3>EV runs</h3><p>' + esc(evr.text) + '</p>' + (evr.rows.length ? htmlTable(evr.head, evr.rows) : ''));
      if (isObj(rp.evJudged)) parts.push('<p>' + esc(rp.evJudged.text) + '</p>');   // 0.37.0 Milestone 6.6 (package U)
      const ab = abstractionRows(r), tl = timeLimitRows(r);   // 0.37.0 Milestone 6.6 (package H)
      parts.push('<h3>Tree abstraction</h3><p' + (ab.abstracted ? ' class="banner"' : '') + '>' + esc(ab.text) + '</p>' + (ab.rows.length ? htmlTable(ab.head, ab.rows) : '') + (ab.attempts.length ? htmlTable(['Stage', 'Street', 'Level tried', 'Estimate', 'Fits', 'Memory limit'], ab.attempts) : ''));
      parts.push('<h3>Heads-up DCFR time limit</h3><p>' + esc(tl.text) + '</p>' + (tl.rows.length ? htmlTable(tl.head, tl.rows) : ''));
    }
    if (arr(rp.stages).length) parts.push('<h2>Linked stages</h2>' + htmlTable(['#', 'Street', 'Route', 'Budget', 'Deals', 'Train (s)', 'Peak RSS (MiB)', 'Rows', 'Range fallback (max)', 'Store', 'State SHA-256'],
      rp.stages.map((s) => [s.index, s.street, (s.routeText || s.route) + (s.abstraction ? ' - ABSTRACTED tree (' + s.abstraction + ')' : ''), int(s.budget), int(s.deals), fin(s.trainMs) ? (s.trainMs / 1000).toFixed(2) : '-', fin(s.peakRssMiB) ? s.peakRssMiB : '-', int(s.rows), fin(s.rangeFallbackMax) ? pct(s.rangeFallbackMax) : '-', s.store || '-', short(s.stateSha256)])));
    if (isObj(rp.stageRates) && arr(rp.stageRates.rows).length) parts.push('<h2>Measured speed per stage</h2>' + htmlTable(rp.stageRates.head, rp.stageRates.rows));   // 0.37.0 Milestone 6.6 (package U)
    if (isObj(rp.convergenceSummary)) parts.push('<h2>Convergence summary</h2><p>Heads-up exploitability is measured within the solved bet-size tree; value stability is reported and never a gate.</p>' + htmlTable(rp.convergenceSummary.head, rp.convergenceSummary.rows));
    if (isObj(rp.convergence)) {
      const cv = rp.convergence;
      parts.push('<h2>Convergence (quality checks)</h2><p>Result class by the checks: ' + esc(cv.classification ? cv.classification.resultClass : '-') + (cv.classification ? ' - ' + esc(cv.classification.rule) : '') + '</p>'
        + htmlTable(['Check', 'Status', 'Measured', 'Threshold', 'Unit', 'Method / detail'], arr(cv.checks).map((k) => [k.id, k.status, fin(k.measured) ? fmtNum(k.measured, 5) : k.measured === null || k.measured === undefined ? '-' : textOf(k.measured).slice(0, 80), fin(k.threshold) ? k.threshold : '-', k.unit || '-', (k.method || '') + (k.detail && typeof k.detail === 'string' ? ' - ' + k.detail : '')])));
    }
    if (isObj(rp.compare)) {
      const c = rp.compare;
      parts.push('<h2>Comparison</h2>' + htmlTable(['', c.sides[0] ? c.sides[0].label : 'A', c.sides[1] ? c.sides[1].label : 'B'], [
        ['Engine', ...c.sides.map((s) => (s.engine.engineId || '-') + ' ' + (s.engine.version || '') + ' build ' + (s.engine.build || '?'))], ['Route', ...c.sides.map((s) => s.route)], ['Result class', ...c.sides.map((s) => s.resultClass)],
        ['Budgets', ...c.sides.map((s) => s.budgets.map((x) => x.street + ' ' + x.budget).join(', '))], ['State SHA-256', ...c.sides.map((s) => s.stateSha256s.map(short).join(', '))],
        ['EV run judged / policy', ...c.sides.map((s) => (s.evJudged || '-') + ' / ' + (s.evPolicy || '-'))], ['Largest action fallback share', ...c.sides.map((s) => (fin(s.maxActionFallbackShare) ? pct(s.maxActionFallbackShare) : fin(s.maxFallbackShare) ? pct(s.maxFallbackShare) : '-'))],
        ['Abstracted tree', ...c.sides.map((s) => (s.abstracted ? 'yes (approximate-abstracted)' : 'no'))], ['Heads-up exploitability', ...c.sides.map((s) => (fin(s.huExploitabilityPct) ? s.huExploitabilityPct + ' % of the pot' : '-'))]])
        + htmlTable(['Action', 'Frequency A', 'Frequency B', 'Difference', 'EV A', 'EV B', 'Difference', '95 % intervals overlap'], c.actions.map((x) => [x.label, pct(x.freqA), pct(x.freqB), fin(x.freqDiff) ? pct(x.freqDiff) : '-', fmtNum(x.evA, 4), fmtNum(x.evB, 4), fmtNum(x.evDiff, 4), x.intervalsOverlap === null ? '-' : x.intervalsOverlap ? 'yes' : 'no']))
        + '<p>States identical: ' + esc(c.statesIdentical ? 'yes' : 'no') + '. Differences: ' + esc(c.differences.length) + '.</p>' + htmlTable(['What', 'A', 'B'], c.differences.map((x) => [x.what, textOf(x.a), textOf(x.b)])));
    }
    if (isObj(rp.limitations)) {
      const l = rp.limitations, li = (xs) => '<ul>' + (xs.length ? xs.map((x) => '<li>' + esc(x) + '</li>').join('') : '<li>(none)</li>') + '</ul>';
      parts.push('<h2>Limitations</h2><h3>Assumptions</h3>' + li(l.assumptions) + '<h3>Refusals and errors (reason codes)</h3>' + li(l.refusals.map((x) => x.code + ': ' + x.message)) + '<h3>NOT RUN</h3>' + li(l.notRun));
    }
    if (isObj(rp.explanations) && arr(rp.explanations.rows).length) parts.push('<h2>What the codes mean</h2>' + htmlTable(rp.explanations.head, rp.explanations.rows));   // 0.37.0 Milestone 6.6 (package U)
    parts.push('<h2>Raw report (JSON)</h2><pre>' + esc(JSON.stringify(Object.assign({}, rp, { result: r ? '(see the JSON report)' : null }), null, 1).slice(0, 200000)) + '</pre>');
    const css = 'body{font:14px/1.45 system-ui,sans-serif;margin:24px;color:#111;background:#fff;max-width:1800px}table{border-collapse:collapse;margin:6px 0 14px}th,td{border:1px solid #bbb;padding:3px 8px;text-align:left;vertical-align:top}th{background:#eee}pre{white-space:pre-wrap;word-break:break-word;background:#f6f6f6;padding:8px}.banner{border:1px solid #888;padding:8px}';
    return '<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"><title>EightMax Workbench analysis report</title><style>' + css + '</style></head><body>' + parts.join('\n') + '</body></html>\n';
  }

  return Object.freeze({ REPORT_FORMAT, REPORT_VERSION, WORKBENCH, SOURCE_KINDS, SOURCE_TEXT, ROUTE_TEXT, HONESTY, Z95, fmtNum, pct, int, short, esc,
    stagesOf, engineOf, budgetsOf, strategySource, evInterval, fallbackByActionRows, evRunRows, abstractionRows, timeLimitRows, limitations, stageRows, compareResults, buildReport, reportHtml });
});
