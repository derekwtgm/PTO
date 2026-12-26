'use strict'
// Hands from texts: the line-by-line form of many poker programs, in six wordings and with everything that can stand in between; what cannot be used is refused
// with its line and the reason. Hands as texts, as the app's own file and as a table, and all of that read again.
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const { LIBRARY, folder, Luck, hand, cards, plain, SENTENCE } = require('./helpers.js'), { FORMS, money } = require('./forms.js'), { play } = require('../core/hands.js'), { nobody } = require('../core/numbers.js')
const T = require(path.join(LIBRARY, 'text.js')), H = require(path.join(LIBRARY, 'hands.js')), { Store } = require(path.join(LIBRARY, 'store.js')), { complete, begin, strength } = require(path.join(LIBRARY, 'walk.js')), { createLibrary } = require(path.join(LIBRARY, 'index.js'))

const read = (text) => [...T.read(text)], one = (text) => { const list = read(text); assert.equal(list.length, 1, JSON.stringify(list.map((x) => x.reason))); assert.ok(list[0].made, 'line ' + list[0].line + ': ' + list[0].reason); return { ...list[0].made.hand, ...list[0].about, line: list[0].line } }
const open = (o = {}) => { const log = [], lib = createLibrary({ dir: folder('library'), log: (t) => log.push(t), ...o }); return Object.assign(lib, { log, hands: lib.parts.hands, ask: (address, x) => lib.routes[address](typeof x === 'string' ? new URLSearchParams(x) : x) }) }
/** The file that the library makes piece by piece: { name, type, text }. */
const saved = async (lib, query) => { const { name, type, data } = (await lib.ask('GET /api/library/export', query)).download; return { name, type, text: (await Array.fromAsync(data)).join('') } }
/** A reason: a sentence, which can begin with the name of a player. */
const REASON = /^\S[^\n{}<>]*[.?]$/, ODD = /undefined|NaN|\bnull\b|object|Infinity/
const told = (code) => (e) => e.name === 'UserError' && e.code === code && SENTENCE.test(e.message)

/** The played part of a hand in short form: "UTG f, HJ r250, BB c | Ah7c2d | …", and who won how much. */
const RANKS = '23456789TJQKA', SUITS = 'cdhs', card = (c) => RANKS[c >> 2] + SUITS[c & 3], LETTER = { fold: 'f', check: 'x', call: 'c' }
const story = (h) => ['preflop', 'flop', 'turn', 'river'].flatMap((s, i) => { const dealt = [0, 3, 4, 5][i]; if (h.board.length < dealt) return []; const list = h.actions.filter((a) => a.street === s).map((a) => a.position + ' ' + (LETTER[a.type] || 'r' + a.amount) + (a.allIn ? '!' : '')).join(', '); return [(i ? h.board.slice([0, 0, 3, 4][i], dealt).map(card).join('') + ': ' : '') + list] }).join(' | ')
const won = (h) => h.winners.map((w) => w.position + ' ' + w.amount).join(', '), stacks = (h) => h.players.map((p) => p.position + ' ' + p.before).join(', '), own = (h) => Object.fromEntries(h.players.filter((p) => p.cards).map((p) => [p.position, p.cards.map(card).join('')]))

const CASH = `Hand #123456789: Hold'em No Limit ($0.50/$1.00 USD) - 2024/01/15 20:15:30 ET
Table 'Somewhere VI' 6-max Seat #3 is the button
Seat 1: alice ($100.50 in chips)
Seat 2: bob ($98.20 in chips)
Seat 3: carol ($103 in chips)
Seat 4: dave ($100 in chips) is sitting out
alice: posts small blind $0.50
bob: posts big blind $1
*** HOLE CARDS ***
Dealt to alice [Ah Kd]
carol: raises $2 to $3
alice: calls $2.50
bob: folds
*** FLOP *** [7c 8h Ks]
alice: checks
carol: bets $4.20
alice: calls $4.20
*** TURN *** [7c 8h Ks] [2d]
alice: checks
carol: checks
*** RIVER *** [7c 8h Ks 2d] [3c]
alice: bets $10
carol: calls $10
*** SHOW DOWN ***
alice: shows [Ah Kd] (a pair of Kings)
carol: mucks hand
alice collected $33.65 from pot
*** SUMMARY ***
Total pot $35.40 | Rake $1.75
Board [7c 8h Ks 2d 3c]
Seat 1: alice (small blind) showed [Ah Kd] and won ($33.65) with a pair of Kings
Seat 2: bob (big blind) folded before Flop
Seat 3: carol (button) mucked [Qc Qs]`

const TOURNAMENT = `Hand #7: Tournament #99, $5+$0.50 USD Hold'em No Limit - Level XI (400/800) - 2023/07/01 18:00:00 CET [2023/07/01 12:00:00 ET]
Table '99 4' 9-max Seat #8 is the button
Seat 1: a (9,000 in chips)
Seat 3: b (2,350 in chips)
Seat 4: c (12,000 in chips)
Seat 8: d (5,100 in chips)
Seat 9: e (20,000 in chips)
Seat 10: f (700 in chips)
a: posts the ante 100
b: posts the ante 100
c: posts the ante 100
d: posts the ante 100
e: posts the ante 100
f: posts the ante 100
e: posts small blind 400
f: posts big blind 600 and is all-in
*** HOLE CARDS ***
Dealt to a [As Ad]
a: raises 1,000 to 1,800
b: raises 450 to 2,250 and is all-in
c: folds
d: raises 2,750 to 5,000 and is all-in
e: folds
a: calls 3,200
*** FLOP *** [2c 7d 9h]
*** TURN *** [2c 7d 9h] [Jc]
*** RIVER *** [2c 7d 9h Jc] [4s]
*** SHOW DOWN ***
f: shows [Js Jh] (three of a kind, Jacks)
a: shows [As Ad] (a pair of Aces)
d: shows [9c 9d] (three of a kind, Nines)
d collected 5,500 from side pot-2
b: shows [Kh Qh] (high card King)
d collected 4,950 from side pot-1
f collected 3,400 from main pot
b finished the tournament in 6th place
*** SUMMARY ***
Total pot 13,850 Main pot 3,400. Side pot-1 4,950. Side pot-2 5,500. | Rake 0
Board [2c 7d 9h Jc 4s]`

test('a cash game: everything that stands in the text, sums in cents, the cards that were only told at the end', () => {
  const h = one(CASH); assert.equal(story(h), 'BTN r300, SB c, BB f | 7c8hKs: SB x, BTN r420, SB c | 2d: SB x, BTN x | 3c: SB r1000, BTN c'); assert.equal(won(h), 'SB 3365'); assert.equal(stacks(h), 'SB 10050, BB 9820, BTN 10300'); assert.deepEqual(own(h), { SB: 'AhKd', BTN: 'QcQs' })
  assert.deepEqual([h.sb, h.bb, h.ante, h.rake, h.pot, h.dealer, h.hero, h.you, h.kind, h.origin, h.ref, h.showdown, h.text], [50, 100, 0, 175, 3540, 2, 0, null, 'cash', 'import', '123456789', true, 'SB wins 33.7 BB with a pair'])
  assert.deepEqual(h.unit, { factor: 100, sign: '$', grain: 1 }); assert.deepEqual(h.rules, { rakePercent: null, rakeCapBB: null }); assert.equal(h.playedAt, Date.UTC(2024, 0, 16, 1, 15, 30)); assert.deepEqual(h.players.map((p) => [p.seat, p.name, p.stack]), [[0, 'alice', 11695], [1, 'bob', 9720], [2, 'carol', 8580]])
  assert.equal(one(CASH.replace('Rake $1.75', 'Rake $1.25 | Jackpot $0.50')).rake, 175, 'what was taken besides the rake'); assert.match(read(CASH.replace('Rake $1.75', 'Rake $1.25'))[0].reason, /does not add up/)
})

test('a tournament: antes, a big blind that is not whole, three all-ins with side pots, a table with ten seats', () => {
  const h = one(TOURNAMENT); assert.equal(story(h), 'UTG r1800, HJ r2250!, CO f, BTN r5000!, SB f, UTG c | 2c7d9h:  | Jc:  | 4s: '); assert.equal(won(h), 'BTN 10450, BB 3400'); assert.equal(stacks(h), 'UTG 9000, HJ 2350, CO 12000, BTN 5100, SB 20000, BB 700')
  assert.deepEqual([h.sb, h.bb, h.ante, h.anteType, h.kind, h.hero, h.unit, h.dealer], [400, 800, 100, 'each', 'tournament', 0, undefined, 3]); assert.deepEqual(h.players.map((p) => p.seat), [0, 1, 2, 3, 4, 5], 'the seats 1 to 10 become 1 to 6'); assert.equal(h.playedAt, Date.UTC(2023, 6, 1, 16)); assert.deepEqual(h.rules, { rakePercent: 0, rakeCapBB: 0 })
  assert.deepEqual(own(h), { UTG: 'AsAd', HJ: 'KhQh', BTN: '9c9d', BB: 'JsJh' })
  for (const left of [/\*\*\* RIVER .*\n/, /\*\*\* (?:TURN|RIVER) .*\n/g, /\*\*\* (?:FLOP|TURN|RIVER) .*\n/g]) assert.deepEqual(plain(one(TOURNAMENT.replace(left, ''))), plain(h), 'the shared cards that nobody has bet on stand only at the end')
  assert.match(read(TOURNAMENT.replace(/\*\*\* RIVER .*\n/, '').replace('Board [2c 7d 9h Jc 4s]', 'Board [2c 7d 9h Qc 4s]'))[0].reason, /cards of the river are missing/)
})

test('two players; a straddle; everybody folds; nobody called; the button at an empty seat', () => {
  const two = one(`Hand #5: Hold'em No Limit (5/10) - 2024/01/15 20:15:30 UTC\nTable 'x' 2-max Seat #4 is the button\nSeat 4: a (1000 in chips)\nSeat 6: b (900 in chips)\na: posts small blind 5\nb: posts big blind 10\n*** HOLE CARDS ***\na: raises 20 to 30\nb: folds\nUncalled bet (20) returned to a\na collected 20 from pot\na: doesn't show hand\n*** SUMMARY ***\nTotal pot 20 | Rake 0`)
  assert.deepEqual([story(two), won(two), two.showdown, two.hero, two.pot, two.rake, two.text, two.bb, two.unit], ['BTN/SB r300, BB f', 'BTN/SB 200', false, null, 400, 0, 'BTN/SB wins 2.0 BB', 100, { factor: 10, sign: '', grain: 10 }], 'chips are made small enough to divide a big blind')
  const straddled = one(`Hand #6: Hold'em No Limit (50/100)\nTable 'x' 6-max Seat #1 is the button\nSeat 1: a (10000)\nSeat 2: b (10000)\nSeat 3: c (10000)\nSeat 5: d (10000)\nb: posts small blind 50\nc: posts big blind 100\nd: posts straddle 200\n*** HOLE CARDS ***\na: folds\nb: folds\nc: calls 100\nd: checks\n*** FLOP *** [2c 3c 4c]\nc: checks\nd: bets 100\nc: folds\nUncalled bet (100) returned to d\nd collected 450 from pot`)
  assert.deepEqual([straddled.straddle, story(straddled), won(straddled)], [200, 'BTN f, SB f, BB c, UTG x | 2c3c4c: BB x, UTG r100, BB f', 'UTG 450'])
  const walked = one(`Hand #8: Hold'em No Limit (50/100)\nTable 'x' 6-max Seat #2 is the button\nSeat 1: a (10000)\nSeat 2: gone (3000) is sitting out\nSeat 3: b (10000)\nSeat 4: c (10000)\nb: posts small blind 50\nc: posts big blind 100\n*** HOLE CARDS ***\na: folds\nb: folds\nUncalled bet (50) returned to c\nc collected 100 from pot`)
  assert.deepEqual([story(walked), won(walked), walked.dealer, walked.players.length], ['BTN f, SB f', 'BB 100', 0, 3])
  // the player of the small blind has only the ante, so nobody pays this blind, and the button lies where nobody sits
  const none = one(`Hand #9: Hold'em No Limit (50/100 ante 10)\nTable 'x' 6-max Seat #5 is the button\nSeat 1: a (1000)\nSeat 2: b (10)\nSeat 3: c (1000)\na: posts the ante 10\nb: posts the ante 10 and is all-in\nc: posts the ante 10\nc: posts big blind 100\n*** HOLE CARDS ***\na: folds\nUncalled bet (100) returned to c\n*** FLOP *** [2c 3c 4c]\n*** TURN *** [2c 3c 4c] [9h]\n*** RIVER *** [2c 3c 4c 9h] [Jd]\n*** SHOW DOWN ***\nc: shows [Ah Ad]\nb: shows [Kh Kd]\nc collected 30 from pot`)
  assert.deepEqual([story(none), won(none), stacks(none), none.dealer, none.sb, none.ante, none.players.map((p) => p.blind)], ['BTN f | 2c3c4c:  | 9h:  | Jd: ', 'BB 30', 'BTN 1000, SB 10, BB 1000', 0, 50, 10, [0, 0, 100]])
})

test('money as it is written in many places', () => {
  /** The same small hand with other numbers: s small blind, b big blind, k stack, r raise to, w won. */
  const small = (head, s, b, k, r, back, w) => `Hand #5: Hold'em No Limit (${head}) - 2024/01/15 20:15:30 UTC\nTable 'x' 2-max Seat #1 is the button\nSeat 1: a (${k} in chips)\nSeat 2: b (${k} in chips)\na: posts small blind ${s}\nb: posts big blind ${b}\n*** HOLE CARDS ***\na: raises to ${r}\nb: folds\nUncalled bet (${back}) returned to a\na collected ${w} from pot`
  for (const [text, bb, stack, raise, unit] of [
    [['$0.50/$1.00', '$0.50', '$1', '$1,234.50', '$2.50', '$1.50', '$2'], 100, 123450, 250, { factor: 100, sign: '$', grain: 1 }],
    [['0.50€/1€', '0.50€', '1€', '1234.50€', '2.50€', '1.50€', '2€'], 100, 123450, 250, { factor: 100, sign: '€', grain: 1 }],
    [['0,50 €/1,00 €', '0,50 €', '1,00 €', '1.234,50 €', '2,50 €', '1,50 €', '2,00 €'], 100, 123450, 250, { factor: 100, sign: '€', grain: 1 }],
    [['£0.01/£0.02', '£0.01', '£0.02', '£2', '£0.06', '£0.04', '£0.04'], 20, 2000, 60, { factor: 1000, sign: '£', grain: 10 }],
    [['500/1,000', '500', '1,000', '25,000', '2,500', '1,500', '2,000'], 1000, 25000, 2500, undefined],
    [['500/1.000', '500', '1.000', '1.025.000', '2.500', '1.500', '2.000'], 1000, 1025000, 2500, undefined],
    [['500/1 000', '500', '1 000', '25 000', '2 500', '1 500', '2 000'], 1000, 25000, 2500, undefined],
    [['500/1\u00a0000', '500', '1\u00a0000', '1\u00a0025\u00a0000', '2\u00a0500', '1\u00a0500', '2\u00a0000'], 1000, 1025000, 2500, undefined],
    [['1/2', '1', '2', '200', '5', '3', '4'], 20, 2000, 50, { factor: 10, sign: '', grain: 10 }],
    [['0.001/0.002', '0.001', '0.002', '0.2', '0.005', '0.003', '0.004'], 20, 2000, 50, { factor: 10000, sign: '', grain: 10 }],
    [['US$0.50/US$1', 'US$0.50', 'US$1', 'US$99.05', 'US$2.50', 'US$1.50', 'US$2'], 100, 9905, 250, { factor: 100, sign: '$', grain: 1 }],
    [["₮5/₮10", '₮5', '₮10', "₮1'000", '₮25', '₮15', '₮20'], 1000, 100000, 2500, { factor: 100, sign: '₮', grain: 1 }],
  ]) { const h = one(small(...text)); assert.deepEqual([h.bb, h.sb * 2, h.players[0].before, h.actions[0].amount, h.unit, h.rake], [bb, bb, stack, raise, unit, 0], text[0]) }
  // chips that cannot be divided evenly, a jackpot beside the rake
  const shared = one(`Hand #RC12-7: Hold'em No Limit ($0.05/$0.10) - 2023/10/10 12:00:00\nTable 'x' 6-max Seat #1 is the button\nSeat 1: a ($10 in chips)\nSeat 2: b ($10 in chips)\nSeat 3: c ($10 in chips)\nb: posts small blind $0.05\nc: posts big blind $0.10\n*** HOLE CARDS ***\nDealt to a\nDealt to b [Ah Kd]\nDealt to c\na: raises $0.20 to $0.30\nb: folds\nc: calls $0.20\n*** FLOP *** [2c 3d 4h]\nc: checks\na: checks\n*** TURN *** [2c 3d 4h] [5s]\nc: checks\na: checks\n*** RIVER *** [2c 3d 4h 5s] [6c]\nc: checks\na: checks\n*** SHOWDOWN ***\nc: shows [8h 9h]\na: shows [Tc Jd]\nc collected $0.31 from pot\na collected $0.30 from pot\n*** SUMMARY ***\nTotal pot $0.65 | Rake $0.03 | Jackpot $0.01 | Tax $0`)
  assert.deepEqual([won(shared), shared.rake, shared.ref, shared.hero, shared.text], ['BTN 300, BB 310', 40, 'RC12-7', 1, 'BTN and BB share 6.1 BB with a straight'])
})

test('the first line of a hand: numbers, kinds of games, and when it was played', () => {
  const at = (text) => { const t = T.timeIn(text); return t === null ? null : new Date(t).toISOString().slice(0, 19) }
  for (const [text, want] of [['- 2024/01/15 20:15:30 ET', '2024-01-16T01:15:30'], ['2024/07/15 20:15:30 ET', '2024-07-16T00:15:30'], ['2024/01/16 2:15:30 CET [2024/01/15 20:15:30 ET]', '2024-01-16T01:15:30'], ['2023-11-15T10:00:00Z', '2023-11-15T10:00:00'], ['2023/11/15 10:00 UTC', '2023-11-15T10:00:00'], ['*** 15 11 2023 10:00:00 GMT', '2023-11-15T10:00:00'], ['11/15/2023 10:00:00 PM UTC', '2023-11-15T22:00:00'], ['15.11.2023 12:05:00 AM GMT', '2023-11-15T00:05:00'], ['15.11.2023, 10:00:00 UTC+1', '2023-11-15T09:00:00'],
    ['Wednesday, November 15, 10:00:00 ET 2023', '2023-11-15T15:00:00'], ['15 Nov 2023 at 10:00:00 UTC', '2023-11-15T10:00:00'], ['Nov 15, 2023 10:00:00 UTC', '2023-11-15T10:00:00'], ["Hold'em - 20:15:30 ET - 2024/01/15", '2024-01-16T01:15:30'], ['2023/06/15 10:00:00 UTC-3:30', '2023-06-15T13:30:00'],
    ['2024/01/15 20:15:30 ART', '2024-01-15T23:15:30'], ['2024/01/15 20:15:30 AWST', '2024-01-15T12:15:30'], ['2024/07/15 20:15:30 AKDT', '2024-07-16T04:15:30'], ['23:15:30 ART [2024/01/15 21:15:30 ET]', '2024-01-16T02:15:30'], ['2024/01/16 2:15:30 QQQ [2024/01/15 20:15:30 ET]', '2024-01-16T01:15:30'], ['2024/01/16 2:15:30 (2024/01/15 20:15:30 ET)', '2024-01-16T01:15:30'],
    ['2024-01-15T20:15:30+02:00', '2024-01-15T18:15:30'], ['2024-01-15T20:15:30.123+0200', '2024-01-15T18:15:30'], ['2024-01-15 20:15:30 -05:30', '2024-01-16T01:45:30'], ['2024-01-15T20:15:30-03', '2024-01-15T23:15:30'], ['2024/01/15 20:15:30 UTC+530', '2024-01-15T14:45:30'], ['2024/01/15 20:15:30.5 Z', '2024-01-15T20:15:30'], ['2024/02/30 10:00:00', null], ['nothing', null], ['$0.50/$1.00 10:00', null]]) assert.equal(at(text), want, text)
  const local = new Date(2024, 0, 15, 20, 15, 30).getTime(); for (const zone of ['', ' QQQ', '+99:00', ' UTC+44', ' [2024/01/15 21:15:30 QQQ]', ' - 2'] ) assert.equal(T.timeIn('2024/01/15 20:15:30' + zone), local, 'without a zone, or with one that nobody knows: the clock of this PC')
  for (const [name, zone] of Object.entries(T.ZONES)) assert.doesNotThrow(() => new Intl.DateTimeFormat('en-US', { timeZone: zone }), name)
  // [first lines, ref, kind]
  const body = CASH.split('\n').slice(1).join('\n'); for (const [head, ref, kind] of [["Hand #123-4-5: Hold'em No Limit ($0.50/$1)", '123-4-5', 'cash'], ['Game #12: $0.50/$1 - No Limit Hold\'em', '12', 'cash'], ['HandId: #1887-49-17 - Holdem no limit (0.50€/1€)', '1887-49-17', 'cash'], ['***** Hand History for Game 1234567 *****\n$100 USD NL Texas Hold\'em - Wednesday, November 15, 10:00:00 ET 2023', '1234567', 'cash'], ["Game #555 starts.\n\n#Game No : 555\n***** Hand History for Game 555 *****\nNL Hold'em $0.50/$1", '555', 'cash'],
    ['Hand ID: 77 NLHE $0.50/$1', '77', 'cash'], ['Hand no. 78 (NLH $0.50/$1)', '78', 'cash'], ['Hand 123456 - NL100 Holdem - $0.50/$1', '123456', 'cash'], ["Hand #9 - Holdem(No Limit) - $0.50/$1.00", '9', 'cash'], ["Hand #TM12: Tournament #1, Freeroll Hold'em No Limit - Level2(50/100)", 'TM12', 'tournament'], ["Hand #10: Sit & Go, Hold'em (50/100)", '10', 'tournament']]) { const h = one(head + '\n' + body); assert.deepEqual([h.ref, h.kind, story(h).slice(0, 8)], [ref, kind, 'BTN r300'], head) }
})

test('marks at the start, line ends of Windows, letters of two bytes, signs of the suits, what others write in between', () => {
  const same = JSON.stringify(plain(one(CASH))), lines = CASH.split('\n')
  for (const text of ['\ufeff' + CASH, lines.join('\r\n') + '\r\n', lines.join('\r'), '\n\n' + CASH + '\n\n\n', lines.map((x) => '   ' + x + '  ').join('\n'), '\ufffd\ufffd' + [...lines.join('\r\n')].map((c) => c + '\0').join(''), lines.map((x) => '\u200e' + x).join('\n')]) assert.equal(JSON.stringify(plain({ ...one(text), line: 1 })), same)
  assert.equal(JSON.stringify(plain(one(CASH.replaceAll(/\[([^\]]+)\]/g, (x) => x.replace(/h/g, '♥').replace(/d/g, '♦').replace(/c/g, '♣').replace(/s/g, '♠'))))), same); assert.equal(JSON.stringify(plain(one(CASH.replace('[Ah Kd]', '[HA, DK]').replace('*** FLOP *** [7c 8h Ks]', 'Flop: [ 7C, 8H, KS ]')))), same)
  const chat = CASH.replace('carol: raises', 'bob said, "hand #5 was nice, I fold"\ncarol has timed out\ndave leaves the table\nvisitor: folds\nalice: raises an eyebrow\ncarol: raises').replace('*** TURN', 'erin joins the table at seat #5 \nbob is disconnected \n*** TURN'); assert.equal(JSON.stringify(plain(one(chat))), same)
  assert.equal(one(CASH.replace('*** FLOP *** [7c 8h Ks]', '*** FLOP *** [7c 10h Ks]').replaceAll('[7c 8h Ks', '[7c 10h Ks')).board[1], cards('Th')[0])
  // several hands in one text, one of them twice; something in front that belongs to none
  const text = 'Hello,\nthese are my hands:\n\n' + CASH + '\n\n' + TOURNAMENT.replaceAll('\n', '\r\n') + '\r\n\r\n' + CASH, at = text.split(/\r?\n/).flatMap((x, i) => (x.startsWith('Hand #') ? [i + 1] : [])); assert.deepEqual(read(text).map((x) => [x.line, x.reason ?? x.about.ref]), [[1, 'This is not the beginning of a hand.'], [at[0], '123456789'], [at[1], '7'], [at[2], '123456789']])
  assert.deepEqual(read(CASH + '\n' + CASH).map((x) => [x.line, x.about?.ref]), [[1, '123456789'], [34, '123456789']], 'the same hand twice, without a line between them')
})

test('a raise with a single number: what other hands of the text show about it', () => {
  const start = (n) => `Hand #${n}: Hold'em No Limit (50/100) - 2024/01/15 20:15:30 UTC\nTable 'x' 6-max Seat #1 is the button\nSeat 1: a (5000)\nSeat 2: b (5000)\nSeat 3: c (5000)\nb: posts small blind 50\nc: posts big blind 100\n*** HOLE CARDS ***\na: folds\nb: raises 300\n`
  /** Nobody can tell from the first hand alone what b has bet. In the second one the call shows it: the number is the new bet, what was added, or what is on top of the last bet. */
  const unclear = (n) => start(n) + 'c: folds\nb collected 200 from pot', RAISES = 'The raises in this text can be meant in more than one way. Please compare the pot.', unsure = (text) => read(text).map((x) => { assert.deepEqual(x.notes, x.about.unsure ? [['raises', RAISES]] : []); return x.about.unsure === true }), clear = (n, call) => start(n) + `c: calls ${call}\n*** FLOP *** [2c 3c 4c]\nb: bets 100\nc: folds\nb collected ${200 + 2 * call} from pot`, raises = (text) => read(text).map((x) => x.made?.hand.actions[1].amount ?? x.reason)
  assert.deepEqual(raises(unclear(1)), [350], 'alone: the likeliest'); for (const [call, bet] of [[200, 300], [250, 350], [300, 400]]) { assert.deepEqual(raises(clear(1, call) + '\n\n' + unclear(2)), [bet, bet]); assert.deepEqual(raises([unclear(1), unclear(2), clear(3, call), unclear(4)].join('\n\n')), [bet, bet, bet, bet], 'also when the clear one comes later'); assert.deepEqual(unsure([unclear(1), unclear(2), clear(3, call), unclear(4)].join('\n\n')), [false, false, false, false]) }
  assert.deepEqual(raises([unclear(1), clear(2, 200), clear(3, 300), clear(4, 300), unclear(5)].join('\n\n')), [400, 300, 400, 400, 400], 'what most of them show')
  // nobody can tell: that is said, at the import and later at the hand itself
  assert.deepEqual(unsure(unclear(1)), [true]); assert.deepEqual(unsure([unclear(1), unclear(2)].join('\n\n')), [true, true]); assert.deepEqual(unsure([unclear(1), clear(2, 200), clear(3, 300), clear(4, 300), unclear(5)].join('\n\n')), [true, false, false, false, true], 'the others do not agree'); assert.deepEqual(unsure(clear(1, 300) + '\n\n' + unclear(2).replace('300', '4940')), [false, true], 'what the other one shows is not possible here')
  assert.deepEqual(unsure(unclear(1).replace('b: raises 300', 'b: raises 200 to 300')), [false]); assert.deepEqual(unsure(unclear(1) + '\nUncalled bet (200) returned to b'), [false], 'here the chips that nobody called show it')
})

test('what the user must know about hands that were read stands in the answer, and what is about one hand also beside this hand', async () => {
  const hand_ = (n, { date = '2024/01/15 20:15:30 UTC', raise = '200 to 300' } = {}) => `Hand #${n}: Hold'em No Limit (50/100) - ${date}\nTable 'x' 6-max Seat #1 is the button\nSeat 1: a (5000)\nSeat 2: b (5000)\nSeat 3: c (5000)\nb: posts small blind 50\nc: posts big blind 100\n*** HOLE CARDS ***\na: folds\nb: raises ${raise}\nc: folds\nb collected 200 from pot`
  const lib = open(), add = async (...list) => { const { ids, ...x } = await lib.ask('POST /api/library/import', { text: list.join('\n\n') }); assert.equal(x.skipped.length, 0); return { ids, notes: x.notes } }, RAISES = 'The raises in this text can be meant in more than one way. Please compare the pot.', CLOCK = 'The time zone of this text is not known. Its times were read as on the clock of this PC.'
  assert.equal((await add(hand_(1))).notes, undefined, 'nothing to say')
  const { ids: [id, other], notes } = await add(hand_(2, { raise: '300' }), hand_(3)); assert.deepEqual(notes, [{ about: 'raises', text: RAISES, hands: 1, line: 1 }]); assert.deepEqual(lib.ask('GET /api/library/hand', 'id=' + id).notes, [RAISES]); assert.equal(lib.ask('GET /api/library/hand', 'id=' + other).notes, undefined); assert.deepEqual([lib.hands.get(id).unsure, lib.hands.get(other).unsure], [true, undefined])
  // the mark is in the app's own file too
  const file = (await saved(lib, '')).text, again = open(), got = await again.ask('POST /api/library/import', { text: file }); assert.deepEqual([got.added, got.notes], [3, [{ about: 'raises', text: RAISES, hands: 1, line: file.split('\n').findIndex((x) => x.includes(id)) + 1 }]]); assert.equal(again.hands.get(id).unsure, true)
  // clocks and dates: once for the whole text
  assert.deepEqual((await add(hand_(4, { date: '2024/01/15 20:15:30 QQQ' }), hand_(5, { date: '2024/01/15 20:15:31' }), hand_(6))).notes, [{ about: 'zone', text: CLOCK, hands: 2, line: 1 }]); assert.deepEqual((await add(hand_(7, { date: '2024/01/15 20:15:30 QQQ', raise: '300' }))).notes, [{ about: 'raises', text: RAISES, hands: 1, line: 1 }, { about: 'zone', text: CLOCK, hands: 1, line: 1 }].reverse())
  assert.equal((await add(hand_(8, { date: '20:15:30 QQQ [2024/01/15 20:15:30 ET]' }), hand_(9, { date: '2024-01-15T20:15:30+02:00' }))).notes, undefined); assert.equal((await add(`Hand #10: Hold'em No Limit (50/100)\n` + hand_(10).split('\n').slice(1).join('\n'))).notes, undefined, 'a text without any time')
  const day = (x) => new Date(x.playedAt).toISOString().slice(0, 10), days = async (...dates) => { const { ids, notes = [] } = await add(...dates.map((date, i) => hand_(++days.n, { date: date + ' 12:00:00 UTC' }))); return [ids.map((x) => day(lib.hands.get(x))), notes.map((x) => x.text)] }; days.n = 100
  assert.deepEqual(await days('03/04/2023'), [['2023-04-03'], ['The date 03/04/2023 can be two days. The first number was taken as the day: 3 April 2023.']]); assert.deepEqual(await days('03-04-2023', '05-04-2023'), [['2023-04-03', '2023-04-05'], ['The date 03-04-2023 can be two days. The first number was taken as the day: 3 April 2023.']])
  assert.deepEqual(await days('15/04/2023'), [['2023-04-15'], []]); assert.deepEqual(await days('04/15/2023'), [['2023-04-15'], []]); assert.deepEqual(await days('04/04/2023'), [['2023-04-04'], []], 'the same day either way'); assert.deepEqual(await days('2023/03/04'), [['2023-03-04'], []]); assert.deepEqual(await days('03.04.2023'), [['2023-04-03'], []], 'with points the day is always the first')
  assert.deepEqual(await days('03/04/2023', '15/04/2023'), [['2023-04-03', '2023-04-15'], []], 'another date of the text shows it'); assert.deepEqual(await days('03/04/2023', '03/15/2023'), [['2023-03-04', '2023-03-15'], []]); assert.deepEqual(await days('03/04/2023', '03/15/2023', '16/04/2023'), [['2023-04-03', '2023-03-15', '2023-04-16'], ['The date 03/04/2023 can be two days. The first number was taken as the day: 3 April 2023.']], 'they do not agree'); assert.deepEqual(await days('03/15/2023', '03.04.2023'), [['2023-03-15', '2023-04-03'], []])
})

test('one hand that cannot be used costs only itself: free folds, sums that are no numbers, lists without end, and faults that nobody has thought of', async () => {
  const small = (n, play) => `Hand #${n}: Hold'em No Limit ($0.50/$1.00) - 2024/01/15 20:15:30 UTC\nTable 'x' 6-max Seat #1 is the button\nSeat 1: ann ($100 in chips)\nSeat 2: bob ($100 in chips)\nann: posts small blind $0.50\nbob: posts big blind $1\n*** HOLE CARDS ***\n${play}`, good = (n) => small(n, 'ann: folds\nUncalled bet ($0.50) returned to bob\nbob collected $1 from pot'), FREE = 'Somebody folds here although checking is free. Such a hand cannot be replayed.'
  /** Adds three hands with a bad one in the middle, and gives what is said about it: the line inside of this hand, and the reason. */
  let number = 0; const bad = async (text) => { const lib = open(), list = [good(++number), text, good(++number)].join('\n\n'), x = await lib.ask('POST /api/library/import', { text: list }); assert.deepEqual([x.added, x.same, x.skipped.length, lib.hands.count], [2, 0, 1, 2], JSON.stringify(x.skipped)); const [{ line, reason }] = x.skipped; assert.match(reason, REASON); assert.doesNotMatch(reason, ODD); assert.deepEqual(lib.log, []); return [line - good(1).split('\n').length - 1, reason] }
  assert.deepEqual(await bad(small(7, 'ann: calls $0.50\nbob: folds\nann collected $2 from pot')), [9, FREE]); assert.deepEqual(await bad(small(7, 'ann: calls $0.50\nbob: checks\n*** FLOP *** [2c 3d 4h]\nbob: folds\nann collected $2 from pot')), [11, FREE]); assert.deepEqual(await bad(small(7, 'ann: calls $0.50\nbob: checks\n*** FLOP *** [2c 3d 4h]\nbob: checks\nann: folds [Ah Kd]\nbob collected $2 from pot')), [12, FREE])
  for (const [line, words] of [['ann: raises [3d 7s]', /does not say how much this player bets here/], ['ann: raises to $2.172.17', /^The sum \$2\.172\.17 cannot be read\.$/], ['ann: raises $100 to $' + '9'.repeat(200), /^The sum \$9{29}… cannot be read\.$/], ['ann: raises $1 to $2.123456789', /^The sum \$2\.123456789 cannot be read\.$/], ['ann: raises $1 to $9999999999999', /^The sum \$9999999999999 is larger than the library can count\.$/], ['ann: raises $' + '1,'.repeat(900) + '1', /cannot be read/]]) { const [at, reason] = await bad(small(7, line + '\nbob: folds\nann collected $2 from pot')); assert.equal(at, 8, line.slice(0, 50)); assert.match(reason, words) }
  { const [at, reason] = await bad(small(7, 'ann: folds').replace('Seat 1: ann ($100 in chips)', 'Seat 1: ann ($100.' + '0'.repeat(150) + ' in chips)').replace('$0.50\nbob', '$0.50 and is all-in\nbob')); assert.equal(at, 3); assert.match(reason, /^The sum \$100\.0+… cannot be read\.$/) }
  // as JSON: the same words, and the hands behind it are read
  const lines = [good(1), good(2)].map((x) => T.writeJson({ ...read(x)[0].made.hand, ...read(x)[0].about })), one_ = JSON.parse(lines[0]), called = read(small(3, 'ann: calls $0.50\nbob: checks\n*** FLOP *** [2c 3d 4h]\nbob: bets $1\nann: folds\nUncalled bet ($1) returned to bob\nbob collected $2 from pot'))[0], fold = { ...JSON.parse(T.writeJson({ ...called.made.hand, ...called.about })) }; fold.actions = [...fold.actions.slice(0, 2), { ...fold.actions[2], type: 'fold', amount: 0 }]
  for (const [text, reason] of [[JSON.stringify(fold), FREE], [JSON.stringify({ ...one_, review: 1 }).replace('"review":1', '"review":' + '{"a":'.repeat(6000) + '1' + '}'.repeat(6000)), 'This hand is damaged: too many lists lie inside each other.'], [JSON.stringify({ ...one_, actions: Array(1001).fill(one_.actions[0]) }), 'There are more than 1,000 actions in this hand.'],
    ...[undefined, null, 'x', [], {}, 5, 0.5, 1e20, '0'].map((seat) => [JSON.stringify({ ...one_, actions: [{ ...one_.actions[0], seat }] }), 'This hand is damaged: an action has no player.'])]) { const lib = open(), x = await lib.ask('POST /api/library/import', { text: [text, ...lines].join('\n') }); assert.deepEqual([x.added, x.skipped], [2, [{ line: 1, reason }]]); assert.deepEqual(lib.log, []) }
  // a fault of the program in the middle of a text: a reason for this hand, and the log has the rest, but not for each of a thousand hands
  const { HandLedger } = require(path.join(LIBRARY, '../../engine/hand-ledger.js')), apply = HandLedger.prototype.apply, broken = (n) => small(n, 'ann: raises $1 to $2\nbob: folds\nUncalled bet ($1) returned to ann\nann collected $2 from pot'), lib = open()
  try { HandLedger.prototype.apply = function (a) { if (a.type === 'raise') throw new TypeError('something new'); return apply.call(this, a) }; const text = [good(1), ...Array.from({ length: 8 }, (_, i) => broken(10 + i)), good(2)].join('\n\n'), x = await lib.ask('POST /api/library/import', { text }); assert.equal(x.added, 2); assert.deepEqual(x.skipped, Array.from({ length: 8 }, (_, i) => ({ line: text.split('\n').findIndex((y) => y.startsWith('Hand #' + (10 + i) + ':')) + 1, reason: 'This hand cannot be read. The details are in the log.' }))) } finally { HandLedger.prototype.apply = apply }
  assert.equal(lib.log.length, 6); assert.match(lib.log[0], /^A hand of a text could not be read \(line 12\): TypeError: something new\n +at /); assert.equal(lib.log[5], 'There were 3 more hands like this in the same text')
  const log = [], dir = folder('fault'), odd = H.create({ log: (t) => log.push(t), store: (name, o) => { const store = new Store({ dir, name, ...o }), put = store.put.bind(store); let n = 0; store.put = (x) => { if (++n === 2) throw new RangeError('no room in a list'); return put(x) }; return store } }), three = await odd.routes['POST /api/library/import']({ text: [good(1), good(2), good(3)].join('\n\n') }); assert.deepEqual([three.added, three.skipped], [2, [{ line: 12, reason: 'This hand could not be added. The details are in the log.' }]]); assert.match(log[0], /line 12\): RangeError: no room in a list/); assert.equal(log.length, 1)
})

test('two equal blinds: in many wordings, as a text of the app and back, also when a player has not enough for one', async () => {
  const at = (head, small = '50', big = '50') => one(`Hand #5: Hold'em No Limit ${head} - 2024/01/15 20:15:30 UTC\nTable 'x' 6-max Seat #1 is the button\nSeat 1: a (1000)\nSeat 2: b (${small})\nSeat 3: c (1000)\nb: posts small blind ${small}${Number(small) < 1000 ? ' and is all-in' : ''}\nc: posts big blind ${big}\n*** HOLE CARDS ***\na: folds\n*** FLOP *** [2c 3c 4c]\n*** TURN *** [2c 3c 4c] [9h]\n*** RIVER *** [2c 3c 4c 9h] [Jd]\n*** SHOW DOWN ***\nc: shows [Ah Ad]\nb: shows [Kh Kd]\nc collected ${2 * small} from pot`)
  for (const head of ['(50/50)', '(50/50) 6/6 players', '50/50']) assert.deepEqual((({ sb, bb, players }) => [sb, bb, players[1].before])(at(head, '20')), [50, 50, 20], head); assert.deepEqual([at('(25/50)', '20').sb, at('1/1 (25/50)', '20').sb], [25, 25], 'other numbers are more likely the blinds')
  assert.equal(at('(25/50) 50/50', '20').sb, 25); assert.match(read(CASH.replace('$0.50/$1.00 USD', '6/6').replace('Seat 1: alice ($100.50 in chips)', 'Seat 1: alice ($0.30 in chips)').replace('alice: posts small blind $0.50', 'alice: posts small blind $0.30 and is all-in'))[0].reason, /not known how large the small blind is/, 'somebody has paid another big blind')
  // hands of the engine, with stacks that are often smaller than a blind
  const luck = new Luck(5), list = []; play({ config: { mode: 'tournament', seats: 4, stackBB: 10, ante: 'none', blinds: 'own', levels: [{ sb: 100, bb: 100, hands: 200 }] }, seed: 9, hands: 60, style: 'wild' }, (h) => list.push(h)); assert.ok(list.every((h) => h.sb === h.bb), 'equal blinds'); assert.ok(list.some((h) => h.players.some((p) => p.blind && p.blind < h.bb)), 'and players who have not enough')
  for (const h of list) { const [x] = read(T.writeText({ ...h, playedAt: 1766440000000, hero: luck.of(h.players).seat }, 5)); assert.ok(x.made, x.reason); assert.deepEqual([x.made.hand.sb, x.made.hand.bb, x.made.hand.players.map((p) => [p.before, p.stack]), x.made.hand.actions.length], [h.sb, h.bb, h.players.map((p) => [p.before, p.stack]), h.actions.length]) }
})

test('names can be anything', () => {
  for (const [a, b, c] of [['al', 'al ice', 'al ice: folds'], ['Seat 2', 'Seat 3', 'Seat 1'], ['raises 100', 'to 200', '$5'], ['(x)', '[y]', 'a (b) [c]'], ['x', 'x x', 'x x x'], ['Total', 'Board', 'Dealt to'], ['*** FLOP ***', '--', '1,500'], ['posts big blind 5', 'folds', 'checks'], ['Ünï 名前', '😀', '$$$ (5 in chips)']]) {
    const text = CASH.replaceAll('alice', '\u0001').replaceAll('bob', '\u0002').replaceAll('carol', '\u0003').replaceAll('\u0001', () => a).replaceAll('\u0002', () => b).replaceAll('\u0003', () => c), h = one(text)
    assert.deepEqual([h.players.map((p) => p.name), story(h), won(h), own(h).SB, h.hero], [[a, b, c], story(one(CASH)), 'SB 3365', 'AhKd', 0], a)
  }
  const none = one(CASH.replaceAll('alice', 'Player 1').replaceAll('bob', 'player 2').replaceAll('carol', 'Hero')); assert.deepEqual(none.players.map((p) => p.name), [undefined, undefined, 'Hero'], 'these are the names the app itself writes for nobody')
  const several = CASH.replace('Dealt to alice [Ah Kd]', 'Dealt to alice [Ah Kd]\nDealt to carol [Qc Qs]\nDealt to bob [2c 2s]'); assert.equal(one(several).hero, null, 'the cards of everybody: it is not said who has written this'); assert.equal(one(several.replaceAll('carol', 'Hero')).hero, 2); assert.equal(one(CASH.replaceAll('carol', 'carol [ME]')).hero, 2); assert.equal(one(CASH.replace('Dealt to alice [Ah Kd]', '')).hero, null)
})

test('what cannot be used is refused: the line and the reason', () => {
  /** Changes one line of a text (or puts others in its place) and gives what is said. */
  const wrong = (base, line, other) => { const lines = base.split('\n'); if (line) { assert.ok(lines[line - 1], 'line ' + line); lines.splice(line - 1, 1, ...(other === null ? [] : [other].flat())) } const list = read(lines.join('\n')); assert.equal(list.length, 1); assert.ok(!list[0].made, 'should be refused: ' + other); assert.match(list[0].reason, REASON); assert.doesNotMatch(list[0].reason, ODD); return [list[0].line, list[0].reason] }
  const head = (text) => CASH.split('\n')[0].replace(/Hold'em No Limit/, text)
  for (const [base, line, other, at, words] of [
    [CASH, 1, head('Omaha Pot Limit'), 1, /not Texas hold'em/], [CASH, 1, head("5 Card Omaha Hold'em No Limit"), 1, /not Texas hold'em/], [CASH, 1, head('Razz Limit'), 1, /not Texas hold'em/], [CASH, 1, head("6+ Hold'em No Limit"), 1, /not Texas hold'em/], [CASH, 1, head('No Limit'), 1, /not Texas hold'em/], [CASH, 1, head("Hold'em Pot Limit"), 1, /not no-limit/], [CASH, 1, head("Hold'em Limit"), 1, /not no-limit/], [CASH, 1, head("Hold'em FL"), 1, /not no-limit/],
    [CASH, 3, 'Seat 1: alice', 3, /chips of this player cannot be read/], [CASH, 4, 'Seat 1: bob ($98.20 in chips)', 4, /two players at this seat/], [CASH, 4, 'Seat 2: bob ($0 in chips)', 4, /has no chips/],
    [CASH, 7, null, 1, /Nobody pays the small blind/], [CASH, 8, null, 1, /Nobody pays the big blind/], [CASH, 7, 'alice: posts small & big blinds $1.50', 7, /missed blind/], [CASH, 8, ['bob: posts big blind $1', 'carol: posts dead blind $1'], 9, /missed blind/], [CASH, 7, 'alice: posts $0.50', 7, /not clear what this player pays/],
    [CASH, 2, "Table 'x' 6-max Seat #2 is the button", 7, /first player after the dealer button/], [CASH, 8, ['bob: posts big blind $1', 'carol: posts straddle $2'], 9, /straddle is not possible/], [CASH, 8, ['bob: posts big blind $1', 'bob: posts the ante $0.10', 'alice: posts the ante $0.10'], 1, /carol pays nothing as an ante here, but \$0\.10 would be right/],
    [CASH, 11, 'carol: raises $0.50 to $1.50', 11, /carol cannot raise to \$1\.50 here: possible is from \$2 to \$103\./], [CASH, 11, 'carol: raises $200 to $300', 11, /carol cannot raise to \$300/], [CASH, 11, 'carol: checks', 11, /carol cannot check here: \$1 must be called/], [CASH, 11, 'bob: folds', 11, /turn of carol here, not of bob/], [CASH, 11, null, 11, /turn of carol here, not of alice/], [CASH, 11, 'carol: raises $2 to $3 and is all-in', 11, /all-in in the text, but would have \$100 left/],
    [CASH, 12, 'alice: calls $3.50', 12, /alice calls \$3\.50, but \$2\.50 would be right/], [CASH, 13, null, 13, /flop comes too early: it is the turn of bob/], [CASH, 14, null, 14, /cards of the flop are missing|flop/], [CASH, 14, '*** FLOP *** [7c 8h Kx]', 14, /cards of the flop cannot be read/], [CASH, 14, '*** FLOP *** [7c 7c Ks]', 14, /cards of the flop cannot be read/], [CASH, 14, ['*** FLOP *** [7c 8h Ks]', '*** FLOP *** [7c 8h Ks]'], 15, /comes too early/], [CASH, 14, '*** FLOP *** [7c 8h Ah]', 14, /same card is in this hand twice/], [CASH, 26, 'carol: shows [Ah Qs] (high card)', 26, /same card is in this hand twice/], [CASH, 10, 'Dealt to alice [Ah Ah]', 10, /same card is in this hand twice/],
    [CASH, 14, '*** FIRST FLOP *** [7c 8h Ks]', 14, /more than once/], [CASH, 28, ['Hand was run twice', 'Total pot $35.40 | Rake $1.75'], 28, /more than once/], [CASH.replaceAll('bob', 'H'), 28, 'Hand was run twice', 28, /more than once/], [CASH, 15, 'alice: calls $4.20', 15, /alice cannot call here: there is no bet/], [CASH, 18, '*** RIVER *** [7c 8h Ks] [2d]', 18, /river does not belong here/], [CASH, 23, null, 22, /hand stops too soon: it is the turn of carol/], [CASH, 23, ['carol: calls $10', 'alice: checks'], 24, /action after the end/],
    [CASH, 27, 'alice collected $43.65 from pot', 27, /got \$43\.65, but there was only \$35\.40/], [CASH, 27, 'alice collected $20 from pot', 27, /does not add up: \$35\.40 was paid in, \$20 was won, and \$1\.75 was taken/], [CASH, 27, 'carol collected $33.65 from pot', 27, /did not go to the best hand/], [CASH, 27, 'bob collected $33.65 from pot', 27, /folded cannot win/], [CASH, 27, ['Uncalled bet ($5) returned to carol', 'alice collected $33.65 from pot'], 27, /\$0 was not called here, not \$5/], [CASH, 31, 'Seat 1: alice (small blind) showed [Ah Kh] and won', 31, /other cards than before/],
    [TOURNAMENT, 16, 'f: posts big blind 500 and is all-in', 16, /f is all-in in the text, but would have 100 left here/], [TOURNAMENT, 16, 'f: posts big blind 700', 16, /f pays 700 as a blind here, but 600 would be right/], [TOURNAMENT, 32, 'a collected 5,500 from side pot-2', 32, /did not go to the best hand/], [TOURNAMENT, 1, "Hand #7: Tournament #99 Hold'em No Limit", 16, /not known how large the big blind is/],
  ]) { const got = wrong(base, line, other); assert.match(got[1], words, JSON.stringify(other)); assert.equal(got[0], at, JSON.stringify(other) + ' ' + got[1]) }
  assert.deepEqual(wrong(`Hand #1: Hold'em No Limit (50/100)\n${Array.from({ length: 9 }, (_, i) => 'Seat ' + (i + 1) + ': p' + i + ' (1000)').join('\n')}\np0: posts small blind 50\np1: posts big blind 100\n${Array.from({ length: 7 }, (_, i) => 'p' + (i + 2) + ': folds').join('\n')}\np0: folds\np1 collected 100 from pot`), [1, 'There are 9 players in this hand. The library knows tables with 2 to 8 players.'])
  assert.match(wrong("Hand #1: Hold'em No Limit (50/100)\nSeat 1: a (100)\nSeat 2: b (100)\nsomething")[1], /Fewer than two players/); assert.match(wrong("Hand #1: Hold'em No Limit (50/100)\nnothing else")[1], /seats of the players are missing/); assert.deepEqual(wrong('what is this?\nhm')[0], 1); assert.match(wrong('what is this?')[1], /No hand was found here\. A hand begins with a line like "Hand #123/); assert.deepEqual(read(''), []); assert.deepEqual(read(' \n '), [])
  // an all-in without all cards: nobody can say who has won
  assert.match(wrong(CASH.split('\n').slice(0, 25).filter((x) => !/^(Dealt|alice: shows)/.test(x)).join('\n'))[1], /It is not known who won this hand/); assert.equal(won(one(CASH.split('\n').slice(0, 25).join('\n') + '\n*** SUMMARY ***\nSeat 3: carol (button) mucked [Qc Qs]')), 'SB 3540', 'the cards of everybody are enough')
})

/** Hands of the engine: every kind of game, and players who go all-in often. */
const KINDS = [{ mode: 'practice', seats: 8, stackBB: 40, ante: 'each' }, { mode: 'practice', seats: 2, stackBB: 12, ante: 'none' }, { mode: 'cash', seats: 6, stackBB: 100, straddle: true, rake: 5, rakeCap: 3, ante: 'none' }, { mode: 'cash', seats: 5, stackBB: 20, straddle: true, rake: 5, rakeCap: 3, ante: 'each' }, { mode: 'tournament', seats: 7, stackBB: 15, ante: 'each' }, { mode: 'tournament', seats: 4, stackBB: 10, ante: 'big' }]
const engine = (each) => { const out = []; for (const style of ['wild', 'maniac', 'sticky']) for (const config of KINDS) play({ config, seed: 100 + out.length, hands: each, style }, (hand, decisions) => out.push({ hand: { ...hand, kind: config.mode === 'cash' ? 'cash' : 'tournament' }, decisions, config: { ...config, payouts: 'top2' } })); return out }

test('hands of the engine in six wordings: the same hand is read from all of them', () => {
  const hands = engine(20), luck = new Luck(3), NAMES = ['al:ice', 'bob (x)', 'Seat 3', 'raises 200', 'a b c', 'ünïcödé', 'x', 'x y', '*star*', '$100 man', 'folds', '12', 'al', 'Total', 'Dealt', 'Big Mac'], AT = { colon: '2024/01/15 20:15:30', plain: '2023/11/15 10:00:00', added: '15 11 2023 10:00:00', to: '2024/01/15 20:15:30', places: '2023-11-15 10:00:00', bare: '2024/01/15 20:15:30' }
  const pick = (h) => ({ sb: h.sb, bb: h.bb, ante: h.ante, anteType: h.anteType, straddle: h.straddle, dealer: h.dealer, rake: h.rake, pot: h.pot, board: h.board, showdown: h.showdown, players: h.players.map((p) => [p.seat, p.before, p.stack, p.position]), actions: h.actions.map((a) => [a.seat, a.type, a.amount, a.paid, a.allIn, a.street]), winners: h.winners.map((w) => [w.seat, w.amount]) })
  for (const form of Object.keys(FORMS)) {
    const list = hands.map(({ hand: h }, i) => {
      const pool = NAMES.slice().sort(() => luck.next() - 0.5), names = new Map(h.players.map((p, k) => [p.seat, pool[k]])), any = () => luck.of([...names.values()]), euro = form === 'plain', m = h.kind === 'cash' ? money({ before: euro ? '' : '$', after: euro ? '€' : '', per: 100, thousands: euro ? '' : ',' }) : money({ thousands: form === 'added' ? ',' : '' })
      const noise = () => (luck.below(4) ? [] : [luck.of([any() + ' said, "raises 100 to 200"', any() + ' has timed out', any() + ' is disconnected ', 'somebody joins the table at seat #8 ', any() + ' has 15 seconds left to act', 'visitor: folds', ''])]), hero = luck.of([null, ...h.players.map((p) => p.seat)])
      return { h, hero, names, text: FORMS[form](h, { names, number: 1000 + i, at: AT[form], money: m, noise, hero, show: luck.below(2) > 0 }).join('\n') }
    })
    const got = read(list.map((x) => x.text).join('\n\n\n')); let unknown = 0; assert.equal(got.length, list.length, form)
    got.forEach(({ made, about, reason }, i) => {
      const { h, hero, names } = list[i], payers = h.anteType === 'big' ? h.players.filter((p) => p.position === 'BB') : h.players, short = (p) => p.ante + p.blind === p.before
      // the ante, or the blind of somebody who had not enough for it, does not stand in every wording
      if (h.ante && payers.every((p) => p.ante < h.ante) && !['plain', 'to'].includes(form)) { unknown++; return } if (form === 'places' && h.players.some((p) => (/SB$/.test(p.position) || p.position === 'BB') && short(p))) { unknown++; assert.match(reason, /It is not known how large the (small|big) blind is/); return }
      assert.ok(made, form + ' ' + reason + '\n' + list[i].text); assert.deepEqual(pick(made.hand), pick(h), form + '\n' + list[i].text); assert.equal(about.ref, String(1000 + i)); assert.equal(about.kind, form === 'places' ? 'cash' : h.kind); assert.equal(about.hero, hero)
      made.hand.players.forEach((p, k) => { const real = h.players[k]; if (form !== 'places') assert.equal(p.name, names.get(p.seat)); if (p.cards) assert.deepEqual(p.cards.slice().sort(), real.cards.slice().sort()); if (p.seat === hero || form === 'places') assert.ok(p.cards) })
    })
    assert.ok(unknown < list.length / 12, form + ': ' + unknown + ' of ' + list.length)
  }
})

/** A cash game in which somebody pays a blind out of turn, as many programs write it. more: the lines with these blinds; then the play. */
const LATE = (more, play, carl = 100) => `Hand #55: Hold'em No Limit ($0.50/$1.00 USD) - 2024/01/15 20:15:30 ET
Table 'x' 6-max Seat #1 is the button
Seat 1: ann ($100 in chips)
Seat 2: bob ($100 in chips)
Seat 3: eve ($100 in chips)
Seat 4: dan ($100 in chips)
Seat 5: carl ($${carl} in chips)
bob: posts small blind $0.50
eve: posts big blind $1
${more}
*** HOLE CARDS ***
${play}`

test('a blind that is paid out of turn: the big one counts as a bet, a missed small one only lies in the pot, and nothing else about the hand changes', () => {
  const BOTH = 'carl: posts small & big blinds $1.50', free = (pot) => `dan: folds\ncarl: checks\nann: folds\nbob: folds\neve: checks\n*** FLOP *** [2c 7d 9h]\neve: checks\ncarl: bets $2\neve: folds\nUncalled bet ($2) returned to carl\ncarl collected $${pot} from pot\n*** SUMMARY ***\nTotal pot $${pot} | Rake $0`
  const parts = (text) => { const [x] = read(text); assert.ok(x.made, x.reason); return { ...x.made.hand, notes: x.notes, about: x.about } }, posts = (h) => h.posts.map((p) => [p.seat, p.live, p.dead])
  // a newcomer pays a big blind: whoever has paid it can check; the words differ, the sum says what it is
  for (const [more, pot, live, dead] of [['carl: posts big blind $1', '2.50', 100, 0], ['carl: posts $1', '2.50', 100, 0], ['carl: posts big blind $1 out of position', '2.50', 100, 0], ['carl: posts missed blind $1', '2.50', 100, 0], [BOTH, '3', 100, 50], ['carl: posts big blind + dead [$1.50 USD].', '3', 100, 50], ['carl: posts dead blind [$0.50 + $1]', '3', 100, 50], ['carl: posts a dead small blind of $0.50\ncarl: posts a big blind of $1', '3', 100, 50], ['carl: posts small blind $0.50 and big blind $1', '3', 100, 50]]) {
    const h = parts(LATE(more, free(pot))); assert.deepEqual(posts(h), [[4, live, dead]], more); assert.equal(story(h), 'UTG f, CO x, BTN f, SB f, BB x | 2c7d9h: BB x, CO r200, BB f'); assert.equal(won(h), 'CO ' + Math.round(pot * 100)); assert.deepEqual([h.pot, h.players[4].blind, h.players[4].ante, h.players[4].stack], [150 + live + dead + 200, live, dead, 10000 - live - dead + Math.round(pot * 100)]); assert.deepEqual(h.notes.map((x) => x[0]), ['late']); assert.match(h.notes[0][1], SENTENCE)
  }
  // only the small one was missed: the player must still call the whole big blind. The first of two who pay a small blind is not always the one whose turn it is
  const called = `dan: folds\ncarl: calls $1\nann: folds\nbob: folds\neve: checks\n*** FLOP *** [2c 7d 9h]\neve: checks\ncarl: bets $2\neve: folds\nUncalled bet ($2) returned to carl\ncarl collected $3 from pot`
  for (const text of [LATE('carl: posts small blind $0.50', called), LATE('carl: posts the dead blind $0.50', called), LATE('', called).replace('bob: posts small', 'carl: posts small blind $0.50\nbob: posts small').replace('\n\n', '\n')]) { const h = parts(text); assert.deepEqual(posts(h), [[4, 0, 50]]); assert.equal(story(h), 'UTG f, CO c, BTN f, SB f, BB x | 2c7d9h: BB x, CO r200, BB f'); assert.equal(won(h), 'CO 300'); assert.deepEqual([h.players[1].blind, h.players[4].blind], [50, 0]) }
  // the same with the big one, also when the button lies at an empty seat
  for (const seat of [1, 6]) { const h = parts(LATE('', free('2.50')).replace('eve: posts big', 'carl: posts big blind $1\neve: posts big').replace('\n\n', '\n').replace('Seat #1', 'Seat #' + seat)); assert.deepEqual([posts(h), h.dealer, won(h)], [[[4, 100, 0]], 0, 'CO 250']) }
  // everybody folds: what was not called is counted from the bet, without the dead chips
  const all = parts(LATE(BOTH, 'dan: folds\ncarl: raises $3 to $4\nann: folds\nbob: folds\neve: folds\nUncalled bet ($3) returned to carl\ncarl collected $3 from pot')); assert.equal(won(all), 'CO 300'); assert.equal(all.players[4].stack, 10150)
  // all-in for less, with a side pot: the dead chips lie in the main pot, which the one who has paid them wins
  const short = parts(LATE(BOTH, `dan: raises $2 to $3\ncarl: raises $1.50 to $4.50 and is all-in\nann: calls $4.50\nbob: folds\neve: folds\ndan: calls $1.50\n*** FLOP *** [2c 7d 9h]\ndan: bets $10\nann: calls $10\n*** TURN *** [2c 7d 9h] [Jc]\ndan: checks\nann: checks\n*** RIVER *** [2c 7d 9h Jc] [4s]\ndan: checks\nann: checks\n*** SHOW DOWN ***\ndan: shows [Kd Kh] (a pair of Kings)\nann: shows [Qd Qh] (a pair of Queens)\ndan collected $20 from side pot\ncarl: shows [As Ad] (a pair of Aces)\ncarl collected $15.50 from main pot\n*** SUMMARY ***\nTotal pot $35.50 Main pot $15.50. Side pot $20. | Rake $0`, 5))
  assert.equal(won(short), 'UTG 2000, CO 1550'); assert.deepEqual(short.players.map((p) => p.stack), [8550, 9950, 9900, 10550, 1550]); assert.equal(short.actions.at(1).allIn, true)
  // not enough chips for it: the big blind comes first
  for (const [chips, more, live, dead] of [[1.2, 'carl: posts small & big blinds $1.20 and is all-in', 100, 20], [0.8, 'carl: posts big blind $0.80 and is all-in', 80, 0], [0.3, 'carl: posts dead small blind $0.30 and is all-in', 0, 30]]) assert.deepEqual(posts(parts(LATE(more, 'dan: folds\nann: folds\nbob: folds\n*** NOT FINISHED ***', chips))), [[4, live, dead]], more)
  // what cannot be right is refused as before
  const wrong = (text, line, words) => { const [x] = read(text); assert.ok(!x.made, words.source); assert.match(x.reason, words); assert.match(x.reason, REASON); assert.equal(x.line, line, x.reason) }
  wrong(LATE('carl: posts missed blind $0.70', free('2.20')), 10, /^carl pays \$0\.70 as a missed blind here, but \$1, \$0\.50 or both would be right\.$/); wrong(LATE('carl: posts dead blind $1', free('2.50')), 10, /^carl pays \$1 as a missed blind here, but \$0\.50 would be right\.$/); wrong(LATE('carl: posts big blind $0.50', free('2')), 10, /^carl pays \$0\.50 as a missed blind here, but/); wrong(LATE('carl: posts $3', free('4.50')), 10, /not clear what this player pays/)
  wrong(LATE('carl: posts big blind $1', called), 13, /carl cannot call here: there is no bet/); wrong(LATE('carl: posts small blind $0.50', free('2')), 13, /carl cannot check here: \$1 must be called/); wrong(LATE(BOTH, free('2.50')), 22, /\$2\.50|does not add up/); wrong(LATE(BOTH, 'dan: folds\ncarl: raises $3 to $4\nann: folds\nbob: folds\neve: folds\nUncalled bet ($3.50) returned to carl\ncarl collected $2.50 from pot'), 17, /\$3 was not called here, not \$3\.50/)
  wrong(LATE(BOTH, free('3')).replace('bob: posts small blind $0.50\n', ''), 9, /pays a missed blind here, but nobody pays the small blind/); wrong(LATE('bob: posts big blind $1', free('2.50')), 8, /^bob pays \$1\.50 as a blind here, but \$0\.50 would be right\.$/); wrong(LATE('carl: posts the ante and missed blind $1', free('2.50')), 10, /not clear/); wrong(LATE('dan: posts straddle $2\ncarl: posts straddle $2', free('2')), 11, /More than one player pays this blind/)
  for (const more of ['a: posts big blind 800', 'a: posts small & big blinds 1200']) wrong(TOURNAMENT.replace('*** HOLE CARDS ***', more + '\n*** HOLE CARDS ***'), 17, /More than one player pays this blind/)
})

/**
 * Cash hands with such blinds, played by chance: every kind of them, also with antes, a straddle, short stacks and a rake. What everybody has at the end is worked out here once more: a dead chip belongs
 * to the main pot, whoever has paid it, and is nobody's bet.
 */
const lateHands = (count, seed) => Array.from({ length: count }, (_, i) => {
  const luck = new Luck(seed + i * 7919), shuffled = (list) => list.map((x) => [luck.next(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]), seats = shuffled([0, 1, 2, 3, 4, 5, 6, 7]).slice(0, 4 + luck.below(5)).sort((a, b) => a - b), dealer = luck.of(seats), order = [...seats.filter((s) => s > dealer), ...seats.filter((s) => s <= dealer)], deck = shuffled(Array.from({ length: 52 }, (_, c) => c))
  const ante = luck.below(3) ? 0 : 10, straddle = luck.below(4) ? 0 : 200, before = new Map(seats.map((s) => [s, luck.below(4) ? 1000 + luck.below(9000) : 11 + luck.below(400)])); if (straddle) before.set(order[2], 5000)
  const free = shuffled(order.slice(straddle ? 3 : 2)).slice(0, 1 + luck.below(3)), posts = free.map((seat) => { const kind = luck.below(3), left = before.get(seat) - ante, live = kind === 1 ? 0 : Math.min(100, left); return { seat, live, dead: kind ? Math.min(50, left - live) : 0 } }).filter((x) => x.live + x.dead)
  const raw = { sb: 50, bb: 100, ante, anteType: ante ? 'each' : 'none', straddle, dealer, posts, board: [], actions: [], kind: 'cash', players: seats.map((seat) => ({ seat, before: before.get(seat), cards: deck.splice(0, 2) })) }, L = begin(raw), bets = new Map(L.p.map((p, s) => [s, p.bet]))
  const paid = new Map(seats.map((s) => [s, Math.min(ante, before.get(s))])), add = (s, x) => paid.set(s, paid.get(s) + Math.min(x, before.get(s) - paid.get(s))); add(order[0], 50); add(order[1], 100); if (straddle) add(order[2], 200); let dead = 0; const lost = new Map(); for (const x of posts) { add(x.seat, x.live); dead += x.dead; lost.set(x.seat, x.dead) }
  while (L.status === 'betting' || L.status === 'awaiting-board') {
    if (L.status === 'awaiting-board') { const cards = deck.splice(0, raw.board.length ? 1 : 3); L.dealBoard(cards); raw.board.push(...cards); for (const s of seats) bets.set(s, 0); continue }
    const seat = L.actor, legal = L.legal(), dice = luck.below(10), type = legal.canRaise && dice < 3 ? 'raise' : legal.canCheck ? 'check' : dice < 8 ? 'call' : 'fold', amount = type !== 'raise' ? 0 : luck.below(5) ? Math.min(legal.maxRaiseTo, legal.minRaiseTo + luck.below(300)) : legal.maxRaiseTo; if (seat === posts[0]?.seat) assert.equal(legal.canCheck, L.p[seat].bet === L.currentBet)
    const x = type === 'raise' ? amount - bets.get(seat) : type === 'call' ? legal.callAmount : 0; bets.set(seat, bets.get(seat) + x); paid.set(seat, paid.get(seat) + x); L.apply({ seat, type, amount }); raw.actions.push({ seat, type, amount })
  }
  // side pots by hand
  const folded = new Set(raw.actions.filter((a) => a.type === 'fold').map((a) => a.seat)), live = seats.filter((s) => !folded.has(s)), end = new Map(seats.map((s) => [s, before.get(s) - paid.get(s) - (lost.get(s) || 0)])), win = new Map(), give = (map, s, x) => map.set(s, (map.get(s) || 0) + x), value = (s) => strength(raw.players.find((p) => p.seat === s).cards, raw.board), pots = []; let last = 0
  for (const top of [...new Set(paid.values())].sort((a, b) => a - b)) { const all = seats.filter((s) => paid.get(s) >= top), can = all.filter((s) => !folded.has(s)), x = (top - last) * all.length; last = top; if (!x) continue; if (all.length === 1 && can.length) give(end, can[0], x); else if (can.length) pots.push([x, can]); else pots.at(-1)[0] += x }
  pots[0][0] += dead; const rake = luck.below(2) ? Math.min(300, Math.floor(pots[0][0] / 20)) : 0; pots[0][0] -= rake
  for (const [x, can] of pots) { const best = live.length > 1 ? Math.max(...can.map(value)) : 0, who = order.filter((s) => can.includes(s) && (live.length === 1 || value(s) === best)); who.forEach((s, k) => give(win, s, Math.floor(x / who.length) + (k < x % who.length))) }
  for (const [s, x] of win) give(end, s, x); return { raw: { ...raw, rake, winners: [...win].filter(([, x]) => x).map(([seat, amount]) => ({ seat, amount })).sort((a, b) => a.seat - b.seat) }, end }
})

test('hands with blinds that were paid out of turn, played by chance: the sums, every wording, the text and the file of the app, the replay; no other hand changes', async () => {
  const list = lateHands(160, 5), lib = open(), hands = []; let both = 0, short = 0, side = 0
  for (const { raw, end } of list) {
    const { hand: h } = complete(raw); hands.push(h); assert.deepEqual(h.players.map((p) => p.stack), h.players.map((p) => end.get(p.seat)), JSON.stringify(raw)); assert.equal(h.players.reduce((s, p) => s + p.stack - p.before, 0) + h.rake, 0); both += (h.posts || []).some((x) => x.live && x.dead); short += (h.posts || []).some((x) => h.players.find((p) => p.seat === x.seat).before - x.live - x.dead - raw.ante <= 0); side += h.winners.length > 1
    assert.equal(h.pot, h.players.reduce((s, p) => s + p.ante + p.blind, 0) + h.actions.reduce((s, a) => s + a.paid, 0)); for (const x of h.posts || []) { const p = h.players.find((y) => y.seat === x.seat); assert.deepEqual([p.blind, p.ante], [x.live, Math.min(p.before, raw.ante) + x.dead]) }
    // the text and the file of the app: the same hand, with the same id; and it can be shown step by step
    const about = { kind: 'cash', origin: 'import', hero: h.players[0].seat, playedAt: 1766440000000, unit: { factor: 100, sign: '$' } }, [text] = read(T.writeText({ ...h, ...about }, 7)), [file] = read(JSON.stringify({ ...about, ...h, id: 'x' })); assert.ok(text.made, text.reason); assert.ok(file.made, file.reason)
    const { id } = lib.hands.take({ ...raw, ...about }), kept = lib.hands.get(id), bare = (x) => ({ ...x, players: x.players.map(({ name, cards, ...p }) => p), winners: x.winners.map(({ hand: y, ...w }) => w), actions: x.actions.map(({ ms, ...a }) => a), text: '' }); assert.deepEqual(plain(bare(text.made.hand)), plain(bare(h))); assert.deepEqual(plain(file.made.hand), plain(h)); assert.deepEqual(kept.posts, h.posts); assert.equal(lib.hands.take(file.about, file.made).id, id)
    const [first] = lib.hands.frames(kept); assert.equal(first.pot, h.players.reduce((s, p) => s + p.ante + p.blind, 0)); for (const x of h.posts || []) assert.equal(first.seats[x.seat].bet, x.live); lib.hands.summary(kept); lib.hands.steps(kept)
    if (h.posts) { const { posts, ...without } = raw; let other; try { other = lib.hands.take({ ...without, ...about, winners: null, rake: 0, unfinished: true, actions: [], board: [] }).id } catch (e) { assert.equal(e.code, 'impossible') } const same = lib.hands.take({ ...raw, ...about, winners: null, rake: 0, unfinished: true, actions: [], board: [] }).id; assert.notEqual(other, same, 'the blinds tell two hands apart') }
  }
  assert.ok(both > 25 && short > 8 && side > 8, [both, short, side].join())
  // in the words of several programs, one hand after the other
  for (const form of ['colon', 'plain', 'places']) {
    const texts = hands.map((h, i) => FORMS[form]({ ...h, kind: 'cash' }, { names: new Map(h.players.map((p) => [p.seat, 'p' + p.seat])), number: 1000 + i, at: '2024/01/15 20:15:30', money: money({ before: '$', per: 100 }), noise: () => [], hero: null, show: true }).join('\n')), got = read(texts.join('\n\n\n')); let fine = 0; assert.equal(got.length, hands.length)
    got.forEach(({ made, reason, notes }, i) => { const h = hands[i]; if (!made && /not known how large/.test(reason)) return; assert.ok(made, form + ' ' + reason + '\n' + texts[i]); fine++; assert.deepEqual([made.hand.posts, made.hand.pot, made.hand.rake, made.hand.players.map((p) => [p.seat, p.ante, p.blind, p.stack]), made.hand.actions.map((a) => [a.seat, a.type, a.amount, a.paid])], [h.posts, h.pot, h.rake, h.players.map((p) => [p.seat, p.ante, p.blind, p.stack]), h.actions.map((a) => [a.seat, a.type, a.amount, a.paid])], texts[i]); assert.equal(notes.some((x) => x[0] === 'late'), !!h.posts) }); assert.ok(fine > hands.length * 0.8, form + ' ' + fine)
  }
  // a file can say anything about them
  const h = plain(hands.find((x) => x.posts?.length === 1 && x.posts[0].live && x.posts[0].dead)), [x] = h.posts, blind = h.players.find((p) => p.position === 'BB').seat, reason = (posts) => read(JSON.stringify({ ...h, posts }))[0].reason
  for (const posts of [[{ ...x, seat: blind }], [{ ...x, seat: 9 }], [{ ...x, live: 70 }], [{ ...x, dead: 100 }], [{ ...x, live: 0, dead: 0 }], [{ ...x, live: -100 }], [{ ...x, live: '100' }], [x, x], [{}]]) assert.equal(reason(posts), 'Somebody pays a missed blind here that cannot be right.', JSON.stringify(posts)); for (const posts of ['x', [null], [1], { a: 1 }, 5]) assert.equal(reason(posts), 'The blinds of this hand cannot be read.'); for (const posts of [undefined, null, []]) assert.match(reason(posts), /cannot|turn|winners got/)
})

test('the text of the app says the same as another program would write', () => {
  // the lines about the play, against the first of the six wordings, which was written without the code of the app
  const AT = '2024/01/15 20:15:30', lines = (text) => text.split(/\r?\n/).map((x) => x.trim()).filter((x) => /^(?:Seat \d: .* in chips|Player \d: (?:posts|folds|checks|calls|bets|raises)|Dealt|\*\*\*|Uncalled|Total pot|Board)/.test(x)).map((x) => x.replace(/ folds \[.*\]$/, ' folds')), sorted = (list) => [list.filter((x) => / posts /.test(x)).sort(), list.filter((x) => !/ posts /.test(x))]
  for (const { hand: h } of engine(6)) for (const unit of [undefined, { factor: 100, sign: '$', grain: 1 }]) {
    const hero = h.players[0].seat, names = new Map(h.players.map((p) => [p.seat, 'Player ' + (p.seat + 1)])), m = unit ? money({ before: '$', per: 100 }) : money({}), other = FORMS.colon(h, { names, number: 5, at: AT, money: m, noise: () => [], hero, show: true })
    assert.deepEqual(sorted(lines(T.writeText({ ...h, hero, unit, playedAt: 1766440000000 }, 5))), sorted(lines(other.join('\n'))))
  }
})

/** Adds a text to a library. A large file goes there in parts, divided where a line ends (JSON) or where a hand begins. */
async function into(lib, text) {
  const out = { added: 0, same: 0, skipped: [], ids: [] }, pieces = text.startsWith('{') ? text.split(/(?<=\n)/) : text.split(/(?=^Hand #)/m); let part = ''
  const send = async () => { const x = await lib.ask('POST /api/library/import', { text: part }); part = ''; out.added += x.added; out.same += x.same; out.skipped.push(...x.skipped); out.ids.push(...x.ids) }
  for (const x of pieces) { if (part.length + x.length > 3e6) await send(); part += x } await send(); return out
}

test('as a text and back: the same hand, for hands of every kind; the same id, and nothing is added', async () => {
  const lib = open(), all = engine(25), ids = all.map(({ hand: h, decisions, config }, i) => lib.hands.put({ ...H.fromHistory({ hand: h, decisions, config }), ...(i % 3 === 1 && { hero: h.players[i % h.players.length].seat }) })); assert.ok(new Set(ids).size > all.length * 0.99)
  // hands that know less: cards that nobody has seen, names, other sums of money, not finished
  for (const [i, { hand: h }] of all.slice(0, 60).entries()) { const show = (p, k) => (h.showdown && k % 2 ? p.cards : null), unit = [undefined, { factor: 100, sign: '$', grain: 1 }, { factor: 1000, sign: '€', grain: 1 }, { factor: 10, sign: '', grain: 1 }][i % 4]; lib.hands.put({ ...h, origin: 'import', you: null, hero: i % 5 ? null : h.players[0].seat, ref: i % 2 ? '77' + i : 'RC' + i + '-5', unit, players: h.players.map((p, k) => ({ ...p, cards: show(p, k), name: i % 6 === 5 && k < 2 ? 'the same' : 'n' + k })) }) }      // two players can have the same name
  for (const [i, { hand: h }] of all.entries()) if (i % 9 === 0 && h.actions.length > 3) { const cut = h.actions.length - 1 - i % 3; lib.hands.put({ ...h, actions: h.actions.slice(0, cut), board: h.board.slice(0, { preflop: 0, flop: 3, turn: 4, river: 5 }[h.actions[cut].street]), unfinished: true, winners: null, origin: 'training', you: null, hero: h.actions[cut].seat, players: h.players.map((p) => ({ ...p, cards: p.seat === h.actions[cut].seat ? p.cards : null })) }) }
  const before = lib.hands.list().map((h) => h.id), other = open(); assert.ok(before.length > 500)
  for (const form of ['text', 'json']) {
    const download = await saved(lib, 'form=' + form), { text } = download; assert.equal(download.name, 'EightMax-hands.' + (form === 'text' ? 'txt' : 'json')); if (form === 'text') assert.ok(text.split('\r\n').filter((x) => x.startsWith('Hand #')).every((x) => / - \d{4}\/\d\d\/\d\d \d\d:\d\d:\d\d UTC$/.test(x))); assert.deepEqual(await into(lib, text), { added: 0, same: before.length, skipped: [], ids: [] })
    const fresh = await into(other, text); assert.deepEqual([fresh.added, fresh.same, fresh.skipped], form === 'text' ? [before.length, 0, []] : [0, before.length, []], 'the same hand from both')
  }
  assert.deepEqual(other.hands.list().map((h) => h.id).sort(), before.slice().sort())
  for (const id of before) { const a = lib.hands.get(id), b = other.hands.get(id); assert.deepEqual([b.playedAt, b.hero, b.kind, b.ref, b.board, b.unfinished, b.winners.map((w) => [w.seat, w.amount])], [a.playedAt, a.hero, a.kind, a.ref, a.board, a.unfinished, a.winners.map((w) => [w.seat, w.amount])], id); assert.ok(!b.players.some((p) => p.name)); b.players.forEach((p, k) => assert.deepEqual(p.cards && p.cards.slice().sort(), a.players[k].cards && a.players[k].cards.slice().sort())) }
  const named = (await saved(lib, 'form=text&names=1&origin=import')).text; assert.match(named, /\r\nn1: /); assert.match(named, /\r\nthe same: /); { const again = await into(other, named); assert.deepEqual([again.added, again.skipped], [0, []]) } assert.ok(!/: n1 |\r\nn1: /.test((await saved(lib, 'form=text')).text), 'without names, unless somebody asks for them')
})

test('what is played for and the rake: no usual text says it, but the text and the file of the app keep it; what is not right there is left out', async () => {
  const base = one(CASH), cup = one(TOURNAMENT), lines = (h) => T.writeText({ ...h, playedAt: 1766440000000 }, 5).split('\r\n').filter((x) => x.startsWith('Game')), back = (h, form = (x) => x) => { const { rakePercent, rakeCapBB, prizes = null, others = null } = one(form(T.writeText({ ...h, playedAt: 1766440000000 }, 5))).rules; return [rakePercent, rakeCapBB, prizes, others] }
  const cash = (rakePercent, rakeCapBB) => ({ ...base, rules: { rakePercent, rakeCapBB, prizes: null, others: null } }), paid = (prizes, others = null, more) => ({ ...cup, rules: { rakePercent: 0, rakeCapBB: 0, prizes, others }, ...more }), field = [{ players: 12, stackBB: 25 }, { players: 3, stackBB: 8.5 }], many = Array.from({ length: 300 }, (_, i) => (300 - i) / 451.5)
  for (const [h, words, rules] of [[cash(null, null), [], [null, null, null, null]], [cash(5, 3), ['Game: rake 5%, at most 3 BB'], [5, 3, null, null]], [cash(2.75, 0), ['Game: rake 2.75%, no limit'], [2.75, 0, null, null]], [cash(0, 0), ['Game: rake 0%'], [0, 0, null, null]], [paid(null), [], [0, 0, null, null]], [paid([50, 30, 20]), ['Game: prizes 50%, 30%, 20%'], [0, 0, [50, 30, 20], null]],
    [paid([65.5, 34.5], field), ['Game: prizes 65.5%, 34.5%', 'Game: other tables 12 x 25 BB, 3 x 8.5 BB'], [0, 0, [65.5, 34.5], field]], [paid(null, null, { origin: 'simulator' }), ['Game: prizes 100%'], [0, 0, [100], null]]]) { assert.deepEqual([lines(h), back(h)], [words, rules]); assert.deepEqual(back({ ...h, unfinished: true }), rules, 'a hand that is not finished') }
  assert.equal(lines(paid(many)).length, 6); assert.deepEqual(back(paid(many))[2], many, 'a long list stands in several lines, because a line is cut when it is read')
  for (const [from, to] of [['50%, 30%, 20%', '20%, 30%, 50%'], ['50%, 30%, 20%', 'half of it']]) assert.deepEqual(back(paid([50, 30, 20]), (x) => x.replace(from, to)), [0, 0, null, null], to); assert.deepEqual(back(cash(5, 3), (x) => x.replace('rake 5%', 'rake 95%')), [null, null, null, null]); assert.deepEqual(back(paid([60, 40], field), (x) => x.replace('12 x 25', '12 of 25')), [0, 0, null, null], 'without the other tables these prizes would mean something else')
  // the same through the library: text and file, on another PC
  const lib = open(), other = open(), third = open(); for (const [h, rules] of [[CASH, { rakePercent: '5', rakeCapBB: '3' }], [TOURNAMENT, { prizes: '50, 30, 20', others: '12 x 25' }]]) { const [id] = (await lib.ask('POST /api/library/import', { text: h })).ids; lib.ask('POST /api/library/hand/change', { id, rules }) }
  const all = (l) => l.hands.find(new URLSearchParams()).map((h) => l.hands.get(h.id).rules).map(({ rakePercent, rakeCapBB, prizes, others }) => JSON.stringify([rakePercent, rakeCapBB, prizes, others])).sort(), want = ['[0,0,[50,30,20],[{"players":12,"stackBB":25}]]', '[5,3,null,null]']; assert.deepEqual(all(lib), want)
  for (const [l, form] of [[other, 'text'], [third, 'json']]) { const got = await l.ask('POST /api/library/import', { text: (await saved(lib, 'form=' + form)).text }); assert.deepEqual([got.added, got.skipped], [2, []]); assert.deepEqual(all(l), want, form) }
  // a file can hold as much as a situation can have, and what no situation can have is left out: else the hand could never be reviewed
  const file = (kind, rules) => { const x = JSON.parse(T.writeJson({ ...base, origin: 'import', kind, rules })); delete x.line; const { rakePercent, rakeCapBB, prizes, others } = one(JSON.stringify(x)).rules; return [rakePercent, rakeCapBB, prizes, others] }
  assert.deepEqual(file('tournament', { rakePercent: 0, rakeCapBB: 0, prizes: many, others: field }), [0, 0, many, field]); for (const rules of [{ prizes: [20, 80] }, { prizes: [80, 40] }, { prizes: [60, 40], others: [{ players: 2 }] }, { prizes: null, others: field }]) assert.deepEqual(file('tournament', { rakePercent: 0, rakeCapBB: 0, ...rules }), [0, 0, null, null], JSON.stringify(rules))
  assert.deepEqual(file('cash', { rakePercent: 5, rakeCapBB: 3, prizes: [60, 40] }), [5, 3, null, null]); assert.deepEqual([[80, 3], [5, 20000], [5, 'x'], [null, 3], [undefined, undefined]].map(([rakePercent, rakeCapBB]) => file('cash', { rakePercent, rakeCapBB })), Array(5).fill([null, null, null, null])); assert.deepEqual(file('cash', { rakePercent: 5, rakeCapBB: null }), [5, 0, null, null])
})

/** A hand of the simulator as Workbench 6.4 to 6.6 had recorded it (one line of a .jsonl file): cards as words, "to" for a raise, a place for every seat of the table, and in the winnings what came back because nobody had called it. */
const recorded = (h, more = {}) => {
  const seats = [0, 1, 2, 3, 4, 5, 6, 7], at = (seat) => h.players.find((p) => p.seat === seat), paid = (p) => p.ante + p.blind + h.actions.filter((a) => a.seat === p.seat).reduce((s, a) => s + a.paid, 0), names = (list) => list.map(card)
  return { format: 'eightmax-workbench-recorded-hand', version: 1, source: { workbench: '0.37.0-m6.4', tool: 'x', simulator: 'x', tableSeed: 5, policy: 'x', rngStateBeforeShuffle: 5 }, game: { formatId: h.kind + '-8max', classification: h.kind, maxSeats: 8, dealtIn: h.players.length, sb: h.sb, bb: h.bb, ante: h.ante, anteType: { each: 'individual', big: 'big-blind', none: 'none' }[h.anteType], chipsPerBigBlind: h.bb, level: null, straddle: h.straddle ? { amount: h.straddle } : null, rake: h.rake ? { percent: 5, cap: 3 * h.bb, noFlopNoDrop: true } : null },
    hand: h.hand, button: h.dealer, straddleSeat: h.players.find((p) => h.straddle && p.blind === h.straddle)?.seat ?? -1, players: seats.map((seat) => { const p = at(seat); return p ? { seat, position: p.position, startStack: p.before, dealtIn: true, holeCards: names(p.cards), antePaid: p.ante, blindPaid: p.blind } : { seat, position: null, startStack: 0, dealtIn: false, holeCards: [], antePaid: 0, blindPaid: 0 } }),
    actions: h.actions.map((a, i) => ({ i, street: a.street, seat: a.seat, position: a.position, type: a.type, to: a.type === 'raise' ? a.amount : null, added: a.paid, allIn: a.allIn })), board: names(h.board), result: h.unfinished ? null : { showdown: h.showdown, awards: seats.map((s) => { const p = at(s); return p ? p.stack - p.before + paid(p) : 0 }), finalStacks: seats.map((s) => at(s)?.stack ?? 0), ...(h.rake && { rake: h.rake }) }, ...more }
}

test('hands that Workbench 6.4 to 6.6 had recorded are read: the same hand, with its prizes and its rake; other files of the app get a sentence', async () => {
  // a real one, as the page "Solver analysis" had saved it (without the values beside each action)
  const REAL = "{\"format\":\"eightmax-workbench-recorded-hand\",\"version\":1,\"source\":{\"workbench\":\"0.37.0-m6.4\",\"tool\":\"tools/record-hands-0370m64.cjs --scenario\",\"simulator\":\"sim-tournament.js TournamentTable\",\"tableSeed\":5,\"policy\":\"scenario: scripted line (folds filled before the first step); then ScriptedPolicy(5,passive)\",\"rngStateBeforeShuffle\":5,\"scenario\":{\"heroActionIndex\":7,\"scriptedActions\":8}},\"game\":{\"formatId\":\"tournament-8max\",\"classification\":\"tournament\",\"maxSeats\":8,\"dealtIn\":8,\"sb\":50,\"bb\":100,\"ante\":10,\"anteType\":\"individual\",\"chipsPerBigBlind\":100,\"level\":1,\"straddle\":null,\"rake\":null},\"hand\":1,\"button\":0,\"sbSeat\":1,\"bbSeat\":2,\"straddleSeat\":-1,\"bbAnte\":null,\"players\":[{\"seat\":0,\"position\":\"BTN\",\"startStack\":2500,\"dealtIn\":true,\"holeCards\":[\"2c\",\"2s\"],\"antePaid\":10,\"blindPaid\":0,\"stackAfterPosts\":2490},{\"seat\":1,\"position\":\"SB\",\"startStack\":2500,\"dealtIn\":true,\"holeCards\":[\"Qc\",\"Ad\"],\"antePaid\":10,\"blindPaid\":50,\"stackAfterPosts\":2440},{\"seat\":2,\"position\":\"BB\",\"startStack\":2500,\"dealtIn\":true,\"holeCards\":[\"5d\",\"5h\"],\"antePaid\":10,\"blindPaid\":100,\"stackAfterPosts\":2390},{\"seat\":3,\"position\":\"UTG\",\"startStack\":2500,\"dealtIn\":true,\"holeCards\":[\"Qd\",\"7d\"],\"antePaid\":10,\"blindPaid\":0,\"stackAfterPosts\":2490},{\"seat\":4,\"position\":\"UTG+1\",\"startStack\":2500,\"dealtIn\":true,\"holeCards\":[\"Ah\",\"4s\"],\"antePaid\":10,\"blindPaid\":0,\"stackAfterPosts\":2490},{\"seat\":5,\"position\":\"MP\",\"startStack\":2500,\"dealtIn\":true,\"holeCards\":[\"9c\",\"Th\"],\"antePaid\":10,\"blindPaid\":0,\"stackAfterPosts\":2490},{\"seat\":6,\"position\":\"HJ\",\"startStack\":2500,\"dealtIn\":true,\"holeCards\":[\"6d\",\"4c\"],\"antePaid\":10,\"blindPaid\":0,\"stackAfterPosts\":2490},{\"seat\":7,\"position\":\"CO\",\"startStack\":2500,\"dealtIn\":true,\"holeCards\":[\"Kh\",\"Ks\"],\"antePaid\":10,\"blindPaid\":0,\"stackAfterPosts\":2490}],\"openingPot\":230,\"firstActor\":3,\"firstActorPosition\":\"UTG\",\"actions\":[{\"i\":0,\"street\":\"preflop\",\"seat\":3,\"position\":\"UTG\",\"type\":\"fold\",\"to\":null,\"added\":0,\"allIn\":false},{\"i\":1,\"street\":\"preflop\",\"seat\":4,\"position\":\"UTG+1\",\"type\":\"fold\",\"to\":null,\"added\":0,\"allIn\":false},{\"i\":2,\"street\":\"preflop\",\"seat\":5,\"position\":\"MP\",\"type\":\"fold\",\"to\":null,\"added\":0,\"allIn\":false},{\"i\":3,\"street\":\"preflop\",\"seat\":6,\"position\":\"HJ\",\"type\":\"fold\",\"to\":null,\"added\":0,\"allIn\":false},{\"i\":4,\"street\":\"preflop\",\"seat\":7,\"position\":\"CO\",\"type\":\"raise\",\"to\":200,\"added\":200,\"allIn\":false},{\"i\":5,\"street\":\"preflop\",\"seat\":0,\"position\":\"BTN\",\"type\":\"fold\",\"to\":null,\"added\":0,\"allIn\":false},{\"i\":6,\"street\":\"preflop\",\"seat\":1,\"position\":\"SB\",\"type\":\"fold\",\"to\":null,\"added\":0,\"allIn\":false},{\"i\":7,\"street\":\"preflop\",\"seat\":2,\"position\":\"BB\",\"type\":\"call\",\"to\":null,\"added\":100,\"allIn\":false},{\"i\":8,\"street\":\"flop\",\"seat\":2,\"position\":\"BB\",\"type\":\"check\",\"to\":null,\"added\":0,\"allIn\":false},{\"i\":9,\"street\":\"flop\",\"seat\":7,\"position\":\"CO\",\"type\":\"check\",\"to\":null,\"added\":0,\"allIn\":false},{\"i\":10,\"street\":\"turn\",\"seat\":2,\"position\":\"BB\",\"type\":\"check\",\"to\":null,\"added\":0,\"allIn\":false},{\"i\":11,\"street\":\"turn\",\"seat\":7,\"position\":\"CO\",\"type\":\"check\",\"to\":null,\"added\":0,\"allIn\":false},{\"i\":12,\"street\":\"river\",\"seat\":2,\"position\":\"BB\",\"type\":\"check\",\"to\":null,\"added\":0,\"allIn\":false},{\"i\":13,\"street\":\"river\",\"seat\":7,\"position\":\"CO\",\"type\":\"check\",\"to\":null,\"added\":0,\"allIn\":false}],\"board\":[\"8c\",\"Jc\",\"4h\",\"As\",\"2h\"],\"result\":{\"showdown\":true,\"contesting\":[2,7],\"shownCards\":{\"2\":[\"5d\",\"5h\"],\"7\":[\"Kh\",\"Ks\"]},\"awards\":[0,0,0,0,0,0,0,530],\"finalStacks\":[2490,2440,2290,2490,2490,2490,2490,2820],\"net\":[-10,-60,-210,-10,-10,-10,-10,320]}}"
  const [{ made: { hand: h }, about }] = read(REAL); assert.equal(story(h), 'UTG f, UTG+1 f, MP f, HJ f, CO r200, BTN f, SB f, BB c | 8cJc4h: BB x, CO x | As: BB x, CO x | 2h: BB x, CO x'); assert.deepEqual(own(h), { BTN: '2c2s', SB: 'QcAd', BB: '5d5h', UTG: 'Qd7d', 'UTG+1': 'Ah4s', MP: '9cTh', HJ: '6d4c', CO: 'KhKs' }); assert.equal(won(h), 'CO 530'); assert.deepEqual([about.kind, about.origin, about.hero, h.anteType, h.ante, about.rules], ['tournament', 'import', 2, 'each', 10, { rakePercent: 0, rakeCapBB: 0, prizes: null, others: null }], 'hero: whose decision the hand was made for')
  // hands of the engine of every kind, all of one file: each comes back as it was, also what was returned and the rake
  const list = engine(6).map((x) => x.hand), back = read(list.map((x) => JSON.stringify(recorded(x))).join('\n') + '\n'); assert.equal(back.length, list.length); let returned = 0
  for (const [i, x] of back.entries()) { const a = list[i], b = x.made?.hand; assert.ok(b, x.reason); assert.equal(x.line, i + 1); for (const k of ['sb', 'bb', 'ante', 'anteType', 'straddle', 'dealer', 'board', 'pot', 'rake', 'winners', 'showdown']) assert.deepEqual(b[k], a[k], k); assert.deepEqual(b.players.map(({ name, ...p }) => p), a.players.map(({ name, ...p }) => p)); assert.deepEqual(b.actions.map(({ ms, ...y }) => y), plain(a.actions.map(({ ms, ...y }) => y))); assert.equal(x.about.kind, a.kind); returned += recorded(a).result.awards.reduce((s, y) => s + y, 0) > a.winners.reduce((s, w) => s + w.amount, 0) }
  assert.ok(returned > 10, returned + ' hands in which chips came back'); const array = read(JSON.stringify(list.slice(0, 5).map((x) => recorded(x)))); assert.deepEqual(array.map((x) => x.made.hand.text), back.slice(0, 5).map((x) => x.made.hand.text)); assert.deepEqual(plain(one(JSON.stringify(recorded(list[0], { result: null }))).unfinished), true)
  // what it was played for, and the rake
  const cup = list.find((x) => x.kind === 'tournament' && x.bb === 100), cash = list.find((x) => x.rake), rules = (x) => one(JSON.stringify(x)).rules, left = (payouts, otherStacks) => rules(recorded(cup, { tournamentContext: { payouts, playersLeft: 9, otherStacks } }))
  assert.deepEqual(left([5000, 3000, 2000], [2500, 850, 2500]), { rakePercent: 0, rakeCapBB: 0, prizes: [50, 30, 20], others: [{ players: 2, stackBB: 25 }, { players: 1, stackBB: 8.5 }] }); assert.deepEqual([left([2, 1, 0], []), left([0.5, 0.25, 0.25]), left([], [2500]), left([1, 2], []), left('x', 'y')].map((r) => [r.prizes, r.others]), [[[66.667, 33.333], null], [[50, 25, 25], null], [null, null], [null, null], [null, null]])
  const many = left([1], Array.from({ length: 57 }, (_, i) => 1000 + i * 100)); assert.equal(many.others.length, 10); assert.equal(many.others.reduce((s, g) => s + g.players, 0), 57); assert.ok(Math.abs(many.others.reduce((s, g) => s + g.players * g.stackBB, 0) - 57 * 38) < 1, 'similar stacks share a group, and no chip gets lost')
  const rake = (x) => { const r = recorded(cash); r.game.rake = x; const y = rules(r); return [y.rakePercent, y.rakeCapBB] }; assert.deepEqual([rake({ percent: 5, cap: 3 * cash.bb }), rake({ percent: 4.5, cap: 0 }), rake({ percent: 5, cap: 300, capsByPlayers: { [cash.players.length]: 2 * cash.bb } }), rake({ percent: 'x' })], [[5, 3], [4.5, 0], [5, 2], [null, null]])
  // what cannot be used is told in plain words, also when a line was changed by chance
  const wrong = (x, words) => { const [y] = read(JSON.stringify(x)); assert.match(y.reason ?? 'read', words); assert.match(y.reason, REASON); assert.equal(y.error, undefined) }, base = recorded(list[0])
  for (const [x, words] of [[{ ...base, version: 2 }, /recorded in a form that this version .* does not know/], [{ ...base, game: null }, /recorded hand is damaged/], [{ ...base, players: 'x' }, /recorded hand is damaged/], [{ ...base, board: ['As', 'Ax', '2c'] }, /cards of this hand cannot be read/], [{ ...base, result: {} }, /result of this hand cannot be read/], [{ ...base, result: { ...base.result, awards: base.result.awards.map((y) => y + 100) } }, /cannot win|winners got|best hand/], [{ ...base, actions: base.actions.slice(1) }, /It is the turn of/]]) wrong(x, words)
  const luck = new Luck(7), strange = [null, -1, 0.5, 1e20, '', 'x', [], {}, true, [null], { a: 1 }, '2c', 5]; let fine = 0
  for (let i = 0; i < 500; i++) {
    const x = plain(recorded(luck.of(list), luck.below(3) ? {} : { tournamentContext: { payouts: [50, 30], playersLeft: 12, otherStacks: [500, 900] } })); let at = x; for (let depth = 0; depth < 4; depth++) { const keys = Object.keys(at); if (!keys.length) break; const k = luck.of(keys); if (at[k] === null || typeof at[k] !== 'object' || luck.below(3) === 0) { if (luck.below(5)) at[k] = luck.of(strange); else delete at[k]; break } at = at[k] }
    const [y] = read(JSON.stringify(x)); assert.equal(y.error, undefined, String(y.error?.stack)); if (y.made) { fine++; continue } assert.match(y.reason, REASON); assert.doesNotMatch(y.reason, ODD)
  }
  assert.ok(fine > 100 && fine < 470, String(fine))
  // other files of other versions
  for (const format of ['eightmax-workbench-replay', 'eightmax-workbench-solver-analysis', 'eightmax-hand-history']) for (const x of [{ format, version: 1, frames: [] }, { format, version: 1, players: [], actions: [], board: [], result: {} }]) { const all = read(JSON.stringify(x)); assert.equal(all.length, 1); assert.match(all[0].reason, REASON); assert.ok(all[0].reason.includes('cannot read this kind of file ("' + format + '")'), all[0].reason) }
  const lib = open(), got = await lib.ask('POST /api/library/import', { text: list.map((x) => JSON.stringify(recorded(x))).join('\n') }); assert.deepEqual([got.added + got.same, got.skipped], [list.length, []]); const [kept] = lib.hands.find(new URLSearchParams('limit=1')); assert.equal(kept.origin, 'import')
})

test('the app\'s own file has everything, and a damaged line costs one hand', async () => {
  const lib = open(), all = engine(4); for (const { hand: h, decisions, config } of all) lib.hands.put({ ...H.fromHistory({ hand: { ...h, trust: { z: 2.5, least: 30 }, seen: { [h.players[0].seat]: nobody(3) } }, decisions, config }) })
  const a = lib.hands.list().map((h) => h.id).find((id) => lib.hands.get(id).actions.length), review = (h) => ({ version: '5.41', build: 'x', at: 5, seat: h.actions[0].seat, decisions: [{ step: 0, seat: h.actions[0].seat, word: 'mistake', loss: 1.5, lossBB: 1.5, words: 'x' }] })
  lib.hands.change(a, { title: 'Über "=1+1"', note: 'line 1\nline 2 ♥', tags: ['bluff', 'river'], star: true, hero: lib.hands.get(a).actions[0].seat }); lib.hands.change(a, { review: review(lib.hands.get(a)) }); lib.hands.put({ ...all[0].hand, origin: 'import', ref: '99', unit: { factor: 100, sign: '€', grain: 1 }, players: all[0].hand.players.map((p, i) => ({ ...p, name: 'name ' + i, cards: null })) })
  const file = await saved(lib, ''), { text } = file, lines = text.split('\n'), count = lib.hands.count; assert.equal(file.type, 'application/json; charset=utf-8'); assert.equal(JSON.parse(text).hands.length, count); assert.deepEqual([JSON.parse(text).format, JSON.parse(text).version, lines.length], ['eightmax-workbench-hands', 1, count + 3])
  const other = open(); assert.deepEqual((({ ids, ...x }) => x)(await other.ask('POST /api/library/import', { text })), { added: count, same: 0, skipped: [] }); for (const { id } of lib.hands.list()) assert.deepEqual(other.hands.get(id), lib.hands.get(id)); assert.deepEqual(other.hands.get(a).tags, ['bluff', 'river']); assert.ok(other.hands.get(a).marks.includes('review:mistake'))
  assert.ok(!(await saved(lib, 'form=json&names=0')).text.includes('name 1'))
  /** Reads this text into an empty library. */
  const fresh = async (t) => { const x = open(); return { ...await x.ask('POST /api/library/import', { text: t }), hands: x.hands } }, broken = lines.slice(); broken[2] = broken[2].slice(0, 300)
  const damaged = await fresh(broken.join('\n')); assert.deepEqual([damaged.added, damaged.skipped], [count - 1, [{ line: 3, reason: 'This line is damaged.' }]]); const cut = await fresh(text.slice(0, text.length * 0.6 | 0)); assert.ok(cut.added > count / 3 && cut.skipped.length === 1); assert.equal(cut.skipped[0].reason, 'This line is damaged.')
  for (const t of [lines.slice(1, -2).join('\n'), '[' + lines.slice(1, -2).join('\n') + ']', '\ufeff' + text.replaceAll('\n', '\r\n'), lines.slice(0, 5).join('\n') + '\n' + lines.slice(5).join('\n'), JSON.stringify(JSON.parse(text), null, 1)]) { const x = await fresh(t); assert.deepEqual([x.added, x.skipped], [count, []]) } assert.equal((await fresh(lines[1].replace(/,$/, ''))).added, 1)
  // what only stands beside a hand is left out when it is wrong, and the hand stays
  const good = JSON.parse(lines.find((x) => x.includes('Über')).replace(/,$/, '')), beside = async (change) => { const x = await fresh(JSON.stringify({ ...good, ...change })); assert.deepEqual([x.added, x.skipped], [1, []]); const [{ id }] = x.hands.list(); assert.equal(id, a); return x.hands.get(id) }; assert.deepEqual((await beside({})).review, good.review)
  for (const review of [[], 'x', {}, { decisions: 'x' }, { decisions: [{ step: 999, seat: 0, word: 'best' }] }, { decisions: [{ step: 0, seat: 0, word: 'good' }] }, { decisions: [{ step: 0, seat: 0, word: 'big', loss: 'x' }] }]) assert.equal((await beside({ review })).review, null, JSON.stringify(review))
  // what a review or a kept decision has inside is checked too: a list of squares or an amount that is none would keep the page from showing the hand
  const [seat] = good.actions.map((a) => a.seat), odd = { toString: 1 }, judged = (more) => ({ decisions: [{ step: 0, seat, word: 'best', loss: 0, assumed: [{ seat: 1, percent: 50, cells: Array(169).fill(50) }], choices: [{ type: 'fold', amount: 0 }], ...more }] }); assert.deepEqual((await beside({ review: judged({}) })).review, judged({})); assert.ok(good.decisions.length && good.decisions[0].choices.length)
  for (const more of [{ assumed: [{ seat: 1, percent: 50, cells: odd }] }, { assumed: [{ seat: 1, percent: 50, cells: Array(169).fill(odd) }] }, { choices: [{ type: 'raise', amount: odd }] }]) { const x = await beside({ review: judged(more) }); assert.equal(x.review, null, JSON.stringify(more).slice(0, 200)); assert.ok(x.marks.includes('review:none')) }
  assert.deepEqual((await beside({ decisions: good.decisions.map((d, i) => i ? d : { ...d, choices: [{ type: 'raise', amount: odd }] }) })).decisions, [])
  for (const decisions of ['x', [5], [{ seat: 0 }]]) assert.deepEqual((await beside({ decisions })).decisions, []); assert.deepEqual((await beside({ rules: { rakePercent: 500, rakeCapBB: 'x', prizes: [1000], others: [{}] } })).rules, { rakePercent: null, rakeCapBB: null, prizes: null, others: null })
  { const x = await beside({ title: 5, note: {}, tags: 'x', star: 'yes', origin: 'x', hero: 9, unit: { factor: 7, sign: '$' }, seen: { 0: [1] }, mode: 5, ref: {}, playedAt: 'x', addedAt: -1 }); assert.deepEqual([x.title, x.note, x.tags, x.star, x.origin, x.hero, x.unit, x.seen, x.mode, x.ref], ['', '', [], false, 'import', null, undefined, undefined, undefined, undefined]); for (const k of ['playedAt', 'addedAt']) assert.ok(Math.abs(Date.now() - x[k]) < 60000) }
  assert.deepEqual((await beside({})).trust, { z: 2.5, least: 30 }); for (const trust of [null, 5, {}, { z: 1 }, { z: 6, least: 5 }, { z: -1, least: 5 }, { z: 1, least: 0 }, { z: 1, least: 1001 }, { z: '1', least: 5 }]) { const x = await beside({ trust }); assert.deepEqual([x.trust, !!x.seen], [undefined, true], JSON.stringify(trust)) } assert.equal((await beside({ seen: 5 })).trust, undefined)
  // parts of a large file, divided at any line
  { const x = open(); let n = 0; for (let i = 0; i < lines.length; i += 7) { const r = await x.ask('POST /api/library/import', { text: lines.slice(i, i + 7).join('\n') }); n += r.added; assert.deepEqual(r.skipped, []) } assert.equal(n, count) }
  for (const [t, reason, line = 1] of [['{"format":"eightmax-workbench-hands","version":2,"hands":[{}]}', /newer version/], ['{"format":"eightmax-workbench-hands","version":2,"hands":[\n{"x":1},\n{"x"', /newer version/], ['{}', /not a hand of the study library/], ['[1, null]', /not a hand of the study library/], ['{"hands":[]}', /no hand in this file/], ['{"kind":"session","id":"x","source":"simulator"}\n{"kind":"hand"}', /file of the history/], ['{', /damaged/], ['{"format":"eightmax-workbench-hands","version":{"toString":1},"hands":[{}]}', /not a hand of the study library/]]) { const x = await fresh(t); assert.equal(x.added, 0); assert.match(x.skipped[0].reason, reason, t); assert.match(x.skipped[0].reason, SENTENCE); assert.equal(x.skipped[0].line, line); assert.equal(x.over, /newer|history/.test(reason) || undefined, 'is more of this file of any use? ' + t) }
})

test('a large library goes out in pieces of about 1 MB, so that its file never stands in memory as a whole; what is deleted meanwhile is left out', async () => {
  const lib = open(); for (const { hand: h, decisions, config } of engine(25)) lib.hands.change(lib.hands.put(H.fromHistory({ hand: h, decisions, config })), { note: 'ä'.repeat(4500) + h.hand }); const count = lib.hands.count, start = async (form) => (await lib.ask('GET /api/library/export', 'form=' + form)).download.data; assert.ok(count > 300)
  for (const form of ['json', 'csv']) {
    const list = await Array.fromAsync(await start(form)), text = list.join(''); assert.ok(list.length > 1 && list.slice(0, -1).every((x) => x.length > 1e6 && x.length < 1.1e6), form + ': ' + list.map((x) => x.length))
    if (form === 'json') { const { hands } = JSON.parse(text); assert.deepEqual(new Set(hands.map((h) => h.id)), new Set(lib.hands.list().map((h) => h.id))); assert.deepEqual(hands[7], (({ key, ...h }) => JSON.parse(JSON.stringify(h)))(lib.hands.get(hands[7].id))) } else assert.equal(text.split('\r\n').length, count + 2)
  }
  const data = await start('json'), first = (await data.next()).value, sent = new Set(first.split('\n').slice(1).map((x) => JSON.parse(x.replace(/,$/, '')).id)), late = lib.hands.list().map((h) => h.id).filter((id) => !sent.has(id)).slice(0, 9); assert.equal(late.length, 9); lib.hands.remove(late)
  const rest = await Array.fromAsync(data), { hands } = JSON.parse(first + rest.join('')); assert.equal(hands.length, count - 9); assert.ok(!hands.some((h) => late.includes(h.id)))
})

test('a table for a spreadsheet: every cell stays what it is', async () => {
  const lib = open(), one_ = (o) => lib.hands.put({ ...hand({ play: 'UTG f, HJ r250, CO f, BTN f, SB f, BB c | 7h6c2h | BB x, HJ r400, BB f', hero: 'HJ', cards: { HJ: 'AhKd' }, ...o }), ...o }); one_({ title: '=1+1', note: 'He said "no",\nand; left', tags: ['a;b', '-x'], star: true, playedAt: Date.UTC(2024, 0, 2, 3, 4, 5) }); one_({ hero: null, cards: {}, sb: 25, kind: 'tournament' })
  const { name, type, text } = await saved(lib, 'form=csv&sort=oldest'); assert.deepEqual([name, type], ['EightMax-hands.csv', 'text/csv; charset=utf-8'])
  /** A small reader of such tables. */
  const parse = (t, between) => { const rows = [[]]; let cell = '', inside = false; for (let i = 0; i < t.length; i++) { const c = t[i]; if (inside) { if (c === '"' && t[i + 1] === '"') { cell += c; i++ } else if (c === '"') inside = false; else cell += c } else if (c === '"') inside = true; else if (c === between) { rows.at(-1).push(cell); cell = '' } else if (c === '\n') { rows.at(-1).push(cell); cell = ''; rows.push([]) } else if (c !== '\r') cell += c } return rows.slice(0, -1) }
  const table = parse(text.slice(1), ','); assert.equal(text[0], '\ufeff'); assert.ok(text.endsWith('\r\n')); assert.deepEqual(table[0], T.COLUMNS); assert.equal(table.length, 3)
  assert.deepEqual(table[1], ['2024-01-02 03:04:05', lib.hands.list().find((h) => h.star).id, "'=1+1", 'Added from a text', 'Cash game', 'HJ', 'Ah Kd', '7h 6c 2h', '6', '5.5', '3', '', 'HJ wins 5.5 BB', 'yes', 'a;b; -x', 'He said "no",\nand; left']); assert.deepEqual(table[2].slice(3, 11), ['Added from a text', 'Tournament', '', '', '7h 6c 2h', '6', '5.25', '']); assert.equal(table[2].length, T.COLUMNS.length)
  const comma = T.csv({ comma: true }), row = parse(comma.line(lib.hands.list().find((h) => h.star), '@x'), ';')[0]; assert.deepEqual([row[9], row[10], row.at(-1), row.length], ['5,5', '3', "'@x", T.COLUMNS.length], 'where "0,5" is written, semicolons stand between the columns')
  // spreadsheets pass over what nobody can see, and some of them know the signs of a formula also in double width
  const [h] = lib.hands.list(), cells = (x) => { const row = parse(T.csv({ comma: false }).line({ ...h, title: x, tags: [x] }, x), ',')[0]; assert.equal(row.length, T.COLUMNS.length); return [row[2], row[14], row[15]] }, three = (x) => [x, x, x]
  for (const x of ['=1+1', '+1', '-1', '@x', '\u0000=1+1', '\u0001\u001f=1', ' =1', '\t=1', '\n=1', '\u00a0\u3000=1', '\u200b\ufeff+1', '\u202e-1', '\u200d@x', '\uff1d1+1', '\uff0b1', '\uff0d1', '\uff201', '\u0000\uff1d1', '\t1']) assert.deepEqual(cells(x), three("'" + x), JSON.stringify(x))
  for (const x of ['1=1', 'a+b', '"=1+1"', "'=1", '\u0000a=1', '(=1)', '…', '#1']) assert.deepEqual(cells(x), three(x), JSON.stringify(x))
  // a hand from somebody else: signs that nobody can see do not even come in
  const other = open(), link = '=HYPERLINK("http://127.0.0.1:9/?x="&B2,"Click")', file = JSON.parse((await saved(lib, 'form=json')).text); Object.assign(file.hands[0], { title: '\u0000' + link, note: '\u0000=1+1\r\n\u202ex', tags: ['\u0000=2+2', '\u200b-x'] }); file.hands[0].players[0].name = '\u0000=x\u202e'; assert.deepEqual((await other.ask('POST /api/library/import', { text: JSON.stringify(file) })).skipped, [])
  const got = other.hands.get(file.hands[0].id); assert.deepEqual([got.title, got.note, got.tags, got.players[0].name], [link, '=1+1\nx', ['=2+2', '-x'], '=x']); const line = parse((await saved(other, 'form=csv')).text.slice(1), ',').find((x) => x[1] === got.id); assert.deepEqual([line[2], line[14], line[15]], ["'" + link, "'=2+2; -x", "'=1+1\nx"])
})

test('a text that was changed by chance: a hand that can have happened, or a reason; never anything else', () => {
  const luck = new Luck(11), bases = [CASH, TOURNAMENT, LATE('carl: posts small & big blinds $1.50', 'dan: folds\ncarl: raises $3 to $4\nann: calls $4\nbob: folds\neve: folds\n*** FLOP *** [2c 7d 9h]\ncarl: bets $5\nann: folds\nUncalled bet ($5) returned to carl\ncarl collected $10 from pot'), ...engine(1).slice(0, 12).map(({ hand: h }, i) => T.writeText({ ...h, playedAt: 1766440000000, hero: h.players[0].seat }, i + 5))]; let hands = 0, refused = 0
  for (let i = 0; i < 2500; i++) {
    const lines = luck.of(bases).split(/\r?\n/)
    for (let n = 1 + luck.below(3); n > 0; n--) { const at = luck.below(lines.length), to = luck.below(lines.length); switch (luck.below(7)) { case 0: lines.splice(at, 1); break; case 1: lines.splice(to, 0, lines[at]); break; case 2: [lines[at], lines[to]] = [lines[to], lines[at]]; break; case 3: lines[at] = lines[at]?.replace(/\d/, () => String(luck.below(10))); break; case 4: lines[at] = lines[at]?.slice(0, luck.below(lines[at].length + 1)); break; case 5: lines.length = Math.max(1, at); break; default: lines[at] = lines[at]?.replace(/[A-Za-z:$[\]().]/, () => luck.of(['', ' ', ':', '[', ')', '9', 'x'])) } }
    for (const x of read(lines.join('\n'))) { assert.ok(Number.isInteger(x.line) && x.line >= 1 && x.line <= lines.length); if (x.made) { hands++; const { hand: h } = x.made; assert.deepEqual(complete({ ...h, unit: x.about.unit }).hand, h); assert.equal(h.players.reduce((s, p) => s + p.stack - p.before, 0) + h.rake, 0, 'no chips appear or disappear') } else { refused++; assert.match(x.reason, REASON, x.reason); assert.doesNotMatch(x.reason, ODD) } }
  }
  assert.ok(hands > 300 && refused > 800, hands + ' hands, ' + refused + ' refused')
  // the app's own file, with values of other kinds in it
  const strange = [null, -1, 0.5, 1e20, '', 'x', [], {}, true, [null], { a: 1 }, 'Infinity', 52, [[]]], base = [plain({ ...complete(engine(1)[0].hand).hand, origin: 'import', title: 'x', note: '', tags: ['a'], star: false, addedAt: 1, playedAt: 1766440000000, kind: 'cash', rules: { rakePercent: 5, rakeCapBB: 3, prizes: [50, 50], others: [{ players: 3, stackBB: 20 }] }, hero: 0, review: { decisions: [{ step: 0, seat: 0, word: 'best', loss: 0 }] }, unit: { factor: 100, sign: '$' }, seen: { 0: Array(141).fill(0) }, decisions: engine(1)[0].decisions })], lib = open(); let added = 0
  for (let i = 0; i < 1500; i++) {
    const h = plain(base[0]); for (let n = 1 + luck.below(2); n > 0; n--) { let at = h; for (let depth = 0; depth < 4; depth++) { const keys = Object.keys(at); if (!keys.length) break; const k = luck.of(keys); if (at[k] === null || typeof at[k] !== 'object' || luck.below(3) === 0) { if (luck.below(5)) at[k] = luck.of(strange); else delete at[k]; break } at = at[k] } }
    const [x] = read(JSON.stringify(h)); if (!x.made) { assert.match(x.reason, REASON, x.reason); assert.doesNotMatch(x.reason, ODD); continue }
    const { id } = lib.hands.take(x.about, x.made), kept = lib.hands.get(id); added++; assert.ok(kept.playedAt > 0 && Array.isArray(kept.tags) && typeof kept.title === 'string' && typeof kept.note === 'string' && ['cash', 'tournament'].includes(kept.kind)); lib.hands.frames(kept); lib.hands.steps(kept); T.writeText(kept, 1, { names: true }); T.csv().line(lib.hands.summary(kept), kept.note)
  }
  assert.ok(added > 500, String(added)); lib.hands.find(new URLSearchParams('text=x&sort=loss')); lib.hands.overview()
})

test('the routes: more than 4 MB, no text, no room, and other work goes on while a long text is read', async () => {
  const lib = open(), refuses = async (address, x, code, status) => { await assert.rejects(async () => lib.ask(address, x), (e) => told(code)(e) && e.status === status) }
  await refuses('POST /api/library/import', {}, 'bad-request', 400); await refuses('POST /api/library/import', { text: 5 }, 'bad-request', 400); await refuses('POST /api/library/import', { text: ' \n ' }, 'no-text', 400); await refuses('POST /api/library/import', { text: 'ä'.repeat(2000001) }, 'too-large', 413); await refuses('GET /api/library/export', 'form=exe', 'bad-request', 400); await refuses('GET /api/library/export', '', 'no-hands', 404)
  const text = engine(10).map(({ hand: h }, i) => T.writeText({ ...h, playedAt: 1766440000000 + i * 1000, hero: null }, i + 1)).join('\r\n'); let turns = 0; const timer = setInterval(() => turns++, 1), got = await lib.ask('POST /api/library/import', { text: 'x\n' + text }); clearInterval(timer)
  assert.deepEqual([got.added, got.same, got.skipped], [180, 0, [{ line: 1, reason: 'This is not the beginning of a hand.' }]]); assert.equal(new Set(got.ids).size, 180); assert.ok(turns > 5, turns + ' turns'); assert.ok(got.ids.every((id) => lib.hands.get(id).origin === 'import'))
  const some = got.ids.slice(3, 6), file = (await saved(lib, 'form=text&ids=' + some.join(',') + ',ffffffff')).text; assert.deepEqual(read(file).map((x) => H.idsOf(H.keyOf(x.made.hand, x.about.ref)).includes(some[read(file).indexOf(x)]) || x.about.ref), read(file).map((x) => x.about.ref)); assert.equal(read(file).length, 3)
  assert.equal(read((await saved(lib, 'form=text&kind=tournament')).text).length, lib.ask('GET /api/library/hands', 'kind=tournament').total); assert.equal((await saved(lib, 'form=csv&limit=2')).text.split('\r\n').length, 182, 'a file has all hands, not one page')
  // an answer has an end, also when nothing in a long text can be used
  const none = await lib.ask('POST /api/library/import', { text: Array.from({ length: 5003 }, (_, i) => 'Hand #' + (i + 1) + ": Hold'em No Limit (1/2)").join('\n\n') }); assert.equal(none.added + none.same, 0); assert.equal(none.skipped.length, 5001); assert.deepEqual(none.skipped.at(-1), { line: 10005, reason: 'There were 3 more parts that could not be used. This is the last one.' })
  // no room for all
  const dir = folder('small'), full = H.create({ store: (name, o) => new Store({ dir, name, ...o, most: 25 }), changed() {} }), part = await full.routes['POST /api/library/import']({ text }); assert.equal(part.added, 25); assert.equal(part.over, true); assert.equal(full.count, 25); assert.equal(part.skipped.length, 1); assert.match(part.skipped[0].reason, /full.*from here on were not added/i); assert.equal(part.skipped[0].line, read(text)[25].line); assert.equal((await full.routes['POST /api/library/import']({ text: file })).added + 0, 0)
})
