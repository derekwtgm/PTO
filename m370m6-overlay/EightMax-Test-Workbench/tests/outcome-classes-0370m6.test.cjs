'use strict';
// 0.37.0 Milestone 6: every input operation ends in exactly ONE outcome class (acceptance criteria B): confirmed | rejected |
// planned-interruption | safety-refusal | invalid-target | unconfirmed. Deterministic regression tests of the defects reproduced in
// Milestone 6 (production SimulatorTable / InputScheduler / adapters against the in-process fake desktop host):
//   * Milestone 5 CI run 47359422143: actions applied ~150 ms before a harness stop were left 'uncertain' because the stop abandoned the
//     confirmation. With confirmAfterStop (the acceptance harnesses' planned stops) the table keeps READING - never sending - and the action
//     is confirmed from the screen; the record says the stop overlapped it. Default (operator stop): Milestone 3.2 behaviour, classified
//     planned-interruption (never folded into 'unconfirmed', never repeated).
//   * fault injection (fake run fk6): a window minimised while the action was being confirmed left it 'unconfirmed'; it is an invalid target
//     (criteria B), the table is SAFETY_PAUSED and nothing is repeated.
//   * a refusal before any input is a safety-refusal, never an input that "may have happened".
const test = require('node:test'), assert = require('node:assert/strict');
const SC = require('../src/simulator-controls.js'), SP = require('../src/simulator-profiles.js'), SCH = require('../src/input-scheduler.js'), XA = require('../src/execution-adapters.js');
const LC = require('../src/window-lifecycle.js'), LS = LC.STATES;
const { lifecycleHost, TOKEN, SHA } = require('./lifecycle-host-fixture.cjs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), mono = () => performance.now();
async function until(pred, ms, step = 5) { const end = mono() + ms; while (mono() < end) { if (pred()) return true; await sleep(step); } return !!pred(); }
async function settled(p, ms) { let tm; try { return await Promise.race([Promise.resolve(p).then(() => 'done', () => 'done'), new Promise((r) => { tm = setTimeout(() => r('timeout'), ms); })]); } finally { clearTimeout(tm); } }

function rig(o = {}) {
  const host = lifecycleHost(1, { handGapMs: 250, width: 800, seed: 7 });
  const api = new SC.HostApi({ token: TOKEN, fetch: host.fetch }), session = SC.hostSession(api);
  session.capabilities = { signedCurves: true, maxDeviationPx: true, singleClickGuardMaxMs: 540 };
  const sched = new SCH.InputScheduler({ maxQueue: 8, onCancel: () => session.request('cancel-all') });
  const auth = SC.authorizations({ environment: 'outcome-class-test', approvedBy: 'Milestone 6 unit test', exeFileName: 'EightMaxTestTable.exe', exeSha256: SHA }), profile = SP.fixtureProfile({ exeSha256: SHA });
  const w = [...host.tables.values()][0];
  const t = new SC.SimulatorTable({ id: w.id, window: { hwnd: w.hwnd, pid: w.pid, title: 'EightMax Test Table 01', client: w.client },
    identity: LC.identityOf({ hwnd: w.hwnd, pid: w.pid, processStart: w.processStart, className: w.className, exe: w.exe, client: w.client, dpiScale: 1 }, { exeSha256: SHA }),
    profile, api, session, scheduler: sched, qaAuthorization: auth.qa, recorder: new XA.DiagnosticsRecorder({ max: 5000 }), allowScripted: true, seed: 1, timing: { postClickSettleMs: 0 }, pipeline: 'compat-3.2',
    options: { decisionWindowMs: 10000, postActionTimeoutMs: o.ackMs || 400, pollMs: 5, idlePollMs: 5, stopOnPause: false, retryBaseMs: 40, retryMaxMs: 320, identityCheckMs: 5000, pausedIdentityCheckMs: 100, stoppedIdentityCheckMs: 150, activeIdentitySlackMs: 2500, evidenceProbeMs: 500, ...(o.options || {}) } });
  const R = { host, session, sched, t, w, run: null };
  R.start = async () => { await t.capture.open(); await session.request('arm'); R.run = t.run(Infinity); };
  R.end = async () => { t.stop('test end'); await settled(R.run, 6000); t.dispose(); host.dispose(); };
  R.inputs = (t0 = 0) => host.log.filter((e) => e.kind === 'input' && e.hwnd === w.hwnd && e.at >= t0).length;
  return R;
}
/** the table applies the NEXT action late (after `ms`), so a stop / fault can land while the action is being confirmed */
function delayNext(w, ms, also) { let armed = true; const orig = w.dealer.onWindow.bind(w.dealer); w.dealer.onWindow = (m) => { if (armed && m.type === 'action') { armed = false; if (also) also(); setTimeout(() => orig(m), ms); return; } return orig(m); }; }

test('M6 outcome: a planned stop during the confirmation (confirmAfterStop) - the table keeps reading, the action is CONFIRMED from the screen, nothing is repeated', async () => {
  const R = rig({ options: { confirmAfterStop: true } }), { t, w } = R; await R.start();
  try {
    assert.ok(await until(() => t.m.confirmed >= 2, 20000)); const acc0 = w.dealer.counts.accepted, clicks0 = R.host.stats.clicks; delayNext(w, 150);
    assert.ok(await until(() => R.host.stats.clicks === clicks0 + 1, 5000), 'the click was sent'); t.stop('end of test run'); const ts = mono();
    assert.equal(await settled(R.run, 4000), 'done'); await sleep(300);
    assert.equal(w.dealer.counts.accepted, acc0 + 1, 'applied once'); assert.equal(R.host.stats.clicks, clicks0 + 1, 'no second click'); assert.equal(R.inputs(ts), 0, 'no input after the stop');
    const e = t.log[t.log.length - 1]; assert.equal(e.status, 'confirmed', JSON.stringify(e).slice(0, 400)); assert.equal(e.outcome, 'confirmed');
    assert.ok(e.stopOverlapped && e.stopOverlapped.atMs >= 0, 'the record says the stop overlapped the confirmation'); assert.equal(t.m.stopOverlappedConfirmations, 1);
    assert.equal(t.m.outcomes.confirmed, t.m.confirmed); assert.equal(t.m.outcomes.unconfirmed || 0, 0);
  } finally { await R.end(); }
});

test('M6 outcome: an operator stop during the confirmation (default) stays uncertain + review required, classified planned-interruption, never repeated', async () => {
  const R = rig(), { t, w } = R; await R.start();
  try {
    assert.ok(await until(() => t.m.confirmed >= 2, 20000)); const clicks0 = R.host.stats.clicks; delayNext(w, 250);
    assert.ok(await until(() => R.host.stats.clicks === clicks0 + 1, 5000)); t.stop('operator stop'); const ts = mono();
    assert.equal(await settled(R.run, 4000), 'done'); await sleep(400);
    assert.equal(R.host.stats.clicks, clicks0 + 1, 'no second click'); assert.equal(R.inputs(ts), 0);
    const e = t.log[t.log.length - 1]; assert.equal(e.status, 'uncertain'); assert.equal(e.reviewRequired, true); assert.equal(e.outcome, 'planned-interruption', JSON.stringify(e).slice(0, 300));
    assert.equal(t.m.outcomes['planned-interruption'], 1); assert.equal(t.m.outcomes.unconfirmed || 0, 0);
  } finally { await R.end(); }
});

test('M6 outcome: the window is minimised while the action is being confirmed - invalid-target, SAFETY_PAUSED, nothing repeated, resume only by the operator', async () => {
  const R = rig(), { t, w } = R; await R.start();
  try {
    assert.ok(await until(() => t.m.confirmed >= 2, 20000)); const clicks0 = R.host.stats.clicks; delayNext(w, 100, () => { w.minimized = true; });
    assert.ok(await until(() => R.host.stats.clicks === clicks0 + 1, 5000)); const ts = mono();
    assert.ok(await until(() => t.log.length && t.log[t.log.length - 1].outcome && t.lc.is(LS.SAFETY_PAUSED, LS.TEMPORARILY_UNAVAILABLE) && t.m.outcomes['invalid-target'] >= 1, 6000), 'classified: ' + JSON.stringify(t.m.outcomes) + ' ' + t.lc.state);
    const e = t.log[t.log.length - 1]; assert.equal(e.outcome, 'invalid-target', JSON.stringify(e).slice(0, 400)); assert.notEqual(e.status, 'confirmed');
    w.minimized = false; await sleep(600);
    assert.equal(R.host.stats.clicks, clicks0 + 1, 'the unconfirmed action is never repeated'); assert.equal(R.inputs(ts + 1), 0, 'no input while paused / minimised');
    if (t.lc.is(LS.SAFETY_PAUSED)) { assert.equal(t.resume(), true, 'operator resume'); assert.ok(await until(() => R.host.stats.clicks > clicks0 + 1, 8000), 'plays again after the operator resume'); }
    assert.equal(t.m.outcomes.unconfirmed || 0, 0);
  } finally { await R.end(); }
});

test('M6 outcome: every attempt has exactly one class and the classes add up to the attempts', async () => {
  const R = rig({ options: { confirmAfterStop: true } }), { t } = R; await R.start();
  try {
    assert.ok(await until(() => t.m.confirmed >= 10, 30000));
  } finally { await R.end(); }
  const attempts = t.log.filter((e) => e.outcome); assert.ok(attempts.length >= 10);
  const classes = ['confirmed', 'rejected', 'planned-interruption', 'safety-refusal', 'invalid-target', 'unconfirmed'];
  for (const e of attempts) assert.ok(classes.includes(e.outcome), e.outcome);
  assert.equal(Object.values(t.m.outcomes).reduce((a, b) => a + b, 0), attempts.length, JSON.stringify(t.m.outcomes));
  assert.equal(t.m.outcomes.confirmed, t.log.filter((e) => e.status === 'confirmed').length);
});
