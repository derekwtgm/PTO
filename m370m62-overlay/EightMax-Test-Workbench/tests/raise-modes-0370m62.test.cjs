'use strict';
// 0.37.0 Milestone 6.2: input delivery around raises and activation changes, on the virtual desktop (the REAL driver code; Mono on Linux).
//   * raise mode "await" (asked per request): one SetForegroundWindow, then wait until the window's own thread has processed its activation -
//     no BringWindowToTop / second call; a window that is not activated in time is refused BEFORE ANY INPUT (raise-unsettled, pressed:false);
//   * raiseStableMs: after a raise the target must stay foreground, active and on top at the point right before the press, else refused
//     before input; raiseBeforeMove: the target is raised before the pointer moves;
//   * every guarded press records the foreground during the hold; a press after which the activation leaves the target (the Milestone 6.1
//     heavy-load presses that no window received) is reported (press.activationLost) with the windows at the point - and never repeated;
//   * malformed raise fields are refused before input; without the new fields every request behaves as in Milestone 6.1.
const test = require('node:test'), assert = require('node:assert/strict'), path = require('path'), os = require('os'), fs = require('fs');
const U = require('./input-util-035.cjs'), D = require('../src/windows-input-driver.js');
let cmd; try { cmd = U.driverCommand(); } catch (e) { cmd = null; }
const skip = cmd ? false : 'needs desktop/bin/EightMaxInput.exe (Windows) or Mono mcs+mono (Linux)';
async function open(o = {}, extra = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'em-vd62-')), file = path.join(dir, 'desk.json'), desk = U.virtualDesktop(file, o);
  if (Object.keys(extra).length) fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, 'utf8')), ...extra }));
  const t = D.spawnTransport({ exe: cmd.exe, args: [...cmd.pre, '--backend', 'virtual', '--virtual-desktop', file] }), s = new D.DriverSession(t, { timeoutMs: 20000 });
  await s.hello(); await s.call('arm');
  for (const w of desk.windows) await s.call('register-target', { hwnd: hex(w), authorization: U.authorization({ executable: { fileName: 'EightMaxTestTable.exe', sha256: U.virtualSha(w.pid) } }) });
  return { s, t, desk, close: () => s.close() };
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
    assert.equal(c.build, '0.37.0-m6.2'); assert.deepEqual(c.raiseModes, ['fallback', 'await']); assert.equal(c.raiseStable, true); assert.equal(c.raiseBeforeMove, true); assert.equal(c.activationTrace, true);
    const st = await x.s.call('status'), th = st.capabilities.threads;
    for (const k of ['process', 'reader', 'worker']) assert.ok(Number.isInteger(th[k]) && th[k] > 0, k + ' thread id: ' + JSON.stringify(th));
    assert.ok(Number.isInteger(th.safety), 'safety thread id (0 on the virtual desktop: no safety window)');
    for (const k of ['activationLost', 'raiseAwait', 'stableChecks', 'preRaises']) assert.equal(st.stats[k], 0, k);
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

test('M6.2 malformed raise fields are refused before any input', { skip }, async () => {
  const x = await open(); try {
    const w = x.desk.windows[0];
    for (const bad of [{ raiseMode: 'force' }, { raiseMode: 1 }, { raiseAwaitMs: 5 }, { raiseAwaitMs: 2000 }, { raiseStableMs: 501 }, { raiseStableMs: 1.5 }, { raiseBeforeMove: 'yes' }]) {
      const { err } = await tryClick(x, w, 'fold', bad); assert.ok(err, JSON.stringify(bad)); assert.equal(err.code, 'bad-request', JSON.stringify(bad)); assert.equal(err.reply.pressed, false);
    }
    assert.deepEqual((await events(x)).filter((e) => /^(down|up|press|click|move) /.test(e)), [], 'nothing moved or pressed');
  } finally { await x.close(); }
});

test('M6.2 Workbench side: raise mode await is the default (sent when the driver offers it); fallback and the other options only when chosen AND offered; invalid options are refused when the driver object is made', async () => {
  const sent = []; const box = { x: 0.1, y: 0.1, w: 0.1, h: 0.1 }, client = { x: 0, y: 0, w: 800, h: 600 };
  const session = (caps) => ({ capabilities: caps, call: async (c, args) => { sent.push({ c, args }); return { ok: true, drained: true }; } });
  const mk = (o, caps) => new D.WindowsUiDriver({ session: session(caps), hwnd: '0x10', pipeline: 'optimized', expectClient: () => client, ...o });
  const all = { raiseModes: ['fallback', 'await'], raiseStable: true, raiseBeforeMove: true };
  // 0.37.0 M6.2 (expectation changed, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.2.md): the default raise mode is await - every press the
  // simulator never received in the multi-table runs of Milestones 6.1 and 6.2 followed the fallback's second SetForegroundWindow
  await mk({}, all).activate('fold', box); let a = sent.pop().args; assert.equal(a.raiseMode, 'await', 'await by default'); assert.equal(a.raiseStableMs, undefined); assert.equal(a.raiseBeforeMove, undefined);
  await mk({ raiseMode: 'fallback' }, all).activate('fold', box); a = sent.pop().args; assert.equal(a.raiseMode, undefined, 'fallback = the driver\'s own Milestone 6.1 raise (no field, the 6.1 request)');
  await mk({}, {}).activate('fold', box); a = sent.pop().args; assert.equal(a.raiseMode, undefined, 'a 6.1 driver (no raiseModes capability) is not sent the field: it raises as in 6.1');
  await mk({ raiseMode: 'await', raiseStableMs: 30, raiseBeforeMove: true }, all).activate('fold', box); a = sent.pop().args; assert.equal(a.raiseMode, 'await'); assert.equal(a.raiseStableMs, 30); assert.equal(a.raiseBeforeMove, true);
  await mk({ raiseMode: 'await', raiseStableMs: 30, raiseBeforeMove: true }, {}).activate('fold', box); a = sent.pop().args; assert.equal(a.raiseMode, undefined, 'a 6.1 driver is not sent fields it does not know'); assert.equal(a.raiseStableMs, undefined); assert.equal(a.raiseBeforeMove, undefined);
  assert.throws(() => mk({ raiseMode: 'force' }, all)); assert.throws(() => mk({ raiseStableMs: 900 }, all)); assert.throws(() => mk({ raiseStableMs: -1 }, all));
  const lc = fs.readFileSync(path.join(__dirname, '..', 'tools', 'lifecycle-acceptance-0362m2.cjs'), 'utf8');
  assert.match(lc, /if \(has\('raise-await'\)\) o\.raiseMode = 'await'/); assert.match(lc, /\.\.\.RAISE_OPTS,/);
  assert.match(lc, /if \(RAISE_MODE_ARG !== null\) o\.raiseMode = RAISE_MODE_ARG/, '--raise-mode fallback|await chooses the raise explicitly (comparison runs)');
  const ga = fs.readFileSync(path.join(__dirname, '..', 'tools', 'gameplay-acceptance-0362m3.cjs'), 'utf8'); assert.match(ga, /raiseMode: M2\.RAISE_OPTS\.raiseMode \|\| 'await',/, 'every report names the raise mode in effect');
  const sc = fs.readFileSync(path.join(__dirname, '..', 'src', 'simulator-controls.js'), 'utf8'); assert.match(sc, /raiseMode: o\.raiseMode, raiseStableMs: o\.raiseStableMs, raiseBeforeMove: o\.raiseBeforeMove === true/);
});
