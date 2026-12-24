'use strict'
// One rare situation that the simulator of 6.6 cannot finish, and why it never comes up: when everybody else is all-in
// for fewer chips than the small blind has already paid, a fold would leave chips in the pot that nobody can win. The
// solver never folds there, because a call costs nothing: chips that nobody can answer come back.
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const { Table } = require('../../app/engine/engine.js'), TS = require('../../app/engine/tournament-structure.js')
const { SEATS, NO_PRIZES, capture, wire, check } = require('../../app/service/decision.js')
const { Solver } = require('../../app/service/solver.js')
const { sha, real } = { sha: (f) => require('node:crypto').createHash('sha256').update(require('node:fs').readFileSync(f)).digest('hex'), real: process.env.EMW_INPUTS && path.join(process.env.EMW_INPUTS, 'linux/mwcli') }

/** Three players, blinds 50/100, ante 10. The big blind and the dealer have fewer chips than the small blind has paid. */
function situation(seed, stacks) {
  const t = new Table(1, seed, 3, { persistentStacks: true, blinds: { sb: 50, bb: 100, ante: 10 } })
  t.setNextStacks(stacks); t.startHand(); t.execute(t.request('call', 0, 0), 0); return t
}

test('the situation exists: a fold cannot be finished by the simulator', () => {
  const t = situation(7, [30, 7430, 40]); assert.equal(t.actor, 1); assert.equal(t.legal().canCheck, false); assert.throws(() => t.execute(t.request('fold', 0, 0), 0), /no eligible player/)
})

test('the solver calls there, whatever the cards are, for chips and for prizes', { skip: real ? false : 'EMW_INPUTS is not set' }, async () => {
  const solver = new Solver({ exe: real, sha256: sha(real), slots: 3 }), top3 = Object.freeze([...TS.prizeAmounts(TS.payoutPreset('top-3', 10000)), ...NO_PRIZES].slice(0, SEATS)); assert.equal((await solver.verify()).ok, true); assert.equal((await solver.selfTest()).ok, true)
  const list = Array.from({ length: 160 }, (_, i) => i + 1); let asked = 0
  try {
    await Promise.all([0, 1, 2].map(async () => {
      for (let seed; (seed = list.pop());) {
        const t = situation(seed, [15 + seed % 40, 7430, 12 + seed % 45]), prizes = seed % 2 ? top3 : NO_PRIZES
        if (t.status !== 'playing' || t.actor !== 1 || t.legal().canCheck) continue
        const c = capture(t), { reply } = await solver.decide({ id: seed, wire: wire(seed, c, prizes), deadline: performance.now() + 5000 }), d = check(reply, seed, c, { prizes }), fold = d.choices.find((x) => x.type === 'fold')
        assert.notEqual(d.type, 'fold', 'seed ' + seed); if (fold) assert.ok(d.value > fold.value, 'seed ' + seed + ': ' + d.value + ' and ' + fold.value)
        t.execute(t.request(d.type, d.amount, 0), 0); assert.equal(t.status !== 'playing' || t.actor !== 1, true); asked++
      }
    }))
  } finally { solver.killAll() }
  assert.ok(asked > 100, 'only ' + asked)
})
