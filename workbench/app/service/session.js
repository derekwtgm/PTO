'use strict'
// Plays the simulator: one to ten tables, every seat decided by the solver, or one table with the user in seat 1.
// States: idle -> checking -> running <-> paused -> stopped; emergency from anywhere, until reset.
const { EventEmitter } = require('node:events')
const { randomUUID, randomInt } = require('node:crypto')
const { GameTable } = require('./table.js')
const { LIMIT_MS, ASLEEP_MS, PRIZE_POOL, choicesShown, noiseOf, held, asMade, OFTEN, SMALL, calculated, inBlinds, unbet } = require('./decision.js'), { chipValue } = require('./worth.js')
const { READ, NEWEST } = require('./versions.js')
const { PAUSES, defaults, validateConfig } = require('./config.js')
const { UserError, Refusal, SyncError } = require('./errors.js')

const STEPS = [1, 2, 4, 6, 8, 10]
const STEP_LIMIT_MS = 60000
const RETRIES = 2
const LIGHTER = 2, CALM = [20, 640]     // at most so many steps less than usual 5.41 calculates at a table; after so many decisions in time it calculates more again, at first and at most
const THINK_MS = 5000                    // for the solver when nobody waits for its move: help for the user, review of a decision, what a finished hand says about the players
const EFFORT = 3                         // so much is calculated for help and review; 2 is the usual at a table
const REVIEW_MS = 3000                   // so long a finished hand waits for its last review

/**
 * Times of the decisions that were played, over the whole session: how long each table had to wait for its decision, through all tries. An answer after the limit is never played, but the decision that
 * comes after it has waited for it all the same, so there are times above the limit.
 */
class Timing {
  #steps = new Uint32Array(LIMIT_MS + 1)            // how many decisions took 0, 1, 2 ... milliseconds: exact enough, and as small after a million decisions
  #long = []                                        // the times above the limit in whole milliseconds, the shortest first
  constructor(newest = 0) { this.newest = newest; this.count = 0; this.last = null; this.max = null; this.recent = [] }
  /** How many decisions took longer than the limit. */
  get over() { return this.#long.length }
  add(ms) {
    const whole = Math.max(0, Math.round(ms))
    this.count++; this.last = ms; this.max = Math.max(this.max ?? 0, ms)
    if (whole <= LIMIT_MS) this.#steps[whole]++; else { let i = this.#long.length; while (i && this.#long[i - 1] > whole) i--; this.#long.splice(i, 0, whole) }
    this.recent.push(ms); if (this.recent.length > this.newest) this.recent.shift()
  }
  /** The time in which this share of all decisions was made, in whole milliseconds. */
  within(share) {
    if (!this.count) return null
    let left = Math.max(1, Math.ceil(this.count * share)), ms = -1
    const short = this.count - this.over; if (left > short) return this.#long[left - short - 1]
    while (left > 0) left -= this.#steps[++ms]
    return ms
  }
  view() { return { count: this.count, last: this.last, p50: this.within(0.5), p95: this.within(0.95), max: this.max } }
}

const GONE = ['missing', 'blocked', 'not-ready']      // why nothing can be asked at all
const READY_AGAIN = Object.freeze({ code: 'ready-again', text: 'The solver is ready again. Press Resume to go on.' })
const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's')
const emptyTotals = () => ({ hands: 0, decisions: 0, confirmed: 0, late: 0, refused: 0, retries: 0, tournaments: 0 })

class Session extends EventEmitter {
  #solver; #history; #now; #clock; #stepLimit; #reviewLimit
  #state = 'idle'; #reason = null; #run = null; #lastId = 0

  constructor({ solver, history, now = () => performance.now(), clock = Date.now, stepLimit = STEP_LIMIT_MS, reviewLimit = REVIEW_MS }) {
    super()
    this.#solver = solver; this.#history = history; this.#now = now; this.#clock = clock; this.#stepLimit = stepLimit; this.#reviewLimit = reviewLimit
  }

  get state() { return this.#state }
  get playing() { return this.#state === 'checking' || this.#state === 'running' }
  /** over: decisions that took longer than the limit, with all their tries. late: answers that came after the limit and were thrown away. lighter: decisions for which 5.41 calculated less than usual, because answers came too late. recent: the newest times, for the chart. */
  get latency() { const { timing, totals, lighter } = this.#run || { timing: new Timing(), totals: emptyTotals(), lighter: 0 }; return { ...timing.view(), over: timing.over, late: totals.late, lighter, limit: LIMIT_MS, recent: timing.recent.slice() } }

  /** The numbers of this session for its files and downloads, or null without one. */
  summary() {
    const run = this.#run
    return run && { totals: { ...run.totals }, playedMs: this.#played(run), decisionTimes: { ...run.timing.view(), over: run.timing.over, late: run.totals.late, lighter: run.lighter, limit: LIMIT_MS }, audited: this.#audited(run) }
  }

  // ---- buttons

  /** saved: what saved() of an earlier session gave. Play goes on after its last finished hands. */
  start(input, saved = null) {
    if (this.#state === 'emergency') throw new UserError('emergency', 'The emergency stop is still active. Press Reset first, then Start.')
    if (this.playing || this.#state === 'paused') throw new UserError('already-playing', 'Tables are already open. Press Stop first if you want to start again.')
    let run
    try { run = this.#prepare(validateConfig(input), saved) } catch (e) {
      if (!saved || e.code?.startsWith('solver-')) throw e
      throw new UserError('bad-save', 'This saved game cannot be continued, because its file is damaged or belongs to another version. Start a new game instead.')
    }
    const { config, seed } = run
    this.#run = run; this.#reason = null
    this.#history.begin({ id: run.id, source: 'simulator', startedAt: run.startedAt, seed, config, ...(saved && saved.id ? { from: saved.id } : {}) })
    if (config.you) { run.passed = true; this.#state = 'running' } else this.#state = 'checking'      // the user looks at every action: no check in steps
    run.since = this.#now()
    this.#openNext(run)
    return run.id
  }

  /** Everything a session needs, before anything is changed. */
  #prepare(chosen, saved) {
    this.#needSolver()
    const config = chosen.you ? { ...chosen, tables: 1 } : chosen, { build } = this.#solver.status(), seed = saved ? saved.seed : config.seed ?? randomInt(1, 2 ** 32 - 1)
    if (saved && !fits(saved, config)) throw new Error('The saved game is not complete, or it was played with other settings')
    const table = (id, state) => ({ id, game: new GameTable({ id, config, seed, build, saved: state }), step: null, status: 'waiting', text: '', held: null, renew: false, failures: 0, pace: { less: 0, calm: 0, after: CALM[0], tried: false }, wait: null, abort: null, sleep: null, wakers: [],
      stats: { hands: 0, decisions: 0, late: 0, refused: 0, retries: 0 }, timing: new Timing(), handStarted: null, saved: state, yours: null, hint: null, review: null, kept: [], reviews: [], notes: [], finish: null })
    return { id: randomUUID(), config, seed, over: false, step: -1, steps: [...STEPS.filter((n) => n < config.tables), config.tables], stepTimer: null, startedAt: this.#clock(), playedMs: 0, since: null, totals: emptyTotals(), timing: new Timing(2000), lighter: 0, handsBefore: saved ? saved.hands : 0, quiet: new AbortController(),
      tables: Array.from({ length: config.tables }, (_, i) => table(i + 1, saved ? saved.tables[i] : null)) }
  }

  /** The state after the last finished hands as plain data, or null when there is nothing to continue. */
  saved() {
    const run = this.#run
    if (!run || run.config.mode === 'practice' || !run.tables.some((t) => t.saved)) return null
    return { config: { ...run.config }, seed: run.seed, hands: run.handsBefore + run.totals.hands, tables: run.tables.map((t) => t.saved) }
  }

  // ---- the user's own seat

  /** The user's action. It returns when the table has confirmed it; it is refused with a sentence when anything does not fit. */
  act({ table, hand, revision, type, amount = 0 }) {
    const t = this.#turnOf(table, hand, revision), run = this.#run, g = t.game, { ticket } = t.yours
    // For the review, from before the action. A choice of 1 means "to call"; a raise to 1 is going all-in with the last chip, which is valued anyway.
    const question = g.question(this.#nextId(), { effort: EFFORT, also: type === 'call' ? 1 : type === 'raise' && amount > 1 ? amount : 0 })
    let d
    try { d = g.play(ticket, type, amount, this.#now()) } catch (e) {
      if (e instanceof Refusal) throw new UserError(e.code, e.code === 'illegal' ? e.message + '. Choose something else.' : 'The table has moved on. Look at it again, then choose.')
      this.#hold(run, t, 'sync', e.message + '. "Try again" starts this table with a new hand.', true)
      throw new UserError('sync', 'The table did not confirm your action, so it was put on hold.')
    }
    const { resolve } = t.yours; t.yours = null; t.hint = null; t.wakers.length = 0
    this.#review(t, question, d)
    resolve(this.#acted(run, t, d))      // now, not when the table has its next turn: whatever comes after this finds the action told
  }

  /** Asks the solver what it would do in the user's place. The answer appears in the view of the table. */
  async hint({ table, hand, revision }) {
    const t = this.#turnOf(table, hand, revision)
    if (t.hint && t.hint.state !== 'failed') return
    const q = t.game.question(this.#nextId(), { effort: EFFORT }), hint = t.hint = { state: 'asking', text: 'The solver is thinking' }
    this.emit('change')
    try {
      const d = t.game.read(q, (await this.#background(q)).reply), best = [...d.choices].sort((a, b) => b.share - a.share)[0]
      Object.assign(hint, { state: 'ready', text: '', type: best.type, amount: best.amount, evUnit: d.utility === 'ICM' ? 'prize' : 'bb', learned: d.learned, mode: d.mode, samples: d.samples, ...calculated(d), choices: choicesShown(d, (v) => worth(v, d, q.view.bb)) })
    } catch { Object.assign(hint, { state: 'failed', text: 'The solver could not answer. Please try again.' }) }
    if (t.hint === hint) this.emit('change')
  }

  #turnOf(id, hand, revision) {
    const t = this.#table(id), g = t.game
    if (!this.playing) throw new UserError('not-playing', this.#state === 'paused' ? 'The game is paused. Press Resume first.' : 'The game has ended. ' + this.#again())
    if (t.held) throw new UserError('held', 'This table is on hold. Press "Try again" first.')
    if (!t.yours || !g.yours) throw new UserError('not-your-turn', 'It is not your turn.')
    if (hand !== g.handNo || revision !== g.t.revision) throw new UserError('stale', 'The table has moved on. Look at it again, then choose.')
    return t
  }

  /** What the solver thinks of the user's decision. Nobody waits for it, and nothing depends on it. */
  #review(t, question, d) {
    const { notes } = t, at = notes.push(null) - 1        // its place in the review of this hand, whenever the answer comes
    const work = this.#background(question).then(({ reply }) => { const { kept, told } = reviewed(t.game.read(question, reply), d, question); Object.assign(d, kept); notes[at] = told }).catch(() => {})      // left out: the user has lost nothing
    t.reviews.push(work)
  }

  /** A question outside the game's own turns. It is withdrawn when play stops. */
  #background(q) { return this.#solver.decide({ id: q.id, wire: q.wire, version: q.version, signal: this.#run.quiet.signal, deadline: this.#now() + THINK_MS }) }

  #nextId() { return this.#lastId = this.#lastId % 2000000000 + 1 }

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
    if (!this.playing && this.#state !== 'paused') throw new UserError('not-playing', 'The session has ended. ' + this.#again())
    if (!t.held) throw new UserError('not-held', 'Table ' + id + ' is not on hold.')
    this.#unhold(t); this.#rouse(t); this.emit('change')
  }

  /** Everything that is known about the players of a table. */
  habits(id) { return { table: id, ...this.#table(id).game.known() } }

  setSpeed(speed) {
    if (typeof speed !== 'string' || !Object.hasOwn(PAUSES, speed)) throw new UserError('bad-setting', 'Choose one of the four speeds.')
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
    clearTimeout(this.#run.stepTimer); const now = this.#now(); for (const t of this.#run.tables) this.#count(t, now)
    for (const t of this.#run.tables) { t.game.discard(); t.abort?.abort(); t.abort = null; t.yours = null; t.hint = null }
    this.#run.quiet.abort(); this.#run.quiet = new AbortController()
  }

  #end(state, reason) {
    const run = this.#run
    if (run && !run.over) {
      run.over = true; this.#freeze()
      this.#reason = reason; this.#go(state)
      for (const t of run.tables) t.finish?.()
      this.#history.event({ code: state, text: reason.text })
      this.#history.end(this.summary())
      for (const t of run.tables) this.#rouse(t)       // so that the loops see the end
    } else { this.#reason = reason; this.#go(state) }
  }

  #needSolver() {
    const s = this.#solver.status()
    if (s.status !== 'ready') throw new UserError('solver-' + s.status, s.status === 'starting' ? 'The solver is still starting. Please try again in a moment.' : s.text)
  }

  /** Which buttons help when no table plays any more. */
  #again() { return 'Press ' + (this.#state === 'emergency' ? 'Reset, then Start,' : 'Start') + ' to play again.' }

  #table(id) {
    const t = Number.isInteger(id) && this.#run && this.#run.tables[id - 1]
    if (!t) throw new UserError('no-table', 'This table is not open.')
    return t
  }

  // ---- opening the tables step by step

  #checked(run) { return run.passed === true }

  #openNext(run) {
    run.step++
    const upTo = run.steps[run.step]
    const opened = run.tables.slice(0, upTo).filter((t) => t.step === null)
    for (const t of opened) Object.assign(t, { step: run.step, status: 'dealing', text: 'Dealing the first hand' })
    if (!run.passed) this.#limitStep(run)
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
        else if (t.game.yours) await this.#yourTurn(t)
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
    if (t.game.habits?.unread) return this.#getToKnow(run, t)
    if (t.renew) { t.game.renew(); t.renew = false }
    const now = t.game.deal()
    if (now === 'full') {
      t.saved = t.game.save(); this.#show(t, 'result', 'All players start again with the chips they had at the beginning, because there were more chips at this table than the solver can calculate with')
      this.#history.event({ code: 'chips', table: t.id, text: t.text }); return this.#rest(t, 1)
    }
    if (now === 'won') {
      run.totals.tournaments++; t.saved = t.game.save()        // a game that goes on from here does not tell the end again
      this.#show(t, 'result', (t.game.lastWinner === t.game.you ? 'You win' : 'Seat ' + (t.game.lastWinner + 1) + ' wins') + ' the tournament')
      this.#history.event({ code: 'tournament', table: t.id, text: t.text }); this.emit('hand')
      return this.#rest(t, 3)
    }
    t.handStarted = this.#clock(); Object.assign(t, { wait: null, kept: [], reviews: [], notes: [], review: null })      // a hand that was broken off takes the decision it waited for with it
    if (!t.game.playing) return this.#handDone(run, t)
    this.#show(t, 'dealing', 'Dealing hand ' + t.game.handNo)
    return this.#rest(t, 0.5)
  }

  /**
   * Asks what the last hand says about how everybody plays. The next hand is dealt only after that, so the same game always knows the same, also when it was
   * paused or continued in between. When it fails, this hand does not count and play goes on.
   */
  async #getToKnow(run, t) {
    const g = t.game, abort = t.abort = new AbortController()
    try {
      const q = g.reading(this.#nextId()), reply = await this.#solver.ask({ args: READ, wire: q.wire, lane: 'play', signal: abort.signal, deadline: this.#now() + THINK_MS })
      if (!abort.signal.aborted) g.learn(q, reply)
    } catch (e) {
      if (!(e instanceof Refusal)) throw e
      if (abort.signal.aborted) return                  // asked again when play goes on
      if (GONE.includes(e.code)) return this.pause('solver-' + e.code, e.message)
      g.unlearned(); this.#history.event({ code: 'unread:' + e.code, table: t.id, text: 'Hand ' + g.handNo + ' does not count in what is known about the players. ' + e.message })
    } finally { if (t.abort === abort) t.abort = null }
    if (!abort.signal.aborted) t.saved = g.save()
  }

  /**
   * One try of a decision: a question to the solver, and its answer. t.wait is the clock of the whole decision, through all its tries: { ms: what the tries before took, tries: how many answers could not be used,
   * since: when the table began to wait for the answer to this one, expires: when that is too late }.
   */
  async #turn(run, t) {
    const g = t.game, began = this.#now(), id = this.#nextId(); this.#count(t, began)
    const ticket = g.issue(id, began, Math.max(t.failures, t.pace.less)), abort = t.abort = new AbortController(), wait = t.wait ??= { ms: 0, tries: 0 }; Object.assign(wait, { since: began, expires: ticket.expires })
    this.#show(t, 'thinking', g.position(ticket.seat) + ' is thinking')
    let answer
    try { answer = await this.#solver.decide({ id, wire: ticket.wire, version: ticket.version, signal: abort.signal, deadline: ticket.expires }) } catch (e) {
      if (t.abort === abort) { t.abort = null; g.discard() }
      if (e.code !== 'aborted' && this.playing && !t.held && !run.over) this.#trouble(run, t, e.code, e.message)
      return
    }
    if (t.abort === abort) t.abort = null
    // From here to the end of commit nothing else can run: a pause, a stop or a hold comes either before or after it.
    if (abort.signal.aborted || run.over || !this.playing || t.held) return
    let d
    try { d = g.commit(ticket, answer, this.#now(), wait) } catch (e) {
      if (!(e instanceof Refusal)) throw e
      g.discard()
      return this.#trouble(run, t, e.code, e.message)
    }
    return this.#acted(run, t, d)
  }

  /**
   * Adds to the clock of a decision how long the table has waited since its last question. This is done before every new try, and when play stops, everywhere or at this table: until it goes on, the clock stands
   * still too. An answer that is overdue by more than ASLEEP_MS says that the PC was asleep. That is no time of a decision either, and the history says that it was left out.
   */
  #count(t, now) {
    const w = t.wait; if (!w || w.since === null) return
    const over = now - w.expires, asleep = over > ASLEEP_MS ? over : 0
    w.ms += now - w.since - asleep; w.since = null
    if (asleep) this.#history.event({ code: 'asleep', table: t.id, text: 'The PC was asleep or did not react for ' + plural(Math.round(asleep / 1000), 'second') + '. This is not counted as time of a decision.' })
  }

  /**
   * How much less than usual 5.41 calculates at a table, because this computer was too slow for more: one step less after each answer that came too late, and the next decisions begin with what was in time. Else each
   * of them would wait for the same late answer again. After some decisions in time it calculates more again. When that was too early, it waits twice as long before it tries the next time.
   */
  #tooSlow(p) { if (p.tried) p.after = Math.min(CALM[1], 2 * p.after); p.less = Math.min(LIGHTER, p.less + 1); p.calm = 0; p.tried = false }
  #inTime(p) {
    if (++p.calm < p.after) return
    p.calm = 0; if (p.less) { p.less--; p.tried = true } else { p.after = CALM[0]; p.tried = false }
  }

  /** Waits for the user and for what follows from the action. Pause, stop and hold end the wait too; then the same turn comes again later. */
  #yourTurn(t) {
    const ticket = t.game.issue(this.#nextId(), this.#now()), done = new Promise((resolve) => { t.yours = { ticket, resolve }; t.wakers.push(() => resolve(null)) })
    this.#show(t, 'your-turn', 'Your turn')
    return done
  }

  /** After a confirmed action. What a hidden player decided, and how long it took, is told only after the hand. */
  async #acted(run, t, d) {
    const g = t.game, entry = { time: this.#clock(), source: 'simulator', session: run.id, table: t.id, hand: g.handNo }
    t.failures = 0; t.wait = null; t.stats.decisions++; run.totals.decisions++; run.totals.confirmed++; if (d.less) run.lighter++; if (d.mode === NEWEST && d.method !== undefined && !d.style) this.#inTime(t.pace)
    if (run.config.you) t.kept.push([entry, d]); else this.#tell(run, t, entry, d)
    this.#show(t, 'acting', d.by === 'you' ? saidYou(d) : d.position + ' ' + said(d))
    if (!g.playing) return this.#handDone(run, t)
    this.#progress(run)
    return this.#rest(t, 1)
  }

  /** A decision goes into the history and the statistics. The time of the user is in none. */
  #tell(run, t, entry, d) {
    if (d.ms !== null) { t.timing.add(d.ms); run.timing.add(d.ms) }
    this.#history.add({ ...entry, ...d })
  }

  async #handDone(run, t) {
    const g = t.game, record = { source: 'simulator', session: run.id, startedAt: t.handStarted, endedAt: this.#clock(), ...g.record() }
    t.stats.hands++; run.totals.hands++; t.saved = g.save()
    this.#show(t, 'result', g.result.text)
    t.finish = () => { t.finish = null; for (const [entry, d] of t.kept) this.#tell(run, t, entry, d); this.#history.hand(record); this.emit('hand') }
    if (t.reviews.length) {
      let timer; await Promise.race([Promise.all(t.reviews), new Promise((resolve) => { timer = setTimeout(resolve, this.#reviewLimit) })]); clearTimeout(timer)
      t.review = t.notes.filter(Boolean); this.emit('change')
    }
    t.finish?.()                         // the end of the session may have done it already
    if (run.over) return undefined
    this.#progress(run)
    return this.#rest(t, run.config.you ? 4 : 2)
  }

  /** An answer that could not be used. New tickets are tried a limited number of times, then this table waits for the user. */
  #trouble(run, t, code, message) {
    if (GONE.includes(code)) return this.pause('solver-' + code, message)
    const late = code === 'late' || code === 'expired', kind = late ? 'late' : 'refused'
    t.stats[kind]++; run.totals[kind]++; t.failures++; t.wait.tries++; if (late) this.#tooSlow(t.pace)
    this.#history.event({ code: kind + ':' + code, table: t.id, text: message })
    if (t.failures <= RETRIES) { t.stats.retries++; run.totals.retries++; return this.emit('change') }
    this.#hold(run, t, late ? 'too-slow' : 'solver', late ? 'The solver was too slow three times in a row. Close other programs or play fewer tables, then choose "Try again".'
      : 'The solver gave no usable answer three times in a row (' + message + '). Choose "Try again". If it happens again, open "Check & repair".')
  }

  #hold(run, t, code, text, renew = false) {
    this.#count(t, this.#now()); t.held = { code, text, canRetry: true }; t.renew ||= renew; t.failures = 0
    t.game.discard(); t.abort?.abort(); t.abort = null; t.yours = null; t.hint = null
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
      case 'running': return run.config.you ? held ? 'Your table is on hold' : 'You are playing' : plural(run.tables.length - held, 'table') + ' playing' + (held ? ', ' + held + ' on hold' : '')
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
    const turn = quiet === 'stopped' || t.held || t.status !== 'your-turn' ? null : t.game.turn()
    return { id: t.id, status, text, held: t.held, ...t.game.view(), turn: turn && { ...turn, hint: t.hint }, review: t.review, stats: { ...t.stats, p50: time.p50, p95: time.p95 } }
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

/** Is this a whole saved game with exactly these settings? Only the speed may be another. A table without a finished hand is null. */
function fits({ config, seed, hands, tables }, wanted) {
  const own = validateConfig(config), whole = Number.isInteger
  return wanted.mode !== 'practice' && Object.keys(own).every((k) => k === 'speed' || JSON.stringify(own[k]) === JSON.stringify(wanted[k])) && whole(seed) && seed > 0 && seed < 2 ** 32 && (own.seed ?? seed) === seed &&
    whole(hands) && hands >= 0 && Array.isArray(tables) && tables.length === wanted.tables && tables.every((t) => typeof t === 'object')
}

/**
 * What the solver thinks of the decision d of the user. r: the checked answer to the question about the same place in which this action is valued too. Returns what the history keeps of it (kept) and what the
 * review shows (told). noise: how unsure the difference to the best choice is. A loss that is not clearly larger can be chance, and the replay of the hand has to say so too. dear: the solver often does the same,
 * but it costs more than a small mistake, so its own calculation counts more. A raise that is the same bet as one of the solver's own sizes counts as that one (asMade). The study library judges by the same rules (library/judge.js).
 */
function reviewed(answer, d, question) {
  const r = d.type === 'raise' ? asMade(answer, d.amount, question.view) : answer, allIn = (x) => x.type === 'raise' && x.amount >= question.view.legal?.maxRaiseTo ? { allIn: true } : {}
  const best = r.choices.reduce((a, x) => x.value > a.value ? x : a), yours = r.choices.find((x) => x.type === d.type && x.amount === d.amount), loss = Math.max(0, best.value - yours.value), unit = (x) => worth(x, d, d.bb)
  const noise = noiseOf(r, best, yours), first = { type: best.type, amount: best.amount, ...allIn(best) }, often = yours.share >= OFTEN || r.choices.every((x) => x.share <= yours.share)
  const rate = r.method ? chipOf(question, d) : 1, counts = held(r, yours, loss, { bb: d.bb, pot: d.pot, rate }), some = counts < loss
  const dear = r.method && often && loss > 2 * noise && counts > Math.max(SMALL[0] * d.bb, SMALL[1] * d.pot) * rate ? { dear: true } : {}
  return {
    kept: { samples: r.samples, exact: r.exact, close: r.close, learned: r.learned, value: yours.value, choices: r.choices, assumed: r.assumed, ...calculated(r), best: first, loss, ...(r.method ? { noise } : {}), ...(some ? { counts } : {}), ...dear },
    told: { street: d.street, type: d.type, amount: d.amount, ...allIn(d), best: first, loss: unit(loss), ...(r.method ? { noise: unit(noise) } : {}), ...(some ? { counts: unit(counts) } : {}), ...dear, evUnit: d.utility === 'ICM' ? 'prize' : 'bb', learned: r.learned, mode: r.mode, samples: r.samples, ...calculated(r), choices: choicesShown(r, unit).map((x, i) => ({ ...x, ...allIn(x), ...(r.choices[i] === yours ? { yours: true } : {}) })) },
  }
}

/** Chips as the page shows them: big blinds, or percent of the prizes. What is not known stays so. */
const worth = (x, d, bb) => x === null ? null : d.utility === 'ICM' ? x / (PRIZE_POOL / 100) : x / bb
/** What one chip of the user is worth in the unit of the values: 1, or with prizes his part of them. */
const chipOf = ({ prizes, field, view: { rows, seat } }, { utility }) => utility !== 'ICM' ? 1 : chipValue({ prizes: prizes.filter((x) => x > 0), others: field.map(([chips, players]) => ({ chips, players })), chips: rows.map(([stack, , total]) => stack + total), seat }).value

/** The same as said(), for the user: "You raise to 2.5 BB". */
const saidYou = (d) => 'You ' + said(d).replace(/^(is|goes|raises|bets|calls|folds|checks)/, (word) => ({ is: 'are', goes: 'go' })[word] || word.slice(0, -1))

/** "raises to 2.5 BB", "bets 3.0 BB", "calls 1.0 BB", "is all-in with 25.0 BB", "folds", "checks" */
function said(d) {
  const bb = (x) => inBlinds(x, d.bb)
  if (d.type === 'fold') return 'folds'
  if (d.type === 'check') return 'checks'
  if (d.allIn) return (d.type === 'call' ? 'calls all-in with ' : 'goes all-in to ') + bb(d.type === 'call' ? d.paid : d.amount)
  return d.type === 'call' ? 'calls ' + bb(d.paid) : (unbet(d) ? 'bets ' : 'raises to ') + bb(d.amount)
}

module.exports = { Session, Timing, defaults, validateConfig, reviewed, said, saidYou, STEPS, PAUSES, UserError }
