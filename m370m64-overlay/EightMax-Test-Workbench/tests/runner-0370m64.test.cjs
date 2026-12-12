'use strict';
// 0.37.0 Milestone 6.4: the Milestone 6.4 runner and launcher. Every Milestone 6.3 option keeps its letter and runs the UNCHANGED Milestone
// 6.3 runner (tools/m63-0370-tests.cjs) with the same arguments; its results are kept inside the Milestone 6.4 results folder. The new
// choices are N (solver analysis), U (expanded solver validation) and W (solver performance and reliability); they play nothing on a table.
// A (startup) also checks the Milestone 6.4 files, the bundled EightMax 5.35 solver and the EightMax 5.1 rollback. NOT RUN is never a pass.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process');
const ROOT = path.join(__dirname, '..'), M64 = require('../tools/m64-0370-tests.cjs'), M63 = require('../tools/m63-0370-tests.cjs');

test('M6.4 runner: every Milestone 6.3 mode runs through the unchanged Milestone 6.3 runner; solver, coverage and solverperf are new; the identities are pinned', () => {
  for (const m of Object.keys(M63.MODES)) {
    assert.ok(M64.MODES[m], 'mode ' + m + ' kept');
    if (m === 'regression') assert.deepEqual(M64.MODES[m], ['release64', 'm63:regression'], 'regression: the Milestone 6.4 release suites, then the Milestone 6.3 ones');
    else if (m === 'all') assert.deepEqual(M64.MODES[m], ['startup', 'solver', 'm63:all'], 'everything: startup, the solver analysis, then the Milestone 6.3 everything');
    else if (m === 'startup') assert.deepEqual(M64.MODES[m], ['startup'], 'startup: the Milestone 6.4 checks, which include every Milestone 6.3 startup check');
    else assert.deepEqual(M64.MODES[m], ['m63:' + m], m + ' is the Milestone 6.3 part');
  }
  for (const m of ['solver', 'coverage', 'solverperf']) assert.deepEqual(M64.MODES[m], [m]);
  assert.deepEqual(Object.keys(M64.MODES).filter((m) => !M63.MODES[m]).sort(), ['coverage', 'solver', 'solverperf']);
  assert.equal(M64.RELEASE_FILE, 'release-0370-m64.json'); assert.equal(M64.MW51, 'b3e675bfe2ae231e7d637de07886af6b511905d5225db96fe12ce2c3ccab2f72');
  assert.equal(M64.MW535, '621f81b13ddfd69b30ad144f3a6f83dabadb167b578ef6352e1704f6cf43a841'); assert.equal(M64.BUILD535, '2e68f567199245a4');
  for (const f of [...M64.RELEASE_TESTS_64, ...M64.solverSuites()]) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
  assert.ok(M64.solverSuites().length >= 8, 'every Milestone 6.4 suite runs in option N'); assert.ok(M64.solverSuites().every((f) => /-0370m64\.test\.cjs$/.test(f)));
  const src = fs.readFileSync(path.join(ROOT, 'tools', 'm64-0370-tests.cjs'), 'utf8');
  assert.match(src, /'Milestone0\.37\.0-M6\.4-'/); assert.match(src, /last-0370m64-run\.txt/); assert.match(src, /gtoClaim: false/);
  assert.match(src, /tools', 'm63-0370-tests\.cjs'|tools\/m63-0370-tests\.cjs/, 'the Milestone 6.3 runner is started as it is');
});

test('M6.4 runner: refusals before anything runs; without a solver program the solver parts are NOT RUN, never a pass', () => {
  const run = (env, ...a) => cp.spawnSync(process.execPath, [path.join(ROOT, 'tools', 'm64-0370-tests.cjs'), ...a], { encoding: 'utf8', env: { ...process.env, EIGHTMAX_MOUSE_SPEED: '', ...env }, timeout: 120000 });
  let r = run({}, '--mode', 'bogus'); assert.equal(r.status, 2); assert.match(r.stderr, /Unknown mode bogus/);
  if (process.platform !== 'win32') {
    const os = require('node:os'), out = fs.mkdtempSync(path.join(os.tmpdir(), 'm64-runner-'));
    try {
      r = run({ EIGHTMAX_M64_MWCLI: '' }, '--mode', 'coverage', '--out', out);
      assert.notEqual(r.status, 0, 'a part that could not run is not a pass');
      const ptr = fs.readFileSync(path.join(out, 'last-0370m64-run.txt'), 'utf8').split(/\r?\n/), dir = ptr[0], res = JSON.parse(fs.readFileSync(path.join(dir, 'results.json'), 'utf8'));
      assert.equal(res.parts.coverage.notRun, true); assert.notEqual(res.ok, true); assert.equal(res.gtoClaim, false);
      // the pointer file holds three CRLF lines: the results folder, the zip, the result word (as the launcher reads it)
      assert.match(fs.readFileSync(path.join(out, 'last-0370m64-run.txt'), 'latin1'), /^[^\r\n]+\r\n[^\r\n]+\r\n[^\r\n]+\r\n$/);
      assert.equal(ptr[2], res.result); assert.ok(fs.existsSync(dir) && fs.statSync(dir).isDirectory());
    } finally { fs.rmSync(out, { recursive: true, force: true }); }
  }
});

test('M6.4 launcher: ASCII with CRLF; A to V as Milestone 6.3; N solver, U coverage, W solver performance without a mouse-speed question; through the Milestone 6.4 runner', () => {
  const b = fs.readFileSync(path.join(ROOT, 'RUN-0370-MILESTONE6.4-TESTS.cmd')); assert.ok([...b].every((c) => c < 128), 'ASCII'); const s = b.toString('latin1');
  assert.ok(!/[^\r]\n/.test(s), 'CRLF line ends');
  for (const [k, m] of [['A', 'startup'], ['B', 'safety'], ['C', 'state'], ['D', 'faults'], ['E', 'performance'], ['F', 'regression'], ['G', 'windows'], ['H', 'sustained'], ['I', 'all'], ['J', 'memory'], ['K', 'heavy'], ['L', 'memory1'], ['M', 'memory1'], ['P', 'capacity'], ['R', 'endurance'], ['S', 'memory1'], ['T', 'targeted'], ['V', 'display'], ['N', 'solver'], ['U', 'coverage'], ['W', 'solverperf']])
    assert.ok(s.includes('if /i "%EM_KEY%"=="' + k + '" set "EM_MODE=' + m + '"'), k + ' -> ' + m);
  assert.ok(s.includes('if /i "%EM_KEY%"=="M" set "EM_MINUTES=20"')); assert.ok(s.includes('if /i "%EM_KEY%"=="S" set "EM_MINUTES=60"'));
  assert.ok(s.includes(':have_key\r\nset "EM_MODE="\r\nset "EM_MINUTES="\r\n'), 'EM_MINUTES is cleared for every choice');
  const order = 'ABCDEFGHIJKLMNPRSTUVWQ'; assert.ok(s.includes('choice /c ' + order + ' '));
  for (let i = 0; i < order.length; i++) assert.ok(s.includes('if "%EM_K%"=="' + (i + 1) + '" set "EM_KEY=' + order[i] + '"'), 'choice ' + (i + 1) + ' -> ' + order[i]);
  // the solver options skip the mouse-speed question: their goto :run comes before the jump to :speed
  const speedJump = s.indexOf('if defined EM_MODE goto :speed');
  for (const m of ['solver', 'coverage', 'solverperf']) { const i = s.indexOf('if /i "%EM_MODE%"=="' + m + '" goto :run'); assert.ok(i > 0 && i < speedJump, m + ' goes straight to :run'); }
  assert.ok(s.includes('"%EM_NODE%" "%EM_APP%\\tools\\m64-0370-tests.cjs" --mode %EM_MODE% --out "%EM_OUTROOT%"'));
  assert.ok(s.includes('"%EM_NODE%" "%EM_APP%\\tools\\m64-0370-tests.cjs" --mode %EM_MODE% --minutes %EM_MINUTES% --out "%EM_OUTROOT%"'));
  assert.ok(s.includes('last-0370m64-run.txt')); assert.ok(s.includes('if not defined EM_INTERACTIVE set "EM_KEY=I"'), 'non-interactive default: I');
  for (const f of ['tools\\m64-0370-tests.cjs', 'tools\\m63-0370-tests.cjs', 'solvers\\eightmax-5.35\\mwcli.exe', 'solvers\\eightmax-5.35\\IDENTITY.json', 'release-0370-m64.json', 'native\\mwcli.exe']) assert.ok(s.includes('"' + f + '"'), 'the launcher checks that ' + f + ' is present');
  assert.ok(!/%~[^0-9fdpnxsatz]/i.test(s.replace(/%~[0-9]/g, '').replace(/%%~F/g, '')), 'no stray %~ in the file');
  // the Milestone 6.3 launcher ships unchanged beside it
  assert.ok(fs.existsSync(path.join(ROOT, 'RUN-0370-MILESTONE6.3-TESTS.cmd')));
});

// two defects found by the first Milestone 6.4 release run (run 48938363920), which the development runs never started:
// option A refused the release because 'service' (analysis/service.cjs) occurs inside solver-service.js and CaptureService.cs, and the
// release workflow could not start a sustained harness because this runner did not publish HARNESS_NODE_FLAGS
test('M6.4 runner: the startup isolation check matches whole module names only, and still finds a real reference', () => {
  const c = M64.startupChecks64({}).find((x) => /^analysis isolated from gameplay/.test(x.name));
  assert.ok(c, 'the isolation check is part of option A');
  assert.equal(c.ok, true, c.detail);
  const m = /^(\d+) Milestone 6\.3 files checked against (\d+) analysis module names and the analysis folder$/.exec(c.detail);
  assert.ok(m && +m[1] >= 300 && +m[2] >= 19, c.detail);
  const src = fs.readFileSync(path.join(ROOT, 'tools', 'm64-0370-tests.cjs'), 'utf8');
  assert.ok(!/m\.length > 6 && t\.includes\(m\)/.test(src), 'no bare substring match');
  // the check's own functions on planted files: every way a Milestone 6.3 file could name an analysis module is reported (the forms
  // the 6.3 code uses: Path.Combine in the desktop host, path.join in src, backslash paths in scripts), and no ordinary word is
  const marks = M64.isolationMarks(JSON.parse(fs.readFileSync(path.join(ROOT, M64.RELEASE_FILE), 'utf8')), ROOT);
  assert.ok(marks.files.includes('service.cjs') && marks.names.includes('hand-replay') && marks.names.includes('WorkbenchHandReplay'));
  const must = {
    'a.cs': 'string s = Path.Combine(root, "analysis", "service.cjs");', 'b.cs': 'var s = Path.Combine(root, "analysis\\\\service.cjs");',
    'c.cs': 'var s = @"analysis\\service.cjs";', 'd.js': 'require(path.join(__dirname, "..", "analysis", "service.cjs"))',
    'e.js': 'cp.spawn(process.execPath, [path.join(APP, "analysis", "analyzer.cjs")])', 'f.js': 'const s = require("../analysis/service");',
    'g.html': '<script src="src/hand-replay.js"></script>', 'h.js': 'root.WorkbenchHandReplay.load(x)', 'i.js': 'const p = `${root}/analysis/mwcli-bridge`;',
    'j.js': 'const f = "service.cjs";', 'k.ps1': '& node (Join-Path $app "analysis\\chart-source.cjs")',
    'l.js': 'const a = path.join(root, "analysis"); require(path.join(a, "solver-identity"));',
  };
  const mustNot = {
    'n1.js': 'const s = require("./solver-service.js");', 'n2.cs': 'public sealed class CaptureService {}',
    'n3.js': '// the position-mapping service and its analysis of the hand', 'n4.js': 'const x = "my-hand-replay-notes"; const y = "solver-analysis/x";',
    'n5.js': 'const s = "solver-service.cjs"; const t = "analysis-report"; const u = "WorkbenchHandReplayer";',
  };
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'm64-iso-'));
  try {
    for (const [f, t] of Object.entries({ ...must, ...mustNot })) fs.writeFileSync(path.join(dir, f), t);
    const hits = M64.isolationHits(dir, Object.keys({ ...must, ...mustNot }), marks), hitFiles = new Set(hits.map((h) => h.split(' -> ')[0]));
    assert.deepEqual(Object.keys(must).filter((f) => !hitFiles.has(f)), [], 'every reference is reported: ' + hits.join('; '));
    assert.deepEqual(Object.keys(mustNot).filter((f) => hitFiles.has(f)), [], 'no ordinary word is reported: ' + hits.join('; '));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  // the files checked are every Milestone 6.3 code file, the desktop host's sub-folders included
  const files = M64.isolationFiles(ROOT);
  for (const f of ['desktop/CaptureService.cs', 'src/solver-service.js', 'src/full-hand.js', 'tools/m63-0370-tests.cjs']) assert.ok(files.includes(f), f);
  assert.ok(files.some((f) => /^desktop\/[^/]+\/.+\.cs$/.test(f)), 'the C# sources in the sub-folders of desktop/ are checked too');
  for (const f of ['dashboard.html', 'START.html', 'tools/build.py']) assert.ok(!files.includes(f), f + ' is the Solver Analysis wiring (tests/isolation-0370m64.test.cjs checks it)');
});

test('M6.4 runner: publishes the harness Node flags of Milestone 6.3, which the release workflow reads to start a sustained harness', () => {
  assert.deepEqual(M64.HARNESS_NODE_FLAGS, M63.HARNESS_NODE_FLAGS);
  assert.deepEqual([...M64.HARNESS_NODE_FLAGS], ['--min-semi-space-size=16', '--max-semi-space-size=16']);
  const r = cp.spawnSync(process.execPath, ['-e', "process.stdout.write(require(process.argv[1]).HARNESS_NODE_FLAGS.join(' '))", path.join(ROOT, 'tools', 'm64-0370-tests.cjs')], { encoding: 'utf8', timeout: 60000 });
  assert.equal(r.status, 0, r.stderr); assert.equal(r.stdout, '--min-semi-space-size=16 --max-semi-space-size=16', 'the exact command of the workflow');
});
