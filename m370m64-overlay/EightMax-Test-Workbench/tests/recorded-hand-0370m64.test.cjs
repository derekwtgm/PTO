'use strict';
// Milestone 6.4: the recorded-hand format (src/recorded-hand.js): card helpers, canonical form, record keys, the deal from the RNG state,
// validate() and parseJsonl() on good and on corrupt input (corrupt lines, duplicate cards, bad amounts, wrong seats).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const RH = require(path.join(ROOT, 'src', 'recorded-hand.js'));
const HANDS = path.join(ROOT, 'examples', 'solver-analysis', 'hands');
const FIRST = path.join(HANDS, 'first-integration-bb-vs-co-open-2.5.jsonl');
const SAMPLE = path.join(HANDS, 'sample-8max-25bb-independent-mixed-seed21-50.jsonl');

const firstText = fs.readFileSync(FIRST, 'utf8');
const base = () => JSON.parse(firstText.split('\n')[0]);
const codes = (rec) => RH.validate(rec).errors.map((e) => e.code);
function expectInvalid(rec, code, what) {
  const v = RH.validate(rec);
  assert.equal(v.ok, false, what + ': must be refused');
  assert.ok(v.errors.some((e) => e.code === code), what + ': expected ' + code + ', got ' + JSON.stringify(v.errors.slice(0, 4)));
}

test('module: frozen UMD exports, format identity, browser-safe source', () => {
  assert.ok(Object.isFrozen(RH));
  assert.equal(RH.FORMAT, 'eightmax-workbench-recorded-hand');
  assert.equal(RH.VERSION, 1);
  assert.equal(RH.WORKBENCH, '0.37.0-m6.4');
  assert.deepEqual(Object.keys(RH.FORMATS).sort(), ['cash-6max', 'cash-8max', 'tournament-6max', 'tournament-8max']);
  const src = fs.readFileSync(path.join(ROOT, 'src', 'recorded-hand.js'), 'utf8');
  assert.ok(/^[\x09\x0a\x0d\x20-\x7e]*$/.test(src), 'ASCII source');
  for (const bad of ['child_process', 'spawn(', "require('fs')", 'writeFile', 'fetch(', "require('http')", "require('net')"]) assert.ok(!src.includes(bad), 'pure module: ' + bad);
  assert.ok(src.includes('root.WorkbenchRecordedHand'), 'browser global');
});

test('card helpers: 52 cards round-trip, invalid strings refused, uniqueness', () => {
  const all = [];
  for (let c = 0; c < 52; c++) { const s = RH.cardToString(c); assert.equal(RH.cardFromString(s), c); assert.ok(RH.isCard(s)); all.push(s); }
  assert.equal(new Set(all).size, 52);
  assert.equal(RH.cardToString(0), '2c'); assert.equal(RH.cardToString(51), 'As'); assert.equal(RH.cardToString(13), '5d');
  for (const bad of ['', 'A', 'Ax', '1c', 'ac', 'AS', '10c', 'As ', null, undefined, 12]) assert.equal(RH.cardFromString(bad), null, String(bad));
  for (const bad of [-1, 52, 1.5, '3', null]) assert.equal(RH.cardToString(bad), null, String(bad));
  assert.equal(RH.cardsUnique(['As', 'Kd', '2c']), true);
  assert.equal(RH.cardsUnique(['As', 'Kd', 'As']), false);
  assert.equal(RH.cardsUnique(['As', 'Kx']), false);
  assert.equal(RH.cardsUnique('As'), false);
});

test('sha256Hex equals node crypto (ASCII, empty, multi-block, non-ASCII)', () => {
  const inputs = ['', 'abc', 'x'.repeat(55), 'x'.repeat(56), 'y'.repeat(64), 'z'.repeat(1000), 'caf\u00e9 \u2660\u2665', firstText];
  for (const s of inputs) assert.equal(RH.sha256Hex(s), crypto.createHash('sha256').update(s, 'utf8').digest('hex'), 'length ' + s.length);
});

test('canonical form: key order independent of insertion order, toJsonl byte-identical, sha of the line', () => {
  const rec = base();
  const shuffled = JSON.parse(JSON.stringify(rec, Object.keys(rec).reverse()));
  const rev = {}; for (const k of Object.keys(rec).reverse()) rev[k] = rec[k];
  rev.players = rec.players.map((p) => { const o = {}; for (const k of Object.keys(p).reverse()) o[k] = p[k]; return o; });
  assert.equal(RH.toLine(rev), RH.toLine(rec));
  assert.equal(RH.toJsonl([rec]), firstText, 'the example file is in canonical form');
  assert.equal(RH.toJsonl([rec, rec]), firstText + firstText);
  assert.equal(RH.recordSha256(rec), crypto.createHash('sha256').update(firstText.trimEnd()).digest('hex'));
  assert.deepEqual(Object.keys(RH.canonical(rec)).slice(0, 6), ['format', 'version', 'source', 'game', 'hand', 'button']);
  assert.ok(shuffled);
});

test('recordKey: deterministic, ignores replayCheck, changes with the hand', () => {
  const rec = base();
  assert.equal(RH.recordKey(rec), '5:1:23d114c00577');
  const noCheck = base(); delete noCheck.replayCheck; assert.equal(RH.recordKey(noCheck), RH.recordKey(rec));
  const other = base(); other.replayCheck = { ok: false, problems: [{ code: 'x', message: 'y' }] }; assert.equal(RH.recordKey(other), RH.recordKey(rec));
  const changed = base(); changed.actions[4].to = 260; assert.notEqual(RH.recordKey(changed), RH.recordKey(rec));
  assert.match(RH.recordKey(rec), /^\d+:\d+:[0-9a-f]{12}$/);
  assert.equal(RH.recordKey(null).split(':')[0], 'x');
  assert.doesNotThrow(() => RH.recordKey({ source: 5, hand: -1 }));
});

test('dealFromRngState reproduces the hole cards and board of recorded hands', () => {
  const recs = RH.parseJsonl(fs.readFileSync(SAMPLE, 'utf8')).records.concat([base()]);
  assert.ok(recs.length >= 50);
  let checked = 0;
  for (const r of recs) {
    const dealt = r.players.filter((p) => p.dealtIn).map((p) => p.seat);
    const d = RH.dealFromRngState(r.source.rngStateBeforeShuffle, dealt);
    for (const p of r.players) if (p.dealtIn) assert.deepEqual(d.hole[p.seat], p.holeCards, 'hand ' + r.hand + ' seat ' + p.seat);
    assert.deepEqual(d.board.slice(0, r.board.length), r.board, 'hand ' + r.hand + ' board');
    checked++;
  }
  assert.equal(checked, recs.length);
  assert.equal(RH.dealFromRngState(-1, [0, 1]), null);
  assert.equal(RH.dealFromRngState(5, 'x'), null);
});

test('validate: every example record is valid; non-objects are refused without throwing', () => {
  for (const f of fs.readdirSync(HANDS).filter((x) => x.endsWith('.jsonl'))) {
    const p = RH.parseJsonl(fs.readFileSync(path.join(HANDS, f), 'utf8'));
    assert.equal(p.errors.length, 0, f + ': ' + JSON.stringify(p.errors.slice(0, 2)));
    assert.ok(p.records.length >= 1);
    for (const r of p.records) assert.deepEqual(RH.validate(r), { ok: true, errors: [] });
  }
  for (const x of [null, undefined, 5, 'text', [], [base()], true]) {
    let v; assert.doesNotThrow(() => { v = RH.validate(x); });
    assert.equal(v.ok, false); assert.ok(v.errors.length >= 1);
  }
});

test('validate: format, version, unknown fields', () => {
  let r = base(); r.format = 'scratch-sim-hand-record'; expectInvalid(r, 'format-mismatch', 'other format');
  r = base(); r.version = 2; expectInvalid(r, 'unsupported-version', 'version 2');
  r = base(); r.extra = 1; expectInvalid(r, 'unknown-field', 'unknown top-level field');
  r = base(); r.source.wallClock = '2026-01-01'; expectInvalid(r, 'unknown-field', 'unknown source field');
  r = base(); r.game.formatId = 'tournament-9max'; expectInvalid(r, 'unsupported-format', 'unknown game format');
  r = base(); r.game.maxSeats = 6; assert.equal(RH.validate(r).ok, false);
});

test('validate: duplicate and invalid cards', () => {
  let r = base(); r.players[3].holeCards = r.players[2].holeCards.slice(); expectInvalid(r, 'duplicate-card', 'two players hold the same cards');
  r = base(); r.board[0] = r.players[7].holeCards[0]; expectInvalid(r, 'duplicate-card', 'board card in a hand');
  r = base(); r.players[2].holeCards = ['5d', '5d']; expectInvalid(r, 'duplicate-card', 'a pair of the same card');
  r = base(); r.players[2].holeCards = ['5d', 'Xx']; expectInvalid(r, 'invalid-card', 'not a card');
  r = base(); r.board = ['8c', 'Jc', '4h', 'As', '1h']; expectInvalid(r, 'invalid-card', 'invalid board card');
  r = base(); r.players[2].holeCards = ['5d']; assert.equal(RH.validate(r).ok, false, 'one hole card');
  r = base(); r.board = r.board.slice(0, 2); assert.equal(RH.validate(r).ok, false, 'board of two cards');
});

test('validate: bad amounts (fractions, negatives, strings, broken arithmetic)', () => {
  let r = base(); r.players[0].startStack = 2500.5; expectInvalid(r, 'invalid-amount', 'fractional stack');
  r = base(); r.players[0].startStack = -5; expectInvalid(r, 'invalid-amount', 'negative stack');
  r = base(); r.players[0].startStack = '2500'; expectInvalid(r, 'invalid-amount', 'string stack');
  r = base(); r.players[0].stackAfterPosts = 2480; assert.equal(RH.validate(r).ok, false, 'ante + blind + behind != start');
  r = base(); r.openingPot = 231; expectInvalid(r, 'invalid-amount', 'opening pot');
  r = base(); r.players[1].blindPaid = 40; r.players[1].stackAfterPosts = 2450; assert.equal(RH.validate(r).ok, false, 'small blind amount');
  r = base(); r.game.ante = 150; assert.equal(RH.validate(r).ok, false, 'ante above the big blind');
  r = base(); r.actions[4].to = 250.5; assert.equal(RH.validate(r).ok, false, 'fractional raise');
  r = base(); r.actions[4].added = 240; assert.equal(RH.validate(r).ok, false, 'added does not match the raise');
  r = base(); r.actions[7].before.toCall = 140; assert.equal(RH.validate(r).ok, false, 'toCall != currentBet - bet');
  r = base(); r.actions[7].before.maxRaiseTo = 2400; assert.equal(RH.validate(r).ok, false, 'maxRaiseTo != bet + stack');
  r = base(); r.result.finalStacks[7] += 10; assert.equal(RH.validate(r).ok, false, 'chips created');
  r = base(); r.result.net[7] += 10; expectInvalid(r, 'invalid-amount', 'net != final - start');
});

test('validate: wrong seats, positions and actors', () => {
  let r = base(); r.bbSeat = 3; assert.ok(codes(r).some((c) => c === 'invalid-blind-seat' || c === 'invalid-seats'), JSON.stringify(codes(r)));
  r = base(); r.sbSeat = 2; assert.equal(RH.validate(r).ok, false, 'small blind on the big blind seat');
  r = base(); r.button = 9; assert.equal(RH.validate(r).ok, false, 'button off the table');
  r = base(); r.players[2].position = 'SB'; expectInvalid(r, 'invalid-position', 'BB labelled SB');
  r = base(); r.players[3].seat = 4; expectInvalid(r, 'invalid-seats', 'seat numbers out of order');
  r = base(); r.players.pop(); assert.equal(RH.validate(r).ok, false, 'seven players at an 8-max table');
  r = base(); r.firstActor = 4; assert.equal(RH.validate(r).ok, false, 'first actor is not UTG');
  r = base(); r.actions[1].seat = 5; assert.equal(RH.validate(r).ok, false, 'action seat');
  r = base(); r.actions[4].position = 'BTN'; assert.equal(RH.validate(r).ok, false, 'action position label');
  r = base(); r.actions[8].street = 'preflop'; assert.equal(RH.validate(r).ok, false, 'street order');
  r = base(); r.actions[2].type = 'bet'; expectInvalid(r, 'invalid-action', 'unknown action type');
  r = base(); r.actions[8].type = 'fold'; assert.equal(RH.validate(r).ok, false, 'fold when checking is free');
});

test('validate: result, context, replayCheck, unfinished hands', () => {
  let r = base(); r.result.shownCards = { 2: ['5d', '5h'], 7: ['Kh', 'Kd'] }; assert.equal(RH.validate(r).ok, false, 'shown cards are not the hole cards');
  r = base(); r.tournamentContext = { payouts: [300, 500], playersLeft: 8, otherStacks: [] }; expectInvalid(r, 'invalid-context', 'increasing payouts');
  r = base(); r.tournamentContext = { payouts: [500, 300, 200], playersLeft: 9, otherStacks: [] }; expectInvalid(r, 'invalid-context', 'players left');
  r = base(); r.tournamentContext = { payouts: [500, 300, 200], playersLeft: 10, otherStacks: [1000, 1500] }; assert.equal(RH.validate(r).ok, true, 'a valid ICM context');
  r = base(); r.replayCheck = { ok: 'yes' }; expectInvalid(r, 'invalid-replay-check', 'replayCheck shape');
  r = base(); r.pendingDecision = { seat: 2 }; assert.equal(RH.validate(r).ok, false, 'pendingDecision on a finished hand');
  r = base(); r.result = null; r.board = r.board.slice(0, 3); r.actions = r.actions.slice(0, 8); assert.equal(RH.validate(r).ok, true, 'an unfinished hand without a pending decision');
});

test('validate: errors are capped and never throw on deeply broken records', () => {
  const r = base(); r.players = r.players.map(() => ({ seat: 'x', holeCards: 'no', startStack: -1 })); r.actions = new Array(200).fill({ i: 'x' });
  let v; assert.doesNotThrow(() => { v = RH.validate(r); });
  assert.equal(v.ok, false); assert.ok(v.errors.length <= RH.LIMITS.maxErrors && v.errors.length > 0);
  for (const e of v.errors) { assert.equal(typeof e.code, 'string'); assert.equal(typeof e.field, 'string'); assert.equal(typeof e.message, 'string'); }
});

test('parseJsonl: corrupt lines are reported by line number, good lines are kept, never throws', () => {
  const good = firstText.trimEnd();
  const dup = base(); dup.players[3].holeCards = dup.players[2].holeCards.slice();
  const text = [good, '', '{"format":', 'not json at all', RH.toLine(dup), good.slice(0, 200), '   ', good + '\r', '[1,2,3]', 'null'].join('\n') + '\n';
  let p; assert.doesNotThrow(() => { p = RH.parseJsonl(text); });
  assert.equal(p.records.length, 2);
  assert.deepEqual(p.lines, [1, 8]);
  assert.deepEqual(p.errors.map((e) => e.line), [3, 4, 5, 6, 9, 10]);
  assert.match(p.errors[0].message, /^Not valid JSON/);
  assert.match(p.errors[2].message, /duplicate-card/);
  assert.ok(Array.isArray(p.errors[2].errors) && p.errors[2].errors.length > 0);
  const nov = RH.parseJsonl(RH.toLine(dup), { validate: false });
  assert.equal(nov.records.length, 1); assert.equal(nov.errors.length, 0);
  for (const x of [null, 5, {}, undefined]) { const q = RH.parseJsonl(x); assert.equal(q.records.length, 0); assert.equal(q.errors[0].line, 0); }
  assert.deepEqual(RH.parseJsonl(''), { records: [], lines: [], errors: [] });
  const many = RH.parseJsonl(good + '\n' + good + '\n' + good + '\n', { maxRecords: 2 });
  assert.equal(many.records.length, 2); assert.equal(many.errors.length, 1); assert.equal(many.errors[0].line, 3);
});

test('parseJsonl + toJsonl round trip of the 50-hand sample is byte-identical', () => {
  const text = fs.readFileSync(SAMPLE, 'utf8'), p = RH.parseJsonl(text);
  assert.equal(p.errors.length, 0); assert.equal(p.records.length, 50);
  assert.equal(RH.toJsonl(p.records), text);
  const keys = new Set(p.records.map(RH.recordKey)); assert.equal(keys.size, 50, 'record keys are unique');
  for (const r of p.records) { assert.equal(r.replayCheck.ok, true); assert.equal(r.source.tableSeed, 21); assert.equal(r.game.formatId, 'tournament-8max'); }
});
