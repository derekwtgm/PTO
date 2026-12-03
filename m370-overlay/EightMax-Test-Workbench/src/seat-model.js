/* EightMax Test Workbench 0.37.0 Milestone 1: dynamic seat management.
 *
 * A table has as many seats as its game format says (maxSeats; game-format.js). Each seat has a stable id (its physical index, 0-based)
 * and exactly one status:
 *   empty        nobody sits there (a six-max table has six seats, never eight with two "eliminated" players)
 *   active       dealt in, still contesting the hand, chips behind
 *   folded       dealt in, folded in THIS hand
 *   all-in       dealt in, contesting, no chips behind
 *   sitting-out  occupied with chips, not dealt in
 *   eliminated   a tournament player who lost every chip (seat keeps its id; never in a cash game)
 * Capacity, occupied seats, players dealt in and the contesting players are separate facts (summary()).
 * Contradictions (an empty seat with chips, an eliminated player with chips, an all-in player with chips, a folded or eliminated player
 * acting, a seat id out of order) are refused with a code and a message, never repaired.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WorkbenchSeats = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const isInt = Number.isSafeInteger;
  const STATUS = Object.freeze({ EMPTY: 'empty', ACTIVE: 'active', FOLDED: 'folded', ALL_IN: 'all-in', SITTING_OUT: 'sitting-out', ELIMINATED: 'eliminated' });
  const STATUSES = Object.freeze(Object.values(STATUS));
  const DEALT_IN = Object.freeze([STATUS.ACTIVE, STATUS.FOLDED, STATUS.ALL_IN]);
  class SeatError extends Error { constructor(code, message, seat) { super(message); this.name = 'SeatError'; this.code = code; if (seat !== undefined) this.seat = seat; } }

  /**
   * Check one seat list. ctx: { maxSeats, classification ('tournament' | 'cash'), phase ('hand' | 'between-hands') }.
   * Returns a list of { code, seat, message } (empty = consistent).
   */
  function problems(seats, ctx) {
    const out = [], bad = (code, seat, message) => out.push({ code, seat, message });
    const n = ctx && ctx.maxSeats;
    if (!isInt(n) || n < 2) { bad('invalid-capacity', -1, 'The table capacity (maxSeats) must come from the game format'); return out; }
    if (!Array.isArray(seats)) { bad('invalid-seat-list', -1, 'The seat list is missing'); return out; }
    if (seats.length !== n) bad('incorrect-seat-count', -1, 'The table has ' + n + ' seats but the seat list has ' + seats.length + ' entries');
    const ids = new Set();
    seats.forEach((s, i) => {
      if (!s || typeof s !== 'object') { bad('invalid-seat', i, 'Seat entry ' + i + ' is not an object'); return; }
      if (!isInt(s.seatId) || s.seatId < 0 || s.seatId >= n) bad('invalid-seat-id', i, 'Seat id ' + s.seatId + ' is outside 0..' + (n - 1));
      else if (ids.has(s.seatId)) bad('duplicate-seat-id', i, 'Seat id ' + s.seatId + ' appears more than once');
      else if (s.seatId !== i) bad('seat-order', i, 'Seat entry ' + i + ' carries seat id ' + s.seatId + ' (seats are listed in seat order)');
      ids.add(s.seatId);
      if (!STATUSES.includes(s.status)) { bad('invalid-seat-status', i, 'Seat ' + i + ' has an unknown status "' + s.status + '"'); return; }
      if (!isInt(s.stack) || s.stack < 0) { bad('negative-stack', i, 'Seat ' + i + ': stack ' + s.stack + ' is not a whole number of chips, zero or more'); return; }
      switch (s.status) {
        case STATUS.EMPTY: if (s.stack !== 0) bad('contradictory-seat-status', i, 'Seat ' + i + ' is empty but holds ' + s.stack + ' chips'); break;
        case STATUS.ELIMINATED:
          if (ctx.classification !== 'tournament') bad('contradictory-seat-status', i, 'Seat ' + i + ' is eliminated, but only tournament players are eliminated');
          if (s.stack !== 0) bad('contradictory-seat-status', i, 'Seat ' + i + ' is eliminated but holds ' + s.stack + ' chips'); break;
        case STATUS.SITTING_OUT: if (s.stack === 0) bad('contradictory-seat-status', i, 'Seat ' + i + ' is sitting out with no chips (' + (ctx.classification === 'tournament' ? 'eliminated' : 'empty') + ')'); break;
        case STATUS.ALL_IN: if (s.stack !== 0) bad('contradictory-seat-status', i, 'Seat ' + i + ' is all-in but has ' + s.stack + ' chips behind'); break;
        case STATUS.ACTIVE: if (s.stack === 0) bad('contradictory-seat-status', i, 'Seat ' + i + ' is active with no chips behind (that is all-in)'); break;
        default: break;
      }
      if (ctx.phase === 'between-hands' && (s.status === STATUS.FOLDED || s.status === STATUS.ALL_IN)) bad('stale-hand-status', i, 'Seat ' + i + ' still shows "' + s.status + '" between hands');
    });
    return out;
  }

  /** Throws SeatError on the first problem. */
  function assertSeats(seats, ctx) { const p = problems(seats, ctx); if (p.length) throw new SeatError(p[0].code, p[0].message, p[0].seat); }

  /** Seat list of a new table from a VALID game-format configuration (game-format.js). Statuses as between hands. */
  function fromFormat(cfg) {
    const tour = cfg.classification === 'tournament';
    return cfg.seats.map((s, i) => ({ seatId: i, status: !s.occupied ? STATUS.EMPTY : s.sittingOut ? STATUS.SITTING_OUT : s.stack === 0 ? (tour ? STATUS.ELIMINATED : STATUS.EMPTY) : STATUS.ACTIVE, stack: s.stack }));
  }

  function summary(seats) {
    const of = (st) => seats.filter((s) => st.includes(s.status)).map((s) => s.seatId);
    return { capacity: seats.length, occupied: of([STATUS.ACTIVE, STATUS.FOLDED, STATUS.ALL_IN, STATUS.SITTING_OUT, STATUS.ELIMINATED]), dealtIn: of(DEALT_IN),
      contesting: of([STATUS.ACTIVE, STATUS.ALL_IN]), canAct: of([STATUS.ACTIVE]), folded: of([STATUS.FOLDED]), allIn: of([STATUS.ALL_IN]),
      sittingOut: of([STATUS.SITTING_OUT]), eliminated: of([STATUS.ELIMINATED]), empty: of([STATUS.EMPTY]) };
  }

  /**
   * Seats for the next hand from the settled stacks of the previous one: dealt-in players with chips become active, tournament players
   * with no chips become eliminated, cash players with no chips leave (empty). Sitting-out and empty seats keep their status.
   */
  function settle(prevSeats, settledStacks, ctx) {
    if (!Array.isArray(settledStacks) || settledStacks.length !== prevSeats.length) throw new SeatError('incorrect-seat-count', 'Settled stacks must list every seat (' + prevSeats.length + ')');
    return prevSeats.map((s, i) => {
      const st = settledStacks[i];
      if (!isInt(st) || st < 0) throw new SeatError('negative-stack', 'Settled stack of seat ' + i + ' is invalid (' + st + ')', i);
      if (!DEALT_IN.includes(s.status)) { if (st !== s.stack) throw new SeatError('stack-changed-out-of-hand', 'Seat ' + i + ' was not dealt in but its stack changed (' + s.stack + ' -> ' + st + ')', i); return { seatId: i, status: s.status, stack: st }; }
      if (st > 0) return { seatId: i, status: STATUS.ACTIVE, stack: st };
      return { seatId: i, status: ctx.classification === 'tournament' ? STATUS.ELIMINATED : STATUS.EMPTY, stack: 0 };
    });
  }

  /**
   * Validate the transition between two hands at the same table. prev/next: { handId, dealerSeat, seats } (seats as between hands).
   * Rules: same capacity and seat ids; hand ids strictly increase; eliminated tournament players never return; a tournament never seats a
   * new player mid-event (an empty seat stays empty); stacks of players not dealt in do not change; the button moves to the next
   * dealt-in seat (moving button). Returns a list of problems.
   */
  function transitionProblems(prev, next, ctx, PM) {
    const out = [], bad = (code, seat, message) => out.push({ code, seat, message });
    for (const p of problems(prev.seats, { ...ctx, phase: 'between-hands' })) bad(p.code, p.seat, 'Previous hand: ' + p.message);
    for (const p of problems(next.seats, { ...ctx, phase: 'between-hands' })) bad(p.code, p.seat, 'Next hand: ' + p.message);
    if (out.length) return out;
    if (!isInt(prev.handId) || !isInt(next.handId) || next.handId <= prev.handId) bad('invalid-hand-transition', -1, 'Hand ids must increase (' + prev.handId + ' -> ' + next.handId + ')');
    const tour = ctx.classification === 'tournament';
    for (let i = 0; i < next.seats.length; i++) {
      const a = prev.seats[i], b = next.seats[i];
      if (a.status === STATUS.ELIMINATED && b.status !== STATUS.ELIMINATED) bad('eliminated-player-returned', i, 'Seat ' + i + ' was eliminated and cannot return (' + b.status + ')');
      if (tour && a.status === STATUS.EMPTY && b.status !== STATUS.EMPTY) bad('invalid-hand-transition', i, 'Seat ' + i + ' was empty; a tournament does not seat new players at a running table in this release');
      if (!tour && b.status === STATUS.ELIMINATED) bad('contradictory-seat-status', i, 'Cash-game seat ' + i + ' cannot be eliminated');
    }
    if (PM && !out.length) {
      try { const expected = PM.nextDealer(next.seats, prev.dealerSeat); if (next.dealerSeat !== expected) bad('invalid-dealer', next.dealerSeat, 'The button moved from seat ' + prev.dealerSeat + ' to seat ' + next.dealerSeat + '; the next dealt-in seat is ' + expected + ' (moving button)'); }
      catch (e) { bad(e.code || 'invalid-dealer', -1, e.message); }
    }
    return out;
  }

  return { STATUS, STATUSES, DEALT_IN, SeatError, problems, assertSeats, fromFormat, summary, settle, transitionProblems };
});
