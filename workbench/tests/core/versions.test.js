'use strict'
// The versions of the solver: the older ones are asked exactly what 6.13 asked them, and every seat asks the version that sits there.
const test = require('node:test'), assert = require('node:assert/strict'), { createHash } = require('node:crypto')
const { VERSIONS, NEWEST, READ, helperOf, ableWith } = require('../../app/service/versions.js'), { SOLVERS } = require('../../app/service/config.js')
const { GameTable } = require('../../app/service/table.js'), { validateConfig } = require('../../app/service/session.js')
const { BUILD, Luck, anything, think, replay } = require('./helpers.js')
const { games } = require('./fixtures/questions-6.13.json')

test('5.40 and 5.39 are asked the same questions as in 6.13, to the last number', () => {
  assert.deepEqual([games.length, games.reduce((n, g) => n + g.questions, 0) > 25000, new Set(games.map((g) => g.solver)).size], [20, true, 2])
  for (const { name, solver, config, seed, hands, questions, sha256, first } of games) {
    const t = new GameTable({ id: 3, seed, build: BUILD, config: validateConfig({ tables: 3, ...config, solver }) }), luck = new Luck(seed), wires = []; let id = 0
    for (let n = 0; n < hands; n++) {
      if (t.deal() === 'won') continue
      for (let now = 1000; t.playing; now += 10) {
        const ticket = t.issue(++id, now)
        if (!t.yours) { assert.equal(ticket.version, solver); wires.push(ticket.wire); t.commit(ticket, { reply: think(ticket) }, now); continue }
        const { type, amount } = anything(t.t, luck, 2), q = t.question(++id, { also: type === 'raise' ? amount : type === 'call' ? 1 : 0, effort: 3 })
        assert.equal(q.version, '5.40', 'who helps the user has to know the story of the hand'); wires.push(q.wire); t.play(ticket, type, amount, now)
      }
      assert.equal(t.reading(1), null, 'nothing is learned about the players for the older versions')
    }
    assert.deepEqual([wires.length, wires.slice(0, 3)], [questions, first], solver + ', ' + name); assert.equal(createHash('sha256').update(wires.join('\n')).digest('hex'), sha256, solver + ', ' + name)
  }
})

test('one place says what differs between the versions', () => {
  assert.deepEqual([Object.keys(VERSIONS).sort(), SOLVERS, NEWEST], [['5.39', '5.40', '5.41'], ['5.41', '5.40', '5.39'], '5.41'])
  assert.deepEqual(SOLVERS.map((v) => [VERSIONS[v].args, VERSIONS[v].data, VERSIONS[v].story]), [[['--live541'], 'live541.dat', true], [['--live540'], 'live540.dat', true], [['--live539'], null, false]]); assert.deepEqual(READ, ['--read541'])
  assert.deepEqual(SOLVERS.map(helperOf), ['5.41', '5.40', '5.40'])
  assert.deepEqual([ableWith('5.39', 8000000), ableWith('5.39', 8000001), ableWith('5.40', 9e8), ableWith('5.41', 9e8)], ['5.39', '5.40', '5.40', '5.41'])
})
