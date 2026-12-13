/* EightMax Test Workbench 0.37.0 Milestone 6.4: DECISION VALIDATOR - an analysis result checked against the Workbench rules of the decision
 * point (hand-replay.js, the HandLedger legality). Independent of the solver translation: it reads only the decision point and the result.
 *
 *   validate(dp, result) -> { ok, problems: [{code, message}] }               (never throws; ok = no problem)
 *   legalActionsFromDecisionPoint(dp) -> [{id, kind, toChips, toBB, ...}]     the Workbench's legal actions (fold / check / call / raise range /
 *                                                                             all-in), [] for a missing or failed decision point
 *   actionId(kind, toChips) -> 'fold' | 'check' | 'call' | 'raise:<toChips>' | 'all-in'
 *
 * result (the parts read; the analysis result of src/solver-analysis-result.js):
 *   { source: {kind: 'native-calculation'|'precomputed-strategy'|'approximation'|'none', label, detail},
 *     actions: [{id, kind: 'fold'|'check'|'call'|'raise'|'all-in', toChips, toBB, frequency, evBB, evStdErr, evStatus, legal}],
 *     betSizes: [toBB, ...] (optional), node: {street?, board?, pot, price, heroStack?, history?: [...], matchesRecordedLine?}, gtoClaim? }
 *   Amounts: toChips = the hero's street wager AFTER the action (whole chips; fold / check: null or the current street wager),
 *   toBB = toChips / bb; node.pot / node.price / node.heroStack in big blinds (price = the street's highest wager, as the engine reports it).
 *
 * Checks (problem codes):
 *   decision point / result shape: invalid-decision-point, invalid-result, actions-missing, action-malformed, unknown-kind, id-mismatch,
 *     duplicate-action
 *   legality (dp.legal): illegal-fold, fold-when-check-free (a fold when checking is free is always a problem), illegal-check (facing a
 *     bet), illegal-call, call-amount (the call must reach streetBet + callAmount), raise-not-allowed (!canRaise), raise-below-min
 *     (below minRaiseTo and not all-in), raise-above-max, all-in-amount (all-in is exactly maxRaiseTo), non-integer-chips, bb-mismatch
 *     (toBB != toChips / bb), amount-mismatch (fold / check with a wager change), legal-flag-mismatch (action.legal disagrees)
 *   numbers: frequency-missing, frequency-not-finite, frequency-out-of-range ([0, 1]), frequency-sum (1 within 1e-6), ev-not-finite
 *     (evBB finite or null), stderr-invalid (evStdErr finite >= 0 or null)
 *   bet sizes: bet-sizes-invalid, bet-size-illegal, bet-sizes-mismatch (betSizes = the raise / all-in sizes of actions)
 *   identity: node-missing, node-street, node-pot, node-price, node-hero-stack, node-board, node-history-length (decisions on the solved
 *     line: every recorded action except preflop folds before the first voluntary action, which a study may leave out), node-history-index,
 *     node-line-mismatch (matchesRecordedLine false)
 *   source: source-missing, source-kind-unknown, source-label-missing; claims: gto-claim (gtoClaim must not be true)
 * A result with source.kind 'none' may have no actions and no node; any action it lists is still checked for legality.
 * Pure: no I/O. Node and the browser (global WorkbenchDecisionValidator).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WorkbenchDecisionValidator = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const VERSION = 1;
  const KINDS = Object.freeze(['fold', 'check', 'call', 'raise', 'all-in']);
  const SOURCE_KINDS = Object.freeze(['native-calculation', 'precomputed-strategy', 'approximation', 'none']);
  const FREQ_TOL = 1e-6;     // frequencies sum to 1 within this
  const BB_TOL = 1e-6;       // big-blind amounts (node pot, price, stack, toBB) within this
  const STREETS = Object.freeze(['preflop', 'flop', 'turn', 'river']);
  const STREET_OF_BOARD = Object.freeze({ 0: 'preflop', 3: 'flop', 4: 'turn', 5: 'river' });
  const CODES = Object.freeze({
    'invalid-decision-point': 'The decision point is missing, failed or malformed',
    'invalid-result': 'The result is not an object',
    'actions-missing': 'The result lists no actions',
    'action-malformed': 'An action is not an object with an id and a kind',
    'unknown-kind': 'An action kind is not fold, check, call, raise or all-in',
    'id-mismatch': 'An action id does not match its kind and amount',
    'duplicate-action': 'Two actions are the same Workbench action',
    'illegal-fold': 'A fold the decision point does not offer',
    'fold-when-check-free': 'A fold although checking is free',
    'illegal-check': 'A check facing a bet',
    'illegal-call': 'A call with nothing to call',
    'call-amount': 'The call does not put in the call amount',
    'raise-not-allowed': 'A raise although raising is not open (not reopened, no chips, nobody to respond)',
    'raise-below-min': 'A raise below the minimum that is not all-in',
    'raise-above-max': 'A raise above the hero\'s stack',
    'all-in-amount': 'The all-in is not exactly maxRaiseTo',
    'non-integer-chips': 'An amount is not whole chips',
    'bb-mismatch': 'toBB is not toChips / bb',
    'amount-mismatch': 'A fold or check changes the wager',
    'legal-flag-mismatch': 'The action\'s legal flag disagrees with the rules',
    'frequency-missing': 'A frequency is missing',
    'frequency-not-finite': 'A frequency is NaN or infinite',
    'frequency-out-of-range': 'A frequency is outside [0, 1]',
    'frequency-sum': 'The frequencies do not sum to 1',
    'ev-not-finite': 'An EV is not a finite number or null',
    'stderr-invalid': 'An EV standard error is not a finite number >= 0 or null',
    'bet-sizes-invalid': 'betSizes is not a list of numbers',
    'bet-size-illegal': 'A bet size is not a legal raise',
    'bet-sizes-mismatch': 'betSizes are not the raise sizes of the actions',
    'node-missing': 'The result has no node',
    'node-street': 'The node is on another street',
    'node-pot': 'The node pot differs from the decision point',
    'node-price': 'The node price differs from the decision point',
    'node-hero-stack': 'The node hero stack differs from the decision point',
    'node-board': 'The node board differs from the decision point',
    'node-history-length': 'The node history does not have the recorded line\'s length',
    'node-history-index': 'The node history names recorded actions out of order or outside the line',
    'node-line-mismatch': 'The node does not match the recorded line',
    'source-missing': 'The result has no source',
    'source-kind-unknown': 'The source kind is unknown',
    'source-label-missing': 'The source has no label',
    'gto-claim': 'The result claims to be GTO',
  });

  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const fin = (v) => typeof v === 'number' && Number.isFinite(v);
  const isInt = (v) => Number.isSafeInteger(v);
  const RANKS = '23456789TJQKA', SUITS = 'cdhs';
  const cardIndex = (c) => {
    if (isInt(c)) return c >= 0 && c < 52 ? c : -1;
    if (typeof c !== 'string' || c.length !== 2) return -1;
    const r = RANKS.indexOf(c[0]), s = SUITS.indexOf(c[1]); return r < 0 || s < 0 ? -1 : r * 4 + s;
  };

  function actionId(kind, toChips) {
    if (kind === 'raise') return 'raise:' + toChips;
    return KINDS.includes(kind) ? kind : null;
  }

  /** The decision point fields this module needs; returns a reason or ''. */
  function dpProblem(dp) {
    if (!isObj(dp)) return 'no decision point';
    if (dp.ok !== true) return 'the decision point failed';
    if (!isObj(dp.format) || !isInt(dp.format.bb) || dp.format.bb <= 0) return 'format.bb missing';
    const L = dp.legal;
    if (!isObj(L)) return 'legal missing';
    for (const k of ['toCall', 'callAmount', 'minRaiseTo', 'maxRaiseTo']) if (!isInt(L[k]) || L[k] < 0) return 'legal.' + k + ' must be whole chips';
    for (const k of ['canCheck', 'canFold', 'canCall', 'canRaise']) if (typeof L[k] !== 'boolean') return 'legal.' + k + ' must be a boolean';
    if (!isObj(dp.hero) || !isInt(dp.hero.streetBet) || !isInt(dp.hero.stack)) return 'hero.streetBet / hero.stack missing';
    if (!STREETS.includes(dp.street) || !isInt(dp.pot) || !isInt(dp.currentBet)) return 'street / pot / currentBet missing';
    if (!Array.isArray(dp.history) || !Array.isArray(dp.board)) return 'history / board missing';
    return '';
  }

  /** The Workbench's legal actions at the decision point (the UI's action list). */
  function legalActionsFromDecisionPoint(dp) {
    try {
      if (dpProblem(dp)) return [];
      const L = dp.legal, bb = dp.format.bb, bet = dp.hero.streetBet, out = [];
      if (L.canFold) out.push({ id: 'fold', kind: 'fold', toChips: bet, toBB: bet / bb });
      if (L.canCheck) out.push({ id: 'check', kind: 'check', toChips: bet, toBB: bet / bb });
      if (L.canCall) out.push({ id: 'call', kind: 'call', toChips: bet + L.callAmount, toBB: (bet + L.callAmount) / bb, amountChips: L.callAmount, allIn: L.callAmount === dp.hero.stack });
      if (L.canRaise) {
        if (L.minRaiseTo < L.maxRaiseTo) out.push({ id: 'raise', kind: 'raise', minToChips: L.minRaiseTo, maxToChips: L.maxRaiseTo - 1, minBB: L.minRaiseTo / bb, maxBB: (L.maxRaiseTo - 1) / bb,
          idPattern: 'raise:<toChips>', note: 'raise to any whole chip amount from minToChips to maxToChips; maxRaiseTo itself is all-in' });
        out.push({ id: 'all-in', kind: 'all-in', toChips: L.maxRaiseTo, toBB: L.maxRaiseTo / bb });
      }
      return out;
    } catch (e) { return []; }
  }

  /** Is this action legal at dp? -> {legal, code, message} (code '' when legal). */
  function legality(dp, a) {
    const L = dp.legal, bet = dp.hero.streetBet, kind = a.kind, to = a.toChips;
    const no = (code, message) => ({ legal: false, code, message });
    if (kind === 'fold') {
      if (!L.canFold) return L.canCheck ? no('fold-when-check-free', 'fold although checking is free (nothing to call)') : no('illegal-fold', 'folding is not offered');
      if (to !== null && to !== undefined && to !== bet) return no('amount-mismatch', 'a fold to ' + to + ' chips (the street wager is ' + bet + ')');
      return { legal: true, code: '' };
    }
    if (kind === 'check') {
      if (!L.canCheck) return no('illegal-check', 'check facing a bet of ' + L.toCall + ' chips to call');
      if (to !== null && to !== undefined && to !== bet) return no('amount-mismatch', 'a check to ' + to + ' chips (the street wager is ' + bet + ')');
      return { legal: true, code: '' };
    }
    if (kind === 'call') {
      if (!L.canCall) return no('illegal-call', 'nothing to call');
      if (to !== bet + L.callAmount) return no('call-amount', 'call to ' + to + ' chips; the call puts in ' + L.callAmount + ' to ' + (bet + L.callAmount));
      return { legal: true, code: '' };
    }
    if (kind === 'raise' || kind === 'all-in') {
      if (!L.canRaise) return no('raise-not-allowed', 'raising is not open');
      if (kind === 'all-in') return to === L.maxRaiseTo ? { legal: true, code: '' } : no('all-in-amount', 'all-in to ' + to + ' chips; all-in is ' + L.maxRaiseTo);
      if (to > L.maxRaiseTo) return no('raise-above-max', 'raise to ' + to + ' above the maximum ' + L.maxRaiseTo);
      if (to < L.minRaiseTo && to !== L.maxRaiseTo) return no('raise-below-min', 'raise to ' + to + ' below the minimum ' + L.minRaiseTo + ' (not all-in)');
      return { legal: true, code: '' };
    }
    return no('unknown-kind', 'kind ' + kind);
  }

  /** opts (0.37.0 Milestone 6.5, optional): {rootStreet: 'flop'|'turn'|'river'} for a study rooted after the preflop: node.history then
   *  covers exactly the recorded actions from the root street on (each with its historyIndex); earlier streets are in the root ranges. */
  function validate(dp, result, opts) {
    const problems = [], bad = (code, message) => problems.push({ code, message });
    const rootIdx = isObj(opts) && typeof opts.rootStreet === 'string' && opts.rootStreet !== 'preflop' ? STREETS.indexOf(opts.rootStreet) : -1;
    try {
      const why = dpProblem(dp);
      if (why) { bad('invalid-decision-point', why); return { ok: false, problems }; }
      if (!isObj(result)) { bad('invalid-result', 'the result is not an object'); return { ok: false, problems }; }
      const L = dp.legal, bb = dp.format.bb;
      // source
      const src = result.source, kindNone = isObj(src) && src.kind === 'none';
      if (!isObj(src)) bad('source-missing', 'the result has no source');
      else {
        if (!SOURCE_KINDS.includes(src.kind)) bad('source-kind-unknown', 'source.kind ' + JSON.stringify(src.kind));
        if (typeof src.label !== 'string' || !src.label.trim()) bad('source-label-missing', 'source.label is empty');
      }
      if (result.gtoClaim === true) bad('gto-claim', 'gtoClaim is true');
      // actions
      const acts = result.actions;
      if (!Array.isArray(acts) || (!acts.length && !kindNone)) { bad('actions-missing', 'no actions'); }
      const list = Array.isArray(acts) ? acts : [];
      const seen = new Map();
      let freqNumbers = 0, freqNull = 0, sum = 0, freqBroken = false;
      list.forEach((a, i) => {
        const tag = 'action ' + i + (isObj(a) && typeof a.id === 'string' ? ' (' + a.id + ')' : '');
        if (!isObj(a) || typeof a.id !== 'string' || typeof a.kind !== 'string') { bad('action-malformed', tag + ' is not {id, kind, ...}'); return; }
        // frequency
        if (a.frequency === null || a.frequency === undefined) freqNull++;
        else if (typeof a.frequency !== 'number' || !Number.isFinite(a.frequency)) { bad('frequency-not-finite', tag + ': frequency ' + a.frequency); freqBroken = true; }
        else if (a.frequency < 0 || a.frequency > 1) { bad('frequency-out-of-range', tag + ': frequency ' + a.frequency); freqBroken = true; }
        else { freqNumbers++; sum += a.frequency; }
        // EV
        if (a.evBB !== undefined && a.evBB !== null && !fin(a.evBB)) bad('ev-not-finite', tag + ': evBB ' + a.evBB);
        if (a.evStdErr !== undefined && a.evStdErr !== null && !(fin(a.evStdErr) && a.evStdErr >= 0)) bad('stderr-invalid', tag + ': evStdErr ' + a.evStdErr);
        if (!KINDS.includes(a.kind)) { bad('unknown-kind', tag + ': kind ' + a.kind); return; }
        // amounts
        let chipsOk = true;
        if (a.kind === 'fold' || a.kind === 'check') {
          if (a.toChips !== null && a.toChips !== undefined && !isInt(a.toChips)) { bad('non-integer-chips', tag + ': toChips ' + a.toChips); chipsOk = false; }
        } else if (!isInt(a.toChips)) { bad('non-integer-chips', tag + ': toChips ' + a.toChips + ' is not whole chips'); chipsOk = false; }
        if (chipsOk && isInt(a.toChips) && a.toBB !== undefined && a.toBB !== null && !(fin(a.toBB) && Math.abs(a.toBB - a.toChips / bb) <= 1e-9)) bad('bb-mismatch', tag + ': toBB ' + a.toBB + ' is not ' + a.toChips + ' / ' + bb);
        // id
        const want = chipsOk ? actionId(a.kind, a.toChips) : null;
        if (chipsOk && a.id !== want) bad('id-mismatch', tag + ': the id of ' + a.kind + (a.kind === 'raise' ? ' to ' + a.toChips : '') + ' is ' + want);
        // duplicates: one Workbench action twice (also a raise to maxRaiseTo next to all-in)
        const key = a.kind === 'raise' && a.toChips === L.maxRaiseTo ? 'all-in' : a.kind === 'raise' ? 'raise:' + a.toChips : a.kind;
        if (seen.has(key) || seen.has('id:' + a.id)) bad('duplicate-action', tag + ' repeats action ' + (seen.get(key) !== undefined ? seen.get(key) : seen.get('id:' + a.id)));
        seen.set(key, i); seen.set('id:' + a.id, i);
        // legality
        if (chipsOk) {
          const g = legality(dp, a);
          if (!g.legal) bad(g.code, tag + ': ' + g.message);
          if (typeof a.legal === 'boolean' && a.legal !== g.legal) bad('legal-flag-mismatch', tag + ': legal ' + a.legal + ', the rules say ' + g.legal);
        }
      });
      if (list.length) {
        if (freqNull && (freqNumbers || !kindNone)) bad('frequency-missing', freqNull + ' action(s) without a frequency');
        else if (freqNumbers && !freqBroken && Math.abs(sum - 1) > FREQ_TOL) bad('frequency-sum', 'the frequencies sum to ' + sum);
      }
      // bet sizes
      if (result.betSizes !== undefined && result.betSizes !== null) {
        const bs = result.betSizes;
        if (!Array.isArray(bs) || bs.some((x) => !fin(x))) bad('bet-sizes-invalid', 'betSizes ' + JSON.stringify(bs));
        else {
          bs.forEach((x, i) => {
            const chips = Math.round(x * bb);
            if (Math.abs(x * bb - chips) > 1e-6) bad('bet-size-illegal', 'betSizes[' + i + '] ' + x + ' bb is not whole chips');
            else if (!L.canRaise) bad('bet-size-illegal', 'betSizes[' + i + '] ' + x + ' bb: raising is not open');
            else if (chips > L.maxRaiseTo || (chips < L.minRaiseTo && chips !== L.maxRaiseTo)) bad('bet-size-illegal', 'betSizes[' + i + '] to ' + chips + ' chips outside ' + L.minRaiseTo + '..' + L.maxRaiseTo);
          });
          if (new Set(bs.map((x) => Math.round(x * bb))).size !== bs.length) bad('bet-sizes-invalid', 'betSizes repeats a size');
          const raises = list.filter((a) => isObj(a) && (a.kind === 'raise' || a.kind === 'all-in') && isInt(a.toChips)).map((a) => a.toChips).sort((p, q) => p - q);
          const sizes = bs.map((x) => Math.round(x * bb)).sort((p, q) => p - q);
          if (JSON.stringify(raises) !== JSON.stringify(sizes)) bad('bet-sizes-mismatch', 'betSizes ' + JSON.stringify(sizes) + ' chips, raise actions ' + JSON.stringify(raises));
        }
      }
      // node identity
      const n = result.node;
      if (!isObj(n)) { if (!kindNone) bad('node-missing', 'the result has no node'); }
      else {
        const board = Array.isArray(n.board) ? n.board : null;
        const street = typeof n.street === 'string' ? n.street : board && STREET_OF_BOARD[board.length] !== undefined ? STREET_OF_BOARD[board.length] : null;
        if (street !== dp.street) bad('node-street', 'node street ' + street + ', decision point ' + dp.street);
        if (board) {
          const a = board.map(cardIndex), b = dp.board.map(cardIndex);
          const norm = (x) => x.length >= 3 ? x.slice(0, 3).sort((p, q) => p - q).concat(x.slice(3)) : x.slice();
          if (a.some((c) => c < 0) || JSON.stringify(norm(a)) !== JSON.stringify(norm(b))) bad('node-board', 'node board ' + JSON.stringify(board) + ', decision point ' + JSON.stringify(dp.board));
        }
        if (!(fin(n.pot) && Math.abs(n.pot - dp.pot / bb) <= BB_TOL)) bad('node-pot', 'node pot ' + n.pot + ' bb, decision point ' + dp.pot / bb + ' bb');
        if (!(fin(n.price) && Math.abs(n.price - dp.currentBet / bb) <= BB_TOL)) bad('node-price', 'node price ' + n.price + ' bb, decision point ' + dp.currentBet / bb + ' bb (the street\'s highest wager)');
        if (n.heroStack !== undefined && !(fin(n.heroStack) && Math.abs(n.heroStack - dp.hero.stack / bb) <= BB_TOL)) bad('node-hero-stack', 'node hero stack ' + n.heroStack + ' bb, decision point ' + dp.hero.stack / bb + ' bb');
        if (n.matchesRecordedLine === false) bad('node-line-mismatch', 'matchesRecordedLine is false');
        if (n.history !== undefined) {
          if (!Array.isArray(n.history)) bad('node-history-length', 'node history is not a list');
          else {
            const dec = n.history.filter((h) => !(isObj(h) && h.chance === true));
            if (isObj(opts) && opts.rootStreet !== undefined && opts.rootStreet !== 'preflop' && rootIdx < 1) bad('node-history-length', 'unknown root street ' + JSON.stringify(opts.rootStreet));
            else if (rootIdx > 0) {
              // a postflop-rooted study: exactly the recorded actions from the root street on, in order, with their indices
              const first = dp.history.findIndex((h) => STREETS.indexOf(h.street) >= rootIdx), from = first < 0 ? dp.history.length : first;
              const want = []; for (let j = from; j < dp.history.length; j++) want.push(j);
              if (dec.length !== want.length) bad('node-history-length', 'node history has ' + dec.length + ' decisions; the recorded line from the ' + opts.rootStreet + ' root has ' + want.length);
              else if (!dec.every((h, j) => isObj(h) && h.historyIndex === want[j])) bad('node-history-index', 'node history indices ' + JSON.stringify(dec.map((h) => isObj(h) ? h.historyIndex : null)) + ' are not the recorded line from the ' + opts.rootStreet + ' root ' + JSON.stringify(want));
            }
            const firstVoluntary = dp.history.findIndex((h) => h.street === 'preflop' && h.type !== 'fold');
            const skippable = firstVoluntary < 0 ? dp.history.length : firstVoluntary;   // preflop folds before the first voluntary action
            const lo = dp.history.length - skippable, hi = dp.history.length;
            if (rootIdx > 0) { /* checked above */ }
            else if (dec.length < lo || dec.length > hi) bad('node-history-length', 'node history has ' + dec.length + ' decisions; the recorded line has ' + hi + (lo < hi ? ' (' + lo + ' without the folds before the first voluntary action)' : ''));
            else if (dec.every((h) => isObj(h) && h.historyIndex !== undefined)) {
              const idx = dec.map((h) => h.historyIndex);
              const okIdx = idx.every((x, j) => isInt(x) && x >= 0 && x < hi && (j === 0 || x > idx[j - 1]));
              const missing = []; for (let j = 0; j < hi; j++) if (!idx.includes(j)) missing.push(j);
              if (!okIdx || missing.some((j) => j >= skippable)) bad('node-history-index', 'node history indices ' + JSON.stringify(idx) + ' do not cover the recorded line after the root');
            } else if (dec.length !== hi && dec.length !== lo && dec.length !== lo + 1) {
              // without indices: a study keeps every recorded action (straddle), none of the early folds, or one of them (blind vs blind)
              bad('node-history-length', 'node history has ' + dec.length + ' decisions; expected ' + lo + ', ' + (lo + 1) + ' or ' + hi);
            }
          }
        }
      }
    } catch (e) { bad('invalid-result', 'validation error: ' + (e && e.message ? e.message : String(e))); }
    return { ok: problems.length === 0, problems };
  }

  return Object.freeze({ VERSION, KINDS, SOURCE_KINDS, CODES, FREQ_TOL, BB_TOL, actionId, legalActionsFromDecisionPoint, validate });
});
