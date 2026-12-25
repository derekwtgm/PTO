'use strict'
// What the tests of the study part share: hands of the simulator in the form of the library, a solver that starts the real program, one that answers as it is told,
// and small stand-ins for the parts of the library that belong to others (store, jobs, hands, ranges). Their forms are those of the agreement between the parts.
const { spawn } = require('node:child_process'), fs = require('node:fs'), os = require('node:os'), path = require('node:path')
const { GameTable } = require('../../app/service/table.js'), { payoutsOf, PRIZES } = require('../../app/service/config.js'), { UserError, Refusal } = require('../../app/service/errors.js')
const { play, Luck } = require('../core/hands.js')

const inputs = process.env.EMW_INPUTS, windows = process.platform === 'win32'
const needs = { skip: inputs ? false : 'EMW_INPUTS is not set' }
const EXE = inputs && path.join(inputs, windows ? 'windows' : 'linux', windows ? 'mwcli.exe' : 'mwcli')

// ------------------------------------------------------------------ hands

/** Every line that a table asks a solver, in the order of the actions. */
const asked = [], { issue } = GameTable.prototype
GameTable.prototype.issue = function (...a) { const ticket = issue.apply(this, a); asked.push(ticket.wire); return ticket }

/** The rules of a game as the library keeps them with a hand. straddle: what is posted when the player has enough chips for it. */
const rulesOf = (c) => ({ rakePercent: c.mode === 'cash' ? c.rake : 0, rakeCapBB: c.mode === 'cash' ? c.rakeCap : 0, prizes: c.mode === 'tournament' && payoutsOf(c) ? (c.payouts === 'own' ? c.prizes : PRIZES[c.payouts]).slice() : null, others: null, straddle: c.mode === 'cash' && c.straddle ? 200 : 0 })
/** The record of the history as a hand of the library (design 3.1). */
const libraryHand = (h, config, id = '00000001') => ({ ...h, id, origin: 'simulator', title: '', note: '', tags: [], star: false, addedAt: 1, playedAt: h.startedAt, kind: config.mode === 'tournament' ? 'tournament' : 'cash', rules: rulesOf(config), hero: h.you, marks: [], review: null })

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

// ------------------------------------------------------------------ the other parts of the library

/** A file of the library when it is there, else the stand-in: so these tests use the real parts as soon as all of them are in one place. */
const real = (name, standIn) => fs.existsSync(path.join(__dirname, '../../app/service/library', name)) ? require('../../app/service/library/' + name) : standIn
const copy = (x) => JSON.parse(JSON.stringify(x))

class Shelf {
  #all = new Map(); #next = 0
  constructor({ most = Infinity } = {}) { this.most = most; this.problem = null }
  get count() { return this.#all.size }
  list() { return [...this.#all.values()].reverse() }
  get(id) { return this.#all.has(id) ? copy(this.#all.get(id)) : null }
  put(record) { const id = record.id ?? (++this.#next).toString(16).padStart(8, '0'); if (!this.#all.has(id) && this.count >= this.most) throw new UserError('library-full', 'The study library is full.'); this.#all.set(id, copy({ ...record, id })); return id }
  change(id, fields) { if (!this.#all.has(id)) return null; this.#all.set(id, copy({ ...this.#all.get(id), ...fields, id })); return this.get(id) }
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
/** Text to weights: "QQ+, AKs:0.5, KhQh" (only what these tests need). */
function readRange(text) {
  const R = '23456789TJQKA', S = 'cdhs', weights = new Float64Array(1326), put = (a, b, w) => { const [x, y] = a > b ? [a, b] : [b, a]; weights[x * (x - 1) / 2 + y] = w }
  for (const item of text.split(',').map((x) => x.trim()).filter(Boolean)) {
    const [, hand, plus, w = '1'] = /^([2-9TJQKA][cdhs]?[2-9TJQKA][cdhs]?[so]?)(\+)?(?::([\d.]+))?$/.exec(item) || (() => { throw new UserError('bad-range', '"' + item + '" is not a hand.') })()
    if (/[cdhs]/.test(hand[1])) { put(R.indexOf(hand[0]) * 4 + S.indexOf(hand[1]), R.indexOf(hand[2]) * 4 + S.indexOf(hand[3]), Number(w)); continue }
    const a = R.indexOf(hand[0]), b = R.indexOf(hand[1]), kind = hand[2]
    for (let i = 0; i < (plus ? 13 : 1); i++) { const x = a === b ? a + i : a, y = b + i; if (x > 12 || (a !== b && y >= a)) break; for (let s = 0; s < 4; s++) for (let t = 0; t < 4; t++) if (x === y ? s < t : !kind || (s === t) === (kind === 's')) put(x * 4 + s, y * 4 + t, Number(w)) }
  }
  return { weights, text }
}

/** The study part with everything around it. hands: a list of hands of the library. */
function library(solver, { hands = [], most, log = [] } = {}) {
  const { Jobs } = real('jobs.js', { Jobs: Row }), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eightmax-study-')), stores = [], jobs = new Jobs()
  const store = (name, o) => { const { Store } = real('store.js', { Store: Shelf }), s = new Store({ dir, name, ...o, ...(most ? { most } : {}) }); stores.push(s); return s }
  const list = new Map(hands.map((h) => [h.id, h])), changed = []
  const ctx = { dir, solver, jobs, store, UserError, log: (x) => log.push(x), changed() {}, parts: { ranges: { readRange }, hands: { get: (id) => list.has(id) ? copy(list.get(id)) : null, change: (id, fields) => { changed.push([id, copy(fields)]); list.set(id, { ...list.get(id), ...copy(fields) }); return copy(list.get(id)) } } } }
  const study = require('../../app/service/library/study.js').create(ctx); ctx.parts.study = study
  const call = async (name, body = {}) => study.routes[name](name.startsWith('GET') ? new URLSearchParams(body) : body)
  /** Waits for a job and returns what it found, as the page would see it. */
  const finished = async ({ job }) => { for (;;) { const x = await call('GET /api/library/calculation', { id: job }); if (!x.job) return x; await new Promise((go) => setTimeout(go, 5)) } }
  return { ctx, study, jobs, call, finished, log, changed, hand: (id) => list.get(id), async close() { await jobs.halt(); await study.close(); for (const s of stores) await s.close(); fs.rmSync(dir, { recursive: true, force: true }) } }
}

module.exports = { inputs, needs, EXE, GAMES, games, hands, rulesOf, libraryHand, Real, Told, library, readRange, Luck, refused, UserError, Refusal }
