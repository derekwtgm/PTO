'use strict';
// 0.37.0 Milestone 6.2 (development round 7): the stores the gameplay harness keeps for a whole run, kept as numbers.
// The final Windows run of the 6.2 release candidate (47787250955) failed the harness memory slope in 3 of its 10 one-table 10-minute runs
// (2.329, 2.795 and 3.137 MB/min; limit < 2). Its harness kept growing its LIVE data by about 0.3-0.6 MB/min (heap after each major
// collection; heap snapshots: an object per completed action in the action-timeline store, about 2.3 KB; an object per host request in
// the harness's request log, about 190 bytes; the parsed resource samples), and its committed memory grew about 2-2.7 times as fast.
// Now the timeline store keeps one row of numbers per action (summary() returns exactly what it returned), the request log one row of
// numbers per request (every check reads exactly the entries it read) and the resource samples go to a file in the work folder as they are
// taken (the raw samples written at the end are exactly what was kept in memory). The judgement, its limits and the raw samples are
// unchanged; these tests compare each compact store with the object store it replaces.
const test = require('node:test'), assert = require('node:assert/strict'), path = require('path'), fs = require('fs'), os = require('os'), cp = require('child_process'), v8 = require('v8'), vm = require('vm');
const TL = require('../src/action-timeline.js'), M2 = require('../tools/lifecycle-acceptance-0362m2.cjs'), LC = require('../src/window-lifecycle.js');

/** The Milestone 4.0 - 6.2 round 6 object store, verbatim (the reference the compact store must match). */
class ObjectAggregator {
  constructor(o = {}) { this.max = o.max || 20000; this.items = []; this.dropped = 0; }
  add(tl, outcome) { if (!tl || tl.closed) return; tl.closed = true; const rec = { table: tl.table, outcome: outcome || null, d: tl.durations(), driver: tl.info.driver || null, info: { guardMs: tl.info.driver ? tl.info.driver.guardMs : undefined } }; this.items.push(rec); if (this.items.length > this.max) { this.items.shift(); this.dropped++; } return rec; }
  summary(o = {}) {
    const filter = o.outcome ? (r) => r.outcome === o.outcome : () => true, items = this.items.filter(filter), byTable = new Map();
    for (const r of items) { if (!byTable.has(r.table)) byTable.set(r.table, []); byTable.get(r.table).push(r); }
    const sum = (list) => { const out = { actions: list.length }; for (const k of TL.INTERVAL_NAMES) { const s = TL.stats(list.map((r) => r.d[k])); if (s.n) out[k] = s; }
      const drv = list.map((r) => r.driver).filter(Boolean); if (drv.length) { out.driver = {}; for (const k of ['queueMs', 'checkMs', 'moveMs', 'postMoveMs', 'preClickMs', 'focusMs', 'guardMs', 'holdMs', 'drainMs', 'totalMs', 'transportMs']) { const s = TL.stats(drv.map((x) => Number(x[k]))); if (s.n) out.driver[k] = s; } }
      return out; };
    const perTable = {}; for (const [t, list] of [...byTable.entries()].sort((a, b) => a[0] - b[0])) perTable[t] = sum(list);
    return { format: 'eightmax-action-timeline-summary', version: 1, stages: TL.STAGES.map(([id, label]) => ({ id, label })), intervals: TL.INTERVALS.map(([id, from, to, meaning]) => ({ id, from, to, meaning })), overall: sum(items), perTable, droppedOldest: this.dropped };
  }
}

/** Deterministic pseudo-random numbers (the same timelines on every run). */
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
/** Bytes still reachable from what make() returns (V8 heap and array buffers, after full collections), measured in its own frame. */
function retainedBy(make, check) {
  v8.setFlagsFromString('--expose-gc'); const gc = vm.runInNewContext('gc'); const used = () => { gc(); gc(); const m = process.memoryUsage(); return m.heapUsed + m.arrayBuffers; };
  const measure = () => { const b = used(); const x = make(); const bytes = used() - b; check(x); return bytes; };
  return measure();
}
const OUTCOMES = ['confirmed', 'rejected', 'safety-refusal', 'invalid-target', 'unconfirmed', 'planned-interruption', null, undefined, ''];
/** A finished timeline like the pipeline's: a random subset of the stages in order, sometimes a driver reply with odd values. */
function timeline(r, i) {
  const t = new TL.ActionTimeline({ table: r() < 0.08 ? null : 1 + Math.floor(r() * 8), id: i, now: () => 0 }); let at = r() * 1000;
  for (const s of TL.STAGE_NAMES) { if (r() < 0.82) t.mark(s, +(at += r() * (r() < 0.05 ? 900 : 60)).toFixed(3)); }
  if (r() < 0.07) t.mark('move-begin', at - 50);   // an out-of-order mark (dropped by durations(), as before)
  if (r() < 0.85) {
    const ph = { queueMs: r() * 30, totalMs: r() * 400, moveStartMs: r() * 10, moveEndMs: 10 + r() * 200, clickDoneMs: 220 + r() * 80, checkMs: r() * 5, holdMs: 60 + r() * 30, drainMs: r() < 0.5 ? null : r() * 4,
      guardMs: r() < 0.3 ? undefined : r() * 20, focusMs: r() < 0.2 ? '7.5' : r() * 3, preClickMs: r() < 0.1 ? 'n/a' : r() * 40, postMoveMs: r() * 12 };
    if (r() < 0.1) delete ph.totalMs;
    t.driverPhases(at, at + 5 + r() * 400, ph);
  }
  return t;
}

test('M6.2 round 7: the compact timeline store returns exactly what the object store returned (summary, per table, by outcome, dropped)', () => {
  for (const [seed, n, max] of [[1, 1, 100], [2, 400, 20000], [3, 1337, 500], [4, 3000, 257], [5, 2600, 256], [6, 5, 1]]) {
    const r1 = rng(seed), r2 = rng(seed), A = new TL.TimelineAggregator({ max }), B = new ObjectAggregator({ max });
    for (let i = 0; i < n; i++) {
      const o = OUTCOMES[Math.floor(r1() * OUTCOMES.length)]; r2();
      const ta = timeline(r1, i), tb = timeline(r2, i);
      const ra = A.add(ta, o), rb = B.add(tb, o); assert.deepEqual(ra, rb, 'add() returns the same record');
      assert.equal(A.add(ta, o), undefined, 'a closed timeline is not added twice'); B.add(tb, o);
    }
    assert.equal(A.length, B.items.length); assert.equal(A.dropped, B.dropped);
    assert.deepEqual(JSON.parse(JSON.stringify(A.summary())), JSON.parse(JSON.stringify(B.summary())), 'seed ' + seed + ': the same summary');
    assert.equal(JSON.stringify(A.summary()), JSON.stringify(B.summary()), 'seed ' + seed + ': byte-identical summary (key order included)');
    for (const o of ['confirmed', 'rejected', 'unconfirmed', 'invalid-target', 'no-such-outcome', '']) assert.equal(JSON.stringify(A.summary({ outcome: o })), JSON.stringify(B.summary({ outcome: o })), 'seed ' + seed + ' outcome ' + o);
    // items: the kept records, oldest first, with the values the summary reads
    const ia = A.items, ib = B.items; assert.equal(ia.length, ib.length);
    for (let i = 0; i < ia.length; i++) {
      assert.equal(ia[i].table, ib[i].table); assert.equal(ia[i].outcome, ib[i].outcome); assert.deepEqual(ia[i].d, ib[i].d);
      assert.equal(!!ia[i].driver, !!ib[i].driver); if (ib[i].driver) for (const k of TL.DRIVER_KEYS) { const v = Number(ib[i].driver[k]); if (Number.isNaN(v)) assert.equal(k in ia[i].driver, false); else assert.equal(ia[i].driver[k], v); }
    }
  }
});

test('M6.2 round 7: the compact timeline store keeps a fraction of the memory of the object store', () => {
  // each store is built and measured inside its own call: nothing of one is still referenced while the other is measured
  const fill = (agg, seed) => { const r = rng(seed); for (let i = 0; i < 6000; i++) agg.add(timeline(r, i), OUTCOMES[i % 5]); return agg; };
  const compactBytes = retainedBy(() => fill(new TL.TimelineAggregator({ max: 50000 }), 9), (a) => assert.equal(a.length, 6000));
  const objectBytes = retainedBy(() => fill(new ObjectAggregator({ max: 50000 }), 9), (a) => assert.equal(a.items.length, 6000));
  const per = (x) => Math.round(x / 6000);
  assert.ok(objectBytes > 0 && compactBytes > 0, JSON.stringify({ objectBytes, compactBytes }));
  assert.ok(compactBytes * 4 < objectBytes, 'bytes per action: object store ' + per(objectBytes) + ', compact store ' + per(compactBytes));
  assert.ok(per(compactBytes) < 450, 'compact store: ' + per(compactBytes) + ' bytes per action');
});

test('M6.2 round 7: the compact request log gives every check the entries the array gave (filter, some, since, injected failures, bound)', async () => {
  const r = rng(77), kinds = ['capture', 'input', 'probe', 'driver', 'other'], paths = ['/api/capture/frame', '/api/input/command', '/api/windows', '/api/health', '/api/input/estop'];
  const cmds = [null, 'move-click', 'window-info', 'register-target', 'unregister-target', 'type-text'], hwnds = [null, LC.normHwnd('0x1A2B'), LC.normHwnd('0x00C0FFEE'), LC.normHwnd(4660)];
  const L = new M2.RequestLog(), A = []; let at = 0;
  for (let i = 0; i < 9000; i++) {
    const e = { at: +(at += r() * 3).toFixed(4), kind: kinds[Math.floor(r() * kinds.length)], path: paths[Math.floor(r() * paths.length)], cmd: cmds[Math.floor(r() * cmds.length)], hwnd: hwnds[Math.floor(r() * hwnds.length)] };
    A.push({ ...e }); L.push(e); if (r() < 0.02) { A[A.length - 1].injectedFailure = true; L.markLastInjected(); }
  }
  assert.equal(L.length, A.length); assert.deepEqual([...L], A); assert.deepEqual(L.at(-1), A[A.length - 1]); assert.deepEqual(L.at(17), A[17]); assert.equal(L.at(A.length), undefined);
  const sinceArr = (log, kind, hwnd, t0, cmd) => log.filter((e) => e.kind === kind && e.hwnd === LC.normHwnd(hwnd) && e.at >= t0 && (!cmd || e.cmd === cmd)).length;
  for (const k of kinds) for (const h of ['0x1A2B', '0x00C0FFEE', 4660, '0x9999']) for (const t0 of [0, 1234.5, 9000, 1e9]) for (const c of [undefined, 'move-click', 'window-info', 'nope']) {
    assert.equal(M2.since(L, k, h, t0, c), sinceArr(A, k, h, t0, c), [k, h, t0, c].join(' ')); assert.equal(M2.since(A, k, h, t0, c), sinceArr(A, k, h, t0, c));
  }
  assert.deepEqual(L.filter((e) => e.injectedFailure), A.filter((e) => e.injectedFailure)); assert.equal(L.some((e) => e.cmd === 'type-text' && e.at > 5000), A.some((e) => e.cmd === 'type-text' && e.at > 5000));
  assert.equal(L.some((e) => e.kind === 'nothing'), false);
  // the bound the harness applies (past 200,000 the oldest 50,000 go): splice(0, n) drops the oldest entries, across chunk boundaries
  L.splice(0, 5000); A.splice(0, 5000); assert.equal(L.length, A.length); assert.deepEqual([...L], A); assert.deepEqual(L.at(0), A[0]);
  L.splice(0, 1); A.splice(0, 1); assert.deepEqual(L.filter((e) => e.kind === 'input'), A.filter((e) => e.kind === 'input'));
  assert.throws(() => L.splice(3, 1), /only the oldest/);
  // the counting wrapper: an injected outage marks the logged entry and fails like Node's fetch; the request never reaches the host
  const log = new M2.RequestLog(), hooks = {}, seen = []; let reached = 0;
  const f = M2.counting(async () => { reached++; return { ok: true }; }, log, hooks); hooks.onRequest = (e) => seen.push(e);
  await f('http://127.0.0.1:1/api/input/command', { body: JSON.stringify({ cmd: 'move-click', target: { hwnd: '0x1A2B' } }) });
  hooks.failUntil = performance.now() + 60000; await assert.rejects(() => f('http://127.0.0.1:1/api/capture/frame', { body: JSON.stringify({ hwnd: '0x1A2B' }) }), (e) => e.injectedFailure === true && /fetch failed/.test(e.message));
  assert.equal(reached, 1); assert.equal(hooks.injectedFailures, 1); assert.equal(log.length, 2);
  assert.deepEqual(log.at(0), { at: log.at(0).at, kind: 'input', path: '/api/input/command', cmd: 'move-click', hwnd: LC.normHwnd('0x1A2B') });
  assert.equal(log.at(1).injectedFailure, true); assert.equal(log.at(1).kind, 'capture'); assert.equal(seen[1].injectedFailure, true);
  assert.equal(M2.since(log, 'input', '0x1A2B', 0), 1); assert.equal(M2.since(log, 'capture', '0x1A2B', 0), 1);
  // the memory it keeps: a few bytes per request
  const bytes = retainedBy(() => { const K = new M2.RequestLog(); for (let i = 0; i < 40000; i++) K.push({ at: i * 1.37, kind: kinds[i % 5], path: paths[i % 5], cmd: cmds[i % 6], hwnd: hwnds[i % 4] }); return K; }, (K) => assert.equal(K.length, 40000));
  assert.ok(bytes > 0 && bytes / 40000 < 40, Math.round(bytes / 40000) + ' bytes per request');
});

test('M6.2 round 7: system samples go to a file as they are taken and come back unchanged (summary, raw samples, write failure kept in memory)', async () => {
  const RS = require('../tools/resource-sampler-040.cjs'), EventEmitter = require('events'), realSpawn = cp.spawn, plat = Object.getOwnPropertyDescriptor(process, 'platform');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'em62-spill-')); let child = null;
  const line = (i, ws) => JSON.stringify({ t: new Date(Date.UTC(2026, 11, 7, 9, 0, i * 5)).toISOString(), cpuPct: 10 + i, freeMB: 13000, totalMB: 16379, gpu3dPct: null, cores: 4,
    procs: [{ name: 'node', id: 41, cpuS: i * 0.5, ws: ws * 1048576, priv: (ws - 5) * 1048576, ppid: 7, script: 'gameplay-acceptance-0362m3.cjs' }, { name: 'EightMaxWorkbench', id: 42, cpuS: i * 0.2, ws: 39 * 1048576, priv: 30 * 1048576, ppid: 41, script: '' }] });
  try {
    Object.defineProperty(process, 'platform', { value: 'win32' });
    cp.spawn = () => { child = new EventEmitter(); child.stdout = new EventEmitter(); child.stdout.setEncoding = () => {}; child.exitCode = null; child.kill = () => { child.exitCode = 0; setImmediate(() => child.emit('exit', 0)); }; return child; };
    const S = RS.start({ intervalMs: 1000, spillDir: dir }); assert.ok(child, 'the sampler process was started (fake)');
    const sent = []; for (let i = 0; i < 30; i++) { const l = line(i, 100 + i); sent.push(JSON.parse(l)); if (i % 7 === 3) { child.stdout.emit('data', l.slice(0, 40)); child.stdout.emit('data', l.slice(40) + '\n'); } else child.stdout.emit('data', l + (i % 3 === 0 ? '\r\n' : '\n')); }   // a line can arrive in pieces
    const file = S.spillFile(); assert.ok(file && fs.existsSync(file)); assert.equal(fs.readFileSync(file, 'utf8').trim().split('\n').length, 30, 'every sample is on disk, none kept in memory');
    // a sample that cannot be written stays in memory, and so does every later one (the order is kept)
    const realAppend = fs.appendFileSync; fs.appendFileSync = () => { throw new Error('disk full (test)'); };
    try { for (let i = 30; i < 34; i++) { const l = line(i, 100 + i); sent.push(JSON.parse(l)); child.stdout.emit('data', l + '\n'); } } finally { fs.appendFileSync = realAppend; }
    for (let i = 34; i < 36; i++) { const l = line(i, 100 + i); sent.push(JSON.parse(l)); child.stdout.emit('data', l + '\n'); }
    await S.stop(); const raw = S.raw();
    assert.equal(raw.samples.length, 36); assert.deepEqual(raw.samples.map(({ rel, ...x }) => x), sent, 'the raw samples are exactly the lines received, in order');
    assert.ok(raw.samples.every((x) => Number.isFinite(x.rel)));
    const sum = S.summary(); assert.equal(sum.systemSamples, 36); assert.ok(sum.processes.node && sum.processes.EightMaxWorkbench);
    const g = RS.growthReport(raw, 36 * 5000, new Map([[41, 'gameplay harness (this Node process)']])); assert.ok(g.processes.some((p) => p.id === 41 && p.role === 'gameplay harness (this Node process)'));
    S.discardSpill(); assert.equal(fs.existsSync(file), false, 'the spill file is removed once the raw samples are saved');
  } finally { cp.spawn = realSpawn; Object.defineProperty(process, 'platform', plat); fs.rmSync(dir, { recursive: true, force: true }); }
});
