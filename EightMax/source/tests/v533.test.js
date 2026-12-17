// EightMax 5.33 (release-5.33/plan-5.33.json):
//   step 1  the Stage A results of 5.32 from the user's PC, filed byte for byte and recomputed (rule F6): an independent
//           Python recomputation (validation/5.33/stageA-check/f6check.py) of every F1 number from the raw num and den
//   step 2  the plan: rules F1 to F6 of plan-5.32.json word for word, no amendment
//   step 3  the chart model pf-5.31-fs-v1 (six-max 25 bb only): the corrections of the twin charts C1 and C2 and of the
//           round-1 chart R1 (tools/pf533.js), the charts, rules F2, F3 and F4, the round-2 kit (tools/pf533r.js,
//           tools/kit533r) because F4 called round 2 and its estimate was over 6 hours here
//   step 4  the decision: not shown first (F4 not decided); the library web/lib_deeplib531.js and the page's chart choice
//   step 5  the changes against the 5.18 chart (validation/5.33/chart/changes.json)
//   step 6  the Stage B proposal (validation/5.33/stageB/stageB.json)
//   the busy check (tools/pcbusy533.ps1) and the lock (tools/pclock533.ps1) of the long PC launchers; the validation
//   script and launcher of 5.33 (launchers/make_script533.py)
// EM_TEST_STAGEA532_ZIP=<EightMax-5.32-stageA-results.zip> enables the recomputation of step 1 and the rebuild of the kit.
// EM_TEST_OLD532_SRC=<the source folder of release 5.32> enables B0 against 5.32.
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), cp = require('node:child_process'), crypto = require('node:crypto');
const src = path.join(__dirname, '..'), root = path.join(src, '..'), tools = path.join(src, 'tools');
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const J = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'em533-'));
const V = path.join(root, 'validation/5.33'), CH = path.join(V, 'chart');
const planFile = [path.join(root, 'plan-5.33.json'), path.join(root, 'release-5.33/plan-5.33.json')].find(f => fs.existsSync(f));
const plan532 = [path.join(root, 'plan-5.32.json'), path.join(root, 'release-5.32/plan-5.32.json')].find(f => fs.existsSync(f));
const node = (args, opt = {}) => { const r = cp.spawnSync(process.execPath, args, { cwd: tools, encoding: 'utf8', maxBuffer: 1 << 28, ...opt }); assert.equal(r.status, 0, (r.stderr || '') + (r.stdout || '').slice(-2000)); return r.stdout; };
const unzip = (f) => { if (!f || !fs.existsSync(f)) return null; const d = tmp(); const r = cp.spawnSync('python3', ['-I', '-c', 'import zipfile,sys; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])', f, d]); return r.status === 0 ? d : null; };
const untar = (f) => { if (!f || !fs.existsSync(f)) return null; const d = tmp(), r = cp.spawnSync('tar', ['xzf', f, '-C', d]); return r.status === 0 ? d : null; };
const stageA = unzip(process.env.EM_TEST_STAGEA532_ZIP), stageASkip = !stageA && 'EM_TEST_STAGEA532_ZIP (the Stage A results zip of 5.32 from the user\'s PC) is not set';
const hasNumpy = cp.spawnSync('python3', ['-I', '-c', 'import numpy'], { encoding: 'utf8' }).status === 0;
const chartE = (() => { const d = untar(path.join(root, 'validation/5.26/benchmark/chart-states.tar.gz')); if (!d) return null; fs.copyFileSync(path.join(root, 'validation/5.26/benchmark/chart-E.json'), path.join(d, 'chart-E.json')); return d; })();
const old532 = process.env.EM_TEST_OLD532_SRC, oldSkip = !(old532 && fs.existsSync(path.join(old532, 'tools/pf532.js'))) && 'EM_TEST_OLD532_SRC (the 5.32 source folder) is not set';
const LIBS = { 'lib_deeplib.js': '310e3a3492c35c8d46b7a69c49265d07a61acbb71982bfeb3fc8def367b74383', 'lib_deeplib6.js': '3dc6519c5e289927ed4663e90149b1e7ef3ce2fc74c58b9c90bf05516dcc9e65', 'lib_deeplib519.js': '952903f3bddc2fd2ba9b79d0141f5b4894900ad3d0bc826124261fe1908fd582', 'lib_deeplib520.js': '901c30a781b2130b581a775e5b537ec2dec796545aec4d8d432c0dd0a7283cce', 'lib_deeplib528.js': '563694e62909feb2fcc67ad593382b149c4079bd2ac7d31943b64c83895fd928' };
// the 5.32 kits, runners and launchers, shipped unchanged byte for byte (the request: "Ship that kit and pf-5.32-3r-v1 unchanged")
const KEEP532 = { 'source/tools/kit532/flopset.json': '4b480a8a71b6168943f8d1f50f68863faf81720aed1a9407791b8b7a9c29db5b', 'source/tools/kit532a/flopset.json': '2163d4596d69473074c76ef35fc9eb101240682d02d97bb3f3ed95e7770355ba',
  'source/tools/kit532a/pots.json': '55b7b480d26acc3d90ce40ae055adc74f2b4b7b90c8f5824c36edf4fde56588c', 'source/tools/kit532a/run.ps1': 'b4bdeb0d9026661bfdd79bae371f1075c9cc2fc6fc8a14c0bd3266b03335db9d',
  'source/tools/kit532t/fit.json': 'a2850b5d0d6ea980f181111856d086877c3af86b2e9f2b46a004e365f7a5a671', 'source/tools/kit532t/run.ps1': '763d3e9712ceabd06063384dc79320d854006adec13b466d112d309cbe938ea6',
  'source/tools/pc532a.js': '6ea9f568d1489ab7165eceb00bd056b9c884f03a3ca958598bec2caa77d3ae18', 'source/tools/pc532t.js': '2bda06a6972f9a397f689d1c37ba87cda2e6dbde151088e5803aec7e8615559f',
  'source/tools/pclock532.ps1': '267ef325b258dd7ef24c3b4ab46cbd24aef4a92a5f47946cd3c60c21a201c352', 'source/tools/pf532t.js': 'c736fdba65c8cd8a6c13f0756119357a6a255b39ffc167e39fa74a8c96dc45ad',
  'Run 5.32 Stage A on this PC.bat': '7fe5366e08f5975e8c9c3c49dac2fbfda9aa4d09392b8e5329089216ca970bc4', 'Run 5.32 three-way test on this PC.bat': '8f2b7ec9daaaf9701663a15fe9a06a59d8ec505566f6068b5c689853e02b26e7' };

test('5.33: the version is 5.33; the plan is in the release folder with rules F1 to F6 of plan-5.32.json word for word and no amendment', () => {
  assert.ok(['5.33', '5.34', '5.35', '5.36', '5.37', '5.38'].includes(fs.readFileSync(path.join(src, 'VERSION'), 'utf8').trim()));   // 5.34: the version is 5.34
  assert.ok(planFile && plan532, 'plan-5.33.json and plan-5.32.json');
  const p = J(planFile), q = J(plan532).part2_stageA;
  assert.equal(p.release, '5.33'); assert.deepEqual(p.amendments, []); assert.ok(p.writtenBeforeMeasuring);
  for (const k of ['F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'stopRule']) assert.deepEqual(p.rulesFromPlan532[k], q[k], k);
  for (const k of ['identifier', 'correctedPots', 'twins', 'round1', 'F4_details', 'shownFirst', 'pageStatement']) assert.ok(p.chart[k] != null, 'chart.' + k);
  assert.match(p.chart.identifier, /^pf-5\.31-fs-v1 \(NEW\)/);
  assert.ok(p.validationLauncher && /NOT run while/i.test(JSON.stringify(p.validationLauncher)));
});

test('5.33 step 1: the filed Stage A report and values; F6 passed; 6 of 7 pots pass F1 and UTG Raise 2, BB Call 1 fails', () => {
  const f6 = J(path.join(V, 'stageA-check/f6check.json'));
  assert.equal(f6.allPass, true); assert.ok(f6.checks.length >= 10); assert.ok(f6.checks.every(c => c.pass));
  const want = fs.readFileSync(path.join(V, 'stageA-check/recompute-sha256.txt'), 'utf8').trim().split('\n').map(l => l.split(/\s+/));
  for (const [h, f] of want) assert.equal(sha(fs.readFileSync(path.join(V, 'stageA', f))), h, f);
  const rep = J(path.join(V, 'stageA/stageA-report.json')), pass = rep.pots.filter(p => p.verdict === 'PASS');
  assert.equal(rep.pots.length, 7); assert.equal(pass.length, 6, rep.pots.map(p => p.key + ' ' + p.verdict).join('; '));
  assert.deepEqual(rep.pots.filter(p => !pass.includes(p)).map(p => p.key), ['0:Raise 2|5:Call 1']);
});

test('5.33 step 1 (rule F6): f6check.py recomputes every F1 number from the raw num and den of every solve and gives the filed f6check.json byte for byte', { skip: stageASkip || (!hasNumpy && 'python3 with numpy is not here'), timeout: 900000 }, () => {
  const d = tmp(), r = cp.spawnSync('python3', ['-I', path.join(V, 'stageA-check/f6check.py'), stageA, path.join(tools, 'kit532a'), path.join(V, 'stageA-check/classnames.json'), path.join(d, 'f6.json')], { encoding: 'utf8', maxBuffer: 1 << 26 });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(sha(fs.readFileSync(path.join(d, 'f6.json'))), sha(fs.readFileSync(path.join(V, 'stageA-check/f6check.json'))));
});

test('5.33 step 3: tools/pf533.js gives the filed corrections of C1, C2 and R1 bit for bit (u - est, 4 decimals, 0 where a value is missing)', () => {
  const d = tmp();
  node(['pf533.js', 'tables', d, path.join(V, 'stageA/stageA-values.json'), 'kit532a', path.join(root, 'validation/5.32/item11/bench.json'), path.join(root, 'validation/5.30/item10/generality/pots.json')]);
  for (const f of ['tables.json', 'tables-C1.json', 'tables-C2.json', 'tables-R1.json', 'refs.json']) assert.equal(sha(fs.readFileSync(path.join(d, f))), sha(fs.readFileSync(path.join(CH, f))), f);
  const T = J(path.join(CH, 'tables.json'));
  assert.equal(T.pots.length, 8);
  const corrected = T.pots.filter(p => p.why && !/failed F1/.test(p.why)), kept = T.pots.filter(p => /failed F1/.test(p.why));
  assert.equal(corrected.length, 7); assert.deepEqual(kept.map(p => p.key), ['0:Raise 2|5:Call 1']);
  const P = require('../tools/pf533.js'), est = Array(169).fill(0.25); est[1] = null; const u = Array(169).fill(0.37); u[2] = null;
  const c = P.corr({ oop: 4, ip: 5, seats: { 4: { est }, 5: { est } } }, { 4: u, 5: u });
  assert.equal(c[4][0], 0.12); assert.equal(c[4][1], 0); assert.equal(c[5][2], 0); assert.equal(c[5][3], 0.12);
});

test('5.33 step 3: the charts C1, C2 and R1 solve again to the filed states byte for byte (the chart procedure of 5.26, unchanged)', { timeout: 1800000 }, () => {
  const d = tmp();
  for (const n of ['C1', 'C2', 'R1']) {
    fs.copyFileSync(path.join(CH, 'tables-' + n + '.json'), path.join(d, 'tables-' + n + '.json'));
    node(['pf533.js', 'chart', d, n]);
    assert.equal(sha(fs.readFileSync(path.join(d, 'chart-' + n + '.state'))), sha(fs.readFileSync(path.join(CH, 'chart-' + n + '.state'))), n);
    const a = J(path.join(d, 'chart-' + n + '.json')), b = J(path.join(CH, 'chart-' + n + '.json'));
    for (const k of ['iterations', 'exploitability', 'exploitabilityPacked']) assert.equal(a[k], b[k], n + ' ' + k);
  }
});

test('5.33 steps 3-4: rules F2, F3 and F4 recompute to rules.json; the decision (not shown first, F4 not decided) and the library are those filed', { skip: !chartE && 'the chart states of 5.26 are not here', timeout: 600000 }, () => {
  const d = tmp();
  for (const f of fs.readdirSync(CH)) fs.copyFileSync(path.join(CH, f), path.join(d, f));
  for (const f of ['rules.json', 'decision.json', 'changes.json']) fs.unlinkSync(path.join(d, f));
  node(['pf533.js', 'rules', d, chartE]); node(['pf533.js', 'decide', d, path.join(V, 'stageA-check/f6check.json')]);
  node(['pf533.js', 'library', path.join(d, 'lib.js'), d, 'R1']); node(['pf533.js', 'changes', d, 'R1']);
  for (const f of ['rules.json', 'decision.json', 'changes.json']) assert.equal(sha(fs.readFileSync(path.join(d, f))), sha(fs.readFileSync(path.join(CH, f))), f);
  assert.equal(sha(fs.readFileSync(path.join(d, 'lib.js'))), sha(fs.readFileSync(path.join(src, 'web/lib_deeplib531.js'))), 'web/lib_deeplib531.js');
  const R = J(path.join(CH, 'rules.json')), D = J(path.join(CH, 'decision.json'));
  assert.equal(R.F2.pass, true); assert.ok(R.F2.d.C1_C2 < Math.min(R.F2.d.C1_518, R.F2.d.C2_518));
  assert.equal(R.F3.pass, true); assert.ok(R.F3.charts.R1.exploitabilityPacked <= 0.0015);
  assert.equal(R.F4.pass, null); assert.equal(R.F4.called.length, 7);
  for (const p of R.F4.pots) assert.ok(p.m_pot > p.t_pot, p.key);
  assert.equal(D.shownFirst, false); assert.match(D.why, /^rule F4 is not decided/);
  const E2 = J(path.join(CH, 'round2-estimate.json')); assert.equal(E2.runsHere, false); assert.ok(E2.developmentMachineHours >= 6);
});

test('5.33 step 4: the library loads into the pf-5.19-v1 tree of six-max 25 bb with its recorded exploitability; it says which pots use flop solves and their share of deals', { timeout: 600000 }, () => {
  process.env.EXTRA_LIBS = 'lib_wasm.js,lib_postflop.js,lib_flops.js,lib_deep.js,lib_deeplib.js,lib_deeplib6.js';
  const EM = require('../tools/loadlib.js'); require('../web/lib_deeplib531.js');
  const L = EM.DEEP_LIB531; assert.ok(L);
  assert.equal(L.model, 'pf-5.31-fs-v1'); assert.equal(L.engineModel, 'pf-5.19-v1'); assert.deepEqual(L.depths, [25]);
  const c = L.charts[25], m = c.meta;
  assert.equal(m.first, false); assert.match(m.why, /F4/); assert.equal(m.pots.length, 8);
  const fs7 = m.pots.filter(p => p.values === 'flop solves'), kept = m.pots.filter(p => p.values === 'estimate');
  assert.equal(fs7.length, 7); assert.deepEqual(kept.map(p => p.key), ['0:Raise 2|5:Call 1']); assert.match(kept[0].why, /failed F1/);
  const share = fs7.reduce((a, p) => a + p.shareOfDeals, 0);
  assert.ok(Math.abs(share - m.shareOfDealsFlopSolves) < 1e-4, share + ' ' + m.shareOfDealsFlopSolves);
  // the page's way (web/app.js deepLib): the base configuration, the solved table, the packed chart run-length decoded
  const unrle = (s) => { let o = ''; for (let i = 0; i < s.length; i++) { if (s[i] === '.') { o += s[i + 1].repeat(L.alph.indexOf(s[i + 2]) + 4); i += 2; } else o += s[i]; } return o; };
  const R1 = J(path.join(CH, 'chart-R1.json')), t = EM.DeepTree({ ...L.base, stack: 25, solved: c.solved });
  assert.equal(unrle(c.data), R1.pack); t.load(unrle(c.data)); t.evaluate();
  assert.equal(t.exploitability(), R1.exploitabilityPacked); assert.equal(m.ex, +R1.exploitabilityPacked.toFixed(5)); assert.equal(m.it, R1.iterations);
});

test('5.33 step 4: the page sources: build.js carries the new library after lib_deeplib528; app.js offers the 5.18 chart and the 5.33 chart for six-max, the 5.18 chart first unless the library says otherwise', () => {
  const build = fs.readFileSync(path.join(tools, 'build.js'), 'utf8'); assert.ok(build.indexOf("'lib_deeplib531'") > build.indexOf("'lib_deeplib528'"));
  const app = fs.readFileSync(path.join(src, 'web/app.js'), 'utf8');
  for (const s of ['data-dp-src6', 'dp.src6', 'meta531', 'dp-531-note', 'dp-531-pointer', '5.33 flop solves${deep535(sol.lib) ? \', round 1\' : \'\'}${deep531(sol.lib).meta.first ? \'\' : \' (experimental)\'}', 'deep531Note']) assert.ok(app.includes(s), s);   // 5.35: with the round-2 chart, this chip is "round 1"
  for (const [f, h] of Object.entries(LIBS)) assert.equal(sha(fs.readFileSync(path.join(src, 'web', f))), h, f);
  assert.deepEqual(fs.readdirSync(path.join(src, 'web')).filter(f => /^lib_deeplib/.test(f) && f !== 'lib_deeplib535.js').sort(), [...Object.keys(LIBS), 'lib_deeplib531.js'].sort());   // 5.35: the round-2 library is checked by v535.test.js
});

test('5.33 step 4: the page in a browser (tools/pf_ui533.js on the built page): six-max 25 bb shows the 5.18 chart first, the 5.33 chart is selectable and states its pots', { timeout: 600000 }, (t) => {
  const page = [path.join(root, 'build/EightMax-Offline.html'), path.join(root, 'EightMax-Offline.html')].find(f => fs.existsSync(f));
  let pw = true; try { require.resolve('playwright'); } catch (e) { pw = false; }
  if (!page || !pw) { t.skip('the built page or Playwright is not here'); return; }
  // 5.35: the page has a third chart for six-max 25 bb (round 2); tools/pf_ui535.js makes the checks of pf_ui533.js for the 5.18 chart and
  // the round-1 chart with three charts on the page, and those of the round-2 chart (pf_ui533.js keeps its bytes)
  const ui = fs.existsSync(path.join(tools, 'pf_ui535.js')) && fs.existsSync(path.join(src, 'web/lib_deeplib535.js')) ? 'pf_ui535.js' : 'pf_ui533.js';
  const d = tmp(), r = cp.spawnSync(process.execPath, [path.join(tools, ui), page, path.join(d, 'ui.json'), d], { encoding: 'utf8', timeout: 500000 });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const u = J(path.join(d, 'ui.json')); assert.equal(u.failed, 0); assert.ok(u.passed >= 10);
});

test('5.33 step 3: the round-2 kit: 7 pots at the ranges of R1 (sorted by share), flopset-5.32-v1, the manifest; tools/pf533r.js kit rebuilds it byte for byte', { timeout: 600000 }, (t) => {
  const kd = path.join(tools, 'kit533r'), man = J(path.join(kd, 'manifest.json'));
  assert.deepEqual(Object.keys(man), ['pots.json', 'flopset.json', 'times.json']);
  for (const [f, h] of Object.entries(man)) assert.equal(sha(fs.readFileSync(path.join(kd, f))), h, f);
  const pots = J(path.join(kd, 'pots.json')).pots, fl = J(path.join(kd, 'flopset.json'));
  assert.equal(pots.length, 7); assert.equal(fl.method, 'flopset-5.32-v1'); assert.equal(sha(fs.readFileSync(path.join(kd, 'flopset.json'))), sha(fs.readFileSync(path.join(tools, 'kit532a/flopset.json'))));
  assert.ok(!pots.some(p => p.key === '0:Raise 2|5:Call 1'), 'the pot that failed F1 keeps the estimate');
  for (let i = 1; i < pots.length; i++) assert.ok(pots[i - 1].shareOfDealsR1 >= pots[i].shareOfDealsR1);
  const R = require('../tools/pf533r.js'), K = R.loadKit(kd); assert.equal(pots.reduce((a, p) => a + R.potJobs(K, p).length, 0), 896);
  if (stageASkip) { t.diagnostic('the rebuild needs EM_TEST_STAGEA532_ZIP'); return; }
  const d = tmp();
  node(['pf533r.js', 'kit', d, CH, path.join(tools, 'kit532/flopset.json'), stageA, path.join(root, 'validation/5.32/item11')]);
  for (const f of ['pots.json', 'flopset.json', 'times.json', 'manifest.json']) assert.equal(sha(fs.readFileSync(path.join(d, f))), sha(fs.readFileSync(path.join(kd, f))), f);
});

test('5.33 step 3: round 2: one flop of the quick trial solves again number for number; the report of the quick trial and of a partial run say NOT COMPLETE', { timeout: 900000 }, async () => {
  const z = unzip(path.join(V, 'round2-quick/EightMax-5.33-round2-quick-results.zip')); assert.ok(z);
  const R = require('../tools/pf533r.js'), A = require('../tools/pf532a.js'), K = R.loadKit(path.join(tools, 'kit533r')), pot = K.pots[0];
  const jobs = R.potJobs(K, pot), j = jobs.find(x => x.id === 'S2-0062-AsKs5s'); assert.ok(j);
  const d = tmp(), dir = R.potDir(d, pot); fs.mkdirSync(dir, { recursive: true });
  const got = await A.solveOne(dir, j), want = J(path.join(R.potDir(z, pot), j.id + '.json'));
  for (const k of ['num', 'den', 'iterations', 'exploitabilityPctPot']) assert.deepEqual(got[k], want[k], k);
  const rep = J(path.join(z, 'round2-report.json')); assert.equal(rep.quick, true); assert.match(rep.status, /^NOT COMPLETE: a quick trial/);
  const out = R.report(z, path.join(tools, 'kit533r'), false, () => {});
  assert.match(out.status, /^NOT COMPLETE: 0 of 7 pots finished/); assert.equal(out.pots[0].verdict, 'NOT FINISHED (6 of 128 solves)');
});

test('5.33: the launchers: round 2 (CRLF, the kit\'s run.ps1, the busy check, the lock, the zip to send back, the estimate as an estimate); the busy check and the lock', () => {
  const bat = fs.readFileSync(path.join(root, 'Run 5.33 round 2 on this PC.bat'), 'latin1');
  assert.ok(bat.includes('\r\n') && !/[^\r]\n/.test(bat)); assert.ok(bat.includes('source\\tools\\kit533r\\run.ps1') && bat.includes('EightMax-5.33-round2-results.zip') && /estimate/i.test(bat));
  const run = fs.readFileSync(path.join(tools, 'kit533r/run.ps1'), 'utf8');
  assert.ok(run.indexOf("pcbusy533.ps1') -Check") > 0 && run.indexOf("pcbusy533.ps1') -Check") < run.indexOf('Enter-EightMax533Lock $Root'));
  assert.ok(run.includes('pc533r.js') && run.includes('EightMax-5.33-round2-results.zip'));
  const busy = fs.readFileSync(path.join(tools, 'pcbusy533.ps1'), 'utf8');
  for (const s of ['pc532a\\.js', 'pc532t\\.js', 'pc533r\\.js', 'kit532a[\\\\/]run\\.ps1', 'kit532t[\\\\/]run\\.ps1', 'kit533r[\\\\/]run\\.ps1', 'Win32_Process', 'exit 3', '$PID']) assert.ok(busy.includes(s), s);
  const pat = new RegExp(busy.match(/\$pat = '([^']+)'/)[1].replace(/\[\\\\\/\]/g, '[\\\\/]'));
  for (const c of ['node.exe "C:\\x\\source\\tools\\pc532t.js" "C:\\x\\EightMax-5.32-threeway-run"', 'powershell -File "C:\\x\\source\\tools\\kit532a\\run.ps1"', 'node pc533r.js w z']) assert.ok(pat.test(c), c);
  for (const c of ['powershell -File pcbusy533.ps1 -Check', 'cmd /c "Run 5.11 to 5.33 validation.bat"', 'node pf533.js stageb']) assert.ok(!pat.test(c), c);
  const lock = fs.readFileSync(path.join(tools, 'pclock533.ps1'), 'utf8'), lock2 = fs.readFileSync(path.join(tools, 'pclock532.ps1'), 'utf8');
  assert.ok(lock.includes("'EightMax-5.32-pc.lock'") && lock2.includes("'EightMax-5.32-pc.lock'") && lock.includes('[System.IO.FileShare]::None') && lock.includes('exit 3'));
  for (const [f, h] of Object.entries(KEEP532)) assert.equal(sha(fs.readFileSync(path.join(root, f))), h, f);
});

test('5.33: the validation script and its launcher are those make_script533.py writes; the launcher refuses to start while a long PC launcher runs', () => {
  const d = tmp();
  for (const f of ['source/tools/validate_windows532.ps1', 'source/web/lib_deeplib531.js', 'source/tools/kit533r/pots.json', 'source/tools/kit533r/flopset.json', 'Run 5.11 to 5.32 validation.bat', ...Object.keys(KEEP532), 'source/tools/kit532a/devtimes.json', 'source/tools/kit532a/manifest.json', 'source/tools/kit532a/refflops.json', 'source/tools/kit532t/flops.json', 'source/tools/kit532t/manifest.json', 'source/tools/kit532t/pots.json', 'source/tools/pf532.js', 'source/tools/pf532a.js']) { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.copyFileSync(path.join(root, f), path.join(d, f)); }
  const r = cp.spawnSync('python3', [path.join(root, 'launchers/make_script533.py'), d], { encoding: 'utf8' });
  if (r.error) return;
  assert.equal(r.status, 0, r.stderr);
  for (const f of ['source/tools/validate_windows533.ps1', 'Run 5.11 to 5.33 validation.bat']) assert.equal(sha(fs.readFileSync(path.join(d, f))), sha(fs.readFileSync(path.join(root, f))), f);
  const ps = fs.readFileSync(path.join(tools, 'validate_windows533.ps1'), 'utf8');
  assert.ok(ps.includes("Run-Section '5.33'") && ps.includes("$Release = '5.33'") && ps.includes(sha(fs.readFileSync(path.join(src, 'web/lib_deeplib531.js')))));
  assert.equal((ps.match(/Plan '5\.33'/g) || []).length, 7);
  const bat = fs.readFileSync(path.join(root, 'Run 5.11 to 5.33 validation.bat'), 'latin1');
  assert.ok(bat.includes('source\\tools\\validate_windows533.ps1') && bat.includes('EightMax-5.33-results.zip')); assert.equal((bat.match(/plan-5\.28\.json item 5/g) || []).length, 2);
  const i = bat.indexOf('pcbusy533.ps1" -Check'); assert.ok(i > 0 && i < bat.indexOf('for /f "tokens=1,*"') && bat.includes('if errorlevel 3 goto :em_busy') && bat.includes(':em_busy\r\n'));
});

test('5.33: section "5.33" of validate_windows533.ps1 reads an output file that may be empty as a string (never null) and starts no detail text with a number (the two faults the first hosted run found)', () => {
  const ps = fs.readFileSync(path.join(tools, 'validate_windows533.ps1'), 'utf8');
  const a = ps.indexOf("Run-Section '5.33' {"); assert.ok(a > 0);
  const b = ps.indexOf('\nRun-Section ', a + 10), sec = ps.slice(a, b > 0 ? b : undefined);
  // Windows PowerShell 5.1: Get-Content -Raw of an empty file gives null, and [string] of that stays null for a method call;
  // an addition that starts with a number makes PowerShell convert the text that follows into a number
  const nullRead = /\[string\]\(Get-Content [^\n]*?-Raw\)/, numFirst = /\(\$\w+\.Count \+ '/;
  assert.ok(nullRead.test("$said2 = [string](Get-Content -LiteralPath (Join-Path $dir 'out2.txt') -Raw)") && numFirst.test("($want.Count + ' files; changed or missing: ')"));   // the checks find the two faults of the first build
  assert.ok(!nullRead.test(sec), 'a file read that may give null'); assert.ok(!numFirst.test(sec), 'a detail text that starts with a number');
  assert.equal((sec.match(/'' \+ \[System\.IO\.File\]::ReadAllText\(\(Join-Path \$dir 'out[12]\.txt'\)\)/g) || []).length, 3);
});

test('5.33 step 6: the Stage B proposal: three charts, 8 pots each, 292 solves a pot, the hours from the PC\'s Stage A seconds', () => {
  const B = J(path.join(V, 'stageB/stageB.json'));
  assert.deepEqual(B.charts.map(c => c.chart), ['6-max 40 bb', '8-max 25 bb', '8-max 40 bb']);
  for (const c of B.charts) {
    assert.equal(c.pots.length, 8); assert.equal(c.solves, 8 * 292);
    assert.ok(c.chartE.exploitability < 0.0005, c.chart);
    const h = c.pots.reduce((a, p) => a + 292 * p.pcSecondsEstimate, 0) / 6 * B.pcStageA.wallFactor / 3600;
    assert.ok(Math.abs(h - c.pcHoursEstimate) < 1e-9 && c.pcHoursRange[0] <= h && h <= c.pcHoursRange[1], c.chart);
  }
});

test('5.33 step 5: the changes against 5.18: first-in rows for every position, BB against each open, SB against the BB, 15 classes, each move compared with the twin difference', () => {
  const C = J(path.join(CH, 'changes.json'));
  assert.equal(C.chart, 'R1'); assert.equal(C.topClasses.length, 15);
  assert.ok(C.rows.length > 20);
  for (const r of [...C.rows, ...C.topClasses]) { assert.ok(Number.isFinite(r.chart518) && Number.isFinite(r.chart) && Number.isFinite(r.twin)); assert.ok(Math.abs(r.move - (r.chart - r.chart518)) < 1e-9); assert.equal(r.largerThanTwin, Math.abs(r.move) > r.twin); }
  for (const n of ['first in: UTG', 'first in: HJ', 'first in: CO', 'first in: BTN', 'first in: SB']) assert.ok(C.rows.some(r => r.node === n), n);
});

const MODELS = `process.env.EXTRA_LIBS = 'lib_deep.js'; const EM = require(process.argv[1] + '/tools/loadlib.js'), crypto = require('crypto'), out = {};
const cfgs = { '5.18 6x25': { n: 6, stack: 25, ...EM.MTT_ANTE }, '5.18 8x40': { n: 8, stack: 40, ...EM.MTT_ANTE }, 'pf-5.19-v1 8x25': { n: 8, stack: 25, ...EM.MTT_ANTE, model: 'pf-5.19-v1' },
  'pf-5.29-3w-v1 6x25': { n: 6, stack: 25, ...EM.MTT_ANTE, model: 'pf-5.29-3w-v1', first3: 0.5 },
  'cash-5.20-v1 6x100': { n: 6, stack: 100, model: 'cash-5.20-v1', rake: { rate: 0.05, cap: 3 } }, 'cash-5.20-v1 straddle': { n: 6, stack: 100, model: 'cash-5.20-v1', straddle: true, rake: { rate: 0.05, cap: 3 } },
  'cash-5.28-pt-v1 8x100': { n: 8, stack: 100, model: 'cash-5.28-pt-v1', rake: { rate: 0.05, cap: 3 } }, 'icm 6x15': { n: 6, stack: 15, ...EM.MTT_ANTE, icm: { payouts: [50, 30, 20] } } };
for (const [k, c] of Object.entries(cfgs)) { try { const m = EM.DeepTree(c); m.iterate(60); out[k] = crypto.createHash('sha256').update(m.pack()).digest('hex'); } catch (e) { out[k] = 'error: ' + e.message; } }
process.stdout.write(JSON.stringify(out));`;
test('5.33 B0 against 5.32 (rule F5): every chart model trains to the same bytes (60 iterations); every page source but app.js is that of 5.32; the only new one is the library', { skip: oldSkip, timeout: 600000 }, () => {
  const run = (s) => { const r = cp.spawnSync(process.execPath, ['-e', MODELS, s], { encoding: 'utf8', maxBuffer: 1 << 26 }); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout); };
  const a = run(old532), b = run(src); assert.deepEqual(b, a);
  for (const [k, v] of Object.entries(b)) assert.ok(!v.startsWith('error'), k + ': ' + v);
  for (const f of fs.readdirSync(path.join(old532, 'web')).filter(f => f !== 'app.js')) assert.equal(sha(fs.readFileSync(path.join(src, 'web', f))), sha(fs.readFileSync(path.join(old532, 'web', f))), f);
  assert.deepEqual(fs.readdirSync(path.join(src, 'web')).filter(f => !fs.existsSync(path.join(old532, 'web', f)) && f !== 'lib_deeplib535.js'), ['lib_deeplib531.js']);   // 5.35 adds the round-2 library: v535.test.js compares with 5.34
  for (const f of ['tools/pf519.js', 'tools/pf526.js', 'tools/pf530.js', 'tools/pf532a.js', 'tools/kit532a/pots.json', 'tools/kit532t/fit.json']) assert.equal(sha(fs.readFileSync(path.join(src, f))), sha(fs.readFileSync(path.join(old532, f))), f);
});
