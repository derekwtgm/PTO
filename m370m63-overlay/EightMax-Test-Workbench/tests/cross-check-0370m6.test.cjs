'use strict';
// 0.37.0 Milestone 6, root cause 13: the oracle cross-check of the gameplay acceptance harness counted an action the table applied as a
// missed state transition although the Workbench had FLAGGED it (unconfirmed / uncertain, evidence kept), whenever it lay in the middle
// of the log (Windows CI run 47412019320: a check during the host outage, a fold whose window the minimise fault hid). A flagged entry may
// only explain the dealer entry of the same hand, seat and street, once; a different type is a wrong action; anything else is still missed.
const test = require('node:test'), assert = require('node:assert');
const { crossCheck } = require('../tools/cross-check-0370m6.cjs');
const ent = (status, hand, seat, street, type, amount) => ({ status, hand, seat, street, action: { type, amount: amount || 0 } });
const acc = (hand, seat, street, type, amount) => ({ hand, seat, street, type, amount: amount || 0 });
const run = (log, accepted) => crossCheck({ log }, { accepted, counts: {}, timeouts: [] });

test('a flagged action in the middle of the log that the table applied is "applied, flagged", not a missed state transition', () => {
  const x = run([ent('confirmed', 30, 1, 'turn', 'check'), ent('unconfirmed', 30, 1, 'river', 'check'), ent('confirmed', 31, 1, 'preflop', 'fold')],
    [acc(30, 1, 'turn', 'check'), acc(30, 1, 'river', 'check'), acc(31, 1, 'preflop', 'fold')]);
  assert.equal(x.appliedNotConfirmed, 0); assert.equal(x.appliedFlagged, 1); assert.equal(x.wrongActions, 0); assert.equal(x.confirmedNotApplied, 0);
});

test('an applied action that nothing flagged is still a missed state transition (middle and end of the log)', () => {
  const mid = run([ent('confirmed', 3, 2, 'preflop', 'call'), ent('confirmed', 4, 2, 'preflop', 'fold')], [acc(3, 2, 'preflop', 'call'), acc(3, 2, 'flop', 'check'), acc(4, 2, 'preflop', 'fold')]);
  assert.equal(mid.appliedNotConfirmed, 1); assert.equal(mid.appliedFlagged, 0);
  const end = run([ent('confirmed', 3, 2, 'preflop', 'call')], [acc(3, 2, 'preflop', 'call'), acc(3, 2, 'flop', 'check')]);
  assert.equal(end.appliedNotConfirmed, 1);
});

test('a flagged entry explains only its own hand, seat and street, and only once', () => {
  // flagged for another seat: does not explain the applied action
  let x = run([ent('unconfirmed', 5, 3, 'flop', 'check'), ent('confirmed', 6, 2, 'preflop', 'fold')], [acc(5, 2, 'flop', 'check'), acc(6, 2, 'preflop', 'fold')]);
  assert.equal(x.appliedNotConfirmed, 1); assert.equal(x.appliedFlagged, 0);
  // flagged on another street of the same hand: does not explain it
  x = run([ent('unconfirmed', 5, 2, 'turn', 'check'), ent('confirmed', 6, 2, 'preflop', 'fold')], [acc(5, 2, 'flop', 'check'), acc(6, 2, 'preflop', 'fold')]);
  assert.equal(x.appliedNotConfirmed, 1);
  // one flagged entry, two applied actions of that seat and street: one is still missed
  x = run([ent('unconfirmed', 5, 2, 'flop', 'check'), ent('confirmed', 6, 2, 'preflop', 'fold')], [acc(5, 2, 'flop', 'check'), acc(5, 2, 'flop', 'call'), acc(6, 2, 'preflop', 'fold')]);
  assert.equal(x.appliedNotConfirmed + x.wrongActions, 1); assert.equal(x.appliedFlagged, 1);
});

test('a flagged action of another type than the one the table applied is a wrong action', () => {
  const x = run([ent('unconfirmed', 8, 1, 'flop', 'check'), ent('confirmed', 9, 1, 'preflop', 'fold')], [acc(8, 1, 'flop', 'fold'), acc(9, 1, 'preflop', 'fold')]);
  assert.equal(x.wrongActions, 1); assert.equal(x.appliedFlagged, 0); assert.equal(x.appliedNotConfirmed, 0);
});

test('a flagged action the table did NOT apply leaves nothing to explain; confirmed actions still need the dealer', () => {
  let x = run([ent('confirmed', 1, 1, 'preflop', 'call'), ent('unconfirmed', 1, 1, 'flop', 'check')], [acc(1, 1, 'preflop', 'call')]);
  assert.equal(x.appliedNotConfirmed, 0); assert.equal(x.appliedFlagged, 0); assert.equal(x.uncertainOrUnconfirmed, 1);
  x = run([ent('confirmed', 1, 1, 'preflop', 'call'), ent('confirmed', 1, 1, 'flop', 'check')], [acc(1, 1, 'preflop', 'call')]);
  assert.equal(x.confirmedNotApplied, 1);
});

// Root cause 14, with the timings of Windows CI run 47412019320 (c6-2x10): table 1's river check pressed at ...24848 / released at ...24919
// (driver reply ...24920); table 2 restored at ...24884, at the end of its minimise fault (...20923 to ...24890); seat 3 had checked the turn
// of the same hand at ...21855.
const { appliedEventFor, faultEffect } = require('../tools/cross-check-0370m6.cjs');
const T = 1796414000000, riverCheck = { hand: 4, seat: 3, street: 'river', action: { type: 'check' }, outcome: 'rejected', status: 'rejected' };
const ev = (t, hand, seat, street, type) => ({ kind: 'action', t, applied: { hand, seat, street, type } });

test('reconciliation: an earlier street\'s action of the same seat is not taken for the recorded press', () => {
  const events = [ev(T + 21855, 4, 3, 'turn', 'check'), ev(T + 24307, 4, 2, 'river', 'check')];
  assert.equal(appliedEventFor(events, riverCheck, T + 24920), null);
  // the same street, but recorded BEFORE the press: not it either
  assert.equal(appliedEventFor([ev(T + 20000, 4, 3, 'river', 'check')], riverCheck, T + 24920), null);
  // the press's own action, after the reply: found
  assert.ok(appliedEventFor([ev(T + 24925, 4, 3, 'river', 'check')], riverCheck, T + 24920));
});

// 0.37.0 M6.3, final run 47913764494 (c6-1x10, hand 23): seat 3 raised to 1,750 on the turn (applied at revision 455); seat 4 re-raised to
// 4,375, seats 5 and 1 called, seat 2 folded (revision 459); the Workbench read revision 459, typed 13060 for seat 3 and the injected host
// outage cut the click before the press (no driver reply: no press time). The simulator applied nothing more for seat 3.
test('reconciliation: a press without a press time is not matched with an action applied at or before the frame the decision read', () => {
  const at = 1796677670000, act = (dt, seat, type, amount, rev) => ({ kind: 'action', t: at + dt, applied: { hand: 23, seat, street: 'turn', control: type, type, amount, rev } });
  const events = [act(7442, 3, 'raise', 1750, 455), act(9513, 4, 'raise', 4375, 456), act(10137, 5, 'call', 4375, 457), act(10766, 1, 'call', 4375, 458), act(11503, 2, 'fold', 0, 459)];
  const rec = { hand: 23, seat: 3, street: 'turn', action: { type: 'raise', amount: 13060 }, outcome: 'unconfirmed', frames: { before: { frameId: 1771, revision: 459 } } };
  assert.equal(appliedEventFor(events, rec, null), null, 'the earlier raise (revision 455) is not this press');
  // the press's own action would come after the reading: found
  const own = act(12700, 3, 'raise', 13060, 460); assert.equal(appliedEventFor(events.concat([own]), rec, null), own);
  // a record without the reading revision (an older record) is matched as before
  assert.equal(appliedEventFor(events, { ...rec, frames: undefined }, null), events[0]);
  // the press time still applies when it is known
  assert.equal(appliedEventFor(events.concat([own]), rec, at + 12800), null, 'recorded before the reply: not it');
});

test('a pause on another table is the fault\'s effect only when the press lies inside the fault window and the simulator agrees', () => {
  const fw = [{ kind: 'minimize', table: 2, from: T + 20923, to: T + 24890 }];
  const accepted = [{ hand: 4, seat: 3, street: 'turn', type: 'check' }], log = [{ status: 'confirmed', hand: 4, seat: 3, street: 'turn' }];
  const e = faultEffect({ table: 1, rec: riverCheck, pressAt: T + 24920, faultWindows: fw, accepted, log });
  assert.ok(e && e.excused, 'excused: inside the window (1 s after it), not applied'); assert.equal(e.oracleApplied, false); assert.equal(e.faultTable, 2);
  // outside the window: not excused (stays a violation)
  assert.equal(faultEffect({ table: 1, rec: riverCheck, pressAt: T + 26500, faultWindows: fw, accepted, log }), null);
  // a fault on the SAME table is not this rule's business
  assert.equal(faultEffect({ table: 2, rec: riverCheck, pressAt: T + 24920, faultWindows: fw, accepted, log }), null);
  // a fault still in progress (no end recorded) excuses nothing
  assert.equal(faultEffect({ table: 1, rec: riverCheck, pressAt: T + 24920, faultWindows: [{ ...fw[0], to: null }], accepted, log }), null);
  // classified rejected, but the simulator applied it: a contradiction, never excused
  const c = faultEffect({ table: 1, rec: riverCheck, pressAt: T + 24920, faultWindows: fw, accepted: accepted.concat([{ hand: 4, seat: 3, street: 'river', type: 'check' }]), log });
  assert.equal(c.excused, false); assert.match(c.contradiction, /applied/);
  // an unconfirmed press the simulator applied inside the window is excused (its class says the outcome was unknown)
  const u = faultEffect({ table: 1, rec: { ...riverCheck, outcome: 'unconfirmed', status: 'unconfirmed' }, pressAt: T + 24920, faultWindows: fw, accepted: accepted.concat([{ hand: 4, seat: 3, street: 'river', type: 'check' }]), log });
  assert.equal(u.excused, true); assert.equal(u.oracleApplied, true);
});

// Root cause 18 (Windows CI runs 47416311301 c8-5x30 and 47418151385 ab-m6-t8-5x30): the emergency-stop fault latched while a press was in
// progress; the click "failed after it may have happened", the log entry kept action null and only its intended action, and the table
// applied exactly that action. The cross-check compared null with the applied action and reported a wrong action.
test('a flagged entry without a recorded action is judged by its intended action (the emergency stop latched during the press)', () => {
  const flaggedNoAction = (hand, seat, street, type) => ({ status: 'uncertain', hand, seat, street, action: null, intended: { type, amount: 0 } });
  // ab-m6-t8-5x30, table 2: hand 18, seat 4, river, check (applied as check)
  let x = run([ent('confirmed', 18, 3, 'river', 'check'), flaggedNoAction(18, 4, 'river', 'check'), ent('confirmed', 19, 0, 'preflop', 'fold')],
    [acc(18, 3, 'river', 'check'), acc(18, 4, 'river', 'check'), acc(19, 0, 'preflop', 'fold')]);
  assert.equal(x.wrongActions, 0); assert.equal(x.appliedFlagged, 1); assert.equal(x.appliedNotConfirmed, 0);
  // c8-5x30, table 3: hand 7, seat 0, preflop, call (applied as call)
  x = run([flaggedNoAction(7, 0, 'preflop', 'call'), ent('confirmed', 7, 1, 'preflop', 'check')], [acc(7, 0, 'preflop', 'call'), acc(7, 1, 'preflop', 'check')]);
  assert.equal(x.wrongActions, 0); assert.equal(x.appliedFlagged, 1);
  // the intended action differs from what the table applied: still a wrong action
  x = run([flaggedNoAction(7, 0, 'preflop', 'fold')], [acc(7, 0, 'preflop', 'call')]);
  assert.equal(x.wrongActions, 1); assert.equal(x.wrong[0].workbench.type, 'fold');
  // neither an action nor an intended action recorded: never excused, still a wrong action
  x = run([{ status: 'uncertain', hand: 7, seat: 0, street: 'preflop', action: null }], [acc(7, 0, 'preflop', 'call')]);
  assert.equal(x.wrongActions, 1);
});
