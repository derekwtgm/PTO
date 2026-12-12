// EightMax 5.33 (release-5.33/plan-5.33.json, "chart"): the chart model pf-5.31-fs-v1 for six-max 25 bb.
//
// The values of the flop solves of flopset-5.32-v1 enter the chart through the solved table of the pf-5.19-v1 mechanism of
// web/lib_deep.js, unchanged: correction_p(h) = round(u_p(h) - est_p(h), 4 decimals), est the 5.18 estimate at the ranges of
// chart E. Corrected pots: the six Stage A pots that passed F1 on the user's PC, and the benchmark pot (item 11 of 5.32).
// Every chart is solved the way chart E was (tools/pf526.js chart, unchanged: from zero regrets, stop below 0.0005 bb or at
// 6,000 iterations).
//
//   node pf533.js tables  <dir> <stageA-values.json> <kit532a dir> <item11 bench.json> <generality pots.json>
//                                       the corrections of C1, C2 and R1 (tables-C1.json ...) and refs.json
//   node pf533.js chart   <dir> <name>                    chart-<name> from tables-<name>.json (tools/pf526.js chart)
//   node pf533.js rules   <dir> <chart E dir>             F2, F3 and F4 (rules.json)
//   node pf533.js round2  <dir> <kit532a dir> <item11 dir>   the round-2 estimate (and, if under 6 hours, its solves and R2)
//   node pf533.js decide  <dir> <f6check.json>             which rules pass; shown first or not (decision.json)
//   node pf533.js changes <dir> <chart>                   step 5: the chart beside 5.18, against the twin difference (changes.json)
//   node pf533.js stageb  <dir> <stageA results dir>      step 6: the Stage B pots and the runtime estimate (stageB.json)
//   node pf533.js library <out.js> <dir> <chart>          web/lib_deeplib531.js
'use strict';
process.env.EXTRA_LIBS = process.env.EXTRA_LIBS || 'lib_wasm.js,lib_postflop.js,lib_flops.js,lib_deep.js,lib_deeplib.js,lib_deeplib6.js';
const EM = require('./loadlib.js');
const P19 = require('./pf519.js'), P26 = require('./pf526.js');
const fs = require('fs'), path = require('path'), cp = require('child_process'), crypto = require('crypto');
const NC = 169, MODEL = 'pf-5.31-fs-v1', ENGINE_MODEL = P19.MODEL, N = 6, S = 25, TOL = 0.0015, BENCH_KEY = '3:Raise 2|5:Call 1';
const pi = EM.initPushFoldTables().pi;
const J = (f) => JSON.parse(fs.readFileSync(f, 'utf8')), W = (f, o) => fs.writeFileSync(f, JSON.stringify(o)), WP = (f, o) => fs.writeFileSync(f, JSON.stringify(o, null, 1));
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const r4 = (x) => Math.round(x * 1e4) / 1e4;
const potId = (k) => k.replace(/[^A-Za-z0-9]+/g, '_');

// ---------------- the corrections ----------------
function corr(ref, u) {
  const c = {};
  for (const p of [ref.oop, ref.ip]) c[p] = Array.from({ length: NC }, (_, h) => { const v = u[p][h], e = ref.seats[p].est[h]; return v == null || e == null ? 0 : r4(v - e); });
  return c;
}
const mean2 = (ref, a, b) => { const o = {}; for (const p of [ref.oop, ref.ip]) o[p] = a[p].map((v, h) => (v == null || b[p][h] == null ? null : (v + b[p][h]) / 2)); return o; };
function sameRecord(a, b) {
  if (a.key !== b.key || a.oop !== b.oop || a.ip !== b.ip || a.pot !== b.pot) return false;
  for (const p of [a.oop, a.ip]) for (const k of ['est', 'reach', 'cand']) if (JSON.stringify(a.seats[p][k]) !== JSON.stringify(b.seats[p][k])) return false;
  return true;
}
function tables(dir, valuesFile, kitDir, benchFile, genFile) {
  fs.mkdirSync(dir, { recursive: true });
  const V = J(valuesFile), kit = J(path.join(kitDir, 'pots.json')).pots, B = J(benchFile), G = J(genFile);
  const refs = {}, T = { C1: {}, C2: {}, R1: {} }, rows = [];
  // the six Stage A pots that passed F1 (the values file of the user's report holds values only for pots with a verdict;
  // the verdicts are read from the report beside it)
  const rep = J(path.join(path.dirname(valuesFile), 'stageA-report.json'));
  for (const v of V) {
    const r = rep.pots.find(x => x.key === v.key), pot = kit.find(x => x.key === v.key);
    if (!r || !pot) throw new Error('no report or kit record for ' + v.key);
    if (r.verdict !== 'PASS') { rows.push({ key: v.key, text: pot.text, shareOfDeals: pot.shareOfDeals, corrected: false, why: 'it failed F1 in Stage A' }); continue; }
    const ref = pot.ref; refs[v.key] = ref;
    T.C1[v.key] = corr(ref, v.values.u1); T.C2[v.key] = corr(ref, v.values.u2); T.R1[v.key] = corr(ref, mean2(ref, v.values.u1, v.values.u2));
    rows.push({ key: v.key, text: pot.text, shareOfDeals: pot.shareOfDeals, corrected: true, why: 'F1 PASS (Stage A)' });
  }
  // the benchmark pot: item 11 of 5.32 on flopset-5.32-v1; its record must equal the generality record of that pot
  const g = G[BENCH_KEY];
  if (B.verdict !== 'PASS' || B.flopset !== 'flopset-5.32-v1' || B.key !== BENCH_KEY) throw new Error('item 11 is not the PASS of flopset-5.32-v1 on the benchmark pot');
  const eSame = [g.oop, g.ip].every(p => JSON.stringify(B.values.e[p]) === JSON.stringify(g.seats[p].est));
  const r526 = J(path.join(path.dirname(genFile), '..', '..', '..', '5.26', 'benchmark', 'refs.json'))[BENCH_KEY];
  const recSame = eSame && sameRecord({ ...r526, key: BENCH_KEY }, { ...g, key: BENCH_KEY });
  if (recSame) {
    refs[BENCH_KEY] = g;
    T.C1[BENCH_KEY] = corr(g, B.values.u1); T.C2[BENCH_KEY] = corr(g, B.values.u2); T.R1[BENCH_KEY] = corr(g, mean2(g, B.values.u1, B.values.u2));
  }
  rows.push({ key: BENCH_KEY, text: g.text, shareOfDeals: g.mass, corrected: recSame, why: recSame ? 'item 11 of 5.32 PASS (the tests of F1 on this pot)' : 'its record differs from the generality record: not corrected' });
  for (const k of Object.keys(T)) W(path.join(dir, 'tables-' + k + '.json'), T[k]);
  WP(path.join(dir, 'refs.json'), refs);
  // the correction sizes (reach-weighted mean absolute correction, points), reported
  for (const row of rows) if (row.corrected) {
    const ref = refs[row.key], size = (t) => { const a = [ref.oop, ref.ip].map(p => { let s = 0, d = 0; for (let h = 0; h < NC; h++) { if (!ref.seats[p].cand[h]) continue; const w = pi[h] * ref.seats[p].reach[h]; s += w * Math.abs(t[row.key][p][h]); d += w; } return s / d; }); return 100 * (a[0] + a[1]) / 2; };
    row.meanAbsCorrectionPoints = { C1: size(T.C1), C2: size(T.C2), R1: size(T.R1) };
  }
  const out = { plan: 'plan-5.33.json chart', model: MODEL, inputs: { stageAValues: sha(fs.readFileSync(valuesFile)), item11: sha(fs.readFileSync(benchFile)), generality: sha(fs.readFileSync(genFile)) }, pots: rows };
  WP(path.join(dir, 'tables.json'), out);
  for (const r of rows) console.log((r.corrected ? 'corrected  ' : 'estimate   ') + (100 * r.shareOfDeals).toFixed(2).padStart(5) + '%  ' + r.text.padEnd(32) + (r.meanAbsCorrectionPoints ? ' mean |correction| C1 ' + r.meanAbsCorrectionPoints.C1.toFixed(2) + ', C2 ' + r.meanAbsCorrectionPoints.C2.toFixed(2) + ', R1 ' + r.meanAbsCorrectionPoints.R1.toFixed(2) + ' points' : '  (' + r.why + ')'));
  return out;
}

// ---------------- the charts ----------------
function chart(dir, name) { P26.chart(dir, N, S, name, path.join(dir, 'tables-' + name + '.json')); }
const loadState = (dir, name) => P26.loadChart(dir, name).m;   // the chart as solved (state), evaluated
function loadPacked(dir, name) { const j = J(path.join(dir, 'chart-' + name + '.json')), m = EM.DeepTree(j.cfg); m.load(j.pack); m.evaluate(); return { m, j }; }
function chart518() { const m = P19.chart518(S, N); m.evaluate(); return m; }
const s4 = (m) => P19.chartStats ? s4vector(P19.chartStats(m)) : null;
function s4vector(st) { const v = []; for (const k of ['raise', 'allIn', 'limp']) v.push(...st.firstIn[k]); v.push(...st.facingAnOpen.call, ...st.facingAnOpen.threeBet); return v.map(x => (x == null ? 0 : x)); }
const dS4 = (a, b) => Math.max(...a.map((v, k) => Math.abs(v - b[k])));
// F4: the pi-weighted mean absolute difference of the two players' reach at a pot, between two charts (states)
function reachMove(refsA, refsB, key) {
  const a = refsA[key], b = refsB[key], per = [a.oop, a.ip].map(p => { let s = 0; for (let h = 0; h < NC; h++) s += pi[h] * Math.abs(a.seats[p].reach[h] - b.seats[p].reach[h]); return s; });
  return (per[0] + per[1]) / 2;
}
function rules(dir, eDir) {
  const T = J(path.join(dir, 'tables.json')), keys = T.pots.filter(p => p.corrected).map(p => ({ key: p.key, text: p.text }));
  const names = ['C1', 'C2', 'R1'].concat(fs.existsSync(path.join(dir, 'chart-R2.json')) ? ['R2'] : []);
  const packed = Object.fromEntries(names.map(n => [n, loadPacked(dir, n)])), v518 = s4(chart518()), V = Object.fromEntries(names.map(n => [n, s4(packed[n].m)]));
  const d = { C1_C2: dS4(V.C1, V.C2), C1_518: dS4(V.C1, v518), C2_518: dS4(V.C2, v518), R1_518: dS4(V.R1, v518) };
  const F2 = { rule: 'd(C1, C2) < min(d(C1, 5.18), d(C2, 5.18))', d, pass: d.C1_C2 < Math.min(d.C1_518, d.C2_518) };
  const ex = Object.fromEntries(names.map(n => [n, { iterations: packed[n].j.iterations, exploitability: packed[n].j.exploitability, exploitabilityPacked: packed[n].j.exploitabilityPacked }]));
  // F4 on the states (the ranges of the pot records of chart E were taken from its state)
  const E = P26.loadChart(eDir, 'E').m, refsOf = (m) => P19.references(m, keys);
  const RE = refsOf(E), RC1 = refsOf(loadState(dir, 'C1')), RC2 = refsOf(loadState(dir, 'C2')), RR1 = refsOf(loadState(dir, 'R1'));
  const pots = keys.map(k => { const m = reachMove(RR1, RE, k.key), t = reachMove(RC1, RC2, k.key); return { key: k.key, text: k.text, m_pot: m, t_pot: t, called: m > t, shareOfDealsE: RE[k.key].mass, shareOfDealsR1: RR1[k.key].mass }; });
  const called = pots.filter(p => p.called);
  const F4 = { rule: 'round 2 on every corrected pot with m_pot > t_pot; R2 must have d(R2, R1) < d(C1, C2)', pots, called: called.map(p => p.key), round2Needed: called.length > 0 };
  if (V.R2) { F4.d_R2_R1 = dS4(V.R2, V.R1); F4.pass = F4.d_R2_R1 < d.C1_C2; }
  else if (!called.length) F4.pass = true;
  else F4.pass = null;   // decided by round 2
  const shown = V.R2 ? 'R2' : 'R1', F3 = { rule: 'packed exploitability of the chart to be shown at most ' + TOL + ' bb a hand (R1; R2 too if it runs)', charts: ex, pass: ex.R1.exploitabilityPacked <= TOL && (!V.R2 || ex.R2.exploitabilityPacked <= TOL) };
  const out = { plan: 'plan-5.33.json chart', model: MODEL, F2, F3, F4, shownChartIfAllPass: shown, s4: { '5.18': v518, ...V } };
  WP(path.join(dir, 'rules.json'), out);
  console.log('F2: d(C1, C2) ' + d.C1_C2.toFixed(3) + ' points against d(C1, 5.18) ' + d.C1_518.toFixed(3) + ', d(C2, 5.18) ' + d.C2_518.toFixed(3) + ' -> ' + (F2.pass ? 'PASS' : 'FAIL') + '   (d(R1, 5.18) ' + d.R1_518.toFixed(3) + ')');
  console.log('F3: ' + names.map(n => n + ' ' + ex[n].iterations + ' it, ' + ex[n].exploitability.toFixed(5) + ' bb, packed ' + ex[n].exploitabilityPacked.toFixed(5)).join('; ') + ' -> ' + (F3.pass ? 'PASS' : 'FAIL'));
  for (const p of pots) console.log('F4: ' + p.text.padEnd(32) + ' m ' + (100 * p.m_pot).toFixed(3) + ', t ' + (100 * p.t_pot).toFixed(3) + ' points' + (p.called ? '  -> round 2' : ''));
  console.log('F4: ' + (V.R2 ? 'd(R2, R1) ' + F4.d_R2_R1.toFixed(3) + ' against d(C1, C2) ' + d.C1_C2.toFixed(3) + ' -> ' + (F4.pass ? 'PASS' : 'FAIL') : called.length ? called.length + ' pot(s) call round 2' : 'no pot calls round 2 -> PASS'));
  return out;
}

// ---------------- round 2 (plan F4_details.round2 and .where) ----------------
function round2Estimate(dir, kitDir, item11Dir, pcDir) {
  const R = J(path.join(dir, 'rules.json')), dev = J(path.join(kitDir, 'devtimes.json')).pots, kit = J(path.join(kitDir, 'pots.json')).pots;
  const benchDev = (() => { const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'pf533-')); cp.execFileSync('tar', ['xzf', path.join(item11Dir, 'flop-results.tar.gz'), '-C', tmp]); const d = path.join(tmp, 'flops'), s = fs.readdirSync(d).filter(f => /^S[12]-/.test(f)).map(f => J(path.join(d, f)).seconds); fs.rmSync(tmp, { recursive: true, force: true }); if (s.length !== 128) throw new Error('item 11: ' + s.length + ' set solves, not 128'); return s.reduce((a, b) => a + b, 0) / s.length; })();
  const devSec = (key) => (key === BENCH_KEY ? benchDev : dev[kit.find(p => p.key === key).order].meanSeconds);
  const hours = R.F4.called.reduce((a, k) => a + 128 * devSec(k), 0) / 3 / 3600;
  const out = { called: R.F4.called, developmentMachineHours: hours, runsHere: hours < 6, benchmarkDevMeanSeconds: benchDev };
  if (pcDir) {   // the user's measured Stage A seconds (set flops) of the same pots; the benchmark pot was not in Stage A
    const pcSec = {}; for (const p of kit) { const d = path.join(pcDir, 'pot-' + p.order + '-' + potId(p.key)); if (!fs.existsSync(d)) continue; const s = fs.readdirSync(d).filter(f => /^S[12]-/.test(f)).map(f => J(path.join(d, f)).seconds); pcSec[p.key] = s.reduce((a, b) => a + b, 0) / s.length; }
    out.pcMeanSetSeconds = pcSec;
  }
  WP(path.join(dir, 'round2-estimate.json'), out);
  console.log('round 2: ' + (R.F4.called.length ? R.F4.called.length + ' pot(s), about ' + hours.toFixed(1) + ' hours on the development machine -> ' + (out.runsHere ? 'run here' : 'a PC launcher') : 'not called'));
  return out;
}

// ---------------- step 5: what changed, in plain numbers ----------------
// the nodes compared: the first-in node of every position, the BB facing an open from each position, and three SB nodes
function nodeTable(m) {
  const P = m.positions, BB = m.n - 1, SB = m.n - 2, out = {};
  const name = (nd) => {
    const vol = nd.line.filter(e => e.kind !== 0);
    if (nd.lvl === 0 && nd.vol.length === 0) return 'first in: ' + P[nd.x];
    if (nd.x === BB && vol.length === 1 && vol[0].kind === 2) return 'BB facing ' + P[vol[0].x] + ' ' + vol[0].label;
    if (nd.x === SB && vol.length === 2 && vol[0].x === SB && vol[1].x === BB && vol[1].kind === 2) return 'SB ' + vol[0].label + ', BB ' + vol[1].label + ': SB';
    return null;
  };
  P19.visit(m, (nd, reach, mass) => {
    if (nd.type !== 0) return;
    const k = name(nd); if (!k) return;
    const x = nd.x, rx = reach[x], nA = nd.acts.length, kinds = { fold: 0, call: 0, raise: 0, allIn: 0 }, cls = {};
    let den = 0; for (let h = 0; h < NC; h++) den += pi[h] * rx[h];
    const kindOf = (a) => (a.kind === 0 ? 'fold' : a.kind === 1 ? 'call' : a.kind === 2 ? 'raise' : 'allIn');
    for (let a = 0; a < nA; a++) { const kd = kindOf(nd.acts[a]); for (let h = 0; h < NC; h++) { const v = nd.avg[a * NC + h]; kinds[kd] += pi[h] * rx[h] * v / den; (cls[h] = cls[h] || { fold: 0, call: 0, raise: 0, allIn: 0 })[kd] += v; } }
    for (const kd of Object.keys(kinds)) kinds[kd] *= 100;
    out[k] = { node: k, actor: P[x], reachedPct: mass * 100, pct: kinds, cls: Object.fromEntries(Object.entries(cls).map(([h, v]) => [h, { reach: rx[h], ...v }])), labels: nd.acts.map(a => a.label) };
  });
  return out;
}
function changes(dir, shown) {
  const charts = { '5.18': chart518(), C1: loadPacked(dir, 'C1').m, C2: loadPacked(dir, 'C2').m, [shown]: loadPacked(dir, shown).m };
  const T = Object.fromEntries(Object.entries(charts).map(([k, m]) => [k, nodeTable(m)]));
  const nodes = Object.keys(T['5.18']).filter(k => T[shown][k] && T.C1[k] && T.C2[k]), rows = [];
  for (const k of nodes) for (const kd of ['fold', 'call', 'raise', 'allIn']) {
    const o = T['5.18'][k].pct[kd], n = T[shown][k].pct[kd], c1 = T.C1[k].pct[kd], c2 = T.C2[k].pct[kd];
    if (Math.max(o, n, c1, c2) < 0.05) continue;
    rows.push({ node: k, action: kd, chart518: o, chart: n, move: n - o, twin: Math.abs(c1 - c2), largerThanTwin: Math.abs(n - o) > Math.abs(c1 - c2) });
  }
  // the 15 classes whose action moved most (where both charts reach the class at the node with at least 0.001)
  const cls = [];
  for (const k of nodes) for (let h = 0; h < NC; h++) {
    const a = T['5.18'][k].cls[h], b = T[shown][k].cls[h], c1 = T.C1[k].cls[h], c2 = T.C2[k].cls[h];
    if (!a || !b || a.reach < 0.001 || b.reach < 0.001) continue;
    for (const kd of ['fold', 'call', 'raise', 'allIn']) { const mv = 100 * (b[kd] - a[kd]); cls.push({ cls: EM.CLASS_NAMES[h], node: k, action: kd, chart518: 100 * a[kd], chart: 100 * b[kd], move: mv, twin: c1 && c2 ? 100 * Math.abs(c1[kd] - c2[kd]) : null, weight: pi[h] * Math.min(a.reach, b.reach) * T[shown][k].reachedPct / 100 }); }
  }
  // ties (many moves are whole: 100 points) are broken by how often the spot comes up for that class: pi(h) x its reach x the node's reach
  const bigger = (x, y) => Math.abs(x.move) - Math.abs(y.move) > 1e-9 || (Math.abs(Math.abs(x.move) - Math.abs(y.move)) <= 1e-9 && x.weight > y.weight);
  const best = new Map(); for (const r of cls) { const b = best.get(r.cls); if (!b || bigger(r, b)) best.set(r.cls, r); }
  const top = [...best.values()].sort((a, b) => (bigger(a, b) ? -1 : bigger(b, a) ? 1 : 0)).slice(0, 15).map(r => ({ ...r, largerThanTwin: r.twin != null && Math.abs(r.move) > r.twin }));
  const out = { plan: 'plan-5.33.json step5_changes (reported, not deciding)', chart: shown, rows, topClasses: top, nodesCompared: nodes };
  WP(path.join(dir, 'changes.json'), out);
  const f = (v) => v.toFixed(1).padStart(5);
  for (const k of nodes) console.log(k.padEnd(34) + ['fold', 'call', 'raise', 'allIn'].map(kd => { const r = rows.find(x => x.node === k && x.action === kd); return r ? kd + ' ' + f(r.chart518) + ' -> ' + f(r.chart) + (r.largerThanTwin ? '*' : ' ') : ''; }).join('  '));
  console.log('the 15 classes that moved most:'); for (const r of top) console.log('  ' + r.cls.padEnd(4) + ' ' + r.node.padEnd(34) + r.action.padEnd(6) + f(r.chart518) + ' -> ' + f(r.chart) + ' (move ' + r.move.toFixed(1) + ', twin ' + (r.twin == null ? '-' : r.twin.toFixed(1)) + (r.largerThanTwin ? ', larger' : ', inside') + ')');
  return out;
}

// ---------------- step 6: Stage B (a proposal; reference charts only) ----------------
function stageB(dir, pcDir) {
  // the user's PC: mean seconds of a Stage A solve, per pot, and the wall factor of the whole run
  const pc = {}; let sum = 0;
  for (const d of fs.readdirSync(pcDir).filter(x => x.startsWith('pot-'))) { const s = fs.readdirSync(path.join(pcDir, d)).filter(f => f.endsWith('.json')).map(f => J(path.join(pcDir, d, f)).seconds); pc[d] = s.reduce((a, b) => a + b, 0) / s.length; sum += s.reduce((a, b) => a + b, 0); }
  const log = fs.readFileSync(path.join(pcDir, 'progress.log'), 'utf8').split('\n'), t = (l) => new Date(l.slice(0, 19).replace(' ', 'T') + 'Z').getTime() / 1000;
  const wall = t(log.find(l => / pot 7 finished/.test(l))) - t(log[0]), factor = wall / (sum / 6);
  const sec = { limp: pc['pot-1-4_Limp_5_Check'], 'limp-raise': pc['pot-5-4_Limp_5_Raise_3_4_Call_2'], 'sb-raise-bb-call': pc['pot-6-4_Raise_3_5_Call_2'], 'raise-bb-call': (pc['pot-2-2_Raise_2_5_Call_1'] + pc['pot-3-1_Raise_2_5_Call_1'] + pc['pot-4-0_Raise_2_5_Call_1']) / 3, 'raise-sb-call': pc['pot-7-0_Raise_2_4_Call_1_5'] };
  const lo = Math.min(...Object.values(pc)), hi = Math.max(...Object.values(pc));
  const out = { plan: 'plan-5.33.json step6_stageB (a proposal)', pcStageA: { meanSecondsBySolve: pc, wallHours: wall / 3600, wallFactor: factor }, charts: [] };
  for (const [n, St] of [[6, 40], [8, 25], [8, 40]]) {
    const cd = path.join(dir, n + 'max-' + St);
    if (!fs.existsSync(path.join(cd, 'chart-E.json'))) P26.chart(cd, n, St, 'E');
    const outPots = path.join(cd, 'pots.json'); if (!fs.existsSync(outPots)) cp.execFileSync(process.execPath, [path.join(__dirname, 'pf530.js'), 'pots', outPots, cd, '8'], { stdio: 'inherit' });
    const R = J(outPots), E = J(path.join(cd, 'chart-E.json')), BB = n - 1, SB = n - 2;
    const kindOf = (r) => { const v = r.key.split('|').map(s => { const [x, l] = s.split(':'); return { x: +x, l }; });
      if (v[0].l === 'Limp') return v.length > 2 ? 'limp-raise' : 'limp';
      if (v.length > 2) return 'three-bet';
      if (v[0].x === SB) return 'sb-raise-bb-call';
      return v[1].x === BB ? 'raise-bb-call' : v[1].x === SB ? 'raise-sb-call' : 'raise-cold-call'; };
    const pots = Object.values(R).map(r => ({ key: r.key, text: r.text, shareOfDeals: r.mass, kind: kindOf(r), pcSecondsEstimate: sec[kindOf(r)] != null ? sec[kindOf(r)] : (lo + hi) / 2, secondsFrom: sec[kindOf(r)] != null ? 'Stage A pots of this kind' : 'no Stage A pot of this kind: the middle of the fastest and the slowest Stage A pot', classes: [r.oop, r.ip].map(p => r.seats[p].classes) }));
    const solves = pots.length * 292, sumSec = pots.reduce((a, p) => a + 292 * p.pcSecondsEstimate, 0);
    out.charts.push({ chart: n + '-max ' + St + ' bb', chartE: { iterations: E.iterations, exploitability: E.exploitability, exploitabilityPacked: E.exploitabilityPacked, seconds: E.seconds }, pots, solves, shareOfDeals: pots.reduce((a, p) => a + p.shareOfDeals, 0),
      pcHoursEstimate: sumSec / 6 * factor / 3600, pcHoursRange: [solves * lo / 6 * factor / 3600, solves * hi / 6 * factor / 3600] });
  }
  WP(path.join(dir, 'stageB.json'), out);
  for (const c of out.charts) { console.log(c.chart + ': ' + c.pots.length + ' pots (' + (100 * c.shareOfDeals).toFixed(1) + '% of deals), ' + c.solves + ' solves, about ' + c.pcHoursEstimate.toFixed(1) + ' hours on the user\'s PC (' + c.pcHoursRange.map(x => x.toFixed(1)).join(' to ') + ')'); for (const p of c.pots) console.log('   ' + (100 * p.shareOfDeals).toFixed(2).padStart(5) + '%  ' + p.text.padEnd(34) + p.kind); }
  return out;
}

// ---------------- the decision (plan-5.33.json chart.shownFirst) ----------------
// F1 and F6 from step 1 (the user's Stage A results recomputed here); F2, F3 and F4 from rules.json; F5 from B0 of this
// release (its result is written into the report: a failure there refuses the release, whatever this file says).
function decide(dir, f6File) {
  const R = J(path.join(dir, 'rules.json')), E2 = fs.existsSync(path.join(dir, 'round2-estimate.json')) ? J(path.join(dir, 'round2-estimate.json')) : null, F6 = J(f6File);
  const ratios = R.F4.pots.map(p => p.m_pot / p.t_pot), F4 = R.F4.pass;
  const fails = [];
  if (!R.F2.pass) fails.push('rule F2 failed: the twin charts differ by ' + R.F2.d.C1_C2.toFixed(2) + ' points, not less than ' + Math.min(R.F2.d.C1_518, R.F2.d.C2_518).toFixed(2));
  if (!R.F3.pass) fails.push('rule F3 failed: packed exploitability ' + R.F3.charts.R1.exploitabilityPacked.toFixed(5) + ' bb a hand, above ' + TOL);
  if (F4 === false) fails.push('rule F4 failed: the round-2 chart moved ' + R.F4.d_R2_R1.toFixed(2) + ' points from round 1, not less than the twin difference ' + R.F2.d.C1_C2.toFixed(2));
  if (F4 == null) fails.push('rule F4 is not decided: the round-1 chart moved the ranges of ' + (R.F4.called.length === R.F4.pots.length ? 'all ' : '') + R.F4.called.length + ' corrected pots by more than the twin charts differ (' + Math.min(...ratios).toFixed(1) + ' to ' + Math.max(...ratios).toFixed(1) + ' times as much), so a second round of flop solves is needed' + (E2 && !E2.runsHere ? ' (about ' + E2.developmentMachineHours.toFixed(1) + ' hours on the development machine, over the 6 hours of the plan: it runs on the PC and has not run yet)' : ''));
  if (!F6.allPass) fails.push('rule F6 failed: the Stage A results did not recompute');
  const out = { plan: 'plan-5.33.json chart.shownFirst', F1: 'PASS on the 6 Stage A pots (and the benchmark pot by item 11 of 5.32); UTG Raise 2, BB Call 1 failed and keeps the estimate', F2: R.F2.pass, F3: R.F3.pass, F4, F5: 'B0 of 5.33 (a failure refuses the release)', F6: F6.allPass,
    shownFirst: fails.length === 0, why: fails.length ? fails.join('; ') : 'rules F1 to F6 all pass', ratios };
  WP(path.join(dir, 'decision.json'), out);
  console.log('shown first: ' + out.shownFirst + ' (' + out.why + ')');
  return out;
}

// ---------------- the library web/lib_deeplib531.js ----------------
function rle(alph, s) { let o = ''; for (let i = 0; i < s.length;) { let j = i; while (j < s.length && s[j] === s[i] && j - i < 67) j++; const run = j - i; o += run >= 4 ? '.' + s[i] + alph[run - 4] : s.slice(i, j); i = j; } return o; }
function library(outFile, dir, name) {
  const DL = EM.DEEP_LIB6, j = J(path.join(dir, 'chart-' + name + '.json')), R = J(path.join(dir, 'rules.json')), T = J(path.join(dir, 'tables.json')), dec = J(path.join(dir, 'decision.json'));
  const { m } = loadPacked(dir, name), now = P19.references(m, T.pots.map(p => ({ key: p.key, text: p.text })));
  let flopNoAllIn = 0, hu = 0; P19.visit(m, (nd, reach, mass) => { if (nd.type === 2 && !nd.allIn) { flopNoAllIn += mass; if (nd.players.length === 2) hu += mass; } });
  const pots = T.pots.map(p => ({ key: p.key, text: p.text, values: p.corrected ? 'flop solves' : 'estimate', why: p.why, shareOfDeals: +now[p.key].mass.toFixed(5) }));
  const solvedShare = pots.filter(p => p.values === 'flop solves').reduce((a, p) => a + p.shareOfDeals, 0), keptShare = pots.filter(p => p.values !== 'flop solves').reduce((a, p) => a + p.shareOfDeals, 0);
  const meta = { chart: name, it: j.iterations, ex: +j.exploitabilityPacked.toFixed(5), flopset: 'flopset-5.32-v1', pots,
    shareOfDealsFlopSolves: +solvedShare.toFixed(4), shareOfDealsSeeingAFlopWithoutAllIn: +flopNoAllIn.toFixed(4), shareOfDealsOtherFlopPots: +(flopNoAllIn - solvedShare - keptShare).toFixed(4),
    rules: { F1: 'PASS on ' + pots.filter(p => p.values === 'flop solves').length + ' pots', F2: R.F2.pass, F3: R.F3.pass, F4: R.F4.pass, F5: dec.F5, F6: dec.F6 },
    first: !!dec.shownFirst, why: dec.why };
  const lib = { model: MODEL, engineModel: ENGINE_MODEL, alph: DL.alph, depths: [S], base: { ...DL.base, model: ENGINE_MODEL, maxIn: 3, cold: false }, charts: { [S]: { solved: j.solved, data: rle(DL.alph, j.pack), meta } } };
  const js = "(function (EM) {\n'use strict';\n// Preflop chart model " + MODEL + " (5.33), six-max 25 bb, 0.1 bb ante per dealt seat, the 5.18 rules (at most three players in\n// a pot, no cold 4-bets). The heads-up pots listed in meta.pots as \"flop solves\" are valued with the hand values of flop solves on\n// flopset-5.32-v1 (Stage A on the user's PC, rule F1; the benchmark pot from 5.32 item 11), through the solved table of the\n// pf-5.19-v1 mechanism of lib_deep.js; every other pot keeps the 5.18 estimate (tools/pf533.js, release-5.33/plan-5.33.json).\nEM.DEEP_LIB531 = " +
    JSON.stringify(lib) + ";\n})(globalThis.EM || (globalThis.EM = {}));\n";
  fs.writeFileSync(outFile, js); console.log('wrote ' + outFile + ', ' + js.length + ' bytes; shown first: ' + meta.first);
}

module.exports = { MODEL, ENGINE_MODEL, tables, chart, rules, decide, changes, stageB, library, nodeTable, s4vector, dS4, reachMove, corr };
if (require.main === module) {
  const [cmd, a, b, c, d, e] = process.argv.slice(2);
  if (cmd === 'tables') tables(a, b, c, d, e);
  else if (cmd === 'chart') chart(a, b);
  else if (cmd === 'rules') rules(a, b);
  else if (cmd === 'round2') round2Estimate(a, b, c, d);
  else if (cmd === 'decide') decide(a, b);
  else if (cmd === 'changes') changes(a, b);
  else if (cmd === 'stageb') stageB(a, b);
  else if (cmd === 'library') library(a, b, c);
  else { console.error('usage: node pf533.js tables|chart|rules|round2|changes|stageb|library ... (see the head of this file)'); process.exit(2); }
}
