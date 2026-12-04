'use strict';
// 0.37.0 Milestone 1: the game-format configuration model (src/game-format.js) - formats, invalid player counts and combinations, the
// starting pot computed from the players dealt in, saving, loading, schema versions, corrupted files and the migration of 0.36.2 settings.
const test = require('node:test'), assert = require('node:assert/strict');
const GF = require('../src/game-format.js');

const codes = (r) => r.errors.map((e) => e.code);
const edit = (id, f) => { const c = GF.defaults(id); f(c); return c; };

test('the four registered formats validate with their defaults; nothing else is registered', () => {
  assert.deepEqual(GF.FORMAT_IDS.slice().sort(), ['cash-6max', 'cash-8max', 'tournament-6max', 'tournament-8max']);
  for (const id of GF.FORMAT_IDS) {
    const c = GF.defaults(id), r = GF.validate(c);
    assert.equal(r.ok, true, id + ': ' + JSON.stringify(r.errors));
    assert.equal(c.maxSeats, id.endsWith('6max') ? 6 : 8); assert.equal(c.seats.length, c.maxSeats);
    assert.equal(c.classification, id.startsWith('cash') ? 'cash' : 'tournament');
    assert.equal(r.derived.activePlayerCount, c.maxSeats); assert.deepEqual(r.derived.emptySeats, []);
    assert.equal(c.rake.enabled, false); assert.equal(c.straddle.enabled, false);
    if (c.classification === 'tournament') { assert.equal(c.tournament.payouts.enabled, false); assert.equal(c.cash, null); assert.equal(c.tournament.eliminations, true); }
    else { assert.equal(c.cash.rebuys.enabled, false); assert.equal(c.tournament, null); assert.equal(c.ante.type, 'none'); }
  }
  assert.throws(() => GF.defaults('tournament-9max'), { code: 'unsupported-format' });
  assert.equal(GF.BASELINE_FORMAT, 'tournament-8max');
});

test('eight-max tournament default: SB 0.5 BB, BB 1 BB, individual ante 0.1 BB, starting pot 2.3 BB computed (six players: 2.1 BB)', () => {
  const c = GF.defaults('tournament-8max');
  assert.deepEqual([c.blinds.small, c.blinds.big, c.ante.type, c.ante.amount, c.denomination.chipsPerBigBlind], [50, 100, 'per-player', 10, 100]);
  assert.equal(GF.startingPot(c), 230); assert.equal(GF.validate(c).derived.startingPotBB, 2.3);
  assert.equal(GF.startingPot(GF.defaults('tournament-6max')), 210); assert.equal(GF.validate(GF.defaults('tournament-6max')).derived.startingPotBB, 2.1);
  // six players at an eight-max table (two empty seats) - the pot follows the players dealt in, not the capacity
  const e = edit('tournament-8max', (x) => { x.seats[3] = { seatId: 3, occupied: false, stack: 0, sittingOut: false }; x.seats[6] = { seatId: 6, occupied: false, stack: 0, sittingOut: false }; });
  assert.equal(GF.startingPot(e), 210); assert.equal(GF.nominalStartingPot(e), 210); assert.equal(GF.nominalStartingPot(c, 8), 230);
  // eliminated tournament players post nothing
  const el = edit('tournament-8max', (x) => { x.seats[5].stack = 0; });
  assert.equal(GF.validate(el).ok, true); assert.deepEqual(GF.validate(el).derived.eliminatedSeats, [5]); assert.equal(GF.startingPot(el), 220);
  // short stacks post what they have (the ledger rule)
  const sh = edit('tournament-8max', (x) => { x.seats[1].stack = 30; });   // seat 1 = SB with dealer 0: ante 10 then 20 of the SB
  assert.equal(GF.startingPot(sh), 230 - 30);
  // the number 2.3 is not a stored constant: other blinds give other pots
  const big = edit('tournament-8max', (x) => { x.blinds = { small: 100, big: 200 }; x.ante.amount = 25; x.denomination.chipsPerBigBlind = 200; x.tournament.blindLevels = [{ level: 1, small: 100, big: 200, ante: 25 }]; });
  assert.equal(GF.validate(big).ok, true); assert.equal(GF.startingPot(big), 8 * 25 + 300); assert.equal(GF.validate(big).derived.startingPotBB, 2.5);
  // cash: blinds only
  assert.equal(GF.startingPot(GF.defaults('cash-6max')), 150); assert.equal(GF.startingPot(GF.defaults('cash-8max')), 150);
});

test('invalid player counts are refused', () => {
  assert.deepEqual(codes(GF.validate(edit('tournament-6max', (x) => { x.maxSeats = 8; }))), ['invalid-player-count']);
  assert.ok(codes(GF.validate(edit('tournament-8max', (x) => { x.seats.pop(); }))).includes('invalid-seat-list'));
  assert.ok(codes(GF.validate(edit('cash-6max', (x) => { x.seats.push({ seatId: 6, occupied: true, stack: 100, sittingOut: false }); }))).includes('invalid-seat-list'));
  const one = edit('tournament-6max', (x) => { for (let i = 1; i < 6; i++) x.seats[i] = { seatId: i, occupied: false, stack: 0, sittingOut: false }; });
  assert.ok(codes(GF.validate(one)).includes('invalid-player-count'));
  const zero = edit('tournament-8max', (x) => { x.seats.forEach((s) => { s.sittingOut = true; }); });
  assert.ok(codes(GF.validate(zero)).includes('invalid-player-count'));
  // two players (heads-up) is a valid table state
  const hu = edit('cash-6max', (x) => { for (let i = 2; i < 6; i++) x.seats[i] = { seatId: i, occupied: false, stack: 0, sittingOut: false }; });
  assert.equal(GF.validate(hu).ok, true); assert.equal(GF.validate(hu).derived.activePlayerCount, 2);
});

test('unsupported game formats, schemas and unknown fields are refused', () => {
  assert.deepEqual(codes(GF.validate(edit('tournament-8max', (x) => { x.formatId = 'tournament-10max'; }))), ['unsupported-format']);
  assert.deepEqual(codes(GF.validate(edit('tournament-8max', (x) => { x.formatId = 'spin-3max'; }))), ['unsupported-format']);
  assert.ok(codes(GF.validate(edit('tournament-8max', (x) => { x.schemaVersion = 2; }))).includes('schema-version-unsupported'));
  assert.ok(codes(GF.validate(edit('tournament-8max', (x) => { x.schema = 'something-else'; }))).includes('schema-mismatch'));
  assert.ok(codes(GF.validate(edit('tournament-8max', (x) => { x.bettingStructure = 'pot-limit'; }))).includes('unsupported-betting-structure'));
  assert.ok(codes(GF.validate(edit('tournament-8max', (x) => { x.buttonRule = 'dead'; }))).includes('unsupported-button-rule'));
  assert.ok(codes(GF.validate(edit('tournament-8max', (x) => { x.futureOption = 1; }))).includes('unknown-field'));
  for (const bad of [null, 7, 'x', []]) assert.equal(GF.validate(bad).ok, false);
});

test('invalid combinations of tournament and cash-game settings are refused', () => {
  const C = (id, f) => codes(GF.validate(edit(id, f)));
  assert.ok(C('cash-8max', (x) => { x.classification = 'tournament'; }).includes('classification-mismatch'));
  assert.ok(C('cash-8max', (x) => { x.tournament = GF.defaults('tournament-8max').tournament; }).includes('invalid-combination'), 'cash with tournament block (eliminations, payouts)');
  assert.ok(C('tournament-6max', (x) => { x.cash = GF.defaults('cash-6max').cash; }).includes('invalid-combination'), 'tournament with cash block');
  // 0.37.0 Milestone 3 (justified expectation change): optional cash antes are a Milestone 3 requirement and are now played by the
  // simulator (src/sim-cash.js); a cash game with an individual ante validates. Tournament-only settings stay refused below.
  assert.equal(GF.validate(edit('cash-6max', (x) => { x.ante = { type: 'per-player', amount: 10 }; })).ok, true, 'cash with optional individual antes (M3)');
  assert.ok(C('cash-6max', (x) => { x.ante = { type: 'big-blind-ante', amount: 100 }; }).length > 0, 'big-blind antes stay refused');
  assert.ok(C('cash-6max', (x) => { x.payoffModel = 'icm'; }).includes('invalid-combination'), 'ICM in a cash game');
  assert.ok(C('tournament-8max', (x) => { x.rake.enabled = true; }).includes('invalid-combination'), 'tournament rake');
  assert.ok(C('tournament-8max', (x) => { x.straddle.enabled = true; }).includes('invalid-combination'), 'tournament straddle');
  assert.ok(C('tournament-8max', (x) => { x.denomination.currency = 'USD'; }).includes('invalid-combination'), 'tournament chips with currency');
  assert.ok(C('cash-6max', (x) => { x.seats[2].stack = 0; }).includes('contradictory-seat'), 'cash player with no chips (no eliminations in cash)');
  assert.equal(GF.validate(edit('cash-6max', (x) => { x.denomination.currency = 'EUR'; })).ok, true, 'cash may name a currency');
});

// 0.37.0 Milestone 3 (justified expectation change): rake, the live UTG straddle and rebuys are Milestone 3 cash features and are now
// implemented and validated (tests/sim-cash-0370m3.test.cjs checks their rules); enabling them validates, malformed values are refused.
// The tournament features (payouts, ICM, blind progression, big-blind antes) are NOT part of Milestone 3 and stay refused.
test('unsupported optional features stay disabled: enabling any of them is refused as not implemented', () => {
  const C = (id, f) => codes(GF.validate(edit(id, f)));
  assert.deepEqual(C('cash-6max', (x) => { x.rake = { enabled: true, percent: 5, cap: 300 }; }), [], 'M3: rake');
  assert.deepEqual(C('cash-8max', (x) => { x.straddle = { enabled: true, amount: 200 }; }), [], 'M3: straddle');
  assert.deepEqual(C('cash-8max', (x) => { x.cash.rebuys.enabled = true; }), [], 'M3: rebuys');
  assert.ok(C('cash-6max', (x) => { x.rake = { enabled: true, percent: 12, cap: 300 }; }).includes('invalid-rake'), 'rake above 10 %');
  assert.ok(C('cash-6max', (x) => { x.rake = { enabled: true, percent: 5.125, cap: 300 }; }).includes('invalid-rake'), 'rake with three decimals');
  assert.ok(C('cash-8max', (x) => { x.straddle = { enabled: true, type: 'mississippi', amount: 200 }; }).includes('unsupported-straddle'), 'Mississippi straddle');
  assert.ok(C('cash-8max', (x) => { x.straddle = { enabled: true, amount: 150 }; }).includes('unsupported-straddle'), 'straddle below 2 BB');
  // 0.37.0 Milestone 5 lifts the four tournament reservations (payouts, ICM, blind progression, big-blind ante); each is now validated
  // instead of refused. Until M4 all four were 'feature-not-implemented'. (Expectation change: docs/TEST-EXPECTATION-CHANGES-0.37.0-M5.md)
  assert.ok(C('tournament-8max', (x) => { x.tournament.payouts = { enabled: true, places: [50, 30, 20] }; }).includes('invalid-tournament'), 'M5: places in basis points adding up to 10,000 and a prize pool');
  assert.deepEqual(C('tournament-8max', (x) => { x.tournament.payouts = { enabled: true, prizePool: 1000, places: [5000, 3000, 2000] }; }), [], 'M5: valid payouts');
  assert.ok(C('tournament-8max', (x) => { x.payoffModel = 'icm'; }).includes('invalid-combination'), 'M5: ICM needs payouts');
  assert.deepEqual(C('tournament-8max', (x) => { x.payoffModel = 'icm'; x.tournament.payouts = { enabled: true, prizePool: 1000, places: [6500, 3500] }; }), [], 'M5: ICM with payouts');
  assert.ok(C('tournament-8max', (x) => { x.tournament.blindProgression = 'timed'; }).includes('invalid-tournament'), 'M5: unknown progression');
  assert.ok(C('tournament-8max', (x) => { x.tournament.blindProgression = 'time'; x.tournament.blindLevels.push({ level: 2, small: 100, big: 200, ante: 25 }); }).includes('invalid-tournament'), 'M5: a timed level other than the last needs its seconds');
  assert.deepEqual(C('tournament-8max', (x) => { x.tournament.blindProgression = 'time'; x.tournament.blindLevels[0].seconds = 600; x.tournament.blindLevels.push({ level: 2, small: 100, big: 200, ante: 25 }); }), [], 'M5: two timed levels');
  assert.deepEqual(C('tournament-8max', (x) => { x.ante = { type: 'big-blind-ante', amount: 100 }; x.tournament.blindLevels[0].ante = 100; }), [], 'M5: big-blind ante of one big blind');
  assert.ok(C('tournament-8max', (x) => { x.ante = { type: 'big-blind-ante', amount: 150 }; x.tournament.blindLevels[0].ante = 150; }).includes('invalid-ante'), 'M5: a big-blind ante above the big blind');
  assert.ok(C('cash-8max', (x) => { x.ante = { type: 'big-blind-ante', amount: 100 }; }).includes('feature-not-implemented'), 'the big-blind ante stays a tournament setting');
  assert.ok(C('cash-8max', (x) => { x.payoffModel = 'icm'; }).includes('invalid-combination'), 'no ICM in cash games');
});

test('seat, dealer, blind and ante contradictions are refused', () => {
  const C = (id, f) => codes(GF.validate(edit(id, f)));
  assert.ok(C('tournament-8max', (x) => { x.seats[2].seatId = 1; }).includes('duplicate-seat-id'));
  assert.ok(C('tournament-8max', (x) => { x.seats[2].stack = -5; }).includes('negative-stack'));
  assert.ok(C('tournament-8max', (x) => { x.seats[2].stack = 10.5; }).includes('negative-stack'));
  assert.ok(C('tournament-8max', (x) => { x.seats[2] = { seatId: 2, occupied: false, stack: 500, sittingOut: false }; }).includes('contradictory-seat'));
  assert.ok(C('tournament-8max', (x) => { x.dealerSeat = 8; }).includes('invalid-dealer'));
  assert.ok(C('tournament-8max', (x) => { x.seats[0].stack = 0; }).includes('invalid-dealer'), 'button on an eliminated seat');
  assert.ok(C('tournament-6max', (x) => { x.dealerSeat = 3; x.seats[3] = { seatId: 3, occupied: false, stack: 0, sittingOut: false }; }).includes('invalid-dealer'), 'button on an empty seat');
  assert.ok(C('tournament-8max', (x) => { x.blinds = { small: 200, big: 100 }; }).includes('invalid-blinds'));
  assert.ok(C('tournament-8max', (x) => { x.ante.amount = 100; }).includes('invalid-ante'));
  assert.ok(C('tournament-8max', (x) => { x.ante = { type: 'none', amount: 10 }; }).includes('invalid-ante'));
  assert.ok(C('tournament-8max', (x) => { x.tournament.blindLevels[0].big = 200; }).includes('invalid-tournament'));
  assert.ok(C('tournament-8max', (x) => { x.denomination.chipsPerBigBlind = 50; }).includes('invalid-denomination'));
});

test('configuration saving and loading: round trip for every format; corrupted, edited, unknown-version and invalid files are refused', () => {
  for (const id of GF.FORMAT_IDS) {
    const c = edit(id, (x) => { x.dealerSeat = 1; x.seats[0] = { seatId: 0, occupied: false, stack: 0, sittingOut: false }; });
    const text = GF.save(c), r = GF.load(text);
    assert.equal(r.ok, true, id + ' ' + JSON.stringify(r.errors)); assert.deepEqual(r.config, JSON.parse(GF.canonical(c))); assert.equal(GF.save(r.config), text, 'stable bytes');
  }
  const good = GF.save(GF.defaults('tournament-8max'));
  assert.equal(GF.load(good.replace('"stack": 2500', '"stack": 2501')).errors[0].code, 'corrupted', 'a hand-edited value fails the integrity check');
  assert.equal(GF.load(good.slice(0, good.length - 20)).errors[0].code, 'corrupted', 'truncated');
  assert.equal(GF.load('').errors[0].code, 'corrupted'); assert.equal(GF.load('null').errors[0].code, 'corrupted'); assert.equal(GF.load('\u0000\u0001garbage').errors[0].code, 'corrupted');
  const doc = JSON.parse(good);
  assert.equal(GF.load(JSON.stringify({ ...doc, version: 2 })).errors[0].code, 'schema-version-unsupported');
  assert.equal(GF.load(JSON.stringify({ ...doc, format: 'eightmax-workspace' })).errors[0].code, 'schema-mismatch');
  delete doc.integrity; assert.equal(GF.load(JSON.stringify(doc)).errors[0].code, 'corrupted');
  // a well-formed file whose configuration enables an unimplemented feature is refused (and saving it is refused too)
  // 0.37.0 M3: the example uses a feature that is still unimplemented (tournament payouts); cash rake now saves and loads
  const raked = GF.defaults('cash-6max'); raked.rake = { enabled: true, percent: 5, cap: 300, noFlopNoDrop: true }; assert.equal(GF.load(GF.save(raked)).ok, true, 'M3: a raked cash configuration round-trips');
  // 0.37.0 M5: tournament payouts are implemented; an INVALID payout block is refused (saving too), a valid one round-trips
  const feat = GF.defaults('tournament-8max'); feat.tournament.payouts = { enabled: true, places: [50, 30, 20] };
  assert.throws(() => GF.save(feat), { code: 'invalid-tournament' });
  feat.tournament.payouts = { enabled: true, prizePool: 1000, places: [5000, 3000, 2000] }; assert.equal(GF.load(GF.save(feat)).ok, true, 'M5: payouts round-trip');
  feat.tournament.payouts = { enabled: true, places: [50, 30, 20] };   // M5: invalid again (no pool, not basis points) for the forged-file check
  const body = GF.canonical(feat), forged = JSON.stringify({ format: GF.SAVED_FORMAT, version: 1, integrity: { algorithm: 'fnv1a32-canonical-json', value: GF.fnv1a(body) }, config: JSON.parse(body) });
  assert.equal(GF.load(forged).ok, false); assert.equal(GF.load(forged).errors[0].code, 'invalid-tournament');
  const ver = GF.defaults('tournament-8max'); ver.schemaVersion = 9; const vb = GF.canonical(ver);
  assert.equal(GF.load(JSON.stringify({ format: GF.SAVED_FORMAT, version: 1, integrity: { algorithm: 'fnv1a32-canonical-json', value: GF.fnv1a(vb) }, config: JSON.parse(vb) })).errors[0].code, 'schema-version-unsupported');
});

test('backward compatibility: 0.36.2 settings migrate safely to the eight-max tournament baseline without being modified', () => {
  const none = GF.migrateLegacySettings(undefined);
  assert.equal(none.ok, true); assert.equal(none.config.formatId, 'tournament-8max'); assert.equal(none.derived.startingPot, 230); assert.equal(none.migratedFrom, '0.36.2');
  const legacy = Object.freeze({ sb: 50, bb: 100, ante: 10, seats: 8, track: true, expectedLayout: 'eightmax-8max-v2' });
  const m = GF.migrateLegacySettings(legacy); assert.equal(m.ok, true); assert.deepEqual(GF.defaults('tournament-8max').seats, m.config.seats);
  const six = GF.migrateLegacySettings({ seats: 6, stackChips: 1500 });
  assert.equal(six.ok, true); assert.equal(six.config.formatId, 'tournament-8max', 'the 0.36.2 simulator table is always eight seats'); assert.deepEqual(six.derived.emptySeats, [6, 7]); assert.deepEqual(six.derived.eliminatedSeats, [], 'missing seats are EMPTY, never eliminated');
  assert.equal(six.derived.startingPot, 210); assert.equal(six.config.seats[0].stack, 1500);
  const noAnte = GF.migrateLegacySettings({ ante: 0 }); assert.equal(noAnte.ok, true); assert.equal(noAnte.config.ante.type, 'none'); assert.equal(noAnte.derived.startingPot, 150);
  assert.equal(GF.migrateLegacySettings({ seats: 9 }).ok, false); assert.equal(GF.migrateLegacySettings({ sb: 300, bb: 100 }).ok, false);
  const src = { sb: 25, bb: 50, ante: 5 }, copy = JSON.stringify(src); GF.migrateLegacySettings(src); assert.equal(JSON.stringify(src), copy, 'input unchanged');
});

// 0.37.0 Milestone 2 (justified expectation change): the simulator now plays the six-max tournament as well (src/sim-tournament.js,
// tests/sim-tournament-0370m2.test.cjs). Milestone 1 asserted 'only the eight-max tournament'.
// 0.37.0 Milestone 3 (justified expectation change): the simulator plays both cash formats (src/sim-cash.js,
// tests/sim-cash-0370m3.test.cjs), so all four formats are simulator-implemented. Engine connection stays disabled.
test('feature status matrix: all four formats are simulator-implemented; no engine connection; no format claims engine verification', () => {
  for (const id of GF.FORMAT_IDS) {
    const s = GF.statusOf(id);
    assert.equal(s.configurationSupported, true); assert.equal(s.engineConnection, 'disabled'); assert.equal(s.engineCompatibilityVerified, false);
    assert.equal(s.simulatorImplemented, true, id);
  }
  assert.throws(() => GF.statusOf('cash-9max'), { code: 'unsupported-format' });
  assert.ok(Object.isFrozen(GF.FEATURE_STATUS['cash-6max']));
});
