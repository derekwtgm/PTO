'use strict'
// The marks of a hand: against a second way to find the simple ones, written without looking at the first, for thousands of hands of the
// simulator; and against hands written by hand, for which somebody has thought about what must come out.
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const { LIBRARY, Luck, hand, cards } = require('./helpers.js'), { play } = require('../core/hands.js'), EM = require('../../app/engine/engine.js')
const { complete } = require(path.join(LIBRARY, 'walk.js')), { MARKS, GROUPS, marksOf, handOf, drawsOf, kindOf, valueOf } = require(path.join(LIBRARY, 'marks.js')), R = require(path.join(LIBRARY, 'ranges.js'))

const all = (h, hero, worst) => { const { hand, steps } = complete(h); return marksOf({ ...hand, hero }, steps, worst) }
const KINDS = ['high', 'pair', 'two', 'three', 'straight', 'flush', 'full', 'four', 'straight flush'], strength = (cards) => valueOf(cards), kind = (cards) => KINDS[valueOf(cards) >> 20]
const shuffled = (luck, n) => { const deck = Array.from({ length: 52 }, (_, c) => c); for (let k = 0; k < n; k++) { const j = k + luck.below(52 - k);[deck[k], deck[j]] = [deck[j], deck[k]] } return deck.slice(0, n) }

/** The simple marks once more, from the record of the simulator alone: its texts, sums and positions. */
function second(h, hero) {
  const want = new Set(), me = h.players.find((p) => p.seat === hero), pre = h.actions.filter((a) => a.street === 'preflop'), raises = pre.filter((a) => a.type === 'raise'), first = pre.indexOf(raises[0]), limps = pre.slice(0, first < 0 ? 99 : first).filter((a) => a.type === 'call')
  want.add('players:' + h.players.length); want.add('position:' + me.position)
  const bb = me.before / h.bb; want.add('stack:' + (bb < 10 ? '0-10' : bb < 20 ? '10-20' : bb < 40 ? '20-40' : bb < 80 ? '40-80' : bb < 150 ? '80-150' : '150+'))
  want.add('pot:' + (raises.length > 3 ? '5bet' : raises.length > 2 ? '4bet' : raises.length > 1 ? '3bet' : raises.length ? 'raised' : limps.length || h.board.length ? 'limped' : 'walk'))
  const mine = pre.filter((a) => a.seat === hero); for (const a of mine) {
    const i = pre.indexOf(a), earlier = pre.slice(0, i).filter((x) => x.type === 'raise').length
    if (a.type === 'fold') want.add('own:fold'); if (a.type === 'check') want.add('own:check'); if (a.type === 'call') want.add(earlier ? 'own:call' : 'own:limp')
    if (a.type === 'raise') want.add(earlier > 1 ? 'own:4bet' : earlier ? 'own:3bet' : limps.length ? 'own:isolate' : 'own:open')
  }
  if (pre.some((a) => a.allIn)) want.add('before:all-in'); if (raises.length && limps.length) want.add('before:isolation')
  const between = raises.length > 1 ? pre.slice(first + 1, pre.indexOf(raises[1])) : []; if (between.some((a) => a.type === 'call')) { want.add('before:squeeze'); if (raises[1].seat === hero) want.add('own:squeeze') }
  // a blind defends: its first action comes after exactly one raise, and it does not fold
  for (const p of h.players.filter((x) => x.blind && ['SB', 'BB', 'BTN/SB'].includes(x.position))) { const i = pre.findIndex((a) => a.seat === p.seat); if (i >= 0 && pre[i].type !== 'fold' && pre.slice(0, i).filter((a) => a.type === 'raise').length === 1) { want.add('before:defence'); if (p.seat === hero) want.add('own:defend') } }
  want.add('street:' + { 0: 'preflop', 3: 'flop', 4: 'turn', 5: 'river' }[h.board.length]); want.add('end:' + (h.showdown ? 'showdown' : 'fold')); want.add('result:' + (me.stack > me.before ? 'won' : me.stack < me.before ? 'lost' : 'even'))
  const pot = (h.winners.reduce((a, w) => a + w.amount, 0) + h.rake) / h.bb; want.add('size:' + (pot < 10 ? '0-10' : pot < 25 ? '10-25' : pot < 50 ? '25-50' : pot < 100 ? '50-100' : '100+'))
  if (h.board.length) {
    const out = pre.filter((a) => a.type === 'fold').length, left = h.players.length - out, names = h.board.slice(0, 3).map((c) => '23456789TJQKA'[c >> 2]), suits = new Set(h.board.slice(0, 3).map((c) => c % 4)).size
    want.add('flop:' + left); want.add('way:' + (left === 2 ? 'heads-up' : 'multiway')); want.add('suits:' + { 1: 'one', 2: 'two', 3: 'three' }[suits]); if (new Set(names).size < 3) want.add('form:pair')
    const windows = ['A2345', '23456', '34567', '45678', '56789', '6789T', '789TJ', '89TJQ', '9TJQK', 'TJQKA']; if (new Set(names).size === 3 && windows.some((w) => names.every((n) => w.includes(n)))) want.add('form:connected')
    want.add('high:' + (names.includes('A') ? 'A' : names.includes('K') ? 'K' : names.includes('Q') ? 'Q' : /[JT]/.test(names.join('')) ? 'JT' : 'low'))
  }
  return want
}
const SIMPLE = ['players', 'position', 'stack', 'pot', 'own', 'before', 'street', 'end', 'result', 'size', 'flop', 'way', 'suits', 'form', 'high']

test('thousands of hands of the simulator: a second way finds the same simple marks', { timeout: 120000 }, async () => {
  const configs = [{ mode: 'practice', seats: 8, stackBB: 25 }, { mode: 'practice', seats: 2, stackBB: 60 }, { mode: 'cash', seats: 6, stackBB: 100, rake: 5, rakeCap: 3, straddle: true, ante: 'none' }, { mode: 'tournament', seats: 8, stackBB: 40, blinds: 'turbo', ante: 'big' }, { mode: 'practice', seats: 4, stacks: [9, 45, 160, 80], ante: 'none' }, { mode: 'practice', seats: 3, stackBB: 12 }]
  let n = 0; const seen = new Map(), luck = new Luck(3)
  for (const [i, config] of configs.entries()) for (const style of ['usual', 'sticky', 'wild']) {
    await play({ config, style, seed: 100 * i + style.length, hands: 140 }, (record) => {
      const hero = luck.of(record.players).seat, { hand, steps } = complete(record), marks = marksOf({ ...hand, hero }, steps), simple = marks.filter((m) => SIMPLE.includes(m.split(':')[0]))
      assert.deepEqual(simple.sort(), [...second(record, hero)].sort(), JSON.stringify(record)); n++; for (const m of marks) seen.set(m, (seen.get(m) || 0) + 1)
      for (const [group, , , several] of GROUPS) if (!several) assert.ok(marks.filter((m) => m.startsWith(group + ':')).length <= 1, group); assert.equal(new Set(marks).size, marks.length)
    })
  }
  assert.ok(n > 2000, String(n)); const never = [...MARKS.keys()].filter((m) => !seen.has(m) && !m.startsWith('review:')); assert.ok(never.length < 6, 'never seen: ' + never.join(' ')); console.log('# hands ' + n + ', marks never seen: ' + (never.join(' ') || 'none'))
})

test('the kind of the own cards, for all pairs of cards', () => {
  const list = (text) => text.split(' '), named = new Map(Object.entries({ 'big-pair': 'TT JJ QQ KK AA', 'middle-pair': '66 77 88 99', 'small-pair': '22 33 44 55', 'high-suited': 'AKs AQs AJs ATs KQs KJs KTs QJs QTs JTs', high: 'AKo AQo AJo ATo KQo KJo KTo QJo QTo JTo',
    'ace-suited': 'A9s A8s A7s A6s A5s A4s A3s A2s', ace: 'A9o A8o A7o A6o A5o A4o A3o A2o', connectors: 'T9s 98s 87s 76s 65s 54s 43s 32s', gappers: 'J9s T8s 97s 86s 75s 64s 53s 42s' }).flatMap(([kind, hands]) => list(hands).map((h) => [h, kind])))
  const count = {}; for (let combo = 0; combo < 1326; combo++) { const [a, b] = R.cardsOf(combo), name = R.nameOf(R.classOf(combo)), want = named.get(name) || (name.endsWith('s') ? 'suited' : 'other'); assert.equal(kindOf([a, b]), want, name); assert.equal(kindOf([b, a]), want, name); count[want] = (count[want] || 0) + 1 }
  assert.equal(count['big-pair'], 30); assert.equal(count.connectors, 32); assert.equal(Object.keys(count).length, 11)
})

test('the value of five to seven cards: the engine and simple counting say the same', () => {
  const luck = new Luck(11), kinds = new Set(); let before = shuffled(luck, 7)
  // seven cards: the same kind as the engine, and the same order of any two hands
  for (let i = 0; i < 6000; i++) { const b = shuffled(luck, 7), shared = [...b.slice(0, 5), ...before.slice(5)], a = new Set(shared).size === 7 ? shared : before; assert.equal(valueOf(b) >> 20, Math.floor(EM.evaluate(b) / 15 ** 5), b.join()); assert.equal(Math.sign(valueOf(a) - valueOf(b)), Math.sign(EM.evaluate(a) - EM.evaluate(b)), a + ' | ' + b); kinds.add(valueOf(b) >> 20); before = b }
  assert.ok(kinds.size >= 8)
  // five and six: the best of the fives in them, and with what a five is, counted by hand
  const five = (cs) => { const r = cs.map((c) => c >> 2).sort((a, b) => b - a), n = [...new Set(r)].map((x) => r.filter((y) => y === x).length).sort((a, b) => b - a).join(''), s = new Set(cs.map((c) => c % 4)).size === 1, line = n === '11111' && (r[0] - r[4] === 4 || r.join() === '12,3,2,1,0'); return s && line ? 8 : n === '41' ? 7 : n === '32' ? 6 : s ? 5 : line ? 4 : n === '311' ? 3 : n === '221' ? 2 : n === '2111' ? 1 : 0 }
  for (let i = 0; i < 20000; i++) { const b = shuffled(luck, 6), six = Math.max(...b.map((_, k) => valueOf(b.filter((__, j) => j !== k)))); assert.equal(valueOf(b), six); const a = b.slice(0, 5); assert.equal(valueOf(a) >> 20, five(a), a.join()) }
  for (const [text, want] of [['Ah2h3h4h5h', 8], ['AhKhQhJhTh', 8], ['7c7d7h7s2c', 7], ['7c7d7h2s2c', 6], ['Ah2c3h4h5h', 4], ['2h7h9hThKh', 5]]) assert.equal(valueOf(cards(text)) >> 20, want, text); assert.ok(valueOf(cards('6h2c3h4h5h')) > valueOf(cards('Ah2c3h4h5h')))
})

test('what the own cards make and what they can become, against trying out every card', () => {
  const luck = new Luck(8); let n = 0
  for (let i = 0; i < 6000; i++) {
    const deck = shuffled(luck, 7), own = deck.slice(0, 2), size = 3 + (i % 3), board = deck.slice(2, 2 + size), name = handOf(own, board), what = kind([...own, ...board]), top = Math.max(...board.map((c) => c >> 2)), of = (r) => board.filter((c) => c >> 2 === r).length, [a, b] = own.map((c) => c >> 2)
    const strong = { straight: 'straight', flush: 'flush', full: 'full-house', four: 'four', 'straight flush': 'four' }[what], alone = size === 5 ? strength(board) : 0
    if (strong) assert.equal(name, alone === strength([...own, ...board]) || board.some((c) => of(c >> 2) === 4) ? 'nothing' : strong, [own, board].join('|')); else {
      const matched = [a, b].filter((r) => of(r)), want = a === b ? (of(a) ? 'three' : a > top ? 'overpair' : 'low-pair') : matched.some((r) => of(r) > 1) ? 'three' : matched.length === 2 ? 'two-pair' : matched.length ? (matched[0] === top ? 'top-pair' : 'low-pair') : 'nothing'
      assert.equal(name, want, [own, board].join('|'))
    }
    if (size === 5) continue
    // a draw: one more card makes a straight (a flush) that the shared cards with this card do not make alone
    const rest = Array.from({ length: 52 }, (_, c) => c).filter((c) => !own.includes(c) && !board.includes(c)), draws = drawsOf(own, board), hearts = (cards) => Math.max(...[0, 1, 2, 3].map((s) => cards.filter((c) => c % 4 === s).length)), has = (cards) => ['A2345', '23456', '34567', '45678', '56789', '6789T', '789TJ', '89TJQ', '9TJQK', 'TJQKA'].findLastIndex((w) => [...w].every((x) => cards.some((c) => '23456789TJQKA'[c >> 2] === x)))
    const ranks = new Set(rest.filter((c) => has([...own, ...board, c]) > has([...board, c])).map((c) => c >> 2)).size, made = has([...own, ...board]) >= 0
    assert.equal(draws.includes('straight') || draws.includes('gutshot'), !made && ranks > 0, [own, board].join('|')); if (!made && ranks) assert.equal(draws.includes('gutshot'), ranks === 1)
    const flush = hearts([...own, ...board]) === 4 && rest.some((c) => hearts([...own, ...board, c]) === 5 && hearts([...board, c]) < 5 && own.some((x) => x % 4 === c % 4)); assert.equal(draws.includes('flush'), flush, [own, board].join('|')); n += draws.length
  }
  assert.ok(n > 1000, String(n))
})

/** [what it is about, the hand (see hand() in helpers.js), the marks that must be there, the ones that must not] */
const WRITTEN = [
  ['everybody folds to the big blind', { seats: 4, hero: 'BB', cards: { BB: '7c2d' }, play: 'UTG f, BTN f, SB f' }, 'pot:walk street:preflop end:fold result:won cards:other players:4 size:0-10', 'own:check own:open way:heads-up'],
  ['a small blind limps and the big blind checks', { seats: 2, hero: 'BB', cards: { BB: '9h8h' }, play: 'BTN/SB c, BB x | 7h6c2h | BB x, BTN/SB b200, BB r600, BTN/SB f' }, 'pot:limped own:check play:check-raise play:own-check-raise hand-flop:nothing draw-flop:flush draw-flop:straight cards:connectors suits:two high:low way:heads-up flop:2 result:won end:fold street:flop', 'form:connected before:isolation own:limp before:defence play:overbet'],
  ['three limp, the button raises, one calls', { seats: 6, hero: 'BTN', cards: { BTN: 'AsJs' }, play: 'UTG c, HJ c, CO c, BTN r600, SB f, BB f, UTG f, HJ c, CO f | Jd8c3s | HJ x, BTN b800, HJ f' }, 'pot:raised before:isolation own:isolate cards:high-suited hand-flop:top-pair play:own-cbet flop:2 high:JT', 'own:open before:squeeze play:overbet'],
  ['a squeeze from the big blind', { seats: 6, hero: 'BB', cards: { BB: 'KdKh' }, play: 'UTG f, HJ r250, CO c, BTN f, SB f, BB r1200, HJ f, CO c | 7s7d2c | BB b900, CO f' }, 'pot:3bet before:squeeze before:defence own:squeeze own:3bet own:defend cards:big-pair hand-flop:overpair form:pair play:own-cbet suits:three', 'own:open own:call before:isolation'],
  ['the big blind calls and folds on the turn', { seats: 6, hero: 'BB', cards: { BB: '5h4h' }, play: 'UTG f, HJ f, CO r250, BTN f, SB f, BB c | Th9h2c | BB x, CO b300, BB c | Kc | BB x, CO b900, BB f' }, 'pot:raised before:defence own:call own:defend draw-flop:flush draw-turn:flush hand-turn:nothing result:lost street:turn end:fold', 'own:3bet play:check-raise play:own-cbet draw-flop:gutshot'],
  ['a 4-bet and a 5-bet before the flop, all-in', { seats: 3, hero: 'BTN', cards: { BTN: 'AhAd', BB: 'KsKc' }, play: 'BTN r250, SB f, BB r900, BTN r2200, BB r10000, BTN c | 9c5d2s | | 4h | | Jd' }, 'pot:5bet before:all-in before:defence own:open own:4bet own:call end:showdown result:won size:100+ stack:80-150 hand-river:overpair street:river', 'own:3bet before:squeeze'],
  ['a 4-bet that everybody folds to', { seats: 6, hero: 'UTG', cards: { UTG: 'QsQd' }, play: 'UTG r250, HJ r800, CO f, BTN f, SB f, BB f, UTG r2000, HJ f' }, 'pot:4bet own:open own:4bet result:won street:preflop end:fold', 'before:defence before:all-in own:call'],
  ['a set against two pair, with an overbet on the river', { seats: 6, hero: 'CO', cards: { CO: '3c3d', BB: 'KhQc' }, play: 'UTG f, HJ f, CO r250, BTN f, SB f, BB c | Kd3h8s | BB x, CO b200, BB c | Qh | BB x, CO b700, BB c | 5c | BB x, CO b4000, BB c' }, 'cards:small-pair hand-flop:three hand-river:three play:overbet play:own-overbet end:showdown result:won size:100+', 'play:bluff-caught play:own-bluff own:defend'],
  ['a bluff on the river is called', { seats: 6, hero: 'BB', cards: { CO: '7h6h', BB: 'AcTd' }, play: 'UTG f, HJ f, CO r250, BTN f, SB f, BB c | Ts8h2h | BB x, CO b300, BB c | Kc | BB x, CO b800, BB c | 2d | BB x, CO b1500, BB c' }, 'play:bluff-caught play:own-caught hand-flop:top-pair hand-turn:low-pair hand-river:low-pair result:won', 'play:own-bluff play:overbet'],
  ['the same from the other side', { seats: 6, hero: 'CO', cards: { CO: '7h6h', BB: 'AcTd' }, play: 'UTG f, HJ f, CO r250, BTN f, SB f, BB c | Ts8h2h | BB x, CO b300, BB c | Kc | BB x, CO b800, BB c | 2d | BB x, CO b1500, BB c' }, 'play:bluff-caught play:own-bluff play:own-cbet draw-flop:flush draw-flop:gutshot hand-river:nothing result:lost', 'play:own-caught'],
  ['a bet on the flop with nothing, and later nobody bets', { seats: 2, hero: 'BTN/SB', cards: { 'BTN/SB': '9c8c', BB: 'AhTd' }, play: 'BTN/SB r250, BB c | Kd4h2s | BB x, BTN/SB b300, BB c | 7d | BB x, BTN/SB x | 3h | BB x, BTN/SB x' }, 'end:showdown result:lost hand-river:nothing play:own-cbet', 'play:bluff-caught play:own-bluff play:own-caught'],
  ['a bet on the river with nothing that wins all the same', { seats: 2, hero: 'BTN/SB', cards: { 'BTN/SB': 'Kh7d', BB: 'Jc9s' }, play: 'BTN/SB r250, BB c | Qd6s3h | BB x, BTN/SB x | 2c | BB x, BTN/SB x | Th | BB x, BTN/SB b300, BB c' }, 'end:showdown result:won hand-river:nothing', 'play:bluff-caught play:own-bluff play:own-caught'],
  ['a bet on the river with a pair that loses', { seats: 2, hero: 'BB', cards: { 'BTN/SB': 'KhQd', BB: 'Kd7s' }, play: 'BTN/SB r250, BB c | Ks7h3h | BB x, BTN/SB x | 2c | BB x, BTN/SB x | Th | BB x, BTN/SB b300, BB c' }, 'end:showdown result:won hand-river:two-pair', 'play:bluff-caught play:own-bluff play:own-caught'],
  ['another player calls the bluff', { seats: 3, hero: 'SB', cards: { BTN: '9c8c', SB: '6h5h', BB: 'KcQd' }, play: 'BTN r250, SB c, BB c | Kd4h2s | SB x, BB x, BTN b300, SB c, BB c | 7d | SB x, BB x, BTN x | 3d | SB x, BB x, BTN b900, SB f, BB c' }, 'end:showdown result:lost play:bluff-caught', 'play:own-bluff play:own-caught play:own-cbet'],
  ['nobody knows the cards of the bettor', { seats: 6, hero: 'BB', cards: { BB: 'AcTd' }, wins: 'BB', play: 'UTG f, HJ f, CO r250, BTN f, SB f, BB c | Ts8h2h | BB x, CO b300, BB c | Kc | BB x, CO b800, BB c | 2d | BB x, CO b1500, BB c' }, 'end:showdown result:won', 'play:bluff-caught play:own-caught'],
  ['a split pot in which everybody plays the shared cards', { seats: 2, hero: 'BB', cards: { 'BTN/SB': '2c3d', BB: '4h5s' }, play: 'BTN/SB c, BB x | AsKdQh | BB x, BTN/SB x | Jc | BB x, BTN/SB x | Ts | BB x, BTN/SB x' }, 'result:even hand-river:nothing end:showdown pot:limped high:A form:connected', 'hand-river:straight draw-turn:gutshot draw-turn:straight'],
  ['four on the flop', { seats: 8, hero: 'SB', cards: { SB: 'As5s' }, play: 'UTG f, UTG+1 r250, MP c, HJ f, CO f, BTN c, SB c, BB f | Ks9s4s | SB x, UTG+1 x, MP x, BTN x | 2d | SB b900, UTG+1 f, MP f, BTN f' }, 'players:8 flop:4 way:multiway suits:one cards:ace-suited hand-flop:flush own:call own:defend before:defence street:turn', 'before:squeeze play:overbet draw-flop:flush'],
  ['a straddle is no raise', { seats: 5, hero: 'CO', straddle: 200, cards: { CO: 'Jh9h' }, play: 'CO c, BTN f, SB f, BB c, UTG x | 2c7d9s | BB x, UTG x, CO b500, BB f, UTG f' }, 'pot:limped own:limp cards:gappers hand-flop:top-pair flop:3 high:low', 'pot:raised own:call own:isolate play:own-cbet play:overbet'],
  ['a raise on the flop larger than the pot', { seats: 2, hero: 'BTN/SB', cards: { 'BTN/SB': 'AhKh' }, play: 'BTN/SB r250, BB c | Qh7h2h | BB b200, BTN/SB r1500, BB f' }, 'play:overbet play:own-overbet hand-flop:flush position:BTN/SB', 'play:check-raise play:own-check-raise play:own-cbet'],
  ['a raise that is smaller than the pot with the call in it', { seats: 2, hero: 'BTN/SB', cards: { 'BTN/SB': 'AhKh' }, play: 'BTN/SB r300, BB c | Qh7h2h | BB b300, BTN/SB r1400, BB f' }, 'hand-flop:flush result:won size:10-25', 'play:overbet play:own-overbet play:check-raise'],
  ['an all-in that is larger than the pot, but the other one has only a little', { seats: 2, hero: 'BTN/SB', stacks: { BB: 600 }, cards: { 'BTN/SB': 'AhKh', BB: 'QsJd' }, play: 'BTN/SB r250, BB c | Qh7h2h | BB x, BTN/SB b9750, BB c | 3h | | 4c' }, 'result:won hand-turn:flush', 'play:overbet play:own-overbet'],
  ['the hero folds a blind', { seats: 6, hero: 'SB', cards: { SB: '8d8c', BB: 'AhQh', CO: 'JcJd' }, play: 'UTG f, HJ f, CO r250, BTN f, SB f, BB c | 8h8s2c | BB x, CO x | 3c | BB x, CO x | 4d | BB x, CO x' }, 'own:fold result:lost cards:middle-pair pot:raised end:showdown', 'hand-flop:four hand-flop:three own:defend'],
  ['three of a kind on the table, and a pair that makes a full house', { seats: 2, hero: 'BB', cards: { BB: '6c6d', 'BTN/SB': 'AcQd' }, play: 'BTN/SB r300, BB c | 9c9d9h | BB x, BTN/SB x | 2s | BB x, BTN/SB x | 4s | BB b400, BTN/SB c' }, 'hand-flop:full-house form:pair own:defend result:won cards:middle-pair', 'hand-flop:low-pair play:bluff-caught'],
  ['no hero', { seats: 3, hero: null, cards: { BTN: 'AhAd', BB: '7s7c', SB: '2c2d' }, play: 'BTN r250, SB c, BB c | KhQd5s | SB x, BB x, BTN x | 2h | SB b500, BB f, BTN c | 9c | SB b1000, BTN c' }, 'pot:raised flop:3 way:multiway high:K end:showdown before:defence', 'result:won position:BTN own:open cards:big-pair hand-flop:overpair stack:80-150'],
  ['the last bet is not called', { seats: 2, hero: 'BB', cards: { BB: '4c4d', 'BTN/SB': 'KcJd' }, play: 'BTN/SB r250, BB c | AhTs3d | BB x, BTN/SB b300, BB c | 8c | BB x, BTN/SB x | 2s | BB b900, BTN/SB r3000, BB f' }, 'hand-flop:low-pair result:lost end:fold street:river', 'end:showdown play:bluff-caught play:own-check-raise play:check-raise'],
  ['a hand that is not finished', { seats: 6, hero: 'CO', cards: { CO: 'QhJh' }, unfinished: true, play: 'UTG f, HJ r250' }, 'pot:raised cards:high-suited position:CO review:none street:preflop', 'result:lost result:even result:won end:fold end:showdown pot:walk'],
]
for (const [about, o, want, wrong] of WRITTEN) test('by hand: ' + about, () => { const h = hand(o), marks = all(h, h.hero); for (const m of (want + ' ' + wrong).split(' ')) assert.ok(MARKS.has(m), m); assert.deepEqual(want.split(' ').filter((m) => !marks.includes(m)), [], 'missing; there are ' + marks.join(' ')); assert.deepEqual(wrong.split(' ').filter((m) => marks.includes(m)), [], 'too much') })

test('the largest mistake of a review, and names that can be read without their group', () => {
  const h = hand(WRITTEN[0][1]); for (const [worst, mark] of [[null, 'none'], ['clean', 'clean'], ['small', 'small'], ['big', 'big']]) assert.ok(all(h, h.hero, worst).includes('review:' + mark))
  const names = [...MARKS.values()].map((m) => m.name); assert.equal(new Set(names).size, names.length); assert.ok([...MARKS.keys()].every((m) => /^[a-z-]+:[\w+/-]+$/.test(m)))
})
