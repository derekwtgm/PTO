'use strict'
// The real solver at the real tables: every kind of game, several tables at top speed, the user's own seat. It needs the programs of
// tools/inputs.json in the folder EMW_INPUTS. What the solver decides is not judged here: its strategy may change, the rules do not. How fast it is
// is not judged here either: the tests go on when other programs need this computer too.
const test = require('node:test'), assert = require('node:assert/strict')
const { until, session, state, proofs, MAX, needs, realSolver, patient, CALM } = require('./helpers.js')

/** More chips than anybody can match are the same bet as all that can be matched, and a bet that is only rounded in another way is that size of the solver. The help names the amount of the solver, the review the one the user has bet; everything else is the same.
 *  Only where the river is solved, a bet that is rounded in another way takes the place of the solver's size in the whole calculation. Then the two are equal as far as either of them is sure. */
const sameBet = (yours, hint, review) => {
  const missing = hint.choices.filter((c) => !review.choices.some((x) => x.type === c.type && x.amount === c.amount)); assert.equal(missing.length, 1); assert.equal(review.choices.length, hint.choices.length)
  const [{ amount, ...theirs }] = missing, { amount: bet, yours: mark, allIn, ...mine } = yours; assert.ok(theirs.type === 'raise' && mark && (allIn ? amount < bet : Math.abs(amount - bet) <= Math.max(bet / 30, 10)), amount + ' ' + bet)
  if (review.method !== 'solved' || amount === bet || allIn) return assert.deepEqual(mine, theirs)
  for (const x of ['type', 'learned']) assert.equal(mine[x], theirs[x]); assert.ok(Math.abs(mine.ev - theirs.ev) <= 3 * (mine.se + theirs.se), mine.ev + ' ' + theirs.ev)
}
const again = (x) => JSON.parse(JSON.stringify(x)), near = (a, b) => Math.abs(a - b) < 1e-6, sum = (list) => list.reduce((a, b) => a + b, 0)
let ready = null
/** One solver for the whole file. */
const real = () => ready ??= realSolver().then(patient), LONG = 240000

/** Nothing was refused, held or stopped by the app itself. */
function clean({ s, history }) {
  const { totals } = s.view().session; assert.equal(totals.refused, 0); assert.equal(totals.confirmed, totals.decisions); assert.deepEqual(history.events.filter((e) => /^(refused|held|paused|unread)/.test(e.code)), []); assert.deepEqual(s.view().tables.filter((t) => t.held), [])
  for (const h of history.hands) { assert.equal(sum(h.players.map((p) => p.before)), sum(h.players.map((p) => p.stack)) + h.rake); assert.equal(h.pot, sum(h.players.map((p) => p.ante + p.blind)) + sum(h.actions.map((a) => a.paid))) }
}

/** Every decision by its place in the game (table, hand, number of the action), without times and question numbers. What has the same place must be the same. */
class Story {
  constructor() { this.known = new Map(); this.twice = new Set() }
  add({ decisions }) {
    const count = new Map()
    for (const { id, time, session, ms, tries, lastMs, solverMs, waitMs, ...d } of decisions) {
      const hand = d.table + ' ' + d.hand, n = (count.get(hand) || 0) + 1, key = hand + ' ' + n, text = JSON.stringify(d); count.set(hand, n)
      if (this.known.has(key)) { assert.equal(text, this.known.get(key), 'table, hand, action: ' + key); this.twice.add(key) } else this.known.set(key, text)
    }
  }
}

const KINDS = [
  { mode: 'practice' }, { mode: 'practice', seats: 3, ante: 'big', stacks: [10, 60.5, 1000] },
  { mode: 'tournament', seats: 6, blinds: 'turbo', levelHands: 2, payouts: 'top3', stackBB: 20 }, { mode: 'tournament', seats: 4, stacks: [30, 40, 50, 60], blinds: 'own', levels: [{ sb: 50, bb: 100, ante: 0, hands: 2 }, { sb: 75, bb: 150, ante: 20, hands: 3 }, { sb: 400, bb: 800, ante: 100, hands: 9 }], payouts: 'own', prizes: [60, 40] },
  { mode: 'cash', seats: 5, straddle: true, rake: 5, rakeCap: 3, stackBB: 100, refill: 'always' }, { mode: 'cash', seats: 2, ante: 'none', rake: 2.5, stackBB: 15 },
  { mode: 'practice', solver: '5.40' }, { mode: 'cash', seats: 4, stackBB: 60, solver: '5.40' }, { mode: 'practice', tables: 1, seats: 6, stage: { prizes: [40, 25, 15, 10], others: [{ players: 3, stackBB: 14 }] } },
  // the others play in many different ways, and the solver adjusts to them soon
  { mode: 'tournament', stackBB: 15, blinds: 'rising', levelHands: 3, payouts: 'top4', adapt: 'own', adaptZ: 0, adaptLeast: 1, players: ['solver', 'learned', 'calls', 'tight', 'wild', 'random', '5.40', '5.39'] }, { mode: 'cash', seats: 6, stackBB: 40, adapt: 'own', adaptZ: 0, adaptLeast: 1, players: ['5.41', 'shoves', 'folds', 'raises', 'big', 'solver'] },
]
/** Was a decision made in the way its player decides, with everything that belongs to it? */
const fine = (d, kind) => {
  const who = kind.players?.[d.seat] ?? 'solver', version = who === 'solver' ? kind.solver || '5.41' : /^5/.test(who) ? who : '5.41', style = /^(solver|5)/.test(who) ? undefined : who, samples = { '5.41': (n) => d.method === 'played' ? n >= 1024 && n <= 16384 : d.method === 'solved' ? n > 0 : n === 0, '5.40': (n) => (d.choices.length < 2 ? [0] : d.close ? [16384] : [4096, 16384]).includes(n), '5.39': (n) => n > 0 }[version]
  assert.deepEqual([d.mode, d.by, d.style, d.utility], [version, 'solver', style, kind.mode === 'tournament' || kind.stage ? 'ICM' : 'chips']); assert.ok(samples(d.samples), JSON.stringify(d)); if (version !== '5.39') assert.equal(sum(d.choices.map((c) => c.share)), 1000)
  if (version === '5.41') { assert.equal(d.value === null, style !== undefined); assert.equal(d.risk !== undefined, d.utility === 'ICM'); if (style) assert.deepEqual([d.method, d.samples, d.assumed, d.adapted], ['style', 0, [], []]) } else assert.equal(d.method, undefined)
}
for (const kind of KINDS) test('two games with the same seed are the same game, and nothing is refused: ' + JSON.stringify(kind), needs, async (t) => {
  const solver = await real(), config = { ...MAX, tables: 3, ...kind }, story = new Story(), one = session(null, { solver, ...CALM }), two = session(null, { solver, ...CALM }), all = [one, two], enough = (x, n) => () => x.history.decisions.length >= n
  one.s.start(config); two.s.start(config); await until(enough(two, 40), LONG)
  if (kind.mode !== 'practice') { await until(() => two.history.hands.length > 1, LONG); two.s.stop(); const three = session(null, { solver, ...CALM }), saved = again(two.s.saved()); three.s.start(saved.config, saved); all.push(three) }      // the second one is stopped and goes on
  await until(enough(one, 80), LONG); await until(enough(all.at(-1), kind.mode === 'practice' ? 80 : 50), LONG); for (const { s } of all) if (state(s) !== 'stopped') s.stop()
  for (const x of all) { clean(x); story.add(x.history); x.history.decisions.forEach((d) => fine(d, kind)) }
  if (kind.adapt) { const adapted = one.history.decisions.filter((d) => d.adapted?.length).length; assert.ok(adapted > 5, 'adjusted to somebody in ' + adapted + ' decisions only') }
  assert.ok(story.twice.size >= 50, 'only ' + story.twice.size + ' decisions were made twice'); t.diagnostic(story.known.size + ' decisions, ' + story.twice.size + ' of them made twice; late: ' + sum(all.map((x) => x.s.view().session.totals.late)))
})

for (const kind of [{ mode: 'practice', seats: 4 }, { mode: 'tournament', seats: 3, payouts: 'top2', stackBB: 40, blinds: 'rising' }, { mode: 'cash', seats: 6, straddle: true, rake: 5, rakeCap: 1, stackBB: 50 }]) test('help and review for the user: ' + JSON.stringify(kind), needs, async (t) => {
  const solver = await real(), game = session(null, { solver, ...CALM }), { s, history } = game, reviews = new Map(), mine = []; s.on('change', () => { const [v] = s.view().tables; if (v?.review) reviews.set(v.hand, v.review) })
  s.start({ ...MAX, ...kind, you: true }); const unit = kind.mode === 'tournament' ? 'prize' : 'bb', met = { extra: 0, limp: 0, own: 0 }
  const enough = () => mine.length >= 24 && (history.hands.some((h) => h.hand >= mine.at(-1).hand) || state(s) !== 'running')      // the last hand is played to its end
  for (;;) {
    await until(() => enough() || s.view().tables[0].status === 'your-turn', LONG); if (enough()) break
    const [{ turn, hand }] = s.view().tables, at = { table: 1, hand, revision: turn.revision }
    await s.hint(at); const { hint } = s.view().tables[0].turn; assert.equal(hint.state, 'ready', hint.text); assert.equal(hint.evUnit, unit); assert.ok(near(sum(hint.choices.map((c) => c.share)), 100))
    const most = Math.max(...hint.choices.map((c) => c.share)); assert.equal(hint.choices.find((c) => c.type === hint.type && c.amount === hint.amount).share, most)
    for (const c of hint.choices) assert.ok(c.type === 'raise' ? turn.canRaise && c.amount >= turn.minRaiseTo && c.amount <= turn.maxRaiseTo : c.amount === 0 && (c.type === 'call') === (turn.callAmount > 0 && c.type !== 'fold'), JSON.stringify([c, turn]))
    // in turn: what the solver would do, an odd raise, to call or check, all-in, to give up
    const odd = turn.minRaiseTo + Math.max(9, Math.ceil(turn.minRaiseTo / 25)), easy = { type: turn.canCheck ? 'check' : 'call', amount: 0 }, way = [{ type: hint.type, amount: hint.amount }, turn.canRaise && odd < turn.maxRaiseTo ? { type: 'raise', amount: odd } : easy, easy, easy, mine.length % 10 === 4 && turn.canRaise ? { type: 'raise', amount: turn.maxRaiseTo } : easy, turn.canCheck ? easy : { type: 'fold', amount: 0 }][mine.length % 6]
    s.act({ ...at, ...way }); mine.push({ hand, way, hint, most: turn.canRaise ? turn.maxRaiseTo : null }); await new Promise(setImmediate)
  }
  s.stop(); clean(game)
  for (const { hand } of history.hands) {
    const asked = mine.filter((m) => m.hand === hand), kept = history.decisions.filter((d) => d.by === 'you' && d.hand === hand); assert.equal(kept.length, asked.length); if (!asked.length) continue
    const notes = reviews.get(hand); assert.equal(notes.length, asked.length, 'every decision of hand ' + hand + ' has its review')
    for (const [i, { way, hint, most }] of asked.entries()) {
      const n = notes[i], d = kept[i], yours = n.choices.filter((c) => c.yours), best = n.choices.find((c) => c.type === n.best.type && c.amount === n.best.amount), own = hint.choices.some((c) => c.type === way.type && c.amount === way.amount)
      assert.deepEqual([n.type, n.amount, d.type, d.amount], [way.type, way.amount, way.type, way.amount]); assert.deepEqual(yours.map((c) => [c.type, c.amount]), [[way.type, way.amount]]); assert.equal(n.evUnit, unit)
      assert.ok(n.choices.every((c) => c.ev <= best.ev)); assert.ok(near(n.loss, best.ev - yours[0].ev)); assert.ok(d.loss >= 0 && Number.isFinite(d.value)); assert.deepEqual(d.best, n.best); assert.ok(near(sum(n.choices.map((c) => c.share)), 100))
      for (const c of [n, n.best, ...n.choices]) assert.equal(c.allIn === true, c.type === 'raise' && c.amount === most, 'all-in is the whole stack of the user')
      if (own) { met.own++; assert.deepEqual(n.choices.map(({ yours, allIn, ...c }) => c), hint.choices, 'help and review say the same') } else if (way.type === 'raise' && !yours[0].also) sameBet(yours[0], hint, n); else { if (way.type === 'raise') met.extra++; else met.limp++; assert.equal(yours[0].share, 0); assert.equal(n.choices.length, hint.choices.length + 1) }
    }
  }
  assert.ok(met.own > 5 && met.extra > 1, JSON.stringify(met)); t.diagnostic(JSON.stringify(met))
})

test('a user with more chips goes all-in: that is the all-in the solver considers, not a size of the user', needs, async () => {
  const solver = await real(), game = session(null, { solver, ...CALM }), { s, history } = game, reviews = new Map(), mine = []; s.on('change', () => { const [v] = s.view().tables; if (v?.review) reviews.set(v.hand, v.review) })
  s.start({ ...MAX, mode: 'practice', seats: 2, stacks: [100, 5], you: true });      // so few chips that the solver itself thinks of an all-in, also in a small pot
  const enough = () => mine.length >= 8 && history.hands.some((h) => h.hand >= mine.at(-1).hand)
  for (;;) {
    await until(() => enough() || s.view().tables[0].status === 'your-turn', LONG); if (enough()) break
    const [{ turn, hand, street, seats }] = s.view().tables, at = { table: 1, hand, revision: turn.revision }, all = turn.canRaise && street !== 'preflop' && turn.maxRaiseTo > 3000
    if (all) { await s.hint(at); mine.push({ hand, amount: turn.maxRaiseTo, most: seats[1].stack + seats[1].bet, hint: s.view().tables[0].turn.hint }) }
    s.act({ ...at, ...(all ? { type: 'raise', amount: turn.maxRaiseTo } : { type: turn.canCheck ? 'check' : 'call', amount: 0 }) }); await new Promise(setImmediate)
  }
  s.stop(); clean(game); let met = 0
  for (const { hand, amount, most, hint } of mine) {
    const review = reviews.get(hand).find((n) => n.amount === amount), yours = review.choices.find((c) => c.yours), listed = hint.choices.some((c) => c.type === 'raise' && c.amount >= most)      // the smallest raise that is allowed can already be more than the other one has
    if (listed) { met++; assert.equal(yours.allIn, true); sameBet(yours, hint, review); assert.equal(history.decisions.find((d) => d.hand === hand && d.amount === amount).choices.some((c) => c.also), false) } else assert.equal(yours.also, true)
  }
  assert.ok(met >= 3, 'only ' + met + ' of ' + mine.length)
})

test('a cash game with the old way of deciding goes on when more has been bought than the old way can calculate with', needs, async () => {
  const solver = await real(), first = session(); first.s.start({ ...MAX, mode: 'cash', tables: 1, stackBB: 1000, solver: '5.39' }); await until(() => first.history.hands.length); first.s.stop(); const saved = again(first.s.saved()), [{ cash }] = saved.tables
  for (const [chips, mode, answers] of [[1000000, '5.39', true], [1000001, '5.40', false]]) {
    cash.stacks = cash.stacks.map(() => chips); cash.accounts = cash.accounts.map((a) => ({ ...a, rebuy: chips - a.buyIn, rebuys: 1 })); const x = session(null, { solver, ...CALM }); x.s.start(saved.config, saved); await until(() => x.history.decisions.length > 7 || state(x.s) === 'paused', LONG); x.s.stop(); clean(x)
    const hand = x.history.decisions[0].hand, used = new Set(x.history.decisions.filter((d) => d.hand === hand).map((d) => d.mode)); assert.deepEqual([...used], [mode], chips + ' chips each')
    // why it is this number: the old program refuses a single chip more
    const rows = [[chips - 10, 0, 10, 0], ...new Array(5).fill([chips - 10, 0, 10, 1]), [chips - 60, 50, 60, 0], [chips - 110, 100, 110, 0]], wire = ['9 0 0 100 200 50 49', ...rows.flat(), 1, ...new Array(8).fill(0), ...new Array(8).fill('100 85 65 40')].join(' ')
    assert.equal(await solver.decide({ wire, version: '5.39', deadline: performance.now() + 10000 }).then(() => true, (e) => { assert.equal(e.code, 'refused-input'); return false }), answers)
  }
})

test('all those questions described their tables, and no process is left', needs, async () => { const solver = await real(); await until(() => solver.status().busy === 0, 3000); assert.ok(proofs.count > 800, 'only ' + proofs.count) })
