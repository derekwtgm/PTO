'use strict';
// 0.37.0 Milestone 4: release wiring - the release record (no executable rebuilt, EightMax 5.1 unchanged, 5.24 / 5.25 inspected but not
// shipped or connected, decision execution disabled), the Milestone 4 modules embedded in START.html, the launcher
// RUN-0370-MILESTONE4-TESTS.cmd (the Windows launcher rules of Milestones 3.1-4.0 / 0.37.0 M1-M3), the runner (results outside the folder,
// diagnostic ZIP, parts that cannot run here reported NOT RUN, never passed) and the documents.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), cp = require('node:child_process');
const ROOT = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('release record: no executable rebuilt (identical to Milestone 4.0 and 0.37.0 M3), 5.1 unchanged, newer engines inspected, not shipped or connected', () => {
  const r = JSON.parse(read('release-0370-m4.json')), m3 = JSON.parse(read('release-0370-m3.json'));
  assert.equal(r.release, '0.37.0 Milestone 4'); assert.equal(r.windowsBinariesRebuilt, false); assert.equal(r.applicationVersionString, '0.36.2-dev');
  assert.equal(Object.keys(r.executables).length, 7);
  for (const [k, v] of Object.entries(r.executables)) { assert.equal(v.sha256, v.milestone40Sha256, k); assert.equal(v.sha256, m3.executables[k].sha256, k); assert.equal(v.rebuiltForMilestone4, false); }
  assert.equal(r.nativeEngine.sha256, 'b3e675bfe2ae231e7d637de07886af6b511905d5225db96fe12ce2c3ccab2f72'); assert.equal(r.nativeEngine.changed, false); assert.equal(r.nativeDecisionExecution, false);
  assert.deepEqual(r.newerEngines.map((e) => e.version), ['5.25', '5.24']);
  for (const e of r.newerEngines) { assert.equal(e.shipped, false); assert.equal(e.connected, false); assert.equal(e.nativeDecisionExecution, false); const p = JSON.parse(read(e.profile)); assert.equal(p.engine.version, e.version); assert.equal(p.engine.builds[0].build, e.build); }
  assert.equal(r.previousMilestone.sha256, '2624134513b9f77c11b65841d50b3cabaf800efc617bd76e3e140a1c6ebeae2a'); assert.equal(r.previousMilestone.branch, 'workbench-0370-milestone-3');
  assert.deepEqual(r.solverConnection, { simulatorUsesSolver: false, importedStrategiesConnectedToGameplay: false, newerEnginesConnected: false, nativeDecisionExecution: false });
  assert.equal(r.solverInterface.activated, false); assert.equal(r.solverInterface.version, require('../src/solver-interface.js').VERSION);
  for (const f of [...r.newModules, ...r.changedModules, ...r.newData]) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
});

test('START.html embeds the current Milestone 4 sources and the engine profiles, after game-format-ui.js; the build lists them', () => {
  const html = read('START.html'), dash = read('dashboard.html'), build = read('tools/build.py');
  for (const m of ['engine-compat.js', 'engine-inspector.js', 'engine-registry.js', 'strategy-import.js', 'strategy-validate.js', 'solver-interface.js', 'engine-management-ui.js', 'game-format.js']) {
    assert.ok(html.includes(read('src/' + m).replace(/<\/script/g, '<\\/script')), 'START.html embeds the current src/' + m); assert.ok(build.includes("'" + m + "'"), 'build.py lists ' + m);
  }
  for (const f of fs.readdirSync(path.join(ROOT, 'engine-profiles'))) assert.ok(html.includes(JSON.parse(read('engine-profiles/' + f)).profileId), f + ' embedded');
  assert.ok(dash.indexOf('src/game-format-ui.js') < dash.indexOf('<!--ENGINE_PROFILES-->') && dash.indexOf('<!--ENGINE_PROFILES-->') < dash.indexOf('src/engine-compat.js'));
  assert.ok(dash.indexOf('id="em-panel"') < dash.indexOf('id="diagnostics-panel"'));
});

test('launcher RUN-0370-MILESTONE4-TESTS.cmd: CRLF, ASCII, no BOM, %~dp0, bundled Node.js, results outside the folder, every mode, exit codes', () => {
  const b = fs.readFileSync(path.join(ROOT, 'RUN-0370-MILESTONE4-TESTS.cmd')), t = b.toString('latin1');
  assert.ok(!(b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf)); assert.ok(/^[\x00-\x7f]*$/.test(t));
  assert.equal((t.match(/\r\n/g) || []).length, (t.match(/\n/g) || []).length, 'CRLF'); assert.match(t, /^@echo off\r\n/);
  for (const l of t.split('\r\n')) { if (/^\s*if\b/i.test(l)) assert.doesNotMatch(l, /\)\s*&\s*\(/, l); if (/^rem\b/i.test(l)) assert.ok(!l.includes('%'), 'no percent sign in a comment line: ' + l); }
  for (const re of [/setlocal EnableExtensions DisableDelayedExpansion/, /set "EM_APP=%~dp0"/, /runtime\\node\\node\.exe/, /tools\\m4-0370-tests\.cjs" --mode %EM_MODE% --out "%EM_OUTROOT%"/, /--engine-dir "%EM_ENGDIR%"/, /EightMax-Test-Workbench\\TestResults/, /choice \/c ABCDEFGQ/, /endlocal & exit \/b %EM_RC%/, /if defined EM_INTERACTIVE pause/, /This file was started from inside the ZIP/, /if not defined EM_INTERACTIVE set "EM_KEY=G"/, /last-0370m4-run\.txt/, /set "EM_ENGDIR=%~3"/]) assert.match(t, re, String(re));
  for (const [k, m] of [['A', 'startup'], ['B', 'engine'], ['C', 'strategy'], ['D', 'interface'], ['E', 'regression'], ['F', 'folder'], ['G', 'all']]) assert.match(t, new RegExp('if /i "%EM_KEY%"=="' + k + '" set "EM_MODE=' + m + '"'));
  for (const f of [...t.matchAll(/"((?:tools|src|desktop|runtime|native)\\[^"]+)"/g)].map((m) => m[1].replace(/\\/g, '/'))) assert.ok(fs.existsSync(path.join(ROOT, f)), 'launcher checks for ' + f);
  const R = require('../tools/m4-0370-tests.cjs'); for (const f of [...R.ENGINE, ...R.STRATEGY, ...R.INTERFACE, ...R.REGRESSION]) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
  const M3 = require('../tools/m3-0370-tests.cjs'); for (const f of [...M3.CASH, ...M3.WORKBENCH, ...M3.REGRESSION]) assert.ok(R.REGRESSION.includes(f), 'the regression keeps ' + f);
  assert.deepEqual(R.MODES.all, ['startup', 'engine', 'strategy', 'interface', 'regression', 'folder', 'windows']);
  assert.match(read('RUN-0370-MILESTONE3-TESTS.cmd'), /tools\\m3-0370-tests\.cjs" --mode/, 'the Milestone 3 launcher still ships unchanged');
});

const runner = (a, out) => cp.spawnSync(process.execPath, [path.join(ROOT, 'tools', 'm4-0370-tests.cjs'), ...a, '--out', out], { encoding: 'utf8', env: (({ NODE_TEST_CONTEXT, EIGHTMAX_525_DIR, ...e }) => e)(process.env), maxBuffer: 32 << 20 });
const lastRun = (out) => fs.readFileSync(path.join(out, 'last-0370m4-run.txt'), 'utf8').trim().split(/\r?\n/);
test('runner: startup and interface modes pass and write SUMMARY.txt, results.json and a diagnostic ZIP outside the application folder', { timeout: 600000 }, () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'em-0370m4-runner-'));
  try {
    let r = runner(['--mode', 'startup'], out); assert.equal(r.status, 0, r.stdout + r.stderr);
    const [dir, zip, result] = lastRun(out); assert.equal(result, 'PASS'); const rel = path.relative(ROOT, dir); assert.ok(rel.startsWith('..') || path.isAbsolute(rel), 'outside the application folder');
    for (const f of ['SUMMARY.txt', 'results.json', 'environment.txt', 'progress.log', 'inspection-embedded-5.1.json']) assert.ok(fs.existsSync(path.join(dir, f)), f);
    const res = JSON.parse(fs.readFileSync(path.join(dir, 'results.json'), 'utf8')); assert.ok(res.parts.startup.ok); assert.ok(res.parts.startup.checks.length >= 7);
    assert.ok(res.parts.startup.checks.some((c) => /no engine registered/.test(c.name) && c.ok));
    assert.equal(fs.readFileSync(zip).readUInt32LE(0), 0x04034b50);
    r = runner(['--mode', 'interface'], out); assert.equal(r.status, 0, r.stdout + r.stderr); assert.equal(lastRun(out)[2], 'PASS');
  } finally { fs.rmSync(out, { recursive: true, force: true }); }
});

test('runner: the folder part is NOT RUN without a folder, inspects a given folder read-only, and a rejected folder fails', { timeout: 600000 }, () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'em-0370m4-runner-'));
  try {
    let r = runner(['--mode', 'folder'], out); assert.equal(r.status, 0, r.stdout + r.stderr); assert.match(r.stdout, /NOT RUN: no engine folder given/);
    let res = JSON.parse(fs.readFileSync(path.join(lastRun(out)[0], 'results.json'), 'utf8')); assert.equal(res.parts.folder.notRun, true); assert.match(fs.readFileSync(path.join(lastRun(out)[0], 'SUMMARY.txt'), 'utf8'), /Engine folder inspection: NOT RUN/);
    r = runner(['--mode', 'folder', '--engine-dir', path.join(ROOT, 'native')], out); assert.equal(r.status, 0, r.stdout + r.stderr);
    res = JSON.parse(fs.readFileSync(path.join(lastRun(out)[0], 'results.json'), 'utf8')); assert.equal(res.parts.folder.version, '5.1'); assert.equal(res.parts.folder.ok, true);
    const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'em-0370m4-empty-')); fs.writeFileSync(path.join(empty, 'readme.txt'), 'not an engine');
    r = runner(['--mode', 'folder', '--engine-dir', empty], out); assert.equal(r.status, 1, r.stdout + r.stderr); fs.rmSync(empty, { recursive: true, force: true });
  } finally { fs.rmSync(out, { recursive: true, force: true }); }
});

test('runner: the windows part is reported NOT RUN off Windows - never as passed', { skip: process.platform === 'win32' ? 'runs the real windows on Windows' : false }, () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'em-0370m4-runner-'));
  try {
    const r = runner(['--mode', 'windows'], out); assert.equal(r.status, 0, r.stdout + r.stderr); assert.match(r.stdout, /NOT RUN: needs Windows/);
    const res = JSON.parse(fs.readFileSync(path.join(lastRun(out)[0], 'results.json'), 'utf8')); assert.equal(res.parts.windows.notRun, true); assert.deepEqual(res.notRun, ['windows: needs Windows (real simulator windows)']);
  } finally { fs.rmSync(out, { recursive: true, force: true }); }
});

test('documents ship with the release: user guide, adapter interface, import formats, solver interface, test instructions, changelog', () => {
  for (const f of ['docs/USER-GUIDE-0.37.0-Milestone-4.md', 'docs/ENGINE-ADAPTER-INTERFACE-0.37.0-M4.md', 'docs/STRATEGY-IMPORT-FORMATS-0.37.0-M4.md', 'docs/SOLVER-INTERFACE-0.37.0-M4.md', 'READ-ME-MILESTONE-0.37.0-M4-TESTS.txt', 'examples/engine-fixtures/README.md']) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
  // 0.37.0 Milestone 5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M5.md): READ-ME-FIRST.txt now opens with Milestone 5
  // 0.37.0 Milestone 6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.md): READ-ME-FIRST.txt now opens with Milestone 6
  assert.match(read('READ-ME-FIRST.txt'), /^EIGHTMAX TEST WORKBENCH 0\.37\.0 MILESTONE [456]/); assert.match(read('docs/CHANGELOG.md'), /^# 0\.37\.0 Milestone 4/m);   // 0.37.0 M5: the Milestone 5 entry is now first (as in the M1-M3 tests)
  assert.match(read('READ-ME-MILESTONE-0.37.0-M4-TESTS.txt'), /RUN-0370-MILESTONE4-TESTS\.cmd/);
  const g = read('docs/USER-GUIDE-0.37.0-Milestone-4.md'); for (const s of ['Engine management', 'register', 'structural', 'not.*GTO', 'execution', '5\\.25']) assert.match(g, new RegExp(s, 'i'), s);
  const si = read('docs/SOLVER-INTERFACE-0.37.0-M4.md'); for (const c of Object.keys(require('../src/solver-interface.js').ERROR_CODES)) assert.ok(si.includes(c), 'the interface document lists error ' + c);
});
