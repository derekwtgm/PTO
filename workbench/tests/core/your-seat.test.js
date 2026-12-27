'use strict'
// The user plays seat 1 (SPEC.md 4.6): waiting for the user, actions, help from the solver, and the review of the user's decisions.
const test = require('node:test'), assert = require('node:assert/strict')
const { GameTable } = require('../../app/service/table.js'), { shown } = require('../../app/service/decision.js'), { chipValue } = require('../../app/service/worth.js')
const { proofs, unproved, replay, think, until, sleep, session, code, state, table, MAX } = require('./helpers.js')

const at = (s) => table(s, 1), tick = () => new Promise(setImmediate)
/** Waits for the next turn of the user. What a request has started goes on first, as between two requests of the page. */
async function myTurn(s, ms) { await tick(); await until(() => at(s).status === 'your-turn', ms, 'your turn'); await tick(); return at(s) }
/** A game with the user in seat 1, at the user's first turn. */
async function sit(behave, over = {}, options) { const x = session(behave, options); x.s.start({ ...MAX, you: true, ...over }); await myTurn(x.s); return x }
const move = (s, type, amount) => { const { hand, revision } = at(s).turn; s.act({ table: 1, hand, revision, type, amount }) }
/** Plays on without risk until it is the user's turn in a situation that is wanted. */
async function reach(s, wanted) {
  for (let i = 0; i < 2000; i++) {
    await myTurn(s); const t = at(s); if (wanted(t.turn, t)) return t
    move(s, t.turn.canCheck ? 'check' : 'call'); await until(() => at(s).revision !== t.revision || at(s).hand !== t.hand)
  }
  throw new Error('This situation never came')
}
const askHint = (s) => { const { hand, revision } = at(s).turn; return s.hint({ table: 1, hand, revision }) }
const refusal = async (fn) => { try { await fn() } catch (e) { return [e.name, e.code, e.message] } return ['accepted'] }
/** How unsure the difference of each choice of an answer to its best one is: what the solver tells for both of them together, and nothing where every hand was counted. */
function unsure(r) {
  const best = r.choices.reduce((a, x) => x.value > a.value ? x : a)
  return (c) => c === best || r.method === 'exact' ? 0 : c.noise === undefined ? Math.hypot(c.se || 0, best.se || 0) : Math.hypot(c.noise, best.noise)
}
/** What one chip is worth to the player in prize money. q: what the question says. */
const chipOf = (q) => chipValue({ prizes: q.prizes, others: (q.field || []).map(([chips, players]) => ({ chips, players })), chips: q.chips, seat: q.seat }).value
/** What the page is told about an answer and its choices. unit: chips or prize units in one unit of the page. noise: see unsure(). */
const calculated = (r) => ({ learned: r.learned, mode: r.mode, samples: r.samples, ...(r.mode === '5.41' ? { method: r.method, gap: Math.max(0, r.gap), adapted: r.adapted, ...(r.risk ? { risk: r.risk } : {}) } : {}) })
const told = (c, unit, noise) => ({ type: c.type, amount: c.amount, ev: c.value / unit, share: c.share / 10, ...(c.also ? { also: true } : {}), ...(c.learned === undefined ? {} : { learned: c.learned / 10, se: c.se / unit, noise: noise(c) / unit }) })
/** What an action would change. */
const picture = ({ s, history, solver }) => { const v = s.view(); return JSON.stringify([v.tables.map(({ stats: { p50, p95, ...stats }, ...t }) => [t, stats]), v.session.totals, v.session.state, history.order.length, solver.asked]) }
/** Waits until nothing moves any more: with several tables an answer can still be on its way when the solver stops answering. */
const still = async (x) => { for (let same = 0, was = ''; same < 25;) { await new Promise(setImmediate); const now = picture(x); same = now === was ? same + 1 : 0; was = now } }
/** Every decision of a hand is there once, before its hand, and nothing comes after the end. */
function orderly(history) {
  const hands = new Map(), ids = new Set(); let open = [], over = false
  for (const [kind, x] of history.order) {
    if (kind === 'begin') { over = false; continue }
    assert.equal(over, false, 'something was written after the end: ' + kind); if (kind === 'end') over = true
    if (kind === 'decision') { assert.ok(!ids.has(x.id), 'a decision was written twice'); ids.add(x.id); open.push(x) }
    if (kind !== 'hand') continue
    const key = [x.session, x.table, x.hand].join(); assert.ok(!hands.has(key), 'a hand was written twice'); hands.set(key, x)
    assert.deepEqual(open.map((d) => [d.session, d.table, d.hand, d.seat, d.type, d.amount, d.street]), x.actions.map((a) => [x.session, x.table, x.hand, a.seat, a.type, a.amount, a.street])); open = []
  }
  assert.deepEqual(open, [], 'decisions without their hand'); return hands
}

test('the game goes on at once and then waits for the user as long as it takes', async () => {
  const { s, solver, history } = session(); s.start({ ...MAX, tables: 4, you: true }); let v = s.view(); assert.equal(code(() => s.start(MAX)), 'already-playing')
  assert.equal(v.session.state, 'running'); assert.equal(v.session.text, 'You are playing'); assert.equal(v.session.step, null); assert.deepEqual([v.tables.length, v.session.config.tables], [1, 1]); assert.equal(v.tables[0].you, 0)
  await reach(s, (t) => t.canRaise); const { asked } = solver, before = picture({ s, solver, history }); await sleep(400); assert.equal(solver.asked, asked); assert.equal(picture({ s, solver, history }), before)
  v = at(s); assert.deepEqual([v.status, v.text, v.actor, v.decision], ['your-turn', 'Your turn', 0, null]); assert.deepEqual([v.turn.hand, v.turn.revision, v.turn.seat, v.turn.hint], [v.hand, v.revision, 0, null]); assert.equal(v.turn.sizes.at(-1).to, v.turn.maxRaiseTo)
  assert.ok(!history.events.some((e) => e.code === 'checked')); s.stop()
})

test('one action is carried out once, whatever is pressed twice', async () => {
  const { s, history } = await sit(); let mine = 0
  for (let i = 0; i < 40; i++) {
    await myTurn(s); const { turn } = at(s), click = { table: 1, hand: turn.hand, revision: turn.revision, type: turn.canCheck ? 'check' : i % 3 ? 'call' : 'fold' }, did = () => at(s).hand === turn.hand ? at(s).actions.filter((a) => a.seat === 0).length : null
    const n = did(); s.act(click); assert.equal(did(), n + 1); mine++
    for (const again of [click, { ...click, type: 'raise', amount: turn.maxRaiseTo }, { ...click, revision: at(s).revision }, { ...click, revision: turn.revision + 1 }]) assert.ok(['not-your-turn', 'stale'].includes(code(() => s.act(again))))
    assert.equal(did(), n + 1); await until(() => at(s).revision !== turn.revision + 1 || at(s).hand !== turn.hand); assert.ok(['not-your-turn', 'stale'].includes(code(() => s.act(click))), 'a late double click')
  }
  await myTurn(s); s.stop(); assert.ok(history.decisions.filter((d) => d.by === 'you').length > mine - 6); assert.ok(history.decisions.every((d) => (d.by === 'you') === (d.seat === 0)))
  orderly(history)
})

test('an action is refused with a sentence, and changes nothing, in every state but the user\'s turn', async () => {
  let wait = false; const x = session(() => ({ never: wait })), { s } = x, any = { table: 1, hand: 1, revision: 1, type: 'fold' }, tries = async (what, want, say, args = any) => {
    for (const f of [() => s.act(args), () => s.hint(args)]) { const before = picture(x), [name, c, text] = await refusal(f); assert.deepEqual([name, c], ['UserError', want], what); assert.match(text, say, what); assert.match(text, /^[A-Z].*\.$/, what); assert.equal(picture(x), before, what) }
  }
  await tries('nothing started yet', 'no-table', /not open/)
  s.start({ ...MAX, you: true, ante: 'none' }); await myTurn(s); const { turn } = at(s), now = { table: 1, hand: turn.hand, revision: turn.revision, type: 'call' }
  for (const id of [0, 2, -1, 1.5, '1', null, undefined]) await tries('table ' + id, 'no-table', /not open/, { ...now, table: id })
  for (const old of [{ hand: turn.hand - 1 }, { hand: turn.hand + 1 }, { hand: undefined }, { revision: turn.revision - 1 }, { revision: turn.revision + 1 }, { revision: String(turn.revision) }, { revision: undefined }]) await tries('old', 'stale', /moved on/, { ...now, ...old })
  s.pause(); await tries('paused', 'not-playing', /paused.*Resume/, now); s.resume(); await myTurn(s); assert.equal(at(s).turn.revision, turn.revision)
  s.hold(1); await tries('on hold', 'not-playing', /paused.*Resume/, now); s.resume(); await myTurn(s)       // the only table is on hold: play is paused
  wait = true; s.act(now); await until(() => at(s).status === 'thinking'); const other = at(s); await tries('another player', 'not-your-turn', /not your turn/, { ...now, hand: other.hand, revision: other.revision })
  s.stop(); await tries('stopped', 'not-playing', /ended.*Start/, now)
  wait = false; s.start({ ...MAX, you: true }); await myTurn(s); s.emergency(); await tries('emergency', 'not-playing', /Reset/, now); s.reset(); await tries('reset', 'no-table', /not open/, now)
  s.start({ ...MAX, tables: 2 }); await until(() => state(s) === 'running' && at(s).actor === 0); s.pause(); s.resume(); wait = true; await still(x); const t = at(s); assert.equal(t.status, 'thinking'); await tries('a game of the solver alone', 'not-your-turn', /not your turn/, { table: 1, hand: t.hand, revision: t.revision, type: 'fold' }); s.stop()
})

test('an amount or an action that is not allowed is refused, and the turn stays', async () => {
  const x = await sit(undefined, { ante: 'none', seats: 4 }), { s } = x; let checks = 0, calls = 0
  const no = async (list, turn) => { for (const [type, amount] of list) { const before = picture(x), r = await refusal(() => unproved(() => s.act({ table: 1, hand: turn.hand, revision: turn.revision, type, amount }))); assert.deepEqual(r.slice(0, 2), ['UserError', 'illegal'], JSON.stringify([type, amount])); assert.match(r[2], /Choose something else\.$/); assert.equal(picture(x), before) } }
  for (const free of [false, true]) {
    const { turn } = await reach(s, (t) => t.canCheck === free && t.canRaise && t.minRaiseTo < t.maxRaiseTo)
    await no([['raise', turn.minRaiseTo - 1], ['raise', turn.maxRaiseTo + 1], ['raise', 0], ['raise', undefined], ['raise', -500], ['raise', turn.minRaiseTo + 0.5], ['raise', NaN], ['raise', Infinity], ['raise', String(turn.minRaiseTo)], ['raise', null], ['bet', turn.minRaiseTo], ['', 0], [undefined, 0], [null, 0], ['toString', 0], [free ? 'call' : 'check', 0]], turn)
    move(s, free ? 'check' : 'call'); if (free) checks++; else calls++
  }
  assert.deepEqual([checks, calls], [1, 1]); await myTurn(s); s.stop(); orderly(x.history)
})

test('the turn is offered exactly while the user can act', async () => {
  const { s } = await sit(() => ({ delay: 1 }), { speed: 'fast', seats: 2 }), seen = new Set(), wrong = []
  s.on('change', () => { const t = at(s); seen.add(t.status); if (!!t.turn !== (t.status === 'your-turn')) wrong.push(t.status) })      // heads-up the user often acts twice in a row
  for (let i = 0; i < 12; i++) { await myTurn(s); const { turn } = at(s); move(s, turn.canCheck ? 'check' : 'call'); await until(() => at(s).revision !== turn.revision) }
  assert.deepEqual(wrong, []); assert.ok(seen.has('acting') && seen.has('your-turn')); await myTurn(s)
  // paused: the turn is still there, so that nothing on the page is lost, but it has to wait
  const { turn } = at(s); s.pause(); assert.equal(at(s).status, 'paused'); assert.deepEqual(at(s).turn, turn); s.resume(); await myTurn(s); assert.deepEqual(at(s).turn, turn); s.stop(); assert.equal(at(s).turn, null)
})

test('pause, resume, hold and "Try again" during the user\'s turn bring the same turn back', async () => {
  const x = await sit(), { s, history } = x
  for (let i = 0; i < 25; i++) {
    await myTurn(s); const { hand, turn, seats: { 0: me }, board, pot } = at(s), same = () => { const t = at(s); assert.deepEqual([t.hand, t.turn, t.seats[0], t.board, t.pot], [hand, turn, me, board, pot]) }
    if (i % 5 === 0) { s.pause(); await sleep(3); s.resume() } else if (i % 5 === 1) { s.hold(1); assert.deepEqual([state(s), s.view().session.reason.code, at(s).held.code, at(s).turn], ['paused', 'all-held', 'user', null]); s.resume() } else if (i % 5 === 2) { s.hold(1); s.release(1); assert.equal(state(s), 'paused'); s.resume() } else if (i % 5 === 3) { s.pause(); s.resume(); s.pause(); s.resume() } else s.setSpeed(i % 2 ? 'max' : 'fast')
    await myTurn(s); same(); move(s, turn.canCheck ? 'check' : i % 2 ? 'call' : 'fold')
  }
  await myTurn(s); s.stop(); orderly(history); assert.ok(history.hands.length > 8); assert.ok(!history.events.some((e) => /^(late|refused)/.test(e.code)))
})

test('the time the user takes is in no statistics', async () => {
  const { s, history } = await sit(() => ({ delay: 2 }), { speed: 'max' })
  for (let i = 0; i < 6; i++) { await myTurn(s); await sleep(120); move(s, 'fold'); await until(() => at(s).status !== 'your-turn') }
  await myTurn(s); const { count, max } = s.latency, others = at(s).actions.filter((a) => a.seat).length; s.stop()
  const mine = history.decisions.filter((d) => d.by === 'you'), theirs = history.decisions.filter((d) => d.by === 'solver'); assert.ok(mine.length >= 6 && mine.every((d) => d.ms === null && d.tries === null && d.lastMs === null && d.solverMs === null && d.waitMs === null && d.mode === '5.41')); assert.ok(theirs.every((d) => d.ms > 0))
  assert.ok(others > 0); assert.equal(count, theirs.length, 'the times of the others are counted when the hand is over'); assert.ok(max < 110, 'the slowest took ' + max); assert.ok(history.hands.every((h) => h.actions.every((a) => (a.ms === null) === (a.seat === 0))))
  assert.equal(s.view().session.totals.confirmed, s.view().session.totals.decisions)
})

// ---- help

test('help: the choice the solver takes most often, and all choices, from the same question as at any other seat', async () => {
  for (const over of [{}, { mode: 'tournament', payouts: 'top3' }, { solver: '5.40' }, { solver: '5.39' }, { solver: '5.39', players: ['wild', '5.41', ...new Array(6).fill('5.39')] }]) {
    const { s, solver } = await sit(({ seat, reading, version }) => ({ delay: seat === 0 && !reading && version !== '5.39' ? 20 : 0 }), over); const before = solver.asked, t = at(s)
    const one = askHint(s); assert.deepEqual(at(s).turn.hint, { state: 'asking', text: 'The solver is thinking' }); const two = askHint(s); await Promise.all([one, two]); assert.equal(solver.asked, before + 1, 'asked twice')
    const q = solver.log.at(-1), g = think(q), asked = replay(q.wire), { hint } = at(s).turn, prize = over.payouts === 'top3', unit = prize ? 100 : t.bb
    assert.equal(q.version, over.solver ? '5.40' : '5.41', 'help comes from the version that plays, or from 5.40 beside 5.39'); assert.equal(asked.also, 0); if (!over.solver) assert.deepEqual([asked.effort, asked.style, asked.seat], [3, null, 0], 'more is calculated for the user, whatever stands in the list of players for this seat')
    const top = [...g.choices].sort((a, b) => b.share - a.share)[0]; assert.deepEqual(hint, { state: 'ready', text: '', type: top.type, amount: top.amount, evUnit: prize ? 'prize' : 'bb', ...calculated(g), choices: g.choices.map((c) => told(c, unit, unsure(g))) })
    await askHint(s); assert.equal(solver.asked, before + 1); assert.equal(at(s).decision, null); move(s, t.turn.canCheck ? 'check' : 'call'); assert.ok(!at(s).turn); await myTurn(s); assert.equal(at(s).turn.hint, null, 'help belongs to one turn'); s.stop()
  }
})

test('help on a solved river: the solver tells how unsure every difference is, with prizes in prize money', async () => {
  for (const over of [{ ante: 'none' }, { mode: 'tournament', payouts: 'top3' }]) {
    const { s, solver } = await sit(undefined, { ...over, seats: 3, stackBB: 200 }), river = (turn, t) => t.street === 'river' && !turn.hint && t.seats.filter((x) => !x.folded && !x.out).length === 2; let hint
    do { await reach(s, river); await askHint(s); ({ hint } = at(s).turn) } while (hint.method !== 'solved')
    const g = think(solver.log.at(-1)), noise = unsure(g), unit = over.mode ? 100 : at(s).bb; assert.equal(hint.evUnit, over.mode ? 'prize' : 'bb'); assert.deepEqual(hint.choices, g.choices.map((c) => told(c, unit, noise))); assert.equal(hint.choices.filter((c) => c.noise > 0).length, g.choices.length - 1); s.stop()
  }
})

test('help that fails or comes too late does no harm', async () => {
  let how = {}; const { s, solver } = await sit(({ seat, also }) => seat === 0 && !also ? how : {}, { ante: 'none' })
  for (const bad of [{ error: 'crash' }, { error: 'refused-input' }, { error: 'late' }, { reply: () => ({}) }, { reply: (r) => ({ ...r, id: 1 }) }, { reply: (r) => ({ ...r, choices: [] }) }]) {
    how = bad; await askHint(s); assert.deepEqual(at(s).turn.hint, { state: 'failed', text: 'The solver could not answer. Please try again.' }, JSON.stringify(bad)); assert.deepEqual([state(s), at(s).status, at(s).held], ['running', 'your-turn', null])
  }
  how = {}; await askHint(s); assert.equal(at(s).turn.hint.state, 'ready', 'and it can be asked again')
  // the answer comes after the turn is over
  for (const end of [() => move(s, at(s).turn.canCheck ? 'check' : 'fold'), () => { s.pause(); s.resume() }, () => { s.hold(1); s.resume() }]) {
    await reach(s, (t) => t.hint === null); how = { delay: 40 }; const asked = askHint(s); await sleep(5); end(); await myTurn(s); assert.equal(at(s).turn.hint, null); await asked; await sleep(45); assert.equal(at(s).turn.hint, null, 'help for an earlier turn is not shown'); how = {}
  }
  const open = askHint(s); how = {}; s.stop(); await open; assert.equal(at(s).turn, null); assert.equal(solver.open.size, 0)
  // no solver: help fails, the game itself does not mind before it needs the solver
  const y = await sit(); y.solver.state = 'missing'; await askHint(y.s); assert.equal(at(y.s).turn.hint.state, 'failed'); assert.equal(state(y.s), 'running'); y.solver.state = 'ready'; await askHint(y.s); assert.equal(at(y.s).turn.hint.state, 'ready'); y.s.stop()
})

// ---- the review

test('what the solver often does itself counts as a loss only when the loss is clear and more than a small mistake', () => {
  const { reviewed } = require('../../app/service/session.js')
  const dear = (value, noise, share, pot = 1000) => {
    const r = { method: 'played', gap: 0, adapted: [], samples: 1000, exact: false, close: false, learned: true, mode: '5.41', assumed: [], choices: [{ type: 'call', amount: 0, value: 500, se: 9, noise: 0, share: 1000 - share }, { type: 'fold', amount: 0, value, se: 0, noise, share }] }
    const { kept, told } = reviewed(r, { type: 'fold', amount: 0, street: 'flop', bb: 100, pot, utility: 'chips' }, { view: {} }); assert.equal(kept.dear, told.dear); assert.deepEqual([kept.loss, told.loss, told.noise], [500 - value, (500 - value) / 100, noise / 100]); return told.dear === true
  }
  assert.equal(dear(400, 10, 300), true); assert.equal(dear(400, 60, 300), false, 'it can be chance'); assert.equal(dear(460, 5, 300), false, 'less than half a big blind'); assert.equal(dear(400, 10, 300, 3000), false, 'less than 4 % of the pot'); assert.equal(dear(400, 10, 200), false, 'not often: a loss like any other')
})

test('the review: a bet that is only rounded in another way than a size of the solver is that size, and an all-in is told as one', () => {
  const { reviewed } = require('../../app/service/session.js'), view = { seat: 0, bb: 100, currentBet: 0, rows: [[5000, 0, 0, 0], [4000, 0, 0, 0]], legal: { minRaiseTo: 100, maxRaiseTo: 5000 } }, x = { se: 9, noise: 9, share: 0, learned: 0 }
  const of = (d, more) => reviewed({ method: 'played', gap: 0, adapted: [], samples: 1000, exact: false, close: false, learned: true, mode: '5.41', assumed: [], choices: [{ ...x, type: 'check', amount: 0, value: 0 }, { ...x, type: 'raise', amount: 285, value: 1596, noise: 0, share: 840, learned: 840 }, { ...x, type: 'raise', amount: 4000, value: 900, share: 160, learned: 160 }, ...more] }, { amount: 0, street: 'flop', bb: 100, pot: 570, utility: 'chips', ...d }, { view })
  const lines = ({ told }) => told.choices.map((c) => [c.type, c.amount, c.ev, c.share, ...['also', 'yours', 'allIn'].filter((k) => c[k])])
  // half the pot by the button is 290 chips, the solver bets 285: one line with its value and its share, and nothing is lost
  const half = of({ type: 'raise', amount: 290 }, [{ ...x, type: 'raise', amount: 290, value: 1595, also: true }]); assert.deepEqual(lines(half), [['check', 0, 0, 0], ['raise', 290, 15.96, 84, 'yours'], ['raise', 4000, 9, 16]]); assert.deepEqual([half.told.best, half.told.loss, half.kept.loss, half.kept.choices.length, half.told.allIn], [{ type: 'raise', amount: 290 }, 0, 0, 3, undefined])
  assert.deepEqual(lines(of({ type: 'raise', amount: 280 }, [{ ...x, type: 'raise', amount: 280, value: 1595, also: true }])), [['check', 0, 0, 0], ['raise', 280, 15.96, 84, 'yours'], ['raise', 4000, 9, 16]], 'also when the page writes 2.8 for the one and 2.9 for the other')
  assert.deepEqual(lines(of({ type: 'raise', amount: 300 }, [{ ...x, type: 'raise', amount: 300, value: 1595, also: true }])).map((c) => c[1]), [0, 285, 4000, 300], 'a bet that differs more keeps its own line')
  // nobody can match more than 4,000 chips, which is how the solver names an all-in; the user has put in 5,000
  const all = of({ type: 'raise', amount: 5000 }, []); assert.deepEqual(lines(all).at(-1), ['raise', 5000, 9, 16, 'yours', 'allIn']); assert.equal(all.told.allIn, true); assert.deepEqual(all.kept.best, { type: 'raise', amount: 285 })
  const missed = of({ type: 'check' }, [{ ...x, type: 'raise', amount: 5000, value: 2000, also: true }]); assert.deepEqual([missed.told.best, missed.kept.best], [{ type: 'raise', amount: 5000, allIn: true }, { type: 'raise', amount: 5000, allIn: true }])
})

test('the review: every decision of the user with its values, the best choice and the loss', async () => {
  const extra = new Set(), met = {}, taste = { often: 0, dear: 0, 'dear for prizes': 0, less: 0, 'less for prizes': 0 }        // extra: choices the solver would not have considered, but has valued for the review; met: how the answers were calculated; taste: how many choices that the solver often makes itself cost little, and too much, and of how many losses only a small mistake counts
  let rich = 0, allIn = 0
  for (const over of [{ ante: 'none' }, { mode: 'tournament', payouts: 'top3', ante: 'big' }, { ante: 'none', solver: '5.40' }, { stacks: [90, 20, 25] }]) {
    const { s, solver, history } = await sit(undefined, { ...over, seats: 3 }), prize = over.mode === 'tournament', newest = !over.solver; let rows = 0
    const reviews = new Map(); s.on('change', () => { const t = at(s); if (t.review) { assert.equal(t.status, 'result'); reviews.set(t.hand, t.review) } })
    for (let hand = at(s).hand; reviews.size < 12;) {
      const did = []
      for (let t; (t = await myTurn(s)).hand === hand;) {      // plays on in this hand; the first raise has an amount the solver would not think of
        const { turn } = t, odd = hand % 5 === 0 ? turn.maxRaiseTo - 1 : Math.min(turn.maxRaiseTo - 1, turn.minRaiseTo + Math.max(9, Math.ceil(turn.minRaiseTo / 25))), type = turn.canRaise && odd > turn.minRaiseTo && !did.some((d) => d.type === 'raise') && hand % 4 ? 'raise' : turn.canCheck ? 'check' : 'call', amount = type === 'raise' ? odd : 0
        // what nobody at the table can match any more is no bigger bet: 5.41 is asked about the bet that somebody can still match, the user is told the own amount
        const most = newest ? Math.max(turn.minRaiseTo, ...t.seats.slice(1).filter((x) => !x.folded && !x.out && x.stack).map((x) => x.stack + x.bet)) : Infinity, also = type === 'raise' ? Math.min(odd, most) : type === 'call' ? 1 : 0; if (also > 1 && also < odd) rich++
        const n = solver.log.length; move(s, type, amount); const { wire, version } = solver.log[n]; did.push({ type, amount, also, street: t.street, wire, version, bb: t.bb, all: turn.maxRaiseTo }); assert.equal(replay(wire).also, also)
      }
      const review = reviews.get(hand), records = history.decisions.filter((d) => d.hand === hand && d.by === 'you'); hand = at(s).hand
      if (!did.length) continue
      assert.deepEqual([review.length, records.length], [did.length, did.length])
      did.forEach((d, i) => {
        const r = think(d); if (d.type === 'raise') r.choices.find((c) => c.type === 'raise' && c.amount === d.also).amount = d.amount
        const best = r.choices.reduce((a, c) => c.value > a.value ? c : a), yours = r.choices.find((c) => c.type === d.type && c.amount === d.amount), unit = prize ? 100 : d.bb, loss = best.value - yours.value, noise = newest ? unsure(r) : null, asked = replay(d.wire), pot = asked.rows.reduce((a, x) => a + x[2], 0), limit = newest ? Math.max(0.5 * d.bb, 0.04 * pot) * (prize ? chipOf(asked) : 1) : 0
        // what the learned strategy does itself in one of ten cases or more is no more than a small mistake; of a raise all its raises count. A fold or a call that the solver now takes at least every second time counts, too
        const itself = !newest || !r.learned || r.adapted.length ? 0 : d.type === 'raise' ? r.choices.filter((c) => c.type === 'raise').reduce((a, c) => a + c.learned, 0) : Math.max(yours.learned, d.type !== 'check' && yours.share >= 500 ? yours.share : 0), less = itself >= 100 && loss > limit, counts = less ? { counts: limit / unit } : {}; if (less) taste[prize ? 'less for prizes' : 'less']++
        const whole = (c) => c.type === 'raise' && c.amount === d.all ? { allIn: true } : {}, first = { type: best.type, amount: best.amount, ...whole(best) }; if (first.allIn) allIn++
        const dear = newest && !less && (yours.share >= 250 || r.choices.every((c) => c.share <= yours.share)) && loss > 2 * noise(yours) && loss > limit ? { dear: true } : {}; if (dear.dear) taste[prize ? 'dear for prizes' : 'dear']++; else if (newest && yours.share >= 250 && loss > 2 * noise(yours)) taste.often++
        assert.deepEqual(review[i], { street: d.street, type: d.type, amount: d.amount, best: first, loss: loss / unit, ...(newest ? { noise: noise(yours) / unit } : {}), ...counts, ...dear, evUnit: prize ? 'prize' : 'bb', ...calculated(r), choices: r.choices.map((c) => ({ ...told(c, unit, noise), ...whole(c), ...(c === yours ? { yours: true } : {}) })) })
        const h = records[i], again = shown(h); assert.deepEqual([again.loss, again.noise, h.noise, again.dear, again.counts, h.counts], [review[i].loss, review[i].noise, newest ? noise(yours) : undefined, dear.dear, counts.counts, less ? limit : undefined], 'the replay knows as much as the review')
        if (yours !== best && noise?.(yours)) met[r.method + (prize ? ' for prizes' : '')] = (met[r.method + (prize ? ' for prizes' : '')] || 0) + 1
        assert.deepEqual([h.type, h.amount, h.best, h.loss, h.value, h.samples, h.learned, h.utility, h.choices.length, h.mode, d.version, h.method], [d.type, d.amount, first, loss, yours.value, r.samples, r.learned, prize ? 'ICM' : 'chips', r.choices.length, over.solver || '5.41', over.solver || '5.41', r.method]); rows++
        assert.deepEqual(h.choices.map((c) => c.also === true), r.choices.map((c) => c.also === true)); if (yours.also) { assert.equal(yours.share, 0); extra.add(d.type) }
      })
    }
    assert.ok(rows >= 15, 'only ' + rows); s.stop(); orderly(history)
  }
  assert.deepEqual([...extra].sort(), ['call', 'raise']); assert.ok(rich > 0, 'the user has bet more than anybody can match'); assert.ok(allIn > 0, 'to go all-in was best at least once'); for (const how of ['played', 'solved']) for (const what of ['', ' for prizes']) assert.ok(met[how + what] > 0, how + what + ': ' + JSON.stringify(met)); assert.ok(Object.values(taste).every((n) => n > 0), JSON.stringify(taste))
})

/** The user gives up or checks until the hand is over. Returns the number of the hand. */
async function giveUp(s) { const { hand } = at(s); move(s, at(s).turn.canCheck ? 'check' : 'fold'); await tick(); while (at(s).hand === hand && at(s).status !== 'result') { if (at(s).status === 'your-turn') move(s, at(s).turn.canCheck ? 'check' : 'fold'); await sleep(1) } return hand }

test('the review shows the decisions in the order they were made, whatever comes back first', async () => {
  let n = 0; const { s } = await sit(({ also, seat }) => seat === 0 ? { delay: [120, 1, 60, 1][n++ % 4] } : {}, { ante: 'none', speed: 'max', seats: 2 }), shown = []
  s.on('change', () => { const t = at(s); if (t.review && !shown.some((x) => x.hand === t.hand)) shown.push({ hand: t.hand, review: t.review, did: t.actions.filter((a) => a.seat === 0).map((a) => [a.street, a.type, a.amount]) }) })
  for (let last = 0; shown.filter((x) => x.review.length > 2).length < 3;) { const t = await myTurn(s); if (t.hand !== last) { last = t.hand; n = 0 } move(s, t.turn.canCheck ? 'check' : 'call') }
  s.stop(); for (const x of shown) assert.deepEqual(x.review.map((r) => [r.street, r.type, r.amount]), x.did, 'hand ' + x.hand)
})

test('a review that comes too late is left out, and never shown with a later hand', async () => {
  let slow = true; const { s, history } = await sit(({ seat }) => slow && seat === 0 ? { delay: 3300 } : {}), seen = new Map(); s.on('change', () => { const t = at(s); if (t.review && !seen.has(t.hand)) seen.set(t.hand, [t.review, performance.now()]) })
  const first = await giveUp(s), began = performance.now(); slow = false; await until(() => seen.has(first)); const [review, when] = seen.get(first); assert.deepEqual(review, []); assert.ok(when - began > 2800 && when - began < 3250, 'waited ' + (when - began))
  const { hand } = await myTurn(s); assert.ok(hand > first); await sleep(600)       // in this time the answer to the old question arrives
  const [late] = history.decisions.filter((d) => d.hand === first && d.by === 'you'); assert.deepEqual([late.samples, late.value, late.best, late.loss, late.choices, late.assumed], [0, null, null, null, [], []])
  await giveUp(s); await until(() => history.hands.some((h) => h.hand === hand)); const did = history.hands.find((h) => h.hand === hand).actions.filter((a) => a.seat === 0); assert.deepEqual(seen.get(hand)[0].map((r) => [r.street, r.type]), did.map((a) => [a.street, a.type])); s.stop(); orderly(history)
})

test('a review that fails is left out, and nothing else changes', async () => {
  let bad = null; const { s, history } = await sit(({ seat }) => seat === 0 ? bad : {}), kinds = [{ error: 'crash' }, { error: 'refused-input' }, { reply: () => ({}) }, { reply: () => null }, { reply: (r) => ({ ...r, choices: r.choices.slice(0, 1) }) }, { reply: (r) => ({ ...r, build: 'x' }) }, {}]
  for (const kind of kinds) {
    bad = kind; let review = null; const { hand } = await myTurn(s), look = () => { if (at(s).hand === hand && at(s).review) ({ review } = at(s)) }; s.on('change', look); await giveUp(s); await until(() => history.hands.some((h) => h.hand === hand)); s.off('change', look)
    const mine = history.decisions.filter((d) => d.hand === hand && d.by === 'you'), good = kind === kinds.at(-1); assert.ok(mine.length > 0); assert.equal(review.length, good ? mine.length : 0, JSON.stringify(kind)); assert.ok(mine.every((d) => good ? d.samples >= 0 && d.best && d.loss >= 0 : d.samples === 0 && d.value === null && d.best === null && d.loss === null && !d.choices.length))
  }
  assert.ok(!history.events.some((e) => /^(late|refused|held|paused)/.test(e.code))); assert.deepEqual([s.view().session.totals.late, s.view().session.totals.refused], [0, 0]); await myTurn(s); s.stop(); orderly(history)
})

test('whatever ends the waiting for a review: every record is written once, the decisions before their hand', async () => {
  for (const how of ['nothing', 'pause', 'stop', 'emergency', 'pause and stop', 'hold', 'exit']) {
    const { s, history } = await sit(({ seat }) => seat === 0 ? { never: true } : {}), hand = await giveUp(s); assert.equal(at(s).status, 'result'); await sleep(20); assert.equal(history.hands.length, 0, 'the hand waits for its review'); assert.ok(!history.decisions.some((d) => d.hand === hand))
    const before = performance.now()
    if (how === 'pause' || how === 'pause and stop') s.pause(); if (how === 'pause and stop') s.stop(); if (how === 'stop') s.stop('exit', 'The program was closed.'); if (how === 'emergency') s.emergency(); if (how === 'hold') s.hold(1); if (how === 'exit') { s.stop(); s.emergency(); s.reset() }
    if (/stop|emergency|exit/.test(how)) assert.equal(history.hands.length, 1, how + ': written at once, before the program can end'); else await until(() => history.hands.length === 1, 4000)
    if (how !== 'nothing') assert.ok(performance.now() - before < 500, how + ' does not wait for the review'); await sleep(30); assert.equal(orderly(history).size, 1, how); assert.equal(history.hands[0].hand, hand)
    if (how === 'pause' || how === 'hold') { s.resume(); await myTurn(s); assert.ok(at(s).hand > hand); assert.equal(at(s).review, null) }
    if (!['emergency', 'exit'].includes(how) && state(s) !== 'stopped') s.stop(); orderly(history)
  }
})

test('whatever is pressed in the same moment as the action finds it done and written', async () => {
  for (const seats of [2, 8]) for (const how of ['stop', 'emergency', 'pause', 'hold']) {      // heads-up a fold ends the hand at once
    const { s, history } = await sit(() => ({}), { seats }), what = seats + ' players, ' + how; await reach(s, (t) => !t.canCheck); const { hand, actions } = at(s), { decisions, hands } = s.view().session.totals, over = seats === 2
    move(s, 'fold'); const v = at(s), { totals } = s.view().session
    assert.deepEqual([v.hand, v.status, v.actions.length, v.turn], [hand, over ? 'result' : 'acting', actions.length + 1, null], what); assert.deepEqual([totals.decisions, totals.confirmed, totals.hands], [decisions + 1, decisions + 1, hands + (over ? 1 : 0)], what)
    s[how](how === 'hold' ? 1 : undefined); const n = history.order.length
    if (how === 'stop' || how === 'emergency') { assert.equal(history.hands.some((h) => h.hand === hand), over, what); await sleep(20); assert.equal(history.order.length, n, what); orderly(history); continue }
    await sleep(20); s.resume(); await myTurn(s); s.stop(); assert.equal(orderly(history).size, history.hands.length); assert.equal(history.hands.filter((h) => h.hand === hand).length, 1, what + ': the hand goes on')
  }
})

test('stop in the middle of a hand: the cards stay hidden, and the hand is in no record', async () => {
  const { s, history } = await sit(); while (history.hands.length < 3) { const t = await myTurn(s); move(s, t.turn.canCheck ? 'check' : 'fold') }
  await reach(s, (t, v) => v.actions.length > 2); const { hand } = at(s); s.stop(); await sleep(10)
  assert.ok(at(s).seats.slice(1).every((x) => x.cards === null)); assert.equal(at(s).seats[0].cards.length, 2); assert.ok(!history.decisions.some((d) => d.hand === hand) && !history.hands.some((h) => h.hand === hand)); orderly(history)
})

test('a table that does not confirm the user\'s action is put on hold and starts again with a new hand', async () => {
  const { s, history } = await sit(), play = GameTable.prototype.play, { hand, turn } = at(s)
  GameTable.prototype.play = function (...a) { const run = this.t.execute; this.t.execute = function (r, now) { this.execute = run; run.call(this, r, now); this.players[0].stack -= 1 } ; return play.apply(this, a) }
  let e; proofs.on = false; try { move(s, turn.canCheck ? 'check' : 'call') } catch (x) { e = x } finally { GameTable.prototype.play = play }
  if (!e) { await until(() => at(s).held); e = { code: 'sync' } }      // found at the next action
  proofs.on = true
  assert.equal(e.code, 'sync'); assert.equal(at(s).held.code, 'sync'); assert.match(at(s).held.text, /new hand\.$/); assert.deepEqual([state(s), at(s).turn], ['paused', null]); await sleep(10); assert.ok(!history.decisions.some((d) => d.hand === hand))
  s.resume(); const next = await myTurn(s); assert.ok(next.hand > hand); assert.equal(next.seats.reduce((a, x) => a + x.stack + x.total, 0), 8 * 2500); await giveUp(s); await until(() => history.hands.some((h) => h.hand === next.hand)); s.stop(); orderly(history)
})

test('out of the tournament: the user watches the others with open cards, then a new one starts', async () => {
  const { s, history } = await sit(undefined, { mode: 'tournament', seats: 4, stacks: [10, 60, 60, 60], blinds: 'turbo', levelHands: 2 }); let open = 0, closed = 0; const seen = new Set()
  s.on('change', () => {
    const t = at(s), others = t.seats.slice(1).filter((x) => !x.out); if (t.status !== 'thinking') return
    if (t.seats[0].out) { open++; seen.add(t.tournament.number); assert.ok(others.length > 1 && others.every((x) => x.cards.length === 2)); assert.deepEqual([t.turn, t.review, t.you], [null, null, 0]) } else { closed++; assert.ok(others.every((x) => x.cards === null)) }
  })
  for (const end = performance.now() + 30000; ;) {      // all-in every time: sooner or later the user is out before the others
    const { turn, tournament } = await myTurn(s, 20000); if (seen.size && tournament.number > Math.max(...seen)) break
    assert.ok(performance.now() < end, 'never out'); move(s, turn.canRaise ? 'raise' : turn.canCheck ? 'check' : 'call', turn.canRaise ? turn.maxRaiseTo : 0)
  }
  assert.ok(at(s).seats.slice(1).every((x) => x.cards === null)); assert.ok(open > 5 && closed > 5, open + ' and ' + closed); assert.ok(history.events.some((e) => e.code === 'tournament' && /^Seat [2-4] wins the tournament$/.test(e.text))); s.stop(); orderly(history)
})

test('who has a single chip left can put it in, and is told what the solver thinks of that', async () => {
  // In the question 1 stands for "to call", so this raise cannot be asked for by its amount. The solver values going all-in anyway.
  const { s, solver, history } = await sit(undefined, { mode: 'tournament', seats: 2, ante: 'none', blinds: 'own', levels: [{ sb: 1, bb: 2, ante: 0, hands: 200 }], stacks: [10, 10] }); let n = 0
  for (; n < 5000 && !history.decisions.some((d) => d.by === 'you' && d.type === 'raise' && d.amount === 1); n++) {
    const { turn } = await myTurn(s), one = turn.canRaise && turn.maxRaiseTo === 1; move(s, one ? 'raise' : turn.canCheck ? 'check' : turn.callAmount < at(s).seats[0].stack ? 'call' : 'fold', one ? 1 : 0); if (one) { assert.equal(replay(solver.log.at(-1).wire).also, 0); await myTurn(s) }
  }
  const d = history.decisions.find((x) => x.by === 'you' && x.type === 'raise' && x.amount === 1); assert.ok(d, 'it never came to that'); assert.deepEqual([d.allIn, d.paid, d.choices.length > 0, d.loss >= 0], [true, 1, true, true]); s.stop()
})
