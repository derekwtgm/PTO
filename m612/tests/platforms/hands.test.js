'use strict'
// Complete hands against the stand-in platform: 2 to 8 players, side pots, all kinds of seat numbers, blinds and antes.
// No legal turn may be refused, and every question to the solver must be the one the simulator would have asked.
const { test } = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const { OpenPoker } = require('../../app/service/platforms/openpoker.js')
const { Solver } = require('../../app/service/solver.js')
const PM = require('../../app/engine/position-map.js')
const { MockOpenPoker } = require('./mock-openpoker.js')
const { serve } = require('./ws-server.js')
const { KEY, FakeSolver, FakeHistory, rig, parse, until } = require('./helpers.js')

/** The players clockwise from the one who acts. Of folded players only the chips in the pot count. */
const around = (rows, seat) => rows.map((_, i) => rows[(seat + i) % 8]).map(([stack, bet, total, folded]) => folded ? 'folded ' + total : [stack, bet, total].join(' ')).filter((x) => x !== 'folded 0')
const cards = (list) => list.slice().sort((a, b) => a - b).join()

/** Compares the questions to the solver, the history and the counters with what really happened at the table. */
function compare({ mock, truths, asked, p, history }) {
  const v = p.view(), end = v.text
  assert.deepEqual(mock.problems, [], end)
  assert.equal(asked.length, truths.length, 'one question per turn: ' + end)
  let unnamed = 0
  truths.forEach(({ truth: t, hand, dealer }, i) => {
    const q = parse(asked[i]), d = history.decisions[i], where = 'turn ' + (i + 1) + ' in ' + hand.id
    assert.deepEqual(around(q.rows, q.seat), around(t.rows, t.seat), where)
    assert.deepEqual([q.target, q.minimum, cards(q.hero), q.board], [t.currentBet, t.legal.minRaiseTo, cards(t.hero), t.board], where)
    assert.deepEqual([d.source, d.pot, d.bb, d.street, cards(d.cards), d.board, 'hand-' + d.hand], ['openpoker', t.pot, t.bb, t.street, cards(t.hero), t.board, hand.id], where)
    assert.equal(d.seat, q.seat, where)
    const position = PM.assign(hand.dealt.map(() => ({ status: 'active' })), dealer).positionOf[hand.hero]
    if (d.position === null) unnamed++; else assert.equal(d.position, position, where)
  })
  assert.ok(unnamed <= truths.length / 20, unnamed + ' of ' + truths.length + ' turns without the name of the position')
  assert.deepEqual([v.decisions, v.confirmed, history.decisions.length], [mock.actions, mock.actions, mock.actions])
  assert.ok(v.hands > mock.hands * 0.9 && v.hands <= mock.hands, v.hands + ' of ' + mock.hands + ' hands')
}
const total = (list, of) => list.reduce((n, m) => n + (m[of] || 0), 0)

test('2,400 hands through 60 connections: every legal turn is played, every question is the right one', async () => {
  const mocks = []
  for (let seed = 1; seed <= 60; seed++) {
    const truths = [], r = rig({ onSend: (text) => setImmediate(() => mock.receive(text)) }), solver = r.solver
    let done = false
    const mock = new MockOpenPoker({ seed: seed * 7919, hands: 40, send: (text) => setImmediate(() => r.socket.say(text)), onTurn: ({ truth, hand }) => truths.push({ truth, hand, dealer: mock.t.dealer }), onDone: () => { done = true } })
    const signedIn = r.p.connect(KEY)
    mock.open()
    assert.deepEqual((await signedIn).ok, true)
    await until(() => (done && r.p.view().confirmed === mock.actions) || !r.p.playing)
    // the last messages may still be on their way
    for (let i = 0; i < 20; i++) await new Promise((x) => setImmediate(x))
    assert.equal(r.p.playing, true, 'connection ' + seed + ': ' + r.p.view().text)
    r.p.disconnect()
    assert.equal(r.p.view().status, 'off')
    compare({ mock, truths, asked: solver.asked, p: r.p, history: r.history }); mocks.push(mock)
  }
  const sizes = [2, 3, 4, 5, 6, 7, 8].map((n) => total(mocks.map((m) => m.sizes), n))
  assert.equal(total(mocks, 'hands'), 2400)
  assert.ok(sizes.every((n) => n > 50), 'hands with 2 to 8 players: ' + sizes)
  assert.ok(total(mocks, 'actions') > 2000 && total(mocks, 'sidePots') > 50 && total(mocks, 'allIns') > 200, JSON.stringify({ actions: total(mocks, 'actions'), sidePots: total(mocks, 'sidePots'), allIns: total(mocks, 'allIns') }))
  assert.ok(total(mocks, 'shoves') > 50 && total(mocks, 'shoved') > 15, 'the all-in as an offer of its own: ' + total(mocks, 'shoves') + ' times offered, ' + total(mocks, 'shoved') + ' times played')
})

/** The real WebSocket class of Node, but every connection to Open Poker goes to the test server. Only a test can do this. */
const local = (port, seen = []) => class extends globalThis.WebSocket { constructor(address, options) { seen.push(address); super('ws://127.0.0.1:' + port + new URL(address).pathname, options) } }

async function overNetwork({ solver, hands, seed, asked }) {
  const history = new FakeHistory(), truths = [], seen = []
  let mock, done = false
  const server = await serve((peer) => {
    mock = new MockOpenPoker({ seed, hands, send: (text) => peer.send(text, text.length % 3 + 1), onTurn: ({ truth, hand }) => truths.push({ truth, hand, dealer: mock.t.dealer }), onDone: () => { done = true } })
    peer.on('text', (text) => mock.receive(text)); peer.on('closed', (why) => { mock.closed = why }); peer.ping()
    mock.open()
  }, (request) => request.headers.authorization === 'Bearer ' + KEY ? 0 : 401)
  try {
    const p = new OpenPoker({ solver, history, WebSocketClass: local(server.port, seen) })
    const answer = await p.connect(KEY)
    assert.deepEqual(answer.ok, true, answer.text)
    await until(() => done || !p.playing, 100000)
    await until(() => p.view().confirmed === mock.actions || !p.playing)
    assert.equal(p.playing, true, p.view().text)
    p.disconnect()
    await until(() => mock.closed)
    assert.equal(mock.closed.code, 1005)             // a proper goodbye without a special reason
    assert.deepEqual([seen, server.requests.length, server.requests[0].url], [['wss://openpoker.ai/ws'], 1, '/ws'])
    compare({ mock, truths, asked: asked(), p, history })
    return { mock, history, view: p.view() }
  } finally { await server.close() }
}

test('300 hands over a real local WebSocket', async () => {
  const solver = new FakeSolver(), { mock } = await overNetwork({ solver, hands: 300, seed: 4711, asked: () => solver.asked })
  assert.ok(mock.actions > 250 && mock.sidePots > 5, JSON.stringify({ actions: mock.actions, sidePots: mock.sidePots }))
})

const inputs = process.env.EMW_INPUTS
test('80 hands over a real local WebSocket with the real solver 5.39', { skip: inputs ? false : 'EMW_INPUTS is not set' }, async () => {
  const solver = new Solver({ exe: path.join(inputs, 'linux/mwcli'), sha256: require('../../tools/inputs.json').linux['solver/mwcli'].sha256, slots: 1 })
  assert.equal((await solver.verify()).ok, true); assert.equal((await solver.selfTest()).ok, true)
  const asked = [], decide = solver.decide
  solver.decide = function (q) { asked.push(q.wire); return decide.call(this, q) }
  const { mock, history, view } = await overNetwork({ solver, hands: 80, seed: 99, asked: () => asked })
  assert.ok(mock.actions > 60 && mock.sizes[2] && mock.sizes[8], JSON.stringify(mock.sizes))
  assert.deepEqual([view.table.stats.late, view.table.stats.refused, view.table.stats.retries], [0, 0, 0])
  assert.ok(history.decisions.every((d) => d.solverMs > 0 && d.ms < 1500 && (d.exact || d.samples >= 16384)))
})
