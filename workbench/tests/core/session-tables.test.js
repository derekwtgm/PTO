'use strict'
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const { game, think, until, sleep, session, state, MAX, rnd } = require('./helpers.js')

/** Everything that happened at one table, without times and question numbers. */
const story = (decisions, id) => decisions.filter((d) => d.table === id).map((d) => [d.hand, d.street, d.seat, d.position, d.cards.join(), d.board.join(), d.pot, d.bb, d.type, d.amount, d.paid, d.value].join(' '))
const KINDS = [{ mode: 'practice' }, { mode: 'practice', solver: '5.39' }, { mode: 'tournament', blinds: 'rising', payouts: 'top3' }, { mode: 'tournament', blinds: 'rising', payouts: 'top3', solver: '5.39' }, { mode: 'cash', seats: 5, ante: 'none', straddle: true, rake: 5, rakeCap: 1 }]
for (const kind of KINDS) test('ten tables do not influence each other (' + Object.values(kind).join(', ') + '): each plays exactly what it plays alone', async () => {
  const config = { ...MAX, ...kind, tables: 10 }, { s, history } = session(() => ({ delay: rnd(6) })); s.start(config); await until(() => history.decisions.length > 2500, 25000); s.stop()
  for (let id = 1; id <= 10; id++) {
    const together = story(history.decisions, id), alone = [], g = game(kind, { id, seed: config.seed }); let n = 0
    while (alone.length < together.length) {
      if (!g.playing) { g.deal(); continue }
      const k = g.issue(++n, 0), d = g.commit(k, { reply: think(k) }, 1); alone.push({ table: id, hand: g.handNo, ...d })
    }
    assert.ok(together.length > 100); assert.deepEqual(together, story(alone, id), 'table ' + id)
  }
})

const inputs = process.env.EMW_INPUTS, pinned = require('../../tools/inputs.json')
for (const way of ['5.40', '5.39']) test('ten tables with the real solver ' + way + ' for ten seconds', { skip: inputs ? false : 'EMW_INPUTS is not set' }, async () => {
  const { Solver } = require('../../app/service/solver.js'), { linux } = pinned, file = (name) => path.join(inputs, 'linux', name)
  const solver = new Solver({ exe: file('mwcli'), sha256: linux['solver/mwcli'].sha256, build: pinned.solver.build, data: { file: file('live540.dat'), sha256: linux['solver/live540.dat'].sha256 } }); assert.ok((await solver.verify()).ok && (await solver.selfTest()).ok)
  const { s, history } = session(null, { solver }); s.start({ ...MAX, tables: 10, mode: 'tournament', payouts: 'top3', blinds: 'rising', solver: way }); await until(() => state(s) === 'running', 20000); await sleep(8000); s.stop(); const t = s.view().session.totals
  assert.ok(t.decisions > 100, 'only ' + t.decisions); assert.equal(t.confirmed, t.decisions); assert.equal(t.refused, 0); assert.ok(history.decisions.every((d) => d.utility === 'ICM' && d.mode === way)); assert.deepEqual(s.view().tables.filter((x) => x.held).map((x) => x.held), [], JSON.stringify([t, s.latency.p50, s.latency.p95])); await until(() => solver.status().busy === 0, 2000)
})
