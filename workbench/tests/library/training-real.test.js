'use strict'
// Trainings with the real solver program: a few hundred questions that it has played, looked at from outside (do they keep what the scenario promises, is anything hidden in them, are they different), and whole
// trainings with its values: the same seed gives the same questions, and the judgement is the one of the solver. Needs EMW_INPUTS.
const test = require('node:test'), assert = require('node:assert/strict')
const { player, trainer, moveOf, broken, elsewhere, secret, through } = require('./training-helpers.js'), { needs, Real, Luck, read } = require('./study-helpers.js'), S = require('../../app/service/library/scenarios.js')
const copy = (x) => JSON.parse(JSON.stringify(x)), bare = ({ question: { here, styles } }) => JSON.stringify([here, styles]), SEED = 918273645

/** The real program makes the situations; every answer is kept, so a second training with the same questions costs nothing. The values are invented: here they do not matter. */
function maker() { const real = new Real(), kept = new Map(); return { asked: real.asked, ask: async (q) => { if (!kept.has(q.wire)) kept.set(q.wire, real.ask(q)); return copy(await kept.get(q.wire)) } } }

test('hundreds of questions of the real program: every ready-made scenario and every filter alone keep what they promise, and nothing hidden is shown', needs, async (t) => {
  const real = maker(), T = trainer(player({ real })), U = trainer(player({ real: { ask: async (q) => elsewhere(await real.ask(q)) }, value: () => 0 })), wanted = S.READY.map((x) => [x.id, x, 12]), count = { questions: 0, compared: 0 }, rare = [], places = {}
  for (const [name, , values] of S.FILTERS) for (const [value] of values) wanted.push([{ name: name + ' ' + value, situation: { players: value === '5+' ? 6 : 3 + wanted.length % 4, depthBB: [12, 120], rakePercent: 5, rakeCapBB: 3 }, filters: { [name]: value } }, null, 2])
  for (const [scenario, ready, questions] of wanted) {
    const name = scenario.name || scenario; let v; try { v = await T.start(scenario, questions, SEED) } catch (e) { if (e.code !== 'nothing-found') throw e; rare.push(name); continue }
    const { views, replies, end } = await through(T, v), full = ready || S.check(scenario); if (views.length < questions) rare.push(name + ' ' + end.text)
    for (const { question } of views) { assert.equal(broken(full, question), null, name); count.questions++; if (ready) (places[name] ??= new Set()).add(question.here.position + question.here.street) }
    for (const x of views) assert.equal(secret(x, SEED), null, name); assert.equal(new Set(views.map(bare)).size, views.length)
    for (const { answer: a } of replies) { assert.deepEqual(a.cards.map((x) => x.seat), a.here.players.map((x) => x.seat)); assert.equal(a.board.length, 5) }
    if (!ready) continue
    // the same training in a world where everything hidden is different: until the answer nobody can tell
    const other = await through(U, await U.start(scenario, questions, SEED)), plain = (x) => JSON.stringify(x, (k, y) => ['at', 'id'].includes(k) ? 0 : y); assert.deepEqual(other.views.map(plain), views.map(plain)); assert.notDeepEqual(other.replies.map((r) => r.answer.cards), replies.map((r) => r.answer.cards)); count.compared += views.length
  }
  t.diagnostic(JSON.stringify(count) + ', the solver was asked ' + real.asked.length + ' times; not enough found: ' + (rare.join(', ') || 'nothing'))
  assert.ok(count.questions >= 350, String(count.questions)); assert.ok(count.compared >= 240); assert.deepEqual(rare.filter((x) => !/^hand (four|full-house|flush|straight)/.test(x)), []); assert.ok(Object.values(places).every((x) => x.size >= 2)); await T.close(); await U.close()
})

test('positions come evenly, also where the solver folds often', needs, async (t) => {
  const T = trainer(player({ real: maker() })), { views } = await through(T, await T.start('ready-opening', 150, 5)), at = Map.groupBy(views, (v) => v.question.here.position); t.diagnostic([...at].map(([name, x]) => name + ' ' + x.length).join(', '))
  assert.equal(at.size, 5); for (const [name, x] of at) assert.ok(x.length > 14 && x.length < 50, name + ' ' + x.length); await T.close()
})

test('whole trainings with the values of the real program: the same seed gives the same questions, and the judgement is that of the solver', needs, async (t) => {
  const l = new Luck(4), runs = []; let most = 0, n = 0, shoves = 0
  for (const [id, questions] of [['ready-blind-defence', 3], ['ready-caller', 3], ['ready-bubble', 3], ['ready-short-stack', 6]]) {
    for (let k = 0; k < 2; k++) {
      const solver = new Real(), T = trainer(solver), v = await T.start(id, questions, 31), full = S.READY.find((x) => x.id === id), run = await through(T, v, (q) => moveOf(q, l.next())); runs.push(run.views.map(bare)); assert.equal(run.views.length, questions); assert.equal(run.end.session.answered, questions); assert.deepEqual(T.log, [])
      for (const { answer: a } of run.replies) {
        assert.equal(broken(full, a), null); const j = a.judgement; assert.ok(j.choices.length > 1 && j.choices.every((x) => Number.isFinite(x.ev))); assert.ok(j.score >= 0 && j.score <= 100 && j.lossBB >= 0); most = Math.max(most, j.ms); n++
        // with ten big blinds or fewer before the flop the all-in is valued as well, whether the solver does that or not
        const { legal, street, bb } = a.here, short = street === 'preflop' && legal.canRaise && legal.maxRaiseTo <= 10 * bb; if (short) { shoves++; assert.equal(j.choices.filter((x) => x.amount === legal.maxRaiseTo).length, 1, JSON.stringify(j.choices)) }
        if (k) { const alone = await T.study.weigh(a.spot, a.taken, { hands: false, also: short ? [legal.maxRaiseTo] : [] }); assert.deepEqual({ ...copy(alone), ms: 0 }, { ...j, ms: 0 }, 'the same as when the decision is judged alone') }
      }
      const live = solver.asked.filter((q) => q.args[0] === '--live541').map((q) => read(q).sections); assert.ok(live.length > 0 && live.every((x) => x.effort[0][0] === 3 && !!x.against === (id === 'ready-caller')), 'known ways of playing go to the solver'); assert.ok(solver.asked.every((q) => q.lane === 'study')); await T.close()
    }
    assert.deepEqual(runs.at(-1), runs.at(-2), id)
  }
  assert.ok(shoves >= 12, String(shoves)); t.diagnostic(n + ' answers; the longest calculation took ' + most + ' ms')
})

test('close decisions of the real program', needs, async () => {
  const T = trainer(new Real()), { replies } = await through(T, await T.start({ ...S.READY.find((x) => x.id === 'ready-river-bet'), id: undefined, difficulty: 'close' }, 3, 2)); assert.equal(replies.length, 3)
  for (const { answer: { judgement: j, here } } of replies) { const best = j.choices.find((x) => x.best), other = Math.max(...j.choices.filter((x) => x.type !== best.type).map((x) => x.ev)); assert.ok(best.ev - other <= Math.max(0.25, 0.04 * here.pot / here.bb) + 0.011, best.ev - other + ' in a pot of ' + here.pot / here.bb) }
  await T.close()
})
