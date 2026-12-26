'use strict'
// Solver 5.41 (docs/design-6.14.md 1, SPEC.md 4.1): what it is asked in every kind of game, and how strictly its answer is checked.
const test = require('node:test'), assert = require('node:assert/strict')
const D = require('../../app/service/decision.js'), { STYLES } = require('../../app/service/config.js')
const { BUILD, parts, replay, think, readBrain, choose, game, Luck, anything, proofs, needs, realSolver } = require('./helpers.js')

const code = (fn) => { try { fn() } catch (e) { return e.name === 'Refusal' ? e.code : e.stack } return 'accepted' }, sum = (list) => list.reduce((a, b) => a + b, 0)
const GARBAGE = [null, undefined, {}, [], 'x', '', -1, 0.5, NaN, Infinity, true, false, 1e308, [null]]
const STAGE = { prizes: [40, 25, 12.5], others: [{ players: 9, stackBB: 12.5 }, { players: 1, stackBB: 0.1 }] }
/** Tables of every kind, also with players who decide in other ways. */
const KINDS = [
  { seats: 8 }, { seats: 5, ante: 'big', stackBB: 12, adapt: 'off' }, { seats: 2, ante: 'none', stackBB: 40, adapt: 'quick' }, { seats: 4, stacks: [3, 25, 100, 2.1] }, { seats: 6, stage: STAGE },
  { mode: 'tournament', seats: 6, stackBB: 15, blinds: 'turbo', payouts: 'top3', adapt: 'own', adaptZ: 0, adaptLeast: 1 }, { mode: 'tournament', seats: 7, ante: 'big', stackBB: 20, blinds: 'rising', players: ['solver', ...Object.keys(STYLES).slice(0, 5), '5.40'] },
  { mode: 'cash', seats: 6, stackBB: 30, straddle: true, rake: 5, rakeCap: 3, players: ['5.41', 'shoves', 'folds', 'raises', 'big', 'solver'] }, { mode: 'cash', seats: 3, ante: 'none', stacks: [5, 200, 40], refill: 'always', rake: 2.5 },
]
/** Visits every decision of many hands at such tables. visit gets the table, a number and its settings. */
function games(hands, visit) {
  let id = 0
  KINDS.forEach((config, k) => {
    const g = game(config, { seed: 100 + k }), luck = new Luck(k + 1)
    while (g.handNo < hands) {
      if (g.deal() === 'won') continue
      while (g.playing) { visit(g, ++id, config); const a = anything(g.t, luck), ticket = g.issue(++id, 0); g.commit(ticket, { reply: choose(ticket, a.type, a.amount) }, 1) }
      const last = g.reading(++id); if (last) g.learn(last, readBrain(last.wire))
    }
  })
}

// ------------------------------------------------------------------ the question

test('the question of 5.41, word by word', () => {
  const NORMAL = 'adapt 3 1 150 12', eight = (...list) => [...list, 0, 0, 0, 0, 0, 0, 0, 0].slice(0, 8).join(' ')
  const cases = [      // what the settings say, the numbers of the table after roll and seed, the chips, and what follows after the hand
    [{}, '50 100 10 0 0 0 0', eight(...new Array(8).fill(2500)), NORMAL],
    [{ seats: 2, ante: 'none', stackBB: 10000, adapt: 'off' }, '50 100 0 0 0 0 0', eight(1000000, 1000000), ''],
    [{ seats: 3, ante: 'big', stacks: [2.1, 33.33, 100], adapt: 'careful' }, '50 100 100 1 0 0 0', eight(210, 3333, 10000), 'adapt 3 1 250 30'],
    [{ seats: 3, adapt: 'quick' }, '50 100 10 0 0 0 0', eight(2500, 2500, 2500), 'adapt 3 1 75 5'], [{ seats: 3, adapt: 'own', adaptZ: 0.15, adaptLeast: 1000 }, '50 100 10 0 0 0 0', eight(2500, 2500, 2500), 'adapt 3 1 15 1000'],
    [{ seats: 4, stage: STAGE }, '50 100 10 0 0 0 0', eight(2500, 2500, 2500, 2500), 'prizes 3 4000 2500 1250 field 4 1250 9 10 1 ' + NORMAL], [{ seats: 4, stage: { prizes: [100], others: [] }, adapt: 'off' }, '50 100 10 0 0 0 0', eight(2500, 2500, 2500, 2500), 'prizes 1 10000'],
    [{ mode: 'tournament', seats: 6, payouts: 'winner' }, '50 100 10 0 0 0 0', eight(...new Array(6).fill(2500)), NORMAL], [{ mode: 'tournament', seats: 6, payouts: 'top3', ante: 'big' }, '50 100 100 1 0 0 0', eight(...new Array(6).fill(2500)), 'prizes 3 5000 3000 2000 ' + NORMAL],
    [{ mode: 'tournament', seats: 3, stacks: [10, 20, 30], blinds: 'own', levels: [{ sb: 7, bb: 20, ante: 3, hands: 5 }], payouts: 'own', prizes: [62.5, 37.5] }, '7 20 3 0 0 0 0', eight(200, 400, 600), 'prizes 2 6250 3750 ' + NORMAL],
    [{ mode: 'cash', seats: 5, stackBB: 100, straddle: true, rake: 5, rakeCap: 3 }, '50 100 10 0 200 50 300', eight(...new Array(5).fill(10000)), NORMAL],
    ...Object.entries(STYLES).map(([style, number]) => [{ seats: 3, players: ['solver', '5.40', '5.39'].map(() => style), stage: { prizes: [70, 30], others: [] } }, '50 100 10 0 0 0 0', eight(2500, 2500, 2500), 'prizes 2 7000 3000 style 1 ' + number]),
  ]
  for (const [config, numbers, chips, more] of cases) {
    const g = game(config); g.deal(); const { wire, luck, args } = g.question(77), { dealer, actor } = g.t, own = g.t.players[actor].cards.join(' ')
    assert.equal(wire, ['hand 24 77 ' + luck.roll + ' ' + luck.seed, numbers, dealer, actor, chips, own, '0 0', ...(more ? [more] : [])].join(' '), JSON.stringify(config)); assert.deepEqual(args, ['--live541'])
  }
  // cards on the board and what has been done so far
  const g = game({ seats: 3, stackBB: 50 }, { seed: 4 }), did = [['raise', 250], ['call', 0], ['call', 0], ['check', 0], ['raise', 400]]; g.deal(); for (const [type, amount] of did) { const k = g.issue(1, 0); g.commit(k, { reply: choose(k, type, amount) }, 1) }
  const { hand } = parts(g.question(5, { also: 1200, effort: 3 }).wire); assert.deepEqual([hand.length, hand.slice(22, 26), hand.slice(26)], [24 + 3 + 10, [3, ...g.t.board], [5, 2, 250, 1, 0, 1, 0, 1, 0, 2, 400]])
  assert.match(g.question(5, { also: 1200, effort: 3 }).wire, / adapt 3 1 150 12 also 1 1200 effort 1 3$/); assert.match(g.question(5, { also: 1, effort: 0 }).wire, / also 1 1 effort 1 0$/)
})

test('what is known about the others reaches 5.41, and nothing about the player himself; the other versions and the practice opponents are told nothing', () => {
  let told = 0, silent = 0
  games(12, (g, id, config) => {
    const { seats } = g.habits || { seats: [] }, q = g.question(id), { version, style } = g.sits(g.t.actor); assert.deepEqual([q.version, q.style || undefined], [version, style])
    if (version !== '5.41') { assert.ok(!/[a-z]/.test(q.wire)); return void silent++ }
    const { seen, adapt } = parts(q.wire); if (config.adapt === 'off' || style) { assert.deepEqual([seen, adapt], [{}, undefined]); return void silent++ }
    assert.deepEqual(Object.keys(seen).map(Number), seats.flatMap((x, seat) => x && seat !== g.t.actor ? [seat] : [])); for (const [seat, numbers] of Object.entries(seen)) { assert.deepEqual(numbers, seats[seat].seen); told++ }
  })
  assert.ok(told > 1500 && silent > 300, [told, silent].join())
})

test('the cards of the other players never reach 5.41, and neither does the deck', () => {
  let looked = 0, read = 0
  const swapped = (t, keep, luck, fn) => {
    const own = t.players.map((p) => p.cards), { deck } = t, free = Array.from({ length: 52 }, (_, i) => i).filter((c) => !t.board.includes(c) && !keep.some((i) => own[i].includes(c))); let at = luck
    t.players.forEach((p, i) => { if (!keep.includes(i) && p.cards.length) p.cards = [free[at++ % free.length], free[at++ % free.length]] }); t.deck = deck.slice().reverse()
    try { return fn() } finally { t.players.forEach((p, i) => { p.cards = own[i] }); t.deck = deck }
  }
  games(20, (g, id) => {
    if (g.sits(g.t.actor).version !== '5.41') return
    const me = g.t.actor, before = g.question(id).wire, after = swapped(g.t, [me], id, () => g.question(id)); assert.equal(after.wire, before); assert.deepEqual(after.view.hero, g.t.players[me].cards); looked++
  })
  // what a finished hand says about the players: only the cards that everybody has seen at the end
  for (const config of KINDS.filter((c) => c.adapt !== 'off')) for (let seed = 1; seed <= 25; seed++) {
    const g = game(config, { seed }), luck = new Luck(seed); g.deal(); while (g.playing) { const a = anything(g.t, luck), k = g.issue(1, 0); g.commit(k, { reply: choose(k, a.type, a.amount) }, 1) }
    const { shown = [] } = parts(g.reading(1).wire), open = g.t.players.flatMap((p, i) => p.folded || !g.result.showdown ? [] : [i]), secret = g.t.players.flatMap((p, i) => open.includes(i) ? [] : p.cards)
    assert.deepEqual(shown.filter((_, i) => i % 3 === 0), open); assert.ok(shown.every((c, i) => i % 3 === 0 || !secret.includes(c))); assert.deepEqual(parts(g.reading(1).wire).hand.slice(20, 22), [-1, -1]); read += secret.length > 0
  }
  assert.ok(looked > 1000 && read > 100, [looked, read].join())
})

test('a choice to value too: to call or a raise; it changes nothing else, and more than anybody can match is the same bet', () => {
  let calls = 0, raises = 0, marks = 0, rich = 0
  games(12, (g, id) => {
    if (g.sits(g.t.actor).style) return
    const l = g.t.legal(), plain = g.question(id, { version: '5.41' }), most = Math.max(l.minRaiseTo, ...g.t.players.map((p, i) => i === g.t.actor || p.folded || !p.stack ? 0 : p.stack + p.bet)), was = g.read(plain, think(plain))
    for (const also of [...(l.canCheck ? [] : [1]), ...(l.canRaise ? new Set([Math.min(l.minRaiseTo, l.maxRaiseTo), l.maxRaiseTo - 1 >= l.minRaiseTo ? l.maxRaiseTo - 1 : l.maxRaiseTo, l.maxRaiseTo]) : [])]) {
      const q = g.question(id, { version: '5.41', also }), asked = also === 1 ? 1 : Math.min(also, most), { also: told, ...rest } = parts(q.wire); assert.deepEqual([told, rest], also === l.maxRaiseTo && also === 1 ? [told, rest] : [[asked], parts(plain.wire)]); assert.deepEqual(q.luck, plain.luck)
      if (asked < also) rich++; also === 1 ? calls++ : raises++
      const r = think(q), d = g.read(q, r), mine = d.choices.filter((x) => also === 1 ? x.type === 'call' : x.type === 'raise' && x.amount === also); assert.equal(mine.length, 1); assert.ok(Number.isFinite(mine[0].value)); assert.equal(d.choices.some((x) => x.type === 'raise' && x.amount > most && x.amount !== also), false)
      const marked = r.choices.map((x) => x.also === true); for (const list of [d.choices, D.shown({ ...d, bb: 100, cards: [], board: [] }).choices]) assert.deepEqual(list.map((x) => x.also === true), marked, 'the mark reaches the page'); marks += marked.includes(true)
      assert.equal(d.type + (d.amount === also ? asked : d.amount), was.type + was.amount, 'what is valued too changes nothing in what is chosen'); assert.ok(d.choices.some((x) => x.type === d.type && x.amount === d.amount))
    }
  })
  assert.ok(calls > 200 && raises > 400 && marks > 50 && rich > 50, [calls, raises, marks, rich].join())
})

// ------------------------------------------------------------------ the answer

test('a good answer of 5.41 is accepted and described completely', () => {
  const met = {}, count = (k) => { met[k] = (met[k] || 0) + 1 }
  games(40, (g, id, config) => {
    if (g.sits(g.t.actor).version !== '5.41') return
    const q = g.question(id), r = think(q), d = g.read(q, r), me = g.t.players[g.t.actor], live = g.t.players.map((p, i) => i).filter((i) => !g.t.players[i].folded && i !== g.t.actor), prize = !!config.stage || config.payouts === 'top3', { style } = q
    assert.equal(d.paid, D.paidFor(r.type, r.amount, q.view)); assert.equal(d.allIn, d.paid > 0 && d.paid === me.stack)
    assert.deepEqual({ ...d, paid: 0, allIn: 0 }, { type: r.type, amount: r.amount, paid: 0, allIn: 0, samples: r.samples, close: !style && r.choices.filter((x) => x.share >= 250).length > 1, value: style ? null : r.choices.find((x) => x.type === r.type && x.amount === r.amount).value, se: r.se, solverMs: 12.5, utility: prize ? 'ICM' : 'chips', exact: r.method === 'exact',
      mode: '5.41', learned: r.learned, choices: r.choices.map(({ type, amount, value, share, learned, se, noise }) => ({ type, amount, value: style ? null : value, share, learned, se, noise })), assumed: style ? [] : live.map((seat) => ({ seat, permille: r.assumed[seat] })),
      method: r.method, gap: Math.max(0, r.gap), adapted: r.adapted, ...(prize ? { risk: r.risk } : {}), ...(style ? { style } : {}) })
    count(d.method); count(d.type); if (d.allIn) count('allIn'); if (d.close) count('close'); if (!d.learned) count('unknown'); if (d.adapted.length) count('adapted'); if (d.risk > 1) count('risk'); if (d.choices.length > 12) count('many'); if (r.gap < 0) count('below')
  })
  for (const [what, least] of Object.entries({ played: 500, solved: 40, exact: 20, style: 200, raise: 100, allIn: 30, close: 50, unknown: 100, adapted: 100, risk: 100, many: 100, below: 1 })) assert.ok(met[what] >= least, what + ': ' + JSON.stringify(met))
})

/** Somebody has raised and somebody has given up: fold, call and raises are possible. wanted: the answer must be like this. */
function facing(config, wanted, seed = 1) {
  const g = game({ seats: 6, stackBB: 50, adapt: 'own', adaptZ: 0, adaptLeast: 1, ...config }, { seed })
  g.deal(); while (g.playing) { const k = g.issue(1, 0); g.commit(k, { reply: choose(k, g.t.legal().canCheck ? 'check' : 'call') }, 1) } const last = g.reading(1); if (last) g.learn(last, readBrain(last.wire))      // one hand to get to know the others
  g.deal(); for (const [type, amount] of [['raise', 250], ['fold', 0]]) { const k = g.issue(1, 0); g.commit(k, { reply: choose(k, type, amount) }, 1) }
  const q = g.question(5), good = think(q); return wanted(good, q) ? { g, q, good } : facing(config, wanted, seed + 1)
}

test('every kind of unusable answer of 5.41 is refused with the right reason', () => {
  // not "call": this choice is taken away below, and an answer without the choice that was drawn is refused for another reason
  const { g, q, good } = facing({}, (r) => r.method === 'played' && r.type !== 'call' && r.adapted.length > 1 && r.choices.length > 6 && r.choices.length < 20), { minRaiseTo, maxRaiseTo } = q.view.legal, me = q.view.seat, out = q.view.rows.findIndex((r) => r[3] && r[2] > 0), rival = q.view.rows.findIndex((r, i) => !r[3] && i !== me)
  const change = (i, over) => ({ ...good, choices: good.choices.map((x, k) => k === i ? { ...x, ...over } : x) }), assumed = (seat, x) => ({ ...good, assumed: good.assumed.map((y, i) => i === seat ? x : y) }), free = Array.from({ length: 40 }, (_, i) => minRaiseTo + 7 + i).filter((x) => !good.choices.some((c) => c.amount === x))
  const only = (over) => ({ ...good, type: over.type, amount: over.amount, choices: [...good.choices.map((x) => ({ ...x, share: 0 })), { value: 9, share: 1000, se: 1, learned: 0, ...over }] }), extra = (...more) => ({ ...good, choices: [...good.choices, ...more] }), other = good.choices.find((x) => (x.type !== good.type || x.amount !== good.amount) && x.share > 0)
  const more = (n) => extra(...free.slice(0, n - good.choices.length).map((amount) => ({ type: 'raise', amount, value: 1, share: 0, se: 1, learned: 0 })))
  assert.ok(good.choices[0].type === 'fold' && good.choices[1].type === 'call' && other && out >= 0 && rival >= 0)
  const cases = [
    ['bad-reply', null], ['bad-reply', undefined], ['bad-reply', []], ['bad-reply', 'text'], ['bad-reply', 7],
    ['wrong-solver', { ...good, build: '0000000000000000' }], ['wrong-solver', { ...good, build: undefined }], ['wrong-solver', { ...good, id: 6 }], ['wrong-solver', { ...good, id: '5' }],
    ['wrong-solver', { ...good, mode: '5.40' }], ['wrong-solver', { ...good, mode: undefined }], ['wrong-solver', { ...good, roll: (good.roll + 1) % 1000 }], ['wrong-solver', { ...good, roll: undefined }], ['wrong-solver', { ...good, roll: String(good.roll) }],
    ...['se', 'ms', 'samples', 'unknown'].flatMap((k) => [NaN, -1, null, undefined, '4096', Infinity].map((x) => ['bad-reply', { ...good, [k]: x }])), ['bad-reply', { ...good, unknown: 1.01 }], ...[NaN, null, undefined, '0'].map((gap) => ['bad-reply', { ...good, gap }]),
    ['bad-reply', { ...good, utility: 'ICM' }], ['bad-reply', { ...good, utility: undefined }], ['bad-reply', { ...good, risk: 1.2 }], ['bad-reply', { ...good, risk: null }], ['bad-reply', { ...good, learned: undefined }], ['bad-reply', { ...good, learned: 1 }],
    // the way it was calculated has to fit the situation and the number of hands
    ...[0, 1023.5, 16385, 65536].map((samples) => ['unsupported', { ...good, samples }]), ['unsupported', { ...good, gap: 0.01 }], ...[['learned', 0], ['exact', 0], ['solved', 80], ['style', 0], ['guessed', 1024], [undefined, 1024], ['played', 0]].map(([method, samples]) => ['unsupported', { ...good, method, samples }]),
    ['bad-reply', { ...good, choices: [] }], ['bad-reply', { ...good, choices: undefined }], ['bad-reply', { ...good, choices: {} }], ['bad-reply', more(25)], ['bad-reply', { ...good, choices: [null] }], ['bad-reply', extra(good.choices[0])],
    ['bad-reply', change(1, { value: Infinity })], ['bad-reply', change(1, { value: undefined })], ['bad-reply', change(0, { value: '0' })], ...[NaN, -1, undefined, null, '1'].map((se) => ['bad-reply', change(1, { se })]), ...[NaN, -1, -1e-9, Infinity, null, '1', false].map((noise) => ['bad-reply', change(1, { noise })]), ...[-1, 1001, 0.5, undefined, null, '1'].map((learned) => ['bad-reply', change(1, { learned })]),
    ['bad-reply', change(0, { share: good.choices[0].share + 1 })], ['bad-reply', change(0, { share: good.choices[0].share - 1 })], ['bad-reply', change(0, { share: undefined })], ['bad-reply', change(0, { share: String(good.choices[0].share) })],
    ['bad-reply', { ...good, choices: good.choices.map((x, i) => ({ ...x, share: i < 2 ? x.share + (i ? 0.5 : -0.5) : x.share })) }], ['bad-reply', { ...good, choices: good.choices.map((x, i) => ({ ...x, share: [1200, -200][i] ?? 0 })) }],
    ['bad-reply', { ...good, type: other.type, amount: other.amount }],                                       // possible, in the list, but not the one that was drawn
    ['illegal', only({ type: 'check', amount: 0 })], ['illegal', only({ type: 'raise', amount: minRaiseTo - 1 })], ['illegal', only({ type: 'raise', amount: maxRaiseTo + 1 })], ['illegal', only({ type: 'raise', amount: minRaiseTo + 0.5 })], ['illegal', only({ type: 'raise', amount: 0 })],
    ['illegal', only({ type: 'bet', amount: 700 })], ['illegal', { ...good, choices: [...good.choices.slice(1), { ...good.choices[0], amount: 100 }] }], ['illegal', { ...good, type: 'raise', amount: free[0] }], ['illegal', { ...good, type: undefined }],
    ['bad-reply', extra({ type: 'raise', amount: free[0], value: 1, share: 0, se: 0, learned: 0, also: true })], ['bad-reply', change(0, { also: true })], ['bad-reply', change(0, { also: false })],                 // nobody asked for it
    ['bad-reply', { ...good, assumed: undefined }], ['bad-reply', { ...good, assumed: good.assumed.slice(1) }], ['bad-reply', { ...good, assumed: [...good.assumed, -1] }], ['bad-reply', assumed(me, 500)], ['bad-reply', assumed(out, 500)], ['bad-reply', assumed(7, 0)],
    ['bad-reply', assumed(rival, -1)], ['bad-reply', assumed(rival, 1001)], ['bad-reply', assumed(rival, 2.5)], ['bad-reply', assumed(rival, null)],
    ...[undefined, null, 'x', {}, [me], [out], [7], [8], [-1], [String(good.adapted[0])], [good.adapted[0], good.adapted[0]], [null]].map((adapted) => ['bad-reply', { ...good, adapted }]),
  ]
  assert.equal(code(() => g.read(q, good)), 'accepted'); for (const [want, reply] of cases) assert.equal(code(() => g.read(q, reply)), want, JSON.stringify(reply))
  for (const fine of [only({ type: 'raise', amount: free[0] }), assumed(rival, 0), more(24), { ...good, adapted: [] }, { ...good, samples: 1024 }, { ...good, samples: 16384 }, { ...good, extra: 'later versions may say more' }, change(1, { noise: undefined }), change(1, { noise: 0 })]) assert.equal(code(() => g.read(q, fine)), 'accepted', JSON.stringify(fine))
  assert.equal('noise' in g.read(q, change(1, { noise: undefined })).choices[1], false, 'what was not told is not written down')
  // somebody nobody knows yet, or nobody may be adjusted to
  for (const over of [{ seen: [] }, { trust: null }]) assert.equal(code(() => D.check541(good, 5, q.view, { ...q, ...over })), 'bad-reply')

  // more is calculated when that was asked for, and never less than nothing
  for (const [effort, most] of [[0, 4096], [1, 8192], [2, 16384], [3, 65536], [4, 262144]]) { const q2 = g.question(5, { effort }), r = { ...think(q2), method: 'played' }; assert.equal(code(() => g.read(q2, { ...r, samples: most })), 'accepted'); assert.equal(code(() => g.read(q2, { ...r, samples: most + 1 })), 'unsupported') }

  // with a choice that is valued too
  for (const also of [1, free[0]]) {
    const q2 = g.question(5, { also }), fine = think(q2), last = fine.choices.at(-1), listed = also === 1, on = (over) => ({ ...fine, choices: fine.choices.map((x) => x === last ? { ...x, ...over } : x) }), its = listed ? { type: 'call', amount: 0 } : { type: 'raise', amount: also }
    assert.equal(code(() => g.read(q2, fine)), 'accepted'); assert.equal(last.also, listed ? undefined : true)
    assert.equal(code(() => g.read(q2, { ...fine, choices: fine.choices.filter((x) => x.type !== its.type || x.amount !== its.amount) })), 'bad-reply', 'it is missing')
    if (listed) continue
    const odd = g.read(q2, on({ rare: true })); assert.deepEqual([odd.choices, D.shown({ ...odd, bb: 100, cards: [], board: [] }).choices].map((l) => l.filter((x) => x.rare === true).map((x) => x.amount)), [[also], [also]], 'the mark reaches the page')
    assert.equal(code(() => g.read(q2, change(1, { rare: true }))), 'bad-reply', 'only for a raise that was asked for')
    for (const over of [{ rare: false }, { rare: 1 }, { share: 1 }, { share: undefined }, { also: 1 }, { amount: free[1] }, { also: undefined, share: 1 }]) assert.equal(code(() => g.read(q2, on(over))), 'bad-reply', JSON.stringify(over))
    assert.equal(code(() => g.read(q2, { ...fine, type: 'raise', amount: also })), 'bad-reply', 'what is only valued must not be chosen')
    assert.equal(code(() => g.read(q2, { ...fine, choices: [...fine.choices, { type: 'raise', amount: free[2], value: 1, share: 0, se: 0, learned: 0, also: true }] })), 'bad-reply'); assert.equal(code(() => g.read(q, { ...fine })), 'bad-reply', 'not asked for in this question')
  }
})

test('prizes, practice opponents and the ways of calculating: an answer must say what was asked', () => {
  const a = facing({ stage: { prizes: [60, 40], others: [] } }, (r) => r.method === 'played'), b = facing({}, (r) => r.method === 'played'); assert.equal(a.good.utility, 'ICM')
  assert.equal(code(() => a.g.read(a.q, a.good)), 'accepted'); assert.equal(code(() => a.g.read(a.q, { ...a.good, risk: 1 })), 'accepted'); for (const risk of [undefined, null, 0, -1, 0.9, NaN, Infinity, '1.2']) assert.equal(code(() => a.g.read(a.q, { ...a.good, risk })), 'bad-reply', 'risk ' + risk)
  assert.equal(code(() => a.g.read(a.q, { ...a.good, utility: 'chips', risk: undefined })), 'bad-reply'); assert.equal(code(() => a.g.read(a.q, { ...b.good, roll: a.good.roll })), 'bad-reply')

  const c = facing({ players: new Array(6).fill('wild') }, (r) => r.method === 'style'), { g, q, good } = c; assert.deepEqual([q.style, good.samples, good.adapted], ['wild', 0, []]); const d = g.read(q, good); assert.deepEqual([d.value, d.choices.map((x) => x.value), d.assumed, d.close, d.style], [null, d.choices.map(() => null), [], false, 'wild'])
  for (const over of [{ method: 'played', samples: 1024 }, { method: 'learned' }, { samples: 1 }]) assert.equal(code(() => g.read(q, { ...good, ...over })), 'unsupported', JSON.stringify(over)); for (const over of [{ assumed: b.good.assumed }, { adapted: [q.view.rows.findIndex((r, i) => !r[3] && i !== q.view.seat)] }, { assumed: [] }]) assert.equal(code(() => g.read(q, { ...good, ...over })), 'bad-reply', JSON.stringify(over))
  assert.equal(code(() => b.g.read(b.q, { ...b.good, method: 'style', samples: 0 })), 'unsupported', 'nobody asked for a practice opponent')

  // "exact" only for a call that ends the betting between two players, "solved" only on the river between two, one choice needs no calculation
  let exact = 0, solved = 0; for (let seed = 1; (exact < 3 || solved < 3) && seed < 3000; seed++) {
    const t = game({ seats: 2, stackBB: 10, adapt: 'off' }, { seed }), luck = new Luck(seed); t.deal()
    while (t.playing) {
      const k = t.question(1), r = think(k), ways = [['played', 1024], ['solved', 90], ['exact', 0], ['learned', 0]].map(([method, samples]) => code(() => t.read(k, { ...r, method, samples, gap: 0 }))), river = k.view.board.length === 5, end = r.choices.every((x) => x.type === 'fold' || x.type === 'call')
      assert.deepEqual(ways, ['accepted', river ? 'accepted' : 'unsupported', end ? 'accepted' : 'unsupported', 'unsupported'], JSON.stringify([k.view.board.length, r.choices])); exact += end; solved += river
      if (river) for (const [gap, want] of [[-0.0004, 'accepted'], [0.99, 'accepted'], [1.01, 'unsupported'], [-1.01, 'unsupported']]) assert.equal(code(() => t.read(k, { ...r, method: 'solved', samples: 90, gap })), want); if (river) assert.equal(t.read(k, { ...r, method: 'solved', samples: 90, gap: -0.0004 }).gap, 0)
      const x = anything(t.t, luck, 0), ticket = t.issue(1, 0); t.commit(ticket, { reply: choose(ticket, x.type, x.amount) }, 1)
    }
  }
  const one = { ...b.good, type: 'call', amount: 0, choices: [{ type: 'call', amount: 0, value: 0, share: 1000, se: 0, learned: 1000 }] }; assert.deepEqual([['learned', 0], ['learned', 1024], ['played', 1024]].map(([method, samples]) => code(() => b.g.read(b.q, { ...one, method, samples }))), ['accepted', 'unsupported', 'unsupported'])
})

test('the shares and the roll decide which choice counts', () => {
  const { q, good } = facing({}, (r) => r.method === 'played'), names = [['fold', 0], ['call', 0], ['raise', 500]]
  for (const [roll, shares, pick] of [[0, [1, 999, 0], 0], [1, [1, 999, 0], 1], [999, [1, 999, 0], 1], [0, [0, 0, 1000], 2], [499, [500, 250, 250], 0], [500, [500, 250, 250], 1], [749, [500, 250, 250], 1], [750, [500, 250, 250], 2], [999, [1000, 0, 0], 0]]) {
    const choices = names.map(([type, amount], i) => ({ type, amount, value: i, share: shares[i], se: 0, learned: 0 })), of = (k) => D.check541({ ...good, roll, type: names[k][0], amount: names[k][1], choices }, 5, q.view, { ...q, luck: { roll } })
    for (const k of [0, 1, 2]) assert.equal(code(() => of(k)), k === pick ? 'accepted' : 'bad-reply', JSON.stringify([roll, shares, k])); assert.equal(of(pick).close, shares.filter((x) => x >= 250).length > 1)
  }
})

test('whatever an answer contains, it is accepted or refused with a reason, never anything else', () => {
  const luck = new Luck(77), counts = { accepted: 0, refused: 0 }, CODES = ['bad-reply', 'wrong-solver', 'unsupported', 'illegal']
  games(8, (g, id) => {
    for (let i = 0; i < 12; i++) {
      const q = g.question(id), r = structuredClone(think(q)), junk = GARBAGE[luck.below(GARBAGE.length)], keys = Object.keys(r), k = keys[luck.below(keys.length)]
      if (luck.below(3)) r[k] = junk; else if (r[k] && typeof r[k] === 'object') { const at = luck.below(r[k].length), inner = r[k][at]; if (inner && typeof inner === 'object' && luck.below(4)) { const f = Object.keys(inner); inner[f[luck.below(f.length)]] = junk } else r[k][at] = junk } else continue
      const got = code(() => g.read(q, r)); if (got === 'accepted') { counts.accepted++; continue }
      counts.refused++; assert.ok(CODES.includes(got), got + ' for ' + k + ' in ' + JSON.stringify(r))
    }
  })
  assert.ok(counts.refused > 3000 && counts.accepted < counts.refused / 5, JSON.stringify(counts))
})

test('values are rounded, never to minus zero, and the page gets them in its units', () => {
  const { g } = facing({ stage: { prizes: [60, 40], others: [] } }, (r) => r.method === 'played'), k = g.issue(9, 0), r = think(k); r.choices.forEach((x, i) => { x.value = [12.34567, -0.0001, 7][i % 3]; x.se = 1.23456; x.noise = i && 0.98765 }); Object.assign(r, { se: 1.23456, risk: 1.23456 })
  const d = g.commit(k, { reply: r, waitMs: 3 }, 20), s = D.shown(d); assert.ok(d.choices.every((x, i) => Object.is(x.value, [12.346, 0, 7][i % 3]) && x.se === 1.235 && x.noise === (i && 0.988))); assert.equal(d.risk, 1.235)
  assert.deepEqual([s.id, s.by, s.mode, s.ms, s.waitMs, s.solverMs, s.evUnit, s.method, s.samples, s.risk, s.adapted, s.gap], [9, 'solver', '5.41', 20, 3, 12.5, 'prize', 'played', r.samples, 1.235, r.adapted, 0]); assert.equal(s.ev, d.value / 100)
  assert.deepEqual(s.choices, d.choices.map((x) => ({ type: x.type, amount: x.amount, ev: x.value / 100, share: x.share / 10, learned: x.learned / 10, se: x.se / 100, noise: x.noise / 100, chosen: x.type === r.type && x.amount === r.amount }))); assert.equal(s.style, undefined)
  // of a practice opponent only what he does and how often
  const w = facing({ players: new Array(6).fill('calls') }, () => true).g, t = w.issue(3, 0), o = D.shown(w.commit(t, { reply: think(t) }, 1)); assert.deepEqual([o.style, o.method, o.ev, o.choices.every((x) => x.ev === null && x.share > 0), o.assumed], ['calls', 'style', null, true, []])
})

test('the real solver 5.41 understands every question of these tables, and its answers pass the check', needs, async () => {
  const solver = await realSolver(), all = [], met = {}
  for (const config of KINDS) for (const you of [false, true]) {
    if (config.players?.[0] === '5.40') continue
    const g = game({ ...config, you }, { seed: 41 }), luck = new Luck(7); g.build = solver.build
    for (let n = 0, id = 0; n < 4; n++) {
      if (g.deal() === 'won') continue
      while (g.playing) {
        const also = g.t.legal().canRaise ? g.t.legal().maxRaiseTo : g.t.legal().canCheck ? 0 : 1, q = g.question(++id, g.yours ? { effort: 3, also } : {}), { reply } = await solver.decide({ wire: q.wire, version: q.version, deadline: performance.now() + 20000 }), d = g.read(q, reply); all.push(d); met[d.method || d.mode] = (met[d.method || d.mode] || 0) + 1
        const a = anything(g.t, luck, 2), k = g.issue(++id, 0); if (g.yours) g.play(k, a.type, a.amount, 1); else g.commit(k, { reply: { ...choose(k, a.type, a.amount), build: solver.build } }, 1)
      }
      const last = g.reading(++id); if (last) g.learn(last, await solver.ask({ args: ['--read541'], wire: last.wire, lane: 'play', deadline: performance.now() + 20000 }))
    }
  }
  assert.ok(all.length > 300 && met.played > 100 && met.solved > 3 && met.style > 30, JSON.stringify([all.length, met])); assert.ok(all.some((d) => d.adapted?.length)); assert.ok(sum(all.map((d) => d.choices.length)) / all.length > 3); solver.killAll()
})

test('all those questions described their tables', () => { assert.ok(proofs.count > 10000, 'only ' + proofs.count) })
