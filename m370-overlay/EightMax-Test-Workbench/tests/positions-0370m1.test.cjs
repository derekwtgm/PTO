'use strict';
// 0.37.0 Milestone 1: dynamic seats (src/seat-model.js) and position mapping (src/position-map.js). Every dealer position of six-max and
// eight-max tables, blinds, preflop and postflop action order, empty seats, eliminations, folded and all-in players, short-handed
// transitions and heads-up - checked against the Workbench's independent rules engine (hand-ledger.js) by playing the actions.
const test = require('node:test'), assert = require('node:assert/strict');
const PM = require('../src/position-map.js'), SM = require('../src/seat-model.js'), GF = require('../src/game-format.js'), LG = require('../src/hand-ledger.js');

const seatsOf = (stacks, empty = []) => stacks.map((s, i) => ({ seatId: i, status: empty.includes(i) ? 'empty' : s > 0 ? 'active' : 'eliminated', stack: empty.includes(i) ? 0 : s }));

/** Play a hand with the ledger, everyone calling / checking, and record who acts on each street. */
function ledgerOrders(stacks, button) {
  const L = new LG.HandLedger({ seats: stacks.length, button, stacks, sb: 50, bb: 100, ante: 10 });
  const orders = { preflop: [], flop: [] }, cards = [0, 1, 2];
  while (L.status === 'betting' && L.street === 0) { const l = L.legal(); orders.preflop.push(L.actor); L.apply({ seat: L.actor, type: l.canCheck ? 'check' : 'call' }); }
  if (L.status === 'awaiting-board') { L.dealBoard(cards); while (L.status === 'betting' && L.street === 1) { orders.flop.push(L.actor); L.apply({ seat: L.actor, type: 'check' }); } }
  return { L, orders };
}

test('reference labels: six-max UTG HJ CO BTN SB BB; eight-max UTG UTG+1 MP HJ CO BTN SB BB; every list ends with the big blind', () => {
  assert.deepEqual(PM.labelsFor(6), ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB']); assert.deepEqual(PM.SIX_MAX_REFERENCE, PM.labelsFor(6));
  assert.deepEqual(PM.labelsFor(8), ['UTG', 'UTG+1', 'MP', 'HJ', 'CO', 'BTN', 'SB', 'BB']); assert.deepEqual(PM.EIGHT_MAX_REFERENCE, PM.labelsFor(8));
  for (let n = 2; n <= 8; n++) { const l = PM.labelsFor(n); assert.equal(l.length, n); assert.equal(l[n - 1], 'BB', n + ' players: the big blind is never omitted'); assert.equal(new Set(l).size, n); }
  assert.deepEqual(PM.labelsFor(2), ['BTN/SB', 'BB']);
  assert.throws(() => PM.labelsFor(1), { code: 'invalid-player-count' }); assert.throws(() => PM.labelsFor(9), { code: 'invalid-player-count' });
  // the existing Workbench display convention (capture-ui.js since 0.27) is kept for short-handed tables
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../src/capture-ui.js'), 'utf8');
  const m = /const POS_BY_SEATS = (\{[^;]*\});/.exec(src); const old = eval('(' + m[1] + ')');   // eslint-disable-line no-eval
  for (let n = 2; n <= 8; n++) { const asg = PM.assign(seatsOf(Array(n).fill(1000)), 0); assert.deepEqual(old[n].map((lab, k) => [k, lab]).sort(), old[n].map((_, k) => [k, asg.positionOf[k]]).sort(), n + ' seats match capture-ui.js'); }
});

for (const n of [6, 8]) {
  test(n + '-max: every dealer position - SB, BB, positions, preflop and postflop order agree with the rules engine', () => {
    for (let d = 0; d < n; d++) {
      const stacks = Array(n).fill(2500), asg = PM.assign(seatsOf(stacks), d), { L, orders } = ledgerOrders(stacks, d);
      assert.equal(asg.sbSeat, (d + 1) % n); assert.equal(asg.bbSeat, (d + 2) % n);
      assert.equal(asg.sbSeat, L.sbSeat); assert.equal(asg.bbSeat, L.bbSeat);
      assert.equal(asg.positionOf[d], 'BTN'); assert.equal(asg.positionOf[(d + 1) % n], 'SB'); assert.equal(asg.positionOf[(d + 2) % n], 'BB'); assert.equal(asg.positionOf[(d + 3) % n], 'UTG');
      assert.deepEqual(asg.preflopOrder, orders.preflop, 'preflop order, dealer ' + d);
      assert.deepEqual(asg.postflopOrder, orders.flop, 'postflop order, dealer ' + d);
      assert.deepEqual(asg.preflopOrder.map((s) => asg.positionOf[s]), PM.labelsFor(n));
      assert.equal(asg.postflopOrder[0], asg.sbSeat); assert.equal(asg.postflopOrder[n - 1], d);
      assert.equal(PM.legacyStudySeat(asg, (d + 3) % n), 0); assert.equal(PM.legacyStudySeat(asg, asg.bbSeat), n - 1);
    }
  });
}

test('legacy study seat numbering equals the embedded 5.1 mapping of solver-service.js for every eight-max button', () => {
  const studySeat = (simSeat, button) => { const bb = (button + 2) % 8; return (simSeat - (bb + 1) + 16) % 8; };   // solver-service.js studySeat (copied formula)
  assert.match(require('node:fs').readFileSync(require('node:path').join(__dirname, '../src/solver-service.js'), 'utf8'), /studySeat\(simSeat, button\) \{ const bb = \(button \+ 2\) % 8; return \(simSeat - \(bb \+ 1\) \+ 16\) % 8; \}/);
  for (let b = 0; b < 8; b++) { const asg = PM.assign(seatsOf(Array(8).fill(1000)), b); for (let s = 0; s < 8; s++) assert.equal(PM.legacyStudySeat(asg, s), studySeat(s, b)); }
});

test('empty seats and eliminated players are skipped; positions follow the players dealt in, not the capacity', () => {
  // eight-max table, seats 2 and 5 eliminated: six players -> the six-max labels
  const stacks = [2500, 2500, 0, 2500, 2500, 0, 2500, 2500];
  for (const d of [0, 1, 3, 4, 6, 7]) {
    const asg = PM.assign(seatsOf(stacks), d), { L, orders } = ledgerOrders(stacks, d);
    assert.equal(asg.dealtIn.length, 6); assert.equal(asg.sbSeat, L.sbSeat); assert.equal(asg.bbSeat, L.bbSeat);
    assert.deepEqual(asg.preflopOrder, orders.preflop); assert.deepEqual(asg.postflopOrder, orders.flop);
    assert.deepEqual(asg.preflopOrder.map((s) => asg.positionOf[s]), PM.SIX_MAX_REFERENCE);
    assert.equal(asg.positionOf[2], undefined); assert.equal(asg.positionOf[5], undefined);
  }
  assert.throws(() => PM.assign(seatsOf(stacks), 2), { code: 'invalid-dealer' }, 'the button never rests on an eliminated seat');
  // a six-max table is six seats; the same positions as an eight-max table with six players
  const six = PM.assign(seatsOf(Array(6).fill(1000)), 0), eight = PM.assign(seatsOf([1000, 1000, 1000, 1000, 1000, 1000, 0, 0], [6, 7]), 0);
  assert.equal(six.maxSeats, 6); assert.equal(eight.maxSeats, 8);
  assert.deepEqual(six.preflopOrder.map((s) => six.positionOf[s]), eight.preflopOrder.map((s) => eight.positionOf[s]));
  assert.throws(() => PM.assign(seatsOf([1000, 1000, 1000], [1]), 1), { code: 'invalid-dealer' }, 'empty seat');
  // physical seat numbers are not positions: seat 0 is BTN, SB, BB or UTG depending on the button
  const pos0 = new Set(); for (let d = 0; d < 6; d++) pos0.add(PM.assign(seatsOf(Array(6).fill(1000)), d).positionOf[0]); assert.equal(pos0.size, 6);
});

test('heads-up exception: the button posts the small blind, acts first preflop and last after the flop (rules engine agrees)', () => {
  for (const n of [6, 8]) for (let d = 0; d < n; d++) {
    const stacks = Array(n).fill(0); stacks[d] = 2500; const other = (d + 3) % n; stacks[other] = 2500;
    const asg = PM.assign(seatsOf(stacks), d), { L, orders } = ledgerOrders(stacks, d);
    assert.equal(asg.headsUp, true); assert.equal(asg.sbSeat, d); assert.equal(asg.bbSeat, other); assert.equal(L.sbSeat, d); assert.equal(L.bbSeat, other);
    assert.deepEqual(asg.preflopOrder, [d, other]); assert.deepEqual(orders.preflop, [d, other]);
    assert.deepEqual(asg.postflopOrder, [other, d]); assert.deepEqual(orders.flop, [other, d]);
    assert.equal(asg.positionOf[d], 'BTN/SB'); assert.equal(asg.positionOf[other], 'BB');
  }
  // three players: no exception
  const three = PM.assign(seatsOf([1000, 1000, 1000]), 0); assert.equal(three.headsUp, false); assert.deepEqual([three.sbSeat, three.bbSeat], [1, 2]); assert.deepEqual(three.preflopOrder, [0, 1, 2]);
});

test('folded and all-in players do not act; the acting order skips them', () => {
  const seats = seatsOf(Array(8).fill(2500)), asg = PM.assign(seats, 0);
  const status = { 3: 'folded', 5: 'all-in' }, st = (s) => status[s] || 'active';
  const seatsNow = seats.map((x) => ({ ...x, status: st(x.seatId), stack: st(x.seatId) === 'all-in' ? 0 : x.stack }));
  assert.deepEqual(PM.assign(seatsNow, 0).preflopOrder, asg.preflopOrder, 'folded / all-in players keep their positions in the hand');
  assert.deepEqual(PM.actingOrder(asg, 'preflop', st), asg.preflopOrder.filter((s) => s !== 3 && s !== 5));
  assert.deepEqual(PM.actingOrder(asg, 'flop', st), [1, 2, 4, 6, 7, 0]);
  assert.throws(() => PM.actingOrder(asg, 'fifth-street', st), { code: 'invalid-street' });
  // rules engine: an all-in player is skipped, a folded one too
  const L = new LG.HandLedger({ seats: 8, button: 0, stacks: [2500, 2500, 2500, 2500, 2500, 600, 2500, 2500], sb: 50, bb: 100, ante: 10 });   // seat 5 short: its shove leaves the callers with chips
  const acted = [];
  while (L.status === 'betting' && L.street === 0) { const a = L.actor; acted.push(a); const l = L.legal(); if (a === 3) L.apply({ seat: a, type: 'fold' }); else if (a === 5) L.apply({ seat: a, type: 'raise', amount: l.maxRaiseTo }); else L.apply({ seat: a, type: l.canCheck ? 'check' : 'call' }); }
  L.dealBoard([10, 11, 12]); const flop = []; while (L.status === 'betting' && L.street === 1) { flop.push(L.actor); L.apply({ seat: L.actor, type: 'check' }); }
  assert.deepEqual(flop, PM.actingOrder(asg, 'flop', st));
});

test('dealer rotation and short-handed transitions: the button moves to the next dealt-in seat; eliminations shrink the positions', () => {
  // full eight-max rotation
  let d = 0; const seen = []; for (let h = 0; h < 8; h++) { seen.push(d); d = PM.nextDealer(seatsOf(Array(8).fill(1000)), d); } assert.deepEqual(seen, [0, 1, 2, 3, 4, 5, 6, 7]); assert.equal(d, 0);
  // seat 1 eliminated: the button skips it
  assert.equal(PM.nextDealer(seatsOf([1000, 0, 1000, 1000, 1000, 1000]), 0), 2);
  // shrinking table 8 -> 7 -> 6 -> ... -> 2: positions always well formed, BB always present
  const stacks = Array(8).fill(1000); let dealer = 0;
  for (let gone = 0; gone <= 6; gone++) {
    const asg = PM.assign(seatsOf(stacks), dealer); assert.equal(asg.dealtIn.length, 8 - gone); assert.ok(Object.values(asg.positionOf).includes('BB'));
    const L = new LG.HandLedger({ seats: 8, button: dealer, stacks, sb: 50, bb: 100, ante: 10 }); assert.equal(L.sbSeat, asg.sbSeat); assert.equal(L.bbSeat, asg.bbSeat); assert.equal(L.actor, asg.preflopOrder[0]);
    if (gone < 6) { const out = asg.preflopOrder[0]; stacks[out] = 0; dealer = PM.nextDealer(seatsOf(stacks), dealer); }
  }
});

test('seat model: statuses, contradictions and summaries for every format', () => {
  for (const id of GF.FORMAT_IDS) {
    const cfg = GF.defaults(id), seats = SM.fromFormat(cfg), ctx = { maxSeats: cfg.maxSeats, classification: cfg.classification };
    assert.deepEqual(SM.problems(seats, ctx), []); assert.equal(SM.summary(seats).capacity, cfg.maxSeats); assert.equal(SM.summary(seats).dealtIn.length, cfg.maxSeats);
  }
  const ctx = { maxSeats: 6, classification: 'tournament' }, base = () => seatsOf(Array(6).fill(1000));
  const P = (f, c = ctx) => { const s = base(); f(s); return SM.problems(s, c).map((p) => p.code); };
  assert.ok(P((s) => s.pop()).includes('incorrect-seat-count'));
  assert.ok(P((s) => { s[3].seatId = 2; }).includes('duplicate-seat-id'));
  assert.ok(P((s) => { s[3].seatId = 9; }).includes('invalid-seat-id'));
  assert.ok(P((s) => { s[3].stack = -1; }).includes('negative-stack'));
  assert.ok(P((s) => { s[3].status = 'empty'; }).includes('contradictory-seat-status'), 'empty with chips');
  assert.ok(P((s) => { s[3].status = 'eliminated'; }).includes('contradictory-seat-status'), 'eliminated with chips');
  assert.ok(P((s) => { s[3].status = 'all-in'; }).includes('contradictory-seat-status'), 'all-in with chips');
  assert.deepEqual(P((s) => { s[3] = { seatId: 3, status: 'eliminated', stack: 0 }; }), [], 'an eliminated tournament seat with no chips is consistent');
  assert.ok(P((s) => { s[3].stack = 0; }).includes('contradictory-seat-status'), 'active with no chips is all-in, not active');
  assert.ok(P((s) => { s[3] = { seatId: 3, status: 'eliminated', stack: 0 }; }, { maxSeats: 6, classification: 'cash' }).includes('contradictory-seat-status'), 'no eliminations in cash');
  assert.ok(P((s) => { s[3].status = 'sleeping'; }).includes('invalid-seat-status'));
  assert.ok(P((s) => { s[3].status = 'folded'; }, { ...ctx, phase: 'between-hands' }).includes('stale-hand-status'));
  assert.ok(SM.problems([], { classification: 'cash' }).map((p) => p.code).includes('invalid-capacity'), 'capacity comes from the format, never assumed');
  const sum = SM.summary([{ seatId: 0, status: 'active', stack: 5 }, { seatId: 1, status: 'folded', stack: 5 }, { seatId: 2, status: 'all-in', stack: 0 }, { seatId: 3, status: 'sitting-out', stack: 9 }, { seatId: 4, status: 'eliminated', stack: 0 }, { seatId: 5, status: 'empty', stack: 0 }]);
  assert.deepEqual([sum.capacity, sum.occupied, sum.dealtIn, sum.contesting, sum.canAct, sum.empty], [6, [0, 1, 2, 3, 4], [0, 1, 2], [0, 2], [0], [5]]);
});

test('hand transitions: settle, eliminations, re-entry, new tournament players, stale ids and wrong button moves are refused', () => {
  const T = { maxSeats: 6, classification: 'tournament' }, C = { maxSeats: 6, classification: 'cash' };
  const prev = { handId: 4, dealerSeat: 0, seats: seatsOf([1000, 1000, 1000, 1000, 1000, 1000]) };
  const settled = SM.settle(prev.seats, [3000, 0, 1000, 1000, 1000, 0], T);
  assert.deepEqual(settled.map((s) => s.status), ['active', 'eliminated', 'active', 'active', 'active', 'eliminated']);
  const cashSettled = SM.settle(prev.seats, [3000, 0, 1000, 1000, 1000, 0], C); assert.equal(cashSettled[1].status, 'empty', 'a cash player who lost everything leaves the seat');
  const ok = { handId: 5, dealerSeat: 2, seats: settled }; assert.deepEqual(SM.transitionProblems({ ...prev, seats: settled }, ok, T, PM), [], 'button skips eliminated seat 1');
  assert.equal(SM.transitionProblems({ ...prev, seats: settled }, { ...ok, dealerSeat: 3 }, T, PM)[0].code, 'invalid-dealer');
  assert.equal(SM.transitionProblems({ ...prev, seats: settled }, { ...ok, handId: 4 }, T, PM)[0].code, 'invalid-hand-transition');
  const back = settled.map((s) => ({ ...s })); back[1] = { seatId: 1, status: 'active', stack: 500 };
  assert.equal(SM.transitionProblems({ ...prev, seats: settled }, { handId: 5, dealerSeat: 1, seats: back }, T, PM)[0].code, 'eliminated-player-returned');
  const withEmpty = settled.map((s) => ({ ...s })); withEmpty[5] = { seatId: 5, status: 'empty', stack: 0 };
  const joined = withEmpty.map((s) => ({ ...s })); joined[5] = { seatId: 5, status: 'active', stack: 1000 };
  assert.ok(SM.transitionProblems({ handId: 1, dealerSeat: 0, seats: withEmpty }, { handId: 2, dealerSeat: 2, seats: joined }, T, PM).some((p) => p.code === 'invalid-hand-transition'), 'no new players mid-tournament');
  const cashPrev = { handId: 1, dealerSeat: 0, seats: cashSettled }, cashNext = cashSettled.map((s) => ({ ...s })); cashNext[1] = { seatId: 1, status: 'active', stack: 4000 };
  assert.deepEqual(SM.transitionProblems(cashPrev, { handId: 2, dealerSeat: 1, seats: cashNext }, C, PM), [], 'cash: a new player may take an empty seat');
  assert.equal(SM.transitionProblems({ ...prev, seats: prev.seats.map((s, i) => (i === 2 ? { ...s, status: 'folded' } : s)) }, ok, T, PM)[0].code, 'stale-hand-status');
  assert.throws(() => SM.settle(prev.seats, [1, 2, 3], T), { code: 'incorrect-seat-count' });
  assert.throws(() => SM.settle([{ seatId: 0, status: 'sitting-out', stack: 50 }, { seatId: 1, status: 'active', stack: 50 }], [60, 40], T), { code: 'stack-changed-out-of-hand' });
});

test('engine terminology: EightMax 5.24 position names mapped explicitly by relative position, including where they differ', () => {
  for (let n = 2; n <= 8; n++) { const m = PM.mapEngineLabels('eightmax-5.24', n); assert.equal(m.toWorkbench.BB, 'BB'); assert.equal(Object.keys(m.toWorkbench).length, n); }
  assert.equal(PM.mapEngineLabels('eightmax-5.24', 6).differs, false); assert.equal(PM.mapEngineLabels('eightmax-5.24', 8).differs, false);
  const five = PM.mapEngineLabels('eightmax-5.24', 5); assert.equal(five.differs, true); assert.equal(five.toWorkbench.HJ, 'UTG'); assert.equal(five.toEngine.UTG, 'HJ');
  const hu = PM.mapEngineLabels('eightmax-5.24', 2); assert.equal(hu.toWorkbench.SB, 'BTN/SB');
  assert.equal(PM.mapEngineLabels('eightmax-5.24', 7).toWorkbench['UTG+1'], 'UTG');
  assert.throws(() => PM.mapEngineLabels('unknown-engine', 6), { code: 'unmapped-engine-positions' });
  assert.throws(() => PM.mapEngineLabels('x', 6, ['A', 'B', 'C', 'D', 'E', 'F']), { code: 'unmapped-engine-positions' }, 'an order that does not end with BB');
  assert.throws(() => PM.mapEngineLabels('x', 3, ['BB', 'BB', 'BB']), { code: 'unmapped-engine-positions' });
});
