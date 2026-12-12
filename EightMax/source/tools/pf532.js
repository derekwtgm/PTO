// EightMax 5.32, part 1 (release-5.32/plan-5.32.json): the flop set flopset-5.32-v1, stratified by texture AND by
// high-card group, item 10 (P10, S10), the generality check and item 11 (P11, V11, A11) again on it, and decision D532
// between it and flopset-5.31-v1.
//
// flopset-5.32-v1 is flopset-5.31-v1 (tools/pf531.js, unchanged) with each texture stratum split by the highest card of
// the flop into the groups A (A-high), K (K-high), QJ (Q-high or J-high) and T9 (T-high or 9-high or lower). The flops
// of a texture are allocated to its groups by largest remainder; a group that gets no flop (or whose pool is too small)
// is merged with its neighbour of smaller raw weight and the texture is allocated again (plan part1.item1_flopset).
//
//   node pf532.js strata                                                the strata and the allocation at every size
//   node pf532.js spotcheck <eq dir> <refs.json> [out.json]              20 flop classes (seed 5320002) computed again
//   node pf532.js sets      <eq dir> <flops-5.26.json> <refs.json> <out dir> <kit531 flopset.json> <kit530 flopset.json>
//   node pf532.js general   <gen eq dir> <flopset.json> <pots.json> <out.json>
//   node pf532.js solve     <dir> <flopset.json> <refs.json> <flops-5.26.json>      item 11 solves (tools/pf530.js solve)
//   node pf532.js bench     <dir> <flopset.json> <refs.json> <flops-5.26.json> <ref-flops-dir>
//   node pf532.js same531   <dir> <flopset.json> <flopset-5.31.json> <5.31 flops dir> [out.json]
//   node pf532.js decide    <item10.json> <general.json> <bench.json> <out.json>     decision D532
//
// Environment: PF530_JOBS (parallel flop solves, default 3, at most 6).
'use strict';
const P = require('./pf530.js');
const Q = require('./pf531.js');
const EM = require('./loadlib.js');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { FLOPS, KS, NC } = P, NF = FLOPS.length;
const E_MAX = 0.25, M_MAX = 1.0, SEED_RANDOM = 5300003, SEED_SPOT = 5320002, TOTAL = 22100, K_SET = 64;
// D532 (plan-5.32.json part1.D532): flopset-5.31-v1 at 64 flops, validation/5.31/item10/item10.json and general.json
const E531 = [1.1144560893381907, 1.0800409761662517], G531 = [1.2389176296597701, 1.3199127406605298];
const pi = EM.initPushFoldTables().pi;
const J = (f) => JSON.parse(fs.readFileSync(f, 'utf8')), W = (f, o) => fs.writeFileSync(f, JSON.stringify(o));
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const flopText = (f) => f.cards.map(EM.cardStr).join('');
const ALL_IDX = FLOPS.map((_, i) => i), ALL_W = FLOPS.map(f => f.w);
const exactOf = (E, q, second) => [0, 1].map(s => P.avg(E, 1 + 2 * q + s, ALL_IDX, ALL_W, second));

// ---------------- the strata: texture (pf531) by high-card group ----------------
const TEXTURES = Q.STRATA, GROUPS = ['A', 'K', 'QJ', 'T9'];
const GROUP_OF_HIGH = { 'A-high': 0, 'K-high': 1, 'Q-high': 2, 'J-high': 2, 'T-high': 3, '9-high or lower': 3 };
const TEXTURE = Q.STRATUM, GROUP = FLOPS.map(f => { const g = GROUP_OF_HIGH[f.tags.high]; if (g == null) throw new Error('unknown high card tag ' + f.tags.high); return g; });
// largest remainder (Hamilton) of K over the weights W; ties to the lower index (texture order; higher-card group)
function hamilton(K, Wts) {
  const tot = Wts.reduce((a, b) => a + b, 0), num = Wts.map(w => K * w), fl = num.map(x => Math.floor(x / tot)), rem = num.map((x, i) => x - fl[i] * tot);
  const left = K - fl.reduce((a, b) => a + b, 0), order = Wts.map((_, i) => i).sort((a, b) => rem[b] - rem[a] || a - b);
  for (let k = 0; k < left; k++) fl[order[k]]++;
  return fl;
}
// the groups of texture t at size K: runs of neighbouring high-card groups, each with its allocation. `pools` decides
// the pool-shortage merges (none happen at the plan's sizes; the rule is applied to both pools alike).
// `groups` = 'high' (flopset-5.32-v1) or 'texture' (one group a texture: flopset-5.31-v1)
function textureGroups(t, Kt, pools, groups = 'high') {
  const idx = ALL_IDX.filter(i => TEXTURE[i] === t);
  let G = groups === 'texture' ? [[0, 1, 2, 3]] : GROUPS.map((_, g) => [g]), merges = [];
  const weightOf = (gs) => idx.reduce((a, i) => a + (gs.includes(GROUP[i]) ? FLOPS[i].w : 0), 0);
  const inPool = (gs, pool) => pool.filter(i => TEXTURE[i] === t && gs.includes(GROUP[i])).length;
  for (;;) {
    const w = G.map(weightOf), a = hamilton(Kt, w);
    const bad = G.map((gs, j) => (a[j] === 0 || pools.some(p => inPool(gs, p) < a[j]) ? j : -1)).filter(j => j >= 0);
    if (!bad.length) return { texture: t, K: Kt, merges, groups: G.map((gs, j) => ({ name: gs.map(g => GROUPS[g]).join(''), groups: gs.slice(), K: a[j], rawWeight: w[j], classes: idx.filter(i => gs.includes(GROUP[i])).length, pool: pools.map(p => inPool(gs, p)) })) };
    const j = bad.sort((x, y) => w[x] - w[y] || x - y)[0];
    const nb = [j - 1, j + 1].filter(x => x >= 0 && x < G.length).sort((x, y) => w[x] - w[y] || x - y)[0];
    merges.push({ group: G[j].map(g => GROUPS[g]).join(''), into: G[nb].map(g => GROUPS[g]).join(''), why: a[j] === 0 ? 'no flop' : 'pool too small' });
    const lo = Math.min(j, nb); G.splice(lo, 2, G[lo].concat(G[lo + 1]));
  }
}
function strata(K, pools, groups = 'high') { const A = Q.allocation(K); return TEXTURES.map(t => textureGroups(t, A[t], pools, groups)); }
const stratumName = (t, g) => t + '/' + g.name;

// flopset-5.32-v1 of size K from one pool: the k-medoids of tools/pf531.js inside every stratum (texture, then groups in
// high-card order), K_s flops each. With groups = 'texture' this is tools/pf531.js stratified, bit for bit.
function stratified(X, pool, K, pools, groups = 'high') {
  const parts = [];
  for (const T of strata(K, pools, groups)) for (const g of T.groups) {
    const inS = (i) => TEXTURE[i] === T.texture && g.groups.includes(GROUP[i]);
    const r = Q.kmedoidsIn(X, pool.filter(inS), g.K, ALL_IDX.filter(inS));
    parts.push({ stratum: stratumName(T.texture, g), texture: T.texture, K: g.K, rawWeight: g.rawWeight, objective: r.objective, sweeps: r.sweeps, flops: r.flops, weights: r.weights });
  }
  const all = parts.flatMap(p => p.flops.map((fi, q) => ({ fi, w: p.weights[q], s: p.stratum }))).sort((a, b) => a.fi - b.fi);
  return { flops: all.map(x => x.fi), weights: all.map(x => x.w), strata: all.map(x => x.s), objective: parts.reduce((a, p) => a + p.objective, 0), parts: parts.map(p => ({ stratum: p.stratum, K: p.K, rawWeight: p.rawWeight, objective: p.objective, sweeps: p.sweeps })) };
}

// what a set is made of: pf531's description, plus the weight share of every texture and high-card group
function describe(flops, weights) {
  const d = Q.describe(flops, weights), byHigh = {}, byTH = {};
  flops.forEach((fi, q) => { const h = FLOPS[fi].tags.high, th = TEXTURE[fi] + '/' + GROUPS[GROUP[fi]]; byHigh[h] = (byHigh[h] || 0) + weights[q] / TOTAL; byTH[th] = (byTH[th] || 0) + weights[q] / TOTAL; });
  return { ...d, weightShareByHighCard: byHigh, weightShareByTextureAndGroup: byTH };
}
function allFlopsShares() {
  const byHigh = {}, byTH = {};
  FLOPS.forEach((f, i) => { byHigh[f.tags.high] = (byHigh[f.tags.high] || 0) + f.w / TOTAL; const k = TEXTURE[i] + '/' + GROUPS[GROUP[i]]; byTH[k] = (byTH[k] || 0) + f.w / TOTAL; });
  return { weightShareByHighCard: byHigh, weightShareByTextureAndGroup: byTH };
}

// ---------------- the spot check of the stored equities (tools/pf531.js spotcheck with the 5.32 seed) ----------------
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
  const res = { rule: 'plan-5.32.json part1.inputs.spotCheck', seed: SEED_SPOT, file: E.meta.binSha256, pots: E.meta.pots.length, ranges: nJ, flops: pick.map(fi => flopText(FLOPS[fi])), numbersCompared: numbers, numbersDifferent: differ, pass: differ === 0, seconds: (Date.now() - t0) / 1000 };
  if (out) W(out, res);
  console.log('spot check of ' + E.meta.binSha256.slice(0, 16) + ' (' + E.meta.pots.length + ' pots, ' + nJ + ' ranges): 20 flops, ' + numbers + ' numbers, ' + differ + ' different  ' + (res.pass ? 'PASS' : 'FAIL') + ' (' + res.seconds.toFixed(0) + ' s)');
  return res;
}

// ---------------- item 10 again: flopset-5.32-v1 at every size, P10, S10, beside 5.31 and 5.30 ----------------
function besideKit(E, ref, q0, exact, kitFile) {
  const k = J(kitFile), byText = new Map(FLOPS.map((f, i) => [flopText(f), i]));
  return k.allSizes.map(s => {
    const runs = s.sets.map(st => ({ flops: st.map(([t]) => byText.get(t)), weights: st.map(([, w]) => w) }));
    const ce = runs.map(r => Q.classErrors(E, ref, q0, r.flops, r.weights, exact));
    return { K: s.K, sets: runs.map((r, i) => { const e = P.potError(E, ref, q0, r.flops, r.weights, exact, false); return { set: i + 1, E: e.E, M: e.M, worst: Q.worst5(ce[i]), ...describe(r.flops, r.weights) }; }), correlation: Q.correlation(ce[0], ce[1]) };
  });
}
function sets(eqDir, flops526File, refsFile, outDir, kit531File, kit530File) {
  fs.mkdirSync(outDir, { recursive: true });
  const E = P.loadEquity(eqDir), R = J(refsFile), q0 = 0, ref = R[E.meta.pots[q0].key], X = P.embedding(E);
  const fl526 = J(flops526File).flops, ref164 = fl526.map(f => P.indexOfCards(f.cards)), excluded = new Set(ref164), pools = P.pools(excluded), [pool1, pool2] = pools;
  const exact = exactOf(E, q0, false), exact2 = exactOf(E, q0, true), exactU = P.avg(E, 0, ALL_IDX, ALL_W, false);
  const errOf = (flops, weights) => P.potError(E, ref, q0, flops, weights, exact, false);
  const p10dir = path.join(outDir, 'p10'); fs.mkdirSync(p10dir, { recursive: true });
  for (const f of ['equity.json', 'equity.bin']) { const t = path.join(p10dir, f); if (!fs.existsSync(t)) fs.symlinkSync(path.resolve(eqDir, f), t); }
  const p10 = P.p10(p10dir, refsFile); fs.copyFileSync(path.join(p10dir, 'check-P10.json'), path.join(outDir, 'check-P10.json')); fs.rmSync(p10dir, { recursive: true, force: true });
  const t0 = Date.now(), bySize = [];
  for (const K of KS) {
    const runs = pools.map(pool => stratified(X, pool, K, pools));
    const ev = runs.map(r => ({ ...errOf(r.flops, r.weights), objective: r.objective }));
    const ce = runs.map(r => Q.classErrors(E, ref, q0, r.flops, r.weights, exact));
    const ok = ev.every(e => e.E <= E_MAX && e.M <= M_MAX);
    bySize.push({ K, runs, ev, qualifies: ok, worst: ce.map(Q.worst5), describe: runs.map(r => describe(r.flops, r.weights)), correlation: Q.correlation(ce[0], ce[1]), strata: strata(K, pools) });
    console.log('K ' + String(K).padStart(2) + ': set 1 E ' + ev[0].E.toFixed(3) + ' M ' + ev[0].M.toFixed(3) + ' (' + ev[0].worst + '), set 2 E ' + ev[1].E.toFixed(3) + ' M ' + ev[1].M.toFixed(3) + ' (' + ev[1].worst + '); correlation ' + bySize[bySize.length - 1].correlation.toFixed(3) + (ok ? '  qualifies' : '') + '   [' + ((Date.now() - t0) / 1000).toFixed(0) + ' s]');
  }
  const first = bySize.find(b => b.qualifies), Kstar = first ? first.K : 64, met = !!first, chosen = bySize.find(b => b.K === K_SET);
  const beside531 = besideKit(E, ref, q0, exact, kit531File), beside530 = besideKit(E, ref, q0, exact, kit530File);
  // reported, not deciding, with the seeds of 5.30 and 5.31 (the same draws)
  const rnd = P.mulberry32(SEED_RANDOM), random = {};
  for (const K of KS) {
    const es = [], ms = [];
    for (let r = 0; r < 1000; r++) { const d = P.esDraw(rnd, K), e = errOf(d, d.map(() => 1)); es.push(e.E); ms.push(e.M); }
    const pct = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
    const fixed = bySize.find(b => b.K === K).ev;
    random[K] = { draws: 1000, E: { p05: pct(es, 0.05), median: pct(es, 0.5), p95: pct(es, 0.95) }, M: { p05: pct(ms, 0.05), median: pct(ms, 0.5), p95: pct(ms, 0.95) }, shareAtLeastAsGoodAsSet: fixed.map(f => es.filter(x => x <= f.E).length / es.length) };
  }
  const second = {}, inSample = {};
  for (const b of bySize) {
    second[b.K] = b.runs.map(r => P.potError(E, ref, q0, r.flops, r.weights, exact2, true));
    inSample[b.K] = b.runs.map(r => { const Y = P.avg(E, 0, r.flops, r.weights, false); let a = 0, m = 0; for (let h = 0; h < NC; h++) { const e = Math.abs(Y[h] - exactU[h]); a += pi[h] * e; m = Math.max(m, e); } return { E: 100 * a, M: 100 * m }; });
  }
  const report = { plan: 'plan-5.32.json part1.item10 (rules P10 and S10 of plan-5.30.json, unchanged)', method: 'flopset-5.32-v1', rule: 'S10', sizes: KS, thresholds: { E: E_MAX, M: M_MAX }, pot: ref.text || E.meta.pots[q0].key,
    equities: { binSha256: E.meta.binSha256 }, P10: p10, allFlops: allFlopsShares(),
    strata: Object.fromEntries(KS.map(K => [K, strata(K, pools)])),
    pools: { excluded: ref164.length, pool1: pool1.length, pool2: pool2.length },
    bySize: bySize.map(b => ({ K: b.K, qualifies: b.qualifies, correlation: b.correlation, sets: b.ev.map((e, i) => ({ set: i + 1, E: e.E, M: e.M, worst: e.worst, perPlayer: e.perPlayer, objective: e.objective, strata: b.runs[i].parts, worst5: b.worst[i], ...b.describe[i] })) })),
    Kstar, criterionMet: met, setSize: K_SET, beside531, beside530, random, secondMoment: second, equityAgainstRandomHandInSample: inSample, seconds: (Date.now() - t0) / 1000 };
  W(path.join(outDir, 'item10.json'), report);
  const setsOut = { method: 'flopset-5.32-v1', plan: 'plan-5.32.json', K: K_SET, Kstar, criterionMet: met, totalWeight: TOTAL, textures: TEXTURES, highCardGroups: { A: ['A-high'], K: ['K-high'], QJ: ['Q-high', 'J-high'], T9: ['T-high', '9-high or lower'] }, strata: strata(K_SET, pools),
    sets: chosen.runs.map((r, i) => ({ set: i + 1, pool: i + 1, flops: r.flops.map((fi, q) => ({ index: fi, text: flopText(FLOPS[fi]), cards: FLOPS[fi].cards, weight: r.weights[q], classWeight: FLOPS[fi].w, texture: TEXTURE[fi], highCardGroup: GROUPS[GROUP[fi]], stratum: r.strata[q], tags: FLOPS[fi].tags })) })),
    allSizes: bySize.map(b => ({ K: b.K, sets: b.runs.map(r => r.flops.map((fi, q) => [flopText(FLOPS[fi]), r.weights[q]])) })) };
  W(path.join(outDir, 'flopset.json'), setsOut);
  console.log('S10: K* = ' + Kstar + (met ? '' : ' (NO size met the criterion; 64 by the rule)') + '; the set of the plan has 64 flops');
  const pc = (x) => (100 * x).toFixed(1) + '%';
  for (const b of bySize) { const o = beside531.find(x => x.K === b.K), p = beside530.find(x => x.K === b.K); console.log('  K ' + String(b.K).padStart(2) + '  5.32: E ' + b.ev.map(e => e.E.toFixed(3)).join(' / ') + ', A-high ' + b.describe.map(d => pc(d.aHighWeightShare)).join(' / ') + ', corr ' + b.correlation.toFixed(3) + '   5.31: E ' + o.sets.map(s => s.E.toFixed(3)).join(' / ') + ', A-high ' + o.sets.map(s => pc(s.aHighWeightShare)).join(' / ') + ', corr ' + o.correlation.toFixed(3) + '   5.30: E ' + p.sets.map(s => s.E.toFixed(3)).join(' / ') + ', corr ' + p.correlation.toFixed(3)); }
  return report;
}

// ---------------- the generality check (tools/pf531.js general, with this plan's label) ----------------
function general(genDir, flopsetFile, potsFile, out) {
  const r = Q.general(genDir, flopsetFile, potsFile, out);
  const res = { ...r, plan: 'plan-5.32.json part1.generality (the rule of tools/pf530.js general, unchanged)', meanE: [0, 1].map(s => r.pots.reduce((a, p) => a + p.sets[s].E, 0) / r.pots.length) };
  W(out, res);
  console.log('mean E over the ' + r.pots.length + ' pots: ' + res.meanE.map(x => x.toFixed(4)).join(' / ') + '   (flopset-5.31-v1: ' + G531.map(x => x.toFixed(4)).join(' / ') + ')');
  return res;
}

// ---------------- item 11 again (tools/pf530.js solve and bench, unchanged) ----------------
function bench(dir, flopsetFile, refsFile, flops526File, refDir) {
  const FS = J(flopsetFile), r = P.bench(dir, flopsetFile, refsFile, flops526File, refDir);
  const out = { ...r, plan: 'plan-5.32.json part1.item11 (rules P11, V11 and A11 of plan-5.30.json item11_benchmark, unchanged)', flopset: FS.method };
  W(path.join(dir, 'bench.json'), out); return out;
}
function same531(dir, flopsetFile, kit531File, flops531Dir, out) {
  const A = J(flopsetFile), B = J(kit531File), rows = [];
  for (const sa of A.sets) for (const f of sa.flops) for (const sb of B.sets) {
    const g = sb.flops.find(x => x.index === f.index); if (!g) continue;
    const a = J(path.join(dir, 'flops', 'S' + sa.set + '-' + String(f.index).padStart(4, '0') + '-' + f.text + '.json'));
    const b = J(path.join(flops531Dir, 'S' + sb.set + '-' + String(g.index).padStart(4, '0') + '-' + g.text + '.json'));
    let same = a.iterations === b.iterations, n = 0; for (const k of ['num', 'den']) for (const p of Object.keys(b[k])) for (let h = 0; h < NC; h++) { n++; if (a[k][p][h] !== b[k][p][h]) same = false; }
    rows.push({ flop: f.text, set532: sa.set, set531: sb.set, numbersCompared: n, identical: same });
  }
  const res = { note: 'reported, not deciding (plan-5.32.json part1.item11)', flops: rows.length, identical: rows.filter(r => r.identical).length, rows };
  if (out) W(out, res);
  console.log('flops in both flopset-5.31-v1 and flopset-5.32-v1: ' + rows.length + ', solved again and identical to 5.31: ' + res.identical);
  return res;
}

// ---------------- decision D532 ----------------
function decide(item10File, generalFile, benchFile, out) {
  const t = J(item10File), g = J(generalFile), b = J(benchFile), at = t.bySize.find(x => x.K === K_SET), E = at.sets.map(s => s.E), G = g.meanE;
  const c1 = b.verdict === 'PASS' && b.p11.pass, below = E.map((e, i) => e < E531[i]), c2 = below.every(Boolean), gBelow = G.map((e, i) => e < G531[i]), c3 = gBelow.every(Boolean), use = c1 && c2 && c3;
  const why = [];
  if (!c1) why.push('item 11 did not pass on flopset-5.32-v1');
  if (!c2) why.push('the exact E at the benchmark pot is not below that of flopset-5.31-v1 for ' + below.map((x, i) => (x ? null : 'set ' + (i + 1))).filter(Boolean).join(' and '));
  if (!c3) why.push('the mean exact E over the eight generality pots is not lower for ' + gBelow.map((x, i) => (x ? null : 'set ' + (i + 1))).filter(Boolean).join(' and '));
  const res = { rule: 'plan-5.32.json part1.D532', K: K_SET, condition1_item11: { pass: c1, verdict: b.verdict, P11: b.p11.pass, V11: b.V11.pass, A11: b.A11.pass },
    condition2_benchmarkE: { pass: c2, flopset532: E, flopset531: E531, belowSetBySet: below }, condition3_generalityMeanE: { pass: c3, flopset532: G, flopset531: G531, belowSetBySet: gBelow },
    retained: use ? 'flopset-5.32-v1' : 'flopset-5.31-v1', why: use ? 'all three conditions hold' : why.join('; ') };
  if (out) W(out, res);
  console.log('D532: item 11 ' + b.verdict + '; benchmark E ' + E.map(x => x.toFixed(4)).join(' / ') + ' against ' + E531.map(x => x.toFixed(4)).join(' / ') + '; generality mean E ' + G.map(x => x.toFixed(4)).join(' / ') + ' against ' + G531.map(x => x.toFixed(4)).join(' / ') + ' -> ' + res.retained + ' (' + res.why + ')');
  return res;
}

module.exports = { TEXTURES, GROUPS, GROUP, TEXTURE, hamilton, textureGroups, strata, stratified, describe, spotcheck, sets, general, bench, same531, decide, E531, G531, K_SET };

if (require.main === module) {
  const [cmd, a, b, c, d, e, f] = process.argv.slice(2);
  const run = async () => {
    if (cmd === 'strata') { const fl = J(path.resolve(__dirname, '../../validation/5.26/benchmark/flops.json')).flops, pools = P.pools(new Set(fl.map(x => P.indexOfCards(x.cards)))); for (const K of KS) console.log('K ' + K + ': ' + strata(K, pools).map(T => T.texture + ' ' + T.groups.map(g => g.name + ' ' + g.K).join(', ')).join('; ')); }
    else if (cmd === 'spotcheck') { const r = spotcheck(a, b, c); if (!r.pass) process.exit(1); }
    else if (cmd === 'sets') sets(a, b, c, d, e, f);
    else if (cmd === 'general') general(a, b, c, d);
    else if (cmd === 'solve') await P.solve(a, b, c, d);
    else if (cmd === 'bench') bench(a, b, c, d, e);
    else if (cmd === 'same531') same531(a, b, c, d, e);
    else if (cmd === 'decide') decide(a, b, c, d);
    else { console.error('usage: see the head of this file'); process.exit(2); }
  };
  run().catch(err => { console.error(err.stack || err.message); process.exit(1); });
}
