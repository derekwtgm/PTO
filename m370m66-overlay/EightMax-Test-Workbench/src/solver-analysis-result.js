/* EightMax Test Workbench 0.37.0 Milestone 6.4: SOLVER ANALYSIS RESULT - the format of one analysed decision (OFFLINE replay only).
 *
 * {format:'eightmax-workbench-solver-analysis', version:1} (design section 8):
 *   { format, version, createdBy:{workbench:'0.37.0-m6.4', tool},
 *     solver:{name:'EightMax', version:'5.35', build, program, programSha256, identityVerified, kind},
 *     input:{recordKey, recordSha256, actionIndex, decisionPoint:<summary in BB>, record?},
 *     request:{source:'auto'|'native'|'precomputed', limits:{deals, threads, memMiB, timeoutMs, evSamples, evSeed, streams?, batchDeals?}, allowApproximation, ...},
 *     source:{kind:'native-calculation'|'precomputed-strategy'|'approximation'|'none', label, detail{...}},
 *     node:{path, board, stateId, history[], matchesRecordedLine, pot, price, heroStack, effectiveStack},      (amounts in BB)
 *     hero:{cards, comboId, rangeIndex, class169},
 *     actions:[{id, kind:'fold'|'check'|'call'|'raise'|'all-in', toChips, toBB, frequency, evBB, evStdErr, evStatus, legal, label}],
 *     betSizes:[toBB...], aggregate:{...range-level frequencies where available},
 *     coverage:{status:'exact'|'approximate'|'unsupported'|'error', quality:{visited, rowFound, evStatus, influence, maxFallbackShare}, warnings[]},
 *     timing:{identityMs, trainMs, nodeMs, evMs, lookupMs, totalMs}, resources:{peakRssMiB, stateBytes},
 *     reproducibility:{specSha256, stateSha256, nodeOutputSha256, evBits[], seeds},
 *     validation:{ok, problems[]}, errors:[{code, message}], gtoClaim:false, accuracyVerified:false }
 *
 * RULES (validate() enforces them):
 *   - gtoClaim and accuracyVerified are always false: no result states a percentage of GTO or a verified accuracy.
 *   - source 'native-calculation' and 'precomputed-strategy' are status 'exact' (the recorded line itself was solved or looked up);
 *     quality problems of a native calculation (node not visited, no strategy row, fallback share, EV influence) do NOT change the
 *     source or the status: they are listed in coverage.quality and coverage.warnings and must be shown with the result.
 *   - 'approximation' is status 'approximate' and only exists when request.allowApproximation is true; source.detail.mapping says what
 *     was mapped.
 *   - 'none' is status 'unsupported' (code + reason in errors) or 'error'; it lists NO actions (never a recommendation). A result whose
 *     solver output failed the decision validation is turned into 'none' / 'error' with the problems (the rejected numbers are kept
 *     only in source.detail.rejected, for diagnosis).
 *   - every action of an exact or approximate result has a finite frequency in [0, 1]; they sum to 1 within 1e-6; EVs are finite or null.
 *   - a native calculation records specSha256, stateSha256 and nodeOutputSha256 (64 hex digits) and the EV bits (16 hex digits or null).
 *
 * API: make(parts) -> result (key order fixed; gtoClaim / accuracyVerified forced false), validate(result) -> {ok, problems[{code,message}]},
 *      canonical(result, {stable}) -> JSON text with sorted keys (stable: without timing, resources, machine paths, cache hits and the
 *                                     EV output hash, which covers the engine's own run times; evBits are kept),
 *      summary(result) -> {status, sourceKind, label, hero, node, actions[], mostFrequent, warnings, errors, text[]},
 *      decisionPointSummary(dp, {tags}) -> the input.decisionPoint block, actionLabel(action), heroClassName(cards), statusOf(kind),
 *      SOURCE_KINDS, STATUS, REQUEST_SOURCES, KINDS, INFLUENCE, WARNING_CODES.
 * Pure: no I/O. Node and the browser (global WorkbenchSolverAnalysisResult). Never throws.
 *
 * 0.37.0 Milestone 6.5 (package T, additive; version 1 results are made and validated exactly as before):
 *   {version:2, createdBy:{workbench:'0.37.0-m6.5'}} adds after 'hero' the blocks
 *     route:'preflop-mccfr'|'mw-mccfr-postflop'|'hu-dcfr'|null, rootStreet:'preflop'|'flop'|'turn'|'river'|null,
 *     resultClass:'exact'|'approximate'|'precomputed'|'insufficiently-trained'|'unsupported'|'error' (design 0.3 item 2 / 4),
 *     linked:null|{stages:[{index, street, route, ...hashes, budget, measurements}], thresholds, rangeFallbackMax, ...}
 *   and the coverage status 'insufficiently-trained' (source none: the quality checks failed; NO actions, the reason in errors, the
 *   withheld numbers only in source.detail.withheld). Rules: native-calculation -> resultClass exact or approximate (a trained strategy is
 *   approximate); precomputed-strategy -> precomputed; approximation -> approximate; none -> unsupported / insufficiently-trained / error
 *   as its status. makeV2(parts), validate() dispatches on version; KEYS_V2, RESULT_CLASSES, ROUTES, VERSION_2, WORKBENCH_65.
 * 0.37.0 Milestone 6.6: makeV2 writes createdBy.workbench '0.37.0-m6.6' (WORKBENCH_CURRENT); validate accepts every version of
 *   WORKBENCHES_V2 ('0.37.0-m6.5', '0.37.0-m6.6'). Version 1 results keep WORKBENCH '0.37.0-m6.4' exactly as before.
 * 0.37.0 Milestone 6.6 (package H, design 4 item 4): the result class 'approximate-abstracted' (ABSTRACTED) for a native result solved on,
 *   or with ranges propagated through, an EXPLICITLY ABSTRACTED heads-up tree (opt-in, analysis/abstraction-0370m66.cjs). Rules: a native
 *   result is approximate-abstracted iff linked.abstraction.applied (isAbstracted); it must list its abstracted stages and every mapping
 *   (linked.stages[i].abstraction.mappings: sizeLists, maxBets, recordedActions). Warning codes 'abstracted-tree' and 'hu-time-limit'.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WorkbenchSolverAnalysisResult = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const FORMAT = 'eightmax-workbench-solver-analysis', VERSION = 1, WORKBENCH = '0.37.0-m6.4';
  const SOURCE_KINDS = Object.freeze(['native-calculation', 'precomputed-strategy', 'approximation', 'none']);
  const STATUS = Object.freeze(['exact', 'approximate', 'unsupported', 'error']);
  const REQUEST_SOURCES = Object.freeze(['auto', 'native', 'precomputed']);
  const KINDS = Object.freeze(['fold', 'check', 'call', 'raise', 'all-in']);
  const INFLUENCE = Object.freeze(['none', 'minor', 'notable', 'substantial']);
  const FREQ_TOL = 1e-6;
  // 0.37.0 Milestone 6.5 (package T): version 2 (postflop roots, routing, linked stages, result classes)
  const VERSION_2 = 2, WORKBENCH_65 = '0.37.0-m6.5';
  // 0.37.0 Milestone 6.6 (package W1, design 5.4): this Workbench makes version 2 results as 0.37.0-m6.6 (the format is unchanged) and
  // accepts the SET of Workbench versions whose version 2 results it reads (6.5 results stay valid; was: equal to WORKBENCH_65)
  const WORKBENCH_66 = '0.37.0-m6.6', WORKBENCH_CURRENT = WORKBENCH_66, WORKBENCHES_V2 = Object.freeze([WORKBENCH_65, WORKBENCH_66]);
  const STATUS_2 = Object.freeze(['exact', 'approximate', 'unsupported', 'error', 'insufficiently-trained']);
  // 0.37.0 Milestone 6.6 (package H, design 4 item 4): 'approximate-abstracted' = a native strategy solved on (or with ranges propagated
  // through) an EXPLICITLY ABSTRACTED heads-up tree (opt-in, labelled; linked.abstraction lists every mapping). Never 'approximate'.
  const RESULT_CLASSES = Object.freeze(['exact', 'approximate', 'precomputed', 'insufficiently-trained', 'unsupported', 'error', 'approximate-abstracted']);
  const ABSTRACTED = 'approximate-abstracted';
  /** true when a version 2 result used an abstracted tree (linked.abstraction.applied), whatever its class (package H). */
  const isAbstracted = (r) => isObj(r) && isObj(r.linked) && isObj(r.linked.abstraction) && r.linked.abstraction.applied === true;
  const ROUTES = Object.freeze(['preflop-mccfr', 'mw-mccfr-postflop', 'hu-dcfr']);
  const ROOT_STREETS = Object.freeze(['preflop', 'flop', 'turn', 'river']);
  // the two claims every result makes, whatever produced it: no claim of game-theory-optimal play, accuracy not verified
  const CLAIMS = Object.freeze({ gtoClaim: false, accuracyVerified: false });
  const KEYS = Object.freeze(['format', 'version', 'createdBy', 'solver', 'input', 'request', 'source', 'node', 'hero', 'actions', 'betSizes', 'aggregate',
    'coverage', 'timing', 'resources', 'reproducibility', 'validation', 'errors', 'gtoClaim', 'accuracyVerified']);
  const KEYS_V2 = Object.freeze(['format', 'version', 'createdBy', 'solver', 'input', 'request', 'source', 'node', 'hero', 'route', 'rootStreet', 'resultClass', 'linked',
    'actions', 'betSizes', 'aggregate', 'coverage', 'timing', 'resources', 'reproducibility', 'validation', 'errors', 'gtoClaim', 'accuracyVerified']);
  const WARNING_CODES = Object.freeze({
    'node-not-visited': 'The engine never visited the hero decision while training: there is no trained strategy here (budget too small)',
    'row-missing': 'The hero hand has no stored strategy row at this node (budget too small)',
    'key-not-found': 'The hero hand\'s abstraction key is not in the trained table (budget too small)',
    'reach-uses-uniform': 'The hero hand\'s reach used the uniform fallback for an earlier own decision',
    'influence-notable': 'Between 5 % and 25 % of the EV probability mass passed through states without a stored strategy (uniform fallback)',
    'influence-substantial': '25 % or more of the EV probability mass passed through states without a stored strategy (uniform fallback)',
    'fallback-share-high': 'An action\'s EV relies on the uniform fallback for 25 % or more of its probability mass',
    'ev-not-run': 'Action EVs were not requested',
    'ev-incomplete': 'The EV calculation did not end completed: its numbers are not used',
    'ev-unavailable': 'The engine reported no EV for the hero hand',
    'rounded-size': 'An engine bet size is not whole chips; it is shown rounded to whole chips',
    'not-in-tree': 'A Workbench action is not part of the solved tree (no frequency for it)',
    'identity-not-verified': 'The solver program identity was not verified',
    'approximation': 'APPROXIMATION: the answer belongs to a nearby situation, not to this hand',
    'chart-warning': 'A note of the precomputed chart',
    'model-assumption': 'A modelling assumption of the translation',
    'icm-context': 'The hand has a tournament payout context; this result is chip EV',
    'cache-hit': 'The trained state came from the analysis cache (same spec SHA-256 and deals)',
    'threads-not-used': 'mwcli trained on fewer threads than requested (the shared action stream trains on one thread; streams "deal" uses more)',
    // 0.37.0 Milestone 6.5 (package T)
    'range-fallback': 'A linked stage built a range partly from the uniform fallback (states without a stored strategy)',
    'range-fallback-override': 'OVERRIDE: a range fallback share above the threshold was accepted by the user (labelled; quality not established)',
    'hero-floor': 'The hero hand had (almost) no weight in its range; it was raised to the hero floor so the engine reports it',
    'frequencies-renormalised': 'The engine printed rounded frequencies; they were renormalised to sum to 1',
    'hu-exploitability': 'Exploitability of the stored heads-up strategy within the solved bet-size tree (not a GTO claim for the real game)',
    'size-not-in-tree': 'A recorded size could not be added to the solved tree',
    'mw-route-for-heads-up': 'MCCFR postflop route used for a heads-up spot (labelled fallback: the DCFR solver was not available or not chosen)',
    // 0.37.0 Milestone 6.6 (package Q, design 3.2 item 1): two-stage EV
    'ev-second-run': 'Two-stage EV: the first EV was not precise enough; an independent second EV with more samples is shown and judged alone (never pooled)',
    'ev-samples-capped': 'Two-stage EV: the samples needed for the EV precision are above the engine maximum or the time budget; no second run (ev-ci95 FAIL)',
    'ev-second-run-failed': 'Two-stage EV: the second EV run failed or did not complete; the first run is shown and its ev-ci95 FAIL stands',
    'ev-second-seed-shared': 'Two-stage EV: no second seed whose block streams start at no start of the first run was found in 1,000 tries; the second run shares streams with the first (recorded)',
    // 0.37.0 Milestone 6.6 (package H, design 4 items 4 and 6)
    'abstracted-tree': 'A heads-up DCFR stage did not fit memory and was solved on an explicitly abstracted tree (opt-in setting; every mapping in linked.abstraction): result class approximate-abstracted',
    'hu-time-limit': 'The heads-up DCFR solve limit was set from the measured time model (prediction x safety, floor and ceiling; the model is recorded in the stage)',
  });

  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const fin = (v) => typeof v === 'number' && Number.isFinite(v);
  const isInt = (v) => Number.isSafeInteger(v);
  const HEX64 = /^[0-9a-f]{64}$/, HEX16 = /^[0-9a-f]{16}$/;
  const r6 = (x) => (fin(x) ? Math.round(x * 1e6) / 1e6 : null);
  const RANKS = '23456789TJQKA';

  /** 'raise' to 7.5 -> 'Raise to 7.5' (display). */
  function actionLabel(a) {
    if (!isObj(a)) return '';
    const bb = fin(a.toBB) ? String(r6(a.toBB)) : '';
    if (a.kind === 'fold') return 'Fold';
    if (a.kind === 'check') return 'Check';
    if (a.kind === 'call') return 'Call' + (bb ? ' ' + bb : '');
    if (a.kind === 'raise') return 'Raise to' + (bb ? ' ' + bb : '');
    if (a.kind === 'all-in') return 'All-in' + (bb ? ' ' + bb : '');
    return String(a.kind || '');
  }

  /** ['5d','5h'] -> '55', ['Ah','Kh'] -> 'AKs', ['Ah','Kd'] -> 'AKo'; null when malformed. */
  function heroClassName(cards) {
    if (!Array.isArray(cards) || cards.length !== 2 || cards.some((c) => typeof c !== 'string' || c.length !== 2)) return null;
    const a = RANKS.indexOf(cards[0][0]), b = RANKS.indexOf(cards[1][0]);
    if (a < 0 || b < 0) return null;
    const hi = Math.max(a, b), lo = Math.min(a, b);
    if (hi === lo) return RANKS[hi] + RANKS[lo];
    return RANKS[hi] + RANKS[lo] + (cards[0][1] === cards[1][1] ? 's' : 'o');
  }

  function statusOf(kind, unsupported) {
    if (kind === 'native-calculation' || kind === 'precomputed-strategy') return 'exact';
    if (kind === 'approximation') return 'approximate';
    return unsupported ? 'unsupported' : 'error';
  }

  /** The decision point in big blinds for input.decisionPoint (display and re-verification). */
  function decisionPointSummary(dp, opts) {
    try {
      if (!isObj(dp)) return null;
      const o = opts || {};
      if (dp.ok !== true) return { ok: false, recordKey: dp.recordKey || null, hand: dp.hand === undefined ? null : dp.hand, actionIndex: dp.actionIndex === undefined ? null : dp.actionIndex, problems: Array.isArray(dp.problems) ? dp.problems.slice(0, 20) : [] };
      const bb = dp.format.bb, B = (x) => (x === null || x === undefined ? null : r6(x / bb)), L = dp.legal;
      return {
        ok: true, recordKey: dp.recordKey, hand: dp.hand, actionIndex: dp.actionIndex,
        format: { formatId: dp.format.formatId, classification: dp.format.classification, maxSeats: dp.format.maxSeats, dealtIn: dp.format.dealtIn,
          sbBB: B(dp.format.sb), bbChips: bb, anteBB: B(dp.format.ante), anteType: dp.format.anteType, straddle: dp.format.straddle ? { amountBB: B(dp.format.straddle.amount) } : null,
          rake: dp.format.rake ? Object.assign({ percent: dp.format.rake.percent, capBB: B(dp.format.rake.cap), noFlopNoDrop: dp.format.rake.noFlopNoDrop },
            dp.format.rake.capsByPlayers ? { capsByPlayersBB: Object.fromEntries(Object.entries(dp.format.rake.capsByPlayers).map(([k, v]) => [k, B(v)])) } : {}) : null },
        button: dp.button, sbSeat: dp.sbSeat, bbSeat: dp.bbSeat,
        hero: { seat: dp.hero.seat, position: dp.hero.position, cards: dp.hero.cards.slice(), startStackBB: B(dp.hero.startStack), stackBB: B(dp.hero.stack), streetBetBB: B(dp.hero.streetBet), committedBB: B(dp.hero.committed) },
        street: dp.street, board: dp.board.slice(), potBB: B(dp.pot), currentBetBB: B(dp.currentBet),
        legal: { toCallBB: B(L.toCall), callAmountBB: B(L.callAmount), canFold: L.canFold, canCheck: L.canCheck, canCall: L.canCall, canRaise: L.canRaise,
          minRaiseToBB: B(L.minRaiseTo), maxRaiseToBB: B(L.maxRaiseTo), reopened: L.reopened, allInOnly: L.allInOnly },
        seats: dp.seats.map((s) => ({ seat: s.seat, position: s.position, startStackBB: B(s.startStack), stackBB: B(s.stack), streetBetBB: B(s.streetBet), committedBB: B(s.committed), status: s.status })),
        line: dp.history.map((h) => ({ i: h.i, street: h.street, seat: h.seat, position: h.position, type: h.type, toBB: B(h.to), allIn: h.allIn })),
        effectiveStackBB: B(dp.effectiveStack),
        recordedAction: dp.recordedAction ? { type: dp.recordedAction.type, toBB: B(dp.recordedAction.to) } : null,
        tournamentContext: dp.tournamentContext ? true : false,
        tags: Array.isArray(o.tags) ? o.tags.slice() : [],
      };
    } catch (e) { return null; }
  }

  /** Builds a result with the fixed key order; missing blocks become null ([] for lists); the claims are always false. */
  function make(parts) {
    const p = isObj(parts) ? parts : {};
    const out = {};
    for (const k of KEYS) {
      if (k === 'format') out.format = FORMAT;
      else if (k === 'version') out.version = VERSION;
      else if (k === 'createdBy') out.createdBy = Object.assign({ workbench: WORKBENCH, tool: null }, isObj(p.createdBy) ? p.createdBy : {});
      else if (k === 'gtoClaim') out.gtoClaim = CLAIMS.gtoClaim;
      else if (k === 'accuracyVerified') out.accuracyVerified = CLAIMS.accuracyVerified;
      else if (k === 'actions' || k === 'betSizes' || k === 'errors') out[k] = Array.isArray(p[k]) ? p[k] : [];
      else out[k] = p[k] === undefined ? null : p[k];
    }
    if (!isObj(out.validation)) out.validation = { ok: false, problems: [{ code: 'not-validated', message: 'the result was not validated' }] };
    if (!isObj(out.coverage)) out.coverage = { status: statusOf(isObj(out.source) ? out.source.kind : 'none', false), quality: null, warnings: [] };
    for (const a of out.actions) if (isObj(a) && a.label === undefined) a.label = actionLabel(a);
    return out;
  }

  /** Version 2 (0.37.0 Milestone 6.5): the same rules as make() with the route / rootStreet / resultClass / linked blocks. */
  function makeV2(parts) {
    const p = isObj(parts) ? parts : {};
    const out = {};
    for (const k of KEYS_V2) {
      if (k === 'format') out.format = FORMAT;
      else if (k === 'version') out.version = VERSION_2;
      else if (k === 'createdBy') out.createdBy = Object.assign({ workbench: WORKBENCH_CURRENT, tool: null }, isObj(p.createdBy) ? p.createdBy : {});
      else if (k === 'gtoClaim') out.gtoClaim = CLAIMS.gtoClaim;
      else if (k === 'accuracyVerified') out.accuracyVerified = CLAIMS.accuracyVerified;
      else if (k === 'actions' || k === 'betSizes' || k === 'errors') out[k] = Array.isArray(p[k]) ? p[k] : [];
      else out[k] = p[k] === undefined ? null : p[k];
    }
    if (!isObj(out.validation)) out.validation = { ok: false, problems: [{ code: 'not-validated', message: 'the result was not validated' }] };
    if (!isObj(out.coverage)) out.coverage = { status: statusOf(isObj(out.source) ? out.source.kind : 'none', false), quality: null, warnings: [] };
    if (out.resultClass === null) out.resultClass = classOf(out);
    for (const a of out.actions) if (isObj(a) && a.label === undefined) a.label = actionLabel(a);
    return out;
  }
  /** The default result class of a v2 result from its source and status (a native calculation is a trained strategy: approximate). */
  function classOf(r) {
    const kind = isObj(r.source) ? r.source.kind : 'none', st = isObj(r.coverage) ? r.coverage.status : null;
    if (kind === 'native-calculation') return isAbstracted(r) ? ABSTRACTED : 'approximate';
    if (kind === 'precomputed-strategy') return 'precomputed';
    if (kind === 'approximation') return 'approximate';
    return st === 'insufficiently-trained' ? 'insufficiently-trained' : st === 'unsupported' ? 'unsupported' : 'error';
  }
  function validateV2(r, problems, bad) {
    if (!isObj(r.createdBy) || !WORKBENCHES_V2.includes(r.createdBy.workbench)) bad('created-by', 'createdBy.workbench must be one of ' + WORKBENCHES_V2.join(', '));
    for (const k of KEYS_V2) if (!(k in r)) bad('missing-block', k + ' is missing');
    if (r.route !== null && !ROUTES.includes(r.route)) bad('route', 'route ' + JSON.stringify(r.route));
    if (r.rootStreet !== null && !ROOT_STREETS.includes(r.rootStreet)) bad('root-street', 'rootStreet ' + JSON.stringify(r.rootStreet));
    if (r.route === 'preflop-mccfr' && r.rootStreet !== 'preflop') bad('root-street', 'the preflop route has the preflop root');
    if ((r.route === 'mw-mccfr-postflop' || r.route === 'hu-dcfr') && !(r.rootStreet === 'flop' || r.rootStreet === 'turn' || r.rootStreet === 'river')) bad('root-street', 'a postflop route has a flop, turn or river root');
    const kind = isObj(r.source) ? r.source.kind : undefined, st = isObj(r.coverage) ? r.coverage.status : undefined, rc = r.resultClass;
    if (!RESULT_CLASSES.includes(rc)) bad('result-class', 'resultClass ' + JSON.stringify(rc));
    else if (kind) {
      const ok = kind === 'native-calculation' ? (isAbstracted(r) ? rc === ABSTRACTED : rc === 'exact' || rc === 'approximate') : kind === 'precomputed-strategy' ? rc === 'precomputed' : kind === 'approximation' ? rc === 'approximate'
        : (st === 'unsupported' && rc === 'unsupported') || (st === 'error' && rc === 'error') || (st === 'insufficiently-trained' && rc === 'insufficiently-trained');
      if (!ok) bad('result-class', 'resultClass ' + rc + ' does not fit source ' + kind + ' / status ' + st);
    }
    if (st === 'insufficiently-trained' && kind !== 'none') bad('status-source', 'an insufficiently trained result has source none (no recommendation)');
    // package H: an abstracted tree is never silent - the class says so and linked.abstraction lists the stages and their mappings
    if (rc === ABSTRACTED && !isAbstracted(r)) bad('abstraction', 'resultClass approximate-abstracted needs linked.abstraction.applied true');
    if (isAbstracted(r)) {
      const A = r.linked.abstraction, stg = Array.isArray(r.linked.stages) ? r.linked.stages : [];
      if (!Array.isArray(A.stages) || !A.stages.length) bad('abstraction', 'linked.abstraction.stages must list the abstracted stages');
      else for (const a of A.stages) {
        const s = isObj(a) ? stg.find((x) => isObj(x) && x.index === a.index) : null, m = s && isObj(s.abstraction) ? s.abstraction.mappings : null;
        if (!m || !Array.isArray(m.sizeLists) || !m.sizeLists.length || !Array.isArray(m.recordedActions) || !isObj(m.maxBets)) bad('abstraction', 'abstracted stage ' + (isObj(a) ? a.index : '?') + ' must list every mapping (linked.stages[i].abstraction.mappings: sizeLists, maxBets, recordedActions)');
      }
    }
    const L = r.linked;
    if (L !== null) {
      if (!isObj(L) || !Array.isArray(L.stages)) bad('linked', 'linked must be null or {stages[]}');
      else L.stages.forEach((s, i) => {
        const tag = 'linked.stages[' + i + ']';
        if (!isObj(s)) { bad('linked', tag + ' is not an object'); return; }
        if (!ROOT_STREETS.includes(s.street)) bad('linked', tag + '.street ' + JSON.stringify(s.street));
        if (s.route !== undefined && s.route !== null && !ROUTES.includes(s.route)) bad('linked', tag + '.route ' + JSON.stringify(s.route));
        for (const k of ['specSha256', 'stateSha256', 'cfgSha256', 'solutionSha256']) if (s[k] !== undefined && s[k] !== null && !(typeof s[k] === 'string' && HEX64.test(s[k]))) bad('linked', tag + '.' + k + ' must be 64 hex digits');
        if (s.rangeFallbackShare !== undefined && s.rangeFallbackShare !== null) {
          if (!isObj(s.rangeFallbackShare) || Object.values(s.rangeFallbackShare).some((v) => !(fin(v) && v >= 0 && v <= 1 + 1e-9))) bad('linked', tag + '.rangeFallbackShare must map seats to shares 0..1');
        }
      });
    }
  }

  /** Structural and honesty checks of a result. Never throws. */
  function validate(result) {
    const problems = [], bad = (code, message) => problems.push({ code, message });
    const v2 = isObj(result) && result.version === VERSION_2;
    try {
      const r = result;
      if (!isObj(r)) { bad('invalid-result', 'not an object'); return { ok: false, problems }; }
      if (r.format !== FORMAT) bad('format', 'format ' + JSON.stringify(r.format));
      if (r.version !== VERSION && !v2) bad('version', 'version ' + JSON.stringify(r.version));
      if (v2) validateV2(r, problems, bad);
      else for (const k of KEYS) if (!(k in r)) bad('missing-block', k + ' is missing');
      if (r.gtoClaim !== false) bad('gto-claim', 'gtoClaim must be false');
      if (r.accuracyVerified !== false) bad('accuracy-claim', 'accuracyVerified must be false');
      if (!v2 && (!isObj(r.createdBy) || r.createdBy.workbench !== WORKBENCH)) bad('created-by', 'createdBy.workbench must be ' + WORKBENCH);
      const src = r.source, kind = isObj(src) ? src.kind : undefined;
      if (!isObj(src)) bad('source-missing', 'no source');
      else {
        if (!SOURCE_KINDS.includes(src.kind)) bad('source-kind', 'source.kind ' + JSON.stringify(src.kind));
        if (typeof src.label !== 'string' || !src.label.trim()) bad('source-label', 'source.label is empty');
      }
      const req = r.request;
      if (!isObj(req)) bad('request-missing', 'no request');
      else {
        if (!REQUEST_SOURCES.includes(req.source)) bad('request-source', 'request.source ' + JSON.stringify(req.source));
        if (typeof req.allowApproximation !== 'boolean') bad('request-approximation', 'request.allowApproximation must be a boolean');
        if (req.limits !== null && req.limits !== undefined) {
          if (!isObj(req.limits)) bad('request-limits', 'request.limits must be an object');
          else {
            for (const k of ['deals', 'threads', 'memMiB', 'timeoutMs', 'evSamples', 'evSeed', 'batchDeals']) if (req.limits[k] !== null && req.limits[k] !== undefined && !(isInt(req.limits[k]) && req.limits[k] >= 0)) bad('request-limits', 'request.limits.' + k + ' must be a whole number');
            // training streams (Milestone 6.4 review fix): shared (default) or deal with batchDeals 1..64
            const st = req.limits.streams, bd = req.limits.batchDeals;
            if (st !== undefined && st !== null && st !== 'shared' && st !== 'deal') bad('request-limits', 'request.limits.streams must be shared or deal');
            if (bd !== undefined && bd !== null && isInt(bd) && (bd < 1 || bd > 64 || (st !== 'deal' && bd !== 1))) bad('request-limits', 'request.limits.batchDeals must be 1..64, and 1 unless streams is deal');
          }
        }
      }
      const cov = r.coverage, status = isObj(cov) ? cov.status : undefined;
      if (!isObj(cov)) bad('coverage-missing', 'no coverage');
      else {
        if (!(v2 ? STATUS_2 : STATUS).includes(cov.status)) bad('status', 'coverage.status ' + JSON.stringify(cov.status));
        if (!Array.isArray(cov.warnings) || cov.warnings.some((w) => !isObj(w) || typeof w.code !== 'string' || typeof w.message !== 'string')) bad('coverage-warnings', 'coverage.warnings must be [{code, message}]');
        const q = cov.quality;
        if (q !== null && q !== undefined) {
          if (!isObj(q)) bad('coverage-quality', 'coverage.quality must be an object or null');
          else {
            if (q.influence !== null && q.influence !== undefined && !INFLUENCE.includes(q.influence)) bad('coverage-quality', 'quality.influence ' + JSON.stringify(q.influence));
            if (q.maxFallbackShare !== null && q.maxFallbackShare !== undefined && !(fin(q.maxFallbackShare) && q.maxFallbackShare >= 0 && q.maxFallbackShare <= 1)) bad('coverage-quality', 'quality.maxFallbackShare ' + q.maxFallbackShare);
          }
        }
      }
      // source <-> status
      if (kind && status) {
        if ((kind === 'native-calculation' || kind === 'precomputed-strategy') && status !== 'exact') bad('status-source', kind + ' must be status exact (quality problems are warnings), not ' + status);
        if (kind === 'approximation' && status !== 'approximate') bad('status-source', 'an approximation must be status approximate');
        if (kind === 'none' && status !== 'unsupported' && status !== 'error' && !(v2 && status === 'insufficiently-trained')) bad('status-source', 'source none must be status unsupported or error' + (v2 ? ' or insufficiently-trained' : ''));
      }
      if (kind === 'approximation' && !(isObj(req) && req.allowApproximation === true)) bad('approximation-not-allowed', 'an approximation without request.allowApproximation');
      if (kind === 'approximation' && !(isObj(src.detail) && Array.isArray(src.detail.mapping))) bad('approximation-mapping', 'an approximation must name its mapping (source.detail.mapping)');
      // actions
      const acts = Array.isArray(r.actions) ? r.actions : null;
      if (!acts) bad('actions-invalid', 'actions must be a list');
      else if (kind === 'none') { if (acts.length) bad('actions-on-refusal', 'a result with source none lists no actions (no recommendation)'); }
      else if (kind) {
        if (!acts.length) bad('no-actions', 'an exact or approximate result lists its actions');
        const ids = new Set(); let sum = 0, freqOk = true;
        acts.forEach((a, i) => {
          const tag = 'actions[' + i + ']';
          if (!isObj(a)) { bad('action-invalid', tag + ' is not an object'); freqOk = false; return; }
          if (!KINDS.includes(a.kind)) bad('action-kind', tag + ' kind ' + JSON.stringify(a.kind));
          if (typeof a.id !== 'string' || !a.id) bad('action-id', tag + ' has no id');
          else if (ids.has(a.id)) bad('duplicate-id', tag + ' repeats ' + a.id); else ids.add(a.id);
          if (!(fin(a.frequency) && a.frequency >= 0 && a.frequency <= 1)) { bad('frequency', tag + ' frequency ' + a.frequency); freqOk = false; } else sum += a.frequency;
          if (a.evBB !== null && a.evBB !== undefined && !fin(a.evBB)) bad('ev', tag + ' evBB ' + a.evBB);
          if (a.evStdErr !== null && a.evStdErr !== undefined && !(fin(a.evStdErr) && a.evStdErr >= 0)) bad('ev', tag + ' evStdErr ' + a.evStdErr);
          if (a.toChips !== null && a.toChips !== undefined && !isInt(a.toChips)) bad('action-amount', tag + ' toChips ' + a.toChips + ' is not whole chips');
          if (a.toBB !== null && a.toBB !== undefined && !fin(a.toBB)) bad('action-amount', tag + ' toBB ' + a.toBB);
          if (typeof a.legal !== 'boolean') bad('action-legal', tag + ' legal must be a boolean');
          else if (a.legal !== true) bad('action-illegal', tag + ' (' + a.id + ') is not a legal Workbench action');
        });
        if (freqOk && acts.length && Math.abs(sum - 1) > FREQ_TOL) bad('frequency-sum', 'the frequencies sum to ' + sum);
        if (!(isObj(r.validation) && r.validation.ok === true)) bad('validation-failed', 'an exact or approximate result must have passed the decision validation');
      }
      if (!Array.isArray(r.betSizes) || r.betSizes.some((x) => !fin(x))) bad('bet-sizes', 'betSizes must be a list of numbers');
      // validation and errors
      if (!isObj(r.validation) || typeof r.validation.ok !== 'boolean' || !Array.isArray(r.validation.problems)) bad('validation-shape', 'validation must be {ok, problems[]}');
      else if (r.validation.ok !== (r.validation.problems.length === 0)) bad('validation-shape', 'validation.ok disagrees with its problems');
      if (!Array.isArray(r.errors) || r.errors.some((e) => !isObj(e) || typeof e.code !== 'string' || typeof e.message !== 'string')) bad('errors-shape', 'errors must be [{code, message}]');
      else if (kind === 'none' && !r.errors.length) bad('errors-shape', 'a result with source none names its reason in errors');
      // reproducibility
      const rp = r.reproducibility;
      if (kind === 'native-calculation') {
        if (!isObj(rp)) bad('reproducibility', 'a native calculation records its hashes');
        else {
          for (const k of ['specSha256', 'stateSha256', 'nodeOutputSha256']) if (typeof rp[k] !== 'string' || !HEX64.test(rp[k])) bad('reproducibility', k + ' must be 64 hex digits');
          if (!Array.isArray(rp.evBits) || rp.evBits.some((b) => b !== null && !(typeof b === 'string' && HEX16.test(b)))) bad('ev-bits', 'evBits must be a list of 16-hex-digit strings or null');
          if (!isObj(rp.seeds)) bad('reproducibility', 'seeds must be recorded');
        }
        if (!(isObj(r.solver) && typeof r.solver.build === 'string' && HEX16.test(r.solver.build))) bad('solver-build', 'a native calculation names the solver build');
        if (status === 'exact' && !(isObj(r.solver) && r.solver.identityVerified === true)) bad('identity-not-verified', 'a native calculation needs a verified solver identity');
      }
      if (kind === 'precomputed-strategy' || kind === 'approximation') {
        if (!(isObj(src.detail) && typeof src.detail.sha256 === 'string' && HEX64.test(src.detail.sha256))) bad('chart-file', 'a chart result names the chart file SHA-256 (source.detail.sha256)');
      }
      // timing / resources
      if (isObj(r.timing)) for (const [k, v] of Object.entries(r.timing)) if (v !== null && !(fin(v) && v >= 0)) bad('timing', 'timing.' + k + ' ' + v);
      if (r.timing !== null && !isObj(r.timing)) bad('timing', 'timing must be an object or null');
      if (r.resources !== null && !isObj(r.resources)) bad('resources', 'resources must be an object or null');
      // input
      if (!isObj(r.input)) bad('input-missing', 'no input');
      else {
        if (r.input.recordSha256 !== null && r.input.recordSha256 !== undefined && !(typeof r.input.recordSha256 === 'string' && HEX64.test(r.input.recordSha256))) bad('input', 'input.recordSha256 must be 64 hex digits');
        if (r.input.actionIndex !== null && !(isInt(r.input.actionIndex) && r.input.actionIndex >= 0)) bad('input', 'input.actionIndex must be a whole number');
      }
    } catch (e) { bad('invalid-result', 'validation error: ' + (e && e.message ? e.message : String(e))); }
    return { ok: problems.length === 0, problems };
  }

  const VOLATILE = Object.freeze(['timing', 'resources']);
  // 0.37.0 Milestone 6.6 (package Q): the measured times of the EV runs (and what is derived from them: the time cap, the effective budget,
  // the predictions, the cap) and the EV output hashes (each output holds its own run times) are measurements, not part of a stable result
  const VOLATILE_66 = Object.freeze(['coverage.quality.evRuns.wallMs', 'coverage.quality.evRuns.workMs', 'coverage.quality.evRuns.outputSha256', 'reproducibility.evRuns.outputSha256',
    'coverage.quality.evTwoStage.timeCapSamples', 'coverage.quality.evTwoStage.timeBudgetEffectiveMs', 'coverage.quality.evTwoStage.predictedPerSampleMs',
    'coverage.quality.evTwoStage.predictedOverheadMs', 'coverage.quality.evTwoStage.predictedSecondMs', 'coverage.quality.evTwoStage.cap', 'coverage.quality.checks.detail.twoStage.cap']);
  /** Sorted-key JSON text. opts.stable: without timing, resources and machine-dependent fields (program path and hash, cache hits). */
  function canonical(result, opts) {
    const stable = !!(opts && opts.stable);
    const walk = (v, keyPath) => {
      if (Array.isArray(v)) return v.map((x) => walk(x, keyPath));
      if (!isObj(v)) return v;
      const o = {};
      for (const k of Object.keys(v).sort()) {
        const p = keyPath ? keyPath + '.' + k : k;
        if (stable && (VOLATILE.includes(p) || p === 'solver.program' || p === 'solver.programSha256' || p === 'solver.kind' || p === 'solver.identityMs' || p === 'source.detail.cacheHit' || p === 'source.detail.train'
          || p === 'reproducibility.evOutputSha256' || p === 'linked.stages.measurements' || VOLATILE_66.includes(p))) continue;   // 6.5: per-stage run times and memory   // the EV output holds its own run times
        o[k] = walk(v[k], p);
      }
      return o;
    };
    try {
      let r = result;
      if (stable && isObj(r) && isObj(r.coverage) && Array.isArray(r.coverage.warnings)) {
        r = Object.assign({}, r, { coverage: Object.assign({}, r.coverage, { warnings: r.coverage.warnings.filter((w) => !(isObj(w) && w.code === 'cache-hit')) }) });
      }
      return JSON.stringify(walk(r, ''));
    } catch (e) { return ''; }
  }

  /** A short view for lists, the command line and the UI. */
  function summary(result) {
    try {
      const r = result || {}, cov = r.coverage || {}, src = r.source || {}, dp = (r.input || {}).decisionPoint || null;
      const acts = Array.isArray(r.actions) ? r.actions : [];
      let top = null; for (const a of acts) if (fin(a.frequency) && (!top || a.frequency > top.frequency)) top = a;
      const hero = dp && dp.ok ? dp.hero.position + ' ' + dp.hero.cards.join('') : null;
      const node = dp && dp.ok ? dp.street + ', pot ' + dp.potBB + ' bb, to call ' + dp.legal.toCallBB + ' bb' : null;
      const warnings = Array.isArray(cov.warnings) ? cov.warnings : [];
      const errors = Array.isArray(r.errors) ? r.errors : [];
      const text = [
        'Status: ' + cov.status + ' - ' + (src.label || src.kind || ''),
        ...(r.version === VERSION_2 ? ['Result class: ' + r.resultClass + (r.route ? ' (route ' + r.route + ', root ' + r.rootStreet + ')' : '')] : []),
        ...(hero ? ['Hero: ' + hero + ' (' + node + ')'] : []),
        ...acts.map((a) => '  ' + (a.label || actionLabel(a)).padEnd(16) + ' ' + (fin(a.frequency) ? (a.frequency * 100).toFixed(1) + ' %' : '-').padStart(8)
          + (fin(a.evBB) ? '  EV ' + a.evBB.toFixed(3) + ' bb' + (fin(a.evStdErr) ? ' +/- ' + a.evStdErr.toFixed(3) : '') : '')),
        ...warnings.map((w) => 'WARNING ' + w.code + ': ' + w.message),
        ...errors.map((e) => 'ERROR ' + e.code + ': ' + e.message),
        'No GTO claim; accuracy not verified.',
      ];
      return { status: cov.status || null, sourceKind: src.kind || null, label: src.label || null, hero, node,
        resultClass: r.version === VERSION_2 ? r.resultClass : undefined,
        actions: acts.map((a) => ({ id: a.id, label: a.label || actionLabel(a), frequency: fin(a.frequency) ? a.frequency : null, evBB: fin(a.evBB) ? a.evBB : null })),
        mostFrequent: top ? { id: top.id, label: top.label || actionLabel(top), frequency: top.frequency } : null,
        warnings: warnings.map((w) => w.code), errors: errors.map((e) => e.code), text };
    } catch (e) { return { status: null, sourceKind: null, label: null, hero: null, node: null, actions: [], mostFrequent: null, warnings: [], errors: ['summary-failed'], text: [] }; }
  }

  return Object.freeze({ FORMAT, VERSION, WORKBENCH, CLAIMS, SOURCE_KINDS, STATUS, REQUEST_SOURCES, KINDS, INFLUENCE, WARNING_CODES, KEYS, FREQ_TOL,
    make, validate, canonical, summary, decisionPointSummary, actionLabel, heroClassName, statusOf,
    // 0.37.0 Milestone 6.5 (package T)
    VERSION_2, WORKBENCH_65, STATUS_2, RESULT_CLASSES, ROUTES, ROOT_STREETS, KEYS_V2, makeV2, classOf, ABSTRACTED, isAbstracted,
    // 0.37.0 Milestone 6.6 (package W1)
    WORKBENCH_66, WORKBENCH_CURRENT, WORKBENCHES_V2 });
});
