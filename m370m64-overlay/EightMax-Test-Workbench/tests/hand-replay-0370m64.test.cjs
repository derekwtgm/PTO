'use strict';
// Milestone 6.4: offline replay of recorded hands (src/hand-replay.js). Decision points rebuilt with hand-ledger.js must agree with the
// legal values the simulator offered (0 cross-check mismatches over every decision point of a few hundred hands of every format), the
// first-integration spot has the documented blind / ante arithmetic, and the edge cases (short BB, incomplete raise, all-in-only raise,
// unfinished hand) come out right.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const RH = require(path.join(ROOT, 'src', 'recorded-hand.js'));
const HR = require(path.join(ROOT, 'src', 'hand-replay.js'));
const TOOL = require(path.join(ROOT, 'tools', 'record-hands-0370m64.cjs'));
const HANDS = path.join(ROOT, 'examples', 'solver-analysis', 'hands');

const load = (f) => { const p = RH.parseJsonl(fs.readFileSync(path.join(HANDS, f), 'utf8')); assert.equal(p.errors.length, 0, f); return p.records; };
const allTrue = (o) => o !== null && Object.values(o).every((x) => x === true);
const FIRST_SCRIPT = { format: 'tournament-8max', stackBB: 25, sb: 50, bb: 100, ante: 10, anteType: 'individual', seed: 5, button: 0, fillFolds: true,
  line: [{ pos: 'CO', type: 'raise', toBB: 2.5 }, { pos: 'BTN', type: 'fold' }, { pos: 'SB', type: 'fold' }, { pos: 'BB', type: 'call', decision: true }], then: 'passive' };
const scenario = (over) => TOOL.runScenario({ ...FIRST_SCRIPT, label: undefined, ...over }).record;

test('module: frozen exports, kind and version, browser-safe source', () => {
  assert.ok(Object.isFrozen(HR));
  assert.equal(HR.KIND, 'eightmax-workbench-decision-point');
  assert.equal(HR.VERSION, 1);
  assert.deepEqual([...HR.CROSS_FIELDS], ['actor', 'street', 'pot', 'toCall', 'callAmount', 'canRaise', 'minRaiseTo', 'maxRaiseTo']);
  assert.equal(HR.toBB(250, 100), 2.5); assert.equal(HR.toBB(1, 3), 0.333333);
  const src = fs.readFileSync(path.join(ROOT, 'src', 'hand-replay.js'), 'utf8');
  assert.ok(/^[\x09\x0a\x0d\x20-\x7e]*$/.test(src), 'ASCII source');
  for (const bad of ['child_process', 'spawn(', "require('fs')", 'writeFile', 'fetch(', "require('http')", "require('net')"]) assert.ok(!src.includes(bad), 'pure module: ' + bad);
  assert.ok(src.includes('root.WorkbenchHandReplay'));
});

test('first integration (CO opens 2.5 BB, BB to act): positions, blind / ante arithmetic, legal values', () => {
  const [rec] = load('first-integration-bb-vs-co-open-2.5.jsonl');
  assert.equal(rec.source.scenario.heroActionIndex, 7);
  assert.equal(rec.openingPot, 230, 'pot before any action 2.3 BB');
  assert.equal(HR.toBB(rec.openingPot, rec.game.bb), 2.3);
  const dp = HR.decisionPoint(rec, 7);
  assert.equal(dp.ok, true, JSON.stringify(dp.problems));
  assert.equal(dp.kind, HR.KIND); assert.equal(dp.recordKey, RH.recordKey(rec)); assert.equal(dp.hand, 1); assert.equal(dp.actionIndex, 7);
  assert.deepEqual([dp.button, dp.sbSeat, dp.bbSeat, dp.straddleSeat], [0, 1, 2, -1]);
  assert.deepEqual(dp.hero, { seat: 2, position: 'BB', cards: ['5d', '5h'], startStack: 2500, stack: 2390, streetBet: 100, committed: 110 });
  assert.equal(dp.street, 'preflop'); assert.deepEqual(dp.board, []);
  assert.equal(dp.pot, 480); assert.equal(dp.bb.pot, 4.8);
  assert.equal(dp.currentBet, 250);
  assert.deepEqual(dp.legal, { toCall: 150, callAmount: 150, canCheck: false, canFold: true, canCall: true, canRaise: true, minRaiseTo: 400, fullMinRaiseTo: 400,
    maxRaiseTo: 2490, raiseSize: 150, reopened: true, allInOnly: false });
  assert.equal(dp.bb.legal.toCall, 1.5); assert.equal(dp.bb.legal.minRaiseTo, 4); assert.equal(dp.bb.legal.maxRaiseTo, 24.9);
  assert.equal(dp.effectiveStack, 2490); assert.equal(dp.bb.effectiveStack, 24.9);
  assert.deepEqual(dp.seats.map((s) => s.position), ['UTG', 'UTG+1', 'MP', 'HJ', 'CO', 'BTN', 'SB', 'BB']);
  assert.deepEqual(dp.seats.map((s) => s.seat), [3, 4, 5, 6, 7, 0, 1, 2]);
  assert.deepEqual(dp.seats.map((s) => s.status), ['folded', 'folded', 'folded', 'folded', 'active', 'folded', 'folded', 'active']);
  assert.ok(dp.seats.every((s) => s.ante === 10 && s.startStack === 2500 && s.dealtIn === true));
  assert.deepEqual(dp.seats.map((s) => s.blind), [0, 0, 0, 0, 0, 0, 50, 100]);
  assert.deepEqual(dp.bb.seats.map((s) => s.ante), new Array(8).fill(0.1));
  assert.deepEqual(dp.history.map((h) => h.position + ':' + h.type + (h.to ? ':' + h.to : '')), ['UTG:fold', 'UTG+1:fold', 'MP:fold', 'HJ:fold', 'CO:raise:250', 'BTN:fold', 'SB:fold']);
  assert.deepEqual(dp.recordedAction, { type: 'call', to: 250 });
  assert.equal(dp.tournamentContext, null);
  assert.ok(allTrue(dp.crossCheck)); assert.deepEqual(Object.keys(dp.crossCheck), [...HR.CROSS_FIELDS]);
  assert.deepEqual(dp.format, { formatId: 'tournament-8max', classification: 'tournament', maxSeats: 8, dealtIn: 8, sb: 50, bb: 100, ante: 10, anteType: 'individual', straddle: null, rake: null, chipsPerBigBlind: 100 });
  assert.deepEqual(HR.classify(dp), ['preflop', 'heads-up', 'single-raised', 'tournament', 'BB']);
  assert.deepEqual(JSON.parse(JSON.stringify(dp)), dp, 'plain JSON');
  // the hand completes; every decision point of it agrees with the record
  assert.notEqual(rec.result, null); assert.equal(rec.board.length, 5);
  const dps = HR.decisionPoints(rec);
  assert.equal(dps.length, rec.actions.length); assert.ok(dps.every((d) => d.ok && allTrue(d.crossCheck)));
  assert.deepEqual(HR.replayHand(rec), { ok: true, problems: [] });
});

test('first integration with a 2.0 BB open: pot 4.3 BB, 1 BB to call, min raise to 3 BB', () => {
  const [rec] = load('first-integration-bb-vs-co-open-2.0.jsonl');
  const dp = HR.decisionPoint(rec, rec.source.scenario.heroActionIndex);
  assert.equal(dp.ok, true); assert.equal(dp.hero.position, 'BB');
  assert.equal(dp.bb.pot, 4.3); assert.equal(dp.bb.legal.toCall, 1); assert.equal(dp.bb.legal.minRaiseTo, 3); assert.equal(dp.bb.legal.maxRaiseTo, 24.9);
  assert.equal(dp.history[4].to, 200);
});

test('the scenario tool reproduces the example file byte for byte', () => {
  const r = TOOL.runScenario({ ...FIRST_SCRIPT, label: 'first-integration BB vs CO open 2.5' });
  assert.equal(r.text, fs.readFileSync(path.join(HANDS, 'first-integration-bb-vs-co-open-2.5.jsonl'), 'utf8'));
  assert.equal(r.summary.recordKey, '5:1:23d114c00577');
});

test('cross-check: 0 mismatches over every decision point of 300 hands (tournament 6/8-max, BB ante, session, cash 6/8-max, straddle, rake, 5..100 BB)', () => {
  const cfgs = [
    { mode: 'tournament', format: 'tournament-6max', independent: true, seed: 31, hands: 50, style: 'mixed', stacks: [500, 10000, 1500, 2500, 4000, 7500] },
    { mode: 'tournament', format: 'tournament-8max', independent: true, seed: 32, hands: 50, style: 'aggressive', stacks: [500, 1000, 1500, 2000, 2500, 5000, 7500, 10000] },
    { mode: 'tournament', format: 'tournament-8max', independent: true, seed: 33, hands: 40, style: 'mixed', anteType: 'big-blind' },
    { mode: 'tournament', format: 'tournament-8max', seed: 9, hands: 200, style: 'mixed', preset: 'turbo-hands', payout: 'top-3', prizePool: 1000 },
    { mode: 'cash', format: 'cash-8max', seed: 3, hands: 50, style: 'mixed', straddle: 200, rake: 5, rakeCap: 300 },
    { mode: 'cash', format: 'cash-6max', seed: 4, hands: 50, style: 'aggressive', rake: 5, rakeCap: 300, noFlopNoDrop: false, cashEvents: true },
    { mode: 'tournament', format: 'tournament-6max', independent: true, seed: 35, hands: 40, style: 'aggressive', stack: 500 },
  ];
  let hands = 0, points = 0, mismatches = 0; const tags = {}, first = [];
  for (const c of cfgs) {
    const r = TOOL.recordHands(c);
    assert.equal(r.summary.recorderErrors, 0, c.format + ' seed ' + c.seed);
    assert.equal(r.summary.replayOk, r.records.length + '/' + r.records.length);
    if (r.summary.auditUnexpected !== undefined) assert.equal(r.summary.auditUnexpected, 0); else assert.equal(r.summary.auditProblems, 0);
    for (const rec of r.records) {
      hands++;
      assert.equal(RH.validate(rec).ok, true);
      assert.deepEqual(HR.replayHand(rec), { ok: true, problems: [] });
      for (const dp of HR.decisionPoints(rec)) {
        points++;
        if (!dp.ok || !allTrue(dp.crossCheck)) { mismatches++; if (first.length < 3) first.push(dp.problems); }
        for (const g of HR.classify(dp)) tags[g] = (tags[g] || 0) + 1;
      }
    }
  }
  assert.equal(mismatches, 0, JSON.stringify(first));
  assert.equal(hands, 300);
  assert.ok(points > 4000, 'decision points: ' + points);
  for (const g of ['preflop', 'flop', 'turn', 'river', 'heads-up', 'multiway', 'unopened', 'single-raised', '3bet', '4bet', '5bet+', 'limped', 'facing-all-in',
    'hero-all-in-only', 'call-is-all-in', 'short-stack', 'bb-ante', 'straddle', 'rake', 'icm-context', 'tournament', 'cash', 'UTG', 'BB', 'BTN/SB']) assert.ok(tags[g] > 0, 'tag ' + g + ' covered');
});

test('short big blind: the BB is all-in for less than a big blind, the others still face a full big blind', () => {
  const rec = scenario({ stacks: [2500, 2500, 60, 2500, 2500, 2500, 2500, 2500], fillFolds: false, line: [{ pos: 'UTG', type: 'call', decision: true }] });
  assert.equal(rec.replayCheck.ok, true);
  assert.equal(rec.players[2].antePaid, 10); assert.equal(rec.players[2].blindPaid, 50); assert.equal(rec.players[2].stackAfterPosts, 0);
  assert.equal(rec.openingPot, 180);
  const dp = HR.decisionPoint(rec, 0);
  assert.equal(dp.ok, true); assert.equal(dp.hero.position, 'UTG');
  assert.equal(dp.currentBet, 100); assert.equal(dp.legal.toCall, 100); assert.equal(dp.legal.minRaiseTo, 200);
  const bb = dp.seats.find((s) => s.position === 'BB'); assert.equal(bb.status, 'all-in'); assert.equal(bb.blind, 50); assert.equal(bb.stack, 0);
  assert.ok(HR.decisionPoints(rec).every((d) => d.ok && allTrue(d.crossCheck)));
});

test('incomplete all-in raise: players who still have to act may raise, the original raiser may not (not reopened)', () => {
  const rec = scenario({ stacks: [310, 2500, 2500, 2500, 2500, 2500, 2500, 2500],
    line: [{ pos: 'CO', type: 'raise', toBB: 2.5 }, { pos: 'BTN', type: 'allin' }, { pos: 'SB', type: 'fold' }, { pos: 'BB', type: 'call' }], then: 'stop' });
  assert.equal(rec.result, null); assert.equal(rec.replayCheck.ok, true); assert.equal(RH.validate(rec).ok, true);
  assert.equal(rec.actions[5].type, 'raise'); assert.equal(rec.actions[5].to, 300); assert.equal(rec.actions[5].allIn, true);
  const sb = HR.decisionPoint(rec, 6);
  assert.equal(sb.hero.position, 'SB'); assert.equal(sb.legal.canRaise, true); assert.equal(sb.legal.minRaiseTo, 450); assert.ok(HR.classify(sb).includes('facing-all-in'));
  const co = HR.decisionPoint(rec, rec.actions.length);
  assert.equal(co.ok, true, JSON.stringify(co.problems));
  assert.equal(co.hero.position, 'CO'); assert.equal(co.recordedAction, null);
  assert.equal(co.legal.toCall, 50); assert.equal(co.legal.canCall, true);
  assert.equal(co.legal.canRaise, false); assert.equal(co.legal.reopened, false);
  assert.equal(co.pot, 980);
  assert.deepEqual(rec.pendingDecision.before.canRaise, false);
  assert.ok(allTrue(co.crossCheck));
  assert.equal(HR.decisionPoints(rec).length, rec.actions.length + 1, 'the pending decision is the last decision point');
});

test('minRaiseTo above maxRaiseTo: the only raise is all-in (engine minRaiseTo kept in the record, ledger value clamped)', () => {
  const rec = scenario({ stacks: [2500, 2500, 300, 2500, 2500, 2500, 2500, 2500],
    line: [{ pos: 'CO', type: 'raise', toBB: 2.5 }, { pos: 'BTN', type: 'fold' }, { pos: 'SB', type: 'fold' }, { pos: 'BB', type: 'allin', decision: true }] });
  const a = rec.actions[7];
  assert.equal(a.before.minRaiseTo, 400); assert.equal(a.before.maxRaiseTo, 290); assert.ok(a.before.minRaiseTo > a.before.maxRaiseTo);
  const dp = HR.decisionPoint(rec, 7);
  assert.equal(dp.ok, true, JSON.stringify(dp.problems));
  assert.deepEqual([dp.legal.canRaise, dp.legal.minRaiseTo, dp.legal.fullMinRaiseTo, dp.legal.maxRaiseTo, dp.legal.allInOnly], [true, 290, 400, 290, true]);
  assert.ok(HR.classify(dp).includes('hero-all-in-only')); assert.ok(HR.classify(dp).includes('short-stack'));
  assert.deepEqual(dp.recordedAction, { type: 'raise', to: 290 });
  const co = HR.decisionPoint(rec, 8);
  assert.equal(co.hero.position, 'CO'); assert.equal(co.legal.toCall, 40); assert.equal(co.legal.canRaise, false, 'an incomplete all-in does not reopen');
});

test('BB ante, straddle and rake, ICM context, limped pots', () => {
  const bba = scenario({ anteType: 'big-blind', ante: undefined, then: 'stop' });
  assert.equal(bba.game.anteType, 'big-blind'); assert.equal(bba.game.ante, 100); assert.deepEqual(bba.bbAnte, { seat: 2, paid: 100 });
  assert.equal(bba.openingPot, 250);
  let dp = HR.decisionPoint(bba, 7);
  assert.equal(dp.ok, true); assert.equal(dp.pot, 500); assert.equal(dp.hero.committed, 200); assert.equal(dp.legal.maxRaiseTo, 2400);
  assert.deepEqual(dp.seats.map((s) => s.ante), [0, 0, 0, 0, 0, 0, 0, 100]);
  assert.ok(HR.classify(dp).includes('bb-ante'));

  const cash = TOOL.runScenario({ format: 'cash-6max', stackBB: 100, sb: 50, bb: 100, straddle: 200, rake: { percent: 5, cap: 300 }, seed: 3, button: 0,
    line: [{ pos: 'HJ', type: 'raise', toBB: 6 }, { pos: 'CO', type: 'call' }, { pos: 'BTN', type: 'raise', toBB: 18 }, { pos: 'SB', type: 'fold' }, { pos: 'BB', type: 'fold' }, { pos: 'UTG', type: 'call', decision: true }],
    then: 'passive' }).record;
  assert.equal(cash.replayCheck.ok, true); assert.equal(cash.straddleSeat, 3); assert.equal(cash.openingPot, 350);
  assert.deepEqual(cash.game.straddle, { amount: 200 }); assert.deepEqual(cash.game.rake, { percent: 5, cap: 300, noFlopNoDrop: true });
  assert.equal(cash.result.rake, 300);
  dp = HR.decisionPoint(cash, 5);
  assert.equal(dp.ok, true); assert.equal(dp.hero.position, 'UTG'); assert.equal(dp.hero.seat, 3);
  assert.deepEqual(dp.seats.map((s) => s.position), ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'], 'the straddler stays UTG in preflop order');
  assert.equal(dp.seats[0].blind, 200);
  assert.deepEqual([dp.pot, dp.currentBet, dp.legal.toCall, dp.legal.minRaiseTo, dp.legal.maxRaiseTo], [3350, 1800, 1600, 3000, 10000]);
  assert.deepEqual(HR.classify(dp), ['preflop', 'multiway', '3bet', 'straddle', 'rake', 'cash', 'UTG']);
  assert.deepEqual(dp.format.rake, { percent: 5, cap: 300, noFlopNoDrop: true });
  assert.equal(HR.ledgerConfig(cash).ante, 0, 'the rules engine always gets the ante (its default is 10)');

  const icm = TOOL.runScenario({ format: 'tournament-6max', stackBB: 12, seed: 9, button: 2,
    line: [{ pos: 'UTG', type: 'call' }, { pos: 'HJ', type: 'call' }, { pos: 'CO', type: 'fold' }, { pos: 'BTN', type: 'fold' }, { pos: 'SB', type: 'call' }, { pos: 'BB', type: 'check', decision: true }],
    then: 'checkdown', tournamentContext: { payouts: [500, 300, 200], playersLeft: 9, otherStacks: [1000, 1500, 2000] } }).record;
  assert.equal(icm.replayCheck.ok, true);
  dp = HR.decisionPoint(icm, 5);
  assert.equal(dp.ok, true); assert.equal(dp.legal.canCheck, true); assert.equal(dp.legal.canFold, false, 'no fold when checking is free');
  assert.deepEqual(dp.tournamentContext, { payouts: [500, 300, 200], playersLeft: 9, otherStacks: [1000, 1500, 2000] });
  assert.deepEqual(HR.classify(dp), ['preflop', 'multiway', 'unopened', 'limped', 'short-stack', 'icm-context', 'tournament', 'BB']);
  assert.deepEqual(HR.classify(dp, { shortStackBB: 10 }).includes('short-stack'), false);
});

test('tampered records are detected: cross-check fields, deal, awards; bad indexes never throw', () => {
  const text = fs.readFileSync(path.join(HANDS, 'first-integration-bb-vs-co-open-2.5.jsonl'), 'utf8'), base = () => JSON.parse(text);
  const cases = [['pot', (r) => { r.actions[7].before.pot = 490; }], ['minRaiseTo', (r) => { r.actions[7].before.minRaiseTo = 410; }], ['canRaise', (r) => { r.actions[7].before.canRaise = false; }]];
  for (const [field, f] of cases) {
    const r = base(); f(r);
    assert.equal(RH.validate(r).ok, true, 'structurally valid');
    const dp = HR.decisionPoint(r, 7);
    assert.equal(dp.ok, false); assert.equal(dp.crossCheck[field], false); assert.ok(dp.problems.some((p) => p.code === 'cross-check-' + field));
    assert.equal(HR.replayHand(r).ok, false);
  }
  let r = base(); const a = r.players[3].holeCards; r.players[3].holeCards = r.players[4].holeCards; r.players[4].holeCards = a;
  assert.equal(RH.validate(r).ok, true);
  assert.ok(HR.replayHand(r).problems.some((p) => p.code === 'deal-not-reproduced'));
  r = base(); r.result.awards[7] = 620; r.result.awards[2] = 10; r.result.finalStacks[7] -= 10; r.result.finalStacks[2] += 10; r.result.net[7] -= 10; r.result.net[2] += 10;
  assert.ok(HR.replayHand(r).problems.some((p) => p.code === 'awards'));
  for (const k of [99, -1, '3', 1.5, null]) {
    let dp; assert.doesNotThrow(() => { dp = HR.decisionPoint(base(), k); });
    assert.equal(dp.ok, false); assert.equal(dp.problems[0].code, 'invalid-action-index'); assert.equal(dp.crossCheck, null);
  }
  for (const x of [null, {}, 'x', [], { format: RH.FORMAT }]) {
    let dp, all, c; assert.doesNotThrow(() => { dp = HR.decisionPoint(x, 0); all = HR.decisionPoints(x); c = HR.replayHand(x); });
    assert.equal(dp.ok, false); assert.equal(dp.kind, HR.KIND); assert.equal(dp.hero, null); assert.equal(c.ok, false); assert.ok(Array.isArray(all));
  }
  assert.doesNotThrow(() => HR.classify(null)); assert.doesNotThrow(() => HR.classify({ ok: false }));
});
