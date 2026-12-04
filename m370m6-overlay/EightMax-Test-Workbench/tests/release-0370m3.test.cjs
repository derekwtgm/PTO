'use strict';
// 0.37.0 Milestone 3: release wiring - the release record (cash formats implemented, no executable rebuilt, EightMax 5.1 unchanged,
// 5.24 not shipped or connected), the cash module embedded in START.html and independent of any solver, the launcher
// RUN-0370-MILESTONE3-TESTS.cmd (the Windows launcher rules of Milestones 3.1-4.0 / 0.37.0 M1-M2), the runner (results outside the
// folder, diagnostic ZIP, parts that cannot run here reported NOT RUN, never passed) and the documents.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), cp = require('node:child_process');
const ROOT = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const noComments = (c) => c.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

test('release record: cash formats implemented, no executable rebuilt (identical to Milestone 4.0, 1 and 2), 5.1 unchanged, 5.24 not shipped or connected', () => {
  const r = JSON.parse(read('release-0370-m3.json')), m2 = JSON.parse(read('release-0370-m2.json'));
  assert.equal(r.release, '0.37.0 Milestone 3'); assert.equal(r.windowsBinariesRebuilt, false); assert.equal(r.applicationVersionString, '0.36.2-dev');
  assert.equal(Object.keys(r.executables).length, 7);
  for (const [k, v] of Object.entries(r.executables)) { assert.equal(v.sha256, v.milestone40Sha256, k); assert.equal(v.sha256, m2.executables[k].sha256, k); assert.equal(v.rebuiltForMilestone3, false); }
  assert.equal(r.nativeEngine.sha256, 'b3e675bfe2ae231e7d637de07886af6b511905d5225db96fe12ce2c3ccab2f72'); assert.equal(r.nativeEngine.changed, false);
  assert.equal(r.eightMax524.shipped, false); assert.equal(r.eightMax524.connected, false); assert.equal(r.eightMax524.nativeDecisionExecution, false);
  for (const f of ['tournament-8max', 'tournament-6max', 'cash-8max', 'cash-6max']) assert.match(r.formats[f], /simulator implemented/, f);
  assert.equal(r.previousMilestone.sha256, 'ef5db07c55d15ab8c823ff2002388ebe510a5a0c85680f61b6014c9d9030fa08'); assert.equal(r.previousMilestone.branch, 'workbench-0370-milestone-2');
  assert.equal(r.solverConnection.simulatorUsesSolver, false); assert.deepEqual(r.newModules, ['src/sim-cash.js']);
  for (const f of [...r.newModules, ...r.changedModules]) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
  const GF = require('../src/game-format.js'); for (const f of GF.FORMAT_IDS) assert.equal(GF.FEATURE_STATUS[f].simulatorImplemented, true, f);
});

test('the cash simulator is independent of every solver: no solver, engine process, file or network access', () => {
  const c = noComments(read('src/sim-cash.js')); assert.doesNotMatch(c, /solver|mwcli|native|child_process|require\(['"](node:)?(fs|net|http|https)['"]\)|fetch\(|XMLHttpRequest|WebSocket/);
  const reqs = [...c.matchAll(/require\('([^']+)'\)/g)].map((m) => m[1]); for (const q of reqs) assert.ok(['./engine.js', './game-format.js', './sim-audit.js', './sim-tournament.js'].includes(q), 'sim-cash requires ' + q);
  for (const f of ['src/sim-audit.js', 'src/hand-ledger.js', 'src/fixture-dealer.js']) assert.doesNotMatch(noComments(read(f)), /solver|mwcli|child_process/, f);
  const eng = read('src/engine.js'); assert.ok(!/cash|straddle|rake/i.test(noComments(eng)), 'the shared poker engine (engine.js) is extended by sim-cash.js, not changed');
});

test('START.html embeds the current Milestone 3 sources, sim-cash.js after its dependencies and before the dealer; the cash settings are in the dashboard', () => {
  const html = read('START.html'), dash = read('dashboard.html');
  for (const m of ['sim-cash.js', 'sim-audit.js', 'sim-tournament.js', 'fixture-dealer.js', 'sim-display.js', 'hand-ledger.js', 'hand-state.js', 'position-map.js', 'simulator-controls.js', 'simulator-controls-ui.js', 'game-format.js']) assert.ok(html.includes(read('src/' + m).replace(/<\/script/g, '<\\/script')), 'START.html embeds the current src/' + m);
  const at = (m) => html.indexOf(read('src/' + m).replace(/<\/script/g, '<\\/script').slice(0, 400));
  assert.ok(at('sim-tournament.js') < at('sim-cash.js') && at('sim-cash.js') < at('fixture-dealer.js'));
  assert.ok(dash.indexOf('<script src="src/sim-cash.js"></script>') > dash.indexOf('<script src="src/sim-tournament.js"></script>') && dash.indexOf('<script src="src/sim-cash.js"></script>') < dash.indexOf('<script src="src/fixture-dealer.js"></script>'));
  for (const id of ['simc-cash']) assert.ok(dash.includes('id="' + id + '"'), id);
  assert.match(dash, /<option value="cash-6max">/); assert.match(dash, /<option value="cash-8max">/); assert.ok(read('tools/build.py').includes("'sim-cash.js'"));
});

test('launcher RUN-0370-MILESTONE3-TESTS.cmd: CRLF, ASCII, no BOM, %~dp0, bundled Node.js, results outside the folder, every mode, exit codes', () => {
  const b = fs.readFileSync(path.join(ROOT, 'RUN-0370-MILESTONE3-TESTS.cmd')), t = b.toString('latin1');
  assert.ok(!(b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf)); assert.ok(/^[\x00-\x7f]*$/.test(t));
  assert.equal((t.match(/\r\n/g) || []).length, (t.match(/\n/g) || []).length, 'CRLF'); assert.match(t, /^@echo off\r\n/);
  for (const l of t.split('\r\n')) { if (/^\s*if\b/i.test(l)) assert.doesNotMatch(l, /\)\s*&\s*\(/, l); if (/^rem\b/i.test(l)) assert.ok(!l.includes('%'), 'no percent sign in a comment line: ' + l); }
  for (const re of [/setlocal EnableExtensions DisableDelayedExpansion/, /set "EM_APP=%~dp0"/, /runtime\\node\\node\.exe/, /tools\\m3-0370-tests\.cjs" --mode %EM_MODE% --out "%EM_OUTROOT%"/, /EightMax-Test-Workbench\\TestResults/, /choice \/c ABCDEFQ/, /endlocal & exit \/b %EM_RC%/, /if defined EM_INTERACTIVE pause/, /This file was started from inside the ZIP/, /if not defined EM_INTERACTIVE set "EM_KEY=F"/, /last-0370m3-run\.txt/]) assert.match(t, re, String(re));
  for (const [k, m] of [['A', 'startup'], ['B', 'cash'], ['C', 'workbench'], ['D', 'regression'], ['E', 'windows'], ['F', 'all']]) assert.match(t, new RegExp('if /i "%EM_KEY%"=="' + k + '" set "EM_MODE=' + m + '"'));
  for (const f of [...t.matchAll(/"((?:tools|src|desktop|runtime)\\[^"]+)"/g)].map((m) => m[1].replace(/\\/g, '/'))) assert.ok(fs.existsSync(path.join(ROOT, f)), 'launcher checks for ' + f);
  const R = require('../tools/m3-0370-tests.cjs'); for (const f of [...R.CASH, ...R.WORKBENCH, ...R.REGRESSION]) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
  assert.deepEqual(R.MODES.all, ['startup', 'cash', 'workbench', 'regression', 'windows']);
  for (const f of ['tests/sim-tournament-0370m2.test.cjs', 'tests/workbench-6max-0370m2.test.cjs', 'tests/game-format-0370m1.test.cjs', 'tests/hand-state.test.cjs', 'tests/hand-ledger.test.cjs', 'tests/negative-0362m3.test.cjs']) assert.ok([...R.WORKBENCH, ...R.REGRESSION].includes(f), 'the regression keeps ' + f);
  const M2L = read('RUN-0370-MILESTONE2-TESTS.cmd'); assert.match(M2L, /tools\\m2-0370-tests\.cjs" --mode/, 'the Milestone 2 launcher still ships unchanged');
});

const runner = (mode, out) => cp.spawnSync(process.execPath, [path.join(ROOT, 'tools', 'm3-0370-tests.cjs'), '--mode', mode, '--out', out], { encoding: 'utf8', env: (({ NODE_TEST_CONTEXT, ...e }) => e)(process.env), maxBuffer: 32 << 20 });
test('runner: startup mode passes and writes SUMMARY.txt, results.json and a diagnostic ZIP outside the application folder', { timeout: 600000 }, () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'em-0370m3-runner-'));
  try {
    const r = runner('startup', out); assert.equal(r.status, 0, r.stdout + r.stderr);
    const [dir, zip, result] = fs.readFileSync(path.join(out, 'last-0370m3-run.txt'), 'utf8').trim().split(/\r?\n/);
    assert.equal(result, 'PASS'); const rel = path.relative(ROOT, dir); assert.ok(rel.startsWith('..') || path.isAbsolute(rel), 'outside the application folder');
    for (const f of ['SUMMARY.txt', 'results.json', 'environment.txt', 'progress.log']) assert.ok(fs.existsSync(path.join(dir, f)), f);
    const res = JSON.parse(fs.readFileSync(path.join(dir, 'results.json'), 'utf8')); assert.ok(res.parts.startup.ok); assert.ok(res.parts.startup.checks.length >= 7);
    assert.ok(res.parts.startup.checks.some((c) => /audited cash session/.test(c.name) && c.ok));
    const z = fs.readFileSync(zip); assert.equal(z.readUInt32LE(0), 0x04034b50);
  } finally { fs.rmSync(out, { recursive: true, force: true }); }
});

test('runner: the windows part is reported NOT RUN off Windows - never as passed', { skip: process.platform === 'win32' ? 'runs the real windows on Windows' : false }, () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'em-0370m3-runner-'));
  try {
    const r = runner('windows', out); assert.equal(r.status, 0, r.stdout + r.stderr); assert.match(r.stdout, /NOT RUN: needs Windows/);
    const dir = fs.readFileSync(path.join(out, 'last-0370m3-run.txt'), 'utf8').split(/\r?\n/)[0], res = JSON.parse(fs.readFileSync(path.join(dir, 'results.json'), 'utf8'));
    assert.equal(res.parts.windows.notRun, true); assert.equal(res.parts.windows.runs, undefined); assert.deepEqual(res.notRun, ['windows: needs Windows (real simulator windows)']);
    assert.match(fs.readFileSync(path.join(dir, 'SUMMARY.txt'), 'utf8'), /Simulator windows: NOT RUN/);
  } finally { fs.rmSync(out, { recursive: true, force: true }); }
});

test('Windows CI helper M3-Setup-Dialog.ps1: ASCII, all four formats, cash settings and cash oracle checked; the Milestone 2 helper still ships', () => {
  const t = read('tests/windows/M3-Setup-Dialog.ps1'); assert.ok(/^[\x00-\x7f]*$/.test(t));
  assert.match(t, /ValidateSet\('tournament-6max', 'tournament-8max', 'cash-6max', 'cash-8max'\)/); assert.match(t, /'cash-6max' = 3/);
  for (const s of ['--straddle-chips 200', '--rake-percent 5', '--rake-cap 300', 'reconciled', 'no tournament end on a cash table']) assert.ok(t.includes(s), s);
  assert.ok(fs.existsSync(path.join(ROOT, 'tests/windows/M2-Setup-Dialog.ps1')));
});

test('documents ship with the release: reports, user guide, test instructions, changelog, deferred tests', () => {
  for (const f of ['docs/EightMax-0.37.0-Milestone-3-Development-Report.md', 'docs/EightMax-0.37.0-Milestone-3-Validation.md', 'docs/USER-GUIDE-0.37.0-Milestone-3.md', 'docs/EightMax-0.37.0-Milestone-3-Deferred-Tests.md', 'READ-ME-MILESTONE-0.37.0-M3-TESTS.txt']) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
  // 0.37.0 Milestone 4 (justified expectation change): READ-ME-FIRST.txt and the changelog now open with Milestone 4; the Milestone 3
  // section is still in the changelog and every Milestone 3 document above still ships.
  // 0.37.0 Milestone 5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M5.md): READ-ME-FIRST.txt now opens with Milestone 5
  // 0.37.0 Milestone 6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.md): READ-ME-FIRST.txt now opens with Milestone 6
  assert.match(read('READ-ME-FIRST.txt'), /^EIGHTMAX TEST WORKBENCH 0\.37\.0 MILESTONE [3456]/); assert.match(read('docs/CHANGELOG.md'), /^# 0\.37\.0 Milestone 3/m);
  assert.match(read('READ-ME-MILESTONE-0.37.0-M3-TESTS.txt'), /RUN-0370-MILESTONE3-TESTS\.cmd/);
  const g = read('docs/USER-GUIDE-0.37.0-Milestone-3.md'); for (const s of ['rake', 'straddle', 'no flop', 'rebuy', 'top', 'simulated']) assert.match(g, new RegExp(s, 'i'), s);
});
