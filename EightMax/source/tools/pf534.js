// EightMax 5.34 (release-5.34/plan-5.34.json): the chart check of pf-5.31-fs-v1 for the user's PC.
// Part 1, G534: the round-2 values (set 1 and set 2 of flopset-5.32-v1, solved on the user's PC at the ranges of the round-1
// chart R1) against 164 fresh random flops (refset-5.34-v1) at the same ranges, on the 7 corrected pots (1,148 reference
// solves). Part 2: one retest of UTG Raise 2, BB Call 1 at its R1 ranges, rule V11 and A11 as in F1 (292 solves).
// Every solve is tools/pf519.js flop on {ref, cards, w: 1}, unchanged; the solve pool and the zip writer are those of
// tools/pf532a.js, unchanged.
//
//   node pf534.js draw     <out refflops.json> <flops-5.26.json> <flopset-5.32-v1 json>   refset-5.34-v1 (plan referenceFlops)
//   node pf534.js kit      <kit dir> <chart dir> <refflops.json> <kit533r dir>   the kit (pots, flops, times) and its manifest
//   node pf534.js devtimes <kit dir> <work dir>    the first 6 jobs of every pot, 3 at a time (development machine)
//   node pf534.js report   <work dir> <kit dir> [quick]     the PC's report: solves per pot, part 2's V11 and A11
//   node pf534.js g534     <chart-check results dir> <round-2 results dir> <kit534c dir> <kit533r dir> <out json>
//                          G534 and the retest from the raw files of both zips, with every check of the plan
'use strict';
const A = require('./pf532a.js');   // the solve pool, one solve, the zip writer, the digest (unchanged)
const P = require('./pf530.js');    // aggW, werrP, mulberry32, indexOfCards (unchanged)
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const NC = 169, SEED_DRAW = 5340001, SEED_BOOT = 5300002, NBOOT = 2000, NREF = 164;
const KIT_FILES = ['pots.json', 'refflops.json', 'flopset.json', 'times.json', 'devtimes.json'];
const RETEST_KEY = '0:Raise 2|5:Call 1', RETEST_TEXT = 'UTG Raise 2, BB Call 1';
const J = (f) => JSON.parse(fs.readFileSync(f, 'utf8')), W = (f, o) => fs.writeFileSync(f, JSON.stringify(o)), WP = (f, o) => fs.writeFileSync(f, JSON.stringify(o, null, 1));
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const potId = (k) => k.replace(/[^A-Za-z0-9]+/g, '_');
const libs = () => { process.env.EXTRA_LIBS = process.env.EXTRA_LIBS || 'lib_wasm.js,lib_postflop.js,lib_flops.js,lib_deep.js,lib_deeplib.js,lib_deeplib6.js'; return require('./loadlib.js'); };

// ---------------- refset-5.34-v1 (plan referenceFlops) ----------------
// one key u^(1/w) per class of EM.flopsAll() in its order (mulberry32(5340001)), as tools/pf526.js draw; the excluded classes
// (the 164 of 5.26 and the 128 of flopset-5.32-v1) are removed; the 164 largest keys, largest first
function drawRef(flops526File, flopsetFile) {
  const EM = libs(), all = EM.flopsAll(), rnd = P.mulberry32(SEED_DRAW);
  const old = J(flops526File).flops.map(f => P.indexOfCards(f.cards)), set = J(flopsetFile).sets.flatMap(s => s.flops.map(f => P.indexOfCards(f.cards)));
  const excluded = new Set([...old, ...set]);
  if (excluded.size !== old.length + set.length) throw new Error('the excluded flops overlap: ' + excluded.size + ' classes from ' + (old.length + set.length));
  const keyed = all.map((f, i) => ({ i, k: Math.pow(rnd(), 1 / f.w) })).filter(e => !excluded.has(e.i)).sort((x, y) => y.k - x.k).slice(0, NREF);
  const wAll = all.reduce((a, f) => a + f.w, 0), wEx = [...excluded].reduce((a, i) => a + all[i].w, 0);
  return { identifier: 'refset-5.34-v1', plan: 'plan-5.34.json referenceFlops', seed: SEED_DRAW, method: 'Efraimidis-Spirakis keys u^(1/w), mulberry32, over EM.flopsAll() in its order; the excluded classes removed; the 164 largest keys',
    excluded: { classes: excluded.size, of: all.length, weightShare: wEx / wAll, what: 'the 164 reference flops of 5.26 and the 128 flops of flopset-5.32-v1' },
    flops: keyed.map((e, j) => ({ draw: j + 1, cards: all[e.i].cards, text: all[e.i].cards.map(EM.cardStr).join(''), weight: all[e.i].w, tags: all[e.i].tags })) };
}
function draw(out, flops526File, flopsetFile) {
  const r = drawRef(flops526File, flopsetFile);
  if (fs.existsSync(out)) { if (fs.readFileSync(out, 'utf8') !== JSON.stringify(r)) throw new Error(out + ' exists and differs from the draw: it is written once'); console.log('refset-5.34-v1: ' + out + ' already holds this draw'); return r; }
  W(out, r);
  console.log('refset-5.34-v1: ' + r.flops.length + ' flops (seed ' + SEED_DRAW + '); excluded ' + r.excluded.classes + ' classes, ' + (100 * r.excluded.weightShare).toFixed(1) + '% of the weight');
  return r;
}

// ---------------- the kit ----------------
function kit(kitDir, chartDir, refflopsFile, kit533rDir) {
  const EM = libs(), P19 = require('./pf519.js'), P26 = require('./pf526.js');
  fs.mkdirSync(kitDir, { recursive: true });
  const K3 = J(path.join(kit533rDir, 'pots.json')), T3 = J(path.join(kit533rDir, 'times.json')), RF = J(refflopsFile);
  // the record of UTG Raise 2, BB Call 1 at R1's ranges, made as tools/pf533r.js kit makes the others; the 7 records of the
  // round-2 kit are made again the same way and must equal them, as a check of the procedure
  const m = P26.loadChart(chartDir, 'R1').m, keys = [...K3.pots.map(p => p.key), RETEST_KEY];
  const refs = P19.references(m, keys.map(k => ({ key: k, text: k })));
  for (const p of K3.pots) { const again = { ...refs[p.key], text: p.text, chart: 'R1' }; if (JSON.stringify(again) !== JSON.stringify(p.ref)) throw new Error('references() on R1 does not give the record of the round-2 kit for ' + p.text); }
  const pots = K3.pots.map(p => ({ order: p.order, part: 1, key: p.key, text: p.text, shareOfDealsR1: p.shareOfDealsR1, ref: p.ref }));
  pots.push({ order: K3.pots.length + 1, part: 2, key: RETEST_KEY, text: RETEST_TEXT, shareOfDealsR1: refs[RETEST_KEY].mass, ref: { ...refs[RETEST_KEY], text: RETEST_TEXT, chart: 'R1' } });
  W(path.join(kitDir, 'pots.json'), { plan: 'plan-5.34.json', chart: 'R1 of pf-5.31-fs-v1', chartR1Sha256: K3.chartR1Sha256, round2KitPotsSha256: sha(fs.readFileSync(path.join(kit533rDir, 'pots.json'))), pots });
  fs.copyFileSync(refflopsFile, path.join(kitDir, 'refflops.json'));
  fs.copyFileSync(path.join(kit533rDir, 'flopset.json'), path.join(kitDir, 'flopset.json'));
  // the runtime estimate (plan part3_launcher.estimate): seconds a solve of the round-2 kit (the user's Stage A set-flop
  // seconds of the same pot; the benchmark pot from the development machine x the PC's ratio); for UTG Raise 2, BB Call 1 its
  // Stage A set-flop seconds (validation/5.33/chart/round2-estimate.json pcMeanSetSeconds)
  const est533 = J(path.join(chartDir, 'round2-estimate.json'));
  const sec = (p) => (p.part === 1 ? T3.pots[p.order].seconds : est533.pcMeanSetSeconds[RETEST_KEY]);
  for (const p of pots.filter(q => q.part === 1)) if (T3.pots[p.order].key !== p.key) throw new Error('times.json of the round-2 kit is not in pot order');
  const times = { note: 'seconds a solve on the PC that sent the Stage A results: its Stage A set-flop seconds of the same pot at the ranges of chart E (for the benchmark pot, not in Stage A, the development machine x the PC-to-development ratio over Stage A), as tools/kit533r/times.json; the ranges of R1 and the flops differ, so these are estimates; the runner measures and corrects them as it goes',
    wallFactor: T3.wallFactor, pcToDevelopmentRatio: T3.pcToDevelopmentRatio,
    pots: Object.fromEntries(pots.map(p => [p.order, { key: p.key, text: p.text, part: p.part, solves: jobsCount(p, RF), seconds: sec(p), from: p.part === 1 ? T3.pots[p.order].from : 'Stage A on the PC' }])) };
  times.solves = pots.reduce((a, p) => a + jobsCount(p, RF), 0);
  times.hoursAt6 = pots.reduce((a, p) => a + jobsCount(p, RF) * sec(p), 0) / 6 * times.wallFactor / 3600;
  W(path.join(kitDir, 'times.json'), times);
  if (!fs.existsSync(path.join(kitDir, 'devtimes.json'))) W(path.join(kitDir, 'devtimes.json'), { note: 'not measured yet', pots: {} });
  manifest(kitDir);
  console.log('kit: ' + pots.length + ' pots, ' + times.solves + ' solves; estimate about ' + times.hoursAt6.toFixed(1) + ' hours at 6 solves at a time');
  for (const p of pots) console.log('  ' + p.order + '. part ' + p.part + ' ' + p.text.padEnd(32) + (100 * p.shareOfDealsR1).toFixed(2) + '% of deals in R1, ' + [p.ref.oop, p.ref.ip].map(s => p.ref.seats[s].position + ' ' + p.ref.seats[s].classes + ' classes').join(', ') + ', ' + jobsCount(p, RF) + ' solves, about ' + sec(p).toFixed(0) + ' s a solve');
}
const jobsCount = (p, RF) => (p.part === 1 ? RF.flops.length : 128 + RF.flops.length);
function manifest(kitDir) { W(path.join(kitDir, 'manifest.json'), Object.fromEntries(KIT_FILES.map(f => [f, sha(fs.readFileSync(path.join(kitDir, f)))]))); }
function loadKit(kitDir) {
  const m = J(path.join(kitDir, 'manifest.json')), bad = KIT_FILES.filter(f => sha(fs.readFileSync(path.join(kitDir, f))) !== m[f]);
  if (bad.length || Object.keys(m).length !== KIT_FILES.length) throw new Error('the kit files do not match their SHA-256 (' + bad.join(', ') + '): the release folder is damaged; extract the archive again');
  return { pots: J(path.join(kitDir, 'pots.json')).pots, refflops: J(path.join(kitDir, 'refflops.json')), flopset: J(path.join(kitDir, 'flopset.json')), times: J(path.join(kitDir, 'times.json')), devtimes: J(path.join(kitDir, 'devtimes.json')) };
}
// the jobs of one pot: part 1 the 164 reference flops; part 2 set 1, set 2 and reference alternating, as in Stage A
function potJobs(K, pot) {
  const ref = K.refflops.flops, jobs = [];
  const rj = (f) => ({ id: 'R-N' + String(f.draw).padStart(3, '0') + '-' + f.text, part: 'ref', cards: f.cards, draw: f.draw, text: f.text });
  if (pot.part === 1) for (const f of ref) jobs.push(rj(f));
  else {
    const s1 = K.flopset.sets[0].flops, s2 = K.flopset.sets[1].flops;
    const sj = (st, f) => ({ id: 'S' + st + '-' + String(f.index).padStart(4, '0') + '-' + f.text, part: 'set' + st, cards: f.cards, weight: f.weight, text: f.text });
    for (let i = 0; i < Math.max(s1.length, s2.length, ref.length); i++) { if (i < s1.length) jobs.push(sj(1, s1[i])); if (i < s2.length) jobs.push(sj(2, s2[i])); if (i < ref.length) jobs.push(rj(ref[i])); }
  }
  return jobs.map(j => ({ ...j, pot: pot.order, key: pot.key, ref: pot.ref }));
}
const potDir = (work, pot) => path.join(work, 'pot-' + pot.order + '-' + potId(pot.key));

// ---------------- the development machine's first 6 solves of every pot ----------------
async function devtimes(kitDir, work) {
  const K = loadKit(kitDir), out = { note: 'the first 6 jobs of every pot solved on the development machine, 3 at a time (4 logical processors); seconds as measured inside the solve; digest = SHA-256 of {iterations, num, den}', machine: { cpus: require('os').cpus().length, model: require('os').cpus()[0].model, node: process.version }, pots: {} };
  for (const pot of K.pots) {
    const jobs = potJobs(K, pot).slice(0, 6), d = potDir(work, pot), rows = [];
    const todo = jobs.filter(j => !fs.existsSync(path.join(d, j.id + '.json')));
    await A.pool(d, todo, 3, (j, r) => console.log('  pot ' + pot.order + ' ' + j.id + ' ' + r.hands.join('x') + ' hands, ' + r.iterations + ' it, ' + r.seconds.toFixed(0) + ' s'));
    for (const j of jobs) { const r = J(path.join(d, j.id + '.json')); rows.push({ id: j.id, seconds: r.seconds, iterations: r.iterations, hands: r.hands, digest: A.digest(r) }); }
    out.pots[pot.order] = { key: pot.key, text: pot.text, jobs: rows, meanSeconds: rows.reduce((a, r) => a + r.seconds, 0) / rows.length };
    console.log('pot ' + pot.order + ' ' + pot.text + ': mean ' + out.pots[pot.order].meanSeconds.toFixed(0) + ' s a solve');
  }
  const ratio = K.times.pcToDevelopmentRatio;
  out.estimateFromTheseTimes = { note: 'reported beside the plan estimate: these seconds x the PC-to-development ratio, x the number of solves of each pot, / 6, x the wall factor', ratio, hoursAt6: K.pots.reduce((a, p) => a + potJobs(K, p).length * out.pots[p.order].meanSeconds * ratio, 0) / 6 * K.times.wallFactor / 3600 };
  W(path.join(kitDir, 'devtimes.json'), out); manifest(kitDir);
  console.log('estimate from these times: about ' + out.estimateFromTheseTimes.hoursAt6.toFixed(1) + ' hours on the PC at 6 solves at a time');
  return out;
}

// ---------------- loading and checking results ----------------
function loader(pot, dir) {
  const ref = pot.ref;
  return (j) => {
    const r = J(path.join(dir, j.id + '.json'));
    if (r.key !== pot.key || JSON.stringify(r.cards) !== JSON.stringify(j.cards)) throw new Error(j.id + ' belongs to another job');
    for (const k of ['num', 'den']) for (const p of [ref.oop, ref.ip]) if (!Array.isArray(r[k][p]) || r[k][p].length !== NC || !r[k][p].every(Number.isFinite)) throw new Error(j.id + ': ' + k + ' of seat ' + p + ' is not 169 finite values');
    return r;
  };
}
// the folder holds exactly the results of these jobs, nothing missing, nothing extra (the .job and .tmp files of a cut-off
// solve are not results)
function exactly(dir, jobs) {
  const have = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => /\.json$/.test(f)).sort() : [], want = jobs.map(j => j.id + '.json').sort();
  return { ok: JSON.stringify(have) === JSON.stringify(want), have: have.length, want: want.length, missing: want.filter(f => !have.includes(f)).length, extra: have.filter(f => !want.includes(f)) };
}
const est0 = (ref) => ({ [ref.oop]: ref.seats[ref.oop].est, [ref.ip]: ref.seats[ref.ip].est });
const ci = (v) => { const s = Float64Array.from(v).sort(); return [s[Math.floor(0.025 * NBOOT)], s[Math.ceil(0.975 * NBOOT) - 1]]; };
const mean2 = (u1, u2, ref) => { const u = {}; for (const p of [ref.oop, ref.ip]) u[p] = u1[p].map((v, h) => (v == null || u2[p][h] == null ? null : (v + u2[p][h]) / 2)); return u; };
// per pot: the point values and, over the F1 resamples (mulberry32(5300002), started anew), D1, D2 and the gain with u
function pairs(ref, u1, u2, R) {
  const e = est0(ref), u = mean2(u1, u2, ref), werr = (a, b) => P.werrP(ref, a, b, true).both;
  const stat = (rs) => { const r = P.aggW(ref, rs, null); const x = werr(e, r); return { e: x, u1: werr(u1, r), u2: werr(u2, r), u: werr(u, r) }; };
  const pt = stat(R), rnd = P.mulberry32(SEED_BOOT), D1 = new Float64Array(NBOOT), D2 = new Float64Array(NBOOT), G = new Float64Array(NBOOT), picks = [];
  for (let b = 0; b < NBOOT; b++) { const s = [], ix = []; for (let i = 0; i < R.length; i++) { const k = Math.floor(rnd() * R.length); ix.push(k); s.push(R[k]); } const st = stat(s); D1[b] = st.e - st.u1; D2[b] = st.e - st.u2; G[b] = st.e - st.u; if (b < 3) picks.push(ix.slice(0, 5)); }
  const d1 = { point: pt.e - pt.u1, ci95: ci(D1) }, d2 = { point: pt.e - pt.u2, ci95: ci(D2) }, g = { point: pt.e - pt.u, ci95: ci(G) };
  const m12 = werr(u1, u2), m1e = werr(u1, e), m2e = werr(u2, e);
  return { mse: { e_uR: pt.e, u1_uR: pt.u1, u2_uR: pt.u2, u_uR: pt.u }, V11: { D1: d1, D2: d2, pass: d1.ci95[0] > 0 && d2.ci95[0] > 0 }, A11: { mse_u1_u2: m12, mse_u1_e: m1e, mse_u2_e: m2e, pass: m12 < Math.min(m1e, m2e) }, gain: g, boot: { D1, D2, G }, firstPicks: picks, u };
}
const setValues = (pot, jobs, load) => { const set = (s) => { const js = jobs.filter(j => j.part === 'set' + s); return { res: js.map(load), w: js.map(j => j.weight) }; }; const S1 = set(1), S2 = set(2); return { u1: P.aggW(pot.ref, S1.res, S1.w), u2: P.aggW(pot.ref, S2.res, S2.w), all: [...S1.res, ...S2.res] }; };
const solveStats = (all) => ({ count: all.length, meanSeconds: all.reduce((a, r) => a + r.seconds, 0) / all.length, iterations: [Math.min(...all.map(r => r.iterations)), Math.max(...all.map(r => r.iterations))], largestExploitabilityPctPot: Math.max(...all.map(r => r.exploitabilityPctPot)), aboveHalfPercent: all.filter(r => r.exploitabilityPctPot > 0.5).length });

// ---------------- the PC's report ----------------
function report(work, kitDir, quick, log = console.log) {
  const K = loadKit(kitDir), rows = [];
  for (const pot of K.pots) {
    const jobs = potJobs(K, pot), dir = potDir(work, pot), have = jobs.filter(j => fs.existsSync(path.join(dir, j.id + '.json')));
    const row = { order: pot.order, part: pot.part, key: pot.key, text: pot.text, shareOfDealsR1: pot.shareOfDealsR1, solved: have.length, of: jobs.length };
    if (have.length === jobs.length) {
      const load = loader(pot, dir), R = jobs.filter(j => j.part === 'ref').map(load);
      if (pot.part === 2) {
        const S = setValues(pot, jobs, load), x = pairs(pot.ref, S.u1, S.u2, R);
        Object.assign(row, { mse: x.mse, V11: x.V11, A11: x.A11, verdict: x.V11.pass && x.A11.pass ? 'PASS' : 'FAIL', solves: solveStats([...S.all, ...R]) });
      } else {
        const uR = P.aggW(pot.ref, R, null);
        Object.assign(row, { mse_e_uR: P.werrP(pot.ref, est0(pot.ref), uR, true).both, verdict: 'DONE (G534 needs the round-2 zip: computed on the development machine)', solves: solveStats(R) });
      }
    } else row.verdict = 'NOT FINISHED (' + have.length + ' of ' + jobs.length + ' solves)';
    rows.push(row);
  }
  const same = []; for (const pot of K.pots) { const dv = K.devtimes.pots[pot.order]; if (!dv) continue; for (const j of dv.jobs) { const f = path.join(potDir(work, pot), j.id + '.json'); if (fs.existsSync(f)) same.push({ pot: pot.order, id: j.id, identical: A.digest(J(f)) === j.digest }); } }
  const done = rows.filter(r => r.solved === r.of).length, complete = done === K.pots.length && !quick;
  const out = { release: '5.34', plan: 'plan-5.34.json', referenceFlops: K.refflops.identifier, quick: !!quick, pots: rows,
    status: complete ? 'COMPLETE: all ' + rows.reduce((a, r) => a + r.of, 0) + ' solves; G534 (part 1) is computed on the development machine from this zip and the round-2 zip; every verdict is recomputed there from the raw files' : 'NOT COMPLETE: ' + (quick ? 'a quick trial' : done + ' of ' + K.pots.length + ' pots finished'),
    sameAsDevelopmentMachine: { note: 'reported, not deciding', compared: same.length, identical: same.filter(x => x.identical).length, rows: same } };
  WP(path.join(work, 'chart-check-report.json'), out);
  const f4 = (x) => (x * 1e4).toFixed(2), L = ['EightMax 5.34 chart check (' + K.refflops.identifier + ', 164 fresh reference flops, at the ranges of chart R1 of pf-5.31-fs-v1)' + (quick ? ': QUICK TRIAL, not a result' : ''), ''];
  for (const r of rows) L.push('  pot ' + r.order + ' (part ' + r.part + ') ' + r.text + ': ' + r.solved + ' of ' + r.of + ' solves' + (r.V11 ? '; MSE x 1e4 estimate ' + f4(r.mse.e_uR) + ', set 1 ' + f4(r.mse.u1_uR) + ', set 2 ' + f4(r.mse.u2_uR) + '; V11 D1 ' + f4(r.V11.D1.point) + ' [' + r.V11.D1.ci95.map(f4).join(', ') + '], D2 ' + f4(r.V11.D2.point) + ' [' + r.V11.D2.ci95.map(f4).join(', ') + ']; A11 ' + (r.A11.pass ? 'pass' : 'fail') + ' -> retest ' + r.verdict : ''));
  L.push('', out.status, 'Solves also made on the development machine: ' + same.length + ', identical number for number: ' + out.sameAsDevelopmentMachine.identical + ' (reported, not deciding).');
  fs.writeFileSync(path.join(work, 'summary.txt'), L.join('\n') + '\n');
  for (const l of L) if (l) log(l);
  return out;
}

// ---------------- G534 and the retest, from the raw files of both zips (plan part1_G534, part2_retest) ----------------
function g534(ccDir, r2Dir, kitDir, kit533rDir, outFile) {
  const checks = [], check = (name, ok, detail) => { checks.push({ check: name, pass: !!ok, detail: detail || '' }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ': ' + detail : '')); return !!ok; };
  let K, K3;
  try { K = loadKit(kitDir); check('the chart-check kit matches its manifest', true, KIT_FILES.join(', ')); } catch (e) { check('the chart-check kit matches its manifest', false, e.message); }
  try { K3 = require('./pf533r.js').loadKit(kit533rDir); check('the round-2 kit matches its manifest', true); } catch (e) { check('the round-2 kit matches its manifest', false, e.message); }
  if (!K || !K3) return finish({ checks }, outFile, 'NO VERDICT: a kit does not match its manifest');
  const R2 = require('./pf533r.js');
  const part1 = K.pots.filter(p => p.part === 1), retest = K.pots.find(p => p.part === 2);
  check('the reference flops are refset-5.34-v1: 164 distinct classes, none of the 5.26 reference or of flopset-5.32-v1', K.refflops.identifier === 'refset-5.34-v1' && K.refflops.flops.length === NREF && new Set(K.refflops.flops.map(f => P.indexOfCards(f.cards))).size === NREF && !K.refflops.flops.some(f => K3.flopset.sets.some(s => s.flops.some(g => P.indexOfCards(g.cards) === P.indexOfCards(f.cards)))));
  check('part 1 is the 7 corrected pots in the order of the round-2 kit, with the same records (key, reach, cand, est, pot)', part1.length === 7 && part1.every((p, i) => K3.pots[i].key === p.key && JSON.stringify(K3.pots[i].ref) === JSON.stringify(p.ref)));
  check('part 2 is UTG Raise 2, BB Call 1 at the ranges of R1', !!retest && retest.key === RETEST_KEY && retest.ref.chart === 'R1');
  // the folders: exactly their results; every result belongs to its job and holds 169 finite num and den for both players
  const pots = [];
  let complete = true;
  for (const pot of K.pots) {
    const jobs = potJobs(K, pot), dir = potDir(ccDir, pot), ex = exactly(dir, jobs);
    complete = check('chart check, pot ' + pot.order + ' (' + pot.text + '): the folder holds exactly its ' + jobs.length + ' results', ex.ok, ex.have + ' results' + (ex.missing ? ', ' + ex.missing + ' missing' : '') + (ex.extra.length ? ', extra ' + ex.extra.slice(0, 3).join(', ') : '')) && complete;
    pots.push({ pot, jobs, dir });
  }
  const r2 = [];
  if (part1.length === 7) for (const p3 of K3.pots) {
    const jobs = R2.potJobs(K3, p3), dir = R2.potDir(r2Dir, p3), ex = exactly(dir, jobs);
    complete = check('round 2, pot ' + p3.order + ' (' + p3.text + '): the folder holds exactly its ' + jobs.length + ' results', ex.ok, ex.have + ' results' + (ex.missing ? ', ' + ex.missing + ' missing' : '') + (ex.extra.length ? ', extra ' + ex.extra.slice(0, 3).join(', ') : '')) && complete;
    r2.push({ pot: p3, jobs, dir });
  }
  if (!complete || checks.some(c => !c.pass)) return finish({ checks }, outFile, 'NO VERDICT: results are missing or a check failed');
  let loaded = true; const values = {};
  const tryLoad = (name, fn) => { try { const v = fn(); check(name, true); return v; } catch (e) { loaded = false; check(name, false, e.message); return null; } };
  const rows = [];
  for (const x of r2) values[x.pot.key] = tryLoad('round 2, pot ' + x.pot.order + ': every result belongs to its job, 169 finite num and den for both players', () => setValues(x.pot, x.jobs, loader(x.pot, x.dir)));
  const refRes = {};
  for (const x of pots) refRes[x.pot.key] = tryLoad('chart check, pot ' + x.pot.order + ': every result belongs to its job, 169 finite num and den for both players', () => { const load = loader(x.pot, x.dir); return { R: x.jobs.filter(j => j.part === 'ref').map(load), S: x.pot.part === 2 ? setValues(x.pot, x.jobs, load) : null }; });
  if (!loaded) return finish({ checks }, outFile, 'NO VERDICT: a result does not belong to its job or is not finite');
  // part 1
  const sShare = part1.reduce((a, p) => a + p.shareOfDealsR1, 0), G = new Float64Array(NBOOT), G1 = new Float64Array(NBOOT), G2 = new Float64Array(NBOOT);
  let Gp = 0, G1p = 0, G2p = 0; const picks = [];
  for (const pot of part1) {
    const v = values[pot.key], R = refRes[pot.key].R, x = pairs(pot.ref, v.u1, v.u2, R), s = pot.shareOfDealsR1 / sShare;
    for (let b = 0; b < NBOOT; b++) { G[b] += s * x.boot.G[b]; G1[b] += s * x.boot.D1[b]; G2[b] += s * x.boot.D2[b]; }
    Gp += s * x.gain.point; G1p += s * x.V11.D1.point; G2p += s * x.V11.D2.point; picks.push(JSON.stringify(x.firstPicks));
    rows.push({ order: pot.order, key: pot.key, text: pot.text, shareOfDealsR1: pot.shareOfDealsR1, weight: s, mse: x.mse, gain: x.gain, V11: x.V11, A11: x.A11, F1asReported: x.V11.pass && x.A11.pass ? 'PASS' : 'FAIL', round2Solves: solveStats(v.all), referenceSolves: solveStats(R) });
  }
  check('the same resamples for every pot (the first 5 picks of resamples 1 to 3 agree)', picks.every(p => p === picks[0]));
  const lb = ci(G)[0], lostGround = rows.filter(r => r.gain.point < 0), g534pass = lb > 0 && lostGround.length === 0;
  const part1out = { rule: 'G534 PASSES iff the 95% bootstrap lower bound of the pooled gain is above 0 and no pot has a point gain below 0', pooledGain: { point: Gp, ci95: ci(G) }, conditions: { lowerBoundAbove0: lb > 0, noPotBelow0: lostGround.length === 0 },
    verdict: g534pass ? 'PASS' : 'FAIL', lostGround: lostGround.map(r => ({ text: r.text, gain: r.gain.point })), smallestGains: rows.slice().sort((a, b) => a.gain.point - b.gain.point).slice(0, 3).map(r => ({ text: r.text, gain: r.gain.point, ci95: r.gain.ci95 })),
    reportedNotDeciding: { pooledWithSet1Alone: { point: G1p, ci95: ci(G1) }, pooledWithSet2Alone: { point: G2p, ci95: ci(G2) } }, pots: rows };
  // part 2
  const rp = retest, rv = refRes[rp.key], x2 = pairs(rp.ref, rv.S.u1, rv.S.u2, rv.R);
  const part2out = { pot: rp.text, key: rp.key, shareOfDealsR1: rp.shareOfDealsR1, mse: x2.mse, V11: x2.V11, A11: x2.A11, verdict: x2.V11.pass && x2.A11.pass ? 'PASS' : 'FAIL', solves: solveStats([...rv.S.all, ...rv.R]),
    consequence: x2.V11.pass && x2.A11.pass ? 'a candidate for correction in a later chart under a new chart model identifier; pf-5.31-fs-v1 is not changed' : 'it keeps the 5.18 estimate; there is no third attempt' };
  return finish({ checks, part1: part1out, part2: part2out }, outFile, null);
}
function finish(o, outFile, why) {
  const out = { release: '5.34', plan: 'plan-5.34.json', ...o, allChecksPass: o.checks.every(c => c.pass) };
  if (why) { out.part1 = { verdict: why }; out.part2 = { verdict: why }; }
  if (outFile) WP(outFile, out);
  const f4 = (x) => (x * 1e4).toFixed(2);
  if (out.part1 && out.part1.pooledGain) {
    for (const r of out.part1.pots) console.log('  ' + r.text.padEnd(32) + (100 * r.shareOfDealsR1).toFixed(1).padStart(5) + '%  MSE x 1e4 estimate ' + f4(r.mse.e_uR) + ', set value ' + f4(r.mse.u_uR) + '; gain ' + f4(r.gain.point) + ' [' + r.gain.ci95.map(f4).join(', ') + ']; V11 ' + (r.V11.pass ? 'pass' : 'fail') + ', A11 ' + (r.A11.pass ? 'pass' : 'fail'));
    console.log('G534: pooled gain x 1e4 ' + f4(out.part1.pooledGain.point) + ' [' + out.part1.pooledGain.ci95.map(f4).join(', ') + '] -> ' + out.part1.verdict + (out.part1.lostGround.length ? '; lost ground: ' + out.part1.lostGround.map(r => r.text).join(', ') : ''));
    const p2 = out.part2; console.log('retest ' + p2.pot + ': D1 ' + f4(p2.V11.D1.point) + ' [' + p2.V11.D1.ci95.map(f4).join(', ') + '], D2 ' + f4(p2.V11.D2.point) + ' [' + p2.V11.D2.ci95.map(f4).join(', ') + '], A11 ' + (p2.A11.pass ? 'pass' : 'fail') + ' -> ' + p2.verdict);
  } else console.log(why);
  return out;
}

module.exports = { drawRef, draw, kit, loadKit, potJobs, potDir, devtimes, report, g534, pairs, exactly, RETEST_KEY, SEED_DRAW, SEED_BOOT, NBOOT };
if (require.main === module) {
  const [cmd, a, b, c, d, e] = process.argv.slice(2);
  const done = (p) => Promise.resolve(p).then(() => process.exit(0), (err) => { console.error(err.stack || err.message || err); process.exit(1); });
  if (cmd === 'draw') draw(a, b, c);
  else if (cmd === 'kit') kit(a, b, c, d);
  else if (cmd === 'devtimes') done(devtimes(a, b));
  else if (cmd === 'report') report(a, b, c === 'quick');
  else if (cmd === 'g534') { const o = g534(a, b, c, d, e); process.exit(o.allChecksPass && o.part1 && o.part1.pooledGain ? 0 : 1); }
  else { console.error('usage: node pf534.js draw|kit|devtimes|report|g534 ... (see the head of this file)'); process.exit(2); }
}
