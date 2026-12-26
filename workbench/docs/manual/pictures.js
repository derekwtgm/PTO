'use strict'
// Takes the pictures of the dashboard for the manual from the running program: real tables, real solver, real messages.
//   node docs/manual/pictures.js <program folder> [scene,scene...]            starts the Linux program (tools/tree.js linux) with an empty data folder, and ends it
//   node docs/manual/pictures.js <dashboard address with #token> <program folder> <solver file> [scene,scene...]            a program that runs already, only for this
// Three scenes show the check of the program files, which only the Windows program has: windows-pictures.sh takes them. They stop play and remove the solver file (it is put back).
// No scene waits for one special answer of the solver: it looks for a hand that fits, and says what it has not found.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path')
const { chromium } = require('playwright')

const args = process.argv.slice(2), alone = args.length > 0 && !args[0].startsWith('http'), [given, program, solverFile, only] = alone ? [null, args[0], path.join(args[0], 'app/solver/mwcli'), args[1]] : args, OUT = path.join(__dirname, 'pictures')
if (!program || !solverFile || !fs.existsSync(solverFile)) { console.error('node docs/manual/pictures.js <program folder> [scenes]   or   <address> <program folder> <solver file> [scenes]'); process.exit(2) }
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), marksFile = path.join(OUT, 'marks.json'), marks = () => fs.existsSync(marksFile) ? JSON.parse(fs.readFileSync(marksFile, 'utf8')) : {}
const SIZE = { width: 1440, height: 900 }, IN_WINDOWS = ['check', 'pc-test', 'missing-solver'], windows = fs.existsSync(path.join(program, 'EightMax Workbench.exe')), LONG = 600000
const PRIZES_15 = [28, 17, 12, 9, 7, 5.5, 4.5, 3.5, 2.5, 2.5, 2, 2, 1.5, 1.5, 1.5]

/** The program with empty data, started the way the launcher does it. */
async function startProgram() {
  const { Service } = require('../../tests/system/service.js'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'emw-pictures-')), s = new Service(path.resolve(program, 'app'), { data }); await s.start()
  const end = async () => { if (!s.over) await s.quit().catch(() => {}); fs.rmSync(data, { recursive: true, force: true }) }
  process.on('SIGTERM', () => { s.child.kill('SIGKILL'); try { fs.rmSync(data, { recursive: true, force: true, maxRetries: 5 }) } catch { /* only a folder in the temporary place */ } process.exit(1) }); return { address: 'http://127.0.0.1:' + s.port + '/#' + s.token, end }
}

async function main() {
  const [load] = os.loadavg(), has = os.cpus().length; if (load > has) console.log('This computer is busy: load ' + load.toFixed(1) + ' with ' + has + ' processors. Everything takes longer then, and pictures can show answers that came too late. Better wait until it is quiet.')
  const own = alone ? await startProgram() : null, address = own ? own.address : given
  try { await take(address) } finally { if (own) await own.end() }
}

async function take(address) {
  const browser = await chromium.launch(), page = await browser.newPage({ viewport: SIZE, deviceScaleFactor: 2 }), complaints = [], late = new Map(), token = new URL(address).hash.slice(1), origin = new URL(address).origin; let size = SIZE
  page.on('pageerror', (e) => complaints.push(e.message)); page.on('console', (m) => { const from = (m.location().url || '').split('#')[0]; if (m.type() === 'error' && !(/ERR_CONNECTION_REFUSED/.test(m.text()) && from && !from.startsWith(origin))) complaints.push(m.text() + ' ' + from) })      // the page inside Solver study asks its own server once more while it is being closed
  // The app asks for digits of equal width. Segoe UI on Windows changes only the digits, the Inter of this computer also the hyphen in "all-in".
  const fresh = async () => { await page.goto('about:blank'); await page.goto(address); await page.evaluate(() => { document.body.style.fontVariantNumeric = 'normal' }) }; await fresh()
  const ask = (method, where, body) => page.request.fetch(origin + where, { method, headers: { Authorization: 'Bearer ' + token }, data: body, timeout: 120000 })
  const api = async (method, where, body) => { const j = await (await ask(method, where, body)).json(); if (!j.ok) throw new Error(where + ': ' + j.message); return j }
  const state = () => api('GET', '/api/state'); let released = 0, turns = 0
  /**
   * Waits for something. A table that waits because its answers came too late on a busy computer goes on, as if somebody had pressed "Try again" (and "Resume", when all of them wait).
   * One after the other, two seconds apart: all at once they would only make each other late again, above all on the river between two players, which takes the most work.
   */
  const until = async (fits, ms = 60000) => {
    for (const end = Date.now() + ms; ; await wait(100)) {
      const s = await state(); if (fits(s)) return s; if (Date.now() > end) throw new Error('This did not come in ' + ms / 1000 + ' s: ' + fits + '. The app says: ' + s.session.text + ', ' + JSON.stringify(s.session.totals))
      const late = s.tables.filter((t) => t.held?.code === 'too-slow'), stopped = s.session.state === 'paused' && ['check-failed', 'all-held'].includes(s.session.reason?.code)
      if (!late.length || Date.now() < released + 2000 || !(stopped || s.session.state === 'running')) continue
      released = Date.now(); await api('POST', '/api/table/release', { table: late[turns++ % late.length].id }).catch(() => {}); if (stopped) await api('POST', '/api/session/resume').catch(() => {})
    }
  }
  const tab = (id) => page.click('#t-' + id), view = async (width, height) => { size = { width, height }; await page.setViewportSize(size); await wait(200) }
  const box = async (selector) => { const b = await page.locator(selector).first().boundingBox(); if (!b) throw new Error('Nothing to see: ' + selector); return b }
  /** The part of the window with all these things in it and a little room around them. */
  const around = async (selectors, room = 12) => {
    const all = []; for (const s of [selectors].flat()) all.push(await box(s))
    const x = Math.max(0, Math.floor(Math.min(...all.map((b) => b.x)) - room)), y = Math.max(0, Math.floor(Math.min(...all.map((b) => b.y)) - room)), right = Math.min(size.width, Math.ceil(Math.max(...all.map((b) => b.x + b.width)) + room)), low = Math.min(size.height, Math.ceil(Math.max(...all.map((b) => b.y + b.height)) + room))
    return { x, y, width: right - x, height: low - y }
  }
  /**
   * A list that scrolls, and a part cut out of the page, can begin or end in the middle of a line. In the picture such a line is left out: something small as a whole, of a longer text the lines that do not fit.
   * part: the clip of the picture; null: everything is there again.
   */
  const leaveOutHalfLines = (part) => page.evaluate((part) => {
    for (const x of document.querySelectorAll('[data-half]')) { x.style.visibility = x.style.clipPath = ''; x.removeAttribute('data-half') } if (!part) return
    const known = new Map([[document.body, [part.y, part.y + part.height]]]), edges = (p) => {
      if (!known.has(p)) { const [high, low] = edges(p.parentElement), top = p.getBoundingClientRect().top + p.clientTop, scrolls = p.scrollHeight > p.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(p).overflowY); known.set(p, scrolls ? [Math.max(high, top), Math.min(low, top + p.clientHeight)] : [high, low]) }
      return known.get(p)
    }
    for (const x of document.body.querySelectorAll('*')) {
      const box = x.getBoundingClientRect(), [high, low] = edges(x.parentElement), under = (b) => b.top < low && b.bottom > low + 1, above = (b) => b.bottom > high && b.top < high - 1; if ((!under(box) && !above(box)) || !x.checkVisibility({ checkVisibilityCSS: true })) continue
      if (box.height <= 64) { x.style.visibility = 'hidden'; x.style.clipPath = 'inset(100%)'; x.setAttribute('data-half', ''); continue }      // clipped too: an icon in it can have a visibility of its own
      const lines = [...x.childNodes].filter((c) => c.nodeType === 3 && c.data.trim()).flatMap((c) => { const r = document.createRange(); r.selectNodeContents(c); return [...r.getClientRects()] }), off = [Math.max(0, ...lines.filter(above).map((b) => b.bottom - box.top)), Math.max(0, ...lines.filter(under).map((b) => box.bottom - b.top))]
      if (off[0] || off[1]) { x.style.clipPath = 'inset(' + off[0] + 'px 0 ' + off[1] + 'px 0)'; x.setAttribute('data-half', '') }
    }
  }, part)
  /** One picture: the whole window or the part `clip`. Returns the state right after it. places: where the numbered circles go, { key: [selector, across, down] }, measured in the thing itself; they are kept in percent of the picture. */
  const shot = async (name, { clip = null, places = null } = {}) => {
    await page.mouse.move(size.width - 3, size.height - 3); await page.evaluate(() => document.activeElement?.blur()); const c = clip || { x: 0, y: 0, ...size }
    if (!(c.width >= 200 && c.height >= 100)) throw new Error('The picture ' + name + ' would be only ' + c.width + ' x ' + c.height + ' large')
    if (places) {
      const at = {}; for (const [key, [selector, dx = 0, dy = 0.5]] of Object.entries(places)) { const b = await box(selector); at[key] = { x: +((b.x + b.width * dx - c.x) / c.width * 100).toFixed(2), y: +((b.y + b.height * dy - c.y) / c.height * 100).toFixed(2) } }
      const out = Object.entries(at).find(([, p]) => p.x < 0 || p.x > 100 || p.y < 0 || p.y > 100); if (out) throw new Error('This circle of ' + name + ' is outside the picture: ' + out[0] + ' ' + JSON.stringify(out[1]))
      fs.writeFileSync(marksFile, JSON.stringify({ ...marks(), [name]: at }, null, 1) + '\n')
    }
    await leaveOutHalfLines(c); await page.screenshot({ path: path.join(OUT, name + '.png'), ...(clip ? { clip } : {}) }); const after = await state(); await leaveOutHalfLines(null)
    const { count, over } = after.performance.latency, thrown = await page.locator('#detail .facts dd:visible', { hasText: 'thrown away' }).count() > 0
    late.delete(name); if (c.y === 0 && over > (count + over) / 100) late.set(name, name + ' (' + over + ' of ' + (count + over) + ')'); else if (thrown) late.set(name, name + ' ("thrown away")')
    return after
  }

  // ---- playing
  const calm = async () => { const { session } = await state(); if (session.state === 'emergency') await api('POST', '/api/session/reset'); else if (session.can.stop) await api('POST', '/api/session/stop') }
  const play = async (config) => { await calm(); await api('POST', '/api/session/start', { config }); await tab('play') }
  const pick = (name, value) => page.locator('input[name="' + name + '"][value="' + value + '"]').evaluate((x) => x.click()), turn = async (selector, on) => { if (await page.isChecked(selector) !== on) await page.locator(selector).evaluate((x) => x.click()) }
  /** The page before the start, with the choices it has at the very first start: the last game may have left others. more: "More choices" open or not. */
  const setup = async (more) => {
    const open = async (yes) => { if (await page.locator('#more').evaluate((d) => d.open) !== yes) await page.click('#more > summary') }; await calm(); await tab('play'); await page.waitForSelector('#setup:not([hidden])'); await open(true)
    for (const [name, value] of [['mode', 'practice'], ['tables', 1], ['seats', 8], ['stack', 25], ['speed', 'normal'], ['ante', 'each'], ['solver', '5.41'], ['adapt', 'normal']]) await pick(name, value)
    for (const s of ['#you', '#stacks-on', '#players-on']) await turn(s, false); await page.selectOption('#stage', 'none'); await page.fill('#seed', ''); await open(more); await wait(300)
  }
  /** At a table of its own the user gets cards, checks and calls. fits(table): stop at this turn. */
  const sit = async (seed, fits) => {
    await play({ tables: 1, seats: 6, speed: 'fast', seed, stackBB: 50, you: true })
    for (const end = Date.now() + LONG; Date.now() < end;) {
      const s = await until((x) => x.tables[0].turn || x.tables[0].review, LONG), t = s.tables[0]; if (fits(t)) return t
      if (t.turn) { const { hand, revision, canCheck } = t.turn; await api('POST', '/api/table/act', { table: 1, hand, revision, type: canCheck ? 'check' : 'call', amount: 0 }) } else await wait(100)
    }
    throw new Error('Such a hand of the user never came: ' + fits)
  }
  const openTable = async ({ tables }) => { if (tables > 1) await page.locator('#grid .table-name').first().click(); await page.waitForSelector('#detail:not([hidden])') }      // a single table is shown in detail by itself
  /**
   * Table 1 in detail, at a decision of the solver for which fits(table, decision) is true; take(table) then makes the picture of it.
   * hold: the table waits there. nice(table, decision): what is wished besides; after a minute and a half it is not asked for any more.
   * Otherwise the table plays on meanwhile. So the page must show this very decision first, and it must still be the last one afterwards; if not, the next one that fits is taken.
   */
  const detail = async (config, fits, take, { nice = () => true, hold = false } = {}) => {
    await play(config); await until((s) => s.session.state === 'running', LONG); await openTable(config)
    const start = Date.now(), whole = (x) => Math.round(x).toLocaleString('en-US') + ' ms', good = (s) => { const t = s.tables[0], d = t.decision; return d && t.status !== 'result' && d.street === t.street && !d.style && fits(t, d) && (Date.now() > start + 90000 || nice(t, d)) }
    while (Date.now() < start + LONG) {
      const t = (await until(good, LONG)).tables[0], d = t.decision, still = async () => (await state()).tables[0].decision?.id === d.id; if (hold) await api('POST', '/api/table/hold', { table: t.id }).catch(() => {})
      const seen = await page.waitForFunction((words) => document.querySelector('#detail .decision .facts')?.innerText.replace(/\s+/g, ' ').includes(words), whole(d.ms) + ', of which the solver needed ' + whole(d.solverMs), { timeout: 3000 }).then(() => true, () => false)
      if (seen && await still()) { if (hold) await wait(500); if ((await take(t)).tables[0].decision?.id === d.id) return }
      if (hold) await api('POST', (await state()).session.state === 'paused' ? '/api/session/resume' : '/api/table/release', { table: t.id }).catch(() => {})      // when no table is left to play, the hold has paused the session
    }
    throw new Error('The table always went on before the picture was finished')
  }

  // ---- the study library
  const OPEN = '.deed-more:not([hidden])'      // the decision of a review that is opened
  const free = () => until((s) => !s.library.job, 3 * LONG), said = () => page.evaluate(() => { for (const b of document.querySelectorAll('.library-status button')) if (b.offsetParent) b.click() })
  const part = async (value) => { await calm(); await tab('library'); await pick('library-view', value); await wait(700); await said() }
  /**
   * Hands for the library: those of hands.json (hands.js says who has played them), spread over the last weeks. The solver of the running program reviews them.
   * The tables of the scene before have to stop first: decisions there come before a review, and with ten tables it would take an hour.
   */
  const library = async () => {
    await calm()
    if ((await state()).library.hands < 60) {
      const all = JSON.parse(fs.readFileSync(path.join(__dirname, 'hands.json'), 'utf8')), { hands } = all; hands.forEach((h, i) => { h.playedAt = Date.now() - Math.floor((hands.length - 1 - i) / hands.length * 24) * 86400000 - (hands.length - i) * 60000 })
      const { ids, skipped } = await api('POST', '/api/library/import', { text: JSON.stringify(all) }); if (skipped.length || ids.length < 60) throw new Error('Too few hands for the library: ' + ids.length + ' ' + JSON.stringify(skipped[0]))
      for (const [at, what] of [[-2, { star: true }], [-5, { star: true, tags: ['ask a friend'] }]]) await api('POST', '/api/library/hand/change', { id: ids.at(at), ...what })
      await api('POST', '/api/library/review', { ids })
    }
    await free(); await tab('library'); await wait(500); await said()
  }
  /**
   * The reviewed hand that shows most: four or five judged decisions, so that the picture has room for all of them, good ones among them, and a mistake of a size that happens.
   * That one, which "Show the largest mistake" opens, should have several choices, the solver should not often make it itself, and anybody should understand it: money was paid although folding was better.
   */
  const goodHand = async () => {
    const found = [], { hands } = await api('GET', '/api/library/hands?limit=200')
    for (const x of hands) {
      const { hand, review } = await api('GET', '/api/library/hand?id=' + x.id), all = review?.decisions || [], words = all.map((d) => d.word), gravest = all.filter((d) => d.word === (words.includes('big') ? 'big' : 'mistake')).sort((a, b) => b.lossBB - a.lossBB)[0]
      if (all.length < 4 || !words.includes('best') || !gravest || gravest.lossBB > 15) continue
      found.push({ id: x.id, worth: new Set(words).size * 3 + (hand.board.length === 5 ? 1 : 0) - 2 * Math.max(0, all.length - 5) - Math.max(0, gravest.lossBB - 3) - (gravest.choices.length < 4 ? 6 : 0) - (gravest.share > 15 ? 8 : 0) - (gravest.choices.some((c) => c.best && c.type === 'fold') ? 0 : 6) })
    }
    if (!found.length) throw new Error('No hand of the library has four judged decisions with good ones and a mistake below 15 BB among them. Other seeds in hands.js help.')
    return found.sort((a, b) => b.worth - a.worth)[0].id
  }
  /** Opens a hand of the library the way the user does it, in the list. */
  const openHand = async (id) => {
    await part('hands'); const { hands } = await api('GET', '/api/library/hands?limit=200&sort=new'), at = hands.findIndex((x) => x.id === id); await page.selectOption('#library-sort', 'newest'); await wait(600)
    for (let n = 0; n < Math.floor(at / 50); n++) { await page.click('#library-next'); await wait(700) }
    await page.locator('.hand-list .open').nth(at % 50).click(); await page.waitForSelector('#review-worst'); await wait(900)
  }
  const worst = async () => { await page.click('#review-worst'); await page.waitForSelector(OPEN); await wait(1200) }

  // ---- the explorer
  const LEFT = -0.043, LIST = -0.13      // a circle at the left edge of the part in the middle; LIST: beside something that is as narrow as the list of the actions
  const heading = () => page.locator('.explorer-square h2').textContent(), moves = () => page.evaluate(() => [...document.querySelectorAll('.next-move')].map((b, at) => ({ at, text: b.textContent, share: parseFloat((/([\d.]+)%/.exec(b.textContent) || [0, 0])[1]) })))
  const settled = async (act) => { const old = await heading(); await act(); await page.waitForFunction((old) => document.querySelector('.explorer-square h2').textContent !== old, old, { timeout: 60000 }); await wait(500) }
  /** One step on: the most frequent action that begins with one of these words. */
  const next = async (...words) => { const fit = (await moves()).filter((m) => words.some((w) => m.text.startsWith(w))).sort((a, b) => b.share - a.share)[0]; if (!fit) throw new Error('Here nobody can ' + words.join(' or ') + ': ' + await heading()); await settled(() => page.locator('.next-move').nth(fit.at).click()) }
  const deal = (cards) => settled(async () => { for (const c of cards.split(' ')) await page.click('.deck-card[data-card="' + ('23456789TJQKA'.indexOf(c[0]) * 4 + 'cdhs'.indexOf(c[1])) + '"]') })
  const known = () => page.evaluate(() => { const all = [...document.querySelectorAll('.explorer-square .combo')]; return all.length ? all.filter((c) => !c.textContent.includes('?')).length / all.length : 0 })
  /** From the first chart (six players, 100 BB, the button) to the flop: a raise, a call of the big blind, three cards, and the button has to act. */
  const toFlop = async (flop) => { await part('explorer'); await page.selectOption('#chart-players', '6'); await page.fill('#chart-depth', '100'); await page.keyboard.press('Enter'); await page.selectOption('#chart-position', { label: 'BTN' }); await wait(1500); await next('Raise'); await next('Fold'); await next('Call'); await deal(flop); await next('Check') }

  /** The page "Check & repair" after a new look at everything. */
  const inOrder = async () => {
    const quiet = (s) => s.diagnostics.every((d) => d.status !== 'running')
    await calm(); await tab('repair'); await until(quiet, LONG); const { files } = await state(); if (files && !files.ok) { await page.click('#fi-check'); await until((s) => s.files.state === 'done' && s.files.at !== files.at, LONG) }
    await page.click('#dg-run'); await until((s) => !quiet(s)); await until(quiet, LONG)      // first that it has begun: right after the press the answers of the last look still stand there
    await page.waitForFunction(() => !/Checking/.test(document.querySelector('#p-repair').innerText)); const bad = (await state()).diagnostics.filter((d) => d.status === 'fail'); if (bad.length) throw new Error('Not in order: ' + JSON.stringify(bad)); await wait(600)
  }

  const scenes = {
    async 'start-page'() {
      await setup(false); await page.check('input[name=tables][value="10"]', { force: true }); await wait(400)
      await shot('start-page', { places: { buttons: ['#do-stop', 1.3, 0.5], emergency: ['#do-emergency', -0.15, 0.5], lights: ['.strip', 0.5, 0.5], pages: ['#t-help', 1.9, 0.5], settings: ['.setup-form', -0.04, 0.05] } })
    },
    async options() {
      await view(1200, 1500); await setup(true); await pick('mode', 'tournament'); await pick('blinds', 'rising'); await pick('payouts', 'top3'); await wait(400); await shot('options', { clip: await around(['#more', '#setup-start', '#setup-what']) }); await setup(false)
    },
    async who() {
      await view(1200, 1500); await setup(true); await pick('seats', 6); await turn('#players-on', true); await page.click('#players-mixed'); await wait(400)
      await shot('who', { clip: await around(['fieldset:has(#players-on)', '#adapt-line']), places: { on: ['label:has(#players-on)', 1.1], seat: ['#player-2', 0.62], mixed: ['#players-same', 1.14], way: ['fieldset:has(input[name=solver]) .seg', 1.06], adjust: ['#adapt-line .seg', 1.06] } })
      await setup(false)
    },
    async stage() {
      await view(1200, 1500); await setup(true); await page.selectOption('#stage', 'bubble'); await page.selectOption('#stage', 'own'); await wait(400)
      await shot('stage', { clip: await around('.entry:has(#stage)'), places: { stage: ['#stage', 1.12], prizes: ['#stage-prizes', 0.95, 0.5], others: ['#stage-groups li button', 1.7] } }); await setup(false)
    },
    async 'your-turn'() {
      await sit(20, (t) => t.turn && t.board.length === 3 && t.turn.canCheck && t.turn.canRaise && t.seats.filter((x) => !x.folded).length >= 2);      // against a bet the solver often looks at nothing but fold and call
      await page.click('#detail button:has-text("What would the solver do?")'); await until((s) => s.tables[0].turn?.hint?.state === 'ready')
      await page.waitForSelector('section[aria-label="What the solver would do"] .choices li'); await wait(500); await shot('your-turn')
    },
    async review() {
      let last; const soon = Date.now() + 90000, whole = (t) => t.review.length === t.actions.filter((a) => a.seat === t.you).length      // on a busy computer the solver may miss a decision; such a hand is taken only when no better one came
      await sit(613, (t) => { if (t.review && t.result && t.review.length >= 3 && (whole(t) || Date.now() > soon)) last = t.hand; return last && t.hand === last }); await page.waitForSelector('section[aria-label="Your decisions"] .seen li'); await api('POST', '/api/session/pause'); await wait(500); await shot('review', { clip: await around(['#detail .detail-stage', 'section[aria-label="Your decisions"]'], 10) })
    },
    async 'saved-games'() {
      for (const config of [{ mode: 'cash', tables: 1, seats: 6, stackBB: 100, seed: 5 }, { mode: 'tournament', tables: 2, blinds: 'rising', payouts: 'top3', seed: 6 }]) { await play({ speed: 'max', ...config }); await until((s) => s.tables.length === (config.tables) && s.tables.every((t) => t.hand > 6), LONG) }
      await view(1200, 1100); await setup(false); await page.waitForSelector('#games-list li:nth-child(2)'); await wait(400); await shot('saved-games', { clip: await around(['#last-session', '#games']) })
    },
    async replay() {
      await play({ tables: 2, speed: 'max', seats: 6, stackBB: 50, seed: 7 }); const { session } = await until((s) => s.session.totals.hands >= 40, LONG); await calm(); const { hands } = await api('GET', '/api/hands?session=' + session.id + '&limit=50'); let best
      for (const h of hands) { const { frames } = await api('GET', '/api/replay?session=' + session.id + '&table=' + h.table + '&hand=' + h.hand), at = frames.findLastIndex((f) => f.decision && f.decision.choices.length >= 4 && f.board.length >= 4); if (at > 0 && (!best || at > best.at)) best = { h, at } }
      if (!best) throw new Error('No hand with four choices on the turn or the river was played')
      await tab('history'); await pick('history-view', 'replay'); await page.waitForSelector('.replay .hand'); await page.locator('.replay .hand').nth(hands.indexOf(best.h)).click(); await page.waitForSelector('.player:not([hidden])'); for (let i = 0; i < best.at; i++) await page.click('#replay-next'); await wait(400); await shot('replay')
    },
    async opening() { await play({ tables: 10, speed: 'normal', seed: 613 }); await until((s) => s.session.step && s.session.step.open >= 4 && s.tables.filter((t) => t.hand).length >= 4); await wait(500); await shot('opening') },
    async 'running-10'() { await play({ tables: 10, speed: 'normal', seed: 613 }); await until((s) => s.session.state === 'running' && s.tables.filter((t) => t.board.length >= 3).length >= 3 && s.tables.every((t) => t.stats.hands), LONG); await shot('running-10') },
    async 'table-detail'() {
      const take = (t) => shot('table-detail', { places: { board: ['#detail .board .card', -0.75, 0.5], seat: ['#detail .seat[title^="' + t.decision.position + ':"]', -0.04, 0.5], decision: ['#detail .decision h2', 0.62, 0.5], choices: ['#detail .detail-side .choices li', 0.26], time: ['#detail .decision .facts', 0.93, 0.13] } })
      await detail({ tables: 4, speed: 'relaxed', seed: 7, stackBB: 50 }, (t, d) => t.board.length >= 3 && d.choices.length >= 4, take, { nice: (t, d) => d.learned !== false }); await page.keyboard.press('Escape')
    },
    async risk() {
      const game = { tables: 1, seats: 8, stackBB: 25, speed: 'normal', seed: 614, stage: { prizes: PRIZES_15, others: [{ players: 8, stackBB: 25 }] } }, fits = (t, d) => d.risk >= 1.1 && d.choices.length >= 4 && d.type !== 'fold' && d.learned !== false && d.choices.some((c) => Number.isFinite(c.learned))
      const take = async () => shot('risk', { clip: await around(['#detail .decision h2', '#detail .decision .facts'], 14), places: { unit: ['#detail .detail-side .heads span:nth-child(2)', 0.1, 0.62], risk: ['#detail .decision .facts dt:text-is("Risk")', 0.72] } })
      await view(1200, 1300); await detail(game, fits, take, { hold: true }); await page.keyboard.press('Escape')
    },
    async solved() {
      const take = async () => shot('solved', { clip: await around(['#detail .decision h2', '#detail .decision .facts'], 14) })
      await view(1200, 1300); await detail({ tables: 1, seats: 2, stackBB: 50, speed: 'normal', seed: 614 }, (t, d) => d.method === 'solved' && d.choices.length >= 4 && d.type !== 'fold', take, { hold: true })
    },
    async habits() {
      const CALLS = '#detail .known > li:nth-child(2) ul li:has-text("Calls more often")'
      await view(1200, 1060); await play({ tables: 1, seats: 4, stackBB: 50, speed: 'max', seed: 614, players: ['solver', 'calls', 'folds', 'wild'] }); await openTable({ tables: 1 })      // "Timid" plays much like the solver and is hardly ever noticed: the picture also shows somebody about whom not enough is known
      const enough = async () => { const { seats } = await api('GET', '/api/table/habits?table=1'); return seats.some((x) => x.seat && x.sure < x.needed) && seats.filter((x) => x.used && Object.values(x.traits).some((v) => Math.abs(v.z) >= 4)).length >= 2 }; await until((s) => s.tables[0].stats.hands >= 60, LONG)
      for (const end = Date.now() + LONG; !await enough(); await wait(2000)) if (Date.now() > end) throw new Error('It never came that the solver knew something clear about two players and not enough about another one')
      await api('POST', '/api/session/pause'); await until((s) => s.session.state === 'paused'); await wait(1500)
      const top = () => page.locator('#detail h3:has-text("What the solver knows")').evaluate((x) => x.scrollIntoView({ block: 'start' })); await top(); const { y, height } = await box('#detail .known-box'); await view(1200, Math.max(1060, Math.min(1300, Math.ceil(y + height + 30)))); await top(); await wait(500)      // everybody in the list belongs to the picture
      await shot('habits', { clip: await around('#detail', 8), places: { name: ['#detail .seat:has-text("Caller")', -0.03, 0.87], sign: ['#detail .seat:has-text("Caller")', 1.04, 0.87], known: ['#detail .known-box .hint', 0.66, 1], numbers: [CALLS, -0.045], sure: [CALLS + ' .sure', -1.3, 0.2], yet: ['#detail .known p.hint:has-text("sure so far")', -0.045, 0.5] } })
    },
    async performance() { await play({ tables: 10, speed: 'max', seed: 613 }); await until((s) => s.session.state === 'running', LONG); await tab('performance'); const end = Date.now() + (only ? 45000 : 60000); await until(() => Date.now() > end, LONG); await shot('performance') },
    async history() { await tab('history'); await pick('history-view', 'lists'); await wait(1200); await shot('history') },
    async library() {
      await library(); await view(1200, 1000); await part('hands'); await page.selectOption('#library-sort', 'newest'); await wait(900)
      await shot('library', { clip: await around('#p-library', 0), places: { parts: ['#p-library .toolbar .seg', 1.025], filter: ['.library-filter', 0.5, 0.05], order: ['#library-sort', 0.5, -0.45], add: ['#library-add', 0.5, -0.45], tick: ['label:has(#library-all)', 1.13], hand: ['.library-list .names span:text-is("Hand")', 0.22], loss: ['.library-list .names span:last-child', 0.13], save: ['.library-tools .row .label', -0.32] } })
    },
    async 'add-hands'() {
      await library(); await view(1200, 1000); const { hands } = await api('GET', '/api/library/hands?limit=200'), text = await (await ask('GET', '/api/library/export?form=text&ids=' + hands.find((h) => h.board.length >= 3).id)).text()
      await part('hands'); await page.click('#library-add'); await page.fill('#add-text', text.trim()); await page.locator('#add-text').evaluate((x) => { x.scrollTop = 0; x.blur(); const look = getComputedStyle(x), line = parseFloat(look.lineHeight), above = parseFloat(look.paddingTop); if (!(line > 0)) throw new Error('The height of a line in the text field is not known'); x.style.height = x.offsetHeight - x.clientHeight + above + Math.floor((x.clientHeight - above) / line) * line + 'px' }); await wait(300);      // whole lines only
      await shot('add-hands', { clip: await around('.library-add') }); await page.click('#add-back')
    },
    async 'hand-review'() {
      await library(); await view(1200, 1000); await openHand(await goodHand()); await worst(); const words = OPEN + ' .judged-word + p', up = () => page.evaluate(() => { for (let x = document.querySelector('#review-worst'); x; x = x.parentElement) x.scrollTop = 0 })
      await up(); const { y, height } = await box(words); if (y + height > 985) await view(1200, Math.min(1060, Math.ceil(y + height + 15))); await up(); await wait(300)      // the words about the largest mistake belong to the picture
      await shot('hand-review', { clip: await around('#p-library', 0), places: { steps: ['#study-first', -0.2], sum: ['.study-side .figures div:nth-child(2)', 1.5], whose: ['#review-seat', 0.6], worst: ['#review-worst', 1.1], deeds: ['.deeds li:nth-child(1) .deed', 0.42], more: ['.study-head .seg', 0.5, -0.35], star: ['#study-star', 0.5, -0.5] } })
    },
    async decision() {
      await library(); await view(1200, 1900); await openHand(await goodHand()); await worst(); const c = await around(OPEN, 30), last = await box(OPEN + ' > .row'); c.y += 32; c.height = Math.ceil(last.y + last.height + 14) - c.y      // room for the circles at the left
      await shot('decision', { clip: c, places: { word: [OPEN + ' .judged-word', -0.047], lost: [OPEN + ' .figures', -0.047], choices: [OPEN + ' .choices', -0.047, 0.2], others: [OPEN + ' .can-hold', -0.047, 0.6], on: [OPEN + ' > .row', -0.047, 0.25] } })
    },
    async compare() {
      await library(); await view(1200, 2300); await openHand(await goodHand()); await worst(); await page.click(OPEN + ' button:has-text("Compare the solvers")'); await until((s) => !s.library.job && s.library.last?.what === 'compare', LONG); await said(); await wait(900); await shot('compare', { clip: await around([OPEN + ' h4:has-text("side by side")', OPEN + ' table', OPEN + ' table + *'], 14) })
    },
    async chart() {
      await view(1280, 1190); await part('explorer'); await page.waitForSelector('.next-move'); await page.selectOption('#chart-players', '6'); await page.selectOption('#chart-position', { label: 'BTN' }); await wait(1500); await page.click('.explorer-square .combo:has-text("A5s")'); await wait(600)
      await shot('chart', { clip: await around('#p-library', 0), places: { form: ['.explorer-form h3', 0.95], moves: ['.next-moves', LIST, 0.3], own: ['.own-move', LIST, 0.7], view: ['#explorer-view', 1.1], square: ['.explorer-square .matrix-box', LEFT], hand: ['.explorer-side .one-kind', 0.72], groups: ['.explorer-side h3:has-text("Groups of hands")', 0.55] } })
    },
    async explorer() {
      await view(1280, 1190); for (const flop of ['Kh 7d 2c', 'Qs 8h 3d', 'As 9c 4d']) { await toFlop(flop); if (await known() >= 0.6) break } if (await known() < 0.6) throw new Error('On none of these flops the solver knows what to do with most of the hands')
      await shot('explorer', { clip: await around('#p-library', 0), places: { way: ['.way', LEFT], back: ['#explorer-back', 1.17], moves: ['.next-moves', LIST, 0.3], view: ['#explorer-view', 1.08], groups: ['.explorer-side h3:has-text("Groups of hands")', 0.55], holders: ['.explorer-side h3:has-text("What the players can have")', 0.8] } })
    },
    async river() {
      await view(1200, 1500); await toFlop('Kh 7d 2c'); await next('Bet'); await next('Call'); await deal('9s'); await next('Check'); await next('Check'); await deal('4h'); await next('Check'); await page.click('#explorer-solve')
      await page.waitForFunction(() => /solved for this river/.test(document.querySelector('.source').textContent), null, { timeout: LONG }); await page.selectOption('#explorer-view', 'worth'); await wait(700); const c = await around(['.explorer-head', '.explorer-square .matrix-box']); await shot('river', { clip: { ...c, y: c.y + 6, height: c.height - 6 } })      // without the lower edge of the buttons above
    },
    async ranges() {
      await view(1200, 1080); await part('ranges'); await page.waitForSelector('#range-text'); await page.fill('#range-text', 'QQ+, AKs, AQs-AJs, AKo, JJ-88:0.5, KQs:0.5, A5s-A2s:0.25'); await page.fill('#range-name', 'Careful player raises again'); await page.locator('#range-name').evaluate((x) => x.blur()); await wait(900); await shot('ranges', { clip: await around('#p-library', 0) })
    },
    async training() {
      await view(1200, 860); await part('training'); await page.waitForSelector('#train-start'); await page.locator('.choose-line', { hasText: 'A bet on the river' }).first().click(); await wait(500); await shot('training', { clip: await around('#p-library', 0) })
    },
    async question() {
      const now = (test) => page.waitForFunction(test, null, { timeout: LONG }), judged = () => { const b = document.querySelector('#train-next'); return !!b && b.checkVisibility() && !document.querySelector('.train-moves').checkVisibility() }
      await view(1200, 1000); await part('training'); await page.waitForSelector('#train-start'); await page.locator('.choose-line', { hasText: 'Somebody bets on the flop' }).first().click(); await wait(500); await page.selectOption('#train-count', '50'); await page.click('#train-start')
      for (let n = 1; ; n++) {      // the page takes no press for an answer that comes too soon after a question has appeared
        await now(() => /Your turn/.test(document.querySelector('.training .move-head')?.textContent)); await wait(1200); await page.click('.train-moves .fold'); await now(judged); await wait(700)
        const said = await page.locator('.training .study-side').innerText(), word = await page.locator('.training .move-head').first().innerText(), clear = !/ of 100 cases/.test(said) && !(Number(said.match(/is worth about ([\d.]+) BB/)?.[1]) > 6)
        // It always gives up. The best example: a call was better by a little, the solver never folds here itself, and there are several choices (against a bet there are often only two). After ten questions any clear mistake up to 6 BB will do, at the end any.
        if (/istake/.test(word) && ((clear && /Calling is worth/.test(said) && !/^Big/.test(word) && await page.locator('.training .study-side .choices li').count() >= 4) || (clear && n > 10) || n > 45)) break
        if (n === 50) throw new Error('Fifty times it was no mistake to fold'); await page.click('#train-next')
      }
      await shot('question', { clip: await around('#p-library', 8), places: { cards: ['.training .table .board', 0.5, -0.45], word: ['.training .study-side .judged-word', 0.5], come: ['.training .would-come', 0.72], hands: ['#train-explore', -0.04, 0.5], next: ['#train-next', 1.12] } }); await page.click('#train-end')
    },
    async progress() { await library(); await view(1200, 1080); await part('progress'); await wait(900); await shot('progress', { clip: await around('#p-library', 0), places: { figures: ['.progress-head .figures', 0.62], days: ['.progress-charts figcaption', 0.42, 0.06], next: ['.progress-more h3', 0.4], parts: ['#progress-part', 1.2] } }) },
    async platform() { await calm(); await tab('platform'); await wait(400); await shot('platform', { clip: await around(['#pf-name', '#pf-key-hint', '#pf-connect'], 16) }) },
    async study() { await calm(); await tab('study'); await page.click('#st-start'); await until((s) => s.study.status === 'running', 60000); await wait(5000); await shot('study'); await page.click('#st-stop'); await until((s) => s.study.status === 'off') },
    async check() { await inOrder(); await shot('check') },
    async emergency() { await play({ tables: 6, speed: 'normal', seed: 613 }); await until((s) => s.session.state === 'running' && s.tables.some((t) => t.board.length >= 3), LONG); await page.click('#do-emergency'); await until((s) => s.session.state === 'emergency'); await wait(500); const row = await page.locator('#p-play .seats .seat:visible').evaluateAll((all) => Math.min(...all.map((x) => x.getBoundingClientRect().bottom))); await shot('emergency', { clip: { x: 0, y: 0, width: SIZE.width, height: Math.ceil(row) + 8 } }); await calm() },
    async 'missing-solver'() {
      await play({ tables: 6, speed: 'normal', seed: 613 }); await until((s) => s.session.state === 'running' && s.tables.some((t) => t.board.length >= 3), LONG); fs.renameSync(solverFile, solverFile + '.away')
      try { await until((s) => s.session.state === 'paused'); await tab('repair'); await page.waitForSelector('text=One file is not in order'); await until((s) => s.diagnostics.every((d) => d.status !== 'running')); await wait(600)
        const low = await page.locator('#dg-list li').evaluateAll((all, end) => Math.min(end, ...all.map((x) => x.getBoundingClientRect()).filter((b) => b.bottom > end).map((b) => Math.floor(b.top))), size.height); await shot('missing-solver', { clip: { x: 0, y: 0, width: size.width, height: low } }) } finally { fs.renameSync(solverFile + '.away', solverFile) }
    },
    async 'pc-test'() { await inOrder(); await view(SIZE.width, 1400); await page.click('#pc-quick'); await until((s) => s.check.state === 'done', LONG); await page.waitForSelector('#pc-result:not([hidden])'); await wait(600); await shot('pc-test', { clip: await around('#p-repair .tests', 14) }); if (!await page.locator('#pc-result').innerText().then((x) => /Passed\. This PC plays 10 tables/.test(x))) late.set('pc-test', 'pc-test') },
  }
  const unknown = only ? only.split(',').filter((name) => !scenes[name]) : []; if (unknown.length) throw new Error('No such scene: ' + unknown.join(', ') + '. There are: ' + Object.keys(scenes).join(', '))
  const { solver } = await until((s) => s.solver.status !== 'starting'); if (solver.status !== 'ready') throw new Error('No pictures with this program: ' + solver.text)      // otherwise one scene after the other would fail
  const missing = []; for (const [name, run] of Object.entries(scenes)) if (only ? only.split(',').includes(name) : IN_WINDOWS.includes(name) === windows) {
    // a scene that did not work out does not cost the others: they begin with a fresh page, and the old picture stays
    const t = Date.now(), took = () => ' ' + ((Date.now() - t) / 1000).toFixed(1) + ' s'
    try { await run(); console.log(name + took()) } catch (e) { missing.push(name); console.log(name + took() + ', NOT TAKEN. ' + e.message); await calm().then(fresh).catch(() => {}) }
    await view(SIZE.width, SIZE.height)
  }
  if (late.size) console.log('The computer was too busy. Late answers can be seen in: ' + [...late.values()].join(', ') + '. Take these scenes once more when it is quiet.')
  if (missing.length) { console.log('Not taken: ' + missing.join(', ') + '. Take only these again: node docs/manual/pictures.js ' + (alone ? args[0] : '<address> <program folder> <solver file>') + ' ' + missing.join(',')); process.exitCode = 1 }
  await browser.close(); if (complaints.length) { console.log('The page complained: ' + complaints.join(' | ')); process.exitCode = 1 }
}

main().catch((e) => { console.error(e); process.exit(1) })
