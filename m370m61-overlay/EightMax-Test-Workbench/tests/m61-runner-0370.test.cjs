'use strict';
// 0.37.0 Milestone 6.1: the corrected option H invocation and the Milestone 6.1 launcher. The local acceptance of 6 December 2026 found
// that option H started cash sessions with a 1,000,000-hand target and WITHOUT --full-duration: the one-table cash run failed only on that
// target and the two-table cash run ended at 350 s with an uncaught fixture timeout. Now every sustained cash run is exactly the Windows CI
// invocation: --full-duration (the whole time is played) and the CI matrix's MINIMUM hand count for that table count.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process');
const ROOT = path.join(__dirname, '..'), M61 = require('../tools/m61-0370-tests.cjs'), M6 = require('../tools/m6-0370-tests.cjs');
// ci-request-0370m6.json (Windows CI, Milestone 6): cash workloads with --full-duration and these minimum hand counts
const CI = [{ tables: 1, minutes: 10, hands: 4 }, { tables: 2, minutes: 10, hands: 8 }, { tables: 5, minutes: 30, hands: 30 }, { tables: 8, minutes: 30, hands: 40 }];
const val = (a, k) => a[a.indexOf(k) + 1];

test('M6.1 option H: every sustained cash run plays the whole time with the Windows CI minimum hand count (both runners)', () => {
  for (const R of [M61, M6]) for (const fmt of ['cash-6max', 'cash-8max']) for (const c of CI) {
    const a = R.sustainedArgs(fmt, c.tables, c.minutes);
    assert.ok(a.includes('--full-duration'), fmt + ' ' + c.tables + ' tables: --full-duration'); assert.equal(val(a, '--hands'), String(c.hands), 'CI minimum hand count');
    assert.equal(val(a, '--max-minutes'), String(c.minutes)); assert.equal(val(a, '--suite'), 'cash'); assert.equal(val(a, '--tables'), String(c.tables)); assert.equal(val(a, '--faults'), 'all');
    assert.ok(!a.includes('1000000'), 'no 1,000,000-hand target');
  }
  assert.equal(val(M61.sustainedArgs('cash-6max', 2, 5), '--hands'), '4', 'a shorter run scales the minimum down (never up)');
  assert.equal(val(M61.sustainedArgs('cash-6max', 1, 60), '--hands'), '4', 'a longer run keeps the CI minimum');
});

test('M6.1 option H: tournaments run for the requested seconds (stability up to 4 tables, sustained from 5); a fault every max(60 s, run / 8)', () => {
  const a = M61.sustainedArgs('tournament-8max', 2, 10); assert.equal(val(a, '--seconds'), '600'); assert.equal(val(a, '--suite'), 'stability'); assert.ok(!a.includes('--hands')); assert.equal(val(a, '--fault-every-s'), '75');
  const b = M61.sustainedArgs('tournament-6max', 5, 30); assert.equal(val(b, '--suite'), 'sustained'); assert.equal(val(b, '--seconds'), '1800'); assert.equal(val(b, '--fault-every-s'), '225');
  assert.equal(val(M61.sustainedArgs('tournament-8max', 2, 20), '--fault-every-s'), '150');
});

test('M6.1 runner: modes, release record, Milestone 6.1 suites present, unknown modes refused before anything runs', () => {
  assert.deepEqual(Object.keys(M61.MODES).sort(), ['all', 'faults', 'heavy', 'memory', 'performance', 'regression', 'safety', 'startup', 'state', 'sustained', 'targeted', 'windows'].sort());
  assert.deepEqual(M61.MODES.all, ['startup', 'targeted', 'safety', 'state', 'faults', 'performance', 'regression', 'windows']);
  assert.equal(M61.RELEASE_FILE, 'release-0370-m61.json');
  for (const f of [...M61.TARGETED, ...M61.RELEASE_TESTS]) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
  assert.ok(M61.REGRESSION.includes('tests/release-0370m6.test.cjs') && M61.REGRESSION.includes('tests/release-0370m61.test.cjs'));
  const r = cp.spawnSync(process.execPath, [path.join(ROOT, 'tools', 'm61-0370-tests.cjs'), '--mode', 'bogus'], { encoding: 'utf8' }); assert.equal(r.status, 2); assert.match(r.stderr, /Unknown mode bogus/);
  const src = fs.readFileSync(path.join(ROOT, 'tools', 'm61-0370-tests.cjs'), 'utf8');
  assert.match(src, /n >= 8 \? 'tournament-8max' : 'tournament-6max'/, 'heavy: 5 tables six-max, 8 tables eight-max (the Milestone 6 CI failures)');
  assert.match(src, /const min = o\.minutes \|\| 20, runs = \[gameplay\('memory-tournament-8max-2-tables-'/, 'memory: two-table eight-max tournament, 20 minutes by default');
  assert.equal(M61.displayLine({ reported: false, reason: 'not Windows' }), 'not reported (not Windows)');
  assert.equal(M61.displayLine({ reported: true, monitors: [{ width: 3840, height: 2160, scalePercent: 125, primary: true }], pointerSpeed: '10', enhancePointerPrecision: '1' }), '3840 x 2160 at 125 % (primary); Windows pointer speed 10, enhance pointer precision on');
});

test('M6.1 launcher: ASCII with CRLF, H sustained, J memory, K heavy, T targeted, I everything, through the Milestone 6.1 runner', () => {
  const b = fs.readFileSync(path.join(ROOT, 'RUN-0370-MILESTONE6.1-TESTS.cmd')); assert.ok([...b].every((c) => c < 128), 'ASCII'); const s = b.toString('latin1');
  assert.ok(!/[^\r]\n/.test(s), 'CRLF line ends');
  for (const [k, m] of [['A', 'startup'], ['B', 'safety'], ['C', 'state'], ['D', 'faults'], ['E', 'performance'], ['F', 'regression'], ['G', 'windows'], ['H', 'sustained'], ['I', 'all'], ['J', 'memory'], ['K', 'heavy'], ['T', 'targeted']]) assert.ok(s.includes('if /i "%EM_KEY%"=="' + k + '" set "EM_MODE=' + m + '"'), k + ' -> ' + m);
  assert.ok(s.includes('choice /c ABCDEFGHIJKTQ')); assert.ok(s.includes('"%EM_NODE%" "%EM_APP%\\tools\\m61-0370-tests.cjs" --mode %EM_MODE% --out "%EM_OUTROOT%"'));
  assert.ok(s.includes('last-0370m61-run.txt')); assert.ok(s.includes('if not defined EM_INTERACTIVE set "EM_KEY=I"'), 'non-interactive default unchanged: I');
});
