// EightMax 5.35 (release-5.35/plan-5.35.json): the round-2 chart R2 of pf-5.31-fs-v1, rules F4 and F3, the shown-first rule,
// and the library web/lib_deeplib535.js (model pf-5.31-fs-v1-r2).
//
// Round 2 (plan-5.33.json chart.F4_details) solved the 7 corrected pots again on the user's PC at the ranges of the round-1
// chart R1 (EightMax-5.33-round2-results.zip). R2 is the chart solved with the corrections of those values, by
// tools/pf533.js chart (tools/pf526.js chart), unchanged. Rule F4 PASSES if d(R2, R1) < d(C1, C2); F3 is decided for R2;
// R2 is shown first for six-max 25 bb only if F1 to F6 and G534 (plan-5.34.json) all pass. lib_deeplib531.js (R1) keeps
// its bytes; R2 is carried by a new library under a new identifier.
//
//   node pf535.js pre     <out.json> <round2 zip> <kit533r dir> <5.33 chart dir> <chart E dir>   preconditions P1, P3, P4
//                         (P2 is validation/5.35/check/p2check.py, an independent recomputation in Python)
//   node pf535.js tables  <dir> <round2-values.json> <5.33 chart dir> <kit533r dir>   tables-R2.json (step 2)
//   node pf535.js same    <dir A> <dir B> <out.json>      the two solves of R2 are the same (step 2)
//   node pf535.js decide  <dir> <5.33 decision.json> <g534.json> <pre.json> <p2.json> <same.json>   decision.json (step 3)
//   node pf535.js vsr1    <dir>                           R2 beside R1, node by node (changes-R2-R1.json; reported)
//   node pf535.js library <out.js> <dir>                  web/lib_deeplib535.js (step 4)
'use strict';
process.env.EXTRA_LIBS = process.env.EXTRA_LIBS || 'lib_wasm.js,lib_postflop.js,lib_flops.js,lib_deep.js,lib_deeplib.js,lib_deeplib6.js';
const EM = require('./loadlib.js');
const P19 = require('./pf519.js'), P26 = require('./pf526.js'), P33 = require('./pf533.js');
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), crypto = require('crypto');
const NC = 169, MODEL = 'pf-5.31-fs-v1-r2', ENGINE_MODEL = P19.MODEL, S = 25, N = 6, TOL = 0.0015;
const ROUND2_ZIP_SHA = 'd54f8431f136cef3850ce2af62e6c60eddde76d00648c0703c3fad54fe87ad63';
const pi = EM.initPushFoldTables().pi;
const J = (f) => JSON.parse(fs.readFileSync(f, 'utf8')), W = (f, o) => fs.writeFileSync(f, JSON.stringify(o)), WP = (f, o) => fs.writeFileSync(f, JSON.stringify(o, null, 1));
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const loadPacked = (dir, name) => { const j = J(path.join(dir, 'chart-' + name + '.json')), m = EM.DeepTree(j.cfg); m.load(j.pack); m.evaluate(); return { m, j }; };
const s4 = (m) => P33.s4vector(P19.chartStats(m));
function checker() {
  const checks = [];
  const add = (check, pass, detail) => { checks.push({ check, pass: !!pass, ...(detail !== undefined ? { detail } : {}) }); console.log((pass ? 'PASS  ' : 'FAIL  ') + check + (detail !== undefined && detail !== '' ? '  (' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) + ')' : '')); };
  return { checks, add };
}
function unzipTo(zipFile) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pf535-'));
  const r = cp.spawnSync('python3', ['-I', '-c', 'import zipfile,sys; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])', zipFile, d], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error('could not extract ' + zipFile + ': ' + r.stderr);
  return d;
}

// ---------------- step 1: the preconditions P1, P3 and P4 ----------------
function pre(outFile, zipFile, kitDir, c533, eDir) {
  const R = require('./pf533r.js'), { checks, add } = checker();
  // P1: the filed zip; tools/pf533r.js report, unchanged, writes its values file again byte for byte
  const zsha = sha(fs.readFileSync(zipFile));
  add('P1 the round-2 zip is the filed one (SHA-256)', zsha === ROUND2_ZIP_SHA, zsha);
  const t = unzipTo(zipFile), files = ['round2-values.json', 'round2-report.json', 'summary.txt'], orig = Object.fromEntries(files.map(f => [f, fs.readFileSync(path.join(t, f))]));
  for (const f of files) fs.rmSync(path.join(t, f));
  R.report(t, kitDir, false, () => {});
  const same = Object.fromEntries(files.map(f => [f, Buffer.compare(orig[f], fs.readFileSync(path.join(t, f))) === 0]));
  add('P1 tools/pf533r.js report on the raw files writes round2-values.json byte for byte as in the zip', same['round2-values.json'], 'round2-report.json ' + (same['round2-report.json'] ? 'same' : 'DIFFERS') + ', summary.txt ' + (same['summary.txt'] ? 'same' : 'DIFFERS') + ', round2-values.json SHA-256 ' + sha(orig['round2-values.json']));
  const vals = J(path.join(t, 'round2-values.json'));
  fs.rmSync(t, { recursive: true, force: true });
  // P3: the pots of round 2 are those F4 called in 5.33 and the corrected pots of R1; the kit records are those of R1
  const R33 = J(path.join(c533, 'rules.json')), T33 = J(path.join(c533, 'tables.json')), K = R.loadKit(kitDir);
  const called = R33.F4.called.slice().sort(), corrected = T33.pots.filter(p => p.corrected).map(p => p.key).sort(), kitKeys = K.pots.map(p => p.key).sort(), valKeys = vals.map(v => v.key).sort();
  add('P3 the 7 pots of round 2 are the 7 pots called by F4 in 5.33 and the corrected pots of R1', called.length === 7 && [kitKeys, corrected, valKeys].every(a => JSON.stringify(a) === JSON.stringify(called)), called.join(', '));
  const m = P26.loadChart(c533, 'R1').m, refs = P19.references(m, K.pots.map(p => ({ key: p.key, text: p.text })));
  const diff = [];
  for (const p of K.pots) {
    const a = p.ref, b = refs[p.key];
    if (!b || a.pot !== b.pot || a.oop !== b.oop || a.ip !== b.ip) { diff.push(p.key + ': pot or seats'); continue; }
    for (const s of [a.oop, a.ip]) for (const k of ['reach', 'cand', 'est']) if (JSON.stringify(a.seats[s][k]) !== JSON.stringify(b.seats[s][k])) diff.push(p.key + ' seat ' + s + ' ' + k);
  }
  const whole = K.pots.every(p => JSON.stringify(p.ref) === JSON.stringify({ ...refs[p.key], text: p.text, chart: 'R1' }));
  add('P3 each kit533r record equals references() of tools/pf519.js on the R1 state (pot, seats, reach, cand, est)', diff.length === 0, diff.length ? diff.join('; ') : 'the whole records are ' + (whole ? 'identical' : 'equal in the named fields'));
  // P4: tools/pf533.js rules, unchanged, on a copy of the 5.33 chart folder writes its rules.json byte for byte
  const c = fs.mkdtempSync(path.join(os.tmpdir(), 'pf535-c533-'));
  for (const f of fs.readdirSync(c533)) fs.copyFileSync(path.join(c533, f), path.join(c, f));
  fs.rmSync(path.join(c, 'rules.json'));
  P33.rules(c, eDir);
  const r4 = fs.readFileSync(path.join(c, 'rules.json')), r4o = fs.readFileSync(path.join(c533, 'rules.json'));
  add('P4 tools/pf533.js rules on a copy of the 5.33 chart folder writes rules.json byte for byte as in 5.33', Buffer.compare(r4, r4o) === 0, 'd(C1, C2) ' + J(path.join(c533, 'rules.json')).F2.d.C1_C2);
  fs.rmSync(c, { recursive: true, force: true });
  const out = { release: '5.35', plan: 'plan-5.35.json step1_preconditions (P2: validation/5.35/check/p2check.py)', round2Zip: zsha, round2ValuesSha256: sha(orig['round2-values.json']), checks, allPass: checks.every(x => x.pass) };
  WP(outFile, out);
  console.log(out.allPass ? 'P1, P3 and P4 pass' : 'A PRECONDITION FAILED: no R2');
  return out;
}

// ---------------- step 2: the table of R2 ----------------
function tables(dir, valuesFile, c533, kitDir) {
  const V = J(valuesFile), T1 = J(path.join(c533, 'tables-R1.json')), R33 = J(path.join(c533, 'rules.json')), K = require('./pf533r.js').loadKit(kitDir);
  const byKey = Object.fromEntries(V.map(v => [v.key, v])), keys = Object.keys(T1);
  if (keys.length !== 7 || V.length !== 7 || !keys.every(k => byKey[k] && R33.F4.called.includes(k))) throw new Error('the round-2 values are not the 7 pots of R1');
  const T = {};
  for (const k of keys) {
    const c = byKey[k].correction, seats = Object.keys(T1[k]);
    if (JSON.stringify(Object.keys(c)) !== JSON.stringify(seats)) throw new Error(k + ': the seats differ from those of R1');
    for (const p of seats) if (c[p].length !== NC || !c[p].every(Number.isFinite)) throw new Error(k + ' seat ' + p + ': not 169 numbers');
    T[k] = Object.fromEntries(seats.map(p => [p, c[p]]));
  }
  fs.mkdirSync(dir, { recursive: true }); W(path.join(dir, 'tables-R2.json'), T);
  // reported, not deciding: the size of the corrections (reach-weighted mean absolute value, points, at the ranges of R1)
  const sizes = K.pots.map(pot => {
    const ref = pot.ref, size = (t) => { const a = [ref.oop, ref.ip].map(p => { let s = 0, d = 0; for (let h = 0; h < NC; h++) { if (!ref.seats[p].cand[h]) continue; const w = pi[h] * ref.seats[p].reach[h]; s += w * Math.abs(t[p][h]); d += w; } return s / d; }); return 100 * (a[0] + a[1]) / 2; };
    const delta = Object.fromEntries([ref.oop, ref.ip].map(p => [p, T[pot.key][p].map((v, h) => v - T1[pot.key][p][h])]));
    return { key: pot.key, text: pot.text, meanAbsCorrectionPoints: { R1: size(T1[pot.key]), R2: size(T[pot.key]) }, meanAbsChangeR2vsR1Points: size(delta) };
  });
  WP(path.join(dir, 'tables-R2-sizes.json'), { plan: 'plan-5.35.json step2_R2 (reported, not deciding)', note: 'reach-weighted (pi x reach at R1) mean absolute correction, in points of equity share', pots: sizes });
  for (const s of sizes) console.log(s.text.padEnd(32) + ' mean |correction| R1 ' + s.meanAbsCorrectionPoints.R1.toFixed(2) + ', R2 ' + s.meanAbsCorrectionPoints.R2.toFixed(2) + ', mean |R2 - R1| ' + s.meanAbsChangeR2vsR1Points.toFixed(2) + ' points');
  return T;
}

// ---------------- step 2: the two solves of R2 ----------------
function same(a, b, outFile) {
  const st = ['chart-R2.state'].map(f => Buffer.compare(fs.readFileSync(path.join(a, f)), fs.readFileSync(path.join(b, f))) === 0)[0];
  const strip = (d) => { const t = fs.readFileSync(path.join(d, 'chart-R2.json'), 'utf8'), m = t.match(/"seconds":[-0-9.eE+]+,/g); if (!m || m.length !== 1) throw new Error(d + ': chart-R2.json has not exactly one seconds field'); return { text: t.replace(/"seconds":[-0-9.eE+]+,/, ''), seconds: J(path.join(d, 'chart-R2.json')).seconds }; };
  const A = strip(a), B = strip(b), js = A.text === B.text;
  const out = { release: '5.35', plan: 'plan-5.35.json step2_R2.solve', stateSame: st, jsonSameButSeconds: js, seconds: [A.seconds, B.seconds], stateSha256: sha(fs.readFileSync(path.join(a, 'chart-R2.state'))), same: st && js };
  WP(outFile, out);
  console.log('the two solves of R2: state ' + (st ? 'identical' : 'DIFFERENT') + ', chart-R2.json ' + (js ? 'identical but for seconds' : 'DIFFERENT') + ' (' + A.seconds.toFixed(1) + ' s and ' + B.seconds.toFixed(1) + ' s)' + (out.same ? '' : ': NO VERDICT'));
  return out;
}

// ---------------- step 3: the decision ----------------
function decide(dir, dec533File, g534File, preFile, p2File, sameFile) {
  const R = J(path.join(dir, 'rules.json')), D33 = J(dec533File), G = J(g534File), PRE = J(preFile), P2 = J(p2File), SAME = J(sameFile);
  const ex2 = R.F3.charts.R2 ? R.F3.charts.R2.exploitabilityPacked : null;
  const G534 = G.allChecksPass === true && G.part1 && G.part1.verdict === 'PASS';
  const pre = PRE.allPass === true && P2.allPass === true && SAME.same === true && typeof R.F4.pass === 'boolean' && ex2 != null;
  const fails = [];
  if (!pre) fails.push('NO VERDICT: ' + [!PRE.allPass && 'a precondition (P1, P3 or P4) failed', !P2.allPass && 'the Python recomputation of the corrections (P2) failed', !SAME.same && 'the two solves of R2 differ', typeof R.F4.pass !== 'boolean' && 'rule F4 has no result', ex2 == null && 'R2 has no exploitability'].filter(Boolean).join('; '));
  if (!R.F2.pass) fails.push('rule F2 failed: the twin charts differ by ' + R.F2.d.C1_C2.toFixed(2) + ' points, not less than ' + Math.min(R.F2.d.C1_518, R.F2.d.C2_518).toFixed(2));
  if (!R.F3.pass) fails.push('rule F3 failed: packed exploitability ' + (ex2 != null && ex2 > TOL ? ex2 : R.F3.charts.R1.exploitabilityPacked).toFixed(5) + ' bb a hand, above ' + TOL);
  if (R.F4.pass === false) fails.push('rule F4 failed: the round-2 chart moved ' + R.F4.d_R2_R1.toFixed(2) + ' points from round 1, not less than the twin difference ' + R.F2.d.C1_C2.toFixed(2));
  if (!D33.F6) fails.push('rule F6 failed in 5.33');
  if (!G534) fails.push('check G534 of 5.34 failed');
  const out = { release: '5.35', plan: 'plan-5.35.json step3_shownFirst (plan-5.33.json chart.shownFirst with plan-5.34.json part1_G534)', chart: 'R2',
    preconditions: { P1_P3_P4: PRE.allPass, P2: P2.allPass, twoSolvesSame: SAME.same },
    F1: D33.F1, F2: R.F2.pass, F3: R.F3.pass, F4: R.F4.pass, F5: 'B0 of 5.35 (a failure refuses the release)', F6: D33.F6, G534,
    numbers: { d_R2_R1: R.F4.d_R2_R1, d_C1_C2: R.F2.d.C1_C2, marginF4: R.F2.d.C1_C2 - R.F4.d_R2_R1, exploitabilityPackedR2: ex2, toleranceF3: TOL, iterationsR2: R.F3.charts.R2 ? R.F3.charts.R2.iterations : null,
      g534PooledGain: G.part1 && G.part1.pooledGain },
    shownFirst: fails.length === 0,
    why: fails.length ? fails.join('; ') : 'rules F1 to F6 and the check G534 all pass (F4: the round-2 chart moved ' + R.F4.d_R2_R1.toFixed(2) + ' points from round 1, less than the twin difference ' + R.F2.d.C1_C2.toFixed(2) + ')' };
  WP(path.join(dir, 'decision.json'), out);
  console.log('R2 shown first: ' + out.shownFirst + ' (' + out.why + ')');
  return out;
}

// ---------------- step 5 (reported): R2 beside R1, node by node ----------------
function vsR1(dir) {
  const charts = { C1: loadPacked(dir, 'C1').m, C2: loadPacked(dir, 'C2').m, R1: loadPacked(dir, 'R1').m, R2: loadPacked(dir, 'R2').m };
  const T = Object.fromEntries(Object.entries(charts).map(([k, m]) => [k, P33.nodeTable(m)]));
  const nodes = Object.keys(T.R1).filter(k => T.R2[k] && T.C1[k] && T.C2[k]), rows = [];
  for (const k of nodes) for (const kd of ['fold', 'call', 'raise', 'allIn']) {
    const a = T.R1[k].pct[kd], b = T.R2[k].pct[kd], c1 = T.C1[k].pct[kd], c2 = T.C2[k].pct[kd];
    if (Math.max(a, b, c1, c2) < 0.05) continue;
    rows.push({ node: k, action: kd, R1: a, R2: b, move: b - a, twin: Math.abs(c1 - c2), largerThanTwin: Math.abs(b - a) > Math.abs(c1 - c2) });
  }
  const cls = [];
  for (const k of nodes) for (let h = 0; h < NC; h++) {
    const a = T.R1[k].cls[h], b = T.R2[k].cls[h], c1 = T.C1[k].cls[h], c2 = T.C2[k].cls[h];
    if (!a || !b || a.reach < 0.001 || b.reach < 0.001) continue;
    for (const kd of ['fold', 'call', 'raise', 'allIn']) cls.push({ cls: EM.CLASS_NAMES[h], node: k, action: kd, R1: 100 * a[kd], R2: 100 * b[kd], move: 100 * (b[kd] - a[kd]), twin: c1 && c2 ? 100 * Math.abs(c1[kd] - c2[kd]) : null, weight: pi[h] * Math.min(a.reach, b.reach) * T.R2[k].reachedPct / 100 });
  }
  const bigger = (x, y) => Math.abs(x.move) - Math.abs(y.move) > 1e-9 || (Math.abs(Math.abs(x.move) - Math.abs(y.move)) <= 1e-9 && x.weight > y.weight);
  const best = new Map(); for (const r of cls) { const b = best.get(r.cls); if (!b || bigger(r, b)) best.set(r.cls, r); }
  const top = [...best.values()].sort((a, b) => (bigger(a, b) ? -1 : bigger(b, a) ? 1 : 0)).slice(0, 15).map(r => ({ ...r, largerThanTwin: r.twin != null && Math.abs(r.move) > r.twin }));
  const v1 = s4(charts.R1), v2 = s4(charts.R2), vc1 = s4(charts.C1), vc2 = s4(charts.C2);
  const out = { plan: 'plan-5.35.json step5_changes (reported, not deciding): R2 beside R1', d_R2_R1: P33.dS4(v2, v1), d_C1_C2: P33.dS4(vc1, vc2), rows, topClasses: top, nodesCompared: nodes,
    actionsLargerThanTwin: rows.filter(r => r.largerThanTwin).length, actions: rows.length };
  WP(path.join(dir, 'changes-R2-R1.json'), out);
  const f = (v) => v.toFixed(1).padStart(5);
  console.log('R2 beside R1: d ' + out.d_R2_R1.toFixed(3) + ' points (twin difference ' + out.d_C1_C2.toFixed(3) + '); ' + out.actionsLargerThanTwin + ' of ' + out.actions + ' node actions moved more than the twins differ');
  for (const k of nodes) console.log(k.padEnd(34) + ['fold', 'call', 'raise', 'allIn'].map(kd => { const r = rows.find(x => x.node === k && x.action === kd); return r ? kd + ' ' + f(r.R1) + ' -> ' + f(r.R2) + (r.largerThanTwin ? '*' : ' ') : ''; }).join('  '));
  console.log('the 15 classes that moved most from R1 to R2:'); for (const r of top) console.log('  ' + r.cls.padEnd(4) + ' ' + r.node.padEnd(34) + r.action.padEnd(6) + f(r.R1) + ' -> ' + f(r.R2) + ' (move ' + r.move.toFixed(1) + ', twin ' + (r.twin == null ? '-' : r.twin.toFixed(1)) + (r.largerThanTwin ? ', larger' : ', inside') + ')');
  return out;
}

// ---------------- step 4: the library web/lib_deeplib535.js ----------------
function rle(alph, s) { let o = ''; for (let i = 0; i < s.length;) { let j = i; while (j < s.length && s[j] === s[i] && j - i < 67) j++; const run = j - i; o += run >= 4 ? '.' + s[i] + alph[run - 4] : s.slice(i, j); i = j; } return o; }
function library(outFile, dir) {
  const name = 'R2', DL = EM.DEEP_LIB6, j = J(path.join(dir, 'chart-' + name + '.json')), R = J(path.join(dir, 'rules.json')), T = J(path.join(dir, 'tables.json')), dec = J(path.join(dir, 'decision.json'));
  if (dec.chart !== 'R2' || typeof dec.shownFirst !== 'boolean') throw new Error('decision.json is not the decision of 5.35');
  const { m } = loadPacked(dir, name), now = P19.references(m, T.pots.map(p => ({ key: p.key, text: p.text })));
  let flopNoAllIn = 0; P19.visit(m, (nd, reach, mass) => { if (nd.type === 2 && !nd.allIn) flopNoAllIn += mass; });
  const pots = T.pots.map(p => ({ key: p.key, text: p.text, values: p.corrected ? 'flop solves' : 'estimate',
    why: p.corrected ? p.why + '; round 2: solved again at the ranges of the round-1 chart' : p.why + '; it passed its retest in 5.34 at the ranges of the round-1 chart, so it is a candidate for a later chart under a new model identifier',
    shareOfDeals: +now[p.key].mass.toFixed(5) }));
  const solvedShare = pots.filter(p => p.values === 'flop solves').reduce((a, p) => a + p.shareOfDeals, 0), keptShare = pots.filter(p => p.values !== 'flop solves').reduce((a, p) => a + p.shareOfDeals, 0);
  const meta = { chart: name, round: 2, it: j.iterations, ex: +j.exploitabilityPacked.toFixed(5), flopset: 'flopset-5.32-v1', pots,
    shareOfDealsFlopSolves: +solvedShare.toFixed(4), shareOfDealsSeeingAFlopWithoutAllIn: +flopNoAllIn.toFixed(4), shareOfDealsOtherFlopPots: +(flopNoAllIn - solvedShare - keptShare).toFixed(4),
    rules: { F1: 'PASS on ' + pots.filter(p => p.values === 'flop solves').length + ' pots', F2: R.F2.pass, F3: R.F3.pass, F4: R.F4.pass, F5: dec.F5, F6: dec.F6, G534: dec.G534 },
    d: { R2_R1: +R.F4.d_R2_R1.toFixed(4), C1_C2: +R.F2.d.C1_C2.toFixed(4) },
    first: !!dec.shownFirst, why: dec.why };
  const lib = { model: MODEL, engineModel: ENGINE_MODEL, alph: DL.alph, depths: [S], base: { ...DL.base, model: ENGINE_MODEL, maxIn: 3, cold: false }, charts: { [S]: { solved: j.solved, data: rle(DL.alph, j.pack), meta } } };
  const js = "(function (EM) {\n'use strict';\n// Preflop chart model " + MODEL + " (5.35), six-max 25 bb, 0.1 bb ante per dealt seat, the 5.18 rules (at most three players in\n// a pot, no cold 4-bets): the rules and pots of pf-5.31-fs-v1 with the round-2 values. The heads-up pots listed in meta.pots as\n// \"flop solves\" are valued with the hand values of flop solves on flopset-5.32-v1, solved on the user's PC at the ranges of the\n// round-1 chart (5.33 round 2), through the solved table of the pf-5.19-v1 mechanism of lib_deep.js; every other pot keeps the\n// 5.18 estimate (tools/pf535.js, release-5.35/plan-5.35.json).\nEM.DEEP_LIB535 = " +
    JSON.stringify(lib) + ";\n})(globalThis.EM || (globalThis.EM = {}));\n";
  fs.writeFileSync(outFile, js); console.log('wrote ' + outFile + ', ' + js.length + ' bytes; shown first: ' + meta.first);
}

module.exports = { MODEL, ENGINE_MODEL, ROUND2_ZIP_SHA, pre, tables, same, decide, vsR1, library };
if (require.main === module) {
  const [cmd, a, b, c, d, e, f] = process.argv.slice(2);
  if (cmd === 'pre') { const o = pre(a, b, c, d, e); process.exit(o.allPass ? 0 : 1); }
  else if (cmd === 'tables') tables(a, b, c, d);
  else if (cmd === 'same') { const o = same(a, b, c); process.exit(o.same ? 0 : 1); }
  else if (cmd === 'decide') decide(a, b, c, d, e, f);
  else if (cmd === 'vsr1') vsR1(a);
  else if (cmd === 'library') library(a, b);
  else { console.error('usage: node pf535.js pre|tables|same|decide|vsr1|library ... (see the head of this file)'); process.exit(2); }
}
