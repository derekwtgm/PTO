'use strict'
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const { validateConfig } = require('../../app/service/session.js'), { GameTable } = require('../../app/service/table.js')
const { brain, until, sleep, session, state, MAX, rnd } = require('./helpers.js')

/** Everything that happened at one table, without times and question numbers. */
const story = (decisions, id) => decisions.filter((d) => d.table === id).map((d) => [d.hand, d.street, d.seat, d.position, d.cards.join(), d.board.join(), d.pot, d.type, d.amount, d.paid].join(' '))
for (const mode of ['practice', 'tournament']) test('ten tables do not influence each other (' + mode + '): each plays exactly what it plays alone', async () => {
  const config = { ...MAX, tables: 10, mode, blinds: 'rising', payouts: 'top3' }, { s, history } = session(() => ({ delay: rnd(6) })); s.start(config); await until(() => history.decisions.length > 3000, 25000); s.stop()
  for (let id = 1; id <= 10; id++) {
    const together = story(history.decisions, id), alone = [], g = new GameTable({ id, seed: config.seed, config: validateConfig(config) }); let n = 0
    while (alone.length < together.length) {
      if (!g.playing) { g.deal(); continue }
      const k = g.issue(++n, 0), d = g.commit(k, { reply: brain(k.wire) }, 1); alone.push({ table: id, hand: g.handNo, ...d })
    }
    assert.ok(together.length > 100); assert.deepEqual(together, story(alone, id), 'table ' + id)
  }
})

const inputs = process.env.EMW_INPUTS
test('ten tables with the real solver 5.39 for ten seconds', { skip: inputs ? false : 'EMW_INPUTS is not set' }, async () => {
  const { Solver } = require('../../app/service/solver.js'), exe = path.join(inputs, 'linux/mwcli'), solver = new Solver({ exe, sha256: require('../../tools/inputs.json').linux['solver/mwcli'].sha256 }); assert.ok((await solver.verify()).ok && (await solver.selfTest()).ok)
  const { s, history } = session(null, { solver }); s.start({ ...MAX, tables: 10, mode: 'tournament', payouts: 'top3', blinds: 'rising' }); await until(() => state(s) === 'running', 20000); await sleep(8000); s.stop(); const t = s.view().session.totals
  assert.ok(t.decisions > 100, 'only ' + t.decisions); assert.equal(t.confirmed, t.decisions); assert.equal(t.refused, 0); assert.ok(history.decisions.every((d) => d.utility === 'ICM')); assert.deepEqual(s.view().tables.filter((x) => x.held).map((x) => x.held), [], JSON.stringify([t, s.latency.p50, s.latency.p95])); await until(() => solver.status().busy === 0, 2000)
})
