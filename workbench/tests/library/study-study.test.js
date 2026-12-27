'use strict'
// The calculations of the study library: one decision, all hands, the versions side by side, reviews, what is kept, and what happens when the solver fails or somebody has seen enough.
const test = require('node:test'), assert = require('node:assert/strict')
const { mean, joined, each } = require('../../app/service/library/study.js'), spot = require('../../app/service/library/spot.js'), { prizeModel, chipValue } = require('../../app/service/library/judge.js')
const { needs, games, story, Real, Told, read, invented, library, refused, UserError } = require('./study-helpers.js'), { nobody } = require('../core/numbers.js')

const says = (code, words) => (e) => { assert.ok(e instanceof UserError, String(e.stack)); assert.equal(e.code, code, e.message); assert.match(e.message, words); return true }
const soon = async (done, ms = 5000) => { for (const end = Date.now() + ms; !done();) { assert.ok(Date.now() < end, 'it did not happen'); await new Promise((go) => setTimeout(go, 2)) } }
/** Three players, 100 BB: the button raises, bets and calls a bet on the river; four decisions of the button, one of the small blind, five of the big blind. */
const HAND = (o) => story({ cards: { 0: 'AhKd', 2: '9c9d' }, play: 'r250 f c k r300 c k k r600 c', ...o })
/** What the scripted solver thinks: raising is worth 300 chips, but on the river calling costs 900. */
const TASTE = (c, p) => c.type === 'raise' ? 300 : c.type === 'call' && p?.street === 'river' ? -900 : 0
const told = (value = TASTE, more = {}) => new Told((q) => invented(q, { value, ...more }))
const by = (S, version) => S.asked.filter((q) => q.args[0] === { '5.41': '--live541', '5.40': '--live540', '5.39': '--live539', node: '--node541' }[version])
const names = (choices) => choices.map((c) => c.type + (c.amount || ''))

test('some at a time, in their order; one failure ends the rest', async () => {
  let open = 0, most = 0; const slow = async (x) => { open++; most = Math.max(most, open); await new Promise((go) => setTimeout(go, 3 * (5 - x % 5))); open--; return x * 2 }
  assert.deepEqual(await each([1, 2, 3, 4, 5, 6, 7], 3, null, slow), [2, 4, 6, 8, 10, 12, 14]); assert.equal(most, 3); assert.deepEqual(await each([], 3, null, slow), [])
  const seen = [], withdrawn = []; await assert.rejects(each([1, 2, 3, 4], 2, null, async (x, signal) => { seen.push(x); signal.addEventListener('abort', () => withdrawn.push(x)); await new Promise((go) => setTimeout(go, x * 4)); if (x === 1) throw new Error('first'); if (signal.aborted) throw new Error('second'); return x }), /first/); assert.deepEqual(seen, [1, 2]); assert.deepEqual(withdrawn.sort(), [1, 2])
  const stop = new AbortController(); stop.abort(); await assert.rejects(each([1], 1, stop.signal, async (x, signal) => { if (signal.aborted) throw refused('aborted', 'x') }), { code: 'aborted' })
})

test('several answers to one question: the mean, and the noise from their spread', () => {
  const one = (call, raise, share = 500) => ({ samples: 100, ms: 1, type: 'call', amount: 0, choices: [{ type: 'fold', amount: 0, value: 0, se: 0, share: 0 }, { type: 'call', amount: 0, value: call, se: 10, share }, { type: 'raise', amount: 300, value: raise, se: 10, share: 1000 - share }] })
  const m = mean([one(100, 130), one(110, 120), one(90, 125, 700), one(100, 125, 700)]); assert.deepEqual(m.choices.map((c) => [c.value, c.share]), [[0, 0], [100, 600], [125, 400]]); assert.equal(m.samples, 400); assert.equal(m.ms, 4)
  // the raise is best; the distances of the call are 30, 10, 35, 25: mean 25, spread 10.8
  assert.equal(m.choices[2].noise, 0); assert.ok(Math.abs(m.choices[1].noise - 1.3 * Math.sqrt((25 + 225 + 100 + 0) / 3) / 2) < 1e-9); const still = mean([one(100, 130), one(100, 130), one(100, 130), one(100, 130)]); assert.equal(still.choices[1].noise, 2.5, 'four equal answers do not mean that there is no error'); assert.equal(mean([one(1, 2)]).choices[1].noise, undefined)
})

test('a size from another answer keeps its distance to the nearest size that both know', () => {
  const answer = (call, small, large, also) => ({ ms: 2, choices: [{ type: 'fold', amount: 0, value: 0 }, { type: 'call', amount: 0, value: call }, { type: 'raise', amount: 200, value: small }, { type: 'raise', amount: 900, value: large }, ...also] }), extra = (amount, value) => ({ type: 'raise', amount, value, also: true })
  const j = joined([answer(10, 20, 30, [extra(250, 25)]), answer(12, 26, 40, [extra(300, 31), extra(800, 38), extra(250, 29)])]); assert.deepEqual(j.choices.slice(4).map((c) => [c.amount, c.value]), [[250, 25], [300, 27], [800, 28]]); assert.equal(j.ms, 4)
  assert.equal(joined([answer(1, 2, 3, []), { ms: 1, choices: [{ type: 'fold', amount: 0, value: 0 }, extra(500, 7)] }]).choices.at(-1).value, 7)
})

test('one decision: all the sizes that somebody wants to know, as the page needs it', async () => {
  const S = told(), L = library(S), s = { stacks: [10000, 10000], cards: 'AhKd', actions: [] }, also = [1, 260, 270, 280, 290, 310, 320, 330, 340], t = performance.now()
  const r = await L.call('POST /api/library/answer', { spot: s, also }), a = r.answer; assert.equal(S.asked.length, 2, 'six sizes in one question'); assert.ok(S.asked.every((q) => q.lane === 'study' && q.deadline > t && q.deadline < performance.now() + 5000 && q.most === 1048576))
  assert.deepEqual(names(a.choices), ['fold', 'call', 'raise200', 'raise260', 'raise270', 'raise280', 'raise290', 'raise310', 'raise320', 'raise330', 'raise340', 'raise500', 'raise10000']); assert.deepEqual(a.choices.filter((c) => c.also).map((c) => c.amount), also.slice(1)); assert.equal(a.evUnit, 'bb'); assert.equal(a.choices[2].ev, 3); assert.deepEqual([a.type, a.amount, a.ev], ['raise', 200, 3])
  assert.deepEqual(a.choices.filter((c) => c.best).concat(a.choices.filter((c) => c.main), a.choices.filter((c) => c.chosen)).map((c) => c.amount), [200, 200, 200]); assert.equal(a.choices[2].share, 100); assert.equal(a.choices[0].noise, 0.0141); assert.deepEqual(a.assumed, [{ seat: 1, position: 'BB', percent: 40 }]); assert.equal(r.here.position, 'BTN/SB'); assert.equal(r.bb, 100); assert.deepEqual(r.versions, ['5.41']); assert.equal(r.kept, false)
  assert.equal((await L.call('GET /api/library/calculation', { id: r.calculation })).answers[0].type, 'raise')
  // the older versions take one size in a question; 5.39 is asked without one first, because a size of ours takes smaller ones away
  await L.call('POST /api/library/answer', { spot: s, also, version: '5.40' }); assert.equal(by(S, '5.40').length, 9); const old = await L.call('POST /api/library/answer', { spot: s, also: [1, 260, 340], version: '5.39' }); assert.equal(by(S, '5.39').length, 3); assert.deepEqual(names(old.answer.choices), ['fold', 'call', 'raise200', 'raise260', 'raise340', 'raise500', 'raise10000']); assert.equal(old.answer.choices[3].also, true); assert.equal(old.answer.choices[3].share, null); assert.ok(old.notes[0].includes('5.39 does not know what has happened'))
  for (const [body, code, words] of [[{ spot: s, also: [150] }, 'bad-size', /BTN\/SB cannot raise to 1.5 BB here. Possible is 2.0 BB to 100.0 BB/], [{ spot: s, also: [20000] }, 'bad-size', /cannot raise to 200.0 BB/], [{ spot: s, also: ['x'] }, 'bad-request', /Reload the page/], [{ spot: s, effort: 9 }, 'bad-request', /Reload/], [{ spot: s, version: '6' }, 'no-version', /5.41, 5.40, 5.39/], [{}, 'bad-situation', /no situation/], [{ spot: { ...s, cards: null } }, 'needs-cards', /cards of BTN\/SB are missing/], [{ id: 'zz', step: 0 }, 'no-hand', /not in the library any more/]]) await assert.rejects(L.call('POST /api/library/answer', body), says(code, words), JSON.stringify(body))
  await L.close()
})

test('a raise that the solver never makes itself and that looks better than its own choices comes with a warning', async () => {
  const WARNING = /^Here a raise that the solver never makes itself looks better than its own choices. Be careful with that/, asks = async (value, body, more = { rare: () => true }) => { const L = library(told(value, more)), r = await L.call('POST /api/library/answer', body); await L.close(); return r }
  const s = { stacks: [10000, 10000], cards: 'AhKd', actions: [] }, odd = (c) => c.type === 'raise' ? c.amount === 330 ? 301 : 300 : 0, even = (c) => c.type === 'raise' ? 300 : 0, also = [330], flop = { ...s, board: '7c8h9s', actions: [{ type: 'call' }, { type: 'check' }] }, notes = async (...q) => (await asks(...q)).notes
  const r = await asks(odd, { spot: s, also }); assert.equal(r.notes.length, 1); assert.match(r.notes[0], WARNING); assert.deepEqual(r.answer.choices.filter((c) => c.rare).map((c) => [c.amount, c.also]), [[330, true]], 'the mark reaches the page')
  assert.match((await notes(odd, { spot: flop, also }))[0], WARNING, 'after the flop, too')
  assert.deepEqual(await notes(even, { spot: s, also }), [], 'it does not look better'); assert.deepEqual(await notes(odd, { spot: s }), [], 'nobody asked for it'); assert.deepEqual(await notes(odd, { spot: s, also }, {}), [], 'it is a raise like those that the solver makes')
  assert.ok((await notes(odd, { spot: s, also, version: '5.40' })).every((x) => !WARNING.test(x)))
})

test('a situation is checked and played without a calculation, also the one of a hand', async () => {
  const S = told(), L = library(S, { hands: [HAND()] }), r = await L.call('POST /api/library/spot', { id: 'aaaaaaaa', step: 9 }); assert.equal(S.asked.length, 0)
  assert.equal(r.here.street, 'river'); assert.equal(r.here.position, 'BTN'); assert.deepEqual(r.taken, { type: 'call', amount: 0 }); assert.equal(r.here.legal.callAmount, 600); assert.equal(r.here.history.length, 9); assert.equal(r.spot.cards, 'AhKd'); assert.deepEqual(r.here.players.map((p) => [p.position, p.folded]), [['BTN', false], ['SB', true], ['BB', false]]); assert.ok(!JSON.stringify(r).includes('9c9d'), 'the cards of the others stay out')
  const other = await L.call('POST /api/library/spot', { id: 'aaaaaaaa', step: 9, spot: { cards: 'QsQh', styles: { 2: 'wild' } } }); assert.equal(other.spot.cards, 'QsQh'); assert.deepEqual(other.spot.styles, { 2: 'wild' }); assert.deepEqual(other.taken, { type: 'call', amount: 0 })
  const shorter = await L.call('POST /api/library/spot', { id: 'aaaaaaaa', step: 9, spot: { actions: r.spot.actions.slice(0, 7) } }); assert.equal(shorter.here.street, 'turn'); assert.equal(shorter.taken, null, 'nobody has acted in a line that was changed'); const next = await L.call('POST /api/library/spot', { spot: { stacks: [1000, 1000], actions: [{ type: 'call' }, { type: 'check' }] } }); assert.equal(next.here.missing, 3)
  await L.close()
})

test('the strategy for all hands: what can be calculated here, and what not is said', async () => {
  const S = told((c, p, h) => c.type === 'call' ? h : 0), L = library(S, { hands: [HAND()] }), at = (step, more) => L.call('POST /api/library/node', { id: 'aaaaaaaa', step, ...more })
  const plain = await at(0); assert.equal(S.asked.length, 1); assert.equal(plain.strategy.hands, 169); assert.equal(plain.strategy.values, null); assert.deepEqual(plain.notes, []); assert.equal(plain.hand, 'aaaaaaaa'); assert.equal(plain.what, 'node')
  const values = await at(0, { values: true }); assert.equal(S.asked.length, 5, 'values are asked four times'); assert.equal(new Set(S.asked.slice(1).map((q) => read(q).seed)).size, 4); assert.equal(values.strategy.values[1][50], 0.5); assert.equal(values.strategy.noise[1][50], 0)
  const late = await at(9, { values: true, solved: true }); assert.equal(late.strategy.hands, 1326); assert.deepEqual(read(S.asked.at(-1)).sections.want, [[2]]); assert.deepEqual(late.notes, []); const flop = await at(4, { solved: true, values: true }); assert.equal(read(S.asked.at(-1)).sections.want, undefined); assert.equal(flop.notes.length, 2)
  const old = await at(4, { version: '5.40' }); assert.deepEqual(read(S.asked.at(-1)).sections.want, [[3]]); assert.equal(old.strategy.version, '5.40'); assert.match(old.notes.join(), /can hold comes from solver 5.41/); await assert.rejects(at(4, { version: '5.39' }), says('no-version', /5.41, 5.40\./))
  const wild = await L.call('POST /api/library/node', { id: 'aaaaaaaa', step: 4, spot: { styles: { 2: 'wild' } } }); assert.match(wild.notes.join(), /ways of playing you chose are not used/)
  await L.close()
})

test('the review of a hand: every decision of one player with its judgement, stored in the hand', async () => {
  const S = told(), L = library(S, { hands: [HAND()] }), r = await L.finished(await L.call('POST /api/library/review', { ids: ['aaaaaaaa'] })); assert.equal(r.words, '1 hand reviewed.'); assert.equal(r.what, 'review'); assert.deepEqual(r.skipped, [])
  const { review } = L.hand('aaaaaaaa'), d = review.decisions; assert.equal(L.changed.length, 1); assert.deepEqual(d.map((x) => [x.step, x.street, x.type, x.amount]), [[0, 'preflop', 'raise', 250], [4, 'flop', 'raise', 300], [7, 'turn', 'check', 0], [9, 'river', 'call', 0]])
  // the river: raising is worth 300, calling -900, and the pot is 1,150 + 600 chips (0.5 of the small blind among them)
  const river = d[3]; assert.deepEqual([river.word, river.sure, river.loss, river.lossBB, river.best.type], ['big', 'sure', 12, 12, 'raise']); assert.equal(river.pot, 1750); assert.equal(river.score, 0); assert.deepEqual([d[0].word, d[1].word, d[2].word], ['best', 'best', 'big']); assert.equal(d[2].loss, 3); assert.equal(river.ev, -9); assert.equal(river.choices.find((c) => c.chosen).type, 'call'); assert.match(river.words, /^Big mistake: raising to .* BB is worth about 12.0 BB more\. .*The calculation is clear about this, as long as the others play as it assumes\.$/)
  assert.deepEqual([review.version, review.seat, review.judged, review.unclear, review.loss, review.unit], ['5.41', 0, 4, 0, 15, 'bb']); assert.deepEqual(review.worst, { step: 9, word: 'big', loss: 12 }); assert.deepEqual(review.count, { best: 2, fine: 0, small: 0, mistake: 0, big: 2 }); assert.deepEqual(Object.keys(review.streets), ['preflop', 'flop', 'turn', 'river']); assert.equal(review.streets.river.loss, 12); assert.equal(review.seats, undefined)
  assert.deepEqual(river.assumed.map((x) => [x.seat, x.position, x.percent, x.cells.length, x.likely]), [[2, 'BB', 40, 169, []]]); assert.ok(!JSON.stringify(S.asked.map((q) => read(q).p.situation.cards).filter(Boolean)).includes('9c'), 'the solver never hears what the others had')
  // the same question gets the same numbers: the seeds do not depend on the time
  const seeds = by(S, '5.41').map((q) => read(q).seed); assert.equal(new Set(seeds).size, 1); assert.ok(by(S, '5.41').every((q) => read(q).sections.effort[0][0] === 3)); assert.equal(by(S, '5.41').length, 4); assert.equal(by(S, 'node').length, 4)
  await L.finished(await L.call('POST /api/library/review', { ids: ['aaaaaaaa'], seat: 'all' })); const all = L.hand('aaaaaaaa').review; assert.equal(all.seat, 'all'); assert.equal(all.decisions.length, 9, 'the small blind has no known cards'); assert.deepEqual(Object.keys(all.seats), ['0', '2']); assert.equal(all.seats[0].loss, 15)
  await L.close()
})

test('what cannot be reviewed is said, and the other hands go on', async () => {
  const L = library(told(), { hands: [HAND(), HAND({ id: 'bbbbbbbb', hero: null }), HAND({ id: 'cccccccc', hero: 1 }), HAND({ id: 'dddddddd', hero: 1, cards: { 1: '2c2d' }, play: 'f f' })] })
  const r = await L.finished(await L.call('POST /api/library/review', { ids: ['aaaaaaaa', 'bbbbbbbb', 'cccccccc', 'eeeeeeee', 'dddddddd', 'aaaaaaaa'] })); assert.deepEqual(r.hands.map((h) => h.id), ['aaaaaaaa', 'dddddddd']); assert.deepEqual(r.skipped.map((x) => x.id), ['bbbbbbbb', 'cccccccc', 'eeeeeeee']); assert.match(r.skipped[0].reason, /which player you were/); assert.match(r.skipped[1].reason, /cards of this player are not known/); assert.match(r.skipped[2].reason, /not in the library/); assert.equal(r.words, '2 hands reviewed, 3 left out.')
  await assert.rejects(async () => L.finished(await L.call('POST /api/library/review', { ids: ['bbbbbbbb'] })), says('no-review', /which player you were/)); await assert.rejects(async () => L.finished(await L.call('POST /api/library/review', { ids: ['aaaaaaaa'], seat: 7 })), says('no-review', /no such player/))
  for (const [body, code] of [[{ ids: [] }, 'bad-request'], [{ ids: 'aaaaaaaa' }, 'bad-request'], [{ ids: ['aaaaaaaa'], seat: 9 }, 'bad-request'], [{ ids: ['aaaaaaaa'], version: '5.39' }, 'no-version'], [{ ids: ['aaaaaaaa'], against: { 2: 'XX+' } }, 'bad-range'], [{ ids: ['aaaaaaaa'], against: { 9: 'wild' } }, 'bad-request'], [{ ids: ['aaaaaaaa'], against: { 1: 'QQ+', 2: 'wild' } }, 'bad-situation']]) await assert.rejects(L.call('POST /api/library/review', body), says(code, /./), JSON.stringify(body))
  await L.close()
})

test('what is not known about the game of a text, and hands that count at every decision, are told wherever something was calculated', async () => {
  const RAKE = 'The rake of this game is not known and was not counted.', PRIZES = 'Counted in chips, because the prizes are not known.', GIVEN = 'The hands you gave were counted at every decision, whatever the player did before.', none = { rules: { rakePercent: null, rakeCapBB: null } }
  const L = library(told(), { hands: [HAND(none), HAND({ id: 'bbbbbbbb', kind: 'tournament' }), HAND({ id: 'cccccccc' }), HAND({ id: 'dddddddd', kind: 'tournament', origin: 'simulator' }), HAND({ id: 'eeeeeeee', origin: 'training', styled: true })] }), review = async (id, more) => { await L.finished(await L.call('POST /api/library/review', { ids: [id], ...more })); return L.hand(id).review }
  for (const [id, words] of [['aaaaaaaa', RAKE], ['bbbbbbbb', PRIZES]]) {
    for (const version of ['5.41', '5.40']) { const r = await review(id, { version }); assert.deepEqual(r.notes, [words]); assert.equal(r.decisions.length, 4); assert.ok(r.decisions.every((d) => d.word && d.notes[0] === words)) }
    const at = { id, step: 9 }, one = await L.call('POST /api/library/answer', at), all = await L.call('POST /api/library/node', at), side = await L.finished(await L.call('POST /api/library/compare', at)); assert.deepEqual([one.notes, all.notes], [[words], [words]]); assert.equal(side.answers.length, 3); assert.ok(side.answers.every((a) => a.notes[0] === words))
    // the page goes on from a situation with what it got here
    assert.deepEqual((await L.call('POST /api/library/answer', { spot: one.spot })).notes, [words]); const { spot: s } = await L.call('POST /api/library/spot', { spot: all.spot }); assert.deepEqual((await L.call('POST /api/library/node', { spot: { ...s, ranges: {}, styles: {} } })).notes, [words])
    assert.deepEqual((await review(id, { against: { 2: 'QQ+' } })).notes, [words, GIVEN]); assert.deepEqual((await review(id, { against: { 2: 'wild' } })).notes, [words], 'a way of playing follows what the player does')
  }
  for (const id of ['cccccccc', 'dddddddd']) { const r = await review(id); assert.equal(r.notes, undefined); assert.ok(r.decisions.every((d) => !d.notes)); assert.deepEqual((await L.call('POST /api/library/answer', { id, step: 9 })).notes, []) }
  // a question of a training in which it was told how the others play: the review judges without that, so the same decision can get another word
  const told2 = (await review('eeeeeeee')).notes; assert.equal(told2.length, 1); assert.match(told2[0], /^In the training you knew how some of the others play/); assert.equal((await review('eeeeeeee', { against: { 2: 'wild' } })).notes, undefined)
  assert.deepEqual((await review('cccccccc', { against: { 2: 'QQ+' } })).notes, [GIVEN]); await L.close()
})

test('the prizes or the rake of a hand are filled in later: a review that began before is not stored, and what was kept says that it counted others', async () => {
  const none = { rakePercent: null, rakeCapBB: null }, zero = { rakePercent: 0, rakeCapBB: 0 }, S = told(), L = library(S, { hands: [HAND({ rules: none }), HAND({ id: 'bbbbbbbb', kind: 'tournament', rules: zero }), HAND({ id: 'cccccccc', kind: 'tournament', rules: { ...zero, prizes: [60, 40] } })] }), rules = (id, x) => L.ctx.parts.hands.change(id, { rules: x, review: null })
  const start = (ids) => L.call('POST /api/library/review', { ids }), busy = async (n) => soon(() => S.asked.length > n), other = /prizes or the rake of this hand were changed while it was reviewed. Review it again/
  // the review runs on with the old numbers; the other hands keep theirs
  let n = S.asked.length, job = await start(['aaaaaaaa', 'cccccccc']); await busy(n); rules('aaaaaaaa', { rakePercent: 5, rakeCapBB: 3 }); const r = await L.finished(job); assert.deepEqual(r.hands.map((h) => h.id), ['cccccccc']); assert.deepEqual(r.skipped.map((x) => x.id), ['aaaaaaaa']); assert.match(r.skipped[0].reason, other); assert.equal(L.hand('aaaaaaaa').review, null); assert.ok(L.hand('cccccccc').review)
  n = S.asked.length; job = await start(['bbbbbbbb']); await busy(n); rules('bbbbbbbb', { ...zero, prizes: [60, 40] }); await assert.rejects(L.finished(job), says('no-review', other)); assert.equal(L.hand('bbbbbbbb').review, null); await L.finished(await start(['bbbbbbbb'])); assert.equal(L.hand('bbbbbbbb').review.unit, 'prize')
  // the kept answers of a hand are opened with a word about it, as long as the hand has other rules than they counted
  const answer = async (id) => { const a = await L.call('POST /api/library/answer', { id, step: 9 }); await L.call('POST /api/library/calculation/keep', { id: a.id, title: 'River' }); return a.id }, changed = async (id) => (await L.call('GET /api/library/calculation', { id })).changed
  const cash = await answer('aaaaaaaa'), cup = await answer('cccccccc'); assert.deepEqual([await changed(cash), await changed(cup)], [undefined, undefined])
  for (const [id, of, x, words] of [[cash, 'aaaaaaaa', { rakePercent: 5, rakeCapBB: 1 }, /counted another rake than the hand has now/], [cash, 'aaaaaaaa', none, /another rake/], [cash, 'aaaaaaaa', { rakePercent: 5, rakeCapBB: 3 }, null], [cup, 'cccccccc', { ...zero, prizes: [60, 40], others: [{ players: 5, stackBB: 20 }] }, /counted other prizes than the hand has now/], [cup, 'cccccccc', { ...zero, prizes: null }, /other prizes/], [cup, 'cccccccc', { ...zero, prizes: [60, 40], others: null }, null]]) {
    rules(of, x); const said = await changed(id); if (words) assert.match(said, words); else assert.equal(said, undefined, JSON.stringify(x))
  }
  // a calculation of no hand, and one whose hand is gone, have nothing to compare with
  const { id } = await L.call('POST /api/library/answer', { spot: s, taken: { type: 'fold' } }); assert.equal(await changed(id), undefined); rules('aaaaaaaa', none); L.ctx.parts.hands.get = () => null; assert.equal(await changed(cash), undefined); await L.close()
})

test('a hand in which somebody paid a blind out of turn cannot be judged: every part says why, and the solver is not asked', async () => {
  const { complete } = require('../../app/service/library/walk.js'), act = (seat, type, amount = 0) => ({ seat, type, amount }), raw = { sb: 50, bb: 100, ante: 0, anteType: 'none', straddle: 0, posts: [{ seat: 3, live: 100, dead: 50 }], dealer: 0, unfinished: true, board: [], players: [0, 1, 2, 3].map((seat) => ({ seat, before: 10000, cards: [seat, 20 + seat] })), actions: [act(3, 'check'), act(0, 'raise', 300), act(1, 'fold'), act(2, 'fold'), act(3, 'call')] }
  const late = { ...HAND({ id: 'dddddddd' }), ...complete(raw).hand, hero: 3 }, S = told(), L = library(S, { hands: [late, HAND()] }), why = /^In this hand somebody paid an extra blind, because they were new at the table or had missed one\. The solver cannot be asked about that, so the hand can be looked at, but not judged\.$/
  for (const [address, more] of [['spot', {}], ['answer', {}], ['node', {}], ['compare', {}], ['answer', { spot: { rakePercent: 5 } }]]) for (const step of [0, 4]) await assert.rejects(async () => { const x = await L.call('POST /api/library/' + address, { id: 'dddddddd', step, ...more }); if (x.job) await L.finished(x) }, says('missed-blind', why), address)
  for (const seat of ['hero', 1, 'all']) await assert.rejects(async () => L.finished(await L.call('POST /api/library/review', { ids: ['dddddddd'], seat })), says('no-review', why)); assert.equal(S.asked.length, 0); assert.equal(L.hand('dddddddd').review ?? null, null)
  // it does not keep other hands from being reviewed
  const r = await L.finished(await L.call('POST /api/library/review', { ids: ['dddddddd', 'aaaaaaaa'] })); assert.deepEqual(r.hands.map((h) => h.id), ['aaaaaaaa']); assert.equal(r.skipped.length, 1); assert.match(r.skipped[0].reason, why); await L.close()
})

test('a review with 5.40: four questions for each decision, because it does not tell its error', async () => {
  const S = told(), L = library(S, { hands: [HAND()] }); await L.finished(await L.call('POST /api/library/review', { ids: ['aaaaaaaa'], version: '5.40' })); const { review } = L.hand('aaaaaaaa')
  assert.equal(by(S, '5.40').length, 16); for (const [, list] of Map.groupBy(by(S, '5.40'), (q) => read(q).p.street)) assert.equal(new Set(list.map((q) => read(q).seed)).size, 4); assert.equal(review.version, '5.40'); assert.equal(review.decisions[3].version, '5.40'); assert.equal(review.decisions[3].choices.find((c) => c.chosen).learned, null); assert.match(review.decisions[3].notes.join(), /can hold here comes from solver 5.41/); assert.equal(review.decisions[3].assumed[0].percent, 100, 'of the same solver as the hands beside it'); await L.close()
})

test('what is known about the others goes into the questions', async () => {
  const seen = { 1: nobody(7), 2: nobody(8) }, S = told(), L = library(S, { hands: [HAND({ seen })] }), all = (name) => by(S, '5.41').map((q) => read(q).sections[name])
  await L.finished(await L.call('POST /api/library/review', { ids: ['aaaaaaaa'] })); assert.deepEqual(all('adapt'), Array(4).fill([[1, 150, 12]])); assert.deepEqual(all('seen').map((x) => x.map((y) => y[0])), Array(4).fill([1, 2])); assert.ok(by(S, 'node').every((q) => read(q).sections.adapt))
  // a review counts with the setting of the game, and says which one it was
  const TOLD = 'What the solver knew about the others in this game counts here too, with the setting "', told_ = () => L.hand('aaaaaaaa').review.notes?.filter((x) => x.startsWith(TOLD)) ?? []; assert.deepEqual(told_(), [TOLD + 'Normal".'], 'a hand that does not say it')
  for (const [trust, name] of [[{ z: 0.75, least: 5 }, 'Quick'], [{ z: 2.5, least: 30 }, 'Careful'], [{ z: 1.5, least: 12 }, 'Normal'], [{ z: 1, least: 3 }, 'Own numbers']]) {
    const T = told(), K = library(T, { hands: [HAND({ seen, trust })] }); await K.finished(await K.call('POST /api/library/review', { ids: ['aaaaaaaa'] })); assert.deepEqual(by(T, '5.41').map((q) => read(q).sections.adapt), Array(4).fill([[1, trust.z * 100, trust.least]])); assert.ok(K.hand('aaaaaaaa').review.notes.includes(TOLD + name + '".'), name); await K.close()
  }
  S.asked.length = 0; await L.finished(await L.call('POST /api/library/review', { ids: ['aaaaaaaa'], against: { 1: 'QQ+', 2: 'AA, KQs:0.5' } })); assert.deepEqual(all('range').map((x) => x.map((y) => y[0])), [[1, 2], [2], [2], [2]], 'who has folded holds nothing'); assert.deepEqual(L.hand('aaaaaaaa').review.against, { 1: 'QQ+', 2: 'AA, KQs:0.5' }); assert.ok(by(S, 'node').every((q) => read(q).sections.range), 'the hands beside the judgement are the given ones')
  S.asked.length = 0; await L.finished(await L.call('POST /api/library/review', { ids: ['aaaaaaaa'], against: { 2: 'wild', 0: 'tight' } })); assert.deepEqual(all('against'), Array(4).fill([[2, 3]])); assert.deepEqual(all('seen'), Array(4).fill(undefined), 'a known way of playing counts more'); assert.equal(by(S, 'node').length, 0); assert.deepEqual(told_(), [], 'nothing that was seen counted')
  S.asked.length = 0; await L.finished(await L.call('POST /api/library/review', { ids: ['aaaaaaaa'], against: { 2: ' random' } })); assert.deepEqual(all('against'), Array(4).fill(undefined)); assert.ok(all('range').every((x) => x.length === 1 && x[0][0] === 2 && x[0].slice(1).every((y) => y === 1000)), '"random" with a space before it: all hands, and nobody who acts by chance')
  await L.close()
})

test('a way of playing that does not fit the hand: the usual assumption, and a sentence about it', async () => {
  const S = new Told((q) => { if (q.args[0] === '--live541' && read(q).sections.against) throw refused('refused-input', 'no result'); return invented(q, { value: TASTE }) }), L = library(S, { hands: [HAND()] })
  await L.finished(await L.call('POST /api/library/review', { ids: ['aaaaaaaa'], against: { 2: 'calls' } })); const { review } = L.hand('aaaaaaaa'); assert.ok(review.decisions.every((d) => d.word && /would hardly have acted like this/.test(d.notes.join()))); await assert.rejects(L.call('POST /api/library/answer', { id: 'aaaaaaaa', step: 9, spot: { styles: { 2: 'calls' } } }), says('no-result', /way of playing you chose would hardly have acted like this/)); await L.close()
})

test('the versions side by side: the same sizes, the differences in big blinds, and who says what', async () => {
  // 5.41 raises (worth 3 BB), 5.40 calls (2 BB), 5.39 folds and thinks little of a raise
  const S = new Told((q) => { const v = q.args[0]; return invented(q, { value: (c) => v === '--live541' ? (c.type === 'raise' ? 300 - c.amount / 1000 : c.type === 'call' ? 100 : 0) : v === '--live540' ? (c.type === 'call' ? 200 : c.type === 'raise' ? 50 : 0) : c.type === 'fold' ? 0 : -100 }) }), L = library(S, { hands: [HAND()] })
  const r = await L.finished(await L.call('POST /api/library/compare', { id: 'aaaaaaaa', step: 9 })); assert.deepEqual(r.versions, ['5.39', '5.40', '5.41']); assert.deepEqual(r.answers.map((a) => [a.version, a.type]), [['5.39', 'fold'], ['5.40', 'call'], ['5.41', 'raise']]); assert.deepEqual([r.hand, r.step, r.bb, r.what, r.failed.length], ['aaaaaaaa', 9, 100, 'compare', 0])
  assert.deepEqual(r.rows.slice(0, 2).map((x) => x.type), ['fold', 'call']); const call = r.rows[1]; assert.equal(call.chosen, true); assert.deepEqual([call.cells['5.41'].evBB, call.cells['5.40'].evBB, call.cells['5.39'].evBB], [1, 2, -1]); assert.deepEqual(call.difference, { '5.40': 1, '5.39': -2 }); assert.equal(call.cells['5.40'].share, 100); assert.equal(call.cells['5.40'].main, true); assert.equal(call.cells['5.39'].share, null)
  assert.ok(r.rows.every((x) => Object.values(x.cells).every((c) => c && c.evBB !== null)), 'every version has a value for every row'); assert.deepEqual(r.judged.map((x) => [x.by, x.word, x.lossBB]), [['5.41', 'mistake', 1.988], ['5.40', 'best', 0]])
  assert.deepEqual(r.says, ['5.41 raises to 12.0 BB.', '5.40 calls.', '5.39 folds.', 'By the numbers of 5.41, what 5.40 does is worth about 2.0 BB less than its best choice.', 'By the numbers of 5.41, what 5.39 does is worth about 3.0 BB less than its best choice.']); assert.equal(r.views.length, 6); assert.ok(S.asked.every((q) => q.lane === 'study'))
  const same = library(told((c) => c.type === 'call' ? 500 : 0)), x = await same.finished(await same.call('POST /api/library/compare', { spot: { stacks: [10000, 10000], cards: 'AhKd' } })); assert.deepEqual(x.says, ['5.41, 5.40 and 5.39 do the same: the solver calls.']); assert.equal(x.taken, null); assert.deepEqual(x.judged, []); await same.close(); await L.close()
})

test('sizes that only one version knows are asked from the others; almost equal ones are one row', async () => {
  // by itself 5.41 looks at 450 and 5,000, 5.40 at 455 and 5.39 at 700; 5.40 does not even think of calling. 5.39 gives no size below the one it is asked for
  const own = { '--live541': [450, 5000], '--live540': [455], '--live539': [700] }, S = new Told((q) => {
    const [mode] = q.args, a = invented(q), extra = a.choices.filter((c) => c.also), least = mode === '--live539' ? Number(q.wire.split(' ')[4]) : 0, sizes = mode === '--live539' ? [...new Set([...(least > 200 ? [least] : []), ...own[mode].filter((x) => x >= least)])] : own[mode].filter((x) => !extra.some((c) => c.amount === x))
    const choices = [...a.choices.filter((c) => c.type === 'fold' || (c.type === 'call' && mode !== '--live540')).map((c) => ({ ...c, ...(mode === '--live539' ? {} : { share: 0 }) })), ...(mode === '--live540' && read(q).sections.also[0][0] === 1 ? [{ type: 'call', amount: 0, value: -50, share: 0, also: true }] : []), ...sizes.map((amount, i) => ({ type: 'raise', amount, value: 100 + i, ...(mode === '--live539' ? {} : { share: i ? 0 : 1000 }), ...(mode === '--live541' ? { se: 1, learned: 0 } : {}) })), ...extra.map((c) => ({ ...c, value: 100, share: 0 }))]
    const top = choices.filter((c) => !c.also).reduce((m, c) => (c.share ?? c.value) > (m.share ?? m.value) ? c : m); return { ...a, choices, type: top.type, amount: top.amount, ...(mode === '--live539' ? { continueEV: top.value } : {}) }
  })
  const L = library(S), r = await L.finished(await L.call('POST /api/library/compare', { spot: { stacks: [10000, 10000], cards: 'AhKd' } })), raises = r.rows.filter((x) => x.type === 'raise'); assert.deepEqual(raises.map((x) => x.amount), [450, 700, 5000]); assert.equal(raises[0].cells['5.40'].size, 455); assert.equal(raises[0].cells['5.40'].also, true); assert.equal(raises[0].cells['5.40'].share, 100); assert.ok(r.rows.every((x) => Object.values(x.cells).every((c) => c && c.ev !== null)), JSON.stringify(r.rows)); assert.equal(r.failed.length, 0); assert.deepEqual([r.rows[1].type, r.rows[1].cells['5.40'].also, r.rows[1].cells['5.40'].ev, r.rows[1].cells['5.40'].share], ['call', true, -0.5, 0])
  assert.equal(raises[1].cells['5.41'].share, 0); assert.equal(raises[1].cells['5.39'].main, true); await L.close()
})

test('a bet that is a size of the solver, only rounded in another way, stands once in every part, with the value and the share of the solver', async () => {
  // on the flop the scripted solver bets 250 and thinks a little less of what it is only asked about
  const value = (c) => c.type !== 'raise' ? 0 : c.amount === 250 ? 300 : 299, S = told(value), L = library(S, { hands: [HAND({ play: 'r250 f c k r253 c k k r600 c' })] }), at = { id: 'aaaaaaaa', step: 4 }, lines = (choices) => choices.filter((c) => c.type === 'raise').map((c) => [c.amount, c.ev, c.share, !!c.also, !!c.best])
  await L.finished(await L.call('POST /api/library/review', { ids: ['aaaaaaaa'] })); const d = L.hand('aaaaaaaa').review.decisions[1], bets = [[100, 2.99, 0, false, false], [253, 3, 100, false, true], [9750, 2.99, 0, false, false]]
  assert.deepEqual([d.street, d.amount, d.word, d.loss, d.share, d.best.amount, d.main.amount, d.words], ['flop', 253, 'best', 0, 100, 253, 253, 'Good: no other choice is worth more. The solver does the same in 100 of 100 cases.']); assert.deepEqual(lines(d.choices), bets)
  // the same when somebody asks what it is worth, and beside the older versions; what differs more is a bet of its own
  assert.deepEqual(lines((await L.call('POST /api/library/answer', { ...at, also: [253] })).answer.choices), bets); const written = (await L.call('POST /api/library/answer', { ...at, also: [255] })).answer.choices; assert.deepEqual(lines(written), bets.map((x) => x[0] === 253 ? [255, ...x.slice(1)] : x), 'the page writes 2.6 for this one and 2.5 for that of the solver'); assert.deepEqual(lines((await L.call('POST /api/library/answer', { ...at, also: [260] })).answer.choices).map((x) => [x[0], x[3]]), [[100, false], [250, false], [260, true], [9750, false]])
  const r = await L.finished(await L.call('POST /api/library/compare', at)), rows = r.rows.filter((x) => x.type === 'raise'); assert.deepEqual(rows.map((x) => [x.amount, x.chosen === true]), [[100, false], [253, true], [9750, false]]); assert.deepEqual(r.versions.slice(1).map((v) => [rows[1].cells[v].share, rows[1].cells[v].best, 'size' in rows[1].cells[v], 'also' in rows[1].cells[v]]), [[100, true, false, false], [100, true, false, false]])
  await L.close()
})

test('an all-in is called all-in in every part, also when nobody can match all of it', async () => {
  // the button has 30 BB, the others 20 and 25: what can be matched is 25 BB, and so 5.41 names its own all-in
  const S = new Told((q) => { const a = invented(q, { value: (c) => c.type === 'raise' && c.amount >= 2500 ? 300 : 0 }); if (q.args[0] === '--live541') for (const x of [a, ...a.choices]) if (x.type === 'raise') x.amount = Math.min(x.amount, 2500); return a }), L = library(S, { hands: [HAND({ stacks: [3000, 2000, 2500], play: 'r3000 f f' }), HAND({ id: 'bbbbbbbb', stacks: [3000, 2000, 2500], play: 'c f k k k k k k k' })] })
  await L.finished(await L.call('POST /api/library/review', { ids: ['aaaaaaaa', 'bbbbbbbb'] })); const [shoved, called] = ['aaaaaaaa', 'bbbbbbbb'].map((id) => L.hand(id).review.decisions[0]); assert.deepEqual([shoved.amount, shoved.word, shoved.best.amount, shoved.choices.filter((c) => c.amount >= 2500).map((c) => c.amount)], [3000, 'best', 3000, [3000]]); assert.match(called.words, /^Big mistake: raising to 25\.0 BB is worth about 3\.0 BB more\./, 'what can be matched is not all of it')
  const r = await L.finished(await L.call('POST /api/library/compare', { id: 'aaaaaaaa', step: 0 })), row = r.rows.at(-1); assert.deepEqual([row.amount, row.chosen, Object.values(row.cells).every((c) => c.best)], [3000, true, true]); assert.deepEqual(r.says, ['5.41, 5.40 and 5.39 do the same: the solver goes all-in.'])
  // the whole stack of the player, and nobody has less
  const even = library(told((c) => c.type === 'raise' && c.amount === 3000 ? 300 : 0), { hands: [HAND({ stacks: [3000, 3000, 3000], play: 'c f k k k k k k k' })] }); await even.finished(await even.call('POST /api/library/review', { ids: ['aaaaaaaa'] })); assert.match(even.hand('aaaaaaaa').review.decisions[0].words, /^Big mistake: going all-in is worth about 3\.0 BB more\./); await even.close(); await L.close()
})

test('with prizes: values in percent, and beside them what they are in big blinds more than giving up', async () => {
  // with prizes the solver tells what the player can expect of all prizes (here 20 % and more), without them what they win from now on
  const S = told((c, p) => (p?.prizes ? 2000 : 0) + (c.type === 'raise' ? 75 : 0)), rules = { prizes: [50, 30, 20], others: [{ players: 5, stackBB: 100 }] }, L = library(S, { hands: [HAND({ kind: 'tournament', rules })] })
  const r = await L.finished(await L.call('POST /api/library/compare', { id: 'aaaaaaaa', step: 9 })), raise = r.rows.at(-1); assert.deepEqual(r.answers.map((a) => a.evUnit), ['bb', 'bb', 'prize'], 'the older versions know no other tables and count chips'); assert.equal(raise.cells['5.41'].ev, 20.75, 'percent of the prizes'); assert.ok(raise.cells['5.41'].evBB > 0.5 && raise.cells['5.41'].evBB < 30); assert.equal(raise.cells['5.40'].evBB, 0.75); assert.match(r.answers[1].notes.join(), /does not know other tables/)
  assert.deepEqual(r.rows.slice(0, 2).map((x) => r.versions.map((v) => x.cells[v].evBB)), [[0, 0, 0], [0, 0, 0]], 'folding is the zero of every version')
  // where nobody has bet, giving up is no choice; there the zero is what is left when the big blind gets the pot of 5.5 big blinds
  const flop = await L.finished(await L.call('POST /api/library/compare', { id: 'aaaaaaaa', step: 4 })), [check, bet] = [flop.rows[0], flop.rows.at(-1)].map((x) => x.cells['5.41'].evBB), zero = prizeModel([5000, 3000, 2000], [{ players: 5, chips: 10000 }])([9750, 9950, 10300, 0, 0, 0, 0, 0], 0)
  assert.equal(flop.rows[0].type, 'check'); assert.ok(Math.abs(check / (bet - check) - (2000 - zero) / 75) < 1e-3, [check, bet, zero].join()); assert.equal(flop.rows[0].cells['5.40'].evBB, 0)
  // what a chip is worth depends on the stacks, on the player and on the other tables; what was worked out for one place must not be used at another one
  const near = [{ players: 5, stackBB: 100 }], far = [{ players: 40, stackBB: 20 }]
  for (const [stacks, seat, others, bb = 100] of [[[10000, 5000, 20000], 0, near], [[10000, 5000, 20000], 1, near], [[3000, 5000, 20000], 0, near], [[10000, 5000, 20000], 0, far], [[4e8, 3e8, 2e8], 0, null, 1e6], [[4000, 3000, 2000], 0, null], [[10000, 5000, 20000], 0, near]]) {
    const one = await L.finished(await L.call('POST /api/library/compare', { spot: { kind: 'tournament', sb: bb / 2, bb, stacks, dealer: seat, cards: 'AhKd', prizes: [50, 30, 20], others } })); assert.equal(one.here.actor, seat)
    const chip = chipValue({ prizes: [5000, 3000, 2000], others: others && others.map((x) => ({ players: x.players, chips: x.stackBB * bb })), chips: [...stacks, 0, 0, 0, 0, 0], seat }).value, seen = one.rows.at(-1).cells['5.41'].evBB; assert.ok(Math.abs(seen - 75 / chip / bb) < 1e-3, [stacks, seat, seen, 75 / chip / bb].join())
  }
  await L.finished(await L.call('POST /api/library/review', { ids: ['aaaaaaaa'] })); const { review } = L.hand('aaaaaaaa'), d = review.decisions.at(-1); assert.equal(review.unit, 'prize'); assert.equal(d.loss, 0.75); assert.ok(Math.abs(d.lossBB - raise.cells['5.41'].evBB) < 1e-3); assert.match(d.words, /0.75 % of the prizes/); await L.close()
})

test('one version without a result does not spoil the comparison', async () => {
  const L = library(new Told((q) => { if (q.args[0] === '--live540') throw refused('refused-input', 'no result'); return invented(q) })), r = await L.finished(await L.call('POST /api/library/compare', { spot: { stacks: [10000, 10000], cards: 'AhKd' } })); assert.deepEqual(r.versions, ['5.39', '5.41']); assert.deepEqual(r.failed, [{ version: '5.40', text: 'The solver found no result for this situation.' }]); await L.close()
  const none = library(new Told(() => { throw refused('refused-input', 'no result') })); await assert.rejects(async () => none.finished(await none.call('POST /api/library/compare', { spot: { stacks: [10000, 10000], cards: 'AhKd' } })), says('no-result', /found no result/)); await none.close()
})

// ------------------------------------------------------------------ when something goes wrong

const s = { stacks: [10000, 10000], cards: 'AhKd' }, at = (name) => (name === 'chart' ? 'GET' : 'POST') + ' /api/library/' + name
test('a solver that fails: a clear sentence, and nothing is kept', async () => {
  for (const [fail, code, words] of [[() => { throw refused('missing', 'The solver program is missing.') }, 'missing', /^The solver program is missing\.$/], [() => { throw refused('blocked', 'Windows did not allow it.') }, 'blocked', /Windows did not allow/], [() => { throw refused('not-ready', 'The solver is starting') }, 'not-ready', /is starting/], [() => { throw refused('late', 'x') }, 'late', /took too long/], [() => { throw refused('crash', 'x') }, 'crash', /stopped unexpectedly/], [() => { throw refused('refused-input', 'no result') }, 'no-result', /found no result/],
    [() => { throw refused('bad-reply', 'x') }, 'bad-reply', /could not be used/], [() => ({}), 'wrong-solver', /could not be used/], [() => null, 'bad-reply', /could not be used/], [(q) => ({ ...invented(q), id: 77 }), 'wrong-solver', /could not be used/], [(q) => ({ ...invented(q), choices: [] }), 'bad-reply', /could not be used/], [(q) => ({ ...invented(q), choices: null, shares: null }), 'bad-reply', /could not be used/], [(q) => q.nothing.there, 'internal', /could not be used/]]) {
    const L = library(new Told(fail), { hands: [HAND()] })
    for (const [name, body] of [['answer', { spot: s }], ['node', { spot: s }], ['chart', { position: 'BB', facing: 'CO raise 3' }]]) await assert.rejects(L.call(at(name), body), says(code, words), name + ' ' + code)
    for (const [name, body] of [['compare', { spot: s }], ['review', { ids: ['aaaaaaaa'] }], ['chart', { position: 'BB', facing: 'CO raise 3', version: '5.39' }]]) await assert.rejects(async () => L.finished(await L.call(at(name), body)), (e) => e instanceof UserError && words.test(e.message), name + ' ' + code)
    assert.equal(L.changed.length, 0); assert.equal(L.hand('aaaaaaaa').review, null); assert.equal(L.study.count, undefined); assert.deepEqual(await L.call('GET /api/library/calculations'), { calculations: [] }); assert.equal(L.log.length > 0, ['bad-reply', 'wrong-solver', 'internal'].includes(code), code); await L.close()
  }
})

test('one decision without a result does not spoil a review; a solver that crashes again and again ends it, and finished hands stay', async () => {
  const hands = [HAND(), HAND({ id: 'bbbbbbbb' }), HAND({ id: 'cccccccc' })]; let bad = (q) => read(q).p.street === 'turn'
  const S = new Told((q) => { if (q.args[0] === '--live541' && bad(q)) throw refused('crash', 'x'); return invented(q, { value: TASTE }) }), L = library(S, { hands }); await L.finished(await L.call('POST /api/library/review', { ids: ['aaaaaaaa'] })); let { review } = L.hand('aaaaaaaa')
  assert.deepEqual(review.decisions.map((d) => d.word), ['best', 'best', null, 'big']); assert.match(review.decisions[2].words, /stopped unexpectedly/); assert.equal(review.unclear, 1); assert.equal(review.judged, 3); assert.equal(review.score, Math.round(2000 / 3) / 10); assert.deepEqual([review.decisions[2].street, review.decisions[2].position, review.decisions[2].type], ['turn', 'BTN', 'check'])
  let n = 0; bad = () => ++n > 5; const error = await L.finished(await L.call('POST /api/library/review', { ids: ['bbbbbbbb', 'cccccccc', 'aaaaaaaa'] })).then(() => null, (e) => e); assert.equal(error.code, 'crash'); assert.match(error.message, /1 of 3 hands were finished, and their reviews are saved/); assert.ok(L.hand('bbbbbbbb').review); assert.equal(L.hand('cccccccc').review, null); assert.equal(L.changed.length, 2)
  bad = () => { throw refused('missing', 'The solver program is missing.') }; await assert.rejects(async () => L.finished(await L.call('POST /api/library/review', { ids: ['cccccccc'] })), says('missing', /program is missing/)); await L.close()
})

test('a review that is cancelled keeps the finished hands and nothing of the others', async () => {
  const hands = ['a', 'b', 'c'].map((x) => HAND({ id: x.repeat(8) })), go = new AbortController(); let n = 0
  const S = new Told(async (q) => { if (++n > 13) await new Promise((r) => go.signal.addEventListener('abort', r)); return invented(q, { value: TASTE }) }), L = library(S, { hands }), { job } = await L.call('POST /api/library/review', { ids: hands.map((h) => h.id) })
  await soon(() => n > 13 && S.open > 0); const state = await L.call('GET /api/library/calculation', { id: job }); assert.equal(state.job.state, 'running'); assert.match(state.job.text, /^Reviewing hand 2 of 3/); assert.ok(state.job.progress > 0.3 && state.job.progress < 0.67)
  L.jobs.cancel(job); await L.jobs.idle(); assert.equal(S.open, 0, 'no question goes on'); const asked = S.asked.length; await new Promise((r) => setTimeout(r, 30)); assert.equal(S.asked.length, asked); assert.equal(L.changed.length, 1); assert.ok(L.hand('aaaaaaaa').review); assert.equal(L.hand('bbbbbbbb').review, null)
  await assert.rejects(L.call('GET /api/library/calculation', { id: job }), says('cancelled', /was cancelled/)); await L.close()
})

test('a comparison and a chart of 5.39 can be cancelled', async () => {
  for (const [name, body] of [['compare', { spot: s }], ['chart', { position: 'CO', version: '5.39' }]]) {
    const S = new Told((q) => S.asked.length > 1 ? new Promise(() => {}) : invented(q)), L = library(S), { job } = await L.call(at(name), body); await soon(() => S.asked.length > 1); L.jobs.cancel(job); await L.jobs.idle(); assert.equal(S.open, 0); await assert.rejects(L.call('GET /api/library/calculation', { id: job }), says('cancelled', /cancelled/)); assert.equal(L.log.length, 0, L.log[0]); await L.close()
  }
})

test('the emergency stop ends what the page waits for, and what the solver withdraws is told as such', async () => {
  const S = new Told(() => new Promise(() => {})), L = library(S, { hands: [HAND()] }), waiting = [L.call('POST /api/library/answer', { spot: s }), L.call('POST /api/library/node', { spot: s }), L.call('GET /api/library/chart', { position: 'CO' })].map((x) => assert.rejects(x, says('aborted', /was stopped/)))
  await soon(() => S.open === 3); L.study.halt(); await Promise.all(waiting); assert.equal(S.open, 0); await L.close()
  const gone = library(new Told(() => { throw refused('aborted', 'The question was withdrawn') }), { hands: [HAND()] }); for (const [name, body] of [['review', { ids: ['aaaaaaaa'] }], ['compare', { spot: s }]]) await assert.rejects(async () => gone.finished(await gone.call('POST /api/library/' + name, body)), says('aborted', /^The calculation was stopped\.$/), name); assert.equal(gone.hand('aaaaaaaa').review, null); await gone.close()
  let n = 0; const half = library(new Told((q) => { if (++n > 8) throw refused('aborted', 'The question was withdrawn'); return invented(q, { value: TASTE }) }), { hands: [HAND(), HAND({ id: 'bbbbbbbb' })] })
  await assert.rejects(async () => half.finished(await half.call('POST /api/library/review', { ids: ['aaaaaaaa', 'bbbbbbbb'] })), says('aborted', /^The calculation was stopped\. 1 of 2 hands were finished, and their reviews are saved\.$/)); assert.ok(half.hand('aaaaaaaa').review); assert.equal(half.hand('bbbbbbbb').review, null); await half.close()
})

// ------------------------------------------------------------------ what is kept

test('calculations are kept with question, answer, version, build and time, and open again without the solver', async () => {
  const S = told(), L = library(S, { hands: [HAND()] }), a = await L.call('POST /api/library/answer', { id: 'aaaaaaaa', step: 9 }), c = await L.finished(await L.call('POST /api/library/compare', { id: 'aaaaaaaa', step: 9 })), n = await L.call('POST /api/library/node', { spot: s }), asked = S.asked.length
  const kept = []; for (const [x, title] of [[a, 'River call'], [c, undefined], [n, '  ']]) kept.push((await L.call('POST /api/library/calculation/keep', { id: x.id, title, note: 'look again' })).id); assert.deepEqual(kept, [a.id, c.id, n.id])
  const { calculations } = await L.call('GET /api/library/calculations'); assert.deepEqual(calculations.map((x) => [x.what, x.title]), [['node', 'Strategy for all hands'], ['compare', 'Solver versions side by side'], ['answer', 'River call']]); assert.deepEqual(calculations[1].versions, ['5.39', '5.40', '5.41']); assert.equal(calculations[2].hand, 'aaaaaaaa'); assert.equal(calculations[2].build, 'told'); assert.ok(calculations.every((x) => Math.abs(Date.now() - x.at) < 60000 && x.note === 'look again' && x.strategy === undefined && x.answers === undefined))
  assert.ok(L.stores[0].list().every((x) => x.words && !['strategy', 'answers', 'spot', 'here', 'rows'].some((k) => k in x)), 'only what the list shows stays in memory')
  const again = await L.call('GET /api/library/calculation', { id: a.id }); assert.equal(again.kept, true); assert.equal(again.title, 'River call'); assert.deepEqual(again.answers, a.answers); assert.deepEqual(again.spot, a.spot); assert.equal((await L.call('GET /api/library/calculation', { id: n.id })).strategy.hands, 169); assert.equal(S.asked.length, asked)
  assert.deepEqual(await L.call('POST /api/library/calculation/keep', { id: a.id, title: 'New name' }), { id: a.id }); assert.equal((await L.call('GET /api/library/calculations')).calculations.length, 3); assert.equal((await L.call('GET /api/library/calculation', { id: a.id })).note, 'look again'); assert.deepEqual(await L.call('POST /api/library/calculation/delete', { id: c.id }), { deleted: 1 }); assert.deepEqual(await L.call('POST /api/library/calculation/delete', { id: c.id }), { deleted: 0 }); assert.equal(L.study.view().calculations, 2)
  const long = 'The others: BTN: ' + 'AA:0.5, '.repeat(499) + 'KK. It is worth more.', name = 'x'.repeat(120); await L.call('POST /api/library/calculation/keep', { id: a.id, title: name, note: long }); assert.deepEqual((({ title, note }) => [title, note])(await L.call('GET /api/library/calculation', { id: a.id })), [name, long], 'nothing is cut off')
  const review = await L.call('POST /api/library/review', { ids: ['aaaaaaaa'] }); await L.finished(review); await assert.rejects(L.call('POST /api/library/calculation/keep', { id: review.job }), says('kept-already', /kept with its hand/)); for (const name of ['calculation/keep', 'calculation/delete']) await assert.rejects(L.call('POST /api/library/' + name, {}), says('bad-request', /Reload/))
  await assert.rejects(L.call('GET /api/library/calculation', { id: 'nothing' }), says('no-calculation', /not there any more/)); await assert.rejects(L.call('POST /api/library/calculation/keep', { id: 'nothing' }), says('no-calculation', /calculate it again/)); await L.close()
})

test('a calculation of an earlier build of the solver says so when it is opened again', async () => {
  const S = told(), L = library(S, { hands: [HAND()] }), keep = async (x) => { await L.call('POST /api/library/calculation/keep', { id: x.id }); return x.id }, said = async (id) => (await L.call('GET /api/library/calculation', { id })).changed, words = 'An earlier build of solver 5.41 has calculated this. The one in this program can come to other numbers.'
  const answer = await keep(await L.call('POST /api/library/answer', { id: 'aaaaaaaa', step: 9 })), three = await keep(await L.finished(await L.call('POST /api/library/compare', { id: 'aaaaaaaa', step: 9 }))), old = await keep(await L.call('POST /api/library/node', { spot: s, version: '5.40' }))
  for (const id of [answer, three, old]) assert.equal(await said(id), undefined); S.build = 'newer'; assert.deepEqual([await said(answer), await said(three), await said(old)], [words, words, undefined], '5.40 has not changed')
  L.ctx.parts.hands.change('aaaaaaaa', { rules: { rakePercent: 5, rakeCapBB: 1 } }); assert.match(await said(answer), /^An earlier build .* other numbers\. This calculation counted another rake than the hand has now\. /); S.build = null; assert.match(await said(answer), /^This calculation counted another rake/); await L.close()
})

test('only the newest results wait to be kept, and a full library says so', async () => {
  const L = library(told(), { most: 1 }), list = []; for (let i = 0; i < 42; i++) list.push((await L.call('POST /api/library/answer', { spot: { ...s, stacks: [10000, 5000 + i] } })).id); assert.equal(new Set(list).size, 42); await assert.rejects(L.call('GET /api/library/calculation', { id: list[1] }), says('no-calculation', /./)); await L.call('GET /api/library/calculation', { id: list[2] })
  await L.call('POST /api/library/calculation/keep', { id: list[2] }); await assert.rejects(L.call('POST /api/library/calculation/keep', { id: list[41] }), says('library-full', /full/)); assert.equal(L.study.view().calculations, 1); await L.close()
})

// ------------------------------------------------------------------ the real program

test('reviews of every kind of game with the real solver', { ...needs, timeout: 900000 }, async () => {
  const S = new Real(), hands = games('5.40', 2, 9).map((x, i) => ({ ...x.hand, id: String(i).padStart(8, '0') })), L = library(S, { hands }); let judged = 0, unclear = 0
  const r = await L.finished(await L.call('POST /api/library/review', { ids: hands.map((h) => h.id), seat: 'all' })); assert.ok(r.hands.length > hands.length * 0.7, JSON.stringify(r.skipped).slice(0, 300))
  for (const { id } of r.hands) { const { review } = L.hand(id); judged += review.judged; unclear += review.unclear; for (const d of review.decisions) if (d.word) { assert.ok(d.loss >= 0 && d.score >= 0 && d.score <= 100 && d.choices.some((c) => c.chosen) && d.choices.some((c) => c.best)); for (const x of d.assumed) assert.equal(x.percent, x.cells.length === 169 && Math.round(x.percent * 10) / 10) } }
  assert.ok(judged > 60 && unclear < judged * 0.05, judged + ' ' + unclear); const one = r.hands.at(-1).id, first = L.hand(one).review; await L.finished(await L.call('POST /api/library/review', { ids: [one], seat: 'all' })); const plain = (x) => JSON.stringify(x, (k, v) => ['at', 'ms'].includes(k) ? undefined : v); assert.equal(plain(L.hand(one).review), plain(first), 'the same hand gets the same review'); await L.close()
})

test('the versions side by side, all hands and a solved river with the real solver', { ...needs, timeout: 900000 }, async () => {
  const L = library(new Real(), { hands: [HAND(), HAND({ id: 'bbbbbbbb', kind: 'tournament', ante: 100, anteType: 'big', rules: { prizes: [50, 30, 20] } })] })
  for (const id of ['aaaaaaaa', 'bbbbbbbb']) for (const step of [0, 9]) { const r = await L.finished(await L.call('POST /api/library/compare', { id, step })); assert.deepEqual(r.versions, ['5.39', '5.40', '5.41']); assert.equal(r.failed.length, 0); assert.ok(r.rows.every((x) => r.versions.every((v) => x.cells[v] && x.cells[v].evBB !== null)), JSON.stringify(r.rows)); assert.ok(r.says.length >= 1); assert.ok(r.rows.some((x) => x.chosen)) }
  const river = await L.call('POST /api/library/node', { id: 'aaaaaaaa', step: 9, solved: true, values: true }); assert.equal(river.strategy.method, 'solved'); assert.ok(river.strategy.gap < 0.02); assert.equal(river.strategy.values.length, river.strategy.choices.length); const early = await L.call('POST /api/library/node', { spot: { stacks: [1500, 1500] }, values: true }); assert.ok(early.strategy.noise[1].some((x) => x > 0)); assert.equal(early.strategy.unlearned, 0); await L.close()
})
