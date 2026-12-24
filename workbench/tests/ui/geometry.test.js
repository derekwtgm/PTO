'use strict'
// The parts of the dashboard that are plain calculation: where the seats go, how the tables share the window, how
// numbers and actions are written. No browser needed.
//   node --test tests/ui/geometry.test.js
const { test, before } = require('node:test'), assert = require('node:assert/strict'), { registerHooks } = require('node:module')

// The browser knows from index.html that these files are modules. Node would ask app/package.json, which speaks only for the service.
registerHooks({ load: (url, about, next) => next(url, url.includes('/app/ui/') ? { ...about, format: 'module' } : about) })
let T, K
before(async () => { T = await import('../../app/ui/table.js'); K = await import('../../app/ui/kit.js') })

const PLATE = { w: 8.9, h: 3.75 }, MIDDLE = { w: 10.6, h: 4.3 }      // em, as in app.css
/** Free width and height of the grid at the three window sizes, without and with a message line, and the letter size there. */
const ROOM = { '1366x768': [1330, 590, 14.07], '1366x768 with a message': [1330, 546, 14.07], '1920x1080': [1880, 836, 16], '1920x1080 with a message': [1880, 786, 16], '3072x1728': [3022, 1428, 20], '3072x1728 with a message': [3022, 1378, 20] }

/** The boxes of a table: every seat and the middle, for a free area of w x h px. */
function boxes(shape, seats, w, h, em) {
  const o = T.oval(shape, seats, w, h, em), at = T.places(shape, seats, o.w, o.h, em)
  assert.equal(at.length, seats)
  return { o, seats: at.map(([x, y]) => ({ l: x - PLATE.w * em / 2, r: x + PLATE.w * em / 2, t: y - PLATE.h * em / 2, b: y + PLATE.h * em / 2, x, y })), middle: { l: (o.w - MIDDLE.w * em) / 2, r: (o.w + MIDDLE.w * em) / 2, t: (o.h - MIDDLE.h * em) / 2, b: (o.h + MIDDLE.h * em) / 2 } }
}
const touch = (a, b) => a.l < b.r - 0.01 && b.l < a.r - 0.01 && a.t < b.b - 0.01 && b.t < a.b - 0.01

function checkTable(shape, seats, w, h, em, where) {
  const b = boxes(shape, seats, w, h, em)
  b.seats.forEach((s, i) => {
    assert.ok(s.l > -0.6 && s.t > -0.6 && s.r < b.o.w + 0.6 && s.b < b.o.h + 0.6, where + ': seat ' + i + ' stands outside')
    for (let k = i + 1; k < b.seats.length; k++) assert.ok(!touch(s, b.seats[k]), where + ': seats ' + i + ' and ' + k + ' overlap')
    assert.ok(!touch(s, b.middle), where + ': seat ' + i + ' covers the shared cards or the pot')
  })
  // clockwise: from seat to seat the angle around the centre grows, and all steps together are less than one turn
  const turn = b.seats.map((s) => Math.atan2(-(s.x - b.o.w / 2) / b.o.w, (s.y - b.o.h / 2) / b.o.h) / (2 * Math.PI)), steps = turn.slice(1).map((a, i) => (a - turn[i] + 1) % 1)
  assert.ok(steps.every((x) => x > 0) && steps.reduce((x, y) => x + y, 0) < 1, where + ': the seats are not in clockwise order: ' + turn.map((a) => a.toFixed(2)))
}

test('no seat covers another seat or the shared cards, for 1 to 10 players in both shapes and many sizes', () => {
  let n = 0
  for (const shape of ['wide', 'tall']) for (let seats = 1; seats <= (shape === 'tall' ? 8 : 10); seats++) {
    const need = T.needs(shape, seats)
    for (const em of [10.4, 14, 20, 33]) for (const [fx, fy] of [[1, 1], [1.3, 1], [1, 1.4], [2.5, 1], [1, 2.5], [1.7, 1.7]]) {
      const w = (need.w - 1.3) * em * fx, h = (need.h - 2.1 - 2.1 - 0.3) * em * fy
      checkTable(shape, seats, w, h, em, shape + ', ' + seats + ' seats, ' + w.toFixed(0) + 'x' + h.toFixed(0) + ' px, em ' + em); n++
    }
  }
  assert.ok(n > 300)
})

test('1 to 10 tables fill the window without scrolling at the three window sizes, with readable letters', () => {
  for (const [name, [w, h, rem]] of Object.entries(ROOM)) for (const seats of [2, 6, 8]) for (let n = 1; n <= 10; n++) {
    const p = T.plan(n, seats, w, h, rem), where = name + ', ' + n + ' tables, ' + seats + ' seats', gap = 0.8 * rem
    assert.equal(p.height, null, where + ' has to scroll'); assert.ok(p.cols * p.rows >= n && (p.cols - 1) * p.rows < n + p.rows, where)
    assert.ok(p.em >= 10.4, where + ': letters of ' + p.em.toFixed(1) + ' px')
    const cw = (w - gap * (p.cols - 1)) / p.cols - (p.why === 'side' ? 19 * rem : 0), ch = (h - gap * (p.rows - 1)) / p.rows - (p.why === 'below' ? 15.4 * rem : 0), need = T.needs(p.shape, seats)
    assert.ok(need.w * p.em <= cw + 0.01 && need.h * p.em <= ch + 0.01, where + ' does not fit')
    checkTable(p.shape, seats, cw - 1.3 * p.em, ch - 4.2 * p.em, p.em, where)
  }
})

test('one to four tables also show the values of the choices, at least on a large window', () => {
  const [w, h, rem] = ROOM['3072x1728']
  for (const n of [1, 2, 4]) assert.notEqual(T.plan(n, 8, w, h, rem).why, 'none', n + ' tables')
})

test('a message line that comes and goes does not turn the tables around', () => {
  const form = (p) => [p.cols, p.shape, p.why]
  for (const base of ['1366x768', '1920x1080', '3072x1728']) for (let n = 1; n <= 10; n++) for (const seats of [6, 8]) {
    const [w, h, rem] = ROOM[base], [w2, h2] = ROOM[base + ' with a message'], where = base + ', ' + n + ' tables, ' + seats + ' seats'
    const calm = T.plan(n, seats, w, h, rem), told = T.plan(n, seats, w2, h2, rem, calm), again = T.plan(n, seats, w, h, rem, told)
    // one exception: nine tables on the smallest window, where the letters would become too small to read
    if (!(n === 9 && base === '1366x768')) assert.deepEqual(form(told), form(calm), where + ' turn when the message comes')
    assert.deepEqual(form(again), form(told), where + ' turn when the message goes')
  }
})

test('a window that is too small gives a page to scroll, not tiny letters', () => {
  for (const [w, h] of [[900, 500], [1330, 400], [700, 900], [500, 1200]]) { const p = T.plan(10, 8, w, h, 14); assert.ok(p.height > 0 && p.em >= 10.4 && p.cols * p.rows >= 10, w + 'x' + h); assert.ok(p.height * p.rows + 0.8 * 14 * (p.rows - 1) > h, w + 'x' + h + ' would not need to scroll') }
  // sizes that make no sense (a window that is being closed) must not end in an error
  for (const [w, h] of [[1, 1], [0, 0], [50, 2000]]) assert.ok(T.plan(10, 8, w, h, 14).cols >= 1)
})

test('numbers are written the same way everywhere', () => {
  const nbsp = '\u00a0'
  assert.deepEqual([K.bb(250, 100), K.bb(0, 100), K.bb(99994, 100), K.bb(100000, 100), K.bb(1234567, 100), K.bb(null, 100), K.bb(5, 0)], ['2.5', '0.0', '999.9', '1,000', '12,346', '–', '–']); assert.deepEqual([265, 315, 585, 1495, 5].map((x) => K.bb(x, 100)), ['2.7', '3.2', '5.9', '15.0', '0.1'])      // halves go up, as everybody expects
  assert.deepEqual([K.signed(1.519), K.signed(-0.4), K.signed(0), K.signed(-0.004), K.signed(0.005), K.signed(NaN), K.signed('1')], ['+1.52', '−0.40', '0.00', '0.00', '+0.01', '–', '–'])
  assert.deepEqual([K.ms(1500), K.ms(84.4), K.ms(undefined)], ['1,500' + nbsp + 'ms', '84' + nbsp + 'ms', '–'])
  assert.deepEqual([K.percent(12.4), K.percent(null)], ['12%', '–'])
  assert.deepEqual([K.duration(0), K.duration(59999), K.duration(60000), K.duration(1800400), K.duration(3600000), K.duration(5400000), K.duration(3661000)], ['0 s', '59 s', '1 min', '30 min', '1 h', '1 h 30 min', '1 h 1 min'])
  assert.deepEqual([K.gigabytes(512), K.gigabytes(65192), K.gigabytes(null)], ['512' + nbsp + 'MB', '63.7' + nbsp + 'GB', '–'])
  assert.deepEqual([K.plural(1, 'table'), K.plural(3, 'table')], ['1 table', '3 tables'])
  assert.deepEqual([K.listed([1]), K.listed([1, 3]), K.listed([1, 3, 7])], ['1', '1 and 3', '1, 3 and 7'])
})

test('actions and choices in words', () => {
  const say = (a) => K.said(a, 100).replace(/\u00a0/g, ' ')
  assert.equal(say({ type: 'fold' }), 'folds'); assert.equal(say({ type: 'check' }), 'checks')
  assert.equal(say({ type: 'call', paid: 150 }), 'calls 1.5 BB'); assert.equal(say({ type: 'call', paid: 2300, allIn: true }), 'calls all-in with 23.0 BB')
  assert.equal(say({ type: 'raise', amount: 250 }), 'raises to 2.5 BB'); assert.equal(say({ type: 'raise', amount: 2500, allIn: true }), 'goes all-in to 25.0 BB')
  assert.equal(say({}), 'acts'); assert.equal(say(null), 'acts'); assert.equal(say({ type: 'dance' }), 'dance')
  assert.deepEqual(['fold', 'check', 'call'].map((type) => K.choiceName({ type }, 100)), ['Fold', 'Check', 'Call'])
  // the first raise of a round after the flop is a bet
  const could = (type, street, allIn = false) => say({ type: 'raise', amount: 300, allIn, street, choices: [{ type }, { type: 'raise', amount: 300 }] })
  assert.deepEqual([could('check', 'flop'), could('check', 'river'), could('call', 'turn'), could('check', 'preflop'), could('check', 'flop', true)], ['bets 3.0 BB', 'bets 3.0 BB', 'raises to 3.0 BB', 'raises to 3.0 BB', 'goes all-in to 3.0 BB'])
  assert.deepEqual([K.choiceName({ type: 'raise', amount: 250 }, 100, false, true), K.choiceName({ type: 'raise', amount: 250 }, 100, true, true), K.choiceName({ type: 'check' }, 100, false, true)], ['Bet 2.5', 'All-in 2.5', 'Check'])
  assert.equal(K.choiceName({ type: 'raise', amount: 250 }, 100), 'Raise to 2.5'); assert.equal(K.choiceName({ type: 'raise', amount: 2500 }, 100, true), 'All-in 25.0')
  const choices = [{ type: 'fold' }, { type: 'raise', amount: 200 }, { type: 'raise', amount: 2500 }]
  assert.deepEqual([K.colourOf({ type: 'fold' }), K.colourOf({ type: 'check' }), K.colourOf({ type: 'raise', amount: 200 }, choices), K.colourOf({ type: 'raise', amount: 2500 }, choices)], ['fold', 'call', 'small', 'raise'])
  assert.equal(K.cardWords(0), 'two of clubs'); assert.equal(K.cardWords(51), 'ace of spades'); assert.equal(K.cardWords(52), 'hidden card'); assert.equal(K.cardWords(null), 'hidden card')
})

test('the state of a table in words, also when parts are missing', () => {
  const seats = [{ position: 'BTN' }, { position: 'SB' }]
  assert.deepEqual(T.stateOf({ status: 'thinking', actor: 1, seats }), ['busy', 'SB is thinking'])
  assert.deepEqual(T.stateOf({ status: 'acting', decision: { position: 'BTN' } }), ['good', 'BTN has acted'])
  assert.deepEqual(T.stateOf({ status: 'held' }), ['warn', 'On hold'])
  assert.deepEqual(T.stateOf({ status: 'something new', text: 'Being polished' }), ['off', 'Being polished'])
  for (const odd of [null, undefined, {}, { status: 5 }, { status: 'thinking' }, { status: 'thinking', seats: 'x', actor: 'y' }]) assert.ok(T.stateOf(odd)[1].length > 3)
})
