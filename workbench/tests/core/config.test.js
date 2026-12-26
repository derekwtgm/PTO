'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const { PAUSES, SOLVERS, STYLES, defaults, validateConfig, structureOf, stacksOf, payoutsOf, trustOf, stageOf } = require('../../app/service/config.js'), TS = require('../../app/engine/tournament-structure.js')
const { game, Luck, anything, choose, think, readBrain } = require('./helpers.js')

const PLAN = [{ sb: 10, bb: 20, ante: 2, hands: 3 }, { sb: 20, bb: 40, ante: 4, hands: 5 }], own = (over) => ({ mode: 'tournament', blinds: 'own', levels: PLAN, ...over })
const refusal = (input) => { try { validateConfig(input) } catch (e) { return e } return null }
/** The sentence of a refusal, which must be one that a beginner can read. */
const sentence = (input) => {
  const e = refusal(input), what = JSON.stringify(input); assert.ok(e, 'accepted: ' + what); assert.deepEqual([e.name, e.code], ['UserError', 'bad-setting'], what + ' ' + e.stack)
  assert.match(e.message, /^[A-Z][^\n]*[^.]\.$/, what); assert.doesNotMatch(e.message, /undefined|null|NaN|[{}[\]_]|individual|integer|invalid|: [A-Z][a-z]+ \d+:/, what); return e.message
}

test('nothing chosen: the standard settings, and nobody can change them by accident', () => {
  for (const nothing of [undefined, {}, { extra: 1, mode: undefined }]) assert.deepEqual(validateConfig(nothing), { ...defaults })
  assert.ok(Object.isFrozen(defaults)); assert.deepEqual(defaults, { tables: 4, mode: 'practice', seats: 8, stackBB: 25, stacks: null, speed: 'normal', ante: 'each', levelHands: 8, levels: null, blinds: 'fixed', prizes: null, payouts: 'winner', straddle: false, rake: 0, rakeCap: 0, refill: 'broke', you: false,
    solver: '5.41', adapt: 'normal', adaptZ: 1.5, adaptLeast: 12, players: null, stage: null, seed: null })
  assert.deepEqual(PAUSES, { relaxed: 1500, normal: 700, fast: 150, max: 0 })
})

const V613 = { tables: 4, mode: 'practice', seats: 8, stackBB: 25, stacks: null, speed: 'normal', ante: 'each', levelHands: 8, levels: null, blinds: 'fixed', prizes: null, payouts: 'winner', straddle: false, rake: 0, rakeCap: 0, refill: 'broke', you: false, solver: '5.40', seed: null }
test('settings that were saved with 6.13 stay the same game: what is new gets its usual value', () => {
  for (const over of [{}, { solver: '5.39' }, { mode: 'cash', you: true, seats: 3, stacks: [40, 50, 60], tables: 1 }, { mode: 'tournament', payouts: 'own', prizes: [70, 30], blinds: 'own', levels: PLAN, seed: 77 }]) {
    const old = { ...V613, ...over }; assert.deepEqual(validateConfig(old), { ...old, adapt: 'normal', adaptZ: 1.5, adaptLeast: 12, players: null, stage: null })
  }
})

test('the settings of 6.12 stay valid and mean the same', () => {
  for (const mode of ['practice', 'tournament']) for (const seats of [6, 8]) for (const blinds of ['fixed', 'rising']) for (const payouts of ['winner', 'top3']) for (const [tables, speed, stackBB, seed] of [[1, 'relaxed', 10, null], [4, 'normal', 25, 1], [10, 'max', 1000, 4294967295]]) {
    const old = { tables, mode, seats, stackBB, speed, blinds, payouts, seed }, c = validateConfig(old)
    for (const k of Object.keys(defaults)) assert.deepEqual(c[k], k in old ? old[k] : defaults[k], k)
  }
  for (const stackBB of [2.1, 10000]) assert.equal(validateConfig({ mode: 'practice', stackBB }).stackBB, stackBB)
})

test('every field: all its values and both ends of its limits are accepted', () => {
  const list = (n, x) => new Array(n).fill(x), fine = [
    ['tables', [1, 2, 9, 10]], ['mode', ['practice', 'tournament', 'cash']], ['seats', [2, 3, 4, 5, 6, 7, 8]], ['speed', ['relaxed', 'normal', 'fast', 'max']], ['ante', ['each', 'big', 'none']], ['blinds', ['fixed', 'rising', 'turbo', 'own']],
    ['payouts', ['winner', 'top2', 'top3', 'top4', 'own']], ['refill', ['broke', 'always']], ['solver', ['5.41', '5.40', '5.39']], ['adapt', ['off', 'careful', 'normal', 'quick', 'own']], ['adaptZ', [0, 0.05, 1.5, 4.95, 5]], ['adaptLeast', [1, 12, 1000]], ['straddle', [true, false]], ['you', [true, false]], ['levelHands', [1, 8, 200]], ['rake', [0, 0.1, 5, 9.9, 10]], ['rakeCap', [0, 0.01, 3, 100]],
    ['seed', [null, 1, 1234, 2 ** 32 - 1]], ['stackBB', [2.1, 25, 33.33, 10000]], ['stacks', [null, [2.1, 3, 4, 5, 6, 7, 8, 10000]]],
    ['levels', [null, [{ sb: 1, bb: 2, ante: 0, hands: 1 }], [{ sb: 1e6, bb: 1e6, ante: 1e6, hands: 200 }], PLAN, list(30, PLAN[0])]], ['prizes', [null, [100], [50, 50], [60, 30, 10], list(8, 12.5), [99.99, 0.01], [33.34, 33.33, 33.33]]],
    ['players', [null, list(8, 'solver'), ['solver', '5.41', '5.40', '5.39', 'learned', 'calls', 'tight', 'wild'], ['random', 'shoves', 'folds', 'raises', 'big', 'solver', 'solver', 'solver']]],
    ['stage', [null, { prizes: [100], others: [] }, { prizes: list(8, 12.5), others: [] }, { prizes: list(20, 5), others: [{ players: 1, stackBB: 0.1 }, { players: 11, stackBB: 10000 }] }, { prizes: [0.01], others: list(10, { players: 10000, stackBB: 25 }) }, { prizes: [40, 30, 0.5], others: [] }]],
  ]
  assert.deepEqual(fine.map(([k]) => k).sort(), Object.keys(defaults).sort())
  for (const [k, values] of fine) for (const x of values) assert.deepEqual(validateConfig({ [k]: x })[k], x, k + ' ' + JSON.stringify(x))
  for (const [mode, least, most] of [['practice', 2.1, 10000], ['tournament', 10, 1000], ['cash', 5, 1000]]) { for (const stackBB of [least, most]) assert.equal(validateConfig({ mode, stackBB }).stackBB, stackBB); assert.deepEqual(validateConfig({ mode, seats: 2, stacks: [least, most] }).stacks, [least, most]) }
  // more digits than the page shows are cut off, a missing ante is none
  const c = validateConfig(own({ stackBB: 25.128, rake: 2.44, rakeCap: 1.006, seats: 2, stacks: [10.004, 20.129], levels: [{ sb: 1, bb: 2, hands: 4, extra: 1 }] })); assert.deepEqual([c.stackBB, c.rake, c.rakeCap, c.stacks, c.levels], [25.13, 2.4, 1.01, [10, 20.13], [{ sb: 1, bb: 2, ante: 0, hands: 4 }]])
  assert.equal(validateConfig({ rakeCap: 0.004 }).rakeCap, 0.01, 'a tiny limit is not "no limit"')
  assert.deepEqual([1.12, 1.13, 0.02, 4.99, 0.15].map((adaptZ) => validateConfig({ adaptZ }).adaptZ), [1.1, 1.15, 0, 5, 0.15], 'steps of 0.05')
  assert.deepEqual(validateConfig({ stage: { prizes: [33.337, 20.001], others: [{ players: 7, stackBB: 12.345, name: 'x' }], extra: 1 } }).stage, { prizes: [33.34, 20], others: [{ players: 7, stackBB: 12.35 }] }); assert.deepEqual(validateConfig({ stage: { prizes: [50] } }).stage.others, [])
})

test('everything else is refused with a sentence that says what to choose', () => {
  for (const bad of [null, [], 'x', 5, true]) assert.match(sentence(bad), /could not be read/)
  const wrong = [
    [/between 1 and 10 tables/, 'tables', [0, 11, 2.5, '4', null, NaN, true, [4]]], [/practice hands, a tournament or a cash game/, 'mode', ['x', '', null, 'hasOwnProperty', 1]], [/between 2 and 8 players/, 'seats', [1, 9, 6.5, '6', null]], [/four speeds/, 'speed', ['warp', 'toString', null, 700]],
    [/who pays the ante/, 'ante', ['x', null, 10, true]], [/how the blinds go up/, 'blinds', ['x', null, 'toString']], [/who gets a prize/, 'payouts', ['x', null, 'toString', 'top5']], [/when players buy in again/, 'refill', ['x', null, true]], [/one of the three solvers: 5\.41, 5\.40 or 5\.39/, 'solver', ['5.42', '5.38', 5.41, 5.4, null, 'learned']],
    [/how soon the solver adjusts/, 'adapt', ['x', null, true, 'toString']], [/from 0 to 5 how clear a difference/, 'adaptZ', [-0.05, 5.01, NaN, '1', null]], [/from 1 to 1,000 how many decisions/, 'adaptLeast', [0, 1001, 1.5, '12', null]],
    [/each of the 8 seats who plays there/, 'players', [[], ['solver'], new Array(9).fill('solver'), [...new Array(7).fill('solver'), 'x'], [...new Array(7).fill('solver'), null], [...new Array(7).fill('solver'), 'toString'], [...new Array(7).fill('solver'), { toString: 1 }], [...new Array(7).fill('solver'), 0], 'solver', 8, {}]],
    [/between 1 and 20 prizes that can still be won/, 'stage', [5, 'x', true, {}, [], { prizes: null }, { prizes: [] }, { prizes: new Array(21).fill(1) }, { prizes: [50, 0] }, { prizes: [50, -1] }, { prizes: ['50'] }, { prizes: [101] }]], [/more than 100 percent together/, 'stage', [{ prizes: [60, 41] }]], [/lower place must not get more/, 'stage', [{ prizes: [10, 20] }]],
    [/other tables in at most 10 groups/, 'stage', [{ prizes: [100], others: null }, { prizes: [100], others: 5 }, { prizes: [100], others: new Array(11).fill({ players: 1, stackBB: 10 }) }, ...[null, {}, { players: 0, stackBB: 10 }, { players: 10001, stackBB: 10 }, { players: 1.5, stackBB: 10 }, { players: 1 }, { players: 1, stackBB: 0 }, { players: 1, stackBB: 10001 }, { players: 1, stackBB: '10' }].map((g) => ({ prizes: [100], others: [g] }))]],
    [/could not be read/, 'straddle', [0, 1, 'true', null]], [/could not be read/, 'you', [0, 1, 'true', null]], [/between 1 and 200 hands/, 'levelHands', [0, 201, 1.5, '8', null]], [/rake from 0 to 10 percent/, 'rake', [-0.1, 10.1, NaN, '5', null]], [/0 to 100 big blinds/, 'rakeCap', [-1, 100.1, Infinity, '3', null]],
    [/whole number from 1 to 4,294,967,295/, 'seed', [0, -1, 2 ** 32, 1.5, '7', NaN, true]], [/starting stack from 2\.1 to 10,000 big blinds/, 'stackBB', [2, 2.09, 10001, NaN, Infinity, '25', null]],
    [/each of the 8 players a starting stack from 2\.1 to 10,000/, 'stacks', [[], [25], new Array(9).fill(25), [2, 25, 25, 25, 25, 25, 25, 25], [25, 25, 25, 25, 25, 25, 25, '25'], [null, 25, 25, 25, 25, 25, 25, 25], 25, 'x', {}]],
    [/between 1 and 30 levels/, 'levels', [[], new Array(31).fill(PLAN[0]), 'x', {}, 5]], [/between 1 and 8 prizes/, 'prizes', [[], new Array(9).fill(11), [100, 0], [100, -1], [50, '50'], [101], 'x', 100, {}]], [/add up to 100 percent/, 'prizes', [[99], [50, 49.98], [60, 41], [50, 30, 10]]], [/lower place must not get more/, 'prizes', [[40, 60], [50, 20, 30]]],
  ]
  for (const [text, k, values] of wrong) for (const x of values) assert.match(sentence({ [k]: x }), text, k + ' ' + JSON.stringify(x))
  for (const [mode, limits, values] of [['tournament', /from 10 to 1,000 big blinds/, [9.99, 1000.1]], ['cash', /from 5 to 1,000 big blinds/, [4.99, 1001]]]) for (const x of values) { assert.match(sentence({ mode, stackBB: x }), limits); assert.match(sentence({ mode, seats: 2, stacks: [25, x] }), limits) }
})

test('a blind plan of one\'s own is checked level by level', () => {
  const second = (over) => sentence({ levels: [PLAN[0], { ...PLAN[1], ...over }] })
  for (const over of [{ sb: 0 }, { sb: 41 }, { sb: 1.5 }, { sb: '20' }, { sb: null }, { bb: 1, sb: 1 }, { bb: 1e6 + 1 }, { bb: undefined }, { bb: NaN }]) assert.match(second(over), /^Level 2 of your blind plan: the small blind must be at least 1 chip/)
  for (const ante of [-1, 41, 1.5, '4', null]) assert.match(second({ ante }), /^Level 2 of your blind plan: the ante/)
  for (const hands of [0, 201, 1.5, undefined, null, '5']) assert.match(second({ hands }), /^Level 2 of your blind plan: choose between 1 and 200 hands/)
  for (const over of [{ sb: 9 }, { sb: 10, bb: 19 }]) assert.match(second(over), /^Level 2 of your blind plan: the blinds must not be lower than in the level before/)
  for (const level of [null, 5, 'x', [], true]) assert.match(sentence({ levels: [level] }), /^Level 1 of your blind plan/)
  assert.deepEqual(validateConfig(own({ levels: [PLAN[0], PLAN[0]] })).levels, [PLAN[0], PLAN[0]])                       // the same again is not lower
  // when everybody pays it, an ante as high as the big blind cannot be played; for the big blind alone it can
  const high = own({ levels: [PLAN[0], { sb: 20, bb: 40, ante: 40, hands: 5 }] }); assert.match(sentence({ ...high, ante: 'each' }), /^Level 2 of your blind plan: .*ante.*everybody.*big blind/); for (const ante of ['big', 'none']) assert.equal(refusal({ ...high, ante }), null)
})

test('what only makes sense together is checked when the mode uses it, and forgotten by no other mode', () => {
  assert.match(sentence({ mode: 'cash', ante: 'big' }), /cash game/); assert.match(sentence({ mode: 'tournament', blinds: 'own' }), /Fill in your blind plan/); assert.match(sentence({ mode: 'tournament', payouts: 'own' }), /Fill in your prizes/)
  assert.match(sentence({ mode: 'tournament', payouts: 'own', prizes: [50, 30, 20], seats: 2 }), /more prizes than players/); assert.match(sentence({ mode: 'tournament', payouts: 'top3', seats: 2 }), /more prizes than players/); assert.match(sentence({ mode: 'tournament', payouts: 'top4', seats: 3 }), /more prizes than players/)
  assert.match(sentence(own({ stackBB: 1000, levels: [{ sb: 100, bb: 200, ante: 0, hands: 5 }] })), /more than 100,000 chips/); assert.match(sentence(own({ seats: 2, stacks: [10, 501], levels: [{ sb: 100, bb: 200, ante: 0, hands: 5 }] })), /more than 100,000 chips/)
  for (const [payouts, seats] of [['top2', 2], ['top3', 3], ['top4', 4]]) assert.equal(refusal({ mode: 'tournament', payouts, seats }), null)
  assert.equal(refusal(own({ stackBB: 500, levels: [{ sb: 100, bb: 200, ante: 0, hands: 5 }] })), null); assert.equal(refusal({ mode: 'tournament', payouts: 'own', prizes: [50, 50], seats: 2 }), null)
  // the same settings for a mode that does not use them: accepted and kept
  const all = { ante: 'big', blinds: 'own', payouts: 'own', prizes: [50, 30, 20], seats: 2, straddle: true, rake: 5, rakeCap: 3, refill: 'always', levelHands: 3, stackBB: 1000, levels: [{ sb: 1000, bb: 2000, ante: 2000, hands: 1 }] }
  const c = validateConfig({ ...all, mode: 'practice' }); for (const k of Object.keys(all)) assert.deepEqual(c[k], all[k]); assert.equal(refusal({ ...all, mode: 'cash', ante: 'each' }), null)
})

test('a stage of a larger tournament: only for practice hands, only for solver 5.41, and never more prizes than players', () => {
  const stage = { prizes: [40, 25, 20, 15], others: [{ players: 2, stackBB: 12 }] }, all = (over) => ({ seats: 3, stage, ...over })
  for (const mode of ['tournament', 'cash']) assert.match(sentence(all({ mode })), /only for practice hands/)
  assert.match(sentence(all({ seats: 2, stage: { ...stage, others: [{ players: 1, stackBB: 12 }] } })), /more prizes than players/); assert.equal(refusal(all({ seats: 2 })), null)
  // whoever plays with a solver there needs 5.41, also the one that helps the user; practice opponents are 5.41 anyway
  const no = [{ solver: '5.40' }, { solver: '5.39' }, { players: ['solver', '5.40', 'solver'] }, { players: ['5.39', 'calls', 'wild'] }, { solver: '5.40', players: ['5.41', 'solver', 'wild'] }, { solver: '5.40', you: true, players: ['solver', '5.41', 'wild'] }, { you: true, players: ['solver', '5.40', 'wild'] }]
  for (const over of no) assert.match(sentence(all(over)), /Only solver 5\.41 can play at a stage of a larger tournament/, JSON.stringify(over))
  for (const over of [{}, { you: true }, { players: ['solver', '5.41', 'tight'] }, { solver: '5.40', players: ['5.41', 'calls', 'wild'] }, { you: true, players: ['5.39', '5.41', 'wild'] }]) assert.equal(refusal(all(over)), null, JSON.stringify(over))      // the user's own seat is the user's, whatever stands there
  for (const mode of ['tournament', 'cash', 'practice']) for (const solver of SOLVERS) assert.equal(refusal({ mode, solver, seats: 3, players: ['5.40', 'wild', '5.39'] }), null)
})

test('how soon the solver adjusts, and what a stage means in chips', () => {
  assert.deepEqual(['off', 'careful', 'normal', 'quick', 'own'].map((adapt) => trustOf(validateConfig({ adapt, adaptZ: 3, adaptLeast: 7 }))), [null, { z: 2.5, least: 30 }, { z: 1.5, least: 12 }, { z: 0.75, least: 5 }, { z: 3, least: 7 }], 'own numbers count only with "own"')
  assert.deepEqual(stageOf(validateConfig({})), { prizes: [], field: [] }); assert.deepEqual(stageOf(validateConfig({ stage: { prizes: [33.33, 0.01], others: [{ players: 9, stackBB: 12.5 }, { players: 1, stackBB: 0.1 }] } })), { prizes: [3333, 1], field: [[1250, 9], [10, 1]] })
})

test('checked settings are plain data of their own, and checking them again changes nothing', () => {
  const input = own({ stacks: [10, 20, 30], seats: 3, payouts: 'own', prizes: [70, 30], levels: structuredClone(PLAN), players: ['solver', 'wild', '5.40'] }), c = validateConfig(input), text = JSON.stringify(c)
  input.stacks[0] = 999; input.prizes[0] = 1; input.levels[0].bb = 7; input.levels.push({}); input.players[0] = 'calls'; assert.equal(JSON.stringify(c), text);
  const stage = { prizes: [60, 40], others: [{ players: 3, stackBB: 20 }] }, d = validateConfig({ stage }), before = JSON.stringify(d); stage.prizes[0] = 1; stage.others[0].players = 9; stage.others.push(1); assert.equal(JSON.stringify(d), before); assert.deepEqual(validateConfig(JSON.parse(before)), d); assert.deepEqual(validateConfig(JSON.parse(text)), c); assert.ok(Object.values(defaults).every((x) => x === null || typeof x !== 'object'))
})

test('the blind plans of a tournament', () => {
  const plan = (over) => structureOf(validateConfig({ mode: 'tournament', ...over })), rows = (s) => s.levels.map((l) => [l.small, l.big, l.ante, l.hands]), standard = TS.preset('standard-hands').levels, turbo = TS.preset('turbo-hands').levels
  for (const [ante, kind, chips] of [['each', 'individual', 10], ['big', 'big-blind', 100], ['none', 'none', 0]]) { const s = plan({ ante }); assert.deepEqual([rows(s), s.anteType, s.progression, s.startingStack], [[[50, 100, chips, undefined]], kind, 'fixed', 2500]) }
  assert.deepEqual(rows(plan({ blinds: 'rising' })), standard.map((l) => [l.small, l.big, l.ante, 8])); assert.deepEqual(rows(plan({ blinds: 'turbo', levelHands: 3 })), turbo.map((l) => [l.small, l.big, l.big / 10, 3]))
  for (const blinds of ['rising', 'turbo']) { const base = blinds === 'rising' ? standard : turbo; assert.deepEqual(rows(plan({ blinds, ante: 'big', levelHands: 200 })), base.map((l) => [l.small, l.big, l.big, 200])); assert.deepEqual(rows(plan({ blinds, ante: 'none' })), base.map((l) => [l.small, l.big, 0, 8])); assert.equal(plan({ blinds }).progression, 'hands'); assert.deepEqual(rows(plan({ blinds }))[0].slice(0, 2), [50, 100]) }
  assert.deepEqual(rows(plan(own())), [[10, 20, 2, 3], [20, 40, 4, 5]]); assert.deepEqual(rows(plan(own({ ante: 'none' }))), [[10, 20, 0, 3], [20, 40, 0, 5]]); assert.equal(plan(own({ ante: 'big' })).anteType, 'big-blind')
  const one = plan(own({ levels: PLAN.slice(0, 1), stackBB: 30 })); assert.deepEqual([rows(one), one.progression, one.startingStack], [[[10, 20, 2, undefined]], 'fixed', 600])
  // every plan that can be chosen is one that the engine accepts, and the engine's presets are not changed by it
  for (const blinds of ['fixed', 'rising', 'turbo', 'own']) for (const ante of ['each', 'big', 'none']) assert.equal(TS.validateStructure(plan({ blinds, ante, levels: PLAN })).ok, true, blinds + ' ' + ante)
  assert.deepEqual(TS.preset('standard-hands').levels, standard); assert.deepEqual(TS.preset('turbo-hands').levels, turbo)
})

test('starting stacks in chips, and prizes in hundredths of a percent', () => {
  const stacks = (c) => stacksOf(validateConfig(c)), prizes = (c) => { const p = payoutsOf(validateConfig({ mode: 'tournament', ...c })); return p && TS.prizeAmounts(p) }
  assert.deepEqual(stacks({ seats: 3 }), [2500, 2500, 2500]); assert.deepEqual(stacks({ seats: 2, stacks: [2.1, 33.33] }), [210, 3333]); assert.deepEqual(stacks(own({ seats: 2 })), [500, 500]); assert.deepEqual(stacks(own({ seats: 2, stacks: [10, 12.5] })), [200, 250])
  assert.deepEqual(stacks({ mode: 'practice', blinds: 'own', levels: PLAN, seats: 2 }), [2500, 2500]); assert.deepEqual(stacks({ mode: 'cash', stackBB: 1000, seats: 2 }), [100000, 100000])
  assert.deepEqual([prizes({}), prizes({ payouts: 'top2' }), prizes({ payouts: 'top3' }), prizes({ payouts: 'top4' })], [null, [6500, 3500], [5000, 3000, 2000], [4000, 3000, 2000, 1000]])
  assert.deepEqual([prizes({ payouts: 'own', prizes: [100] }), prizes({ payouts: 'own', prizes: [99.99, 0.01] }), prizes({ payouts: 'own', prizes: [33.34, 33.33, 33.33] }), prizes({ payouts: 'own', prizes: new Array(8).fill(12.5) })], [null, [9999, 1], [3334, 3333, 3333], new Array(8).fill(1250)])
})

test('whatever is accepted can be played', () => {
  const luck = new Luck(2024), one = (...list) => list[luck.below(list.length)], stack = (mode) => one({ practice: 2.1, tournament: 10, cash: 5 }[mode], 25, { practice: 10000, tournament: 1000, cash: 1000 }[mode], 10 + luck.below(9900) / 10), counts = {}
  for (let i = 0; i < 900; i++) {
    const mode = one('practice', 'tournament', 'cash'), seats = 2 + luck.below(7), levels = []; let bb = 2, sb = 1
    for (let k = 1 + luck.below(5); k > 0; k--) { bb = Math.max(bb, one(bb, bb + 1, 2 * bb, 1 + luck.below(3000), 1e6)); sb = Math.min(bb, Math.max(sb, one(1, Math.ceil(bb / 2), bb))); levels.push({ sb, bb, ante: one(0, 1, Math.floor(bb / 10), bb - 1, bb), hands: one(1, 2, 200) }) }
    const input = { mode, seats, stackBB: stack(mode), stacks: one(null, Array.from({ length: seats }, () => stack(mode))), ante: one('each', 'big', 'none'), blinds: one('fixed', 'rising', 'turbo', 'own', 'own'), levels: one(null, levels, levels), levelHands: one(1, 2, 200), payouts: one('winner', 'top2', 'top3', 'top4', 'own'), prizes: one(null, [100], [70, 30], new Array(8).fill(12.5), [99.98, 0.01, 0.01]),
      straddle: one(true, false), rake: one(0, 0.1, 5, 10), rakeCap: one(0, 0.01, 3, 100), refill: one('broke', 'always'), you: one(true, false, false), solver: one('5.41', '5.41', '5.40', '5.39'), adapt: one('off', 'careful', 'normal', 'quick', 'own', 'own'), adaptZ: luck.below(101) / 20, adaptLeast: one(1, 2, 12, 1000), seed: null,
      players: one(null, Array.from({ length: seats }, () => one('solver', ...SOLVERS, ...Object.keys(STYLES)))), stage: one(null, null, null, { prizes: one([100], [60, 40], [50, 20, 10]), others: one([], [{ players: 5, stackBB: 20 }]) }) }
    const e = refusal(input); if (e) { sentence(input); counts.refused = (counts.refused || 0) + 1; continue }
    const g = game(input, { seed: 1 + i }); let n = 0
    for (let hands = 0; hands < 4 && g.deal() !== 'won'; hands++) while (g.playing) { const a = anything(g.t, luck), k = g.issue(++n, 0); assert.equal(think(k).choices.length > 0, true); if (g.yours) g.play(k, a.type, a.amount, 1); else g.commit(k, { reply: choose(k, a.type, a.amount) }, 1); JSON.stringify(g.view()); if (!g.playing && g.habits) { const q = g.reading(++n); g.learn(q, readBrain(q.wire)); JSON.stringify(g.known()) } }
    assert.ok(g.audited.hands > 0); counts[mode] = (counts[mode] || 0) + 1; if (g.config.stage) counts.stage = (counts.stage || 0) + 1; if (g.habits?.hands) counts.known = (counts.known || 0) + 1
  }
  assert.ok(counts.practice > 100 && counts.tournament > 60 && counts.cash > 100 && counts.stage > 5 && counts.known > 100, JSON.stringify(counts))
})
