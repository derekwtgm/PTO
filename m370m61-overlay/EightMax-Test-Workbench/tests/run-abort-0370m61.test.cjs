'use strict';
// 0.37.0 Milestone 6.1: a scenario that aborts is kept as a FAILED run with its diagnosis. The local acceptance of 6 December 2026 lost the
// two-table cash run at 350 s to "Error: fixture timeout" with no gameplay metrics and no record of what was awaited. Here the old option H
// invocation (1,000,000 hands, no --full-duration: the harness polls the simulator's hand count) runs on the in-process fixture with a
// fixture timeout injected (--inject-fixture-timeout-s, accepted only with --fake): the run must FAIL, name the awaited event, the table
// windows and processes, the recent fixture output, the active fault and the event-loop lag, write its abort record and keep its metrics.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), cp = require('node:child_process');
const ROOT = path.join(__dirname, '..');

test('M6.1 run abort: an injected fixture timeout in the old option H invocation is a failed run with its diagnosis, abort record and metrics', { timeout: 400000 }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'em-abort61-')), out = path.join(dir, 'r.json'), work = path.join(dir, 'work');
  const r = cp.spawnSync(process.execPath, [path.join(ROOT, 'tools', 'gameplay-acceptance-0362m3.cjs'), '--fake', '--suite', 'cash', '--format', 'cash-6max', '--tables', '2', '--hands', '1000000', '--max-minutes', '1',
    '--faults', 'all', '--fault-every-s', '15', '--inject-fixture-timeout-s', '25', '--out', out, '--work', work], { cwd: ROOT, encoding: 'utf8', timeout: 380000, maxBuffer: 64 << 20 });
  assert.equal(r.status, 1, 'the run fails: ' + (r.stdout || '').slice(-1500) + (r.stderr || '').slice(-800));
  const rep = JSON.parse(fs.readFileSync(out, 'utf8')), sc = rep.scenarios[0], m = sc.metrics;
  assert.equal(sc.status, 'fail'); assert.ok(m, 'metrics kept'); assert.ok(typeof m.completedHands === 'number' && typeof m.actionsConfirmed === 'number', 'gameplay metrics kept');
  const ab = m.aborted; assert.ok(ab, 'the abort is recorded'); assert.equal(ab.code, 'EFIXTURETIMEOUT'); assert.match(ab.error, /^fixture timeout: no 'oracle' reply/);
  assert.ok(ab.atRunS >= 15 && ab.atRunS < 60, 'aborted at ' + ab.atRunS + ' s');
  for (const k of ['awaiting', 'cmd', 'timeoutMs', 'fixture', 'tableWindows', 'eventLoop', 'recentFixtureOutput', 'activeFault', 'at']) assert.ok(k in ab.fixture, 'diagnosis names ' + k);
  assert.ok(ab.fixture.tableWindows.length >= 2 && ab.fixture.tableWindows.every((w) => w.hwnd && w.pid), 'table windows with their processes');
  const ck = sc.checks.find((c) => /^the run reached its planned end/.test(c.name)); assert.ok(ck && ck.pass === false, 'a failing check names the abort');
  assert.ok(m.violations.some((v) => /^run aborted after \d+ s: fixture timeout/.test(v)));
  const files = fs.readdirSync(work).filter((f) => /^abort-.*\.json$/.test(f)); assert.equal(files.length, 1, 'one abort record');
  const rec = JSON.parse(fs.readFileSync(path.join(work, files[0]), 'utf8')); assert.equal(rec.format, 'eightmax-m61-run-abort'); assert.ok(Array.isArray(rec.faultLog) && Array.isArray(rec.slots) && rec.slots.length >= 2);
});
