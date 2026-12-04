'use strict';
// 0.37.0 Milestone 1: release wiring - the dashboard and START.html load the new modules and the Game format panel, the launcher
// RUN-0370-MILESTONE1-TESTS.cmd follows the Windows launcher rules of Milestones 3.1-4.0, the runner writes results outside the
// application folder with a diagnostic ZIP, the documents ship, and the existing simulator baseline is untouched.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), cp = require('node:child_process');
const ROOT = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const MODS = ['game-format.js', 'seat-model.js', 'position-map.js', 'game-state.js', 'engine-adapter.js', 'game-format-ui.js'];

test('dashboard and START.html: the Game format panel and the six 0.37.0 modules, in dependency order, embedded from the current sources', () => {
  const dash = read('dashboard.html'), build = read('tools/build.py'), html = read('START.html');
  // 0.37.0 Milestone 2 (justified expectation change): the five model modules now load BEFORE the simulator dealer (fixture-dealer.js
  // needs position-map / game-format through sim-audit / sim-tournament); their own order and the panel after the controls are unchanged
  let at = dash.indexOf('<script src="src/recognition-check.js"></script>');
  assert.ok(dash.indexOf('<script src="src/game-format-ui.js"></script>') > dash.indexOf('<script src="src/simulator-controls-ui.js"></script>'), 'the panel after the controls');
  for (const m of MODS) { const i = dash.indexOf('<script src="src/' + m + '"></script>'); assert.ok(i > at, m + ' after its dependencies'); at = i; assert.ok(build.includes("'" + m + "'"), 'build.py inlines ' + m); assert.ok(html.includes(read('src/' + m).replace(/<\/script/g, '<\\/script')), 'START.html embeds the current src/' + m); }
  for (const id of ['gf-nav', 'gf-panel', 'gf-close', 'gf-format', 'gf-dealer', 'gf-badges', 'gf-note', 'gf-summary', 'gf-seats', 'gf-engines', 'gf-save', 'gf-export', 'gf-import', 'gf-reset', 'gf-file', 'gf-status']) { assert.ok(dash.includes('id="' + id + '"'), id); assert.ok(read('src/game-format-ui.js').includes("'" + id + "'"), id + ' used'); }
  // 0.37.0 Milestone 2 (justified expectation change): the panel now states that six-max and eight-max tournaments are played
  assert.match(dash, /The bundled simulator plays the <b>six-max and eight-max tournaments<\/b>/); assert.match(dash, /EightMax 5\.24 is not connected/);
  const ui = read('src/game-format-ui.js');
  for (const s of ['Configuration supported', 'Simulator functionality implemented', 'Simulator: feature not yet implemented', 'Engine compatibility verified', 'Engine compatibility not verified', 'Engine connection disabled']) assert.ok(ui.includes(s), s);
  assert.ok(!/api\/input|simulator-controls|eightmax-sim-profile|request\(/.test(ui), 'the panel never touches the simulator controls, input settings or the host');
  assert.ok(!/<script[^>]+src=/i.test(html), 'START.html stays self-contained');
});

test('the simulator baseline is unchanged: the simulator and controls still play the eight-max tournament', () => {
  // 0.37.0 Milestone 2 (justified expectation change): the controller takes a seat count for six-max tables; its DEFAULT is still the
  // eight-seat table with the same layout and tracking (the literal 'seats: 8' became 'this.seats || 8', default 8)
  const sc = read('src/simulator-controls.js');
  assert.match(sc, /this\.seats = o\.seats === undefined \? 8 : o\.seats/);
  assert.match(sc, /track: true, seats: this\.seats \|\| 8, expectedLayout: 'eightmax-' \+ \(this\.seats \|\| 8\) \+ 'max-v2'/);
  assert.match(read('src/hand-state.js'), /const SEATS = 8, SB = 50, BB = 100, ANTE = 10/);
  // 0.37.0 Milestone 6 (justified expectation change): the compiled application version became 0.37.0 and the three executables that
  // carry it were rebuilt on Windows. Milestone 1's own record still states 0.36.2-dev; the current version is the one of the newest record.
  const EM = require('../src/engine.js'), m6 = JSON.parse(read('release-0370-m6.json'));
  assert.equal(JSON.parse(read('release-0370-m1.json')).applicationVersionString, '0.36.2-dev', 'the version compiled into the Milestone 1 executables');
  assert.equal(EM.VERSION, m6.applicationVersionString, 'the version compiled into the executables rebuilt in Milestone 6'); assert.equal(m6.windowsBinariesRebuilt, true);
  const rel = JSON.parse(read('release-0370-m1.json')); assert.equal(rel.release, '0.37.0 Milestone 1'); assert.equal(rel.windowsBinariesRebuilt, false);
  assert.equal(rel.formats['tournament-8max'].includes('simulator implemented'), true);
});

test('launcher RUN-0370-MILESTONE1-TESTS.cmd: CRLF, ASCII, no BOM, %~dp0, bundled Node.js, results outside the folder, every mode, exit codes', () => {
  const b = fs.readFileSync(path.join(ROOT, 'RUN-0370-MILESTONE1-TESTS.cmd')), t = b.toString('latin1');
  assert.ok(!(b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf)); assert.ok(/^[\x00-\x7f]*$/.test(t));
  assert.equal((t.match(/\r\n/g) || []).length, (t.match(/\n/g) || []).length, 'CRLF'); assert.match(t, /^@echo off\r\n/);
  for (const l of t.split('\r\n')) { if (/^\s*if\b/i.test(l)) assert.doesNotMatch(l, /\)\s*&\s*\(/, l); if (/^rem\b/i.test(l)) assert.ok(!l.includes('%'), 'no percent sign in a comment line: ' + l); }
  for (const re of [/setlocal EnableExtensions DisableDelayedExpansion/, /set "EM_APP=%~dp0"/, /runtime\\node\\node\.exe/, /tools\\m1-0370-tests\.cjs" --mode %EM_MODE% --out "%EM_OUTROOT%"/, /EightMax-Test-Workbench\\TestResults/, /choice \/c ABCDFQ/, /endlocal & exit \/b %EM_RC%/, /if defined EM_INTERACTIVE pause/, /This file was started from inside the ZIP/, /if not defined EM_INTERACTIVE set "EM_KEY=F"/]) assert.match(t, re, String(re));
  for (const [k, m] of [['A', 'startup'], ['B', 'architecture'], ['C', 'positions'], ['D', 'compat'], ['F', 'all']]) assert.match(t, new RegExp('if /i "%EM_KEY%"=="' + k + '" set "EM_MODE=' + m + '"'));
});

test('runner: positions mode writes SUMMARY.txt, results.json, TAP files and a readable diagnostic ZIP outside the application folder', { timeout: 300000 }, () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'em-0370-runner-'));
  try {
    const r = cp.spawnSync(process.execPath, [path.join(ROOT, 'tools', 'm1-0370-tests.cjs'), '--mode', 'positions', '--out', out], { encoding: 'utf8', env: (({ NODE_TEST_CONTEXT, ...e }) => e)(process.env) });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const [dir, zip, result] = fs.readFileSync(path.join(out, 'last-0370m1-run.txt'), 'utf8').trim().split(/\r?\n/);
    assert.equal(result, 'PASS'); const rel = path.relative(ROOT, dir); assert.ok(rel.startsWith('..') || path.isAbsolute(rel), 'results are outside the application folder (on Windows they may be on another drive: then the relative path is absolute)');
    for (const f of ['SUMMARY.txt', 'results.json', 'environment.txt', 'progress.log', 'tap-game-format-0370m1.tap', 'tap-positions-0370m1.tap']) assert.ok(fs.existsSync(path.join(dir, f)), f);
    assert.match(fs.readFileSync(path.join(dir, 'SUMMARY.txt'), 'utf8'), /RESULT: PASS/);
    const res = JSON.parse(fs.readFileSync(path.join(dir, 'results.json'), 'utf8')); assert.equal(res.parts.positions.fail, 0); assert.ok(res.parts.positions.pass >= 20);
    const z = fs.readFileSync(zip); assert.equal(z.readUInt32LE(0), 0x04034b50); assert.equal(z.readUInt32LE(z.length - 22), 0x06054b50); assert.equal(z.readUInt16LE(z.length - 12), fs.readdirSync(dir).length, 'every result file in the ZIP');
    const zlib = require('node:zlib'), n = z.readUInt16LE(26), comp = z.readUInt32LE(18); assert.ok(zlib.inflateRawSync(z.subarray(30 + n, 30 + n + comp)).length === z.readUInt32LE(22), 'first entry inflates');
  } finally { fs.rmSync(out, { recursive: true, force: true }); }
  const R = require('../tools/m1-0370-tests.cjs'); for (const f of [...R.ARCH, ...R.COMPAT]) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
  assert.ok(R.ARCH.includes('tests/release-0370m1.test.cjs') && R.COMPAT.includes('tests/release-0362m40.test.cjs'));
});

test('documents ship with the release: reports, user guide, test instructions, changelog', () => {
  for (const f of ['docs/EightMax-0.37.0-Milestone-1-Development-Report.md', 'docs/EightMax-5.24-Workbench-Compatibility-Report.md', 'docs/EightMax-0.37.0-Milestone-1-Validation.md', 'docs/USER-GUIDE-0.37.0-Milestone-1.md', 'READ-ME-MILESTONE-0.37.0-M1-TESTS.txt']) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
  // 0.37.0 Milestone 2 (justified expectation change): READ-ME-FIRST.txt now opens with Milestone 2; the Milestone 1 documents still ship
  // 0.37.0 Milestone 3 (justified expectation change): READ-ME-FIRST.txt now opens with Milestone 3
  // 0.37.0 Milestone 4 (justified expectation change): READ-ME-FIRST.txt now opens with Milestone 4
  // 0.37.0 Milestone 5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M5.md): READ-ME-FIRST.txt now opens with Milestone 5
  // 0.37.0 Milestone 6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.md): READ-ME-FIRST.txt now opens with Milestone 6
  assert.match(read('READ-ME-FIRST.txt'), /^EIGHTMAX TEST WORKBENCH 0\.37\.0 MILESTONE [123456]/);
  assert.match(read('docs/CHANGELOG.md'), /^# 0\.37\.0 Milestone 1/m); assert.match(read('docs/CHANGELOG.md'), /^# 0\.36\.2-dev/m);
  assert.match(read('READ-ME-MILESTONE-0.37.0-M1-TESTS.txt'), /RUN-0370-MILESTONE1-TESTS\.cmd/);
});
