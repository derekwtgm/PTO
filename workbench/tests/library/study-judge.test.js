'use strict'
// How a decision is judged (design 3.5): every border, the certainty, prizes, and what a chip is worth in prize money.
const test = require('node:test'), assert = require('node:assert/strict')
const { judge, total, prizeModel, chipValue, mainOf, WORDS } = require('../../app/service/library/judge.js'), { Luck } = require('./study-helpers.js')

/** An answer with a call that is worth 1,000 chips and a raise that is worth less by loss. self: how often the learned strategy raises, per mille. */
const answer = (loss, { share = 0, noise = 0.001, unit = 'bb', self = 0, ...more } = {}) => ({ version: '5.41', method: 'played', samples: 8192, gap: 0, unit, type: 'call', amount: 0, learned: true, choices: [{ type: 'fold', amount: 0, value: 0, se: 0, noise: 5, share: 0, learned: 0 }, { type: 'call', amount: 0, value: 1000, se: 9, noise: 0, share: 1000 - share, learned: 1000 - self }, { type: 'raise', amount: 600, value: 1000 - loss, se: 12, noise, share, learned: self }], ...more })
const TAKEN = { type: 'raise', amount: 600 }, small = { taken: TAKEN, bb: 100, pot: 400 }, large = { taken: TAKEN, bb: 100, pot: 10000 }
const SURE = 'The calculation is clear about this, as long as the others play as it assumes.'
const word = (loss, o = {}, at = small) => judge({ answer: answer(loss, o), ...at }).word

test('the borders in big blinds and in parts of the pot', () => {
  // a small pot: the limits in big blinds are the larger ones; a large pot: the parts of the pot are
  assert.deepEqual([[0.51, 'fine'], [10, 'fine'], [10.01, 'small'], [50, 'small'], [50.01, 'mistake'], [200, 'mistake'], [200.01, 'big'], [5000, 'big']].map(([x]) => word(x)), ['fine', 'fine', 'small', 'small', 'mistake', 'mistake', 'big', 'big'])
  assert.deepEqual([99, 100, 100.1, 400, 400.1, 1200, 1200.1].map((x) => word(x, {}, large)), ['fine', 'fine', 'small', 'small', 'mistake', 'mistake', 'big'])
  assert.equal(word(0), 'best'); assert.equal(word(-20), 'best')                       // the taken one is worth as much, or more than all others
  const better = judge({ answer: answer(-20), ...small }); assert.equal(better.loss, 0); assert.equal(better.best, better.taken); assert.equal(better.score, 100)
})

test('what the solver does itself is a matter of taste, as long as it costs less than a mistake', () => {
  // up to 0.5 BB or 4 % of the pot the solver counts, above that the loss
  assert.deepEqual([[50, 250], [50, 249], [50, 50], [50, 49], [50.01, 1000], [50.01, 250], [200.01, 250], [200.01, 50], [200.01, 49]].map(([loss, share]) => word(loss, { share })), ['best', 'fine', 'fine', 'small', 'mistake', 'mistake', 'big', 'big', 'big'])
  assert.deepEqual([[400, 250], [400, 50], [400.1, 250], [1200.1, 50]].map(([loss, share]) => word(loss, { share }, large)), ['best', 'fine', 'mistake', 'big']); assert.equal(word(300, { share: 50, noise: 150 }), 'best', 'what can be chance is never a mistake')
  // what it does more often than anything else counts as often, too, even below 25 of 100 times
  const many = (loss, share, others) => { const a = answer(loss, { share }); a.choices.find((x) => x.type === 'fold').share = others[0]; a.choices.find((x) => x.type === 'call').share = others[1]; return judge({ answer: a, ...small }).word }; assert.deepEqual([many(40, 200, [190, 180]), many(40, 200, [210, 180]), many(51, 200, [190, 180])], ['best', 'fine', 'mistake'])
  const j = judge({ answer: answer(40, { share: 250 }), ...small }); assert.equal(j.score, 100); assert.equal(j.sure, null); assert.equal(j.loss, 0.4); assert.match(j.words, /^Good: calling seems to be worth 0\.4 BB more, but the solver plays it both ways\. The solver does the same in 25 of 100 cases\.$/)
  const at = (loss, share) => judge({ answer: answer(loss, { share }), ...small }).words; assert.equal(at(450, 72), 'Big mistake: calling is worth about 4.5 BB more. The solver does the same in 7 of 100 cases, but its own calculation speaks against it here. ' + SURE)
  assert.equal(at(450, 49), 'Big mistake: calling is worth about 4.5 BB more. The solver does the same in 5 of 100 cases, but its own calculation speaks against it here. ' + SURE); assert.equal(at(450, 9), 'Big mistake: calling is worth about 4.5 BB more. ' + SURE); assert.equal(at(40, 72), 'Fine: calling is worth about 0.4 BB more. The solver does the same in 7 of 100 cases. ' + SURE)
  // a version that tells no shares is judged by its values alone
  const quiet = answer(300); for (const x of quiet.choices) x.share = null; const q = judge({ answer: quiet, ...small }); assert.equal(q.word, 'big'); assert.equal(q.share, null)
})

test('what the learned strategy does itself in one of ten cases or more is a small mistake at most, whatever the calculation says', () => {
  const at = (loss, o, place = small) => judge({ answer: answer(loss, o), ...place })
  assert.deepEqual([[900, 99], [900, 100], [900, 1000], [51, 99], [51, 100], [50, 100], [10, 100], [0, 100]].map(([loss, self]) => at(loss, { self }).word), ['big', 'small', 'small', 'mistake', 'small', 'small', 'fine', 'best']); assert.deepEqual([[5000, 99], [5000, 100]].map(([loss, self]) => at(loss, { self }, large).word), ['big', 'small'])
  // the loss is told as it was calculated, and what counts of it is no more than half a big blind or 4 % of the pot, in the score and in every sum
  const j = at(900, { self: 160 }); assert.deepEqual([j.loss, j.lossBB, j.lossPot, j.score, j.sure, j.capped], [9, 0.5, 0.125, 75, 'sure', true]); assert.deepEqual([at(50, { self: 160 }), at(900, { self: 99 }), at(0, { self: 160 })].map((x) => 'capped' in x), [false, false, false]); assert.equal(at(900, { self: 160 }, large).lossBB, 4); assert.equal(total([j, j]).loss, 1)
  assert.equal(j.words, 'Small mistake: calling seems to be worth 9.0 BB more. But the strategy that the solver has learned raises here in 16 of 100 cases itself, so no more than a small mistake is counted.')
  assert.match(judge({ answer: answer(900, { self: 160 }), ...small, open: true }).words, /has learned bets here in 16 of 100/); assert.equal(at(40, { self: 160 }).words, 'Small mistake: calling is worth about 0.4 BB more. ' + SURE, 'nothing was taken off')
  // with prizes what counts is measured in chips as well: half a big blind is 25 of these units
  const p = judge({ answer: answer(900, { self: 160, unit: 'prize' }), ...small, rate: 0.5 }); assert.deepEqual([p.word, p.loss, p.lossBB], ['small', 9, 0.5])
  // a raise counts with all raises that the strategy really makes, whatever their size; one that it practically never makes does not count, nor does anything help such a raise
  const sizes = (own, others) => { const a = answer(900, { self: own }); a.choices.push(...others.map((x, i) => ({ type: 'raise', amount: 800 + 200 * i, value: 0, se: 9, noise: 5, share: 0, learned: 0, ...x }))); return judge({ answer: a, ...small }).word }
  assert.deepEqual([sizes(0, [{ learned: 99 }]), sizes(0, [{ learned: 60 }, { learned: 40 }]), sizes(50, [{ learned: 49, rare: true }, { learned: 50 }]), sizes(50, [{ learned: 900, rare: true }])], ['big', 'small', 'small', 'big'])
  const rare = answer(900, { self: 300 }); rare.choices[2].rare = true; assert.equal(judge({ answer: rare, ...small }).word, 'big'); const call = (learned) => { const a = answer(-900, { share: 1000 }); Object.assign(a.choices[1], { learned }); return judge({ answer: a, ...small, taken: { type: 'call', amount: 0 } }).word }; assert.deepEqual([call(100), call(99)], ['small', 'big'])
  // a call that the solver itself takes at least every second time is no mistake, although it has not learned it and its own estimate speaks against it: against an all-in before the flop the best hands go on first, not always those that go on by heart
  const now = (share, more = {}) => { const a = answer(-900, { share: 1000 - share }); a.choices[2].value = a.choices[1].value - 1; Object.assign(a.choices[1], { share, learned: 0 }); a.choices[0].value = a.choices[1].value + 900; return judge({ answer: { ...a, ...more }, ...small, taken: { type: 'call', amount: 0 } }) }; assert.deepEqual([now(1000).word, now(500).word, now(499).word, now(1000, { adapted: [2] }).word], ['best', 'best', 'big', 'big'])
  assert.equal(now(1000).words, 'Good: the solver does the same in 100 of 100 cases. Folding seems to be worth 9.0 BB more, but the solver itself does not do that here.')
  // the strategy is no witness where it never learned the situation, where the solver has adjusted to somebody, where the hands or ways of playing of the others were given, and for versions that do not tell it
  assert.deepEqual([at(900, { self: 1000, learned: false }), at(900, { self: 1000, adapted: [2] }), at(900, { self: 1000 }, { ...small, given: true })].map((x) => x.word), ['big', 'big', 'big']); assert.equal(at(900, { self: 1000, adapted: [] }).word, 'small'); const old = answer(900); for (const x of old.choices) x.learned = null; assert.equal(judge({ answer: old, ...small }).word, 'big')
})

test('no mistake is claimed within the chance error of the calculation', () => {
  const at = (loss, noise) => { const j = judge({ answer: answer(loss, { noise }), ...small }); return [j.word, j.sure] }
  assert.deepEqual([at(300, 150), at(300, 149), at(300, 100), at(300, 99), at(300, 0)], [['best', null], ['big', 'likely'], ['big', 'likely'], ['big', 'sure'], ['big', 'sure']])
  assert.match(judge({ answer: answer(300, { noise: 150 }), ...small }).words, /no clear difference to calling/); assert.match(judge({ answer: answer(300, { noise: 120 }), ...small }).words, /^Big mistake: calling is worth about 3\.0 BB more\. This is likely, but not certain\.$/)
  // without the error of the difference, that of the two values counts: 12 and 9 give 15
  const old = (loss) => { const a = answer(loss); for (const x of a.choices) delete x.noise; const j = judge({ answer: a, ...small }); return [j.word, j.sure, j.noise] }
  assert.deepEqual([old(30), old(30.1), old(45), old(45.1)], [['best', null, 0.15], ['small', 'likely', 0.15], ['small', 'likely', 0.15], ['small', 'sure', 0.15]])
  // how the others answer a raise that the solver never makes itself is only estimated, so nothing is clear about it
  const rare = (loss) => { const a = answer(loss); Object.assign(a.choices[2], { also: true, rare: true }); return judge({ answer: a, ...small }) }, care = 'The solver never makes this raise itself and only estimates how the others would answer it, so take this with care.'
  assert.deepEqual([rare(300).word, rare(300).sure, rare(-20).word], ['big', 'likely', 'best']); assert.equal(rare(300).words, 'Big mistake: calling is worth about 3.0 BB more. This is likely, but not certain. ' + care); assert.equal(rare(-20).words, 'Good: no other choice is worth more. ' + care)
  // the best one can be a size that was only asked for: its own error against the best choice of the solver counts too
  const asked = answer(30, { noise: 9 }); asked.choices.push({ type: 'raise', amount: 900, value: 1010, se: 20, noise: 12, share: 0, learned: 0, also: true }); assert.equal(judge({ answer: asked, ...small }).noise, 0.15)
  // exact: nothing by chance. On a solved river the solver tells how far each difference is from settled; it is not followed to its very end, and there large errors are more frequent than chance makes them: clear only from five times the error on
  assert.equal(judge({ answer: answer(30, { method: 'exact', noise: 99 }), ...small }).noise, 0)
  const solved = (loss) => { const j = judge({ answer: answer(loss, { method: 'solved', gap: 0.004, noise: 100 }), ...large }); return [j.word, j.sure, j.noise] }
  assert.deepEqual([solved(200), solved(201), solved(500), solved(501)], [['best', null, 1], ['small', 'likely', 1], ['mistake', 'likely', 1], ['mistake', 'sure', 1]])
})

test('the score falls with the loss, and only that of a good decision is 100', () => {
  const score = (loss, at = small, o = {}) => judge({ answer: answer(loss, o), ...at }).score
  assert.equal(score(0), 100); assert.equal(score(20), 90); assert.equal(score(100), 50); assert.equal(score(200), 0); assert.equal(score(900), 0)      // 1 BB and a quarter of 4 BB
  assert.equal(score(1300, large), 50); assert.equal(score(5, small, { noise: 3 }), 100); assert.equal(score(5), 97.5)
  const t = total([0, 20, 100, 900].map((x) => judge({ answer: answer(x), ...small }))); assert.equal(t.score, 60); assert.equal(t.decisions, 4); assert.ok(Math.abs(t.loss - 10.2) < 1e-9); assert.deepEqual(t.count, { best: 1, fine: 0, small: 1, mistake: 1, big: 1 })
  assert.equal(total([]).score, null); assert.deepEqual(Object.keys(t.count), WORDS)
})

test('what is not claimed as a mistake costs nothing, and the worst decision is the one with the gravest word', () => {
  const at = (loss, o, place = small) => judge({ answer: answer(loss, o), ...place }), good = at(45, { share: 250 }), unclear = at(90, { noise: 45 }), fine = at(8), little = at(40), wrong = at(900, {}, large), bad = at(850)
  assert.deepEqual([good, unclear, fine, little, wrong, bad].map((x) => x.word), ['best', 'best', 'fine', 'small', 'mistake', 'big']); assert.equal(good.lossBB, 0.45); assert.deepEqual(total([good, unclear]), { decisions: 2, score: 100, loss: 0, count: { best: 2, fine: 0, small: 0, mistake: 0, big: 0 }, worst: null })
  const t = total([good, fine, little, wrong, bad]); assert.ok(Math.abs(t.loss - 17.98) < 1e-9, 'all but the good one'); assert.equal(t.worst, bad, 'although the mistake in the large pot costs more'); assert.equal(total([good, fine]).worst, null); assert.equal(total([little, at(45), fine]).worst.lossBB, 0.45)
})

test('a very small loss that is clear: the words never say "0.0 BB more", and what the page shows as "nothing" is no loss', () => {
  // seen in a solved pot: 0.03 BB with an error of 0.01, and an all-in worth 0.003 BB more than a bet of one chip less
  const at = (loss, o) => { const j = judge({ answer: answer(loss, o), ...small }); return [j.word, j.score, j.words] }
  assert.deepEqual(at(3), ['fine', 98.5, 'Fine: calling is worth about 0.03 BB more. ' + SURE]); assert.match(at(4.9)[2], / 0\.05 BB more/); assert.match(at(5)[2], / 0\.1 BB more/); assert.match(at(2, { share: 300 })[2], /seems to be worth 0\.02 BB more, but the solver plays it both ways/)
  assert.deepEqual(at(0.33), ['best', 100, 'Good: the calculation sees no clear difference to calling.']); assert.equal(at(0.6)[0], 'fine')
  const prize = (loss) => judge({ answer: answer(loss, { unit: 'prize' }), ...small, rate: 1e-6 }), { PRIZE_POOL } = require('../../app/service/config.js'); assert.equal(prize(PRIZE_POOL * 0.00004).word, 'best'); assert.notEqual(prize(PRIZE_POOL * 0.00006).word, 'best')
})

test('a bet is called a bet, and a raise a raise', () => {
  const best = answer(0, { share: 1000, self: 1000 }); best.choices[1].value = -300; const word = (o) => judge({ answer: best, bb: 100, pot: 400, taken: { type: 'call', amount: 0 }, ...o }).words
  assert.match(word({ open: true }), /^Big mistake: betting 6\.0 BB is worth/); assert.match(word({ open: false }), /^Big mistake: raising to 6\.0 BB is worth/); assert.match(word({}), /raising to/, 'who has to call faces a bet')
  // the whole stack is an all-in, also where nobody has bet yet; one chip less is not
  assert.match(word({ allIn: 600 }), /^Big mistake: going all-in is worth about 13\.0 BB more\./); assert.match(word({ allIn: 600, open: true }), /going all-in/); assert.match(word({ allIn: 601 }), /raising to 6\.0 BB/)
  best.choices[1].type = 'check'; best.choices.shift(); assert.match(judge({ answer: best, bb: 100, pot: 400, taken: { type: 'check', amount: 0 } }).words, /betting 6\.0 BB/)
})

test('the best choice is one that the solver itself does not take: the page shows both, so the words say it', () => {
  // the raise was only asked for: it is worth 60 or 300 chips more than calling, and the solver always calls
  const at = (gain, taken, { share = 0, ...o } = {}, more) => { const a = answer(-gain, { share, noise: 5, ...more }); Object.assign(a.choices[2], { also: true }, o); return judge({ answer: a, bb: 100, pot: 400, allIn: 600, taken: { type: taken, amount: 0 } }).words }, NEVER = ' But the solver itself does not do that here, so take this with care.'
  assert.equal(at(40, 'call'), 'Good: the solver does the same in 100 of 100 cases. Going all-in seems to be worth 0.4 BB more, but the solver itself does not do that here.'); assert.match(at(40, 'call', { share: 100 }), /but the solver plays it both ways\./)
  assert.equal(at(-900, 'fold').includes(NEVER), false, 'calling is best, and the solver calls'); assert.equal(at(300, 'fold'), 'Big mistake: going all-in is worth about 13.0 BB more. ' + SURE + NEVER)
  // where the solver does what the user did, the sentence about that says enough; and how the others answer a raise that the solver never makes at all is only estimated, whoever thought of it
  assert.equal(at(300, 'call', {}, { adapted: [2] }), 'Big mistake: going all-in is worth about 3.0 BB more. The solver does the same in 100 of 100 cases, but its own calculation speaks against it here. ' + SURE); assert.match(at(300, 'fold', { rare: true }), /^Big mistake: going all-in is worth about 13\.0 BB more\. This is likely, but not certain\. The solver never makes this raise itself and only estimates how the others would answer it, so take this with care\.$/)
})

test('with prizes the limits count in chips, and the loss is told in percent of the prizes', () => {
  // a chip is worth 0.5 units of 0.01 %: 100 units are 200 chips, 2 BB
  const at = (loss, noise = 0.001) => judge({ answer: answer(loss, { unit: 'prize', noise }), ...small, rate: 0.5 })
  assert.deepEqual([5, 5.1, 25, 25.1, 100, 100.1].map((x) => at(x).word), ['fine', 'small', 'small', 'mistake', 'mistake', 'big'])
  const j = at(100); assert.equal(j.loss, 1); assert.equal(j.lossBB, 2); assert.equal(j.lossPot, 0.5); assert.equal(j.score, 0); assert.equal(at(50).score, 50); assert.match(j.words, /^Mistake: calling is worth about 1\.00 % of the prizes more\./)
  assert.equal(at(100, 50).word, 'best'); assert.equal(at(100, 40).sure, 'likely'); assert.equal(at(100, 40).noise, 0.4)
  assert.throws(() => judge({ answer: answer(5, { unit: 'prize' }), ...small, rate: 0 }), /value of a chip/)
  assert.equal(judge({ answer: answer(5, { unit: 'prize', method: 'solved', gap: 0.01, noise: 2 }), ...small, rate: 0.5 }).noise, 0.02, 'a solved river: in prize money, too')
})

test('the action is found, also when it is written as another size of the same bet', () => {
  assert.throws(() => judge({ answer: answer(5), ...small, taken: { type: 'raise', amount: 700 } }), RangeError); assert.throws(() => judge({ answer: answer(5), ...small, taken: { type: 'check', amount: 0 } }), RangeError)
  assert.equal(judge({ answer: answer(5), ...small, taken: { type: 'raise', amount: 700 }, most: 550 }).taken.amount, 600)      // nobody can match more than 550
  assert.equal(judge({ answer: answer(5), ...small, taken: { type: 'call', amount: 0 } }).word, 'best')
  assert.equal(mainOf(answer(5, { share: 700 })).type, 'raise'); assert.equal(mainOf(answer(5, { share: 100 })).type, 'call')
  const quiet = answer(5); for (const x of quiet.choices) x.share = null; assert.equal(mainOf(quiet).type, 'call')
})

test('the words for the user are plain and promise nothing', () => {
  for (const o of [{}, { share: 100 }, { noise: 40 }, { learned: false }, { self: 200 }]) for (const loss of [0, 5, 20, 100, 900]) for (const unit of ['bb', 'prize']) {
    const { words } = judge({ answer: answer(loss, { ...o, unit }), ...small, rate: 0.5 }); assert.doesNotMatch(words, /GTO|optimal|perfect|unbeatable|\bAI\b|\bEV\b|undefined|NaN|null/); assert.match(words, /^(Good|Fine|Small mistake|Mistake|Big mistake): .*\.$/)
    if (o.learned === false) assert.match(words, /never learned such a situation/)
  }
})

/** The expected prize by going through all orders of finishing: a second way to the same number. */
function allOrders(prizes, chips, seat) {
  const go = (left, k) => { if (k >= prizes.length || !left.length) return 0; const all = left.reduce((a, i) => a + chips[i], 0); return left.reduce((v, i) => v + chips[i] / all * (i === seat ? prizes[k] : go(left.filter((x) => x !== i), k + 1)), 0) }
  return go(chips.map((_, i) => i).filter((i) => chips[i] > 0), 0)
}
test('the value of chips in prize money is that of all orders of finishing', () => {
  const luck = new Luck(3)
  for (let n = 0; n < 60; n++) {
    const chips = Array.from({ length: 8 }, (_, i) => i < 2 || luck.below(4) ? 1 + luck.below(luck.below(3) ? 5000 : 60000) : 0), left = [6000, 2500, 1000, 500].slice(0, 1 + luck.below(4)), model = prizeModel(left)
    for (const [i, x] of chips.entries()) if (x) assert.ok(Math.abs(model(chips, i) - allOrders(left, chips, i)) < 0.01, JSON.stringify([chips, left, i]))
  }
  // players of other tables count like players of this one
  const here = prizeModel([5000, 3000, 2000]), there = prizeModel([5000, 3000, 2000], [{ chips: 700, players: 2 }, { chips: 4000, players: 1 }]), chips = [2500, 900, 3300, 0, 0, 0, 0, 0]
  for (const i of [0, 1, 2]) assert.ok(Math.abs(there(chips, i) - here([2500, 900, 3300, 700, 700, 4000, 0, 0], i)) < 0.01)
  // a large field: all prizes together go to all players
  const field = prizeModel(Array.from({ length: 60 }, (_, i) => 300 - 4 * i), [{ chips: 3000, players: 190 }]), each = field([3000, 3000, 0, 0, 0, 0, 0, 0], 0), all = 60 * 300 - 4 * 59 * 30; assert.ok(Math.abs(each * 192 - all) < all * 1e-4, each * 192 + ' of ' + all)
  // the same with unequal groups: what every single player can expect, asked for one of each kind, makes up all prizes
  const prizes = Array.from({ length: 45 }, (_, i) => 5000 / (i + 2)), groups = [[900, 240], [2600, 130], [9000, 31]], worth = (chips, k) => prizeModel(prizes, [...groups.map(([x, n], i) => ({ chips: x, players: n - (i === k ? 1 : 0) })), { chips: 5000, players: 1 }])([chips, 700, 0, 0, 0, 0, 0, 0], 0)
  const own = prizeModel(prizes, groups.map(([x, n]) => ({ chips: x, players: n }))), sum = own([5000, 700, 0, 0, 0, 0, 0, 0], 0) + own([5000, 700, 0, 0, 0, 0, 0, 0], 1) + groups.reduce((a, [x, n], k) => a + n * worth(x, k), 0), whole = prizes.reduce((a, b) => a + b, 0); assert.ok(Math.abs(sum / whole - 1) < 1e-3, sum + ' of ' + whole)
  // who has lost everything is placed by the chips they had before the hand
  assert.equal(here([0, 900, 3300, 0, 0, 0, 0, 0], 0, [2500, 900, 3300, 0, 0, 0, 0, 0]), 2000); assert.equal(here([0, 0, 6700, 0, 0, 0, 0, 0], 0, [2500, 900, 3300, 0, 0, 0, 0, 0]), 3000); assert.equal(here([0, 0, 5000, 0, 0, 0, 0, 0], 0, [900, 900, 3200, 0, 0, 0, 0, 0]), 2500)
})

test('a chip is worth the same for everybody when the winner takes all, and a lost one more than a won one near the prizes', () => {
  const chips = [4000, 2000, 1000, 3000, 0, 0, 0, 0], one = chipValue({ prizes: [10000], chips, seat: 1 }); assert.ok(Math.abs(one.value - 1) < 1e-3); assert.ok(Math.abs(one.risk - 1) < 1e-3)
  // the value of a chip: the mean between winning and losing a whole stack. Four equal players: twice the chips, or the fourth place, which gets nothing
  assert.ok(Math.abs(chipValue({ prizes: [5000, 3000, 2000], chips: [2500, 2500, 2500, 2500, 0, 0, 0, 0], seat: 0 }).value - allOrders([5000, 3000, 2000], [5000, 0, 2500, 2500], 0) / 5000) < 1e-3)
  const bubble = chipValue({ prizes: [5000, 5000], others: null, chips: [3000, 3000, 3000, 0, 0, 0, 0, 0], seat: 0 }); assert.ok(bubble.risk > 1.9 && bubble.risk < 16, String(bubble.risk))
  assert.ok(Math.abs(chipValue({ prizes: [5000, 3000, 2000], chips: [2500, 2500, 2500, 2500, 0, 0, 0, 0], seat: 3 }).risk - 1.875) < 1e-3)      // the same number as the solver, see study-real.test.js
  assert.ok(chipValue({ prizes: [5000, 5000], chips: [3000, 9000, 100, 0, 0, 0, 0, 0], seat: 0, live: [0, 2] }).risk < chipValue({ prizes: [5000, 5000], chips: [3000, 9000, 100, 0, 0, 0, 0, 0], seat: 0, live: [0, 1] }).risk)
})
