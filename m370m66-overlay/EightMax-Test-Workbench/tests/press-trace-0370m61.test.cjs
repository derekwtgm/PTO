'use strict';
// 0.37.0 Milestone 6.1: the input driver's press trace and the optional raise settle (Milestone 6 root cause 16: presses under 5- and
// 8-table load that no simulator window received, each right after a press on an overlapping table). On the virtual desktop (the REAL
// driver code, Mono on Linux): every click reply carries the hit checks (window under the point, whether a covered target was raised and
// how, the foreground window) and the GUI-thread state before the press, before the release and after it; a refused click keeps its hit
// checks. raiseSettle (asked per request): after raising a covered window the press waits until the raised window processed the raise and
// is the foreground window; if not, the press is REFUSED BEFORE ANY INPUT (raise-unsettled, pressed:false) - nothing is pressed.
const test = require('node:test'), assert = require('node:assert/strict'), path = require('path'), os = require('os'), fs = require('fs');
const U = require('./input-util-035.cjs'), D = require('../src/windows-input-driver.js');
const { closeDriver } = require('./driver-close-0370m66.cjs');   // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md): package SP - every spawned driver is ended (killed if it does not exit) on close, on a failed setup and in finally; a driver left running after a failed assertion hung the file until the runner's file timeout. No assertion, timeout or bound changed.
let cmd; try { cmd = U.driverCommand(); } catch (e) { cmd = null; }
const skip = cmd ? false : 'needs desktop/bin/EightMaxInput.exe (Windows) or Mono mcs+mono (Linux)';
async function open(o = {}, extra = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'em-vd61-')), file = path.join(dir, 'desk.json'), desk = U.virtualDesktop(file, o);
  if (Object.keys(extra).length) fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, 'utf8')), ...extra }));
  const t = D.spawnTransport({ exe: cmd.exe, args: [...cmd.pre, '--backend', 'virtual', '--virtual-desktop', file] }), s = new D.DriverSession(t, { timeoutMs: 20000 });
  try {
    await s.hello(); await s.call('arm');
    for (const w of desk.windows) await s.call('register-target', { hwnd: hex(w), authorization: U.authorization({ executable: { fileName: 'EightMaxTestTable.exe', sha256: U.virtualSha(w.pid) } }) });
  } catch (e) { await closeDriver(s, t); throw e; }
  return { s, t, desk, close: () => closeDriver(s, t) };
}
const hex = (w) => '0x' + w.hwnd.toString(16).toUpperCase();
const at = (w, name) => { const c = w.controls.find((k) => k.text === name); return { x: c.box.x + (c.box.w >> 1), y: c.box.y + (c.box.h >> 1), region: c.box }; };
const FAST = { maxSpeed: 20000, maxAccel: 400000, minDurationMs: 0, intervalMs: 4 };
const click = (x, w, name, more = {}) => { const p = at(w, name); return x.s.call('move-click', { hwnd: hex(w), to: { x: p.x, y: p.y }, region: p.region, expectClient: w.client, motion: FAST, preClickMs: 0, holdMs: 10, focusPolicy: 'bring-to-front', raiseWait: 'poll', pressGuard: true, drain: true, ...more }); };

test('M6.1 press trace: a click on a covered table records the raise, the hit checks and the GUI-thread state around the press', { skip }, async () => {
  const x = await open({ tables: 2, dx: 30, dy: 20, clientW: 800 }); try {   // table 2 (registered last) covers table 1
    const [w1, w2] = x.desk.windows;
    const r = await click(x, w1, 'fold');
    assert.ok(r.trace && Array.isArray(r.trace.hits) && r.trace.hits.length >= 1, 'hit checks recorded');
    const raised = r.trace.hits.find((h) => h.raised); assert.ok(raised, 'the covered target was raised: ' + JSON.stringify(r.trace.hits));
    assert.equal(raised.root, hex(w2), 'the first look found the covering table'); assert.equal(raised.rootAfter, hex(w1), 'after the raise the target is on top');
    assert.ok(typeof raised.us === 'number' && typeof raised.pollMs === 'number');
    assert.ok(r.trace.beforePress && r.trace.beforeRelease && r.trace.after, 'GUI-thread state before the press, before the release and after');
    assert.equal(r.trace.beforePress.fg, hex(w1), 'the target was the foreground window at the press');
    assert.ok(r.trace.downUs > 0 && r.trace.upUs >= r.trace.downUs, 'press and release times (microseconds, one clock)');
    const top = await click(x, w1, 'call'); assert.ok(!top.trace.hits.some((h) => h.raised), 'a target already on top is not raised');
    const ev = (await x.s.call('virtual-events')).events.filter((e) => e.startsWith('click ')); assert.deepEqual(ev, ['click fold', 'click call']);
  } finally { await x.close(); }
});

test('M6.1 raise settle: a raised window that did not process the raise is refused BEFORE any input (raise-unsettled, nothing pressed); without the field the Milestone 6 behaviour is unchanged', { skip }, async () => {
  const run = async (settle) => {
    const x = await open({ tables: 2, dx: 30, dy: 20, clientW: 800 }, { drainFails: true }); try {
      const [w1] = x.desk.windows; let reply = null, err = null;
      try { reply = await click(x, w1, 'fold', settle ? { raiseSettle: true } : {}); } catch (e) { err = e; }
      const ev = (await x.s.call('virtual-events')).events.filter((e) => /^(down|up|press|click) /.test(e));
      const st = await x.s.call('status'); return { reply, err, ev, st };
    } finally { await x.close(); }
  };
  const a = await run(true);
  assert.ok(a.err, 'refused'); assert.equal(a.err.code, 'raise-unsettled'); assert.equal(a.err.reply.pressed, false, 'the reply states that nothing was pressed');
  assert.deepEqual(a.ev, [], 'no button went down: ' + JSON.stringify(a.ev));
  assert.ok(a.err.reply && a.err.reply.trace && a.err.reply.trace.hits.some((h) => h.settle === true && h.settleDrained === false), 'the refusal keeps its hit-check trace: ' + JSON.stringify(a.err.reply && a.err.reply.trace));
  assert.equal(a.st.stats.raiseUnsettled, 1);
  const b = await run(false);
  assert.ok(!b.err, 'without raiseSettle the click proceeds as in Milestone 6: ' + (b.err && b.err.message)); assert.ok(b.ev.includes('click fold'));
});

test('M6.1 Workbench side: raiseSettle is sent only when chosen AND the driver offers it; the press trace reaches the evidence; a refusal keeps it', async () => {
  const sent = []; const box = { x: 0.1, y: 0.1, w: 0.1, h: 0.1 }, client = { x: 0, y: 0, w: 800, h: 600 };
  const session = (caps, reply) => ({ capabilities: caps, call: async (cmd, args) => { sent.push({ cmd, args }); if (reply instanceof Error) throw reply; return reply; } });
  const okReply = { ok: true, drained: true, trace: { hits: [{ raised: true }], downUs: 1, upUs: 2 } };
  const mk = (o, s) => new D.WindowsUiDriver({ session: s, hwnd: '0x10', pipeline: 'optimized', expectClient: () => client, ...o });
  let r = await mk({}, session({ raiseSettle: true }, okReply)).activate('fold', box); assert.equal(r.ok, true); assert.equal(sent.pop().args.raiseSettle, undefined, 'off unless chosen');
  assert.deepEqual(r.detail.trace, okReply.trace, 'the press trace is kept in the click detail');
  r = await mk({ raiseSettle: true }, session({}, okReply)).activate('fold', box); assert.equal(sent.pop().args.raiseSettle, undefined, 'not sent to a driver without the capability');
  r = await mk({ raiseSettle: true }, session({ raiseSettle: true }, okReply)).activate('fold', box); assert.equal(sent.pop().args.raiseSettle, true);
  const err = Object.assign(new Error('The simulator window was raised over another table but it is not the foreground window'), { code: 'raise-unsettled', reply: { ok: false, code: 'raise-unsettled', pressed: false, trace: { hits: [{ raised: true, settle: true }] } } });
  r = await mk({ raiseSettle: true }, session({ raiseSettle: true }, err)).activate('fold', box);
  assert.equal(r.ok, false); assert.equal(r.code, 'raise-unsettled'); assert.equal(r.pressed, false, 'nothing was pressed'); assert.deepEqual(r.trace, err.reply.trace);
  const XA = require('../src/execution-adapters.js'); const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'execution-adapters.js'), 'utf8');
  assert.match(src, /noInputSent: before, pressTrace: \(r && r\.trace\) \|\| null/, 'a refused click keeps the trace (evidence only)'); assert.ok(XA);
  const sc = fs.readFileSync(path.join(__dirname, '..', 'src', 'simulator-controls.js'), 'utf8');
  assert.match(sc, /pressTrace: inp\.trace \|\| x\.pressTrace \|\| null/, 'unconfirmed-input evidence carries the press trace'); assert.match(sc, /raiseSettle: o\.raiseSettle === true/);
  const lc = fs.readFileSync(path.join(__dirname, '..', 'tools', 'lifecycle-acceptance-0362m2.cjs'), 'utf8'); assert.match(lc, /const RAISE_SETTLE = process\.argv\.includes\('--raise-settle'\);/);
});
