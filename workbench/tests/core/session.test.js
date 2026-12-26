'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const { validateConfig, defaults, STEPS, Timing } = require('../../app/service/session.js'), { GameTable } = require('../../app/service/table.js'), { Refusal, SyncError } = require('../../app/service/errors.js')
const { Pace } = require('../../app/service/pace.js')
const { FakeSolver, proofs, until, sleep, session, code, state, table, actions, MAX, rnd, replay } = require('./helpers.js')

/** An answer that folds. When everybody does, there is only one kind of decision, the one before the flop. */
const fold = (r) => { const x = r.choices.find((c) => c.type === 'fold'); return { ...r, type: 'fold', amount: 0, method: 'learned', samples: 0, gap: 0, choices: [{ ...x, share: 1000 }] } }

test('tables open step by step, each step only after the earlier tables have proved themselves', async () => {
  for (const [n, want] of [[1, [1]], [2, [1, 2]], [3, [1, 2, 3]], [7, [1, 2, 4, 6, 7]], [10, STEPS]]) {
    const { s } = session(() => ({ delay: rnd(3) })), seen = []
    s.on('change', () => {
      const v = s.view(), opened = v.tables.filter((t) => t.status !== 'waiting').length; if (seen.at(-1) !== opened && state(s) !== 'stopped') seen.push(opened)
      if (opened > 1) assert.ok(v.tables[0].stats.hands >= 1, 'table 2 opened before table 1 had finished a hand')
      for (const t of v.tables) if (t.status === 'waiting') assert.equal(t.stats.decisions + t.hand, 0)
    })
    s.start({ ...MAX, tables: n }); assert.equal(state(s), 'checking'); await until(() => state(s) === 'running'); assert.deepEqual(seen, want); assert.equal(s.view().session.step, null); s.stop()
  }
})

test('after Pause, Stop and Emergency stop nothing is carried out any more', async () => {
  for (const button of ['pause', 'stop', 'emergency']) for (let round = 0; round < 6; round++) {
    const { s, solver } = session(() => ({ delay: rnd(4) })); s.start({ ...MAX, tables: 1 + rnd(10), solver: ['5.41', '5.40', '5.41', '5.39', '5.41', '5.39'][round], mode: ['practice', 'tournament', 'cash'][round % 3] }); await until(() => actions(s) > 5 + rnd(150))
    if (round % 2) await new Promise(setImmediate)
    const before = JSON.stringify(s.view().tables.map((t) => [t.hand, t.stats, t.seats, t.board, t.pot, t.actions])); s[button](); assert.equal(solver.open.size, 0)
    await sleep(40); assert.equal(JSON.stringify(s.view().tables.map((t) => [t.hand, t.stats, t.seats, t.board, t.pot, t.actions])), before, button)
    if (button === 'pause') { const n = actions(s); s.resume(); await until(() => actions(s) > n + 20); s.stop() }
  }
})

test('an answer that arrives in the same instant as a button is not used, and not counted as a fault', async () => {
  for (const button of ['pause', 'stop', 'emergency', 'hold']) {
    let caught = null
    class Exact extends FakeSolver { decide(q) { const p = super.decide(q); return caught === 'wait' ? new Promise((resolve) => { p.then((answer) => { caught = () => resolve(answer) }, () => {}) }) : p } }
    const { s, history } = session(null, { solver: new Exact(() => ({ delay: 1 })) }); s.start({ ...MAX, tables: 2 }); await until(() => state(s) === 'running'); caught = 'wait'; await until(() => typeof caught === 'function')
    const id = s.view().tables.find((t) => t.status === 'thinking').id, both = s.view().tables.filter((t) => t.status === 'thinking').map((t) => t.id), before = history.decisions.length, answer = caught; caught = null
    answer(); if (button === 'hold') both.forEach((t) => s.hold(t)); else s[button]()      // the answer is there, but the table has not seen it yet
    assert.equal(history.decisions.length, before); await sleep(5)
    assert.equal(history.decisions.filter((d) => both.includes(d.table)).length, history.decisions.slice(0, before).filter((d) => both.includes(d.table)).length, button); assert.ok(both.includes(id))
    assert.equal(s.view().session.totals.refused, 0, button); assert.ok(!history.events.some((e) => e.code.startsWith('refused'))); if (state(s) !== 'emergency' && button !== 'stop') s.stop()
  }
})

test('pressing buttons wildly never leads to a double action or a wrong one', async () => {
  const { s, history } = session(() => ({ delay: rnd(3) })); s.start({ ...MAX, tables: 6 }); const end = performance.now() + 4000
  while (performance.now() < end) {
    const b = ['pause', 'resume', 'hold', 'release', 'setSpeed', 'pause', 'resume'][rnd(7)]
    try { s[b](b === 'setSpeed' ? ['max', 'fast'][rnd(2)] : b === 'hold' || b === 'release' ? 1 + rnd(6) : undefined) } catch (e) { assert.equal(e.name, 'UserError', e.stack) }
    if (rnd(3) === 0) await sleep(rnd(12))
  }
  if (state(s) === 'paused') s.resume(); for (const t of s.view().tables) if (t.held) s.release(t.id); const n = actions(s); await until(() => actions(s) > n + 100)
  const v = s.view(); assert.ok(v.tables.every((t) => !t.held || t.held.code === 'user'), JSON.stringify(v.tables.map((t) => t.held)))
  assert.equal(v.session.totals.confirmed, history.decisions.length); assert.equal(v.session.totals.refused, 0)
  const once = new Set(history.decisions.map((d) => d.id)); assert.equal(once.size, history.decisions.length)
  s.stop()
})

test('an answer for another table or an old question is never used', async () => {
  let last = null, swapped = 0; const once = new Set()      // no decision gets two wrong answers: after three in a row its table would rightly be held
  const { s, history } = session((q, n) => q.reading ? {} : ({ delay: rnd(3), reply: (good) => { const other = last, now = JSON.stringify([q.seat, q.hero, q.board, q.rows]); last = good; if (n % 5 || !other || other.id === good.id || once.has(now)) return good; once.add(now); swapped++; return other } }))
  s.start({ ...MAX, tables: 5 }); await until(() => swapped > 60 && state(s) === 'running', 20000); s.stop()
  assert.equal(s.view().session.totals.refused, swapped)
  const t = s.view().tables; assert.ok(t.every((x) => x.stats.refused > 0)); assert.ok(history.events.filter((e) => e.code === 'refused:wrong-solver').length === swapped)
})

test('a table whose solver is too slow is tried three times and then waits, the others go on', async () => {
  let slow = false
  const { s, history } = session((q) => ({ delay: 1, never: slow && q.board.length === 0 && q.rows[7][0] === 2490 && s.view().tables[2].status === 'thinking' && s.view().tables[2].decision?.id !== undefined && q.id % 1 === 0 && lastTable(s, q) === 3 }))
  function lastTable(s, q) { const t = s.view().tables.find((x) => x.status === 'thinking' && x.actor === q.seat && x.seats[q.seat].cards.join() === q.hero.join()); return t && t.id }
  s.start({ ...MAX, tables: 4 }); await until(() => state(s) === 'running'); slow = true
  await until(() => table(s, 3).held, 12000); const h = table(s, 3); assert.equal(h.held.code, 'too-slow'); assert.equal(h.status, 'held'); assert.deepEqual([h.stats.late, h.stats.retries], [3, 2]); assert.equal(state(s), 'running'); assert.match(s.view().session.text, /3 tables playing, 1 on hold/)
  const before = [1, 2, 4].map((i) => table(s, i).stats.decisions); await sleep(100); [1, 2, 4].forEach((i, k) => assert.ok(table(s, i).stats.decisions > before[k]))
  slow = false; const n = h.stats.decisions; s.release(3); await until(() => table(s, 3).stats.decisions > n + 10); assert.equal(s.latency.late, s.view().session.totals.late); assert.ok(s.latency.late >= 3); s.stop()
  const waited = history.decisions.filter((d) => d.table === 3 && d.tries > 3); assert.equal(waited.length, 1); assert.ok(waited[0].ms >= 4500 && waited[0].lastMs <= 1500 && s.latency.over >= 1 && s.latency.max >= waited[0].ms, 'the decision has waited for the three late answers too, and its time says so'); assert.ok(history.decisions.every((d) => d.lastMs <= 1500), 'a late answer is never played')
  assert.ok(history.events.some((e) => e.code === 'held:too-slow' && e.table === 3))
})

test('after an answer that came too late less is calculated, now and for the next decisions, so a busy computer does not put the table on hold', async () => {
  const asked = []; let slow = false
  const { s, history } = session((q) => { if (q.reading) return {}; asked.push([slow, q.effort]); return { delay: 1, never: slow && q.effort > 0, reply: fold } }, { pace: new Pace([20, 160]) })
  s.start({ ...MAX, tables: 1 }); await until(() => actions(s) > 30); assert.ok(asked.every(([, effort]) => effort === 2), 'the usual effort'); slow = true
  await until(() => s.view().session.totals.late >= 3, 15000); slow = false; const n = actions(s); await until(() => actions(s) > n + 150); const v = s.view(); s.stop()
  assert.ok(!history.events.some((e) => e.code.startsWith('held')), 'the table never waited for the user'); assert.equal(v.tables[0].held, null)
  const then = asked.filter(([x]) => x).map(([, effort]) => effort); assert.deepEqual(then.slice(0, 23), [2, 1, ...new Array(20).fill(0), 1], 'less each time, the next decisions begin with what was in time, and after 20 of them more is tried'); assert.ok(asked.slice(-10).every(([, effort]) => effort === 2), 'the usual effort again')
})

test('an answer that is not good enough after less was calculated: the next try calculates more, so the table never waits for ever', async () => {
  const asked = []; let slow = 0
  const { s, history } = session((q) => { if (q.reading) return {}; asked.push(q.effort); const never = slow > 0; if (never) slow--; return { delay: 1, never, reply: (r) => ({ ...fold(r), gap: q.effort < 2 ? 1.5 : 0 }) } })
  s.start({ ...MAX, tables: 1 }); await until(() => actions(s) > 5); asked.length = 0; slow = 1; await until(() => asked.length > 12, 15000); const from = asked.indexOf(1) - 1
  assert.deepEqual(asked.slice(from, from + 6), [2, 1, 2, 1, 2, 1], 'too late, then not good enough, then the usual amount; the next decisions begin with less again, and none of them waits'); assert.equal(table(s, 1).held, null); assert.ok(!history.events.some((e) => e.code.startsWith('held')))
  // late answers and one that is not good enough: now the table waits, but one "Try again" is enough
  slow = 2; await until(() => table(s, 1).held, 15000); assert.equal(table(s, 1).held.code, 'solver'); const n = actions(s), m = asked.length; if (state(s) === 'paused') s.resume(); else s.release(1)
  await until(() => actions(s) > n + 5); assert.deepEqual(asked.slice(m, m + 3), [0, 1, 2]); assert.equal(table(s, 1).held, null); s.stop()
})

test('unusable answers hold the table; if every table is held, play pauses; Resume tries them all again', async () => {
  let bad = false
  const { s } = session(() => ({ delay: 1, reply: (r) => bad ? { ...r, amount: 1 } : r })); s.start({ ...MAX, tables: 3 }); await until(() => state(s) === 'running'); bad = true
  await until(() => state(s) === 'paused'); assert.equal(s.view().session.reason.code, 'all-held'); assert.ok(s.view().tables.every((t) => t.held.code === 'solver')); assert.equal(s.view().session.totals.refused, 9)
  bad = false; const n = actions(s); s.resume(); assert.equal(state(s), 'running'); await until(() => actions(s) > n + 30); s.stop()
})

test('a missing solver pauses everything and nothing can start or go on without it', async () => {
  const { s, solver } = session(() => ({ delay: 1 })); s.start({ ...MAX, tables: 5 }); await until(() => state(s) === 'running'); solver.state = 'missing'
  await until(() => state(s) === 'paused'); const v = s.view().session; assert.equal(v.reason.code, 'solver-missing'); assert.deepEqual([v.can.resume, v.can.start, v.can.stop], [false, false, true]); assert.equal(v.totals.refused + v.totals.late, 0)
  assert.equal(code(() => s.resume()), 'solver-missing'); s.stop(); assert.equal(code(() => s.start(MAX)), 'solver-missing'); solver.state = 'ready'; assert.equal(code(() => s.start(MAX)), 'accepted'); s.stop()
})

test('when the solver is back, the page says what to press', async () => {
  for (const problem of ['missing', 'blocked', 'not-ready']) {
    const { s, solver } = session(() => ({ delay: 1 })); s.start({ ...MAX, tables: 2 }); await until(() => state(s) === 'running'); solver.state = problem
    await until(() => state(s) === 'paused'); assert.equal(s.view().session.reason.code, 'solver-' + problem); solver.state = 'ready'
    assert.deepEqual(s.view().session.reason, { code: 'ready-again', text: 'The solver is ready again. Press Resume to go on.' }); assert.equal(s.view().session.can.resume, true); solver.state = problem; assert.equal(s.view().session.reason.code, 'solver-' + problem)
    solver.state = 'ready'; s.resume(); assert.equal(s.view().session.reason, null); s.pause(); assert.equal(s.view().session.reason.code, 'user'); s.stop()
  }
})

test('typical and slow decision times are those of the whole session, not of its last minute', async () => {
  const t = new Timing(5), all = []; assert.deepEqual(t.view(), { count: 0, last: null, p50: null, p95: null, max: null })
  for (let i = 0; i < 40000; i++) { const ms = i < 30000 ? 200 + rnd(900) + Math.random() : 5 + Math.random() * 10; t.add(ms); all.push(ms) }
  all.sort((a, b) => a - b); const at = (share) => all[Math.ceil(all.length * share) - 1], v = t.view(); assert.equal(t.recent.length, 5)
  assert.ok(Math.abs(v.p50 - at(0.5)) <= 0.5 && Math.abs(v.p95 - at(0.95)) <= 0.5, JSON.stringify([v, at(0.5), at(0.95)])); assert.deepEqual([v.count, v.max, v.last === t.recent.at(-1)], [40000, all.at(-1), true])
  const one = new Timing(); one.add(1500); assert.deepEqual([one.within(0.5), one.within(0.95), one.within(1)], [1500, 1500, 1500]); one.add(0.2); assert.deepEqual([one.within(0.5), one.within(0.95)], [0, 1500])
  const long = new Timing(), waited = Array.from({ length: 5000 }, () => rnd(3) ? rnd(1500) : rnd(200000)); for (const ms of waited) long.add(ms); waited.sort((a, b) => a - b); for (const share of [0.01, 0.5, 0.6, 0.7, 0.95, 0.99, 1]) assert.equal(long.within(share), waited[Math.ceil(5000 * share) - 1], 'times above the limit too: ' + share); assert.equal(long.over, waited.filter((ms) => ms > 1500).length)
  let slow = true; const { s, history } = session(() => ({ delay: slow ? 60 : 0 })); s.start({ ...MAX, tables: 10 }); await until(() => actions(s) > 700, 30000); slow = false; await until(() => actions(s) > 1000); const { p50 } = s.view().session; s.stop()
  const times = history.decisions.map((d) => d.ms).sort((a, b) => a - b); assert.ok(Math.abs(p50 - times[Math.floor(times.length / 2)]) < 15 && p50 >= 55, p50 + ' and ' + times[Math.floor(times.length / 2)])
  assert.equal(history.ended[0].decisionTimes.count, history.decisions.length); assert.deepEqual(history.ended[0].totals, s.view().session.totals); assert.deepEqual(s.summary(), history.ended[0])
})

/**
 * A session with a clock that only the test moves, so that every time is exact. The question of a table waits until the test lets its answer come, or lets it be too late or unusable, so many milliseconds later.
 * After free(true) all answers come at once and take no time. times(): [ms, tries, lastMs] of the newest decision of a table.
 */
function byHand(config, pace = new Pace(), behave = () => ({})) {
  const by = { now: 5000, free: false }, asked = new Map(), efforts = [], free = (on) => { by.free = on; if (on) { for (const q of asked.values()) q.come(); asked.clear() } }
  class ByHand extends FakeSolver {
    decide(q) {
      const real = super.decide({ ...q, signal: undefined, deadline: performance.now() + 1e6 }); if (by.free || this.state !== 'ready') return real
      const { seat, hero, effort } = replay(q.wire), { id } = s.view().tables.find((t) => t.status === 'thinking' && t.actor === seat && t.seats[seat].cards.join() === hero.join())
      return new Promise((resolve, reject) => { const no = (why) => reject(new Refusal(why, 'by hand: ' + why)); q.signal.addEventListener('abort', () => { asked.delete(id); no('aborted') }); efforts.push(effort); asked.set(id, { come: () => resolve(real), no }) })
    }
  }
  const { s, history, solver } = session(null, { solver: new ByHand((q) => q.reading ? {} : behave(q)), now: () => by.now, pace }), waits = (id) => until(() => asked.has(id), 10000, 'a question of table ' + id)
  const after = async (id, ms, end) => { await waits(id); by.now += ms; const q = asked.get(id); asked.delete(id); end(q) }, of = (id) => history.decisions.filter((d) => d.table === id)
  s.start({ ...MAX, ...config })
  return { s, history, solver, by, free, waits, efforts, late: (id, ms) => after(id, ms, (q) => q.no('late')), wrong: (id, ms) => after(id, ms, (q) => q.no('crash')),
    times: async (id, ms) => { const n = of(id).length; await after(id, ms, (q) => q.come()); await until(() => of(id).length > n); const d = of(id).at(-1); return [d.ms, d.tries, d.lastMs] } }
}
const HOUR = 3600000

test('the time of a decision runs from the first question to the action, through all tries', async () => {
  const { s, history, free, late, wrong, times } = byHand({ tables: 1 })
  await late(1, 1530); await late(1, 1510); assert.deepEqual(await times(1, 300), [3340, 3, 300], 'two answers came too late, the third one in time'); const shown = table(s, 1).decision; assert.deepEqual([shown.ms, shown.tries], [3340, 3])
  assert.deepEqual(await times(1, 200), [200, 1, 200], 'the next decision begins from the beginning')
  assert.deepEqual(s.latency, { count: 2, last: 200, p50: 200, p95: 3340, max: 3340, over: 1, late: 2, lighter: 2, limit: 1500, recent: [3340, 200] })
  await wrong(1, 100); assert.deepEqual(await times(1, 250), [350, 2, 250], 'an answer that cannot be used costs time as well'); await late(1, 1500); assert.deepEqual(await times(1, 1), [1501, 2, 1])
  assert.deepEqual([s.latency.over, s.latency.late, s.view().session.totals.refused], [2, 3, 1]); free(true); await until(() => history.hands.length); s.stop()
  assert.deepEqual(history.hands[0].actions.slice(0, 4).map((a) => a.ms), [3340, 200, 350, 1501], 'the record of the hand says the same'); const { totals, decisionTimes: t } = history.ended[0]; assert.deepEqual([t.over, t.late, t.max, totals.late], [2, 3, 3340, 3])
})

test('after an answer that came too late less is calculated for a while; it tries more again after some decisions in time, here 20, and waits twice as long each time that was too early', async () => {
  const { s, history, late, times, waits, efforts } = byHand({ tables: 1 }, new Pace([20, 160]), () => ({ reply: fold })), inTime = async (n) => { for (let i = 0; i < n; i++) await times(1, 300) }, since = async () => { await waits(1); return efforts.splice(0) }, all = (n, x) => new Array(n).fill(x)
  await inTime(3); await late(1, 1500); await inTime(20); assert.deepEqual(await since(), [2, 2, 2, 2, ...all(20, 1), 2], 'the decision itself and 19 more with less, then the usual again')
  await late(1, 1500); await inTime(40); assert.deepEqual(await since(), [...all(40, 1), 2], 'it was too early'); await late(1, 1500); await inTime(80); assert.deepEqual(await since(), [...all(80, 1), 2])
  await inTime(80); await late(1, 1500); await inTime(40); assert.deepEqual(await since(), [...all(80, 2), ...all(40, 1), 2], 'it went well as long as that, so the next time it waits half as long')
  // three late answers in a row: the table waits for the user, then it begins with the least and comes back step by step
  await inTime(20); assert.deepEqual(await since(), all(20, 2)); for (let i = 0; i < 3; i++) await late(1, 1500); await until(() => table(s, 1).held); assert.equal(table(s, 1).held.code, 'too-slow'); s.resume()
  await inTime(80); assert.deepEqual(await since(), [1, 0, ...all(80, 0), 1]); await inTime(80); assert.deepEqual(await since(), [...all(79, 1), 2])
  const less = history.decisions.map((d) => d.less); assert.deepEqual([less.filter((x) => x === 1).length, less.filter((x) => x === 2).length], [20 + 40 + 80 + 40 + 80, 80]); assert.equal(s.latency.lighter, 340); s.stop(); assert.equal(history.ended[0].decisionTimes.lighter, 340)
})

test('while play stands still, the clock of a decision stands still too: pause, a lost solver, a table on hold', async () => {
  const { s, history, solver, by, free, waits, late, times } = byHand({ tables: 2 })
  await waits(1); by.now += 200; s.pause(); by.now += HOUR; s.resume(); assert.deepEqual(await times(1, 300), [500, 1, 300], 'what it had waited before the pause counts, the question that was withdrawn is no try')
  await late(1, 1500); await waits(1); by.now += 100; s.pause(); by.now += HOUR; s.resume(); await waits(1); by.now += 50; s.pause(); by.now += HOUR; s.resume(); assert.deepEqual(await times(1, 300), [1950, 2, 300])
  await waits(1); solver.state = 'missing'; await late(1, 1500); await until(() => state(s) === 'paused'); assert.equal(s.view().session.reason.code, 'solver-missing'); by.now += HOUR; solver.state = 'ready'; s.resume(); assert.deepEqual(await times(1, 300), [1800, 2, 300], 'the solver was lost for an hour')
  free(true); await until(() => state(s) === 'running'); free(false)
  await waits(1); by.now += 250; s.hold(1); by.now += HOUR; s.release(1); assert.deepEqual(await times(1, 300), [550, 1, 300], 'the user held this table')
  for (let i = 0; i < 3; i++) await late(1, 1500); await until(() => table(s, 1).held); assert.equal(table(s, 1).held.code, 'too-slow'); by.now += HOUR; s.release(1); assert.deepEqual(await times(1, 300), [4800, 4, 300], 'it waited for "Try again"')
  s.stop(); assert.ok(!history.events.some((e) => e.code === 'asleep' && e.table === 1))
})

test('the time in which the PC was asleep belongs to no decision, and the history says so; a PC that is only busy has no such excuse', async () => {
  const { s, history, late, times } = byHand({ tables: 1 }), asleep = () => history.events.filter((e) => e.code === 'asleep')
  await late(1, HOUR); assert.deepEqual(await times(1, 300), [1800, 2, 300]); assert.deepEqual(asleep().map((e) => [e.table, e.text]), [[1, 'The PC was asleep or did not react for 3599 seconds. This is not counted as time of a decision.']])
  await late(1, 11000); assert.deepEqual(await times(1, 300), [11300, 2, 300]); assert.equal(asleep().length, 1); s.stop()
})

test('a decision that never comes leaves nothing for the next one: a new hand after an error, a saved game', async () => {
  const { s, by, free, late, times, history } = byHand({ tables: 1, mode: 'tournament', stackBB: 100 }); free(true); await until(() => history.hands.length > 1); free(false)
  await late(1, 1500); s.stop(); const kept = s.saved(); by.now += HOUR; s.start(kept.config, kept); assert.deepEqual(await times(1, 300), [300, 1, 300])
  await late(1, 1500); const { commit } = GameTable.prototype; GameTable.prototype.commit = () => { throw new SyncError('It did not fit') }; try { await assert.rejects(Promise.race([times(1, 100), until(() => table(s, 1).held).then(() => { throw new Error('held') })]), /held/) } finally { GameTable.prototype.commit = commit }
  assert.equal(table(s, 1).held.code, 'sync'); s.resume(); assert.deepEqual(await times(1, 300), [300, 1, 300], 'this is another hand'); s.stop()
})

test('a table that fails its check stops the opening of more tables', async () => {
  let fail = false
  const { s, solver } = session(() => fail ? { error: 'crash' } : { delay: 1 }); s.on('change', () => { if (s.view().session.step?.open === 4) fail = true }); s.start({ ...MAX, tables: 10 }); await until(() => state(s) === 'paused')
  const v = s.view(); assert.equal(v.session.reason.code, 'check-failed'); assert.match(v.session.reason.text, /Table \d+ did not pass its check, so no more tables were opened/); assert.equal(v.tables.filter((t) => t.status === 'waiting').length, 6); assert.equal(v.session.step.open, 4)
  s.removeAllListeners('change'); fail = false; const asked = solver.asked; await sleep(50); assert.equal(solver.asked, asked); s.resume(); assert.equal(state(s), 'checking'); await until(() => state(s) === 'running'); s.stop()
})

test('a check that takes too long pauses the session, Resume gives it new time', async () => {
  let stuck = true; const { s } = session(() => ({ delay: stuck ? 300 : 1 }), { stepLimit: 700 }); s.start({ ...MAX, tables: 2 }); await until(() => state(s) === 'paused', 3000)
  assert.equal(s.view().session.reason.code, 'check-too-slow'); assert.match(s.view().session.reason.text, /table 1 /); stuck = false; s.resume(); await until(() => state(s) === 'running', 3000); s.stop()
})

test('a table that disagrees with the rules is held and starts again with new cards', async () => {
  const { s, history } = session(() => ({ delay: 1 })); s.start({ ...MAX, tables: 2 }); await until(() => state(s) === 'running')
  const Game = GameTable.prototype, commit = Game.commit; Game.commit = function (...a) { if (this.id === 2) { const run = this.t.execute; this.t.execute = function (r, now) { this.execute = run; run.call(this, r, now); this.players[0].stack -= 1; this.players[1].stack += 1 } } return commit.apply(this, a) }
  proofs.on = false; try { await until(() => table(s, 2).held) } finally { Game.commit = commit; proofs.on = true }
  assert.equal(table(s, 2).held.code, 'sync'); assert.equal(state(s), 'running'); assert.match(table(s, 2).held.text, /new hand/); const hand = table(s, 2).hand; s.release(2); await until(() => table(s, 2).hand > hand + 2); assert.ok(history.events.some((e) => e.code === 'held:sync')); s.stop()
})

test('emergency stop works from every state and stays until reset', async () => {
  const { s, solver } = session(() => ({ delay: 5 }))
  const press = (source) => { s.emergency(source); const v = s.view().session; assert.equal(v.state, 'emergency'); assert.equal(solver.open.size, 0); assert.deepEqual(v.can, { start: false, pause: false, resume: false, stop: false, emergency: false, reset: true }); for (const f of ['pause', 'resume', 'stop']) assert.notEqual(code(() => s[f]()), 'accepted'); assert.equal(code(() => s.start(MAX)), 'emergency'); s.emergency(); assert.equal(state(s), 'emergency'); s.reset(); assert.equal(state(s), 'idle'); assert.equal(s.view().tables.length, 0) }
  press('hotkey'); s.start({ ...MAX, tables: 3 }); press('dashboard'); s.start({ ...MAX, tables: 3 }); await until(() => state(s) === 'running'); press('launcher'); s.start(MAX); await until(() => actions(s) > 3); s.pause(); press(); s.start(MAX); s.stop(); press(); assert.equal(code(() => s.reset()), 'no-emergency'); assert.ok(solver.killed >= 5)
})

test('a refusal after the end names the buttons that help', () => {
  const { s } = session(), why = () => { try { s.release(1) } catch (e) { return e.message } return 'accepted' }
  s.start(MAX); s.stop(); assert.match(why(), /Press Start to play again\.$/); s.start(MAX); s.emergency(); assert.match(why(), /Press Reset, then Start, to play again\.$/); s.reset(); assert.equal(code(() => s.start(MAX)), 'accepted'); s.stop()
})

test('buttons are offered exactly when they work', async () => {
  const { s } = session(() => ({ delay: 2 })), tries = { start: () => s.start({ ...MAX, tables: 2 }), pause: () => s.pause(), resume: () => s.resume(), stop: () => s.stop(), reset: () => s.reset() }
  const probe = () => { const can = s.view().session.can; for (const [b, f] of Object.entries(tries)) if (!can[b]) assert.notEqual(code(f), 'accepted', state(s) + ': ' + b) }
  probe(); tries.start(); probe(); await until(() => state(s) === 'running'); probe(); tries.pause(); probe(); tries.resume(); probe(); tries.stop(); probe(); tries.start(); probe(); s.emergency(); probe(); tries.reset(); probe()
})

test('holding a table by hand, speed changes, playing time', async () => {
  const { s } = session(() => ({ delay: 1 })); s.start({ ...MAX, tables: 2, speed: 'relaxed' }); assert.equal(code(() => s.hold(1)), 'not-running'); await until(() => state(s) === 'running', 8000)
  s.setSpeed('max'); assert.equal(s.view().session.config.speed, 'max'); s.hold(1); const n = table(s, 1).stats.decisions; await sleep(60); assert.equal(table(s, 1).stats.decisions, n); assert.deepEqual(table(s, 1).held, { code: 'user', text: 'You put this table on hold.', canRetry: true }); assert.equal(code(() => s.hold(1)), 'already-held'); assert.equal(code(() => s.release(2)), 'not-held'); s.release(1); await until(() => table(s, 1).stats.decisions > n)
  for (const id of [0, 3, 1.5, '1', null, { toString: 1 }]) for (const f of ['hold', 'release', 'habits']) assert.equal(code(() => s[f](id)), 'no-table'); assert.equal(code(() => s.setSpeed('warp')), 'bad-setting'); for (const x of ['toString', { toString: 1 }, null]) assert.equal(code(() => s.setSpeed(x)), 'bad-setting')
  s.pause(); const played = s.view().session.playedMs; await sleep(50); assert.equal(s.view().session.playedMs, played); s.resume(); await sleep(50); assert.ok(s.view().session.playedMs >= played + 45); s.stop()
})

test('a faster speed counts at once, not only after the pause that has begun', async () => {
  const { s, history } = session(() => ({ delay: 1 })); s.start({ ...MAX, tables: 1, speed: 'relaxed' }); await until(() => state(s) === 'running', 12000)
  for (let i = 0; i < 3; i++) { s.setSpeed('relaxed'); let n = history.decisions.length; await until(() => history.decisions.length > n, 9000); await sleep(30); n = history.decisions.length; const began = performance.now(); s.setSpeed('max'); await until(() => history.decisions.length > n, 3000); const took = performance.now() - began; assert.ok(took < 600, 'took ' + took.toFixed(0) + ' ms') }
  s.stop()
})

test('a relaxed session really leaves time to watch', async () => {
  const { s, history } = session(() => ({ delay: 1 })); s.start({ ...MAX, tables: 1, speed: 'normal' }); await until(() => state(s) === 'running', 9000); const n = history.decisions.length; await sleep(2200); const more = history.decisions.length - n; assert.ok(more >= 1 && more <= 4, 'decisions in 2.2 s: ' + more); s.stop()
})

test('the page is told the number of the cards, and with it the same cards are dealt again', async () => {
  const dealt = async (seed) => { const { s, history } = session(); s.start({ ...MAX, tables: 1, seed }); await until(() => history.hands.length > 2); s.stop(); return [s.view().session.config.seed, history.hands.slice(0, 3).map((h) => [h.hand, h.players.map((p) => p.cards)])] }
  const [seed, cards] = await dealt(null); assert.ok(cards.flat(4).length >= 48, 'the cards are in the history'); assert.deepEqual(await dealt(seed), [seed, cards]); assert.notDeepEqual((await dealt(seed === 1 ? 2 : seed - 1))[1], cards)
})

test('settings are checked with a sentence for the user', () => {
  assert.deepEqual(validateConfig({}), { ...defaults }); assert.equal(validateConfig({ stackBB: 2.1, extra: 1 }).extra, undefined)
  for (const bad of [null, [], 'x', { tables: 0 }, { tables: 11 }, { tables: 2.5 }, { tables: '4' }, { mode: 'cards' }, { seats: 9 }, { seats: 1 }, { stackBB: 2 }, { stackBB: 10001 }, { stackBB: NaN }, { stackBB: '25' }, { mode: 'tournament', stackBB: 9 }, { mode: 'tournament', stackBB: 1001 }, { speed: 'hasOwnProperty' }, { blinds: 'x' }, { payouts: 'x' }, { seed: 0 }, { seed: 2 ** 32 }, { seed: 1.5 }, { seed: '7' }]) {
    let e; try { validateConfig(bad) } catch (x) { e = x } assert.equal(e && e.code, 'bad-setting', JSON.stringify(bad)); assert.match(e.message, /^[A-Z].*\.$/)
  }
})
