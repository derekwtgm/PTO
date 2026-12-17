// EightMax 5.31 (release-5.31/plan-5.31.json): Stage 0 of EXTENSION-PROPOSAL-5.30.md, the stratified flop set.
//   item 1   flopset-5.31-v1: the strata, the allocation of K, the k-medoids inside each stratum (tools/pf531.js) and the
//            shipped set (tools/kit531/flopset.json)
//   item 2   item 10 again (P10, S10 of 5.30, unchanged) on the new set, from the stored exact equities of 5.30
//   item 4   item 11 again (P11, V11, A11 of 5.30, unchanged) on the new set, from the stored solves
//   item 5   decision D531
//   The exact flop equities of 5.30 (validation/5.30/item10/equity.bin, delivered beside the archive; or
//   EM_TEST_EQ530=<a folder with equity.bin and equity.json>) enable the spot check, P10 and the rebuild of the shipped set.
//   The item 11 solves of 5.31 (validation/5.31/item11/flop-results.tar.gz) and the 5.26 reference solves
//   (validation/5.26/benchmark/flop-results.tar.gz) enable P11 and the rebuild of the item 11 numbers; EM_TEST_BENCH531
//   and EM_TEST_REF526 name unpacked folders instead.
//   EM_TEST_OLD530_SRC=<the source folder of release 5.30> enables the comparison of every chart model with 5.30.
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), cp = require('node:child_process'), crypto = require('node:crypto');
const src = path.join(__dirname, '..'), root = path.join(src, '..');
const P = require('../tools/pf530.js'), S = require('../tools/pf531.js');
const EM = globalThis.EM;
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const J = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'em531-'));
const planFile = [path.join(root, 'plan-5.31.json'), path.join(root, 'release-5.31/plan-5.31.json')].find(f => fs.existsSync(f));
const eqDir = process.env.EM_TEST_EQ530 || path.join(root, 'validation/5.30/item10'), eqSkip = !(eqDir && fs.existsSync(path.join(eqDir, 'equity.bin'))) && 'the exact flop equities of 5.30 are not there (validation/5.30/item10/equity.bin is delivered beside the archive)';
const untar = (f) => { if (!f || !fs.existsSync(f)) return null; const d = fs.mkdtempSync(path.join(os.tmpdir(), 'em531t-')), r = cp.spawnSync('tar', ['xzf', f, '-C', d]); return r.status === 0 ? d : null; };
const evid = (f) => [path.join(root, 'validation/5.31', f), path.join(root, 'release-5.31/validation', f)].find(x => fs.existsSync(x));
const benchDir = process.env.EM_TEST_BENCH531 || untar(evid('item11/flop-results.tar.gz'));
const ref526 = process.env.EM_TEST_REF526 || (() => { const d = untar(path.join(root, 'validation/5.26/benchmark/flop-results.tar.gz')); return d && path.join(d, 'flops'); })();
const benchSkip = !(benchDir && ref526 && fs.existsSync(path.join(benchDir, 'flops')) && fs.existsSync(ref526)) && 'the flop solves of item 4 and of 5.26 are not there (validation/5.31/item11, validation/5.26/benchmark)';
const old530 = process.env.EM_TEST_OLD530_SRC, oldSkip = !(old530 && fs.existsSync(path.join(old530, 'tools/pf530.js'))) && 'EM_TEST_OLD530_SRC (the 5.30 source folder) is not set';
const NC = 169, NF = P.FLOPS.length;
const kit = path.join(src, 'tools/kit531/flopset.json'), kit530 = path.join(src, 'tools/kit530/flopset.json');
const refs526 = path.join(root, 'validation/5.26/benchmark/refs.json'), flops526 = path.join(root, 'validation/5.26/benchmark/flops.json');
const ALLOC = { 16: [3, 1, 7, 5], 24: [4, 1, 11, 8], 32: [5, 2, 15, 10], 48: [8, 3, 22, 15], 64: [11, 3, 30, 20] };
const KIT530_SHA = '23f6f3a5d8981fce5838770dff2a181749b016edf744f99938f23be26856dcfe', PF530_SHA = '80e95f782968353c9f0976e0856d530572469f8a5603fe55f68b70ec782f08e4';
const quiet = (f) => { const log = console.log; console.log = () => {}; try { return f(); } finally { console.log = log; } };

test('5.31: the version is 5.31 and the plan is in the release folder, written before measuring, with no amendment', () => {
  assert.ok(['5.31', '5.32', '5.33', '5.34', '5.35', '5.36', '5.37', '5.38'].includes(fs.readFileSync(path.join(src, 'VERSION'), 'utf8').trim()));   // 5.32: the version is 5.32
  assert.ok(planFile, 'plan-5.31.json'); const plan = J(planFile);
  assert.equal(plan.release, '5.31'); assert.match(plan.writtenBeforeMeasuring, /before flopset-5.31-v1 was built at any size, before any flop equity was computed or recomputed, and before any flop of it was solved/);
  assert.deepEqual(plan.amendments, []);
  assert.ok(plan.identifiers['flopset-5.31-v1'] && plan.identifiers['set-5.30-v1']);
  assert.match(JSON.stringify(plan.item5_decision), /1\.263183576784447/);
  assert.deepEqual(S.E530, [1.263183576784447, 1.3501780368192278]);
});

test('5.31 item 1: the four strata partition the 1,755 flop classes by their texture tags; raw weights 3,796, 1,144, 10,296 and 6,864', () => {
  assert.deepEqual(S.STRATA, ['paired', 'monotone', 'two-tone', 'rainbow']);
  assert.equal(S.STRATUM.length, NF);
  const n = {}; for (const s of S.STRATUM) n[s] = (n[s] || 0) + 1;
  assert.deepEqual(n, { paired: 325, monotone: 286, 'two-tone': 858, rainbow: 286 });
  assert.deepEqual(S.STRATUM_W, { paired: 3796, monotone: 1144, 'two-tone': 10296, rainbow: 6864 });
  P.FLOPS.forEach((f, i) => {
    const s = S.STRATUM[i], ranks = new Set(f.cards.map(c => c >> 2)), suits = new Set(f.cards.map(c => c & 3));
    if (ranks.size < 3) assert.equal(s, 'paired', f.tags.paired);
    else assert.equal(s, suits.size === 1 ? 'monotone' : suits.size === 2 ? 'two-tone' : 'rainbow');
  });
});

test('5.31 item 1: the allocation of K is the largest-remainder apportionment written in the plan', () => {
  for (const [K, a] of Object.entries(ALLOC)) assert.deepEqual(Object.values(S.allocation(+K)), a, 'K ' + K);
  for (let K = 4; K <= 128; K++) {
    const a = S.allocation(K), q = S.STRATA.map(s => K * S.STRATUM_W[s] / 22100);
    assert.equal(Object.values(a).reduce((x, y) => x + y, 0), K);
    S.STRATA.forEach((s, i) => assert.ok(a[s] === Math.floor(q[i]) || a[s] === Math.floor(q[i]) + 1, K + ' ' + s));
  }
});

test('5.31 item 1: the pools of 5.30 hold paired 151 / 142, monotone 142 / 142, two-tone 390 / 387 and rainbow 113 / 124 candidates', () => {
  const fl = J(flops526).flops, ex = new Set(fl.map(f => P.indexOfCards(f.cards))), pools = P.pools(ex);
  const by = pools.map(pool => S.STRATA.map(s => pool.filter(i => S.STRATUM[i] === s).length));
  assert.deepEqual(by, [[151, 142, 390, 113], [142, 142, 387, 124]]);
});

test('5.31 item 1: the k-medoids inside a population is that of 5.30 when the population is every flop, and ends where no single swap helps', () => {
  const rnd = P.mulberry32(53101), X = new Float64Array(NF * 2 * NC);
  for (let i = 0; i < X.length; i++) X[i] = rnd() < 0.02 ? rnd() : 0;
  const all = P.FLOPS.map((_, i) => i);
  for (const K of [3, 6]) {
    const pool = Array.from({ length: 50 }, (_, i) => (i * 31 + K) % NF).sort((x, y) => x - y);
    const a = S.kmedoidsIn(X, pool, K, all), b = P.kmedoids(X, pool, K);
    assert.deepEqual(a.flops, b.flops); assert.deepEqual(a.weights, b.weights); assert.equal(a.objective, b.objective);
  }
  // inside one stratum (the two-tone flops), with a pool of 40 of them
  const pop = all.filter(i => S.STRATUM[i] === 'two-tone'), pool = pop.filter((_, k) => k % 21 === 0).slice(0, 40), K = 4, r = S.kmedoidsIn(X, pool, K, pop);
  const dist = (a, f) => { let s = 0; for (let d = 0; d < 2 * NC; d++) { const t = X[a * 2 * NC + d] - X[f * 2 * NC + d]; s += t * t; } return Math.sqrt(s); };
  const obj = (set) => pop.reduce((o, f) => o + P.FLOPS[f].w * Math.min(...set.map(a => dist(a, f))), 0);
  assert.ok(Math.abs(obj(r.flops) - r.objective) < 1e-9 * r.objective);
  for (const m of r.flops) for (const c of pool) { if (r.flops.includes(c)) continue; assert.ok(obj(r.flops.map(x => (x === m ? c : x))) >= r.objective * (1 - 1e-12), 'swap ' + m + ' for ' + c); }
  assert.equal(r.weights.reduce((x, y) => x + y, 0), S.STRATUM_W['two-tone']);
});

test('5.31 item 1: kit531/flopset.json is two disjoint sets of 64 flops of the two pools, K_s flops of each stratum, each stratum weighing its raw weight, none of the 164 reference flops; S10 was not met, so K* = 64', () => {
  const k = J(kit), fl = J(flops526).flops, ex = new Set(fl.map(f => P.indexOfCards(f.cards))), pools = P.pools(ex);
  assert.equal(k.method, 'flopset-5.31-v1'); assert.equal(k.K, 64); assert.equal(k.criterionMet, false); assert.equal(k.totalWeight, 22100); assert.equal(k.sets.length, 2);
  assert.deepEqual(k.strata, S.STRATA); assert.deepEqual(Object.values(k.allocation), ALLOC[64]);
  k.sets.forEach((st, i) => {
    assert.equal(st.flops.length, 64); assert.equal(st.flops.reduce((a, f) => a + f.weight, 0), 22100);
    for (const f of st.flops) { assert.equal(P.indexOfCards(f.cards), f.index); assert.ok(pools[i].includes(f.index)); assert.ok(!ex.has(f.index)); assert.equal(f.weight, Math.round(f.weight)); assert.ok(f.weight > 0); assert.equal(f.classWeight, P.FLOPS[f.index].w); assert.equal(f.stratum, S.STRATUM[f.index]); }
    S.STRATA.forEach((s, j) => { const x = st.flops.filter(f => f.stratum === s); assert.equal(x.length, ALLOC[64][j], s); assert.equal(x.reduce((a, f) => a + f.weight, 0), S.STRATUM_W[s], s); });
    assert.deepEqual(st.flops.map(f => f.index), st.flops.map(f => f.index).slice().sort((a, b) => a - b));
  });
  assert.equal(new Set(k.sets.flatMap(st => st.flops.map(f => f.index))).size, 128);
  assert.deepEqual(k.allSizes.map(s => s.K), [16, 24, 32, 48, 64]);
  const byText = new Map(P.FLOPS.map((f, i) => [f.cards.map(EM.cardStr).join(''), i]));
  for (const s of k.allSizes) s.sets.forEach((st, i) => {
    const idx = st.map(([t]) => byText.get(t)); assert.ok(idx.every(x => pools[i].includes(x)));
    S.STRATA.forEach((z, j) => { const q = st.filter(([t]) => S.STRATUM[byText.get(t)] === z); assert.equal(q.length, ALLOC[s.K][j]); assert.equal(q.reduce((a, [, w]) => a + w, 0), S.STRATUM_W[z]); });
  });
  const rep = evid('item10/item10.json');
  if (rep) { const r = J(rep); assert.equal(r.Kstar, 64); assert.equal(r.criterionMet, false); assert.equal(r.method, 'flopset-5.31-v1'); for (const b of r.bySize) assert.equal(b.qualifies, b.sets.every(s => s.E <= 0.25 && s.M <= 1.0)); }
});

test('5.31 inputs: the spot check of the stored equities of 5.30 (20 flop classes of seed 5310001, every number bit for bit)', { skip: eqSkip, timeout: 900000 }, () => {
  const r = quiet(() => S.spotcheck(eqDir, refs526, null));
  assert.equal(r.pass, true); assert.equal(r.numbersCompared, 33800); assert.equal(r.numbersDifferent, 0);
  assert.equal(r.file, 'db9a8ee739a3a7560a14250b5b97db7dc567d9afd7fc51d7cb69abb8aa647850');
  const shipped = evid('item10/spotcheck-benchmark.json'); if (shipped) { const s = J(shipped); assert.deepEqual(r.flops, s.flops); assert.equal(s.pass, true); }
});

test('5.31 item 2 from the stored exact equities: P10 holds; tools/pf531.js sets gives kit531/flopset.json bit for bit and the item 10 report of this release', { skip: eqSkip, timeout: 900000 }, () => {
  const out = tmp();
  const r = cp.spawnSync(process.execPath, [path.join(src, 'tools/pf531.js'), 'sets', eqDir, flops526, refs526, out, kit530], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(J(path.join(out, 'check-P10.json')).pass, true);
  assert.equal(sha(fs.readFileSync(path.join(out, 'flopset.json'))), sha(fs.readFileSync(kit)));
  const shipped = evid('item10/item10.json');
  if (shipped) { const a = J(path.join(out, 'item10.json')), b = J(shipped); delete a.seconds; delete b.seconds; assert.deepEqual(a, b); }
});

test('5.31 item 1 on the real embedding: within every stratum of both sets of K* no single swap lowers the stratum objective; as one stratum, the code gives flopset-5.30-v1 of every size bit for bit', { skip: eqSkip, timeout: 1800000 }, () => {
  const E = P.loadEquity(eqDir), X = P.embedding(E), k = J(kit), dim = 2 * NC;
  const fl = J(flops526).flops, ex = new Set(fl.map(f => P.indexOfCards(f.cards))), pools = P.pools(ex);
  k.sets.forEach((st, i) => {
    for (const s of S.STRATA) {
      const pop = P.FLOPS.map((_, f) => f).filter(f => S.STRATUM[f] === s), poolS = pools[i].filter(f => S.STRATUM[f] === s), set = st.flops.filter(f => f.stratum === s).map(f => f.index);
      const D = (a) => { const r = new Float64Array(pop.length); for (let q = 0; q < pop.length; q++) { let t2 = 0; for (let d = 0; d < dim; d++) { const t = X[a * dim + d] - X[pop[q] * dim + d]; t2 += t * t; } r[q] = Math.sqrt(t2); } return r; };
      const rows = new Map(poolS.map(a => [a, D(a)])), w = pop.map(f => P.FLOPS[f].w);
      const obj = (sel) => { let o = 0; for (let q = 0; q < pop.length; q++) { let m = Infinity; for (const a of sel) { const d = rows.get(a)[q]; if (d < m) m = d; } o += w[q] * m; } return o; };
      const o0 = obj(set);
      for (const m of set) for (const c of poolS) { if (set.includes(c)) continue; assert.ok(obj(set.map(x => (x === m ? c : x))) >= o0 * (1 - 1e-12), 'set ' + (i + 1) + ' ' + s + ': swap ' + m + ' for ' + c); }
    }
  });
  const k530 = J(kit530), all = P.FLOPS.map((_, f) => f), byText = new Map(P.FLOPS.map((f, i) => [f.cards.map(EM.cardStr).join(''), i]));
  for (const sz of k530.allSizes) pools.forEach((pool, i) => {
    const r = S.kmedoidsIn(X, pool, sz.K, all);
    assert.deepEqual(r.flops, sz.sets[i].map(([t]) => byText.get(t)), 'K ' + sz.K + ' set ' + (i + 1)); assert.deepEqual(r.weights, sz.sets[i].map(([, w]) => w), 'K ' + sz.K + ' set ' + (i + 1));
  });
});

test('5.31 item 4 from the stored solves: P11 holds (identical numbers) and the benchmark numbers are those of the report', { skip: benchSkip, timeout: 900000 }, () => {
  const out = tmp(); fs.symlinkSync(path.resolve(benchDir, 'flops'), path.join(out, 'flops'));
  const r = quiet(() => S.bench(out, kit, refs526, flops526, ref526));
  assert.equal(r.p11.pass, true); assert.equal(r.flopset, 'flopset-5.31-v1');
  const shipped = evid('item11/bench.json');
  if (shipped) { const s = J(shipped); assert.equal(r.verdict, s.verdict); assert.deepEqual(r.mse, s.mse); assert.deepEqual(r.V11, s.V11); assert.deepEqual(r.A11, s.A11); assert.deepEqual(JSON.parse(JSON.stringify(r.values)), s.values); }
});

test('5.31 after item 4 (decides nothing): the shared-error diagnostic of 5.30 is computed again from the stored equities and the report', { skip: eqSkip || benchSkip || (!evid('item11/bench.json') && 'validation/5.31/item11/bench.json is not there'), timeout: 600000 }, () => {
  const r = quiet(() => P.bias(eqDir, kit, refs526, flops526, evid('item11/bench.json'), ref526));
  assert.equal(r.fixedAgainstRandomSets.length, 3); for (const h of r.fixedAgainstRandomSets) assert.equal(h.flops + Number(h.against.split(' ')[0]), 164);
  const t = evid('item10/item10.json'); if (t) J(t).bySize.find(x => x.K === 64).sets.forEach((s, i) => assert.equal(r.exactEquity['set' + (i + 1) + '_vs_allFlops'].E, s.E));
  const shipped = evid('item11/bias.json'); if (shipped) assert.deepEqual(JSON.parse(JSON.stringify(r)), J(shipped));
});

test('5.31 item 4 (reported, not deciding): the flops in both flopset-5.30-v1 and flopset-5.31-v1 were solved again to the stored 5.30 numbers', () => {
  const s = evid('item11/same530.json'); if (!s) return;
  const r = J(s); assert.equal(r.flops, 23); assert.equal(r.identical, r.flops);
  const a = J(kit), b = J(kit530); let n = 0; for (const sa of a.sets) for (const sb of b.sets) n += sa.flops.filter(f => sb.flops.some(g => g.index === f.index)).length;
  assert.equal(n, r.flops);
});

test('5.31 item 5: decision D531 follows from the item 10 and item 11 reports by the rule of the plan', () => {
  const t = evid('item10/item10.json'), b = evid('item11/bench.json'), d = evid('item11/decision.json'); if (!(t && b && d)) return;
  const r = quiet(() => S.decide(t, b, null)); assert.deepEqual(JSON.parse(JSON.stringify(r)), J(d));
  const at = J(t).bySize.find(x => x.K === 64).sets.map(s => s.E), v = J(b).verdict;
  assert.equal(r.retained, v === 'PASS' && at[0] < S.E530[0] && at[1] < S.E530[1] ? 'flopset-5.31-v1' : 'flopset-5.30-v1');
  // the 5.30 numbers the rule compares against are those of the 5.30 report
  const r530 = [path.join(root, 'validation/5.30/item10/item10.json'), path.join(root, 'release-5.30/validation/item10/item10.json')].find(f => fs.existsSync(f));
  if (r530) assert.deepEqual(J(r530).bySize.find(x => x.K === 64).sets.map(s => s.E), S.E530);
});

test('5.31 item 3 (reported, not deciding): the generality report holds the 8 pots, and at the benchmark pot it gives the E of item 2', () => {
  const g = evid('item10/general.json'), t = evid('item10/item10.json'); if (!(g && t)) return;
  const r = J(g); assert.equal(r.pots.length, 8); assert.equal(r.method, 'flopset-5.31-v1'); assert.equal(r.K, 64); assert.equal(r.equities, 'dd815bcd1012b2d13596020c3cda6382f9049217682628766a1327de2b457db1');
  const bp = r.pots.find(p => p.key === '3:Raise 2|5:Call 1'), e = J(t).bySize.find(x => x.K === 64).sets.map(s => s.E);
  bp.sets.forEach((s, i) => assert.ok(Math.abs(s.E - e[i]) < 1e-9, s.E + ' ' + e[i]));
});

const OLD_LIBS = { 'lib_deeplib.js': '310e3a3492c35c8d46b7a69c49265d07a61acbb71982bfeb3fc8def367b74383', 'lib_deeplib6.js': '3dc6519c5e289927ed4663e90149b1e7ef3ce2fc74c58b9c90bf05516dcc9e65', 'lib_deeplib519.js': '952903f3bddc2fd2ba9b79d0141f5b4894900ad3d0bc826124261fe1908fd582', 'lib_deeplib520.js': '901c30a781b2130b581a775e5b537ec2dec796545aec4d8d432c0dd0a7283cce', 'lib_deeplib528.js': '563694e62909feb2fcc67ad593382b149c4079bd2ac7d31943b64c83895fd928' };
const KIT529 = { 'source/tools/kit529/flops.json': '134161df97ecb3d2fcb71c7e8abc06e9da0134e8d1c8e2247c2b00910772d727', 'source/tools/kit529/run.ps1': '16ae5c5c48a8939859312723d146acb56bf660f3d9ebb89ec56b9f7686ac00ee', 'source/tools/pc529.js': '4d198eb5b248cd227d81fb62709004263d551aa28bb638bc829f1dcfdc387da4', 'source/tools/pf529.js': '21e04c19aa74d8b8188f9eb67013544efca5bd1d83f41d91184ceb332b3df59b', 'Run 5.29 three-way check on this PC.bat': '5e3e084299385a5cca1339c85c912c323fa29485667fd3205b77e77799520c0e' };
test('5.31: values only: the chart libraries keep their bytes, no library, chart model or correction table of 5.31; flopset-5.30-v1, tools/pf530.js and the 5.29 kit keep their bytes', () => {
  for (const [f, h] of Object.entries(OLD_LIBS)) assert.equal(sha(fs.readFileSync(path.join(src, 'web', f))), h, f);
  assert.deepEqual(fs.readdirSync(path.join(src, 'web')).filter(f => /^lib_deeplib/.test(f) && f !== 'lib_deeplib531.js' && f !== 'lib_deeplib535.js').sort(), Object.keys(OLD_LIBS).sort());   // 5.33: its library of pf-5.31-fs-v1 is checked by v533.test.js   // 5.35: the round-2 library by v535.test.js
  const build = fs.readFileSync(path.join(src, 'tools/build.js'), 'utf8'); assert.ok(!build.includes('pf531') && !build.includes('kit531'));
  for (const f of fs.readdirSync(path.join(src, 'web')).filter(f => f.endsWith('.js'))) { const t = fs.readFileSync(path.join(src, 'web', f), 'utf8'); assert.ok(!t.includes('flopset-5.31-v1') && (f === 'app.js' || f === 'lib_deeplib531.js' || f === 'lib_deeplib535.js' || !t.includes('pf-5.31-fs-v1')), f); }   // 5.33: the chart pf-5.31-fs-v1 is on the page
  assert.equal(sha(fs.readFileSync(kit530)), KIT530_SHA); assert.equal(sha(fs.readFileSync(path.join(src, 'tools/pf530.js'))), PF530_SHA);
  for (const [f, h] of Object.entries(KIT529)) assert.equal(sha(fs.readFileSync(path.join(root, f))), h, f);
});

test('5.31: the validation script and the launcher are those make_script531.py writes; the 5.31 section names the SHA-256 of the shipped set', () => {
  const d = tmp(); fs.mkdirSync(path.join(d, 'source/tools/kit531'), { recursive: true }); fs.mkdirSync(path.join(d, 'source/tools/kit530'));
  for (const f of ['source/tools/validate_windows530.ps1', 'source/tools/kit531/flopset.json', 'source/tools/kit530/flopset.json', 'source/tools/pf530.js', 'Run 5.11 to 5.30 validation.bat']) fs.copyFileSync(path.join(root, f), path.join(d, f));
  const r = cp.spawnSync('python3', [path.join(root, 'launchers/make_script531.py'), d], { encoding: 'utf8' });
  if (r.error) return;   // no Python here: the generator is checked where it is
  assert.equal(r.status, 0, r.stderr);
  for (const f of ['source/tools/validate_windows531.ps1', 'Run 5.11 to 5.31 validation.bat']) assert.equal(sha(fs.readFileSync(path.join(d, f))), sha(fs.readFileSync(path.join(root, f))), f);
  const ps = fs.readFileSync(path.join(src, 'tools/validate_windows531.ps1'), 'utf8');
  assert.ok(ps.includes("Run-Section '5.31'") && ps.includes(sha(fs.readFileSync(kit))) && ps.includes("$Release = '5.31'"));
  const bat = fs.readFileSync(path.join(root, 'Run 5.11 to 5.31 validation.bat'), 'latin1');
  assert.ok(bat.includes('source\\tools\\validate_windows531.ps1') && bat.includes('EightMax-5.31-results.zip')); assert.equal((bat.match(/plan-5\.28\.json item 5/g) || []).length, 2);
});

const MODELS = `process.env.EXTRA_LIBS = 'lib_deep.js'; const EM = require(process.argv[1] + '/tools/loadlib.js'), crypto = require('crypto'), out = {};
const cfgs = { '5.18 6x25': { n: 6, stack: 25, ...EM.MTT_ANTE }, '5.18 8x40': { n: 8, stack: 40, ...EM.MTT_ANTE }, 'pf-5.19-v1 8x25': { n: 8, stack: 25, ...EM.MTT_ANTE, model: 'pf-5.19-v1' },
  'pf-5.29-3w-v1 6x25': { n: 6, stack: 25, ...EM.MTT_ANTE, model: 'pf-5.29-3w-v1', first3: 0.5 },
  'cash-5.20-v1 6x100': { n: 6, stack: 100, model: 'cash-5.20-v1', rake: { rate: 0.05, cap: 3 } }, 'cash-5.20-v1 straddle': { n: 6, stack: 100, model: 'cash-5.20-v1', straddle: true, rake: { rate: 0.05, cap: 3 } },
  'cash-5.28-pt-v1 8x100': { n: 8, stack: 100, model: 'cash-5.28-pt-v1', rake: { rate: 0.05, cap: 3 } }, 'icm 6x15': { n: 6, stack: 15, ...EM.MTT_ANTE, icm: { payouts: [50, 30, 20] } } };
for (const [k, c] of Object.entries(cfgs)) { try { const m = EM.DeepTree(c); m.iterate(60); out[k] = crypto.createHash('sha256').update(m.pack()).digest('hex'); } catch (e) { out[k] = 'error: ' + e.message; } }
process.stdout.write(JSON.stringify(out));`;
test('5.31 B0 against 5.30: every chart model trains to the same bytes (60 iterations); the page sources, flopset-5.30-v1 and tools/pf530.js are those of 5.30', { skip: oldSkip, timeout: 600000 }, () => {
  const run = (s) => { const r = cp.spawnSync(process.execPath, ['-e', MODELS, s], { encoding: 'utf8', maxBuffer: 1 << 26 }); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout); };
  const a = run(old530), b = run(src); assert.deepEqual(b, a);
  for (const [k, v] of Object.entries(b)) assert.ok(!v.startsWith('error'), k + ': ' + v);
  const NEW533 = ['app.js', 'lib_deeplib531.js', 'lib_deeplib535.js'];   // 5.33 changes app.js and adds the library of pf-5.31-fs-v1: v533.test.js compares the page sources with 5.32   // 5.35 adds the round-2 library: v535.test.js compares with 5.34
  for (const f of fs.readdirSync(path.join(src, 'web')).filter(f => !NEW533.includes(f))) assert.equal(sha(fs.readFileSync(path.join(src, 'web', f))), sha(fs.readFileSync(path.join(old530, 'web', f))), f);
  assert.deepEqual(fs.readdirSync(path.join(old530, 'web')).sort(), fs.readdirSync(path.join(src, 'web')).filter(f => f !== 'lib_deeplib531.js' && f !== 'lib_deeplib535.js').sort());   // 5.35: and the round-2 library
  for (const f of ['tools/pf530.js', 'tools/kit530/flopset.json']) assert.equal(sha(fs.readFileSync(path.join(src, f))), sha(fs.readFileSync(path.join(old530, f))), f);
});
