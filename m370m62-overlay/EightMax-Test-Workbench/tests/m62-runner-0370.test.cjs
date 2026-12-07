'use strict';
// 0.37.0 Milestone 6.2: the Milestone 6.2 runner and launcher. Option H is unchanged (the same invocations as Milestone 6.1); the two
// one-table workloads of option H that exceeded the harness memory slope limit at 3840 x 2160 and 125 % get their own choices: L (10 minutes,
// the judged run, exactly as option H) and M (20 minutes, the diagnosis next to it). The targeted part adds the Milestone 6.2 regressions and a
// fault run on the in-process fixture whose window changes must all be serialized and applied.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process');
const ROOT = path.join(__dirname, '..'), M62 = require('../tools/m62-0370-tests.cjs'), M61 = require('../tools/m61-0370-tests.cjs');
const val = (a, k) => a[a.indexOf(k) + 1];

test('M6.2 option H is unchanged: every sustained invocation is exactly the Milestone 6.1 one (formats, table counts, durations)', () => {
  for (const f of ['tournament-8max', 'tournament-6max', 'cash-6max', 'cash-8max']) for (const n of [1, 2, 5, 8]) for (const m of [2, 10, 20, 30]) assert.deepEqual(M62.sustainedArgs(f, n, m), M61.sustainedArgs(f, n, m), f + ' ' + n + ' x ' + m);
  const t = M62.sustainedArgs('tournament-8max', 1, 10); assert.equal(val(t, '--seconds'), '600'); assert.equal(val(t, '--fault-every-s'), '75'); assert.equal(val(t, '--suite'), 'stability');
  const c = M62.sustainedArgs('cash-6max', 1, 10); assert.equal(val(c, '--hands'), '4'); assert.ok(c.includes('--full-duration')); assert.equal(val(c, '--max-minutes'), '10'); assert.equal(val(c, '--fault-every-s'), '75');
  const c20 = M62.sustainedArgs('cash-6max', 1, 20); assert.equal(val(c20, '--hands'), '4', 'a longer run keeps the CI minimum'); assert.equal(val(c20, '--fault-every-s'), '150');
});

test('M6.2 runner: modes (memory1 added), release record, Milestone 6.2 suites present, unknown modes refused before anything runs', () => {
  assert.deepEqual(Object.keys(M62.MODES).sort(), ['all', 'faults', 'heavy', 'memory', 'memory1', 'performance', 'regression', 'safety', 'startup', 'state', 'sustained', 'targeted', 'windows'].sort());
  assert.deepEqual(M62.MODES.all, ['startup', 'targeted', 'safety', 'state', 'faults', 'performance', 'regression', 'windows'], 'everything: the long Windows parts stay separate');
  assert.equal(M62.RELEASE_FILE, 'release-0370-m62.json');
  for (const f of [...M62.TARGETED, ...M62.RELEASE_TESTS]) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
  for (const f of ['tests/seating-replay-0370m62.test.cjs', 'tests/memory-retention-0370m62.test.cjs', 'tests/tear-probe-0370m62.test.cjs', 'tests/raise-modes-0370m62.test.cjs', 'tests/exclusive-window-0370m62.test.cjs', 'tests/host-slots-0370m62.test.cjs', 'tests/m62-runner-0370.test.cjs', 'tests/memory-compaction-0370m62.test.cjs', 'tests/log-compaction-0370m62.test.cjs']) assert.ok(M62.TARGETED_M62.includes(f), f);
  for (const f of M61.TARGETED) assert.ok(M62.TARGETED.includes(f), 'the Milestone 6.1 regressions still run: ' + f);
  for (const f of ['tests/release-0370m62.test.cjs', 'tests/release-0370m61.test.cjs', 'tests/release-0370m6.test.cjs']) assert.ok(M62.REGRESSION.includes(f), f);
  const r = cp.spawnSync(process.execPath, [path.join(ROOT, 'tools', 'm62-0370-tests.cjs'), '--mode', 'bogus'], { encoding: 'utf8' }); assert.equal(r.status, 2); assert.match(r.stderr, /Unknown mode bogus/);
  const src = fs.readFileSync(path.join(ROOT, 'tools', 'm62-0370-tests.cjs'), 'utf8');
  assert.match(src, /const min = o\.minutes \|\| 10, formats = o\.tableFormat \? \[o\.tableFormat\] : \['tournament-8max', 'cash-6max'\]/, 'memory1: the two one-table workloads of option H, 10 minutes by default');
  assert.match(src, /runs\.push\(gameplay\('memory1-' \+ f \+ '-1-table-' \+ min \+ 'min', sustainedArgs\(f, 1, min\)/, 'memory1: one table, the option H invocation');
  assert.match(src, /n >= 8 \? 'tournament-8max' : 'tournament-6max'/, 'heavy unchanged: 5 tables six-max, 8 tables eight-max');
  assert.match(src, /const min = o\.minutes \|\| 20, runs = \[gameplay\('memory-tournament-8max-2-tables-'/, 'memory (option J) unchanged');
  assert.match(src, /w\.serialized === true && w\.count > 0 && w\.failed === 0 && w\.notApplied === 0/, 'targeted: every window change serialized and applied');
  assert.match(src, /'Milestone0\.37\.0-M6\.2-'/); assert.match(src, /last-0370m62-run\.txt/);
});

test('M6.2 runner: the startup check names the Milestone 6.2 repairs and the newest release record', () => {
  const src = fs.readFileSync(path.join(ROOT, 'tools', 'm62-0370-tests.cjs'), 'utf8');
  assert.match(src, /the Milestone 6\.2 repairs are present/); for (const k of ['frame-mismatch', 'exclusive', 'raise-unsettled', 'activation-lost']) assert.ok(src.includes(k), k);
  // the memory and input repairs of round 2: the await default, the evidence-frame module and recorder bound, the harness Node flags
  for (const k of ["drv.raiseMode === 'await'", 'drv.raiseBeforeMove === true && drv.raiseRearrive === false', 'EF.DIAG_KEEP === 2000', "HARNESS_NODE_FLAGS.join(' ') === '--min-semi-space-size=16 --max-semi-space-size=16'"]) assert.ok(src.includes(k), k);
  assert.ok(fs.readFileSync(path.join(ROOT, 'src', 'hand-state.js'), 'utf8').includes('frame-mismatch'));
  assert.equal(typeof require('../src/input-scheduler.js').InputScheduler.prototype.exclusive, 'function');
});

test('M6.2 launcher: ASCII with CRLF, H sustained, J memory, K heavy, L and M one-table memory, T targeted, I everything, through the Milestone 6.2 runner', () => {
  const b = fs.readFileSync(path.join(ROOT, 'RUN-0370-MILESTONE6.2-TESTS.cmd')); assert.ok([...b].every((c) => c < 128), 'ASCII'); const s = b.toString('latin1');
  assert.ok(!/[^\r]\n/.test(s), 'CRLF line ends');
  for (const [k, m] of [['A', 'startup'], ['B', 'safety'], ['C', 'state'], ['D', 'faults'], ['E', 'performance'], ['F', 'regression'], ['G', 'windows'], ['H', 'sustained'], ['I', 'all'], ['J', 'memory'], ['K', 'heavy'], ['L', 'memory1'], ['M', 'memory1'], ['T', 'targeted']]) assert.ok(s.includes('if /i "%EM_KEY%"=="' + k + '" set "EM_MODE=' + m + '"'), k + ' -> ' + m);
  assert.ok(s.includes('if /i "%EM_KEY%"=="M" set "EM_MINUTES=20"'), 'M: 20 minutes'); assert.ok(s.includes('set "EM_MINUTES="'), 'EM_MINUTES starts empty (never inherited)');
  assert.ok(s.includes('choice /c ABCDEFGHIJKLMTQ'));
  const order = 'ABCDEFGHIJKLMTQ'; for (let i = 0; i < order.length; i++) assert.ok(s.includes('if "%EM_K%"=="' + (i + 1) + '" set "EM_KEY=' + order[i] + '"'), 'choice ' + (i + 1) + ' -> ' + order[i]);
  assert.ok(s.includes('"%EM_NODE%" "%EM_APP%\\tools\\m62-0370-tests.cjs" --mode %EM_MODE% --out "%EM_OUTROOT%"'));
  assert.ok(s.includes('"%EM_NODE%" "%EM_APP%\\tools\\m62-0370-tests.cjs" --mode %EM_MODE% --minutes %EM_MINUTES% --out "%EM_OUTROOT%"'));
  assert.ok(s.includes('last-0370m62-run.txt')); assert.ok(s.includes('if not defined EM_INTERACTIVE set "EM_KEY=I"'), 'non-interactive default unchanged: I');
  assert.ok(s.includes('"tools\\m62-0370-tests.cjs"'), 'the launcher checks that the runner is present');
});
