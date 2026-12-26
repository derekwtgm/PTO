'use strict'
// Ranges as text and as numbers: every usual way to write one, both directions for thousands of chance ranges, what is wrong with a text, and the kept ranges.
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const { LIBRARY, folder, Luck, SENTENCE } = require('./helpers.js'), R = require(path.join(LIBRARY, 'ranges.js')), { valueOf } = require(path.join(LIBRARY, 'marks.js')), { createLibrary } = require(path.join(LIBRARY, 'index.js'))

const RANKS = '23456789TJQKA', names = (text) => R.readRange(text, { empty: true }).classes.flatMap((w, c) => (w > 0 ? [R.nameOf(c)] : [])).sort(), list = (text) => text.split(' ').filter(Boolean).sort()
/** The kind of two cards in words, found without the numbers of ranges.js. */
const wordOf = (a, b) => { const [x, y] = [a, b].sort((p, q) => q - p).map((c) => RANKS[Math.floor(c / 4)]); return x === y ? x + y : x + y + (a % 4 === b % 4 ? 's' : 'o') }

test('the numbers of cards, pairs of cards and kinds of hands are those of the solver', () => {
  assert.deepEqual(['2c', 'Ah', 'As', 'Td', '10h', 'kS', 'Q♥', '9♣'].map(R.cardOf), [0, 50, 51, 33, 34, 47, 42, 28]); for (const wrong of ['', 'A', '1h', 'Ax', 'Ahh', 'hA', null, 5]) assert.equal(R.cardOf(wrong), null, String(wrong)); for (let c = 0; c < 52; c++) assert.equal(R.cardOf(R.nameOfCard(c)), c)
  const count = Array(169).fill(0); let combo = 0; for (let x = 1; x < 52; x++) for (let y = 0; y < x; y++) { assert.equal(R.comboOf(x, y), combo); assert.equal(R.comboOf(y, x), combo); assert.deepEqual(R.cardsOf(combo), [x, y]); assert.equal(R.nameOf(R.classOf(combo)), wordOf(x, y)); count[R.classOf(combo)]++; combo++ } assert.equal(combo, 1326)
  assert.deepEqual(['22', 'AA', 'AKs', 'AKo', '32s', '32o'].map((n) => count.findIndex((_, c) => R.nameOf(c) === n)), [0, 168, 167, 155, 13, 1]); for (let c = 0; c < 169; c++) assert.equal(count[c], { 2: 6, s: 4, o: 12 }[R.nameOf(c)[2] || 2])
})

test('every usual way to write hands', () => {
  for (const [text, want] of [
    ['AA', 'AA'], ['QQ+', 'QQ KK AA'], ['TT-77', 'TT 99 88 77'], ['77-TT', 'TT 99 88 77'], ['AK', 'AKs AKo'], ['AKs', 'AKs'], ['KAo', 'AKo'], ['ATs+', 'ATs AJs AQs AKs'], ['K9o+', 'K9o KTo KJo KQo'], ['AT+', 'ATs AJs AQs AKs ATo AJo AQo AKo'], ['AKs+', 'AKs'], ['JTs+', 'JTs QJs KQs AKs'],
    ['A5s-A2s', 'A5s A4s A3s A2s'], ['A2s-A5s', 'A5s A4s A3s A2s'], ['76s-54s', '76s 65s 54s'], ['54s-76s', '76s 65s 54s'], ['K9s-T6s', 'K9s Q8s J7s T6s'], ['QT-T8', 'QTs QTo J9s J9o T8s T8o'], ['aks, qq+;tt\n99', 'AKs QQ KK AA TT 99'], ['10 10 9', null], ['1010, A10s', 'TT ATs'], ['QQ - TT , AKs : 0.5', 'QQ JJ TT AKs'], ['A5s\u2013A3s 99 \u2014 88', 'A5s A4s A3s 99 88'], ['', ''], [' , ;', '']]) {
    if (want === null) { assert.throws(() => names(text), { code: 'bad-range' }); continue }
    assert.deepEqual(names(text), list(want), text)
  }
  for (const all of ['100%', 'random', 'ANY', 'all', '22+ 32s+ 32o+ 100%']) { assert.equal(R.readRange(all).hands, 1326); assert.equal(R.readRange(all).text, '100%') } assert.equal(R.readRange('random:0.5').text, '100%:0.5'); assert.equal(R.readRange('100%:0.5').hands, 663); const combos = (text) => R.readRange(text).weights.flatMap((w, c) => (w ? [R.cardsOf(c).map(R.nameOfCard).join('') + (w === 1 ? '' : ':' + w)] : []))
  assert.deepEqual(combos('AhKd'), ['AhKd']); assert.deepEqual(combos('KdAh:.25 2♣2♦'), ['2d2c', 'AhKd:0.25']); assert.deepEqual(combos('AhKd:50%, 3s2s:33.3%'), ['3s2s:0.333', 'AhKd:0.5']); assert.deepEqual(combos('AhKd:75'), ['AhKd:0.75']); assert.deepEqual(combos('AhKd:1'), ['AhKd']); assert.deepEqual(combos('AhKd@0.5 AsKs=1'), ['AhKd:0.5', 'AsKs'])
  // what comes later counts more
  const x = R.readRange('QQ+:0.5, KK, AhAd:0'); assert.deepEqual([x.classes[168], x.classes[154], x.classes[140]], [0.417, 1, 0.5]); assert.equal(x.hands, 11.5); assert.equal(x.percent, 0.9); assert.equal(x.weights.length, 1326); assert.equal(x.classes.length, 169)
})

test('so many percent: the kinds that win most often, in an order that chance confirms', () => {
  assert.equal(new Set(R.ORDER).size, 169); assert.deepEqual(names('0.4%'), ['AA']); assert.deepEqual(names('2%'), list('AA KK QQ JJ')); assert.deepEqual(names('2.1%'), list('AA KK QQ JJ TT')); let before = []; for (const p of [1, 5, 10, 20, 30, 50, 75, 90, 99]) { const now = names(p + '%'), { percent } = R.readRange(p + '%'); assert.ok(Math.abs(percent - p) < 0.5, p + ': ' + percent); assert.ok(before.every((n) => now.includes(n))); before = now }
  // hands that stand far apart in the order, tried out against chance hands on chance boards
  const luck = new Luck(17), share = (name) => { let won = 0; const n = 9000, combo = Array.from({ length: 1326 }, (_, c) => c).find((c) => R.nameOf(R.classOf(c)) === name), own = R.cardsOf(combo); for (let i = 0; i < n; i++) { const used = new Set(own); while (used.size < 9) used.add(luck.below(52)); const cards = [...used], a = valueOf([...own, ...cards.slice(4)]), b = valueOf(cards.slice(2)); won += a > b ? 1 : a === b ? 0.5 : 0 } return won / n }
  const shares = Array.from({ length: 12 }, (_, i) => share(R.ORDER[i * 15])); for (let i = 1; i < shares.length; i++) assert.ok(shares[i] < shares[i - 1], R.ORDER[i * 15] + ' ' + shares[i] + ' after ' + shares[i - 1])
})

test('weights to text and back: the same weights, for thousands of chance ranges', () => {
  const luck = new Luck(5), check = (weights) => { const text = R.writeRange(weights), again = R.readRange(text, { empty: true }); assert.deepEqual(again.weights, Array.from(weights), text); assert.equal(again.text, text, 'tidy text stays as it is'); return text }
  let longest = 0
  for (let i = 0; i < 2500; i++) {
    const w = Array(1326).fill(0), values = [1, 1, 1, 0.5, 0.25, 0.333, 0.001], how = i % 5
    if (how < 3) { for (let c = 0; c < 169; c++) if (luck.below(how + 2) === 0) { const x = how === 2 ? luck.of(values) : 1; for (const k of R.MEMBERS[c]) w[k] = x } } else if (how === 3) { for (let n = luck.below(40); n > 0; n--) w[luck.below(1326)] = luck.of(values) } else { const x = luck.of(values), from = luck.below(1326); for (let k = from; k < 1326; k++) w[k] = x; for (let n = luck.below(9); n > 0; n--) w[luck.below(1326)] = 0 }
    longest = Math.max(longest, check(w).length)
  }
  assert.ok(longest > 300); check(Array(1326).fill(0.7)); check(Array(1326).fill(0)); assert.equal(R.writeRange(Array(1326).fill(1)), '100%'); assert.equal(R.writeRange(Float64Array.from({ length: 1326 }, (_, c) => (c > 1300 ? 1.7 : NaN))).length > 5, true); const chance = check(Array.from({ length: 1326 }, () => luck.below(1000) / 1000)); assert.ok(chance.length < 40000, String(chance.length))
  for (const [text, tidy] of [['AKs AQs AJs ATs', 'ATs+'], ['A5s A4s A3s A2s', 'A5s-A2s'], ['54s 65s 76s', '76s-54s'], ['65s 76s', '76s, 65s'], ['KQo,AKs , 22+', '22+, AKs, KQo'], ['QQ,JJ', 'QQ-JJ'], ['AKs, AhKh:0', 'AKs, AhKh:0'], ['AKo:0.5', 'AKo:0.5'], ['AhKh,AsKs', 'AsKs, AhKh'], ['T9s-T7s', 'T7s+'], ['22+, 22+:0.5', '22+:0.5'], ['99-22, A9s+, 99-22', '99-22, A9s+']]) assert.equal(R.readRange(text).text, tidy, text)
})

test('what is wrong is said with the piece and where it stands', () => {
  for (const [text, words] of [['QQ+, AKx', /"AKx" \(piece 2\) is no hand\. Write hands like/], ['AsAs', /same card twice/], ['A5s-K2s', /same high card.*same distance/], ['A5s-A2o', /different kinds/], ['AK-QQ', /different kinds/], ['QQs', /neither "s" nor "o"/], ['QQs-TTs', /neither/], ['AA:2000', /wrong weight/], ['AA:-1', /./], ['AA:0.5:0.5', /wrong weight/], ['AA:', /wrong weight/], ['120%', /not more than 100%/], ['0%', /more than 0%/], ['A', /is no hand/], ['hello', /is no hand/], ['AKs++', /is no hand/], ['', /has no hands/], ['AA:0', /has no hands/], [null, /did not understand/], ['A'.repeat(50000), /too long/], ['x'.repeat(5000), /"x{30}" \(piece 1\)/]]) assert.throws(() => R.readRange(text), (e) => e.name === 'UserError' && e.code === 'bad-range' && e.status === 400 && SENTENCE.test(e.message) && words.test(e.message), String(text).slice(0, 40))
  assert.equal(R.readRange('', { empty: true }).percent, 0)
})

test('ranges are kept by name; the examples of the app are always there', async () => {
  const dir = folder('ranges'), lib = createLibrary({ dir }), ask = (address, x) => lib.routes[address](x), all = () => ask('GET /api/library/ranges').ranges, own = () => all().filter((r) => !r.ready); assert.equal(all().length >= 10, true); for (const r of all()) { assert.ok(r.id && r.name && r.ready); assert.equal(R.readRange(r.text).text, r.text); assert.equal(R.readRange(r.text).percent, r.percent) }
  const a = ask('POST /api/library/range/save', { name: ' My  opening ', text: 'aks, QQ+' }); assert.deepEqual([a.name, a.text, a.percent, a.replaced], ['My opening', 'QQ+, AKs', 1.7, false]); ask('POST /api/library/range/save', { name: 'Another', text: '22' }); assert.deepEqual(own().map((r) => r.name), ['Another', 'My opening'])
  const b = ask('POST /api/library/range/save', { name: 'MY OPENING', text: 'AA' }); assert.deepEqual([b.id, b.replaced], [a.id, true]); assert.deepEqual(own().map((r) => [r.name, r.text]), [['Another', '22'], ['MY OPENING', 'AA']]); assert.equal(lib.routes['GET /api/library']().counts.ranges, 2)
  const told = (code) => (e) => e.name === 'UserError' && e.code === code && SENTENCE.test(e.message); for (const [x, code] of [[{ name: '', text: 'AA' }, 'no-name'], [{ name: 'x'.repeat(81), text: 'AA' }, 'too-long'], [{ name: 'x', text: 'nothing' }, 'bad-range'], [{ name: 'x', text: '' }, 'bad-range'], [{ text: 'AA' }, 'bad-request'], [{ name: 'All pairs', text: 'AA' }, 'ready-name']]) assert.throws(() => ask('POST /api/library/range/save', x), told(code))
  assert.throws(() => ask('POST /api/library/range/delete', { id: all().at(-1).id }), told('ready')); assert.deepEqual(ask('POST /api/library/range/delete', { id: a.id }), { deleted: 1 }); assert.deepEqual(ask('POST /api/library/range/delete', { id: 'nobody' }), { deleted: 0 }); const x = ask('POST /api/library/range/read', { text: 'AA, KK:0.5' }); assert.deepEqual([x.weights.length, x.classes.length, x.text, x.hands, x.percent], [1326, 169, 'AA, KK:0.5', 9, 0.7]); assert.equal(ask('POST /api/library/range/read', { text: '' }).hands, 0)
  await lib.close(); const next = createLibrary({ dir }); assert.deepEqual(next.routes['GET /api/library/ranges']().ranges.filter((r) => !r.ready).map((r) => r.name), ['Another'])
})
