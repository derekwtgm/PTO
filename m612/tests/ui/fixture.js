'use strict'
// A stand-in for the app's service, for the tests of the dashboard: same addresses, same headers, same state (SPEC.md
// sections 5 and 6). The hands are played with the real table rules (app/engine) by the scripted test policy; there is
// no solver, the values of the choices are invented. Every special situation can be switched on by name.
//   node tests/ui/fixture.js [--scene playing] [--tables 10] [--port 0]      prints the address for a look by hand
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), { randomBytes } = require('node:crypto')
const EM = require('../../app/engine/engine.js')
const ST = require('../../app/engine/sim-tournament.js')
const TS = require('../../app/engine/tournament-structure.js')
const PM = require('../../app/engine/position-map.js')

const UI = path.resolve(__dirname, '../../app/ui')
const FILES = ['index.html', 'app.css', 'app.js', 'kit.js', 'charts.js', 'table.js', 'play.js', 'pages.js', 'icon.svg']
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml' }
const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-src http://127.0.0.1:*; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
const HEADERS = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cross-Origin-Resource-Policy': 'same-origin', 'X-Frame-Options': 'DENY', 'Content-Security-Policy': CSP }
const STEPS = [1, 2, 4, 6, 8, 10], PAUSES = { relaxed: 1500, normal: 700, fast: 150, max: 0 }, LIMIT = 1500
const DEFAULTS = { tables: 4, mode: 'practice', seats: 8, stackBB: 25, speed: 'normal', blinds: 'fixed', payouts: 'winner', seed: null }
const RANKING = ['a high card', 'a pair', 'two pair', 'three of a kind', 'a straight', 'a flush', 'a full house', 'four of a kind', 'a straight flush']
const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's')

class UserError extends Error { constructor(code, message) { super(message); this.code = code } }

function said(d) {
  const bb = (x) => (x / d.bb).toFixed(1) + ' BB'
  if (d.type === 'fold') return 'folds'
  if (d.type === 'check') return 'checks'
  if (d.allIn) return (d.type === 'call' ? 'calls all-in with ' : 'goes all-in to ') + bb(d.type === 'call' ? d.paid : d.amount)
  return d.type === 'call' ? 'calls ' + bb(d.paid) : (d.street !== 'preflop' && d.choices.some((c) => c.type === 'check') ? 'bets ' : 'raises to ') + bb(d.amount)
}

class Timing {
  constructor() { this.count = 0; this.last = null; this.max = null; this.recent = [] }
  add(ms) { this.count++; this.last = ms; this.max = Math.max(this.max ?? 0, ms); this.recent.push(ms); if (this.recent.length > 500) this.recent.shift() }
  view() { const s = this.recent.slice().sort((a, b) => a - b), at = (p) => s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : null; return { count: this.count, last: this.last, p50: at(0.5), p95: at(0.95), max: this.max } }
}

/** One table of the simulator, moved on one visible step at a time. */
class SimTable {
  constructor(id, config, seed) {
    this.id = id; this.config = config; this.seed = seed; this.round = 0; this.handNo = 0; this.rng = new EM.RNG(seed * 7919 + id * 104729)
    this.policy = new ST.ScriptedPolicy(seed + id * 31); this.stats = { hands: 0, decisions: 0, late: 0, refused: 0, retries: 0 }; this.timing = new Timing()
    this.decision = null; this.held = null; this.lastWinner = null; this.open = false; this.lastId = id * 1000
    this.setUp()
  }

  setUp() {
    const { mode, seats, stackBB, blinds, payouts } = this.config, seed = this.seed * 131 + this.id * 17 + this.round
    this.actions = []; this.result = null; this.last = new Array(seats).fill(null); this.status = 'waiting'; this.text = 'Opens after the check of the other tables'
    if (mode === 'tournament') {
      const base = TS.preset(blinds === 'rising' ? 'standard-hands' : 'fixed-25bb')
      if (blinds === 'rising') { base.breaks = []; base.levels = base.levels.map((l) => ({ ...l, hands: 8 })) }
      const setup = ST.setupFromOptions({ format: 'tournament-' + seats + 'max', structure: { ...base, startingStack: Math.round(stackBB * 100) }, payouts: payouts === 'top3' ? TS.payoutPreset('top-3', 10000) : null }).setup
      this.session = new ST.TournamentSession({ setup, id: this.id, seed, audit: false }); this.t = this.session.t
    } else {
      this.session = null
      this.t = new ST.TournamentTable(this.id, seed, seats, { persistentStacks: false, blinds: { sb: 50, bb: 100, ante: 10 }, anteType: 'individual' })
      this.t.setNextStacks(new Array(seats).fill(Math.round(stackBB * 100)))
    }
  }

  get positions() {
    if (!this.handNo || !this.dealt) return []
    const map = PM.assign(this.dealt, this.t.dealer).positionOf
    return this.t.players.map((_, i) => map[i] || null)
  }
  position(seat) { return this.positions[seat] || 'Seat ' + (seat + 1) }
  show(status, text) { this.status = status; this.text = text }

  /** One visible step: deal, think, act or show the result. Returns what happened. */
  step() {
    const t = this.t
    if (this.held) return 'held'
    this.open = true
    if (t.status !== 'playing') {
      if (this.session && this.session.complete) { this.round++; this.setUp(); return this.step() }
      const dealt = t.players.map((p) => ({ status: (this.session ? p.stack : 1) > 0 ? 'active' : 'eliminated' }))
      if (this.session) { if (this.session.nextHand() === 'complete') { this.lastWinner = t.players.findIndex((p) => p.stack > 0); this.show('result', 'Seat ' + (this.lastWinner + 1) + ' wins the tournament'); return 'won' } } else t.startHand()
      this.dealt = dealt; this.handNo++; this.actions = []; this.result = null; this.last.fill(null)
      if (t.status !== 'playing') return this.finished(t.players.map(() => 0))
      this.show('dealing', 'Dealing hand ' + this.handNo)
      return 'dealt'
    }
    if (this.status !== 'thinking') { this.show('thinking', this.position(t.actor) + ' is thinking'); return 'thinking' }
    return this.act()
  }

  act() {
    const t = this.t, seat = t.actor, p = t.players[seat], l = t.legal(), pot = t.pot(), street = t.street, r = () => this.rng.next(), totals = t.players.map((x) => x.total)
    const wish = this.policy.decide(t), raises = l.canRaise ? [l.minRaiseTo, t.currentBet + pot * 0.5, t.currentBet + pot * 0.75, t.currentBet + pot * 1.5].map(Math.round).filter((x) => x >= l.minRaiseTo && x < l.maxRaiseTo).concat(l.maxRaiseTo) : []
    const sizes = [...new Set(raises)].sort((a, b) => a - b)
    const d = { type: wish.type, amount: wish.type === 'raise' ? sizes.reduce((best, x) => Math.abs(x - wish.amount) < Math.abs(best - wish.amount) ? x : best) : 0 }
    const paid = d.type === 'call' ? l.callAmount : d.type === 'raise' ? d.amount - p.bet : 0, live = t.players.filter((x) => !x.folded).length
    const prize = this.config.mode === 'tournament' && this.config.payouts === 'top3', close = r() < 0.18
    // Invented values: the chosen one is the best; folding is worth 0 in big blinds, a share of the prizes otherwise.
    const best = d.type === 'fold' ? 0 : 0.15 + r() * (street === 'preflop' ? 3 : 7), base = prize ? 8 + r() * 14 : 0, scale = prize ? 0.4 : 1
    let k = 0
    const value = (type, amount) => type === 'fold' ? base : base + scale * (type === d.type && amount === d.amount ? best : best - (close && !k++ ? 0.02 : 0.25 + r() * (type === 'raise' ? 2.6 : 1.4)))
    const choices = [...(l.canCheck ? [['check', 0]] : [['fold', 0], ['call', 0]]), ...sizes.map((x) => ['raise', x])].map(([type, amount]) => ({ type, amount, ev: value(type, amount), chosen: type === d.type && amount === d.amount }))
    if (d.type !== 'fold' && !l.canCheck && best < 0.02) choices[0].ev = base - 0.1
    const exact = t.board.length === 5 && live === 2, wait = r() < 0.3 ? Math.round(r() * 60) : 0, solverMs = Math.round(62 + 45 * r() + 90 * r() ** 4 + (close ? 55 : 0)), ms = solverMs + wait + 5 + Math.round(r() * 6)
    const decision = { id: ++this.lastId, seat, position: this.position(seat), street, cards: p.cards.slice(), board: t.board.slice(), type: d.type, amount: d.amount, paid, allIn: paid > 0 && paid === p.stack, bb: t.blinds.bb, ms, solverMs, waitMs: wait, samples: exact ? 990 : close ? 32768 : 16384, exact, close: !exact && close, evUnit: prize ? 'prize' : 'bb', ev: choices.find((c) => c.chosen).ev, choices }
    t.execute(t.request(d.type, d.amount, 0), 0); totals[seat] += paid
    this.decision = decision; this.last[seat] = { type: d.type, amount: d.amount }; this.pot0 = pot
    this.actions.push({ street, seat, position: decision.position, type: d.type, amount: d.amount, paid, allIn: decision.allIn, ms })
    this.stats.decisions++; this.timing.add(ms)
    this.show('acting', decision.position + ' ' + said(decision))
    return t.status === 'playing' ? 'acted' : this.finished(totals)
  }

  finished(totals) {
    const t = this.t, got = t.awards.slice(), top = Math.max(...totals), who = totals.indexOf(top), second = Math.max(0, ...totals.filter((_, i) => i !== who))
    if (top > second && !t.players[who].folded && got[who] >= top - second) got[who] -= top - second
    const shown = t.players.filter((p) => !p.folded).length > 1 && t.board.length === 5
    const winners = got.map((amount, seat) => ({ seat, position: this.position(seat), amount })).filter((w) => w.amount > 0)
    if (shown) for (const w of winners) w.hand = RANKING[Math.floor(EM.evaluate(t.players[w.seat].cards.concat(t.board)) / 15 ** 5)]
    this.result = { winners, showdown: shown, text: winners.map((w) => w.position + ' wins ' + (w.amount / t.blinds.bb).toFixed(1) + ' BB' + (w.hand ? ' with ' + w.hand : '')).join(', ') || 'The bets were returned' }
    this.stats.hands++; this.show('result', this.result.text)
    return 'finished'
  }

  hand() {
    const t = this.t
    return { source: 'simulator', session: 'fixture', table: this.id, hand: this.handNo, bb: t.blinds.bb, board: t.board.slice(), pot: t.awards.reduce((a, b) => a + b, 0), players: t.players.map((p, seat) => ({ seat, position: this.positions[seat] || null, cards: p.cards.slice(), stack: p.stack })).filter((p) => p.cards.length),
      actions: this.actions.map((a) => ({ ...a })), winners: this.result.winners, showdown: this.result.showdown, text: this.result.text }
  }

  view(quiet) {
    const t = this.t, playing = t.status === 'playing', pos = this.positions, time = this.timing.view()
    const [status, text] = this.held && quiet !== 'stopped' ? ['held', 'On hold'] : !this.open ? ['waiting', quiet === 'stopped' ? 'Not opened' : 'Opens after the check of the other tables'] : quiet ? [quiet, quiet === 'paused' ? 'Paused' : this.result && !playing ? this.result.text : 'Stopped'] : [this.status, this.text]
    const v = { id: this.id, status, text, held: this.held, hand: this.handNo, street: t.street === 'ready' ? 'preflop' : t.street, board: t.board.slice(), pot: playing ? t.pot() : t.awards.reduce((a, b) => a + b, 0), sb: t.blinds.sb, bb: t.blinds.bb, ante: t.blinds.ante, dealer: t.dealer, actor: playing ? t.actor : -1,
      seats: t.players.map((p, i) => ({ seat: i, position: pos[i] || null, stack: p.stack, bet: p.bet, total: p.total, folded: p.folded && p.cards.length > 0, allIn: playing && !p.folded && p.stack === 0 && p.total > 0, out: this.handNo > 0 && p.cards.length === 0 && p.stack === 0, cards: p.cards.slice(), last: this.last[i] })),
      decision: this.decision, actions: this.actions, result: this.result, tournament: null, stats: { ...this.stats, p50: time.p50, p95: time.p95 } }
    if (this.session) { const i = this.session.info(); v.tournament = { number: this.round + 1, level: i.level, sb: i.sb, bb: i.bb, ante: i.ante, handsToNextLevel: i.levelHandsLeft, left: i.playersLeft, players: i.startPlayers, lastWinner: this.lastWinner === null ? null : 'Seat ' + (this.lastWinner + 1) } }
    return v
  }
}

const TEXT = {
  blocked: 'Windows did not allow the solver to start. Windows Security may be blocking it. Open "Check & repair" to see what to do.',
  dashboard: 'The dashboard was closed, so play was paused. Press Resume to go on.',
  missing: 'The solver program is missing. Windows Security may have removed it. Open "Check & repair" and choose "Repair files".',
  tooSlow: 'The solver was too slow three times in a row. Close other programs or play fewer tables, then choose "Try again".',
  sync: 'The table recorded another action than the one decided. "Try again" starts this table with a new hand.',
  hold: 'You put this table on hold.',
}
const TESTING = ['test-running', 'The test of this PC is running. Wait until it is finished, or cancel it first.'], CONNECTED = ['platform-connected', 'A bot platform is connected. Press Disconnect on the page "Bot platforms" first: simulator and platform never play at the same time.']
const READY_AGAIN = { code: 'ready-again', text: 'The solver is ready again. Press Resume to go on.' }
const REPAIR = 'Press "Repair files". If the same file disappears again, open Windows Security, look under "Protection history" and allow it.'
const FILES_OK = { state: 'done', ok: true, count: 41, at: 0, restored: [], problems: [], antivirus: false, text: 'All 41 program files are complete.' }
const ALLOW = 'Open Windows Security, look under "Protection history" and allow the file. Then press "Repair files".', USE = 'This is only information: the live solver runs on the processor. Solver study can use the graphics card for some calculations.'
const DIAGNOSTICS = [
  ['files', 'Program files', 'All 41 program files are complete.'], ['solver', 'Live solver', 'The solver program is the released EightMax 5.39.'], ['solver-answer', 'Answer of the solver', 'The solver answers correctly. One decision took 74 ms.'],
  ['data-folder', 'Data folder', 'Settings, history and reports can be saved.'], ['disk', 'Free disk space', '214 GB are free. The program needs less than 1 GB.'], ['memory', 'Free memory', '44.0 GB of 63.7 GB are free.'],
  ['processor', 'Processor', 'AMD Ryzen 9 9950X3D 16-Core Processor, 32 logical processors.'], ['system', 'Windows version', 'Windows 11 Pro, build 10.0.26200.'], ['settings', 'Saved settings', 'Your settings are saved.'],
  ['graphics', 'Graphics card', 'NVIDIA GeForce RTX 5080, 16.0 GB. ' + USE],
].map(([id, label, text]) => ({ id, label, status: 'ok', text, fix: null, action: null }))
const KEY_TAKEN = { id: 'key', label: 'Emergency key', status: 'warn', text: 'Another program uses the keys Ctrl+Alt+F12, so they do not stop play.', fix: 'Use the red button or the Esc key in this window, or Emergency stop in the small EightMax Workbench window.', action: null }

class Fixture {
  constructor({ seed = 4127, files = FILES } = {}) {
    this.seed = seed; this.files = files; this.token = randomBytes(32).toString('hex'); this.requests = []; this.streams = new Set(); this.rev = 0; this.failNext = null; this.patch = null; this.delay = 0; this.timers = new Map(); this.closed = false
    this.reset()
  }

  reset() {
    this.halt()
    Object.assign(this, { state_: 'idle', reason: null, config: null, stepAt: -1, tables: [], totals: { hands: 0, decisions: 0, confirmed: 0, late: 0, refused: 0, retries: 0, tournaments: 0 }, timing: new Timing(), testTiming: null, startedAt: null, playedMs: 0, decisions: [], hands: [], last: { ...DEFAULTS }, live: false, hotkey: null,
      solver: { status: 'ready', text: 'Ready, EightMax 5.39', version: '5.39', build: 'd93991ba8df8340a', busy: 0, queued: 0, slots: 10 },
      gpu: { available: true, name: 'NVIDIA GeForce RTX 5080', percent: 3, memoryUsedMB: 1840, memoryTotalMB: 16384, temperatureC: 41, text: USE },
      series: { everyMs: 2000, cpu: [], memory: [], gpu: [], p50: [], p95: [] }, load: 6,
      platform: { id: 'openpoker', name: 'Open Poker', verified: false, status: 'off', text: 'Not connected', hands: 0, decisions: 0, confirmed: 0, table: null },
      check: { state: 'idle', length: null, progress: 0, text: 'The quick test takes about 2 minutes, the long test about 33 minutes.', result: null }, diagnostics: DIAGNOSTICS.map((d) => ({ ...d })), fileState: { ...FILES_OK, at: Date.now() - 60000 }, platformTable: null, ours: null, study: { status: 'off', url: null, text: 'Solver study is not running.' } })
    this.noise = new EM.RNG(this.seed)
    this.changed()
  }

  // ---- the session, with the same rules as the app

  get playing() { return this.state_ === 'checking' || this.state_ === 'running' }
  steps() { return [...STEPS.filter((n) => n < this.config.tables), this.config.tables] }
  /** Why the simulator cannot start or go on although it does not play: [code, sentence]. */
  get waits() { return this.check.state === 'running' ? TESTING : ['off', 'error'].includes(this.platform.status) ? null : CONNECTED }
  onlyOne() { if (this.waits) throw new UserError(...this.waits) }

  start(config) {
    this.onlyOne()
    if (this.state_ === 'emergency') throw new UserError('emergency', 'The emergency stop is still active. Press Reset first, then Start.')
    if (this.playing || this.state_ === 'paused') throw new UserError('already-playing', 'Tables are already open. Press Stop first if you want to start again.')
    if (this.solver.status !== 'ready') throw new UserError('solver-' + this.solver.status, this.solver.text)
    const c = { ...DEFAULTS, ...config }, [least, most] = c.mode === 'practice' ? [2.1, 10000] : [10, 1000]
    if (!Number.isInteger(c.tables) || c.tables < 1 || c.tables > 10) throw new UserError('bad-setting', 'Choose between 1 and 10 tables.')
    if (!(c.stackBB >= least && c.stackBB <= most)) throw new UserError('bad-setting', 'Choose a starting stack from ' + least + ' to ' + most.toLocaleString('en-US') + ' big blinds.')
    this.config = { ...c, seed: c.seed ?? this.seed }; this.last = c; this.reason = null; this.state_ = 'checking'; this.stepAt = 0; this.startedAt = Date.now(); this.playedMs = 0; this.decisions = []; this.hands = []
    this.totals = { hands: 0, decisions: 0, confirmed: 0, late: 0, refused: 0, retries: 0, tournaments: 0 }; this.timing = new Timing()
    this.tables = Array.from({ length: c.tables }, (_, i) => new SimTable(i + 1, this.config, this.config.seed))
    this.tables[0].open = true; this.load = 12 + c.tables * 5
    if (this.live) this.run(); this.changed()
  }
  pause(code = 'user', text = 'You pressed Pause.') { if (!this.playing) throw new UserError('not-playing', 'Nothing is being played right now.'); this.halt(); this.before = this.state_; this.state_ = 'paused'; this.reason = { code, text }; this.load = 5; this.changed() }
  resume() { this.onlyOne(); if (this.state_ !== 'paused') throw new UserError('not-paused', 'There is no paused session to continue.'); this.state_ = this.before; this.reason = null; if (this.state_ === 'checking' || this.tables.every((t) => t.held)) for (const t of this.tables) t.held = null; this.load = 12 + this.tables.length * 5; if (this.live) this.run(); this.changed() }
  stop() { if (!this.playing && this.state_ !== 'paused') throw new UserError('not-playing', 'Nothing is being played right now.'); this.halt(); this.state_ = 'stopped'; this.reason = { code: 'user', text: 'You pressed Stop.' }; this.load = 4; this.changed() }
  emergency(source = 'the dashboard') { this.halt(); this.state_ = 'emergency'; this.reason = { code: 'emergency', text: 'Emergency stop from ' + source + '. Nothing plays until you press Reset.' }; this.load = 4; this.changed() }
  clear() { if (this.state_ !== 'emergency') throw new UserError('no-emergency', 'There is no emergency stop to reset.'); this.state_ = 'idle'; this.reason = null; this.tables = []; this.config = null; this.changed() }
  hold(id) { const t = this.tables[id - 1]; if (!t) throw new UserError('no-table', 'This table is not open.'); if (this.state_ !== 'running') throw new UserError('not-running', 'A table can be held only while the tables are playing.'); t.held = { code: 'user', text: TEXT.hold, canRetry: true }; this.changed() }
  release(id) { const t = this.tables[id - 1]; if (!t || !t.held) throw new UserError('not-held', 'Table ' + id + ' is not on hold.'); t.held = null; if (this.live && this.playing) this.runTable(t); this.changed() }
  setSpeed(speed) { if (!(speed in PAUSES)) throw new UserError('bad-setting', 'Choose one of the four speeds.'); if (!this.config) throw new UserError('not-playing', 'Nothing is being played right now.'); this.config = { ...this.config, speed }; this.last = { ...this.last, speed }; this.changed() }

  /** Writes the decision into the history, in chips like the app. */
  remember(t, where) {
    const d = t.decision, unit = d.evUnit === 'prize' ? 100 : d.bb
    this.decisions.push({ time: Date.now(), ...where, hand: t.handNo, pot: t.pot0, ...d, utility: d.evUnit === 'prize' ? 'ICM' : 'chips', value: d.ev * unit, choices: d.choices.map((c) => ({ type: c.type, amount: c.amount, value: c.ev * unit })), ev: undefined, evUnit: undefined })
    if (this.decisions.length > 3000) this.decisions.shift()
  }

  /** Moves one table on by one visible step and keeps the books. */
  stepTable(t) {
    const what = t.step()
    if (what === 'acted' || (what === 'finished' && t.actions.length)) {
      const d = t.decision; this.totals.decisions++; this.totals.confirmed++; this.timing.add(d.ms); this.remember(t, { source: 'simulator', session: 'fixture', table: t.id })
    }
    if (what === 'finished') { this.totals.hands++; this.hands.push({ ...t.hand(), startedAt: Date.now() - 9000, endedAt: Date.now() }); if (this.hands.length > 500) this.hands.shift() }
    if (what === 'won') this.totals.tournaments++
    if (this.state_ === 'checking') {
      const steps = this.steps(), open = this.tables.slice(0, steps[this.stepAt])
      if (open.every((x) => x.stats.hands >= 1 || (this.stepAt > 0 && x.stats.decisions >= 2))) {
        if (this.stepAt < steps.length - 1) { this.stepAt++; for (const x of this.tables.slice(0, steps[this.stepAt])) if (!x.open) { x.open = true; if (this.live) this.runTable(x) } } else this.state_ = 'running'
      }
    }
    this.changed()
  }

  /** Plays without a clock: every open table moves n steps. */
  advance(n = 1) { for (let i = 0; i < n; i++) for (const t of this.tables) if (t.open && !t.held && this.playing) this.stepTable(t) }
  /** Plays without a clock until every table is open. */
  passChecks() { for (let i = 0; i < 4000 && this.state_ === 'checking'; i++) this.advance() }

  run() { this.live = true; for (const t of this.tables) if (t.open) this.runTable(t) }
  runTable(t) {
    clearTimeout(this.timers.get(t.id))
    const go = () => {
      if (!this.playing || t.held || !this.live) return
      this.stepTable(t)
      const pause = PAUSES[this.config.speed], base = this.state_ === 'checking' ? Math.min(pause, 150) : pause
      this.timers.set(t.id, setTimeout(go, t.status === 'thinking' ? 70 + 60 * this.noise.next() : t.status === 'result' ? base * 2 + 5 : t.status === 'dealing' ? base / 2 + 5 : base + 5))
    }
    this.timers.set(t.id, setTimeout(go, 20 * t.id))
  }
  halt() { for (const x of this.timers.values()) clearTimeout(x); this.timers.clear() }

  // ---- the measurements

  sample() {
    const s = this.series, r = () => this.noise.next(), l = this.timing.view(), put = (k, x) => { s[k].push(x); if (s[k].length > 150) s[k].shift() }
    const near = (k, goal, wobble) => { const was = s[k].length ? s[k][s[k].length - 1] ?? goal : goal; return Math.max(0.5, Math.min(100, was * 0.7 + goal * 0.3 + (r() - 0.5) * wobble)) }
    put('cpu', Math.round(near('cpu', this.load, 9) * 10) / 10); put('memory', Math.round(near('memory', 31, 0.8) * 10) / 10); put('gpu', this.gpu.available ? Math.round(near('gpu', 3, 3) * 10) / 10 : null)
    put('p50', this.playing && l.count ? Math.round(l.p50 + (r() - 0.5) * 24) : null); put('p95', this.playing && l.count ? Math.round(l.p95 + (r() - 0.4) * 90) : null)
  }
  /** Fills the charts as if the app had been running for some minutes. */
  warmUp(n = 150) { for (let i = 0; i < n; i++) this.sample() }

  // ---- special situations, by name

  scene(name, { tables = 10, ...config } = {}) {
    const play = () => { this.start({ ...DEFAULTS, tables, ...config }); this.passChecks(); this.advance(9); this.warmUp() }, stopped = () => { play(); this.advance(40); this.playedMs = 754000; this.stop() }
    const test = () => { this.check = { state: 'running', length: 'quick', progress: 0.42, text: 'Step 5 of 7: playing 6 tables at full speed, 7 seconds left.', result: null }; this.testTiming = { count: 5120, last: 1010, p50: 1002, p95: 1340, max: 1488, over: 12 } }
    const scenes = {
      idle: () => { this.load = 4; this.warmUp(40) },
      checking: () => { this.start({ ...DEFAULTS, tables, ...config }); for (let i = 0; i < 900 && this.stepAt < 1; i++) this.advance(); this.advance(2); this.warmUp(12) },
      playing: play,
      paused: () => { play(); this.pause() },
      'paused-dashboard': () => { play(); this.pause('dashboard-closed', TEXT.dashboard) },
      'paused-check': () => { this.start({ ...DEFAULTS, tables, ...config }); for (let i = 0; i < 900 && this.stepAt < 1; i++) this.advance(); this.tables[1].held = { code: 'too-slow', text: TEXT.tooSlow, canRetry: true }; this.pause('check-failed', 'Table 2 did not pass its check, so no more tables were opened. ' + TEXT.tooSlow) },
      'paused-slow': () => { this.start({ ...DEFAULTS, tables, ...config }); this.advance(3); this.pause('check-too-slow', 'The check of table 1 took too long, so no more tables were opened. Close other programs or choose fewer tables, then press Resume.') },
      'paused-solver': () => { play(); this.scene_solver(); this.pause('solver-blocked', TEXT.blocked) },
      'paused-ready-again': () => { play(); const { solver, diagnostics } = this; this.scene_solver(); this.pause('solver-blocked', TEXT.blocked); Object.assign(this, { solver, diagnostics }) },
      'paused-all-held': () => { play(); for (const t of this.tables) t.held = { code: 'too-slow', text: TEXT.tooSlow, canRetry: true }; this.pause('all-held', 'Every table is on hold, so play was paused. Press Resume to try all tables again.') },
      held: () => { play(); this.tables[Math.min(2, tables - 1)].held = { code: 'too-slow', text: TEXT.tooSlow, canRetry: true }; this.totals.late += 3; this.tables[Math.min(2, tables - 1)].stats.late += 3 },
      'held-two': () => { play(); this.tables[0].held = { code: 'user', text: TEXT.hold, canRetry: true }; this.tables[Math.min(4, tables - 1)].held = { code: 'sync', text: TEXT.sync, canRetry: true } },
      stopped,
      emergency: () => { play(); this.emergency() },
      'emergency-idle': () => { this.warmUp(20); this.emergency('the keys Ctrl+Alt+F12') },
      'solver-blocked': () => { this.warmUp(20); this.scene_solver() },
      'files-damaged': () => { this.warmUp(20); this.fileState = { state: 'done', ok: false, count: 41, at: Date.now(), restored: [], antivirus: true, text: 'Windows Security probably removed the poker solver (mwcli.exe). This is most likely a false alarm. Open Windows Security, choose Virus & threat protection, then Protection history, and allow the file. Then use Check & repair.', problems: [{ path: 'app/solver/mwcli.exe', problem: 'removed-again', text: 'The poker solver (mwcli.exe) was restored, but it disappeared or was blocked again. Windows Security probably removed it.' }] }
        this.solver = { ...this.solver, status: 'missing', text: TEXT.missing }
        this.diagnose('files', 'fail', this.fileState.text, ALLOW, 'open-windows-security'); this.diagnose('solver', 'fail', TEXT.missing, REPAIR, 'repair-files'); this.diagnose('solver-answer', 'fail', TEXT.missing, 'Repair the program files, then run the checks again. If that does not help, restart the PC.', 'repair-files') },
      'files-changed': () => { this.warmUp(20); this.fileState = { state: 'done', ok: false, count: 41, at: Date.now(), restored: [], antivirus: false, text: '2 of 41 program files are missing or changed. Use Check & repair to restore them.', problems: [{ path: 'app/engine/engine.js', problem: 'changed', text: 'The file engine.js is not the original file any more.' }, { path: 'app/solver/EightMax.exe', problem: 'missing', text: 'The study program (EightMax.exe) is missing.' }] }; this.diagnose('files', 'fail', this.fileState.text, REPAIR, 'repair-files') },
      'files-repairing': () => { this.warmUp(20); this.fileState = { state: 'repairing', ok: false, count: 41, at: Date.now(), restored: [], problems: [], antivirus: false, text: 'Restoring program files: 1 of 2.' }; this.diagnose('files', 'running', this.fileState.text) },
      'files-restored': () => { this.warmUp(20); this.fileState = { ...FILES_OK, at: Date.now(), restored: ['app/solver/mwcli.exe'], text: '1 file was restored. All 41 program files are complete now.' } },
      'no-launcher': () => { this.warmUp(20); this.fileState = null; this.diagnose('files', 'warn', 'Not checked, because the program was not started with "EightMax Workbench.exe".', 'Start "EightMax Workbench.exe" to have the program files checked.') },
      restarted: () => { this.warmUp(20); this.diagnostics.splice(9, 0, { id: 'restart', label: 'Restart of the inner program', status: 'warn', text: 'A part of the program stopped unexpectedly and was started again (1 time). All tables were stopped.', fix: 'You can press Start again. If it happens often, restart the PC and use "Test this PC".', action: null }) },
      'disk-full': () => { play(); this.diagnose('disk', 'fail', 'The disk is almost full: only 60 MB are free. History and reports may be lost.', 'Empty the recycle bin or delete files you do not need, then run the checks again.') },
      'no-gpu': () => { play(); this.gpu = { available: false, text: 'The load of the graphics card cannot be shown on this PC. That needs an NVIDIA card and its driver. ' + USE }; this.series.gpu = this.series.gpu.map(() => null); this.diagnose('graphics', 'ok', this.gpu.text) },
      'key-taken': () => { this.warmUp(20); this.hotkey = false },
      'check-running': () => { this.warmUp(30); test() },
      'check-after-play': () => { stopped(); test() },
      'check-paused': () => { play(); this.pause(); test() },
      'check-done': () => { this.warmUp(60); this.check = { state: 'done', length: 'quick', progress: 1, ...checkResult() } },
      'check-problem': () => { this.warmUp(60); this.check = { state: 'done', length: 'long', progress: 1, ...checkResult(true) } },
      'check-cancelled': () => { this.warmUp(30); this.check = { state: 'cancelled', length: 'long', progress: 0, text: 'You cancelled the test. No report was saved.', result: null } },
      'study-starting': () => { this.warmUp(20); this.study = { status: 'starting', url: null, text: 'Solver study is starting…' } },
      'study-running': () => { this.warmUp(20); this.study = { status: 'running', url: this.studyUrl, text: 'Solver study is running. Large calculations use up to half of the processor and can slow down tables that are playing.' } },
      'study-failed': () => { this.warmUp(20); this.study = { status: 'failed', url: null, text: 'Solver study did not start in time. Close other programs, then start it again.' } },
      'platform-error': () => { this.warmUp(20); this.platform = { ...this.platform, status: 'error', text: 'Open Poker did not accept the key. Copy it again from your Open Poker account and try once more.' } },
      'platform-waiting': () => { this.warmUp(20); this.platform = { ...this.platform, status: 'waiting', text: 'We have a seat. Waiting for the next hand.' } },
      'platform-paused': () => { play(); this.pause(); this.platform = { ...this.platform, status: 'waiting', text: 'We have a seat. Waiting for the next hand.' } },
      'platform-playing': () => { this.warmUp(20); this.platformTable = new SimTable(1, { ...DEFAULTS, seats: 6, stackBB: 100 }, this.seed + 99); this.platformTable.handNo = 212; while (this.platformTable.handNo < 214 || !this.ours || this.platformTable.status !== 'acting' || this.ours !== this.platformTable.decision) this.stepPlatform()
        this.platform = { ...this.platform, status: 'playing', text: 'Playing hand 214', hands: 213, decisions: 611, confirmed: 611, table: null } },
    }
    if (!scenes[name]) throw new Error('No such scene: ' + name + ' (' + Object.keys(scenes).join(', ') + ')')
    this.reset(); scenes[name](); this.changed()
    return this
  }
  scene_solver() { this.solver = { ...this.solver, status: 'blocked', text: TEXT.blocked }; for (const id of ['solver', 'solver-answer']) this.diagnose(id, 'fail', TEXT.blocked, ALLOW, 'open-windows-security') }
  diagnose(id, status, text, fix = null, action = null) { this.diagnostics = this.diagnostics.map((d) => d.id === id ? { ...d, status, text, fix, action } : d) }

  /** One step at the table of the platform. We sit in seat 3. */
  stepPlatform() {
    const t = this.platformTable, before = t.decision; t.step(); if (t.decision !== before && t.decision.seat === 2) { this.ours = t.decision; this.remember(t, { source: 'openpoker', session: 'fixture-platform', table: null }) }
    this.platform = { ...this.platform, text: 'Playing hand ' + t.handNo }; this.changed()
  }
  /** Only our own cards are known, and only our own decisions, with their time. The last seat is empty. */
  platformView() {
    const t = this.platformTable, v = t.view(null), next = t.position(t.t.actor), foreign = v.status === 'acting' && t.decision !== this.ours
    return { ...v, held: null, ...(foreign ? { status: 'thinking', text: next + ' is thinking' } : {}), decision: this.ours || null, seats: [...v.seats.map((s) => s.seat === 2 ? s : { ...s, cards: [] }), { seat: v.seats.length, position: null, stack: 0, bet: 0, total: 0, folded: false, allIn: false, out: true, cards: [], last: null }],
      actions: v.actions.map((a) => a.seat === 2 ? a : { ...a, ms: null }), stats: { hands: 213, decisions: 611, late: 0, refused: 0, retries: 0, p50: this.ours ? this.ours.ms : null, p95: this.ours ? this.ours.ms : null } }
  }

  // ---- the state (SPEC.md section 6)

  text() {
    const held = this.tables.filter((t) => t.held).length
    return { idle: 'Ready to start', checking: this.stepAt === 0 ? 'Checking table 1' : 'Opening ' + plural(this.tables.length, 'table'), running: plural(this.tables.length - held, 'table') + ' playing' + (held ? ', ' + held + ' on hold' : ''), paused: 'Paused', stopped: 'Stopped', emergency: 'Emergency stop' }[this.state_]
  }
  step() {
    if (!this.config || !(this.state_ === 'checking' || (this.state_ === 'paused' && this.before === 'checking'))) return null
    const steps = this.steps(), open = steps[this.stepAt], next = steps[this.stepAt + 1] ?? null
    return { open, next, target: this.config.tables, text: 'Checking ' + plural(open, 'table') + (next === null ? '' : ' before opening more') }
  }
  state() {
    const s = this.state_, open = this.playing || s === 'paused', ready = this.solver.status === 'ready', quiet = s === 'paused' ? 'paused' : this.playing ? null : 'stopped', last = (k) => this.series[k][this.series[k].length - 1] ?? null, thinking = this.tables.filter((t) => t.status === 'thinking' && this.playing).length, { waits } = this
    const out = { ok: true, v: 1, rev: this.rev, time: Date.now(), app: { name: 'EightMax Workbench', version: '0.37.0', milestone: '6.12', build: '0123456789abcdef', launcher: true, hotkey: this.hotkey },
      session: { id: this.config ? 'fixture' : null, state: s, text: this.text(), reason: s === 'paused' && ready && /^solver-/.test(this.reason.code) ? READY_AGAIN : this.reason, waits: waits && waits[1], can: { start: ready && !open && s !== 'emergency' && !waits, pause: this.playing, resume: s === 'paused' && ready && !waits, stop: open, emergency: s !== 'emergency', reset: s === 'emergency' },
        config: this.config, step: this.step(), startedAt: this.startedAt, playedMs: this.playedMs || (this.startedAt ? Date.now() - this.startedAt : 0), totals: { ...this.totals }, p50: this.config ? this.timing.view().p50 : null, audited: this.config ? { hands: this.totals.hands, actions: this.totals.decisions, showdowns: 0, sidePotHands: 0, splitPots: 0, allInHands: 0 } : null },
      solver: { ...this.solver, busy: Math.min(thinking, this.solver.slots), queued: Math.max(0, thinking - this.solver.slots) },
      performance: { cpu: { percent: last('cpu'), name: 'AMD Ryzen 9 9950X3D 16-Core Processor', threads: 32 }, memory: { percent: last('memory'), usedMB: 20214, totalMB: 65192, appMB: 164 }, gpu: this.gpu.available ? { ...this.gpu, percent: last('gpu') } : this.gpu, latency: { ...(this.check.state === 'running' && this.testTiming || { ...this.timing.view(), over: this.totals.late }), limit: LIMIT }, series: this.series },
      tables: this.tables.map((t) => t.view(quiet)), platform: { ...this.platform, table: this.platform.status === 'playing' && this.platformTable ? this.platformView() : this.platform.table },
      check: this.check, diagnostics: this.hotkey === false ? this.diagnostics.toSpliced(9, 0, KEY_TAKEN) : this.diagnostics, files: this.fileState, study: this.study, settings: { last: this.last, showCards: this.showCards !== false } }
    return this.patch ? this.patch(out) || out : out
  }

  changed() { this.rev++; if (!this.streams.size || this.pushTimer) return; this.pushTimer = setTimeout(() => { this.pushTimer = null; this.push() }, 200) }
  push() { const line = JSON.stringify(this.state()) + '\n'; for (const res of this.streams) res.write(line) }

  // ---- HTTP

  async listen(port = 0) {
    this.studyServer = http.createServer((_, res) => { res.setHeader('Content-Type', 'text/html'); res.end('<!DOCTYPE html><title>Study</title><body style="background:#0a0e16;color:#e8ecf4;font-family:sans-serif"><h1>Study app (stand-in)</h1><input aria-label="field">') })
    await new Promise((r) => this.studyServer.listen(0, '127.0.0.1', r)); this.studyUrl = 'http://127.0.0.1:' + this.studyServer.address().port + '/'
    this.server = http.createServer((req, res) => this.answer(req, res).catch((e) => { if (!res.headersSent) { res.statusCode = 500; res.end(JSON.stringify({ ok: false, code: 'fixture', message: String(e.stack) })) } }))
    await new Promise((r) => this.server.listen(port, '127.0.0.1', r)); this.port = this.server.address().port
    this.beat = setInterval(() => { if (this.live) this.sample(); this.push() }, 2000)
    return this.url
  }
  get url() { return 'http://127.0.0.1:' + this.port + '/#' + this.token }
  /** The service is gone: open streams end, new requests are refused. */
  async vanish() { for (const s of this.streams) s.destroy(); this.streams.clear(); this.server.closeAllConnections(); await new Promise((r) => this.server.close(r)) }
  /** The service is back on the same port with the same key. */
  async comeBack() { await new Promise((r) => this.server.listen(this.port, '127.0.0.1', r)) }
  async close() { this.halt(); clearInterval(this.beat); clearTimeout(this.pushTimer); for (const s of [this.server, this.studyServer]) if (s) { s.closeAllConnections(); s.close() } }

  async answer(req, res) {
    const url = new URL(req.url, 'http://127.0.0.1'), json = (status, body) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(body)) }
    for (const [k, v] of Object.entries(HEADERS)) res.setHeader(k, v)
    if (!url.pathname.startsWith('/api/')) {
      const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1)
      if (!this.files.includes(name) || !fs.existsSync(path.join(UI, name))) return json(404, { ok: false, code: 'not-found', message: 'There is no such page.' })
      res.setHeader('Content-Type', TYPES[path.extname(name)]); return res.end(fs.readFileSync(path.join(UI, name)))
    }
    if (req.headers.authorization !== 'Bearer ' + this.token) return json(401, { ok: false, code: 'token', message: 'This window belongs to an earlier start of the app.' })
    if (req.headers.origin && req.headers.origin !== 'http://127.0.0.1:' + this.port) return json(403, { ok: false, code: 'origin', message: 'Not allowed.' })
    let body = ''; for await (const part of req) body += part
    let data = {}; try { data = body ? JSON.parse(body) : {} } catch { return json(400, { ok: false, code: 'bad-json', message: 'The request was not readable.' }) }
    const name = req.method + ' ' + url.pathname
    if (url.pathname !== '/api/stream') this.requests.push({ name, query: Object.fromEntries(url.searchParams), body: data })
    if (this.delay) await new Promise((r) => setTimeout(r, this.delay))
    if (this.failNext && req.method === 'POST') { const f = this.failNext; this.failNext = null; return json(409, { ok: false, code: f.code || 'no', message: f.message }) }
    if (name === 'GET /api/stream') {
      res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8'); res.write(JSON.stringify(this.state()) + '\n'); this.streams.add(res); req.on('close', () => this.streams.delete(res)); return
    }
    const send = (type, file, text) => { res.setHeader('Content-Type', type); res.setHeader('Content-Disposition', 'attachment; filename="' + file + '"'); res.end(text) }
    const t = url.searchParams.get('table'), limit = Number(url.searchParams.get('limit')) || 100, platform = url.searchParams.get('source') === 'platform', kept = this.decisions.filter((x) => (x.source === 'openpoker') === platform), mine = (x) => !t || x.table === Number(t), named = (file) => platform ? file.replace('EightMax', 'EightMax-platform') : file
    try {
      switch (name) {
        case 'GET /api/state': return json(200, { ok: true, ...this.state() })
        case 'GET /api/history': return json(200, { ok: true, decisions: kept.filter(mine).slice(-limit).reverse(), hands: platform ? [] : this.hands.filter(mine).slice(-limit).reverse(), stats: this.stats() })
        case 'GET /api/export/decisions.csv': return send('text/csv; charset=utf-8', named('EightMax-decisions.csv'), '\ufeffTime (UTC),Table\r\n' + kept.map((d) => new Date(d.time).toISOString() + ',' + d.table).join('\r\n') + '\r\n')
        case 'GET /api/export/session.json': return send('application/json', named('EightMax-session.json'), JSON.stringify({ format: 'eightmax-workbench-session', decisions: kept }))
        case 'GET /api/check/report': return send('application/json', 'EightMax-PC-test.json', JSON.stringify(this.check.result))
        case 'POST /api/session/start': this.start(data.config); break
        case 'POST /api/session/pause': this.pause(); break
        case 'POST /api/session/resume': this.resume(); break
        case 'POST /api/session/stop': this.stop(); break
        case 'POST /api/session/emergency': this.emergency(); break
        case 'POST /api/session/reset': this.clear(); break
        case 'POST /api/session/speed': this.setSpeed(data.speed); break
        case 'POST /api/table/hold': this.hold(data.table); break
        case 'POST /api/table/release': this.release(data.table); break
        case 'POST /api/settings': this.showCards = data.showCards; this.changed(); break
        case 'POST /api/check/run': this.runCheck(data.length); break
        case 'POST /api/check/cancel': clearInterval(this.checkTimer); this.check = { ...this.check, state: 'cancelled', progress: 0, text: 'You cancelled the test. No report was saved.' }; this.changed(); break
        case 'POST /api/diagnostics/run': this.diagnostics = this.diagnostics.map((d) => ({ ...d, status: 'running', text: 'Checking' })); this.changed(); setTimeout(() => { this.diagnostics = DIAGNOSTICS.map((d) => ({ ...d })); this.changed() }, 500); break
        case 'POST /api/files/check': case 'POST /api/files/repair': this.fileState = { ...this.fileState, state: name.endsWith('repair') ? 'repairing' : 'checking', text: 'Checking the program files' }; this.changed(); setTimeout(() => { this.fileState = { ...FILES_OK, at: Date.now() }; this.changed() }, 500); break
        case 'POST /api/open': break
        case 'POST /api/study/start': this.study = { status: 'starting', url: null, text: 'Solver study is starting…' }; this.changed(); setTimeout(() => { this.study = { status: 'running', url: this.studyUrl, text: 'Solver study is running.' }; this.changed() }, 400); break
        case 'POST /api/study/stop': this.study = { status: 'off', url: null, text: 'Solver study is not running.' }; this.changed(); break
        case 'POST /api/platform/test': case 'POST /api/platform/connect': if (!data.key) throw new UserError('no-key', 'Enter the key that Open Poker gave you.'); this.onlyOne(); if (name.endsWith('connect')) { this.platform = { ...this.platform, status: 'signed-in', text: 'Signed in as a bot' }; this.changed() } else return json(200, { ok: true, text: 'The key works. Open Poker knows this bot.' }); break
        case 'POST /api/platform/disconnect': this.platform = { ...this.platform, status: 'off', text: 'Not connected', table: null }; this.changed(); break
        case 'POST /api/exit': json(200, { ok: true }); setTimeout(() => this.vanish(), 50); return
        default: return json(404, { ok: false, code: 'not-found', message: 'The app does not know this request.' })
      }
      json(200, { ok: true })
    } catch (e) { if (!(e instanceof UserError)) throw e; json(409, { ok: false, code: e.code, message: e.message }) }
  }

  runCheck(length) {
    if (!['quick', 'long'].includes(length)) throw new UserError('bad-setting', 'Choose the quick or the long test.')
    this.onlyOne()
    if (this.playing) throw new UserError('session-playing', 'Tables are playing in the simulator. Press Pause or Stop there first.')
    this.check = { state: 'running', length, progress: 0, text: 'Step 1 of 7: checking the solver.', result: null }; this.testTiming = { ...new Timing().view(), over: 0 }; this.changed()
    this.checkTimer = setInterval(() => { const p = Math.min(1, this.check.progress + 0.25); this.check = p >= 1 ? { state: 'done', length, progress: 1, ...checkResult() } : { ...this.check, progress: p, text: 'Step 3 of 7: playing 2 tables at full speed, 5 seconds left.' }; if (p >= 1) clearInterval(this.checkTimer); this.changed() }, 250)
  }

  stats() {
    const seat = new Map(), pos = new Map()
    for (const h of this.hands) for (const p of h.players) for (const [map, key, id] of [[seat, h.table + '/' + p.seat, { table: h.table, seat: p.seat }], [pos, p.position, { position: p.position }]]) {
      if (!map.has(key)) map.set(key, { ...id, hands: 0, vpip: 0, pfr: 0, threeOpp: 0, three: 0, fourOpp: 0, four: 0 })
      const row = map.get(key), mine = h.actions.filter((a) => a.street === 'preflop' && a.seat === p.seat); row.hands++; if (mine.some((a) => a.type === 'call' || a.type === 'raise')) row.vpip++; if (mine.some((a) => a.type === 'raise')) row.pfr++; row.threeOpp++; if (mine.length > 1) row.three++
    }
    const order = PM.LABELS[8]
    return { bySeat: [...seat.values()].sort((a, b) => a.table - b.table || a.seat - b.seat), byPosition: [...pos.values()].sort((a, b) => order.indexOf(a.position) - order.indexOf(b.position)) }
  }
}

/** { text, result } of a finished test, with the same fields as the app. problem: a slow PC, long test. */
function checkResult(problem = false) {
  const GOOD = 'Every action was correct and in time.', SLOW = 'Too many decisions took longer than 1.5 seconds.', load = { memory: 31, memoryMax: 32, gpu: 3, gpuMax: 6, appMB: 170, appMBMax: 181, rulesCheck: null, events: {} }
  const row = (tables, p50, p95, max, cpu, bad, more) => ({ tables, ok: !bad, status: bad ? 'failed' : 'passed', text: bad || GOOD, code: bad ? 'slow' : null, seconds: 12.1, hands: tables * 7, decisions: Math.round(tables * 12100 / p50), confirmed: Math.round(tables * 12100 / p50), late: bad ? 31 : 0, refused: 0, retries: bad ? 31 : 0, held: 0, decisionsPerSecond: Math.round(tables * 1000 / p50), p50, p95, max, cpu, cpuMax: Math.min(100, cpu + 9), ...load, endurance: false, ...more })
  const rows = !problem ? [row(1, 71, 104, 131, 9), row(2, 74, 118, 152, 14), row(4, 82, 141, 197, 27), row(6, 91, 166, 244, 38), row(8, 104, 201, 288, 49), row(10, 117, 236, 341, 58)]
    : [row(1, 310, 480, 702, 41), row(2, 420, 690, 1010, 74), row(4, 760, 1180, 1433, 98), row(6, 1120, 1498, 1499, 100, SLOW), row(8, 1290, 1499, 1500, 100, 'Table 3 was stopped because the solver was too slow three times in a row.'), { tables: 10, ok: false, status: 'not-played', text: 'Not played, because 8 tables could not be opened.', endurance: false }, row(4, 771, 1204, 1496, 97, null, { seconds: 1800.4, endurance: true })]
  const text = problem ? 'This PC plays up to 4 tables well at full speed. With 6 tables there was a problem: ' + SLOW + ' 4 tables also went well for 30 minutes.' : 'Passed. This PC plays 10 tables at full speed without problems.'
  return { text, result: { ok: !problem, text, recommended: problem ? 4 : 10, test: problem ? 'long' : 'quick', solverStudyOpen: false, rows, file: 'pc-test-fixture.json' } }
}

module.exports = { Fixture, SimTable, said, FILES, HEADERS, DEFAULTS }

if (require.main === module) {
  const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1] }
  const f = new Fixture()
  f.listen(Number(arg('port', 0))).then((url) => { f.scene(arg('scene', 'playing'), { tables: Number(arg('tables', 10)) }); f.live = true; if (f.playing) f.run(); console.log(url) })
}
