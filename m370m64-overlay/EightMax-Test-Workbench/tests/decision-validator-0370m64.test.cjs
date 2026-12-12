'use strict';
// EightMax Test Workbench 0.37.0 Milestone 6.4: the decision validator (src/decision-validator.js) - an analysis result against the
// Workbench rules of its decision point. One valid result, then every rule broken on its own (exactly that problem code), the legal action
// list, robustness against garbage, independence from the translator, and the mapped engine actions of the scenario fixtures validating.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const DV = require('../src/decision-validator.js');
const HR = require('../src/hand-replay.js');
const RH = require('../src/recorded-hand.js');
const REC = require('../tools/record-hands-0370m64.cjs');

const clone = (x) => JSON.parse(JSON.stringify(x));
const REC25 = RH.parseJsonl(fs.readFileSync(path.join(ROOT, 'examples/solver-analysis/hands/first-integration-bb-vs-co-open-2.5.jsonl'), 'utf8')).records[0];
const FACING = HR.decisionPoint(REC25, 7);    // BB facing the CO 2.5 open: fold / call 250 / raise 400..2490
const FREE = HR.decisionPoint(REC25, 8);      // BB first on the flop: check / bet 100..2240
const SC = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/m64/translate/scenarios.json'), 'utf8')).scenarios;
const scenarioDP = (name) => { const s = SC.find((x) => x.name === name); const rec = REC.runScenario(Object.assign({ label: name }, s.script)).record; return HR.decisionPoint(rec, rec.source.scenario.heroActionIndex); };
const NO_RAISE = scenarioDP('co-jam-bb');     // BB facing a 12 bb jam with 12 bb: fold / call all-in, no raise

const SOURCE = { kind: 'native-calculation', label: 'EightMax 5.35 native (mwcli build 2e68f567199245a4)', detail: {} };
function goodFacing() {
  return {
    source: clone(SOURCE), gtoClaim: false, accuracyVerified: false,
    actions: [
      { id: 'fold', kind: 'fold', toChips: 100, toBB: 1, frequency: 0.3, evBB: 0, evStdErr: 0.01, evStatus: 'completed', legal: true },
      { id: 'call', kind: 'call', toChips: 250, toBB: 2.5, frequency: 0.5, evBB: 0.4, evStdErr: 0.02, evStatus: 'completed', legal: true },
      { id: 'raise:750', kind: 'raise', toChips: 750, toBB: 7.5, frequency: 0.15, evBB: 0.3, evStdErr: null, evStatus: 'completed', legal: true },
      { id: 'all-in', kind: 'all-in', toChips: 2490, toBB: 24.9, frequency: 0.05, evBB: null, evStdErr: null, evStatus: 'not-requested', legal: true },
    ],
    betSizes: [7.5, 24.9],
    node: { path: [2, 0, 0], board: [], stateId: 7, street: 'preflop', pot: 4.8, price: 2.5, heroStack: 23.9, effectiveStack: 24.9, matchesRecordedLine: true,
      history: [{ seat: 0, slot: 2, to: 2.5, historyIndex: 4 }, { seat: 1, slot: 0, to: 0, historyIndex: 5 }, { seat: 2, slot: 0, to: 0.5, historyIndex: 6 }] },
  };
}
function goodFree() {
  return {
    source: clone(SOURCE),
    actions: [
      { id: 'check', kind: 'check', toChips: 0, toBB: 0, frequency: 0.6, evBB: 1.2 },
      { id: 'raise:208', kind: 'raise', toChips: 208, toBB: 2.08, frequency: 0.3, evBB: 1.3 },
      { id: 'all-in', kind: 'all-in', toChips: 2240, toBB: 22.4, frequency: 0.1, evBB: 0.9 },
    ],
    node: { street: 'flop', board: [TRI('8c'), TRI('Jc'), TRI('4h')], pot: 6.3, price: 0, heroStack: 22.4,
      history: [{ seat: 0, slot: 2, to: 2.5 }, { seat: 1, slot: 0, to: 0 }, { seat: 2, slot: 0, to: 0.5 }, { seat: 3, slot: 1, to: 2.5 }, { chance: true, street: 'flop' }] },
  };
}
function TRI(c) { return '23456789TJQKA'.indexOf(c[0]) * 4 + 'cdhs'.indexOf(c[1]); }
const codes = (r) => r.problems.map((p) => p.code).sort();

test('the fixtures are what the tests assume (legal values of the three decision points)', () => {
  assert.equal(FACING.ok, true); assert.equal(FACING.hero.position, 'BB'); assert.equal(FACING.street, 'preflop');
  assert.deepEqual([FACING.legal.canFold, FACING.legal.canCheck, FACING.legal.canCall, FACING.legal.canRaise, FACING.legal.callAmount, FACING.legal.minRaiseTo, FACING.legal.maxRaiseTo, FACING.hero.streetBet, FACING.hero.stack, FACING.pot, FACING.currentBet],
    [true, false, true, true, 150, 400, 2490, 100, 2390, 480, 250]);
  assert.deepEqual([FREE.street, FREE.legal.canFold, FREE.legal.canCheck, FREE.legal.canCall, FREE.legal.canRaise, FREE.legal.minRaiseTo, FREE.legal.maxRaiseTo, FREE.pot, FREE.hero.stack], ['flop', false, true, false, true, 100, 2240, 630, 2240]);
  assert.deepEqual([NO_RAISE.hero.position, NO_RAISE.legal.canRaise, NO_RAISE.legal.canCall, NO_RAISE.legal.callAmount, NO_RAISE.hero.stack], ['BB', false, true, 1090, 1090]);
});

test('valid results validate: facing a bet, checking free, and a source "none" result without actions', () => {
  assert.deepEqual(DV.validate(FACING, goodFacing()), { ok: true, problems: [] });
  assert.deepEqual(DV.validate(FREE, goodFree()), { ok: true, problems: [] });
  assert.deepEqual(DV.validate(FACING, { source: { kind: 'none', label: 'No strategy for this spot' }, actions: [] }), { ok: true, problems: [] });
  // fold / check may give toChips null; history without indices: lo (3), lo + 1 (blind vs blind) or every action (7)
  const r = goodFacing(); r.actions[0].toChips = null; r.actions[0].toBB = null; r.node.history.forEach((h) => delete h.historyIndex);
  assert.deepEqual(DV.validate(FACING, r), { ok: true, problems: [] });
  for (const len of [3, 4, 7]) { const x = goodFacing(); x.node.history = new Array(len).fill(0).map(() => ({ seat: 0, slot: 0 })); assert.equal(DV.validate(FACING, x).ok, true, 'length ' + len); }
  const nr = { source: clone(SOURCE), actions: [{ id: 'fold', kind: 'fold', toChips: 100, frequency: 0.4 }, { id: 'call', kind: 'call', toChips: 1190, frequency: 0.6 }], node: { street: 'preflop', pot: NO_RAISE.pot / 100, price: NO_RAISE.currentBet / 100 } };
  assert.deepEqual(DV.validate(NO_RAISE, nr), { ok: true, problems: [] });
  // frequencies summing to 1 within 1e-6
  const f = goodFacing(); f.actions[3].frequency = 0.05 + 9e-7; assert.equal(DV.validate(FACING, f).ok, true);
});

// one rule broken at a time -> exactly that problem
const CASES = [
  // legality
  ['illegal check facing a bet', FACING, (r) => { r.actions[0] = { id: 'check', kind: 'check', toChips: 100, toBB: 1, frequency: 0.3 }; }, ['illegal-check']],
  ['fold when checking is free', FREE, (r) => { r.actions.push({ id: 'fold', kind: 'fold', toChips: 0, toBB: 0, frequency: 0 }); }, ['fold-when-check-free']],
  ['call with nothing to call', FREE, (r) => { r.actions.push({ id: 'call', kind: 'call', toChips: 0, toBB: 0, frequency: 0 }); }, ['illegal-call']],
  ['call amount wrong (to 200, the call is to 250)', FACING, (r) => { Object.assign(r.actions[1], { toChips: 200, toBB: 2 }); }, ['call-amount']],
  ['call amount as the added chips instead of the wager to', FACING, (r) => { Object.assign(r.actions[1], { toChips: 150, toBB: 1.5 }); }, ['call-amount']],
  ['raise below the minimum (300 < 400)', FACING, (r) => { Object.assign(r.actions[2], { id: 'raise:300', toChips: 300, toBB: 3 }); r.betSizes = [3, 24.9]; }, ['bet-size-illegal', 'raise-below-min']],
  ['raise above the maximum (2500 > 2490)', FACING, (r) => { Object.assign(r.actions[2], { id: 'raise:2500', toChips: 2500, toBB: 25 }); r.betSizes = [25, 24.9]; }, ['bet-size-illegal', 'raise-above-max']],
  ['all-in that is not maxRaiseTo', FACING, (r) => { Object.assign(r.actions[3], { toChips: 2400, toBB: 24 }); r.betSizes = [7.5, 24]; }, ['all-in-amount']],
  ['raise when raising is not open', NO_RAISE, (r) => { r.actions.push({ id: 'raise:2000', kind: 'raise', toChips: 2000, frequency: 0 }); }, ['raise-not-allowed']],
  ['all-in when raising is not open', NO_RAISE, (r) => { r.actions.push({ id: 'all-in', kind: 'all-in', toChips: 1190, frequency: 0 }); }, ['raise-not-allowed']],
  ['non-integer chips (raise to 750.5)', FACING, (r) => { Object.assign(r.actions[2], { id: 'raise:750.5', toChips: 750.5, toBB: 7.505 }); delete r.betSizes; }, ['non-integer-chips']],
  ['non-integer chips (a string amount)', FACING, (r) => { r.actions[1].toChips = '250'; }, ['non-integer-chips']],
  ['non-integer chips (a fractional check)', FREE, (r) => { r.actions[0].toChips = 0.5; }, ['non-integer-chips']],
  ['a check that changes the wager', FREE, (r) => { Object.assign(r.actions[0], { toChips: 50, toBB: 0.5 }); }, ['amount-mismatch']],
  ['toBB is not toChips / bb', FACING, (r) => { r.actions[2].toBB = 7; }, ['bb-mismatch']],
  ['id does not match the amount', FACING, (r) => { r.actions[2].id = 'raise:700'; }, ['id-mismatch']],
  ['id does not match the kind', FACING, (r) => { r.actions[1].id = 'check'; }, ['id-mismatch']],
  ['unknown kind', FACING, (r) => { r.actions[2].kind = 'bet'; delete r.betSizes; }, ['unknown-kind']],
  ['malformed action', FACING, (r) => { r.actions.push('call'); }, ['action-malformed']],
  ['legal flag wrong', FACING, (r) => { r.actions[2].legal = false; }, ['legal-flag-mismatch']],
  ['duplicate action (two calls)', FACING, (r) => { r.actions[0] = Object.assign(clone(r.actions[1]), { frequency: 0.3 }); }, ['duplicate-action']],
  ['duplicate action (a raise to maxRaiseTo next to all-in)', FACING, (r) => { Object.assign(r.actions[2], { id: 'raise:2490', toChips: 2490, toBB: 24.9 }); delete r.betSizes; }, ['duplicate-action']],
  // numbers
  ['frequencies do not sum to 1', FACING, (r) => { r.actions[3].frequency = 0.04; }, ['frequency-sum']],
  ['frequencies sum to 1 + 2e-6', FACING, (r) => { r.actions[3].frequency = 0.05 + 2e-6; }, ['frequency-sum']],
  ['NaN frequency', FACING, (r) => { r.actions[3].frequency = NaN; }, ['frequency-not-finite']],
  ['Infinity frequency', FACING, (r) => { r.actions[3].frequency = Infinity; }, ['frequency-not-finite']],
  ['a string frequency', FACING, (r) => { r.actions[3].frequency = '0.05'; }, ['frequency-not-finite']],
  ['negative frequency', FACING, (r) => { r.actions[3].frequency = -0.05; r.actions[1].frequency = 0.6; }, ['frequency-out-of-range']],
  ['frequency above 1', FACING, (r) => { r.actions[0].frequency = 1.3; }, ['frequency-out-of-range']],
  ['a missing frequency', FACING, (r) => { r.actions[3].frequency = null; }, ['frequency-missing']],
  ['NaN EV', FACING, (r) => { r.actions[1].evBB = NaN; }, ['ev-not-finite']],
  ['infinite EV', FACING, (r) => { r.actions[1].evBB = -Infinity; }, ['ev-not-finite']],
  ['negative EV standard error', FACING, (r) => { r.actions[1].evStdErr = -0.1; }, ['stderr-invalid']],
  // bet sizes
  ['betSizes not a list of numbers', FACING, (r) => { r.betSizes = [7.5, 'x']; }, ['bet-sizes-invalid']],
  ['betSizes not whole chips', FACING, (r) => { r.betSizes = [7.555, 24.9]; }, ['bet-size-illegal', 'bet-sizes-mismatch']],
  ['betSizes below the minimum', FACING, (r) => { r.betSizes = [3, 7.5, 24.9]; }, ['bet-size-illegal', 'bet-sizes-mismatch']],
  ['betSizes repeat a size', FACING, (r) => { r.betSizes = [7.5, 7.5, 24.9]; }, ['bet-sizes-invalid', 'bet-sizes-mismatch']],
  ['betSizes miss a raise action', FACING, (r) => { r.betSizes = [24.9]; }, ['bet-sizes-mismatch']],
  ['betSizes when raising is not open', NO_RAISE, (r) => { r.betSizes = [20]; }, ['bet-size-illegal', 'bet-sizes-mismatch']],
  // identity
  ['node missing', FACING, (r) => { delete r.node; }, ['node-missing']],
  ['node on another street', FACING, (r) => { r.node.street = 'flop'; }, ['node-street']],
  ['node street from the board length', FACING, (r) => { delete r.node.street; r.node.board = [1, 2, 3]; }, ['node-board', 'node-street']],
  ['node board differs', FREE, (r) => { r.node.board = [TRI('8c'), TRI('Jc'), TRI('5h')]; }, ['node-board']],
  ['node pot differs', FACING, (r) => { r.node.pot = 4.9; }, ['node-pot']],
  ['node pot missing', FACING, (r) => { delete r.node.pot; }, ['node-pot']],
  ['node price differs (the to-call instead of the price)', FACING, (r) => { r.node.price = 1.5; }, ['node-price']],
  ['node hero stack differs', FACING, (r) => { r.node.heroStack = 24.9; }, ['node-hero-stack']],
  ['history too short', FACING, (r) => { r.node.history.pop(); }, ['node-history-length']],
  ['history too long', FACING, (r) => { r.node.history = new Array(8).fill(0).map(() => ({ seat: 0, slot: 0 })); }, ['node-history-length']],
  ['history between lo + 1 and everything without indices', FACING, (r) => { r.node.history = new Array(5).fill(0).map(() => ({ seat: 0, slot: 0 })); }, ['node-history-length']],
  ['history indices out of order', FACING, (r) => { r.node.history[1].historyIndex = 6; r.node.history[2].historyIndex = 5; }, ['node-history-index']],
  ['history skips a recorded action after the root', FACING, (r) => { r.node.history = [{ historyIndex: 3 }, { historyIndex: 4 }, { historyIndex: 5 }]; }, ['node-history-index']],
  ['node does not match the recorded line', FACING, (r) => { r.node.matchesRecordedLine = false; }, ['node-line-mismatch']],
  ['history not a list', FACING, (r) => { r.node.history = 'x'; }, ['node-history-length']],
  // source and claims
  ['source missing', FACING, (r) => { delete r.source; }, ['source-missing']],
  ['source label missing', FACING, (r) => { r.source.label = '  '; }, ['source-label-missing']],
  ['source label not a string', FACING, (r) => { delete r.source.label; }, ['source-label-missing']],
  ['source kind unknown', FACING, (r) => { r.source.kind = 'guess'; }, ['source-kind-unknown']],
  ['GTO claim', FACING, (r) => { r.gtoClaim = true; }, ['gto-claim']],
  ['no actions', FACING, (r) => { r.actions = []; delete r.betSizes; }, ['actions-missing']],
  ['actions not a list', FACING, (r) => { r.actions = {}; delete r.betSizes; }, ['actions-missing']],
];

test('every broken rule gives exactly its problem code (' + CASES.length + ' cases)', () => {
  for (const [name, dp, mut, want] of CASES) {
    const r = dp === FREE ? goodFree() : dp === NO_RAISE ? { source: clone(SOURCE), actions: [{ id: 'fold', kind: 'fold', toChips: 100, frequency: 0.4 }, { id: 'call', kind: 'call', toChips: 1190, frequency: 0.6 }], node: { street: 'preflop', pot: NO_RAISE.pot / 100, price: NO_RAISE.currentBet / 100 } } : goodFacing();
    if (name !== 'legal flag wrong') r.actions.forEach((a) => { delete a.legal; });   // a broken action would also carry a wrong legal flag
    mut(r);
    const v = DV.validate(dp, r);
    assert.equal(v.ok, false, name);
    assert.deepEqual(codes(v), want.slice().sort(), name + ': ' + JSON.stringify(v.problems));
    for (const p of v.problems) { assert.equal(typeof p.message, 'string'); assert.ok(p.message.length > 3); assert.ok(DV.CODES[p.code], p.code + ' is documented'); }
  }
  // every documented code except the structural ones is reached by a case above
  const reached = new Set(CASES.flatMap((c) => c[3]));
  const structural = ['invalid-decision-point', 'invalid-result', 'illegal-fold'];
  for (const c of Object.keys(DV.CODES)) if (!structural.includes(c)) assert.ok(reached.has(c), 'a case for ' + c);
});

test('an invalid decision point or result is a problem, never an exception', () => {
  for (const dp of [null, undefined, 5, {}, Object.assign(clone(FACING), { ok: false }), Object.assign(clone(FACING), { legal: null }), Object.assign(clone(FACING), { format: { bb: 0 } }),
    (() => { const d = clone(FACING); d.legal.minRaiseTo = 400.5; return d; })(), (() => { const d = clone(FACING); d.hero.stack = '2390'; return d; })(), (() => { const d = clone(FACING); d.street = 'showdown'; return d; })()]) {
    const v = DV.validate(dp, goodFacing()); assert.equal(v.ok, false); assert.deepEqual(codes(v), ['invalid-decision-point']);
  }
  for (const r of [null, undefined, 7, 'x', []]) { const v = DV.validate(FACING, r); assert.equal(v.ok, false); assert.deepEqual(codes(v), ['invalid-result']); }
  // canFold false while checking is not offered either (an impossible ledger state): illegal-fold
  const d = clone(FACING); d.legal.canFold = false; const v = DV.validate(d, goodFacing()); assert.deepEqual(codes(v), ['illegal-fold', 'legal-flag-mismatch']);
  // a getter that throws
  const evil = goodFacing(); Object.defineProperty(evil, 'actions', { get() { throw new Error('boom'); } });
  const ve = DV.validate(FACING, evil); assert.equal(ve.ok, false); assert.equal(ve.problems[0].code, 'invalid-result');
  // garbage actions and nodes
  for (const a of [[null], [1], [{}], [{ id: 1, kind: 'fold' }], [{ id: 'fold' }]]) { const r = goodFacing(); r.actions = a; const x = DV.validate(FACING, r); assert.equal(x.ok, false); }
  for (const n of [5, 'x', [], { pot: NaN, price: Infinity }]) { const r = goodFacing(); r.node = n; assert.equal(DV.validate(FACING, r).ok, false); }
});

test('legalActionsFromDecisionPoint: the Workbench legal action list (fold / check / call / raise range / all-in)', () => {
  assert.deepEqual(DV.legalActionsFromDecisionPoint(FACING), [
    { id: 'fold', kind: 'fold', toChips: 100, toBB: 1 },
    { id: 'call', kind: 'call', toChips: 250, toBB: 2.5, amountChips: 150, allIn: false },
    { id: 'raise', kind: 'raise', minToChips: 400, maxToChips: 2489, minBB: 4, maxBB: 24.89, idPattern: 'raise:<toChips>', note: 'raise to any whole chip amount from minToChips to maxToChips; maxRaiseTo itself is all-in' },
    { id: 'all-in', kind: 'all-in', toChips: 2490, toBB: 24.9 },
  ]);
  assert.deepEqual(DV.legalActionsFromDecisionPoint(FREE).map((a) => a.id), ['check', 'raise', 'all-in']);
  assert.deepEqual(DV.legalActionsFromDecisionPoint(NO_RAISE).map((a) => [a.id, a.toChips, a.allIn]), [['fold', 100, undefined], ['call', 1190, true]]);
  // a raise that can only be all-in has no raise range
  const d = clone(FACING); d.legal.minRaiseTo = 2490; d.legal.allInOnly = true;
  assert.deepEqual(DV.legalActionsFromDecisionPoint(d).map((a) => a.id), ['fold', 'call', 'all-in']);
  for (const bad of [null, {}, Object.assign(clone(FACING), { ok: false })]) assert.deepEqual(DV.legalActionsFromDecisionPoint(bad), []);
  // every listed action validates as an action of a result
  const list = DV.legalActionsFromDecisionPoint(FACING).filter((a) => a.id !== 'raise');
  const r = goodFacing(); r.actions = list.map((a) => ({ id: a.id, kind: a.kind, toChips: a.toChips, toBB: a.toBB, frequency: 1 / list.length })); r.betSizes = [24.9];
  assert.deepEqual(DV.validate(FACING, r), { ok: true, problems: [] });
  assert.equal(DV.actionId('raise', 750), 'raise:750'); assert.equal(DV.actionId('all-in', 2490), 'all-in'); assert.equal(DV.actionId('bet', 5), null);
});

test('the validator is independent of the translator and safe for the browser', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/decision-validator.js'), 'utf8');
  assert.ok(!/require\(/.test(src.replace(/module\.exports = factory\(\)/, '')), 'no require');
  assert.ok(!/solver-translate|WorkbenchSolverTranslate|mwcli-bridge/.test(src.replace(/\/\*[\s\S]*?\*\//, '')), 'no translator or bridge in the code');
  for (const w of ['child_process', 'fetch(', 'XMLHttpRequest', 'eval(', 'new Function', 'localhost', '127.0.0.1']) assert.ok(!src.includes(w), w);
  assert.deepEqual(DV.SOURCE_KINDS, ['native-calculation', 'precomputed-strategy', 'approximation', 'none']);
  assert.deepEqual(DV.KINDS, ['fold', 'check', 'call', 'raise', 'all-in']);
  assert.equal(DV.FREQ_TOL, 1e-6);
});

test('the engine actions of every scenario decision (engine-verified.json, mapped by mapNodeActions) validate', () => {
  const TR = require('../src/solver-translate-535.js');
  const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/m64/translate/engine-verified.json'), 'utf8')).scenarios;
  let n = 0;
  for (const name of Object.keys(V)) {
    const s = SC.find((x) => x.name === name), rec = REC.runScenario(Object.assign({ label: name }, s.script)).record, dp = HR.decisionPoint(rec, rec.source.scenario.heroActionIndex);
    const tr = TR.translate(dp, { payoff: s.payoff || 'chip' }), v = V[name], mp = TR.mapNodeActions(dp, { node: v.node, actions: v.actions });
    assert.equal(mp.ok, true, name);
    const k = mp.actions.length;
    const result = { source: { kind: 'native-calculation', label: 'EightMax 5.35 native' }, actions: mp.actions.map((a) => ({ id: a.id, kind: a.kind, toChips: a.toChips, toBB: a.toBB, frequency: 1 / k, evBB: null, legal: a.legal })),
      betSizes: mp.actions.filter((a) => a.kind === 'raise' || a.kind === 'all-in').map((a) => a.toBB),
      node: { path: tr.node.path, board: tr.node.board, street: v.node.street, pot: v.node.pot, price: v.node.price, heroStack: v.node.behind[v.node.actor],
        history: v.history.map((h, i) => Object.assign({ historyIndex: tr.steps[i].historyIndex }, h)), matchesRecordedLine: true } };
    const val = DV.validate(dp, result);
    assert.deepEqual(val, { ok: true, problems: [] }, name + ' ' + JSON.stringify(val.problems));
    n++;
  }
  assert.ok(n >= 37);
});
