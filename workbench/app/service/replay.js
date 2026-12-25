'use strict'
// A finished hand once more, step by step (SPEC.md 4.9): table views as in section 6, one after the deal, one after every action, one
// with the result. They follow from the record of the hand alone, without the rules of the game.
const { shown } = require('./decision.js'), { said, saidYou } = require('./session.js'), { UserError } = require('./errors.js')

const CARDS = { preflop: 0, flop: 3, turn: 4, river: 5 }, STREETS = Object.keys(CARDS)
const whole = (x) => Number.isSafeInteger(x) && x >= 0
const sum = (list) => list.reduce((a, b) => a + b, 0)
const must = (fine) => { if (!fine) throw new UserError('bad-record', 'This hand cannot be shown step by step, because its record is damaged. Please choose another hand.') }

/** Before anything is shown: is everything there, and can it be true? What the actions pay is checked on the way. */
function check(h) {
  const seats = h.players.map((p) => p.seat), seen = [...h.players.flatMap((p) => p.cards), ...h.board]
  must([h.sb, h.ante, h.straddle, h.pot, h.rake].every(whole) && whole(h.bb) && h.bb > 0 && ['each', 'big', 'none'].includes(h.anteType) && typeof h.text === 'string')
  must(seats.length > 1 && new Set(seats).size === seats.length && seats.every((s) => whole(s) && s < 8) && seats.includes(h.dealer) && (h.you === null || whole(h.you)))
  must(h.players.every((p) => p.cards.length === 2 && [p.before, p.ante, p.blind, p.stack].every(whole) && p.ante + p.blind <= p.before) && sum(h.players.map((p) => p.before)) === sum(h.players.map((p) => p.stack)) + h.rake)
  must([0, 3, 4, 5].includes(h.board.length) && seen.every((c) => whole(c) && c < 52) && new Set(seen).size === seen.length)
  must(Array.isArray(h.winners) && h.winners.every((w) => w && seats.includes(w.seat) && whole(w.amount)))
}

/** h, decisions: from the history. A decision that is missing there is null in its frame. seats: how many the table has, also those nobody plays at. */
function frames(h, decisions = [], seats = 0) {
  if (h.source !== 'simulator' && h.players.some((p) => p.before === undefined)) throw new UserError('no-replay', 'This hand cannot be shown step by step, because the bot platform does not tell everything that is needed for it. Please choose a hand of the simulator.')
  if (h.players.some((p) => p.before === undefined)) throw new UserError('no-replay', 'This hand cannot be shown step by step. It was played with an earlier version, which did not save the chips of the players. Please choose a newer hand.')
  try { check(h) } catch { must(false) }
  const at = new Map(h.players.map((p) => [p.seat, { position: p.position, stack: p.before - p.ante - p.blind, bet: p.blind, total: p.ante + p.blind, folded: false, cards: p.cards, last: null }]))
  const all = [...at.values()], size = Math.max(seats, ...h.players.map((p) => p.seat + 1)), left = decisions.slice(), out = []
  let street = 'preflop', done = 0

  const show = (status, note, { decision = null, result = null } = {}) => {
    const next = h.actions[done]
    out.push({ id: h.table, status, text: note, note, held: null, hand: h.hand, revision: out.length, street, board: h.board.slice(0, CARDS[street]), pot: sum(all.map((p) => p.total)), sb: h.sb, bb: h.bb, ante: h.ante, anteType: h.anteType, straddle: h.straddle,
      dealer: h.dealer, actor: next && next.street === street ? next.seat : -1, you: h.you, turn: null, review: null, cash: null, tournament: null, habits: null, decision, actions: h.actions.slice(0, done), result, stats: { hands: 0, decisions: 0, late: 0, refused: 0, retries: 0, p50: null, p95: null },
      seats: Array.from({ length: size }, (_, seat) => { const p = at.get(seat); return p ? { seat, ...p, allIn: !result && !p.folded && p.stack === 0, out: false } : { seat, position: null, stack: 0, bet: 0, total: 0, folded: false, cards: [], last: null, allIn: false, out: true } }) })
  }
  const open = (next) => { street = next; must(h.board.length >= CARDS[street]); for (const p of all) p.bet = 0 }

  show('dealing', 'The cards are dealt, ' + (h.ante ? 'blinds and antes' : 'the blinds') + ' are paid')
  for (const a of h.actions) {
    if (a.street !== street) { must(STREETS.indexOf(a.street) === STREETS.indexOf(street) + 1); open(a.street) }
    const p = at.get(a.seat), pot = sum(all.map((x) => x.total)), canCheck = all.every((x) => x.bet === 0)
    must(p && !p.folded && ['fold', 'check', 'call', 'raise'].includes(a.type) && whole(a.amount) && whole(a.paid) && a.paid <= p.stack && (a.type !== 'raise' || a.amount === p.bet + a.paid))
    p.stack -= a.paid; p.bet += a.paid; p.total += a.paid; p.folded = a.type === 'fold'; p.last = { type: a.type, amount: a.amount }; done++
    const mine = left.findIndex((d) => d.seat === a.seat && d.pot === pot && d.street === a.street && d.type === a.type && d.amount === a.amount), told = { ...a, bb: h.bb, canCheck }
    show('acting', a.seat === h.you ? saidYou(told) : (a.position || 'Seat ' + (a.seat + 1)) + ' ' + said(told), { decision: mine < 0 ? null : shown(left.splice(mine, 1)[0]) })
  }
  // everybody is all-in: the cards that are still missing come street by street
  while (h.board.length > CARDS[street]) { open(STREETS[STREETS.indexOf(street) + 1]); show('dealing', 'The ' + street + ' is dealt') }
  must(sum(all.map((p) => p.total)) === h.pot)
  for (const p of h.players) Object.assign(at.get(p.seat), { stack: p.stack, bet: 0 })
  show('result', h.text, { result: { winners: h.winners, showdown: h.showdown === true, text: h.text } })
  return out
}

module.exports = { frames }
