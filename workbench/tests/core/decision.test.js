'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const D = require('../../app/service/decision.js'), { TournamentTable, ScriptedPolicy } = require('../../app/engine/sim-tournament.js'), EM = require('../../app/engine/engine.js')
const { brain, parse } = require('./helpers.js')

const table = (seed, stack = 2500, seats = 8) => { const t = new TournamentTable(1, seed, seats, { persistentStacks: false }); t.setNextStacks(Array.isArray(stack) ? stack : new Array(seats).fill(stack)); return t }
const code = (fn) => { try { fn() } catch (e) { return e.code } return 'accepted' }

/** Visits many different situations. */
function situations(count, visit) {
  let n = 0
  for (let seed = 1; n < count; seed++) {
    const seats = seed % 3 === 0 ? 6 : 8, t = table(seed, Array.from({ length: seats }, (_, i) => 210 + (seed * 7919 + i * 104729) % (seed % 2 ? 1200 : 9000)), seats), p = new ScriptedPolicy(seed)
    t.startHand()
    while (t.status === 'playing' && n < count) { visit(t, ++n); const d = p.decide(t); t.execute(t.request(d.type, d.amount, 0), 0) }
  }
}

test('the solver gets exactly the questions 6.10 asked', () => {
  let compared = 0
  for (const g of require('./fixtures/questions-6.10.json').games) {
    const t = new TournamentTable(g.table, g.seed, 8, { persistentStacks: false }); t.setNextStacks(new Array(8).fill(g.stack)); t.startHand()
    g.steps.forEach(([type, amount, wire], i) => {
      assert.equal(D.wire(i + 1, D.capture(t)), wire, 'table ' + g.table + ' step ' + i); compared++
      t.execute(t.request(type, amount, 0), 0); if (t.status === 'complete') t.startHand()
    })
  }
  assert.equal(compared, 720)
})

test('the cards of the other players never reach the solver', () => {
  situations(400, (t, n) => {
    const before = D.wire(n, D.capture(t)), me = t.actor, own = t.players.map((p) => p.cards)
    const free = Array.from({ length: 52 }, (_, i) => i).filter((c) => !own[me].includes(c) && !t.board.includes(c))
    t.players.forEach((p, i) => { if (i !== me && p.cards.length) p.cards = [free[(n + 2 * i) % free.length], free[(n + 2 * i + 1) % free.length]] })
    const after = D.wire(n, D.capture(t)), text = JSON.stringify(D.capture(t))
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

test('a good answer is accepted and described completely', () => {
  let raises = 0, allIns = 0
  situations(600, (t, n) => {
    const c = D.capture(t), w = D.wire(n, c), d = D.check(brain(w), n, c)
    assert.equal(d.paid, D.paidFor(d.type, d.amount, c)); assert.equal(d.allIn, d.paid > 0 && d.paid === t.players[t.actor].stack)
    raises += d.type === 'raise'; allIns += d.allIn
  })
  assert.ok(raises > 50 && allIns > 10)
})

test('every kind of unusable answer is refused with the right reason', () => {
  const t = table(9); t.startHand()
  const c = D.capture(t), good = brain(D.wire(5, c)), { minRaiseTo, maxRaiseTo } = c.legal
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
  assert.equal(code(() => D.check(good, 5, c)), 'accepted')
  for (const [want, reply] of cases) assert.equal(code(() => D.check(reply, 5, c)), want, JSON.stringify(reply))
  assert.equal(code(() => D.check(choice({ type: 'raise', amount: minRaiseTo + 33 }), 5, c)), 'accepted')
})

test('the river between two players must be counted completely', () => {
  let seen = 0
  for (let seed = 1; seed <= 150; seed++) {
    const t = table(seed, 4000, 2 + seed % 3); t.startHand()
    while (t.status === 'playing') {      // everybody calls and checks; from the turn on only two players are left
      const c = D.capture(t), n = seed * 100 + t.actions, live = c.rows.filter((r) => !r[3]).length, good = brain(D.wire(n, c))
      if (c.board.length === 5 && live === 2) {
        seen++; assert.equal(good.samples, 990)
        assert.equal(code(() => D.check(good, n, c)), 'accepted')
        for (const wrong of [{ exact: false, samples: 16384 }, { samples: 991 }, { samples: 0 }, { samples: 16384 }]) assert.equal(code(() => D.check({ ...good, ...wrong }, n, c)), 'unsupported')
      }
      const l = t.legal(), type = t.street === 'turn' && live > 2 && !l.canCheck ? 'fold' : l.canCheck ? (t.street === 'turn' && live > 2 && l.canRaise ? 'raise' : 'check') : 'call'
      t.execute(t.request(type, type === 'raise' ? l.minRaiseTo : 0, 0), 0)
    }
  }
  assert.ok(seen > 200, 'only ' + seen)
})

test('prizes are passed on and must be used', () => {
  const t = table(4); t.startHand()
  const prizes = [5000, 3000, 2000, 0, 0, 0, 0, 0], c = D.capture(t), w = D.wire(1, c, prizes)
  assert.deepEqual(parse(w).prizes, prizes); assert.deepEqual(parse(D.wire(1, c)).prizes, new Array(8).fill(0))
  assert.equal(code(() => D.check(brain(w), 1, c, { prizes })), 'accepted'); assert.equal(code(() => D.check(brain(w), 1, c)), 'bad-reply'); assert.equal(code(() => D.check(brain(D.wire(1, c)), 1, c, { prizes })), 'bad-reply')
})

test('no question when nobody has to act', () => { const t = table(3); assert.equal(code(() => D.capture(t)), 'not-playing') })
