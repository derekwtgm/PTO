// EightMax 5.30 (release-5.30/plan-5.30.json): preflop values from a fixed flop set.
//   item 10  flopset-5.30-v1: the exact flop equities (tools/pf530.js equity), rule P10, the pools, the weighted k-medoids
//            of the plan and the shipped set (tools/kit530/flopset.json)
//   item 11  set-5.30-v1: the aggregation with flop weights, the jobs of the benchmark (P11 and the two sets)
//   The exact flop equities of item 10 (validation/5.30/item10/equity.bin, delivered beside the archive; or
//   EM_TEST_EQ530=<a folder with equity.bin and equity.json>) enable P10 and the rebuild of the shipped set.
//   The item 11 solves (validation/5.30/item11/flop-results.tar.gz) and the 5.26 reference solves
//   (validation/5.26/benchmark/flop-results.tar.gz) enable P11 and the rebuild of the item 11 numbers; EM_TEST_BENCH530
//   and EM_TEST_REF526 name unpacked folders instead.
//   EM_TEST_OLD529_SRC=<the source folder of release 5.29> enables the comparison of every chart model with 5.29.
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), cp = require('node:child_process'), crypto = require('node:crypto');
const src = path.join(__dirname, '..'), root = path.join(src, '..');
const P = require('../tools/pf530.js'), P26 = require('../tools/pf526.js');
const EM = globalThis.EM;
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const J = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'em530-'));
const planFile = [path.join(root, 'plan-5.30.json'), path.join(root, 'release-5.30/plan-5.30.json')].find(f => fs.existsSync(f));
const eqDir = process.env.EM_TEST_EQ530 || path.join(root, 'validation/5.30/item10'), eqSkip = !(eqDir && fs.existsSync(path.join(eqDir, 'equity.bin'))) && 'the exact flop equities of item 10 are not there (validation/5.30/item10/equity.bin is delivered beside the archive)';
const untar = (f) => { if (!f || !fs.existsSync(f)) return null; const d = fs.mkdtempSync(path.join(os.tmpdir(), 'em530t-')), r = cp.spawnSync('tar', ['xzf', f, '-C', d]); return r.status === 0 ? d : null; };
const evid = (f) => [path.join(root, 'validation/5.30', f), path.join(root, 'release-5.30/validation', f)].find(x => fs.existsSync(x));
const benchDir = process.env.EM_TEST_BENCH530 || untar(evid('item11/flop-results.tar.gz'));
const ref526 = process.env.EM_TEST_REF526 || (() => { const d = untar(path.join(root, 'validation/5.26/benchmark/flop-results.tar.gz')); return d && path.join(d, 'flops'); })();
const benchSkip = !(benchDir && ref526 && fs.existsSync(path.join(benchDir, 'flops')) && fs.existsSync(ref526)) && 'the flop solves of item 11 and of 5.26 are not there (validation/5.30/item11, validation/5.26/benchmark)';
const old529 = process.env.EM_TEST_OLD529_SRC, oldSkip = !(old529 && fs.existsSync(path.join(old529, 'web/lib_deep.js'))) && 'EM_TEST_OLD529_SRC (the 5.29 source folder) is not set';
const NC = 169, pi = EM.initPushFoldTables().pi;
const kit = path.join(src, 'tools/kit530/flopset.json'), refs526 = path.join(root, 'validation/5.26/benchmark/refs.json'), flops526 = path.join(root, 'validation/5.26/benchmark/flops.json');

test('5.30: the version is 5.30 and the plan is in the release folder, written before measuring, with no amendment', () => {
  assert.ok(['5.30', '5.31', '5.32', '5.33', '5.34', '5.35', '5.36', '5.37', '5.38'].includes(fs.readFileSync(path.join(src, 'VERSION'), 'utf8').trim()));   // 5.31: the version is 5.31
  assert.ok(planFile, 'plan-5.30.json'); const plan = J(planFile);
  assert.equal(plan.release, '5.30'); assert.match(plan.writtenBeforeMeasuring, /before any flop set was built, before any flop equity was computed/);
  assert.deepEqual(plan.amendments, []);
  assert.ok(plan.identifiers['flopset-5.30-v1'] && plan.identifiers['set-5.30-v1']);
  assert.deepEqual(P.KS, [16, 24, 32, 48, 64]); assert.match(plan.item10_flopset.S10_size_rule, /E_S <= 0.25 points and M_S <= 1.0 point/);
});

test('5.30 item 10: the exact flop equities equal a brute-force enumeration of every runout and opponent combo (two ranges, two classes)', () => {
  const rnd = P.mulberry32(53001), R1 = new Float64Array(1326), R2 = new Float64Array(1326);
  for (let g = 0; g < 1326; g++) { if (rnd() < 0.1) R1[g] = rnd(); if (rnd() < 0.05) R2[g] = 1; }
  const flop = EM.parseBoard('AsKd7h'), r = P.flopEquity(flop, [R1, R2]), dead = new Set(flop), ok = (g) => !dead.has(EM.C1[g]) && !dead.has(EM.C2[g]);
  for (const cn of ['KQs', '88']) {
    const h = EM.CLASS_NAMES.indexOf(cn), num = [0, 0], den = [0, 0]; let cnt = 0;
    for (let g = 0; g < 1326; g++) {
      if (EM.CLS[g] !== h || !ok(g)) continue; cnt++;
      for (let y = 0; y < 1326; y++) {
        if (!(R1[y] > 0 || R2[y] > 0) || !ok(y) || [EM.C1[g], EM.C2[g]].some(c => c === EM.C1[y] || c === EM.C2[y])) continue;
        const used = new Set([...flop, EM.C1[g], EM.C2[g], EM.C1[y], EM.C2[y]]), rest = []; for (let c = 0; c < 52; c++) if (!used.has(c)) rest.push(c);
        let w = 0, n = 0;
        for (let a = 0; a < rest.length; a++) for (let b = a + 1; b < rest.length; b++) {
          const bd = [...flop, rest[a], rest[b]], sg = EM.evalCards([...bd, EM.C1[g], EM.C2[g]]), sy = EM.evalCards([...bd, EM.C1[y], EM.C2[y]]);
          w += sg > sy ? 1 : sg === sy ? 0.5 : 0; n++;
        }
        num[0] += R1[y] * w; den[0] += R1[y] * n; num[1] += R2[y] * w; den[1] += R2[y] * n;
      }
    }
    assert.equal(r.cnt[h], cnt, cn);
    for (const j of [0, 1]) { assert.ok(Math.abs(r.N[j][h] / r.D[j][h] - num[j] / den[j]) < 1e-12, cn + ' range ' + j); assert.ok(Math.abs(r.D[j][h] - den[j]) < 1e-9 * den[j], cn + ' den ' + j); }
  }
});

test('5.30 item 10: the pools are the 1,591 classes outside the 164 reference flops, split 796 / 795 by the keys of seed 5300001', () => {
  const fl = J(flops526).flops, ex = new Set(fl.map(f => P.indexOfCards(f.cards))), [a, b] = P.pools(ex);
  assert.equal(ex.size, 164); assert.equal(a.length, 796); assert.equal(b.length, 795);
  const u = new Set([...a, ...b]); assert.equal(u.size, 1591); for (const i of ex) assert.ok(!u.has(i));
  assert.deepEqual(P.pools(ex), [a, b]);
  // the 164 flops are those of kit526/flops-check.json, in the same order
  assert.deepEqual(fl.map(f => f.text), J(path.join(src, 'tools/kit526/flops-check.json')).flops);
});

test('5.30 item 10: the weighted k-medoids ends where no single swap lowers the objective; every flop goes to its nearest set flop and the weights add up to 22,100', () => {
  // a synthetic embedding (the method does not depend on what the numbers are)
  const rnd = P.mulberry32(53002), NF = P.FLOPS.length, X = new Float64Array(NF * 2 * NC);
  for (let i = 0; i < X.length; i++) X[i] = rnd() < 0.02 ? rnd() : 0;
  const pool = Array.from({ length: 40 }, (_, i) => i * 37 % NF).sort((x, y) => x - y), K = 4, r = P.kmedoids(X, pool, K);
  const dist = (a, f) => { let s = 0; for (let d = 0; d < 2 * NC; d++) { const t = X[a * 2 * NC + d] - X[f * 2 * NC + d]; s += t * t; } return Math.sqrt(s); };
  const obj = (set) => { let o = 0; for (let f = 0; f < NF; f++) o += P.FLOPS[f].w * Math.min(...set.map(a => dist(a, f))); return o; };
  assert.equal(r.flops.length, K); assert.ok(Math.abs(obj(r.flops) - r.objective) < 1e-9 * r.objective);
  for (const m of r.flops) for (const c of pool) { if (r.flops.includes(c)) continue; const s2 = r.flops.map(x => (x === m ? c : x)); assert.ok(obj(s2) >= r.objective * (1 - 1e-12), 'swap ' + m + ' for ' + c); }
  assert.equal(r.weights.reduce((a, b) => a + b, 0), 22100);
  for (let f = 0; f < NF; f += 97) { const d = r.flops.map(a => dist(a, f)), best = d.indexOf(Math.min(...d)); assert.equal(r.assign[f], best); }
});

test('5.30 item 10: kit530/flopset.json is two disjoint sets of 64 flops of the two pools, whole weights adding up to 22,100 each, none of the 164 reference flops; S10 was not met, so K* = 64', () => {
  const k = J(kit), fl = J(flops526).flops, ex = new Set(fl.map(f => P.indexOfCards(f.cards))), pools = P.pools(ex);
  assert.equal(k.method, 'flopset-5.30-v1'); assert.equal(k.K, 64); assert.equal(k.criterionMet, false); assert.equal(k.sets.length, 2);
  k.sets.forEach((st, i) => {
    assert.equal(st.flops.length, 64); assert.equal(st.flops.reduce((a, f) => a + f.weight, 0), 22100);
    for (const f of st.flops) { assert.equal(P.indexOfCards(f.cards), f.index); assert.ok(pools[i].includes(f.index)); assert.ok(!ex.has(f.index)); assert.equal(f.weight, Math.round(f.weight)); assert.ok(f.weight > 0); assert.equal(f.classWeight, P.FLOPS[f.index].w); }
  });
  const all = new Set(k.sets.flatMap(st => st.flops.map(f => f.index))); assert.equal(all.size, 128);
  assert.deepEqual(k.allSizes.map(s => s.K), [16, 24, 32, 48, 64]);
  const rep = evid('item10/item10.json');
  if (rep) { const r = J(rep); assert.equal(r.Kstar, 64); assert.equal(r.criterionMet, false); for (const b of r.bySize) assert.equal(b.qualifies, b.sets.every(s => s.E <= 0.25 && s.M <= 1.0)); }
});

test('5.30 item 10 P10 and the shipped set from the stored exact equities: the all-flop equity is that of the preflop tables; the k-medoids of the plan gives kit530/flopset.json again', { skip: eqSkip, timeout: 900000 }, () => {
  const out = tmp(); for (const f of ['equity.bin', 'equity.json']) fs.copyFileSync(path.join(eqDir, f), path.join(out, f));
  const E = P.loadEquity(out); assert.equal(E.meta.pots[0].key, '3:Raise 2|5:Call 1');
  const r = cp.spawnSync(process.execPath, [path.join(src, 'tools/pf530.js'), 'p10', out, refs526], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stdout + r.stderr); assert.equal(J(path.join(out, 'check-P10.json')).pass, true);
  const k = J(kit), fl = J(flops526).flops, ex = new Set(fl.map(f => P.indexOfCards(f.cards))), pools = P.pools(ex), X = P.embedding(E);
  pools.forEach((pool, i) => { const m = P.kmedoids(X, pool, 64); assert.deepEqual(m.flops, k.sets[i].flops.map(f => f.index)); assert.deepEqual(m.weights, k.sets[i].flops.map(f => f.weight)); });
});

test('5.30 item 11: set-5.30-v1 sums num and den with the flop weights; with weight 1 it is the aggregation of 5.26', () => {
  const ref = J(refs526)['3:Raise 2|5:Call 1'], rnd = P.mulberry32(53003);
  const res = Array.from({ length: 5 }, () => ({ num: Object.fromEntries([ref.oop, ref.ip].map(p => [p, Array.from({ length: NC }, () => rnd() - 0.5)])), den: Object.fromEntries([ref.oop, ref.ip].map(p => [p, Array.from({ length: NC }, () => rnd() * 3)])) }));
  assert.deepEqual(P.aggW(ref, res, null), P26.aggShares(ref, res));
  const w = [3, 1, 4, 1, 5], u = P.aggW(ref, res, w);
  for (const p of [ref.oop, ref.ip]) for (let h = 0; h < NC; h++) {
    if (!ref.seats[p].cand[h]) { assert.equal(u[p][h], null); continue; }
    let a = 0, b = 0; res.forEach((r, q) => { a += w[q] * r.num[p][h]; b += w[q] * r.den[p][h]; });
    assert.ok(Math.abs(u[p][h] - (0.5 + a / b / ref.pot)) < 1e-12);
  }
  // the weighted error of 5.26 (werr) per player and averaged
  const v = P.aggW(ref, res, [1, 1, 1, 1, 2]); assert.ok(Math.abs(P.werrP(ref, u, v, true).both - P26.werr(ref, u, v, true)) < 1e-15);
});

test('5.30 item 11: the jobs are P11 (draw 1 of A, B and H of 5.26) and the 128 flops of the two sets, each solved by flopJob of 5.19 with weight 1', () => {
  const { jobs } = P.jobsOf(kit, refs526, flops526);
  assert.equal(jobs.length, 131); assert.deepEqual(jobs.slice(0, 3).map(j => j.id), ['P11-3_Raise_2_5_Call_1-A001', 'P11-3_Raise_2_5_Call_1-B051', 'P11-3_Raise_2_5_Call_1-H101']);
  assert.equal(jobs.filter(j => j.part === 'set1').length, 64); assert.equal(jobs.filter(j => j.part === 'set2').length, 64);
  for (const j of jobs) { assert.equal(j.w, 1); assert.equal(j.ref.key, '3:Raise 2|5:Call 1'); }
  // the reference ranges and flops are those of the 5.26 benchmark, unchanged
  assert.equal(sha(fs.readFileSync(refs526)), '2c3737ee11743b018da2337b6da8236519c881c3bc9fc66d4aedcda4c92713f0'); assert.equal(sha(fs.readFileSync(flops526)), '3b7a5df50293d7093c031d6704d2fc37a2e9aaebc7763988f88d32e4ff3a150e');
});

test('5.30 item 11 from the stored solves: P11 holds (identical numbers) and the benchmark numbers are those of the report', { skip: benchSkip, timeout: 900000 }, () => {
  const out = tmp(); fs.symlinkSync(path.resolve(benchDir, 'flops'), path.join(out, 'flops'));
  const log = console.log; console.log = () => {}; let r; try { r = P.bench(out, kit, refs526, flops526, ref526); } finally { console.log = log; }
  assert.equal(r.p11.pass, true);
  const shipped = evid('item11/bench.json');
  if (shipped) { const s = J(shipped); assert.equal(r.verdict, s.verdict); assert.deepEqual(r.mse, s.mse); assert.deepEqual(r.V11, s.V11); assert.deepEqual(r.A11, s.A11); assert.deepEqual(JSON.parse(JSON.stringify(r.values)), s.values); }
});

test('5.30 after item 11 (decides nothing): the shared error of the two sets is computed again from the stored equities and the report', { skip: eqSkip || benchSkip || (!evid('item11/bench.json') && 'validation/5.30/item11/bench.json is not there'), timeout: 600000 }, () => {
  const log = console.log; console.log = () => {}; let r; try { r = P.bias(eqDir, kit, refs526, flops526, evid('item11/bench.json'), ref526); } finally { console.log = log; }
  const x = r.exactEquity, v = r.solvedValues;
  assert.ok(x.set1_vs_set2.E < Math.min(x.set1_vs_allFlops.E, x.set2_vs_allFlops.E), 'the two sets are nearer each other than either is to all flops');
  assert.ok(x.correlationOfSignedErrors_vs_allFlops > 0.5 && x.correlationOfSignedErrors_vs_allFlops <= 1);
  assert.ok(v.correlationOfSignedErrors_u1_u2_vs_uR > 0 && v.correlationOfSignedErrors_u1_u2_vs_uR <= 1);
  assert.equal(r.fixedAgainstRandomSets.length, 3); for (const h of r.fixedAgainstRandomSets) assert.equal(h.flops + Number(h.against.split(' ')[0]), 164);
  const shipped = evid('item11/bias.json'); if (shipped) assert.deepEqual(JSON.parse(JSON.stringify(r)), J(shipped));
});

const OLD_LIBS = { 'lib_deeplib.js': '310e3a3492c35c8d46b7a69c49265d07a61acbb71982bfeb3fc8def367b74383', 'lib_deeplib6.js': '3dc6519c5e289927ed4663e90149b1e7ef3ce2fc74c58b9c90bf05516dcc9e65', 'lib_deeplib519.js': '952903f3bddc2fd2ba9b79d0141f5b4894900ad3d0bc826124261fe1908fd582', 'lib_deeplib520.js': '901c30a781b2130b581a775e5b537ec2dec796545aec4d8d432c0dd0a7283cce', 'lib_deeplib528.js': '563694e62909feb2fcc67ad593382b149c4079bd2ac7d31943b64c83895fd928' };
test('5.30: values only: the chart libraries of 5.18, 5.19, 5.20 and 5.28 keep their bytes; no library, chart model or correction table of 5.30', () => {
  for (const [f, h] of Object.entries(OLD_LIBS)) assert.equal(sha(fs.readFileSync(path.join(src, 'web', f))), h, f);
  assert.deepEqual(fs.readdirSync(path.join(src, 'web')).filter(f => /^lib_deeplib/.test(f) && f !== 'lib_deeplib531.js' && f !== 'lib_deeplib535.js').sort(), Object.keys(OLD_LIBS).sort());   // 5.33: its library of pf-5.31-fs-v1 is checked by v533.test.js   // 5.35: the round-2 library by v535.test.js
  const build = fs.readFileSync(path.join(src, 'tools/build.js'), 'utf8'); assert.ok(!build.includes('pf530') && !build.includes('kit530'));
  for (const f of fs.readdirSync(path.join(src, 'web')).filter(f => f.endsWith('.js'))) { const t = fs.readFileSync(path.join(src, 'web', f), 'utf8'); assert.ok(!t.includes('set-5.30-v1') && !t.includes('flopset-5.30-v1'), f); }
});

const MODELS = `process.env.EXTRA_LIBS = 'lib_deep.js'; const EM = require(process.argv[1] + '/tools/loadlib.js'), crypto = require('crypto'), out = {};
const cfgs = { '5.18 6x25': { n: 6, stack: 25, ...EM.MTT_ANTE }, '5.18 8x40': { n: 8, stack: 40, ...EM.MTT_ANTE }, 'pf-5.19-v1 8x25': { n: 8, stack: 25, ...EM.MTT_ANTE, model: 'pf-5.19-v1' },
  'pf-5.29-3w-v1 6x25': { n: 6, stack: 25, ...EM.MTT_ANTE, model: 'pf-5.29-3w-v1', first3: 0.5 },
  'cash-5.20-v1 6x100': { n: 6, stack: 100, model: 'cash-5.20-v1', rake: { rate: 0.05, cap: 3 } }, 'cash-5.20-v1 straddle': { n: 6, stack: 100, model: 'cash-5.20-v1', straddle: true, rake: { rate: 0.05, cap: 3 } },
  'cash-5.28-pt-v1 8x100': { n: 8, stack: 100, model: 'cash-5.28-pt-v1', rake: { rate: 0.05, cap: 3 } }, 'icm 6x15': { n: 6, stack: 15, ...EM.MTT_ANTE, icm: { payouts: [50, 30, 20] } } };
for (const [k, c] of Object.entries(cfgs)) { try { const m = EM.DeepTree(c); m.iterate(60); out[k] = crypto.createHash('sha256').update(m.pack()).digest('hex'); } catch (e) { out[k] = 'error: ' + e.message; } }
process.stdout.write(JSON.stringify(out));`;
test('5.30 B0 against 5.29: every chart model of 5.29 trains to the same bytes (60 iterations), and the page sources are those of 5.29', { skip: oldSkip, timeout: 600000 }, () => {
  const run = (s) => { const r = cp.spawnSync(process.execPath, ['-e', MODELS, s], { encoding: 'utf8', maxBuffer: 1 << 26 }); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout); };
  const a = run(old529), b = run(src); assert.deepEqual(b, a);
  for (const [k, v] of Object.entries(b)) assert.ok(!v.startsWith('error'), k + ': ' + v);
  const NEW533 = ['app.js', 'lib_deeplib531.js', 'lib_deeplib535.js'];   // 5.33 changes app.js and adds the library of pf-5.31-fs-v1: v533.test.js compares the page sources with 5.32   // 5.35 adds the round-2 library: v535.test.js compares with 5.34
  for (const f of fs.readdirSync(path.join(src, 'web')).filter(f => !NEW533.includes(f))) assert.equal(sha(fs.readFileSync(path.join(src, 'web', f))), sha(fs.readFileSync(path.join(old529, 'web', f))), f);
});
