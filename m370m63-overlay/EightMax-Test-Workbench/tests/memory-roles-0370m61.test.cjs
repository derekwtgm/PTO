'use strict';
// 0.37.0 Milestone 6.1: memory sampling by role. The local two-table tournament of 6 December 2026 failed on "node PID 33324: +23.5 MB,
// 2.975 MB/min" while the harness's own series (2.516 MB/min) was "not judged" - nobody could tell which Node process 33324 was, and the
// harness's series began at the first 5-second tick, so a 10-minute run spanned just under 10 minutes. Now: every sampled process carries a
// role (the harness's map, the parent of the harness, the script a node process runs, the Workbench executable), every series reports its
// exact first / last sample and span in milliseconds, the harness samples itself at t = 0, and the raw samples are returned for the record.
// The limits are unchanged: growth <= 25 % of the first third + 64 MB, slope < 2 MB/min, judged from 10 minutes of samples.
const test = require('node:test'), assert = require('node:assert/strict'), RS = require('../tools/resource-sampler-040.cjs');

test('M6.1 memory roles: every process is labelled; the failing line names the role; exact spans; limits unchanged', () => {
  const samples = []; for (let i = 0; i <= 125; i++) samples.push({ rel: i * 5000, procs: [
    { name: 'node', id: 100, ws: (90 + i * 0.25) * 2 ** 20, ppid: 99, script: 'gameplay-acceptance-0362m3.cjs' },   // the harness: 3 MB/min
    { name: 'node', id: 99, ws: 60 * 2 ** 20, ppid: 10, script: 'm61-0370-tests.cjs' },
    { name: 'node', id: 200, ws: 70 * 2 ** 20, ppid: 100, script: 'test-table-035.cjs' },
    { name: 'node', id: 300, ws: 40 * 2 ** 20, ppid: 1, script: '' },
    { name: 'EightMaxInput', id: 11, ws: 30 * 2 ** 20 }, { name: 'EightMaxTestTable', id: 51, ws: 50 * 2 ** 20 }] });
  const roles = new Map([[200, 'simulator fixture (test-table-035, fixture 1)'], [51, 'simulator window table 1']]);
  const r = RS.growthReport({ samples, node: [], harnessPid: 100, harnessParentPid: 99, intervalMs: 5000 }, 625000, roles);
  const by = (id) => r.processes.find((p) => p.id === id);
  assert.equal(by(100).role, 'harness (this process)'); assert.equal(by(99).role, 'parent of the harness (test runner)'); assert.equal(by(200).role, 'simulator fixture (test-table-035, fixture 1)');
  assert.equal(by(300).role, 'unlabelled node'); assert.equal(by(11).role, 'input driver'); assert.equal(by(51).role, 'simulator window table 1');
  assert.equal(by(100).spanMs, 625000); assert.equal(by(100).firstMs, 0); assert.equal(by(100).lastMs, 625000); assert.equal(by(100).maxGapMs, 5000);
  assert.equal(r.ok, false); assert.equal(r.failing.length, 1); assert.match(r.failing[0], /^node 100 \[harness \(this process\)\]: \+[\d.]+ MB \(allowed [\d.]+\), 3 MB\/min over 625000 ms$/);
  assert.equal(by(100).slopeLimitMBPerMin, 2, 'slope limit unchanged'); assert.equal(by(99).ok, true);
  assert.equal(RS.roleOf({ name: 'node', id: 7, script: 'm6-0370-tests.cjs' }, null, {}), 'test runner (Milestone 6)');
});

// 0.37.0 M6.3: the RUN decides whether memory is judged (at least 10 minutes), and every process present for the whole sampled run is
// judged. Under the Milestone 6.1 rule a process was judged only if its own samples spanned 600,000 ms, so a process present throughout a
// 10-minute run whose sampler happened to span 594,000 ms was not judged (Milestone 6.2 report, section 4.8: six processes judged in one
// run, none in another). That process is judged now; a process that was present for part of the run, and any run under 10 minutes, are
// still named as not judged, with the span. The limits are unchanged.
test('M6.1 memory roles: judged from exactly 10 minutes of samples; a shorter span is named as not judged with its span', () => {
  const ser = (spanMs, t0 = 0) => Array.from({ length: 121 }, (_, i) => ({ t: t0 + i * spanMs / 120, mb: 100 }));
  assert.equal(RS.growthOf(ser(600000), 600000).judged, true, '10.0 minutes of samples are judged');
  const whole = RS.growthOf(ser(594000), 600000); assert.equal(whole.judged, true, 'present for the whole run: judged (M6.3)'); assert.equal(whole.coversRun, true); assert.equal(whole.spanMs, 594000);
  const part = RS.growthOf(ser(400000, 200000), 600000); assert.equal(part.judged, false, 'present for 400 of 600 s: not judged'); assert.equal(part.spanMs, 400000); assert.match(part.note, /not judged/);
  const shortRun = RS.growthOf(ser(540000), 540000); assert.equal(shortRun.judged, false, 'a 9-minute run is not judged'); assert.match(shortRun.note, /run shorter than 10 minutes/);
  const r = RS.growthReport({ samples: ser(594000).map((x) => ({ rel: x.t, procs: [{ name: 'EightMaxWorkbench', id: 5, ws: 100 * 2 ** 20 }] })), node: [] }, 600000);
  assert.equal(r.judgedProcesses, 1);
  const r2 = RS.growthReport({ samples: ser(594000).map((x) => ({ rel: x.t, procs: x.t >= 200000 ? [{ name: 'EightMaxWorkbench', id: 5, ws: 100 * 2 ** 20 }, { name: 'EightMaxTestTable', id: 51, ws: 50 * 2 ** 20 }] : [{ name: 'EightMaxWorkbench', id: 5, ws: 100 * 2 ** 20 }] })), node: [] }, 600000);
  assert.equal(r2.judgedProcesses, 1); assert.match(r2.notJudged[0], /^simulator window 51 \(.*span 39\d{4} ms\)$/);
});

test('M6.1 memory roles: the harness samples itself at t = 0 and returns its raw samples with the interval and its own process id', async () => {
  const s = RS.start({ intervalMs: 1000, system: false }); const raw0 = s.raw(); assert.equal(raw0.node.length, 1); assert.equal(raw0.node[0].t, 0);
  await s.stop(); const raw = s.raw(); assert.equal(raw.harnessPid, process.pid); assert.equal(raw.intervalMs, 1000); assert.ok(raw.node.length >= 2); assert.ok(typeof raw.startedAt === 'string');
});
