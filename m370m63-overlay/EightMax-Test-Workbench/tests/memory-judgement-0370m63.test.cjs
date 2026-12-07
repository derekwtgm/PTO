'use strict';
// 0.37.0 Milestone 6.3: CONSISTENT memory judgement (tools/resource-sampler-040.cjs). The Milestone 6.2 report (sections 4.5-4.8) found:
//   - a 10-minute run judged six processes in one run and none in another: a process was judged only if its own samples spanned 600,000 ms;
//   - the harness's working set measured by the two samplers gave 1.587 and 2.676 MB/min "for the same minutes": each split its own
//     samples into thirds and halves by COUNT, and the system sampler's cadence was its interval plus its own work (and drifted);
//   - negative growth was printed "+-29.8 MB";
//   - Windows trims every process's working set a few minutes into a run (trim probe, round 0): the first third falls, the judged half refills.
// Now: the run decides (>= 10 minutes), every process present for the whole sampled run is judged over the SAME time windows, the system
// sampler keeps a fixed cadence and places each sample at the time its processes were read, figures are signed, and the slope's standard
// error and the working-set trims are reported next to the (unchanged) judgement. The limits are unchanged: growth <= 25 % of the first
// third + 64 MB, slope over the second half < 2 MB/min.
const test = require('node:test'), assert = require('node:assert/strict'), cp = require('node:child_process'), EventEmitter = require('node:events');
const RS = require('../tools/resource-sampler-040.cjs');
const MB = 2 ** 20;

test('M6.3 memory: the two samplers of one process agree when they sample the same minutes at different moments and cadences', () => {
  // one working set: 120 MB, trimmed by 40 MB at 150 s, refilled linearly over the next 300 s, a 6 MB garbage-collection sawtooth (37 s)
  const ws = (t) => 120 - (t >= 150000 ? 40 * Math.max(0, 1 - (t - 150000) / 300000) : 0) + 6 * ((t % 37000) / 37000);
  const runMs = 603000, own = [], sys = [];
  for (let t = 0; t <= runMs; t += 5000) own.push({ t, rssMB: ws(t), heapMB: 40 });
  for (let t = 2600; t <= runMs - 4000; t += 5900) sys.push({ rel: t, procs: [{ name: 'node', id: 100, ws: ws(t) * MB, priv: 150 * MB }] });   // late start, drifting cadence
  const r = RS.growthReport({ samples: sys, node: own, harnessPid: 100, intervalMs: 5000 }, runMs);
  const h = r.processes.find((p) => p.id === 100);
  assert.equal(h.judged, true); assert.equal(h.coversRun, true); assert.equal(r.harnessNodeRss.judged, true);
  assert.deepEqual(h.windows.firstThird, r.harnessNodeRss.windows.firstThird, 'the same first third'); assert.deepEqual(h.windows.secondHalf, r.harnessNodeRss.windows.secondHalf, 'the same second half');
  assert.ok(r.harnessSamplers && r.harnessSamplers.informational);
  assert.ok(Math.abs(r.harnessSamplers.slopeDifferenceMBPerMin) < 0.35, 'slopes agree: ' + JSON.stringify(r.harnessSamplers));
  assert.ok(Math.abs(r.harnessSamplers.growthDifferenceMB) < 1.5, 'growth agrees: ' + r.harnessSamplers.growthDifferenceMB);
  // the trim is reported (working set fell, private bytes did not); the judgement itself is unchanged
  assert.equal(h.workingSetTrims.detected, true); assert.ok(h.workingSetTrims.firstAtMs >= 150000 && h.workingSetTrims.firstAtMs < 170000, String(h.workingSetTrims.firstAtMs));
  assert.equal(h.workingSetTrims.deepest.privateBytesChangeMB, 0);
  assert.equal(h.slopeLimitMBPerMin, 2); assert.equal(r.criteria, 'growth <= 25 % of the first third + 64 MB, and slope over the second half < 2 MB/min');
});

test('M6.3 memory: the thirds and the half are time windows of the run (irregular sampling does not move them); limits unchanged', () => {
  // a 3 MB/min leak sampled densely in the first minutes and sparsely later: by count, "the first third" would be the first 2 minutes
  const ser = []; for (let t = 0; t < 120000; t += 1000) ser.push({ t, mb: 200 + 3 * t / 60000 }); for (let t = 120000; t <= 720000; t += 10000) ser.push({ t, mb: 200 + 3 * t / 60000 });
  const g = RS.growthOf(ser, 720000);
  assert.equal(g.judged, true); assert.deepEqual(g.windows.firstThird, [0, 240000]); assert.deepEqual(g.windows.lastThird, [480000, 720000]); assert.deepEqual(g.windows.secondHalf, [360000, 720000]);
  assert.equal(g.slopeMBPerMin, 3); assert.equal(g.slopeStdErrMBPerMin, 0, 'a straight line: no error'); assert.equal(g.ok, false, 'a 3 MB/min slope still fails');
  // growth: mean of minutes 8-12 minus mean of minutes 0-4 = 3 MB/min x 8 minutes
  assert.ok(Math.abs(g.growthMB - 24) < 0.6, String(g.growthMB));
  // a noisy flat series: the slope is near zero, its standard error is reported and is positive
  let x = 7; const rnd = () => { x = (x * 48271) % 2147483647; return x / 2147483647 - 0.5; };
  const noisy = Array.from({ length: 121 }, (_, i) => ({ t: i * 5000, mb: 150 + 20 * rnd() }));
  const n = RS.growthOf(noisy, 600000); assert.equal(n.judged, true); assert.ok(n.slopeStdErrMBPerMin > 0); assert.ok(Math.abs(n.slopeMBPerMin) < 4 * n.slopeStdErrMBPerMin, JSON.stringify([n.slopeMBPerMin, n.slopeStdErrMBPerMin]));
});

test('M6.3 memory: a sampling gap that leaves a window of the run without samples is not judged, and says why', () => {
  // the sampler read the process for the first 5 minutes and once more at the end: present throughout, but its second half has one sample
  const ser = Array.from({ length: 121 }, (_, i) => ({ t: i * 5000, mb: 100 })).filter((p) => p.t < 300000 || p.t === 600000);
  const g = RS.growthOf(ser, 600000); assert.equal(g.coversRun, true); assert.equal(g.judged, false); assert.match(g.reason, /sampling gap/);
});

test('M6.3 memory: report lines are signed (-29.8 MB, never +-29.8 MB); the harness\'s own samples are named when they fail', () => {
  // a process that shrank by 60 MB over the first 7 minutes and then grew steeply (24 MB/min): judged, failing on the slope, growth negative
  const samples = []; for (let i = 0; i <= 125; i++) { const t = i * 5000, mb = t < 420000 ? 200 - t / 7000 : 140 + (t - 420000) / 2500; samples.push({ rel: t, procs: [{ name: 'EightMaxInput', id: 11, ws: mb * MB }] }); }
  const node = Array.from({ length: 126 }, (_, i) => ({ t: i * 5000, rssMB: 100 + i * 0.25, heapMB: 30 }));   // 3 MB/min
  const r = RS.growthReport({ samples, node, harnessPid: 7, intervalMs: 5000 }, 625000);
  const inp = r.processes.find((p) => p.id === 11); assert.equal(inp.ok, false); assert.ok(inp.growthMB < 0, String(inp.growthMB));
  assert.equal(r.failing.length, 2); assert.match(r.failing[0], /^EightMaxInput 11 \[input driver\]: -\d+(\.\d)? MB \(allowed /); assert.ok(!r.failing.some((l) => l.includes('+-')));
  assert.match(r.failing[1], /^harness \(own samples\) 7: \+\d+(\.\d)? MB \(allowed [\d.]+\), 3 MB\/min over 625000 ms$/);
  assert.equal(RS.signed(-29.8), '-29.8'); assert.equal(RS.signed(3.2), '+3.2'); assert.equal(RS.signed(0), '0');
});

test('M6.3 memory: a working-set trim is told from memory the process gave back (private bytes)', () => {
  const t = (n, f) => Array.from({ length: n }, (_, i) => ({ t: i * 5000, mb: f(i) }));
  const trimmed = RS.trimsOf(t(60, (i) => (i < 20 ? 80 : 20)), t(60, () => 70));
  assert.equal(trimmed.detected, true); assert.equal(trimmed.events, 1); assert.equal(trimmed.firstAtMs, 100000); assert.equal(trimmed.deepest.dropMB, 60);
  const freed = RS.trimsOf(t(60, (i) => (i < 20 ? 80 : 20)), t(60, (i) => (i < 20 ? 75 : 15)));
  assert.equal(freed.detected, false, 'private bytes fell with it: memory given back, not a trim');
  assert.equal(RS.trimsOf(t(60, () => 80), null), null, 'no private bytes (not Windows): nothing invented');
});

test('M6.3 memory: the system sampler keeps a fixed cadence and each sample is placed at the time its processes were read', async () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'tools', 'resource-sampler-040.cjs'), 'utf8');
  assert.match(src, /\$sw=\[Diagnostics\.Stopwatch\]::StartNew\(\)/, 'a stopwatch drives the schedule');
  assert.match(src, /\$next=\$k\*INTERVAL/, 'sample k at k x INTERVAL'); assert.ok(!/Start-Sleep -Milliseconds INTERVAL"/.test(src), 'no sleep of a whole interval after the work');
  assert.match(src, /\$t1=\$sw\.ElapsedMilliseconds; \$ts=\[DateTime\]::UtcNow\.ToString\('o'\)/, 'the time is taken before the processes are read');
  assert.match(src, /lagMs=\(\$sw\.ElapsedMilliseconds - \$t1\)/);
  const realSpawn = cp.spawn, plat = Object.getOwnPropertyDescriptor(process, 'platform'); let child = null, script = null;
  try {
    Object.defineProperty(process, 'platform', { value: 'win32' });
    cp.spawn = (exe, args) => { script = args[args.length - 1]; child = new EventEmitter(); child.stdout = new EventEmitter(); child.stdout.setEncoding = () => {}; child.exitCode = null; child.kill = () => { child.exitCode = 0; setImmediate(() => child.emit('exit', 0)); }; return child; };
    const S = RS.start({ intervalMs: 5000 }); assert.ok(child); assert.ok(!script.includes('INTERVAL'), 'every INTERVAL is replaced'); assert.match(script, /\$next=\$k\*5000/);
    const at = performance.now(); child.stdout.emit('data', JSON.stringify({ t: new Date().toISOString(), lagMs: 1200, tick: 0, skipped: 0, procs: [] }) + '\n');
    child.stdout.emit('data', JSON.stringify({ t: new Date().toISOString(), lagMs: 999999, tick: 1, skipped: 0, procs: [] }) + '\n');   // implausible lag: not applied
    await S.stop(); const raw = S.raw(); const recv = performance.now() - at;
    assert.equal(raw.samples.length, 2); assert.ok(raw.samples[0].rel <= raw.samples[1].rel - 1100, 'the first sample is placed 1.2 s before it was received: ' + raw.samples.map((s) => s.rel)); assert.ok(recv >= 0);
  } finally { cp.spawn = realSpawn; Object.defineProperty(process, 'platform', plat); }
});

test('M6.3 memory: a process id that Windows reused is two processes (start time, or absence from the samples in between)', () => {
  // Milestone 6.2 run 47796892409 (t6-1x10-b): a table window closed after 100 s and one reopened at 597 s got the same process id; as one
  // series it spanned the whole run and would now be judged (with a meaningless slope). Each lifetime is a process of its own.
  const S = (withStart) => { const out = []; for (let i = 0; i <= 121; i++) { const t = i * 5000, procs = [{ name: 'EightMaxWorkbench', id: 10, ws: 200 * MB, ...(withStart ? { startMs: 1000 } : {}) }];
    if (t <= 100000) procs.push({ name: 'EightMaxTestTable', id: 4172, ws: 40 * MB, ...(withStart ? { startMs: 5000 } : {}) });
    if (t >= 597000) procs.push({ name: 'EightMaxTestTable', id: 4172, ws: 46 * MB, ...(withStart ? { startMs: 597000 } : {}) });
    out.push({ rel: t, procs }); } return out; };
  for (const withStart of [true, false]) {
    const r = RS.growthReport({ samples: S(withStart), node: [], intervalMs: 5000 }, 605000);
    const w = r.processes.filter((p) => p.id === 4172); assert.equal(w.length, 2, 'two lifetimes (' + (withStart ? 'start time' : 'absence') + ')');
    assert.ok(w.every((p) => !p.judged), 'neither was present throughout'); assert.equal(r.judgedProcesses, 1, 'only the host is judged');
    assert.equal(w[0].lastMs, 100000); assert.equal(w[1].firstMs, 600000);
    if (withStart) assert.deepEqual(w.map((p) => p.startMs), [5000, 597000]); else assert.match(w[1].role, /process id reused: lifetime 2/);
  }
  // one missing sample is not a new process (a sample that did not list it once)
  const one = S(false).map((x) => (x.rel === 300000 ? { rel: x.rel, procs: x.procs.filter((p) => p.id !== 10) } : x));
  assert.equal(RS.growthReport({ samples: one, node: [], intervalMs: 5000 }, 605000).processes.filter((p) => p.id === 10).length, 1);
  assert.match(require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'tools', 'resource-sampler-040.cjs'), 'utf8'), /startMs=\$st;/, 'the sampler records each process start time');
});
