'use strict'
// The real WebSocket class of Node against a server on this computer: what goes wrong in networks.
const { test } = require('node:test'), assert = require('node:assert/strict')
const { OpenPoker } = require('../../app/service/platforms/openpoker.js')
const { serve } = require('./ws-server.js')
const { KEY, say, answer, FakeSolver, FakeHistory, until } = require('./helpers.js')

const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), text = JSON.stringify
/** A connector whose fixed address leads to the test server. */
function client(port, behave = () => ({ reply: answer('call') })) {
  class Local extends globalThis.WebSocket { constructor(address, options) { super('ws://127.0.0.1:' + port + new URL(address).pathname, options) } }
  const solver = new FakeSolver(behave), history = new FakeHistory()
  return { solver, history, p: new OpenPoker({ solver, history, WebSocketClass: Local }) }
}
/** Server and client; the server sends the hand up to our turn. body(o) gets { p, solver, history, peer, got (messages from us) }. */
async function meet(body, { behave, turn = true, setup = () => {} } = {}) {
  const got = []
  let peer = null, gone
  const server = await serve((x) => { peer = x; setup(x); x.on('text', (m) => got.push(JSON.parse(m))); x.on('closed', (why) => { gone = why }); x.send(text(say.connected())) }), c = client(server.port, behave)
  try {
    assert.equal((await c.p.connect(KEY)).ok, true)
    await until(() => got.length === 1)
    for (const m of [say.joined(), say.start(), say.state(), ...(turn ? [say.turn()] : [])]) peer.send(text(m))
    await until(() => c.p.view().table)
    await body({ ...c, peer, got, server, gone: () => gone })
  } finally { c.p.emergency(); await server.close() }
}
const actions = (got) => got.filter((m) => m.type === 'action')

test('no server, a refusal, a redirect: a sentence for the user, and the key goes nowhere else', async () => {
  for (const status of [401, 403, 302, 500]) for (const how of ['test', 'connect']) {
    const server = await serve(() => assert.fail('nobody may come in'), () => status), { p, history } = client(server.port), a = await p[how](KEY)
    assert.equal(a.ok, false); assert.match(a.text, /^Open Poker did not accept the connection\. Check the bot key and the internet connection, then try again\.$/)
    assert.deepEqual([server.requests.length, server.requests[0].url, p.view().status, p.playing, history.events.length], [1, '/ws', 'error', false, 1]); await server.close()
  }
  const server = await serve(() => {}); await server.close()
  const { p } = client(server.port), a = await p.connect(KEY); assert.match(a.text, /did not accept the connection/); assert.equal(p.view().status, 'error')
})

test('the line is cut while the solver calculates: no action, no new connection', () => meet(async ({ p, peer, got, server }) => {
  await until(() => p.view().table && p.view().table.status === 'thinking'); peer.cut()
  await until(() => !p.playing); await sleep(60)
  assert.match(p.view().text, /The connection to Open Poker ended\. Look at your seat/); assert.deepEqual([actions(got).length, server.requests.length], [0, 1])
}, { behave: () => ({ wait: 40 }) }))

test('the line is cut after the action: the user hears that it is open', () => meet(async ({ p, peer, got }) => {
  await until(() => actions(got).length === 1); peer.cut(); await until(() => !p.playing)
  assert.match(p.view().text, /connection to Open Poker ended\. The last action was not confirmed, check it on the platform before connecting again\.$/); assert.equal(p.view().status, 'error')
}))

test('the platform says goodbye with a reason', () => meet(async ({ p, peer }) => {
  peer.close(4000, 'You are connected in another window'); await until(() => !p.playing); assert.match(p.view().text, /ended\. It says: "You are connected in another window"\. Look at your seat/)
}, { turn: false }))

test('emergency stop while the solver calculates: the server gets a goodbye and nothing else', () => meet(async ({ p, got, gone, solver }) => {
  await until(() => solver.open.size === 1); p.emergency(); assert.equal(solver.open.size, 0)
  await until(() => gone()); await sleep(60); assert.deepEqual([actions(got).length, got.length], [0, 1]); assert.equal(p.view().status, 'off')
}, { behave: () => ({ wait: 30 }) }))

test('emergency stop although the server does not react any more', () => meet(async ({ p, peer, got, gone }) => {
  p.emergency(); assert.deepEqual([p.playing, p.view().status], [false, 'off'])
  await until(() => gone()); peer.send(text({ ...say.turn(), turn_token: 'token-9' })); await sleep(60); assert.equal(actions(got).length, 0)
}, { turn: false, setup: (peer) => { peer.deaf = true } }))

test('messages in pieces, with greetings in between, and special characters', () => meet(async ({ p, peer, got }) => {
  peer.ping(); peer.send(text({ type: 'chat', text: 'Gru\u00dfe \u2660\u2665 \ud83c\udccf'.repeat(20) }), 7); peer.send(text(say.turn()), 9)
  await until(() => actions(got).length === 1); peer.send(text(say.ack(actions(got)[0])), 3); await until(() => p.view().confirmed === 1); assert.equal(p.playing, true)
}, { turn: false }))

test('binary data and far too long messages end the connection', async () => {
  for (const send of [(peer) => peer.binary('{"type":"your_turn"}'), (peer) => peer.send(text({ type: 'chat', text: 'x'.repeat(400000) }))]) await meet(async ({ p, peer }) => { send(peer); await until(() => !p.playing); assert.match(p.view().text, /sent a message this program cannot read/) }, { turn: false })
})

test('the same connector can be used again after every kind of end', async () => {
  const peers = [], server = await serve((x) => { peers.push(x); x.send(text(say.connected())) }), { p } = client(server.port)
  try {
    for (let i = 0; i < 6; i++) {
      if (i % 3 === 0) assert.equal((await p.test(KEY)).ok, true)
      assert.equal((await p.connect(KEY)).ok, true); assert.equal(p.playing, true)
      if (i % 2) p.disconnect(); else { peers.at(-1).cut(); await until(() => !p.playing) }
    }
    assert.equal(server.requests.length, 8)
  } finally { await server.close() }
})
