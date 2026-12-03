/* EightMax Test Workbench 0.37.0 Milestone 1: the unified, versioned game-state model.
 *
 * One representation for every registered game format (game-format.js): six-max and eight-max, tournament and cash game. It describes a
 * table at one moment of one hand and depends on NO solver engine version (engine adapters translate to and from it; engine-adapter.js).
 *
 *   { schema: 'eightmax-game-state', schemaVersion: 1, formatId, classification, tableId, handId, revision,
 *     maxSeats, dealerSeat, sbSeat, bbSeat, blinds: {small, big}, ante: {type, amount},
 *     seats: [{ seatId, status, stack, streetBet, contribution, position }],   // one entry per seat of the table (empty seats included)
 *     startingStacks: [...],            // every seat's chips before antes and blinds of this hand (chip accounting)
 *     street: 'preflop' | 'flop' | 'turn' | 'river', phase: 'betting' | 'awaiting-board' | 'showdown' | 'complete',
 *     board: [card 0..51],              // the card numbering of engine.js / hand-ledger.js
 *     pot, currentActor (seat or null), toCall, minRaiseTo, legalActions: ['fold' | 'check' | 'call' | 'raise'],
 *     handComplete, settledStacks (only when complete) }
 * Chips are whole numbers. Accounting invariants checked on every state: stack + contribution = starting stack for every seat; the pot is
 * the sum of contributions; on completion the settled stacks hold exactly the chips the hand started with (no rake in Milestone 1).
 * validate() refuses an invalid or contradictory state with codes and plain messages; it never repairs one.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./game-format.js'), require('./seat-model.js'), require('./position-map.js'));
  else root.WorkbenchGameState = factory(root.WorkbenchGameFormat, root.WorkbenchSeats, root.WorkbenchPositions);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (GF, SM, PM) {
  'use strict';

  const SCHEMA = 'eightmax-game-state';
  const SCHEMA_VERSION = 1;
  const STREETS = Object.freeze(['preflop', 'flop', 'turn', 'river']);
  const PHASES = Object.freeze(['betting', 'awaiting-board', 'showdown', 'complete']);
  const BOARD_SIZE = Object.freeze({ preflop: 0, flop: 3, turn: 4, river: 5 });
  const ACTIONS = Object.freeze(['fold', 'check', 'call', 'raise']);
  const isInt = Number.isSafeInteger;
  class StateError extends Error { constructor(code, message, errors) { super(message); this.name = 'StateError'; this.code = code; this.errors = errors || []; } }

  /**
   * Validate a state. cfg (optional): the table's game-format configuration; when given, the state must belong to it.
   * Returns { ok, errors: [{code, field, message}] }.
   */
  function validate(s, cfg) {
    const errors = [], bad = (code, field, message) => errors.push({ code, field, message });
    if (!s || typeof s !== 'object') { bad('malformed', '', 'A game state must be an object'); return { ok: false, errors }; }
    if (s.schema !== SCHEMA) bad('schema-mismatch', 'schema', 'Not a game state (schema "' + s.schema + '")');
    if (s.schemaVersion !== SCHEMA_VERSION) bad('schema-version-unsupported', 'schemaVersion', 'Game-state schema version ' + s.schemaVersion + ' is not supported (supported: ' + SCHEMA_VERSION + ')');
    const f = GF.FORMATS[s.formatId];
    if (!f) { bad('unsupported-format', 'formatId', 'Unsupported game format "' + s.formatId + '"'); return { ok: false, errors }; }
    if (cfg && cfg.formatId !== s.formatId) bad('format-mismatch', 'formatId', 'The state is for ' + s.formatId + ' but the table plays ' + cfg.formatId);
    if (s.classification !== f.classification) bad('classification-mismatch', 'classification', 'Format ' + f.id + ' is ' + f.classification);
    if (s.maxSeats !== f.maxSeats) bad('invalid-player-count', 'maxSeats', 'Format ' + f.id + ' has ' + f.maxSeats + ' seats; the state says ' + s.maxSeats);
    if (!(typeof s.tableId === 'string' && s.tableId.length > 0 && s.tableId.length <= 64) && !(isInt(s.tableId) && s.tableId >= 0)) bad('invalid-table-id', 'tableId', 'Table id must be a non-empty string or a whole number');
    if (!isInt(s.handId) || s.handId < 1) bad('invalid-hand-id', 'handId', 'Hand id must be a whole number from 1');
    if (!isInt(s.revision) || s.revision < 0) bad('invalid-revision', 'revision', 'State revision must be a whole number from 0');
    if (!s.blinds || !isInt(s.blinds.small) || !isInt(s.blinds.big) || s.blinds.small <= 0 || s.blinds.small > s.blinds.big) bad('invalid-blinds', 'blinds', 'Invalid blinds');
    if (!s.ante || !GF.ANTE_TYPES.includes(s.ante.type) || !isInt(s.ante.amount) || s.ante.amount < 0) bad('invalid-ante', 'ante', 'Invalid ante');
    if (cfg && s.blinds && s.ante && (s.blinds.small !== cfg.blinds.small || s.blinds.big !== cfg.blinds.big || s.ante.type !== cfg.ante.type || s.ante.amount !== cfg.ante.amount)) bad('format-mismatch', 'blinds', 'Blinds or ante differ from the table configuration');
    if (errors.length) return { ok: false, errors };
    // seats
    const n = f.maxSeats;
    const seatProblems = SM.problems(s.seats, { maxSeats: n, classification: f.classification, phase: 'hand' });
    for (const p of seatProblems) bad(p.code, 'seats[' + p.seat + ']', p.message);
    if (!Array.isArray(s.startingStacks) || s.startingStacks.length !== n || !s.startingStacks.every((x) => isInt(x) && x >= 0)) bad('incorrect-stack-length', 'startingStacks', 'Starting stacks must list all ' + n + ' seats as whole chip counts');
    if (errors.length) return { ok: false, errors };
    if (cfg) cfg.seats.forEach((c, i) => { if (!c.occupied && s.seats[i].status !== SM.STATUS.EMPTY) bad('contradictory-seat-status', 'seats[' + i + ']', 'Seat ' + i + ' is empty at this table but the state shows "' + s.seats[i].status + '"'); });
    const dealt = s.seats.filter((x) => SM.DEALT_IN.includes(x.status)).map((x) => x.seatId);
    let contributed = 0;
    s.seats.forEach((x, i) => {
      const at = 'seats[' + i + ']';
      if (!isInt(x.contribution) || x.contribution < 0 || !isInt(x.streetBet) || x.streetBet < 0) { bad('invalid-contribution', at, 'Seat ' + i + ': contributions must be whole chip counts, zero or more'); return; }
      if (x.streetBet > x.contribution) bad('invalid-contribution', at, 'Seat ' + i + ' bet ' + x.streetBet + ' this street but contributed only ' + x.contribution + ' to the hand');
      if (!SM.DEALT_IN.includes(x.status) && (x.contribution !== 0 || x.streetBet !== 0)) bad('invalid-contribution', at, 'Seat ' + i + ' is ' + x.status + ' but contributed chips');
      if (x.stack + x.contribution !== s.startingStacks[i]) bad('chip-accounting', at, 'Seat ' + i + ': stack ' + x.stack + ' + contribution ' + x.contribution + ' != starting stack ' + s.startingStacks[i]);
      if (SM.DEALT_IN.includes(x.status) && s.startingStacks[i] === 0) bad('contradictory-seat-status', at, 'Seat ' + i + ' is dealt in but started the hand with no chips');
      if (!SM.DEALT_IN.includes(x.status) && x.status !== SM.STATUS.EMPTY && x.status !== SM.STATUS.ELIMINATED && x.stack !== s.startingStacks[i]) bad('chip-accounting', at, 'Seat ' + i + ' is not dealt in but its stack changed');
      contributed += x.contribution;
    });
    if (!isInt(s.pot) || s.pot !== contributed) bad('chip-accounting', 'pot', 'Pot ' + s.pot + ' != the sum of contributions ' + contributed);
    // positions
    let asg = null;
    try { asg = PM.assign(s.seats, s.dealerSeat); } catch (e) { bad(e.code === 'invalid-player-count' ? 'invalid-player-count' : 'invalid-dealer', 'dealerSeat', e.message); }
    if (asg) {
      if (s.sbSeat !== asg.sbSeat || s.bbSeat !== asg.bbSeat) bad('invalid-blind-assignment', 'sbSeat', 'With the button on seat ' + s.dealerSeat + ' the small blind is seat ' + asg.sbSeat + ' and the big blind seat ' + asg.bbSeat + ' (state: ' + s.sbSeat + ' / ' + s.bbSeat + ')');
      s.seats.forEach((x, i) => { const want = asg.positionOf[i] === undefined ? null : asg.positionOf[i]; if (x.position !== want) bad('invalid-position', 'seats[' + i + '].position', 'Seat ' + i + ' is ' + (want || 'not dealt in') + ', not ' + x.position); });
    }
    // street, board
    if (!STREETS.includes(s.street)) bad('invalid-street', 'street', 'Unknown street "' + s.street + '"');
    if (!PHASES.includes(s.phase)) bad('invalid-phase', 'phase', 'Unknown phase "' + s.phase + '"');
    if (!Array.isArray(s.board) || !s.board.every((c) => isInt(c) && c >= 0 && c < 52) || new Set(s.board).size !== s.board.length) bad('invalid-board', 'board', 'The board must list distinct cards 0..51');
    else if (STREETS.includes(s.street) && s.board.length !== BOARD_SIZE[s.street]) bad('invalid-board', 'board', 'The ' + s.street + ' has ' + BOARD_SIZE[s.street] + ' board cards, not ' + s.board.length);
    if (errors.length) return { ok: false, errors };
    // actor, amounts, legal actions
    const complete = s.phase === 'complete';
    if (s.handComplete !== complete) bad('invalid-hand-state', 'handComplete', 'handComplete must be true exactly in the "complete" phase');
    // the amount to match: preflop it is at least the full big blind even when the big blind is all-in for less (hand-ledger.js rule)
    const maxBet = Math.max(s.street === 'preflop' ? s.blinds.big : 0, ...s.seats.map((x) => x.streetBet));
    if (s.phase !== 'betting') {
      if (s.currentActor !== null) bad('invalid-current-actor', 'currentActor', 'Nobody acts in the "' + s.phase + '" phase (actor ' + s.currentActor + ')');
      if (s.legalActions.length !== 0 || s.toCall !== 0 || s.minRaiseTo !== null) bad('invalid-legal-actions', 'legalActions', 'No action is legal in the "' + s.phase + '" phase');
    } else {
      const a = s.currentActor, x = isInt(a) && a >= 0 && a < n ? s.seats[a] : null;
      if (!x) bad('invalid-current-actor', 'currentActor', 'Current actor ' + a + ' is not a seat of this table');
      else if (x.status !== SM.STATUS.ACTIVE) bad('invalid-current-actor', 'currentActor', 'Seat ' + a + ' cannot act: it is ' + x.status);
      else {
        const live = s.seats.filter((y) => y.status === SM.STATUS.ACTIVE || y.status === SM.STATUS.ALL_IN).length;
        if (live < 2) bad('invalid-current-actor', 'currentActor', 'Only one player is left in the hand; nobody acts');
        if (s.toCall !== maxBet - x.streetBet) bad('invalid-amount-to-call', 'toCall', 'Seat ' + a + ' faces ' + (maxBet - x.streetBet) + ' to call, not ' + s.toCall);
        if (!Array.isArray(s.legalActions) || !s.legalActions.every((t) => ACTIONS.includes(t)) || new Set(s.legalActions).size !== s.legalActions.length) bad('invalid-legal-actions', 'legalActions', 'Legal actions must be distinct entries of ' + ACTIONS.join(', '));
        else {
          const has = (t) => s.legalActions.includes(t), facing = maxBet - x.streetBet > 0;
          if (has('check') === facing || has('fold') !== facing || has('call') !== facing) bad('invalid-legal-actions', 'legalActions', facing ? 'Facing a bet: fold and call are legal, check is not' : 'Not facing a bet: check is legal, fold and call are not');
          if (has('raise')) { if (!isInt(s.minRaiseTo) || s.minRaiseTo <= maxBet || s.minRaiseTo > x.streetBet + x.stack) bad('invalid-minimum-raise', 'minRaiseTo', 'Minimum raise ' + s.minRaiseTo + ' must exceed the current bet ' + maxBet + ' and fit the actor\'s chips (' + (x.streetBet + x.stack) + ')'); }
          else if (s.minRaiseTo !== null) bad('invalid-minimum-raise', 'minRaiseTo', 'A minimum raise is given but raising is not legal');
        }
      }
    }
    if (complete) {
      const st = s.settledStacks;
      if (!Array.isArray(st) || st.length !== n || !st.every((v) => isInt(v) && v >= 0)) bad('chip-accounting', 'settledStacks', 'A complete hand lists every seat\'s settled stack');
      else {
        const before = s.startingStacks.reduce((p, v) => p + v, 0), after = st.reduce((p, v) => p + v, 0);
        if (before !== after) bad('chip-accounting', 'settledStacks', 'Chips are not conserved: ' + before + ' at the start, ' + after + ' settled');
        s.seats.forEach((x, i) => { if (x.status === SM.STATUS.FOLDED && st[i] !== x.stack) bad('chip-accounting', 'settledStacks[' + i + ']', 'Folded seat ' + i + ' cannot win chips'); if (!SM.DEALT_IN.includes(x.status) && st[i] !== s.startingStacks[i]) bad('chip-accounting', 'settledStacks[' + i + ']', 'Seat ' + i + ' was not dealt in but its stack changed'); });
      }
    } else if (s.settledStacks !== undefined && s.settledStacks !== null) bad('invalid-hand-state', 'settledStacks', 'Only a complete hand has settled stacks');
    return { ok: errors.length === 0, errors };
  }

  function assertValid(s, cfg) { const r = validate(s, cfg); if (!r.ok) throw new StateError(r.errors[0].code, r.errors[0].message, r.errors); return s; }

  /**
   * Validate the step from one state of a table to the next. Rejects stale revisions, a changed table or format, and impossible changes
   * within a hand; a new hand must follow a complete one and the button must move to the next dealt-in seat. Returns { ok, errors }.
   */
  function validateTransition(prev, next, cfg) {
    const errors = [], bad = (code, field, message) => errors.push({ code, field, message });
    for (const e of validate(prev, cfg).errors) bad(e.code, e.field, 'Previous state: ' + e.message);
    for (const e of validate(next, cfg).errors) bad(e.code, e.field, 'Next state: ' + e.message);
    if (errors.length) return { ok: false, errors };
    if (next.revision <= prev.revision) bad('stale-revision', 'revision', 'State revision ' + next.revision + ' is not newer than ' + prev.revision + ' (stale or repeated state)');
    if (next.tableId !== prev.tableId || next.formatId !== prev.formatId) bad('invalid-transition', 'tableId', 'A state of another table or format cannot follow');
    if (next.handId < prev.handId) bad('invalid-hand-transition', 'handId', 'Hand ' + next.handId + ' cannot follow hand ' + prev.handId);
    if (errors.length) return { ok: false, errors };
    if (next.handId === prev.handId) {
      if (prev.handComplete && next.revision > prev.revision && !next.handComplete) bad('invalid-hand-transition', 'phase', 'Hand ' + prev.handId + ' was complete and cannot continue');
      if (next.dealerSeat !== prev.dealerSeat || next.sbSeat !== prev.sbSeat || next.bbSeat !== prev.bbSeat) bad('invalid-hand-transition', 'dealerSeat', 'The button and blinds cannot move during a hand');
      if (next.startingStacks.some((v, i) => v !== prev.startingStacks[i])) bad('invalid-hand-transition', 'startingStacks', 'Starting stacks cannot change during a hand');
      if (STREETS.indexOf(next.street) < STREETS.indexOf(prev.street)) bad('invalid-hand-transition', 'street', 'The ' + next.street + ' cannot follow the ' + prev.street);
      if (prev.board.some((c, i) => next.board[i] !== c)) bad('invalid-hand-transition', 'board', 'Board cards cannot change');
      next.seats.forEach((x, i) => {
        const a = prev.seats[i];
        if (x.contribution < a.contribution) bad('invalid-contribution', 'seats[' + i + '].contribution', 'Seat ' + i + ' contribution fell from ' + a.contribution + ' to ' + x.contribution);
        if (a.status === SM.STATUS.FOLDED && x.status !== SM.STATUS.FOLDED) bad('contradictory-seat-status', 'seats[' + i + ']', 'Seat ' + i + ' folded and cannot return to the hand');
        if (SM.DEALT_IN.includes(a.status) !== SM.DEALT_IN.includes(x.status)) bad('contradictory-seat-status', 'seats[' + i + ']', 'Seat ' + i + ' cannot join or leave the hand while it is played');
      });
    } else {
      if (!prev.handComplete) bad('invalid-hand-transition', 'handId', 'Hand ' + next.handId + ' started before hand ' + prev.handId + ' was complete');
      else {
        prev.settledStacks.forEach((v, i) => { if (next.startingStacks[i] !== v && !(next.seats[i].status === SM.STATUS.EMPTY && prev.classification === 'cash')) bad('chip-accounting', 'startingStacks[' + i + ']', 'Seat ' + i + ' starts hand ' + next.handId + ' with ' + next.startingStacks[i] + ' chips but finished hand ' + prev.handId + ' with ' + v); });
        const view = (st, stacks, dealtAsActive) => st.seats.map((x, i) => ({ seatId: i, stack: stacks[i], status: SM.DEALT_IN.includes(x.status) ? (dealtAsActive ? (stacks[i] > 0 ? 'active' : (st.classification === 'tournament' ? 'eliminated' : 'empty')) : 'active') : x.status }));
        const before = { handId: prev.handId, dealerSeat: prev.dealerSeat, seats: view(prev, prev.settledStacks, true) };
        const after = { handId: next.handId, dealerSeat: next.dealerSeat, seats: view(next, next.startingStacks, false) };
        for (const p of SM.transitionProblems(before, after, { maxSeats: prev.maxSeats, classification: prev.classification }, PM)) bad(p.code, 'seats', p.message);
      }
    }
    return { ok: errors.length === 0, errors };
  }

  // ---------- serialization ----------
  const FIELD_ORDER = ['schema', 'schemaVersion', 'formatId', 'classification', 'tableId', 'handId', 'revision', 'maxSeats', 'dealerSeat', 'sbSeat', 'bbSeat', 'blinds', 'ante', 'seats', 'startingStacks', 'street', 'phase', 'board', 'pot', 'currentActor', 'toCall', 'minRaiseTo', 'legalActions', 'handComplete', 'settledStacks'];
  function serialize(s, cfg) {
    assertValid(s, cfg);
    const o = {}; for (const k of FIELD_ORDER) if (s[k] !== undefined) o[k] = s[k];
    return JSON.stringify(o);
  }
  function deserialize(text, cfg) {
    let o; try { o = JSON.parse(text); } catch (e) { throw new StateError('malformed', 'A game state is not valid JSON (' + e.message + ')'); }
    if (o && typeof o === 'object') for (const k of Object.keys(o)) if (!FIELD_ORDER.includes(k)) throw new StateError('unknown-field', 'Unknown game-state field "' + k + '"');
    return assertValid(o, cfg);
  }

  /**
   * Build a game state from the Workbench's independent rules engine (hand-ledger.js HandLedger) and the table's configuration. This is
   * how the existing simulator rules feed the new model without changing them. meta: { tableId, handId, revision, hole (for showdown) }.
   */
  function fromLedger(L, cfg, meta) {
    GF.assertValid(cfg);
    if (L.n !== cfg.maxSeats) throw new StateError('incorrect-stack-length', 'The ledger has ' + L.n + ' seats but the format has ' + cfg.maxSeats);
    const tour = cfg.classification === 'tournament';
    const statusOf = (i) => {
      if (!cfg.seats[i].occupied) return SM.STATUS.EMPTY;
      const st = L.seatStatus(i);
      if (st === 'eliminated') return tour ? SM.STATUS.ELIMINATED : SM.STATUS.EMPTY;
      return st;   // active | folded | all-in | sitting-out
    };
    const seats = L.p.map((q, i) => ({ seatId: i, status: statusOf(i), stack: q.stack, streetBet: q.inHand === false ? 0 : q.bet, contribution: q.total, position: null }));
    const asg = PM.assign(seats, L.button);
    seats.forEach((x, i) => { x.position = asg.positionOf[i] === undefined ? null : asg.positionOf[i]; });
    const phase = L.status === 'betting' ? 'betting' : L.status === 'complete' ? 'complete' : L.status === 'showdown' ? 'showdown' : 'awaiting-board';
    const lg = phase === 'betting' ? L.legal() : null;
    const legalActions = lg ? ['fold', 'check', 'call', 'raise'].filter((t) => (t === 'fold' ? lg.canFold : t === 'check' ? lg.canCheck : t === 'call' ? lg.canCall : lg.canRaise)) : [];
    const s = {
      schema: SCHEMA, schemaVersion: SCHEMA_VERSION, formatId: cfg.formatId, classification: cfg.classification, tableId: meta.tableId, handId: meta.handId, revision: meta.revision,
      maxSeats: cfg.maxSeats, dealerSeat: L.button, sbSeat: L.sbSeat, bbSeat: L.bbSeat, blinds: { small: cfg.blinds.small, big: cfg.blinds.big }, ante: { type: cfg.ante.type, amount: cfg.ante.amount },
      seats, startingStacks: L.start.slice(), street: STREETS[Math.min(L.street, 3)], phase, board: L.board.slice(), pot: L.pot,
      currentActor: phase === 'betting' ? L.actor : null, toCall: lg ? lg.toCall : 0, minRaiseTo: lg && lg.canRaise ? lg.minRaiseTo : null, legalActions, handComplete: phase === 'complete',
    };
    if (phase === 'complete') {
      const aw = L.awards || L.p.map((_, i) => (L.live.length === 1 && L.live[0] === i ? L.pot : 0));
      s.settledStacks = L.p.map((q, i) => q.stack + aw[i]);
    }
    return s;
  }

  return { SCHEMA, SCHEMA_VERSION, STREETS, PHASES, ACTIONS, StateError, validate, assertValid, validateTransition, serialize, deserialize, fromLedger };
});
