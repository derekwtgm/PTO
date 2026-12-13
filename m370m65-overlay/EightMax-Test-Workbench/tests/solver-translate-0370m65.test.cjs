'use strict';
// EightMax Test Workbench 0.37.0 Milestone 6.5 (package T): the 5.36 translation (src/solver-translate-536.js).
//  - routes: preflop-mccfr (spec bytes identical to 535 on every scenario), mw-mccfr-postflop, hu-dcfr; refusals;
//  - postflop root: chip conservation (pot0 rule), postflop order, weighted ranges / blocked combos, hero floor, side-pot layers,
//    all-in seats, more than 6 live seats refused, recorded sizes added to the tree;
//  - the heads-up DCFR tree model (huEmulate) against node_info of the compiled solver.c (tests/fixtures/m65/dcfr-tree/reference.json);
//  - checkNode536 / mapNodeActionsHU / range propagation helpers;
//  - the independent Python reference (tools/standalone-spec-0370m65.py; skipped without python3);
//  - a REAL flop-rooted MCCFR run with the 5.35 Linux mwcli (EIGHTMAX_M64_MWCLI, pinned; skipped when absent).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), cp = require('node:child_process'), crypto = require('node:crypto');

const ROOT = path.resolve(__dirname, '..');
const T5 = require('../src/solver-translate-535.js');
const T6 = require('../src/solver-translate-536.js');
const HR = require('../src/hand-replay.js');
const RH = require('../src/recorded-hand.js');
const REC = require('../tools/record-hands-0370m64.cjs');

const SCEN = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/m64/translate/scenarios.json'), 'utf8')).scenarios;
const DCFR = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/m65/dcfr-tree/reference.json'), 'utf8'));
const FOLDED = path.join(ROOT, 'tests/fixtures/m65/folded-layer.jsonl');
const EXAMPLES = ['first-integration-bb-vs-co-open-2.0.jsonl', 'first-integration-bb-vs-co-open-2.5.jsonl', 'sample-8max-25bb-independent-mixed-seed21-50.jsonl']
  .map((f) => path.join(ROOT, 'examples/solver-analysis/hands', f));
const PY_TOOL = path.join(ROOT, 'tools/standalone-spec-0370m65.py');
const STREETS = ['preflop', 'flop', 'turn', 'river'];
const near = (a, b, t) => Math.abs(a - b) <= (t === undefined ? 1e-9 : t);
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');

let CACHE = null;
function scenarios() {
  if (!CACHE) CACHE = SCEN.map((s) => { const rec = REC.runScenario(Object.assign({ label: s.name }, s.script)).record; return { s, rec, dps: HR.decisionPoints(rec).filter((d) => d.ok) }; });
  return CACHE;
}
const scen = (name) => scenarios().find((x) => x.s.name === name);
const dpOf = (name, k) => { const d = HR.decisionPoint(scen(name).rec, k); assert.equal(d.ok, true, name + ' ' + k); return d; };
const foldedRecord = () => JSON.parse(fs.readFileSync(FOLDED, 'utf8').trim());
const SHORT_ANTE = path.join(ROOT, 'tests/fixtures/m65/short-ante.jsonl');
const shortAnteRecord = () => JSON.parse(fs.readFileSync(SHORT_ANTE, 'utf8').trim());
const uniform = (dp, root) => Object.fromEntries(T6.rootOf(dp, root).live.map((x) => [x.seat, { weights: new Array(1326).fill(1), source: { kind: 'uniform' } }]));
const tr = (dp, root, extra) => T6.translate536(dp, Object.assign({ rootStreet: root, ranges: uniform(dp, root) }, extra || {}));

// ------------------------------------------------------------------------------------------------ module
test('M6.5 T: exports are frozen; constants; card and combo ids', () => {
  assert.ok(Object.isFrozen(T6) && Object.isFrozen(T6.ROUTES) && Object.isFrozen(T6.CODES) && Object.isFrozen(T6.HU_DEFAULT_SIZES));
  assert.deepEqual(T6.ROUTES, ['preflop-mccfr', 'mw-mccfr-postflop', 'hu-dcfr']);
  assert.equal(T6.MAX_POSTFLOP_SEATS, 6); assert.equal(T6.HERO_FLOOR, 1e-3); assert.equal(T6.DCFR_TOL, 1e-3);
  for (const c of ['missing-ranges', 'invalid-ranges', 'unsupported-players', 'unsupported-street-root', 'engine-feature-missing', 'invalid-route']) assert.ok(T6.CODES[c], c);
  for (const c of Object.keys(T5.CODES)) assert.ok(T6.CODES[c], 'keeps the 535 code ' + c);
  assert.equal(T6.comboId(0, 1), 0); assert.equal(T6.comboId(50, 51), 1325); assert.equal(T6.cardIndex('As'), T5.cardIndex('As'));
  // never throws
  for (const bad of [null, undefined, 1, {}, { ok: false }]) { const r = T6.translate536(bad, {}); assert.equal(r.ok, false); assert.ok(r.code); }
  assert.equal(T6.translate536(dpOf('first-in-CO', 8), null).ok, false);
});

// ------------------------------------------------------------------------------------------------ preflop route
test('M6.5 T: preflop-mccfr is byte-identical to translate535 on every preflop decision of the scenarios and example hands', () => {
  let n = 0;
  const dps = scenarios().flatMap((x) => x.dps).concat(EXAMPLES.flatMap((f) => RH.parseJsonl(fs.readFileSync(f, 'utf8')).records.flatMap((r) => HR.decisionPoints(r).filter((d) => d.ok))));
  for (const dp of dps) {
    if (dp.street !== 'preflop') continue;
    for (const opts of [{}, { rootStreet: 'preflop' }, { rootStreet: 'auto' }]) {
      const a = T5.translate(dp, {}), b = T6.translate536(dp, opts);
      assert.equal(b.ok, a.ok, dp.recordKey + ' ' + dp.actionIndex);
      if (!a.ok) { assert.equal(b.code, a.code); continue; }
      assert.equal(b.route, 'preflop-mccfr'); assert.equal(b.rootStreet, 'preflop');
      assert.equal(b.specCanonical, a.specCanonical); assert.equal(JSON.stringify(b.spec), JSON.stringify(a.spec));
      assert.deepEqual(b.node, a.node);
      n++;
    }
  }
  // translation options (seed, rng, abstraction, action streams, batch deals, payoff, noLimp, menus) over EVERY preflop decision: the same
  // options give the same bytes (and the same refusals) through translate536
  const OPTS = [{ seed: 7, rng: 3 }, { abstraction: 'exact' }, { abstraction: 'detailed', actionStreams: 'deal', batchDeals: 4 }, { payoff: 'icm' }, { noLimp: false },
    { menus: { preflop: { opens: [2, 2.5], threeBets: [3] } } }];
  let m = 0, refusedBoth = 0;
  for (const dp of dps) {
    if (dp.street !== 'preflop') continue;
    for (const o of OPTS) {
      const a = T5.translate(dp, o), b = T6.translate536(dp, Object.assign({ rootStreet: 'preflop' }, o));
      assert.equal(b.ok, a.ok, dp.recordKey + ' ' + dp.actionIndex + ' ' + JSON.stringify(o));
      if (!a.ok) { assert.equal(b.code, a.code); assert.equal(b.reason, a.reason); refusedBoth++; continue; }
      assert.equal(b.specCanonical, a.specCanonical, JSON.stringify(o)); assert.equal(JSON.stringify(b.spec), JSON.stringify(a.spec)); assert.deepEqual(b.node, a.node);
      m++;
    }
  }
  assert.ok(n >= 400, 'preflop decisions compared: ' + n);
  if (process.env.M65_T_COUNTS) console.log("# option variants " + m + " refused-both " + refusedBoth + " base " + n);
  assert.ok(m >= 6 * 120, 'option variants compared: ' + m + ' (refused by both: ' + refusedBoth + ')');
});

// ------------------------------------------------------------------------------------------------ routing
test('M6.5 T: every postflop decision and root street routes by the live seats (2 hu-dcfr, 3..6 mw-mccfr-postflop, more refused)', () => {
  const count = {};
  for (const x of scenarios()) for (const dp of x.dps) {
    if (dp.street === 'preflop') continue;
    for (let r = 1; r <= STREETS.indexOf(dp.street); r++) {
      const root = STREETS[r], live = T6.rootOf(dp, root).live.length, t = tr(dp, root), key = root + ' ' + (t.ok ? t.route : t.code);
      count[key] = (count[key] || 0) + 1;
      if (live > 6) { assert.equal(t.ok, false); assert.equal(t.code, 'unsupported-players', x.s.name); continue; }
      assert.equal(t.ok, true, x.s.name + ' ' + dp.actionIndex + ' ' + root + ' ' + t.code + ' ' + t.reason);
      assert.equal(t.route, live === 2 ? 'hu-dcfr' : 'mw-mccfr-postflop'); assert.equal(t.rootStreet, root);
      assert.equal(T6.routeOf(dp, root).route, t.route);
      // the hero's own recorded action is a slot of the hero node
      if (dp.recordedAction) assert.ok(t.recordedAction && Number.isInteger(t.recordedAction.slot), x.s.name + ' ' + dp.actionIndex + ' recorded slot');
    }
    // auto = the decision street
    const a = T6.translate536(dp, { ranges: uniform(dp, dp.street) });
    if (a.ok) assert.equal(a.rootStreet, dp.street);
  }
  for (const k of ['flop mw-mccfr-postflop', 'turn mw-mccfr-postflop', 'river mw-mccfr-postflop', 'flop hu-dcfr', 'turn hu-dcfr', 'river hu-dcfr', 'flop unsupported-players']) assert.ok(count[k] > 0, k + ' occurs (' + JSON.stringify(count) + ')');
  assert.deepEqual(Object.keys(count).filter((k) => !/ (mw-mccfr-postflop|hu-dcfr|unsupported-players)$/.test(k)), [], 'no other outcome');
});

test('M6.5 T: refusals (missing / invalid ranges, root after the decision, invalid route, > 6 live seats, options)', () => {
  const dp = dpOf('first-in-CO', 8), R = T6.rootOf(dp, 'flop');
  const code = (o) => T6.translate536(dp, o).code;
  assert.equal(code({ rootStreet: 'flop' }), 'missing-ranges');
  const one = uniform(dp, 'flop'); delete one[R.live[0].seat];
  assert.equal(code({ rootStreet: 'flop', ranges: one }), 'missing-ranges');
  const bad = (w) => code({ rootStreet: 'flop', ranges: Object.assign(uniform(dp, 'flop'), { [R.live[1].seat]: { weights: w, source: { kind: 'user' } } }) });
  assert.equal(bad(new Array(10).fill(1)), 'invalid-ranges');
  assert.equal(bad(Object.assign(new Array(1326).fill(1), { 3: -1 })), 'invalid-ranges');
  assert.equal(bad({ 'x': 1 }), 'invalid-ranges');
  const board = dp.board.slice(0, 3).map(T6.cardIndex), onBoard = T6.comboId(Math.min(board[0], board[1]), Math.max(board[0], board[1]));
  assert.equal(bad({ [onBoard]: 1 }), 'invalid-ranges', 'a range whose only combo is on the board');
  assert.equal(code({ rootStreet: 'flop', ranges: Object.assign(uniform(dp, 'flop'), { [R.live[1].seat]: { weights: new Array(1326).fill(1), source: { kind: 'guess' } } }) }), 'invalid-ranges');
  assert.equal(code({ rootStreet: 'turn', ranges: uniform(dp, 'flop') }), 'unsupported-street-root', 'turn root for a flop decision');
  assert.equal(code({ rootStreet: 'showdown', ranges: uniform(dp, 'flop') }), 'invalid-options', 'not a street');
  assert.equal(code({ rootStreet: 'flop', ranges: uniform(dp, 'flop'), route: 'hu-dcfr' }), 'invalid-route', '3 live seats cannot take the HU route');
  for (const f of [0, -1, 2, NaN, 'x']) assert.equal(code({ rootStreet: 'flop', ranges: uniform(dp, 'flop'), heroFloor: f }), 'invalid-options', 'heroFloor ' + f);
  // more than six live seats
  const seven = dpOf('first-in-UTG+1', 8);
  assert.equal(T6.rootOf(seven, 'flop').live.length, 7);
  const r7 = T6.translate536(seven, { rootStreet: 'flop', ranges: uniform(seven, 'flop') });
  assert.equal(r7.ok, false); assert.equal(r7.code, 'unsupported-players'); assert.match(r7.reason, /at most 6/);
  assert.equal(T6.routeOf(seven, 'flop').code, 'unsupported-players');
  // a preflop decision has no postflop root
  assert.equal(T6.translate536(dpOf('first-in-CO', 4), { rootStreet: 'flop', ranges: {} }).code, 'unsupported-street-root');
});

// ------------------------------------------------------------------------------------------------ multiway postflop root
function chipsBefore(dp, root) {   // independent: antes + blinds + every recorded wager before the root street (dp.history[].added)
  const r = STREETS.indexOf(root);
  return dp.seats.reduce((a, s) => a + (s.ante || 0) + (s.blind || 0), 0) + dp.history.filter((h) => STREETS.indexOf(h.street) < r).reduce((a, h) => a + h.added, 0);
}
test('M6.5 T: multiway root conserves chips (pot0 = common + prior + folded = every chip in before the root) and keeps postflop order', () => {
  let n = 0;
  const recs = scenarios().map((x) => [x.s.name, x.rec, x.dps]).concat([['folded-layer', foldedRecord(), HR.decisionPoints(foldedRecord()).filter((d) => d.ok)]]);
  for (const [name, rec, dps] of recs) for (const dp of dps) {
    if (dp.street === 'preflop') continue;
    for (let r = 1; r <= STREETS.indexOf(dp.street); r++) {
      const root = STREETS[r], t = tr(dp, root); if (!t.ok || t.route !== 'mw-mccfr-postflop') continue;
      const bb = dp.format.bb, ru = t.spec.rules, sum = (a) => a.reduce((x, y) => x + y, 0);
      assert.equal(t.spec.rules.pre, false); assert.ok(near(ru.pot0, ru.common + sum(ru.prior) + sum(ru.folded)), name + ' pot0 rule');
      assert.ok(near(ru.pot0 * bb, chipsBefore(dp, root), 1e-6), name + ' ' + dp.actionIndex + ' ' + root + ': pot0 ' + ru.pot0 * bb + ' chips vs ' + chipsBefore(dp, root));
      // per live seat: prior + behind = start stack - ante
      t.liveSeats.forEach((ls, e) => { const s = dp.seats.find((x) => x.seat === ls.tableSeat) || dp.seats[ls.tableSeat];
        assert.ok(near((ru.prior[e] + ru.stacks[e]) * bb, s.startStack - (s.ante || 0), 1e-6), name + ' seat ' + ls.tableSeat + ' conservation'); });
      // postflop order: engine seat 0 is the first live seat left of the button
      const order = t.liveSeats.map((x) => x.tableSeat), nS = dp.seats.length, dist = (s) => (s - dp.button - 1 + nS) % nS;
      assert.deepEqual(order, order.slice().sort((a, b) => dist(a) - dist(b)), name + ' postflop order');
      assert.equal(t.liveSeats[t.expected.actor].tableSeat, dp.hero.seat, 'the hero acts at the node');
      // the board after the root is the node path's chance cards, the spec board is the root board
      assert.deepEqual(t.spec.board, dp.board.slice(0, ({ flop: 3, turn: 4, river: 5 })[root]).map(T6.cardIndex));
      for (const k of ['posted', 'ownAnte']) assert.ok(t.spec.rules[k].every((x) => x === 0), k); assert.ok(t.spec.anteOf.every((x) => x === 0)); n++;
    }
  }
  assert.ok(n >= 150, 'multiway roots checked: ' + n);
});

test('M6.5 T: side-pot layer and all-in seat: a folded 8 bb wager above the short all-in stays a rules.folded layer', () => {
  const rec = foldedRecord(), dp = HR.decisionPoint(rec, 9); assert.equal(dp.ok, true);
  const t = tr(dp, 'flop'); assert.equal(t.ok, true, t.reason); assert.equal(t.route, 'mw-mccfr-postflop');
  assert.deepEqual(t.spec.rules.folded, [8]); assert.deepEqual(t.spec.rules.prior, [3, 20, 20]); assert.deepEqual(t.spec.rules.stacks, [0, 30, 30]);
  assert.equal(t.spec.rules.common, 1.5); assert.equal(t.spec.rules.pot0, 52.5);
  assert.ok(t.model.assumptions.some((a) => /side-pot layers/.test(a)) && t.model.assumptions.some((a) => /merged into the common pot/.test(a)));
  // the all-in seat is engine seat 0 and never acts
  assert.equal(t.liveSeats[0].position, 'UTG'); assert.ok(t.steps.every((s) => s.engineSeat !== 0));
  // incomplete all-in scenario: a live seat with nothing behind
  const ia = tr(dpOf('incomplete-allin-bb', 9), 'flop'); assert.equal(ia.ok, true); assert.ok(ia.spec.rules.stacks.includes(0));
});

test('M6.5 T: weighted ranges: weights carried, zero weights dropped, board combos blocked, hero not removed from opponents, hero floor', () => {
  const dp = dpOf('first-in-CO', 8), R = T6.rootOf(dp, 'flop'), board = dp.board.slice(0, 3).map(T6.cardIndex);
  const hc = dp.hero.cards.map(T6.cardIndex), hero = T6.comboId(Math.min(...hc), Math.max(...hc));
  const w = new Array(1326).fill(0); for (let i = 0; i < 1326; i += 3) w[i] = (i % 7) + 0.5; w[hero] = 0.75;
  const ranges = Object.fromEntries(R.live.map((x) => [x.seat, { weights: w.slice(), source: { kind: 'user' } }]));
  const t = T6.translate536(dp, { rootStreet: 'flop', ranges }); assert.equal(t.ok, true, t.reason);
  for (let e = 0; e < t.spec.hands.length; e++) {
    const hs = t.spec.hands[e];
    assert.deepEqual(hs.map((h) => h[0]), hs.map((h) => h[0]).slice().sort((a, b) => a - b), 'sorted by comboId');
    for (const [id, a, b, wt] of hs) { assert.ok(!board.includes(a) && !board.includes(b), 'no board card'); assert.ok(wt > 0); assert.equal(wt, w[id]); assert.equal(T6.comboId(a, b), id); }
    let want = 0; for (let i = 0; i < 1326; i++) { if (!(w[i] > 0)) continue; const a = hs.find((x) => x[0] === i); if (!a) want += 0; else want++; }
    const blocked = (i) => { for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) if (T6.comboId(a, b) === i) return board.includes(a) || board.includes(b); return true; };
    let expect = 0; for (let i = 0; i < 1326; i++) if (w[i] > 0 && !blocked(i)) expect++;
    assert.equal(hs.length, expect, 'every weighted combo off the board, nothing else'); assert.equal(want, expect);
    assert.ok(hs.some((h) => h[0] === hero), 'the hero combo stays in every list (the engine deals conflict-free)');
  }
  // the hero's combo with weight 0 -> floored, labelled
  const w0 = w.slice(); w0[hero] = 0;
  const t0 = T6.translate536(dp, { rootStreet: 'flop', ranges: Object.fromEntries(R.live.map((x) => [x.seat, { weights: w0.slice(), source: { kind: 'user' } }])) });
  assert.equal(t0.ok, true); const hs = t0.spec.hands[t0.node.rangeSeat], it = hs[t0.heroRangeIndex];
  assert.equal(it[0], hero); const mean = hs.filter((h) => h[0] !== hero).reduce((a, h) => a + h[3], 0) / (hs.length - 1);
  assert.ok(near(it[3], T6.HERO_FLOOR * mean, 1e-12), 'floor = 1e-3 x mean weight');
  assert.ok(t0.model.assumptions.some((a) => /^hero-hand-weight-floored/.test(a)));
  const tf = T6.translate536(dp, { rootStreet: 'flop', heroFloor: 0.5, ranges: Object.fromEntries(R.live.map((x) => [x.seat, { weights: w0.slice(), source: { kind: 'user' } }])) });
  assert.ok(near(tf.spec.hands[tf.node.rangeSeat][tf.heroRangeIndex][3], 0.5 * mean, 1e-12));
  // sparse {comboId: w} form gives the same spec as the dense array
  const sparse = {}; w.forEach((x, i) => { if (x > 0) sparse[i] = x; });
  const ts = T6.translate536(dp, { rootStreet: 'flop', ranges: Object.fromEntries(R.live.map((x) => [x.seat, { weights: sparse, source: { kind: 'user' } }])) });
  assert.equal(ts.specCanonical, t.specCanonical);
  // uniform ranges are labelled
  assert.ok(tr(dp, 'flop').model.assumptions.some((a) => /assumption: uniform ranges/.test(a)));
});

test('M6.5 T: recorded sizes are added to the tree (multiway menus and heads-up bet lists) and every recorded step is a node action', () => {
  const mw = tr(dpOf('first-in-UTG', 18), 'turn'); assert.equal(mw.ok, true);
  assert.ok(mw.changes.some((c) => c.street === 'turn' && /add|replace/.test(c.change)), JSON.stringify(mw.changes));
  for (const st of mw.steps) assert.ok(Number.isInteger(st.slot));
  const hu = tr(dpOf('bvb-flop', 9), 'flop'); assert.equal(hu.ok, true); assert.equal(hu.route, 'hu-dcfr');
  const add = hu.changes.find((c) => c.which === 'bet' && c.street === 'flop'); assert.ok(add, JSON.stringify(hu.changes));
  assert.ok(hu.cfg.sizes.bet[0][0].split(',').includes(add.text), 'the recorded bet % is in the flop OOP bet list');
  // walk the emulated tree along the path: each recorded amount is the tree amount within DCFR_TOL
  for (const st of hu.steps) {
    const e = T6.huEmulate(hu.cfg, hu.node.path.slice(0, st.pathIndex)); assert.equal(e.ok, true); assert.equal(e.kind, 'player'); assert.equal(e.actor, st.side);
    assert.ok(near(e.actions[st.slot].amt, st.toBB, T6.DCFR_TOL), 'step ' + st.historyIndex + ': tree ' + e.actions[st.slot].amt + ' vs recorded ' + st.toBB);
  }
  const node = T6.huEmulate(hu.cfg, hu.node.path); assert.equal(node.kind, 'player'); assert.equal(node.actor, hu.expected.player);
  assert.ok(near(node.pot, hu.expected.pot, 1e-6));
  // a recorded raise that is a multiple of the bet faced
  assert.ok(hu.cfg.sizes.raise[0][1].split(',').some((x) => /x$/.test(x) && x !== '3x'), JSON.stringify(hu.cfg.sizes.raise));
  // river sizes on a river root; sizes before the root are not in the cfg
  const rv = tr(dpOf('river-bet', 13), 'river'); assert.equal(rv.ok, true); assert.ok(rv.changes.every((c) => c.street === 'river'));
});

test('M6.5 T: heads-up cfg: pot, effective stack, ranges [OOP, IP], defaults, stable bytes', () => {
  const dp = dpOf('bb-vs-co-2.5', 8), t = tr(dp, 'flop'); assert.equal(t.ok, true); const c = t.cfg;
  assert.equal(c.ranges.length, 2); assert.equal(c.ranges[0].length, 1326); assert.equal(c.forceAllin, 0); assert.equal(c.gpu, 0);
  assert.ok(near(c.pot * dp.format.bb, chipsBefore(dp, 'flop'), 1e-6), 'pot = every chip in before the flop');
  // effective stack = the smaller stack behind at the flop (start - ante - blind - preflop wagers), independent of the module
  const behind = t.liveSeats.map((x) => { const s = dp.seats.find((y) => y.seat === x.tableSeat);
    return s.startStack - (s.ante || 0) - (s.blind || 0) - dp.history.filter((h) => h.street === 'preflop' && h.seat === x.tableSeat).reduce((a, h) => a + h.added, 0); });
  assert.ok(near(c.stack, Math.min(...behind) / dp.format.bb, 1e-6), 'stack ' + c.stack + ' vs ' + Math.min(...behind) / dp.format.bb);
  assert.equal(t.effectiveStackBB, c.stack);
  assert.equal(t.liveSeats[0].side, 0); assert.equal(t.heroSide, t.liveSeats.findIndex((x) => x.tableSeat === dp.hero.seat));
  assert.equal(t.cfgCanonical, tr(dp, 'flop').cfgCanonical, 'deterministic');
  assert.equal(T6.canonicalJSON(JSON.parse(t.cfgCanonical)), t.cfgCanonical);
  const b = c.board;
  const list = T6.listOfCfg(c, 0); assert.ok(list.length > 0 && list.length <= 1176);
  // the hero's cards are the heroRangeIndex-th combo of its side's list
  const hc = dp.hero.cards.map(T6.cardIndex); assert.equal(T6.listOfCfg(c, t.heroSide)[t.heroRangeIndex], T6.comboId(Math.min(...hc), Math.max(...hc)));
  assert.ok(b.length === 3);
});

// ------------------------------------------------------------------------------------------------ DCFR tree model
test('M6.5 T: huEmulate reproduces node_info of the compiled solver.c on every fixture path (165 cfgs, evidence root)', () => {
  assert.equal(DCFR.format, 'eightmax-workbench-dcfr-tree-reference');
  const ev = T6.huEmulate(DCFR.evidence.cfg, []); assert.equal(ev.ok, true);
  assert.deepEqual(ev.actions.map((a) => a.kind), DCFR.evidence.root.map((a) => a[0]));
  ev.actions.forEach((a, i) => assert.ok(near(a.amt, DCFR.evidence.root[i][1], T6.DCFR_TOL)));
  let paths = 0, max = 0;
  for (const c of DCFR.cases) {
    c.paths.forEach((p, i) => {
      const r = c.ref[i], e = T6.huEmulate(c.cfg, p); paths++;
      assert.equal(e.ok, true, c.name + ' ' + JSON.stringify(p));
      assert.equal(e.kind, r[0], c.name + ' ' + JSON.stringify(p) + ' type'); assert.equal(e.street, r[1]);
      const d = (a, b, w) => { const x = Math.abs(a - b); if (x > max) max = x; assert.ok(x <= T6.DCFR_TOL, c.name + ' ' + JSON.stringify(p) + ' ' + w + ' ' + a + ' vs ' + b); };
      d(e.pot, r[2], 'pot'); d(e.c[0], r[3], 'c0'); d(e.c[1], r[4], 'c1');
      if (r[0] === 'player') { assert.equal(e.actor, r[5]); d(e.toCall, r[6], 'toCall'); assert.equal(e.actions.length, r[7].length, c.name + ' ' + JSON.stringify(p) + ' actions');
        e.actions.forEach((a, j) => { assert.equal(a.kind, r[7][j][0]); d(a.amt, r[7][j][1], 'amt' + j); }); }
    });
  }
  assert.ok(paths >= 5000, 'paths ' + paths); assert.ok(max <= 5e-4 + 1e-12, 'max diff ' + max);
});

test('M6.5 T: the translated cfgs are the fixture cfgs, and checkNode536 accepts every compiled hero node (and rejects tampering)', () => {
  let n = 0;
  for (const c of DCFR.cases) {
    const [name, k, root] = c.name.split(':'), dp = dpOf(name, Number(k)), t = tr(dp, root);
    assert.equal(t.ok, true); assert.equal(t.route, 'hu-dcfr');
    const strip = Object.assign({}, t.cfg); delete strip.ranges;
    assert.equal(T6.canonicalJSON(strip), T6.canonicalJSON(c.cfg), c.name + ': cfg unchanged since the fixture');
    if (!c.hero) continue;
    assert.deepEqual(t.node.path, c.hero.path, c.name);
    const chk = T6.checkNode536(t, c.hero.node, {}); assert.deepEqual(chk.problems, [], c.name); n++;
    // the engine's node in Workbench terms (huNodeValues, snapped to whole chips) is the decision point's pot / price / hero stack
    const bb = dp.format.bb, nv = T6.huNodeValues(t, c.hero.node, bb); assert.equal(nv.ok, true, c.name);
    assert.ok(Math.abs(nv.pot - dp.pot / bb) <= 1e-9, c.name + ' pot ' + nv.pot + ' vs ' + dp.pot / bb);
    assert.ok(Math.abs(nv.price - dp.currentBet / bb) <= 1e-9, c.name + ' price ' + nv.price + ' vs ' + dp.currentBet / bb);
    assert.ok(Math.abs(nv.heroStack - dp.hero.stack / bb) <= 1e-9, c.name + ' hero stack ' + nv.heroStack + ' vs ' + dp.hero.stack / bb);
    const map = T6.mapNodeActionsHU(dp, t, c.hero.node);
    assert.equal(map.actions.length, c.hero.node.actions.length);
    if (n <= 40) {
      const bad = (f) => { const o = JSON.parse(JSON.stringify(c.hero.node)); f(o); return T6.checkNode536(t, o, {}).problems.map((p) => p.code); };
      assert.ok(bad((o) => { o.pot += 0.01; }).includes('node-pot'));
      assert.ok(bad((o) => { o.player = 1 - o.player; }).includes('node-actor'));
      assert.ok(bad((o) => { o.actions[o.actions.length - 1].amt += 0.5; }).includes('node-actions'));
      assert.ok(bad((o) => { o.board = o.board.slice().reverse(); }).includes('node-board') || c.hero.node.board.length < 2);
      assert.ok(bad((o) => { o.c = [o.c[0] + 1, o.c[1]]; }).includes('node-committed'));
      assert.ok(bad((o) => { o.stack = [o.stack[0], o.stack[1] - 0.01]; }).includes('node-behind'));
      assert.ok(bad((o) => { delete o.stack; }).includes('node-behind'));
      // the hero item: a range index that is another combo of the hero's list
      const nq = t.ranges[t.heroSide].count, other = Object.assign({}, t, { heroRangeIndex: (t.heroRangeIndex + 1) % nq });
      if (nq > 1) assert.ok(T6.checkNode536(other, c.hero.node, {}).problems.map((p) => p.code).includes('hero-cards'), c.name);
      // a 1-chip error of the engine pot / remaining stack reaches the decision-point values (no longer copied from the decision point)
      const o1 = JSON.parse(JSON.stringify(c.hero.node)); o1.pot += 1 / bb; o1.stack = o1.stack.map((v) => v - 1 / bb);
      const nv1 = T6.huNodeValues(t, o1, bb); assert.ok(Math.abs(nv1.pot - dp.pot / bb) > 0.5 / bb && Math.abs(nv1.heroStack - dp.hero.stack / bb) > 0.5 / bb, c.name);
    }
  }
  assert.ok(n >= 150, 'hero nodes ' + n);
});

test('M6.5 T: mapNodeActionsHU maps the DCFR all-in to the Workbench action and lists sizes not in the tree', () => {
  const c = DCFR.cases.find((x) => x.name === 'bvb-flop:9:flop' && x.hero) || DCFR.cases.find((x) => x.hero && x.name.startsWith('bvb-flop'));
  const [name, k, root] = c.name.split(':'), dp = dpOf(name, Number(k)), t = tr(dp, root);
  const m = T6.mapNodeActionsHU(dp, t, c.hero.node); assert.equal(m.ok, true, JSON.stringify(m.problems));
  const ids = m.actions.map((a) => a.id); assert.equal(new Set(ids).size, ids.length);
  for (const a of m.actions) assert.equal(a.legal, true, a.id);
  if (dp.legal.canRaise) assert.ok(ids.includes('all-in') || m.actions.some((a) => a.note && /all-in/.test(a.note)));
  assert.ok(m.notInTree.some((x) => x.id === 'raise-other-sizes') || dp.legal.allInOnly);
  assert.equal(T6.mapNodeActionsHU(dp, t, {}).ok, false);
});

test('M6.5 T: range propagation helpers (nextStreetWeights, chanceWeights)', () => {
  const dp = dpOf('bb-vs-co-2.5', 8), t = tr(dp, 'flop'), side = t.expected.player, list = T6.listOfCfg(t.cfg, side), nA = 3, nq = list.length;
  const strat = new Array(nA * nq).fill(0); for (let h = 0; h < nq; h++) { strat[h] = 0.25; strat[nq + h] = 0.75; }
  const node = { player: side, actions: [{}, {}, {}], strategy: strat };
  const w = t.cfg.ranges[side].slice();
  const r = T6.nextStreetWeights(w, node, 1, side, t); assert.equal(r.ok, true);
  for (const i of list) assert.ok(near(r.weights[i], w[i] * 0.75, 1e-12));
  for (let i = 0; i < 1326; i++) if (!list.includes(i)) assert.equal(r.weights[i], w[i]);
  assert.equal(T6.nextStreetWeights(w, node, 1, 1 - side, t).ok, false, 'wrong actor');
  assert.equal(T6.nextStreetWeights(w, node, 7, side, t).ok, false, 'slot out of range');
  assert.equal(T6.nextStreetWeights(w, Object.assign({}, node, { strategy: strat.slice(1) }), 1, side, t).ok, false, 'shape');
  assert.equal(T6.nextStreetWeights(w.slice(1), node, 1, side, t).ok, false);
  const cw = T6.chanceWeights(new Array(1326).fill(1), [0]);
  assert.equal(cw.filter((x) => x === 0).length, 51); assert.equal(cw[T6.comboId(0, 1)], 0); assert.equal(cw[T6.comboId(1, 2)], 1);
});

test('M6.5 T: huChanceIso replicates the solver.c suit isomorphism of the first chance node (PERM order, symOK, canonical card)', () => {
  // PERM order of solver.c: a,b,c,d loops over distinct suits; index 0 = identity, 5 = c d h s -> c s h d
  assert.equal(T6.SUIT_PERMS.length, 24); assert.deepEqual(T6.SUIT_PERMS[0], [0, 1, 2, 3]); assert.deepEqual(T6.SUIT_PERMS[5], [0, 3, 2, 1]); assert.deepEqual(T6.SUIT_PERMS[23], [3, 2, 1, 0]);
  const c = T6.cardIndex, board = ['8c', 'Jc', '4h'].map(c), uni = () => { const w = new Array(1326).fill(1); for (let i = 0; i < 1326; i++) { const [a, b] = T6.comboCards(i); if (board.includes(a) || board.includes(b)) w[i] = 0; } return w; };
  const cfg = (r0, r1, extra) => Object.assign({ board, pot: 10, stack: 20, ranges: [r0, r1] }, extra || {});
  // 8c Jc 4h with ranges symmetric in d <-> s: the group is {cshd}; As (51) is the twin of Ad (49); the iso key defaults to 1 (cfg.c)
  const g = T6.huChanceIso(cfg(uni(), uni()), c('As'));
  assert.deepEqual(g, { iso: true, canonical: c('Ad'), pid: 5, stored: [0, 3, 2, 1], group: [5] });
  assert.equal(T6.huChanceIso(cfg(uni(), uni()), c('Ad')).stored, null, 'a canonical card has no twin map');
  assert.equal(T6.huChanceIso(cfg(uni(), uni()), c('Ah')).canonical, c('Ah'), 'hearts are fixed by the board');
  assert.deepEqual(T6.huChanceIso(cfg(uni(), uni(), { iso: 0 }), c('As')), { iso: false, canonical: c('As'), pid: 0, stored: null, group: [] }, 'iso off');
  // a range that breaks the symmetry by more than 1e-6 (float32) removes the permutation; 5e-7 keeps it
  const a1 = uni(); a1[T6.comboId(c('3s'), c('Ks'))] = 1 - 1e-5;
  assert.deepEqual(T6.huChanceIso(cfg(uni(), a1), c('As')).group, []);
  const a2 = uni(); a2[T6.comboId(c('3s'), c('Ks'))] = 1 - 5e-7;
  assert.deepEqual(T6.huChanceIso(cfg(uni(), a2), c('As')).group, [5]);
  // permCombo maps both cards; a monotone board (all clubs) with uniform ranges: the group is every permutation fixing clubs (6 incl. identity)
  assert.equal(T6.permCombo([0, 3, 2, 1], T6.comboId(c('3d'), c('Ks'))), T6.comboId(c('3s'), c('Kd')));
  const mono = ['2c', '7c', 'Tc'].map(c), um = new Array(1326).fill(1).map((x, i) => (T6.comboCards(i).some((k) => mono.includes(k)) ? 0 : 1));
  const gm = T6.huChanceIso({ board: mono, ranges: [um, um] }, c('Qs'));
  // Qs (twin of Qd), worked by hand: group = PERM indices 1..5 (all fix clubs); those mapping Qd (suit 1) to Qs (suit 3): PERM[4] = [0,3,1,2] and
  // PERM[5] = [0,3,2,1]; the first is 4, whose inverse [0,2,3,1] maps the user's Qs hand back to the stored Qd hand
  assert.deepEqual(gm.group, [1, 2, 3, 4, 5]); assert.equal(gm.canonical, c('Qd')); assert.equal(gm.pid, 4); assert.deepEqual(gm.stored, [0, 2, 3, 1]);
  assert.equal(T6.permCombo(gm.stored, T6.comboId(c('Qs'), c('3h'))), T6.comboId(c('Qd'), c('3s')));
});

test('M6.5 T: checkNode536 multiway: an answer built from the expected node passes; each tampered field fails', () => {
  const dp = dpOf('multiway-flop-raise', 10), t = tr(dp, 'flop'); assert.equal(t.ok, true); const x = t.expected;
  const hs = t.spec.hands[t.node.rangeSeat][t.heroRangeIndex];
  const good = () => ({ node: { kind: 'decision', actor: x.actor, street: x.street, pot: x.pot, price: x.price, behind: x.behind.slice(), committed: x.committed.slice(), prior: x.prior.slice(), board: x.board.slice(), visited: true },
    actions: x.actions.map((a, i) => ({ slot: i, to: a.to })), history: t.steps.map((s) => ({ seat: s.engineSeat, slot: s.slot, to: s.toBB })),
    hands: { seat: t.node.rangeSeat, items: [{ i: t.heroRangeIndex, cards: [hs[2], hs[1]], row: true }] } });
  assert.deepEqual(T6.checkNode536(t, good(), { requireRow: true }).problems, []);
  const codes = (f, o) => { const g = good(); f(g); return T6.checkNode536(t, g, o || {}).problems.map((p) => p.code); };
  assert.ok(codes((g) => { g.node.pot += 0.5; }).includes('node-pot'));
  assert.ok(codes((g) => { g.node.actor = (g.node.actor + 1) % 3; }).includes('node-actor'));
  assert.ok(codes((g) => { g.node.prior[0] += 1; }).includes('node-prior'));
  assert.ok(codes((g) => { g.actions.pop(); }).includes('node-actions'));
  assert.ok(codes((g) => { g.history.pop(); }).includes('history-length'));
  assert.ok(codes((g) => { g.history[0].slot += 1; }).includes('history-step'));
  assert.ok(codes((g) => { g.hands.items = []; }).includes('hero-item-missing'));
  assert.ok(codes((g) => { g.hands.items[0].row = false; }, { requireRow: true }).includes('hero-row-not-visited'));
  assert.equal(T6.checkNode536(null, good()).ok, false); assert.equal(T6.checkNode536(t, null).ok, false);
});

test('M6.5 T: individual antes: a live seat all-in for less than the ante is refused unsupported-ante-side-pot (every root, both routes)', () => {
  // tests/fixtures/m65/short-ante.jsonl: ante 20 chips, UTG starts with 10 chips (all-in on the ante, live); HJ opens 2.5 bb, BTN and BB call.
  // The ledger layers individual antes (UTG can win only 10 chips from each seat); a common pot of every ante would make UTG eligible for all.
  const rec = shortAnteRecord(), dps = HR.decisionPoints(rec).filter((d) => d.ok && d.street !== 'preflop');
  assert.ok(dps.length >= 6);
  const utg = rec.players.find((p) => p.position === 'UTG'); assert.equal(utg.startStack, 10); assert.equal(utg.antePaid, 10); assert.equal(rec.game.ante, 20); assert.equal(rec.game.anteType, 'individual');
  let n = 0;
  for (const dp of dps) for (let r = 1; r <= STREETS.indexOf(dp.street); r++) {
    const t = tr(dp, STREETS[r]); assert.equal(t.ok, false); assert.equal(t.code, 'unsupported-ante-side-pot', t.reason);
    assert.match(t.reason, /UTG paid an ante of 0\.1 bb, less than the 0\.2 bb/); assert.deepEqual(t.details.short.map((x) => x.position), ['UTG']); n++;
  }
  assert.ok(n >= 12);
  assert.ok(T6.CODES['unsupported-ante-side-pot']);
  // every seat paid the full ante: unchanged (common = every ante, exact)
  const full = dpOf('first-in-CO', 8), t = tr(full, 'flop'); assert.equal(t.ok, true);
  assert.ok(near(t.spec.rules.common * full.format.bb, full.seats.reduce((a, x) => a + x.ante, 0) + t.model.deadMoney.merged.reduce((a, m) => a + m.chips, 0), 1e-6));
});

// ------------------------------------------------------------------------------------------------ the Python reference
const PY = (() => { try { cp.execFileSync('python3', ['--version'], { stdio: 'ignore' }); return true; } catch (e) { return false; } })();
test('M6.5 T: the independent Python reference reconstructs the same postflop root on every cell', { skip: PY ? false : 'python3 is not installed' }, () => {
  const COV = require('../tools/solver-coverage-0370m64.cjs');
  const recs = scenarios().map((x) => x.rec).concat([foldedRecord(), shortAnteRecord()]), seen = new Set(recs.map((r) => RH.toLine(r)));
  for (const c of COV.buildMatrix().cells) { if (c.street === 'preflop') continue; const r = REC.runScenario(c.script).record, key = RH.toLine(r); if (!seen.has(key)) { seen.add(key); recs.push(r); } }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'm65-py-'));
  try {
    const inF = path.join(dir, 'recs.jsonl'), outF = path.join(dir, 'py.jsonl');
    fs.writeFileSync(inF, recs.map((r) => RH.toLine(r)).join('\n') + '\n');
    cp.execFileSync('python3', [PY_TOOL, inF, '--batch', outF], { timeout: 300000 });
    const rows = fs.readFileSync(outF, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    let both = 0, refusedAlike = 0;
    for (const row of rows) {
      const dp = HR.decisionPoint(recs[row.record], row.action); if (!dp.ok) continue;
      const t = T6.translate536(dp, { rootStreet: row.root, ranges: row.ok ? uniform(dp, row.root) : {} }), where = row.record + ':' + row.action + ':' + row.root;
      if (!row.ok) { assert.equal(t.ok, false, where + ' python refused ' + row.code); assert.equal(t.code, row.code, where); refusedAlike++; continue; }
      assert.equal(t.ok, true, where + ' ' + t.reason); const v = row.value; both++;
      assert.equal(t.route, v.route, where);
      assert.deepEqual(t.liveSeats.map((x) => x.tableSeat), v.live.map((x) => x.seat), where + ' live seats / postflop order');
      if (t.route === 'mw-mccfr-postflop') {
        const r = t.spec.rules; assert.deepEqual(t.spec.board, v.board, where);
        r.prior.forEach((x, i) => assert.ok(near(x, v.priorBB[i]), where + ' prior')); r.stacks.forEach((x, i) => assert.ok(near(x, v.behindBB[i]), where + ' stacks'));
        assert.deepEqual(r.folded.slice().sort((a, b) => a - b), v.foldedBB.slice().sort((a, b) => a - b), where + ' folded');
        assert.ok(near(r.common, v.commonBB), where + ' common'); assert.ok(near(r.pot0, v.potBB), where + ' pot0');
      } else {
        assert.deepEqual(t.cfg.board, v.board, where); assert.ok(near(t.cfg.pot, v.potBB), where + ' pot'); assert.ok(near(t.cfg.stack, v.effectiveStackBB), where + ' stack');
      }
    }
    assert.ok(both >= 3000, 'compared ' + both); assert.ok(refusedAlike >= 1);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

// ------------------------------------------------------------------------------------------------ the REAL 5.35 solver
const SI = require('../analysis/solver-identity.cjs');
const MW = process.env.EIGHTMAX_M64_MWCLI ? path.resolve(process.env.EIGHTMAX_M64_MWCLI) : null;
const REAL = !!(MW && fs.existsSync(MW) && process.platform === 'linux' && sha(fs.readFileSync(MW)) === SI.PINNED.linuxMwcli.sha256);
const NO_REAL = REAL ? false : 'EIGHTMAX_M64_MWCLI is not set to the pinned Linux mwcli build of EightMax 5.35';
test('M6.5 T: REAL 5.35 flop-rooted MCCFR runs: the hero node is the recorded decision and the hero row is found', { skip: NO_REAL, timeout: 600000 }, async () => {
  const MB = require('../analysis/mwcli-bridge.cjs'), work = fs.mkdtempSync(path.join(os.tmpdir(), 'm65-t-real-'));
  const bridge = MB.create({ program: MW, workBase: work });
  try {
    const cases = [['first-in-CO', dpOf('first-in-CO', 8), 'flop'], ['multiway-flop-raise', dpOf('multiway-flop-raise', 10), 'flop'], ['folded-layer', HR.decisionPoint(foldedRecord(), 11), 'flop'],
      ['incomplete-allin-bb', dpOf('incomplete-allin-bb', 12), 'turn']];
    for (const [name, dp, root] of cases) {
      const t = tr(dp, root); assert.equal(t.ok, true, name + ' ' + t.reason); assert.equal(t.route, 'mw-mccfr-postflop');
      const tn = await bridge.train(t.spec, { deals: 20000, threads: 2, memMiB: 1024, keep: true, timeoutMs: 300000 });
      assert.equal(tn.ok, true, name + ' train ' + tn.message);
      try {
        const nd = await bridge.node(t.spec, tn.statePath, t.node, { memMiB: 1024, timeoutMs: 120000 });
        assert.equal(nd.ok, true, name + ' node ' + nd.message);
        const chk = T6.checkNode536(t, nd.output, { requireRow: true }); assert.deepEqual(chk.problems, [], name);
        const it = nd.output.hands.items.find((h) => h.i === t.heroRangeIndex); assert.ok(Array.isArray(it.average) && it.average.length === nd.output.actions.length, name + ' hero row');
        const map = T5.mapNodeActions(dp, nd.output); assert.ok(map.actions.length >= 2, name);
      } finally { bridge.cleanup(tn.jobDir); }
    }
  } finally { fs.rmSync(work, { recursive: true, force: true }); }
});
