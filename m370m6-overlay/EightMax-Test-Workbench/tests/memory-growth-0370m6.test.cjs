'use strict';
// 0.37.0 Milestone 6: the memory-growth judgement of sustained runs (acceptance criteria C) - tools/resource-sampler-040.cjs growthOf /
// growthReport. A steady process passes, a 0.5 MB-per-sample leak fails on the slope, a large step fails on growth, and a run shorter than
// 10 minutes is recorded but NEVER reported as a pass (judged:false).
const test = require('node:test'), assert = require('node:assert/strict'), RS = require('../tools/resource-sampler-040.cjs');
const ser = (n, stepMs, f) => Array.from({ length: n }, (_, i) => ({ t: i * stepMs, mb: f(i) }));

test('M6 memory growth: steady passes; a slow leak fails on the slope; a large step fails on growth; short runs are not judged', () => {
  const flat = RS.growthOf(ser(120, 10000, (i) => 300 + Math.sin(i) * 8), 1200000); assert.equal(flat.judged, true); assert.equal(flat.ok, true);
  const leak = RS.growthOf(ser(120, 10000, (i) => 300 + i * 0.5), 1200000); assert.equal(leak.judged, true); assert.equal(leak.ok, false); assert.ok(leak.slopeMBPerMin >= 2.9 && leak.slopeMBPerMin <= 3.1, String(leak.slopeMBPerMin));
  const step = RS.growthOf(ser(120, 10000, (i) => (i < 60 ? 200 : 400)), 1200000); assert.equal(step.ok, false); assert.ok(step.growthMB > step.allowedMB);
  const short = RS.growthOf(ser(30, 2000, (i) => 200), 60000); assert.equal(short.judged, false); assert.match(short.note, /not judged/);
  const late = RS.growthOf(ser(20, 10000, () => 100).map((x) => ({ ...x, t: x.t + 1100000 })), 1300000); assert.equal(late.judged, false, 'a process that lived for a fraction of the run is not judged');
});

test('M6 memory growth: the report judges each long-lived process separately and the run fails if any judged one fails', () => {
  const samples = []; for (let i = 0; i < 130; i++) samples.push({ rel: i * 10000, procs: [{ name: 'EightMaxWorkbench', id: 10, ws: (250 + Math.sin(i) * 4) * 2 ** 20 }, { name: 'EightMaxInput', id: 11, ws: (40 + i * 0.6) * 2 ** 20 }, ...(i > 100 ? [{ name: 'EightMaxTestTable', id: 50, ws: 80 * 2 ** 20 }] : [])] });
  const r = RS.growthReport({ samples, node: [] }, 1300000);
  assert.equal(r.judgedProcesses, 2, 'the short-lived table window is not judged'); assert.equal(r.ok, false); assert.equal(r.failing.length, 1); assert.match(r.failing[0], /^EightMaxInput 11/);
});
