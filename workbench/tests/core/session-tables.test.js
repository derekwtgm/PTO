'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const { game, think, readBrain, needs, realSolver, patient, CALM, busy, until, sleep, session, state, MAX, rnd } = require('./helpers.js')

/** Everything that happened at one table, without times and question numbers. */
const story = (decisions, id) => decisions.filter((d) => d.table === id).map((d) => [d.hand, d.street, d.seat, d.position, d.cards.join(), d.board.join(), d.pot, d.bb, d.type, d.amount, d.paid, d.value].join(' '))
const KINDS = [{ mode: 'practice' }, { mode: 'practice', solver: '5.40' }, { mode: 'practice', solver: '5.39' }, { mode: 'tournament', blinds: 'rising', payouts: 'top3' }, { mode: 'tournament', blinds: 'rising', payouts: 'top3', solver: '5.39' }, { mode: 'cash', seats: 5, ante: 'none', straddle: true, rake: 5, rakeCap: 1 },
  { mode: 'cash', seats: 6, adapt: 'quick', players: ['solver', '5.40', 'wild', 'calls', '5.39', '5.41'] }, { mode: 'practice', seats: 3, stage: { prizes: [50, 30, 20], others: [{ players: 4, stackBB: 12 }] } }]
for (const kind of KINDS) test('ten tables do not influence each other (' + Object.values(kind).join(', ') + '): each plays exactly what it plays alone', async () => {
  const config = { ...MAX, ...kind, tables: 10 }, { s, history } = session(() => ({ delay: rnd(6) })); s.start(config); await until(() => history.decisions.length > 2500, 240000); s.stop()
  for (let id = 1; id <= 10; id++) {
    const together = story(history.decisions, id), alone = [], g = game(kind, { id, seed: config.seed }); let n = 0
    while (alone.length < together.length) {
      const last = g.reading(++n); if (last) g.learn(last, readBrain(last.wire))      // what is known about the players grows in the same way, so the solver adjusts in the same hands; a hand can also end with the blinds
      if (!g.playing) { g.deal(); continue }
      const k = g.issue(++n, 0), d = g.commit(k, { reply: think(k) }, 1); alone.push({ table: id, hand: g.handNo, ...d })
    }
    assert.ok(together.length > 100); assert.deepEqual(together, story(alone, id), 'table ' + id)
  }
})

for (const way of ['5.41', '5.40', '5.39']) test('ten tables with the real solver ' + way + ' for ten seconds', needs, async (test) => {
  const slow = busy(), solver = await realSolver().then((x) => slow ? patient(x) : x), { s, history } = session(null, { solver, ...(slow ? CALM : {}) }); s.start({ ...MAX, tables: 10, mode: 'tournament', payouts: 'top3', blinds: 'rising', solver: way })
  await until(() => state(s) === 'running', 120000); if (slow) { await until(() => history.decisions.length > 100, 240000); test.diagnostic('Other programs use this computer: how fast the app is was not judged') } else await sleep(8000)
  s.stop(); const t = s.view().session.totals
  assert.ok(t.decisions > 100, 'only ' + t.decisions); assert.equal(t.confirmed, t.decisions); assert.equal(t.refused, 0); assert.ok(history.decisions.every((d) => d.utility === 'ICM' && d.mode === way)); assert.deepEqual(s.view().tables.filter((x) => x.held).map((x) => x.held), [], JSON.stringify([t, s.latency.p50, s.latency.p95])); await until(() => solver.status().busy === 0, 2000)
})
