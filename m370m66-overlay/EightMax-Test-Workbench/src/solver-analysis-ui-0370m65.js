/* EightMax Test Workbench 0.37.0 Milestone 6.5 (package U): section 7 of the "Solver analysis" panel - engines, hardware, runs,
 * strategy store, compare and report export (OFFLINE replay analysis only).
 *
 * Loaded after src/solver-analysis-ui.js (the 6.4 panel, unchanged in what it shows). It builds its own part of the panel with
 * createElement / textContent only and talks to the local analysis service ONLY through the 6.4 panel's same-origin request function
 * (window.solverAnalysisPanel.api: relative URLs under api/analysis/, the page token; this module makes no request of its own):
 *   7.1 Engines      the active engine, the installed engines with their compatibility (usable / rejected with its code; the routes
 *                    preflop MCCFR, postflop multiway MCCFR and heads-up DCFR each with the features it lacks), select and roll back;
 *   7.2 Hardware     the engine's --hardware (5.36+) and its recommendation (advice: applied only with the Apply button), CPU and
 *                    memory of the service computer, GPU (the 6.4 GPU detection; "not used" for a CPU-only calculation);
 *   7.3 Run          mode (linked postflop / preflop-rooted / quick), budgets per street, threads, memory, time limit, EV samples,
 *                    training chunk, store (persistent / scratch), heads-up fallback; start, pause, resume, cancel;
 *   7.4 Progress     deals completed, the training run (deals done / target, chunk), elapsed time, threads requested and used, solver
 *                    peak memory and the memory budget, CPU busy (machine-wide), GPU, free memory;
 *   7.5 Result       strategy source (native calculation / precomputed chart / store hit / imported), action frequencies, EVs with
 *                    95 % intervals, fallback influence, convergence (analysis/quality.cjs checks and the result class), limitations
 *                    (assumptions, refusals with reason codes, NOT RUN items), the linked stages with route and figures of each;
 *   7.6 Store        stored states and saved results (load / save);
 *   7.7 Compare      two engines or two budgets on the same decision, side by side, with the differences;
 *   7.8 Export       the complete report as JSON and as one self-contained HTML page (no script, no external asset).
 *   0.37.0 Milestone 6.6 (package U, design 7 and 8.3): the active solver with HOW it was chosen; progress with an ETA (deals/s of the
 *                    training, the heads-up solve's time model and its resource-aware limit; never guessed); the measured speed per stage;
 *                    which EV run was judged; a convergence summary (heads-up exploitability, value stability); a plain-language table
 *                    for every code (src/solver-explain-0370m66.js) in the result and in every refusal message; the abstracted class with
 *                    its label; compare rows for the EV run, policy, fallback, abstraction and exploitability;
 *   7.9 Strategy database  list, verify, export / import, prune and compare of the persistent strategy store.
 * Nothing here touches the simulator, its controls, capture or input; no decision is executed; nothing is sent to a table.
 * Pure helpers are exported for Node tests (global WorkbenchSolverAnalysisUI65 in the browser). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./solver-analysis-report-0370m65.js'), require('./solver-analysis-result.js'), require('./hand-replay.js'), require('./decision-validator.js'), require('./solver-explain-0370m66.js'), require('./solver-analysis-view-0370m66.js'));
  else root.WorkbenchSolverAnalysisUI65 = factory(root.WorkbenchSolverAnalysisReport65, root.WorkbenchSolverAnalysisResult, root.WorkbenchHandReplay, root.WorkbenchDecisionValidator, root.WorkbenchSolverExplain66, root.WorkbenchSolverAnalysisView66);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (REP, R, HR, DV, X, V) {
  'use strict';

  const VERSION = 1;
  const MODES = Object.freeze([['linked-postflop', 'linked analysis: root at the decision street (preflop stage, then each street)'], ['preflop-rooted', 'preflop-rooted study (one MCCFR tree from preflop)'], ['quick', 'quick check (small budgets, labelled)']]);
  const DEFAULT_RUN = Object.freeze({ mode: 'linked-postflop', budgets: Object.freeze({ preflop: 500000, flop: 200000, turn: 200000, river: 200000 }), threads: 1, memMiB: 2048, timeoutS: 1800, evSamples: 200000, chunkDeals: 50000, store: 'persistent', huFallback: 'refuse', streams: 'shared', batchDeals: 1 });
  const QUICK = Object.freeze({ preflop: 20000, flop: 20000, turn: 20000, river: 20000 });
  const STREETS = Object.freeze(['preflop', 'flop', 'turn', 'river']);
  const ROUTE_FEATURES = Object.freeze({ 'preflop-mccfr': 'preflop MCCFR', 'mw-mccfr-postflop': 'postflop multiway MCCFR', 'hu-dcfr': 'heads-up DCFR' });
  const CSS = '#sa65 h4{margin:12px 0 4px}#sa65 .sa65-grid{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:flex-end}#sa65 progress{width:100%;height:24px}'
    + '#sa-panel button,#sa-panel select,#sa-panel input{min-height:24px;box-sizing:border-box}#sa-panel input[type=checkbox]{min-width:24px}#sa-panel button{min-width:24px}#sa-panel summary{min-height:24px;line-height:24px}'
    + '#sa65 input[type=number]{width:120px}#sa65 td,#sa65 th{overflow-wrap:anywhere}#sa65 .sa65-mono{font-family:monospace}#sa65 .sa65-diff{color:#e6b45c;font-weight:700}'
    + '#sa65 input[type=text]{width:420px;max-width:100%}#sa65 .sa66-explain td:nth-child(4),#sa65 .sa66-explain td:nth-child(5){min-width:260px}';   // 0.37.0 Milestone 6.6 (package U)
  /** 0.37.0 Milestone 6.6 (package U): a refusal of the service in words: 'what (status code): message - what it means; what you can do'. */
  function refusalText(what, status, json) {
    const j = isObj(json) ? json : {}, e = X.explain(j.code);
    return what + ' (' + status + ' ' + (j.code || '') + '): ' + (j.message || '') + (j.code ? ' - ' + (e.known ? e.meaning + ' What you can do: ' + e.action : 'no plain-language explanation for this code') : '');
  }
  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const fin = (v) => typeof v === 'number' && Number.isFinite(v);
  const isInt = Number.isSafeInteger;
  const arr = (v) => (Array.isArray(v) ? v : []);
  const f3 = (x) => REP.fmtNum(x, 3), pct = REP.pct, int = REP.int;
  const secs = (ms) => (fin(ms) ? (ms / 1000).toFixed(1) + ' s' : '-');
  const mib = (x) => (fin(x) ? (Math.round(x * 10) / 10) + ' MiB' : '-');
  const clip = (t, n) => { const x = String(t); return x.length > n ? x.slice(0, n - 3) + '...' : x; };
  const ci = (c) => (Array.isArray(c) && c.length === 2 && fin(c[0]) && fin(c[1]) ? '[' + f3(c[0]) + ', ' + f3(c[1]) + ']' : '-');

  // ------------------------------------------------------------------------------------------------------------ pure helpers
  /** Reads the run form values. v: {mode, budgets{street: text}, threads, memMiB, timeoutS, evSamples, chunkDeals, store, huFallback, engineId}.
   *  max: the service maximum {threads, memMiB, deals, timeoutMs, evSamples}. -> {ok, body, problems}. */
  function readRun(v, max) {
    const p = [], m = isObj(max) ? max : {}, x = isObj(v) ? v : {}, body = {};
    const num = (s) => { const t = String(s === undefined || s === null ? '' : s).trim(); return /^\d+$/.test(t) ? Number(t) : NaN; };
    const mode = MODES.some((e) => e[0] === x.mode) ? x.mode : null; if (!mode) p.push('Mode must be one of ' + MODES.map((e) => e[0]).join(', ')); body.mode = mode || 'linked-postflop';
    body.budgets = {};
    for (const s of STREETS) {
      const n = num(isObj(x.budgets) ? x.budgets[s] : ''), hi = Math.min(10000000, isInt(m.deals) ? m.deals : 10000000);
      if (!isInt(n) || n < 1000 || n > hi) p.push('Budget ' + s + ' must be a whole number 1000..' + hi + ' deals'); else body.budgets[s] = n;
    }
    const lim = (k, label, lo, hiDef, scale) => { const n = num(x[k]), hi = isInt(m[k === 'timeoutS' ? 'timeoutMs' : k]) ? Math.floor(m[k === 'timeoutS' ? 'timeoutMs' : k] / (scale || 1)) : hiDef; if (!isInt(n) || n < lo || n > Math.min(hi, hiDef)) { p.push(label + ' must be a whole number ' + lo + '..' + Math.min(hi, hiDef)); return null; } return n; };
    body.threads = lim('threads', 'Threads', 1, 4); body.memMiB = lim('memMiB', 'Memory (MiB)', 64, 16384);
    const t = lim('timeoutS', 'Time limit (s)', 1, 7200, 1000); body.timeoutMs = t === null ? null : t * 1000;
    body.evSamples = lim('evSamples', 'EV samples', 100, 2000000);
    body.chunkDeals = lim('chunkDeals', 'Training chunk (deals)', 1000, 10000000);
    body.store = x.store === 'scratch' ? 'scratch' : 'persistent';
    body.huFallback = x.huFallback === 'mw-mccfr' ? 'mw-mccfr' : 'refuse';
    if (x.engineId) body.engineId = String(x.engineId);
    if (x.streams === 'deal') { body.streams = 'deal'; const b = num(x.batchDeals); if (!isInt(b) || b < 1 || b > 64) p.push('Batch deals must be 1..64'); else body.batchDeals = b; if (isInt(b) && isInt(body.chunkDeals) && body.chunkDeals % b) p.push('Training chunk must be a multiple of the batch deals'); }
    if (x.label) body.label = String(x.label).slice(0, 120);
    return { ok: p.length === 0, body, problems: p };
  }
  /** The engine compatibility rows of GET engines/compatibility: [engineId, version, build, status, compatibility, routes, ranges, active]. */
  function engineRows(comp) {
    return arr(isObj(comp) ? comp.engines : null).map((e) => {
      const routes = isObj(e.routes) ? Object.entries(e.routes).map(([k, r]) => (ROUTE_FEATURES[k] || k) + ': ' + (r.ok ? 'yes' : 'no (' + (r.code || 'missing') + ': ' + arr(r.missing).join(', ') + ')')).join('; ') : '-';
      return [e.engineId, e.engineVersion || '-', e.build || '-', e.status || '-', e.usable ? 'compatible (identity ' + (e.identityVerified ? 'verified' : 'NOT verified') + ', ' + (e.capabilitiesSource || '?') + ')' : 'REJECTED ' + e.code + ': ' + (e.reason || ''), routes, e.ranges || '-', e.active ? 'ACTIVE' : ''];
    });
  }
  /** Progress lines of a 6.5 job view. */
  function progressRows(v) {
    const p = isObj(v) && isObj(v.progress) ? v.progress : {}, run = isObj(p.run) ? p.run : null;
    return [
      ['State', (v.state || '-') + (p.pauseRequested && v.state === 'running' ? ' (pause requested: stops at the next chunk boundary)' : '')],
      ['Stage', (p.stage || v.phase || '-') + (p.message ? ' - ' + p.message : '')],
      ['Deals completed (this job)', int(p.dealsCompleted)],
      ['Training run', run ? int(run.dealsDone) + ' / ' + int(run.dealsTarget) + ' deals, chunk ' + run.chunkIndex + ' of ' + run.chunkCount + ' (' + int(run.chunkDeals) + ' deals each)' + (fin(run.dealsPerSecond) ? ', ' + int(run.dealsPerSecond) + ' deals/s' : '') : 'none running'],
      ['Elapsed time', secs(p.elapsedMs) + (p.sessions > 1 ? ' over ' + p.sessions + ' sessions (paused and resumed)' : '')],
      ['Threads requested / used', (fin(p.threadsRequested) ? p.threadsRequested : '-') + ' / ' + (fin(p.threadsUsed) ? p.threadsUsed : '- (not reported yet)')],
      ['Solver memory (peak of the last chunk) / budget', mib(p.peakRssMiB) + ' / ' + mib(p.memMiB)],
      ['CPU busy (whole computer, all processes)', fin(p.cpuBusyShare) ? pct(p.cpuBusyShare, 0) + ' now, ' + pct(p.cpuBusyMax, 0) + ' max' : '-'],
      ['GPU', isObj(v.gpu) ? v.gpu.text : 'not used (CPU-only calculation)'],
      ['Free memory (computer) / service process', mib(p.freeMemoryMiB) + ' of ' + mib(p.totalMemoryMiB) + ' / ' + mib(p.serviceRssMiB)],
    ];
  }
  /** A fraction 0..1 for the progress bar (training run deals, else stages). */
  function progressFraction(v) {
    const p = isObj(v) && isObj(v.progress) ? v.progress : {}, run = isObj(p.run) ? p.run : null;
    if (v && v.state === 'done') return 1;
    return run && fin(run.dealsDone) && fin(run.dealsTarget) && run.dealsTarget > 0 ? Math.max(0, Math.min(1, run.dealsDone / run.dealsTarget)) : 0;
  }
  /** Readable text of a budget-stability check (analysis/quality.cjs checkBudgetStability: detail {freqB, freq2B, budget, budget2, actions}):
   *  the largest frequency change against its threshold and every action's frequency at B and 2B with fixed decimals. */
  function budgetDetailText(bs) {
    const d = isObj(bs) ? bs.detail : null;
    if (typeof d === 'string') return d;
    if (!isObj(d)) return '';
    const fb = arr(d.freqB), f2 = arr(d.freq2B), names = arr(d.actions);
    const per = fb.map((f, i) => (names[i] !== undefined ? String(names[i]) : 'action ' + (i + 1)) + ' ' + pct(f) + ' -> ' + pct(f2[i]));
    return (fin(d.budget) && fin(d.budget2) ? 'B ' + int(d.budget) + ' deals, 2B ' + int(d.budget2) + ' deals; ' : '') + (per.length ? 'action frequency at B -> 2B: ' + per.join(', ') : '');
  }
  function budgetStabilityText(bs) {
    const b = isObj(bs) ? bs : {}, frac = typeof b.unit === 'string' && /^frequency/.test(b.unit);
    const m = fin(b.measured) ? 'largest change of an action frequency ' + (frac ? pct(b.measured) : REP.fmtNum(b.measured, 4)) + (fin(b.threshold) ? ' (threshold ' + (frac ? pct(b.threshold) : REP.fmtNum(b.threshold, 4)) + ')' : '') : '';
    const dt = budgetDetailText(b);
    return 'Budget stability (analysis/quality.cjs): ' + (b.status || 'NOT RUN') + ([m, dt].filter(Boolean).length ? ' - ' + [m, dt].filter(Boolean).join('; ') : '');
  }
  /** Verification of a version 1 or 2 result in this browser (R.validate, the record, the decision point, the actions). The 6.4
   *  verifier (WorkbenchSolverAnalysisUI.verifyResult) is used for preflop-rooted results; for a postflop root its preflop translation
   *  checks do not apply and are listed as not checkable here. */
  function verifyResult65(result, v64, opts) {
    const r = isObj(result) ? result : {}, rootStreet = r.rootStreet || 'preflop';
    if (typeof v64 === 'function') {
      const out = v64(result, opts);
      if (rootStreet !== 'preflop') {
        out.checks = out.checks.map((c) => (/^translation:|^every action legal/.test(c.name) ? { name: c.name.replace(/ \(decision-validator\.js.*$/, ''), ok: true, notCheckable: true, detail: /^translation/.test(c.name) ? 'the postflop study (src/solver-translate-536.js with the linked ranges of the earlier stages) is re-derived by the Node tools only' : 'checked below with the root street' } : c));
        if (out.dp && out.dp.ok && Array.isArray(r.actions) && r.actions.length) { const dv = DV.validate(out.dp, r, { rootStreet }); out.checks.push({ name: 'every action legal for this decision (decision-validator.js, root street ' + rootStreet + ')', ok: dv.ok, notCheckable: false, detail: dv.problems.slice(0, 6).map((x) => x.code + ': ' + x.message).join('; ') }); }
        out.ok = out.checks.every((c) => c.ok || c.notCheckable) && out.checks.some((c) => !c.notCheckable);
        out.verdict = !out.ok ? 'rejected' : r.source && r.source.kind === 'none' ? 'verified' : 'structure-verified';
      }
      // an insufficiently trained result (qualityGate enforce) is a refusal that still carries its WITHHELD figures (source.detail.withheld),
      // and section 7.5 shows them labelled WITHHELD: numbers are shown, so the verdict is at most 'structure-verified' (the 6.4 rule:
      // 'verified' is left for a refusal with no numbers); the withheld figures themselves are listed as not checkable here
      const wh = isObj(r.source) && isObj(r.source.detail) && isObj(r.source.detail.withheld) ? arr(r.source.detail.withheld.actions) : [];
      if (wh.length) {
        out.checks.push({ name: 'withheld figures (frequencies and EVs of the insufficiently trained strategy, shown labelled WITHHELD)', ok: true, notCheckable: true, detail: 'not re-checked in a browser, and not by node tools/solver-analysis-0370m64.cjs verify-result either (it also reports such a result as STRUCTURE VERIFIED, with or without --recompute)' });
        out.numbersVerified = false;
        if (out.verdict === 'verified') out.verdict = 'structure-verified';
      }
      return out;
    }
    const sv = R.validate(result);
    return { ok: sv.ok, verdict: sv.ok ? 'structure-verified' : 'rejected', checks: [{ name: 'result format and honesty rules', ok: sv.ok, notCheckable: false, detail: sv.problems.slice(0, 6).map((x) => x.code + ': ' + x.message).join('; ') }] };
  }
  const helpers = Object.freeze({ VERSION, MODES, DEFAULT_RUN, QUICK, STREETS, readRun, engineRows, progressRows, progressFraction, budgetStabilityText, budgetDetailText, verifyResult65, refusalText });

  // ------------------------------------------------------------------------------------------------------------ the section
  function mount(win, doc) {
    const P = win.solverAnalysisPanel, panel = doc.getElementById('sa-panel'), honesty = doc.getElementById('sa-honesty');
    if (!P || !panel || !honesty) return null;
    const api = typeof P.api === 'function' ? P.api : null, U64 = win.WorkbenchSolverAnalysisUI || null;
    const el = (tag, text, cls) => { const n = doc.createElement(tag); if (text !== undefined && text !== null) n.textContent = String(text); if (cls) n.className = cls; return n; };
    const $ = (id) => doc.getElementById(id);
    const S = { comp: null, engines: null, hw: null, runs: [], view: null, poll: null, store: null, saved: [], shown: null, compare: null, status: null, inited: false, db: null, dbOut: null };

    function kv(parent, rows) { const t = el('table'); for (const [k, v] of rows) { const tr = el('tr'); tr.appendChild(el('th', k)); tr.appendChild(el('td', v)); t.appendChild(tr); } parent.appendChild(t); return t; }
    function table(parent, head, rows) { const t = el('table'), h = el('tr'); for (const x of head) h.appendChild(el('th', x)); t.appendChild(h); for (const r of rows) { const tr = el('tr'); for (const x of r) tr.appendChild(el('td', x === null || x === undefined ? '-' : x)); t.appendChild(tr); } parent.appendChild(t); return t; }
    function list(parent, items, empty) { const ul = el('ul'); if (!items.length) ul.appendChild(el('li', empty || '(none)')); for (const i of items) ul.appendChild(el('li', i)); parent.appendChild(ul); return ul; }
    function button(id, text, cls, onclick) { const b = el('button', text, cls || 'quiet'); b.id = id; b.type = 'button'; b.onclick = onclick; return b; }
    function field(parent, label, input) { const l = el('label', label + ' '); l.appendChild(input); parent.appendChild(l); return input; }
    function inputNum(id, value, min) { const i = el('input'); i.type = 'number'; i.id = id; i.min = String(min || 0); i.value = String(value); return i; }
    function select(id, options, value) { const s = el('select'); s.id = id; for (const [v, t] of options) { const o = el('option', t); o.value = v; s.appendChild(o); } if (value !== undefined) s.value = value; return s; }
    function download(name, text, type) { const a = doc.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; doc.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
    const say = (t, kind) => { const n = $('sa65-status'); n.textContent = t; n.dataset.kind = kind || ''; };
    const box = (id) => { const d = $(id); d.textContent = ''; return d; };
    async function call(rel, method, body) {
      if (!api) return { status: 0, json: { ok: false, code: 'no-service', message: 'not served by the local analysis service' } };
      try { const r = await api(rel, method, body); return { status: r.status, json: isObj(r.json) ? r.json : { ok: false, code: 'no-json', message: 'no JSON answer' } }; }
      catch (e) { return { status: 0, json: { ok: false, code: 'no-answer', message: String(e && e.message || e) } }; }
    }

    // ---- DOM ----
    const sec = el('div'); sec.id = 'sa65'; sec.setAttribute('aria-label', 'Engines, runs, store and compare');
    const style = el('style', CSS); sec.appendChild(style);
    sec.appendChild(el('h3', '7. Engines, runs, strategy store and compare (Milestone 6.5)'));
    const note = el('p', '', 'muted'); note.id = 'sa65-note'; sec.appendChild(note);
    let cur = sec; const part = (id, title) => { const d = el('div'); d.id = id; d.className = 'sa65-part'; sec.appendChild(d); d.appendChild(el('h4', title)); cur = d; };
    // 7.1 engines
    part('sa65-s-engines', '7.1 Engines');
    const act = el('p', 'Active engine: -'); act.id = 'sa65-active'; cur.appendChild(act);
    const how = el('p', '', 'muted'); how.id = 'sa66-active-how'; cur.appendChild(how);   // 0.37.0 Milestone 6.6: id, version, build and how chosen
    const eng = el('div'); eng.id = 'sa65-engines'; cur.appendChild(eng);
    let row = el('div', null, 'action-row');
    const engSel = field(row, 'Engine', select('sa65-engine-choice', []));
    row.appendChild(button('sa65-engine-select', 'Select this engine', 'quiet', () => engineChange('select')));
    row.appendChild(button('sa65-engine-rollback', 'Roll back to the previous engine', 'quiet', () => engineChange('rollback')));
    row.appendChild(button('sa65-engines-refresh', 'Refresh the engine list', 'quiet', () => refreshEngines()));
    cur.appendChild(row);
    // 7.2 hardware
    part('sa65-s-hardware', '7.2 Hardware, CPU, memory and GPU');
    const hw = el('div'); hw.id = 'sa65-hardware'; cur.appendChild(hw);
    row = el('div', null, 'action-row');
    row.appendChild(button('sa65-hw-probe', 'Probe the hardware (engine --hardware, GPU detection)', 'quiet', () => probeHardware()));
    row.appendChild(button('sa65-hw-apply', 'Apply the recommendation to the run settings', 'quiet', () => applyRecommendation()));
    cur.appendChild(row);
    // 7.3 run
    part('sa65-s-run', '7.3 Run: mode, budgets and threads');
    const dec = el('p', 'Decision: choose a hand and a decision point above (sections 2 and 3).'); dec.id = 'sa65-decision'; cur.appendChild(dec);
    row = el('div', null, 'sa65-grid');
    const modeSel = field(row, 'Mode', select('sa65-mode', MODES, DEFAULT_RUN.mode));
    const runEng = field(row, 'Engine for this run', select('sa65-run-engine', [['', 'the active engine']]));
    const bud = {}; for (const s of STREETS) bud[s] = field(row, 'Budget ' + s + ' (deals)', inputNum('sa65-b-' + s, DEFAULT_RUN.budgets[s], 1000));
    cur.appendChild(row);
    row = el('div', null, 'sa65-grid');
    const thr = field(row, 'Threads', inputNum('sa65-threads', DEFAULT_RUN.threads, 1));
    const mem = field(row, 'Memory (MiB)', inputNum('sa65-mem', DEFAULT_RUN.memMiB, 64));
    const tmo = field(row, 'Time limit (s)', inputNum('sa65-timeout', DEFAULT_RUN.timeoutS, 1));
    const evs = field(row, 'EV samples', inputNum('sa65-ev', DEFAULT_RUN.evSamples, 100));
    const chk = field(row, 'Training chunk (deals; pause / resume points)', inputNum('sa65-chunk', DEFAULT_RUN.chunkDeals, 1000));
    const str = field(row, 'Training streams', select('sa65-streams', [['shared', 'shared (one training thread)'], ['deal', 'deal (uses the threads)']], 'shared'));
    const bat = field(row, 'Batch deals', inputNum('sa65-batch', 1, 1));
    const sto = field(row, 'Strategy store', select('sa65-store', [['persistent', 'persistent (reuse and keep states)'], ['scratch', 'scratch (this job only)']], 'persistent'));
    const huf = field(row, 'Heads-up postflop', select('sa65-hufb', [['refuse', 'DCFR only (refused when the engine has no DCFR)'], ['mw-mccfr', 'MCCFR fallback (labelled mw-route-for-heads-up)']], 'refuse'));
    cur.appendChild(row);
    row = el('div', null, 'action-row');
    row.appendChild(button('sa65-run', 'Start run', 'primary', () => startRun()));
    row.appendChild(button('sa65-pause', 'Pause (at the next chunk)', 'quiet', () => control('pause')));
    row.appendChild(button('sa65-resume', 'Resume', 'quiet', () => control('resume')));
    row.appendChild(button('sa65-cancel', 'Cancel', 'danger', () => control('cancel')));
    cur.appendChild(row);
    // 7.4 progress
    part('sa65-s-progress', '7.4 Calculation progress');
    const bar = el('progress'); bar.id = 'sa65-bar'; bar.max = 1; bar.value = 0; cur.appendChild(bar);
    const prog = el('div'); prog.id = 'sa65-progress'; cur.appendChild(prog);
    // 7.5 result
    part('sa65-s-result', '7.5 Result of the run');
    const res = el('div'); res.id = 'sa65-result'; cur.appendChild(res);
    // 7.6 store
    part('sa65-s-store', '7.6 Strategy store and saved results');
    row = el('div', null, 'action-row');
    row.appendChild(button('sa65-store-refresh', 'Load the store contents', 'quiet', () => refreshStore()));
    row.appendChild(button('sa65-save', 'Save the shown result in the store', 'quiet', () => saveShown()));
    cur.appendChild(row);
    const stb = el('div'); stb.id = 'sa65-store-box'; cur.appendChild(stb);
    // 7.7 compare
    part('sa65-s-compare', '7.7 Compare two engines or two budgets on the same decision');
    row = el('div', null, 'sa65-grid');
    const cmpA = field(row, 'Result A', select('sa65-cmp-a', [])); const cmpB = field(row, 'Result B', select('sa65-cmp-b', []));
    cmpA.onchange = () => renderButtons();
    cur.appendChild(row);
    row = el('div', null, 'action-row');
    row.appendChild(button('sa65-compare', 'Compare A and B', 'primary', () => compare()));
    row.appendChild(button('sa65-show-a', 'Show Result A in 7.5', 'quiet', () => showChoice(cmpA.value)));
    row.appendChild(button('sa65-run-2b', 'Run A again at twice its budgets', 'quiet', () => startVariant('2b')));
    row.appendChild(button('sa65-run-other', 'Run A again on the engine chosen for this run', 'quiet', () => startVariant('engine')));
    cur.appendChild(row);
    const cmpOut = el('div'); cmpOut.id = 'sa65-compare-out'; cur.appendChild(cmpOut);
    // 7.8 export
    part('sa65-s-export', '7.8 Export the complete report');
    row = el('div', null, 'action-row');
    row.appendChild(button('sa65-export-json', 'Export report (.json)', 'quiet', () => exportReport('json')));
    row.appendChild(button('sa65-export-html', 'Export report (.html, offline, no external assets)', 'quiet', () => exportReport('html')));
    cur.appendChild(row);
    // 7.9 strategy database (0.37.0 Milestone 6.6, package U)
    part('sa66-s-database', '7.9 Strategy database: list, verify, export / import, prune and compare stored states');
    cur.appendChild(el('p', 'The persistent strategy store of the Workbench data folder. Verify checks every state\'s SHA-256 and REMOVES a state that fails (unless in use); prune removes states; import checks a bundle completely before anything is copied. Changes wait while an engine run is active.', 'muted'));
    row = el('div', null, 'sa65-grid');
    row.appendChild(button('sa66-db-refresh', 'Load the list', 'quiet', () => dbRefresh()));
    const dbEntry = field(row, 'Entry', select('sa66-db-entry', [['', '(all entries)']]));
    row.appendChild(button('sa66-db-verify', 'Verify (removes states that fail)', 'quiet', () => dbVerify()));
    row.appendChild(button('sa66-db-remove', 'Remove the chosen entry', 'danger', () => dbPrune('remove')));
    cur.appendChild(row);
    row = el('div', null, 'sa65-grid');
    const dbName = el('input'); dbName.type = 'text'; dbName.id = 'sa66-db-name'; dbName.value = 'strategies-' + new Date().toISOString().slice(0, 10); field(row, 'Export name', dbName);
    row.appendChild(button('sa66-db-export', 'Export the chosen entry (or all) as a bundle', 'quiet', () => dbExport()));
    cur.appendChild(row);
    row = el('div', null, 'sa65-grid');
    const dbBundle = el('input'); dbBundle.type = 'text'; dbBundle.id = 'sa66-db-bundle'; dbBundle.placeholder = 'absolute path of an exported bundle folder (made by Export) on the service computer'; field(row, 'Bundle to import', dbBundle);
    const dbAll = el('input'); dbAll.type = 'checkbox'; dbAll.id = 'sa66-db-all'; field(row, 'also states the active engine cannot reuse', dbAll);
    row.appendChild(button('sa66-db-import', 'Import the bundle', 'quiet', () => dbImport()));
    cur.appendChild(row);
    row = el('div', null, 'sa65-grid');
    const dbMaxN = field(row, 'Keep at most (entries)', inputNum('sa66-db-max-entries', '', 1)), dbMaxMiB = field(row, 'Keep at most (MiB)', inputNum('sa66-db-max-mib', '', 1));
    const dbIncompat = el('input'); dbIncompat.type = 'checkbox'; dbIncompat.id = 'sa66-db-incompat'; field(row, 'remove states the active engine cannot reuse', dbIncompat);
    row.appendChild(button('sa66-db-prune', 'Prune', 'danger', () => dbPrune('limits')));
    cur.appendChild(row);
    row = el('div', null, 'sa65-grid');
    const dbA = field(row, 'State A', select('sa66-db-a', [])), dbB = field(row, 'State B', select('sa66-db-b', []));
    row.appendChild(button('sa66-db-compare', 'Compare A and B', 'quiet', () => dbCompare()));
    cur.appendChild(row);
    const dbList = el('div'); dbList.id = 'sa66-db-list'; cur.appendChild(dbList);
    const dbOut = el('div'); dbOut.id = 'sa66-db-out'; cur.appendChild(dbOut);
    const st = el('p', '', 'muted'); st.id = 'sa65-status'; st.setAttribute('role', 'status'); sec.appendChild(st);   // 0.37.0 Milestone 6.6: after 7.9 (was the end of 7.8)
    panel.insertBefore(sec, honesty);

    // ---- engines ----
    function serviceOk() { return !!(api && S.status && isObj(S.status.engines) && S.status.engines.configured); }
    async function refreshStatus() { const r = await call('status'); S.status = r.status === 200 ? r.json : null; renderNote(); }
    function renderNote() {
      if (!api) note.textContent = 'Opened without the local analysis service: engines, runs and the store need RUN-SOLVER-ANALYSIS.cmd. Comparing and exporting results of this session works offline.';
      else if (!S.status) note.textContent = 'The local analysis service does not answer.';
      else if (!serviceOk()) note.textContent = 'This analysis service runs without the engine manager (started with RUN-SOLVER-ANALYSIS.cmd 5.35: the pinned EightMax 5.35 program, Milestone 6.4 mode): engines, runs and the store are not available; comparing and exporting results of this session works. RUN-SOLVER-ANALYSIS.cmd without 5.35 starts it with the engine manager.';
      else note.textContent = 'One engine run at a time, within the service maximum (threads ' + S.status.limits.maximum.threads + ', memory ' + S.status.limits.maximum.memMiB + ' MiB, deals ' + int(S.status.limits.maximum.deals) + ' per stage). States stay outside the application folder.';
      note.dataset.state = serviceOk() ? 'engines' : api ? 'no-engines' : 'offline';
      renderButtons();
    }
    async function refreshEngines() {
      if (!serviceOk()) { renderEngines(); return; }
      const r = await call('engines/compatibility');
      S.comp = r.status === 200 ? r.json : null;
      if (!S.comp) say(refusalText('Engine list', r.status, r.json), 'error');
      renderEngines();
    }
    function renderEngines() {
      const b = box('sa65-engines'); engSel.textContent = ''; runEng.textContent = ''; const o0 = el('option', 'the active engine'); o0.value = ''; runEng.appendChild(o0);
      const c = S.comp;
      const ie = V.engineInEffect(c); how.textContent = ie.text; how.dataset.how = ie.ok ? ie.how : '';   // 0.37.0 Milestone 6.6: id, version, build, how chosen
      if (!c) { act.textContent = 'Active engine: - (' + (serviceOk() ? 'not loaded' : 'no engine manager') + ')'; act.dataset.engine = ''; b.appendChild(el('p', 'No engine list.', 'muted')); renderButtons(); return; }
      const cur = isObj(c.current) && c.current.engineId ? c.current : null, ce = cur ? arr(c.engines).find((e) => e.engineId === cur.engineId) : null;
      act.textContent = 'Active engine: ' + (cur ? cur.engineId + (ce ? ' (EightMax ' + ce.engineVersion + ', build ' + ce.build + ', ' + ce.status + ', ' + (ce.label || '') + ')' : '') + ' - ' + cur.how : 'none (' + (c.current && c.current.code) + ': ' + (c.current && c.current.message) + ')');
      act.dataset.engine = cur ? cur.engineId : ''; act.className = cur ? 'sa-good' : 'sa-bad';
      const t = table(b, ['Engine', 'Version', 'Build', 'Status', 'Compatibility', 'Routes it can run', 'Ranges', ''], engineRows(c)); t.id = 'sa65-engine-table';
      for (const e of arr(c.engines)) { const o = el('option', e.engineId + (e.usable ? '' : ' (rejected: ' + e.code + ')')); o.value = e.engineId; o.disabled = !e.usable; engSel.appendChild(o); if (e.usable) { const o2 = el('option', e.engineId + ' (' + e.engineVersion + ')'); o2.value = e.engineId; runEng.appendChild(o2); } }
      const sel = arr(c.engines).find((e) => e.usable && !e.active); if (sel) engSel.value = sel.engineId;
      const sl = isObj(c.selection) ? c.selection : {};
      b.appendChild(el('p', 'Selection: ' + (sl.selected ? sl.selected : 'none (the default engine is used)') + '; previous: ' + (sl.previous || 'none') + '. Selecting or rolling back changes only the Workbench data dir, never the package; a rejected engine is never replaced silently.', 'muted'));
      // 0.37.0 Milestone 6.6: what the rejection codes mean
      const rej = arr(c.engines).filter((e) => !e.usable && e.code).map((e) => ({ code: e.code, where: 'engine ' + e.engineId }));
      if (rej.length) { const t2 = table(b, V.EXPL_HEAD, X.explainList(rej).map((x) => [x.code, x.kindText, rej.filter((y) => y.code === x.code).map((y) => y.where).join(', '), x.meaning, x.action])); t2.id = 'sa66-engine-explain'; t2.className = 'sa66-explain'; }
      renderButtons();
    }
    async function engineChange(what) {
      const r = what === 'select' ? await call('engines/select', 'POST', { engineId: engSel.value }) : await call('engines/rollback', 'POST', {});
      if (r.status === 200) say((what === 'select' ? 'Selected ' : 'Rolled back to ') + r.json.selected + ' (previous ' + (r.json.previous || 'none') + ').', 'ok');
      else say(refusalText((what === 'select' ? 'Select' : 'Roll back') + ' refused', r.status, r.json), 'error');
      S.hw = null; await refreshEngines(); renderHardware();
    }

    // ---- hardware ----
    async function probeHardware() {
      if (!serviceOk()) return;
      const id = runEng.value || (S.comp && S.comp.current ? S.comp.current.engineId : '');
      const r = await call('hardware?refresh=1' + (id ? '&engineId=' + encodeURIComponent(id) : ''));   // the button always probes again
      if (r.status === 200) { S.hw = r.json; say('Hardware probed for ' + (r.json.engineId || 'the active engine') + (r.json.hardwareCode ? ' (no --hardware: ' + r.json.hardwareCode + ')' : '') + '.', 'ok'); }
      else say(refusalText('Hardware', r.status, r.json), 'error');
      renderHardware();
    }
    function renderHardware() {
      const b = box('sa65-hardware'), h = S.hw;
      if (!h) { b.appendChild(el('p', serviceOk() ? 'Not probed yet (Probe the hardware).' : 'Needs the analysis service with the engine manager.', 'muted')); renderButtons(); return; }
      const x = isObj(h.hardware) ? h.hardware : null, rec = isObj(h.recommendation) ? h.recommendation : null, w = isObj(h.workbench) ? h.workbench : {};
      const t = kv(b, [
        ['Engine', (h.engineId || '-') + (h.engineVersion ? ' (' + h.engineVersion + ')' : '')],
        ['Engine --hardware', x ? x.logicalProcessors + ' logical processors, ' + int(x.physicalMemoryMiB) + ' MiB memory, ' + int(x.availableMemoryMiB) + ' MiB available' : 'not available: ' + (h.hardwareCode || '-') + (h.hardwareMessage ? ' - ' + h.hardwareMessage : '')],
        ['Recommendation (advice)', rec ? 'threads ' + rec.threadsShared + ' (shared streams) / ' + rec.threadsDeal + ' (deal streams), batch deals ' + rec.batchDeals + ', memory ' + int(rec.memMiB) + ' MiB' + (rec.cappedByService ? ' (lowered to the service maximum)' : '') + ' - ' + rec.source : '-'],
        ['Basis', rec && rec.basis ? rec.basis : '-'],
        ['CPU and memory (service computer)', w.logicalProcessors + ' logical processors, ' + int(w.totalMemoryMiB) + ' MiB, ' + int(w.freeMemoryMiB) + ' MiB free (' + (w.source || '') + ')'],
        ['GPU', isObj(h.gpu) ? h.gpu.text : '-'],
        ['Service maximum', 'threads ' + h.serviceMaximum.threads + ', memory ' + int(h.serviceMaximum.memMiB) + ' MiB'],
        ['Probed', (h.probedAt || '-') + (h.cached ? ' (kept result of this engine build, ' + secs(h.cachedAgeMs) + ' old; the Probe button probes again)' : ' (probed now)')],
      ]);
      t.id = 'sa65-hw-table';
      renderButtons();
    }
    function applyRecommendation() {
      const rec = S.hw && isObj(S.hw.recommendation) ? S.hw.recommendation : null; if (!rec) return;
      const deal = str.value === 'deal';
      thr.value = String(deal ? rec.threadsDeal : rec.threadsShared); mem.value = String(rec.memMiB); if (deal) bat.value = String(rec.batchDeals);
      say('Applied the recommendation: threads ' + thr.value + ', memory ' + mem.value + ' MiB' + (deal ? ', batch deals ' + bat.value : '') + ' (' + rec.source + ').', 'ok');
    }

    // ---- runs ----
    function currentDecision() {
      const dp = P.decisionPoint, hands = P.hands || [];
      if (!dp || !dp.ok) return null;
      const h = hands.find((x) => x.key === dp.recordKey); return h ? { rec: h.rec, key: h.key, k: dp.actionIndex, dp } : null;
    }
    function renderDecision() {
      const d = currentDecision();
      dec.textContent = d ? 'Decision: ' + d.key + ', action ' + d.k + ' - ' + d.dp.street + ', ' + d.dp.hero.position + ' with ' + d.dp.hero.cards.join(' ') + ' (' + d.dp.seats.filter((s) => s.status !== 'folded').length + ' players in the hand).' : 'Decision: choose a hand and a decision point above (sections 2 and 3).';
      renderButtons();
    }
    function formValues(extra) {
      const v = { mode: modeSel.value, budgets: {}, threads: thr.value, memMiB: mem.value, timeoutS: tmo.value, evSamples: evs.value, chunkDeals: chk.value, store: sto.value, huFallback: huf.value, engineId: runEng.value, streams: str.value, batchDeals: bat.value };
      for (const s of STREETS) v.budgets[s] = bud[s].value;
      return Object.assign(v, extra || {});
    }
    async function startRun(over, decision) {
      const d = decision && decision.rec && isInt(decision.k) ? decision : currentDecision(); if (!d || !serviceOk()) return;
      const rr = readRun(formValues(), S.status.limits.maximum); if (!rr.ok) { say('Not started: ' + rr.problems.join('; '), 'error'); return; }
      const body = Object.assign(rr.body, over || {}, { record: d.rec, actionIndex: d.k });
      const r = await call('runs', 'POST', body);
      if (r.status !== 202) { say(refusalText('Run refused', r.status, r.json), 'error'); return; }
      S.view = { id: r.json.runId, state: 'running', progress: {} }; say('Run ' + r.json.runId + ' started (' + body.mode + ', action ' + d.k + (body.label ? ', ' + body.label : '') + ').', 'ok');
      renderProgress(); renderButtons(); poll();
    }
    async function startVariant(kind) {
      // the run chosen as Result A (else the shown run), again at twice its budgets or on the engine chosen for this run
      const a = cmpA.value && cmpA.value.startsWith('run:') ? cmpA.value.slice(4) : S.shown && S.shown.view ? S.shown.view.id : null; if (!a) return;
      const r = await call('runs/' + a); if (r.status !== 200) { say('Run ' + a + ' not found (' + r.status + ').', 'error'); return; }
      const v = r.json, b = Object.assign({}, v.request.budgets); if (kind === '2b') for (const k of Object.keys(b)) b[k] = Math.min(b[k] * 2, 10000000);
      const over = { mode: v.request.mode, budgets: b, threads: v.request.threads, memMiB: v.request.memMiB, evSamples: v.request.evSamples, chunkDeals: v.request.chunkDeals, store: v.request.store, huFallback: v.request.huFallback,
        engineId: kind === 'engine' ? runEng.value || undefined : v.engine ? v.engine.engineId : undefined, label: (kind === '2b' ? 'twice the budgets of ' : 'other engine than ') + a };
      startRun(over, { rec: v.decision && (P.hands || []).find((h) => h.key === v.decision.recordKey) ? (P.hands || []).find((h) => h.key === v.decision.recordKey).rec : null, k: v.decision ? v.decision.actionIndex : null });
    }
    async function control(what) {
      if (!S.view) return;
      const r = await call('runs/' + S.view.id + '/' + what, 'POST', {});
      if (r.status === 200 || r.status === 202) say(what + ': ' + r.json.state + '.', 'ok'); else say(refusalText(what + ' refused', r.status, r.json), 'error');
      if (what === 'resume' && (r.status === 202)) { S.view.state = 'running'; poll(); }
      if (what === 'cancel' && r.status === 200) await fetchView();
      renderButtons();
    }
    async function fetchView() {
      if (!S.view) return null;
      const r = await call('runs/' + S.view.id);
      if (r.status === 200) S.view = r.json;
      return r;
    }
    async function poll() {
      clearTimeout(S.poll); if (!S.view) return;
      await fetchView(); renderProgress(); renderButtons();
      if (S.view.state === 'running') { S.poll = setTimeout(poll, 400); return; }
      if (S.view.result) show({ view: S.view, result: S.view.result, origin: 'run ' + S.view.id, convergence: S.view.convergence });
      say('Run ' + S.view.id + ' ' + S.view.state + (S.view.error ? ' (' + S.view.error.code + ': ' + S.view.error.message + ')' : '') + '.', S.view.state === 'done' ? 'ok' : S.view.state === 'paused' ? '' : 'error');
      refreshRuns();
    }
    function renderProgress() {
      const b = box('sa65-progress'), v = S.view;
      if (!v) { b.appendChild(el('p', 'No run yet.', 'muted')); bar.value = 0; return; }
      bar.value = progressFraction(v); b.dataset.state = v.state || '';
      const t = kv(b, [['Run', v.id + (v.engine ? ' on ' + v.engine.engineId + ' (EightMax ' + v.engine.engineVersion + ', build ' + (v.engine.build || '?') + ')' : '')]].concat(progressRows(v))); t.id = 'sa65-progress-table';
      // 0.37.0 Milestone 6.6: speed, ETA (with its basis; never guessed) and the time limits
      const eta = V.progressEta(v); if (eta.rows.length) { const te = kv(b, eta.rows); te.id = 'sa66-eta'; te.dataset.eta = eta.etaSeconds === null ? '' : String(Math.round(eta.etaSeconds)); }
      if (arr(v.trainings).length) { const tt = table(b, ['State', 'How', 'Deals', 'Chunks', 'Threads requested / used', 'Peak memory', 'Time'], v.trainings.map((x) => [REP.short(x.key), x.how, int(x.deals), x.chunks || '-', (x.threadsRequested || '-') + ' / ' + (fin(x.threadsUsed) ? x.threadsUsed : '-'), mib(x.peakRssMiB), secs(x.ms)])); tt.id = 'sa65-trainings'; }
    }
    async function refreshRuns() {
      if (!serviceOk()) return;
      const r = await call('runs'); S.runs = r.status === 200 ? arr(r.json.runs) : []; renderCompareChoices();
    }
    function renderButtons() {
      const on = serviceOk(), v = S.view, running = !!(v && v.state === 'running'), paused = !!(v && v.state === 'paused');
      $('sa65-engine-select').disabled = !on || running || !S.comp; $('sa65-engine-rollback').disabled = !on || running || !S.comp; $('sa65-engines-refresh').disabled = !on;
      $('sa65-hw-probe').disabled = !on || running; $('sa65-hw-apply').disabled = !(S.hw && S.hw.recommendation);
      $('sa65-run').disabled = !on || running || paused || !currentDecision(); $('sa65-pause').disabled = !running || !!(v.progress && v.progress.pauseRequested); $('sa65-resume').disabled = !paused; $('sa65-cancel').disabled = !(running || paused);
      $('sa65-store-refresh').disabled = !on; $('sa65-save').disabled = !(on && S.shown && S.shown.view);
      $('sa65-run-2b').disabled = !(on && ((S.shown && S.shown.view) || String(cmpA.value).startsWith('run:'))) || running || paused; $('sa65-run-other').disabled = $('sa65-run-2b').disabled;
      $('sa65-export-json').disabled = !S.shown && !S.compare; $('sa65-export-html').disabled = $('sa65-export-json').disabled;
      for (const i of [modeSel, runEng, thr, mem, tmo, evs, chk, str, bat, sto, huf].concat(Object.values(bud))) i.disabled = !on || running;
      // 0.37.0 Milestone 6.6 (package U): the strategy database (changes wait while an engine run is active; the service refuses them too)
      const dbn = S.db && isObj(S.db.persistent) ? arr(S.db.persistent.entries).length : 0;
      $('sa66-db-refresh').disabled = !on; $('sa66-db-verify').disabled = !on || running || !S.db; $('sa66-db-remove').disabled = !on || running || !dbn; $('sa66-db-export').disabled = !on || running || !dbn;
      $('sa66-db-import').disabled = !on || running; $('sa66-db-prune').disabled = !on || running || !S.db; $('sa66-db-compare').disabled = !on || dbn < 1;
      for (const i of [dbEntry, dbName, dbBundle, dbAll, dbMaxN, dbMaxMiB, dbIncompat, dbA, dbB]) i.disabled = !on;
    }

    // ---- result ----
    function show(entry) {
      const verification = verifyResult65(entry.result, U64 ? U64.verifyResult : null, { findRecord: (k) => { const h = (P.hands || []).find((x) => x.key === k); return h ? h.rec : null; } });
      S.shown = Object.assign({}, entry, { verification }); renderResult(); renderCompareChoices(); renderButtons();
    }
    function renderResult() {
      const b = box('sa65-result'), e = S.shown;
      if (!e) { b.appendChild(el('p', 'No result of a 6.5 run shown yet.', 'muted')); return; }
      const r = e.result, v = e.view || null, conv = e.convergence || null, q = isObj(r.coverage) && isObj(r.coverage.quality) ? r.coverage.quality : {};
      const head = el('p', 'Shown: ' + e.origin + ' - ' + (isObj(r.input) ? r.input.recordKey + ', action ' + r.input.actionIndex : '') + ' - verified in this browser: ' + e.verification.verdict, e.verification.ok ? 'sa-good' : 'sa-bad'); head.id = 'sa65-verdict'; head.dataset.verdict = e.verification.verdict; b.appendChild(head);
      const vl = list(b, e.verification.checks.map((c) => (c.notCheckable ? 'not checkable here: ' : c.ok ? 'ok: ' : 'FAILED: ') + c.name + (c.detail ? ' - ' + c.detail : ''))); vl.id = 'sa65-checks';
      const src = REP.strategySource(r, { origin: e.view ? 'job' : e.saved ? 'saved' : 'file', job: v ? { trainings: v.trainings } : null, saved: e.saved ? { storeKeys: e.saved.storeKeys, storeChecks: e.storeChecks } : null });
      const sp = el('p', 'Strategy source: ' + src.text + ' - ' + (isObj(r.source) ? r.source.label : ''), src.kind === 'none' ? 'sa-bad' : 'sa-good'); sp.id = 'sa65-source'; sp.dataset.kind = src.kind; b.appendChild(sp);
      const e0 = REP.engineOf(r);
      kv(b, [['Engine', (e0.engineId || '-') + ' (EightMax ' + (e0.version || '?') + ', build ' + (e0.build || '?') + ', ' + (e0.label || '') + ', identity ' + (e0.identityVerified ? 'verified' : 'NOT verified') + ')'],
        ['Route / root street', (REP.ROUTE_TEXT[r.route] || r.route || '-') + ' / ' + (r.rootStreet || '-')],
        ['Result class (analyzer)', V.classText(r.resultClass)], ['Result class (quality checks)', conv && conv.classification ? conv.classification.resultClass + ' - ' + conv.classification.rule : 'NOT RUN (computed by the service for its runs)'],
        ['Coverage status', isObj(r.coverage) ? r.coverage.status : '-']]).id = 'sa65-summary';
      const kind = isObj(r.source) ? r.source.kind : 'none';
      const withheld = isObj(r.source) && isObj(r.source.detail) && isObj(r.source.detail.withheld) ? arr(r.source.detail.withheld.actions) : [];
      const acts = arr(r.actions).length ? r.actions : withheld;
      if (kind === 'none' && !withheld.length) b.appendChild(el('p', 'No recommendation (' + (isObj(r.coverage) ? r.coverage.status : 'none') + ').', 'sa-bad'));
      if (!e.verification.ok) b.appendChild(el('p', 'This result failed the verification above: its frequencies and EVs are NOT shown.', 'sa-bad'));
      else if (acts.length) {
        if (withheld.length && !arr(r.actions).length) b.appendChild(el('p', 'WITHHELD: the quality checks failed; these figures are shown for inspection only and are no recommendation.', 'sa-bad'));
        const t = table(b, ['Action', 'Frequency', 'EV (bb)', 'EV std. error', '95 % interval (bb)', 'EV status', 'EV fallback share'], acts.map((a) => [a.label || a.id, pct(a.frequency), f3(a.evBB), f3(a.evStdErr), ci(REP.evInterval(a)), a.evStatus || '-', fin(a.fallbackShare) ? pct(a.fallbackShare) : '-']));
        t.id = 'sa65-actions';
      }
      const fb = el('p', 'Fallback influence on the EVs: ' + (q.influence || '-') + (fin(q.maxFallbackShare) ? ' (largest action fallback share ' + pct(q.maxFallbackShare) + ')' : '') + (q.reachUsesUniform !== undefined && q.reachUsesUniform !== null ? '; hero reach uses the uniform start: ' + (q.reachUsesUniform ? 'yes' : 'no') : '')); fb.id = 'sa65-fallback'; b.appendChild(fb);
      // 0.37.0 Milestone 6.6 (package Q, design 3.2 items 1, 2 and 4): fallback by action and the EV runs (two-stage EV, EV policy)
      const fba = REP.fallbackByActionRows(r), fbp = el('p', fba.text, fba.available ? '' : 'muted'); fbp.id = 'sa66-fallback-text'; b.appendChild(fbp);
      if (fba.rows.length) table(b, fba.head, fba.rows).id = 'sa66-fallback-by-action';
      const evr = REP.evRunRows(r), evp = el('p', evr.text, evr.decision === 'capped' || evr.decision === 'secondFailed' ? 'sa-warn' : evr.available ? '' : 'muted'); evp.id = 'sa66-ev-runs-text'; b.appendChild(evp);
      if (evr.rows.length) table(b, evr.head, evr.rows).id = 'sa66-ev-runs';
      const ej = V.evJudged(r), ejp = el('p', ej.text); ejp.id = 'sa66-ev-judged'; ejp.dataset.judged = ej.judged || ''; b.appendChild(ejp);   // package U: which EV run was judged
      // 0.37.0 Milestone 6.6 (package H, design 4 items 4 and 6): an ABSTRACTED heads-up tree (never silent) and the DCFR time limit
      const ab = REP.abstractionRows(r), abp = el('p', ab.text, ab.abstracted ? 'sa-warn' : 'muted'); abp.id = 'sa66-abstraction-text'; b.appendChild(abp);
      if (ab.rows.length) table(b, ab.head, ab.rows).id = 'sa66-abstraction';
      if (ab.attempts.length) table(b, ['Stage', 'Street', 'Level tried', 'Estimate', 'Fits', 'Memory limit'], ab.attempts).id = 'sa66-abstraction-attempts';
      const tl = REP.timeLimitRows(r), tlp = el('p', tl.text, tl.available ? '' : 'muted'); tlp.id = 'sa66-time-limit-text'; b.appendChild(tlp);
      if (tl.rows.length) table(b, tl.head, tl.rows).id = 'sa66-time-limit';
      // linked stages
      const rows = REP.stageRows(r);
      b.appendChild(el('h4', 'Linked analysis: every street stage with its route and figures'));
      if (rows.length) {
        const t = table(b, ['Stage', 'Street', 'Route', 'Budget', 'Deals / iterations', 'Store', 'Time', 'Peak memory', 'Threads req. / used', 'Rows / table', 'Range fallback (largest seat share)', 'Exploitability', 'State SHA-256'],
          rows.map((s) => [s.index + (s.final ? ' (final)' : ''), s.street, s.routeText + (s.abstraction ? ' - ABSTRACTED tree (' + s.abstraction + ')' : ''), int(s.budget), int(s.deals) + (fin(s.iterations) ? ' / ' + int(s.iterations) : ''), s.store || '-', secs(s.trainMs), mib(s.peakRssMiB),
            (fin(s.threadsRequested) ? s.threadsRequested : '-') + ' / ' + (fin(s.threadsUsed) ? s.threadsUsed : '-'), int(s.rows) + (fin(s.tableMiB) ? ' / ' + mib(s.tableMiB) : ''), fin(s.rangeFallbackMax) ? pct(s.rangeFallbackMax) : '-',
            fin(s.exploitabilityPct) ? s.exploitabilityPct + ' % of the pot' + (s.targetReached === false ? ' (target not reached)' : '') : '-', REP.short(s.stateSha256)]));
        t.id = 'sa65-stages';
      } else b.appendChild(el('p', 'No stage was calculated (' + (isObj(r.coverage) ? r.coverage.status : '-') + ').', 'muted')).id = 'sa65-stages';
      const rates = V.stageRates(r, v ? v.trainings : null); if (rates.length) { b.appendChild(el('h4', 'Measured speed per stage (after it ran)')); table(b, V.RATE_HEAD, rates).id = 'sa66-rates'; }   // package U
      // convergence
      b.appendChild(el('h4', 'Convergence (analysis/quality.cjs)'));
      // 0.37.0 Milestone 6.6 (package U): the summary - heads-up exploitability (within the solved tree), value stability (reported, never a gate)
      table(b, V.CONV_HEAD, V.convergenceRows(r, conv)).id = 'sa66-convergence-summary';
      if (conv && arr(conv.checks).length) {
        const t = table(b, ['Check', 'Status', 'Measured', 'Threshold', 'Detail'], conv.checks.map((c) => [c.id, c.status, c.measured === null || c.measured === undefined ? '-' : clip(JSON.stringify(c.measured), 120), c.threshold === null || c.threshold === undefined ? '-' : (typeof c.threshold === 'object' ? clip(JSON.stringify(c.threshold), 80) : String(c.threshold)) + (c.unit ? ' ' + c.unit : ''), (typeof c.detail === 'string' ? c.detail : c.detail === null || c.detail === undefined ? '' : c.id === 'budget-stability' ? budgetDetailText(c) : clip(JSON.stringify(c.detail), 200)) + (c.method ? ' [' + c.method + ']' : '')]));
        t.id = 'sa65-convergence';
        const cl = el('p', 'Result class: ' + conv.classification.resultClass + ' (' + conv.classification.rule + ')' + (arr(conv.classification.reasons).length ? ' - ' + conv.classification.reasons.join('; ') : ''), conv.classification.resultClass === 'approximate' || conv.classification.resultClass === 'exact' ? 'sa-good' : 'sa-warn'); cl.id = 'sa65-class'; b.appendChild(cl);
      } else if (conv && conv.classification) { const p = el('p', 'Convergence checks: none applies - the result has no strategy. Result class: ' + conv.classification.resultClass + ' (' + conv.classification.rule + ').', 'sa-warn'); p.id = 'sa65-convergence'; b.appendChild(p); }
      else { const p = el('p', 'Convergence checks: NOT RUN for this result (the service computes them for its own runs).', 'muted'); p.id = 'sa65-convergence'; b.appendChild(p); }
      // limitations
      const lim = REP.limitations(r, { convergence: conv, verification: e.verification, gpu: v ? v.gpu : null });
      b.appendChild(el('h4', 'Limitations'));
      b.appendChild(el('p', 'Assumptions of the model:')); list(b, lim.assumptions, 'none recorded').id = 'sa65-assumptions';
      b.appendChild(el('p', 'Refusals and errors (reason codes):')); list(b, lim.refusals.map((x) => x.code + ': ' + x.message), 'none').id = 'sa65-refusals';
      b.appendChild(el('p', 'NOT RUN / not checkable here:')); list(b, lim.notRun, 'none').id = 'sa65-notrun';
      const warn = list(b, (isObj(r.coverage) ? arr(r.coverage.warnings) : []).filter((w) => w.code !== 'model-assumption').map((w) => 'WARNING ' + w.code + ': ' + w.message), 'No other warnings.'); warn.id = 'sa65-warnings';
      // 0.37.0 Milestone 6.6 (package U): every code of this result in plain language (one table, src/solver-explain-0370m66.js)
      b.appendChild(el('h4', 'What the codes mean (plain language)'));
      const ex = V.explanationRows(r, conv, lim.refusals.map((x) => ({ code: x.code, where: 'refusal / error', message: x.message })));
      const xt = table(b, ex.head, ex.rows); xt.id = 'sa66-explain'; xt.className = 'sa66-explain';
      const hp = el('p', REP.HONESTY, 'sa-banner'); hp.id = 'sa65-honesty'; b.appendChild(hp);
    }

    // ---- store ----
    async function refreshStore() {
      if (!serviceOk()) return;
      const r = await call('store'); S.store = r.status === 200 ? r.json : null;
      if (!S.store) say(refusalText('Store', r.status, r.json), 'error'); else S.saved = arr(S.store.results);
      renderStore(); renderCompareChoices();
    }
    function renderStore() {
      const b = box('sa65-store-box'), s = S.store;
      if (!s) { b.appendChild(el('p', 'Not loaded.', 'muted')); return; }
      const p = isObj(s.persistent) ? s.persistent : {};
      b.appendChild(el('p', 'Persistent store ' + (p.dir || '-') + ': ' + arr(p.entries).length + ' stored state(s), ' + mib(fin(p.totalBytes) ? p.totalBytes / 1048576 : null) + (p.code ? ' (' + p.code + ': ' + p.message + ')' : '') + '; paused or interrupted training runs: ' + arr(p.runs).length + '.'));
      const t = table(b, ['State key', 'Deals', 'Build', 'Streams', 'Size', 'Origin', 'Last used', 'In use'], arr(p.entries).map((x) => [REP.short(x.key), int(x.deals), x.build, x.actionStreams, mib(x.bytes / 1048576), x.origin, x.lastUsed || '-', x.inUse ? 'yes' : 'no'])); t.id = 'sa65-store-entries';
      b.appendChild(el('p', 'Saved results (' + (s.resultsDir || '-') + '):'));
      const t2 = table(b, ['Saved result', 'Saved at', 'Decision', 'Engine', 'Mode', 'Class', ''], []); t2.id = 'sa65-saved';
      for (const x of S.saved) {
        const tr = el('tr'); for (const c of [x.id, x.savedAt, x.decision ? x.decision.recordKey + ' action ' + x.decision.actionIndex : '-', x.engine ? x.engine.engineId : '-', x.mode || '-', x.resultClass || '-']) tr.appendChild(el('td', c));
        const td = el('td'), bt = button('sa65-load-' + x.id, 'Load', 'small quiet', () => loadSaved(x.id)); td.appendChild(bt); tr.appendChild(td); t2.appendChild(tr);
      }
    }
    async function saveShown() {
      if (!S.shown || !S.shown.view) return;
      const r = await call('store/results', 'POST', { runId: S.shown.view.id });
      if (r.status === 200) say('Saved as ' + r.json.id + ' (store states kept: ' + arr(r.json.storeKeys).length + ').', 'ok'); else say(refusalText('Save refused', r.status, r.json), 'error');
      await refreshStore();
    }
    async function loadSaved(id) {
      const r = await call('store/results/' + encodeURIComponent(id));
      if (r.status !== 200) { say(refusalText('Load refused', r.status, r.json), 'error'); return; }
      const s = r.json.saved, sc = arr(r.json.storeChecks);
      show({ result: s.result, origin: 'saved result ' + s.id, convergence: s.convergence, saved: s, storeChecks: sc, view: null });
      say('Loaded ' + s.id + ': store states ' + (sc.length ? sc.map((c) => REP.short(c.key) + ' ' + (c.ok ? 'present and intact' : c.code)).join(', ') : 'not kept (scratch store)') + '.', sc.every((c) => c.ok) ? 'ok' : 'error');
    }

    // ---- compare ----
    function choices() {
      const out = [];
      for (const v of S.runs) if (v.state === 'done' || v.state === 'cancelled' || v.state === 'failed') out.push(['run:' + v.id, 'run ' + v.id + ' - ' + (v.engine ? v.engine.engineId : '?') + ', ' + (v.decision ? v.decision.recordKey + ' a' + v.decision.actionIndex : '') + ', ' + v.mode + ' budgets ' + Object.values(isObj(v.request) && isObj(v.request.budgets) ? v.request.budgets : {}).join('/')]);
      for (const s of S.saved) out.push(['saved:' + s.id, 'saved ' + s.id + ' - ' + (s.engine ? s.engine.engineId : '?') + ', ' + (s.decision ? s.decision.recordKey + ' a' + s.decision.actionIndex : '')]);
      for (const e of arr(P.entries)) out.push(['entry:' + e.id, 'session result #' + e.id + ' (' + e.origin + ')']);
      return out;
    }
    function renderCompareChoices() {
      const ch = choices(), a = cmpA.value, b = cmpB.value;
      for (const s of [cmpA, cmpB]) { s.textContent = ''; for (const [v, t] of ch) { const o = el('option', t); o.value = v; s.appendChild(o); } }
      if (ch.some((c) => c[0] === a)) cmpA.value = a; else if (ch.length > 1) cmpA.value = ch[ch.length > 1 ? 1 : 0][0];
      if (ch.some((c) => c[0] === b)) cmpB.value = b; else if (ch.length) cmpB.value = ch[0][0];
      $('sa65-compare').disabled = ch.length < 2;
      $('sa65-show-a').disabled = ch.length < 1;
    }
    async function showChoice(v) {
      const k = String(v).slice(0, String(v).indexOf(':')), id = String(v).slice(String(v).indexOf(':') + 1);
      if (k === 'saved') return loadSaved(id);
      if (k === 'entry') { const e = arr(P.entries).find((y) => String(y.id) === id); if (e) { show({ result: e.result, origin: 'session result #' + e.id + ' (' + e.origin + ')', convergence: null, view: null, file: true }); say('Shown: session result #' + e.id + '.', 'ok'); } return; }
      const r = await call('runs/' + id); if (r.status === 200 && r.json.result) { show({ view: r.json, result: r.json.result, origin: 'run ' + id, convergence: r.json.convergence }); say('Shown: run ' + id + '.', 'ok'); }
    }
    async function compare() {
      const ref = (v) => { const [k, id] = [v.slice(0, v.indexOf(':')), v.slice(v.indexOf(':') + 1)]; return k === 'run' ? { runId: id } : k === 'saved' ? { savedId: id } : { entry: id }; };
      const a = ref(cmpA.value), b = ref(cmpB.value);
      let c = null;
      if (!a.entry && !b.entry && serviceOk()) { const r = await call('compare', 'POST', { a, b }); if (r.status === 200) c = r.json.compare; else { say(refusalText('Compare refused', r.status, r.json), 'error'); return; } }
      else {
        const res = async (x) => { if (x.entry) { const e = arr(P.entries).find((y) => String(y.id) === x.entry); return e ? e.result : null; } const r = await call(x.runId ? 'runs/' + x.runId : 'store/results/' + x.savedId); return r.status === 200 ? (x.runId ? r.json.result : r.json.saved.result) : null; };
        c = REP.compareResults(await res(a), await res(b), [cmpA.options[cmpA.selectedIndex].text, cmpB.options[cmpB.selectedIndex].text]);
        c.budgetStability = { id: 'budget-stability', status: 'NOT RUN', detail: 'computed by the service for two service runs (budgets B and 2B)' };
      }
      S.compare = c; renderCompare(); renderButtons();
      say('Compared: ' + (c.sameDecision ? 'same decision' : 'NOT the same decision') + ', ' + c.differences.length + ' difference(s).', c.sameDecision ? 'ok' : 'error');
    }
    function renderCompare() {
      const b = box('sa65-compare-out'), c = S.compare; if (!c) return;
      if (c.problems.length) list(b, c.problems).className = 'sa-bad';
      const [x, y] = c.sides;
      const t = table(b, ['', 'A', 'B'], [['Label', x.label, y.label], ['Engine', x.engine.engineId + ' ' + x.engine.version + ' build ' + x.engine.build, y.engine.engineId + ' ' + y.engine.version + ' build ' + y.engine.build],
        ['Route / root', x.route + ' / ' + x.rootStreet, y.route + ' / ' + y.rootStreet], ['Budgets', x.budgets.map((s) => s.street + ' ' + int(s.budget)).join(', '), y.budgets.map((s) => s.street + ' ' + int(s.budget)).join(', ')],
        ['Result class', x.resultClass, y.resultClass], ['Strategy source', x.sourceKind, y.sourceKind], ['EV fallback influence', x.influence, y.influence], ['State SHA-256 per stage', x.stateSha256s.map(REP.short).join(', '), y.stateSha256s.map(REP.short).join(', ')],
        // 0.37.0 Milestone 6.6 (package U)
        ['EV run judged / policy', (x.evJudged || '-') + ' / ' + (x.evPolicy || '-'), (y.evJudged || '-') + ' / ' + (y.evPolicy || '-')], ['Largest action fallback share', pct(fin(x.maxActionFallbackShare) ? x.maxActionFallbackShare : x.maxFallbackShare), pct(fin(y.maxActionFallbackShare) ? y.maxActionFallbackShare : y.maxFallbackShare)],
        ['Abstracted tree', x.abstracted ? 'yes (approximate-abstracted)' : 'no', y.abstracted ? 'yes (approximate-abstracted)' : 'no'], ['Heads-up exploitability', fin(x.huExploitabilityPct) ? x.huExploitabilityPct + ' % of the pot' : '-', fin(y.huExploitabilityPct) ? y.huExploitabilityPct + ' % of the pot' : '-']]);
      t.id = 'sa65-compare-sides';
      const t2 = table(b, ['Action', 'Frequency A', 'Frequency B', 'Difference', 'EV A (bb)', 'EV B (bb)', 'Difference', '95 % A', '95 % B', 'Intervals overlap'], c.actions.map((a) => [a.label, pct(a.freqA), pct(a.freqB), fin(a.freqDiff) ? pct(a.freqDiff) : '-', f3(a.evA), f3(a.evB), fin(a.evDiff) ? REP.fmtNum(a.evDiff, 4) : '-', ci(a.ciA), ci(a.ciB), a.intervalsOverlap === null ? '-' : a.intervalsOverlap ? 'yes' : 'NO']));
      t2.id = 'sa65-compare-actions';
      b.appendChild(el('p', 'States identical: ' + (c.statesIdentical ? 'yes (bit for bit)' : 'no') + '; specs identical: ' + (c.specsIdentical ? 'yes' : 'no') + '; largest frequency difference ' + (fin(c.maxFreqDiff) ? pct(c.maxFreqDiff) : '-') + ', largest EV difference ' + (fin(c.maxEvDiff) ? REP.fmtNum(c.maxEvDiff, 4) + ' bb' : '-') + '.')).id = 'sa65-compare-summary';
      const bs = c.budgetStability || {}; b.appendChild(el('p', budgetStabilityText(bs), bs.status === 'PASS' ? 'sa-good' : 'sa-warn')).id = 'sa65-budget-stability';
      const dl = list(b, c.differences.map((d) => d.what + ': ' + (d.a === null ? '' : 'A ' + (typeof d.a === 'string' ? d.a : JSON.stringify(d.a)) + ', ') + 'B ' + (typeof d.b === 'string' ? d.b : JSON.stringify(d.b))), 'No differences.'); dl.id = 'sa65-differences';
    }

    // ---- 7.9 strategy database (0.37.0 Milestone 6.6, package U) ----
    async function dbRefresh() {
      if (!serviceOk()) return;
      const r = await call('store'); S.db = r.status === 200 ? r.json : null;
      if (!S.db) say(refusalText('Strategy database', r.status, r.json), 'error'); else say('Strategy database: ' + arr(S.db.persistent && S.db.persistent.entries).length + ' stored state(s).', 'ok');
      renderDb(); renderButtons();
    }
    function renderDb() {
      const b = box('sa66-db-list'), d = S.db, p = d && isObj(d.persistent) && !d.persistent.code ? d.persistent : null, keep = [dbEntry.value, dbA.value, dbB.value];
      for (const sel of [dbEntry, dbA, dbB]) sel.textContent = '';
      const o0 = el('option', '(all entries)'); o0.value = ''; dbEntry.appendChild(o0);
      if (!p) { b.appendChild(el('p', d ? 'The store is not usable: ' + (d.persistent && d.persistent.code ? refusalText('store', 409, d.persistent) : 'no answer') : 'Not loaded (Load the list).', 'muted')); return; }
      b.appendChild(el('p', 'Store ' + (p.dir || '-') + ': ' + arr(p.entries).length + ' state(s), ' + mib(fin(p.totalBytes) ? p.totalBytes / 1048576 : null) + (isObj(p.limits) ? ' (limits ' + int(p.limits.maxEntries) + ' entries, ' + mib(p.limits.maxBytes / 1048576) + ')' : '') + '; paused or interrupted training runs: ' + arr(p.runs).length + '.'));
      const t = table(b, V.STORE_HEAD, V.storeRows(d)); t.id = 'sa66-db-table';
      for (const x of arr(p.entries)) for (const sel of [dbEntry, dbA, dbB]) { const o = el('option', REP.short(x.key) + ' - ' + int(x.deals) + ' deals, build ' + x.build + ', ' + x.origin); o.value = x.key; sel.appendChild(o); }
      [dbEntry.value, dbA.value, dbB.value] = keep.map((k, i) => (k && arr(p.entries).some((x) => x.key === k) ? k : i === 0 ? '' : arr(p.entries)[Math.min(i - 1, arr(p.entries).length - 1)] ? arr(p.entries)[Math.min(i - 1, arr(p.entries).length - 1)].key : ''));
    }
    function dbShow(title, rows, cls) { const b = box('sa66-db-out'); const h = el('p', title, cls || ''); h.id = 'sa66-db-result'; b.appendChild(h); if (rows && rows.length) list(b, rows).id = 'sa66-db-details'; }
    async function dbVerify() {
      const keys = dbEntry.value ? [dbEntry.value] : [];
      const r = await call('store/verify', 'POST', { keys });
      if (r.status !== 200) { say(refusalText('Verify refused', r.status, r.json), 'error'); dbShow(refusalText('Verify refused', r.status, r.json), [], 'sa-bad'); return; }
      const v = r.json.verify;
      dbShow('Verified ' + v.checked + ' state(s): ' + v.good.length + ' intact, ' + v.removed.length + ' removed, ' + v.kept.length + ' not removed (in use, or intact but trained in part by a build the active engine cannot reuse; each is listed).', v.removed.concat(v.kept).map((x) => REP.short(x.key) + ' ' + x.code + ': ' + x.message + ' - ' + X.explain(x.code).meaning), v.ok ? 'sa-good' : 'sa-bad');
      say('Verify done.', v.ok ? 'ok' : 'error'); await dbRefresh();
    }
    async function dbPrune(kind) {
      const body = {};
      if (kind === 'remove') { if (!dbEntry.value) { say('Choose an entry to remove.', 'error'); return; } body.keys = [dbEntry.value]; }
      else {
        const n = String(dbMaxN.value).trim(), m = String(dbMaxMiB.value).trim();
        if (n) body.maxEntries = Number(n); if (m) body.maxBytes = Number(m) * 1048576; if (dbIncompat.checked) body.incompatibleWithActive = true;
        if (!n && !m && !dbIncompat.checked) { say('Prune: give a limit or tick "remove states the active engine cannot reuse".', 'error'); return; }
      }
      if (typeof win.confirm === 'function' && !win.confirm(kind === 'remove' ? 'Remove the stored state ' + REP.short(dbEntry.value) + '?' : 'Prune the strategy store with these settings?')) return;
      const r = await call('store/prune', 'POST', body);
      if (r.status !== 200) { say(refusalText('Prune refused', r.status, r.json), 'error'); dbShow(refusalText('Prune refused', r.status, r.json), [], 'sa-bad'); return; }
      const x = r.json.prune;
      dbShow('Pruned: ' + x.removed.length + ' state(s) removed, ' + x.skipped.length + ' skipped; ' + int(x.entries) + ' state(s) left, ' + mib(x.totalBytes / 1048576) + '.', x.removed.map((y) => 'removed ' + REP.short(y.key) + ': ' + y.reason).concat(x.skipped.map((y) => 'skipped ' + REP.short(y.key) + ': ' + y.reason)), 'sa-good');
      say('Prune done.', 'ok'); await dbRefresh();
    }
    async function dbExport() {
      const r = await call('store/export', 'POST', { name: String(dbName.value).trim(), keys: dbEntry.value ? [dbEntry.value] : [] });
      if (r.status !== 200) { say(refusalText('Export refused', r.status, r.json), 'error'); dbShow(refusalText('Export refused', r.status, r.json), [], 'sa-bad'); return; }
      const x = r.json.export;
      dbShow('Exported ' + x.entries.length + ' state(s) to ' + x.bundle + ' (' + x.files + ' files, manifest SHA-256 ' + REP.short(x.manifestSha256) + '). Copy the whole folder; import checks every file.', x.entries.map((y) => REP.short(y.key) + ' - ' + int(y.deals) + ' deals, build ' + y.engineBuild), 'sa-good');
      say('Export done.', 'ok');
    }
    async function dbImport() {
      const r = await call('store/import', 'POST', { bundle: String(dbBundle.value).trim(), all: dbAll.checked });
      if (r.status !== 200) { say(refusalText('Import refused', r.status, r.json), 'error'); dbShow(refusalText('Import refused', r.status, r.json), arr(r.json.problems), 'sa-bad'); return; }
      const x = r.json.import;
      dbShow('Imported ' + x.imported.length + ' state(s); ' + x.existed.length + ' were present already; ' + x.skipped.length + ' skipped' + (x.engineJudged ? ' (the active engine ' + x.engineJudged + ' cannot reuse them)' : ' (no active engine: nothing was judged, every state was imported as asked)') + '.', x.skipped.map((y) => 'skipped ' + REP.short(y.key) + ' (build ' + y.build + '): ' + y.code + ' - ' + X.explain(y.code).meaning), 'sa-good');
      say('Import done.', 'ok'); await dbRefresh();
    }
    async function dbCompare() {
      const r = await call('store/compare', 'POST', { a: dbA.value, b: dbB.value });
      if (r.status !== 200) { say(refusalText('Compare refused', r.status, r.json), 'error'); dbShow(refusalText('Compare refused', r.status, r.json), [], 'sa-bad'); return; }
      const c = r.json.compare, sc = V.storeCompareRows(c), b = box('sa66-db-out');
      const h = el('p', 'Stored states compared: ' + (c.statesIdentical ? 'IDENTICAL states (bit for bit)' : 'different states') + '; same spec: ' + (c.sameSpec === null ? '-' : c.sameSpec ? 'yes' : 'no') + '; key fields that differ: ' + (c.keyFieldsDiffering.join(', ') || 'none') + '. ' + c.note + '.'); h.id = 'sa66-db-result'; b.appendChild(h);
      table(b, sc.head, sc.rows).id = 'sa66-db-compare-table';
      for (const x of [c.a, c.b]) if (!x.ok) b.appendChild(el('p', refusalText('State ' + REP.short(x.key), 409, x), 'sa-bad'));
      say('Compared two stored states.', 'ok'); await dbRefresh();
    }

    // ---- export ----
    async function exportReport(kind) {
      const e = S.shown;
      let rep = null;
      if (e && e.view && serviceOk()) { const r = await call('runs/' + e.view.id + '/report'); if (r.status === 200) rep = r.json.report; }
      if (!rep) rep = REP.buildReport({ result: e ? e.result : null, convergence: e ? e.convergence : null, verification: e ? e.verification : null, origin: e && e.saved ? 'saved' : 'file', saved: e && e.saved ? { storeKeys: e.saved.storeKeys, storeChecks: e.storeChecks } : null, job: e && e.view ? e.view : null, createdAt: new Date().toISOString(), tool: 'src/solver-analysis-ui-0370m65.js' });
      rep.verification = e ? { verdict: e.verification.verdict, checks: e.verification.checks } : null;
      rep.engines = S.comp ? { current: S.comp.current, engines: engineRows(S.comp) } : null; if (!rep.hardware && S.hw) rep.hardware = S.hw;
      if (S.comp) rep.engineInEffect = V.engineInEffect(S.comp);   // 0.37.0 Milestone 6.6 (package U)
      if (S.compare) rep.compare = S.compare;
      const name = 'solver-analysis-report-' + String(rep.decision ? rep.decision.recordKey : 'compare').replace(/[^A-Za-z0-9.-]+/g, '_') + (rep.decision ? '-a' + rep.decision.actionIndex : '');
      if (kind === 'json') download(name + '.json', JSON.stringify(rep, null, 1) + '\n', 'application/json'); else download(name + '.html', REP.reportHtml(rep), 'text/html');
      say('Exported the report (' + kind.toUpperCase() + ').', 'ok');
    }

    // ---- wiring ----
    async function init() {
      if (S.inited) return; S.inited = true;
      for (const id of ['sa-hand', 'sa-dp']) { const n = $(id); if (n) n.addEventListener('change', renderDecision); }
      renderEngines(); renderHardware(); renderProgress(); renderResult(); renderStore(); renderCompareChoices(); renderDecision(); renderDb();
      await refreshStatus();
      if (serviceOk()) { await refreshEngines(); await refreshRuns(); }
      renderButtons();
    }
    const nav = $('sa-nav'); if (nav) nav.addEventListener('click', () => { init(); });
    // the 6.4 panel selects hands and decisions also without a change event (import, a result's record): follow its decision point
    let lastDp = null; const follow = setInterval(() => { if (!S.inited || panel.hidden) return; const d = P.decisionPoint; if (d !== lastDp) { lastDp = d; renderDecision(); } }, 500);
    if (follow && follow.unref) follow.unref();
    renderNote(); renderButtons();
    const view = Object.freeze({ init, refresh: async () => { await refreshStatus(); await refreshEngines(); await refreshRuns(); renderDecision(); }, renderDecision, get state() { return S; }, helpers });
    win.solverAnalysisPanel65 = view;
    return view;
  }

  if (typeof window !== 'undefined' && typeof document !== 'undefined' && document.getElementById('sa-panel') && REP && R && DV && X && V) mount(window, document);
  return helpers;
});
