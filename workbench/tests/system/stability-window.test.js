'use strict'
// The window of the app in the long run (stability-window.js), here with the page of the app and its stand-in for the service. It must notice a page that shows something else than the app says, one that
// has stopped drawing, one with an error, and an app that does not answer; and a page that needs more and more must not pass. Needs Playwright.
const test = require('node:test'), assert = require('node:assert/strict'), { Fixture } = require('../ui/fixture.js'), { Window } = require('./stability-window.js')
const { makePlan } = require('./stability-plan.js'), { windowOf } = require('./stability-result.js'), { Watch } = require('./stability-watch.js'), config = require('../../app/service/config.js')

const MIN = 60000, T0 = Date.UTC(2026, 0, 1)

test('the page is opened once and looked at again and again: what it shows, what it needs, and what is wrong with it', async (t) => {
  const f = new Fixture(), address = await f.listen(0), w = new Window({ slower: 0.3, size: async (pids) => ({ ownMB: pids.length }) }); let words = () => f.state().session.text; const look = () => w.look(async () => words())
  const play = setInterval(() => f.advance(3), 60); t.after(async () => { clearInterval(play); await w.close(); await f.close() })
  f.scene('playing', { tables: 4 }); await w.open(); assert.match(w.name, /^(Chromium|Microsoft Edge) \d+/); await w.at(address); const a = await look(); assert.equal(a.right, true, JSON.stringify(a)); assert.ok(a.heapMB > 0.5 && a.elements > 1000 && a.listeners > 50 && a.cpuS > 0 && a.ownMB >= 2, JSON.stringify(a)); assert.ok(!a.faults && !a.says)
  // the same address: nothing is opened anew, and every other page has been open for a moment
  await w.at(address); for (let i = 0; i < 2; i++) assert.equal((await look()).opened, a.opened)
  // the app says something else than the page shows
  words = () => '9 tables playing'; const b = await look(); assert.deepEqual([b.right, b.told], [false, '9 tables playing']); assert.match(b.says, /4 tables/); words = () => f.state().session.text
  // the right words, but nothing moves any more
  const { advance } = f; f.advance = () => {}; const c = await look(); assert.deepEqual([c.right, c.says], [false, undefined]); f.advance = advance; assert.equal((await look()).right, true)
  // an app that does not answer is no matter of the window
  await assert.rejects(w.look(async () => { throw new Error('/api/state: no answer within 5000 ms') }), /no answer within 5000 ms/)
  // closed, and opened again at the same place
  await w.away(); await w.at(address); const d = await look(); assert.equal(d.right, true); assert.ok(d.opened > a.opened)
})

test('an error in the page is told with the next look, a page that does not answer is noticed in time', async (t) => {
  const f = new Fixture(), address = await f.listen(0), w = new Window({ slower: 0.2 }), play = setInterval(() => f.advance(3), 60); t.after(async () => { clearInterval(play); await w.close(); await f.close() })
  f.scene('playing', { tables: 2 }); await w.open(); await w.at(address); const { page } = w; await page.evaluate(() => { setTimeout(() => { throw new Error('something in the page') }, 0) }); const a = await w.look(async () => f.state().session.text); assert.deepEqual(a.faults, ['an error in the page: something in the page']); assert.equal((await w.look(async () => f.state().session.text)).faults, undefined)
  await page.evaluate(() => { setTimeout(() => { for (;;); }, 0) }); const began = performance.now(); await assert.rejects(w.look(async () => f.state().session.text)); assert.ok(performance.now() - began < 15000)
})

test('nothing is judged while something is done to the app: the watcher says since when all is calm', () => {
  let now = 5; const w = new Watch({ tables: 1, now: () => now }); assert.equal(w.calm, null); w.expect(true); const a = w.calm; assert.equal(a, 5); now = 9; assert.equal(w.calm, a); w.expect(false); assert.equal(w.calm, null); w.expect(true); assert.notEqual(w.calm, a)
})

test('the result: always right and no growth is needed, and too little time is not enough', async (t) => {
  const plan = makePlan({ app: config, window: true }), seen = (minutes, needs = () => ({}), opened = T0) => Array.from({ length: minutes + 1 }, (_, i) => ({ at: T0 + i * MIN, window: { opened, right: true, heapMB: 3, elements: 18000, listeners: 390, ownMB: 300, cpuS: 6 * i, ...needs(i / minutes, i) } }))
  const of = (samples, line = { browser: 'Chromium 1' }) => windowOf({ lives: [{ samples: samples.slice(0, 40) }, { samples: samples.slice(40) }], window: line }, plan)
  const good = of(seen(180)); assert.deepEqual([good.looks, good.wrong, good.faults, good.minutes, good.grown, good.shareOfOneCore, good.error], [181, 0, 0, 170, [], 10, null]); assert.deepEqual(good.heapMB, { first: 3, last: 3, most: 3, allowed: 11.8 })
  await t.test('what is opened in the first ten minutes is no growth, what comes later is', () => { assert.deepEqual(of(seen(180, (_, i) => ({ elements: i < 9 ? 9000 : 18000 }))).grown, []); assert.deepEqual(of(seen(180, (x) => ({ heapMB: 3 + 40 * x, elements: 18000 + 20000 * x }))).grown, ['heapMB', 'elements']); assert.deepEqual(of(seen(180, (x) => ({ ownMB: 300 + 900 * x }))).grown, ['ownMB']) })
  await t.test('a page that was opened anew begins anew; the longest one counts', () => { const a = seen(180, (x, i) => (i > 100 ? { opened: T0 + 101 * MIN, heapMB: 100 } : {})), r = of(a); assert.deepEqual([r.minutes, r.heapMB.last, r.grown], [90, 3, []]) })
  await t.test('wrong things are counted and told, what was not judged is not', () => { const a = seen(60, (_, i) => (i === 30 ? { right: false, says: 'No connection', told: '10 tables playing' } : i === 31 ? { right: null } : i === 32 ? { right: false } : i === 33 ? { faults: ['an error in the page: x'] } : {})), r = of(a); assert.deepEqual([r.looks, r.wrong, r.faults], [60, 2, 1]); assert.match(r.examples.join('\n'), /it showed "No connection" instead of "10 tables playing"\n.* the hands at the tables did not change\nan error in the page: x/) })
  await t.test('without a browser it says why, without the wish for a window it says nothing', () => { assert.equal(of([], { error: 'Executable does not exist' }).error, 'Executable does not exist'); assert.equal(windowOf({ lives: [], window: null }, makePlan({ app: config })), null) })
})
