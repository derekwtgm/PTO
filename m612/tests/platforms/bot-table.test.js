'use strict'
// The bookkeeping alone: does it see the same table as the simulator, and does it refuse what does not add up?
const { test } = require('node:test'), assert = require('node:assert/strict')
const { Table, RNG, policy } = require('../../app/engine/engine.js')
const PM = require('../../app/engine/position-map.js')
const { BotTable } = require('../../app/service/platforms/bot-table.js')
const { capture, wire } = require('../../app/service/decision.js')
const { parse } = require('./helpers.js')

const clone = (x) => JSON.parse(JSON.stringify(x))

/**
 * Plays hands with the engine and shows every step to a BotTable. visit(table, picture, turn, engine) at every turn of
 * ours. look: false = only the pictures at our own turns are shown. shuffle: the players are listed in any order.
 * posting: 'small' or 'big' = before the first action a picture with only this blind is shown.
 */
function play({ seed, hands, seats, numbers = (i) => i, blinds, stack, stated = {}, hero = 0, look = true, shuffle = false, posting = null }, visit, step = () => {}) {
  const rng = new RNG(seed), b = new BotTable('Test'), t = new Table(1, seed, seats, { blinds })
  for (let k = 0; k < hands; k++) {
    t.nextStacks = Array.from({ length: seats }, () => stack(rng))
    t.startHand()
    const me = typeof hero === 'function' ? hero(rng) : hero, done = []
    b.begin({ hand: k + 1, seat: numbers(me), dealer: numbers(t.dealer), sb: t.blinds.sb, bb: t.blinds.bb, ante: t.blinds.ante, ...stated })
    const picture = () => {
      const players = t.players.map((p, i) => ({ seat: numbers(i), stack: p.stack, bet: p.bet, dealtIn: true, folded: p.folded }))
      return { hand: k + 1, table: 7, street: ['preflop', 'flop', 'turn', 'river'].indexOf(t.street), pot: t.pot(), board: t.board.slice(), actor: numbers(t.actor), seat: numbers(me), cards: t.players[me].cards.slice(), players: shuffle ? players.sort(() => rng.next() - 0.5) : players }
    }
    if (posting && t.status === 'playing') {
      // the owner of the other blind still has the chips behind; the turn is with whoever pays next
      const small = seats === 2 ? t.dealer : (t.dealer + 1) % seats, later = posting === 'small' ? (small + 1) % seats : small, s = picture(), p = s.players.find((x) => x.seat === numbers(later))
      s.pot -= p.bet; p.stack += p.bet; p.bet = 0; s.actor = numbers(later); b.observe(s)
    }
    while (t.status === 'playing') {
      const s = picture(), actor = t.actor, l = t.legal(), d = policy(t)
      if (look || actor === me) { b.observe(s); step(b, t, done, me) }
      const paid = d.type === 'call' ? l.callAmount : d.type === 'raise' ? d.amount - t.players[actor].bet : 0, allIn = paid > 0 && paid === t.players[actor].stack
      if (actor === me) {
        const offers = { fold: !l.canCheck, check: l.canCheck, call: l.canCheck ? null : l.callAmount, raise: l.canRaise ? { min: Math.min(l.minRaiseTo, l.maxRaiseTo), max: l.maxRaiseTo } : null }
        const turn = { hand: k + 1, table: 7, pot: t.pot(), board: t.board.slice(), offers }
        visit(b, s, turn, t)
        b.acted(b.question(s, turn), { ...d, paid, allIn }, 40)
      }
      done.push({ street: t.street, seat: actor, type: d.type, amount: d.amount, paid, allIn })
      t.execute(t.request(d.type, d.amount, 0), 0)
    }
    b.finish(t.awards.map((amount, i) => ({ seat: numbers(i), amount })))
  }
  return b
}

test('asks the solver exactly what the simulator would ask, for 2 to 8 players, side pots, antes and other blinds', () => {
  let asked = 0, allIn = 0, side = 0
  for (let seats = 2; seats <= 8; seats++) for (const blinds of [{ sb: 50, bb: 100, ante: 10 }, { sb: 50, bb: 100, ante: 0 }, { sb: 10, bb: 20, ante: 0 }, { sb: 3, bb: 7, ante: 2 }]) {
    const stack = (rng) => rng.next() < 0.5 ? blinds.ante + 1 + Math.floor(rng.next() * 8 * blinds.bb) : blinds.bb * (20 + Math.floor(rng.next() * 100))
    play({ seed: seats * 1000 + blinds.bb + blinds.ante, hands: 90, seats, blinds, stack, hero: (rng) => Math.floor(rng.next() * seats) }, (b, s, turn, t) => {
      const mine = b.question(s, turn), real = capture(t)
      real.legal.minRaiseTo = real.legal.canRaise ? Math.min(real.legal.minRaiseTo, real.legal.maxRaiseTo) : 0
      assert.equal(wire(5, mine), wire(5, real)); assert.deepEqual(mine, real); parse(wire(5, mine))
      asked++
      const live = t.players.filter((p) => !p.folded), capped = live.filter((p) => p.stack === 0)
      if (capped.length) allIn++
      if (capped.some((p) => live.filter((q) => q.total > p.total).length > 1)) side++
    })
  }
  assert.ok(asked > 3000 && allIn > 500 && side > 50, JSON.stringify({ asked, allIn, side }))
})

/** A fixed situation: six players, blinds 10 and 20, we sit in seat 4 and are the first to act. */
function scene() {
  const start = { hand: 'h1', seat: 4, dealer: 1, sb: 10, bb: 20, ante: null }
  const s = { hand: 'h1', table: 't1', street: 0, pot: 30, board: [], actor: 4, seat: 4, cards: [51, 46], players: [1, 2, 3, 4, 5, 6].map((seat) => ({ seat, stack: 2000 - (seat === 2 ? 10 : seat === 3 ? 20 : 0), bet: seat === 2 ? 10 : seat === 3 ? 20 : 0, dealtIn: true, folded: false })) }
  const turn = { hand: 'h1', table: 't1', pot: 30, board: [], offers: { fold: true, check: false, call: 20, raise: { min: 40, max: 2000 } } }
  return { start, s, turn }
}
/** Asks for the question of the scene after change(x). Returns the question, or the code and sentence of the refusal. */
function ask(change = () => {}, b = new BotTable('Test')) {
  const x = scene(); change(x)
  b.begin(x.start); b.observe(x.s)
  if (x.later) for (const p of x.later(clone(x.s))) { b.observe(p); x.s = p }
  try { return b.question(x.s, x.turn) } catch (e) { assert.equal(e.name, 'Refusal', e.stack); return { code: e.code, text: e.message } }
}

test('the fixed situation is understood', () => {
  const c = ask()
  assert.deepEqual(c.rows, [[2000, 0, 0, 0], [1990, 10, 10, 0], [1980, 20, 20, 0], [2000, 0, 0, 0], [2000, 0, 0, 0], [2000, 0, 0, 0], [0, 0, 0, 1], [0, 0, 0, 1]])
  assert.deepEqual([c.seat, c.street, c.currentBet, c.bb, c.pot, c.hero, c.legal], [3, 'preflop', 20, 20, 30, [51, 46], { canCheck: false, callAmount: 20, canRaise: true, minRaiseTo: 40, maxRaiseTo: 2000 }])
})

test('what does not add up is refused with a sentence', () => {
  const cases = {
    'a chip too much in the pot': [(x) => { x.s.pot = x.turn.pot = 31 }, 'missing', /1 chips that nobody put in/],
    'a chip too little in the pot': [(x) => { x.s.pot = x.turn.pot = 29 }, 'contradiction', /more chips in front of them than there are in the pot/],
    'the two messages show another pot': [(x) => { x.turn.pot = 40 }, 'contradiction', /different pot: 30 and 40/],
    'the hand of the turn is another one': [(x) => { x.turn.hand = 'h2' }, 'stale', /beginning was not seen/],
    'the picture is of another hand': [(x) => { x.s.hand = 'h0'; x.turn.hand = 'h1' }, 'stale', /another hand/],
    'the table of the turn is another one': [(x) => { x.turn.table = 't2' }, 'wrong-table', /different tables/],
    'another player has to act': [(x) => { x.s.actor = 5 }, 'wrong-seat', /another player has to act/],
    'the seat is not ours': [(x) => { x.s.seat = 5 }, 'wrong-seat', /seat changed/],
    'we are not in the hand': [(x) => { x.s.players[3].dealtIn = false }, 'wrong-seat', /without us/],
    'we have folded': [(x) => { x.s.players[3].folded = true }, 'contradiction', /folded already/],
    'we have no chips': [(x) => { x.s.players[3].stack = 0 }, 'contradiction', /no chips left/],
    'our cards are the same': [(x) => { x.s.cards = [51, 51] }, 'contradiction', /same card/],
    'cards on the table before the flop': [(x) => { x.s.board = x.turn.board = [1, 2, 3] }, 'contradiction', /number of cards/],
    'the boards differ': [(x) => { x.turn.board = [1, 2, 3] }, 'contradiction', /different cards/],
    'a seat twice': [(x) => { x.s.players[5].seat = 1 }, 'contradiction', /listed twice/],
    'nobody else is left': [(x) => { for (const p of x.s.players) if (p.seat !== 4) p.folded = true }, 'contradiction', /no other player left/],
    'no fold offered': [(x) => { x.turn.offers.fold = false }, 'contradiction', /offered actions/],
    'check offered although there is a bet': [(x) => { x.turn.offers.check = true; x.turn.offers.call = null }, 'contradiction', /offered actions/],
    'check and call offered': [(x) => { x.turn.offers.check = true }, 'contradiction', /offered actions/],
    'nothing to answer the bet': [(x) => { x.turn.offers.call = null }, 'contradiction', /offered actions/],
    'the call costs something else': [(x) => { x.turn.offers.call = 25 }, 'contradiction', /amount to call \(25 chips\)/],
    'the smallest raise is no raise': [(x) => { x.turn.offers.raise.min = 20 }, 'contradiction', /limits for a raise/],
    'the highest raise is more than we have': [(x) => { x.turn.offers.raise.max = 2001 }, 'contradiction', /limits for a raise/],
    'a game with a limit': [(x) => { x.turn.offers.raise.max = 70 }, 'unsupported', /without a limit/],
    'the hand was already going on': [(x) => { x.s.street = 1; x.s.board = x.turn.board = [1, 2, 3] }, 'unsupported', /beginning of this hand was not seen/],
    'an ante that nobody announced': [(x) => { x.s.pot = x.turn.pot = 90 }, 'missing', /did not say how high it is/],
    'one player pays the ante for all': [(x) => { x.start.ante = 20; x.s.pot = x.turn.pot = 50; x.s.players[2].stack -= 20 }, 'unsupported', /one player pays the ante/],
    'antes that do not add up': [(x) => { x.start.ante = 10; x.s.pot = x.turn.pot = 80 }, 'contradiction', /antes do not add up/],
    'blinds that do not fit the bets': [(x) => { x.start.sb = 50; x.start.bb = 100 }, 'contradiction', /said to be 50 and 100 chips, but the players put in 10 and 20/],
    'too many chips for the solver': [(x) => { x.s.players[5].stack = 7990001 }, 'unsupported', /more chips at this table/],
    'no picture yet': [(x) => { x.start.hand = x.turn.hand = 'h1'; x.s.pot = null }, 'missing', /did not show the beginning of this hand/],
    'a seat twice in a later picture': [(x) => { x.later = (p) => { p.players[5].seat = 1; return [p] } }, 'contradiction', /listed twice/],
    'nine players': [(x) => { x.s.players.push(...[7, 8, 9].map((seat) => ({ seat, stack: 2000, bet: 0, dealtIn: true, folded: false }))) }, 'unsupported', /has 9 players/],
    'no blinds and no way to know them': [(x) => { x.start.sb = x.start.bb = x.start.dealer = null; x.s.players[1].bet = 0; x.s.players[1].stack = 2000; x.s.pot = x.turn.pot = 20 }, 'missing', /how high the blinds are/],
    'nobody says which seat is ours': [(x) => { x.start.seat = x.s.seat = null }, 'missing', /which seat is ours/],
    'chips disappear': [(x) => { x.later = (p) => { p.players[4].stack -= 100; return [p] } }, 'contradiction', /do not add up/],
    'a new player in the middle of the hand': [(x) => { x.later = (p) => { p.players.push({ seat: 7, stack: 2000, bet: 0, dealtIn: true, folded: false }); return [p] } }, 'contradiction', /not there at its beginning/],
    'a folded player comes back': [(x) => { x.later = (p) => { const q = clone(p); p.players[4].folded = true; return [p, q] } }, 'contradiction', /back in the hand/],
    'the pot is shown without the bets': [(x) => { x.s.pot = x.turn.pot = 0 }, 'contradiction', /more chips in front of them than there are in the pot/],
    'our cards change': [(x) => { x.later = (p) => { p.cards = [51, 45]; return [p] } }, 'contradiction', /own cards changed/],
    'a player gets chips in the middle of the hand': [(x) => { x.later = (p) => { p.players[4].stack += 500; return [p] } }, 'contradiction', /fewer chips in the pot than before/],
    'the pictures move to another table': [(x) => { x.later = (p) => { p.table = 't2'; return [p] }; x.turn.table = 't2' }, 'wrong-table', /different tables/],
  }
  for (const [name, [change, code, words]] of Object.entries(cases)) { const r = ask(change); assert.equal(r.code, code, name + ': ' + JSON.stringify(r)); assert.match(r.text, words, name) }
})

test('a wrongly booked action is noticed in the next picture, and nothing else is taken for one', () => {
  const after = (change, act = { type: 'raise', amount: 60, paid: 60, allIn: false }) => {
    const b = new BotTable('Test'), { start, s, turn } = scene(), at = (p, seat) => p.players.find((x) => x.seat === seat)
    b.begin(start); b.observe(s); b.acted(b.question(s, turn), act, 30)
    const next = clone(s); next.actor = 5; change(next, (seat, stack, bet, folded = false) => Object.assign(at(next, seat), { stack, bet, folded }))
    try { b.observe(next); return null } catch (e) { return e.message }
  }
  const says = (chips, ours = 60) => 'The table shows ' + chips + ' chips from us in this hand, but this program put in ' + ours + '.'
  assert.equal(after((p, set) => { set(4, 1940, 60); p.pot = 90 }), null)
  assert.equal(after((p, set) => { set(4, 1920, 80); p.pot = 110 }), says(80)); assert.equal(after((p, set) => { set(4, 1980, 20); p.pot = 50 }), says(20))
  assert.equal(after((p, set) => { set(4, 0, 2000); p.pot = 2030 }), says(2000)); assert.equal(after(() => {}), says(0))
  assert.equal(after((p, set) => { set(4, 1980, 20, true); p.pot = 50 }, { type: 'fold', amount: 0, paid: 0, allIn: false }), says(20, 0)); assert.equal(after((p, set) => { set(4, 2000, 0, true) }, { type: 'fold', amount: 0, paid: 0, allIn: false }), null)
  // no news yet: the picture from before the action, once more
  assert.equal(after((p) => { p.actor = 4 }), null)
  // the hand is over before anybody says so: the pot is paid out, or our chips that nobody called come back
  assert.equal(after((p, set) => { set(4, 2030, 0); for (const seat of [1, 2, 3, 5, 6]) p.players[seat - 1].folded = true; p.players[1].bet = p.players[2].bet = 0; p.pot = 0 }), null)
  assert.equal(after((p, set) => { set(4, 1980, 20); for (const seat of [1, 2, 5, 6]) p.players[seat - 1].folded = true; p.pot = 50; p.players[2].stack = 0; p.players[2].bet = 20 }), null)
  // a picture in which the chips do not add up proves nothing about our action; the next question refuses it
  assert.equal(after((p, set) => { set(4, 1920, 80); p.pot = 90 }), null)
})

test('one turn, one question: after a fold never again, and in the same betting round only after a raise', () => {
  const again = (act, change, offers) => {
    const b = new BotTable('Test'), { start, s, turn } = scene(); b.begin(start); b.observe(s); b.acted(b.question(s, turn), act, 30)
    const next = clone(s), t = { ...turn, offers: { ...turn.offers, ...offers } }; change(next, (seat, stack, bet) => Object.assign(next.players[seat - 1], { stack, bet })); t.pot = next.pot
    b.observe(next); const { due } = b
    try { b.question(next, t); return [due !== null, 'asked'] } catch (e) { return [due !== null, e.message] }
  }
  const raise = { type: 'raise', amount: 60, paid: 60, allIn: false }, only = 'Test asked us again in the same betting round, although nobody has raised since our last action.'
  assert.deepEqual(again({ type: 'fold', amount: 0, paid: 0, allIn: false }, () => {}), [false, 'Test asked us for another action after we had folded.'])
  assert.deepEqual(again(raise, (p, set) => { set(4, 1940, 60); p.pot = 90 }, { check: true, call: null }), [false, only])
  assert.deepEqual(again(raise, (p, set) => { set(4, 1940, 60); set(5, 1940, 60); p.pot = 150 }, { check: true, call: null }), [false, only])
  assert.deepEqual(again(raise, (p, set) => { set(4, 1940, 60); set(5, 1880, 120); p.pot = 210 }, { call: 60, raise: { min: 180, max: 2000 } }), [true, 'asked'])
  // somebody goes all-in for less than a full raise: we may only call or fold, and that is a question
  assert.deepEqual(again(raise, (p, set) => { set(4, 1940, 60); Object.assign(p.players[4], { stack: 1920, bet: 80 }); p.pot = 170 }, { call: 20, raise: null }), [true, 'asked'])
  assert.deepEqual(again({ type: 'call', amount: 0, paid: 20, allIn: false }, () => {}), [false, 'The table shows 0 chips from us in this hand, but this program put in 20.'])
})

test('who is all-in cannot fold any more', () => {
  const all = (change) => ask((x) => {
    x.s.players[4].stack = 500
    x.later = (p) => { const q = clone(p); p.actor = 5; const r = clone(q); Object.assign(r.players[4], { stack: 0, bet: 500 }); r.pot = 530; const z = clone(r); z.actor = 4; change(z.players); z.pot = 530; x.turn = { ...x.turn, pot: 530, offers: { fold: true, check: false, call: 500, raise: { min: 980, max: 2000 } } }; return [p, r, z] }
  })
  assert.equal(all(() => {}).pot, 530)
  for (const change of [(p) => { p[4].folded = true }, (p) => { p[4].dealtIn = false }, (p) => { p.splice(4, 1) }]) assert.deepEqual(all(change), { code: 'contradiction', text: 'A player who is all-in is shown as out of the hand.' })
})

test('a raise that is not offered is only believed when the rules can explain it', () => {
  const none = (change = () => {}) => ask((x) => { x.turn.offers.raise = null; change(x, x.s.players) })
  assert.deepEqual(none(), { code: 'unsupported', text: 'Test offers no raise, although one is allowed here.' })
  assert.equal(none((x) => { x.turn.offers.other = ['bet', 'all_in'] }).text, 'Test offers no raise, although one is allowed here. It offers something that this program does not know: "bet", "all_in".')
  // not enough chips for a full raise, on our side or with everybody else
  for (const change of [(x, p) => { p[3].stack = 39 }, (x, p) => { for (const seat of [0, 1, 2, 4, 5]) p[seat].stack = Math.min(p[seat].stack, 39 - p[seat].bet) }]) assert.equal(none(change).legal.canRaise, false)
  assert.equal(none((x, p) => { p[3].stack = 40 }).code, 'unsupported')
})

test('seat numbers against the direction of play: the same question, but no names for the positions', () => {
  const b = new BotTable('Test'), { start, s, turn } = scene(), other = clone(s); other.players = other.players.map((p) => ({ ...p, seat: 7 - p.seat })); other.seat = other.actor = 3
  b.begin({ ...start, seat: 3, dealer: 6 }); b.observe(other); const c = b.question(other, turn)
  assert.deepEqual(c.rows[2], [2000, 0, 0, 0]); assert.deepEqual(b.view().seats.map((x) => x.position), [null, null, null, null, null, null]); assert.deepEqual(b.turnOf, { name: 'Seat 3', mine: true })
  // it stays like that at this table, also in a hand that says nothing about the order
  b.finish(null); b.begin({ ...start, hand: 'h2', seat: 3, dealer: 6 }); const later = clone(other); Object.assign(later.players[0], { stack: 1980, bet: 20 }); Object.assign(later, { hand: 'h2', pot: 50 }); b.observe(later)
  assert.ok(b.view().seats.every((x) => x.position === null))
  const good = new BotTable('Test'); good.begin(start); good.observe(s); assert.deepEqual(good.view().seats.map((x) => x.position), ['BTN', 'SB', 'BB', 'UTG', 'HJ', 'CO'])
})

test('cards on the table may only be added', () => {
  const b = new BotTable('Test'), { start, s } = scene()
  b.begin(start); b.observe(s)
  const flop = clone(s); Object.assign(flop, { street: 1, board: [0, 5, 10] })
  b.observe(flop); b.observe({ ...flop, street: 2, board: [0, 5, 11, 20] })
  assert.throws(() => b.question({ ...flop, street: 2, board: [0, 5, 11, 20] }, { hand: 'h1', table: 't1', pot: 30, board: [0, 5, 11, 20], offers: {} }), /cards on the table changed/)
})

test('our own chips must arrive exactly', () => {
  for (const [difference, words] of [[0, null], [-1, /do not add up|shows 39 chips from us/], [1, /do not add up|shows 41 chips from us/]]) {
    const b = new BotTable('Test'), { start, s, turn } = scene()
    b.begin(start); b.observe(s)
    const c = b.question(s, turn)
    b.acted(c, { type: 'raise', amount: 40, paid: 40, allIn: false }, 30)
    // seat 5 raises to 100, everybody else folds, it is our turn again
    const next = clone(s), at = (seat) => next.players.find((p) => p.seat === seat)
    Object.assign(at(4), { stack: 1960 - difference, bet: 40 + difference }); Object.assign(at(5), { stack: 1900, bet: 100 }); for (const seat of [1, 2, 3, 6]) at(seat).folded = true
    next.pot = 170 + difference
    const ask = () => { b.observe(next); return b.question(next, { hand: 'h1', table: 't1', pot: 170 + difference, board: [], offers: { fold: true, check: false, call: 60 - difference, raise: { min: 160, max: 2000 } } }) }
    if (words) assert.throws(ask, words); else assert.deepEqual(ask().rows[3], [1960, 40, 40, 0])
  }
})

test('nobody takes chips back out of the pot, and 8,000,000 chips at a table are just possible', () => {
  const b = new BotTable('Test'), { start, s, turn } = scene()
  b.begin(start); b.observe(s); b.acted(b.question(s, turn), { type: 'call', amount: 0, paid: 20, allIn: false }, 30)
  const next = clone(s), at = (seat) => next.players.find((p) => p.seat === seat)
  Object.assign(at(4), { stack: 1980, bet: 20 }); Object.assign(at(5), { stack: 1900, bet: 100 }); Object.assign(at(3), { stack: 1985, bet: 15 }); next.pot = 145; b.observe(next)
  assert.throws(() => b.question(next, { hand: 'h1', table: 't1', pot: 145, board: [], offers: { fold: true, check: false, call: 80, raise: { min: 180, max: 2000 } } }), /fewer chips in the pot than before/)
  assert.equal(ask((x) => { x.s.players[5].stack = 7990000 }).seat, 3)
})

test('a turn that comes again although we have acted is refused', () => {
  const b = new BotTable('Test'), { start, s, turn } = scene()
  b.begin(start); b.observe(s); b.acted(b.question(s, turn), { type: 'call', amount: 0, paid: 20, allIn: false }, 30)
  assert.throws(() => b.question(s, turn), /shows 0 chips from us in this hand, but this program put in 20/)
})

test('the dashboard shows after every step exactly what is on the table and who did what', () => {
  let steps = 0
  for (const [seats, blinds] of [[2, { sb: 50, bb: 100, ante: 0 }], [3, { sb: 10, bb: 20, ante: 0 }], [6, { sb: 50, bb: 100, ante: 10 }], [8, { sb: 50, bb: 100, ante: 0 }]]) {
    const stack = (rng) => rng.next() < 0.4 ? 1 + blinds.ante + Math.floor(rng.next() * 10 * blinds.bb) : 100 * blinds.bb
    play({ seed: seats * 31, hands: 60, seats, blinds, stack, hero: (rng) => Math.floor(rng.next() * seats), shuffle: true }, () => {}, (b, t, done, me) => {
      const v = b.view(), names = PM.assign(t.players.map(() => ({ status: 'active' })), t.dealer).positionOf
      assert.deepEqual([v.street, v.pot, v.board, v.actor, v.dealer, v.sb, v.bb, v.ante, v.result], [t.street, t.pot(), t.board, t.actor, t.dealer, blinds.sb, blinds.bb, blinds.ante, null])
      assert.deepEqual(v.seats.map(({ last, ...x }) => x), t.players.map((p, i) => ({ seat: i, position: names[i], stack: p.stack, bet: p.bet, total: p.total, folded: p.folded, allIn: !p.folded && p.stack === 0, out: false, cards: i === me ? p.cards : [] })))
      assert.deepEqual(v.actions.map(({ position, ms, ...x }) => x), done); assert.ok(v.actions.every((x) => x.position === names[x.seat] && x.ms === (x.seat === me ? 40 : null)))
      for (const x of v.seats) { const last = done.filter((d) => d.seat === x.seat).pop(); assert.deepEqual(x.last, last ? { type: last.type, amount: last.amount } : null) }
      assert.deepEqual(b.turnOf, { name: names[t.actor], mine: t.actor === me }); steps++
    })
  }
  assert.ok(steps > 1000, steps + ' steps')
})

test('blinds that are shown one after the other are no actions of the players', () => {
  let hands = 0, short = 0, first = 0
  for (let seats = 2; seats <= 8; seats++) for (const posting of ['small', 'big']) for (const [stated, numbers] of [[{}, (i) => i], [{ dealer: null }, (i) => i]]) {
    // Without a dealer nobody can tell a short blind from a call, so there everybody has enough chips.
    const stack = (rng) => stated.dealer !== null && rng.next() < 0.3 ? 1 + Math.floor(rng.next() * 25) : 200 + Math.floor(rng.next() * 3000)
    if (stated.dealer === null && posting === 'big') continue                  // and the small blind after the big one could be a call for less
    play({ seed: 40 + seats, hands: 80, seats, numbers, blinds: { sb: 10, bb: 20, ante: 0 }, stack, stated, posting, hero: (rng) => Math.floor(rng.next() * seats) }, () => {}, (b, t, done) => {
      const got = b.view().actions.map((a) => [a.seat, a.type, a.amount, a.paid]); assert.deepEqual(got, done.map((a) => [a.seat, a.type, a.amount, a.paid]), JSON.stringify({ seats, posting, stated }))
      assert.deepEqual(b.view().seats.map((p) => p.total), t.players.map((p) => p.total)); if (!done.length) { hands++; if (t.players.some((p) => p.stack === 0)) short++ } else if (done.length === 1 && done[0].paid) first++
    })
  }
  assert.ok(hands > 1000 && short > 100 && first > 200, JSON.stringify({ hands, short, first }))
})

test('a platform that only shows the table when it is our turn is enough', () => {
  let n = 0
  play({ seed: 12, hands: 200, seats: 6, blinds: { sb: 50, bb: 100, ante: 10 }, stack: (rng) => 211 + Math.floor(rng.next() * 9000), hero: (rng) => Math.floor(rng.next() * 6), look: false, shuffle: true }, (b, s, turn, t) => {
    const real = capture(t); real.legal.minRaiseTo = real.legal.canRaise ? Math.min(real.legal.minRaiseTo, real.legal.maxRaiseTo) : 0
    assert.deepEqual(b.question(s, turn), real); n++
  })
  assert.ok(n > 200)
})

test('seats: gaps stay empty, everybody keeps the place from hand to hand, more than eight numbers are closed up', () => {
  const show = (b, hand, list, out = []) => {
    b.begin({ hand, seat: list[0], sb: 10, bb: 20 })
    b.observe({ hand, table: 1, street: 0, pot: 30, board: [], actor: list[0], seat: list[0], cards: [1, 2], players: [...list, ...out].map((seat, i) => ({ seat, stack: out.includes(seat) ? 700 : 1000, bet: i === 1 ? 10 : i === 2 ? 20 : 0, dealtIn: !out.includes(seat), folded: false })) })
    return b.view().seats.map((x) => x.out ? (x.stack ? 'out' : '-') : 'in').join(' ')
  }
  const b = new BotTable('Test')
  assert.equal(show(b, 1, [2, 4, 5]), 'in - in in')
  assert.equal(show(b, 2, [2, 4, 5, 7]), 'in - in in - in'); assert.equal(show(b, 3, [4, 5, 7]), '- - in in - in')      // seat 2 has left, the others do not move
  assert.equal(show(b, 4, [4, 5, 7], [2, 9]), 'out - in in - in - out'); assert.equal(show(b, 5, [3, 4, 5]), '- in in in - - - -')
  assert.equal(show(b, 6, [10, 11, 13]), 'in in - in'); assert.equal(show(b, 7, [10, 20, 30, 40]), 'in in in in')      // too far apart: only the order counts
  const mixed = new BotTable('Test'); mixed.begin({ hand: 1, seat: 40, sb: 10, bb: 20 })
  mixed.observe({ hand: 1, table: 1, street: 0, pot: 30, board: [], actor: 40, seat: 40, cards: [1, 2], players: [[30, 5], [10, 7], [40, 6], [20, 8]].map(([seat, stack]) => ({ seat, stack, bet: seat === 10 ? 10 : seat === 20 ? 20 : 0, dealtIn: true, folded: false })) })
  assert.deepEqual(mixed.view().seats.map((x) => [x.stack, x.bet]), [[7, 10], [8, 20], [5, 0], [6, 0]])
  const gap = new BotTable('Test'); show(gap, 1, [2, 4, 5]); assert.deepEqual(gap.view().seats[1], { seat: 1, position: null, stack: 0, bet: 0, total: 0, folded: false, allIn: false, out: true, cards: [], last: null })
  assert.equal(show(new BotTable('Test'), 1, [10, 20, 30, 40, 50], [60, 70, 80]), 'in in in in in out out out'); assert.equal(show(new BotTable('Test'), 1, [10, 20, 30, 40, 50], [60, 70, 80, 90]), 'in in in in in')
})

test('the first picture: too early, damaged, or after somebody has acted', () => {
  // before the blinds are posted: the next picture counts, and the blinds are not shown as somebody's action
  const { start, s, turn } = scene(), before = clone(s)
  for (const p of before.players) Object.assign(p, { stack: 2000, bet: 0 }); before.pot = 0; before.actor = null
  for (const blinds of [{ sb: null, bb: null }, {}]) {
    const early = new BotTable('Test')
    early.begin({ ...start, ...blinds }); early.observe(before); assert.equal(early.view(), null); early.observe(s)
    assert.deepEqual([early.question(s, turn).rows[1], early.view().actions, early.view().sb, early.view().bb], [[1990, 10, 10, 0], [], 10, 20])
  }
  // damaged, but the next one is right
  const twice = new BotTable('Test'), damaged = clone(s); damaged.players[5].seat = 1; damaged.players[5].stack = 5
  twice.begin(start); twice.observe(damaged); twice.observe(s); assert.equal(twice.question(s, turn).rows.filter((r) => !r[3]).length, 6)
  // damaged, and no right one before the flop: the first reason is the one to tell
  const never = new BotTable('Test'), more = clone(s), flop = { ...clone(s), street: 1, board: [0, 5, 10] }; more.pot = 47
  never.begin(start); never.observe(more); never.observe(flop)
  assert.throws(() => never.question(flop, { ...turn, board: [0, 5, 10] }), /17 chips that nobody put in/)
  // not stated, and the first picture comes after actions: two bets that look like blinds are not taken for blinds
  const unknown = { sb: null, bb: null }, bets = (list, folded = []) => (x) => { Object.assign(x.start, unknown); x.s.players.forEach((p) => { const bet = list[p.seat] || 0; Object.assign(p, { stack: 2000 - bet, bet, folded: folded.includes(p.seat) }) }); x.s.pot = x.turn.pot = Object.values(list).reduce((a, y) => a + y, 0) }
  for (const change of [bets({ 2: 20, 3: 60 }, [1, 5, 6]), bets({ 2: 10, 3: 20, 6: 20 }), bets({ 2: 20, 3: 20 }), bets({ 3: 20 }), bets({ 2: 10, 4: 20 }), bets({ 3: 10, 4: 20 })]) assert.deepEqual(ask(change).code, 'missing', JSON.stringify(ask(change)))
  // the small blind had less than it costs: nobody knows how high it is, unless it was seen in an earlier hand
  const short = (x) => { Object.assign(x.start, unknown); Object.assign(x.s.players[1], { stack: 0, bet: 4 }); x.s.pot = x.turn.pot = 24 }
  assert.match(ask(short).text, /how high the blinds are/)
  const known = new BotTable('Test'); known.begin(start); known.observe(s); assert.equal(ask(short, known).bb, 20); assert.equal(known.view().sb, 10)
  // the dealer is not stated: the blinds tell who it is, also when the big blind is short
  const dealer = new BotTable('Test'), x = scene(); x.start.dealer = null; dealer.begin(x.start); dealer.observe(x.s); assert.deepEqual([dealer.view().dealer, dealer.turnOf.name], [0, 'UTG'])
  const y = scene(), low = new BotTable('Test'); y.start.dealer = null; Object.assign(y.s.players[2], { stack: 0, bet: 6 }); y.s.pot = 16; low.begin(y.start); low.observe(y.s); assert.deepEqual([low.view().dealer, low.turnOf.name], [0, 'UTG'])
  const z = scene(), nobody = new BotTable('Test'); z.start.dealer = null; Object.assign(z.s.players[4], { stack: 1900, bet: 100 }); z.s.pot = 130; nobody.begin(z.start); nobody.observe(z.s); assert.deepEqual([nobody.view().dealer, nobody.turnOf.name, nobody.view().seats[3].position], [-1, 'Seat 4', null])
})

test('both blinds may be equally high; stated blinds must fit what was put in', () => {
  const both = (sb, bb, small, big) => (x) => { Object.assign(x.start, { sb, bb }); Object.assign(x.s.players[1], { stack: 2000 - small, bet: small }); Object.assign(x.s.players[2], { stack: 2000 - big, bet: big }); x.s.pot = x.turn.pot = small + big }
  assert.equal(ask(both(20, 20, 20, 20)).bb, 20)
  for (const [sb, bb] of [[5, 20], [10, 40], [10, 30]]) assert.match(ask(both(sb, bb, 10, 20)).text, new RegExp('said to be ' + sb + ' and ' + bb), sb + '/' + bb)
})

test('a late picture with fewer cards does not take cards from the table, and players without chips data keep theirs', () => {
  const b = new BotTable('Test'), { start, s } = scene(), flop = clone(s), turn = { hand: 'h1', table: 't1', pot: 80, offers: { fold: false, check: true, call: null, raise: { min: 20, max: 1980 } } }
  b.begin(start); b.observe(s)
  for (const p of flop.players) Object.assign(p, { stack: [2, 3, 4, 5].includes(p.seat) ? 1980 : 2000, bet: 0, folded: [1, 6].includes(p.seat) })
  Object.assign(flop, { street: 1, board: [0, 5, 10], pot: 80 })
  b.observe(flop); b.observe({ ...flop, street: 0, board: [] }); assert.deepEqual(b.view().board, [0, 5, 10])
  b.observe(flop); assert.equal(b.question(flop, { ...turn, board: [0, 5, 10] }).pot, 80)
  const bare = clone(flop); bare.players[4] = { seat: 5, dealtIn: false, stack: null, bet: null, folded: false }; bare.players.splice(5, 1)      // seat 5 folds, seat 6 leaves
  b.observe(bare)
  assert.deepEqual(b.view().seats.slice(4).map((x) => [x.stack, x.total, x.folded]), [[1980, 20, true], [0, 0, true]])
  assert.deepEqual(b.question(bare, { ...turn, board: [0, 5, 10] }).rows.slice(1, 6), [[1980, 0, 20, 0], [1980, 0, 20, 0], [1980, 0, 20, 0], [0, 0, 20, 1], [0, 0, 0, 1]])
  // after the end the pictures show the winnings, and the result stays
  b.finish([{ seat: 4, amount: 80 }]); const after = clone(bare); after.players[3].stack = 2060; after.pot = 0; b.observe(after)
  assert.deepEqual([b.view().seats[3].stack, b.view().seats[3].total, b.view().result.text], [2060, 0, 'UTG wins 4.0 BB'])
})

test('seat numbers of any kind become places in the same order', () => {
  for (const numbers of [(i) => i, (i) => i + 1, (i) => i * 3 + 2, (i) => 990 - 100 + i * 7]) {
    let n = 0
    play({ seed: 77, hands: 40, seats: 5, numbers, blinds: { sb: 50, bb: 100, ante: 0 }, stack: () => 5000, hero: 2 }, (b, s, turn, t) => {
      const live = (c) => c.rows.filter((r) => r.join() !== '0,0,0,1'), mine = b.question(s, turn), real = capture(t)
      assert.deepEqual(live(mine), live(real)); assert.deepEqual(mine.rows[mine.seat], real.rows[real.seat]); n++
    })
    assert.ok(n > 40)
  }
})

test('an ante is found for every player, also for one who is all-in with a part of it', () => {
  const x = scene(); x.start.ante = 5; x.s.pot = x.turn.pot = 30 + 5 * 5 + 3
  Object.assign(x.s.players[5], { stack: 0, bet: 0 }); for (const p of x.s.players.slice(0, 5)) p.stack -= 5
  x.turn.offers.raise.max = 1995
  const b = new BotTable('Test'); b.begin(x.start); b.observe(x.s)
  assert.deepEqual(b.question(x.s, x.turn).rows.slice(0, 6).map((r) => r[2]), [5, 15, 25, 5, 5, 3])
  // he may have had anything from one chip to the whole ante, but not nothing and not more
  const part = (paid) => ask((x) => { x.start.ante = 5; x.s.pot = x.turn.pot = 30 + 5 * 5 + paid; x.s.players.forEach((p, i) => { p.stack = i === 5 ? 0 : p.stack - 5 }); x.turn.offers.raise.max = 1995 })
  for (const paid of [1, 5]) assert.equal(part(paid).rows[5][2], paid)
  for (const paid of [0, 6]) assert.match(part(paid).text, new RegExp('antes do not add up: the pot has ' + (25 + paid) + ' chips that nobody put in, with 6 players and an ante of 5'))
  // two such players: nobody knows who paid how much
  const y = scene(); y.start.ante = 5; y.s.pot = y.turn.pot = 30 + 5 * 4 + 6
  for (const i of [0, 5]) Object.assign(y.s.players[i], { stack: 0, bet: 0 }); for (const p of y.s.players.slice(1, 5)) p.stack -= 5
  y.turn.offers.raise.max = 1995
  const c = new BotTable('Test'); c.begin(y.start); c.observe(y.s)
  assert.throws(() => c.question(y.s, y.turn), /Several players are all-in with a part of the ante/)
})

test('blinds: a short big blind still costs the full amount, and the blinds are remembered when they are not stated', () => {
  const b = new BotTable('Test'), one = scene()
  Object.assign(one.start, { sb: null, bb: null }); b.begin(one.start); b.observe(one.s); assert.equal(b.question(one.s, one.turn).bb, 20)
  const two = scene(); Object.assign(two.start, { hand: 'h2', sb: null, bb: null }); two.s.hand = two.turn.hand = 'h2'
  Object.assign(two.s.players[2], { stack: 0, bet: 8 }); two.s.pot = two.turn.pot = 18
  b.begin(two.start); b.observe(two.s)
  const c = b.question(two.s, two.turn)
  assert.deepEqual([c.currentBet, c.bb, c.legal.callAmount], [20, 20, 20])
  // a platform that lets us call only the short blind is understood too
  const three = scene(); three.s.players[2] = { ...three.s.players[2], stack: 0, bet: 12 }; three.s.pot = three.turn.pot = 22; three.turn.offers = { fold: true, check: false, call: 12, raise: { min: 32, max: 2000 } }
  const d = new BotTable('Test'); d.begin(three.start); d.observe(three.s); assert.deepEqual([d.question(three.s, three.turn).currentBet, d.question(three.s, three.turn).legal.callAmount], [12, 12])
})

test('raises: nobody can be raised who is all-in, and the limit may be what the richest opponent can answer', () => {
  const against = (list, offers, more = () => {}) => ask((x) => { x.s.players.forEach((p, i) => Object.assign(p, list[i] || { folded: true })); more(x); x.s.pot = x.turn.pot = x.s.players.reduce((n, p) => n + p.bet, 0); x.turn.offers = { fold: true, check: false, call: null, raise: null, ...offers } })
  // seat 6 is all-in with 500, the others have folded: a raise is offered although nobody can answer it
  const alone = against([null, null, null, {}, null, { stack: 0, bet: 500 }], { call: 500, raise: { min: 1000, max: 2000 } })
  assert.deepEqual([alone.legal.canRaise, parse(wire(1, alone)).minimum, alone.legal.callAmount], [false, 0, 500])
  // seat 6 has bet 100 and has 700 left, seat 5 has 300: more than 800 in total cannot be answered by anybody
  const list = [null, null, null, {}, { stack: 300 }, { stack: 700, bet: 100 }]
  assert.equal(against(list, { call: 100, raise: { min: 200, max: 800 } }).legal.maxRaiseTo, 800); assert.equal(against(list, { call: 100, raise: { min: 200, max: 2000 } }).legal.maxRaiseTo, 2000)
  for (const max of [300, 600, 700, 900, 1900]) assert.match(against(list, { call: 100, raise: { min: 200, max } }).text, new RegExp('The highest raise at this table \\(' + max + ' chips\\) does not fit a game without a limit'))
  // a call that costs nothing is not a call
  assert.match(ask((x) => { x.later = (p) => { Object.assign(p, { street: 1, board: [0, 5, 10] }); for (const q of p.players) q.bet = 0; return [p] }; x.turn.board = [0, 5, 10]; x.turn.offers = { fold: true, check: false, call: 0, raise: null } }).text, /amount to call \(0 chips\)/)
})

test('not enough chips for a full raise: no raise instead of a refusal', () => {
  const c = ask((x) => { x.s.players[3].stack = 30; x.turn.offers.raise = { min: 40, max: 30 } })
  assert.equal(c.legal.canRaise, false); assert.equal(parse(wire(1, c)).minimum, 0)
})

test('the dashboard sees everything of the table', () => {
  const b = new BotTable('Test'), { start, s, turn } = scene()
  assert.equal(b.view(), null)
  s.players[4].dealtIn = false      // seat 5 sits out
  b.begin(start); b.observe(s)
  const v = b.view()
  assert.deepEqual(v.seats.map((p) => p.position), ['BTN', 'SB', 'BB', 'UTG', null, 'CO'])
  assert.deepEqual([v.seats[4].out, v.seats[4].stack, v.seats[3].cards, v.seats[1].cards, v.dealer, v.actor, v.street, v.pot, v.hand, v.sb, v.bb, v.ante], [true, 2000, [51, 46], [], 0, 3, 'preflop', 30, 1, 10, 20, 0])
  assert.deepEqual(b.turnOf, { name: 'UTG', mine: true })
  b.acted(b.question(s, turn), { type: 'raise', amount: 60, paid: 60, allIn: false }, 41)
  const next = clone(s), at = (seat) => next.players.find((p) => p.seat === seat)
  Object.assign(at(4), { stack: 1940, bet: 60 }); at(6).folded = true; Object.assign(at(1), { stack: 1940, bet: 60 }); next.pot = 150; next.actor = 2
  b.observe(next)
  assert.deepEqual(b.view().actions, [{ street: 'preflop', seat: 3, position: 'UTG', type: 'raise', amount: 60, paid: 60, allIn: false, ms: 41 }, { street: 'preflop', seat: 5, position: 'CO', type: 'fold', amount: 0, paid: 0, allIn: false, ms: null }, { street: 'preflop', seat: 0, position: 'BTN', type: 'call', amount: 0, paid: 60, allIn: false, ms: null }])
  assert.deepEqual(b.view().seats[0].last, { type: 'call', amount: 0 }); assert.deepEqual(b.turnOf, { name: 'SB', mine: false })
  b.finish([{ seat: 1, amount: 0 }, { seat: 4, amount: 150 }, { seat: 99, amount: 5 }])
  assert.deepEqual(b.view().result, { text: 'UTG wins 7.5 BB', showdown: false, winners: [{ seat: 3, position: 'UTG', amount: 150 }] }); assert.equal(b.view().actor, -1); assert.equal(b.turnOf, null)
})

test('pictures with holes never throw, whatever is missing', () => {
  const rng = new RNG(5), holes = (x) => { const y = clone(x); for (const k of Object.keys(y)) if (rng.next() < 0.3) y[k] = null; if (y.players && rng.next() < 0.5) y.players = y.players.filter(() => rng.next() < 0.7); return y }
  for (let i = 0; i < 3000; i++) {
    const { start, s, turn } = scene(), b = new BotTable('Test')
    if (rng.next() < 0.9) b.begin(rng.next() < 0.5 ? { hand: 'h1' } : start)
    for (let k = 0; k < 4; k++) { b.observe(holes(s)); b.view(); b.turnOf }
    if (rng.next() < 0.3) b.finish(rng.next() < 0.5 ? null : [{ seat: 1, amount: 3 }])
    b.observe(s); b.view()
    try { b.question(s, turn) } catch (e) { assert.equal(e.name, 'Refusal', e.stack) }
  }
})
