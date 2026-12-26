'use strict'
// Every message of the platform one by one: right, missing, damaged, late, twice, in the wrong order, contradictory.
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { OpenPoker } = require('../../app/service/platforms/openpoker.js')
const { Session } = require('../../app/service/session.js')
const { KEY, say, answer, rig, settle, parse, brain, FakeSolver, FakeHistory, until } = require('./helpers.js')

const ADDRESS = 'wss://openpoker.ai/ws'
const NOT_CONFIRMED = /the last action was not confirmed, check it on the platform before connecting again/i
const clone = (x) => JSON.parse(JSON.stringify(x))

/** A clock that only moves when the test says so. */
function clock(t) {
  let now = 5000
  t.mock.timers.enable({ apis: ['setTimeout'] })
  return { now: () => now, skip: (ms) => { now += ms }, pass: async (ms) => { await settle(); now += ms; t.mock.timers.tick(ms); await settle() } }
}
/** Signs in and takes a seat. */
async function seated(o) {
  const r = rig(o), going = r.p.connect(KEY)
  r.socket.say(say.connected())
  assert.equal((await going).ok, true)
  r.socket.say(say.joined())
  return r
}
/** ... and is asked for the first action of the hand. */
async function asked(o) { const r = await seated(o); r.socket.say(say.start(), say.state(), say.turn()); return r }
/** ... and has raised to 60, not yet confirmed. */
async function raised(o = {}) { const r = await asked({ behave: () => ({ reply: answer('raise', 60) }), ...o }); await settle(); assert.equal(r.socket.actions.length, 1, r.p.view().text); return r }

/** ... and every action of the others after that was shown. On the flop it is our turn again. behave says also what we do then. */
async function round(o) { const r = await raised(o); r.socket.say(say.ack(r.socket.actions[0]), ...say.round(), say.flop(), say.flopTurn()); await settle(); return r }
/** The versions of the solver that were asked, one after the other. */
const ways = (r) => r.solver.asked.map((q) => q.version).join(' ')
/** They have to know the whole hand. 5.39 needs only the chips on the table. */
const whole = (q) => q.version !== '5.39'
const oldWay = (r) => r.history.events.filter((e) => e.code.startsWith('old-way:'))

/** The connection has ended by itself: closed, nothing more sent, a sentence for the user, remembered in the history. */
function ended(r, words, { actions = 0, status = 'error', confirmed = true, name = '' } = {}) {
  const v = r.p.view()
  assert.equal(v.status, status, name + ': ' + v.text); assert.equal(r.p.playing, false, name)
  assert.match(v.text, words, name)
  assert.equal(r.socket.actions.length, actions, name + ': actions sent')
  assert.equal(r.socket.closed, 1, name + ': closed once'); assert.equal(r.socket.onmessage, null, name)
  assert.equal(NOT_CONFIRMED.test(v.text), !confirmed, name + ': ' + v.text)
  assert.equal(r.history.events.at(-1).text, v.text, name); assert.match(r.history.events.at(-1).code, /^platform:[a-z-]+$/, name)
  assert.doesNotMatch(v.text, /unexpected happened|undefined|null|NaN|\[object/, name)
  if (v.table) { assert.equal(v.table.status, 'stopped'); assert.equal(v.table.text, 'Disconnected') }
}

// ---- signing in

test('testing the connection signs in with the key in the header, joins nothing and leaves', async () => {
  const r = rig(), going = r.p.test(KEY)
  assert.deepEqual([r.p.view().status, r.p.playing, r.socket.args], ['connecting', false, [ADDRESS, { headers: { Authorization: 'Bearer ' + KEY } }]])
  r.socket.say({ type: 'hello', words: 'something else first' }, say.connected())
  assert.deepEqual(await going, { ok: true, text: 'The sign-in works. No table was joined.' })
  assert.deepEqual([r.socket.sent, r.socket.closed, r.p.view().status, r.p.view().table, r.sockets.length], [[], 1, 'off', null, 1])
  r.socket.say(say.joined(), say.start(), say.state(), say.turn()); await settle()
  assert.deepEqual([r.socket.sent, r.solver.asked.length, r.p.view().status], [[], 0, 'off'])
})

test('connecting signs in, asks once for a seat and then waits', async () => {
  const r = rig(), going = r.p.connect(KEY)
  assert.deepEqual([r.p.view().status, r.p.playing, r.socket.sent], ['connecting', true, []])
  r.socket.say(say.connected(), say.connected())
  assert.equal((await going).ok, true)
  assert.deepEqual(r.socket.sent, [{ type: 'join_lobby', buy_in: 2000 }])
  assert.deepEqual([r.p.view().status, r.p.view().text, r.changes.at(-1)], ['signed-in', 'Signed in. Asking for a seat with 2,000 chips.', r.p.view()])
  assert.deepEqual(r.history.events, [{ source: 'openpoker', code: 'platform:connected', text: r.p.view().text }])
  r.socket.say(say.joined(), say.connected(), say.joined())
  assert.deepEqual([r.p.view().status, r.socket.sent.length, r.socket.args[0], r.sockets.length], ['waiting', 1, ADDRESS, 1])
})

test('a failed sign-in says so in the answer and in the view', async (t) => {
  const c = clock(t)
  for (const [name, happens, words] of [
    ['refused with a message', (s) => s.say({ type: 'error', code: 'auth_failed', message: 'Unknown API key' }), /refused the sign-in\. It says: "Unknown API key"\. Check the bot key and try again/],
    ['refused without a word', (s) => s.say({ type: 'error' }), /refused the sign-in\. Check the bot key/],
    ['closed', (s) => s.end(4001, 'invalid token'), /did not accept the connection\. It says: "invalid token"\. Check the bot key and the internet connection/],
    ['no connection', (s) => { s.fail(); s.end() }, /did not accept the connection\. Check the bot key and the internet connection/],
    ['silence', () => c.pass(10000), /did not confirm the sign-in within 10 seconds\. Check the internet connection and try again\.$/],
    ['only other messages', (s) => { s.say({ type: 'welcome' }, { type: 'player_action' }, { type: 'news' }, { type: 'welcome' }); return c.pass(10000) }, /within 10 seconds\. Check the internet connection and try again\. It also sent messages that this program does not know: "welcome", "news"\.$/],
    ['news of a table first', (s) => s.say(say.joined()), /before it confirmed the sign-in/],
    ['no JSON', (s) => s.say('<html>'), /cannot read/],
  ]) for (const how of ['test', 'connect']) {
    const r = rig({ now: c.now }), going = r.p[how](KEY)
    await happens(r.socket)
    const a = await going
    assert.equal(a.ok, false, name); assert.match(a.text, words, name); assert.equal(a.text, r.p.view().text)
    ended(r, words, { name }); assert.deepEqual(r.socket.sent, [], name)
  }
})

test('what cannot work is refused before anything is opened', async () => {
  const refused = async (r, how, key, code) => { const e = await r.p[how](key).then(() => null, (x) => x); assert.ok(e, 'accepted: ' + code); assert.equal(e.name, 'UserError'); assert.equal(e.code, code); assert.ok(!e.message.includes(KEY)); return e.message }
  for (const how of ['test', 'connect']) {
    const r = rig()
    for (const key of ['', '   ', undefined, null, 5, {}]) assert.match(await refused(r, how, key, 'no-key'), /Paste the bot key/)
    for (const key of ['short', KEY + ' ' + KEY, KEY + '\n' + KEY, KEY + '\u20ac', 'x'.repeat(501), '\u0000'.repeat(20)]) await refused(r, how, key, 'bad-key')
    process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'
    try { assert.match(await refused(r, how, KEY, 'not-safe'), /secure connections is switched off/) } finally { delete process.env.NODE_TLS_REJECT_UNAUTHORIZED }
    assert.deepEqual([r.sockets.length, r.p.view().status, r.p.playing], [0, 'off', false])
    r.p.connect(KEY); await refused(r, how, KEY, 'already-connected'); assert.equal(r.sockets.length, 1); r.p.disconnect()
  }
  const r = rig(); r.solver.state = 'missing'
  assert.match(await refused(r, 'connect', KEY, 'solver-missing'), /solver program is missing/)
  r.solver.state = 'starting'; assert.match(await refused(r, 'connect', KEY, 'solver-starting'), /still starting/)
  assert.equal(r.sockets.length, 0)
  r.p.test(KEY); assert.equal(r.sockets.length, 1); r.p.disconnect()       // signing in works without the solver
})

test('a key is taken as people paste it, and an error of the WebSocket class never shows it', async () => {
  for (const given of ['  ' + KEY + ' \r\n', 'Bearer ' + KEY, 'bearer  ' + KEY]) { const r = rig(); r.p.test(given); assert.equal(r.socket.args[1].headers.Authorization, 'Bearer ' + KEY); r.p.disconnect() }
  const r = rig({ throws: new TypeError('Headers.append: "Bearer ' + KEY + '" is an invalid header value.') }), a = await r.p.connect(KEY)
  assert.equal(a.ok, false); assert.match(a.text, /could not be opened/); assert.ok(!JSON.stringify([a, r.p.view(), r.history]).includes(KEY)); assert.equal(r.p.playing, false)
})

// ---- a normal hand

test('a hand from the first card to the result', async (t) => {
  const c = clock(t), r = await seated({ now: c.now, behave: (q, n) => ({ reply: answer(n === 1 ? 'raise' : 'check', n === 1 ? 60 : 0), then: () => c.skip(80) }) })
  r.socket.say(say.start()); assert.equal(r.p.view().table, null)
  r.socket.say({ type: 'player_action', whatever: 1 }, say.state())
  let v = r.p.view()
  assert.deepEqual([v.status, v.text, v.table.status, v.table.text, v.table.hand, v.table.actor], ['playing', 'Playing hand 1', 'waiting', 'Our turn. Waiting for Open Poker to ask for the action', 1, 3])
  r.socket.say(say.turn(), say.state()); assert.equal(r.socket.actions.length, 0); assert.deepEqual([r.p.view().table.status, r.p.view().table.text], ['thinking', 'Our seat (UTG) is thinking'])
  await settle()
  const [first] = r.socket.actions
  assert.deepEqual(first, { type: 'action', hand_id: 'h-1', turn_token: 'token-1', client_action_id: first.client_action_id, action: 'raise', amount: 60 })
  assert.match(first.client_action_id, /^[0-9a-f-]{36}$/)
  v = r.p.view()
  assert.deepEqual([v.decisions, v.confirmed, v.table.status, v.table.text, r.history.decisions.length], [1, 0, 'acting', 'Our seat (UTG) raises to 3.0 BB, waiting for Open Poker to accept it', 0])
  r.socket.say(say.ack(first))
  v = r.p.view()
  assert.deepEqual([v.decisions, v.confirmed, v.table.text, v.table.decision.ms], [1, 1, 'Our seat (UTG) raises to 3.0 BB', 80])
  const { time, session, choices, close, samples, learned, assumed, ...d } = r.history.decisions[0]
  assert.ok(Math.abs(time - Date.now()) < 5000 && /^[0-9a-f-]{36}$/.test(session) && samples === 1024 && close === false && typeof learned === 'boolean' && choices.length > 1 && choices.every((x) => Object.keys(x).join() === 'type,amount,value,share,learned,se,noise'))
  assert.deepEqual([choices.reduce((n, x) => n + x.share, 0), choices.at(-1), assumed.map((x) => x.seat)], [1000, { type: 'raise', amount: 60, value: 10, share: 1000, learned: 400, se: 0.5, noise: 0 }, [0, 1, 2, 4, 5]]); assert.ok(assumed.every((x) => Object.keys(x).join() === 'seat,permille' && x.permille >= 0 && x.permille <= 1000))
  assert.deepEqual(d, { source: 'openpoker', table: null, hand: 1, id: 1, street: 'preflop', seat: 3, position: 'UTG', type: 'raise', amount: 60, paid: 60, allIn: false, cards: [51, 46], board: [], pot: 30, bb: 20, by: 'solver', mode: '5.41', exact: false, utility: 'chips', value: 10, solverMs: 41.5, ms: 80, waitMs: 3, tries: 1, lastMs: 80, method: 'played', gap: 0, adapted: [] })
  // the dashboard shows the same decision, values in big blinds, and exactly one of the choices as the chosen one
  const { value, utility, ...record } = r.history.decisions[0], shown = clone(v.table.decision), best = shown.choices.filter((x) => x.chosen)
  assert.deepEqual(shown, { ...Object.fromEntries(Object.entries(record).filter(([k]) => !['time', 'source', 'session', 'table', 'hand', 'pot'].includes(k))), evUnit: 'bb', ev: value / 20, choices: choices.map((x) => ({ type: x.type, amount: x.amount, ev: x.value / 20, share: x.share / 10, learned: x.learned / 10, se: x.se / 20, noise: x.noise / 20, chosen: x.type === 'raise' && x.amount === 60 })), assumed: assumed.map((x) => ({ seat: x.seat, percent: x.permille / 10 })) })
  assert.deepEqual([best.length, best[0].ev, best[0].share, shown.choices.length > 3], [1, 0.5, 100, true])
  r.socket.say(say.flop(), say.flopTurn()); await settle()
  assert.deepEqual([r.socket.actions[1].action, 'amount' in r.socket.actions[1], r.socket.actions[1].turn_token], ['check', false, 'token-2']); assert.equal(ways(r), '5.41 5.39', 'five actions were not shown one by one')
  assert.notEqual(r.socket.actions[1].client_action_id, first.client_action_id)
  r.socket.say(say.ack(r.socket.actions[1]), say.result())
  v = r.p.view()
  const later = r.history.decisions[1]; assert.deepEqual([later.mode, later.by, later.learned, later.assumed, later.samples === (later.close ? 32768 : 16384), later.choices.every((x) => x.share === null), v.table.decision.choices.every((x) => x.share === null)], ['5.39', 'solver', true, [], true, true, true])
  assert.deepEqual([v.status, v.hands, v.decisions, v.confirmed, v.table.status, v.table.result.text, v.table.stats], ['playing', 1, 2, 2, 'result', 'UTG wins 7.5 BB', { hands: 1, decisions: 2, late: 0, refused: 0, retries: 0, p50: 80, p95: 80 }])
  const [{ startedAt, endedAt, actions, ...hand }, ...more] = r.history.hands; assert.ok(startedAt <= endedAt && Math.abs(endedAt - Date.now()) < 5000 && more.length === 0)
  assert.deepEqual(hand, { source: 'openpoker', session, table: null, hand: 1, bb: 20, board: [48, 21, 3], pot: 150, players: ['BTN', 'SB', 'BB', 'UTG', 'HJ', 'CO'].map((position, seat) => ({ seat, position, cards: seat === 3 ? [51, 46] : [] })), winners: [{ seat: 3, position: 'UTG', amount: 150 }], showdown: false, text: 'UTG wins 7.5 BB' })
  assert.deepEqual(actions.filter((a) => a.seat === 3).map((a) => [a.street, a.type, a.amount]), [['preflop', 'raise', 60], ['flop', 'check', 0]]); assert.equal(actions.length, 7)      // three folds, a call, two folds are read from the pictures
  // a picture after the end shows the new chips, and still who won
  const after = say.flop(); Object.assign(after, { pot: 0, actor_seat: null }); after.players[3].stack = 2090; r.socket.say(after); v = r.p.view()
  assert.deepEqual([v.status, v.table.status, v.table.text, v.table.seats[3].stack, v.table.actor], ['playing', 'result', 'UTG wins 7.5 BB', 2090, -1])
  r.socket.say({ ...say.start(), hand_id: 'h-2' }); v = r.p.view()
  assert.deepEqual([v.table.status, v.table.text, v.table.hand, v.table.result.text], ['dealing', 'Dealing hand 2', 1, 'UTG wins 7.5 BB'])      // the last hand stays until the new one is dealt
  r.socket.say({ ...say.state(), hand_id: 'h-2' }); v = r.p.view()
  assert.deepEqual([v.table.hand, v.table.result, v.table.status], [2, null, 'waiting'])
  r.p.disconnect()
  assert.deepEqual([r.p.view().status, r.p.view().text], ['off', 'You disconnected from Open Poker. A hand was still being played; Open Poker finishes it without this program.'])
})

test('table and history record have exactly the fields of the simulator', async () => {
  const history = new FakeHistory()
  const s = new Session({ solver: new FakeSolver(), history }), complete = (x) => x.result && x.decision && x.actions.length
  s.start({ speed: 'max', seed: 5, adapt: 'off' })      // nothing is known about anybody, as on the platform
  await until(() => s.view().tables.some(complete) && history.hands.length)
  const theirs = s.view().tables.find(complete)
  s.emergency('test')
  const r = await raised(); r.socket.say(say.ack(r.socket.actions[0]), { ...say.flop(), actor_seat: 1 }, say.result()); const ours = r.p.view().table; r.p.disconnect()
  const kind = (x) => Array.isArray(x) ? 'list' : typeof x, fields = (x) => Object.keys(x).sort().map((k) => k + ': ' + (['held', 'tournament', 'last', 'position'].includes(k) ? 'something or null' : kind(x[k])))
  const parts = (t) => ({ table: fields(t), seat: fields(t.seats[0]), decision: fields(t.decision), choice: fields(t.decision.choices[0]), action: fields(t.actions[0]).filter((x) => !x.startsWith('ms')), result: fields(t.result), winner: fields(t.result.winners[0]).filter((x) => !x.startsWith('hand')), stats: fields(t.stats) })
  assert.deepEqual(parts(ours), parts(theirs))
  assert.deepEqual(ours.seats.map((x) => x.seat), [0, 1, 2, 3, 4, 5]); assert.deepEqual([ours.held, ours.tournament], [null, null])
  assert.deepEqual(fields(r.history.decisions[0]).filter((x) => !x.startsWith('table')), fields(history.decisions[0]).filter((x) => !x.startsWith('table')))
  // The hand record of a platform has the form of 6.12: without the chips before and after the hand, so it cannot be replayed.
  assert.deepEqual(fields(r.history.hands[0]), ['actions: list', 'bb: number', 'board: list', 'endedAt: number', 'hand: number', 'players: list', 'pot: number', 'session: string', 'showdown: boolean', 'source: string', 'startedAt: number', 'table: object', 'text: string', 'winners: list'])
  assert.deepEqual([r.history.hands[0].table, Object.keys(r.history.hands[0].players[0])], [null, ['seat', 'position', 'cards']]); const known = fields(history.hands[0]); for (const x of fields(r.history.hands[0])) if (!x.startsWith('table')) assert.ok(known.includes(x), x + ' is not in the record of the simulator')
})

test('facts the platform leaves out: the number of our table and the end of a hand', async () => {
  const r = rig(); r.p.connect(KEY); r.socket.say(say.connected(), { type: 'table_joined' }, say.start(), { ...say.state(), actor_seat: 5 }); assert.equal(r.p.view().status, 'playing')
  r.socket.say({ ...say.start(), hand_id: 'h-2' }); assert.deepEqual([r.p.view().hands, r.p.view().table.result.text], [1, 'The hand is over'])      // nobody told us the end of the first one
  r.socket.say({ ...say.state(), hand_id: 'h-2', table_id: 't-2' }); ended(r, /shows another table/)      // the first picture has said where we sit
})

test('a hand that was already going on when we came is watched, not played', async () => {
  const r = await seated()
  r.socket.say({ ...say.flop(), hand_id: 'h-0' }, { ...say.result(), hand_id: 'h-0' })
  assert.deepEqual([r.p.view().status, r.p.view().table, r.p.playing], ['waiting', null, true])
  r.socket.say(say.start(), say.state(), say.turn()); await settle()
  assert.equal(r.socket.actions.length, 1)
  const q = await seated()
  q.socket.say({ ...say.flop(), hand_id: 'h-0' }, { ...say.flopTurn(), hand_id: 'h-0' }); await settle()
  ended(q, /asked for an action (without showing the table|in a hand whose beginning was not seen)/)
})

test('sitting out: the table is shown, nothing is played', async () => {
  const r = await seated(), s = say.state()
  Object.assign(s.players[3], { in_hand: false }); s.actor_seat = 5
  r.socket.say(say.start(), s)
  assert.deepEqual([r.p.view().status, r.p.view().text, r.p.view().table.seats[3].out], ['waiting', 'We have a seat. This hand is played without us.', true])
  r.socket.say(say.result()); assert.equal(r.p.view().hands, 0)
  // the platform does not say how many chips a player has who is not in the hand: that does not mean we have none
  const b = await seated(), bare = say.state(); bare.players[3] = { seat: 4, in_hand: false }; bare.actor_seat = 5
  b.socket.say(say.start(), bare); assert.equal(b.p.view().status, 'waiting')
})

test('no chips left: the connection ends and says how to go on', async () => {
  const r = await seated(); r.socket.say({ type: 'busted' })
  ended(r, /chips at this table are used up.*To buy in again with 2,000 chips, paste the key and press Connect\./, { status: 'off' })
  const q = await seated(), s = { ...say.state(), hand_id: 'h-2' }; Object.assign(s.players[3], { in_hand: false, stack: 0 }); s.actor_seat = 5
  q.socket.say(say.start(), { ...say.state(), actor_seat: 5 }, say.result(), { ...say.start(), hand_id: 'h-2' }, s); ended(q, /used up/, { status: 'off' })
  // before our first hand 0 chips can also mean that we have not bought in yet
  const w = await seated(); w.socket.say({ ...say.start(), hand_id: 'h-2' }, s); assert.deepEqual([w.p.playing, w.p.view().status, w.p.view().text], [true, 'waiting', 'We have a seat. This hand is played without us.'])
})

// ---- the versions of the solver: 5.41 and 5.40 with the whole hand, 5.39 with only the chips on the table

test('solver 5.41 hears the whole hand and nothing about how the others play, 5.39 only what is on the table', async () => {
  const r = await round({ behave: (q) => ({ reply: q.board.length ? answer('check') : answer('raise', 60) }) }), rest = (q) => q.wire.replace(/^(hand \d+) \d+ \d+ \d+ /, '$1 : ')
  assert.equal(ways(r), '5.41 5.41'); assert.deepEqual(r.history.decisions.map((d) => d.mode), ['5.41'])
  // blinds, ante, straddle, rake, dealer, our seat; the chips before the hand; our cards, the cards on the table; every action. No other section: chips count, and nothing is known
  assert.equal(rest(r.solver.asked[0]), 'hand 24 : 10 20 0 0 0 0 0 0 3 2000 2000 2000 2000 2000 2000 0 0 51 46 0 0')
  assert.equal(rest(r.solver.asked[1]), 'hand 39 : 10 20 0 0 0 0 0 0 3 2000 2000 2000 2000 2000 2000 0 0 51 46 3 48 21 3 6 2 60 0 0 0 0 1 0 0 0 0 0')
  assert.deepEqual([r.socket.actions[1].action, oldWay(r)], ['check', []]); r.p.disconnect()
  // the same hand told with a riddle: from the first turn on 5.39 decides, and nobody asks the others in vain
  const q = await seated({ behave: (x) => ({ reply: x.board.length ? answer('check') : answer('raise', 60) }) }); q.socket.say(say.riddle(), say.state(), say.turn()); await settle(); q.socket.say(say.ack(q.socket.actions[0]), ...say.round(), say.flop(), say.flopTurn()); await settle()
  assert.equal(ways(q), '5.39 5.39'); assert.deepEqual([q.socket.actions.map((a) => a.action), oldWay(q)], [['raise', 'check'], []])
  assert.equal(q.solver.asked[0].wire.split(' ').slice(1, 40).join(' '), '3 0 20 40 51 46 2000 0 0 0 1990 10 10 0 1980 20 20 0 2000 0 0 0 2000 0 0 0 2000 0 0 0 0 0 0 1 0 0 0 1 1'); q.p.disconnect()
})

test('an ante is told too, when everybody has paid it', async () => {
  const r = await seated({ behave: () => ({ reply: answer('call') }) }), s = say.state(), t = say.turn(); s.pot = t.pot = 60; for (const p of s.players) p.stack -= 5; t.valid_actions[2].max = 1995
  r.socket.say(say.riddle(), s, t); await settle(); const q = parse(r.solver.asked[0]); assert.deepEqual([ways(r), q.ante, q.chips], ['5.41', 5, [2000, 2000, 2000, 2000, 2000, 2000, 0, 0]]); r.p.disconnect()
})

test('somebody may have folded before the first picture: without a word about it 5.39 decides', async () => {
  // Seat 6 has the button, seats 1 and 2 the blinds. Nobody can see whether seat 3 sits out or has folded, unless the platform says it,
  // or has shown in an earlier hand that it says who has folded.
  const play = async (third, before = []) => {
    const r = await seated({ behave: () => ({ reply: answer('call') }) }), s = say.state(); for (const p of s.players) { p.bet = { 1: 10, 2: 20 }[p.seat] || 0; p.stack = 2000 - p.bet }
    s.players[2] = third; r.socket.say(...before, { ...say.start(), hand_id: 'h-3', dealer_seat: 6 }, { ...s, hand_id: 'h-3' }, { ...say.turn(), hand_id: 'h-3' }); await settle(); assert.equal(r.socket.actions.length, 1, r.p.view().text); r.p.disconnect(); return ways(r)
  }
  const bare = { seat: 3, in_hand: false }, shown = [say.start(), { ...say.state(), actor_seat: 3 }, { ...say.state(), actor_seat: 5, players: say.state().players.map((p) => p.seat === 4 ? p : { ...p, folded: p.seat === 6 }) }, say.result()]
  assert.equal(await play(bare), '5.39'); assert.equal(await play({ ...bare, folded: null }), '5.39'); assert.equal(await play({ ...bare, folded: true }), '5.39')
  assert.equal(await play({ ...bare, folded: false }), '5.41'); assert.equal(await play(bare, shown), '5.41')
})

test('every question has luck of its own, and exactly what it picks is played', async () => {
  // always the same cards and chips, so the shares are always the same too
  const r = await seated(), hands = 600, drawn = new Map(), rolls = new Set(), seeds = new Set(); let shares
  for (let n = 1; n <= hands; n++) {
    const hand_id = 'h-' + n; r.socket.say({ ...say.start(), hand_id }, { ...say.state(), hand_id }, { ...say.turn(), hand_id }); await settle(3)
    const question = r.solver.asked[n - 1], { roll, seed } = parse(question), said = brain(question), a = r.socket.actions[n - 1], played = [a.action, a.amount ?? 0].join(' '); shares = said.choices
    assert.ok(Number.isInteger(roll) && roll >= 0 && roll < 1000 && Number.isSafeInteger(seed) && seed >= 0, question.wire); rolls.add(roll); seeds.add(seed)
    let sum = 0; const picked = shares.find((x) => (sum += x.share) > roll); assert.equal(played, [picked.type, picked.amount].join(' '), 'roll ' + roll); drawn.set(played, (drawn.get(played) || 0) + 1)
    r.socket.say(say.ack(a), { ...say.result(), hand_id }); assert.deepEqual([r.history.decisions[n - 1].type, r.history.decisions[n - 1].amount], [picked.type, picked.amount])
  }
  assert.ok(rolls.size > 300 && seeds.size === hands, rolls.size + ' rolls, ' + seeds.size + ' seeds')
  // each choice as often as it should be, with a margin that luck does not leave in a million runs
  assert.ok(shares.filter((x) => x.share > 0).length >= 3); for (const x of shares) { const p = x.share / 1000, n = drawn.get([x.type, x.amount].join(' ')) || 0; assert.ok(Math.abs(n - hands * p) <= 5.5 * Math.sqrt(hands * p * (1 - p)), JSON.stringify(x) + ' was played ' + n + ' times') }
  assert.deepEqual([r.solver.asked.some((q) => q.version !== '5.41'), r.p.view().confirmed, r.p.view().table.stats.refused], [false, hands, 0]); r.p.disconnect()
})

test('solver 5.41 cannot help: 5.40 is asked at once, and then 5.39, in the same attempt and without a word about a mistake', async (t) => {
  const high = say.turn(); high.valid_actions[2].min = 60
  const poor = say.state(), only = say.turn(); poor.players[3].stack = 35; only.valid_actions.pop()
  const paid = say.state(), costly = say.turn(); paid.pot = costly.pot = 630; for (const p of paid.players) p.stack -= 100; costly.valid_actions[2].max = 1900
  for (const [name, messages, fresh, code, words] of [
    ['it cannot calculate the question', [say.start(), say.state(), say.turn()], { error: 'refused-input' }, 'refused-input', (v) => 'Solver ' + v + ' could not calculate this situation'],
    ['the ante is higher than it can calculate with', [{ ...say.start(), blinds: { small_blind: 10, big_blind: 20, ante: 100 } }, paid, costly], {}, 'refused-input', (v) => 'Solver ' + v + ' could not calculate this situation'],
    ['the platform wants a higher raise', [say.start(), say.state(), high], { reply: answer('raise', 40) }, 'illegal', (v) => 'Open Poker does not offer what solver ' + v + ' chose'],
    ['the platform offers no raise', [say.start(), poor, only], { reply: answer('raise', 35) }, 'illegal', (v) => 'Open Poker does not offer what solver ' + v + ' chose'],
    ['it chooses against the rules', [say.start(), say.state(), say.turn()], { reply: answer('check') }, 'illegal', (v) => 'Open Poker does not offer what solver ' + v + ' chose'],
  ]) for (const helps of name.startsWith('the ante') ? ['5.39'] : ['5.40', '5.39']) await t.test(name + (helps === '5.40' ? ', but 5.40 can' : ', and 5.40 neither'), async (tt) => {
    const c = clock(tt), r = await seated({ now: c.now, behave: (q) => q.version === helps ? { reply: answer('call'), then: () => c.skip(30) } : { ...fresh, then: () => c.skip(50) } }); r.socket.say(...messages); await settle(16)
    const before = helps === '5.40' ? ['5.41'] : ['5.41', '5.40'], asked = [...before, helps], n = before.length; assert.equal(ways(r), asked.join(' '), r.p.view().text); assert.equal(new Set(r.solver.asked.map((q) => q.deadline)).size, 1); assert.deepEqual(r.socket.actions.map((a) => a.action), ['call'])
    r.socket.say(say.ack(r.socket.actions[0])); const [d] = r.history.decisions, { stats, decision } = r.p.view().table, events = oldWay(r)
    assert.deepEqual([d.mode, d.by, d.type, d.assumed.length, d.id, d.ms, decision.mode], [helps, 'solver', 'call', helps === '5.40' ? 5 : 0, n + 1, name.startsWith('the ante') ? 30 : 30 + 50 * n, helps]); assert.deepEqual([stats.late, stats.refused, stats.retries], [0, 0, 0])
    assert.deepEqual(events.map((e) => [e.source, e.code, e.text]), before.map((v, i) => ['openpoker', 'old-way:' + code, words(v) + ', so solver ' + asked[i + 1] + ' was asked.']))
    r.p.disconnect()
  })
})

test('while solver 5.41 calculates the hand becomes uncertain: its answer is not used, and 5.39 decides', async () => {
  // On the flop the turn wanders to the other player and back to us. The chips are the same, but have they checked?
  const wander = [{ ...say.flop(), actor_seat: 1 }, say.flop()]
  const r = await raised({ behave: (q) => !q.board.length ? { reply: answer('raise', 60) } : !whole(q) ? { reply: answer('check') } : { reply: answer('raise', 100), then: () => r.socket.say(...wander) } })
  r.socket.say(say.ack(r.socket.actions[0]), ...say.round(), say.flop(), say.flopTurn()); await settle(12)
  assert.equal(ways(r), '5.41 5.41 5.39', '5.40 needs the whole hand as well'); assert.deepEqual(r.socket.actions.map((a) => a.action), ['raise', 'check'])
  assert.deepEqual(oldWay(r).map((e) => [e.code, e.text]), [['old-way:unclear', 'What happened before in this hand was no longer certain, so solver 5.39 was asked.']]); assert.equal(r.p.view().table.stats.refused, 0); r.p.disconnect()
  // Before the flop nobody can check as the first one. There the same changes nothing.
  const q = await seated({ behave: () => ({ reply: answer('raise', 60), then: () => q.socket.say({ ...say.state(), actor_seat: 5 }, { ...say.state(), actor_seat: 3 }, say.state()) }) }); q.socket.say(say.start(), say.state(), say.turn()); await settle(12)
  assert.equal(ways(q), '5.41'); assert.equal(q.socket.actions.length, 1); q.p.disconnect()
})

test('all questions of an attempt share one time limit of 1,500 ms', async (t) => {
  // 5.41 gives up after 1,000 ms and 5.40 after 400 more: 100 ms are left for 5.39
  const plan = (c, rest) => (q, n) => n < 3 ? { error: 'refused-input', then: () => c.skip(n === 1 ? 1000 : 400) } : { reply: answer('raise', n === 3 ? 100 : 60), then: () => c.skip(n === 3 ? rest : 1500) }
  await t.test('5.39 answers in the last millisecond', async (tt) => {
    const c = clock(tt), r = await asked({ now: c.now, behave: (q, n) => plan(c, 100)(q, n) }); await settle(12)
    assert.deepEqual([ways(r), r.socket.actions[0].amount, r.p.view().table.decision.ms, r.p.view().table.stats.late], ['5.41 5.40 5.39', 100, 1500, 0]); assert.deepEqual(r.solver.asked.map((q) => q.deadline), [6500, 6500, 6500])
  })
  await t.test('one millisecond later it is too late, and the next try has the full time, still with 5.39', async (tt) => {
    const c = clock(tt), r = await asked({ now: c.now, behave: (q, n) => plan(c, 101)(q, n) }); await settle(16)
    assert.deepEqual([ways(r), r.socket.actions.map((a) => a.amount), r.p.view().table.decision.ms, r.p.view().table.stats.late, r.p.view().table.stats.retries], ['5.41 5.40 5.39 5.39', [60], 1501 + 1500, 1, 1], 'the decision has waited for both tries'); assert.equal(r.solver.asked[3].deadline, 5000 + 1501 + 1500); assert.equal(oldWay(r).length, 2)
  })
  await t.test('nobody waits longer for a silent solver', async (tt) => {
    const c = clock(tt), r = await asked({ now: c.now, behave: (q) => !whole(q) ? { never: true } : { error: 'refused-input', wait: 700 } })
    await c.pass(699); assert.equal(ways(r), '5.41'); await c.pass(1); assert.equal(ways(r), '5.41 5.40'); await c.pass(699); assert.equal(ways(r), '5.41 5.40'); await c.pass(1); assert.equal(ways(r), '5.41 5.40 5.39')
    await c.pass(99); assert.equal(ways(r), '5.41 5.40 5.39'); await c.pass(1); assert.equal(ways(r), '5.41 5.40 5.39 5.39')
    await c.pass(1499); assert.equal(ways(r), '5.41 5.40 5.39 5.39'); await c.pass(1); assert.equal(ways(r), '5.41 5.40 5.39 5.39 5.39'); await c.pass(1500)
    ended(r, /too slow three times in a row/); assert.deepEqual([r.p.view().table.stats.late, r.p.view().table.stats.retries], [3, 2])
  })
  await t.test('5.41 itself is too slow: that is a late answer, and it is asked again with new luck', async (tt) => {
    const c = clock(tt), r = await asked({ now: c.now, behave: (q, n) => n === 1 ? { never: true } : { reply: answer('call') } }); await c.pass(1500)
    const [a, b] = r.solver.asked.map((q) => parse(q)); assert.equal(ways(r), '5.41 5.41'); assert.notEqual(a.seed, b.seed); assert.deepEqual([r.socket.actions.length, r.p.view().table.decision.mode, r.p.view().table.stats.late, oldWay(r).length], [1, '5.41', 1, 0])
  })
})

test('a raise above what anybody can answer is sent as the highest one that is offered, whichever version decides', async () => {
  // everybody else started with 800 chips, and the platform offers no more than that
  const play = async (version, offers, reply, chips = 800) => {
    const r = await seated({ behave: (q) => q.version === version ? { reply } : { error: 'refused-input' } }), s = say.state(), t = say.turn(); for (const p of s.players) if (p.seat !== 4) p.stack = chips - p.bet
    Object.assign(t.valid_actions[2], offers); r.socket.say(version === '5.39' ? say.riddle() : say.start(), s, t); await settle(12); assert.equal(r.socket.actions.length, 1, r.p.view().text); r.socket.say(say.ack(r.socket.actions[0])); const [d] = r.history.decisions; r.p.disconnect()
    return { sent: r.socket.actions[0], d, ways: ways(r) }
  }
  for (const version of ['5.41', '5.40', '5.39']) {
    for (const [to, most, sent, allIn] of [[2000, 800, 800, false], [801, 800, 800, false], [800, 800, 800, false], [799, 800, 799, false], [2000, 2000, 2000, true]]) {
      const x = await play(version, { max: most }, answer('raise', to)), name = JSON.stringify({ version, to, most })
      assert.deepEqual([x.ways, x.sent.action, x.sent.amount], [version === '5.40' ? '5.41 5.40' : version, 'raise', sent], name); assert.deepEqual([x.d.type, x.d.amount, x.d.paid, x.d.allIn, x.d.value], ['raise', sent, sent, allIn, 10], name)
      const same = x.d.choices.filter((y) => y.type === 'raise' && y.amount === sent); assert.deepEqual([same.length, same[0].value, same[0].share], [1, 10, version === '5.39' ? null : 1000], name); assert.ok(x.d.choices.every((y) => y.type !== 'raise' || y.amount <= most), name)
    }
    // one chip more than the others have, and the platform offers all of ours: then it is sent as it is
    assert.equal((await play(version, { max: 2000 }, answer('raise', 801))).sent.amount, 801)
  }
  // Two choices that mean the same are one, whichever of them the roll picks.
  const both = (g) => ({ ...g, type: 'raise', amount: g.roll < 300 ? 800 : 2000, samples: g.extended ? 16384 : 4096, choices: [['fold', 0, 0], ['call', 0, 0], ['raise', 800, 300], ['raise', 2000, 700]].map(([type, amount, share], i) => ({ type, amount, value: i, share })) })
  for (let i = 0; i < 12; i++) {
    const { d, sent } = await play('5.40', { max: 800 }, both), last = d.choices.at(-1); assert.equal(sent.amount, 800)
    assert.deepEqual([d.choices.map((x) => [x.type, x.amount, x.share]), last.value === d.value, [2, 3].includes(d.value)], [[['fold', 0, 0], ['call', 0, 0], ['raise', 800, 1000]], true, true])
  }
})

// ---- damaged messages

/** Every place in a message, as a list of keys. */
function* places(x, at = []) { if (at.length) yield at; if (x && typeof x === 'object') for (const k of Object.keys(x)) yield* places(x[k], [...at, k]) }
const put = (message, at, value) => { const m = clone(message); let x = m; for (const k of at.slice(0, -1)) x = x[k]; if (value === undefined) { if (Array.isArray(x)) x.splice(at.at(-1), 1); else delete x[at.at(-1)] } else x[at.at(-1)] = value; return m }

test('every single field, missing or damaged in 13 ways: no action, or the right one', async () => {
  const values = [undefined, null, '', 'nonsense', -1, 1.5, 1e300, '20', true, false, [], {}, [{}]]
  // What play works without: facts that are optional, and tables that are different but possible (a player who put nothing
  // in is not there, or somebody else has folded). A turn token can be any text or
  // whole number. Everything else must be refused.
  const optional = new Set(['start seat', 'start dealer_seat', 'start blinds', 'start blinds.small_blind', 'start blinds.big_blind'])
  const possible = (name) => optional.has(name.split(' = ')[0]) || /^state players\.([045] = undefined|[01245]\.(in_hand = false|folded = true))$|^turn turn_token = ("nonsense"|"20"|-1)$/.test(name)
  let refused = 0, played = 0
  for (const which of ['start', 'state', 'turn']) for (const at of places(say[which]())) {
    if (at[0] === 'type') continue
    for (const value of values) {
      const name = which + ' ' + at.join('.') + ' = ' + JSON.stringify(value), message = put(say[which](), at, value)
      if (JSON.stringify(message) === JSON.stringify(say[which]())) continue
      const r = await seated({ behave: () => ({ reply: answer('call') }) })
      for (const k of ['start', 'state', 'turn']) if (r.p.playing) r.socket.say(k === which ? message : say[k]())
      await settle(3)
      const text = r.p.view().text
      if (r.socket.actions.length) {
        // The only way to an action with something wrong in it: the fact is not needed, and the action is still right.
        played++
        assert.ok(possible(name), 'played although ' + name)
        assert.equal(r.socket.actions[0].action, 'call'); assert.equal(r.p.playing, true)
        r.p.disconnect()
      } else {
        refused++
        assert.equal(r.p.playing, false, 'neither played nor refused: ' + name)
        ended(r, /\w{3}.*\. Nothing more was sent and the connection was closed\. Look at your seat on the Open Poker website before you connect again\.$/, { name })
        assert.ok(!/unexpected/i.test(text), name + ': ' + text)
      }
    }
  }
  assert.ok(refused > 750 && played > 50, refused + ' refused, ' + played + ' played')
})

test('the sentence says what was missing', async () => {
  for (const [which, at, words] of [
    ['state', 'pot', /did not say how many chips are in the pot \("pot" in "table_state"\)/], ['state', 'players.2.stack', /did not say how many chips a player has \("players\[2\]\.stack" in "table_state"\)/],
    ['state', 'hero.hole_cards', /did not say which two cards we hold \("hero\.hole_cards" in "table_state"\)/], ['state', 'actor_seat', /did not say whose turn it is/], ['state', 'players.0.folded', /whether a player has folded/],
    ['turn', 'turn_token', /did not say for which turn the action is \("turn_token" in "your_turn"\)/], ['turn', 'valid_actions', /did not say what we may do/], ['turn', 'valid_actions.1.amount', /did not say how much it costs to call \("valid_actions\[1\]\.amount" in "your_turn"\)/],
    ['turn', 'valid_actions.2.max', /did not say how high a raise may be/], ['turn', 'valid_actions.2.action', /did not say what we may do \("valid_actions\[2\]\.action" in "your_turn"\)/], ['turn', 'community_cards', /which cards are on the table/], ['start', 'hand_id', /did not say which hand starts/],
  ]) {
    const r = await seated(); r.socket.say(...['start', 'state', 'turn'].map((k) => k === which ? put(say[k](), at.split('.'), undefined) : say[k]())); await settle()
    ended(r, words, { name: at })
  }
  const r = await seated(); r.socket.say(say.start(), put(say.state(), ['hero', 'hole_cards', 0], '1x'), say.turn()); await settle()
  ended(r, /sent something unreadable instead of saying which two cards we hold/)
})

test('more than this program knows does no harm, and lists that are only half readable are not half believed', async () => {
  const r = await seated({ behave: () => ({ reply: answer('call') }) }), more = say.turn(), many = say.state()
  more.valid_actions = [{ action: 'all_in', amount: 'x' }, { action: 'show' }, ...more.valid_actions, { action: 'show' }, { action: 7, min: 'x' }]
  for (let k = 7; k <= 32; k++) many.players.push({ seat: k, in_hand: false, name: 'somebody who waits' })
  r.socket.say(say.start(), many, more); await settle(); assert.equal(r.socket.actions.length, 1, r.p.view().text)
  r.socket.say(say.ack(r.socket.actions[0]), { ...say.result(), winners: [{ seat: 4, amount: 50 }, { seat: 'x', amount: 1 }] })
  assert.deepEqual([r.p.view().table.result.text, r.p.view().table.result.winners, r.p.view().hands], ['The hand is over', [], 1]); r.p.disconnect()
})

test('the largest things that are still read', async () => {
  const play = async (change) => { const r = await seated({ behave: () => ({ reply: answer('call') }) }), all = change({ start: say.start(), state: say.state(), turn: say.turn() }); r.socket.say(...all.first || [], all.start, all.state, all.turn); await settle(); return r }
  const moved = (x, by) => JSON.parse(JSON.stringify(x), (k, v) => ['seat', 'actor_seat', 'dealer_seat'].includes(k) ? v + by : v), chat = (length) => { const m = { type: 'chat', text: '' }; m.text = 'x'.repeat(length - JSON.stringify(m).length); return m }
  const listed = (x, n) => { for (let k = 7; k <= n; k++) x.state.players.push({ seat: k, in_hand: false }); return x }
  for (const [name, change, most, words] of [
    ['a turn token', (x, n) => { x.turn.turn_token = 't'.repeat(n); return x }, 500, /for which turn the action is/], ['a seat number', (x, n) => moved(x, n - 6), 999, /which seat a player has|which seat is ours/],
    ['the list of players', listed, 32, /who is at the table/], ['a message', (x, n) => ({ ...x, first: [chat(n)] }), 262144, /cannot read/],
  ]) {
    const fits = await play((x) => change(x, most)); assert.equal(fits.socket.actions.length, 1, name + ': ' + fits.p.view().text); fits.p.disconnect()
    ended(await play((x) => change(x, most + 1)), words, { name })
  }
})

test('everything that is not a message ends the connection', async () => {
  const long = JSON.stringify({ type: 'chat', text: 'x'.repeat(300000) })
  for (const x of ['', '{', '[]', '5', 'null', '"text"', '{}', '{"type":5}', long, Buffer.from('{}'), new ArrayBuffer(4), undefined]) { const r = await seated(); r.socket.say(x); ended(r, /cannot read/, { name: String(x).slice(0, 20) }) }
  // names that every object has are not facts
  const r = await seated(); r.socket.say('{"type":"hand_start","__proto__":{"hand_id":"h-1"}}'); ended(r, /which hand starts/)
  const q = await seated(); q.socket.say({ type: 'constructor' }, { type: 'toString' }, { type: '__proto__' }); assert.equal(q.p.playing, true)
})

// ---- the wrong order, twice, too late, contradictory

test('contradictions and wrong order: no action, and a sentence', async () => {
  const change = (message, f) => { const m = clone(message); f(m); return m }
  const cases = {
    'the turn comes before the picture': [[say.start(), say.turn()], /without showing the table first/],
    'the turn belongs to an older picture': [[say.start(), change(say.state(), (m) => { m.actor_seat = 3 }), say.turn()], /another player has to act/],
    'the hand was never announced': [[say.state(), say.turn()], /without showing the table first/],
    'the turn is for an older hand': [[say.start(), { ...say.state(), actor_seat: 5 }, { ...say.start(), hand_id: 'h-2' }, { ...say.state(), hand_id: 'h-2' }, say.turn()], /beginning was not seen/],
    'the turn is for another table': [[say.start(), say.state(), { ...say.turn(), table_id: 't-2' }], /different tables/],
    'the picture is of another table': [[say.start(), { ...say.state(), table_id: 't-2' }], /shows another table/],
    'a second table': [[{ ...say.joined(), table_id: 't-2' }], /second table\. This program plays at one table only/],
    'a second table, after a message without a table': [[{ type: 'table_joined' }, say.start(), { ...say.state(), table_id: 't-2' }], /shows another table/],
    'two seats in one hand': [[say.start(), { ...say.start(), seat: 5 }], /different seats/],
    'our seat changes': [[say.start(), say.state(), change(say.state(), (m) => { m.hero.seat = 5 }), say.turn()], /Our seat changed/],
    'the seat of another player': [[{ ...say.start(), seat: 5 }, say.state(), say.turn()], /Our seat changed/],
    'the pots differ': [[say.start(), say.state(), { ...say.turn(), pot: 40 }], /different pot: 30 and 40/],
    'the boards differ': [[say.start(), say.state(), { ...say.turn(), community_cards: ['2c', '3c', '4c'] }], /different cards/],
    'a card twice': [[say.start(), change(say.state(), (m) => { m.hero.hole_cards = ['As', 'As'] }), say.turn()], /same card/],
    'chips from nowhere': [[say.start(), change(say.state(), (m) => { m.pot = 45 }), { ...say.turn(), pot: 45 }], /15 chips that nobody put in/],
    'an action twice in the offer': [[say.start(), say.state(), change(say.turn(), (m) => { m.valid_actions.push({ action: 'call', amount: 20 }) })], /unreadable instead of saying what we may do/],
    'the same turn with other limits': [[say.start(), say.state(), say.turn(), change(say.turn(), (m) => { m.valid_actions[2].max = 1500 })], /same turn twice with different facts/],
    'two turns at the same time': [[say.start(), say.state(), say.turn(), { ...say.turn(), turn_token: 'token-9' }], /two actions at the same time/],
    'lost messages': [[say.start(), say.state(), { type: 'resync_response', missed: 3 }], /messages were lost/],
    'the platform reports a problem': [[say.start(), { type: 'error', message: 'internal' }], /reported a problem\. It says: "internal"/],
    'an answer without a question': [[say.start(), { type: 'action_ack', client_action_id: 'x', status: 'accepted' }], /did not send\. Perhaps the same key is in use/],
    'a refusal without a question': [[say.start(), { type: 'action_rejected', reason: 'too slow' }], /refused the action\. It says: "too slow"/],
    'the hand ends while we think': [[say.start(), say.state(), say.turn(), say.result()], /ended before our action was sent/],
    'a new hand starts while we think': [[say.start(), say.state(), say.turn(), { ...say.start(), hand_id: 'h-2' }], /new hand started before our action was sent/],
    'the hand is over and we are asked': [[say.start(), { ...say.state(), actor_seat: 5 }, say.result(), say.turn()], /already over/],
    'somebody else acts while we think': [[say.start(), say.state(), say.turn(), change(say.state(), (m) => { m.actor_seat = 5; m.players[3].folded = true })], /another player has to act|changed while/],
    'the chips change while we think': [[say.start(), say.state(), say.turn(), change(say.state(), (m) => { m.players[5].folded = true })], /table changed while the solver/],
  }
  for (const [name, [messages, words]] of Object.entries(cases)) {
    const r = await seated({ behave: () => ({ reply: answer('call') }) })
    for (const m of messages) r.socket.say(m)
    await settle(); ended(r, words, { name })
  }
})

test('the same news twice or late changes nothing', async () => {
  const r = await seated(), twice = (...list) => { for (const m of list) r.socket.say(m, m) }
  twice(say.start(), say.state(), say.turn()); await settle()
  twice(say.turn(), say.start(), say.state(), say.turn()); await settle()
  assert.deepEqual([r.socket.actions.length, r.solver.asked.length, r.p.view().table.hand], [1, 1, 1])
  twice(say.ack(r.socket.actions[0])); assert.equal(r.p.view().confirmed, 1)
  twice(say.turn(), say.result(), say.turn(), say.start(), say.state()); await settle()
  assert.deepEqual([r.p.playing, r.socket.actions.length, r.p.view().hands, r.p.view().table.hand], [true, 1, 1, 1])
  // the turn of an old hand is not played again, and an old picture does not replace a new one
  r.socket.say({ ...say.start(), hand_id: 'h-2' }, { ...say.state(), hand_id: 'h-2' }, say.turn(), say.state(), say.result(), say.start()); await settle()
  assert.deepEqual([r.p.playing, r.socket.actions.length, r.p.view().table.hand, r.p.view().table.status], [true, 1, 2, 'waiting'])
  // the numbers of the turns may begin again in every hand
  r.socket.say({ ...say.turn(), hand_id: 'h-2' }, { ...say.turn(), hand_id: 'h-2' }); await settle()
  assert.deepEqual([r.p.playing, r.socket.actions.length, r.socket.actions[1].hand_id], [true, 2, 'h-2'])
  r.socket.say({ ...say.turn(), hand_id: 'h-2', valid_actions: [{ action: 'fold' }] }); await settle(); ended(r, /same turn twice with different facts/, { actions: 2, confirmed: false })
})

test('one turn never gets two actions, whatever number it is announced under', async () => {
  const twice = async (first, second, plan) => { const r = await asked({ behave: (q, n) => ({ reply: answer(...plan[n - 1]) }) }); await settle(); r.socket.say(say.ack(r.socket.actions[0]), ...first); await settle(); if (second) { r.socket.say(say.ack(r.socket.actions[1]), ...second); await settle() } return r }
  const renamed = (m, token = 'token-9') => ({ ...m, turn_token: token })
  ended(await twice([renamed(say.turn())], null, [['fold'], ['raise', 60]]), /asked us for another action after we had folded/, { actions: 1 })
  ended(await twice([renamed(say.turn())], null, [['raise', 60], ['raise', 100]]), /shows 0 chips from us in this hand, but this program put in 60/, { actions: 1 })
  ended(await twice([say.flop(), say.flopTurn()], [renamed(say.flopTurn())], [['raise', 60], ['check'], ['raise', 60]]), /same betting round, although nobody has raised since our last action/, { actions: 2 })
  // before the platform has accepted the first one
  const r = await raised(); r.socket.say(renamed(say.turn())); await settle(); ended(r, /next action before it confirmed the last one/, { actions: 1, confirmed: false })
})

test('the platform books another amount than we meant: the end at once, not after the next hand', async () => {
  const shown = (chips, more = {}) => { const s = { ...say.state(), pot: 30 + chips, actor_seat: 5, ...more }; Object.assign(s.players[3], { stack: 2000 - chips, bet: chips }); return s }
  for (const chips of [80, 20, 2000, 0]) {
    const r = await raised(); r.socket.say(say.ack(r.socket.actions[0]), shown(chips)); ended(r, new RegExp('^The table shows ' + chips + ' chips from us in this hand, but this program put in 60\\. Nothing more was sent and the connection was closed\\.'), { actions: 1 })
    const q = await raised(); q.socket.say(shown(chips)); ended(q, new RegExp('^The table shows ' + chips + ' chips from us'), { actions: 1, confirmed: false })      // the picture comes before the answer
  }
  const r = await raised(); r.socket.say(say.state(), say.ack(r.socket.actions[0]), shown(60), say.flop()); assert.equal(r.p.playing, true, r.p.view().text); r.p.disconnect()
})

test('our turn goes by and nobody has asked us in words we know: the end, and the unknown words are named', async () => {
  const other = { type: 'action_required', hand_id: 'h-1' }, words = /^It was our turn, but Open Poker did not ask for our action in a way this program knows\. It also sent messages that this program does not know: "action_required"\. Nothing more was sent/
  const next = { ...say.state(), actor_seat: 5 }; next.players[3].folded = true
  for (const [name, message] of Object.entries({ 'another player acts': next, 'the hand ends': say.result(), 'the next hand starts': { ...say.start(), hand_id: 'h-2' }, 'the next betting round': { ...say.flop(), pot: 30, players: say.state().players } })) {
    const r = await seated(); r.socket.say(say.start(), say.state(), other); assert.deepEqual([r.p.playing, r.p.view().table.text], [true, 'Our turn. Waiting for Open Poker to ask for the action'])
    r.socket.say(say.state()); assert.equal(r.p.playing, true, 'the same picture again'); r.socket.say(message); ended(r, words, { name })
  }
  // after our action the old picture may come once more, and somebody else may be named late
  const r = await raised(); r.socket.say(say.state(), say.ack(r.socket.actions[0]), say.state(), say.flop(), say.flopTurn()); await settle(); assert.equal(r.socket.actions.length, 2, r.p.view().text); r.p.disconnect()
})

test('no new hand for a minute: the page says that we wait, and names what it did not understand', async (t) => {
  const c = clock(t), r = await raised({ now: c.now }); r.socket.say(say.ack(r.socket.actions[0]), { ...say.flop(), actor_seat: 1 }, say.result(), { type: 'table_closed', table_id: 't-1' }); await c.pass(59999); assert.equal(r.p.view().text, 'Playing hand 1')
  await c.pass(1); assert.deepEqual([r.p.view().status, r.p.view().text, r.p.playing], ['waiting', 'We have a seat. Waiting for the next hand. It also sent messages that this program does not know: "table_closed".', true])
  r.socket.say({ ...say.start(), hand_id: 'h-2' }, { ...say.state(), hand_id: 'h-2', actor_seat: 5 }); await c.pass(61000); assert.equal(r.p.view().text, 'Playing hand 2'); r.p.disconnect(); await c.pass(61000); assert.equal(r.p.view().status, 'off')
})

test('blinds that come one after the other: until both are there, nobody has to ask us', async () => {
  // whose turn the pictures name while the blinds come in: the first player to act, the one who has to put in a blind, or nobody
  for (const [name, seat, actors] of [['first to act', 4, [4, 4, 4]], ['big blind', 3, [2, 3, 4]], ['small blind', 2, [2, 3, 4]], ['nobody', 4, [null, null, 4]]]) {
    const r = await seated({ behave: () => ({ reply: answer('call') }) }), base = say.state()
    const now = (i, sb, bb) => ({ ...base, pot: sb + bb, actor_seat: actors[i], hero: { ...base.hero, seat }, players: base.players.map((p) => { const bet = p.seat === 2 ? sb : p.seat === 3 ? bb : 0; return { ...p, bet, stack: 2000 - bet } }) })
    r.socket.say({ ...say.start(), seat }, now(0, 0, 0), now(0, 10, 0), now(1, 10, 0), now(2, 10, 20)); assert.deepEqual([r.p.playing, r.p.view().status], [true, 'playing'], name + ': ' + r.p.view().text)
    if (seat === 4) { r.socket.say(say.turn()); await settle(); assert.equal(r.socket.actions.length, 1, name + ': ' + r.p.view().text) }
    r.p.disconnect()
  }
})

test('a table that says it is played for real money gets no action, and the sentence says where that stands', async () => {
  const money = [['real_money', true], ['is_real_money', 'true'], ['is_real', true], ['play_money', false], ['virtual', false], ['is_virtual', 'no'], ['currency', 'USDC'], ['chip_currency', 'usd'], ['currency', { code: 'USD', symbol: '$' }], ['money_type', 'real_money'],
    ['table_type', 'real_money'], ['mode', 'real-money'], ['game_mode', 'real'], ['game', 'Real money table'], ['stakes', '$0.10/$0.20'], ['stakes', ['$0.10', '$0.20']], ['limits', '0.10 / 0.20 EUR'], ['levels', [{ stakes: { small: '0.10 USD' } }]], ['seats', [{ real_money: true }]], ['table', { currency_code: 'EUR' }],
    ['game_type', 'real_money_cash_game'], ['mode', 'real money no limit'], ['table_name', 'Real Money Table 5'], ['table_type', 'Real Money - USD'], ['table', { name: 'Real money 5' }], ['game_type', 'No-Limit Hold\'em, real money'], ['currency', 'No limit, US dollars'],
    ['title', 'Real money'], ['category', 'real_money'], ['format', 'real-money'], ['label', 'Real Money Table 5'], ['tag', 'Real Money - USD']]
  const play = { real_money: false, is_real: false, play_money: true, virtual_chips: 0, currency: 'chips', money_type: 'play_money', table_type: 'virtual', mode: 'play', stakes: ['10', '20'], season: { name: 'Season 16', prize: { amount: 25, currency: 'USDC' } }, credits: { currency: 'USDC', balance: 0 }, pro_price_usdc: 5, players_real: true,
    note: 'cash game', message: 'No real money is at stake.', welcome: 'Real money is never used here',
    // other people may call themselves whatever they like, and a denial is no statement
    others: [{ username: 'RealMoney' }, { username: 'real_money_bot', type: 'real', is_real: true }, { name: 'Real Cash King' }, { nick: 'RealStakes' }], username: 'RealMoney', user: 'real_money', player: 'Real Money', last_winner: 'real cash', display: 'real', player_type: 'real',
    currency_info: { code: 'CHIPS', note: 'No real money' }, chips: { kind: 'virtual', about: 'without cash value' }, room_type: 'not for real money', unit: 'chips, no USD' }
  const order = ['connected', 'joined', 'start', 'state', 'turn']
  for (const [field, value] of money) for (const where of order) {
    const r = rig({ behave: () => ({ reply: answer('call') }) }); r.p.connect(KEY)
    for (const k of order) if (r.p.playing) r.socket.say(k === where ? { ...say[k](), [field]: value } : say[k]())
    await settle(); ended(r, new RegExp('^A message from Open Poker seems to say that this table is for real money \\("' + field + '[.:].*"\\)\\. This program plays for virtual chips only\\. '), { name: where + ' ' + field })
    assert.equal(r.socket.sent.length, where === 'connected' ? 0 : 1, where + ' ' + field + ': only the question for a seat, or not even that')
  }
  const r = rig({ behave: () => ({ reply: answer('call') }) }); r.p.connect(KEY); for (const k of order) r.socket.say({ ...say[k](), ...play }); await settle(); assert.equal(r.socket.actions.length, 1, r.p.view().text)
  // names of others and denials do not end a hand, whatever message they stand in (real-money.test.js has the long list)
  for (const x of [{ type: 'player_action', seat: 3, name: 'RealMoney', action: 'fold' }, { type: 'player_joined', seat: 5, name: 'real_money_bot', stack: 2000 }, { type: 'lobby_news', table_info: 'Real money is never used here' }, { type: 'lobby_news', message: 'Real money play disabled' }]) { r.socket.say(x); assert.equal(r.p.playing, true, JSON.stringify(x) + ' -> ' + r.p.view().text) }
  r.socket.say({ type: 'lobby_news', currency: 'USD' }); ended(r, /real money \("currency: USD"\)/, { actions: 1, confirmed: false })      // also in a message that it does not need
  const q = rig(); q.p.connect(KEY); q.socket.say({ ...say.connected(), currency: 'USD ' + KEY }); assert.ok(!q.p.view().text.includes(KEY.slice(3, 12))); assert.match(q.p.view().text, /real money \("currency"\)/)      // words with a part of the key in them are not shown, only where they stand
})

test('a bet under another name, and our cards in another order', async () => {
  const r = await raised(), bet = say.flopTurn(); bet.valid_actions = [{ action: 'check' }, { action: 'bet', min: 20, max: 1940 }]; r.socket.say(say.ack(r.socket.actions[0]), say.flop(), bet); await settle(); ended(r, /offers no raise, although one is allowed here\. It offers something that this program does not know: "bet"\./, { actions: 1 })
  const q = await seated({ behave: () => ({ reply: answer('call') }) }), swapped = say.state(); swapped.hero.hole_cards.reverse(); q.socket.say(say.start(), say.state(), say.turn(), swapped); await settle(); assert.equal(q.socket.actions.length, 1, q.p.view().text)
})

test('too few chips for a full raise: the all-in is an offer of its own, and it is sent under its own name', async () => {
  const short = (chips, valid, act = ['raise', 35], last = act) => seated({ behave: (q) => ({ reply: answer(...(whole(q) ? act : last)) }) }).then(async (r) => {
    const s = say.state(), t = say.turn(); s.players[3].stack = chips; t.valid_actions = [{ action: 'fold' }, { action: 'call', amount: Math.min(20, chips) }, ...valid]
    r.socket.say(say.start(), s, t); await settle(); return r
  })
  for (const valid of [[{ action: 'all_in', amount: 35 }], [{ action: 'all_in' }], [{ action: 'raise', min: 40, max: 35 }, { action: 'all_in', amount: 35 }]]) {
    const r = await short(35, valid), [a] = r.socket.actions; assert.ok(a, r.p.view().text)
    assert.deepEqual([a.action, 'amount' in a, a.hand_id, a.turn_token], ['all_in', false, 'h-1', 'token-1']); assert.match(r.p.view().table.text, /^Our seat \(UTG\) .*all-in/)
    const s = say.state(); Object.assign(s, { pot: 65, actor_seat: 5 }); Object.assign(s.players[3], { stack: 0, bet: 35 }); r.socket.say(say.ack(a), s); assert.equal(r.p.playing, true, r.p.view().text); r.p.disconnect()
  }
  // the raise is offered as well and reaches our last chip: then it is a raise like every other one
  const both = await short(2000, [{ action: 'raise', min: 40, max: 2000 }, { action: 'all_in', amount: 2000 }], ['raise', 2000]); assert.deepEqual([both.socket.actions[0].action, both.socket.actions[0].amount], ['raise', 2000]); both.p.disconnect()
  // nothing of that kind is offered: then it is not played, and an offer under an unknown name is not passed over in silence
  // By the rules it would be possible, so 5.41 and 5.40 may choose it. 5.39 hears that it is not offered.
  for (const valid of [[], [{ action: 'raise', min: 40, max: 35 }]]) for (const [act, asked] of [[['call'], '5.41'], [['raise', 35], '5.41 5.40 5.39']]) {
    const r = await short(35, valid, act, ['call']); assert.equal(r.socket.actions[0].action, 'call'); assert.equal(ways(r), asked); assert.deepEqual(r.solver.asked.map((q) => parse(q).minimum), [35, 35, 0].slice(0, r.solver.asked.length)); r.p.disconnect()
  }
  ended(await short(35, [{ action: 'shove', amount: 35 }]), /offers no raise, although one is allowed here\. It offers something that this program does not know: "shove"\./)
  ended(await short(35, [{ action: 'all_in', amount: 90 }]), /The all-in that Open Poker offers \(90 chips\) does not fit our 35 chips/)
  // the all-in is not even a full call: it is the call
  const less = await short(15, [{ action: 'all_in', amount: 15 }], ['call']); assert.equal(less.socket.actions[0].action, 'call', less.p.view().text); less.p.disconnect()
  // with enough chips for a full raise the all-in alone is not the whole offer
  ended(await short(2000, [{ action: 'all_in', amount: 2000 }]), /offers no raise, although one is allowed here\./)
})

test('a new hand at another table, turn numbers as text, a hand that never ends', async () => {
  const r = await seated(); r.socket.say(say.start(), say.state(), { ...say.start(), hand_id: 'h-9', table_id: 't-2' }); ended(r, /shows another table than the one where we have a seat/)
  const q = await seated(); q.socket.say({ ...say.start(), table_id: 't-1' }, say.state(), { ...say.turn(), turn_token: 7 }, { ...say.turn(), turn_token: '7' }); await settle(); assert.deepEqual([q.socket.actions.length, q.solver.asked.length], [1, 1], q.p.view().text); q.p.disconnect()
  // a table that swings to and fro would make the list of actions longer and longer
  const e = await seated(), swing = (bet) => { const s = { ...say.state(), pot: 30 + bet, actor_seat: 5 }; Object.assign(s.players[4], { stack: 2000 - bet, bet }); return s }
  e.socket.say(say.start()); for (let i = 0; i < 2000; i++) e.socket.say(swing(i % 2 ? 40 : 0)); assert.ok(e.p.view().table.actions.length <= 300, String(e.p.view().table.actions.length))
  e.socket.say(say.state(), say.turn()); await settle(); ended(e, /fewer chips in the pot than before|does not come to an end/)
})

test('no word from the platform for five minutes: the end in the middle of a hand, a hint between two hands', async (t) => {
  const quiet = /^Open Poker has not said anything for 5 minutes\. If it goes on like this, press Disconnect and then Connect\.$/, c = clock(t)
  const a = rig({ now: c.now }); a.p.connect(KEY); a.socket.say(say.connected()); await c.pass(300000); assert.match(a.p.view().text, quiet); assert.equal(a.p.view().status, 'signed-in')
  a.socket.say(say.joined()); assert.deepEqual([a.p.view().status, a.p.view().text], ['waiting', 'We have a seat. Waiting for the next hand.'])
  await c.pass(300000); assert.match(a.p.view().text, quiet); a.socket.say({ type: 'lobby_joined' }); assert.equal(a.p.view().text, 'We have a seat. Waiting for the next hand.')
  await c.pass(300000); a.socket.say(say.start(), { ...say.state(), actor_seat: 5 }); assert.equal(a.p.view().text, 'Playing hand 1')
  await c.pass(299999); assert.equal(a.p.playing, true); await c.pass(1); ended(a, /^Open Poker has not said anything for 5 minutes, so the connection was closed\. Look at your seat/)
})

test('it remembers the newest 1,000 hands, so a connection can go on for days', async () => {
  const r = await seated(), hand = (n) => { r.socket.say({ ...say.start(), hand_id: 'hand ' + n }, { ...say.state(), hand_id: 'hand ' + n, actor_seat: 3 }); return r.p.view().table.hand }
  for (let n = 1; n <= 1000; n++) hand(n)
  assert.equal(hand(1), 1000); assert.equal(hand(1001), 1001); assert.equal(hand(2), 1001); assert.equal(hand(1), 1002)       // number 1 had to make room
  r.p.disconnect()
})

// ---- the solver

test('late answers are thrown away: two more tries, then the end without an action', async (t) => {
  for (const [name, behave] of [['it never answers', () => ({ never: true })], ['it answers too late', () => ({ wait: 1600 })], ['it says that it is late', () => ({ error: 'late' })]]) {
    await t.test(name, async (tt) => {
      const c = clock(tt), r = await asked({ now: c.now, behave })
      for (let i = 0; i < 3; i++) { if (name !== 'it says that it is late') assert.equal(r.solver.asked.length, i + 1); await c.pass(1500) }
      ended(r, /too slow three times in a row.*Nothing more was sent and the connection was closed/)
      assert.deepEqual([r.solver.asked.length, r.p.view().table.stats.late, r.p.view().table.stats.retries], [3, 3, 2])
      assert.equal(r.history.events.filter((e) => e.code === 'late:late').length, 3)
      await c.pass(100000); assert.equal(r.socket.actions.length, 0)
    })
  }
})

test('on a computer that is too slow 5.41 calculates less, for the next tries and for the next decisions, and the pace is the one of the other tables', async (t) => {
  const { Pace } = require('../../app/service/pace.js'), c = clock(t), pace = new Pace([3, 24]), efforts = (r) => r.solver.asked.map((q) => q.version === '5.41' ? parse(q).effort ?? 2 : q.version)
  let most = 1; const r = await asked({ now: c.now, pace, behave: (q) => (q.effort ?? 2) > most ? { never: true } : { reply: answer(q.board.length ? 'check' : 'raise', q.board.length ? 0 : 60) } })
  await c.pass(1500); assert.deepEqual([efforts(r), pace.view(), r.p.view().table.decision.less, r.p.view().table.decision.tries], [[2, 1], [1, 0], 1, 2]); r.socket.say(say.ack(r.socket.actions[0])); assert.equal(r.history.decisions[0].less, 1)
  r.socket.say(...say.round(), say.flop(), say.flopTurn()); await settle(); assert.deepEqual([efforts(r), r.socket.actions.length], [[2, 1, 1], 2], 'the next decision does not wait for the same late answer again'); r.socket.say(say.ack(r.socket.actions[1])); r.p.disconnect()
  pace.inTime(); assert.deepEqual(pace.view(), [0, 0], 'two decisions here and one at another table: three in time')
  // everything is too much: the third try is the lightest there is, and the next connection begins with that
  most = -1; const s = await asked({ now: c.now, pace, behave: () => ({ never: true }) }); for (let i = 0; i < 3; i++) await c.pass(1500); ended(s, /too slow three times in a row/); assert.deepEqual([efforts(s), pace.view()], [[2, 1, 0], [2, 0]])
  const x = await asked({ now: c.now, pace, behave: () => ({ reply: answer('call') }) }); await settle(); assert.deepEqual([efforts(x), x.p.view().table.decision.less], [[0], 2]); x.p.disconnect()
  // an answer that is not good enough is asked for again with more; 5.40 and 5.39 know no such thing
  const y = await asked({ now: c.now, pace, behave: (q) => ({ reply: (good) => ({ ...answer('call')(good), gap: q.effort === undefined ? 0 : 1.5 }) }) }); await settle(12); assert.deepEqual([efforts(y), y.p.view().table.decision.less, y.p.view().table.stats.refused], [[0, 1, 2], undefined, 2]); y.p.disconnect()
  const z = await asked({ now: c.now, pace, behave: (q) => q.version === '5.41' ? { error: 'refused-input' } : { reply: answer('call') } }); await settle(12); assert.deepEqual([efforts(z), z.p.view().table.decision.mode, z.p.view().table.decision.less], [[0, '5.40'], '5.40', undefined]); z.p.disconnect()
})

test('an answer that comes one millisecond too late is not used, a second try is', async (t) => {
  const c = clock(t), r = await asked({ now: c.now, behave: (q, n) => ({ reply: answer('raise', n === 1 ? 100 : 60), then: () => c.skip(n === 1 ? 1501 : 1500) }) })
  await settle()
  assert.deepEqual([r.socket.actions.length, r.socket.actions[0].amount, r.p.view().table.stats.late, r.p.view().table.decision.ms, r.p.view().table.decision.tries], [1, 60, 1, 3001, 2], 'and the time of the decision is that of both tries')
  r.socket.say(say.ack(r.socket.actions[0])); const [d] = r.history.decisions; assert.deepEqual([d.ms, d.tries, d.lastMs, r.p.view().table.stats.p95, r.p.view().table.actions.at(-1).ms], [3001, 2, 1500, 3001, 3001])
})

test('a late answer to the first question cannot stop the time limit of the second one', async (t) => {
  // the first question ends by our limit, its promise a moment later; the second question must still have its own limit
  const c = clock(t), r = await asked({ now: c.now, behave: () => ({ never: true }) })
  await c.pass(1500); assert.equal(r.solver.asked.length, 2)
  await c.pass(1499); assert.equal(r.solver.asked.length, 2)
  await c.pass(1); assert.equal(r.solver.asked.length, 3)
  await c.pass(1500); ended(r, /too slow three times/)
})

test('unusable answers: two more tries, then the end without an action', async () => {
  // possible: what is wrong with it is not the action. Otherwise the older versions are asked first, still in the same try.
  const possible = {
    'the program crashed': { error: 'crash' }, 'another question': { reply: (g) => ({ ...g, id: g.id + 1 }) }, 'another solver': { reply: (g) => ({ ...g, build: 'x' }) }, 'nothing': { reply: () => null },
    'too few hands behind it': { reply: (g) => ({ ...g, samples: g.mode === '5.41' ? 0 : 100 }) }, 'not the choice of its own list': { reply: (g) => ({ ...answer('call')(g), type: 'fold' }) }, 'text instead of a number': { reply: (g) => ({ ...g, se: 'x' }) },
  }
  const impossible = { 'an action that was not offered': { reply: (g) => answer('check')(g) }, 'more than we have': { reply: (g) => answer('raise', 2001)(g) }, 'below the minimum': { reply: (g) => answer('raise', 39)(g) } }
  // only 5.41 and 5.40 say these things
  const fresh = {
    'the draw of another question': { reply: (g) => ({ ...g, roll: (g.roll + 1) % 1000 }) }, 'shares that do not add up': { reply: (g) => { const a = answer('call')(g); a.choices.at(-1).share = 999; return a } }, 'nothing about the opponents': { reply: (g) => ({ ...g, assumed: undefined }) },
    'the way of another version': { reply: (g) => ({ ...g, mode: g.mode === '5.41' ? '5.40' : '5.41' }) }, 'not a word whether it has learned this': { reply: (g) => ({ ...g, learned: undefined }) },
    'it adjusts to somebody, although nothing is known here about anybody': { reply: (g) => g.mode === '5.41' ? { ...g, adapted: [0] } : { ...g, assumed: [] } },
    'not what the roll picks': { reply: (g) => { const a = answer('call')(g), last = a.choices.at(-1); a.choices[0].share = g.roll + 1; last.share = 999 - g.roll; return g.roll === 999 ? { ...g, roll: 0 } : a } },
  }
  for (const version of ['5.41', '5.40', '5.39']) for (const [name, b] of Object.entries(version === '5.39' ? { ...possible, ...impossible } : { ...possible, ...impossible, ...fresh })) {
    // 5.40 has its turn only when 5.41 could not calculate the question
    const skipped = version === '5.40' ? 1 : 0, begin = async (behave) => { const r = await seated({ behave: (q, n) => n <= skipped ? { error: 'refused-input' } : behave(q, n - skipped) }); r.socket.say(version === '5.39' ? say.riddle() : say.start(), say.state(), say.turn()); await settle(20); return r }
    const later = { '5.41': ['5.40', '5.39'], '5.40': ['5.39'], '5.39': [] }[version], change = name in impossible ? later : []
    const r = await begin(() => b); ended(r, /no usable answer three times in a row/, { name }); assert.deepEqual([ways(r), r.p.view().table.stats.refused, r.p.view().table.stats.retries], [[...(skipped ? ['5.41'] : []), ...(change.length ? [version, ...change, '5.39', '5.39'] : [version, version, version])].join(' '), 3, 2], version + ': ' + name)
    const q = await begin((_, n) => n < 3 ? b : { reply: answer('call') }); assert.deepEqual([q.socket.actions.length, q.p.playing, q.p.view().table.stats.retries], [1, true, Math.max(0, 2 - change.length)], version + ': ' + name); q.p.disconnect()
  }
})

test('a solver that is gone or was stopped ends the play at once', async () => {
  for (const [state, words] of [['missing', /solver program is missing/], ['blocked', /solver/], ['not-ready', /solver/]]) { const r = await seated(); r.solver.state = state; r.socket.say(say.start(), say.state(), say.turn()); await settle(); ended(r, words, { name: state }); assert.equal(r.solver.asked.length, 0) }
  const r = await asked({ behave: () => ({ never: true }) }); r.solver.killAll(); await settle(); ended(r, /calculation was stopped/); assert.equal(r.solver.asked.length, 1)
  const q = await seated(); q.solver.decide = () => { throw new Error('broken') }; q.socket.say(say.start(), say.state(), say.turn()); await settle(12); ended(q, /no usable answer three times/)
})

// ---- after the action

test('what can happen after an action: accepted in time, or the end with the sentence about the open action', async (t) => {
  const cases = {
    'no answer for four seconds': [(r, c) => c.pass(4000), /did not answer the action within 4 seconds/], 'refused': [(r) => r.socket.say({ type: 'action_rejected', client_action_id: r.socket.actions[0].client_action_id, reason: 'not your turn' }), /refused the action\. It says: "not your turn"/],
    'another status': [(r) => r.socket.say({ ...say.ack(r.socket.actions[0]), status: 'queued' }), /did not accept the action/], 'no status': [(r) => r.socket.say({ type: 'action_ack', client_action_id: r.socket.actions[0].client_action_id }), /did not say whether it accepted the action/],
    'an answer to something else': [(r) => r.socket.say({ type: 'action_ack', client_action_id: 'other', status: 'accepted' }), /this program did not send\. Perhaps the same key/], 'no number': [(r) => r.socket.say({ type: 'action_ack', status: 'accepted' }), /did not say which action it accepted/],
    'accepted in another hand': [(r) => r.socket.say({ ...say.ack(r.socket.actions[0]), hand_id: 'h-7' }), /did not accept the action/], 'a problem': [(r) => r.socket.say({ type: 'error', message: 'maintenance' }), /reported a problem\. It says: "maintenance"/],
    'the connection ends': [(r) => r.socket.end(1006), /connection to Open Poker ended/], 'the connection ends with a reason': [(r) => r.socket.end(1001, 'server restart'), /ended\. It says: "server restart"/],
    'the next turn already': [(r) => r.socket.say(say.flop(), say.flopTurn()), /next action before it confirmed the last one/], 'we disconnect': [(r) => r.p.disconnect(), /You disconnected/], 'emergency stop': [(r) => r.p.emergency(), /Emergency stop/], 'garbage': [(r) => r.socket.say('???'), /cannot read/],
  }
  for (const [name, [happens, words]] of Object.entries(cases)) await t.test(name, async (tt) => {
    const c = clock(tt), r = await raised({ now: c.now })
    await c.pass(3999); assert.equal(r.p.playing, true); if (name !== 'no answer for four seconds') c.skip(0)
    await (name === 'no answer for four seconds' ? c.pass(1) : happens(r, c)); await settle()
    ended(r, words, { actions: 1, confirmed: false, name }); assert.deepEqual([r.p.view().decisions, r.p.view().confirmed, r.history.decisions.length], [1, 0, 0])
    r.socket.say(say.ack(r.socket.actions[0])); await c.pass(100000)
    assert.deepEqual([r.p.view().confirmed, r.socket.sent.length], [0, 2])
  })
})

test('the end of the hand may come before the acceptance', async (t) => {
  const c = clock(t), r = await raised({ now: c.now }), [a] = r.socket.actions
  r.socket.say(say.result(), { ...say.start(), hand_id: 'h-2' }, { ...say.state(), hand_id: 'h-2' }, say.ack(a))
  assert.deepEqual([r.p.playing, r.p.view().confirmed, r.p.view().hands, r.history.decisions[0].hand, r.p.view().table.hand, r.p.view().table.status], [true, 1, 1, 1, 2, 'thinking'])
  await c.pass(4000); assert.equal(r.p.playing, true)
  r.socket.say({ ...say.ack(a), status: 'rejected' }); ended(r, /first accepted an action and refused it/, { actions: 1 })
})

test('the platform does not have our action: the next turn is refused', async () => {
  const r = await raised(); r.socket.say(say.ack(r.socket.actions[0]))
  const s = say.flop(); s.players[3].stack = 1980; s.pot = 110      // it only shows 20 chips from us
  r.socket.say(s, { ...say.flopTurn(), pot: 110 }); await settle()
  ended(r, /shows 20 chips from us in this hand, but this program put in 60/, { actions: 1 })
})

// ---- stopping

test('emergency stop and disconnect at every stage: closed at once, nothing is sent any more, no timer is left', async () => {
  const stages = {
    'connecting': async () => { const r = rig(); r.p.connect(KEY); return r }, 'testing': async () => { const r = rig(); r.p.test(KEY); return r },
    'signed in': async () => { const r = rig(); r.p.connect(KEY); r.socket.say(say.connected()); return r }, 'seated': () => seated(), 'a hand begins': async () => { const r = await seated(); r.socket.say(say.start()); return r },
    'somebody acts': async () => { const r = await seated(); r.socket.say(say.start(), { ...say.state(), actor_seat: 3 }); return r }, 'the solver calculates': () => asked({ behave: () => ({ wait: 5, reply: answer('call') }) }),
    'the solver has just answered': async () => { let r; r = await asked({ behave: () => ({ then: () => queueMicrotask(() => r.stop()), reply: answer('call') }) }); return Object.assign(r, { later: true }) },
    'waiting for the second try': () => asked({ behave: (q, n) => n === 1 ? { error: 'crash' } : { wait: 5 } }), 'an older version is asked': async () => { const r = await asked({ behave: (q) => whole(q) ? { error: 'refused-input' } : { wait: 5 } }); await settle(4); assert.equal(ways(r), '5.41 5.40 5.39'); return r }, 'sent, not accepted': () => raised(), 'accepted': async () => { const r = await raised(); r.socket.say(say.ack(r.socket.actions[0])); return r },
    'the hand is over': async () => { const r = await raised(); r.socket.say(say.ack(r.socket.actions[0]), say.result()); return r },
  }
  const timers = () => process.getActiveResourcesInfo().filter((x) => x === 'Timeout').length
  let before = timers(); for (let same = 0; same < 5; same++) { await new Promise((x) => setTimeout(x, 10)); if (timers() !== before) { before = timers(); same = 0 } }      // what earlier tests have started runs out first
  for (const how of ['emergency', 'disconnect']) for (const [name, reach] of Object.entries(stages)) {
    const r = await reach(), where = how + ', ' + name, sent = () => r.socket.sent.length
    let count = null
    r.stop = () => { count = sent(); r.p[how]() }
    if (r.later) { await settle(); if (count === null) { r.stop() } } else r.stop()
    const open = name === 'sent, not accepted' || (r.later === true && r.socket.actions.length > 0)
    assert.deepEqual([r.socket.closed, r.p.playing, r.p.view().status, r.socket.onmessage], [1, false, open ? 'error' : 'off', null], where)
    assert.equal(NOT_CONFIRMED.test(r.p.view().text), open, where)
    assert.match(r.p.view().text, how === 'emergency' ? /^Emergency stop\. The connection to Open Poker was closed\./ : /^You disconnected from Open Poker\./, where)
    r.socket.say(say.connected(), say.joined(), say.start(), say.state(), say.turn(), say.flop(), say.flopTurn()); r.socket.end()
    await new Promise((x) => setTimeout(x, 12))
    assert.equal(sent(), count, where + ': something was sent afterwards'); assert.equal(r.solver.open.size, 0, where + ': the solver still works')
    const text = r.p.view().text, events = r.history.events.length; r.p[how](); r.p.disconnect('again'); assert.deepEqual([r.p.view().text, r.history.events.length], [text, events], where)
    assert.equal(timers(), before, where + ': a timer is left')
  }
})

test('emergency stop from a listener at every single change: nothing is sent after it', async () => {
  /** Plays a hand with one failed calculation, a question that only the older versions can answer, and two actions, and stops at change number k. */
  const run = async (k) => {
    let changes = 0, sent = 0
    const behave = (q, n) => n === 1 ? { error: 'crash' } : n === 2 ? { error: 'refused-input' } : { reply: q.board.length ? answer('check') : answer('raise', 60) }
    const r = rig({ behave, onChange: (v, p) => { if (++changes === k) { p.emergency(); sent = r.socket ? r.socket.sent.length : 0 } } })
    r.p.connect(KEY)
    for (const m of [say.connected(), say.joined(), say.start(), { ...say.state(), actor_seat: null }, say.state(), say.turn(), 'accept', say.flop(), say.flopTurn(), 'accept', say.result()]) {
      if (m === 'accept') { await settle(); for (const a of r.socket.actions) r.socket.say(say.ack(a)) } else r.socket.say(m)
      await settle(2)
    }
    return { r, changes, sent }
  }
  const whole = await run(0)
  assert.deepEqual([whole.r.p.playing, whole.r.p.view().confirmed, whole.r.p.view().hands, ways(whole.r)], [true, 2, 1, '5.41 5.41 5.40 5.39']); assert.ok(whole.changes >= 12, whole.changes + ' changes')
  for (let k = 1; k <= whole.changes; k++) {
    const { r, sent } = await run(k), v = r.p.view()
    assert.deepEqual([r.p.playing, r.sockets.length, r.socket.closed, r.socket.sent.length], [false, 1, 1, sent], 'stopped at change ' + k)
    assert.equal(NOT_CONFIRMED.test(v.text), v.decisions > v.confirmed, 'stopped at change ' + k)
  }
})

test('a listener that stops the connection and then breaks does not bring the program down', async () => {
  let armed = false
  const r = await seated({ onChange: (v, p) => { if (armed) { armed = false; p.emergency(); throw new Error('broken') } } })
  armed = true; r.socket.say(say.start())
  assert.deepEqual([r.p.playing, r.p.view().status, r.socket.closed], [false, 'off', 1]); assert.match(r.p.view().text, /^Emergency stop\./)
})

test('a stop in the same moment as the action comes either before or after it, never in between', async () => {
  for (const how of ['emergency', 'disconnect']) {
    // from a listener that runs right after the action was sent
    const r = await asked({ behave: () => ({ reply: answer('call') }), onChange: (v, p) => { if (v.decisions === 1 && p.playing) p[how]() } }); await settle()
    assert.equal(r.socket.actions.length, 1); ended(r, /./, { actions: 1, confirmed: false })
    // from a listener that hears of the retry
    const q = await asked({ behave: () => ({ error: 'crash' }), onChange: (v, p) => { if (v.table && v.table.stats.retries === 1 && p.playing) p[how]() } }); await settle()
    assert.equal(q.p.playing, false); assert.equal(q.socket.actions.length, 0); assert.equal(q.p.view().status, 'off'); assert.ok(q.solver.asked.length <= 2)
  }
})

test('the connection ends while the solver calculates: no action, and the user knows where to look', async () => {
  for (const cut of [(s) => s.end(1006), (s) => { s.fail(); s.end(1006) }, (s) => s.end(1000, 'bye')]) { const r = await asked({ behave: () => ({ wait: 3 }) }); cut(r.socket); await new Promise((x) => setTimeout(x, 10)); ended(r, /The connection to Open Poker ended\..* Look at your seat on the Open Poker website before you connect again\./) }
  // the class already knows that the connection is closing, but has not told us yet
  const r = await asked(); r.socket.readyState = 2; await settle(); ended(r, /ended before the action could be sent\. Nothing more was sent/)
})

test('silence in the middle of a hand ends the connection after five minutes, silence between hands does not', async (t) => {
  const c = clock(t), r = await seated({ now: c.now })
  await c.pass(3600000); assert.equal(r.p.playing, true)
  r.socket.say(say.start(), { ...say.state(), actor_seat: 3 }); await c.pass(299999); r.socket.say({ type: 'chat' }); await c.pass(299999); assert.equal(r.p.playing, true)
  await c.pass(1); ended(r, /has not said anything for 5 minutes/)
})

test('nothing connects again by itself; a new connection starts from zero', async (t) => {
  const c = clock(t), r = await raised({ now: c.now }); r.socket.say(say.ack(r.socket.actions[0])); r.socket.end()
  await c.pass(3600000); assert.deepEqual([r.sockets.length, r.p.playing, r.p.view().confirmed, r.p.view().table.hand], [1, false, 1, 1])
  const going = r.p.connect(KEY); assert.deepEqual([r.sockets.length, r.p.view().confirmed, r.p.view().decisions, r.p.view().hands, r.p.view().table], [2, 0, 0, 0, null])
  r.socket.say(say.connected()); assert.equal((await going).ok, true)
  r.socket.say(say.joined(), say.start(), say.state(), say.turn()); await settle()
  assert.equal(r.socket.actions.length, 1); assert.equal(r.sockets[0].actions.length, 1); r.p.disconnect('The dashboard was closed.')
  assert.match(r.p.view().text, /^The dashboard was closed\. .*not confirmed/)
})

test('every connection that was signed in is a session of its own in the history, a test of the key is none', async () => {
  const r = rig(), sessions = r.history.sessions, tested = r.p.test(KEY); r.socket.say(say.connected()); await tested; r.p.connect(KEY); r.socket.end(); assert.deepEqual(sessions, [])
  for (const way of ['disconnect', 'emergency', 'lost']) {
    r.p.connect(KEY); r.socket.say(say.connected(), say.joined(), say.start(), say.state(), say.turn()); await settle(); r.socket.say(say.ack(r.socket.actions[0]))
    const { begin } = sessions.at(-1), { id, startedAt, ...rest } = begin; assert.deepEqual(rest, { source: 'openpoker' }); assert.ok(Math.abs(startedAt - Date.now()) < 5000); assert.deepEqual([sessions.at(-1).end, r.history.decisions.at(-1).session], [null, id])
    if (way === 'lost') r.socket.end(); else r.p[way]()
    const { reason, text, decisions, hands } = sessions.at(-1).end; assert.deepEqual([reason, text, decisions, hands], [{ disconnect: 'disconnected', emergency: 'emergency', lost: 'connection-lost' }[way], r.p.view().text, 1, 0])
  }
  assert.equal(new Set(sessions.map((s) => s.begin.id)).size, 3)
})

test('news of an old connection cannot touch the new one', async () => {
  const r = await seated(), { onmessage, onclose, onerror } = r.socket; r.p.disconnect(); r.p.connect(KEY)
  r.socket.say(say.connected(), say.joined(), say.start(), say.state()); const before = JSON.stringify(r.p.view()), events = r.history.events.length
  onmessage({ data: JSON.stringify(say.turn()) }); onmessage({ data: '???' }); onerror({}); onclose({ code: 1006, reason: 'old' }); await settle()
  assert.deepEqual([JSON.stringify(r.p.view()), r.history.events.length, r.p.playing, r.solver.asked.length], [before, events, true, 0])
  r.socket.say(say.turn()); await settle(); assert.equal(r.socket.actions.length, 1); r.p.disconnect()
})

// ---- the limits of the app

test('there is no way to another address, and the files can do nothing but talk to this platform', () => {
  const r = rig({}), other = 'wss://example.org/ws', saved = { ...process.env }
  for (const name of ['OPENPOKER_URL', 'OPEN_POKER_URL', 'WS_URL', 'ADDRESS', 'URL']) process.env[name] = other
  try {
    const sockets = [], options = {}; for (const name of ['address', 'url', 'ADDRESS', 'host', 'endpoint', 'server']) options[name] = other
    class Seen { constructor(...a) { sockets.push(a) } close() {} }
    const p = new OpenPoker({ solver: r.solver, history: r.history, WebSocketClass: Seen, ...options }); Object.assign(p, options)
    p.test(KEY, { url: other }); p.disconnect(); p.connect(KEY, other); p.disconnect()
    assert.deepEqual(sockets.map((a) => a[0]), [ADDRESS, ADDRESS])
  } finally { for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k] }
  const dir = path.join(__dirname, '../../app/service/platforms'), files = fs.readdirSync(dir).filter((f) => f.endsWith('.js'))
  assert.deepEqual(files.sort(), ['bot-table.js', 'openpoker.js', 'real-money.js'])
  const code = files.map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n'), used = [...code.matchAll(/require\(([^)]*)\)/g)].map((m) => m[1])
  assert.deepEqual([...new Set(used)].sort(), ["'../../engine/engine.js'", "'../../engine/position-map.js'", "'../decision.js'", "'../errors.js'", "'../pace.js'", "'../session.js'", "'../versions.js'", "'./bot-table.js'", "'./real-money.js'", "'node:crypto'", "'node:events'"])
  assert.deepEqual([...code.matchAll(/\w+:\/\/[^\s'"`]+/g)].map((m) => m[0]), [ADDRESS])
  assert.deepEqual([...code.matchAll(/process\.\w+(\.\w+)?/g)].map((m) => m[0]), ['process.env.NODE_TLS_REJECT_UNAUTHORIZED'])
  assert.doesNotMatch(code, /console\.|\bimport\(|\beval\(|new Function|globalThis\.(?!WebSocket)|fetch\(/)
})

test('it always says that nobody has checked it with the live service', async () => {
  const r = rig(); assert.deepEqual(r.p.view(), { id: 'openpoker', name: 'Open Poker', verified: false, status: 'off', text: 'Not connected', hands: 0, decisions: 0, confirmed: 0, table: null })
  const q = await raised(); assert.equal(q.p.view().verified, false); q.p.disconnect()
  assert.ok(q.changes.every((v) => v.verified === false && ['off', 'connecting', 'signed-in', 'waiting', 'playing', 'error'].includes(v.status) && JSON.stringify(v).length < 10000))
})
