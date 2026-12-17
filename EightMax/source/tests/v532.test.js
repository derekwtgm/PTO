// EightMax 5.32 (release-5.32/plan-5.32.json):
//   part 1  flopset-5.32-v1: the flop set stratified by texture AND high-card group (tools/pf532.js, tools/kit532), item 10
//           (P10, S10), the generality check and item 11 (P11, V11, A11) again, decision D532
//   part 2  the Stage A kit and runner for the user's PC (tools/pf532a.js, tools/pc532a.js, tools/kit532a)
//   part 3  the three-way correction with one value per role pf-5.32-3r-v1 (tools/pf532t.js), fitted on the 5.29 PC
//           results, and its test kit for the PC (tools/pc532t.js, tools/kit532t); the lock between the two PC launchers
//   No chart is built or shown first: the chart libraries, the page and every chart model keep their bytes.
//   The exact flop equities of 5.30 (validation/5.30/item10/equity.bin, delivered beside the archive; or EM_TEST_EQ530)
//   enable the spot check, P10 and the rebuild of the shipped set. The item 11 solves of 5.32
//   (validation/5.32/item11/flop-results.tar.gz) and the 5.26 reference solves enable P11 and the rebuild of the numbers.
//   EM_TEST_OLD531_SRC=<the source folder of release 5.31> enables the comparison of every chart model with 5.31.
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), cp = require('node:child_process'), crypto = require('node:crypto');
const src = path.join(__dirname, '..'), root = path.join(src, '..');
const P = require('../tools/pf530.js'), Q = require('../tools/pf531.js'), S = require('../tools/pf532.js'), A = require('../tools/pf532a.js'), T = require('../tools/pf532t.js');
const EM = globalThis.EM;
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const J = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'em532-'));
const planFile = [path.join(root, 'plan-5.32.json'), path.join(root, 'release-5.32/plan-5.32.json')].find(f => fs.existsSync(f));
const eqDir = process.env.EM_TEST_EQ530 || path.join(root, 'validation/5.30/item10'), eqSkip = !(eqDir && fs.existsSync(path.join(eqDir, 'equity.bin'))) && 'the exact flop equities of 5.30 are not there (validation/5.30/item10/equity.bin is delivered beside the archive)';
const untar = (f) => { if (!f || !fs.existsSync(f)) return null; const d = fs.mkdtempSync(path.join(os.tmpdir(), 'em532t-')), r = cp.spawnSync('tar', ['xzf', f, '-C', d]); return r.status === 0 ? d : null; };
const evid = (f) => [path.join(root, 'validation/5.32', f), path.join(root, 'release-5.32/validation', f)].find(x => fs.existsSync(x));
const benchDir = process.env.EM_TEST_BENCH532 || untar(evid('item11/flop-results.tar.gz'));
const ref526 = process.env.EM_TEST_REF526 || (() => { const d = untar(path.join(root, 'validation/5.26/benchmark/flop-results.tar.gz')); return d && path.join(d, 'flops'); })();
const benchSkip = !(benchDir && ref526 && fs.existsSync(path.join(benchDir, 'flops')) && fs.existsSync(ref526)) && 'the flop solves of item 11 of 5.32 and of 5.26 are not there (validation/5.32/item11, validation/5.26/benchmark)';
const old531 = process.env.EM_TEST_OLD531_SRC, oldSkip = !(old531 && fs.existsSync(path.join(old531, 'tools/pf531.js'))) && 'EM_TEST_OLD531_SRC (the 5.31 source folder) is not set';
const NC = 169, NF = P.FLOPS.length;
const kit = path.join(src, 'tools/kit532/flopset.json'), kit531 = path.join(src, 'tools/kit531/flopset.json'), kit530 = path.join(src, 'tools/kit530/flopset.json');
const refs526 = path.join(root, 'validation/5.26/benchmark/refs.json'), flops526 = path.join(root, 'validation/5.26/benchmark/flops.json');
const TEXTURE_W = { paired: 3796, monotone: 1144, 'two-tone': 10296, rainbow: 6864 };
const quiet = (f) => { const log = console.log; console.log = () => {}; try { return f(); } finally { console.log = log; } };
const KEEP = { 'source/tools/kit530/flopset.json': '23f6f3a5d8981fce5838770dff2a181749b016edf744f99938f23be26856dcfe', 'source/tools/pf530.js': '80e95f782968353c9f0976e0856d530572469f8a5603fe55f68b70ec782f08e4',
  'source/tools/kit531/flopset.json': '56ff94ec95af8c93a2e12d6cc2721c5f181771bdb628195a1d0aab189bd93c24', 'source/tools/pf531.js': '63dcccd5bcbfdb83fb03e25710adb2844e5b0b76c48d4e9081f16cadf4176607',
  'source/tools/kit529/flops.json': '134161df97ecb3d2fcb71c7e8abc06e9da0134e8d1c8e2247c2b00910772d727', 'source/tools/kit529/run.ps1': '16ae5c5c48a8939859312723d146acb56bf660f3d9ebb89ec56b9f7686ac00ee', 'source/tools/pc529.js': '4d198eb5b248cd227d81fb62709004263d551aa28bb638bc829f1dcfdc387da4', 'source/tools/pf529.js': '21e04c19aa74d8b8188f9eb67013544efca5bd1d83f41d91184ceb332b3df59b', 'Run 5.29 three-way check on this PC.bat': '5e3e084299385a5cca1339c85c912c323fa29485667fd3205b77e77799520c0e' };
const OLD_LIBS = { 'lib_deeplib.js': '310e3a3492c35c8d46b7a69c49265d07a61acbb71982bfeb3fc8def367b74383', 'lib_deeplib6.js': '3dc6519c5e289927ed4663e90149b1e7ef3ce2fc74c58b9c90bf05516dcc9e65', 'lib_deeplib519.js': '952903f3bddc2fd2ba9b79d0141f5b4894900ad3d0bc826124261fe1908fd582', 'lib_deeplib520.js': '901c30a781b2130b581a775e5b537ec2dec796545aec4d8d432c0dd0a7283cce', 'lib_deeplib528.js': '563694e62909feb2fcc67ad593382b149c4079bd2ac7d31943b64c83895fd928' };

test('5.32: the version is 5.32 and the plan is in the release folder, written before measuring, with every rule of the four parts', () => {
  assert.ok(['5.32', '5.33', '5.34', '5.35', '5.36', '5.37', '5.38'].includes(fs.readFileSync(path.join(src, 'VERSION'), 'utf8').trim()));   // 5.33: the version is 5.33
  assert.ok(planFile, 'plan-5.32.json'); const plan = J(planFile), t = JSON.stringify(plan);
  assert.equal(plan.release, '5.32'); assert.ok(Array.isArray(plan.amendments));
  for (const k of ['part1', 'part2_stageA', 'part3_threeway', 'part4_status']) assert.ok(plan[k], k);
  assert.match(t, /1\.1144560893381907/); assert.match(t, /1\.0800409761662517/); assert.match(t, /1\.2389176296597701/); assert.match(t, /1\.3199127406605298/);
  assert.deepEqual(S.E531, [1.1144560893381907, 1.0800409761662517]); assert.deepEqual(S.G531, [1.2389176296597701, 1.3199127406605298]);
  assert.match(t, /fewer than three/i); assert.match(t, /pf-5\.32-3r-v1/); assert.match(t, /EightMax-5\.32-pc\.lock/);
  assert.ok(plan.writtenBeforeMeasuring);
});

test('5.32 part 1: the high-card groups A, K, QJ, T9 partition the flop classes by their high-card tags; Hamilton allocation and the merge rule', () => {
  assert.deepEqual(S.GROUPS, ['A', 'K', 'QJ', 'T9']); assert.deepEqual(S.TEXTURES, ['paired', 'monotone', 'two-tone', 'rainbow']);
  const map = { 'A-high': 0, 'K-high': 1, 'Q-high': 2, 'J-high': 2, 'T-high': 3, '9-high or lower': 3 };
  P.FLOPS.forEach((f, i) => { assert.equal(S.GROUP[i], map[f.tags.high]); assert.equal(S.GROUP[i], Math.max(...f.cards.map(c => c >> 2)) >= 12 ? 0 : Math.max(...f.cards.map(c => c >> 2)) === 11 ? 1 : Math.max(...f.cards.map(c => c >> 2)) >= 9 ? 2 : 3); });
  assert.deepEqual(S.hamilton(10, [1, 1, 1]), [4, 3, 3]); assert.deepEqual(S.hamilton(3, [5, 1, 1, 1]), [2, 1, 0, 0]); assert.deepEqual(S.hamilton(7, [2, 3, 5]), [1, 2, 4]);
  for (let K = 1; K <= 40; K++) { const W = [580, 532, 920, 1764], a = S.hamilton(K, W), tot = 3796; assert.equal(a.reduce((x, y) => x + y, 0), K); a.forEach((x, i) => assert.ok(x === Math.floor(K * W[i] / tot) || x === Math.floor(K * W[i] / tot) + 1)); }
  const fl = J(flops526).flops, ex = new Set(fl.map(f => P.indexOfCards(f.cards))), pools = P.pools(ex);
  for (const K of [16, 24, 32, 48, 64]) {
    const st = S.strata(K, pools), A0 = Q.allocation(K);
    st.forEach(t => {
      assert.equal(t.K, A0[t.texture]); assert.equal(t.groups.reduce((a, g) => a + g.K, 0), t.K);
      assert.equal(t.groups.reduce((a, g) => a + g.rawWeight, 0), TEXTURE_W[t.texture]);
      assert.deepEqual(t.groups.flatMap(g => g.groups), [0, 1, 2, 3]);
      for (const g of t.groups) { assert.ok(g.K >= 1); for (const p of g.pool) assert.ok(p >= g.K); }
    });
  }
  // at 64: monotone has 3 flops for 4 groups, so K-high (the lighter neighbour-merge of the group with no flop) joins A
  const m = S.strata(64, pools).find(t => t.texture === 'monotone'); assert.deepEqual(m.groups.map(g => g.name), ['AK', 'QJ', 'T9']); assert.deepEqual(m.merges, [{ group: 'K', into: 'A', why: 'no flop' }]);
  // with one group a texture, the strata are those of flopset-5.31-v1
  for (const K of [16, 64]) assert.deepEqual(S.strata(K, pools, 'texture').map(t => t.groups.map(g => g.K)), Object.values(Q.allocation(K)).map(k => [k]));
});

test('5.32 part 1: kit532/flopset.json is two disjoint sets of 64 flops of the two pools, each stratum at its allocation and its raw weight, none of the 164 reference flops', () => {
  const k = J(kit), fl = J(flops526).flops, ex = new Set(fl.map(f => P.indexOfCards(f.cards))), pools = P.pools(ex);
  assert.equal(k.method, 'flopset-5.32-v1'); assert.equal(k.K, 64); assert.equal(k.totalWeight, 22100); assert.equal(k.sets.length, 2);
  assert.deepEqual(k.strata, JSON.parse(JSON.stringify(S.strata(64, pools))));
  const want = {}; for (const t of k.strata) for (const g of t.groups) want[t.texture + '/' + g.name] = g;
  k.sets.forEach((st, i) => {
    assert.equal(st.flops.length, 64); assert.equal(st.flops.reduce((a, f) => a + f.weight, 0), 22100);
    for (const f of st.flops) {
      assert.equal(P.indexOfCards(f.cards), f.index); assert.ok(pools[i].includes(f.index)); assert.ok(!ex.has(f.index)); assert.equal(f.weight, Math.round(f.weight)); assert.ok(f.weight > 0);
      assert.equal(f.texture, S.TEXTURE[f.index]); const g = want[f.stratum]; assert.ok(g, f.stratum); assert.ok(g.groups.includes(S.GROUP[f.index])); assert.equal(f.highCardGroup, S.GROUPS[S.GROUP[f.index]]);
    }
    for (const [name, g] of Object.entries(want)) { const x = st.flops.filter(f => f.stratum === name); assert.equal(x.length, g.K, name); assert.equal(x.reduce((a, f) => a + f.weight, 0), g.rawWeight, name); }
  });
  assert.equal(new Set(k.sets.flatMap(st => st.flops.map(f => f.index))).size, 128);
  assert.deepEqual(k.allSizes.map(s => s.K), [16, 24, 32, 48, 64]);
  // reported: the ace-high weight of each set
  const t10 = evid('item10/item10.json'); if (t10) { const b = J(t10).bySize.find(x => x.K === 64); b.sets.forEach((s, i) => { const w = k.sets[i].flops.filter(f => S.GROUP[f.index] === 0).reduce((a, f) => a + f.weight, 0); assert.ok(Math.abs(s.aHighWeightShare - w / 22100) < 1e-12); }); }
});

test('5.32 inputs: the spot checks of the stored equities of 5.30 (seed 5320002, every number bit for bit)', () => {
  for (const [f, n] of [['item10/spotcheck-benchmark.json', 33800], ['item10/spotcheck-generality.json', 175760]]) { const p = evid(f); if (!p) continue; const s = J(p); assert.equal(s.pass, true, f); assert.equal(s.numbersCompared, n, f); assert.equal(s.numbersDifferent, 0, f); }
});

test('5.32 part 1 from the stored exact equities: P10 holds; tools/pf532.js sets gives kit532/flopset.json bit for bit and the item 10 report of this release', { skip: eqSkip, timeout: 1800000 }, () => {
  const out = tmp();
  const r = cp.spawnSync(process.execPath, [path.join(src, 'tools/pf532.js'), 'sets', eqDir, flops526, refs526, out, kit531, kit530], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(J(path.join(out, 'check-P10.json')).pass, true);
  assert.equal(sha(fs.readFileSync(path.join(out, 'flopset.json'))), sha(fs.readFileSync(kit)));
  const shipped = evid('item10/item10.json');
  if (shipped) { const a = J(path.join(out, 'item10.json')), b = J(shipped); delete a.seconds; delete b.seconds; assert.deepEqual(a, b); }
});

test('5.32 part 1 (reported): the item 10 report beside 5.31 and 5.30, and the generality report holds the 8 pots with the mean E D532 uses', () => {
  const t = evid('item10/item10.json'), g = evid('item10/general.json'); if (!(t && g)) return;
  const r = J(t), G = J(g); assert.equal(r.method, 'flopset-5.32-v1'); assert.equal(r.Kstar, 64); for (const b of r.bySize) assert.equal(b.qualifies, b.sets.every(s => s.E <= 0.25 && s.M <= 1.0));
  const b531 = r.beside531.find(x => x.K === 64); b531.sets.forEach((s, i) => assert.equal(s.E, S.E531[i]));
  assert.equal(G.pots.length, 8); assert.equal(G.method, 'flopset-5.32-v1'); [0, 1].forEach(s => assert.ok(Math.abs(G.meanE[s] - G.pots.reduce((a, p) => a + p.sets[s].E, 0) / 8) < 1e-12));
  const bp = G.pots.find(p => p.key === '3:Raise 2|5:Call 1'), e = r.bySize.find(x => x.K === 64).sets.map(s => s.E); bp.sets.forEach((s, i) => assert.ok(Math.abs(s.E - e[i]) < 1e-9));
  const g531 = [path.join(root, 'validation/5.31/item10/general.json'), path.join(root, 'release-5.31/validation/item10/general.json')].find(f => fs.existsSync(f));
  if (g531) { const x = J(g531); [0, 1].forEach(s => assert.ok(Math.abs(x.pots.reduce((a, p) => a + p.sets[s].E, 0) / x.pots.length - S.G531[s]) < 1e-12)); }
});

test('5.32 part 1 item 11 from the stored solves: P11 holds and the benchmark numbers are those of the report', { skip: benchSkip, timeout: 900000 }, () => {
  const out = tmp(); fs.symlinkSync(path.resolve(benchDir, 'flops'), path.join(out, 'flops'));
  const r = quiet(() => S.bench(out, kit, refs526, flops526, ref526));
  assert.equal(r.p11.pass, true); assert.equal(r.flopset, 'flopset-5.32-v1');
  const shipped = evid('item11/bench.json');
  if (shipped) { const s = J(shipped); assert.equal(r.verdict, s.verdict); assert.deepEqual(r.mse, s.mse); assert.deepEqual(r.V11, s.V11); assert.deepEqual(r.A11, s.A11); assert.deepEqual(JSON.parse(JSON.stringify(r.values)), s.values); }
});

test('5.32 part 1: decision D532 follows from the item 10, generality and item 11 reports by the rule of the plan; the Stage A kit carries the set it kept', () => {
  const t = evid('item10/item10.json'), g = evid('item10/general.json'), b = evid('item11/bench.json'), d = evid('item11/decision.json'); if (!(t && g && b && d)) return;
  const r = quiet(() => S.decide(t, g, b, null)); assert.deepEqual(JSON.parse(JSON.stringify(r)), J(d));
  const at = J(t).bySize.find(x => x.K === 64).sets.map(s => s.E), gm = J(g).meanE, B = J(b);
  const use = B.verdict === 'PASS' && B.p11.pass && at[0] < S.E531[0] && at[1] < S.E531[1] && gm[0] < S.G531[0] && gm[1] < S.G531[1];
  assert.equal(r.retained, use ? 'flopset-5.32-v1' : 'flopset-5.31-v1');
  const ka = J(path.join(src, 'tools/kit532a/flopset.json')); assert.equal(ka.method, r.retained);
  const full = J(use ? kit : kit531); assert.equal(ka.K, full.K);
  assert.deepEqual(ka.sets, full.sets.map(st => ({ set: st.set, flops: st.flops.map(f => ({ index: f.index, text: f.text, cards: f.cards, weight: f.weight })) })));
});

test('5.32 part 2: the Stage A kit: 7 pots in the plan\'s order, 292 solves a pot (64 + 64 set flops and the 164 reference flops), the manifest', () => {
  const kd = path.join(src, 'tools/kit532a'), K = A.loadKit(kd), plan = J(planFile);
  assert.equal(K.pots.length, 7); K.pots.forEach((p, i) => assert.equal(p.order, i + 1));
  assert.deepEqual(K.pots.map(p => p.key), plan.part2_stageA.pots.map(p => p.key)); assert.deepEqual(K.pots.map(p => p.order), plan.part2_stageA.pots.map(p => p.order));
  for (let i = 1; i < 7; i++) assert.ok(K.pots[i - 1].shareOfDeals >= K.pots[i].shareOfDeals, 'most frequent first');
  assert.ok(!K.pots.some(p => p.key === '3:Raise 2|5:Call 1'), 'the benchmark pot is not a Stage A pot');
  assert.equal(K.refflops.flops.length, 164);
  let n = 0; for (const pot of K.pots) { const j = A.potJobs(K, pot); assert.equal(j.length, 292); assert.equal(new Set(j.map(x => x.id)).size, 292); assert.deepEqual(j.slice(0, 3).map(x => x.part), ['set1', 'set2', 'ref']); n += j.length; }
  assert.equal(n, 2044);
  const man = J(path.join(kd, 'manifest.json')); for (const [f, h] of Object.entries(man)) assert.equal(sha(fs.readFileSync(path.join(kd, f))), h, f);
  const dv = K.devtimes; assert.equal(Object.keys(dv.pots).length, 7); for (const p of Object.values(dv.pots)) { assert.equal(p.jobs.length, 6); assert.ok(p.meanSeconds > 0); }
  // a kit file changed by one byte is refused
  const d = tmp(); for (const f of fs.readdirSync(kd)) fs.copyFileSync(path.join(kd, f), path.join(d, f));
  fs.appendFileSync(path.join(d, 'pots.json'), ' '); assert.throws(() => A.checkKit(d));
});

test('5.32 part 2: the Stage A report gives NO VERDICT on an incomplete pot, and the runner\'s zip holds every raw solve with forward-slash names', () => {
  const kd = path.join(src, 'tools/kit532a'), K = A.loadKit(kd), work = tmp(), d = A.potDir(work, K.pots[0]); fs.mkdirSync(d, { recursive: true });
  const r = A.f1(K, K.pots[0], d); assert.match(r.verdict, /^NO VERDICT \(0 of 292 solves\)/);
  const out = quiet(() => A.report(work, kd, false, () => {})); assert.match(out.stopRule, /^NO VERDICT/); assert.equal(out.count.passingF1, 0);
  fs.writeFileSync(path.join(d, 'S1-0001-x.json'), JSON.stringify({ num: { 0: [1.5] }, den: { 0: [2] } })); fs.writeFileSync(path.join(d, 'S1-0002-x.json.tmp'), 'partial'); fs.writeFileSync(path.join(d, 'S1-0003-x.job'), '{}');
  const z = path.join(work, 'out.zip'), n = A.writeZip(z, work); assert.ok(n >= 3);
  const py = cp.spawnSync('python3', ['-I', '-c', 'import sys,zipfile; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; print("\\n".join(z.namelist()))', z], { encoding: 'utf8' });
  if (!py.error) { assert.equal(py.status, 0, py.stderr); const names = py.stdout.trim().split(/\r?\n/); /* 5.37: Windows Python writes CRLF */ assert.ok(names.some(x => /^pot-1-[^\\]+\/S1-0001-x\.json$/.test(x)), names.join(',')); assert.ok(!names.some(x => /\.tmp$|\.job$|\\/.test(x))); }
  assert.equal(A.crc32(Buffer.from('123456789')), 0xCBF43926);
});

test('5.32 part 2: the Stage A launcher: CRLF, the kit\'s run.ps1, the lock, the results zip to send back, the estimate stated as an estimate', () => {
  const bat = fs.readFileSync(path.join(root, 'Run 5.32 Stage A on this PC.bat'), 'latin1');
  assert.ok(!/[^\r]\n/.test(bat)); assert.ok(bat.includes('source\\tools\\kit532a\\run.ps1')); assert.ok(bat.includes('EightMax-5.32-stageA-results.zip')); assert.match(bat, /ESTIMATE/); assert.match(bat, /Run this one FIRST/);
  const ps = fs.readFileSync(path.join(src, 'tools/kit532a/run.ps1'), 'utf8'); assert.ok(ps.includes('Enter-EightMax532Lock')); assert.ok(ps.includes('pc532a.js')); assert.ok(!ps.includes('\r\n'));
  const pc = fs.readFileSync(path.join(src, 'tools/pc532a.js'), 'utf8'); assert.match(pc, /Math\.min\(6, LIMIT\)/); assert.match(pc, /timed\.length === 6/);
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) assert.ok(pc.includes("'" + sig + "'"));
});

test('5.32 part 3: roles: the 8 pots of 5.29 have the roles of their caller, the 8 test pots are the plan\'s rule, none of the 5.29 pots or the 5.26 pot', () => {
  const pf = require('../tools/pf529.js');
  for (const pot of pf.POTS) { const m = pf.chart(pot.n, pot.S), { nd } = pf.potAt(m, pot.key); assert.equal(T.roleOf(nd, pot.n), pot.caller === 'SB' ? 'SB' : 'BB', pot.text); }
  const kp = J(path.join(src, 'tools/kit532t/pots.json')), d = tmp(), r = quiet(() => T.pickPots(path.join(d, 'pots.json')));
  assert.deepEqual(JSON.parse(JSON.stringify(r.pots)), kp.pots);
  assert.equal(kp.pots.length, 8); assert.deepEqual(kp.pots.map(p => p.role), ['SB', 'BB', 'SB', 'BB', 'SB', 'BB', 'SB', 'BB']);
  assert.deepEqual(kp.pots.map(p => p.n + 'x' + p.S), ['6x25', '6x25', '6x40', '6x40', '8x25', '8x25', '8x40', '8x40']);
  const used = new Set(pf.POTS.map(p => p.n + ':' + p.S + ':' + p.key)); for (const p of kp.pots) { assert.ok(!used.has(p.n + ':' + p.S + ':' + p.key)); assert.ok(!(p.n === 6 && p.S === 25 && p.key === T.POT_526.key)); }
  const kf = J(path.join(src, 'tools/kit532t/flops.json')), f = quiet(() => T.drawFlops(path.join(src, 'tools/kit529/flops.json'), path.join(d, 'flops.json')));
  assert.deepEqual(JSON.parse(JSON.stringify(f.flops)), kf.flops); assert.equal(kf.flops.length, 32); assert.equal(kf.seed, 5320001);
  const old = new Set(J(path.join(src, 'tools/kit529/flops.json')).flops.map(x => x.text)); for (const x of kf.flops) assert.ok(!old.has(x.text));
  const man = J(path.join(src, 'tools/kit532t/manifest.json')); assert.deepEqual(Object.keys(man).sort(), ['fit.json', 'flops.json', 'pots.json']); for (const [x, h] of Object.entries(man)) assert.equal(sha(fs.readFileSync(path.join(src, 'tools/kit532t', x))), h, x);
});

test('5.32 part 3: the model: value 0 gives the 5.18 shares value for value; a value moves the role seat\'s range-mean share by exactly that much and the three shares add up as before', () => {
  const rnd = P.mulberry32(53201), seats = [0, 1, 2];
  for (let t = 0; t < 40; t++) {
    const est = {}, reach = {}; for (const s of seats) { est[s] = new Float64Array(NC); reach[s] = new Float64Array(NC); }
    for (let h = 0; h < NC; h++) { const a = rnd(), b = rnd() * (1 - a); est[0][h] = a; est[1][h] = b; est[2][h] = 1 - a - b; for (const s of seats) reach[s][h] = rnd() < 0.3 ? 0 : rnd(); }
    const R = t % 3, z = T.corrected(est, reach, R, 0); for (const s of seats) for (let h = 0; h < NC; h++) assert.ok(Object.is(z.shares[s][h], est[s][h]));
    const d = (rnd() - 0.5) * 0.2, c = T.corrected(est, reach, R, d), m0 = seats.map(s => T.rangeMean(est[s], reach[s])), m1 = seats.map(s => T.rangeMean(c.shares[s], reach[s]));
    if (!c.valid) continue;
    assert.ok(Math.abs((m0[R] - m1[R]) - d) < 1e-9, 'role seat moves by d');
    assert.ok(Math.abs(m1.reduce((a, b) => a + b, 0) - m0.reduce((a, b) => a + b, 0)) < 1e-9, 'the sum is kept');
    for (const s of seats) for (let h = 0; h < NC; h++) assert.ok(c.shares[s][h] >= 0 && c.shares[s][h] <= 1);
  }
});

test('5.32 part 3: rule P532 (quick: every three-way pot of six-max 25 bb): value 0 is the 5.18 estimate, number for number', { timeout: 600000 }, () => {
  const r = T.zero(true, () => {}); assert.equal(r.pass, true); assert.equal(r.different, 0); assert.ok(r.numbers > 10000);
  const f = evid('threeway/zero.json'); if (f) { const s = J(f); assert.equal(s.pass, true); assert.equal(s.different, 0); }
});

test('5.32 part 3: the fit on the 5.29 PC results gives kit532t/fit.json (both shapes, leave one pot out, the shape the rule picks)', { timeout: 1800000 }, () => {
  const zip = [path.join(root, 'validation/5.32/threeway/EightMax-5.29-pc-results.zip'), path.join(root, 'release-5.29/pc-results/EightMax-5.29-pc-results.zip')].find(f => fs.existsSync(f));
  const fit = J(path.join(src, 'tools/kit532t/fit.json')); assert.equal(fit.model, 'pf-5.32-3r-v1');
  const l = fit.lopo; assert.equal(fit.shape, l.b.mean < l.a.mean ? 'b' : 'a');
  if (!zip) return;
  const d = tmp(), u = cp.spawnSync('unzip', ['-q', zip, '-d', d]); if (u.error) return; assert.ok(u.status === 0 || u.status === 1, String(u.stderr));
  const base = fs.existsSync(path.join(d, 'pot-1')) ? d : path.join(d, fs.readdirSync(d)[0]);
  const out = path.join(d, 'fit.json'); quiet(() => T.fit(base, out));
  const a = J(out), b = fit; for (const x of [a, b]) delete x.seconds; assert.deepEqual(a, b);
});

test('5.32 part 3: the three-way launcher: CRLF, the kit\'s run.ps1, the lock, the results zip to send back, the estimate stated as an estimate; Stage A first', () => {
  const bat = fs.readFileSync(path.join(root, 'Run 5.32 three-way test on this PC.bat'), 'latin1');
  assert.ok(!/[^\r]\n/.test(bat)); assert.ok(bat.includes('source\\tools\\kit532t\\run.ps1')); assert.ok(bat.includes('EightMax-5.32-threeway-results.zip')); assert.match(bat, /ESTIMATE/); assert.match(bat, /Run Stage A FIRST/);
  const ps = fs.readFileSync(path.join(src, 'tools/kit532t/run.ps1'), 'utf8'); assert.ok(ps.includes('Enter-EightMax532Lock')); assert.ok(ps.includes('pc532t.js')); assert.ok(!ps.includes('\r\n'));
  const lock = fs.readFileSync(path.join(src, 'tools/pclock532.ps1'), 'utf8'); assert.match(lock, /FileShare\]::None/); assert.match(lock, /exit 3/); assert.match(lock, /EightMax-5\.32-pc\.lock/);
});

test('5.32: no chart: the chart libraries, the page sources and build.js carry nothing of 5.32; the sets and kits of 5.29 to 5.31 keep their bytes', () => {
  for (const [f, h] of Object.entries(OLD_LIBS)) assert.equal(sha(fs.readFileSync(path.join(src, 'web', f))), h, f);
  assert.deepEqual(fs.readdirSync(path.join(src, 'web')).filter(f => /^lib_deeplib/.test(f) && f !== 'lib_deeplib531.js' && f !== 'lib_deeplib535.js').sort(), Object.keys(OLD_LIBS).sort());   // 5.33: its library of pf-5.31-fs-v1 is checked by v533.test.js   // 5.35: the round-2 library by v535.test.js
  const build = fs.readFileSync(path.join(src, 'tools/build.js'), 'utf8'); for (const x of ['pf532', 'kit532']) assert.ok(!build.includes(x));
  for (const f of fs.readdirSync(path.join(src, 'web')).filter(f => f.endsWith('.js'))) { const t = fs.readFileSync(path.join(src, 'web', f), 'utf8'); for (const x of (f === 'app.js' || f === 'lib_deeplib531.js' || f === 'lib_deeplib535.js') ? ['pf-5.32-3r-v1'] : ['flopset-5.32-v1', 'pf-5.32-3r-v1', 'pf-5.31-fs-v1']) assert.ok(!t.includes(x), f + ' ' + x); }
  for (const [f, h] of Object.entries(KEEP)) assert.equal(sha(fs.readFileSync(path.join(root, f))), h, f);
});

test('5.32: the validation script and its launcher are those make_script532.py writes; the 5.32 section names the SHA-256 of the shipped set and the set Stage A uses', () => {
  const d = tmp();
  for (const f of ['source/tools/validate_windows531.ps1', 'source/tools/kit532/flopset.json', 'source/tools/kit532a/flopset.json', 'Run 5.11 to 5.31 validation.bat', ...Object.keys(KEEP)]) { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.copyFileSync(path.join(root, f), path.join(d, f)); }
  const r = cp.spawnSync('python3', [path.join(root, 'launchers/make_script532.py'), d], { encoding: 'utf8' });
  if (r.error) return;
  assert.equal(r.status, 0, r.stderr);
  for (const f of ['source/tools/validate_windows532.ps1', 'Run 5.11 to 5.32 validation.bat']) assert.equal(sha(fs.readFileSync(path.join(d, f))), sha(fs.readFileSync(path.join(root, f))), f);
  const ps = fs.readFileSync(path.join(src, 'tools/validate_windows532.ps1'), 'utf8');
  assert.ok(ps.includes("Run-Section '5.32'") && ps.includes(sha(fs.readFileSync(kit))) && ps.includes("$Release = '5.32'") && ps.includes("'" + J(path.join(src, 'tools/kit532a/flopset.json')).method + "'"));
  const bat = fs.readFileSync(path.join(root, 'Run 5.11 to 5.32 validation.bat'), 'latin1');
  assert.ok(bat.includes('source\\tools\\validate_windows532.ps1') && bat.includes('EightMax-5.32-results.zip')); assert.equal((bat.match(/plan-5\.28\.json item 5/g) || []).length, 2);
});

const MODELS = `process.env.EXTRA_LIBS = 'lib_deep.js'; const EM = require(process.argv[1] + '/tools/loadlib.js'), crypto = require('crypto'), out = {};
const cfgs = { '5.18 6x25': { n: 6, stack: 25, ...EM.MTT_ANTE }, '5.18 8x40': { n: 8, stack: 40, ...EM.MTT_ANTE }, 'pf-5.19-v1 8x25': { n: 8, stack: 25, ...EM.MTT_ANTE, model: 'pf-5.19-v1' },
  'pf-5.29-3w-v1 6x25': { n: 6, stack: 25, ...EM.MTT_ANTE, model: 'pf-5.29-3w-v1', first3: 0.5 },
  'cash-5.20-v1 6x100': { n: 6, stack: 100, model: 'cash-5.20-v1', rake: { rate: 0.05, cap: 3 } }, 'cash-5.20-v1 straddle': { n: 6, stack: 100, model: 'cash-5.20-v1', straddle: true, rake: { rate: 0.05, cap: 3 } },
  'cash-5.28-pt-v1 8x100': { n: 8, stack: 100, model: 'cash-5.28-pt-v1', rake: { rate: 0.05, cap: 3 } }, 'icm 6x15': { n: 6, stack: 15, ...EM.MTT_ANTE, icm: { payouts: [50, 30, 20] } } };
for (const [k, c] of Object.entries(cfgs)) { try { const m = EM.DeepTree(c); m.iterate(60); out[k] = crypto.createHash('sha256').update(m.pack()).digest('hex'); } catch (e) { out[k] = 'error: ' + e.message; } }
process.stdout.write(JSON.stringify(out));`;
test('5.32 B0 against 5.31: every chart model trains to the same bytes (60 iterations); the page sources and the 5.30 and 5.31 sets and tools are those of 5.31', { skip: oldSkip, timeout: 600000 }, () => {
  const run = (s) => { const r = cp.spawnSync(process.execPath, ['-e', MODELS, s], { encoding: 'utf8', maxBuffer: 1 << 26 }); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout); };
  const a = run(old531), b = run(src); assert.deepEqual(b, a);
  for (const [k, v] of Object.entries(b)) assert.ok(!v.startsWith('error'), k + ': ' + v);
  const NEW533 = ['app.js', 'lib_deeplib531.js', 'lib_deeplib535.js'];   // 5.33 changes app.js and adds the library of pf-5.31-fs-v1: v533.test.js compares the page sources with 5.32   // 5.35 adds the round-2 library: v535.test.js compares with 5.34
  for (const f of fs.readdirSync(path.join(src, 'web')).filter(f => !NEW533.includes(f))) assert.equal(sha(fs.readFileSync(path.join(src, 'web', f))), sha(fs.readFileSync(path.join(old531, 'web', f))), f);
  assert.deepEqual(fs.readdirSync(path.join(old531, 'web')).sort(), fs.readdirSync(path.join(src, 'web')).filter(f => f !== 'lib_deeplib531.js' && f !== 'lib_deeplib535.js').sort());   // 5.35: and the round-2 library
  for (const f of ['tools/pf530.js', 'tools/kit530/flopset.json', 'tools/pf531.js', 'tools/kit531/flopset.json', 'tools/pf529.js', 'tools/kit529/flops.json']) assert.equal(sha(fs.readFileSync(path.join(src, f))), sha(fs.readFileSync(path.join(old531, f))), f);
});
