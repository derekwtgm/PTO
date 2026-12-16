'use strict';
/* EightMax 5.37 package S2 (m66-design 3.1 item 2): validation of the --ev policy "averageThenCurrent" on reference games with
 * exactly known off-path values. Run: node offpath-ev-537.cjs --mwcli <abs path> --out <dir> [--budgets 1000,10000,100000]
 *   [--seeds 1,2,3] [--games akq,ladder] [--threads 1]
 *
 * For every trained state (MCCFR, the Workbench defaults: linear weighting, standard regret matching, external sampling) and every
 * decision X, hand h of the acting seat and action a whose trained AVERAGE frequency at (X, h) is below 0.001 and that has at least
 * one decision below it, the tool compares the engine's exact EV of a (mwcli --ev method exact) under the policies average (5.36:
 * uniform fallback where the average is 0/0), averageThenCurrent and current with two exact references computed HERE:
 *   B "best-response continuation": the opponent posterior at X and the opponents' continuation are the trained policy the engine
 *     uses for opponents (average, else trained current, else uniform); below a the hero plays a best response to them.
 *   A "equilibrium continuation" (a RANGE): the same posterior at X; below a the hero best-responds and the opponent follows an
 *     exact equilibrium strategy of the game (sequence-form linear program, simplex). The opponent's equilibrium strategy is not
 *     unique, so the tool computes several vertices of the opponent's equilibrium polytope (the LP optimum, pseudo-random linear
 *     objectives and the minimum and maximum of every sequence, all with value within 1e-9 of the game value) and reports the
 *     range [min, max] of the resulting values; where a vertex leaves an opponent information set unreached (0/0) that seat plays
 *     uniform there (counted as oppUniform). The range is an inner approximation of the set of equilibrium-continuation values;
 *     the error of a policy is its distance to the range (0 inside). AKQ: the closed-form range is reproduced.
 * B and A fix the opponent model (posterior at X and, for B, the opponent continuation) to the averageThenCurrent policy, so for the
 * policy average they also measure the difference between the two opponent models (S2 review finding 1). The OWN references remove
 * that: for each policy p, Bown[p] is the hero's best response below a to p's own opponent model (posterior at X and continuation
 * from p), Aown[p] the equilibrium-continuation range with the posterior at X from p. For averageThenCurrent Bown = B and Aown = A.
 * Self-check: the same JS evaluator, given the engine's own policy tables, must reproduce the engine's
 * exact EVs (|difference| <= 1e-9) for average and averageThenCurrent, otherwise the run FAILS.
 * Nothing here imitates engine code: the tree (actions and amounts) is read from mwcli --node, payoffs and showdowns are computed here
 * with an independent 7-card ranker. The simplex is the one of Workbench 6.5 tools/reference-games-0370m65.cjs (solveLP, two-phase,
 * Bland's rule; validated there on textbook LPs), copied so that this file stands alone. */
const fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process'), crypto = require('node:crypto');

// ------------------------------------------------------------------------------------------------ cards and an independent ranker
const RANKS = '23456789TJQKA', SUITS = 'cdhs';
const card = (s) => RANKS.indexOf(s[0]) * 4 + SUITS.indexOf(s[1]);
const comboId = (a, b) => { if (a > b) [a, b] = [b, a]; let s = 0; for (let i = 0; i < a; i++) s += 51 - i; return s + (b - a - 1); };
function rank5(cs) {
  const r = cs.map((c) => c >> 2).sort((a, b) => b - a), flush = cs.every((c) => (c & 3) === (cs[0] & 3)), uniq = [...new Set(r)];
  let straight = -1;
  if (uniq.length === 5 && r[0] - r[4] === 4) straight = r[0];
  if (uniq.length === 5 && r[0] === 12 && r[1] === 3 && r[4] === 0) straight = 3;
  const groups = uniq.map((x) => [r.filter((y) => y === x).length, x]).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  const shape = groups.map((g) => g[0]).join(''), ks = groups.map((g) => g[1]);
  let cat;
  if (straight >= 0 && flush) cat = 8; else if (shape === '41') cat = 7; else if (shape === '32') cat = 6; else if (flush) cat = 5; else if (straight >= 0) cat = 4;
  else if (shape === '311') cat = 3; else if (shape === '221') cat = 2; else if (shape === '2111') cat = 1; else cat = 0;
  return [cat].concat(cat === 8 || cat === 4 ? [straight] : ks);
}
const cmpT = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i++) { const d = (a[i] || 0) - (b[i] || 0); if (d) return d; } return 0; };
function best7(cs) { let best = null; for (let i = 0; i < 7; i++) for (let j = i + 1; j < 7; j++) { const t = rank5(cs.filter((x, k) => k !== i && k !== j)); if (!best || cmpT(t, best) > 0) best = t; } return best; }

// ------------------------------------------------------------------------------------------------ simplex (copied, see header)
const LP_EPS = 1e-9;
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

// ------------------------------------------------------------------------------------------------ games
// Heads-up river games, seat 0 acts first; pot P of dead money, stacks S. sizes: the engine's street-5 size row.
const GAMES = {
  akq: { title: 'AKQ river (the 5.35 fixture): AA / QQ vs KK, pot 10, all-in bet 10; seat 1 may bet after a check',
    board: ['2c', '3d', '7h', '8s', '9c'], pot: 10, stack: 10, sizes: { cap: 1, bets: [[2, 1]], raises: [] },
    hands: [[['QdQh', 1], ['AdAh', 1]], [['KdKh', 1]]] },
  ladder: { title: 'river ladder: 6 vs 6 hands of distinct strengths, pot 10, stacks 30; bets 0.5 and 1 pot, raises 1 pot and all-in, cap 2; seat 1 may bet after a check',
    board: ['Ac', 'Kd', '7h', '4s', '2c'], pot: 10, stack: 30, sizes: { cap: 2, bets: [[2, 0.5], [2, 1]], raises: [[2, 1], [0, 0]] },
    hands: [[['AdAh', 1], ['KcKh', 1], ['QcQd', 1], ['9c9d', 1], ['5c5d', 1], ['3c3d', 1]], [['7c7d', 1], ['4c4d', 1], ['JcJd', 1], ['TcTd', 1], ['8c8d', 1], ['6c6d', 1]]] },
  deep: { title: 'river, 8 vs 8 weighted hands (pairs, two pairs, sets, a flush and a straight), pot 10, stacks 40; bet 0.5 and 1 pot, raise 1 pot and all-in, cap 3; seat 1 may bet after a check',
    board: ['Qs', '9h', '6d', '3s', '2c'], pot: 10, stack: 40, sizes: { cap: 3, bets: [[2, 0.5], [2, 1]], raises: [[2, 1], [0, 0]] },
    hands: [[['AsKs', 1], ['QcQd', 0.5], ['Qh9c', 1], ['As6s', 1], ['KhKd', 1], ['AcAd', 0.6], ['5h4h', 1], ['JcTc', 1]],
            [['8c7c', 1], ['9d9c', 0.4], ['Qd6h', 1], ['AhQh', 1], ['TdTh', 1], ['3h3d', 0.5], ['KcJh', 1], ['7h7d', 1]]] },
};
function specOf(def, seed) {
  const mix = (s) => { let x = (Math.imul(s >>> 0, 2654435761) ^ 0x9e3779b9) >>> 0; return (x | 1) >>> 0; };   // the Workbench 6.5 seed rule
  const hands = def.hands.map((list) => list.map(([s, w]) => { const a = card(s.slice(0, 2)), b = card(s.slice(2, 4)); const [x, y] = a < b ? [a, b] : [b, a]; return [comboId(x, y), x, y, w]; }).sort((p, q) => p[0] - q[0]));
  const m = mix(seed);
  return { protocol: 4, algorithm: 'external', engine: 'EightMax multiway', n: 2, board: def.board.map(card), anteOf: [0, 0], device: 'cpu', gpuMiB: 512, hands,
    rules: { stacks: [def.stack, def.stack], prior: [0, 0], folded: [], common: def.pot, pot0: def.pot, ownAnte: [0, 0], posted: [0, 0], open: [true, true], pre: false, shove: false, noLimp: false, sizes: { 5: def.sizes } },
    batchDeals: 1, weighting: 'linear', regretMatching: 'standard', actionStreams: 'shared', actionSeed: m,
    state: { rng: seed, actionRng: m, iterations: 0, trainingDeals: 0, stateVisits: 0 }, abstraction: 'exact' };
}

// ------------------------------------------------------------------------------------------------ engine calls
let MW = null, THREADS = 1;
const log = [];
function mw(args, timeout = 600000) {
  const t0 = Date.now(), r = cp.spawnSync(MW, args, { encoding: 'utf8', maxBuffer: 1 << 28, timeout });
  log.push({ args: args.map((a) => path.basename(a)), exit: r.status, ms: Date.now() - t0 });
  if (r.status !== 0) throw new Error('mwcli ' + args.join(' ') + ' exit ' + r.status + ': ' + (r.stderr || '').slice(0, 400) + (r.stdout || '').slice(0, 400));
  return r.stdout;
}
const lastJson = (t) => JSON.parse(t.trim().split('\n').pop());
function query(verb, specFile, state, req, dir) { const f = path.join(dir, 'q.json'); fs.writeFileSync(f, JSON.stringify(req)); return JSON.parse(mw([verb, specFile, state, f])); }

// Public tree from --node: {key, path, actor, committed, actions:[{name, to, leadsTo}], children[a] (node or terminal)}
function readTree(specFile, state, dir) {
  const walk = (pathArr) => {
    const o = query('--node', specFile, state, { path: pathArr }, dir);
    const nd = o.node; if (nd.kind !== 'decision') throw new Error('path ' + pathArr + ' is not a decision');
    const node = { kind: 'decision', key: pathArr.join('.'), path: pathArr, actor: nd.actor, committed: nd.committed.slice(), pot: nd.pot, actions: o.actions.map((a) => ({ name: a.name, to: a.to, leadsTo: a.leadsTo })), children: [] };
    node.actions.forEach((a, i) => {
      if (a.leadsTo === 'decision') node.children.push(walk(pathArr.concat([i])));
      else if (a.leadsTo === 'terminal') {
        const c = node.committed.slice(), p = node.actor, fold = a.name === 'Fold';
        if (!fold) c[p] = a.to;
        node.children.push({ kind: 'terminal', key: pathArr.concat([i]).join('.'), fold, folder: fold ? p : -1, committed: c });
      } else throw new Error('unexpected ' + a.leadsTo);
    });
    return node;
  };
  return walk([]);
}
function nodesOf(root) { const out = []; const w = (n) => { if (n.kind === 'decision') { out.push(n); n.children.forEach(w); } }; w(root); return out; }

// ------------------------------------------------------------------------------------------------ the game model here
function buildModel(def, spec, root) {
  const hands = spec.hands.map((list) => list.map(([id, a, b, w]) => ({ id, a, b, w })));
  const board = spec.board, P = def.pot;
  const val = hands.map((list) => list.map((h) => best7(board.concat([h.a, h.b]))));
  const conflict = (h, g) => h.a === g.a || h.a === g.b || h.b === g.a || h.b === g.b;
  // payoff of seat 0 (net chips relative to the study root, the engine convention): fold -> the other seat collects the dead money
  // and the folder's chips; showdown -> the better hand collects the dead money and the other's chips, ties split
  const u0 = (t, i, j) => {
    const c = t.committed;
    if (t.fold) return t.folder === 0 ? -c[0] : P + c[1];
    const d = cmpT(val[0][i], val[1][j]);
    return d > 0 ? P + c[1] : d < 0 ? -c[0] : (P + c[0] + c[1]) / 2 - c[0];
  };
  const pairs = []; let z = 0;
  hands[0].forEach((h, i) => hands[1].forEach((g, j) => { if (!conflict(h, g)) { pairs.push({ i, j, p: h.w * g.w }); z += h.w * g.w; } }));
  pairs.forEach((c) => { c.p /= z; });
  return { hands, board, P, val, u0, pairs, root, conflict };
}

// sequence-form LP of the two-player zero-sum game (payoff of seat 0 minus P/2): one equilibrium, behaviour keyed 'key|hand'
function solveEquilibrium(G, opts = {}) {
  const nodes = nodesOf(G.root), seq = [new Map(), new Map()], cnt = [1, 1];
  for (const n of nodes) G.hands[n.actor].forEach((h, k) => { const ids = n.actions.map(() => cnt[n.actor]++); seq[n.actor].set(n.key + '|' + k, ids); });
  const A = new Map();
  const walk = (n, l0, l1, i, j, p) => {
    if (n.kind === 'terminal') { const key = l0 + ',' + l1; A.set(key, (A.get(key) || 0) + p * (G.u0(n, i, j) - G.P / 2)); return; }
    const ids = seq[n.actor].get(n.key + '|' + (n.actor === 0 ? i : j));
    n.children.forEach((ch, a) => (n.actor === 0 ? walk(ch, ids[a], l1, i, j, p) : walk(ch, l0, ids[a], i, j, p)));
  };
  for (const c of G.pairs) walk(G.root, 0, 0, c.i, c.j, c.p);
  const parentOf = [new Map(), new Map()];
  const par = (n, last, p, k) => { if (n.kind !== 'decision') return; if (n.actor === p) { const ids = seq[p].get(n.key + '|' + k); parentOf[p].set(n.key + '|' + k, last); n.children.forEach((ch, a) => par(ch, ids[a], p, k)); } else n.children.forEach((ch) => par(ch, last, p, k)); };
  for (const p of [0, 1]) G.hands[p].forEach((h, k) => par(G.root, 0, p, k));
  const cons = [0, 1].map((p) => { const rows = [{ coef: new Map([[0, 1]]), rhs: 1 }]; for (const [I, ids] of seq[p]) { const m = new Map(); for (const s of ids) m.set(s, 1); const pa = parentOf[p].get(I); m.set(pa, (m.get(pa) || 0) - 1); rows.push({ coef: m, rhs: 0 }); } return rows; });
  const side = (me, extra) => {
    const op = 1 - me, nx = cnt[me], rowsOp = cons[op], nq = rowsOp.length, nv = nx + 2 * nq, sign = me === 0 ? 1 : -1;
    const M = Array.from({ length: cnt[op] }, () => new Map());
    for (const [k, v] of A) { const [s0, s1] = k.split(',').map(Number); const xm = me === 0 ? s0 : s1, ym = me === 0 ? s1 : s0; M[ym].set(xm, (M[ym].get(xm) || 0) + sign * v); }
    const rows = [];
    for (let j = 0; j < cnt[op]; j++) { const a = new Array(nv).fill(0); rowsOp.forEach((r, ri) => { const f = r.coef.get(j); if (f) { a[nx + ri] += f; a[nx + nq + ri] -= f; } }); for (const [xi, v] of M[j]) a[xi] -= v; rows.push({ a, op: '<=', b: 0 }); }
    for (const r of cons[me]) { const a = new Array(nv).fill(0); for (const [s, v] of r.coef) a[s] += v; rows.push({ a, op: '=', b: r.rhs }); }
    const c = new Array(nv).fill(0); rowsOp.forEach((r, ri) => { if (r.rhs) { c[nx + ri] = r.rhs; c[nx + nq + ri] = -r.rhs; } });
    // extra: another equilibrium of this seat (a vertex of its equilibrium polytope): guaranteed value >= the game value, and a
    // linear objective over the seat's sequences
    if (extra) rows.push({ a: c.slice(), op: '>=', b: extra.minValue });
    const obj = extra ? extra.objective.concat(new Array(nv - nx).fill(0)) : c;
    const res = solveLP(obj, rows); if (res.status !== 'optimal') throw new Error('LP ' + res.status);
    return { x: res.x.slice(0, nx), value: c.reduce((v, a, i) => v + a * res.x[i], 0) };
  };
  const s0 = side(0), s1 = side(1);
  if (Math.abs(s0.value + s1.value) > 1e-7) throw new Error('the two LPs disagree: ' + s0.value + ' vs ' + -s1.value);
  const beh = (me, x) => { const out = {}; for (const [I, ids] of seq[me]) { const pa = x[parentOf[me].get(I)]; out[I] = pa > 1e-12 ? ids.map((s) => Math.max(0, x[s]) / pa) : null; } return out; };
  // VERTICES: more equilibria of each seat (the equilibrium set of a two-player zero-sum game is a product of two polytopes; any
  // pair is an equilibrium). Each maximises a pseudo-random linear functional over the seat's equilibrium polytope (value within
  // 1e-9 of the game value), plus the minimum and maximum of every single sequence. Used for the equilibrium-continuation range.
  let seedR = 20261216; const rnd = () => { seedR = (Math.imul(seedR, 1103515245) + 12345) >>> 0; return seedR / 4294967296 * 2 - 1; };
  const vertices = [[beh(0, s0.x)], [beh(1, s1.x)]], seen = [new Set(), new Set()];
  for (const me of [0, 1]) {
    const v = me === 0 ? s0.value : s1.value, objs = [];
    for (let k = 0; k < (opts.randomVertices || 8); k++) objs.push(Array.from({ length: cnt[me] }, rnd));
    if (opts.sequenceVertices !== false) for (let j = 1; j < cnt[me]; j++) for (const sg of [1, -1]) { const o = new Array(cnt[me]).fill(0); o[j] = sg; objs.push(o); }
    for (const o of objs) {
      const r = side(me, { objective: o, minValue: v - 1e-9 }), key = r.x.map((t) => t.toFixed(7)).join(',');
      if (seen[me].has(key)) continue; seen[me].add(key); vertices[me].push(beh(me, r.x));
    }
  }
  return { value: s0.value, seatValues: [s0.value + G.P / 2, G.P / 2 - s0.value], strategy: [beh(0, s0.x), beh(1, s1.x)], vertices, infosets: [seq[0].size, seq[1].size], sequences: cnt.slice() };
}

// ------------------------------------------------------------------------------------------------ evaluators
// policy(seat, node, hand) -> probabilities, or null (= "best response here" for the hero, uniform for an opponent)
// value of the subtree at `node` for the hero (seat `hero`, hand h), opponent reach vector `reach` (Map opp hand -> weight), weighted sum
function subtreeValue(G, node, hero, h, reach, policy, counters) {
  if (node.kind === 'terminal') { let v = 0; for (const [o, r] of reach) { const u = hero === 0 ? G.u0(node, h, o) : G.P - G.u0(node, o, h); v += r * u; } return v; }
  const k = node.actions.length;
  if (node.actor === hero) {
    const pr = policy(hero, node, h);
    if (!pr) { counters.heroBestResponse++; return Math.max(...node.children.map((ch) => subtreeValue(G, ch, hero, h, reach, policy, counters))); }
    let v = 0; node.children.forEach((ch, a) => { if (pr[a] > 0) v += pr[a] * subtreeValue(G, ch, hero, h, reach, policy, counters); }); return v;
  }
  let v = 0;
  for (let a = 0; a < k; a++) {
    const nr = new Map(); let any = false;
    for (const [o, r] of reach) { let pr = policy(node.actor, node, o); if (!pr) { counters.oppUniform++; pr = new Array(k).fill(1 / k); } const x = r * pr[a]; if (x > 0) { nr.set(o, x); any = true; } }
    if (any) v += subtreeValue(G, node.children[a], hero, h, nr, policy, counters);
  }
  return v;
}
// opponent posterior at node X for hero hand h: w_o * product of the opponent's policy probabilities on the path to X
function posterior(G, X, hero, h, policy) {
  const opp = 1 - hero, out = new Map();
  G.hands[opp].forEach((g, o) => {
    if (G.conflict(g, G.hands[hero][h])) return;
    let x = g.w, n = G.root;
    for (const a of X.path) { if (n.actor === opp) { const pr = policy(opp, n, o) || new Array(n.actions.length).fill(1 / n.actions.length); x *= pr[a]; } n = n.children[a]; }
    if (x > 0) out.set(o, x);
  });
  return out;
}
function actionValue(G, X, a, h, post, policy) {
  const counters = { heroBestResponse: 0, oppUniform: 0 }; let W = 0; for (const r of post.values()) W += r;
  if (!(W > 0)) return { value: null, counters };
  return { value: subtreeValue(G, X.children[a], X.actor, h, post, policy, counters) / W, counters };
}
const hasDecisionBelow = (n) => n.kind === 'decision';

// ------------------------------------------------------------------------------------------------ one trained state
function engineTables(G, specFile, state, dir) {
  // per node key: per hand {average|null, current|null, row}
  const tab = new Map();
  for (const n of nodesOf(G.root)) {
    const o = query('--node', specFile, state, { path: n.path, rangeSeat: n.actor }, dir);
    if (o.node.actor !== n.actor || o.actions.length !== n.actions.length) throw new Error('tree mismatch at ' + n.key);
    const byId = new Map(o.hands.items.map((it) => [comboId(it.cards[0], it.cards[1]), it]));
    tab.set(n.key, G.hands[n.actor].map((hd) => { const it = byId.get(hd.id); return { average: it.average || null, current: it.current || null, row: it.row === true, reach: it.reach }; }));
  }
  return tab;
}
const uni = (k) => new Array(k).fill(1 / k);
const policies = (tab) => ({
  average: (s, n, h) => tab.get(n.key)[h].average || uni(n.actions.length),                                      // 5.36 average + uniform fallback
  atc: (s, n, h) => { const e = tab.get(n.key)[h]; return e.average || (e.row && e.current) || uni(n.actions.length); },   // averageThenCurrent (uniform fallback)
  current: (s, n, h) => { const e = tab.get(n.key)[h]; return (e.row && e.current) || uni(n.actions.length); },
});

function runState(gameId, def, seed, budget, dir) {
  const spec = specOf(def, seed), specFile = path.join(dir, gameId + '-s' + seed + '.spec.json'), state = path.join(dir, gameId + '-s' + seed + '-d' + budget + '.state');
  fs.writeFileSync(specFile, JSON.stringify(spec));
  const tr = lastJson(mw([specFile, String(budget), String(THREADS), state, '64']));
  const root = readTree(specFile, state, dir), G = buildModel(def, spec, root);
  if (!runState.eq) runState.eq = {};
  if (!runState.eq[gameId]) runState.eq[gameId] = solveEquilibrium(G);
  const EQ = runState.eq[gameId], tab = engineTables(G, specFile, state, dir), pol = policies(tab);
  // equilibrium continuation with opponent vertex v: the hero best-responds (null) below a, the opponent follows vertex v (uniform
  // where that vertex leaves the opponent's information set unreached: counted in refCounters as oppUniform)
  const eqPolV = (hero, v) => (s, n, h) => (s === hero ? null : EQ.vertices[s][v][n.key + '|' + h] || null);
  const brPol = (hero) => (s, n, h) => (s === hero ? null : pol.atc(s, n, h));
  const brOwn = (hero, P) => (s, n, h) => (s === hero ? null : P(s, n, h));   // the hero best-responds to policy P's opponent model
  const out = [], skipped = []; let selfMax = 0;
  for (const X of nodesOf(root)) {
    const rows = tab.get(X.key), cand = [];
    rows.forEach((e, h) => { if (!e.average || !(e.reach > 0)) return; e.average.forEach((f, a) => { if (f < 1e-3 && hasDecisionBelow(X.children[a])) cand.push({ h, a, freq: f }); }); });
    if (!cand.length) continue;
    const hs = [...new Set(cand.map((c) => c.h))], ids = hs.map((h) => spec.hands[X.actor].findIndex((x) => x[0] === G.hands[X.actor][h].id));
    const ev = {};
    for (const [name, p] of [['average', 'average'], ['averageThenCurrent', 'averageThenCurrent'], ['current', 'current']]) {
      try { ev[name] = query('--ev', specFile, state, { path: X.path, hands: ids, method: 'exact', policy: p }, dir); }
      catch (e) { if (!/error 422/.test(e.message)) throw e; ev[name] = { refused: e.message.replace(/^.*error 422: /, '').trim() }; }   // e.g. an opponent reaches X with probability 0 under the current policy
    }
    for (const c of cand) {
      const hi = hs.indexOf(c.h), hr = (name) => (ev[name].hands ? ev[name].hands[hi] : { ev: [], fallbackShare: [], currentShare: [], averageShare: [] });
      const at = (name) => { const v = hr(name).ev[c.a]; return v === undefined ? null : v; };
      const engine = { average: at('average'), averageThenCurrent: at('averageThenCurrent'), current: at('current') }, refused = Object.fromEntries(Object.entries(ev).filter(([, o]) => o.refused).map(([k, o]) => [k, o.refused]));
      if (engine.average === null || engine.averageThenCurrent === null) { skipped.push({ node: X.key, hand: G.hands[X.actor][c.h].id, action: c.a, refused }); continue; }
      const shares = { avgPolicyFallbackShare: hr('average').fallbackShare[c.a], atcFallbackShare: hr('averageThenCurrent').fallbackShare[c.a], atcCurrentShare: hr('averageThenCurrent').currentShare[c.a], atcAverageShare: hr('averageThenCurrent').averageShare[c.a] };
      // self-check: this file's evaluator with the engine's policy tables reproduces the engine's exact EVs
      const jsAvg = actionValue(G, X, c.a, c.h, posterior(G, X, X.actor, c.h, pol.average), pol.average).value;
      const jsAtc = actionValue(G, X, c.a, c.h, posterior(G, X, X.actor, c.h, pol.atc), pol.atc).value;
      selfMax = Math.max(selfMax, Math.abs(jsAvg - engine.average), Math.abs(jsAtc - engine.averageThenCurrent));
      const postT = posterior(G, X, X.actor, c.h, pol.atc);
      const B = actionValue(G, X, c.a, c.h, postT, brPol(X.actor));
      const opp = 1 - X.actor, As = EQ.vertices[opp].map((_, v) => actionValue(G, X, c.a, c.h, postT, eqPolV(X.actor, v)));
      const A = As[0], Avals = As.map((r) => r.value), Arange = [Math.min(...Avals), Math.max(...Avals)];
      // own references (S2 review finding 1): the opponent model (posterior and continuation) of each policy itself
      const own = { B: {}, A: {} };
      for (const [name, P] of [['average', pol.average], ['averageThenCurrent', pol.atc], ['current', pol.current]]) {
        const post = name === 'averageThenCurrent' ? postT : posterior(G, X, X.actor, c.h, P);
        own.B[name] = name === 'averageThenCurrent' ? B.value : actionValue(G, X, c.a, c.h, post, brOwn(X.actor, P)).value;
        const vs = name === 'averageThenCurrent' ? Avals : EQ.vertices[opp].map((_, v) => actionValue(G, X, c.a, c.h, post, eqPolV(X.actor, v)).value);
        own.A[name] = vs.some((v) => v === null) ? null : [Math.min(...vs), Math.max(...vs)];
      }
      out.push({ game: gameId, seed, budget, node: X.key, actor: X.actor, hand: G.hands[X.actor][c.h].id, action: c.a, actionName: X.actions[c.a].name + ' ' + X.actions[c.a].to, averageFrequency: c.freq, exactZero: c.freq === 0,
        engine, refused, shares, refBestResponse: B.value, refEquilibriumContinuation: Arange, refOwnBestResponse: own.B, refOwnEquilibriumContinuation: own.A, refEquilibriumContinuationFirstLp: A.value, equilibriumVertices: Avals.length,
        refCounters: { A: { oppUniform: As.reduce((t, r) => t + r.counters.oppUniform, 0), heroBestResponse: As.reduce((t, r) => t + r.counters.heroBestResponse, 0) }, B: B.counters }, js: { average: jsAvg, averageThenCurrent: jsAtc } });
    }
  }
  fs.rmSync(state, { force: true });
  return { gameId, seed, budget, training: { deals: tr.trainingDeals, rows: tr.rows, wallSeconds: tr.wallSeconds }, instances: out, skippedRefused: skipped, selfCheckMaxAbs: selfMax, equilibrium: { value: EQ.value, seatValues: EQ.seatValues, infosets: EQ.infosets, sequences: EQ.sequences } };
}

// ------------------------------------------------------------------------------------------------ summary
function summarise(runs, pots) {
  const groups = new Map();
  for (const r of runs) for (const x of r.instances) {
    for (const g of [x.game + ' all budgets', x.game + ' ' + x.budget + ' deals']) {
      if (!groups.has(g)) groups.set(g, []); groups.get(g).push(x);
    }
  }
  const stat = (v) => { const a = v.filter((y) => y !== null && Number.isFinite(y)); if (!a.length) return null; const m = a.reduce((p, q) => p + q, 0) / a.length; return { n: a.length, mean: m, max: Math.max(...a), median: a.slice().sort((p, q) => p - q)[Math.floor(a.length / 2)] }; };
  const out = [];
  for (const [g, xs] of groups) {
    const pot = pots[xs[0].game], row = { group: g, pot, instances: xs.length, withCurrent: xs.filter((x) => x.shares.atcCurrentShare > 0).length,
      withFallbackUnderAverage: xs.filter((x) => x.shares.avgPolicyFallbackShare > 0).length, withFallbackUnderAtc: xs.filter((x) => x.shares.atcFallbackShare > 0).length, errors: {},
      exactZeroFrequency: xs.filter((x) => x.exactZero).length, equilibriumRangeWidthPctPot: stat(xs.map((x) => (x.refEquilibriumContinuation[1] - x.refEquilibriumContinuation[0]) / pot * 100)) };
    // reference value of policy p for instance x: the common references (refBestResponse, refEquilibriumContinuation: the
    // averageThenCurrent opponent model) or the policy's own references (refOwn*: object keyed by policy)
    const refOf = (x, ref, p) => (ref.startsWith('refOwn') ? (x[ref] ? x[ref][p] : null) : x[ref]);
    const dist = (v, r) => (Array.isArray(r) ? Math.max(0, r[0] - v, v - r[1]) : Math.abs(v - r));
    const REFS = ['refBestResponse', 'refEquilibriumContinuation', 'refOwnBestResponse', 'refOwnEquilibriumContinuation'];
    for (const sub of ['all', 'atcUsedCurrent']) {
      const ys = sub === 'all' ? xs : xs.filter((x) => x.shares.atcCurrentShare > 0); row.errors[sub] = {};
      for (const ref of REFS) {
        row.errors[sub][ref] = {};
        // distance to the reference value, or to the reference range [lo, hi] (0 inside)
        for (const p of ['average', 'averageThenCurrent', 'current']) row.errors[sub][ref][p] = stat(ys.map((x) => { const r = refOf(x, ref, p); return r === null || r === undefined || x.engine[p] === null ? null : dist(x.engine[p], r) / pot * 100; }));
      }
      // per instance: is averageThenCurrent closer to the reference than average (the 5.36 uniform fallback)? For the own
      // references each policy is measured against its own reference.
      row.errors[sub].atcVsAverage = {};
      for (const ref of REFS) {
        const t = { closer: 0, farther: 0, equal: 0 };
        for (const x of ys) { const ra = refOf(x, ref, 'averageThenCurrent'), rb = refOf(x, ref, 'average'); if (ra == null || rb == null) continue; const da = dist(x.engine.averageThenCurrent, ra), db = dist(x.engine.average, rb); if (Math.abs(da - db) <= 1e-9) t.equal++; else if (da < db) t.closer++; else t.farther++; }
        row.errors[sub].atcVsAverage[ref] = t;
      }
      // how often the two opponent models give different references for the policy average
      const differs = (a, b) => (Array.isArray(a) ? Math.abs(a[0] - b[0]) > 1e-9 || Math.abs(a[1] - b[1]) > 1e-9 : Math.abs(a - b) > 1e-9);
      row.errors[sub].averageOwnReferenceDiffers = { refBestResponse: ys.filter((x) => x.refOwnBestResponse.average != null && differs(x.refBestResponse, x.refOwnBestResponse.average)).length,
        refEquilibriumContinuation: ys.filter((x) => x.refOwnEquilibriumContinuation.average != null && differs(x.refEquilibriumContinuation, x.refOwnEquilibriumContinuation.average)).length, of: ys.length };
    }
    out.push(row);
  }
  return out;
}

function main() {
  const argv = process.argv.slice(2), arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
  MW = arg('--mwcli'); const outDir = arg('--out'); THREADS = Number(arg('--threads', '1'));
  if (!MW || !outDir) { console.error('usage: node offpath-ev-537.cjs --mwcli <abs path> --out <dir> [--budgets ...] [--seeds ...] [--games ...]'); process.exit(2); }
  const budgets = arg('--budgets', '1000,10000,100000').split(',').map(Number), seeds = arg('--seeds', '1,2,3').split(',').map(Number), games = arg('--games', 'akq,ladder').split(',');
  fs.mkdirSync(outDir, { recursive: true }); const work = fs.mkdtempSync(path.join(outDir, 'work-'));
  const build = mw(['--build-id']).trim(), progSha = crypto.createHash('sha256').update(fs.readFileSync(MW)).digest('hex');
  const runs = []; const t0 = Date.now();
  for (const g of games) for (const b of budgets) for (const s of seeds) { const r = runState(g, GAMES[g], s, b, work); runs.push(r); console.log(g, 'budget', b, 'seed', s, 'instances', r.instances.length, 'selfCheckMaxAbs', r.selfCheckMaxAbs); }
  fs.rmSync(work, { recursive: true, force: true });
  const pots = Object.fromEntries(games.map((g) => [g, GAMES[g].pot]));
  const selfMax = Math.max(...runs.map((r) => r.selfCheckMaxAbs));
  const result = { format: 'eightmax-offpath-ev-validation', version: 2, tool: 'validation/5.37/S2/offpath-ev-537.cjs', program: MW, programSha256: progSha, build, threads: THREADS,
    budgets, seeds, games: Object.fromEntries(games.map((g) => [g, GAMES[g]])), seconds: (Date.now() - t0) / 1000,
    selfCheck: { maxAbsDifference: selfMax, tolerance: 1e-9, status: selfMax <= 1e-9 ? 'PASS' : 'FAIL' },
    equilibria: runState.eq ? Object.fromEntries(Object.entries(runState.eq).map(([g, e]) => [g, { value: e.value, seatValues: e.seatValues, infosets: e.infosets, sequences: e.sequences }])) : {},
    summary: summarise(runs, pots), runs, calls: log.length };
  fs.writeFileSync(path.join(outDir, 'offpath-ev-537.json'), JSON.stringify(result, null, 1) + '\n');
  console.log(JSON.stringify({ selfCheck: result.selfCheck, seconds: result.seconds }));
  process.exit(result.selfCheck.status === 'PASS' ? 0 : 1);
}
if (require.main === module) main();
module.exports = { GAMES, specOf, solveEquilibrium, buildModel, subtreeValue, posterior, best7, cmpT };
