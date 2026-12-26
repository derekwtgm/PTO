'use strict'
// The study part with the real solver (EMW_INPUTS). EMW_LONG=1: every decision of the long list, some minutes; otherwise a sample.
const test = require('node:test'), assert = require('node:assert/strict')
const spot = require('../../app/service/library/spot.js'), { chipValue } = require('../../app/service/library/judge.js'), { games, needs, Real, Luck } = require('./study-helpers.js')

const ALL = process.env.EMW_LONG === '1'
/** The stages of larger tournaments that are laid over hands for 5.41: prizes with decimals, many places, groups of players at other tables. */
const STAGES = [null, { prizes: [50, 30, 20], others: null }, { prizes: [30, 20, 14.5, 11, 8.25, 6.25, 5, 5], others: [{ players: 12, stackBB: 30 }, { players: 3, stackBB: 8.5 }] }, { prizes: Array.from({ length: 40 }, () => 2.5), others: [{ players: 37, stackBB: 22 }] }]
/** Two at a time. */
const all = async (work) => { const next = work.values(); await Promise.all([1, 2].map(async () => { for (const run of next) await run() })) }

test('5.41 accepts the question of every decision and answers what was asked', { ...needs, timeout: 900000 }, async () => {
  const solver = new Real(), work = [], luck = new Luck(5), methods = { nothing: 0 }
  for (const { hand, config } of games('5.40', ALL ? 60 : 8, 7)) hand.actions.forEach((a, step) => {
    const stage = config.mode === 'cash' ? null : STAGES[(hand.hand + step) % STAGES.length], h = stage ? { ...hand, rules: { ...hand.rules, ...stage } } : hand, l = spot.play(spot.fromHand(h, step)).legal
    const also = [...(a.type === 'raise' ? [a.amount] : a.type === 'fold' ? [] : [1]), ...(l.canRaise && luck.below(3) === 0 ? [l.minRaiseTo, l.maxRaiseTo] : [])]
    work.push(async () => {
      const q = spot.question(spot.fromHand(h, step), { id: step + 1, roll: luck.below(1000), seed: 1 + luck.below(2 ** 31), effort: 0, also }); let r
      // Accepted, but without a result: eight players who all called a fourth raise can hardly hold cards that fit together.
      try { r = q.read(await solver.ask(q)) } catch (e) { if (e.code !== 'refused-input' || e.message !== 'no result') throw e; methods.nothing++; assert.ok(q.at.live.length > 5, q.at.words); return }
      assert.equal(r.version, '5.41'); assert.equal(r.unit, h.rules.prizes?.length > 1 ? 'prize' : 'bb'); methods[r.method] = (methods[r.method] || 0) + 1
      assert.ok(r.choices.some((x) => x.type === a.type && (a.type !== 'raise' || Math.min(x.amount, q.at.cap) === Math.min(a.amount, q.at.cap))), JSON.stringify([a, r.choices]))
    })
  })
  await all(work)
  assert.ok(work.length >= (ALL ? 3000 : 400), work.length + ' decisions'); assert.ok(methods.played > 100 && methods.exact > 5 && methods.solved > 5, JSON.stringify(methods)); assert.ok(methods.nothing <= work.length * 0.02, JSON.stringify(methods))
  console.log(work.length + ' decisions, ' + JSON.stringify(methods))
})

test('what a chip is worth is calculated as in the solver: the same price of a lost chip', needs, async () => {
  const solver = new Real(), base = { kind: 'tournament', sb: 50, bb: 100, ante: 0, dealer: 0, cards: 'AhKd' }
  for (const s of [{ prizes: [50, 30, 20], stacks: [2500, 2500, 2500, 2500] }, { prizes: [65, 35], stacks: [600, 9000, 2000] }, { ...STAGES[2], stacks: [3000, 1500, 8000, 2200, 400, 3300] }, { ...STAGES[3], stacks: [3000, 1500, 2100, 2200] },
    { prizes: [20, 14, 11, 8, 6.5, 5, 4, 3.5, 3, 3, 2.5, 2.5, 2, 2, 2, 2, 2, 2, 2, 2], others: [{ players: 900, stackBB: 35 }, { players: 300, stackBB: 12 }], stacks: [3000, 1500, 8000, 2200, 400, 3300, 2500, 2600] }]) {
    const q = spot.question({ ...base, ...s }, { effort: 0 }), { at } = q, r = q.read(await solver.ask(q)), mine = chipValue({ prizes: at.prizes.map((x) => x * 100), others: at.others, chips: at.hand.chips, seat: at.actor, live: at.live })
    assert.ok(Math.abs(mine.risk - r.risk) < 1e-4 * r.risk, mine.risk + ' ' + r.risk)
  }
})
