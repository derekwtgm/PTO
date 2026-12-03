/* EightMax Test Workbench 0.37.0 Milestone 1: the position-mapping service - relative poker positions from PHYSICAL seats.
 *
 * A seat id is physical and stable for a whole hand (seat 3 is seat 3). A position (UTG, ..., BTN, SB, BB) is RELATIVE: it is derived for
 * each hand from the dealer seat and the seats DEALT IN (occupied, with chips, not sitting out; empty seats and eliminated tournament
 * players are skipped). Nothing here assumes eight seats; the table capacity comes from the game format (game-format.js).
 *
 * Rules (the bundled simulator's, hand-ledger.js, which is differentially tested against this module):
 *   - moving button: the button rests only on a dealt-in seat and moves to the next dealt-in seat for the next hand;
 *   - three or more dealt in: SB = first dealt-in seat after the button, BB = next dealt-in seat after the SB;
 *   - heads-up (two dealt in): the BUTTON posts the small blind and acts FIRST preflop; the other player is the BB and acts first after
 *     the flop;
 *   - preflop order: first dealt-in seat after the BB, around the table, ending with the BB;
 *   - postflop order: first dealt-in seat after the button (the SB when it is still in), ending with the button;
 *   - who actually acts on a street is that order without folded and all-in players (actingOrder).
 *
 * Display labels (Workbench terms) by the number of players dealt in, listed in preflop order (first to act ... big blind):
 *   8: UTG  UTG+1  MP  HJ  CO  BTN  SB  BB        (eight-max reference)
 *   7: UTG  UTG+1  HJ  CO  BTN  SB  BB
 *   6: UTG  HJ  CO  BTN  SB  BB                    (six-max reference)
 *   5: UTG  CO  BTN  SB  BB
 *   4: UTG  BTN  SB  BB
 *   3: BTN  SB  BB
 *   2: BTN/SB  BB                                  (heads-up: the button is the small blind)
 * The labels depend on the players dealt in, not on the table capacity: a six-max table and an eight-max table with six players dealt in
 * use the same six labels. Short-handed lists 2-7 are the Workbench's existing convention (capture-ui.js since 0.27), unchanged.
 * The big blind is never omitted. Engine terminology is mapped explicitly (ENGINE_LABELS), never assumed equal.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WorkbenchPositions = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const isInt = Number.isSafeInteger;
  class PositionError extends Error { constructor(code, message) { super(message); this.name = 'PositionError'; this.code = code; } }
  const fail = (code, m) => { throw new PositionError(code, m); };

  const MAX_SUPPORTED_SEATS = 8;   // the largest table any registered format uses; raising it needs a label list below and tests
  const LABELS = Object.freeze({
    2: Object.freeze(['BTN/SB', 'BB']),
    3: Object.freeze(['BTN', 'SB', 'BB']),
    4: Object.freeze(['UTG', 'BTN', 'SB', 'BB']),
    5: Object.freeze(['UTG', 'CO', 'BTN', 'SB', 'BB']),
    6: Object.freeze(['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB']),
    7: Object.freeze(['UTG', 'UTG+1', 'HJ', 'CO', 'BTN', 'SB', 'BB']),
    8: Object.freeze(['UTG', 'UTG+1', 'MP', 'HJ', 'CO', 'BTN', 'SB', 'BB']),
  });
  const SIX_MAX_REFERENCE = LABELS[6];
  const EIGHT_MAX_REFERENCE = LABELS[8];

  /**
   * Engine terminology, mapped explicitly. Keys are engine identifiers; values map each engine label to the Workbench label for the same
   * relative position. 'eightmax-5.1-study-index': the embedded 5.1 study numbers seats UTG = 0 ... BB = n - 1 (solver-tree.js).
   * 'eightmax-5.24': the labels found by inspecting EightMax 5.24 (EightMax-5.24-Workbench-Compatibility-Report.md); the module also
   * accepts a label list supplied by an adapter at run time and checks it position by position (mapEngineLabels).
   */
  const ENGINE_LABELS = Object.freeze({
    // EightMax 5.24 source/web/lib_pushfold.js POSITION_NAMES (5.22 onward; build 78d3759b04b55a3b), preflop order, seat 0 first to act.
    // Six and eight players agree with the Workbench; 2, 4, 5 and 7 players use DIFFERENT names for the same relative positions
    // (e.g. five players: engine HJ = Workbench UTG; heads-up: engine SB = Workbench BTN/SB). The mapping is by relative position.
    'eightmax-5.24': Object.freeze({
      2: Object.freeze(['SB', 'BB']),
      3: Object.freeze(['BTN', 'SB', 'BB']),
      4: Object.freeze(['CO', 'BTN', 'SB', 'BB']),
      5: Object.freeze(['HJ', 'CO', 'BTN', 'SB', 'BB']),
      6: Object.freeze(['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB']),
      7: Object.freeze(['UTG+1', 'MP', 'HJ', 'CO', 'BTN', 'SB', 'BB']),
      8: Object.freeze(['UTG', 'UTG+1', 'MP', 'HJ', 'CO', 'BTN', 'SB', 'BB']),
    }),
  });

  /** Dealt-in seats from a seat list: entries { seatId, status } (seat-model statuses) or { occupied, stack, sittingOut } (game-format). */
  function dealtInSeats(seats) {
    if (!Array.isArray(seats) || seats.length < 2 || seats.length > MAX_SUPPORTED_SEATS) fail('invalid-seat-list', 'A table has 2 to ' + MAX_SUPPORTED_SEATS + ' seats; got ' + (Array.isArray(seats) ? seats.length : 'none'));
    const out = [];
    seats.forEach((s, i) => {
      if (!s || (s.seatId !== undefined && s.seatId !== i)) fail('invalid-seat-list', 'Seat entry ' + i + ' is missing or out of order');
      const st = s.status;
      const dealt = st !== undefined ? ['active', 'folded', 'all-in'].includes(st) : (s.occupied === true && !s.sittingOut && s.stack > 0);
      if (st !== undefined && !['active', 'folded', 'all-in', 'empty', 'sitting-out', 'eliminated'].includes(st)) fail('invalid-seat-status', 'Seat ' + i + ' has an unknown status "' + st + '"');
      if (dealt) out.push(i);
    });
    return out;
  }

  const nextIn = (list, n, from) => { for (let k = 1; k <= n; k++) { const j = (from + k) % n; if (list.includes(j)) return j; } return -1; };

  /** Labels for N players dealt in, in preflop order. */
  function labelsFor(players) {
    if (!isInt(players) || !LABELS[players]) fail('invalid-player-count', 'Positions are defined for 2 to ' + MAX_SUPPORTED_SEATS + ' players dealt in; got ' + players);
    return LABELS[players].slice();
  }

  /**
   * Assign positions for one hand. seats: the table's seat list (length = table capacity); dealerSeat: the button.
   * Returns { maxSeats, dealtIn, button, sbSeat, bbSeat, headsUp, preflopOrder, postflopOrder, positionOf: {seat: label}, seatOf: {label: seat} }.
   */
  function assign(seats, dealerSeat) {
    const n = Array.isArray(seats) ? seats.length : 0;
    const dealt = dealtInSeats(seats);
    if (dealt.length < 2) fail('invalid-player-count', 'At least two players must be dealt in; found ' + dealt.length);
    if (!isInt(dealerSeat) || dealerSeat < 0 || dealerSeat >= n) fail('invalid-dealer', 'Dealer seat ' + dealerSeat + ' is outside 0..' + (n - 1));
    if (!dealt.includes(dealerSeat)) fail('invalid-dealer', 'The dealer button is on seat ' + dealerSeat + ', which is not dealt in');
    const headsUp = dealt.length === 2;
    const sbSeat = headsUp ? dealerSeat : nextIn(dealt, n, dealerSeat);
    const bbSeat = nextIn(dealt, n, sbSeat);
    const preflopOrder = [], postflopOrder = [];
    for (let k = 1, s = bbSeat; k <= dealt.length; k++) { s = nextIn(dealt, n, s); preflopOrder.push(s); }
    for (let k = 1, s = dealerSeat; k <= dealt.length; k++) { s = nextIn(dealt, n, s); postflopOrder.push(s); }
    const labels = labelsFor(dealt.length), positionOf = {}, seatOf = {};
    preflopOrder.forEach((s, i) => { positionOf[s] = labels[i]; seatOf[labels[i]] = s; });
    // invariants (a failure here is a defect in this module, never a user error)
    if (positionOf[bbSeat] !== 'BB') fail('internal', 'Big blind label not on the big-blind seat');
    if (preflopOrder[preflopOrder.length - 1] !== bbSeat) fail('internal', 'The big blind must close the preflop order');
    if (postflopOrder[postflopOrder.length - 1] !== dealerSeat) fail('internal', 'The button must close the postflop order');
    return { maxSeats: n, dealtIn: dealt, button: dealerSeat, sbSeat, bbSeat, headsUp, preflopOrder, postflopOrder, positionOf, seatOf };
  }

  /**
   * 0.37.0 Milestone 3 - the single live UTG straddle (cash games). The straddler is the first player in the preflop order (the seat after the
   * big blind), allowed only with four or more players dealt in. With a straddle the preflop order starts with the NEXT player and ends with the
   * straddler (who has the last option); postflop order is unchanged. Returns a copy of the assignment with preflopOrder replaced and
   * straddleSeat set. Position LABELS are unchanged (the straddler is still UTG).
   */
  function straddleOrder(assignment, straddleSeat) {
    if (!assignment || !Array.isArray(assignment.preflopOrder)) fail('invalid-assignment', 'A position assignment is required');
    if (assignment.dealtIn.length < 4) fail('unsupported-straddle', 'A straddle needs at least four players dealt in; found ' + assignment.dealtIn.length);
    if (straddleSeat !== assignment.preflopOrder[0]) fail('unsupported-straddle', 'Only a live UTG straddle is supported: the straddler must be seat ' + assignment.preflopOrder[0] + ' (first after the big blind), not ' + straddleSeat);
    const pre = assignment.preflopOrder.slice(1).concat([straddleSeat]);
    return { ...assignment, preflopOrder: pre, straddleSeat };
  }

  /** The seats that still act on a street: the street's order without folded and all-in players. statusOf(seat) -> seat-model status. */
  function actingOrder(assignment, street, statusOf) {
    const order = street === 'preflop' ? assignment.preflopOrder : assignment.postflopOrder;
    if (!['preflop', 'flop', 'turn', 'river'].includes(street)) fail('invalid-street', 'Unknown street "' + street + '"');
    return order.filter((s) => statusOf(s) === 'active');
  }

  /** The button of the next hand (moving button): the next seat after the current button that is dealt in for the NEXT hand. */
  function nextDealer(nextSeats, currentDealer) {
    const n = nextSeats.length, dealt = dealtInSeats(nextSeats);
    if (dealt.length < 2) fail('invalid-player-count', 'The next hand needs two players dealt in; found ' + dealt.length);
    if (!isInt(currentDealer) || currentDealer < 0 || currentDealer >= n) fail('invalid-dealer', 'Dealer seat ' + currentDealer + ' is outside 0..' + (n - 1));
    return nextIn(dealt, n, currentDealer);
  }

  /** Map an engine's position labels (in preflop order, as the engine lists them) to Workbench labels for N players. Refuses any mismatch. */
  function mapEngineLabels(engineId, players, engineLabels) {
    const ours = labelsFor(players);
    const theirs = engineLabels || (ENGINE_LABELS[engineId] && ENGINE_LABELS[engineId][players]);
    if (!theirs) fail('unmapped-engine-positions', 'No position mapping is known for engine ' + engineId + ' with ' + players + ' players');
    if (!Array.isArray(theirs) || theirs.length !== players) fail('unmapped-engine-positions', 'Engine ' + engineId + ' lists ' + (Array.isArray(theirs) ? theirs.length : 'no') + ' positions for ' + players + ' players');
    if (theirs[theirs.length - 1] !== 'BB') fail('unmapped-engine-positions', 'Engine ' + engineId + ' does not end its order with the big blind');
    if (new Set(theirs).size !== theirs.length) fail('unmapped-engine-positions', 'Engine ' + engineId + ' repeats a position label for ' + players + ' players');
    const toWorkbench = {}, toEngine = {}; theirs.forEach((label, i) => { toWorkbench[label] = ours[i]; toEngine[ours[i]] = label; });
    return { engineId, players, toWorkbench, toEngine, differs: theirs.some((l, i) => l !== ours[i]) };
  }

  /** Embedded EightMax 5.1 study seat (UTG = 0 ... BB = n - 1) for a physical seat, from an assignment. */
  function legacyStudySeat(assignment, seat) { const i = assignment.preflopOrder.indexOf(seat); if (i < 0) fail('invalid-seat', 'Seat ' + seat + ' is not dealt in'); return i; }

  return { MAX_SUPPORTED_SEATS, LABELS, SIX_MAX_REFERENCE, EIGHT_MAX_REFERENCE, ENGINE_LABELS, PositionError, dealtInSeats, labelsFor, assign, actingOrder, nextDealer, straddleOrder, mapEngineLabels, legacyStudySeat };
});
