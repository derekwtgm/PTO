'use strict'
// Saved games (SPEC.md 4.8): a game that is saved, read again from its text and continued goes on as if it had never stopped, and
// a save that is damaged or belongs to other settings is refused without changing anything.
const test = require('node:test'), assert = require('node:assert/strict'), { crc32 } = require('node:zlib')
const { think, readBrain, proofs, game, hash, session, until, sleep, code, state, table, MAX } = require('./helpers.js')

const again = (x) => JSON.parse(JSON.stringify(x)), tick = () => new Promise(setImmediate)
const sum = (list) => list.reduce((a, b) => a + b, 0)
/** A finished hand without what differs from session to session. */
const plain = ({ session, startedAt, endedAt, source, ...h }) => JSON.stringify({ ...h, actions: h.actions.map(({ ms, ...a }) => a) })
/** What the user does: always the same in the same situation. */
function mine(s) {
  const [t] = s.view().tables, { turn } = t, h = hash([t.hand, t.actions.length, t.seats[0].cards].join()), size = turn.sizes[h % Math.max(1, turn.sizes.length)]
  s.act({ table: 1, hand: turn.hand, revision: turn.revision, ...(turn.canRaise && h % 9 === 0 ? { type: 'raise', amount: size.to } : { type: turn.canCheck ? 'check' : h % 3 ? 'call' : 'fold' }) })
}
/** Plays until enough() and leaves the session as it is. */
async function on(s, enough, what) { const end = performance.now() + 30000; while (!enough()) { assert.ok(performance.now() < end, 'this never came: ' + what); if (s.view().tables[0].status === 'your-turn') mine(s); await tick() } }
const least = (history, tables) => Math.min(...Array.from({ length: tables }, (_, i) => history.hands.filter((h) => h.table === i + 1).length))

const RISING = { mode: 'tournament', blinds: 'turbo', levelHands: 5, payouts: 'top3', stackBB: 30 }, CASH = { mode: 'cash', seats: 5, straddle: true, rake: 5, rakeCap: 1, stackBB: 20, refill: 'always' }
const LATE = { mode: 'tournament', seats: 4, stacks: [40, 60, 80, 100], blinds: 'own', levels: [{ sb: 50, bb: 100, ante: 0, hands: 3 }, { sb: 75, bb: 150, ante: 20, hands: 4 }, { sb: 200, bb: 400, ante: 50, hands: 5 }] }
const MIXED = { players: ['solver', 'wild', '5.40', 'calls', '5.39'], adapt: 'quick' }
for (const config of [{ ...RISING, tables: 1 }, { ...RISING, tables: 2, solver: '5.40' }, { ...CASH, ...MIXED, tables: 3 }, { ...RISING, tables: 4, solver: '5.39', seats: 6 }, { ...LATE, tables: 3 }, { ...RISING, you: true, seats: 5 }, { ...CASH, tables: 1 }, { ...CASH, tables: 4, seats: 8, ante: 'none' }, { ...CASH, you: true, refill: 'broke', solver: '5.39' }]) test('a game that is stopped and continued again and again is the game that never stopped: ' + JSON.stringify(config), async () => {
  const wanted = { ...MAX, ...config }, tables = config.tables || 1, whole = session(), HANDS = tables > 1 ? 24 : 45; whole.s.start(wanted); await on(whole.s, () => least(whole.history, tables) >= HANDS, 'enough hands'); whole.s.stop()
  const never = new Map(whole.history.hands.map((h) => [h.table + ' ' + h.hand, plain(h)])), found = new Map(); let saved = null, sessions = 0
  while (Array.from({ length: tables }, (_, i) => [...found.keys()].filter((k) => k.startsWith(i + 1 + ' ')).length).some((n) => n < HANDS)) {
    const { s, history } = session(), id = s.start(saved ? saved.config : wanted, saved), stop = 3 + 7 * sessions % 23, how = ['stop', 'emergency', 'pause'][sessions++ % 3]; if (saved) { assert.equal(history.begun[0].from, saved.id); assert.equal(history.begun[0].seed, MAX.seed); if (!history.hands.length) assert.deepEqual(s.view().tables.slice(1).map((t) => t.hand), saved.tables.slice(1).map((t) => t ? t.handNo : 0), 'the others wait until table 1 has finished a hand') }
    await on(s, () => history.hands.length >= stop, 'more hands'); if (sessions % 2) for (let i = 0; i < sessions; i++) await tick(); s[how]()
    for (const h of history.hands) { const key = h.table + ' ' + h.hand, now = plain(h); assert.ok(!found.has(key), 'hand ' + key + ' was played to its end twice'); found.set(key, now); if (never.has(key)) assert.equal(now, never.get(key), 'hand ' + key) }
    const save = s.saved(); assert.deepEqual(again(save), save, 'plain data'); assert.equal(save.hands, found.size); assert.deepEqual(s.saved(), save, 'asking twice changes nothing'); saved = { ...again(save), id }; if (how !== 'stop') s.emergency()
    for (const [i, t] of save.tables.entries()) assert.equal(t ? t.handNo : 0, Math.max(0, ...[...found.keys()].filter((k) => k.startsWith(i + 1 + ' ')).map((k) => Number(k.split(' ')[1]))))
  }
  assert.ok(sessions > 2); assert.ok([...never.keys()].filter((k) => found.has(k)).length >= HANDS * tables)
})

test('the end of a tournament is told once, wherever the game is stopped', async () => {
  const wanted = { ...MAX, mode: 'tournament', seats: 3, stackBB: 10, blinds: 'turbo', levelHands: 3, tables: 1 }, ends = ({ events }) => events.filter((e) => e.code === 'tournament').map((e) => e.text), whole = session()
  whole.s.start(wanted); await until(() => ends(whole.history).length >= 12); whole.s.stop(); const told = []; let saved = null, after = 0
  for (let i = 0; told.length < 12; i++) {
    const { s, history } = session(); s.start(saved ? saved.config : wanted, saved)
    await until(() => i % 2 ? history.hands.length > i % 5 : ends(history).length || history.hands.length > 40); if (!(i % 2)) after++; s.stop(); assert.equal(s.view().session.totals.tournaments, ends(history).length); told.push(...ends(history)); saved = again(s.saved())
  }
  assert.ok(after > 4); assert.deepEqual(told.slice(0, 12), ends(whole.history).slice(0, 12))
})

test('a table saved after any hand goes on exactly like the original', () => {
  let id = 0; const hand = (g) => { const last = g.reading(++id); if (last) g.learn(last, readBrain(last.wire)); while (g.deal() === 'won'); while (g.playing) { const k = g.issue(++id, 0); g.commit(k, { reply: think(k) }, 1) } return JSON.stringify(g.record()) }
  for (const config of [RISING, LATE, CASH, { ...CASH, ...MIXED }, { ...CASH, seats: 2, refill: 'broke', stackBB: 5 }, { ...RISING, seats: 2, payouts: 'winner', ante: 'big', solver: '5.39' }]) {
    const g = game(config, { id: 3 }); let copy = null
    for (let n = 0; n < 60; n++) { const now = hand(g); if (copy) { assert.equal(hand(copy), now, 'hand ' + n); assert.deepEqual(copy.save(), g.save()); const a = g.view(), b = copy.view(); assert.deepEqual([b.seats, b.tournament, b.cash, b.habits], [a.seats, a.tournament, a.cash, a.habits]); assert.deepEqual(copy.habits, g.habits); assert.deepEqual(copy.audited, g.audited) } copy = game(config, { id: 3, saved: again(g.save()) }) }
  }
})

test('tables that had not finished a hand begin again, the others go on', async () => {
  for (const config of [RISING, CASH]) {
    const wanted = { ...MAX, ...config, tables: 5 }, a = session((q) => ({ never: q.reading === true })); a.s.start(wanted);      // stopped before the first hand was read
    await until(() => a.history.hands.length); a.s.stop(); const saved = again(a.s.saved()); assert.ok(saved.tables[0] && saved.tables.slice(1).every((t) => t === null), JSON.stringify(saved.tables))
    const b = session(), c = session(); b.s.start(saved.config, saved); c.s.start(wanted)
    // table 1 deals its second hand as soon as the solver has read what the first one says about the players
    assert.ok(saved.tables[0].habits.unread); assert.deepEqual(b.s.view().tables.map((t) => t.hand), [1, 0, 0, 0, 0]); await until(() => table(b.s, 1).hand === 2); for (const { s, history } of [b, c]) { await on(s, () => least(history, 5) >= 4, 'four hands'); s.stop() }
    const never = new Map(c.history.hands.map((h) => [h.table + ' ' + h.hand, plain(h)])); let same = 0; for (const h of b.history.hands) if (never.has(h.table + ' ' + h.hand)) { assert.equal(plain(h), never.get(h.table + ' ' + h.hand)); same++ } assert.ok(same >= 15); assert.ok(!b.history.hands.some((h) => h.table === 1 && h.hand === 1))
  }
})

test('a saved tournament keeps what the user got in it and in the one before; a save of 6.13 knows only who won, and goes on too', async () => {
  const wanted = { ...RISING, you: true, seats: 4, stackBB: 10 }, g = game(wanted, { id: 2 }); let id = 0, own = 0, before = 0
  /** All-in in every hand: soon somebody is out. */
  const hand = () => { const last = g.reading(++id); if (last) g.learn(last, readBrain(last.wire)); if (g.deal() === 'won') return; while (g.playing) { const k = g.issue(++id, 0), l = g.t.legal(); if (!g.yours) g.commit(k, { reply: think(k) }, 1); else if (l.canRaise) g.play(k, 'raise', l.maxRaiseTo, 1); else g.play(k, l.canCheck ? 'check' : 'call', 0, 1) } }
  for (let n = 0; n < 150; n++) {
    hand(); const { tournament } = g.view(), save = again(g.save()), copy = game(wanted, { id: 2, saved: save }); assert.deepEqual(copy.view().tournament, tournament); assert.deepEqual(copy.save(), g.save()); own += tournament.places.some((x) => x.you); before += tournament.last !== null
    assert.equal('last' in save, tournament.last !== null); delete save.last; assert.deepEqual(game(wanted, { id: 2, saved: save }).view().tournament, { ...tournament, last: null }, 'a save without it')
  }
  assert.ok(own > 20 && before > 20, own + ' and ' + before); let save; for (let seed = 1; !save?.tables[0].last; seed++) save = await good({ ...wanted, seed }, 12)
  const { last } = save.tables[0], wrong = [0, '', 5, 'x', true, [], {}, ...[{ seat: 1 }, { you: false }, { place: 0 }, { place: 5 }, { place: 1.5 }, { place: '1' }, { shared: 1 }, { prize: -1 }, { prize: 101 }, { prize: '20' }, { prize: null }].map((x) => ({ ...last, ...x }))]
  await refused(spoil(save, wrong.map((x) => ['the last result: ' + JSON.stringify(x), (y) => { y.tables[0].last = x }])))
})

test('a game with cards by chance keeps them: the same save goes on in the same way every time', async () => {
  const a = session(); a.s.start({ ...MAX, ...RISING, seed: null, tables: 2 }); await on(a.s, () => least(a.history, 2) >= 3, 'three hands'); a.s.stop(); const saved = a.s.saved(); assert.equal(saved.config.seed, null); assert.equal(saved.seed, a.s.view().session.config.seed); const told = []
  for (let i = 0; i < 2; i++) { const { s, history } = session(); s.start(saved.config, again(saved)); assert.equal(s.view().session.config.seed, saved.seed); await on(s, () => least(history, 2) >= 6, 'six more'); s.stop(); told.push([1, 2].map((id) => history.hands.filter((h) => h.table === id).slice(0, 6).map(plain))) }
  assert.deepEqual(told[0], told[1])
})

test('what can be saved, and when', async () => {
  const p = session(); assert.equal(p.s.saved(), null); p.s.start({ ...MAX, tables: 1 }); await until(() => p.history.hands.length > 2); assert.equal(p.s.saved(), null, 'practice hands need no saving'); p.s.stop()
  let wait = false; const { s, history } = session(() => ({ never: wait })); s.start({ ...MAX, ...CASH, tables: 1 }); assert.equal(s.saved(), null, 'no hand is finished'); await until(() => history.hands.length > 1); wait = true; await until(() => table(s, 1).status === 'thinking' && table(s, 1).actions.length > 0 || table(s, 1).status === 'thinking')
  const now = s.saved(), done = history.hands.at(-1); assert.equal(now.tables[0].handNo, done.hand, 'the state after the last finished hand, not of the one that is being played'); assert.deepEqual(now.tables[0].cash.stacks.slice(0, 5), done.players.map((x) => x.stack)); assert.equal(now.hands, history.hands.length)
  s.setSpeed('fast'); assert.equal(s.saved().config.speed, 'fast'); s.pause(); assert.deepEqual(s.saved().tables, now.tables); s.emergency(); assert.deepEqual(s.saved().tables, now.tables); s.reset(); assert.equal(s.saved(), null)
})

// ---- damaged and foreign saves

const sign = (body) => { const text = JSON.stringify(body); return JSON.stringify({ format: 'eightmax-tournament-state', version: 1, crc32: crc32(text).toString(16).padStart(8, '0'), body: text }) }
const inside = (change) => (t) => { const body = JSON.parse(JSON.parse(t.tournament).body); change(body); t.tournament = sign(body) }
async function good(config, hands = 6) { const { s, history } = session(); s.start({ ...MAX, ...config }); await on(s, () => least(history, config.tables || 1) >= hands, 'a save'); s.stop(); return again({ ...s.saved(), id: 'x' }) }
/** Every one of these saves must be refused with a sentence, and nothing may change. */
async function refused(list) {
  const { s, history, solver } = session(); s.start({ ...MAX, tables: 1 }); await until(() => history.hands.length > 2); s.stop(); await sleep(5)
  const accepted = []; for (const [what, config, saved] of list) {
    const before = JSON.stringify([s.view(), history.order.length, solver.asked]); let e = null; try { s.start(config, saved) } catch (x) { e = x }
    if (!e) { accepted.push(what); s.stop(); continue }
    assert.deepEqual([e.name, e.code], ['UserError', 'bad-save'], what + ': ' + e.stack); assert.match(e.message, /^This saved game cannot be continued.*\.$/); assert.equal(JSON.stringify([s.view(), history.order.length, solver.asked]), before, what); assert.equal(state(s), 'stopped')
  }
  assert.deepEqual(accepted, []); assert.equal(code(() => s.start(MAX)), 'accepted'); s.stop()
}
const spoil = (save, list) => list.map(([what, change]) => { const x = again(save), config = again(save.config), y = change(x) ?? x; return [what, what === 'practice hands' ? y.config : config, y] })

test('a save with missing or wrong fields is refused', async () => {
  const save = await good({ ...CASH, tables: 2 }), all = (key, values) => values.map((v) => [key + ' ' + JSON.stringify(v), (x) => { if (v === undefined) delete x[key]; else x[key] = v }])
  await refused([...[{}, [], 'x', 5, true].map((x) => ['instead of a save: ' + JSON.stringify(x), save.config, x]), ...spoil(save, [
    ...all('seed', [undefined, null, 0, -1, 1.5, '7', 2 ** 32]), ...all('hands', [undefined, null, -1, 1.5, '3']), ...all('tables', [undefined, null, {}, 'x', [], [null]]), ...all('config', [undefined, null, 5, {}, { ...save.config, seats: 99 }]), ['practice hands', (x) => { x.config = { ...MAX, tables: 2 }; x.tables = [null, null] }],
    ['one table too many', (x) => { x.tables.push(x.tables[0]) }], ['one table too few', (x) => { x.tables.pop() }], ...[0, '', false, true, 'x', 5, [], {}].map((v) => ['a table that is ' + JSON.stringify(v), (x) => { x.tables[1] = v }]),
  ])])
})

test('a damaged table is refused', async () => {
  let T; const left = () => JSON.parse(JSON.parse(T.tables[0].tournament).body).table.stacks.filter((x) => x > 0).length; for (let seed = 1; !T || left() < 3; seed++) T = await good({ ...RISING, seats: 5, tables: 2, seed }, 3)
  const C = await good({ ...CASH, tables: 2 }), at = (change) => (x) => { change(x.tables[0]) }, all = (of, key, values) => values.map((v) => [key + ' ' + JSON.stringify(v), at((t) => { const o = of(t); if (v === undefined) delete o[key]; else o[key] = v })]), self = (t) => t, cash = (t) => t.cash
  const both = [...all(self, 'round', [undefined, null, -1, 0.5, '0']), ...all(self, 'handNo', [undefined, null, -1, 2.5, '4', 1]), ...all(self, 'lastWinner', [undefined, -1, 5.5, 'x', 5, 99]), ...all(self, 'audited', [undefined, null, {}, 'x', { ...C.tables[0].audited, hands: -1 }])]
  await refused(spoil(T, [...both, ...all(self, 'tournament', [undefined, null, '', 'x', '{}', 5, {}, []]), ['the state of a cash game', at((t) => { delete t.tournament; t.cash = C.tables[0].cash })],
    ['a changed letter', at((t) => { t.tournament = t.tournament.replace(/hand/, 'hond') })], ['the end is missing', at((t) => { t.tournament = t.tournament.slice(0, -20) })],
    ['a chip too many', at(inside((b) => { b.table.stacks[b.table.stacks.findIndex((x) => x > 0)]++ }))], ['a player without a number', at(inside((b) => { b.table.stacks[1] = null }))], ['another level', at(inside((b) => { b.session.levelIndex++ }))], ['a random number that cannot be', at(inside((b) => { b.table.rng = 0 }))],
    ...[false, true].map((all) => [(all ? 'a player' : 'some chips') + ' at an empty chair', at(inside((b) => { const { stacks } = b.table, i = stacks.findIndex((x) => x > 100), n = all ? stacks[i] : 100; stacks[i] -= n; stacks[5] = n }))]),
    ['a tournament that is another table\'s', (x) => { x.tables[0] = x.tables[1] }], ['a tournament with other cards', at(inside((b) => { b.seed++ }))], ['another round', at((t) => { t.round++ })], ['another seed', (x) => { x.seed++ }]]))
  await refused(spoil(C, [...both, ...all(self, 'cash', [undefined, null, 0, 'x', [], {}]), ['the state of a tournament', at((t) => { delete t.cash; t.tournament = T.tables[0].tournament })],
    ...['hand', 'completed', 'actions', 'rakeTotal', 'handsPlayed'].flatMap((key) => all(cash, key, [undefined, null, -1, 0.5, '1'])), ...all(cash, 'dealer', [undefined, null, -1, 6, '1']), ...all(cash, 'rng', [undefined, null, 0, 2 ** 32, 1.5]),
    ...all(cash, 'stacks', [undefined, null, [], [1, 2], 'x']), ...all(cash, 'accounts', [undefined, null, [], {}]), ['a chip too many', at((t) => { t.cash.stacks[0]++ })], ['a chip too few', at((t) => { t.cash.stacks[t.cash.stacks.findIndex((x) => x > 0)]-- })], ['rake that nobody paid', at((t) => { t.cash.rakeTotal++ })],
    ['another seed', (x) => { x.seed++ }], ['a player at an empty chair', at((t) => { const i = t.cash.stacks.findIndex((x) => x > 100); t.cash.stacks[i] -= 100; t.cash.stacks[5] = 100 })], ['chips bought in by another player', at((t) => { t.cash.accounts[1].buyIn -= 100; t.cash.accounts[0].buyIn += 100 })], ['a stack that is a text', at((t) => { t.cash.stacks[2] = String(t.cash.stacks[2]) })], ['a wrong account', at((t) => { t.cash.accounts[1].buyIn += 100 })], ['an account without a number', at((t) => { delete t.cash.accounts[1].rebuy })], ['an account too few', at((t) => { t.cash.accounts.pop() })]]))
})

test('a save whose knowledge about the players is damaged is refused', async () => {
  let save; for (let seed = 1; !save || !save.tables[0].habits.unread || save.tables[0].habits.unread.shown.length < 2; seed++) save = await good({ ...CASH, tables: 1, seed }, 4)
  const all = (of, key, values) => values.map((v) => [key + ' ' + JSON.stringify(v), (x) => { const o = of(x.tables[0].habits); if (v === undefined) delete o[key]; else o[key] = v }]), self = (h) => h, seat = (h) => h.seats[1], last = (h) => h.unread, numbers = save.tables[0].habits.seats[1].seen
  proofs.on = false; await refused(spoil(save, [...[null, 5, 'x', [], {}].map((v) => ['instead of it: ' + JSON.stringify(v), (x) => { x.tables[0].habits = v }]), ...all(self, 'hands', [undefined, null, -1, 1.5, '3']), ...all(self, 'seats', [undefined, null, {}, [], new Array(7).fill(null), new Array(8).fill(5)]), ...all(self, 'unread', [undefined, 5, 'x', {}, []]),
    ...all(seat, 'seen', [undefined, null, [], numbers.slice(1), [...numbers, 0], numbers.map(String), [...numbers.slice(0, 130), 0.5], [...numbers.slice(0, 130), null], [numbers[0] + 1000, ...numbers.slice(1)]]), ...all(seat, 'hands', [undefined, null, -1, '3', numbers[0] / 1000 + 1]), ...all(seat, 'used', [undefined, null, 1]), ...all(seat, 'traits', [undefined, null, 'x']),
    ...all(last, 'hand', [undefined, null, {}, 5]), ...all(last, 'board', [undefined, null, 5, ['x']]), ...all(last, 'shown', [undefined, null, 5, [[1, null, 3]]])])); proofs.on = true
})

test('settings that do not belong to the save are refused; only the speed may be another', async () => {
  const other = { tables: 3, mode: 'cash', seats: 5, stackBB: 31, stacks: [30, 30, 30, 30, 30, 31], ante: 'none', blinds: 'rising', levelHands: 6, payouts: 'winner', you: true, solver: '5.39', adapt: 'off', adaptZ: 2, adaptLeast: 13, players: new Array(6).fill('solver'), seed: 99 }
  for (const [base, changes] of [[{ ...RISING, tables: 2, seats: 6 }, other], [{ ...CASH, tables: 2 }, { tables: 1, mode: 'tournament', seats: 6, stackBB: 21, stacks: [20, 20, 20, 20, 21], ante: 'none', straddle: false, rake: 4, rakeCap: 2, refill: 'broke', you: true, solver: '5.39', seed: 99 }], [{ ...LATE, tables: 1 }, { stacks: [40, 60, 80, 101], levels: [...LATE.levels.slice(0, 2), { sb: 200, bb: 400, ante: 60, hands: 5 }], payouts: 'top2', prizes: null }]]) {
    const save = await good(base), list = Object.entries(changes).filter(([k, v]) => JSON.stringify(save.config[k]) !== JSON.stringify(v)); assert.ok(list.length >= 3)
    await refused(list.map(([key, value]) => ['another ' + key, { ...save.config, [key]: value }, again(save)]))
    const { s } = session(); s.start({ ...save.config, speed: 'fast' }, again(save)); assert.equal(s.view().session.config.speed, 'fast'); s.stop()
  }
})

test('a table also refuses a tournament with the same chips at other seats, whatever the session has checked before', async () => {
  const { config, seed, tables: [saved] } = await good({ ...LATE, tables: 1 }), of = (stacks) => game({ ...config, stacks }, { seed, saved: again(saved) }), [a, b, c, d] = config.stacks
  assert.equal(of([a, b, c, d]).handNo, saved.handNo); for (const other of [[b, a, c, d], [a, c, b, d], [a, b, d, c]]) assert.throws(() => of(other), /does not belong to the saved settings/, other.join())
})

test('a save changes nothing of the other rules for starting', async () => {
  const save = await good({ ...CASH, tables: 1 }), { s, solver } = session(); solver.state = 'missing'; assert.equal(code(() => s.start(save.config, again(save))), 'solver-missing'); assert.equal(code(() => s.start(save.config, {})), 'solver-missing'); solver.state = 'ready'
  s.start(save.config, again(save)); assert.equal(code(() => s.start(save.config, again(save))), 'already-playing'); s.pause(); assert.equal(code(() => s.start(save.config, again(save))), 'already-playing'); s.emergency(); assert.equal(code(() => s.start(save.config, again(save))), 'emergency'); s.reset(); assert.equal(code(() => s.start(save.config, again(save))), 'accepted'); s.stop()
  assert.equal(sum(save.tables[0].cash.stacks) + save.tables[0].cash.rakeTotal, sum(save.tables[0].cash.accounts.map((a) => a.buyIn + a.rebuy + a.topUp)))
})
