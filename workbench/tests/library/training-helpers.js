'use strict'
// What the tests of the training share: names for cards and boards while the file of the library that knows them (marks.js) is not there yet, a solver that makes situations as the real one does, and the
// training with everything around it. The rest comes from study-helpers.js.
const fs = require('node:fs'), Module = require('node:module'), os = require('node:os'), path = require('node:path')
const APP = path.join(__dirname, '../../app/service/library'), MARKS = path.join(APP, 'marks.js')

// ------------------------------------------------------------------ names for cards and boards, found by counting instead of by rules

const rank = (c) => c >> 2, suit = (c) => c & 3, times = (list, x) => list.filter((y) => y === x).length
/** The highest rank of a straight in these ranks, or -1. */
const runOf = (ranks) => { const has = (r) => ranks.includes(r === -1 ? 12 : r); for (let top = 12; top >= 3; top--) if ([0, 1, 2, 3, 4].every((k) => has(top - k))) return top; return -1 }
/** What five cards make, as numbers to compare one after the other: the kind (0 high card … 8 straight flush), then the ranks that count. */
function five(cards) {
  const ranks = cards.map(rank), kinds = [...new Set(ranks)].sort((a, b) => times(ranks, b) - times(ranks, a) || b - a), count = kinds.map((r) => times(ranks, r)), run = runOf(ranks), flush = new Set(cards.map(suit)).size === 1
  const kind = run >= 0 && flush ? 8 : count[0] === 4 ? 7 : count[0] === 3 && count[1] === 2 ? 6 : flush ? 5 : run >= 0 ? 4 : count[0] === 3 ? 3 : count[0] === 2 && count[1] === 2 ? 2 : count[0] === 2 ? 1 : 0
  return [kind, ...(run >= 0 && (kind === 8 || kind === 4) ? [run] : kinds)]
}
const above = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] ?? -1) !== (b[i] ?? -1)) return (a[i] ?? -1) > (b[i] ?? -1); return false }
const choose = (list, n) => n === 0 ? [[]] : list.flatMap((x, i) => choose(list.slice(i + 1), n - 1).map((rest) => [x, ...rest]))
const best = (cards) => choose(cards, 5).map(five).reduce((a, x) => above(x, a) ? x : a)

/** The part of marks.js that the training uses, written on its own from the description of the marks. */
const names = {
  GROUPS: [
    ['cards', 'Own cards', [['big-pair', 'Pair TT to AA'], ['middle-pair', 'Pair 66 to 99'], ['small-pair', 'Pair 22 to 55'], ['high-suited', 'Two cards T or higher, one suit'], ['high', 'Two cards T or higher, two suits'], ['ace-suited', 'Ace with a lower card, one suit'], ['ace', 'Ace with a lower card, two suits'],
      ['connectors', 'Neighbours of one suit (like 76s)'], ['gappers', 'One rank between, one suit (like 86s)'], ['suited', 'Other cards of one suit'], ['other', 'Other cards']]],
    ['suits', 'Suits of the flop', [['three', 'Flop with three suits'], ['two', 'Flop with two cards of one suit'], ['one', 'Flop of one suit']]],
    ['high', 'Highest card of the flop', [['A', 'Ace on the flop'], ['K', 'King high flop'], ['Q', 'Queen high flop'], ['JT', 'Jack or ten high flop'], ['low', 'Flop with nine or lower']]],
    ['form', 'Form of the flop', [['pair', 'Pair on the flop'], ['connected', 'Flop on which a straight is possible']]],
    ['hand-flop', 'Own hand on the flop', [['nothing', 'No pair on the flop'], ['low-pair', 'Low or middle pair on the flop'], ['top-pair', 'Top pair on the flop'], ['overpair', 'Pair above the shared cards on the flop'], ['two-pair', 'Two pair on the flop'], ['three', 'Three of a kind on the flop'], ['straight', 'Straight on the flop'],
      ['flush', 'Flush on the flop'], ['full-house', 'Full house on the flop'], ['four', 'Four of a kind or better on the flop']]],
    ['draw-flop', 'Own draw on the flop', [['flush', 'One card short of a flush on the flop'], ['straight', 'Straight draw with two or more ranks on the flop'], ['gutshot', 'Straight draw with one rank (gutshot) on the flop']]],
  ],
  classOf: (x, limits) => { const below = limits.filter((l) => l <= x); return below.length === limits.length ? limits.at(-1) + '+' : (below.at(-1) || 0) + '-' + limits[below.length] },
  kindOf([a, b]) {
    const [low, high] = [rank(a), rank(b)].sort((x, y) => x - y), one = suit(a) === suit(b)
    if (low === high) return high > 7 ? 'big-pair' : high > 3 ? 'middle-pair' : 'small-pair'
    if (low > 7) return one ? 'high-suited' : 'high'
    if (high === 12) return one ? 'ace-suited' : 'ace'
    return one ? ({ 1: 'connectors', 2: 'gappers' })[high - low] ?? 'suited' : 'other'
  },
  handOf(cards, board) {
    const mine = best([...cards, ...board]), theirs = board.length === 5 ? five(board) : null, shared = board.map(rank), own = cards.map(rank), top = Math.max(...shared)
    if (mine[0] >= 4) return (theirs && !above(mine, theirs)) || shared.some((r) => times(shared, r) === 4) ? 'nothing' : { 4: 'straight', 5: 'flush', 6: 'full-house', 7: 'four', 8: 'four' }[mine[0]]
    if (own[0] === own[1]) return shared.includes(own[0]) ? 'three' : own[0] > top ? 'overpair' : 'low-pair'
    const met = own.filter((r) => shared.includes(r)); if (met.some((r) => times(shared, r) === 2)) return 'three'
    return met.length === 2 ? 'two-pair' : met.length ? met[0] === top ? 'top-pair' : 'low-pair' : 'nothing'
  },
  drawsOf(cards, board) {
    const all = [...cards, ...board], out = [], ranks = all.map(rank), shared = board.map(rank)
    for (let s = 0; s < 4; s++) if (times(all.map(suit), s) === 4 && cards.some((c) => suit(c) === s)) out.push('flush')
    const outs = runOf(ranks) >= 0 ? 0 : Array.from({ length: 13 }, (_, r) => r).filter((r) => !ranks.includes(r) && runOf([...ranks, r]) > runOf([...shared, r])).length
    return [...out, ...(outs > 1 ? ['straight'] : outs ? ['gutshot'] : [])]
  },
}
if (!fs.existsSync(MARKS)) {
  const { _resolveFilename: usual } = Module
  Module._resolveFilename = function (request, parent, ...rest) { return request === './marks.js' && parent?.filename && path.dirname(parent.filename) === APP ? MARKS : usual.call(this, request, parent, ...rest) }
  require.cache[MARKS] = Object.assign(new Module(MARKS), { filename: MARKS, loaded: true, exports: names })
}

// ------------------------------------------------------------------ a decision, looked at from outside

const STRAIGHTS = Array.from({ length: 10 }, (_, i) => [0, 1, 2, 3, 4].map((k) => (i + k + 12) % 13))
/**
 * What a decision is called, found out from the page's view of it (study.here) and in another way than scenarios.js does it: what happened is written as a word of letters and read with patterns.
 * Returns the names of scenarios.FILTERS that fit.
 */
function seen(here) {
  const letter = (h) => ({ fold: 'f', check: 'k', call: 'c', raise: 'r' })[h.type], mine = (h) => h.seat === here.actor, early = here.street === 'preflop', now = here.history.filter((h) => h.street === here.street), pre = here.history.filter((h) => h.street === 'preflop')
  const word = pre.map(letter).join(''), upToMine = pre.slice(0, pre.findIndex(mine) < 0 ? pre.length : pre.findIndex(mine)).map(letter).join(''), first = pre.find(mine), fresh = early && !first, count = (x) => word.split(x).length - 1, me = here.players.find((x) => x.seat === here.actor), out = {}
  out.pot = [!count('r') ? early && !count('c') ? 'unopened' : 'limped' : { 1: 'raised', 2: '3bet', 3: '4bet' }[count('r')] ?? '5bet']
  out.before = [/^[^r]*c/.test(word) && (fresh || count('r')) && 'isolation', (/^[^r]*r[^r]*c[^r]*r/.test(word) || (fresh && /^[^r]*r[^r]*c[^r]*$/.test(word))) && 'squeeze', /B/.test(here.position) && here.position !== 'BTN' && upToMine.split('r').length === 2 && (fresh || (first && /[cr]/.test(letter(first)))) && 'defence'].filter(Boolean)
  out.role = early ? [!first ? 'first' : pre.some((h) => mine(h) && h.type === 'raise') ? 'raised' : 'called'] : pre.filter((h) => h.type === 'raise').slice(-1).map((h) => mine(h) ? 'raiser' : 'caller')
  const price = Math.max(...here.players.map((x) => x.bet)) - me.bet, bets = now.filter((h) => h.type === 'raise'), bettor = bets.length && here.players.find((x) => x.seat === bets.at(-1).seat)
  out.facing = !bets.length || price <= 0 ? ['nothing'] : [!bettor.stack || price >= me.stack ? 'all-in' : early || bets.length > 1 ? 'raise' : 'bet']
  if (out.facing[0] !== 'nothing' && !early) {      // what the last bet added to the price (as far as this player can pay it), against the pot before it and what its player had to put in to call
    const last = bets.at(-1), old = Math.max(0, ...bets.slice(0, -1).map((h) => h.amount)), before = last.amount - last.paid
    if (Math.min(last.amount, me.stack + me.bet) - old > last.pot + old - before) out.facing.push('overbet')
  }
  const left = here.players.filter((x) => !x.folded).length; out.left = [left > 4 ? '5+' : '' + left]
  out.suits = []; out.high = []; out.form = []; out.hand = []; out.draw = []; out.cards = here.cards ? [names.kindOf(here.cards)] : []
  if (!early) {
    const flop = here.board.slice(0, 3), ranks = flop.map(rank)
    out.suits = [['', 'one', 'two', 'three'][new Set(flop.map(suit)).size]]; out.high = ['low,low,low,low,low,low,low,low,JT,JT,Q,K,A'.split(',')[Math.max(...ranks)]]
    out.form = new Set(ranks).size < 3 ? ['pair'] : STRAIGHTS.some((s) => ranks.every((r) => s.includes(r))) ? ['connected'] : []
    if (here.cards) { out.hand = [names.handOf(here.cards, here.board)]; if (here.board.length < 5) { const d = names.drawsOf(here.cards, here.board); out.draw = d.length ? d : ['none'] } }
  }
  return out
}

module.exports = { APP, names, five, best, rank, suit, seen }
