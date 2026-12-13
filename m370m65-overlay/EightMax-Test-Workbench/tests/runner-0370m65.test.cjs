'use strict';
// 0.37.0 Milestone 6.5 (package R): the PC launcher RUN-0370-MILESTONE6.5-TESTS.cmd and its runner tools/m65-0370-tests.cjs. Every choice
// maps to a runner mode (or to the standalone checks, which need no Node.js); a tool that another package has not delivered is NOT RUN
// with the label TODO-MERGE, never a pass; results are written outside the application folder; the launchers need only the bundled Node.js.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), cp = require('node:child_process');
const ROOT = path.join(__dirname, '..'), M = require('../tools/m65-0370-tests.cjs');
const LAUNCHER = 'RUN-0370-MILESTONE6.5-TESTS.cmd';
const raw = () => fs.readFileSync(path.join(ROOT, LAUNCHER)), text = () => raw().toString('latin1');

test('M6.5 launcher: ASCII with CRLF; every menu choice maps to a runner mode or to the standalone checks; the exit codes are documented', () => {
  const b = raw(), t = text();
  assert.ok([...b].every((x) => x < 0x80), 'ASCII'); assert.ok(!/[^\r]\n/.test(t), 'CRLF line ends');
  assert.match(t, /choice \/c AXESTGDVIOQ /);
  const modes = Object.fromEntries([...t.matchAll(/if \/i "%EM_KEY%"=="([A-Z])" set "EM_MODE=([a-z0-9-]+)"/g)].map((m) => [m[1], m[2]]));
  assert.deepEqual(modes, { A: 'startup', X: 'suites', E: 'engines', T: 'threads', G: 'gpu', D: 'endurance8', V: 'ui4k', I: 'all-short' });
  for (const [k, m] of Object.entries(modes)) if (m !== 'all-short') assert.ok(M.MODES[m], k + ' -> ' + m + ' is a runner mode');
  for (const m of ['startup', 'suites', 'engines']) assert.ok(t.includes('set "EM_MODE=' + m + '"\r\ncall :run_one'), 'I runs ' + m);
  assert.match(t, /if \/i "%EM_KEY%"=="S" goto :standalone_only/); assert.match(t, /if \/i "%EM_KEY%"=="O" goto :milestone64/);
  assert.match(t, /call "%EM_APP%\\STANDALONE-SOLVER-CHECK\.cmd" 500000 /, 'S runs the unchanged 6.4 standalone check of EightMax 5.35');
  assert.match(t, /call "%EM_APP%\\RUN-0370-MILESTONE6\.4-TESTS\.cmd"/, 'O opens the unchanged 6.4 menu');
  for (const c of ['0 PASS', '1 FAIL or NOT RUN', '2 test-runner error', '4 a standalone check could not run', '5 the launcher could not start']) assert.ok(t.includes(c), c);
  assert.match(t, /"%EM_NODE%" "%EM_APP%\\tools\\m65-0370-tests\.cjs" --mode %EM_MODE% --out "%EM_OUTROOT%"/);
  assert.match(t, /set "EM_NODE=%EM_APP%\\runtime\\node\\node\.exe"/);
  // the typed engine folder reaches the runner only through the environment (never expanded on a command line)
  assert.match(t, /set \/p "EIGHTMAX_M65_ENGINE_FOLDER=Folder: "/); assert.ok(!/--engine-folder/.test(t));
});

test('M6.5 launcher: the 5.36 standalone check uses no Node.js, starts only solvers\\eightmax-5.36\\mwcli.exe, and is NOT RUN while 5.36 is not pinned', () => {
  const t = text(), body = t.slice(t.indexOf('\r\n:standalone536\r\n'), t.indexOf('\r\n:milestone64\r\n'));
  assert.ok(body.length > 1000); assert.ok(!/node/i.test(body.replace(/--node|node\.json|node-stderr|node-request|EM_NODE(SHA|MATCH)|EM_X_node(crlf)?|node output/gi, '')), 'no Node.js in the standalone check');
  assert.match(body, /set "EM_EXE=%EM_APP%\\solvers\\eightmax-5\.36\\mwcli\.exe"/);
  assert.match(body, /if "%EM_PIN536%"=="TODO-MERGE" \(\r\n  echo NOT RUN: [^\r]*TODO-MERGE[^\r]*\r\n  endlocal & exit \/b 4/, 'NOT RUN (exit 4) while the program is not pinned');
  assert.match(body, /if \/i not "%EM_SHA%"=="%EM_PIN536%"/, 'the program SHA-256 is checked before it is started');
  assert.match(body, /findstr \/x \/c:"EightMaxBuild=%EM_BUILD536%"/, 'and its build id');
  // the same committed expectations as the 5.35 check (5.36 must reproduce every 5.35 result: design 2.1); the state file is deleted
  for (const k of ['EM_X_state', 'EM_X_node', 'EM_X_nodecrlf', 'EM_X_evbits', 'EM_X_deals']) assert.ok(body.includes('%' + k + '%'), k);
  assert.ok((body.match(/del \/q "%EM_OUT%\\study\.state"/g) || []).length >= 3, 'the trained state is deleted on every path');
  assert.match(t, /set "EM_PIN536=TODO-MERGE"/); assert.match(t, /set "EM_BUILD536=TODO-MERGE"/);
});

test('M6.5 runner: the tools of other packages are TODO-MERGE; a missing tool is NOT RUN and the run is not a pass; results stay outside the package', () => {
  assert.deepEqual(Object.keys(M.TOOLS).sort(), ['endurance8', 'gpu', 'threads']);
  assert.deepEqual(Object.values(M.TOOLS).map((x) => x.tool).sort(), ['tools/endurance-0370m65.cjs', 'tools/gpu-bench-0370m65.cjs', 'tools/thread-sweep-0370m65.cjs']);
  assert.deepEqual(M.TOOLS.threads.args, ['--threads', '1,2,4,6,8,12,16,24']); assert.deepEqual(M.TOOLS.endurance8.args, ['--hours', '8']);
  // package M merged its tools (thread sweep: choice T, GPU bench: choice G): their arguments are confirmed; package E is still TODO-MERGE
  assert.equal(M.TOOLS.threads.todoMerge, false); assert.equal(M.TOOLS.gpu.todoMerge, false); assert.equal(M.TOOLS.endurance8.todoMerge, true); // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
  for (const k of ['threads', 'gpu']) assert.ok(fs.existsSync(path.join(ROOT, M.TOOLS[k].tool)), M.TOOLS[k].tool);
  assert.deepEqual(M.ENGINE_TOOLS, ['tools/engine-manager-0370m65.cjs', 'tools/engine-manifest-0370m65.cjs', 'tools/trusted-engines-0370m65.cjs']);
  for (const f of M.ENGINE_TOOLS) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
  assert.throws(() => M.args(['--mode', 'nonsense']), /Unknown mode/); assert.throws(() => M.args(['--bogus']), /Unknown option/); assert.throws(() => M.args(['--engine-trust', 'x']), /needs --engine-folder/);
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'em65-runner-'));
  try {
    const key = Object.keys(M.TOOLS).find((k) => !fs.existsSync(path.join(ROOT, M.TOOLS[k].tool)));
    if (!key) return;   // every tool merged: nothing is NOT RUN for this reason any more
    const r = cp.spawnSync(process.execPath, [path.join(ROOT, 'tools', 'm65-0370-tests.cjs'), '--mode', key, '--out', out], { encoding: 'utf8', timeout: 60000 });
    assert.equal(r.status, 1, 'a NOT RUN part is not a pass (exit 1): ' + r.stdout + r.stderr);
    const last = fs.readFileSync(path.join(out, 'last-0370m65-run.txt'), 'utf8').split(/\r\n/), dir = last[0];
    assert.match(last[2], /^NOT RUN \(1 items NOT RUN - not passes\)$/, 'a missing tool: NOT RUN (exit 1), never PASS, and not called a failure (review finding R-11)'); const rel = path.relative(ROOT, dir); assert.ok(rel.startsWith('..') || path.isAbsolute(rel), 'outside the package');
    const res = JSON.parse(fs.readFileSync(path.join(dir, 'results.json'), 'utf8'));
    assert.equal(res.parts[key].notRun, true); assert.equal(res.parts[key].todoMerge, true); assert.match(res.parts[key].reason, /^TODO-MERGE: tools\/[a-z0-9-]+-0370m65\.cjs \(package [ME]\)/);
    assert.match(fs.readFileSync(path.join(dir, 'SUMMARY.txt'), 'utf8'), /NOT RUN \(not a pass\): /); assert.ok(fs.existsSync(dir + '.zip'), 'diagnostic ZIP');
    // refused: a results folder inside the application folder
    const inside = cp.spawnSync(process.execPath, [path.join(ROOT, 'tools', 'm65-0370-tests.cjs'), '--mode', key, '--out', path.join(ROOT, 'test-results', 'x')], { encoding: 'utf8', timeout: 60000 });
    assert.equal(inside.status, 2); assert.match(inside.stderr, /Refusing to write results inside the application folder/);
  } finally { fs.rmSync(out, { recursive: true, force: true }); fs.rmSync(path.join(ROOT, 'test-results', 'x'), { recursive: true, force: true }); }
});

test('M6.5 runner: every launcher needs only the bundled Node.js (no Python, no node from PATH); the check finds a planted one', () => {
  assert.deepEqual(M.launcherRuntimeProblems(ROOT), [], 'every .cmd of the package');
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'em65-launch-'));
  try {
    for (const f of M.LAUNCHERS) fs.writeFileSync(path.join(d, f), '@echo off\r\nrem python and node are mentioned only in remarks\r\necho node\r\n');
    fs.writeFileSync(path.join(d, 'A.cmd'), '@echo off\r\npy -3 tools\\x.py\r\n');
    fs.writeFileSync(path.join(d, 'B.cmd'), '@echo off\r\nif exist x (call node tools\\a.cjs)\r\n');
    fs.writeFileSync(path.join(d, 'C.cmd'), '@echo off\r\nset "N=C:\\Program Files\\nodejs\\node.exe"\r\n');
    fs.writeFileSync(path.join(d, 'D.cmd'), '@echo off\r\n"%~dp0runtime\\node\\node.exe" tools\\ok.cjs\r\n"%EM_APP%\\runtime\\node\\node.exe" ok.cjs\r\n');
    assert.deepEqual(M.launcherRuntimeProblems(d), ['A.cmd: starts Python', 'B.cmd: starts node', 'C.cmd: N names C:\\Program Files\\nodejs\\node.exe']);
    fs.rmSync(path.join(d, 'ENGINES.cmd')); assert.deepEqual(M.launcherRuntimeProblems(d).filter((x) => x.startsWith('ENGINES')), ['ENGINES.cmd: missing']);
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

test('M6.5 runner: the suites are the 6.5 test files (the release test last); the read-me names the launcher and every choice', () => {
  const s = M.suites65(ROOT); assert.ok(s.length >= 5); assert.ok(s.every((f) => /^tests\/[a-z0-9-]+-0370m65\.test\.cjs$/.test(f)));
  assert.equal(s[s.length - 1], 'tests/release-0370m65.test.cjs');
  const rm = fs.readFileSync(path.join(ROOT, 'READ-ME-MILESTONE-0.37.0-M6.5-TESTS.txt'), 'latin1');
  assert.ok([...Buffer.from(rm, 'latin1')].every((x) => x < 0x80)); assert.match(rm, /RUN-0370-MILESTONE6\.5-TESTS\.cmd/);
  for (const k of ['A', 'X', 'E', 'S', 'T', 'G', 'D', 'V', 'I', 'O']) assert.match(rm, new RegExp('^  ' + k + '  ', 'm'), 'choice ' + k);
  assert.match(rm, /TODO-MERGE/); assert.match(rm, /NOT RUN, SKIPPED, TIMED OUT and INTERRUPTED are never a\r?\npass/);
});

test('M6.5 launcher and runner (review findings R-8, R-11): choice I asks for the engine folder first; SKIPPED and NOT RUN items are named in the RESULT line', () => {
  const t = text(), ai = t.indexOf('\r\n:all_short\r\n'), body = t.slice(ai, t.indexOf('\r\n:run_one\r\n'));
  assert.ok(ai > 0 && body.indexOf('call :ask_folder') > 0 && body.indexOf('call :ask_folder') < body.indexOf('set "EM_MODE=startup"'), 'I asks for the engine folder before the parts run');
  const af = t.slice(t.indexOf('\r\n:ask_folder\r\n'), t.indexOf('\r\n:run\r\n'));
  assert.match(af, /if not defined EM_INTERACTIVE goto :eof/); assert.match(af, /set \/p "EIGHTMAX_M65_ENGINE_FOLDER=Folder: "/); assert.match(af, /goto :eof\r\n$/);
  assert.match(t, /\r\n:ask_engine\r\ncall :ask_folder\r\ngoto :run\r\n/, 'E asks the same question');
  assert.match(t, /for \/f "usebackq skip=2 delims=" %%L in \("%EM_OUTROOT%\\last-0370m65-run\.txt"\) do if not defined EM_RESULTLINE set "EM_RESULTLINE=%%L"/, 'the window shows the RESULT line');
  // the runner's RESULT line
  assert.equal(M.resultLine({ result: 'PASS', skipped: [], notRun: [] }), 'PASS');
  assert.equal(M.resultLine({ result: 'PASS', skipped: ['a', 'b'], notRun: [] }), 'PASS (the tests that ran passed; 2 tests SKIPPED - not passes)');
  assert.equal(M.resultLine({ result: 'NOT RUN', skipped: ['a'], notRun: ['engines: install'] }), 'NOT RUN (1 tests SKIPPED, 1 items NOT RUN - not passes)');
  assert.equal(M.resultLine({ result: 'FAIL', skipped: [], notRun: ['x'] }), 'FAIL (1 items NOT RUN - not passes)');
  const src = fs.readFileSync(path.join(ROOT, 'tools', 'm65-0370-tests.cjs'), 'utf8');
  assert.match(src, /res\.result = runnerError \? 'ERROR' : INTERRUPTED \? 'INTERRUPTED' : Object\.values\(res\.parts\)\.some\(failedPart\) \? 'FAIL' : Object\.values\(res\.parts\)\.every\(\(x\) => x\.ok\) \? 'PASS' : 'NOT RUN';/, 'NOT RUN is never PASS');
  assert.match(src, /process\.exit\(res\.result === 'PASS' \? 0 : res\.result === 'FAIL' \|\| res\.result === 'NOT RUN' \? 1 : 2\);/, 'exit 1 for NOT RUN');
  assert.match(src, /'RESULT: ' \+ res\.resultLine/);
});

test('M6.5 runner: the engines part without an engine folder reports the install step as NOT RUN, and the run as NOT RUN (exit 1), not PASS', { timeout: 180000 }, () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'em65-eng-'));
  try {
    const env = { ...process.env }; delete env.EIGHTMAX_M65_ENGINE_FOLDER;
    const r = cp.spawnSync(process.execPath, [path.join(ROOT, 'tools', 'm65-0370-tests.cjs'), '--mode', 'engines', '--out', out], { encoding: 'utf8', timeout: 170000, env });
    const last = fs.readFileSync(path.join(out, 'last-0370m65-run.txt'), 'utf8').split('\r\n'), res = JSON.parse(fs.readFileSync(path.join(last[0], 'results.json'), 'utf8'));
    const inst = res.parts.engines.steps.find((s) => s.name === 'install an engine folder');
    assert.ok(inst && inst.notRun && !inst.ok, 'the install step is NOT RUN');
    if (res.parts.engines.ranOk) { assert.equal(res.result, 'NOT RUN'); assert.equal(r.status, 1); assert.match(last[2], /^NOT RUN \(.*items NOT RUN - not passes\)$/); }
    else { assert.equal(res.result, 'FAIL'); assert.equal(r.status, 1); }
    assert.notEqual(res.result, 'PASS');
    assert.match(fs.readFileSync(path.join(last[0], 'SUMMARY.txt'), 'utf8'), /NOT RUN install an engine folder/);
  } finally { fs.rmSync(out, { recursive: true, force: true }); }
});

// review finding R-3: the empty-PATH claim is checked by a test on THIS tree, not by a run on an earlier assembled tree. With PATH empty
// there is no Python and no node on PATH: the startup checks (6.5 and the unchanged 6.4 runner it starts) must still pass with the Node.js
// that runs them. Linux only (on Windows the clean-machine CI job is the check). The suites part is not run here: its shell fake engines
// need dirname/cmp/cat/sleep, so an empty PATH breaks those fixtures, not the package (they pass with a PATH of only those programs).
test('M6.5 runner (review finding R-3): with an EMPTY PATH (no Python, no node on PATH) the startup checks pass on this tree', { skip: process.platform === 'win32' ? 'Linux check (the clean-machine CI job covers Windows)' : false, timeout: 180000 }, () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'em65-nopath-')), empty = path.join(out, 'empty-path');
  fs.mkdirSync(empty); fs.mkdirSync(path.join(out, 'home'));
  try {
    const r = cp.spawnSync(process.execPath, [path.join(ROOT, 'tools', 'm65-0370-tests.cjs'), '--mode', 'startup', '--out', out], { encoding: 'utf8', timeout: 170000, env: { HOME: path.join(out, 'home'), PATH: empty } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const last = fs.readFileSync(path.join(out, 'last-0370m65-run.txt'), 'utf8').split('\r\n'), res = JSON.parse(fs.readFileSync(path.join(last[0], 'results.json'), 'utf8'));
    assert.equal(res.result, 'PASS'); assert.equal(res.parts['m64:startup'].ok, true, 'the unchanged 6.4 startup runner passes too');
    const sums = require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(ROOT, 'SHA256SUMS.txt'))).digest('hex');
    assert.equal(res.package.sha256sumsSha256, sums, 'the run checked this tree (its SHA256SUMS.txt)');
    const c = Object.fromEntries(res.parts.startup.checks.map((x) => [x.name, x]));
    assert.ok(res.parts.startup.checks.every((x) => x.ok), JSON.stringify(res.parts.startup.checks));
    assert.match(c['Python (informational: never required)'].detail, /^Python not installed \(python3: not found; python: not found\)/);
    assert.match(c['the launchers need only the bundled Node.js (no Python, no other runtime)'].detail, /^\d+ launchers checked$/);
  } finally { fs.rmSync(out, { recursive: true, force: true }); }
});
