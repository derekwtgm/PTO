'use strict';
/* 0.37.0 Milestone 5: tournament structures, presets, breaks, payouts and finishing order (src/tournament-structure.js). */
const test = require('node:test'), assert = require('node:assert/strict');
const TS = require('../src/tournament-structure.js');
const codes = (s) => TS.validateStructure(s).errors.map((e) => e.code);

test('every built-in preset is valid; the default is the unchanged fixed-blind tournament (2500 chips, 50 / 100, individual ante 10)', () => {
  for (const id of Object.keys(TS.PRESETS)) { const s = TS.preset(id), v = TS.validateStructure(s); assert.equal(v.ok, true, id + ' ' + JSON.stringify(v.errors)); }
  const d = TS.preset(TS.DEFAULT_PRESET); assert.equal(TS.DEFAULT_PRESET, 'fixed-25bb');
  assert.deepEqual({ stack: d.startingStack, prog: d.progression, ante: d.anteType, levels: d.levels }, { stack: 2500, prog: 'fixed', ante: 'individual', levels: [{ small: 50, big: 100, ante: 10 }] });
  assert.deepEqual(TS.stakesOf(d, 0), { sb: 50, bb: 100, ante: 10, anteType: 'individual' });
  // the three speeds and both progressions are offered, and all three ante types
  const all = Object.keys(TS.PRESETS).map(TS.preset);
  for (const sp of ['standard', 'turbo', 'hyper-turbo', 'deep', 'fixed']) assert.ok(all.some((s) => s.speed === sp), sp);
  for (const a of TS.ANTE_TYPES) assert.ok(all.some((s) => s.anteType === a), a);
  for (const p of TS.PROGRESSIONS) assert.ok(all.some((s) => s.progression === p), p);
  TS.PRESETS['fixed-25bb'].levels; assert.ok(Object.isFrozen(TS.PRESETS), 'presets are not changed by callers');
  const c = TS.preset('turbo-time'); c.levels[0].small = 1; assert.equal(TS.preset('turbo-time').levels[0].small, 50, 'preset() returns a copy');
});

test('validation refuses every inconsistent structure with a specific code', () => {
  const base = () => TS.preset('standard-time');
  const C = (f) => { const s = base(); f(s); return codes(s); };
  assert.ok(C((s) => { s.startingStack = 0; }).includes('invalid-stack'));
  assert.ok(C((s) => { s.anteType = 'straddle'; }).includes('invalid-ante-type'));
  assert.ok(C((s) => { s.progression = 'random'; }).includes('invalid-progression'));
  assert.ok(C((s) => { s.levels = []; }).includes('invalid-levels'));
  assert.ok(C((s) => { s.levels[3].small = 500; }).includes('invalid-blinds'), 'small above big');
  assert.ok(C((s) => { s.levels[3].big = 50; s.levels[3].small = 25; }).includes('decreasing-blinds'));
  assert.ok(C((s) => { s.levels[2].seconds = 5; }).includes('invalid-duration'));
  assert.ok(C((s) => { s.levels[2].ante = 200; }).includes('invalid-ante'), 'individual ante not below the big blind');
  assert.ok(C((s) => { s.anteType = 'none'; }).includes('invalid-ante'), 'ante type none with antes');
  assert.ok(C((s) => { s.anteType = 'big-blind'; s.levels[1].ante = 400; }).includes('invalid-ante'), 'big-blind ante above the big blind');
  assert.ok(C((s) => { s.breaks.push({ afterLevel: 16, seconds: 60 }); }).includes('invalid-break'), 'break after the last level');
  assert.ok(C((s) => { s.breaks.push({ afterLevel: 4, seconds: 60 }); }).includes('invalid-break'), 'two breaks after one level');
  assert.ok(C((s) => { s.breaks[0].seconds = 0; }).includes('invalid-break'));
  assert.ok(C((s) => { s.schemaVersion = 2; }).includes('incompatible-version'));
  const h = TS.preset('standard-hands'); h.levels[0].hands = 0; assert.ok(codes(h).includes('invalid-duration'));
  const f = TS.preset('fixed-25bb'); f.levels.push({ small: 100, big: 200, ante: 20 }); assert.ok(codes(f).includes('invalid-levels'));
  const fb = TS.preset('fixed-25bb'); fb.breaks = [{ afterLevel: 1, seconds: 60 }]; assert.ok(codes(fb).includes('invalid-breaks'));
  assert.equal(TS.validateStructure(null).ok, false); assert.throws(() => TS.assertStructure({}), TS.StructureError);
});

test('time schedule: absolute segments, breaks between levels, the last level never ends; hands schedule by hand number', () => {
  const s = TS.preset('standard-time'), sch = TS.timeSchedule(s);
  assert.deepEqual(sch.slice(0, 6).map((g) => [g.kind, g.start, g.end]), [['level', 0, 600000], ['level', 600000, 1200000], ['level', 1200000, 1800000], ['level', 1800000, 2400000], ['break', 2400000, 2700000], ['level', 2700000, 3300000]]);
  assert.equal(sch[sch.length - 1].end, Infinity);
  assert.equal(TS.segmentAt(s, 599999).index, 0); assert.equal(TS.segmentAt(s, 600000).index, 1); assert.equal(TS.segmentAt(s, 2500000).kind, 'break'); assert.equal(TS.segmentAt(s, 2700000).index, 4);
  assert.equal(TS.segmentAt(s, 1e12).index, 15);
  const h = TS.preset('standard-hands');
  assert.deepEqual(TS.levelForHand(h, 1), { index: 0, handsLeft: 11, firstHand: 1 }); assert.equal(TS.levelForHand(h, 12).index, 0); assert.equal(TS.levelForHand(h, 13).index, 1); assert.equal(TS.levelForHand(h, 100000).index, 15);
  assert.deepEqual(TS.breakAfter(s, 3), { afterLevel: 4, seconds: 300 }); assert.equal(TS.breakAfter(s, 0), null);
});

test('structures from options (dialog / command line): ante type, progression, durations, breaks, stack; refused when invalid', () => {
  const a = TS.structureFromOptions({ preset: 'turbo-time', anteType: 'big-blind' }); assert.equal(a.anteType, 'big-blind'); assert.ok(a.levels.every((l) => l.ante === l.big));
  const n = TS.structureFromOptions({ preset: 'turbo-time', anteType: 'none' }); assert.ok(n.levels.every((l) => l.ante === 0));
  const h = TS.structureFromOptions({ preset: 'turbo-time', progression: 'hands', levelHands: 6 }); assert.equal(h.progression, 'hands'); assert.ok(h.levels.every((l) => l.hands === 6 && l.seconds === undefined));
  const b = TS.structureFromOptions({ preset: 'standard-time', breakEvery: 2, breakSeconds: 90 }); assert.deepEqual(b.breaks.slice(0, 2), [{ afterLevel: 2, seconds: 90 }, { afterLevel: 4, seconds: 90 }]);
  const x = TS.structureFromOptions({ preset: 'deep-time', startingStack: 7000, levelSeconds: 30 }); assert.equal(x.startingStack, 7000); assert.ok(x.levels.every((l) => l.seconds === 30));
  const f = TS.structureFromOptions({ preset: 'standard-time', progression: 'fixed' }); assert.equal(f.levels.length, 1); assert.deepEqual(f.breaks, []);
  assert.throws(() => TS.structureFromOptions({ preset: 'standard-time', levelSeconds: 1 }), { code: 'invalid-duration' });
  assert.throws(() => TS.structureFromOptions({ preset: 'nope' }), { code: 'unknown-preset' });
  const custom = TS.structureFromOptions({ levels: [{ small: 10, big: 20, ante: 2, seconds: 60 }, { small: 20, big: 40, ante: 4, seconds: 60 }], name: 'Mine', preset: 'standard-time' });
  assert.equal(custom.speed, 'custom'); assert.equal(custom.levels.length, 2); assert.equal(custom.name, 'Mine');
});

test('presets are saved and loaded as versioned files; corrupted, foreign and incompatible files are refused', () => {
  const s = TS.preset('turbo-hands'), p = TS.payoutPreset('top-3', 600), text = TS.savePreset('My turbo', s, p), back = TS.loadPreset(text);
  assert.deepEqual(back, { name: 'My turbo', structure: s, payouts: p });
  assert.throws(() => TS.loadPreset(text.slice(0, 40)), { code: 'corrupted-preset' });
  assert.throws(() => TS.loadPreset(JSON.stringify({ format: 'other', version: 1 })), { code: 'unsupported-format' });
  assert.throws(() => TS.loadPreset(JSON.stringify({ ...JSON.parse(text), version: 2 })), { code: 'incompatible-version' });
  const bad = JSON.parse(text); bad.structure.levels[1].big = 1; assert.throws(() => TS.loadPreset(JSON.stringify(bad)), TS.StructureError);
  assert.throws(() => TS.savePreset('', s, null), { code: 'invalid-name' });
});

test('payouts: presets, custom percentages, validation; prize amounts are whole units adding up to the pool exactly', () => {
  assert.deepEqual(TS.prizeAmounts(TS.payoutPreset('winner-takes-all', 1000)), [1000]);
  assert.deepEqual(TS.prizeAmounts(TS.payoutPreset('top-3', 1000)), [500, 300, 200]);
  assert.deepEqual(TS.prizeAmounts(TS.payoutPreset('top-2', 1001)), [651, 350], '650.65 + 350.35: one unit left over goes to 1st');
  assert.deepEqual(TS.prizeAmounts(TS.payoutsFromPercent([33.34, 33.33, 33.33], 100)), [34, 33, 33]);
  for (let pool = 0; pool < 2000; pool += 37) for (const id of Object.keys(TS.PAYOUT_PRESETS)) assert.equal(TS.prizeAmounts(TS.payoutPreset(id, pool)).reduce((a, b) => a + b, 0), pool);
  const v = (p, n) => TS.validatePayouts(p, n).errors.map((e) => e.code);
  assert.ok(v({ prizePool: 100, places: [5000, 4000] }).includes('invalid-payouts'), 'not 100 %');
  assert.ok(v({ prizePool: 100, places: [3000, 7000] }).includes('invalid-payouts'), 'increasing');
  assert.ok(v({ prizePool: -1, places: [10000] }).includes('invalid-prize-pool'));
  assert.ok(v(TS.payoutPreset('top-4', 10), 3).includes('invalid-payouts'), 'more paid places than players');
  assert.throws(() => TS.payoutsFromPercent([50.555, 49.445]), { code: 'invalid-payouts' });
  assert.throws(() => TS.payoutPreset('top-9'), { code: 'unknown-payout' });
});

test('finishing order: one elimination; simultaneous eliminations by starting stack; equal stacks tie and split prizes; odd units from the left of the button', () => {
  assert.deepEqual(TS.placesForHand(5, [{ seat: 3, startStack: 400 }], 0, 6), [{ seat: 3, place: 5, tiedWith: [] }]);
  // three out in one hand from six: larger starting stack finishes higher; places 4, 5, 6
  assert.deepEqual(TS.placesForHand(6, [{ seat: 1, startStack: 300 }, { seat: 2, startStack: 900 }, { seat: 4, startStack: 500 }], 0, 6).map((p) => [p.seat, p.place]), [[2, 4], [4, 5], [1, 6]]);
  // two equal stacks tie for 3rd (they occupy 3rd and 4th)
  const tie = TS.placesForHand(4, [{ seat: 1, startStack: 500 }, { seat: 5, startStack: 500 }], 3, 6); assert.deepEqual(tie.map((p) => [p.seat, p.place, p.tiedWith]), [[5, 3, [5, 1]], [1, 3, [5, 1]]], 'listed from the left of button 3: seat 5, then seat 1');
  // prizes: 3rd 200 + 4th 100 split = 150 each; with an odd total the left-of-button seat gets the extra unit
  const P = TS.payoutsFromPercent([45.45, 27.27, 18.19, 9.09], 1001);
  const fin = [{ seat: 0, place: 1, tiedWith: [] }, { seat: 2, place: 2, tiedWith: [] }, ...tie.map((p) => ({ ...p, button: 3, seats: 6 }))];
  const amt = TS.prizeAmounts(P), m = TS.prizesForFinishers(P, fin), share = amt[2] + amt[3];
  assert.equal(m.get(1) + m.get(5), share); assert.ok(Math.abs(m.get(1) - m.get(5)) <= 1);
  if (share % 2) assert.equal(m.get(5), Math.ceil(share / 2), 'seat 5 is first to the left of button 3');
  assert.equal([...m.values()].reduce((a, b) => a + b, 0), 1001);
  // ties beyond the paid places: unpaid places contribute 0
  const w = TS.prizesForFinishers(TS.payoutPreset('top-2', 100), [{ seat: 4, place: 2, tiedWith: [4, 6], button: 0, seats: 8 }, { seat: 6, place: 2, tiedWith: [4, 6], button: 0, seats: 8 }, { seat: 1, place: 1, tiedWith: [] }]);
  assert.deepEqual([w.get(1), w.get(4), w.get(6)], [65, 18, 17], '35 + 0 split 18 / 17, the extra unit to seat 4 (left of button 0)');
});
