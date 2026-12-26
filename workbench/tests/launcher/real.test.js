// The launcher with the real program: everything from tools/tree.js, the real service and the real solver. With EMW_PROGRAM the
// program folder of a finished release, which on Windows is the only way.
'use strict'
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), http = require('node:http')
const { ROOT, WORK, INPUTS, NAME, EXE, takeAway, sleep, until, win, sha256, read, finishProgram, processesOf } = require('./bench.js')

const { LATER } = require('../../tools/pack.js')
const real = process.env.EMW_PROGRAM || path.join(WORK, 'real', NAME)
/** The real program folder, made again when one of its sources has changed. */
async function program() {
  if (process.env.EMW_PROGRAM) return
  if (!fs.existsSync(path.join(ROOT, 'app/service/main.js'))) throw new Error('app/service/main.js does not exist yet')
  const { build, list } = require(path.join(ROOT, 'tools/tree.js')), of = (dir) => list(dir).map((f) => f + sha256(fs.readFileSync(path.join(dir, f)))).join()
  const stamp = sha256(['app', 'launcher', 'tools', 'installer'].map((d) => of(path.join(ROOT, d))).join())
  if (read(path.join(WORK, 'real.stamp')) === stamp) return
  fs.rmSync(path.join(WORK, 'real'), { recursive: true, force: true }); fs.mkdirSync(real, { recursive: true })
  build('windows', real, INPUTS); fs.writeFileSync(path.join(real, 'User Manual.pdf'), '%PDF-1.4 stand-in\n'); fs.writeFileSync(path.join(real, 'READ ME FIRST.txt'), 'stand-in\r\n')
  await finishProgram(real); for (const rel of list(real).filter(LATER)) fs.rmSync(path.join(real, rel)); fs.writeFileSync(path.join(WORK, 'real.stamp'), stamp)      // as in the portable ZIP
}

/** Calls the service like the dashboard does. */
function call(l, method, where, body) {
  const url = new URL(read(l.urlFile))
  return new Promise((resolve, reject) => {
    const r = http.request({ host: '127.0.0.1', port: url.port, method, path: where, headers: { authorization: 'Bearer ' + url.hash.slice(1), 'content-type': 'application/json', origin: url.origin } }, (res) => { let t = ''; res.setEncoding('utf8').on('data', (d) => { t += d }).on('end', () => resolve({ status: res.statusCode, body: t.startsWith('{') ? JSON.parse(t) : t })) })
    r.on('error', reject); r.end(method === 'POST' ? JSON.stringify(body || {}) : undefined)
  })
}
/** An open dashboard page: holds the stream and remembers the newest state. */
async function dashboard(l) {
  const url = new URL(read(l.urlFile)), page = { state: null, close: null }
  const r = http.get({ host: '127.0.0.1', port: url.port, path: '/api/stream', headers: { authorization: 'Bearer ' + url.hash.slice(1) } }, (res) => {
    let rest = ''
    res.setEncoding('utf8').on('data', (d) => { const lines = (rest + d).split('\n'); rest = lines.pop(); for (const line of lines) { const at = line.indexOf('{'); if (at >= 0) try { page.state = JSON.parse(line.slice(at)) } catch { /* not a state */ } } }).on('error', () => {})
  })
  r.on('error', () => {}); page.close = () => r.destroy()
  await until('the first state', 8000, () => page.state)
  return page
}

module.exports = [
  ['start, play, emergency stop, exit', async (t) => {
    await program()
    const folder = await t.folder(NAME, real), l = t.start(folder); await l.ready(30000)
    const ready = Math.round(performance.now() - l.began), page = await dashboard(l)
    assert.equal(page.state.app.launcher, true); assert.equal(page.state.files.ok, true)
    await until('the solver is ready', 20000, () => page.state.session.can.start)
    const config = { ...page.state.settings.last, tables: 2 }, started = await call(l, 'POST', '/api/session/start', { config }); assert.equal(started.status, 200, JSON.stringify(started.body))
    await until('decisions', 40000, () => page.state.session.totals.decisions >= 6)
    const v = await l.until('the window follows', (w) => w.headline === page.state.session.text || /playing/.test(w.headline)); assert.match(v.body, /stays awake during play/)
    assert.equal(page.state.app.hotkey, /Ctrl \+ Alt \+ F12 stops all play/.test(v.all), 'the dashboard and the small window say the same about the key')
    await l.click('emergency'); await until('stopped', 5000, () => page.state.session.state === 'emergency'); await l.until('told', (w) => w.headline === 'Emergency stop: all play has stopped')
    await sleep(400); assert.equal(processesOf(folder).filter((p) => p.line.includes('mwcli.exe')).length, 0, 'no solver goes on')
    await l.click('exit'); assert.equal(await l.end(), 0); await sleep(200); assert.deepEqual(processesOf(t.home).map((p) => p.line), []); assert.ok(!l.log().includes(l.url.hash.slice(1)) && !l.serviceLog().includes(l.url.hash.slice(1)))
    return 'ready after ' + ready + ' ms, ' + page.state.session.totals.decisions + ' decisions'
  }],

  ['the dashboard is closed while it plays, then opened again', async (t) => {
    await program(); const l = t.start(await t.folder(NAME, real)); await l.ready(30000); const page = await dashboard(l); await until('the solver is ready', 20000, () => page.state.session.can.start)
    assert.equal((await call(l, 'POST', '/api/session/start', { config: { ...page.state.settings.last, tables: 1 } })).status, 200); await until('playing', 20000, () => page.state.session.state === 'running'); page.close()
    await l.until('the question', (w) => w.headline === 'Play is paused because the dashboard was closed', 9000); const again = await dashboard(l)
    assert.equal(again.state.session.state, 'paused'); await l.until('open', (w) => /Dashboard\nOpen/.test(w.all)); again.close(); await l.close(); assert.equal(await l.end(), 0)
  }],

  ['the solver program is taken away while it plays', async (t) => {
    await program(); const folder = await t.folder(NAME, real), solver = path.join(folder, 'app/solver/mwcli.exe'), l = t.start(folder); await l.ready(30000); const page = await dashboard(l); await until('the solver is ready', 20000, () => page.state.session.can.start)
    assert.equal((await call(l, 'POST', '/api/session/start', { config: { ...page.state.settings.last, tables: 2 } })).status, 200); await until('decisions', 40000, () => page.state.session.totals.decisions >= 4)
    takeAway(solver, () => processesOf(folder).filter((p) => p.line.includes('mwcli.exe')))
    await until('the service has asked for a check by itself', 30000, () => page.state.files.state === 'done' && page.state.files.problems.some((p) => p.path === 'app/solver/mwcli.exe' && p.problem === 'missing')); assert.equal(page.state.session.state, 'paused')
    const v = await l.until('the window says so too', (w) => w.headline === 'A program file is missing or damaged'); assert.ok(v.minimised, 'and stays out of the way'); await sleep(1000)
    assert.equal((await call(l, 'POST', '/api/files/repair')).status, 200); await until('it is back', 20000, () => page.state.files.ok && page.state.solver.status === 'ready' && page.state.session.can.resume); assert.deepEqual(page.state.files.restored, ['app/solver/mwcli.exe'])
    const before = page.state.session.totals.decisions; assert.equal((await call(l, 'POST', '/api/session/resume')).status, 200); await until('it plays on', 30000, () => page.state.session.totals.decisions > before + 2)
    assert.equal(l.log().match(/Service started/g).length, 1, 'the service was not started again'); await l.click('exit'); assert.equal(await l.end(), 0)
  }],

  ['repairs asked for in the dashboard', async (t) => {
    await program(); const folder = await t.folder(NAME, real), l = t.start(folder); await l.ready(30000); const page = await dashboard(l); fs.rmSync(path.join(folder, 'app/ui/charts.js'))
    assert.equal((await call(l, 'POST', '/api/files/check')).status, 200); await until('told', 10000, () => page.state.files.state === 'done' && !page.state.files.ok); assert.equal(page.state.files.problems[0].path, 'app/ui/charts.js')
    await sleep(1000); assert.equal((await call(l, 'POST', '/api/files/repair')).status, 200); await until('repaired', 10000, () => page.state.files.state === 'done' && page.state.files.ok); assert.ok(fs.existsSync(path.join(folder, 'app/ui/charts.js')))
    assert.equal((await call(l, 'POST', '/api/exit')).status, 200); assert.equal(await l.end(), 0)
  }],

  ['from a folder with an odd name and a very long path', async (t) => {
    await program(); const folder = await t.folder("a & b (1) [x] 100% %TEMP% !x! ^ it's é 日本/" + 'p'.repeat(100) + '/' + 'q'.repeat(100) + '/' + NAME, real), l = t.start(folder); await l.ready(30000)
    const page = await dashboard(l); await until('the solver works there', 20000, () => page.state.session.can.start)
    const [solver, files] = ['solver', 'files'].map((id) => page.state.diagnostics.find((d) => d.id === id)); await until('checked', 20000, () => page.state.diagnostics.find((d) => d.id === 'solver')?.status === 'ok'); assert.ok(solver && files)
    page.close(); assert.equal(await l.end(9000), 0)
    return win(path.join(folder, 'app/solver/mwcli.exe')).length + ' characters to the solver'
  }],
]
