'use strict'
// Trainings with a solver that makes situations and values by chance: what a question shows and what not, whether it keeps the promises of its scenario, that none comes twice, that the same seed gives the same ones,
// and everything that can happen between the first question and the last answer. The real program is in training-real.test.js.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path')
const { player, trainer, moveOf, broken, elsewhere, secret, through, dealt, worth, seen } = require('./training-helpers.js'), { read, Luck, refused, library, story } = require('./study-helpers.js')
const S = require('../../app/service/library/scenarios.js'), training = require('../../app/service/library/training.js'), judging = require('../../app/service/library/judge.js'), spot = require('../../app/service/library/spot.js'), { inBlinds } = require('../../app/service/decision.js')

const refuses = (work, code, pattern) => assert.rejects(work, (e) => { assert.equal(e.name, 'UserError', e.stack); assert.equal(e.code, code, e.message); assert.match(e.message, pattern); assert.match(e.message, /^[A-Z"].*\.$/); return true })
const sleep = (ms) => new Promise((go) => setTimeout(go, ms)), never = () => new Promise(() => {}), copy = (x) => JSON.parse(JSON.stringify(x)), hex = (c) => '23456789TJQKA'[c >> 2] + 'cdhs'[c & 3]
/** Moves by chance, always the same for the same seed. */
const chance = (seed) => { const l = new Luck(seed); return (q) => moveOf(q, l.next()) }
const bare = ({ question }) => { const { here, styles } = question; return JSON.stringify([here, styles]) }
/** Waits until no question is made any more. Returns how many questions the solver was asked so far. */
const quiet = (T, solver) => T.training.idle().then(() => solver.asked.length)
const asking = (solver, mode) => solver.asked.filter((q) => q.args[0] === mode)

test('a training from the first question to the last one: the judgement, everybody\'s cards, the score', async () => {
  const solver = player(), T = trainer(solver), move = chance(3), first = await T.start('ready-turn', 6, 11), before = Date.now()
  assert.deepEqual([first.state, first.text, first.question.question, first.session.questions, first.session.answered, first.session.score, first.session.ended, first.session.name, first.scenario.id], ['question', null, 1, 6, 0, null, null, 'Going on after the flop', 'ready-turn'])
  const { views, replies, end, id } = await through(T, first, move), scores = []; assert.equal(views.length, 6)
  for (const [i, { session, answer: a }] of replies.entries()) {
    const { question } = views[i], j = a.judgement, p = spot.play(a.spot); assert.equal(question.question, i + 1); assert.deepEqual([a.question, a.here, a.styles], [i + 1, question.here, question.styles], 'the answered question is the one that was shown')
    // the same decision, judged without the training
    const alone = copy(await T.study.weigh(a.spot, a.taken, { hands: false })); assert.deepEqual({ ...j, ms: 0 }, { ...alone, ms: 0 }); scores.push(j.score)
    assert.equal(j.choices.filter((x) => x.chosen).length, 1); assert.ok(j.choices.every((x) => Number.isFinite(x.ev))); assert.ok(judging.WORDS.includes(j.word)); assert.ok(a.ms >= 0 && a.at >= before - 5 && a.at <= Date.now())
    assert.deepEqual(a.cards.map((x) => x.seat), [0, 1, 2, 3, 4, 5]); assert.deepEqual(a.cards.find((x) => x.seat === 0).cards, a.here.cards); assert.equal(new Set([...a.board, ...a.cards.flatMap((x) => x.cards)]).size, 17); assert.deepEqual(a.board.slice(0, 4), a.here.board); assert.equal(a.spot.board, a.here.board.map(hex).join(''), 'the situation holds only what was known'); assert.deepEqual(a.cards.filter((x) => !x.folded).map((x) => x.seat), p.live)
    assert.equal(session.answered, i + 1); assert.equal(session.score, Math.round(10 * scores.reduce((x, y) => x + y) / scores.length) / 10); assert.equal(Object.values(session.count).reduce((x, y) => x + y), i + 1); assert.equal(!!session.ended, i === 5, 'it ends by itself after the last question')
    assert.deepEqual(await T.look(id, i + 1), { session: (await T.look(id)).session, answer: a }, 'it can be looked at again')
  }
  assert.deepEqual([end.state, end.text, end.question, end.seed], ['over', null, null, 11]); assert.deepEqual(end.answers.map((x) => [x.question, x.type, x.word, x.position, x.street, x.bb]), replies.map(({ answer: a }) => [a.question, a.taken.type, a.judgement.word, a.here.position, 'turn', 100]))
  assert.equal(end.session.loss, Math.round(100 * replies.reduce((x, { answer }) => x + answer.judgement.lossBB, 0)) / 100); assert.deepEqual((await T.call('GET training')).sessions, [end.session])
  await refuses(T.answer(id, 7, { type: 'check', amount: 0 }), 'ended', /training is over/); await T.close()
})

test('before the answer nothing leaves the service that the player at the table would not see', async () => {
  const SEED = 987654321; let n = 0
  for (const [i, id] of ['ready-flop-bet', 'ready-wild-player', 'ready-final-table', 'ready-multiway'].entries()) {
    // two solvers that differ in everything hidden: the cards of the others, the cards that are still to come, and what each choice is worth
    const other = player({ value: (c, p) => worth({ ...c, amount: c.amount + 1 }, p) }), T = [trainer(player()), trainer(Object.assign(other, { reply: ((reply) => async (q) => elsewhere(await reply(q)))(other.reply) }))]
    const runs = []; for (const t of T) runs.push(await through(t, await t.start(id, 12, SEED + i)))      // every question is skipped: a score would tell the two apart
    const plain = (v) => JSON.stringify(v, (k, x) => ['at', 'id'].includes(k) ? 0 : x); assert.equal(runs[0].views.length, 12); assert.deepEqual(runs[0].views.map(plain), runs[1].views.map(plain)); n += 12
    assert.notDeepEqual(runs[0].replies.map((r) => r.answer.cards), runs[1].replies.map((r) => r.answer.cards)); assert.notDeepEqual(runs[0].replies.map((r) => r.answer.judgement.choices.map((x) => x.ev)), runs[1].replies.map((r) => r.answer.judgement.choices.map((x) => x.ev)))
    for (const [k, v] of runs[0].views.entries()) assert.equal(secret(v, SEED + i), null, 'question ' + (k + 1))
    for (const t of T) await t.close()
  }
  assert.equal(n, 48)
})

test('questions keep what their scenario promises: every ready-made one, and every filter alone', async () => {
  const solver = player({ deal: { most: 200 } }), T = trainer(solver), wanted = S.READY.map((x) => [x.id, x, 8]), skipped = []; let n = 0
  for (const [name, , values] of S.FILTERS) for (const [value] of values) wanted.push([{ name: name + ' ' + value, situation: { players: value === '5+' ? 6 : 4, depthBB: [15, 60] }, filters: { [name]: value } }, null, 2])
  wanted.push([{ situation: { stacksBB: [10, 25.5, 40] }, position: 'SB', street: ['flop', 'turn'], filters: { pot: ['raised', '3bet'], facing: 'nothing' }, styles: { BB: 'tight', BTN: 'wild' } }, null, 6], [{ situation: { players: 5, straddle: 200 }, styles: { all: 'random' } }, null, 6], [{ situation: { players: 3 }, styles: { BB: 'calls' }, street: 'river' }, null, 6])
  for (const [scenario, ready, questions] of wanted) {
    let v; try { v = await T.start(scenario, questions, 5) } catch (e) { if (e.code !== 'nothing-found') throw e; skipped.push(scenario.name || scenario); continue }
    const { views, end } = await through(T, v), full = ready || S.check(scenario); assert.equal(views.length, questions, (scenario.name || scenario) + ' ' + end.text)
    for (const { question } of views) { assert.equal(broken(full, question), null, scenario.name || scenario); n++ }
  }
  assert.deepEqual(skipped.filter((x) => !['hand four', 'hand full-house', 'hand flush'].includes(x)), [], 'only the rarest hands may be missing'); assert.ok(n > 250, String(n)); await T.close()
})

test('the check of this file notices when a filter is not kept', async () => {
  const T = trainer(player()), v = await T.start({ position: ['CO', 'BTN'], street: 'flop', situation: { players: 6, depthBB: 40 }, filters: { pot: 'raised' }, styles: { BTN: 'wild', SB: 'wild', BB: 'wild' } }, 1, 3), { scenario: x, question: q } = v
  assert.equal(broken(x, q), null); const names = seen(q.here)
  for (const wrong of [{ position: ['SB'] }, { street: ['turn'] }, { situation: { ...x.situation, players: 5 } }, { situation: { ...x.situation, depthBB: [50, 60] } }, { situation: { ...x.situation, stacksBB: [40, 40, 40, 40, 40, 41] } }, { styles: null }, { styles: { all: 'wild' } }, { styles: { one: 'wild' } }, { styles: { ...x.styles, UTG: 'calls' } },
    ...Object.entries(names).map(([name, is]) => ({ filters: { [name]: S.FILTERS.find(([id]) => id === name)[2].map(([y]) => y).filter((y) => !is.includes(y)) } }))]) assert.ok(broken({ ...x, ...wrong }, q), JSON.stringify(wrong))
  await T.close()
})

/** What a learner would call the same question: cards without the names of the suits, position, and what happened. Written in another way than keyOf(). */
function sameness({ here, styles }) {
  const names = new Map(), suit = (s) => { if (!names.has(s)) names.set(s, 'wxyz'[names.size]); return names.get(s) }, shapes = []
  for (const order of [[0, 1], [1, 0]]) for (const flop of here.board.length ? [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]] : [[]]) { names.clear(); shapes.push([...order.map((i) => here.cards[i]), ...flop.map((i) => here.board[i]), ...here.board.slice(3)].map((c) => hex(c)[0] + suit(hex(c)[1])).join('')) }
  return [here.position, shapes.sort()[0], here.history.map((h) => h.type + Math.round(h.amount / here.bb)).join(), styles.map((x) => x.position + x.style).sort().join(), Math.round(Math.log2((here.players[0].stack + here.players[0].total) / here.bb) * 3)].join(' ')
}

test('which questions are the same for somebody who learns', () => {
  const base = { stacks: [10000, 10000, 10000, 10000], dealer: 3, cards: 'AhKh', board: '7h8c2dTs', actions: [['call'], ['fold'], ['raise', 300], ['fold'], ['call'], ['check'], ['raise', 400], ['call']].map(([type, amount = 0]) => ({ type, amount })), hero: null }, key = (x) => training.keyOf(spot.play({ ...base, ...x })), raise = (i, amount) => ({ actions: base.actions.map((a, k) => k === i ? { ...a, amount } : a) }), first = key({})
  for (const [what, x] of [['other suits', { cards: 'AcKc', board: '7c8d2sTh' }], ['other suits', { cards: 'AsKs', board: '7s8h2cTd' }], ['another order', { cards: 'KhAh', board: '2d7h8cTs' }], ['almost the same bet', raise(2, 310)], ['almost the same stacks', { stacks: [10300, 10300, 10300, 10300] }]]) assert.equal(key(x), first, what)
  const others = [['two suits', { cards: 'AhKd' }], ['another card', { cards: 'AhQh' }], ['another flop', { board: '7h9c2dTs' }], ['a flop with two hearts', { board: '7h8h2dTs' }], ['the turn is a card of the flop', { board: 'Ts8c2d7h' }], ['another bet', raise(2, 400)], ['another bet later', raise(6, 700)], ['shorter stacks', { stacks: [5000, 5000, 5000, 5000] }], ['a wild player', { styles: { 1: 'wild' } }], ['a wild player at another seat', { styles: { 2: 'wild' } }], ['a tight player', { styles: { 1: 'tight' } }]].map(([what, x]) => [what, key(x)])
  const early = { board: '', actions: [] }; assert.equal(key({ dealer: 2 }), first, 'the seat does not matter, only the position'); others.push(['before the flop', key(early)], ['another position', key({ ...early, stacks: [10000, 10000, 10000], dealer: 0 })]); assert.equal(new Set([first, ...others.map(([, k]) => k)]).size, others.length + 1, JSON.stringify(others))
})

test('no question comes twice, and a training ends with a sentence when nothing new is left', async () => {
  const T = trainer(player({ deal: { most: 200 } })), long = await through(T, await T.start('ready-short-stack', 200, 21)); assert.equal(long.views.length, 200)
  const names = long.views.map((v) => sameness(v.question)); assert.equal(new Set(names).size, 200); assert.equal(new Set(long.views.map((v) => v.question.here.cards.join())).size > 100, true)
  // two players, one raise possible, only pairs of one group: there are few different questions
  const few = { situation: { players: 2, depthBB: 2 }, position: 'BTN/SB', filters: { pot: 'unopened', cards: 'big-pair' } }, all = await through(T, await T.start(few, 50, 1)); assert.equal(all.views.length, 5, 'TT, JJ, QQ, KK and AA'); assert.deepEqual(all.views.map((v) => hex(v.question.here.cards[0])[0]).sort(), ['A', 'J', 'K', 'Q', 'T'])
  assert.equal(all.end.state, 'over'); assert.match(all.end.text, /^No other situation was found .*new in this training\.$/); assert.equal(all.end.session.why, all.end.text); assert.ok(all.end.session.ended); assert.equal(all.end.session.skipped, 5)
  // the same when the app is started again after every question
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eightmax-training-')), parts = []; let id
  for (let n = 1; n <= 5; n++) { const U = trainer(player({ deal: { most: 200 } }), { dir, keep: n < 5 }), v = id ? await U.look(id) : await U.start(few, 50, 1); id ??= v.session.id; parts.push(sameness(v.question)); await U.call('POST training/skip', { id, question: n }); await U.close() }
  assert.deepEqual(parts, all.views.map((v) => sameness(v.question)))
  // with two big blinds nobody can raise twice. Of a training without a question nothing stays, also when it takes longer than the page waits
  await T.close(); const never = { ...few, filters: { ...few.filters, pot: '3bet' } }, says = /no situation that fits this scenario\. Take out some of the filters\.$/
  for (const wait of [undefined, 20]) {
    const solver = player({ deal: { most: 10 } }), { reply } = solver, U = trainer(solver, { wait: wait ?? 60000 }); if (wait) solver.reply = async (q) => { await new Promise((go) => setTimeout(go, 3 * wait)); return reply(q) }      // the real one is a program of its own and takes its time
    if (!wait) await refuses(U.start(never, 5, 1), 'nothing-found', says); else { const v = await U.start(never, 5, 1); assert.deepEqual([v.state, v.question, v.session.answered], ['searching', null, 0]); assert.match(v.text, /still looking/); await U.training.idle(); await refuses(U.look(v.session.id), 'nothing-found', says) }
    assert.deepEqual(await U.call('GET training'), { sessions: [] }); await U.close()
  }
})

test('the same seed gives the same questions, also when the app was started again in between, and another seed gives others', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eightmax-training-')), A = trainer(player()), whole = await through(A, await A.start('ready-river-bet', 9, 77), chance(1)), shown = whole.views.map(bare)
  const other = await through(A, await A.start('ready-river-bet', 9, 78)), again = await through(A, await A.start('ready-river-bet', 9, 77)); assert.deepEqual(again.views.map(bare), shown, 'whatever was answered'); assert.equal(other.views.some((v) => shown.includes(bare(v))), false); await A.close()
  // three starts of the app: the open question comes again, then the rest; what was answered stays
  const parts = []; let id
  for (const [from, to] of [[1, 3], [4, 5], [6, 9]]) {
    const log = [], T = trainer(player(), { dir, keep: to < 9, log }), move = chance(from); let v = id ? await T.look(id) : await T.start('ready-river-bet', 9, 77); id ??= v.session.id; assert.equal(v.question.question, from); assert.equal(v.session.answered, from - 1); assert.equal(v.answers.length, from - 1); assert.equal(v.seed, undefined)
    for (let n = from; n <= to; n++) { parts.push(bare(v)); await T.answer(id, n, move(v.question)); v = await T.look(id) }
    if (to < 9) assert.equal(bare(v), shown[to], 'this one stays open'); else { assert.equal(v.state, 'over'); assert.equal(v.session.answered, 9); assert.equal(v.answers.length, 9) }
    assert.deepEqual(log, []); await T.close()
  }
  assert.deepEqual(parts, shown)
  const B = trainer(player()), own = [await B.start('ready-river-bet', 1), await B.start('ready-river-bet', 1)]; assert.notEqual(bare(own[0]), bare(own[1]), 'without a seed every training is another one'); await B.close()
})

test('the next questions are ready before they are asked for, and only as many as needed', async () => {
  const solver = player(), T = trainer(solver); let v = await T.start('ready-opening', 5, 4); const { id } = v.session, had = await quiet(T, solver); assert.equal(asking(solver, '--live541').length, training.AHEAD, 'the open question and those after it')
  assert.ok(solver.asked.every((q) => q.lane === 'study'), 'the tables come first'); solver.reply = () => { throw new Error('nothing is needed') }
  await T.look(id); await T.look(id); assert.equal(await quiet(T, solver), had); solver.reply = player().reply
  // each answer makes room for one more; the judgement needs no further question to the solver, because every choice is valued
  for (let n = 1; n <= 5; n++) { await quiet(T, solver); assert.equal(asking(solver, '--live541').length, Math.min(5, n - 1 + training.AHEAD)); solver.most = 0; await T.answer(id, n, { type: 'fold', amount: 0 }).catch((e) => T.answer(id, n, { type: 'check', amount: 0 })); v = await T.look(id); assert.ok(solver.most <= 1) }
  assert.equal(v.state, 'over'); await quiet(T, solver); assert.equal(asking(solver, '--live541').length, 5); await T.close()
})

test('an answer counts once: twice the same, another one, the wrong question, a move that is not possible', async () => {
  const solver = player({ deal: { most: 200 } }), T = trainer(solver), v = await T.start('ready-river-bet', 4, 9), { id } = v.session, { legal } = v.question.here, size = Math.round((legal.minRaiseTo + legal.maxRaiseTo) / 3); assert.ok(legal.canRaise); await quiet(T, solver)
  await refuses(T.answer(id, 1, { type: 'check', amount: 0 }), 'bad-situation', /^This is not possible: .*check/); await refuses(T.answer(id, 1, { type: 'raise', amount: legal.minRaiseTo - 1 }), 'bad-situation', /^This is not possible: \w+ can raise to between/); await refuses(T.answer(id, 1, { type: 'raise', amount: legal.maxRaiseTo + 1 }), 'bad-situation', /^This is not possible: \w+ can raise to between/); await refuses(T.answer(id, 2, { type: 'fold', amount: 0 }), 'not-open', /not the question that is open/)
  assert.equal(bare(await T.look(id)), bare(v), 'the question is still open'); assert.equal((await T.look(id)).session.answered, 0)
  // a size of one's own: the solver is asked for it, once, although the button was pressed three times
  const had = asking(solver, '--live541').length, [a, b, c] = await Promise.all([1, 2, 3].map(() => T.answer(id, 1, { type: 'raise', amount: size }))); assert.deepEqual(b, a); assert.deepEqual(c, a); assert.deepEqual([a.answer.taken, a.answer.judgement.amount, a.session.answered], [{ type: 'raise', amount: size }, size, 1])
  const own = asking(solver, '--live541').filter((q) => read(q).sections.also?.[0]?.includes(size)); assert.equal(own.length, 1); await quiet(T, solver); assert.equal(asking(solver, '--live541').length, had + 2, 'this size, and one more question ahead'); assert.deepEqual(read(own[0]).sections.effort, [[3]])
  assert.deepEqual(await T.answer(id, 1, { type: 'raise', amount: size }), a, 'also later'); await refuses(T.answer(id, 1, { type: 'fold', amount: 0 }), 'answered', /answered this question already/); await refuses(T.skip(id, 1), 'answered', /answered this question already/)
  assert.equal((await T.look(id)).question.question, 2); await T.close()
})

test('a size of one\'s own is judged before the questions ahead are made', async () => {
  const solver = player(), T = trainer(solver), usual = solver.reply, { session: { id } } = await T.start('ready-turn', 6, 9), own = ({ question: { here: { legal } } }) => ({ type: 'raise', amount: Math.round((legal.minRaiseTo + legal.maxRaiseTo) / 3) + 1 }), order = []; let broken = false; await quiet(T, solver)
  solver.reply = async (q) => { const size = q.args[0] === '--live541' && read(q).sections.also?.[0]?.[0]; if (!size) await sleep(300); order.push(size || 'ahead'); if (size && broken) throw refused('late', 'The solver did not answer in time'); return usual(q) }
  await T.answer(id, 1, { type: 'check', amount: 0 }); const move = own(await T.look(id)), begun = performance.now(), a = await T.answer(id, 2, move)
  assert.ok(performance.now() - begun < 250, 'nobody waits for the work on the questions ahead'); assert.deepEqual([order[0], a.answer.judgement.amount], [move.amount, move.amount]); await quiet(T, solver); assert.ok(order.slice(1).length >= 4 && order.slice(1).every((x) => x === 'ahead'), 'and then they are made all the same')
  // when it takes too long the question stays open, and whoever looks at it gets the questions ahead going again
  broken = true; await T.answer(id, 3, { type: 'check', amount: 0 }); const next = await T.look(id), n = order.length; await refuses(T.answer(id, 4, own(next)), 'late', /took too long/); await quiet(T, solver); assert.equal(order.length, n + 1); assert.equal(bare(await T.look(id)), bare(next)); await quiet(T, solver); assert.ok(order.length > n + 1); await T.close()
})

test('a judgement that takes longer than the page waits: the work goes on, and the same answer finds it', async () => {
  const solver = player(), T = trainer(solver, { answer: 60 }), usual = solver.reply, { session: { id }, question: { here: { legal } } } = await T.start('ready-turn', 6, 9), move = { type: 'raise', amount: Math.round((legal.minRaiseTo + legal.maxRaiseTo) / 3) + 1 }, shown = Date.now(); let wait = 250; await quiet(T, solver)
  solver.reply = async (q) => { if (read(q).sections.also?.[0]) await (wait ? sleep(wait) : never()); return usual(q) }; const n = asking(solver, '--live541').length, thought = Date.now() - shown
  await refuses(T.answer(id, 1, move), 'waiting', /still working on this answer/); await refuses(T.answer(id, 1, move), 'waiting', /Press the same button again/); const early = T.answer(id, 1, { type: 'check', amount: 0 }); await refuses(early, 'waiting', /./)
  const patient = async (...x) => { for (;;) try { return await T.answer(...x) } catch (e) { assert.equal(e.code, 'waiting', e.message) } }, a = await patient(id, 1, move); assert.equal(a.answer.judgement.amount, move.amount); assert.ok(a.answer.ms < thought + 200, 'the time to think ends with the answer, not with the judgement: ' + [a.answer.ms, thought]); assert.equal(asking(solver, '--live541').filter((q) => read(q).sections.also?.[0]).length, 1, 'it was calculated once'); assert.ok(asking(solver, '--live541').length >= n + 1)
  await refuses(T.answer(id, 1, { type: 'check', amount: 0 }), 'answered', /already/); assert.equal((await T.look(id)).question.question, 2)
  // the emergency stop ends it also when nobody waits any more
  wait = null; const { question } = await T.look(id), own = { type: 'raise', amount: Math.round((question.here.legal.minRaiseTo + question.here.legal.maxRaiseTo) / 3) + 1 }; await refuses(T.answer(id, 2, own), 'waiting', /./); T.training.halt(); await sleep(20); assert.equal(solver.open, 0); wait = 1; assert.equal((await patient(id, 2, own)).session.answered, 2); assert.deepEqual(T.log, []); await T.close()
})

test('skip, end and delete', async () => {
  const T = trainer(player()), v = await T.start('ready-flop-bet', 5, 6), { id } = v.session, { answer: a, session } = await T.skip(id, 1), best = judging.bestOf(a.judgement.choices.map((x) => ({ ...x, value: x.ev })))
  assert.deepEqual([a.taken, a.judgement.word, a.judgement.score, a.judgement.type, a.judgement.lossBB], [null, null, null, null, null]); assert.ok(a.judgement.choices.length > 1 && a.judgement.choices.every((x) => Number.isFinite(x.ev) && !x.chosen)); assert.match(a.judgement.words, /^You have skipped this question\. By the calculation (folding|calling|raising to [\d.]+ BB) is worth most here\.$/); assert.ok(a.judgement.words.includes(best.type.slice(0, 4)))
  assert.deepEqual([session.answered, session.skipped, session.score, session.loss], [0, 1, null, 0]); assert.equal(a.cards.length, 6); assert.deepEqual(await T.skip(id, 1), { session, answer: a }); await refuses(T.answer(id, 1, { type: 'fold', amount: 0 }), 'answered', /skipped this question already/)
  await T.answer(id, 2, { type: 'call', amount: 0 }); const ended = await T.call('POST training/end', { id }); assert.ok(ended.session.ended); assert.deepEqual([ended.session.answered, ended.session.skipped], [1, 1]); assert.deepEqual(await T.call('POST training/end', { id }), ended, 'ending twice changes nothing')
  const after = await T.look(id); assert.deepEqual([after.state, after.question, after.answers.length, after.text, after.seed], ['over', null, 2, null, 6]); await refuses(T.answer(id, 3, { type: 'fold', amount: 0 }), 'ended', /over/); await refuses(T.skip(id, 3), 'ended', /over/)
  // a training that was only looked at leaves nothing
  const idle = await T.start('ready-turn', 5, 6); assert.deepEqual(await T.call('POST training/end', { id: idle.session.id }), { session: null }); await refuses(T.look(idle.session.id), 'no-training', /not there any more/); assert.deepEqual((await T.call('GET training')).sessions.map((x) => x.id), [id])
  await refuses(T.look(id, 3), 'no-question', /not answered yet/); assert.deepEqual(await T.call('POST training/delete', { id }), { deleted: 1 }); assert.deepEqual(await T.call('POST training/delete', { id }), { deleted: 0 }); await refuses(T.look(id, 1), 'no-question', /was deleted/); assert.deepEqual(await T.call('GET training'), { sessions: [] }); assert.equal(T.stores.find((s) => s.what === undefined || true) !== undefined, true)
  assert.equal((await T.call('GET progress')).total.decisions, 0, 'its answers are gone too'); await T.close()
})

test('close decisions only: another kind of move is worth almost as much, and most others are sorted out with a quick look', async () => {
  // what a move is worth is known here: a call always costs as many big blinds as the last two cards say, everything else more
  const cost = (p) => 100 * ((p.cards[0] * 7 + p.cards[1]) % 40) / 10, value = (c, p) => c.type === 'fold' ? 0 : c.type === 'call' ? -cost(p) : -5000, solver = player({ value, se: 10 }), T = trainer(solver)
  const { views, replies } = await through(T, await T.start({ ...S.READY.find((x) => x.id === 'ready-river-bet'), id: undefined, difficulty: 'close' }, 25, 2)); assert.equal(views.length, 25); await quiet(T, solver)
  for (const { answer: a } of replies) { const best = Math.max(...a.judgement.choices.map((x) => x.ev)), call = a.judgement.choices.find((x) => x.type === 'call').ev, limit = Math.max(0.25, 0.04 * a.here.pot / 100); assert.ok(best - call <= limit + 1e-9, best - call + ' ' + limit) }
  const looks = asking(solver, '--live541').map((q) => ({ effort: read(q).sections.effort[0][0], far: cost(read(q).p) / 100 - Math.max(0.25, 0.04 * read(q).p.pot / 100) })), quick = looks.filter((x) => x.effort === 1), exact = looks.filter((x) => x.effort === 3)
  assert.equal(looks.length, quick.length + exact.length); assert.ok(quick.length > exact.length + 10, quick.length + ' ' + exact.length); assert.ok(exact.length > 25, 'some that only seemed close are left out after the exact look'); assert.ok(exact.every((x) => x.far <= 0.283 + 1e-9), 'the quick look leaves out what is further away than its chance error'); assert.ok(quick.some((x) => x.far > 1))
  await T.close()
})

test('the emergency stop: nothing is asked any more until somebody goes on, and nothing is lost', async () => {
  let slow = false; const usual = player().reply, solver = player(); solver.reply = async (q) => { if (slow) await never(); return usual(q) }
  const T = trainer(solver), v = await T.start('ready-turn', 6, 8), { id } = v.session
  slow = true; const { legal } = v.question.here, own = { type: 'raise', amount: Math.round((legal.minRaiseTo + legal.maxRaiseTo) / 2) + 7 }, waiting = [T.answer(id, 1, own), T.answer(id, 1, own), T.skip(id, 1), T.start('ready-flop-bet', 3, 1)].map((x) => x.then(() => 'done', (e) => e)); await sleep(50)
  T.training.halt(); const out = await Promise.all(waiting); assert.deepEqual(out.map((e) => [e.name, e.code]), Array(4).fill(['UserError', 'aborted'])); assert.match(out[0].message, /^The calculation was stopped\. Nothing of this training is lost/)
  await T.training.idle(); const had = solver.asked.length; await sleep(80); assert.equal(solver.asked.length, had, 'silence'); assert.equal(solver.open, 0); assert.equal((await T.call('GET training')).sessions.length, 1, 'the training that had not begun is not kept')
  slow = false; const on = await T.look(id); assert.equal(on.question.question, 1); assert.equal(bare(on), bare(v)); await sleep(50); assert.equal(solver.asked.length, had, 'to look at the open question starts nothing'); const a = await T.answer(id, 1, own); assert.equal(a.answer.judgement.amount, own.amount); assert.deepEqual(T.log, [], 'a stop is not a fault')
  // somebody has gone on, so the next questions are prepared again, also after a look at another training in between
  await T.look(id); await T.start('ready-flop-bet', 1, 1); const then = await quiet(T, solver); await T.look(id); assert.ok(await quiet(T, solver) > then); await T.close()
})

test('faults of the solver: a sentence, nothing lost, and the same question when it works again', async () => {
  const usual = player().reply, solver = player(), T = trainer(solver), expected = await (async () => { const U = trainer(player()), all = await through(U, await U.start('ready-river-bet', 8, 12)); await U.close(); return all.views.map(bare) })()
  solver.reply = () => { throw refused('not-ready', 'The solver is not ready yet.') }; await refuses(T.start('ready-river-bet', 8, 12), 'not-ready', /not ready/); assert.deepEqual(await T.call('GET training'), { sessions: [] })
  solver.reply = usual; const v = await T.start('ready-river-bet', 8, 12), { id } = v.session; await quiet(T, solver)
  for (const [code, message] of [['missing', 'The file mwcli.exe is missing.'], ['crash', 'The solver stopped unexpectedly'], ['late', 'The solver did not answer in time'], ['bad-reply', 'The solver answer was not readable']]) {
    solver.reply = () => { throw refused(code, message) }; let v; for (;;) { v = await T.look(id); if (v.state !== 'question') break; await T.skip(id, v.question.question) }      // what is ready can still be asked
    assert.equal(v.state, 'stopped'); assert.match(v.text, /^[A-Z].*\.$/); assert.equal(v.question, null); assert.ok(T.log.at(-1).startsWith('A question of a training could not be made: ')); const next = v.answers.length + 1
    await refuses(T.skip(id, next), code, /./); solver.reply = usual; v = await T.look(id); assert.equal(v.state, 'question', code); assert.equal(bare(v), expected[next - 1]); if (next > 6) break; await quiet(T, solver)
  }
  // "no result" is no fault: the solver tried and found nothing for this decision, so another one is asked
  let n = 0; solver.reply = (q) => { if (q.args[0] === '--live541' && n++ < 3) throw refused('refused-input', 'no result: nothing fits these actions'); return usual(q) }; const other = await T.start('ready-turn', 1, 3); assert.equal(other.state, 'question'); assert.ok(n >= 4); await T.close()
})

test('situations of the solver are checked: a wrong answer is not used, an impossible situation is left out', async () => {
  const usual = player().reply, q0 = []; const spy = player(); spy.reply = async (q) => { if (q.args[0] === '--spot541') q0.push(q); return usual(q) }; const U = trainer(spy); await U.start('ready-turn', 1, 5); await U.close()
  const q = q0[0], id = read(q).id, table = { stacks: read(q).p.hand.chips }, good = () => copy(dealt(q)), ok = (reply, build = 'told') => training.read(reply, { id, build, table }); assert.equal(ok(good()).length, 40)
  const wrong = (change, code = 'bad-reply') => { const r = good(), out = change(r); assert.throws(() => ok(out === undefined ? r : out), (e) => e.name === 'Refusal' && e.code === code, String(change)) }, x = (r) => r.spots[7]
  wrong(() => null); wrong((r) => { r.id++ }); wrong((r) => { r.mode = '5.41' }); wrong((r) => { r.build = 'x' }, 'wrong-solver'); wrong((r) => { delete r.spots }); wrong((r) => { r.spots = Array(201).fill(r.spots[0]) }); wrong((r) => { r.spots[7] = null }); wrong((r) => { x(r).steps = 'x' }); wrong((r) => { x(r).steps[0] = [3, 0] }); wrong((r) => { x(r).steps[0] = [2, 'x'] })
  wrong((r) => { x(r).board.pop() }); wrong((r) => { x(r).known = 2 }); wrong((r) => { x(r).board[4] = x(r).hands[1][0] }); wrong((r) => { x(r).hands[1][0] = 52 }); wrong((r) => { x(r).hands[1] = null }); wrong((r) => { x(r).hands[7] = [50, 51] }); wrong((r) => { x(r).cards.reverse() }); wrong((r) => { x(r).hands.pop() }); wrong((r) => { x(r).board[0] = -1 })
  assert.equal(ok({ ...good(), build: 'other' }, null).length, 40, 'before the program has said who it is there is nothing to compare')
  // steps that the rules do not allow, or that end somewhere else: these situations are left out, and it is written down once for each answer
  const odd = [(x) => ({ ...x, steps: [...x.steps, [2, 1]] }), (x) => ({ ...x, steps: x.steps.slice(0, -1) }), (x) => ({ ...x, steps: [...x.steps, [1, 0]] }), (x) => ({ ...x, steps: Array(60).fill([1, 0]) }), (x) => ({ ...x, known: 3 })]
  const T = trainer(player({ deal: { trick: (x, n) => n < 25 ? odd[n % 5](x) : x } })), v = await through(T, await T.start('ready-turn', 5, 5)); assert.equal(v.views.length, 5); for (const { question } of v.views) assert.equal(broken(S.READY.find((y) => y.id === 'ready-turn'), question), null)
  const lines = T.log.filter((y) => /^Situations of the solver are left out: The solver answer was not usable: /.test(y)); assert.equal(lines.length, T.log.length); assert.ok(lines.length > 0 && lines.length <= asking(T.ctx.solver, '--spot541').length); await T.close()
})

test('a question becomes a hand of the library: all cards, the move of the user at the end, and the same situation when it is looked at', async () => {
  const T = trainer(player()), wild = { situation: { players: 4, depthBB: [10, 60], mixed: true, ante: 20, rakePercent: 5, rakeCapBB: 3 }, name: 'My table', styles: { one: 'wild' } }, move = chance(8), v = await T.start(wild, 14, 9), { id } = v.session, seen = new Set()
  await refuses(T.call('POST training/keep', { id, question: 1 }), 'no-question', /Answer or skip this question first/)
  const { replies } = await through(T, v, (q, n) => n % 5 ? move(q) : null)
  for (const [i, { answer: a }] of replies.entries()) {
    const { hand: kept } = await T.call('POST training/keep', { id, question: i + 1, ...(i === 3 ? { title: ' River ', note: 'Think' } : {}) }), h = T.ctx.parts.hands.get(kept), end = spot.play({ ...a.spot, actions: [...a.spot.actions, ...(a.taken ? [a.taken] : [])] })
    assert.deepEqual([h.origin, h.hero, h.kind, h.title, h.note, !!h.unfinished], ['training', 0, 'cash', i === 3 ? 'River' : 'Training: My table, question ' + (i + 1), i === 3 ? 'Think' : a.styles[0].position + ': ' + a.styles[0].name + '.', end.status !== 'over']); seen.add(end.status + !!a.taken)
    assert.deepEqual(h.players.map((p) => p.cards), a.cards.map((x) => x.cards)); assert.deepEqual(h.actions.map((x) => x.type), [...a.here.history.map((x) => x.type), ...(a.taken ? [a.taken.type] : [])]); assert.deepEqual([h.rules.rakePercent, h.rules.rakeCapBB, h.ante], [5, 3, 20]); assert.equal((await T.look(id, i + 1)).answer.hand, kept); assert.equal(h.styled, true)
    if (a.taken) { const again = spot.play(spot.fromHand(h, h.actions.length - 1)), was = spot.play(a.spot); assert.deepEqual(copy(T.study.here(again)), a.here, 'the last decision of the hand is the question'); assert.deepEqual([again.situation.stacks, again.situation.rakePercent], [was.situation.stacks, 5]) }
  }
  assert.ok(seen.has('overtrue') && seen.has('bettingtrue') && seen.has('bettingfalse'), [...seen].join()); assert.ok(T.ctx.parts.hands.list().length >= 13); const { hand } = (await T.look(id, 1)).answer; T.stores.find((s) => s.has(hand)).remove([hand]); assert.equal((await T.look(id, 1)).answer.hand, null, 'the hand was deleted'); await T.close()
})

test('a tournament without prizes counts chips: every judgement says so, and so does the hand that is kept; with prizes nobody has to say it', async () => {
  const T = trainer(player()), CHIPS = 'Counted in chips, because no prizes are given.', prizes = { kind: 'tournament', situation: { players: 3, depthBB: 15, prizes: '50, 30, 20', others: '4 x 20' } }
  for (const [seed, scenario, want] of [[5, 'ready-short-stack', [CHIPS]], [6, { kind: 'tournament', situation: { players: 3, depthBB: 15 } }, [CHIPS]], [7, prizes, undefined]]) {
    const v = await T.start(scenario, 1, seed), { id } = v.session, { answer } = await T.answer(id, 1, moveOf(v.question)); assert.deepEqual(answer.judgement.notes, want, JSON.stringify(scenario)); assert.deepEqual(v.scenario.situation.others, want ? null : [{ players: 4, stackBB: 20 }])
    const h = T.ctx.parts.hands.get((await T.call('POST training/keep', { id, question: 1 })).hand); assert.deepEqual(spot.untold(spot.fromHand(h, h.actions.length - 1)), want ?? [])
  }
  await T.close()
})

test('a bet as the buttons round it is the size of the solver: it stands once in the answer, with its value and its share, and the solver is not asked again', async () => {
  // the stand-in always bets the size between the smallest one and all-in, and thinks a little less of every size that it is only asked about
  const middle = ({ legal: l }) => Math.round((l.minRaiseTo + Math.min(l.maxRaiseTo, 4 * l.minRaiseTo)) / 2), solver = player({ value: (c, p) => c.type !== 'raise' ? 0 : c.amount === middle(p) ? 300 : 299, deal: { most: 200 } }), T = trainer(solver); let v = await T.start('ready-turn', 6, 9), n = 0; const { id } = v.session, asked = () => asking(solver, '--live541').filter((q) => read(q).sections.also?.[0]?.[0])
  for (; v.state !== 'over'; v = await T.look(id)) {
    // a bet that the page writes in the same way as the one of the solver, and one that it writes in another way
    const { question, here: { legal, bb } } = v.question, own = middle({ legal }), like = (x) => inBlinds(x, bb) === inBlinds(own, bb), amount = [1, -1, 2, -2, 3, -3, 4, -4, 5, -5].map((x) => own + x).find((x) => like(x) === (n % 2 === 0)); await quiet(T, solver); if (!legal.canRaise || own >= legal.maxRaiseTo) { await T.skip(id, question); continue }
    const { answer: { judgement: j, taken } } = await T.answer(id, question, { type: 'raise', amount }), same = j.choices.filter((c) => c.type === 'raise' && Math.abs(c.amount - own) <= 10); n++
    assert.deepEqual(same.map((c) => [c.amount, c.ev, c.share, c.best, c.chosen, 'also' in c]), [[amount, 3, 100, true, true, false]]); assert.deepEqual([taken.amount, j.amount, j.best.amount, j.main.amount, j.word, j.loss, j.words], [amount, amount, amount, amount, 'best', 0, 'Good: no other choice is worth more. The solver does the same in 100 of 100 cases.'])
  }
  assert.ok(n > 2, 'only ' + n); assert.equal(asked().length, 0); await T.close()
})

test('with ten big blinds or fewer before the flop every answer says what the all-in is worth, although the solver leaves it out when it does not do that', async () => {
  // the stand-in always gives up or checks. It names an all-in, the whole stack, only when it is asked about it, and it thinks it is worth 0.4 big blinds
  const solver = player({ value: (c, p) => c.type === 'raise' && c.amount === p.legal.maxRaiseTo ? 40 : 0, share: (c) => ['fold', 'check'].includes(c.type) ? 1000 : 0 }), usual = solver.reply, T = trainer(solver)
  solver.reply = async (q) => { const r = await usual(q); if (q.args[0] !== '--live541') return r; const { p, sections } = read(q), all = p.legal.maxRaiseTo, wants = sections.also?.[0]?.includes(all); return { ...r, choices: r.choices.filter((c) => c.amount !== all || wants).map((c) => c.amount === all ? { ...c, also: true } : c) } }
  const { replies, end } = await through(T, await T.start('ready-short-stack', 8, 3), ({ here: { legal } }, n) => [null, { type: legal.canCheck ? 'check' : 'fold', amount: 0 }, { type: 'call', amount: 0 }, legal.canRaise ? { type: 'raise', amount: legal.maxRaiseTo } : null][n % 4]), words = { undefined: [], fold: [], call: [], raise: [] }
  for (const { answer: { here: { legal, bb }, judgement: j, taken } } of replies) {
    if (!legal.canRaise) continue; assert.ok(legal.maxRaiseTo <= 10 * bb); assert.deepEqual(j.choices.filter((c) => c.amount === legal.maxRaiseTo).map((c) => [c.ev, c.share, c.best, c.also]), [[0.4, 0, true, true]]); words[taken?.type].push(j.words)
  }
  assert.ok(words.undefined.length && words.undefined.every((x) => x === 'You have skipped this question. By the calculation going all-in is worth most here.'), words.undefined.join()); assert.ok(words.fold.length && words.fold.every((x) => x === 'Good: the solver does the same in 100 of 100 cases. Going all-in seems to be worth 0.4 BB more, but the solver itself does not do that here.'), words.fold.join())
  assert.ok(words.call.length && words.call.every((x) => /^Small mistake: going all-in is worth about 0\.4 BB more\. .* But the solver itself does not do that here, so take this with care\.$/.test(x)), words.call.join()); assert.ok(words.raise.length && words.raise.every((x) => x === 'Good: no other choice is worth more.'), words.raise.join())
  // the list of the answers calls it all-in as well, and only that
  assert.deepEqual(end.answers.map((a) => a.allIn === true), replies.map(({ answer: { taken } }) => taken?.type === 'raise')); assert.ok(asking(solver, '--live541').length <= 12, 'nothing is calculated twice'); await T.close()
  // with more chips, or after the flop, the all-in is one choice of many: only what the solver looks at by itself
  const deep = player({ share: (c) => ['fold', 'check'].includes(c.type) ? 1000 : 0 }), U = trainer(deep); for (const id of ['ready-turn', 'ready-blind-defence']) await through(U, await U.start(id, 3, 3)); assert.ok(asking(deep, '--live541').length >= 6); assert.ok(asking(deep, '--live541').every((q) => !read(q).sections.also?.[0]?.[0])); await U.close()
})

test('a judgement with the values that are known already is the same as one that asks the solver', async () => {
  const solver = player(), L = library(solver), h = story({ stacks: [10000, 4000, 10000], play: 'r250 f c k r300 r900 c', cards: { 0: 'AhKd', 2: '9h9d' } }), s = spot.fromHand(h, 5), known = await L.study.decision(s, { effort: 3, judge: true }), { legal } = spot.play(s), had = solver.asked.length
  for (const { type, amount } of known.answer.choices) assert.deepEqual(await L.study.weigh(s, { type, amount }, { known, hands: false }), await L.study.weigh(s, { type, amount }, { hands: false })); assert.equal(solver.asked.length, had + known.answer.choices.length, 'only those without the values ask'); assert.deepEqual(known.notes, [])
  const n = solver.asked.length; await L.study.weigh(s, { type: 'raise', amount: legal.minRaiseTo + 33 }, { known, hands: false }); assert.equal(solver.asked.length, n + 1, 'another size is asked for'); assert.deepEqual(read(solver.asked.at(-1)).sections.also[0], [legal.minRaiseTo + 33])
  // what is known already is used again and again, so a judgement must not write into it
  const old = await L.study.decision(s, { version: '5.40', effort: 3, judge: true }), was = structuredClone(old.notes), { type, amount } = old.answer.choices[0]; for (let i = 0; i < 2; i++) assert.ok((await L.study.weigh(s, { type, amount }, { version: '5.40', known: old })).notes.length > was.length); assert.deepEqual(old.notes, was); await L.close()
})

test('two trainings side by side: the one that is used prepares its questions, and nobody who waits is stopped', async () => {
  const usual = player().reply, solver = player({ slots: 1 }); solver.reply = async (q) => { await sleep(15); return usual(q) }
  const T = trainer(solver), [a, b] = await Promise.all([T.start('ready-turn', 6, 1), T.start('ready-river-bet', 6, 2)]); assert.deepEqual([a.state, b.state], ['question', 'question']); const ids = [a.session.id, b.session.id]; assert.notEqual(...ids)
  const views = await Promise.all(Array.from({ length: 8 }, (_, i) => T.look(ids[i % 2]))); assert.ok(views.every((v, i) => v.state === 'question' && bare(v) === bare([a, b][i % 2]))); const alone = [], both = [[], []]
  for (const [i, x] of [a, b].entries()) { const U = trainer(player()); alone.push((await through(U, await U.start(x.scenario.id, 6, i + 1))).views.map(bare)); await U.close() }
  await Promise.all(ids.map(async (id, i) => { both[i] = (await through(T, await T.look(id))).views.map(bare) })); assert.deepEqual(both, alone); assert.deepEqual((await T.call('GET training')).sessions.map((x) => [x.skipped, !!x.ended]), [[6, true], [6, true]]); await T.close()
})

test('requests that make no sense are refused with a sentence, and a full library too', async () => {
  const T = trainer(player()), v = await T.start('ready-turn', 2, 1), { id } = v.session, strange = [undefined, null, 5, {}, [], ''], bad = 'bad-request'
  for (const x of strange) { await refuses(T.call('POST training/answer', { id: x, question: 1, type: 'fold' }), typeof x === 'string' ? 'no-training' : bad, /./); await refuses(T.call('POST training/skip', { id: x, question: 1 }), typeof x === 'string' ? 'no-training' : bad, /./); await refuses(T.call('POST training/end', { id: x }), typeof x === 'string' ? 'no-training' : bad, /./); await refuses(T.call('POST training/keep', { id: x, question: 1 }), typeof x === 'string' ? 'no-question' : bad, /./)
    if (typeof x !== 'string') await refuses(T.call('POST training/delete', { id: x }), bad, /./); await refuses(T.call('POST training/answer', { id, question: 1, type: x }), bad, /./)
    if (x !== 5) { await refuses(T.call('POST training/answer', { id, question: x, type: 'fold' }), bad, /./); await refuses(T.call('POST training/answer', { id, question: 1, type: 'raise', amount: x }), bad, /./) }
    if (x !== undefined && x !== 5) await refuses(T.start('ready-turn', x), 'bad-number', /1 to 200/); if (![undefined, null, 5].includes(x)) await refuses(T.start('ready-turn', 1, x), bad, /./) }
  for (const n of [0, 201, 1.5, -1]) await refuses(T.start('ready-turn', n), 'bad-number', /1 to 200/); await refuses(T.start('nobody'), 'no-scenario', /not there any more/); await refuses(T.start(7), bad, /./); await refuses(T.start(), bad, /./); await refuses(T.start({ street: 'x' }), 'bad-scenario', /"x"/); await refuses(T.look('nobody'), 'no-training', /./); await refuses(T.look(id, 'x'), 'no-question', /./)
  for (const [name, x] of [['title', 5], ['note', {}]]) await refuses(T.call('POST training/keep', { id, question: 1, [name]: x }), bad, /./)
  assert.equal(bare(await T.look(id)), bare(v)); await T.close()
  const solver = player(), U = trainer(solver, { most: 1 }), one = await U.start('ready-turn', 5, 1); await refuses(U.start('ready-turn', 5, 2), 'library-full', /full/); const had = solver.asked.length; assert.ok(await quiet(U, solver) <= had + 1, 'no more questions are made for a training that could not begin'); await U.skip(one.session.id, 1); await refuses(U.skip(one.session.id, 2), 'library-full', /full/); assert.equal((await U.look(one.session.id)).question.question, 2, 'what could not be written down stays open'); await U.close()
})
