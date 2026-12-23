'use strict'
// Every message of the platform one by one: right, missing, damaged, late, twice, in the wrong order, contradictory.
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { OpenPoker } = require('../../app/service/platforms/openpoker.js')
const { Session } = require('../../app/service/session.js')
const { KEY, say, answer, rig, settle, parse, FakeSolver, FakeHistory, until } = require('./helpers.js')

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
  const { time, session, choices, close, samples, ...d } = r.history.decisions[0]
  assert.ok(Math.abs(time - Date.now()) < 5000 && /^[0-9a-f-]{36}$/.test(session) && samples === (close ? 32768 : 16384) && choices.length > 1 && choices.every((x) => Object.keys(x).join() === 'type,amount,value'))
  assert.deepEqual(d, { source: 'openpoker', table: null, hand: 1, id: 1, street: 'preflop', seat: 3, position: 'UTG', type: 'raise', amount: 60, paid: 60, allIn: false, cards: [51, 46], board: [], pot: 30, bb: 20, exact: false, utility: 'chips', value: 10, solverMs: 41.5, ms: 80, waitMs: 3 })
  // the dashboard shows the same decision, values in big blinds, and exactly one of the choices as the chosen one
  const { value, utility, ...record } = r.history.decisions[0], shown = clone(v.table.decision), best = shown.choices.filter((x) => x.chosen)
  assert.deepEqual(shown, { ...Object.fromEntries(Object.entries(record).filter(([k]) => !['time', 'source', 'session', 'table', 'hand', 'pot'].includes(k))), evUnit: 'bb', ev: value / 20, choices: choices.map((x) => ({ type: x.type, amount: x.amount, ev: x.value / 20, chosen: x.type === 'raise' && x.amount === 60 })) })
  assert.deepEqual([best.length, best[0].ev, shown.choices.length > 3], [1, 0.5, true])
  r.socket.say(say.flop(), say.flopTurn()); await settle()
  assert.deepEqual([r.socket.actions[1].action, 'amount' in r.socket.actions[1], r.socket.actions[1].turn_token], ['check', false, 'token-2'])
  assert.notEqual(r.socket.actions[1].client_action_id, first.client_action_id)
  r.socket.say(say.ack(r.socket.actions[1]), say.result())
  v = r.p.view()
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
  s.start({ speed: 'max', seed: 5 })
  await until(() => s.view().tables.some(complete) && history.hands.length)
  const theirs = s.view().tables.find(complete)
  s.emergency('test')
  const r = await raised(); r.socket.say(say.ack(r.socket.actions[0]), { ...say.flop(), actor_seat: 1 }, say.result()); const ours = r.p.view().table; r.p.disconnect()
  const kind = (x) => Array.isArray(x) ? 'list' : typeof x, fields = (x) => Object.keys(x).sort().map((k) => k + ': ' + (['held', 'tournament', 'last', 'position'].includes(k) ? 'something or null' : kind(x[k])))
  const parts = (t) => ({ table: fields(t), seat: fields(t.seats[0]), decision: fields(t.decision), choice: fields(t.decision.choices[0]), action: fields(t.actions[0]).filter((x) => !x.startsWith('ms')), result: fields(t.result), winner: fields(t.result.winners[0]).filter((x) => !x.startsWith('hand')), stats: fields(t.stats) })
  assert.deepEqual(parts(ours), parts(theirs))
  assert.deepEqual(ours.seats.map((x) => x.seat), [0, 1, 2, 3, 4, 5]); assert.deepEqual([ours.held, ours.tournament], [null, null])
  for (const list of ['decisions', 'hands']) assert.deepEqual(fields(r.history[list][0]).filter((x) => !x.startsWith('table')), fields(history[list][0]).filter((x) => !x.startsWith('table')), list)
  assert.deepEqual(fields(r.history.hands[0].players[0]), fields(history.hands[0].players[0]).filter((x) => !x.startsWith('stack')), 'the chips after the hand come only with the next picture')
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
  const short = (chips, valid, act = ['raise', 35]) => seated({ behave: () => ({ reply: answer(...act) }) }).then(async (r) => {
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
  for (const [valid, minimum] of [[[], 0], [[{ action: 'raise', min: 40, max: 35 }], 0]]) { const r = await short(35, valid, ['call']); assert.equal(r.socket.actions[0].action, 'call'); assert.equal(parse(r.solver.asked[0]).minimum, minimum); r.p.disconnect() }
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

test('an answer that comes one millisecond too late is not used, a second try is', async (t) => {
  const c = clock(t), r = await asked({ now: c.now, behave: (q, n) => ({ reply: answer('raise', n === 1 ? 100 : 60), then: () => c.skip(n === 1 ? 1501 : 1500) }) })
  await settle()
  assert.deepEqual([r.socket.actions.length, r.socket.actions[0].amount, r.p.view().table.stats.late, r.p.view().table.decision.ms], [1, 60, 1, 1500])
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
  const bad = {
    'the program crashed': { error: 'crash' }, 'another question': { reply: (g) => ({ ...g, id: g.id + 1 }) }, 'another solver': { reply: (g) => ({ ...g, build: 'x' }) }, 'nothing': { reply: () => null },
    'too few hands behind it': { reply: (g) => ({ ...g, samples: 100 }) }, 'an action that was not offered': { reply: (g) => answer('check')(g) }, 'more than we have': { reply: (g) => answer('raise', 2001)(g) }, 'below the minimum': { reply: (g) => answer('raise', 39)(g) },
    'not the best of its own list': { reply: (g) => ({ ...answer('call')(g), type: 'fold' }) }, 'text instead of a number': { reply: (g) => ({ ...g, se: 'x' }) },
  }
  for (const [name, b] of Object.entries(bad)) {
    const r = await asked({ behave: () => b }); await settle(12)
    ended(r, /no usable answer three times in a row/, { name }); assert.equal(r.solver.asked.length, 3, name); assert.equal(r.p.view().table.stats.refused, 3)
    const q = await asked({ behave: (_, n) => n < 3 ? b : { reply: answer('call') } }); await settle(12)
    assert.deepEqual([q.socket.actions.length, q.p.playing, q.p.view().table.stats.retries], [1, true, 2], name); q.p.disconnect()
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
    'waiting for the second try': () => asked({ behave: (q, n) => n === 1 ? { error: 'crash' } : { wait: 5 } }), 'sent, not accepted': () => raised(), 'accepted': async () => { const r = await raised(); r.socket.say(say.ack(r.socket.actions[0])); return r },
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
  /** Plays a hand with one failed calculation and two actions, and stops at change number k. */
  const run = async (k) => {
    let changes = 0, sent = 0
    const behave = (q, n) => n === 1 ? { error: 'crash' } : { reply: q.board.length ? answer('check') : answer('raise', 60) }
    const r = rig({ behave, onChange: (v, p) => { if (++changes === k) { p.emergency(); sent = r.socket ? r.socket.sent.length : 0 } } })
    r.p.connect(KEY)
    for (const m of [say.connected(), say.joined(), say.start(), { ...say.state(), actor_seat: 3 }, say.state(), say.turn(), 'accept', say.flop(), say.flopTurn(), 'accept', say.result()]) {
      if (m === 'accept') { await settle(); for (const a of r.socket.actions) r.socket.say(say.ack(a)) } else r.socket.say(m)
      await settle(2)
    }
    return { r, changes, sent }
  }
  const whole = await run(0)
  assert.deepEqual([whole.r.p.playing, whole.r.p.view().confirmed, whole.r.p.view().hands], [true, 2, 1]); assert.ok(whole.changes >= 12, whole.changes + ' changes')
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
  assert.deepEqual([...new Set(used)].sort(), ["'../../engine/position-map.js'", "'../decision.js'", "'../errors.js'", "'../session.js'", "'./bot-table.js'", "'./real-money.js'", "'node:crypto'", "'node:events'"])
  assert.deepEqual([...code.matchAll(/\w+:\/\/[^\s'"`]+/g)].map((m) => m[0]), [ADDRESS])
  assert.deepEqual([...code.matchAll(/process\.\w+(\.\w+)?/g)].map((m) => m[0]), ['process.env.NODE_TLS_REJECT_UNAUTHORIZED'])
  assert.doesNotMatch(code, /console\.|\bimport\(|\beval\(|new Function|globalThis\.(?!WebSocket)|fetch\(/)
})

test('it always says that nobody has checked it with the live service', async () => {
  const r = rig(); assert.deepEqual(r.p.view(), { id: 'openpoker', name: 'Open Poker', verified: false, status: 'off', text: 'Not connected', hands: 0, decisions: 0, confirmed: 0, table: null })
  const q = await raised(); assert.equal(q.p.view().verified, false); q.p.disconnect()
  assert.ok(q.changes.every((v) => v.verified === false && ['off', 'connecting', 'signed-in', 'waiting', 'playing', 'error'].includes(v.status) && JSON.stringify(v).length < 10000))
})
