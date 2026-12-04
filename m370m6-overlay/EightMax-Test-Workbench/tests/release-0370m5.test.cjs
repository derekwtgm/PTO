'use strict';
// 0.37.0 Milestone 5: release wiring - the release record (no executable rebuilt, EightMax 5.1 and the rules engine unchanged, no solver
// connected, ICM analysis only), solver separation of the new modules, the Milestone 5 modules embedded in START.html, the launcher
// RUN-0370-MILESTONE5-TESTS.cmd (the Windows launcher rules of the earlier milestones), the runner (results outside the folder, diagnostic
// ZIP, parts that cannot run here reported NOT RUN, never passed) and the documents.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), cp = require('node:child_process'), crypto = require('node:crypto');
const ROOT = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8'), sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, f))).digest('hex');
// src/engine.js of Milestone 4 (EightMax-Test-Workbench-0.37.0-Milestone-4.zip): Milestone 5 does not change the rules engine
const ENGINE_JS_M4 = 'bde720f4e15acdc97b9468abf24cea0f082f1867044dbf5e6dad2f1b959fa71a';
const NEW = ['src/tournament-structure.js', 'src/icm.js', 'src/tournament-ui.js'];

test('release record: no executable rebuilt (identical to Milestone 4), 5.1 and the rules engine unchanged, no solver connected, ICM analysis only', () => {
  const r = JSON.parse(read('release-0370-m5.json')), m4 = JSON.parse(read('release-0370-m4.json'));
  assert.equal(r.release, '0.37.0 Milestone 5'); assert.equal(r.windowsBinariesRebuilt, false); assert.equal(r.applicationVersionString, '0.36.2-dev');
  assert.equal(Object.keys(r.executables).length, 7);
  // 0.37.0 Milestone 6 (justified expectation change): Milestone 6 rebuilt three executables on Windows (release-0370-m6.json
  // rebuiltExecutables, with the CI build run). For those, the rebuild must replace exactly the binary Milestone 5 shipped and the file on
  // disk is checked by tests/release-0370m6.test.cjs; every other executable must still be the Milestone 5 binary.
  const later = require('./release-chain.cjs').laterRebuilds('release-0370-m5.json');
  for (const [k, v] of Object.entries(r.executables)) {
    assert.equal(v.sha256, m4.executables[k].sha256, k); assert.equal(v.sha256, v.milestone40Sha256, k); assert.equal(v.rebuiltForMilestone5, false);
    if (later[k]) { assert.equal(later[k].replaces, v.sha256, k + ': the later rebuild (' + later[k].milestone + ') replaced the Milestone 5 binary'); continue; }
    assert.equal(v.sha256, sha(k), k);
  }
  assert.equal(r.nativeEngine.sha256, sha('native/mwcli.exe')); assert.equal(r.nativeEngine.changed, false); assert.equal(r.nativeDecisionExecution, false);
  // 0.37.0 Milestone 6: the rules engine is unchanged; only its VERSION line moved to the new application version. With the Milestone 4
  // VERSION line put back, the file must be byte-identical to Milestone 4 (so no rule changed).
  const eng = fs.readFileSync(path.join(ROOT, 'src/engine.js'), 'utf8'), vl = eng.match(/^const VERSION='[^']*';$/m);
  assert.ok(vl, 'one VERSION line'); assert.equal(crypto.createHash('sha256').update(eng.replace(vl[0], "const VERSION='0.36.2-dev';")).digest('hex'), ENGINE_JS_M4, 'src/engine.js rules unchanged since Milestone 4');
  assert.equal(r.previousMilestone.sha256, '5f962acb1f82810a4a4163491e9435a616f3c374b87b6c0453b285489624ab5d'); assert.equal(r.previousMilestone.branch, 'workbench-0370-milestone-4');
  assert.deepEqual(r.solverConnection, { simulatorUsesSolver: false, importedStrategiesConnectedToGameplay: false, newerEnginesConnected: false, nativeDecisionExecution: false, icmUsedInDecisions: false });
  assert.equal(r.icm.analyticalOnly, true); assert.equal(r.icm.connectedToGameplay, false);
  for (const e of r.newerEngines) { assert.equal(e.shipped, false); assert.equal(e.connected, false); }
  for (const f of [...r.newModules, ...r.newTools, ...r.changedModules, ...r.newData]) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
  assert.deepEqual(r.newModules, NEW);
});

test('solver separation: the Milestone 5 modules use no solver, engine register, strategy import or native engine; ICM stays out of gameplay', () => {
  for (const f of [...NEW, 'tools/tournament-campaign-0370m5.cjs', 'tools/tournament-session-windows-0370m5.cjs']) {
    const s = read(f);
    for (const re of [/require\([^)]*(engine-registry|engine-inspector|strategy-import|strategy-validate|solver-interface|native-jobs|study-)/, /mwcli/i]) assert.doesNotMatch(s, re, f);
    if (f.startsWith('src/')) assert.doesNotMatch(s, /child_process/, f + ' starts no process');
  }
  const R = require('../tools/m5-0370-tests.cjs');
  for (const f of R.GAMEPLAY_MODULES) assert.doesNotMatch(read(f), /require\([^)]*icm|WorkbenchICM/, f + ' does not use the ICM calculator');
  for (const f of ['src/hand-state.js', 'src/simulator-controls.js', 'src/fixture-dealer.js']) assert.doesNotMatch(read(f), /payoffModel\s*===\s*'icm'/, f);
});

test('START.html embeds the current Milestone 5 sources in order; the build lists them; the default tournament is unchanged', () => {
  const html = read('START.html'), dash = read('dashboard.html'), build = read('tools/build.py');
  for (const m of ['tournament-structure.js', 'sim-tournament.js', 'icm.js', 'tournament-ui.js', 'sim-audit.js', 'hand-ledger.js', 'hand-state.js', 'simulator-controls.js', 'game-format.js', 'engine-compat.js']) {
    assert.ok(html.includes(read('src/' + m).replace(/<\/script/g, '<\\/script')), 'START.html embeds the current src/' + m); assert.ok(build.includes("'" + m + "'"), 'build.py lists ' + m);
  }
  assert.ok(dash.indexOf('src/tournament-structure.js') < dash.indexOf('src/sim-tournament.js'));
  assert.ok(dash.indexOf('src/game-format-ui.js') < dash.indexOf('src/icm.js') && dash.indexOf('src/icm.js') < dash.indexOf('src/tournament-ui.js'));
  for (const id of ['ts-nav', 'ts-panel']) assert.ok(html.includes('id="' + id + '"'), id);
  const ST = require('../src/sim-tournament.js');
  for (const f of ST.SIMULATOR_FORMATS) { const s = ST.setupFromOptions({ format: f }).setup; assert.deepEqual([s.blinds.sb, s.blinds.bb, s.blinds.ante], [50, 100, 10]); assert.equal(s.structure.progression, 'fixed'); assert.equal(s.structure.anteType, 'individual'); }
});

test('launcher RUN-0370-MILESTONE5-TESTS.cmd: CRLF, ASCII, no BOM, %~dp0, bundled Node.js, results outside the folder, every mode, exit codes', () => {
  const b = fs.readFileSync(path.join(ROOT, 'RUN-0370-MILESTONE5-TESTS.cmd')), t = b.toString('latin1');
  assert.ok(!(b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf)); assert.ok(/^[\x00-\x7f]*$/.test(t));
  assert.equal((t.match(/\r\n/g) || []).length, (t.match(/\n/g) || []).length, 'CRLF'); assert.match(t, /^@echo off\r\n/);
  for (const l of t.split('\r\n')) { if (/^\s*if\b/i.test(l)) assert.doesNotMatch(l, /\)\s*&\s*\(/, l); if (/^rem\b/i.test(l)) assert.ok(!l.includes('%'), 'no percent sign in a comment line: ' + l); }
  for (const re of [/setlocal EnableExtensions DisableDelayedExpansion/, /set "EM_APP=%~dp0"/, /runtime\\node\\node\.exe/, /tools\\m5-0370-tests\.cjs" --mode %EM_MODE% --out "%EM_OUTROOT%"/, /LOCALAPPDATA%\\EightMax-Test-Workbench\\TestResults/, /last-0370m5-run\.txt/, /exit \/b %EM_RC%/, /if defined GITHUB_ACTIONS set "EM_INTERACTIVE="/, /choice \/c ABCDEFGQ/]) assert.match(t, re);
  for (const [k, m] of [['A', 'startup'], ['B', 'tournament'], ['C', 'icm'], ['D', 'campaign'], ['E', 'regression'], ['F', 'windows'], ['G', 'all']]) assert.match(t, new RegExp('if /i "%EM_KEY%"=="' + k + '" set "EM_MODE=' + m + '"'));
  for (const f of [...t.matchAll(/"((?:tools|src|desktop|runtime|native)\\[^"]+)"/g)].map((m) => m[1].replace(/\\/g, '/'))) assert.ok(fs.existsSync(path.join(ROOT, f)), 'launcher checks for ' + f);
  const R = require('../tools/m5-0370-tests.cjs'), M4 = require('../tools/m4-0370-tests.cjs');
  for (const f of [...R.TOURNAMENT, ...R.ICM, ...R.CAMPAIGN_TEST, ...R.REGRESSION]) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
  for (const f of [...M4.ENGINE, ...M4.STRATEGY, ...M4.INTERFACE, ...M4.REGRESSION]) assert.ok(R.REGRESSION.includes(f), 'the regression keeps ' + f);
  assert.deepEqual(R.MODES.all, ['startup', 'tournament', 'icm', 'campaign', 'regression', 'windows']);
  assert.match(read('RUN-0370-MILESTONE4-TESTS.cmd'), /tools\\m4-0370-tests\.cjs" --mode/, 'the Milestone 4 launcher still ships unchanged');
});

const runner = (a, out) => cp.spawnSync(process.execPath, [path.join(ROOT, 'tools', 'm5-0370-tests.cjs'), ...a, '--out', out], { encoding: 'utf8', env: (({ NODE_TEST_CONTEXT, ...e }) => e)(process.env), timeout: 900000, maxBuffer: 64 << 20 });
const lastRun = (out) => fs.readFileSync(path.join(out, 'last-0370m5-run.txt'), 'utf8').trim().split(/\r?\n/);
test('runner: startup, icm and a short campaign pass and write SUMMARY.txt, results.json and a diagnostic ZIP outside the application folder', { timeout: 900000 }, () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'em-0370m5-runner-'));
  try {
    let r = runner(['--mode', 'startup'], out); assert.equal(r.status, 0, r.stdout + r.stderr);
    const [dir, zip, result] = lastRun(out); assert.equal(result, 'PASS'); const rel = path.relative(ROOT, dir); assert.ok(rel.startsWith('..') || path.isAbsolute(rel), 'outside the application folder');
    for (const f of ['SUMMARY.txt', 'results.json', 'environment.txt', 'progress.log']) assert.ok(fs.existsSync(path.join(dir, f)), f);
    const res = JSON.parse(fs.readFileSync(path.join(dir, 'results.json'), 'utf8')); assert.ok(res.parts.startup.ok); assert.ok(res.parts.startup.checks.length >= 8);
    assert.ok(res.parts.startup.checks.some((c) => /ICM is analysis only/.test(c.name) && c.ok));
    assert.equal(fs.readFileSync(zip).readUInt32LE(0), 0x04034b50);
    r = runner(['--mode', 'icm'], out); assert.equal(r.status, 0, r.stdout + r.stderr); assert.equal(lastRun(out)[2], 'PASS');
    r = runner(['--mode', 'campaign', '--per-format', '12'], out); assert.equal(r.status, 0, r.stdout + r.stderr); assert.equal(lastRun(out)[2], 'PASS');
    const c = JSON.parse(fs.readFileSync(path.join(lastRun(out)[0], 'results.json'), 'utf8')).parts.campaign;
    for (const f of ['tournament-6max', 'tournament-8max']) { assert.equal(c.formats[f].complete, 12); assert.equal(c.formats[f].auditProblems, 0); }
  } finally { fs.rmSync(out, { recursive: true, force: true }); }
});

test('runner: the windows part is reported NOT RUN off Windows - never as passed', { skip: process.platform === 'win32' ? 'runs the real windows on Windows' : false }, () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'em-0370m5-runner-'));
  try {
    const r = runner(['--mode', 'windows'], out); assert.equal(r.status, 0, r.stdout + r.stderr); assert.match(r.stdout, /NOT RUN: needs Windows/);
    const res = JSON.parse(fs.readFileSync(path.join(lastRun(out)[0], 'results.json'), 'utf8')); assert.equal(res.parts.windows.notRun, true); assert.deepEqual(res.notRun, ['windows: needs Windows (real simulator windows)']);
    assert.match(fs.readFileSync(path.join(lastRun(out)[0], 'SUMMARY.txt'), 'utf8'), /Simulator windows: NOT RUN/);
  } finally { fs.rmSync(out, { recursive: true, force: true }); }
});

test('the real-window session tool reports NOT RUN off Windows and never a pass', { skip: process.platform === 'win32' ? 'runs for real on Windows' : false }, () => {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'em-0370m5-sess-')), 'r.json');
  try {
    const r = cp.spawnSync(process.execPath, [path.join(ROOT, 'tools', 'tournament-session-windows-0370m5.cjs'), '--out', out], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout + r.stderr); const rep = JSON.parse(fs.readFileSync(out, 'utf8')); assert.equal(rep.result, 'NOT RUN'); assert.equal(rep.checks.length, 0);
  } finally { fs.rmSync(path.dirname(out), { recursive: true, force: true }); }
});

test('documents: tournament rules, ICM validation, user guide, deferred tests and test-expectation changes ship with the release', () => {
  for (const f of ['docs/TOURNAMENT-RULES-0.37.0-M5.md', 'docs/USER-GUIDE-0.37.0-Milestone-5.md', 'docs/TEST-EXPECTATION-CHANGES-0.37.0-M5.md', 'docs/EightMax-0.37.0-Milestone-5-ICM-Validation.md', 'docs/EightMax-0.37.0-Milestone-5-Development-Report.md', 'docs/EightMax-0.37.0-Milestone-5-Deferred-Tests.md', 'READ-ME-MILESTONE-0.37.0-M5-TESTS.txt']) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
  const rules = read('docs/TOURNAMENT-RULES-0.37.0-M5.md'); for (const re of [/big-blind ante/i, /simultaneous elimination/i, /odd chip/i, /break/i]) assert.match(rules, re);
  assert.match(read('READ-ME-FIRST.txt'), /0\.37\.0 Milestone 5/i);
});

test('the Milestone 3.1 runner never stops a Windows system process or a process of another Windows session (CI run 47354159804)', () => {
  // Descendants are found by parent process id and Windows reuses ids: a new session's csrss / winlogon / dwm were once stopped at cleanup.
  const lib = read('windows/M31-Lib.ps1');
  const names = /\$script:M31SystemProcessNames = @\(([^)]*)\)/.exec(lib); assert.ok(names, 'the list of Windows system processes exists');
  for (const n of ['smss', 'csrss', 'wininit', 'winlogon', 'services', 'lsass', 'svchost', 'dwm', 'fontdrvhost', 'explorer']) assert.ok(names[1].includes("'" + n + "'"), n);
  const sess = lib.slice(lib.indexOf('function Get-M31SessionPids'), lib.indexOf('function Test-M31SessionOwned'));
  assert.match(sess, /M31SystemProcessNames -contains/, 'session processes leave out system processes'); assert.match(sess, /SessionId -ne \$mySession/, 'and processes of other Windows sessions');
  const stop = lib.slice(lib.indexOf('function Stop-M31SessionProcesses'), lib.indexOf('function Start-M31Process'));
  // 0.37.0 Milestone 6: every stop goes through Stop-M31OwnedProcess, which skips system processes and other sessions again and also
  // requires the recorded start time (identity) - the Milestone 5 protection is kept and strengthened
  assert.match(stop, /Stop-M31OwnedProcess \$i/, 'the stop step goes through the single verified stop');
  const owned = lib.slice(lib.indexOf('function Stop-M31OwnedProcess'), lib.indexOf('function Stop-M31ProcessTree'));
  assert.match(owned, /Test-M31OwnedIdentity/); assert.match(owned, /M31SystemProcessNames -contains[^;]*\{ \$p\.Dispose\(\); return \$null \}/, 'and skips system processes again'); assert.match(owned, /SessionId -ne \$mine/, 'and other Windows sessions');
});
