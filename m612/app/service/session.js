'use strict'
// Plays the simulator: one to ten tables, every seat decided by the solver.
// States: idle -> checking -> running <-> paused -> stopped; emergency from anywhere, until reset.
const { EventEmitter } = require('node:events')
const { randomUUID, randomInt } = require('node:crypto')
const { GameTable } = require('./table.js')
const { LIMIT_MS, inBlinds, unbet } = require('./decision.js')
const { UserError, Refusal, SyncError } = require('./errors.js')

const STEPS = [1, 2, 4, 6, 8, 10]
const STEP_LIMIT_MS = 60000
const PAUSES = Object.freeze({ relaxed: 1500, normal: 700, fast: 150, max: 0 })   // ms between two actions at a table
const RETRIES = 2
const defaults = Object.freeze({ tables: 4, mode: 'practice', seats: 8, stackBB: 25, speed: 'normal', blinds: 'fixed', payouts: 'winner', seed: null })

function validateConfig(input = {}) {
  const c = { ...defaults }, no = (message) => { throw new UserError('bad-setting', message) }
  if (!input || typeof input !== 'object' || Array.isArray(input)) no('The settings could not be read. Please choose them again.')
  for (const k of Object.keys(defaults)) if (input[k] !== undefined) c[k] = input[k]
  const oneOf = (k, list, text) => { if (!list.includes(c[k])) no(text) }
  if (!Number.isInteger(c.tables) || c.tables < 1 || c.tables > 10) no('Choose between 1 and 10 tables.')
  oneOf('mode', ['practice', 'tournament'], 'Choose practice hands or a tournament.')
  oneOf('seats', [6, 8], 'Choose 6 or 8 players for each table.')
  oneOf('speed', Object.keys(PAUSES), 'Choose one of the four speeds.')
  oneOf('blinds', ['fixed', 'rising'], 'Choose fixed or rising blinds.')
  oneOf('payouts', ['winner', 'top3'], 'Choose who gets a prize: the winner, or the top three.')
  const [least, most] = c.mode === 'practice' ? [2.1, 10000] : [10, 1000]
  if (typeof c.stackBB !== 'number' || !(c.stackBB >= least && c.stackBB <= most)) no('Choose a starting stack from ' + least + ' to ' + most.toLocaleString('en-US') + ' big blinds.')
  c.stackBB = Math.round(c.stackBB * 100) / 100
  if (c.seed !== null && !(Number.isInteger(c.seed) && c.seed > 0 && c.seed < 2 ** 32)) no('The number for repeating the same cards must be a whole number from 1 to 4,294,967,295.')
  return c
}

/** Times of the decisions that were played, over the whole session. An answer after the limit is never played, so it never gets here. */
class Timing {
  #steps = new Uint32Array(LIMIT_MS + 1)            // how many decisions took 0, 1, 2 ... milliseconds: exact enough, and as small after a million decisions
  constructor(newest = 0) { this.newest = newest; this.count = 0; this.last = null; this.max = null; this.recent = [] }
  add(ms) {
    this.count++; this.last = ms; this.max = Math.max(this.max ?? 0, ms); this.#steps[Math.min(LIMIT_MS, Math.max(0, Math.round(ms)))]++
    this.recent.push(ms); if (this.recent.length > this.newest) this.recent.shift()
  }
  /** The time in which this share of all decisions was made, in whole milliseconds. */
  within(share) {
    if (!this.count) return null
    let left = Math.max(1, Math.ceil(this.count * share)), ms = -1
    while (left > 0) left -= this.#steps[++ms]
    return ms
  }
  view() { return { count: this.count, last: this.last, p50: this.within(0.5), p95: this.within(0.95), max: this.max } }
}

const READY_AGAIN = Object.freeze({ code: 'ready-again', text: 'The solver is ready again. Press Resume to go on.' })
const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's')
const emptyTotals = () => ({ hands: 0, decisions: 0, confirmed: 0, late: 0, refused: 0, retries: 0, tournaments: 0 })

class Session extends EventEmitter {
  #solver; #history; #now; #clock; #stepLimit
  #state = 'idle'; #reason = null; #run = null; #lastId = 0

  constructor({ solver, history, now = () => performance.now(), clock = Date.now, stepLimit = STEP_LIMIT_MS }) {
    super()
    this.#solver = solver; this.#history = history; this.#now = now; this.#clock = clock; this.#stepLimit = stepLimit
  }

  get state() { return this.#state }
  get playing() { return this.#state === 'checking' || this.#state === 'running' }
  /** over: answers that came after the limit. recent: the newest times, for the chart. */
  get latency() { const { timing, totals } = this.#run || { timing: new Timing(), totals: emptyTotals() }; return { ...timing.view(), over: totals.late, limit: LIMIT_MS, recent: timing.recent.slice() } }

  /** The numbers of this session for its files and downloads, or null without one. */
  summary() {
    const run = this.#run
    return run && { totals: { ...run.totals }, playedMs: this.#played(run), decisionTimes: { ...run.timing.view(), over: run.totals.late, limit: LIMIT_MS }, audited: this.#audited(run) }
  }

  // ---- buttons

  start(input) {
    if (this.#state === 'emergency') throw new UserError('emergency', 'The emergency stop is still active. Press Reset first, then Start.')
    if (this.playing || this.#state === 'paused') throw new UserError('already-playing', 'Tables are already open. Press Stop first if you want to start again.')
    const config = validateConfig(input)
    this.#needSolver()
    const run = { id: randomUUID(), config, seed: config.seed ?? randomInt(1, 2 ** 32 - 1), over: false, step: -1, stepTimer: null, startedAt: this.#clock(), playedMs: 0, since: null, totals: emptyTotals(), timing: new Timing(2000) }
    run.steps = [...STEPS.filter((n) => n < config.tables), config.tables]
    run.tables = Array.from({ length: config.tables }, (_, i) => ({ id: i + 1, game: new GameTable({ id: i + 1, config, seed: run.seed }), step: null, status: 'waiting', text: '', held: null, renew: false, failures: 0, abort: null, sleep: null, wakers: [],
      stats: { hands: 0, decisions: 0, late: 0, refused: 0, retries: 0 }, timing: new Timing(), handStarted: null }))
    this.#run = run; this.#reason = null
    this.#history.begin({ id: run.id, source: 'simulator', startedAt: run.startedAt, seed: run.seed, config })
    this.#state = 'checking'; run.since = this.#now()
    this.#openNext(run)
    return run.id
  }

  pause(code = 'user', text = 'You pressed Pause.') {
    if (!this.playing) throw new UserError('not-playing', 'Nothing is being played right now.')
    this.#freeze(); this.#reason = { code, text }
    this.#history.event({ code: 'paused:' + code, text })
    this.#go('paused')
  }

  resume() {
    if (this.#state !== 'paused') throw new UserError('not-paused', 'There is no paused session to continue.')
    this.#needSolver()
    const run = this.#run, unfinished = !this.#checked(run)
    if (unfinished || run.tables.every((t) => t.held)) for (const t of run.tables) if (t.held) this.#unhold(t)
    this.#reason = null
    this.#history.event({ code: 'resumed', text: 'Play goes on' })
    this.#go(unfinished ? 'checking' : 'running')
    if (unfinished) this.#limitStep(run)
    for (const t of run.tables) this.#rouse(t)
  }

  stop(code = 'user', text = 'You pressed Stop.') {
    if (!this.playing && this.#state !== 'paused') throw new UserError('not-playing', 'Nothing is being played right now.')
    this.#end('stopped', { code, text })
  }

  /** Stops everything at once and stays stopped until reset. Never refuses. */
  emergency(source = 'dashboard') {
    const from = { hotkey: 'the keys Ctrl+Alt+F12', launcher: 'the button in the small EightMax window', dashboard: 'the dashboard' }[source] || source
    if (this.#state !== 'emergency') this.#end('emergency', { code: 'emergency', text: 'Emergency stop from ' + from + '. Nothing plays until you press Reset.' })
    this.#solver.killAll()
  }

  reset() {
    if (this.#state !== 'emergency') throw new UserError('no-emergency', 'There is no emergency stop to reset.')
    this.#run = null; this.#reason = null; this.#go('idle')
  }

  hold(id) {
    const t = this.#table(id)
    if (this.#state !== 'running') throw new UserError('not-running', this.#state === 'checking' ? 'A table can be held as soon as all tables are open.' : 'A table can be held only while the tables are playing.')
    if (t.held) throw new UserError('already-held', 'Table ' + id + ' is already on hold.')
    this.#hold(this.#run, t, 'user', 'You put this table on hold.')
  }

  release(id) {
    const t = this.#table(id)
    if (!this.playing && this.#state !== 'paused') throw new UserError('not-playing', 'The session has ended. Press Start to play again.')
    if (!t.held) throw new UserError('not-held', 'Table ' + id + ' is not on hold.')
    this.#unhold(t); this.#rouse(t); this.emit('change')
  }

  setSpeed(speed) {
    if (!Object.hasOwn(PAUSES, speed)) throw new UserError('bad-setting', 'Choose one of the four speeds.')
    if (!this.#run || this.#run.over) throw new UserError('not-playing', 'Nothing is being played right now.')
    this.#run.config = { ...this.#run.config, speed }
    for (const t of this.#run.tables) if (t.sleep) this.#rouse(t)
    this.emit('change')
  }

  // ---- state changes

  #go(state) {
    const run = this.#run, now = this.#now()
    this.#state = state
    if (run) {
      if (this.playing) run.since ??= now
      else if (run.since !== null) { run.playedMs += now - run.since; run.since = null }
    }
    this.emit('change')
  }

  /** From this moment no ticket is worth anything and no solver process of ours is left running. */
  #freeze() {
    clearTimeout(this.#run.stepTimer)
    for (const t of this.#run.tables) { t.game.discard(); t.abort?.abort(); t.abort = null }
  }

  #end(state, reason) {
    const run = this.#run
    if (run && !run.over) {
      run.over = true; this.#freeze()
      this.#reason = reason; this.#go(state)
      this.#history.event({ code: state, text: reason.text })
      this.#history.end(this.summary())
      for (const t of run.tables) this.#rouse(t)       // so that the loops see the end
    } else { this.#reason = reason; this.#go(state) }
  }

  #needSolver() {
    const s = this.#solver.status()
    if (s.status !== 'ready') throw new UserError('solver-' + s.status, s.status === 'starting' ? 'The solver is still starting. Please try again in a moment.' : s.text)
  }

  #table(id) {
    const t = this.#run && this.#run.tables[id - 1]
    if (!Number.isInteger(id) || !t) throw new UserError('no-table', 'This table is not open.')
    return t
  }

  // ---- opening the tables step by step

  #checked(run) { return run.passed === true }

  #openNext(run) {
    run.step++
    const upTo = run.steps[run.step]
    const opened = run.tables.slice(0, upTo).filter((t) => t.step === null)
    for (const t of opened) Object.assign(t, { step: run.step, status: 'dealing', text: 'Dealing the first hand' })
    this.#limitStep(run)
    for (const t of opened) this.#play(run, t)
    this.emit('change')
  }

  #limitStep(run) {
    clearTimeout(run.stepTimer)
    run.stepTimer = setTimeout(() => {
      if (this.#run !== run || this.#state !== 'checking') return
      const slow = run.tables.filter((t) => t.step === run.step && !this.#stepDone(run, t)).map((t) => t.id)
      this.pause('check-too-slow', 'The check of table ' + slow.join(', ') + ' took too long, so no more tables were opened. Close other programs or choose fewer tables, then press Resume.')
    }, this.#stepLimit)
  }

  /** Table 1 has to finish a whole hand; every table opened later needs two confirmed actions or a finished hand. */
  #stepDone(run, t) { return t.stats.hands >= 1 || (run.step > 0 && t.stats.decisions >= 2) }

  #progress(run) {
    if (this.#state !== 'checking' || run.tables.some((t) => t.held)) return
    if (!run.tables.every((t) => t.step !== run.step || this.#stepDone(run, t))) return
    if (run.step < run.steps.length - 1) return this.#openNext(run)
    clearTimeout(run.stepTimer); run.passed = true
    this.#history.event({ code: 'checked', text: 'All tables passed their check' })
    this.#go('running')
  }

  // ---- one table

  async #play(run, t) {
    while (!run.over) {
      try {
        if (!this.playing || t.held) await new Promise((resolve) => t.wakers.push(resolve))
        else if (t.game.playing) await this.#turn(run, t)
        else await this.#deal(run, t)
      } catch (e) {
        if (run.over) return
        const sync = e instanceof SyncError
        this.#hold(run, t, sync ? 'sync' : 'internal', (sync ? e.message : 'Something unexpected happened at this table: ' + e.message) + '. "Try again" starts this table with a new hand.', true)
      }
    }
  }

  async #deal(run, t) {
    if (t.renew) { t.game.renew(); t.renew = false }
    if (t.game.deal() === 'won') {
      run.totals.tournaments++
      this.#show(t, 'result', 'Seat ' + (t.game.lastWinner + 1) + ' wins the tournament')
      this.#history.event({ code: 'tournament', table: t.id, text: t.text })
      return this.#rest(t, 3)
    }
    t.handStarted = this.#clock()
    if (!t.game.playing) return this.#handDone(run, t)
    this.#show(t, 'dealing', 'Dealing hand ' + t.game.handNo)
    return this.#rest(t, 0.5)
  }

  async #turn(run, t) {
    const g = t.game, began = this.#now(), id = this.#lastId = this.#lastId % 2000000000 + 1
    const ticket = g.issue(id, began), abort = t.abort = new AbortController()
    this.#show(t, 'thinking', g.position(ticket.seat) + ' is thinking')
    let answer
    try { answer = await this.#solver.decide({ id, wire: ticket.wire, signal: abort.signal, deadline: ticket.expires }) } catch (e) {
      if (t.abort === abort) { t.abort = null; g.discard() }
      if (e.code !== 'aborted' && this.playing && !t.held && !run.over) this.#trouble(run, t, e.code, e.message)
      return
    }
    if (t.abort === abort) t.abort = null
    // From here to the end of commit nothing else can run: a pause, a stop or a hold comes either before or after it.
    if (abort.signal.aborted || run.over || !this.playing || t.held) return
    let d
    try { d = g.commit(ticket, answer, this.#now()) } catch (e) {
      if (!(e instanceof Refusal)) throw e
      g.discard()
      return this.#trouble(run, t, e.code, e.message)
    }
    t.failures = 0; t.stats.decisions++; run.totals.decisions++; run.totals.confirmed++
    t.timing.add(d.ms); run.timing.add(d.ms)
    this.#history.add({ time: this.#clock(), source: 'simulator', session: run.id, table: t.id, hand: g.handNo, ...d })
    this.#show(t, 'acting', d.position + ' ' + said(d))
    if (!g.playing) return this.#handDone(run, t)
    this.#progress(run)
    return this.#rest(t, 1)
  }

  #handDone(run, t) {
    const g = t.game, r = g.result
    t.stats.hands++; run.totals.hands++
    this.#history.hand({ source: 'simulator', session: run.id, table: t.id, hand: g.handNo, startedAt: t.handStarted, endedAt: this.#clock(), bb: g.t.blinds.bb, board: g.t.board.slice(), pot: g.t.awards.reduce((a, b) => a + b, 0),
      players: g.t.players.map((p, seat) => ({ seat, position: g.positions[seat] || null, cards: p.cards.slice(), stack: p.stack })).filter((p) => p.cards.length), actions: g.actions.map((a) => ({ ...a })), winners: r.winners, showdown: r.showdown, text: r.text })
    this.#show(t, 'result', r.text)
    this.#progress(run)
    return this.#rest(t, 2)
  }

  /** An answer that could not be used. New tickets are tried a limited number of times, then this table waits for the user. */
  #trouble(run, t, code, message) {
    if (code === 'missing' || code === 'blocked' || code === 'not-ready') return this.pause('solver-' + code, message)
    const late = code === 'late' || code === 'expired', kind = late ? 'late' : 'refused'
    t.stats[kind]++; run.totals[kind]++; t.failures++
    this.#history.event({ code: kind + ':' + code, table: t.id, text: message })
    if (t.failures <= RETRIES) { t.stats.retries++; run.totals.retries++; return this.emit('change') }
    this.#hold(run, t, late ? 'too-slow' : 'solver', late ? 'The solver was too slow three times in a row. Close other programs or play fewer tables, then choose "Try again".'
      : 'The solver gave no usable answer three times in a row (' + message + '). Choose "Try again". If it happens again, open "Check & repair".')
  }

  #hold(run, t, code, text, renew = false) {
    t.held = { code, text, canRetry: true }; t.renew ||= renew; t.failures = 0
    t.game.discard(); t.abort?.abort(); t.abort = null
    this.#history.event({ code: 'held:' + code, table: t.id, text })
    if (this.#state === 'checking') return this.pause('check-failed', 'Table ' + t.id + ' did not pass its check, so no more tables were opened. ' + text)
    if (this.playing && run.tables.every((x) => x.held)) return this.pause('all-held', 'Every table is on hold, so play was paused. Press Resume to try all tables again.')
    this.emit('change')
  }

  #unhold(t) {
    this.#history.event({ code: 'released', table: t.id, text: 'Table ' + t.id + ' tries again' })
    t.held = null; t.failures = 0
    if (t.renew) { t.game.renew(); t.renew = false }
  }

  #show(t, status, text) { t.status = status; t.text = text; this.emit('change') }

  /** The pause between two actions. Always gives other work a turn, also at top speed. */
  #rest(t, share) {
    if (!this.playing || t.held) return undefined
    const pause = PAUSES[this.#run.config.speed], ms = share * (this.#state === 'checking' ? Math.min(pause, PAUSES.fast) : pause)
    return new Promise((resolve) => {
      if (ms <= 0) return setImmediate(resolve)
      t.sleep = { resolve, timer: setTimeout(() => { t.sleep = null; resolve() }, ms) }
    })
  }

  #rouse(t) {
    if (t.sleep) { clearTimeout(t.sleep.timer); const { resolve } = t.sleep; t.sleep = null; resolve() }
    for (const wake of t.wakers.splice(0)) wake()
  }

  // ---- what the dashboard shows (SPEC.md section 6)

  #played(run) { return Math.round(run.playedMs + (run.since !== null ? this.#now() - run.since : 0)) }

  #audited(run) {
    const sum = {}
    for (const t of run.tables) for (const [k, v] of Object.entries(t.game.audited)) sum[k] = (sum[k] || 0) + v
    return sum
  }

  #text() {
    const run = this.#run, held = run ? run.tables.filter((t) => t.held).length : 0
    switch (this.#state) {
      case 'idle': return 'Ready to start'
      case 'checking': return run.step === 0 ? 'Checking table 1' : 'Opening ' + plural(run.config.tables, 'table')
      case 'running': return plural(run.tables.length - held, 'table') + ' playing' + (held ? ', ' + held + ' on hold' : '')
      case 'paused': return 'Paused'
      case 'stopped': return 'Stopped'
      default: return 'Emergency stop'
    }
  }

  #step() {
    const run = this.#run
    if (!run || run.passed || !(this.playing || this.#state === 'paused')) return null
    const open = run.steps[run.step], next = run.steps[run.step + 1] ?? null
    return { open, next, target: run.config.tables, text: next === null ? 'Checking ' + plural(open, 'table') : 'Checking ' + plural(open, 'table') + ' before opening more' }
  }

  #tableView(t) {
    const quiet = this.#state === 'paused' ? 'paused' : this.playing ? null : 'stopped', time = t.timing.view()
    const [status, text] = t.held && quiet !== 'stopped' ? ['held', 'On hold'] : t.step === null ? ['waiting', quiet === 'stopped' ? 'Not opened' : 'Opens after the check of the other tables'] : quiet ? [quiet, quiet === 'paused' ? 'Paused' : t.game.result && !t.game.playing ? t.game.result.text : 'Stopped'] : [t.status, t.text]
    return { id: t.id, status, text, held: t.held, ...t.game.view(), stats: { ...t.stats, p50: time.p50, p95: time.p95 } }
  }

  view() {
    const run = this.#run, ready = this.#solver.status().status === 'ready', paused = this.#state === 'paused', open = this.playing || paused
    return {
      session: { id: run ? run.id : null, state: this.#state, text: this.#text(), reason: paused && ready && this.#reason.code.startsWith('solver-') ? READY_AGAIN : this.#reason,
        can: { start: ready && !open && this.#state !== 'emergency', pause: this.playing, resume: paused && ready, stop: open, emergency: this.#state !== 'emergency', reset: this.#state === 'emergency' },
        config: run ? { ...run.config, seed: run.seed } : null, step: this.#step(), startedAt: run ? run.startedAt : null, playedMs: run ? this.#played(run) : 0,
        totals: run ? { ...run.totals } : emptyTotals(), p50: run ? run.timing.within(0.5) : null, audited: run ? this.#audited(run) : null },
      tables: run ? run.tables.map((t) => this.#tableView(t)) : [],
    }
  }
}

/** "raises to 2.5 BB", "bets 3.0 BB", "calls 1.0 BB", "is all-in with 25.0 BB", "folds", "checks" */
function said(d) {
  const bb = (x) => inBlinds(x, d.bb)
  if (d.type === 'fold') return 'folds'
  if (d.type === 'check') return 'checks'
  if (d.allIn) return (d.type === 'call' ? 'calls all-in with ' : 'goes all-in to ') + bb(d.type === 'call' ? d.paid : d.amount)
  return d.type === 'call' ? 'calls ' + bb(d.paid) : (unbet(d) ? 'bets ' : 'raises to ') + bb(d.amount)
}

module.exports = { Session, Timing, defaults, validateConfig, said, STEPS, PAUSES, UserError }
