'use strict'
// What solver 5.41 knows about the players of a table (docs/design-6.14.md 2.3, SPEC.md 4.10): read from every finished hand, kept with the table, saved with
// the game, and never the reason why the same seed gives another game.
const test = require('node:test'), assert = require('node:assert/strict')
const D = require('../../app/service/decision.js'), { STYLES } = require('../../app/service/config.js')
const { BUILD, FakeSolver, parts, think, readBrain, choose, game, session, until, sleep, state, table, actions, Luck, anything, needs, realSolver, MAX } = require('./helpers.js')

const again = (x) => JSON.parse(JSON.stringify(x)), code = (fn) => { try { fn() } catch (e) { return e.name === 'Refusal' ? e.code : e.stack } return 'accepted' }
let id = 0
/** Plays hands at a table alone. how: what the player to act does; without it what the stand-in for the solver decides. */
function hands(g, n, how) {
  for (const end = g.handNo + n; g.handNo < end;) {
    if (g.deal() === 'won') continue
    while (g.playing) { const k = g.issue(++id, 0), a = how && how(g.t); if (g.yours) { const x = a || think(k); g.play(k, x.type, x.amount, 1) } else g.commit(k, { reply: a ? choose(k, a.type, a.amount) : think(k) }, 1) }
    const last = g.reading(++id); if (last) g.learn(last, readBrain(last.wire))
  }
}
/** A finished hand without what differs from session to session. */
const plain = ({ session, startedAt, endedAt, source, ...h }) => JSON.stringify({ ...h, actions: h.actions.map(({ ms, ...a }) => a) })

test('after every hand the numbers of its players are read, for every later question', () => {
  const g = game({ seats: 4, adapt: 'own', adaptZ: 0, adaptLeast: 3 }); assert.deepEqual(g.habits, { hands: 0, seats: new Array(8).fill(null), unread: null }); assert.equal(g.reading(1), null, 'nothing was played yet')
  for (let n = 1; n <= 6; n++) {
    hands(g, 1); if (n < 6) assert.equal(g.reading(9), null, 'read once')
    assert.equal(g.habits.hands, n); assert.deepEqual(g.habits.seats.map((x) => x && x.hands), [n, n, n, n, null, null, null, null]); g.habits.seats.slice(0, 4).forEach((x) => { assert.equal(x.seen.length, D.KNOWN); assert.equal(x.seen[0], 1000 * n); assert.equal(x.used, n >= 3) })
    assert.deepEqual(g.view().habits, { hands: n, used: n >= 3 ? [0, 1, 2, 3] : [] })
  }
  // everything of it for the page, without the long list of numbers
  const { hands: all, z, least, seats } = g.known(); assert.deepEqual([all, z, least, seats.map((x) => x.seat), seats.map((x) => x.position)], [6, 0, 3, [0, 1, 2, 3], g.positions.slice(0, 4)])
  for (const x of seats) { assert.deepEqual(Object.keys(x).sort(), ['decisions', 'hands', 'loose', 'needed', 'position', 'seat', 'sure', 'traits', 'used']); assert.deepEqual([x.sure, x.needed], [99.5, 86.6]); assert.deepEqual(Object.keys(x.traits), ['plays', 'raises', 'allin', 'folds', 'calls', 'size']); assert.deepEqual(Object.keys(x.traits.plays).sort(), ['counts', 'decisions', 'did', 'most', 'usual', 'z']) }
  // in a tournament nothing is read about who is out, and a new tournament at the same table goes on with the same players
  const t = game({ mode: 'tournament', seats: 3, stackBB: 10, blinds: 'turbo', levelHands: 2 }, { seed: 3 }); let before = 0; hands(t, 60); assert.ok(t.round > 0); assert.equal(t.habits.hands, 60)
  const played = t.habits.seats.slice(0, 3).map((x) => x.hands); assert.ok(played.every((n) => n <= 60) && played.some((n) => n < 60) && Math.min(...played) > 10, played.join()); before = t.habits; t.renew(); assert.equal(t.habits, before)
})

test('only a player to whom somebody else adjusts is told as used: never the only solver itself, and never the user when only the help adjusts', () => {
  const told = (config) => { const g = game({ seats: 4, adapt: 'own', adaptZ: 0, adaptLeast: 1, ...config }); hands(g, 3); assert.ok(g.habits.seats.slice(0, 4).every((x) => x.used), 'everybody is watched'); const { seats } = g.known(), used = seats.filter((x) => x.used).map((x) => x.seat); assert.deepEqual(g.view().habits.used, used); assert.deepEqual(seats.filter((x) => Object.values(x.traits).some((t) => t.counts)).map((x) => x.seat), used, 'and no number of the others counts'); return used }
  assert.deepEqual(told({ players: ['solver', 'calls', 'wild', '5.40'] }), [1, 2, 3], 'one solver and three others'); assert.deepEqual(told({ solver: '5.40', players: ['wild', 'solver', '5.41', 'calls'] }), [0, 1, 3])
  assert.deepEqual(told({ you: true, players: ['solver', 'calls', 'wild', '5.40'] }), [1, 2, 3], 'only the help for the user adjusts'); assert.deepEqual(told({ you: true, players: ['solver', 'solver', 'wild', 'calls'] }), [0, 1, 2, 3], 'the solver adjusts to the user'); assert.deepEqual(told({}), [0, 1, 2, 3], 'four solvers')
  // whoever is out of a tournament adjusts to nobody until the next one begins: the only solver that is left has no sign then. When all of them are out, everything stays as it was
  for (const you of [false, true]) {
    const met = { both: 0, one: 0, none: 0 }
    for (let seed = 1; seed < 9; seed++) {
      const g = game({ mode: 'tournament', seats: 4, stackBB: 10, blinds: 'turbo', levelHands: 2, adapt: 'own', adaptZ: 0, adaptLeast: 1, you, players: ['solver', 'calls', 'solver', 'wild'] }, { seed })
      for (let n = 0; n < 30; n++) { hands(g, 1); const { seats, habits: { used } } = g.view(), left = [0, 2].filter((i) => !seats[i].out); met[['none', 'one', 'both'][left.length]]++; assert.deepEqual(used, left.length === 1 ? [0, 1, 2, 3].filter((i) => i !== left[0]) : [0, 1, 2, 3], JSON.stringify([you, seed, g.handNo, left])); assert.deepEqual(g.known().seats.filter((x) => x.used).map((x) => x.seat), used) }
    }
    assert.ok(met.both > 10 && met.one > 10 && met.none > 0, JSON.stringify(met))
  }
})

test('with every number stands how many decisions it comes from, and how many of them are of the same kind', () => {
  // the first 24 numbers after the hands: for each of 6 kinds of decisions how often each of 4 things was done. Every kind has another sum here, so a wrong one shows
  const seen = new Array(141).fill(0); [[1, 0, 0, 0], [0, 2, 0, 0], [0, 0, 4, 0], [0, 0, 0, 8], [5, 5, 5, 1], [32, 0, 0, 0]].forEach((k, i) => k.forEach((n, a) => { seen[1 + 4 * i + a] = 1000 * n })); seen[121] = 3000; seen[122] = 9000
  const all = { decisions: 63, most: 32 }, bet = { decisions: 54, most: 32 }, none = { decisions: 0, most: 0 }; assert.deepEqual(D.behind(seen), { plays: { decisions: 3, most: 2 }, raises: all, allin: all, folds: bet, calls: bet, size: { decisions: 12, most: 9 } }); assert.deepEqual(D.behind(new Array(141).fill(0)), { plays: none, raises: none, allin: none, folds: none, calls: none, size: none })
  const g = game({ seats: 3 }); hands(g, 5); g.known().seats.forEach((x) => assert.deepEqual(Object.fromEntries(Object.entries(x.traits).map(([k, { decisions, most }]) => [k, { decisions, most }])), D.behind(g.habits.seats[x.seat].seen)))
})

test('nothing is asked where nobody adjusts: other versions, practice opponents, and "off"', () => {
  for (const config of [{ solver: '5.40' }, { solver: '5.39' }, { adapt: 'off' }, { seats: 3, players: ['wild', '5.40', 'calls'] }, { seats: 2, players: ['5.39', '5.40'] }]) {
    const g = game(config); hands(g, 3); assert.deepEqual([g.habits, g.reading(1), g.view().habits, g.known()], [null, null, null, { hands: 0, z: null, least: null, seats: [] }], JSON.stringify(config)); assert.equal('seen' in g.record(), false)
  }
  for (const config of [{ seats: 3, solver: '5.40', players: ['wild', '5.41', 'calls'] }, { seats: 2, solver: '5.39', players: ['solver', '5.41'] }, { seats: 3, solver: '5.41', you: true, players: ['5.40', '5.40', 'wild'] }]) assert.ok(game(config).habits, 'one is enough, also the one who helps the user: ' + JSON.stringify(config))
})

test('the record of a hand tells what was known in it, in a game of the user', () => {
  const g = game({ seats: 3, you: true }), h = game({ seats: 3 }), one = (g) => { assert.equal(g.deal(), 'dealt'); while (g.playing) { const k = g.issue(++id, 0), x = think(k); if (g.yours) g.play(k, x.type, x.amount, 1); else g.commit(k, { reply: x }, 1) } }; let before = {}
  for (let n = 0; n < 5; n++) {
    one(g)
    assert.deepEqual([g.record().seen, g.record().trust], [before, { z: 1.5, least: 12 }]); assert.equal(Object.keys(g.record()).at(-1), 'seen', 'the long part of a line comes last'); const last = g.reading(++id); g.learn(last, readBrain(last.wire)); before = Object.fromEntries([0, 1, 2].map((seat) => [seat, g.habits.seats[seat].seen])); assert.equal(before[1].length, D.KNOWN)
  }
  hands(h, 3); assert.equal('seen' in h.record() || 'trust' in h.record(), false, 'the long numbers are kept only for a later review')
  const own = game({ seats: 3, you: true, adapt: 'own', adaptZ: 0.5, adaptLeast: 3 }); one(own); assert.deepEqual(own.record().trust, { z: 0.5, least: 3 }, 'a review needs the setting of the game')
})

test('an answer about the players is checked like every other', () => {
  const g = game({ seats: 3 }); hands(g, 2); assert.equal(g.deal(), 'dealt'); while (g.playing) { const k = g.issue(++id, 0); g.commit(k, { reply: think(k) }, 1) }
  const q = g.reading(7), good = readBrain(q.wire), [first] = good.seats, was = again(g.habits), one = (over) => ({ ...good, seats: [{ ...first, ...over }, ...good.seats.slice(1)] }), trait = (over) => one({ traits: { ...first.traits, calls: { ...first.traits.calls, ...over } } })
  const cases = [
    ['bad-reply', null], ['bad-reply', []], ['bad-reply', 'x'], ['wrong-solver', { ...good, build: 'x' }], ['wrong-solver', { ...good, id: 8 }], ['wrong-solver', { ...good, id: '7' }], ['wrong-solver', { ...good, mode: '5.41' }], ['wrong-solver', { ...good, mode: undefined }],
    ...[undefined, null, {}, [], good.seats.slice(1), [...good.seats, { ...first, seat: 3 }], [good.seats[1], first, good.seats[2]], [null, ...good.seats.slice(1)]].map((seats) => ['bad-reply', { ...good, seats }]),
    ...[undefined, null, first.seen.slice(1), [...first.seen, 0], first.seen.map(String), [...first.seen.slice(0, 130), 0.5], [first.seen[0] + 1000, ...first.seen.slice(1)], [first.seen[0] - 1000, ...first.seen.slice(1)]].map((seen) => ['bad-reply', one({ seen })]),
    ...[[30, -5000], [50, first.seen[26] + 90000], [80, 9500], [100, 0], [100, 50000], [123, 3 * first.seen[121] + 5000], [130, -3000], [135, 20000]].map(([i, x]) => ['bad-reply', one({ seen: first.seen.map((y, k) => k === i ? x : y) })]),
    ...[2, 4, '3', undefined].map((hands) => ['bad-reply', one({ hands })]), ['bad-reply', one({ hands: 4, seen: [4000, ...first.seen.slice(1)] })], ...[-1, 1.5, undefined, '3'].map((decisions) => ['bad-reply', one({ decisions })]), ...[-0.1, 1.1, NaN, undefined, null].map((loose) => ['bad-reply', one({ loose })]), ...[undefined, 1, 'yes'].map((used) => ['bad-reply', one({ used })]), ...['sure', 'needed'].flatMap((k) => [undefined, null, NaN, '5', -0.1, 100.1].map((x) => ['bad-reply', one({ [k]: x })])),
    ...[undefined, null, {}, 5].map((traits) => ['bad-reply', one({ traits })]), ...['did', 'usual', 'z'].flatMap((k) => [NaN, null, undefined, '1'].map((x) => ['bad-reply', trait({ [k]: x })])), ...[undefined, 1].map((counts) => ['bad-reply', trait({ counts })]),
  ]
  for (const [want, reply] of cases) { assert.equal(code(() => g.learn(q, reply)), want, JSON.stringify(reply).slice(0, 300)); assert.deepEqual(again(g.habits), was, 'nothing of a refused answer is kept') }
  g.learn(q, { ...good, seats: good.seats.map((x) => ({ ...x, loose: 0.123456, traits: { ...x.traits, calls: { did: 71.26, usual: 40.04, z: -0.0001, counts: true } } })) }); const [x] = g.habits.seats; assert.deepEqual([x.loose, x.traits.calls, Object.is(x.traits.calls.z, 0)], [0.123, { did: 71.3, usual: 40, z: 0, counts: true }, true])
})

test('in a session: what cannot be read does not count, is told in one line, and play goes on', async () => {
  let how = {}; const { s, history, solver } = session((q) => q.reading ? how : { delay: 1 }); s.start({ ...MAX, tables: 1 }); await until(() => history.hands.length > 3); assert.equal(table(s, 1).habits.hands, solver.read - (table(s, 1).habits.hands < solver.read ? 1 : 0))
  for (const [bad, why] of [[{ error: 'crash' }, 'crash'], [{ error: 'refused-input' }, 'refused-input'], [{ error: 'late' }, 'late'], [{ error: 'bad-reply' }, 'bad-reply'], [{ reply: () => ({}) }, 'wrong-solver'], [{ reply: (r) => ({ ...r, id: r.id + 1 }) }, 'wrong-solver'], [{ reply: (r) => ({ ...r, seats: r.seats.slice(1) }) }, 'bad-reply']]) {
    const told = history.events.length, known = table(s, 1).habits.hands; how = bad; await until(() => history.events.length > told + 1); how = {}; const e = history.events[told]; assert.equal(e.code, 'unread:' + why); assert.match(e.text, /^Hand \d+ does not count in what is known about the players\. /); assert.equal(e.table, 1); assert.ok(table(s, 1).habits.hands <= known + 1)
    const n = history.hands.length; await until(() => history.hands.length > n + 1); assert.ok(table(s, 1).habits.hands > known, 'later hands count again')
  }
  assert.equal(s.view().session.totals.refused, 0); assert.equal(table(s, 1).held, null); s.stop()
  const named = history.events.filter((e) => e.code.startsWith('unread:')).map((e) => Number(/^Hand (\d+)/.exec(e.text)[1])), { hands } = table(s, 1).habits; assert.equal(new Set(named).size, named.length, 'a hand is given up at once, and told only once')
  assert.ok([0, 1].includes(history.hands.length - named.length - hands), 'every other hand counts, perhaps without the last one: ' + JSON.stringify([history.hands.length, named.length, hands]))
})

test('in a session: what a hand has told is in the saved game at once, and also that it could not be read', async () => {
  for (const [how, hands] of [[{}, 1], [{ error: 'crash' }, 0]]) {
    let read = false; const { s } = session((q) => { if (q.reading) { read = true; return how } return { never: read } }); s.start({ ...MAX, mode: 'cash', tables: 1 })
    await until(() => table(s, 1)?.hand === 2 && table(s, 1).status === 'thinking'); s.stop(); const { habits } = s.saved().tables[0]; assert.deepEqual([habits.hands, habits.unread], [hands, null])
  }
})

test('in a session: a pause or a hold while a hand is read costs nothing, and the game stays the same', async () => {
  const wanted = { ...MAX, mode: 'cash', seats: 5, tables: 2, adapt: 'own', adaptZ: 0, adaptLeast: 1 }, never = session(); never.s.start(wanted); await until(() => never.history.hands.length > 60, 60000); never.s.stop(); const whole = new Map(never.history.hands.map((h) => [h.table + ' ' + h.hand, plain(h)]))
  let reading = null; const { s, history, solver } = session((q) => { if (!q.reading) return {}; reading = q; return { delay: 3 } }); s.start(wanted); await until(() => state(s) === 'running')
  for (let i = 0; i < 24; i++) {
    reading = null; await until(() => reading !== null && [...solver.open].some((q) => q.reading)); const open = [...solver.open].filter((q) => q.reading).length; assert.ok(open > 0)
    if (i % 3 === 0) { s.pause(); assert.equal(solver.open.size, 0); await sleep(5); s.resume() } else if (i % 3 === 1) { s.hold(1); await sleep(4); s.release(1) } else { s.pause(); s.resume(); s.pause(); s.resume() }
  }
  await until(() => history.hands.length > 45, 60000); s.stop(); let same = 0
  for (const h of history.hands) { const was = whole.get(h.table + ' ' + h.hand); if (was) { assert.equal(plain(h), was, h.table + ' ' + h.hand); same++ } }
  assert.ok(same > 30, 'only ' + same); assert.deepEqual(history.events.filter((e) => e.code.startsWith('unread')), []); assert.equal(table(s, 1).habits.hands + table(s, 2).habits.hands >= history.hands.length - 2, true)
})

test('in a session: when the solver disappears while a hand is read, play pauses and the hand is read later', async () => {
  let gone = false; const x = session((q) => ({ delay: q.reading && gone ? 0 : 1 })), { s, solver, history } = x; s.start({ ...MAX, tables: 1 }); await until(() => history.hands.length > 1)
  const { ask } = FakeSolver.prototype; solver.ask = function (q) { if (gone) this.state = 'missing'; return ask.call(this, q) }; gone = true; await until(() => state(s) === 'paused'); assert.equal(s.view().session.reason.code, 'solver-missing')
  const { hand, habits } = table(s, 1); assert.equal(habits.hands, hand - 1); gone = false; solver.state = 'ready'; s.resume(); await until(() => table(s, 1).hand > hand); assert.ok(table(s, 1).habits.hands >= hand); assert.deepEqual(history.events.filter((e) => e.code.startsWith('unread')), []); s.stop()
})

test('the page and the route get what is known about one table', async () => {
  const { s, history } = session(); assert.throws(() => s.habits(1), { name: 'UserError', code: 'no-table' }); s.start({ ...MAX, tables: 2 }); await until(() => state(s) === 'running' && history.hands.filter((h) => h.table === 2).length > 2); s.pause()
  const a = s.habits(1), b = s.habits(2); assert.deepEqual([a.table, b.table], [1, 2]); assert.deepEqual([a.hands, b.hands], [table(s, 1).habits.hands, table(s, 2).habits.hands]); assert.equal(b.seats.length, 8); assert.deepEqual([b.z, b.least], [1.5, 12]); for (const n of [0, 3, '1', null, undefined]) assert.throws(() => s.habits(n), { code: 'no-table' })
  assert.deepEqual(again(b), b, 'plain data'); s.stop(); assert.deepEqual(s.habits(1).seats.length, 8, 'also after the end')
})

test('a game with "off" is the game in which nothing is known', needs, async () => {
  // with the real solver: what is told, but was seen too seldom to count, changes nothing. And what counts does change something.
  const solver = await realSolver(), play = async (over) => { const x = session(null, { solver }); x.s.start({ ...MAX, mode: 'cash', seats: 5, stackBB: 30, tables: 1, players: ['solver', 'calls', 'calls', 'big', 'calls'], ...over }); await until(() => x.history.hands.length >= 24, 60000); x.s.stop(); return x }
  const [off, never, soon] = [await play({ adapt: 'off' }), await play({ adapt: 'own', adaptZ: 5, adaptLeast: 1000 }), await play({ adapt: 'own', adaptZ: 0, adaptLeast: 1 })]
  const story = (x) => x.history.hands.slice(0, 24).map(plain), told = (x) => x.history.decisions.filter((d) => d.hand <= 24).map(({ id, time, session, ms, tries, lastMs, solverMs, waitMs, ...d }) => d)
  assert.deepEqual(told(never), told(off)); assert.deepEqual(story(never), story(off)); assert.ok(told(off).every((d) => !d.adapted?.length)); assert.equal(table(off.s, 1).habits, null); assert.ok(table(never.s, 1).habits.hands >= 23)
  assert.ok(told(soon).some((d) => d.adapted?.length)); assert.notDeepEqual(told(soon), told(off)); solver.killAll()
})

test('the real solver sees how somebody plays, and then adjusts to him', needs, async () => {
  const solver = await realSolver(), g = game({ mode: 'practice', seats: 6, stackBB: 40, adapt: 'normal', players: ['solver', 'calls', 'shoves', 'folds', 'raises', 'random'] }, { seed: 9 }); g.build = solver.build; const deadline = () => performance.now() + 20000; let adapted = 0, spread = 0
  while (g.handNo < 40) {
    g.deal(); while (g.playing) { const k = g.issue(++id, 0), { reply } = await solver.decide({ wire: k.wire, version: k.version, deadline: deadline() }), d = g.commit(k, { reply }, 1); if (d.adapted.length) adapted++ }
    const last = g.reading(++id); g.learn(last, await solver.ask({ args: ['--read541'], wire: last.wire, lane: 'play', deadline: deadline() }))
    // it uses a number only when it has seen enough decisions of one kind, for the size half as many raises: all kinds together say nothing about that
    for (const x of g.known().seats) for (const [name, t] of Object.entries(x.traits)) { const least = name === 'size' ? 6 : 12; assert.ok(t.most <= t.decisions && (!t.counts || t.most >= least), name + ' ' + JSON.stringify(t)); spread += x.sure >= x.needed && t.decisions >= least && t.most < least }
  }
  assert.ok(spread > 10, 'enough decisions, but not of one kind: ' + spread); const { seats } = g.known(), of = (seat) => seats.find((x) => x.seat === seat), told = JSON.stringify(seats.map(({ seat, used, traits }) => [seat, used, traits])); assert.ok(seats.every((x) => x.hands === 40), told)
  // calls: stays in and never raises; shoves: all-in; folds: gives up; raises: raises more than usual
  assert.ok(of(1).traits.raises.did < of(1).traits.raises.usual && of(2).traits.allin.did > of(2).traits.allin.usual && of(3).traits.plays.did < of(3).traits.plays.usual && of(4).traits.raises.did > of(4).traits.raises.usual, told)
  // how often each was seen: the solver counts the same decisions, and what somebody did is a whole number of them
  for (const x of seats) { assert.equal(x.traits.raises.decisions, x.decisions); for (const [name, t] of Object.entries(x.traits)) if (name !== 'size') { const n = t.did * t.decisions / 100; assert.ok(t.decisions <= x.decisions && Math.abs(n - Math.round(n)) < 0.06, name + ' ' + JSON.stringify(t)) } }
  assert.equal(of(0).used, false, 'the solver does not adjust to itself'); assert.ok(seats.filter((x) => x.used).length >= 3, told); assert.ok(adapted > 10, 'adjusted in ' + adapted + ' decisions'); assert.ok(g.view().habits.used.length >= 3); solver.killAll()
})

test('the app and the solver agree which numbers about a player cannot be', needs, async () => {
  // real numbers after 30 hands, and the same with one or two of them changed: what the app takes the solver takes, what the app refuses it refuses. A game must not stop at a question that the app itself has asked.
  const solver = await realSolver(), g = game({ mode: 'practice', seats: 3, stackBB: 40, adapt: 'normal', players: ['solver', 'wild', 'calls'] }, { seed: 4 }), luck = new Luck(12), until_ = () => performance.now() + 60000; g.build = solver.build
  while (g.handNo < 30) { g.deal(); while (g.playing) { const k = g.issue(++id, 0), { reply } = await solver.decide({ wire: k.wire, version: k.version, deadline: until_() }); g.commit(k, { reply }, 1) } const last = g.reading(++id); g.learn(last, await solver.ask({ args: ['--read541'], wire: last.wire, lane: 'play', deadline: until_() })) }
  const real = [1, 2].map((seat) => g.habits.seats[seat].seen), met = [0, 0]; assert.ok(real.every(D.possible))
  for (let n = 0; n < 160; n++) {
    const x = real[n % 2].slice(); for (let k = n < 4 ? 0 : 1 + luck.below(2); k--;) { const i = luck.below(141), by = 10 ** (1 + luck.below(5)); x[i] = luck.below(3) ? x[i] + luck.below(2 * by + 1) - by : [-1, 0, 1, 999, 40002, -20002, 16002, 9002][luck.below(8)] }
    const wire = 'hand 26 1 500 7 50 100 10 0 0 0 0 0 1 5000 5000 0 0 0 0 0 0 50 46 0 1 2 250 adapt 3 1 150 12 seen 142 0 ' + x.join(' '), fine = D.possible(x); met[Number(fine)]++
    const said = await solver.ask({ args: ['--live541'], wire, lane: 'play', deadline: until_() }).then(() => true, (e) => { assert.equal(e.code, 'refused-input', e.stack); assert.match(e.message + ' ' + (e.detail || ''), /impossible numbers/); return false }); assert.equal(said, fine, JSON.stringify(x))
  }
  assert.ok(met.every((n) => n > 30), String(met)); solver.killAll()
})

test('what is told to the solver about the players is what it said about them, seat by seat', () => {
  const g = game({ mode: 'cash', seats: 6, adapt: 'quick', players: ['solver', ...Object.keys(STYLES).slice(1, 6)] }), luck = new Luck(5); hands(g, 8, (t) => anything(t, luck)); g.deal(); let looked = 0
  while (g.playing) { const k = g.issue(++id, 0); if (g.t.actor === 0) { const { seen } = parts(k.wire); assert.deepEqual(Object.entries(seen), [1, 2, 3, 4, 5].map((seat) => [String(seat), g.habits.seats[seat].seen])); looked++ } g.commit(k, { reply: think(k) }, 1) }
  assert.ok(looked > 0); assert.equal(D.KNOWN, 141); assert.equal(BUILD.length, 16); assert.ok(actions)
})
