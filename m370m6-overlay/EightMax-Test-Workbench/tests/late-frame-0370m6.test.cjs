'use strict';
// 0.37.0 Milestone 6 regression test: a LATE FRAME (an older screen of the current hand served again) is refused as 'late-frame' and
// never escalates to 'persistent-contradiction'; a reading that contradicts the hand and was NEVER accepted still does (unchanged).
// Reproduced defect: with the Milestone 6 recognition cache a 600 ms burst of late frames was read 25+ times, the hand became untracked
// and the table waited for a next hand the simulator would not deal (tests/negative-0362m3.test.cjs "late capture frames").
const test = require('node:test'), assert = require('node:assert/strict');
const O = require('../tools/state-oracle-0370m6.cjs'), SC = require('../src/simulator-controls.js'), ST = require('../src/sim-tournament.js'), HS = require('../src/hand-state.js');

/** Play one simulator table, reading every frame with the production reader, until `want` distinct readings of ONE hand were accepted. */
function readings(want = 6) {
  const c = O.matrix(true).find((x) => x.format === 'tournament-8max' && x.sampling === 'every');
  const { d, eng, seats } = O.makeCase(c), pol = new ST.ScriptedPolicy(c.seed, c.style), reader = SC.tableReader(1, seats, 800), acc = [];
  d.start();
  try {
    for (let g = 0; g < 4000 && acc.length < want; g++) {
      const r = reader.observe(d.frame(), { heroSeat: d.view, capturedAt: 0 });
      if (r.ok) { const x = eng.ingest(r.observation); if (x.accepted && x.changed) { if (acc.length && acc[0].obs.hand !== r.observation.hand) acc.length = 0; acc.push({ obs: r.observation, key: x.state.key }); } }
      if (d.t.status === 'playing') { const a = pol.decide(d.t); d.t.execute(d.t.request(a.type, a.amount, 1), 1); } else if (d.start() === false) break;
    }
  } finally { d.dispose(); }
  assert.ok(acc.length >= 4, 'enough readings of one hand: ' + acc.length);
  return { eng, acc };
}
let seq = 1e6; const again = (o) => ({ ...JSON.parse(JSON.stringify(o)), seq: ++seq });

test('M6 late frame: an older accepted reading served 60 times is refused as late-frame, the hand stays tracked, the current reading is accepted again', () => {
  const { eng, acc } = readings(), old = acc[0].obs, cur = acc[acc.length - 1].obs, hand = cur.hand;
  for (let i = 0; i < 60; i++) {
    const x = eng.ingest(again(old));
    assert.equal(x.accepted, false, 'a late frame is never accepted'); assert.equal(x.state, null); assert.equal(x.issues[0].code, 'late-frame');
  }
  assert.equal(eng.tr.untracked, null, 'the hand is not abandoned'); assert.equal(eng.tr.hand, hand); assert.ok(eng.tr.lateFrames >= 60);
  const y = eng.ingest(again(cur)); assert.equal(y.accepted, true, 'the current screen is accepted again'); assert.equal(y.state.key, acc[acc.length - 1].key);
});

test('M6 late frame: a contradicting reading that was never accepted still becomes persistent-contradiction (safety unchanged)', () => {
  const { eng, acc } = readings(), cur = acc[acc.length - 1].obs;
  // the same screen with a seat's chips changed without any action: never an accepted reading of this hand
  const bad = again(cur); const i = bad.seats.findIndex((p, k) => k !== bad.actor && p.stack > 100 && !p.folded); assert.ok(i >= 0); bad.seats[i].stack -= 100;
  let last = null; for (let k = 0; k < 40 && !eng.tr.untracked; k++) { last = eng.ingest({ ...bad, seq: ++seq }); assert.equal(last.accepted, false); assert.notEqual(last.issues[0].code, 'late-frame'); }
  assert.ok(eng.tr.untracked, 'the hand became untracked'); assert.equal(eng.tr.untracked.code, 'persistent-contradiction');
});

test('M6 late frame: the content key ignores only sequence, capture time and confidence', () => {
  const { acc } = readings(4), o = acc[0].obs;
  assert.equal(HS.readingKey(o), HS.readingKey({ ...o, seq: 99, capturedAt: 123, confidence: { overall: 0.5 } }));
  for (const [k, v] of [['pot', o.pot + 1], ['actor', (o.actor + 1) % 8], ['button', (o.button + 1) % 8], ['hand', o.hand + 1], ['board', ['As']]]) assert.notEqual(HS.readingKey(o), HS.readingKey({ ...o, [k]: v }), k);
  const s2 = JSON.parse(JSON.stringify(o)); s2.seats[0].bet += 1; assert.notEqual(HS.readingKey(o), HS.readingKey(s2), 'a seat bet');
});
