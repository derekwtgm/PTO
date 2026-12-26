'use strict'
// Texts that somebody has made on purpose, so that reading them takes long. Everything the app does runs in one thread, and a decision at a table has 1,500 ms, so no
// piece of work on a text may take longer than about half a second. Processor time counts here, not the clock: other programs can be busy at the same time.
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const { LIBRARY } = require('./helpers.js'), T = require(path.join(LIBRARY, 'text.js')), { readRange } = require(path.join(LIBRARY, 'ranges.js'))

const MOST = 500, SIZE = 3.99e6, busy = (f) => { const before = process.cpuUsage(), out = f(), { user, system } = process.cpuUsage(before); return [out, (user + system) / 1000] }
/** So often this piece of a line, for a line that is as long as the reader looks at. */
const line = (x, more = '') => more + x.repeat(Math.ceil((1990 - more.length) / x.length)).slice(0, 1990 - more.length)
const HEAD = "Hand #1: Hold'em No Limit (50/100) - 2023/07/14 22:15:30 UTC\n", SEATS = "Table 'A' 6-max Seat #1 is the button\nSeat 1: ann (10000 in chips)\nSeat 2: bob (10000 in chips)\n", BLINDS = 'ann: posts small blind 50\nbob: posts big blind 100\n*** HOLE CARDS ***\nDealt to ann [Ah Kd]\n'
const full = (first, x) => first + (x + '\n').repeat(Math.floor((SIZE - first.length) / (x.length + 1)))
/** Many hands with 20 such lines at the top of each. */
const tops = (x) => { const one = "Hand #1: Hold'em No Limit\n" + (x + '\n').repeat(20) + SEATS + 'ann: posts small blind 50\nbob: posts big blind 100\nann: folds\n\n'; return one.repeat(Math.floor(SIZE / one.length)) }
const raises = () => { let out = HEAD + SEATS.replaceAll('10000', '900000000000') + BLINDS, to = 100; for (let n = 0; out.length < SIZE - 100; n++) out += (n % 2 ? 'bob' : 'ann') + ': raises 100 to ' + (to += 100) + '\n'; return out }

test('a crafted text of 4 MB: no piece of the reading takes long, and what is said about it is a reason like any other', () => {
  for (const [name, text] of Object.entries({
    'brackets behind an action': full(HEAD + SEATS + BLINDS, line('[', 'ann: folds ')), 'brackets behind a street': full(HEAD + SEATS + BLINDS, line('[', '*** TURN *** ')), 'brackets of the shared cards': full(HEAD + SEATS + BLINDS, line('[a', 'Board ')), 'first, first, first': full(HEAD + SEATS + BLINDS, line('first ', '*** ')), 'a number without an end': full(HEAD + SEATS + BLINDS, line('1', 'ann: calls ')),
    'chips without an end': full(HEAD, line('1', 'Seat 1: ann (')), 'blinds without an end': tops(line('1/')), 'players without an end': tops(line('number of player ')), 'dates': tops(line('03/04/2023 10:00 XYZ [')), 'antes': full(HEAD + SEATS, 'ann: posts the ante 1'), 'antes of somebody who is all-in': full(HEAD + SEATS, 'ann: posts the ante 1 and is all-in'), 'raises': raises(), 'seats': full(HEAD, 'Seat 1: a (1)'),
    'only line ends': 'x' + '\n'.repeat(SIZE), 'line ends in a hand': HEAD + SEATS + '\n'.repeat(SIZE - 300) + 'x', 'only first lines': 'Hand #1\n\n'.repeat(SIZE / 9), 'a single line': '['.repeat(SIZE), 'lists in lists': '['.repeat(SIZE / 2) + ']'.repeat(SIZE / 2), 'lists in a hand': '{"players":[],"actions":[],"board":[],"x":' + '{"a":'.repeat(6e5) + '1' + '}'.repeat(6e5) + '}', 'lines of the own form': '{\n'.repeat(SIZE / 20),
    // a hand of the app's own file, with a review or kept decisions as large as they can be
    ...Object.fromEntries([['squares in a review', 'review', (n) => ({ step: n, seat: n % 2, word: null, assumed: Array(8).fill({ seat: 1, percent: 50, cells: Array(169).fill(50) }) })], ['choices in a review', 'review', (n) => ({ step: n, seat: n % 2, word: null, choices: Array(64).fill({ type: 'raise', amount: 1, ev: 1, also: true }) })], ['choices of kept decisions', 'decisions', () => ({ seat: 0, cards: [1, 2], board: [], choices: Array(64).fill({ type: 'raise', amount: 1, value: 1 }) })], ['signs that nobody can see', 'note', () => '\u0000']].map(([name, field, one]) => {
      const actions = Array.from({ length: 1000 }, (_, i) => ({ seat: i % 2, type: 'raise', amount: 200 + 100 * i })), hand = { players: [0, 1].map((seat) => ({ seat, before: 1e9 })), actions, board: [], sb: 50, bb: 100, ante: 0, anteType: 'none', straddle: 0, dealer: 0, unfinished: true }, size = JSON.stringify(hand).length + 100, list = []; for (let n = 0, left = SIZE - size; n < 1000 || field === 'note'; n++) { const x = one(n); if ((left -= JSON.stringify(x).length + 1) < 0) break; list.push(x) }
      return [name, JSON.stringify({ ...hand, ...(field === 'note' ? { title: list.join(''), players: hand.players.map((p) => ({ ...p, name: list.join('').slice(0, 200) })) } : { [field]: field === 'review' ? { decisions: list } : list.slice(0, 500) }) })]
    })),
  })) {
    assert.ok(text.length <= 4e6, name)
    // a processor that has a lot to do needs longer for the same work: only what is slow three times is slow
    let longest = 0; for (let tries = 0; tries < 3 && (!tries || longest > MOST); tries++) {
      longest = 0; let all = 0
      for (const it = T.pieces(text); ;) {
        const [{ value: x, done }, ms] = busy(() => it.next()); longest = Math.max(longest, ms); all += ms; if (done) break
        assert.ok(ms < 20 * MOST && all < 60 * MOST, name + ' does not come to an end: ' + ms + ' ms'); if (!x) continue
        assert.ok(Number.isInteger(x.line) && x.line >= 1, name); assert.equal(x.error, undefined, name); if (!x.made) { assert.match(x.reason, /^\S[^\n{}<>]{5,200}[.?]$/, name); assert.doesNotMatch(x.reason, /undefined|NaN|\bnull\b|Infinity/, name) }
      }
    }
    assert.ok(longest <= MOST, name + ': one piece takes ' + Math.round(longest) + ' ms')
  }
  // also while nothing is ready yet, others get their turn: while the lines are put in order, while the hands are looked for, while damaged lines are left out
  for (const [text, least] of [['x\n'.repeat(1e5), 200], [('Hand #1\n' + 'x\n'.repeat(3)).repeat(2e4), 200], ['{\n' + '\n'.repeat(1e5), 100]]) { const rests = [...T.pieces(text)].filter((x) => x === null).length; assert.ok(rests >= least - 2, text.slice(0, 9) + rests + ' rests') }
})

test('the longest hand that is read to its end: also the worst lines cost little more than others, so no search begins again at every sign', () => {
  const first = HEAD + SEATS + BLINDS, tries = (text) => { let least = Infinity; for (let i = 0; i < 7; i++) least = Math.min(least, busy(() => [...T.read(text)])[1]); return least }, lines = (x, n = 95) => first + (x + '\n').repeat(n)
  tries(lines(line('x '))); const usual = tries(lines(line('ann: folds x ')))      // the first time everything takes longer
  for (const [name, text] of Object.entries({ 'brackets behind an action': lines(line('[', 'ann: folds ')), 'brackets of cards': lines(line('[', 'Board ')), 'first, first, first': lines(line('first ', '*** ')), 'chips without an end': (HEAD + Array.from({ length: 20 }, (_, i) => line('1', 'Seat ' + (i + 1) + ': p' + i + ' (100) (') + '\n').join('') + '\n').repeat(4), 'players without an end': tops(line('number of player ')).slice(0, 41000), 'blinds without an end': tops(line('1/')).slice(0, 41000) })) { const ms = tries(text); assert.ok(ms < 40 + 5 * usual, name + ': ' + Math.round(ms) + ' ms, other lines ' + Math.round(usual) + ' ms') }
})

test('a crafted range of 40,000 letters does not take long either', () => {
  for (const piece of [' ', '\t', ': ', ' :', ' %', '- ', '1', '22+ ', '100% ', 'random,', 'AKs:0.5 ']) {
    const text = piece.repeat(40000 / piece.length | 0); let ms = Infinity
    for (let tries = 0; tries < 3 && ms > MOST; tries++) [, ms] = busy(() => { try { return readRange(text) } catch (e) { assert.equal(e.code, 'bad-range'); return null } })
    assert.ok(ms <= MOST, JSON.stringify(piece) + ' takes ' + Math.round(ms) + ' ms')
  }
  assert.equal(readRange('QQ+ ,  AKs  :  0.5 , 99  -  66, AKo : 50 %').text, readRange('QQ+, AKs:0.5, 99-66, AKo:50%').text, 'spaces do not matter')
})
