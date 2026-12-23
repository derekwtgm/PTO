'use strict'
// The dashboard in a real browser (Chromium) with the complete service and the real solver. What stands on the page is
// compared with what the service says about the tables, every button is pressed, and the page may talk to nobody else.
//   EMW_APP=<built app folder> node --test tests/system/browser.test.js
const { describe, test, before, after } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path')
const { chromium } = require('playwright')
const { Service } = require('./service.js')

const APP = process.env.EMW_APP; if (!APP) throw new Error('EMW_APP must name a built app folder (tools/tree.js linux <folder>).')
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A']
let browser, places = []
before(async () => { browser = await chromium.launch() })
after(async () => { await browser.close(); for (const p of places) fs.rmSync(p, { recursive: true, force: true }) })
const folder = () => { const p = fs.mkdtempSync(path.join(os.tmpdir(), 'emw-browser-')); places.push(p); return p }

/** A service of its own with a window of its own. trouble: everything the page did wrong. Both are gone after the test, also after a failed one. */
async function visit(t, { data = folder(), app = APP, size = { width: 1440, height: 900 } } = {}) {
  const s = new Service(app, { data }); t.after(async () => { v.away = true; for (const p of v.windows) await p.context().close().catch(() => {}); for (const x of [s, v.s]) if (x.child && !x.over) x.child.kill('SIGKILL') })
  const v = { s, data, trouble: [], windows: [] }; await s.start(); await s.until((x) => x.solver.status === 'ready'); const own = 'http://127.0.0.1:' + s.port + '/'
  v.open = async (hash = '#' + s.token) => {
    const page = await (await browser.newContext({ viewport: size, acceptDownloads: true })).newPage(); v.windows.push(page)
    page.on('pageerror', (e) => v.trouble.push('error: ' + e.message)); page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !v.away) v.trouble.push(m.type() + ': ' + m.text()) })
    page.on('request', (r) => { if (!r.url().startsWith(own) && !/^(data|blob|about):/.test(r.url())) v.trouble.push('a request to ' + r.url()) })
    await page.goto(own + hash); return page
  }
  v.page = await v.open()
  v.end = async () => { v.away = true; for (const p of v.windows) await p.context().close(); if (!s.over) await s.quit(); assert.deepEqual(v.trouble, []) }
  return v
}
const play = async (v, config) => { await v.s.post('/api/session/start', { config: { tables: 2, mode: 'practice', seats: 8, stackBB: 25, speed: 'max', blinds: 'fixed', payouts: 'winner', seed: null, ...config } }); return v.s.until((x) => x.session.state === 'running', 60000) }
const decisions = async (v) => (await v.s.state()).session.totals.decisions
/** Waits until the page shows what `fits` asks for. */
const shows = (page, fits, arg, ms = 8000) => page.waitForFunction(fits, arg, { timeout: ms, polling: 50 })

/** Everything the ten tables show, read from the page. */
const read = (page) => page.evaluate(() => {
  const card = (c) => c.dataset.face === 'slot' ? null : c.dataset.face === 'back' ? 'back' : c.querySelector('b').textContent + c.querySelector('use').getAttribute('href').slice(3), text = (n) => n && !n.hidden ? n.textContent.replace(/[\u00a0\u202f]/g, ' ').replace(/\u2011/g, '-').replace(/\u2060/g, '').trim() : ''
  return [...document.querySelectorAll('#grid article.table')].map((t) => ({
    name: text(t.querySelector('.table-name')), hand: text(t.querySelector('.table-hand')), board: [...t.querySelectorAll('.board .card')].map(card), pot: text(t.querySelector('.pot')), last: text(t.querySelector('footer .sentence')), took: text(t.querySelector('footer .took')),
    seats: [...t.querySelectorAll('.seat')].map((s) => ({ position: text(s.querySelector('.pos')), stack: text(s.querySelector('.stack')), cards: [...s.querySelectorAll('.card')].map(card), dealer: !s.querySelector('.dealer').hidden, word: text(s.querySelector('.word')), amount: text(s.querySelector('.amount')) })),
  }))
})
/** The first raise of a round after the flop is a bet. */
const opens = (t, a) => a.street !== 'preflop' && t.actions.filter((x) => x.street === a.street && x.type === 'raise')[0] === a
/** The same, worked out from what the service says, without any code of the page. */
function expected(state, all = true) {
  const card = (c) => RANKS[c >> 2] + 'cdhs'[c & 3], inBB = (chips, bb) => { const tenths = Math.round(chips * 10 / bb); return (tenths >= 10000 ? String(Math.round(chips / bb)) : Math.floor(tenths / 10) + '.' + tenths % 10).replace(/\B(?=(\d{3})+(?!\d))/g, ',') }
  return state.tables.map((t) => {
    const bb = (x) => inBB(x, t.bb), d = t.decision, won = t.result ? t.result.winners : [], act = d && { fold: 'folds', check: 'checks', call: (d.allIn ? 'calls all-in with ' : 'calls ') + inBB(d.paid, d.bb) + ' BB', raise: (d.allIn ? 'goes all-in to ' : d.street !== 'preflop' && d.choices.some((c) => c.type === 'check') ? 'bets ' : 'raises to ') + inBB(d.amount, d.bb) + ' BB' }[d.type]
    return {
      name: 'Table ' + t.id, hand: 'Hand ' + t.hand, board: Array.from({ length: 5 }, (_, i) => t.board[i] === undefined ? null : card(t.board[i])), pot: won.length === 1 ? t.seats[won[0].seat].position + ' wins ' + bb(won[0].amount) + ' BB' : won.length ? won.length + ' players win ' + bb(won.reduce((n, w) => n + w.amount, 0)) + ' BB' : 'Pot ' + bb(t.pot) + ' BB',
      last: d ? d.position + ' ' + act : 'No decision yet', took: d ? d.ms.toFixed(0) + ' ms' : '',
      seats: t.seats.map((p) => {
        const turn = p.seat === t.actor && !t.result, open = all || turn || (t.result && t.result.showdown && !p.folded), win = won.find((w) => w.seat === p.seat), mine = t.actions.filter((a) => a.seat === p.seat && a.street === t.street).pop(), bet = p.bet > 0 ? bb(p.bet) : ''
        const says = p.out ? ['out', ''] : win ? ['wins', bb(win.amount)] : p.folded ? ['folded', ''] : turn ? ['to act', bet] : p.allIn ? ['all-in', bet] : t.result ? ['', ''] : mine ? [{ check: 'checks', call: 'calls', raise: opens(t, mine) ? 'bets' : 'raises to' }[mine.type], bet] : bet ? ['blind', bet] : ['', '']
        return { position: p.position || 'Seat ' + (p.seat + 1), stack: p.out ? '' : bb(p.stack), cards: p.cards.length ? p.cards.map((c) => open ? card(c) : 'back') : [null, null], dealer: p.seat === t.dealer, word: says[0], amount: says[1] }
      }),
    }
  })
}
/** Pauses, waits until the page has caught up and compares all tables; then goes on. */
async function compare(v, all = true) {
  await v.s.post('/api/session/pause'); const state = await v.s.until((x) => x.session.state === 'paused' && !x.solver.busy, 1000), want = expected(state, all)
  let got; for (let i = 0; i < 40; i++) { got = await read(v.page); try { assert.deepEqual(got, want); break } catch (e) { if (i === 39) throw e; await wait(50) } }
  await v.s.post('/api/session/resume'); return state
}

describe('dashboard', { concurrency: 3, timeout: 180000 }, () => {
  test('ten tables show exactly what the service says, in practice and in a tournament, with open and with hidden cards', { timeout: 60000 }, async (t) => {
    const v = await visit(t), seen = new Set()
    for (const config of [{ mode: 'practice', stackBB: 25 }, { mode: 'tournament', stackBB: 12, seats: 6, blinds: 'rising' }]) {
      await play(v, { tables: 10, ...config }); assert.equal((await v.page.locator('#grid article.table').count()), 10)
      for (let i = 0; i < 8; i++) { await wait(350); for (const t of (await compare(v)).tables) { seen.add(t.status === 'result' || t.result ? 'result' : t.street); if (t.result && t.result.showdown) seen.add('showdown'); if (t.seats.some((p) => p.out)) seen.add('out'); if (t.seats.some((p) => p.allIn)) seen.add('all-in') } }
      // Without "Show all cards" only the player whose turn it is and a showdown are open; the page must not even contain the rest.
      await v.page.locator('#show-cards').evaluate((box) => box.click()); await v.s.until((x) => x.settings.showCards === false)
      for (let i = 0; i < 3; i++) { await wait(300); await compare(v, false) }
      await v.page.locator('#show-cards').evaluate((box) => box.click()); await v.s.until((x) => x.settings.showCards === true); await v.s.post('/api/session/stop')
    }
    for (const x of ['preflop', 'flop', 'all-in']) assert.ok(seen.has(x), 'never seen: ' + x + ', only ' + [...seen]); await v.end()
  })

  test('Start, Pause, Resume, Stop and the emergency stop, with the mouse and with the Esc key', { timeout: 60000 }, async (t) => {
    const v = await visit(t), { page, s } = v, can = async () => Object.fromEntries(await Promise.all(['start', 'pause', 'resume', 'stop', 'emergency'].map(async (x) => [x, await page.locator('#do-' + x).isEnabled()])))
    await shows(page, () => !document.querySelector('#do-start').disabled); assert.deepEqual(await can(), { start: true, pause: false, resume: false, stop: false, emergency: true })
    await page.locator('input[name=tables][value="4"]').evaluate((x) => x.click()); await page.click('#do-start')
    const first = await s.until((x) => x.session.state === 'checking'); assert.equal(first.session.step.open, 1, 'one table is checked first'); assert.equal(first.tables.filter((t) => t.hand).length, 1)
    await s.until((x) => x.session.state === 'running', 60000); await shows(page, () => !document.querySelector('#do-pause').disabled); assert.deepEqual(await can(), { start: false, pause: true, resume: false, stop: true, emergency: true })

    await page.click('#do-pause'); await s.until((x) => x.session.state === 'paused'); const still = await decisions(v); await shows(page, () => !document.querySelector('#do-resume').disabled)
    assert.deepEqual(await can(), { start: false, pause: false, resume: true, stop: true, emergency: true }); await wait(1200); assert.equal(await decisions(v), still, 'nothing is decided while paused')
    assert.match(await page.locator('#notes').innerText(), /You pressed Pause/)
    await page.click('#do-resume'); await s.until((x) => x.session.totals.decisions > still + 3)

    await page.click('#do-emergency'); let x = await s.until((y) => y.session.state === 'emergency' && !y.solver.busy, 1500); const stopped = x.session.totals.decisions
    await shows(page, () => [...document.querySelectorAll('#notes button')].some((b) => b.textContent === 'Reset')); assert.deepEqual(await can(), { start: false, pause: false, resume: false, stop: false, emergency: false }); await wait(1200); assert.equal(await decisions(v), stopped, 'nothing is decided after the emergency stop')
    await assert.rejects(s.post('/api/session/resume')); await page.click('#notes button:has-text("Reset")'); await s.until((y) => y.session.can.start); await shows(page, () => !document.querySelector('#do-start').disabled)

    await page.click('#do-start'); await s.until((y) => y.session.state === 'running', 60000); await page.keyboard.press('Escape'); x = await s.until((y) => y.session.state === 'emergency', 1500); await shows(page, () => [...document.querySelectorAll('#notes button')].some((b) => b.textContent === 'Reset'))
    await page.click('#notes button:has-text("Reset")'); await s.until((y) => y.session.can.start); await shows(page, () => !document.querySelector('#do-start').disabled); await page.click('#do-start'); await s.until((y) => y.session.state === 'running', 60000)
    await page.click('#do-stop'); await s.until((y) => y.session.state === 'stopped' || y.session.state === 'idle'); await page.waitForSelector('#setup:not([hidden])'); assert.match(await page.locator('#last-text').innerText(), /\d/); await v.end()
  })

  test('one table in detail: the values of the choices, Hold for this table only, Continue', { timeout: 60000 }, async (t) => {
    const v = await visit(t), { page, s } = v; await play(v, { tables: 4, speed: 'normal' }); await page.locator('#grid .table-name').nth(1).click(); await page.waitForSelector('#detail .detail-side .choices li')
    await page.click('#detail .detail-side button:has-text("Hold this table")'); await s.until((x) => x.tables[1].status === 'held'); const a = await s.state(), held = a.tables[1]
    await shows(page, () => /on hold/i.test(document.querySelector('#detail').innerText)); await wait(400)
    // The list shows every choice of the solver with its value, the chosen one marked.
    const rows = await page.$$eval('#detail .detail-side .choices li', (list) => list.map((l) => ({ name: l.querySelector('.name').textContent, value: l.querySelector('.value').textContent, chosen: l.hasAttribute('data-chosen') }))), size = (c) => (Math.round(c.amount * 10 / held.decision.bb) / 10).toFixed(1)
    assert.equal(rows.length, held.decision.choices.length); held.decision.choices.forEach((c, i) => { assert.equal(rows[i].chosen, c.chosen); const ev = Math.abs(c.ev).toFixed(2); assert.equal(rows[i].value, (ev === '0.00' ? '' : c.ev > 0 ? '+' : '−') + ev); assert.ok(rows[i].name === { fold: 'Fold', check: 'Check', call: 'Call' }[c.type] || (c.type === 'raise' && rows[i].name.endsWith(' ' + size(c))), rows[i].name) })
    await wait(1500); const b = await s.state(); assert.equal(b.tables[1].stats.decisions, a.tables[1].stats.decisions, 'the held table stands still'); for (const i of [0, 2, 3]) assert.ok(b.tables[i].stats.decisions > a.tables[i].stats.decisions, 'table ' + (i + 1) + ' goes on')
    await page.click('#detail .detail-side button:has-text("Continue")'); await s.until((x) => x.tables[1].status !== 'held' && x.tables[1].stats.decisions > a.tables[1].stats.decisions)
    // Esc closes the detail first; only the next Esc is the emergency stop.
    await page.keyboard.press('Escape'); await page.waitForSelector('#grid:not([hidden])'); assert.equal((await s.state()).session.state, 'running'); await page.keyboard.press('Escape'); await s.until((x) => x.session.state === 'emergency'); await v.end()
  })

  test('the page can be loaded again and opened twice; without any page play pauses by itself', { timeout: 60000 }, async (t) => {
    const v = await visit(t), { page, s } = v; await play(v, { tables: 2 }); assert.equal(await page.evaluate(() => location.hash), '', 'the key does not stay in the address')
    await page.reload(); await page.waitForSelector('#grid article.table'); assert.equal((await s.state()).session.state, 'running', 'loading the page again does not interrupt play')
    const second = await v.open(); await second.waitForSelector('#grid article.table'); await page.context().close(); const n = await decisions(v); await wait(7000); assert.equal((await s.state()).session.state, 'running', 'one page is enough'); assert.ok(await decisions(v) > n)
    const closed = Date.now(); await second.context().close(); const x = await s.until((y) => y.session.state === 'paused', 12000), took = Date.now() - closed; assert.equal(x.session.reason.code, 'dashboard-closed'); assert.ok(took > 2000 && took < 9000, took + ' ms')
    v.windows.length = 0; const third = await v.open(); await third.waitForSelector('#notes .message'); assert.match(await third.locator('#notes').innerText(), /Resume/); await third.click('#do-resume'); await s.until((y) => y.session.state === 'running'); await v.end()
  })

  test('the solver file disappears while playing: play pauses, the page says why, and play goes on after the repair', { timeout: 60000 }, async (t) => {
    const app = path.join(folder(), 'app'); fs.cpSync(APP, app, { recursive: true, verbatimSymlinks: true }); const file = path.join(app, 'solver', 'mwcli'), v = await visit(t, { app }), { page, s } = v
    await play(v, { tables: 6 }); fs.renameSync(file, file + '.away'); const x = await s.until((y) => y.session.state === 'paused'); assert.equal(x.session.reason.code, 'solver-missing'); assert.equal(x.solver.status, 'missing')
    await shows(page, () => /solver program is missing/i.test(document.querySelector('#notes').innerText)); await page.click('#notes button:has-text("Check & repair")'); await page.waitForSelector('#p-repair:not([hidden])')
    for (const y of x.diagnostics.filter((d) => ['solver', 'solver-answer'].includes(d.id))) assert.notEqual(y.status, 'ok', '"' + y.label + '" must not be fine without the solver')
    fs.renameSync(file + '.away', file); await page.click('#dg-run'); await s.until((y) => y.solver.status === 'ready' && y.session.can.resume); const n = await decisions(v); await shows(page, () => !document.querySelector('#do-resume').disabled); await page.click('#do-resume'); await s.until((y) => y.session.totals.decisions > n + 5); await v.end()
  })

  test('the history: the newest decisions on the page, and complete files with every decision', { timeout: 60000 }, async (t) => {
    const v = await visit(t), { page, s } = v; await play(v, { tables: 2 }); await s.until((x) => x.session.totals.hands >= 6); await s.post('/api/session/stop'); const { session } = await s.state(); await page.click('#t-history'); await page.waitForSelector('#p-history tbody tr')
    const save = async (words) => { const [d] = await Promise.all([page.waitForEvent('download'), page.click('#p-history button:has-text("' + words + '")')]), file = path.join(v.data, 'saved-' + d.suggestedFilename()); await d.saveAs(file); return { name: d.suggestedFilename(), text: fs.readFileSync(file, 'utf8') } }
    const names = await page.$$eval('#p-history .toolbar button', (list) => list.map((b) => b.textContent.trim())), csv = await save(names.find((n) => /csv|excel|table/i.test(n))), json = await save(names.find((n) => /json/i.test(n)))
    assert.match(csv.name, /\.csv$/); assert.match(json.name, /\.json$/); const list = JSON.parse(json.text); assert.equal(csv.text.trim().split(/\r?\n/).length, session.totals.decisions + 1); assert.equal(list.decisions.length, session.totals.decisions); await v.end()
  })

  test('the choices of the last session are there again after a restart', { timeout: 60000 }, async (t) => {
    const data = folder(), a = await visit(t, { data }), set = (page, name, value) => page.locator('input[name="' + name + '"][value="' + value + '"]').evaluate((x) => x.click())
    await set(a.page, 'tables', 6); await set(a.page, 'mode', 'tournament'); await set(a.page, 'seats', 6); await set(a.page, 'stack', 50); await set(a.page, 'speed', 'fast'); await set(a.page, 'blinds', 'rising'); await set(a.page, 'payouts', 'top3'); await a.page.click('#setup-start')
    await a.s.until((x) => x.session.state === 'checking'); await a.end(); const b = await visit(t, { data }); await shows(b.page, () => !document.querySelector('#do-start').disabled)
    const now = await b.page.evaluate(() => Object.fromEntries(['tables', 'mode', 'seats', 'stack', 'speed', 'blinds', 'payouts'].map((n) => [n, document.querySelector('input[name="' + n + '"]:checked')?.value]))); assert.deepEqual(now, { tables: '6', mode: 'tournament', seats: '6', stack: '50', speed: 'fast', blinds: 'rising', payouts: 'top3' })
    assert.equal((await b.s.state()).session.state, 'idle', 'nothing plays before Start is pressed'); await b.end()
  })

  test('the service is gone and comes back at the same address: the page says so and connects again by itself', { timeout: 60000 }, async (t) => {
    const v = await visit(t), { page, s } = v; await play(v, { tables: 2 }); v.away = true; s.child.kill('SIGKILL'); await s.exited
    await shows(page, () => /connection to the app is interrupted/i.test(document.querySelector('#notes').innerText)); assert.equal(await page.locator('#do-start').isDisabled(), true)
    const again = v.s = new Service(APP, { data: v.data }); again.token = s.token; await again.start({ port: s.port, restarted: 1 }); await again.until((x) => x.solver.status === 'ready'); await shows(page, () => document.documentElement.dataset.link === 'on', null, 12000)
    assert.equal((await again.state()).session.state, 'idle', 'nothing starts by itself'); await shows(page, () => !document.querySelector('#do-start').disabled); await page.click('#do-start'); await again.until((x) => x.session.state === 'running', 60000); await again.quit()
  })

  test('without the right key the page shows nothing', { timeout: 60000 }, async (t) => {
    const v = await visit(t); v.away = true; const wrong = await v.open('#' + 'cd'.repeat(32)); await wrong.waitForSelector('#away:not([hidden])'); assert.match(await wrong.locator('#away').innerText(), /earlier start/); const none = await v.open('#'); await none.waitForSelector('#away:not([hidden])'); assert.equal(await none.locator('#grid article.table').count(), 0)
    for (const p of [wrong, none]) assert.equal(await p.locator('#do-emergency').isDisabled(), true); await v.end()
  })

  test('everything can be done with the keyboard', { timeout: 60000 }, async (t) => {
    const v = await visit(t), { page, s } = v, at = () => page.evaluate(() => { const a = document.activeElement; return a.id || a.getAttribute('name') + '=' + a.value }); await shows(page, () => !document.querySelector('#do-start').disabled)
    const seen = []; for (let i = 0; i < 40 && !seen.includes('setup-start'); i++) { await page.keyboard.press('Tab'); seen.push(await at()) }
    for (const id of ['do-start', 'do-emergency', 't-play', 'setup-start']) assert.ok(seen.includes(id), id + ' cannot be reached: ' + seen); assert.ok(seen.some((x) => x.startsWith('tables=')))
    await page.keyboard.press('Enter'); await s.until((x) => x.session.state === 'checking'); await page.focus('#t-play'); await page.keyboard.press('ArrowRight'); assert.equal(await at(), 't-performance'); await page.waitForSelector('#p-performance:not([hidden])'); await v.end()
  })
})
