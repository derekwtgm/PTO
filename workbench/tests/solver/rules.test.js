'use strict'
// The live solver 5.40 plays whole hands in its head. Its table rules and its card evaluation must be those of the app.
const test = require('node:test'), assert = require('node:assert/strict')
const { probe } = require('./helpers.js')
const EM = require('../../app/engine/engine.js'), ST = require('../../app/engine/sim-tournament.js'), SC = require('../../app/engine/sim-cash.js')

const HANDS = Number(process.env.HANDS || 6000)

test('Ranking of hands: the same order as the evaluation of the app, for random and for special hands', () => {
  const rng = new EM.RNG(77), hands = []
  for (let i = 0; i < 6000; i++) {      // every third hand from few cards, so that flushes, straights and full houses are frequent
    const pool = i % 3 === 0 ? Array.from({ length: 13 }, (_, k) => k * 4 + 1).concat([0, 2, 3, 4]) : i % 3 === 1 ? Array.from({ length: 16 }, (_, k) => k + (i % 9) * 4) : Array.from({ length: 52 }, (_, k) => k)
    const h = []; while (h.length < 7) h.push(...pool.splice(Math.floor(rng.next() * pool.length), 1))
    hands.push(h)
  }
  const mine = probe(hands.map((h) => 'E ' + h.join(' '))).map(Number), theirs = hands.map((h) => EM.evaluate(h)), order = hands.map((_, i) => i).sort((a, b) => theirs[a] - theirs[b])
  for (let i = 1; i < order.length; i++) { const [a, b] = [order[i - 1], order[i]]; assert.equal(Math.sign(mine[b] - mine[a]), Math.sign(theirs[b] - theirs[a]), hands[a] + ' against ' + hands[b]) }
  assert.equal(new Set(theirs.map((x) => Math.floor(x / 15 ** 5))).size, 9, 'every kind of hand occurs')
})

/** Plays random hands with a table of the app and lets the solver replay them. */
function compare(name, make) {
  const rng = new EM.RNG(4242), lines = [], wants = [], seen = { raises: 0, short: 0, closed: 0, allIn: 0, split: 0, side: 0, folds: 0, straddle: 0 }
  while (lines.length < HANDS / 3) {
    const { t, stakes } = make(rng)
    for (let hand = 0; hand < 3; hand++) {
      const chips = t.players.map((p) => p.stack); if (!stakes.go(t, chips)) break
      const start = stakes.chips(t, chips), steps = [], acts = []
      while (t.status === 'playing') {
        const l = t.legal(), x = rng.next(), y = rng.next(); let a = l.canCheck ? 1 : 1, to = 0
        steps.push([['preflop', 'flop', 'turn', 'river'].indexOf(t.street), t.actor, t.pot(), t.currentBet, +l.canCheck, l.callAmount, +l.canRaise, l.minRaiseTo, l.maxRaiseTo, ...Array.from({ length: 8 }, (_, i) => t.players[i] ? [t.players[i].stack, t.players[i].bet] : [0, 0]).flat()].join(' '))
        if (!l.canRaise && l.maxRaiseTo > t.currentBet) seen.closed++
        if (l.canRaise && x > .62) {
          a = 2; seen.raises++; to = y < .25 ? l.maxRaiseTo : y < .5 ? Math.min(l.minRaiseTo, l.maxRaiseTo) : Math.min(l.maxRaiseTo, l.minRaiseTo + Math.floor(rng.next() * 3 * t.pot()))
          if (to < l.minRaiseTo) seen.short++
          if (to === l.maxRaiseTo) seen.allIn++
        } else if (!l.canCheck && x < .2) { a = 0; seen.folds++ }
        acts.push(a, to); t.execute(t.request(a === 0 ? 'fold' : a === 2 ? 'raise' : l.canCheck ? 'check' : 'call', to, 1), 1)
      }
      const cards = Array.from({ length: 8 }, (_, i) => t.players[i] && t.players[i].cards.length ? t.players[i].cards : [-1, -1]).flat(), board = t.board.length === 5 ? t.board : [0, 1, 2, 3, 4]
      lines.push(['H', t.players.length, t.dealer, stakes.sb, stakes.bb, stakes.ante, stakes.kind, stakes.straddle, ...start, ...cards, ...board, acts.length / 2, ...acts].join(' '))
      const got = stakes.back(t); if (t.straddleSeat >= 0) seen.straddle++
      if (got.filter((g) => g > 0).length > 1) seen.split++
      wants.push({ steps, got, folded: t.players.filter((p) => !p.folded).length === 1 })
    }
  }
  probe(lines).forEach((line, i) => {
    const parts = line.split(' | '), end = parts.pop().split(' ').map(Number)
    assert.deepEqual(parts, wants[i].steps, name + ', hand ' + i + ': ' + lines[i])
    assert.equal(end[1], wants[i].folded ? 1 : 2, 'the hand has ended')
    // the app gives odd chips to one player, the solver shares them; so each seat may differ by less than one chip per pot
    wants[i].got.forEach((x, s) => assert.ok(Math.abs(end[2 + s] - x) < 8, name + ', hand ' + i + ', seat ' + s + ': ' + end[2 + s] + ' and not ' + x))
  })
  return seen
}
const pickStack = (rng, bb) => Math.max(1, Math.floor(bb * 100 ** rng.next() * (.3 + rng.next())))

test('Tournament tables: every legal choice, every pot and every payment is the same, with each kind of ante', () => {
  const seen = compare('tournament', (rng) => {
    const seats = 2 + Math.floor(rng.next() * 7), bb = [100, 200, 300][Math.floor(rng.next() * 3)], anteType = ['individual', 'big-blind', 'none'][Math.floor(rng.next() * 3)], ante = anteType === 'none' ? 0 : anteType === 'individual' ? Math.round(bb / (8 + 3 * rng.next())) : bb
    const t = new ST.TournamentTable(1, 1 + Math.floor(rng.next() * 1e9), seats, { blinds: { sb: bb / 2, bb, ante }, anteType })
    t.setNextStacks(Array.from({ length: seats }, () => pickStack(rng, bb)))
    let before
    return { t, stakes: { sb: bb / 2, bb, ante, kind: anteType === 'big-blind' ? 1 : 0, straddle: 0,
      go(tt) { before = tt.hand === 0 ? tt.nextStacks.slice() : tt.players.map((p) => p.stack); return tt.startHand() !== false }, chips: () => Array.from({ length: 8 }, (_, i) => before[i] || 0), back: (tt) => Array.from({ length: 8 }, (_, i) => tt.awards[i] || 0) } }
  })
  for (const k of ['raises', 'short', 'closed', 'allIn', 'folds']) assert.ok(seen[k] > 100, k + ' occurred only ' + seen[k] + ' times')
  assert.ok(seen.split > 20, 'several winners occurred only ' + seen.split + ' times')
})

test('Cash tables with a straddle: every legal choice and every pot is the same', () => {
  const seen = compare('cash', (rng) => {
    const seats = 2 + Math.floor(rng.next() * 7), bb = 100, straddle = rng.next() < .6 ? 200 : 0, ante = rng.next() < .5 ? 10 : 0
    const t = new SC.CashTable(1, 1 + Math.floor(rng.next() * 1e9), seats, { blinds: { sb: 50, bb, ante }, straddle: straddle ? { enabled: true, amount: straddle } : null, rake: null })
    for (let i = 0; i < seats; i++) t.sitDown(i, pickStack(rng, bb))
    let before
    return { t, stakes: { sb: 50, bb, ante, kind: 0, straddle, go(tt) { before = tt.players.map((p) => p.stack); return tt.startHand() !== false }, chips: () => Array.from({ length: 8 }, (_, i) => before[i] || 0),
      back: (tt) => Array.from({ length: 8 }, (_, i) => tt.awards[i] || 0) } }
  })
  assert.ok(seen.straddle > 100, 'straddles occurred only ' + seen.straddle + ' times')
})

test('The fast grouping of single hands gives the same groups as the full ranking of a board', () => {
  const [all, wrong] = probe(['G 1500 5'])[0].split(' ').map(Number)
  assert.ok(all > 3e6); assert.equal(wrong, 0)
})

test('Every situation of random hands has a valid description, valid sizes and nearly always the same choices, and no chip gets lost', () => {
  const [decisions, wrong, kinds, other] = probe(['S 60000 9'])[0].split(' ').map(Number)
  assert.equal(wrong, 0); assert.ok(decisions > 400000 && kinds > 20000, decisions + ' decisions, ' + kinds + ' situations')
  assert.ok(other < .01 * decisions, 'situations whose hands have different choices spoil what is learned: ' + other + ' of ' + decisions)      // only after an all-in that is no full raise
})
