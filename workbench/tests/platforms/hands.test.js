'use strict'
// Complete hands against the stand-in platform: 2 to 8 players, side pots, all kinds of seat numbers, blinds and antes.
// No legal turn may be refused, and every question to the solver must be the one the simulator would have asked, in both ways
// of deciding.
require('./luck.js')
const { test } = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const { OpenPoker } = require('../../app/service/platforms/openpoker.js')
const { Solver } = require('../../app/service/solver.js')
const PM = require('../../app/engine/position-map.js')
const { MockOpenPoker } = require('./mock-openpoker.js')
const { serve } = require('./ws-server.js')
const { KEY, FakeSolver, FakeHistory, rig, parse, brain, told, until } = require('./helpers.js')

/** The players clockwise from the one who acts. Of folded players only the chips in the pot count. */
const around = (rows, seat) => rows.map((_, i) => rows[(seat + i) % 8]).map(([stack, bet, total, folded]) => folded ? 'folded ' + total : [stack, bet, total].join(' ')).filter((x) => x !== 'folded 0')
const cards = (list) => list.slice().sort((a, b) => a - b).join()

/**
 * Compares the questions to the solver, the actions, the history and the counters with what really happened at the table.
 * known: the stand-in solver answered, so it is known what it said. Returns how often each way of deciding was used:
 * whole = 5.40, unseen = the old way because pictures were missing, other = the old way because 5.40 chose what was not offered.
 */
function compare({ mock, truths, asked, p, history, known }) {
  const v = p.view(), end = v.text, used = { whole: 0, unseen: 0, other: 0 }
  assert.deepEqual(mock.problems, [], end)
  assert.equal(history.decisions.length, truths.length, 'one decision per turn: ' + end)
  let unnamed = 0, at = 0
  truths.forEach(({ truth: t, hand, dealer }, i) => {
    const d = history.decisions[i], where = 'turn ' + (i + 1) + ' in ' + hand.id, first = parse(asked[at]), second = !first.old && d.mode === '5.39', questions = second ? [first, parse(asked[at + 1])] : [first]
    assert.equal(questions.at(-1).old, d.mode === '5.39', where)
    // Every action was shown. This is certain when only two play, and as soon as the platform has shown somebody who had folded before the flop.
    if (t.certain) assert.equal(first.old, false, where + ': the whole hand is known')
    for (const q of questions) {
      const { canRaise, minRaiseTo, maxRaiseTo } = q.old ? t.legal : t.rules      // the old way hears what is offered, 5.40 works out by itself what the rules allow
      assert.deepEqual(around(q.rows, q.seat), around(t.rows, t.seat), where)
      assert.deepEqual([q.target, q.minimum, cards(q.hero), q.board], [t.currentBet, canRaise ? Math.min(minRaiseTo, maxRaiseTo) : 0, cards(t.hero), t.board], where)
      if (!q.old) assert.deepEqual(told(q), told(t.story), where)
    }
    assert.deepEqual([d.source, d.pot, d.bb, d.street, cards(d.cards), d.board, 'hand-' + d.hand, d.by], ['openpoker', t.pot, t.bb, t.street, cards(t.hero), t.board, hand.id, 'solver'], where)
    assert.equal(d.seat, first.seat, where); assert.deepEqual({ type: d.type, amount: d.amount }, mock.did[i], where + ': the record shows what was played')
    if (known) {
      const said = brain(asked[at]), raise = said.type === 'raise'
      assert.equal(second, !first.old && raise && !t.legal.canRaise, where + ': the old way only when it is needed')
      const { type, amount } = second ? brain(asked[at + 1]) : said
      assert.deepEqual([d.type, d.amount], [type, type === 'raise' ? Math.min(amount, t.legal.maxRaiseTo) : 0], where + ': what the roll picks is played')
    }
    at += questions.length; used[second ? 'other' : first.old ? 'unseen' : 'whole']++
    const position = PM.assign(hand.dealt.map(() => ({ status: 'active' })), dealer).positionOf[hand.hero]
    if (d.position === null) unnamed++; else assert.equal(d.position, position, where)
  })
  assert.equal(asked.length, at, 'no question too many')
  assert.ok(unnamed <= truths.length / 20, unnamed + ' of ' + truths.length + ' turns without the name of the position')
  assert.deepEqual([v.decisions, v.confirmed, history.decisions.length], [mock.actions, mock.actions, mock.actions])
  assert.equal(v.hands, mock.shown, 'hands that were shown before they were over')
  return used
}
const total = (list, of) => list.reduce((n, m) => n + (m[of] || 0), 0)

test('2,400 hands through 60 connections: every legal turn is played, every question is the right one', async (tt) => {
  const mocks = [], ways = []
  for (let seed = 1; seed <= 60; seed++) {
    const truths = [], r = rig({ onSend: (text) => setImmediate(() => mock.receive(text)) }), solver = r.solver
    let done = false
    // every second platform shows the table in half of its hands only when it is our turn
    const mock = new MockOpenPoker({ seed: seed * 7919, hands: 40, quiet: seed % 2 ? 0 : 0.5, send: (text) => setImmediate(() => r.socket.say(text)), onTurn: ({ truth, hand }) => truths.push({ truth, hand, dealer: mock.t.dealer }), onDone: () => { done = true } })
    const signedIn = r.p.connect(KEY)
    mock.open()
    assert.deepEqual((await signedIn).ok, true)
    await until(() => (done && r.p.view().confirmed === mock.actions) || !r.p.playing)
    // the last messages may still be on their way
    for (let i = 0; i < 20; i++) await new Promise((x) => setImmediate(x))
    assert.equal(r.p.playing, true, 'connection ' + seed + ': ' + r.p.view().text)
    r.p.disconnect()
    assert.equal(r.p.view().status, 'off')
    assert.deepEqual(solver.refused, [], 'connection ' + seed + ': no question that cannot be calculated')
    ways.push(compare({ mock, truths, asked: solver.asked, p: r.p, history: r.history, known: true })); mocks.push(mock)
  }
  const sizes = [2, 3, 4, 5, 6, 7, 8].map((n) => total(mocks.map((m) => m.sizes), n))
  assert.equal(total(mocks, 'hands'), 2400)
  assert.ok(sizes.every((n) => n > 50), 'hands with 2 to 8 players: ' + sizes)
  assert.ok(total(mocks, 'actions') > 2000 && total(mocks, 'sidePots') > 50 && total(mocks, 'allIns') > 200, JSON.stringify({ actions: total(mocks, 'actions'), sidePots: total(mocks, 'sidePots'), allIns: total(mocks, 'allIns') }))
  assert.ok(total(mocks, 'shoves') > 50 && total(mocks, 'shoved') > 15, 'the all-in as an offer of its own: ' + total(mocks, 'shoves') + ' times offered, ' + total(mocks, 'shoved') + ' times played')
  assert.ok(total(ways, 'whole') > 1500 && total(ways, 'unseen') > 200 && total(ways, 'other') > 10, 'both ways of deciding: ' + say(ways))
  tt.diagnostic(total(mocks, 'actions') + ' turns: ' + say(ways))
})
const say = (ways) => total(ways, 'whole') + ' decided by 5.40, ' + (total(ways, 'unseen') + total(ways, 'other')) + ' in the old way (' + total(ways, 'unseen') + ' because pictures were missing, ' + total(ways, 'other') + ' because the choice of 5.40 was not offered)'

/** The real WebSocket class of Node, but every connection to Open Poker goes to the test server. Only a test can do this. */
const local = (port, seen = []) => class extends globalThis.WebSocket { constructor(address, options) { seen.push(address); super('ws://127.0.0.1:' + port + new URL(address).pathname, options) } }

async function overNetwork({ solver, hands, seed, quiet, asked, known }) {
  const history = new FakeHistory(), truths = [], seen = []
  let mock, done = false
  const server = await serve((peer) => {
    mock = new MockOpenPoker({ seed, hands, quiet, send: (text) => peer.send(text, text.length % 3 + 1), onTurn: ({ truth, hand }) => truths.push({ truth, hand, dealer: mock.t.dealer }), onDone: () => { done = true } })
    peer.on('text', (text) => mock.receive(text)); peer.on('closed', (why) => { mock.closed = why }); peer.ping()
    mock.open()
  }, (request) => request.headers.authorization === 'Bearer ' + KEY ? 0 : 401)
  try {
    const p = new OpenPoker({ solver, history, WebSocketClass: local(server.port, seen) })
    const answer = await p.connect(KEY)
    assert.deepEqual(answer.ok, true, answer.text)
    await until(() => done || !p.playing, 100000)
    await until(() => (p.view().confirmed === mock.actions && p.view().hands === mock.shown) || !p.playing)      // the end of the last hand may still be on its way
    assert.equal(p.playing, true, p.view().text)
    p.disconnect()
    await until(() => mock.closed)
    assert.equal(mock.closed.code, 1005)             // a proper goodbye without a special reason
    assert.deepEqual([seen, server.requests.length, server.requests[0].url], [['wss://openpoker.ai/ws'], 1, '/ws'])
    return { mock, history, view: p.view(), used: compare({ mock, truths, asked: asked(), p, history, known }) }
  } finally { await server.close() }
}

test('300 hands over a real local WebSocket', async (t) => {
  const solver = new FakeSolver(), { mock, used } = await overNetwork({ solver, hands: 300, seed: 4711, quiet: 0.3, asked: () => solver.asked, known: true })
  assert.ok(mock.actions > 250 && mock.sidePots > 5 && used.whole > 150 && used.unseen > 20, JSON.stringify({ actions: mock.actions, sidePots: mock.sidePots, used }))
  assert.deepEqual(solver.refused, []); t.diagnostic(mock.actions + ' turns: ' + say([used]))
})

const inputs = process.env.EMW_INPUTS
test('80 hands over a real local WebSocket with the real solver', { skip: inputs ? false : 'EMW_INPUTS is not set' }, async (t) => {
  const { solver: { build, version }, linux } = require('../../tools/inputs.json'), pinned = (name) => ({ file: path.join(inputs, 'linux', linux['solver/' + name].from), sha256: linux['solver/' + name].sha256 }), { file: exe, sha256 } = pinned('mwcli')
  const solver = new Solver({ exe, sha256, build, version, data: pinned('live540.dat'), slots: 1 })
  assert.equal((await solver.verify()).ok, true); assert.equal((await solver.selfTest()).ok, true, solver.status().text)
  const asked = [], decide = solver.decide
  solver.decide = function (q) { asked.push(q); return decide.call(this, q) }
  const { mock, history, view, used } = await overNetwork({ solver, hands: 80, seed: 99, quiet: 0.25, asked: () => asked, known: false })
  t.diagnostic(mock.actions + ' turns, all accepted by the stand-in platform: ' + say([used]))
  assert.ok(mock.actions > 60 && mock.sizes[2] && mock.sizes[8] && used.whole > 40 && used.unseen > 5, JSON.stringify({ sizes: mock.sizes, used }))
  assert.deepEqual([view.table.stats.late, view.table.stats.refused, view.table.stats.retries], [0, 0, 0])
  assert.ok(history.decisions.every((d) => d.solverMs > 0 && d.ms < 1500 && (d.mode === '5.40' ? d.samples >= 4096 || d.choices.length === 1 : d.exact || d.samples >= 16384)))
  assert.deepEqual(history.events.filter((e) => e.code.startsWith('old-way:')).map((e) => e.code), new Array(used.other).fill('old-way:illegal'), 'the solver could calculate every hand')
})
