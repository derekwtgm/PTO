'use strict'
const assert = require('node:assert/strict')
const { EventEmitter } = require('node:events')
const { SOLVER_BUILD } = require('../../app/service/decision.js')
const { OpenPoker } = require('../../app/service/platforms/openpoker.js')

const KEY = 'op_live_7Qz4WmKx92LbVtR8sYcD3nJf'          // made up; the tests look for it everywhere
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; return Math.imul(h, 2246822519) >>> 0 }

/** Reads the line for "mwcli --live539" and refuses what the real program refuses. */
function parse(line) {
  const n = line.split(' ').map(Number), no = (why) => { throw Object.assign(new Error('The solver refused the input: ' + why), { code: 'refused-input' }) }
  if (n.some((x) => !Number.isSafeInteger(x))) no('not a whole number')
  const [id, seat, cards, target, minimum] = n, board = n.slice(7, 7 + cards), hero = n.slice(5, 7), at = 7 + cards, rows = Array.from({ length: 8 }, (_, i) => n.slice(at + 4 * i, at + 4 * i + 4))
  if (n.length !== at + 32 + 1 + 8 + 32) no('length')
  if (id < 1 || seat < 0 || seat > 7 || ![0, 3, 4, 5].includes(cards) || target < 0 || target > 8e6) no('numbers')
  if (minimum !== 0 && minimum <= target) no('minimum')
  if (new Set([...hero, ...board]).size !== cards + 2 || [...hero, ...board].some((c) => c < 0 || c > 51)) no('cards')
  for (const [stack, bet, total, folded] of rows) if (stack < 0 || stack > 8e6 || bet < 0 || bet > target || total < bet || (folded !== 0 && folded !== 1)) no('a player')
  if (rows.reduce((sum, r) => sum + r[0] + r[2], 0) > 8e6) no('too many chips')
  const [stack, bet, , folded] = rows[seat]
  if (folded || stack <= 0 || rows.filter((r) => !r[3]).length < 2) no('nothing to decide')
  if (minimum && (stack + bet <= target || !rows.some((r, i) => i !== seat && !r[3] && r[0] > 0))) no('nobody can be raised')
  if (n.slice(at + 32, at + 41).join() !== '1,0,0,0,0,0,0,0,0') no('prizes')
  return { id, seat, target, minimum, hero, board, rows }
}

/** An answer with the choices the real solver offers; which one is best depends only on the situation. */
function brain(line) {
  const q = parse(line), [stack, bet] = q.rows[q.seat], call = Math.min(stack, q.target - bet), choices = call > 0 ? [['fold', 0], ['call', 0]] : [['check', 0]]
  if (q.minimum) {
    const pot = q.rows.reduce((n, r) => n + r[2], 0) + call, cap = Math.min(stack + bet, Math.max(q.minimum, ...q.rows.filter((r, i) => i !== q.seat && !r[3]).map((r) => r[0] + r[1])))
    for (const to of new Set([q.minimum, q.target + Math.floor(pot / 3), q.target + Math.floor(pot / 2), q.target + pot, cap].map((x) => Math.min(cap, Math.max(q.minimum, x))))) choices.push(['raise', to])
  }
  const h = hash(line.slice(line.indexOf(' '))), roll = h % 100, best = choices.length > 2 && roll < 34 ? (call > 0 ? 2 : 1) + (h >>> 8) % (choices.length - (call > 0 ? 2 : 1)) : call > 0 && roll < 48 ? 0 : call > 0 ? 1 : 0
  const exact = q.board.length === 5 && q.rows.filter((r) => !r[3]).length === 2, extended = !exact && h % 7 === 0
  return { build: SOLVER_BUILD, id: q.id, type: choices[best][0], amount: choices[best][1], samples: exact ? 990 : extended ? 32768 : 16384, continueEV: 1.5, se: exact ? 0 : 0.5, ms: 41.5, exact, extended, utility: 'chips',
    choices: choices.map(([type, amount], i) => ({ type, amount, value: i === best ? 50 : i - 10 })) }
}

/**
 * Stands in for the Solver class. behave(question, number) says what happens: nothing special, or { reply(good) -> answer,
 * error: code, never: true, wait: ms, then() -> called right before the answer }.
 */
class FakeSolver {
  constructor(behave = () => ({})) { this.behave = behave; this.asked = []; this.open = new Set(); this.state = 'ready' }
  status() { return { status: this.state, text: this.state === 'ready' ? 'Ready, EightMax 5.39' : 'The solver program is missing. Open "Check & repair" and choose "Repair files".' } }
  decide({ id, wire, signal, deadline }) {
    const fail = (code, message = 'The solver: ' + code) => Object.assign(new Error(message), { name: 'SolverError', code })
    if (this.state !== 'ready') return Promise.reject(fail(this.state, this.status().text))
    assert.ok(Number.isFinite(deadline), 'a question needs a deadline')
    let q
    try { q = parse(wire) } catch (e) { return Promise.reject(fail(e.code, e.message)) }
    assert.equal(q.id, id)
    this.asked.push(wire)
    const b = this.behave(q, this.asked.length) || {}, job = { id }
    this.open.add(job)
    return new Promise((resolve, reject) => {
      job.end = (f, x) => { if (this.open.delete(job)) f(x) }
      job.kill = () => job.end(reject, fail('aborted'))
      if (signal) { if (signal.aborted) return job.kill(); signal.addEventListener('abort', job.kill, { once: true }) }
      job.go = () => { if (b.then) b.then(); if (b.error) job.end(reject, fail(b.error)); else job.end(resolve, { reply: b.reply ? b.reply(brain(wire)) : brain(wire), waitMs: 3, solveMs: 40 }) }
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
  const p = new OpenPoker({ solver, history, WebSocketClass: fakeSocket(sockets, o), ...(o.now ? { now: o.now } : {}) })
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
  state: () => ({ type: 'table_state', hand_id: 'h-1', table_id: 't-1', street: 'preflop', pot: 30, board: [], actor_seat: 4, hero: { seat: 4, hole_cards: ['As', 'Kh'] },
    players: [1, 2, 3, 4, 5, 6].map((seat) => ({ seat, stack: seat === 2 ? 1990 : seat === 3 ? 1980 : 2000, bet: seat === 2 ? 10 : seat === 3 ? 20 : 0, in_hand: true, folded: false })) }),
  turn: () => ({ type: 'your_turn', hand_id: 'h-1', table_id: 't-1', turn_token: 'token-1', pot: 30, community_cards: [], valid_actions: [{ action: 'fold' }, { action: 'call', amount: 20 }, { action: 'raise', min: 40, max: 2000 }] }),
  ack: (action) => ({ type: 'action_ack', client_action_id: action.client_action_id, status: 'accepted' }),
  // We have raised to 60, seat 1 has called, everybody else has folded. The flop: we act first.
  flop: () => ({ ...say.state(), street: 'flop', pot: 150, board: ['Ac', '7d', '2s'], players: [1, 2, 3, 4, 5, 6].map((seat) => ({ seat, stack: { 1: 1940, 2: 1990, 3: 1980, 4: 1940 }[seat] || 2000, bet: 0, in_hand: true, folded: ![1, 4].includes(seat) })) }),
  flopTurn: () => ({ type: 'your_turn', hand_id: 'h-1', table_id: 't-1', turn_token: 'token-2', pot: 150, community_cards: ['Ac', '7d', '2s'], valid_actions: [{ action: 'check' }, { action: 'raise', min: 20, max: 1940 }] }),
  result: () => ({ type: 'hand_result', hand_id: 'h-1', winners: [{ seat: 4, amount: 150 }] }),
}
/** An answer of the solver with exactly this action. */
const answer = (type, amount = 0) => (good) => ({ ...good, type, amount, choices: [...good.choices.filter((c) => c.type !== type || c.amount !== amount).map((c, i) => ({ ...c, value: -i })), { type, amount, value: 10 }] })

const turnAround = () => new Promise((r) => setImmediate(r))
/** Lets everything run that is ready to run. */
const settle = async (rounds = 6) => { for (let i = 0; i < rounds; i++) await turnAround() }
const until = async (test, ms = 10000) => { const end = performance.now() + ms; while (!test()) { if (performance.now() > end) throw new Error('Did not happen in ' + ms + ' ms: ' + test); await new Promise((r) => setTimeout(r, 2)) } }

module.exports = { KEY, say, answer, hash, parse, brain, FakeSolver, FakeHistory, fakeSocket, rig, settle, turnAround, until }
