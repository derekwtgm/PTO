// EightMax 5.27 (plan-5.27.json): the cash measurements of items 11 and 13 from the flop studies of tools/pf520.js,
// and the cost of "nobody limps a straddled pot" (item 13 b).
//
//   node pf527.js growth <dir> <out.json>
//        item 11: every flop study <dir>/<pot>/flopstudy-*.json (pot = ref100, threeBet, limped, eightSeats, depth150,
//        depth250, straddle): g = E[R] / (rate P) flop-weighted (tools/pf520.js growthOfStudy), its 95% interval by the
//        cluster bootstrap (flops with the same three ranks are one cluster; 4,000 resamples, seed 5270011), rule R11
//        against the table value 2.4, and the paired ratio g / g_ref100 on the same flops with its interval.
//   node pf527.js straddle <dir> <out.json>
//        item 13 (a): a1 of 5.20 C5(a) (the estimate's realization against the solved shares) for the straddled pot and
//        the reference pot ref100 on the same 16 flops, D = a1(straddle) - a1(ref100), its interval by the same cluster
//        bootstrap (seed 5270031, a1 computed on each resample), and rule R13a.
//   node pf527.js limpcost <out dir> <seats>
//        item 13 (b): S0 (cash-5.20-v1) and S1 (cash-5.27-sl-v1), 100 bb, rake 5% capped at 3 bb, growth 2.4, straddle,
//        each solved with the library's stop rule (tools/gen_deep520.js solveChart: packed exploitability <= 0.002 bb);
//        S0's packed strategy placed in S1's tree (shared nodes take S0's frequencies, with Limp at 0; the nodes after a
//        limp keep S1's), and cost = exploitability of that profile in S1's tree - S0's exploitability in its own tree
//        (bb a hand). Rule R13b. Writes <out dir>/limpcost-<seats>.json and the two charts.
//   item 12 (the fitting method fit-5.26-v1 of tools/pf526.js at cash depth; benchmark 'BTN Raise 2.5, BB Call' of the
//   5.20 C5 chart chart6-100-g1.json, rake 5% capped at 3 bb; target u / (1 - E[R]/P) per flop):
//   node pf527.js cashrefs  <dir> <chart.json> [key]          the reference ranges (refs.json; the C5 tree, the chart's rake)
//   node pf527.js cashcheck <dir>                              rule P0 (tools/pf526.js check): the family at the 5.18
//                                                              parameters = the cash chart's estimate share, to 1e-9
//   node pf527.js cashsolve <dir> <flops.json> <set,set> [jobs] [first n]  flop solves (resumable, at most 6 at a time;
//                                                              tools/pf520.js flopJob: the C5 tree, the 5.20 stop rule)
//   node pf527.js cashfit   <dir> <flops.json> <set>           fit one flop set (fit-<set>.json)
//   node pf527.js cashcompare <dir> <flops.json>               rule R12_1 on the held-out set H (compare.json)
//   node pf527.js rungs <out.json> <calibration.json|-> <dir> [dir ...]   item 14: gate G14, rules R14_1, R14_2, R14_3
// Every rule is the one written in plan-5.27.json before the measurement.
'use strict';
process.env.EXTRA_LIBS = 'lib_wasm.js,lib_postflop.js,lib_flops.js,lib_deep.js,lib_deeplib.js,lib_deeplib6.js';
const EM = require('./loadlib.js');
const fs = require('fs'), path = require('path');
const pf = require('./pf519.js'), p520 = require('./pf520.js'), gd = require('./gen_deep520.js');
const NC = 169, pi = EM.initPushFoldTables().pi;
const J = (f) => JSON.parse(fs.readFileSync(f, 'utf8')), W = (f, o) => fs.writeFileSync(f, JSON.stringify(o, null, 1));
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const POTS = ['ref100', 'threeBet', 'limped', 'eightSeats', 'depth150', 'depth250', 'straddle'];
const TABLE = 2.4, BAND = [2.2, 2.6];

function study(dir, pot) {
  const d = path.join(dir, pot); if (!fs.existsSync(d)) return null;
  const f = fs.readdirSync(d).filter(x => /^flopstudy-.*\.json$/.test(x));
  if (f.length === 0) return null;   // not finished yet
  if (f.length !== 1) throw new Error(d + ' must hold one flop study (' + f.length + ')');
  return J(path.join(d, f[0]));
}
// the clusters of the flops: same three ranks
const ranksOf = (cards) => cards.slice(0, 3).map(c => '23456789TJQKA'[c >> 2]).sort().join('');
function clusters(s) { const m = new Map(); s.solves.forEach((x, i) => { const k = ranksOf(s.results[i].cards); if (!m.has(k)) m.set(k, []); m.get(k).push(i); }); return Array.from(m.values()); }
function sameFlops(a, b) { return a.solves.length === b.solves.length && a.solves.every((x, i) => x.cards === b.solves[i].cards && x.w === b.solves[i].w); }
const gOf = (s, idx) => { let n = 0, d = 0; for (const i of idx) { n += s.solves[i].w * s.solves[i].ER; d += s.solves[i].w; } return n / d / (s.rake.rate * s.potBB); };
function bootstrap(cl, B, seed, stat) {
  const rnd = mulberry32(seed), v = [];
  for (let b = 0; b < B; b++) { const idx = []; for (let k = 0; k < cl.length; k++) idx.push(...cl[Math.floor(rnd() * cl.length)]); v.push(stat(idx)); }
  v.sort((x, y) => x - y); return [v[Math.floor(0.025 * B)], v[Math.ceil(0.975 * B) - 1]];
}
const r3 = (x) => Math.round(x * 1000) / 1000;

function growth(dir, out) {
  const ref = study(dir, 'ref100'); if (!ref) throw new Error('the reference study ref100 is missing');
  const cl = clusters(ref), res = { plan: 'plan-5.27.json item11_growth', table: TABLE, band: BAND, resamples: 4000, seed: 5270011, clusters: cl.map(c => c.map(i => ref.solves[i].cards)), pots: {} };
  for (const pot of POTS) {
    const s = study(dir, pot); if (!s) { res.pots[pot] = null; continue; }
    if (!sameFlops(s, ref)) throw new Error(pot + ': not the flops of ref100');
    if (!s.raked || !s.rake) throw new Error(pot + ': not raked');
    const all = s.solves.map((_, i) => i), g = gOf(s, all), iv = bootstrap(cl, 4000, 5270011, (idx) => gOf(s, idx));
    const ratio = g / gOf(ref, all), riv = bootstrap(cl, 4000, 5270012, (idx) => gOf(s, idx) / gOf(ref, idx));
    const verdict = iv[0] >= BAND[0] && iv[1] <= BAND[1] ? 'CONSISTENT' : iv[1] < BAND[0] || iv[0] > BAND[1] ? 'DIFFERS' : 'UNRESOLVED';
    const modelR = Math.min(s.rake.cap != null ? s.rake.cap : Infinity, s.rake.rate * s.potBB * TABLE);
    res.pots[pot] = { seats: s.n, stack: s.stack, pot: s.pot, potBB: s.potBB, stackBB: s.stackBB, raiser: s.raiser, ER: s.ER, g, interval: iv, verdict: pot === 'ref100' || pot === 'straddle' ? verdict + ' (descriptive: ' + (pot === 'ref100' ? 'the 5.20 reference' : 'item 13, no rule') + ')' : verdict,
      ratioToRef100: ratio, ratioInterval: riv, chartRakeWithTable: modelR, capBindsInTheChartModel: s.rake.cap != null && s.rake.rate * s.potBB * TABLE > s.rake.cap,
      stoppedAtMax: s.stoppedAtMax, iterations: [Math.min(...s.solves.map(x => x.iterations)), Math.max(...s.solves.map(x => x.iterations))],
      flops: s.solves.map(x => ({ cards: x.cards, w: x.w, ER: x.ER, g: x.ER / (s.rake.rate * s.potBB), iterations: x.iterations, pct: x.exploitabilityPctPot, seconds: x.seconds })) };
    console.log(pot.padEnd(10) + ' ' + (s.n + ' seats ' + s.stack + ' bb, ' + s.pot).padEnd(48) + ' g ' + g.toFixed(3) + ' [' + iv.map(x => x.toFixed(3)).join(', ') + ']  ' + res.pots[pot].verdict + '   g/g_ref ' + ratio.toFixed(3) + ' [' + riv.map(x => x.toFixed(3)).join(', ') + ']');
  }
  W(out, res); return res;
}

// a1 of 5.20 C5(a) on a list of flop indices (duplicates allowed)
function a1Of(s, idx) {
  const ref = s.ref, P = s.potBB;
  let n = 0, d = 0; for (const i of idx) { n += s.solves[i].w * s.solves[i].ER; d += s.solves[i].w; }
  const ER = n / d, u = pf.shares(ref, idx.map(i => s.results[i]));
  const mean = (f) => { const a = [ref.oop, ref.ip].map(p => { let num = 0, den = 0; for (let h = 0; h < NC; h++) { const v = f(p, h); if (v == null || !Number.isFinite(v)) continue; const w = pi[h] * ref.seats[p].reach[h]; num += w * v; den += w; } return den > 0 ? num / den : null; }); return (a[0] + a[1]) / 2; };
  return mean((p, h) => (u[p][h] == null || ref.seats[p].est[h] == null ? null : Math.abs(u[p][h] / (1 - ER / P) - ref.seats[p].est[h])));
}
function straddle(dir, out) {
  const ref = study(dir, 'ref100'), st = study(dir, 'straddle');
  if (!ref || !st) throw new Error('ref100 and straddle are needed');
  if (!sameFlops(st, ref)) throw new Error('not the same flops');
  const cl = clusters(ref), all = ref.solves.map((_, i) => i);
  const aS = a1Of(st, all), aR = a1Of(ref, all), D = aS - aR, iv = bootstrap(cl, 4000, 5270031, (idx) => a1Of(st, idx) - a1Of(ref, idx));
  const pt = (x) => x * 100, ivp = iv.map(pt);
  const verdict = ivp[0] > 1 ? 'WORSE' : ivp[1] <= 1 ? 'NOT WORSE' : 'UNRESOLVED';
  // the check against tools/pf520.js distances: a1 on all flops is its a1
  const res = { plan: 'plan-5.27.json item13_straddle a_against_a_solve', unit: 'points of the flop pot', straddlePot: st.pot, straddleChart: st.chart, a1Straddle: pt(aS), a1Ref100: pt(aR), D: pt(D), interval: ivp, resamples: 4000, seed: 5270031, verdict,
    straddleG: gOf(st, all), straddleER: st.ER, potBB: st.potBB, stackBB: st.stackBB };
  W(out, res);
  console.log('a1 straddled ' + pt(aS).toFixed(2) + ' points, ref100 ' + pt(aR).toFixed(2) + ', D ' + pt(D).toFixed(2) + ' [' + ivp.map(x => x.toFixed(2)).join(', ') + ']: ' + verdict);
  return res;
}

// ---------------- item 13 (b) ----------------
const lineText = (m, line) => line.map(e => m.positions[e.x] + ' ' + e.label).join(', ');
function limpcost(outDir, n) {
  fs.mkdirSync(outDir, { recursive: true });
  const base = { n, stack: 100, rake: { rate: 0.05, cap: 3, growth: 2.4 }, straddle: true };
  const solved = (name, cfg) => {
    const f = path.join(outDir, name + '.json');
    if (fs.existsSync(f)) { const c = J(f); if (JSON.stringify(c.cfg) === JSON.stringify(cfg)) return c; }
    const c = gd.solveChart(cfg, {}); c.model = cfg.model; W(f, c); return c;
  };
  const c0 = solved('S0-' + n, { ...base, model: 'cash-5.20-v1' }), c1 = solved('S1-' + n, { ...base, model: 'cash-5.27-sl-v1' });
  const m0 = EM.DeepTree(c0.cfg); m0.load(c0.pack); const e0 = m0.exploitability();
  const m1 = EM.DeepTree(c1.cfg); m1.load(c1.pack); const e1 = m1.exploitability();
  // S0's nodes by their line
  const byLine = new Map(); for (const d of m0.nodes) if (d.type === 0) byLine.set(lineText(m0, d.line), d);
  const mx = EM.DeepTree(c1.cfg); mx.load(c1.pack);
  let shared = 0, onlyS1 = 0;
  for (const d of mx.nodes) {
    if (d.type !== 0) continue;
    const d0 = byLine.get(lineText(mx, d.line));
    if (!d0) { onlyS1++; continue; }
    shared++;
    const nA = d.acts.length, q = new Float64Array(nA * NC);
    for (let a = 0; a < nA; a++) {
      if (d.acts[a].label === 'Limp') continue;
      const a0 = d0.acts.findIndex(x => x.label === d.acts[a].label);
      if (a0 < 0) throw new Error('S1 action ' + d.acts[a].label + ' at ' + lineText(mx, d.line) + ' is not in S0');
      for (let h = 0; h < NC; h++) q[a * NC + h] = d0.avg[a0 * NC + h];
    }
    if (d0.acts.some(x => !d.acts.some(y => y.label === x.label))) throw new Error('S0 action missing in S1 at ' + lineText(mx, d.line));
    d.SS.set(q); d.avg.set(q); d.cur.set(q);
  }
  const ex = mx.exploitability(), cost = ex - e0;
  const verdict = cost <= 0.002 ? 'NEGLIGIBLE' : cost > 0.01 ? 'MATERIAL' : 'SMALL';
  // S1's limp frequencies (percent of the hands that reach the decision)
  const limps = [];
  for (const d of m1.nodes) if (d.type === 0 && d.acts.some(x => x.label === 'Limp')) {
    const v = m1.view(d.id); limps.push({ seat: m1.positions[d.x], line: lineText(m1, d.line), actions: v.actions.map(a => ({ label: a.label, pct: a.pct })) });
  }
  const res = { plan: 'plan-5.27.json item13_straddle b_no_limps', seats: n, S0: { model: c0.cfg.model, iterations: c0.iterations, exploitabilityPacked: c0.exploitabilityPacked, exploitabilityLoaded: e0 },
    S1: { model: c1.cfg.model, iterations: c1.iterations, exploitabilityPacked: c1.exploitabilityPacked, exploitabilityLoaded: e1 }, nodes: { shared, onlyInS1: onlyS1 },
    exploitabilityOfS0InS1Tree: ex, cost, unit: 'bb a hand', verdict, limps };
  W(path.join(outDir, 'limpcost-' + n + '.json'), res);
  console.log(n + ' seats: S0 ' + e0.toFixed(5) + ' bb, S1 ' + e1.toFixed(5) + ' bb, S0 in S1 tree ' + ex.toFixed(5) + ' bb: cost ' + cost.toFixed(5) + ' bb a hand: ' + verdict);
  for (const l of limps) console.log('  ' + l.seat + ' [' + l.line + ']: ' + l.actions.map(a => a.label + ' ' + a.pct.toFixed(1) + '%').join(', '));
  return res;
}

// ---------------- item 12 ----------------
const p526 = require('./pf526.js'), cp = require('child_process');
const BENCH = 'BTN Raise 2.5, BB Call';
function cashrefs(dir, chartFile, key) {
  const { j, m } = p520.loadChart(chartFile), nd = p520.findPot(m, key || BENCH), text = p520.potText(m, nd);
  const ref = pf.references(m, [{ key: nd.key, text }])[nd.key];
  ref.kb = nd.kb; ref.text = text; ref.chart = path.basename(chartFile); ref.rake = m.rake || null; ref.chartCfg = j.cfg;
  if (!ref.rake) throw new Error('the chart is not raked');
  fs.mkdirSync(dir, { recursive: true }); W(path.join(dir, 'refs.json'), { [nd.key]: ref });
  console.log(text + ': pot ' + ref.pot + ' bb, stack ' + ref.stack + ' bb, kb ' + nd.kb + ', rake ' + JSON.stringify(ref.rake) + ', ' + (ref.mass * 100).toFixed(2) + '% of deals');
}
const oneRef = (dir) => { const R = J(path.join(dir, 'refs.json')), k = Object.keys(R); if (k.length !== 1) throw new Error('refs.json must hold one pot'); return R[k[0]]; };
const jobId = (f) => f.set + String(f.draw).padStart(3, '0');
function cashJobs(dir, flopsFile, sets, first) {
  const ref = oneRef(dir); let F = J(flopsFile).flops.filter(f => sets.includes(f.set));
  if (first) F = F.slice(0, first);
  return F.map(f => { const j = { id: jobId(f), ref, cards: f.cards, w: 1, rake: ref.rake }; j.fingerprint = p520.fingerprint(j); return j; });
}
function cashsolve(dir, flopsFile, sets, N, first) {
  N = Math.max(1, Math.min(6, N || 3));
  const jobs = cashJobs(dir, flopsFile, sets, first), out = path.join(dir, 'flops'); fs.mkdirSync(out, { recursive: true });
  const same = (j) => { const f = path.join(out, j.id + '.json'); if (!fs.existsSync(f)) return false; try { const r = J(f); return r.fingerprint === j.fingerprint && r.raked === true; } catch (e) { return false; } };
  const todo = jobs.filter(j => !same(j)), t0 = Date.now();
  console.log(jobs.length + ' flop solves, ' + (jobs.length - todo.length) + ' done already, ' + N + ' at a time');
  return new Promise((resolve, reject) => {
    let running = 0, k = 0, done = 0, failed = null;
    const next = () => {
      if (failed) { if (!running) reject(failed); return; }
      if (k >= todo.length) { if (!running) resolve(); return; }
      while (running < N && k < todo.length) {
        const j = todo[k++], jf = path.join(out, j.id + '.job'), of = path.join(out, j.id + '.json');
        W(jf, j); running++;
        cp.execFile(process.execPath, [require.resolve('./pf520.js'), 'flop', jf, of + '.tmp'], { maxBuffer: 1 << 26 }, (err, so, se) => {
          running--;
          if (err) failed = new Error('flop solve ' + j.id + ' failed: ' + (se || err.message));
          else if (J(of + '.tmp').fingerprint !== j.fingerprint) failed = new Error('flop solve ' + j.id + ' wrote another fingerprint');
          else {
            fs.renameSync(of + '.tmp', of); fs.unlinkSync(jf); done++; const r = J(of), el = (Date.now() - t0) / 1000;
            console.log('  ' + j.id + ' ' + r.cards.map(EM.cardStr).join('') + ' ' + r.iterations + ' it, ' + r.exploitabilityPctPot.toFixed(3) + '% pot, E[R] ' + r.ER.toFixed(4) + ' bb, ' + r.seconds.toFixed(0) + ' s   [' + done + '/' + todo.length + ', about ' + ((todo.length - done) * el / done / 60).toFixed(0) + ' min left]');
          }
          next();
        });
      }
    };
    next();
  });
}
function cashResults(dir, flopsFile, set) {
  const jobs = cashJobs(dir, flopsFile, [set]);
  return jobs.map(j => { const r = J(path.join(dir, 'flops', j.id + '.json')); if (r.fingerprint !== j.fingerprint || !r.raked) throw new Error(j.id + ': not a raked solve of this job'); return r; });
}
// the target: per flop the share with the rake taken out, u_f / (1 - E[R]_f / P), pooled over the flops by the
// denominators (pf526 aggShares pools 0.5 + num/den/pot the same way; without rake the two are equal)
function cashShares(ref, res) {
  const o = {}, P = ref.pot;
  for (const p of [ref.oop, ref.ip]) {
    const num = new Float64Array(NC), den = new Float64Array(NC);
    for (const r of res) { const k = 1 / (1 - r.ER / P); for (let h = 0; h < NC; h++) { const d = r.den[p][h]; if (!(d > 0)) continue; num[h] += d * (0.5 + r.num[p][h] / d / P) * k; den[h] += d; } }
    o[p] = Array.from(num, (v, h) => (den[h] > 1e-9 && ref.seats[p].cand[h] ? v / den[h] : null));
  }
  return o;
}
const NAMES12 = ['a', 'c', 'm', 'g_pair', 'g_suited', 'g_suitedAce', 'g_connector', 'g_oneGap', 'g_twoGap', 'g_disconnectedOffsuit', 'g_weakOffsuitKicker', 'g_offsuitNoBroadway'];
const predOf = (ref, th) => { const S = p526.potShape(ref, ref.kb), o = {}; for (const s of S.seats) o[s.p] = Array.from(p526.familyShares(th, s.sign, s.ro)); return o; };
const estOf = (ref) => ({ [ref.oop]: ref.seats[ref.oop].est, [ref.ip]: ref.seats[ref.ip].est });
function cashfit(dir, flopsFile, set) {
  const ref = oneRef(dir), res = cashResults(dir, flopsFile, set), u = cashShares(ref, res), f = p526.lmFit(ref, u), pr = predOf(ref, f.theta), est = estOf(ref);
  const out = { method: p526.METHOD, plan: 'plan-5.27.json item12_cash_fit', pot: ref.text, set, flops: res.length, target: 'u / (1 - E[R]/P) per flop',
    theta: Object.fromEntries(NAMES12.map((n, i) => [n, f.theta[i]])), theta518: Object.fromEntries(NAMES12.map((n, i) => [n, f.start[i]])),
    inSample: { mseEstimate: p526.werr(ref, est, u, true), mseFit: p526.werr(ref, pr, u, true), maeEstimate: p526.werr(ref, est, u, false), maeFit: p526.werr(ref, pr, u, false) },
    lm: { iterations: f.iterations, costStart: f.costStart, cost: f.cost }, shares: pr, solved: u };
  W(path.join(dir, 'fit-' + set + '.json'), out);
  console.log('fit ' + set + ' (' + res.length + ' flops) ' + ref.text + ': in-sample error ' + (out.inSample.maeEstimate * 100).toFixed(2) + ' -> ' + (out.inSample.maeFit * 100).toFixed(2) + ' points of the pot (mean absolute)');
  return out;
}
function cashcompare(dir, flopsFile) {
  const ref = oneRef(dir), H = cashResults(dir, flopsFile, 'H'), est = estOf(ref), fits = ['A', 'B'].map(s => J(path.join(dir, 'fit-' + s + '.json')));
  const preds = { estimate: est, fitA: fits[0].shares, fitB: fits[1].shares };
  const stat = (res) => { const u = cashShares(ref, res), o = {}; for (const [k, p] of Object.entries(preds)) o[k] = { mse: p526.werr(ref, p, u, true), mae: p526.werr(ref, p, u, false) }; return o; };
  const point = stat(H), rnd = mulberry32(5270021), B = 2000, D = { A: [], B: [] };
  for (let b = 0; b < B; b++) { const s = []; for (let i = 0; i < H.length; i++) s.push(H[Math.floor(rnd() * H.length)]); const st = stat(s); D.A.push(st.estimate.mse - st.fitA.mse); D.B.push(st.estimate.mse - st.fitB.mse); }
  const ci = (v) => { const x = v.slice().sort((a, b) => a - b); return [x[Math.floor(0.025 * B)], x[Math.ceil(0.975 * B) - 1]]; };
  const out = { rule: 'R12_1', method: p526.METHOD, pot: ref.text, heldOutFlops: H.length, bootstrap: { resamples: B, seed: 5270021 }, point,
    D: { A: { point: point.estimate.mse - point.fitA.mse, ci95: ci(D.A) }, B: { point: point.estimate.mse - point.fitB.mse, ci95: ci(D.B) } } };
  out.pass = out.D.A.ci95[0] > 0 && out.D.B.ci95[0] > 0;
  W(path.join(dir, 'compare.json'), out);
  const g = (x) => (x * 1e4).toFixed(2);
  for (const [k, v] of Object.entries(point)) console.log('  ' + k.padEnd(9) + ' MSE ' + g(v.mse) + '   MAE ' + (v.mae * 100).toFixed(2));
  for (const s of ['A', 'B']) console.log('  D_' + s + ' = ' + g(out.D[s].point) + ', 95% interval [' + out.D[s].ci95.map(g).join(', ') + ']');
  console.log('R12_1: ' + (out.pass ? 'PASS' : 'FAIL'));
  return out;
}

// ---------------- item 14 ----------------
// <dir>/<seed>-<trainer>/summary.txt (validation/5.27/c14/rghuflop-rungs.sh) or summary.json (tools/pc527.js);
// calibration: a calibration.json of pc527.js (seconds a deal per trainer and arm on one idle machine)
const G14 = { 10: [0.76747, 0.68119, 0.79246], 40: [0.32921, 0.31337, 0.34486] };
function readRungs(dirs) {
  const out = {};
  for (const dir of dirs) for (const d of fs.readdirSync(dir)) {
    const m = /^(\d+)-(default|rbes)$/.exec(d); if (!m) continue;
    const k = m[2] + ' ' + m[1], rows = out[k] = out[k] || {};
    const t = path.join(dir, d, 'summary.txt'), j = path.join(dir, d, 'summary.json');
    if (fs.existsSync(t)) for (const l of fs.readFileSync(t, 'utf8').split('\n')) { const w = l.trim().split(/\s+/); if (w.length < 11 || isNaN(+w[0])) continue;
      const g = (name) => +w[w.indexOf(name) + 1]; rows[+w[0]] = { R: g('exactR'), PA: g('exactPA'), PP: g('exactPP'), printed: [g('raked-in-A'), g('plain-in-A'), g('plain-in-P')], secondsR: g('secondsR'), secondsP: g('secondsP'), from: path.join(dir, d) }; }
    if (fs.existsSync(j)) for (const r of J(j).rungs) { const b = r.deals / 1e6; if (rows[b]) rows[b].other = { R: r.rakedInA, PA: r.plainInA, PP: r.plainInP, from: path.join(dir, d) }; else rows[b] = { R: r.rakedInA, PA: r.plainInA, PP: r.plainInP, secondsR: r.secondsR, secondsP: r.secondsP, from: path.join(dir, d) }; }
  }
  return out;
}
function rungsReport(out, calFile, dirs) {
  const R = readRungs(dirs), seeds = [5201, 5202, 5203, 5204, 5205], RUNGS = [10, 40, 140, 440], res = { plan: 'plan-5.27.json item14_raked_flop_convergence', unit: 'NashConv in chips', rows: R };
  const d = R['default 5201'] || {};
  res.G14 = { values: Object.fromEntries([10, 40].map(b => [b, d[b] ? d[b].printed : null])), want: G14, holds: [10, 40].every(b => d[b] && d[b].printed.every((v, i) => v === G14[b][i])) };
  const r1 = {}, r2 = {};
  for (const tr of ['default', 'rbes']) {
    r1[tr] = {};
    for (const b of RUNGS) {
      const have = seeds.map(s => (R[tr + ' ' + s] || {})[b]);
      if (have.some(x => !x)) { r1[tr][b] = { verdict: 'NOT MEASURED', seeds: have.filter(Boolean).length }; continue; }
      const diff = have.map(x => x.R - x.PA), v = diff.every(x => x < 0) ? 'RAKED BETTER' : diff.every(x => x > 0) ? 'PLAIN BETTER' : 'MIXED';
      r1[tr][b] = { verdict: v, RminusPA: diff, R: have.map(x => x.R), PA: have.map(x => x.PA), PP: have.map(x => x.PP) };
    }
    const measured = RUNGS.filter(b => r1[tr][b].verdict !== 'NOT MEASURED');
    let need = null; for (const b of measured) if (measured.filter(c => c >= b).every(c => r1[tr][c].verdict === 'RAKED BETTER')) { need = b; break; }
    r2[tr] = { measured, budget: need == null ? 'more than ' + (measured.length ? measured[measured.length - 1] : 0) + 'M deals (the largest rung measured)' : need + 'M deals', largestMeasured: measured[measured.length - 1] || null,
      waitsForThePC: measured.length < RUNGS.length };
  }
  res.R14_1 = r1; res.R14_2 = r2;
  // R14_3: equal time, R of rbes against R of default, log-log in seconds = deals x calibrated seconds a deal (arm a)
  if (calFile && fs.existsSync(calFile)) {
    const cal = J(calFile).secondsPerDeal, sec = (tr, b) => b * 1e6 * cal[tr].a, r3 = {};
    for (const b of RUNGS) {
      const T = sec('default', b), per = [];
      for (const s of seeds) {
        const dr = (R['default ' + s] || {})[b], rr = R['rbes ' + s] || {}, pts = RUNGS.filter(c => rr[c]).map(c => [Math.log(sec('rbes', c)), Math.log(rr[c].R)]);
        if (!dr || pts.length < 1) { per.push(null); continue; }
        const lt = Math.log(T); let v = null;
        for (let i = 0; i + 1 < pts.length; i++) if (lt >= pts[i][0] && lt <= pts[i + 1][0]) v = Math.exp(pts[i][1] + (pts[i + 1][1] - pts[i][1]) * (lt - pts[i][0]) / (pts[i + 1][0] - pts[i][0]));
        if (v == null && pts.length && Math.abs(lt - pts[0][0]) < 1e-12) v = Math.exp(pts[0][1]);
        per.push(v == null ? null : { rbes: v, default: dr.R });
      }
      const ok = per.filter(Boolean);
      r3[b] = ok.length < seeds.length ? { verdict: 'NOT REACHED (rbes is not measured at ' + (T / 3600).toFixed(2) + ' h in every seed)', seconds: T } :
        { verdict: ok.every(x => x.rbes < x.default) ? 'LOWER' : ok.every(x => x.rbes > x.default) ? 'HIGHER' : 'MIXED', seconds: T, perSeed: per };
      const eqDeals = seeds.map(s => { const a = (R['default ' + s] || {})[b], c = (R['rbes ' + s] || {})[b]; return a && c ? { default: a.R, rbes: c.R } : null; });
      r3[b].equalDeals = eqDeals.every(Boolean) ? { verdict: eqDeals.every(x => x.rbes < x.default) ? 'LOWER' : eqDeals.every(x => x.rbes > x.default) ? 'HIGHER' : 'MIXED', perSeed: eqDeals } : 'not measured';
    }
    res.R14_3 = { calibration: calFile, secondsPerDeal: cal, rungs: r3 };
  } else res.R14_3 = 'no calibration file';
  W(out, res);
  console.log('G14 (seed 5201, default, 10M and 40M as 5.20): ' + (res.G14.holds ? 'HOLDS' : 'DOES NOT HOLD ' + JSON.stringify(res.G14.values)));
  for (const tr of ['default', 'rbes']) { console.log(tr + ': ' + RUNGS.map(b => b + 'M ' + r1[tr][b].verdict).join(', ') + '; budget ' + r2[tr].budget + (r2[tr].waitsForThePC ? ' (larger rungs wait for the PC)' : '')); }
  if (res.R14_3.rungs) for (const [b, x] of Object.entries(res.R14_3.rungs)) console.log('R14_3 at the seconds of default ' + b + 'M (' + (x.seconds / 60).toFixed(1) + ' min): rbes ' + x.verdict + '; at equal deals ' + (x.equalDeals.verdict || x.equalDeals));
  return res;
}

module.exports = { rungsReport, cashrefs, cashsolve, cashfit, cashcompare, cashShares, clusters, bootstrap, gOf, a1Of, growth, straddle, limpcost, mulberry32 };
if (require.main === module) {
  const [cmd, ...a] = process.argv.slice(2);
  try {
    if (cmd === 'growth' && a.length === 2) growth(a[0], a[1]);
    else if (cmd === 'straddle' && a.length === 2) straddle(a[0], a[1]);
    else if (cmd === 'limpcost' && a.length === 2) limpcost(a[0], +a[1]);
    else if (cmd === 'cashrefs' && (a.length === 2 || a.length === 3)) cashrefs(a[0], a[1], a[2]);
    else if (cmd === 'cashcheck' && a.length === 1) p526.check(a[0]);
    else if (cmd === 'cashsolve' && a.length >= 3) cashsolve(a[0], a[1], a[2].split(','), +a[3] || 3, +a[4] || 0).catch(e => { console.error(e.message); process.exit(1); });
    else if (cmd === 'cashfit' && a.length === 3) cashfit(a[0], a[1], a[2]);
    else if (cmd === 'cashcompare' && a.length === 2) cashcompare(a[0], a[1]);
    else if (cmd === 'rungs' && a.length >= 3) rungsReport(a[0], a[1] === '-' ? null : a[1], a.slice(2));
    else { console.error('usage: node pf527.js growth <dir> <out.json> | straddle <dir> <out.json> | limpcost <out dir> <seats> | cashrefs <dir> <chart> [key] | cashcheck <dir> | cashsolve <dir> <flops> <sets> [jobs] [first n] | cashfit <dir> <flops> <set> | cashcompare <dir> <flops> | rungs <out.json> <calibration.json|-> <dir> [dir ...]'); process.exit(2); }
  } catch (e) { console.error(e.stack || String(e)); process.exit(1); }
}
