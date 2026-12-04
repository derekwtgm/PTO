'use strict';
// 0.37.0 Milestone 2: release wiring - the release record (no executable rebuilt, EightMax 5.1 unchanged, 5.24 not shipped or connected),
// the simulator modules embedded in START.html, the simulator independent of any solver, the launcher RUN-0370-MILESTONE2-TESTS.cmd
// (Windows launcher rules of Milestones 3.1-4.0 / 0.37.0 M1), the runner (results outside the folder, diagnostic ZIP, parts that cannot
// run here reported NOT RUN, never passed) and the documents.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), cp = require('node:child_process');
const ROOT = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const noComments = (c) => c.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

test('release record: six-max implemented, no executable rebuilt (identical to Milestone 4.0 and Milestone 1), 5.1 unchanged, 5.24 not shipped or connected', () => {
  const r = JSON.parse(read('release-0370-m2.json')), m1 = JSON.parse(read('release-0370-m1.json'));
  assert.equal(r.release, '0.37.0 Milestone 2'); assert.equal(r.windowsBinariesRebuilt, false); assert.equal(r.applicationVersionString, '0.36.2-dev');
  assert.equal(Object.keys(r.executables).length, 7);
  for (const [k, v] of Object.entries(r.executables)) { assert.equal(v.sha256, v.milestone40Sha256, k); assert.equal(v.sha256, m1.executables[k].sha256, k); assert.equal(v.rebuiltForMilestone2, false); }
  assert.equal(r.nativeEngine.sha256, 'b3e675bfe2ae231e7d637de07886af6b511905d5225db96fe12ce2c3ccab2f72'); assert.equal(r.nativeEngine.changed, false);
  assert.equal(r.eightMax524.shipped, false); assert.equal(r.eightMax524.connected, false); assert.equal(r.eightMax524.nativeDecisionExecution, false);
  assert.match(r.formats['tournament-6max'], /simulator implemented/); assert.match(r.formats['cash-6max'], /simulator not implemented/);
  assert.equal(r.solverConnection.simulatorUsesSolver, false); assert.deepEqual(r.newModules, ['src/sim-tournament.js', 'src/sim-audit.js']);
  for (const f of [...r.newModules, ...r.changedModules]) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
});

test('the simulator is independent of every solver: no solver, engine process, file or network access in the Milestone 2 modules', () => {
  for (const f of ['src/sim-tournament.js', 'src/sim-audit.js']) {
    const c = noComments(read(f)); assert.doesNotMatch(c, /solver|mwcli|native|child_process|require\(['"](node:)?(fs|net|http|https)['"]\)|fetch\(|XMLHttpRequest|WebSocket/, f);
    const reqs = [...c.matchAll(/require\('([^']+)'\)/g)].map((m) => m[1]); for (const q of reqs) assert.ok(['./engine.js', './game-format.js', './sim-audit.js', './hand-ledger.js', './position-map.js', './tournament-structure.js'].includes(q), f + ' requires ' + q);   // 0.37.0 M5: + tournament-structure.js (pure data, no I/O)
  }
  const fd = noComments(read('src/fixture-dealer.js')); assert.doesNotMatch(fd, /solver|mwcli|child_process/);
  assert.doesNotMatch(noComments(read('tools/test-table-035.cjs')), /solver|mwcli|engine-adapter/);
});

test('START.html embeds the current Milestone 2 sources and the dealer after its dependencies', () => {
  const html = read('START.html'); for (const m of ['sim-audit.js', 'sim-tournament.js', 'fixture-dealer.js', 'sim-display.js', 'simulator-controls.js', 'simulator-controls-ui.js', 'game-format.js']) assert.ok(html.includes(read('src/' + m).replace(/<\/script/g, '<\\/script')), 'START.html embeds the current src/' + m);
  const at = (m) => html.indexOf(read('src/' + m).replace(/<\/script/g, '<\\/script').slice(0, 400)); assert.ok(at('sim-audit.js') < at('sim-tournament.js') && at('sim-tournament.js') < at('fixture-dealer.js') && at('position-map.js') < at('sim-audit.js'));
});

test('launcher RUN-0370-MILESTONE2-TESTS.cmd: CRLF, ASCII, no BOM, %~dp0, bundled Node.js, results outside the folder, every mode, exit codes', () => {
  const b = fs.readFileSync(path.join(ROOT, 'RUN-0370-MILESTONE2-TESTS.cmd')), t = b.toString('latin1');
  assert.ok(!(b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf)); assert.ok(/^[\x00-\x7f]*$/.test(t));
  assert.equal((t.match(/\r\n/g) || []).length, (t.match(/\n/g) || []).length, 'CRLF'); assert.match(t, /^@echo off\r\n/);
  for (const l of t.split('\r\n')) { if (/^\s*if\b/i.test(l)) assert.doesNotMatch(l, /\)\s*&\s*\(/, l); if (/^rem\b/i.test(l)) assert.ok(!l.includes('%'), 'no percent sign in a comment line: ' + l); }
  for (const re of [/setlocal EnableExtensions DisableDelayedExpansion/, /set "EM_APP=%~dp0"/, /runtime\\node\\node\.exe/, /tools\\m2-0370-tests\.cjs" --mode %EM_MODE% --out "%EM_OUTROOT%"/, /EightMax-Test-Workbench\\TestResults/, /choice \/c ABCDEFQ/, /endlocal & exit \/b %EM_RC%/, /if defined EM_INTERACTIVE pause/, /This file was started from inside the ZIP/, /if not defined EM_INTERACTIVE set "EM_KEY=F"/, /last-0370m2-run\.txt/]) assert.match(t, re, String(re));
  for (const [k, m] of [['A', 'startup'], ['B', 'gameplay'], ['C', 'workbench'], ['D', 'regression'], ['E', 'windows'], ['F', 'all']]) assert.match(t, new RegExp('if /i "%EM_KEY%"=="' + k + '" set "EM_MODE=' + m + '"'));
  for (const f of [...t.matchAll(/"((?:tools|src|desktop|runtime)\\[^"]+)"/g)].map((m) => m[1].replace(/\\/g, '/'))) assert.ok(fs.existsSync(path.join(ROOT, f)), 'launcher checks for ' + f);
  const R = require('../tools/m2-0370-tests.cjs'); for (const f of [...R.GAMEPLAY, ...R.WORKBENCH, ...R.REGRESSION]) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
  assert.deepEqual(R.MODES.all, ['startup', 'gameplay', 'workbench', 'regression', 'windows']);
});

const runner = (mode, out) => cp.spawnSync(process.execPath, [path.join(ROOT, 'tools', 'm2-0370-tests.cjs'), '--mode', mode, '--out', out], { encoding: 'utf8', env: (({ NODE_TEST_CONTEXT, ...e }) => e)(process.env), maxBuffer: 32 << 20 });
test('runner: gameplay mode writes SUMMARY.txt, results.json, TAP files and a diagnostic ZIP outside the application folder', { timeout: 600000 }, () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'em-0370m2-runner-'));
  try {
    const r = runner('gameplay', out); assert.equal(r.status, 0, r.stdout + r.stderr);
    const [dir, zip, result] = fs.readFileSync(path.join(out, 'last-0370m2-run.txt'), 'utf8').trim().split(/\r?\n/);
    assert.equal(result, 'PASS'); const rel = path.relative(ROOT, dir); assert.ok(rel.startsWith('..') || path.isAbsolute(rel), 'outside the application folder');
    for (const f of ['SUMMARY.txt', 'results.json', 'environment.txt', 'progress.log', 'tap-sim-tournament-0370m2.tap', 'tap-sim-window-0370m2.tap']) assert.ok(fs.existsSync(path.join(dir, f)), f);
    const res = JSON.parse(fs.readFileSync(path.join(dir, 'results.json'), 'utf8')); assert.equal(res.parts.gameplay.fail, 0); assert.ok(res.parts.gameplay.pass >= 20);
    const z = fs.readFileSync(zip); assert.equal(z.readUInt32LE(0), 0x04034b50); assert.equal(z.readUInt16LE(z.length - 12), fs.readdirSync(dir).length);
  } finally { fs.rmSync(out, { recursive: true, force: true }); }
});

test('runner: the windows part is reported NOT RUN off Windows - never as passed', { skip: process.platform === 'win32' ? 'runs the real windows on Windows' : false }, () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'em-0370m2-runner-'));
  try {
    const r = runner('windows', out); assert.equal(r.status, 0, r.stdout + r.stderr); assert.match(r.stdout, /NOT RUN: needs Windows/);
    const dir = fs.readFileSync(path.join(out, 'last-0370m2-run.txt'), 'utf8').split(/\r?\n/)[0], res = JSON.parse(fs.readFileSync(path.join(dir, 'results.json'), 'utf8'));
    assert.equal(res.parts.windows.notRun, true); assert.equal(res.parts.windows.runs, undefined); assert.deepEqual(res.notRun, ['windows: needs Windows (real simulator windows)']);
    assert.match(fs.readFileSync(path.join(dir, 'SUMMARY.txt'), 'utf8'), /Simulator windows: NOT RUN/);
  } finally { fs.rmSync(out, { recursive: true, force: true }); }
});

test('documents ship with the release: reports, user guide, test instructions, changelog, deferred tests', () => {
  for (const f of ['docs/EightMax-0.37.0-Milestone-2-Development-Report.md', 'docs/EightMax-0.37.0-Milestone-2-Validation.md', 'docs/USER-GUIDE-0.37.0-Milestone-2.md', 'docs/EightMax-0.37.0-Milestone-2-Deferred-Tests.md', 'READ-ME-MILESTONE-0.37.0-M2-TESTS.txt']) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
  // 0.37.0 Milestone 3 (justified expectation change): READ-ME-FIRST.txt and the changelog now open with Milestone 3; the Milestone 2
  // documents still ship and the Milestone 2 changelog section is still present.
  // 0.37.0 Milestone 4 (justified expectation change): READ-ME-FIRST.txt now opens with Milestone 4
  // 0.37.0 Milestone 5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M5.md): READ-ME-FIRST.txt now opens with Milestone 5
  // 0.37.0 Milestone 6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.md): READ-ME-FIRST.txt now opens with Milestone 6
  assert.match(read('READ-ME-FIRST.txt'), /^EIGHTMAX TEST WORKBENCH 0\.37\.0 MILESTONE [23456]/); assert.match(read('docs/CHANGELOG.md'), /^# 0\.37\.0 Milestone 2/m);
  assert.match(read('READ-ME-MILESTONE-0.37.0-M2-TESTS.txt'), /RUN-0370-MILESTONE2-TESTS\.cmd/);
});
