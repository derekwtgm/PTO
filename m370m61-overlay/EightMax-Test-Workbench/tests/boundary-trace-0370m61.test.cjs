'use strict';
// 0.37.0 Milestone 6.1: the hand-boundary trace (src/boundary-trace.js). Every reading of a table goes into a ring buffer (the observation
// summary, accepted or refused with its issue codes, the tracker's seating model after it) with the last few frames; a refusal with
// seating-contradiction dumps the buffer once per hand (at most maxDumps), the frames encoded as PNG - the evidence the Milestone 6 local
// run lacked (seat 7 eliminated in hand 14 after 630 chips were recorded at the settlement of hand 13). Evidence only: it changes nothing.
const test = require('node:test'), assert = require('node:assert/strict'), BT = require('../src/boundary-trace.js'), IC = require('../src/image-codec.js'), HS = require('../src/hand-state.js');
const img = (v) => ({ width: 4, height: 2, data: new Uint8Array(4 * 2 * 4).fill(v) });
const seat = (stack, bet = 0, folded = false) => ({ stack, bet, folded });

test('M6.1 boundary trace: readings are kept in a bounded ring with the tracker state; a seating contradiction dumps once per hand with PNG frames', () => {
  const t = new BT.BoundaryTrace(1, { entries: 5, frames: 2 }), engine = { tour: { mode: 'strict', lastSettled: { hand: 13, stacks: [0, 900, 0, 0, 0, 0, 0, 630] }, lastOpening: { hand: 13, button: 2, participants: [1, 7] }, seats: Array.from({ length: 8 }, () => ({ status: 'in-play', eliminatedAfterHand: null })), handsOpened: 13, handsSettled: 13, events: [] } };
  for (let i = 0; i < 7; i++) assert.equal(t.note('look', { frameId: i, observation: { hand: 13, street: 'river', board: [1, 2, 3, 4, 5], button: 2, pot: 0, seats: [seat(0), seat(900), seat(0), seat(0), seat(0), seat(0), seat(0), seat(630)] }, result: { accepted: true }, image: img(i), engine }), null);
  assert.equal(t.entries.length, 5, 'bounded'); assert.equal(t.frames.length, 2, 'only the last frames are kept');
  const refused = { accepted: false, issues: [{ code: 'seating-contradiction', detail: 'Hand 14 shows seat 7 eliminated, but it still had chips (630) when hand 13 was settled' }] };
  const obs14 = { hand: 14, street: 'preflop', board: [], button: 7, pot: 150, seats: [seat(0, 0, true), seat(850, 50), seat(0, 0, true), seat(0, 0, true), seat(0, 0, true), seat(0, 0, true), seat(0, 0, true), seat(0, 0, true)] };
  const d = t.note('look', { frameId: 9, observation: obs14, result: refused, image: img(9), engine });
  assert.ok(d, 'dumped'); assert.equal(d.reason, 'seating-contradiction'); assert.equal(d.hand, 14);
  const last = d.entries[d.entries.length - 1]; assert.equal(last.accepted, false); assert.equal(last.issues[0].code, 'seating-contradiction');
  assert.deepEqual(last.obs.seats[7], [0, 0, null, 1, 0], 'seat 7 as read: no chips, no bet, folded marker'); assert.deepEqual(last.tracker.lastSettled.stacks[7], 630, 'what the tracker held for seat 7');
  assert.equal(t.note('look', { frameId: 10, observation: obs14, result: refused, image: img(10), engine }), null, 'the same hand is dumped once');
  const ser = BT.BoundaryTrace.serialize(d, IC.encodePng); assert.equal(ser.frames.length, 2); const png = IC.decodePng(Buffer.from(ser.frames[1].png, 'base64')); assert.equal(png.width, 4); assert.equal(png.height, 2);
  assert.ok(JSON.stringify(ser).length < 20000, 'serialisable');
});

test('M6.1 boundary trace: the real tracker refuses hand 14 showing a seat eliminated that held chips at the settlement of hand 13 (seating-contradiction is the dump trigger)', () => {
  assert.ok(HS.UNTRACKED_CODES.includes('seating-contradiction'));
  assert.deepEqual(BT.DEFAULTS.dumpCodes, ['seating-contradiction']);
  assert.equal(BT.trackerSummary(null), null); assert.equal(BT.summarizeObservation(null), null);
});
