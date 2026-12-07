'use strict';
// 0.37.0 M6: the oracle cross-check of tools/gameplay-acceptance-0362m3.cjs, moved here unchanged except for ONE repair so it can be
// tested on its own (tests/cross-check-0370m6.test.cjs).
// Repair (Windows CI run 47412019320, root cause 13): an action the table applied that the Workbench had itself FLAGGED (status
// uncertain / unconfirmed, evidence kept) was counted as a missed state transition when it lay in the middle of the log; only flagged
// actions at the very end were set against it. A dealer-only entry now counts as flagged only when a flagged entry of the SAME hand, seat
// and street exists that no other dealer entry used; if the flagged action's type differs from what the table applied it is a WRONG
// action. Every other dealer-only entry is still a missed state transition; nothing else changed.
// 0.37.0 M6.3: the WHOLE table log. The Workbench keeps the newest 3,000 entries of a table's log (src/simulator-controls.js LOG_KEEP, a
// memory bound older than Milestone 5) and hands each entry it lets go to an observer; the harness tables keep a compact copy
// (keepDroppedLogEntry, installed by tools/lifecycle-acceptance-0362m2.cjs table()). Development run 47888449702 (m63-c6-1x60): one
// window lived 51 minutes and logged 3,126 actions; this check read only the newest 3,000 and counted the dealer's first 126 actions of
// that window as applied but not confirmed - the table had confirmed all of them. The check now reads the kept entries and then the
// table's own. Entries the table let go that were NOT kept (a table without the observer) leave a gap (logGap): the dealer's actions in
// it are counted as missed transitions exactly as before - a gap never passes.
// 0.37.0 M6.3: the WHOLE dealer record. The simulator's dealer keeps a window's newest 5,000 accepted actions (src/fixture-dealer.js, a memory
// bound older than Milestone 5); development run 47893586525 (m63-c6-1x120, one cash table for 120 minutes) brought 5,000 of the window's
// actions to this check. The dealers of the test fixtures now keep what they let go and the full summary returns the whole record
// (acceptedDropped, acceptedKept); this check reports it (dealerRecord). Records the dealer let go WITHOUT keeping them leave a gap: the
// Workbench's confirmed actions in it have nothing to be matched with and are counted as confirmed but not applied - a gap never passes.
/** What the harness keeps of an entry the table let go: exactly the fields the acceptance checks read (time, hand, seat, street, status,
 *  outcome, input class, the action sent and the action intended - type and amount - and the reason of an entry that was not confirmed
 *  or names a misdirected press); no driver reply, no timeline, no journal. */
function compactLogEntry(e) {
  const c = { t: e.t, hand: e.hand, seat: e.seat, street: e.street, status: e.status };
  if (e.outcome !== undefined) c.outcome = e.outcome;
  if (e.inputClass !== undefined) c.inputClass = e.inputClass;
  const act = (a) => (a && typeof a === 'object' ? (a.amount === undefined ? { type: a.type } : { type: a.type, amount: a.amount }) : undefined);
  if (e.action) c.action = act(e.action);
  if (e.intended) c.intended = act(e.intended);
  if (typeof e.reason === 'string' && (e.status !== 'confirmed' || /press-misdirected/.test(e.reason))) c.reason = e.reason.slice(0, 240);
  c.kept = true;
  return c;
}
/** The observer of a harness table (option onLogDrop): keeps the compact entry on the table, oldest first. */
function keepDroppedLogEntry(e, t) { (t.droppedLog || (t.droppedLog = [])).push(compactLogEntry(e)); }
/** The table's whole log, oldest first: the entries kept when the table let them go, then the table's own. */
function fullLog(t) { const k = t.droppedLog || []; return k.length ? k.concat(t.log) : t.log; }
/** How many entries the table let go that were not kept (0 when the log is whole). */
function logGap(t) { return Math.max(0, (t.logDropped || 0) - (t.droppedLog || []).length); }

/** 0.37.0 M6.3: how much of the dealer's record the check read: its entries, how many the dealer let go, how many of those were kept, the gap. */
function dealerRecordOf(o) { const dropped = (o && o.acceptedDropped) || 0, kept = (o && o.acceptedKept) || 0; return { entries: ((o && o.accepted) || []).length, droppedByDealer: dropped, kept, gap: Math.max(0, dropped - kept) }; }
/** In-order match of the table's confirmed actions against what the dealer accepted (hand, seat, type, wager). */
function crossCheck(t, o) {
  const L = fullLog(t), conf = L.filter((e) => e.status === 'confirmed'), acc = (o && o.accepted) || [], c = (o && o.counts) || {}, clock = (o && o.timeouts) || [];
  // 0.36.2 M4.0: actions are matched on hand, seat AND street when the table records the street (a hand in which the table's own clock
  // acted for the seat shifted the in-order match across streets); an entry whose action the table's CLOCK took (same hand, seat, street,
  // same type - the screen showed exactly the intended action) is counted apart, never as an action the table did not apply by mistake
  const sameStreet = (a, e) => a.street === undefined || e.street === undefined || a.street === e.street, byClock = [];
  let j = 0; const wrong = [], missing = [];
  for (const e of conf) {
    const k = acc.findIndex((a, i) => i >= j && a.hand === e.hand && a.seat === e.seat && sameStreet(a, e));
    if (k < 0) { const ck = clock.find((x) => x.hand === e.hand && x.seat === e.seat && sameStreet(x, e) && e.action && (x.type === e.action.type)); if (ck) byClock.push({ hand: e.hand, seat: e.seat, street: e.street, type: ck.type }); else missing.push({ hand: e.hand, seat: e.seat, action: e.action }); continue; }
    const a = acc[k], ty = e.action && e.action.type, want = ty === 'bet' ? 'raise' : ty === 'allin' ? a.type : ty;
    if (want !== a.type || ((a.type === 'raise') && e.action && e.action.amount !== undefined && e.action.amount !== a.amount && ty !== 'allin')) wrong.push({ hand: e.hand, seat: e.seat, street: e.street, at: e.t, matchedBy: 'in order', workbench: e.action, dealer: { type: a.type, amount: a.amount, control: a.control, street: a.street, rev: a.rev, index: k } });
    for (let i = j; i < k; i++) missing.push({ hand: acc[i].hand, seat: acc[i].seat, street: acc[i].street, dealerOnly: acc[i].type });
    j = k + 1;
  }
  const flagged = L.filter((e) => e.status === 'uncertain' || e.status === 'unconfirmed'), uncertain = flagged.length, used = new Set();
  // 0.37.0 M6: a dealer-only entry IN THE MIDDLE of the log is set against a flagged entry of the same hand, seat and street (each flagged
  // entry used once); a flagged action of another type than the one applied is a wrong action
  const appliedFlagged = [], wrongFlagged = [];
  // first pass: same type as applied; second pass: any remaining flagged entry of that hand, seat and street (then a WRONG action)
  // root cause 18 (Windows CI runs 47416311301 c8-5x30, 47418151385 ab-m6-t8-5x30): an emergency stop that latched DURING the press leaves
  // the log entry without `action` (the click failed after it may have happened); the Workbench's evidence record takes the intended action
  // then, and so does this: entry.action, else entry.intended. An entry with neither is still a wrong action.
  const sentOf = (fe) => fe.action || (fe.intended ? { type: fe.intended.type, amount: fe.intended.amount } : null);
  const typeOf = (fe, applied) => { const a = sentOf(fe), ty = a && a.type; return ty === 'bet' ? 'raise' : ty === 'allin' ? applied : ty; };
  // the dealer entries after the last matched one (the end of the log) take part in the same pairing (root cause 18: a wrong type there was
  // never compared); those left unpaired are offset against the unused flagged entries as before
  const trailing = []; for (let i = j; i < acc.length; i++) trailing.push({ hand: acc[i].hand, seat: acc[i].seat, street: acc[i].street, dealerOnly: acc[i].type, trailing: true });
  missing.push(...trailing);
  for (const sameType of [true, false]) for (let i = 0; i < missing.length; i++) { const m = missing[i]; if (!m.dealerOnly) continue;
    const f = flagged.findIndex((e, q) => !used.has(q) && e.hand === m.hand && e.seat === m.seat && sameStreet(m, e) && (!sameType || typeOf(e, m.dealerOnly) === m.dealerOnly)); if (f < 0) continue;
    used.add(f); missing.splice(i--, 1); const fe = flagged[f];
    if (typeOf(fe, m.dealerOnly) !== m.dealerOnly) wrongFlagged.push({ hand: m.hand, seat: m.seat, street: m.street, at: fe.t, matchedBy: 'flagged', workbench: sentOf(fe), dealer: { type: m.dealerOnly }, flagged: fe.status, outcome: fe.outcome }); else appliedFlagged.push({ hand: m.hand, seat: m.seat, street: m.street, type: m.dealerOnly, status: fe.status }); }
  const rest = uncertain - used.size, trailingLeft = missing.filter((m) => m.trailing).length;
  for (let i = missing.length - 1; i >= 0; i--) if (missing[i].trailing) missing.splice(i, 1);
  const unexplained = trailingLeft > rest ? trailingLeft - rest : 0;   // applied by the table, not confirmed and not flagged
  return { confirmed: conf.length, dealerAccepted: acc.length, matchedInOrder: conf.length - missing.filter((m) => !m.dealerOnly).length - wrong.length, wrongActions: wrong.length + wrongFlagged.length, wrong: wrong.concat(wrongFlagged).slice(0, 5), notApplied: missing.filter((m) => !m.dealerOnly).slice(0, 5).map((m) => { const e = conf.find((x) => x.hand === m.hand && x.seat === m.seat); return { ...m, street: e && e.street, at: e && e.at, stoppedDuring: !!(e && e.trace && e.trace.stoppedDuring), confirmedBy: e && e.trace && e.trace.final && e.trace.final.reason }; }),
    confirmedByTableClock: byClock.length, confirmedNotApplied: missing.filter((m) => !m.dealerOnly).length, appliedNotConfirmed: missing.filter((m) => m.dealerOnly).length + unexplained, appliedFlagged: appliedFlagged.length, uncertainOrUnconfirmed: uncertain,
    actionLog: { entries: L.length, droppedByTable: t.logDropped || 0, kept: (t.droppedLog || []).length, gap: logGap(t) },   // 0.37.0 M6.3
    dealerRecord: dealerRecordOf(o),   // 0.37.0 M6.3
    incorrectClicks: (c.downOutsideControls || 0) + (c.downOnDisabled || 0) + (c.doubleClicks || 0) + (c.staleClicks || 0) + (c.illegal || 0), invalidWagers: c.wagerRejected || 0, timeoutActions: c.timeoutActions || 0, downOutsideControls: c.downOutsideControls || 0, releasesWithoutAction: c.releasesWithoutAction || 0,
    // 0.36.2 M4.0: what the incorrect clicks were (each kind is still an incorrect click for the checks)
    clickKinds: { outsideControls: c.downOutsideControls || 0, onDisabled: c.downOnDisabled || 0, doubleClicks: c.doubleClicks || 0, lateOnOldFrame: c.staleClicks || 0, notAvailable: c.illegal || 0 } };
}

/** 0.37.0 M6 (root cause 14): the simulator's 'action' event that a recorded press produced - same hand, seat and street, the same type,
 *  recorded at or after the driver's reply to the press (an earlier street's action of the same seat is never taken for it).
 *  0.37.0 M6.3: and applied AFTER the frame the decision read (rec.frames.before.revision; the simulator's revision counts every change of
 *  the table, so an action applied at or before that revision was on the screen the decision read and cannot be this press). Final run
 *  47913764494 (c6-1x10): seat 3 raised to 1,750 on the turn (revision 455), was re-raised, and acted again at revision 459; the injected host
 *  outage cut that second raise before its press (no driver reply, so no press time), and this match took the EARLIER raise for it. The
 *  check of the late journal evidence then failed although the evidence (not applied) was right. Without a reading revision (an older
 *  record) the match is unchanged. */
function appliedEventFor(events, rec, pressAt) {
  const read = rec && rec.frames && rec.frames.before && Number.isFinite(rec.frames.before.revision) ? rec.frames.before.revision : null;
  return events.find((e) => e.kind === 'action' && e.applied && e.applied.hand === rec.hand && e.applied.seat === rec.seat && (!rec.street || !e.applied.street || e.applied.street === rec.street) && (pressAt === null || pressAt === undefined || e.t >= pressAt - 50) && (read === null || !Number.isFinite(e.applied.rev) || e.applied.rev > read) && (!rec.action || !rec.action.type || e.applied.type === rec.action.type || (rec.action.type === 'bet' && e.applied.type === 'raise'))) || null;
}
/** 0.37.0 M6 (root cause 14): is a safety pause on table `table` the effect of a fault on ANOTHER table? Only when the press lies inside that
 *  fault's window (250 ms before it starts to 1 s after it ends) and the simulator's record agrees with the classification: a 'rejected'
 *  press must not have been applied (the simulator applied more actions of that hand, seat and street than the table confirmed).
 *  Returns null (not excused: the pause stays a violation) or the effect record; a contradiction is returned with excused: false. */
function faultEffect({ table, rec, pressAt, faultWindows, accepted, log }) {
  if (pressAt === null || pressAt === undefined || !rec) return null;
  const fw = (faultWindows || []).find((f) => f.table !== table && f.to !== null && f.to !== undefined && pressAt >= f.from - 250 && pressAt <= f.to + 1000); if (!fw) return null;
  const same = (a) => a.hand === rec.hand && a.seat === rec.seat && (!a.street || !rec.street || a.street === rec.street);
  const applied = (accepted || []).filter(same).length > (log || []).filter((e) => e.status === 'confirmed' && same(e)).length;
  const eff = { table, outcome: rec.outcome || rec.status, hand: rec.hand, seat: rec.seat, street: rec.street, pressAt, fault: fw.kind, faultTable: fw.table, faultFrom: fw.from, faultTo: fw.to, oracleApplied: applied, excused: true };
  if ((rec.outcome || rec.status) === 'rejected' && applied) { eff.excused = false; eff.contradiction = 'classified rejected, but the simulator applied it'; }
  return eff;
}
module.exports = { crossCheck, appliedEventFor, faultEffect, compactLogEntry, keepDroppedLogEntry, fullLog, logGap, dealerRecordOf };
