'use strict';
// 0.37.0 Milestone 6.2: the hand 22 -> 23 seating contradiction of the 6 December 2026 local run (one-table eight-max tournament,
// 3840 x 2160 at 125 %). The simulator settled hand 22 with seat 3 at 1,170 chips and seat 5 at 350 (the tracker agreed) and opened hand 23
// at rendered revision 141 with seat 3 at 1,110 and seat 5 at 240; the refused reading named hand 23 but carried revision 140, with seat 3
// at 0 and seat 5 at 1,110. Milestone 6.1 then left hand 23 untracked, so the next, correct reading was refused as well.
//
// The replay (tools/boundary-replay-0370m62.cjs) renders the transition with the bundled dealer and reads it through the production
// status-strip reader, table reader and tracker. The published reading is exactly an image that combines two rendered frames: the table of
// revision 141 (hand 23, drawn from view seat 6) above the status strip of revision 140 (hand 22 settled, view seat 0); read with the
// strip's view seat every seat moves two places, so seat 3 shows the eliminated seat 1 and seat 5 shows seat 3.
// These tests keep the fix: such a reading is refused as 'frame-mismatch' (it does not match the frame its status strip names, so it says
// nothing about the hand) and the next valid reading is accepted; a contradiction that persists, or that a consistent frame really shows, is still refused and the hand stays untracked.
const test = require('node:test'), assert = require('node:assert/strict');
const RP = require('../tools/boundary-replay-0370m62.cjs'), HS = require('../src/hand-state.js'), SC = require('../src/simulator-controls.js'), BT = require('../src/boundary-trace.js');

const P = RP.PUBLISHED, TR = RP.buildTransition(), reader = SC.tableReader(1, 8, 800);
const TEAR = 450;   // rows [0, 450) from revision 141, rows [450, 500) - the status strip included - from revision 140
const read = (img) => { const x = RP.readImage(reader, img); assert.ok(x.ok, 'readable: ' + (x.stage || '') + ' ' + (x.reason || '')); return x.observation; };
const BASE = TR.frames.slice(0, -1).map((f) => read(f.img));             // hand 22 from its opening to its settlement (revisions 128..140)
const NEXT = read(TR.next.img);                                          // hand 23 opening, revision 141
const TORN = read(RP.tear(TR.next.img, TR.old.img, TEAR));               // the published reading
const copy = (o, seq, drop = []) => { const c = structuredClone(o); c.seq = seq; for (const k of drop) delete c[k]; return c; };
function settled22(engine = RP.engineFor(HS)) {
  let seq = 0; for (const o of BASE) { const r = engine.ingest(copy(o, ++seq)); assert.ok(r.accepted, 'hand 22 reading ' + seq + ': ' + JSON.stringify(r.issues)); }
  return { e: engine, next: () => ++seq };
}

test('M6.2 replay: the published reading is the hand-23 table of revision 141 read with the status strip of revision 140 (every seat moved by the view difference)', () => {
  assert.equal(TR.old.rev, P.oldRevision); assert.equal(TR.old.status, 'complete'); assert.equal(TR.old.hand, P.hand);
  assert.deepEqual([TR.old.stacks[3], TR.old.stacks[5]], [P.settled[3], P.settled[5]], 'hand 22 settled: seat 3 1,170, seat 5 350');
  assert.equal(TR.next.rev, P.newRevision); assert.equal(TR.next.hand, P.hand + 1); assert.equal(TR.next.status, 'playing');
  assert.deepEqual([TR.next.stacks[3], TR.next.stacks[5]], [P.opened[3], P.opened[5]], 'hand 23 opened: seat 3 1,110, seat 5 240');
  assert.deepEqual({ hand: TORN.hand, revision: TORN.simRevision, seat3: TORN.seats[3].stack, seat5: TORN.seats[5].stack }, { hand: P.refused.hand, revision: P.refused.revision, seat3: P.refused.seat3, seat5: P.refused.seat5 }, 'the published refused reading');
  assert.equal(TORN.simPlaying, false, 'the strip is the finished hand 22'); assert.equal(TORN.status, 'playing', 'the table is hand 23 in progress');
  const k = ((TR.next.view - TR.old.view) % 8 + 8) % 8; assert.equal(k, 6);
  for (let s = 0; s < 8; s++) assert.equal(TORN.seats[s].stack, TR.next.stacks[(s + k) % 8], 'observed seat ' + s + ' shows seat ' + ((s + k) % 8) + ' of hand 23');
  // the readings of the two frames themselves are consistent
  assert.deepEqual(BASE[BASE.length - 1].seats.map((s) => s.stack), TR.old.stacks); assert.deepEqual(NEXT.seats.map((s) => s.stack), TR.next.stacks);
});

test('M6.2 replay: the combined reading is refused as frame-mismatch (unreadable, the hand stays tracked) and the next valid reading opens hand 23', () => {
  const { e, next } = settled22();
  const r1 = e.ingest(copy(TORN, next())); assert.equal(r1.accepted, false); assert.equal(r1.issues[0].code, 'frame-mismatch'); assert.ok(HS.UNREADABLE_CODES.includes('frame-mismatch'));
  assert.notEqual(e.trackingStatus().status, 'untracked-hand', 'an unreadable frame never turns a hand untracked');
  const r2 = e.ingest(copy(NEXT, next())); assert.ok(r2.accepted, JSON.stringify(r2.issues)); assert.equal(r2.state.hand, 23);
  assert.deepEqual(r2.state.seats.map((s) => s.stack), TR.next.stacks, 'hand 23 as the simulator opened it');
  const st = e.trackingStatus(); assert.equal(st.untrackedHands, 0); assert.equal(st.frameMismatches, 1); assert.equal(st.openingRefusals, 0);
});

test('M6.2 frame identity alone: a reading of an accepted revision with other content is refused (no playing bit needed)', () => {
  const { e, next } = settled22();
  const r = e.ingest(copy(TORN, next(), ['simPlaying'])); assert.equal(r.accepted, false); assert.equal(r.issues[0].code, 'frame-mismatch');
  assert.match(r.issues[0].detail, /revision 140 was read before as hand 22 \(finished/); assert.match(r.issues[0].detail, /shows hand 23/); assert.match(r.issues[0].detail, /combines two frames .* or was misread/);
  assert.ok(e.ingest(copy(NEXT, next())).accepted);
});

test('M6.2 playing bit alone: the strip says no hand is in progress while the table shows one - refused before the old frame was ever read', () => {
  const e = RP.engineFor(HS); let seq = 0;
  for (const o of BASE.slice(0, -1)) assert.ok(e.ingest(copy(o, ++seq)).accepted);   // the settlement frame (revision 140) was not captured
  const r = e.ingest(copy(TORN, ++seq)); assert.equal(r.accepted, false); assert.equal(r.issues[0].code, 'frame-mismatch');
  assert.match(r.issues[0].detail, /says no hand is in progress, but the table shows hand 23 being played/);
  assert.ok(e.ingest(copy(BASE[BASE.length - 1], ++seq)).accepted, 'the settlement frame read later');
  assert.ok(e.ingest(copy(NEXT, ++seq)).accepted, 'hand 23 opens');
  // and the reverse: a strip saying a hand is in progress over the hand-over banner
  const rev = read(RP.tear(TR.old.img, TR.next.img, 470)); assert.equal(rev.simPlaying, true); assert.equal(rev.status, 'complete');
  const e2 = RP.engineFor(HS); const r2 = e2.ingest(copy(rev, 1)); assert.equal(r2.issues[0].code, 'frame-mismatch');
});

test('M6.2 opening checked again: with no strip revision the opening is refused (hand untracked at once) and the next readable reading of that hand reopens it', () => {
  const { e, next } = settled22();
  const r1 = e.ingest(copy(TORN, next(), ['simRevision', 'simPlaying'])); assert.equal(r1.accepted, false); assert.equal(r1.issues[0].code, 'seating-contradiction');
  let st = e.trackingStatus(); assert.equal(st.status, 'untracked-hand', 'strict: untracked at the first refusal'); assert.equal(st.untrackedHands, 1); assert.equal(st.reopenable, true);
  assert.match(st.expectedRecovery, /next readable reading of hand 23 if it passes every opening check/);
  const r2 = e.ingest(copy(NEXT, next(), ['simRevision', 'simPlaying'])); assert.ok(r2.accepted, JSON.stringify(r2.issues)); assert.equal(r2.state.hand, 23);
  st = e.trackingStatus(); assert.equal(st.untrackedHands, 0); assert.equal(st.openingRefusals, 1); assert.equal(st.openingsConfirmedAfterRefusal, 1);
  assert.equal(st.lastOpeningRecovery.hand, 23); assert.equal(st.lastOpeningRecovery.refusedCode, 'seating-contradiction'); assert.notEqual(st.status, 'untracked-hand');
});

test('M6.2 strict: a contradiction read twice is not reopened - the hand stays untracked and its later readings are refused until a later hand opens verified', () => {
  const { e, next } = settled22(); const drop = ['simRevision', 'simPlaying'];
  assert.equal(e.ingest(copy(TORN, next(), drop)).issues[0].code, 'seating-contradiction');
  const r2 = e.ingest(copy(TORN, next(), drop)); assert.equal(r2.accepted, false); assert.equal(r2.issues[0].code, 'untracked-hand'); assert.match(r2.issues[0].detail, /checked again on this reading and refused again \(seating-contradiction/);
  const r3 = e.ingest(copy(NEXT, next(), drop)); assert.equal(r3.accepted, false); assert.equal(r3.issues[0].code, 'untracked-hand', 'one re-check only: the correct reading after it does not reopen the hand');
  const st = e.trackingStatus(); assert.equal(st.status, 'untracked-hand'); assert.equal(st.untrackedHands, 1); assert.equal(st.openingsConfirmedAfterRefusal, 0); assert.equal(st.reopenable, false);
});

test('M6.2 strict: a genuine contradiction (a consistent frame whose seating disagrees with the settlement) is refused on every reading, the strip notwithstanding', () => {
  // the renderer gives exactly the simulator's hand-23 opening from the settled stacks ...
  const settled = TR.old.stacks, same = RP.renderOpening({ stacks: settled, button: TR.next.button, hand: 23, revision: 141 });
  assert.deepEqual([same.stacks, same.view, same.actor], [TR.next.stacks, TR.next.view, TR.next.actor]);
  // ... and here a hand 23 that really opens with seat 3 eliminated, its 1,170 chips at seat 5 (a consistent frame: strip and table from one state)
  const G = RP.renderOpening({ stacks: settled.map((v, i) => (i === 3 ? 0 : i === 5 ? v + settled[3] : v)), button: TR.next.button, hand: 23, revision: 141 }), g = read(G.img);
  assert.equal(g.simRevision, 141); assert.equal(g.simPlaying, true); assert.equal(g.status, 'playing'); assert.equal(g.hand, 23); assert.equal(g.seats[3].stack, 0); assert.deepEqual(g.seats.map((x) => x.stack), G.stacks);
  const { e, next } = settled22();
  const r1 = e.ingest(copy(g, next())); assert.equal(r1.accepted, false); assert.equal(r1.issues[0].code, 'seating-contradiction', 'not a frame mismatch: strip and table agree');
  for (let i = 0; i < 4; i++) { const r = e.ingest(copy(g, next())); assert.equal(r.accepted, false); assert.equal(r.issues[0].code, 'untracked-hand'); }
  const st = e.trackingStatus(); assert.equal(st.status, 'untracked-hand'); assert.equal(st.frameMismatches, 0); assert.equal(st.openingsConfirmedAfterRefusal, 0); assert.equal(st.untrackedHands, 1);
});

test('M6.2 frame identity: the same different content read three times in a row is a reused revision - checked like any other reading, never accepted unchecked', () => {
  const { e, next } = settled22();
  const reused = copy(TORN, 0, ['simPlaying']);   // revision 140 again, other content, three times in a row
  assert.equal(e.ingest(copy(reused, next())).issues[0].code, 'frame-mismatch'); assert.equal(e.ingest(copy(reused, next())).issues[0].code, 'frame-mismatch');
  const r3 = e.ingest(copy(reused, next())); assert.equal(r3.accepted, false); assert.equal(r3.issues[0].code, 'seating-contradiction', 'the third reading goes through every tracker check');
  const st = e.trackingStatus(); assert.equal(st.revisionReuses, 1); assert.equal(st.frameMismatches, 2); assert.equal(st.status, 'untracked-hand');
  // a different reading in between restarts the count
  const { e: e2, next: n2 } = settled22();
  assert.equal(e2.ingest(copy(reused, n2())).issues[0].code, 'frame-mismatch'); assert.equal(e2.ingest(copy(BASE[BASE.length - 1], n2())).accepted, true);
  assert.equal(e2.ingest(copy(reused, n2())).issues[0].code, 'frame-mismatch'); assert.equal(e2.ingest(copy(reused, n2())).issues[0].code, 'frame-mismatch');
});

test('M6.2 replay sweep: every capture that combines the two frames, at every tear row and in both directions, is refused and the next correct reading is accepted', () => {
  const rep = RP.synthetic({ step: 4 });
  assert.equal(rep.verdict.publishedReadingReproduced, true); assert.ok(rep.verdict.combinedReadings >= 30, 'combined readings found: ' + rep.verdict.combinedReadings);
  assert.equal(rep.verdict.combinedAccepted, 0); assert.equal(rep.verdict.nextCorrectReadingRefused, 0); assert.equal(rep.verdict.ok, true);
  assert.match(rep.verdict.firstDivergence, /view seat 0 instead of 6: every seat moves 2 places/);
});

test('M6.2 boundary trace: frame-mismatch refusals are dumped too, at most two per table, so they never crowd out a seating-contradiction dump', () => {
  const t = new BT.BoundaryTrace(1, { dumpCodes: ['seating-contradiction', 'frame-mismatch'] });   // the per-code cap is the default
  assert.deepEqual({ ...BT.DEFAULTS.maxDumpsByCode }, { 'frame-mismatch': 2 }); assert.deepEqual(BT.DEFAULTS.dumpCodes, ['seating-contradiction']);
  const torn = (hand) => ({ accepted: false, issues: [{ code: 'frame-mismatch', detail: 'combined' }] });
  const ob = (hand) => ({ hand, street: 'preflop', board: [], seats: [], simRevision: hand * 10, simPlaying: false });
  let dumps = 0; for (let h = 1; h <= 8; h++) if (t.note('look', { observation: ob(h), result: torn(h) })) dumps++;
  assert.equal(dumps, 2, 'frame-mismatch dumps are capped per code');
  assert.ok(t.note('look', { observation: ob(9), result: { accepted: false, issues: [{ code: 'seating-contradiction', detail: 'x' }] } }), 'a seating contradiction is still dumped');
  assert.equal(t.entries[t.entries.length - 2].obs.simPlaying, false, 'the strip bit is kept in the trace');
});
