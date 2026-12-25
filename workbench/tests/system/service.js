'use strict'
// Starts a built program folder the way the launcher does: node + main.js with pipes, then talks to it like the dashboard.
const { spawn } = require('node:child_process'), { randomBytes } = require('node:crypto'), fs = require('node:fs'), path = require('node:path'), http = require('node:http')

class Service {
  constructor(app, { data, node = path.join(app, 'runtime', process.platform === 'win32' ? 'node.exe' : 'node'), env = {} } = {}) {
    this.app = app; this.data = data; this.node = fs.existsSync(node) ? node : process.execPath; this.env = env
    this.token = randomBytes(32).toString('hex'); this.messages = []; this.log = ''; this.waiters = []
  }

  async start({ port = 0, restarted = 0 } = {}) {
    fs.mkdirSync(this.data, { recursive: true })
    this.child = spawn(this.node, [path.join(this.app, 'service', 'main.js'), '--launcher'], { cwd: this.data, stdio: ['pipe', 'pipe', 'pipe'], env: { PATH: process.env.PATH, HOME: process.env.HOME, ...this.env } })
    this.exited = new Promise((r) => this.child.on('close', (code, signal) => { this.over = { code, signal }; for (const w of this.waiters.splice(0)) w(); r(this.over) }))
    this.child.stderr.on('data', (d) => { this.log = (this.log + d).slice(-200000) }); this.child.stdin.on('error', () => {})
    let rest = ''; this.child.stdout.setEncoding('utf8').on('data', (s) => { rest += s; const lines = rest.split('\n'); rest = lines.pop(); for (const l of lines) this.messages.push(JSON.parse(l)); for (const w of this.waiters.splice(0)) w() })
    this.say({ op: 'hello', v: 1, token: this.token, port, data: this.data, files: { state: 'done', ok: true, count: 1, at: Date.now(), restored: [], problems: [], antivirus: false, text: 'All program files are complete.' }, restarted })
    const m = await this.message((x) => x.ev === 'ready' || x.ev === 'fatal', 20000)
    if (m.ev === 'fatal') throw new Error(m.text)
    this.port = m.port; return this
  }

  say(x) { this.child.stdin.write(JSON.stringify(x) + '\n') }

  /** The next message (from index `since`) that fits. */
  async message(fits, ms = 5000, since = 0) {
    const end = Date.now() + ms
    for (;;) {
      const m = this.messages.slice(since).find(fits); if (m) return m
      if (this.over) throw new Error('The service ended: ' + JSON.stringify(this.over) + '\n' + this.log)
      if (Date.now() > end) throw new Error('No such message in ' + ms + ' ms: ' + fits + '\n' + this.log.slice(-2000))
      await new Promise((r) => { const t = setTimeout(r, Math.min(200, Math.max(1, end - Date.now()))); this.waiters.push(() => { clearTimeout(t); r() }) })
    }
  }

  request(method, url, body, headers = {}) {
    return new Promise((resolve, reject) => {
      const data = body === undefined ? null : typeof body === 'string' ? body : JSON.stringify(body)
      const q = http.request({ host: '127.0.0.1', port: this.port, method, path: url, headers: { Authorization: 'Bearer ' + this.token, ...(data === null ? {} : { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) }), ...headers } }, (r) => { const parts = []; r.on('data', (d) => parts.push(d)); r.on('end', () => { const text = Buffer.concat(parts).toString('utf8'); let json = null; try { json = JSON.parse(text) } catch { /* not JSON */ } resolve({ status: r.statusCode, headers: r.headers, text, json }) }) })
      q.on('error', reject); if (data !== null) q.write(data); q.end()
    })
  }
  async get(url) { const r = await this.request('GET', url); if (r.status !== 200) throw new Error(url + ' ' + r.status + ' ' + r.text.slice(0, 300)); return r.json }
  async post(url, body = {}) { const r = await this.request('POST', url, body); if (r.status !== 200) throw Object.assign(new Error(url + ' ' + r.status + ' ' + r.text.slice(0, 300)), { reply: r.json }); return r.json }
  state() { return this.get('/api/state') }

  /** An open stream is a connected dashboard. visit(state) is called for every state. */
  async stream(visit = () => {}) {
    const s = { count: 0, last: null }
    await new Promise((resolve, reject) => {
      s.request = http.get({ host: '127.0.0.1', port: this.port, path: '/api/stream', headers: { Authorization: 'Bearer ' + this.token } }, (r) => {
        if (r.statusCode !== 200) return reject(new Error('stream ' + r.statusCode))
        let rest = ''; r.setEncoding('utf8').on('data', (t) => { rest += t; const lines = rest.split('\n'); rest = lines.pop(); for (const l of lines) if (l.trim()) { s.last = JSON.parse(l); s.count++; visit(s.last) } })
        r.on('close', () => { s.closed = true }); resolve()
      }); s.request.on('error', (e) => { s.closed = true; reject(e) })
    })
    s.close = () => s.request.destroy()
    return s
  }

  async until(fits, ms = 20000, what = String(fits)) {
    const end = Date.now() + ms; let v
    do { v = await this.state(); if (fits(v)) return v; await new Promise((r) => setTimeout(r, 50)) } while (Date.now() < end)
    throw new Error('Not reached in ' + ms + ' ms: ' + what + '\nsession: ' + JSON.stringify(v.session) + '\nsolver: ' + JSON.stringify(v.solver))
  }

  async quit() { if (!this.over) { this.say({ op: 'quit' }); await Promise.race([this.exited, new Promise((r) => setTimeout(r, 5000).unref())]); if (!this.over) { this.child.kill('SIGKILL'); throw new Error('The service did not exit by itself') } } return this.over }
}

/** The service of a program that its launcher has started (note: the file of --url-file). It answers the same questions, but its end goes through "EightMax Workbench.exe --quit". */
class Attached extends Service {
  constructor(app, { data, note, exe }) { super(app, { data }); const url = new URL(fs.readFileSync(note, 'utf8').trim()); this.port = Number(url.port); this.token = url.hash.slice(1); this.exe = exe }
  async start() { return this }
  async quit() { return { code: await new Promise((r) => { const p = spawn(this.exe, ['--quit', '--data', this.data], { stdio: 'ignore' }); p.on('exit', r); p.on('error', () => r(null)) }) } }
}

module.exports = { Service, Attached }
