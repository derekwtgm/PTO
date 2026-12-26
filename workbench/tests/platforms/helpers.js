'use strict'
const assert = require('node:assert/strict')
const { OpenPoker } = require('../../app/service/platforms/openpoker.js')

const KEY = 'op_live_7Qz4WmKx92LbVtR8sYcD3nJf'          // made up; the tests look for it everywhere
const BUILD = '5405405405405405'                        // made up; that of the real solver is in tools/inputs.json
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; return Math.imul(h, 2246822519) >>> 0 }
const add = (list) => list.reduce((a, b) => a + b, 0)

// ---- the three kinds of questions, read as strictly as the real program does it

const no = (why) => { throw Object.assign(new Error('The solver refused the input: ' + why), { code: 'refused-input' }) }
const numbers = (line) => { const n = line.split(' ').map(Number); if (n.some((x) => !Number.isSafeInteger(x))) no('not a whole number'); return n }
const cardsFit = (hero, board) => [0, 3, 4, 5].includes(board.length) && new Set([...hero, ...board]).size === board.length + 2 && [...hero, ...board].every((c) => c >= 0 && c <= 51)

/** The line for "mwcli --live539": the chips on the table. */
function parse539(line) {
  const n = numbers(line), [id, seat, cards, target, minimum] = n, board = n.slice(7, 7 + cards), hero = n.slice(5, 7), at = 7 + cards, rows = Array.from({ length: 8 }, (_, i) => n.slice(at + 4 * i, at + 4 * i + 4))
  if (n.length !== at + 32 + 1 + 8 + 32) no('length')
  if (id < 1 || seat < 0 || seat > 7 || target < 0 || target > 8e6) no('numbers')
  if (minimum !== 0 && minimum <= target) no('minimum')
  if (!cardsFit(hero, board)) no('cards')
  for (const [stack, bet, total, folded] of rows) if (stack < 0 || stack > 8e6 || bet < 0 || bet > target || total < bet || (folded !== 0 && folded !== 1)) no('a player')
  if (rows.reduce((sum, r) => sum + r[0] + r[2], 0) > 8e6) no('too many chips')
  const [stack, bet, , folded] = rows[seat]
  if (folded || stack <= 0 || rows.filter((r) => !r[3]).length < 2) no('nothing to decide')
  if (minimum && (stack + bet <= target || !rows.some((r, i) => i !== seat && !r[3] && r[0] > 0))) no('nobody can be raised')
  if (n.slice(at + 32, at + 41).join() !== '1,0,0,0,0,0,0,0,0') no('prizes')
  return { version: '5.39', id, seat, target, minimum, hero, board, rows }
}

/**
 * The line for "mwcli --live540": the story of the hand. It is played here by the rules of the table, which are written down once
 * more for this purpose: nothing of the engine or of the connector is used. The result has the same names as that of parse539().
 */
function parse540(line) {
  const n = numbers(line), take = (k) => n.splice(0, k), [id, roll, seed, sb, bb, ante, kind, straddle, rake, cap, dealer, seat] = take(12)
  const chips = take(8), hero = take(2), [cards] = take(1), board = take(cards), prizes = take(8), [also, count] = take(2), all = [0, 1, 2, 3, 4, 5, 6, 7]
  if (!(count >= 0 && count <= 400) || n.length !== 2 * count) no('length')
  if (id < 1 || roll < 0 || roll > 999 || seed < 0 || [dealer, seat].some((x) => x < 0 || x > 7)) no('numbers')
  if (bb < 1 || sb < 0 || sb > bb || ante < 0 || ante > 4 * bb) no('blinds')
  if (!cardsFit(hero, board)) no('cards')
  if (chips.some((x) => x < 0) || add(chips) > 1e9 || chips.filter((x) => x > 0).length < 2 || !chips[dealer]) no('players')
  if ([kind, straddle, rake, cap, also, ...prizes].some((x) => x !== 0)) no('this stand-in knows only hands for chips, without straddle and rake')
  const steps = Array.from({ length: count }, (_, k) => n.slice(2 * k, 2 * k + 2))

  // heard: the bet that a player has answered last in this betting round. due: who still has to act.
  const left = chips.slice(), bet = all.map(() => 0), put = all.map(() => 0), out = chips.map((x) => !x), heard = all.map(() => null)
  const there = () => all.filter((i) => !out[i]), able = () => there().filter((i) => left[i] > 0), next = (from, list) => all.map((k) => (from + 1 + k) % 8).find((i) => list.includes(i))
  const pay = (i, x) => { const y = Math.min(x, left[i]); left[i] -= y; bet[i] += y; put[i] += y }
  for (const i of there()) { pay(i, ante); bet[i] = 0 }
  const small = there().length === 2 ? dealer : next(dealer, there()), big = next(small, there())
  pay(small, sb); pay(big, bb)
  let level = bb, step = bb, round = 0, due = able(), last = big
  const mayRaise = (i) => (heard[i] === null || level - heard[i] >= step) && able().some((j) => j !== i) && left[i] + bet[i] > level
  /** Whose turn it is, or undefined when nobody has anything to decide any more. */
  const turn = () => {
    for (;;) {
      if (there().length < 2) return undefined
      const rich = able()
      due = rich.length < 2 && rich.every((i) => bet[i] >= level) ? [] : due.filter((i) => rich.includes(i))
      if (due.length) return next(last, due)
      if (round++ === 3) return undefined
      level = 0; step = bb; bet.fill(0); heard.fill(null); due = rich.length < 2 ? [] : rich; last = dealer
    }
  }
  let who = turn()
  for (const [what, to] of steps) {
    if (who === undefined) no('an action after the end of the hand')
    const most = left[who] + bet[who], more = to - level
    due = due.filter((i) => i !== who)
    if (what === 0) out[who] = true
    else if (what === 1) pay(who, Math.max(0, level - bet[who]))
    else if (what !== 2 || !mayRaise(who) || more <= 0 || to > most || (more < step && to !== most)) no('an impossible action')
    else {
      pay(who, to - bet[who]); level = to
      const others = able().filter((i) => i !== who)
      if (more >= step) { step = more; due = others } else due = all.filter((i) => due.includes(i) || (others.includes(i) && bet[i] < level))      // too little for a full raise: who has answered already may only call the rest
    }
    heard[who] = level; last = who; who = turn()
  }
  if (who !== seat) no('another player has to act')
  if (board.length !== [0, 3, 4, 5][round]) no('the board does not fit the betting round')
  return { version: '5.40', id, roll, seed, sb, bb, ante, dealer, chips, steps, seat, target: level, minimum: mayRaise(seat) ? Math.min(level + step, left[seat] + bet[seat]) : 0, hero, board, rows: all.map((i) => [left[i], bet[i], put[i], out[i] ? 1 : 0]) }
}

/**
 * The line for "mwcli --live541": sections with a name and the count of their numbers. Here there is the hand: chips count, and nobody knows
 * anything about the other players. Its numbers are those of 5.40 without the prizes and the question about one more bet. After it there can
 * only be how much is calculated, when that is less than usual (2).
 */
function parse541(line) {
  const [, all, less] = /^(.*?)(?: effort 1 ([01]))?$/.exec(line)
  const [name, count, ...rest] = all.split(' '); if (name !== 'hand') no('a section that has no place here: ' + name)
  const n = numbers(rest.join(' ')), at = 23 + n[22]; if (n.length !== Number(count) || !(at >= 23 && at < n.length)) no('length')
  return { ...parse540([...n.slice(0, at), ...new Array(9).fill(0), ...n.slice(at)].join(' ')), version: '5.41', ...(less === undefined ? {} : { effort: Number(less) }) }
}

/** question: { wire, version } as the solver gets it. */
const parse = ({ wire, version }) => ({ '5.41': parse541, '5.40': parse540, '5.39': parse539 })[version](wire)

const STEP = { fold: 0, check: 1, call: 1, raise: 2 }
/** What has happened in a hand, from the dealer on and without the empty seats: which number a seat has does not matter. */
const told = ({ sb, bb, ante, dealer, chips, actions, steps = actions.map((a) => [STEP[a.type], a.amount]) }) => ({ sb, bb, ante, chips: chips.map((_, i) => chips[(dealer + i) % chips.length]).filter((x) => x > 0), steps })

// ---- the answers

/**
 * An answer as the real solver gives it. Everything in it depends only on the situation, except which choice is taken by 5.41 and 5.40: that is up to
 * the roll. In the list of 5.40 there can also be a raise that is more than anybody could answer.
 */
function brain(question) {
  const q = parse(question), [stack, bet] = q.rows[q.seat], call = Math.min(stack, q.target - bet), choices = call > 0 ? [['fold', 0], ['call', 0]] : [['check', 0]]
  const pot = q.rows.reduce((n, r) => n + r[2], 0) + call, most = stack + bet, cap = Math.min(most, Math.max(q.minimum, ...q.rows.filter((r, i) => i !== q.seat && !r[3]).map((r) => r[0] + r[1])))
  const old = q.version === '5.39', newest = q.version === '5.41', h = hash(question.wire.split(' ').slice({ '5.41': 5, '5.40': 3, '5.39': 1 }[q.version]).join(' ')), pick = (k, n) => hash(h + ' ' + k) % n
  const raises = !q.minimum ? [] : [q.minimum, ...{ '5.41': [pot / 5, pot / 3, pot / 2, pot, 1.5 * pot, 2 * pot], '5.40': [pot / 2, pot], '5.39': [pot / 3, pot / 2, pot] }[q.version].map((x) => q.target + Math.floor(x)), cap].map((x) => Math.min(cap, Math.max(q.minimum, x)))
  for (const to of new Set(q.version === '5.40' && raises.length && h % 3 === 0 ? [...raises.slice(0, -1), most] : raises)) choices.push(['raise', to])
  const reply = { build: BUILD, id: q.id, se: 0.5, ms: 41.5, utility: 'chips' }
  if (old) {
    const roll = h % 100, best = choices.length > 2 && roll < 34 ? (call > 0 ? 2 : 1) + (h >>> 8) % (choices.length - (call > 0 ? 2 : 1)) : call > 0 && roll < 48 ? 0 : call > 0 ? 1 : 0
    const exact = q.board.length === 5 && q.rows.filter((r) => !r[3]).length === 2, extended = !exact && h % 7 === 0
    return { ...reply, type: choices[best][0], amount: choices[best][1], samples: exact ? 990 : extended ? 32768 : 16384, continueEV: 1.5, se: exact ? 0 : 0.5, exact, extended, choices: choices.map(([type, amount], i) => ({ type, amount, value: i === best ? 50 : i - 10 })) }
  }
  const weight = choices.map(([type], i) => pick(i, 4) * (type === 'fold' || type === 'raise' ? 1 : 6)), share = weight.map((x) => Math.floor(1000 * x / Math.max(1, add(weight)))), extended = choices.length > 1 && h % 7 === 0
  share[weight.indexOf(Math.max(...weight))] += 1000 - add(share)
  let left = q.roll; const taken = share.findIndex((x) => (left -= x) < 0)
  if (newest) {
    const two = q.rows.filter((r) => !r[3]).length === 2, method = choices.length < 2 ? 'learned' : two && !q.minimum && call > 0 && q.board.length < 5 ? 'exact' : two && q.board.length === 5 ? 'solved' : 'played', played = method === 'played'
    const list = choices.map(([type, amount], i) => ({ type, amount, value: type === 'fold' ? 0 : pick('value' + i, 1000) / 10 - 40, se: played && type !== 'fold' ? 0.5 : 0, share: share[i], learned: type === 'raise' ? pick('learned' + i, 200) : 400 })), top = list.reduce((a, x) => x.value > a.value ? x : a)
    return { ...reply, mode: '5.41', type: choices[taken][0], amount: choices[taken][1], roll: q.roll, method, samples: played ? 1024 * 2 ** (h % 5) : method === 'solved' ? 120 : 0, se: played ? 0.5 : 0, gap: method === 'solved' ? 0.0026 : 0, learned: h % 11 > 0, unknown: 0.125, adapted: [],
      choices: list.map((x) => ({ ...x, noise: played && x !== top ? 0.2 : 0 })), assumed: q.rows.map((r, i) => r[3] || i === q.seat ? -1 : pick('hands' + i, 1001)) }
  }
  return { ...reply, mode: '5.40', type: choices[taken][0], amount: choices[taken][1], roll: q.roll, samples: choices.length < 2 ? 0 : extended ? 16384 : 4096, extended, close: extended && h % 3 > 0, learned: h % 11 > 0,
    choices: choices.map(([type, amount], i) => ({ type, amount, value: type === 'fold' ? 0 : pick('value' + i, 1000) / 10 - 40, share: share[i] })), assumed: q.rows.map((r, i) => r[3] || i === q.seat ? -1 : pick('hands' + i, 1001)) }
}

/** An answer of the solver with exactly this action: the best one for 5.39, and for the others the one that every roll picks. */
const answer = (type, amount = 0) => (good) => {
  if (good.mode === '5.41') {
    const choices = [...good.choices.filter((c) => c.type !== type || c.amount !== amount).map((c, i) => ({ ...c, value: -i, noise: 0.2, share: 0 })), { type, amount, value: 10, se: 0.5, noise: 0, share: 1000, learned: 400 }]
    return { ...good, type, amount, choices, gap: 0, ...(choices.length < 2 ? { method: 'learned', samples: 0 } : { method: 'played', samples: 1024 }) }
  }
  const fresh = good.mode === '5.40', choices = good.choices.filter((c) => c.type !== type || c.amount !== amount).map((c, i) => ({ ...c, value: -i, ...(fresh ? { share: 0 } : {}) }))
  choices.push({ type, amount, value: 10, ...(fresh ? { share: 1000 } : {}) })
  return { ...good, type, amount, choices, ...(fresh ? { samples: choices.length < 2 ? 0 : good.extended ? 16384 : 4096 } : {}) }
}

/**
 * Stands in for the Solver class. behave(what the question says, number) says what happens: nothing special, or { reply(good) -> answer,
 * error: code, never: true, wait: ms, then() -> called right before the answer }. asked: every question; refused: why some of them
 * could not be calculated.
 */
class FakeSolver {
  constructor(behave = () => ({})) { this.behave = behave; this.asked = []; this.refused = []; this.open = new Set(); this.state = 'ready' }
  status() { return { status: this.state, text: this.state === 'ready' ? 'Ready, EightMax 5.41' : 'The solver program is missing. Open "Check & repair" and choose "Repair files".', version: '5.41', build: BUILD, study: 0 } }
  decide({ id, wire, version, signal, deadline }) {
    const fail = (code, message = 'The solver: ' + code) => Object.assign(new Error(message), { name: 'SolverError', code })
    if (this.state !== 'ready') return Promise.reject(fail(this.state, this.status().text))
    assert.ok(Number.isFinite(deadline), 'a question needs a deadline')
    const question = { wire, version, deadline }
    this.asked.push(question)
    let q
    try { q = parse(question) } catch (e) { this.refused.push(e.message); return Promise.reject(fail(e.code, e.message)) }
    assert.equal(q.id, id)
    const b = this.behave(q, this.asked.length) || {}, job = { id }
    this.open.add(job)
    return new Promise((resolve, reject) => {
      job.end = (f, x) => { if (this.open.delete(job)) f(x) }
      job.kill = () => job.end(reject, fail('aborted'))
      if (signal) { if (signal.aborted) return job.kill(); signal.addEventListener('abort', job.kill, { once: true }) }
      job.go = () => { if (b.then) b.then(); if (b.error) job.end(reject, fail(b.error)); else job.end(resolve, { reply: b.reply ? b.reply(brain(question)) : brain(question), waitMs: 3, solveMs: 40 }) }
      if (b.never) return
      if (b.wait) setTimeout(job.go, b.wait); else setImmediate(job.go)
    })
  }
  killAll() { for (const job of [...this.open]) job.kill() }
}

/** Keeps what it gets, like the history that a connector has for itself: begin and end once for each connection. */
class FakeHistory {
  constructor() { this.decisions = []; this.events = []; this.hands = []; this.sessions = [] }
  begin(s) { this.sessions.push({ begin: s, end: null }) } end(e) { assert.equal(this.sessions.at(-1).end, null, 'a session ended twice'); this.sessions.at(-1).end = e }
  add(d) { this.decisions.push(JSON.parse(JSON.stringify(d))) } event(e) { this.events.push(JSON.parse(JSON.stringify(e))) } hand(h) { this.hands.push(JSON.parse(JSON.stringify(h))) }
}

/** Stands in for the WebSocket class. Everything the program does with it is kept. */
function fakeSocket(sockets, o = {}) {
  return class FakeWebSocket {
    constructor(...args) {
      if (o.throws) throw o.throws
      this.args = args; this.sent = []; this.closed = 0; this.readyState = 0; this.onmessage = this.onclose = this.onerror = null
      sockets.push(this)
    }
    get actions() { return this.sent.filter((m) => m.type === 'action') }
    send(text) { assert.equal(typeof text, 'string'); if (this.readyState !== 1) { this.lost = (this.lost || 0) + 1; return } this.sent.push(JSON.parse(text)); if (o.onSend) o.onSend(text, this) }
    close() { this.closed++; if (this.readyState < 2) this.readyState = 2 }
    /** The platform says something. Objects are sent as JSON, everything else as it is. */
    say(...messages) { this.readyState = this.readyState || 1; for (const m of messages) if (this.onmessage) this.onmessage({ data: m !== null && typeof m === 'object' && !Buffer.isBuffer(m) && !(m instanceof ArrayBuffer) ? JSON.stringify(m) : m }) }
    /** The connection ends from the other side. */
    end(code = 1006, reason = '') { this.readyState = 3; if (this.onclose) this.onclose({ code, reason, wasClean: code !== 1006 }) }
    fail() { this.readyState = 3; if (this.onerror) this.onerror({ message: 'Received network error or non-101 status code.' }) }
  }
}

const open = []
require('node:test').afterEach(() => { for (const p of open.splice(0)) p.emergency() })      // no connection and none of its timers outlives its test

/** A connector with stand-ins for everything around it. */
function rig(o = {}) {
  const sockets = [], solver = o.solver || new FakeSolver(o.behave), history = new FakeHistory(), changes = []
  const p = new OpenPoker({ solver, history, WebSocketClass: fakeSocket(sockets, o), ...(o.now ? { now: o.now } : {}), ...(o.pace ? { pace: o.pace } : {}) })
  open.push(p)
  p.on('change', () => { const v = p.view(); changes.push(v); if (o.onChange) o.onChange(v, p) })
  return { p, solver, history, sockets, changes, get socket() { return sockets[sockets.length - 1] } }
}

/**
 * One hand in the messages of the platform: six seats with the numbers 1 to 6, blinds 10 and 20, 2,000 chips each. Seat 1
 * has the button, we sit in seat 4 and act first. Written out by hand, so that a test shows exactly what arrives.
 */
const say = {
  connected: () => ({ type: 'connected', agent_id: 'a-1' }),
  joined: () => ({ type: 'table_joined', table_id: 't-1', seat: 4 }),
  start: () => ({ type: 'hand_start', hand_id: 'h-1', seat: 4, dealer_seat: 1, blinds: { small_blind: 10, big_blind: 20 } }),
  // The same start with a riddle: an ante is announced, and nobody has paid it. The chips on the table are the same, but nobody
  // can tell the story of this hand. So all of it is decided by 5.39.
  riddle: () => ({ ...say.start(), blinds: { small_blind: 10, big_blind: 20, ante: 5 } }),
  state: () => ({ type: 'table_state', hand_id: 'h-1', table_id: 't-1', street: 'preflop', pot: 30, board: [], actor_seat: 4, hero: { seat: 4, hole_cards: ['As', 'Kh'] },
    players: [1, 2, 3, 4, 5, 6].map((seat) => ({ seat, stack: seat === 2 ? 1990 : seat === 3 ? 1980 : 2000, bet: seat === 2 ? 10 : seat === 3 ? 20 : 0, in_hand: true, folded: false })) }),
  turn: () => ({ type: 'your_turn', hand_id: 'h-1', table_id: 't-1', turn_token: 'token-1', pot: 30, community_cards: [], valid_actions: [{ action: 'fold' }, { action: 'call', amount: 20 }, { action: 'raise', min: 40, max: 2000 }] }),
  ack: (action) => ({ type: 'action_ack', client_action_id: action.client_action_id, status: 'accepted' }),
  // We have raised to 60. Picture by picture: seats 5 and 6 fold, seat 1 calls, seat 2 folds, and seat 3 has to act. flop() is the next one.
  round: () => [5, 6, 1, 2, 3].map((actor, i) => ({ ...say.state(), actor_seat: actor, pot: i > 2 ? 150 : 90,
    players: say.state().players.map((p) => p.seat === 4 || (p.seat === 1 && i > 2) ? { ...p, stack: 1940, bet: 60 } : { ...p, folded: { 5: 0, 6: 1, 2: 3 }[p.seat] < i }) })),
  // We have raised to 60, seat 1 has called, everybody else has folded. The flop: we act first.
  flop: () => ({ ...say.state(), street: 'flop', pot: 150, board: ['Ac', '7d', '2s'], players: [1, 2, 3, 4, 5, 6].map((seat) => ({ seat, stack: { 1: 1940, 2: 1990, 3: 1980, 4: 1940 }[seat] || 2000, bet: 0, in_hand: true, folded: ![1, 4].includes(seat) })) }),
  flopTurn: () => ({ type: 'your_turn', hand_id: 'h-1', table_id: 't-1', turn_token: 'token-2', pot: 150, community_cards: ['Ac', '7d', '2s'], valid_actions: [{ action: 'check' }, { action: 'raise', min: 20, max: 1940 }] }),
  result: () => ({ type: 'hand_result', hand_id: 'h-1', winners: [{ seat: 4, amount: 150 }] }),
}

const turnAround = () => new Promise((r) => setImmediate(r))
/** Lets everything run that is ready to run. */
const settle = async (rounds = 6) => { for (let i = 0; i < rounds; i++) await turnAround() }
const until = async (test, ms = 10000) => { const end = performance.now() + ms; while (!test()) { if (performance.now() > end) throw new Error('Did not happen in ' + ms + ' ms: ' + test); await new Promise((r) => setTimeout(r, 2)) } }

module.exports = { KEY, BUILD, say, answer, hash, parse, brain, told, FakeSolver, FakeHistory, fakeSocket, rig, settle, turnAround, until }
