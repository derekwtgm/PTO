'use strict'
// Every kind of game that can be chosen, from the settings to what is kept of its hands: random but allowed settings, played by a
// stand-in for the solver. helpers.js proves every question to 5.41 and 5.40 with rules of its own.
const test = require('node:test'), assert = require('node:assert/strict')
const { validateConfig, defaults } = require('../../app/service/session.js'), { GameTable } = require('../../app/service/table.js'), { frames } = require('../../app/service/replay.js')
const { SOLVERS, STYLES } = require('../../app/service/config.js'), { BUILD, parse, think, readBrain, Luck, proofs } = require('./helpers.js')

/** Settings as the page can send them: every field, also those that do not belong to the mode. */
function settings(luck) {
  const one = (...list) => list[luck.below(list.length)], mode = one('practice', 'tournament', 'cash'), seats = 2 + luck.below(7), [least, most] = { practice: [210, 1000000], tournament: [1000, 100000], cash: [500, 100000] }[mode]
  const stack = () => one(least, most, least + 1, most - 1, least + luck.below(most - least), least + luck.below(5000), least + luck.below(5000)) / 100, paid = Math.min(4, seats), level = (k) => ({ sb: 25 * (k + 1), bb: 60 * (k + 1), ante: one(0, 1, 6 * (k + 1), 59 * (k + 1)), hands: 1 + luck.below(3) })
  // a stage of a larger tournament is there only for practice hands, and with 5.41 at every seat that a solver plays
  const big = mode === 'practice' && luck.below(3) === 0, others = one([], [{ players: 4, stackBB: 12.5 }, { players: 1, stackBB: 0.1 }], Array.from({ length: 10 }, (_, i) => ({ players: 1 + 999 * i, stackBB: 0.5 + 30 * i }))), stage = big ? { others, prizes: one([100], [60, 40], others.length ? [30, 25, 20, 12.5, 0.01] : [50.5, 0.5]) } : null
  const solver = big ? '5.41' : one('5.41', '5.41', '5.40', '5.39'), sits = () => one('solver', 'solver', ...(big ? ['5.41'] : SOLVERS), ...Object.keys(STYLES)), about = { adapt: one('off', 'careful', 'normal', 'quick', 'own'), adaptZ: one(0, 0.05, 2.35, 5), adaptLeast: one(1, 3, 1000), players: one(null, Array.from({ length: seats }, sits)), stage }
  return { tables: 1, mode, seats, stackBB: stack(), stacks: one(null, null, Array.from({ length: seats }, stack)), speed: 'max', ante: one('each', mode === 'cash' ? 'none' : 'big', 'none'), blinds: one('fixed', 'rising', 'turbo', 'own'), levelHands: one(1, 2, 200), levels: [0, 1, 2].map(level),
    payouts: one('winner', ...['top2', 'top3', 'top4'].slice(0, paid - 1), 'own'), prizes: one([100], [70, 30], seats > 2 ? [40, 30, 30] : [55.55, 44.45]), straddle: one(true, false), rake: one(0, 0.1, 2.5, 10), rakeCap: one(0, 0.01, 3, 100), refill: one('broke', 'always'), you: one(true, false, false), solver, ...about, seed: one(null, 1, 4294967295) }
}

/** Plays a hand and returns its record, or null when a tournament was won instead. What it says about the players is read afterwards, as in the app. */
function hand(g, luck, asked) {
  if (g.habits?.unread) { const q = g.reading(1 + asked.n++); g.learn(q, readBrain(q.wire)); asked.read++ }
  if (g.deal() === 'won') return null
  while (g.playing) {
    const k = g.issue(1 + asked.n++, 0), r = think(k)
    asked[k.version] = (asked[k.version] || 0) + 1; if (r.method) asked[r.method] = (asked[r.method] || 0) + 1; if (r.adapted?.length) asked.adapted++
    if (k.version === '5.39') { const q = parse(k.wire); assert.ok(q.rows.every((x) => x.every((y) => Number.isSafeInteger(y) && y >= 0))); assert.ok(q.rows.reduce((a, x) => a + x[0] + x[2], 0) <= 8000000, 'more chips than the old way of deciding accepts'); assert.ok(q.rows.filter((x) => !x[3]).length >= 2) }
    // the user takes any choice, the others what the solver has chosen
    if (g.yours) { const x = r.choices[luck.below(r.choices.length)]; g.play(k, x.type, x.amount, 1) } else g.commit(k, { reply: r }, 1)
  }
  return g.record()
}

test('every combination of allowed settings can be played, saved, continued and shown again: 500 random ones, six hands each', () => {
  const luck = new Luck(612), asked = { n: 0, read: 0, adapted: 0 }, seen = { practice: 0, tournament: 0, cash: 0, won: 0, you: 0, streets: new Set(), last: new Set() }, sum = (list, f) => list.reduce((n, x) => n + f(x), 0)
  for (let i = 0; i < 500; i++) {
    const input = settings(luck), config = validateConfig(input), what = JSON.stringify(input), seed = 1 + luck.below(4e9), id = 1 + luck.below(10)
    assert.deepEqual(Object.keys(config).sort(), Object.keys(defaults).sort()); assert.deepEqual(validateConfig(JSON.parse(JSON.stringify(config))), config, 'read back from a file it is the same'); assert.deepEqual([config.stackBB, config.stacks], [input.stackBB, input.stacks])
    const g = new GameTable({ id, seed, build: BUILD, config }), records = []; let again = null
    for (let h = 0; h < 6; h++) {
      if (config.stage) asked.stage = (asked.stage || 0) + 1
      const at = luck.x, r = hand(g, luck, asked); if (!r) seen.won++; else { records.push(r); seen[config.mode]++; seen.streets.add(r.board.length); if (r.you !== null) seen.you++ }
      if (again) { const [now, n] = [luck.x, asked.n]; luck.x = at; const other = hand(again, luck, asked); assert.deepEqual(other, r, 'continued from what was saved, the same hand follows: ' + what); assert.equal(luck.x, now); asked.n = Math.max(n, asked.n) }
      if (h === 2 && config.mode !== 'practice') again = new GameTable({ id, seed, build: BUILD, config: validateConfig(JSON.parse(JSON.stringify(config))), saved: JSON.parse(JSON.stringify(g.save())) })
    }
    // no chip appears or gets lost, and the pictures of the replay end with what the record says
    for (const r of records) {
      assert.equal(sum(r.players, (p) => p.stack) + r.rake, sum(r.players, (p) => p.before), what); assert.ok(r.players.every((p) => p.stack >= 0)); if (r.mode !== 'cash') assert.equal(r.rake, 0)
      const list = frames(r, [], config.seats), end = list.at(-1); seen.last.add(end.street); assert.equal(end.pot, r.pot, what); for (const p of r.players) assert.equal(end.seats[p.seat].stack, p.stack, what); assert.equal(end.seats.length, config.seats)
    }
  }
  assert.ok(seen.practice > 500 && seen.tournament > 500 && seen.cash > 500 && seen.won > 10 && seen.you > 300 && ['5.41', '5.40', '5.39', 'played', 'solved', 'style'].every((k) => asked[k] > 200) && asked.exact > 0 && asked.read > 1000 && asked.adapted > 200 && asked.stage > 200 && proofs.count > 10000, JSON.stringify({ ...seen, ...asked, proved: proofs.count })); assert.deepEqual([...seen.streets].sort(), [0, 3, 4, 5]); assert.equal(seen.last.size, 4)
})
