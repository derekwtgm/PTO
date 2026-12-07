'use strict';
// 0.37.0 Milestone 6.2: one-table memory slope. On the local PC (3840 x 2160, 125 %) the gameplay harness grew 4.581 MB/min in the
// one-table tournament and 4.777 MB/min in one-table cash (limit < 2 MB/min). A heap snapshot of a self-check run showed every RETIRED
// simulator table still reachable - from the run's scope (tables / watched / runs) - and each one holding its last three captured frames
// (the latest reading's, the confirmation's and the decision's; 800 x 500 x 4 bytes = 1.5 MB each). A one-table tournament retires a
// table at every tournament end and at every close-reopen fault, so the kept frames grew with the number of tournaments played. On the
// Windows CI runs of Milestone 6.1 the harness's COMMITTED memory (private bytes) grew in every workload, most in the one-table
// tournament, while the working set it is judged on was trimmed by Windows and hid it.
// Now: a disposed table drops its frames (the evidence of an unconfirmed input keeps its own copy); the harness lets go of a table once it
// is stopped, its run settled, disposed and graded (Scope.forget), keeping a compact summary for the failure dump; a table whose run did
// not settle is kept so cleanup still stops it. The sampler adds diagnostic views (private bytes per process, memory after each major
// collection) - the judgement and its limits are unchanged.
const test = require('node:test'), assert = require('node:assert/strict'), path = require('path'), fs = require('fs'), os = require('os'), cp = require('child_process');
const SC = require('../src/simulator-controls.js'), SP = require('../src/simulator-profiles.js'), SCH = require('../src/input-scheduler.js'), XA = require('../src/execution-adapters.js');
const LC = require('../src/window-lifecycle.js'), RS = require('../tools/resource-sampler-040.cjs'), M2 = require('../tools/lifecycle-acceptance-0362m2.cjs');
const { lifecycleHost, TOKEN, SHA } = require('./lifecycle-host-fixture.cjs'), sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function rig(host) {
  const api = new SC.HostApi({ token: TOKEN, fetch: host.fetch }), session = SC.hostSession(api), sched = new SCH.InputScheduler({ maxQueue: 8, onCancel: () => session.request('cancel-all') });
  const auth = SC.authorizations({ environment: 'memory-test', approvedBy: 'unit test', exeFileName: 'EightMaxTestTable.exe', exeSha256: SHA }), profile = SP.fixtureProfile({ exeSha256: SHA });
  const rec = new XA.DiagnosticsRecorder({ max: 5000 });
  const tables = [...host.tables.values()].map((t) => new SC.SimulatorTable({ id: t.id, window: { hwnd: t.hwnd, pid: t.pid, title: 'EightMax Test Table ' + String(t.id).padStart(2, '0'), client: t.client },
    identity: LC.identityOf({ hwnd: t.hwnd, pid: t.pid, processStart: t.processStart, className: t.className, exe: t.exe, client: t.client, dpiScale: 1 }, { exeSha256: SHA }),
    profile, api, session, scheduler: sched, qaAuthorization: auth.qa, recorder: rec, allowScripted: true, seed: 3, timing: { postClickSettleMs: 0 },
    options: { decisionWindowMs: 10000, pollMs: 5, idlePollMs: 5, postActionTimeoutMs: 800, stopOnPause: false, retryBaseMs: 40, retryMaxMs: 320, identityCheckMs: 5000 } }));
  return { tables, sched };
}
async function runUntil(t, pred, ms) { const end = performance.now() + ms; while (!t.stopped && performance.now() < end && !pred()) { const r = await t.step(); if (r.kind === 'lost' || r.kind === 'paused') break; if (r.kind !== 'acted') await sleep(5); } }

test('M6.2 memory: a disposed table lets go of its captured frames; the evidence of an unconfirmed input keeps its own frames', async () => {
  const host = lifecycleHost(1), b = rig(host), [t] = b.tables;
  try {
    await runUntil(t, () => t.m.confirmed >= 2, 8000);
    assert.ok(t.m.confirmed >= 2, 'the table played');
    assert.ok(t._lastImage && t._lastImage.data && t._lastImage.data.length === t._lastImage.width * t._lastImage.height * 4, 'a full frame is held while the table is live');
    assert.ok(t._confirmImage, 'the confirmation frame is held while the table is live');
    // an evidence record as _recordUnconfirmed keeps it (non-enumerable images: before / after)
    const rec = { table: 1, seq: 1 }; const before = t._decisionImage || t._lastImage, after = t._confirmImage; Object.defineProperty(rec, 'images', { value: { before, after }, enumerable: false, writable: true }); t.unconfirmed.push(rec);
    t.stop('test'); t.dispose();
    assert.equal(t._lastImage, null); assert.equal(t._confirmImage, null); assert.equal(t._decisionImage, null);
    assert.equal(t.unconfirmed[0].images.before, before, 'the evidence keeps its frames'); assert.equal(t.unconfirmed[0].images.after, after);
    assert.equal(t.unconfirmed[0].images.after.data.length, after.width * after.height * 4, 'intact');
  } finally { t.stop(); host.dispose(); }
});

test('M6.2 memory: Scope.forget lets go of a finished table (tables, watched, runs) and keeps a compact summary for the failure dump', async () => {
  const sc = new M2.Scope('unit'), outer = new M2.Scope('outer');
  const mk = (id) => ({ id, win: { hwnd: '0x' + id }, lc: { state: 'TARGET_LOST', cause: { kind: 'stopped' } }, gameplay: { code: 'stopped' }, engine: { trackingStatus: () => ({ status: 'tracking', hand: 3 }), tournamentStatus: () => null, rejections: [{ code: 'frame-mismatch' }] }, m: { confirmed: 7, note: 'x' }, _lastConfirm: null, stop() {}, dispose() {}, big: new Uint8Array(1024) });
  const a = mk(1), b = mk(2), runA = Promise.resolve(), runB = new Promise(() => {});
  sc.table(a); sc.run(runA); outer.watch(a); sc.table(b); sc.run(runB); outer.watch(b);
  assert.equal(sc.forget(a, runA, 'done'), true); outer.forget(a, null, 'done');
  assert.deepEqual(sc.tables, [b]); assert.deepEqual(sc.runs, [runB]); assert.deepEqual(outer.watched, [b]);
  assert.equal(sc.forget(b, runB, 'timeout'), false, 'a table whose run did not settle is kept (cleanup still stops it and waits)');
  assert.deepEqual(sc.tables, [b]); assert.deepEqual(sc.runs, [runB]);
  const d = M2.diagnosticsDump(sc);
  assert.deepEqual(d.tables.map((x) => x.table), [2], 'live tables as before');
  assert.equal(d.retiredTables.length, 1); const r = d.retiredTables[0];
  assert.equal(r.table, 1); assert.equal(r.as, 'retired'); assert.equal(r.lifecycle, 'TARGET_LOST'); assert.deepEqual(r.tracking, { status: 'tracking', hand: 3 }); assert.deepEqual(r.counts, { confirmed: 7 }); assert.deepEqual(r.rejections, [{ code: 'frame-mismatch' }]);
  assert.equal(JSON.stringify(r).includes('big'), false, 'a copy of what the dump reads - no reference to the table');
  a.engine.rejections.push({ code: 'later' }); assert.equal(d.retiredTables[0].rejections.length, 1, 'the summary is a copy');
  // bounded
  for (let i = 0; i < M2.Scope.MAX_RETIRED + 5; i++) { const t = mk(100 + i); sc.table(t); sc.forget(t, null, 'done'); }
  assert.equal(sc.retired.length, M2.Scope.MAX_RETIRED); assert.equal(sc.retiredDropped, 6); assert.equal(sc.retired[sc.retired.length - 1].table, 100 + M2.Scope.MAX_RETIRED + 4);
  assert.equal(M2.diagnosticsDump(sc).retiredTablesDropped, 6);
});

test('M6.2 memory: private bytes and the memory after each major collection are reported for information; the judgement is unchanged', () => {
  // the harness: working set flat (judged: ok), private bytes +3 MB/min (reported, not judged)
  const samples = []; for (let i = 0; i <= 125; i++) samples.push({ rel: i * 5000, procs: [{ name: 'node', id: 100, ws: 120 * 2 ** 20, priv: (100 + i * 0.25) * 2 ** 20, script: 'gameplay-acceptance-0362m3.cjs' }, { name: 'EightMaxInput', id: 11, ws: (30 + i * 0.25) * 2 ** 20, priv: 20 * 2 ** 20 }] });
  const node = Array.from({ length: 126 }, (_, i) => ({ t: i * 5000, rssMB: 120, heapMB: 30 }));
  const gcFloor = Array.from({ length: 200 }, (_, i) => ({ t: i * 3125, rssMB: 110, heapMB: 25, heapTotalMB: 50, externalMB: 20 + i * 0.05, arrayBuffersMB: 18 + i * 0.05 }));
  const r = RS.growthReport({ samples, node, harnessPid: 100, intervalMs: 5000, gcFloor, gcFloorStride: 1 }, 625000);
  const h = r.processes.find((p) => p.id === 100), inp = r.processes.find((p) => p.id === 11);
  assert.equal(h.ok, true, 'judged on the working set, as before'); assert.equal(h.privateBytes.informational, true); assert.equal(h.privateBytes.slopeMBPerMin, 3);
  assert.equal(inp.ok, false, 'a growing working set still fails'); assert.equal(inp.slopeMBPerMin, 3); assert.equal(inp.privateBytes.slopeMBPerMin, 0);
  assert.equal(r.ok, false); assert.equal(r.failing.length, 1); assert.match(r.failing[0], /^EightMaxInput 11 \[input driver\]/);
  assert.equal(r.harnessNodeAfterMajorGc.informational, true); assert.equal(r.harnessNodeAfterMajorGc.records, 200); assert.equal(r.harnessNodeAfterMajorGc.arrayBuffers.slopeMBPerMin, 0.96); assert.equal(r.harnessNodeAfterMajorGc.heapUsed.slopeMBPerMin, 0);
  assert.equal(r.criteria, 'growth <= 25 % of the first third + 64 MB, and slope over the second half < 2 MB/min', 'criteria unchanged');
  assert.equal(h.slopeLimitMBPerMin, 2);
  // without private bytes (non-Windows samples) and without collections: no informational view, nothing invented
  const r2 = RS.growthReport({ samples: samples.map((s) => ({ rel: s.rel, procs: s.procs.map((p) => ({ name: p.name, id: p.id, ws: p.ws })) })), node }, 625000);
  assert.equal(r2.processes[0].privateBytes, null); assert.equal(r2.harnessNodeAfterMajorGc, null);
});

test('M6.2 memory: the sampler records the memory after major collections (bounded) next to its interval samples', async () => {
  const s = RS.start({ intervalMs: 1000, system: false });
  const keep = []; for (let i = 0; i < 30; i++) { keep.push(new Uint8Array(4 * 2 ** 20)); if (keep.length > 3) keep.shift(); }
  if (global.gc) global.gc(); else { const v8 = require('v8'), vm = require('vm'); v8.setFlagsFromString('--expose-gc'); vm.runInNewContext('gc')(); }
  await sleep(50); await s.stop(); const raw = s.raw();
  assert.ok(Array.isArray(raw.gcFloor)); assert.ok(raw.gcFloor.length >= 1, 'at least the forced major collection'); assert.equal(raw.gcFloorStride, 1);
  for (const k of ['t', 'rssMB', 'heapMB', 'heapTotalMB', 'externalMB', 'arrayBuffersMB']) assert.ok(Number.isFinite(raw.gcFloor[0][k]), k);
  const n = raw.node[raw.node.length - 1]; for (const k of ['heapTotalMB', 'externalMB', 'arrayBuffersMB']) assert.ok(Number.isFinite(n[k]), k); assert.ok(n.gc && n.gc.major >= 1);
});

test('M6.2 memory: a one-table self-check run lets go of every retired table (tournament ends and closed windows)', { timeout: 300000 }, () => {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'em-m62-mem-')), 'run.json');
  const r = cp.spawnSync(process.execPath, [path.join(__dirname, '..', 'tools', 'gameplay-acceptance-0362m3.cjs'), '--fake', '--suite', 'stability', '--format', 'tournament-8max', '--tables', '1', '--seconds', '75', '--faults', 'all', '--fault-every-s', '12', '--out', out], { encoding: 'utf8', timeout: 280000 });
  assert.ok(fs.existsSync(out), 'report written: ' + (r.stderr || '').slice(-400));
  const m = JSON.parse(fs.readFileSync(out, 'utf8')).scenarios[0].metrics, m40 = (m.measurements || {}).m40 || {}, rt = m40.retiredTables;
  assert.ok(rt, 'retirement recorded'); assert.ok(m.tournamentsStarted >= 3, 'several tables retired: ' + m.tournamentsStarted);
  assert.equal(rt.kept, 0, 'no retired table kept'); assert.ok(rt.released >= m.tournamentsStarted - 1, JSON.stringify(rt) + ' vs ' + m.tournamentsStarted + ' tournaments');
  assert.ok(m40.memoryGrowth && m40.memoryGrowth.harnessNodeAfterMajorGc && m40.memoryGrowth.harnessNodeAfterMajorGc.informational === true, 'the after-collection view is reported');
  assert.equal(m40.heapSnapshots, null, 'no heap snapshot unless a diagnosis run asks for one');
});

// ---- 0.37.0 M6.2, second round (Windows CI run 47751370319: the failing 10-minute one-table runs) ----
const flatFrame = (w, h, seed) => { const d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = (y * w + x) * 4, band = ((x >> 6) + (y >> 5) + seed) % 5; d[k] = 20 + band * 40; d[k + 1] = 90 + band * 20; d[k + 2] = 40 + band * 10; d[k + 3] = 255; } return { width: w, height: h, data: d }; };
const withImages = (rec, images) => { Object.defineProperty(rec, 'images', { value: images, enumerable: false, writable: true }); return rec; };

test('M6.2 memory: an unconfirmed input keeps its frames as PNG from the moment the record is made (lossless); the raw frames are let go; the evidence files are the same', () => {
  const EF = require('../tools/evidence-frames-0370m62.cjs'), IC = require('../src/image-codec.js');
  const before = flatFrame(800, 500, 1), after = flatFrame(800, 500, 2), rec = withImages({ table: 1, seq: 1 }, { before, after });
  const e = EF.keepEvidenceFrames({ rec, table: 1, generation: 0 });
  assert.equal(rec.images, null, 'the record no longer holds the raw frames (1.5 MB each at 800 x 500)');
  for (const [k, img] of [['before', before], ['after', after]]) {
    const png = EF.evidencePng(e, k); assert.ok(Buffer.isBuffer(png), k); assert.ok(png.length * 20 < img.data.length, k + ': ' + png.length + ' bytes kept');
    assert.deepEqual(png, Buffer.from(IC.encodePng(img)), k + ': the same bytes the end-of-run writer always encoded');
    const back = IC.decodePng(png); assert.equal(back.width, 800); assert.equal(back.height, 500); assert.equal(Buffer.compare(Buffer.from(back.data.buffer, back.data.byteOffset, back.data.byteLength), Buffer.from(img.data.buffer)), 0, k + ': lossless');
  }
  assert.ok(!('images' in JSON.parse(JSON.stringify(e.rec))), 'the record itself (written as JSON) is unchanged: images were never part of it');
  const old = withImages({ table: 2 }, { before, after: null });   // a record without PNG bytes: encoded at the end, as before
  assert.deepEqual(EF.evidencePng({ rec: old }, 'before'), Buffer.from(IC.encodePng(before))); assert.equal(EF.evidencePng({ rec: old }, 'after'), null);
  const bad = { width: 10, height: 10, data: null }, kept = withImages({ table: 3 }, { before: bad });
  EF.keepEvidenceFrames({ rec: kept }); assert.ok(kept.images && kept.images.before === bad, 'a frame that cannot be encoded keeps its raw copy (evidence first)');
  assert.equal(EF.keepEvidenceFrames({ rec: { table: 4 } }).png, undefined, 'a record without frames is left as it is');
  const ga = fs.readFileSync(path.join(__dirname, '..', 'tools', 'gameplay-acceptance-0362m3.cjs'), 'utf8');
  assert.match(ga, /unconfirmed\.push\(EF\.keepEvidenceFrames\(\{ rec: u,/, 'the multi-table run encodes each record when it is made'); assert.match(ga, /const png = EF\.evidencePng\(u, k\)/, 'and writes those bytes at the end');
});

test('M6.2 memory: the multi-table diagnostics recorder keeps 2 000 events - every event the failure dump writes (its last 1 500) and every count are the same as with 50 000', () => {
  const EF = require('../tools/evidence-frames-0370m62.cjs'); assert.equal(EF.DIAG_KEEP, 2000);
  let tick = 0; const clock = () => tick, a = new XA.DiagnosticsRecorder({ max: EF.DIAG_KEEP, clock }), b = new XA.DiagnosticsRecorder({ max: 50000, clock });
  for (let i = 0; i < 7800; i++) { tick = i * 154; const st = ['decision', 'execution', 'ack', 'state', 'gameplay'][i % 5]; for (const r of [a, b]) r.record(1 + (i % 2), st, { kind: 'k' + (i % 7), n: i }); }
  assert.equal(b.events.length, 7800, 'a 20-minute run (6.5 events a second) kept every event'); assert.equal(a.events.length, 2000);
  assert.deepEqual(a.events.slice(-1500), b.events.slice(-1500), 'the events the dump writes'); assert.deepEqual(a.counts, b.counts); assert.deepEqual(a.failureTotals, b.failureTotals);
  const lc = fs.readFileSync(path.join(__dirname, '..', 'tools', 'lifecycle-acceptance-0362m2.cjs'), 'utf8'); assert.match(lc, /events: r\.events\.slice\(-1500\)/, 'the failure dump writes the last 1 500');
  const ga = fs.readFileSync(path.join(__dirname, '..', 'tools', 'gameplay-acceptance-0362m3.cjs'), 'utf8'); assert.match(ga, /new XA\.DiagnosticsRecorder\(\{ max: EF\.DIAG_KEEP \}\)/);
});

test('M6.2 memory: the gameplay harness runs with its young generation pinned - a quiet period then no longer shrinks it (V8 default: 32 MB -> 1 MB); the flags are recorded with the samples', { timeout: 90000 }, () => {
  const R = require('../tools/m62-0370-tests.cjs'); assert.deepEqual([...R.HARNESS_NODE_FLAGS], ['--min-semi-space-size=16', '--max-semi-space-size=16']);
  const src = fs.readFileSync(path.join(__dirname, '..', 'tools', 'm62-0370-tests.cjs'), 'utf8');
  assert.match(src, /\[process\.execPath, \.\.\.HARNESS_NODE_FLAGS, path\.join\(APP, 'tools', 'gameplay-acceptance-0362m3\.cjs'\)/, 'every gameplay part of the Milestone 6.2 runner');
  // play (the young generation grows to its maximum), a quiet period longer than V8's 5 s allocation-rate window (a minimised one-table
  // run: nothing is captured), then the first full collection - as in the failing runs at 225 s. A young collection opens the quiet
  // period, so V8's allocation-rate sample at the full collection holds only what the quiet period allocated: without it the bytes the
  // burst allocated after its last young collection count towards the quiet period, and on a loaded machine (V8 runs its young
  // collection as a task, which then runs late) that tail exceeded V8's 1 000 bytes/ms threshold over 6.5 s - the V8 default then did not
  // shrink and this control arm failed (local full suite, 4 test files at once: 1 of 3 runs). The judged harness runs are unaffected.
  const script = "const v8 = require('v8'), RS = require('./tools/resource-sampler-040.cjs'); const ns = () => Math.round(v8.getHeapSpaceStatistics().find((x) => x.space_name === 'new_space').space_size / 2 ** 20);" +
    "const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); let keep = [], sink = 0; const burst = () => { const a = []; for (let i = 0; i < 6000; i++) a.push({ i, v: [i] }); keep.push(a); if (keep.length > 6) keep.shift(); sink += a.length; };" +
    "(async () => { const s = RS.start({ intervalMs: 1000, system: false }); for (let i = 0; i < 200; i++) { burst(); await sleep(5); } global.gc({ type: 'minor', execution: 'sync' }); const grown = ns(); for (let i = 0; i < 65; i++) { sink += [i].length; await sleep(100); }" +
    " global.gc({ type: 'major', execution: 'sync' }); const afterQuiet = ns(); const raw = s.raw(); await s.stop(); console.log(JSON.stringify({ grown, afterQuiet, runtime: raw.runtime })); })();";
  const run = (flags) => JSON.parse(cp.execFileSync(process.execPath, ['--expose-gc', ...flags, '-e', script], { encoding: 'utf8', cwd: path.join(__dirname, '..'), timeout: 40000 }).trim().split('\n').pop());
  const d = run([]), p = run([...R.HARNESS_NODE_FLAGS]);
  assert.ok(d.grown >= 16 && d.afterQuiet < 16, 'V8 default (the cause): the young generation shrinks after a quiet period: ' + JSON.stringify(d));
  assert.ok(p.grown >= 16 && p.afterQuiet >= 16, 'pinned: it keeps at least one 16 MB semi-space: ' + JSON.stringify(p));
  assert.equal(p.runtime.youngGenerationPinned, true); assert.deepEqual(p.runtime.v8Flags, [...R.HARNESS_NODE_FLAGS]); assert.equal(d.runtime.youngGenerationPinned, false); assert.deepEqual(d.runtime.v8Flags, []);
  const rs = fs.readFileSync(path.join(__dirname, '..', 'tools', 'resource-sampler-040.cjs'), 'utf8'); assert.match(rs, /harnessRuntime: raw\.runtime \|\| null/, 'the growth report names the configuration');
  assert.match(rs, /allowedMB = .*first \* 0\.25 \+ 64|first \* 0\.25 \+ 64/, 'the limits are unchanged'); assert.match(rs, /slope < 2/, 'the slope limit is unchanged');
});
