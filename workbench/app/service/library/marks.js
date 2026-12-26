'use strict'
// What a hand can be found by (docs/design-6.14.md 3.3). The marks are found once, when a hand comes into the library or is changed.
// A mark is "group:name". A hand has at most one mark of most groups, for example one position; of the groups with several: true it can have more.
const { STREETS } = require('./walk.js')

const STREET = { flop: 'on the flop', turn: 'on the turn', river: 'on the river' }
const HAND = [['nothing', 'No pair'], ['low-pair', 'Low or middle pair'], ['top-pair', 'Top pair'], ['overpair', 'Pair above the shared cards'], ['two-pair', 'Two pair'], ['three', 'Three of a kind'], ['straight', 'Straight'], ['flush', 'Flush'], ['full-house', 'Full house'], ['four', 'Four of a kind or better']]
const DRAW = [['flush', 'One card short of a flush'], ['straight', 'Straight draw with two or more ranks'], ['gutshot', 'Straight draw with one rank (gutshot)']]
const on = (list, street) => list.map(([id, name]) => [id, name + ' ' + STREET[street]])

/** [id, name for the user, marks: [[id, name], …], several?] in the order in which they are shown. */
const GROUPS = [
  ['position', 'Position', [['UTG', 'UTG (first to act)'], ['UTG+1', 'UTG+1'], ['MP', 'MP'], ['HJ', 'HJ'], ['CO', 'CO (before the button)'], ['BTN', 'BTN (dealer)'], ['SB', 'SB (small blind)'], ['BB', 'BB (big blind)'], ['BTN/SB', 'BTN/SB (two players)']]],
  ['cards', 'Own cards', [['big-pair', 'Pair TT to AA'], ['middle-pair', 'Pair 66 to 99'], ['small-pair', 'Pair 22 to 55'], ['high-suited', 'Two cards T or higher, one suit'], ['high', 'Two cards T or higher, two suits'], ['ace-suited', 'Ace with a lower card, one suit'], ['ace', 'Ace with a lower card, two suits'],
    ['connectors', 'Neighbours of one suit (like 76s)'], ['gappers', 'One rank between, one suit (like 86s)'], ['suited', 'Other cards of one suit'], ['other', 'Other cards']]],
  ['stack', 'Own stack', [['0-10', 'Stack below 10 BB'], ['10-20', 'Stack 10 to 20 BB'], ['20-40', 'Stack 20 to 40 BB'], ['40-80', 'Stack 40 to 80 BB'], ['80-150', 'Stack 80 to 150 BB'], ['150+', 'Stack 150 BB or more']]],
  ['players', 'Players dealt in', [2, 3, 4, 5, 6, 7, 8].map((n) => [String(n), n + ' players dealt in'])],
  ['pot', 'Kind of pot', [['walk', 'Everybody folded to the big blind'], ['limped', 'Limped pot (no raise)'], ['raised', 'Pot with one raise'], ['3bet', '3-bet pot (two raises)'], ['4bet', '4-bet pot (three raises)'], ['5bet', '5-bet pot or more raises']]],
  ['before', 'Before the flop', [['all-in', 'All-in before the flop'], ['squeeze', 'Squeeze (a raise after a raise and a call)'], ['isolation', 'Raise against a limper'], ['defence', 'A blind defended against a raise']], true],
  ['own', 'What you did before the flop', [['open', 'Opened with a raise'], ['limp', 'Limped'], ['isolate', 'Raised against a limper'], ['call', 'Called a raise'], ['3bet', 'Made a 3-bet'], ['4bet', 'Made a 4-bet or a later raise'], ['squeeze', 'Made a squeeze'], ['defend', 'Defended a blind'], ['check', 'Checked before the flop'], ['fold', 'Folded before the flop']], true],
  ['flop', 'Players on the flop', [2, 3, 4, 5, 6, 7, 8].map((n) => [String(n), n + ' players on the flop'])],
  ['way', 'After the flop', [['heads-up', 'Two players after the flop'], ['multiway', 'Three or more players after the flop']]],
  ['suits', 'Suits of the flop', [['three', 'Flop with three suits'], ['two', 'Flop with two cards of one suit'], ['one', 'Flop of one suit']]],
  ['high', 'Highest card of the flop', [['A', 'Ace on the flop'], ['K', 'King high flop'], ['Q', 'Queen high flop'], ['JT', 'Jack or ten high flop'], ['low', 'Flop with nine or lower']]],
  ['form', 'Form of the flop', [['pair', 'Pair on the flop'], ['connected', 'Flop on which a straight is possible']], true],
  ...['flop', 'turn', 'river'].flatMap((s) => [['hand-' + s, 'Own hand ' + STREET[s], on(HAND, s)], ...(s === 'river' ? [] : [['draw-' + s, 'Own draw ' + STREET[s], on(DRAW, s), true]])]),
  ['play', 'Special plays', [['check-raise', 'Check-raise'], ['overbet', 'Bet larger than the pot'], ['bluff-caught', 'A bluff on the river was called'], ['own-check-raise', 'You check-raised'], ['own-overbet', 'You bet more than the pot'], ['own-cbet', 'You raised last before the flop and bet the flop first'], ['own-caught', 'You called a bluff on the river'], ['own-bluff', 'Your bluff on the river was called']], true],
  ['street', 'Last street', [['preflop', 'Ended before the flop'], ['flop', 'Ended on the flop'], ['turn', 'Ended on the turn'], ['river', 'Ended on the river']]],
  ['end', 'End of the hand', [['showdown', 'Showdown'], ['fold', 'All but one folded']]],
  ['result', 'Own result', [['won', 'Won'], ['lost', 'Lost'], ['even', 'Neither won nor lost']]],
  ['size', 'Size of the pot', [['0-10', 'Pot below 10 BB'], ['10-25', 'Pot 10 to 25 BB'], ['25-50', 'Pot 25 to 50 BB'], ['50-100', 'Pot 50 to 100 BB'], ['100+', 'Pot of 100 BB or more']]],
  ['review', 'Review', [['none', 'Not reviewed yet'], ['clean', 'Reviewed, no mistake found'], ['small', 'Largest mistake: small'], ['mistake', 'Largest mistake: medium'], ['big', 'Largest mistake: big']]],
]
/** Mark -> { id, name, group (its name), several }, in the order of the list. */
const MARKS = new Map(GROUPS.flatMap(([group, title, marks, several = false]) => marks.map(([id, name]) => [group + ':' + id, { id: group + ':' + id, name, group: title, several }])))

const rank = (c) => c >> 2, suit = (c) => c & 3, T = 8, ACE = 12
/** The class of a number in limits: classOf(15, [10, 20, 40]) is '10-20'. A limit belongs to the class above it. */
const classOf = (x, limits) => { const i = limits.findIndex((l) => x < l); return i < 0 ? limits.at(-1) + '+' : (limits[i - 1] || 0) + '-' + limits[i] }

/** Which kind of two cards. */
function kindOf([a, b]) {
  const high = Math.max(rank(a), rank(b)), low = Math.min(rank(a), rank(b)), suited = suit(a) === suit(b)
  if (high === low) return high >= T ? 'big-pair' : high >= 4 ? 'middle-pair' : 'small-pair'
  if (low >= T) return suited ? 'high-suited' : 'high'
  if (high === ACE) return suited ? 'ace-suited' : 'ace'
  return !suited ? 'other' : high - low === 1 ? 'connectors' : high - low === 2 ? 'gappers' : 'suited'
}

const ranksOf = (cards) => { let bits = 0; for (const c of cards) bits |= 1 << rank(c); return bits }
/** The highest card of a straight in these ranks, or -1. The ace also stands below the two. */
function straightIn(bits) { const x = bits << 1 | bits >> 12 & 1; for (let i = 9; i >= 0; i--) if ((x >> i & 31) === 31) return i + 3; return -1 }

/** What the best five of five to seven cards make: a number, larger is better, valueOf(cards) >> 20 is the kind (0 high card … 8 straight flush). The engine itself knows this only for seven cards. */
function valueOf(cards) {
  const count = Array(13).fill(0), of = [0, 0, 0, 0]; for (const c of cards) { count[rank(c)]++; of[suit(c)] |= 1 << rank(c) }
  const made = (kind, ranks) => ranks.reduce((n, r) => n * 16 + r, kind) * 16 ** (5 - ranks.length), most = (n, but = []) => { for (let r = ACE; r >= 0; r--) if (count[r] >= n && !but.includes(r)) return r; return -1 }
  const highest = (bits, n) => { const out = []; for (let r = ACE; r >= 0 && out.length < n; r--) if (bits >> r & 1) out.push(r); return out }, rest = (n, but) => highest(ranksOf(cards) & ~but.reduce((bits, r) => bits | 1 << r, 0), n)
  const flush = of.find((bits) => highest(bits, 5).length === 5), best = Math.max(...of.map(straightIn)), four = most(4), three = most(3), pair = most(2, [three]), second = most(2, [pair]), straight = straightIn(ranksOf(cards))
  if (best >= 0) return made(8, [best])
  if (four >= 0) return made(7, [four, ...rest(1, [four])])
  if (three >= 0 && pair >= 0) return made(6, [three, pair])
  if (flush) return made(5, highest(flush, 5))
  if (straight >= 0) return made(4, [straight])
  if (three >= 0) return made(3, [three, ...rest(2, [three])])
  if (second >= 0) return made(2, [pair, second, ...rest(1, [pair, second])])
  return pair >= 0 ? made(1, [pair, ...rest(3, [pair])]) : made(0, rest(5, []))
}

/** What the two cards add to the shared ones: a name of HAND. What lies on the table for everybody is nothing of one's own. */
function handOf(cards, board) {
  const all = [...cards, ...board], [a, b] = cards.map(rank), shared = board.map(rank), count = (r) => shared.filter((x) => x === r).length, top = Math.max(...shared)
  const value = valueOf(all), kind = value >> 20
  if (kind >= 4) return (board.length === 5 && valueOf(board) === value) || shared.some((r) => count(r) === 4) ? 'nothing' : ['straight', 'flush', 'full-house', 'four', 'four'][kind - 4]
  if (a === b) return count(a) ? 'three' : a > top ? 'overpair' : 'low-pair'
  if (count(a) === 2 || count(b) === 2) return 'three'
  if (count(a) && count(b)) return 'two-pair'
  return count(a) || count(b) ? ((count(a) && a === top) || (count(b) && b === top) ? 'top-pair' : 'low-pair') : 'nothing'
}

/** What one more card can make of them, with the help of one's own cards: names of DRAW. */
function drawsOf(cards, board) {
  const all = [...cards, ...board], own = ranksOf(all), shared = ranksOf(board), out = []
  if ([0, 1, 2, 3].some((s) => all.filter((c) => suit(c) === s).length === 4 && cards.some((c) => suit(c) === s))) out.push('flush')
  if (straightIn(own) < 0) {
    let outs = 0; for (let r = 0; r <= ACE; r++) if (!(own >> r & 1) && straightIn(own | 1 << r) > straightIn(shared | 1 << r)) outs++
    if (outs) out.push(outs > 1 ? 'straight' : 'gutshot')
  }
  return out
}

/** The marks of a hand (a whole record of the library, see walk.js complete()) with its steps. worst: the word of the largest mistake of a review ('clean' when there is none), or null. */
function marksOf(h, steps, worst = null) {
  const out = [], add = (group, id) => { const mark = group + ':' + id; if (!MARKS.has(mark)) throw new Error('There is no mark ' + mark); if (!out.includes(mark)) out.push(mark) }
  const hero = h.players.find((p) => p.seat === h.hero) || null, own = hero && hero.cards, blinds = new Set(h.players.filter((p) => ['SB', 'BB', 'BTN/SB'].includes(p.position)).map((p) => p.seat)), over = !h.unfinished
  if (hero) { add('position', hero.position); if (own) add('cards', kindOf(own)); add('stack', classOf(hero.before / h.bb, [10, 20, 40, 80, 150])) }
  add('players', h.players.length)

  // before the flop
  const before = steps.filter((s) => s.street === 'preflop')
  let raises = 0, limpers = 0, callers = 0, last = null; const acted = new Set()
  for (const s of before) {
    const mine = s.seat === h.hero, did = (id) => mine && add('own', id), blind = blinds.has(s.seat) && raises === 1 && !acted.has(s.seat)
    if (s.allIn) add('before', 'all-in')
    if (s.type === 'fold') did('fold')
    if (s.type === 'check') did('check')
    if (s.type === 'call') { if (raises) { callers++; did('call') } else { limpers++; did('limp') } }
    if (s.type === 'raise') {
      if (!raises) { if (limpers) { add('before', 'isolation'); did('isolate') } else did('open') } else did(raises === 1 ? '3bet' : '4bet')
      if (raises === 1 && callers) { add('before', 'squeeze'); did('squeeze') }
      raises++; last = s.seat
    }
    if (blind && (s.type === 'call' || s.type === 'raise')) { add('before', 'defence'); did('defend') }
    acted.add(s.seat)
  }
  const pot = raises ? ['raised', '3bet', '4bet', '5bet'][Math.min(raises, 4) - 1] : limpers || h.board.length ? 'limped' : over ? 'walk' : null
  if (pot) add('pot', pot)

  // after the flop
  const folded = (street) => new Set(steps.filter((s) => s.type === 'fold' && STREETS.indexOf(s.street) < STREETS.indexOf(street)).map((s) => s.seat)), left = h.players.length - folded('flop').size
  if (h.board.length) {
    const flop = h.board.slice(0, 3), ranks = [...new Set(flop.map(rank))].sort((a, b) => a - b), high = ranks.at(-1)
    add('flop', left); add('way', left > 2 ? 'multiway' : 'heads-up')
    add('suits', ['one', 'two', 'three'][new Set(flop.map(suit)).size - 1]); add('high', high === ACE ? 'A' : high === 11 ? 'K' : high === 10 ? 'Q' : high >= T ? 'JT' : 'low')
    if (ranks.length < 3) add('form', 'pair')
    else if (high - ranks[0] <= 4 || (high === ACE && ranks[1] <= 3)) add('form', 'connected')
    if (own) for (const [street, n] of [['flop', 3], ['turn', 4], ['river', 5]]) if (h.board.length >= n && !folded(street).has(h.hero)) {
      const board = h.board.slice(0, n); add('hand-' + street, handOf(own, board)); if (n < 5) for (const d of drawsOf(own, board)) add('draw-' + street, d)
    }
  }
  const checked = new Set(); let street = 'preflop', bets = 0, bettor = null
  for (const s of steps) {
    if (s.street !== street) { street = s.street; checked.clear(); bets = 0 }
    if (street === 'preflop') continue
    const mine = s.seat === h.hero
    if (s.type === 'check') checked.add(s.seat)
    if (s.type !== 'raise') continue
    if (checked.has(s.seat)) { add('play', 'check-raise'); if (mine) add('play', 'own-check-raise') }      // who has checked has another turn only after a bet
    if (overbet(s, steps, h)) { add('play', 'overbet'); if (mine) add('play', 'own-overbet') }
    if (!bets && street === 'flop' && s.seat === last && mine) add('play', 'own-cbet')
    bets++; bettor = street === 'river' ? s : null
  }
  // the last bet on the river was called, and the bettor turned out to have nothing of their own
  const cards = bettor && h.players.find((p) => p.seat === bettor.seat).cards
  if (cards && over && h.showdown && !h.winners.some((w) => w.seat === bettor.seat) && handOf(cards, h.board) === 'nothing') {
    add('play', 'bluff-caught'); if (bettor.seat === h.hero) add('play', 'own-bluff'); else if (steps.some((s) => s.step > bettor.step && s.seat === h.hero && s.type === 'call')) add('play', 'own-caught')
  }

  add('street', STREETS[Math.max(0, h.board.length - 2)]); if (over) add('end', h.showdown ? 'showdown' : 'fold')
  if (hero && over) add('result', hero.stack > hero.before ? 'won' : hero.stack < hero.before ? 'lost' : 'even')
  add('size', classOf(wonOf(h) / h.bb, [10, 25, 50, 100])); add('review', worst || 'none')
  return out
}

/** Is this bet or raise larger than the pot (with the call that comes before a raise)? What nobody else has the chips to call does not count. */
function overbet(s, steps, h) {
  const most = Math.max(0, ...h.players.filter((p) => p.seat !== s.seat && !steps.some((x) => x.step < s.step && x.seat === p.seat && x.type === 'fold')).map((p) => p.before - steps.filter((x) => x.step < s.step && x.seat === p.seat && x.street !== s.street).reduce((a, x) => a + x.paid, p.ante + p.blind)))
  return Math.min(s.amount, most) - s.currentBet > s.pot + s.currentBet - s.bet
}

/** What the winners shared, and what was taken from it: the pot without the chips that nobody called. */
const wonOf = (h) => (h.unfinished ? h.pot : h.rake + h.winners.reduce((a, w) => a + w.amount, 0))

module.exports = { MARKS, GROUPS, marksOf, valueOf, handOf, drawsOf, kindOf, classOf, wonOf }
