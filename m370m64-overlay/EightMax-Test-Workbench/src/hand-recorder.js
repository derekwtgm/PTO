/* EightMax Test Workbench 0.37.0 Milestone 6.4: HAND RECORDER - writes the full-information record (recorded-hand.js) of every hand a
 * simulator table plays (sim-tournament.js TournamentTable or sim-cash.js CashTable).
 *
 * attach(table, opts) wraps startHand and execute on that table INSTANCE, the technique sim-audit.js attach() uses. The recorder only
 * OBSERVES: it reads the table before and after each call and never changes it - it draws no random numbers (it reads rng.state), never
 * changes a request, never decides anything; an exception of the table passes through unchanged, and a failure of the recorder itself is
 * kept in recorder.errors instead of reaching the simulator. The same seed deals the same cards and plays the same actions with and without
 * the recorder (tests/hand-recorder-0370m64.test.cjs).
 * Per hand it records: the starting stacks BEFORE antes and blinds, the button and blind seats, the stakes and ante type, straddle and
 * rake, the hole cards, the board, every action with the legal values the simulator offered before it, the chips it added and whether it
 * was all-in, the result, the RNG state before the shuffle and, when opts.tournamentContext is given, the ICM context. After each hand the
 * record is replayed independently (hand-replay.js replayHand: hand-ledger.js rules engine) and the outcome is written as replayCheck.
 * Used by tools (tools/record-hands-0370m64.cjs) and tests only; no gameplay, input, capture, simulator or host module uses it.
 * Pure: no I/O. Node and the browser (global WorkbenchHandRecorder).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./recorded-hand.js'), require('./hand-replay.js'), require('./hand-ledger.js'), require('./position-map.js'));
  else root.WorkbenchHandRecorder = factory(root.WorkbenchRecordedHand, root.WorkbenchHandReplay, root.WorkbenchLedger, root.WorkbenchPositions);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (RH, HR, LG, PM) {
  'use strict';

  const isInt = Number.isSafeInteger;
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

  /** The registered format of a table: cash-6max / cash-8max / tournament-6max / tournament-8max (or a label the validator refuses). */
  function formatOf(t) { return (t.cash ? 'cash-' : 'tournament-') + t.players.length + 'max'; }

  /** Stacks before the antes and blinds of the hand startHand() is about to deal (engine.js Table.startHand rules). */
  function stacksBeforeHand(t) {
    if (!t.cash && (t.hand === 0 || !t.persistentStacks)) return t.nextStacks ? t.nextStacks.slice() : t.players.map(() => 2500);
    return t.players.map((p) => p.stack);
  }

  /**
   * Attach a recorder to a simulator table. opts: { formatId, tool, simulator, tableSeed, policy (labels for source), level(t) -> number|null,
   * tournamentContext(t) -> {payouts, playersLeft, otherStacks}|null, onRecord(rec), keep (default true: keep records in recorder.records),
   * replay (default true: write replayCheck) }. Returns the recorder { records, errors, hands, current, detach(), summary() }.
   */
  function attach(t, o = {}) {
    const R = { records: [], errors: [], hands: 0, current: null, replayFailures: 0, detached: false };
    const hadStart = own(t, 'startHand'), hadExec = own(t, 'execute'), origStart = t.startHand, origExec = t.execute;
    const note = (where, e) => { if (R.errors.length < 200) R.errors.push({ hand: t.hand, where, message: String(e && e.message ? e.message : e) }); };
    const card = RH.cardToString, bbOf = (x) => Math.round((x / t.blinds.bb) * 1e6) / 1e6;

    function begin(before, rngBefore) {
      const n = t.players.length, cash = !!t.cash, dealt = t.players.map((p) => p.cards.length === 2);
      const asg = PM.assign(t.players.map((p, i) => ({ seatId: i, status: dealt[i] ? 'active' : before[i] > 0 ? 'sitting-out' : cash ? 'empty' : 'eliminated' })), t.dealer);
      const ante0 = t.blinds.ante, kind = cash ? 'individual' : t.anteType || 'individual';
      const anteType = ante0 > 0 && kind !== 'none' ? kind : 'none', ante = anteType === 'none' ? 0 : ante0;
      const rr = cash && t.rakeRule ? t.rakeRule : null;
      const game = { formatId: o.formatId || formatOf(t), classification: cash ? 'cash' : 'tournament', maxSeats: n, dealtIn: dealt.filter(Boolean).length,
        sb: t.blinds.sb, bb: t.blinds.bb, ante, anteType, chipsPerBigBlind: t.blinds.bb, level: o.level ? o.level(t) : null,
        straddle: cash && t.straddleAmount ? { amount: t.straddleAmount } : null,
        rake: rr && rr.bp > 0 ? { percent: rr.bp / 100, cap: rr.cap || 0, noFlopNoDrop: rr.noFlopNoDrop !== false, ...(rr.capsByPlayers ? { capsByPlayers: { ...rr.capsByPlayers } } : {}) } : null };
      // forced bets as posted; a hand that ended inside startHand (everyone all-in from the forced bets) has already been settled, so its
      // forced bets are those of the rules engine (hand-ledger.js forcedBets) and the replay check compares the settlement
      let antes, blinds, behind;
      if (t.status === 'complete') {
        const f = LG.forcedBets({ seats: n, button: t.dealer, stacks: before, sb: t.blinds.sb, bb: t.blinds.bb, ante, ...(anteType === 'big-blind' ? { anteType: 'big-blind' } : {}),
          ...(game.straddle ? { straddle: game.straddle } : {}), sittingOut: before.map((s, i) => (s > 0 && !dealt[i] ? i : -1)).filter((i) => i >= 0) });
        antes = f.antes; blinds = f.blinds; behind = before.map((s, i) => s - f.contributions[i]);
      } else { antes = t.players.map((p) => p.total - p.bet); blinds = t.players.map((p) => p.bet); behind = t.players.map((p) => p.stack); }
      const rec = {
        format: RH.FORMAT, version: RH.VERSION,
        source: { workbench: RH.WORKBENCH, tool: o.tool || 'src/hand-recorder.js', simulator: o.simulator || (cash ? 'sim-cash.js CashTable' : 'sim-tournament.js TournamentTable'),
          tableSeed: isInt(o.tableSeed) ? o.tableSeed : null, policy: o.policy || 'not stated', rngStateBeforeShuffle: rngBefore },
        game, hand: t.hand, button: t.dealer, sbSeat: t.sb, bbSeat: t.bb, straddleSeat: cash && isInt(t.straddleSeat) ? t.straddleSeat : -1,
        bbAnte: !cash && t.bbAnteSeat >= 0 ? { seat: t.bbAnteSeat, paid: t.bbAntePaid } : null,
        players: t.players.map((p, i) => ({ seat: i, position: dealt[i] ? asg.positionOf[i] : null, startStack: before[i], startStackBB: bbOf(before[i]), dealtIn: dealt[i],
          holeCards: dealt[i] ? p.cards.map(card) : [], antePaid: antes[i], blindPaid: blinds[i], stackAfterPosts: behind[i] })),
        openingPot: antes.reduce((a, b) => a + b, 0) + blinds.reduce((a, b) => a + b, 0),
        firstActor: t.status === 'playing' ? t.actor : -1, firstActorPosition: t.status === 'playing' && t.actor >= 0 ? asg.positionOf[t.actor] : null,
        actions: [], board: [], result: null,
      };
      const ctx = o.tournamentContext && !cash ? o.tournamentContext(t) : null;
      if (ctx) rec.tournamentContext = JSON.parse(JSON.stringify(ctx));
      return rec;
    }

    function finish() {
      const rec = R.current; R.current = null;
      const n = t.players.length, live = t.players.map((p, i) => (!p.folded && p.cards.length === 2 ? i : -1)).filter((i) => i >= 0), finalStacks = t.players.map((p) => p.stack);
      rec.board = t.board.map(card);
      rec.result = { showdown: live.length > 1, contesting: live, shownCards: live.length > 1 ? Object.fromEntries(live.map((i) => [i, t.players[i].cards.map(card)])) : {},
        awards: t.awards.slice(0, n), finalStacks, net: finalStacks.map((s, i) => s - rec.players[i].startStack),
        ...(t.cash && t.lastRake ? { rake: t.lastRake.total, rakeDetail: JSON.parse(JSON.stringify(t.lastRake)) } : {}) };
      if (o.replay !== false) { const c = HR.replayHand(rec); rec.replayCheck = { ok: c.ok, problems: c.problems }; if (!c.ok) R.replayFailures++; }
      R.hands++;
      if (o.keep !== false) R.records.push(rec);
      if (o.onRecord) { try { o.onRecord(rec); } catch (e) { note('onRecord', e); } }
    }

    const startWrapper = function () {
      let before = null, rngBefore = null;
      try { before = stacksBeforeHand(t); rngBefore = t.rng.state >>> 0; } catch (e) { note('before startHand', e); }
      const r = origStart.apply(t, arguments);
      if (r === false || before === null) return r;
      try { R.current = begin(before, rngBefore); if (t.status === 'complete') finish(); } catch (e) { note('after startHand', e); R.current = null; }
      return r;
    };
    const execWrapper = function (req, now) {
      let entry = null, added = 0;
      try {
        if (R.current && t.status === 'playing' && t.actor >= 0 && req && typeof req === 'object') {
          const l = t.legal(), seat = t.actor, p = t.players[seat];
          if (l) {
            entry = { i: R.current.actions.length, street: t.street, board: t.board.map(card), seat, position: R.current.players[seat].position, type: req.type, to: req.type === 'raise' ? req.amount : null,
              before: { pot: t.pot(), currentBet: t.currentBet, lastRaise: t.lastRaise, stack: p.stack, bet: p.bet, toCall: l.toCall, callAmount: l.callAmount, canCheck: l.canCheck, canRaise: l.canRaise, minRaiseTo: l.minRaiseTo, maxRaiseTo: l.maxRaiseTo } };
            added = req.type === 'call' ? l.callAmount : req.type === 'raise' ? req.amount - p.bet : 0;   // from the state before the action
          }
        }
      } catch (e) { note('before execute', e); entry = null; }
      const out = origExec.apply(t, arguments);   // the table's own validation: a refused action throws here, unchanged, and is not recorded
      if (entry) {
        try { entry.added = added; entry.allIn = entry.type !== 'fold' && entry.before.stack - added === 0; R.current.actions.push(entry); if (t.status === 'complete') finish(); }
        catch (e) { note('after execute', e); }
      }
      return out;
    };
    t.startHand = startWrapper; t.execute = execWrapper;

    /** The pending decision of an unfinished hand (the table's next actor and the legal values offered), or null. */
    R.pendingDecision = function () {
      if (!R.current || t.status !== 'playing' || !(t.actor >= 0)) return null;
      const l = t.legal(), p = t.players[t.actor]; if (!l) return null;
      return { seat: t.actor, position: R.current.players[t.actor].position, street: t.street, board: t.board.map(card),
        before: { pot: t.pot(), currentBet: t.currentBet, lastRaise: t.lastRaise, stack: p.stack, bet: p.bet, toCall: l.toCall, callAmount: l.callAmount, canCheck: l.canCheck, canRaise: l.canRaise, minRaiseTo: l.minRaiseTo, maxRaiseTo: l.maxRaiseTo } };
    };
    /** The record of the hand being played, closed as UNFINISHED (result null, pendingDecision, replayCheck of the actions so far). */
    R.snapshotUnfinished = function () {
      if (!R.current) return null;
      const rec = JSON.parse(JSON.stringify(R.current)); rec.board = t.board.map(card);
      const pd = R.pendingDecision(); if (pd) rec.pendingDecision = pd;
      if (o.replay !== false) { const c = HR.replayHand(rec); rec.replayCheck = { ok: c.ok, problems: c.problems }; }
      return rec;
    };
    /** Restore the table's own methods (only while this recorder's wrappers are still in place). */
    R.detach = function () {
      if (R.detached) return false;
      if (t.startHand === startWrapper) { if (hadStart) t.startHand = origStart; else delete t.startHand; }
      if (t.execute === execWrapper) { if (hadExec) t.execute = origExec; else delete t.execute; }
      R.detached = true; return true;
    };
    R.summary = function () { return { hands: R.hands, kept: R.records.length, replayFailures: R.replayFailures, errors: R.errors.length, firstErrors: R.errors.slice(0, 5) }; };
    return R;
  }

  return Object.freeze({ attach, stacksBeforeHand, formatOf });
});
