/* EightMax Test Workbench 0.37.0 Milestone 2: SIMULATOR AUDIT - an independent check of every hand the bundled simulator plays.
 *
 * The simulator's rules live in engine.js (Table). This module watches a Table from the outside and re-derives every hand with
 * the two INDEPENDENT rule sources the Workbench already has:
 *   - hand-ledger.js (a separately written betting-rules engine): forced bets, the player to act, legal amounts, street changes,
 *     side pots and the final awards are replayed action by action and must match the simulator exactly;
 *   - position-map.js (Milestone 1): button, small blind, big blind, preflop and postflop order and the position labels of the
 *     dealt-in players (the big blind always present and always last preflop).
 * It also checks the tournament between hands: chips conserved, stacks carried unchanged into the next hand, the moving button,
 * eliminated players never dealt in again, the tournament ends with exactly one player holding every chip.
 * The audit only OBSERVES: it never changes the table and never decides anything. A disagreement is recorded as a problem
 * ({code, hand, message}); callers decide what to do with it (tests fail, the dealer writes it to the oracle and counts it).
 * Units: chips. Works for any table of 2 to 8 seats (six-max and eight-max tournaments in Milestone 2).
 *
 * 0.37.0 Milestone 3 - CASH mode (attach(t, {cash: true, straddle, rake})). The same hand-by-hand comparison, plus:
 *   - the straddle and the rake are given to the rules engine from the GAME CONFIGURATION (not read from the simulator) and the
 *     straddle seat, preflop order (position-map straddleOrder), rake total and rake per pot must agree;
 *   - seats come and go between hands: every chip added or removed between hands (buy-in, rebuy, top-up, cash-out) is reported to
 *     adjust(); each seat must start the next hand with exactly its previous final stack plus its adjustments, and the chips on the
 *     table must equal everything bought in minus everything cashed out minus the rake the rules engine computed (audit's own total);
 *   - dealt in = seated (not sitting out) with chips; a player who lost everything is not eliminated, merely not dealt in until a rebuy;
 *   - startHand() returning false is a WAIT (fewer than two players can be dealt in), never a tournament end.
 *
 * 0.37.0 Milestone 5 - ADVANCED TOURNAMENTS (attach(t, {anteType, tournament: {structure, payouts, finishers(), prizes()}})).
 *   - ante type from the CONFIGURATION: 'individual' (every dealt-in player), 'big-blind' (the big blind, after the blind, dead money) or
 *     'none'; the rules engine (hand-ledger.js) is built with it and the simulator must agree on every forced bet, pot and award;
 *   - the blind LEVEL of every hand is derived here from the structure, independently of the session: by the tournament clock at the
 *     start of the hand (time progression; the table records t.clockAtHandStart) or by counting hands (hands progression). The stakes
 *     the simulator used must be that level's; no hand may start during a break (time: inside a break segment; hands: before the break
 *     that follows the level's last hand has run its length from the end of that hand, t.clockAtHandEnd);
 *   - finishing places are computed here from the eliminations of each hand (simultaneous eliminations: larger starting stack of the
 *     hand finishes higher; equal stacks tie) and prizes from the payout structure (ties split the prizes of the places they occupy,
 *     odd units from the left of the button); both are compared with the session's at the end of the tournament.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./hand-ledger.js'), require('./position-map.js'));
  else root.WorkbenchSimAudit = factory(root.WorkbenchLedger, root.WorkbenchPositions);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (LG, PM) {
  'use strict';

  const STREET_INDEX = { preflop: 0, flop: 1, turn: 2, river: 3 };

  class TableAudit {
    /** o: { seats, blinds: {sb, bb, ante}, label (optional, for messages), maxProblems (default 200) } */
    constructor(o) {
      this.cash = !!o.cash; this.straddle = o.straddle && o.straddle.enabled ? { amount: o.straddle.amount } : null;
      this.rake = o.rake && o.rake.enabled ? { percent: o.rake.percent, cap: o.rake.cap || 0, capsByPlayers: o.rake.capsByPlayers || null, noFlopNoDrop: o.rake.noFlopNoDrop !== false } : null;
      this.adj = new Array(o.seats).fill(0); this.rakeTotal = 0;
      this.seats = o.seats; this.blinds = { ...o.blinds }; this.anteType = o.anteType || 'individual';
      this.tour = o.tournament && o.tournament.structure ? { structure: o.tournament.structure, payouts: o.tournament.payouts || null, finishers: o.tournament.finishers || null, prizes: o.tournament.prizes || null,
        level: 0, handsInLevel: 0, lastEnd: 0, breaksSeen: new Set(), places: [] } : null;
      if (this.tour) this.anteType = this.tour.structure.anteType; this.label = o.label || ''; this.maxProblems = o.maxProblems || 200;
      this.problems = []; this.problemCount = 0; this.ledger = null; this.hand = 0; this.prevDealer = null; this.prevEnd = null; this.eliminated = new Set();
      this.assignment = null; this.bankroll = null; this.finished = false; this.lastStreet = 'preflop';
      this.stats = { hands: 0, actions: 0, showdowns: 0, foldOuts: 0, sidePotHands: 0, maxSidePots: 0, allInHands: 0, splitPots: 0, headsUpHands: 0, eliminations: 0,
        shortHandedHands: 0, fullHands: 0, positionsChecked: 0, streetsChecked: 0, playersPerHand: {}, tournamentsCompleted: 0, multiwayAllIns: 0, oddChipSplits: 0 };
      if (this.tour) Object.assign(this.stats, { levelsChecked: 0, levelChanges: 0, maxLevel: 1, breaksChecked: 0, bbAnteHands: 0, bbAnteShort: 0, deadAnteChips: 0, simultaneousEliminations: 0, tiedPlaces: 0, placesChecked: 0, prizesChecked: 0 });
      if (this.cash) { this.bankroll = 0; this.prevEnd = new Array(o.seats).fill(0);
        Object.assign(this.stats, { straddles: 0, straddleSkippedShort: 0, straddleOptionsUsed: 0, rakedHands: 0, rakeCapped: 0, noFlopNoDrop: 0, rakedSidePotHands: 0, rakeChips: 0, adjustments: 0, waits: 0, sittingOutHands: 0 }); }
    }
    /** Cash mode: chips added (+) or removed (-) at a seat BETWEEN hands (buy-in, rebuy, top-up, cash-out). */
    adjust(seat, delta) {
      if (!this.cash) return this.problem('adjust', 'stack adjustment on a tournament table');
      if (this.ledger) this.problem('adjust', 'seat ' + seat + ' changed by ' + delta + ' during a hand');
      this.adj[seat] += delta; this.bankroll += delta; this.stats.adjustments++;
    }
    get ok() { return this.problemCount === 0; }
    problem(code, message) {
      this.problemCount++; if (this.problems.length < this.maxProblems) this.problems.push({ code, hand: this.hand, message: (this.label ? this.label + ' ' : '') + 'hand ' + this.hand + ': ' + message });
    }
    check(cond, code, message) { if (!cond) this.problem(code, message); return !!cond; }

    /** Seat list for position-map (game-format / seat-model view of the table at the start of a hand). */
    _seatList(pre) {
      if (this.cash) return pre.map((s, i) => ({ seatId: i, status: this._out.has(i) ? 'sitting-out' : s > 0 ? 'active' : 'empty' }));
      return pre.map((s, i) => ({ seatId: i, status: s > 0 ? 'active' : (this.eliminated.has(i) || this.hand > 1 ? 'eliminated' : 'empty') }));
    }

    /** Call right after Table.startHand(). `started` = its return value (false: the tournament is complete). */
    afterStart(t, started, before, dealerBefore, sittingOut) {
      this._out = new Set(this.cash ? (sittingOut || []).filter((i) => before[i] > 0) : []);
      if (started === false) {
        if (!this.cash) return this._tournamentComplete(t);
        this.stats.waits++; const can = before.filter((s, i) => s > 0 && !this._out.has(i)).length;
        this.check(can < 2, 'wait', 'the simulator did not start a hand although ' + can + ' players can be dealt in');
        this.check(!t.tournamentComplete, 'tournament-end', 'a cash table reported a tournament end');
        return;
      }
      if (this.cash) {   // stacks carried with this hand's between-hands adjustments
        before.forEach((s, i) => this.check(s === this.prevEnd[i] + this.adj[i], 'stack-carry', 'seat ' + i + ' starts with ' + s + ', expected ' + this.prevEnd[i] + ' + adjustments ' + this.adj[i]));
        this.adj.fill(0); this.prevEnd = null; if (this._out.size) this.stats.sittingOutHands++;
      }
      this.hand = t.hand; this.stats.hands++; this.lastStreet = 'preflop';
      const n = t.players.length; this.check(n === this.seats, 'seat-count', 'the table has ' + n + ' seats, the format ' + this.seats);
      // stacks before antes and blinds: given by attach() (a hand can end inside startHand when the forced bets put everyone all-in)
      const pre = before ? before.slice() : t.players.map((p) => p.stack + p.total);
      if (this.bankroll === null) this.bankroll = pre.reduce((a, b) => a + b, 0);
      this.check(pre.reduce((a, b) => a + b, 0) === this.bankroll, 'chip-conservation', 'chips at hand start ' + pre.reduce((a, b) => a + b, 0) + ' != tournament total ' + this.bankroll);
      if (this.prevEnd) pre.forEach((s, i) => this.check(s === this.prevEnd[i], 'stack-carry', 'seat ' + i + ' starts with ' + s + ' but ended the previous hand with ' + this.prevEnd[i]));
      for (const i of this.eliminated) this.check(pre[i] === 0 && !(t.players[i].cards && t.players[i].cards.length), 'eliminated-returned', 'eliminated seat ' + i + ' is dealt in again');
      const dealt = pre.map((s, i) => (s > 0 && !this._out.has(i) ? i : -1)).filter((i) => i >= 0);
      dealt.forEach((i) => this.check(t.players[i].cards.length === 2, 'cards', 'dealt-in seat ' + i + ' has no hole cards'));
      pre.forEach((s, i) => { if (s === 0 || this._out.has(i)) this.check(t.players[i].cards.length === 0 && t.players[i].total === 0, 'not-dealt-in', 'seat ' + i + (s === 0 ? ' without chips' : ' sitting out') + ' takes part in the hand'); });
      this.stats.playersPerHand[dealt.length] = (this.stats.playersPerHand[dealt.length] || 0) + 1;
      if (dealt.length === 2) this.stats.headsUpHands++; if (dealt.length < n) this.stats.shortHandedHands++; else this.stats.fullHands++;
      // the moving button: the next dealt-in seat after the previous button
      let expectDealer;
      try { expectDealer = PM.nextDealer(this._seatList(pre), this.prevDealer === null ? (Number.isInteger(dealerBefore) && dealerBefore >= 0 ? dealerBefore : n - 1) : this.prevDealer); } catch (e) { this.problem('dealer', e.message); }
      if (expectDealer !== undefined) this.check(t.dealer === expectDealer, 'dealer', 'button on seat ' + t.dealer + ', expected seat ' + expectDealer + ' (moving button)');
      this.prevDealer = t.dealer;
      // positions (Milestone 1 position service)
      try {
        const a = this.assignment = PM.assign(this._seatList(pre), t.dealer); this.stats.positionsChecked++;
        this.check(a.sbSeat === t.sb, 'small-blind', 'small blind on seat ' + t.sb + ', position service says ' + a.sbSeat);
        this.check(a.bbSeat === t.bb, 'big-blind', 'big blind on seat ' + t.bb + ', position service says ' + a.bbSeat);
        this.check(a.positionOf[t.bb] === 'BB', 'big-blind', 'the big-blind seat is not labelled BB');
        this.check(Object.keys(a.positionOf).length === dealt.length, 'positions', 'positions assigned to ' + Object.keys(a.positionOf).length + ' of ' + dealt.length + ' dealt-in players');
      } catch (e) { this.problem('positions', e.message); this.assignment = null; }
      if (this.tour) this._checkLevel(t);
      this._pre = pre;
      // forced bets and the first player to act (independent rules engine)
      try {
        const ante = this.anteType === 'none' ? 0 : this.blinds.ante;
        const L = this.ledger = new LG.HandLedger({ seats: n, button: t.dealer, stacks: pre, sb: this.blinds.sb, bb: this.blinds.bb, ante, ...(this.anteType === 'big-blind' ? { anteType: 'big-blind' } : {}), sittingOut: [...this._out], straddle: this.straddle || undefined, rake: this.rake || undefined });
        if (this.tour && this.anteType === 'big-blind' && ante > 0) { this.stats.bbAnteHands++; this.stats.deadAnteChips += L.deadAnte; if (L.deadAnte < ante) this.stats.bbAnteShort++;
          this.check(t.bbAnteSeat === L.bbSeat && t.bbAntePaid === L.deadAnte, 'big-blind-ante', 'simulator big-blind ante ' + t.bbAntePaid + ' by seat ' + t.bbAnteSeat + ', rules engine ' + L.deadAnte + ' by seat ' + L.bbSeat); }
        if (this.cash) {
          this.check((t.straddleSeat === undefined ? -1 : t.straddleSeat) === L.straddleSeat, 'straddle', 'simulator straddle seat ' + t.straddleSeat + ', rules engine ' + L.straddleSeat);
          if (L.straddleSeat >= 0) { this.stats.straddles++; if (this.assignment) try { this.assignment = PM.straddleOrder(this.assignment, L.straddleSeat); } catch (e) { this.problem('straddle', e.message); } }
          else if (this.straddle && dealt.length >= 4) this.stats.straddleSkippedShort++;
        }
        this.check(L.sbSeat === t.sb && L.bbSeat === t.bb, 'blinds', 'blinds on ' + t.sb + '/' + t.bb + ', rules engine says ' + L.sbSeat + '/' + L.bbSeat);
        L.p.forEach((q, i) => this.check(q.total === t.players[i].total + 0 || t.status !== 'playing', 'forced-bets', 'seat ' + i + ' posted ' + t.players[i].total + ', rules engine says ' + q.total));
        if (this.assignment && t.status === 'playing' && L.status === 'betting') {
          const first = this.assignment.preflopOrder.find((s) => L.p[s].stack > 0 && L.p[s].needs);
          this.check(first === L.actor, 'action-order', 'first to act preflop: position order says ' + first + ', rules engine ' + L.actor);
        }
        this._allIn = L.p.some((q) => q.inHand && q.stack === 0);
      } catch (e) { this.problem('ledger', 'rules engine refused the hand start: ' + e.message); this.ledger = null; }
      this._sync(t);
    }

    /** Call right after a successful Table.execute(); act = { seat, type, amount } exactly as requested (amount = raise TO). */
    afterAction(t, act) {
      this.stats.actions++;
      const L = this.ledger; if (!L) return;
      try { this._deal(t); L.apply({ seat: act.seat, type: act.type, amount: act.amount }); }
      catch (e) { this.problem('action', 'rules engine refused ' + act.type + ' by seat ' + act.seat + ': ' + e.message); this.ledger = null; return; }
      if (L.p[act.seat].stack === 0 && !L.p[act.seat].folded) this._allIn = true;
      if (this.cash && act.seat === L.straddleSeat && L.street === 0 && L.history.filter((h) => h.street === 'preflop' && h.type === 'raise').length === (act.type === 'raise' ? 1 : 0)) this.stats.straddleOptionsUsed++;
      this._sync(t);
    }

    /** Deal the ledger the board cards the simulator has shown and the ledger has not seen yet (street by street). */
    _deal(t) {
      const L = this.ledger; if (!L) return;
      while (L.status === 'awaiting-board' && t.board.length > L.board.length) {
        const need = L.street === 0 ? 3 : 1; L.dealBoard(t.board.slice(L.board.length, L.board.length + need));
        if (L.status === 'betting' && this.assignment) {
          this.stats.streetsChecked++;
          const first = this.assignment.postflopOrder.find((s) => L.p[s].needs);
          this.check(first === L.actor, 'action-order', 'first to act on ' + ['preflop', 'flop', 'turn', 'river'][L.street] + ': position order says ' + first + ', rules engine ' + L.actor);
        }
      }
    }

    /** Compare the simulator with the rules engine after every change; settle at the end of the hand. */
    _sync(t) {
      const L = this.ledger; if (!L) return;
      try { this._deal(t); } catch (e) { this.problem('board', e.message); this.ledger = null; return; }
      if (t.status === 'playing') {
        this.check(L.status === 'betting', 'state', 'simulator waits for an action, rules engine is ' + L.status);
        this.check(L.street === STREET_INDEX[t.street], 'street', 'simulator on ' + t.street + ', rules engine on street ' + L.street);
        this.check(t.actor === L.actor, 'action-order', 'simulator asks seat ' + t.actor + ', rules engine seat ' + L.actor);
        this.check(t.pot() === L.pot, 'pot', 'pot ' + t.pot() + ' != rules engine ' + L.pot);
        const a = t.legal(), b = L.legal();
        if (a && b) {
          this.check(a.toCall === b.toCall && a.callAmount === b.callAmount && a.canCheck === b.canCheck, 'legal-actions', 'to call ' + a.toCall + '/' + a.callAmount + ' vs ' + b.toCall + '/' + b.callAmount);
          this.check(a.canRaise === b.canRaise, 'legal-actions', 'raise ' + (a.canRaise ? 'offered' : 'not offered') + ' vs rules engine ' + (b.canRaise ? 'offered' : 'not offered'));
          if (a.canRaise && b.canRaise) this.check(a.maxRaiseTo === b.maxRaiseTo && Math.min(a.minRaiseTo, a.maxRaiseTo) === b.minRaiseTo, 'legal-actions', 'raise range ' + a.minRaiseTo + '..' + a.maxRaiseTo + ' vs ' + b.minRaiseTo + '..' + b.maxRaiseTo);
        } else this.check(!a === !b, 'legal-actions', 'legal actions ' + (a ? 'present' : 'missing') + ' in the simulator, ' + (b ? 'present' : 'missing') + ' in the rules engine');
        return;
      }
      if (t.status === 'complete') this._settle(t);
    }

    _settle(t) {
      const L = this.ledger; this.ledger = null; if (!L) return;
      const n = t.players.length, end = t.players.map((p) => p.stack);
      let aw;
      try {
        if (L.live.length === 1) { this.stats.foldOuts++; aw = L.showdown({}); }
        else {
          if (L.board.length < 5) this.problem('board', 'hand ended without a complete board');
          const { pots } = L.pots(); if (pots.length > 1) { this.stats.sidePotHands++; this.stats.maxSidePots = Math.max(this.stats.maxSidePots, pots.length); }
          const hole = {}; L.participants.forEach((i) => { hole[i] = t.players[i].cards; });
          aw = L.showdown(hole, { perLevelOddChips: !this.cash }); this.stats.showdowns++;
          if (aw.filter((x, i) => x > 0 && !(L.pots().refunds.some((r) => r.seat === i))).length > 1 && pots.length === 1) { this.stats.splitPots++; if (pots[0].amount % aw.filter((x) => x > 0).length) this.stats.oddChipSplits++; }
          if (L.participants.filter((i) => L.p[i].stack === 0 && !L.p[i].folded).length >= 2) this.stats.multiwayAllIns++;
        }
      } catch (e) { this.problem('showdown', e.message); return; }
      this.check(aw.every((x, i) => x === t.awards[i]), 'awards', 'simulator awarded [' + t.awards.join(',') + '], rules engine [' + aw.join(',') + ']');
      const settle = L.checkSettlement(end); this.check(settle.ok, 'settlement', settle.reasons.join('; '));
      if (this.cash) {
        const rk = L.rake || L.rakeDue(), lr = t.lastRake || { total: 0, perPot: [] };
        this.check(lr.total === rk.total, 'rake', 'simulator raked ' + lr.total + ', rules engine ' + rk.total + ' (' + rk.reason + ', rakeable ' + rk.rakeable + ')');
        this.check(lr.total === 0 || (lr.perPot.length === rk.perPot.length && lr.perPot.every((x, k) => x === rk.perPot[k])), 'rake', 'rake per pot [' + lr.perPot.join(',') + '] vs rules engine [' + rk.perPot.join(',') + ']');
        if (this.rake) { const cap = rk.cap; this.check(!(cap > 0) || rk.total <= cap, 'rake', 'rake ' + rk.total + ' above the cap ' + cap); }
        this.rakeTotal += rk.total; this.bankroll -= rk.total; this.stats.rakeChips += rk.total;
        if (rk.total) { this.stats.rakedHands++; if (rk.perPot.length > 1) this.stats.rakedSidePotHands++; }
        if (rk.reason === 'no-flop-no-drop') this.stats.noFlopNoDrop++;
        if (this.rake && rk.reason === 'raked' && rk.cap > 0 && Math.floor(rk.rakeable * Math.round(this.rake.percent * 100) / 10000) > rk.cap) this.stats.rakeCapped++;
        this.check(t.rakeTotal === this.rakeTotal, 'rake', 'simulator rake total ' + t.rakeTotal + ', audit ' + this.rakeTotal);
      }
      this.check(end.reduce((a, b) => a + b, 0) === this.bankroll, 'chip-conservation', 'chips after the hand ' + end.reduce((a, b) => a + b, 0) + ' != ' + this.bankroll);
      if (this._allIn) { this._allIn = false; this.stats.allInHands++; }
      const goneNow = [];
      if (!this.cash) for (let i = 0; i < n; i++) if (end[i] === 0 && L.p[i].inHand && !this.eliminated.has(i)) { this.eliminated.add(i); this.stats.eliminations++; goneNow.push(i); }
      if (this.tour) this._places(t, goneNow, end);
      this.prevEnd = end;
    }

    _tournamentComplete(t) {
      if (this.finished) return; this.finished = true; this.stats.tournamentsCompleted++;
      const end = t.players.map((p) => p.stack), funded = end.filter((s) => s > 0);
      if (this.tour && funded.length === 1 && !this.tour.places.some((p) => p.place === 1)) this.tour.places.push({ seat: end.findIndex((x) => x > 0), place: 1, tied: [], button: t.dealer });
      this.check(funded.length === 1, 'tournament-end', 'the tournament ended with ' + funded.length + ' players holding chips');
      this.check(end.reduce((a, b) => a + b, 0) === this.bankroll, 'chip-conservation', 'final chips ' + end.reduce((a, b) => a + b, 0) + ' != ' + this.bankroll);
      this.check(this.eliminated.size === end.filter((s) => s === 0).length - this.emptyAtStart(), 'eliminations', 'eliminated ' + this.eliminated.size + ' players, ' + end.filter((s) => s === 0).length + ' seats without chips (' + this.emptyAtStart() + ' empty from the start)');
      this.check(!!t.tournamentComplete, 'tournament-end', 'the simulator did not report the tournament complete');
      if (this.tour) this._checkResult(end);
    }

    // ---------------------------------------------------------------- 0.37.0 M5: levels, breaks, places and prizes (own computation)
    _checkLevel(t) {
      const T = this.tour, S = T.structure, last = S.levels.length - 1, clock = t.clockAtHandStart;
      let k = T.level;
      if (S.progression === 'time') {
        if (!Number.isFinite(clock)) { this.problem('blind-level', 'the hand has no tournament clock time'); return; }
        // walk the schedule: level seconds, then the break after it (if any); the last level never ends
        let at = 0; k = last;
        for (let j = 0; j < S.levels.length; j++) {
          if (j === last) { k = last; break; }
          const end = at + S.levels[j].seconds * 1000; if (clock < end) { k = j; break; } at = end;
          const b = (S.breaks || []).find((x) => x.afterLevel === j + 1);
          if (b) { if (clock < at + b.seconds * 1000) { this.problem('break', 'hand started at ' + clock + ' ms, during the break after level ' + (j + 1) + ' (' + at + '..' + (at + b.seconds * 1000) + ' ms)'); k = j; break; } at += b.seconds * 1000; this.stats.breaksChecked += T.breaksSeen.has(j + 1) ? 0 : 1; T.breaksSeen.add(j + 1); }
        }
        this.check(k >= T.level, 'blind-level', 'the level went back from ' + (T.level + 1) + ' to ' + (k + 1));
      } else if (S.progression === 'hands') {
        if (k < last && T.handsInLevel >= S.levels[k].hands) {
          const b = (S.breaks || []).find((x) => x.afterLevel === k + 1);
          if (b) { this.stats.breaksChecked++; this.check(Number.isFinite(clock) && clock >= T.lastEnd + b.seconds * 1000, 'break', 'hand started at ' + clock + ' ms, before the ' + b.seconds + ' s break after level ' + (k + 1) + ' ended (' + (T.lastEnd + b.seconds * 1000) + ' ms)'); }
          k++; T.handsInLevel = 0;
        }
      } else k = 0;
      if (k !== T.level) { this.stats.levelChanges++; T.level = k; if (S.progression === 'time') T.handsInLevel = 0; }
      T.handsInLevel++; this.stats.levelsChecked++; this.stats.maxLevel = Math.max(this.stats.maxLevel, k + 1);
      const l = S.levels[k], want = { sb: l.small, bb: l.big, ante: S.anteType === 'none' ? 0 : l.ante };
      this.check(t.blinds.sb === want.sb && t.blinds.bb === want.bb && t.blinds.ante === want.ante, 'blind-level', 'stakes ' + t.blinds.sb + '/' + t.blinds.bb + ' ante ' + t.blinds.ante + ', level ' + (k + 1) + ' of the structure is ' + want.sb + '/' + want.bb + ' ante ' + want.ante);
      this.check(!t.anteType || t.anteType === S.anteType, 'ante-type', 'simulator ante type ' + t.anteType + ', structure ' + S.anteType);
      this.blinds = want;   // the rules engine plays the CONFIGURED level, not the simulator's stakes
    }
    _places(t, gone, end) {
      const T = this.tour; if (Number.isFinite(t.clockAtHandEnd)) T.lastEnd = t.clockAtHandEnd;
      if (!gone.length) { if (end.filter((x) => x > 0).length === 1 && !T.places.some((p) => p.place === 1)) T.places.push({ seat: end.findIndex((x) => x > 0), place: 1, tied: [], button: t.dealer }); return; }
      const pre = this._pre, startedWith = pre.filter((x) => x > 0).length, n = t.players.length, rel = (s) => (s - t.dealer - 1 + n) % n;
      const g = gone.slice().sort((a, b) => pre[b] - pre[a] || rel(a) - rel(b)); if (g.length > 1) this.stats.simultaneousEliminations++;
      let place = startedWith - g.length + 1;
      for (let k = 0; k < g.length;) { let j = k; while (j + 1 < g.length && pre[g[j + 1]] === pre[g[k]]) j++; const grp = g.slice(k, j + 1); if (grp.length > 1) this.stats.tiedPlaces++; grp.forEach((s) => T.places.push({ seat: s, place, tied: grp.length > 1 ? grp.slice() : [], button: t.dealer })); place += grp.length; k = j + 1; }
      if (end.filter((x) => x > 0).length === 1) T.places.push({ seat: end.findIndex((x) => x > 0), place: 1, tied: [], button: t.dealer });
    }
    /** The prize of every place group (own computation from the payout structure; integer units). */
    _prizes() {
      const P = this.tour.payouts; if (!P) return null;
      const amt = P.places.map((bp) => Math.floor(P.prizePool * bp / 10000)); for (let k = 0, left = P.prizePool - amt.reduce((a, b) => a + b, 0); left > 0; k = (k + 1) % amt.length, left--) amt[k]++;
      const out = new Map(), n = this.seats;
      for (const f of this.tour.places) {
        if (out.has(f.seat)) continue; const of = (pl) => (pl <= amt.length ? amt[pl - 1] : 0);
        if (!f.tied.length) { out.set(f.seat, of(f.place)); continue; }
        const grp = f.tied.slice().sort((a, b) => ((a - f.button - 1 + n) % n) - ((b - f.button - 1 + n) % n)); let tot = 0; grp.forEach((_, j) => { tot += of(f.place + j); });
        grp.forEach((s, j) => out.set(s, Math.floor(tot / grp.length) + (j < tot % grp.length ? 1 : 0)));
      }
      return out;
    }
    _checkResult(end) {
      const T = this.tour, mine = T.places;
      this.check(mine.filter((p) => p.place === 1).length === 1, 'places', 'the audit found ' + mine.filter((p) => p.place === 1).length + ' winners');
      if (T.finishers) {
        const theirs = T.finishers(); this.stats.placesChecked++;
        const key = (a) => a.map((f) => f.seat + ':' + f.place + ':' + (f.tied || f.tiedWith || []).slice().sort().join('+')).sort().join(',');
        this.check(key(mine) === key(theirs), 'places', 'finishing places ' + key(theirs) + ', audit ' + key(mine));
      }
      const pr = this._prizes();
      if (pr && T.prizes) {
        const theirs = T.prizes(); this.stats.prizesChecked++;
        const sum = [...pr.values()].reduce((a, b) => a + b, 0);
        this.check(sum === T.payouts.prizePool || mine.length < T.payouts.places.length, 'prizes', 'the audit pays ' + sum + ' of ' + T.payouts.prizePool);
        for (const [s, v] of pr) this.check((theirs.get(s) || 0) === v, 'prizes', 'seat ' + s + ' gets ' + (theirs.get(s) || 0) + ', audit ' + v);
        for (const [s, v] of theirs) this.check(pr.has(s) || v === 0, 'prizes', 'seat ' + s + ' gets ' + v + ' but did not finish in the audit');
      }
    }
    /** After a saved tournament is loaded: continue from the saved position (the hands before the save were audited when they were played). */
    resumeFrom(st) {
      this.hand = st.hand; this.prevEnd = st.stacks.slice(); this.prevDealer = st.hand > 0 ? st.dealer : null; this.bankroll = st.stacks.reduce((a, b) => a + b, 0);
      this.eliminated = new Set(st.eliminated); this.stats.resumed = (this.stats.resumed || 0) + 1;
      if (this.tour) { this.tour.level = st.levelIndex; this.tour.handsInLevel = st.handsInLevel; this.tour.lastEnd = st.lastHandEndClock || 0; this.tour.places = (st.finishers || []).map((f) => ({ seat: f.seat, place: f.place, tied: (f.tiedWith || []).slice(), button: f.button })); }
    }
    emptyAtStart() { return this._empty || 0; }
    /** Seats that are empty from the first hand (configured empty seats, not eliminations). */
    setEmptySeats(list) { this._empty = list.length; }

    /** Position labels of the current hand by seat (null for a seat not dealt in), for the display. */
    positions() { const a = this.assignment; if (!a) return null; return Array.from({ length: this.seats }, (_, i) => a.positionOf[i] || null); }
    summary() { return { ok: this.ok, problems: this.problemCount, firstProblems: this.problems.slice(0, 20), stats: JSON.parse(JSON.stringify(this.stats)), eliminatedSeats: [...this.eliminated].sort((a, b) => a - b), ...(this.cash ? { cash: true, rakeTotal: this.rakeTotal, chipsOnTable: this.bankroll } : {}) }; }
  }

  /** Attach an audit to an engine Table (wraps startHand and execute; the table's behaviour is unchanged). Returns the audit. */
  function attach(t, o = {}) {
    const audit = new TableAudit({ seats: t.players.length, blinds: t.blinds, label: o.label, maxProblems: o.maxProblems, cash: o.cash, straddle: o.straddle, rake: o.rake, anteType: o.anteType || t.anteType, tournament: o.tournament });
    if (o.emptySeats) audit.setEmptySeats(o.emptySeats);
    const start = t.startHand.bind(t), exec = t.execute.bind(t);
    if (o.cash) {
      t.startHand = function () { const dealerBefore = t.dealer, before = t.players.map((p) => p.stack), out = t.seatState.map((x, i) => (x !== 'seated' ? i : -1)).filter((i) => i >= 0); const r = start(); try { audit.afterStart(t, r, before, dealerBefore, out); } catch (e) { audit.problem('audit', e.message); } return r; };
      t.execute = function (r, now) { const act = { seat: t.actor, type: r.type, amount: r.amount }; exec(r, now); try { audit.afterAction(t, act); } catch (e) { audit.problem('audit', e.message); } };
      t.audit = audit; return audit;
    }
    t.startHand = function () { const dealerBefore = t.dealer, before = t.persistentStacks && t.hand > 0 ? t.players.map((p) => p.stack) : (t.nextStacks ? t.nextStacks.slice() : t.players.map(() => 2500)); const r = start(); try { audit.afterStart(t, r, before, dealerBefore); } catch (e) { audit.problem('audit', e.message); } return r; };
    t.execute = function (r, now) { const act = { seat: t.actor, type: r.type, amount: r.amount }; exec(r, now); try { audit.afterAction(t, act); } catch (e) { audit.problem('audit', e.message); } };
    t.audit = audit; return audit;
  }

  return { TableAudit, attach };
});
