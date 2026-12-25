'use strict'
// What the tests of the core share: a replay of the questions of solver 5.40, stand-ins for the solver and the history, and small tools.
const test = require('node:test'), assert = require('node:assert/strict'), { EventEmitter } = require('node:events')
const { Session, validateConfig } = require('../../app/service/session.js'), { GameTable } = require('../../app/service/table.js')

const BUILD = '0123456789abcdef'         // of the stand-in solver
const STREETS = ['preflop', 'flop', 'turn', 'river']

// ------------------------------------------------------------------ the questions

/** Reads a question of the old way of deciding as the real program does. */
function parse(wire) {
  const n = wire.split(' ').map(Number), [id, seat, boardLen, target, minimum] = n
  return { id, seat, target, minimum, hero: n.slice(5, 7), board: n.slice(7, 7 + boardLen), rows: Array.from({ length: 8 }, (_, i) => n.slice(7 + boardLen + 4 * i, 11 + boardLen + 4 * i)), prizes: n.slice(40 + boardLen, 48 + boardLen) }
}

/**
 * Reads a question of 5.40 and plays its hand again with rules of its own: written from SPEC.md 4.1 and the rules of the game, not
 * from the app. Tells who has to act, on which street, with how many chips, and what is allowed. Throws when the line cannot be true.
 */
function replay(wire) {
  const no = (why) => { throw new Error('This question cannot be right, ' + why + ': ' + wire) }
  if (!/^\d+( \d+)*$/.test(wire)) no('it holds more than whole numbers')
  const n = wire.split(' ').map(Number); let at = 0
  const one = () => n[at++], some = (k) => n.slice(at, at += k)
  const q = { id: one(), roll: one(), seed: one(), sb: one(), bb: one(), ante: one(), kind: one(), straddle: one(), rake: one(), cap: one(), dealer: one(), seat: one(), chips: some(8), hero: some(2) }
  q.board = some(one()); q.prizes = some(8); q.also = one(); q.steps = Array.from({ length: one() }, () => some(2))
  if (at !== n.length || n.includes(undefined)) no('its length is wrong')
  const known = [...q.hero, ...q.board]
  if (q.id < 1 || q.id >= 2 ** 31 || q.roll > 999 || q.seed > 2 ** 53 || q.sb < 1 || q.bb < q.sb || q.kind > 1 || q.rake > 1000 || known.some((c) => c > 51) || new Set(known).size !== known.length) no('a number is outside its limits')

  const seats = [0, 1, 2, 3, 4, 5, 6, 7].filter((i) => q.chips[i] > 0), round = (i) => [...seats.filter((x) => x > i), ...seats.filter((x) => x <= i)]      // clockwise, seat i comes last
  if (seats.length < 2 || !seats.includes(q.dealer)) no('nobody can have dealt')
  const left = q.chips.slice(), bet = left.map(() => 0), total = bet.slice(), answered = bet.map(() => null), out = new Set()      // answered: the bet a player has answered last on this street
  const pay = (i, chips, live = true) => { const x = Math.min(chips, left[i]); left[i] -= x; total[i] += x; if (live) bet[i] += x }
  const [small, big] = seats.length === 2 ? [q.dealer, round(q.dealer)[0]] : round(q.dealer), first = round(big)[0]
  if (!q.kind) for (const i of seats) pay(i, q.ante, false)
  pay(small, q.sb); pay(big, q.bb); if (q.kind) pay(big, q.ante, false)
  let price = q.bb, step = q.bb, queue = round(big), street = 0
  if (q.straddle && seats.length > 3 && left[first] > q.straddle) { pay(first, q.straddle); price = step = q.straddle; queue = round(first) }

  /** The next player who has to act, on this street or a later one, or null. */
  const next = () => {
    for (;;) {
      const live = seats.filter((i) => !out.has(i)), able = live.filter((i) => left[i] > 0)
      queue = able.length < 2 && able.every((i) => bet[i] >= price) ? [] : queue.filter((i) => able.includes(i))
      if (live.length < 2) return null
      if (queue.length) return queue[0]
      if (street === 3) return null
      street++; price = 0; step = q.bb; bet.fill(0); answered.fill(null); queue = round(q.dealer)
    }
  }
  const allowed = (i) => {
    const owes = Math.max(0, price - bet[i]), most = bet[i] + left[i], open = answered[i] === null || price - answered[i] >= step
    return { canCheck: owes === 0, callAmount: Math.min(owes, left[i]), canRaise: open && most > price && seats.some((x) => x !== i && !out.has(x) && left[x] > 0), minRaiseTo: price + step, maxRaiseTo: most }
  }
  let turn = next(), quiet = true        // quiet: nobody has called or raised yet
  for (const [what, to] of q.steps) {
    if (turn === null) no('the hand ended before its last action')
    const i = turn, l = allowed(i); queue = queue.filter((x) => x !== i)
    if (what !== 2 && to !== 0) no('only a raise has an amount')
    if (what === 0) { if (l.canCheck) no('somebody gave up for nothing'); out.add(i) } else if (what === 1) { if (l.callAmount) quiet = false; pay(i, l.callAmount) } else if (what === 2) {
      if (!l.canRaise || to <= price || to > l.maxRaiseTo || (to < l.minRaiseTo && to !== l.maxRaiseTo)) no('a raise was not possible')
      const full = to - price >= step, waiting = queue
      pay(i, to - bet[i]); if (full) step = to - price
      price = to; quiet = false; queue = round(i).filter((x) => x !== i && (full || waiting.includes(x) || bet[x] < price))
    } else no('an action is unknown')
    answered[i] = price; turn = next()
  }
  if (turn !== q.seat) no(turn === null ? 'nobody has to act' : 'seat ' + turn + ' has to act')
  if (q.board.length !== [0, 3, 4, 5][street]) no('the board belongs to another street')
  const legal = allowed(turn)
  if (q.also === 1 ? legal.canCheck : q.also && (!legal.canRaise || q.also <= price || q.also > legal.maxRaiseTo || (q.also < legal.minRaiseTo && q.also !== legal.maxRaiseTo))) no('the choice to value too is not possible')
  return { ...q, street: STREETS[street], price, legal, rows: left.map((x, i) => [x, bet[i], total[i], seats.includes(i) && !out.has(i) ? 0 : 1]), first: street === 0 && quiet && queue.length > 2 }      // first: two or more players come after, nobody is in yet
}

/** Everything the replay of a question tells must be so at the table that asked it. Returns the replay. */
function prove(q, t) {
  const r = replay(q.wire), l = t.legal(), limits = (x) => ({ canCheck: x.canCheck, callAmount: x.callAmount, canRaise: x.canRaise, ...(x.canRaise ? { minRaiseTo: x.minRaiseTo, maxRaiseTo: x.maxRaiseTo } : {}) })
  assert.deepEqual({ seat: r.seat, street: r.street, hero: r.hero, board: r.board, price: r.price, dealer: r.dealer, sb: r.sb, bb: r.bb, ante: r.ante, rows: r.rows, legal: limits(r.legal) },
    { seat: t.actor, street: t.street, hero: t.players[t.actor].cards, board: t.board, price: t.currentBet, dealer: t.dealer, sb: t.blinds.sb, bb: t.blinds.bb, ante: t.blinds.ante,
      rows: Array.from({ length: 8 }, (_, i) => { const p = t.players[i]; return p ? [p.stack, p.bet, p.total, p.folded ? 1 : 0] : [0, 0, 0, 1] }), legal: limits(l) })
  return r
}

// Every question of 5.40 that a table asks in any test of the core is proved. What does not fit makes the test file fail at its end.
const wrong = [], proofs = { count: 0, on: true }, { question } = GameTable.prototype
GameTable.prototype.question = function (...a) {
  const q = question.apply(this, a)
  if (proofs.on && !q.old) { proofs.count++; try { prove(q, this.t) } catch (e) { if (wrong.length < 5) wrong.push('Table ' + this.id + ', hand ' + this.handNo + ': ' + e.message) } }
  return q
}
test.after(() => assert.deepEqual(wrong, [], 'questions that do not describe their table'))
/** For tests that damage a table on purpose. */
const unproved = (fn) => { proofs.on = false; try { return fn() } finally { proofs.on = true } }

// ------------------------------------------------------------------ the answers

const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; return Math.imul(h, 2246822519) >>> 0 }

/** A well-formed answer of the old way of deciding. It depends only on the situation, never on the question number: like the real solver. */
function brain539(wire) {
  const q = parse(wire), [stack, bet] = q.rows[q.seat], call = Math.min(stack, q.target - bet), choices = []
  if (call > 0) choices.push({ type: 'fold', amount: 0 })
  choices.push({ type: call > 0 ? 'call' : 'check', amount: 0 })
  if (q.minimum) for (const to of new Set([Math.min(q.minimum, stack + bet), Math.min(stack + bet, q.minimum + Math.round(stack / 5)), stack + bet])) choices.push({ type: 'raise', amount: to })
  const h = hash(wire.slice(wire.indexOf(' '))), roll = h % 100, pick = choices.length > 2 && roll < 22 ? 2 + (h >>> 8) % (choices.length - 2) : call > 0 && roll < 50 ? 0 : call > 0 ? 1 : 0
  const live = q.rows.filter((r) => !r[3]).length, exact = q.board.length === 5 && live === 2, extended = !exact && h % 7 === 0
  return { build: BUILD, id: q.id, type: choices[pick].type, amount: choices[pick].amount, samples: exact ? 990 : extended ? 32768 : 16384, continueEV: 1.5, se: exact ? 0 : 0.5, ms: 12.5, exact, extended,
    utility: q.prizes[0] > 0 ? 'ICM' : 'chips', choices: choices.map((c, i) => ({ ...c, value: i === pick ? 50 : i - 10 })) }
}

/** The part of a question of 5.40 that says what has happened: without its number, its luck and the choice that is only valued. */
const situation = (wire) => { const w = wire.split(' '), n = Number(w[22]); return [...w.slice(3, 31 + n), ...w.slice(32 + n)].join(' ') }

/** A well-formed answer of 5.40 (SPEC.md 4.1). Shares and values depend only on the situation; what is chosen follows from the roll of the question. */
function brain540(wire) {
  const q = replay(wire), { legal: l } = q, h = hash(situation(wire)), choices = l.canCheck ? [{ type: 'check', amount: 0 }] : [{ type: 'fold', amount: 0 }], value = (k) => (hash(h + ' ' + k) % 2000 - 800) / 4
  if (!l.canCheck && !(q.first && l.canRaise)) choices.push({ type: 'call', amount: 0 })      // as the real one: who comes in first with two or more players behind raises or folds
  if (l.canRaise) { const least = Math.min(l.minRaiseTo, l.maxRaiseTo); for (const to of new Set([least, Math.min(l.maxRaiseTo, least + Math.round(l.maxRaiseTo / 5)), l.maxRaiseTo])) choices.push({ type: 'raise', amount: to }) }
  const parts = choices.map((x, i) => ({ fold: 28, check: 60, call: 45 })[x.type] ?? (h >>> 4 * i & 15)), all = parts.reduce((a, b) => a + b), shares = parts.map((x) => Math.floor(x * 1000 / all))
  shares[0] += 1000 - shares.reduce((a, b) => a + b)
  const list = choices.map((x, i) => ({ ...x, value: x.type === 'fold' ? 0 : value(x.type + x.amount), share: shares[i] })), extra = q.also === 1 ? { type: 'call', amount: 0 } : { type: 'raise', amount: q.also }
  let left = q.roll; const chosen = list.find((x) => (left -= x.share) < 0), extended = list.length > 1 && h % 7 === 0
  if (q.also && !list.some((x) => x.type === extra.type && x.amount === extra.amount)) list.push({ ...extra, value: value(extra.type + extra.amount), share: 0, also: true })
  return { build: BUILD, mode: '5.40', id: q.id, type: chosen.type, amount: chosen.amount, roll: q.roll, samples: list.length === 1 ? 0 : extended ? 16384 : 4096, se: 3.5, ms: 12.5, extended, close: extended && h % 3 > 0, learned: h % 5 > 0,
    utility: q.prizes[0] > 0 ? 'ICM' : 'chips', choices: list, assumed: q.rows.map((r, i) => r[3] || i === q.seat ? -1 : q.steps.length ? hash(h + ' ' + i) % 1001 : 1000) }
}

/** The answer of the stand-in to a question or a ticket. */
const think = ({ wire, old }) => old ? brain539(wire) : brain540(wire)

/** An answer that chooses this action, for certain. */
function choose(q, type, amount = 0) {
  const r = think(q), others = r.choices.filter((x) => !x.also && (x.type !== type || x.amount !== amount))
  if (q.old) return { ...r, type, amount, choices: [...others.map((x) => ({ ...x, value: 1 })), { type, amount, value: 7 }] }
  return { ...r, type, amount, extended: false, close: false, samples: others.length ? 4096 : 0, choices: [...others.map((x) => ({ ...x, share: 0 })), { type, amount, value: 7, share: 1000 }] }
}

// ------------------------------------------------------------------ stand-ins

/** Stands in for the Solver class. behave(what the question says, number) may return { delay, reply, error, never }. */
class FakeSolver extends EventEmitter {
  constructor(behave = () => ({})) { super(); this.behave = behave; this.asked = 0; this.open = new Set(); this.state = 'ready'; this.killed = 0; this.log = [] }
  status() { return { status: this.state, text: this.state === 'ready' ? 'Ready' : 'The solver program is missing.', version: '5.40', build: BUILD, busy: this.open.size, queued: 0, slots: 4 } }
  decide({ id, wire, old = false, signal, deadline }) {
    const fail = (code) => Object.assign(new Error('fake solver: ' + code), { code })
    if (this.state !== 'ready') return Promise.reject(fail(this.state))
    const n = ++this.asked, b = this.behave({ old, ...(old ? parse : replay)(wire) }, n) || {}, q = { id, wire, old, timers: [] }
    this.open.add(q); this.log.push(q)
    return new Promise((resolve, reject) => {
      const end = (fn, x) => { q.timers.forEach(clearTimeout); if (this.open.delete(q)) fn(x) }
      signal?.addEventListener('abort', () => end(reject, fail('aborted')), { once: true })
      q.kill = () => end(reject, fail('aborted'))
      q.timers.push(setTimeout(() => end(reject, fail('late')), Math.max(0, deadline - performance.now())))
      if (b.never) return
      const go = () => b.error ? end(reject, fail(b.error)) : end(resolve, { reply: b.reply ? b.reply(think(q)) : think(q), waitMs: 0, solveMs: b.delay || 0 })
      if (b.delay) q.timers.push(setTimeout(go, b.delay)); else setImmediate(go)
    })
  }
  killAll() { this.killed++; for (const q of [...this.open]) q.kill() }
}

/** Keeps everything, writes nothing. */
class FakeHistory {
  constructor() { this.decisions = []; this.hands = []; this.events = []; this.begun = []; this.ended = []; this.order = [] }
  #keep(list, kind, x) { list.push(x); this.order.push([kind, x]) }
  begin(s) { this.#keep(this.begun, 'begin', s) }
  add(d) { this.#keep(this.decisions, 'decision', d) }
  hand(h) { this.#keep(this.hands, 'hand', h) }
  event(e) { this.#keep(this.events, 'event', e) }
  end(e) { this.#keep(this.ended, 'end', e) }
}

// ------------------------------------------------------------------ tools

const until = async (test, ms = 10000, what = test.toString()) => { const end = performance.now() + ms; while (!test()) { if (performance.now() > end) throw new Error('Did not happen in ' + ms + ' ms: ' + what); await new Promise((r) => setTimeout(r, 2)) } }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const open = []
function session(behave, options = {}) { const solver = options.solver || new FakeSolver(behave), history = new FakeHistory(), s = new Session({ solver, history, ...options, solver }); open.push(s); return { s, solver, history } }
test.after(() => { for (const s of open) s.emergency('test') })
const code = (fn) => { try { fn() } catch (e) { return e.code } return 'accepted' }
const state = (s) => s.view().session.state, table = (s, id) => s.view().tables[id - 1]
const actions = (s) => s.view().tables.reduce((n, t) => n + t.stats.decisions, 0)
const MAX = { speed: 'max', seed: 1234 }
const rnd = (n) => Math.floor(Math.random() * n)

/** A table of its own, without a session. over: what differs from the standard settings. */
const game = (over = {}, { id = 1, seed = 11, saved } = {}) => new GameTable({ id, seed, build: BUILD, config: validateConfig({ tables: 1, ...over }), saved })

/** Random numbers that are the same each time. below(n): a whole number from 0 to n - 1. */
class Luck {
  constructor(seed) { this.x = seed >>> 0 || 1 }
  below(n) { this.x ^= this.x << 13; this.x >>>= 0; this.x ^= this.x >>> 17; this.x ^= this.x << 5; this.x >>>= 0; return Math.floor(this.x / 2 ** 32 * n) }
}

/** Any allowed action. calm: 0 = as many raises as anything else, higher = fewer raises and folds, so that hands last longer. */
function anything(t, luck, calm = 1) {
  const l = t.legal(), least = Math.min(l.minRaiseTo, l.maxRaiseTo)
  if (l.canRaise && luck.below(3 + 3 * calm) === 0) return { type: 'raise', amount: [least, l.maxRaiseTo, least + luck.below(l.maxRaiseTo - least + 1), Math.min(l.maxRaiseTo, least + luck.below(3 * t.blinds.bb)), Math.min(l.maxRaiseTo, least + luck.below(t.pot() + 1))][luck.below(5)] }
  return { type: l.canCheck ? 'check' : luck.below(2 + calm) === 0 ? 'fold' : 'call', amount: 0 }
}

module.exports = { BUILD, parse, replay, prove, proofs, unproved, hash, brain539, brain540, situation, think, choose, FakeSolver, FakeHistory, until, sleep, session, code, state, table, actions, MAX, rnd, game, Luck, anything }
