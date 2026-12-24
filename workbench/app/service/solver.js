'use strict'
// Runs the EightMax solver: one short-lived process per decision, a limited number at the same time. Two ways of deciding are in the
// same program: 5.40, which needs the file live540.dat beside it, and the old 5.39.
const { spawn } = require('node:child_process')
const { createHash } = require('node:crypto')
const { EventEmitter } = require('node:events')
const fs = require('node:fs/promises'), os = require('node:os')
const { LIMIT_MS } = require('./decision.js')

const MAX_REPLY = 64 * 1024
const MISSING = 'The solver program is missing. Windows Security may have removed it. Open "Check & repair" and choose "Repair files".'
const NO_DATA = 'A part of the solver is missing or damaged. Open "Check & repair" and choose "Repair files".'
const BLOCKED = 'Windows did not allow the solver to start. Windows Security may be blocking it. Open "Check & repair" to see what to do.'
const WRONG = 'The solver program is damaged or not the expected version. Open "Check & repair" and choose "Repair files".'

/** code: aborted late missing blocked not-ready refused-input crash bad-reply */
class SolverError extends Error { constructor(code, message) { super(message); this.name = 'SolverError'; this.code = code } }

// Questions with known answers. TIE: the board is a royal flush and both players split, so calling 100 into 180 returns 140 of 280, a
// gain of exactly 40 chips; once in each way of deciding. OPEN: an ordinary first decision, to see that what was learned is there.
const FLAT = new Array(32).fill(1).join(' '), NO_PRIZE = '0 0 0 0 0 0 0 0'
const TIE = '1 0 1 20 40 0 0 0 0 0 0 0 1040 1040 0 0 0 0 0 0 0 1 5 32 36 40 44 48 ' + NO_PRIZE + ' 0 7 1 0 1 0 1 0 1 0 1 0 1 0 2 100'
const OPEN = '2 500 1 50 100 10 0 0 0 0 0 3 2500 2500 2500 2500 2500 2500 2500 2500 50 49 0 ' + NO_PRIZE + ' 0 0'
const TIE539 = '3 0 5 100 0 0 1 32 36 40 44 48 1000 0 10 0 900 100 110 0 ' + new Array(6).fill('0 0 10 1').join(' ') + ' 0 ' + NO_PRIZE + ' ' + FLAT

class Solver extends EventEmitter {
  #queue = []; #active = new Set(); #status = 'starting'; #text = 'The solver is starting'; #checked = false

  /** data: { file, sha256 } of live540.dat, or null when only the program itself is checked. args: what the program is started with, for the new and the old way. */
  constructor({ exe, sha256, build, version = '5.40', data = null, slots, args = ['--live540'], oldArgs = ['--live539'], now = () => performance.now() }) {
    super()
    this.exe = exe; this.sha256 = sha256; this.build = build; this.version = version; this.data = data; this.args = args; this.oldArgs = oldArgs; this.now = now
    this.slots = slots || Math.min(10, Math.max(1, os.availableParallelism() - 1))
  }

  #set(status, text) {
    if (this.#status === status && this.#text === text) return
    this.#status = status; this.#text = text; this.emit('status', this.status())
  }

  status() { return { status: this.#status, text: this.#text, version: this.version, build: this.build, busy: this.#active.size, queued: this.#queue.length, slots: this.slots } }

  /** Are the program and its data file there and exactly the released ones? */
  async verify() {
    this.#checked = false
    const no = (status, text) => { this.#set(status, text); return { ok: false, code: status, text } }
    for (const { file, sha256, gone, wrong } of [{ file: this.exe, sha256: this.sha256, gone: MISSING, wrong: WRONG }, ...(this.data ? [{ ...this.data, gone: NO_DATA, wrong: NO_DATA }] : [])]) {
      let data
      try { data = await fs.readFile(file) } catch (e) { const missing = e.code === 'ENOENT' || e.code === 'ENOTDIR'; return no(missing ? 'missing' : 'blocked', missing ? gone : BLOCKED) }
      if (createHash('sha256').update(data).digest('hex') !== sha256) return no('failed', wrong)
    }
    this.#checked = true
    if (this.#status !== 'ready') this.#set('starting', 'The solver is starting')
    return { ok: true, code: 'ok', text: 'The solver program is the released EightMax ' + this.version + '.' }
  }

  /** Asks the known questions. Only after this the solver counts as ready. */
  async selfTest() {
    if (!this.#checked) return { ok: false, ms: null, text: this.#text }
    const began = this.now(), limit = 20000   // the first start of a program can be slow while Windows checks it
    try {
      const ask = async (id, wire, old) => { const x = await this.#ask({ id, wire, old, deadline: began + limit, test: true }); return { ...x.reply, solveMs: x.solveMs, value: (type) => (Array.isArray(x.reply.choices) ? x.reply.choices : []).find((c) => c.type === type)?.value } }
      const tie = await ask(1, TIE), open = await ask(2, OPEN), old = await ask(3, TIE539, true)
      const ok = [tie, open, old].every((x, i) => x.build === this.build && x.id === i + 1) && Math.abs(tie.value('call') - 40) < 1e-9 && tie.value('fold') === 0 &&
        open.samples >= 4096 && open.learned === true && Number.isFinite(open.value('raise')) && old.exact === true && old.type === 'call' && Math.abs(old.continueEV - 40) < 1e-9
      if (!ok) { this.#set('failed', WRONG); return { ok: false, ms: null, text: 'The solver gave a wrong answer to a question with a known answer.' } }
      this.#set('ready', 'Ready, EightMax ' + this.version)
      return { ok: true, ms: Math.round(open.solveMs), text: 'The solver answers correctly. One decision took ' + Math.round(open.solveMs) + ' ms.' }
    } catch (e) {
      if (this.#status !== 'missing' && this.#status !== 'blocked') this.#set('failed', e.code === 'late' ? 'The solver did not answer in time.' : 'The solver could not be started correctly.')
      return { ok: false, ms: null, text: this.#text }
    }
  }

  /** Asks one question. Rejects with SolverError; a late or aborted question leaves no process behind. */
  decide(q) {
    if (this.#status !== 'ready') return Promise.reject(new SolverError(['missing', 'blocked'].includes(this.#status) ? this.#status : 'not-ready', this.#text))
    return this.#ask(q)
  }

  #ask({ id, wire, old = false, signal, deadline = this.now() + LIMIT_MS, test = false }) {
    return new Promise((resolve, reject) => {
      const job = { id, wire, old, signal, deadline, test, queued: this.now(), done: false, child: null, timer: null }
      const finish = (fn, value) => {
        if (job.done) return
        job.done = true; clearTimeout(job.timer); signal?.removeEventListener('abort', job.abort)
        const at = this.#queue.indexOf(job); if (at >= 0) this.#queue.splice(at, 1)
        fn(value)
      }
      job.succeed = (reply) => { const t = this.now(); finish(resolve, { reply, waitMs: job.started - job.queued, solveMs: t - job.started }) }
      job.fail = (code, message) => { finish(reject, new SolverError(code, message)); this.#kill(job) }
      job.abort = () => job.fail('aborted', 'The question was withdrawn')
      if (signal?.aborted) return job.abort()
      signal?.addEventListener('abort', job.abort, { once: true })
      job.timer = setTimeout(() => job.fail('late', 'The solver did not answer in time'), Math.max(0, deadline - this.now()))
      this.#queue.push(job); this.#next()
    })
  }

  #next() {
    while (this.#queue.length && this.#active.size < this.slots) this.#start(this.#queue.shift())
  }

  #start(job) {
    job.started = this.now(); this.#active.add(job)
    let out = '', child
    const release = () => { clearTimeout(job.reaper); if (this.#active.delete(job)) this.#next() }
    const spawnFailed = (e) => {
      const missing = e.code === 'ENOENT'
      if (missing || ['EACCES', 'EPERM', 'UNKNOWN', 'EBUSY'].includes(e.code)) { this.#set(missing ? 'missing' : 'blocked', missing ? MISSING : BLOCKED); job.fail(this.#status, this.#text) } else job.fail('crash', 'The solver could not be started')
      release()
    }
    try { child = spawn(this.exe, job.old ? this.oldArgs : this.args, { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true }) } catch (e) { return spawnFailed(e) }
    job.child = child; job.release = release
    child.on('error', (e) => { if (child.pid === undefined) spawnFailed(e); else job.fail('crash', 'The solver stopped unexpectedly') })
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', (s) => { out += s; if (out.length > MAX_REPLY) job.fail('bad-reply', 'The solver answer was too long') })
    child.stdout.on('error', () => {})
    child.stdin.on('error', () => {})   // the program may end before it has read everything; "close" tells the outcome
    child.on('close', (code) => {
      if (!job.done) {
        if (code === 2 || code === 3) job.fail('refused-input', 'The solver could not calculate this situation')
        else if (code === 4 && !job.old) { this.#set('missing', NO_DATA); job.fail('missing', NO_DATA) }
        else if (code !== 0) job.fail('crash', 'The solver stopped unexpectedly')
        else {
          let reply; try { reply = JSON.parse(out) } catch { /* below */ }
          if (reply && typeof reply === 'object') job.succeed(reply); else job.fail('bad-reply', 'The solver answer was not readable')
        }
      }
      release()
    })
    child.stdin.end(job.wire + '\n')
  }

  /**
   * Ends the process of a question, with one order only. Windows refuses the second order for a process that is just ending
   * ("access denied"), and Node reports a refusal as an 'error' of the child while kill() still runs, which leads here again.
   */
  #kill(job) {
    if (!job.child || job.reaper || job.child.exitCode !== null || job.child.signalCode !== null) return
    job.reaper = setTimeout(job.release, 5000)   // a process that Windows does not end must not block the slot for ever
    job.reaper.unref()
    job.child.kill('SIGKILL')
  }

  /** Withdraws every question of a game and ends its process now. A start-up test plays nothing and goes on. */
  killAll() { for (const job of [...this.#queue, ...this.#active]) if (!job.test) job.fail('aborted', 'The question was withdrawn') }
}

module.exports = { Solver, SolverError }
