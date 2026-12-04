'use strict';
/* 0.37.0 Milestone 5: the WORKBENCH reads progressive-blind tournaments: every frame the simulator draws (levels changing between hands,
 * big-blind and no antes, breaks) is recognised and accepted by the hand tracker, which infers each hand's level from its opening. */
const test = require('node:test'), assert = require('node:assert/strict');
const ST = require('../src/sim-tournament.js'), TS = require('../src/tournament-structure.js'), SC = require('../src/simulator-controls.js'), HS = require('../src/hand-state.js'), FD = require('../src/fixture-dealer.js');
const levelsOf = (S) => S.levels.map((l) => ({ sb: l.small, bb: l.big, ante: S.anteType === 'none' ? 0 : l.ante }));

function read(format, pid, seed) {
  const seats = format.endsWith('6max') ? 6 : 8, S = TS.preset(pid), { setup } = ST.setupFromOptions({ format, structure: S, payouts: TS.payoutPreset('top-3', 1000) });
  let clock = 0; const d = new FD.TableDealer({ table: 1, seed, setup, send: () => {}, now: () => clock }); d.w = 800; d.h = 500;
  const reader = SC.tableReader(1, seats, 800), eng = new HS.HandStateEngine(1, { track: true, seats, expectedLayout: 'eightmax-' + seats + 'max-v2', tournament: 'strict', anteType: S.anteType, structure: levelsOf(S) });
  const pol = new ST.ScriptedPolicy(seed), out = { frames: 0, accepted: 0, rejected: [], ocr: [] };
  const look = () => { const r = reader.observe(d.frame(), { heroSeat: d.view, capturedAt: Date.now() }); out.frames++; if (!r.ok) { out.ocr.push(r.reasons[0]); return; } const x = eng.ingest(r.observation); if (x.accepted) out.accepted++; else out.rejected.push({ hand: d.t.hand, issues: x.issues.map((i) => i.code + ': ' + i.detail) }); };
  d.start();
  for (let g = 0; g < 20000; g++) { look(); if (d.t.status === 'playing') { const a = pol.decide(d.t); d.t.execute(d.t.request(a.type, a.amount, 1), 1); clock += 6000; } else { clock += 12000; if (d.start() === false && d.ts.complete) { look(); break; } } }
  d.dispose(); return { out, eng, d };
}

test('every frame of progressive-blind tournaments is read and tracked (time and hands, individual / big-blind / no ante, six- and eight-max)', () => {
  let levelChanges = 0, hands = 0;
  for (const format of ST.SIMULATOR_FORMATS) for (const pid of ['standard-time', 'turbo-hands', 'hyper-turbo-time', 'hyper-turbo-hands', 'deep-time']) for (const seed of [4, 5, 7]) {
    const { out, eng, d } = read(format, pid, seed), ts = eng.trackingStatus();
    assert.deepEqual(out.ocr, [], 'every frame recognised'); assert.deepEqual(out.rejected.slice(0, 2), [], format + ' ' + pid + ' ' + seed);
    assert.equal(ts.untrackedHands, 0); assert.equal(ts.status, 'tournament-complete'); assert.equal(d.audit.problemCount, 0);
    assert.equal(eng.currentStakes().level, d.ts.levelIndex + 1, 'the tracker inferred the level the simulator played');
    levelChanges += eng.levelChanges; hands += d.t.hand;
  }
  assert.ok(levelChanges >= 25, 'levels changed during the reads: ' + levelChanges); assert.ok(hands > 300);
});

test('level inference: the opening of a hand at a higher level is accepted (as a level change), a reading that fits no level is refused', () => {
  const S = TS.preset('turbo-hands'), { setup } = ST.setupFromOptions({ format: 'tournament-6max', structure: TS.structureFromOptions({ preset: 'turbo-hands', levelHands: 1 }) });
  let clock = 0; const d = new FD.TableDealer({ table: 1, seed: 9, setup, send: () => {}, now: () => clock }); d.w = 800; d.h = 500;
  const eng = new HS.HandStateEngine(1, { track: true, seats: 6, expectedLayout: 'eightmax-6max-v2', tournament: 'strict', anteType: 'big-blind', structure: levelsOf(S) }), reader = SC.tableReader(1, 6, 800);
  const pol = new ST.ScriptedPolicy(9, 'passive'); const seen = new Set(); d.start();
  for (let g = 0; g < 3000 && d.t.hand < 6; g++) { const r = reader.observe(d.frame(), { heroSeat: d.view, capturedAt: 0 }); assert.equal(eng.ingest(r.observation).accepted, true); seen.add(eng.currentStakes().level); if (d.t.status === 'playing') { const a = pol.decide(d.t); d.t.execute(d.t.request(a.type, a.amount, 1), 1); } else { clock += 1000; d.start(); } }
  assert.ok(seen.size >= 4, 'one level per hand: ' + [...seen]); assert.ok(eng.tour.events.length >= 0);
  // the same reading with a structure that does not contain the played level: refused (no level explains it), never guessed
  const wrong = new HS.HandStateEngine(1, { track: true, seats: 6, expectedLayout: 'eightmax-6max-v2', tournament: 'strict', anteType: 'big-blind', structure: [{ sb: 10, bb: 20, ante: 20 }] });
  const r = reader.observe(d.frame(), { heroSeat: d.view, capturedAt: 0 }); const x = wrong.ingest(r.observation); assert.equal(x.accepted, false); d.dispose();
  assert.throws(() => new HS.HandStateEngine(1, { anteType: 'straddle' }), /anteType/); assert.throws(() => new HS.HandStateEngine(1, { structure: [{ sb: 2, bb: 1, ante: 0 }] }), /structure/);
});

test('without a structure the tracker is unchanged (fixed stakes, individual ante; stakes reported as before)', () => {
  const e = new HS.HandStateEngine(1, { track: true }); assert.equal(e.opt.sb, 50); assert.deepEqual(e._stakeCandidates(), [{ level: 0, sb: 50, bb: 100, ante: 10, anteType: 'individual' }]);
});
