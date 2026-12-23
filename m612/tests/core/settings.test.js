'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const { validateConfig } = require('../../app/service/session.js'), { GameTable } = require('../../app/service/table.js')
const { brain, parse, hash } = require('./helpers.js')

test('every combination of allowed settings can be played: 400 random ones, five hands each', () => {
  let n = 0; const roll = (k) => hash('settings ' + n++) % k, streets = new Set()
  for (let i = 0; i < 400; i++) {
    const mode = ['practice', 'tournament'][roll(2)], [least, most] = mode === 'practice' ? [210, 1000000] : [1000, 100000]
    const stackBB = [least, most, least + 1, most - 1, least + roll(most - least), least + roll(5000)][roll(6)] / 100
    const config = validateConfig({ tables: 1, mode, seats: [6, 8][roll(2)], stackBB, blinds: ['fixed', 'rising'][roll(2)], payouts: ['winner', 'top3'][roll(2)] })
    assert.equal(config.stackBB, stackBB)
    const g = new GameTable({ id: 1 + roll(10), seed: 1 + roll(4e9), config }), chips = config.seats * Math.round(stackBB * 100)
    for (let h = 0; h < 5; h++) {
      if (g.deal() === 'won') continue
      while (g.playing) {
        const k = g.issue(1 + n, 0), q = parse(k.wire); streets.add(q.board.length)
        assert.ok(q.rows.every((r) => r.every(Number.isSafeInteger)) && q.rows.flat().every((x) => x >= 0)); assert.equal(q.rows.reduce((a, r) => a + r[0] + r[2], 0), chips); assert.ok(chips <= 8000000, 'more chips than the solver accepts')
        assert.equal(q.rows.filter((r) => !r[3]).length >= 2, true); g.commit(k, { reply: brain(k.wire) }, 1); n++
      }
      assert.equal(g.t.players.reduce((a, p) => a + p.stack, 0), chips, JSON.stringify(config))
    }
  }
  assert.equal(streets.size, 4)
})
