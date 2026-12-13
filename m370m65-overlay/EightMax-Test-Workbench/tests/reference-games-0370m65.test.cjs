'use strict';
// EightMax Test Workbench 0.37.0 Milestone 6.5 (package Q, design 4): reference games. Every known answer is derived IN THIS TEST,
// independently of the engine code: closed forms written out here, an independent brute-force hand ranker, exhaustive board enumeration,
// and best responses written here. The tool's LP (tools/reference-games-0370m65.cjs) is checked against them. No engine is started.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const RG = require('../tools/reference-games-0370m65.cjs');
const close = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, (msg || '') + ': ' + a + ' vs ' + b + ' (tol ' + tol + ')');

// --- an independent 5-card ranker (sort + group counting), and best-of-21 for 7 cards
function rank5(cs) {
  const r = cs.map((c) => c >> 2).sort((a, b) => b - a), flush = cs.every((c) => (c & 3) === (cs[0] & 3));
  const uniq = [...new Set(r)];
  let straight = -1;
  if (uniq.length === 5 && r[0] - r[4] === 4) straight = r[0];
  if (uniq.length === 5 && r[0] === 12 && r[1] === 3 && r[4] === 0) straight = 3;   // A-2-3-4-5
  const groups = uniq.map((x) => [r.filter((y) => y === x).length, x]).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  const shape = groups.map((g) => g[0]).join(''), ks = groups.map((g) => g[1]);
  let cat;
  if (straight >= 0 && flush) cat = 8; else if (shape === '41') cat = 7; else if (shape === '32') cat = 6; else if (flush) cat = 5; else if (straight >= 0) cat = 4;
  else if (shape === '311') cat = 3; else if (shape === '221') cat = 2; else if (shape === '2111') cat = 1; else cat = 0;
  return [cat].concat(cat === 8 || cat === 4 ? [straight] : ks);
}
const cmpT = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i++) { const d = (a[i] || 0) - (b[i] || 0); if (d) return d; } return 0; };
function best7(cs) { let best = null; for (let i = 0; i < 7; i++) for (let j = i + 1; j < 7; j++) { const t = rank5(cs.filter((x, k) => k !== i && k !== j)); if (!best || cmpT(t, best) > 0) best = t; } return best; }
let seed = 12345; const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return seed / 4294967296; };
const deal = (n, excl) => { const out = [], used = new Set(excl || []); while (out.length < n) { const c = Math.floor(rnd() * 52); if (!used.has(c)) { used.add(c); out.push(c); } } return out; };

test('M6.5 Q reference: the 7-card evaluator gives the known 5-card category counts and agrees with an independent best-of-21 ranker', () => {
  const counts = new Array(9).fill(0);
  for (let a = 0; a < 48; a++) for (let b = a + 1; b < 49; b++) for (let c = b + 1; c < 50; c++) for (let d = c + 1; d < 51; d++) for (let e = d + 1; e < 52; e++) counts[RG.CATEGORY(RG.eval7([a, b, c, d, e]))]++;
  // the standard table of the 2,598,960 five-card hands: high card .. straight flush
  assert.deepEqual(counts, [1302540, 1098240, 123552, 54912, 10200, 5108, 3744, 624, 40]);
  for (let k = 0; k < 4000; k++) {
    const board = deal(5), h1 = deal(2, board), h2 = deal(2, board.concat(h1));
    const e = Math.sign(RG.eval7(board.concat(h1)) - RG.eval7(board.concat(h2))), b = Math.sign(cmpT(best7(board.concat(h1)), best7(board.concat(h2))));
    assert.equal(e, b, 'board ' + board.map(RG.cardStr) + ' ' + h1.map(RG.cardStr) + ' vs ' + h2.map(RG.cardStr));
  }
});

test('M6.5 Q reference: card and combo numbering is the engine convention (design 0.5)', () => {
  assert.equal(RG.card('2c'), 0); assert.equal(RG.card('As'), 51);
  assert.equal(RG.comboId(RG.card('Tc'), RG.card('Ad')), 1152);   // AdTc = cards (32, 49) -> 1152 (A-solver-native.md, verified by --node)
  assert.equal(RG.comboId(RG.card('7d'), RG.card('7s')), 862);
  for (let id = 0; id < 1326; id++) { const [a, b] = RG.comboCards(id); let s = 0; for (let i = 0; i < a; i++) s += 51 - i; assert.equal(s + (b - a - 1), id); assert.ok(a < b); }
});

test('M6.5 Q reference: the simplex LP solves textbook problems and detects infeasibility', () => {
  const r = RG.solveLP([3, 5], [{ a: [1, 0], op: '<=', b: 4 }, { a: [0, 2], op: '<=', b: 12 }, { a: [3, 2], op: '<=', b: 18 }]);
  assert.equal(r.status, 'optimal'); close(r.value, 36, 1e-9); close(r.x[0], 2, 1e-9); close(r.x[1], 6, 1e-9);
  const r2 = RG.solveLP([-1, -1], [{ a: [1, 1], op: '>=', b: 2 }, { a: [1, -1], op: '=', b: 0 }]);   // min x+y s.t. x+y>=2, x=y
  close(r2.value, -2, 1e-9); close(r2.x[0], 1, 1e-9);
  assert.equal(RG.solveLP([1], [{ a: [1], op: '>=', b: 2 }, { a: [1], op: '<=', b: 1 }]).status, 'infeasible');
});

// --- closed forms derived here (indifference conditions written out)
function clairvoyanceHere(P, B, nuts, air) {
  // caller indifferent: P(air | bet) (P + B) = P(nuts | bet) B  ->  air bet frequency x = nuts B / (air (P + B))
  const x = (nuts * B) / (air * (P + B));
  // bettor's air indifferent between bluffing (fold: +P, call: -B) and checking (0):  (1 - c) P - c B = 0  ->  c = P / (P + B)
  const c = P / (P + B);
  // seat values: nuts bet and win P (fold) or P + B (call); air EV 0 (indifferent with checking, which loses)
  const bettor = (nuts / (nuts + air)) * ((1 - c) * P + c * (P + B));
  return { airBet: x, call: c, bluffShare: (air * x) / (air * x + nuts), seat0: bettor, seat1: P - bettor };
}
const target = (ans, id) => { const t = ans.targets.find((x) => x.id === id); assert.ok(t, 'target ' + id); return t.interval; };
const inside = (iv, v, tol, msg) => assert.ok(v >= iv[0] - tol && v <= iv[1] + tol, msg + ': ' + v + ' not in [' + iv + ']');
const narrow = (iv, v, tol, msg) => { inside(iv, v, tol, msg); assert.ok(iv[1] - iv[0] <= 2e-6, msg + ' is unique (interval width ' + (iv[1] - iv[0]) + ')'); };

test('M6.5 Q reference: AKQ river (the 5.35 fixture) - closed form vs the exact LP (value, frequencies, the equilibrium set)', () => {
  const def = RG.gameOf('akq-river'), cf = clairvoyanceHere(10, 10, 1, 1), ans = RG.answersOf(def);
  assert.equal(cf.airBet, 0.5); assert.equal(cf.call, 0.5); close(cf.bluffShare, 1 / 3, 1e-15); close(cf.seat0, 7.5, 1e-12);
  close(ans.seatValues[0], cf.seat0, 1e-9, 'seat 0 value'); close(ans.seatValues[1], cf.seat1, 1e-9, 'seat 1 value');
  narrow(target(ans, 'node[] seat 0 QdQh bet'), cf.airBet, 1e-8, 'QQ bluff');
  narrow(target(ans, 'node[] seat 0 AdAh bet'), 1, 1e-8, 'AA bet');
  narrow(target(ans, 'node[1] seat 1 KdKh call'), cf.call, 1e-8, 'KK call');
  // KK's bet after a check is weakly dominated: any frequency in [0, 1/2] keeps AA betting (AA checks only if KK bets more than it calls)
  const kb = target(ans, 'node[0] seat 1 KdKh bet'); close(kb[0], 0, 1e-8); close(kb[1], 0.5, 1e-8);
  // the tool's closed form says the same
  const t = RG.closedForm.akq(10); assert.equal(t.airBet, cf.airBet); assert.equal(t.call, cf.call); close(t.seatValues[0], cf.seat0, 1e-12);
  // the model is the 5.35 fixture spec: board, pot (common), stacks, bet 1 pot, hands
  const fx = JSON.parse(fs.readFileSync(path.join(__dirname, '..', def.fixtureSpec), 'utf8'));
  assert.deepEqual(fx.board, def.board.map(RG.card)); assert.equal(fx.rules.common, def.pot); assert.deepEqual(fx.rules.stacks, [def.stack, def.stack]);
  assert.deepEqual(fx.rules.sizes['5'].bets, [[2, def.betFrac]]); assert.deepEqual(fx.rules.open, [true, true]);
  assert.deepEqual(fx.hands.map((l) => l.map((h) => h[0])), def.hands.map((l) => l.map((x) => RG.combo(x[0]).id).sort((a, b) => a - b)));
});

test('M6.5 Q reference: clairvoyance river (bet 0.5 and 2 pots) - bluff share s/(1+2s), call 1/(1+s), values, vs the exact LP', () => {
  for (const [id, s] of [['clairvoyance-s050', 0.5], ['clairvoyance-s200', 2]]) {
    const def = RG.gameOf(id), P = def.pot, B = s * P, cf = clairvoyanceHere(P, B, 2, 3), ans = RG.answersOf(def);
    close(cf.bluffShare, s / (1 + 2 * s), 1e-12, id + ' bluff share'); close(cf.call, 1 / (1 + s), 1e-12, id + ' call');
    close(ans.seatValues[0], cf.seat0, 1e-9, id + ' value');
    narrow(target(ans, 'node[] seat 0 bet (aggregate)'), (2 + 3 * cf.airBet) / 5, 1e-8, id + ' bet share of the range');
    narrow(target(ans, 'node[1] seat 1 call (aggregate)'), cf.call, 1e-8, id + ' call share');
    for (const n of ['AdAh', 'AcAs']) narrow(target(ans, 'node[] seat 0 ' + n + ' bet'), 1, 1e-8, id + ' nuts ' + n);
    // the split of the bluffs over the three air combos (and of the calls over the two catchers) is not unique: the LP says so
    for (const n of ['QcQd', 'QhQs', 'QdQh']) { const iv = target(ans, 'node[] seat 0 ' + n + ' bet'); inside(iv, cf.airBet, 1e-8, id + ' ' + n); assert.ok(iv[1] - iv[0] > 0.1); }
    const tc = RG.closedForm.clairvoyance(s, 2, 3, P); close(tc.airBet, cf.airBet, 1e-12); close(tc.call, cf.call, 1e-12); close(tc.seatValues[0], cf.seat0, 1e-9);
  }
});

// abstract half-street game with N bettor and N caller strengths interleaved (bettor 2k, caller 2k+1 of 2N ranks; higher wins)
function abstractHalfStreet(N, s, P) {
  const mk = (p) => Array.from({ length: N }, (x, k) => ({ id: p * 1000 + k, a: -1, b: -1, w: 1, name: 'h' + p + '-' + k, strength: 2 * k + p }));
  const hands = [mk(0), mk(1)], B = s * P, chance = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) chance.push({ i, j, p: 1 / (N * N) });
  const sd = (i, j, put) => (hands[0][i].strength > hands[1][j].strength ? P + put : -put);
  const T = (u0) => ({ kind: 'terminal', u0 });
  const root = { kind: 'decision', player: 0, key: '', actions: [{ label: 'check', to: 0 }, { label: 'bet', to: B }],
    children: [Object.assign(T((i, j) => sd(i, j, 0)), { key: '0' }), { kind: 'decision', player: 1, key: '1', actions: [{ label: 'fold', to: 0 }, { label: 'call', to: B }], children: [Object.assign(T(() => P), { key: '1.0' }), Object.assign(T((i, j) => sd(i, j, B)), { key: '1.1' })] }] };
  return { id: 'abstract-hs-' + N, type: 'river', hands, chance, root, dead: P, pot: P };
}
test('M6.5 Q reference: [0,1] half-street game - the closed form satisfies its indifferences, and discrete LP solutions approach it', () => {
  for (const s of [0.5, 1, 2]) {
    const cf = RG.closedForm.halfStreet(s), { x1, x0, y1 } = cf;
    // the three indifference conditions (pot 1, bet s, lower hand value = stronger):
    close((1 - x0) * (1 + s), s * x1, 1e-12, 's=' + s + ' caller at y1');                           // bluffs caught vs value bets
    close((1 - y1) - s * y1, 1 - x0, 1e-12, 's=' + s + ' bluffer at x0');                         // bluff vs check (showdown vs worse)
    close((1 - y1) + (y1 - x1) * (1 + s) - x1 * s, 1 - x1, 1e-12, 's=' + s + ' value bettor at x1');  // bet vs check
    assert.ok(x1 < y1 && y1 < x0 && x0 < 1);
    close(cf.bluffShareOfBets, s / (1 + 2 * s), 1e-12, 'the bluff share of the bets is s/(1+2s) here too');
  }
  // discrete version, N = 30 strengths each: the LP aggregates are within O(1/N) of the continuous solution (s = 0.5: bets 0.4, calls 0.6)
  const cf = RG.closedForm.halfStreet(0.5), g = abstractHalfStreet(30, 0.5, 10), sol = RG.solveGame(g);
  const bet = RG.frequencyIntervals(g, sol, '', 1).aggregate, call = RG.frequencyIntervals(g, sol, '1', 1).aggregate;
  inside(bet, cf.betShare, 0.05, 'bet share'); inside(call, cf.y1, 0.05, 'call share');
  // the strongest bettor hands bet, the weakest ones bluff, the middle checks (threshold structure)
  const beh = sol.strategy[0], f = (k) => beh['|' + k][1];
  assert.ok(f(29) > 0.99 && f(0) > 0.5 && f(15) < 0.01, 'value at the top, bluffs at the bottom, checks in the middle');
});

test('M6.5 Q reference: the 13-rank half-street game - the ladder is strictly ordered on the board, and the LP equilibrium is unexploitable (own best response)', () => {
  const def = RG.gameOf('halfstreet-s050-r13'), board = def.board.map(RG.card);
  const strength = RG.HS_LADDER.map((h) => best7(board.concat([RG.card(h.slice(0, 2)), RG.card(h.slice(2, 4))])));
  for (let i = 1; i < strength.length; i++) assert.ok(cmpT(strength[i], strength[i - 1]) > 0, RG.HS_LADDER[i] + ' beats ' + RG.HS_LADDER[i - 1]);
  const all = def.hands[0].concat(def.hands[1]).map((x) => x[0]);
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) assert.ok(!RG.conflict(RG.combo(all[i]), RG.combo(all[j])), 'no shared cards');
  const ans = RG.answersOf(def), sol = ans.equilibrium, P = def.pot, B = def.betFrac * P;
  // own best response on the half-street tree (bettor: check / bet; caller facing a bet: fold / call); strengths from the ladder
  const X = def.hands[0].map((x) => RG.HS_LADDER.indexOf(x[0])), Y = def.hands[1].map((x) => RG.HS_LADDER.indexOf(x[0]));
  const bet = X.map((x, i) => sol[0]['|' + i][1]), call = Y.map((y, j) => sol[1]['1|' + j][1]), pr = 1 / (X.length * Y.length);
  const u = (i, j, b, c) => (b ? (c ? (X[i] > Y[j] ? P + B : -B) : P) : X[i] > Y[j] ? P : 0);   // seat 0 net chips
  let v = 0; X.forEach((x, i) => Y.forEach((y, j) => { v += pr * ((1 - bet[i]) * u(i, j, 0, 0) + bet[i] * ((1 - call[j]) * u(i, j, 1, 0) + call[j] * u(i, j, 1, 1))); }));
  let br0 = 0; X.forEach((x, i) => { let ch = 0, bt = 0; Y.forEach((y, j) => { ch += pr * u(i, j, 0, 0); bt += pr * ((1 - call[j]) * u(i, j, 1, 0) + call[j] * u(i, j, 1, 1)); }); br0 += Math.max(ch, bt); });
  let br1 = 0; Y.forEach((y, j) => { let fo = 0, ca = 0; X.forEach((x, i) => { fo += pr * ((1 - bet[i]) * (P - u(i, j, 0, 0)) + bet[i] * (P - u(i, j, 1, 0))); ca += pr * ((1 - bet[i]) * (P - u(i, j, 0, 0)) + bet[i] * (P - u(i, j, 1, 1))); }); br1 += Math.max(fo, ca); });
  const expl = (br0 - v + br1 - (P - v)) / 2;
  assert.ok(expl <= 1e-9, 'exploitability of the LP equilibrium ' + expl + ' bb');
  close(v, ans.seatValues[0], 1e-9, 'value');
  close(RG.bestResponse(ans.game, sol).exploitabilityBb, expl, 1e-9, 'the tool best response agrees');
});

test('M6.5 Q reference: push/fold 5 bb - equities by exhaustive enumeration here, and the LP equilibrium checked with an own best response', () => {
  const def = RG.gameOf('pushfold-5bb'), hs = def.hands.map((l) => l.map((x) => RG.combo(x[0])));
  // own enumeration: every 5-card board from the 48 (or 49 with a shared card... the pair is then impossible) remaining cards
  const E = RG.equityTable(hs[0], hs[1], []);
  const own = hs[0].map(() => hs[1].map(() => null));
  hs[0].forEach((h, i) => hs[1].forEach((g, j) => {
    if (RG.conflict(h, g)) return;
    const dead = new Set([h.a, h.b, g.a, g.b]), deck = []; for (let c = 0; c < 52; c++) if (!dead.has(c)) deck.push(c);
    let w = 0, t = 0, n = 0;
    for (let a = 0; a < 44; a++) for (let b = a + 1; b < 45; b++) for (let c = b + 1; c < 46; c++) for (let d = c + 1; d < 47; d++) for (let e = d + 1; e < 48; e++) {
      const bd = [deck[a], deck[b], deck[c], deck[d], deck[e]], x = RG.eval7(bd.concat([h.a, h.b])), y = RG.eval7(bd.concat([g.a, g.b])); n++; if (x > y) w++; else if (x === y) t++;
    }
    own[i][j] = { w, t, n };
  }));
  hs[0].forEach((h, i) => hs[1].forEach((g, j) => {
    if (!own[i][j]) { assert.equal(E.boardsPerPair[i][j], null, 'conflicting pair'); return; }
    assert.equal(own[i][j].n, 1712304); assert.equal(E.boardsPerPair[i][j], 1712304); assert.equal(E.win[i][j], own[i][j].w, h.name + ' vs ' + g.name); assert.equal(E.tie[i][j], own[i][j].t);
  }));
  assert.ok(RG.conflict(hs[0][0], hs[1][1]), 'AsKs and KsQh share the Ks: the pair is never dealt');
  // own best response check of the LP equilibrium: joint weights with card removal, SB fold -0.5, shove-fold +1, called 2S eq - S
  const ans = RG.answersOf(def, { equity: E }), S = def.stack, sol = ans.equilibrium;
  const pairs = []; let z = 0; hs[0].forEach((h, i) => hs[1].forEach((g, j) => { if (own[i][j]) { pairs.push([i, j]); z++; } }));
  const eq = (i, j) => (own[i][j].w + own[i][j].t / 2) / own[i][j].n, sh = (i) => sol[0]['|' + i][1], ca = (j) => sol[1]['1|' + j][1];
  const u = (i, j, s, c) => (s ? (c ? 2 * S * eq(i, j) - S : 1) : -0.5);
  let v = 0; for (const [i, j] of pairs) v += ((1 - sh(i)) * u(i, j, 0, 0) + sh(i) * ((1 - ca(j)) * u(i, j, 1, 0) + ca(j) * u(i, j, 1, 1))) / z;
  let br0 = 0; hs[0].forEach((h, i) => { let f = 0, s = 0; for (const [a, j] of pairs) if (a === i) { f += u(i, j, 0, 0) / z; s += ((1 - ca(j)) * u(i, j, 1, 0) + ca(j) * u(i, j, 1, 1)) / z; } br0 += Math.max(f, s); });
  let br1 = 0; hs[1].forEach((g, j) => { let f = 0, c = 0; for (const [i, b] of pairs) if (b === j) { f += -((1 - sh(i)) * u(i, j, 0, 0) + sh(i) * u(i, j, 1, 0)) / z; c += -((1 - sh(i)) * u(i, j, 0, 0) + sh(i) * u(i, j, 1, 1)) / z; } br1 += Math.max(f, c); });
  const expl = (br0 - v + br1 + v) / 2;
  assert.ok(expl <= 1e-9, 'exploitability of the LP equilibrium ' + expl + ' bb');
  close(ans.seatValues[0], v, 1e-9, 'SB value');
  // here the equilibrium is pure and unique: every first-decision interval is a point at 0 or 1
  for (const t of ans.targets.filter((x) => x.kind === 'hand')) { const iv = t.interval; assert.ok(iv[1] - iv[0] <= 1e-6 && (iv[1] <= 1e-6 || iv[0] >= 1 - 1e-6), t.id + ' [' + iv + ']'); }
  close(RG.bestResponse(ans.game, sol).exploitabilityBb, expl, 1e-9, 'the tool best response agrees');
});

test('M6.5 Q reference: distances and exploitability - the equilibrium is at distance 0, uniform play is not; units are stated', () => {
  for (const def of RG.GAMES) {
    const ans = RG.answersOf(def), d = RG.distanceReport(ans, ans.equilibrium);
    assert.ok(d.maxDistance <= 1e-8, def.id + ' equilibrium distance ' + d.maxDistance);
    assert.ok(Math.abs(d.exploitability.exploitabilityBb) <= 1e-8, def.id + ' equilibrium exploitability ' + d.exploitability.exploitabilityBb);
    assert.equal(d.exploitability.unit, 'bb'); assert.match(d.exploitability.method, /^exact best response/);
    const u = RG.distanceReport(ans, [{}, {}]);
    assert.ok(u.exploitability.exploitabilityBb > 0.01 && u.maxDistance > 0.1, def.id + ' uniform strategies are exploitable and far from the answer');
    close(u.exploitability.exploitabilityPctPot, (100 * u.exploitability.exploitabilityBb) / ans.pot, 1e-12);
  }
});

test('M6.5 Q reference: engine outputs map onto the model only when the actions match', () => {
  const ans = RG.answersOf(RG.gameOf('akq-river')), n = RG.enginePaths(ans.game)[0];
  const good = { node: { actor: 0 }, actions: [{ slot: 0, name: 'Check', to: 0 }, { slot: 1, name: 'All-in', to: 10 }], hands: { items: [{ i: 0, cards: [41, 42], average: [0.4, 0.6] }, { i: 1, cards: [49, 50], average: [0, 1] }] } };
  const s = RG.strategyFromMccfr(ans.game, n, good); assert.deepEqual(s.problems, []); assert.deepEqual(s.entries['|0'], [0.4, 0.6]);
  const bad = JSON.parse(JSON.stringify(good)); bad.actions[1].to = 5;
  assert.ok(RG.strategyFromMccfr(ans.game, n, bad).problems.length > 0, 'a different bet amount is refused');
  const dc = { player: 0, actions: [{ kind: 1, amt: 0, label: 'Check' }, { kind: 5, amt: 10, label: 'All-in 10' }], strategy: [0.5, 0, 0.5, 1] };
  const sd = RG.strategyFromDcfr(ans.game, n, dc); assert.deepEqual(sd.problems, []); assert.deepEqual(sd.entries['|0'], [0.5, 0.5]); assert.deepEqual(sd.entries['|1'], [0, 1]);
  assert.ok(RG.strategyFromDcfr(ans.game, n, Object.assign({}, dc, { strategy: [1, 0] })).problems.length > 0);
});

test('M6.5 Q reference: the fixtures are exactly what the tool generates, and the specs keep the chips', () => {
  const files = RG.fixtureFiles();
  for (const [n, t] of Object.entries(files)) assert.equal(fs.readFileSync(path.join(RG.FIXTURE_DIR, n), 'utf8'), t, n + ' is up to date (node tools/reference-games-0370m65.cjs --write-fixtures)');
  for (const def of RG.GAMES.filter((d) => d.id !== 'akq-river')) {
    const sp = JSON.parse(files[def.id + '.spec.json']);
    assert.equal(sp.protocol, 4); assert.equal(sp.n, 2); assert.equal(sp.abstraction, 'exact');
    const r = sp.rules; close(r.pot0, r.common + r.prior.reduce((a, b) => a + b, 0) + r.folded.reduce((a, b) => a + b, 0) + (r.pre ? r.ownAnte.reduce((a, b) => a + b, 0) : 0), 1e-12, def.id + ' pot0 rule');
    for (const l of sp.hands) { assert.deepEqual(l.map((h) => h[0]), l.map((h) => h[0]).slice().sort((a, b) => a - b)); for (const h of l) assert.equal(RG.comboId(h[1], h[2]), h[0]); }
    if (def.type === 'river') assert.deepEqual(r.open, [true, def.ipCanBet === true], def.id + ': half street = seat 1 never opens the betting');
  }
  const ans = JSON.parse(files['answers.json']);
  assert.equal(ans.games.length, RG.GAMES.length);
  assert.ok(!/gto\s*%|%\s*gto|gto percent/i.test(files['answers.json']), 'no GTO percentage');
});

test('M6.5 Q reference: the report shows DCFR exploitability at the resolution it was measured (6 decimals as printed) next to the double-precision figure', () => {
  const run = { createdAt: 'x', host: { platform: 'linux', cpus: 4, node: 'v22' }, engineIdentity: [],
    referenceAnswers: [{ id: 'g', title: 'T', answer: 'A', seatValues: [1, -1], pot: 10, targets: [] }],
    cells: [{ id: 'g:dcfr', engine: 'dcfr', reference: 'g', engineInfo: { label: 'harness', programSha256: 'ff' }, threads: 1, seconds: 1,
      summary: [{ iterations: 5120, iterationsRun: 5120, stabilityRows: undefined, reference: { maxDistance: 1e-4, aggregateMaxDistance: 1e-4, valueError: 0, engineVsIndependentDiffBb: -8.2e-5 },
        exploitability: { bb: 0.000063, pctPot: 0.00063, double: { bb: 6.4427e-5, pctPot: 6.4427e-4 } }, quality: { resultClass: 'approximate', rule: 'R5 approximate', failed: [] } }] }] };
  const md = RG.reportMarkdown(run), row = md.split('\n').find((l) => l.startsWith('| 5120 (5120)'));
  assert.ok(row.includes('| 0.000063 / 6.44e-5 |'), row);
  assert.ok(row.includes('| -0.000082 |'), 'the DCFR - indep. difference has the solver figure\'s resolution: ' + row);
  assert.ok(!row.includes('6.30e-5'), 'no digit below the printed resolution');
  assert.match(md, /resolution 1e-6 bb/);
});
