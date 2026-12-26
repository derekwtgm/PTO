'use strict'
// Ranges: which hands a player can have, each with a weight from 0 to 1. As text ("QQ+, AKs:0.5, A5s-A2s, KhQh, 30%"), as 1,326 numbers for
// the pairs of cards, and as 169 numbers for the fields of the chart. Also the numbers and names of cards and hands for the whole library.
const { refusal } = require('../http.js')

const RANKS = '23456789TJQKA', SUITS = 'cdhs', COMBOS = 1326, CLASSES = 169, LONGEST = 40000
const HELP = 'Write hands like QQ+, AKs, AJo+, A5s-A2s, 76s-54s, AhKd or 30%, with commas between them.'
/** The 169 kinds of hands from the one that wins most often against any other hand to the one that wins least (exact: all boards, solver/equity541.cpp). */
const ORDER = ('AA KK QQ JJ TT 99 88 AKs 77 AQs AJs AKo ATs AQo AJo KQs 66 A9s ATo KJs A8s KTs KQo A7s A9o KJo 55 QJs K9s A5s A6s A8o KTo QTs A4s A7o K8s A3s QJo K9o A5o A6o Q9s K7s JTs A2s QTo 44 A4o K6s K8o Q8s A3o K5s J9s Q9o JTo K7o A2o K4s Q7s K6o K3s T9s J8s 33 Q6s Q8o K5o J9o K2s Q5s T8s K4o J7s Q4s Q7o T9o J8o K3o Q6o Q3s ' +
  '98s T7s J6s K2o 22 Q2s Q5o J5s T8o J7o Q4o 97s J4s T6s J3s Q3o 98o 87s T7o J6o 96s J2s Q2o T5s J5o T4s 97o 86s J4o T6o 95s T3s 76s J3o 87o T2s 85s 96o J2o T5o 94s 75s T4o 93s 86o 65s 84s 95o T3o 92s 76o 74s T2o 54s 85o 64s 83s 94o 75o 82s 73s 93o 65o 53s 63s 84o 92o 43s 74o 72s 54o 64o 52s 62s 83o 42s 82o 73o 53o 63o 32s 43o 72o 52o 62o 42o 32o').split(' ')

// ---- numbers and names (docs/design-6.14.md 1): a card is rank x 4 + suit

/** "Ah" -> 50; also "10h", "AH" and the signs of the suits. null when it is no card. */
function cardOf(text) {
  const t = String(text).trim().replace(/^10/, 'T').replace(/[♣♦♥♠]/, (x) => SUITS['♣♦♥♠'.indexOf(x)]), r = RANKS.indexOf(t.charAt(0).toUpperCase()), s = SUITS.indexOf(t.charAt(1).toLowerCase())
  return t.length === 2 && r >= 0 && s >= 0 ? r * 4 + s : null
}
const nameOfCard = (card) => RANKS[card >> 2] + SUITS[card & 3]
const comboOf = (a, b) => (a > b ? a * (a - 1) / 2 + b : b * (b - 1) / 2 + a)
const CARDS = []; for (let x = 1; x < 52; x++) for (let y = 0; y < x; y++) CARDS.push([x, y])
/** The two cards of a combo, the higher number first. */
const cardsOf = (combo) => CARDS[combo].slice()
/** The number of a kind of hand: high x 13 + low for pairs and hands of one suit, low x 13 + high for the others. */
const kind = (a, b, suited) => (a === b || suited ? Math.max(a, b) * 13 + Math.min(a, b) : Math.min(a, b) * 13 + Math.max(a, b))
const CLASS = CARDS.map(([x, y]) => kind(x >> 2, y >> 2, (x & 3) === (y & 3))), classOf = (combo) => CLASS[combo]
const MEMBERS = Array.from({ length: CLASSES }, () => []); CLASS.forEach((c, combo) => MEMBERS[c].push(combo))
/** "AKs", "AKo", "AA" */
function nameOf(c) { const a = Math.floor(c / 13), b = c % 13; return a === b ? RANKS[a] + RANKS[a] : RANKS[Math.max(a, b)] + RANKS[Math.min(a, b)] + (a > b ? 's' : 'o') }

const cut = (x, digits = 3) => Math.round(x * 10 ** digits) / 10 ** digits
const sum = (list) => list.reduce((a, b) => a + b, 0)

// ---- text to weights

/** The kinds of hands of the first so many percent of all pairs of cards, in the order of ORDER; the last kind counts when more than half of it is wanted. */
function best(percent) { let left = COMBOS * percent / 100; const out = []; for (const name of ORDER) { const n = name.length === 2 ? 6 : name[2] === 's' ? 4 : 12; if (left < n / 2) break; left -= n; out.push(classNamed(name)) } return out }
const classNamed = (name) => kind(RANKS.indexOf(name[0]), RANKS.indexOf(name[1]), name[2] === 's')

/** One piece without its weight -> the combos it means, or a sentence that says what is wrong. */
function combosOf(piece) {
  const t = piece.replace(/10/g, 'T').replace(/[♣♦♥♠]/g, (x) => SUITS['♣♦♥♠'.indexOf(x)]), all = (classes) => classes.flatMap((c) => MEMBERS[c])
  if (/^(random|any|all)$/i.test(t)) return CARDS.map((_, i) => i)
  const share = /^(\d+(?:\.\d+)?)%$/.exec(piece); if (share) return share[1] > 0 && share[1] <= 100 ? all(best(Number(share[1]))) : 'must be more than 0% and not more than 100%.'
  const two = /^([2-9tjqka])([cdhs])([2-9tjqka])([cdhs])$/i.exec(t)
  if (two) { const a = cardOf(two[1] + two[2]), b = cardOf(two[3] + two[4]); return a === b ? 'has the same card twice.' : [comboOf(a, b)] }
  const m = /^([2-9tjqka])([2-9tjqka])([so]?)(?:(\+)|-([2-9tjqka])([2-9tjqka])([so]?))?$/i.exec(t); if (!m) return 'is no hand. ' + HELP
  const rank = (x) => RANKS.indexOf(x.toUpperCase()), hand = (a, b, s) => ({ high: Math.max(rank(a), rank(b)), low: Math.min(rank(a), rank(b)), s: s.toLowerCase() }), from = hand(m[1], m[2], m[3]), pair = from.high === from.low, to = m[5] ? hand(m[5], m[6], m[7]) : null
  if ((pair && from.s) || (to && to.high === to.low && to.s)) return 'is a pair, and a pair has neither "s" nor "o" behind it.'
  const list = [], add = (high, low) => list.push([high, low])
  if (to) {
    if ((to.high === to.low) !== pair || to.s !== from.s) return 'has two ends of different kinds. ' + HELP
    const [up, down] = from.high > to.high || (from.high === to.high && from.low >= to.low) ? [from, to] : [to, from]
    if (pair) for (let r = up.high; r >= down.high; r--) add(r, r)
    else if (up.high === down.high) for (let r = up.low; r >= down.low; r--) add(up.high, r)
    else if (up.high - up.low === down.high - down.low) for (let r = up.high; r >= down.high; r--) add(r, r - up.high + up.low)
    else return 'has two ends that do not belong together. Both need the same high card (A5s-A2s) or the same distance (76s-54s).'
  } else if (m[4] && pair) for (let r = from.high; r < 13; r++) add(r, r)
  else if (m[4] && from.high - from.low === 1) for (let r = from.high; r < 13; r++) add(r, r - 1)      // the lower card cannot go up any more, so both do: 76s+ is 76s, 87s, 98s and so on
  else if (m[4]) for (let r = from.low; r < from.high; r++) add(from.high, r)
  else add(from.high, from.low)
  return all(list.flatMap(([high, low]) => (high === low ? [kind(high, low)] : from.s ? [kind(high, low, from.s === 's')] : [kind(high, low, true), kind(high, low, false)])))
}

/**
 * Text -> { weights (1,326 numbers from 0 to 1), classes (169: the mean weight of each kind), text (tidy), hands (how many, with their weights), percent (of all hands) }.
 * A later piece counts more than an earlier one: "QQ+, KK:0.5". empty: may there be no hand at all?
 */
function readRange(text, { empty = false } = {}) {
  const no = (message) => { throw refusal(400, 'bad-range', message) }, weights = Array(COMBOS).fill(0)
  if (typeof text !== 'string') no('The program did not understand this range. ' + HELP)
  if (text.length > LONGEST) no('This range is too long.')
  const pieces = text.replace(/[\u2010-\u2015\u2212]/g, '-').replace(/\s+/g, ' ').replace(/ ?([:=@-]) ?/g, '$1').replaceAll(' %', '%').split(/[ ,;]+/).filter(Boolean)      // the spaces first: a search for them must not begin again at each of them
  for (const [i, piece] of pieces.entries()) {
    const at = '"' + piece.slice(0, 30) + '" (piece ' + (i + 1) + ') ', [what, weight, more] = piece.split(/[:=@]/), amount = weight === undefined ? 1 : /^(\d+(\.\d+)?|\.\d+)%?$/.test(weight) ? parseFloat(weight) / (weight.endsWith('%') || parseFloat(weight) > 1 ? 100 : 1) : NaN
    if (more !== undefined || !(amount >= 0 && amount <= 1)) no(at + 'has a wrong weight. Write a number from 0 to 1 behind the colon, like AKs:0.5, or a percentage, like AKs:50%.')
    const combos = combosOf(what); if (typeof combos === 'string') no(at + combos)
    for (const c of combos) weights[c] = cut(amount)
  }
  if (!empty && !weights.some((w) => w > 0)) no('This range has no hands. ' + HELP)
  return about(weights)
}
function about(weights) { const hands = sum(weights); return { weights, classes: MEMBERS.map((list) => cut(sum(list.map((c) => weights[c])) / list.length)), text: writeRange(weights), hands: cut(hands, 1), percent: cut(hands / COMBOS * 100, 1) } }

// ---- weights to text

/** The shortest usual text for 1,326 weights. Reading it gives the same weights again (to three digits). */
function writeRange(list) {
  const weights = Array.from(list, (w) => cut(Math.min(1, Math.max(0, Number(w) || 0)))), out = [], with_ = (what, w) => out.push(what + (w === 1 ? '' : ':' + w))
  if (weights.length !== COMBOS) throw new Error('A range has 1,326 weights')
  if (weights.every((w) => w === weights[0])) return weights[0] ? 'random' + (weights[0] === 1 ? '' : ':' + weights[0]) : ''
  // the weight of each kind of hand: that of most of its pairs of cards, when it is shorter to name the others one by one; else the pairs of cards are all named
  const single = [], of = MEMBERS.map((members) => {
    const count = new Map(); for (const c of members) count.set(weights[c], (count.get(weights[c]) || 0) + 1)
    if (count.size === 1) return weights[members[0]]
    const [most, n] = [...count].reduce((a, b) => (b[1] > a[1] || (b[1] === a[1] && b[0] > a[0]) ? b : a)), usual = most > 0 && members.length - n + 1 < members.length - (count.get(0) || 0) ? most : 0
    for (const c of members) if (weights[c] !== usual) single.push(c)
    return usual
  })
  const left = [], name = (high, low, s) => nameOf(kind(high, low, s === 's'))
  /** Neighbours with the same weight in a line of kinds, from the best to the worst: calls back with the first and the last of each run. */
  const runs = (line, fn) => { for (let i = 0; i < line.length;) { let j = i; while (j + 1 < line.length && line[j + 1].w === line[i].w) j++; if (line[i].w > 0) fn(line[i], line[j], j - i + 1, i === 0); i = j + 1 } }
  runs(Array.from({ length: 13 }, (_, i) => ({ r: 12 - i, w: of[kind(12 - i, 12 - i)] })), (a, b, n, top) => with_(n === 1 ? name(a.r, a.r) : top ? name(b.r, b.r) + '+' : name(a.r, a.r) + '-' + name(b.r, b.r), a.w))
  for (const s of ['s', 'o']) {
    const alone = new Map()
    for (let high = 12; high > 0; high--) runs(Array.from({ length: high }, (_, i) => ({ low: high - 1 - i, w: of[kind(high, high - 1 - i, s === 's')] })), (a, b, n, top) => {
      if (n === 1) alone.set(high + '/' + a.low, { high, low: a.low, w: a.w }); else left.push([high, a.low, top ? name(high, b.low, s) + '+' : name(high, a.low, s) + '-' + name(high, b.low, s), a.w, s])
    })
    // single kinds that go down together, three or more: 76s-54s
    for (const x of alone.values()) {
      let n = 1; while (alone.get((x.high - n) + '/' + (x.low - n))?.w === x.w) n++
      if (x.used) continue
      if (n > 2) for (let i = 1; i < n; i++) alone.get((x.high - i) + '/' + (x.low - i)).used = true
      left.push([x.high, x.low, name(x.high, x.low, s) + (n > 2 ? '-' + name(x.high - n + 1, x.low - n + 1, s) : ''), x.w, s])
    }
  }
  for (const s of ['s', 'o']) for (const [, , what, w] of left.filter((x) => x[4] === s).sort((a, b) => b[0] - a[0] || b[1] - a[1])) with_(what, w)
  for (const c of single.sort((a, b) => b - a)) { const [x, y] = CARDS[c]; with_(nameOfCard(x) + nameOfCard(y), weights[c]) }
  return out.join(', ')
}

// ---- ranges that are kept

/** Examples to begin with. They are made by hand or follow from ORDER; none of them says how somebody should play. */
const READY = [
  ['The best 10% against any hand', '10%'], ['The best 20% against any hand', '20%'], ['The best 35% against any hand', '35%'], ['The best 50% against any hand', '50%'], ['All pairs', '22+'], ['Two cards T or higher', 'TT+, ATs+, KTs+, QTs+, JTs, ATo+, KTo+, QTo+, JTo'],
  ['An ace and any card of the same suit', 'A2s+'], ['Neighbours of one suit', 'JTs-54s'], ['A careful first raise', '88+, ATs+, KQs, AJo+, KQo'], ['A loose first raise', '22+, A2s+, K8s+, Q8s+, J8s+, T8s+, 97s+, 86s+, 75s+, 64s+, 54s, A8o+, KTo+, QTo+, JTo'],
  ['A careful raise after a raise', 'QQ+, AKs, AKo'], ['Strong hands and some bluffs', 'JJ+, AQs+, AKo, A5s-A2s:0.5, 76s-54s:0.25'],
].map(([name, text], i) => ({ id: 'ready-' + (i + 1), name, ready: true, ...(({ text: tidy, percent }) => ({ text: tidy, percent }))(readRange(text)) }))
const LONG = { name: 80 }, tidy = (name) => name.replace(/\s+/g, ' ').trim()

function create(ctx) {
  const store = ctx.store('ranges', { most: 500, what: 'ranges' }), bad = () => { throw refusal(400, 'bad-request', 'The program did not understand this request. Reload the page and try again.') }, no = (code, message, status = 400) => { throw refusal(status, code, message) }
  const list = () => [...store.list().map(({ id, name, text, percent, at }) => ({ id, name, text, percent, at })).sort((a, b) => a.name.localeCompare(b.name)), ...READY]
  const routes = {
    /** One's own ranges by name, then the examples of the app (ready: true). */
    'GET /api/library/ranges': () => ({ ranges: list() }),
    'POST /api/library/range/read': ({ text }) => { if (typeof text !== 'string') bad(); return readRange(text, { empty: true }) },
    /** A range with a name that is there already takes the place of the old one. */
    'POST /api/library/range/save': ({ name, text }) => {
      if (typeof name !== 'string' || typeof text !== 'string') bad()
      const title = tidy(name), same = (x) => x.name.toLowerCase() === title.toLowerCase(); if (!title) no('no-name', 'Give this range a name.'); if (title.length > LONG.name) no('too-long', 'This name is too long: ' + LONG.name + ' letters are possible.')
      if (READY.some(same)) no('ready-name', 'An example of the app has this name. Choose another one.', 409)
      const range = readRange(text), old = store.list().find(same), id = store.put({ ...(old && { id: old.id }), name: title, text: range.text, percent: range.percent, at: Date.now() })
      return { id, name: title, text: range.text, percent: range.percent, replaced: !!old }
    },
    'POST /api/library/range/delete': ({ id }) => { if (typeof id !== 'string') bad(); if (READY.some((r) => r.id === id)) no('ready', 'This is an example of the app and cannot be deleted.', 409); return { deleted: store.remove([id]) } },
  }
  return { routes, readRange, writeRange, comboOf, cardsOf, classOf, nameOf, cardOf, nameOfCard }
}

module.exports = { create, readRange, writeRange, about, comboOf, cardsOf, classOf, nameOf, cardOf, nameOfCard, kind, MEMBERS, ORDER, READY, COMBOS, CLASSES, RANKS, SUITS }
