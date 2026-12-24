'use strict'
// One rare situation that the simulator of 6.6 cannot finish: when everybody else is all-in for fewer chips than the small blind has
// already paid, a fold leaves chips in the pot that nobody can win. The old way of deciding never folds there, because a call costs
// nothing: chips that nobody can answer come back. The tables of the app finish it too, whoever folds there: a user can.
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const { Table } = require('../../app/engine/engine.js'), TS = require('../../app/engine/tournament-structure.js')
const { SEATS, NO_PRIZES, capture, wire539, check, check539 } = require('../../app/service/decision.js')
const { Solver } = require('../../app/service/solver.js'), { game, choose } = require('./helpers.js')
const inputs = process.env.EMW_INPUTS, skip = inputs ? false : 'EMW_INPUTS is not set', pinned = require('../../tools/inputs.json'), { build } = pinned.solver
async function real() {
  const file = (name) => ({ file: path.join(inputs, 'linux', name), sha256: pinned.linux['solver/' + name].sha256 }), { file: exe, sha256 } = file('mwcli')
  const solver = new Solver({ exe, sha256, build, data: file('live540.dat'), slots: 3 }); assert.equal((await solver.verify()).ok, true); assert.equal((await solver.selfTest()).ok, true); return solver
}

/** Three players, blinds 50/100, ante 10. The big blind and the dealer have fewer chips than the small blind has paid. */
function situation(seed, stacks) {
  const t = new Table(1, seed, 3, { persistentStacks: true, blinds: { sb: 50, bb: 100, ante: 10 } })
  t.setNextStacks(stacks); t.startHand(); t.execute(t.request('call', 0, 0), 0); return t
}

test('the situation exists: a fold cannot be finished by the simulator', () => {
  const t = situation(7, [30, 7430, 40]); assert.equal(t.actor, 1); assert.equal(t.legal().canCheck, false); assert.throws(() => t.execute(t.request('fold', 0, 0), 0), /no eligible player/)
})

/** The same at a table of the app, where the small blind is the user or not. In a cash game some hands have been played before. */
const buyIn = { buyIn: 2500, buyIns: 1, rebuy: 0, rebuys: 0, topUp: 0, topUps: 0, cashOut: 0, leaves: 0 }, none = { ...buyIn, buyIn: 0, buyIns: 0 }
const HERE = {
  tournament: (seed, you) => {      // the blinds jump when it is the rich player's turn to pay the small one, and nobody gets richer before
    for (const hands of [1, 2, 3]) {
      const g = game({ mode: 'tournament', seats: 3, you, blinds: 'own', levels: [{ sb: 1, bb: 2, ante: 0, hands }, { sb: 50, bb: 100, ante: 10, hands: 9 }], stacks: you ? [1000, 15, 20] : [15, 1000, 20] }, { seed }); let id = 0
      while (g.deal() && g.t.blinds.bb === 2) while (g.playing) { const k = g.issue(++id, 0), type = g.t.legal().canCheck ? 'check' : 'fold'; if (k.by === 'you') g.play(k, type, 0, 1); else g.commit(k, { reply: choose(k, type) }, 1) }
      if (g.t.players[g.t.sb].stack > 100) return g
    }
  },
  cash: (seed, you) => {
    const stacks = you ? [7430, 30, 40] : [30, 7430, 40], saved = { round: 0, handNo: 9, lastWinner: null, audited: { hands: 9, actions: 40, showdowns: 3, sidePotHands: 0, splitPots: 0, allInHands: 2 }, cash: { hand: 9, dealer: you ? 1 : 2, stacks: [...stacks, 0, 0, 0], rng: seed, completed: 9, actions: 40, rakeTotal: 0, accounts: [buyIn, buyIn, buyIn, none, none, none], handsPlayed: 9 } }
    const g = game({ mode: 'cash', seats: 3, you }, { seed, saved }); g.deal(); return g
  },
}
for (const [mode, make] of Object.entries(HERE)) test('a table of the app finishes such a fold, ' + mode, () => {
  let folds = 0
  for (let seed = 1; seed <= 40; seed++) for (const you of [false, true]) {
    const g = make(seed, you), rich = you ? 0 : g.t.sb, first = g.issue(1, 0); assert.ok(g.t.actor !== rich && g.t.players[g.t.actor].stack < 50); g.commit(first, { reply: choose(first, 'call') }, 1)
    assert.deepEqual([g.t.actor, g.t.sb, g.yours], [rich, rich, you]); const had = g.t.players[rich].stack, pot = g.t.pot(), k = g.issue(2, 0); assert.equal(g.t.legal().canCheck, false)
    if (you) { assert.ok(g.turn().callAmount > 0); g.play(k, 'fold', 0, 1) } else g.commit(k, { reply: choose(k, 'fold') }, 1)
    assert.equal(g.playing, false); const h = g.record(); assert.equal(h.showdown, true); assert.equal(h.players.find((p) => p.seat === rich).stack, had); assert.equal(h.winners.reduce((a, w) => a + w.amount, 0), pot); assert.ok(h.winners.every((w) => w.seat !== rich)); folds++
    g.deal(); assert.ok(g.handNo > h.hand)      // and the next hand comes
  }
  assert.equal(folds, 80)
})

test('the old way calls there, whatever the cards are, for chips and for prizes', { skip }, async () => {
  const solver = await real(), top3 = Object.freeze([...TS.prizeAmounts(TS.payoutPreset('top-3', 10000)), ...NO_PRIZES].slice(0, SEATS))
  const list = Array.from({ length: 160 }, (_, i) => i + 1); let asked = 0
  try {
    await Promise.all([0, 1, 2].map(async () => {
      for (let seed; (seed = list.pop());) {
        const t = situation(seed, [15 + seed % 40, 7430, 12 + seed % 45]), prizes = seed % 2 ? top3 : NO_PRIZES
        if (t.status !== 'playing' || t.actor !== 1 || t.legal().canCheck) continue
        const c = capture(t), { reply } = await solver.decide({ id: seed, wire: wire539(seed, c, prizes), old: true, deadline: performance.now() + 5000 }), d = check539(reply, seed, c, { prizes, build }), fold = d.choices.find((x) => x.type === 'fold')
        assert.notEqual(d.type, 'fold', 'seed ' + seed); if (fold) assert.ok(d.value > fold.value, 'seed ' + seed + ': ' + d.value + ' and ' + fold.value)
        t.execute(t.request(d.type, d.amount, 0), 0); assert.equal(t.status !== 'playing' || t.actor !== 1, true); asked++
      }
    }))
  } finally { solver.killAll() }
  assert.ok(asked > 100, 'only ' + asked)
})

test('5.40 can be asked there too, and whatever it chooses the hand comes to its end', { skip }, async () => {
  const solver = await real(); let asked = 0
  try {
    for (const make of Object.values(HERE)) for (let seed = 1; seed <= 12; seed++) {
      const g = make(seed, false); g.build = build; const first = g.issue(1, 0); g.commit(first, { reply: { ...choose(first, 'call'), build } }, 1)
      const q = g.question(2), k = g.issue(2, 0), { reply } = await solver.decide({ id: 2, wire: k.wire, deadline: performance.now() + 5000 }); check(reply, 2, q.view, q); g.commit(k, { reply }, 1); assert.equal(g.playing, false); asked++
    }
  } finally { solver.killAll() }
  assert.equal(asked, 24)
})
