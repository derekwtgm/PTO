#!/usr/bin/env node
'use strict'
// The finished Windows package from the installation to the uninstallation with all real parts: Setup, launcher, service
// in the Windows Node.js, dashboard in a real browser, Windows solver, Solver study. On Linux it runs in Wine, NOT in Windows;
// on Windows itself it is started by tests/windows/run.js, because it deletes the installed app with its settings and history.
//   node tests/system/windows.js <release folder> <scratch folder> [--seconds 40] [--tables 10] [--pc-test] [--shots <folder>] [--out result.json]
// Ten tables need a computer that does nothing else: Wine on 4 cores is much slower than Windows on a real PC.
// Parts run one after the other, because each one goes on with the program that the one before has left running.
const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), { spawn, spawnSync } = require('node:child_process'), assert = require('node:assert/strict')
const native = require('../windows/native.js'), { WIN, WHERE } = native
if (WIN && process.env.GITHUB_ACTIONS !== 'true') { console.error('Only for a computer that is thrown away afterwards: this test deletes the installed app with its settings and history.'); process.exit(2) }

const args = process.argv.slice(2), option = (name, value) => { const i = args.indexOf('--' + name); if (i < 0) return value; const [, v] = args.splice(i, value === false ? 1 : 2); return value === false ? true : v }
const SECONDS = Number(option('seconds', '40')), TABLES = Number(option('tables', '10')), PC_TEST = option('pc-test', false), SHOTS = option('shots', null), OUT = option('out', null), DISPLAY = option('display', ':93'), [RELEASE, SCRATCH] = args.map((x) => path.resolve(x))
if (!RELEASE || !SCRATCH) { console.error('node tests/system/windows.js <release folder> <scratch folder> [--seconds 40] [--tables 10] [--pc-test] [--out result.json]'); process.exit(2) }
const NAME = 'EightMax Workbench', EXE = NAME + '.exe', PREFIX = path.join(SCRATCH, 'prefix'), wait = (ms) => new Promise((r) => setTimeout(r, ms)), results = [], file = (ending) => { const f = fs.readdirSync(RELEASE).filter((n) => ending.test(n)); assert.equal(f.length, 1, 'one file like ' + ending + ' in ' + RELEASE); return path.join(RELEASE, f[0]) }

// ---- Wine, or Windows itself

const env = native.environment({}, { HOME: process.env.HOME, PATH: '/usr/bin:/bin', LANG: 'C.UTF-8', WINEPREFIX: PREFIX, WINEDEBUG: '-all', WINEDLLOVERRIDES: 'mscoree,mshtml=;winemenubuilder.exe=d', DISPLAY }), WINE = '/usr/lib/wine/wine64'
const wine = ([program, ...list], ms = 120000) => { const r = spawnSync(...native.command(WINE, program, list), { env, encoding: 'utf8', timeout: ms }); if (r.error) throw r.error; return r }
const start = ([program, ...list]) => { const p = spawn(...native.command(WINE, program, list), { env, stdio: 'ignore' }), x = { over: null }; x.ended = new Promise((r) => p.on('exit', (code) => { x.over = { code }; r(code) })); return x }
const C = WIN ? 'C:\\' : path.join(PREFIX, 'drive_c'), toLinux = (w) => WIN ? w : path.join(C, w.slice(3).replaceAll('\\', '/')), toWindows = (l) => WIN ? path.resolve(l) : l.startsWith(C + '/') ? 'C:\\' + l.slice(C.length + 1).replaceAll('/', '\\') : 'Z:' + l.replaceAll('/', '\\')
/** Where the parts of the app lie that are tested here; on Windows a process belongs to them by the place of its file. */
const folders = new Set()
/** The Windows programs of this prefix that are running: [{ pid (of Linux), name, command }] */
function programs() {
  if (WIN) { const all = native.processes(NAME); return [...folders].flatMap((at) => native.below(at, all)).map((p) => ({ pid: p.id, name: p.name, command: p.line })) }
  const out = []
  for (const pid of fs.readdirSync('/proc')) {
    if (!/^\d+$/.test(pid)) continue
    try { const command = fs.readFileSync('/proc/' + pid + '/cmdline', 'utf8').replaceAll('\0', ' ').trim(), name = (/([^\\/]+\.exe)\b/i.exec(command) || [])[1]; if (!name || !fs.readFileSync('/proc/' + pid + '/environ', 'utf8').split('\0').includes('WINEPREFIX=' + PREFIX)) continue; if (!/^\/proc/.test(command)) out.push({ pid: Number(pid), name, command }) } catch { /* it has just ended */ }
  }
  return out
}
const ours = () => programs().filter((p) => /EightMax|node\.exe|mwcli\.exe/i.test(p.command) && !/-Setup\.exe/.test(p.command))
const gone = async (ms = 10000) => { const end = Date.now() + ms; while (ours().length) { if (Date.now() > end) throw new Error('Still running: ' + JSON.stringify(ours())); await wait(100) } }

// ---- the program

const browserReady = native.browser()
/** A picture for people: of the whole screen, or of the page. */
const picture = async (name, page) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); if (page) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); else native.shot(path.join(SHOTS, name + '.png'), null, DISPLAY) }
class Program {
  /** Starts the program like a double-click, only without its own browser window, and waits until the service is ready. */
  static async start(folder, { data, extra = [] } = {}) {
    const p = new Program(), note = path.join(SCRATCH, 'address-' + Date.now() + '.txt'); p.folder = folder; folders.add(folder); p.began = Date.now()
    p.launcher = start([toWindows(path.join(folder, EXE)), '--no-browser', '--url-file', toWindows(note), ...(data ? ['--data', toWindows(data)] : []), ...extra]); p.data = data || LOCAL_DATA
    while (!fs.existsSync(note) || !/#[0-9a-f]{64}$/.test(fs.readFileSync(note, 'utf8').trim())) { if (p.launcher.over) throw new Error('The launcher ended: ' + JSON.stringify(p.launcher.over) + '\n' + p.log()); if (Date.now() - p.began > 60000) throw new Error('Not ready within a minute\n' + p.log()); await wait(50) }
    p.address = fs.readFileSync(note, 'utf8').trim(); p.readyMs = Date.now() - p.began; p.port = Number(new URL(p.address).port); p.token = new URL(p.address).hash.slice(1); return p
  }
  log() { try { return fs.readFileSync(path.join(this.data, 'logs', 'launcher.log'), 'utf8').slice(-3000) } catch { return '(no launcher.log)' } }
  request(method, url, body) {
    return new Promise((resolve, reject) => {
      const data = body === undefined ? null : JSON.stringify(body), q = http.request({ host: '127.0.0.1', port: this.port, method, path: url, timeout: 10000, headers: { Authorization: 'Bearer ' + this.token, ...(data === null ? {} : { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) }) } }, (r) => { const parts = []; r.on('data', (d) => parts.push(d)); r.on('end', () => { const j = JSON.parse(Buffer.concat(parts).toString('utf8')); if (r.statusCode === 200) resolve(j); else reject(new Error(url + ': ' + j.message)) }) })
      q.on('error', reject); q.on('timeout', () => q.destroy(new Error('no answer'))); q.end(data)
    })
  }
  state() { return this.request('GET', '/api/state') }
  async until(fits, ms = 30000) { const end = Date.now() + ms; let v = null; do { try { v = await this.state(); if (fits(v)) return v } catch (e) { v = { error: e.message } } await wait(100) } while (Date.now() < end); throw new Error('Not reached in ' + ms + ' ms: ' + fits + '\n' + JSON.stringify(v.error ? v : { session: v.session, solver: v.solver, files: v.files }) + '\n' + this.log()) }
  /** Opens the dashboard in Chromium. */
  async open() {
    this.trouble = []; this.page = await (await (await browserReady).newContext({ viewport: { width: 1440, height: 900 } })).newPage(); this.page.on('pageerror', (e) => this.trouble.push(e.message))
    await this.page.goto(this.address); await this.page.waitForFunction(() => document.documentElement.dataset.link === 'on', null, { timeout: 15000 }); return this.page
  }
  async quit() { const r = wine([toWindows(path.join(this.folder, EXE)), '--quit', '--data', toWindows(this.data)]); assert.equal(r.status, 0); await gone(); if (this.page) await this.page.context().close() }
}

/** The rules that hold in every state, for `seconds`; the numbers of the decisions afterwards. */
async function watch(p, seconds, chips) {
  const end = Date.now() + seconds * 1000, seen = { states: 0, tables: 0 }, last = new Map()
  while (Date.now() < end) {
    const v = await p.state(); seen.states++; const t = v.session.totals; assert.equal(t.confirmed, t.decisions); assert.equal(t.refused, 0); assert.equal(v.session.state, 'running')
    for (const g of v.tables) {
      seen.tables++; assert.equal(g.held, null, 'table ' + g.id + ': ' + JSON.stringify(g.held)); assert.equal(g.seats.reduce((n, s) => n + s.stack + (g.actor >= 0 ? s.total : 0), 0), chips * g.seats.length, 'chips at table ' + g.id)
      const cards = [...g.board, ...g.seats.flatMap((s) => s.cards)]; assert.equal(new Set(cards).size, cards.length); if (g.decision) assert.ok(g.decision.lastMs <= 1500 && g.decision.ms >= g.decision.lastMs); if (last.has(g.id)) assert.ok(g.stats.decisions >= last.get(g.id)); last.set(g.id, g.stats.decisions)
    }
    await wait(150)
  }
  const v = await p.state(); return { ...seen, hands: v.session.totals.hands, decisions: v.session.totals.decisions, late: v.session.totals.late, ...v.performance.latency }
}

// ---- the parts

let LOCAL = null, LOCAL_DATA = null, PROGRAM = null, DATA = [], p = null
/** The shortcuts of the app, wherever a Setup could put them. */
const shortcuts = () => (WIN ? [...[process.env.APPDATA, process.env.ProgramData].map((at) => path.join(at, 'Microsoft/Windows/Start Menu')), ...[process.env.USERPROFILE, process.env.PUBLIC].map((at) => path.join(at, 'Desktop'))] : [C]).filter((at) => fs.existsSync(at))
  .flatMap((at) => fs.readdirSync(at, { recursive: true }).map((f) => path.join(at, String(f)))).filter((f) => path.basename(f) === NAME + '.lnk')
const parts = {
  async 'Setup installs without questions: files, shortcuts, entry in Windows'() {
    const setup = file(/-Setup\.exe$/), from = Date.now(), r = wine([toWindows(setup), '/S'], 600000), took = Date.now() - from; assert.equal(r.status, 0); LOCAL = WIN ? process.env.LOCALAPPDATA : toLinux(wine(['cmd', '/c', 'echo %LOCALAPPDATA%']).stdout.trim()); LOCAL_DATA = path.join(LOCAL, NAME); PROGRAM = path.join(LOCAL, 'Programs', NAME); folders.add(PROGRAM)
    DATA = [].concat(JSON.parse(fs.readFileSync(path.join(PROGRAM, 'app/build.json'), 'utf8')).solver.data).map((d) => 'app/' + d.file); assert.ok(DATA.length)
    for (const f of [EXE, 'repair.dat', 'User Manual.pdf', 'READ ME FIRST.txt', 'app/runtime/node.exe', 'app/solver/mwcli.exe', 'app/solver/EightMax.exe', 'app/service/main.js', 'app/ui/index.html']) assert.ok(fs.existsSync(path.join(PROGRAM, f)), f + ' is missing'); for (const f of DATA) assert.ok(!fs.existsSync(path.join(PROGRAM, f)), f + ' is only in repair.dat until the first start')
    const found = shortcuts(); assert.equal(found.length, 2, 'shortcuts: ' + found); assert.equal(ours().length, 0, 'nothing runs after a silent installation')
    const all = fs.readdirSync(PROGRAM, { recursive: true }).map((f) => fs.statSync(path.join(PROGRAM, String(f)))).filter((s) => s.isFile()); return { tookMs: took, files: all.length, megabytes: Math.round(all.reduce((n, s) => n + s.size, 0) / 1e6), learned: DATA }
  },
  async 'the program starts for the first time: what the solver has learned is unpacked, files checked, service ready, solver tested, all checks in order'() {
    p = await Program.start(PROGRAM); await picture('launcher'); const page = await p.open(), v = await p.until((x) => x.solver.status === 'ready' && x.diagnostics.length && x.diagnostics.every((d) => d.status !== 'running'), 60000)
    assert.equal(v.files.ok, true, JSON.stringify(v.files)); assert.deepEqual(v.files.restored, [], 'nothing was repaired'); for (const f of DATA) assert.ok(fs.existsSync(path.join(PROGRAM, f)), f + ' is missing'); assert.deepEqual(v.diagnostics.filter((d) => d.status === 'fail'), []); assert.equal(v.session.state, 'idle'); await page.waitForFunction(() => !document.querySelector('#do-start').disabled, null, { timeout: 5000 })
    return { readyMs: p.readyMs, files: v.files.count, solver: v.solver.version, notes: v.diagnostics.filter((d) => d.status !== 'ok').map((d) => d.label + ': ' + d.text), running: ours().map((x) => x.name) }
  },
  async [TABLES + ' tables play with the Windows solver, started with the mouse']() {
    await p.page.locator('input[name=tables][value="' + TABLES + '"]').evaluate((x) => x.click()); await p.page.locator('input[name=speed][value="fast"]').evaluate((x) => x.click()); await p.page.click('#do-start'); const from = Date.now(), v = await p.until((x) => x.session.state === 'running', 120000); assert.equal(v.tables.length, TABLES)
    const opened = Date.now() - from, r = await watch(p, SECONDS, Math.round(v.session.config.stackBB * 100)); assert.ok(r.decisions > TABLES * SECONDS / 4, JSON.stringify(r)); await picture('dashboard', p.page); assert.equal(await p.page.locator('#grid article.table').count(), TABLES); return { openedMs: opened, ...r }
  },
  async 'Pause and Resume with the mouse'() {
    await p.page.click('#do-pause'); let v = await p.until((x) => x.session.state === 'paused' && !x.solver.busy); const n = v.session.totals.decisions; await wait(1500); assert.equal((await p.state()).session.totals.decisions, n); await p.page.click('#do-resume'); v = await p.until((x) => x.session.totals.decisions > n + 5); return { decisions: n }
  },
  async 'the solver file is deleted while tables play: pause, "Repair files", Resume'() {
    const solver = path.join(PROGRAM, 'app', 'solver', 'mwcli.exe'), before = fs.readFileSync(solver); native.takeAway(solver, WIN ? () => ours().filter((x) => x.name === 'mwcli.exe').map((x) => x.pid) : undefined); let v = await p.until((x) => x.session.state === 'paused'); assert.equal(v.session.reason.code, 'solver-missing')
    await p.page.click('#notes button:has-text("Check & repair")'); await p.page.click('#fi-repair'); v = await p.until((x) => x.files.state === 'done' && x.files.ok && x.solver.status === 'ready' && x.session.can.resume, 60000); assert.ok(before.equals(fs.readFileSync(solver)), 'the same file is back')
    const n = v.session.totals.decisions; await p.page.waitForFunction(() => !document.querySelector('#do-resume').disabled); await p.page.click('#do-resume'); await p.until((x) => x.session.totals.decisions > n + 10); return { restored: v.files.restored }
  },
  async 'the service crashes: it is started again at the same address, the page connects by itself, nothing plays by itself'() {
    const node = ours().find((x) => /node\.exe/i.test(x.command) && /main\.js/.test(x.command)); assert.ok(node, JSON.stringify(ours())); p.page.click('#t-play'); process.kill(node.pid, 'SIGKILL'); const from = Date.now(); await wait(300)
    const v = await p.until((x) => x.solver.status === 'ready', 60000), took = Date.now() - from; assert.equal(v.session.state, 'idle'); await p.page.waitForFunction(() => document.documentElement.dataset.link === 'on' && !document.querySelector('#do-start').disabled, null, { timeout: 20000 }); assert.equal(ours().filter((x) => /main\.js/.test(x.command)).length, 1); return { backAfterMs: took }
  },
  async 'a second start shows the running program and ends'() {
    const second = start([toWindows(path.join(PROGRAM, EXE)), '--no-browser']); const code = await Promise.race([second.ended, wait(15000).then(() => 'still running')]); assert.equal(code, 0); assert.equal(ours().filter((x) => x.name === EXE).length, 1); assert.equal(ours().filter((x) => /main\.js/.test(x.command)).length, 1)
  },
  async 'Solver study opens and closes'() {
    await p.request('POST', '/api/study/start', {}); const v = await p.until((x) => x.study.status === 'running' || x.study.status === 'error', 60000); assert.equal(v.study.status, 'running', v.study.text); assert.match((await native.page(v.study.url)).text, /EightMax/); await p.request('POST', '/api/study/stop', {}); await p.until((x) => x.study.status === 'off'); await wait(500); assert.equal(ours().filter((x) => /solver\\EightMax\.exe/i.test(x.command)).length, 0); return { url: v.study.url.replace(/\d+\/?$/, '…') }
  },
  async 'your own seat in a cash game with the mouse: help of the solver, review, replay; Stop keeps the game'() {
    const page = p.page, before = await p.state(); if (before.session.can.stop) await p.request('POST', '/api/session/stop', {}); await p.until((x) => x.session.can.start); await page.click('#t-play'); await page.waitForSelector('#setup:not([hidden])')
    for (const at of ['input[name=mode][value=cash]', '#you', 'input[name=seats][value="3"]', 'input[name=stack][value="50"]', 'input[name=speed][value=fast]']) await page.locator(at).evaluate((x) => x.click())
    await page.click('#setup-start'); let turns = 0, helped = 0, reviews = 0; const acts = (t) => t.actions.filter((a) => a.seat === 0).length
    for (const end = Date.now() + 120000; Date.now() < end && (turns < 5 || !reviews);) {
      const v = await p.until((x) => x.tables[0] && (x.tables[0].turn || x.tables[0].review), 30000), t = v.tables[0]; assert.ok(t.seats.every((x) => x.seat === 0 || x.folded || t.result || x.cards === null), 'hidden cards'); if (t.review && t.review.length) reviews++; if (!t.turn) { await wait(100); continue }
      if (!helped) { await page.click('#detail button:has-text("What would the solver do?")'); const h = await p.until((x) => x.tables[0].turn && x.tables[0].turn.hint && x.tables[0].turn.hint.state !== 'asking'); assert.equal(h.tables[0].turn.hint.state, 'ready', JSON.stringify(h.tables[0].turn.hint)); helped++ }
      const n = acts(t); await page.click('#detail .move.call'); turns++; await p.until((x) => x.tables[0].hand !== t.hand || acts(x.tables[0]) > n)
    }
    assert.ok(turns >= 5 && helped && reviews, JSON.stringify({ turns, helped, reviews })); await p.request('POST', '/api/session/stop', {}); await page.waitForSelector('#games-list li'); const { saves } = await p.request('GET', '/api/saves'), { session } = await p.state(); assert.equal(saves[0].mode, 'cash')
    const { hands } = await p.request('GET', '/api/hands?session=' + session.id + '&limit=5'), again = await p.request('GET', '/api/replay?session=' + session.id + '&table=1&hand=' + hands.at(-1).hand); assert.ok(again.frames.length > 2); return { turns, reviews, hands: session.totals.hands, steps: again.frames.length }
  },
  ...(PC_TEST ? { async '"Test this PC", quick, with its report'() {
    await p.request('POST', '/api/check/run', { length: 'quick' }); const v = await p.until((x) => x.check.state === 'done' || x.check.state === 'error', 300000); assert.equal(v.check.state, 'done', JSON.stringify(v.check)); const report = fs.readdirSync(path.join(p.data, 'reports')).filter((n) => n.endsWith('.json')); assert.equal(report.length, 1); return JSON.parse(fs.readFileSync(path.join(p.data, 'reports', report[0]), 'utf8'))
  } } : {}),
  async '"Close the app" in the dashboard ends every part'() {
    await p.page.click('#leave-ask'); await p.page.click('#leave-yes'); const from = Date.now(), code = await Promise.race([p.launcher.ended, wait(15000).then(() => 'still running')]); assert.equal(code, 0); await gone(); assert.deepEqual(p.trouble, []); await p.page.context().close(); return { ms: Date.now() - from }
  },
  // As people do it: Windows opens the shortcut, and nothing of this test is in the way, neither an address file nor "no browser".
  async 'a double click on the shortcut starts the app with its own window; when that is closed, every part ends'() {
    const link = shortcuts().find((f) => path.basename(path.dirname(f)) === 'Desktop'), notes = path.join(LOCAL_DATA, 'logs', 'launcher.log'), before = fs.statSync(notes).size, said = () => fs.readFileSync(notes).subarray(before).toString(), q = Object.assign(new Program(), { folder: PROGRAM, data: LOCAL_DATA })
    const soon = async (what, ms, look) => { for (const end = Date.now() + ms; ; await wait(200)) { const found = look(); if (found) return found; if (Date.now() > end) throw new Error('Not within ' + ms / 1000 + ' s: ' + what) } }
    try {
      const from = Date.now(), real = WIN && !native.IN_WINE; assert.ok(link, 'no shortcut on the desktop: ' + shortcuts())
      if (real) start([path.join(process.env.SystemRoot, 'explorer.exe'), link]); else start(['start', toWindows(link)])     // in Wine, "start" does what Explorer does
      await soon('the service is ready', 60000, () => /Service ready on port/.test(said())); const readyMs = Date.now() - from, running = ours().map((x) => x.name).sort(); assert.equal(running.filter((n) => n === EXE).length, 1)
      if (!real) { await soon('the launcher tries a browser', 15000, () => /Dashboard opened in the standard browser|No browser could be started/.test(said())); await q.quit(); return { readyMs, running, browser: 'none in Wine, so the page was not opened here' } }
      const edge = await soon('Microsoft Edge with our page', 30000, () => native.processes('--app=http://127.0.0.1:').find((x) => /^msedge\.exe$/i.test(x.name)))
      await soon('the page has connected, and the window of the launcher makes room for it', 30000, () => native.launchers().some((w) => w.minimised)); const openMs = Date.now() - from; await wait(2000); await picture('double-click')
      native.closeBrowser(edge.id); await gone(30000); await soon('Microsoft Edge has ended', 20000, () => !native.processes(path.join(LOCAL_DATA, 'browser')).length); return { readyMs, openMs, running, browser: 'Microsoft Edge' }
    } catch (e) { e.message += '\n' + said(); await q.quit().catch(() => native.kill(ours().map((x) => x.pid))); throw e }
  },
  async 'damaged and missing files are repaired at the next start, the last choices are there again, and the saved game goes on'() {
    const lost = ['app/service/session.js', 'app/ui/app.js', 'app/solver/mwcli.exe', ...DATA]; for (const f of lost) fs.rmSync(path.join(PROGRAM, f)); fs.appendFileSync(path.join(PROGRAM, 'app/service/main.js'), '// changed'); p = await Program.start(PROGRAM); const v = await p.until((x) => x.solver.status === 'ready')
    assert.equal(v.files.ok, true); assert.deepEqual([...v.files.restored].sort(), [...lost, 'app/service/main.js'].sort()); assert.equal(v.settings.last.mode, 'cash'); assert.equal(v.session.state, 'idle')
    const { saves } = await p.request('GET', '/api/saves'); await p.request('POST', '/api/save/continue', { id: saves[0].id }); const now = await p.until((x) => x.tables[0] && x.tables[0].turn, 60000), [t] = now.tables; assert.equal(now.session.config.mode, 'cash'); assert.ok(t.hand >= saves[0].hands, JSON.stringify([t.hand, saves[0]]))
    assert.equal(t.cash.seats.reduce((n, x) => n + x.boughtIn, 0), t.seats.reduce((n, x) => n + x.stack + x.total, 0) + t.cash.rake, 'no chip is lost'); await p.request('POST', '/api/session/stop', {}); await p.quit(); return { restored: v.files.restored, hand: t.hand }
  },
  async 'the uninstaller removes the program and keeps settings and history'() {
    // The uninstaller goes on in a copy of itself, so that it can delete itself.
    wine([toWindows(path.join(PROGRAM, 'Uninstall.exe')), '/S']); const end = Date.now() + 30000; while (fs.existsSync(PROGRAM) && Date.now() < end) await wait(200); assert.ok(!fs.existsSync(PROGRAM), 'the program folder is still there: ' + (fs.existsSync(PROGRAM) ? fs.readdirSync(PROGRAM) : ''))
    assert.ok(fs.existsSync(path.join(LOCAL_DATA, 'settings.json'))); assert.ok(fs.readdirSync(path.join(LOCAL_DATA, 'history')).length > 0); assert.deepEqual(shortcuts(), []); assert.equal(ours().length, 0)
  },
  // START-PLATFORMS.cmd of 6.10 failed because its paths depended on the folder it was started from. This program must work anywhere.
  async 'the portable program works in folders with spaces, brackets, &, %, !, umlauts and long names'() {
    const zip = file(/portable.*\.zip$/i), seen = {}
    for (const name of ['Program Files (x86) & Co', "100% it's! Käse ä^b;c,d=e", 'long ' + 'x'.repeat(120)]) {
      const at = path.join(C, name); fs.mkdirSync(at); native.unzip(zip, at); const [top] = fs.readdirSync(at), folder = fs.existsSync(path.join(at, EXE)) ? at : path.join(at, top), q = await Program.start(folder, { data: path.join(at, 'my data') })
      await q.until((x) => x.solver.status === 'ready'); await q.open(); await q.request('POST', '/api/session/start', { config: { tables: 2, mode: 'practice', seats: 6, stackBB: 25, speed: 'max', blinds: 'fixed', payouts: 'winner', seed: null } }); const v = await q.until((x) => x.session.totals.decisions > 20); assert.equal(v.session.totals.refused, 0); seen[name.slice(0, 30)] = q.readyMs; await q.quit(); assert.deepEqual(q.trouble, []); native.remove(at)
    }
    return { readyMs: seen }
  },
}

;(async () => {
  fs.mkdirSync(SCRATCH, { recursive: true }); const screen = WIN ? null : spawn('Xvfb', [DISPLAY, '-screen', '0', '1600x1000x24', '-nolisten', 'tcp'], { stdio: 'ignore' }); await wait(700)
  // Without pipes: programs that stay in the background would keep them open for ever.
  if (!WIN && !fs.existsSync(C)) { fs.mkdirSync(PREFIX, { recursive: true }); spawnSync(WINE, ['wineboot', '-i'], { env, stdio: 'ignore', timeout: 180000 }); assert.ok(fs.existsSync(path.join(C, 'windows')), 'Wine could not make its folder') }
  const server = (what) => { if (!WIN) spawnSync('/usr/lib/wine/wineserver64', [what], { env, stdio: 'ignore' }) }; server('-p600'); let failed = 0
  for (const [name, run] of Object.entries(parts)) {
    const from = Date.now(); let detail = null, error = null
    try { detail = (await run()) || null } catch (e) { error = e; failed++ }
    results.push({ name, ok: !error, seconds: +((Date.now() - from) / 1000).toFixed(1), ...(detail ? { detail } : {}), ...(error ? { error: String(error.stack || error).slice(0, 4000) } : {}) })
    console.log((error ? 'FAIL ' : 'ok   ') + name + ' (' + results.at(-1).seconds + ' s) ' + (detail ? JSON.stringify(detail).slice(0, 500) : '') + (error ? '\n' + results.at(-1).error : '')); if (error) await picture('failed-' + results.length).catch(() => {}); if (error && !/portable|double click/.test(name)) break
  }
  const all = Object.keys(parts).length; if (OUT) fs.writeFileSync(OUT, JSON.stringify({ environment: WHERE, when: new Date().toISOString(), release: fs.readdirSync(RELEASE), tables: TABLES, passed: results.length - failed, failed, notRun: all - results.length, results }, null, 1) + '\n')
  await (await browserReady).close(); server('-k'); if (screen) screen.kill(); console.log(failed ? 'FAILED' : results.length + ' of ' + all + ' parts passed (' + WHERE + ')'); process.exit(failed ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(2) })
