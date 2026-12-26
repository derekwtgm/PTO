'use strict'
// Real hands for the tests of the history, the saved games and the replay: the tables of the simulator, played by a stand-in for the solver whose answers have the
// right form and random contents. The same numbers give the same hands.
const { EventEmitter } = require('node:events')
const { GameTable } = require('../../app/service/table.js'), { validateConfig } = require('../../app/service/session.js'), { calculated, noiseOf } = require('../../app/service/decision.js'), { Refusal } = require('../../app/service/errors.js'), { nobody, grown } = require('./numbers.js')

const BUILD = '0123456789abcdef'

/** Random numbers from a seed: next() is 0 up to 1, below(n) a whole number. */
class Luck {
  constructor(seed) { this.x = seed >>> 0 || 1 }
  next() { this.x ^= this.x << 13; this.x >>>= 0; this.x ^= this.x >>> 17; this.x ^= this.x << 5; this.x >>>= 0; return this.x / 2 ** 32 }
  below(n) { return Math.floor(this.next() * n) }
}

/** What each kind of player likes: how often it folds, stays in, raises a little, goes all-in. */
const STYLES = { calm: [4, 5, 1, 0], usual: [4, 4, 2, 0.2], wild: [1, 3, 4, 1], maniac: [1, 2, 1, 4], sticky: [0.1, 9, 1, 0.1] }

/** The answer to a question of a table, as "mwcli" would write it. */
function answer(q, luck, style = 'usual') {
  const { view: c } = q, l = c.legal, [fold, stay, raise, shove] = STYLES[style], list = l.canCheck ? [['check', 0, fold + stay]] : [['fold', 0, fold], ['call', 0, stay]]
  // the highest raise: all chips; 5.41 stops where nobody else can go any further
  const most = q.version === '5.41' ? Math.min(l.maxRaiseTo, Math.max(l.minRaiseTo, ...c.rows.map(([stack, bet, , out], seat) => out || !stack || seat === c.seat ? 0 : stack + bet))) : l.maxRaiseTo, also = q.also > 1 ? Math.min(q.also, most) : 0
  if (l.canRaise) {
    const least = Math.min(l.minRaiseTo, l.maxRaiseTo), sizes = new Set([least, least + luck.below(Math.max(1, most - least)), Math.min(most, least + luck.below(3 * c.bb)), most])
    for (const to of [...sizes].sort((a, b) => a - b)) list.push(['raise', to, to === most ? shove : raise])
  }
  const utility = q.prizes[0] > 0 ? 'ICM' : 'chips', value = () => Math.round((luck.next() * 500 - 150) * 10) / 10, base = { build: q.build, id: q.id, utility, se: 2.5, ms: 40 + luck.below(90), extended: luck.below(5) === 0 }
  const live = c.rows.filter((r) => !r[3]).length
  if (q.version === '5.39') {
    const exact = c.board.length === 5 && live === 2, choices = list.map(([type, amount, weight]) => ({ type, amount, value: weight * luck.next() * 50 })), best = choices.reduce((a, x) => x.value > a.value ? x : a)
    return { ...base, extended: base.extended && !exact, type: best.type, amount: best.amount, continueEV: 1.5, exact, samples: exact ? 990 : base.extended ? 32768 : 16384, choices }
  }
  const weights = list.map(([, , w]) => w * luck.next()), sum = weights.reduce((a, b) => a + b, 0) || 1, shares = weights.map((w) => Math.floor(w / sum * 1000)); shares[shares.length - 1] += 1000 - shares.reduce((a, b) => a + b, 0)
  const choices = list.map(([type, amount], i) => ({ type, amount, value: type === 'fold' ? 0 : value(), share: shares[i] }))
  let left = q.luck.roll; const chosen = choices.find((x) => (left -= x.share) < 0)
  if (also && !choices.some((x) => x.type === 'raise' && x.amount === also)) choices.push({ type: 'raise', amount: also, value: value(), share: 0, also: true })
  if (q.version === '5.41') {
    const top = choices.filter((x) => !x.also).reduce((a, x) => x.value > a.value ? x : a), method = q.style ? 'style' : choices.length === 1 ? 'learned' : live === 2 && c.board.length === 5 ? 'solved' : live === 2 && choices.every((x) => x.type === 'fold' || x.type === 'call') ? 'exact' : 'played', known = c.rows.flatMap((r, seat) => !r[3] && seat !== c.seat && q.seen[seat] ? [seat] : [])
    return { build: q.build, mode: '5.41', id: q.id, type: chosen.type, amount: chosen.amount, roll: q.luck.roll, method, samples: { played: 1024 << luck.below(3 + Math.min(2, q.effort)), solved: 60 + luck.below(190) }[method] || 0, se: method === 'played' ? 2.5 : method === 'solved' ? 0.5 : 0, gap: method === 'solved' ? luck.below(90) / 1e4 : 0, ms: base.ms, learned: !!q.style || luck.below(20) > 0, unknown: 0, utility, ...(utility === 'ICM' ? { risk: q.style ? 1 : 1.2 } : {}),
      choices: choices.map((x) => ({ ...x, ...(q.style ? { value: 0 } : {}), se: method === 'played' ? 2.5 : method === 'solved' ? 0.5 : 0, noise: method === 'played' && x !== top ? 0.75 : method === 'solved' && x !== top ? 0.25 : 0, learned: x.also ? 0 : q.style ? x.share : luck.below(400) })), assumed: c.rows.map((r, seat) => q.style || r[3] || seat === c.seat ? -1 : luck.below(1001)), adapted: q.style || !q.trust ? [] : known.filter(() => luck.below(2)) }
  }
  return { ...base, close: base.extended && luck.below(5) > 0, mode: '5.40', type: chosen.type, amount: chosen.amount, roll: q.luck.roll, samples: choices.length === 1 ? 0 : base.extended ? 16384 : 4096, learned: luck.below(20) > 0, choices, assumed: c.rows.map((r, seat) => r[3] || seat === c.seat ? -1 : luck.below(1001)) }
}

/** What a finished hand says about its players, as "mwcli --read541" would write it. q: reading() of a table. */
function readAnswer(q, luck) {
  return { build: q.build, mode: 'read541', id: q.id, ms: 0.3, seats: q.players.map((seat) => {
    const seen = grown(q.seen[seat] || nobody(), (i, n) => luck.below(n)), trait = () => ({ did: luck.below(1000) / 10, usual: luck.below(1000) / 10, z: luck.below(600) / 100 - 3, counts: luck.below(3) === 0 })
    return { seat, hands: seen[0] / 1000, decisions: seen[0] / 250, loose: luck.below(1001) / 1000, used: seen[0] > 5000, sure: seen[0] > 5000 ? 99.5 : 12.25, needed: 86.6386, traits: { plays: trait(), raises: trait(), allin: trait(), folds: trait(), calls: trait(), size: trait() }, seen }
  }) }
}

// A solver sees only the line of a question. The stand-in needs the question itself, so it remembers what the tables have asked.
const asked = new Map(), { question, reading } = GameTable.prototype, remember = (q) => { if (q) asked.set(q.wire, q); if (asked.size > 2000) asked.delete(asked.keys().next().value); return q }
GameTable.prototype.question = function (id, o) { return remember(question.call(this, id, o)) }
GameTable.prototype.reading = function (id) { return remember(reading.call(this, id)) }

/** Stands in for the Solver class. An answer follows from its question alone, as that of the real one. o: { style, delay (ms, or a function of the question) } */
class StandIn extends EventEmitter {
  constructor({ style = 'usual', delay = 0 } = {}) { super(); this.style = style; this.delay = delay; this.state = 'ready'; this.open = new Set(); this.asked = 0 }
  status() { return { status: this.state, text: { ready: 'Ready', starting: 'The solver is starting', missing: 'The solver program is missing.' }[this.state], version: '5.41', build: BUILD, busy: this.open.size, queued: 0, slots: 4, study: 0 } }
  decide({ wire, signal }) { this.asked++; return this.#answer(asked.get(wire), signal, (q) => ({ reply: answer(q, new Luck(q.luck.seed), this.style), waitMs: 0, solveMs: 1 })) }
  /** Only for what a finished hand says about its players. */
  ask({ wire, signal }) { return this.#answer(asked.get(wire), signal, (q) => readAnswer(q, new Luck(q.id + q.wire.length))) }
  #answer(q, signal, reply) {
    return new Promise((resolve, reject) => {
      const no = () => { clearTimeout(job.timer); this.open.delete(job); reject(new Refusal('aborted', 'aborted')) }, job = { no }
      if (this.state !== 'ready') return reject(new Refusal('not-ready', 'The solver is not ready'))
      this.open.add(job); signal?.addEventListener('abort', no, { once: true })
      job.timer = setTimeout(() => { this.open.delete(job); resolve(reply(q)) }, typeof this.delay === 'function' ? this.delay(q) : this.delay)
    })
  }
  killAll() { for (const job of [...this.open]) job.no() }
}

/**
 * Plays hands at one table and gives them to fn(hand record, its decisions), as the session hands them to the history (SPEC.md 4.4).
 * o: { config (what differs from the standard), seed, hands, id, style, session, watch (called with the table after the deal and after every action) }. Returns the table.
 */
function play(o, fn) {
  const watch = o.watch || (() => {}), luck = new Luck((o.seed || 1) * 7919 + 1), g = new GameTable({ id: o.id || 1, seed: o.seed || 1, build: BUILD, config: validateConfig({ tables: 1, ...o.config }) }), styles = Object.keys(STYLES)
  let id = 0
  while (g.handNo < (o.hands || 1)) {
    if (g.deal() === 'won') continue
    const entry = { time: 1766440000000 + ++id, source: 'simulator', session: o.session || 's', table: g.id, hand: g.handNo }, decisions = [], style = o.style || styles[luck.below(styles.length)]
    watch(g)
    while (g.playing) {
      const mine = g.yours, k = g.issue(++id, 0), reply = answer(g.question(k.id), luck, style)
      if (!mine) { decisions.push({ ...entry, ...g.commit(k, { reply, waitMs: 1 }, reply.ms + 5) }); watch(g); continue }
      // the user plays something of the list; the review comes afterwards, and sometimes it fails
      const review = g.question(k.id, { effort: 3, also: reply.type === 'raise' ? reply.amount : 0 }), d = g.play(k, reply.type, reply.amount, 1e6)
      watch(g)
      if (luck.below(4)) {
        const r = g.read(review, answer(review, luck, style)), best = r.choices.reduce((a, x) => x.value > a.value ? x : a), yours = r.choices.find((x) => x.type === d.type && x.amount === d.amount), { value } = yours
        Object.assign(d, { samples: r.samples, close: r.close, learned: r.learned, value, choices: r.choices, assumed: r.assumed, ...calculated(r), best: { type: best.type, amount: best.amount }, loss: Math.max(0, best.value - value), ...(r.method ? { noise: noiseOf(r, best, yours) } : {}) })
      }
      decisions.push({ ...entry, ...d })
    }
    fn({ source: 'simulator', session: entry.session, startedAt: entry.time, endedAt: 1766440000000 + ++id, ...g.record() }, decisions, g)
    const last = g.reading(++id); if (last) g.learn(last, readAnswer(last, luck))
  }
  return g
}

module.exports = { BUILD, Luck, STYLES, answer, StandIn, play }
