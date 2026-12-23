'use strict'
// Takes the pictures of the dashboard for the manual from the running program: real tables, real solver, real messages.
//   node docs/manual/pictures.js <dashboard address with #token> <program folder> <solver file> [scene,scene...]
// The program must have been started for this only: the last scenes stop play and remove the solver file (it is put back).
// Three scenes show the check of the program files, which only the Windows program has: windows-pictures.sh takes them.
const fs = require('node:fs'), path = require('node:path')
const { chromium } = require('playwright')

const [address, program, solverFile, only] = process.argv.slice(2), OUT = path.join(__dirname, 'pictures')
if (!address || !program || !solverFile) { console.error('node docs/manual/pictures.js <address> <program folder> <solver file> [scenes]'); process.exit(2) }
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), marksFile = path.join(OUT, 'marks.json'), marks = fs.existsSync(marksFile) ? JSON.parse(fs.readFileSync(marksFile, 'utf8')) : {}
const SIZE = { width: 1440, height: 900 }, IN_WINDOWS = ['check', 'pc-test', 'missing-solver'], windows = fs.existsSync(path.join(program, 'EightMax Workbench.exe'))

;(async () => {
  const browser = await chromium.launch(), page = await browser.newPage({ viewport: SIZE, deviceScaleFactor: 2 }), complaints = []
  page.on('pageerror', (e) => complaints.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') complaints.push(m.text()) })
  await page.goto(address)
  // The app asks for digits of equal width. Segoe UI on Windows changes only the digits, the Inter of this computer also the hyphen in "all-in".
  await page.evaluate(() => { document.body.style.fontVariantNumeric = 'normal' }); const token = new URL(address).hash.slice(1), origin = new URL(address).origin
  const api = async (method, where, body) => { const r = await page.request.fetch(origin + where, { method, headers: { Authorization: 'Bearer ' + token }, data: body }); const j = await r.json(); if (!j.ok) throw new Error(where + ': ' + j.message); return j }
  const state = () => api('GET', '/api/state'), until = async (fits, ms = 60000) => { const end = Date.now() + ms; for (;;) { const s = await state(); if (fits(s)) return s; if (Date.now() > end) throw new Error('Not reached: ' + fits + ' ' + JSON.stringify(s.session)); await wait(100) } }
  const shot = (name, clip) => page.screenshot({ path: path.join(OUT, name + '.png'), ...(clip ? { clip } : {}) }), tab = (id) => page.click('#t-' + id)
  /** Where the numbered circles go, in percent of the picture. */
  const mark = async (name, places) => {
    const box = {}; for (const [key, [selector, dx = 0, dy = 0.5]] of Object.entries(places)) { const b = await page.locator(selector).first().boundingBox(); if (!b) throw new Error('Nothing to mark: ' + selector); box[key] = { x: +((b.x + b.width * dx) / SIZE.width * 100).toFixed(2), y: +((b.y + b.height * dy) / SIZE.height * 100).toFixed(2) } }
    marks[name] = box; fs.writeFileSync(marksFile, JSON.stringify(marks, null, 1) + '\n')
  }
  const calm = async () => { const { session } = await state(); if (session.state === 'emergency') await api('POST', '/api/session/reset'); else if (session.can.stop) await api('POST', '/api/session/stop') }
  const play = async (config) => { await calm(); await api('POST', '/api/session/start', { config }); await tab('play') }

  const scenes = {
    async 'start-page'() {
      await tab('play'); await page.check('input[name=tables][value="10"]', { force: true }); await wait(400)
      await mark('start-page', { buttons: ['#do-stop', 1.3, 0.5], emergency: ['#do-emergency', -0.15, 0.5], lights: ['.strip', 0.5, 0.5], pages: ['#t-help', 1.9, 0.5], settings: ['.setup-form', -0.06, 0.05] }); await shot('start-page')
    },
    async options() {
      await calm(); await tab('play'); await page.waitForSelector('#setup:not([hidden])'); await page.check('input[name=mode][value=tournament]', { force: true }); if (!await page.locator('#more').evaluate((d) => d.open)) await page.click('#more > summary'); await wait(400); await shot('options')
      await page.check('input[name=mode][value=practice]', { force: true }); await page.click('#more > summary')
    },
    async opening() { await play({ tables: 10, speed: 'normal', seed: 612 }); await until((s) => s.session.step && s.session.step.open >= 4 && s.tables.filter((t) => t.hand).length >= 4); await wait(500); await shot('opening') },
    async 'running-10'() { await play({ tables: 10, speed: 'normal', seed: 612 }); await until((s) => s.session.state === 'running' && s.tables.filter((t) => t.board.length >= 3).length >= 3 && s.tables.every((t) => t.stats.hands)); await shot('running-10') },
    async 'table-detail'() {
      await play({ tables: 4, speed: 'normal', seed: 7, stackBB: 50 }); await until((s) => s.session.state === 'running'); await page.locator('#grid .table-name').first().click(); await page.waitForSelector('#detail .detail-side .choices li')
      const { tables } = await until((s) => { const t = s.tables[0], d = t.decision; return d && t.board.length >= 3 && t.status !== 'result' && d.street === t.street && d.choices.length >= 5 }, 90000)
      await mark('table-detail', { board: ['#detail .board .card', -0.75, 0.5], seat: ['#detail .seat[title^="' + tables[0].decision.position + ':"]', 0.5, -0.36], decision: ['#detail .decision h2', 0.36, 0.5], choices: ['#detail .detail-side .unit', 0.68, 0.5], time: ['#detail .decision .facts', 0.93, 0.13] }); await shot('table-detail'); await page.keyboard.press('Escape')
    },
    async performance() { await play({ tables: 10, speed: 'max', seed: 612 }); await until((s) => s.session.state === 'running'); await tab('performance'); await wait(only ? 45000 : 60000); await shot('performance') },
    async history() { await tab('history'); await wait(1200); await shot('history') },
    async platform() { await calm(); await tab('platform'); await wait(400); await shot('platform') },
    async study() { await calm(); await tab('study'); await page.click('#st-start'); await until((s) => s.study.status === 'running', 60000); await wait(5000); await shot('study'); await page.click('#st-stop'); await until((s) => s.study.status === 'off') },
    async check() { await calm(); await tab('repair'); await page.click('#dg-run'); await until((s) => s.diagnostics.every((d) => d.status !== 'running')); await wait(600); await shot('check') },
    async 'pc-test'() { await calm(); await tab('repair'); await page.click('#pc-quick'); await until((s) => s.check.state === 'done', 240000); await wait(600); await page.locator('#pc-result').scrollIntoViewIfNeeded(); await shot('pc-test') },
    async emergency() { await play({ tables: 6, speed: 'normal', seed: 612 }); await until((s) => s.session.state === 'running' && s.tables.some((t) => t.board.length >= 3)); await page.click('#do-emergency'); await until((s) => s.session.state === 'emergency'); await wait(500); await shot('emergency'); await calm() },
    async 'missing-solver'() {
      await play({ tables: 6, speed: 'normal', seed: 612 }); await until((s) => s.session.state === 'running' && s.tables.some((t) => t.board.length >= 3)); fs.renameSync(solverFile, solverFile + '.away')
      try { await until((s) => s.session.state === 'paused'); await tab('repair'); await wait(800); await shot('missing-solver') } finally { fs.renameSync(solverFile + '.away', solverFile) }
    },
  }
  for (const [name, run] of Object.entries(scenes)) if (only ? only.split(',').includes(name) : IN_WINDOWS.includes(name) === windows) { const t = Date.now(); await run(); console.log(name + ' ' + ((Date.now() - t) / 1000).toFixed(1) + ' s') }
  await browser.close(); if (complaints.length) { console.log('The page complained: ' + complaints.join(' | ')); process.exitCode = 1 }
})().catch((e) => { console.error(e); process.exit(1) })
