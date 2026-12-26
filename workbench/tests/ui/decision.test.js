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
  // 5.41 also tells how sure the loss is: within twice its standard error nobody may read of a mistake, within three times it says so
  const fold = { type: 'call', amount: 0, best: { type: 'fold', amount: 0 }, evUnit: 'bb', noise: 0.5 }, usual = { choices: [c('fold', 0, 16.8), c('call', 0, 83.2)] }; says({ ...fold, loss: 1 }, 'To fold looked 1.00 BB better, but such a difference can be chance.'); says({ ...fold, loss: 1.01 }, 'To fold looked better to the solver. Estimated loss: 1.01 BB, probably not by chance.'); says({ ...fold, loss: 1.5 }, 'To fold looked better to the solver. Estimated loss: 1.50 BB, probably not by chance.'); says({ ...fold, loss: 1.51 }, 'To fold looked better to the solver. Estimated loss: 1.51 BB.')
  says({ ...fold, ...usual, loss: 0.9 }, 'To fold looked 0.90 BB better, but such a difference can be chance. The solver takes your choice most often.'); // what the solver itself does at least 25 of 100 times is no mistake either, however sure the difference is, unless it costs more than a small mistake (dear)
  const often = (share, more) => ({ ...fold, choices: [c('fold', 0, 100 - share), c('call', 0, share)], ...more }); says(often(25, { loss: 9 }), 'By the estimate alone, to fold looked 9.00 BB better. But the solver often takes your choice too.'); says(often(83, { loss: 9 }), 'By the estimate alone, to fold looked 9.00 BB better. But the solver takes your choice most often.'); says(often(24.9, { loss: 9 }), 'To fold looked better to the solver. Estimated loss: 9.00 BB.'); says(often(25, { loss: 0.9 }), 'To fold looked 0.90 BB better, but such a difference can be chance. The solver often takes your choice too.')
  says(often(25, { loss: 9, dear: true }), 'To fold looked better to the solver. Estimated loss: 9.00 BB. The solver often takes your choice too, but here its own calculation speaks against it.'); says(often(83, { loss: 1.2, dear: true }), 'To fold looked better to the solver. Estimated loss: 1.20 BB, but that is not certain. The solver takes your choice most often, but here its own calculation speaks against it.')
  says(often(83, { loss: 0.9, dear: true }), 'To fold looked 0.90 BB better, but such a difference can be chance. The solver takes your choice most often.'); assert.deepEqual([often(25, { loss: 9, dear: true }), often(83, { loss: 0.9, dear: true })].map(D.lossOf), [9, 0])
  // what the learned strategy does itself counts as a small mistake at most; chance and the solver's own habit come first
  says({ ...fold, loss: 9, counts: 0.5 }, 'By the estimate alone, to fold looked 9.00 BB better. But the strategy that the solver has learned often plays like you here, so no more than a small mistake is counted.'); says({ ...fold, loss: 0.9, counts: 0.5 }, 'To fold looked 0.90 BB better, but such a difference can be chance.')
  assert.deepEqual([{ ...fold, loss: 9, counts: 0.5 }, { ...fold, loss: 0.9, counts: 0.5 }, often(25, { loss: 9, counts: 0.5 }), { ...fold, loss: 9, counts: null }].map(D.lossOf), [0.5, 0, 0, 9])
  assert.deepEqual([often(25, { loss: 9 }), often(24, { loss: 9 }), { ...fold, loss: 1 }, { ...fold, loss: 1.01 }, often(25, { loss: 9, noise: undefined }), { loss: null }, { loss: 'x' }, null].map(D.lossOf), [0, 9, 0, 1.01, 9, 0, 0, 0], 'older solvers do not tell how sure they are, so their losses count as before')
  says({ ...fold, loss: 0.3, evUnit: 'prize' }, 'To fold looked 0.30% of the prizes better, but such a difference can be chance.'); says({ ...fold, loss: 0.3, noise: 0 }, 'To fold looked better to the solver. Estimated loss: 0.30 BB.'); says({ ...fold, loss: 0.3, noise: 'x' }, 'To fold looked better to the solver. Estimated loss: 0.30 BB.')
  // on a solved river nothing is left to chance, but the solution is not followed to its very end. Where nobody can say how much that is, nothing is said about it
  const solved = (loss, noise = 0.1) => ({ ...fold, method: 'solved', noise, loss }); says(solved(0.2), 'To fold looked 0.20 BB better, but the solution is not exact enough to tell.'); says(solved(0.21), 'To fold looked better to the solver. Estimated loss: 0.21 BB, but that is not certain.'); says(solved(0.5), 'To fold looked better to the solver. Estimated loss: 0.50 BB, but that is not certain.'); says(solved(0.51), 'To fold looked better to the solver. Estimated loss: 0.51 BB.'); says(solved(0.2, null), 'To fold looked better to the solver. Estimated loss: 0.20 BB.')
  // how the others answer a raise that the solver never makes itself is only estimated: its loss is never certain, however large it is
  const raised = (loss, own) => ({ type: 'raise', amount: 700, best: { type: 'call', amount: 0 }, loss, noise: 0.1, evUnit: 'bb', choices: [c('call', 0, 100), { ...c('raise', 700, 0), also: true, ...own }] }); says(raised(9), 'To call looked better to the solver. Estimated loss: 9.00 BB.'); says(raised(9, { rare: true }), 'To call looked better to the solver. Estimated loss: 9.00 BB, but that is not certain.')
  says(raised(0.2, { rare: true }), 'To call looked 0.20 BB better, but such a difference can be chance.'); says({ ...raised(9, { rare: true }), amount: 600, choices: [...raised(9, { rare: true }).choices, c('raise', 600, 0)] }, 'To call looked better to the solver. Estimated loss: 9.00 BB.')
  assert.deepEqual([D.wouldDo({ type: 'fold' }, 100), D.wouldDo({ type: 'raise', amount: 450 }, 100, false, false), D.wouldDo({ type: 'raise', amount: 450 }, 100, false, true), D.wouldDo({ type: 'raise', amount: 450 }, 100, true, true), D.wouldDo(null, 100)].map(plain), ['fold', 'raise to 4.5 BB', 'bet 4.5 BB', 'go all-in', '–'])
  assert.equal(plain(D.sentence({ by: 'you', position: 'BTN', type: 'raise', amount: 250, bb: 100 }, {})), 'You raise to 2.5 BB'); assert.equal(plain(D.sentence({ position: 'BTN', type: 'raise', amount: 250 }, { bb: 100 })), 'BTN raises to 2.5 BB')
})

// ---- on the page

const MIX = 'The solver mixes its play so that it cannot be read, and it also follows what it has learned. So it does not always take the best estimate.'

/** Gives the first table a decision made by hand. */
const decide = async (d, change) => { d.f.patch = (s) => { const x = s.tables[0].decision; Object.assign(x, { id: 777 + d.f.rev, type: 'call', amount: 0, paid: 150, allIn: false, close: false, learned: true, exact: false, samples: 4096, ms: 90, solverMs: 80, waitMs: 0, evUnit: 'bb', mode: '5.40' }, typeof change === 'function' ? change(x, s) : change); return s }; d.f.changed(); d.f.push(); await d.drawn() }
const rows = (d, box = '.detail .decision') => d.page.evaluate((box) => [...document.querySelectorAll(box + ' .choices li')].map((l) => ({ name: l.querySelector('.name').textContent.replace(/\u00a0/g, ' '), value: l.querySelector('.value').textContent, share: l.querySelector('.share').checkVisibility() ? l.querySelector('.share').textContent : null, never: l.hasAttribute('data-never'), said: l.getAttribute('aria-label').replace(/\u00a0/g, ' '), light: Math.round(Number(/^rgb\((\d+)/.exec(getComputedStyle(l.querySelector('.name')).color)[1])) })), box)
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
  // how long it took: the whole time; the parts belong to the last try. A record of an older version does not say how many tries there were
  for (const [change, says] of [[{ ms: 90, solverMs: 80, waitMs: 3, tries: 1 }, '90 ms, of which the solver needed 80 ms and waiting 3 ms'], [{ ms: 3340, solverMs: 250, waitMs: 0, tries: 3 }, '3,340 ms with 3 tries. In the last one the solver needed 250 ms'], [{ ms: 290, solverMs: 250, waitMs: 0, tries: 1, less: 2 }, '290 ms, of which the solver needed 250 ms. It calculated less than usual, because answers came too late'], [{ ms: 90, tries: undefined, less: undefined }, '90 ms, of which the solver needed 80 ms']]) { await decide(d, change); assert.equal((await facts(d))['Decision time'], says) }
})

ui('a rare situation, a close decision, and what the others can hold', { scene: 'playing', tables: 1 }, async (d) => {
  await decide(d, (x, s) => ({ learned: false, choices: [C('fold', 0, 0), C('call', 1.2, 100, 0, true)], assumed: s.tables[0].seats.filter((y) => y.seat !== x.seat).slice(0, 3).map((y, i) => ({ seat: y.seat, percent: [21.2, 100, 3.24][i] })) })); const names = d.f.state().tables[0].seats.filter((y) => y.seat !== d.f.state().tables[0].decision.seat).map((y) => y.position)
  assert.ok((await notes(d)).includes('Rare situation. The solver met nothing like it while it learned, so only the estimates counted.')); assert.equal((await facts(d))['Others can hold'], names[0] + ': about 21% of all hands\n' + names[2] + ': about 3.2% of all hands\n' + names[1] + ': still any hand'); assert.equal((await facts(d))['Based on'], '4,096 calculated hands, each played to its end'); await d.clean('a rare situation')
  const NEW = 'The solver mixes its play so that it cannot be read. So it does not always take the best estimate.'; assert.equal((await notes(d)).includes(NEW), false); await decide(d, { learned: false, type: 'fold', choices: [C('fold', 0, 9, 0, true), C('call', 3.46, 91)] }); assert.ok((await notes(d)).includes(NEW), 'mixed, and nothing was learned')
  // a size of the user that the solver never takes: only valued. It is no reason to speak of mixing, however good it looks
  const VALUED = 'Your choice is not one of those that the solver considers here. It was valued just for this comparison.', mine = { ...C('raise', 1.07, 0, 400, true), also: true }
  const RARE = ' The solver never makes this raise itself and only estimates how the others would answer it, so take this value with care.', odd = { ...mine, rare: true }
  for (const [own, words] of [[mine, ''], [odd, RARE], [{ ...odd, ev: 0.2 }, RARE + ' ' + MIX]]) { await decide(d, { type: 'raise', amount: 400, choices: [C('fold', 0, 0), C('raise', 0.29, 100, 220), own, C('raise', -0.3, 0, 2490)] }); assert.deepEqual((await notes(d)).slice(-1), [VALUED + words]) }
  await decide(d, { type: 'raise', amount: 400, choices: [C('fold', 0, 30), C('raise', 0.29, 70, 220), odd] }); assert.deepEqual((await notes(d)).slice(-1), [VALUED + RARE + ' ' + MIX])
  await decide(d, { close: true, samples: 16384, choices: [C('fold', 0, 0), C('call', 1.2, 55, 0, true), C('raise', 1.21, 45, 600)] }); assert.ok((await notes(d)).includes('Close decision. At first it was not clear which choice is best, so the solver calculated four times as many hands.')); assert.equal((await facts(d))['Based on'], '16,384 calculated hands, each played to its end'); assert.equal((await notes(d)).some((x) => x.startsWith('Rare')), false)
  // the names are those of the moment of the decision, also when the next hand has begun and everybody has moved on
  await decide(d, (x) => ({ assumed: [{ seat: (x.seat + 1) % 8, percent: 12 }], choices: [C('call', 1, 100, 0, true)] })); const before = (await facts(d))['Others can hold'], kept = structuredClone(d.f.state().tables[0].decision); d.f.patch = (s) => { s.tables[0].decision = kept; s.tables[0].seats.forEach((x, i, l) => { x.position = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'][i] }); return s }; d.f.push(); await d.says('.detail .when', /in the previous hand/); assert.equal((await facts(d))['Others can hold'], before); assert.match(before, /^[A-Z+\d]+: about 12% of all hands$/)
})

ui('a tournament with prizes: the estimates are shares of the prizes', { scene: 'playing', tables: 1, config: { mode: 'tournament', payouts: 'top3' } }, async (d) => {
  await decide(d, { choices: [C('fold', 0, 0), C('call', 1.24, 100, 0, true), { ...C('raise', 0.9, 0, 600), allIn: true }] }); assert.deepEqual([(await rows(d))[2].name, (await notes(d))[1]], ['All-in 6.0', 'The next best choice, all-in 6.0 BB, looked 0.34 BB worse.'], 'the list and the sentence use the same words')
  await decide(d, { evUnit: 'prize', choices: [C('fold', 12.1, 20), C('call', 12.44, 80, 0, true)] }); assert.deepEqual((await rows(d)).map((r) => [r.value, r.share]), [['12.10', '20 of 100 times'], ['12.44', '80 of 100 times']]); assert.equal((await rows(d))[1].said, 'Call: 12.44 percent, taken 80 of 100 times, chosen'); assert.deepEqual((await notes(d)).slice(0, 2), ['Expected share of the prize pool in percent, and how often it is taken', 'The next best choice, fold, looked 0.34 points worse.'])
})

ui('the old way of deciding looks as it always did', { scene: 'playing', tables: 1, config: { solver: '5.39' } }, async (d) => {
  await decide(d, { mode: '5.39', samples: 32768, close: true, assumed: [], choices: [C('fold', 0, null), C('call', 1.24, null, 0, true), C('raise', 0.9, null, 600)] }); assert.deepEqual((await rows(d)).map((r) => [r.name, r.value, r.share, r.never]), [['Fold', '0.00', null, false], ['Call', '+1.24', null, false], ['Raise to 6.0', '+0.90', null, false]]); assert.equal((await rows(d))[1].said, 'Call: +1.24 big blinds, chosen')
  assert.deepEqual(await notes(d), ['Expected gain in big blinds, compared with folding', 'The next best choice, raise to 6.0 BB, looked 0.34 BB worse.', 'Close decision. At first it was not clear which choice is best, so the solver calculated twice as many hands.']); const f = await facts(d); assert.equal(f['Based on'], '32,768 calculated hands'); assert.equal('Others can hold' in f, false); await d.clean('the old way')
  await decide(d, { mode: '5.39', exact: true, samples: 990, assumed: [], choices: [C('check', 0.3, null, 0, true)] }); assert.equal((await facts(d))['Based on'], 'every possible hand of the opponent, 990 in all')
})

// ---- solver 5.41

const NOW = '. Taken: how often it chooses this now. Learned: how often it would by heart, before calculating.'
/** A decision of solver 5.41. The choices: type, estimate, its standard error, how often now, how often by heart, amount, chosen */
const N = (type, ev, se, share, learned, amount = 0, chosen = false) => ({ type, amount, ev, se, share, learned, chosen })
const newest = (d, change) => decide(d, (x, s) => ({ mode: '5.41', method: 'played', gap: 0, adapted: [], samples: 4096, assumed: [], ...(typeof change === 'function' ? change(x, s) : change) }))
/** The lines and bars of the choices, as parts of the space for the bars. */
const drawing = (d, box = '.detail .decision') => d.page.evaluate((box) => [...document.querySelectorAll(box + ' .choices li')].map((l) => { const all = l.querySelector('.track').getBoundingClientRect(), of = (what) => { const x = l.querySelector('.track ' + what); if (!x.checkVisibility()) return null; const r = x.getBoundingClientRect(); return [r.left - all.left, r.right - all.left].map((v) => v / all.width) }; return { bar: of('i'), line: of('s'), title: l.querySelector('.track').title.replace(/\u00a0/g, ' ') } }), box)
const about = (got, want, words) => { assert.equal(!got, !want, words); if (want) for (const i of [0, 1]) assert.ok(Math.abs(got[i] - want[i]) < 0.015, words + ': ' + got + ' instead of ' + want) }

ui('solver 5.41: what is taken now beside what was learned, and how sure each estimate is', { scene: 'playing', tables: 1 }, async (d) => {
  await newest(d, { choices: [N('fold', 0, 0, 0, 5.2), N('call', 1.24, 0.3, 61.8, 54, 0, true), N('raise', 1.6, 0.4, 38.2, 0.3, 600), N('raise', -0.4, 0.2, 0, 0, 900), N('raise', -2, 0.001, 0, 40.5, 2490)] }); const all = await rows(d)
  assert.deepEqual(all.map((r) => [r.name, r.value, r.share]), [['Fold', '0.00', 'never'], ['Call', '+1.24', '62%'], ['Raise to 6.0', '+1.60', '38%'], ['Raise to 9.0', '−0.40', 'never'], [all[4].name, '−2.00', 'never']])
  const heads = await d.page.evaluate(() => { const line = [...document.querySelectorAll('.detail .decision .heads > *')].slice(1), cells = [...document.querySelectorAll('.detail .decision .choices li')].map((l) => [...l.querySelectorAll('.value, .share')]); return { names: line.map((x) => x.textContent), learned: cells.map((c) => c[2].textContent), off: Math.max(...cells.flatMap((c) => c.map((x, i) => Math.abs(x.getBoundingClientRect().right - line[i].getBoundingClientRect().right)))) } })
  assert.deepEqual(heads.names, ['BB', 'taken', 'learned']); assert.deepEqual(heads.learned, ['5%', '54%', '1%', 'never', '41%']); assert.ok(heads.off < 1.5, 'the names stand above their columns')
  assert.deepEqual([0, 1, 3, 4].map((i) => all[i].said), ['Fold: 0.00 big blinds, never taken, learned 5', 'Call: +1.24 big blinds, give or take 0.30, taken 62 of 100 times, learned 54, chosen', 'Raise to 9.0: −0.40 big blinds, give or take 0.20, never taken, learned 0', all[4].name + ': −2.00 big blinds, never taken, learned 41'])
  // the space goes from -2.001 to 2.0 BB: every bar begins at zero, the thin line has the estimate in its middle
  const at = (x) => (x + 2.001) / 4.001, drawn = await drawing(d), lines = [null, [0.94, 1.54], [1.2, 2], [-0.6, -0.2], null]; drawn.forEach((x, i) => { about(x.bar, [[0, 0], [0, 1.24], [0, 1.6], [-0.4, 0], [-2, 0]][i].map(at), 'bar ' + i); about(x.line, lines[i] && lines[i].map(at), 'line ' + i) })
  assert.deepEqual(drawn.map((x) => x.title), ['', 'The thin line: chance can easily move this estimate by 0.30 BB up or down', 'The thin line: chance can easily move this estimate by 0.40 BB up or down', 'The thin line: chance can easily move this estimate by 0.20 BB up or down', ''])
  assert.deepEqual(await notes(d), ['Expected gain in big blinds, compared with folding' + NOW, 'By the estimate alone, raise to 6.0 BB looked 0.36 BB better. Such a difference can be chance.', MIX]); await d.clean('solver 5.41')
  // whether it can be chance: the errors of both together, or the one that the solver itself gives
  const two = (ev, more = {}) => newest(d, { choices: [N('fold', 0, 0, 0, 5), { ...N('call', 2, 0.3, 100, 95, 0, true), ...more }, N('raise', ev, 0.4, 0, 0, 600)] }), note = async () => (await notes(d))[1]
  await two(1.05); assert.equal(await note(), 'The next best choice, raise to 6.0 BB, looked 0.95 BB worse. Such a difference can be chance.'); await two(0.95); assert.equal(await note(), 'The next best choice, raise to 6.0 BB, looked 1.05 BB worse.'); await two(2); assert.equal(await note(), 'The next best choice, raise to 6.0 BB, looked just as good.')
  await two(2.5, { noise: 0.2 }); assert.equal(await note(), 'By the estimate alone, raise to 6.0 BB looked 0.50 BB better.'); await two(2.5, { noise: 0.26 }); assert.equal(await note(), 'By the estimate alone, raise to 6.0 BB looked 0.50 BB better. Such a difference can be chance.')
  // a solved river: nothing is left to chance there. The sentence changes also when only this has changed
  const river = (noise, method = 'solved') => newest(d, { id: 5, method, gap: 0.004, choices: [N('fold', 0, 0, 0, 5), { ...N('call', 2, 0, 100, 95, 0, true), noise }, { ...N('raise', 2.5, 0, 0, 0, 600), noise: 0 }] })
  await river(0.26); assert.equal(await note(), 'By the estimate alone, raise to 6.0 BB looked 0.50 BB better. The solution is not exact enough to tell.'); await river(0.2); assert.equal(await note(), 'By the estimate alone, raise to 6.0 BB looked 0.50 BB better.'); await river(0.26); await river(0.26, 'played'); assert.equal(await note(), 'By the estimate alone, raise to 6.0 BB looked 0.50 BB better. Such a difference can be chance.')
  // nothing was learned about such a place: then there is nothing to show beside it
  await newest(d, { learned: false, choices: [N('fold', 0, 0, 0, 0), N('call', 1.24, 0.3, 100, 0, 0, true)] }); assert.deepEqual(await notes(d), ['Expected gain in big blinds, compared with folding, and how often it is taken', 'The next best choice, fold, looked 1.24 BB worse.', 'Rare situation. The solver met nothing like it while it learned, so only the estimates counted.']); assert.equal((await rows(d))[1].share, '100 of 100 times'); assert.equal(await d.page.locator('.detail .decision .heads').isVisible(), false)
  await newest(d, { evUnit: 'prize', choices: [N('fold', 12, 0, 0, 20), N('call', 12.44, 0.1, 100, 80, 0, true)] }); assert.equal((await notes(d))[0], 'Expected share of the prize pool in percent' + NOW); assert.equal(await d.page.locator('.detail .decision .heads > *').nth(1).innerText(), '%'); assert.equal((await rows(d))[1].said, 'Call: 12.44 percent, give or take 0.10, taken 100 of 100 times, learned 80, chosen')
  await newest(d, { close: true, choices: [N('fold', 0, 0, 0, 20), N('call', 0.4, 0.1, 55, 80, 0, true), N('raise', 0.5, 0.1, 45, 0, 600)] }); assert.equal((await notes(d)).at(-1), 'Close decision. The solver often takes more than one choice here, each at least 25 of 100 times.')
})

ui('solver 5.41: how it calculated, how careful the prizes make it, and to whom it adjusted', { scene: 'playing', tables: 1 }, async (d) => {
  const list = [N('fold', 0, 0, 0, 20), N('call', 0.4, 0.1, 100, 80, 0, true)], based = async (x) => { await newest(d, { choices: list, ...x }); return (await facts(d))['Based on'] }
  assert.equal(await based({}), '4,096 calculated hands, each played to its end'); assert.equal(await based({ method: 'solved', samples: 1354, gap: 0.0031 }), 'the river between two players, solved in 1,354 rounds for the hands that both can hold, 0.3% of the pot away from the exact solution'); assert.equal(await based({ method: 'solved', samples: 2000, gap: 0.0004 }), 'the river between two players, solved in 2,000 rounds for the hands that both can hold, less than 0.1% of the pot away from the exact solution')
  assert.equal(await based({ method: 'exact', exact: true, samples: 0 }), 'every hand that the opponent can still hold, calculated exactly'); assert.equal(await based({ method: 'learned', samples: 0, choices: [N('check', 0, 0, 100, 100, 0, true)], type: 'check' }), 'nothing to calculate, there was only one choice'); await d.clean('how it calculated')
  let f = await facts(d); assert.deepEqual(['Risk', 'Adjusted to', 'Calculated by', 'Player'].filter((x) => x in f), [])
  await newest(d, (x, s) => ({ choices: list, risk: 1.434, adapted: s.tables[0].seats.filter((y) => y.seat !== x.seat).slice(0, 3).map((y) => y.seat) })); f = await facts(d); const { seats, decision } = d.f.state().tables[0], names = seats.filter((y) => y.seat !== decision.seat).slice(0, 3).map((y) => y.position)
  assert.equal(f.Risk, 'a lost chip counts 1.43 times as much as a won one, so the solver is more careful'); assert.equal(f['Adjusted to'], names[0] + ', ' + names[1] + ' and ' + names[2]); await newest(d, { choices: list, risk: 1 }); assert.equal((await facts(d)).Risk, 'a lost chip counts as much as a won one')
  // an older solver says so, the newest one stands in the line at the top anyway
  await decide(d, { choices: list }); assert.equal((await facts(d))['Calculated by'], 'EightMax 5.40'); await decide(d, { mode: '5.39', choices: [C('fold', 0, null), C('call', 1.24, null, 0, true)] }); assert.equal((await facts(d))['Calculated by'], 'The old way, 5.39')
})

ui('up to 24 choices: the most important ones first, the others on request', { scene: 'playing', tables: 1 }, async (d) => {
  // 22 sizes. The solver lists the learned ones first. Taken are 9.0 (chosen), 5.0 and 7.0; the best estimate has 20.0, which it never takes
  const sizes = [250, 900, 2490, ...Array.from({ length: 19 }, (_, i) => 200 + 100 * (i + 1))].filter((x, i, l) => l.indexOf(x) === i), share = { 900: 50, 500: 30, 700: 15 }, many = [N('fold', 0, 0, 0, 20), N('call', 0.4, 0.1, 5, 40), ...sizes.map((x) => N('raise', x === 2000 ? 3 : 1 - x / 2500, 0.1, share[x] || 0, x === 900 ? 40 : 0, x, x === 900))]
  const next = (change = {}) => newest(d, { type: 'raise', amount: 900, choices: many, ...change }), names = async (box) => (await rows(d, box)).map((r) => r.name), button = d.page.locator('.detail .decision .rest'), order = many.filter((c) => c.type === 'raise').map((c) => c.amount).sort((a, b) => a - b).map((x) => (x / 100).toFixed(1))
  await next(); const few = ['Raise to 9.0', 'Raise to 5.0', 'Raise to 7.0', 'Call', 'Raise to 20.0', 'Raise to 2.5', 'Raise to 3.0', 'Fold']; assert.deepEqual(await names(), few); assert.equal(await button.innerText(), 'Show all ' + many.length + ' choices by size'); assert.equal(await button.getAttribute('aria-expanded'), 'false'); await d.clean('the most important ones')
  // the bars use the space for what is shown: the smallest estimate among the eight is folding
  about((await drawing(d))[4].bar, [0, 3 / 3.1], 'the best estimate fills the space'); assert.equal((await notes(d))[1], 'By the estimate alone, raise to 20.0 BB looked 2.36 BB better.', 'said about all of them')
  await button.click(); const all = await names(); assert.deepEqual(all.map((x) => x.replace(/^(Raise to|All-in) /, '')), ['Fold', 'Call', ...order]); assert.equal(await button.innerText(), 'Show only the most important 8'); assert.equal(await button.getAttribute('aria-expanded'), 'true'); assert.equal(await d.page.evaluate(() => document.activeElement.className), 'btn quiet rest'); await d.clean('all of them')
  // who wants to see all of them wants it at the next decision too, until he says otherwise
  await next(); assert.equal((await names()).length, many.length); await button.click(); assert.deepEqual(await names(), few); await next(); assert.deepEqual(await names(), few)
  await next({ choices: many.slice(0, 8) }); assert.equal(await button.isVisible(), false); assert.deepEqual((await names()).slice(0, 2), ['Fold', 'Call']); assert.equal((await names()).length, 8); await next({ choices: many.slice(0, 9) }); assert.equal(await button.isVisible(), true)
  // it mixes, so what it did is not always what it mostly does: it stands first all the same
  await next({ amount: 700, choices: many.map((c) => ({ ...c, chosen: c.amount === 700 })) }); assert.deepEqual(await names(), ['Raise to 7.0', 'Raise to 9.0', 'Raise to 5.0', ...few.slice(3)])
  // taken now and then are nine of them: the best estimate is still there, although it is never taken
  await next({ choices: many.map((c) => (c.type === 'raise' && c.amount < 900 ? { ...c, share: 7 } : c)) }); assert.equal((await names()).at(-1), 'Raise to 20.0'); assert.equal((await names()).length, 8)
  // beside a table there is only room for the most important ones
  await d.scene('playing', { tables: 2, size: 'desk' }); await next(); const box = '#grid .table:first-child .why'; assert.deepEqual(await names('#grid .table:first-child'), few); assert.equal(await d.text(box + ' .unit'), '8 of ' + many.length + ' choices: gain in BB, how often taken'); assert.equal(await d.page.locator(box + ' button').count(), 0); assert.equal(await d.page.locator(box + ' .heads').count(), 0); await d.clean('beside a table')
  await next({ evUnit: 'prize' }); assert.equal(await d.text(box + ' .unit'), '8 of ' + many.length + ' choices: share of the prizes, how often taken')
})

ui('a practice opponent: how often it does what, and no values', { scene: 'playing', tables: 1, config: { players: ['solver', 'wild', 'wild', 'wild', 'wild', 'wild', 'wild', 'wild'] } }, async (d) => {
  const P = (type, share, amount = 0, chosen = false) => ({ type, amount, ev: null, se: 0, share, learned: share, chosen }), acts = { style: 'wild', method: 'style', samples: 0, ev: null, assumed: [], adapted: [], close: false, choices: [P('fold', 12.5), P('call', 37.5, 0, true), P('raise', 35, 600), P('raise', 15, 2490)] }
  await newest(d, acts); const all = await rows(d); assert.deepEqual(all.map((r) => [r.value, r.share]), [['', '13 of 100 times'], ['', '38 of 100 times'], ['', '35 of 100 times'], ['', '15 of 100 times']]); assert.deepEqual(all.slice(0, 2).map((r) => r.said), ['Fold: 13 of 100 times', 'Call: 38 of 100 times, chosen'])
  assert.deepEqual(await notes(d), ['This player does not calculate. How often it does each of these in such a place:']); const f = await facts(d); assert.equal(f.Player, 'Wild, a practice opponent: raises half of the time, any cards'); assert.deepEqual(['Based on', 'Others can hold', 'Adjusted to', 'Calculated by', 'Risk'].filter((x) => x in f), []); (await drawing(d)).forEach((x, i) => { about(x.bar, [0, [0.13, 0.38, 0.35, 0.15][i]], 'bar ' + i); assert.equal(x.line, null) }); await d.clean('a practice opponent')
  await newest(d, { ...acts, style: 'something new' }); assert.equal((await facts(d)).Player, 'a practice opponent')
  await d.scene('playing', { tables: 2, size: 'desk' }); await newest(d, acts); const box = '#grid .table:first-child .why'; await d.says(box + ' .unit', 'Practice opponent: how often it does what'); assert.equal(plain(await d.page.locator(box + ' .choices').innerText()), 'Fold 13% Call 38% Raise to 6.0 35% ' + all[3].name + ' 15%'); await d.clean('a practice opponent beside the tables')
  // the next decision of a solver at the same table looks like before
  await newest(d, { style: undefined, choices: [N('fold', 0, 0, 0, 20), N('call', 0.4, 0.1, 100, 80, 0, true)] }); assert.equal(plain(await d.page.locator(box + ' .choices').innerText()), 'Fold 0.00 never Call +0.40 100%')
})

ui('beside the tables: the same in short', { scene: 'playing', tables: 2, size: 'desk' }, async (d) => {
  await decide(d, { choices: [C('fold', 0, 0), C('call', 1.24, 61.8, 0, true), C('raise', 1.31, 38, 600)] }); const box = '#grid .table:first-child .why', unit = () => d.text(box + ' .unit'); assert.equal(await unit(), 'Solver 5.40: gain in BB, how often taken'); assert.equal(plain(await d.page.locator(box + ' .choices').innerText()), 'Fold 0.00 never Call +1.24 62% Raise to 6.0 +1.31 38%'); assert.equal(await d.page.locator(box + ' li').nth(1).getAttribute('aria-label'), 'Call: +1.24 big blinds, taken 62 of 100 times, chosen'); await d.clean('beside the tables')
  // an older solver is named here too, the newest one stands in the line at the top
  await decide(d, { mode: '5.39', choices: [C('fold', 0, null), C('call', 1.24, null, 0, true)] }); assert.equal(await unit(), 'Solver 5.39: gain in BB'); await decide(d, { evUnit: 'prize', choices: [C('fold', 0, 0), C('call', 1.24, 100, 0, true)] }); assert.equal(await unit(), 'Solver 5.40: share of the prizes, how often taken')
  await newest(d, { choices: [N('fold', 0, 0, 0, 20), N('call', 0.4, 0.1, 100, 80, 0, true)] }); assert.equal(await unit(), 'Expected gain in BB, and how often taken'); await newest(d, { evUnit: 'prize', choices: [N('fold', 0, 0, 0, 20), N('call', 0.4, 0.1, 100, 80, 0, true)] }); assert.equal(await unit(), 'Share of the prizes, and how often taken')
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
