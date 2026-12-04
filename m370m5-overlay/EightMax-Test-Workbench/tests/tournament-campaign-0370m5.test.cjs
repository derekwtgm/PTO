'use strict';
/* 0.37.0 Milestone 5: AT LEAST 1,000 complete deterministic headless tournaments PER FORMAT (six-max and eight-max), varied structure,
 * stack depth, ante type, payouts, empty seats and style, every 7th saved and resumed; every hand, level, break, place and prize audited. */
const test = require('node:test'), assert = require('node:assert/strict');
const C = require('../tools/tournament-campaign-0370m5.cjs');

test('1,000 tournaments per format complete with no audit problem; the variations actually occur', () => {
  const r = C.campaign(1000);
  assert.deepEqual(r.failures.slice(0, 3), []); assert.equal(r.ok, true);
  for (const [f, F] of Object.entries(r.formats)) {
    assert.equal(F.tournaments, 1000, f); assert.equal(F.complete, 1000, f); assert.equal(F.auditProblems, 0, f);
    assert.equal(Object.keys(F.byPreset).length, 8, f + ': every preset'); assert.deepEqual(Object.keys(F.byAnteType).sort(), ['big-blind', 'individual', 'none'], f);
    assert.ok(Object.keys(F.byPayout).length >= 6, f + ': every payout structure'); assert.equal(F.prizesPaid, F.prizePools, f + ': every simulated prize pool paid out exactly');
    assert.ok(F.savedAndResumed >= 100, f + ': saved and resumed'); assert.ok(F.levelChanges > 1000, f); assert.ok(F.breaks > 30, f); assert.ok(F.maxLevelReached >= 10, f);
    const s = F.stats; assert.ok(s.bbAnteHands > 3000 && s.bbAnteShort > 10, f + ': big-blind antes, also short'); assert.ok(s.simultaneousEliminations > 300 && s.tiedPlaces > 100, f);
    assert.ok(s.sidePotHands > 500 && s.splitPots > 50 && s.headsUpHands > 5000 && s.levelsChecked === F.hands, f + ' ' + JSON.stringify(s));
  }
});
