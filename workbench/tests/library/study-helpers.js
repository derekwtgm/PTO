'use strict'
// What the tests of the study part share: hands of the simulator in the form of the library, a solver that starts the real program, one that answers as it is told,
// and small stand-ins for the parts of the library that belong to others (store, jobs, hands, ranges). Their forms are those of the agreement between the parts.
const { spawn } = require('node:child_process'), fs = require('node:fs'), os = require('node:os'), path = require('node:path')
const { GameTable } = require('../../app/service/table.js'), { payoutsOf, PRIZES } = require('../../app/service/config.js'), { UserError, Refusal } = require('../../app/service/errors.js')
const { play, Luck } = require('../core/hands.js'), spot = require('../../app/service/library/spot.js'), { reviewOf } = require('../../app/service/library/beside.js'), assert = require('node:assert/strict')

const inputs = process.env.EMW_INPUTS, windows = process.platform === 'win32'
const needs = { skip: inputs ? false : 'EMW_INPUTS is not set' }
const EXE = inputs && path.join(inputs, windows ? 'windows' : 'linux', windows ? 'mwcli.exe' : 'mwcli')

// ------------------------------------------------------------------ hands

/** Every line that a table asks a solver, in the order of the actions. */
const asked = [], { issue } = GameTable.prototype
GameTable.prototype.issue = function (...a) { const ticket = issue.apply(this, a); asked.push(ticket.wire); return ticket }

/** The rules of a game as the library keeps them with a hand. straddle: what is posted when the player has enough chips for it. */
const rulesOf = (c) => ({ rakePercent: c.mode === 'cash' ? c.rake : 0, rakeCapBB: c.mode === 'cash' ? c.rakeCap : 0, prizes: c.stage ? c.stage.prizes.slice() : c.mode === 'tournament' && payoutsOf(c) ? (c.payouts === 'own' ? c.prizes : PRIZES[c.payouts]).slice() : null, others: c.stage?.others ?? null, straddle: c.mode === 'cash' && c.straddle ? 200 : 0 })
/** The record of the history as a hand of the library (design 3.1). */
const libraryHand = (h, config, id = '00000001') => ({ ...h, id, origin: 'simulator', title: '', note: '', tags: [], star: false, addedAt: 1, playedAt: h.startedAt, kind: config.mode === 'tournament' || config.stage ? 'tournament' : 'cash', rules: rulesOf(config), hero: h.you, marks: [], review: null })

/** Hands of one table: [{ hand (of the library), lines (what the table asked before each action) }]. */
function hands(o) {
  const out = []
  asked.length = 0
  const table = play(o, (h, decisions, g) => { out.push({ hand: libraryHand(h, g.config, h.hand.toString(16).padStart(8, '0')), lines: asked.splice(0) }) })
  return Object.assign(out, { table })
}

/** Every kind of game of the simulator: both antes, straddle, rake, unequal chips, rising blinds, prizes, two to eight players. */
const GAMES = [
  { mode: 'practice', seats: 8, ante: 'each' }, { mode: 'practice', seats: 2, stackBB: 12, ante: 'big' }, { mode: 'practice', seats: 5, stacks: [8, 200, 31.5, 60, 2.1], ante: 'none' },
  { mode: 'cash', seats: 6, stackBB: 100, ante: 'none', rake: 5, rakeCap: 3 }, { mode: 'cash', seats: 8, stacks: [5, 40, 100, 250, 100, 12, 100, 60], ante: 'each', straddle: true, rake: 2.5, rakeCap: 0 },
  { mode: 'cash', seats: 4, stackBB: 20, ante: 'none', straddle: true, refill: 'always' }, { mode: 'cash', seats: 2, stackBB: 150, ante: 'none', rake: 10, rakeCap: 0.5 },
  { mode: 'tournament', seats: 8, ante: 'big', blinds: 'turbo', levelHands: 3, payouts: 'top3' }, { mode: 'tournament', seats: 6, stackBB: 15, ante: 'each', blinds: 'rising', levelHands: 2, payouts: 'top2' },
  { mode: 'tournament', seats: 3, stackBB: 12, ante: 'none', payouts: 'winner' }, { mode: 'tournament', seats: 7, stackBB: 40, ante: 'each', blinds: 'turbo', levelHands: 2, payouts: 'own', prizes: [45, 25.5, 14.5, 10, 5] },
]
/** Hands of all these games, played by the engine; the players act by chance, each hand in another manner. */
function games(solver, each, seed = 1) { return GAMES.flatMap((config, i) => hands({ config: { ...config, solver }, seed: seed * 100 + i, hands: each }).map((x) => ({ ...x, config }))) }

/** A hand of the library written in short: play "r250 f c k r300 c" (r raise to, c call, k check, f fold), cards { seat: 'AhKd' }. Whose turn it is and on which street follows from the rules. */
function story({ id = 'aaaaaaaa', stacks = [10000, 10000, 10000], cards = { 0: 'AhKd' }, board = '7c8h9sTd2c', hero = 0, dealer = 0, sb = 50, bb = 100, ante = 0, anteType = 'none', kind = 'cash', rules = {}, play: moves, ...more }) {
  const actions = [], shared = spot.cardsIn(board, 'The board'), base = { kind, sb, bb, ante, anteType, dealer, stacks, board, straddle: 0 }
  for (const word of moves.split(' ')) { const p = spot.play({ ...base, actions: actions.map(({ type, amount }) => ({ type, amount })) }); actions.push({ seat: p.actor, position: p.position, street: p.street, type: { f: 'fold', k: 'check', c: 'call', r: 'raise' }[word[0]], amount: Number(word.slice(1)) }) }
  const { positions, board: dealt } = spot.play({ ...base, actions: actions.map(({ type, amount }) => ({ type, amount })) })
  return { id, origin: 'import', kind, hero, dealer, sb, bb, ante, anteType, board: shared.slice(0, dealt.length), rules: { rakePercent: 0, rakeCapBB: 0, prizes: null, others: null, ...rules }, actions, marks: [], review: null,
    players: stacks.flatMap((before, seat) => before ? [{ seat, position: positions[seat], before, stack: before, cards: cards[seat] ? spot.cardsIn(cards[seat], 'The cards') : null }] : []), ...more }
}

// ------------------------------------------------------------------ solvers

const refused = (code, message) => Object.assign(new Refusal(code, message), { code })

/** The form of Solver.ask, with the real program behind it. At most two processes at the same time. */
class Real {
  constructor({ exe = EXE, most = 2 } = {}) { this.exe = exe; this.most = most; this.busy = 0; this.waiting = []; this.asked = []; this.build = null }
  status() { return { status: 'ready', text: 'Ready', version: '5.41', build: this.build, slots: this.most } }
  async ask({ args, wire, signal, deadline = Infinity, lane, most = 65536 }) {
    this.asked.push({ args, wire, lane, most })
    if (signal?.aborted) throw refused('aborted', 'The question was withdrawn')
    if (this.busy >= this.most) await new Promise((go) => this.waiting.push(go))
    this.busy++
    try { return await this.#run({ args, wire, signal, deadline, most }) } finally { this.busy--; this.waiting.shift()?.() }
  }
  #run({ args, wire, signal, deadline, most }) {
    return new Promise((resolve, reject) => {
      const child = spawn(this.exe, args, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true }), out = []; let size = 0, why = '', done = false, timer = null
      const end = (fn, x) => { if (done) return; done = true; clearTimeout(timer); signal?.removeEventListener('abort', stop); child.kill(); fn(x) }
      const stop = () => end(reject, refused('aborted', 'The question was withdrawn'))
      if (signal?.aborted) return stop()
      signal?.addEventListener('abort', stop, { once: true })
      if (deadline < Infinity) timer = setTimeout(() => end(reject, refused('late', 'The solver did not answer in time')), Math.max(0, deadline - performance.now()))
      child.on('error', () => end(reject, refused('crash', 'The solver could not be started')))
      child.stdin.on('error', () => {}); child.stderr.on('data', (x) => { why += x })
      child.stdout.on('data', (x) => { out.push(x); size += x.length; if (size > most) end(reject, refused('bad-reply', 'The solver answer was too long')) })
      child.on('close', (code) => { if (code) return end(reject, refused(code === 4 ? 'missing' : code === 2 || code === 3 ? 'refused-input' : 'crash', why.trim() || 'The solver stopped unexpectedly')); try { end(resolve, JSON.parse(Buffer.concat(out).toString())) } catch { end(reject, refused('bad-reply', 'The solver answer was not readable')) } })
      child.stdin.end(wire + '\n')
    })
  }
}

/** A solver that answers as a function tells it: reply(q, n) -> the answer (or a promise), or it throws. Like the real one it can be withdrawn at any time. */
class Told {
  constructor(reply, { slots = 4, build = 'told' } = {}) { this.reply = reply; this.slots = slots; this.build = build; this.asked = []; this.open = 0; this.most = 0 }
  status() { return { status: 'ready', text: 'Ready', version: '5.41', build: this.build, slots: this.slots } }
  async ask(q) {
    this.asked.push(q); this.open++; this.most = Math.max(this.most, this.open)
    try {
      if (q.signal?.aborted) throw refused('aborted', 'The question was withdrawn')
      return await Promise.race([(async () => this.reply(q, this.asked.length))(), new Promise((_, reject) => q.signal?.addEventListener('abort', () => reject(refused('aborted', 'The question was withdrawn')), { once: true }))])
    } finally { this.open-- }
  }
}

/** The numbers of a question to 5.41 or 5.40 as a situation, with what was asked for besides. */
function read(q) {
  const v = q.wire.split(' '), n = v.map(Number), sections = {}; let h = n
  if (q.args[0] !== '--live540') { for (let i = 0; i < v.length;) { const count = n[i + 1]; (sections[v[i]] ??= []).push(n.slice(i + 2, i + 2 + count)); i += 2 + count } h = sections.hand[0] }
  const [id, roll, seed, sb, bb, ante, kind, straddle, rake, cap, dealer, seat] = h, stacks = h.slice(12, 20), cards = h.slice(20, 22), board = h.slice(23, 23 + h[22]); let at = 23 + h[22], prizes = (sections.prizes?.[0] || []).map((x) => x / 100)
  if (q.args[0] === '--live540') { prizes = h.slice(at, at + 8).filter((x) => x > 0).map((x) => x / 100); sections.also = [h[at + 8] ? [h[at + 8]] : []]; at += 9 }
  const actions = Array.from({ length: h[at] }, (_, i) => { const [a, to] = h.slice(at + 1 + 2 * i, at + 3 + 2 * i); return { a, to } }), s = { kind: prizes.length ? 'tournament' : 'cash', sb, bb, ante, anteType: ante ? (kind ? 'big' : 'each') : 'none', straddle, rakePercent: rake / 10, rakeCapBB: cap / bb, prizes: prizes.length ? prizes : null, dealer, stacks, hero: seat, cards: cards[0] < 0 ? null : cards, board, actions: [] }
  for (const { a, to } of actions) { const { legal } = spot.play(s); s.actions.push(a === 2 ? { type: 'raise', amount: to } : { type: a ? (legal.canCheck ? 'check' : 'call') : 'fold' }) }
  return { id, roll, seed, sections, p: spot.play({ ...s, hero: null }) }
}
/**
 * The answer of the real program to a question in this form, with invented numbers. value({ type, amount }, p) gives what a choice is worth in chips (or 0.01 % of the prizes), hand(h, choice, p) the share per mille of a
 * choice for a starting hand, rare({ type, amount }, p) whether a raise that was asked for is one that the solver never makes itself; more: other fields of the answer. The choices are fold and call or check, the smallest and the largest raise, a size between, and what was asked for.
 */
function invented(q, { value = () => 0, share = null, rare = () => false, hand = (h, i) => i === 1 ? 1000 : 0, build = 'told', se = 1, ...more } = {}) {
  const old = q.args[0] === '--live539', n = old ? q.wire.split(' ').map(Number) : null, { id, roll, sections, p } = old ? { id: n[0] } : read(q); let legal, pot = p?.pot, also = sections?.also?.[0] || [], exact = false
  if (old) { const [, seat, board, bet, least] = n, rows = n.slice(7 + board), [stack, own] = rows.slice(4 * seat); exact = board === 5 && [0, 1, 2, 3, 4, 5, 6, 7].filter((i) => !rows[4 * i + 3]).length === 2; legal = { canCheck: own === bet, canRaise: least > 0, minRaiseTo: Math.min(least, stack + own), maxRaiseTo: stack + own }; pot = Array.from({ length: 8 }, (_, i) => rows[4 * i + 2]).reduce((a, b) => a + b, 0) } else ({ legal } = p)
  const list = [...(legal.canCheck ? ['check'] : ['fold', 'call']).map((type) => ({ type, amount: 0 })), ...(legal.canRaise ? [...new Set([legal.minRaiseTo, Math.round((legal.minRaiseTo + Math.min(legal.maxRaiseTo, 4 * legal.minRaiseTo)) / 2), legal.maxRaiseTo])].map((amount) => ({ type: 'raise', amount })) : [])]
  if (q.args[0] === '--node541') {
    const hands = p.street === 'preflop' ? 169 : 1326, all = Array.from({ length: hands }, (_, h) => h), row = () => all.map(() => 1000), old40 = (sections.want?.[0] || []).includes(3), wants = (sections.want?.[0] || []).includes(1)
    return { build, mode: 'node541', id, method: old40 ? 'learned 5.40' : 'learned', street: ['preflop', 'flop', 'turn', 'river'].indexOf(p.street), actor: p.actor, pot, toCall: p.toCall, minRaiseTo: legal.minRaiseTo, maxRaiseTo: legal.maxRaiseTo, utility: 'chips', gap: 0, choices: list, shares: list.map((c, i) => all.map((h) => hand(h, i, p))),
      ...(wants ? { values: list.map((c) => all.map((h) => value(c, p, h))) } : {}), ranges: Object.fromEntries(p.live.map((s) => [s, row()])), ms: 1, ...more }
  }
  const choices = list.map((c) => ({ ...c, value: value(c, p) })), best = choices.reduce((a, x) => x.value > a.value ? x : a), prize = old ? n.slice(-40, -32).some((x) => x > 0) : p.situation.prizes?.length > 0; let main = best
  if (!old) { choices.forEach((x) => { x.share = share ? share(x, p) : x === best ? 1000 : 0 }); let left = roll; main = choices.find((x) => (left -= x.share) < 0) }
  for (const x of also) if (!choices.some((c) => x === 1 ? c.type === 'call' : c.amount === x)) choices.push({ type: x === 1 ? 'call' : 'raise', amount: x === 1 ? 0 : x, share: 0, also: true, value: value({ type: x === 1 ? 'call' : 'raise', amount: x === 1 ? 0 : x }, p) })
  const answer = { build, id, type: main.type, amount: main.amount, utility: prize ? 'ICM' : 'chips', ms: 1, se }
  if (old) return { ...answer, continueEV: best.value, exact, extended: false, samples: exact ? 990 : 16384, choices, ...more }
  const assumed = Array.from({ length: 8 }, (_, i) => p.live.includes(i) && i !== p.actor ? 400 : -1)
  if (q.args[0] === '--live540') return { ...answer, mode: '5.40', roll, learned: true, extended: false, close: false, samples: choices.length === 1 ? 0 : 4096, choices, assumed, ...more }
  return { ...answer, mode: '5.41', roll, method: 'played', samples: 4096, gap: 0, learned: true, unknown: 0, choices: choices.map((x) => ({ ...x, se, learned: x.share, ...(x.also && x.type === 'raise' && rare(x, p) ? { rare: true } : {}) })), assumed, adapted: [], ...(prize ? { risk: 1.2 } : {}), ...more }
}

// ------------------------------------------------------------------ the other parts of the library

/** A file of the library when it is there, else the stand-in: so these tests use the real parts as soon as all of them are in one place. */
const real = (name, standIn) => fs.existsSync(path.join(__dirname, '../../app/service/library', name)) ? require('../../app/service/library/' + name) : standIn
const copy = (x) => JSON.parse(JSON.stringify(x))

/** The store in memory. What stands under the same folder and name is there again when it is opened a second time, like the file of the real one. */
class Shelf {
  static #disk = new Map(); #all
  constructor({ dir, name, most = Infinity, short = (x) => x } = {}) {
    const place = dir + '/' + name, before = Shelf.#disk.get(place); this.most = most; this.short = short; this.problem = null
    this.#all = new Map([...before ?? []].map(([id, x]) => [id, this.#entry(x.record)])); Shelf.#disk.set(place, this.#all)
  }
  #entry(record) { const r = copy(record); return { record: r, short: this.short(copy(r)) } }
  get count() { return this.#all.size }
  has(id) { return this.#all.has(id) }
  list() { return [...this.#all.values()].map((x) => x.short).reverse() }
  brief(id) { return this.#all.get(id)?.short ?? null }
  get(id) { return this.#all.has(id) ? copy(this.#all.get(id).record) : null }
  put(record) { let id = record.id, n = this.count; while (!id || (!record.id && this.has(id))) id = (++n).toString(16).padStart(8, '0'); if (!this.has(id) && this.count >= this.most) throw new UserError('library-full', 'The study library is full.'); this.#all.set(id, this.#entry({ ...record, id })); return id }
  change(id, fields) { if (!this.has(id)) return null; this.#all.set(id, this.#entry({ ...this.get(id), ...fields, id })); return this.get(id) }
  remove(ids) { return ids.filter((id) => this.#all.delete(id)).length }
  async flush() {} async idle() {} async close() {}
}
class Row {
  #jobs = new Map(); #work = Promise.resolve(); #next = 0
  add({ what, text, work }) {
    const id = 'job' + ++this.#next, job = { id, what, text, state: 'waiting', progress: 0, stop: new AbortController(), said: [] }; this.#jobs.set(id, job)
    this.#work = this.#work.then(async () => {
      if (job.stop.signal.aborted) { job.state = 'cancelled'; return }
      job.state = 'running'
      try { job.result = await work({ signal: job.stop.signal, progress: (part, said) => { job.progress = part; if (said) { job.text = said; job.said.push(said) } } }); job.state = job.stop.signal.aborted ? 'cancelled' : 'done' } catch (e) { job.state = job.stop.signal.aborted ? 'cancelled' : 'failed'; job.error = e }
    })
    return id
  }
  state(id) { const x = this.#jobs.get(id); return x ? { state: x.state, text: x.text, progress: x.progress } : null }
  result(id) { const x = this.#jobs.get(id); if (x?.state === 'failed') throw x.error; return x?.state === 'done' ? x.result : null }
  cancel(id) { this.#jobs.get(id)?.stop.abort(); return true }
  halt() { for (const id of this.#jobs.keys()) this.cancel(id); return this.idle() }
  idle() { return this.#work }
}
/** Text to weights: "QQ+, AKs:0.5, KhQh", or "random" for all hands (only what these tests need). */
function readRange(text) {
  const R = '23456789TJQKA', S = 'cdhs', weights = new Float64Array(1326), put = (a, b, w) => { const [x, y] = a > b ? [a, b] : [b, a]; weights[x * (x - 1) / 2 + y] = w }
  for (const item of text.split(',').map((x) => x.trim()).filter(Boolean)) {
    if (item === 'random') { weights.fill(1); continue }
    const [, hand, plus, w = '1'] = /^([2-9TJQKA][cdhs]?[2-9TJQKA][cdhs]?[so]?)(\+)?(?::([\d.]+))?$/.exec(item) || (() => { throw new UserError('bad-range', '"' + item + '" is not a hand.') })()
    if (/[cdhs]/.test(hand[1])) { put(R.indexOf(hand[0]) * 4 + S.indexOf(hand[1]), R.indexOf(hand[2]) * 4 + S.indexOf(hand[3]), Number(w)); continue }
    const a = R.indexOf(hand[0]), b = R.indexOf(hand[1]), kind = hand[2]
    for (let i = 0; i < (plus ? 13 : 1); i++) { const x = a === b ? a + i : a, y = b + i; if (x > 12 || (a !== b && y >= a)) break; for (let s = 0; s < 4; s++) for (let t = 0; t < 4; t++) if (x === y ? s < t : !kind || (s === t) === (kind === 's')) put(x * 4 + s, y * 4 + t, Number(w)) }
  }
  return { weights, text }
}

/** The study part with everything around it. hands: a list of hands of the library; dir: the folder of an earlier one, for a new start of the app with the same library (keep: it is not deleted at the end). */
function library(solver, { hands = [], most, log = [], dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eightmax-study-')), keep = false } = {}) {
  const { Jobs } = real('jobs.js', { Jobs: Row }), stores = [], jobs = new Jobs()
  const store = (name, o) => { const { Store } = real('store.js', { Store: Shelf }), s = new Store({ dir, name, ...o, ...(most ? { most } : {}) }); stores.push(s); return s }
  const list = new Map(hands.map((h) => [h.id, h])), changed = []
  const ctx = { dir, solver, jobs, store, UserError, log: (x) => log.push(x), changed() {}, parts: { ranges: { readRange }, hands: { get: (id) => list.has(id) ? copy(list.get(id)) : null, change: (id, fields) => { changed.push([id, copy(fields)]); if (fields.review) assert.deepEqual(reviewOf(copy(fields.review), list.get(id).actions), copy(fields.review), 'a file with this hand brings the whole review back: a new field needs its place in beside.js'); list.set(id, { ...list.get(id), ...copy(fields) }); return copy(list.get(id)) } } } }
  const study = require('../../app/service/library/study.js').create(ctx); ctx.parts.study = study
  const call = async (name, body = {}) => study.routes[name](name.startsWith('GET') ? new URLSearchParams(body) : body)
  /** Waits for a job and returns what it found, as the page would see it. */
  const finished = async ({ job }) => { for (;;) { const x = await call('GET /api/library/calculation', { id: job }); if (!x.job) return x; await new Promise((go) => setTimeout(go, 5)) } }
  return { ctx, study, jobs, stores, call, finished, log, changed, hand: (id) => list.get(id), async close() { await jobs.halt(); await study.close(); for (const s of stores) await s.close(); if (!keep) fs.rmSync(dir, { recursive: true, force: true }) } }
}

module.exports = { inputs, needs, EXE, GAMES, games, hands, story, rulesOf, libraryHand, Real, Told, read, invented, library, readRange, Luck, refused, UserError, Refusal }
