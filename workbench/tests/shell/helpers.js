'use strict'
// Shared by the tests of the shell. Everything is written below EMW_TEST_DIR (default: the system's temporary folder).
//   EMW_INPUTS  folder with the pinned solver files (see tools/tree.js)
//   EMW_WINE    a script that starts a Windows program under Wine: service, games and seat.test.js then use the Windows files and node.exe
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http'), net = require('node:net')
const { spawn, execFileSync } = require('node:child_process'), { randomBytes } = require('node:crypto')

const ROOT = path.resolve(__dirname, '../..'), SERVICE = path.join(ROOT, 'app/service')
const BASE = path.join(process.env.EMW_TEST_DIR || path.join(os.tmpdir(), 'emw-tests'), 'shell-' + process.pid)
const INPUTS = process.env.EMW_INPUTS || path.join(ROOT, '..', '..', 'inputs'), WINE = process.env.EMW_WINE || null
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
process.on('exit', () => fs.rmSync(BASE, { recursive: true, force: true }))

/** A new empty folder. */
let folders = 0
function folder(name = 'x') { const dir = path.join(BASE, ++folders + '-' + name); fs.mkdirSync(dir, { recursive: true }); return dir }

/** The program folder with the real core and solver. change(app folder) may break something in it. */
function programFolder(change, name = 'program (1) & test') {
  const dir = path.join(folder('tree'), name)
  require('../../tools/tree.js').build(WINE ? 'windows' : 'linux', dir, INPUTS)
  const app = path.join(dir, 'app')
  if (change) change(app)
  return app
}
/** A path as the tested program names it. */
const native = (file) => (WINE ? 'Z:' + file.replaceAll('/', '\\') : file)

/** What to start before main.js: node, or under Wine the relay with node.exe. */
let relay = null
function runtime(app) {
  if (!WINE) return [process.execPath]
  if (!relay) {
    relay = path.join(folder('relay'), 'relay.exe')
    execFileSync('x86_64-w64-mingw32-g++-posix', ['-municode', '-O2', '-static', '-o', relay, path.join(__dirname, 'relay.cpp')])
  }
  // The first program starts Wine's own services. They must not keep the pipes of this test open. Not only once: they end a few seconds after the last program,
  // and copying the program folder with its large files can take longer than that.
  execFileSync(WINE, ['cmd', '/c', 'exit'], { stdio: 'ignore' })
  return [WINE, relay, native(path.join(app, 'runtime/node.exe'))]
}

/** With the stand-in for the platform connector. */
const withFakePlatform = (app) => { fs.mkdirSync(path.join(app, 'service/platforms'), { recursive: true }); fs.copyFileSync(path.join(__dirname, 'fake-platform.js'), path.join(app, 'service/platforms/openpoker.js')) }

async function until(what, check, ms = 5000, every = 10) {
  const end = performance.now() + ms
  for (;;) {
    const x = await check()
    if (x) return x
    if (performance.now() > end) throw new Error('Did not happen within ' + ms + ' ms: ' + what)
    await wait(every)
  }
}

/** One request. o: { method, body, token, headers (added or, with undefined, removed) } */
function request(port, where, { method = 'GET', body, token, headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const h = { ...(token ? { Authorization: 'Bearer ' + token } : {}), ...headers }
    for (const k of Object.keys(h)) if (h[k] === undefined) delete h[k]
    const data = body === undefined ? undefined : typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)
    const req = http.request({ host: '127.0.0.1', port, path: where, method, headers: h, agent: false }, (res) => {
      const parts = []
      res.on('data', (d) => parts.push(d))
      res.on('end', () => { const text = Buffer.concat(parts).toString(); let json = null; try { json = JSON.parse(text) } catch { /* not JSON */ } resolve({ status: res.statusCode, headers: res.headers, text, json }) })
      res.on('error', reject)
    })
    req.on('error', reject)
    req.end(data)
  })
}

/** Sends bytes as they are and returns everything that comes back until the other side closes. */
function raw(port, bytes, { limit = 8000 } = {}) {
  return new Promise((resolve, reject) => {
    let text = ''
    const began = performance.now(), socket = net.connect(port, '127.0.0.1', () => { if (bytes) socket.write(bytes) })
    const timer = setTimeout(() => { socket.destroy(); reject(new Error('The server kept the connection open. So far: ' + text.slice(0, 200))) }, limit)
    socket.on('data', (d) => { text += d }); socket.on('error', () => {})
    socket.on('close', () => { clearTimeout(timer); resolve({ text, status: Number((/^HTTP\/1\.1 (\d+)/.exec(text) || [])[1]) || null, ms: performance.now() - began }) })
  })
}

/** An open dashboard: { states, last, ended, close(), when(what, check) } */
function openStream(port, token) {
  return new Promise((resolve, reject) => {
    const s = { states: [], times: [], ended: false, get last() { return this.states.at(-1) }, close() { req.destroy() }, when: (what, check, ms) => until(what, () => s.states.length && check(s.last) && s.last, ms) }
    const req = http.get({ host: '127.0.0.1', port, path: '/api/stream', headers: { Authorization: 'Bearer ' + token }, agent: false }, (res) => {
      s.status = res.statusCode; s.headers = res.headers
      let rest = ''
      res.setEncoding('utf8')
      res.on('data', (d) => { const lines = (rest + d).split('\n'); rest = lines.pop(); for (const l of lines) { s.states.push(JSON.parse(l)); s.times.push(performance.now()) } })
      res.on('close', () => { s.ended = true }); res.on('error', () => {})
      resolve(s)
    })
    req.on('error', (e) => { s.ended = true; reject(e) })
  })
}

/** main.js as a child process, with this test in the role of the launcher. */
class Service {
  constructor({ app, data = folder('data'), args = ['--launcher'], cwd = data, env = {} }) {
    this.app = app; this.data = data; this.token = args[args.indexOf('--token') + 1 || args.length] || randomBytes(32).toString('hex'); this.events = []; this.log = ''; this.exit = null; this.home = folder('home')
    const [exe, ...before] = runtime(app)
    this.child = spawn(exe, [...before, native(path.join(app, 'service/main.js')), ...args], { cwd, stdio: [args.includes('--launcher') ? 'pipe' : 'ignore', 'pipe', 'pipe'], env: { ...process.env, HOME: this.home, ...env } })
    let rest = ''
    this.child.stdout.setEncoding('utf8').on('data', (d) => { const lines = (rest + d).split('\n'); rest = lines.pop(); for (const l of lines) this.events.push({ ...JSON.parse(l), at: performance.now() }) })
    this.child.stderr.setEncoding('utf8').on('data', (d) => { this.log += d })
    this.child.stdin?.on('error', () => {})
    this.ended = new Promise((resolve) => this.child.on('close', (code, signal) => { this.exit = { code, signal, at: performance.now() }; resolve(this.exit) }))
    services.add(this)
  }

  static async start(o) {
    const s = new Service(o)
    try {
      if (!o.args) s.hello(o.hello)
      s.port = (await s.event('ready', undefined, 20000)).port
      if (o.solver !== false) await until('the solver is ready', async () => (await s.get('/api/state')).json.solver.status === 'ready', 20000, 50)
      return s
    } catch (e) { s.child.kill('SIGKILL'); throw e }
  }

  send(message) { this.child.stdin.write(JSON.stringify(message) + '\n') }
  hello(o = {}) { this.token = o.token || this.token; this.send({ op: 'hello', v: 1, token: this.token, port: 0, data: native(this.data), files: { state: 'done', ok: true, count: 41, at: Date.now(), restored: [], problems: [], antivirus: false, text: 'All 41 program files are complete.' }, restarted: 0, ...o }) }
  event(ev, check = () => true, ms = 8000) { return until('event ' + ev + ' (log: ' + this.log.slice(-500) + ')', () => this.events.find((e) => e.ev === ev && check(e)) || (this.exit && ev !== 'fatal' ? Promise.reject(new Error('The service ended with code ' + this.exit.code + ': ' + this.log.slice(-800))) : null), ms) }
  get(where) { return request(this.port, where, { token: this.token }) }
  post(where, body) { return request(this.port, where, { method: 'POST', token: this.token, body }) }
  async good(where, body) { const r = await this.post(where, body); if (r.status !== 200) throw new Error(where + ' answered ' + r.status + ' ' + r.text); return r.json }
  stream() { return openStream(this.port, this.token) }
  async state() { return (await this.get('/api/state')).json }
  /** Other programs can need this computer at the same time. What the app has stopped only because the solver was too slow goes on, as if the user had pressed "Resume" or "Try again". */
  async goOn({ session, tables }) {
    if (session.state === 'paused' && ['check-too-slow', 'check-failed', 'all-held'].includes(session.reason?.code)) await this.post('/api/session/resume', {})
    else if (session.state === 'running') for (const t of tables) if (t.held?.code === 'too-slow') await this.post('/api/table/release', { table: t.id })
  }
}
const services = new Set()
process.on('exit', () => { for (const s of services) if (!s.exit) s.child.kill('SIGKILL') })

/** Process ids of programs whose command line contains a text (Linux only). */
function processes(text) {
  return fs.readdirSync('/proc').filter((d) => /^\d+$/.test(d)).filter((pid) => { try { return fs.readFileSync('/proc/' + pid + '/cmdline', 'utf8').includes(text) && Number(pid) !== process.pid } catch { return false } }).map(Number)
}

module.exports = { ROOT, SERVICE, INPUTS, WINE, wait, until, folder, native, programFolder, withFakePlatform, request, raw, openStream, Service, processes }
