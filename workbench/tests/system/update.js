#!/usr/bin/env node
'use strict'
// The update as people do it, with the real files of two releases. The earlier Setup is installed and used: games, hands with reviews, charts, a range, a
// scenario, a training. While its app is open and tables play, the new Setup is run with its windows. Then every file must be the new one, and
// everything that was saved must be there and go on. After that the same with the two portable ZIPs, also with the old program left open.
// On Linux it runs in Wine, NOT in Windows; on Windows itself it is started by tests/windows/run.js, because it deletes the installed app with its history.
//   node tests/system/update.js <earlier release folder> <new release folder> <scratch folder> [--helper <helper.exe of tests/package>] [--shots <folder>] [--out result.json]
// Parts run one after the other, because each one goes on with what the one before has left.
const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), { spawn, spawnSync } = require('node:child_process'), assert = require('node:assert/strict')
const native = require('../windows/native.js'), { WIN, WHERE } = native, { sha256, list: filesOf } = require('../../tools/tree.js')
if (WIN && process.env.GITHUB_ACTIONS !== 'true') { console.error('Only for a computer that is thrown away afterwards: this test deletes the installed app with its settings and history.'); process.exit(2) }

const args = process.argv.slice(2), option = (name) => { const i = args.indexOf('--' + name); return i < 0 ? null : path.resolve(args.splice(i, 2)[1]) }
const SHOTS = option('shots'), OUT = option('out'), HELPER = option('helper'), [BEFORE, NOW, SCRATCH] = args.map((x) => path.resolve(x))
if (!SCRATCH) { console.error('node tests/system/update.js <earlier release folder> <new release folder> <scratch folder> [--helper <helper.exe>] [--shots <folder>] [--out result.json]'); process.exit(2) }
const NAME = 'EightMax Workbench', EXE = NAME + '.exe', PREFIX = path.join(SCRATCH, 'prefix'), wait = (ms) => new Promise((r) => setTimeout(r, ms)), results = []
const file = (release, ending) => { const f = fs.readdirSync(release).filter((n) => ending.test(n)); assert.equal(f.length, 1, 'one file like ' + ending + ' in ' + release); return path.join(release, f[0]) }
const about = (release) => JSON.parse(fs.readFileSync(path.join(release, 'BUILD-IDENTITY.json'), 'utf8')), OLD = about(BEFORE), NEW = about(NOW)

// ---- Wine, or Windows itself

let DISPLAY = null, helper = HELPER; const WINE = '/usr/lib/wine/wine64', C = WIN ? 'C:\\' : path.join(PREFIX, 'drive_c')
const env = () => native.environment({}, { HOME: process.env.HOME, PATH: '/usr/bin:/bin', LANG: 'C.UTF-8', WINEPREFIX: PREFIX, WINEDEBUG: '-all', WINEDLLOVERRIDES: 'mscoree,mshtml=;winemenubuilder.exe=d', DISPLAY })
const wine = ([program, ...list], ms = 120000) => { const r = spawnSync(...native.command(WINE, program, list), { env: env(), encoding: 'utf8', timeout: ms }); if (r.error) throw r.error; return r }
const start = ([program, ...list]) => { const p = spawn(...native.command(WINE, program, list), { env: env(), stdio: 'ignore' }), x = { over: null }; x.ended = new Promise((r) => p.on('exit', (code) => { x.over = { code }; r(code) })); return x }
const toLinux = (w) => WIN ? w : path.join(C, w.slice(3).replaceAll('\\', '/')), toWindows = (l) => WIN ? path.resolve(l) : l.startsWith(C + '/') ? 'C:\\' + l.slice(C.length + 1).replaceAll('/', '\\') : 'Z:' + l.replaceAll('/', '\\')
const soon = (promise, ms, what) => Promise.race([promise, wait(ms).then(() => { throw new Error('Not within ' + ms / 1000 + ' s: ' + what) })])
const picture = (name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); native.shot(path.join(SHOTS, name + '.png'), null, DISPLAY) } }

// The windows of Setup, used by the same small program as in tests/package.
const SETUP = NAME + ' Setup', ask = (...list) => { const r = wine([toWindows(helper), ...list], 300000); assert.equal(r.status, 0, list.join(' ') + ': ' + r.stdout + r.stderr); return r.stdout }
const sees = (text, name, seconds = 60) => { const all = ask('read', SETUP, text, String(seconds)); picture(name); return all.trim().split('\n').map((l) => l.trim().split('|').slice(5).join('|')) }

// ---- the app

const browserReady = native.browser()
class Program {
  /** Starts the program like a double-click, only without its own browser window, and waits until the service is ready. */
  static async start(folder) {
    const p = new Program(), note = path.join(SCRATCH, 'address-' + Date.now() + '.txt'); p.folder = folder; p.launcher = start([toWindows(path.join(folder, EXE)), '--no-browser', '--url-file', toWindows(note)])
    for (const end = Date.now() + 90000; !fs.existsSync(note) || !/#[0-9a-f]{64}$/.test(fs.readFileSync(note, 'utf8').trim()); await wait(50)) { if (p.launcher.over || Date.now() > end) throw new Error('The program did not get ready: ' + JSON.stringify(p.launcher.over) + '\n' + said()) }
    p.address = fs.readFileSync(note, 'utf8').trim(); const u = new URL(p.address); p.port = Number(u.port); p.token = u.hash.slice(1); return p
  }
  request(method, url, body) {
    return new Promise((resolve, reject) => {
      const data = body === undefined ? null : JSON.stringify(body), q = http.request({ host: '127.0.0.1', port: this.port, method, path: url, timeout: 60000, headers: { Authorization: 'Bearer ' + this.token, ...(data === null ? {} : { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) }) } }, (r) => { const parts = []; r.on('data', (d) => parts.push(d)); r.on('end', () => { const text = Buffer.concat(parts).toString(); if (r.statusCode >= 300) reject(new Error(method + ' ' + url + ': ' + r.statusCode + ' ' + text)); else resolve(/json/.test(r.headers['content-type']) ? JSON.parse(text) : text) }) })
      q.on('error', reject); q.on('timeout', () => q.destroy(new Error('no answer: ' + url))); q.end(data)
    })
  }
  get(url) { return this.request('GET', '/api/' + url) }
  post(url, body = {}) { return this.request('POST', '/api/' + url, body) }
  async until(fits, ms = 60000) { const end = Date.now() + ms; let v = null; do { v = await this.get('state').catch((e) => ({ error: e.message })); if (!v.error && fits(v)) return v; await wait(100) } while (Date.now() < end); throw new Error('Not reached in ' + ms + ' ms: ' + fits + '\n' + JSON.stringify(v.error || { session: v.session, solver: v.solver, files: v.files, library: v.library }) + '\n' + said()) }
  /** Everything is checked, and the solver has answered its known questions. Tables play only while a page is open, so the parts that play open one. */
  ready() { return this.until((v) => v.solver.status === 'ready' && v.diagnostics.length && v.diagnostics.every((d) => d.status !== 'running'), 120000) }
  /** A calculation of the study library that takes longer: waits for it and gives back what came out. */
  async job(url, body) { const { job } = body ? await this.post(url, body) : await this.get(url); await this.until((v) => !v.library.job, 300000); return this.get('library/calculation?id=' + job) }
  async open() {
    this.trouble = []; this.page = await (await (await browserReady).newContext({ viewport: { width: 1440, height: 900 } })).newPage(); this.page.on('pageerror', (e) => this.trouble.push(e.message))
    await this.page.goto(this.address); await this.page.waitForFunction(() => document.documentElement.dataset.link === 'on', null, { timeout: 15000 }); return this.page
  }
  async close() { if (this.page) { await this.page.context().close(); this.page = null; assert.deepEqual(this.trouble, []) } }
  async quit() { await this.close(); assert.equal(wine([toWindows(path.join(this.folder, EXE)), '--quit']).status, 0); assert.equal(await soon(this.launcher.ended, 30000, 'the program ends'), 0) }
}

// ---- what a person has saved

let DATA = null, PROGRAM = null, p = null, mine = null
const said = () => { try { return fs.readFileSync(path.join(DATA, 'logs', 'launcher.log'), 'utf8').slice(-2500) } catch { return '(no launcher.log)' } }
/** Everything that was saved, as the app itself gives it out. */
async function kept(p) {
  const { settings } = await p.get('state'), one = (url, list) => Promise.all(list.map(({ id }) => p.get(url + id))), { hands } = await p.get('library/hands?limit=100'), { calculations } = await p.get('library/calculations'), { sessions } = await p.get('sessions'), { sessions: trainings } = await p.get('library/training')
  return { settings: { last: settings.last, showCards: settings.showCards, profiles: settings.profiles }, saves: (await p.get('saves')).saves, sessions: sessions.map(({ current, ...s }) => s), played: await Promise.all(sessions.map((s) => p.get('hands?limit=20&session=' + s.id))), hands: await one('library/hand?id=', hands), calculations: await one('library/calculation?id=', calculations),
    ranges: (await p.get('library/ranges')).ranges, scenarios: (await p.get('library/scenarios')).scenarios, trainings, answers: await Promise.all(trainings.map((t) => p.get('library/training?question=1&id=' + t.id))), progress: await p.get('library/progress') }
}
const counts = (x) => ({ games: x.saves.length, sessions: x.sessions.length, hands: x.hands.length, reviews: x.hands.filter((h) => h.review).length, calculations: x.calculations.length, ranges: x.ranges.filter((r) => !r.ready).length, scenarios: x.scenarios.filter((s) => !s.ready).length, trainings: x.trainings.length })
/** What was saved, as the new app gives it out: reviews and calculations of an earlier build of the solver say so, and nothing else is different. */
const REVIEWED = 'An earlier build of solver 5.41 made this review. "Review again" asks the one in this program.', CALCULATED = 'An earlier build of solver 5.41 has calculated this. The one in this program can come to other numbers.'
const told = (x) => { const old = (r) => r && r.build !== NEW.solver.build; return { ...x, hands: x.hands.map((h) => old(h.review) ? { ...h, review: { ...h.review, notes: [...(h.review.notes || []), REVIEWED] } } : h), calculations: x.calculations.map((c) => old(c) ? { ...c, changed: CALCULATED } : c) } }
const builds = (x) => ({ reviews: [...new Set(x.hands.map((h) => h.review?.build))], calculations: [...new Set(x.calculations.map((c) => c.build))] })
/** Every file of the program folder against the list of the release; `also` may be there too. */
function same(folder, release, also = []) {
  const have = filesOf(folder), want = Object.keys(release.program), wrong = want.filter((f) => have.includes(f) && sha256(fs.readFileSync(path.join(folder, f))) !== release.program[f].sha256), missing = want.filter((f) => !have.includes(f)), more = have.filter((f) => !want.includes(f) && !also.includes(f))
  assert.deepEqual({ wrong, missing, more }, { wrong: [], missing: [], more: [] }); return want.length
}
const isNew = (v, release = NEW) => { assert.equal(v.app.build, release.build); assert.equal(v.solver.version, release.solver.version); assert.equal(v.solver.build, release.solver.build); assert.equal(v.files.ok, true, JSON.stringify(v.files)); assert.deepEqual(v.diagnostics.filter((d) => d.status === 'fail'), []) }

// ---- the parts

const GAME = { tables: 2, mode: 'tournament', seats: 6, stackBB: 25, speed: 'max', blinds: 'rising', payouts: 'top3', seed: 614 }
const parts = {
  async 'the earlier Setup is installed, and its app starts'() {
    const from = Date.now(); assert.equal(wine([toWindows(file(BEFORE, /-Setup\.exe$/)), '/S'], 600000).status, 0); const tookMs = Date.now() - from, local = WIN ? process.env.LOCALAPPDATA : toLinux(wine(['cmd', '/c', 'echo %LOCALAPPDATA%']).stdout.trim())
    DATA = path.join(local, NAME); PROGRAM = path.join(local, 'Programs', NAME); p = await Program.start(PROGRAM); const v = await p.ready(); isNew(v, OLD); await p.open(); return { tookMs, build: v.app.build, solver: v.solver.version + ' ' + v.solver.build }
  },
  async 'it is used: settings, two games, two hands with reviews, two kept calculations, a range, a scenario, a training'() {
    await p.post('settings', { showCards: false }); await p.post('profile/save', { name: 'My evening game', config: { ...GAME, tables: 4 } })
    await p.post('session/start', { config: GAME }); await p.until((v) => v.session.totals.decisions > 60, 180000); await p.post('session/stop'); await p.until((v) => v.session.can.start)
    const { page } = p; await page.click('#t-play'); await page.waitForSelector('#setup:not([hidden])'); for (const at of ['input[name=mode][value=cash]', '#you', 'input[name=seats][value="3"]', 'input[name=stack][value="50"]', 'input[name=speed][value=fast]']) await page.locator(at).evaluate((x) => x.click())
    await page.click('#setup-start'); const own = new Set()
    for (const end = Date.now() + 240000; own.size < 3; ) {
      assert.ok(Date.now() < end, 'three hands with own decisions'); const v = await p.until((x) => x.tables[0] && x.tables[0].turn, 60000), t = v.tables[0], acts = (x) => x.actions.filter((a) => a.seat === 0).length, n = acts(t); own.add(t.hand); await page.click('#detail .move.call'); await p.until((x) => x.tables[0].hand !== t.hand || acts(x.tables[0]) > n)
    }
    const hands = []; for (const hand of [...own].slice(0, 2)) hands.push((await p.post('library/hand/keep', { table: 1, hand })).id); await p.post('session/stop'); await p.until((v) => v.session.can.start)
    await p.post('library/hand/change', { id: hands[0], star: true, tags: ['evening'], note: 'Too loose? Ask the solver again.' }); await p.job('library/review', { ids: hands })
    const chart = await p.get('library/chart?players=6&depthBB=25&position=BTN&version=5.41'), c = chart.job ? await p.job('library/chart?players=6&depthBB=25&position=BTN&version=5.41') : chart; await p.post('library/calculation/keep', { id: c.id, title: 'Button at 25' })
    const { decisions } = await p.get('library/hand?id=' + hands[0]), step = decisions.find((d) => d.seat === 0).step, compared = await p.job('library/compare', { id: hands[0], step }); await p.post('library/calculation/keep', { id: compared.id, title: 'Three versions', note: 'All-in or not?' })
    await p.post('library/range/save', { name: 'The one on my left', text: '22+, A2s+, K9s+, AT+, KQ' }); const { ready, ...first } = (await p.get('library/scenarios')).scenarios.find((x) => x.ready); await p.post('library/scenario/save', { scenario: { ...first, id: undefined, name: 'Mine before the flop' } })
    let t = await p.post('library/training/start', { scenario: first.id, questions: 2, seed: 7 }); const id = t.session.id; for (const end = Date.now() + 120000; t.state !== 'question'; t = await p.get('library/training?id=' + id)) { assert.ok(Date.now() < end, 'a question: ' + t.state); await wait(200) }
    await p.post('library/training/answer', { id, question: 1, type: t.question.here.toCall ? 'call' : 'check', amount: 0 }); await p.post('library/training/end', { id })
    mine = await kept(p); assert.deepEqual(counts(mine), { games: 2, sessions: 2, hands: 2, reviews: 2, calculations: 2, ranges: 1, scenarios: 1, trainings: 1 }); assert.deepEqual(builds(mine), { reviews: [OLD.solver.build], calculations: [OLD.solver.build] }); assert.equal(mine.trainings[0].answered, 1); return { ...counts(mine), decisionsInProgress: mine.progress.total.decisions }
  },
  async 'the new Setup is run while tables play: it says that this version is already there, closes the app and ends well'() {
    await p.post('session/start', { config: { ...GAME, speed: 'normal', seed: 41 } }); await p.until((v) => v.session.totals.decisions > 20, 120000); const s = start([toWindows(file(NOW, /-Setup\.exe$/))])
    const first = sees('is already on this PC', 'setup-1'); assert.ok(first.some((t) => t.includes('Version ' + NEW.version + ' is already on this PC. Click Install to install it again.')), JSON.stringify(first)); assert.ok(first.some((t) => t.includes('If the program is open, Setup closes it first.')), JSON.stringify(first))
    const from = Date.now(); ask('press', SETUP, 'Install'); sees(NAME + ' is ready', 'setup-2', 240); const tookMs = Date.now() - from; ask('tick', SETUP, '&Start', '0'); ask('press', SETUP, 'Finish')
    assert.equal(await soon(s.ended, 30000, 'Setup ends'), 0); assert.equal(await soon(p.launcher.ended, 10000, 'the old app has ended'), 0); await p.close(); return { tookMs }
  },
  async 'every file of the program is the one of the new build, and the program itself says so'() {
    const files = same(PROGRAM, NEW, ['Uninstall.exe']), to = path.join(SCRATCH, 'check.json'), told = {}
    for (const how of ['--check', '--repair']) { fs.rmSync(to, { force: true }); assert.equal(wine([toWindows(path.join(PROGRAM, EXE)), how, '--out', toWindows(to)]).status, 0); const r = JSON.parse(fs.readFileSync(to, 'utf8')); assert.deepEqual([r.ok, r.problems || [], r.restored || []], [true, [], []]); told[how] = r.count }
    return { files, told }
  },
  async 'the new app starts, and everything that was saved is there'() {
    p = await Program.start(PROGRAM); const v = await p.ready(); isNew(v); await p.open(); assert.deepEqual(v.files.restored, []); const now = await kept(p), added = now.saves.filter((s) => !mine.saves.some((m) => m.id === s.id))
    assert.equal(added.length, 1, 'the game that was playing when Setup closed the app was saved, too'); assert.equal(now.sessions.length, mine.sessions.length + 1)
    now.saves = now.saves.filter((s) => s !== added[0]); const i = now.sessions.findIndex((s) => !mine.sessions.some((m) => m.id === s.id)); now.sessions.splice(i, 1); now.played.splice(i, 1); assert.deepEqual({ ...now, settings: { ...now.settings, last: null } }, told({ ...mine, settings: { ...mine.settings, last: null } })); return { ...counts(now), alsoSaved: added[0].hands ?? null, solver: v.solver.build, saidToBeOfAnEarlierSolver: now.hands.filter((h) => h.review?.notes?.includes(REVIEWED)).length + now.calculations.filter((c) => c.changed === CALCULATED).length }
  },
  async 'the saved games go on, and a new chart comes from the new solver'() {
    const { saves } = await p.get('saves'), went = {}; for (const s of saves) { await p.post('save/continue', { id: s.id }); const v = await p.until((x) => x.session.state === 'running' && x.tables.length && (x.tables[0].turn || x.session.totals.decisions > s.decisions + 10 || (s.decisions === undefined && x.session.totals.decisions > 10)), 120000); assert.equal(v.session.totals.refused, 0); went[s.mode + ', ' + v.tables.length + (v.tables.length > 1 ? ' tables' : ' table')] = v.tables[0].hand; await p.post('session/stop'); await p.until((x) => x.session.can.start) }
    const x = await p.get('library/chart?players=6&depthBB=25&position=BTN&version=5.41'), c = x.job ? await p.job('library/chart?players=6&depthBB=25&position=BTN&version=5.41') : x; assert.equal(c.build, NEW.solver.build, 'a new chart comes from the new solver'); return went
  },
  // This is what the progress report tells people to do who have used the study library with the first files.
  async 'study library, Hands, "Choose all on this page", Review: every review comes from the new solver now, and the notes stay'() {
    const { page } = p, before = await kept(p); await page.click('#t-library'); await page.waitForSelector('#library-all'); await page.check('#library-all'); await page.click('#library-review'); await p.until((v) => v.library.job, 10000); await p.until((v) => !v.library.job, 300000); if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, 'reviewed.png') }) }
    const now = await kept(p); assert.deepEqual(builds(now), { reviews: [NEW.solver.build], calculations: [OLD.solver.build] }); assert.ok(now.hands.every((h) => !h.review.notes?.includes(REVIEWED)), 'no review is said to be of an earlier solver any more'); assert.deepEqual(now.hands.map((h) => [h.hand.id, h.hand.star, h.hand.tags, h.hand.note, h.review.decisions.length]), before.hands.map((h) => [h.hand.id, h.hand.star, h.hand.tags, h.hand.note, h.review.decisions.length])); await p.quit()
    return { score: Object.fromEntries(now.hands.map((h, i) => ['hand ' + (i + 1), before.hands[i].review.score + ' -> ' + h.review.score])) }
  },
  async 'portable: with the old program open, the new one only shows that; after closing it and deleting its folder, the new one runs with everything saved'() {
    const at = path.join(C, 'EightMax é portable'), [old, now] = ['old', 'new'].map((n) => path.join(at, n)); for (const x of [old, now]) fs.mkdirSync(x, { recursive: true }); native.unzip(file(BEFORE, /portable.*\.zip$/i), old); native.unzip(file(NOW, /portable.*\.zip$/i), now); const [a, b] = [old, now].map((x) => path.join(x, NAME))
    p = await Program.start(a); isNew(await p.ready(), OLD); const saved = await kept(p); assert.equal(await soon(start([toWindows(path.join(b, EXE)), '--no-browser']).ended, 30000, 'the second program ends'), 0); assert.equal((await p.get('state')).app.build, OLD.build, 'the old one is still the one that runs')
    await p.quit(); native.remove(a); p = await Program.start(b); const v = await p.ready(); isNew(v); assert.deepEqual(await kept(p), told(saved)); await p.quit(); same(b, NEW); native.remove(at); return { ...counts(saved), build: v.app.build }
  },
}

;(async () => {
  fs.mkdirSync(SCRATCH, { recursive: true }); let screen = null
  if (!WIN) {
    const to = path.join(SCRATCH, 'display'), fd = fs.openSync(to, 'w'); screen = spawn('Xvfb', ['-displayfd', '3', '-screen', '0', '1600x1000x24', '-nolisten', 'tcp'], { stdio: ['ignore', 'ignore', 'ignore', fd] }); while (!fs.readFileSync(to, 'utf8').trim()) await wait(50); DISPLAY = ':' + fs.readFileSync(to, 'utf8').trim(); fs.mkdirSync(PREFIX, { recursive: true })
    spawnSync(WINE, ['wineboot', '-i'], { env: env(), stdio: 'ignore', timeout: 180000 }); assert.ok(fs.existsSync(path.join(C, 'windows')), 'Wine could not make its folder')      // without pipes: programs that stay in the background would keep them open for ever
    if (!helper) { helper = path.join(SCRATCH, 'helper.exe'); const r = spawnSync('x86_64-w64-mingw32-g++-posix', ['-std=c++20', '-O1', '-municode', '-static', '-s', path.join(__dirname, '../package/helper.cpp'), '-o', helper, '-lgdi32', '-lole32', '-luuid'], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr) }
  }
  const server = (what) => { if (!WIN) spawnSync('/usr/lib/wine/wineserver64', [what], { env: env(), stdio: 'ignore' }) }; server('-p600'); let failed = 0
  for (const [name, run] of Object.entries(parts)) {
    const from = Date.now(); let detail = null, error = null; try { detail = (await run()) || null } catch (e) { error = e; failed++ }
    results.push({ name, ok: !error, seconds: +((Date.now() - from) / 1000).toFixed(1), ...(detail ? { detail } : {}), ...(error ? { error: String(error.stack || error).slice(0, 6000) } : {}) })
    console.log((error ? 'FAIL ' : 'ok   ') + name + ' (' + results.at(-1).seconds + ' s) ' + (detail ? JSON.stringify(detail).slice(0, 500) : '') + (error ? '\n' + results.at(-1).error : '')); if (error) { try { picture('failed-' + results.length) } catch { /* only a help */ } break }
  }
  const all = Object.keys(parts).length; if (OUT) fs.writeFileSync(OUT, JSON.stringify({ environment: WHERE, when: new Date().toISOString(), from: { build: OLD.build, solver: OLD.solver.build }, to: { build: NEW.build, solver: NEW.solver.build }, passed: results.length - failed, failed, notRun: all - results.length, results }, null, 1) + '\n')
  await (await browserReady).close(); server('-k'); if (screen) screen.kill(); console.log(failed ? 'FAILED' : results.length + ' of ' + all + ' parts passed (' + WHERE + ')'); process.exit(failed ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(2) })
