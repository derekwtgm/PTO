'use strict'
// A hand of the library, played again through the rules of the app (app/engine/hand-ledger.js, the only place where they stand). What follows
// from the blinds, the actions and the cards is worked out here, so a hand that could not have happened is found out, wherever it came from.
// A hand of the library may know less than one of the simulator: cards can be missing (null), and it can stop in the middle (unfinished).
const { HandLedger } = require('../../engine/hand-ledger.js'), { LABELS } = require('../../engine/position-map.js'), EM = require('../../engine/engine.js')
const { UserError } = require('../errors.js'), { inBlinds } = require('../decision.js'), { frames: replay } = require('../replay.js')

const SEATS = 8, STREETS = ['preflop', 'flop', 'turn', 'river'], CARDS = [0, 3, 4, 5]
const MADE = ['a high card', 'a pair', 'two pair', 'three of a kind', 'a straight', 'a flush', 'a full house', 'four of a kind', 'a straight flush']
const sum = (list) => list.reduce((a, b) => a + b, 0)
/** A sum in the money of the text a hand comes from: 250 with the unit { factor: 100, sign: '$' } is "$2.50". Without a unit these are the chips. */
function shown(x, unit) {
  if (!unit) return String(x)
  const text = String(Number((x / unit.factor).toFixed(Math.round(Math.log10(unit.factor))))); return unit.sign + (unit.sign && /\.\d$/.test(text) ? text + '0' : text)
}
/** The smallest sum of a game in chips: what is left when a pot cannot be divided evenly is smaller than that for each player. */
const grainOf = (h) => SEATS * (h.unit?.grain || 1)
/** A sum for a sentence. */
const chipsOf = (h) => (x) => (h.unit ? shown(x, h.unit) : x.toLocaleString('en-US'))
/** What two cards and five shared ones make, as a number: the larger one wins. */
const strength = (cards, board) => EM.evaluate([...cards, ...board])
const madeOf = (value) => MADE[Math.floor(value / 15 ** 5)]

/** This hand could not have happened. step: the action it is about, or null. */
class Impossible extends UserError { constructor(message, step = null) { super('impossible', message); this.step = step; this.status = 400 } }
const no = (message, step) => { throw new Impossible(message, step) }

/** seat -> position, for the seats that have cards. */
function positionsOf(seats, dealer) {
  const list = [...seats].sort((a, b) => a - b), n = list.length, first = list.indexOf(dealer) + (n === 2 ? 0 : 3)      // the first one who acts
  return new Map(LABELS[n].map((name, i) => [list[(first + i) % n], name]))
}

/**
 * The rules know two blinds and the straddle. In a cash game somebody can pay one out of turn before the cards: who is new at the table, or has missed one (h.posts: [{ seat, live, dead }]; live counts as
 * a bet, dead only lies in the pot). These chips go in when the others have paid, and pots() keeps the dead ones apart from the bets, as it does with the ante that the big blind pays for all.
 */
class Posted extends HandLedger {
  post(posts) {
    this.dead = Array(SEATS).fill(0)
    for (const { seat, live, dead } of posts) { this._pay(seat, live, true); this.p[seat].antePaid += this.dead[seat] = this._pay(seat, dead, false) }
    this._settleTurnOrder(this.straddleSeat >= 0 ? this.straddleSeat : this.bbSeat)
  }
  pots(o) {
    const lay = (by) => this.p.forEach((p, i) => { p.total += by * this.dead[i] })
    lay(-1); try { const x = super.pots(o); x.pots[0].amount += sum(this.dead); return x } finally { lay(1) }
  }
}
/** Can these blinds be paid out of turn? A big blind that counts, a small one that does not, or both; less only when nothing is left. The players in the blinds and the straddle pay what is theirs. */
const postable = (posts, h, L) => new Set(posts.map((x) => x.seat)).size === posts.length && posts.every(({ seat, live, dead }) => {
  const p = L.p[seat], part = (x, due, left) => whole(x) && x <= left && (!x || x === due || (x < due && x === left)); return p?.inHand === true && ![L.sbSeat, L.bbSeat, L.straddleSeat].includes(seat) && live + dead > 0 && part(live, h.bb, p.stack) && part(dead, h.sb, p.stack - live)
})

/** The table before the first action. h: { sb, bb, ante, anteType, straddle, posts?, dealer, players: [{ seat, before }] } */
function begin(h) {
  const stacks = Array(SEATS).fill(0); for (const p of h.players) stacks[p.seat] = p.before
  let ledger
  try {
    ledger = new (h.posts?.length ? Posted : HandLedger)({ seats: SEATS, button: h.dealer, stacks, sb: h.sb, bb: h.bb, ante: h.anteType === 'none' ? 0 : h.ante, ...(h.anteType === 'big' ? { anteType: 'big-blind' } : {}), ...(h.straddle ? { straddle: { amount: h.straddle } } : {}) })
  } catch { ledger = null }
  if (!ledger || (h.straddle && !ledger.p.some((p) => p.bet === h.straddle))) no(h.straddle ? 'This straddle is not possible: only the first player after the big blind can post one, at least twice the big blind, with four or more players.' : 'A hand cannot begin with these blinds and stacks.')
  if (h.posts?.length) { if (!postable(h.posts, h, ledger)) no('Somebody pays a missed blind here that cannot be right.'); ledger.post(h.posts) }
  return ledger
}

/**
 * Plays the hand. Returns { ledger, steps, names }: every decision with what was possible there (see docs/study-library.md), and seat -> position.
 * Throws Impossible for an action that was not possible at this place, for missing cards and for a hand that is not over.
 */
function walk(h) {
  const chips = chipsOf(h), L = begin(h), names = positionsOf(h.players.map((p) => p.seat), h.dealer), steps = [], who = (seat) => h.players.find((p) => p.seat === seat)?.name || names.get(seat) || 'Seat ' + (seat + 1)
  const deal = (step) => {
    while (L.status === 'awaiting-board') {
      const have = L.board.length, need = have ? 1 : 3, cards = h.board.slice(have, have + need)
      if (cards.length < need) { if (h.unfinished && step === h.actions.length) return; no('The cards of the ' + STREETS[L.street + 1] + ' are missing.', step) }
      L.dealBoard(cards)
    }
  }
  h.actions.forEach((a, step) => {
    deal(step)
    if (L.status !== 'betting') no('There is an action after the end of the hand.', step)
    const seat = L.actor, legal = L.legal(), p = L.p[seat], bet = p.bet, stack = p.stack
    if (a.seat !== seat) no('It is the turn of ' + who(seat) + ' here, not of ' + who(a.seat) + '.', step)
    const { canCheck, canRaise, callAmount, minRaiseTo, maxRaiseTo } = legal, raise = a.type === 'raise'
    if (a.type === 'fold' && canCheck) no('Somebody folds here although checking is free. Such a hand cannot be replayed.', step)
    if (a.type === 'check' && !canCheck) no(who(seat) + ' cannot check here: ' + chips(callAmount) + ' must be called.', step)
    if (a.type === 'call' && canCheck) no(who(seat) + ' cannot call here: there is no bet.', step)
    if (raise && !canRaise) no(who(seat) + ' cannot raise here.', step)
    if (raise && (a.amount < minRaiseTo || a.amount > maxRaiseTo)) no(who(seat) + ' cannot ' + (L.currentBet ? 'raise to ' : 'bet ') + chips(a.amount) + ' here: possible is ' + (minRaiseTo < maxRaiseTo ? 'from ' + chips(minRaiseTo) + ' to ' : 'only ') + chips(maxRaiseTo) + '.', step)
    const s = { step, seat, position: names.get(seat), street: STREETS[L.street], pot: L.pot, toCall: canCheck ? 0 : callAmount, currentBet: L.currentBet, bet, stack, players: L.live.length, legal: { canCheck, callAmount: canCheck ? 0 : callAmount, canRaise, minRaiseTo: canRaise ? minRaiseTo : 0, maxRaiseTo: canRaise ? maxRaiseTo : 0 }, type: a.type, amount: raise ? a.amount : 0 }
    try { L.apply({ seat, type: a.type, amount: s.amount }) } catch { no('This action of ' + who(seat) + ' is not possible.', step) }
    s.paid = stack - p.stack; s.allIn = p.stack === 0 && s.paid > 0; steps.push(s)
  })
  deal(h.actions.length)
  if (!h.unfinished && L.status === 'betting') no('The hand stops too soon: it is the turn of ' + who(L.actor) + '.', h.actions.length)
  if (h.board.length !== L.board.length) no('There are more shared cards than were dealt.', h.actions.length)
  return { ledger: L, steps, names }
}

/**
 * Who won what: { winners: [{ seat, amount }], back: chips that nobody called, for each seat }. h.winners is what somebody has told about it; without that it
 * follows from the cards, or because everybody else has folded.
 */
function settle(h, L) {
  const chips = chipsOf(h), { pots, refunds } = L.pots(), left = sum(pots.map((p) => p.amount)) - h.rake, live = L.live, hole = Array(SEATS).fill(null), end = h.actions.length, back = Array(SEATS).fill(0)
  for (const p of h.players) hole[p.seat] = p.cards
  for (const r of refunds) back[r.seat] += r.amount
  if (left < 0) no('More was taken from the pot than was in it.', end)
  const known = live.length > 1 && live.every((s) => hole[s]), due = live.length === 1 ? back.map((_, s) => (s === live[0] ? left : 0)) : known ? L.showdown(hole).map((x, s) => x - back[s]) : null
  const told = h.winners?.length ? h.winners : null
  if (!told && (!due || (known && h.rake))) no('It is not known who won this hand.', end)
  const winners = told ? told.map(({ seat, amount }) => ({ seat, amount })) : due.map((amount, seat) => ({ seat, amount })).filter((w) => w.amount > 0), paid = sum(winners.map((w) => w.amount))
  if (new Set(winners.map((w) => w.seat)).size !== winners.length || winners.some((w) => !live.includes(w.seat))) no('A player who has folded cannot win.', end)
  if (paid !== left) no('The winners got ' + chips(paid) + ', but there was ' + chips(left) + ' to win.', end)
  for (const s of live) {
    const got = winners.find((w) => w.seat === s)?.amount || 0, spare = grainOf(h)
    if (due && (got > due[s] + spare || got < due[s] - h.rake - spare)) no('The pot did not go to the best hand.', end)
  }
  return { winners, back }
}

/** "UTG wins 2.9 BB with two pair", "SB and BB share 4.0 BB with a pair", as the simulator says it. */
function result(h, winners) {
  const bb = (x) => inBlinds(x, h.bb), name = (w) => (w.seat === h.you ? 'You' : w.position), using = (w) => (w.hand ? ' with ' + w.hand : ''), [first] = winners
  if (!first) return 'The bets were returned'
  if (winners.length > 1 && winners.every((w) => Math.abs(w.amount - first.amount) <= grainOf(h) && w.hand === first.hand)) {
    const names = winners.map(name).sort((a, b) => (b === 'You') - (a === 'You'))
    return names.slice(0, -1).join(', ') + ' and ' + names.at(-1) + ' share ' + bb(sum(winners.map((w) => w.amount))) + using(first)
  }
  return winners.map((w) => name(w) + (w.seat === h.you ? ' win ' : ' wins ') + bb(w.amount) + using(w)).join(', ')
}

const whole = (x, least = 0) => Number.isSafeInteger(x) && x >= least && x <= 1e12
const isCards = (list, n) => Array.isArray(list) && (n === undefined || list.length === n) && list.every((c) => whole(c) && c < 52)
/** How long somebody thought, in whole milliseconds; null: not known, the user has played this action. */
const timeOf = (ms) => ms === null ? { ms } : Number.isFinite(ms) && ms >= 0 && ms < 1e9 ? { ms: Math.round(ms) } : {}

/**
 * The whole record of a hand from the parts that cannot be worked out: { sb, bb, ante, anteType, straddle, posts?, dealer, you, players: [{ seat, before, cards, name? }],
 * board, actions: [{ seat, type, amount, ms? }], rake?, winners?, unfinished?, unit? }. Returns { hand, steps }. hand has the fields of a hand of the
 * history (SPEC.md 4.4) that say what happened. Throws Impossible.
 */
function complete(raw) {
  const h = { ...raw, rake: raw.rake ?? 0, straddle: raw.straddle || 0, you: raw.you ?? null }, seats = h.players.map((p) => p.seat)
  if (![h.sb, h.bb].every((x) => whole(x, 1)) || h.sb > h.bb || !whole(h.ante) || !whole(h.straddle) || !whole(h.rake) || !['each', 'big', 'none'].includes(h.anteType)) no('The blinds or the ante of this hand are not possible.')
  if (seats.length < 2 || new Set(seats).size !== seats.length || !seats.every((s) => whole(s) && s < SEATS)) no('A hand needs 2 to 8 players, each at a seat of their own.')
  if (!seats.includes(h.dealer)) no('The dealer button is not at a seat of a player.')
  if (!h.players.every((p) => whole(p.before, 1))) no('Every player needs a stack.')
  if (!h.players.every((p) => p.cards === null || isCards(p.cards, 2)) || !isCards(h.board) || !CARDS.includes(h.board.length)) no('The cards of this hand are not possible.')
  const seen = [...h.players.flatMap((p) => p.cards || []), ...h.board]
  if (new Set(seen).size !== seen.length) no('The same card is in this hand twice.')
  const first = begin(h), forced = first.p.map((p) => ({ ante: p.antePaid, blind: p.bet })), { ledger: L, steps, names } = walk(h)
  const { winners, back } = h.unfinished ? { winners: [], back: Array(SEATS).fill(0) } : settle(h, L), showdown = !h.unfinished && L.live.length > 1, won = Array(SEATS).fill(0)
  for (const w of winners) won[w.seat] = w.amount
  const hand = { sb: h.sb, bb: h.bb, ante: h.anteType === 'none' ? 0 : h.ante, anteType: h.ante ? h.anteType : 'none', straddle: h.straddle, ...(h.posts?.length && { posts: h.posts.map(({ seat, live, dead }) => ({ seat, live, dead })).sort((a, b) => a.seat - b.seat) }), dealer: h.dealer, you: h.you, board: h.board.slice(), pot: L.pot, rake: h.rake,
    players: h.players.slice().sort((a, b) => a.seat - b.seat).map((p) => ({ seat: p.seat, position: names.get(p.seat), ...(p.name && { name: p.name }), cards: p.cards && p.cards.slice(), before: p.before, ...forced[p.seat], stack: L.p[p.seat].stack + back[p.seat] + won[p.seat] })),
    actions: steps.map((s, i) => ({ street: s.street, seat: s.seat, position: s.position, type: s.type, amount: s.amount, paid: s.paid, allIn: s.allIn, ...timeOf(h.actions[i].ms) })),
    winners: winners.map((w) => { const cards = showdown && h.players.find((p) => p.seat === w.seat).cards; return { seat: w.seat, position: names.get(w.seat), amount: w.amount, ...(cards && { hand: madeOf(strength(cards, h.board)) }) } }), showdown }
  hand.text = h.unfinished ? 'The hand is not finished' : result({ ...hand, unit: h.unit }, hand.winners)
  if (h.unfinished) hand.unfinished = true
  return { hand, steps }
}

/** Every decision of a hand of the library, in the form of docs/study-library.md. The number of a step is that of the action, and of the frame before it. */
const steps = (hand) => walk(hand).steps

/** The hand step by step, in the form of app/service/replay.js. Cards that nobody knows are null there, and hero is the seat it is about. */
function frames(hand) {
  const used = new Set([...hand.players.flatMap((p) => p.cards || []), ...hand.board]), spare = Array.from({ length: 52 }, (_, c) => c).filter((c) => !used.has(c)), hidden = new Set()
  let players = hand.players.map((p) => (p.cards ? p : (hidden.add(p.seat), { ...p, cards: spare.splice(0, 2) })))
  if (hand.unfinished) players = players.map((p, i) => (i ? p : { ...p, stack: p.stack + hand.pot }))      // the pot has no owner yet, but the sums must be right
  const h = { source: 'simulator', ...hand, players }, decisions = Array.isArray(hand.decisions) ? hand.decisions : []
  let list
  try { list = replay(h, decisions) } catch (e) { if (e.name === 'UserError') throw e; list = replay(h, []) }      // a decision that came from a file can be anything
  if (hand.unfinished) { list.pop(); list.at(-1).actor = walk(hand).ledger.actor }
  for (const f of list) { f.hero = hand.hero ?? null; for (const s of f.seats) if (hidden.has(s.seat)) s.cards = null }
  return list
}

module.exports = { SEATS, STREETS, CARDS, MADE, Impossible, positionsOf, begin, walk, settle, complete, steps, frames, strength, madeOf, shown, whole, isCards }
