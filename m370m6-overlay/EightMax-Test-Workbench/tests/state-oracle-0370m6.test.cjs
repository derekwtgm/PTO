'use strict';
// 0.37.0 Milestone 6: hand-state reconstruction checked against the simulator's own truth, frame by frame (tools/state-oracle-0370m6.cjs:
// the production screen reader + HandStateEngine on simulator frames; every ACCEPTED reading is compared with the dealer's players, seat
// states, hand number and button). Regression tests of the defects the oracle reproduced:
//   * cash: a seat that is not dealt in (empty / sitting out / waiting for a rebuy) was labelled 'eliminated' and its stack reported as 0
//     although the table draws it as "0, folded" and shows the real chips elsewhere: now 'not-dealt-in' with stackKnown:false
//   * tournament: a busted player is still 'eliminated' (unchanged), an all-in player never is
//   * zero silent contradictions on full readings in all four formats; under missed frames a hand is left untracked ONLY when its opening
//     position was never read (the tracker refuses instead of guessing; it never accepts a reading that contradicts the simulator)
const test = require('node:test'), assert = require('node:assert/strict');
const O = require('../tools/state-oracle-0370m6.cjs'), HS = require('../src/hand-state.js');

const pick = (fmt, sampling, extra = {}) => O.matrix(true).filter((c) => c.format === fmt && c.sampling === sampling && c.seed === 4 && Object.entries(extra).every(([k, v]) => c[k] === v));

for (const fmt of ['tournament-6max', 'tournament-8max', 'cash-6max', 'cash-8max']) {
  test('M6 oracle: ' + fmt + ', every frame read - no silent contradiction (stack, seat state, occupancy, hand, button), no untracked hand', { timeout: 240000 }, () => {
    const cases = pick(fmt, 'every'); assert.ok(cases.length >= 1); let hands = 0, accepted = 0;
    for (const c of cases) {
      const r = O.runCase(c); hands += r.hands; accepted += r.accepted;
      assert.equal(r.silentContradictions, 0, JSON.stringify(c).slice(0, 160) + ' ' + JSON.stringify(r.silent.slice(0, 4)));
      assert.equal(r.untrackedHands, 0, JSON.stringify(r.refusalCodes)); assert.equal(r.oracleAudit, 0); assert.ok(r.accepted > 0 && r.hands >= 1);
    }
    assert.ok(hands >= 10 && accepted >= 100, 'played and read: ' + accepted + ' readings, ' + hands + ' hands');   // a turbo tournament can end after a few hands
  });
}

test('M6 oracle: missed frames (gaps, a late start) - nothing silently wrong, and no hand whose opening was read is left untracked', { timeout: 300000 }, () => {
  for (const [fmt, sampling] of [['tournament-8max', 'gaps'], ['cash-6max', 'gaps'], ['tournament-6max', 'late']]) {
    for (const c of pick(fmt, sampling).slice(0, 1)) {
      const r = O.runCase(c);
      assert.equal(r.silentContradictions, 0, fmt + ' ' + sampling + ' ' + JSON.stringify(r.silent.slice(0, 4)));
      assert.equal(r.untrackedDespiteOpening, 0, fmt + ' ' + sampling + ' ' + JSON.stringify(r.untrackedDespiteOpeningExamples));
    }
  }
});

const SC = require('../src/simulator-controls.js'), ST = require('../src/sim-tournament.js');
/** Play a real simulator table, read every frame with the production reader, and return the first accepted state with a seat the
 *  simulator shows as NOT dealt in (cash: empty / sitting out; tournament: eliminated), plus the simulator's truth for that frame. */
function firstOutSeat(c, maxSteps = 6000) {
  const { d, eng, seats } = O.makeCase(c), pol = new ST.ScriptedPolicy(c.seed, c.style), reader = SC.tableReader(1, seats, 800);
  d.start();
  try {
    for (let g = 0; g < maxSteps; g++) {
      const r = reader.observe(d.frame(), { heroSeat: d.view, capturedAt: 0 });
      if (r.ok) { const x = eng.ingest(r.observation); if (x.accepted) { const out = []; for (let i = 0; i < seats; i++) if (!O.truth(d, i).dealtIn && d.t.status === 'playing') out.push(i); if (out.length) return { state: x.state, out, truth: out.map((i) => O.truth(d, i)) }; } }
      if (d.t.status === 'playing') { const a = pol.decide(d.t); d.t.execute(d.t.request(a.type, a.amount, 1), 1); } else if (d.start() === false) break;
    }
  } finally { d.dispose(); }
  return null;
}

test('M6 hand state: a cash seat that is not dealt in is "not-dealt-in" with stackKnown:false - never "eliminated", never a stack of 0 stated as read', () => {
  for (const fmt of ['cash-6max', 'cash-8max']) {
    const c = O.matrix(true).find((x) => x.format === fmt && x.sampling === 'every' && /acceptance/.test(x.cashName || ''));
    const f = firstOutSeat(c); assert.ok(f, fmt + ': a seat not dealt in appears (empty or sitting out)');
    for (const i of f.out) {
      const sv = f.state.seats[i]; assert.equal(sv.status, 'not-dealt-in', fmt + ' seat ' + i); assert.equal(sv.inHand, false);
      assert.equal(sv.stackKnown, false, 'the 0 the table draws is not stated as the seat\'s chips (simulator: ' + f.truth[f.out.indexOf(i)].stack + ')');
    }
    for (const p of f.state.seats) if (p.inHand) assert.notEqual(p.stackKnown, false, 'a seat in the hand has a read stack');
  }
});

test('M6 hand state: a tournament seat with no chips that is not dealt in is still "eliminated" (unchanged)', () => {
  const c = O.matrix(true).find((x) => x.format === 'tournament-8max' && x.sampling === 'every' && x.preset === 'turbo-hands');
  const f = firstOutSeat(c, 20000); assert.ok(f, 'a player is eliminated');
  for (const i of f.out) { assert.equal(f.state.seats[i].status, 'eliminated', 'seat ' + i); assert.equal(f.state.seats[i].stackKnown, undefined); assert.equal(f.truth[f.out.indexOf(i)].stack, 0); }
  assert.equal(HS.SEAT_STATUS.NOT_DEALT_IN, 'not-dealt-in');
});

test('M6 hand state: an all-in seat (stack 0, chips committed, not folded) is never classified eliminated', () => {
  assert.equal(HS.screenSeatStatus({ stack: 0, bet: 9900, folded: false }), 'all-in');
  assert.equal(HS.screenSeatStatus({ stack: 0, bet: 0, total: 500, folded: true }), 'folded', 'folded with chips committed this hand: folded, not eliminated');
  assert.equal(HS.screenSeatStatus({ stack: 0, bet: 0, folded: true }), 'eliminated', 'the screen rule itself is unchanged; cash seats are relabelled by the engine');
});
