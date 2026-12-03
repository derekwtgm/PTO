'use strict';
// EightMax Test Workbench 0.37.0 Milestone 2: six-max and eight-max tournament SIMULATOR.
//   setup (game-format -> simulator), complete headless tournaments under the independent audit (sim-audit.js: hand-ledger rules engine
//   + position-map), targeted rules situations (heads-up, empty seats, rotation, side pots, split pots), and that the audit DETECTS
//   injected simulator defects (a check that cannot fail proves nothing).
const test = require('node:test'), assert = require('node:assert/strict');
const EM = require('../src/engine.js'), ST = require('../src/sim-tournament.js'), AU = require('../src/sim-audit.js'), PM = require('../src/position-map.js'), GF = require('../src/game-format.js');

const play = (t, pol, maxActions = 200000) => {
  let n = 0;
  while (n < maxActions) {
    if (t.status !== 'playing') { if (t.startHand() === false) break; continue; }
    const d = pol.decide(t); t.execute(t.request(d.type, d.amount, n + 1), n + 1); n++;
  }
  return n;
};

test('setup: both tournament formats build a validated simulator setup with the chosen stack, blinds and ante', () => {
  for (const [format, n] of [['tournament-6max', 6], ['tournament-8max', 8]]) {
    const { cfg, setup } = ST.setupFromOptions({ format, stack: 3000, sb: 25, bb: 50, ante: 5 });
    assert.equal(GF.validate(cfg).ok, true); assert.equal(setup.seats, n); assert.equal(setup.formatId, format);
    assert.deepEqual(setup.stacks, Array(n).fill(3000)); assert.deepEqual(setup.blinds, { sb: 25, bb: 50, ante: 5 }); assert.deepEqual(setup.emptySeats, []);
    assert.equal(setup.startingPot, 25 + 50 + 5 * n);
    const t = ST.newTable(1, 1, setup); assert.equal(t.players.length, n); t.startHand();
    assert.equal(t.players.reduce((a, p) => a + p.stack + p.total, 0), 3000 * n); assert.equal(t.pot(), 75 + 5 * n);
  }
  const none = ST.setupFromOptions({ format: 'tournament-6max', ante: 0 }).setup; assert.equal(none.blinds.ante, 0);
  assert.equal(ST.setupFromOptions({}).setup.formatId, 'tournament-8max', 'the default format is the eight-max baseline');
});

test('setup: refusals carry a specific code (cash, unknown format, wrong seat count, too few players, blinds, sitting out)', () => {
  const code = (f) => { try { f(); } catch (e) { return e.code; } return 'accepted'; };
  assert.equal(code(() => ST.setupFromOptions({ format: 'cash-6max' })), 'feature-not-implemented');
  assert.equal(code(() => ST.setupFromOptions({ format: 'tournament-9max' })), 'unsupported-format');
  assert.equal(code(() => ST.setupFromOptions({ format: 'tournament-6max', stacks: [1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000] })), 'incorrect-seat-count');
  assert.equal(code(() => ST.setupFromOptions({ format: 'tournament-6max', stacks: [1000, 0, 0, 0, 0, 0] })), 'invalid-player-count');
  assert.notEqual(code(() => ST.setupFromOptions({ format: 'tournament-6max', sb: 200, bb: 100 })), 'accepted');
  assert.equal(code(() => ST.setupFromOptions({ format: 'tournament-6max', stack: 200000 })), 'invalid-stack');
  const cfg = GF.defaults('tournament-6max'); cfg.seats[2].sittingOut = true; assert.equal(code(() => ST.simulatorSetup(cfg)), 'feature-not-implemented');
});

test('setup: empty seats are skipped by the first button and never dealt in', () => {
  const { setup } = ST.setupFromOptions({ format: 'tournament-6max', stacks: [0, 1500, 0, 1500, 1500, 0] });
  assert.deepEqual(setup.emptySeats, [0, 2, 5]); assert.equal(setup.dealerSeat, 1);
  const t = ST.newTable(1, 5, setup, { audit: true }); t.startHand();
  assert.equal(t.dealer, 1); assert.equal(t.sb, 3); assert.equal(t.bb, 4);
  for (const i of [0, 2, 5]) { assert.equal(t.players[i].cards.length, 0); assert.equal(t.players[i].total, 0); }
  assert.deepEqual(t.audit.positions(), [null, 'BTN', null, 'SB', 'BB', null]);
  play(t, new ST.ScriptedPolicy(5)); assert.equal(t.tournamentComplete, true); assert.equal(t.audit.problemCount, 0, JSON.stringify(t.audit.problems.slice(0, 3)));
});

test('six-max positions for every button seat equal the Milestone 1 position service and the rules engine', () => {
  for (let b = 0; b < 6; b++) {
    const { setup } = ST.setupFromOptions({ format: 'tournament-6max', stack: 2000, dealerSeat: b }); const t = ST.newTable(1, 7 + b, setup, { audit: true }); t.startHand();
    const a = PM.assign(Array.from({ length: 6 }, (_, i) => ({ seatId: i, status: 'active' })), b);
    assert.equal(t.dealer, b); assert.equal(t.sb, a.sbSeat); assert.equal(t.bb, a.bbSeat); assert.equal(t.actor, a.preflopOrder[0]);
    assert.deepEqual(t.audit.positions(), Array.from({ length: 6 }, (_, i) => a.positionOf[i]));
    assert.deepEqual(new Set(t.audit.positions()), new Set(['BTN', 'SB', 'BB', 'UTG', 'HJ', 'CO']));
    assert.equal(t.audit.problemCount, 0);
  }
});

test('heads-up: the button posts the small blind and acts first preflop, the big blind acts first after the flop', () => {
  for (const format of ['tournament-6max', 'tournament-8max']) {
    const n = format === 'tournament-6max' ? 6 : 8, stacks = Array(n).fill(0); stacks[1] = 3000; stacks[n - 2] = 3000;
    const { setup } = ST.setupFromOptions({ format, stacks, sb: 50, bb: 100, ante: 0 }); const t = ST.newTable(1, 3, setup, { audit: true }); t.startHand();
    assert.equal(t.sb, t.dealer); assert.equal(t.actor, t.dealer); assert.notEqual(t.bb, t.dealer);
    t.execute(t.request('call', 0, 1), 1); t.execute(t.request('check', 0, 2), 2); assert.equal(t.street, 'flop'); assert.equal(t.actor, t.bb);
    assert.equal(t.audit.problemCount, 0, JSON.stringify(t.audit.problems));
  }
});

test('headless tournaments: 6-max and 8-max, three scripted styles, varied stacks / blinds / antes / empty seats - all complete, every hand audited, no problem', () => {
  const agg = { hands: 0, sidePotHands: 0, maxSidePots: 0, multiwayAllIns: 0, splitPots: 0, headsUpHands: 0, eliminations: 0, showdowns: 0, foldOuts: 0, streetsChecked: 0 }; let tours = 0;
  for (const format of ['tournament-6max', 'tournament-8max']) for (const style of ['mixed', 'aggressive', 'passive']) for (let seed = 1; seed <= 12; seed++) {
    const n = format === 'tournament-6max' ? 6 : 8, rng = new EM.RNG(seed * 31 + n);
    const stacks = Array.from({ length: n }, (_, i) => (seed % 4 === 0 && i % 3 === 2 ? 0 : 500 + Math.floor(rng.next() * 40) * 100));
    if (stacks.filter((x) => x > 0).length < 2) stacks[0] = stacks[1] = 1000;
    const sb = [25, 50, 100][seed % 3], bb = sb * 2, ante = [0, sb / 5, sb / 2][seed % 3];
    const { setup } = ST.setupFromOptions({ format, stacks, sb, bb, ante });
    const r = ST.runTournament({ setup, seed, policy: style });
    assert.equal(r.complete, true, format + ' ' + style + ' ' + seed); assert.notEqual(r.winner, null);
    assert.equal(r.finalStacks.reduce((a, b) => a + b, 0), stacks.reduce((a, b) => a + b, 0), 'chip conservation');
    assert.equal(r.audit.problems, 0, format + ' ' + style + ' seed ' + seed + ': ' + JSON.stringify(r.audit.firstProblems.slice(0, 3)));
    assert.equal(r.eliminationOrder.length + setup.emptySeats.length, n - 1, 'every player but the winner was eliminated exactly once');
    for (const k of Object.keys(agg)) agg[k] = k === 'maxSidePots' ? Math.max(agg[k], r.audit.stats[k]) : agg[k] + r.audit.stats[k];
    tours++;
  }
  // the scripted policy must actually produce the situations the audit is meant to verify
  assert.equal(tours, 72); assert.ok(agg.sidePotHands > 20, JSON.stringify(agg)); assert.ok(agg.maxSidePots >= 3, JSON.stringify(agg)); assert.ok(agg.multiwayAllIns > 20);
  assert.ok(agg.splitPots > 0); assert.ok(agg.headsUpHands > 100); assert.ok(agg.showdowns > 100 && agg.foldOuts > 100); assert.ok(agg.streetsChecked > 300);
});

test('chips are conserved after EVERY hand and button rotation skips eliminated seats (hand-by-hand check, 6-max)', () => {
  const { setup } = ST.setupFromOptions({ format: 'tournament-6max', stack: 3000 }); const t = ST.newTable(1, 99, setup, { audit: true }), pol = new ST.ScriptedPolicy(99, 'mixed');
  let prev = null, hands = 0, n = 0;
  while (n < 50000) {
    if (t.status !== 'playing') {
      if (t.status === 'complete') { assert.equal(t.players.reduce((a, p) => a + p.stack, 0), 18000); t.validate(); }
      const funded = t.players.map((p, i) => (p.stack > 0 ? i : -1)).filter((i) => i >= 0), before = t.dealer;
      if (t.startHand() === false) break; hands++;
      if (prev !== null) { let k = (before + 1) % 6; while (!funded.includes(k)) k = (k + 1) % 6; assert.equal(t.dealer, k, 'hand ' + t.hand); }
      prev = t.dealer; continue;
    }
    const d = pol.decide(t); t.execute(t.request(d.type, d.amount, ++n), n);
  }
  assert.equal(t.tournamentComplete, true); assert.ok(hands > 5); assert.equal(t.audit.problemCount, 0, JSON.stringify(t.audit.problems.slice(0, 3)));
});

/* ---------------- the audit detects defects (mutation tests) ---------------- */
function mutated(format, seed, inject) {
  const { setup } = ST.setupFromOptions({ format, stack: 1500 }); const t = ST.newTable(1, seed, setup);
  inject(t); const audit = AU.attach(t, { emptySeats: setup.emptySeats });
  // the engine's own self-check may also stop a corrupted table (an exception); the audit must have reported the defect by then
  try { play(t, new ST.ScriptedPolicy(seed), 20000); } catch (e) { audit.engineError = e.message; }
  audit.injected = !!t.injected; return audit;
}
const codes = (a) => { assert.equal(a.injected, true, 'the injected defect never fired (vacuous test)'); return [...new Set(a.problems.map((p) => p.code))]; };
for (const format of ['tournament-6max', 'tournament-8max']) {
  test(format + ': the audit detects injected simulator defects (payout, chip creation, button, actor, blinds, eliminated player returning)', () => {
    // payout: one chip moves from the winner to another seat after the hand (pot awarded wrongly)
    let a = mutated(format, 3, (t) => { const ex = t.execute.bind(t); t.execute = (r, now) => { ex(r, now); if (t.status === 'complete' && !t.done) { t.done = t.injected = true; const w = t.awards.findIndex((x) => x > 0), o = (w + 1) % t.players.length; t.players[w].stack -= 1; t.players[o].stack += 1; } }; });
    assert.ok(codes(a).includes('settlement'), codes(a).join());
    // chip creation
    a = mutated(format, 4, (t) => { const ex = t.execute.bind(t); t.execute = (r, now) => { ex(r, now); if (t.status === 'complete' && !t.done) { t.done = t.injected = true; t.players[t.awards.findIndex((x) => x > 0)].stack += 7; } }; });
    assert.ok(codes(a).includes('chip-conservation'), codes(a).join());
    // the button skips a seat (first hand with at least three players after the first hand)
    a = mutated(format, 5, (t) => { const sh = t.startHand.bind(t); t.startHand = () => { if (t.hand >= 1 && !t.injected && t.players.filter((p) => p.stack > 0).length >= 3) { t.injected = true; const n = t.players.length; let k = (t.dealer + 1) % n; while (!(t.players[k].stack > 0)) k = (k + 1) % n; t.dealer = k; }   /* the button moves two players on */ return sh(); }; });
    assert.ok(codes(a).includes('dealer'), codes(a).join());
    // the simulator asks the wrong player once
    a = mutated(format, 6, (t) => { const ex = t.execute.bind(t); let once = false; t.execute = (r, now) => { ex(r, now); if (!once && t.status === 'playing' && t.hand >= 2) { const live = t.players.map((p, i) => (!p.folded && p.stack > 0 && i !== t.actor && p.cards.length ? i : -1)).filter((i) => i >= 0); if (live.length) { once = t.injected = true; t.actor = live[0]; } } }; });
    assert.ok(codes(a).includes('action-order'), codes(a).join());
    // the table posts a bigger big blind than configured from hand 2
    a = mutated(format, 7, (t) => { const sh = t.startHand.bind(t); t.startHand = () => { if (t.hand === 1) { t.injected = true; t.blinds = { ...t.blinds, bb: t.blinds.bb * 2 }; } return sh(); }; });
    assert.ok(codes(a).some((c) => c === 'forced-bets' || c === 'pot' || c === 'legal-actions'), codes(a).join());
    // an eliminated player is given chips (from the leader, so the total is unchanged) and dealt in again
    a = mutated(format, 8, (t) => { const sh = t.startHand.bind(t); let done = false; t.startHand = () => { const z = t.players.findIndex((p) => p.stack === 0); if (!done && t.hand > 1 && z >= 0) { done = t.injected = true; const top = t.players.reduce((m, p, i) => (p.stack > t.players[m].stack ? i : m), 0); t.players[top].stack -= 300; t.players[z].stack += 300; } return sh(); }; });
    assert.ok(codes(a).some((c) => c === 'stack-carry' || c === 'eliminated-returned'), codes(a).join());
  });
}

test('an unmodified table produces no audit problem with the same seeds (control for the mutation tests)', () => {
  for (const format of ['tournament-6max', 'tournament-8max']) for (const seed of [3, 4, 5, 6, 7, 8]) { const a = mutated(format, seed, (t) => { t.injected = true; }); assert.equal(a.problemCount, 0, format + ' ' + seed + ' ' + JSON.stringify(a.problems.slice(0, 2))); }
});

test('the eight-max table without a setup is the unchanged Milestone 4.0 table (no audit unless attached; same deal for the same seed)', () => {
  const a = new EM.Table(3, 77, 8, { persistentStacks: true, blinds: { sb: 50, bb: 100, ante: 10 } }), b = new EM.Table(3, 77, 8, { persistentStacks: true, blinds: { sb: 50, bb: 100, ante: 10 } });
  AU.attach(b); a.startHand(); b.startHand();
  assert.equal(a.audit, undefined); assert.deepEqual(a.players.map((p) => p.cards), b.players.map((p) => p.cards)); assert.equal(a.dealer, b.dealer); assert.equal(b.audit.problemCount, 0);
});
