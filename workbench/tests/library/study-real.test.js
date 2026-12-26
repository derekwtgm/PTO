'use strict'
// The study part with the real solver (EMW_INPUTS). EMW_LONG=1: every decision of the long list, some minutes; otherwise a sample. EMW_SOLVER: another program of 5.41 for the questions about ways of playing,
// with its live541.dat beside it; for a new build that is not yet one of the inputs.
const test = require('node:test'), assert = require('node:assert/strict')
const spot = require('../../app/service/library/spot.js'), { chipValue } = require('../../app/service/library/judge.js'), { strength } = require('../../app/service/library/walk.js'), { games, needs, story, library, EXE, Real, Luck } = require('./study-helpers.js')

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

/** What a bet of so many chips on the river is worth in big blinds (0: a check) when the only other player can hold any two cards, calls everything and never raises: counted over all their hands. */
function counted(p, bet) {
  const gone = new Set([...p.cards, ...p.board]), mine = strength(p.cards, p.board); let sum = 0, n = 0
  for (let a = 1; a < 52; a++) for (let b = 0; b < a; b++) if (!gone.has(a) && !gone.has(b)) { const his = strength([a, b], p.board); sum += mine > his ? p.pot + bet : mine < his ? -bet : p.pot / 2; n++ }
  assert.equal(n, 990); return sum / n / p.bb
}

test('a chosen way of playing counts: a bluff against somebody who calls every bet costs what counting his hands says', { ...needs, timeout: 300000 }, async () => {
  for (const [cards, stack, to, word] of [['3c2d', 10000, 400, 'big'], ['JcTd', 3000, 2900, 'best']]) {
    // Both only call and check up to the river, so a player who calls everything can hold any two cards there. Then a bet: 4 BB into 2 BB with nothing at all, and all-in with the best hand but one.
    const hand = story({ id: 'aaaaaaaa', stacks: [stack, stack], dealer: 0, hero: 0, cards: { 0: cards }, board: '9h8sKdQh5s', play: 'c k k k k k k r' + to + ' c' }), step = hand.actions.length - 2, p = spot.play(spot.fromHand(hand, step)), bet = counted(p, to), check = counted(p, 0)
    const L = library(new Real({ exe: process.env.EMW_SOLVER || EXE }), { hands: [hand] }), of = (d) => ({ bet: d.choices.find((c) => c.type === 'raise' && c.amount === to).ev, check: d.choices.find((c) => c.type === 'check').ev })
    const review = async (against) => { const x = await L.finished(await L.call('POST /api/library/review', { ids: [hand.id], ...(against ? { against } : {}) })); assert.ok(!x.failed, JSON.stringify(x)); const d = L.hand(hand.id).review.decisions.at(-1); assert.deepEqual([d.step, d.type, d.amount], [step, 'raise', to]); return d }
    const usual = await review(), calls = await review({ 1: 'calls' }), folds = await review({ 1: 'folds' }), values = of(calls), says = JSON.stringify({ cards, bet, check, usual: of(usual), calls: values, folds: of(folds) })
    assert.ok(Math.abs(values.bet - bet) < 0.15 && Math.abs(values.check - check) < 0.15, says); assert.equal(calls.word, word, calls.words); assert.equal(calls.ev, values.bet)
    assert.ok(Math.abs(values.bet - of(usual).bet) > 2, 'without a way of playing it is worth something else: ' + says); assert.ok(Math.abs(values.bet - of(folds).bet) > 2, 'and against somebody who gives up too often: ' + says)
    if (word === 'big') { assert.equal(calls.sure, 'sure'); assert.ok(calls.loss > 3.5, says); assert.match(calls.words, /^Big mistake: checking is worth about 3\.[89] BB more\./); assert.ok(bet < -3.8 && bet > -3.9, says) } else assert.ok(bet > 30, says)
    // "What if" and the single analysis go the same way
    for (const more of [{ id: hand.id, step }, { spot: spot.fromHand(hand, step) }]) { const x = await L.call('POST /api/library/answer', { ...more, also: [to], ...(more.id ? { spot: { styles: { 1: 'calls' } } } : { spot: { ...more.spot, styles: { 1: 'calls' } } }) }); assert.ok(Math.abs(of(x.answers[0]).bet - bet) < 0.15, JSON.stringify([more, says, of(x.answers[0])])) }
    await L.close()
  }
})
