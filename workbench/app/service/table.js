'use strict'
// One simulator table: its cards, its rules, its tickets. Nothing in here is shared with another table.
const EM = require('../engine/engine.js')
const ST = require('../engine/sim-tournament.js')
const CS = require('../engine/sim-cash.js')
const TS = require('../engine/tournament-structure.js')
const { TableAudit } = require('../engine/sim-audit.js')
const { LIMIT_MS, NO_PRIZES, SEATS, capture, wireRead, checkRead, behind, possible, illegal, paidFor, shown, calculated, inBlinds } = require('./decision.js')
const { NEWEST, MOST_CHIPS, helperOf, ableWith, ask, read } = require('./versions.js')
const { BLINDS, PRIZE_POOL, YOU, ANTES, STYLES, structureOf, stacksOf, payoutsOf, placesOf, trustOf, stageOf } = require('./config.js')
const { Refusal, SyncError } = require('./errors.js')
const { USUAL } = require('./pace.js')

const RANKING = ['a high card', 'a pair', 'two pair', 'three of a kind', 'a straight', 'a flush', 'a full house', 'four of a kind', 'a straight flush']
/** The bets and raises that are offered to them after the flop, as parts of the pot (after a call): the sizes that 5.41 looks at too. */
const POT_SIZES = Object.freeze([[0.2, '20 % of the pot'], [0.25, 'a quarter of the pot'], [1 / 3, 'a third of the pot'], [0.5, 'half the pot'], [2 / 3, 'two thirds of the pot'], [0.75, 'three quarters of the pot'], [1, 'the pot'],
  [1.25, '125 % of the pot'], [1.5, 'one and a half times the pot'], [2, 'twice the pot']])
const isInt = Number.isSafeInteger

/** Independent number stream per table, round and session (splitmix32). Depends on nothing else, so a table plays the same alone or among ten. */
function tableSeed(seed, table, round = 0) { return mixed(seed ^ Math.imul(table, 0x9e3779b9) ^ Math.imul(round + 1, 0x85ebca6b)) || 1 }
function mixed(x) {
  x >>>= 0
  x = Math.imul(x ^ (x >>> 16), 0x21f0aaad); x = Math.imul(x ^ (x >>> 15), 0x735a2d97)
  return (x ^ (x >>> 15)) >>> 0
}

class GameTable {
  #issued = new WeakMap(); #spent = new WeakSet(); #open = null; #audit; #session = null; #cash = null; #late = false; #last = []; #counted = null; #before = []; #trust; #field

  /** build: of the solver whose answers are accepted. saved: what save() of a table with the same settings gave. */
  constructor({ id, config, seed, build, saved = null }) {
    this.id = id; this.config = config; this.seed = seed; this.build = build
    this.round = 0                      // tournaments played before this one, or new starts after a problem
    this.handNo = 0                     // counts through tournaments; the engine starts again at 1
    this.audited = { hands: 0, actions: 0, showdowns: 0, sidePotHands: 0, splitPots: 0, allInHands: 0 }
    this.lastWinner = null; this.you = config.you ? YOU : null
    this.last = null                    // what the user got in the tournament before this one (an entry of placesOf), or null
    // What 5.41 knows about the players: for each seat what --read541 said last, or null. It stays when a new tournament begins at this table. unread: the last hand, until it was read.
    this.#trust = trustOf(config); this.habits = this.#trust && this.#adjusts() ? { hands: 0, seats: new Array(SEATS).fill(null), unread: null } : null
    if (saved) this.#restore(saved); else this.#setUp()
  }

  #setUp(saved = null) {
    const c = this.config, seed = tableSeed(this.seed, this.id, this.round), size = c.seats > 6 ? 8 : 6, label = 'table ' + this.id
    const stage = stageOf(c)             // practice hands can be played as at a stage of a larger tournament
    this.prizes = stage.prizes.length ? Object.freeze(stage.prizes) : NO_PRIZES; this.#field = stage.field; this.stacks = stacksOf(c); this.#session = this.#cash = null
    const all = [...this.stacks, ...new Array(size - c.seats).fill(0)]        // the engine knows tables for six and for eight; the other chairs stay empty
    if (c.mode === 'tournament') {
      const payouts = payoutsOf(c), structure = structureOf(c)
      if (payouts) this.prizes = Object.freeze([...TS.prizeAmounts(payouts), ...NO_PRIZES].slice(0, SEATS))
      this.#late = c.ante === 'each' && !structure.levels[0].ante; if (this.#late) structure.levels[0].ante = 1
      const { setup } = ST.setupFromOptions({ format: 'tournament-' + size + 'max', structure, payouts, stacks: all })
      this.#session = saved ? this.#sameGame(ST.TournamentSession.load(saved), setup, seed) : new ST.TournamentSession({ setup, id: this.id, seed, label })
      this.t = this.#session.t; this.#firstAnte(0)
    } else if (c.mode === 'cash') {
      const { setup } = CS.cashFromOptions({ format: 'cash-' + size + 'max', stacks: all, sb: BLINDS.sb, bb: BLINDS.bb, ante: c.ante === 'each' ? BLINDS.ante : 0, minBuyIn: Math.min(...this.stacks), maxBuyIn: Math.max(...this.stacks),
        straddle: c.straddle ? 2 * BLINDS.bb : 0, rakePercent: c.rake, rakeCap: Math.round(c.rakeCap * BLINDS.bb), rebuy: 'automatic' })
      this.#cash = new CS.CashSession({ setup, id: this.id, seed, label })
      this.t = this.#cash.t; if (saved) this.#fillCash(saved)
    } else {
      const ante = c.ante === 'big' ? BLINDS.bb : c.ante === 'each' ? BLINDS.ante : 0
      this.t = new ST.TournamentTable(this.id, seed, c.seats, { persistentStacks: false, blinds: { ...BLINDS, ante }, anteType: ANTES[c.ante] })
      this.t.setNextStacks(this.stacks)
    }
    this.#audit = this.#session?.audit || this.t.audit
    this.#open = null; this.#counted = null; this.result = null; this.actions = []; this.decision = null; this.#last = new Array(SEATS).fill(null)
  }

  /**
   * An ante that everybody pays may begin in a later level. The engine plays that, but refuses it when it checks a blind plan or loads
   * a tournament. For these moments the first level has an ante of one chip.
   */
  #firstAnte(chips) {
    if (!this.#late) return
    const { structure, levelIndex, t } = this.#session
    structure.levels[0].ante = chips; if (levelIndex === 0) t.blinds = { ...t.blinds, ante: chips }
  }

  /** After a problem that makes the current hand unusable: fresh cards and stacks. */
  renew() {
    const all = this.#places(), mine = all.find((x) => x.you)
    if (mine) { this.last = mine; if (all[0].place > 1) this.lastWinner = null }      // a tournament that was broken off has no winner, and the one before had another
    this.round++; this.#setUp()
  }

  /** Who is out of the tournament, and who has won it. A place is certain as soon as the hand is over. */
  #places() { return this.#session ? placesOf(this.#session.finishers, this.config) : [] }

  get playing() { return this.t.status === 'playing' }
  /** Is it the user who has to act? */
  get yours() { return this.playing && this.you !== null && this.t.actor === this.you }
  get positions() { return this.#audit ? this.#audit.positions() || [] : [] }
  position(seat) { return this.positions[seat] || 'Seat ' + (seat + 1) }

  /** Deals the next hand. Returns 'dealt', or 'won' when the tournament just ended (the next call starts a new one), or 'full' (see #dealCash). */
  deal() {
    if (this.playing) throw new SyncError('A new hand was asked for while one is being played')
    const now = this.#session ? this.#dealTournament() : this.#cash ? this.#dealCash() : this.#dealPractice()
    if (now) return now
    this.#mustAgree()
    this.handNo++; this.result = null; this.actions = []; this.decision = null; this.#last.fill(null)
    // Everybody can be all-in from the blinds alone. The engine has then paid out already, so the bets follow from the stacks.
    if (!this.playing) this.#finished(this.t.players.map((p, i) => this.#before[i] - p.stack + this.t.awards[i]))
    return 'dealt'
  }

  #dealPractice() {
    const { dealer } = this.t
    this.#before = this.stacks.slice()
    this.#audit = new TableAudit({ seats: this.t.players.length, blinds: this.t.blinds, anteType: this.t.anteType })
    this.t.startHand()
    this.#audit.afterStart(this.t, true, this.stacks.slice(), dealer)
  }

  #dealTournament() {
    if (this.#session.complete) this.renew()
    this.#before = this.t.players.map((p) => p.stack); if (this.t.hand === 0) this.#before = this.#session.setup.stacks.slice()
    const now = this.#session.nextHand()
    if (now === 'complete') {
      const r = this.#session.report()
      if (!r.audit.ok) throw new SyncError('The tournament result does not match the independent rule check: ' + r.audit.firstProblems[0].message)
      this.lastWinner = r.winner
      return 'won'
    }
    if (now !== 'started') throw new SyncError('The next hand could not be dealt (' + now + ')')
  }

  /**
   * Who is broke buys in again for the own starting stack; with "always" everybody who has less than that. So the chips at the table only become more. Returns 'full'
   * when they are more than any solver can calculate with: nothing is dealt, and all players have again what they had at the beginning.
   */
  #dealCash() {
    const chips = this.t.players.map((p, seat) => p.stack > 0 && this.config.refill !== 'always' ? p.stack : Math.max(p.stack, this.stacks[seat] || 0))
    if (chips.reduce((a, b) => a + b, 0) > MOST_CHIPS) { this.renew(); return 'full' }
    chips.forEach((to, seat) => { const { stack } = this.t.players[seat]; if (to > stack) this.#cash.request({ kind: 'rebuy', seat, chips: to - stack }) })
    this.#before = chips
    if (!this.#cash.nextHand()) throw new SyncError('The next hand could not be dealt')
  }

  #mustAgree() { if (!this.#audit.ok) throw new SyncError('The table does not agree with the independent rule check: ' + this.#audit.summary().firstProblems[0].message) }

  /** What everybody at the table has seen of this hand. */
  #hand() {
    const { blinds, dealer } = this.t, c = this.config, cash = c.mode === 'cash'
    return { ...blinds, bigBlindAnte: this.t.anteType === 'big-blind', straddle: cash && c.straddle ? 2 * blinds.bb : 0, rake: cash ? Math.round(c.rake * 10) : 0, rakeCap: cash ? Math.round(c.rakeCap * blinds.bb) : 0, dealer, chips: this.#before, actions: this.actions }
  }

  /** Who decides for a seat: { version } of the solver, for a practice opponent { version, style }. For the seat of the user it is the solver that helps. */
  sits(seat) {
    const { solver, players } = this.config, who = players ? players[seat] : 'solver'
    if (seat === this.you) return { version: helperOf(solver) }
    if (Object.hasOwn(STYLES, who)) return { version: NEWEST, style: who }
    return { version: ableWith(who === 'solver' ? solver : who, this.t.bankroll) }
  }
  /** The seats for which 5.41 adjusts to the others: where it plays, and that of the user, whom it helps. Older versions cannot, and practice opponents never do. Whoever is out of the tournament adjusts to nobody, as long as somebody is left who does. */
  #adjusting() {
    const { seats, solver, players } = this.config, all = Array.from({ length: seats }, (_, i) => i).filter((i) => (i === this.you || !players || players[i] === 'solver' ? solver : players[i]) === NEWEST), left = all.filter((i) => !this.#out(i))
    return left.length ? left : all
  }
  #out(seat) { return this.handNo > 0 && this.t.players[seat].cards.length === 0 && this.t.players[seat].stack === 0 }
  #adjusts() { return this.#adjusting().length > 0 }
  /** Does somebody adjust to this player? Everybody is watched, but nobody adjusts to themselves: what is known about the only 5.41 at a table is used by nobody. */
  #used(seat) { return this.habits.seats[seat]?.used === true && this.#adjusting().some((i) => i !== seat) }

  /**
   * The question to the solver for the player to act. also: a choice that is valued too; effort: how much is calculated (decision.js, wire541).
   * Its chance follows from the seed, the hand and the number of actions before it, so the same table always plays the same.
   */
  question(id, { also = 0, effort = USUAL, version, style = null } = {}) {
    const view = capture(this.t), at = mixed(tableSeed(this.seed, this.id, this.round) ^ Math.imul(this.handNo, 0x9e3779b1)), luck = { roll: mixed(at ^ (this.actions.length * 2 + 1)) % 1000, seed: mixed(at ^ (this.actions.length * 2 + 0x10000)) }
    if (!version) ({ version, style = null } = this.sits(view.seat))
    return ask(version, id, view, this.#hand(), { luck, also, effort, style, prizes: this.prizes, field: this.#field, ...this.#known(), build: this.build })
  }

  /** Checks an answer to a question of this table. Throws a Refusal, or returns the decision. */
  read(q, reply) { return read(q, reply) }

  // ---- what is known about the players

  /** For a question: how soon the solver adjusts, and the numbers of each seat. */
  #known() { return this.habits ? { trust: this.#trust, seen: this.habits.seats.map((x) => x && x.seen) } : { trust: null, seen: [] } }

  /** The question what the last hand says about the players, or null when it was read already. The next hand is dealt only after that, so the same game always knows the same. */
  reading(id) {
    if (!this.habits?.unread) return null
    const { hand, board, shown } = this.habits.unread, { trust, seen } = this.#known()
    return { id, build: this.build, seen, players: hand.chips.flatMap((x, seat) => x > 0 ? [seat] : []), wire: wireRead(id, hand, { board, shown, prizes: this.prizes, field: this.#field, trust, seen }) }
  }
  /** Takes over the answer to it. Throws a Refusal when it is not usable. */
  learn(q, reply) { for (const { seat, ...x } of checkRead(reply, q.id, q)) this.habits.seats[seat] = x; this.habits.hands++; this.habits.unread = null }
  /** The hand cannot be read. What was known stays, and the hand does not count. */
  unlearned() { this.habits.unread = null }

  /** Everything that is known, for the page. */
  known() {
    const { hands = 0, seats = [] } = this.habits || {}, { z, least } = (this.habits && this.#trust) || { z: null, least: null }
    return { hands, z, least, seats: seats.flatMap((x, seat) => {
      if (!x) return []; const { seen, traits, ...told } = x, used = this.#used(seat), from = behind(seen)
      return [{ seat, position: this.positions[seat] || null, ...told, used, traits: Object.fromEntries(Object.entries(traits).map(([name, t]) => [name, { ...t, counts: used && t.counts, ...from[name] }])) }]
    }) }
  }

  /** Is this a decision that 5.41 solves exactly, a river between two players? That takes several times as long as anything else. */
  get solves() { return this.t.board.length === 5 && this.t.players.filter((p) => !p.folded).length === 2 }

  /**
   * One ticket for the player to act: at most one action, within the time limit. An older ticket of this table becomes worthless. The user has no limit.
   * less: so many steps less than usual 5.41 is asked to calculate, because answers could not be used, most often because the computer was too slow for them.
   */
  issue(id, turnStarted, less = 0) {
    const q = this.question(id, { effort: Math.max(0, USUAL - less) }), mine = this.yours
    const ticket = Object.freeze({ id, table: this.id, hand: this.handNo, revision: this.t.revision, seat: q.view.seat, wire: q.wire, version: q.version, by: mine ? 'you' : 'solver', turnStarted, expires: mine ? Infinity : turnStarted + LIMIT_MS })
    this.#issued.set(ticket, q); this.#open = ticket
    return ticket
  }

  /** Makes the open ticket worthless (pause, stop, hold). */
  discard() { this.#open = null }

  /** Is this ticket good for one action now? Returns the view of the player. */
  #usable(ticket, by, now) {
    const t = this.t, no = (code, message) => { throw new Refusal(code, message) }
    if (!this.#issued.has(ticket)) no('wrong-table', 'This decision belongs to another table')
    if (this.#spent.has(ticket)) no('used', 'This decision was already carried out')
    if (ticket !== this.#open) no('stale', 'This decision was replaced by a newer one')
    if (ticket.by !== by) no('wrong-seat', 'Another player has to act')
    if (!(now <= ticket.expires)) no('expired', 'The decision came too late')
    if (!this.playing) no('not-playing', 'No hand is being played')
    if (t.actor !== ticket.seat) no('wrong-seat', 'Another player has to act')
    const q = this.#issued.get(ticket)
    if (this.handNo !== ticket.hand || t.revision !== ticket.revision || this.question(q.id, q).wire !== ticket.wire) no('stale', 'The table has moved on')
    return q
  }

  /**
   * Carries out the solver's answer for a ticket. Throws a Refusal when nothing was changed, a SyncError when the
   * action was carried out but cannot be confirmed. Returns the confirmed decision.
   * before: how long the table had waited for this decision already when this ticket was issued, and how many answers could not be used.
   */
  commit(ticket, answer, now, before = { ms: 0, tries: 0 }) {
    const q = this.#usable(ticket, 'solver', now), lastMs = now - ticket.turnStarted, less = q.version === NEWEST && !q.style ? USUAL - q.effort : 0
    return this.#carryOut(ticket, q.view, this.read(q, answer.reply), now, { ms: before.ms + lastMs, waitMs: answer.waitMs ?? null, tries: before.tries + 1, lastMs, ...(less ? { less } : {}) })
  }

  /** Carries out what the user has chosen, in the same way. */
  play(ticket, type, amount, now) {
    const { view, version } = this.#usable(ticket, 'you', now), why = illegal(type, amount, view), paid = paidFor(type, amount, view)
    if (why) throw new Refusal('illegal', 'This is not possible now: ' + why)
    return this.#carryOut(ticket, view, { type, amount, paid, allIn: paid > 0 && paid === view.rows[view.seat][0], samples: 0, exact: false, close: false, value: null, solverMs: null, utility: this.prizes[0] > 0 ? 'ICM' : 'chips', mode: version, learned: true, choices: [], assumed: [] }, now, { ms: null, waitMs: null, tries: null, lastMs: null })
  }

  /** ms: how long the table has waited for this decision, through all tries. waitMs (for a free place at the solver) and lastMs belong to the last try, like the time of the solver. less: so many steps less than usual 5.41 has calculated. */
  #carryOut(ticket, view, d, now, { ms, ...last }) {
    const t = this.t, { seat } = ticket, before = { pot: t.pot(), actions: t.actions, revision: t.revision, note: t.noteSequence, totals: t.players.map((p) => p.total) }
    const position = this.position(seat)
    this.#spent.add(ticket); this.#open = null
    try {
      const request = t.request(d.type, d.amount, now)
      t.execute({ ...request, expires: Math.min(ticket.expires, now + LIMIT_MS) }, now)
      if (!t.audit) this.#audit.afterAction(t, { seat, type: d.type, amount: d.amount })   // tournaments and cash games: their audit watches by itself
    } catch (e) { throw new SyncError('The table did not carry out the decision: ' + e.message) }
    before.totals[seat] += d.paid
    this.#confirm(d, seat, view, before)

    const done = { street: view.street, seat, position, type: d.type, amount: d.amount, paid: d.paid, allIn: d.allIn, ms }
    this.actions.push(done); this.#last[seat] = { type: d.type, amount: d.amount }
    this.decision = { id: ticket.id, ...done, by: ticket.by, cards: view.hero, board: view.board, pot: view.pot, bb: view.bb, samples: d.samples, exact: d.exact, close: d.close,
      mode: d.mode, learned: d.learned, utility: d.utility, value: d.value, solverMs: d.solverMs, ...last, choices: d.choices, assumed: d.assumed, ...calculated(d), ...(ticket.by === 'you' ? { best: null, loss: null, canCheck: view.legal.canCheck } : {}) }
    if (!this.playing) this.#finished(before.totals)
    return this.decision
  }

  /** The table's own record must show exactly this action once, and exactly these chips. */
  #confirm(d, seat, view, before) {
    const t = this.t, note = t.history.find((n) => n.sequence === before.note + 1)
    const said = t.players[seat].name + ' ' + d.type + (d.type === 'raise' ? ' to ' + (d.amount / 100).toFixed(2) + ' BB' : d.type === 'call' ? ' ' + (d.paid / 100).toFixed(2) + ' BB' : '')
    if (!note || note.message !== said || note.street !== view.street || note.revision !== before.revision + 1 || t.actions !== before.actions + 1) throw new SyncError('The table recorded another action than the one decided')
    if (this.pot !== before.pot + d.paid) throw new SyncError('The pot does not match the action')
    this.#mustAgree()
  }

  /** The straddle that was posted in this hand. */
  get #straddle() { return this.t.straddleSeat >= 0 ? this.t.straddleAmount : 0 }
  /** What was taken from the pot of the hand that has just ended. */
  #rake() { return this.#cash && this.t.lastRake ? this.t.lastRake.total : 0 }
  /** What is in the pot, or was in it when the hand ended. */
  get pot() { return this.playing ? this.t.pot() : this.t.awards.reduce((a, b) => a + b, 0) + this.#rake() }

  #finished(totals) {
    const t = this.t, { showdowns, sidePotHands, splitPots, allInHands } = this.#audit.stats, now = { showdowns, sidePotHands, splitPots, allInHands }
    if (this.#cash) try { this.#cash.reconcile() } catch { throw new SyncError('The chips of the table do not match what was bought in and won') }
    this.audited.hands++; this.audited.actions += this.actions.length
    for (const k of Object.keys(now)) this.audited[k] += now[k] - (this.#counted ? this.#counted[k] : 0)
    this.#counted = t.audit ? now : null         // the audit of a tournament or a cash game counts all its hands, a practice audit only one
    this.result = this.#describe(totals)
    if (this.habits) this.habits.unread = { hand: { ...this.#hand(), chips: this.#before.slice(), actions: this.actions.map(({ type, amount }) => ({ type, amount })) }, board: t.board.slice(), shown: this.result.showdown ? t.players.flatMap((p, seat) => p.folded || !p.cards.length ? [] : [[seat, ...p.cards]]) : [] }
    if (this.#session && t.players.filter((p) => p.stack > 0).length < 2) this.lastWinner = t.players.findIndex((p) => p.stack > 0)
  }

  /** Who won what. Chips nobody called go back to the bettor and are not a win. The ante of the big blind is in the pot, but no bet that others call. */
  #describe(totals) {
    const t = this.t, got = t.awards.slice(), bets = totals.map((x, i) => i === t.bbAnteSeat ? x - t.bbAntePaid : x), top = Math.max(...bets), who = bets.indexOf(top), second = Math.max(0, ...bets.filter((_, i) => i !== who))
    if (top > second && !t.players[who].folded && got[who] >= top - second) got[who] -= top - second
    const live = t.players.filter((p) => !p.folded).length, shown = live > 1 && t.board.length === 5
    const winners = got.map((amount, seat) => ({ seat, position: this.position(seat), amount })).filter((w) => w.amount > 0)
    const hand = (seat) => RANKING[Math.floor(EM.evaluate(t.players[seat].cards.concat(t.board)) / 15 ** 5)]
    for (const w of winners) if (shown) w.hand = hand(w.seat)
    const bb = (x) => inBlinds(x, t.blinds.bb), using = (w) => w.hand ? ' with ' + w.hand : '', name = (w) => w.seat === this.you ? 'You' : w.position
    const equal = winners.length > 1 && winners.every((w) => Math.abs(w.amount - winners[0].amount) <= SEATS && w.hand === winners[0].hand)
    const names = winners.map(name).sort((a, b) => (b === 'You') - (a === 'You'))
    const text = !winners.length ? 'The bets were returned'
      : equal ? names.slice(0, -1).join(', ') + ' and ' + names.at(-1) + ' share ' + bb(winners.reduce((a, w) => a + w.amount, 0)) + using(winners[0])
        : winners.map((w) => name(w) + (w.seat === this.you ? ' win ' : ' wins ') + bb(w.amount) + using(w)).join(', ')
    return { winners, showdown: shown, text }
  }

  // ---- what stays after a hand

  /** The finished hand for the history (SPEC.md 4.4), without the names of session and times. */
  record() {
    const t = this.t, { sb, bb, ante } = t.blinds, c = this.config, forced = this.#forced()
    return { table: this.id, hand: this.handNo, mode: c.mode, sb, bb, ante, anteType: { individual: 'each', 'big-blind': 'big', none: 'none' }[t.anteType || (ante ? 'individual' : 'none')], straddle: this.#straddle, dealer: t.dealer, you: this.you,
      board: t.board.slice(), pot: this.pot, rake: this.#rake(),
      players: t.players.map((p, seat) => ({ seat, position: this.positions[seat] || null, cards: p.cards.slice(), before: this.#before[seat], ...forced[seat], stack: p.stack })).filter((p) => p.cards.length),
      actions: this.actions.map((a) => ({ ...a })), winners: this.result.winners, showdown: this.result.showdown, text: this.result.text, ...(this.you !== null && this.habits ? { trust: { ...this.#trust }, seen: this.#seenNow() } : {}) }
  }
  /** What was known about the players in this hand, for a later review of a game of the user: { "<seat>": numbers }. How soon the solver adjusted in this game (trust) is kept beside it. */
  #seenNow() { return Object.fromEntries(this.habits.seats.flatMap((x, seat) => x ? [[seat, x.seen]] : [])) }

  /** What each player had to pay before the first action: { ante, blind }. */
  #forced() {
    const t = this.t, { sb, bb, ante } = t.blinds, left = this.#before.slice(), out = left.map(() => ({ ante: 0, blind: 0 }))
    const pay = (seat, kind, amount) => { const n = Math.min(left[seat], amount); left[seat] -= n; out[seat][kind] += n }
    if (t.anteType !== 'big-blind') t.players.forEach((p, i) => { if (p.cards.length) pay(i, 'ante', ante) })
    pay(t.sb, 'blind', sb); pay(t.bb, 'blind', bb)
    if (t.anteType === 'big-blind') pay(t.bb, 'ante', ante)
    if (this.#straddle) pay(t.straddleSeat, 'blind', this.#straddle)
    return out
  }

  /** Everything needed to go on after the last finished hand, as plain data. Practice hands need none. */
  save() {
    if (this.playing) throw new SyncError('A table is saved only between two hands')
    const t = this.t, base = { round: this.round, handNo: this.handNo, lastWinner: this.lastWinner, ...(this.last ? { last: { ...this.last } } : {}), audited: { ...this.audited } }, habits = this.habits ? { habits: { ...this.habits, seats: this.habits.seats.slice() } } : {}
    if (this.#session) { this.#firstAnte(1); const tournament = this.#session.save(); this.#firstAnte(0); return { ...base, tournament, ...habits } }
    if (!this.#cash) return null
    return { ...base, ...habits, cash: { hand: t.hand, dealer: t.dealer, stacks: t.players.map((p) => p.stack), rng: t.rng.state, completed: t.completed, actions: t.actions, rakeTotal: t.rakeTotal, accounts: this.#cash.accounts.map((a) => ({ ...a })), handsPlayed: this.#cash.handsPlayed } }
  }

  #restore(saved) {
    const last = saved?.last ?? null, fits = saved && isInt(saved.round) && saved.round >= 0 && isInt(saved.handNo) && saved.handNo >= 0 && (saved.lastWinner === null || (isInt(saved.lastWinner) && saved.lastWinner >= 0 && saved.lastWinner < this.config.seats)) &&
      (last === null || (last.seat === this.you && last.you === true && isInt(last.place) && last.place > 0 && last.place <= this.config.seats && typeof last.shared === 'boolean' && Number.isFinite(last.prize) && last.prize >= 0 && last.prize <= 100)) &&
      saved.audited && Object.keys(this.audited).every((k) => isInt(saved.audited[k]) && saved.audited[k] >= 0) && (this.config.mode === 'tournament' ? saved.tournament && typeof saved.tournament === 'string' : this.config.mode === 'cash' && saved.cash)
    if (!fits) throw new Error('The saved table is not complete')
    this.round = saved.round; this.#setUp(this.config.mode === 'tournament' ? saved.tournament : saved.cash)
    if (saved.handNo < this.t.hand) throw new Error('The saved table has more hands than it counts')
    this.handNo = saved.handNo; this.lastWinner = saved.lastWinner; this.last = last; this.audited = Object.fromEntries(Object.keys(this.audited).map((k) => [k, saved.audited[k]]))
    if (this.t.audit) { const { showdowns, sidePotHands, splitPots, allInHands } = this.#audit.stats; this.#counted = { showdowns, sidePotHands, splitPots, allInHands } }
    if (this.habits && saved.habits !== undefined) this.#remember(saved.habits)      // a game of 6.13 has none: then the solver gets to know its players from now on
  }

  /** Takes over what was known about the players when the game was saved. */
  #remember({ hands, seats, unread }) {
    const no = () => { throw new Error('What the saved table knows about its players is not complete') }, count = (x) => isInt(x) && x >= 0
    if (!count(hands) || !Array.isArray(seats) || seats.length !== SEATS || !seats.every((x) => x === null || (possible(x.seen) && count(x.hands) && x.seen[0] === x.hands * 1000 && typeof x.used === 'boolean' && x.traits && typeof x.traits === 'object'))) no()
    Object.assign(this.habits, { hands, seats: seats.slice(), unread })
    if (unread !== null && !/^hand( -?\d+)+( (prizes|field|adapt|seen|shown)( -?\d+)+)*$/.test(this.reading(1).wire)) no()
  }

  /** The loaded tournament must be the one that the settings describe, with the cards of this table. */
  #sameGame(session, setup, seed) {
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
    if (session.id !== this.id || session.seed !== seed || !same(session.setup.stacks, setup.stacks) || !same(session.structure, setup.structure) || !same(session.payouts, setup.payouts || null) || session.t.players.some((p, i) => p.stack && !setup.stacks[i])) throw new Error('The saved tournament does not belong to the saved settings')
    return session
  }

  #fillCash(x) {
    const s = this.#cash, t = s.t, n = t.players.length, chips = (v) => isInt(v) && v >= 0, own = (i) => this.stacks[i] || 0      // nothing for an empty chair
    const fits = Array.isArray(x.stacks) && x.stacks.length === n && x.stacks.every((v, i) => chips(v) && (!v || own(i))) && [x.hand, x.completed, x.actions, x.rakeTotal, x.handsPlayed].every(chips) && isInt(x.dealer) && x.dealer >= 0 && x.dealer < n && isInt(x.rng) && x.rng > 0 && x.rng < 2 ** 32 &&
      Array.isArray(x.accounts) && x.accounts.length === n && x.accounts.every((a, i) => a && a.buyIn === own(i) && ['buyIns', 'rebuy', 'rebuys', 'topUp', 'topUps', 'cashOut', 'leaves'].every((k) => chips(a[k])))
    if (!fits) throw new Error('The saved table is not complete')
    t.players.forEach((p, i) => { p.stack = x.stacks[i] }); t.bankroll = x.stacks.reduce((a, b) => a + b, 0); t.rng.state = x.rng
    Object.assign(t, { hand: x.hand, dealer: x.dealer, completed: x.completed, actions: x.actions, rakeTotal: x.rakeTotal, status: x.hand ? 'complete' : 'ready' })
    s.accounts = x.accounts.map((a) => ({ ...a })); s.handsPlayed = x.handsPlayed
    t.audit.resumeFrom({ hand: x.hand, stacks: x.stacks, dealer: x.dealer, eliminated: [] }); t.audit.adj.fill(0); t.audit.rakeTotal = x.rakeTotal
    s.reconcile()
  }

  // ---- what the dashboard shows of the game itself (SPEC.md section 6)

  view() {
    const t = this.t, positions = this.positions, playing = this.playing, n = this.config.seats, watching = this.you !== null && this.handNo > 0 && !t.players[this.you].cards.length    // out of the tournament: nothing left to hide
    const hidden = (p, i) => this.you !== null && i !== this.you && (playing || !this.result?.showdown || p.folded) && !watching
    const v = { hand: this.handNo, revision: t.revision, street: playing || this.result ? (t.street === 'ready' ? 'preflop' : t.street) : 'preflop', board: t.board.slice(),
      pot: this.pot, sb: t.blinds.sb, bb: t.blinds.bb, ante: t.blinds.ante, anteType: this.config.ante, straddle: this.#straddle, dealer: t.dealer, actor: playing ? t.actor : -1, you: this.you,
      seats: t.players.slice(0, n).map((p, i) => ({ seat: i, position: positions[i] || null, stack: p.stack, bet: p.bet, total: p.total, folded: p.folded && p.cards.length > 0, allIn: playing && !p.folded && p.stack === 0 && p.total > 0,
        out: this.#out(i), cards: p.cards.length && hidden(p, i) ? null : p.cards.slice(), last: this.#last[i] })),
      decision: this.decision && this.you === null ? shown(this.decision) : null, actions: this.actions.map((a) => this.you !== null && playing ? { ...a, ms: null } : a),      // the time tells whether a decision was close
      result: this.result, tournament: null, cash: null, habits: this.habits && { hands: this.habits.hands, used: this.habits.seats.flatMap((x, seat) => this.#used(seat) ? [seat] : []) } }
    if (this.#session) {
      const i = this.#session.info()
      v.tournament = { number: this.round + 1, level: i.level, sb: i.sb, bb: i.bb, ante: i.ante, handsToNextLevel: i.levelHandsLeft, left: i.playersLeft, players: i.startPlayers, lastWinner: this.lastWinner === null ? null : this.lastWinner === this.you ? 'You' : 'Seat ' + (this.lastWinner + 1), places: this.#places(), last: this.last }
    }
    if (this.#cash) { const r = this.#cash.report(); v.cash = { rake: r.rakeTotal, seats: r.seats.slice(0, n).map((s) => ({ seat: s.seat, boughtIn: s.boughtIn, result: s.profit })) } }
    return v
  }

  /** What the user can do now, or null when somebody else has to act. */
  turn() {
    if (!this.yours) return null
    const t = this.t, l = t.legal(), p = t.players[this.you], least = Math.min(l.minRaiseTo, l.maxRaiseTo)
    return { hand: this.handNo, revision: t.revision, seat: this.you, canCheck: l.canCheck, callAmount: l.callAmount, canRaise: l.canRaise, minRaiseTo: l.canRaise ? least : 0, maxRaiseTo: l.canRaise ? l.maxRaiseTo : 0, currentBet: t.currentBet, bet: p.bet, pot: t.pot(), sizes: l.canRaise ? this.#sizes(l) : [] }
  }

  /** Useful raises: rising, possible, without doubles, all-in last. */
  #sizes(l) {
    const t = this.t, { bb } = t.blinds, unit = Math.max(1, Math.round(bb / 10)), first = t.street === 'preflop' && t.currentBet <= Math.max(bb, this.#straddle), pot = t.pot() + l.toCall
    const wanted = first ? [2, 2.5, 3, 4].map((x) => [t.currentBet * x, null]) : t.street === 'preflop' ? [2.5, 3, 4].map((x) => [t.currentBet * x, x + ' times the bet'])
      : POT_SIZES.map(([x, label]) => [t.currentBet + pot * x, label, Math.floor(x * 100)])
    const out = []
    for (const [to, label, percent] of wanted) {
      const x = Math.round(to / unit) * unit
      if (x < l.minRaiseTo || x > l.maxRaiseTo * 0.9 || (out.length && x <= out.at(-1).to)) continue
      out.push({ label: label || inBlinds(x, bb), to: x, ...(percent ? { percent } : {}) })
    }
    return [...out, { label: 'all-in', to: l.maxRaiseTo }]
  }
}

module.exports = { GameTable, tableSeed, BLINDS, PRIZE_POOL, YOU }
