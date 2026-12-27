'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const D = require('../../app/service/decision.js'), { TournamentTable, ScriptedPolicy } = require('../../app/engine/sim-tournament.js'), EM = require('../../app/engine/engine.js')
const { BUILD, brain539, parse, replay, think, choose, situation, game: any, Luck, anything, proofs } = require('./helpers.js')

// What 5.41 is asked and how its answer is checked: newest.test.js. This file is about the two older versions, whose questions and answers stay as they are.
const game = (over = {}, o) => any({ solver: '5.40', ...over }, o)

const table = (seed, stack = 2500, seats = 8) => { const t = new TournamentTable(1, seed, seats, { persistentStacks: false }); t.setNextStacks(Array.isArray(stack) ? stack : new Array(seats).fill(stack)); return t }
const code = (fn) => { try { fn() } catch (e) { return e.name === 'Refusal' ? e.code : e.stack } return 'accepted' }
const OLD = { build: BUILD }, GARBAGE = [null, undefined, {}, [], 'x', '', -1, 0.5, NaN, Infinity, true, false, 1e308, [null]]

/** Visits many different situations. */
function situations(count, visit) {
  let n = 0
  for (let seed = 1; n < count; seed++) {
    const seats = seed % 3 === 0 ? 6 : 8, t = table(seed, Array.from({ length: seats }, (_, i) => 210 + (seed * 7919 + i * 104729) % (seed % 2 ? 1200 : 9000)), seats), p = new ScriptedPolicy(seed)
    t.startHand()
    while (t.status === 'playing' && n < count) { visit(t, ++n); const d = p.decide(t); t.execute(t.request(d.type, d.amount, 0), 0) }
  }
}

/** Tables of every kind, for the questions of 5.40. */
const KINDS = [
  { seats: 8 }, { seats: 5, ante: 'big', stackBB: 12 }, { seats: 2, ante: 'none', stackBB: 40 }, { seats: 4, stacks: [3, 25, 100, 2.1] },
  { mode: 'tournament', seats: 6, stackBB: 15, blinds: 'turbo', payouts: 'top3' }, { mode: 'tournament', seats: 7, ante: 'big', stackBB: 20, blinds: 'rising' },
  { mode: 'cash', seats: 6, stackBB: 30, straddle: true, rake: 5, rakeCap: 3 }, { mode: 'cash', seats: 3, ante: 'none', stacks: [5, 200, 40], refill: 'always', rake: 2.5 },
]
/** Visits every decision of many hands at such tables. */
function games(hands, visit) {
  let id = 0
  KINDS.forEach((config, k) => {
    const g = game(config, { seed: 100 + k }), luck = new Luck(k + 1)
    while (g.handNo < hands) { if (g.deal() === 'won') continue; while (g.playing) { visit(g, ++id, config); const a = anything(g.t, luck), ticket = g.issue(++id, 0); g.commit(ticket, { reply: choose(ticket, a.type, a.amount) }, 1) } }
  })
}

// ------------------------------------------------------------------ 5.39, as in 6.12

test('5.39 gets exactly the questions 6.10 asked', () => {
  let compared = 0
  for (const g of require('./fixtures/questions-6.10.json').games) {
    const t = new TournamentTable(g.table, g.seed, 8, { persistentStacks: false }); t.setNextStacks(new Array(8).fill(g.stack)); t.startHand()
    g.steps.forEach(([type, amount, wire], i) => {
      assert.equal(D.wire539(i + 1, D.capture(t)), wire, 'table ' + g.table + ' step ' + i); compared++
      t.execute(t.request(type, amount, 0), 0); if (t.status === 'complete') t.startHand()
    })
  }
  assert.equal(compared, 720)
})

test('the cards of the other players never reach the solver 5.39', () => {
  situations(400, (t, n) => {
    const before = D.wire539(n, D.capture(t)), me = t.actor, own = t.players.map((p) => p.cards)
    const free = Array.from({ length: 52 }, (_, i) => i).filter((c) => !own[me].includes(c) && !t.board.includes(c))
    t.players.forEach((p, i) => { if (i !== me && p.cards.length) p.cards = [free[(n + 2 * i) % free.length], free[(n + 2 * i + 1) % free.length]] })
    const after = D.wire539(n, D.capture(t)), text = JSON.stringify(D.capture(t))
    t.players.forEach((p, i) => { p.cards = own[i] })
    assert.equal(after, before)
    assert.deepEqual(JSON.parse(text).hero, own[me])
  })
})

test('"allowed" means the same as in the table rules, for every kind of action', () => {
  let agreed = 0, refused = 0
  situations(500, (t) => {
    const c = D.capture(t), l = c.legal, amounts = new Set([0, 1, c.currentBet, c.currentBet + 1, l.minRaiseTo - 1, l.minRaiseTo, l.minRaiseTo + 1, l.maxRaiseTo - 1, l.maxRaiseTo, l.maxRaiseTo + 1, l.minRaiseTo + 0.5])
    for (const type of ['fold', 'check', 'call', 'raise', 'bet']) for (const amount of amounts) {
      if (type !== 'raise' && amount !== 0) { assert.notEqual(D.illegal(type, amount, c), null); continue }
      const copy = Object.assign(Object.create(Object.getPrototypeOf(t)), structuredClone({ ...t, rng: null, pending: null, onHandComplete: null }))
      copy.rng = new EM.RNG(1); copy.pending = new Set(t.pending)
      let ok = true; try { copy.execute(copy.request(type, amount, 0), 0) } catch { ok = false }
      if (type === 'fold' && l.canCheck) ok = false                // the rules allow giving up for free, this app does not
      assert.equal(D.illegal(type, amount, c) === null, ok, type + ' ' + amount + ' ' + JSON.stringify(l)); ok ? agreed++ : refused++
      if (ok) assert.equal(D.paidFor(type, amount, c), copy.status === 'complete' ? D.paidFor(type, amount, c) : type === 'call' || type === 'raise' ? t.players[t.actor].stack - copy.players[t.actor].stack : 0)
    }
  })
  assert.ok(agreed > 1500 && refused > 4000, agreed + ' / ' + refused)
})

test('a good answer of 5.39 is accepted and described completely', () => {
  let raises = 0, allIns = 0
  situations(600, (t, n) => {
    const c = D.capture(t), w = D.wire539(n, c), d = D.check539(brain539(w), n, c, OLD)
    assert.equal(d.paid, D.paidFor(d.type, d.amount, c)); assert.equal(d.allIn, d.paid > 0 && d.paid === t.players[t.actor].stack)
    assert.deepEqual([d.mode, d.learned, d.assumed, d.choices.every((x) => x.share === null)], ['5.39', true, [], true])
    raises += d.type === 'raise'; allIns += d.allIn
  })
  assert.ok(raises > 50 && allIns > 10)
})

test('every kind of unusable answer of 5.39 is refused with the right reason', () => {
  const t = table(9); t.startHand()
  const c = D.capture(t), good = brain539(D.wire539(5, c)), { minRaiseTo, maxRaiseTo } = c.legal
  const choice = (over) => ({ ...good, type: over.type, amount: over.amount, choices: [...good.choices.map((x) => ({ ...x, value: -1 })).filter((x) => x.type !== over.type || x.amount !== over.amount), { value: 9, ...over }] })
  const cases = [
    ['bad-reply', null], ['bad-reply', []], ['bad-reply', 'text'], ['wrong-solver', { ...good, build: '0000000000000000' }], ['wrong-solver', { ...good, build: undefined }],
    ['wrong-solver', { ...good, id: 6 }], ['wrong-solver', { ...good, id: '5' }], ['bad-reply', { ...good, utility: 'ICM' }], ['bad-reply', { ...good, continueEV: NaN }], ['bad-reply', { ...good, se: -1 }], ['bad-reply', { ...good, ms: null }],
    ['unsupported', { ...good, samples: 16383 }], ['unsupported', { ...good, samples: 990, exact: true }], ['unsupported', { ...good, samples: 32768, extended: false }], ['unsupported', { ...good, samples: 16384, extended: true }], ['unsupported', { ...good, samples: undefined }],
    ['bad-reply', { ...good, choices: [] }], ['bad-reply', { ...good, choices: undefined }], ['bad-reply', { ...good, choices: new Array(9).fill(good.choices[0]) }], ['bad-reply', { ...good, choices: [null] }],
    ['bad-reply', { ...good, choices: good.choices.map((x) => ({ ...x, value: Infinity })) }], ['bad-reply', { ...good, choices: [...good.choices, good.choices[0]] }],
    ['illegal', choice({ type: 'check', amount: 0 })], ['illegal', choice({ type: 'raise', amount: minRaiseTo - 1 })], ['illegal', choice({ type: 'raise', amount: maxRaiseTo + 1 })], ['illegal', choice({ type: 'raise', amount: minRaiseTo + 0.5 })],
    ['illegal', choice({ type: 'bet', amount: 300 })], ['illegal', choice({ type: 'call', amount: 100 })], ['illegal', { ...good, type: 'raise', amount: minRaiseTo + 7 }], ['illegal', { ...good, type: undefined }],
    ['bad-reply', { ...good, choices: good.choices.map((x) => ({ ...x, value: x.type === good.type && x.amount === good.amount ? 1 : 2 })) }],
  ]
  assert.equal(code(() => D.check539(good, 5, c, OLD)), 'accepted')
  for (const [want, reply] of cases) assert.equal(code(() => D.check539(reply, 5, c, OLD)), want, JSON.stringify(reply))
  assert.equal(code(() => D.check539(choice({ type: 'raise', amount: minRaiseTo + 33 }), 5, c, OLD)), 'accepted')
})

test('5.39: the river between two players must be counted completely', () => {
  let seen = 0
  for (let seed = 1; seed <= 150; seed++) {
    const t = table(seed, 4000, 2 + seed % 3); t.startHand()
    while (t.status === 'playing') {      // everybody calls and checks; from the turn on only two players are left
      const c = D.capture(t), n = seed * 100 + t.actions, live = c.rows.filter((r) => !r[3]).length, good = brain539(D.wire539(n, c))
      if (c.board.length === 5 && live === 2) {
        seen++; assert.equal(good.samples, 990)
        assert.equal(code(() => D.check539(good, n, c, OLD)), 'accepted')
        for (const wrong of [{ exact: false, samples: 16384 }, { samples: 991 }, { samples: 0 }, { samples: 16384 }]) assert.equal(code(() => D.check539({ ...good, ...wrong }, n, c, OLD)), 'unsupported')
      }
      const l = t.legal(), type = t.street === 'turn' && live > 2 && !l.canCheck ? 'fold' : l.canCheck ? (t.street === 'turn' && live > 2 && l.canRaise ? 'raise' : 'check') : 'call'
      t.execute(t.request(type, type === 'raise' ? l.minRaiseTo : 0, 0), 0)
    }
  }
  assert.ok(seen > 200, 'only ' + seen)
})

test('prizes are passed on and must be used, by 5.39 and by 5.40', () => {
  const t = table(4); t.startHand()
  const prizes = [5000, 3000, 2000, 0, 0, 0, 0, 0], c = D.capture(t), w = D.wire539(1, c, prizes)
  assert.deepEqual(parse(w).prizes, prizes); assert.deepEqual(parse(D.wire539(1, c)).prizes, new Array(8).fill(0))
  assert.equal(code(() => D.check539(brain539(w), 1, c, { ...OLD, prizes })), 'accepted'); assert.equal(code(() => D.check539(brain539(w), 1, c, OLD)), 'bad-reply'); assert.equal(code(() => D.check539(brain539(D.wire539(1, c)), 1, c, { ...OLD, prizes })), 'bad-reply')
  const a = game({ mode: 'tournament', payouts: 'top3' }), b = game({ mode: 'tournament' }); a.deal(); b.deal(); const qa = a.question(1), qb = b.question(1)
  assert.deepEqual(replay(qa.wire).prizes, prizes); assert.deepEqual(replay(qb.wire).prizes, new Array(8).fill(0))
  assert.equal(code(() => a.read(qa, think(qa))), 'accepted'); assert.equal(code(() => a.read(qa, think(qb))), 'bad-reply'); assert.equal(code(() => b.read(qb, think(qa))), 'bad-reply')
})

test('no question when nobody has to act', () => { const t = table(3); assert.equal(code(() => D.capture(t)), 'not-playing'); assert.equal(code(() => game().question(1)), 'not-playing') })

// ------------------------------------------------------------------ 5.40: the question

test('the question of 5.40, field by field, for every kind of game', () => {
  const none = [0, 0, 0, 0, 0, 0, 0, 0], eight = (list) => [...list, ...none].slice(0, 8)
  const cases = [
    [{ seats: 8 }, { sb: 50, bb: 100, ante: 10, kind: 0, straddle: 0, rake: 0, cap: 0, chips: new Array(8).fill(2500), prizes: none }],
    [{ seats: 5, ante: 'big', stackBB: 2.1 }, { ante: 100, kind: 1, chips: eight([210, 210, 210, 210, 210]) }],
    [{ seats: 2, ante: 'none', stackBB: 10000 }, { ante: 0, kind: 0, chips: eight([1e6, 1e6]) }],
    [{ seats: 3, stacks: [2.1, 33.33, 100] }, { ante: 10, chips: eight([210, 3333, 10000]) }],
    [{ seats: 4, straddle: true, rake: 5, rakeCap: 3, payouts: 'top3', blinds: 'turbo', refill: 'always' }, { straddle: 0, rake: 0, cap: 0, sb: 50, bb: 100, prizes: none }],      // what belongs to another kind of game has no effect
    [{ mode: 'tournament', seats: 8, stackBB: 40, straddle: true, rake: 5, rakeCap: 3 }, { sb: 50, bb: 100, ante: 10, kind: 0, straddle: 0, rake: 0, cap: 0, chips: new Array(8).fill(4000), prizes: none }],
    [{ mode: 'tournament', seats: 6, ante: 'big', payouts: 'top2' }, { ante: 100, kind: 1, chips: eight(new Array(6).fill(2500)), prizes: eight([6500, 3500]) }],
    [{ mode: 'tournament', seats: 7, ante: 'none', payouts: 'top4' }, { ante: 0, kind: 0, chips: eight(new Array(7).fill(2500)), prizes: eight([4000, 3000, 2000, 1000]) }],
    [{ mode: 'tournament', seats: 3, stacks: [10, 20, 30], blinds: 'own', levels: [{ sb: 7, bb: 20, ante: 3, hands: 5 }], payouts: 'own', prizes: [62.5, 37.5] }, { sb: 7, bb: 20, ante: 3, kind: 0, chips: eight([200, 400, 600]), prizes: eight([6250, 3750]) }],
    [{ mode: 'tournament', seats: 2, stackBB: 10, blinds: 'own', levels: [{ sb: 1, bb: 2, ante: 1, hands: 5 }], ante: 'none' }, { sb: 1, bb: 2, ante: 0, chips: eight([20, 20]) }],
    [{ mode: 'cash', seats: 8, stackBB: 100, straddle: true, rake: 5, rakeCap: 3 }, { sb: 50, bb: 100, ante: 10, kind: 0, straddle: 200, rake: 50, cap: 300, chips: new Array(8).fill(10000), prizes: none }],
    [{ mode: 'cash', seats: 6, ante: 'none', rake: 0.1, rakeCap: 0.25, payouts: 'top3', blinds: 'turbo' }, { sb: 50, bb: 100, ante: 0, kind: 0, straddle: 0, rake: 1, cap: 25, prizes: none }],
    [{ mode: 'cash', seats: 3, stacks: [5, 7.77, 1000], rake: 10, rakeCap: 0 }, { rake: 100, cap: 0, chips: eight([500, 777, 100000]) }],
  ]
  for (const [config, want] of cases) {
    const g = game(config); g.deal(); const q = replay(g.question(77).wire)
    assert.deepEqual(Object.fromEntries(Object.keys(want).map((k) => [k, q[k]])), want, JSON.stringify(config))
    assert.deepEqual([q.id, q.dealer, q.seat, q.also, q.board.length, q.steps.length, q.street], [77, g.t.dealer, g.t.actor, 0, 0, 0, 'preflop']); assert.deepEqual(q.hero, g.t.players[g.t.actor].cards)
  }
})

test('the question follows the hand: board, actions in their order, the chips from before the hand', () => {
  let boards = new Set(), steps = 0, short = 0, straddled = 0
  let last = null, before = null
  games(40, (g, id) => {
    if (g !== last?.g || g.handNo !== last.hand) { last = { g, hand: g.handNo }; before = g.t.players.map((p) => p.stack + p.total) }       // no hand here is over before the first question
    const w = g.question(id).wire, q = replay(w), word = { fold: 0, check: 1, call: 1, raise: 2 }
    assert.deepEqual(q.steps, g.actions.map((a) => [word[a.type], a.type === 'raise' ? a.amount : 0])); assert.deepEqual(q.board, g.t.board)
    assert.deepEqual(q.chips, Array.from({ length: 8 }, (_, i) => before[i] || 0)); assert.equal(q.also, 0)
    boards.add(q.board.length); steps = Math.max(steps, q.steps.length); short += q.chips.filter((x) => x > 0).length < g.config.seats; straddled += q.rows.some((r) => r[1] === 200 && !q.steps.length) && q.straddle > 0
  })
  assert.deepEqual([...boards].sort(), [0, 3, 4, 5]); assert.ok(steps > 20 && short > 50 && straddled > 5, JSON.stringify([steps, short, straddled]))
})

test('the cards of the other players never reach the solver 5.40, and neither does the deck', () => {
  let looked = 0
  games(25, (g, id) => {
    const t = g.t, me = t.actor, before = g.question(id).wire, own = t.players.map((p) => p.cards), { deck } = t, free = Array.from({ length: 52 }, (_, i) => i).filter((c) => !own[me].includes(c) && !t.board.includes(c))
    t.players.forEach((p, i) => { if (i !== me && p.cards.length) p.cards = [free[(id + 2 * i) % free.length], free[(id + 2 * i + 1) % free.length]] }); t.deck = deck.slice().reverse()
    const after = g.question(id), view = JSON.stringify(after.view)
    t.players.forEach((p, i) => { p.cards = own[i] }); t.deck = deck
    assert.equal(after.wire, before); assert.deepEqual(JSON.parse(view).hero, own[me]); looked++
    assert.deepEqual(Object.keys(after.view).sort(), ['bb', 'board', 'currentBet', 'hero', 'legal', 'pot', 'rows', 'seat', 'street'])       // nothing else is handed on
  })
  assert.ok(looked > 1000, 'only ' + looked)
})

test('a choice to value too: none, to call, or a raise; it changes nothing else', () => {
  let calls = 0, raises = 0, marks = 0
  games(12, (g, id) => {
    const l = g.t.legal(), plain = g.question(id), at = (w) => { const x = w.split(' '); return x[31 + Number(x[22])] }
    for (const also of [...(l.canCheck ? [] : [1]), ...(l.canRaise ? [Math.min(l.minRaiseTo, l.maxRaiseTo), l.maxRaiseTo] : [])]) {
      if (also === 1 && l.canCheck) continue
      const q = g.question(id, { also }); assert.equal(at(q.wire), String(also)); assert.equal(situation(q.wire), situation(plain.wire)); assert.deepEqual(q.luck, plain.luck); assert.equal(q.wire.split(' ').length, plain.wire.split(' ').length)
      also === 1 ? calls++ : raises++
      const d = g.read(q, think(q)), mine = d.choices.find((x) => also === 1 ? x.type === 'call' : x.type === 'raise' && x.amount === also); assert.ok(mine && Number.isFinite(mine.value))
      const marked = think(q).choices.map((x) => x.also === true); for (const list of [d.choices, D.shown({ ...d, bb: 100, cards: [], board: [] }).choices]) assert.deepEqual(list.map((x) => x.also === true), marked, 'the mark reaches the page'); marks += marked.includes(true)
      assert.equal(d.type + d.amount, g.read(plain, think(plain)).type + g.read(plain, think(plain)).amount, 'what is valued too is never chosen')
    }
    assert.equal(at(plain.wire), '0')
  })
  assert.ok(calls > 200 && raises > 400 && marks > 50, [calls, raises, marks].join())
})

test('roll and seed follow from the seed, the table, the round, the hand and the number of actions before, and from nothing else', () => {
  const luck = (g) => { const { luck, wire } = g.question(1 + Math.floor(Math.random() * 1e6), { version: '5.40' }); assert.deepEqual(wire.split(' ').slice(1, 3), [String(luck.roll), String(luck.seed)]); return luck.roll + '/' + luck.seed }
  const go = (g, type) => { const k = g.issue(1, 0), l = g.t.legal(); g.commit(k, { reply: type === 'raise' ? choose(k, 'raise', Math.min(l.minRaiseTo, l.maxRaiseTo)) : choose(k, l.canCheck ? 'check' : type) }, 1) }
  const finish = (g) => { while (g.playing) go(g, 'fold') }
  // the same numbers although everything at the table is different
  const a = game({ seats: 8, stackBB: 25 }, { id: 3, seed: 9 }), b = game({ mode: 'cash', seats: 5, stackBB: 500, ante: 'none', rake: 5, solver: '5.39' }, { id: 3, seed: 9 }), seen = new Map(), all = []
  for (let hand = 1; hand <= 30; hand++) {
    a.deal(); b.deal(); assert.equal(a.handNo, b.handNo)
    for (let k = 0; a.playing && b.playing; k++) { const x = luck(a); assert.equal(x, luck(b)); assert.equal(x, luck(a)); assert.ok(!seen.has(x), 'hand ' + hand + ', action ' + k + ' repeats ' + seen.get(x)); seen.set(x, hand + '.' + k); go(a, 'call'); go(b, k % 2 ? 'raise' : 'call') }
    finish(a); finish(b)
  }
  // another seed, table or round: other numbers
  const first = (o, rounds = 0) => { const g = game({}, o); for (let i = 0; i < rounds; i++) g.renew(); g.deal(); return luck(g) }, base = first({ id: 3, seed: 9 })
  assert.ok(seen.has(base)); assert.equal(new Set([base, first({ id: 4, seed: 9 }), first({ id: 3, seed: 10 }), first({ id: 3, seed: 9 }, 1), first({ id: 3, seed: 9 }, 2)]).size, 5)
  // every number from 0 to 999 is equally likely
  for (let seed = 1; seed <= 400; seed++) { const g = game({ seats: 4 }, { seed }); g.deal(); while (g.playing) { all.push(g.question(1).luck); go(g, 'call') } }
  const tenth = new Array(10).fill(0); for (const x of all) { assert.ok(Number.isInteger(x.roll) && x.roll >= 0 && x.roll <= 999 && Number.isSafeInteger(x.seed) && x.seed >= 0); tenth[Math.floor(x.roll / 100)]++ }
  assert.ok(all.length > 5000 && tenth.every((n) => Math.abs(n - all.length / 10) < 5 * Math.sqrt(all.length * 0.09)), JSON.stringify(tenth)); assert.ok(new Set(all.map((x) => x.seed)).size > all.length - 5)
})

// ------------------------------------------------------------------ 5.40: the answer

test('a good answer of 5.40 is accepted and described completely', () => {
  let raises = 0, allIns = 0, close = 0, unknown = 0, never = 0
  games(40, (g, id, config) => {
    const q = g.question(id), r = think(q), d = g.read(q, r), me = g.t.players[g.t.actor], live = g.t.players.map((p, i) => i).filter((i) => !g.t.players[i].folded && i !== g.t.actor)
    assert.equal(d.paid, D.paidFor(r.type, r.amount, q.view)); assert.equal(d.allIn, d.paid > 0 && d.paid === me.stack)
    assert.deepEqual({ ...d, paid: 0, allIn: 0 }, { type: r.type, amount: r.amount, paid: 0, allIn: 0, samples: r.samples, close: r.close, value: r.choices.find((x) => x.type === r.type && x.amount === r.amount).value, se: 3.5, solverMs: 12.5, utility: config.payouts === 'top3' ? 'ICM' : 'chips', exact: false, mode: '5.40', learned: r.learned,
      choices: r.choices.map(({ type, amount, value, share }) => ({ type, amount, value, share })), assumed: live.map((seat) => ({ seat, permille: r.assumed[seat] })) })
    raises += d.type === 'raise'; allIns += d.allIn; close += d.close; unknown += !d.learned; never += d.choices.some((x) => x.share === 0)
  })
  assert.ok(raises > 100 && allIns > 30 && close > 50 && unknown > 100 && never > 50, JSON.stringify([raises, allIns, close, unknown, never]))
})

test('every kind of unusable answer of 5.40 is refused with the right reason', () => {
  // Somebody has raised and somebody has given up: fold, call and raises are possible. The first seed whose answer took the usual number of hands.
  const facing = (seed) => { const g = game({ seats: 6, stackBB: 50 }, { seed }); g.deal(); for (const [type, amount] of [['raise', 250], ['fold', 0]]) { const k = g.issue(1, 0); g.commit(k, { reply: choose(k, type, amount) }, 1) } return think(g.question(5)).extended ? facing(seed + 1) : g }
  const g = facing(1), q = g.question(5), good = think(q), { minRaiseTo, maxRaiseTo } = q.view.legal, me = q.view.seat, out = q.view.rows.findIndex((r) => r[3] && r[2] > 0), rival = q.view.rows.findIndex((r, i) => !r[3] && i !== me)
  const change = (i, over) => ({ ...good, choices: good.choices.map((x, k) => k === i ? { ...x, ...over } : x) }), assumed = (seat, x) => ({ ...good, assumed: good.assumed.map((y, i) => i === seat ? x : y) })
  const only = (over) => ({ ...good, type: over.type, amount: over.amount, choices: [...good.choices.map((x) => ({ ...x, share: 0 })), { value: 9, share: 1000, ...over }] }), extra = (...more) => ({ ...good, choices: [...good.choices, ...more] }), other = good.choices.find((x) => (x.type !== good.type || x.amount !== good.amount) && x.share > 0)
  assert.ok(good.choices.length >= 4 && good.choices[0].type === 'fold' && good.choices[1].type === 'call' && other && out >= 0 && rival >= 0)
  const cases = [
    ['bad-reply', null], ['bad-reply', undefined], ['bad-reply', []], ['bad-reply', 'text'], ['bad-reply', 7],
    ['wrong-solver', { ...good, build: '0000000000000000' }], ['wrong-solver', { ...good, build: undefined }], ['wrong-solver', { ...good, id: 6 }], ['wrong-solver', { ...good, id: '5' }],
    ['wrong-solver', { ...good, mode: '5.39' }], ['wrong-solver', { ...good, mode: undefined }], ['wrong-solver', { ...good, roll: (good.roll + 1) % 1000 }], ['wrong-solver', { ...good, roll: undefined }], ['wrong-solver', { ...good, roll: String(good.roll) }],
    ['bad-reply', { ...good, utility: 'ICM' }], ['bad-reply', { ...good, utility: undefined }], ['bad-reply', { ...good, se: NaN }], ['bad-reply', { ...good, se: -1 }], ['bad-reply', { ...good, ms: null }], ['bad-reply', { ...good, samples: undefined }], ['bad-reply', { ...good, samples: '4096' }], ['bad-reply', { ...good, samples: -4096 }],
    ['unsupported', { ...good, samples: 4095 }], ['unsupported', { ...good, samples: 0 }], ['unsupported', { ...good, samples: 16384 }], ['unsupported', { ...good, samples: 4096, extended: true }], ['unsupported', { ...good, samples: 32768, extended: true }],
    ['bad-reply', { ...good, learned: undefined }], ['bad-reply', { ...good, learned: 1 }], ['bad-reply', { ...good, extended: undefined }], ['bad-reply', { ...good, extended: 'no' }],
    ['bad-reply', { ...good, close: undefined }], ['bad-reply', { ...good, close: 1 }], ['bad-reply', { ...good, close: true }],                 // close means that it was looked at longer
    ['bad-reply', { ...good, choices: [] }], ['bad-reply', { ...good, choices: undefined }], ['bad-reply', { ...good, choices: {} }], ['bad-reply', { ...good, choices: new Array(9).fill(good.choices[0]) }], ['bad-reply', { ...good, choices: [null] }], ['bad-reply', extra(good.choices[0])],
    ['bad-reply', change(1, { value: Infinity })], ['bad-reply', change(1, { value: undefined })], ['bad-reply', change(0, { value: '0' })],
    ['bad-reply', change(0, { share: good.choices[0].share + 1 })], ['bad-reply', change(0, { share: good.choices[0].share - 1 })], ['bad-reply', change(0, { share: undefined })], ['bad-reply', change(0, { share: String(good.choices[0].share) })],
    ['bad-reply', { ...good, choices: good.choices.map((x, i) => ({ ...x, share: i < 2 ? x.share + (i ? 0.5 : -0.5) : x.share })) }], ['bad-reply', { ...good, choices: good.choices.map((x, i) => ({ ...x, share: [1200, -200][i] ?? 0 })) }],
    ['bad-reply', { ...good, type: other.type, amount: other.amount }],                                       // possible, in the list, but not the one that was drawn
    ['illegal', only({ type: 'check', amount: 0 })], ['illegal', only({ type: 'raise', amount: minRaiseTo - 1 })], ['illegal', only({ type: 'raise', amount: maxRaiseTo + 1 })], ['illegal', only({ type: 'raise', amount: minRaiseTo + 0.5 })], ['illegal', only({ type: 'raise', amount: 0 })],
    ['illegal', only({ type: 'bet', amount: 700 })], ['illegal', { ...good, choices: [...good.choices.slice(1), { ...good.choices[0], amount: 100 }] }], ['illegal', { ...good, type: 'raise', amount: minRaiseTo + 7 }], ['illegal', { ...good, type: undefined }],
    ['bad-reply', extra({ type: 'raise', amount: minRaiseTo + 7, value: 1, share: 0, also: true })], ['bad-reply', change(0, { also: true })], ['bad-reply', change(0, { also: false })],                 // nobody asked for it
    ['bad-reply', { ...good, assumed: undefined }], ['bad-reply', { ...good, assumed: good.assumed.slice(1) }], ['bad-reply', { ...good, assumed: [...good.assumed, -1] }], ['bad-reply', assumed(me, 500)], ['bad-reply', assumed(out, 500)], ['bad-reply', assumed(7, 0)],
    ['bad-reply', assumed(rival, -1)], ['bad-reply', assumed(rival, 1001)], ['bad-reply', assumed(rival, 2.5)], ['bad-reply', assumed(rival, null)],
  ]
  assert.equal(code(() => g.read(q, good)), 'accepted'); for (const close of [true, false]) assert.equal(g.read(q, { ...good, extended: true, samples: 16384, close }).close, close, 'looked at longer, for one reason or the other')
  for (const [want, reply] of cases) assert.equal(code(() => g.read(q, reply)), want, JSON.stringify(reply))
  assert.equal(code(() => g.read(q, only({ type: 'raise', amount: minRaiseTo + 33 }))), 'accepted'); assert.equal(code(() => g.read(q, assumed(rival, 0))), 'accepted')

  // with a choice that is valued too
  for (const also of [1, minRaiseTo + 7]) {
    const q2 = g.question(5, { also }), fine = think(q2), last = fine.choices.at(-1), listed = also === 1, on = (over) => ({ ...fine, choices: fine.choices.map((x) => x === last ? { ...x, ...over } : x) }), its = listed ? { type: 'call', amount: 0 } : { type: 'raise', amount: also }
    assert.equal(code(() => g.read(q2, fine)), 'accepted'); assert.equal(last.also, listed ? undefined : true)
    assert.equal(code(() => g.read(q2, { ...fine, choices: fine.choices.filter((x) => x.type !== its.type || x.amount !== its.amount) })), 'bad-reply', 'it is missing')
    if (listed) continue
    for (const over of [{ share: 1 }, { share: undefined }, { also: 1 }, { amount: also + 1 }, { also: undefined, share: 1 }]) assert.equal(code(() => g.read(q2, on(over))), 'bad-reply', JSON.stringify(over))
    assert.equal(code(() => g.read(q2, { ...fine, type: 'raise', amount: also })), 'bad-reply', 'what is only valued must not be chosen')
    assert.equal(code(() => g.read(q2, { ...fine, choices: [...fine.choices, { type: 'raise', amount: also + 5, value: 1, share: 0, also: true }] })), 'bad-reply'); assert.equal(code(() => g.read(q, { ...fine })), 'bad-reply', 'not asked for in this question')
  }
})

test('one choice needs no calculated hands; the shares and the roll decide which choice counts', () => {
  const g = game({ seats: 3 }); g.deal(); const q = g.question(1), base = think(q), list = (...shares) => { const names = [['fold', 0], ['call', 0], ['raise', 300]]; return shares.map((share, i) => ({ type: names[i][0], amount: names[i][1], value: i, share })) }
  const of = (roll, shares, pick) => { const c = list(...shares); return code(() => D.check({ ...base, roll, extended: false, close: false, samples: 4096, type: c[pick].type, amount: c[pick].amount, choices: c }, 1, q.view, { build: BUILD, luck: { roll } })) }
  for (const [roll, shares, pick] of [[0, [1, 999, 0], 0], [1, [1, 999, 0], 1], [999, [1, 999, 0], 1], [0, [0, 0, 1000], 2], [499, [500, 250, 250], 0], [500, [500, 250, 250], 1], [749, [500, 250, 250], 1], [750, [500, 250, 250], 2], [999, [1000, 0, 0], 0]])
    for (const k of [0, 1, 2]) assert.equal(of(roll, shares, k), k === pick ? 'accepted' : 'bad-reply', JSON.stringify([roll, shares, k]))
  const one = { ...base, type: 'call', amount: 0, extended: false, close: false, choices: [{ type: 'call', amount: 0, value: 0, share: 1000 }] }
  assert.equal(code(() => g.read(q, { ...one, samples: 0 })), 'accepted'); for (const samples of [1, 4096, 16384]) assert.equal(code(() => g.read(q, { ...one, samples })), 'unsupported')
})

test('whatever an answer contains, it is accepted or refused with a reason, never anything else', () => {
  const luck = new Luck(77), counts = { accepted: 0, refused: 0 }, CODES = ['bad-reply', 'wrong-solver', 'unsupported', 'illegal']
  games(6, (g, id) => {
    for (const version of ['5.40', '5.39']) for (let i = 0; i < 12; i++) {
      const q = g.question(id, { version }), r = structuredClone(think(q)), junk = GARBAGE[luck.below(GARBAGE.length)], keys = Object.keys(r), k = keys[luck.below(keys.length)]
      if (luck.below(3)) r[k] = junk; else if (r[k] && typeof r[k] === 'object') { const at = luck.below(r[k].length), inner = r[k][at]; if (inner && typeof inner === 'object' && luck.below(4)) { const f = Object.keys(inner); inner[f[luck.below(f.length)]] = junk } else r[k][at] = junk } else continue
      const got = code(() => g.read(q, r)); if (got === 'accepted') { counts.accepted++; continue }
      counts.refused++; assert.ok(CODES.includes(got), got + ' for ' + k + ' in ' + JSON.stringify(r))
    }
  })
  assert.ok(counts.refused > 3000 && counts.accepted < counts.refused / 5, JSON.stringify(counts))
})

test('what the page shows of a decision', () => {
  const g = game({ seats: 4 }); g.deal(); const k = g.issue(9, 0), r = think(k), d = g.commit(k, { reply: r, waitMs: 3 }, 20), s = D.shown(d)
  assert.deepEqual([s.id, s.by, s.mode, s.ms, s.waitMs, s.solverMs, s.evUnit, s.learned, s.exact], [9, 'solver', '5.40', 20, 3, 12.5, 'bb', r.learned, false]); assert.equal(s.ev, d.value / 100); assert.ok(!('best' in s) && !('loss' in s))
  assert.deepEqual(s.choices, r.choices.map((x) => ({ type: x.type, amount: x.amount, ev: x.value / 100, share: x.share / 10, chosen: x.type === r.type && x.amount === r.amount }))); assert.equal(s.choices.filter((x) => x.chosen).length, 1)
  assert.deepEqual(s.assumed, r.assumed.map((x, seat) => ({ seat, percent: x / 10 })).filter((x) => x.percent >= 0))
  const p = D.shown({ ...d, utility: 'ICM', value: 250, by: 'you', best: { type: 'call', amount: 0 }, loss: 12 }); assert.deepEqual([p.evUnit, p.ev, p.loss, p.best], ['prize', 2.5, 0.12, { type: 'call', amount: 0 }])
  const n = D.shown({ ...d, by: 'you', value: null, best: null, loss: null, choices: [], assumed: [] }); assert.deepEqual([n.ev, n.best, n.loss, n.choices, n.assumed], [null, null, null, [], []])
  const o = game({ solver: '5.39' }); o.deal(); const x = o.issue(1, 0), old = D.shown(o.commit(x, { reply: think(x) }, 1)); assert.deepEqual([old.mode, old.assumed, old.choices.every((c) => c.share === null)], ['5.39', [], true])
})

test('how unsure the difference between two choices is', () => {
  const of = (method, a, b) => D.noiseOf({ method }, a, b), x = { se: 3, noise: 0.3 }, y = { se: 4, noise: 0.4 }
  assert.equal(of('played', x, y), 0.5); assert.equal(of('solved', x, y), 0.5); assert.equal(of('played', { se: 3 }, { se: 4 }), 5, 'without its own number: from the errors of the two values')
  assert.equal(of('played', x, { se: 4 }), 5); assert.equal(of('played', { se: 0, noise: 0 }, y), 0.4); assert.equal(of(undefined, { se: null }, { se: 4 }), 4)
  assert.equal(of('exact', x, y), 0, 'every hand was counted'); assert.equal(of('played', x, x), 0, 'the same choice')
})
test('a difference is clear only beyond three times its error, on a solved river beyond five times, and never for a raise that the solver never makes itself', () => {
  const clear = (method, lost, noise, ...choices) => D.isClear({ method }, lost, noise, ...choices), usual = { type: 'raise', amount: 300 }, odd = { ...usual, also: true, rare: true }
  assert.deepEqual([2.9, 3, 3.1, 40].map((x) => clear('played', x, 1, usual)), [false, false, true, true]); assert.deepEqual([3.1, 5, 5.1].map((x) => clear('solved', x, 1, usual, null)), [false, false, true], 'larger errors are more frequent there'); assert.equal(clear('exact', 0.1, 0, usual), true)
  assert.equal(clear('played', 40, 1, odd, usual), false, 'how the others answer it is only estimated'); assert.equal(clear('played', 40, 1, usual, odd), false)
})

test('what the learned strategy does itself in one of ten cases or more costs a small mistake at most, unless the calculation knows more about the others', () => {
  const raise = (learned, more) => ({ type: 'raise', learned, ...more }), call = { type: 'call', learned: 100 }, seldom = { type: 'fold', learned: 99 }, at = (own, others = [], more = {}, given) => D.itself({ learned: true, adapted: [], ...more, choices: [own, ...others] }, own, given)
  assert.deepEqual([at(call), at(seldom), at(raise(60), [raise(40), call]), at(raise(0, { also: true }), [raise(70), raise(30, { rare: true })]), at(raise(500, { rare: true }), [raise(500)])], [100, 99, 100, 70, 0])
  assert.deepEqual([at(call, [], { learned: false }), at(call, [], { adapted: [3] }), at(call, [], {}, true), at(call, [], { adapted: undefined })], [0, 0, 0, 100])
  // a fold or a call that the solver now takes at least every second time counts too, a raise and a check do not, nor an older version, which does not tell what it has learned (null)
  const now = (type, learned, share, more, given) => at({ type, learned, share }, [], more, given); assert.deepEqual([now('call', 0, 500), now('call', 0, 499), now('fold', 40, 1000), now('call', 700, 600), now('raise', 0, 1000), now('check', 0, 1000), now('call', null, 1000), now('call', 0, 1000, { adapted: [3] }), now('call', 0, 1000, { learned: false }), now('call', 0, 1000, {}, true)], [500, 0, 1000, 700, 0, 0, 0, 0, 0, 0])
  // half a big blind or 4 % of the pot, whichever is more, and with prizes what these chips are worth
  const held = (own, lost, o) => D.held({ learned: true, choices: [own] }, own, lost, { bb: 100, pot: 1000, ...o }); assert.deepEqual([held(call, 900), held(call, 49), held(seldom, 900), held(call, 900, { pot: 3000 }), held(call, 900, { rate: 0.5 }), held(call, 900, { given: true })], [50, 49, 900, 120, 25, 900])
})

test('the same bet: it is only rounded in another way, or nobody can match the difference', () => {
  // on the flop with 100 chips to the big blind; the richest of the others can match 4,000 chips, the player has 5,000
  const view = (currentBet = 0) => ({ seat: 0, bb: 100, currentBet, rows: [[5000, 0, 0, 0], [4000, 0, 0, 0], [9000, 0, 0, 1]], legal: { minRaiseTo: 100, maxRaiseTo: 5000 } })
  const same = (a, b, bet) => { const both = [D.sameBet(a, b, view(bet)), D.sameBet(b, a, view(bet))]; assert.equal(both[0], both[1]); return both[0] }
  // the button for half the pot sends 290 chips where the solver bets 285. 294 is still a thirtieth, and with a bet of 200 to raise the distance counts from there
  assert.deepEqual([[285, 290], [285, 294], [285, 295], [115, 120], [115, 124], [2995, 3004]].map(([a, b]) => same(a, b)), [true, true, false, true, false, true]); assert.deepEqual([same(285, 290, 200), same(285, 294, 200)], [true, false])
  // three quarters of a pot of 5.5 BB: 410 by the button, 415 by the solver, which the page writes as 4.1 and 4.2. A third of 61.9 BB: 2060 and 2045. The number on the page says nothing about whether two bets are the same
  assert.deepEqual([[410, 415], [2060, 2045], [285, 284], [249, 250]].map(([a, b]) => same(a, b)), [true, true, true, true])
  // nobody can match more than 4,000 chips; to go all-in is a decision of its own, no size that was rounded
  assert.deepEqual([[4000, 5000], [4200, 4999], [3996, 4000], [3996, 5000]].map(([a, b]) => same(a, b)), [true, true, false, false])
  // an answer in which such a raise stands twice: the choice of the solver counts, under the amount of the raise, and what the solver chose follows it
  const own = { type: 'raise', amount: 285, value: 16, share: 840 }, rest = [{ type: 'check', amount: 0, value: 0, share: 160 }, { type: 'raise', amount: 255, value: 9, share: 0 }], answer = { type: 'raise', amount: 285, ms: 1, choices: [...rest, own, { type: 'raise', amount: 290, value: 15, share: 0, also: true }] }, before = JSON.stringify(answer)
  assert.deepEqual(D.asMade(answer, 290, view()), { type: 'raise', amount: 290, ms: 1, choices: [...rest, { ...own, amount: 290 }] }); assert.equal(JSON.stringify(answer), before, 'what is known already is not changed')
  assert.equal(D.asMade(answer, 285, view()), answer); assert.deepEqual(D.asMade(answer, 280, view()).choices.map((x) => [x.amount, x.share]), [[0, 160], [255, 0], [280, 840], [290, 0]], 'also when the page writes another number for it'); assert.equal(D.asMade(answer, 300, view()), answer, 'a bet that differs more keeps its own line'); assert.equal(D.asMade({ ...answer, choices: rest }, 290, view()).choices, rest)
  // of two sizes the nearer one, and a size that was only asked for is none of the solver's own
  const two = { type: 'check', amount: 0, choices: [{ ...own, amount: 1010 }, { ...own, amount: 1012 }, { ...own, amount: 1013, also: true }] }; assert.deepEqual(D.asMade(two, 1014, view()).choices.map((x) => x.amount), [1010, 1014, 1013]); assert.equal(D.asMade(two, 1014, view()).amount, 0)
  // all-in for more than anybody can match: the solver names what can be matched
  assert.deepEqual(D.asMade({ type: 'raise', amount: 4000, choices: [{ ...own, amount: 4000 }] }, 5000, view()), { type: 'raise', amount: 5000, choices: [{ ...own, amount: 5000 }] })
})

test('all those questions described their tables', () => { assert.ok(proofs.count > 10000, 'only ' + proofs.count) })
