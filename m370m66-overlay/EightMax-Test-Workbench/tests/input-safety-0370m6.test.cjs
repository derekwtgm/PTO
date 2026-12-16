'use strict';
// 0.37.0 Milestone 6: input reaches ONLY registered bundled simulator windows. Runs the REAL input driver code (desktop/input/*.cs) on the
// in-memory virtual desktop (Mono on Linux; the same executable's --backend virtual on Windows):
//   * press interlock: a window that appears over the target between the driver's last check and the press makes the driver refuse at the
//     button-down; NOTHING is pressed anywhere (no "down" event), code press-interlock, counted in stats.pressInterlocks
//   * the double-click path and mouse-down go through the same interlock
//   * only the bundled simulator (EightMaxTestTable.exe) can be registered: an authorisation record for another program is refused
//   * a failed input operation states whether it pressed anything (pressed:false for an emergency stop that arrived before the press)
//   * the failure reply is sent only after the operation is cleared: reset-estop immediately after an emergency-stop reply is never "busy"
//     (the intermittent input-driver-035 failure under load)
const test = require('node:test'), assert = require('node:assert/strict'), path = require('path'), os = require('os'), fs = require('fs');
const U = require('./input-util-035.cjs'), D = require('../src/windows-input-driver.js'), EA = require('../src/execution-adapters.js'), SC = require('../src/simulator-controls.js'), SP = require('../src/simulator-profiles.js');
const { closeDriver } = require('./driver-close-0370m66.cjs');   // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md): package SP - every spawned driver is ended (killed if it does not exit) on close, on a failed setup and in finally; a driver left running after a failed assertion hung the file until the runner's file timeout. No assertion, timeout or bound changed.
const adapter = (activate) => new EA.UiAutomationAdapter({ authorization: SC.authorizations({ environment: 'unit', approvedBy: 'unit test', exeFileName: 'EightMaxTestTable.exe', exeSha256: 'd'.repeat(64) }).qa, driver: { activate, enterAmount: async () => ({ ok: true }) }, controls: SP.fixtureProfile().layout.controls });
let cmd; try { cmd = U.driverCommand(); } catch (e) { cmd = null; }
const skip = cmd ? false : 'needs desktop/bin/EightMaxInput.exe (Windows) or Mono mcs+mono (Linux)';
const hex = (w) => '0x' + w.hwnd.toString(16).toUpperCase();
const at = (w, name) => { const c = w.controls.find((k) => k.text === name); return { x: c.box.x + (c.box.w >> 1), y: c.box.y + (c.box.h >> 1), region: c.box }; };
const FAST = { maxSpeed: 20000, maxAccel: 400000, minDurationMs: 0, intervalMs: 4 };

async function open(o = {}, extra = {}, mutate) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'em-m6-')), file = path.join(dir, 'desk.json'), desk = U.virtualDesktop(file, o);
  let doc = { ...JSON.parse(fs.readFileSync(file, 'utf8')), ...extra }; if (mutate) doc = mutate(doc) || doc; fs.writeFileSync(file, JSON.stringify(doc));
  const t = D.spawnTransport({ exe: cmd.exe, args: [...cmd.pre, '--backend', 'virtual', '--virtual-desktop', file] }), s = new D.DriverSession(t, { timeoutMs: 20000 });
  try { await s.hello(); await s.call('arm'); } catch (e) { await closeDriver(s, t); throw e; }
  return { s, t, desk: { ...desk, windows: doc.windows }, close: () => closeDriver(s, t) };
}
const register = (x, w, fileName = 'EightMaxTestTable.exe') => x.s.request('register-target', { hwnd: hex(w), authorization: U.authorization({ executable: { fileName, sha256: U.virtualSha(w.pid) } }) });
const events = async (x) => (await x.s.call('virtual-events')).events.filter((e) => /^(down|up|press|click|covered-by|closed|kdown|udown) /.test(e));

test('M6 driver: a window that covers the target at the instant before the press - the interlock refuses, nothing is pressed anywhere', { skip }, async () => {
  // two windows exactly on top of each other; table 2 belongs to ANOTHER program (pid 9999) and is NOT registered; it is raised over table 1
  // between the driver's last hit check and the button-down
  const x = await open({ tables: 2, dx: 0, dy: 0, clientW: 800 }, { coverBeforePress: 0x20000 }, (d) => { d.windows[1].pid = 9999; d.windows[1].exe = 'C:/Other/notepad.exe'; return d; });
  try {
    const [w1] = x.desk.windows; assert.equal((await register(x, w1)).ok, true);
    const p = at(w1, 'call'); let err = null;
    try { await x.s.call('move-click', { hwnd: hex(w1), to: { x: p.x, y: p.y }, region: p.region, expectClient: w1.client, motion: FAST, preClickMs: 0, holdMs: 10, pressGuard: true, drain: true }); } catch (e) { err = e; }
    assert.ok(err, 'refused'); assert.equal(err.code, 'press-interlock', err && err.message);
    assert.match(err.message, /Nothing was pressed; the action is not repeated/); assert.equal(err.reply.pressed, false, 'the reply states nothing was pressed');
    const ev = await events(x); assert.ok(ev.includes('covered-by 131072'), ev.join(', '));
    assert.ok(!ev.some((e) => /^(down|press|click) /.test(e)), 'no button went down in ANY window: ' + ev.join(', '));
    const st = (await x.s.call('status')).stats; assert.equal(st.pressInterlocks, 1); assert.equal(st.misdirectedPresses, 0);
    assert.ok(EA.BEFORE_INPUT.has('press-interlock'), 'the Workbench treats it as a refusal before input (never repeated, not "uncertain")');
  } finally { await x.close(); }
});

test('M6 driver: mouse-down and the second press of an authorised double-click go through the same interlock', { skip }, async () => {
  const x = await open({ tables: 2, dx: 0, dy: 0, clientW: 800 }, { coverBeforePress: 0x20000 }, (d) => { d.windows[1].pid = 9999; d.windows[1].exe = 'C:/Other/other.exe'; return d; });
  try {
    const [w1] = x.desk.windows; await register(x, w1); const p = at(w1, 'fold');
    await x.s.call('move', { hwnd: hex(w1), to: { x: p.x, y: p.y }, region: p.region, motion: FAST });
    const r = await x.s.request('mouse-down', { hwnd: hex(w1), region: p.region, focusPolicy: 'bring-to-front' });
    assert.equal(r.ok, false); assert.equal(r.code, 'press-interlock', r.error); assert.equal(r.pressed, false);
    assert.ok(!(await events(x)).some((e) => /^(down|press) /.test(e)), 'nothing pressed');
  } finally { await x.close(); }
  const y = await open({ tables: 1, clientW: 800 });
  try {
    const [w1] = y.desk.windows; await register(y, w1); const p = at(w1, 'fold');
    await y.s.call('move', { hwnd: hex(w1), to: { x: p.x, y: p.y }, region: p.region, motion: FAST });
    const r = await y.s.call('double-click', { hwnd: hex(w1), region: p.region, authorized: true, preClickMs: 0, holdMs: 10, doubleGapMs: 40 });
    assert.equal(r.clicks, 2, 'an uncovered double-click still works (both presses passed the interlock)');
  } finally { await y.close(); }
});

test('M6 driver: only the bundled simulator can be registered - another program is refused even with a matching authorisation record', { skip }, async () => {
  const x = await open({ tables: 2, clientW: 800 }, {}, (d) => { d.windows[1].exe = 'C:/Other/Other.exe'; return d; });
  try {
    const [w1, w2] = x.desk.windows;
    const bad = await register(x, w2, 'Other.exe'); assert.equal(bad.ok, false); assert.equal(bad.code, 'not-bundled-simulator', bad.error); assert.match(bad.error, /Only the bundled simulator \(EightMaxTestTable\.exe\)/);
    const good = await register(x, w1); assert.equal(good.ok, true, good.error);
    const p = at(w2, 'call'); const r = await x.s.request('move-click', { hwnd: hex(w2), to: { x: p.x, y: p.y }, region: p.region, motion: FAST, preClickMs: 0, holdMs: 10 });
    assert.equal(r.code, 'target-not-registered', 'input to the refused window is impossible'); assert.ok(!(await events(x)).some((e) => /^(down|press) /.test(e)));
    assert.equal((await x.s.call('hello').catch(() => null)), null, 'hello twice is refused (unchanged)');
  } finally { await x.close(); }
});

test('M6 driver: an emergency stop before the press is reported as pressed:false and the Workbench classifies it as no input sent', { skip }, async () => {
  const x = await open({ tables: 1, clientW: 800 });
  try {
    const [w1] = x.desk.windows; await register(x, w1); await x.s.call('estop', { reason: 'test' });
    const p = at(w1, 'call'); const r = await x.s.request('move-click', { hwnd: hex(w1), to: { x: p.x, y: p.y }, region: p.region, motion: FAST, preClickMs: 0, holdMs: 10 });
    assert.equal(r.code, 'emergency-stop'); assert.equal(r.pressed, false);
    // the adapter path: a driver whose activate() reports pressed:false
    const ad = adapter(async () => ({ ok: false, code: 'emergency-stop', reason: 'latched', pressed: false }));
    const out = await ad.submit({ type: 'call', key: 'k1', table: 1 });
    assert.equal(out.accepted, false); assert.equal(out.noInputSent, true); assert.equal(out.inputMayHaveHappened, false);
    const ad2 = adapter(async () => ({ ok: false, code: 'emergency-stop', reason: 'during the hold', pressed: true }));
    const out2 = await ad2.submit({ type: 'call', key: 'k2', table: 1 }); assert.equal(out2.inputMayHaveHappened, true, 'a stop DURING the hold stays "may have happened"');
  } finally { await x.close(); }
});

test('M6 driver: reset-estop right after an emergency-stop reply is never refused as busy (reply sent after the operation is cleared)', { skip, timeout: 120000 }, async () => {
  // cleanupDelayMs widens the window between the end of an operation and its clearing (a loaded machine): the Milestone 5 driver replied
  // BEFORE clearing, so this reset was refused as busy in every iteration; the Milestone 6 driver replies only after clearing
  const x = await open({ tables: 1, clientW: 800 }, { cleanupDelayMs: 150 });
  try {
    const [w1] = x.desk.windows; await register(x, w1); const slow = { maxSpeed: 150, maxAccel: 1500, maxDurationMs: 20000 };
    for (let i = 0; i < 25; i++) {
      const to = i % 2 ? at(w1, 'raise') : at(w1, 'fold');
      const op = x.s.start('move', { hwnd: hex(w1), to: { x: to.x, y: to.y }, motion: slow }); await new Promise((r) => setTimeout(r, 15));
      await x.s.call('estop', { reason: 'loop ' + i }); const r = await op.done; assert.equal(r.code, 'emergency-stop');
      const reset = await x.s.request('reset-estop'); assert.equal(reset.ok, true, 'iteration ' + i + ': ' + reset.code + ' ' + reset.error);
      await x.s.call('arm');
    }
  } finally { await x.close(); }
});

// Root cause 20 (Windows CI run 47426575611, t6-8x30 and t8-8x30): with 8 tables the desktop host's 8 connection slots were all in use and the
// host answered a click with 503 host-busy, which it sends BEFORE reading the request; the simulator confirms nothing was applied. The click
// was classified "possibly delivered" (unconfirmed) and the table safety-paused. A host-busy refusal is now a refusal before input. A
// transport failure after the request may have been received (host-error, e.g. "fetch failed") still counts as possibly delivered.
test('M6 adapter: host-busy (the host refused the connection before reading it) is no input sent; host-error stays "may have happened"', async () => {
  const busy = adapter(async () => ({ ok: false, code: 'host-busy', reason: 'Eight requests are already in progress; retry shortly.' }));
  const out = await busy.submit({ type: 'call', key: 'hb1', table: 1 });
  assert.equal(out.accepted, false); assert.equal(out.code, 'host-busy'); assert.equal(out.noInputSent, true); assert.equal(out.inputMayHaveHappened, false);
  const lost = adapter(async () => ({ ok: false, code: 'host-error', reason: 'fetch failed' }));
  const out2 = await lost.submit({ type: 'call', key: 'he1', table: 1 });
  assert.equal(out2.accepted, false); assert.equal(out2.noInputSent, false); assert.equal(out2.inputMayHaveHappened, true, 'a broken connection may have delivered the click');
});
