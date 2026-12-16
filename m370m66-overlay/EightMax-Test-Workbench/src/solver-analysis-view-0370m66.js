/* EightMax Test Workbench 0.37.0 Milestone 6.6 (package U, design 7 and 8.3): VIEW HELPERS of the Solver analysis panel and the offline
 * report (pure; Node and the browser; no I/O, no network, no timers). They turn the job views of analysis/service-0370m65.cjs and the
 * results of src/solver-analysis-result.js into rows of text; the panel (src/solver-analysis-ui-0370m65.js) and the report
 * (src/solver-analysis-report-0370m65.js) show the same rows.
 *   engineInEffect(comp)            the active solver: id, version, build and HOW it was chosen (selected / default / developer override)
 *   progressEta(view, nowMs?)       ETA rows: the current training (deals/s from the training runner), the heads-up DCFR solve (the time
 *                                   model's prediction and the resource-aware limit) and the per-call time limit. Every ETA names its
 *                                   basis; an unknown rate gives no ETA (never guessed)
 *   stageRates(result, trainings)   measured rates per stage after it ran: deals/s (MCCFR), iterations/s (DCFR); a state the job
 *                                   trained itself is rated from that training
 *   evJudged(result)                which EV run was judged (first / independent second, never pooled), samples, seed, policy
 *   convergenceRows(result, conv)   the convergence summary: heads-up exploitability, value stability (present, or NOT RUN with the
 *                                   reason), ev-ci95, continuation fallback, budget stability - status, measured, threshold
 *   classText(cls)                  a result class in words (approximate-abstracted keeps its label)
 *   explanationRows(result, conv, extra)  every code of a result (warnings, refusals, validation problems, failed / NOT RUN checks, the class) with its
 *                                   plain-language meaning and what to do (src/solver-explain-0370m66.js)
 *   storeRows(list) / storeCompareRows(cmp)  the strategy database page
 * Nothing here claims game-theory-optimal play; no accuracy percentage. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./solver-explain-0370m66.js'));
  else root.WorkbenchSolverAnalysisView66 = factory(root.WorkbenchSolverExplain66);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (X) {
  'use strict';

  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const fin = (v) => typeof v === 'number' && Number.isFinite(v);
  const arr = (v) => (Array.isArray(v) ? v : []);
  const int = (x) => (fin(x) ? String(Math.round(x)).replace(/\B(?=(\d{3})+(?!\d))/g, ',') : '-');
  const num = (x, d) => (fin(x) ? x.toFixed(d === undefined ? 1 : d) : '-');
  const pct = (f, d) => (fin(f) ? (f * 100).toFixed(d === undefined ? 2 : d) + ' %' : '-');
  const short = (h) => (typeof h === 'string' && h.length > 16 ? h.slice(0, 12) + '...' : h || '-');
  /** A duration in words: 0.47 s, 42 s, 3 min 05 s, 1 h 02 min. */
  function dur(s) {
    if (!fin(s)) return '-';
    if (s > 0 && s < 0.995) return s.toFixed(2) + ' s';   // a sub-second time keeps its decimals (0.47 s, never 0 s)
    const t = Math.max(0, Math.round(s));
    if (t < 60) return t + ' s';
    if (t < 3600) return Math.floor(t / 60) + ' min ' + String(t % 60).padStart(2, '0') + ' s';
    return Math.floor(t / 3600) + ' h ' + String(Math.floor((t % 3600) / 60)).padStart(2, '0') + ' min';
  }

  // ------------------------------------------------------------------------------------------------ the active solver
  const HOW = Object.freeze({
    selected: 'chosen by you (Select this engine, or ENGINES.cmd select); kept in the Workbench data folder',
    default: 'the default: no engine is selected, so the newest supported trusted engine is used',
    'dev-override': 'developer override (EIGHTMAX_M65_MWCLI, Linux test runs only; never on Windows)',
  });
  /** comp: GET engines/compatibility. -> {ok, engineId, version, build, status, how, howText, text} */
  function engineInEffect(comp) {
    const c = isObj(comp) ? comp : null, cur = c && isObj(c.current) ? c.current : null;
    if (!c) return { ok: false, text: 'Active solver: not known (no engine list; the service runs without the engine manager or is not reached).' };
    if (!cur || !cur.engineId) {
      const code = cur && cur.code ? cur.code : 'engine-none-usable';
      return { ok: false, code, text: 'Active solver: none usable (' + code + ': ' + X.explain(code).meaning + ')' };
    }
    const e = arr(c.engines).find((x) => x.engineId === cur.engineId) || {};
    const how = cur.how || 'default', howText = HOW[how] || how;
    return { ok: true, engineId: cur.engineId, version: e.engineVersion || null, build: e.build || null, status: e.status || null, how, howText,
      text: 'Active solver: ' + cur.engineId + ' - EightMax ' + (e.engineVersion || '?') + ', build ' + (e.build || '?') + (e.status ? ' (' + e.status + ')' : '') + '. How it was chosen: ' + howText + '.' };
  }

  // ------------------------------------------------------------------------------------------------ progress and ETA
  /** ETA rows of a job view (analysis/service-0370m65.cjs jobView). nowMs is not needed: the service reports elapsed times. */
  function progressEta(view) {
    const v = isObj(view) ? view : {}, p = isObj(v.progress) ? v.progress : {}, run = isObj(p.run) ? p.run : null, hu = isObj(p.hu) ? p.hu : null;
    const rows = [], req = isObj(v.request) ? v.request : {};
    let etaSeconds = null, basis = null;
    const phase = v.phase || p.phase || null;   // 'train' while a training runs (the runner's figures are current), 'hu-solve' while a DCFR solve runs
    if (v.state === 'running' && phase === 'train' && run && fin(run.dealsDone) && fin(run.dealsTarget)) {
      const left = Math.max(0, run.dealsTarget - run.dealsDone);
      if (fin(run.dealsPerSecond) && run.dealsPerSecond > 0) { etaSeconds = left / run.dealsPerSecond; basis = 'current training: ' + int(left) + ' deals left at the measured ' + int(run.dealsPerSecond) + ' deals/s'; }
      rows.push(['Training speed (measured)', fin(run.dealsPerSecond) && run.dealsPerSecond > 0 ? int(run.dealsPerSecond) + ' deals/s' : 'not measured yet (after the first chunk)']);
      rows.push(['Time left for this training (estimate)', etaSeconds === null ? 'not known yet (no measured speed)' : 'about ' + dur(etaSeconds) + ' (' + int(left) + ' of ' + int(run.dealsTarget) + ' deals left at the measured speed; the later stages and the EV runs are not included)']);
    } else if (v.state === 'running' && phase === 'hu-solve' && hu && fin(hu.limitSeconds)) {
      const el = fin(hu.elapsedMs) ? hu.elapsedMs / 1000 : null;
      // The time model gives an ESTIMATE, not a bound: a machine slower than every measured one can exceed it
      // (analysis/hu-time-limit-0370m66.cjs); the resource-aware time limit is the safety net. Past the prediction no ETA is shown.
      let over = false;
      if (fin(hu.predictedSeconds) && el !== null) {
        basis = 'heads-up DCFR: estimate from the measured time model, ' + num(hu.predictedSeconds) + ' s for ' + int(hu.maxIter) + ' iterations (not a bound; it can be exceeded; the time limit is the safety net)';
        if (el >= hu.predictedSeconds) over = true; else etaSeconds = hu.predictedSeconds - el;
      }
      rows.push(['Heads-up DCFR speed (time model)', fin(hu.iterationsPerSecond) ? num(hu.iterationsPerSecond, 2) + ' iterations/s predicted by the measured model (the solve reports its real speed when it ends)' : 'no model prediction (' + (hu.basis || 'no estimate') + ')']);
      rows.push(['Time left for the heads-up solve (estimate)', over ? 'longer than predicted: ' + dur(el) + ' elapsed, the time model estimated ' + dur(hu.predictedSeconds) + ' for ' + int(hu.maxIter) + ' iterations (not a bound; the time limit below is the safety net)'
        : etaSeconds === null ? 'not known (no model prediction)' : 'about ' + dur(etaSeconds) + ' (estimate from the time model at ' + int(hu.maxIter) + ' iterations; not a bound, it can be exceeded; the time limit is the safety net; the solver may stop earlier at its exploitability target)']);
      rows.push(['Heads-up solve time limit (resource-aware)', dur(hu.limitSeconds) + ' (' + (hu.mode === 'fixed' ? 'fixed' : 'prediction x safety ' + hu.safety + ', between ' + dur(hu.floorSeconds) + ' and ' + dur(hu.ceilingSeconds)) + (hu.appliedSeconds && hu.appliedSeconds !== hu.limitSeconds ? '; applied ' + dur(hu.appliedSeconds) + ', ' + (hu.limitedBy || 'cut') : '') + ')']);
    } else if (v.state === 'running') rows.push(['Time left (estimate)', 'not known in this phase (' + (p.stage || v.phase || '-') + '): an ETA is shown while a training reports its speed or a heads-up solve has its time model']);
    if (fin(req.timeoutMs)) rows.push(['Time limit of each engine call', dur(req.timeoutMs / 1000) + ' (Run: Time limit); a heads-up DCFR solve uses its own resource-aware limit']);
    return { rows, etaSeconds, basis, overPrediction: v.state === 'running' && phase === 'hu-solve' && hu && fin(hu.predictedSeconds) && fin(hu.elapsedMs) ? hu.elapsedMs / 1000 >= hu.predictedSeconds : false };
  }
  /** Measured rates of each stage of a finished result (deals/s for MCCFR, iterations/s for DCFR). trainings: the job's trainings
   *  (analysis/service-0370m65.cjs jobView): a stage whose state the JOB trained just before the analyzer read it from the store is
   *  rated from that training (deals trained in this job / its wall time), never shown as "nothing trained". */
  function stageRates(result, trainings) {
    const st = isObj(result) && isObj(result.linked) ? arr(result.linked.stages) : [];
    const TRAINED = ['trained', 'continued', 'resumed'];
    return st.map((s) => {
      const m = isObj(s.measurements) ? s.measurements : {}, dcfr = s.route === 'hu-dcfr';
      const hit = isObj(m.store) && m.store.hit === 'exact';
      const job = hit && m.store.key ? arr(trainings).find((t) => isObj(t) && t.key === m.store.key && TRAINED.includes(t.how)) : null;
      if (job) {
        const n = fin(job.deals) ? job.deals - (fin(job.resumedFromStoredDeals) ? job.resumedFromStoredDeals : 0) : null;
        const rate = fin(job.ms) && job.ms > 0 && fin(n) && n > 0 ? n / (job.ms / 1000) : null;
        return [s.index, s.street, 'deals/s', rate === null ? '-' : int(rate) + ' (trained in this job: ' + int(n) + ' deals, ' + job.how + ')', fin(job.ms) ? dur(job.ms / 1000) : '-', '-'];
      }
      const ms = dcfr ? m.solveMs : m.trainMs, n = dcfr ? s.iterations : (fin(s.trainingDeals) ? s.trainingDeals : s.deals);
      const rate = !hit && fin(ms) && ms > 0 && fin(n) && n > 0 ? n / (ms / 1000) : null;
      return [s.index, s.street, dcfr ? 'iterations/s' : 'deals/s', rate === null ? (hit ? 'store hit (nothing trained)' : '-') : (dcfr ? num(rate, 2) : int(rate)), fin(ms) ? dur(ms / 1000) : '-',
        dcfr && isObj(s.timeLimit) ? dur(s.timeLimit.seconds) + ' (' + s.timeLimit.mode + ')' : '-'];
    });
  }
  const RATE_HEAD = Object.freeze(['Stage', 'Street', 'Unit', 'Measured rate', 'Time', 'Time limit (heads-up, resource-aware)']);

  // ------------------------------------------------------------------------------------------------ EV, convergence, class
  /** Which EV run of a result was judged. -> {available, text, judged} */
  function evJudged(result) {
    const q = isObj(result) && isObj(result.coverage) && isObj(result.coverage.quality) ? result.coverage.quality : {};
    const ts = isObj(q.evTwoStage) ? q.evTwoStage : null, runs = arr(q.evRuns), pol = isObj(q.evPolicy) ? q.evPolicy.used : null;
    if (!ts) return { available: false, judged: null, text: q.evStatus === 'completed' ? 'EVs: one EV run (as in 6.5)' + (q.evMethod ? ', method ' + q.evMethod : '') + (pol ? ', policy ' + pol : '') + '; that run is judged.' : 'EVs: ' + (q.evStatus || 'none') + '.' };
    const j = runs.find((r) => r.judged) || null;
    // a refusal that carries WITHHELD figures (source.detail.withheld): the EVs are no recommendation, only shown labelled WITHHELD
    const withheld = isObj(result.source) && isObj(result.source.detail) && isObj(result.source.detail.withheld);
    const text = (withheld ? 'EVs WITHHELD (the quality checks failed: no recommendation, shown labelled WITHHELD for inspection only); judged: ' : 'EVs shown and judged: ') + (ts.judged === 'second' ? 'the independent SECOND EV run' : ts.judged === 'first' ? 'the first EV run' : 'no run (' + (ts.decisionText || ts.decision) + ')')
      + (j ? ' (' + int(j.samplesRequested) + ' samples, seed ' + j.seed + (j.policy ? ', policy ' + j.policy : '') + ')' : '') + '. The two runs are never pooled' + (ts.decision === 'capped' ? '; the samples needed (' + int(ts.neededSamples) + ') are above the cap, so ev-ci95 stays FAIL' : '') + '.';
    return { available: true, judged: ts.judged || null, withheld, text };
  }
  const CONV_HEAD = Object.freeze(['Measure', 'Status', 'Measured', 'Threshold', 'Gate', 'Note']);
  /** The convergence summary of a result: conv (the service's convergence block) first, else the result's own checks. */
  function convergenceRows(result, conv) {
    const own = isObj(result) && isObj(result.coverage) && isObj(result.coverage.quality) ? arr(result.coverage.quality.checks) : [];
    const svc = isObj(conv) ? arr(conv.checks) : [];
    const find = (id) => svc.find((c) => c && c.id === id) || own.find((c) => c && c.id === id) || null;
    const meas = (c) => (!c || c.measured === null || c.measured === undefined ? '-' : fin(c.measured) ? num(c.measured, 4) + (c.unit ? ' ' + c.unit : '') : JSON.stringify(c.measured).slice(0, 60));
    const thr = (c) => (!c || c.threshold === null || c.threshold === undefined ? '-' : fin(c.threshold) ? num(c.threshold, 4) + (c.unit ? ' ' + c.unit : '') : JSON.stringify(c.threshold).slice(0, 60));
    const row = (label, id, gate, note) => { const c = find(id); return [label, c ? c.status : 'NOT RUN', meas(c), thr(c), gate, c && typeof c.detail === 'string' ? c.detail.slice(0, 160) : note]; };
    const hu = isObj(result) && isObj(result.linked) ? arr(result.linked.stages).find((s) => s.final && s.route === 'hu-dcfr') : null;
    return [
      row('Heads-up exploitability (DCFR, within the solved tree)', 'hu-exploitability', 'gate', hu ? 'exploitability ' + hu.exploitabilityPct + ' % of the pot' : 'no heads-up DCFR stage in this result'),
      row('Value stability (>= 3 independent seeds)', 'value-stability', 'reported, never a gate', 'NOT RUN by one analysis: tools/stability-0370m66.cjs runs several seeds'),
      row('EV precision (ev-ci95)', 'ev-ci95', 'gate', '-'),
      row('Continuation fallback (true fallback share)', 'continuation-fallback', 'gate', '-'),
      row('Budget stability (B vs 2B)', 'budget-stability', 'gate', 'needs a second run at twice the budget (Compare)'),
      row('Seed stability of the strategy (6.5 measure)', 'seed-stability', 'gate', 'needs several seeds (study tools)'),
    ];
  }
  /** A result class in words. */
  function classText(cls) {
    if (cls === 'approximate-abstracted') return 'approximate-abstracted (ABSTRACTED heads-up tree: fewer bet sizes or a lower raise cap, every mapping listed; counted separately from exact-tree results)';
    const e = X.explain(cls);
    return cls ? cls + (e.known ? ' - ' + e.meaning : '') : '-';
  }
  const EXPL_HEAD = Object.freeze(['Code', 'Kind', 'Where', 'What it means', 'What you can do']);
  /** Every code of a result with its explanation. extra: [{code, where, message}] (e.g. refusals of the service). */
  function explanationRows(result, conv, extra) {
    const r = isObj(result) ? result : {}, items = [];
    const cls = r.resultClass || (isObj(conv) && isObj(conv.classification) ? conv.classification.resultClass : null);
    if (cls) items.push({ code: cls, where: 'result class' });
    for (const e of arr(r.errors)) if (isObj(e) && e.code) items.push({ code: e.code, where: 'refusal / error', message: e.message });
    const det = isObj(r.source) && isObj(r.source.detail) ? r.source.detail : {};
    if (det.code) items.push({ code: det.code, where: 'refusal / error', message: det.reason });
    for (const w of isObj(r.coverage) ? arr(r.coverage.warnings) : []) if (isObj(w) && w.code) items.push({ code: w.code, where: 'warning', message: w.message });
    for (const pr of isObj(r.validation) ? arr(r.validation.problems) : []) if (isObj(pr) && pr.code) items.push({ code: pr.code, where: 'validation problem', message: pr.message });
    const checks = (isObj(conv) ? arr(conv.checks) : []).concat(isObj(r.coverage) && isObj(r.coverage.quality) ? arr(r.coverage.quality.checks) : []);
    for (const c of checks) if (isObj(c) && c.id && c.status !== 'PASS') items.push({ code: c.id, where: 'quality check ' + c.status });
    for (const x of arr(extra)) if (isObj(x) && x.code) items.push(x);
    const seen = new Set(), rows = [];
    for (const it of items) {
      const k = it.code + '|' + it.where; if (seen.has(k)) continue; seen.add(k);
      const e = X.explain(it.code);
      rows.push([it.code, e.kindText, it.where, e.meaning, e.action]);
    }
    return { head: EXPL_HEAD, rows };
  }

  // ------------------------------------------------------------------------------------------------ strategy database
  const STORE_HEAD = Object.freeze(['State key', 'Deals', 'Engine build', 'Streams', 'Size', 'Origin', 'Last used', 'In use']);
  /** Rows of the strategy store list (GET store: persistent.entries). */
  function storeRows(list) {
    const p = isObj(list) && isObj(list.persistent) ? list.persistent : {};
    return arr(p.entries).map((x) => [short(x.key), int(x.deals), x.build || '-', x.actionStreams || '-', fin(x.bytes) ? (Math.round(x.bytes / 104857.6) / 10) + ' MiB' : '-', x.origin || '-', x.lastUsed || '-', x.inUse ? 'yes' : 'no']);
  }
  /** Rows of a store comparison (POST store/compare). */
  function storeCompareRows(cmp) {
    const c = isObj(cmp) ? cmp : {}, a = isObj(c.a) ? c.a : {}, b = isObj(c.b) ? c.b : {};
    const fa = isObj(a.keyFields) ? a.keyFields : {}, fb = isObj(b.keyFields) ? b.keyFields : {};
    const keys = [...new Set(Object.keys(fa).concat(Object.keys(fb)))].sort();
    const t = (v) => (v === undefined || v === null ? '-' : typeof v === 'object' ? JSON.stringify(v) : String(v));
    const rows = [['State key', short(a.key), short(b.key), a.key === b.key ? 'same' : 'differs'], ['State SHA-256', short(a.stateSha256), short(b.stateSha256), a.stateSha256 && a.stateSha256 === b.stateSha256 ? 'identical (bit for bit)' : 'differs'],
      ['Check when compared', a.ok ? 'present, SHA-256 checked' : 'FAILED ' + (a.code || ''), b.ok ? 'present, SHA-256 checked' : 'FAILED ' + (b.code || ''), '']];
    for (const k of keys) rows.push(['Key field ' + k, t(fa[k]), t(fb[k]), t(fa[k]) === t(fb[k]) ? 'same' : 'differs']);
    rows.push(['Origin', t(a.origin), t(b.origin), t(a.origin) === t(b.origin) ? 'same' : 'differs'], ['Reusable by the active engine', t(a.reusableByActive), t(b.reusableByActive), '']);
    // package P (design 8.4): the training history of each state (segments: deals and engine build) and how the two states relate
    const hist = (s) => (!s.ok ? '-' : Array.isArray(s.history) ? s.history.map((g) => g.fromDeals + '..' + g.toDeals + ' ' + g.how + ' by ' + g.engineBuild).join('; ') : 'not recorded (Milestone 6.5 entry)');
    const REL = { 'same-state': 'the same state', 'a-is-intermediate-of-b': 'A is a recorded intermediate state of B', 'b-is-intermediate-of-a': 'B is a recorded intermediate state of A', unrelated: 'no recorded link (not a proof that the trainings differ)' };
    rows.push(['Training history', hist(a), hist(b), [a, b].map((s, i) => (s.mixedBuilds ? (i ? 'B' : 'A') + ': mixed builds, allowed when stored by ' + (s.keyBuild || '?') + ' (its resultCompatibleWith)' : '')).filter(Boolean).join('; ')], ['Relation', REL[c.relation] || '-', '', '']);
    return { head: ['', 'A', 'B', ''], rows };
  }

  return Object.freeze({ VERSION: 1, HOW, RATE_HEAD, CONV_HEAD, EXPL_HEAD, STORE_HEAD, dur, engineInEffect, progressEta, stageRates, evJudged, convergenceRows, classText, explanationRows, storeRows, storeCompareRows });
});
