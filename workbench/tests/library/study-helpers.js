'use strict'
// What the tests of the study part share: hands of the simulator in the form of the library, a solver that starts the real program, one that answers as it is told,
// and small stand-ins for the parts of the library that belong to others (store, jobs, hands, ranges). Their forms are those of the agreement between the parts.
const { spawn } = require('node:child_process'), path = require('node:path')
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

module.exports = { inputs, needs, EXE, GAMES, games, hands, rulesOf, libraryHand, Real, Luck, refused, UserError, Refusal }
