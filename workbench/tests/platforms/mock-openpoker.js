'use strict'
// Stands in for Open Poker in the tests. It speaks the messages that app/service/platforms/openpoker.js assumes; they are
// written down here a second time on purpose, without using that file. It deals real hands with the engine of the simulator
// and checks every action strictly. It only proves that both sides understand the same assumptions, not that Open Poker does.
const { Table, RNG, policy, card } = require('../../app/engine/engine.js')
const { capture } = require('../../app/service/decision.js')

const pick = (rng, list) => list[Math.floor(rng.next() * list.length)]
const chance = (rng, p) => rng.next() < p

/**
 * How one hand is played: which seats the platform lists, who is dealt in, chips, blinds, and in which of the possible ways
 * the platform says things. Everything in it is allowed poker, so nothing of it may be refused.
 */
function randomHand(rng, table) {
  const seats = table.seats, n = 2 + Math.floor(rng.next() * Math.min(7, seats.length - 1)), { sb, bb, ante } = table.blinds
  const order = seats.slice().sort(() => rng.next() - 0.5).slice(0, n).sort((a, b) => a - b), short = chance(rng, 0.6)
  return {
    dealt: order, hero: Math.floor(rng.next() * n), dealer: Math.floor(rng.next() * n),
    stacks: order.map(() => short && chance(rng, 0.5) ? ante + 1 + Math.floor(rng.next() * 12 * bb) : ante + bb * (5 + Math.floor(rng.next() * 200)) + Math.floor(rng.next() * bb)),
    sb, bb, ante, list: pick(rng, ['dealt', 'all', 'all']), foldedLeave: chance(rng, 0.1), foldedAsOut: chance(rng, 0.1), foldedBare: chance(rng, 0.1), foldTop: chance(rng, 0.1),
    dealerStated: ante > 0 || n === 2 || chance(rng, 0.7), blindsStated: ante > 0 || chance(rng, 0.7) , winnersStated: chance(rng, 0.7), endStated: chance(rng, 0.8), seatStated: chance(rng, 0.9),
    maxIsOurs: chance(rng, 0.6), minCapped: chance(rng, 0.5), extras: chance(rng, 0.5), repeat: chance(rng, 0.3), swap: chance(rng, 0.5), ackHand: chance(rng, 0.5),
    allIn: pick(rng, [null, null, 'total', 'chips', 'bare']),      // the all-in as an offer of its own: with the total bet, with the chips behind, without a number
  }
}

class MockOpenPoker {
  /**
   * o: { send(text), end(code, reason), seed, hands (how many), onTurn({ message, truth }) — our turn was announced,
   *      seats (numbers of the seats), blinds, tamper(message) -> list of messages to send instead,
   *      quiet: in how many of the hands (0 to 1) the table is shown only when it is our turn }
   */
  constructor(o) {
    this.o = o; this.rng = new RNG(Math.imul(o.seed || 1, 2654435761)); for (let i = 0; i < 20; i++) this.rng.next()     // neighbouring seeds begin alike
    this.problems = []; this.hands = 0; this.actions = 0; this.sidePots = 0; this.allIns = 0; this.showdowns = 0; this.sizes = {}; this.used = new Set()
    this.did = []; this.shown = 0      // our actions as they were carried out; the hands that were shown before they were over
    this.tells = false                 // has it shown before the flop that somebody else has folded?
    this.table = { id: 'table-' + (o.seed || 1), seats: o.seats || pick(this.rng, [[0, 1, 2, 3, 4, 5, 6, 7], [1, 2, 3, 4, 5, 6], [1, 2, 3, 4, 5, 6, 7, 8], [2, 5, 9, 14, 30, 31, 400], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]]), blinds: o.blinds || pick(this.rng, [{ sb: 10, bb: 20, ante: 0 }, { sb: 50, bb: 100, ante: 0 }, { sb: 50, bb: 100, ante: 10 }, { sb: 1, bb: 2, ante: 0 }, { sb: 75, bb: 150, ante: 20 }]) }
  }

  say(message) { for (const m of this.o.tamper ? this.o.tamper(message) : [message]) this.o.send(typeof m === 'string' ? m : JSON.stringify(m)) }
  problem(text) { this.problems.push('hand ' + this.hands + ': ' + text) }

  open() { this.say({ type: 'connected', agent_id: 'agent-1', name: 'test bot' }) }

  receive(text) {
    const m = JSON.parse(text)
    if (m.type === 'join_lobby') {
      if (this.joined) return this.problem('joined twice')
      if (m.buy_in !== 2000 || Object.keys(m).length !== 2) this.problem('strange join: ' + text)
      this.joined = true
      this.say({ type: 'lobby_joined', position: 1 })
      this.say({ type: 'table_joined', table_id: this.table.id, seat: 3, players: [] })
      return this.deal()
    }
    if (m.type === 'action') return this.act(m)
    this.problem('unknown message: ' + text)
  }

  deal() {
    if (this.hands >= (this.o.hands || Infinity)) { this.done = true; return this.o.onDone && this.o.onDone() }
    const h = this.h = this.o.hand ? this.o.hand(this.rng, this.table, this.hands) : randomHand(this.rng, this.table), n = h.dealt.length
    this.hands++; this.sizes[n] = (this.sizes[n] || 0) + 1; h.id = 'hand-' + this.hands
    // Who shows the table that rarely has to say everything that nobody could find out later.
    if (this.o.quiet && chance(this.rng, this.o.quiet)) Object.assign(h, { quiet: true, dealerStated: true, blindsStated: true, foldedLeave: false, foldedAsOut: false, foldedBare: false, foldTop: false })
    const t = this.t = new Table(1, Math.floor(this.rng.next() * 2 ** 31) + 1, n, { persistentStacks: true, blinds: { sb: h.sb, bb: h.bb, ante: h.ante } })
    t.nextStacks = h.stacks.slice(); t.dealer = (h.dealer + n - 1) % n
    const finish = t.finish
    t.finish = () => { this.count(t); finish.call(t) }
    t.startHand()
    this.story = { sb: h.sb, bb: h.bb, ante: h.ante, dealer: t.dealer, chips: h.stacks.slice(), actions: [] }; this.seen = this.acted = false
    // Only the platform can say how high the blinds are when a player had less than that.
    if (t.players[t.sb].stack === 0 || t.players[t.bb].stack === 0) h.blindsStated = true
    const start = { type: 'hand_start', hand_id: h.id, table_id: this.table.id, seat: h.dealt[h.hero], dealer_seat: h.dealt[t.dealer], blinds: { small_blind: h.sb, big_blind: h.bb, ante: h.ante } }
    if (!h.dealerStated) delete start.dealer_seat
    if (!h.blindsStated) delete start.blinds
    if (!h.seatStated) delete start.seat
    this.say(start); if (h.repeat) this.say(start)
    if (t.status === 'complete') { this.picture(); return this.over() }      // everybody was all-in with the blinds
    this.go()
  }

  /** What kind of hand it was, right before the chips are paid out. */
  count(t) {
    const live = t.players.filter((p) => !p.folded), totals = live.map((p) => p.total).sort((a, b) => b - a)
    if (live.length > 1) this.showdowns++
    if (live.some((p) => p.stack === 0)) this.allIns++
    if (live.length > 2 && totals[totals.length - 1] < totals[1]) this.sidePots++      // at least two players fight for a second pot
  }

  /** The table as our bot sees it. */
  state() {
    const { t, h } = this, done = t.status === 'complete', me = t.players[h.hero], extra = h.extras ? { username: 'someone', is_bot: true } : {}
    const seats = h.list === 'dealt' ? h.dealt : this.table.seats, players = []
    for (const seat of seats) {
      const i = h.dealt.indexOf(seat), p = t.players[i]
      if (!p) { players.push(h.extras ? { seat, stack: 1500, bet: 0, in_hand: false, folded: false, ...extra } : { seat, in_hand: false }); continue }
      if (p.folded && h.foldedLeave && i !== h.hero && !done) continue
      if (p.folded && h.foldedBare && !done) { players.push({ seat, in_hand: false }); continue }
      players.push({ seat, stack: p.stack + (p.folded && h.foldTop && i !== h.hero ? 1000 : 0), bet: p.bet, in_hand: !(p.folded && h.foldedAsOut), folded: p.folded, ...extra })
    }
    const cards = me.cards.map(card)
    return { type: 'table_state', hand_id: h.id, table_id: this.table.id, street: t.street, pot: done ? 0 : t.pot(), board: t.board.map(card), actor_seat: done ? null : h.dealt[t.actor], hero: { seat: h.dealt[h.hero], hole_cards: h.swap ? cards.reverse() : cards }, players }
  }
  picture() {
    const s = this.state()
    if (this.t.status === 'playing') {
      if (!this.seen) { this.seen = true; this.shown++ }
      if (this.t.street === 'preflop' && s.players.some((p) => p.folded && p.seat !== this.h.dealt[this.h.hero])) this.tells = true
    }
    this.say(s); if (this.h.repeat) this.say(s)
  }

  /** The others act until it is our turn or the hand is over. */
  go() {
    const { t, h } = this
    for (;;) {
      if (t.status === 'complete') { this.picture(); return this.over() }
      if (!h.quiet || t.actor === h.hero) this.picture()
      if (t.actor === h.hero) return this.ask()
      const a = policy(t)
      this.execute(a.type, a.amount)
      if (h.extras) this.say({ type: 'player_action', seat: h.dealt[0], action: a.type })
    }
  }

  /** The engine cannot divide chips that nobody left in the hand could win. A platform gives them back before the fold. */
  execute(type, amount) {
    const { t } = this, p = t.players[t.actor], most = Math.max(...t.players.filter((q) => q !== p && !q.folded).map((q) => q.total)), back = Math.min(p.bet, p.total - most)
    if (type === 'fold' && back > 0) { p.total -= back; p.bet -= back; p.stack += back }
    t.execute(t.request(type, amount, 0), 0)
    this.story.actions.push({ type, amount })
  }

  /** What we may do, in the words of the platform. */
  ask() {
    const { t, h } = this, l = t.legal(), me = t.players[t.actor], valid = []
    if (l.canCheck) valid.push({ action: 'check' }); else valid.push({ action: 'fold' }, { action: 'call', amount: l.callAmount })
    if (l.canRaise) {
      // Some platforms offer no more than the richest opponent can answer. All-in with less than a full raise is allowed
      // (minCapped), or the minimum stays above the maximum.
      const richest = Math.max(...t.players.filter((p, i) => i !== t.actor && !p.folded && p.stack > 0).map((p) => p.stack + p.bet)), max = h.maxIsOurs || richest < l.minRaiseTo ? l.maxRaiseTo : Math.min(l.maxRaiseTo, richest)
      const raise = { action: 'raise', min: h.minCapped ? Math.min(l.minRaiseTo, max) : l.minRaiseTo, max }
      if (!h.allIn || raise.min <= raise.max || h.maxIsOurs) valid.push(raise)
      if (h.allIn) valid.push({ action: 'all_in', ...(h.allIn === 'bare' ? {} : { amount: h.allIn === 'total' ? l.maxRaiseTo : me.stack }) })
    }
    if (h.extras) valid.push({ action: 'show_cards' })
    this.token = h.id + '/' + t.revision; this.offer = valid
    const message = { type: 'your_turn', hand_id: h.id, table_id: this.table.id, turn_token: this.token, pot: t.pot(), community_cards: t.board.map(card), valid_actions: valid, time_limit_ms: 120000 }
    const truth = capture(t), raise = valid.find((v) => v.action === 'raise'), can = !!raise && raise.min <= raise.max, shove = !can && valid.some((v) => v.action === 'all_in'), all = me.stack + me.bet
    // rules: what the rules allow; legal: what is offered; story: everything that has happened in this hand
    truth.rules = truth.legal; truth.story = { ...this.story, actions: this.story.actions.slice() }; truth.certain = !this.h.quiet && (this.tells || this.h.dealt.length === 2) && (this.h.blindsStated || this.hands > 1)
    truth.legal = { ...truth.legal, canRaise: can || shove, minRaiseTo: can ? raise.min : shove ? all : 0, maxRaiseTo: can ? raise.max : all }
    if (shove) this.shoves = (this.shoves || 0) + 1
    this.truth = truth
    if (this.o.onTurn) this.o.onTurn({ message, truth, hand: h })
    this.say(message); if (h.repeat) this.say(message)
  }

  act(m) {
    const { t, h } = this, wrong = (why) => { this.problem(why + ': ' + JSON.stringify(m)); this.say({ type: 'action_rejected', client_action_id: m.client_action_id, reason: why }) }
    const offer = (this.offer || []).find((v) => v.action === m.action), allowed = ['type', 'hand_id', 'turn_token', 'client_action_id', 'action', ...(m.action === 'raise' ? ['amount'] : [])]
    if (!this.token || m.turn_token !== this.token) return wrong('wrong turn')
    if (m.hand_id !== h.id) return wrong('wrong hand')
    if (!offer) return wrong('not offered')
    if (Object.keys(m).join() !== allowed.join()) return wrong('unexpected fields')
    if (typeof m.client_action_id !== 'string' || this.used.has(m.client_action_id)) return wrong('the number of the action is not new')
    if (m.action === 'raise' && !(Number.isSafeInteger(m.amount) && m.amount >= offer.min && m.amount <= offer.max)) return wrong('outside the limits')
    if (m.action === 'all_in' && this.offer.some((v) => v.action === 'raise' && v.min <= v.max)) return wrong('a raise was offered for this')
    this.used.add(m.client_action_id); this.token = null; this.offer = null; this.actions++
    const ack = { type: 'action_ack', client_action_id: m.client_action_id, status: 'accepted', ...(h.ackHand ? { hand_id: h.id } : {}) }
    const all = m.action === 'all_in', act = { type: all ? 'raise' : m.action, amount: all ? t.legal().maxRaiseTo : m.amount ?? 0 }
    if (all) this.shoved = (this.shoved || 0) + 1
    try { this.execute(act.type, act.amount) } catch (e) { return wrong('against the rules (' + e.message + ')') }
    this.did.push(act); this.acted = true
    this.say(ack); if (h.repeat) this.say(ack)
    this.go()
  }

  over() {
    const { t, h } = this
    const result = { type: 'hand_result', hand_id: h.id, winners: t.awards.map((amount, i) => ({ seat: h.dealt[i], amount })).filter((w) => w.amount > 0) }
    if (!h.winnersStated) delete result.winners
    if (!h.endStated) delete result.hand_id
    this.say(result); if (h.repeat) this.say(result)
    this.deal()
  }
}

module.exports = { MockOpenPoker, randomHand }
