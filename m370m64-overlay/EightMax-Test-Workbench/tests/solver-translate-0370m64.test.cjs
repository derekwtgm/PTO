'use strict';
// EightMax Test Workbench 0.37.0 Milestone 6.4: the native translation (src/solver-translate-535.js).
//  - cards / combos / canonical JSON / defaults / the measured numbers in the module;
//  - the first-integration decision translated field by field;
//  - every decision point of the example hands and of the scenario fixtures (tests/fixtures/m64/translate/scenarios.json, recorded
//    through tools/record-hands-0370m64.cjs runScenario): every recorded step is in the tree with its exact amount, the hero node equals
//    the decision point, and the engine's own answers (engine-verified.json, mwcli --node, build 2e68f567199245a4) are reproduced offline;
//  - explicit refusals (invalid-decision-point, invalid-options, unsupported-*) and menus / cap / noLimp / hero-action rules;
//  - checkNode and mapNodeActions, including negative cases;
//  - the independent Python reference (tools/standalone-spec-0370m64.py): canonical spec + node request identical for every decision
//    point both support (skipped when python3 is missing);
//  - the REAL solver (EIGHTMAX_M64_MWCLI, through analysis/mwcli-bridge.cjs; skipped when absent): the quick scenarios and every decision
//    point of the first-integration hand, small budgets (3,000 deals, threads <= 2, 1024 MiB), states in a temporary folder removed after.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), cp = require('node:child_process'), crypto = require('node:crypto');

const ROOT = path.resolve(__dirname, '..');
const TR = require('../src/solver-translate-535.js');
const HR = require('../src/hand-replay.js');
const RH = require('../src/recorded-hand.js');
const REC = require('../tools/record-hands-0370m64.cjs');

const FIX = path.join(ROOT, 'tests/fixtures/m64/translate');
const SCEN = JSON.parse(fs.readFileSync(path.join(FIX, 'scenarios.json'), 'utf8')).scenarios;
const VERIFIED = JSON.parse(fs.readFileSync(path.join(FIX, 'engine-verified.json'), 'utf8'));
const EXAMPLES = ['first-integration-bb-vs-co-open-2.0.jsonl', 'first-integration-bb-vs-co-open-2.5.jsonl', 'sample-8max-25bb-independent-mixed-seed21-50.jsonl']
  .map((f) => path.join(ROOT, 'examples/solver-analysis/hands', f));
const PY_TOOL = path.join(ROOT, 'tools/standalone-spec-0370m64.py');
const near = (a, b) => Math.abs(a - b) <= 1e-9;
const clone = (x) => JSON.parse(JSON.stringify(x));
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');

const readRecords = (file) => RH.parseJsonl(fs.readFileSync(file, 'utf8')).records;
let SCENARIO_CACHE = null;
function scenarios() {
  if (!SCENARIO_CACHE) SCENARIO_CACHE = SCEN.map((s) => { const rec = REC.runScenario(Object.assign({ label: s.name }, s.script)).record; return { s, rec, k: rec.source.scenario.heroActionIndex }; });
  return SCENARIO_CACHE;
}
const scenario = (name) => scenarios().find((x) => x.s.name === name);
const heroDP = (name) => { const x = scenario(name); return HR.decisionPoint(x.rec, x.k); };
function firstIntegrationDP() {
  const rec = readRecords(EXAMPLES[1])[0];
  return HR.decisionPoints(rec).find((d) => d.hero.position === 'BB' && d.street === 'preflop');
}
const NAMES = { fold: 'Fold', check: 'Check', call: 'Call', 'all-in': 'All-in' };
/** An mwcli --node answer built from the engine-verified fixture (or the emulator) for a translation. */
function fakeOutput(tr, verified) {
  const em = TR.emulate(tr.spec, tr.node.path);
  const v = verified || { node: { kind: 'decision', street: em.street, actor: em.actor, facing: em.facing, price: em.price, pot: em.pot, behind: em.behind, committed: em.committed },
    history: em.history.filter((h) => !h.chance).map((h) => ({ seat: h.seat, street: h.street, slot: h.slot, action: h.kind === 'raise' ? 'Raise to' : NAMES[h.kind], to: h.to })),
    actions: em.actions.map((a) => ({ slot: a.slot, name: a.kind === 'raise' ? (em.facing ? 'Raise to' : 'Bet to') : NAMES[a.kind], to: a.to })) };
  const cards = tr.spec.hands[tr.node.rangeSeat][tr.heroRangeIndex].slice(1, 3);
  return { engine: 'fake', study: {}, node: Object.assign({ stateId: 1, board: tr.node.board.slice() }, clone(v.node)), history: clone(v.history), actions: clone(v.actions),
    hands: { seat: tr.node.rangeSeat, items: [{ i: tr.heroRangeIndex, cards, blocked: false, row: true, key: { found: true } }] } };
}

// ------------------------------------------------------------------------------------------------------------------ basics
test('cards, combo ids and the full 1326 range follow the design (rank*4+suit; comboId(a<b) = sum_{i<a}(51-i) + (b-a-1))', () => {
  assert.equal(TR.cardIndex('2c'), 0); assert.equal(TR.cardIndex('2s'), 3); assert.equal(TR.cardIndex('As'), 51); assert.equal(TR.cardIndex('Td'), 33);
  assert.equal(TR.cardIndex('1c'), -1); assert.equal(TR.cardIndex('Ax'), -1); assert.equal(TR.cardIndex(5), -1);
  assert.equal(TR.comboId(0, 1), 0); assert.equal(TR.comboId(1, 0), 0); assert.equal(TR.comboId(0, 51), 50); assert.equal(TR.comboId(1, 2), 51); assert.equal(TR.comboId(50, 51), 1325);
  assert.equal(TR.comboId(TR.cardIndex('5d'), TR.cardIndex('5h')), 585);
  const r = TR.fullRange(); assert.equal(r.length, 1326);
  r.forEach((h, i) => { assert.equal(h[0], i); assert.ok(h[1] < h[2]); assert.equal(TR.comboId(h[1], h[2]), i); assert.equal(h[3], 1); });
  r[0][3] = 9; assert.equal(TR.fullRange()[0][3], 1, 'fullRange returns a copy');
});

test('canonicalJSON: sorted keys, numbers rounded to 1e-9 and written from the integer, undefined keys dropped', () => {
  assert.equal(TR.canonicalJSON({ b: 1, a: [0.1 + 0.2, -1e-10, 2.5e-9, -3.25, 1e21 / 1e12, null, true, 'x'], c: undefined }), '{"a":[0.3,0,0.000000003,-3.25,1000000000,null,true,"x"],"b":1}');
  assert.equal(TR.canonicalJSON(NaN), 'null'); assert.equal(TR.canonicalJSON(Infinity), 'null'); assert.equal(TR.canonicalJSON({ z: { y: 2, x: 1 } }), '{"z":{"x":1,"y":2}}');
  assert.equal(TR.canonicalJSON(24.900000000000002), '24.9'); assert.equal(TR.canonicalJSON(0.33), '0.33'); assert.equal(TR.canonicalJSON(-0), '0');
});

test('defaults: menus, seeds and codes as documented; the module header carries the measured first-integration numbers', () => {
  const D = TR.DEFAULTS;
  assert.equal(D.seed, 1899539349); assert.equal(D.rng, 1); assert.equal(D.abstraction, 'compact'); assert.equal(D.payoff, 'chip'); assert.equal(D.includeHeroAction, true);
  assert.deepEqual(D.menus.preflop, { cap: 4, bets: [[4, 2.2], [0, 0]], raises: [[3, 3], [0, 0]] });
  for (const st of ['flop', 'turn', 'river']) assert.deepEqual(D.menus[st], { cap: 2, bets: [[2, 0.33], [2, 0.66], [2, 1], [0, 0]], raises: [[3, 3], [0, 0]] });
  assert.ok(Object.isFrozen(D.menus.preflop.bets));
  for (const c of ['invalid-decision-point', 'unsupported-players', 'unsupported-street-root', 'unsupported-limp-line', 'unsupported-size', 'unsupported-payoff', 'unsupported-cash-feature'])
    assert.equal(typeof TR.CODES[c], 'string', c);
  assert.equal(TR.BUILD, '2e68f567199245a4');
  const M = TR.MEASURED_FIRST_INTEGRATION;
  assert.equal(M.threads, 2); assert.equal(M.memMiB, 2048); assert.deepEqual(M.path, [2, 0, 0]);
  const d100 = M.defaultMenus.find((r) => r.deals === 100000), d1m = M.defaultMenus.find((r) => r.deals === 1000000);
  assert.ok(d100.completed && d100.dealsPerSecond > 0 && d100.rows > 0 && d100.states > 0 && d100.tableMiB > 0);
  assert.equal(d1m.completed, false); assert.ok(d1m.dealsDone > 0 && d1m.dealsDone < 1000000, '1M deals did not fit in 2048 MiB with the default menus (stated, not hidden)');
  assert.ok(M.lightMenus.find((r) => r.deals === 1000000).completed);
  const src = fs.readFileSync(path.join(ROOT, 'src/solver-translate-535.js'), 'utf8');
  for (const w of ['DEFAULT MENUS', 'ROOT RULE', 'MODEL:', 'MEASURED', '100,000 deals', '1,000,000 deals', 'deals/s', 'rows', 'states', 'table']) assert.ok(src.includes(w), 'header names ' + w);
});

// ------------------------------------------------------------------------------------------------------------------ the first integration spot
test('the first-integration decision (BB vs CO 2.5 open) is translated field by field', () => {
  const dp = firstIntegrationDP(), tr = TR.translate(dp);
  assert.equal(tr.ok, true, tr.reason);
  assert.equal(tr.spec.protocol, 4); assert.equal(tr.spec.n, 4); assert.equal(tr.spec.algorithm, 'external'); assert.deepEqual(tr.spec.board, []);
  const R = tr.spec.rules;
  assert.deepEqual(R.stacks, [24.9, 24.9, 24.9, 24.9]); assert.deepEqual(R.posted, [0, 0, 0.5, 1]); assert.deepEqual(R.ownAnte, [0.1, 0.1, 0.1, 0.1]);
  assert.deepEqual(tr.spec.anteOf, [0.1, 0.1, 0.1, 0.1]); assert.ok(near(R.common, 0.4)); assert.ok(near(R.pot0, 0.8)); assert.deepEqual(R.prior, [0, 0, 0, 0]); assert.deepEqual(R.folded, []);
  assert.equal(R.pre, true); assert.equal(R.shove, false); assert.equal(R.noLimp, true);
  assert.deepEqual(R.sizes['0'].bets, [[4, 2.2], [0, 0], [4, 2.5]], 'the recorded 2.5 open is added (absolute)');
  assert.deepEqual(tr.changes, [{ change: 'add', street: 'preflop', which: 'bets', kind: 4, value: 2.5, target: 2.5, step: 0 }]);
  assert.equal(tr.spec.actionSeed, 1899539349); assert.deepEqual(tr.spec.state, { rng: 1, actionRng: 1899539349, iterations: 0, trainingDeals: 0, stateVisits: 0 });
  assert.equal(tr.spec.abstraction, 'compact'); assert.equal(tr.spec.hands.length, 4); assert.equal(tr.spec.hands[0].length, 1326);
  assert.deepEqual(dp.hero.cards, ['5d', '5h']);
  assert.deepEqual(tr.node, { path: [2, 0, 0], board: [], rangeSeat: 3, offset: 585, limit: 1 });
  assert.equal(tr.heroComboId, 585); assert.equal(tr.heroRangeIndex, 585);
  assert.deepEqual(tr.ev.hands, [585]); assert.deepEqual(tr.ev.path, [2, 0, 0]);
  assert.deepEqual(tr.liveSeats.map((s) => s.position), ['CO', 'BTN', 'SB', 'BB']);
  const x = tr.expected;
  assert.equal(x.actor, 3); assert.equal(x.street, 'preflop'); assert.ok(near(x.pot, 4.8)); assert.ok(near(x.price, 2.5)); assert.ok(near(x.toCall, 1.5));
  assert.deepEqual(x.behind.map((v) => +v.toFixed(9)), [22.4, 24.9, 24.4, 23.9]); assert.deepEqual(x.committed, [2.5, 0, 0.5, 1]);
  assert.deepEqual(x.actions.map((a) => [a.kind, +a.to.toFixed(9)]), [['fold', 1], ['call', 2.5], ['raise', 7.5], ['all-in', 24.9]]);
  assert.deepEqual(tr.model.rootAt, { historyIndex: 4, seat: 7, position: 'CO', type: 'raise', street: 'preflop' });
  assert.equal(tr.model.deadMoney.chips, 40); assert.deepEqual(tr.model.deadMoney.seats.map((s) => s.position), ['UTG', 'UTG+1', 'MP', 'HJ']);
  assert.ok(tr.model.assumptions.length >= 4 && tr.model.assumptions.every((a) => typeof a === 'string' && a.length > 10));
  assert.deepEqual(tr.recordedAction, { type: 'call', toChips: 250, toBB: 2.5, slot: 1, inTree: true });
  assert.equal(tr.specCanonical, TR.canonicalJSON(tr.spec));
  assert.deepEqual(tr.steps.map((s) => [s.position, s.type, s.slot, s.toChips]), [['CO', 'raise', 2, 250], ['BTN', 'fold', 0, null], ['SB', 'fold', 0, null]]);
  // the 2.0 open is a menu size? no: 2.0 is added too, 2.2 stays
  const dp2 = HR.decisionPoints(readRecords(EXAMPLES[0])[0]).find((d) => d.hero.position === 'BB' && d.street === 'preflop');
  const tr2 = TR.translate(dp2); assert.equal(tr2.ok, true); assert.deepEqual(tr2.spec.rules.sizes['0'].bets, [[4, 2.2], [0, 0], [4, 2]]);
  assert.deepEqual(tr2.expected.actions.map((a) => +a.to.toFixed(9)), [1, 2, 6, 24.9]);
  // deterministic
  assert.equal(TR.translate(dp).specCanonical, tr.specCanonical);
});

// ------------------------------------------------------------------------------------------------------------------ every decision point
function checkTranslation(dp, tr, label) {
  const bb = dp.format.bb;
  // every recorded step on the path is in the tree with the recorded amount
  const em = TR.emulate(tr.spec, tr.node.path);
  assert.equal(em.ok, true, label + ' emulate');
  const dec = em.history.filter((h) => !h.chance);
  assert.equal(dec.length, tr.steps.length, label + ' path length');
  tr.steps.forEach((st, i) => {
    const h = dp.history[st.historyIndex];
    assert.equal(h.seat, st.tableSeat, label); assert.equal(h.type, st.type, label);
    assert.equal(dec[i].seat, st.engineSeat, label + ' step seat ' + i);
    assert.equal(dec[i].kind === 'all-in' ? (h.type === 'call' ? 'call' : 'raise') : dec[i].kind === 'check' ? 'check' : dec[i].kind, h.type === 'call' && dec[i].kind === 'call' ? 'call' : h.type, label + ' step kind ' + i);
    if (h.type === 'raise' || h.type === 'call') assert.ok(near(dec[i].to * bb, h.to), label + ' step ' + i + ' amount ' + dec[i].to * bb + ' vs ' + h.to);
  });
  // every recorded action is on the path except preflop folds before the root
  const onPath = new Set(tr.steps.map((s) => s.historyIndex));
  dp.history.forEach((h, i) => { if (!onPath.has(i)) assert.ok(h.street === 'preflop' && h.type === 'fold' && i < (tr.model.rootAt.historyIndex < 0 ? dp.history.length : tr.model.rootAt.historyIndex) + 1, label + ' skipped ' + i); });
  // the node is the decision point
  assert.equal(em.kind, 'decision', label); assert.equal(em.actor, tr.node.rangeSeat, label); assert.equal(em.street, dp.street, label);
  assert.ok(near(em.pot, dp.pot / bb), label + ' pot'); assert.ok(near(em.price, dp.currentBet / bb), label + ' price');
  assert.ok(near(em.price - em.put[em.actor], dp.legal.toCall / bb), label + ' to call');
  tr.liveSeats.forEach((ls, e) => { const s = dp.seats.find((q) => q.seat === ls.tableSeat); assert.ok(near(em.behind[e], s.stack / bb), label + ' behind ' + ls.position); });
  assert.equal(tr.liveSeats[tr.node.rangeSeat].tableSeat, dp.hero.seat, label);
  assert.equal(tr.node.offset, TR.comboId(TR.cardIndex(dp.hero.cards[0]), TR.cardIndex(dp.hero.cards[1])), label);
  assert.deepEqual(tr.node.board, dp.board.map(TR.cardIndex), label);
  // the engine actions map to legal Workbench actions with whole chips
  const mp = TR.mapNodeActions(dp, fakeOutput(tr));
  assert.equal(mp.ok, true, label + ' ' + JSON.stringify(mp.problems));
  for (const a of mp.actions) assert.ok(Number.isSafeInteger(a.toChips) || (a.kind === 'fold' || a.kind === 'check'), label);
  // the hero's recorded action is in the tree (includeHeroAction) - except a raise where the engine offers none (no opponent can respond)
  const engineRaises = em.actions.some((a) => a.kind === 'raise' || a.kind === 'all-in');
  if (dp.recordedAction) assert.equal(tr.recordedAction.inTree, !(dp.recordedAction.type === 'raise' && !engineRaises), label + ' recorded ' + JSON.stringify(dp.recordedAction));
  if (dp.recordedAction && !tr.recordedAction.inTree) assert.ok(mp.notInTree.some((a) => a.id === 'raise'), label);
  return em;
}

test('every decision point of the example hands translates, with every recorded step exactly in the tree', () => {
  let n = 0, refused = [];
  for (const f of EXAMPLES) for (const rec of readRecords(f)) for (const dp of HR.decisionPoints(rec)) {
    const tr = TR.translate(dp), label = path.basename(f) + ' hand ' + rec.hand + ' action ' + dp.actionIndex;
    if (!tr.ok) { refused.push(label + ' ' + tr.code); continue; }
    checkTranslation(dp, tr, label); n++;
  }
  assert.deepEqual(refused, []);
  assert.equal(n, 14 + 14 + 813);
});

test('every scenario decision point (every action up to the hero) translates or is refused with its expected code', () => {
  let n = 0; const refused = [];
  for (const { s, rec, k } of scenarios()) {
    assert.equal(rec.replayCheck.ok, true, s.name + ' replay');
    for (const dp of HR.decisionPoints(rec).filter((d) => d.actionIndex <= k)) {
      const label = s.name + ' action ' + dp.actionIndex, tr = TR.translate(dp, { payoff: s.payoff || 'chip' });
      if (dp.actionIndex === k && s.expect) { assert.equal(tr.ok, false, label); assert.equal(tr.code, s.expect, label + ' ' + tr.reason); assert.ok(tr.reason.length > 10); continue; }
      if (!tr.ok) { refused.push(label + ' ' + tr.code + ': ' + tr.reason); continue; }
      checkTranslation(dp, tr, label); n++;
    }
  }
  // the only refusals before the hero decision: the scenarios whose whole hand is unsupported
  assert.ok(refused.every((r) => /^(cash-rake-noflopnodrop-off|cash-straddle-3bb|unsupported-raise-nobody-covers) /.test(r)), refused.join('\n'));
  assert.ok(n >= 150, n + ' decision points');
});

test('the engine answers (engine-verified.json, mwcli --node) are reproduced offline for every scenario hero decision', () => {
  assert.equal(VERIFIED.build, TR.BUILD);
  const names = Object.keys(VERIFIED.scenarios);
  assert.ok(names.length >= 37, names.length + ' verified scenarios');
  for (const name of names) {
    const v = VERIFIED.scenarios[name], x = scenario(name), dp = HR.decisionPoint(x.rec, x.k), tr = TR.translate(dp, { payoff: x.s.payoff || 'chip' });
    assert.equal(tr.ok, true, name);
    assert.deepEqual(tr.node.path, v.path, name + ' path'); assert.equal(tr.spec.n, v.n, name); assert.equal(tr.spec.protocol, v.protocol, name);
    const out = fakeOutput(tr, v), cn = TR.checkNode(tr, out, { requireKey: true });
    assert.equal(cn.ok, true, name + ' ' + JSON.stringify(cn.problems));
    // the offline emulator gives the engine's numbers (1e-9)
    const em = TR.emulate(tr.spec, tr.node.path);
    assert.equal(em.actions.length, v.actions.length, name);
    v.actions.forEach((a, i) => assert.ok(near(a.to, em.actions[i].to), name + ' action ' + i));
    em.history.filter((h) => !h.chance).forEach((h, i) => { assert.equal(h.seat, v.history[i].seat, name); assert.equal(h.slot, v.history[i].slot, name); assert.ok(near(h.to, v.history[i].to), name); });
    const mp = TR.mapNodeActions(dp, out); assert.equal(mp.ok, true, name + ' ' + JSON.stringify(mp.problems));
    // the hero's recorded action is one of the mapped actions
    const ra = dp.recordedAction;
    if (ra) {
      const ids = mp.actions.map((a) => a.id);
      const want = ra.type === 'raise' ? (ra.to === dp.legal.maxRaiseTo ? 'all-in' : 'raise:' + ra.to) : ra.type;
      assert.ok(ids.includes(want), name + ': recorded ' + want + ' in ' + ids.join(','));
    }
  }
});

test('coverage of the scenario fixtures: positions, streets, all-ins, BB ante, 6-max, cash protocol 5, ICM, stacks 5..100 bb', () => {
  const tags = new Set(), protos = new Set(), streets = new Set(), heroPos = new Set();
  for (const { s, rec, k } of scenarios()) {
    const dp = HR.decisionPoint(rec, k); HR.classify(dp).forEach((t) => tags.add(t)); streets.add(dp.street); heroPos.add(dp.hero.position);
    const tr = TR.translate(dp, { payoff: s.payoff || 'chip' }); if (tr.ok) protos.add(tr.spec.protocol + (tr.spec.icm ? '+icm' : '') + (tr.spec.cash && tr.spec.cash.straddle ? '+straddle' : '') + (tr.spec.cash && tr.spec.cash.rake ? '+rake' : ''));
  }
  for (const st of ['preflop', 'flop', 'turn', 'river']) assert.ok(streets.has(st), st);
  for (const p of ['UTG', 'UTG+1', 'MP', 'HJ', 'CO', 'BTN', 'SB', 'BB']) assert.ok(heroPos.has(p), p);
  for (const t of ['multiway', 'limped', '3bet', 'bb-ante', 'straddle', 'rake', 'short-stack', 'facing-all-in']) assert.ok(tags.has(t), t + ' in ' + [...tags].join(','));
  for (const p of ['4', '4+icm', '5+straddle+rake', '5+rake']) assert.ok(protos.has(p), p + ' in ' + [...protos].join(','));
});

// ------------------------------------------------------------------------------------------------------------------ refusals
test('refusals carry explicit codes and reasons and never throw (invalid decision points, options, payoff, street root)', () => {
  const dp = firstIntegrationDP();
  const code = (d, o) => { const r = TR.translate(d, o); assert.equal(r.ok, false); assert.equal(typeof r.reason, 'string'); assert.ok(r.reason.length > 5); return r.code; };
  for (const bad of [null, undefined, 7, 'x', [], {}, { kind: 'eightmax-workbench-decision-point', version: 1 }, Object.assign(clone(dp), { ok: false, problems: [{ code: 'x', message: 'y' }] }),
    Object.assign(clone(dp), { version: 2 }), Object.assign(clone(dp), { street: 'showdown' })]) assert.equal(code(bad), 'invalid-decision-point');
  const t = (mut) => { const d = clone(dp); mut(d); return code(d); };
  assert.equal(t((d) => { d.hero.cards = ['5d', '5d']; }), 'invalid-decision-point');
  assert.equal(t((d) => { d.hero.cards = ['5d', 'Xx']; }), 'invalid-decision-point');
  assert.equal(t((d) => { d.board = ['Ah', 'Kd', '2c']; }), 'invalid-decision-point');
  assert.equal(t((d) => { d.format.bb = 0; }), 'invalid-decision-point');
  assert.equal(t((d) => { d.seats[0].stack = 1.5; }), 'invalid-decision-point');
  assert.equal(t((d) => { d.seats.push(clone(d.seats[0])); }), 'invalid-decision-point');
  assert.equal(t((d) => { d.history[4].to = 2.5; }), 'invalid-decision-point');
  assert.equal(t((d) => { d.history[4].type = 'bet'; }), 'invalid-decision-point');
  assert.equal(t((d) => { d.hero.seat = 99; }), 'invalid-decision-point');
  assert.equal(t((d) => { d.legal = null; }), 'invalid-decision-point');
  // the engine reaches another node than the decision point: refused, not substituted
  assert.equal(t((d) => { d.pot += 1; }), 'engine-rules-mismatch');
  assert.equal(t((d) => { d.seats[7].stack -= 5; }), 'engine-rules-mismatch');
  assert.equal(t((d) => { d.history[4].to = 260; }), 'engine-rules-mismatch');
  // options
  for (const o of [{ seed: -1 }, { seed: 1.5 }, { rng: 'x' }, { abstraction: 'tiny' }, { actionStreams: 'x' }, { batchDeals: 0 }, { noLimp: 'yes' }, { menus: [] }, { menus: { preflp: {} } },
    { menus: { flop: { cap: 9 } } }, { menus: { flop: { cap: 0 } } }, { menus: { flop: { bets: [[5, 1]] } } }, { menus: { flop: { bets: [[2, -1]] } } }, { menus: { flop: { bets: [[2, 0.5], [2, 0.6], [2, 0.7], [2, 0.8], [2, 0.9], [0, 0]] } } },
    { menus: { turn: { raises: [[3]] } } }, { menus: { river: 5 } }]) assert.equal(code(dp, o), 'invalid-options', JSON.stringify(o));
  assert.equal(code(dp, { rootStreet: 'flop' }), 'unsupported-street-root');
  assert.equal(TR.translate(dp, { rootStreet: 'preflop' }).ok, true);
  for (const p of ['bounty', 'satellite', 'ev']) assert.equal(code(dp, { payoff: p }), 'unsupported-payoff', p);
  assert.equal(code(dp, { payoff: 'icm' }), 'unsupported-payoff', 'ICM without a tournament context');
  assert.equal(t((d) => { d.tournamentContext = { payouts: [5, 3, 2], bounties: [1, 1] }; }), 'unsupported-payoff');
  // a getter that throws inside the decision point: still an answer, never an exception
  const evil = clone(dp); Object.defineProperty(evil, 'history', { get() { throw new Error('boom'); } });
  assert.equal(TR.translate(evil).ok, false);
});

test('unsupported-players, unsupported-limp-line, unsupported-size and unsupported-cash-feature', () => {
  // nine live seats
  const dp9 = heroDP('first-in-UTG'), d = clone(dp9);
  d.seats.unshift(Object.assign(clone(d.seats[0]), { seat: 9, position: 'UTG-1' }));
  const r9 = TR.translate(d); assert.equal(r9.ok, false); assert.equal(r9.code, 'unsupported-players');
  // a limp on the path with noLimp forced on
  const lim = heroDP('limped-bb-option');
  assert.equal(TR.translate(lim).ok, true); assert.equal(TR.translate(lim).spec.rules.noLimp, false);
  assert.ok(TR.translate(lim).changes.some((c) => c.change === 'noLimp' && c.value === false));
  const rl = TR.translate(lim, { noLimp: true }); assert.equal(rl.ok, false); assert.equal(rl.code, 'unsupported-limp-line');
  // a raise the engine cannot offer (no opponent can respond)
  const rs = TR.translate(heroDP('unsupported-raise-nobody-covers')); assert.equal(rs.ok, false); assert.equal(rs.code, 'unsupported-size'); assert.match(rs.reason, /no opponent can respond/);
  // cash features
  const c1 = TR.translate(heroDP('cash-rake-noflopnodrop-off')); assert.equal(c1.code, 'unsupported-cash-feature'); assert.match(c1.reason, /no flop, no drop/);
  const c2 = TR.translate(heroDP('cash-straddle-3bb')); assert.equal(c2.code, 'unsupported-cash-feature'); assert.match(c2.reason, /2 bb straddle/);
  const cr = heroDP('cash-rake-flop'); const big = clone(cr); big.format.rake.percent = 30;
  assert.equal(TR.translate(big).code, 'unsupported-cash-feature');
  assert.equal(TR.translate(cr, { payoff: 'icm' }).code, 'unsupported-payoff');
  // supported cash: protocol 5 with the exact cash block
  const ok = TR.translate(heroDP('cash-straddle-rake-bb'));
  assert.equal(ok.ok, true); assert.equal(ok.spec.protocol, 5); assert.equal(ok.spec.baseProtocol, 4);
  assert.equal(ok.spec.cash.model, 'cash-5.20-v1'); assert.deepEqual(ok.spec.cash.straddle, { seat: 0, amount: 2 }); assert.ok(ok.spec.cash.rake.rate > 0);
  assert.deepEqual(ok.spec.rules.posted.slice(0, 1).concat(ok.spec.rules.posted.slice(-2)), [2, 0.5, 1]);
  assert.equal(ok.model.payoff, 'chip-after-rake'); assert.equal(ok.model.straddle, true);
  const rk = TR.translate(cr); assert.equal(rk.spec.protocol, 5); assert.equal(rk.spec.rules.posted[0], 0); assert.equal(rk.spec.cash.straddle, undefined);
  // a plain cash hand without rake stays protocol 4
  assert.equal(TR.translate(heroDP('cash-plain')).spec.protocol, 4);
});

// 0.37.0 Milestone 6.4 review fix: the ledger caps the rake with rake.capsByPlayers[players dealt in] (0 = no cap); the spec must use that cap
test('cash rake: the cap for the number of players dealt in (capsByPlayers) is the spec cap; the Python reference agrees', () => {
  const x = scenario('cash-rake-flop'), n = x.rec.game.dealtIn, bb = x.rec.game.bb;
  const withCaps = (caps) => { const r = clone(x.rec); r.game.rake.capsByPlayers = caps; assert.equal(RH.validate(r).ok, true); return r; };
  const plain = TR.translate(HR.decisionPoint(x.rec, x.k));
  assert.equal(plain.ok, true); assert.equal(plain.spec.cash.rake.cap, x.rec.game.rake.cap / bb);
  const recs = { one: withCaps({ [n]: bb }), none: withCaps({ [n]: 0 }), other: withCaps({ [n === 2 ? 3 : 2]: bb }) };
  const one = TR.translate(HR.decisionPoint(recs.one, x.k)), none = TR.translate(HR.decisionPoint(recs.none, x.k)), other = TR.translate(HR.decisionPoint(recs.other, x.k));
  assert.equal(one.ok, true); assert.deepEqual(one.spec.cash.rake, { rate: x.rec.game.rake.percent / 100, cap: 1 });
  assert.ok(one.model.assumptions.some((a) => /capped at 1 bb \(the cap for \d+ players dealt in, rake\.capsByPlayers\)/.test(a)), JSON.stringify(one.model.assumptions));
  assert.equal(none.ok, true); assert.deepEqual(none.spec.cash.rake, { rate: x.rec.game.rake.percent / 100 }, 'capsByPlayers 0 = no cap');
  assert.equal(other.ok, true); assert.deepEqual(other.spec.cash.rake, plain.spec.cash.rake, 'a cap for another player count does not apply');
  const bad = HR.decisionPoint(recs.one, x.k); bad.format.rake.capsByPlayers = { [n]: 1.5 };
  assert.equal(TR.translate(bad).code, 'unsupported-cash-feature');
  if (cp.spawnSync('python3', ['--version'], { encoding: 'utf8' }).status === 0) {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'm64-caps-py-'));
    try {
      for (const [name, rec] of Object.entries(recs)) {
        const f = path.join(d, name + '.jsonl'); fs.writeFileSync(f, RH.toJsonl([rec]));
        const r = cp.spawnSync('python3', [PY_TOOL, f, '--hand', String(rec.hand), '--action', String(x.k), '--out-spec', path.join(d, name + '-s.json'), '--out-node', path.join(d, name + '-n.json')], { encoding: 'utf8', timeout: 120000 });
        assert.equal(r.status, 0, r.stdout + r.stderr);
        const js = TR.translate(HR.decisionPoint(rec, x.k));
        assert.equal(sha(TR.canonicalJSON(JSON.parse(fs.readFileSync(path.join(d, name + '-s.json'), 'utf8')))), sha(js.specCanonical), name + ': Python and JavaScript specs are canonically identical');
      }
    } finally { fs.rmSync(d, { recursive: true, force: true }); }
  }
});

// 0.37.0 Milestone 6.4 review fix: the big-blind-ante side-pot models differ only when a live seat starts below bb + ante: refused there
test('big-blind ante: a live stack below the big blind plus the ante is refused (unsupported-ante-side-pot); the Python reference agrees', () => {
  const mk = (st) => { const script = { format: 'tournament-8max', anteType: 'big-blind', stacksBB: [25, 25, 25, 25, 25, 25, 25, st], seed: 35, button: 0, fillFolds: true,
    line: [{ pos: 'CO', type: 'raise', toBB: st }, { pos: 'BTN', type: 'fold' }, { pos: 'SB', type: 'fold' }, { pos: 'BB', type: 'call', decision: true }], then: 'passive' };
    const rec = REC.runScenario(Object.assign({ label: 'bba-short-' + st }, script)).record; return { rec, k: rec.source.scenario.heroActionIndex }; };
  const short = mk(1.8), ok = mk(2.5);
  const a = TR.translate(HR.decisionPoint(short.rec, short.k)), b = TR.translate(HR.decisionPoint(ok.rec, ok.k));
  assert.equal(a.ok, false); assert.equal(a.code, 'unsupported-ante-side-pot'); assert.match(a.reason, /CO starts with 1\.8 bb, below the big blind plus the ante \(2 bb\)/);
  assert.equal(b.ok, true, 'at bb + ante or more the two models agree'); assert.ok(b.model.assumptions.some((x) => /big-blind ante/.test(x)));
  assert.ok(TR.CODES['unsupported-ante-side-pot']);
  if (cp.spawnSync('python3', ['--version'], { encoding: 'utf8' }).status === 0) {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'm64-bba-py-'));
    try {
      for (const [name, x, code] of [['short', short, 3], ['ok', ok, 0]]) {
        const f = path.join(d, name + '.jsonl'); fs.writeFileSync(f, RH.toJsonl([x.rec]));
        const r = cp.spawnSync('python3', [PY_TOOL, f, '--hand', String(x.rec.hand), '--action', String(x.k), '--out-spec', path.join(d, name + '-s.json'), '--out-node', path.join(d, name + '-n.json')], { encoding: 'utf8', timeout: 120000 });
        assert.equal(r.status, code, name + ': ' + r.stdout + r.stderr);
        if (code === 3) assert.equal(JSON.parse(r.stdout).code, 'unsupported-ante-side-pot');
      }
    } finally { fs.rmSync(d, { recursive: true, force: true }); }
  }
});

// 0.37.0 Milestone 6.4 review fix: noLimp and the sizes added from the record are model assumptions (shown in the result and the section)
test('tree assumptions: no open limp (noLimp) and the recorded size added to the menu are listed in model.assumptions', () => {
  const rec = RH.parseJsonl(fs.readFileSync(path.join(__dirname, '..', 'examples', 'solver-analysis', 'hands', 'first-integration-bb-vs-co-open-2.5.jsonl'), 'utf8')).records[0];
  const tr = TR.translate(HR.decisionPoint(rec, 7));
  assert.equal(tr.ok, true); assert.equal(tr.model.noLimp, true);
  assert.ok(tr.model.assumptions.some((x) => /^no open limp in the tree \(noLimp\)/.test(x)), JSON.stringify(tr.model.assumptions));
  assert.ok(tr.model.assumptions.includes('recorded size added to the tree: preflop open to 2.5 bb (the hand\'s recorded size), next to the menu sizes to 2.2 bb, all-in'), JSON.stringify(tr.model.assumptions));
  assert.deepEqual(tr.changes, [{ change: 'add', street: 'preflop', which: 'bets', kind: 4, value: 2.5, target: 2.5, step: 0 }]);
});

test('ICM: start = live seats then the other players (folded before the root, other tables); payouts descending', () => {
  const dp = heroDP('icm-bb-vs-btn'), tr = TR.translate(dp, { payoff: 'icm' });
  assert.equal(tr.ok, true, tr.reason); assert.equal(tr.model.payoff, 'icm');
  const I = tr.spec.icm, bb = dp.format.bb;
  assert.deepEqual(I.payouts, [500, 300, 200]);
  assert.equal(I.start.length, tr.spec.n + I.others.length);
  assert.deepEqual(I.start.slice(0, tr.spec.n), tr.liveSeats.map((ls) => dp.seats.find((s) => s.seat === ls.tableSeat).startStack / bb));
  assert.deepEqual(I.start.slice(tr.spec.n), I.others);
  assert.deepEqual(I.others.slice(-3), [15, 30, 22]);
  assert.equal(I.others.length, 5 + 3, 'five seats folded before the root, three players elsewhere');
  const chip = TR.translate(dp); assert.equal(chip.spec.icm, undefined); assert.notEqual(chip.specCanonical, tr.specCanonical);
  const bad = clone(dp); bad.tournamentContext.payouts = [100, 300]; assert.equal(TR.translate(bad, { payoff: 'icm' }).code, 'unsupported-payoff');
  const many = clone(dp); many.tournamentContext.otherStacks = new Array(9).fill(1000); assert.equal(TR.translate(many, { payoff: 'icm' }).code, 'unsupported-payoff');
});

test('menus: opts.menus replaces a street; recorded sizes are added, unused menu sizes dropped at 5, caps raised; MENU_PRESETS.light', () => {
  const dp = firstIntegrationDP();
  const five = TR.translate(dp, { menus: { preflop: { bets: [[4, 2], [4, 2.1], [4, 2.3], [4, 2.4], [0, 0]] } } });
  assert.equal(five.ok, true, five.reason);
  assert.deepEqual(five.spec.rules.sizes['0'].bets, [[4, 2], [4, 2.1], [4, 2.3], [0, 0], [4, 2.5]]);
  assert.deepEqual(five.changes.filter((c) => c.change === 'drop').map((c) => c.value), [2.4]);
  assert.deepEqual(five.menus.preflop.bets.map((b) => b.origin), ['menu', 'menu', 'menu', 'menu', 'recorded']);
  // cap 1 with a 3-bet on the path: the cap is raised to what the line needs
  const tb = heroDP('3bet-co-faces'), capped = TR.translate(tb, { menus: { preflop: { cap: 1 } } });
  assert.equal(capped.ok, true, capped.reason);
  assert.ok(capped.spec.rules.sizes['0'].cap >= 2); assert.ok(capped.changes.some((c) => c.change === 'cap' && c.street === 'preflop'));
  // the light preset
  const light = TR.translate(dp, { menus: TR.MENU_PRESETS.light });
  assert.equal(light.ok, true); assert.equal(light.spec.rules.sizes['3'].cap, 2); assert.deepEqual(light.spec.rules.sizes['3'].bets, [[2, 0.5], [0, 0]]);
  assert.deepEqual(light.node.path, [2, 0, 0]);
  // postflop recorded sizes: a bet as a pot fraction, a raise as a multiple of the price (exact to 1e-9)
  const fl = TR.translate(heroDP('flop-bet-faces'));
  const add = fl.changes.filter((c) => c.change === 'add' && c.street === 'flop');
  assert.ok(add.length >= 1 && add.every((c) => c.kind === 2 || c.kind === 3 || c.kind === 4));
});

test('includeHeroAction: the hero\'s recorded raise size is an option by default; off, it may be missing (reported, not refused)', () => {
  const dp = heroDP('first-in-UTG');   // UTG opens 2.3 bb
  const on = TR.translate(dp), off = TR.translate(dp, { includeHeroAction: false });
  assert.equal(on.ok, true); assert.equal(off.ok, true);
  assert.equal(on.recordedAction.inTree, true); assert.equal(off.recordedAction.inTree, false);
  assert.ok(on.spec.rules.sizes['0'].bets.some((b) => b[0] === 4 && near(b[1], 2.3)));
  assert.ok(!off.spec.rules.sizes['0'].bets.some((b) => b[0] === 4 && near(b[1], 2.3)));
  const mp = TR.mapNodeActions(dp, fakeOutput(off));
  assert.ok(mp.notInTree.some((a) => a.id === 'raise-other-sizes'));
});

test('blind versus blind keeps the seat before the SB as a folding live seat; a heads-up table plays heads-up order', () => {
  const tr = TR.translate(heroDP('first-in-SB-bvb'));
  assert.equal(tr.ok, true); assert.equal(tr.spec.n, 3); assert.equal(tr.model.blindVersusBlind, true); assert.deepEqual(tr.node.path, [0]);
  assert.ok(tr.model.assumptions.some((a) => /blind-vs-blind/.test(a)));
  const fl = TR.translate(heroDP('bvb-flop')); assert.equal(fl.ok, true); assert.equal(fl.liveSeats[fl.expected.actor].position, 'BB');
  const hu = TR.translate(heroDP('heads-up-table')); assert.equal(hu.ok, true); assert.equal(hu.spec.n, 2); assert.equal(hu.model.blindVersusBlind, false);
});

// ------------------------------------------------------------------------------------------------------------------ checkNode / mapNodeActions
test('checkNode flags every identity difference; mapNodeActions maps, rounds and flags', () => {
  const dp = firstIntegrationDP(), tr = TR.translate(dp), good = fakeOutput(tr);
  assert.deepEqual(TR.checkNode(tr, good, { requireKey: true, requireRow: true }), { ok: true, problems: [] });
  const bad = (mut, code, opts) => { const o = clone(good); mut(o); const r = TR.checkNode(tr, o, opts); assert.equal(r.ok, false, code); assert.ok(r.problems.some((p) => p.code === code), code + ' in ' + JSON.stringify(r.problems)); };
  bad((o) => { o.node.actor = 2; }, 'node-actor');
  bad((o) => { o.node.street = 'flop'; }, 'node-street');
  bad((o) => { o.node.kind = 'terminal'; }, 'node-kind');
  bad((o) => { o.node.pot = 4.81; }, 'node-pot');
  bad((o) => { o.node.price = 2; }, 'node-price');
  bad((o) => { o.node.behind[0] = 22.3; }, 'node-behind');
  bad((o) => { o.node.committed = [2.5, 0, 0.5]; }, 'node-committed');
  bad((o) => { o.actions.pop(); }, 'node-actions');
  bad((o) => { o.history.pop(); }, 'history-length');
  bad((o) => { o.history[0].to = 2.2; }, 'history-amount');
  bad((o) => { o.history[1].slot = 1; }, 'history-step');
  bad((o) => { o.node.board = [1, 2, 3]; }, 'node-board');
  bad((o) => { o.hands.items = []; }, 'hero-item-missing');
  bad((o) => { o.hands.items[0].cards = [0, 1]; }, 'hero-cards');
  bad((o) => { o.hands.items[0].blocked = true; }, 'hero-blocked');
  bad((o) => { o.hands.seat = 0; }, 'hero-seat');
  bad((o) => { o.hands.items[0].key.found = false; }, 'hero-key-not-found', { requireKey: true });
  bad((o) => { o.hands.items[0].row = false; }, 'hero-row-not-visited', { requireRow: true });
  assert.equal(TR.checkNode({ ok: false }, good).ok, false); assert.equal(TR.checkNode(tr, null).ok, false); assert.equal(TR.checkNode(tr, { node: 5 }).ok, false);

  const mp = TR.mapNodeActions(dp, good);
  assert.equal(mp.ok, true, JSON.stringify(mp.problems));
  assert.deepEqual(mp.actions.map((a) => [a.id, a.kind, a.toChips, a.legal]), [['fold', 'fold', 100, true], ['call', 'call', 250, true], ['raise:750', 'raise', 750, true], ['all-in', 'all-in', 2490, true]]);
  assert.deepEqual(mp.notInTree.map((a) => a.id), ['raise-other-sizes']);
  // a fractional raise is rounded to whole chips and flagged
  const o2 = clone(good); o2.actions[2].to = 7.555; const m2 = TR.mapNodeActions(dp, o2);
  assert.equal(m2.actions[2].id, 'raise:756'); assert.equal(m2.actions[2].rounded, true); assert.ok(Math.abs(m2.actions[2].exactChips - 755.5) < 1e-9); assert.equal(m2.ok, true);
  // an engine raise outside the Workbench range, a wrong call, a duplicate, no fold, a facing mismatch
  const o3 = clone(good); o3.actions[2].to = 3; const m3 = TR.mapNodeActions(dp, o3); assert.equal(m3.ok, false); assert.ok(m3.problems.some((p) => p.code === 'engine-action-illegal'));
  const o4 = clone(good); o4.actions[1].to = 2; assert.ok(TR.mapNodeActions(dp, o4).problems.some((p) => p.code === 'engine-action-illegal'));
  const o5 = clone(good); o5.actions[2].to = 24.9; o5.actions[2].name = 'Raise to'; assert.ok(TR.mapNodeActions(dp, o5).problems.some((p) => p.code === 'duplicate-action'));
  const o6 = clone(good); o6.actions = o6.actions.slice(1).map((a, i) => Object.assign(a, { slot: i + 1 })); const m6 = TR.mapNodeActions(dp, o6);
  assert.ok(m6.notInTree.some((a) => a.id === 'fold'));
  const o7 = clone(good); o7.node.facing = false; assert.ok(TR.mapNodeActions(dp, o7).problems.some((p) => p.code === 'facing-mismatch'));
  const o8 = clone(good); o8.actions = [o8.actions[0], o8.actions[1]]; const m8 = TR.mapNodeActions(dp, o8);
  assert.ok(m8.notInTree.some((a) => a.id === 'raise'));
  // not facing: a fold is illegal (checking is free); the unopened first-in node has no call (noLimp)
  const fi = heroDP('first-in-CO'), tf = TR.translate(fi), of = fakeOutput(tf), mf = TR.mapNodeActions(fi, of);
  assert.equal(mf.ok, true); assert.ok(mf.notInTree.some((a) => a.id === 'call'));
  const lb = heroDP('limped-bb-option'), tl = TR.translate(lb), ol = fakeOutput(tl);
  ol.actions.unshift({ slot: 0, name: 'Fold', to: 1 }); ol.actions.forEach((a, i) => { a.slot = i; });
  assert.ok(TR.mapNodeActions(lb, ol).problems.some((p) => p.code === 'engine-action-illegal' && /fold when checking is free/.test(p.message)));
  assert.equal(TR.mapNodeActions(null, good).ok, false); assert.equal(TR.mapNodeActions(dp, {}).ok, false);
});

// ------------------------------------------------------------------------------------------------------------------ the Python reference
const PY = cp.spawnSync('python3', ['--version'], { encoding: 'utf8' });
const NO_PY = PY.status === 0 ? false : 'python3 is not available (' + (PY.error ? PY.error.code : 'exit ' + PY.status) + ')';

test('the independent Python reference writes the same canonical spec and node request for every decision point', { skip: NO_PY }, () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'm64-translate-py-'));
  try {
    const scenFile = path.join(tmp, 'scenarios.jsonl');
    fs.writeFileSync(scenFile, RH.toJsonl(scenarios().map((x) => x.rec)));
    const runs = EXAMPLES.map((f) => [f, 'chip']).concat([[scenFile, 'chip'], [scenFile, 'icm']]);
    const total = { both: 0, refusedBoth: 0 };
    for (const [file, payoff] of runs) {
      const out = path.join(tmp, 'batch-' + payoff + '-' + path.basename(file));
      const r = cp.spawnSync('python3', [PY_TOOL, file, '--batch', out, '--payoff', payoff], { encoding: 'utf8', timeout: 120000 });
      assert.equal(r.status, 0, r.stdout + r.stderr);
      const py = new Map(fs.readFileSync(out, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).map((x) => [x.record + ':' + x.action, x]));
      readRecords(file).forEach((rec, ri) => { for (const dp of HR.decisionPoints(rec)) {
        const p = py.get(ri + ':' + dp.actionIndex), label = path.basename(file) + ' ' + payoff + ' hand ' + rec.hand + ' action ' + dp.actionIndex;
        assert.ok(p, label + ' missing in the Python batch');
        const tr = TR.translate(dp, { payoff });
        assert.equal(p.ok, tr.ok, label + ': JS ' + (tr.ok ? 'ok' : tr.code + ' ' + tr.reason) + ', Python ' + (p.ok ? 'ok' : p.code + ' ' + p.reason));
        if (tr.ok) {
          assert.equal(p.canonicalSha256, sha(tr.specCanonical), label + ' spec');
          assert.equal(p.nodeCanonical, TR.canonicalJSON(tr.node), label + ' node');
          total.both++;
        } else { assert.equal(p.code, tr.code, label + ' code'); total.refusedBoth++; }
      } });
    }
    assert.ok(total.both >= 1000, JSON.stringify(total));
    // single mode: the files it writes are the JS translation; exit 3 for an unsupported decision, 2 for usage
    const rec0 = readRecords(EXAMPLES[1])[0], dp = firstIntegrationDP(), tr = TR.translate(dp);
    const sp = path.join(tmp, 'spec.json'), np = path.join(tmp, 'node.json');
    const one = cp.spawnSync('python3', [PY_TOOL, EXAMPLES[1], '--hand', String(rec0.hand), '--action', String(dp.actionIndex), '--out-spec', sp, '--out-node', np, '--deals', '3000'], { encoding: 'utf8' });
    assert.equal(one.status, 0, one.stdout + one.stderr);
    const summary = JSON.parse(one.stdout);
    assert.equal(summary.canonicalSha256, sha(tr.specCanonical));
    assert.equal(TR.canonicalJSON(JSON.parse(fs.readFileSync(sp, 'utf8'))), tr.specCanonical);
    assert.equal(TR.canonicalJSON(JSON.parse(fs.readFileSync(np, 'utf8'))), TR.canonicalJSON(tr.node));
    const x = scenario('cash-straddle-3bb'), f3 = path.join(tmp, 'one.jsonl'); fs.writeFileSync(f3, RH.toJsonl([x.rec]));
    const three = cp.spawnSync('python3', [PY_TOOL, f3, '--hand', String(x.rec.hand), '--action', String(x.k), '--out-spec', sp, '--out-node', np], { encoding: 'utf8' });
    assert.equal(three.status, 3); assert.equal(JSON.parse(three.stdout).code, 'unsupported-cash-feature');
    const two = cp.spawnSync('python3', [PY_TOOL, f3, '--hand', String(x.rec.hand)], { encoding: 'utf8' }); assert.equal(two.status, 2);
    // the Python file uses the standard library only
    const src = fs.readFileSync(PY_TOOL, 'utf8');
    const imports = [...src.matchAll(/^\s*(?:import|from)\s+([A-Za-z_][A-Za-z0-9_.]*)/gm)].map((m) => m[1].split('.')[0]);
    for (const m of imports) assert.ok(['argparse', 'hashlib', 'json', 'math', 'sys'].includes(m), 'stdlib import ' + m);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

// ------------------------------------------------------------------------------------------------------------------ the real solver
const SI = require('../analysis/solver-identity.cjs');
const LOC = SI.locate({ env: process.env });
const NO_ENGINE = LOC.ok ? false : 'no real mwcli: ' + LOC.message;

test('REAL mwcli (small budgets): the quick scenarios and every first-integration decision reach the recorded line exactly', { skip: NO_ENGINE, timeout: 600000 }, async () => {
  const MB = require('../analysis/mwcli-bridge.cjs');
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'm64-translate-engine-'));
  const bridge = MB.create({ program: LOC.program, workBase: work });
  const t0 = Date.now(); let checked = 0, rowVisited = 0;
  try {
    const b = await bridge.buildId({}); assert.equal(b.ok, true, b.message); assert.equal(b.build, TR.BUILD);
    // a small budget first; when the hero hand's abstraction key is not in the table yet (a deep postflop node), 20,000 deals
    const run = async (dp, tr, label, deals, verified) => {
      for (const d of deals >= 20000 ? [deals] : [deals, 20000]) {
        const t = await bridge.train(tr.spec, { deals: d, threads: Math.min(2, MB.LIMITS.threads.max), memMiB: 1024, keep: true, timeoutMs: 300000 });
        assert.equal(t.ok, true, label + ' train ' + t.code + ' ' + t.message);
        try {
          const q = await bridge.node(tr.spec, t.statePath, tr.node, { memMiB: 1024, timeoutMs: 120000 });
          assert.equal(q.ok, true, label + ' node ' + q.code + ' ' + q.message);
          const cn = TR.checkNode(tr, q.output);
          assert.equal(cn.ok, true, label + ' ' + JSON.stringify(cn.problems));
          const mp = TR.mapNodeActions(dp, q.output);
          assert.equal(mp.ok, true, label + ' ' + JSON.stringify(mp.problems));
          assert.ok(mp.actions.every((a) => Number.isSafeInteger(a.toChips)), label);
          if (verified) {
            assert.deepEqual(q.output.actions.map((a) => [a.slot, a.name, a.to]), verified.actions.map((a) => [a.slot, a.name, a.to]), label + ' = engine-verified.json');
            assert.deepEqual(q.output.history.filter((h) => !h.chance).map((h) => [h.seat, h.slot, h.action, h.to]), verified.history.map((h) => [h.seat, h.slot, h.action, h.to]), label);
          }
          const item = q.output.hands.items.find((h) => h.i === tr.heroRangeIndex);
          if (!(item.key && item.key.found) && d < 20000) continue;
          assert.equal(item.key.found, true, label + ': the hero hand key at ' + d + ' deals');
          if (item.row) rowVisited++;
          checked++;
          return q.output;
        } finally { bridge.cleanup(t.jobDir); }
      }
      return null;
    };
    for (const { s, rec, k } of scenarios().filter((x) => x.s.quick)) {
      const dp = HR.decisionPoint(rec, k), tr = TR.translate(dp, { payoff: s.payoff || 'chip' });
      assert.equal(tr.ok, true, s.name);
      await run(dp, tr, s.name, 3000, VERIFIED.scenarios[s.name]);
    }
    const rec = readRecords(EXAMPLES[1])[0];
    for (const dp of HR.decisionPoints(rec)) { const tr = TR.translate(dp); assert.equal(tr.ok, true); await run(dp, tr, 'first-integration action ' + dp.actionIndex, 3000, null); }
    // the hero row of the first-integration decision at 20,000 deals
    const dp = firstIntegrationDP(), tr = TR.translate(dp), out = await run(dp, tr, 'first-integration BB 20k', 20000, null);
    const item = out.hands.items.find((h) => h.i === 585);
    assert.equal(item.row, true); assert.equal(item.key.found, true); assert.deepEqual(item.cards.slice().sort((a, b) => a - b), [13, 14]);
    assert.equal(item.average.length, 4); assert.ok(Math.abs(item.average.reduce((a, x) => a + x, 0) - 1) < 1e-9);
    assert.ok(checked >= 30, checked + ' engine nodes');
  } finally {
    bridge.cleanupAll(); fs.rmSync(work, { recursive: true, force: true });
    console.log('# real mwcli: ' + checked + ' nodes checked, hero rows visited ' + rowVisited + ', ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s');
  }
  assert.equal(fs.existsSync(work), false, 'the temporary states are removed');
});
