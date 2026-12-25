'use strict'
// What the solver thought about a decision: every choice with its estimate and how often it is taken, which hands the others
// can still hold, the short remarks, and the old way of deciding as before. Also what a cash game and a tournament tell.
//   node --test tests/ui/decision.test.js
const { test, before } = require('node:test'), assert = require('node:assert/strict'), { registerHooks } = require('node:module')
const { ui } = require('./browser.js')

registerHooks({ load: (url, about, next) => next(url, url.includes('/app/ui/') ? { ...about, format: 'module' } : about) })
let D
before(async () => { D = await import('../../app/ui/decision.js') })
const plain = (x) => x.replace(/[\u00a0\s]+/g, ' ').trim()

// ---- words, without a browser

test('how often a choice is taken: rare is not never, nearly always is not always', () => {
  assert.deepEqual([0, 0.1, 0.4, 0.5, 1.5, 61.7, 99.4, 99.9, 100].map(D.times), [0, 1, 1, 1, 2, 62, 99, 99, 100]); assert.deepEqual([-1, 101].map(D.times), [0, 100])
})

test('what the others can still hold', () => {
  const name = (seat) => ['UTG', 'BTN', 'SB', 'BB'][seat], says = (list) => D.holding(list.map(([seat, percent]) => ({ seat, percent })), name)
  assert.deepEqual(says([[1, 21.2]]), ['BTN: about 21% of all hands']); assert.deepEqual(says([[1, 100], [2, 100], [3, 34.6]]), ['BB: about 35% of all hands', 'BTN and SB: still any hand']); assert.deepEqual(says([[0, 9.94], [1, 9.95], [2, 0.1], [3, 0.04]]), ['UTG: about 9.9% of all hands', 'BTN: about 10% of all hands', 'SB: about 0.1% of all hands', 'BB: less than 0.1% of all hands'])
  assert.deepEqual(says([[1, 100]]), ['BTN: still any hand']); for (const odd of [null, undefined, 'x', [null, 5, { seat: 1 }, { seat: 1, percent: 'x' }]]) assert.deepEqual(D.holding(odd, name), [])
})

test('what the solver thinks of a decision of the user', () => {
  const says = (x, words) => assert.equal(plain(D.verdict(x, 100)), words), flop = { street: 'flop', choices: [{ type: 'check' }] }
  says({ type: 'call', amount: 0, best: { type: 'call', amount: 0 }, loss: 0, evUnit: 'bb' }, 'The solver saw nothing better.'); says({ type: 'call', amount: 0, best: { type: 'fold', amount: 0 }, loss: 1.234, evUnit: 'bb' }, 'To fold looked better to the solver. Estimated loss: 1.23 BB.'); says({ type: 'raise', amount: 900, best: { type: 'raise', amount: 300 }, loss: 0.2, evUnit: 'bb', ...flop }, 'To bet 3.0 BB looked better to the solver. Estimated loss: 0.20 BB.')
  says({ type: 'raise', amount: 900, best: { type: 'raise', amount: 300 }, loss: 0.7, evUnit: 'prize', street: 'preflop' }, 'To raise to 3.0 BB looked better to the solver. Estimated loss: 0.70% of the prizes.'); says({ type: 'call', amount: 0, best: { type: 'fold', amount: 0 }, loss: 0.001, evUnit: 'bb' }, 'To fold looked just as good to the solver.'); says({ type: 'call', best: null, loss: null }, 'The solver has no estimate for this decision.')
  // the solver would usually have done the same: then nobody may read that it was a mistake in its eyes
  const c = (type, amount, share) => ({ type, amount, share }); says({ type: 'call', amount: 0, best: { type: 'fold', amount: 0 }, loss: 1.54, evUnit: 'bb', choices: [c('fold', 0, 16.8), c('call', 0, 83.2)] }, 'By the estimate alone, to fold looked better. But the solver takes your choice most often. Estimated loss: 1.54 BB.')
  says({ type: 'raise', amount: 700, best: { type: 'call', amount: 0 }, loss: 0.3, evUnit: 'bb', choices: [c('call', 0, 40), c('raise', 600, 60), c('raise', 700, 0)] }, 'To call looked better to the solver. Estimated loss: 0.30 BB.')
  assert.deepEqual([D.wouldDo({ type: 'fold' }, 100), D.wouldDo({ type: 'raise', amount: 450 }, 100, false, false), D.wouldDo({ type: 'raise', amount: 450 }, 100, false, true), D.wouldDo({ type: 'raise', amount: 450 }, 100, true, true), D.wouldDo(null, 100)].map(plain), ['fold', 'raise to 4.5 BB', 'bet 4.5 BB', 'go all-in', '–'])
  assert.equal(plain(D.sentence({ by: 'you', position: 'BTN', type: 'raise', amount: 250, bb: 100 }, {})), 'You raise to 2.5 BB'); assert.equal(plain(D.sentence({ position: 'BTN', type: 'raise', amount: 250 }, { bb: 100 })), 'BTN raises to 2.5 BB')
})

// ---- on the page

const MIX = 'The solver mixes its play so that it cannot be read, and it also follows what it has learned. So it does not always take the best estimate.'

/** Gives the first table a decision made by hand. */
const decide = async (d, change) => { d.f.patch = (s) => { const x = s.tables[0].decision; Object.assign(x, { id: 777 + d.f.rev, type: 'call', amount: 0, paid: 150, allIn: false, close: false, learned: true, exact: false, samples: 4096, ms: 90, solverMs: 80, waitMs: 0, evUnit: 'bb', mode: '5.40' }, typeof change === 'function' ? change(x, s) : change); return s }; d.f.changed(); d.f.push(); await d.drawn() }
const rows = (d) => d.page.evaluate(() => [...document.querySelectorAll('.detail .decision .choices li')].map((l) => ({ name: l.querySelector('.name').textContent.replace(/\u00a0/g, ' '), value: l.querySelector('.value').textContent, share: l.querySelector('.share').checkVisibility() ? l.querySelector('.share').textContent : null, never: l.hasAttribute('data-never'), said: l.getAttribute('aria-label').replace(/\u00a0/g, ' '), light: Math.round(Number(/^rgb\((\d+)/.exec(getComputedStyle(l.querySelector('.name')).color)[1])) })))
const facts = (d) => d.page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.detail .facts > div')].filter((x) => x.checkVisibility()).map((x) => [x.querySelector('dt').textContent, x.querySelector('dd').innerText.replace(/\u00a0/g, ' ')])))
const notes = (d) => d.page.evaluate(() => [...document.querySelectorAll('.detail .decision .why .unit, .detail .decision .tag')].filter((x) => x.checkVisibility()).map((x) => x.textContent.replace(/[\u00a0\s]+/g, ' ').trim()))
const C = (type, ev, share, amount = 0, chosen = false) => ({ type, amount, ev, share, chosen })

ui('each choice: its estimate and how often it is taken; what is never taken is grey', { scene: 'playing', tables: 1 }, async (d) => {
  await decide(d, { choices: [C('fold', 0, 0), C('call', 1.24, 61.8, 0, true), C('raise', 1.31, 38, 600), C('raise', -0.4, 0.2, 900), C('raise', -2.5, 0, 2490)] }); const all = await rows(d)
  assert.deepEqual(all.map((r) => [r.name, r.value, r.share, r.never]), [['Fold', '0.00', 'never', true], ['Call', '+1.24', '62 of 100 times', false], ['Raise to 6.0', '+1.31', '38 of 100 times', false], ['Raise to 9.0', '−0.40', '1 of 100 times', false], ['Raise to 24.9', '−2.50', 'never', true]].map((r, i) => i === 4 ? [all[4].name, ...r.slice(1)] : r)); assert.match(all[4].name, /^(Raise to|All-in) 24\.9$/)
  assert.deepEqual(all.slice(0, 2).map((r) => r.said), ['Fold: 0.00 big blinds, never taken', 'Call: +1.24 big blinds, taken 62 of 100 times, chosen']); assert.ok(all[0].light < all[2].light && all[2].light <= all[1].light, 'the chosen one is brightest, the ones never taken are quiet')
  assert.deepEqual(await notes(d), ['Expected gain in big blinds, compared with folding, and how often it is taken', 'By the estimate alone, raise to 6.0 BB looked 0.07 BB better.', MIX]); await d.clean('a mixed decision')
  // always the same choice, although another one has the better estimate: that must be explained too
  await decide(d, { choices: [C('fold', 0, 100, 0, true), C('call', 0.3, 0)], type: 'fold' }); assert.deepEqual((await notes(d)).slice(1), ['By the estimate alone, call looked 0.30 BB better.', MIX])
  // always the same choice, and it has the best estimate: nothing to explain
  await decide(d, { choices: [C('fold', 0, 0), C('call', 1.24, 100, 0, true), C('raise', 0.9, 0, 600)] }); assert.deepEqual((await notes(d)).slice(1), ['The next best choice, raise to 6.0 BB, looked 0.34 BB worse.']); assert.equal((await rows(d))[1].share, '100 of 100 times')
  await decide(d, { choices: [C('check', 1.24, 100, 0, true)], type: 'check', samples: 0 }); assert.equal((await facts(d))['Based on'], 'nothing to calculate, there was only one choice'); await decide(d, { choices: [], samples: 0 }); assert.equal((await notes(d))[0], 'No values for this decision')
})

ui('a rare situation, a close decision, and what the others can hold', { scene: 'playing', tables: 1 }, async (d) => {
  await decide(d, (x, s) => ({ learned: false, choices: [C('fold', 0, 0), C('call', 1.2, 100, 0, true)], assumed: s.tables[0].seats.filter((y) => y.seat !== x.seat).slice(0, 3).map((y, i) => ({ seat: y.seat, percent: [21.2, 100, 3.24][i] })) })); const names = d.f.state().tables[0].seats.filter((y) => y.seat !== d.f.state().tables[0].decision.seat).map((y) => y.position)
  assert.ok((await notes(d)).includes('Rare situation. The solver met nothing like it while it learned, so only the estimates counted.')); assert.equal((await facts(d))['Others can hold'], names[0] + ': about 21% of all hands\n' + names[2] + ': about 3.2% of all hands\n' + names[1] + ': still any hand'); assert.equal((await facts(d))['Based on'], '4,096 calculated hands, each played to its end'); await d.clean('a rare situation')
  const NEW = 'The solver mixes its play so that it cannot be read. So it does not always take the best estimate.'; assert.equal((await notes(d)).includes(NEW), false); await decide(d, { learned: false, type: 'fold', choices: [C('fold', 0, 9, 0, true), C('call', 3.46, 91)] }); assert.ok((await notes(d)).includes(NEW), 'mixed, and nothing was learned')
  // a size of the user that the solver never takes: only valued. It is no reason to speak of mixing, however good it looks
  const VALUED = 'Your choice is not one of those that the solver considers here. It was valued just for this comparison.', mine = { ...C('raise', 1.07, 0, 400, true), also: true }
  await decide(d, { type: 'raise', amount: 400, choices: [C('fold', 0, 0), C('raise', 0.29, 100, 220), mine, C('raise', -0.3, 0, 2490)] }); assert.deepEqual((await notes(d)).slice(-1), [VALUED])
  await decide(d, { type: 'raise', amount: 400, choices: [C('fold', 0, 30), C('raise', 0.29, 70, 220), mine] }); assert.deepEqual((await notes(d)).slice(-1), [VALUED + ' ' + MIX])
  await decide(d, { close: true, samples: 16384, choices: [C('fold', 0, 0), C('call', 1.2, 55, 0, true), C('raise', 1.21, 45, 600)] }); assert.ok((await notes(d)).includes('Close decision. At first it was not clear which choice is best, so the solver calculated four times as many hands.')); assert.equal((await facts(d))['Based on'], '16,384 calculated hands, each played to its end'); assert.equal((await notes(d)).some((x) => x.startsWith('Rare')), false)
  // the names are those of the moment of the decision, also when the next hand has begun and everybody has moved on
  await decide(d, (x) => ({ assumed: [{ seat: (x.seat + 1) % 8, percent: 12 }], choices: [C('call', 1, 100, 0, true)] })); const before = (await facts(d))['Others can hold'], kept = structuredClone(d.f.state().tables[0].decision); d.f.patch = (s) => { s.tables[0].decision = kept; s.tables[0].seats.forEach((x, i, l) => { x.position = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'][i] }); return s }; d.f.push(); await d.says('.detail .when', /in the previous hand/); assert.equal((await facts(d))['Others can hold'], before); assert.match(before, /^[A-Z+\d]+: about 12% of all hands$/)
})

ui('a tournament with prizes: the estimates are shares of the prizes', { scene: 'playing', tables: 1, config: { mode: 'tournament', payouts: 'top3' } }, async (d) => {
  await decide(d, { evUnit: 'prize', choices: [C('fold', 12.1, 20), C('call', 12.44, 80, 0, true)] }); assert.deepEqual((await rows(d)).map((r) => [r.value, r.share]), [['12.10', '20 of 100 times'], ['12.44', '80 of 100 times']]); assert.equal((await rows(d))[1].said, 'Call: 12.44 percent, taken 80 of 100 times, chosen'); assert.deepEqual((await notes(d)).slice(0, 2), ['Expected share of the prize pool in percent, and how often it is taken', 'The next best choice, fold, looked 0.34 points worse.'])
})

ui('the old way of deciding looks as it always did', { scene: 'playing', tables: 1, config: { solver: '5.39' } }, async (d) => {
  await decide(d, { mode: '5.39', samples: 32768, close: true, assumed: [], choices: [C('fold', 0, null), C('call', 1.24, null, 0, true), C('raise', 0.9, null, 600)] }); assert.deepEqual((await rows(d)).map((r) => [r.name, r.value, r.share, r.never]), [['Fold', '0.00', null, false], ['Call', '+1.24', null, false], ['Raise to 6.0', '+0.90', null, false]]); assert.equal((await rows(d))[1].said, 'Call: +1.24 big blinds, chosen')
  assert.deepEqual(await notes(d), ['Expected gain in big blinds, compared with folding', 'The next best choice, raise to 6.0 BB, looked 0.34 BB worse.', 'Close decision. At first it was not clear which choice is best, so the solver calculated twice as many hands.']); const f = await facts(d); assert.equal(f['Based on'], '32,768 calculated hands'); assert.equal('Others can hold' in f, false); await d.clean('the old way')
  await decide(d, { mode: '5.39', exact: true, samples: 990, assumed: [], choices: [C('check', 0.3, null, 0, true)] }); assert.equal((await facts(d))['Based on'], 'every possible hand of the opponent, 990 in all')
})

ui('beside the tables: the same in short', { scene: 'playing', tables: 2, size: 'desk' }, async (d) => {
  await decide(d, { choices: [C('fold', 0, 0), C('call', 1.24, 61.8, 0, true), C('raise', 1.31, 38, 600)] }); const box = '#grid .table:first-child .why'; await d.says(box, 'Expected gain in BB, and how often taken'); assert.equal(plain(await d.page.locator(box + ' .choices').innerText()), 'Fold 0.00 never Call +1.24 62% Raise to 6.0 +1.31 38%'); assert.equal(await d.page.locator(box + ' li').nth(1).getAttribute('aria-label'), 'Call: +1.24 big blinds, taken 62 of 100 times, chosen'); await d.clean('beside the tables')
})

// ---- the games

ui('a cash game: what everybody bought in and won or lost, the rake, the straddle', { scene: 'playing', tables: 1, config: { mode: 'cash', stackBB: 40, rake: 5, rakeCap: 3, straddle: true } }, async (d) => {
  await d.says('.detail .tour', 'Blinds 0.5 and 1.0 BB, ante 0.1 BB from everybody, straddle 2.0 BB.'); d.f.advance(300); d.f.push(); await d.drawn(); const { cash, seats, bb } = d.f.state().tables[0], one = (x) => (Math.round(Math.abs(x) * 10 / bb) / 10).toFixed(1)
  const table = await d.page.evaluate(() => [...document.querySelectorAll('.accounts tbody tr')].map((r) => [...r.children].map((c) => c.textContent.replace(/\u00a0/g, ' ')))); assert.deepEqual(table, cash.seats.map((x) => ['Seat ' + (x.seat + 1) + (seats[x.seat].position ? ' (' + seats[x.seat].position + ')' : ''), one(x.boughtIn) + ' BB', (x.result > 0 ? '+' : x.result < 0 ? '−' : '') + one(x.result) + ' BB']))
  assert.ok(cash.rake > 0); await d.says('.accounts', 'Taken from the pots so far: ' + one(cash.rake) + ' BB.'); assert.equal(cash.seats.reduce((s, x) => s + x.result, 0), -cash.rake, 'the accounts of the stand-in balance'); await d.clean('the accounts')
  // the straddle on the seat, right after the deal
  for (let i = 0; i < 400 && d.f.tables[0].status !== 'dealing'; i++) d.f.tables[0].step(); d.f.push(); await d.drawn(); assert.match(await d.page.evaluate(() => [...document.querySelectorAll('.detail .seat .sr')].map((x) => x.textContent.replace(/\u00a0/g, ' ')).join(' | ')), /straddle 2\.0 BB/)
  await d.scene('playing', { tables: 1, mode: 'cash', ante: 'none' }); await d.says('.detail .tour', 'Blinds 0.5 and 1.0 BB, no ante.'); await d.says('.accounts', 'Nothing was taken from the pots.'); await d.scene('playing', { tables: 1 }); assert.equal(await d.page.locator('.accounts').isVisible(), false)
})

ui('a tournament tells its level, who is left and when the blinds go up', { scene: 'playing', tables: 1, config: { mode: 'tournament', ante: 'big', blinds: 'rising', levelHands: 3 } }, async (d) => {
  await d.says('.detail .tour', /^Tournament 1, level 1\. Blinds 50\/100, ante 100 from the big blind for all\. \d of 8 players left\. The blinds go up (in \d hands?|with the next hand)\.$/); const say = async (t, words) => { d.f.patch = (s) => { Object.assign(s.tables[0].tournament, t); return s }; d.f.changed(); d.f.push(); await d.says('.detail .tour', words) }
  await say({ handsToNextLevel: 0 }, 'The blinds go up with the next hand.'); await say({ handsToNextLevel: 1 }, 'The blinds go up in 1 hand.'); await say({ number: 2, handsToNextLevel: null, lastWinner: 'Seat 3' }, /^Tournament 2, .* players left\. Last winner: Seat 3\.$/)
})
