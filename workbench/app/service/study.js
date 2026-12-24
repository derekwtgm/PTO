// "Solver study": the full EightMax solver, a program of its own with its own page. Started and ended from the dashboard.
'use strict'
const fs = require('node:fs'), os = require('node:os'), net = require('node:net'), http = require('node:http'), crypto = require('node:crypto')
const { spawn } = require('node:child_process'), { EventEmitter } = require('node:events')

const READY = /Open:\s+http:\/\/127\.0\.0\.1:(\d{1,5})\/\s/
const REPAIR = 'Press "Check & repair" in the EightMax Workbench window, then start it again.'
const PROTECTION = 'Open Windows Security, look under "Protection history" and allow the file. ' + REPAIR
const TEXT = {
  off: 'Solver study is not running.',
  starting: 'Solver study is starting…',
  running: 'Solver study is running. Large calculations use up to half of the processor and can slow down tables that are playing.',
  missing: 'Solver study could not start because its program file is missing. Windows Security may have removed it. ' + PROTECTION,
  changed: 'Solver study was not started because its program file is not the original one. ' + REPAIR,
  blocked: 'Windows did not allow Solver study to start. ' + PROTECTION,
  slow: 'Solver study did not start in time. Close other programs, then start it again.',
  ended: 'Solver study could not start: the program closed again at once. Start it again. If that does not help, restart the PC.',
  closed: 'Solver study has closed unexpectedly. Results it had not saved are lost. You can start it again.',
}

/** Windows and Linux name "you may not start this" and "it is not there" differently. */
const startProblem = (code) => (code === 'ENOENT' ? 'missing' : ['EACCES', 'EPERM', 'UNKNOWN', 'EBUSY'].includes(code) ? 'blocked' : 'ended')

const freePort = () => new Promise((resolve, reject) => {
  const probe = net.createServer()
  probe.once('error', reject)
  probe.listen(0, '127.0.0.1', () => { const { port } = probe.address(); probe.close(() => resolve(port)) })
})

const sha256 = (file) => new Promise((resolve, reject) => {
  const hash = crypto.createHash('sha256')
  fs.createReadStream(file).on('error', reject).on('data', (d) => hash.update(d)).on('end', () => resolve(hash.digest('hex')))
})

const answers = (url) => new Promise((resolve) => {
  const req = http.get(url, { timeout: 3000, agent: false }, (res) => { res.destroy(); resolve(res.statusCode === 200) })
  req.on('timeout', () => req.destroy()); req.on('error', () => resolve(false))
})

class Study extends EventEmitter {
  /** o: { exe, sha256, dir (working folder), log, limitMs } */
  constructor(o) {
    super()
    this.exe = o.exe; this.sha256 = o.sha256; this.dir = o.dir; this.log = o.log; this.limitMs = o.limitMs || 45000
    this.threads = Math.max(1, Math.floor(os.availableParallelism() / 2))
    this.child = null; this.run = 0                       // run: which start a late answer belongs to
    this.now = { status: 'off', url: null, text: TEXT.off }
  }

  view() { return { ...this.now } }

  set(status, text, url = null) { this.now = { status, url, text: TEXT[text] }; this.emit('change') }

  /** Returns at once; the state shows how it went. Starting twice does nothing. */
  start() {
    if (this.now.status === 'starting' || this.now.status === 'running') return
    this.set('starting', 'starting')
    this.launch(++this.run).catch((e) => this.fail(startProblem(e.code), e.message))
  }

  async launch(run) {
    const current = () => run === this.run
    let hash
    try { hash = await sha256(this.exe) } catch (e) { if (current()) this.fail(startProblem(e.code), e.code); return }
    if (!current()) return
    if (hash !== this.sha256) return this.fail('changed', 'wrong SHA-256')
    const port = await freePort()
    if (!current()) return
    let child
    try {
      child = spawn(this.exe, ['--no-browser', '--port=' + port], { cwd: this.dir, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env, EIGHTMAX_THREADS: String(this.threads) } })
    } catch (e) { return this.fail(startProblem(e.code), e.code) }
    this.child = child
    this.timer = setTimeout(() => { if (current()) this.fail('slow', 'no answer in ' + this.limitMs + ' ms') }, this.limitMs)
    let text = '', complaint = ''
    child.on('error', (e) => { if (current()) this.fail(startProblem(e.code), e.code) })
    child.on('close', (code, signal) => {
      if (this.child === child) this.child = null
      if (current()) this.fail(this.now.status === 'running' ? 'closed' : 'ended', 'ended with ' + (signal || 'code ' + code) + (complaint ? ': ' + complaint.trim().split('\n')[0].slice(0, 200) : ''))
    })
    child.stderr.setEncoding('utf8').on('data', (d) => { if (complaint.length < 2000) complaint += d })
    child.stdout.setEncoding('utf8').on('data', (d) => {
      if (text === null) return                           // keep reading, or the program would stop at a full pipe
      text = (text + d).slice(-8192)
      const m = READY.exec(text)
      if (!m) return
      text = null
      this.confirm(Number(m[1]), current).catch((e) => { if (current()) this.fail('ended', e.message) })
    })
  }

  /** The program says that its page is ready. Only a page that really answers is shown to the user. */
  async confirm(port, current) {
    const url = 'http://127.0.0.1:' + port + '/'
    let good = await answers(url)
    for (let i = 0; !good && i < 10 && current(); i++) { await new Promise((r) => setTimeout(r, 300)); good = await answers(url) }
    if (!current()) return
    if (!good) return this.fail('slow', 'its page did not answer')
    clearTimeout(this.timer)
    this.log('Solver study is running on port ' + port + ' with ' + this.threads + ' threads')
    this.set('running', 'running', url)
  }

  fail(text, detail) {
    this.log('Solver study: ' + detail)
    this.end()
    this.set('failed', text)
  }

  /** Resolves when the program has ended. */
  stop() {
    const ended = this.end()
    if (this.now.status !== 'off') this.set('off', 'off')
    return ended
  }

  end() {
    this.run++; clearTimeout(this.timer)
    const child = this.child
    this.child = null
    if (!child || child.exitCode !== null || child.signalCode !== null || !child.pid) return Promise.resolve()
    return new Promise((resolve) => {
      const force = setTimeout(() => child.kill('SIGKILL'), 1000)
      child.once('close', () => { clearTimeout(force); resolve() })
      child.kill()
    })
  }
}

module.exports = { Study, TEXT }
