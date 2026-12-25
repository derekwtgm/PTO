'use strict'
// The live solver 5.40 plays whole hands in its head. Its table rules and its card evaluation must be those of the app.
// EMW_INPUTS=<folder>: also with the learned strategy.
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), { spawnSync } = require('node:child_process')
const { probe } = require('./helpers.js')
const EM = require('../../app/engine/engine.js'), ST = require('../../app/engine/sim-tournament.js'), SC = require('../../app/engine/sim-cash.js')

const WINDOWS = 'x86_64-w64-mingw32-g++-posix'      // the compiler of build.sh
const HANDS = Number(process.env.HANDS || 6000), DATA = process.env.EMW_INPUTS && path.join(process.env.EMW_INPUTS, 'linux/live540.dat'), needsData = { skip: DATA ? false : 'EMW_INPUTS is not set' }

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

test('Every situation of random hands has a valid description, valid sizes, the pot that a player can win and nearly always the same choices, and no chip gets lost', () => {
  const [decisions, wrong, kinds, other, beyond] = probe(['S 60000 9'])[0].split(' ').map(Number)
  assert.equal(wrong, 0); assert.ok(decisions > 400000 && kinds > 20000 && beyond > 1000, decisions + ' decisions, ' + kinds + ' situations, ' + beyond + ' with chips that the player to act cannot win')
  assert.ok(other < .01 * decisions, 'situations whose hands have different choices spoil what is learned: ' + other + ' of ' + decisions)      // only after an all-in that is no full raise
})

test('Before the flop the strategy has an answer in nearly every situation, also with a straddle', needsData, () => {
  for (const straddle of [0, 200]) {
    const [decisions, none] = probe(['L 20000 3 ' + straddle + ' ' + DATA])[0].split(' ').map(Number)
    assert.ok(decisions > 60000, decisions + ' decisions'); assert.ok(none < .005 * decisions, (straddle ? 'with' : 'without') + ' a straddle: no answer in ' + none + ' of ' + decisions)
  }
})

test('Who calls an all-in is never believed to hold just any hand, however many chips it is', needsData, () => {
  const stacks = [25, 50, 100, 200, 400], held = probe(stacks.map((x) => 'C ' + x + ' ' + DATA)).map(Number)
  held.forEach((x, i) => assert.ok(x > 0 && x < 300, 'a call of ' + stacks[i] + ' big blinds: ' + x + ' of 1,000 hands'))
})

test('A raise of any size is answered with strong hands, not with all-in whatever it holds', needsData, () => {
  for (const [stack, to] of [[100, 3], [100, 5], [100, 10], [100, 20], [100, 30], [60, 3], [60, 15], [40, 3], [40, 4], [40, 5], [40, 10], [40, 15], [25, 3], [25, 4], [25, 5], [25, 8], [20, 3], [20, 4]]) {
    const [allIn, worst] = probe(['V ' + stack + ' ' + to + ' ' + DATA])[0].split(' ').map(Number), what = 'a raise to ' + to + ' with ' + stack + ' big blinds: all-in with '
    assert.ok(allIn < 35 && (allIn > 1 || to < stack / 10), what + allIn + ' % of all hands'); assert.equal(worst, 0, what + 'seven two in ' + worst + ' % of the hands')
  }
})

test('In a situation it never met while it learned, only the estimates count, as the app says', needsData, () => {
  for (const stack of [100, 250]) {
    const [hands, wrong] = probe(['N ' + stack + ' ' + DATA])[0].split(' ').map(Number)
    assert.equal(hands, 169, 'nobody goes all-in with ' + stack + ' big blinds while learning'); assert.equal(wrong, 0, 'with ' + stack + ' big blinds the best estimate is not what it mostly does with ' + wrong + ' hands')
  }
})

test('Prize money: all seats together expect exactly all prizes, also when the same table is asked for one seat after the other', () => {
  for (const [chips, prizes] of [[[4000, 1500, 1500, 400], [5000, 3000, 2000]], [[1800, 1600], [5000, 3000, 2000]], [[2500, 2500, 2500, 2500, 2500, 2500, 2500, 2500], [10000]], [[100, 90000, 3000], [2500, 2500, 2500, 2500]]]) {
    const eight = (x) => [...x, ...new Array(8 - x.length).fill(0)], out = probe(['P ' + eight(chips).join(' ') + ' ' + eight(prizes).join(' ')])[0].split(' ').map(Number), open = prizes.slice(0, chips.length).reduce((a, b) => a + b)
    assert.ok(Math.abs(out.reduce((a, b) => a + b) - open) < 0.1, out.join()); for (const [i, a] of chips.entries()) for (const [j, b] of chips.entries()) if (a > b) assert.ok(out[i] >= out[j], 'more chips are worth more: ' + out)
  }
})

test('What is remembered about prize money is never taken for another seat with other chips', () => {
  const lines = [[100, 900, 2000], [103, 900, 2000], [102, 900, 2000]].map((chips) => 'P ' + [...chips, 0, 0, 0, 0, 0, 5000, 3000, 2000, 0, 0, 0, 0, 0].join(' ')), alone = lines.map((l) => probe([l])[0]); assert.deepEqual(probe(lines), alone); assert.equal(new Set(alone).size, 3)
})

test('The strictest setting takes the best choice, not the first one', () => {
  for (const setting of ['0 0', '0 0.1', '0.02 0']) { const [worse, best] = probe(['Q ' + setting])[0].split(' ').map(Number); assert.ok(best > .9 && Math.abs(worse + best - 1) < 1e-9, setting + ': ' + worse + ' ' + best) }
})

test('With two players left a chip is worth its part of what is still open, also when one of them has nearly everything', () => {
  for (const chips of [[1800, 1600], [199920, 80], [80, 199920], [1, 199999], [2000000, 1]]) for (const prizes of [[10000], [5000, 3000, 2000], [2000]]) for (const seat of [0, 1]) {
    const eight = (x) => [...x, ...new Array(8 - x.length).fill(0)], all = chips[0] + chips[1], got = Number(probe(['U ' + eight(chips).join(' ') + ' ' + eight(prizes).join(' ') + ' ' + seat])[0]), want = (prizes[0] - (prizes[1] || 0)) / all
    assert.ok(Math.abs(got / want - 1) < 1e-4, [chips, prizes, seat, got, want].join(' '))
  }
})

test('Who can still hold every hand holds "all hands", also when some cards can be seen', needsData, () => {
  assert.deepEqual(probe(['W ' + DATA])[0].split(' ').map(Number), [1000, 1000, 1000, 1000])
})

test('The live mode can be compiled for Windows too, whose headers take short names like "far"', { skip: spawnSync(WINDOWS, ['--version']).status === 0 ? false : WINDOWS + ' is missing' }, () => {
  const r = spawnSync(WINDOWS, ['-std=c++20', '-fsyntax-only', '-I', path.join(__dirname, '../../solver'), '-x', 'c++', '-'], { input: '#include <windows.h>\n#include "live540.hpp"\nint main() { return em540::live("0"); }\n', encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr.split('\n').filter((l) => l.includes('error')).join('\n'))
})
