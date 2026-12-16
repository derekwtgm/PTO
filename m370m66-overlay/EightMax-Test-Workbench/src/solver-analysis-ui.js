/* EightMax Test Workbench 0.37.0 Milestone 6.4: the "Solver analysis" section of the dashboard (OFFLINE replay only).
 *
 *   - import recorded hands (.jsonl / .json, src/recorded-hand.js; every bad line is listed with its line number), list a hand's
 *     decision points and reconstruct the chosen one IN THIS BROWSER (src/hand-replay.js: HandLedger, independent of the simulator):
 *     street, board, positions, button, stacks, blinds and antes, pot, betting history, effective stack, legal actions, raise range,
 *     and whether the native translation (src/solver-translate-535.js) supports it (or the code and reason why not);
 *   - import a saved analysis result (src/solver-analysis-result.js) and verify it again here: format and honesty rules, the embedded
 *     record (SHA-256, record key), the decision point re-reconstructed and compared field by field, every action checked against the
 *     Workbench rules (src/decision-validator.js), the native translation re-derived (spec / canonical spec / node request SHA-256);
 *     a result that fails is REJECTED and its numbers are not shown; export the shown result and the loaded hands; verify again;
 *   - only when the page is served by the local analysis service (window.EIGHTMAX_ANALYSIS_SERVICE, RUN-SOLVER-ANALYSIS.cmd): show the
 *     service and solver identity, request an analysis with limits (deals, threads, memory, time limit) and cancel it. Requests go to
 *     same-origin relative URLs under api/analysis/ only. Opened as a file (or from the desktop host) everything else still works.
 * Shows: solver version and build, identity verification, connection status, the strategy source (native calculation / precomputed
 * strategy / approximation / unsupported), action frequencies, bet sizes, EVs with standard error and status, calculation time,
 * coverage and quality warnings, errors and unsupported reasons, and the honesty line (no claim of game-theory-optimal play).
 * It never touches the simulator, the simulator controls, capture or input, and executes no decision. Text from files and results is
 * shown with textContent only. Pure helpers are exported for Node tests (global WorkbenchSolverAnalysisUI in the browser).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./recorded-hand.js'), require('./hand-replay.js'), require('./solver-translate-535.js'), require('./decision-validator.js'), require('./solver-analysis-result.js'));
  else root.WorkbenchSolverAnalysisUI = factory(root.WorkbenchRecordedHand, root.WorkbenchHandReplay, root.WorkbenchSolverTranslate535, root.WorkbenchDecisionValidator, root.WorkbenchSolverAnalysisResult);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (RH, HR, T, DV, R) {
  'use strict';

  const VERSION = 1;
  const SOLVER = Object.freeze({ name: 'EightMax', version: '5.35', build: T ? T.BUILD : null });
  // the analyzer's default request (analysis/analyzer.cjs DEFAULTS): used to re-derive a translation when a result leaves a value out
  const DEFAULT_REQUEST = Object.freeze({ seed: T ? T.DEFAULTS.seed : null, payoff: 'chip', menus: 'default', evSamples: 20000, evSeed: 7 });
  // streams 'shared' (the default) trains on ONE thread whatever 'threads' says; streams 'deal' trains batches of batchDeals deals
  // on up to 'threads' threads (analysis/analyzer.cjs DEFAULTS, DEAL_BATCH_DEFAULT 8)
  const DEFAULT_LIMITS = Object.freeze({ deals: 500000, threads: 2, memMiB: 2048, timeoutMs: 900000, streams: 'shared', batchDeals: 1 });
  const DEAL_BATCH_DEFAULT = 8;
  const LIMIT_BOUNDS = Object.freeze({ deals: [1000, 10000000], threads: [1, 64], memMiB: [64, 16384], timeoutMs: [1000, 7200000], batchDeals: [1, 64] });
  const SOURCE_TEXT = Object.freeze({ 'native-calculation': 'native calculation', 'precomputed-strategy': 'precomputed strategy', approximation: 'APPROXIMATION', none: 'unsupported' });
  const HONESTY = 'Offline analysis of a recorded hand. These are the solver\'s numbers for its own model at the stated budget: no claim of game-theory-optimal play (gtoClaim false), accuracy not verified (accuracyVerified false). Nothing is sent to a table.';
  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const fin = (v) => typeof v === 'number' && Number.isFinite(v);
  const isInt = Number.isSafeInteger;

  // ------------------------------------------------------------------------------------------------------------ formatting
  /** Big blinds for display: at most 3 decimals, at least one ('4.0', '24.9', '2.35'); '-' when missing. */
  function fmtBB(x) {
    if (!fin(x)) return '-';
    let s = String(Math.round(x * 1000) / 1000);
    if (s === '-0') s = '0';
    if (!/[.e]/.test(s)) s += '.0';
    return s;
  }
  const pct = (f) => (fin(f) ? (f * 100).toFixed(2) + ' %' : '-');
  const num3 = (x) => (fin(x) ? x.toFixed(3) : '-');
  const yesNo = (b) => (b === true ? 'yes' : b === false ? 'no' : '-');
  const short = (v) => { let s; try { s = JSON.stringify(v); } catch (e) { s = String(v); } if (s === undefined) s = 'missing'; return s.length > 160 ? s.slice(0, 157) + '...' : s; };

  /** The action's category for display: a raise on a street without a wager yet is a bet. */
  function categoryOf(kind, currentBet) { return kind === 'raise' && currentBet === 0 ? 'bet' : kind; }
  function actionText(a, currentBet) {
    if (!isObj(a)) return '';
    const c = categoryOf(a.kind, currentBet), to = fin(a.toBB) ? ' ' + fmtBB(a.toBB) : '';
    const base = c === 'fold' ? 'Fold' : c === 'check' ? 'Check' : c === 'call' ? 'Call' + to : c === 'bet' ? 'Bet' + to : c === 'raise' ? 'Raise to' + to : c === 'all-in' ? 'All-in' + to : String(a.kind || '?');
    return a.chartLabel && a.chartLabel !== base ? base + ' (chart: ' + a.chartLabel + ')' : base;
  }

  // ------------------------------------------------------------------------------------------------------------ hands
  /**
   * Reads one imported file: JSONL (one recorded hand per line), or a .json file holding one record or an array of records.
   * Returns {records:[{rec, line, item}], errors:[{line, item, message}], kind}. Never throws.
   */
  function parseHandsText(name, text) {
    const records = [], errors = [];
    if (typeof text !== 'string') return { records, errors: [{ line: 0, item: null, message: 'The file is not text' }], kind: 'unreadable' };
    const t = text.replace(/^\uFEFF/, ''), trimmed = t.trim();
    if (!trimmed) return { records, errors: [{ line: 0, item: null, message: 'The file is empty' }], kind: 'empty' };
    let whole, isWhole = false;
    if (/^[[{]/.test(trimmed)) { try { whole = JSON.parse(trimmed); isWhole = true; } catch (e) { isWhole = false; } }
    if (isWhole && isObj(whole) && whole.format === R.FORMAT) return { records, errors: [{ line: 1, item: null, message: 'This is a saved analysis result, not a recorded hand: use "Import saved analysis result"' }], kind: 'analysis-result' };
    if (isWhole && Array.isArray(whole)) {
      whole.forEach((rec, i) => { const v = RH.validate(rec); if (v.ok) records.push({ rec, line: null, item: i + 1 }); else errors.push({ line: null, item: i + 1, message: 'Invalid recorded hand: ' + v.errors.slice(0, 3).map((x) => x.code + ' (' + x.field + '): ' + x.message).join('; ') + (v.errors.length > 3 ? '; and ' + (v.errors.length - 3) + ' more' : '') }); });
      if (!whole.length) errors.push({ line: 1, item: null, message: 'The array holds no recorded hand' });
      return { records, errors, kind: 'json-array' };
    }
    if (isWhole && isObj(whole) && t.split('\n').filter((l) => l.trim()).length > 1) {
      const v = RH.validate(whole);   // one pretty-printed record
      if (v.ok) records.push({ rec: whole, line: 1, item: null }); else errors.push({ line: 1, item: null, message: 'Invalid recorded hand: ' + v.errors.slice(0, 3).map((x) => x.code + ' (' + x.field + '): ' + x.message).join('; ') });
      return { records, errors, kind: 'json-object' };
    }
    const p = RH.parseJsonl(t);
    p.records.forEach((rec, i) => records.push({ rec, line: p.lines[i], item: null }));
    for (const e of p.errors) errors.push({ line: e.line, item: null, message: e.message });
    return { records, errors, kind: 'jsonl' };
  }
  const where = (e) => (e.item ? 'item ' + e.item : 'line ' + e.line);

  /** Rows [label, value] describing a recorded hand (the loaded-hand summary). */
  function handSummaryRows(rec, meta) {
    const m = meta || {}, g = rec.game || {}, rows = [];
    rows.push(['File', (m.file || '(unknown)') + (m.line ? ', line ' + m.line : m.item ? ', item ' + m.item : '')]);
    rows.push(['Record key', RH.recordKey(rec) || '-']);
    rows.push(['Record SHA-256', RH.recordSha256(rec) || '-']);
    rows.push(['Format', g.formatId + ' (' + g.classification + '), ' + g.dealtIn + ' of ' + g.maxSeats + ' seats dealt in' + (g.level ? ', level ' + g.level : '')]);
    const bb = g.bb || 1, B = (x) => fmtBB(x / bb);
    rows.push(['Blinds and antes', 'SB ' + g.sb + ' / BB ' + g.bb + ' chips (' + B(g.sb) + ' / 1.0 BB), ante ' + g.ante + ' (' + g.anteType + ')' + (g.straddle ? ', straddle ' + g.straddle.amount : '') + (g.rake ? ', rake ' + g.rake.percent + ' % cap ' + g.rake.cap + (g.rake.noFlopNoDrop ? ', no flop no drop' : '') : '')]);
    rows.push(['Hand / button', 'hand ' + rec.hand + ', button seat ' + rec.button + ', SB seat ' + rec.sbSeat + ', BB seat ' + rec.bbSeat + (rec.straddleSeat >= 0 ? ', straddle seat ' + rec.straddleSeat : '')]);
    const players = (rec.players || []).filter((p) => p.dealtIn).map((p) => p.position + ' seat ' + p.seat + ' ' + B(p.startStack) + ' BB ' + (p.holeCards || []).join(''));
    rows.push(['Players (start stacks)', players.join('; ')]);
    rows.push(['Actions', (rec.actions || []).length + ' recorded' + (rec.board && rec.board.length ? ', board ' + rec.board.join(' ') : ', no board')]);
    if (rec.result) {
      const won = (rec.result.awards || []).map((a, s) => (a > 0 ? 'seat ' + s + ' +' + a : null)).filter(Boolean);
      rows.push(['Result', (rec.result.showdown ? 'showdown' : 'no showdown') + (won.length ? ', awarded: ' + won.join(', ') : '')]);
    } else rows.push(['Result', 'unfinished record' + (rec.pendingDecision ? ' (pending decision: ' + rec.pendingDecision.position + ' seat ' + rec.pendingDecision.seat + ', ' + rec.pendingDecision.street + ')' : '')]);
    const src = rec.source || {};
    rows.push(['Recorded by', (src.tool || '?') + '; table seed ' + src.tableSeed + '; ' + (src.policy || '')]);
    if (rec.tournamentContext) rows.push(['Tournament context', 'payouts ' + JSON.stringify(rec.tournamentContext.payouts) + ', players left ' + rec.tournamentContext.playersLeft]);
    rows.push(['Recorder replay check', rec.replayCheck ? (rec.replayCheck.ok ? 'ok' : 'FAILED: ' + rec.replayCheck.problems.map((p) => p.code).join(', ')) : 'not recorded']);
    return rows;
  }

  /** The decision point a record names as its hero decision (scenario records), else the first one. */
  function defaultActionIndex(rec, count) {
    const k = rec && rec.source && rec.source.scenario ? rec.source.scenario.heroActionIndex : null;
    return isInt(k) && k >= 0 && k < count ? k : 0;
  }

  /** One line per decision point for the list. */
  function decisionPointLabel(dp) {
    if (!dp.ok) return 'action ' + dp.actionIndex + ': reconstruction failed (' + (dp.problems || []).map((p) => p.code).join(', ') + ')';
    const ra = dp.recordedAction, b = dp.bb;
    const rec = ra ? ra.type + (fin(b.recordedAction && b.recordedAction.to) && ra.type !== 'fold' && ra.type !== 'check' ? ' ' + fmtBB(b.recordedAction.to) : '') : 'pending (unfinished record)';
    return 'action ' + dp.actionIndex + ': ' + dp.street + (dp.board.length ? ' ' + dp.board.join('') : '') + ' - ' + dp.hero.position + ' (seat ' + dp.hero.seat + ') ' + dp.hero.cards.join('')
      + ' - pot ' + fmtBB(b.pot) + ' BB, to call ' + fmtBB(b.legal.toCall) + ' - recorded: ' + rec;
  }

  /** The offline translation check of a decision point: {ok, text, code?, reason?, tr?}. */
  function translationCheck(dp) {
    try {
      if (!dp || !dp.ok) return { ok: false, code: 'invalid-decision-point', reason: 'the decision point could not be reconstructed', text: 'not translated: the decision point could not be reconstructed' };
      const tr = T.translate(dp);
      if (!tr.ok) return { ok: false, code: tr.code, reason: tr.reason, text: 'UNSUPPORTED by the native solver translation - ' + tr.code + ': ' + tr.reason };
      const live = tr.liveSeats.map((s) => s.position).join(', ');
      return { ok: true, tr, text: 'supported: ' + tr.liveSeats.length + ' live seats (' + live + '), root at ' + tr.model.rootAt.position + ' ' + tr.model.rootAt.type + ', node path [' + tr.node.path.join(', ') + '], hero hand index ' + tr.heroRangeIndex + ', dead money ' + fmtBB(tr.model.deadMoney.bb) + ' BB' + (tr.recordedAction ? ', recorded action in the tree: ' + yesNo(tr.recordedAction.inTree) : '') };
    } catch (e) { return { ok: false, code: 'translation-error', reason: String(e && e.message || e), text: 'translation error: ' + String(e && e.message || e) }; }
  }

  // ------------------------------------------------------------------------------------------------------------ verification
  function diffValues(a, b, p, out, max) {
    if (out.length >= max || Object.is(a, b)) return;
    const ao = a !== null && typeof a === 'object', bo = b !== null && typeof b === 'object';
    if (ao && bo && Array.isArray(a) === Array.isArray(b)) {
      const keys = Array.isArray(a) ? Array.from({ length: Math.max(a.length, b.length) }, (x, i) => i) : [...new Set([...Object.keys(a), ...Object.keys(b)])];
      for (const k of keys) diffValues(a[k], b[k], Array.isArray(a) ? p + '[' + k + ']' : (p ? p + '.' : '') + k, out, max);
      return;
    }
    out.push({ path: p || '(whole value)', saved: short(a), rebuilt: short(b) });
  }

  /** The IEEE-754 bits of a double as 16 lowercase hex digits (as analysis/mwcli-bridge.cjs bitsOf). */
  function bitsOf(x) {
    const dv = new DataView(new ArrayBuffer(8)); dv.setFloat64(0, x);
    return dv.getUint32(0).toString(16).padStart(8, '0') + dv.getUint32(4).toString(16).padStart(8, '0');
  }

  /**
   * Verifies a saved (or service) analysis result in the browser. opts.findRecord(recordKey) -> a loaded record (when the result does
   * not embed one). Returns {ok, verdict:'verified'|'structure-verified'|'rejected', numbersVerified, checks:[{name, ok, detail,
   * notCheckable}], record, recordFrom, dp, mismatches:[{path, saved, rebuilt}]}. Checks that need Node (the chart files) or the
   * solver are listed as not checkable here and never count as passed: a result with frequencies and EVs is at most
   * 'structure-verified' here (record, decision point, actions, translation hashes and the EV bits' consistency checked; the solver's
   * or chart's numbers themselves not), ok true. 'verified' is left for a refusal (no numbers) whose every check passed. Never throws.
   */
  function verifyResult(result, opts) {
    const o = opts || {}, checks = [], out = { ok: false, verdict: 'rejected', numbersVerified: false, checks, record: null, recordFrom: null, recordMatches: false, dp: null, mismatches: [] };
    const check = (name, ok, detail) => { checks.push({ name, ok: !!ok, detail: detail || '', notCheckable: false }); return !!ok; };
    const skip = (name, detail) => checks.push({ name, ok: true, detail, notCheckable: true });
    let hasNumbers = true;
    const done = () => {
      out.ok = checks.every((c) => c.ok || c.notCheckable) && checks.some((c) => !c.notCheckable);
      out.numbersVerified = out.ok && !hasNumbers ? null : false;
      out.verdict = !out.ok ? 'rejected' : hasNumbers ? 'structure-verified' : 'verified';
      return out;
    };
    try {
      const sv = R.validate(result);
      check('result format and honesty rules (gtoClaim false, accuracyVerified false, frequencies, EVs, labels)', sv.ok, sv.problems.slice(0, 6).map((p) => p.code + ': ' + p.message).join('; '));
      if (!isObj(result) || !isObj(result.input)) { check('input block present', false, 'the result has no input block'); return done(); }
      const inp = result.input;
      let rec = null;
      if (inp.record !== undefined && inp.record !== null) {
        out.recordFrom = 'embedded in the result';
        if (typeof inp.record === 'string') { try { rec = JSON.parse(inp.record); } catch (e) { rec = null; } } else rec = inp.record;
      } else if (typeof o.findRecord === 'function') { rec = o.findRecord(inp.recordKey) || null; out.recordFrom = rec ? 'the loaded hand with the same record key' : null; }
      if (!check('record available', isObj(rec), isObj(rec) ? out.recordFrom : 'the result embeds no record and no loaded hand has record key ' + inp.recordKey)) return done();
      out.record = rec;
      const rv = RH.validate(rec);
      if (!check('record validates (recorded-hand.js)', rv.ok, rv.ok ? '' : rv.errors.slice(0, 3).map((e) => e.code + ' ' + e.message).join('; '))) return done();
      const rs = RH.recordSha256(rec), rk = RH.recordKey(rec);
      out.recordMatches = rs === inp.recordSha256 && rk === inp.recordKey;
      check('record SHA-256 equal to the saved one', rs === inp.recordSha256, rs === inp.recordSha256 ? rs : 'record ' + rs + ', saved ' + inp.recordSha256);
      check('record key equal to the saved one', rk === inp.recordKey, rk === inp.recordKey ? rk : 'record ' + rk + ', saved ' + inp.recordKey);
      const k = inp.actionIndex, dp = HR.decisionPoint(rec, k);
      out.dp = dp;
      const dps = R.decisionPointSummary(dp, { tags: dp.ok ? HR.classify(dp) : [] });
      const same = JSON.stringify(dps) === JSON.stringify(inp.decisionPoint);
      if (!same) diffValues(inp.decisionPoint, dps, '', out.mismatches, 40);
      check('decision point re-reconstructed in this browser (HandLedger) and equal to the saved one', dp.ok && same,
        !dp.ok ? (dp.problems || []).map((p) => p.code + ': ' + p.message).join('; ') : same ? 'action ' + k + ', every field equal' : out.mismatches.length + ' field(s) differ' + (out.mismatches.length ? '' : ' (key order)'));
      if (!dp.ok) return done();
      const kind = isObj(result.source) ? result.source.kind : null, rq = isObj(result.request) ? result.request : {};
      hasNumbers = kind !== 'none';
      // the shown EVs against their bit records (reproducibility.evBits: by engine slot for a native result, by action for a chart
      // result): the result's own consistency, as analysis/analyzer.cjs verifyResult
      const rpb = isObj(result.reproducibility) && Array.isArray(result.reproducibility.evBits) ? result.reproducibility.evBits : null;
      if (rpb && Array.isArray(result.actions) && result.actions.length) {
        const bad = [];
        result.actions.forEach((a, i) => { const at = kind === 'native-calculation' ? a.slot : i, got = fin(a.evBB) ? bitsOf(a.evBB) : null; if (!isInt(at) || at < 0 || at >= rpb.length || rpb[at] !== got) bad.push(a.id + ': EV bits ' + got + ' vs recorded ' + (isInt(at) ? rpb[at] : '-')); });
        check('EV bits recorded in reproducibility.evBits equal the shown EVs', bad.length === 0, bad.slice(0, 4).join('; '));
      }
      if (kind === 'none') check('no actions on a refusal or error (no recommendation)', Array.isArray(result.actions) && result.actions.length === 0, '');
      else {
        // an approximation's node is the chart's nearby situation: its node identity checks do not apply (as in analysis/analyzer.cjs)
        let v = DV.validate(dp, kind === 'approximation' ? Object.assign({}, result, { node: undefined }) : result);
        if (kind === 'approximation') { const pr = v.problems.filter((p) => p.code !== 'node-missing'); v = { ok: pr.length === 0, problems: pr }; }
        check('every action legal for this decision (decision-validator.js' + (kind === 'approximation' ? ', actions only: the node is the chart\'s nearby situation' : '') + ')', v.ok, v.problems.slice(0, 6).map((p) => p.code + ': ' + p.message).join('; '));
      }
      const rp = isObj(result.reproducibility) ? result.reproducibility : {}, det = isObj(result.source) && isObj(result.source.detail) ? result.source.detail : {};
      if (kind === 'native-calculation' || (kind === 'none' && (typeof rp.specSha256 === 'string' || det.stage === 'translation'))) {
        const lim = isObj(rq.limits) ? rq.limits : {};
        // the same translation options as analysis/analyzer.cjs translateOpts (streams 'deal' adds actionStreams/batchDeals to the spec)
        const topts = { seed: isInt(rq.seed) ? rq.seed : DEFAULT_REQUEST.seed, payoff: rq.payoff || DEFAULT_REQUEST.payoff, menus: rq.menus === 'light' ? T.MENU_PRESETS.light : undefined,
          ev: { samples: isInt(lim.evSamples) ? lim.evSamples : DEFAULT_REQUEST.evSamples, seed: isInt(lim.evSeed) ? lim.evSeed : DEFAULT_REQUEST.evSeed } };
        if (lim.streams === 'deal') { topts.actionStreams = 'deal'; topts.batchDeals = isInt(lim.batchDeals) ? lim.batchDeals : DEAL_BATCH_DEFAULT; }
        const tr = T.translate(dp, topts);
        if (kind === 'none' && det.stage === 'translation') check('native translation refused again with the same code', !tr.ok && tr.code === det.code, tr.ok ? 'it translates now' : tr.code + ': ' + tr.reason);
        else {
          const items = [['spec SHA-256', 'specSha256', () => RH.sha256Hex(JSON.stringify(tr.spec))], ['canonical spec SHA-256', 'specCanonicalSha256', () => RH.sha256Hex(tr.specCanonical)], ['node request SHA-256', 'nodeRequestSha256', () => RH.sha256Hex(JSON.stringify(tr.node))]];
          for (const [label, key, f] of items) {
            if (kind === 'none' && typeof rp[key] !== 'string') { skip('translation: ' + label + ' re-derived', 'not recorded in this result'); continue; }
            const got = tr.ok ? f() : null;
            check('translation: ' + label + ' re-derived in this browser', tr.ok && got === rp[key], tr.ok ? (got === rp[key] ? got : got + ' vs saved ' + rp[key]) : 'translation refused: ' + tr.code);
          }
        }
      }
      if (kind === 'precomputed-strategy' || kind === 'approximation' || (kind === 'none' && det.stage === 'lookup'))
        skip('chart lookup repeated', 'not checkable here: the pinned chart files are read only by the Node tools (node tools/solver-analysis-0370m64.cjs verify-result FILE)');
      if (kind === 'native-calculation') skip('engine output recomputed (state, node output, EV bits)', 'not checkable here: it needs the solver (node tools/solver-analysis-0370m64.cjs verify-result FILE --recompute)');
    } catch (e) { check('verification error', false, String(e && e.message || e)); }
    return done();
  }

  /** Connection state from the service status (or null = no service): {state, text, analysisPossible}. */
  function connectionFromStatus(status, error) {
    if (status === null && !error) return { state: 'offline-files-only', text: 'Offline files only: this page was not opened through the local analysis service (it was opened as a file or from the desktop host). Import recorded hands and saved results; to run the solver start RUN-SOLVER-ANALYSIS.cmd.', analysisPossible: false };
    if (error) return { state: 'solver-error', text: 'Solver error: the local analysis service does not answer (' + error + '). Saved results can still be imported and verified.', analysisPossible: false };
    const s = isObj(status) && isObj(status.solver) ? status.solver : {}, c = s.connection;
    if (c === 'verified') return { state: 'service-connected', text: 'Service connected; solver identity verified (SHA-256 and build id).', analysisPossible: true };
    if (c === 'test-program') return { state: 'service-connected', text: 'Service connected; TEST PROGRAM (not the pinned solver, identity not verified).', analysisPossible: true };
    if (c === 'checking' || c === 'not-checked') return { state: 'checking', text: 'Service connected; checking the solver identity...', analysisPossible: true };
    return { state: 'solver-error', text: 'Solver error: ' + (s.code || c || 'unknown') + (s.message ? ' - ' + s.message : '') + '. The service answers: precomputed strategies can still be looked up; native calculations fail until the solver is available.', analysisPossible: true };
  }

  /** Checks the limits typed in the panel. {ok, limits, problems}. */
  function readLimits(v, max) {
    const problems = [], limits = {}, m = isObj(max) ? max : {};
    for (const [k, label] of [['deals', 'Deals'], ['threads', 'Threads'], ['memMiB', 'Memory (MiB)'], ['timeoutMs', 'Time limit']]) {
      const x = v[k], [lo, hi0] = LIMIT_BOUNDS[k], hi = isInt(m[k]) ? Math.min(hi0, m[k]) : hi0;
      if (!isInt(x) || x < lo || x > hi) problems.push(label + ' must be a whole number ' + (k === 'timeoutMs' ? lo / 1000 + '..' + hi / 1000 + ' seconds' : lo + '..' + hi));
      else limits[k] = x;
    }
    // training streams (optional): 'shared' (one thread, batch 1) or 'deal' (batches of batchDeals deals, default 8)
    const st = v.streams === undefined || v.streams === null || v.streams === '' ? 'shared' : v.streams;
    if (st !== 'shared' && st !== 'deal') problems.push('Training streams must be shared or deal');
    else {
      const b = v.batchDeals === undefined || v.batchDeals === null || Number.isNaN(v.batchDeals) ? (st === 'deal' ? DEAL_BATCH_DEFAULT : 1) : v.batchDeals;
      const [blo, bhi] = LIMIT_BOUNDS.batchDeals;
      if (!isInt(b) || b < blo || b > bhi) problems.push('Batch deals must be a whole number ' + blo + '..' + bhi);
      else if (st === 'shared' && b !== 1) problems.push('Batch deals must be 1 with the shared stream (batches need streams deal)');
      else if (st === 'deal') { limits.streams = 'deal'; limits.batchDeals = b; }
    }
    return { ok: problems.length === 0, limits, problems };
  }

  const helpers = { VERSION, SOLVER, DEFAULT_LIMITS, DEAL_BATCH_DEFAULT, DEFAULT_REQUEST, HONESTY, bitsOf, fmtBB, categoryOf, actionText, parseHandsText, handSummaryRows, defaultActionIndex, decisionPointLabel, translationCheck, verifyResult, connectionFromStatus, readLimits };

  // ------------------------------------------------------------------------------------------------------------ the section
  function mount(win, doc) {
    const $ = (id) => doc.getElementById(id);
    const el = (tag, text, cls) => { const n = doc.createElement(tag); if (text !== undefined && text !== null) n.textContent = String(text); if (cls) n.className = cls; return n; };
    const say = (t, kind) => { const n = $('sa-status'); n.textContent = t; n.dataset.kind = kind || ''; };
    const SVC = isObj(win.EIGHTMAX_ANALYSIS_SERVICE) && typeof win.EIGHTMAX_ANALYSIS_SERVICE.token === 'string' && /^https?:$/.test(String(win.location && win.location.protocol)) ? win.EIGHTMAX_ANALYSIS_SERVICE : null;
    const hands = [], fileReports = [], entries = [];
    let current = -1, curDp = null, curDps = [], curEntry = null, inited = false, conn = connectionFromStatus(null), status = null, job = null, pollTimer = null, statusTimer = null, entrySeq = 0;

    function kv(parent, rows) { const t = el('table'); for (const [k, v] of rows) { const tr = el('tr'); tr.appendChild(el('th', k)); tr.appendChild(el('td', v)); t.appendChild(tr); } parent.appendChild(t); return t; }
    function table(parent, head, rows) { const t = el('table'), h = el('tr'); for (const x of head) h.appendChild(el('th', x)); t.appendChild(h); for (const r of rows) { const tr = el('tr'); for (const x of r) tr.appendChild(el('td', x)); t.appendChild(tr); } parent.appendChild(t); return t; }
    function list(parent, items, empty) { const ul = el('ul'); if (!items.length) ul.appendChild(el('li', empty || '(none)')); for (const i of items) ul.appendChild(el('li', i)); parent.appendChild(ul); return ul; }
    function download(name, text, type) { const a = doc.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; doc.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
    const safeName = (s) => String(s || 'x').replace(/[^A-Za-z0-9.-]+/g, '_');

    // ---- the service (only when it served this page) ----
    async function api(rel, method, body) {
      // the token goes with every API request (GET too: status, jobs and results carry paths, records and state)
      const init = { method: method || 'GET', headers: { 'X-EightMax-Analysis': SVC.token }, cache: 'no-store', credentials: 'same-origin' };
      if (init.method === 'POST') { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(body || {}); }
      const res = await fetch('api/analysis/' + rel, init);
      let json = null; try { json = await res.json(); } catch (e) { json = null; }
      return { status: res.status, json };
    }
    async function refreshStatus(again) {
      if (!SVC) { conn = connectionFromStatus(null); renderSolver(); return; }
      try {
        if (again) await api('identity', 'POST', {});
        const r = await api('status');
        if (r.status !== 200 || !isObj(r.json)) throw new Error('status ' + r.status + (r.json && r.json.code ? ' ' + r.json.code : ''));
        status = r.json; conn = connectionFromStatus(status);
      } catch (e) { status = null; conn = connectionFromStatus(undefined, String(e && e.message || e)); }
      renderSolver(); renderRun();
      clearTimeout(statusTimer);
      if (conn.state === 'checking') statusTimer = setTimeout(() => refreshStatus(false), 800);
    }

    function renderSolver() {
      const box = $('sa-solver'); box.textContent = '';
      const p = el('p', conn.text, conn.state === 'service-connected' ? 'sa-good' : conn.state === 'offline-files-only' || conn.state === 'checking' ? 'muted' : 'sa-bad');
      p.id = 'sa-connection'; p.dataset.state = conn.state; box.appendChild(p);
      const s = status && isObj(status.solver) ? status.solver : null, sv = s && isObj(s.solver) ? s.solver : null;
      // 0.37.0 Milestone 6.6 (package W1): an engine manager without a usable engine names no version (6.5 showed the pinned 5.35 here)
      const none = !!(sv && sv.kind === 'no-engine' && !sv.build);
      const rows = [['Active solver', none ? 'none usable' + (s.code ? ' (' + s.code + ')' : '') : SOLVER.name + ' ' + (sv && sv.version ? sv.version : SOLVER.version) + ', build ' + (sv && sv.build ? sv.build : SOLVER.build) + (sv ? '' : ' (the pinned program of the offline checks; started with RUN-SOLVER-ANALYSIS.cmd, the analysis service names the engine in effect)')]];
      if (sv) {
        rows.push(['Identity verification', sv.identityVerified ? (sv.engineId ? 'verified: program SHA-256 and --build-id match engine ' + sv.engineId + ' (' + (sv.label || 'trusted') + ', EightMax ' + (sv.version || '?') + ')' : 'verified: program SHA-256 and --build-id match the pinned EightMax 5.35') : none ? 'no usable engine' + (s.message ? ': ' + s.message : '') : 'NOT verified' + (s.connection === 'test-program' ? ' (test program)' : '')]);   // 0.37.0 M6.6 fix pass (review m6): the reason, e.g. which selected engine was rejected
        rows.push(['Program', (sv.program || '?') + ' (' + (sv.kind || '?') + ')']);
        rows.push(['Program SHA-256', sv.programSha256 || '-']);
        if (s.buildIdLine) rows.push(['Build id line', s.buildIdLine]);
      } else if (s) rows.push(['Identity verification', 'failed: ' + (s.code || s.connection) + (s.message ? ' - ' + s.message : '')]);
      else rows.push(['Identity verification', SVC ? 'not available yet' : 'not checked in the browser (a page cannot run or hash a program): use RUN-SOLVER-ANALYSIS.cmd identity, or open the section through RUN-SOLVER-ANALYSIS.cmd']);
      rows.push(['Connection', conn.state === 'offline-files-only' ? 'offline files only' : conn.state === 'service-connected' ? 'analysis service connected' : conn.state === 'checking' ? 'analysis service connected (checking)' : 'solver error']);
      if (status && isObj(status.limits)) rows.push(['Service limits (maximum)', ['deals', 'threads', 'memMiB', 'timeoutMs'].map((k) => k + ' ' + status.limits.maximum[k]).join(', ')]);
      // the trained-state cache stays on disk after the service stops (up to its byte limit); RUN-SOLVER-ANALYSIS / the CLI clear it
      // with --delete-cache-on-exit, or the folder can be deleted by hand
      if (status && isObj(status.cache)) rows.push(['Trained-state cache', status.cache.entries + ' state(s), ' + Math.round(status.cache.bytes / 1048576) + ' MiB of at most ' + Math.round(status.cache.maxBytes / 1048576) + ' MiB in ' + status.cache.dir + ' - kept after the service stops (delete the folder, or start the service with --delete-cache-on-exit)']);
      rows.push(['Decision execution', 'none: offline replay analysis only']);
      kv(box, rows);
      $('sa-identity-check').disabled = !SVC;
    }

    // ---- hands ----
    async function importHands(files) {
      let added = 0, bad = 0, firstNew = -1;
      for (const f of files) {
        let text; try { text = await f.text(); } catch (e) { fileReports.push({ name: f.name, records: 0, errors: [{ line: 0, item: null, message: 'cannot be read: ' + e.message }], skipped: [] }); bad++; continue; }
        const p = parseHandsText(f.name, text), rep = { name: f.name, bytes: f.size, records: 0, errors: p.errors, skipped: [] };
        for (const r of p.records) {
          const key = RH.recordKey(r.rec);
          if (hands.some((h) => h.key === key)) { rep.skipped.push(where(r) + ': record key ' + key + ' is already loaded'); continue; }
          hands.push({ file: f.name, line: r.line, item: r.item, rec: r.rec, key }); rep.records++; added++;
          if (firstNew < 0) firstNew = hands.length - 1;
        }
        bad += p.errors.length; fileReports.push(rep);
      }
      renderFiles();
      if (firstNew >= 0) selectHand(firstNew);
      say('Imported ' + added + ' recorded hand(s)' + (bad ? '; ' + bad + ' line(s) or item(s) could not be read (listed above)' : '') + '. Nothing was sent anywhere.', bad ? 'error' : 'ok');
    }
    function addEmbedded(rec, label) {
      const key = RH.recordKey(rec); let i = hands.findIndex((h) => h.key === key);
      if (i < 0 && RH.validate(rec).ok) { hands.push({ file: label, line: null, item: null, rec, key }); i = hands.length - 1; renderFiles(); }
      return i;
    }
    function renderFiles() {
      const box = $('sa-files'); box.textContent = '';
      if (!fileReports.length) box.appendChild(el('p', 'No recorded hands imported. Files are read in this browser; nothing is uploaded or changed.', 'muted'));
      for (const r of fileReports) {
        box.appendChild(el('p', r.name + ': ' + r.records + ' recorded hand(s) loaded' + (r.errors.length ? ', ' + r.errors.length + ' error(s)' : '') + (r.skipped.length ? ', ' + r.skipped.length + ' duplicate(s) skipped' : ''), r.errors.length ? 'sa-bad' : 'sa-good'));
        if (r.errors.length) { const ul = list(box, r.errors.slice(0, 200).map((e) => r.name + ' ' + where(e) + ': ' + e.message)); ul.className = 'sa-parse-errors'; if (r.errors.length > 200) box.appendChild(el('p', '... and ' + (r.errors.length - 200) + ' more', 'muted')); }
        if (r.skipped.length) list(box, r.skipped.slice(0, 50));
      }
      const sel = $('sa-hand'); sel.textContent = '';
      if (!hands.length) { const o = el('option', 'No recorded hands loaded'); o.value = ''; sel.appendChild(o); }
      hands.forEach((h, i) => { const g = h.rec.game || {}; const o = el('option', h.file + (h.line ? ' line ' + h.line : h.item ? ' item ' + h.item : '') + ' - hand ' + h.rec.hand + ' - ' + h.key + ' - ' + g.formatId + ' - ' + (h.rec.actions || []).length + ' actions'); o.value = String(i); sel.appendChild(o); });
      if (current >= 0) sel.value = String(current);
      $('sa-hands-export').disabled = !hands.length; $('sa-hands-clear').disabled = !hands.length;
    }
    function selectHand(i, k) {
      current = i; const h = hands[i]; $('sa-hand').value = String(i);
      const box = $('sa-hand-summary'); box.textContent = '';
      kv(box, handSummaryRows(h.rec, h));
      const rp = HR.replayHand(h.rec);
      box.appendChild(el('p', 'Independent replay of the whole hand in this browser (HandLedger: forced bets, every decision, board, awards, settlement, deal): ' + (rp.ok ? 'ok' : 'FAILED - ' + rp.problems.slice(0, 6).map((p) => p.code + ': ' + p.message).join('; ')), rp.ok ? 'sa-good' : 'sa-bad'));
      curDps = HR.decisionPoints(h.rec);
      const sel = $('sa-dp'); sel.textContent = '';
      curDps.forEach((dp) => { const o = el('option', decisionPointLabel(dp)); o.value = String(dp.actionIndex); sel.appendChild(o); });
      const t = $('sa-dps'); t.textContent = '';
      table(t, ['Action', 'Street', 'Actor', 'Pot (BB)', 'To call (BB)', 'Recorded', 'Reconstruction', 'Tags'], curDps.map((dp) => dp.ok
        ? [dp.actionIndex, dp.street, dp.hero.position + ' seat ' + dp.hero.seat, fmtBB(dp.bb.pot), fmtBB(dp.bb.legal.toCall), dp.recordedAction ? dp.recordedAction.type + (dp.bb.recordedAction && fin(dp.bb.recordedAction.to) && dp.recordedAction.type !== 'fold' && dp.recordedAction.type !== 'check' ? ' ' + fmtBB(dp.bb.recordedAction.to) : '') : 'pending', 'ok (8 cross-checks)', HR.classify(dp).join(', ')]
        : [dp.actionIndex, '-', '-', '-', '-', '-', 'FAILED: ' + (dp.problems || []).map((p) => p.code).join(', '), '']));
      selectDp(isInt(k) ? k : defaultActionIndex(h.rec, curDps.length));
    }
    function selectDp(k) {
      $('sa-dp').value = String(k);
      curDp = curDps.find((d) => d.actionIndex === k) || null;
      renderNode(); renderRun();
      const h = hands[current], e = h ? [...entries].reverse().find((x) => x.key === h.key && x.k === k) : null;
      curEntry = e || null; renderResult();
    }

    // ---- the decision node ----
    function renderNode() {
      const box = $('sa-node'); box.textContent = '';
      const dp = curDp;
      if (!dp) { box.appendChild(el('p', 'Import recorded hands and choose a decision point.', 'muted')); return; }
      if (!dp.ok) { box.appendChild(el('p', 'This decision point could not be reconstructed; nothing is shown or analysed.', 'sa-bad')); list(box, (dp.problems || []).map((p) => p.code + ': ' + p.message)); return; }
      const b = dp.bb, L = dp.legal, LB = b.legal, f = dp.format;
      box.appendChild(el('p', dp.street[0].toUpperCase() + dp.street.slice(1) + ': ' + dp.hero.position + ' (seat ' + dp.hero.seat + ') with ' + dp.hero.cards.join(' ') + ' to act; pot ' + fmtBB(b.pot) + ' BB (' + dp.pot + ' chips), to call ' + fmtBB(LB.toCall) + ' BB (' + L.toCall + ' chips).', 'sa-good'));
      const legal = DV.legalActionsFromDecisionPoint(dp).map((a) => a.kind === 'raise' ? (dp.currentBet === 0 ? 'bet ' : 'raise to ') + fmtBB(a.minBB) + ' - ' + fmtBB(a.maxBB) + ' BB (' + a.minToChips + ' - ' + a.maxToChips + ' chips, below all-in)' : a.kind === 'call' ? 'call ' + fmtBB(LB.callAmount) + ' BB more, to ' + fmtBB(a.toBB) + ' BB' + (a.allIn ? ' (all-in)' : '') : a.kind === 'all-in' ? 'all-in to ' + fmtBB(a.toBB) + ' BB (' + a.toChips + ' chips)' : a.kind);
      const range = !L.canRaise ? 'no raise possible' : L.allInOnly ? 'all-in only: ' + fmtBB(LB.maxRaiseTo) + ' BB (' + L.maxRaiseTo + ' chips); a full raise would be to ' + fmtBB(LB.fullMinRaiseTo) + ' BB' : fmtBB(LB.minRaiseTo) + ' - ' + fmtBB(LB.maxRaiseTo) + ' BB (' + L.minRaiseTo + ' - ' + L.maxRaiseTo + ' chips; the maximum is all-in)';
      const cc = dp.crossCheck ? Object.entries(dp.crossCheck) : [];
      const rows = [
        ['Street', dp.street], ['Board', dp.board.length ? dp.board.join(' ') : '(none)'],
        ['Hero', dp.hero.position + ', seat ' + dp.hero.seat + ', ' + dp.hero.cards.join(' ') + '; stack ' + fmtBB(b.hero.stack) + ' BB behind, ' + fmtBB(b.hero.streetBet) + ' BB in on this street, ' + fmtBB(b.hero.committed) + ' BB committed (start ' + fmtBB(b.hero.startStack) + ' BB)'],
        ['Button and blinds', 'button seat ' + dp.button + ', SB seat ' + dp.sbSeat + ', BB seat ' + dp.bbSeat + (dp.straddleSeat >= 0 ? ', straddle seat ' + dp.straddleSeat : '')],
        ['Blinds and antes', 'SB ' + fmtBB(b.sb) + ' BB, BB 1.0 BB (' + f.bb + ' chips), ante ' + fmtBB(b.ante) + ' BB (' + f.anteType + ')' + (f.straddle ? ', straddle ' + fmtBB(b.straddle) + ' BB' : '') + (f.rake ? ', rake ' + f.rake.percent + ' % cap ' + f.rake.cap + ' chips' + (f.rake.noFlopNoDrop ? ', no flop no drop' : '') : '') + '; ' + f.formatId + ', ' + f.dealtIn + ' dealt in'],
        ['Pot', fmtBB(b.pot) + ' BB (' + dp.pot + ' chips, antes and every bet included)'], ['Current bet', fmtBB(b.currentBet) + ' BB'],
        ['To call', fmtBB(LB.toCall) + ' BB (' + L.toCall + ' chips)' + (L.canCheck ? ', check is free' : '')],
        ['Effective stack', fmtBB(b.effectiveStack) + ' BB (' + dp.effectiveStack + ' chips)'],
        ['Legal actions', legal.join('; ')], ['Raise range', range], ['Reopened', yesNo(L.reopened)],
        ['Recorded action', dp.recordedAction ? dp.recordedAction.type + (b.recordedAction && fin(b.recordedAction.to) ? ' to ' + fmtBB(b.recordedAction.to) + ' BB' : '') : 'none (pending decision of an unfinished record)'],
        ['Classification', HR.classify(dp).join(', ')],
        ['Cross-check with the simulator', cc.length ? cc.map(([k, v]) => k + (v ? ' ok' : ' DIFFERS')).join(', ') : 'nothing recorded to compare'],
      ];
      if (dp.tournamentContext) rows.push(['Tournament context', 'payouts ' + JSON.stringify(dp.tournamentContext.payouts) + ' (ICM context; results are chip EV unless stated)']);
      kv(box, rows);
      box.appendChild(el('h4', 'Seats (preflop order, dealt-in seats)'));
      table(box, ['Seat', 'Position', 'Start (BB)', 'Ante', 'Blind', 'Stack (BB)', 'Street bet', 'Committed', 'Status'], dp.seats.map((s, i) => { const x = b.seats[i]; return [s.seat + (s.seat === dp.hero.seat ? ' (hero)' : '') + (s.seat === dp.button ? ' (button)' : ''), s.position, fmtBB(x.startStack), fmtBB(x.ante), fmtBB(x.blind), fmtBB(x.stack), fmtBB(x.streetBet), fmtBB(x.committed), s.status]; }));
      box.appendChild(el('h4', 'Betting history before this decision'));
      if (!dp.history.length) box.appendChild(el('p', 'No action yet (first decision of the hand).', 'muted'));
      else table(box, ['#', 'Street', 'Seat', 'Position', 'Action', 'To (BB)', 'Added (BB)', 'All-in'], dp.history.map((h, i) => { const x = b.history[i]; return [h.i, h.street, h.seat, h.position, h.type, fmtBB(x.to), fmtBB(x.added), yesNo(h.allIn)]; }));
      const tc = translationCheck(dp), p = el('p', 'Native solver translation (checked offline in this browser): ' + tc.text, tc.ok ? 'sa-good' : 'sa-bad');
      p.id = 'sa-translation'; p.dataset.code = tc.ok ? 'ok' : tc.code; box.appendChild(p);
      if (tc.ok && tc.tr.model.assumptions.length) { const d = el('details'); d.appendChild(el('summary', 'Model assumptions of the translation')); list(d, tc.tr.model.assumptions); box.appendChild(d); }
    }

    // ---- request an analysis (service only) ----
    function renderRun() {
      const note = $('sa-run-note');
      const lim = status && isObj(status.limits) ? status.limits : null;
      if (!SVC) note.textContent = 'Running the solver needs the local analysis service: start RUN-SOLVER-ANALYSIS.cmd (it opens this page connected). Opened as a file, the section imports, reconstructs, verifies and exports, but does not run the solver.';
      else note.textContent = 'The analysis service runs one job at a time within its maximum limits' + (lim ? ' (deals ' + lim.maximum.deals + ', threads ' + lim.maximum.threads + ', memory ' + lim.maximum.memMiB + ' MiB, time ' + lim.maximum.timeoutMs / 1000 + ' s)' : '') + '. The trained state stays outside the application folder.';
      const ok = !!(SVC && conn.analysisPossible && curDp && curDp.ok && !job);
      $('sa-analyze').disabled = !ok; $('sa-cancel').disabled = !job;
      for (const id of ['sa-deals', 'sa-threads', 'sa-mem', 'sa-timeout', 'sa-streams', 'sa-batch', 'sa-source', 'sa-approx']) $(id).disabled = !SVC || !!job;
    }
    function fillLimits() {
      const lim = status && isObj(status.limits) ? status.limits : null, d = Object.assign({}, DEFAULT_LIMITS);
      if (lim && isObj(lim.defaults)) for (const k of Object.keys(d)) { if (isInt(lim.defaults[k])) d[k] = lim.defaults[k]; if (isObj(lim.maximum) && isInt(lim.maximum[k])) d[k] = Math.min(d[k], lim.maximum[k]); }
      $('sa-deals').value = String(d.deals); $('sa-threads').value = String(d.threads); $('sa-mem').value = String(d.memMiB); $('sa-timeout').value = String(Math.round(d.timeoutMs / 1000));
      const st = lim && isObj(lim.defaults) && lim.defaults.streams === 'deal' ? 'deal' : 'shared';
      $('sa-streams').value = st; $('sa-batch').value = String(st === 'deal' ? (isInt(lim.defaults.batchDeals) ? lim.defaults.batchDeals : DEAL_BATCH_DEFAULT) : 1);
    }
    async function requestAnalysis() {
      if (!SVC || !curDp || !curDp.ok || job) return;
      const h = hands[current], n = (id) => { const s = String($(id).value).trim(); return /^\d+$/.test(s) ? Number(s) : NaN; };
      const rl = readLimits({ deals: n('sa-deals'), threads: n('sa-threads'), memMiB: n('sa-mem'), timeoutMs: n('sa-timeout') * 1000, streams: $('sa-streams').value, batchDeals: n('sa-batch') }, status && status.limits ? status.limits.maximum : null);
      if (!rl.ok) { say('Not requested: ' + rl.problems.join('; '), 'error'); return; }
      const request = { source: $('sa-source').value, allowApproximation: $('sa-approx').checked, limits: rl.limits };
      say('Requesting the analysis of ' + h.key + ' action ' + curDp.actionIndex + '...');
      let r; try { r = await api('analyze', 'POST', { record: h.rec, actionIndex: curDp.actionIndex, request }); } catch (e) { say('The analysis service does not answer: ' + e.message, 'error'); refreshStatus(false); return; }
      if (r.status !== 202 || !r.json || !/^[A-Za-z0-9-]{1,64}$/.test(String(r.json.jobId))) {
        const j = r.json || {}; say('Analysis refused (' + r.status + (j.code ? ' ' + j.code : '') + '): ' + (j.message || 'no reason given') + (j.jobId ? ' (running job ' + j.jobId + ')' : ''), 'error'); return;
      }
      job = { id: r.json.jobId, key: h.key, k: curDp.actionIndex, t0: Date.now(), state: 'running', stage: 'queued', cancelRequested: false };
      renderRun(); renderProgress(); poll();
    }
    function renderProgress(extra) {
      const p = $('sa-progress');
      if (!job) { p.textContent = extra || ''; return; }
      p.textContent = 'Job ' + job.id + ' (' + job.key + ' action ' + job.k + '): ' + job.state + ', stage ' + job.stage + ', ' + ((Date.now() - job.t0) / 1000).toFixed(1) + ' s' + (job.cancelRequested ? ' - cancel requested' : '');
      p.dataset.state = job.state;
    }
    async function poll() {
      clearTimeout(pollTimer); if (!job) return;
      let r; try { r = await api('jobs/' + job.id); } catch (e) { r = null; }
      if (!job) return;
      if (!r || r.status !== 200 || !isObj(r.json)) { job.stage = 'service not answering'; renderProgress(); pollTimer = setTimeout(poll, 1000); return; }
      job.state = r.json.state; job.stage = r.json.stage || job.stage; renderProgress();
      if (r.json.state === 'running') { pollTimer = setTimeout(poll, 300); return; }
      const j = job, res = r.json.result; job = null;
      renderProgress('Job ' + j.id + ' ' + j.state + ' after ' + (Number(r.json.seconds) || 0).toFixed(1) + ' s.');
      $('sa-progress').dataset.state = j.state;
      if (isObj(res)) { addEntry(res, 'analysis service job ' + j.id + ' (' + j.state + ')'); say('Analysis ' + j.state + ': ' + (res.coverage ? res.coverage.status : '?') + ' - ' + (res.source ? res.source.label : '') + '. Verified in this browser: ' + curEntry.verification.verdict + '.', curEntry.verification.ok ? 'ok' : 'error'); }
      else say('The job ended without a result.', 'error');
      renderRun(); refreshStatus(false);
    }
    async function cancelJob() {
      if (!job || !SVC) return;
      job.cancelRequested = true; renderProgress();
      try { const r = await api('jobs/' + job.id + '/cancel', 'POST', {}); if (r.status !== 202) say('Cancel answered ' + r.status + (r.json && r.json.code ? ' ' + r.json.code : ''), 'error'); else say('Cancel requested: the service stops the solver process.'); } catch (e) { say('Cancel failed: ' + e.message, 'error'); }
    }

    // ---- results ----
    function findRecord(key) { const h = hands.find((x) => x.key === key); return h ? h.rec : null; }
    function addEntry(result, origin) {
      const verification = verifyResult(result, { findRecord });
      const key = isObj(result) && isObj(result.input) ? result.input.recordKey : null, k = isObj(result) && isObj(result.input) ? result.input.actionIndex : null;
      const e = { id: ++entrySeq, origin, result, verification, key, k };
      entries.push(e); curEntry = e;
      // the result's own record is added to the loaded hands only when it is the record the result names (SHA-256 and key)
      if (verification.record && verification.recordMatches) { const i = addEmbedded(verification.record, '(record embedded in ' + origin + ')'); if (i >= 0 && isInt(k)) { if (i !== current) selectHand(i, k); else selectDp(k); curEntry = e; } }
      renderResult(); renderEntries();
      return e;
    }
    async function importResult(f) {
      let text; try { text = await f.text(); } catch (e) { say('Cannot read ' + f.name + ': ' + e.message, 'error'); return; }
      let res; try { res = JSON.parse(text.replace(/^\uFEFF/, '')); } catch (e) { say(f.name + ' is not JSON: ' + e.message, 'error'); return; }
      if (!isObj(res) || res.format !== R.FORMAT) { say(f.name + ' is not a saved analysis result (format ' + JSON.stringify(isObj(res) ? res.format : typeof res) + ')' + (isObj(res) && res.format === RH.FORMAT ? ': it is a recorded hand, use "Import recorded hands"' : ''), 'error'); return; }
      const e = addEntry(res, 'file ' + f.name);
      say('Imported ' + f.name + ': ' + e.verification.verdict + ' in this browser (' + e.verification.checks.filter((c) => !c.notCheckable && c.ok).length + ' checks passed, ' + e.verification.checks.filter((c) => !c.ok).length + ' failed, ' + e.verification.checks.filter((c) => c.notCheckable).length + ' not checkable here).', e.verification.ok ? 'ok' : 'error');
    }
    function replayEntry() {
      if (!curEntry) return;
      curEntry.verification = verifyResult(curEntry.result, { findRecord });
      renderResult(); renderEntries();
      say('Verified again (decision point re-reconstructed, actions re-validated): ' + curEntry.verification.verdict + '.', curEntry.verification.ok ? 'ok' : 'error');
    }
    function renderEntries() {
      const box = $('sa-results'); box.textContent = '';
      if (!entries.length) { box.appendChild(el('p', 'No analysis results yet.', 'muted')); return; }
      const t = table(box, ['#', 'Origin', 'Record key', 'Action', 'Source', 'Status', 'In this browser', ''], []);
      for (const e of entries) {
        const r = e.result || {}, tr = el('tr');
        for (const x of [e.id, e.origin, e.key, e.k, r.source ? SOURCE_TEXT[r.source.kind] || r.source.kind : '-', r.coverage ? r.coverage.status : '-', e.verification.verdict]) tr.appendChild(el('td', x));
        const td = el('td'), b = el('button', e === curEntry ? 'Shown' : 'Show', 'small quiet'); b.disabled = e === curEntry;
        b.onclick = () => { curEntry = e; const i = hands.findIndex((h) => h.key === e.key); if (i >= 0 && isInt(e.k)) { if (i !== current) selectHand(i, e.k); else selectDp(e.k); } curEntry = e; renderResult(); renderEntries(); };
        td.appendChild(b); tr.appendChild(td); t.appendChild(tr);
      }
    }
    function renderResult() {
      const vbox = $('sa-verify'), box = $('sa-result'); vbox.textContent = ''; box.textContent = '';
      $('sa-replay').disabled = !curEntry; $('sa-result-export').disabled = !curEntry;
      if (!curEntry) { box.appendChild(el('p', curDp ? 'No analysis result for this decision yet: import a saved result' + (SVC ? ' or request an analysis.' : '.') : 'No result.', 'muted')); box.dataset.kind = ''; return; }
      const r = curEntry.result, v = curEntry.verification, kind = isObj(r.source) ? r.source.kind : 'none';
      const vt = v.verdict === 'verified' ? 'VERIFIED in this browser' : v.verdict === 'structure-verified' ? 'STRUCTURE VERIFIED in this browser - solver numbers NOT verified (frequencies and EVs: node tools/solver-analysis-0370m64.cjs verify-result FILE, --recompute for a native result)' : 'REJECTED in this browser';
      const head = el('p', vt + ' - ' + curEntry.origin + ' - ' + (isObj(r.input) ? r.input.recordKey + ', action ' + r.input.actionIndex : ''), v.verdict === 'verified' ? 'sa-good' : v.verdict === 'structure-verified' ? 'sa-warn' : 'sa-bad');
      head.id = 'sa-verdict'; head.dataset.verdict = v.verdict; vbox.appendChild(head);
      const cl = list(vbox, v.checks.map((c) => (c.notCheckable ? 'not checkable here: ' : c.ok ? 'ok: ' : 'FAILED: ') + c.name + (c.detail ? ' - ' + c.detail : ''))); cl.id = 'sa-checks';
      if (v.mismatches.length) { vbox.appendChild(el('h4', 'Mismatches between the saved decision point and the one reconstructed here')); const t = table(vbox, ['Field', 'Saved in the result', 'Reconstructed here'], v.mismatches.map((m) => [m.path, m.saved, m.rebuilt])); t.id = 'sa-mismatches'; }
      box.dataset.kind = kind;
      const status = isObj(r.coverage) ? r.coverage.status : null;
      const srcText = kind === 'none' ? (status === 'error' ? 'error' : 'unsupported') : SOURCE_TEXT[kind] || String(kind);
      const sp = el('p', 'Strategy source: ' + srcText + ' - ' + (isObj(r.source) ? r.source.label : ''), kind === 'none' ? 'sa-bad' : kind === 'approximation' ? 'sa-bad' : 'sa-good'); sp.id = 'sa-source-label'; box.appendChild(sp);
      if (kind === 'none' || (Array.isArray(r.errors) && r.errors.length)) {
        box.appendChild(el('h4', status === 'error' ? 'Errors' : 'Unsupported: the reason'));
        const ul = list(box, (Array.isArray(r.errors) ? r.errors : []).map((e) => (isObj(e) ? e.code + ': ' + e.message : String(e)))); ul.id = 'sa-errors';
        const det = isObj(r.source) && isObj(r.source.detail) ? r.source.detail : {};
        if (Array.isArray(det.reasons) && det.reasons.length) { box.appendChild(el('h4', 'Reasons by library / stage')); list(box, det.reasons.map(String)); }
        if (kind === 'none') box.appendChild(el('p', 'No strategy is shown for an unsupported or failed analysis (no nearest strategy is substituted).', 'muted'));
      }
      if (kind !== 'none' && !v.ok) { box.appendChild(el('p', 'This result failed the verification above: its frequencies and EVs are NOT shown.', 'sa-bad')); renderHonesty(box); return; }
      if (kind !== 'none') renderNumbers(box, r);
      renderHonesty(box);
    }
    function renderNumbers(box, r) {
      const dps = isObj(r.input) && isObj(r.input.decisionPoint) ? r.input.decisionPoint : null, cb = dps && fin(dps.currentBetBB) ? dps.currentBetBB : null;
      const d = isObj(r.source.detail) ? r.source.detail : {};
      const drows = [];
      if (r.source.kind === 'native-calculation') {
        drows.push(['Engine', (d.engine || 'EightMax') + ', build ' + (d.build || (r.solver && r.solver.build) || '?')]);
        drows.push(['Training', (d.trainingDeals || d.deals || '?') + ' deals' + (d.streams === 'deal' ? ' (deal streams, batches of ' + d.batchDeals + ', ' + d.iterations + ' iterations)' : ' (shared action stream: trains on one thread)') + ', threads requested ' + d.threadsRequested + ', used ' + d.threadsUsed + ', abstraction ' + d.abstraction + ', payoff ' + d.payoff + ', ' + d.n + ' live seats']);
        if (r.solver) drows.push(['Solver identity', (r.solver.identityVerified ? 'verified' : 'NOT verified') + ' - ' + r.solver.program + ' ' + (r.solver.programSha256 || '')]);
      } else {
        drows.push(['Chart', (d.chartId || '?') + ' (' + (d.libraryGlobal || d.library || '?') + ', model ' + d.model + ')' + (d.experimental ? ', experimental' : '')]);
        drows.push(['Chart file', (d.file || '?') + ' SHA-256 ' + (d.sha256 || '?')]);
        if (fin(d.exploitability)) drows.push(['Model exploitability', d.exploitability + ' ' + (d.exploitabilityUnit || '')]);
        if (Array.isArray(d.mapping)) drows.push(['Approximation mapping', d.mapping.map((m) => (m.what || '') + ': ' + short(m.from) + ' -> ' + short(m.to)).join('; ') + (d.rule ? ' (rule: ' + d.rule + ')' : '')]);
      }
      if (d.evConvention) drows.push(['EV convention', d.evConvention]);
      kv(box, drows);
      box.appendChild(el('h4', 'Action frequencies' + (r.hero ? ' of ' + (r.hero.class169 || '') + ' ' + (Array.isArray(r.hero.cards) ? r.hero.cards.join('') : '') : '')));
      const t = table(box, ['Action', 'Category', 'To (BB)', 'To (chips)', 'Frequency', 'EV (BB)', 'Std error', 'EV status', 'Legal'], r.actions.map((a) => [actionText(a, cb), categoryOf(a.kind, cb), a.kind === 'fold' || a.kind === 'check' ? '-' : fmtBB(a.toBB), a.kind === 'fold' || a.kind === 'check' || !fin(a.toChips) ? '-' : a.toChips + (a.rounded ? ' (rounded from ' + a.exactChips + ')' : ''), pct(a.frequency), num3(a.evBB), num3(a.evStdErr), a.evStatus || '-', yesNo(a.legal)]));
      t.id = 'sa-actions';
      const cats = {}; for (const a of r.actions) { const c = categoryOf(a.kind, cb); cats[c] = (cats[c] || 0) + (fin(a.frequency) ? a.frequency : 0); }
      box.appendChild(el('p', 'By category: ' + ['fold', 'check', 'call', 'bet', 'raise', 'all-in'].filter((c) => c in cats).map((c) => c + ' ' + pct(cats[c])).join(', ')));
      if (isObj(r.aggregate) && Array.isArray(r.aggregate.frequencies)) box.appendChild(el('p', 'Whole range at this node (' + (r.aggregate.scope || '') + '): ' + r.aggregate.frequencies.map((x) => { const a = r.actions.find((y) => y.id === x.id); return (a ? actionText(Object.assign({}, a, { chartLabel: null }), cb) : x.label || x.id) + ' ' + pct(x.frequency); }).join(', '), 'muted'));
      const bs = el('p', 'Available bet sizes in the ' + (r.source.kind === 'native-calculation' ? 'solved tree' : 'chart') + ': ' + (r.betSizes.length ? r.betSizes.map((x) => fmtBB(x) + ' BB').join(', ') : 'none')); bs.id = 'sa-bet-sizes'; box.appendChild(bs);
      const nit = (isObj(r.node) && Array.isArray(r.node.notInTree) ? r.node.notInTree : Array.isArray(d.notInTree) ? d.notInTree : []);
      if (nit.length) list(box, nit.map((x) => 'Not in the solved tree: ' + (x.reason || x.id)));
      const cov = isObj(r.coverage) ? r.coverage : {}, q = isObj(cov.quality) ? cov.quality : {};
      box.appendChild(el('h4', 'Coverage and quality'));
      const crows = [['Coverage status', cov.status || '-']];
      for (const [k, label] of [['visited', 'Node visited in training'], ['rowFound', 'Strategy row found'], ['keyFound', 'Abstraction key found'], ['evStatus', 'EV status'], ['evMethod', 'EV method'], ['influence', 'Fallback influence'], ['maxFallbackShare', 'Largest fallback share']]) if (q[k] !== undefined && q[k] !== null) crows.push([label, typeof q[k] === 'boolean' ? yesNo(q[k]) : k === 'maxFallbackShare' ? pct(q[k]) : String(q[k])]);
      if (q.evWarning) crows.push(['EV warning', q.evWarning]);
      kv(box, crows).id = 'sa-coverage';
      const wl = list(box, (Array.isArray(cov.warnings) ? cov.warnings : []).map((w) => 'WARNING ' + w.code + ': ' + w.message), 'No quality warnings.'); wl.id = 'sa-warnings';
      box.appendChild(el('h4', 'Calculation time and resources'));
      const tm = isObj(r.timing) ? r.timing : {}, rs = isObj(r.resources) ? r.resources : {};
      const tl = el('p', Object.entries(tm).filter(([, x]) => fin(x)).map(([k, x]) => k.replace(/Ms$/, '') + ' ' + x.toFixed(1) + ' ms').join(', ') + (fin(rs.peakRssMiB) ? '; peak memory ' + rs.peakRssMiB + ' MiB' : '') + (fin(rs.stateBytes) ? '; trained state ' + rs.stateBytes + ' bytes' : '')); tl.id = 'sa-timing'; box.appendChild(tl);
      const rp = isObj(r.reproducibility) ? r.reproducibility : null;
      if (rp) { const det = el('details'); det.appendChild(el('summary', 'Reproducibility (hashes, EV bits, seeds)')); kv(det, [['Spec SHA-256', rp.specSha256 || '-'], ['State SHA-256', rp.stateSha256 || '-'], ['Node output SHA-256', rp.nodeOutputSha256 || '-'], ['EV bits', Array.isArray(rp.evBits) ? rp.evBits.join(' ') : '-'], ['Seeds', short(rp.seeds)]]); box.appendChild(det); }
      const all = el('details'); all.appendChild(el('summary', 'Source details (as saved)')); const pre = el('pre', null, 'vision-results'); pre.textContent = JSON.stringify(d, null, 1).slice(0, 20000); all.appendChild(pre); box.appendChild(all);
    }
    function renderHonesty(box) { const p = el('p', HONESTY, 'sa-banner'); p.id = 'sa-result-honesty'; box.appendChild(p); }

    // ---- wiring ----
    function init() {
      inited = true;
      $('sa-hands-open').onclick = () => $('sa-hands-file').click();
      $('sa-hands-file').onchange = () => { const fs = Array.from($('sa-hands-file').files || []); $('sa-hands-file').value = ''; if (fs.length) importHands(fs); };
      $('sa-hand').onchange = () => { const i = Number($('sa-hand').value); if (isInt(i) && hands[i]) selectHand(i); };
      $('sa-dp').onchange = () => { const k = Number($('sa-dp').value); if (isInt(k)) selectDp(k); };
      $('sa-hands-export').onclick = () => { if (!hands.length) return; download('recorded-hands-' + hands.length + '.jsonl', RH.toJsonl(hands.map((h) => h.rec)), 'application/x-ndjson'); say('Exported ' + hands.length + ' recorded hand(s) (canonical JSONL).', 'ok'); };
      $('sa-hands-clear').onclick = () => { hands.length = 0; fileReports.length = 0; current = -1; curDp = null; curDps = []; $('sa-dp').textContent = ''; $('sa-dps').textContent = ''; $('sa-hand-summary').textContent = ''; renderFiles(); renderNode(); renderRun(); curEntry = null; renderResult(); say('Cleared the loaded hands (the files are unchanged).'); };
      $('sa-result-open').onclick = () => $('sa-result-file').click();
      $('sa-result-file').onchange = () => { const f = ($('sa-result-file').files || [])[0]; $('sa-result-file').value = ''; if (f) importResult(f); };
      $('sa-replay').onclick = replayEntry;
      $('sa-result-export').onclick = () => { if (!curEntry) return; const r = curEntry.result, inp = isObj(r.input) ? r.input : {}; download('solver-analysis-' + safeName(inp.recordKey) + '-a' + inp.actionIndex + '.json', JSON.stringify(r, null, 1) + '\n', 'application/json'); say('Exported the shown result unchanged (' + curEntry.verification.verdict + ' in this browser).', 'ok'); };
      $('sa-analyze').onclick = requestAnalysis; $('sa-cancel').onclick = cancelJob;
      $('sa-streams').onchange = () => { const b = $('sa-batch'); if ($('sa-streams').value === 'deal') { if (String(b.value).trim() === '1' || !String(b.value).trim()) b.value = String(DEAL_BATCH_DEFAULT); } else b.value = '1'; };
      $('sa-identity-check').onclick = () => { say('Checking the solver identity again...'); refreshStatus(true).then(() => say('Solver check: ' + conn.text, conn.state === 'service-connected' ? 'ok' : 'error')); };
      $('sa-honesty').textContent = HONESTY;
      fillLimits(); renderSolver(); renderFiles(); renderNode(); renderRun(); renderResult(); renderEntries();
      if (SVC) refreshStatus(false).then(fillLimits);
    }
    $('sa-nav').onclick = () => { $('sa-panel').hidden = false; if (!inited) init(); $('sa-panel').scrollIntoView({ block: 'start' }); };
    $('sa-close').onclick = () => { $('sa-panel').hidden = true; };
    win.solverAnalysisPanel = Object.freeze({ get hands() { return hands; }, get decisionPoint() { return curDp; }, get decisionPoints() { return curDps; }, get entries() { return entries; }, get shown() { return curEntry; },
      get connection() { return conn; }, get job() { return job; }, serviceDetected: !!SVC, executionEnabled: false, helpers,
      // 0.37.0 Milestone 6.5 (package U): the same-origin request function for section 7 (src/solver-analysis-ui-0370m65.js), which makes no request itself
      api: SVC ? api : null });
  }

  if (typeof window !== 'undefined' && typeof document !== 'undefined' && document.getElementById('sa-panel') && RH && HR && T && DV && R) mount(window, document);
  return Object.freeze(helpers);
});
