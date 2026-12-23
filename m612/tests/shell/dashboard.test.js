'use strict'
// The real dashboard in Chromium against the real service, core and solver: do both sides fit together? What the pages
// look like is tested in tests/ui. (Linux)
const test = require('node:test'), assert = require('node:assert/strict'), { chromium } = require('playwright')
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
const state = async () => (await s.state()).session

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

test('the service ends and comes back on the same port: the page tells it and goes on by itself', async () => {
  s.child.kill('SIGKILL'); await s.ended; await page.waitForFunction(() => /no connection/i.test(document.body.innerText), null, { timeout: 5000 })
  s = await Service.start({ app, data: s.data, hello: { port: s.port, token: s.token, restarted: 1 } }); await s.event('status', (e) => e.dashboards === 1, 10000); await page.waitForFunction(() => !/no connection/i.test(document.body.innerText), null, { timeout: 5000 })
  await page.click('#setup-start'); await until('playing', async () => (await state()).totals.decisions > 2, 20000)
})
