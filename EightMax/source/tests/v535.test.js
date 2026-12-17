// EightMax 5.35 (release-5.35/plan-5.35.json): rule F4 of plan-5.33.json decided.
//   the plan: written before measuring, no amendment; the preconditions P1 to P4 (P1 and P2 with the round-2 zip,
//            EM_TEST_ROUND2_ZIP; P3 and P4 here)
//   R2: tables-R2.json from the round-2 values; the chart solved again here by tools/pf533.js chart, unchanged, gives
//            chart-R2.state byte for byte and chart-R2.json byte for byte but its seconds; rules.json (F2, F3, F4) again
//            byte for byte; the distances recomputed in Python; the decision (F1 to F6 and G534) byte for byte
//   the library web/lib_deeplib535.js (pf-5.31-fs-v1-r2) written again byte for byte; it loads into the pf-5.19-v1 tree with
//            the recorded exploitability; its chart is chart-R2.json's; lib_deeplib531.js keeps its bytes
//   the page: three charts for six-max 25 bb (tools/pf_ui535.js in Chromium when Playwright is there)
//   the reported changes (R2 beside 5.18, R2 beside R1) again byte for byte
//   the validation script and launcher (launchers/make_script535.py); B0 against 5.34 (EM_TEST_OLD534_SRC)
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), cp = require('node:child_process'), crypto = require('node:crypto');
const src = path.join(__dirname, '..'), root = path.join(src, '..'), tools = path.join(src, 'tools');
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const J = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'em535-'));
const V = path.join(root, 'validation/5.35'), CH = path.join(V, 'chart'), C33 = path.join(root, 'validation/5.33/chart'), K3D = path.join(tools, 'kit533r');
const planFile = [path.join(root, 'plan-5.35.json'), path.join(root, 'release-5.35/plan-5.35.json')].find(f => fs.existsSync(f));
const node = (args, opt = {}) => { const r = cp.spawnSync(process.execPath, args, { cwd: tools, encoding: 'utf8', maxBuffer: 1 << 28, ...opt }); assert.equal(r.status, 0, (r.stderr || '') + (r.stdout || '').slice(-3000)); return r.stdout; };
const py = (args) => cp.spawnSync('python3', ['-I', ...args], { encoding: 'utf8', maxBuffer: 1 << 26 });
const hasNumpy = py(['-c', 'import numpy']).status === 0;
const untar = (f) => { if (!f || !fs.existsSync(f)) return null; const d = tmp(), r = cp.spawnSync('tar', ['xzf', f, '-C', d]); return r.status === 0 ? d : null; };
// chart E of 5.26 (its state is in chart-states.tar.gz, delivered beside the archive), as the tests of 5.33 read it
const EDIR = (() => { const d = untar(path.join(root, 'validation/5.26/benchmark/chart-states.tar.gz')); if (!d) return null; fs.copyFileSync(path.join(root, 'validation/5.26/benchmark/chart-E.json'), path.join(d, 'chart-E.json')); return d; })();
const eSkip = !EDIR && 'the chart states of 5.26 (validation/5.26/benchmark/chart-states.tar.gz, beside the archive) are not here';
const zip = process.env.EM_TEST_ROUND2_ZIP, zipSkip = !(zip && fs.existsSync(zip)) && 'EM_TEST_ROUND2_ZIP (EightMax-5.33-round2-results.zip from the user\'s PC) is not set';
const old534 = process.env.EM_TEST_OLD534_SRC, oldSkip = !(old534 && fs.existsSync(path.join(old534, 'tools/pf534.js'))) && 'EM_TEST_OLD534_SRC (the 5.34 source folder) is not set';
const LIB531 = '874dd0e881346cb17f5285f1a6162a5811537eace356fa61fb86ea7cc9987772';
// a folder with the charts of 5.33 (C1, C2, R1, chart E's records) and the R2 files of 5.35
function assemble(withR2 = true) {
  const d = tmp();
  for (const f of fs.readdirSync(C33)) fs.copyFileSync(path.join(C33, f), path.join(d, f));
  if (withR2) for (const f of ['tables-R2.json', 'chart-R2.json']) fs.copyFileSync(path.join(CH, f), path.join(d, f));   // rules reads R2 packed (chart-R2.json); chart-R2.state is delivered beside the archive
  return d;
}

test('5.35: the version is 5.35; the plan is in the release folder, written before measuring, with F4, F3, the shown-first rule with G534, the new identifier, and no amendment', () => {
  assert.ok(['5.35', '5.36', '5.37', '5.38'].includes(fs.readFileSync(path.join(src, 'VERSION'), 'utf8').trim()));   // 5.36: the version is 5.36
  assert.ok(planFile, 'plan-5.35.json'); const p = J(planFile);
  assert.equal(p.release, '5.35'); assert.deepEqual(p.amendments, []); assert.ok(p.writtenBeforeMeasuring);
  assert.match(p.step2_R2.F4, /d\(R2, R1\) < d\(C1, C2\)/); assert.match(p.step2_R2.F3, /0\.0015/);
  assert.match(p.step2_R2.solve, /chart-R2\.state must be byte for byte the same/); assert.match(p.step2_R2.solve, /seconds/); assert.match(p.step2_R2.solve, /NO VERDICT/);
  assert.match(p.step3_shownFirst.rule, /G534 passes/); assert.match(p.step3_shownFirst.ifAnyFails, /no round 3/i);
  assert.match(p.step4_library.file, /pf-5\.31-fs-v1-r2/); assert.match(p.step4_library.file, /lib_deeplib531\.js keeps its bytes/);
  for (const k of ['P1', 'P2', 'P3', 'P4']) assert.ok(p.step1_preconditions.checks.some(c => c.startsWith(k + ':')), k);
});

test('5.35 step 1: the preconditions as recorded: P1, P3 and P4 (tools/pf535.js pre) and P2 (Python) all pass; P3 and P4 again here', { timeout: 900000 }, () => {
  const pre = J(path.join(CH, 'pre.json')), p2 = J(path.join(CH, 'p2.json'));
  assert.ok(pre.allPass); assert.equal(pre.round2Zip, require('../tools/pf535.js').ROUND2_ZIP_SHA); assert.equal(pre.checks.length, 5);
  assert.ok(p2.allPass); assert.equal(p2.zipSha256, pre.round2Zip); assert.ok(p2.largestRelativeDifferenceU <= 1e-12); assert.equal(p2.classValues, 7 * 2 * 169);
  assert.equal(sha(fs.readFileSync(path.join(V, 'inputs/round2-values.json'))), pre.round2ValuesSha256);
  // P3: the kit records are references() on the R1 state; P4: tools/pf533.js rules on a copy of the 5.33 folder gives its rules.json
  process.env.EXTRA_LIBS = process.env.EXTRA_LIBS || 'lib_wasm.js,lib_postflop.js,lib_flops.js,lib_deep.js,lib_deeplib.js,lib_deeplib6.js';
  const P19 = require('../tools/pf519.js'), P26 = require('../tools/pf526.js'), K = require('../tools/pf533r.js').loadKit(K3D);
  const refs = P19.references(P26.loadChart(C33, 'R1').m, K.pots.map(p => ({ key: p.key, text: p.text })));
  for (const p of K.pots) assert.equal(JSON.stringify(p.ref), JSON.stringify({ ...refs[p.key], text: p.text, chart: 'R1' }), p.key);
  assert.deepEqual(K.pots.map(p => p.key).sort(), J(path.join(C33, 'rules.json')).F4.called.slice().sort());
  if (!EDIR) return;   // P4 needs chart E of 5.26 (beside the archive)
  const d = assemble(false); fs.rmSync(path.join(d, 'rules.json'));
  node(['-e', 'require("./pf533.js").rules(process.argv[1], process.argv[2])', d, EDIR]);
  assert.equal(sha(fs.readFileSync(path.join(d, 'rules.json'))), sha(fs.readFileSync(path.join(C33, 'rules.json'))));
});

test('5.35 step 1: P1 and P2 again from the round-2 zip: the filed zip; tools/pf533r.js report writes its values again; Python recomputes the corrections', { skip: zipSkip || eSkip, timeout: 900000 }, () => {
  const d = tmp(), out = path.join(d, 'pre.json');
  node(['pf535.js', 'pre', out, zip, K3D, C33, EDIR]);
  const a = J(out), b = J(path.join(CH, 'pre.json'));
  assert.deepEqual(a.checks.map(c => [c.check, c.pass]), b.checks.map(c => [c.check, c.pass])); assert.ok(a.allPass);
  if (hasNumpy) { const r = py([path.join(V, 'check/p2check.py'), zip, K3D, path.join(d, 'p2.json')]); assert.equal(r.status, 0, r.stdout + r.stderr); const p2 = J(path.join(d, 'p2.json')), q = J(path.join(CH, 'p2.json')); assert.deepEqual(p2.checks, q.checks); }
  const z = cp.spawnSync('python3', ['-I', '-c', 'import zipfile,sys; sys.stdout.buffer.write(zipfile.ZipFile(sys.argv[1]).read("round2-values.json"))', zip], { maxBuffer: 1 << 26 });
  assert.equal(z.status, 0); assert.equal(sha(z.stdout), sha(fs.readFileSync(path.join(V, 'inputs/round2-values.json'))));
});

test('5.35 step 2: tables-R2.json is the corrections of the round-2 values for the 7 pots of R1, written again byte for byte', { timeout: 300000 }, () => {
  const d = tmp();
  node(['pf535.js', 'tables', d, path.join(V, 'inputs/round2-values.json'), C33, K3D]);
  assert.equal(sha(fs.readFileSync(path.join(d, 'tables-R2.json'))), sha(fs.readFileSync(path.join(CH, 'tables-R2.json'))));
  assert.equal(sha(fs.readFileSync(path.join(d, 'tables-R2-sizes.json'))), sha(fs.readFileSync(path.join(CH, 'tables-R2-sizes.json'))));
  const T = J(path.join(CH, 'tables-R2.json')), T1 = J(path.join(C33, 'tables-R1.json'));
  assert.deepEqual(Object.keys(T), Object.keys(T1));
  for (const k of Object.keys(T)) { assert.deepEqual(Object.keys(T[k]), Object.keys(T1[k])); for (const s of Object.keys(T[k])) { assert.equal(T[k][s].length, 169); assert.ok(T[k][s].every(x => Number.isFinite(x) && Math.round(x * 1e4) / 1e4 === x)); } }
  assert.notDeepEqual(T, T1);
});

test('5.35 step 2: R2 solved again here (tools/pf533.js chart, unchanged) is the recorded chart: the state byte for byte, chart-R2.json byte for byte but its seconds; the two solves of the release were the same', { timeout: 900000 }, () => {
  const d = tmp(); fs.copyFileSync(path.join(CH, 'tables-R2.json'), path.join(d, 'tables-R2.json'));
  node(['pf533.js', 'chart', d, 'R2']);
  const rec = J(path.join(CH, 'same.json')); assert.ok(rec.same && rec.stateSame && rec.jsonSameButSeconds);
  assert.equal(sha(fs.readFileSync(path.join(d, 'chart-R2.state'))), rec.stateSha256);   // the state of the release (delivered beside the archive: the 100 MiB limit), by its recorded SHA-256
  const strip = (f) => fs.readFileSync(f, 'utf8').replace(/"seconds":[-+0-9.eE]+,/, ''); assert.equal(strip(path.join(d, 'chart-R2.json')), strip(path.join(CH, 'chart-R2.json')));
  if (fs.existsSync(path.join(CH, 'chart-R2.state'))) { const o = path.join(tmp(), 'same.json'); node(['pf535.js', 'same', d, CH, o]); const s = J(o); assert.ok(s.stateSame && s.jsonSameButSeconds && s.same); assert.equal(s.stateSha256, rec.stateSha256); }
  const c = J(path.join(CH, 'chart-R2.json')); assert.equal(c.name, 'R2'); assert.equal(c.n, 6); assert.equal(c.stack, 25); assert.deepEqual(c.solved, J(path.join(CH, 'tables-R2.json')));
});

test('5.35 step 2: rules F2, F3 and F4 (tools/pf533.js rules, unchanged) again byte for byte; the distances recomputed in Python agree exactly; the decision (F1 to F6 and G534) again byte for byte', { skip: eSkip, timeout: 900000 }, () => {
  const d = assemble(); fs.rmSync(path.join(d, 'rules.json'));
  node(['-e', 'require("./pf533.js").rules(process.argv[1], process.argv[2])', d, EDIR]);
  assert.equal(sha(fs.readFileSync(path.join(d, 'rules.json'))), sha(fs.readFileSync(path.join(CH, 'rules.json'))));
  const R = J(path.join(CH, 'rules.json'));
  assert.equal(typeof R.F4.pass, 'boolean'); assert.equal(R.F4.pass, R.F4.d_R2_R1 < R.F2.d.C1_C2); assert.equal(R.F2.d.C1_C2, J(path.join(C33, 'rules.json')).F2.d.C1_C2);
  assert.equal(R.F3.pass, R.F3.charts.R1.exploitabilityPacked <= 0.0015 && R.F3.charts.R2.exploitabilityPacked <= 0.0015);
  const r = py([path.join(V, 'check/dcheck.py'), path.join(CH, 'rules.json'), path.join(d, 'dcheck.json')]);
  if (!r.error) { assert.equal(r.status, 0, r.stdout + r.stderr); assert.deepEqual(J(path.join(d, 'dcheck.json')), J(path.join(CH, 'dcheck.json'))); }
  fs.copyFileSync(path.join(CH, 'rules.json'), path.join(d, 'rules.json'));
  node(['pf535.js', 'decide', d, path.join(C33, 'decision.json'), path.join(V, 'inputs/g534.json'), path.join(CH, 'pre.json'), path.join(CH, 'p2.json'), path.join(CH, 'same.json')]);
  assert.equal(sha(fs.readFileSync(path.join(d, 'decision.json'))), sha(fs.readFileSync(path.join(CH, 'decision.json'))));
  const D = J(path.join(CH, 'decision.json')), G = J(path.join(V, 'inputs/g534.json'));
  assert.equal(D.G534, G.part1.verdict === 'PASS'); assert.equal(D.shownFirst, R.F2.pass && R.F3.pass && R.F4.pass === true && D.F6 === true && D.G534 && D.preconditions.P1_P3_P4 && D.preconditions.P2 && D.preconditions.twoSolvesSame);
  assert.equal(sha(fs.readFileSync(path.join(V, 'inputs/g534.json'))), 'c0e438a3a9e72cfc61a19a576a291cb0653770aa1ad6e3485db75e414c33cf55');   // release-5.34/pc-results/chart-check-check/g534-js.json, as filed
});

test('5.35 step 4: the library web/lib_deeplib535.js (pf-5.31-fs-v1-r2) is written again byte for byte; it loads into the pf-5.19-v1 tree of six-max 25 bb with the recorded exploitability; its chart is chart-R2.json\'s; lib_deeplib531.js keeps its bytes', { timeout: 900000 }, () => {
  const d = assemble(); for (const f of ['rules.json', 'decision.json']) fs.copyFileSync(path.join(CH, f), path.join(d, f));
  const out = path.join(d, 'lib.js'); node(['pf535.js', 'library', out, d]);
  assert.equal(sha(fs.readFileSync(out)), sha(fs.readFileSync(path.join(src, 'web/lib_deeplib535.js'))));
  assert.equal(sha(fs.readFileSync(path.join(src, 'web/lib_deeplib531.js'))), LIB531);
  process.env.EXTRA_LIBS = 'lib_wasm.js,lib_postflop.js,lib_flops.js,lib_deep.js,lib_deeplib.js,lib_deeplib6.js';
  const EM = require('../tools/loadlib.js'); require('../web/lib_deeplib535.js');
  const L = EM.DEEP_LIB535, c = L.charts[25], m = c.meta, D = J(path.join(CH, 'decision.json')), j = J(path.join(CH, 'chart-R2.json'));
  assert.equal(L.model, 'pf-5.31-fs-v1-r2'); assert.equal(L.engineModel, 'pf-5.19-v1'); assert.deepEqual(L.depths, [25]); assert.equal(L.base.n, 6); assert.equal(L.base.maxIn, 3); assert.equal(L.base.cold, false);
  assert.equal(m.chart, 'R2'); assert.equal(m.round, 2); assert.equal(m.first, D.shownFirst); assert.equal(m.why, D.why); assert.equal(m.rules.G534, D.G534); assert.equal(m.rules.F4, D.F4);
  const fs7 = m.pots.filter(p => p.values === 'flop solves'), kept = m.pots.filter(p => p.values === 'estimate');
  assert.equal(m.pots.length, 8); assert.equal(fs7.length, 7); assert.deepEqual(kept.map(p => p.key), ['0:Raise 2|5:Call 1']); assert.match(kept[0].why, /retest in 5\.34/);
  assert.deepEqual(c.solved, j.solved); assert.equal(m.it, j.iterations); assert.equal(m.ex, +j.exploitabilityPacked.toFixed(5));
  const un = (A, s) => { let o = ''; for (let i = 0; i < s.length; i++) { if (s[i] === '.') { o += s[i + 1].repeat(A.indexOf(s[i + 2]) + 4); i += 2; } else o += s[i]; } return o; };
  const data = un(L.alph, c.data); assert.equal(data, j.pack);
  const t = EM.DeepTree({ ...L.base, stack: 25, solved: c.solved }); t.load(data); t.evaluate(); assert.equal(+t.exploitability().toFixed(5), m.ex);
  assert.equal(L.alph, EM.DEEP_LIB6.alph);
});

test('5.35 step 4: the page sources: build.js carries the round-2 library after lib_deeplib531; app.js offers three charts for six-max 25 bb, the default from the libraries, a remembered choice of 518, 531 or 535 kept', () => {
  const build = fs.readFileSync(path.join(tools, 'build.js'), 'utf8'); assert.ok(build.includes("'lib_deeplib531','lib_deeplib535',"));
  const app = fs.readFileSync(path.join(src, 'web/app.js'), 'utf8');
  for (const s of ['const DL535 = EM.DEEP_LIB535 || null;', "ok = ['518', ...(c6 ? ['531'] : []), ...(c6r2 ? ['535'] : [])]", "c6r2 && c6r2.meta.first ? '535' : c6 && c6.meta.first ? '531' : '518'", 'data-dp-src6="535"', '5.35 flop solves, round 2', 'deep535Note', 'dp-535-note', 'dp-535-pointer', 'dp-531-round', 'meta535']) assert.ok(app.includes(s), s);
  assert.deepEqual(fs.readdirSync(path.join(src, 'web')).filter(f => /^lib_deeplib/.test(f)).sort(), ['lib_deeplib.js', 'lib_deeplib519.js', 'lib_deeplib520.js', 'lib_deeplib528.js', 'lib_deeplib531.js', 'lib_deeplib535.js', 'lib_deeplib6.js']);
});

test('5.35 step 4: the page in a browser (tools/pf_ui535.js on the built page): three charts for six-max 25 bb, the one shown first as decided, each states what it is; the round-2 chart decoded from the page is chart-R2.json\'s', { timeout: 900000 }, (t) => {
  const page = [path.join(root, 'build/EightMax-Offline.html'), path.join(root, 'EightMax-Offline.html')].find(f => fs.existsSync(f));
  let pw = true; try { require.resolve('playwright'); } catch (e) { pw = false; }
  if (!page || !pw) { t.skip('the built page or Playwright is not here; validation/5.35/ui535.json holds the run made at release'); return; }
  const d = tmp(), r = cp.spawnSync(process.execPath, [path.join(tools, 'pf_ui535.js'), page, path.join(d, 'ui.json'), d, path.join(CH, 'chart-R2.json')], { encoding: 'utf8', timeout: 800000 });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const u = J(path.join(d, 'ui.json')); assert.equal(u.failed, 0); assert.ok(u.passed >= 15);
  const rec = J(path.join(V, 'ui535.json')); assert.equal(rec.failed, 0); assert.deepEqual(u.checks.map(c => c.name), rec.checks.map(c => c.name));
});

test('5.35 step 5 (reported): R2 beside 5.18 (tools/pf533.js changes, unchanged) and R2 beside R1 (tools/pf535.js vsr1) again byte for byte', { timeout: 900000 }, () => {
  const d = assemble(); for (const f of ['rules.json', 'decision.json']) fs.copyFileSync(path.join(CH, f), path.join(d, f));
  node(['pf533.js', 'changes', d, 'R2']); node(['pf535.js', 'vsr1', d]);
  for (const f of ['changes.json', 'changes-R2-R1.json']) assert.equal(sha(fs.readFileSync(path.join(d, f))), sha(fs.readFileSync(path.join(CH, f))), f);
  const c = J(path.join(CH, 'changes-R2-R1.json')); assert.equal(c.d_R2_R1, J(path.join(CH, 'rules.json')).F4.d_R2_R1);
});

test('5.35: the validation script and its launcher are those make_script535.py writes; the launcher runs the busy check of 5.34 first; the kept files keep their bytes', () => {
  const KEEP = J(path.join(V, 'keep-5.34.json'));
  for (const [f, h] of Object.entries(KEEP)) assert.equal(sha(fs.readFileSync(path.join(root, f))), h, f);
  assert.equal(KEEP['source/web/lib_deeplib531.js'], LIB531);
  for (const f of ['source/tools/kit534c/manifest.json', 'source/tools/kit533r/manifest.json', 'source/tools/pcbusy534.ps1', 'Run 5.34 chart check on this PC.bat', 'Run 5.33 round 2 on this PC.bat']) assert.ok(KEEP[f], f);
  const d = tmp();
  for (const f of ['source/tools/validate_windows534.ps1', 'Run 5.11 to 5.34 validation.bat', 'source/web/lib_deeplib535.js', ...Object.keys(KEEP), 'validation/5.35/keep-5.34.json', 'validation/5.35/ui535.json', ...['decision.json', 'same.json', 'chart-R2.json'].map(f => 'validation/5.35/chart/' + f)]) { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.copyFileSync(path.join(root, f), path.join(d, f)); }
  const r = cp.spawnSync('python3', [path.join(root, 'launchers/make_script535.py'), d], { encoding: 'utf8' });
  if (r.error) return;
  assert.equal(r.status, 0, r.stderr);
  for (const f of ['source/tools/validate_windows535.ps1', 'Run 5.11 to 5.35 validation.bat']) assert.equal(sha(fs.readFileSync(path.join(d, f))), sha(fs.readFileSync(path.join(root, f))), f);
  const ps = fs.readFileSync(path.join(tools, 'validate_windows535.ps1'), 'utf8');
  assert.ok(ps.includes("Run-Section '5.35'") && ps.includes("$Release = '5.35'")); assert.ok(!/[^\x00-\x7f]/.test(ps));
  const a = ps.indexOf("Run-Section '5.35' {"), b = ps.indexOf('\nRun-Section ', a + 10), sec = ps.slice(a, b > 0 ? b : undefined);
  assert.ok(!/\[string\]\(Get-Content [^\n]*?-Raw\)/.test(sec) && !/\(\$\w+\.Count \+ '/.test(sec), 'the two faults of the first hosted run of 5.33');
  assert.ok(sec.includes(sha(fs.readFileSync(path.join(src, 'web/lib_deeplib535.js')))));
  assert.equal((ps.match(/lib_deeplib535\.js' -and \(Get-FileHash/g) || []).length, 4);   // sections 5.30 to 5.33 accept the round-2 library
  const bat = fs.readFileSync(path.join(root, 'Run 5.11 to 5.35 validation.bat'), 'latin1');
  assert.ok(bat.includes('source\\tools\\validate_windows535.ps1') && bat.includes('EightMax-5.35-results.zip') && bat.includes('-Who "The validation of 5.11 to 5.35"'));
  const i = bat.indexOf('pcbusy534.ps1" -Check'); assert.ok(i > 0 && i < bat.indexOf('for /f "tokens=1,*"') && bat.includes('if errorlevel 3 goto :em_busy'));
});

const MODELS = `process.env.EXTRA_LIBS = 'lib_deep.js,lib_deeplib.js,lib_deeplib6.js'; const EM = require(process.argv[1] + '/tools/loadlib.js'), crypto = require('crypto'), out = {};
const cfgs = { '5.18 6x25': { ...EM.DEEP_LIB6.base, stack: 25 }, '5.18 8x40': { ...EM.DEEP_LIB.base, stack: 40 }, 'pf-5.19-v1 6x25': { ...EM.DEEP_LIB6.base, stack: 25, model: 'pf-5.19-v1', maxIn: 3, cold: false },
  'pf-5.29-3w-v1 6x25': { ...EM.DEEP_LIB6.base, stack: 25, model: 'pf-5.29-3w-v1', first3: 0.5 }, 'cash-5.20-v1 6x100': { n: 6, stack: 100, model: 'cash-5.20-v1', rake: { rate: 0.05, cap: 3, growth: 2.4 } },
  'cash-5.28-pt-v1 8x100': { n: 8, stack: 100, model: 'cash-5.28-pt-v1', rake: { rate: 0.05, cap: 3 } }, 'icm 6x15': { n: 6, stack: 15, ...EM.MTT_ANTE, icm: { payouts: [50, 30, 20] } } };
for (const [k, c] of Object.entries(cfgs)) { try { const m = EM.DeepTree(c); m.iterate(60); out[k] = crypto.createHash('sha256').update(m.pack()).digest('hex'); } catch (e) { out[k] = 'error: ' + e.message; } }
process.stdout.write(JSON.stringify(out));`;
test('5.35 B0 against 5.34 (rule F5): every chart model trains to the same bytes (60 iterations); every page source but app.js is that of 5.34, the only new one the round-2 library; the tools 5.35 uses are unchanged', { skip: oldSkip, timeout: 600000 }, () => {
  const run = (s) => { const r = cp.spawnSync(process.execPath, ['-e', MODELS, s], { encoding: 'utf8', maxBuffer: 1 << 26 }); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout); };
  const a = run(old534), b = run(src); assert.deepEqual(b, a);
  for (const [k, v] of Object.entries(b)) assert.ok(!v.startsWith('error'), k + ': ' + v);
  for (const f of fs.readdirSync(path.join(old534, 'web')).filter(f => f !== 'app.js')) assert.equal(sha(fs.readFileSync(path.join(src, 'web', f))), sha(fs.readFileSync(path.join(old534, 'web', f))), f);
  assert.deepEqual(fs.readdirSync(path.join(src, 'web')).filter(f => !fs.existsSync(path.join(old534, 'web', f))), ['lib_deeplib535.js']);
  for (const f of ['tools/pf519.js', 'tools/pf526.js', 'tools/pf530.js', 'tools/pf533.js', 'tools/pf533r.js', 'tools/pf534.js', 'tools/pf_ui533.js', 'tools/pcbusy534.ps1', 'tools/kit533r/pots.json', 'tools/kit534c/manifest.json']) assert.equal(sha(fs.readFileSync(path.join(src, f))), sha(fs.readFileSync(path.join(old534, f))), f);
  const bo = fs.readFileSync(path.join(old534, 'tools/build.js'), 'utf8'), bn = fs.readFileSync(path.join(src, 'tools/build.js'), 'utf8');
  assert.equal(bn, bo.replace("'lib_deeplib531',", "'lib_deeplib531','lib_deeplib535',"));
});
