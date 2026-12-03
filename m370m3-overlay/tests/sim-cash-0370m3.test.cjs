'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 3: six-max and eight-max CASH GAMES in the bundled simulator (src/sim-cash.js).
 * Every hand below is played by the real simulator rules (engine.js Table through CashTable) and checked hand by hand by the
 * independent audit (sim-audit.js -> hand-ledger.js + position-map.js), whose straddle and rake are configured from the game
 * configuration, not read from the simulator. Session accounting is reconciled after every between-hands step.
 * Environment: M3_HANDS_PER_FORMAT (default 10000, never lower than 10000 unless M3_QUICK=1 for local iteration),
 *              M3_EVIDENCE_DIR (optional: write the coverage summary as JSON).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../src/sim-cash.js');
const GF = require('../src/game-format.js');
const LG = require('../src/hand-ledger.js');
const PM = require('../src/position-map.js');
const ST = require('../src/sim-tournament.js');

const QUICK = process.env.M3_QUICK === '1';
const PER_FORMAT = QUICK ? 1500 : Math.max(10000, Number(process.env.M3_HANDS_PER_FORMAT) || 10000);
const BB = 100;

/** Drive one hand with explicit actions [type, amount?]; returns the table. */
function act(t, type, amount) { t.execute(t.request(type, amount, 1), 1); }

// ---------------------------------------------------------------- rake arithmetic (simulator and rules engine must both follow the documented rule)
test('rake: percentage rounded down, cap once per hand, caps by players, no-flop-no-drop, zero rake', () => {
  const rule = (o) => C.rakeRule({ enabled: true, noFlopNoDrop: true, cap: 0, ...o });
  assert.deepEqual(C.computeRake(null, [1000], 6, true).total, 0, 'no rake configured');
  assert.equal(C.computeRake(rule({ percent: 5 }), [1990], 6, true).total, 99, '5 % of 1990 = 99.5 -> 99 (rounded down)');
  assert.equal(C.computeRake(rule({ percent: 4.75 }), [1000], 6, true).total, 47, '4.75 % of 1000 = 47.5 -> 47');
  assert.equal(C.computeRake(rule({ percent: 2.5 }), [39], 6, true).total, 0, 'below one chip -> 0');
  assert.equal(C.computeRake(rule({ percent: 5, cap: 300 }), [20000], 6, true).total, 300, 'cap');
  assert.equal(C.computeRake(rule({ percent: 5, cap: 300 }), [20000], 6, true).capped, true);
  assert.equal(C.computeRake(rule({ percent: 5, cap: 300, capsByPlayers: { 2: 50, 3: 100 } }), [20000], 2, true).total, 50, 'heads-up cap');
  assert.equal(C.computeRake(rule({ percent: 5, cap: 300, capsByPlayers: { 2: 50, 3: 100 } }), [20000], 3, true).total, 100, 'three-handed cap');
  assert.equal(C.computeRake(rule({ percent: 5, cap: 300, capsByPlayers: { 2: 50, 3: 100 } }), [20000], 6, true).total, 300, 'no entry -> general cap');
  assert.equal(C.computeRake(rule({ percent: 5, cap: 0 }), [20000], 6, true).total, 1000, 'cap 0 = no cap');
  const nf = C.computeRake(rule({ percent: 5 }), [1000], 6, false); assert.equal(nf.total, 0); assert.equal(nf.reason, 'no-flop-no-drop');
  assert.equal(C.computeRake(rule({ percent: 5, noFlopNoDrop: false }), [1000], 6, false).total, 50, 'no-flop-no-drop off: preflop pots are raked');
});

test('rake allocation over a main pot and side pots: largest remainder, ties to the earlier pot, the cap applies once per hand', () => {
  const rule = C.rakeRule({ enabled: true, percent: 5, cap: 300, noFlopNoDrop: true });
  const r = C.computeRake(rule, [3000, 2000, 1000], 6, true);   // 5 % of 6000 = 300 = cap; split 150/100/50 exactly
  assert.deepEqual(r.perPot, [150, 100, 50]); assert.equal(r.total, 300);
  const r2 = C.computeRake(rule, [10000, 10000, 10000], 6, true);   // raw 1500, capped once at 300 (not 300 per pot)
  assert.equal(r2.total, 300); assert.deepEqual(r2.perPot, [100, 100, 100]);
  const r3 = C.computeRake(C.rakeRule({ enabled: true, percent: 10, cap: 0 }), [55, 55, 55], 6, true);   // 16 over three equal pots: 6/5/5 (tie -> main pot)
  assert.equal(r3.total, 16); assert.deepEqual(r3.perPot, [6, 5, 5]);
  const r4 = C.computeRake(C.rakeRule({ enabled: true, percent: 10, cap: 7 }), [101, 31, 9], 6, true);   // 14.1 -> 14 -> cap 7; quotas 5.01/1.54/0.45
  assert.deepEqual(r4.perPot, [5, 2, 0]); assert.equal(r4.perPot.reduce((a, b) => a + b, 0), 7);
  // (the rules engine's independent implementation is compared on random layouts in the next test)
});

test('rules engine rake matches the simulator rule on random pot layouts (independent implementation)', () => {
  const rng = new (require('../src/engine.js').RNG)(99);
  for (let k = 0; k < 3000; k++) {
    const n = 2 + Math.floor(rng.next() * 7), stacks = Array.from({ length: n }, () => 1 + Math.floor(rng.next() * 3000));
    const pct = [1, 2.5, 3.33, 5, 7.25, 10][Math.floor(rng.next() * 6)], cap = [0, 7, 50, 300][Math.floor(rng.next() * 4)];
    const L = new LG.HandLedger({ seats: n, button: 0, stacks, sb: 1, bb: 1, ante: 0, rake: { percent: pct, cap, noFlopNoDrop: false } });
    // everyone all-in: every contribution level is contested
    while (L.status === 'betting') { const l = L.legal(); if (l.canRaise) L.apply({ seat: L.actor, type: 'raise', amount: l.maxRaiseTo }); else if (l.canCall) L.apply({ seat: L.actor, type: 'call' }); else L.apply({ seat: L.actor, type: 'check' }); }
    const { pots } = L.pots(), led = L.rakeDue(), sim = C.computeRake(C.rakeRule({ enabled: true, percent: pct, cap, noFlopNoDrop: false }), pots.map((p) => p.amount), n, false);
    assert.equal(led.total, sim.total, 'total'); assert.deepEqual(led.perPot, sim.perPot, 'allocation ' + JSON.stringify(pots.map((p) => p.amount)) + ' ' + pct + '% cap ' + cap);
  }
});

// ---------------------------------------------------------------- straddle rules
/** A cash table seated directly (stacks that no buy-in allows, e.g. a few chips left after a hand). */
function rawTable(stacks, o = {}) {
  const t = new C.CashTable(1, 5, stacks.length, { blinds: { sb: 50, bb: 100, ante: 0 }, rake: o.rake, straddle: o.straddle });
  t.dealer = stacks.length - 1; require('../src/sim-audit.js').attach(t, { cash: true, rake: o.rake, straddle: o.straddle, label: 'raw' });
  stacks.forEach((s, i) => { if (s > 0) t.sitDown(i, s); }); return t;
}
function table(o) { const { setup } = C.cashFromOptions({ format: 'cash-6max', dealerSeat: 0, ...o }); const t = C.newCashTable(1, o.seed || 5, setup, { audit: true, label: 'unit' }); return { t, setup }; }

test('straddle: posted by UTG, bet to call = straddle, minimum raise to twice the straddle, action after the straddler, straddler has the option', () => {
  const { t } = table({ straddle: 200 }); assert.equal(t.startHand(), true);
  // button 0, SB 1, BB 2, straddle 3
  assert.equal(t.dealer, 0); assert.equal(t.sb, 1); assert.equal(t.bb, 2); assert.equal(t.straddleSeat, 3);
  assert.equal(t.players[3].bet, 200); assert.equal(t.currentBet, 200); assert.equal(t.actor, 4, 'first to act: after the straddler');
  const l = t.legal(); assert.equal(l.toCall, 200); assert.equal(l.minRaiseTo, 400, 'minimum raise to 2x straddle');
  act(t, 'call'); act(t, 'call'); act(t, 'call'); act(t, 'call'); assert.equal(t.actor, 2, 'BB acts before the straddler');
  act(t, 'call'); assert.equal(t.actor, 3, 'the straddler has the option'); const o = t.legal(); assert.equal(o.canCheck, true); assert.equal(o.canRaise, true); assert.equal(o.minRaiseTo, 400);
  act(t, 'check'); assert.equal(t.street, 'flop'); assert.equal(t.actor, 1, 'postflop: first seat after the button');
  assert.equal(t.audit.problemCount, 0, JSON.stringify(t.audit.problems));
});

test('straddle: a raise over the straddle reopens; the straddler may re-raise; option used with a raise', () => {
  const { t } = table({ straddle: 300 }); t.startHand();
  assert.equal(t.currentBet, 300); assert.equal(t.legal().minRaiseTo, 600);
  act(t, 'raise', 900); assert.equal(t.legal().minRaiseTo, 1500, 'raise of 600 -> next minimum 1500');
  act(t, 'fold'); act(t, 'fold'); act(t, 'fold'); act(t, 'call'); assert.equal(t.actor, 3); act(t, 'raise', 2100); assert.equal(t.legal().minRaiseTo, 3300, 'the straddler re-raised by 1200'); act(t, 'call'); act(t, 'call');
  assert.equal(t.street, 'flop'); assert.equal(t.audit.problemCount, 0, JSON.stringify(t.audit.problems));
  const { t: t2 } = table({ straddle: 200 }); t2.startHand(); for (let k = 0; k < 5; k++) act(t2, 'call'); act(t2, 'raise', 600); assert.equal(t2.audit.problemCount, 0);
});

test('straddle: not posted with fewer than four players, or when it would put the straddler all-in; postflop order unchanged', () => {
  const three = table({ straddle: 200, stacks: [10000, 10000, 10000, 0, 0, 0] }).t; three.startHand(); assert.equal(three.straddleSeat, -1); assert.equal(three.currentBet, 100);
  const four = table({ straddle: 200, stacks: [10000, 10000, 10000, 10000, 0, 0] }).t; four.startHand(); assert.equal(four.straddleSeat, 3); assert.equal(four.actor, 0, 'four-handed: the button acts first after the straddle');
  const short = table({ straddle: 200, stacks: [10000, 10000, 10000, 200, 10000, 10000], minBuyIn: 200 }).t; short.startHand(); assert.equal(short.straddleSeat, -1, 'a stack of exactly the straddle does not straddle'); assert.equal(short.actor, 3);
  const shortAnte = table({ straddle: 200, ante: 10, stacks: [10000, 10000, 10000, 210, 10000, 10000], minBuyIn: 200 }).t; shortAnte.startHand(); assert.equal(shortAnte.straddleSeat, -1, 'after the ante only 200 remain -> no straddle');
  const ok = table({ straddle: 200, ante: 10, stacks: [10000, 10000, 10000, 211, 10000, 10000], minBuyIn: 200 }).t; ok.startHand(); assert.equal(ok.straddleSeat, 3);
  for (const x of [three, four, short, shortAnte, ok]) assert.equal(x.audit.problemCount, 0, JSON.stringify(x.audit.problems));
  const a = PM.assign([0, 1, 2, 3, 4, 5].map((i) => ({ seatId: i, status: 'active' })), 0);
  assert.deepEqual(PM.straddleOrder(a, 3).preflopOrder, [4, 5, 0, 1, 2, 3]); assert.deepEqual(PM.straddleOrder(a, 3).postflopOrder, a.postflopOrder);
  assert.throws(() => PM.straddleOrder(a, 4), { code: 'unsupported-straddle' });
  assert.throws(() => PM.straddleOrder(PM.assign([0, 1, 2].map((i) => ({ seatId: i, status: 'active' })), 0), 0), { code: 'unsupported-straddle' });
});

test('unsupported straddle and invalid cash configurations are refused, never silently played with other rules', () => {
  const code = (o) => { try { C.cashFromOptions(o); return 'ok'; } catch (e) { return e.code; } };
  for (const type of ['button', 'mississippi', 'sleeper', 'double', 'restraddle', 'dead', 'bogus']) assert.equal(code({ format: 'cash-8max', straddle: 200, straddleType: type }), 'unsupported-straddle', type);
  assert.equal(code({ format: 'cash-8max', straddle: 150 }), 'unsupported-straddle', 'below 2 BB');
  assert.equal(code({ format: 'cash-8max', straddle: 1100 }), 'unsupported-straddle', 'above 10 BB');
  assert.equal(code({ format: 'cash-8max', rakePercent: 11 }), 'invalid-rake');
  assert.equal(code({ format: 'cash-8max', rakePercent: 5, rakeCap: -1 }), 'invalid-rake');
  assert.equal(code({ format: 'cash-8max', rakePercent: 5, rakeCapsByPlayers: { 9: 10 } }), 'invalid-rake');
  assert.equal(code({ format: 'cash-8max', stacks: [10000, 10000, 10000] }), 'incorrect-seat-count');
  assert.equal(code({ format: 'cash-6max', stack: 20000, maxBuyIn: 10000 }), 'invalid-buy-in');
  assert.equal(code({ format: 'cash-6max', rebuy: 'sometimes' }), 'invalid-cash');
  assert.equal(code({ format: 'cash-6max', topUpTo: 20000 }), 'invalid-cash');
  assert.equal(code({ format: 'cash-9max' }), 'unsupported-format');
  assert.equal(code({ format: 'cash-6max', straddle: 200, rakePercent: 5, rakeCap: 300, ante: 10, rebuy: 'manual', topUpTo: 10000, topUpBelow: 5000 }), 'ok');
  // a tournament can carry none of these
  const tcfg = GF.defaults('tournament-6max'); tcfg.rake = { enabled: true, percent: 5, cap: 300 }; assert.equal(GF.validate(tcfg).ok, false);
  const tcfg2 = GF.defaults('tournament-6max'); tcfg2.straddle = { enabled: true, amount: 200 }; assert.equal(GF.validate(tcfg2).ok, false);
});

// ---------------------------------------------------------------- settlement details
test('uncalled bets are returned before rake; a folded small blind above a short all-in big blind is dead money', () => {
  const { t } = table({ rakePercent: 5, rakeCap: 300 }); t.startHand();
  act(t, 'call'); act(t, 'fold'); act(t, 'fold'); act(t, 'fold'); act(t, 'call'); act(t, 'check');   // UTG calls, HJ CO BTN fold, SB completes, BB checks: 300 in the pot
  while (t.status === 'playing' && t.street === 'flop') { const l = t.legal(); if (t.actor === t.sb) act(t, 'raise', 2000); else if (l.toCall) act(t, 'fold'); else act(t, 'check'); }
  assert.equal(t.status, 'complete'); assert.ok(t.lastRake.foldOut); assert.equal(t.lastRake.refunds[0].amount, 2000, 'the uncalled bet is returned');
  assert.equal(t.lastRake.rakeable, 300, 'only the contested 300 is raked'); assert.equal(t.lastRake.total, 15);
  assert.equal(t.audit.problemCount, 0, JSON.stringify(t.audit.problems));
  // dead money: SB folds 50 above a big blind all-in for 20 -> survivor takes 70 (no refund to a folded player); preflop, no rake
  const d = rawTable([10000, 10000, 20, 0, 0, 0], { rake: { enabled: true, percent: 5, cap: 0, noFlopNoDrop: false } }); d.startHand();
  // button 0, SB 1, BB 2 (all-in for 20)
  act(d, 'fold'); act(d, 'fold'); assert.equal(d.status, 'complete'); assert.equal(d.awards[2], 70 - d.lastRake.total); assert.equal(d.lastRake.rakeable, 70); assert.equal(d.lastRake.total, 3);
  assert.equal(d.audit.problemCount, 0, JSON.stringify(d.audit.problems));
});

test('two players all-in for less than the small blind with the small blind folded: the excess is dead money, not a crash', () => {
  const t = rawTable([30, 10000, 20, 0, 0, 0], { rake: { enabled: true, percent: 10, cap: 0, noFlopNoDrop: false } });
  t.startHand();   // button 0 (30 chips), SB 1, BB 2 all-in for 20
  assert.equal(t.actor, 0); act(t, 'call'); assert.equal(t.actor, 1); act(t, 'fold');
  assert.equal(t.status, 'complete'); assert.equal(t.awards.reduce((a, b) => a + b, 0) + t.lastRake.total, 100);
  assert.equal(t.audit.problemCount, 0, JSON.stringify(t.audit.problems));
});

// ---------------------------------------------------------------- session: buy-ins, rebuys, top-ups, seats, accounting
test('session: automatic rebuys, top-ups, joining, leaving, sitting out and back; accounting reconciles after every step', () => {
  const { setup } = C.cashFromOptions({ format: 'cash-8max', stack: 5000, minBuyIn: 2000, maxBuyIn: 10000, rebuy: 'automatic', rebuyAmount: 'max', topUpBelow: 4000, topUpTo: 8000, rakePercent: 5, rakeCap: 300 });
  const s = new C.CashSession({ setup, seed: 31, events: true }), pol = new ST.ScriptedPolicy(31, 'aggressive'), t = s.t;
  let checks = 0;
  while (s.handsPlayed < 1500) {
    if (t.status === 'playing') { const d = pol.decide(t); t.execute(t.request(d.type, d.amount, 1), 1); continue; }
    assert.ok(s.nextHand()); const r = s.report(); assert.ok(r.reconciled, JSON.stringify(r.totals)); checks++;
    t.players.forEach((p, i) => { if (t.seatState[i] === 'seated' && t.participants.includes(i)) assert.ok(p.stack + p.total > 0); });
  }
  const r = s.report(), c = r.counts;
  assert.ok(c.rebuysAuto > 10 && c.topUps > 10 && c.joins > 5 && c.leaves > 5 && c.sitOuts > 5 && c.sitIns > 5, JSON.stringify(c));
  assert.equal(r.totals.onTable + r.totals.rake + r.totals.cashOut, r.totals.boughtIn); assert.equal(r.totals.profit, -r.totals.rake, 'the players together lose exactly the rake');
  for (const x of r.seats) assert.equal(x.profit, x.stack + x.cashOut - x.boughtIn);
  assert.equal(t.audit.problemCount, 0, JSON.stringify(t.audit.problems.slice(0, 3)));
  assert.ok(checks >= 1500);
});

test('session: a busted player is never eliminated - with manual rebuys they wait, rebuy and are dealt in again', () => {
  const { setup } = C.cashFromOptions({ format: 'cash-6max', stack: 2000, minBuyIn: 2000, maxBuyIn: 10000, rebuy: 'manual' });
  const s = new C.CashSession({ setup, seed: 8 }), pol = new ST.ScriptedPolicy(8, 'aggressive'), t = s.t;
  let busted = -1, returned = false;
  for (let h = 0; h < 4000 && !returned; h++) {
    while (t.status === 'playing') { const d = pol.decide(t); t.execute(t.request(d.type, d.amount, 1), 1); }
    if (busted < 0) { busted = t.players.findIndex((p, i) => t.seatState[i] === 'seated' && p.stack === 0); if (busted >= 0) { s.betweenHands(); assert.equal(t.seatState[busted], 'sitting-out', 'busted: waits (not eliminated, not dealt in)'); assert.ok(!t.eligible().includes(busted)); s.request({ kind: 'rebuy', seat: busted, chips: 3000 }); } }
    if (!s.nextHand()) break;
    if (busted >= 0 && t.participants.includes(busted)) returned = true;
  }
  assert.ok(busted >= 0, 'a player busted'); assert.ok(returned, 'the busted player rebought and was dealt in again');
  assert.equal(s.accounts[busted].rebuys, 1); assert.equal(s.accounts[busted].rebuy, 3000);
  assert.equal(s.report().reconciled, true); assert.equal(t.audit.problemCount, 0, JSON.stringify(t.audit.problems.slice(0, 3)));
});

test('session: operator requests are validated (buy-in range, occupied seats); rebuys never exceed the maximum buy-in', () => {
  const { setup } = C.cashFromOptions({ format: 'cash-6max', stacks: [10000, 10000, 10000, 0, 0, 0], minBuyIn: 4000, maxBuyIn: 10000, rebuy: 'manual' });
  const s = new C.CashSession({ setup, seed: 1 }), t = s.t;
  s.request({ kind: 'join', seat: 3, chips: 3000 }); s.request({ kind: 'join', seat: 4, chips: 12000 }); s.request({ kind: 'join', seat: 0, chips: 5000 }); s.request({ kind: 'join', seat: 5, chips: 6000 });
  s.request({ kind: 'rebuy', seat: 1, chips: 100 }); s.request({ kind: 'sit-out', seat: 2 });
  const ev = s.betweenHands();
  assert.deepEqual(ev.map((e) => e.kind), ['request-refused', 'request-refused', 'request-refused', 'join', 'request-refused', 'sit-out']);
  assert.deepEqual(t.seatState, ['seated', 'seated', 'sitting-out', 'empty', 'empty', 'seated']);
  assert.ok(t.startHand()); assert.deepEqual(t.participants, [0, 1, 5]);
  assert.throws(() => t.sitDown(3, 5000), /between hands/); assert.throws(() => t.addChips(0, 5000), /between hands/); assert.throws(() => t.leave(0), /between hands/);
});

test('session ends when too few players remain and nothing can change that; it continues until stopped otherwise', () => {
  const { setup } = C.cashFromOptions({ format: 'cash-6max', stacks: [10000, 10000, 0, 0, 0, 0], rebuy: 'off' });
  const r = C.runSession({ setup, seed: 4, hands: 100000, refill: false, policy: 'aggressive' });
  assert.equal(r.session.endReason, 'insufficient-players'); assert.ok(r.hands > 0 && r.hands < 100000); assert.equal(r.report.reconciled, true);
  assert.equal(r.audit.problems, 0); assert.ok(r.audit.stats.headsUpHands === r.hands);
  const funded = r.session.t.players.filter((p) => p.stack > 0).length; assert.equal(funded, 1);
  const s2 = C.runSession({ setup: C.cashFromOptions({ format: 'cash-6max' }).setup, seed: 4, hands: 300 }); assert.equal(s2.session.endReason, 'hands-reached'); assert.equal(s2.hands, 300);
  const manual = new C.CashSession({ setup: C.cashFromOptions({ format: 'cash-6max' }).setup, seed: 2 }); manual.nextHand(); manual.stop(); assert.equal(manual.nextHand(), false); assert.equal(manual.endReason, 'stopped');
});

test('effective stacks: per seat the smaller of its stack and the largest other stack; the table effective stack is the second largest', () => {
  const e = C.effectiveStacks([10000, 2500, 0, 20000, 7000, 0], [0, 1, 3, 4]);
  assert.deepEqual(e.perSeat, [10000, 2500, null, 10000, 7000, null]); assert.equal(e.table, 10000);
});

// ---------------------------------------------------------------- the audit catches deliberately wrong cash rules (mutation tests)
test('mutation tests: the independent audit detects every deliberately wrong cash rule', () => {
  const muts = {
    'rake cap ignored': class extends C.CashTable { constructor(...a) { super(...a); if (this.rakeRule) { this.rakeRule.cap = 0; this.rakeRule.capsByPlayers = null; } } },
    'rake a quarter of a percent too high': class extends C.CashTable { constructor(...a) { super(...a); if (this.rakeRule) this.rakeRule.bp += 25; } },
    'no-flop-no-drop ignored': class extends C.CashTable { constructor(...a) { super(...a); if (this.rakeRule) this.rakeRule.noFlopNoDrop = false; } },
    'uncalled bet raked': class extends C.CashTable { settlement() {
      const live = this.players.map((p, i) => (!p.folded ? i : -1)).filter((i) => i >= 0);
      if (live.length === 1 && this.rakeRule) { const pot = this.pot(), w = live[0], rk = C.computeRake(this.rakeRule, [pot], this.participants.length, this.board.length >= 3), aw = new Array(this.seats).fill(0); aw[w] = pot - rk.total; return { awards: aw, rake: rk, refunds: [], pots: [{ amount: pot, eligible: [w], rake: rk.total, winners: [w] }], foldOut: true }; }
      return super.settlement(); } },
    'straddle minimum raise of one big blind': class extends C.CashTable { startHand() { const r = super.startHand(); if (r && this.straddleSeat >= 0 && this.status === 'playing') this.lastRaise = this.blinds.bb; return r; } },
    'straddler without the option': class extends C.CashTable { startHand() { const r = super.startHand(); if (r && this.straddleSeat >= 0 && this.status === 'playing') this.pending.delete(this.straddleSeat); return r; } },
    'chips added without being recorded': class extends C.CashTable { addChips(i, c) { const a = this.audit; this.audit = null; super.addChips(i, c); this.audit = a; } },
    'sitting-out player dealt in': class extends C.CashTable { eligible() { return this.players.map((p, i) => (this.seatState[i] !== 'empty' && p.stack > 0 ? i : -1)).filter((i) => i >= 0); } },
  };
  const { setup } = C.cashFromOptions({ format: 'cash-8max', straddle: 200, rakePercent: 5, rakeCap: 150, rebuy: 'automatic', topUpBelow: 5000, topUpTo: 9000 });
  const clean = C.runSession({ setup, seed: 77, hands: 600, events: true }); assert.equal(clean.audit.problems, 0, 'the correct simulator passes');
  for (const [name, K] of Object.entries(muts)) {
    let caught = false;
    try { const r = C.runSession({ setup, seed: 77, hands: 600, events: true, TableClass: K }); caught = r.audit.problems > 0; } catch (e) { caught = /Chip conservation|Payout|reconcile/.test(e.message); }
    assert.ok(caught, 'mutation not detected: ' + name);
  }
});

// ---------------------------------------------------------------- volume: at least 10,000 audited hands per format across varied configurations
const CONFIGS = [
  { name: '100 BB, no rake, no straddle', o: {} },
  { name: '20 BB, 5 % cap 3 BB, automatic min rebuys', o: { stack: 2000, minBuyIn: 1000, maxBuyIn: 2000, rakePercent: 5, rakeCap: 300, rebuy: 'automatic', rebuyAmount: 'max' } },
  { name: '50 BB, 4.5 % no cap, no-flop-no-drop off', o: { stack: 5000, minBuyIn: 2000, maxBuyIn: 5000, rakePercent: 4.5, noFlopNoDrop: false, rebuy: 'automatic' } },
  { name: '100 BB, 2 BB straddle, 5 % cap by players', o: { straddle: 200, rakePercent: 5, rakeCap: 400, rakeCapsByPlayers: { 2: 50, 3: 100, 4: 200 }, rebuy: 'automatic' } },
  { name: '200 BB, 3 BB straddle, 10 % cap 5 BB, manual rebuys', o: { stack: 20000, minBuyIn: 4000, maxBuyIn: 20000, straddle: 300, rakePercent: 10, rakeCap: 500, rebuy: 'manual' } },
  { name: 'custom 37 BB, ante 10, top-ups to 37 BB below 30 BB', o: { stack: 3700, minBuyIn: 2000, maxBuyIn: 3700, ante: 10, topUpBelow: 3000, topUpTo: 3700, rebuy: 'automatic', rakePercent: 3, rakeCap: 200 } },
  { name: 'mixed stacks 20..200 BB, 2 BB straddle, ante 5', o: { stacksFn: (n) => Array.from({ length: n }, (_, i) => [2000, 5000, 10000, 20000, 3700, 15000, 8000, 2500][i]), minBuyIn: 2000, maxBuyIn: 20000, straddle: 200, ante: 5, rakePercent: 5, rakeCap: 300, rebuy: 'automatic' } },
  { name: 'short-handed: three seated, players join and leave', o: { stacksFn: (n) => Array.from({ length: n }, (_, i) => (i < 3 ? 10000 : 0)), rebuy: 'automatic', rakePercent: 5, rakeCap: 300, rakeCapsByPlayers: { 2: 50, 3: 100 } } },
  { name: 'heads-up only, no events', o: { stacksFn: (n) => Array.from({ length: n }, (_, i) => (i < 2 ? 10000 : 0)), rebuy: 'automatic', rakePercent: 5, rakeCap: 50 }, events: false },
  { name: 'blinds 25/50, 100 BB, 4 BB straddle, passive', o: { sb: 25, bb: 50, stack: 5000, minBuyIn: 1000, maxBuyIn: 5000, straddle: 200, rakePercent: 5, rakeCap: 150, rebuy: 'automatic' }, policy: 'passive' },
];
const coverage = {};
for (const formatId of C.CASH_FORMATS) {
  test(formatId + ': at least ' + PER_FORMAT + ' audited hands across ' + CONFIGS.length + ' configurations; every hand agrees with the independent rules engine; accounting reconciles', () => {
    const per = Math.ceil(PER_FORMAT / CONFIGS.length), seats = GF.FORMATS[formatId].maxSeats, agg = { hands: 0, problems: 0, byConfig: [] }, sum = {};
    CONFIGS.forEach((c, k) => {
      const o = { format: formatId, ...c.o }; if (o.stacksFn) { o.stacks = o.stacksFn(seats); delete o.stacksFn; }
      const { setup } = C.cashFromOptions(o);
      const r = C.runSession({ setup, seed: 1000 + k * 17 + seats, hands: per, events: c.events !== false, policy: c.policy || ['mixed', 'aggressive', 'passive'][k % 3] });
      assert.equal(r.hands, per, c.name + ': hands played'); assert.equal(r.audit.problems, 0, c.name + ': ' + JSON.stringify(r.audit.firstProblems.slice(0, 3)));
      assert.equal(r.report.reconciled, true, c.name);
      assert.equal(r.audit.rakeTotal, r.report.rakeTotal, c.name + ': audit rake = session rake');
      agg.hands += r.hands; agg.problems += r.audit.problems;
      for (const [key, v] of Object.entries(r.audit.stats)) if (typeof v === 'number') sum[key] = key.startsWith('max') ? Math.max(sum[key] || 0, v) : (sum[key] || 0) + v;
      for (const [key, v] of Object.entries(r.report.counts)) sum['session.' + key] = (sum['session.' + key] || 0) + v;
      agg.byConfig.push({ name: c.name, hands: r.hands, rake: r.report.rakeTotal, problems: r.audit.problems, counts: r.report.counts, players: r.audit.stats.playersPerHand });
    });
    assert.ok(agg.hands >= PER_FORMAT, 'hands ' + agg.hands);
    // every rule area was actually exercised
    const need = { showdowns: 1000, foldOuts: 500, sidePotHands: 500, splitPots: 20, oddChipSplits: 1, allInHands: 500, headsUpHands: 200, straddles: 1000, straddleSkippedShort: 1, straddleOptionsUsed: 100, rakedHands: 1000, rakeCapped: 100, noFlopNoDrop: 100, rakedSidePotHands: 100, sittingOutHands: 50,
      'session.joins': 20, 'session.leaves': 20, 'session.sitOuts': 20, 'session.sitIns': 20, 'session.rebuysAuto': 50, 'session.rebuysManual': 1, 'session.topUps': 20, 'session.bustedWaiting': 1 };
    if (QUICK) for (const k of Object.keys(need)) need[k] = Math.min(need[k], 1);
    for (const [k, min] of Object.entries(need)) assert.ok((sum[k] || 0) >= min, formatId + ': ' + k + ' = ' + (sum[k] || 0) + ' (need ' + min + ')');
    coverage[formatId] = { hands: agg.hands, problems: agg.problems, coverage: sum, configurations: agg.byConfig };
  });
}

test('long session: one table plays 20,000 consecutive cash hands per format with seats changing; audit clean, accounting reconciles', () => {
  for (const formatId of C.CASH_FORMATS) {
    const { setup } = C.cashFromOptions({ format: formatId, straddle: 200, rakePercent: 5, rakeCap: 300, rebuy: 'automatic', topUpBelow: 6000, topUpTo: 10000 });
    const hands = QUICK ? 3000 : 20000, r = C.runSession({ setup, seed: 4242, hands, events: true, policy: 'mixed' });
    assert.equal(r.hands, hands); assert.equal(r.audit.problems, 0, JSON.stringify(r.audit.firstProblems.slice(0, 3))); assert.equal(r.report.reconciled, true);
    assert.ok(r.session.t.history.length <= 250, 'bounded history'); assert.ok(r.session.journal.length <= 5000, 'bounded journal');
    coverage[formatId + '-long'] = { hands: r.hands, actions: r.actions, rake: r.report.rakeTotal, counts: r.report.counts };
  }
});

test('determinism: the same seed and configuration replay identically', () => {
  const { setup } = C.cashFromOptions({ format: 'cash-6max', straddle: 200, rakePercent: 5, rakeCap: 300, rebuy: 'automatic' });
  const a = C.runSession({ setup, seed: 5, hands: 500, events: true }), b = C.runSession({ setup, seed: 5, hands: 500, events: true });
  assert.deepEqual(a.report, b.report); assert.equal(a.actions, b.actions);
});

test('engine separation: the cash simulator uses only the bundled simulator modules (no solver, no external engine)', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'sim-cash.js'), 'utf8');
  const reqs = [...src.matchAll(/require\('([^']+)'\)/g)].map((m) => m[1]).sort();
  assert.deepEqual(reqs, ['./engine.js', './game-format.js', './sim-audit.js', './sim-tournament.js']);
  assert.ok(!/solver|native|5\.24|child_process|net\.|http/i.test(src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')), 'no solver or external connection in code');
  assert.equal(GF.statusOf('cash-8max').engineConnection, 'disabled');
});

test.after(() => {
  const dir = process.env.M3_EVIDENCE_DIR; if (!dir) return;
  fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'cash-headless-coverage.json'), JSON.stringify({ perFormatTarget: PER_FORMAT, quick: QUICK, results: coverage }, null, 2));
});
