// EightMax 5.26 (Phase 9): preflop charts from flop solves, fitting method "fit-5.26-v1".
//
// 5.19 replaced the estimate of a heads-up pot class by class with the values of 8-12 flop solves, and the values were
// mostly flop noise. 5.26 fits the estimate's few parameters to the flop solves of each pot instead, so that the noise of
// every flop averages over all 169 hand classes:
//
//   share_p(h) = sum_y MT[y,h] r_o(y) ((1+2m) sigmoid(a LG[h,y] + s_p c + sum_i g_i (f_i(h) - f_i(y))) - m) / sum_y MT[y,h] r_o(y)
//
// 12 numbers per pot: a, c (s_p = +1 in position, -1 out of position: the two shares still add up to the pot), m, g1..g9
// (the playability features of web/lib_deep.js). At the 5.18 parameters it is the 5.18 estimate (checked: command check).
// A fitted pot enters the chart model pf-5.19-v1, unchanged, through its "solved" table:
// correction = fitted share - estimated share at the reference ranges, every class, four decimals.
//
//   node pf526.js draw    <out.json>                          the 164 flops of plan-5.26.json (sets A, B, H)
//   node pf526.js chart   <dir> <n> <stack> <name> [tables.json]   a chart, 5.18 rules, from zero regrets (PF526_TOL, PF526_MAXIT)
//   node pf526.js refs    <dir> <chart> <key> [<key> ...]     the reference ranges of pots of a chart (refs.json)
//   node pf526.js check   <dir>                              rule P0: the family at the 5.18 parameters = lib_deep estShare
//   node pf526.js solve   <dir> <flops.json> <set,set> [key]  flop solves (resumable; PF526_JOBS at a time, at most 6)
//   node pf526.js fit     <dir> <flops.json> <set> <key>      fit one pot on one flop set (fit-<set>-<pot>.json)
//   node pf526.js compare <dir> <flops.json> <key>            rule R8_1 on the held-out set H (compare-<pot>.json)
//   node pf526.js ranges  <dir> <chartX> <chartY> ...         rule R8_2: S4 and class-by-class distances between charts
//   node pf526.js three   <dir> ...                           item 10 (see the function)
'use strict';
process.env.EXTRA_LIBS = 'lib_wasm.js,lib_postflop.js,lib_flops.js,lib_deep.js,lib_deeplib.js,lib_deeplib6.js';
const EM = require('./loadlib.js');
const P19 = require('./pf519.js');
const fs = require('fs'), path = require('path'), cp = require('child_process');
const NC = 169, MODEL = P19.MODEL, METHOD = 'fit-5.26-v1';
const TB = EM.initPushFoldTables(), pi = TB.pi, MT = TB.MT;
const J = (f) => JSON.parse(fs.readFileSync(f, 'utf8')), W = (f, o) => fs.writeFileSync(f, JSON.stringify(o));
const potId = (key) => key.replace(/[^0-9A-Za-z]+/g, '_');
// the 5.18 estimate's parameters (web/lib_deep.js RZ, BONUS_FIT)
const RZ = { delta: 0.055, aK: 0.272, gK: 2.233, agg: 0.041, mK: 0.142, bonus: [0.242, 0.158, -0.022, 0.081, 0.072, 0.068, 0.056, -0.08, 0.181] };
function playFeatures(k) {   // copy of web/lib_deep.js playFeatures (rule P0 checks the whole family against the engine)
  const r = (k / 13) | 0, c = k % 13, f = new Float64Array(9);
  if (r === c) { f[0] = 1; return f; }
  const hi = Math.min(r, c), lo = Math.max(r, c), suited = r < c, gap = lo - hi - 1;
  if (suited) { f[1] = 1; if (hi === 0) f[2] = 1; }
  if (gap === 0) f[3] = 1; else if (gap === 1) f[4] = 1; else if (gap === 2) f[5] = 1;
  if (!suited) { if (gap >= 3) f[6] = 1 + 0.5 * Math.min(5, gap - 3); if (lo >= 8) f[7] = lo - 7; if (hi >= 4) f[8] = 1; }
  return f;
}
const FEAT = Array.from({ length: NC }, (_, k) => playFeatures(k));
const LG = new Float64Array(NC * NC);
for (let h = 0; h < NC; h++) for (let y = 0; y < NC; y++) {
  const eq = Math.min(0.999, Math.max(0.001, TB.W[h * NC + y] + 0.5 * TB.T[h * NC + y]));
  LG[h * NC + y] = Math.log(eq / (1 - eq));
}

// ---------------- the family ----------------
// theta = [a, c, m, g1..g9]
function theta518(kb, agIP) {
  const k = kb * 0.05;
  return [1 + RZ.aK * k, RZ.delta * 2.9 * k + agIP * RZ.agg * k, RZ.mK * k, ...RZ.bonus.map(b => RZ.gK * k * b)];
}
// shares of every class of player p (sign +1 in position, -1 out of position) against the opponent's reach ro
function familyShares(th, sign, ro) {
  const [a, c, m] = th, g = th.slice(3), out = new Float64Array(NC), bon = FEAT.map(f => { let s = 0; for (let i = 0; i < 9; i++) s += g[i] * f[i]; return s; });
  for (let h = 0; h < NC; h++) {
    let num = 0, den = 0;
    for (let y = 0; y < NC; y++) {
      const w = MT[y * NC + h] * ro[y]; if (!(w > 0)) continue;
      const lg = a * LG[h * NC + y] + sign * c + (bon[h] - bon[y]);
      num += w * ((1 + 2 * m) / (1 + Math.exp(-lg)) - m); den += w;
    }
    out[h] = den > 1e-12 ? num / den : NaN;
  }
  return out;
}
function potShape(ref, kb) {
  const agIP = ref.raiser === 'ip' ? 1 : ref.raiser === 'oop' ? -1 : 0;
  return { kb, agIP, seats: [{ p: ref.oop, sign: -1, ro: ref.seats[ref.ip].reach }, { p: ref.ip, sign: 1, ro: ref.seats[ref.oop].reach }] };
}

// ---------------- flops ----------------
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function draw(out) {
  const all = EM.flopsAll(), rnd = mulberry32(5260001);
  const keyed = all.map((f, i) => ({ i, k: Math.pow(rnd(), 1 / f.w) })).sort((x, y) => y.k - x.k).slice(0, 164);
  const fl = keyed.map((e, j) => ({ draw: j + 1, set: j < 50 ? 'A' : j < 100 ? 'B' : 'H', cards: all[e.i].cards, text: all[e.i].cards.map(EM.cardStr).join(''), weight: all[e.i].w, tags: all[e.i].tags }));
  W(out, { plan: 'plan-5.26.json item7_flops', seed: 5260001, method: 'Efraimidis-Spirakis keys u^(1/w), mulberry32', flops: fl });
  const by = (s) => fl.filter(f => f.set === s);
  for (const s of ['A', 'B', 'H']) {
    const t = (k) => { const c = {}; by(s).forEach(f => { c[f.tags[k]] = (c[f.tags[k]] || 0) + 1; }); return JSON.stringify(c); };
    console.log(s + ': ' + by(s).length + ' flops  ' + t('suits') + ' ' + t('paired'));
  }
}

// ---------------- charts ----------------
const libOf = (n) => (n === 6 ? EM.DEEP_LIB6 : EM.DEEP_LIB);
const cfgOf = (n, S, solved) => ({ ...libOf(n).base, stack: S, model: MODEL, maxIn: 3, cold: false, ...(solved ? { solved } : {}) });
function chart(dir, n, S, name, tablesFile) {
  const tol = +process.env.PF526_TOL || 0.0005, maxIt = +process.env.PF526_MAXIT || 6000, t0 = Date.now();
  const solved = tablesFile ? J(tablesFile) : {}, m = EM.DeepTree(cfgOf(n, S, solved));
  let ex = Infinity;
  while (m.iterations < maxIt) { m.iterate(25); if (m.iterations % 100 === 0 || m.iterations >= maxIt) { ex = m.exploitability(); if (ex < tol) break; } }
  ex = m.exploitability();
  const pack = m.pack(), q = EM.DeepTree(cfgOf(n, S, solved)); q.load(pack);
  const out = { release: '5.26', model: MODEL, values: Object.keys(solved).length ? METHOD : 'estimate (5.18)', n, stack: S, name, cfg: cfgOf(n, S, solved), solved,
    iterations: m.iterations, exploitability: ex, exploitabilityPacked: q.exploitability(), tol, seconds: (Date.now() - t0) / 1000, pack };
  fs.mkdirSync(dir, { recursive: true }); W(path.join(dir, 'chart-' + name + '.json'), out);
  const st = m.dump(); fs.writeFileSync(path.join(dir, 'chart-' + name + '.state'), Buffer.from(st.buffer, st.byteOffset, st.byteLength));   // the chart used (packing rounds the strategies)
  console.log('chart ' + name + ': ' + n + '-max ' + S + ' bb, ' + out.iterations + ' iterations, exploitability ' + ex.toFixed(5) + ' bb (packed ' + out.exploitabilityPacked.toFixed(5) + '), ' + out.seconds.toFixed(0) + ' s');
}
function loadChart(dir, name) {
  const j = J(path.join(dir, 'chart-' + name + '.json')), m = EM.DeepTree(j.cfg), b = fs.readFileSync(path.join(dir, 'chart-' + name + '.state'));
  m.restore(new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))); m.evaluate(); return { m, j };
}
function refs(dir, name, keys, outDir) {
  const { m } = loadChart(dir, name), R = P19.references(m, keys.map(k => ({ key: k, text: k })));
  for (const k of keys) {
    const nd = m.nodes.find(x => x.type === 2 && x.key === k); R[k].kb = nd.kb; R[k].text = nd.line.filter(e => e.kind !== 0).map(e => m.positions[e.x] + ' ' + e.label).join(', ');
    R[k].chart = name;
    console.log(R[k].text + ': pot ' + R[k].pot + ', spr ' + R[k].spr.toFixed(2) + ', kb ' + nd.kb + ', ' + (R[k].mass * 100).toFixed(2) + '% of deals, ' + [R[k].oop, R[k].ip].map(p => R[k].seats[p].position + ' ' + R[k].seats[p].rangePct.toFixed(1) + '% (' + R[k].seats[p].classes + ' classes)').join(', '));
  }
  fs.mkdirSync(outDir || dir, { recursive: true }); W(path.join(outDir || dir, 'refs.json'), R);
}
function check(dir) {
  const R = J(path.join(dir, 'refs.json'));
  let worst = 0, cnt = 0;
  for (const ref of Object.values(R)) {
    const S = potShape(ref, ref.kb), th = theta518(ref.kb, S.agIP);
    for (const s of S.seats) {
      const f = familyShares(th, s.sign, s.ro), e = ref.seats[s.p].est;
      for (let h = 0; h < NC; h++) { if (e[h] == null) { if (Number.isFinite(f[h])) throw new Error('class ' + h + ': engine NaN, family ' + f[h]); continue; } worst = Math.max(worst, Math.abs(f[h] - e[h])); cnt++; }
    }
  }
  const pass = worst <= 1e-9;
  W(path.join(dir, 'check-P0.json'), { rule: 'P0', classesCompared: cnt, largestDifference: worst, pass });
  console.log('P0: the family at the 5.18 parameters against lib_deep estShare, ' + cnt + ' class values: largest difference ' + worst.toExponential(2) + (pass ? '  PASS' : '  FAIL'));
  if (!pass) process.exit(1);
}

// ---------------- flop solves (tools/pf519.js flopJob, unchanged) ----------------
function solve(dir, flopsFile, sets, onlyKey) {
  const R = J(path.join(dir, 'refs.json')), F = J(flopsFile).flops.filter(f => sets.includes(f.set)), jobs = [];
  for (const ref of Object.values(R)) { if (onlyKey && ref.key !== onlyKey) continue; for (const f of F) jobs.push({ id: potId(ref.key) + '-' + f.set + String(f.draw).padStart(3, '0'), ref, cards: f.cards, w: 1 }); }
  const N = Math.min(6, +process.env.PF526_JOBS || 3), out = path.join(dir, 'flops'); fs.mkdirSync(out, { recursive: true });
  const todo = jobs.filter(j => !fs.existsSync(path.join(out, j.id + '.json'))), t0 = Date.now();
  console.log(jobs.length + ' flop solves, ' + (jobs.length - todo.length) + ' done already, ' + N + ' at a time');
  return new Promise((resolve, reject) => {
    let running = 0, k = 0, done = 0, failed = null;
    const next = () => {
      if (failed) { if (!running) reject(failed); return; }
      if (k >= todo.length) { if (!running) resolve(); return; }
      while (running < N && k < todo.length) {
        const j = todo[k++], jf = path.join(out, j.id + '.job'), of = path.join(out, j.id + '.json');
        W(jf, j); running++;
        cp.execFile(process.execPath, [require.resolve('./pf519.js'), 'flop', jf, of + '.tmp'], { maxBuffer: 1 << 26 }, (err, so, se) => {
          running--;
          if (err) failed = new Error('flop solve ' + j.id + ' failed: ' + (se || err.message));
          else {
            fs.renameSync(of + '.tmp', of); fs.unlinkSync(jf); done++; const r = J(of), el = (Date.now() - t0) / 1000;
            console.log('  ' + j.id + ' ' + r.cards.map(EM.cardStr).join('') + ' ' + r.hands.join('x') + ' hands, ' + r.iterations + ' it, ' + r.exploitabilityPctPot.toFixed(3) + '% pot, ' + r.seconds.toFixed(0) + ' s   [' + done + '/' + todo.length + ', about ' + ((todo.length - done) * el / done / 60).toFixed(0) + ' min left]');
          }
          next();
        });
      }
    };
    next();
  });
}
function results(dir, ref, flopsFile, set) {
  const F = J(flopsFile).flops.filter(f => f.set === set);
  return F.map(f => { const r = J(path.join(dir, 'flops', potId(ref.key) + '-' + f.set + String(f.draw).padStart(3, '0') + '.json')); r.w = 1; return r; });
}
// aggregated pot shares (0.5 + num/den/pot) of the candidate classes over a list of flop results (with multiplicities)
function aggShares(ref, res) {
  const o = {};
  for (const p of [ref.oop, ref.ip]) {
    const num = new Float64Array(NC), den = new Float64Array(NC);
    for (const r of res) { const a = r.num[p], b = r.den[p]; for (let h = 0; h < NC; h++) { num[h] += a[h]; den[h] += b[h]; } }
    o[p] = Array.from(num, (v, h) => (den[h] > 1e-9 && ref.seats[p].cand[h] ? 0.5 + v / den[h] / ref.pot : null));
  }
  return o;
}
// weighted error of predictions pred[p][h] against solved u[p][h]: weight pi(h) reach_p(h), per player, the two averaged
function werr(ref, pred, u, sq) {
  let tot = 0;
  for (const p of [ref.oop, ref.ip]) {
    const st = ref.seats[p]; let s = 0, d = 0;
    for (let h = 0; h < NC; h++) { const a = pred[p][h], b = u[p][h]; if (a == null || b == null || !Number.isFinite(a)) continue; const w = pi[h] * st.reach[h], e = a - b; s += w * (sq ? e * e : Math.abs(e)); d += w; }
    tot += d > 0 ? s / d : 0;
  }
  return tot / 2;
}

// ---------------- the fit ----------------
function predOf(ref, th) { const S = potShape(ref, ref.kb), o = {}; for (const s of S.seats) o[s.p] = Array.from(familyShares(th, s.sign, s.ro)); return o; }
function residuals(ref, th, u) {
  const S = potShape(ref, ref.kb), r = [];
  for (const s of S.seats) {
    const f = familyShares(th, s.sign, s.ro), st = ref.seats[s.p]; let d = 0;
    for (let h = 0; h < NC; h++) if (u[s.p][h] != null) d += pi[h] * st.reach[h];
    for (let h = 0; h < NC; h++) if (u[s.p][h] != null) r.push(Math.sqrt(pi[h] * st.reach[h] / d / 2) * (f[h] - u[s.p][h]));
  }
  return r;
}
function lmFit(ref, u) {
  const S = potShape(ref, ref.kb); let th = theta518(ref.kb, S.agIP), r = residuals(ref, th, u), cost = r.reduce((a, x) => a + x * x, 0), lam = 1e-3;
  const start = cost, np = th.length; let it = 0;
  for (; it < 200; it++) {
    const Jm = [];
    for (let j = 0; j < np; j++) { const e = 1e-6 * Math.max(1, Math.abs(th[j])), t2 = th.slice(); t2[j] += e; const r2 = residuals(ref, t2, u); Jm.push(r2.map((v, i) => (v - r[i]) / e)); }
    const A = Array.from({ length: np }, (_, i) => Array.from({ length: np }, (_, j) => Jm[i].reduce((s, v, k) => s + v * Jm[j][k], 0))), g = Jm.map(col => col.reduce((s, v, k) => s + v * r[k], 0));
    let improved = false;
    for (let tries = 0; tries < 20 && !improved; tries++) {
      const M = A.map((row, i) => row.map((v, j) => v + (i === j ? lam * (A[i][i] + 1e-12) : 0))), step = gauss(M, g.map(x => -x)), t2 = th.map((v, i) => v + step[i]);
      if (!(t2[2] > -0.45)) { lam *= 10; continue; }   // keep the share's span positive: 1 + 2m > 0.1
      const r2 = residuals(ref, t2, u), c2 = r2.reduce((a, x) => a + x * x, 0);
      if (c2 < cost) { const rel = (cost - c2) / cost; th = t2; r = r2; cost = c2; lam = Math.max(1e-9, lam / 3); improved = true; if (rel < 1e-10) it = 1e9; }
      else lam *= 10;
    }
    if (!improved) break;
  }
  return { theta: th, start: theta518(ref.kb, S.agIP), costStart: start, cost, iterations: Math.min(it, 200) };
}
function gauss(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = c + 1; r < n; r++) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) { let s = M[r][n]; for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k]; x[r] = s / M[r][r]; }
  return x;
}
const NAMES = ['a', 'c', 'm', 'g_pair', 'g_suited', 'g_suitedAce', 'g_connector', 'g_oneGap', 'g_twoGap', 'g_disconnectedOffsuit', 'g_weakOffsuitKicker', 'g_offsuitNoBroadway'];
function tableOf(ref, th) {   // the "solved" correction table of pf-5.19-v1: fitted - estimate at the reference ranges, every class
  const pr = predOf(ref, th), t = {};
  for (const p of [ref.oop, ref.ip]) t[p] = pr[p].map((v, h) => (ref.seats[p].est[h] == null || !Number.isFinite(v) ? 0 : Math.round((v - ref.seats[p].est[h]) * 1e4) / 1e4));
  return t;
}
function fit(dir, flopsFile, set, key) {
  const R = J(path.join(dir, 'refs.json')), ref = R[key], res = results(dir, ref, flopsFile, set), u = aggShares(ref, res), f = lmFit(ref, u);
  const pr = predOf(ref, f.theta), est = { [ref.oop]: ref.seats[ref.oop].est, [ref.ip]: ref.seats[ref.ip].est };
  const out = { method: METHOD, pot: ref.text, key, set, flops: res.length, theta: Object.fromEntries(NAMES.map((n, i) => [n, f.theta[i]])), theta518: Object.fromEntries(NAMES.map((n, i) => [n, f.start[i]])),
    inSample: { mseEstimate: werr(ref, est, u, true), mseFit: werr(ref, pr, u, true), maeEstimate: werr(ref, est, u, false), maeFit: werr(ref, pr, u, false) }, lm: { iterations: f.iterations, costStart: f.costStart, cost: f.cost },
    table: tableOf(ref, f.theta), shares: pr, solved: u };
  W(path.join(dir, 'fit-' + set + '-' + potId(key) + '.json'), out);
  console.log('fit ' + set + ' (' + res.length + ' flops) ' + ref.text + ': in-sample error ' + (out.inSample.maeEstimate * 100).toFixed(2) + ' -> ' + (out.inSample.maeFit * 100).toFixed(2) + ' points of the pot (mean absolute); ' + NAMES.map((n, i) => n + ' ' + f.start[i].toFixed(3) + '->' + f.theta[i].toFixed(3)).join(', '));
  return out;
}

// ---------------- rule R8_1 ----------------
function compare(dir, flopsFile, key, sets) {
  sets = sets || ['A', 'B'];
  if (sets.length === 1) return compare1(dir, flopsFile, key, sets[0]);
  const R = J(path.join(dir, 'refs.json')), ref = R[key], H = results(dir, ref, flopsFile, 'H');
  const est = { [ref.oop]: ref.seats[ref.oop].est, [ref.ip]: ref.seats[ref.ip].est };
  const fits = ['A', 'B'].map(s => J(path.join(dir, 'fit-' + s + '-' + potId(key) + '.json')));
  // secondary: the 5.19 direct correction (solved - estimate per class on the 50 fit flops)
  const direct = fits.map(f => ({ [ref.oop]: f.solved[ref.oop].map((v, h) => (v == null ? est[ref.oop][h] : v)), [ref.ip]: f.solved[ref.ip].map((v, h) => (v == null ? est[ref.ip][h] : v)) }));
  const preds = { estimate: est, fitA: fits[0].shares, fitB: fits[1].shares, directA: direct[0], directB: direct[1] };
  const stat = (res) => { const u = aggShares(ref, res), o = {}; for (const [k, p] of Object.entries(preds)) o[k] = { mse: werr(ref, p, u, true), mae: werr(ref, p, u, false) }; return o; };
  const point = stat(H), rnd = mulberry32(5260002), B = 2000, D = { A: [], B: [], directA: [], directB: [] };
  for (let b = 0; b < B; b++) {
    const s = []; for (let i = 0; i < H.length; i++) s.push(H[Math.floor(rnd() * H.length)]);
    const st = stat(s); D.A.push(st.estimate.mse - st.fitA.mse); D.B.push(st.estimate.mse - st.fitB.mse); D.directA.push(st.estimate.mse - st.directA.mse); D.directB.push(st.estimate.mse - st.directB.mse);
  }
  const ci = (v) => { const s = v.slice().sort((a, b) => a - b); return [s[Math.floor(0.025 * B)], s[Math.ceil(0.975 * B) - 1]]; };
  const out = { rule: 'R8_1', method: METHOD, pot: ref.text, key, heldOutFlops: H.length, bootstrap: { resamples: B, seed: 5260002 }, point,
    D: { A: { point: point.estimate.mse - point.fitA.mse, ci95: ci(D.A) }, B: { point: point.estimate.mse - point.fitB.mse, ci95: ci(D.B) } },
    secondary: { directA: { point: point.estimate.mse - point.directA.mse, ci95: ci(D.directA) }, directB: { point: point.estimate.mse - point.directB.mse, ci95: ci(D.directB) },
      fitAvsB: werr(ref, fits[0].shares, Object.fromEntries([ref.oop, ref.ip].map(p => [p, fits[1].shares[p].map((v, h) => (ref.seats[p].cand[h] ? v : null))])), false) } };
  out.pass = out.D.A.ci95[0] > 0 && out.D.B.ci95[0] > 0;
  // amendment 2: the estimate's error on the first n held-out flops (draw order), the reference of item 10 for n three-way flops
  out.estimateMaeFirstH = H.map((_, i) => werr(ref, est, aggShares(ref, H.slice(0, i + 1)), false));
  W(path.join(dir, 'compare-' + potId(key) + '.json'), out);
  const f = (x) => (x * 1e4).toFixed(2);
  console.log(ref.text + ' on ' + H.length + ' held-out flops (squared error x 1e4, mean absolute in points of the pot):');
  for (const [k, v] of Object.entries(point)) console.log('  ' + k.padEnd(9) + ' MSE ' + f(v.mse) + '   MAE ' + (v.mae * 100).toFixed(2));
  for (const s of ['A', 'B']) console.log('  D_' + s + ' = ' + f(out.D[s].point) + ', 95% interval [' + out.D[s].ci95.map(f).join(', ') + ']');
  for (const s of ['directA', 'directB']) console.log('  (secondary) estimate - ' + s + ' = ' + f(out.secondary[s].point) + ' [' + out.secondary[s].ci95.map(f).join(', ') + ']');
  console.log('R8_1: ' + (out.pass ? 'PASS' : 'FAIL'));
  return out;
}

// one fit (item 9: set A only): the same statistic, PASS if the lower bound of D > 0
function compare1(dir, flopsFile, key, set) {
  const R = J(path.join(dir, 'refs.json')), ref = R[key], H = results(dir, ref, flopsFile, 'H');
  const est = { [ref.oop]: ref.seats[ref.oop].est, [ref.ip]: ref.seats[ref.ip].est }, fitS = J(path.join(dir, 'fit-' + set + '-' + potId(key) + '.json')).shares;
  const stat = (res) => { const u = aggShares(ref, res); return { est: werr(ref, est, u, true), fit: werr(ref, fitS, u, true), maeEst: werr(ref, est, u, false), maeFit: werr(ref, fitS, u, false) }; };
  const pt = stat(H), rnd = mulberry32(5260002), B = 2000, d = [];
  for (let b = 0; b < B; b++) { const s = []; for (let i = 0; i < H.length; i++) s.push(H[Math.floor(rnd() * H.length)]); const st = stat(s); d.push(st.est - st.fit); }
  d.sort((a, b) => a - b);
  const out = { rule: 'R8_1 (one fit)', method: METHOD, pot: ref.text, key, set, heldOutFlops: H.length, point: pt, D: { point: pt.est - pt.fit, ci95: [d[Math.floor(0.025 * B)], d[Math.ceil(0.975 * B) - 1]] } };
  out.pass = out.D.ci95[0] > 0;
  W(path.join(dir, 'compare-' + potId(key) + '.json'), out);
  console.log('  ' + ref.text + ': held-out error ' + (pt.maeEst * 100).toFixed(2) + ' (estimate) vs ' + (pt.maeFit * 100).toFixed(2) + ' (fit), D ' + (out.D.point * 1e4).toFixed(2) + ' [' + out.D.ci95.map(x => (x * 1e4).toFixed(2)).join(', ') + '] ' + (out.pass ? 'PASS' : 'FAIL'));
  return out;
}

// ---------------- rule R8_2 ----------------
function s4vector(st) { const v = []; for (const k of ['raise', 'allIn', 'limp']) v.push(...st.firstIn[k]); v.push(...st.facingAnOpen.call, ...st.facingAnOpen.threeBet); return v.map(x => (x == null ? 0 : x)); }
// class-by-class frequencies at nodes given by their voluntary line: {line, seat} -> per action kind
function classFreqs(m, specs) {
  const out = {};
  P19.visit(m, (nd) => {
    if (nd.type !== 0) return;
    for (const sp of specs) if (nd.x === sp.seat && P19.voluntary(nd.line) === sp.line && !out[sp.name]) {
      const o = {}; nd.acts.forEach((a, i) => { const k = ['fold', 'call', 'raise', 'jam'][a.kind]; o[k] = o[k] || new Array(NC).fill(0); for (let h = 0; h < NC; h++) o[k][h] += nd.avg[i * NC + h] * 100; });
      out[sp.name] = o;
    }
  });
  return out;
}
function ranges(dir, names, specs) {
  const st = {}, cf = {};
  for (const nm of names) { const { m } = loadChart(dir, nm); st[nm] = P19.chartStats(m); cf[nm] = classFreqs(m, specs); }
  const pair = (x, y) => {
    const a = s4vector(st[x]), b = s4vector(st[y]), d = a.map((v, i) => Math.abs(v - b[i]));
    const cls = {};
    for (const sp of specs) for (const k of Object.keys(cf[x][sp.name] || {})) { if (k === 'fold') continue; const p = cf[x][sp.name][k], q = cf[y][sp.name][k]; let s = 0, w = 0; for (let h = 0; h < NC; h++) { s += pi[h] * Math.abs(p[h] - q[h]); w += pi[h]; } cls[sp.name + ' ' + k] = s / w; }
    return { s4Largest: Math.max(...d), s4Rms: Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length), classMeanAbs: cls };
  };
  const out = { rule: 'R8_2', charts: names, stats: st, classFreqs: cf, pairs: {} };
  for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) out.pairs[names[i] + '-' + names[j]] = pair(names[i], names[j]);
  return out;
}
function rangesCmd(dir, n) {
  const specs = n === 6 ? [{ name: 'BTN first in', seat: 3, line: '' }, { name: 'BB facing BTN open', seat: 5, line: '3:Raise 2' }] : [];
  const out = ranges(dir, ['E', 'A', 'B'], specs), p = out.pairs, AE = p['E-A'], BE = p['E-B'], AB = p['A-B'];
  out.verdict = { primary: { AE: AE.s4Largest, BE: BE.s4Largest, AB: AB.s4Largest, larger: Math.min(AE.s4Largest, BE.s4Largest) > AB.s4Largest },
    rms: { AE: AE.s4Rms, BE: BE.s4Rms, AB: AB.s4Rms, larger: Math.min(AE.s4Rms, BE.s4Rms) > AB.s4Rms },
    classes: Object.fromEntries(Object.keys(AB.classMeanAbs).map(k => [k, { AE: AE.classMeanAbs[k], BE: BE.classMeanAbs[k], AB: AB.classMeanAbs[k], larger: Math.min(AE.classMeanAbs[k], BE.classMeanAbs[k]) > AB.classMeanAbs[k] }])) };
  W(path.join(dir, 'ranges.json'), out);
  const v = out.verdict;
  console.log('R8_2 S4 largest move (points): E-A ' + v.primary.AE.toFixed(2) + ', E-B ' + v.primary.BE.toFixed(2) + ', A-B ' + v.primary.AB.toFixed(2) + ' -> change ' + (v.primary.larger ? 'LARGER' : 'NOT larger') + ' than fit-to-fit');
  console.log('  S4 RMS: E-A ' + v.rms.AE.toFixed(2) + ', E-B ' + v.rms.BE.toFixed(2) + ', A-B ' + v.rms.AB.toFixed(2) + (v.rms.larger ? '  larger' : '  not larger'));
  for (const [k, c] of Object.entries(v.classes)) console.log('  ' + k + ': E-A ' + c.AE.toFixed(2) + ', E-B ' + c.BE.toFixed(2) + ', A-B ' + c.AB.toFixed(2) + (c.larger ? '  larger' : '  not larger'));
}
function tables(dir, set, keys, out) { const t = {}; for (const k of keys) t[k] = J(path.join(dir, 'fit-' + set + '-' + potId(k) + '.json')).table; W(out, t); }

// ---------------- item 10: a three-way pot against a solve ----------------
// three-prep <dir> <flops.json> <count> <key>: specs of the native multiway engine for the first <count> flops of set H
// (Ranked hand grouping: exact cards do not fit in 16 GB at convergence, see CONVERGENCE-5.26.md), the estimate of chart E.
const THREE_KEY = '1:Raise 2|4:Call 1.5|5:Call 1';
function threePrep(dir, flopsFile, count, key) {
  for (const l of ['lib_runouts', 'lib_wide', 'lib_river']) require(path.join(__dirname, '../web', l + '.js'));
  key = key || THREE_KEY;
  const { m } = loadChart(dir, 'E'); let found = null;
  P19.visit(m, (nd, reach) => { if (!found && nd.type === 2 && !nd.allIn && nd.key === key) found = { nd, reach: reach.map(r => Float64Array.from(r)) }; });
  if (!found) throw new Error('chart E has no pot ' + key);
  const nd = found.nd, order = nd.players.slice().sort((a, b) => EM.postflopOrder(a, m.n) - EM.postflopOrder(b, m.n)), est = m.estShare3(nd.id, found.reach);
  const rng = (p) => { const o = new Float32Array(1326); for (let g = 0; g < 1326; g++) { const v = found.reach[p][EM.CLS[g]]; o[g] = v >= P19.REACH_MIN ? Math.max(P19.FLOOR, v) : 0; } return o; };
  const out = path.join(dir, 'three'); fs.mkdirSync(out, { recursive: true });
  const flops = J(flopsFile).flops.filter(f => f.set === 'H').slice(0, count);
  flops.forEach((f, i) => {
    const cfg = { privateMode: 'sampled', abstraction: 'ranked', traversal: 'external', evaluationDeals: 128, batchDeals: +process.env.PF526_BATCH || 32, board: f.text, common: nd.pot - order.reduce((a, p) => a + nd.cb[p], 0), prior: order.map(p => nd.cb[p]),
      stacks: order.map(p => nd.behind[p]), ranges: order.map(rng), streets: { flop: { bets: '33', raises: 'a', maxBets: 2 }, turn: { bets: '75', raises: 'a', maxBets: 2 }, river: { bets: '75', raises: 'a', maxBets: 2 } } };
    W(path.join(out, 'spec-' + i + '.json'), EM.MultiwayGame(cfg).nativeSpec());
  });
  const meta = { method: METHOD, key, text: nd.line.filter(e => e.kind !== 0).map(e => m.positions[e.x] + ' ' + e.label).join(', '), pot: nd.pot, kb: nd.kb, order, positions: order.map(p => m.positions[p]), behind: order.map(p => nd.behind[p]),
    flops: flops.map(f => f.text), reach: Object.fromEntries(order.map(p => [p, Array.from(found.reach[p])])), estimate: Object.fromEntries(order.map(p => [p, Array.from(est[p])])), shareOfDeals: null };
  W(path.join(out, 'meta.json'), meta);
  console.log(meta.text + ': pot ' + meta.pot + ', ' + meta.positions.join(' / ') + ' (postflop order), ' + flops.length + ' flops: ' + meta.flops.join(' '));
}
// three-run <dir> <mwcli> <deals> [jobs]: per flop, train deals/2 (in updates of batchDeals deals), save, train as much more, then the per-hand values of the
// first seat to act at both budgets (sampled action EVs, 4,000 samples a hand). Resumable: finished files are kept.
function run(cmd, args) { return new Promise((res, rej) => cp.execFile(cmd, args, { maxBuffer: 1 << 28 }, (e, so, se) => (e ? rej(new Error(cmd + ' ' + args.join(' ') + ': ' + (se || e.message))) : res(so)))); }
async function threeOne(dir, mw, deals, i, threads) {
  const d = path.join(dir, 'three'), spec = path.join(d, 'spec-' + i + '.json'), batch = J(spec).batchDeals || 1, half = Math.round(deals / batch / 2), mem = String(+process.env.PF526_MIB || 3072);
  const st1 = path.join(d, 'state-' + i + '-half'), st2 = path.join(d, 'state-' + i + '-full'), t0 = Date.now();
  const train = async (out, from) => { if (fs.existsSync(out + '.done')) return; const so = await run(mw, [spec, String(half), String(threads), out, mem, ...(from ? [from] : [])]); fs.writeFileSync(out + '.done', so); };
  await train(st1); await train(st2, st1);
  const nH = J(spec).hands[0].length;
  for (const [tag, st] of [['half', st1], ['full', st2]]) {
    const of = path.join(d, 'ev-' + i + '-' + tag + '.json'); if (fs.existsSync(of)) continue;
    const hands = [];
    for (let k = 0; k < nH; k += 64) {
      const rq = path.join(d, 'req-' + i + '-' + tag + '.json');
      W(rq, { path: [], hands: Array.from({ length: Math.min(64, nH - k) }, (_, j) => k + j), method: 'sampled', samples: 4000, seed: 5260010 + i, threads, timeLimitMs: 3600000 });
      const r = JSON.parse(await run(mw, ['--ev', spec, st, rq, mem]));
      if (r.status !== 'completed') throw new Error('flop ' + i + ': the evaluation did not complete (' + r.status + ')');
      for (const h of r.hands) hands.push({ cards: h.cards, mixed: h.mixed, stdErr: h.mixedStdErr });
    }
    W(of, { flop: i, budget: tag, updates: tag === 'half' ? half : 2 * half, dealsPerUpdate: batch, deals: (tag === 'half' ? half : 2 * half) * batch, hands });
  }
  console.log('  three-way flop ' + i + ' done, ' + ((Date.now() - t0) / 60000).toFixed(1) + ' min');
}
async function threeRun(dir, mw, deals, jobs) {
  // 5.28 (plan-5.28.json item 5): the processors are those of the thread limit (EIGHTMAX_THREADS) when one is set
  const meta = J(path.join(dir, 'three', 'meta.json')), N = Math.min(6, jobs || 3, meta.flops.length), cores = +process.env.EIGHTMAX_THREADS || require('os').cpus().length, threads = Math.max(1, Math.floor(cores / N));
  console.log(meta.flops.length + ' three-way flops, ' + deals + ' sampled deals each, ' + N + ' at a time with ' + threads + ' threads');
  let k = 0; const worker = async () => { while (k < meta.flops.length) { const i = k++; await threeOne(dir, mw, deals, i, threads); } };
  await Promise.all(Array.from({ length: N }, worker));
}
// three-report <dir> [compare.json]: the rule of plan item10_threeway
function threeReport(dir, compareFile) {
  const meta = J(path.join(dir, 'three', 'meta.json')), a = meta.order[0], reach = meta.reach[a], est = meta.estimate[a], pos = meta.positions[0];
  const agg = (tag) => {
    const s = new Float64Array(NC), c = new Float64Array(NC), se = new Float64Array(NC); let flops = 0;
    meta.flops.forEach((_, i) => { const f = path.join(dir, 'three', 'ev-' + i + '-' + tag + '.json'); if (!fs.existsSync(f)) return; flops++;
      for (const h of J(f).hands) { const g = EM.comboIndex ? EM.comboIndex(h.cards[0], h.cards[1]) : null, k = EM.CLS[g != null ? g : comboOf(h.cards)]; s[k] += h.mixed / meta.pot; c[k]++; se[k] += (h.stdErr / meta.pot) ** 2; } });
    return { flops, share: Array.from(s, (v, k) => (c[k] ? v / c[k] : null)), stdErr: Array.from(se, (v, k) => (c[k] ? Math.sqrt(v) / c[k] : null)) };
  };
  const H = agg('half'), F = agg('full');
  const wm = (f) => { let s = 0, d = 0; for (let h = 0; h < NC; h++) { const v = f(h); if (v == null || !Number.isFinite(v)) continue; const w = pi[h] * reach[h]; s += w * v; d += w; } return d > 0 ? s / d : null; };
  const conv = wm(h => (H.share[h] == null || F.share[h] == null ? null : Math.abs(H.share[h] - F.share[h])));
  const mae3 = wm(h => (F.share[h] == null ? null : Math.abs(F.share[h] - est[h]))), bias = wm(h => (F.share[h] == null ? null : F.share[h] - est[h]));
  const meanSolved = wm(h => F.share[h]), meanEst = wm(h => (F.share[h] == null ? null : est[h]));
  const hu = compareFile && fs.existsSync(compareFile) && F.flops ? J(compareFile).estimateMaeFirstH[F.flops - 1] : null;   // amendment 2: the same number of held-out flops
  const out = { item: 10, pot: meta.text, seat: pos, flops: F.flops, flopsPlanned: meta.flops.length, convergence: { halfVsFull: conv, converged: conv != null && conv < 0.01 },
    mae3, bias, meanShare: { solved: meanSolved, estimate: meanEst }, headsUpEstimateMaeSameFlops: hu,
    verdict: !(conv != null && conv < 0.01) ? 'NOT CONVERGED: no verdict' : hu == null ? 'no heads-up reference' : mae3 <= hu ? 'CONSISTENT with the heads-up estimate' : 'WORSE THAN HEADS-UP',
    classes: Array.from({ length: NC }, (_, h) => ({ h, name: EM.CLASS_NAMES[h], reach: reach[h], estimate: est[h], solvedHalf: H.share[h], solved: F.share[h], stdErr: F.stdErr[h] })).filter(x => x.solved != null) };
  W(path.join(dir, 'three-report.json'), out);
  if (!out.flops) { console.log('item 10: no three-way flop has finished'); return; }
  console.log(out.pot + ', ' + pos + ' (first to act), ' + out.flops + ' of ' + out.flopsPlanned + ' flops: half vs full budget ' + (conv * 100).toFixed(2) + ' points (' + (out.convergence.converged ? 'converged' : 'NOT converged') + '); estimate vs solve ' + (mae3 * 100).toFixed(2) + ' points (bias ' + (bias * 100).toFixed(2) + '); mean share solved ' + (meanSolved * 100).toFixed(2) + '%, estimate ' + (meanEst * 100).toFixed(2) + '%' + (hu != null ? '; heads-up estimate on the first ' + F.flops + ' held-out flops ' + (hu * 100).toFixed(2) : ''));
  console.log('item 10: ' + out.verdict);
}
function comboOf(c) { const a = Math.min(c[0], c[1]), b = Math.max(c[0], c[1]); return a * 51 - a * (a + 1) / 2 + b - 1; }

module.exports = { compare1, threePrep, threeRun, threeReport, tables, check, rangesCmd, METHOD, familyShares, theta518, potShape, lmFit, aggShares, werr, s4vector, ranges, draw, chart, refs, solve, fit, compare, potId, loadChart, mulberry32, cfgOf };

if (require.main === module) {
  const [cmd, ...a] = process.argv.slice(2);
  const done = (p) => Promise.resolve(p).catch(e => { console.error(e.stack || String(e)); process.exit(1); });
  if (cmd === 'draw') draw(a[0]);
  else if (cmd === 'chart') chart(a[0], +a[1], +a[2], a[3], a[4]);
  else if (cmd === 'refs') refs(a[0], a[1], a.slice(2));
  else if (cmd === 'check') check(a[0]);
  else if (cmd === 'solve') done(solve(a[0], a[1], a[2].split(','), a[3]));
  else if (cmd === 'fit') fit(a[0], a[1], a[2], a[3]);
  else if (cmd === 'tables') tables(a[0], a[1], a[2].split(','), a[3]);
  else if (cmd === 'compare') compare(a[0], a[1], a[2], a[3] ? a[3].split(',') : null);
  else if (cmd === 'ranges') rangesCmd(a[0], +a[1]);
  else if (cmd === 'three-prep') threePrep(a[0], a[1], +a[2], a[3]);
  else if (cmd === 'three-run') done(threeRun(a[0], a[1], +a[2], +a[3]));
  else if (cmd === 'three-report') threeReport(a[0], a[1]);
  else { console.error('usage: node pf526.js draw|chart|refs|check|solve|fit|tables|compare|ranges ... (see the head of this file)'); process.exit(2); }
}
