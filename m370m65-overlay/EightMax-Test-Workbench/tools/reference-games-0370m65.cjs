'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.5 (package Q, design section 4): REFERENCE GAMES with answers known independently of the
 * engine code (closed form, or exhaustive enumeration plus an exact linear program over the whole game).
 *
 * Nothing here reads, links or imitates engine code. The answers come from:
 *   - closed forms (AKQ river, clairvoyance river, the continuous [0,1] half-street game),
 *   - a 7-card hand evaluator and exhaustive board enumeration (showdown results, push/fold equities),
 *   - an exact sequence-form linear program of the whole two-player zero-sum game (simplex, Bland's rule) that gives the game value,
 *     an equilibrium and, for each first-decision frequency, the interval of that frequency over ALL equilibria,
 *   - an exact best response (backward induction over every hand pair), giving the exploitability of any strategy pair.
 *
 * Games (GAMES): akq-river (the 5.35 fixture, tests/fixtures/m64/akq-baseline.spec.json), clairvoyance-s050 / clairvoyance-s200
 * (polar bettor with nuts and air vs a bluff catcher, half street), halfstreet-s050-r13 (the [0,1] half-street game with folding,
 * discretised into 13 hand ranks), pushfold-5bb (heads-up push/fold, 5 bb, 4 x 4 combos, one card conflict).
 * Units: big blinds (bb). Exploitability = (sum of the two seats' best-response gains) / 2 in bb, and in % of the starting pot.
 *
 * Library: cards (card, comboId, ...), eval7, equityTable, solveLP, buildGame, solveGame, frequencyIntervals, bestResponse,
 * closedForm, GAMES, gameOf, mccfrSpec, dcfrCfg, enginePaths, strategyFromMccfr, strategyFromDcfr, answersOf, distanceReport.
 * CLI:  node tools/reference-games-0370m65.cjs --write-fixtures | --check-fixtures | --answers
 *       node tools/reference-games-0370m65.cjs --report RUN.json   (Markdown tables of a --run result)
 *       node tools/reference-games-0370m65.cjs --run --mwcli <abs path> [--mwcli2 <abs path>] [--hu <abs path>] [--seeds K]
 *            [--budgets 10000,20000,...] [--hu-iters 10,20,...] [--games id,id] [--threads 1] [--mem-mib 256] [--stability-rows hero|all] --out <file.json>
 * The engine runs go through tools/convergence-0370m65.cjs (which uses analysis/mwcli-bridge.cjs); this file starts no process.
 * No GTO percentage is computed or printed anywhere. */
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const CV = require('./convergence-0370m65.cjs');   // applySeed (the seed rule of every MCCFR run)

const TOOL = 'tools/reference-games-0370m65.cjs';
const FIXTURE_DIR = path.join(__dirname, '..', 'tests', 'fixtures', 'm65', 'reference');
const LP_EPS = 1e-9;          // simplex pivot / feasibility tolerance
const VALUE_TOL = 1e-9;       // frequency intervals: strategies whose guaranteed value is within this of the game value

// ------------------------------------------------------------------------------------------------------------------- cards
const RANKS = '23456789TJQKA', SUITS = 'cdhs';
function card(s) { const r = RANKS.indexOf(s[0]), u = SUITS.indexOf(s[1]); if (r < 0 || u < 0 || s.length !== 2) throw new Error('bad card ' + s); return r * 4 + u; }
const cardStr = (c) => RANKS[c >> 2] + SUITS[c & 3];
function comboId(a, b) { if (a === b) throw new Error('same card'); if (a > b) [a, b] = [b, a]; let s = 0; for (let i = 0; i < a; i++) s += 51 - i; return s + (b - a - 1); }
function comboCards(id) { let a = 0, s = 0; while (s + (51 - a) <= id) { s += 51 - a; a++; } return [a, a + 1 + (id - s)]; }
function combo(str, w) { const a = card(str.slice(0, 2)), b = card(str.slice(2, 4)); const [x, y] = a < b ? [a, b] : [b, a]; return { id: comboId(x, y), a: x, b: y, w: w === undefined ? 1 : w, name: str }; }
const conflict = (h, g) => h.a === g.a || h.a === g.b || h.b === g.a || h.b === g.b;

// ------------------------------------------------------------------------------------------------------------------- evaluator
// value = category * 13^5 + rank digits (base 13); higher wins. Categories 0 high card .. 8 straight flush. Any 5..7 cards.
const C5 = 371293;
function straightTop(mask) { for (let t = 12; t >= 4; t--) { const m = 0x1f << (t - 4); if ((mask & m) === m) return t; } return (mask & 0x100f) === 0x100f ? 3 : -1; }
function topRanks(mask, n) { const out = []; for (let r = 12; r >= 0 && out.length < n; r--) if (mask & (1 << r)) out.push(r); return out; }
const digits = (a) => a.reduce((v, d) => v * 13 + d, 0);
function eval7(cards) {
  const cnt = new Array(13).fill(0), sm = [0, 0, 0, 0], sc = [0, 0, 0, 0]; let all = 0;
  for (const c of cards) { const r = c >> 2, u = c & 3; cnt[r]++; sm[u] |= 1 << r; sc[u]++; all |= 1 << r; }
  for (let u = 0; u < 4; u++) if (sc[u] >= 5) { const t = straightTop(sm[u]); return t >= 0 ? 8 * C5 + t : 5 * C5 + digits(topRanks(sm[u], 5)); }
  let q = -1, t1 = -1, t2 = -1, p1 = -1, p2 = -1;
  for (let r = 12; r >= 0; r--) { const n = cnt[r]; if (n === 4) q = r; else if (n === 3) { if (t1 < 0) t1 = r; else if (t2 < 0) t2 = r; } else if (n === 2) { if (p1 < 0) p1 = r; else if (p2 < 0) p2 = r; } }
  if (q >= 0) return 7 * C5 + q * 13 + topRanks(all & ~(1 << q), 1)[0];
  if (t1 >= 0 && (t2 >= 0 || p1 >= 0)) return 6 * C5 + t1 * 13 + Math.max(t2, p1);
  const st = straightTop(all); if (st >= 0) return 4 * C5 + st;
  if (t1 >= 0) return 3 * C5 + t1 * 169 + digits(topRanks(all & ~(1 << t1), 2));
  if (p1 >= 0 && p2 >= 0) return 2 * C5 + p1 * 169 + p2 * 13 + topRanks(all & ~(1 << p1) & ~(1 << p2), 1)[0];
  if (p1 >= 0) return 1 * C5 + p1 * 2197 + digits(topRanks(all & ~(1 << p1), 3));
  return digits(topRanks(all, 5));
}
const CATEGORY = (v) => Math.floor(v / C5);

/** Exhaustive showdown counts of every compatible (A hand, B hand) pair over every board completing `board` (0..5 cards known).
 *  Returns {boardsPerPair, win[i][j], tie[i][j], loss[i][j]} (null for conflicting pairs); win = A's hand is higher. */
function equityTable(handsA, handsB, board) {
  const known = board || [], need = 5 - known.length, used = new Set(known);
  for (const h of handsA.concat(handsB)) if (used.has(h.a) || used.has(h.b)) throw new Error('a hand uses a board card');
  const nA = handsA.length, nB = handsB.length, mk = () => handsA.map(() => new Array(nB).fill(0));
  const win = mk(), tie = mk(), loss = mk(), cnt = mk();
  const deck = []; for (let c = 0; c < 52; c++) if (!used.has(c)) deck.push(c);
  const pick = new Array(need), vA = new Array(nA), vB = new Array(nB);
  const visit = () => {
    const bset = new Set(pick), cards = known.concat(pick);
    for (let i = 0; i < nA; i++) { const h = handsA[i]; vA[i] = bset.has(h.a) || bset.has(h.b) ? -1 : eval7(cards.concat([h.a, h.b])); }
    for (let j = 0; j < nB; j++) { const h = handsB[j]; vB[j] = bset.has(h.a) || bset.has(h.b) ? -1 : eval7(cards.concat([h.a, h.b])); }
    for (let i = 0; i < nA; i++) if (vA[i] >= 0) for (let j = 0; j < nB; j++) if (vB[j] >= 0 && !conflict(handsA[i], handsB[j])) {
      cnt[i][j]++; if (vA[i] > vB[j]) win[i][j]++; else if (vA[i] < vB[j]) loss[i][j]++; else tie[i][j]++;
    }
  };
  const rec = (start, k) => { if (k === need) { visit(); return; } for (let x = start; x <= deck.length - (need - k); x++) { pick[k] = deck[x]; rec(x + 1, k + 1); } };
  rec(0, 0);
  const nul = (m) => m.map((row, i) => row.map((v, j) => (conflict(handsA[i], handsB[j]) ? null : v)));
  return { boardsPerPair: nul(cnt), win: nul(win), tie: nul(tie), loss: nul(loss) };
}

// ------------------------------------------------------------------------------------------------------------------- LP (simplex)
/** maximise c.x subject to rows [{a: number[], op: '<='|'>='|'=', b}], x >= 0. Dense two-phase simplex with Bland's rule (no cycling).
 *  Returns {status: 'optimal'|'infeasible'|'unbounded', x, value}. */
function solveLP(c, rows) {
  const n = c.length, m = rows.length;
  const R = rows.map((r) => { const flip = r.b < 0; return { a: r.a.map((v) => (flip ? -v : v)), b: flip ? -r.b : r.b, op: flip ? (r.op === '<=' ? '>=' : r.op === '>=' ? '<=' : '=') : r.op }; });
  let nS = 0, nA = 0; for (const r of R) { if (r.op !== '=') nS++; if (r.op !== '<=') nA++; }
  const W = n + nS + nA + 1, T = [], basis = new Int32Array(m);
  let s = n, art = n + nS; const artCols = [];
  for (let i = 0; i < m; i++) {
    const row = new Float64Array(W), r = R[i];
    for (let j = 0; j < n; j++) row[j] = r.a[j] || 0;
    row[W - 1] = r.b;
    if (r.op === '<=') { row[s] = 1; basis[i] = s++; }
    else if (r.op === '>=') { row[s++] = -1; row[art] = 1; artCols.push(art); basis[i] = art++; }
    else { row[art] = 1; artCols.push(art); basis[i] = art++; }
    T.push(row);
  }
  const isArt = new Uint8Array(W); for (const a of artCols) isArt[a] = 1;
  const pivot = (pr, pc) => {
    const prow = T[pr], pv = prow[pc]; for (let j = 0; j < W; j++) prow[j] /= pv;
    for (let i = 0; i < m; i++) if (i !== pr) { const row = T[i], f = row[pc]; if (f !== 0) { for (let j = 0; j < W; j++) row[j] -= f * prow[j]; } }
    basis[pr] = pc;
  };
  // run simplex maximising obj (array over columns) with allowed(col)
  const run = (obj, allowed) => {
    for (let guard = 0; guard < 200000; guard++) {
      let enter = -1;
      for (let j = 0; j < W - 1; j++) {
        if (!allowed(j)) continue;
        let rc = obj[j]; for (let i = 0; i < m; i++) rc -= obj[basis[i]] * T[i][j];
        if (rc > LP_EPS) { enter = j; break; }
      }
      if (enter < 0) return 'optimal';
      let leave = -1, best = Infinity;
      for (let i = 0; i < m; i++) { const a = T[i][enter]; if (a > LP_EPS) { const r = T[i][W - 1] / a; if (r < best - 1e-12 || (Math.abs(r - best) <= 1e-12 && basis[i] < basis[leave])) { best = r; leave = i; } } }
      if (leave < 0) return 'unbounded';
      pivot(leave, enter);
    }
    throw new Error('simplex iteration guard');
  };
  if (artCols.length) {
    const obj1 = new Float64Array(W); for (const a of artCols) obj1[a] = -1;
    run(obj1, () => true);
    let infeas = 0; for (let i = 0; i < m; i++) if (isArt[basis[i]]) infeas += T[i][W - 1];
    if (infeas > 1e-7) return { status: 'infeasible', x: null, value: null };
    for (let i = 0; i < m; i++) if (isArt[basis[i]]) { let pc = -1; for (let j = 0; j < W - 1; j++) if (!isArt[j] && Math.abs(T[i][j]) > LP_EPS) { pc = j; break; } if (pc >= 0) pivot(i, pc); }
  }
  const obj2 = new Float64Array(W); for (let j = 0; j < n; j++) obj2[j] = c[j];
  const st = run(obj2, (j) => !isArt[j]);
  if (st !== 'optimal') return { status: st, x: null, value: null };
  const x = new Array(n).fill(0); for (let i = 0; i < m; i++) if (basis[i] < n) x[basis[i]] = T[i][W - 1];
  return { status: 'optimal', x, value: x.reduce((v, xi, j) => v + xi * c[j], 0) };
}

// ------------------------------------------------------------------------------------------------------------------- games
/* A game: {id, hands: [hands of seat 0, hands of seat 1] ({id,a,b,w,name}), chance: [{i, j, p}] (compatible pairs, sum 1),
 *          root: public tree, dead: chips of dead money (u0 + u1 = dead at every terminal)}.
 * Public tree node: {kind:'decision', player, actions:[{label, to}], children:[...], key} | {kind:'terminal', key, u0: (i, j) => seat 0 net chips}.
 * key = the action indices from the root joined by '.' ('' = root); the indices are the engine's slot order (see enginePaths). */
function chanceOf(hands) {
  const out = []; let z = 0;
  hands[0].forEach((h, i) => hands[1].forEach((g, j) => { if (!conflict(h, g)) { const p = h.w * g.w; out.push({ i, j, p }); z += p; } }));
  return out.map((c) => Object.assign(c, { p: c.p / z }));
}
function keyed(node, key) { node.key = key; if (node.children) node.children.forEach((ch, a) => keyed(ch, key === '' ? String(a) : key + '.' + a)); return node; }

/** River game (one street, two seats, no raise): seat 0 checks or bets betFrac x pot; seat 1 checks (or bets betFracIp x pot when ipCanBet)
 *  or folds / calls. Dead pot P, stacks S behind each. Showdown values from eval7 on the board. */
function riverGame(def) {
  const P = def.pot, S = def.stack, board = def.board.map(card), hands = def.hands.map((list) => list.map((x) => combo(x[0], x[1])));
  for (const list of hands) for (const h of list) if (board.includes(h.a) || board.includes(h.b)) throw new Error(def.id + ': hand on the board');
  const val = hands.map((list) => list.map((h) => eval7(board.concat([h.a, h.b]))));
  const sd = (i, j, put) => (val[0][i] > val[1][j] ? P + put : val[0][i] < val[1][j] ? -put : P / 2);
  const T = (u0) => ({ kind: 'terminal', u0 });
  const bet0 = Math.min(S, def.betFrac * P), bet1 = def.ipCanBet ? Math.min(S, def.betFracIp * P) : null;
  const facing = (bettor, amount) => ({ kind: 'decision', player: 1 - bettor, actions: [{ label: 'fold', to: 0 }, { label: 'call', to: amount }],
    children: [T(bettor === 0 ? () => P : () => 0), T((i, j) => sd(i, j, amount))] });
  const afterCheck = def.ipCanBet
    ? { kind: 'decision', player: 1, actions: [{ label: 'check', to: 0 }, { label: 'bet', to: bet1 }], children: [T((i, j) => sd(i, j, 0)), facing(1, bet1)] }
    : { kind: 'decision', player: 1, actions: [{ label: 'check', to: 0 }], children: [T((i, j) => sd(i, j, 0))] };   // engine: one legal action
  const root = { kind: 'decision', player: 0, actions: [{ label: 'check', to: 0 }, { label: 'bet', to: bet0 }], children: [afterCheck, facing(0, bet0)] };
  return { id: def.id, type: 'river', def, board, hands, values: val, chance: chanceOf(hands), root: keyed(root, ''), dead: P, pot: P };
}
/** Heads-up push/fold: seat 0 = small blind (0.5) folds or moves all-in (stack S in total); seat 1 = big blind (1) folds or calls.
 *  Showdown equity from exhaustive enumeration of every 5-card board (equityTable). */
function pushFoldGame(def, eq) {
  const S = def.stack, hands = def.hands.map((list) => list.map((x) => combo(x[0], x[1])));
  const E = eq || equityTable(hands[0], hands[1], []);
  const eqOf = (i, j) => (E.win[i][j] + E.tie[i][j] / 2) / E.boardsPerPair[i][j];
  const T = (u0) => ({ kind: 'terminal', u0 });
  const root = { kind: 'decision', player: 0, actions: [{ label: 'fold', to: 0.5 }, { label: 'allin', to: S }],
    children: [T(() => -0.5), { kind: 'decision', player: 1, actions: [{ label: 'fold', to: 1 }, { label: 'call', to: S }], children: [T(() => 1), T((i, j) => 2 * S * eqOf(i, j) - S)] }] };
  return { id: def.id, type: 'pushfold', def, board: [], hands, equity: E, chance: chanceOf(hands), root: keyed(root, ''), dead: 0, pot: 1.5 };
}
function buildGame(def, eq) { return def.type === 'pushfold' ? pushFoldGame(def, eq) : riverGame(def); }
function decisionNodes(root) { const out = []; const w = (n) => { if (n.kind === 'decision') { out.push(n); n.children.forEach(w); } }; w(root); return out; }

// ------------------------------------------------------------------------------------------------------------------- sequence form
/* Sequences of seat p: 0 = empty, then one per (decision node of p, hand k, action a). Infosets: (node, hand). Zero-sum payoff for seat 0:
 * u0 - dead/2. */
function sequenceForm(game) {
  const nodes = decisionNodes(game.root), seq = [new Map(), new Map()], cnt = [1, 1], infosets = [[], []];
  for (const n of nodes) game.hands[n.player].forEach((h, k) => { const ids = n.actions.map(() => cnt[n.player]++); seq[n.player].set(n.key + '|' + k, ids); });
  const A = new Map();   // "s0,s1" -> coefficient
  const walk = (n, last0, last1, i, j, p) => {
    if (n.kind === 'terminal') { const key = last0 + ',' + last1; A.set(key, (A.get(key) || 0) + p * (n.u0(i, j) - game.dead / 2)); return; }
    const k = n.player === 0 ? i : j, ids = seq[n.player].get(n.key + '|' + k);
    n.children.forEach((ch, a) => (n.player === 0 ? walk(ch, ids[a], last1, i, j, p) : walk(ch, last0, ids[a], i, j, p)));
  };
  for (const c of game.chance) walk(game.root, 0, 0, c.i, c.j, c.p);
  // realisation constraints: x_empty = 1; per infoset sum_a x(I,a) = x(parent)
  const parentOf = [new Map(), new Map()];
  const par = (n, last, p, k) => { if (n.kind !== 'decision') return; if (n.player === p) { const ids = seq[p].get(n.key + '|' + k); parentOf[p].set(n.key + '|' + k, last); n.children.forEach((ch, a) => par(ch, ids[a], p, k)); } else n.children.forEach((ch) => par(ch, last, p, k)); };
  for (const p of [0, 1]) game.hands[p].forEach((h, k) => par(game.root, 0, p, k));
  const cons = [0, 1].map((p) => { const rows = [{ coef: new Map([[0, 1]]), rhs: 1 }]; for (const [I, ids] of seq[p]) { const m = new Map(); for (const s of ids) m.set(s, 1); const pa = parentOf[p].get(I); m.set(pa, (m.get(pa) || 0) - 1); rows.push({ coef: m, rhs: 0, infoset: I }); infosets[p].push(I); } return rows; });
  return { seq, count: cnt, A, cons, parentOf, infosets };
}
/** LP for the maximiser `me` (0: seat 0 maximises the zero-sum payoff; 1: seat 1 maximises its negative). Variables: x (n_me), then
 *  q+ and q- for every constraint row of the opponent. extra: {objective: coefficients over x, minValue}. */
function sideLP(sf, me, extra) {
  const op = 1 - me, nx = sf.count[me], rowsOp = sf.cons[op], nq = rowsOp.length, nv = nx + 2 * nq, sign = me === 0 ? 1 : -1;
  const cols = sf.count[op], M = Array.from({ length: cols }, () => new Map());   // per opponent sequence: x coefficients
  for (const [k, v] of sf.A) { const [s0, s1] = k.split(',').map(Number); const xm = me === 0 ? s0 : s1, ym = me === 0 ? s1 : s0; M[ym].set(xm, (M[ym].get(xm) || 0) + sign * v); }
  const rows = [];
  for (let j = 0; j < cols; j++) {   // F^T q - M^T x <= 0
    const a = new Array(nv).fill(0);
    rowsOp.forEach((r, ri) => { const f = r.coef.get(j); if (f) { a[nx + ri] += f; a[nx + nq + ri] -= f; } });
    for (const [xi, v] of M[j]) a[xi] -= v;
    rows.push({ a, op: '<=', b: 0 });
  }
  for (const r of sf.cons[me]) { const a = new Array(nv).fill(0); for (const [s, v] of r.coef) a[s] += v; rows.push({ a, op: '=', b: r.rhs }); }
  const valueRow = new Array(nv).fill(0); rowsOp.forEach((r, ri) => { if (r.rhs) { valueRow[nx + ri] = r.rhs; valueRow[nx + nq + ri] = -r.rhs; } });
  if (extra && extra.minValue !== undefined) rows.push({ a: valueRow.slice(), op: '>=', b: extra.minValue });
  const c = extra && extra.objective ? extra.objective.concat(new Array(nv - nx).fill(0)) : valueRow;
  const r = solveLP(c, rows);
  if (r.status !== 'optimal') throw new Error('LP ' + r.status);
  return { x: r.x.slice(0, nx), value: valueRow.reduce((v, a, i) => v + a * r.x[i], 0), objective: r.value };
}
function behaviourOf(sf, me, x, game) {
  const out = {};
  for (const [I, ids] of sf.seq[me]) { const pa = x[sf.parentOf[me].get(I)]; out[I] = pa > 1e-12 ? ids.map((s) => Math.max(0, x[s]) / pa) : ids.map(() => 1 / ids.length); }
  return out;
}
/** Exact solution: game value (zero-sum, seat 0), seat values in the engine convention (net chips incl. the dead money share), one
 *  equilibrium (behaviour strategies keyed 'nodeKey|handIndex'). */
function solveGame(game) {
  const sf = sequenceForm(game), s0 = sideLP(sf, 0), s1 = sideLP(sf, 1);
  if (Math.abs(s0.value + s1.value) > 1e-7) throw new Error(game.id + ': the two LPs disagree on the game value ' + s0.value + ' vs ' + -s1.value);
  const v = s0.value;
  return { sf, value: v, seatValues: [v + game.dead / 2, game.dead / 2 - v], strategy: [behaviourOf(sf, 0, s0.x, game), behaviourOf(sf, 1, s1.x, game)] };
}
/** For a seat's FIRST decision (no own earlier action: the frequency is linear in the realisation plan): the interval [lo, hi] of the
 *  frequency of action `a` at node `key` over every equilibrium strategy of that seat, per hand and range-weighted. */
function frequencyIntervals(game, sol, key, a) {
  const node = decisionNodes(game.root).find((n) => n.key === key); if (!node) throw new Error('no node ' + key);
  const me = node.player, sf = sol.sf, valueMe = me === 0 ? sol.value : -sol.value, nx = sf.count[me];
  if (game.hands[me].some((h, k) => sf.parentOf[me].get(key + '|' + k) !== 0)) throw new Error('node ' + key + ' is not a first decision of seat ' + me);
  const lpRange = (coef) => {
    const obj = new Array(nx).fill(0); for (const [s, v] of coef) obj[s] += v;
    const hi = sideLP(sf, me, { objective: obj, minValue: valueMe - VALUE_TOL }).objective;
    const lo = -sideLP(sf, me, { objective: obj.map((v) => -v), minValue: valueMe - VALUE_TOL }).objective;
    return [Math.max(0, lo), Math.min(1, hi)];
  };
  const perHand = game.hands[me].map((h, k) => ({ hand: h.name, comboId: h.id, interval: lpRange([[sf.seq[me].get(key + '|' + k)[a], 1]]) }));
  const W = game.hands[me].reduce((s, h) => s + h.w, 0);
  const aggregate = lpRange(game.hands[me].map((h, k) => [sf.seq[me].get(key + '|' + k)[a], h.w / W]));
  return { node: key, seat: me, action: a, label: node.actions[a].label, perHand, aggregate };
}

// ------------------------------------------------------------------------------------------------------------------- best response
/** Exact evaluation of a strategy pair (behaviour strategies keyed 'nodeKey|handIndex'; a missing entry is uniform): the policy value,
 *  each seat's best-response value, gains, NashConv and exploitability (bb and % of the starting pot). Engine convention (net chips). */
function bestResponse(game, strat) {
  const prob = (p, key, k, nA) => { const s = strat[p] && strat[p][key + '|' + k]; return s || new Array(nA).fill(1 / nA); };
  const pol = (n, i, j) => (n.kind === 'terminal' ? n.u0(i, j) : n.children.reduce((v, ch, a) => v + prob(n.player, n.key, n.player === 0 ? i : j, n.actions.length)[a] * pol(ch, i, j), 0));
  let u = 0; for (const c of game.chance) u += c.p * pol(game.root, c.i, c.j);
  // best response of seat `me`: per own hand, the opponent reach vector over its hands; maximise own net chips
  const br = (me) => {
    let total = 0;
    game.hands[me].forEach((h, k) => {
      const opp = new Map(); for (const c of game.chance) if ((me === 0 ? c.i : c.j) === k) opp.set(me === 0 ? c.j : c.i, c.p);
      const rec = (n, reach) => {
        if (n.kind === 'terminal') { let v = 0; for (const [o, r] of reach) { const u0 = me === 0 ? n.u0(k, o) : n.u0(o, k); v += r * (me === 0 ? u0 : game.dead - u0); } return v; }
        if (n.player === me) return Math.max(...n.children.map((ch) => rec(ch, reach)));
        return n.children.reduce((v, ch, a) => { const nr = new Map(); for (const [o, r] of reach) nr.set(o, r * prob(n.player, n.key, o, n.actions.length)[a]); return v + rec(ch, nr); }, 0);
      };
      total += rec(game.root, opp);
    });
    return total;
  };
  const v0 = u, v1 = game.dead - u, b0 = br(0), b1 = br(1), g0 = b0 - v0, g1 = b1 - v1, nashConv = g0 + g1;
  return { policyValues: [v0, v1], bestResponseValues: [b0, b1], gains: [g0, g1], nashConv, exploitabilityBb: nashConv / 2,
    exploitabilityPctPot: (100 * nashConv) / 2 / game.pot, unit: 'bb', method: 'exact best response (backward induction over every hand pair, this file)' };
}

// ------------------------------------------------------------------------------------------------------------------- closed forms
const closedForm = Object.freeze({
  /** Polar bettor (nuts weight wN, air weight wA) vs a bluff catcher, half street, bet s x pot P: the bluff share of the betting range
   *  s/(1+2s), nuts bet 1, air bet (wN/wA) s/(1+s) (needs wA >= wN s/(1+s)), call 1/(1+s); seat values: bettor P wN/(wN+wA) (1 + s/(1+s)). */
  clairvoyance(s, wN, wA, P) {
    const airBet = (wN / wA) * (s / (1 + s)); if (airBet > 1) throw new Error('not enough air for the indifference solution');
    const bettor = (P * wN) / (wN + wA) * (1 + s / (1 + s));
    return { bluffShare: s / (1 + 2 * s), nutsBet: 1, airBet, call: 1 / (1 + s), seatValues: [bettor, P - bettor] };
  },
  /** AKQ river (the 5.35 fixture: AA and QQ weight 1 vs KK, pot P, all-in bet of 1 pot): the clairvoyance solution with s = 1, wN = wA = 1
   *  (seat 1 may bet after a check, a weakly dominated option that leaves these frequencies unchanged). */
  akq(P) { return closedForm.clairvoyance(1, 1, 1, P); },
  /** The continuous [0,1] half-street game with folding (hands uniform on [0,1], lower is stronger; bet s x pot): the bettor bets
   *  [0, x1] for value and (x0, 1] as bluffs, the caller calls [0, y1]: y1 = (1+s)/((1+s)^2 + s/2), x1 = y1/2, x0 = y1 (1+s).
   *  Derived from the three indifferences (caller at y1, bluffer at x0, value bettor at x1). */
  halfStreet(s) { const y1 = (1 + s) / ((1 + s) * (1 + s) + s / 2); return { y1, x1: y1 / 2, x0: y1 * (1 + s), betShare: y1 / 2 + 1 - y1 * (1 + s), bluffShareOfBets: (1 - y1 * (1 + s)) / (y1 / 2 + 1 - y1 * (1 + s)) }; },
});

// ------------------------------------------------------------------------------------------------------------------- definitions
/* Hands: [combo, weight]. Board cards and combos are text; the fixture specs and cfgs are generated from these (mccfrSpec, dcfrCfg). */
const AKQ_BOARD = ['2c', '3d', '7h', '8s', '9c'];
const HS_BOARD = ['Ac', 'Kd', '7h', '4s', '2c'];
// 13 strengths on Ac Kd 7h 4s 2c: pairs 33 < 55 < 66 < 88 < 99 < TT < JJ < QQ < sets 222 < 444 < 777 < KKK < AAA; seat 0 (bettor)
// takes the 1st, 3rd, ... strength and seat 1 the others (one combo each, no shared card)
const HS_LADDER = ['3c3d', '5c5d', '6c6d', '8c8d', '9c9d', 'TcTd', 'JcJd', 'QcQd', '2d2h', '4c4d', '7c7d', 'KcKh', 'AdAh'];
const GAMES = Object.freeze([
  { id: 'akq-river', type: 'river', title: 'AKQ river (the 5.35 fixture): AA / QQ vs KK, pot 10, all-in bet 10 (1 pot); seat 1 may bet after a check',
    board: AKQ_BOARD, pot: 10, stack: 10, betFrac: 1, ipCanBet: true, betFracIp: 1, hands: [[['QdQh', 1], ['AdAh', 1]], [['KdKh', 1]]], fixtureSpec: 'tests/fixtures/m64/akq-baseline.spec.json',
    answer: 'closed form (clairvoyance, s = 1)' },
  { id: 'clairvoyance-s050', type: 'river', title: 'clairvoyance river, half street: nuts (2 combos) and air (3 combos) vs a bluff catcher (2 combos), bet 0.5 pot',
    board: AKQ_BOARD, pot: 10, stack: 20, betFrac: 0.5, ipCanBet: false, hands: [[['AdAh', 1], ['AcAs', 1], ['QcQd', 1], ['QhQs', 1], ['QdQh', 1]], [['KcKd', 1], ['KhKs', 1]]],
    answer: 'closed form (clairvoyance, s = 0.5)' },
  { id: 'clairvoyance-s200', type: 'river', title: 'clairvoyance river, half street: nuts (2 combos) and air (3 combos) vs a bluff catcher (2 combos), bet 2 pot',
    board: AKQ_BOARD, pot: 10, stack: 20, betFrac: 2, ipCanBet: false, hands: [[['AdAh', 1], ['AcAs', 1], ['QcQd', 1], ['QhQs', 1], ['QdQh', 1]], [['KcKd', 1], ['KhKs', 1]]],
    answer: 'closed form (clairvoyance, s = 2)' },
  { id: 'halfstreet-s050-r13', type: 'river', title: '[0,1]-style half-street game with folding, 13 hand ranks (7 bettor, 6 caller, interleaved), bet 0.5 pot',
    board: HS_BOARD, pot: 10, stack: 20, betFrac: 0.5, ipCanBet: false, hands: [HS_LADDER.filter((x, i) => i % 2 === 0).map((x) => [x, 1]), HS_LADDER.filter((x, i) => i % 2 === 1).map((x) => [x, 1])],
    answer: 'exact LP of the discrete game (showdown order by enumeration); continuous closed form as the limit' },
  { id: 'pushfold-5bb', type: 'pushfold', title: 'heads-up push/fold, 5 bb stacks, SB 0.5 / BB 1, 4 SB combos vs 4 BB combos (AsKs and KsQh share a card)',
    stack: 5, hands: [[['AsKs', 1], ['7h2d', 1], ['QcJc', 1], ['5d5c', 1]], [['AhAd', 1], ['KsQh', 1], ['9s8s', 1], ['3c3h', 1]]],
    answer: 'exact LP with equities from exhaustive enumeration of every board' },
]);
const gameOf = (id) => { const d = GAMES.find((g) => g.id === id); if (!d) throw new Error('unknown reference game ' + id); return d; };

// ------------------------------------------------------------------------------------------------------------------- engine inputs
const sortedHands = (list) => list.map((x) => combo(x[0], x[1])).sort((p, q) => p.id - q.id);
/** The mwcli spec (protocol 4) of a reference game, seed applied by tools/convergence-0370m65.cjs applySeed (state.rng = seed,
 *  actionSeed = state.actionRng = mixSeed(seed)). */
function mccfrSpec(def, seed) { return CV.applySeed(mccfrSpecBase(def), seed === undefined ? 1 : seed); }
function mccfrSpecBase(def) {
  const sd = 1, aseed = 1;
  const hands = def.hands.map((list) => sortedHands(list).map((h) => [h.id, h.a, h.b, h.w]));
  const base = { protocol: 4, algorithm: 'external', engine: 'EightMax multiway', n: 2 };
  if (def.type === 'pushfold') {
    const allin = { cap: 1, bets: [[0, 0]], raises: [] };
    return Object.assign(base, { board: [], anteOf: [0, 0], device: 'cpu', gpuMiB: 512, hands,
      rules: { stacks: [def.stack, def.stack], prior: [0, 0], folded: [], common: 0, pot0: 0, ownAnte: [0, 0], posted: [0.5, 1], open: [true, true], pre: true, shove: false, noLimp: true,
        sizes: { 0: allin, 3: allin, 4: allin, 5: allin } },
      batchDeals: 1, weighting: 'linear', regretMatching: 'standard', actionStreams: 'shared', actionSeed: aseed,
      state: { rng: sd, actionRng: aseed, iterations: 0, trainingDeals: 0, stateVisits: 0 }, abstraction: 'exact' });
  }
  return Object.assign(base, { board: def.board.map(card), anteOf: [0, 0], device: 'cpu', gpuMiB: 512, hands,
    rules: { stacks: [def.stack, def.stack], prior: [0, 0], folded: [], common: def.pot, pot0: def.pot, ownAnte: [0, 0], posted: [0, 0], open: [true, def.ipCanBet === true], pre: false, shove: false, noLimp: false,
      sizes: { 5: { cap: 1, bets: [[2, def.betFrac]], raises: [] } } },
    batchDeals: 1, weighting: 'linear', regretMatching: 'standard', actionStreams: 'shared', actionSeed: aseed,
    state: { rng: sd, actionRng: aseed, iterations: 0, trainingDeals: 0, stateVisits: 0 }, abstraction: 'exact' });
}
/** The heads-up DCFR cfg (cfg.c format) of a river reference game (seat 0 = OOP). null for push/fold (preflop: no DCFR route). */
function dcfrCfg(def) {
  if (def.type !== 'river') return null;
  const r = [new Array(1326).fill(0), new Array(1326).fill(0)];
  def.hands.forEach((list, p) => list.forEach((x) => { const h = combo(x[0], x[1]); r[p][h.id] = h.w; }));
  const pct = (f) => String(Math.round(f * 100 * 1e6) / 1e6);
  return { board: def.board.map(card), pot: def.pot, stack: def.stack, ranges: r,
    sizes: { bet: [['', ''], ['', ''], [pct(def.betFrac), def.ipCanBet ? pct(def.betFracIp) : '']], raise: [['', ''], ['', ''], ['', '']] }, maxBets: 1, forceAllin: 0, gpu: 0 };
}
/** The decision nodes of a game with the engine path (MCCFR slots == DCFR action indices == the action indices of this model). */
function enginePaths(game) { return decisionNodes(game.root).filter((n) => n.actions.length > 1).map((n) => ({ key: n.key, path: n.key === '' ? [] : n.key.split('.').map(Number), seat: n.player, actions: n.actions })); }

// ------------------------------------------------------------------------------------------------------------------- engine strategies
const near = (a, b) => Math.abs(a - b) <= 1e-6;
/** Behaviour strategy of one node from an mwcli --node output (rangeSeat = the actor): average[] of each hand, mapped by comboId. The
 *  engine's actions must be this model's actions (same count, the amounts equal). Returns {entries: {'key|k': probs}, problems}. */
function strategyFromMccfr(game, nodeInfo, nodeOut) {
  const problems = [], entries = {}, acts = nodeOut.actions || [];
  if (acts.length !== nodeInfo.actions.length) problems.push(nodeInfo.key + ': ' + acts.length + ' engine actions, model ' + nodeInfo.actions.length);
  nodeInfo.actions.forEach((a, i) => { const e = acts[i]; if (!e) return; const lab = String(e.name || '').toLowerCase(); const okLabel = a.label === 'bet' || a.label === 'allin' ? !(lab === 'fold' || lab === 'check' || lab === 'call') : lab.startsWith(a.label);
    if (!okLabel || !near(e.to, a.to)) problems.push(nodeInfo.key + ' action ' + i + ': engine ' + e.name + ' to ' + e.to + ', model ' + a.label + ' to ' + a.to); });
  if (nodeOut.node && nodeOut.node.actor !== nodeInfo.seat) problems.push(nodeInfo.key + ': engine actor ' + nodeOut.node.actor + ', model seat ' + nodeInfo.seat);
  const byId = new Map(game.hands[nodeInfo.seat].map((h, k) => [h.id, k]));
  for (const it of (nodeOut.hands && nodeOut.hands.items) || []) {
    const id = comboId(it.cards[0], it.cards[1]), k = byId.get(id);
    if (k === undefined) { problems.push(nodeInfo.key + ': engine hand ' + id + ' not in the model'); continue; }
    if (!Array.isArray(it.average) || it.average.length !== nodeInfo.actions.length) { problems.push(nodeInfo.key + ': hand ' + id + ' has no average row'); continue; }
    entries[nodeInfo.key + '|' + k] = it.average.slice();
  }
  return { entries, problems };
}
/** Behaviour strategy of one node from a DCFR node_info (--hu-node): strategy is action-major x the seat's combos in comboId order. */
function strategyFromDcfr(game, nodeInfo, out) {
  const problems = [], entries = {}, combos = sortedHands(game.def.hands[nodeInfo.seat]), nA = nodeInfo.actions.length;
  if (out.player !== nodeInfo.seat) problems.push(nodeInfo.key + ': DCFR player ' + out.player + ', model seat ' + nodeInfo.seat);
  if (!Array.isArray(out.actions) || out.actions.length !== nA) problems.push(nodeInfo.key + ': DCFR has ' + (out.actions || []).length + ' actions, model ' + nA);
  else nodeInfo.actions.forEach((a, i) => { const e = out.actions[i], lab = String(e.label || '').toLowerCase();
    const ok = a.label === 'bet' ? !(lab.startsWith('check') || lab.startsWith('fold') || lab.startsWith('call')) : lab.startsWith(a.label);
    if (!ok || (a.label !== 'fold' && a.label !== 'check' && !near(e.amt, a.to))) problems.push(nodeInfo.key + ' action ' + i + ': DCFR ' + e.label + ' ' + e.amt + ', model ' + a.label + ' ' + a.to); });
  if (!Array.isArray(out.strategy) || out.strategy.length !== nA * combos.length) { problems.push(nodeInfo.key + ': DCFR strategy has ' + (out.strategy || []).length + ' numbers, expected ' + nA * combos.length); return { entries, problems }; }
  const byId = new Map(game.hands[nodeInfo.seat].map((h, k) => [h.id, k]));
  combos.forEach((h, c) => { const row = []; for (let a = 0; a < nA; a++) row.push(out.strategy[a * combos.length + c]); const s = row.reduce((x, y) => x + y, 0); entries[nodeInfo.key + '|' + byId.get(h.id)] = row.map((v) => v / s); });
  return { entries, problems };
}

// ------------------------------------------------------------------------------------------------------------------- answers, distances
/** The known answer of a game: exact solution (LP), the closed form where one exists, and the TARGETS: frequencies at first decisions
 *  with their interval over all equilibria (and the closed-form value where one exists). */
function answersOf(def, opts) {
  const game = buildGame(def, opts && opts.equity), sol = solveGame(game), targets = [];
  for (const n of enginePaths(game)) {
    if (game.hands[n.seat].some((h, k) => sol.sf.parentOf[n.seat].get(n.key + '|' + k) !== 0)) continue;   // later decisions: no linear interval
    const a = n.actions.length - 1, fi = frequencyIntervals(game, sol, n.key, a);   // the aggressive / calling action (last)
    targets.push({ id: 'node[' + n.key + '] seat ' + n.seat + ' ' + fi.label + ' (aggregate)', node: n.key, seat: n.seat, action: a, label: fi.label, kind: 'aggregate', interval: fi.aggregate });
    fi.perHand.forEach((h, k) => targets.push({ id: 'node[' + n.key + '] seat ' + n.seat + ' ' + h.hand + ' ' + fi.label, node: n.key, seat: n.seat, action: a, label: fi.label, kind: 'hand', hand: k, comboId: h.comboId, interval: h.interval }));
  }
  const closed = {};
  if (def.id === 'akq-river') closed.akq = closedForm.akq(def.pot);
  if (def.id.startsWith('clairvoyance')) closed.clairvoyance = closedForm.clairvoyance(def.betFrac, 2, 3, def.pot);
  if (def.id.startsWith('halfstreet')) closed.halfStreetContinuousLimit = closedForm.halfStreet(def.betFrac);
  return { id: def.id, title: def.title, answer: def.answer, pot: game.pot, unit: 'bb', value: sol.value, seatValues: sol.seatValues, equilibrium: sol.strategy, targets, closedForm: closed,
    equity: game.type === 'pushfold' ? { boardsPerPair: game.equity.boardsPerPair, win: game.equity.win, tie: game.equity.tie, loss: game.equity.loss } : undefined,
    showdownValues: game.type === 'river' ? game.values : undefined, game };
}
/** Distance of a strategy pair to the known answer: per target the distance to its equilibrium interval (0 inside), max and mean over the
 *  targets, the policy value error and the exact exploitability (bestResponse). A missing row is uniform (counted in missingRowsTreatedUniform). */
function distanceReport(ans, strat) {
  const game = ans.game, per = []; let missing = 0;
  const nAct = (key) => decisionNodes(game.root).find((n) => n.key === key).actions.length;
  const row = (seat, key, k) => { const s = strat[seat] && strat[seat][key + '|' + k]; if (s) return s; missing++; return new Array(nAct(key)).fill(1 / nAct(key)); };   // missing = uniform, as bestResponse
  for (const t of ans.targets) {
    let f;
    if (t.kind === 'hand') f = row(t.seat, t.node, t.hand)[t.action];
    else { const W = game.hands[t.seat].reduce((x, h) => x + h.w, 0); f = 0; for (let k = 0; k < game.hands[t.seat].length; k++) f += (game.hands[t.seat][k].w / W) * row(t.seat, t.node, k)[t.action]; }
    const d = f === null ? null : Math.max(0, t.interval[0] - f, f - t.interval[1]);
    per.push({ id: t.id, kind: t.kind, value: f, interval: t.interval, distance: d });
  }
  const ds = per.map((p) => p.distance).filter((d) => d !== null), br = bestResponse(game, strat);
  return { targets: per, missingRowsTreatedUniform: missing, maxDistance: ds.length ? Math.max(...ds) : null, meanDistance: ds.length ? ds.reduce((a, b) => a + b, 0) / ds.length : null,
    aggregateMaxDistance: Math.max(0, ...per.filter((p) => p.kind === 'aggregate' && p.distance !== null).map((p) => p.distance)),
    valueError: br.policyValues[0] - ans.seatValues[0], exploitability: br };
}

// ------------------------------------------------------------------------------------------------------------------- fixtures
const sha256 = (t) => crypto.createHash('sha256').update(t).digest('hex');
function fixtureFiles() {
  const files = {};
  for (const def of GAMES) {
    if (def.id !== 'akq-river') files[def.id + '.spec.json'] = JSON.stringify(mccfrSpec(def, 1));
    const cfg = dcfrCfg(def); if (cfg) files[def.id + '.dcfr.json'] = JSON.stringify(cfg);
  }
  const ans = GAMES.map((d) => { const a = answersOf(d); return { id: a.id, title: a.title, answer: a.answer, unit: a.unit, pot: a.pot, value: a.value, seatValues: a.seatValues, closedForm: a.closedForm,
    targets: a.targets.map((t) => ({ id: t.id, node: t.node, seat: t.seat, action: t.action, kind: t.kind, interval: t.interval })), equity: a.equity }; });
  files['answers.json'] = JSON.stringify({ format: 'eightmax-reference-answers', version: 1, createdBy: TOOL, games: ans, note: 'Derived without engine code (closed forms, exhaustive enumeration, exact LP). Regenerate with --write-fixtures; tests/reference-games-0370m65.test.cjs recomputes every answer.' }, null, 1) + '\n';
  return files;
}

// ------------------------------------------------------------------------------------------------------------------- report
const f4 = (x) => (typeof x === 'number' && Number.isFinite(x) ? (x === 0 ? '0' : Math.abs(x) >= 0.001 ? x.toFixed(4) : x.toExponential(2)) : 'n/a');
const ms = (s) => (s && s.n ? f4(s.mean) + (s.n > 1 ? ' (sd ' + f4(s.sd) + '; ' + f4(s.min) + '..' + f4(s.max) + ')' : '') : 'n/a');
/** Markdown tables of a runReference result (every number from the run file). */
function reportMarkdown(run) {
  const L = [];
  L.push('Run: ' + run.createdAt + ', ' + run.host.platform + ', ' + run.host.cpus + ' CPUs, node ' + run.host.node + '. Units: frequency distances 0..1; values and exploitability in bb; % of the starting pot.');
  L.push('Exploitability = (gain of seat 0 + gain of seat 1) / 2, exact best response: MCCFR rows from `mwcli --gain exact` (equal to the independent best response of this tool, column "engine - indep."); DCFR rows from the solver\'s own exact best response within its bet-size tree. Distances: to the interval of each target frequency over all equilibria (0 inside). No GTO percentage.');
  L.push('DCFR exploitability in bb: "solver" is the figure the DCFR program printed (exploitabilityChips with 6 decimals: resolution 1e-6 bb, shown as printed); "double" is the `--hu-check64` double-precision exploitability of the stored strategy (full precision). The DCFR strategies are printed with 4 decimals, so DCFR distances have a floor of about 5e-5 and "DCFR - indep." differs by up to a few 1e-4 bb.');
  if (run.resummarised) L.push('Summaries (checks and classes) recomputed ' + run.resummarised.at + ' by ' + run.resummarised.by + ' from the stored runs of the run file with JSON SHA-256 ' + run.resummarised.sourceJsonSha256 + ' (stability rows: ' + run.resummarised.stabilityRows + '); every engine figure is from those stored runs, unchanged.');
  for (const a of run.referenceAnswers) {
    L.push('', '### ' + a.id, '', a.title + '. Known answer: ' + a.answer + '. Seat values (bb): ' + a.seatValues.map(f4).join(' / ') + '; starting pot ' + a.pot + ' bb.', '');
    for (const c of run.cells.filter((x) => x.reference === a.id)) {
      if (!c.summary) continue;
      const eng = c.engine === 'mccfr' ? 'MCCFR mwcli build ' + c.engineInfo.build + ' (sha256 ' + String(c.engineInfo.programSha256).slice(0, 12) + '...)' : 'DCFR: ' + (c.engineInfo.label || c.engineInfo.program) + ' (sha256 ' + String(c.engineInfo.programSha256).slice(0, 12) + '...)';
      const rowsMode = c.summary.length && c.summary[0].stabilityRows ? c.summary[0].stabilityRows : (c.engine === 'mccfr' ? 'hero (summaries written before stability rows were recorded)' : null);
      L.push('Engine: ' + eng + ', threads ' + c.threads + (c.memMiB ? ', memory ' + c.memMiB + ' MiB' : '') + ', ' + f4(c.seconds) + ' s.' + (rowsMode ? ' Stability rows: ' + rowsMode + '.' : ''), '');
      if (c.engine === 'mccfr') {
        L.push('| deals | seeds | max distance, mean (sd; min..max) | aggregate max distance | seat 0 value error (bb) | exploitability bb, mean (sd; min..max) | % of pot, mean (sd) | engine - indep. (bb, max abs) | class (rule) |', '|---|---|---|---|---|---|---|---|---|');
        for (const s of c.summary) { const r = s.reference || {}, e = s.exploitability || {};
          L.push('| ' + s.budget + ' | ' + s.seedsRun + ' | ' + ms(r.maxDistance) + ' | ' + ms(r.aggregateMaxDistance) + ' | ' + ms(r.valueError) + ' | ' + ms(e.bb) + ' | ' + (e.pctPot ? f4(e.pctPot.mean) + ' (' + f4(e.pctPot.sd) + ')' : 'n/a') + ' | ' + f4(r.engineVsIndependentMaxDiffBb) + ' | ' + s.quality.resultClass + ' (' + s.quality.rule.slice(0, 2) + (s.quality.failed.length ? ': ' + s.quality.failed.join(', ') : '') + ') |'); }
      } else {
        L.push('| iterations (run) | max distance | aggregate max distance | seat 0 value error (bb) | exploitability bb: solver (as printed) / double | % of pot: solver / double | DCFR - indep. (bb) | class (rule) |', '|---|---|---|---|---|---|---|---|');
        for (const s of c.summary) { const r = s.reference || {}, e = s.exploitability || {}, f6 = (x) => (typeof x === 'number' && Number.isFinite(x) ? x.toFixed(6) : 'n/a');
          L.push('| ' + s.iterations + ' (' + s.iterationsRun + ') | ' + f4(r.maxDistance) + ' | ' + f4(r.aggregateMaxDistance) + ' | ' + f4(r.valueError) + ' | ' + f6(e.bb) + ' / ' + (e.double ? f4(e.double.bb) : 'n/a') + ' | ' + f4(e.pctPot) + ' / ' + (e.double ? f4(e.double.pctPot) : 'n/a') + ' | ' + f6(r.engineVsIndependentDiffBb) + ' | ' + s.quality.resultClass + ' (' + s.quality.rule.slice(0, 2) + (s.quality.failed.length ? ': ' + s.quality.failed.join(', ') : '') + ') |'); }
      }
      L.push('');
    }
    // targets at the largest budget (MCCFR first engine): mean and spread over seeds
    const c = run.cells.find((x) => x.reference === a.id && x.engine === 'mccfr');
    if (c) {
      const B = c.budgets[c.budgets.length - 1], rs = c.runs.filter((r) => r.budget === B && r.reference && r.reference.ok);
      L.push('Targets at ' + B + ' deals (' + c.id + ', ' + rs.length + ' seeds):', '', '| target | equilibrium interval | engine mean (sd; min..max) | distance, mean |', '|---|---|---|---|');
      a.targets.forEach((t, ti) => { const v = rs.map((r) => r.reference.targets[ti].value), d = rs.map((r) => r.reference.targets[ti].distance), sv = statOf(v);
        L.push('| ' + t.id + ' | [' + f4(t.interval[0]) + ', ' + f4(t.interval[1]) + '] | ' + ms(sv) + ' | ' + f4(statOf(d).mean) + ' |'); });
      L.push('');
    }
  }
  if (run.engineIdentity && run.engineIdentity.length) { L.push('Engine identity (same game, budget and seed): ' + run.engineIdentity.map((p) => p.game + ' ' + p.identicalStates + '/' + p.runsCompared + ' identical state files').join('; ') + '.'); }
  return L.join('\n') + '\n';
}
function statOf(v) { const x = v.filter((y) => typeof y === 'number' && Number.isFinite(y)), n = x.length; if (!n) return { n: 0 }; const m = x.reduce((p, q) => p + q, 0) / n, sd = n > 1 ? Math.sqrt(x.reduce((p, q) => p + (q - m) * (q - m), 0) / (n - 1)) : 0; return { n, mean: m, sd, min: Math.min(...x), max: Math.max(...x) }; }

module.exports = Object.freeze({
  TOOL, FIXTURE_DIR, LP_EPS, VALUE_TOL, RANKS, SUITS, card, cardStr, comboId, comboCards, combo, conflict, eval7, CATEGORY, equityTable, solveLP,
  riverGame, pushFoldGame, buildGame, decisionNodes, sequenceForm, solveGame, frequencyIntervals, bestResponse, closedForm, GAMES, gameOf, HS_LADDER,
  mccfrSpec, dcfrCfg, enginePaths, strategyFromMccfr, strategyFromDcfr, answersOf, distanceReport, fixtureFiles, sha256, reportMarkdown,
});

// ------------------------------------------------------------------------------------------------------------------- CLI
if (require.main === module) {
  const a = process.argv.slice(2), has = (k) => a.includes(k), val = (k) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : undefined; };
  if (has('--write-fixtures') || has('--check-fixtures')) {
    const files = fixtureFiles(); let bad = 0; fs.mkdirSync(FIXTURE_DIR, { recursive: true });
    for (const [n, t] of Object.entries(files)) {
      const f = path.join(FIXTURE_DIR, n);
      if (has('--write-fixtures')) { fs.writeFileSync(f, t); console.log('wrote ' + n + ' ' + sha256(t)); }
      else if (!fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== t) { console.log('DIFFERS ' + n); bad++; } else console.log('same ' + n);
    }
    process.exit(bad ? 1 : 0);
  } else if (has('--report')) {
    process.stdout.write(reportMarkdown(JSON.parse(fs.readFileSync(val('--report'), 'utf8'))));
  } else if (has('--answers')) {
    for (const d of GAMES) { const x = answersOf(d); console.log(JSON.stringify({ id: x.id, seatValues: x.seatValues, closedForm: x.closedForm, targets: x.targets.map((t) => [t.id, t.interval]) })); }
  } else if (has('--run')) {
    CV.runReference({ mwcli: val('--mwcli'), mwcli2: val('--mwcli2'), hu: val('--hu'), seeds: val('--seeds'), budgets: val('--budgets'), huIters: val('--hu-iters'),
      games: val('--games'), threads: val('--threads'), memMiB: val('--mem-mib'), out: val('--out'), stabilityRows: val('--stability-rows') })
      .then((r) => { console.log(r.summaryText); process.exit(r.ok ? 0 : 1); }, (e) => { console.error(e && e.stack ? e.stack : e); process.exit(2); });
  } else { console.error('usage: --write-fixtures | --check-fixtures | --answers | --run --mwcli <path> --out <file> [...]'); process.exit(2); }
}
