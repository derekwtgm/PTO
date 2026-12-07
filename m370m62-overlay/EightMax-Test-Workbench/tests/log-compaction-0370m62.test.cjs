'use strict';
// 0.37.0 Milestone 6.2 (development round 8): what a table keeps per action.
// A heap snapshot of a one-table cash run (between 60 s and 230 s) attributed the table's growth to its action log: each entry held the
// driver's reply - on Windows with the press trace of Milestone 6.1 (hit checks, window states, down / up times) - and the action's
// timeline durations as objects: about 3 KB per action in the in-process fixture, about 3.8 KB per entry shaped like a Windows reply (of
// which the JSON text form keeps about 2.5 KB). A cash table keeps up to 3,000 entries, so this grew for the whole run (a tournament table
// starts a new log with every table). The same snapshot showed one more bound function per action: the per-action wrapper of
// adapter.submit was "restored" with a bound copy of the function it replaced.
// Now all but the newest 20 entries keep the reply and the timeline as JSON text (the diagnostics export writes exactly the same text) and
// the wrapper puts back exactly the function it replaced. Nothing a check reads changes; the judgement and its limits are unchanged.
const test = require('node:test'), assert = require('node:assert/strict'), v8 = require('v8'), vm = require('vm');
const SC = require('../src/simulator-controls.js'), SP = require('../src/simulator-profiles.js'), SCH = require('../src/input-scheduler.js'), XA = require('../src/execution-adapters.js');
const LC = require('../src/window-lifecycle.js'), TL = require('../src/action-timeline.js');
const { lifecycleHost, TOKEN, SHA } = require('./lifecycle-host-fixture.cjs'), sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function rig(host) {
  const api = new SC.HostApi({ token: TOKEN, fetch: host.fetch }), session = SC.hostSession(api), sched = new SCH.InputScheduler({ maxQueue: 8, onCancel: () => session.request('cancel-all') });
  const auth = SC.authorizations({ environment: 'log-compaction-test', approvedBy: 'unit test', exeFileName: 'EightMaxTestTable.exe', exeSha256: SHA }), profile = SP.fixtureProfile({ exeSha256: SHA });
  const rec = new XA.DiagnosticsRecorder({ max: 5000 });
  const tables = [...host.tables.values()].map((t) => new SC.SimulatorTable({ id: t.id, window: { hwnd: t.hwnd, pid: t.pid, title: 'EightMax Test Table ' + String(t.id).padStart(2, '0'), client: t.client },
    identity: LC.identityOf({ hwnd: t.hwnd, pid: t.pid, processStart: t.processStart, className: t.className, exe: t.exe, client: t.client, dpiScale: 1 }, { exeSha256: SHA }),
    profile, api, session, scheduler: sched, qaAuthorization: auth.qa, recorder: rec, allowScripted: true, seed: 3, timing: { postClickSettleMs: 0 },
    options: { decisionWindowMs: 10000, pollMs: 5, idlePollMs: 5, postActionTimeoutMs: 800, stopOnPause: false, retryBaseMs: 40, retryMaxMs: 320, identityCheckMs: 5000 } }));
  return { tables, sched };
}
async function runUntil(t, pred, ms) { const end = performance.now() + ms; while (!t.stopped && performance.now() < end && !pred()) { const r = await t.step(); if (r.kind === 'lost' || r.kind === 'paused') break; if (r.kind !== 'acted') await sleep(5); } }

test('M6.2 round 8: a table keeps the reply and timeline of all but its newest 20 log entries as JSON text; the export text is unchanged', async () => {
  const host = lifecycleHost(1), b = rig(host), [t] = b.tables, atPush = [], push = Array.prototype.push;
  // what each entry serialises to when it is logged (every field of an entry is set before it is logged)
  t.log.push = function (...es) { for (const e of es) atPush.push(JSON.stringify(e, null, 2)); return push.apply(this, es); };
  try {
    const want = SC.LOG_DETAIL_LIVE + 25;
    await runUntil(t, () => t.log.length >= want, 60000);
    assert.ok(t.log.length >= want, 'the table played ' + t.log.length + ' actions');
    const n = t.log.length, live = n - SC.LOG_DETAIL_LIVE; let packedInput = 0, packedTimeline = 0;
    for (let i = 0; i < n; i++) {
      const e = t.log[i];
      for (const k of ['input', 'timeline']) {
        if (!e[k]) continue;
        if (i < live) { assert.ok(e[k] instanceof SC.PackedJson, 'entry ' + i + ' ' + k + ' is kept as JSON text'); if (k === 'input') packedInput++; else packedTimeline++; }
        else assert.ok(!(e[k] instanceof SC.PackedJson) && typeof e[k] === 'object', 'entry ' + i + ' (one of the newest ' + SC.LOG_DETAIL_LIVE + ') keeps its ' + k + ' object');
      }
      assert.equal(JSON.stringify(e, null, 2), atPush[i], 'entry ' + i + ' serialises exactly as when it was logged');
    }
    assert.ok(packedInput >= 10 && packedTimeline >= 20, 'older entries with a reply / a timeline: ' + JSON.stringify({ packedInput, packedTimeline }));   // an action refused before any input has no reply
    // the table view reads the newest entry's reply
    const last = t.log[n - 1]; assert.ok(last.input && Number.isFinite(last.input.actualMs), 'the newest reply is an object with actualMs');
    // `value` gives the object back; the diagnostics export (t.log.slice(-500) in JSON.stringify(doc, null, 2)) writes the same text
    const p = t.log.find((e) => e.input instanceof SC.PackedJson); assert.deepEqual(p.input.value, JSON.parse(JSON.stringify(p.input)));
    assert.equal(JSON.stringify({ tables: [{ log: t.log.slice(-500) }] }, null, 2), JSON.stringify({ tables: [{ log: atPush.slice(-500).map((s) => JSON.parse(s)) }] }, null, 2));
    // everything the checks read is still on every entry
    for (const e of t.log) for (const k of ['t', 'hand', 'status', 'inputClass', 'outcome', 'generation']) assert.ok(k in e, k);
    assert.deepEqual(t.report().inputStatus, t.log.reduce((a, e) => { const k = e.inputClass || e.status; a[k] = (a[k] || 0) + 1; return a; }, {}));
  } finally { t.stop(); host.dispose(); }
});

test('M6.2 round 8: the per-action submit wrapper puts back exactly the function it replaced (no bound layer per action)', async () => {
  const host = lifecycleHost(1), b = rig(host), [t] = b.tables, proto = XA.UiAutomationAdapter.prototype.submit;
  try {
    let inside = 0, nested = 0; const seen = [];
    // while an action runs, the wrapper is in place and calls the function it replaced exactly once
    const realExecute = t.executor.execute.bind(t.executor);
    t.executor.execute = async (...a) => { seen.push(t.adapter.submit); inside++; if (t.adapter.submit === proto) nested++; return realExecute(...a); };
    await runUntil(t, () => t.m.confirmed >= 12, 30000);
    assert.ok(t.m.confirmed >= 12, 'the table played');
    assert.ok(inside >= 12 && nested === 0, 'each action ran with its own wrapper: ' + JSON.stringify({ inside, nested }));
    assert.equal(new Set(seen).size, seen.length, 'a new wrapper per action');
    assert.equal(Object.prototype.hasOwnProperty.call(t.adapter, 'submit'), false, 'after the actions the adapter has no own submit');
    assert.equal(t.adapter.submit, proto, 'the class method, not a bound chain');
    // a submit installed before an action (an own property) is put back exactly
    t.executor.execute = realExecute;
    const calls = []; const own = function (act) { calls.push(act && act.key); return proto.call(this, act); }; t.adapter.submit = own;
    const c0 = t.m.confirmed; await runUntil(t, () => t.m.confirmed >= c0 + 3, 30000);
    assert.ok(t.m.confirmed >= c0 + 3); assert.ok(calls.length >= 3, 'the own submit was called through the wrapper');
    assert.equal(t.adapter.submit, own, 'the own submit is back, not a copy of it');
  } finally { t.stop(); host.dispose(); }
});

/** Bytes still reachable from what make() returns (V8 heap and array buffers, after full collections), measured in its own frame. */
function retainedBy(make, check) {
  v8.setFlagsFromString('--expose-gc'); const gc = vm.runInNewContext('gc'); const used = () => { gc(); gc(); const m = process.memoryUsage(); return m.heapUsed + m.arrayBuffers; };
  const measure = () => { const b = used(); const x = make(); const bytes = used() - b; check(x); return bytes; };
  return measure();
}
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
/** A log entry as a Windows run keeps it: the driver's reply with its press trace (shape of the 6.2 CI evidence) and the timeline. */
function windowsEntry(r, i) {
  const us = 293601206 + i * 1000000, hw = () => '0x' + (0x10000 + Math.floor(r() * 0xffff)).toString(16).toUpperCase(), root = hw(), child = hw(), focus = hw();
  const win = (d, cap, flags) => ({ us: us + d, fg: root, active: root, focus, capture: cap, flags, fgCapture: cap, fgFlags: flags });
  // the reply as the driver session delivers it: parsed from the pipe (fresh strings and numbers per reply)
  const reply = JSON.parse(JSON.stringify({ plannedMs: 575, actualMs: +(560 + r() * 60).toFixed(2), steps: 36, finalError: 0, clickedAt: { x: 780, y: 516 }, hitClass: 'target', hit: { ok: true, root, child },
    doubleClickGuardMs: 0, distance: Math.round(200 + r() * 300), maxObservedLag: 0, point: { x: 780, y: 516 }, rect: { x: 763, y: 509, w: 34, h: 15 },
    timing: { sentAt: 1e6 + i * 900 + r(), repliedAt: 1e6 + i * 900 + 600 + r(), phases: { queueMs: r(), checkMs: r(), moveMs: 560 + r() * 40, postMoveMs: r() * 3, preClickMs: r() * 2, focusMs: r(), guardMs: r() * 4, holdMs: 70 + r() * 4, drainMs: r() * 3, totalMs: 650 + r() * 40, moveStartMs: r(), moveEndMs: 560 + r() * 40, clickDoneMs: 640 + r() * 40 } },
    drained: true, drainMs: +(r() * 3).toFixed(2), guardScope: 'process', press: { seen: true, seenMs: 0.2, root, child, capturedByControl: true, captureMs: 2.49, fgTrace: [{ ms: 0.05, fg: root }], activationLost: false },
    captureReleased: true, captureReleaseMs: 1.86, pipeline: 'optimized',
    trace: { hits: [{ us, x: 780, y: 516, root, fg: root }, { us: us + 60, x: 780, y: 516, root, fg: root }], target: root, beforePress: win(61, '0x0', 1), downUs: us + 10442, beforeRelease: win(81441, child, 0), upUs: us + 81690, after: win(83766, '0x0', 0) } }));
  const d = {}; for (const k of TL.INTERVAL_NAMES) if (r() < 0.9) d[k] = +(r() * 700).toFixed(2);
  return { t: 1796635436388 + i * 900, hand: 1 + (i >> 3), street: 'preflop', seat: 1 + (i % 6), status: 'confirmed', action: { type: 'call', amount: 20 }, intended: { type: 'call', amount: 20 }, reason: null, source: 'scripted-fallback',
    decisionLabel: 'SCRIPTED FALLBACK', fallbackReason: null, input: { region: 'call', wager: undefined, convention: undefined, ...reply }, ms: 700 + r() * 100, lifecycle: 'PLAYING', generation: 0, inputClass: 'confirmed', inputSent: true, outcome: 'confirmed', timeline: d };
}

test('M6.2 round 8: Windows-shaped log entries take a fraction of the memory with the reply and timeline as JSON text, and serialise identically', () => {
  const N = 3000, per = (x) => Math.round(x / N);
  const make = (pack) => () => { const r = rng(17), log = []; for (let i = 0; i < N; i++) { log.push(windowsEntry(r, i)); if (pack && log.length > SC.LOG_DETAIL_LIVE) SC.packLogDetail(log[log.length - 1 - SC.LOG_DETAIL_LIVE]); } return log; };
  const objectBytes = retainedBy(make(false), (l) => assert.equal(l.length, N)), packedBytes = retainedBy(make(true), (l) => assert.equal(l.length, N));
  assert.ok(objectBytes > 0 && packedBytes > 0, JSON.stringify({ objectBytes, packedBytes }));
  // measured locally: about 3.8 KB per entry as objects, about 2.5 KB with the reply and the timeline as JSON text (the rest of the entry is kept as is)
  assert.ok(packedBytes * 1.25 < objectBytes, 'bytes per entry: objects ' + per(objectBytes) + ', reply and timeline as JSON text ' + per(packedBytes));
  // identical text, also for odd values (undefined dropped, NaN / Infinity as null, nested arrays)
  const a = make(false)(), p = make(true)();
  assert.equal(JSON.stringify(p, null, 2), JSON.stringify(a, null, 2));
  const odd = { input: { a: undefined, b: NaN, c: Infinity, d: [1, { e: null }], f: -0, g: 'x—y' }, timeline: {} }, oddText = JSON.stringify(odd);
  SC.packLogDetail(odd); assert.ok(odd.input instanceof SC.PackedJson && odd.timeline instanceof SC.PackedJson); assert.equal(JSON.stringify(odd), oddText);
  // a value JSON cannot write stays as it is (nothing is lost); a second pack changes nothing
  const cyc = { x: 1 }; cyc.self = cyc; const e = { input: cyc, timeline: null }; SC.packLogDetail(e); assert.equal(e.input, cyc); assert.equal(e.timeline, null);
  const once = SC.packLogDetail({ input: { q: 1 } }), json = once.input.json; SC.packLogDetail(once); assert.equal(once.input.json, json);
});
