// EightMax 5.34 (release-5.34/plan-5.34.json):
//   the plan: G534 (the round-2 values against 164 fresh random flops at the ranges of R1), the retest of UTG Raise 2,
//            BB Call 1, the chart-check launcher; no amendment
//   refset-5.34-v1: the 164 fresh reference flops (tools/pf534.js draw), none of the 5.26 reference or of flopset-5.32-v1
//   the kit (tools/kit534c): 8 pot records at the ranges of R1, the 7 of the round-2 kit unchanged; 1,440 jobs
//   G534 and the retest (tools/pf534.js g534) on synthetic results: PASS, FAIL with the pots that lost ground, NO VERDICT
//            when a result is missing, extra or of another job; the independent Python recomputation agrees
//   "as in F1": tools/pf534.js gives the Stage A numbers of tools/pf532a.js bit for bit (EM_TEST_STAGEA532_ZIP)
//   the power statement (validation/5.34/power) and the quick trial of the chart check (validation/5.34/chart-check-quick)
//   the launcher, its lock (tools/pclock534.ps1) and the busy check (tools/pcbusy534.ps1); the validation script and
//   launcher of 5.34 (launchers/make_script534.py); B0 against 5.33 (EM_TEST_OLD533_SRC)
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), cp = require('node:child_process'), crypto = require('node:crypto');
const src = path.join(__dirname, '..'), root = path.join(src, '..'), tools = path.join(src, 'tools');
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const J = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'em534-'));
const V = path.join(root, 'validation/5.34'), KD = path.join(tools, 'kit534c'), K3D = path.join(tools, 'kit533r');
const planFile = [path.join(root, 'plan-5.34.json'), path.join(root, 'release-5.34/plan-5.34.json')].find(f => fs.existsSync(f));
const node = (args, opt = {}) => { const r = cp.spawnSync(process.execPath, args, { cwd: tools, encoding: 'utf8', maxBuffer: 1 << 28, ...opt }); assert.equal(r.status, 0, (r.stderr || '') + (r.stdout || '').slice(-2000)); return r.stdout; };
const unzip = (f) => { if (!f || !fs.existsSync(f)) return null; const d = tmp(); const r = cp.spawnSync('python3', ['-I', '-c', 'import zipfile,sys; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])', f, d]); return r.status === 0 ? d : null; };
const stageA = unzip(process.env.EM_TEST_STAGEA532_ZIP), stageASkip = !stageA && 'EM_TEST_STAGEA532_ZIP (the Stage A results zip of 5.32 from the user\'s PC) is not set';
const hasNumpy = cp.spawnSync('python3', ['-I', '-c', 'import numpy'], { encoding: 'utf8' }).status === 0;
const old533 = process.env.EM_TEST_OLD533_SRC, oldSkip = !(old533 && fs.existsSync(path.join(old533, 'tools/pf533.js'))) && 'EM_TEST_OLD533_SRC (the 5.33 source folder) is not set';
const C = require('../tools/pf534.js');
// the round-2 kit of 5.33, its runner and launcher, the 5.33 lock and busy check, and the library of pf-5.31-fs-v1 keep their bytes
const KEEP533 = { 'source/tools/kit533r/pots.json': null, 'source/tools/kit533r/flopset.json': null, 'source/tools/kit533r/times.json': null, 'source/tools/kit533r/manifest.json': null, 'source/tools/kit533r/run.ps1': null,
  'source/tools/pf533r.js': null, 'source/tools/pc533r.js': null, 'source/tools/pcbusy533.ps1': null, 'source/tools/pclock533.ps1': null, 'source/web/lib_deeplib531.js': '874dd0e881346cb17f5285f1a6162a5811537eace356fa61fb86ea7cc9987772', 'Run 5.33 round 2 on this PC.bat': null };
const keepFile = path.join(V, 'keep-5.33.json'), KEEP = fs.existsSync(keepFile) ? J(keepFile) : null;

test('5.34: the version is 5.34; the plan is in the release folder, written before measuring, with G534, the retest, the launcher and no amendment', () => {
  assert.ok(['5.34', '5.35', '5.36', '5.37', '5.38'].includes(fs.readFileSync(path.join(src, 'VERSION'), 'utf8').trim()));   // 5.35: the version is 5.35
  assert.ok(planFile, 'plan-5.34.json'); const p = J(planFile);
  assert.equal(p.release, '5.34'); assert.deepEqual(p.amendments, []); assert.ok(p.writtenBeforeMeasuring);
  assert.match(p.referenceFlops.method, /mulberry32\(5340001\)/); assert.match(p.referenceFlops.identifier, /^refset-5\.34-v1 \(NEW\)/);
  assert.match(p.part1_G534.rule, /lower bound of G is above 0/); assert.match(p.part1_G534.rule, /no pot has a gain below 0/);
  assert.match(p.part1_G534.power.simulation, /mulberry32\(5340003\)/); assert.match(p.terms.resamples, /mulberry32\(5300002\)/);
  assert.match(p.part1_G534.consequence, /only if F1 to F6 all pass AND G534 passes/);
  assert.match(p.part2_retest.consequence, /no third attempt/); assert.match(p.part2_retest.chance, /2\.5%/);
  assert.match(p.part3_launcher.file, /Run 5\.34 chart check on this PC\.bat/);
});

test('5.34: refset-5.34-v1: tools/pf534.js draws it again byte for byte; 164 distinct flops, none of the 5.26 reference or of flopset-5.32-v1; the excluded flops are 20.4% of the weight', () => {
  const r = C.drawRef(path.join(root, 'validation/5.26/benchmark/flops.json'), path.join(K3D, 'flopset.json'));
  assert.equal(JSON.stringify(r), fs.readFileSync(path.join(KD, 'refflops.json'), 'utf8'));
  const P = require('../tools/pf530.js'), ix = r.flops.map(f => P.indexOfCards(f.cards));
  assert.equal(r.flops.length, 164); assert.equal(new Set(ix).size, 164); assert.equal(r.seed, 5340001);
  const old = J(path.join(root, 'validation/5.26/benchmark/flops.json')).flops.map(f => P.indexOfCards(f.cards)), set = J(path.join(K3D, 'flopset.json')).sets.flatMap(s => s.flops.map(f => P.indexOfCards(f.cards)));
  assert.ok(!ix.some(i => old.includes(i) || set.includes(i)));
  assert.equal(r.excluded.classes, 292); assert.ok(Math.abs(r.excluded.weightShare - 0.204) < 0.001);
  // the draw is a weighted draw from the rest: keys in decreasing order, as tools/pf526.js draw
  assert.deepEqual(r.flops.map(f => f.draw), Array.from({ length: 164 }, (_, i) => i + 1));
});

test('5.34: the kit: 8 pots (the 7 of the round-2 kit, records unchanged, then UTG Raise 2, BB Call 1 at R1), flopset-5.32-v1, 1,440 jobs; tools/pf534.js kit rebuilds it byte for byte', { timeout: 600000 }, () => {
  const man = J(path.join(KD, 'manifest.json'));
  assert.deepEqual(Object.keys(man), ['pots.json', 'refflops.json', 'flopset.json', 'times.json', 'devtimes.json']);
  for (const [f, h] of Object.entries(man)) assert.equal(sha(fs.readFileSync(path.join(KD, f))), h, f);
  const K = C.loadKit(KD), K3 = require('../tools/pf533r.js').loadKit(K3D);
  assert.equal(K.pots.length, 8);
  for (let i = 0; i < 7; i++) { assert.equal(K.pots[i].part, 1); assert.equal(K.pots[i].key, K3.pots[i].key); assert.deepEqual(K.pots[i].ref, K3.pots[i].ref); assert.equal(K.pots[i].shareOfDealsR1, K3.pots[i].shareOfDealsR1); }
  const r = K.pots[7]; assert.equal(r.part, 2); assert.equal(r.key, '0:Raise 2|5:Call 1'); assert.equal(r.ref.chart, 'R1'); assert.ok(Math.abs(r.shareOfDealsR1 - 0.036) < 0.001, r.shareOfDealsR1);
  assert.equal(sha(fs.readFileSync(path.join(KD, 'flopset.json'))), sha(fs.readFileSync(path.join(K3D, 'flopset.json'))));
  assert.deepEqual(K.pots.map(p => C.potJobs(K, p).length), [164, 164, 164, 164, 164, 164, 164, 292]);
  const ids = C.potJobs(K, r); assert.deepEqual(ids.slice(0, 3).map(j => j.id.slice(0, 3)), ['S1-', 'S2-', 'R-N']);
  assert.ok(Math.abs(K.times.hoursAt6 - K.pots.reduce((a, p) => a + C.potJobs(K, p).length * K.times.pots[p.order].seconds, 0) / 6 * K.times.wallFactor / 3600) < 1e-9);
  const d = tmp();
  node(['pf534.js', 'kit', d, path.join(root, 'validation/5.33/chart'), path.join(KD, 'refflops.json'), K3D]);
  for (const f of ['pots.json', 'refflops.json', 'flopset.json', 'times.json']) assert.equal(sha(fs.readFileSync(path.join(d, f))), sha(fs.readFileSync(path.join(KD, f))), f);
});

// synthetic results for G534 and the retest: validation/5.34/check/synth534.js (also run for the evidence there)
const synth = (cc, r2, opt) => require(path.join(V, 'check/synth534.js')).synth(cc, r2, opt);
const g534 = (cc, r2, out) => { const r = cp.spawnSync(process.execPath, [path.join(tools, 'pf534.js'), 'g534', cc, r2, KD, K3D, out], { encoding: 'utf8', maxBuffer: 1 << 26 }); return { status: r.status, out: fs.existsSync(out) ? J(out) : null, text: r.stdout + r.stderr }; };

test('5.34: G534 and the retest on synthetic results: set values near the truth pass; every check of the plan passes; the independent Python recomputation agrees to 1e-9 with the same verdicts', { timeout: 900000 }, (t) => {
  const d = tmp(), cc = path.join(d, 'cc'), r2 = path.join(d, 'r2'); synth(cc, r2);
  const r = g534(cc, r2, path.join(d, 'g.json')); assert.equal(r.status, 0, r.text);
  const o = r.out; assert.equal(o.allChecksPass, true); assert.ok(o.checks.length >= 25, o.checks.length);
  assert.equal(o.part1.verdict, 'PASS'); assert.ok(o.part1.pooledGain.ci95[0] > 0); assert.deepEqual(o.part1.lostGround, []);
  assert.equal(o.part1.pots.length, 7); assert.ok(Math.abs(o.part1.pots.reduce((a, p) => a + p.weight, 0) - 1) < 1e-12);
  assert.ok(Math.abs(o.part1.pooledGain.point - o.part1.pots.reduce((a, p) => a + p.weight * p.gain.point, 0)) < 1e-15);
  for (const p of o.part1.pots) assert.ok(p.gain.point >= (p.V11.D1.point + p.V11.D2.point) / 2 - 1e-15, 'the gain with the mean is at least the mean of D1 and D2 (convexity)');
  assert.equal(o.part2.verdict, 'PASS'); assert.equal(o.part2.key, '0:Raise 2|5:Call 1');
  if (!hasNumpy) { t.diagnostic('python3 with numpy is not here: the Python recomputation is not run'); return; }
  const q = cp.spawnSync('python3', ['-I', path.join(V, 'check/g534check.py'), cc, r2, KD, K3D, path.join(V, 'power/classnames.json'), path.join(d, 'py.json'), path.join(d, 'g.json')], { encoding: 'utf8', maxBuffer: 1 << 26 });
  assert.equal(q.status, 0, q.stdout + q.stderr); const py = J(path.join(d, 'py.json'));
  assert.equal(py.allChecksPass, true); assert.ok(py.largestRelativeDifference < 1e-9, py.largestRelativeDifference);
});

test('5.34: G534 FAILS and names the pot when the set values of one pot are worse than the estimate; NO VERDICT when a result is missing, extra or of another job', { timeout: 900000 }, () => {
  const d = tmp(), cc = path.join(d, 'cc'), r2 = path.join(d, 'r2'), K = synth(cc, r2, { badPot: '4:Limp|5:Check', seed: 5341 });
  const r = g534(cc, r2, path.join(d, 'g.json')); assert.equal(r.status, 0, r.text);
  assert.equal(r.out.part1.verdict, 'FAIL'); assert.deepEqual(r.out.part1.lostGround.map(x => x.text), ['SB Limp, BB Check']); assert.ok(r.out.part1.lostGround[0].gain < 0);
  // a missing result
  const pot = K.pots[2], j = C.potJobs(K, pot)[10], f = path.join(C.potDir(cc, pot), j.id + '.json'), keep = fs.readFileSync(f);
  fs.unlinkSync(f); let x = g534(cc, r2, path.join(d, 'g2.json')); assert.equal(x.status, 1); assert.match(x.out.part1.verdict, /^NO VERDICT/);
  // an extra result
  fs.writeFileSync(f, keep); fs.writeFileSync(path.join(C.potDir(cc, pot), 'R-N999-AhKhQh.json'), keep); x = g534(cc, r2, path.join(d, 'g3.json')); assert.equal(x.status, 1); assert.match(x.out.part1.verdict, /^NO VERDICT/);
  fs.unlinkSync(path.join(C.potDir(cc, pot), 'R-N999-AhKhQh.json'));
  // a result of another job (other cards), and a value that is not finite
  const o = JSON.parse(keep); o.cards = [0, 1, 2]; fs.writeFileSync(f, JSON.stringify(o)); x = g534(cc, r2, path.join(d, 'g4.json')); assert.equal(x.status, 1); assert.match(x.out.part1.verdict, /^NO VERDICT/);
  const o2 = JSON.parse(keep); o2.num[pot.ref.oop][5] = null; fs.writeFileSync(f, JSON.stringify(o2)); x = g534(cc, r2, path.join(d, 'g5.json')); assert.equal(x.status, 1); assert.match(x.out.part1.verdict, /^NO VERDICT/);
  fs.writeFileSync(f, keep); x = g534(cc, r2, path.join(d, 'g6.json')); assert.equal(x.status, 0); assert.equal(x.out.part1.verdict, 'FAIL');
});

test('5.34: G534 FAILS on condition 2 alone: the pooled lower bound stays above 0 but one small pot (UTG Raise 2, SB Call 1.5, 1% of deals) has a gain below 0', { timeout: 900000 }, () => {
  const d = tmp(), cc = path.join(d, 'cc'), r2 = path.join(d, 'r2'); synth(cc, r2, { badPot: '0:Raise 2|4:Call 1.5', seed: 5342, bias: -1.5 });
  const r = g534(cc, r2, path.join(d, 'g.json')); assert.equal(r.status, 0, r.text);
  assert.ok(r.out.part1.pooledGain.ci95[0] > 0); assert.equal(r.out.part1.conditions.lowerBoundAbove0, true); assert.equal(r.out.part1.conditions.noPotBelow0, false);
  assert.equal(r.out.part1.verdict, 'FAIL'); assert.deepEqual(r.out.part1.lostGround.map(x => x.text), ['UTG Raise 2, SB Call 1.5']);
});

test('5.34: "as in F1": tools/pf534.js gives every number of rule F1 of tools/pf532a.js on the Stage A results bit for bit (values, D1, D2, bounds, A11)', { skip: stageASkip, timeout: 900000 }, () => {
  const A = require('../tools/pf532a.js'), P = require('../tools/pf530.js'), K = A.loadKit(path.join(tools, 'kit532a'));
  for (const pot of K.pots) {
    const dir = A.potDir(stageA, pot), want = A.f1(K, pot, dir), jobs = A.potJobs(K, pot), load = (j) => J(path.join(dir, j.id + '.json'));
    const set = (s) => { const js = jobs.filter(j => j.part === 'set' + s); return P.aggW(pot.ref, js.map(load), js.map(j => j.weight)); };
    const got = C.pairs(pot.ref, set(1), set(2), jobs.filter(j => j.part === 'ref').map(load));
    for (const k of ['e_uR', 'u1_uR', 'u2_uR']) assert.equal(got.mse[k], want.mse[k], pot.key + ' ' + k);
    assert.deepEqual(got.V11, want.V11, pot.key); assert.deepEqual(got.A11, want.A11, pot.key);
  }
});

test('5.34: the power statement (validation/5.34/power): its checks pass (Stage A and item 11 recomputed to 1e-9); 1,000 simulated references; the chance with its standard error', () => {
  const p = J(path.join(V, 'power/power534.json'));
  assert.equal(p.allChecksPass, true); assert.ok(p.checks.length >= 4);
  assert.equal(p.simulation.references, 1000); assert.equal(p.simulation.seed, 5340003); assert.equal(p.simulation.innerSeed, 5300002);
  assert.ok(p.simulation.passBoth >= 0 && p.simulation.passBoth <= Math.min(p.simulation.passLowerBoundAbove0, p.simulation.passNoPotBelow0));
  assert.ok(Math.abs(p.simulation.monteCarloStandardError - Math.sqrt(p.simulation.passBoth * (1 - p.simulation.passBoth) / 1000)) < 1e-12);
  assert.equal(p.stageA.pots.length, 7); assert.ok(p.limits.length >= 4);
});

test('5.34: the quick trial of the chart check: one flop solves again number for number; under Wine and Linux the same numbers; the report says NOT COMPLETE', { timeout: 900000 }, async () => {
  const z = unzip(path.join(V, 'chart-check-quick/EightMax-5.34-chart-check-quick-results.zip')); assert.ok(z);
  const A = require('../tools/pf532a.js'), K = C.loadKit(KD), pot = K.pots[0], jobs = C.potJobs(K, pot), j = jobs[5];
  const d = tmp(), dir = C.potDir(d, pot); fs.mkdirSync(dir, { recursive: true });
  const got = await A.solveOne(dir, j), want = J(path.join(C.potDir(z, pot), j.id + '.json'));
  for (const k of ['num', 'den', 'iterations', 'exploitabilityPctPot']) assert.deepEqual(got[k], want[k], k);
  const rep = J(path.join(z, 'chart-check-report.json')); assert.equal(rep.quick, true); assert.match(rep.status, /^NOT COMPLETE: a quick trial/);
  assert.equal(rep.pots[0].solved, 6);
  const out = C.report(z, KD, false, () => {}); assert.match(out.status, /^NOT COMPLETE: 0 of 8 pots finished/); assert.equal(out.pots[0].verdict, 'NOT FINISHED (6 of 164 solves)');
  assert.match(fs.readFileSync(path.join(V, 'chart-check-quick/wine-vs-linux.txt'), 'utf8'), /6 of 6 solves identical/);
});

test('5.34: the launcher (CRLF, kit534c\\run.ps1, the busy check before the lock, the zip to send back, the estimate as an estimate); the busy check knows the chart check; the lock file is shared', () => {
  const bat = fs.readFileSync(path.join(root, 'Run 5.34 chart check on this PC.bat'), 'latin1');
  assert.ok(bat.includes('\r\n') && !/[^\r]\n/.test(bat)); assert.ok(bat.includes('source\\tools\\kit534c\\run.ps1') && bat.includes('EightMax-5.34-chart-check-results.zip') && /ESTIMATE/.test(bat));
  const run = fs.readFileSync(path.join(KD, 'run.ps1'), 'utf8');
  assert.ok(run.indexOf("pcbusy534.ps1') -Check") > 0 && run.indexOf("pcbusy534.ps1') -Check") < run.indexOf('Enter-EightMax534Lock $Root'));
  assert.ok(run.includes('pc534c.js') && run.includes('EightMax-5.34-chart-check-results.zip') && run.includes('threadlimit-lib.ps1'));
  const busy = fs.readFileSync(path.join(tools, 'pcbusy534.ps1'), 'utf8');
  const pat = new RegExp(busy.match(/\$pat = '([^']+)'/)[1].replace(/\[\\\\\/\]/g, '[\\\\/]'));
  for (const c of ['node.exe "C:\\x\\source\\tools\\pc532t.js" w', 'powershell -File "C:\\x\\source\\tools\\kit532a\\run.ps1"', 'node pc533r.js w z', 'node "C:\\y\\source\\tools\\pc534c.js" w z', 'powershell -File "C:\\y\\source\\tools\\kit534c\\run.ps1"']) assert.ok(pat.test(c), c);
  for (const c of ['powershell -File pcbusy534.ps1 -Check', 'cmd /c "Run 5.11 to 5.34 validation.bat"', 'node pf534.js g534', 'cmd /c "Run 5.34 chart check on this PC.bat"']) assert.ok(!pat.test(c), c);
  assert.ok(busy.includes("'the chart check of 5.34'") && busy.includes('$PID') && busy.includes('exit 3'));
  const lock = fs.readFileSync(path.join(tools, 'pclock534.ps1'), 'utf8');
  assert.ok(lock.includes("'EightMax-5.32-pc.lock'") && lock.includes('[System.IO.FileShare]::None') && lock.includes('exit 3') && lock.includes('chart check of 5.34'));
  assert.ok(KEEP, 'validation/5.34/keep-5.33.json');
  for (const [f, h] of Object.entries(KEEP)) assert.equal(sha(fs.readFileSync(path.join(root, f))), h, f);
  for (const f of Object.keys(KEEP533)) assert.ok(KEEP[f], f); assert.equal(KEEP['source/web/lib_deeplib531.js'], KEEP533['source/web/lib_deeplib531.js']);
});

test('5.34: the validation script and its launcher are those make_script534.py writes; the launcher refuses to start while a long PC launcher runs (pcbusy534.ps1)', () => {
  const d = tmp();
  for (const f of ['source/tools/validate_windows533.ps1', 'Run 5.11 to 5.33 validation.bat', 'source/web/lib_deeplib531.js', ...Object.keys(KEEP || {}), ...['pots.json', 'refflops.json', 'flopset.json', 'times.json', 'devtimes.json', 'manifest.json'].map(f => 'source/tools/kit534c/' + f), 'validation/5.34/keep-5.33.json']) { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.copyFileSync(path.join(root, f), path.join(d, f)); }
  const r = cp.spawnSync('python3', [path.join(root, 'launchers/make_script534.py'), d], { encoding: 'utf8' });
  if (r.error) return;
  assert.equal(r.status, 0, r.stderr);
  for (const f of ['source/tools/validate_windows534.ps1', 'Run 5.11 to 5.34 validation.bat']) assert.equal(sha(fs.readFileSync(path.join(d, f))), sha(fs.readFileSync(path.join(root, f))), f);
  const ps = fs.readFileSync(path.join(tools, 'validate_windows534.ps1'), 'utf8');
  assert.ok(ps.includes("Run-Section '5.34'") && ps.includes("$Release = '5.34'")); assert.ok(!/[^\x00-\x7f]/.test(ps));
  const a = ps.indexOf("Run-Section '5.34' {"), b = ps.indexOf('\nRun-Section ', a + 10), sec = ps.slice(a, b > 0 ? b : undefined);
  assert.ok(!/\[string\]\(Get-Content [^\n]*?-Raw\)/.test(sec) && !/\(\$\w+\.Count \+ '/.test(sec), 'the two faults of the first hosted run of 5.33');
  const bat = fs.readFileSync(path.join(root, 'Run 5.11 to 5.34 validation.bat'), 'latin1');
  assert.ok(bat.includes('source\\tools\\validate_windows534.ps1') && bat.includes('EightMax-5.34-results.zip'));
  const i = bat.indexOf('pcbusy534.ps1" -Check'); assert.ok(i > 0 && i < bat.indexOf('for /f "tokens=1,*"') && bat.includes('if errorlevel 3 goto :em_busy'));
});

const MODELS = `process.env.EXTRA_LIBS = 'lib_deep.js'; const EM = require(process.argv[1] + '/tools/loadlib.js'), crypto = require('crypto'), out = {};
const cfgs = { '5.18 6x25': { n: 6, stack: 25, ...EM.MTT_ANTE }, '5.18 8x40': { n: 8, stack: 40, ...EM.MTT_ANTE }, 'pf-5.19-v1 8x25': { n: 8, stack: 25, ...EM.MTT_ANTE, model: 'pf-5.19-v1' },
  'pf-5.29-3w-v1 6x25': { n: 6, stack: 25, ...EM.MTT_ANTE, model: 'pf-5.29-3w-v1', first3: 0.5 },
  'cash-5.20-v1 6x100': { n: 6, stack: 100, model: 'cash-5.20-v1', rake: { rate: 0.05, cap: 3 } }, 'cash-5.28-pt-v1 8x100': { n: 8, stack: 100, model: 'cash-5.28-pt-v1', rake: { rate: 0.05, cap: 3 } } };
for (const [k, c] of Object.entries(cfgs)) { try { const m = EM.DeepTree(c); m.iterate(60); out[k] = crypto.createHash('sha256').update(m.pack()).digest('hex'); } catch (e) { out[k] = 'error: ' + e.message; } }
process.stdout.write(JSON.stringify(out));`;
test('5.34 B0 against 5.33: every chart model trains to the same bytes (60 iterations); every page source is that of 5.33; the tools 5.34 uses are unchanged', { skip: oldSkip, timeout: 600000 }, () => {
  const run = (s) => { const r = cp.spawnSync(process.execPath, ['-e', MODELS, s], { encoding: 'utf8', maxBuffer: 1 << 26 }); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout); };
  const a = run(old533), b = run(src); assert.deepEqual(b, a);
  const NEW535 = ['app.js', 'lib_deeplib535.js'];   // 5.35 changes app.js and build.js and adds the round-2 library: v535.test.js compares them with 5.34
  const web = (s) => fs.readdirSync(path.join(s, 'web')).filter(f => !NEW535.includes(f)).sort();
  assert.deepEqual(web(src), web(old533));
  for (const f of web(old533)) assert.equal(sha(fs.readFileSync(path.join(src, 'web', f))), sha(fs.readFileSync(path.join(old533, 'web', f))), f);
  for (const f of ['tools/pf519.js', 'tools/pf526.js', 'tools/pf530.js', 'tools/pf532a.js', 'tools/pf533r.js', 'tools/pc533r.js', 'tools/kit533r/pots.json']) assert.equal(sha(fs.readFileSync(path.join(src, f))), sha(fs.readFileSync(path.join(old533, f))), f);   // 5.35: build.js lists the round-2 library (v535.test.js)
});
