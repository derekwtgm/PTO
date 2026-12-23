'use strict'
const { EventEmitter } = require('node:events')
const D = require('../../app/service/decision.js'), { Session } = require('../../app/service/session.js')

/** Reads a solver question the way the real program does. */
function parse(wire) {
  const n = wire.split(' ').map(Number), [id, seat, boardLen, target, minimum] = n
  return { id, seat, target, minimum, hero: n.slice(5, 7), board: n.slice(7, 7 + boardLen), rows: Array.from({ length: 8 }, (_, i) => n.slice(7 + boardLen + 4 * i, 11 + boardLen + 4 * i)), prizes: n.slice(40 + boardLen, 48 + boardLen) }
}

const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; return Math.imul(h, 2246822519) >>> 0 }

/** A well-formed answer that depends only on the situation, never on the question number: like the real solver. wild: more raises and folds. */
function brain(wire) {
  const q = parse(wire), [stack, bet] = q.rows[q.seat], call = Math.min(stack, q.target - bet), choices = []
  if (call > 0) choices.push({ type: 'fold', amount: 0 })
  choices.push({ type: call > 0 ? 'call' : 'check', amount: 0 })
  if (q.minimum) for (const to of new Set([Math.min(q.minimum, stack + bet), Math.min(stack + bet, q.minimum + Math.round(stack / 5)), stack + bet])) choices.push({ type: 'raise', amount: to })
  const h = hash(wire.slice(wire.indexOf(' '))), roll = h % 100, pick = choices.length > 2 && roll < 22 ? 2 + (h >>> 8) % (choices.length - 2) : call > 0 && roll < 50 ? 0 : call > 0 ? 1 : 0
  const live = q.rows.filter((r) => !r[3]).length, exact = q.board.length === 5 && live === 2, extended = !exact && h % 7 === 0
  return { build: D.SOLVER_BUILD, id: q.id, type: choices[pick].type, amount: choices[pick].amount, samples: exact ? 990 : extended ? 32768 : 16384, continueEV: 1.5, se: exact ? 0 : 0.5, ms: 12.5, exact, extended,
    utility: q.prizes[0] > 0 ? 'ICM' : 'chips', choices: choices.map((c, i) => ({ ...c, value: i === pick ? 50 : i - 10 })) }
}

/** Stands in for the Solver class. behave(question, number) may return { delay, reply, error, never }. */
class FakeSolver extends EventEmitter {
  constructor(behave = () => ({})) { super(); this.behave = behave; this.asked = 0; this.open = new Set(); this.state = 'ready'; this.killed = 0; this.log = [] }
  status() { return { status: this.state, text: this.state === 'ready' ? 'Ready' : 'The solver program is missing.', version: '5.39', build: D.SOLVER_BUILD, busy: this.open.size, queued: 0, slots: 4 } }
  decide({ id, wire, signal, deadline }) {
    const fail = (code) => Object.assign(new Error('fake solver: ' + code), { code })
    if (this.state !== 'ready') return Promise.reject(fail(this.state))
    const n = ++this.asked, b = this.behave(parse(wire), n) || {}, q = { id, wire, timers: [] }
    this.open.add(q); this.log.push(q)
    return new Promise((resolve, reject) => {
      const end = (fn, x) => { q.timers.forEach(clearTimeout); if (this.open.delete(q)) fn(x) }
      signal?.addEventListener('abort', () => end(reject, fail('aborted')), { once: true })
      q.kill = () => end(reject, fail('aborted'))
      q.timers.push(setTimeout(() => end(reject, fail('late')), Math.max(0, deadline - performance.now())))
      if (b.never) return
      const go = () => b.error ? end(reject, fail(b.error)) : end(resolve, { reply: b.reply ? b.reply(brain(wire)) : brain(wire), waitMs: 0, solveMs: b.delay || 0 })
      if (b.delay) q.timers.push(setTimeout(go, b.delay)); else setImmediate(go)
    })
  }
  killAll() { this.killed++; for (const q of [...this.open]) q.kill() }
}

/** Keeps everything, writes nothing. */
class FakeHistory {
  constructor() { this.decisions = []; this.hands = []; this.events = []; this.begun = []; this.ended = [] }
  begin(s) { this.begun.push(s) } add(d) { this.decisions.push(d) } hand(h) { this.hands.push(h) } event(e) { this.events.push(e) } end(e) { this.ended.push(e) }
}

const until = async (test, ms = 10000, what = test.toString()) => { const end = performance.now() + ms; while (!test()) { if (performance.now() > end) throw new Error('Did not happen in ' + ms + ' ms: ' + what); await new Promise((r) => setTimeout(r, 2)) } }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const open = []
function session(behave, options = {}) { const solver = options.solver || new FakeSolver(behave), history = new FakeHistory(), s = new Session({ solver, history, ...options, solver }); open.push(s); return { s, solver, history } }
require('node:test').after(() => { for (const s of open) s.emergency('test') })
const code = (fn) => { try { fn() } catch (e) { return e.code } return 'accepted' }
const state = (s) => s.view().session.state, table = (s, id) => s.view().tables[id - 1]
const actions = (s) => s.view().tables.reduce((n, t) => n + t.stats.decisions, 0)
const MAX = { speed: 'max', seed: 1234 }
const rnd = (n) => Math.floor(Math.random() * n)

module.exports = { parse, brain, hash, FakeSolver, FakeHistory, until, sleep, session, code, state, table, actions, MAX, rnd }
