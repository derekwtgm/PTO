'use strict'
// The real dashboard in Chromium against the real service, core and solver: do both sides fit together? What the pages
// look like is tested in tests/ui. (Linux)
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { chromium } = require('playwright')
const { wait, until, programFolder, Service } = require('./helpers.js')

const app = programFolder()
let browser, s, page, notes
test.before(async () => { browser = await chromium.launch() })
test.after(() => browser.close())
test.beforeEach(async () => {
  s = await Service.start({ app }); notes = []; page = await (await browser.newContext({ acceptDownloads: true })).newPage()
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) notes.push(m.text()) }); page.on('pageerror', (e) => notes.push(e.stack)); page.on('response', (r) => { if (r.status() >= 400) notes.push(r.status() + ' ' + r.url()) })
  await page.goto('http://127.0.0.1:' + s.port + '/#' + s.token); await s.event('status', (e) => e.dashboards === 1); await page.waitForFunction(() => document.documentElement.dataset.link === 'on')      // the service knows the page a moment before the page knows the service
})
test.afterEach(async () => { await page.context().close(); if (!s.exit) s.send({ op: 'quit' }); await s.ended })
const state = async () => (await s.state()).session, plain = (x) => x.replace(/\s+/g, ' ').trim()

test('the page connects, hides the token, plays, survives a reload, and stops when it is closed', async () => {
  assert.equal(page.url(), 'http://127.0.0.1:' + s.port + '/'); await page.click('#setup-start'); await until('playing', async () => (await state()).state === 'running', 30000)
  await page.waitForFunction(() => /ms/.test(document.body.innerText) && /BTN/.test(document.body.innerText)); await page.reload(); await until('connected again', () => s.events.at(-1).dashboards === 1, 5000); await wait(5500); assert.equal((await state()).state, 'running')
  await page.click('#do-pause'); await until('paused', async () => (await state()).state === 'paused'); await page.click('#do-resume'); await until('goes on', async () => (await state()).state === 'running', 10000)
  await page.keyboard.press('Escape'); await until('emergency stop', async () => (await state()).state === 'emergency'); await s.good('/api/session/reset'); await page.click('#setup-start'); await until('playing', async () => (await state()).playedMs > 100, 10000)
  assert.deepEqual(notes, [], 'no errors, no blocked parts'); await page.close(); await until('paused', async () => (await state()).state === 'paused', 7000); assert.equal((await state()).reason.code, 'dashboard-closed')
})

test('every page of the dashboard understands the real state; downloads arrive', async () => {
  await s.good('/api/session/start', { config: { tables: 2, speed: 'max', mode: 'tournament', payouts: 'top3', blinds: 'rising' } }); await until('some hands', async () => (await state()).totals.hands > 6, 60000)
  for (const tab of await page.getByRole('tab').all()) { await tab.click(); await wait(250); assert.ok(!/undefined|NaN|\[object|null/.test(await page.innerText('body')), await tab.innerText()) }
  await page.click('#t-history'); for (const [button, name] of [['#save-csv', /^EightMax-decisions-.*\.csv$/], ['#save-json', /^EightMax-session-.*\.json$/]]) { const [file] = await Promise.all([page.waitForEvent('download'), page.click(button)]); assert.match(file.suggestedFilename(), name) }
  await page.click('#t-study'); await page.click('#st-start'); await until('study', async () => (await s.state()).study.status === 'running', 20000); const frame = page.frameLocator('iframe'); await frame.getByText('EightMax').first().waitFor({ timeout: 10000 }); await page.click('#st-stop'); await until('off', async () => (await s.state()).study.status === 'off')
  assert.deepEqual(notes, [], 'no errors, no blocked parts')
})

test('saved games, settings with a name and earlier hands: the page shows what the service has', async () => {
  const stop = async () => { await page.click('#do-stop'); await until('stopped', async () => (await state()).state === 'stopped') }, row = page.locator('#games-list > li'), rows = async (n) => { await page.waitForFunction((x) => document.querySelectorAll('#games-list > li').length === x, n); return (await row.allInnerTexts()).map(plain) }, played = (text) => Number(/ (\d+) hands? played/.exec(text)[1])
  await page.click('label:has(input[name=mode][value=cash])'); await page.click('#save-ask'); await page.fill('#save-name', 'Übung & "1"'); await page.click('#save-yes'); await page.waitForFunction(() => document.querySelectorAll('#profile option').length === 2); assert.deepEqual((await s.state()).settings.profiles.map((p) => [p.name, p.config.mode]), [['Übung & "1"', 'cash']])
  await s.good('/api/session/start', { config: { tables: 2, seats: 6, mode: 'cash', speed: 'max' } }); await until('some hands', async () => (await state()).totals.hands > 5, 60000); await stop(); const [one] = await rows(1); assert.match(one, /^Cash game, .* 2 tables, 6 players each, \d+ hands? played/)
  // a second file that is damaged; the good game goes on and stays one entry
  const dir = path.join(s.data, 'saves'), [file] = fs.readdirSync(dir); fs.writeFileSync(path.join(dir, '2026-01-02_030405_0123abcd.json'), fs.readFileSync(path.join(dir, file), 'utf8').replace('"game":{', '"game": {'))
  await row.getByRole('button', { name: /^Continue/ }).click(); await until('it goes on', async () => { const { state: now, totals } = await state(); return now !== 'stopped' && totals.hands >= played(one) + 2 }, 60000); await stop()
  await page.waitForFunction((n) => [...document.querySelectorAll('#games-list > li')].some((x) => Number(/ (\d+) hands? played/.exec(x.innerText.replace(/\s+/g, ' '))?.[1]) >= n), played(one) + 2)      // the page reads the list again a moment after the end
  const both = await rows(2), good = both.findIndex((x) => / played/.test(x)); assert.ok(played(both[good]) >= played(one) + 2, both.join())
  assert.match(both[1 - good], /This saved game is damaged and cannot be continued\./); assert.equal(await row.nth(1 - good).getByRole('button', { name: /^Continue/ }).count(), 0)
  // the hands of both sessions: every step on the page is what the service sends
  await page.click('#t-history'); await page.click('label:has(input[name=history-view][value=replay])'); const { sessions } = (await s.get('/api/sessions')).json; assert.equal(sessions.length, 2); let steps = 0
  for (const { id } of sessions) {
    await page.waitForFunction((x) => [...document.querySelectorAll('#replay-session option')].some((o) => o.value === x), id); await page.selectOption('#replay-session', id); const { hands, total } = (await s.get('/api/hands?session=' + id)).json; await page.waitForFunction((n) => document.querySelectorAll('.hands .hand').length === n, hands.length); assert.equal(hands.length, total)
    const h = hands.sort((a, b) => b.board.length - a.board.length)[0], { title, frames } = (await s.get('/api/replay?session=' + id + '&table=' + h.table + '&hand=' + h.hand)).json; await page.click('.hand[data-key="' + h.table + '/' + h.hand + '"]')
    for (const [i, f] of frames.entries()) { await page.waitForFunction(([a, b]) => { const [x, y] = ['.player-head h2', '.player-bar .hint'].map((w) => document.querySelector(w)?.textContent); return x === a && y === b }, [title, 'Step ' + (i + 1) + ' of ' + frames.length]); assert.equal(plain(await page.locator('.player .note').innerText()), f.note); steps++; if (i + 1 < frames.length) await page.click('#replay-next') }
  }
  assert.ok(steps > 8, String(steps)); assert.deepEqual(notes, [], 'no errors, no blocked parts')
})

test('the user plays a hand on the page and sees afterwards what the solver thinks of it', async () => {
  await s.good('/api/session/start', { config: { seats: 2, you: true, speed: 'fast' } })
  for (const end = performance.now() + 40000; !/Your decisions in hand \d+/.test(plain(await page.innerText('#p-play'))) || !(await s.get('/api/history')).json.hands.length;) { assert.ok(performance.now() < end, 'no look back on the page'); if (await page.waitForFunction(() => { const b = document.querySelector('.seat-bar .move.call'); return b && !b.disabled }, null, { timeout: 1500 }).catch(() => null)) await page.locator('.seat-bar .move.call').click({ timeout: 1000 }).catch(() => {}) }
  const { decisions } = (await s.get('/api/history')).json; assert.ok(decisions.some((d) => d.by === 'you') && decisions.some((d) => d.by === 'solver')); assert.deepEqual(notes, [], 'no errors, no blocked parts')
})

test('the service ends and comes back on the same port: the page tells it and goes on by itself', async () => {
  s.child.kill('SIGKILL'); await s.ended; await page.waitForFunction(() => /no connection/i.test(document.body.innerText), null, { timeout: 5000 })
  s = await Service.start({ app, data: s.data, hello: { port: s.port, token: s.token, restarted: 1 } }); await s.event('status', (e) => e.dashboards === 1, 10000); await page.waitForFunction(() => !/no connection/i.test(document.body.innerText), null, { timeout: 5000 })
  await page.click('#setup-start'); await until('playing', async () => (await state()).totals.decisions > 2, 20000)
})
