'use strict'
// One table of a bot platform, seen from our own seat: what everybody started the hand with, who put in how much, what
// we may do now, and what the dashboard shows. It knows no messages and no connection, so every connector can use it.
// All facts come from another computer: what is missing or does not add up is refused with a sentence, never guessed.
//
// Seats are the platform's own numbers. picture: the newest state of the table (facts not known are null)
//   { hand, table, street: 0..3, pot, board: [card], actor: seat, seat: ours, cards: [card, card],
//     players: [{ seat, stack, bet, dealtIn, folded }] }        bet = chips in front of the player in this betting round;
//                                                               stack, bet and folded may be null for players who are not dealt in
// turn: { hand, table, pot, board, offers: { fold, check, call: chips | null, raise: { min, max } | null, allIn: { amount: chips | null } | null, other: [names] } }
//                                                               other = offered actions that the connector does not know
const { Table } = require('../../engine/engine.js')
const PM = require('../../engine/position-map.js')
const { SEATS, STREETS, capture, inBlinds } = require('../decision.js')
const { Refusal } = require('../errors.js')

const CARDS_OUT = Object.freeze([0, 3, 4, 5])      // cards on the table in each betting round
const MOST_CHIPS = 8000000                         // the solver takes at most this many chips at one table
const MOST_ACTIONS = 300                           // in one hand; more than any real hand has
const refuse = (code, message) => { throw new Refusal(code, message) }
const wrong = (message) => refuse('contradiction', message)
const sameCards = (a, b) => a.length === b.length && a.every((c) => b.includes(c))

/**
 * Plays a hand once more by the rules of the simulator, from the chips before it to the last action. Returns what the next
 * player sees then, or null when somebody could not have done that, or another player would have been to act.
 */
function replay({ sb, bb, ante, dealer, chips }, actions) {
  try {
    const t = new Table(1, 1, SEATS, { blinds: { sb, bb, ante } })
    t.nextStacks = chips; t.dealer = (dealer + SEATS - 1) % SEATS    // the button moves on by one place when the hand starts
    t.startHand()
    for (const { seat, type, amount } of actions) {
      if (t.actor !== seat) return null
      t.execute(t.request(type, amount, 0), 0)
    }
    return t.status === 'playing' ? capture(t) : null
  } catch { return null }                              // the engine refuses what the rules do not allow
}

class BotTable {
  #name; #hand = null; #shown = null; #places = new Map(); #blinds = null; #count = 0; #revision = 0
  #unordered = false                                   // the seat numbers do not follow the order of play
  #tells = false                                       // we have seen that this platform shows who has folded before the flop

  constructor(name) { this.#name = name }

  /** The hand that was announced last: { id, seat, number, over, dealtIn (null = not known yet) }, or null. */
  get hand() { const h = this.#hand; return h && { id: h.id, seat: h.seat, number: h.number, over: h.over, dealtIn: h.players ? h.players.has(h.seat) : null } }

  /** A new hand starts. seat: ours. Everything but the hand may be null when the platform does not say it here. */
  begin({ hand, seat = null, dealer = null, sb = null, bb = null, ante = null }) {
    this.#revision++
    // seen: everybody who was shown in the hand. sure: up to now nothing about it is an assumption. big: the seat of the big blind
    // when more than two play. whole: nobody can have folded before the first picture without our seeing it; null = not known yet.
    this.#hand = { id: hand, number: ++this.#count, seat, dealer, stated: { sb, bb, ante }, table: null, players: null, others: new Map(), why: null, broken: null, blinds: null, ante: 0,
      seen: new Set(), sure: false, big: null, whole: null, cards: null, mine: null, over: false, actions: [], result: null, now: { street: 0, pot: 0, board: [], actor: null } }
  }

  /**
   * Takes over a new picture of the current hand. A problem is remembered and stops the next question(). Only one thing
   * throws at once: the table shows that our last action was booked with other chips than we meant.
   */
  observe(s) {
    const h = this.#hand
    if (!h || !s.players || s.pot === null) return
    this.#revision++
    if (h.over) return this.#settle(h, s)
    h.seat ??= s.seat
    for (const p of s.players) if (p.dealtIn || p.folded || p.bet > 0) h.seen.add(p.seat)
    if (!h.players) try { this.#open(h, s) } catch (e) { if (!(e instanceof Refusal)) throw e; h.why ??= e }
    if (!h.players) return
    if (s.street === 0 && s.actor !== null) {
      if (h.seat !== null && s.players.some((p) => p.folded && p.seat !== h.seat)) this.#tells = true
      h.whole ??= this.#whole(h, s)
    }
    if (s.board) {
      if (!h.now.board.every((c, i) => i >= s.board.length || c === s.board[i])) h.broken = 'The cards on the table changed in the middle of the hand.'
      if (s.board.length < h.now.board.length) s = { ...s, board: h.now.board }
    }
    if (s.cards && s.cards.length === 2) {
      h.cards ??= s.cards.slice()                      // the same two cards in the other order are no change
      if (!sameCards(h.cards, s.cards)) h.broken = 'Our own cards changed in the middle of the hand.'
    }
    this.#follow(h, s)
    h.now = { street: s.street ?? h.now.street, pot: s.pot, board: s.board || h.now.board, actor: s.actor }
    if (h.mine) this.#booked(h)
  }

  /**
   * The beginning of the hand: before the flop everybody started with the chips behind plus the chips in front (plus the
   * ante), as long as that explains every chip in the pot. Without it nobody can tell later who may win which side pot.
   */
  #open(h, s) {
    if (s.street !== 0) refuse('unsupported', 'The beginning of this hand was not seen, so the chips of the players are not known.')
    if (new Set(s.players.map((p) => p.seat)).size !== s.players.length) wrong('A seat is listed twice.')
    const dealt = s.players.filter((p) => p.dealtIn || p.bet > 0)
    if (dealt.length < 2 || (s.pot === 0 && dealt.every((p) => p.bet === 0))) return      // the cards are still being dealt; the next picture shows the blinds
    if (dealt.length > SEATS) refuse('unsupported', 'This hand has ' + dealt.length + ' players. The solver can calculate with at most ' + SEATS + '.')
    const antes = this.#antes(h, dealt, s.pot - dealt.reduce((n, p) => n + p.bet, 0))
    const places = this.#place(s.players, dealt).sort((a, b) => a.place - b.place)
    const list = places.filter((p) => dealt.includes(p.now))
    const pair = this.#pair(h, list.map((p) => p.now)), n = list.length, bets = dealt.map((p) => p.bet).filter((x) => x > 0)
    const button = list.findIndex((p) => p.now.seat === h.dealer)
    const dealer = button >= 0 ? button : pair ? (list.findIndex((p) => p.now === pair.small) + n - 1) % n : -1
    const { sb, bb, ante } = h.stated, stated = sb > 0 && bb >= sb, less = (p, blind) => Math.min(blind, p.stack + p.bet)
    if (stated && pair && (pair.small.bet !== less(pair.small, sb) || pair.big.bet !== less(pair.big, bb))) wrong('The blinds are said to be ' + sb + ' and ' + bb + ' chips, but the players put in ' + pair.small.bet + ' and ' + pair.big.bet + '.')
    // Not stated: what the two players put in, unless one of them had less than that; or as in the last hand at this table.
    const full = !!pair && pair.small.stack > 0 && pair.big.stack > 0
    h.blinds = stated ? { sb, bb } : full ? { sb: pair.small.bet, bb: pair.big.bet } : this.#blinds
    if (!h.blinds) refuse('missing', this.#name + ' did not say how high the blinds are.')
    h.ante = antes.size ? ante : 0; h.table = s.table; h.why = null
    h.size = Math.max(2, ...[...this.#places.values()].map((place) => place + 1)); h.dealerPlace = dealer < 0 ? -1 : list[dealer].place
    // Two blinds, nobody has acted, and yet they are not beside the dealer: then the seat numbers do not follow the order of
    // play. The decisions do not depend on it, but the names of the positions do. So this table gets none. Two players have no
    // order that could be wrong. There it only means that this dealer has the big blind, or, with any other bets, that they have raised.
    const odd = !pair && button >= 0 && bets.length === 2 && bets[0] !== bets[1] && dealt.every((p) => p.dealtIn && !p.folded && p.stack + p.bet > 0) &&
      (n > 2 || (list[button].now.bet === less(list[button].now, h.blinds.bb) && list[1 - button].now.bet === h.blinds.sb))
    if (odd && n > 2) this.#unordered = true
    let labels = {}
    if (dealer >= 0 && !odd && !this.#unordered) labels = PM.assign(Array.from({ length: h.size }, (_, i) => ({ status: list.some((p) => p.place === i) ? 'active' : 'empty' })), h.dealerPlace).positionOf
    h.players = new Map(list.map(({ now: p, place }) => {
      const paid = antes.get(p.seat) || 0
      return [p.seat, { seat: p.seat, place, position: labels[place] || null, start: p.stack + p.bet + paid, stack: p.stack, bet: p.bet, total: 0, folded: false, last: null }]
    }))
    for (const { now: p, place } of places) if (!h.players.has(p.seat)) h.others.set(place, p)
    // Of blinds that nobody has told, only those count that were the same in the last hand: two bets can also be a big blind without
    // a small one and a raise. An announced ante that is not in the pot is a riddle, and whoever has folded already may have bought
    // new chips since then. The old way of deciding can live with all that, a story cannot.
    const known = stated || (full && this.#blinds?.sb === h.blinds.sb && this.#blinds.bb === h.blinds.bb)
    h.sure = known && (antes.size > 0 || !(ante > 0)) && dealt.every((p) => p.dealtIn && !p.folded)
    h.big = n > 2 ? list[(dealer + 2) % n].now.seat : null
    this.#blinds = h.blinds; this.#shown = h
  }

  /**
   * Is it certain that nobody has folded before picture s without our seeing it? Some platforms do not say who has folded, and may
   * begin to show a hand after its first action. There every seat between the big blind and the player to act has to be in the hand,
   * or it has to be said that nobody there has folded. How many seats come after the highest number is not known. With two players the
   * dealer has the small blind, so there was nobody else.
   */
  #whole(h, s) {
    if (h.big === null) return true
    for (let x = h.big + 1; x < s.actor; x++) if (!h.players.has(x) && s.players.find((p) => p.seat === x)?.folded !== false) return false
    return s.actor > h.big
  }

  /** Who paid how much of the chips that are in the pot but in front of nobody. seat -> chips; empty without antes. */
  #antes(h, dealt, rest) {
    const { ante } = h.stated, paid = new Map()
    if (rest === 0) return paid
    if (rest < 0) wrong('The players have more chips in front of them than there are in the pot.')
    if (!(ante > 0)) refuse('missing', 'The pot has ' + rest + ' chips that nobody put in. If this table plays with an ante, ' + this.#name + ' did not say how high it is.')
    if (rest === ante) refuse('unsupported', 'At this table one player pays the ante for everybody. This program can only calculate with an ante from every player.')
    // Whoever still has chips behind or in front paid the whole ante; the others are all-in with what they had.
    const short = dealt.filter((p) => p.stack === 0 && p.bet === 0), left = rest - ante * (dealt.length - short.length), each = short.length ? left / short.length : 0
    if (short.length ? left < short.length || each > ante : left !== 0) wrong('The antes do not add up: the pot has ' + rest + ' chips that nobody put in, with ' + dealt.length + ' players and an ante of ' + ante + '.')
    if (short.length > 1 && each !== ante) refuse('unsupported', 'Several players are all-in with a part of the ante, and ' + this.#name + ' did not say how much each of them paid.')
    for (const p of dealt) paid.set(p.seat, short.includes(p) ? each : ante)
    return paid
  }

  /** The two players who posted the blinds, when nobody has acted yet and it is beyond doubt; otherwise null. */
  #pair(h, order) {
    const n = order.length, at = (p) => order.indexOf(p), posted = order.filter((p) => p.bet > 0), stated = order.find((p) => p.seat === h.dealer)
    if (posted.length !== 2 || order.some((p) => p.folded || !p.dealtIn)) return null
    for (const [small, big] of [posted, posted.slice().reverse()]) {
      if ((at(small) + 1) % n !== at(big) || (small.bet >= big.bet && big.stack > 0)) continue
      if (n > 2 ? !stated || (at(stated) + 1) % n === at(small) : stated === small) return { small, big }
    }
    return null
  }

  /** Our places 0..7 for the platform's seat numbers. Players keep their place from hand to hand as long as all fit. */
  #place(players, dealt) {
    const keep = (seats) => { const low = Math.min(...seats); return Math.max(...seats) - low < SEATS ? new Map(seats.map((x) => [x, x - low])) : null }
    const now = players.map((p) => p.seat), some = players.length > SEATS ? dealt : players
    this.#places = keep([...new Set([...this.#places.keys(), ...now])]) || keep(now) || new Map(some.map((p) => p.seat).sort((a, b) => a - b).map((x, i) => [x, i]))
    return players.filter((p) => this.#places.has(p.seat)).map((p) => ({ now: p, place: this.#places.get(p.seat) }))
  }

  /** What the players did between two pictures: their chips, and for the dashboard also their actions. Decides nothing. */
  #follow(h, s) {
    const was = h.now, order = [...h.players.values()], n = order.length, first = Math.max(0, order.findIndex((p) => p.seat === was.actor))
    const moved = s.actor !== was.actor || s.street !== was.street
    let high = Math.max(...order.map((p) => p.bet), was.street === 0 ? h.blinds.bb : 0)
    // Some platforms show the blinds one after the other. The second one is no action of its player. And when its player is still
    // named after that, they have not checked: before the flop the big blind acts last.
    const { sb, bb } = h.blinds, quiet = was.street === 0 && !h.actions.length, early = order.every((p) => p.bet <= sb)
    const blind = (p, to) => quiet && p.bet === 0 && (p.position ? /SB/.test(p.position) ? to <= sb : p.position === 'BB' && to <= bb : early && to <= bb)
    let steps = 0
    for (let k = 0; k < n; k++) {
      const p = order[(first + k) % n], here = s.players.find((x) => x.seat === p.seat), gone = !here || here.folded || !here.dealtIn, e = here && here.stack !== null ? here : null
      const paid = e ? p.stack - e.stack : 0, to = p.bet + paid
      const did = p.folded || (paid > 0 && blind(p, to)) ? null : gone ? ['fold', 0] : paid > 0 ? [to > high ? 'raise' : 'call', to > high ? to : 0] : p.seat === was.actor && moved && p.stack > 0 && p.bet >= high && !(quiet && (sb < bb || p.position === 'BB')) ? ['check', 0] : null
      if (h.actions.length >= MOST_ACTIONS) h.broken = 'This hand does not come to an end.'
      else if (did && p.seat !== h.seat) {     // our own actions are entered when they are sent
        steps++
        p.last = { type: did[0], amount: did[1] }
        h.actions.push({ street: STREETS[was.street], seat: p.place, position: p.position, type: did[0], amount: did[1], paid: did[0] === 'fold' ? 0 : paid, allIn: paid > 0 && e.stack === 0, ms: null })
      }
      if (gone && !p.folded && p.stack === 0) h.broken = 'A player who is all-in is shown as out of the hand.'
      if (!gone && e && p.start - e.stack < p.total) h.broken = 'A player has fewer chips in the pot than before.'
      high = Math.max(high, to)
      if (!p.folded && e) p.total = Math.max(p.total, p.start - e.stack)    // chips that a player buys after folding are not part of the hand
      if (gone) p.folded = true
      if (e || !here) { p.stack = e ? e.stack : 0; p.bet = e ? e.bet : 0 }
      else if ((s.street ?? was.street) !== was.street) p.bet = 0      // folded and shown without chips: their bet went to the middle with all the others
    }
    if (steps > 1) h.sure = false                      // pictures are missing in between: nobody can tell the order, or what else happened
  }

  /**
   * Did the platform book our last action as we meant it? As long as somebody else can still act, no chips go back to a
   * player. So once the table has moved on, and every chip is accounted for, it has to show exactly our chips.
   */
  #booked(h) {
    const all = [...h.players.values()], ours = h.players.get(h.seat), put = (p) => p.folded ? p.total : p.start - p.stack
    if (h.now.pot === h.mine.pot && h.now.actor === h.seat && STREETS[h.now.street] === h.mine.street) return      // still the picture from before
    if (h.now.pot < h.mine.pot) return                 // the pot has been paid out, the hand is over
    if (!all.some((p) => p !== ours && !p.folded && p.stack > 0) || all.reduce((n, p) => n + put(p), 0) !== h.now.pot) return
    if (put(ours) !== h.mine.total) this.#notOurs(put(ours))
  }

  #notOurs(chips) { wrong('The table shows ' + chips + ' chips from us in this hand, but this program put in ' + this.#hand.mine.total + '.') }

  /** A name for our turn when the newest picture shows that we have to act now, and not the situation from before our last action. Otherwise null. */
  get due() {
    const h = this.#hand, p = h && !h.over && h.players && h.now.actor === h.seat && h.players.get(h.seat)
    if (!p || p.folded || p.stack === 0) return null
    if (h.now.street === 0 && !h.actions.length && [...h.players.values()].every((q) => q.bet < h.blinds.bb)) return null      // the blinds are still being put in
    const rivals = [...h.players.values()].filter((q) => q !== p && !q.folded), behind = rivals.some((q) => q.bet > p.bet)
    if (!behind && !rivals.some((q) => q.stack > 0)) return null       // nobody is left who could still bet
    const old = h.mine && (h.mine.type === 'fold' || p.total !== h.mine.total || (!behind && STREETS[h.now.street] === h.mine.street))
    return old ? null : [h.number, h.now.street, h.now.pot].join()
  }

  /** After the end of a hand the pictures show the chips with the winnings. */
  #settle(h, s) {
    for (const e of s.players) { const p = h.players && h.players.get(e.seat); if (p) Object.assign(p, { stack: e.stack ?? p.stack, bet: 0, total: 0 }) }
  }

  /**
   * The question for the solver: the same kind of object decision.capture() makes from a simulator table. s is the picture
   * that observe() saw last, s and turn must be complete. Throws a Refusal unless everything fits together. It changes
   * nothing, so it can be asked again right before sending to see whether the table has moved on.
   */
  question(s, turn) {
    const h = this.#hand, who = this.#name
    if (!h || turn.hand !== h.id) refuse('stale', who + ' asked for an action in a hand whose beginning was not seen.')
    if (h.over) refuse('stale', who + ' asked for an action in a hand that is already over.')
    if (s.hand !== h.id) refuse('stale', 'The newest picture of the table belongs to another hand.')
    if (h.why) throw h.why
    if (!h.players) refuse('missing', who + ' did not show the beginning of this hand.')
    if (s.table !== turn.table || s.table !== h.table) refuse('wrong-table', 'The messages belong to different tables.')
    if (h.seat === null) refuse('missing', who + ' did not say which seat is ours in this hand.')
    if (s.seat !== h.seat) refuse('wrong-seat', 'Our seat changed in the middle of the hand.')
    if (s.actor !== h.seat) refuse('wrong-seat', who + ' asked us for an action, but the table shows that another player has to act.')
    if (h.broken) wrong(h.broken)
    if (s.board.length !== CARDS_OUT[s.street]) wrong('The number of cards on the table does not fit the betting round.')
    if (s.board.join() !== turn.board.join()) wrong('Two messages show different cards on the table.')
    if (new Set([...s.cards, ...s.board]).size !== s.board.length + 2) wrong('The same card is there twice.')
    if (s.pot !== turn.pot) wrong('Two messages show a different pot: ' + s.pot + ' and ' + turn.pot + ' chips.')

    const listed = new Map(s.players.map((p) => [p.seat, p])), rows = Array.from({ length: SEATS }, () => [0, 0, 0, 1])
    if (listed.size !== s.players.length) wrong('A seat is listed twice.')
    for (const p of s.players) if (p.dealtIn && !p.folded && !h.players.has(p.seat)) wrong('A player is in the hand who was not there at its beginning.')
    for (const p of h.players.values()) {
      const e = listed.get(p.seat), out = !e || e.folded || !e.dealtIn, total = out ? p.total : p.start - e.stack, stack = (e && e.stack) ?? 0, bet = (e && e.bet) ?? 0
      if (p.folded && !out) wrong('A player who had folded is back in the hand.')
      if (total < bet) wrong('The chips of a player do not fit the beginning of the hand.')
      rows[p.place] = [stack, bet, total, out ? 1 : 0]
    }
    const seat = h.players.has(h.seat) ? h.players.get(h.seat).place : refuse('wrong-seat', who + ' asked us for an action in a hand without us.')
    const [stack, bet, mine, out] = rows[seat], pot = rows.reduce((n, r) => n + r[2], 0)
    if (out || stack === 0) wrong(who + ' asked us for an action, but we have ' + (out ? 'folded already.' : 'no chips left to bet.'))
    if (pot !== s.pot) wrong('The chips do not add up: the pot shows ' + s.pot + ', but the players put in ' + pot + '.')
    if (rows.filter((r) => !r[3]).length < 2) wrong('There is no other player left in the hand.')
    if (h.mine) {
      if (h.mine.type === 'fold') wrong(who + ' asked us for another action after we had folded.')
      if (mine !== h.mine.total) this.#notOurs(mine)
      if (rows.some((r, i) => r[2] < h.mine.before[i])) wrong('A player has fewer chips in the pot than before.')
    }
    if (rows.reduce((n, r) => n + r[0] + r[2], 0) > MOST_CHIPS) refuse('unsupported', 'There are more chips at this table than the solver can calculate with (' + MOST_CHIPS.toLocaleString('en-US') + ').')

    const { check, call, fold, allIn = null, other = [] } = turn.offers, high = Math.max(...rows.map((r) => r[1])), most = stack + bet, again = h.mine !== null && h.mine.street === STREETS[s.street]
    let { raise } = turn.offers
    if (again && high === bet) wrong(who + ' asked us again in the same betting round, although nobody has raised since our last action.')
    // Before the flop the full big blind has to be called even when its owner had fewer chips.
    const levels = s.street === 0 ? [Math.max(high, h.blinds.bb), high] : [high]
    let to = high
    if (check ? call !== null || bet !== high : call === null || !fold) wrong('The offered actions do not fit the bets on the table.')
    if (!check) {
      to = levels.find((x) => x > bet && Math.min(stack, x - bet) === call)
      if (to === undefined) wrong('The amount to call (' + call + ' chips) does not fit the bets on the table.')
    }
    const rivals = rows.filter((r, i) => i !== seat && !r[3] && r[0] > 0)
    // In our first action of a betting round a raise is always allowed, and with this many chips on both sides it is a full
    // one. If it is missing, it is there under a name that this program does not know, and the solver must not hear that
    // raising is closed.
    const full = Math.max(2 * to, to + h.blinds.bb)
    const possible = most >= full && rivals.some((r) => r[0] + r[1] >= full), named = other.length > 0 && !allIn && most > to && rivals.length > 0
    if (!raise && !again && (possible || named)) refuse('unsupported', who + ' offers no raise, although one is allowed here.' + (other.length ? ' It offers something that this program does not know: ' + other.map((x) => '"' + x + '"').join(', ') + '.' : ''))
    // With too few chips for a full raise there is still the all-in. It is an offer of its own.
    if (allIn && most > to && (!raise || raise.min > raise.max)) {
      if (![null, most, stack, Math.min(most, Math.max(0, ...rivals.map((r) => r[0] + r[1])))].includes(allIn.amount)) wrong('The all-in that ' + who + ' offers (' + allIn.amount + ' chips) does not fit our ' + stack + ' chips.')
      raise = { min: most, max: most }
    }
    let canRaise = raise !== null && rivals.length > 0
    if (canRaise) {
      if (raise.min <= to || raise.max > most) wrong('The limits for a raise (' + raise.min + ' to ' + raise.max + ' chips) are not possible here.')
      // No limit means: up to all our chips, or up to what the richest opponent can still answer. Any other limit would
      // mean another game, or that the amounts do not mean the total bet.
      if (raise.max !== most && raise.max !== Math.min(most, Math.max(...rivals.map((r) => r[0] + r[1])))) refuse('unsupported', 'The highest raise at this table (' + raise.max + ' chips) does not fit a game without a limit.')
      canRaise = raise.min <= raise.max                // a raise that needs more chips than we have, and no all-in: only what is offered is played
    }
    return { seat, street: STREETS[s.street], hero: h.cards.slice(), board: s.board.slice(), currentBet: to, bb: h.blinds.bb, pot: s.pot, rows,
      legal: { canCheck: to === bet, callAmount: Math.min(stack, to - bet), canRaise, minRaiseTo: canRaise ? raise.min : 0, maxRaiseTo: canRaise ? raise.max : most } }
  }

  /**
   * The whole hand up to our turn, as decision.wire() needs it: the chips before the hand, blinds, ante and every action in
   * order. Or null, as soon as anything about it is not beyond doubt. c: what question() gave.
   * The list of actions was put together from the differences between pictures. So it is not simply believed: the hand is played
   * once more, and then the table has to look exactly like the newest picture. legal: what the rules allow us now.
   */
  story(c) {
    const h = this.#hand, chips = new Array(SEATS).fill(0)
    if (!h.sure || !(h.whole || this.#tells) || h.dealerPlace < 0 || this.#unordered) return null
    if ([...h.seen].some((x) => !h.players.has(x))) return null      // they have folded without our seeing it, or the first picture was wrong
    for (const p of h.players.values()) chips[p.place] = p.start
    const start = { ...h.blinds, ante: h.ante, dealer: h.dealerPlace, chips }, now = replay(start, h.actions)
    // Of a player who has folded only the chips in the pot belong to the hand: the seat may be empty by now, or have new chips.
    const same = now && ['seat', 'street', 'currentBet', 'pot'].every((k) => now[k] === c[k]) &&
      now.rows.every(([stack, bet, total, folded], i) => folded === c.rows[i][3] && total === c.rows[i][2] && (folded === 1 || (stack === c.rows[i][0] && bet === c.rows[i][1])))
    // nobody says how much the platform keeps of a pot, so the rake is 0
    return same ? { ...start, bigBlindAnte: false, straddle: 0, rake: 0, rakeCap: 0, actions: h.actions.map(({ type, amount }) => ({ type, amount })), legal: now.legal } : null
  }

  /** Our action d for question c was sent. From now on the pictures have to show exactly these chips from us. */
  acted({ seat, street, rows }, d, ms) {
    const h = this.#hand, p = h.players.get(h.seat)
    this.#revision++
    h.mine = { type: d.type, street, pot: h.now.pot, total: rows[seat][2] + d.paid, before: rows.map((r) => r[2]) }
    p.last = { type: d.type, amount: d.amount }
    const action = { street, seat, position: p.position, type: d.type, amount: d.amount, paid: d.paid, allIn: d.allIn, ms }
    h.actions.push(action)
    return action
  }

  /** The hand is over. winners: [{ seat, amount }] as the platform says it, or null. */
  finish(winners) {
    const h = this.#hand
    if (!h || h.over) return
    h.over = true; this.#revision++
    if (!h.players) return
    const list = (winners || []).filter((w) => h.players.has(w.seat) && w.amount > 0).map((w) => { const p = h.players.get(w.seat); return { seat: p.place, position: p.position, amount: w.amount } })
    h.result = { text: list.map((w) => this.#call(w) + ' wins ' + inBlinds(w.amount, h.blinds.bb)).join(', ') || 'The hand is over', showdown: false, winners: list }
  }

  #call({ seat, position }) { return position || 'Seat ' + (seat + 1) }

  /** Who has to act now: { name, mine }, or null. */
  get turnOf() {
    const h = this.#hand, p = h && !h.over && h.players && h.players.get(h.now.actor)
    return p ? { name: this.#call({ seat: p.place, position: p.position }), mine: p.seat === h.seat } : null
  }

  /** The game part of a table for the dashboard (SPEC.md section 6), or null before the first complete hand start. */
  view() {
    const h = this.#shown
    if (!h) return null
    const { street, pot, board, actor } = h.now, at = new Map([...h.players.values()].map((p) => [p.place, p]))
    return { hand: h.number, revision: this.#revision, street: STREETS[street], board: board.slice(), pot, sb: h.blinds.sb, bb: h.blinds.bb, ante: h.ante, anteType: h.ante ? 'each' : 'none', straddle: 0, you: null,
      dealer: h.dealerPlace, actor: !h.over && h.players.has(actor) ? h.players.get(actor).place : -1,
      seats: Array.from({ length: h.size }, (_, seat) => {
        const p = at.get(seat)
        if (!p) return { seat, position: null, stack: h.others.has(seat) ? h.others.get(seat).stack ?? 0 : 0, bet: 0, total: 0, folded: false, allIn: false, out: true, cards: [], last: null }
        return { seat, position: p.position, stack: p.stack, bet: p.bet, total: p.total, folded: p.folded, allIn: !h.over && !p.folded && p.stack === 0, out: false, cards: p.seat === h.seat && h.cards ? h.cards.slice() : [], last: p.last }
      }),
      actions: h.actions.map((a) => ({ ...a })), result: h.result }
  }
}

module.exports = { BotTable }
