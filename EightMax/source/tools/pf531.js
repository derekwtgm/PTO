// EightMax 5.31: Stage 0 of EXTENSION-PROPOSAL-5.30.md (plan-5.31.json): the stratified fixed flop set flopset-5.31-v1.
//
// flopset-5.31-v1 is flopset-5.30-v1 (tools/pf530.js, unchanged) with the k-medoids run inside four texture strata (paired,
// monotone, two-tone, rainbow), each stratum keeping its share of the 22,100 raw flops. Item 10 (P10, S10) and the
// generality check are run again on it from the stored exact equities of 5.30 (after a bit-for-bit spot check), item 11
// (P11, V11, A11) again against the same 164 reference flops, and decision D531 picks the set later work would use.
//
//   node pf531.js spotcheck <eq dir> <refs.json> [out.json]          20 flop classes (seed 5310001) computed again, bit for bit
//   node pf531.js sets      <eq dir> <flops-5.26.json> <refs.json> <out dir> <kit530 flopset.json>
//                                                                   flopset-5.31-v1 at every size, P10, S10, the comparisons
//   node pf531.js general   <gen eq dir> <flopset.json> <pots.json> <out.json>   the generality check on the sets of size K*
//   node pf531.js solve     <dir> <flopset.json> <refs.json> <flops-5.26.json>   item 11 solves (tools/pf530.js solve, resumable)
//   node pf531.js bench     <dir> <flopset.json> <refs.json> <flops-5.26.json> <ref-flops-dir>   P11, V11, A11 (tools/pf530.js bench)
//   node pf531.js same530   <dir> <flopset.json> <flopset-5.30.json> <5.30 flops dir> [out.json]   flops in both sets: identical?
//   node pf531.js decide    <item10.json> <bench.json> <out.json>    decision D531
//
// Environment: PF530_JOBS (parallel flop solves, default 3, at most 6).
'use strict';
const P = require('./pf530.js');
const EM = require('./loadlib.js');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { FLOPS, KS, NC } = P, NF = FLOPS.length;
const E_MAX = 0.25, M_MAX = 1.0, SEED_RANDOM = 5300003, SEED_SPOT = 5310001, TOTAL = 22100;
const E530 = [1.263183576784447, 1.3501780368192278];   // exact E of sets 1 and 2 of flopset-5.30-v1 at K* = 64 (plan-5.31.json item5_decision)
const pi = EM.initPushFoldTables().pi;
const J = (f) => JSON.parse(fs.readFileSync(f, 'utf8')), W = (f, o) => fs.writeFileSync(f, JSON.stringify(o));
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const flopText = (f) => f.cards.map(EM.cardStr).join('');
const ALL_IDX = FLOPS.map((_, i) => i), ALL_W = FLOPS.map(f => f.w);
const exactOf = (E, q, second) => [0, 1].map(s => P.avg(E, 1 + 2 * q + s, ALL_IDX, ALL_W, second));

// ---------------- the strata and the allocation of K ----------------
const STRATA = ['paired', 'monotone', 'two-tone', 'rainbow'];
function stratumOf(f) {
  if (f.tags.paired !== 'Unpaired') return 'paired';
  return f.tags.suits === 'Monotone' ? 'monotone' : f.tags.suits === 'Two-tone' ? 'two-tone' : 'rainbow';
}
const STRATUM = FLOPS.map(stratumOf);
const STRATUM_W = Object.fromEntries(STRATA.map(s => [s, FLOPS.reduce((a, f, i) => a + (STRATUM[i] === s ? f.w : 0), 0)]));
// largest remainder (Hamilton): floors of K * W_s / 22,100, then one more to the largest remainders (ties in stratum order)
function allocation(K) {
  const num = STRATA.map(s => K * STRATUM_W[s]), fl = num.map(x => Math.floor(x / TOTAL)), rem = num.map((x, i) => x - fl[i] * TOTAL);
  let left = K - fl.reduce((a, b) => a + b, 0);
  const order = STRATA.map((_, i) => i).sort((a, b) => rem[b] - rem[a] || a - b);
  for (let k = 0; k < left; k++) fl[order[k]]++;
  return Object.fromEntries(STRATA.map((s, i) => [s, fl[i]]));
}

// ---------------- the weighted k-medoids of tools/pf530.js, with the population restricted to `pop` ----------------
// Same greedy build, swap sweeps, tie rules and stopping rule; the objective sums over the flops of `pop` only, and every
// flop of `pop` goes to its nearest chosen flop (ties to the lower EM.flopsAll index). With pop = all flops it is pf530's.
function kmedoidsIn(X, pool, K, pop) {
  const dim = 2 * NC, Pn = pool.length, Q = pop.length, dist = new Float64Array(Pn * Q);
  for (let a = 0; a < Pn; a++) { const xa = pool[a] * dim; for (let q = 0; q < Q; q++) { const xf = pop[q] * dim; let s = 0; for (let d = 0; d < dim; d++) { const t = X[xa + d] - X[xf + d]; s += t * t; } dist[a * Q + q] = Math.sqrt(s); } }
  const w = pop.map(f => FLOPS[f].w), inSet = new Uint8Array(Pn), set = [];
  const near = new Float64Array(Q).fill(Infinity);
  for (let k = 0; k < K; k++) {
    let best = -1, bestObj = Infinity;
    for (let a = 0; a < Pn; a++) {
      if (inSet[a]) continue; let o = 0; const row = a * Q;
      for (let q = 0; q < Q; q++) { const d = dist[row + q]; o += w[q] * (d < near[q] ? d : near[q]); }
      if (o < bestObj) { bestObj = o; best = a; }
    }
    inSet[best] = 1; set.push(best); for (let q = 0; q < Q; q++) { const d = dist[best * Q + q]; if (d < near[q]) near[q] = d; }
  }
  const objective = () => { let o = 0; for (let q = 0; q < Q; q++) { let m = Infinity; for (const a of set) { const d = dist[a * Q + q]; if (d < m) m = d; } o += w[q] * m; } return o; };
  let obj = objective(), sweeps = 0;
  for (; sweeps < 200; sweeps++) {
    const d1 = new Float64Array(Q), d2 = new Float64Array(Q), n1 = new Int32Array(Q);
    for (let q = 0; q < Q; q++) { let a1 = Infinity, a2 = Infinity, i1 = -1; for (const a of set) { const d = dist[a * Q + q]; if (d < a1) { a2 = a1; a1 = d; i1 = a; } else if (d < a2) a2 = d; } d1[q] = a1; d2[q] = a2; n1[q] = i1; }
    let bestGain = 0, bm = -1, bc = -1;
    for (const m of set) for (let c = 0; c < Pn; c++) {
      if (inSet[c]) continue; let o = 0; const row = c * Q;
      for (let q = 0; q < Q; q++) { const dc = dist[row + q], base = n1[q] === m ? d2[q] : d1[q]; o += w[q] * (dc < base ? dc : base); }
      const gain = obj - o; if (gain > bestGain) { bestGain = gain; bm = m; bc = c; }
    }
    if (!(bestGain > 1e-12 * obj)) break;
    set[set.indexOf(bm)] = bc; inSet[bm] = 0; inSet[bc] = 1; obj = objective();
  }
  const members = set.map(a => pool[a]).sort((x, y) => x - y), ai = members.map(fi => pool.indexOf(fi)), v = new Float64Array(K), assign = new Int32Array(Q);
  for (let q = 0; q < Q; q++) { let m = Infinity, b = -1; ai.forEach((a, k) => { const d = dist[a * Q + q]; if (d < m) { m = d; b = k; } }); v[b] += w[q]; assign[q] = b; }
  return { flops: members, weights: Array.from(v), objective: obj, sweeps, assign: Array.from(assign) };
}
// flopset-5.31-v1 of size K from one pool: the k-medoids inside every stratum, K_s flops each
function stratified(X, pool, K) {
  const alloc = allocation(K), parts = [];
  for (const s of STRATA) {
    const poolS = pool.filter(i => STRATUM[i] === s), popS = ALL_IDX.filter(i => STRATUM[i] === s);
    const r = kmedoidsIn(X, poolS, alloc[s], popS);
    parts.push({ stratum: s, K: alloc[s], objective: r.objective, sweeps: r.sweeps, flops: r.flops, weights: r.weights });
  }
  const all = parts.flatMap(p => p.flops.map((fi, q) => ({ fi, w: p.weights[q], s: p.stratum }))).sort((a, b) => a.fi - b.fi);
  return { flops: all.map(x => x.fi), weights: all.map(x => x.w), strata: all.map(x => x.s), objective: parts.reduce((a, p) => a + p.objective, 0), parts: parts.map(p => ({ stratum: p.stratum, K: p.K, objective: p.objective, sweeps: p.sweeps })) };
}

// ---------------- the spot check of the stored equities ----------------
function spotcheck(eqDir, refsFile, out) {
  const E = P.loadEquity(eqDir), R = J(refsFile);
  if (sha(fs.readFileSync(refsFile)) !== E.meta.refsSha256) throw new Error('the ranges file is not the one the equities were computed from');
  const refs = E.meta.pots.map(pm => R[pm.key]), ranges = [new Float64Array(1326).fill(1), ...refs.flatMap(P.potRanges)], nJ = ranges.length;
  if (1 + 2 * refs.length !== nJ || E.meta.perFlop !== NC + 3 * NC * nJ) throw new Error('layout');
  const rnd = P.mulberry32(SEED_SPOT), keys = FLOPS.map((_, i) => ({ i, u: rnd() })).sort((a, b) => a.u - b.u || a.i - b.i), pick = keys.slice(0, 20).map(k => k.i).sort((a, b) => a - b);
  let numbers = 0, differ = 0; const t0 = Date.now();
  for (const fi of pick) {
    const r = P.flopEquity(FLOPS[fi].cards, ranges);
    const cmp = (a, b) => { for (let h = 0; h < NC; h++) { numbers++; if (!Object.is(a[h], b[h])) differ++; } };
    cmp(r.cnt, E.cnt(fi)); for (let j = 0; j < nJ; j++) { cmp(r.N[j], E.N(fi, j)); cmp(r.D[j], E.D(fi, j)); cmp(r.S2[j], E.S2(fi, j)); }
  }
  const res = { rule: 'plan-5.31.json inputs.spotCheck', seed: SEED_SPOT, file: E.meta.binSha256, pots: E.meta.pots.length, ranges: nJ, flops: pick.map(fi => flopText(FLOPS[fi])), numbersCompared: numbers, numbersDifferent: differ, pass: differ === 0, seconds: (Date.now() - t0) / 1000 };
  if (out) W(out, res);
  console.log('spot check of ' + E.meta.binSha256.slice(0, 16) + ' (' + E.meta.pots.length + ' pots, ' + nJ + ' ranges): 20 flops, ' + numbers + ' numbers, ' + differ + ' different  ' + (res.pass ? 'PASS' : 'FAIL') + ' (' + res.seconds.toFixed(0) + ' s)');
  return res;
}

// ---------------- the errors by class, and the correlation of two sets' errors ----------------
function classErrors(E, ref, q, flops, weights, exact) {
  const Y = [0, 1].map(s => P.avg(E, 1 + 2 * q + s, flops, weights, false)), rows = [];
  [ref.oop, ref.ip].forEach((p, s) => { const st = ref.seats[p]; for (let h = 0; h < NC; h++) { if (!st.cand[h] || exact[s][h] == null) continue; rows.push({ s, h, position: st.position, cls: EM.CLASS_NAMES[h], w: pi[h] * st.reach[h], err: Y[s][h] == null ? null : Y[s][h] - exact[s][h] }); } });
  return rows;
}
function worst5(rows) { return rows.filter(r => r.err != null).sort((a, b) => Math.abs(b.err) - Math.abs(a.err) || a.s - b.s || a.h - b.h).slice(0, 5).map(r => ({ class: r.position + ' ' + r.cls, errorPoints: 100 * r.err })); }
function correlation(a, b) {
  let n = 0, x2 = 0, y2 = 0;
  for (let k = 0; k < a.length; k++) { const x = a[k].err, y = b[k].err; if (x == null || y == null) continue; n += a[k].w * x * y; x2 += a[k].w * x * x; y2 += a[k].w * y * y; }
  return n / Math.sqrt(x2 * y2);
}
function describe(flops, weights) {
  let paired = 0, pairedW = 0, aHigh = 0; const byStratum = Object.fromEntries(STRATA.map(s => [s, { flops: 0, weight: 0 }]));
  flops.forEach((fi, q) => { const f = FLOPS[fi], s = STRATUM[fi]; byStratum[s].flops++; byStratum[s].weight += weights[q]; if (s === 'paired') { paired++; pairedW += weights[q]; } if (f.tags.high === 'A-high') aHigh += weights[q]; });
  return { pairedFlops: paired, pairedWeightShare: pairedW / TOTAL, aHighWeightShare: aHigh / TOTAL, byStratum };
}

// ---------------- item 10 again: flopset-5.31-v1 at every size, P10, S10 and the comparisons ----------------
function sets(eqDir, flops526File, refsFile, outDir, kit530File) {
  fs.mkdirSync(outDir, { recursive: true });
  const E = P.loadEquity(eqDir), R = J(refsFile), q0 = 0, ref = R[E.meta.pots[q0].key], X = P.embedding(E);
  const fl526 = J(flops526File).flops, ref164 = fl526.map(f => P.indexOfCards(f.cards)), excluded = new Set(ref164), [pool1, pool2] = P.pools(excluded);
  const exact = exactOf(E, q0, false), exact2 = exactOf(E, q0, true), exactU = P.avg(E, 0, ALL_IDX, ALL_W, false);
  const errOf = (flops, weights) => P.potError(E, ref, q0, flops, weights, exact, false);
  // P10, unchanged (tools/pf530.js p10 writes check-P10.json into the equity folder: run it on a copy of the metadata)
  const p10dir = path.join(outDir, 'p10'); fs.mkdirSync(p10dir, { recursive: true });
  for (const f of ['equity.json', 'equity.bin']) { const t = path.join(p10dir, f); if (!fs.existsSync(t)) fs.symlinkSync(path.resolve(eqDir, f), t); }
  const p10 = P.p10(p10dir, refsFile); fs.copyFileSync(path.join(p10dir, 'check-P10.json'), path.join(outDir, 'check-P10.json')); fs.rmSync(p10dir, { recursive: true, force: true });
  const t0 = Date.now(), bySize = [];
  for (const K of KS) {
    const runs = [pool1, pool2].map(pool => stratified(X, pool, K));
    const ev = runs.map(r => ({ ...errOf(r.flops, r.weights), objective: r.objective }));
    const ce = runs.map(r => classErrors(E, ref, q0, r.flops, r.weights, exact));
    const ok = ev.every(e => e.E <= E_MAX && e.M <= M_MAX);
    bySize.push({ K, runs, ev, qualifies: ok, worst: ce.map(worst5), describe: runs.map(r => describe(r.flops, r.weights)), correlation: correlation(ce[0], ce[1]) });
    console.log('K ' + String(K).padStart(2) + ': set 1 E ' + ev[0].E.toFixed(3) + ' M ' + ev[0].M.toFixed(3) + ' (' + ev[0].worst + '), set 2 E ' + ev[1].E.toFixed(3) + ' M ' + ev[1].M.toFixed(3) + ' (' + ev[1].worst + '); correlation ' + bySize[bySize.length - 1].correlation.toFixed(3) + (ok ? '  qualifies' : '') + '   [' + ((Date.now() - t0) / 1000).toFixed(0) + ' s]');
  }
  const first = bySize.find(b => b.qualifies), Kstar = first ? first.K : 64, met = !!first, chosen = bySize.find(b => b.K === Kstar);
  // flopset-5.30-v1 beside it, from its shipped file (every size): the same descriptions
  const k530 = J(kit530File), byText = new Map(FLOPS.map((f, i) => [flopText(f), i]));
  const beside530 = k530.allSizes.map(s => { const runs = s.sets.map(st => ({ flops: st.map(([t]) => byText.get(t)), weights: st.map(([, w]) => w) })); const ce = runs.map(r => classErrors(E, ref, q0, r.flops, r.weights, exact));
    return { K: s.K, sets: runs.map((r, i) => { const e = errOf(r.flops, r.weights); return { set: i + 1, E: e.E, M: e.M, worst: worst5(ce[i]), ...describe(r.flops, r.weights) }; }), correlation: correlation(ce[0], ce[1]) }; });
  // reported, not deciding: as tools/pf530.js sets, with the same seeds
  const rnd = P.mulberry32(SEED_RANDOM), random = {};
  for (const K of KS) {
    const es = [], ms = [];
    for (let r = 0; r < 1000; r++) { const d = P.esDraw(rnd, K), e = errOf(d, d.map(() => 1)); es.push(e.E); ms.push(e.M); }
    const pct = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
    const fixed = bySize.find(b => b.K === K).ev;
    random[K] = { draws: 1000, E: { p05: pct(es, 0.05), median: pct(es, 0.5), p95: pct(es, 0.95) }, M: { p05: pct(ms, 0.05), median: pct(ms, 0.5), p95: pct(ms, 0.95) }, shareAtLeastAsGoodAsSet: fixed.map(f => es.filter(x => x <= f.E).length / es.length) };
  }
  const sets526 = {}; for (const s of ['A', 'B', 'H']) { const d = fl526.filter(f => f.set === s).map(f => P.indexOfCards(f.cards)); sets526[s] = { flops: d.length, ...errOf(d, d.map(() => 1)) }; }
  sets526.all164 = { flops: ref164.length, ...errOf(ref164, ref164.map(() => 1)) };
  const strat = {}; for (const K of KS) { const s = EM.flopSubset(K), d = s.map(f => P.indexOfCards(f.cards)); strat[K] = { flops: d.length, ...errOf(d, s.map(f => f.w)) }; }
  const second = {}, inSample = {};
  for (const b of bySize) {
    second[b.K] = b.runs.map(r => P.potError(E, ref, q0, r.flops, r.weights, exact2, true));
    inSample[b.K] = b.runs.map(r => { const Y = P.avg(E, 0, r.flops, r.weights, false); let a = 0, m = 0; for (let h = 0; h < NC; h++) { const e = Math.abs(Y[h] - exactU[h]); a += pi[h] * e; m = Math.max(m, e); } return { E: 100 * a, M: 100 * m }; });
  }
  const rnd2 = P.mulberry32(SEED_RANDOM + 1), sm = []; for (let r = 0; r < 200; r++) { const d = P.esDraw(rnd2, Kstar); sm.push(P.potError(E, ref, q0, d, d.map(() => 1), exact2, true).E); } sm.sort((x, y) => x - y);
  const report = { plan: 'plan-5.31.json item2_item10_again (rules P10 and S10 of plan-5.30.json, unchanged)', method: 'flopset-5.31-v1', rule: 'S10', sizes: KS, thresholds: { E: E_MAX, M: M_MAX }, pot: ref.text || E.meta.pots[q0].key,
    equities: { binSha256: E.meta.binSha256 }, P10: p10,
    strata: STRATA.map(s => ({ stratum: s, classes: STRATUM.filter(x => x === s).length, rawWeight: STRATUM_W[s], pool1: pool1.filter(i => STRATUM[i] === s).length, pool2: pool2.filter(i => STRATUM[i] === s).length })),
    allocation: Object.fromEntries(KS.map(K => [K, allocation(K)])),
    pools: { excluded: ref164.length, pool1: pool1.length, pool2: pool2.length },
    bySize: bySize.map(b => ({ K: b.K, qualifies: b.qualifies, correlation: b.correlation, sets: b.ev.map((e, i) => ({ set: i + 1, E: e.E, M: e.M, worst: e.worst, perPlayer: e.perPlayer, objective: e.objective, strata: b.runs[i].parts, worst5: b.worst[i], ...b.describe[i] })) })),
    Kstar, criterionMet: met, beside530, random, sets526, stratified519: strat, secondMoment: second, secondMomentRandomAtKstar: { draws: 200, median: sm[100], p05: sm[10], p95: sm[189] }, equityAgainstRandomHandInSample: inSample, seconds: (Date.now() - t0) / 1000 };
  W(path.join(outDir, 'item10.json'), report);
  const setsOut = { method: 'flopset-5.31-v1', plan: 'plan-5.31.json', K: Kstar, criterionMet: met, totalWeight: TOTAL, strata: STRATA, allocation: allocation(Kstar),
    sets: chosen.runs.map((r, i) => ({ set: i + 1, pool: i + 1, flops: r.flops.map((fi, q) => ({ index: fi, text: flopText(FLOPS[fi]), cards: FLOPS[fi].cards, weight: r.weights[q], classWeight: FLOPS[fi].w, stratum: STRATUM[fi], tags: FLOPS[fi].tags })) })),
    allSizes: bySize.map(b => ({ K: b.K, sets: b.runs.map(r => r.flops.map((fi, q) => [flopText(FLOPS[fi]), r.weights[q]])) })) };
  W(path.join(outDir, 'flopset.json'), setsOut);
  console.log('S10: K* = ' + Kstar + (met ? ' (the smallest size at which both sets meet E <= ' + E_MAX + ' and M <= ' + M_MAX + ')' : ' (NO size met the criterion; 64 by the rule)'));
  for (const b of bySize) { const o = beside530.find(x => x.K === b.K); console.log('  K ' + String(b.K).padStart(2) + '  5.31: E ' + b.ev.map(e => e.E.toFixed(3)).join(' / ') + ', paired flops ' + b.describe.map(d => d.pairedFlops).join(' / ') + ', A-high ' + b.describe.map(d => (100 * d.aHighWeightShare).toFixed(1) + '%').join(' / ') + ', corr ' + b.correlation.toFixed(3) + '   5.30: E ' + o.sets.map(s => s.E.toFixed(3)).join(' / ') + ', paired ' + o.sets.map(s => s.pairedFlops).join(' / ') + ', A-high ' + o.sets.map(s => (100 * s.aHighWeightShare).toFixed(1) + '%').join(' / ') + ', corr ' + o.correlation.toFixed(3)); }
  for (const K of KS) console.log('  random sets of ' + K + ': E median ' + random[K].E.median.toFixed(3) + '; share at least as good as set 1 / 2: ' + random[K].shareAtLeastAsGoodAsSet.map(x => (100 * x).toFixed(1) + '%').join(' / '));
  return report;
}

// ---------------- the generality check (tools/pf530.js general, with its output elsewhere) ----------------
function general(genDir, flopsetFile, potsFile, out) {
  const E = P.loadEquity(genDir), R = J(potsFile), FS = J(flopsetFile), rows = [], rnd = P.mulberry32(SEED_RANDOM + 2);
  const draws = Array.from({ length: 200 }, () => P.esDraw(rnd, FS.K));
  E.meta.pots.forEach((pm, q) => {
    const ref = R[pm.key], exact = exactOf(E, q, false);
    const sets = FS.sets.map(st => P.potError(E, ref, q, st.flops.map(f => f.index), st.flops.map(f => f.weight), exact, false));
    const ce = FS.sets.map(st => classErrors(E, ref, q, st.flops.map(f => f.index), st.flops.map(f => f.weight), exact));
    const rE = draws.map(d => P.potError(E, ref, q, d, d.map(() => 1), exact, false).E).sort((x, y) => x - y);
    rows.push({ key: pm.key, text: ref.text, shareOfDeals: ref.mass, sets: sets.map(s => ({ E: s.E, M: s.M, worst: s.worst })), correlation: correlation(ce[0], ce[1]), randomSetsOfKstar: { draws: 200, median: rE[100], p05: rE[10], p95: rE[189] } });
    console.log((ref.mass * 100).toFixed(2).padStart(6) + '%  ' + ref.text.padEnd(34) + ' set 1 E ' + sets[0].E.toFixed(3) + ' M ' + sets[0].M.toFixed(3) + ', set 2 E ' + sets[1].E.toFixed(3) + ' M ' + sets[1].M.toFixed(3) + '; random ' + FS.K + ' flops: E median ' + rE[100].toFixed(3));
  });
  const res = { plan: 'plan-5.31.json item3_generality (tools/pf530.js general, unchanged rule)', method: FS.method, K: FS.K, rule: 'reported, not deciding', equities: E.meta.binSha256, pots: rows };
  W(out, res); return res;
}

// ---------------- item 11 again (tools/pf530.js solve and bench, unchanged) ----------------
function bench(dir, flopsetFile, refsFile, flops526File, refDir) {
  const FS = J(flopsetFile), r = P.bench(dir, flopsetFile, refsFile, flops526File, refDir);
  // tools/pf530.js names its own plan and set in the report; the rules are the same, the set is this one
  const out = { ...r, plan: 'plan-5.31.json item4_item11_again (rules P11, V11 and A11 of plan-5.30.json item11_benchmark, unchanged)', flopset: FS.method };
  W(path.join(dir, 'bench.json'), out); return out;
}
// the flops that flopset-5.31-v1 shares with flopset-5.30-v1: solved again, compared with the stored 5.30 results
function same530(dir, flopsetFile, kit530File, flops530Dir, out) {
  const A = J(flopsetFile), B = J(kit530File), rows = [];
  for (const sa of A.sets) for (const f of sa.flops) for (const sb of B.sets) {
    const g = sb.flops.find(x => x.index === f.index); if (!g) continue;
    const a = J(path.join(dir, 'flops', 'S' + sa.set + '-' + String(f.index).padStart(4, '0') + '-' + f.text + '.json'));
    const b = J(path.join(flops530Dir, 'S' + sb.set + '-' + String(g.index).padStart(4, '0') + '-' + g.text + '.json'));
    let same = a.iterations === b.iterations, n = 0; for (const k of ['num', 'den']) for (const p of Object.keys(b[k])) for (let h = 0; h < NC; h++) { n++; if (a[k][p][h] !== b[k][p][h]) same = false; }
    rows.push({ flop: f.text, set531: sa.set, set530: sb.set, numbersCompared: n, identical: same });
  }
  const res = { note: 'reported, not deciding (plan-5.31.json item4 solves)', flops: rows.length, identical: rows.filter(r => r.identical).length, rows };
  if (out) W(out, res);
  console.log('flops in both flopset-5.30-v1 and flopset-5.31-v1: ' + rows.length + ', solved again and identical to 5.30: ' + res.identical);
  return res;
}

// ---------------- decision D531 ----------------
function decide(item10File, benchFile, out) {
  const t = J(item10File), b = J(benchFile), at = t.bySize.find(x => x.K === t.Kstar), E = at.sets.map(s => s.E);
  const a = b.verdict === 'PASS', below = E.map((e, i) => e < E530[i]), bOk = below.every(Boolean), use = a && bOk;
  const res = { rule: 'plan-5.31.json item5_decision (D531)', Kstar: t.Kstar, item4: { verdict: b.verdict, V11: b.V11.pass, A11: b.A11.pass, P11: b.p11.pass },
    exactE: { flopset531: E, flopset530: E530, belowSetBySet: below }, a, b: bOk, retained: use ? 'flopset-5.31-v1' : 'flopset-5.30-v1',
    why: use ? 'item 4 passed and both sets of flopset-5.31-v1 have a lower exact E than the set of flopset-5.30-v1 from the same pool'
      : (!a ? 'item 4 did not pass' + (bOk ? '' : ', and ') : '') + (!bOk ? 'the exact E of ' + below.map((x, i) => x ? null : 'set ' + (i + 1)).filter(Boolean).join(' and ') + ' of flopset-5.31-v1 is not below that of flopset-5.30-v1 from the same pool' : '') };
  if (out) W(out, res);
  console.log('D531: item 4 ' + b.verdict + '; exact E ' + E.map(x => x.toFixed(3)).join(' / ') + ' against ' + E530.map(x => x.toFixed(3)).join(' / ') + ' -> ' + res.retained + ' (' + res.why + ')');
  return res;
}

module.exports = { STRATA, STRATUM, STRATUM_W, stratumOf, allocation, kmedoidsIn, stratified, spotcheck, classErrors, worst5, correlation, describe, sets, general, bench, same530, decide, E530 };

if (require.main === module) {
  const [cmd, a, b, c, d, e] = process.argv.slice(2);
  const run = async () => {
    if (cmd === 'spotcheck') { const r = spotcheck(a, b, c); if (!r.pass) process.exit(1); }
    else if (cmd === 'sets') sets(a, b, c, d, e);
    else if (cmd === 'general') general(a, b, c, d);
    else if (cmd === 'solve') await P.solve(a, b, c, d);
    else if (cmd === 'bench') bench(a, b, c, d, e);
    else if (cmd === 'same530') same530(a, b, c, d, e);
    else if (cmd === 'decide') decide(a, b, c);
    else { console.error('usage: see the head of this file'); process.exit(2); }
  };
  run().catch(err => { console.error(err.stack || err.message); process.exit(1); });
}
