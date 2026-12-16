'use strict';
// 0.37.0 Milestone 6.2: input delivery around raises and activation changes, on the virtual desktop (the REAL driver code; Mono on Linux).
//   * raise mode "await" (asked per request): one SetForegroundWindow, then wait until the window's own thread has processed its activation -
//     no BringWindowToTop / second call; a window that is not activated in time is refused BEFORE ANY INPUT (raise-unsettled, pressed:false);
//   * raiseStableMs: after a raise the target must stay foreground, active and on top at the point right before the press, else refused
//     before input; raiseBeforeMove: the target is raised before the pointer moves;
//   * every guarded press records the foreground during the hold; a press after which the activation leaves the target (the Milestone 6.1
//     heavy-load presses that no window received) is reported (press.activationLost) with the windows at the point - and never repeated;
//   * raiseBeforeMove (the default since round 5): a covered target is raised before the pointer moves, so the press never follows a raise
//     made at the press point unless the target is covered again during the motion;
//   * raiseRearrive (round 3; off by default since round 5 - it did not reduce the losses on Windows CI): after a raise AT THE PRESS POINT the
//     pointer moves to an adjacent pixel inside the control and back before the press. The virtual desktop's staleRouting knob models
//     the round-3 hypothesis (a press routed by where the pointer last moved); Windows CI did not confirm it (run 47769056464: the losses
//     continued with the re-arrival), so these tests check the option and its refusals, not the Windows cause;
//   * press guard (round 4): a press that reaches a control spanning the screen (the desktop list view under a table minimised at the
//     press; Windows CI run 47751370319) is reported with where it was really released, and the driver's own release move becomes its
//     commanded position - before, the next operation read that move as manual input and every table yielded (manual-override);
//     a real manual move is still detected;
//   * malformed raise fields are refused before input; without the new fields every request behaves as in Milestone 6.1.
const test = require('node:test'), assert = require('node:assert/strict'), path = require('path'), os = require('os'), fs = require('fs');
const U = require('./input-util-035.cjs'), D = require('../src/windows-input-driver.js');
const { closeDriver } = require('./driver-close-0370m66.cjs');   // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md): package SP - every spawned driver is ended (killed if it does not exit) on close, on a failed setup and in finally; a driver left running after a failed assertion hung the file until the runner's file timeout. No assertion, timeout or bound changed.
let cmd; try { cmd = U.driverCommand(); } catch (e) { cmd = null; }
const skip = cmd ? false : 'needs desktop/bin/EightMaxInput.exe (Windows) or Mono mcs+mono (Linux)';
async function open(o = {}, extra = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'em-vd62-')), file = path.join(dir, 'desk.json'), desk = U.virtualDesktop(file, o);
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
const click = (x, w, name, more = {}) => { const p = at(w, name); return x.s.call('move-click', { hwnd: hex(w), to: { x: p.x, y: p.y }, region: p.region, expectClient: w.client, motion: FAST, preClickMs: 0, holdMs: 20, focusPolicy: 'bring-to-front', raiseWait: 'poll', pressGuard: true, drain: true, ...more }); };
const tryClick = async (...a) => { try { return { reply: await click(...a) }; } catch (err) { return { err }; } };
const events = async (x) => (await x.s.call('virtual-events')).events;
const COVERED = { tables: 2, dx: 30, dy: 20, clientW: 800 };   // table 2 (registered last) covers table 1's buttons

test('M6.2 capabilities: raise modes, stability check, raise before move, activation trace and the driver threads are advertised (build 0.37.0-m6.2)', { skip }, async () => {
  const x = await open(); try {
    const c = x.s.capabilities;
    assert.equal(c.build, '0.37.0-m6.2'); assert.deepEqual(c.raiseModes, ['fallback', 'await']); assert.equal(c.raiseStable, true); assert.equal(c.raiseBeforeMove, true); assert.equal(c.activationTrace, true); assert.equal(c.raiseRearrive, true);
    const st = await x.s.call('status'), th = st.capabilities.threads;
    for (const k of ['process', 'reader', 'worker']) assert.ok(Number.isInteger(th[k]) && th[k] > 0, k + ' thread id: ' + JSON.stringify(th));
    assert.ok(Number.isInteger(th.safety), 'safety thread id (0 on the virtual desktop: no safety window)');
    for (const k of ['activationLost', 'raiseAwait', 'stableChecks', 'preRaises', 'rearrivals']) assert.equal(st.stats[k], 0, k);
  } finally { await x.close(); }
});

test('M6.2 raise mode await: one call, then the driver waits for the activation (no fallback); the Milestone 6.1 fallback record is unchanged without the field', { skip }, async () => {
  const x = await open(COVERED, { activationLagMs: 25 }); try {
    const [w1, w2] = x.desk.windows;
    const r = await click(x, w1, 'fold', { raiseMode: 'await' });
    const h = r.trace.hits.find((k) => k.raised); assert.ok(h, 'raised: ' + JSON.stringify(r.trace.hits));
    assert.equal(h.raise.mode, 'await'); assert.equal(h.raise.first, true); assert.equal(h.raise.fgAfterFirst, '0x0', 'right after the call the activation is still pending');
    assert.equal(h.raise.fallback, undefined, 'no BringWindowToTop / second call'); assert.equal(h.raise.result, true);
    // the driver waited for the activation (25 ms lag): judged by the time waited, not the number of polls - Windows CI 47751370319 recorded
    // 3 polls in 35 ms (Thread.Sleep(1) lasts one timer tick, up to 15.6 ms, there); Mono on Linux polls every millisecond
    assert.ok(h.raise.awaitMs >= 20 && h.raise.polls >= 1, 'waited for the activation: ' + JSON.stringify(h.raise));
    assert.equal(r.trace.beforePress.fg, hex(w1)); assert.ok((await events(x)).includes('click fold'));
    const r2 = await click(x, w2, 'call');   // default mode, w2 now covered by w1
    const h2 = r2.trace.hits.find((k) => k.raised); assert.ok(h2); assert.equal(h2.raise.mode, 'fallback'); assert.equal(h2.raise.fallback, true, 'as recorded on Windows CI 6.1: first call, then the fallback'); assert.equal(h2.raise.result, true);
    const st = await x.s.call('status'); assert.equal(st.stats.raiseAwait, 1);
  } finally { await x.close(); }
});

test('M6.2 raise mode await: a window that is not activated within raiseAwaitMs is refused BEFORE ANY INPUT (raise-unsettled, pressed:false)', { skip }, async () => {
  const x = await open(COVERED, { activationLagMs: 400 }); try {
    const [w1] = x.desk.windows;
    const { err } = await tryClick(x, w1, 'fold', { raiseMode: 'await', raiseAwaitMs: 30 });
    assert.ok(err, 'refused'); assert.equal(err.code, 'raise-unsettled'); assert.equal(err.reply.pressed, false, 'nothing was pressed');
    assert.ok(err.reply.trace && err.reply.trace.hits.some((h) => h.raise && h.raise.mode === 'await' && h.raise.result === false), 'the refusal keeps its trace');
    assert.deepEqual((await events(x)).filter((e) => /^(down|up|press|click) /.test(e)), [], 'no button went down');
    assert.equal((await x.s.call('status')).stats.raiseUnsettled, 1);
  } finally { await x.close(); }
});

test('M6.2 raiseStableMs: the activation leaving the raised target before the press refuses the press before input; without the field the click proceeds', { skip }, async () => {
  const run = async (more) => { const x = await open(COVERED, { deactivateAfterRaiseMs: 8 }); try { const r = await tryClick(x, x.desk.windows[0], 'fold', more); return { ...r, ev: await events(x), st: await x.s.call('status') }; } finally { await x.close(); } };
  const a = await run({ raiseStableMs: 40 });
  assert.ok(a.err, 'refused'); assert.equal(a.err.code, 'raise-unsettled'); assert.equal(a.err.reply.pressed, false); assert.match(a.err.message, /foreground window changed to 0x0/);
  assert.ok(a.err.reply.trace.stable && a.err.reply.trace.stable.stable === false && a.err.reply.trace.stable.samples >= 1, 'the stability samples are reported: ' + JSON.stringify(a.err.reply.trace.stable));
  assert.deepEqual(a.ev.filter((e) => /^(down|up|press|click) /.test(e)), [], 'no button went down'); assert.equal(a.st.stats.stableChecks, 1);
  const b = await run({});
  assert.ok(!b.err, 'without raiseStableMs: as in Milestone 6.1 (' + (b.err && b.err.message) + ')'); assert.ok(b.ev.includes('click fold'));
  const x = await open(COVERED); try { const r = await click(x, x.desk.windows[0], 'fold', { raiseStableMs: 20 }); assert.equal(r.trace.stable.stable, true); assert.ok(r.trace.stable.ms >= 19); } finally { await x.close(); }
  const y = await open({ tables: 1 }); try { const r = await click(y, y.desk.windows[0], 'fold', { raiseStableMs: 50 }); assert.equal(r.trace.stable, undefined, 'a click without a raise is not delayed'); } finally { await y.close(); }
});

test('M6.2 activation lost during the hold: the press no window received is reported with the windows at the point; one press, never repeated', { skip }, async () => {
  const x = await open({ tables: 2, dx: 0, dy: 0, clientW: 800 }, { deactivateOnPress: 1 }); try {   // two windows exactly on top of each other
    const [w1, w2] = x.desk.windows;
    const r = await click(x, w2, 'fold');
    assert.equal(r.press.activationLost, true, JSON.stringify(r.press)); assert.equal(r.press.capturedByControl, false, 'the control never took the press');
    assert.ok(Array.isArray(r.press.fgTrace) && r.press.fgTrace.some((e) => e.fg === '0x0'), 'foreground NULL during the hold: ' + JSON.stringify(r.press.fgTrace));
    assert.equal(r.press.fgState.fg, '0x0'); assert.ok(r.press.lostMs >= 0);
    const z = r.press.windowsAtPoint; assert.ok(Array.isArray(z) && z.length === 1 && z[0].hwnd === hex(w2), 'the z-order at the point down to the target: ' + JSON.stringify(z));
    assert.equal(r.drained, false, 'not reported as processed');
    const ev = await events(x); assert.equal(ev.filter((e) => e.startsWith('down ')).length, 1, 'exactly one press'); assert.ok(ev.includes('press-lost')); assert.ok(!ev.some((e) => e.startsWith('click ')), 'no click happened');
    const st = await x.s.call('status'); assert.equal(st.stats.activationLost, 1);
    const ok2 = await click(x, w2, 'call'); assert.equal(ok2.press.activationLost, false, 'a normal press: activation kept'); assert.deepEqual(ok2.press.fgTrace.map((e) => e.fg), [hex(w2)]); assert.equal(ok2.press.windowsAtPoint, undefined);
    assert.ok(w1);
  } finally { await x.close(); }
});

test('M6.2 raiseBeforeMove: a covered target is raised before the pointer moves (Milestone 6.1 order without the field)', { skip }, async () => {
  const order = async (more) => { const x = await open(COVERED); try { const r = await click(x, x.desk.windows[0], 'fold', more); const ev = await events(x); return { r, ev, st: await x.s.call('status') }; } finally { await x.close(); } };
  const a = await order({ raiseBeforeMove: true }), ia = a.ev.findIndex((e) => e.startsWith('raise ')), ma = a.ev.findIndex((e) => e.startsWith('move '));
  assert.ok(ia >= 0 && ma > ia, 'raise before the first movement: ' + JSON.stringify(a.ev.slice(0, 6)));
  assert.ok(a.r.trace.hits[0].preRaise === true && a.r.trace.hits[0].raised === true); assert.ok(!a.r.trace.hits.slice(1).some((h) => h.raised), 'no second raise at the click');
  assert.equal(a.st.stats.preRaises, 1); assert.ok(a.ev.includes('click fold'));
  const b = await order({}), ib = b.ev.findIndex((e) => e.startsWith('raise ')), mb = b.ev.findIndex((e) => e.startsWith('move '));
  assert.ok(mb >= 0 && ib > mb, 'without the field the raise happens at the click, after the movement');
});

// 0.37.0 M6.2 round 3. Windows CI runs 47720783184 (Milestone 6.1), 47751370319 and 47759443354: every press that no window received after
// a raise (8 with the fallback raise in 9 840 presses, 1 with the await raise in 9 821) followed a raise AT THE PRESS POINT with the pointer
// resting there since before the raise; about 2 ms after the button went down the activation went to the thread of the window that had
// covered the point, although WindowFromPoint and the press interlock already saw the target on top. staleRouting reproduces that outcome.
const STALE = { staleRouting: true };
const lostTo = (ev) => ev.filter((e) => e.startsWith('press-lost stale-route '));
test('M6.2 raiseRearrive: a press right after a raise at the point is lost under stale routing without the re-arrival (the round-3 model), and reaches the target with it', { skip }, async () => {
  for (const mode of ['await', 'fallback']) {
    const more = mode === 'await' ? { raiseMode: 'await' } : {};
    // control: no re-arrival - the press goes where the pointer last moved (the covering window): no click, activation lost, one press
    const a = await open(COVERED, STALE); try {
      const [w1, w2] = a.desk.windows;
      const r = await click(a, w1, 'fold', more); const ev = await events(a);
      assert.ok(r.trace.hits[0].raised === true && r.trace.hits[0].root === hex(w2), mode + ': raised at the point over the covering window: ' + JSON.stringify(r.trace.hits[0]));
      assert.equal(r.trace.hits[0].rearrive, undefined, 'no re-arrival without the field');
      assert.deepEqual(lostTo(ev), ['press-lost stale-route ' + w2.hwnd], mode + ': routed to the window that covered the point: ' + JSON.stringify(ev.slice(-8)));
      assert.ok(!ev.some((e) => e.startsWith('click ')), 'no click happened'); assert.equal(ev.filter((e) => e.startsWith('down ')).length, 1, 'exactly one press, never repeated');
      assert.equal(r.press.activationLost, true); assert.equal(r.press.capturedByControl, false);
    } finally { await a.close(); }
    // the repair: after the raise the pointer re-arrives (adjacent pixel inside the control, then back); the press reaches the target
    const b = await open(COVERED, STALE); try {
      const [w1] = b.desk.windows; const p = at(w1, 'fold');
      const r = await click(b, w1, 'fold', { ...more, raiseRearrive: true }); const ev = await events(b);
      const h = r.trace.hits.find((k) => k.raised); assert.ok(h && h.rearrive, mode + ': re-arrival recorded: ' + JSON.stringify(r.trace.hits));
      const v = h.rearrive.via; assert.equal(Math.abs(v.x - p.x) + Math.abs(v.y - p.y), 1, 'an adjacent pixel: ' + JSON.stringify(v));
      assert.ok(v.x >= p.region.x && v.x < p.region.x + p.region.w && v.y >= p.region.y && v.y < p.region.y + p.region.h, 'inside the control region');
      assert.equal(h.rearrive.rootAfter, hex(w1)); assert.ok(h.rearrive.ms >= 0 && h.rearrive.usEnd >= h.rearrive.us);
      const iRaise = ev.findIndex((e) => /^raise(-await)? /.test(e)), iDown = ev.findIndex((e) => e.startsWith('down '));
      const between = ev.slice(iRaise + 1, iDown).filter((e) => e.startsWith('move '));
      assert.deepEqual(between.map((e) => e.split(' ').slice(1, 3).join(',')), [v.x + ',' + v.y, p.x + ',' + p.y], mode + ': the two re-arrival steps between the raise and the press: ' + JSON.stringify(ev.slice(iRaise, iDown + 1)));
      assert.deepEqual(lostTo(ev), [], 'not lost'); assert.ok(ev.includes('click fold'), mode + ': the target received the click');
      assert.deepEqual(r.clickedAt, { x: p.x, y: p.y }, 'pressed at the checked point'); assert.equal(r.press.activationLost, false);
      const st = await b.s.call('status'); assert.equal(st.stats.rearrivals, 1); assert.equal(st.stats.activationLost, 0);
      // a press that needs no raise moves nothing extra
      const r2 = await click(b, w1, 'call', { ...more, raiseRearrive: true }); assert.ok(!r2.trace.hits.some((k) => k.raised || k.rearrive), 'no raise, no re-arrival');
      assert.equal((await b.s.call('status')).stats.rearrivals, 1);
    } finally { await b.close(); }
  }
});

test('M6.2 raiseRearrive: no free adjacent point inside the control refuses the press BEFORE ANY INPUT (raise-unsettled, pressed:false, never repeated)', { skip }, async () => {
  const x = await open(COVERED, STALE); try {
    const [w1] = x.desk.windows; const p = at(w1, 'fold');
    const { err } = await tryClick(x, w1, 'fold', { raiseMode: 'await', raiseRearrive: true, region: { x: p.x, y: p.y, w: 1, h: 1 } });
    assert.ok(err, 'refused'); assert.equal(err.code, 'raise-unsettled', err.message); assert.equal(err.reply.pressed, false); assert.match(err.message, /re-arrive/);
    const ev = await events(x); assert.equal(ev.filter((e) => e.startsWith('down ')).length, 0, 'nothing pressed'); assert.ok(!ev.some((e) => e.startsWith('click ')));
    assert.equal((await x.s.call('status')).stats.raiseUnsettled, 1);
  } finally { await x.close(); }
});

test('M6.2 raiseBeforeMove under stale routing: the pointer moves after the raise, so the press reaches the target without a re-arrival', { skip }, async () => {
  const x = await open(COVERED, STALE); try {
    const [w1] = x.desk.windows;
    const r = await click(x, w1, 'fold', { raiseMode: 'await', raiseBeforeMove: true, raiseRearrive: true }); const ev = await events(x);
    assert.ok(r.trace.hits[0].preRaise === true, 'raised before the movement'); assert.ok(!r.trace.hits.some((h) => h.rearrive), 'no raise at the point, so no re-arrival');
    assert.deepEqual(lostTo(ev), []); assert.ok(ev.includes('click fold'));
  } finally { await x.close(); }
});

test('M6.2 press guard: a press that reaches a control spanning the screen (the desktop under a table that vanished at the press) is reported as it was released, and the driver\'s own release move is not read as manual input; a real manual move still is', { skip }, async () => {
  // Windows CI run 47751370319 (overlapping-faults control): table 2 was minimised at the instant of a press, which reached the desktop's
  // full-screen list view. The guard moved the pointer "below" that control, Windows clamped it to the bottom row, and the next operation
  // read the driver's own move as manual input: both tables yielded (manual-override) for the rest of the run.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'em-vd62-')), file = path.join(dir, 'desk.json');
  const desk = U.virtualDesktop(file, { tables: 2, dx: 1000, dy: 0, clientW: 800 }), [w1, w2] = desk.windows;
  const shell = { hwnd: 0x100DA, pid: 900, start: 1, title: '', class: 'Progman', exe: 'C:/Windows/explorer.exe', window: { x: 0, y: 0, w: 1920, h: 1080 }, client: { x: 0, y: 0, w: 1920, h: 1080 },
    controls: [{ hwnd: 0x100DB, class: 'SysListView32', text: 'desktop', box: { x: 0, y: 0, w: 1920, h: 1080 } }] };
  fs.writeFileSync(file, JSON.stringify({ screen: desk.screen, windows: [shell, ...desk.windows], closeOnPress: w1.hwnd }));   // the shell is beneath both tables
  const t = D.spawnTransport({ exe: cmd.exe, args: [...cmd.pre, '--backend', 'virtual', '--virtual-desktop', file] }), s = new D.DriverSession(t, { timeoutMs: 20000 }), x = { s };
  try {
    await s.hello(); await s.call('arm');
    for (const w of desk.windows) await s.call('register-target', { hwnd: hex(w), authorization: U.authorization({ executable: { fileName: 'EightMaxTestTable.exe', sha256: U.virtualSha(w.pid) } }) });
    await new Promise((r) => setTimeout(r, 1700));   // past the driver's grace after arming: a cursor change between operations now counts as manual input
    const p = at(w1, 'call'), a = await tryClick(x, w1, 'call');
    assert.ok(a.err, 'the guarded press is refused'); assert.equal(a.err.code, 'press-misdirected', String(a.err && a.err.message));
    assert.match(a.err.message, /reached window 0x100DA\. The control it reached covers the whole screen, so the release could not be moved off it \(released at \d+,1079\); the action is not repeated/);
    let ev = await events(x);
    assert.ok(ev.includes('closed ' + w1.hwnd), 'table 1 vanished at the press: ' + ev.join(', ')); assert.ok(ev.includes('press desktop ' + 0x100DB), 'the press reached the desktop list view');
    assert.ok(ev.some((e) => e.startsWith('move ' + p.x + ' 1079 ')), 'the release move was clamped to the bottom row, as Windows does');
    assert.ok(!ev.some((e) => /^click (fold|check|call|raise)$/.test(e)), 'no table control was clicked');
    const b = await tryClick(x, w2, 'fold');
    assert.ok(b.reply && b.reply.ok, 'the next press on table 2 goes through (before: manual-override): ' + (b.err && b.err.code + ' ' + b.err.message));
    ev = await events(x); assert.ok(ev.includes('click fold'));
    await s.call('virtual-user-move', { x: 900, y: 500 });
    const c = await tryClick(x, w2, 'check'); assert.ok(c.err, 'a real manual move is still detected'); assert.equal(c.err.code, 'manual-override');
    const st = await s.call('status'); assert.equal(st.stats.misdirectedPresses, 1);
  } finally { await closeDriver(s, t); }
});

test('M6.2 malformed raise fields are refused before any input', { skip }, async () => {
  const x = await open(); try {
    const w = x.desk.windows[0];
    for (const bad of [{ raiseMode: 'force' }, { raiseMode: 1 }, { raiseAwaitMs: 5 }, { raiseAwaitMs: 2000 }, { raiseStableMs: 501 }, { raiseStableMs: 1.5 }, { raiseBeforeMove: 'yes' }, { raiseRearrive: 'yes' }, { raiseRearrive: 1 }]) {
      const { err } = await tryClick(x, w, 'fold', bad); assert.ok(err, JSON.stringify(bad)); assert.equal(err.code, 'bad-request', JSON.stringify(bad)); assert.equal(err.reply.pressed, false);
    }
    assert.deepEqual((await events(x)).filter((e) => /^(down|up|press|click|move) /.test(e)), [], 'nothing moved or pressed');
  } finally { await x.close(); }
});

test('M6.2 Workbench side: raise mode await and raise before the pointer moves are the defaults (sent when the driver offers them); fallback, the Milestone 6.1 order, the stability check and the re-arrival only when chosen AND offered; invalid options are refused when the driver object is made', async () => {
  const sent = []; const box = { x: 0.1, y: 0.1, w: 0.1, h: 0.1 }, client = { x: 0, y: 0, w: 800, h: 600 };
  const session = (caps) => ({ capabilities: caps, call: async (c, args) => { sent.push({ c, args }); return { ok: true, drained: true }; } });
  const mk = (o, caps) => new D.WindowsUiDriver({ session: session(caps), hwnd: '0x10', pipeline: 'optimized', expectClient: () => client, ...o });
  const all = { raiseModes: ['fallback', 'await'], raiseStable: true, raiseBeforeMove: true, raiseRearrive: true };
  // 0.37.0 M6.2 (expectation changed, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.2.md): the default raise mode is await - every press the
  // simulator never received in the multi-table runs of Milestones 6.1 and 6.2 followed the fallback's second SetForegroundWindow
  // 0.37.0 M6.2 round 5 (expectation changed): the target is raised before the pointer moves by default (sent when the driver offers it);
  // the pointer re-arrival (the round-3 default) is off: it did not reduce the losses on Windows CI (run 47769056464)
  await mk({}, all).activate('fold', box); let a = sent.pop().args; assert.equal(a.raiseMode, 'await', 'await by default'); assert.equal(a.raiseStableMs, undefined);
  assert.equal(a.raiseBeforeMove, true, 'raise before the pointer moves by default'); assert.equal(a.raiseRearrive, undefined, 'no re-arrival by default');
  await mk({ raiseBeforeMove: false }, all).activate('fold', box); a = sent.pop().args; assert.equal(a.raiseBeforeMove, undefined, 'the Milestone 6.1 order when chosen (comparison runs)'); assert.equal(a.raiseMode, 'await');
  await mk({ raiseRearrive: true }, all).activate('fold', box); a = sent.pop().args; assert.equal(a.raiseRearrive, true, 're-arrival when chosen (comparison runs)');
  await mk({ raiseRearrive: true }, { raiseModes: ['fallback', 'await'], raiseStable: true, raiseBeforeMove: true }).activate('fold', box); a = sent.pop().args; assert.equal(a.raiseRearrive, undefined, 'not sent to a driver that does not offer it'); assert.equal(a.raiseBeforeMove, true);
  await mk({}, { raiseModes: ['fallback', 'await'], raiseStable: true }).activate('fold', box); a = sent.pop().args; assert.equal(a.raiseBeforeMove, undefined, 'raise before move is not sent to a driver that does not offer it');
  assert.throws(() => mk({ raiseRearrive: 'yes' }, all), /raiseRearrive/); assert.throws(() => mk({ raiseBeforeMove: 'yes' }, all), /raiseBeforeMove/);
  await mk({ raiseMode: 'fallback' }, all).activate('fold', box); a = sent.pop().args; assert.equal(a.raiseMode, undefined, 'fallback = the driver\'s own Milestone 6.1 raise (no field, the 6.1 request)');
  await mk({}, {}).activate('fold', box); a = sent.pop().args; assert.equal(a.raiseMode, undefined, 'a 6.1 driver (no raiseModes capability) is not sent the field: it raises as in 6.1');
  await mk({ raiseMode: 'await', raiseStableMs: 30, raiseBeforeMove: true }, all).activate('fold', box); a = sent.pop().args; assert.equal(a.raiseMode, 'await'); assert.equal(a.raiseStableMs, 30); assert.equal(a.raiseBeforeMove, true);
  await mk({ raiseMode: 'await', raiseStableMs: 30, raiseBeforeMove: true }, {}).activate('fold', box); a = sent.pop().args; assert.equal(a.raiseMode, undefined, 'a 6.1 driver is not sent fields it does not know'); assert.equal(a.raiseStableMs, undefined); assert.equal(a.raiseBeforeMove, undefined);
  assert.throws(() => mk({ raiseMode: 'force' }, all)); assert.throws(() => mk({ raiseStableMs: 900 }, all)); assert.throws(() => mk({ raiseStableMs: -1 }, all));
  const lc = fs.readFileSync(path.join(__dirname, '..', 'tools', 'lifecycle-acceptance-0362m2.cjs'), 'utf8');
  assert.match(lc, /if \(has\('raise-await'\)\) o\.raiseMode = 'await'/); assert.match(lc, /\.\.\.RAISE_OPTS,/);
  assert.match(lc, /if \(RAISE_MODE_ARG !== null\) o\.raiseMode = RAISE_MODE_ARG/, '--raise-mode fallback|await chooses the raise explicitly (comparison runs)');
  assert.match(lc, /arg\('raise-rearrive', null\)/, '--raise-rearrive on|off (comparison runs)'); assert.match(lc, /o\.raiseRearrive = rr === 'on'/);
  assert.match(lc, /if \(v === 'off'\) o\.raiseBeforeMove = false;/, '--raise-before-move off: the Milestone 6.1 order (comparison runs)');
  const ga = fs.readFileSync(path.join(__dirname, '..', 'tools', 'gameplay-acceptance-0362m3.cjs'), 'utf8'); assert.match(ga, /raiseMode: M2\.RAISE_OPTS\.raiseMode \|\| 'await',/, 'every report names the raise mode in effect');
  assert.match(ga, /raiseRearrive: M2\.RAISE_OPTS\.raiseRearrive === true, raiseBeforeMove: M2\.RAISE_OPTS\.raiseBeforeMove !== false,/, 'every report says whether the target was raised before the pointer moved and whether the pointer re-arrived');
  const sc = fs.readFileSync(path.join(__dirname, '..', 'src', 'simulator-controls.js'), 'utf8'); assert.match(sc, /raiseMode: o\.raiseMode, raiseStableMs: o\.raiseStableMs, raiseBeforeMove: o\.raiseBeforeMove, raiseRearrive: o\.raiseRearrive,/, 'an option that was not chosen keeps the client default');
});
