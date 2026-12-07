'use strict';
// 0.37.0 Milestone 6.3, priority 2: ACTION CONFIRMATION across hand transitions (src/frame-stamp.js, src/simulator-controls.js _confirm).
// Milestone 6.2 (report 5.3): a press that ENDED a hand could be applied by the simulator but not confirmed - the completed hand was shown
// for about a second, the confirmation's capture arrived after the next hand had started, and the new hand holds no record of the old one;
// the table was paused for review (safe, but the run failed its pause check). Now the simulator draws an ACTION JOURNAL in every frame
// (frame stamp, top edge: how many window actions it accepted and refused, and the last accepted one), and the host can wait for the
// status strip to change and return the frame in ONE request (raw frame route, waitChange). A press is confirmed from the journal even when
// the next hand is already on the screen; a press the table refused, a duplicate and a different action are told apart; nothing is ever
// repeated, and an outcome that is still uncertain keeps the safe pause.
const test = require('node:test'), assert = require('node:assert/strict');
const SC = require('../src/simulator-controls.js'), SP = require('../src/simulator-profiles.js'), SCH = require('../src/input-scheduler.js'), XA = require('../src/execution-adapters.js'), M = require('../src/input-motion.js');
const LC = require('../src/window-lifecycle.js'), FS = require('../src/frame-stamp.js'), SS = require('../src/status-strip.js'), RAW = require('../src/raw-capture.js'), FP = require('../src/frame-pool.js');
const { lifecycleHost, TOKEN, SHA } = require('./lifecycle-host-fixture.cjs'), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MOTION = M.profile({ maxSpeed: 1200, arc: 0.12, maxDeviationPx: 240 });
async function until(pred, ms) { const end = performance.now() + ms; while (performance.now() < end) { if (pred()) return true; await sleep(10); } return pred(); }

function rig(o = {}) {
  const host = lifecycleHost(1, { handGapMs: 1, raw: o.raw !== false, ...(o.host || {}) }), w = host.byId(1);
  const api = new SC.HostApi({ token: TOKEN, fetch: host.fetch, ...(o.raw !== false ? { rawFetch: RAW.viaFetch((u, i) => host.fetch(u, i)) } : {}) });
  const session = SC.hostSession(api), sched = new SCH.InputScheduler({ maxQueue: 8, onCancel: () => session.request('cancel-all') });
  session.capabilities = { signedCurves: true, maxDeviationPx: true, singleClickGuardMaxMs: 540 };
  const auth = SC.authorizations({ environment: 'confirmation-test', approvedBy: 'unit test', exeFileName: 'EightMaxTestTable.exe', exeSha256: SHA });
  const t = new SC.SimulatorTable({ id: 1, window: { hwnd: w.hwnd, pid: w.pid, title: 'EightMax Test Table 01', client: w.client }, identity: LC.identityOf({ hwnd: w.hwnd, pid: w.pid, processStart: w.processStart, className: w.className, exe: w.exe, client: w.client, dpiScale: 1 }, { exeSha256: SHA }),
    profile: SP.fixtureProfile({ exeSha256: SHA }), api, session, scheduler: sched, qaAuthorization: auth.qa, recorder: new XA.DiagnosticsRecorder({ max: 5000 }), allowScripted: true, seed: 5, timing: { postClickSettleMs: 0 }, motion: MOTION, movement: { pattern: 'straight', seed: 1 },
    options: { decisionWindowMs: 10000, pollMs: 5, idlePollMs: 5, postActionTimeoutMs: 1500, stopOnPause: false, retryBaseMs: 40, retryMaxMs: 320, ...(o.options || {}) } });
  return { host, w, t };
}
async function finish(R, run) { R.t.stop('test end'); let tm; await Promise.race([run, new Promise((r) => { tm = setTimeout(r, 5000); })]); clearTimeout(tm); R.t.dispose(); R.host.dispose(); }
const inputs = (host, hwnd) => host.log.filter((e) => e.kind === 'input' && e.hwnd === hwnd).length;

test('M6.3 frame stamp: round trip at every width; a torn frame (top and bottom from two renders) and a damaged stamp are told apart from no stamp', () => {
  for (const w of [FS.MIN_WIDTH, 640, 800, 960, 1337, 1920, 3840]) {
    const h = Math.round(w / 1.6), img = { width: w, height: h, data: new Uint8ClampedArray(w * h * 4).fill(60) };
    FS.draw(img, { revision: 54321, journal: { count: 255, hand: 300, seat: 7, control: 'raise', amount: 5000, refused: 17 } });
    assert.deepEqual(FS.read(img), { ok: true, revision: 54321, journal: { count: 255, hand: 300 & 0xff, seat: 7, control: 4, controlName: 'raise', amount: 5000 & 0xfff, refused: 1 } }, 'width ' + w);
    const r = FS.regionPx(w, h); assert.ok(r && r.y === 0 && r.x > 0 && r.x + r.width <= w);
  }
  // narrower than MIN_WIDTH: no stamp is drawn (it could not be read back) and the frame reads as carrying none
  for (const nw of [FS.MIN_WIDTH - 1, 480, 320]) { const nh = Math.round(nw / 1.6), img = { width: nw, height: nh, data: new Uint8ClampedArray(nw * nh * 4).fill(60) }; FS.draw(img, { revision: 7, journal: { count: 1 } });
    assert.ok(img.data.every((v) => v === 60), 'nothing drawn at width ' + nw); assert.equal(FS.read(img).absent, true); assert.equal(FS.regionPx(nw, nh), null); }
  const w = 800, h = 500, mk = () => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4).fill(40) });
  const blank = mk(); assert.equal(FS.read(blank).ok, false); assert.equal(FS.read(blank).absent, true, 'no stamp at all');
  const a = FS.draw(mk(), { revision: 10, journal: { count: 3 } }), b = FS.draw(mk(), { revision: 11, journal: { count: 4 } });
  const torn = mk(); torn.data.set(a.data.subarray(0, w * 4 * 4)); torn.data.set(b.data.subarray(w * 4 * 4), w * 4 * 4);   // rows 0-3 of one render, the rest of the next
  const tr = FS.read(torn); assert.equal(tr.ok, false); assert.equal(tr.absent, false, 'a damaged stamp is not "no stamp": ' + tr.reason);
  assert.equal(FS.read({ width: w, height: h, data: new Uint8ClampedArray(0) }).ok, false, 'a released frame reads nothing');
});

test('M6.3 frame stamp: what happened to ONE press - none, accepted, refused, duplicate, a different action, unclear (counts wrap)', () => {
  const j = (count, refused, x = {}) => ({ count, refused, hand: 0, seat: 0, control: 0, amount: 0, ...x });
  const sent = { seat: 3, type: 'raise', amount: 900 };
  assert.equal(FS.compare(j(5, 2), j(5, 2), sent, 12).status, 'none');
  assert.equal(FS.compare(j(5, 2), j(6, 2, { hand: 12, seat: 3, control: FS.CONTROL.raise, amount: 900 }), sent, 12).status, 'accepted');
  assert.equal(FS.compare(j(255, 15), j(0, 15, { hand: 12, seat: 3, control: FS.CONTROL.allin, amount: 1400 }), sent, 12).status, 'accepted', 'count wraps; a raise that became all-in is the press');
  assert.equal(FS.compare(j(5, 15), j(5, 0), sent, 12).status, 'refused', 'refusal count wraps');
  assert.equal(FS.compare(j(5, 2), j(7, 2), sent, 12).status, 'duplicate');
  assert.equal(FS.compare(j(5, 2), j(6, 2, { hand: 12, seat: 4, control: FS.CONTROL.raise, amount: 900 }), sent, 12).status, 'mismatch', 'another seat');
  assert.equal(FS.compare(j(5, 2), j(6, 2, { hand: 12, seat: 3, control: FS.CONTROL.raise, amount: 800 }), sent, 12).status, 'mismatch', 'another amount');
  assert.equal(FS.compare(j(5, 2), j(6, 2, { hand: 13, seat: 3, control: FS.CONTROL.raise, amount: 900 }), sent, 12).status, 'mismatch', 'another hand');
  assert.equal(FS.compare(j(5, 2), j(6, 3), sent, 12).status, 'unclear', 'accepted and refused at once');
  assert.equal(FS.compare(null, j(6, 3), sent, 12).status, 'unclear');
});

test('M6.3 confirmation: presses that END a hand are confirmed after the next hand is on the screen (journal); nothing paused, nothing repeated', async () => {
  // the next hand starts 1 ms after a hand ends and every capture takes 120 ms: the confirmation's capture regularly shows the NEXT hand
  const R = rig(), { t, w, host } = R; w.captureDelayMs = 120;
  const run = t.run(Infinity);
  try {
    assert.ok(await until(() => t.m.confirmedAfterHandEnd >= 3 || t.lc.is(LC.STATES.SAFETY_PAUSED), 90000), 'hand-ending presses confirmed after the hand ended: ' + t.m.confirmedAfterHandEnd + ' ' + t.paused);
    assert.equal(t.lc.is(LC.STATES.SAFETY_PAUSED), false, 'no safety pause: ' + t.paused);
    const rep = t.report(); assert.ok(rep.confirmation.by.journal >= 3, JSON.stringify(rep.confirmation)); assert.equal(rep.transport.raw, true); assert.ok(rep.transport.hostWaits.requests > 0);
    assert.equal(t.m.ambiguous || 0, 0); assert.equal(rep.confirmation.journalDuplicates, 0); assert.equal(rep.confirmation.unaccountedInputs, 0);
    // the action history keeps the hand of each press, also of one confirmed after its hand ended
    const ended = t.history.filter((h) => h.handEnded); assert.ok(ended.length >= 3); assert.ok(ended.every((h) => Number.isInteger(h.hand) && h.confirmedBy === 'journal'));
    // the simulator's own record: every press the Workbench confirmed was applied, once (no duplicate input)
    const d = w.dealer; assert.equal(d.counts.accepted, t.m.confirmed, 'accepted by the table = confirmed by the Workbench'); assert.equal(d.counts.windowRefused, 0);
    assert.equal(host.stats.violations.length, 0, host.stats.violations.join('; '));
  } finally { await finish(R, run); }
});

test('M6.3 confirmation: without the journal (Milestone 6.2 behaviour) the same hand-ending presses are not confirmable - the table pauses for review', async () => {
  // the defect, reproduced: same table and timing, frame stamp and host wait off, PNG transport
  const R = rig({ raw: false, options: { frameStamp: false, confirmWait: false } }), { t, w } = R; w.captureDelayMs = 120;
  const run = t.run(Infinity);
  try {
    assert.ok(await until(() => t.lc.is(LC.STATES.SAFETY_PAUSED), 90000), 'paused for review (applied but not confirmable)');
    const last = t.log[t.log.length - 1]; assert.notEqual(last.status, 'confirmed'); assert.equal(t.m.confirmedAfterHandEnd, 0);
    const d = w.dealer; assert.equal(d.counts.accepted, t.m.confirmed + 1, 'the table applied the press the Workbench could not confirm');
  } finally { await finish(R, run); }
});

test('M6.3 confirmation: a press the table REFUSED is known from the journal at once (clean rejection, no repeat, safe pause)', async () => {
  // the operator pauses the tournament while the Workbench's press is on its way (after the wager is typed, before the button is pressed):
  // the table refuses the press (nothing is applied while paused) and is resumed straight after it
  let arm = false, refusedAt = null, pausedOk = null;
  const R = rig({ host: { format: 'tournament-8max',
    duringMove: async (tb, body) => { if (arm && refusedAt === null && body.cmd !== 'enter-text') { refusedAt = tb.dealer.counts.windowRefused; pausedOk = tb.dealer.pauseTournament().ok; } },
    afterClick: async (tb) => { if (refusedAt !== null && tb.dealer.paused) tb.dealer.resumeTournament(); } } });
  const { t, w, host } = R; const run = t.run(Infinity);
  try {
    assert.ok(await until(() => t.m.confirmed >= 3, 30000)); const c0 = t.m.confirmed; arm = true;
    assert.ok(await until(() => t.lc.is(LC.STATES.SAFETY_PAUSED), 20000), 'paused');
    assert.equal(pausedOk, true, 'the tournament was paused during the move'); assert.equal(w.dealer.counts.windowRefused, refusedAt + 1, 'the table refused one press');
    const e = t.log[t.log.length - 1]; assert.equal(e.status, 'rejected', JSON.stringify({ status: e.status, reason: e.reason })); assert.match(e.reason || '', /refused/);
    assert.equal(t.m.journalRefused, 1); assert.equal(t.m.confirmed, c0);
    const n = inputs(host, w.hwnd); await sleep(400); assert.equal(inputs(host, w.hwnd), n, 'nothing repeated while paused');
    assert.equal(t.resume(), true); assert.ok(await until(() => t.m.confirmed > c0, 20000), 'play continues after Resume');
  } finally { await finish(R, run); }
});

test('M6.3 confirmation: a second, unsent input inside the confirmation (a duplicate) is never reported as confirmed - safe pause', async () => {
  let arm = false, dup = 0;
  const R = rig({ host: { afterClick: async (tb, body) => { if (arm && !dup) { dup++; const l = tb.dealer.legal(); tb.dealer.onWindow({ type: 'action', control: l.check ? 'check' : l.call ? 'call' : 'fold', wager: '', rev: tb.dealer.rev }); } } } });
  const { t, w } = R; const run = t.run(Infinity);
  try {
    assert.ok(await until(() => t.m.confirmed >= 3, 30000)); const c0 = t.m.confirmed; arm = true;
    assert.ok(await until(() => t.lc.is(LC.STATES.SAFETY_PAUSED), 20000), 'paused for review');
    assert.equal(dup, 1); const e = t.log[t.log.length - 1]; assert.notEqual(e.status, 'confirmed');
    assert.ok(t.m.journalDuplicates + t.m.unaccountedInputs >= 1, JSON.stringify(t.report().confirmation)); assert.equal(t.m.confirmed, c0);
  } finally { await finish(R, run); }
});

test('M6.3 capture: the host waits for the strip to change and returns the frame in one request; pooled frames are all returned', async () => {
  const R = rig(), { t, w } = R; w.captureDelayMs = 5; const st0 = FP.shared.stats();
  const run = t.run(Infinity);
  try {
    assert.ok(await until(() => t.m.confirmed >= 12, 60000));
    const rep = t.report(); assert.ok(rep.transport.hostWaits.requests >= 12); assert.ok(rep.transport.hostWaits.changed >= 12); assert.ok(rep.frameStamp.seen); assert.equal(rep.frameStamp.tornFrames, 0);
  } finally { await finish(R, run); }
  const st = FP.shared.stats(); assert.ok(st.reused - st0.reused > 20, 'frame memory reused: ' + JSON.stringify(st)); assert.equal(st.extraUnref, 0, 'no frame released twice');
  assert.equal(st.outstanding, st0.outstanding, 'every frame of the disposed table went back to the pool');
});

test('M6.3 late evidence: an action left unconfirmed (no frame during its confirmation) is shown by the first later frame - applied or not - recorded only; paused until Resume, nothing repeated', async () => {
  // no frame arrives during the confirmation (every capture fails, as while a window is minimised or the host is unreachable); the
  // table pauses for review. After the operator's Resume the first stamped frame's journal shows what the table did with the press.
  for (const applied of [true, false]) {
    let arm = false, armed = false, failed = false;
    const R = rig({ host: {
      duringMove: async (tb, body) => { if (arm && !armed && body.cmd !== 'enter-text') { armed = true; if (!applied) tb.dealer.dropNextAction(1); } },
      afterClick: async (tb) => { if (armed && !failed) { failed = true; tb.transient = 100000; tb.transientCode = 'capture-failed'; } } } });
    const { t, w, host } = R, d = w.dealer; w.transient = 0; const run = t.run(Infinity);
    try {
      assert.ok(await until(() => t.m.confirmed >= 3, 30000)); arm = true;
      assert.ok(await until(() => t.lc.is(LC.STATES.SAFETY_PAUSED), 30000), 'paused for review: ' + t.lc.state);
      const e = t.log[t.log.length - 1], c0 = t.m.confirmed; assert.notEqual(e.status, 'confirmed'); assert.equal(e.lateEvidence, undefined, 'nothing known yet');
      assert.equal(d.counts.accepted, applied ? c0 + 1 : c0, 'the table ' + (applied ? 'applied' : 'never applied') + ' the press');
      const n = inputs(host, w.hwnd); await sleep(300); assert.equal(inputs(host, w.hwnd), n, 'nothing repeated while paused');
      w.transient = 0; const h0 = t.historyTotal, outcome0 = e.outcome;
      assert.equal(t.resume(), true);
      assert.ok(await until(() => !!e.lateEvidence, 20000), 'late evidence recorded after Resume');
      assert.equal(e.lateEvidence.status, applied ? 'applied' : 'not-applied', JSON.stringify(e.lateEvidence)); assert.equal(e.outcome, outcome0, 'the outcome class is unchanged');
      assert.equal(t.m.lateEvidence[applied ? 'applied' : 'not-applied'], 1); assert.equal(inputs(host, w.hwnd), n, 'the late evidence came before any further input');
      const rec = t.unconfirmed[t.unconfirmed.length - 1]; assert.equal(rec.lateEvidence, e.lateEvidence, 'the unconfirmed-input record carries it');
      if (applied) { const h = t.history[t.history.length - 1]; assert.equal(t.historyTotal, h0 + 1); assert.deepEqual([h.late, h.confirmedBy, h.hand], [true, 'journal-late', e.hand]); }
      else assert.equal(t.historyTotal, h0, 'an action the table never applied is not in the history');
      assert.ok(await until(() => t.m.confirmed > c0, 20000), 'play continues after Resume'); assert.equal(t.m.unaccountedInputs, 0, 'the applied press is not taken for an unsent input');
      assert.equal(d.counts.accepted, t.m.confirmed + (applied ? 1 : 0), 'every press applied once');
    } finally { await finish(R, run); }
  }
});
