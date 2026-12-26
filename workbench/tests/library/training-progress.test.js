'use strict'
// Progress: the numbers against a second way of counting them, whose decisions count and whose not, when something is called weak, and whether the proposed scenarios lead to questions of that kind.
const test = require('node:test'), assert = require('node:assert/strict')
const { player, trainer, moveOf, broken, through } = require('./training-helpers.js'), { games, story, Luck } = require('./study-helpers.js')
const S = require('../../app/service/library/scenarios.js'), P = require('../../app/service/library/progress.js'), judging = require('../../app/service/library/judge.js'), spot = require('../../app/service/library/spot.js')

const DAY = 86400000, WORDS = judging.WORDS, near = (a, b, what) => assert.ok(a === b || Math.abs(a - b) <= 0.051, what + ': ' + a + ' ' + b)
const refuses = (work, pattern) => assert.rejects(work, (e) => { assert.equal(e.name, 'UserError', e.stack); assert.match(e.message, pattern); return true })
/** A judged decision with these numbers for the review of a hand. */
const judged = (step, seat, word, score, lossBB) => ({ step, seat, word, score, lossBB })
/** Some judgement that fits together, by chance. */
const some = (l) => { const w = l.below(5); return { word: WORDS[w], score: w ? 100 - 20 * w - l.below(100) / 10 : 100, lossBB: w ? l.below(300) / 100 : l.below(3) / 50 } }
/** The numbers of a list, counted slowly. What a good decision seems to lose is chance, so it is not counted. */
function counted(list) {
  const n = list.length, out = { decisions: n, score: null, loss: null, count: {}, share: {} }; for (const w of WORDS) { out.count[w] = list.filter((d) => d.word === w).length; out.share[w] = n ? 100 * out.count[w] / n : 0 }
  if (n) { out.score = list.map((d) => d.score).reduce((a, b) => a + b) / n; out.loss = 100 * list.map((d) => d.word === 'best' ? 0 : d.lossBB).reduce((a, b) => a + b) / n } return out
}
const equal = (is, want, what) => { assert.equal(is.decisions, want.decisions, what); assert.deepEqual(is.count, want.count, what); near(is.score, want.score, what); near(is.loss, want.loss, what); for (const w of WORDS) near(is.share[w], want.share[w], what) }

test('the decisions of a reviewed hand have the names that the training gives them', () => {
  let n = 0; const met = new Set()
  for (const { hand } of games('5.40', 40, 6)) for (const { seat } of hand.players) {
    const l = new Luck(++n), h = { ...hand, hero: seat, review: { seat: 'all', decisions: hand.actions.map((a, step) => ({ step, seat: a.seat, ...(l.below(6) ? some(l) : { word: null, score: null, lossBB: null }) })) } }, own = P.ofHand(h), steps = h.review.decisions.filter((d) => d.seat === seat && d.word)
    assert.equal(own.length, steps.length); for (const [i, d] of own.entries()) { const f = S.factsOf(spot.play(spot.fromHand(h, steps[i].step))); assert.deepEqual([d.street, d.position, d.pot, d.stack, d.kind, d.at], [f.street, f.position, f.pot, f.stack, f.kind, h.playedAt]); assert.deepEqual([d.word, d.score, d.lossBB], [steps[i].word, steps[i].score, steps[i].lossBB]); met.add(d.street + d.pot) }
  }
  // with two equal blinds the flop can come although nobody has called or raised
  const even = story({ sb: 100, hero: 1, cards: { 1: 'AhKd' }, play: 'f k k k' }); assert.deepEqual(P.ofHand({ ...even, review: { decisions: [{ step: 3, seat: 1, ...some(new Luck(1)) }] } }).map((d) => [d.street, d.pot]), [['flop', S.factsOf(spot.play(spot.fromHand(even, 3))).pot]])
  assert.ok(met.size > 14, String(met.size)); for (const x of [{ hero: null }, { review: null }, { review: {} }, { review: { decisions: [] } }]) assert.deepEqual(P.ofHand({ ...games('5.40', 1, 1)[0].hand, ...x }), [])
})

test('score, loss and shares: all, by day and by part, from trainings and reviewed hands of the user only', async () => {
  const T = trainer(player()), l = new Luck(9), all = [], get = (o = {}) => T.call('GET progress', o), today = new Date(); today.setHours(12, 0, 0, 0)
  const nothing = await get(); assert.deepEqual([nothing.total.decisions, nothing.total.score, nothing.total.loss, nothing.byDay, nothing.weak, nothing.from, nothing.older], [0, null, null, [], [], { training: 0, hands: 0 }, { training: 0, hands: 0 }]); assert.match(nothing.text, /^There are no judged decisions\. .* at least 60 are needed: 60 are missing\.$/); assert.ok(nothing.parts.every((p) => !p.values.length && p.name))
  // answers of trainings, moved to earlier days; skipped questions do not count
  for (const [k, id] of ['ready-turn', 'ready-final-table', 'ready-blind-defence'].entries()) {
    const { replies, id: training } = await through(T, await T.start(id, 12, k + 1), (q, n) => n % 4 ? moveOf(q, l.next()) : null), store = T.stores.find((s) => s.has(training + '-1'))
    for (const { answer: a } of replies) { const at = today.getTime() - DAY * l.below(5); store.change(training + '-' + a.question, { at }); if (a.taken) { const f = S.factsOf(spot.play(a.spot)); all.push({ at, source: 'training', word: a.judgement.word, score: a.judgement.score, lossBB: a.judgement.lossBB, ...f }) } }
  }
  // hands of all origins: only those that the user has played or brought in, and only the user's own decisions
  for (const [i, { hand }] of games('5.40', 15, 3).entries()) {
    const origin = ['you', 'import', 'simulator', 'platform', 'training'][i % 5], hero = i % 7 ? hand.players[i % hand.players.length].seat : null, reviewed = i % 3 > 0, playedAt = today.getTime() - DAY * (i % 9)
    const review = reviewed ? { seat: 'all', decisions: hand.actions.map((a, step) => ({ step, seat: a.seat, ...some(l) })) } : null, h = { ...hand, id: undefined, kind: hand.kind, origin, hero, playedAt, review }, { hands } = T.ctx.parts, id = hands.put({ ...h, rules: { ...h.rules, rakePercent: 0 } }); hands.change(id, { review })
    if (['you', 'import'].includes(origin) && hero !== null && reviewed) for (const d of review.decisions) if (d.seat === hero) { const f = S.factsOf(spot.play(spot.fromHand(hand, d.step))); all.push({ at: playedAt, source: 'hands', nr: i, word: d.word, score: d.score, lossBB: d.lossBB, ...f }) }
  }
  const dayName = (at) => { const d = new Date(at); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-') }
  const compare = (r, list, what) => {
    equal(r.total, counted(list), what); assert.deepEqual(r.from, { training: list.filter((d) => d.source === 'training').length, hands: list.filter((d) => d.source === 'hands').length }); const days = [...new Set(list.map((d) => dayName(d.at)))].sort(); assert.deepEqual(r.byDay.map((d) => d.day), days); for (const d of r.byDay) equal(d, counted(list.filter((x) => dayName(x.at) === d.day)), what + ' ' + d.day)
    assert.deepEqual(r.parts.map((p) => p.id), ['street', 'position', 'pot', 'stack', 'kind']); for (const p of r.parts) { assert.deepEqual(p.values.map((v) => v.id).sort(), [...new Set(list.map((d) => d[p.id]))].sort(), p.id); for (const v of p.values) { const own = list.filter((d) => d[p.id] === v.id); equal(v, counted(own), what + ' ' + v.name); assert.equal(v.missing, Math.max(0, 30 - own.length)) } }
  }
  // what is older than the chosen time: answers one by one, hands as hands, of the chosen kind of game
  const older = async (o) => { const r = await get(o), list = all.filter((d) => (!o.kind || d.kind === o.kind) && d.at <= today.getTime() - DAY * (o.days - 0.5)); assert.deepEqual(r.older, { training: list.filter((d) => d.source === 'training').length, hands: new Set(list.filter((d) => d.source === 'hands').map((d) => d.nr)).size }, JSON.stringify(o)); return r.older.training * r.older.hands }
  assert.ok(await older({ days: 1 }) > 0 && await older({ days: 3 }) > 0); for (const o of [{ days: 2, kind: 'cash' }, { days: 2, kind: 'tournament' }, { days: 30 }]) await older(o)
  assert.ok(all.filter((d) => d.source === 'hands').length > 40 && all.filter((d) => d.source === 'training').length === 27); compare(await get(), all, 'all'); compare(await get({ kind: 'cash' }), all.filter((d) => d.kind === 'cash'), 'cash'); compare(await get({ kind: 'tournament' }), all.filter((d) => d.kind === 'tournament'), 'tournament')
  for (const days of [1, 2, 7]) compare(await get({ days }), all.filter((d) => d.at > today.getTime() - DAY * (days - 0.5)), days + ' days')
  for (const x of [{ days: 0 }, { days: -1 }, { days: 'x' }, { days: 1.5 }, { kind: 'x' }]) await refuses(get(x), /did not understand/); await T.close()
})

test('an old hand that was reviewed today counts on the day it was played, and the reply says that there is something older', async () => {
  const T = trainer(player()), { hands } = T.ctx.parts, { hand } = games('5.40', 1, 4)[3], step = hand.actions.findIndex((a) => a.seat === 1), get = (o = {}) => T.call('GET progress', o); let reads = 0; T.ctx.parts.hands = { ...hands, get: (x) => { reads++; return hands.get(x) } }
  const id = hands.put({ ...hand, id: undefined, origin: 'import', hero: 1, playedAt: new Date(2024, 2, 5, 20).getTime(), rules: { ...hand.rules, rakePercent: 0 } }); assert.deepEqual((await get({ days: 30 })).older, { training: 0, hands: 0 }, 'without a review it is not missing')
  hands.change(id, { review: { decisions: [judged(step, 1, 'mistake', 40, 2)] } }); const month = await get({ days: 30 }), all = await get(); assert.deepEqual([month.total.decisions, month.older, month.byDay], [0, { training: 0, hands: 1 }, []]); assert.match(month.text, /^There are no judged decisions in this time\. To see where you are weaker, /)
  assert.deepEqual([all.total.decisions, all.older, all.byDay.map((d) => d.day)], [1, { training: 0, hands: 0 }, ['2024-03-05']]); assert.match(all.text, /^There is 1 judged decision\. /); assert.equal(reads, 1, 'what is only counted is not read'); await T.close()
})

test('a hand is read once, and again after it was reviewed again', async () => {
  const T = trainer(player()), { hands } = T.ctx.parts, { hand } = games('5.40', 1, 4)[3], step = hand.actions.findIndex((a) => a.seat === 1), id = hands.put({ ...hand, id: undefined, origin: 'you', hero: 1, rules: { ...hand.rules, rakePercent: 0 } }); let reads = 0; const { get } = hands; T.ctx.parts.hands = { ...hands, list: hands.list, get: (x) => { reads++; return get(x) } }
  const look = async () => (await T.call('GET progress')).total; assert.equal((await look()).decisions, 0); assert.equal(reads, 0, 'without a review there is nothing to read')
  hands.change(id, { review: { decisions: [judged(step, 1, 'mistake', 40, 2)] } }); assert.deepEqual([(await look()).score, (await look()).loss, reads], [40, 200, 1]); hands.change(id, { review: { decisions: [judged(step, 1, 'best', 100, 0)] } }); assert.deepEqual([(await look()).score, (await look()).loss, reads], [100, 0, 2]); await T.close()
})

/** Judged decisions by chance; bad(d) says how many points are lost besides. */
function decisions(n, l, bad = () => 0) {
  const often = (list) => list[Math.min(list.length - 1, Math.floor(l.next() ** 1.7 * list.length))]
  return Array.from({ length: n }, (_, i) => { const d = { at: Date.now() - i * 1000, street: often(['preflop', 'flop', 'turn', 'river']), position: often(['BTN', 'CO', 'SB', 'BB', 'HJ', 'UTG']), pot: often(['raised', 'unopened', '3bet', 'limped']), stack: often(['80-150', '40-80', '20-40', '10-20', '0-10']), kind: l.next() < 0.7 ? 'cash' : 'tournament' }, x = l.next()
    d.score = Math.max(0, (x < 0.55 ? 100 : x < 0.75 ? 80 + 20 * l.next() : x < 0.9 ? 40 + 40 * l.next() : 40 * l.next()) - 2 * l.next() * bad(d)); d.lossBB = (100 - d.score) / 30; d.word = WORDS[Math.min(4, Math.ceil((100 - d.score) / 25))]; return d })
}

/** The same as P.weakest(), counted slowly. */
function weakSlowly(list) {
  const of = (l) => { const n = l.length, mean = l.reduce((a, d) => a + d.score, 0) / n; return { n, mean, chance: l.reduce((a, d) => a + (d.score - mean) ** 2, 0) / (n - 1) / n } }
  return P.PARTS.flatMap(([part, , values]) => values.map(([id]) => ({ id, own: of(list.filter((d) => d[part] === id)), rest: of(list.filter((d) => d[part] !== id)) }))).filter(({ own, rest }) => own.n >= 30 && rest.n >= 30 && rest.mean - own.mean > 3 * Math.sqrt(own.chance + rest.chance)).sort((a, b) => (b.rest.mean - b.own.mean) - (a.rest.mean - a.own.mean)).slice(0, 3).map(({ id, own }) => [id, own.n])
}

test('a part is called weak only when chance hardly explains it', () => {
  const l = new Luck(12); let some = 0; for (let i = 0; i < 100; i++) { const list = decisions(400, l, (d) => d.street === 'river' ? 14 : 0), found = P.weakest(list).map((x) => [x.id, x.decisions]); assert.deepEqual(found, weakSlowly(list)); some += found.length > 0 } assert.ok(some > 20 && some < 95, 'found in ' + some + ' of 100')
  let alarms = 0, found = 0, others = 0
  for (let i = 0; i < 300; i++) alarms += P.weakest(decisions(500, l)).length > 0; assert.ok(alarms <= 12, alarms + ' of 300 without any difference')
  for (let i = 0; i < 100; i++) { const w = P.weakest(decisions(500, l, (d) => d.position === 'BB' ? 25 : 0)); found += w[0]?.id === 'BB'; others += w.some((x) => x.id !== 'BB'); assert.ok(w.length <= 3) } assert.ok(found > 90 && others < 10, found + ' ' + others)
  const two = P.weakest(decisions(3000, l, (d) => d.street === 'river' ? 40 : d.position === 'BB' ? 20 : 0)); assert.deepEqual(two.slice(0, 2).map((x) => x.id), ['river', 'BB'], 'the weakest first')
  const few = decisions(300, l, (d) => d.street === 'river' ? 60 : 0), river = few.filter((d) => d.street === 'river'); assert.equal(P.weakest(few).some((x) => x.id === 'river'), true); assert.equal(P.weakest([...few.filter((d) => d.street !== 'river'), ...river.slice(0, P.ENOUGH - 1)]).some((x) => x.id === 'river'), false, 'too few decisions to say something')
  // everybody plays every hand of one kind only: there is nothing to compare with
  assert.deepEqual(P.weakest(few.map((d) => ({ ...d, street: 'river', position: 'BB', pot: 'raised', stack: '0-10', kind: 'cash' }))), []); const same = few.map((d) => ({ ...d, score: 70 })); assert.deepEqual(P.weakest(same), [])
})

test('the weakest parts: how many decisions are missing, then a sentence and a scenario that leads to such questions', async () => {
  const T = trainer(player()), l = new Luck(3), { id } = (await through(T, await T.start('ready-turn', 1, 1), (q) => moveOf(q, 0))), store = T.stores.find((s) => s.has(id + '-1')), one = store.get(id + '-1'), put = (list, from) => list.forEach((d, i) => store.put({ ...one, id: id + '-' + (from + i), question: from + i, at: d.at, facts: { kind: d.kind, position: d.position, street: d.street, pot: d.pot, stack: d.stack }, judgement: { ...one.judgement, word: d.word, score: d.score, lossBB: d.lossBB } }))
  const first = await T.call('GET progress'); assert.equal(first.text, 'There is 1 judged decision. To see where you are weaker, at least 60 are needed: 59 are missing.'); assert.equal(first.enough, 30)
  put(decisions(58, l, (d) => d.street === 'river' ? 80 : 0), 2); const more = await T.call('GET progress'); assert.match(more.text, /^There are 59 judged decisions\. .*: 1 is missing\.$/); assert.deepEqual(more.weak, [])
  // most decisions on the river come from tournaments with short stacks, all others from a cash game with deep ones: so does the proposal
  put(decisions(341, l, (d) => d.street === 'river' ? 60 : 0).map((d, i) => ({ ...d, ...(d.street === 'river' && i % 3 ? { kind: 'tournament', stack: '10-20' } : { kind: 'cash', stack: '80-150' }) })), 60); const { weak, text, total } = await T.call('GET progress'); assert.equal(total.decisions, 400); assert.equal(text, 'What stands under "What to practise next" went worse than your other decisions, by more than chance usually explains.')
  const [w] = weak; assert.deepEqual([w.part, w.id, w.name], ['street', 'river', 'River']); assert.ok(w.score < w.rest && w.decisions >= 30); assert.match(w.text, /^River: your score is \d+ of 100 here, and \d+ in all other decisions\.$/); assert.deepEqual(w.scenario.street, ['river']); assert.equal(w.scenario.name, 'To practise: River'); assert.deepEqual([w.scenario.kind, w.scenario.situation.depthBB], ['tournament', [10, 20]])
  const { views } = await through(T, await T.start(w.scenario, 3, 1)); for (const { question } of views) assert.equal(broken(w.scenario, question), null); assert.equal((await T.call('POST scenario/save', { scenario: w.scenario })).scenario.name, w.scenario.name)
  const good = trainer(player()); assert.equal((await good.call('GET progress')).weak.length, 0); await good.close(); await T.close()
})

test('for every part there is a scenario, in both kinds of game, and the solver finds questions for it', async () => {
  const T = trainer(player({ deal: { most: 200 } })); let n = 0
  for (const kind of ['cash', 'tournament']) for (const [part, , values] of P.PARTS) for (const [id, name] of values) {
    if (part === 'kind' && id !== kind) continue
    const x = P.proposal({ part, id, name }, [{ kind, stack: '20-40' }, { kind, stack: '20-40' }, { kind, stack: '0-10' }]), { question: q } = await T.start(x, 1, 4); assert.equal(broken(x, q), null, part + ' ' + id); assert.equal(x.kind, kind); assert.deepEqual([x.situation.rakePercent, x.situation.anteType], kind === 'cash' ? [5, 'none'] : [0, 'big'], 'the usual rules of this kind of game'); n++
    const f = S.factsOf(spot.play({ ...(await T.skip((await T.call('GET training')).sessions[0].id, 1)).answer.spot })); assert.equal(f[part], id, part + ' ' + id); if (part !== 'stack') assert.equal(['20-40', '40-80'].includes(f.stack), true, f.stack); assert.equal(f.kind, kind)
  }
  assert.ok(n > 45, String(n)); await T.close()
})
