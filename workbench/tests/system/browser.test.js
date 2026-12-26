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

/** Everything that the tables show, read from the page. where: the grid, the single table or the replay. */
const read = (page, where = '#grid article.table') => page.evaluate((where) => {
  const card = (c) => c.dataset.face === 'slot' ? null : c.dataset.face === 'back' ? 'back' : c.querySelector('b').textContent + c.querySelector('use').getAttribute('href').slice(3), text = (n) => n && !n.hidden ? n.textContent.replace(/[\u00a0\u202f]/g, ' ').replace(/\u2011/g, '-').replace(/\u2060/g, '').trim() : ''
  return [...document.querySelectorAll(where)].map((t) => ({
    name: text(t.querySelector('.table-name')), hand: text(t.querySelector('.table-hand')), board: [...t.querySelectorAll('.board .card')].map(card), pot: text(t.querySelector('.pot')), last: text(t.querySelector('footer .sentence')), took: text(t.querySelector('footer .took')),
    seats: [...t.querySelectorAll('.seat')].map((s) => ({ position: text(s.querySelector('.pos')), stack: text(s.querySelector('.stack')), cards: [...s.querySelectorAll('.card')].map(card), dealer: !s.querySelector('.dealer').hidden, word: text(s.querySelector('.word')), amount: text(s.querySelector('.amount')) })),
  }))
}, where)
/** The first raise of a round after the flop is a bet. */
const opens = (t, a) => a.street !== 'preflop' && t.actions.filter((x) => x.street === a.street && x.type === 'raise')[0] === a
/** The same, worked out from what the service says, without any code of the page. */
function expected(state, all = true) {
  const card = (c) => RANKS[c >> 2] + 'cdhs'[c & 3], inBB = (chips, bb) => { const tenths = Math.round(chips * 10 / bb); return (tenths >= 10000 ? String(Math.round(chips / bb)) : Math.floor(tenths / 10) + '.' + tenths % 10).replace(/\B(?=(\d{3})+(?!\d))/g, ',') }
  return state.tables.map((t) => {
    const bb = (x) => inBB(x, t.bb), place = (p) => { const x = t.tournament?.places?.find((o) => o.seat === p.seat); return x ? x.place + ({ 1: 'st', 2: 'nd', 3: 'rd' }[x.place] || 'th') : '' }, d = t.decision, won = t.result ? t.result.winners : [], act = d && { fold: 'folds', check: 'checks', call: (d.allIn ? 'calls all-in with ' : 'calls ') + inBB(d.paid, d.bb) + ' BB', raise: (d.allIn ? 'goes all-in to ' : d.street !== 'preflop' && d.choices.some((c) => c.type === 'check') ? 'bets ' : 'raises to ') + inBB(d.amount, d.bb) + ' BB' }[d.type]
    return {
      name: 'Table ' + t.id, hand: 'Hand ' + t.hand, board: Array.from({ length: 5 }, (_, i) => t.board[i] === undefined ? null : card(t.board[i])), pot: won.length === 1 ? t.seats[won[0].seat].position + ' wins ' + bb(won[0].amount) + ' BB' : won.length ? won.length + ' players win ' + bb(won.reduce((n, w) => n + w.amount, 0)) + ' BB' : 'Pot ' + bb(t.pot) + ' BB',
      last: d ? d.position + ' ' + act : 'No decision yet', took: d ? d.ms.toFixed(0).replace(/\B(?=(\d{3})+$)/g, ',') + ' ms' : '',
      seats: t.seats.map((p) => {
        const turn = p.seat === t.actor && !t.result, open = all || turn || (t.result && t.result.showdown && !p.folded), win = won.find((w) => w.seat === p.seat), mine = t.actions.filter((a) => a.seat === p.seat && a.street === t.street).pop(), bet = p.bet > 0 ? bb(p.bet) : ''
        const says = p.out ? ['out', place(p)] : win ? ['wins', bb(win.amount)] : p.folded ? ['folded', ''] : turn ? ['to act', bet] : p.allIn ? ['all-in', bet] : t.result ? ['', ''] : mine ? [{ check: 'checks', call: 'calls', raise: opens(t, mine) ? 'bets' : 'raises to' }[mine.type], bet] : bet ? [t.straddle && !/B$/.test(p.position) ? 'straddle' : 'blind', bet] : ['', '']
        return { position: p.position || 'Seat ' + (p.seat + 1), stack: p.out ? '' : bb(p.stack), cards: p.cards === null ? ['back', 'back'] : p.cards.length ? p.cards.map((c) => open ? card(c) : 'back') : [null, null], dealer: p.seat === t.dealer, word: says[0], amount: says[1] }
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
  test('ten tables show exactly what the service says, in all kinds of game, with open and with hidden cards', { timeout: 90000 }, async (t) => {
    const v = await visit(t), seen = new Set()
    for (const config of [{ mode: 'practice', stackBB: 25 }, { mode: 'tournament', stackBB: 12, seats: 6, blinds: 'rising', ante: 'big' }, { mode: 'cash', seats: 5, stacks: [20, 40, 60, 80, 100], straddle: true, rake: 5, rakeCap: 3 }]) {
      await play(v, { tables: 10, ...config }); assert.equal((await v.page.locator('#grid article.table').count()), 10)
      for (let i = 0; i < 6; i++) { await wait(350); for (const t of (await compare(v)).tables) { for (const p of t.seats) if (t.straddle && p.bet === t.straddle && t.actions.length === 0) seen.add('straddle'); seen.add(t.status === 'result' || t.result ? 'result' : t.street); if (t.result && t.result.showdown) seen.add('showdown'); if (t.seats.some((p) => p.out)) { seen.add('out'); if (t.tournament) assert.ok(t.tournament.places.length >= t.seats.filter((p) => p.out).length, 'everybody who is out has a place') } if (t.seats.some((p) => p.allIn)) seen.add('all-in') } }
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
    const rows = await page.$$eval('#detail .detail-side .choices li', (list) => list.map((l) => ({ name: l.querySelector('.name').textContent, value: l.querySelector('.value').textContent, chosen: l.hasAttribute('data-chosen') }))), size = (c) => (Math.round(c.amount * 10 / held.decision.bb) / 10).toFixed(1), twice = (c) => held.decision.choices.some((x) => x.type === 'raise' && x.amount !== c.amount && size(x) === size(c))      // two sizes that look the same have two decimals
    assert.equal(rows.length, held.decision.choices.length); held.decision.choices.forEach((c, i) => { assert.equal(rows[i].chosen, c.chosen); const ev = Math.abs(c.ev).toFixed(2); assert.equal(rows[i].value, (ev === '0.00' ? '' : c.ev > 0 ? '+' : '−') + ev); assert.ok(rows[i].name === { fold: 'Fold', check: 'Check', call: 'Call' }[c.type] || (c.type === 'raise' && rows[i].name.endsWith(' ' + (twice(c) ? (c.amount / held.decision.bb).toFixed(2) : size(c)))), rows[i].name) })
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

  // ---- new in 6.13

  const HERE = '#detail .detail-stage article.table', TURN = '#detail .seat-bar[data-turn]', set = (page, name, value) => page.locator('input[name="' + name + '"][value="' + value + '"]').evaluate((x) => x.click()), flip = (page, id) => page.locator('#' + id).evaluate((x) => x.click())
  const mine = (t) => t.actions.filter((a) => a.seat === 0), startAs = async (v, choices) => { await flip(v.page, 'you'); for (const [name, value] of Object.entries(choices)) await set(v.page, name, value); await v.page.click('#setup-start'); await v.page.waitForSelector(TURN, { timeout: 30000 }) }

  test('your own seat with the mouse: nothing of the others is shown, help, one action for each press, your decisions after the hand', { timeout: 90000 }, async (t) => {
    const v = await visit(t), { page, s } = v; await startAs(v, { mode: 'practice', seats: 3, stack: 25, speed: 'fast' })
    const pressed = new Map(), reviews = new Map(); let helped = 0, raised = 0
    for (let i = 0; i < 60 && (pressed.size < 6 || !helped || !raised || reviews.size < 3); i++) {
      const x = await s.state(), g = x.tables[0], [seen, n] = await page.evaluate(() => { const b = document.querySelector('section[aria-label="Your decisions"]'), l = b.querySelectorAll('.seen > li').length; return b.checkVisibility() && l ? [Number(/hand (\d+)/.exec(b.querySelector('h2').textContent)[1]), l] : [] })
      if (seen) reviews.set(seen, n); if (!g.turn) { await wait(30); i--; continue }
      assert.deepEqual(g.seats.slice(1).map((p) => p.cards), [null, null], 'the page never receives the cards of the others'); assert.equal(g.decision, null); assert.equal(g.seats[0].cards.length, 2)
      const got = await read(page, HERE), [want] = expected(x); if (got[0].hand === want.hand && (await s.state()).rev === x.rev) { assert.deepEqual(got[0].seats, want.seats); assert.deepEqual(got[0].board, want.board); assert.equal(got[0].pot, want.pot) }
      if (!helped) {
        await page.click('#detail button:has-text("What would the solver do?")'); const { hint } = (await s.until((y) => y.tables[0].turn && y.tables[0].turn.hint && y.tables[0].turn.hint.state === 'ready')).tables[0].turn
        await page.waitForSelector('section[aria-label="What the solver would do"] .choices li'); const rows = await page.$$eval('section[aria-label="What the solver would do"] .choices li', (l) => l.map((x) => [x.querySelector('.name').textContent, x.querySelector('.value').textContent, x.hasAttribute('data-chosen')]))
        assert.equal(rows.length, hint.choices.length); assert.equal(rows.filter((r) => r[2]).length, 1); hint.choices.forEach((c, n) => { assert.equal(rows[n][2], c.type === hint.type && c.amount === hint.amount); assert.equal(rows[n][1].replace(/[+\u2212-]/, ''), Math.abs(c.ev).toFixed(2)) }); helped++
      }
      // Fold only now and then; a raise with the size buttons; everything else twice as fast as anybody means it.
      const { hand, canCheck, canRaise, sizes } = g.turn, size = canRaise && sizes.find((z) => z.label !== 'all-in'), how = size && i % 3 === 1 ? 'raise' : !canCheck && i % 4 === 3 ? 'fold' : 'call'
      if (how === 'raise') { await page.click('#detail .sizes button >> nth=0'); await page.click('#detail .move.raise'); raised++ } else await page.locator('#detail .move.' + how).dblclick()
      pressed.set(hand, (pressed.get(hand) || 0) + 1); await s.until((y) => y.tables[0].hand !== hand || mine(y.tables[0]).length === pressed.get(hand), 5000)
    }
    assert.ok(pressed.size >= 6 && helped && raised, JSON.stringify([...pressed])); assert.ok(reviews.size >= 3, 'too few reviews: ' + [...reviews.keys()]); for (const [hand, n] of reviews) assert.equal(n, pressed.get(hand), 'decisions shown for hand ' + hand)
    // The page keeps the last review until there is a newer one.
    await shows(page, () => document.querySelectorAll('section[aria-label="Your decisions"] .seen > li').length > 0); assert.match(await page.locator('section[aria-label="Your decisions"]').innerText(), /Your decisions in hand \d+[^]*estimate/)
    await page.click('section[aria-label="Your decisions"] button:has-text("Look at this hand again")'); await page.waitForSelector('#p-history:not([hidden]) .player:not([hidden])'); assert.match(await page.locator('.player-head h2').innerText(), /hand \d/i)
    // Every hand holds exactly the actions that were pressed, no matter how often.
    const [{ id }] = (await s.get('/api/sessions')).sessions; for (const [hand, n] of pressed) { const r = await s.request('GET', '/api/replay?session=' + id + '&table=1&hand=' + hand); if (r.status === 200) assert.equal(r.json.frames.at(-1).actions.filter((a) => a.seat === 0).length, n, 'hand ' + hand) }
    await s.post('/api/session/stop'); await v.end()
  })

  test('your own seat with the keyboard: F, C, R and Enter; Esc is still the emergency stop', { timeout: 60000 }, async (t) => {
    const v = await visit(t), { page, s } = v; await startAs(v, { mode: 'cash', seats: 2, stack: 50, speed: 'max' }); const done = new Set()
    for (let i = 0; i < 40 && done.size < 3; i++) {
      const g = (await s.until((x) => x.tables[0].turn, 10000)).tables[0], { hand, canCheck, canRaise, minRaiseTo, maxRaiseTo } = g.turn, n = mine(g).length; await shows(page, () => document.querySelector('#detail .move.call').disabled === false)
      const what = canRaise && minRaiseTo + 100 < maxRaiseTo && !done.has('raise') ? 'raise' : !canCheck && done.has('call') ? 'fold' : 'call'; let act
      if (what === 'raise') {      // a whole number of big blinds, typed into the field
        const to = Math.ceil(minRaiseTo / 100) * 100 + 100; await page.keyboard.press('r'); assert.equal(await page.evaluate(() => document.activeElement.id), 'move-amount'); await page.keyboard.type(String(to / 100)); await page.keyboard.press('Enter'); act = ['raise', to]
      } else { await page.keyboard.press(what === 'fold' ? 'f' : 'c'); act = [what === 'fold' ? 'fold' : canCheck ? 'check' : 'call'] }
      const after = await s.until((x) => x.tables[0].hand !== hand || mine(x.tables[0]).length > n, 5000); if (after.tables[0].hand === hand) { const a = mine(after.tables[0])[n]; assert.equal(a.type, act[0]); if (act[1]) assert.equal(a.amount, act[1]); done.add(what) }
    }
    assert.deepEqual([...done].sort(), ['call', 'fold', 'raise']); await s.until((x) => x.tables[0].turn, 10000)
    await page.focus('#move-amount').catch(() => {}); const field = await page.evaluate(() => document.activeElement.id === 'move-amount'); await page.keyboard.press('Escape'); if (field) { assert.equal((await s.state()).session.state, 'running', 'the first Esc only leaves the field'); await page.keyboard.press('Escape') }
    await s.until((x) => x.session.state === 'emergency', 2000); await v.end()
  })

  test('a cash game with own stacks from the page: what was bought in and won stands beside the table', { timeout: 60000 }, async (t) => {
    const v = await visit(t), { page, s } = v; await set(page, 'mode', 'cash'); await set(page, 'tables', 1); await set(page, 'seats', 4); await set(page, 'speed', 'max'); await page.click('#more > summary'); await flip(page, 'stacks-on')
    for (const [i, x] of [20, 30, 40, 50].entries()) await page.locator('#stacks input').nth(i).fill(String(x)); await flip(page, 'straddle'); await page.fill('#rake', '5'); await page.fill('#rake-cap', '2'); await set(page, 'refill', 'always'); await page.click('#setup-start')
    const { config } = (await s.until((x) => x.session.state === 'running', 60000)).session; assert.deepEqual([config.mode, config.stacks, config.straddle, config.rake, config.rakeCap, config.refill], ['cash', [20, 30, 40, 50], true, 5, 2, 'always'])
    await s.until((x) => x.tables[0].hand > 12 && x.tables[0].cash.rake > 0); await s.post('/api/session/pause'); const g = (await s.until((x) => x.session.state === 'paused' && !x.solver.busy)).tables[0], bb = (x) => (Math.round(Math.abs(x) / 10) / 10).toFixed(1)
    const want = g.cash.seats.map((c) => [bb(c.boughtIn) + ' BB', (bb(c.result) === '0.0' ? '' : c.result > 0 ? '+' : '\u2212') + bb(c.result) + ' BB']); await shows(page, (h) => document.querySelector('#detail .table-hand').textContent === 'Hand ' + h, g.hand)
    const rows = async () => (await page.$$eval('#detail .accounts tbody tr', (l) => l.map((r) => [...r.querySelectorAll('td')].map((c) => c.textContent.replace(/[\u00a0\u202f]/g, ' '))))); for (let i = 0; ; i++) try { assert.deepEqual(await rows(), want); break } catch (e) { if (i > 30) throw e; await wait(50) }
    assert.match((await page.locator('#detail .accounts').innerText()).replace(/\s/g, ' '), new RegExp('Taken from the pots so far: ' + bb(g.cash.rake).replace('.', '\\.') + ' BB')); assert.equal(g.cash.seats.reduce((n, c) => n + c.result, 0), -g.cash.rake, 'what the players lost together went to the rake'); await v.end()
  })

  test('a tournament goes on after the app was closed, and can then be deleted', { timeout: 90000 }, async (t) => {
    const data = folder(), a = await visit(t, { data }); await set(a.page, 'mode', 'tournament'); await set(a.page, 'tables', 2); await set(a.page, 'stack', 100); await set(a.page, 'speed', 'max'); await a.page.click('#setup-start')
    await a.s.until((x) => x.session.state === 'running' && x.tables.every((g) => g.hand > 3), 60000); await a.s.post('/api/session/stop'); const old = await a.s.state(); await a.page.waitForSelector('#games:not([hidden]) #games-list li'); assert.match(await a.page.locator('#games-list li').first().innerText(), /Tournament[^]*2 tables, 8 players each/); await a.end()
    const b = await visit(t, { data }), { page, s } = b; await page.waitForSelector('#games:not([hidden]) #games-list li'); assert.equal(await page.locator('#games-list li').count(), 1); await page.click('#games-list button:has-text("Continue")'); const now = await s.until((x) => x.session.state === 'running', 60000); assert.equal(now.session.config.mode, 'tournament')
    const [{ id }] = (await s.get('/api/sessions')).sessions; await s.until((x) => x.tables.every((g, i) => g.hand > old.tables[i].hand + 1)); await s.post('/api/session/stop')
    // A hand that Stop cut off is dealt again: the same cards, the same chips before it.
    for (const g of old.tables) { const cut = g.actor >= 0, r = await s.get('/api/replay?session=' + id + '&table=' + g.id + '&hand=' + (g.hand + (cut ? 0 : 1))), [first] = r.frames; if (cut) assert.deepEqual(first.seats.map((p) => [p.cards, p.stack + p.total]), g.seats.map((p) => [p.cards, p.stack + p.total])); assert.equal(first.seats.reduce((n, p) => n + p.stack + p.total, 0), 80000) }
    await page.waitForSelector('#games-list li'); await page.click('#games-list button:has-text("Delete")'); await page.click('#games-list .asking button.go, #games-list .asking button:has-text("Delete")'); await shows(page, () => document.querySelector('#games').hidden || !document.querySelector('#games-list li')); assert.deepEqual((await s.get('/api/saves')).saves, []); await b.end()
  })

  test('choices saved under a name come back, also after a restart', { timeout: 60000 }, async (t) => {
    const data = folder(), a = await visit(t, { data }); await set(a.page, 'mode', 'tournament'); await set(a.page, 'seats', 6); await a.page.click('#more > summary'); await set(a.page, 'blinds', 'own'); await set(a.page, 'payouts', 'own'); await a.page.fill('#stack-own', '40')
    const shown = (page) => page.evaluate(() => ({ mode: document.querySelector('input[name=mode]:checked').value, seats: document.querySelector('input[name=seats]:checked').value, blinds: document.querySelector('input[name=blinds]:checked').value, payouts: document.querySelector('input[name=payouts]:checked').value, stack: document.querySelector('#stack-own').value, levels: [...document.querySelectorAll('#level-rows input')].map((x) => x.value), prizes: [...document.querySelectorAll('#prizes input')].map((x) => x.value).filter(Boolean) })), before = await shown(a.page)
    assert.ok(before.levels.length >= 8 && before.prizes.length >= 2, JSON.stringify(before)); await a.page.click('#save-ask'); await a.page.fill('#save-name', 'Sunday "final" \u00e4'); await a.page.click('#save-yes'); await shows(a.page, () => /Saved as/.test(document.querySelector('#save-done').textContent)); await a.end()
    const b = await visit(t, { data }), { page, s } = b; await page.waitForSelector('#profiles:not([hidden])'); await set(page, 'mode', 'practice'); await page.selectOption('#profile', 'Sunday "final" \u00e4'); assert.deepEqual(await shown(page), before)
    await page.click('#setup-start'); const { config } = (await s.until((x) => x.session.state === 'checking' || x.session.state === 'running')).session; assert.deepEqual([config.mode, config.seats, config.blinds, config.stackBB, config.levels.length], ['tournament', 6, 'own', 40, before.levels.length / 4]); assert.deepEqual(config.prizes.map(String), before.prizes); await b.end()
  })

  test('replay: every step shows exactly what the service kept, from this session and from an earlier one', { timeout: 90000 }, async (t) => {
    const data = folder(), a = await visit(t, { data }); await play(a, { tables: 2, seats: 6, stackBB: 40, mode: 'cash', straddle: true }); await a.s.until((x) => x.session.totals.hands >= 8); await a.s.post('/api/session/stop'); await a.end()
    const v = await visit(t, { data }), { page, s } = v; await play(v, { tables: 2, seats: 3 }); await s.until((x) => x.session.totals.hands >= 6); await s.post('/api/session/stop'); const { sessions } = await s.get('/api/sessions'); assert.equal(sessions.length, 2); await page.click('#t-history'); await set(page, 'history-view', 'replay')
    for (const x of sessions) {
      await page.selectOption('#replay-session', x.id); const { hands, total } = await s.get('/api/hands?session=' + x.id + '&limit=50'); await shows(page, (n) => document.querySelectorAll('.replay .hand').length === n, Math.min(50, total)); assert.ok(total >= 6)
      const h = hands[x === sessions[0] ? 1 : 2], r = await s.get('/api/replay?session=' + x.id + '&table=' + h.table + '&hand=' + h.hand); await page.locator('.replay .hand').nth(hands.indexOf(h)).click(); await shows(page, (title) => !document.querySelector('.replay').hasAttribute('aria-busy') && document.querySelector('.player-head h2').textContent === title, r.title)      // the hand before stays until the new one is there, and in two sessions they can have the same title
      for (const [i, f] of r.frames.entries()) {
        const [got] = await read(page, '.player article.table'), [want] = expected({ tables: [f] }); assert.deepEqual([got.board, got.pot, got.seats], [want.board, want.pot, want.seats], 'step ' + (i + 1)); assert.equal((await page.locator('.player .note').innerText()).replace(/[\u00a0\u202f]/g, ' '), f.note.replace(/[\u00a0\u202f]/g, ' '))
        assert.ok(f.seats.every((p) => p.cards === null || p.cards.length === 2 || p.cards.length === 0)); if (i === r.frames.length - 1) assert.equal(await page.getAttribute('#replay-next', 'aria-disabled'), 'true'); else if (i % 2) await page.keyboard.press('ArrowRight'); else await page.click('#replay-next')
      }
      assert.match(await page.locator('.player .hint').first().innerText(), new RegExp('Step ' + r.frames.length + ' of ' + r.frames.length)); assert.ok(r.frames.length > 3)
    }
    await v.end()
  })
})
