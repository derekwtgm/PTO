'use strict';
// 0.37.0 Milestone 1: the unified game-state model (src/game-state.js). Random complete hands are played by the independent rules engine
// (hand-ledger.js) for every registered format; every intermediate state must validate, serialize, deserialize identically and follow
// its predecessor. Then each kind of invalid state is refused with its own code.
const test = require('node:test'), assert = require('node:assert/strict');
const GF = require('../src/game-format.js'), GS = require('../src/game-state.js'), LG = require('../src/hand-ledger.js');

function rng(seed) { let s = seed >>> 0; return () => { s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0; s ^= s >>> 12; return (s >>> 0) / 4294967296; }; }
const codes = (r) => r.errors.map((e) => e.code);
const ledgerFor = (cfg, stacks) => new LG.HandLedger({ seats: cfg.maxSeats, button: cfg.dealerSeat, stacks: stacks || cfg.seats.map((s) => (s.occupied && !s.sittingOut ? s.stack : 0)), sb: cfg.blinds.small, bb: cfg.blinds.big, ante: cfg.ante.type === 'per-player' ? cfg.ante.amount : 0 });

/** Play one random hand; returns every state (validated by the caller). */
function playHand(cfg, r, meta) {
  const L = ledgerFor(cfg, meta.stacks), deck = Array.from({ length: 52 }, (_, i) => i).sort(() => r() - 0.5), states = [];
  let rev = meta.revision; const snap = () => states.push(GS.fromLedger(L, cfg, { tableId: meta.tableId, handId: meta.handId, revision: rev++ }));
  snap();
  let card = 0;
  for (let guard = 0; guard < 200 && L.status !== 'complete'; guard++) {
    if (L.status === 'betting') {
      const l = L.legal(), x = r(); let a;
      if (l.canRaise && x < 0.2) a = { type: 'raise', amount: x < 0.05 ? l.maxRaiseTo : Math.min(l.maxRaiseTo, l.minRaiseTo + Math.floor(r() * 3) * cfg.blinds.big) };
      else if (l.canFold && x > 0.8) a = { type: 'fold' }; else a = { type: l.canCheck ? 'check' : 'call' };
      L.apply({ seat: L.actor, ...a });
    } else if (L.status === 'awaiting-board') { const need = L.street === 0 ? 3 : 1; L.dealBoard(deck.slice(5 + 16 + card, 5 + 16 + card + need)); card += need; }
    else if (L.status === 'showdown') { const hole = []; for (let i = 0; i < L.n; i++) hole[i] = [deck[2 * i], deck[2 * i + 1]]; L.showdown(hole); }
    snap();
  }
  assert.equal(L.status, 'complete'); return states;
}

for (const id of GF.FORMAT_IDS) {
  test(id + ': random hands from the rules engine validate, serialize round-trip and chain (revisions, hands, button, eliminations)', () => {
    const r = rng(id.length * 7919 + 13);
    for (let table = 0; table < 6; table++) {
      const cfg = GF.defaults(id);
      if (table % 3 === 1) { cfg.seats[cfg.maxSeats - 1] = { seatId: cfg.maxSeats - 1, occupied: false, stack: 0, sittingOut: false }; }   // an empty seat
      if (table % 3 === 2) cfg.seats.forEach((s, i) => { s.stack = 300 + 400 * i; });   // uneven stacks: all-ins, side pots, eliminations
      if (cfg.classification === 'tournament') { cfg.tournament.startingStack = Math.max(...cfg.seats.map((s) => s.stack)); }
      assert.equal(GF.validate(cfg).ok, true, JSON.stringify(GF.validate(cfg).errors));
      let stacks = cfg.seats.map((s) => (s.occupied ? s.stack : 0)), prev = null, revision = 0;
      for (let hand = 1; hand <= 12; hand++) {
        const dealt = stacks.filter((s, i) => s > 0 && cfg.seats[i].occupied).length; if (dealt < 2) break;
        const states = playHand(cfg, r, { tableId: 'T' + table, handId: hand, revision, stacks });
        for (const s of states) {
          const v = GS.validate(s, cfg); assert.equal(v.ok, true, id + ' hand ' + hand + ' rev ' + s.revision + ': ' + JSON.stringify(v.errors));
          const text = GS.serialize(s, cfg); assert.deepEqual(GS.deserialize(text, cfg), JSON.parse(text)); assert.equal(GS.serialize(GS.deserialize(text, cfg), cfg), text);
          // within a hand both states belong to this hand's table configuration; across hands the seating may change (a broke cash player
          // leaves), so each state was validated against its own configuration above and the step is checked without one
          if (prev) { const t = GS.validateTransition(prev, s, prev.handId === s.handId ? cfg : undefined); assert.equal(t.ok, true, id + ' transition to hand ' + hand + ' rev ' + s.revision + ': ' + JSON.stringify(t.errors)); }
          prev = s;
        }
        const last = states[states.length - 1]; revision = last.revision + 1;
        stacks = last.settledStacks.slice();
        if (cfg.classification === 'cash') stacks = stacks.map((v, i) => (cfg.seats[i].occupied && v === 0 ? 0 : v));   // a broke cash player leaves
        // the next button: moving button over the players dealt in next
        const n = cfg.maxSeats; let d = cfg.dealerSeat; for (let k = 1; k <= n; k++) { const j = (d + k) % n; if (stacks[j] > 0) { d = j; break; } } cfg.dealerSeat = d;
        if (cfg.classification === 'cash') stacks.forEach((v, i) => { if (v === 0 && cfg.seats[i].occupied) cfg.seats[i] = { seatId: i, occupied: false, stack: 0, sittingOut: false }; });
      }
    }
  });
}

/** A valid mid-hand state to break: eight-max tournament, button 0, UTG to act preflop. */
function base(id = 'tournament-8max') { const cfg = GF.defaults(id); const L = ledgerFor(cfg); return { cfg, s: GS.fromLedger(L, cfg, { tableId: 'T1', handId: 3, revision: 10 }), L }; }
const broken = (f, id) => { const { cfg, s } = base(id); const x = JSON.parse(JSON.stringify(s)); f(x); return codes(GS.validate(x, cfg)); };

test('the opening state carries positions, blinds, the computed pot and the first actor', () => {
  for (const [id, pot] of [['tournament-8max', 230], ['tournament-6max', 210], ['cash-8max', 150], ['cash-6max', 150]]) {
    const { cfg, s } = base(id); assert.equal(GS.validate(s, cfg).ok, true);
    assert.equal(s.pot, pot); assert.equal(s.pot, GF.startingPot(cfg)); assert.equal(s.seats[s.bbSeat].position, 'BB'); assert.equal(s.seats[s.currentActor].position, 'UTG');
    assert.equal(s.toCall, 100); assert.deepEqual(s.legalActions, ['fold', 'call', 'raise']); assert.equal(s.minRaiseTo, 200); assert.equal(s.handComplete, false);
  }
});

test('invalid states are refused with specific codes', () => {
  assert.ok(broken((x) => { x.seats.pop(); }).includes('incorrect-seat-count'), 'stack/seat array length');
  assert.ok(broken((x) => { x.startingStacks.pop(); }).includes('incorrect-stack-length'));
  assert.ok(broken((x) => { x.seats[4].seatId = 3; }).includes('duplicate-seat-id'));
  assert.ok(broken((x) => { x.currentActor = 1; }).includes('invalid-amount-to-call') || broken((x) => { x.currentActor = 1; }).includes('invalid-legal-actions'), 'wrong actor shows in the amounts');
  assert.ok(broken((x) => { x.currentActor = 9; }).includes('invalid-current-actor'));
  assert.ok(broken((x) => { x.seats[3].status = 'folded'; }).includes('invalid-current-actor'), 'a folded seat cannot act');
  assert.ok(broken((x) => { x.dealerSeat = 11; }).includes('invalid-dealer'));
  assert.ok(broken((x) => { x.sbSeat = 2; x.bbSeat = 3; }).includes('invalid-blind-assignment'));
  assert.ok(broken((x) => { x.seats[5].position = 'CO'; }).includes('invalid-position'));
  assert.ok(broken((x) => { x.seats[5].stack = -10; }).includes('negative-stack'));
  assert.ok(broken((x) => { x.seats[5].contribution = -1; }).includes('invalid-contribution'));
  assert.ok(broken((x) => { x.seats[5].contribution += 50; x.pot += 50; }).includes('chip-accounting'), 'contribution not matched by the stack');
  assert.ok(broken((x) => { x.pot += 1; }).includes('chip-accounting'));
  assert.ok(broken((x) => { x.seats[2].streetBet = 500; }).includes('invalid-contribution'), 'bet above contribution');
  assert.ok(broken((x) => { x.seats[6].status = 'empty'; }).includes('contradictory-seat-status'), 'empty seat with chips');
  assert.ok(broken((x) => { x.seats[6] = { ...x.seats[6], status: 'eliminated' }; }).includes('contradictory-seat-status'));
  assert.ok(broken((x) => { x.toCall = 0; }).includes('invalid-amount-to-call'));
  assert.ok(broken((x) => { x.legalActions = ['check', 'raise']; }).includes('invalid-legal-actions'));
  assert.ok(broken((x) => { x.minRaiseTo = 100; }).includes('invalid-minimum-raise'));
  assert.ok(broken((x) => { x.board = [1, 2, 3]; }).includes('invalid-board'), 'flop cards preflop');
  assert.ok(broken((x) => { x.phase = 'complete'; }).length > 0);
  assert.ok(broken((x) => { x.formatId = 'tournament-6max'; }).includes('format-mismatch'));
  assert.ok(broken((x) => { x.formatId = 'tournament-12max'; }).includes('unsupported-format'));
  assert.ok(broken((x) => { x.schemaVersion = 2; }).includes('schema-version-unsupported'));
  assert.ok(broken((x) => { x.seats[2] = { seatId: 2, status: 'eliminated', stack: 0, streetBet: 0, contribution: 0, position: null }; }, 'cash-8max').includes('contradictory-seat-status'), 'no eliminations in cash');
  assert.throws(() => GS.deserialize('{"schema":"eightmax-game-state","extra":1}'), { code: 'unknown-field' });
  assert.throws(() => GS.deserialize('not json'), { code: 'malformed' });
  const { cfg, s } = base(); assert.throws(() => GS.serialize({ ...s, pot: 0 }, cfg), { code: 'chip-accounting' });
});

test('stale revisions and invalid hand transitions are refused', () => {
  const { cfg, s, L } = base();
  L.apply({ seat: L.actor, type: 'fold' }); const s2 = GS.fromLedger(L, cfg, { tableId: 'T1', handId: 3, revision: 11 });
  assert.equal(GS.validateTransition(s, s2, cfg).ok, true);
  assert.equal(codes(GS.validateTransition(s2, s, cfg))[0], 'stale-revision', 'an older state after a newer one');
  assert.equal(codes(GS.validateTransition(s, { ...s }, cfg))[0], 'stale-revision', 'the same revision twice');
  const unfold = JSON.parse(JSON.stringify(s)); unfold.revision = 12;
  assert.ok(codes(GS.validateTransition(s2, unfold, cfg)).includes('contradictory-seat-status'), 'a folded player returning');
  const newHand = JSON.parse(JSON.stringify(s)); newHand.handId = 4; newHand.revision = 12;
  assert.ok(codes(GS.validateTransition(s2, newHand, cfg)).includes('invalid-hand-transition'), 'a new hand before the previous one is complete');
  const other = JSON.parse(JSON.stringify(s2)); other.revision = 12; other.tableId = 'T2';
  assert.ok(codes(GS.validateTransition(s2, other, cfg)).includes('invalid-transition'));
  const older = JSON.parse(JSON.stringify(s2)); older.revision = 12; older.handId = 2;
  assert.ok(codes(GS.validateTransition(s2, older, cfg)).includes('invalid-hand-transition'));
});
