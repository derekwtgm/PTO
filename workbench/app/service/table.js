'use strict'
// One simulator table: its cards, its rules, its tickets. Nothing in here is shared with another table.
const EM = require('../engine/engine.js')
const ST = require('../engine/sim-tournament.js')
const TS = require('../engine/tournament-structure.js')
const { TableAudit } = require('../engine/sim-audit.js')
const { LIMIT_MS, NO_PRIZES, SEATS, capture, wire, check, inBlinds } = require('./decision.js')
const { Refusal, SyncError } = require('./errors.js')

const BLINDS = Object.freeze({ sb: 50, bb: 100, ante: 10 })
const HANDS_PER_LEVEL = 8
const PRIZE_POOL = 10000               // so one prize unit is 0.01 % of the pool
const RANKING = ['a high card', 'a pair', 'two pair', 'three of a kind', 'a straight', 'a flush', 'a full house', 'four of a kind', 'a straight flush']

/** Independent number stream per table, round and session (splitmix32). Depends on nothing else, so a table plays the same alone or among ten. */
function tableSeed(seed, table, round = 0) {
  let x = (seed ^ Math.imul(table, 0x9e3779b9) ^ Math.imul(round + 1, 0x85ebca6b)) >>> 0
  x = Math.imul(x ^ (x >>> 16), 0x21f0aaad); x = Math.imul(x ^ (x >>> 15), 0x735a2d97)
  return (x ^ (x >>> 15)) >>> 0 || 1
}

function structure(config) {
  const base = config.blinds === 'rising' ? TS.preset('standard-hands') : TS.preset('fixed-25bb')
  if (config.blinds === 'rising') { base.name = 'Blinds go up every ' + HANDS_PER_LEVEL + ' hands'; base.speed = 'custom'; base.breaks = []; base.levels = base.levels.map((l) => ({ ...l, hands: HANDS_PER_LEVEL })) }
  return { ...base, startingStack: Math.round(config.stackBB * BLINDS.bb) }
}

class GameTable {
  #issued = new WeakSet(); #spent = new WeakSet(); #open = null; #audit; #session = null; #last = []; #counted = null

  constructor({ id, config, seed }) {
    this.id = id; this.config = config; this.seed = seed
    this.round = 0                      // tournaments played before this one, or new starts after a problem
    this.handNo = 0                     // counts through tournaments; the engine starts again at 1
    this.audited = { hands: 0, actions: 0, showdowns: 0, sidePotHands: 0, splitPots: 0, allInHands: 0 }
    this.lastWinner = null
    this.#setUp()
  }

  #setUp() {
    const { mode, seats, stackBB } = this.config, seed = tableSeed(this.seed, this.id, this.round)
    this.prizes = NO_PRIZES
    if (mode === 'tournament') {
      const payouts = this.config.payouts === 'top3' ? TS.payoutPreset('top-3', PRIZE_POOL) : null
      if (payouts) this.prizes = Object.freeze([...TS.prizeAmounts(payouts), ...NO_PRIZES].slice(0, SEATS))
      const { setup } = ST.setupFromOptions({ format: 'tournament-' + seats + 'max', structure: structure(this.config), payouts })
      this.#session = new ST.TournamentSession({ setup, id: this.id, seed, label: 'table ' + this.id })
      this.t = this.#session.t
    } else {
      this.#session = null; this.stacks = new Array(seats).fill(Math.round(stackBB * BLINDS.bb))
      this.t = new ST.TournamentTable(this.id, seed, seats, { persistentStacks: false, blinds: BLINDS, anteType: 'individual' })
      this.t.setNextStacks(this.stacks)
    }
    this.#open = null; this.#counted = null; this.result = null; this.actions = []; this.decision = null; this.#last = new Array(seats).fill(null)
  }

  /** After a problem that makes the current hand unusable: fresh cards and stacks. */
  renew() { this.round++; this.#setUp() }

  get playing() { return this.t.status === 'playing' }
  get positions() { return this.#audit ? this.#audit.positions() || [] : [] }
  position(seat) { return this.positions[seat] || 'Seat ' + (seat + 1) }

  /** Deals the next hand. Returns 'dealt', or 'won' when the tournament just ended (the next call starts a new one). */
  deal() {
    if (this.playing) throw new SyncError('A new hand was asked for while one is being played')
    let before = this.stacks
    if (this.#session) {
      if (this.#session.complete) this.renew()
      before = this.t.players.map((p) => p.stack)
      const now = this.#session.nextHand()
      if (now === 'complete') {
        const r = this.#session.report()
        if (!r.audit.ok) throw new SyncError('The tournament result does not match the independent rule check: ' + r.audit.firstProblems[0].message)
        this.lastWinner = r.winner
        return 'won'
      }
      if (now !== 'started') throw new SyncError('The next hand could not be dealt (' + now + ')')
      this.#audit = this.#session.audit
    } else {
      const dealer = this.t.dealer
      this.#audit = new TableAudit({ seats: this.t.players.length, blinds: this.t.blinds, anteType: this.t.anteType })
      this.t.startHand()
      this.#audit.afterStart(this.t, true, this.stacks.slice(), dealer)
    }
    this.#mustAgree()
    this.handNo++; this.result = null; this.actions = []; this.#last.fill(null)
    // Everybody can be all-in from the blinds alone. The engine has then paid out already, so the bets follow from the stacks.
    if (!this.playing) this.#finished(this.t.players.map((p, i) => before[i] - p.stack + this.t.awards[i]))
    return 'dealt'
  }

  #mustAgree() { if (!this.#audit.ok) throw new SyncError('The table does not agree with the independent rule check: ' + this.#audit.summary().firstProblems[0].message) }

  /** One ticket for the player to act: at most one action, within the time limit. An older ticket of this table becomes worthless. */
  issue(id, turnStarted) {
    const view = capture(this.t)
    const ticket = Object.freeze({ id, table: this.id, hand: this.handNo, revision: this.t.revision, seat: view.seat, wire: wire(id, view, this.prizes), turnStarted, expires: turnStarted + LIMIT_MS })
    this.#issued.add(ticket); this.#open = ticket
    return ticket
  }

  /** Makes the open ticket worthless (pause, stop, hold). */
  discard() { this.#open = null }

  /**
   * Carries out the solver's answer for a ticket. Throws a Refusal when nothing was changed, a SyncError when the
   * action was carried out but cannot be confirmed. Returns the confirmed decision.
   */
  commit(ticket, answer, now) {
    const t = this.t, no = (code, message) => { throw new Refusal(code, message) }
    if (!this.#issued.has(ticket)) no('wrong-table', 'This decision belongs to another table')
    if (this.#spent.has(ticket)) no('used', 'This decision was already carried out')
    if (ticket !== this.#open) no('stale', 'This decision was replaced by a newer one')
    if (!(now <= ticket.expires)) no('expired', 'The decision came too late')
    if (!this.playing) no('not-playing', 'No hand is being played')
    if (t.actor !== ticket.seat) no('wrong-seat', 'Another player has to act')
    const view = capture(t)
    if (this.handNo !== ticket.hand || t.revision !== ticket.revision || wire(ticket.id, view, this.prizes) !== ticket.wire) no('stale', 'The table has moved on')
    const d = check(answer.reply, ticket.id, view, { prizes: this.prizes })

    const { seat } = ticket, before = { pot: t.pot(), actions: t.actions, revision: t.revision, note: t.noteSequence, totals: t.players.map((p) => p.total) }
    const position = this.position(seat)
    this.#spent.add(ticket); this.#open = null
    try {
      const request = t.request(d.type, d.amount, now)
      t.execute({ ...request, expires: ticket.expires }, now)
      if (!this.#session) this.#audit.afterAction(t, { seat, type: d.type, amount: d.amount })   // tournaments: the session's audit watches by itself
    } catch (e) { throw new SyncError('The table did not carry out the decision: ' + e.message) }
    before.totals[seat] += d.paid
    this.#confirm(d, seat, view, before)

    const ms = now - ticket.turnStarted, done = { street: view.street, seat, position, type: d.type, amount: d.amount, paid: d.paid, allIn: d.allIn, ms }
    this.actions.push(done); this.#last[seat] = { type: d.type, amount: d.amount }
    this.decision = { id: ticket.id, ...done, cards: view.hero, board: view.board, pot: view.pot, bb: view.bb, samples: d.samples, exact: d.exact, close: d.close,
      utility: d.utility, value: d.value, solverMs: d.solverMs, waitMs: answer.waitMs ?? null, choices: d.choices }
    if (!this.playing) this.#finished(before.totals)
    return this.decision
  }

  /** The table's own record must show exactly this action once, and exactly these chips. */
  #confirm(d, seat, view, before) {
    const t = this.t, note = t.history.find((n) => n.sequence === before.note + 1)
    const said = t.players[seat].name + ' ' + d.type + (d.type === 'raise' ? ' to ' + (d.amount / 100).toFixed(2) + ' BB' : d.type === 'call' ? ' ' + (d.paid / 100).toFixed(2) + ' BB' : '')
    if (!note || note.message !== said || note.street !== view.street || note.revision !== before.revision + 1 || t.actions !== before.actions + 1) throw new SyncError('The table recorded another action than the one decided')
    const pot = this.playing ? t.pot() : t.awards.reduce((a, b) => a + b, 0)
    if (pot !== before.pot + d.paid) throw new SyncError('The pot does not match the action')
    this.#mustAgree()
  }

  #finished(totals) {
    const t = this.t, { showdowns, sidePotHands, splitPots, allInHands } = this.#audit.stats, now = { showdowns, sidePotHands, splitPots, allInHands }
    this.audited.hands++; this.audited.actions += this.actions.length
    for (const k of Object.keys(now)) this.audited[k] += now[k] - (this.#counted ? this.#counted[k] : 0)
    this.#counted = this.#session ? now : null   // a tournament's audit counts all its hands, a practice audit only one
    this.result = this.#describe(totals)
    if (this.#session && t.players.filter((p) => p.stack > 0).length < 2) this.lastWinner = t.players.findIndex((p) => p.stack > 0)
  }

  /** Who won what. Chips nobody called go back to the bettor and are not a win. */
  #describe(totals) {
    const t = this.t, got = t.awards.slice(), top = Math.max(...totals), who = totals.indexOf(top), second = Math.max(0, ...totals.filter((_, i) => i !== who))
    if (top > second && !t.players[who].folded && got[who] >= top - second) got[who] -= top - second
    const live = t.players.filter((p) => !p.folded).length, shown = live > 1 && t.board.length === 5
    const winners = got.map((amount, seat) => ({ seat, position: this.position(seat), amount })).filter((w) => w.amount > 0)
    const hand = (seat) => RANKING[Math.floor(EM.evaluate(t.players[seat].cards.concat(t.board)) / 15 ** 5)]
    for (const w of winners) if (shown) w.hand = hand(w.seat)
    const bb = (x) => inBlinds(x, t.blinds.bb), using = (w) => w.hand ? ' with ' + w.hand : ''
    const equal = winners.length > 1 && winners.every((w) => Math.abs(w.amount - winners[0].amount) <= SEATS && w.hand === winners[0].hand)
    const text = !winners.length ? 'The bets were returned'
      : equal ? winners.slice(0, -1).map((w) => w.position).join(', ') + ' and ' + winners.at(-1).position + ' share ' + bb(winners.reduce((a, w) => a + w.amount, 0)) + using(winners[0])
        : winners.map((w) => w.position + ' wins ' + bb(w.amount) + using(w)).join(', ')
    return { winners, showdown: shown, text }
  }

  /** What the dashboard shows of the game itself (SPEC.md section 6). */
  view() {
    const t = this.t, positions = this.positions, playing = this.playing
    const v = { hand: this.handNo, street: playing || this.result ? (t.street === 'ready' ? 'preflop' : t.street) : 'preflop', board: t.board.slice(),
      pot: playing ? t.pot() : t.awards.reduce((a, b) => a + b, 0), sb: t.blinds.sb, bb: t.blinds.bb, ante: t.blinds.ante, dealer: t.dealer, actor: playing ? t.actor : -1,
      seats: t.players.map((p, i) => ({ seat: i, position: positions[i] || null, stack: p.stack, bet: p.bet, total: p.total, folded: p.folded && p.cards.length > 0, allIn: playing && !p.folded && p.stack === 0 && p.total > 0,
        out: this.handNo > 0 && p.cards.length === 0 && p.stack === 0, cards: p.cards.slice(), last: this.#last[i] })),
      decision: this.decision ? this.#shown(this.decision) : null, actions: this.actions.slice(), result: this.result, tournament: null }
    if (this.#session) {
      const i = this.#session.info()
      v.tournament = { number: this.round + 1, level: i.level, sb: i.sb, bb: i.bb, ante: i.ante, handsToNextLevel: i.levelHandsLeft, left: i.playersLeft, players: i.startPlayers, lastWinner: this.lastWinner === null ? null : 'Seat ' + (this.lastWinner + 1) }
    }
    return v
  }

  #shown(d) {
    const prize = d.utility === 'ICM', unit = (x) => prize ? x / (PRIZE_POOL / 100) : x / d.bb
    return { id: d.id, seat: d.seat, position: d.position, street: d.street, cards: d.cards, board: d.board, type: d.type, amount: d.amount, paid: d.paid, allIn: d.allIn, bb: d.bb,
      ms: d.ms, solverMs: d.solverMs, waitMs: d.waitMs, samples: d.samples, exact: d.exact, close: d.close, evUnit: prize ? 'prize' : 'bb', ev: unit(d.value),
      choices: d.choices.map((x) => ({ type: x.type, amount: x.amount, ev: unit(x.value), chosen: x.type === d.type && x.amount === d.amount })) }
  }
}

module.exports = { GameTable, tableSeed, BLINDS, HANDS_PER_LEVEL, PRIZE_POOL }
