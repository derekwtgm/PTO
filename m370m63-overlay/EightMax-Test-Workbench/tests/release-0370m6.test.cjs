'use strict';
// 0.37.0 Milestone 6: release wiring - the release record (three executables rebuilt ON WINDOWS from the shipped sources with their CI build
// record, the others unchanged; EightMax 5.1 and the rules of the embedded engine unchanged; no solver connected), one application version
// 0.37.0 everywhere, the mouse-speed presets, the setup dialog's resume field, the launcher RUN-0370-MILESTONE6-TESTS.cmd, the runner
// (results outside the folder, diagnostic ZIP, settings refused before anything runs, parts that cannot run here NOT RUN) and the documents.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), cp = require('node:child_process'), crypto = require('node:crypto');
const ROOT = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8'), sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, f))).digest('hex');
const ENGINE_JS_M4 = 'bde720f4e15acdc97b9468abf24cea0f082f1867044dbf5e6dad2f1b959fa71a';   // src/engine.js of Milestones 4 and 5
const REBUILT = ['desktop/bin/EightMaxWorkbench.exe', 'desktop/bin/EightMaxInput.exe', 'desktop/bin/EightMaxTestTable.exe'];

test('release record: three executables rebuilt on Windows from the shipped sources (CI build record), the others identical to Milestone 5', () => {
  const r = JSON.parse(read('release-0370-m6.json')), m5 = JSON.parse(read('release-0370-m5.json')), b = JSON.parse(read('evidence/0.37.0-m6/build/m6-build.json').replace(/^﻿/, '')), ev = JSON.parse(read('evidence/build-evidence.json'));
  assert.equal(r.release, '0.37.0 Milestone 6'); assert.equal(r.applicationVersionString, '0.37.0'); assert.equal(r.windowsBinariesRebuilt, true);
  assert.deepEqual(Object.keys(r.rebuiltExecutables).sort(), [...REBUILT].sort()); assert.deepEqual([...b.shippedFromThisBuild].sort(), [...REBUILT].sort());
  assert.equal(Object.keys(r.executables).length, 7);
  // 0.37.0 Milestone 6.1 (justified expectation change): Milestone 6.1 rebuilt the same three executables on Windows (release-0370-m61.json
  // rebuiltExecutables). For those, this test checks the chain - the Milestone 6.1 rebuild replaced exactly the binary Milestone 6 shipped, and
  // that binary is the one the Milestone 6 CI build produced - and leaves the file on disk, the build evidence and the sources (which changed)
  // to tests/release-0370m61.test.cjs. Every executable without a later rebuild is still checked on disk exactly as before.
  const later = require('./release-chain.cjs').laterRebuilds('release-0370-m6.json');
  for (const [k, v] of Object.entries(r.executables)) {
    // 0.37.0 Milestone 6.3 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.3.md): a later milestone may rebuild an executable
    // that Milestone 6 did not (the capture tool, rebuilt in Milestone 6.3): its later rebuild replaced exactly the binary Milestone 6 recorded,
    // which is the Milestone 5 binary, unchanged in Milestone 6
    if (later[k] && !REBUILT.includes(k)) { assert.equal(later[k].replaces, v.sha256, k + ': the later rebuild (' + later[k].milestone + ') replaced exactly the Milestone 6 binary'); assert.equal(v.rebuiltForMilestone6, false); assert.equal(v.sha256, m5.executables[k].sha256, k + ' unchanged in Milestone 6'); continue; }
    if (later[k]) { assert.equal(later[k].replaces, v.sha256, k + ': the later rebuild (' + later[k].milestone + ') replaced exactly the Milestone 6 binary'); assert.ok(REBUILT.includes(k)); assert.equal(b.executables[k].sha256, v.sha256, k + ' was produced by the Milestone 6 Windows CI build'); assert.equal(b.executables[k].fileVersion, '0.37.0.6'); assert.equal(r.rebuiltExecutables[k].sha256, v.sha256); continue; }
    assert.equal(v.sha256, sha(k), k + ' is the recorded file'); assert.equal(v.milestone5Sha256, m5.executables[k].sha256, k);
    if (!REBUILT.includes(k)) { assert.equal(v.rebuiltForMilestone6, false); assert.equal(sha(k), m5.executables[k].sha256, k + ' unchanged since Milestone 5'); continue; }
    const rb = r.rebuiltExecutables[k], e = ev.outputs[k];
    assert.equal(v.rebuiltForMilestone6, true); assert.equal(rb.replaces, m5.executables[k].sha256, k + ' replaces the Milestone 5 binary'); assert.equal(rb.sha256, sha(k));
    assert.equal(b.executables[k].sha256, sha(k), k + ' is the binary the Windows CI build produced'); assert.equal(String(rb.ciRun), String(b.ci.runId)); assert.match(b.buildHost, /^Windows/);
    assert.equal(b.executables[k].fileVersion, '0.37.0.6', k + ' file version');
    assert.equal(e.sha256, sha(k)); assert.equal(e.crossCompiled, false); assert.match(e.compiler, /Visual C# Compiler version 4\.8/); assert.equal(e.rebuiltIn.milestone, '0.37.0-milestone-6'); assert.equal(String(e.rebuiltIn.ci.runId), String(b.ci.runId));
    assert.ok(Object.keys(e.sourceHashes).length >= 1); for (const [s, h] of Object.entries(e.sourceHashes)) { assert.equal(sha(s), h, s + ' is the source the Windows build compiled'); assert.equal(b.sourceHashes[s], h, s); }
    assert.ok(fs.readFileSync(path.join(ROOT, k)).toString('utf16le').includes('0.37.0'), k + ' carries version 0.37.0');
  }
  if (!later['desktop/bin/EightMaxInput.exe']) assert.deepEqual(Object.keys(ev.outputs['desktop/bin/EightMaxInput.exe'].sourceHashes).sort(), fs.readdirSync(path.join(ROOT, 'desktop/input')).filter((x) => x.endsWith('.cs')).map((x) => 'desktop/input/' + x).sort(), 'the driver was built from every input-driver source');
  assert.equal(b.executables['desktop/bin/EightMaxInput.exe'].versionOutput.split(' ')[1], '0.37.0-m6'); assert.match(b.executables['desktop/bin/EightMaxTestTable.exe'].versionOutput, /^EightMaxTestTable 0\.37\.0 /);
  assert.equal(r.nativeEngine.sha256, sha('native/mwcli.exe')); assert.equal(r.nativeEngine.changed, false); assert.equal(sha('native/mwcli.exe'), 'b3e675bfe2ae231e7d637de07886af6b511905d5225db96fe12ce2c3ccab2f72');
  assert.equal(r.previousMilestone.sha256, 'db524a4be0f8734bfb2ef7ebcd24e68350348f0c75d17629e990b9beb78de829'); assert.equal(r.previousMilestone.branch, 'workbench-0370-milestone-5');
});

test('the embedded rules engine is unchanged: src/engine.js differs from Milestone 5 only in its VERSION line', () => {
  const eng = read('src/engine.js'), vl = eng.match(/^const VERSION='([^']*)';$/m);
  assert.equal(vl[1], '0.37.0'); assert.equal(crypto.createHash('sha256').update(eng.replace(vl[0], "const VERSION='0.36.2-dev';")).digest('hex'), ENGINE_JS_M4);
});

test('one application version 0.37.0: engine, host, test table, input driver, scripts, diagnostics, components, documents', () => {
  const v = require('../src/engine.js').VERSION; assert.equal(v, '0.37.0');
  // 0.37.0 Milestone 6.1 (justified expectation change): the assembly / driver version of a later 0.37.0 milestone (0.37.0.7, 0.37.0-m6.1) is accepted;
  // the application version stays 0.37.0
  assert.match(read('desktop/DesktopHost.cs'), /Version="0\.37\.0", Build=/); assert.match(read('desktop/DesktopHost.cs'), /AssemblyFileVersion\("0\.37\.0\.([6-9])"\)/);
  assert.match(read('desktop/testtable/EightMaxTestTable.cs'), /EightMaxTestTable 0\.37\.0 \(controlled/); assert.match(read('desktop/input/Driver.cs'), /public const string Version = "0\.37\.0-m6(\.[1-9])?";/);
  assert.match(read('windows/Common.ps1'), /^\$WorkbenchVersion = '0\.37\.0'$/m); assert.match(read('windows/M31-Lib.ps1'), /^\$script:M31AppVersion = '0\.37\.0'$/m);
  assert.doesNotMatch(read('src/simulator-controls-ui.js'), /app: '0\.36\.2-dev'/); assert.equal(JSON.parse(read('desktop/COMPONENT-VERSIONS.json')).appVersion, v);
  assert.match(read('READ-ME-FIRST.txt'), /^EIGHTMAX TEST WORKBENCH 0\.37\.0 MILESTONE 6(\.[1-9])?\b/); assert.match(read('docs/CHANGELOG.md'), /^# 0\.37\.0 Milestone 6(\.[1-9])?\b/);
  const html = read('START.html'); assert.match(html, /VERSION='0\.37\.0'/);
  for (const m of ['hand-state.js', 'simulator-controls.js', 'simulator-controls-ui.js', 'vision-ocr.js', 'input-scheduler.js', 'execution-adapters.js', 'windows-input-driver.js', 'engine.js']) assert.ok(html.includes(read('src/' + m).replace(/<\/script/g, '<\\/script')), 'START.html embeds the current src/' + m);
});

test('solver separation: no native decision execution, no solver, no imported strategies or newer engines connected to gameplay', () => {
  const r = JSON.parse(read('release-0370-m6.json')); assert.equal(r.nativeDecisionExecution, false);
  assert.deepEqual(r.solverConnection, { simulatorUsesSolver: false, importedStrategiesConnectedToGameplay: false, newerEnginesConnected: false, nativeDecisionExecution: false, icmUsedInDecisions: false });
  for (const e of r.newerEngines) { assert.equal(e.shipped, false); assert.equal(e.connected, false); }
  for (const f of ['tools/m6-0370-tests.cjs', 'tools/state-oracle-0370m6.cjs', 'tools/profile-0370m6.cjs', 'tools/saved-tournament-0370m6.cjs', 'src/hand-state.js', 'src/vision-ocr.js', 'src/simulator-controls.js', 'src/input-scheduler.js', 'src/execution-adapters.js']) {
    // the runner names native/mwcli.exe in exactly three places: the list of files that must be present (fs.existsSync), the SHA-256
    // read that proves the embedded EightMax 5.1 unchanged and that check's failure message. They are removed before the checks below; any OTHER mention (e.g. a process
    // started with it) still fails, and no line naming it may start a process
    let s = read(f);
    if (f === 'tools/m6-0370-tests.cjs') {
      const allowed = ["crypto.createHash('sha256').update(fs.readFileSync(path.join(APP, 'native', 'mwcli.exe')))", "'native/mwcli.exe']; const miss = need.filter((f) => !fs.existsSync(", "must(h === MW51, 'native/mwcli.exe changed')"];
      for (const a of allowed) { assert.equal(s.split(a).length, 2, 'the runner reads native/mwcli.exe only as: ' + a); s = s.split(a).join('/* allowed read */'); }
      assert.ok(s.split('\n').every((l) => !/mwcli/i.test(l)), 'no other mention of mwcli in the runner');
    }
    for (const re of [/require\([^)]*(engine-registry|engine-inspector|strategy-import|strategy-validate|solver-interface|native-jobs|study-)/, /mwcli\.exe['"]\s*[,)]/i]) assert.doesNotMatch(s, re, f);
  }
  assert.doesNotMatch(read('src/vision-ocr.js'), /child_process/); assert.doesNotMatch(read('src/hand-state.js'), /child_process/);
});

test('mouse speed: Normal 1200 px/s (default and benchmark baseline), Fast 2000 px/s, Custom only within the validated limits; simulator only', () => {
  const P = require('../src/input-presets.js'), r = JSON.parse(read('release-0370-m6.json'));
  assert.equal(P.PRESETS.normal.maxSpeed, 1200); assert.equal(P.PRESETS.fast.maxSpeed, 2000); assert.equal(r.mouseSpeed.default, 'normal'); assert.equal(r.mouseSpeed.scope, 'bundled simulator test operations only');
  for (const s of [399, 2801, NaN]) assert.equal(P.validate(s, 9000).ok, false, String(s)); for (const s of [400, 1500, 2800]) assert.equal(P.validate(s, Math.round(s * 7.5)).ok, true, String(s));
  const L = require('../tools/lifecycle-acceptance-0362m2.cjs'); assert.equal(L.MOUSE.preset, 'normal'); assert.equal(L.MOUSE.maxSpeed, 1200); assert.equal(L.MOUSE.baseline, true);
});

test('setup dialog: resume a saved tournament from a file, accessible names, Cancel, a missing file is refused before anything starts (ASCII)', () => {
  const s = read('windows/Configure-Simulator.ps1'); assert.ok(/^[\x00-\x7f]*$/.test(s), 'ASCII only');
  for (const re of [/AccessibleName='Resume saved tournament file'/, /AccessibleDescription='Optional\./, /AccessibleName='Browse for a saved tournament'/, /AccessibleName='Start simulator'/, /AccessibleName='Cancel'/, /\$form\.CancelButton=\$cancel/, /return ,@\('--resume-from',\$resume\.Text\.Trim\(\)\)/, /The saved tournament file was not found: /, /\$resume\.Focus\(\)/]) assert.match(s, re);
  const d = read('tests/windows/M6-Setup-Dialog.ps1'); assert.ok(/^[\x00-\x7f]*$/.test(d)); assert.match(d, /saved-tournament-0370m6\.cjs/); assert.match(d, /CreationDate -ne \$o\.created/, 'stops only processes it started, identity checked');
  const T = require('../tools/saved-tournament-0370m6.cjs'), ST = require('../src/sim-tournament.js'), { text, info } = T.make({ format: 'tournament-8max', hands: 5, seed: 7 });
  const back = ST.TournamentSession.load(text); assert.equal(back.t.hand, info.hand); assert.ok(info.playersLeft >= 2); assert.equal(back.complete, false);
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'em-0370m6-save-')), 'saved.json');
  try { fs.writeFileSync(f, text); const r = cp.spawnSync(process.execPath, [path.join(ROOT, 'tools', 'test-table-035.cjs'), '--tables', '1', '--format', 'tournament-8max', '--resume-from', f, '--check-setup'], { encoding: 'utf8', timeout: 60000 });
    const line = (r.stdout || '').split('\n').map((l) => { try { return JSON.parse(l); } catch (e) { return null; } }).find((m) => m && m.type === 'setup-check'); assert.ok(line && line.ok, r.stdout + r.stderr); }
  finally { fs.rmSync(path.dirname(f), { recursive: true, force: true }); }
});

test('launcher RUN-0370-MILESTONE6-TESTS.cmd: CRLF, ASCII, no BOM, %~dp0, bundled Node.js, results outside the folder, every mode, mouse speed never expanded', () => {
  const b = fs.readFileSync(path.join(ROOT, 'RUN-0370-MILESTONE6-TESTS.cmd')), t = b.toString('latin1');
  assert.ok(!(b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf)); assert.ok(/^[\x00-\x7f]*$/.test(t));
  assert.equal((t.match(/\r\n/g) || []).length, (t.match(/\n/g) || []).length, 'CRLF'); assert.match(t, /^@echo off\r\n/);
  for (const l of t.split('\r\n')) { if (/^\s*if\b/i.test(l)) assert.doesNotMatch(l, /\)\s*&\s*\(/, l); if (/^rem\b/i.test(l)) assert.ok(!l.includes('%'), 'no percent sign in a comment line: ' + l); }
  for (const re of [/setlocal EnableExtensions DisableDelayedExpansion/, /set "EM_APP=%~dp0"/, /runtime\\node\\node\.exe/, /tools\\m6-0370-tests\.cjs" --mode %EM_MODE% --out "%EM_OUTROOT%"\r\n/, /LOCALAPPDATA%\\EightMax-Test-Workbench\\TestResults/, /last-0370m6-run\.txt/, /exit \/b %EM_RC%/, /if defined GITHUB_ACTIONS set "EM_INTERACTIVE="/, /choice \/c ABCDEFGHIQ/, /choice \/c NFC/, /set \/p "EIGHTMAX_MOUSE_SPEED=/]) assert.match(t, re);
  assert.doesNotMatch(t, /%EIGHTMAX_MOUSE_SPEED%/, 'the typed speed is never expanded by cmd');
  for (const [k, m] of [['A', 'startup'], ['B', 'safety'], ['C', 'state'], ['D', 'faults'], ['E', 'performance'], ['F', 'regression'], ['G', 'windows'], ['H', 'sustained'], ['I', 'all']]) assert.match(t, new RegExp('if /i "%EM_KEY%"=="' + k + '" set "EM_MODE=' + m + '"'));
  for (const f of [...t.matchAll(/"((?:tools|src|desktop|runtime|native)\\[^"]+)"/g)].map((m) => m[1].replace(/\\/g, '/'))) assert.ok(fs.existsSync(path.join(ROOT, f)), 'launcher checks for ' + f);
  const R = require('../tools/m6-0370-tests.cjs'), M5 = require('../tools/m5-0370-tests.cjs');
  for (const f of [...R.SAFETY, ...R.STATE, ...R.PERFORMANCE, ...R.RELEASE_TESTS, ...R.REGRESSION]) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
  for (const f of [...M5.TOURNAMENT, ...M5.ICM, ...M5.REGRESSION]) assert.ok(R.REGRESSION.includes(f) || [...R.SAFETY, ...R.STATE, ...R.PERFORMANCE, ...R.RELEASE_TESTS].includes(f), 'the regression keeps ' + f);
  assert.deepEqual(R.MODES.all, ['startup', 'safety', 'state', 'faults', 'performance', 'regression', 'windows']);
  assert.match(read('RUN-0370-MILESTONE5-TESTS.cmd'), /tools\\m5-0370-tests\.cjs" --mode/, 'the Milestone 5 launcher still ships');
});

const runner = (a, out, env = {}) => cp.spawnSync(process.execPath, [path.join(ROOT, 'tools', 'm6-0370-tests.cjs'), ...a, '--out', out], { encoding: 'utf8', env: { ...(({ NODE_TEST_CONTEXT, EIGHTMAX_MOUSE_SPEED, ...e }) => e)(process.env), ...env }, timeout: 900000, maxBuffer: 64 << 20 });
const lastRun = (out) => fs.readFileSync(path.join(out, 'last-0370m6-run.txt'), 'utf8').trim().split(/\r?\n/);
test('runner: startup passes and writes SUMMARY.txt, results.json and a diagnostic ZIP outside the application folder, with the mouse speed recorded', { timeout: 900000 }, () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'em-0370m6-runner-'));
  try {
    let r = runner(['--mode', 'startup'], out, { EIGHTMAX_MOUSE_SPEED: 'fast' }); assert.equal(r.status, 0, r.stdout + r.stderr);
    const [dir, zip, result] = lastRun(out); assert.equal(result, 'PASS'); const rel = path.relative(ROOT, dir); assert.ok(rel.startsWith('..') || path.isAbsolute(rel), 'outside the application folder');
    for (const f of ['SUMMARY.txt', 'results.json', 'environment.txt', 'progress.log']) assert.ok(fs.existsSync(path.join(dir, f)), f);
    const res = JSON.parse(fs.readFileSync(path.join(dir, 'results.json'), 'utf8')); assert.ok(res.parts.startup.ok); assert.ok(res.parts.startup.checks.length >= 9);
    assert.equal(res.mouseSpeed.preset, 'fast'); assert.equal(res.mouseSpeed.maxSpeed, 2000); assert.match(fs.readFileSync(path.join(dir, 'SUMMARY.txt'), 'utf8'), /Mouse speed: Fast, 2000/);
    assert.equal(fs.readFileSync(zip).readUInt32LE(0), 0x04034b50);
    for (const [env, msg] of [[{ EIGHTMAX_MOUSE_SPEED: '& calc' }, /is not normal, fast or a whole number/], [{ EIGHTMAX_MOUSE_SPEED: '5000' }, /400-2800/]]) { r = runner(['--mode', 'startup'], out, env); assert.equal(r.status, 2); assert.match(r.stderr, msg); assert.match(r.stderr, /Nothing was run/); }
  } finally { fs.rmSync(out, { recursive: true, force: true }); }
});

test('runner: the real-window parts are reported NOT RUN off Windows - never as passed', { skip: process.platform === 'win32' ? 'runs the real windows on Windows' : false }, () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'em-0370m6-runner-'));
  try {
    for (const mode of ['windows', 'sustained']) {
      const r = runner(['--mode', mode], out); assert.equal(r.status, 0, r.stdout + r.stderr); assert.match(r.stdout, /NOT RUN/);
      const res = JSON.parse(fs.readFileSync(path.join(lastRun(out)[0], 'results.json'), 'utf8')); assert.equal(res.parts[mode].notRun, true); assert.equal(res.notRun.length, 1); assert.notEqual(res.result, 'FAIL');
    }
  } finally { fs.rmSync(out, { recursive: true, force: true }); }
});

test('documents: user guide, reports, deferred tests and test-expectation changes ship with the release', () => {
  for (const f of ['docs/USER-GUIDE-0.37.0-Milestone-6.md', 'docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.md', 'docs/EightMax-0.37.0-Milestone-6-Development-Report.md', 'docs/EightMax-0.37.0-Milestone-6-Deferred-Tests.md', 'docs/EightMax-0.37.0-Milestone-6-Acceptance-Criteria.md', 'READ-ME-MILESTONE-0.37.0-M6-TESTS.txt']) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
  assert.match(read('READ-ME-MILESTONE-0.37.0-M6-TESTS.txt'), /RUN-0370-MILESTONE6-TESTS\.cmd/);
});

test('Milestone 3.1 runner: the executable identity check reads the Milestone 6 release record first, and that record matches every file on disk', () => {
  // Windows CI run 47412019320 (job startup): the runner compared the three executables Milestone 6 rebuilt with the Milestone 4.0 record
  const t = read('windows/Test-Milestone31.ps1'), m = t.match(/foreach \(\$rr in @\(([^)]*)\)\)/); assert.ok(m, 'release record list');
  // 0.37.0 Milestone 6.1 (justified expectation change): the newer Milestone 6.1 record comes first; the Milestone 6 record follows it, and an
  // executable a later milestone rebuilt is checked through the rebuild chain (the file on disk is the later record's)
  const list = m[1].split(',').map((x) => x.trim().replace(/'/g, '')); const at6 = list.indexOf('release-0370-m6.json'); assert.ok(at6 >= 0, 'the Milestone 6 record is listed');
  // 0.37.0 Milestone 6.2 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.2.md): the Milestone 6.2 record is newer still
  // 0.37.0 Milestone 6.3 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.3.md): and the Milestone 6.3 record newer again
  for (const newer of list.slice(0, at6)) assert.ok(['release-0370-m63.json', 'release-0370-m62.json', 'release-0370-m61.json'].includes(newer), 'only a later milestone record comes before it: ' + newer);
  const rel = JSON.parse(read('release-0370-m6.json')), later6 = require('./release-chain.cjs').laterRebuilds('release-0370-m6.json');
  for (const x of ['desktop/bin/EightMaxWorkbench.exe', 'desktop/bin/EightMaxInput.exe', 'desktop/bin/EightMaxTestTable.exe', 'desktop/bin/EightMaxCapture.exe', 'desktop/bin/EightMaxWgc.exe', 'native/mwcli.exe', 'runtime/node/node.exe']) {
    assert.ok(rel.executables[x], x + ' recorded');
    if (later6[x]) { assert.equal(later6[x].replaces, rel.executables[x].sha256, x + ' chain'); assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, x))).digest('hex'), JSON.parse(read(list[0])).executables[x].sha256, x + ' is the newest record\'s'); continue; }
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, x))).digest('hex'), rel.executables[x].sha256, x);
  }
});
