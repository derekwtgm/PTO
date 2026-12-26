'use strict'
// Runs the EightMax solver: one short-lived process per question, a limited number at the same time. All versions are in the same program
// (versions.js); 5.41 and 5.40 need the files beside it that hold what they have learned.
// Two lanes: decisions at the tables have one of their own, so they never wait behind the work of the study library.
const { spawn } = require('node:child_process')
const { createHash } = require('node:crypto')
const { EventEmitter } = require('node:events')
const fs = require('node:fs'), os = require('node:os')
const { LIMIT_MS } = require('./decision.js')
const { VERSIONS, NEWEST } = require('./versions.js')
const { Refusal } = require('./errors.js')

const LANES = Object.freeze({ play: { most: 64 * 1024, ms: LIMIT_MS }, study: { most: 1024 * 1024, ms: 10000 } })      // most: the longest answer in bytes; ms: the usual time for one
const MISSING = 'The solver program is missing. Windows Security may have removed it. Open "Check & repair" and choose "Repair files".'
const NO_DATA = 'A part of the solver is missing or damaged. Open "Check & repair" and choose "Repair files".'
const BLOCKED = 'Windows did not allow the solver to start. Windows Security may be blocking it. Open "Check & repair" to see what to do.'
const WRONG = 'The solver program is damaged or not the expected version. Open "Check & repair" and choose "Repair files".'

/** code: aborted late missing blocked not-ready refused-input crash bad-reply. reason: what the program itself said about it, or ''. */
class SolverError extends Refusal { constructor(code, message, reason = '') { super(code, message + (reason ? ': ' + reason : '')); this.name = 'SolverError'; this.reason = reason } }

// Questions with known answers, each version once. ACES: four aces on the turn against an all-in, which nobody can beat any more, so a call wins the
// whole pot of 1,080 chips. TIE: the board is a royal flush and both players split, so calling 100 into 180 returns 140 of 280, a gain of exactly
// 40 chips. OPEN: an ordinary first decision with two aces, to see that what was learned is there: to go on with them is worth more than to fold. Whether 5.41
// calls or raises does not matter here, and a raise that its strategy never makes is not even listed.
const FLAT = new Array(32).fill(1).join(' '), NO_PRIZE = '0 0 0 0 0 0 0 0', FIRST = '500 1 50 100 10 0 0 0 0 0 3 2500 2500 2500 2500 2500 2500 2500 2500 50 49 0'
const KNOWN = [
  ['5.41', 'hand 38 1 0 1 20 40 0 0 0 0 0 0 0 1040 1040 0 0 0 0 0 0 50 51 4 48 49 47 2 5 1 0 1 0 1 0 1 0 2 1000', (x, value) => x.method === 'exact' && value('call') === 1080 && value('fold') === 0],
  ['5.41', 'hand 24 2 ' + FIRST + ' 0', (x, value) => x.method === 'played' && x.learned === true && x.samples > 0 && Math.max(value('raise') ?? -1, value('call') ?? -1) > 0],
  ['5.40', '3 0 1 20 40 0 0 0 0 0 0 0 1040 1040 0 0 0 0 0 0 0 1 5 32 36 40 44 48 ' + NO_PRIZE + ' 0 7 1 0 1 0 1 0 1 0 1 0 1 0 2 100', (x, value) => Math.abs(value('call') - 40) < 1e-9 && value('fold') === 0],
  ['5.40', '4 ' + FIRST + ' ' + NO_PRIZE + ' 0 0', (x, value) => x.samples >= 4096 && x.learned === true && Number.isFinite(value('raise'))],
  ['5.39', '5 0 5 100 0 0 1 32 36 40 44 48 1000 0 10 0 900 100 110 0 ' + new Array(6).fill('0 0 10 1').join(' ') + ' 0 ' + NO_PRIZE + ' ' + FLAT, (x) => x.exact === true && x.type === 'call' && Math.abs(x.continueEV - 40) < 1e-9],
]

/** The check sum of a file, read piece by piece: what a version has learned can have more than 300 MB. */
const sha256Of = (file) => new Promise((resolve, reject) => {
  const hash = createHash('sha256')
  fs.createReadStream(file, { highWaterMark: 1024 * 1024 }).on('error', reject).on('data', (d) => hash.update(d)).on('end', () => resolve(hash.digest('hex')))
})
/** What the program has written about its trouble, as one short line. */
const said = (text) => text.replace(/[^\x20-\x7e]+/g, ' ').replace(/^ *bad question: /, '').trim().slice(0, 200)

class Solver extends EventEmitter {
  #lanes = { play: { waiting: [], active: new Set() }, study: { waiting: [], active: new Set() } }
  #status = 'starting'; #text = 'The solver is starting'; #checked = false

  /**
   * data: [{ version, file, sha256 }] of what the versions have learned; without it only the program itself is checked. playing(): do tables play now? Then study
   * work gets one process, else half of the slots. before: arguments in front of those of a version (tests).
   */
  constructor({ exe, sha256, build, version = NEWEST, data = [], slots, before = [], playing = () => false, log = () => {}, now = () => performance.now() }) {
    super()
    this.exe = exe; this.sha256 = sha256; this.build = build; this.version = version; this.data = data; this.before = before; this.playing = playing; this.log = log; this.now = now
    this.slots = slots || Math.min(10, Math.max(1, os.availableParallelism() - 1))
  }

  #set(status, text) {
    if (this.#status === status && this.#text === text) return
    this.#status = status; this.#text = text; this.emit('status', this.status())
  }

  /** busy and queued: decisions of the tables. study: what is calculated beside them. */
  status() { const { play, study } = this.#lanes; return { status: this.#status, text: this.#text, version: this.version, build: this.build, busy: play.active.size, queued: play.waiting.length, slots: this.slots, study: study.active.size } }

  /** Are the program and its data files there and exactly the released ones? */
  async verify() {
    this.#checked = false
    const no = (status, text) => { this.#set(status, text); return { ok: false, code: status, text } }
    for (const { file, sha256, gone, wrong } of [{ file: this.exe, sha256: this.sha256, gone: MISSING, wrong: WRONG }, ...this.data.map((d) => ({ ...d, gone: NO_DATA, wrong: NO_DATA }))]) {
      let sum
      try { sum = await sha256Of(file) } catch (e) { const missing = e.code === 'ENOENT' || e.code === 'ENOTDIR'; return no(missing ? 'missing' : 'blocked', missing ? gone : BLOCKED) }
      if (sum !== sha256) return no('failed', wrong)
    }
    this.#checked = true
    if (this.#status !== 'ready') this.#set('starting', 'The solver is starting')
    return { ok: true, code: 'ok', text: 'The solver program is the released EightMax ' + this.version + '.' }
  }

  /** Asks the known questions. Only after this the solver counts as ready. */
  async selfTest() {
    if (!this.#checked) return { ok: false, ms: null, text: this.#text }
    const deadline = this.now() + 20000   // the first start of a program can be slow while Windows checks it
    try {
      const times = []
      for (const [i, [version, wire, right]] of KNOWN.entries()) {
        const { reply: x, solveMs } = await this.#ask({ args: VERSIONS[version].args, wire, deadline, test: true }), choices = Array.isArray(x.choices) ? x.choices : []
        if (x.build !== this.build || x.id !== i + 1 || !right(x, (type) => choices.find((c) => c.type === type)?.value)) { this.#set('failed', WRONG); return { ok: false, ms: null, text: 'The solver gave a wrong answer to a question with a known answer.' } }
        times.push(solveMs)
      }
      this.#set('ready', 'Ready, EightMax ' + this.version)
      return { ok: true, ms: Math.round(times[1]), text: 'The solver answers correctly. One decision took ' + Math.round(times[1]) + ' ms.' }
    } catch (e) {
      if (this.#status !== 'missing' && this.#status !== 'blocked') this.#set('failed', e.code === 'late' ? 'The solver did not answer in time.' : 'The solver could not be started correctly.')
      return { ok: false, ms: null, text: this.#text }
    }
  }

  /** Asks a version for one decision at a table: { reply, waitMs, solveMs }. Rejects with SolverError; a late or aborted question leaves no process behind. */
  async decide({ wire, version = NEWEST, signal, deadline }) { this.#needReady(); return this.#ask({ args: VERSIONS[version].args, wire, signal, deadline }) }

  /**
   * Asks the program anything it can answer (docs/design-6.14.md 1) and returns the answer as it is; whoever asks has to check it. deadline: in the time of
   * performance.now(), the wait in the lane counts too. most: the longest answer in bytes.
   */
  async ask({ args, wire, signal, deadline, lane = 'study', most }) { this.#needReady(); return (await this.#ask({ args, wire, signal, deadline, lane, most })).reply }

  #needReady() { if (this.#status !== 'ready') throw new SolverError(['missing', 'blocked'].includes(this.#status) ? this.#status : 'not-ready', this.#text) }

  #ask({ args, wire, signal, lane = 'play', deadline = this.now() + LANES[lane].ms, most = LANES[lane].most, test = false }) {
    return new Promise((resolve, reject) => {
      const job = { args, wire, signal, deadline, most, test, lane, queued: this.now(), done: false, child: null, timer: null }, { waiting } = this.#lanes[lane]
      const finish = (fn, value) => {
        if (job.done) return
        job.done = true; clearTimeout(job.timer); signal?.removeEventListener('abort', job.abort)
        const at = waiting.indexOf(job); if (at >= 0) waiting.splice(at, 1)
        fn(value)
      }
      job.succeed = (reply) => { const t = this.now(); finish(resolve, { reply, waitMs: job.started - job.queued, solveMs: t - job.started }) }
      job.fail = (code, message, reason) => { finish(reject, new SolverError(code, message, reason)); this.#kill(job) }
      job.abort = () => job.fail('aborted', 'The question was withdrawn')
      if (signal?.aborted) return job.abort()
      signal?.addEventListener('abort', job.abort, { once: true })
      job.timer = setTimeout(() => job.fail('late', 'The solver did not answer in time'), Math.max(0, deadline - this.now()))
      waiting.push(job); if (lane === 'play') this.#makeRoom(); this.#next()
    })
  }

  /** So many processes a lane may have now. */
  #room(lane) { return lane === 'play' ? this.slots : this.playing() ? 1 : Math.max(1, Math.floor(this.slots / 2)) }

  /** Play has begun while more study work is being calculated than it leaves room for: the newest of it goes back into its lane and is asked again later. */
  #makeRoom() { for (const job of [...this.#lanes.study.active].slice(this.#room('study'))) if (!job.done && !job.again) { job.again = true; this.#kill(job) } }

  #next() {
    for (const [lane, { waiting, active }] of Object.entries(this.#lanes)) while (waiting.length && active.size < this.#room(lane)) this.#start(waiting.shift())
  }

  #start(job) {
    const { active, waiting } = this.#lanes[job.lane]
    job.started = this.now(); job.again = false; job.reaper = null; active.add(job)
    let out = '', err = '', child
    const release = () => { clearTimeout(job.reaper); active.delete(job); this.#next() }
    const spawnFailed = (e) => {
      const missing = e.code === 'ENOENT'
      if (missing || ['EACCES', 'EPERM', 'UNKNOWN', 'EBUSY'].includes(e.code)) { this.#set(missing ? 'missing' : 'blocked', missing ? MISSING : BLOCKED); job.fail(this.#status, this.#text) } else job.fail('crash', 'The solver could not be started')
      release()
    }
    try { child = spawn(this.exe, [...this.before, ...job.args], { stdio: 'pipe', windowsHide: true }) } catch (e) { return spawnFailed(e) }
    job.child = child; job.release = release
    if (job.lane === 'study' && child.pid !== undefined) try { os.setPriority(child.pid, os.constants.priority.PRIORITY_BELOW_NORMAL) } catch { /* it may have ended already, and nothing depends on it */ }
    child.on('error', (e) => { if (child.pid === undefined) spawnFailed(e); else if (!job.again) job.fail('crash', 'The solver stopped unexpectedly') })
    child.stdout.setEncoding('utf8'); child.stderr.setEncoding('utf8')
    child.stdout.on('data', (s) => { out += s; if (out.length > job.most) job.fail('bad-reply', 'The solver answer was too long') })
    child.stderr.on('data', (s) => { if (err.length < 2000) err += s })
    child.stdout.on('error', () => {}); child.stderr.on('error', () => {})
    child.stdin.on('error', () => {})   // the program may end before it has read everything; "close" tells the outcome
    child.on('close', (code) => {
      if (job.again && code !== 0 && !job.done) waiting.unshift(job)
      else if (!job.done) {
        const reason = said(err)
        if (code !== 0) this.log('The solver (' + job.args.join(' ') + ') ended with code ' + code + (reason ? ': ' + reason : ''))
        if (code === 2 || code === 3) job.fail('refused-input', 'The solver could not calculate this situation', reason)
        else if (code === 4) { this.#set('missing', NO_DATA); job.fail('missing', NO_DATA) }
        else if (code !== 0) job.fail('crash', 'The solver stopped unexpectedly', reason)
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

  /** Withdraws every question of a game and of the study library and ends its process now. A start-up test plays nothing and goes on. */
  killAll() { for (const { waiting, active } of Object.values(this.#lanes)) for (const job of [...waiting, ...active]) if (!job.test) job.fail('aborted', 'The question was withdrawn') }
}

module.exports = { Solver, SolverError, sha256Of, MISSING, NO_DATA }
