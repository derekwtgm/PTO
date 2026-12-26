'use strict'
// How much 5.41 calculates on a computer that is too slow for the usual amount: the rule by itself, and how the tables use it.
const test = require('node:test'), assert = require('node:assert/strict')
const { Pace, LIGHTER, CALM } = require('../../app/service/pace.js'), { until, session, state, table, actions, MAX } = require('./helpers.js')

/** After how many decisions in time the amount changes, at most so many. */
const until_ = (p, kind, most = 100000) => { const before = p.less(kind); for (let n = 1; n <= most; n++) { p.inTime(); if (p.less(kind) !== before) return n } return null }

test('the rule: one step less after a late answer, one step more again after 1,000 decisions in time, twice as long when that was too early, half as long when it went well', () => {
  assert.deepEqual([CALM, LIGHTER], [[1000, 8000], 2])
  const p = new Pace(); for (let i = 0; i < 50000; i++) p.inTime(); assert.deepEqual(p.view(), [0, 0], 'a computer that is fast enough always calculates the usual amount')
  p.late(false, 0); assert.deepEqual(p.view(), [1, 0]); assert.equal(until_(p, false), 1000)
  for (const wait of [2000, 4000, 8000, 8000]) { p.inTime(); p.late(false, 0); assert.equal(p.less(false), 1); assert.equal(until_(p, false), wait, 'it was too early') }
  // it goes well for a long time: the next late answer costs only half of that, and so on
  for (let i = 0; i < 8000; i++) p.inTime(); p.late(false, 0); assert.equal(until_(p, false), 4000)
  for (let i = 0; i < 4000 + 2000 + 1000; i++) p.inTime(); p.late(false, 0); assert.equal(until_(p, false), 1000, 'never sooner than after 1,000')
  p.late(false, 0); for (let i = 0; i < 999; i++) p.inTime(); p.late(false, 1); assert.deepEqual(p.view(), [2, 0]); p.late(false, 2); assert.deepEqual(p.view(), [2, 0], 'there is no third step'); assert.deepEqual([until_(p, false), until_(p, false)], [2000, 2000])
})

test('the rule: rivers between two players have a pace of their own, and tables that are late at the same moment count once', () => {
  const p = new Pace([10, 80]); p.late(true, 0); assert.deepEqual(p.view(), [0, 1]); p.late(false, 0); assert.deepEqual(p.view(), [1, 1])
  for (let i = 0; i < 9; i++) { p.late(true, 0); p.late(false, 0) } assert.deepEqual(p.view(), [1, 1], 'these questions were asked before the first late answer'); p.late(true, 1); assert.deepEqual(p.view(), [1, 2])
  for (let i = 0; i < 10; i++) p.inTime(); assert.deepEqual(p.view(), [0, 1], 'decisions of both kinds count for both')
})

const solves = (q) => q.board.length === 5 && q.rows.filter((r) => !r[3]).length === 2

test('at the tables: when only rivers between two players are too heavy, nothing else is calculated with less, at no table and in no later game', async () => {
  const pace = new Pace([200, 1600]); let heavy = 2, rivers = 0
  const { s, history } = session((q) => { if (q.reading || !solves(q)) return {}; rivers++; return q.effort >= heavy ? { error: 'late' } : {} }, { pace }), shown = new Set(); s.on('change', () => { for (const t of s.view().tables) if (t.decision) shown.add(t.decision.less) }); const play = async (n, config = {}) => { const from = history.decisions.length; s.start({ ...MAX, tables: 5, seats: 3, stackBB: 200, ...config }); await until(() => history.decisions.length > from + n, 60000); s.stop(); return history.decisions.slice(from) }
  const river = (d) => d.board.length === 5 && d.less !== undefined, first = await play(1500), late = () => s.latency.late
  assert.ok(first.filter(river).length > 20, 'rivers between two: ' + rivers); assert.deepEqual([...new Set(first.filter((d) => d.less !== undefined).map((d) => d.less))], [1]); assert.ok(first.every((d) => d.less === undefined || d.board.length === 5))
  assert.ok(shown.has(1) && shown.size === 2, 'the page is told too'); assert.equal(history.begun[0].less, undefined); assert.ok(late() >= 1 && late() <= 12, late() + ' late answers for ' + first.length + ' decisions'); assert.equal(s.latency.lighter, first.filter(river).length)
  // a new game on the same computer begins as the last one ended, and its history says so
  if (!pace.less(true)) pace.late(true, 0); const before = rivers, second = await play(150, { seed: 99 }); assert.deepEqual(history.begun[1].less, [0, 1]); assert.ok(rivers > before); assert.ok(late() <= 3, late() + ' late answers')
  assert.ok(second.every((d) => !river(d) || d.less === 1))
  // the computer is fast again: the usual amount comes back by itself
  heavy = 9; const third = await play(4000, { seed: 5 }); assert.deepEqual(pace.view(), [0, 0]); assert.ok(third.slice(-300).every((d) => d.less === undefined)); assert.equal(late(), 0)
})

test('at the tables: after three late answers the table waits; "Try again" begins with the least that was tried, at the other tables too', async () => {
  let slow = false; const pace = new Pace([200, 1600]), { s, history } = session((q) => q.reading || !slow ? {} : { error: 'late' }, { pace })
  s.start({ ...MAX, tables: 3 }); await until(() => state(s) === 'running' && actions(s) > 60); assert.deepEqual(pace.view(), [0, 0]); slow = true
  await until(() => state(s) === 'paused', 20000); assert.equal(s.view().session.reason.code, 'all-held'); assert.ok(s.view().tables.every((t) => t.held.code === 'too-slow')); assert.ok(pace.view().includes(2), pace.view().join())
  slow = false; const n = history.decisions.length, [usual, river] = pace.view(); s.resume(); await until(() => history.decisions.length > n + 30); s.stop()
  for (const d of history.decisions.slice(n, n + 30)) assert.ok([usual, river].includes(d.less || 0), JSON.stringify([d.less, pace.view()])); assert.equal(table(s, 1).held, null)
})
