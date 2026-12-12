/* EightMax Test Workbench 0.37.0 Milestone 6.4: OFFLINE HAND REPLAY - a recorded hand (recorded-hand.js) to the DECISION POINT before any
 * recorded action, reconstructed INDEPENDENTLY of the simulator.
 *
 * The rules engine is hand-ledger.js (HandLedger: written separately from the simulator and differentially tested against it). A recorded
 * hand is replayed from its starting stacks (before antes): forced bets, then the recorded actions one by one, the board dealt at each
 * street change. Before action k the ledger's state is cross-checked with what the simulator offered the actor at that moment (the
 * record's 'before' values): actor, street, pot, toCall, callAmount, canRaise, minRaiseTo (the engine's value clamped to maxRaiseTo; the
 * engine reports minRaiseTo > maxRaiseTo when only an all-in raise is possible) and maxRaiseTo. Any difference makes the decision point
 * ok:false with problems; nothing is repaired. The ledger state is also turned into the version-independent game state (game-state.js
 * fromLedger) and validated against the table's game-format configuration (game-format.js).
 *
 *   decisionPoint(rec, k)  -> DecisionPoint (the state BEFORE recorded action k; k = actions.length: the pending decision of an unfinished
 *                             record). Chips are whole numbers; dp.bb holds the same numbers in big blinds (display only).
 *   decisionPoints(rec)    -> one DecisionPoint per recorded action (plus the pending decision of an unfinished record)
 *   classify(dp)           -> tags (street, heads-up/multiway, pot type, limped, facing-all-in, hero-all-in-only, short-stack, bb-ante,
 *                             straddle, rake, icm-context, hero position, ...)
 *   replayHand(rec)        -> { ok, problems } for the WHOLE hand: forced bets, every decision point, board, awards, settlement, rake and the
 *                             deal reproduced from the recorded RNG state (the check the recorder writes as replayCheck)
 * DecisionPoint (kind 'eightmax-workbench-decision-point', version 1):
 *   { kind, version, ok, problems: [{code, message}], recordKey, hand, actionIndex,
 *     format: {formatId, classification, maxSeats, dealtIn, sb, bb, ante, anteType, straddle: {amount}|null, rake: {percent, cap, noFlopNoDrop, capsByPlayers?}|null, chipsPerBigBlind},
 *     button, sbSeat, bbSeat, straddleSeat,
 *     hero: {seat, position, cards, startStack, stack, streetBet, committed}, street, board, pot, currentBet,
 *     legal: {toCall, callAmount, canCheck, canFold, canCall, canRaise, minRaiseTo (clamped to maxRaiseTo), fullMinRaiseTo, maxRaiseTo,
 *             raiseSize (last full raise), reopened, allInOnly (a raise can only be all-in)},
 *     seats: [{seat, position, startStack, ante, blind, stack, streetBet, committed, status, dealtIn}]   (positional preflop order UTG..BB,
 *             dealt-in seats only; a straddler stays UTG),
 *     history: [{i, street, seat, position, type, to, added, allIn}]   (to: street wager TO for raise and call, null for fold / check),
 *     effectiveStack (min(hero stack + bet, largest other live stack + bet)), recordedAction: {type, to (street wager after a raise or call)}|null, tournamentContext|null,
 *     crossCheck: {actor, street, pot, toCall, callAmount, canRaise, minRaiseTo, maxRaiseTo} (null when nothing was recorded to compare),
 *     bb: {...the same amounts in big blinds} }
 * A decision point that cannot be built (invalid record, illegal replay, no player to act) has ok:false, the problems, and null fields.
 * Pure: no I/O; Node and the browser (global WorkbenchHandReplay). Never throws on bad input.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./hand-ledger.js'), require('./game-state.js'), require('./game-format.js'), require('./position-map.js'), require('./recorded-hand.js'));
  else root.WorkbenchHandReplay = factory(root.WorkbenchLedger, root.WorkbenchGameState, root.WorkbenchGameFormat, root.WorkbenchPositions, root.WorkbenchRecordedHand);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (LG, GS, GF, PM, RH) {
  'use strict';

  const KIND = 'eightmax-workbench-decision-point', VERSION = 1;
  const SHORT_STACK_BB = 12;   // classify(): effective stack at or below this many big blinds is 'short-stack' (the scripted policy's threshold)
  const CROSS_FIELDS = Object.freeze(['actor', 'street', 'pot', 'toCall', 'callAmount', 'canRaise', 'minRaiseTo', 'maxRaiseTo']);
  const isInt = Number.isSafeInteger;
  class ReplayError extends Error { constructor(code, message) { super(message); this.name = 'ReplayError'; this.code = code; } }

  /** Chips to big blinds, exact to 1e-6 (display). */
  function toBB(chips, bb) { return chips === null || chips === undefined || !(bb > 0) ? null : Math.round((chips / bb) * 1e6) / 1e6; }

  /** The HandLedger configuration of a recorded hand (stacks before antes; ante type; straddle; rake; sitting-out seats). */
  function ledgerConfig(rec) {
    const g = rec.game;
    return { seats: g.maxSeats, button: rec.button, stacks: rec.players.map((p) => p.startStack), sb: g.sb, bb: g.bb, ante: g.anteType === 'none' ? 0 : g.ante,
      ...(g.anteType === 'big-blind' ? { anteType: 'big-blind' } : {}),
      ...(g.straddle ? { straddle: { amount: g.straddle.amount } } : {}),
      ...(g.rake ? { rake: { percent: g.rake.percent, cap: g.rake.cap, noFlopNoDrop: g.rake.noFlopNoDrop, ...(g.rake.capsByPlayers ? { capsByPlayers: g.rake.capsByPlayers } : {}) } } : {}),
      sittingOut: rec.players.filter((p) => !p.dealtIn && p.startStack > 0).map((p) => p.seat) };
  }

  /** The game-format configuration (game-format.js) the hand was played under. Throws ReplayError when it does not validate. */
  function formatConfig(rec) {
    const g = rec.game, cfg = GF.defaults(g.formatId), tour = cfg.classification === 'tournament', stacks = rec.players.map((p) => p.startStack);
    cfg.seats = rec.players.map((p) => ({ seatId: p.seat, occupied: tour ? true : p.startStack > 0, stack: p.startStack, sittingOut: !tour && !p.dealtIn && p.startStack > 0 }));
    cfg.dealerSeat = rec.button; cfg.blinds = { small: g.sb, big: g.bb }; cfg.denomination.chipsPerBigBlind = g.bb;
    cfg.ante = g.anteType === 'individual' ? { type: 'per-player', amount: g.ante } : g.anteType === 'big-blind' ? { type: 'big-blind-ante', amount: g.ante } : { type: 'none', amount: 0 };
    if (tour) { cfg.tournament.startingStack = Math.max(...stacks); cfg.tournament.blindLevels = [{ level: 1, small: g.sb, big: g.bb, ante: cfg.ante.amount }]; }
    else {
      cfg.cash.minBuyIn = g.bb; cfg.cash.maxBuyIn = Math.max(g.bb, ...stacks);
      if (g.straddle) cfg.straddle = { enabled: true, type: 'utg-live', amount: g.straddle.amount };
      if (g.rake) cfg.rake = { enabled: true, percent: g.rake.percent, cap: g.rake.cap, noFlopNoDrop: g.rake.noFlopNoDrop, ...(g.rake.capsByPlayers ? { capsByPlayers: g.rake.capsByPlayers } : {}) };
    }
    const v = GF.validate(cfg);
    if (!v.ok) throw new ReplayError('format-config-invalid', 'The game format does not validate: ' + v.errors.slice(0, 3).map((e) => e.code + ' ' + e.message).join('; '));
    return cfg;
  }

  /** Validation and everything a replay needs once per record. */
  function prepare(rec) {
    const problems = [], key = RH.recordKey(rec);
    const v = RH.validate(rec);
    if (!v.ok) { v.errors.slice(0, 12).forEach((e) => problems.push({ code: 'invalid-record', message: (e.field ? e.field + ': ' : '') + e.message })); return { ok: false, problems, key }; }
    let asg = null, cfg = null;
    try { asg = PM.assign(rec.players.map((p) => ({ seatId: p.seat, status: p.dealtIn ? 'active' : p.startStack > 0 ? 'sitting-out' : 'eliminated' })), rec.button); }
    catch (e) { problems.push({ code: 'invalid-record', message: e.message }); return { ok: false, problems, key }; }
    try { cfg = formatConfig(rec); } catch (e) { problems.push({ code: e.code || 'format-config-invalid', message: e.message }); }
    return { ok: problems.length === 0, problems, key, asg, cfg, board: rec.board.map(RH.cardFromString) };
  }

  /**
   * Replay the record through a fresh HandLedger and call visit(L, j) with the state BEFORE recorded action j, for j = 0 .. last
   * (last <= actions.length). visit returning false stops. Throws ReplayError when the record cannot be replayed.
   */
  function walk(rec, pre, last, visit) {
    let L;
    try { L = new LG.HandLedger(ledgerConfig(rec)); } catch (e) { throw new ReplayError('ledger-refused', 'The rules engine refuses the hand: ' + e.message); }
    const opening = { antes: L.p.map((q) => q.antePaid), blinds: L.p.map((q) => q.bet), stacks: L.p.map((q) => q.stack), pot: L.pot, actor: L.actor, deadAnte: L.deadAnte || 0 };
    const deal = () => {
      while (L.status === 'awaiting-board') {
        const need = L.street === 0 ? 3 : 1, next = pre.board.slice(L.board.length, L.board.length + need);
        if (next.length < need) throw new ReplayError('board-missing', 'The record has no ' + ['flop', 'turn', 'river'][L.street] + ' card for the street the replay reached');
        try { L.dealBoard(next); } catch (e) { throw new ReplayError('board-refused', 'The rules engine refuses the board: ' + e.message); }
      }
    };
    for (let j = 0; j <= last; j++) {
      deal();
      if (visit(L, j, opening) === false) return L;
      if (j >= rec.actions.length) break;
      const a = rec.actions[j];
      try { L.apply({ seat: a.seat, type: a.type, amount: a.to }); }
      catch (e) { throw new ReplayError('replay-refused', 'Action ' + j + ' (' + a.position + ' ' + a.type + (a.to !== null ? ' to ' + a.to : '') + ') is refused by the rules engine: ' + e.message); }
    }
    return L;
  }

  function failDP(rec, k, key, problems) {
    return { kind: KIND, version: VERSION, ok: false, problems, recordKey: key, hand: rec && isInt(rec.hand) ? rec.hand : null, actionIndex: isInt(k) ? k : null,
      format: null, button: null, sbSeat: null, bbSeat: null, straddleSeat: null, hero: null, street: null, board: null, pot: null, currentBet: null, legal: null,
      seats: null, history: null, effectiveStack: null, recordedAction: null, tournamentContext: null, crossCheck: null, bb: null };
  }

  /** The decision point before action k from the ledger state (the ledger is only read). */
  function buildDP(rec, L, k, opening, pre) {
    const problems = pre.problems.slice(), bad = (code, message) => problems.push({ code, message });
    const lg = L.legal();
    if (!lg) { bad('no-decision', 'Nobody acts before action ' + k + ' (the hand is ' + L.status + ')'); return failDP(rec, k, pre.key, problems); }
    const g = rec.game, P = rec.players, h = L.actor, card = RH.cardToString, bbc = g.bb, BB = (x) => toBB(x, bbc);
    // what the simulator offered at this moment (an unfinished record keeps the pending decision)
    const recA = k < rec.actions.length ? rec.actions[k] : rec.result === null && rec.pendingDecision ? rec.pendingDecision : null;
    let crossCheck = null;
    if (recA) {
      const b = recA.before;
      crossCheck = { actor: L.actor === recA.seat, street: L.streetName === recA.street, pot: L.pot === b.pot, toCall: lg.toCall === b.toCall, callAmount: lg.callAmount === b.callAmount,
        canRaise: lg.canRaise === b.canRaise, minRaiseTo: !lg.canRaise || lg.minRaiseTo === Math.min(b.minRaiseTo, b.maxRaiseTo), maxRaiseTo: lg.maxRaiseTo === b.maxRaiseTo };
      const ledgerSays = { actor: L.actor, street: L.streetName, pot: L.pot, toCall: lg.toCall, callAmount: lg.callAmount, canRaise: lg.canRaise, minRaiseTo: lg.minRaiseTo, maxRaiseTo: lg.maxRaiseTo };
      const simSays = { actor: recA.seat, street: recA.street, pot: b.pot, toCall: b.toCall, callAmount: b.callAmount, canRaise: b.canRaise, minRaiseTo: Math.min(b.minRaiseTo, b.maxRaiseTo), maxRaiseTo: b.maxRaiseTo };
      for (const f of CROSS_FIELDS) if (!crossCheck[f]) bad('cross-check-' + f, f + ': the rules engine says ' + ledgerSays[f] + ', the simulator offered ' + simSays[f]);
      if (L.currentBet !== b.currentBet) bad('cross-check-currentBet', 'currentBet: the rules engine says ' + L.currentBet + ', the simulator ' + b.currentBet);
      if (lg.canCheck !== b.canCheck) bad('cross-check-canCheck', 'canCheck: the rules engine says ' + lg.canCheck + ', the simulator ' + b.canCheck);
      if (h >= 0 && (L.p[h].stack !== b.stack || L.p[h].bet !== b.bet)) bad('cross-check-stack', 'the actor\'s stack / bet: rules engine ' + L.p[h].stack + ' / ' + L.p[h].bet + ', simulator ' + b.stack + ' / ' + b.bet);
      if (L.board.map(card).join() !== recA.board.join()) bad('cross-check-board', 'board: rules engine ' + L.board.map(card).join(' ') + ', record ' + recA.board.join(' '));
    }
    if (pre.cfg) {
      try { const gs = GS.fromLedger(L, pre.cfg, { tableId: 1, handId: rec.hand, revision: k + 1 }), v = GS.validate(gs, pre.cfg); if (!v.ok) bad('game-state-invalid', v.errors.slice(0, 3).map((e) => e.code + ': ' + e.message).join('; ')); }
      catch (e) { bad('game-state-invalid', 'game-state.js fromLedger refused the state: ' + e.message); }
    }
    const pos = (s) => P[s].position;
    const others = L.live.filter((s) => s !== h).map((s) => L.p[s].stack + L.p[s].bet);
    const effectiveStack = Math.min(L.p[h].stack + L.p[h].bet, others.length ? Math.max(...others) : 0);
    const legal = { toCall: lg.toCall, callAmount: lg.callAmount, canCheck: lg.canCheck, canFold: lg.canFold, canCall: lg.canCall, canRaise: lg.canRaise, minRaiseTo: lg.minRaiseTo,
      fullMinRaiseTo: lg.fullMinRaiseTo, maxRaiseTo: lg.maxRaiseTo, raiseSize: lg.raiseSize, reopened: lg.reopened, allInOnly: lg.canRaise && lg.fullMinRaiseTo >= lg.maxRaiseTo };
    const seats = pre.asg.preflopOrder.map((s) => ({ seat: s, position: pos(s), startStack: L.start[s], ante: opening.antes[s], blind: opening.blinds[s], stack: L.p[s].stack, streetBet: L.p[s].bet,
      committed: L.p[s].total, status: L.seatStatus(s), dealtIn: true }));
    const history = L.history.map((e, i) => ({ i, street: e.street, seat: e.seat, position: pos(e.seat), type: e.type, to: e.type === 'raise' || e.type === 'call' ? e.to : null, added: e.amount, allIn: !!e.allIn }));
    // 'to' as in history: street wager after a raise or call (the record keeps to:null for a call), null for fold/check.
    const ra = k < rec.actions.length ? rec.actions[k] : null;
    const recordedAction = ra ? { type: ra.type, to: ra.type === 'raise' ? ra.to : ra.type === 'call' ? ra.before.bet + ra.added : null } : null;
    const hero = { seat: h, position: pos(h), cards: P[h].holeCards.slice(), startStack: L.start[h], stack: L.p[h].stack, streetBet: L.p[h].bet, committed: L.p[h].total };
    const format = { formatId: g.formatId, classification: g.classification, maxSeats: g.maxSeats, dealtIn: g.dealtIn, sb: g.sb, bb: g.bb, ante: g.ante, anteType: g.anteType,
      straddle: g.straddle ? { amount: g.straddle.amount } : null,
      // capsByPlayers (cap by players dealt in) is kept: the ledger rakes with it, so the chart match and the translation must see it
      rake: g.rake ? { percent: g.rake.percent, cap: g.rake.cap, noFlopNoDrop: g.rake.noFlopNoDrop, ...(g.rake.capsByPlayers ? { capsByPlayers: Object.assign({}, g.rake.capsByPlayers) } : {}) } : null, chipsPerBigBlind: g.chipsPerBigBlind };
    const bbBlock = {
      unit: 'big blinds (chips / ' + bbc + ')', sb: BB(g.sb), bb: 1, ante: BB(g.ante), straddle: g.straddle ? BB(g.straddle.amount) : null,
      hero: { startStack: BB(hero.startStack), stack: BB(hero.stack), streetBet: BB(hero.streetBet), committed: BB(hero.committed) },
      pot: BB(L.pot), currentBet: BB(L.currentBet),
      legal: { toCall: BB(legal.toCall), callAmount: BB(legal.callAmount), minRaiseTo: BB(legal.minRaiseTo), fullMinRaiseTo: BB(legal.fullMinRaiseTo), maxRaiseTo: BB(legal.maxRaiseTo), raiseSize: BB(legal.raiseSize) },
      seats: seats.map((x) => ({ seat: x.seat, position: x.position, startStack: BB(x.startStack), ante: BB(x.ante), blind: BB(x.blind), stack: BB(x.stack), streetBet: BB(x.streetBet), committed: BB(x.committed), status: x.status })),
      history: history.map((x) => ({ i: x.i, street: x.street, position: x.position, type: x.type, to: BB(x.to), added: BB(x.added), allIn: x.allIn })),
      effectiveStack: BB(effectiveStack), recordedAction: recordedAction ? { type: recordedAction.type, to: BB(recordedAction.to) } : null,
    };
    return { kind: KIND, version: VERSION, ok: problems.length === 0, problems, recordKey: pre.key, hand: rec.hand, actionIndex: k, format,
      button: L.button, sbSeat: L.sbSeat, bbSeat: L.bbSeat, straddleSeat: L.straddleSeat, hero, street: L.streetName, board: L.board.map(card), pot: L.pot, currentBet: L.currentBet,
      legal, seats, history, effectiveStack, recordedAction, tournamentContext: rec.tournamentContext ? JSON.parse(JSON.stringify(rec.tournamentContext)) : null, crossCheck, bb: bbBlock };
  }

  /** The decision point BEFORE recorded action k (k = actions.length: the pending decision of an unfinished record). Never throws. */
  function decisionPoint(rec, k) {
    let pre;
    try { pre = prepare(rec); } catch (e) { return failDP(rec, k, 'x:x:invalid', [{ code: 'invalid-record', message: String(e && e.message) }]); }
    if (!pre.ok) return failDP(rec, k, pre.key, pre.problems);
    if (!isInt(k) || k < 0 || k > rec.actions.length) return failDP(rec, k, pre.key, [{ code: 'invalid-action-index', message: 'Action index ' + k + ' is outside 0..' + rec.actions.length }]);
    let dp = null;
    try { walk(rec, pre, k, (L, j, opening) => { if (j < k) return true; dp = buildDP(rec, L, k, opening, pre); return false; }); }
    catch (e) { return failDP(rec, k, pre.key, pre.problems.concat([{ code: e.code || 'replay-error', message: e.message }])); }
    return dp || failDP(rec, k, pre.key, [{ code: 'no-decision', message: 'No decision point at ' + k }]);
  }

  /** One decision point per recorded action (k = 0 .. n-1), plus the pending decision of an unfinished record. Never throws. */
  function decisionPoints(rec) {
    let pre;
    try { pre = prepare(rec); } catch (e) { return [failDP(rec, 0, 'x:x:invalid', [{ code: 'invalid-record', message: String(e && e.message) }])]; }
    const n = Array.isArray(rec && rec.actions) ? rec.actions.length : 0;
    if (!pre.ok) return Array.from({ length: Math.max(1, n) }, (_, k) => failDP(rec, k, pre.key, pre.problems));
    const out = [], last = rec.result === null ? n : n - 1;
    try { walk(rec, pre, last, (L, j, opening) => { if (j === n && !L.legal()) return false; out.push(buildDP(rec, L, j, opening, pre)); return true; }); }
    catch (e) { const p = pre.problems.concat([{ code: e.code || 'replay-error', message: e.message }]); for (let k = out.length; k < n; k++) out.push(failDP(rec, k, pre.key, p)); }
    return out;
  }

  /**
   * Tags of a decision point: street; 'heads-up' | 'multiway' (players not folded); pot type from the preflop raises: 'unopened' |
   * 'single-raised' | '3bet' | '4bet' | '5bet+'; 'limped' (a preflop call before the first raise); 'facing-all-in'; 'hero-all-in-only'
   * (a raise can only be all-in); 'call-is-all-in'; 'short-stack' (effective stack <= opts.shortStackBB, default 12 BB); 'bb-ante';
   * 'straddle'; 'rake'; 'icm-context'; 'tournament' | 'cash'; and the hero's position label (e.g. 'BB'). [] for a failed decision point.
   */
  function classify(dp, opts = {}) {
    if (!dp || !dp.ok || !dp.hero || !dp.legal) return [];
    const tags = [dp.street], short = typeof opts.shortStackBB === 'number' ? opts.shortStackBB : SHORT_STACK_BB;
    const live = dp.seats.filter((s) => s.status !== 'folded').length;
    tags.push(live <= 2 ? 'heads-up' : 'multiway');
    const pre = dp.history.filter((x) => x.street === 'preflop'), raises = pre.filter((x) => x.type === 'raise').length, firstRaise = pre.findIndex((x) => x.type === 'raise');
    tags.push(['unopened', 'single-raised', '3bet', '4bet'][raises] || '5bet+');
    if (pre.some((x, i) => x.type === 'call' && (firstRaise < 0 || i < firstRaise))) tags.push('limped');
    if (dp.legal.toCall > 0 && dp.seats.some((s) => s.seat !== dp.hero.seat && s.status === 'all-in' && s.streetBet === dp.currentBet)) tags.push('facing-all-in');
    if (dp.legal.canRaise && dp.legal.allInOnly) tags.push('hero-all-in-only');
    if (dp.legal.callAmount > 0 && dp.legal.callAmount === dp.hero.stack) tags.push('call-is-all-in');
    if (dp.effectiveStack <= short * dp.format.bb) tags.push('short-stack');
    if (dp.format.anteType === 'big-blind') tags.push('bb-ante');
    if (dp.format.straddle && dp.straddleSeat >= 0) tags.push('straddle');
    if (dp.format.rake) tags.push('rake');
    if (dp.tournamentContext && Array.isArray(dp.tournamentContext.payouts)) tags.push('icm-context');
    tags.push(dp.format.classification);
    tags.push(dp.hero.position);
    return tags;
  }

  /**
   * Replay a WHOLE recorded hand and check it: forced bets, every decision point (as decisionPoint), the board, the awards (showdown with
   * the record's hole cards), the settlement (hand-ledger checkSettlement), the rake, and the hole cards and board reproduced from
   * source.rngStateBeforeShuffle. Returns { ok, problems: [{code, message}] }. Never throws.
   */
  function replayHand(rec) {
    let pre;
    try { pre = prepare(rec); } catch (e) { return { ok: false, problems: [{ code: 'invalid-record', message: String(e && e.message) }] }; }
    const problems = pre.problems.slice(), bad = (code, message) => problems.push({ code, message });
    if (!pre.key || !pre.asg) return { ok: false, problems };
    let L;
    try {
      const n = rec.actions.length;
      L = walk(rec, pre, n, (Lx, j, opening) => {
        if (j === 0) {
          if (opening.pot !== rec.openingPot) bad('opening-pot', 'opening pot: rules engine ' + opening.pot + ', record ' + rec.openingPot);
          if (Lx.button !== rec.button || Lx.sbSeat !== rec.sbSeat || Lx.bbSeat !== rec.bbSeat) bad('blind-seats', 'button / SB / BB: rules engine ' + [Lx.button, Lx.sbSeat, Lx.bbSeat] + ', record ' + [rec.button, rec.sbSeat, rec.bbSeat]);
          if (Lx.straddleSeat !== rec.straddleSeat) bad('straddle-seat', 'straddle seat: rules engine ' + Lx.straddleSeat + ', record ' + rec.straddleSeat);
          rec.players.forEach((p, i) => { if (opening.antes[i] !== p.antePaid || opening.blinds[i] !== p.blindPaid || opening.stacks[i] !== p.stackAfterPosts) bad('forced-bets', 'seat ' + i + ' ante / blind / behind: rules engine ' + [opening.antes[i], opening.blinds[i], opening.stacks[i]].join(' / ') + ', record ' + [p.antePaid, p.blindPaid, p.stackAfterPosts].join(' / ')); });
          if (rec.bbAnte && rec.bbAnte.paid !== opening.deadAnte) bad('forced-bets', 'big-blind ante: rules engine ' + opening.deadAnte + ', record ' + rec.bbAnte.paid);
          if (opening.actor !== rec.firstActor && !(opening.actor < 0 && rec.firstActor < 0)) bad('first-actor', 'first to act: rules engine ' + opening.actor + ', record ' + rec.firstActor);
        }
        if (j < n || (rec.result === null && rec.pendingDecision)) {
          const dp = buildDP(rec, Lx, j, opening, { ...pre, problems: [] });
          for (const p of dp.problems) bad(p.code, (j < n ? 'action ' + j : 'pending decision') + ': ' + p.message);
        }
        return true;
      });
    } catch (e) { bad(e.code || 'replay-error', e.message); return { ok: false, problems }; }
    if (rec.result !== null) {
      if (L.status === 'betting') bad('hand-not-finished', 'The record has a result but the rules engine still expects an action from seat ' + L.actor);
      else {
        let aw = null;
        try {
          if (L.live.length === 1) aw = L.showdown({});
          else { const hole = {}; L.participants.forEach((i) => { hole[i] = rec.players[i].holeCards.map(RH.cardFromString); }); aw = L.showdown(hole, { perLevelOddChips: rec.game.classification === 'tournament' }); }
        } catch (e) { bad('showdown-refused', 'The rules engine cannot settle the hand: ' + e.message); }
        if (aw) {
          if (aw.join() !== rec.result.awards.join()) bad('awards', 'awards: rules engine [' + aw.join(',') + '], record [' + rec.result.awards.join(',') + ']');
          const set = L.checkSettlement(rec.result.finalStacks); if (!set.ok) bad('settlement', set.reasons.join('; '));
          const rk = L.rake ? L.rake.total : 0, recRake = rec.result.rake === undefined ? 0 : rec.result.rake;
          if (rk !== recRake) bad('rake', 'rake: rules engine ' + rk + ', record ' + recRake);
          if (L.board.length !== rec.board.length) bad('board-length', 'The rules engine dealt ' + L.board.length + ' board cards, the record has ' + rec.board.length);
        }
      }
    } else if (L.status !== 'betting' && L.status !== 'awaiting-board') bad('result-missing', 'The hand is finished (' + L.status + ') but the record has no result');
    // the deal is reproducible from the recorded RNG state: same shuffle, same hole cards and board
    const state = rec.source.rngStateBeforeShuffle;
    if (state !== null) {
      const dealt = rec.players.filter((p) => p.dealtIn).map((p) => p.seat), d = RH.dealFromRngState(state, dealt);
      if (!d || dealt.some((s) => d.hole[s].join() !== rec.players[s].holeCards.join())) bad('deal-not-reproduced', 'The hole cards are not the deal of rngStateBeforeShuffle ' + state);
      else if (d.board.slice(0, rec.board.length).join() !== rec.board.join()) bad('deal-not-reproduced', 'The board is not the deal of rngStateBeforeShuffle ' + state);
    }
    return { ok: problems.length === 0, problems };
  }

  return Object.freeze({ KIND, VERSION, SHORT_STACK_BB, CROSS_FIELDS, ReplayError, toBB, ledgerConfig, formatConfig, decisionPoint, decisionPoints, classify, replayHand });
});
