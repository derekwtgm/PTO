'use strict'
// Cash games (SPEC.md 4.7): buying in again, the rake, the straddle and the accounts, compared with a cash book kept here.
const test = require('node:test'), assert = require('node:assert/strict')
const { choose, game, Luck, anything, proofs, session, until, table, actions, MAX } = require('./helpers.js')
const sum = (list) => list.reduce((a, b) => a + b, 0)

/** Plays one hand to its end. how: what the player to act does; without it anything that is allowed. */
let id = 0
function hand(g, luck, how = (t) => anything(t, luck, 1)) { g.deal(); while (g.playing) { const a = how(g.t), k = g.issue(++id, 0); if (k.by === 'you') g.play(k, a.type, a.amount || 0, 1); else g.commit(k, { reply: choose(k, a.type, a.amount || 0) }, 1) } return g.record() }

/** The chips that somebody answered, and so can be raked: everything but what the highest bettor gets back. */
function contested(h) {
  const total = new Map(h.players.map((p) => [p.seat, p.ante + p.blind])), out = new Set(h.actions.filter((a) => a.type === 'fold').map((a) => a.seat)); for (const a of h.actions) total.set(a.seat, total.get(a.seat) + a.paid)
  const [[top, most], [, next]] = [...total].sort((a, b) => b[1] - a[1]); return h.pot - (out.has(top) ? 0 : most - next)
}

const KINDS = [
  { seats: 6, stackBB: 10, rake: 5, rakeCap: 1 }, { seats: 2, stackBB: 5, rake: 10 }, { seats: 3, stackBB: 20, straddle: true, rake: 0.5, rakeCap: 0.01 }, { seats: 4, stackBB: 8, straddle: true, ante: 'none' }, { seats: 8, stackBB: 12, straddle: true, rake: 2.5, rakeCap: 3, you: true },
  { seats: 5, stacks: [5, 10.5, 20, 40, 7.77], refill: 'always', rake: 5, rakeCap: 0.5, straddle: true }, { seats: 7, stacks: [5, 6, 7, 8, 9, 10, 11], refill: 'always', rake: 3, rakeCap: 100, you: true },
]
for (const config of KINDS) test('the cash book agrees: ' + JSON.stringify(config), () => {
  const g = game({ mode: 'cash', ...config }, { seed: config.seats }), luck = new Luck(config.seats * 7), own = config.stacks ? config.stacks.map((x) => Math.round(x * 100)) : new Array(config.seats).fill(config.stackBB * 100)
  const has = own.slice(), paidIn = own.slice(); let taken = 0; const met = { broke: 0, filled: 0, raked: 0, capped: 0, early: 0, straddles: 0, short: 0 }, tight = (t) => t.legal().canCheck || luck.below(4) === 0 ? anything(t, luck, 1) : { type: 'fold' }
  let v = g.view(); assert.deepEqual(v.cash, { rake: 0, seats: own.map((x, seat) => ({ seat, boughtIn: x, result: 0 })) }); assert.deepEqual([v.straddle, v.pot, v.hand], [0, 0, 0])
  for (let n = 1; n <= 400; n++) {
    has.forEach((x, i) => { const missing = x === 0 || config.refill === 'always' ? Math.max(0, own[i] - x) : 0; if (missing) { if (x) met.filled++; else met.broke++; paidIn[i] += missing; has[i] += missing } })
    const h = hand(g, luck, n % 4 ? undefined : tight); assert.deepEqual(h.players.map((p) => p.before), has, 'everybody is dealt in, with the right chips'); assert.equal(h.hand, n)
    // nothing is taken before a flop, never more than the cap, and never from chips that nobody answered
    const could = contested(h), rake = h.board.length ? Math.min(Math.floor(Math.round((config.rake || 0) * 10) * could / 1000), config.rakeCap ? Math.round(config.rakeCap * 100) : Infinity) : 0; assert.equal(h.rake, rake, JSON.stringify(h)); taken += rake
    if (rake) met.raked++; if (config.rakeCap && rake === Math.round(config.rakeCap * 100)) met.capped++; if (!h.board.length && config.rake) met.early++
    // the player after the big blind posts 2 BB from four players on, if more chips are left
    const order = [...h.players.filter((p) => p.seat > h.dealer), ...h.players.filter((p) => p.seat <= h.dealer)], third = order[2], can = config.straddle && config.seats > 3 && third.before - third.ante > 200; assert.equal(h.straddle, can ? 200 : 0); if (can) { met.straddles++; assert.equal(third.blind, 200) } else if (config.straddle && config.seats > 3) { met.short++; assert.equal(third.blind, 0) }
    h.players.forEach((p) => { has[p.seat] = p.stack }); v = g.view(); assert.equal(v.straddle, h.straddle)
    assert.deepEqual(v.cash, { rake: taken, seats: has.map((x, seat) => ({ seat, boughtIn: paidIn[seat], result: x - paidIn[seat] })) }); assert.equal(sum(v.cash.seats.map((x) => x.result)) + taken, 0, 'chips do not appear or vanish')
  }
  const what = JSON.stringify(met); assert.ok(config.stackBB > 15 || met.broke > 5, what); assert.equal(met.filled > 50, config.refill === 'always', what); if (config.rake) assert.ok(met.raked > 40 && met.early > 20, what); if (config.rakeCap && config.rakeCap < 1) assert.ok(met.capped > 40, what); assert.equal(met.straddles > 50, !!config.straddle && config.seats > 3, what)
})

test('the straddle: it counts as the first bet, and who posted it acts last and may raise', () => {
  const g = game({ mode: 'cash', seats: 5, straddle: true, ante: 'none' }); g.deal(); const { t } = g, seat = t.straddleSeat, order = [], how = () => ({ type: t.legal().canCheck ? 'check' : 'call' })
  assert.deepEqual([g.position(seat), t.currentBet, t.players[seat].bet, g.view().straddle], ['UTG', 200, 200, 200])
  while (t.street === 'preflop') { const l = t.legal(); if (t.actor === seat) assert.deepEqual([l.canCheck, l.canRaise, l.minRaiseTo], [true, true, 400]); order.push(t.actor); const k = g.issue(++id, 0); g.commit(k, { reply: choose(k, how().type) }, 1) }
  assert.equal(order.length, 5); assert.equal(order.at(-1), seat)
})

test('the user can go broke in a cash game and is dealt in again', () => {
  const g = game({ mode: 'cash', seats: 3, stackBB: 5, you: true }, { seed: 4 }), luck = new Luck(3); let broke = 0
  for (let n = 0; n < 300 && broke < 5; n++) { const h = hand(g, luck, (t) => { const l = t.legal(); return l.canRaise ? { type: 'raise', amount: l.maxRaiseTo } : { type: l.canCheck ? 'check' : 'call' } }), me = h.players[0]; assert.equal(me.seat, 0); if (!me.stack) { broke++; assert.equal(g.view().seats[0].out, false, 'the cards of the last hand are still there') } }
  assert.equal(broke, 5); assert.ok(g.view().cash.seats[0].boughtIn >= 2500)
})

test('more chips than the old way of deciding can calculate with: from then on the new way decides, and the game goes on', () => {
  const config = { mode: 'cash', seats: 8, stackBB: 1000, solver: '5.39' }, luck = new Luck(9), first = game(config); hand(first, luck); const saved = first.save()
  for (const [chips, mode] of [[1000000, '5.39'], [1000001, '5.40']]) {
    const g = game(config, { saved: { ...saved, cash: { ...saved.cash, stacks: new Array(8).fill(chips), rakeTotal: 0, accounts: saved.cash.accounts.map((a) => ({ ...a, rebuy: chips - a.buyIn, rebuys: 1 })) } } }), used = new Set(), h = hand(g, luck, (t) => { if (g.decision) used.add(g.decision.mode); return anything(t, luck, 3) })
    used.add(g.decision.mode); assert.deepEqual([...used], [mode], chips + ' chips for each of 8 players'); assert.equal(sum(h.players.map((p) => p.before)), 8 * chips)
  }
})

// what is changed, and who notices it: the rule check sees every chip at the table, the accounts what everybody has bought in
const { CashSession } = require('../../app/engine/sim-cash.js')
for (const [what, damage, why] of [['a chip of the rake', (x) => { x.t.rakeTotal++ }, /./], ['a chip that nobody bought', (x) => { x.accounts[0].buyIn++ }, /do not match what was bought in and won/]]) test('accounts that do not balance hold the table: ' + what, async () => {
  const { s } = session(() => ({ delay: 1 })), { nextHand } = CashSession.prototype; s.start({ ...MAX, mode: 'cash', tables: 2, stackBB: 10, rake: 5 }); await until(() => actions(s) > 60 && s.state === 'running')
  proofs.on = false; CashSession.prototype.nextHand = function () { const r = nextHand.call(this); if (this.t.id === 2) damage(this); return r }
  try { await until(() => table(s, 2).held) } finally { CashSession.prototype.nextHand = nextHand; proofs.on = true }
  assert.equal(table(s, 2).held.code, 'sync'); assert.match(table(s, 2).held.text, why); assert.equal(s.state, 'running'); const { hand: was } = table(s, 2); s.release(2); await until(() => table(s, 2).hand > was + 3); s.stop()
})

test('all those questions described their tables', () => assert.ok(proofs.count > 20000, 'only ' + proofs.count))
