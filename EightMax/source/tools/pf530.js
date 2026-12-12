// EightMax 5.30: preflop values from a fixed flop set (plan-5.30.json).
//
// Item 10: a fixed, weighted set of flops chosen to stand in for all 1,755 flop classes (flopset-5.30-v1), checked first,
// without solving anything, on a quantity that can be computed exactly: range against range equity by class.
// Item 11: the six-max 25 bb benchmark of 5.26 (BTN opens 2 bb, BB calls) on that set (set-5.30-v1), against the 164
// random flops of 5.26 as the reference, by rules V11 and A11.
//
//   node pf530.js equity  <dir> <refs.json> [extra-refs.json]   exact flop equities of every flop class (PF530_JOBS at a time)
//   node pf530.js p10     <dir> <refs.json>                     rule P10: the all-flop equity equals the preflop tables
//   node pf530.js sets    <dir> <flops-5.26.json> <refs.json>   the sets of every size, rule S10, the comparisons of item 10
//   node pf530.js pots    <out.json> <chart dir> [n]            the n (8) most frequent heads-up pots of chart E that see a flop
//   node pf530.js general <gen dir> <flopset.json> <pots.json>  the generality check: E of the sets of size K* on those pots
//   node pf530.js composition <flopset.json> [out.json]         what the sets are made of (written after the S10 result)
//   node pf530.js solve   <dir> <flopset.json> <refs.json> <flops-5.26.json>   the flop solves of item 11 and P11 (resumable)
//   node pf530.js bench   <dir> <flopset.json> <refs.json> <flops-5.26.json> <ref-flops-dir>   rules P11, V11 and A11
//   node pf530.js bias    <eq dir> <flopset.json> <refs.json> <flops-5.26.json> <bench.json> <ref-flops-dir> [out.json]
//                         how much of the two sets' error they share (written after the item 11 result; decides nothing)
//
// Environment: PF530_JOBS (parallel equity workers or flop solves, default 3, at most 6 flop solves).
'use strict';
process.env.EXTRA_LIBS = process.env.EXTRA_LIBS || 'lib_wasm.js,lib_postflop.js,lib_flops.js,lib_deep.js,lib_deeplib.js,lib_deeplib6.js';
const EM = require('./loadlib.js');
const fs = require('fs'), path = require('path'), cp = require('child_process'), crypto = require('crypto');
const NC = 169, KS = [16, 24, 32, 48, 64], E_MAX = 0.25, M_MAX = 1.0, SEED_POOLS = 5300001, SEED_BOOT = 5300002, SEED_RANDOM = 5300003;
const TB = EM.initPushFoldTables(), pi = TB.pi, MT = TB.MT;
const J = (f) => JSON.parse(fs.readFileSync(f, 'utf8')), W = (f, o) => fs.writeFileSync(f, JSON.stringify(o));
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const FLOPS = EM.flopsAll(), NF = FLOPS.length, flopText = (f) => f.cards.map(EM.cardStr).join('');
const flopIndex = new Map(FLOPS.map((f, i) => [f.cards.join(','), i]));
const indexOfCards = (cards) => { const i = flopIndex.get(cards.join(',')); if (i == null) throw new Error('not a class representative: ' + cards.map(EM.cardStr).join('')); return i; };
const C1 = EM.C1, C2 = EM.C2, CLS = EM.CLS, NCOMBOS = EM.CLASS_NCOMBOS;

// ---------------- exact flop equity ----------------
// For one flop and a list of opponent ranges R_j (weights over the 1,326 combos), for every combo g that misses the flop:
// num_j[g] = sum over turn and river cards and over opponent combos y that miss the flop, g, turn and river of R_j(y) (win + tie / 2),
// den_j[g] = the same sum of R_j(y). Every (g, y) pair sees the same 990 runouts, so num / den is the exact equity of g
// against R_j, and per class the sums are those of tools/pf519.js flopJob (num, den) with equity in place of the value.
function flopEquity(cards, ranges) {
  const nJ = ranges.length, dead = new Uint8Array(52); for (const c of cards) dead[c] = 1;
  const base = []; for (let g = 0; g < 1326; g++) if (!dead[C1[g]] && !dead[C2[g]]) base.push(g);
  const numC = ranges.map(() => new Float64Array(1326)), denC = ranges.map(() => new Float64Array(1326));
  const bm = [0, 0, 0, 0]; for (const c of cards) bm[c & 3] |= 1 << (c >> 2);
  const keys = new Float64Array(base.length), L = new Int32Array(base.length);
  const Tc = ranges.map(() => new Float64Array(52)), Lc = ranges.map(() => new Float64Array(52)), Gc = ranges.map(() => new Float64Array(52));
  const Tt = new Float64Array(nJ), Lt = new Float64Array(nJ), Gt = new Float64Array(nJ);
  const rest = []; for (let c = 0; c < 52; c++) if (!dead[c]) rest.push(c);
  for (let a = 0; a < rest.length; a++) for (let b = a + 1; b < rest.length; b++) {
    const t = rest[a], r = rest[b], m = bm.slice(); m[t & 3] |= 1 << (t >> 2); m[r & 3] |= 1 << (r >> 2);
    let n = 0;
    for (const g of base) {
      const x = C1[g], y = C2[g]; if (x === t || x === r || y === t || y === r) continue;
      const s = m.slice(); s[x & 3] |= 1 << (x >> 2); s[y & 3] |= 1 << (y >> 2);
      keys[n] = EM.evalMasks(s[0], s[1], s[2], s[3]) * 2048 + n; L[n] = g; n++;
    }
    const k = keys.subarray(0, n).sort();
    for (let j = 0; j < nJ; j++) {
      const R = ranges[j], tc = Tc[j], lc = Lc[j], gc = Gc[j]; tc.fill(0); lc.fill(0); let tt = 0;
      for (let i = 0; i < n; i++) { const g = L[i], v = R[g]; tt += v; tc[C1[g]] += v; tc[C2[g]] += v; }
      Tt[j] = tt; Lt[j] = 0;
    }
    let i0 = 0;
    while (i0 < n) {
      const sv = Math.floor(k[i0] / 2048); let i1 = i0 + 1; while (i1 < n && Math.floor(k[i1] / 2048) === sv) i1++;
      for (let j = 0; j < nJ; j++) {
        const R = ranges[j], lc = Lc[j], gc = Gc[j], tc = Tc[j], nu = numC[j], de = denC[j]; let gt = 0;
        for (let q = i0; q < i1; q++) { const g = L[k[q] % 2048], v = R[g]; gt += v; gc[C1[g]] += v; gc[C2[g]] += v; }
        const lt = Lt[j], tt = Tt[j];
        for (let q = i0; q < i1; q++) {
          const g = L[k[q] % 2048], c1 = C1[g], c2 = C2[g], v = R[g];
          const lower = lt - lc[c1] - lc[c2], tie = gt - gc[c1] - gc[c2] + v, tot = tt - tc[c1] - tc[c2] + v;
          nu[g] += lower + 0.5 * tie; de[g] += tot;
        }
        for (let q = i0; q < i1; q++) { const g = L[k[q] % 2048], v = R[g]; lc[C1[g]] += v; lc[C2[g]] += v; gc[C1[g]] = 0; gc[C2[g]] = 0; }
        Lt[j] = lt + gt;
      }
      i0 = i1;
    }
  }
  // per class: compatible combos; for each range N, D and S2 = sum over combos of den * eq^2
  const cnt = new Float64Array(NC); for (const g of base) cnt[CLS[g]]++;
  const out = { cnt, N: [], D: [], S2: [] };
  for (let j = 0; j < nJ; j++) {
    const N = new Float64Array(NC), D = new Float64Array(NC), S2 = new Float64Array(NC);
    for (const g of base) { const h = CLS[g], d = denC[j][g]; N[h] += numC[j][g]; D[h] += d; if (d > 0) { const e = numC[j][g] / d; S2[h] += d * e * e; } }
    out.N.push(N); out.D.push(D); out.S2.push(S2);
  }
  return out;
}
// the ranges of a heads-up pot: [hero oop against ip's range, hero ip against oop's range]; candidate classes only, weight = reach
function potRanges(ref) {
  const r = (p) => { const s = ref.seats[p], o = new Float64Array(1326); for (let g = 0; g < 1326; g++) { const c = CLS[g]; o[g] = s.cand[c] ? s.reach[c] : 0; } return o; };
  return [r(ref.ip), r(ref.oop)];   // range j = 2q: opponent of oop (hero oop); j = 2q + 1: opponent of ip (hero ip)
}
const UNIFORM = new Float64Array(1326).fill(1);
const PER = (nJ) => NC + 3 * NC * nJ;   // doubles per flop in the binary file
function equityWorker(listFile, outFile) {
  const job = J(listFile), ranges = [UNIFORM, ...job.refs.flatMap(potRanges)], nJ = ranges.length, per = PER(nJ);
  const buf = new Float64Array(per * job.flops.length);
  job.flops.forEach((fi, q) => {
    const r = flopEquity(FLOPS[fi].cards, ranges), o = q * per; buf.set(r.cnt, o);
    for (let j = 0; j < nJ; j++) { buf.set(r.N[j], o + NC + 3 * NC * j); buf.set(r.D[j], o + NC + 3 * NC * j + NC); buf.set(r.S2[j], o + NC + 3 * NC * j + 2 * NC); }
  });
  fs.writeFileSync(outFile, Buffer.from(buf.buffer));
}
async function equity(dir, refsFile, extraFile) {
  fs.mkdirSync(dir, { recursive: true });
  const R = J(refsFile), keys = Object.keys(R), refs = keys.map(k => R[k]);
  if (extraFile) { const X = J(extraFile); for (const k of Object.keys(X)) { keys.push(k); refs.push(X[k]); } }
  const nJ = 1 + 2 * refs.length, per = PER(nJ), N = Math.max(1, Math.min(8, +process.env.PF530_JOBS || 3)), t0 = Date.now();
  const chunks = Array.from({ length: N }, (_, c) => ({ c, flops: FLOPS.map((_, i) => i).filter(i => i % N === c) }));
  await Promise.all(chunks.map(ch => new Promise((res, rej) => {
    const lf = path.join(dir, 'chunk' + ch.c + '.json'), of = path.join(dir, 'chunk' + ch.c + '.bin');
    W(lf, { flops: ch.flops, refs });
    cp.execFile(process.execPath, [__filename, 'equity-worker', lf, of], { maxBuffer: 1 << 26 }, (err, so, se) => err ? rej(new Error(se || err.message)) : res());
  })));
  const all = new Float64Array(per * NF);
  for (const ch of chunks) {
    const b = fs.readFileSync(path.join(dir, 'chunk' + ch.c + '.bin')), f = new Float64Array(b.buffer, b.byteOffset, b.length / 8);
    ch.flops.forEach((fi, q) => all.set(f.subarray(q * per, (q + 1) * per), fi * per));
    fs.unlinkSync(path.join(dir, 'chunk' + ch.c + '.bin')); fs.unlinkSync(path.join(dir, 'chunk' + ch.c + '.json'));
  }
  const bin = Buffer.from(all.buffer);
  fs.writeFileSync(path.join(dir, 'equity.bin'), bin);
  W(path.join(dir, 'equity.json'), { format: 'EightMax 5.30 exact flop equities', flops: NF, perFlop: per, layout: 'per flop: cnt[169], then for each range j: N[169], D[169], S2[169]; range 0 = a uniform random hand; ranges 2q+1, 2q+2 = pot q (hero oop against ip, hero ip against oop)',
    pots: keys.map((k, q) => ({ key: k, text: refs[q].text || k, oop: refs[q].oop, ip: refs[q].ip })), refsSha256: sha(fs.readFileSync(refsFile)), extraSha256: extraFile ? sha(fs.readFileSync(extraFile)) : null,
    binSha256: sha(bin), seconds: (Date.now() - t0) / 1000, jobs: N });
  console.log('exact equities of ' + NF + ' flop classes against ' + nJ + ' ranges in ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s (' + N + ' at a time)');
}
function loadEquity(dir) {
  const meta = J(path.join(dir, 'equity.json')), b = fs.readFileSync(path.join(dir, 'equity.bin'));
  if (sha(b) !== meta.binSha256) throw new Error('equity.bin does not match equity.json');
  const a = new Float64Array(b.buffer, b.byteOffset, b.length / 8), per = meta.perFlop;
  const at = (fi, j, part) => a.subarray(fi * per + NC + 3 * NC * j + part * NC, fi * per + NC + 3 * NC * j + (part + 1) * NC);
  return { meta, cnt: (fi) => a.subarray(fi * per, fi * per + NC), N: (fi, j) => at(fi, j, 0), D: (fi, j) => at(fi, j, 1), S2: (fi, j) => at(fi, j, 2) };
}

// ---------------- weighted averages and the error of item 10 ----------------
// Q_S(h) = sum_f v_f N_f(h) / sum_f v_f D_f(h) (part 0), or the second moment (part 2: S2 in place of N)
function avg(E, j, flops, weights, second) {
  const num = new Float64Array(NC), den = new Float64Array(NC);
  flops.forEach((fi, q) => { const v = weights[q], N = second ? E.S2(fi, j) : E.N(fi, j), D = E.D(fi, j); for (let h = 0; h < NC; h++) { num[h] += v * N[h]; den[h] += v * D[h]; } });
  return Array.from(num, (x, h) => (den[h] > 0 ? x / den[h] : null));
}
const ALL_IDX = FLOPS.map((_, i) => i), ALL_W = FLOPS.map(f => f.w);
// E (weighted mean absolute, points) and M (largest, points) of a set against all flops, for pot q (ranges 2q+1, 2q+2)
function potError(E, ref, q, flops, weights, exact, second) {
  const seats = [ref.oop, ref.ip], per = [], tot = { E: 0, M: 0, worst: null };
  seats.forEach((p, s) => {
    const j = 1 + 2 * q + s, X = exact[s], Y = avg(E, j, flops, weights, second), st = ref.seats[p]; let a = 0, d = 0, m = 0, wc = null;
    for (let h = 0; h < NC; h++) {
      if (!st.cand[h] || X[h] == null) continue;
      const w = pi[h] * st.reach[h], e = Y[h] == null ? 1 : Math.abs(Y[h] - X[h]);   // a class no set flop can hold counts as a full error
      a += w * e; d += w; if (e > m) { m = e; wc = EM.CLASS_NAMES[h]; }
    }
    per.push({ position: st.position, E: d > 0 ? 100 * a / d : null, M: 100 * m, worstClass: wc });
  });
  tot.E = (per[0].E + per[1].E) / 2; const k = per[0].M >= per[1].M ? 0 : 1; tot.M = per[k].M; tot.worst = per[k].position + ' ' + per[k].worstClass;
  return { E: tot.E, M: tot.M, worst: tot.worst, perPlayer: per };
}
function exactOf(E, q, second) { return [0, 1].map(s => avg(E, 1 + 2 * q + s, ALL_IDX, ALL_W, second)); }

// ---------------- rule P10 ----------------
function p10(dir, refsFile) {
  const E = loadEquity(dir), R = J(refsFile || E.meta.refsFile), out = { rule: 'P10', tolerance: 2e-5, pots: [] }; let worst = 0, cnt = 0;
  E.meta.pots.forEach((pm, q) => {
    const ref = R[pm.key]; if (!ref) return;
    const ex = exactOf(E, q, false); let wq = 0;
    [ref.oop, ref.ip].forEach((p, s) => {
      const op = s === 0 ? ref.ip : ref.oop, ro = ref.seats[op], st = ref.seats[p];
      for (let h = 0; h < NC; h++) {
        if (!st.cand[h]) continue;
        let a = 0, d = 0; for (let y = 0; y < NC; y++) { const w = MT[y * NC + h] * (ro.cand[y] ? ro.reach[y] : 0); if (!(w > 0)) continue; a += w * (TB.W[h * NC + y] + 0.5 * TB.T[h * NC + y]); d += w; }
        const pre = a / d, diff = Math.abs(ex[s][h] - pre); wq = Math.max(wq, diff); cnt++;
      }
    });
    worst = Math.max(worst, wq); out.pots.push({ key: pm.key, largestDifference: wq });
  });
  // the embedding's range (a uniform random hand) against the tables' equity against a random hand
  const ex0 = avg(E, 0, ALL_IDX, ALL_W, false); let wu = 0;
  for (let h = 0; h < NC; h++) { let a = 0, d = 0; for (let y = 0; y < NC; y++) { const w = MT[y * NC + h]; a += w * (TB.W[h * NC + y] + 0.5 * TB.T[h * NC + y]); d += w; } wu = Math.max(wu, Math.abs(ex0[h] - a / d)); }
  Object.assign(out, { classValuesCompared: cnt, largestDifference: worst, uniformRangeLargestDifference: wu, pass: worst <= 2e-5 && wu <= 2e-5 });
  W(path.join(dir, 'check-P10.json'), out);
  console.log('P10: exact all-flop equity against the preflop tables, ' + cnt + ' class values: largest difference ' + worst.toExponential(2) + '; against a random hand ' + wu.toExponential(2) + (out.pass ? '  PASS' : '  FAIL'));
  if (!out.pass) process.exit(1);
  return out;
}

// ---------------- flopset-5.30-v1 ----------------
function embedding(E) {
  const X = new Float64Array(NF * 2 * NC), sp = Float64Array.from({ length: NC }, (_, h) => Math.sqrt(pi[h]));
  for (let f = 0; f < NF; f++) {
    const cnt = E.cnt(f), N = E.N(f, 0), D = E.D(f, 0);
    for (let h = 0; h < NC; h++) { const c = cnt[h] / NCOMBOS[h], e = D[h] > 0 ? N[h] / D[h] : 0; X[f * 2 * NC + h] = sp[h] * c * e; X[f * 2 * NC + NC + h] = sp[h] * c; }
  }
  return X;
}
function pools(excluded) {
  const rnd = mulberry32(SEED_POOLS), cand = [];
  for (let i = 0; i < NF; i++) { if (excluded.has(i)) continue; cand.push({ i, u: rnd() }); }
  cand.sort((a, b) => a.u - b.u || a.i - b.i);
  const h = Math.ceil(cand.length / 2);
  return [cand.slice(0, h).map(c => c.i).sort((a, b) => a - b), cand.slice(h).map(c => c.i).sort((a, b) => a - b)];
}
// weighted k-medoids over all flops, medoids restricted to the pool: greedy build, then best-improvement swap sweeps
function kmedoids(X, pool, K) {
  const dim = 2 * NC, P = pool.length, dist = new Float64Array(P * NF);
  for (let a = 0; a < P; a++) { const xa = pool[a] * dim; for (let f = 0; f < NF; f++) { let s = 0; const xf = f * dim; for (let d = 0; d < dim; d++) { const t = X[xa + d] - X[xf + d]; s += t * t; } dist[a * NF + f] = Math.sqrt(s); } }
  const w = ALL_W, inSet = new Uint8Array(P), set = [];
  let near = new Float64Array(NF).fill(Infinity);
  for (let k = 0; k < K; k++) {
    let best = -1, bestObj = Infinity;
    for (let a = 0; a < P; a++) {
      if (inSet[a]) continue; let o = 0; const row = a * NF;
      for (let f = 0; f < NF; f++) { const d = dist[row + f]; o += w[f] * (d < near[f] ? d : near[f]); }
      if (o < bestObj) { bestObj = o; best = a; }
    }
    inSet[best] = 1; set.push(best); for (let f = 0; f < NF; f++) { const d = dist[best * NF + f]; if (d < near[f]) near[f] = d; }
  }
  const objective = () => { let o = 0; for (let f = 0; f < NF; f++) { let m = Infinity; for (const a of set) { const d = dist[a * NF + f]; if (d < m) m = d; } o += w[f] * m; } return o; };
  let obj = objective(), sweeps = 0;
  for (; sweeps < 200; sweeps++) {
    // nearest and second nearest set member of every flop
    const d1 = new Float64Array(NF), d2 = new Float64Array(NF), n1 = new Int32Array(NF);
    for (let f = 0; f < NF; f++) { let a1 = Infinity, a2 = Infinity, i1 = -1; for (const a of set) { const d = dist[a * NF + f]; if (d < a1) { a2 = a1; a1 = d; i1 = a; } else if (d < a2) a2 = d; } d1[f] = a1; d2[f] = a2; n1[f] = i1; }
    let bestGain = 0, bm = -1, bc = -1;
    for (const m of set) for (let c = 0; c < P; c++) {
      if (inSet[c]) continue; let o = 0; const row = c * NF;
      for (let f = 0; f < NF; f++) { const dc = dist[row + f], base = n1[f] === m ? d2[f] : d1[f]; o += w[f] * (dc < base ? dc : base); }
      const gain = obj - o; if (gain > bestGain) { bestGain = gain; bm = m; bc = c; }
    }
    if (!(bestGain > 1e-12 * obj)) break;
    set[set.indexOf(bm)] = bc; inSet[bm] = 0; inSet[bc] = 1; obj = objective();
  }
  // weights: every flop to its nearest set flop (ties to the lower EM.flopsAll index)
  const members = set.map(a => pool[a]).sort((x, y) => x - y), ai = members.map(fi => pool.indexOf(fi)), v = new Float64Array(K), assign = new Int32Array(NF);
  for (let f = 0; f < NF; f++) { let m = Infinity, b = -1; ai.forEach((a, q) => { const d = dist[a * NF + f]; if (d < m) { m = d; b = q; } }); v[b] += w[f]; assign[f] = b; }
  return { flops: members, weights: Array.from(v), objective: obj, sweeps, assign: Array.from(assign) };
}
function esDraw(rnd, n) { return FLOPS.map((f, i) => ({ i, k: Math.pow(rnd(), 1 / f.w) })).sort((x, y) => y.k - x.k).slice(0, n).map(e => e.i); }

function sets(dir, flops526File, refsFile) {
  const E = loadEquity(dir), R = J(refsFile), q0 = 0, ref = R[E.meta.pots[q0].key], X = embedding(E);
  const fl526 = J(flops526File).flops, ref164 = fl526.map(f => indexOfCards(f.cards)), excluded = new Set(ref164), [pool1, pool2] = pools(excluded);
  const exact = exactOf(E, q0, false), exact2 = exactOf(E, q0, true), exactU = avg(E, 0, ALL_IDX, ALL_W, false);
  const errOf = (flops, weights) => potError(E, ref, q0, flops, weights, exact, false);
  const t0 = Date.now(), bySize = [];
  for (const K of KS) {
    const runs = [pool1, pool2].map(pool => kmedoids(X, pool, K));
    const ev = runs.map(r => ({ ...errOf(r.flops, r.weights), objective: r.objective, sweeps: r.sweeps }));
    const ok = ev.every(e => e.E <= E_MAX && e.M <= M_MAX);
    bySize.push({ K, runs, ev, qualifies: ok });
    console.log('K ' + String(K).padStart(2) + ': set 1 E ' + ev[0].E.toFixed(3) + ' M ' + ev[0].M.toFixed(3) + ' (' + ev[0].worst + '), set 2 E ' + ev[1].E.toFixed(3) + ' M ' + ev[1].M.toFixed(3) + ' (' + ev[1].worst + ')' + (ok ? '  qualifies' : '') + '   [' + ((Date.now() - t0) / 1000).toFixed(0) + ' s]');
  }
  const first = bySize.find(b => b.qualifies), Kstar = first ? first.K : 64, met = !!first, chosen = bySize.find(b => b.K === Kstar);
  // reported, not deciding: random sets, the 5.26 sets, the 5.19 stratified subset, the second moment, the in-sample quantity
  const rnd = mulberry32(SEED_RANDOM), random = {};
  for (const K of KS) {
    const es = [], ms = [];
    for (let r = 0; r < 1000; r++) { const d = esDraw(rnd, K), e = errOf(d, d.map(() => 1)); es.push(e.E); ms.push(e.M); }
    const pct = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
    const fixed = bySize.find(b => b.K === K).ev;
    random[K] = { draws: 1000, E: { p05: pct(es, 0.05), median: pct(es, 0.5), p95: pct(es, 0.95) }, M: { p05: pct(ms, 0.05), median: pct(ms, 0.5), p95: pct(ms, 0.95) },
      shareAtLeastAsGoodAsSet: fixed.map(f => es.filter(x => x <= f.E).length / es.length) };
  }
  const sets526 = {}; for (const s of ['A', 'B', 'H']) { const d = fl526.filter(f => f.set === s).map(f => indexOfCards(f.cards)); sets526[s] = { flops: d.length, ...errOf(d, d.map(() => 1)) }; }
  sets526.all164 = { flops: ref164.length, ...errOf(ref164, ref164.map(() => 1)) };
  const strat = {}; for (const K of KS) { const s = EM.flopSubset(K), d = s.map(f => indexOfCards(f.cards)); strat[K] = { flops: d.length, ...errOf(d, s.map(f => f.w)) }; }
  const second = {}, inSample = {};
  for (const b of bySize) {
    second[b.K] = b.runs.map(r => potError(E, ref, q0, r.flops, r.weights, exact2, true));
    inSample[b.K] = b.runs.map(r => { const Y = avg(E, 0, r.flops, r.weights, false); let a = 0, m = 0; for (let h = 0; h < NC; h++) { const e = Math.abs(Y[h] - exactU[h]); a += pi[h] * e; m = Math.max(m, e); } return { E: 100 * a, M: 100 * m }; });
  }
  // the second moment of random sets at K*, for comparison
  const rnd2 = mulberry32(SEED_RANDOM + 1); const sm = []; for (let r = 0; r < 200; r++) { const d = esDraw(rnd2, Kstar); sm.push(potError(E, ref, q0, d, d.map(() => 1), exact2, true).E); } sm.sort((x, y) => x - y);
  const report = { plan: 'plan-5.30.json item10_flopset', method: 'flopset-5.30-v1', rule: 'S10', sizes: KS, thresholds: { E: E_MAX, M: M_MAX }, pot: ref.text || E.meta.pots[q0].key,
    pools: { excluded: ref164.length, pool1: pool1.length, pool2: pool2.length, seed: SEED_POOLS },
    bySize: bySize.map(b => ({ K: b.K, qualifies: b.qualifies, sets: b.ev.map((e, i) => ({ set: i + 1, E: e.E, M: e.M, worst: e.worst, perPlayer: e.perPlayer, objective: e.objective, sweeps: e.sweeps })) })),
    Kstar, criterionMet: met, random, sets526, stratified519: strat, secondMoment: second, secondMomentRandomAtKstar: { draws: 200, median: sm[100], p05: sm[10], p95: sm[189] }, equityAgainstRandomHandInSample: inSample, seconds: (Date.now() - t0) / 1000 };
  W(path.join(dir, 'item10.json'), report);
  const setsOut = { method: 'flopset-5.30-v1', plan: 'plan-5.30.json', K: Kstar, criterionMet: met, totalWeight: 22100,
    sets: chosen.runs.map((r, i) => ({ set: i + 1, pool: i + 1, flops: r.flops.map((fi, q) => ({ index: fi, text: flopText(FLOPS[fi]), cards: FLOPS[fi].cards, weight: r.weights[q], classWeight: FLOPS[fi].w, tags: FLOPS[fi].tags })) })),
    allSizes: bySize.map(b => ({ K: b.K, sets: b.runs.map(r => r.flops.map((fi, q) => [flopText(FLOPS[fi]), r.weights[q]])) })) };
  W(path.join(dir, 'flopset.json'), setsOut);
  console.log('S10: K* = ' + Kstar + (met ? ' (the smallest size at which both sets meet E <= ' + E_MAX + ' and M <= ' + M_MAX + ')' : ' (NO size met the criterion; 64 by the rule)'));
  for (const K of KS) console.log('  random sets of ' + K + ': E median ' + random[K].E.median.toFixed(3) + ' [' + random[K].E.p05.toFixed(3) + ', ' + random[K].E.p95.toFixed(3) + '], M median ' + random[K].M.median.toFixed(3) + '; 5.19 stratified: E ' + strat[K].E.toFixed(3) + ' M ' + strat[K].M.toFixed(3));
  for (const s of ['A', 'B', 'H', 'all164']) console.log('  5.26 ' + s + ' (' + sets526[s].flops + ' flops): E ' + sets526[s].E.toFixed(3) + ' M ' + sets526[s].M.toFixed(3));
  return report;
}

// ---------------- the generality check (reported, not deciding) ----------------
// the n heads-up pots of chart E with the largest share of deals among the pots that see a flop without an all-in
// (the pots whose values come from postflop play), with ranges and candidate classes by the 5.19 rule (pf519 references)
function potsCmd(out, chartDir, n) {
  const P26 = require('./pf526.js'), P19 = require('./pf519.js'), { m } = P26.loadChart(chartDir, 'E');
  const keys = [...new Set(m.nodes.filter(x => x.type === 2 && !x.allIn && x.players.length === 2).map(x => x.key))];
  const R = P19.references(m, keys.map(k => ({ key: k, text: k })));
  const top = Object.values(R).sort((a, b) => b.mass - a.mass).slice(0, +n || 8), o = {};
  for (const r of top) { const nd = m.nodes.find(x => x.type === 2 && x.key === r.key); r.text = nd.line.filter(e => e.kind !== 0).map(e => m.positions[e.x] + ' ' + e.label).join(', '); r.chart = 'E'; o[r.key] = r; }
  W(out, o);
  for (const r of top) console.log((r.mass * 100).toFixed(2).padStart(6) + '% of deals  ' + r.text + '  (' + [r.oop, r.ip].map(p => r.seats[p].position + ' ' + r.seats[p].classes + ' classes').join(', ') + ')');
}
function general(genDir, flopsetFile, potsFile) {
  const E = loadEquity(genDir), R = J(potsFile), FS = J(flopsetFile), rows = [], rnd = mulberry32(SEED_RANDOM + 2);
  const draws = Array.from({ length: 200 }, () => esDraw(rnd, FS.K));
  E.meta.pots.forEach((pm, q) => {
    const ref = R[pm.key], exact = exactOf(E, q, false);
    const sets = FS.sets.map(st => potError(E, ref, q, st.flops.map(f => f.index), st.flops.map(f => f.weight), exact, false));
    const rE = draws.map(d => potError(E, ref, q, d, d.map(() => 1), exact, false).E).sort((x, y) => x - y);
    rows.push({ key: pm.key, text: ref.text, shareOfDeals: ref.mass, sets: sets.map(s => ({ E: s.E, M: s.M, worst: s.worst })), randomSetsOfKstar: { draws: 200, median: rE[100], p05: rE[10], p95: rE[189] } });
    console.log((ref.mass * 100).toFixed(2).padStart(6) + '%  ' + ref.text.padEnd(34) + ' set 1 E ' + sets[0].E.toFixed(3) + ' M ' + sets[0].M.toFixed(3) + ', set 2 E ' + sets[1].E.toFixed(3) + ' M ' + sets[1].M.toFixed(3) + '; random ' + FS.K + ' flops: E median ' + rE[100].toFixed(3));
  });
  W(path.join(genDir, 'general.json'), { plan: 'plan-5.30.json item10_flopset reportedNotDeciding (generality)', K: FS.K, rule: 'reported, not deciding', pots: rows });
}

// ---------------- after the S10 result (disclosed as such; deciding nothing): what the sets are made of ----------------
// the share of the raw weight (22,100 flops) by texture: paired or not, suits, highest card; all flops against every set
function composition(flopsetFile, out) {
  const FS = J(flopsetFile), byText = new Map(FLOPS.map((f, i) => [flopText(f), i])), keys = ['paired', 'suits', 'high'];
  const share = (list) => { const o = {}; for (const [fi, w] of list) for (const k of keys) { const t = k + ': ' + FLOPS[fi].tags[k]; o[t] = (o[t] || 0) + w / 22100; } return o; };
  const all = share(FLOPS.map((f, i) => [i, f.w])), tags = Object.keys(all).sort(), rows = {};
  for (const s of FS.allSizes) rows[s.K] = s.sets.map(st => share(st.map(([t, w]) => [byText.get(t), w])));
  const res = { note: 'written after the S10 result was seen; describes the sets, decides nothing', allFlops: all, bySize: rows };
  if (out) W(out, res);
  console.log('share of the raw weight (%)'.padEnd(30) + 'all  ' + Object.keys(rows).map(K => ('K ' + K + ' set 1/2').padEnd(15)).join(''));
  for (const t of tags) console.log(t.padEnd(30) + (all[t] * 100).toFixed(1).padStart(5) + '  ' + Object.keys(rows).map(K => rows[K].map(r => ((r[t] || 0) * 100).toFixed(1).padStart(5)).join(' /').padEnd(15)).join(''));
  return res;
}

// ---------------- item 11: the flop solves (tools/pf519.js flopJob, unchanged) ----------------
const BENCH_KEY = '3:Raise 2|5:Call 1', potId = (k) => k.replace(/[^A-Za-z0-9]+/g, '_');
const P11_DRAWS = [1, 51, 101];   // draw 1 of set A, of set B and of set H (5.26 numbering)
function jobsOf(flopsetFile, refsFile, flops526File) {
  const ref = J(refsFile)[BENCH_KEY], FS = J(flopsetFile), fl = J(flops526File).flops, jobs = [];
  for (const d of P11_DRAWS) { const f = fl.find(x => x.draw === d); jobs.push({ id: 'P11-' + potId(BENCH_KEY) + '-' + f.set + String(f.draw).padStart(3, '0'), ref, cards: f.cards, w: 1, part: 'P11', draw: d }); }
  for (const st of FS.sets) for (const f of st.flops) jobs.push({ id: 'S' + st.set + '-' + String(f.index).padStart(4, '0') + '-' + f.text, ref, cards: f.cards, w: 1, part: 'set' + st.set, index: f.index, weight: f.weight });
  return { ref, FS, fl, jobs };
}
function solve(dir, flopsetFile, refsFile, flops526File) {
  const { jobs } = jobsOf(flopsetFile, refsFile, flops526File);
  const N = Math.max(1, Math.min(6, +process.env.PF530_JOBS || 3)), out = path.join(dir, 'flops'); fs.mkdirSync(out, { recursive: true });
  const todo = jobs.filter(j => !fs.existsSync(path.join(out, j.id + '.json'))), t0 = Date.now();
  console.log(jobs.length + ' flop solves, ' + (jobs.length - todo.length) + ' done already, ' + N + ' at a time');
  return new Promise((resolve, reject) => {
    let running = 0, k = 0, done = 0, failed = null;
    const next = () => {
      if (failed) { if (!running) reject(failed); return; }
      if (k >= todo.length) { if (!running) resolve(); return; }
      while (running < N && k < todo.length) {
        const j = todo[k++], jf = path.join(out, j.id + '.job'), of = path.join(out, j.id + '.json');
        W(jf, { id: j.id, ref: j.ref, cards: j.cards, w: 1 }); running++;
        cp.execFile(process.execPath, [require.resolve('./pf519.js'), 'flop', jf, of + '.tmp'], { maxBuffer: 1 << 26 }, (err, so, se) => {
          running--;
          if (err) failed = new Error('flop solve ' + j.id + ' failed: ' + (se || err.message));
          else {
            fs.renameSync(of + '.tmp', of); fs.unlinkSync(jf); done++; const r = J(of), el = (Date.now() - t0) / 1000;
            console.log('  ' + j.id + ' ' + r.hands.join('x') + ' hands, ' + r.iterations + ' it, ' + r.exploitabilityPctPot.toFixed(3) + '% pot, ' + r.seconds.toFixed(0) + ' s   [' + done + '/' + todo.length + ', about ' + ((todo.length - done) * el / done / 60).toFixed(0) + ' min left]');
          }
          next();
        });
      }
    };
    next();
  });
}

// ---------------- item 11: rules P11, V11 and A11 ----------------
// set-5.30-v1: num and den of every flop result summed with its weight; share = 0.5 + num / den / pot (candidate classes)
function aggW(ref, res, weights) {
  const o = {};
  for (const p of [ref.oop, ref.ip]) {
    const num = new Float64Array(NC), den = new Float64Array(NC);
    res.forEach((r, q) => { const v = weights ? weights[q] : 1, a = r.num[p], b = r.den[p]; for (let h = 0; h < NC; h++) { num[h] += v * a[h]; den[h] += v * b[h]; } });
    o[p] = Array.from(num, (x, h) => (den[h] > 1e-9 && ref.seats[p].cand[h] ? 0.5 + x / den[h] / ref.pot : null));
  }
  return o;
}
// weighted error (5.26 werr): weight pi(h) reach_p(h) over the classes where both values exist; per player and the two averaged
function werrP(ref, a, b, sq) {
  const per = [ref.oop, ref.ip].map(p => {
    const st = ref.seats[p]; let s = 0, d = 0;
    for (let h = 0; h < NC; h++) { const x = a[p][h], y = b[p][h]; if (x == null || y == null || !Number.isFinite(x) || !Number.isFinite(y)) continue; const w = pi[h] * st.reach[h], e = x - y; s += w * (sq ? e * e : Math.abs(e)); d += w; }
    return d > 0 ? s / d : 0;
  });
  return { both: (per[0] + per[1]) / 2, oop: per[0], ip: per[1] };
}
const werr = (ref, a, b, sq) => werrP(ref, a, b, sq).both;
function bench(dir, flopsetFile, refsFile, flops526File, refDir) {
  const P26 = require('./pf526.js'), { ref, FS, fl, jobs } = jobsOf(flopsetFile, refsFile, flops526File), out = path.join(dir, 'flops');
  const RF = (f) => J(path.join(refDir, potId(BENCH_KEY) + '-' + f.set + String(f.draw).padStart(3, '0') + '.json'));
  // P11: draws 1 of A, B and H solved again must give the stored num and den, number for number
  const p11 = jobs.filter(j => j.part === 'P11').map(j => {
    const a = J(path.join(out, j.id + '.json')), b = RF(fl.find(x => x.draw === j.draw)); let diff = 0, n = 0, same = a.iterations === b.iterations;
    for (const p of [ref.oop, ref.ip]) for (const k of ['num', 'den']) for (let h = 0; h < NC; h++) { const x = a[k][p][h], y = b[k][p][h]; if (x !== y) { same = false; diff = Math.max(diff, Math.abs(x - y)); } n++; }
    return { draw: j.draw, flop: b.cards.map(EM.cardStr).join(''), numbersCompared: n, identical: same, largestDifference: diff, iterations: [a.iterations, b.iterations] };
  });
  const p11pass = p11.every(x => x.identical);
  console.log('P11: ' + p11.map(x => 'draw ' + x.draw + ' ' + x.flop + (x.identical ? ' identical' : ' DIFFERENT (largest ' + x.largestDifference.toExponential(2) + ')')).join('; ') + (p11pass ? '  PASS' : '  FAIL'));
  if (!p11pass) { W(path.join(dir, 'bench.json'), { rule: 'P11', p11, pass: false, note: 'the reference must be solved again on this machine (plan item11 P11_precondition)' }); process.exit(1); }
  const setRes = FS.sets.map(st => { const js = jobs.filter(j => j.part === 'set' + st.set); return { res: js.map(j => J(path.join(out, j.id + '.json'))), w: js.map(j => j.weight) }; });
  const R = fl.map(f => RF(f)), est = { [ref.oop]: ref.seats[ref.oop].est, [ref.ip]: ref.seats[ref.ip].est };
  const u = setRes.map(s => aggW(ref, s.res, s.w)), uR = aggW(ref, R, null);
  // fit-5.26-v1 on each set, with flop weights v_f (reported, not deciding)
  const predOf = (th) => { const S = P26.potShape(ref, ref.kb), o = {}; for (const s of S.seats) o[s.p] = Array.from(P26.familyShares(th, s.sign, s.ro)); return o; };
  const fits = u.map(ui => { const f = P26.lmFit(ref, ui); return { theta: f.theta, iterations: f.iterations, pred: predOf(f.theta) }; });
  const preds = { set1: u[0], set2: u[1], fit1: fits[0].pred, fit2: fits[1].pred };
  const stat = (res) => { const r = aggW(ref, res, null), o = { e: werr(ref, est, r, true) }; for (const [k, p] of Object.entries(preds)) o[k] = werr(ref, p, r, true); return o; };
  const pt = stat(R), rnd = mulberry32(SEED_BOOT), B = 2000, D = { set1: [], set2: [], fit1: [], fit2: [] };
  for (let b = 0; b < B; b++) {
    const s = []; for (let i = 0; i < R.length; i++) s.push(R[Math.floor(rnd() * R.length)]);
    const st = stat(s); for (const k of Object.keys(D)) D[k].push(st.e - st[k]);
  }
  const ci = (v) => { const s = v.slice().sort((a, b) => a - b); return [s[Math.floor(0.025 * B)], s[Math.ceil(0.975 * B) - 1]]; };
  const Dout = Object.fromEntries(Object.keys(D).map(k => [k, { point: pt.e - pt[k], ci95: ci(D[k]) }]));
  const v11 = Dout.set1.ci95[0] > 0 && Dout.set2.ci95[0] > 0;
  const m12 = werr(ref, u[0], u[1], true), m1e = werr(ref, u[0], est, true), m2e = werr(ref, u[1], est, true), a11 = m12 < Math.min(m1e, m2e);
  const vals = { u1: u[0], u2: u[1], uR, e: est }, names = Object.keys(vals), pairs = [];
  for (let i = 0; i < names.length; i++) for (let k = i + 1; k < names.length; k++) pairs.push({ pair: names[i] + '-' + names[k], mse: werrP(ref, vals[names[i]], vals[names[k]], true), mae: werrP(ref, vals[names[i]], vals[names[k]], false) });
  const odd = R.filter((_, i) => fl[i].draw % 2 === 1), even = R.filter((_, i) => fl[i].draw % 2 === 0), hO = aggW(ref, odd, null), hE = aggW(ref, even, null);
  const solveStats = (rs) => ({ solves: rs.length, iterations: [Math.min(...rs.map(r => r.iterations)), Math.max(...rs.map(r => r.iterations))], largestExploitabilityPctPot: Math.max(...rs.map(r => r.exploitabilityPctPot)), meanSeconds: rs.reduce((a, r) => a + r.seconds, 0) / rs.length });
  const res = { plan: 'plan-5.30.json item11_benchmark', method: 'set-5.30-v1', flopset: 'flopset-5.30-v1', pot: ref.text, key: BENCH_KEY, K: FS.K, referenceFlops: R.length,
    p11: { pass: p11pass, draws: p11 },
    mse: { e_uR: pt.e, u1_uR: pt.set1, u2_uR: pt.set2, fit1_uR: pt.fit1, fit2_uR: pt.fit2 },
    V11: { rule: 'D_i = MSE(e, u_R) - MSE(u_i, u_R); PASS if both 95% lower bounds > 0', bootstrap: { resamples: B, seed: SEED_BOOT, over: 'the ' + R.length + ' reference flops' }, D1: Dout.set1, D2: Dout.set2, pass: v11 },
    A11: { rule: 'PASS if MSE(u1, u2) < min(MSE(u1, e), MSE(u2, e))', mse_u1_u2: m12, mse_u1_e: m1e, mse_u2_e: m2e, pass: a11 },
    verdict: v11 && a11 ? 'PASS' : 'FAIL',
    reportedNotDeciding: { pairs, referenceHalves: { flops: [odd.length, even.length], mse: werrP(ref, hO, hE, true), mae: werrP(ref, hO, hE, false) },
      fit526WithFlopWeights: fits.map((f, i) => ({ set: i + 1, theta: f.theta, lmIterations: f.iterations, D: Dout['fit' + (i + 1)], maeToReference: werrP(ref, f.pred, uR, false) })),
      solves: { set1: solveStats(setRes[0].res), set2: solveStats(setRes[1].res), p11: solveStats(p11.map((x, i) => J(path.join(out, jobs[i].id + '.json')))), reference: solveStats(R) } },
    values: { u1: u[0], u2: u[1], uR, e: est } };
  W(path.join(dir, 'bench.json'), res);
  const f4 = (x) => (x * 1e4).toFixed(2), pts = (x) => (x * 100).toFixed(2);
  console.log(ref.text + ', sets of ' + FS.K + ' flops against the ' + R.length + ' reference flops (MSE x 1e4):');
  console.log('  estimate ' + f4(pt.e) + '   set 1 ' + f4(pt.set1) + '   set 2 ' + f4(pt.set2) + '   (fit on set 1 ' + f4(pt.fit1) + ', set 2 ' + f4(pt.fit2) + ')');
  console.log('  V11: D1 ' + f4(Dout.set1.point) + ' [' + Dout.set1.ci95.map(f4).join(', ') + '], D2 ' + f4(Dout.set2.point) + ' [' + Dout.set2.ci95.map(f4).join(', ') + ']  ' + (v11 ? 'PASS' : 'FAIL'));
  console.log('  A11: MSE(u1, u2) ' + f4(m12) + ' against MSE(u1, e) ' + f4(m1e) + ', MSE(u2, e) ' + f4(m2e) + '  ' + (a11 ? 'PASS' : 'FAIL'));
  for (const p of pairs) console.log('    ' + p.pair.padEnd(6) + ' mean absolute ' + pts(p.mae.both) + ' points (' + pts(p.mae.oop) + ' / ' + pts(p.mae.ip) + ')');
  console.log('  reference halves (82 + 82): ' + pts(res.reportedNotDeciding.referenceHalves.mae.both) + ' points apart');
  console.log('Item 11: ' + res.verdict);
  return res;
}

// ---------------- after item 11: the shared error of the two sets (decides nothing) ----------------
// On exact equity: each set, the reference flops and the other set against all flops, and the correlation of the two sets'
// signed errors. On the solved values of item 11: the correlation of u1 - uR and u2 - uR. Weight pi(h) reach_p(h).
function bias(eqDir, flopsetFile, refsFile, flops526File, benchFile, refDir, out) {
  const E = loadEquity(eqDir), ref = J(refsFile)[BENCH_KEY], FS = J(flopsetFile), B = J(benchFile);
  const q = E.meta.pots.findIndex(pm => pm.key === BENCH_KEY); if (q < 0) throw new Error('the equity file has no ' + BENCH_KEY);
  const fl = J(flops526File).flops.map(f => indexOfCards(f.cards)), one = fl.map(() => 1);
  const S = FS.sets.map(st => ({ f: st.flops.map(x => x.index), w: st.flops.map(x => x.weight) }));
  const exact = exactOf(E, q, false), val = (f, w) => [0, 1].map(s => avg(E, 1 + 2 * q + s, f, w, false));
  const v1 = val(S[0].f, S[0].w), v2 = val(S[1].f, S[1].w), vR = val(fl, one);
  const err = (f, w, X) => { const r = potError(E, ref, q, f, w, X, false); return { E: r.E, M: r.M, worst: r.worst }; };
  const corr = (A, Bv, X) => {   // weighted correlation of A - X and B - X over the candidate classes of both players
    let n = 0, a2 = 0, b2 = 0;
    [ref.oop, ref.ip].forEach((p, s) => { const st = ref.seats[p]; for (let h = 0; h < NC; h++) { const a = A(s, p, h), b = Bv(s, p, h), x = X(s, p, h); if (!st.cand[h] || a == null || b == null || x == null) continue; const w = pi[h] * st.reach[h]; n += w * (a - x) * (b - x); a2 += w * (a - x) * (a - x); b2 += w * (b - x) * (b - x); } });
    return n / Math.sqrt(a2 * b2);
  };
  const exactPart = {
    note: 'range against range equity by class at the benchmark pot, chart E ranges; E and M in points',
    set1_vs_allFlops: err(S[0].f, S[0].w, exact), set2_vs_allFlops: err(S[1].f, S[1].w, exact), reference164_vs_allFlops: err(fl, one, exact),
    set1_vs_set2: err(S[0].f, S[0].w, v2), set1_vs_reference164: err(S[0].f, S[0].w, vR), set2_vs_reference164: err(S[1].f, S[1].w, vR),
    correlationOfSignedErrors_vs_allFlops: corr((s, p, h) => v1[s][h], (s, p, h) => v2[s][h], (s, p, h) => exact[s][h]),
    correlationOfSignedErrors_vs_reference164: corr((s, p, h) => v1[s][h], (s, p, h) => v2[s][h], (s, p, h) => vR[s][h]) };
  const V = B.values, solvedPart = {
    note: 'solved values of item 11 (bench.json): u1, u2 against uR, the 164 reference flops',
    correlationOfSignedErrors_u1_u2_vs_uR: corr((s, p, h) => V.u1[p][h], (s, p, h) => V.u2[p][h], (s, p, h) => V.uR[p][h]),
    mse_u1_uR: B.mse.u1_uR, mse_u2_uR: B.mse.u2_uR, mse_u1_u2: B.A11.mse_u1_u2,
    mse_referenceHalves: B.reportedNotDeciding.referenceHalves.mse.both,
    note2: 'if the two halves of the reference are independent draws, the noise of uR itself is about a quarter of mse_referenceHalves' };
  // a rough split, resting on two assumptions: the error of uR is independent of the sets' errors, and its size is a quarter of
  // the squared difference of the two reference halves (two independent halves of 82 flops each)
  const n2 = solvedPart.mse_referenceHalves / 4, c12 = solvedPart.correlationOfSignedErrors_u1_u2_vs_uR * Math.sqrt(B.mse.u1_uR * B.mse.u2_uR);
  const b1 = B.mse.u1_uR - n2, b2 = B.mse.u2_uR - n2, s12 = c12 - n2;
  solvedPart.roughSplit = { assumptions: 'the error of uR is independent of the sets\' errors and is a quarter of the halves\' squared difference',
    mse_uR_truth: n2, mse_u1_truth: b1, mse_u2_truth: b2, mse_e_truth: B.mse.e_uR - n2, sharedErrorCovariance: s12, correlationOfTheSetsOwnErrors: s12 / Math.sqrt(b1 * b2) };
  // fixed sets against random 5.26 sets of 50 to 64 flops, each measured against the other reference flops (held out)
  let heldOut = null;
  if (refDir) {
    const all = J(flops526File).flops, RF = (f) => J(path.join(refDir, potId(BENCH_KEY) + '-' + f.set + String(f.draw).padStart(3, '0') + '.json'));
    const R = all.map(RF), part = (keep) => R.filter((_, i) => keep(all[i].set)), mse = (a, b) => werr(ref, a, b, true);
    heldOut = ['A', 'B', 'H'].map(t => { const rs = part(x => x === t), rest = part(x => x !== t), uRest = aggW(ref, rest, null);
      return { randomSet: t, flops: rs.length, against: rest.length + ' other reference flops', mse_random: mse(aggW(ref, rs, null), uRest), mse_set1: mse(V.u1, uRest), mse_set2: mse(V.u2, uRest), mse_e: mse(V.e, uRest) }; });
  }
  const res = { note: 'written after the item 11 result was seen; it decides nothing', exactEquity: exactPart, solvedValues: solvedPart, fixedAgainstRandomSets: heldOut };
  if (out) W(out, res);
  const f3 = (x) => x.toFixed(3), f2 = (x) => (x * 1e4).toFixed(2);
  console.log('exact equity (E, points): set 1 vs all ' + f3(exactPart.set1_vs_allFlops.E) + ', set 2 vs all ' + f3(exactPart.set2_vs_allFlops.E) + ', 164 reference flops vs all ' + f3(exactPart.reference164_vs_allFlops.E));
  console.log('  set 1 vs set 2 ' + f3(exactPart.set1_vs_set2.E) + '; set 1 vs reference ' + f3(exactPart.set1_vs_reference164.E) + ', set 2 vs reference ' + f3(exactPart.set2_vs_reference164.E));
  console.log('  correlation of the two sets\' signed errors: against all flops ' + f3(exactPart.correlationOfSignedErrors_vs_allFlops) + ', against the reference ' + f3(exactPart.correlationOfSignedErrors_vs_reference164));
  console.log('solved values: correlation of u1 - uR and u2 - uR ' + f3(solvedPart.correlationOfSignedErrors_u1_u2_vs_uR) + '; MSE x 1e4: u1-uR ' + f2(solvedPart.mse_u1_uR) + ', u2-uR ' + f2(solvedPart.mse_u2_uR) + ', u1-u2 ' + f2(solvedPart.mse_u1_u2) + ', reference halves ' + f2(solvedPart.mse_referenceHalves));
  const rs = solvedPart.roughSplit;
  console.log('rough split (MSE x 1e4 against the all-flop value): uR ' + f2(rs.mse_uR_truth) + ', u1 ' + f2(rs.mse_u1_truth) + ', u2 ' + f2(rs.mse_u2_truth) + ', e ' + f2(rs.mse_e_truth) + '; shared ' + f2(rs.sharedErrorCovariance) + ', correlation of the sets\' own errors ' + f3(rs.correlationOfTheSetsOwnErrors));
  if (heldOut) for (const h of heldOut) console.log('against the ' + h.against + ' (MSE x 1e4): random set ' + h.randomSet + ' (' + h.flops + ') ' + f2(h.mse_random) + ', set 1 ' + f2(h.mse_set1) + ', set 2 ' + f2(h.mse_set2) + ', estimate ' + f2(h.mse_e));
  return res;
}

module.exports = { bias, composition, bench, solve, p10, sets, general, aggW, werrP, jobsOf, flopEquity, potRanges, avg, potError, kmedoids, pools, embedding, loadEquity, mulberry32, esDraw, FLOPS, KS, NC, indexOfCards };

if (require.main === module) {
  const [cmd, a, b, c, d, e] = process.argv.slice(2);
  const run = async () => {
    if (cmd === 'equity-worker') equityWorker(a, b);
    else if (cmd === 'equity') await equity(a, b, c);
    else if (cmd === 'p10') p10(a, b);
    else if (cmd === 'sets') sets(a, b, c);
    else if (cmd === 'pots') potsCmd(a, b, c);
    else if (cmd === 'general') general(a, b, c);
    else if (cmd === 'composition') composition(a, b);
    else if (cmd === 'solve') await solve(a, b, c, d);
    else if (cmd === 'bench') bench(a, b, c, d, e);
    else if (cmd === 'bias') bias(a, b, c, d, e, process.argv[8] === '-' ? null : process.argv[8], process.argv[9]);
    else { console.error('usage: see the head of this file'); process.exit(2); }
  };
  run().catch(e => { console.error(e.stack || e.message); process.exit(1); });
}
