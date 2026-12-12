// EightMax 5.33 (release-5.33/plan-5.33.json chart.F4_details): round 2 of pf-5.31-fs-v1, the kit and the report.
// Rule F4 called round 2 on the seven corrected pots and its estimate on the development machine was over 6 hours, so it runs
// on the user's PC ("Run 5.33 round 2 on this PC.bat", tools/pc533r.js). For each pot: its reference record at the ranges of
// the round-1 chart R1 (tools/pf519.js references on the R1 state: reach, candidate classes, the estimate at those ranges),
// the 64 + 64 flops of flopset-5.32-v1 solved again with tools/pf519.js flopJob, unchanged: 128 solves a pot, 896 in all.
// The chart R2 and rule F4 (d(R2, R1) < d(C1, C2)) are computed afterwards on the development machine from the raw results.
//
//   node pf533r.js kit    <kit dir> <chart dir> <flopset.json> <stageA results dir> <item11 dir>   the kit and its manifest
//   node pf533r.js report <work dir> <kit dir> [quick]          per pot: solves done, u1, u2, the average and the corrections
'use strict';
const A = require('./pf532a.js');   // the solve pool, one solve, the zip writer (unchanged)
const P = require('./pf530.js');
const fs = require('fs'), path = require('path'), crypto = require('crypto'), cp = require('child_process');
const NC = 169, KIT_FILES = ['pots.json', 'flopset.json', 'times.json'];
const J = (f) => JSON.parse(fs.readFileSync(f, 'utf8')), W = (f, o) => fs.writeFileSync(f, JSON.stringify(o)), WP = (f, o) => fs.writeFileSync(f, JSON.stringify(o, null, 1));
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const potId = (k) => k.replace(/[^A-Za-z0-9]+/g, '_');
const r4 = (x) => Math.round(x * 1e4) / 1e4;

// ---------------- the kit ----------------
function kit(kitDir, chartDir, flopsetFile, pcDir, item11Dir) {
  process.env.EXTRA_LIBS = process.env.EXTRA_LIBS || 'lib_wasm.js,lib_postflop.js,lib_flops.js,lib_deep.js,lib_deeplib.js,lib_deeplib6.js';
  const P19 = require('./pf519.js'), P26 = require('./pf526.js');
  fs.mkdirSync(kitDir, { recursive: true });
  const R = J(path.join(chartDir, 'rules.json')), T = J(path.join(chartDir, 'tables.json')), FS = J(flopsetFile);
  const called = T.pots.filter(p => R.F4.called.includes(p.key));
  const m = P26.loadChart(chartDir, 'R1').m, refs = P19.references(m, called.map(p => ({ key: p.key, text: p.text })));
  const chartR1 = J(path.join(chartDir, 'chart-R1.json'));
  const pots = called.map(p => ({ key: p.key, text: p.text, shareOfDealsR1: refs[p.key].mass, ref: { ...refs[p.key], text: p.text, chart: 'R1' } }))
    .sort((a, b) => b.shareOfDealsR1 - a.shareOfDealsR1).map((p, i) => ({ order: i + 1, ...p }));
  W(path.join(kitDir, 'pots.json'), { plan: 'plan-5.33.json chart.F4_details.round2', chart: 'R1 of pf-5.31-fs-v1', chartR1Sha256: sha(JSON.stringify(chartR1.pack)), pots });
  W(path.join(kitDir, 'flopset.json'), { method: FS.method, K: FS.K, sets: FS.sets.map(s => ({ set: s.set, flops: s.flops.map(f => ({ index: f.index, text: f.text, cards: f.cards, weight: f.weight })) })) });
  // the runtime estimate: the user's Stage A seconds of the same pot (set flops) at chart E's ranges; the benchmark pot was
  // not in Stage A: its development-machine seconds times the PC's ratio to the development machine over Stage A
  const dev = J(path.join(__dirname, 'kit532a', 'devtimes.json')).pots, kit532 = J(path.join(__dirname, 'kit532a', 'pots.json')).pots, pc = {};
  let rs = 0, rd = 0, sumAll = 0;
  for (const p of kit532) { const d = path.join(pcDir, 'pot-' + p.order + '-' + potId(p.key)), fl = fs.readdirSync(d).filter(f => /\.json$/.test(f)).map(f => J(path.join(d, f))); const ss = fs.readdirSync(d).filter(f => /^S[12]-/.test(f)).map(f => J(path.join(d, f)).seconds); pc[p.key] = ss.reduce((a, b) => a + b, 0) / ss.length; rs += pc[p.key]; rd += dev[p.order].meanSeconds; sumAll += fl.reduce((a, r) => a + r.seconds, 0); }
  const log = fs.readFileSync(path.join(pcDir, 'progress.log'), 'utf8').split('\n'), t = (l) => new Date(l.slice(0, 19).replace(' ', 'T') + 'Z').getTime() / 1000;
  const wall = t(log.find(l => / pot 7 finished/.test(l))) - t(log[0]), factor = wall / (sumAll / 6);
  const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'pf533r-')); cp.execFileSync('tar', ['xzf', path.join(item11Dir, 'flop-results.tar.gz'), '-C', tmp]);
  const bs = fs.readdirSync(path.join(tmp, 'flops')).filter(f => /^S[12]-/.test(f)).map(f => J(path.join(tmp, 'flops', f)).seconds); fs.rmSync(tmp, { recursive: true, force: true });
  const benchDev = bs.reduce((a, b) => a + b, 0) / bs.length, ratio = rs / rd;
  const times = { note: 'seconds a solve on the PC that sent the Stage A results (its Stage A set-flop solves of the same pot, at the ranges of chart E; for the benchmark pot its development-machine seconds times the PC-to-development ratio over Stage A); the ranges of R1 differ, so these are estimates; the runner measures and corrects them as it goes', wallFactor: factor, pcToDevelopmentRatio: ratio,
    pots: Object.fromEntries(pots.map(p => [p.order, { key: p.key, text: p.text, seconds: pc[p.key] != null ? pc[p.key] : benchDev * ratio, from: pc[p.key] != null ? 'Stage A on the PC' : 'development machine x ' + ratio.toFixed(3) }])) };
  times.hoursAt6 = pots.reduce((a, p) => a + 128 * times.pots[p.order].seconds, 0) / 6 * factor / 3600;
  W(path.join(kitDir, 'times.json'), times);
  manifest(kitDir);
  console.log('kit: ' + pots.length + ' pots, ' + pots.length * 128 + ' solves; estimate about ' + times.hoursAt6.toFixed(1) + ' hours at 6 solves at a time');
  for (const p of pots) console.log('  ' + p.order + '. ' + p.text.padEnd(32) + (100 * p.shareOfDealsR1).toFixed(2) + '% of deals in R1, ' + [p.ref.oop, p.ref.ip].map(s => p.ref.seats[s].position + ' ' + p.ref.seats[s].classes + ' classes').join(', ') + ', about ' + times.pots[p.order].seconds.toFixed(0) + ' s a solve');
}
function manifest(kitDir) { W(path.join(kitDir, 'manifest.json'), Object.fromEntries(KIT_FILES.map(f => [f, sha(fs.readFileSync(path.join(kitDir, f)))]))); }
function loadKit(kitDir) {
  const m = J(path.join(kitDir, 'manifest.json')), bad = KIT_FILES.filter(f => sha(fs.readFileSync(path.join(kitDir, f))) !== m[f]);
  if (bad.length) throw new Error('the kit files do not match their SHA-256 (' + bad.join(', ') + '): the release folder is damaged; extract the archive again');
  return { pots: J(path.join(kitDir, 'pots.json')).pots, flopset: J(path.join(kitDir, 'flopset.json')), times: J(path.join(kitDir, 'times.json')) };
}
// the jobs of one pot: set 1 and set 2 alternating
function potJobs(K, pot) {
  const s1 = K.flopset.sets[0].flops, s2 = K.flopset.sets[1].flops, jobs = [];
  const sj = (st, f) => ({ id: 'S' + st + '-' + String(f.index).padStart(4, '0') + '-' + f.text, part: 'set' + st, cards: f.cards, weight: f.weight, text: f.text });
  for (let i = 0; i < Math.max(s1.length, s2.length); i++) { if (i < s1.length) jobs.push(sj(1, s1[i])); if (i < s2.length) jobs.push(sj(2, s2[i])); }
  return jobs.map(j => ({ ...j, pot: pot.order, key: pot.key, ref: pot.ref }));
}
const potDir = (work, pot) => path.join(work, 'pot-' + pot.order + '-' + potId(pot.key));

// ---------------- the report ----------------
function report(work, kitDir, quick, log = console.log) {
  const K = loadKit(kitDir), rows = [], values = [];
  for (const pot of K.pots) {
    const jobs = potJobs(K, pot), dir = potDir(work, pot), have = jobs.filter(j => fs.existsSync(path.join(dir, j.id + '.json'))), ref = pot.ref;
    const row = { order: pot.order, key: pot.key, text: pot.text, solved: have.length, of: jobs.length };
    if (have.length === jobs.length) {
      const load = (j) => { const r = J(path.join(dir, j.id + '.json')); if (r.key !== pot.key || JSON.stringify(r.cards) !== JSON.stringify(j.cards)) throw new Error(j.id + ' belongs to another job'); for (const k of ['num', 'den']) for (const p of [ref.oop, ref.ip]) if (r[k][p].length !== NC || !r[k][p].every(Number.isFinite)) throw new Error(j.id + ': a ' + k + ' value is not finite'); return r; };
      const set = (s) => { const js = jobs.filter(j => j.part === 'set' + s); return { res: js.map(load), w: js.map(j => j.weight) }; };
      const S1 = set(1), S2 = set(2), u1 = P.aggW(ref, S1.res, S1.w), u2 = P.aggW(ref, S2.res, S2.w), u = {}, corr = {};
      for (const p of [ref.oop, ref.ip]) { u[p] = u1[p].map((v, h) => (v == null || u2[p][h] == null ? null : (v + u2[p][h]) / 2)); corr[p] = u[p].map((v, h) => (v == null || ref.seats[p].est[h] == null ? 0 : r4(v - ref.seats[p].est[h]))); }
      const all = [...S1.res, ...S2.res];
      Object.assign(row, { verdict: 'DONE', mse_u1_u2: P.werrP(ref, u1, u2, true).both, solves: { meanSeconds: all.reduce((a, r) => a + r.seconds, 0) / all.length, iterations: [Math.min(...all.map(r => r.iterations)), Math.max(...all.map(r => r.iterations))], largestExploitabilityPctPot: Math.max(...all.map(r => r.exploitabilityPctPot)), aboveHalfPercent: all.filter(r => r.exploitabilityPctPot > 0.5).length } });
      values.push({ order: pot.order, key: pot.key, values: { u1, u2, u }, correction: corr });
    } else row.verdict = 'NOT FINISHED (' + have.length + ' of ' + jobs.length + ' solves)';
    rows.push(row);
  }
  const done = rows.filter(r => r.verdict === 'DONE').length, complete = done === K.pots.length && !quick;
  const out = { release: '5.33', plan: 'plan-5.33.json chart.F4_details.round2', chart: 'R1 of pf-5.31-fs-v1', quick: !!quick, pots: rows,
    status: complete ? 'COMPLETE: the round-2 values of all ' + done + ' pots; the chart R2 and rule F4 are computed on the development machine from this zip' : 'NOT COMPLETE: ' + (quick ? 'a quick trial' : done + ' of ' + K.pots.length + ' pots finished') };
  WP(path.join(work, 'round2-report.json'), out);
  W(path.join(work, 'round2-values.json'), values);
  const L = ['EightMax 5.33 round 2 of pf-5.31-fs-v1 (' + K.flopset.method + ', 64 + 64 flops a pot, at the ranges of chart R1)' + (quick ? ': QUICK TRIAL, not a result' : ''), ''];
  for (const r of rows) L.push('  pot ' + r.order + ' ' + r.text + ': ' + r.solved + ' of ' + r.of + ' solves' + (r.mse_u1_u2 != null ? ', MSE(u1, u2) x 1e4 ' + (r.mse_u1_u2 * 1e4).toFixed(2) : ''));
  L.push('', out.status);
  fs.writeFileSync(path.join(work, 'summary.txt'), L.join('\n') + '\n');
  for (const l of L) if (l) log(l);
  return out;
}

module.exports = { kit, loadKit, potJobs, potDir, report };
if (require.main === module) {
  const [cmd, a, b, c, d, e] = process.argv.slice(2);
  if (cmd === 'kit') kit(a, b, c, d, e);
  else if (cmd === 'report') report(a, b, c === 'quick');
  else { console.error('usage: node pf533r.js kit|report ... (see the head of this file)'); process.exit(2); }
}
