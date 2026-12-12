// EightMax 5.19 (Phase 9): the preflop chart model with values from postflop solves, model "pf-5.19-v1".
//
// The chart model (web/lib_deep.js) values a heads-up pot that sees a flop with an estimate. This tool replaces the
// estimate, for the most frequent single-raised and 3-bet pots, by the hand values of actual flop solves
// (web/lib_postflop.js: heads-up vector CFR over exact hands), in rounds:
//
//   round 0   the 5.19 rules (four players may enter; cold calls and cold 4-bets against a 3-bet) with the estimate
//   round r   every pot of the solved set is solved on a set of flops with the two ranges of chart r-1;
//             correction = solved pot share - estimated pot share, per hand class and player;
//             the chart is solved again with value = estimate(current ranges) + correction
//
//   node pf519.js select  <stack> <K> <dir>             the K most frequent raised heads-up pots of the 5.18 chart
//   node pf519.js round   <stack> <dir> <r> [variant]   round r (0, 1, 2, ...); variant "rules518" keeps the 5.18 tree
//   node pf519.js polish  <stack> <dir> <r> [variant]   go on solving the chart of round r with its values until PF519_TOL
//   node pf519.js average <stack> <dir> <r> <r1,r2>     chart r from the mean of the solved values of rounds r1, r2 (no new solve)
//   node pf519.js heldout <stack> <dir> <r>             the pots again on held-out flops with the ranges of chart r
//   node pf519.js flopstudy <stack> <dir> <r> <pot> <N>  how the values of one pot depend on the number of flops (supplement)
//   node pf519.js stats   <stack> <dir>                 the range tables of every chart in <dir>
//   node pf519.js flop    <job.json> <out.json>         one flop solve (run by the commands above)
//   node pf519.js library <out.js> <stack>=<dir>:<round> ...   web/lib_deeplib519.js: round 0 and the given round of each depth
//
// Environment: PF519_JOBS (parallel flop solves, default 4), PF519_TOL (preflop exploitability, bb per hand, default
// 0.0015), PF519_MAXIT (preflop iterations added in a round at most, default 1500), PF519_FLOPS (default 12).
'use strict';
process.env.EXTRA_LIBS = 'lib_wasm.js,lib_postflop.js,lib_flops.js,lib_deep.js,lib_deeplib.js,lib_deeplib6.js';
const EM = require('./loadlib.js');
const fs = require('fs'), path = require('path'), cp = require('child_process');
const NC = 169, MODEL = 'pf-5.19-v1';
const FLOOR = 0.01, REACH_MIN = 0.001, NEAR_BB = 0.5, FLOP_TOL = 0.5, FLOP_MAXIT = 150;
const TB = EM.initPushFoldTables(), pi = TB.pi;
const J = (f) => JSON.parse(fs.readFileSync(f, 'utf8')), W = (f, o) => fs.writeFileSync(f, JSON.stringify(o));
function unrle(DL, s) { let o = ''; for (let i = 0; i < s.length; i++) { if (s[i] === '.') { o += s[i + 1].repeat(DL.alph.indexOf(s[i + 2]) + 4); i += 2; } else o += s[i]; } return o; }
const libOf = (n) => (n === 6 ? EM.DEEP_LIB6 : EM.DEEP_LIB);
const baseCfg = (S, n = 8) => ({ ...libOf(n).base, stack: S });
function chart518(S, n = 8) { const DL = libOf(n), m = EM.DeepTree(baseCfg(S, n)); m.load(unrle(DL, DL.data[S])); m.evaluate(); return m; }
const voluntary = (line) => line.filter(e => e.kind !== 0).map(e => e.x + ':' + e.label).join('|');

// every node of a chart with the reach of every seat and the probability of getting there (pairwise card removal ignored)
function visit(m, fn) {
  const N = m.nodes, n = m.n;
  (function dfs(id, reach, mass) {
    const nd = N[id];
    if (nd.type === 3) return dfs(nd.child, reach, mass);
    fn(nd, reach, mass);
    if (nd.type !== 0) return;
    const x = nd.x, rx = reach[x], nA = nd.acts.length;
    let den = 0; for (let h = 0; h < NC; h++) den += pi[h] * rx[h];
    for (let a = 0; a < nA; a++) {
      const nr = new Float64Array(NC); let s = 0;
      for (let h = 0; h < NC; h++) { nr[h] = rx[h] * nd.avg[a * NC + h]; s += pi[h] * nr[h]; }
      if (!(s > 1e-12)) continue;
      const r2 = reach.slice(); r2[x] = nr; dfs(nd.acts[a].child, r2, mass * s / den, nd, a);
    }
  })(0, Array.from({ length: n }, () => new Float64Array(NC).fill(1)), 1);
}

function select(S, K, dir) {
  const m = chart518(S), rows = []; let tot = 0, hu = 0;
  visit(m, (nd, reach, mass) => {
    if (nd.type !== 2 || nd.allIn) return;
    tot += mass; if (nd.players.length !== 2) return; hu += mass;
    const raises = nd.line.filter(e => e.kind >= 2).length;
    rows.push({ key: voluntary(nd.line), mass, raises, pot: nd.pot, spr: nd.spr, text: nd.line.filter(e => e.kind !== 0).map(e => m.positions[e.x] + ' ' + e.label).join(', ') });
  });
  rows.sort((a, b) => b.mass - a.mass);
  const pots = rows.filter(r => r.raises === 1 || r.raises === 2).slice(0, K);
  const share = (l) => l.reduce((a, r) => a + r.mass, 0) / tot;
  const out = { stack: S, K, chart: '5.18', flopWithoutAllIn: tot, headsUpShare: hu / tot,
    shareOfFlopsByRaises: [0, 1, 2, 3].map(k => share(rows.filter(r => r.raises === k))), solvedShareOfFlops: share(pots),
    solvedShareOfRaisedHeadsUp: share(pots) / share(rows.filter(r => r.raises === 1 || r.raises === 2)),
    pots: pots.map(r => ({ ...r, shareOfFlops: r.mass / tot })), notSolved: rows.filter(r => !pots.includes(r)).slice(0, 12).map(r => ({ text: r.text, raises: r.raises, shareOfFlops: r.mass / tot })) };
  fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'pots.json'), JSON.stringify(out, null, 1));
  console.log(S + ' bb: ' + pots.length + ' pots, ' + (out.solvedShareOfFlops * 100).toFixed(1) + '% of the flops seen without an all-in (' + (out.solvedShareOfRaisedHeadsUp * 100).toFixed(1) + '% of the raised heads-up ones)');
  for (const p of out.pots) console.log('  ' + (p.shareOfFlops * 100).toFixed(2).padStart(5) + '%  ' + p.text);
}

// the flops: a stratified main set and a held-out set that shares no flop with it
function flopSets(F) {
  const key = (f) => f.cards.join(','), main = EM.flopSubset(F), have = new Set(main.map(key));
  const held = EM.flopSubset(F * 2).filter(f => !have.has(key(f))).filter((_, i) => i % 2 === 0).slice(0, Math.max(4, Math.round(F / 3)));
  return { main: main.map(f => ({ cards: f.cards, w: f.w })), held: held.map(f => ({ cards: f.cards, w: f.w })) };
}

// the pots of the solved set in a chart: ranges, estimate, and which hand classes go into the solve
function references(m, pots) {
  m.evaluate();
  const want = new Map(pots.map(p => [p.key, p])), refs = {};
  const near = Array.from({ length: m.n }, () => null);
  (function dfs(id, reach, mass, nearOf) {
    let nd = m.nodes[id]; while (nd.type === 3) nd = m.nodes[nd.child];
    if (nd.type === 2) {
      if (!want.has(nd.key)) return;
      const P = nd.players, est = m.estShare(nd.id, reach), ord = (s) => EM.postflopOrder(s, m.n);
      const [oop, ip] = P.slice().sort((a, b) => ord(a) - ord(b));
      const ref = { key: nd.key, mass, pot: nd.pot, stack: Math.min(nd.behind[oop], nd.behind[ip]), spr: nd.spr, oop, ip, raiser: nd.agg === ip ? 'ip' : nd.agg === oop ? 'oop' : 'limp', seats: {} };
      for (const p of P) {
        const cand = new Uint8Array(NC); let nCand = 0, rangePct = 0;
        for (let h = 0; h < NC; h++) { rangePct += pi[h] * reach[p][h]; if (reach[p][h] >= REACH_MIN || (nearOf[p] && nearOf[p][h])) { cand[h] = 1; nCand++; } }
        ref.seats[p] = { position: m.positions[p], reach: Array.from(reach[p]), est: Array.from(est[p], v => Number.isFinite(v) ? v : null), cand: Array.from(cand), classes: nCand, rangePct: rangePct * 100 };
      }
      refs[nd.key] = ref; return;
    }
    if (nd.type !== 0) return;
    const x = nd.x, rx = reach[x], nA = nd.acts.length;
    for (let a = 0; a < nA; a++) {
      if (nd.acts[a].kind === 0) {   // a fold changes nobody's range who is still in; it only happens with its probability
        let s0 = 0, d0 = 0; for (let h = 0; h < NC; h++) { s0 += pi[h] * rx[h] * nd.avg[a * NC + h]; d0 += pi[h] * rx[h]; }
        dfs(nd.acts[a].child, reach, d0 > 0 ? mass * s0 / d0 : 0, nearOf); continue;
      }
      const nr = new Float64Array(NC), nearX = new Uint8Array(NC); let s = 0, den = 0;
      for (let h = 0; h < NC; h++) {
        nr[h] = rx[h] * nd.avg[a * NC + h]; s += pi[h] * nr[h]; den += pi[h] * rx[h];
        const nm = nd.norm[h]; if (!(nm > 1e-12)) continue;
        let best = -Infinity; for (let b = 0; b < nA; b++) if (nd.VA[b][h] > best) best = nd.VA[b][h];
        // near: within NEAR_BB of the best action here, and near at every earlier action of this seat on the line
        if ((nd.VA[a][h] - best) / nm >= -NEAR_BB && (!nearOf[x] || nearOf[x] === true || nearOf[x][h])) nearX[h] = 1;
      }
      const r2 = reach.slice(); r2[x] = nr; const n2 = nearOf.slice(); n2[x] = nearX;
      dfs(nd.acts[a].child, r2, den > 0 ? mass * s / den : 0, n2);
    }
  })(0, Array.from({ length: m.n }, () => new Float64Array(NC).fill(1)), 1, near);
  for (const p of pots) if (!refs[p.key]) throw new Error('The chart has no pot ' + p.text);
  return refs;
}

// ---------------- one flop ----------------
function flopJob(job) {
  const t0 = Date.now(), ref = job.ref, seats = [ref.oop, ref.ip];
  const rng = (p) => { const s = ref.seats[p], o = new Float32Array(1326); for (let g = 0; g < 1326; g++) { const c = EM.CLS[g]; o[g] = s.cand[c] ? Math.max(FLOOR, s.reach[c]) : 0; } return o; };
  const r = ['33', '75', '75'], c = ['', '75', '75'], cIP = ['33', '75', '75'];
  const bet = [0, 1, 2].map(s => ref.raiser === 'oop' ? [r[s], cIP[s]] : ref.raiser === 'limp' ? [r[s], r[s]] : [c[s], r[s]]);
  const cfg = { board: job.cards, pot: ref.pot, stack: ref.stack, maxBets: 3, reraise: 'allin', forceAllin: 0.2, ranges: [rng(ref.oop), rng(ref.ip)],
    sizes: { bet, raise: [0, 1, 2].map(() => ['a', 'a']), donk: ['', '', ''] }, iso: 1 };
  const g = EM.PostflopGame(EM.postflopEngineCfg(cfg));
  let ex = Infinity;
  while (g.iterations < FLOP_MAXIT) { g.iterate(10); ex = g.exploitability().pct; if (ex <= FLOP_TOL) break; }
  const res = { key: ref.key, cards: job.cards, w: job.w, iterations: g.iterations, exploitabilityPctPot: ex, engine: g.engine, hands: [g.combos[0].length, g.combos[1].length], num: {}, den: {} };
  for (let p = 0; p < 2; p++) {
    const me = seats[p], op = seats[1 - p], G = g.combos[p], GO = g.combos[1 - p], reach = ref.seats[op].reach;
    const ro = new Float64Array(GO.length), cs = new Float64Array(52); let tot = 0;
    for (let i = 0; i < GO.length; i++) { const v = reach[EM.CLS[GO[i]]]; ro[i] = v; tot += v; cs[EM.C1[GO[i]]] += v; cs[EM.C2[GO[i]]] += v; }
    const own = new Map(); GO.forEach((gi, i) => own.set(gi, ro[i]));
    const out = g.evalRoot(p, ro, new Float64Array(G.length)), num = new Float64Array(NC), den = new Float64Array(NC);
    for (let i = 0; i < G.length; i++) { const gi = G[i], c = EM.CLS[gi]; num[c] += out[i]; den[c] += tot - cs[EM.C1[gi]] - cs[EM.C2[gi]] + (own.get(gi) || 0); }
    res.num[me] = Array.from(num); res.den[me] = Array.from(den);
  }
  res.seconds = (Date.now() - t0) / 1000;
  return res;
}

function runPool(jobs, dir) {
  // jobs: [{id, ref, cards, w}] -> results in dir/<id>.json; finished ones are kept
  const N = +process.env.PF519_JOBS || 4, todo = jobs.filter(j => !fs.existsSync(path.join(dir, j.id + '.json')));
  fs.mkdirSync(dir, { recursive: true });
  return new Promise((resolve, reject) => {
    let running = 0, k = 0, failed = null;
    const next = () => {
      if (failed) { if (!running) reject(failed); return; }
      if (k >= todo.length) { if (!running) resolve(jobs.map(j => J(path.join(dir, j.id + '.json')))); return; }
      if (running >= N) return;
      const j = todo[k++], jf = path.join(dir, j.id + '.job'), of = path.join(dir, j.id + '.json');
      W(jf, j); running++;
      cp.execFile(process.execPath, [__filename, 'flop', jf, of + '.tmp'], { maxBuffer: 1 << 24 }, (err, so, se) => {
        running--;
        if (err) failed = new Error('flop solve ' + j.id + ' failed: ' + (se || err.message));
        else { fs.renameSync(of + '.tmp', of); fs.unlinkSync(jf); const r = J(of); console.log('  ' + j.id + ' ' + r.hands.join('x') + ' hands, ' + r.iterations + ' it, ' + r.exploitabilityPctPot.toFixed(3) + '% pot, ' + r.seconds.toFixed(0) + ' s'); }
        next();
      });
      next();
    };
    next();
  });
}

// pot shares of the hand classes from the flop results of one pot (optionally only the flops with index % 2 === half)
function shares(ref, results, half) {
  const o = {};
  for (const p of [ref.oop, ref.ip]) {
    const num = new Float64Array(NC), den = new Float64Array(NC);
    results.forEach((r, i) => { if (half != null && i % 2 !== half) return; for (let h = 0; h < NC; h++) { num[h] += r.w * r.num[p][h]; den[h] += r.w * r.den[p][h]; } });
    o[p] = Array.from(num, (v, h) => den[h] > 1e-9 && ref.seats[p].cand[h] ? 0.5 + v / den[h] / ref.pot : null);
  }
  return o;
}
const wmean = (ref, p, f) => { let s = 0, d = 0; const st = ref.seats[p]; for (let h = 0; h < NC; h++) { const v = f(h); if (v == null || !Number.isFinite(v)) continue; const w = pi[h] * st.reach[h]; s += w * v; d += w; } return d > 0 ? s / d : null; };
const both = (ref, f) => { const a = [ref.oop, ref.ip].map(p => wmean(ref, p, (h) => f(p, h))); return (a[0] + a[1]) / 2; };

function chartFile(dir, r, variant) { return path.join(dir, 'chart-' + (variant ? variant + '-' : '') + r); }
function modelCfg(S, variant) { return { ...baseCfg(S), model: MODEL, ...(variant === 'rules518' ? { maxIn: 3, cold: false } : {}) }; }
function loadChart(S, dir, r, variant, withState) {
  const j = J(chartFile(dir, r, variant) + '.json'), m = EM.DeepTree({ ...modelCfg(S, variant), solved: j.solved });
  if (withState) { const b = fs.readFileSync(chartFile(dir, r, variant) + '.state'); m.restore(new Float64Array(b.buffer, b.byteOffset, b.length / 8)); }
  else m.load(j.pack);
  return { m, j };
}
function solveChart(m, S, dir, r, variant, solved, info) {
  const tol = +process.env.PF519_TOL || 0.0015, maxAdd = +process.env.PF519_MAXIT || 1500, t0 = Date.now(), start = m.iterations;
  let ex = Infinity;
  while (m.iterations - start < maxAdd) { m.iterate(25); ex = m.exploitability(); if (m.iterations % 100 === 0) console.log('  preflop ' + m.iterations + ' it, ' + ex.toFixed(5) + ' bb, ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s'); if (ex < tol) break; }
  const pack = m.pack(), q = EM.DeepTree({ ...modelCfg(S, variant), solved }); q.load(pack);
  const out = { release: '5.19', model: MODEL, stack: S, variant: variant || null, round: r, cfg: modelCfg(S, variant), solved, iterations: m.iterations, added: m.iterations - start,
    exploitability: ex, exploitabilityPacked: q.exploitability(), seconds: (Date.now() - t0) / 1000, nodes: m.nodes.length, decisions: m.decisions, pack, ...info };
  W(chartFile(dir, r, variant) + '.json', out);
  const st = m.dump(); fs.writeFileSync(chartFile(dir, r, variant) + '.state', Buffer.from(st.buffer, st.byteOffset, st.byteLength));
  console.log(S + ' bb round ' + r + (variant ? ' (' + variant + ')' : '') + ': ' + out.iterations + ' iterations, exploitability ' + ex.toFixed(5) + ' bb (packed ' + out.exploitabilityPacked.toFixed(5) + '), ' + out.seconds.toFixed(0) + ' s');
  return out;
}

async function solvePots(S, dir, tag, m, flops) {
  const pots = J(path.join(dir, 'pots.json')).pots, refs = references(m, pots), jobs = [];
  pots.forEach((p, pi_) => flops.forEach((f, fi) => jobs.push({ id: 'p' + String(pi_).padStart(2, '0') + '-f' + String(fi).padStart(2, '0'), ref: refs[p.key], cards: f.cards, w: f.w })));
  const res = await runPool(jobs, path.join(dir, 'flops-' + tag));
  return pots.map((p, i) => ({ pot: p, ref: refs[p.key], results: res.filter(r => r.key === p.key) }));
}

async function round(S, dir, r, variant) {
  const F = +process.env.PF519_FLOPS || 12;
  if (r === 0) {
    const m = EM.DeepTree(modelCfg(S, variant));
    return solveChart(m, S, dir, 0, variant, {}, { pots: [] });
  }
  // the ranges come from the previous chart of the 5.19 rules (also for the variant, which only shows what the values do alone)
  const prev = loadChart(S, dir, r - 1, null, false);
  const solvedPots = await solvePots(S, dir, 'r' + r, prev.m, flopSets(F).main);
  const solved = {}, report = [];
  for (const { pot, ref, results } of solvedPots) {
    const u = shares(ref, results), ue = shares(ref, results, 0), uo = shares(ref, results, 1), c = {};
    for (const p of [ref.oop, ref.ip]) c[p] = u[p].map((v, h) => (v == null || ref.seats[p].est[h] == null ? 0 : Math.round((v - ref.seats[p].est[h]) * 1e4) / 1e4));   // four decimals: what the library stores
    solved[ref.key] = c;
    const size = both(ref, (p, h) => (u[p][h] == null || ref.seats[p].est[h] == null ? null : Math.abs(u[p][h] - ref.seats[p].est[h])));
    const noise = both(ref, (p, h) => (ue[p][h] == null || uo[p][h] == null ? null : Math.abs(ue[p][h] - uo[p][h]) / 2));
    const meanShare = [ref.oop, ref.ip].map(p => ({ seat: p, position: ref.seats[p].position, solved: wmean(ref, p, h => u[p][h]), estimate: wmean(ref, p, h => (u[p][h] == null ? null : ref.seats[p].est[h])), classes: ref.seats[p].classes, rangePct: ref.seats[p].rangePct }));
    report.push({ key: ref.key, text: pot.text, pot: ref.pot, stack: ref.stack, raiser: ref.raiser, shareOfFlopsNow: ref.mass, size, noise, resolved: size > 2 * noise, meanShare, shares: u, estimate: { [ref.oop]: ref.seats[ref.oop].est, [ref.ip]: ref.seats[ref.ip].est }, reach: { [ref.oop]: ref.seats[ref.oop].reach, [ref.ip]: ref.seats[ref.ip].reach },
      flops: results.map(x => ({ cards: x.cards.map(EM.cardStr).join(''), w: x.w, iterations: x.iterations, exploitabilityPctPot: x.exploitabilityPctPot, seconds: x.seconds, hands: x.hands })) });
    console.log('  ' + pot.text + ': correction ' + (size * 100).toFixed(2) + ' points of the pot, flop noise ' + (noise * 100).toFixed(2) + (size > 2 * noise ? '  RESOLVED' : '  not resolved'));
  }
  // amendment 1: every round starts from zero regrets; amendment 2: PF519_AVERAGE=1,2 uses the mean of this round's values and those rounds'
  const avg = !variant && process.env.PF519_AVERAGE ? process.env.PF519_AVERAGE.split(',').map(Number) : null;
  const used = avg ? meanTables([...avg.map(q => rawOf(dir, q)), solved]) : solved;
  const m = EM.DeepTree({ ...modelCfg(S, variant), solved: used });
  return solveChart(m, S, dir, r, variant, used, { pots: report, ...(avg ? { rawSolved: solved, averageOfRounds: [...avg, r] } : {}) });
}

// more preflop iterations for a finished round, with the same solved values (a round stops after PF519_MAXIT iterations)
function polish(S, dir, r, variant) {
  const { m, j } = loadChart(S, dir, r, variant, true);
  return solveChart(m, S, dir, r, variant, j.solved, { pots: j.pots, polished: (j.polished || 0) + 1 });
}
// the chart of round r solved again from the start with the same solved values (amendment 1: a solve that goes on
// from the regrets of the previous round's values converges slowly)
function fresh(S, dir, r, variant) {
  const j = J(chartFile(dir, r, variant) + '.json'), m = EM.DeepTree({ ...modelCfg(S, variant), solved: j.solved });
  return solveChart(m, S, dir, r, variant, j.solved, { pots: j.pots, fresh: true });
}
// amendment 2: the mean of the solved values of several rounds (the rounds alone swing back and forth)
function meanTables(tables) {
  const out = {};
  for (const k of Object.keys(tables[0])) { out[k] = {}; for (const p of Object.keys(tables[0][k])) out[k][p] = tables[0][k][p].map((_, h) => Math.round(tables.reduce((a, t) => a + t[k][p][h], 0) / tables.length * 1e4) / 1e4); }
  return out;
}
const rawOf = (dir, r) => { const j = J(chartFile(dir, r) + '.json'); return j.rawSolved || j.solved; };
function average(S, dir, r, list) {
  const solved = meanTables(list.map(q => rawOf(dir, q))), m = EM.DeepTree({ ...modelCfg(S), solved });
  return solveChart(m, S, dir, r, null, solved, { pots: [], averageOfRounds: list });
}
async function heldout(S, dir, r) {
  const F = +process.env.PF519_FLOPS || 12, { m, j } = loadChart(S, dir, r, null, false);
  const res = await solvePots(S, dir, 'held-r' + r, m, flopSets(F).held), out = [];
  for (const { pot, ref, results } of res) {
    const u = shares(ref, results), used = j.solved[ref.key];
    const errEst = both(ref, (p, h) => (u[p][h] == null || ref.seats[p].est[h] == null ? null : Math.abs(u[p][h] - ref.seats[p].est[h])));
    const errUsed = both(ref, (p, h) => (u[p][h] == null || ref.seats[p].est[h] == null ? null : Math.abs(u[p][h] - (ref.seats[p].est[h] + used[p][h]))));
    out.push({ key: ref.key, text: pot.text, errorOfEstimate: errEst, errorOfSolvedValues: errUsed, solvedBetter: errUsed < errEst, flops: results.map(x => ({ cards: x.cards.map(EM.cardStr).join(''), w: x.w, iterations: x.iterations, exploitabilityPctPot: x.exploitabilityPctPot, seconds: x.seconds })) });
    console.log('  ' + pot.text + ': error of the estimate ' + (errEst * 100).toFixed(2) + ', of the values used ' + (errUsed * 100).toFixed(2) + ' points of the pot' + (errUsed < errEst ? '  SOLVED BETTER' : '  estimate better'));
  }
  const better = out.filter(o => o.solvedBetter).length;
  W(path.join(dir, 'heldout-' + r + '.json'), { stack: S, round: r, flops: flopSets(F).held.length, pots: out, solvedBetter: better, of: out.length, holds: better >= 0.8 * out.length });
  console.log(S + ' bb held out: solved better on ' + better + ' of ' + out.length + ' pots -> ' + (better >= 0.8 * out.length ? 'HOLDS' : 'UNRESOLVED'));
}

// Supplement (amendment 3): how many flops does a pot need? One pot of chart r on N stratified flops. The flops at odd
// positions are the reference B; from the even positions sets A of k flops, spread evenly. For each k: the mean distance
// between the values on A and on B, beside the distance between the estimate and B (reach-weighted, pot shares).
async function flopStudy(S, dir, r, potIndex, N) {
  const { m } = loadChart(S, dir, r, null, false), pot = J(path.join(dir, 'pots.json')).pots[potIndex], ref = references(m, [pot])[pot.key];
  const flops = EM.flopSubset(N).map(f => ({ cards: f.cards, w: f.w })), jobs = flops.map((f, i) => ({ id: 'q' + potIndex + '-f' + String(i).padStart(3, '0'), ref, cards: f.cards, w: f.w }));
  const res = await runPool(jobs, path.join(dir, 'flops-study-r' + r)), B = res.filter((_, i) => i % 2 === 1), E_ = res.filter((_, i) => i % 2 === 0);
  const uB = shares(ref, B), dist = (u) => both(ref, (p, h) => (u[p][h] == null || uB[p][h] == null ? null : Math.abs(u[p][h] - uB[p][h])));
  const est = { [ref.oop]: ref.seats[ref.oop].est, [ref.ip]: ref.seats[ref.ip].est }, rows = [];
  for (const k of [2, 4, 8, 12, 16, 24, 32, 48].filter(k => k <= E_.length)) {
    const sets = []; for (let o = 0; o + k <= E_.length && sets.length < 6; o += Math.max(1, Math.floor((E_.length - k) / 5)) || 1) sets.push(E_.filter((_, i) => i >= o && i < o + k));
    const spread = Array.from({ length: k }, (_, i) => E_[Math.floor(i * E_.length / k)]), d = [dist(shares(ref, spread)), ...sets.map(x => dist(shares(ref, x)))];
    rows.push({ flops: k, spread: d[0], blocks: d.slice(1), mean: d.reduce((a, b) => a + b, 0) / d.length });
  }
  const out = { stack: S, round: r, pot: pot.text, flops: N, referenceFlops: B.length, estimateAgainstReference: dist(est), rows, solves: res.map(x => ({ cards: x.cards.map(EM.cardStr).join(''), w: x.w, iterations: x.iterations, exploitabilityPctPot: x.exploitabilityPctPot, seconds: x.seconds })) };
  W(path.join(dir, 'flopstudy-' + potIndex + '.json'), out);
  console.log(S + ' bb, ' + pot.text + ': the estimate against ' + B.length + ' reference flops: ' + (out.estimateAgainstReference * 100).toFixed(2) + ' points of the pot');
  for (const x of rows) console.log('  ' + String(x.flops).padStart(3) + ' flops against the reference: ' + (x.spread * 100).toFixed(2) + ' (spread evenly), blocks ' + x.blocks.map(v => (v * 100).toFixed(1)).join(' ') + (x.spread < out.estimateAgainstReference ? '   nearer than the estimate' : ''));
}

// ---------------- the range tables ----------------
function chartStats(m) {
  const n = m.n, P = m.positions, z = () => new Float64Array(n);
  const first = { faced: z(), raise: z(), jam: z(), limp: z() }, open = { faced: z(), call: z(), raise: z() }, cold = { faced: z(), call: z(), raise: z() };
  const flop = { total: 0, byPlayers: [0, 0, 0, 0, 0], allIn: 0 };
  visit(m, (nd, reach, mass) => {
    if (nd.type === 2) { if (nd.allIn) flop.allIn += mass; else { flop.total += mass; flop.byPlayers[nd.players.length] += mass; } return; }
    if (nd.type !== 0) return;
    const x = nd.x, rx = reach[x], nA = nd.acts.length, pr = new Float64Array(nA); let den = 0;
    for (let h = 0; h < NC; h++) { const w = pi[h] * rx[h]; den += w; for (let a = 0; a < nA; a++) pr[a] += w * nd.avg[a * NC + h]; }
    const isVol = nd.vol.includes(x), add = (T, f) => { T.faced[x] += mass; nd.acts.forEach((a, i) => { const k = f(a); if (k) T[k][x] += mass * pr[i] / den; }); };
    if (nd.lvl === 0 && nd.vol.length === 0) add(first, a => (a.kind === 2 ? 'raise' : a.kind === 3 ? 'jam' : a.kind === 1 ? 'limp' : null));
    else if (nd.lvl === 1 && !isVol) add(open, a => (a.kind === 1 ? 'call' : a.kind >= 2 ? 'raise' : null));
    else if (nd.lvl === 2 && !isVol) add(cold, a => (a.kind === 1 ? 'call' : a.kind >= 2 ? 'raise' : null));
  });
  const pct = (T, k) => Array.from(T[k], (v, x) => (T.faced[x] > 0 ? v / T.faced[x] * 100 : null));
  return { positions: P, firstIn: { raise: pct(first, 'raise'), allIn: pct(first, 'jam'), limp: pct(first, 'limp') }, facingAnOpen: { call: pct(open, 'call'), threeBet: pct(open, 'raise'), howOften: Array.from(open.faced) },
    notEnteredFacingA3Bet: { call: pct(cold, 'call'), fourBet: pct(cold, 'raise'), howOften: Array.from(cold.faced) },
    flops: { withoutAllIn: flop.total, headsUp: flop.byPlayers[2] / flop.total * 100, threeWay: flop.byPlayers[3] / flop.total * 100, fourWay: flop.byPlayers[4] / flop.total * 100, allInBeforeTheFlop: flop.allIn } };
}
// the numbers rule S4 compares between two rounds
function s4vector(st) { const v = []; for (const k of ['raise', 'allIn', 'limp']) v.push(...st.firstIn[k]); v.push(...st.facingAnOpen.call, ...st.facingAnOpen.threeBet); return v.map(x => (x == null ? 0 : x)); }
function stats(S, dir) {
  const out = { stack: S, charts: {} };
  out.charts['5.18'] = chartStats(chart518(S));
  for (const f of fs.readdirSync(dir).filter(f => /^chart-.*\.json$/.test(f)).sort()) {
    const j = J(path.join(dir, f)), m = EM.DeepTree({ ...j.cfg, solved: j.solved }); m.load(j.pack);
    out.charts[f.replace(/^chart-|\.json$/g, '')] = { ...chartStats(m), iterations: j.iterations, exploitability: j.exploitabilityPacked, solvedPots: Object.keys(j.solved).length };
  }
  const rounds = Object.keys(out.charts).filter(k => /^\d+$/.test(k)).map(Number).sort((a, b) => a - b); out.rounds = [];
  for (let i = 1; i < rounds.length; i++) { const a = s4vector(out.charts[rounds[i - 1]]), b = s4vector(out.charts[rounds[i]]); const d = Math.max(...a.map((v, k) => Math.abs(v - b[k]))); out.rounds.push({ from: rounds[i - 1], to: rounds[i], largestMove: d, converged: d < 1.0 }); }
  fs.writeFileSync(path.join(dir, 'stats.json'), JSON.stringify(out, null, 1));
  const f1 = (v) => (v == null ? '    -' : v.toFixed(1).padStart(5));
  for (const [k, c] of Object.entries(out.charts)) {
    console.log('chart ' + k + (c.exploitability != null ? '  (exploitability ' + c.exploitability.toFixed(4) + ' bb, ' + c.solvedPots + ' solved pots)' : ''));
    console.log('  position      ' + c.positions.map(p => p.padStart(6)).join(''));
    console.log('  first in raise' + c.firstIn.raise.map(v => ' ' + f1(v)).join('')); console.log('  first in limp ' + c.firstIn.limp.map(v => ' ' + f1(v)).join('')); console.log('  first in jam  ' + c.firstIn.allIn.map(v => ' ' + f1(v)).join(''));
    console.log('  vs open: call ' + c.facingAnOpen.call.map(v => ' ' + f1(v)).join('')); console.log('  vs open: 3-bet' + c.facingAnOpen.threeBet.map(v => ' ' + f1(v)).join(''));
    console.log('  cold vs 3-bet: call' + c.notEnteredFacingA3Bet.call.map(v => ' ' + f1(v)).join('') + '   4-bet' + c.notEnteredFacingA3Bet.fourBet.map(v => ' ' + f1(v)).join(''));
    console.log('  flops: heads-up ' + c.flops.headsUp.toFixed(1) + '%, three-way ' + c.flops.threeWay.toFixed(1) + '%, four-way ' + c.flops.fourWay.toFixed(2) + '%; P(flop without all-in) ' + c.flops.withoutAllIn.toFixed(4));
  }
  for (const r of out.rounds) console.log('round ' + r.from + ' -> ' + r.to + ': largest move ' + r.largestMove.toFixed(2) + ' points' + (r.converged ? '  CONVERGED' : ''));
}

// ---------------- the library file web/lib_deeplib519.js ----------------
// node pf519.js library <out.js> <stack>=<dir>:<round>[:first] ...
function rle(alph, s) { let o = ''; for (let i = 0; i < s.length;) { let j = i; while (j < s.length && s[j] === s[i] && j - i < 67) j++; const run = j - i; o += run >= 4 ? '.' + s[i] + alph[run - 4] : s.slice(i, j); i = j; } return o; }
function library(outFile, specs) {
  // per depth two charts of the model: "rules" (round 0: the 5.19 rules with the estimate) and "solved" (the last round)
  const DL = EM.DEEP_LIB, charts = {}, depths = [];
  for (const sp of specs) {
    const [S, rest] = sp.split('='), [dir, r] = rest.split(':'), j = J(chartFile(dir, +r) + '.json'), j0 = J(chartFile(dir, 0) + '.json'), sel = J(path.join(dir, 'pots.json'));
    const held = J(path.join(dir, 'heldout-' + r + '.json')), st = J(path.join(dir, 'stats.json')), last = st.rounds.find(x => x.to === +r), planned = st.rounds.filter(x => x.to <= 2);
    const pots = sel.pots.map(p => p.text), now = references(loadChart(+S, dir, +r, null, false).m, sel.pots);
    depths.push(+S);
    charts[S] = { rules: { data: rle(DL.alph, j0.pack), meta: { it: j0.iterations, ex: +j0.exploitabilityPacked.toFixed(5) } },
      solved: { solved: j.solved, data: rle(DL.alph, j.pack), meta: { round: +r, it: j.iterations, ex: +j.exploitabilityPacked.toFixed(5), pots,
        solvedShareOfFlops: +(Object.values(now).reduce((a, x) => a + x.mass, 0) / st.charts[String(r)].flops.withoutAllIn).toFixed(4), flops: (+process.env.PF519_FLOPS || 12),
        plannedRoundsConverged: planned.every(x => x.converged), plannedLargestMoves: planned.map(x => +x.largestMove.toFixed(2)),
        converged: last.converged, largestMove: +last.largestMove.toFixed(2), heldOut: { better: held.solvedBetter, of: held.of, holds: held.holds }, first: !!(held.holds && last.converged) } } };
  }
  depths.sort((a, b) => a - b);
  const js = "(function (EM) {\n'use strict';\n// Preflop chart model " + MODEL + " (5.19), 8-max, 0.1bb ante per dealt seat: up to four players in a pot, cold calls and\n// cold 4-bets against a 3-bet. Per depth: \"rules\" values every pot with the estimate of 5.18; \"solved\" adds the hand values of\n// flop solves for the listed heads-up pots (tools/pf519.js) and says how its checks came out.\nEM.DEEP_LIB519 = " +
    JSON.stringify({ model: MODEL, alph: DL.alph, depths, base: { ...DL.base, model: MODEL }, charts }) + ";\n})(globalThis.EM || (globalThis.EM = {}));\n";
  fs.writeFileSync(outFile, js); console.log('wrote ' + outFile + ', ' + js.length + ' bytes, depths ' + depths.join(', '));
}

module.exports = { MODEL, chart518, chartStats, visit, references, flopSets, shares, voluntary, modelCfg, FLOOR, REACH_MIN, NEAR_BB, FLOP_TOL, FLOP_MAXIT };
if (require.main === module) {
  const [cmd, a, b, c, d] = process.argv.slice(2);
  const done = (p) => Promise.resolve(p).catch(e => { console.error(e.stack || String(e)); process.exit(1); });
  if (cmd === 'select') select(+a, +b, c);
  else if (cmd === 'round') done(round(+a, b, +c, d));
  else if (cmd === 'heldout') done(heldout(+a, b, +c));
  else if (cmd === 'stats') stats(+a, b);
  else if (cmd === 'flopstudy') done(flopStudy(+a, b, +c, +d, +process.argv[7]));
  else if (cmd === 'average') average(+a, b, +c, d.split(',').map(Number));
  else if (cmd === 'fresh') fresh(+a, b, +c, d);
  else if (cmd === 'polish') polish(+a, b, +c, d);
  else if (cmd === 'flop') W(b, flopJob(J(a)));
  else if (cmd === 'library') library(a, process.argv.slice(4));
  else { console.error('usage: node pf519.js select|round|heldout|stats|flop ... (see the head of this file)'); process.exit(2); }
}
