// Two kinds of checks: the diagnostics (is everything in place?) and "Test this PC" (how many tables run well here?).
'use strict'
const fs = require('node:fs'), os = require('node:os'), path = require('node:path')
const { EventEmitter } = require('node:events'), { setTimeout: delay } = require('node:timers/promises')
const { LIMIT_MS, ASLEEP_MS } = require('./decision.js'), { UserError } = require('./errors.js'), { refusal } = require('./http.js'), { patiently } = require('./settings.js'), { Endurance, endure, HEAVIEST } = require('./endurance.js')

const GIB = 1024 ** 3, MIB = 1024 ** 2
const gigabytes = (bytes) => (bytes / GIB).toFixed(bytes < 100 * GIB ? 1 : 0) + ' GB'
const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's')

/** { name, build } of the system. Windows 11 may call itself Windows 10; its build number tells. */
function systemVersion(name = os.version(), release = os.release()) {
  if (/^Windows/.test(name) && Number(release.split('.')[2]) >= 22000) name = name.replace('Windows 10', 'Windows 11')
  return { name, build: release }
}

/** The two files of the live solver and the known questions. Both users of this class may ask at the same moment, but only one run is made. */
class SolverCheck {
  constructor(solver) { this.solver = solver; this.now = null }

  /** { file, answer }: promises of solver.verify() and solver.selfTest(). */
  run() {
    if (this.now) return this.now
    const file = this.solver.verify(), answer = file.then((r) => (r.ok ? this.solver.selfTest() : { ok: false, ms: null, text: r.text }))
    const done = () => { this.now = null }
    answer.then(done, done)
    return this.now = { file, answer }
  }
}

// ------------------------------------------------------------------ diagnostics

const REPAIR = 'Press "Repair files". If the same file disappears again, open Windows Security, look under "Protection history" and allow it.'
const ALLOW = 'Open Windows Security, look under "Protection history" and allow the file. Then press "Repair files".'
const WAIT = { status: 'running', text: 'Checking…' }

class Diagnostics extends EventEmitter {
  /** o: { solver, solverCheck, monitor, graphics (the comparison of card and processor), settings, history, data (folder), files() -> files result|null, hotkey() -> does Ctrl+Alt+F12 belong to us? true|false|null (not known), launcher: boolean, restarted: number, log, limitMs } */
  constructor(o) {
    super()
    this.o = { limitMs: 60000, hotkey: () => null, ...o }; this.running = null
    this.items = [
      ['solver', 'Live solver', () => this.checkSolver()],
      ['solver-answer', 'Answer of the solver', () => this.checkAnswer()],
      ['data-folder', 'Data folder', () => this.checkFolder()],
      ['disk', 'Free disk space', () => this.checkDisk()],
      ['memory', 'Free memory', () => this.checkMemory()],
      ['processor', 'Processor', () => this.checkProcessor()],
      ['system', 'Windows version', () => this.checkSystem()],
      ['settings', 'Saved settings', async () => this.settingsNow()],
    ].map(([id, label, check]) => ({ id, label, check, result: WAIT }))
    o.solver.on('status', () => this.emit('change'))
  }

  view() {
    const row = (id, label, { status, text, fix, action }) => ({ id, label, status, text, fix: fix || null, action: action || null })
    const now = { solver: (r) => this.solverNow(r), 'solver-answer': (r) => this.solverNow(r), settings: (r) => (r === WAIT ? r : this.settingsNow()) }      // these can change after the check
    const rows = [row('files', 'Program files', this.filesNow()), ...this.items.map((i) => row(i.id, i.label, Object.hasOwn(now, i.id) ? now[i.id](i.result) : i.result))]
    if (this.o.hotkey() === false) rows.push(row('key', 'Emergency key', { status: 'warn', text: 'Another program uses the keys Ctrl+Alt+F12, so they do not stop play.', fix: 'Use the red button or the Esc key in this window, or Emergency stop in the small EightMax Workbench window.' }))
    if (this.o.history.problem) rows.push(row('history', 'History and saved games', { status: 'warn', text: this.o.history.problem, fix: 'Check that the disk is not full and that no protection program blocks EightMax Workbench. The downloads still contain the newest decisions.' }))
    if (this.o.restarted > 0) rows.push(row('restart', 'Restart of the inner program', { status: 'warn', text: 'A part of the program stopped unexpectedly and was started again (' + plural(this.o.restarted, 'time') + '). All tables were stopped.',
      fix: 'You can press Start again. If it happens often, restart the PC and use "Test this PC".' }))
    return [...rows, row('graphics', 'Graphics card', this.graphicsNow())]
  }

  /** Runs all checks. A second call while they run joins the first. */
  run() {
    this.running ??= this.all().finally(() => { this.running = null })
    return this.running
  }

  /** Something was repaired: a run that has already looked at it does not count. */
  async runAgain() { await this.running; return this.run() }

  async all() {
    for (const i of this.items) i.result = WAIT
    this.emit('change')
    await Promise.all(this.items.map(async (item) => {
      const inTime = new AbortController()
      try {
        item.result = await Promise.race([item.check(), delay(this.o.limitMs, { status: 'warn', text: 'This check did not finish in time.', fix: 'Close other programs, then run the checks again.' }, { signal: inTime.signal })])
      } catch (e) {
        this.o.log('The check "' + item.id + '" failed: ' + (e && e.stack || e))
        item.result = { status: 'warn', text: 'This check could not be finished.', fix: 'Run the checks again. If it happens again, restart the PC.' }
      } finally { inTime.abort() }
      this.emit('change')
    }))
  }

  filesNow() {
    const f = this.o.files()
    if (!f) return this.o.launcher ? WAIT : { status: 'warn', text: 'Not checked, because the program was not started with "EightMax Workbench.exe".', fix: 'Start "EightMax Workbench.exe" to have the program files checked.' }
    if (f.state !== 'done') return { status: 'running', text: f.text || WAIT.text }
    if (f.ok) return { status: 'ok', text: f.text || 'All program files are complete.' }
    return this.broken(f.antivirus, f.text || 'Some program files are missing or damaged.')
  }

  /** The file can also vanish or be blocked later, when a virus scanner looks at it while tables play. Without it there is no answer either. */
  solverNow(result) {
    const { status, text } = this.o.solver.status()
    return result !== WAIT && ['missing', 'blocked'].includes(status) ? this.broken(status === 'blocked', text) : result
  }

  broken(blocked, text) { return { status: 'fail', text, ...(blocked ? { fix: ALLOW, action: 'open-windows-security' } : { fix: REPAIR, action: 'repair-files' }) } }

  graphicsNow() {
    const { gpu } = this.o.monitor, last = this.o.graphics?.view().result
    const text = (gpu.available ? gpu.name + ', ' + (gpu.memoryTotalMB / 1024).toFixed(1) + ' GB. ' + gpu.text : gpu.text) + ' ' + (last ? last.text : 'Graphics card and processor were not compared yet.')
    return last?.kind === 'differs' ? { status: 'warn', text, fix: last.meaning } : { status: 'ok', text }
  }

  async checkSolver() {
    const r = await this.o.solverCheck.run().file
    return r.ok ? { status: 'ok', text: r.text } : this.broken(r.code === 'blocked', r.text)
  }

  async checkAnswer() {
    const r = await this.o.solverCheck.run().answer, { status } = this.o.solver.status()
    if (r.ok) return { status: 'ok', text: r.text }
    if (status === 'missing' || status === 'blocked') return this.broken(status === 'blocked', r.text)
    return { status: 'fail', text: r.text, fix: 'Close other programs, then run the checks again. If that does not help, press "Repair files" and restart the PC.', action: 'repair-files' }
  }

  async checkFolder() {
    const probe = path.join(this.o.data, 'write-test.tmp'), text = 'EightMax Workbench ' + Date.now()
    try {
      await fs.promises.writeFile(probe, text)
      if (await fs.promises.readFile(probe, 'utf8') !== text) throw new Error('something else was read back')
      return { status: 'ok', text: 'Settings, history, saved games and reports can be saved.' }
    } catch (e) {
      this.o.log('The data folder cannot be written: ' + (e.code || e.message))
      return { status: 'fail', text: 'The program cannot save anything in its data folder. Settings, history, saved games and reports will be lost.',
        fix: 'Check that the disk is not full and that no protection program blocks EightMax Workbench. Then run the checks again.' }
    } finally { await fs.promises.unlink(probe).catch(() => {}) }
  }

  async checkDisk() {
    const s = await fs.promises.statfs(this.o.data), free = s.bavail * s.bsize, fix = 'Empty the recycle bin or delete files you do not need, then run the checks again.'
    if (free < 200 * MIB) return { status: 'fail', text: 'The disk is almost full: only ' + Math.round(free / MIB) + ' MB are free. History, saved games and reports may be lost.', fix }
    if (free < 2 * GIB) return { status: 'warn', text: 'Only ' + gigabytes(free) + ' are free on the disk.', fix }
    return { status: 'ok', text: gigabytes(free) + ' are free. What the program saves can grow to about 1 GB over time.' }
  }

  async checkMemory() {
    const free = os.freemem(), text = gigabytes(free) + ' of ' + gigabytes(os.totalmem()) + ' are free.', fix = 'Close programs you do not need, for example browser windows, then run the checks again.'
    if (free < 0.5 * GIB) return { status: 'fail', text: 'Hardly any memory is left: ' + text, fix }
    if (free < 1.5 * GIB) return { status: 'warn', text: 'Little memory is left: ' + text, fix }
    return { status: 'ok', text }
  }

  async checkProcessor() {
    const { name, threads } = this.o.monitor.processor, text = name + ', ' + plural(threads, 'logical processor') + '.'
    if (threads >= 4) return { status: 'ok', text }
    return { status: 'warn', text: text + ' That is little for several tables at once.', fix: 'Start with 1 or 2 tables. "Test this PC" shows how many tables run well here.', action: 'run-check' }
  }

  async checkSystem() {
    const { name, build } = systemVersion()
    if (process.platform !== 'win32') return { status: 'ok', text: 'A development run on ' + os.type() + ', not on Windows.' }
    if (Number(build.split('.')[2]) >= 17763) return { status: 'ok', text: name + ', build ' + build + '.' }
    return { status: 'warn', text: name + ', build ' + build + '. This program was made for newer versions.', fix: 'Install the newest updates: Start > Settings > Windows Update.' }
  }

  settingsNow() {
    const { problem, notice } = this.o.settings
    return problem ? { status: 'warn', ...problem } : { status: 'ok', text: 'Your settings are saved.' + (notice ? ' ' + notice : '') }
  }
}

// ------------------------------------------------------------------ test this PC

const STEPS = [1, 2, 4, 6, 8, 10].map((tables) => ({ tables, ms: 12000 }))
// The test of four hours can be interrupted and goes on later (`keeps`); the other times are explained in endurance.js.
const HOURS = { tables: 10, ms: 240 * 60000, endurance: true, keeps: true, gameMs: 10 * 60000, saveMs: 60000, stillMs: 10000 }
const PLAN = { quick: STEPS, long: [...STEPS, { tables: 10, ms: 30 * 60000, endurance: true }], hours: [...STEPS, HOURS] }
const KEPT = 'pc-test-not-finished.json', EARLIER = 'pc-test-not-finished.earlier.json', NOTHING_SAVED = / No report was saved\..*$/
const LOOK_MS = 2000                   // how often a file is tried that cannot be opened
const SHUT = 'A four-hour test was interrupted, but its file cannot be opened at the moment. Perhaps a virus scanner or a backup program is using it. The file was not changed, and the program tries again every few seconds. As soon as it can be opened, you can go on with the test here or end it. If this stays so, restart the PC.'
const SEED = 612                       // the same cards on every PC, so that two reports can be compared
const LATE_SHARE = 0.05, OPENING_MS = 6000, STUCK_MS = 120000
const HELD = {
  'too-slow': 'the solver was too slow three times in a row',
  solver: 'the solver gave no usable answer three times in a row',
  sync: 'an action could not be confirmed at the table',
}

const duration = (ms) => {
  const minutes = Math.round(ms / 60000)
  return ms < 100000 ? plural(Math.max(0, Math.round(ms / 1000)), 'second') : minutes < 120 ? plural(minutes, 'minute') : plural(Math.floor(minutes / 60), 'hour') + (minutes % 60 ? ' ' + plural(minutes % 60, 'minute') : '')
}
/** Average and highest value of a measurement: { cpu: 40, cpuMax: 71 }, or nulls when nothing was measured. */
const load = (name, samples) => {
  const values = samples.map((s) => s[name]).filter((x) => x !== null)
  return { [name]: values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null, [name + 'Max']: values.length ? Math.max(...values) : null }
}
/** What was not as it should be although every action was right, in words: decisions that took too long, and those for which the solver then calculated less. '' when there was nothing of the kind. */
const strain = ({ over, lighter }) => { const decisions = (n) => n.toLocaleString('en-US') + (n === 1 ? ' decision' : ' decisions'); return [over ? decisions(over) + ' took longer than ' + LIMIT_MS / 1000 + ' seconds' : '', lighter ? 'for ' + decisions(lighter) + ' the solver calculated less, so that its answers came in time' : ''].filter(Boolean).join(', and ') }
/** The numbers of tables that went well, up to the first one that did not. */
const wentWell = (rows) => { const short = rows.filter((r) => !r.endurance), bad = short.findIndex((r) => !r.ok); return (bad < 0 ? short : short.slice(0, bad)).map((r) => r.tables) }
const two = (n) => String(n).padStart(2, '0')
/** Local date and time: 2026-12-22 18:05:09 */
const stamp = (ms) => { const d = new Date(ms); return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()) + ' ' + two(d.getHours()) + ':' + two(d.getMinutes()) + ':' + two(d.getSeconds()) }
const reportName = (startedAt, length) => 'pc-test-' + stamp(startedAt).replace(/\D+/g, '-') + '-' + length + '.json'

class PcTest extends EventEmitter {
  #job = null                          // the test that is running: { length, plan, stop: AbortController, index, since, playing, session, long: numbers of the test of four hours }
  #last = null                         // { file, data } of the newest report of this run of the program
  #shut = 0                            // the file of an interrupted test is there but cannot be opened: when it was tried last
  #fresh = false                       // a new test of four hours has saved nothing yet: a file that is there but was not offered is kept under another name
  #unsaved = false                     // the newest numbers of the test of four hours could not be saved
  #ending = false                      // its report is being written
  #kept = null                         // the test of four hours that was interrupted and can go on, or that has no report on the disk yet
  #saving = Promise.resolve()

  /** o: { Session, History, defaults, solver, solverCheck, monitor, study, graphics (the comparison of card and processor), dir (reports folder), app (name, version, milestone, build), log, plan } */
  constructor(o) {
    super()
    this.o = { plan: PLAN, ...o }
    this.done = { state: 'idle', length: null, progress: 0, text: 'The quick test takes about 2 minutes, the long test about 33 minutes, the longest one a little more than 4 hours.', result: null }
    this.file = path.join(o.dir, KEPT); this.#look(true)
  }

  get running() { return this.#job !== null }

  /** The session the test is playing at the moment, or null. */
  get session() { return this.#job && this.#job.session }

  /** unfinished: the test of four hours that was interrupted, or null. The user decides whether it goes on. */
  view() { return { ...(this.#job ? { state: 'running', length: this.#job.length, progress: this.#progress(), text: this.#text(), result: null } : this.done), unfinished: this.#unfinished() } }

  /** Looks for an interrupted test. Only when there is no file there is none. One that cannot be opened is told, not written over, and looked for again (view). */
  #look(patient) {
    let m
    try { m = Endurance.read(this.file, patient) } catch (e) { if (!this.#shut) this.o.log('The file of the interrupted test could not be opened: ' + e.code); this.#shut = performance.now(); return }
    this.#shut = 0
    if (!m && fs.existsSync(this.file)) this.o.log('The file of the interrupted test could not be used. When a new one begins, it is kept as ' + EARLIER + '.')
    if (m && fs.existsSync(path.join(this.o.dir, reportName(m.startedAt, 'hours')))) this.#drop(); else this.#kept = m      // with a report it is over, and only this file could not be deleted any more
  }

  /** What a test must have been made with to go on: numbers of two programs do not belong into one report. */
  #made() { const { version, build } = this.o.solver.status(); return { build: this.o.app.build, solver: version, solverBuild: build } }

  #unfinished() {
    if (this.#shut && performance.now() - this.#shut > LOOK_MS) this.#look(false)
    if (this.#shut) return { minutes: null, of: null, canGoOn: false, canEnd: false, text: SHUT }
    const m = this.#kept; if (!m) return null
    const over = m.played >= m.wanted, canGoOn = !over && JSON.stringify(m.made) === JSON.stringify(this.#made()), check = ' Check that the disk is not full and that no protection program blocks EightMax Workbench'
    const text = over ? 'The test of ' + duration(m.wanted) + ' is finished, but its report is not on the disk yet.' + check + ', then press "End it and save the report".' + (this.#unsaved ? ' Do this before you close the program, because the newest numbers are not on the disk either.' : '')
      : 'The test of ' + duration(m.wanted) + ' is not finished. Measured so far: ' + duration(m.played) + '. ' + m.stopped.why + (canGoOn ? ' It can go on where it stopped.' : ' It was begun with another version of the program, so it cannot go on.') + (this.#unsaved ? ' The newest numbers are not on the disk yet.' + check + ' before you close the program.' : '')
    return { minutes: Math.floor(m.played / 60000), of: Math.round(m.wanted / 60000), canGoOn, text }
  }

  /** goOn: the interrupted test of four hours goes on. */
  start(length, goOn = false) {
    if (typeof length !== 'string' || !Object.hasOwn(this.o.plan, length)) throw refusal(400, 'bad-length', 'Choose one of the three tests.')
    this.#free()
    const keeps = this.o.plan[length].some((s) => s.keeps), kept = keeps ? this.#kept : null
    if (keeps && this.#shut) throw new UserError('test-unfinished', SHUT)
    if (goOn && !(kept && this.#unfinished().canGoOn)) throw new UserError('no-test', 'There is no test that can go on. Start a new one.')
    if (kept && !goOn) throw new UserError('test-unfinished', 'A test of this length is not finished yet. Go on with it, or end it first.')
    if (kept) this.#kept = null
    const job = this.#job = { length, plan: this.o.plan[length], stop: new AbortController(), index: -1, since: performance.now(), playing: false, session: null, long: kept }
    const ticker = setInterval(() => this.emit('change'), 1000)
    this.emit('change')
    return this.#run(job).catch((e) => {
      this.o.log('The test of this PC failed: ' + (e && e.stack || e))
      if (this.#job === job && job.long) this.cancel('An error in the program ended the test.')
      return { state: 'done', length, progress: 1, text: 'The test could not be finished because of an error in the program. Please try again.', result: null }
    }).then((done) => {
      clearInterval(ticker)
      if (this.#job !== job) return
      this.#job = null; this.done = done; this.emit('change')
      return this.#saving
    })
  }

  /** Nothing begins or ends while a test is running or its report is being written. Looks once more for a file that could not be opened. */
  #free() {
    if (this.#job) throw new UserError('test-running', 'The test of this PC is already running.')
    if (this.#ending) throw new UserError('test-running', 'The report of the last test is being written. Please try again in a moment.')
    if (this.#shut) this.#look(false)
  }

  /** Ends the test at once: when this returns, no table plays any more. What the test of four hours has measured is kept; the promise says when it is saved. */
  cancel(text = 'You cancelled the test. No report was saved.') {
    const job = this.#job, { long } = job || {}
    if (!job) return this.#unsaved && this.#kept ? this.#save(this.#kept) : this.#saving      // the program is closed: what could not be saved before is tried once more
    this.#job = null
    if (long) {
      text = text.replace(NOTHING_SAVED, ''); this.#kept = long
      if (!long.stopped) { long.stop(text); this.#save(long) }      // it had not gone on yet: then the interruption is still the one before
      text += ' What was measured until then is kept.'
    }
    this.done = { state: 'cancelled', length: job.length, progress: 0, text, result: null }
    job.stop.abort()
    this.#stopTables(job)
    this.emit('change')
    return this.#saving
  }

  /** Ends the interrupted test of four hours for good. Its report tells what was measured until then. When it cannot be written, nothing has changed, and the user can try again. */
  async end() {
    this.#free(); const m = this.#kept
    if (this.#shut) throw new UserError('test-unfinished', SHUT)
    if (!m) throw new UserError('no-test', 'There is no test that could be ended.')
    this.#ending = true
    try { this.done = await this.#finish('hours', m.startedAt, m.answer, [...m.rows, this.#rowOf(m)], m) } finally { this.#ending = false }
    this.emit('change'); await this.#saving
  }

  #save(m) {
    const work = async () => {
      const before = this.#unsaved
      try { await fs.promises.mkdir(this.o.dir, { recursive: true }); await m.save(this.file, this.#fresh ? path.join(this.o.dir, EARLIER) : null); this.#fresh = this.#unsaved = false } catch (e) { this.#unsaved = true; this.o.log('The numbers of the test could not be saved: ' + (e.code || e.message)) }
      if (this.#unsaved !== before) this.emit('change')
    }
    return this.#saving = this.#saving.then(work)
  }

  /** The report is on the disk, so the numbers are not needed any more. As long as nothing of this test could be saved, the file that stands there is an older one and stays. */
  #drop() {
    this.#kept = null
    this.#saving = this.#saving.then(() => this.#fresh ? null : patiently(() => fs.promises.unlink(this.file))).catch((e) => { if (e.code !== 'ENOENT') this.o.log('The file of the finished test could not be deleted: ' + e.code) }).then(() => { this.#unsaved = false })
  }

  #stopTables(job) {
    const { session } = job
    job.session = null
    if (session && session.view().session.can.stop) session.stop()
  }

  #progress() {
    const { plan, index, since, playing, long } = this.#job, spent = long ? long.played : performance.now() - since, whole = (s) => OPENING_MS + s.ms
    const total = plan.reduce((n, s) => n + whole(s), OPENING_MS)
    if (index < 0) return long ? long.played / total : Math.min(spent, OPENING_MS) / total
    const before = plan.slice(0, index).reduce((n, s) => n + whole(s), OPENING_MS)
    return (before + (playing || long ? OPENING_MS + Math.min(spent, plan[index].ms) : Math.min(spent, OPENING_MS))) / total
  }

  #text() {
    const { plan, index, since, playing, tables, long, game } = this.#job, head = 'Step ' + (index + 2) + ' of ' + (plan.length + 1) + ': '
    if (long && playing) return head + 'playing ' + plural(tables, 'table') + ' at full speed (' + game + '), ' + duration(long.wanted - long.played) + ' left.'
    if (index < 0) return head + 'checking the solver.'
    if (!playing) return head + 'opening ' + plural(tables, 'table') + '.'
    return head + 'playing ' + plural(tables, 'table') + ' at full speed, ' + duration(plan[index].ms - (performance.now() - since)) + ' left.'
  }

  async #run(job) {
    const { length, plan, stop: { signal } } = job, answer = await this.o.solverCheck.run().answer, startedAt = job.long ? job.long.startedAt : Date.now(), rows = job.long ? job.long.rows.slice() : []
    let skip = answer.ok ? '' : 'Not played, because the solver does not work.'
    if (job.long && skip && !signal.aborted) { this.cancel('The solver does not work. Look at the checks of the program and repair the files.'); return null }
    for (const [index, step] of plan.entries()) {
      const { tables: wanted, ms, endurance } = step
      if (signal.aborted) return null
      if (index < rows.length) continue                    // played before the test was interrupted
      // Half an hour of tables that are held at once would tell nothing: the long step plays the number that went well.
      const best = wentWell(rows).at(-1) || 0, tables = endurance ? best : wanted
      const why = endurance ? (best ? '' : skip || 'Not played, because no number of tables went well.') : skip
      if (why) { rows.push({ tables: wanted, ok: false, status: 'not-played', text: why, endurance: !!endurance }); continue }
      Object.assign(job, { index, tables, since: performance.now(), playing: false })
      this.emit('change')
      if (step.keeps) {
        if (!job.long) this.#fresh = true; const m = job.long ||= new Endurance({ startedAt, tables, wanted: ms, rows: rows.slice(), answer, made: this.#made() }), { Session, solver, monitor, defaults } = this.o
        m.goOn(); this.#save(m)
        const gone = await endure(m, step, { Session, solver, monitor, defaults, signal, seed: SEED, why: (table, code) => this.#why(table, code), save: () => this.#save(m),
          again: async () => (await this.o.solverCheck.run().answer).ok, show: (session, game) => { Object.assign(job, { session, game: game.name, playing: true }); this.emit('change') } })
        if (signal.aborted) return null
        if (gone) { this.cancel(this.#why(null, gone)); return null }
        job.session = null
        rows.push(this.#rowOf(m)); continue
      }
      const { opened, ...result } = await this.#play(job, tables, ms)
      if (signal.aborted) return null
      rows.push({ tables, ...result, endurance: !!endurance })
      if (!opened) skip = 'Not played, because ' + plural(tables, 'table') + ' could not be opened.'
    }
    const done = await this.#finish(length, startedAt, answer, rows, job.long, signal)
    return signal.aborted ? null : done
  }

  /** Writes the report and gives what the page shows of it. long: the numbers of the test of four hours; they are given up only when the report is safely on the disk. */
  async #finish(length, startedAt, answer, rows, long, signal = null) {
    const report = this.#report(length, startedAt, answer, rows, long), data = JSON.stringify(report, null, 2) + '\n'
    const file = reportName(startedAt, length), target = path.join(this.o.dir, file), part = target + '.new'      // it gets its name when all of it is on the disk
    let note = ''
    try { await fs.promises.mkdir(this.o.dir, { recursive: true }); await patiently(() => fs.promises.writeFile(part, data, { flush: true })); await patiently(() => fs.promises.rename(part, target)) } catch (e) {
      this.o.log('The test report could not be saved: ' + (e.code || e.message)); await fs.promises.unlink(part).catch(() => {})
      note = ' The report could not be saved on the disk, but you can download it now.' + (long ? ' What was measured is kept, so you can try again.' : '')
    }
    if (signal?.aborted) { await fs.promises.unlink(target).catch(() => {}); return null }      // cancelled in this very moment: "No report was saved" must be true
    if (long && !note) this.#drop()
    else if (long) { this.#kept = long; if (!long.stopped) { long.stop('Its report could not be saved.'); this.#save(long) } }      // played to its end: without this it would count as an end without warning
    this.#last = { file, data }
    const { readable, ...result } = report
    return { state: 'done', length, progress: 1, text: report.text + note, result: { ...result, file } }
  }

  /** Plays a number of tables for some time and returns what the report says about it. */
  async #play(job, tables, ms) {
    const history = new this.o.History({ dir: null, keep: { decisions: 100, hands: 100, events: 1000 } })      // the history of the user is not touched
    const session = job.session = new this.o.Session({ solver: this.o.solver, history }), { signal } = job.stop
    const samples = [], take = (s) => samples.push(s), began = performance.now()
    let opened = false, problem = null, code = null, view, end = Infinity, looked = performance.now()
    this.o.monitor.on('sample', take)
    try {
      session.start({ ...this.o.defaults, ...HEAVIEST.config, tables, speed: 'max', seed: SEED })
      while (performance.now() < end) {
        await delay(100, undefined, { signal }).catch(() => {})
        // The clock goes on while the PC sleeps. That is no time in which tables have played well.
        const gap = performance.now() - looked; looked += gap
        if (gap > ASLEEP_MS) this.cancel('The PC was asleep or did not react for a while, so the test was ended. No report was saved. Please start it again.')
        if (signal.aborted) break
        view = session.view()
        const { state, reason } = view.session, held = view.tables.find((t) => t.held)
        if (held || !session.playing) { code = held ? held.held.code : reason && reason.code; problem = this.#why(held, code); break }
        if (opened) continue
        if (state === 'running') { opened = true; end = performance.now() + ms; samples.length = 0; Object.assign(job, { since: performance.now(), playing: true }); this.emit('change') }
        else if (performance.now() - began > STUCK_MS) { code = 'opening-too-slow'; problem = this.#why(null, 'check-too-slow'); break }
      }
    } catch (e) {
      if (!(e instanceof UserError)) throw e
      code = e.code; problem = this.#why(null, e.code)
    } finally {
      this.o.monitor.off('sample', take)
      this.#stopTables(job)
    }
    view = session.view()
    const { hands, decisions, confirmed, late, refused, retries } = view.session.totals, { p50, p95, max, over, lighter } = session.latency, seconds = Math.round(view.session.playedMs / 100) / 10
    const held = view.tables.filter((t) => t.held).length, events = {}
    for (const e of history.events.all()) if (/^(late|refused|held|paused):/.test(e.code)) events[e.code] = (events[e.code] || 0) + 1
    if (!problem && !confirmed) problem = 'No action was played.'
    // The times are those of whole decisions, with all their tries: 95 of 100 must be within the limit. And the answers that came too late, which were never used, must not reach 5 of 100.
    if (!problem && (!(p95 < LIMIT_MS) || late >= LATE_SHARE * (decisions + late))) { code = 'slow'; problem = 'Too many decisions took longer than ' + LIMIT_MS / 1000 + ' seconds.' }
    const whole = (x) => (x === null ? null : Math.round(x))
    return { opened, ok: !problem, status: problem ? 'failed' : 'passed', text: problem || (strain({ over, lighter }) ? 'Every action was correct, but ' + strain({ over, lighter }) + '.' : 'Every action was correct and in time.'), code, seconds, hands, decisions, confirmed, over, late, lighter, refused, retries, held,
      decisionsPerSecond: seconds ? Math.round(decisions / seconds * 10) / 10 : 0, p50: whole(p50), p95: whole(p95), max: whole(max),
      ...load('cpu', samples), ...load('memory', samples), ...load('gpu', samples), ...load('appMB', samples), rulesCheck: view.session.audited || null, events }
  }

  /** The line of the long part in the table of the report. */
  #rowOf(m) {
    const r = m.result(), c = r.processor, p = r.memoryOfPc, g = r.graphicsCard, a = r.memoryOfProgram
    return { tables: m.tables, ok: r.ok, status: r.ok ? 'passed' : 'failed', text: r.ok ? 'Every action was correct, and ' + r.inTimePercent + ' % of the ' + (r.over === null ? 'answers came' : 'decisions were made') + ' in time.' + (r.lighter ? ' ' + strain({ lighter: r.lighter }).replace('for', 'For') + '.' : '') : r.trouble.join(' '), code: r.ok ? null : 'long-test', seconds: Math.round(m.played / 100) / 10, hands: r.hands, decisions: r.decisions, confirmed: r.decisions, over: r.over, late: r.late, lighter: r.lighter, refused: r.refused, retries: r.retries, held: r.held,
      decisionsPerSecond: m.played ? Math.round(r.decisions / m.played * 10000) / 10 : 0, p50: r.median, p95: r.p95, max: r.max === null ? null : Math.round(r.max), cpu: c && c.average, cpuMax: c && c.highest, memory: p && p.average, memoryMax: p && p.highest, gpu: g && g.average, gpuMax: g && g.highest, appMB: a && a.lastThirdMB, appMBMax: a && a.highestMB, rulesCheck: null, events: {}, endurance: true }
  }

  /** The session's own sentences name buttons that a test does not have. */
  #why(held, code) {
    if (held) return 'Table ' + held.id + ' was stopped because ' + (HELD[code] || 'something unexpected happened in the program') + '.'
    if (code === 'check-too-slow') return 'The tables could not be opened in time.'
    if (/^solver-|^ready-again$/.test(code)) return 'The solver program could not be used any more. Look at the checks of the program and repair the files.'
    return 'The tables stopped unexpectedly.'
  }

  #report(length, startedAt, answer, rows, hours = null) {
    const short = rows.filter((r) => !r.endurance), long = rows.find((r) => r.endurance && r.status !== 'not-played'), failed = short.find((r) => !r.ok)
    const went = wentWell(rows), good = went.at(-1) || 0, longTrouble = long && !long.ok
    // Every action was right with so many tables. But a PC on which decisions came late, or were calculated with less, has no room left: then the highest number without that is recommended.
    const tight = good ? strain(short.find((r) => r.tables === good)) : '', easy = short.filter((r) => went.includes(r.tables) && !strain(r)).map((r) => r.tables).at(-1) || 0, but = tight && ', but ' + tight + '.' + (easy ? ' With ' + plural(easy, 'table') + ' that did not happen.' : '')
    const text = !answer.ok ? 'Not passed: the solver does not work. Look at the checks of the program and repair the files.'
      : !good ? 'Not passed. ' + failed.text + ' Close other programs and test again.'
        : (failed ? 'This PC plays up to ' + plural(good, 'table') + (but ? ' at full speed' + but : ' well at full speed.') + ' With ' + failed.tables + ' tables there was a problem: ' + failed.text : 'Passed. This PC plays ' + plural(good, 'table') + ' at full speed' + (but || ' without problems.')) +
          (hours && longTrouble ? ' The long part was played for ' + duration(hours.played) + ' with ' + plural(long.tables, 'table') + ' and had problems: ' + long.text
            : longTrouble ? ' In the long test ' + plural(long.tables, 'table') + ' had a problem: ' + long.text + ' Play fewer tables, or close other programs and test again.' : long ? ' ' + plural(long.tables, 'table') + ' also went well for ' + duration(long.seconds * 1000) + (hours && hours.played < hours.wanted ? '. Then the test was ended before its time' : !hours && strain(long) ? ', but ' + strain(long) : '') + '.' : '')
    const { processor, card } = this.o.monitor, { name, build } = systemVersion(), { version, build: solverBuild } = this.o.solver.status()
    const facts = { ok: rows.every((r) => r.ok) && (!hours || hours.played >= hours.wanted), text, recommended: longTrouble ? Math.max(0, ...went.filter((n) => n < long.tables)) : easy || good, test: length, startedAt: new Date(startedAt).toISOString(), finishedAt: new Date().toISOString(), app: this.o.app,
      pc: { processor: processor.name, logicalProcessors: processor.threads, memoryMB: Math.round(os.totalmem() / MIB), graphicsCard: card ? card.name : null, graphicsMemoryMB: card ? card.memoryTotalMB : null, system: name, systemBuild: build },
      solver: { version, build: solverBuild, ok: answer.ok, ms: answer.ms, text: answer.text }, solverStudyOpen: this.o.study.view().status === 'running', graphicsComparison: comparison(this.o.graphics?.view().result), rows, ...(hours ? { hours: hours.result() } : {}) }
    return { readable: readable(facts, startedAt), ...facts }
  }

  /** The newest report: from this run of the program, or else from the reports folder. */
  async report() {
    if (this.#last) return this.#last
    const names = (await fs.promises.readdir(this.o.dir).catch(() => [])).filter((n) => /^pc-test-[\d-]+-(quick|long|hours)\.json$/.test(n)).sort()
    if (!names.length) throw refusal(404, 'no-report', 'There is no report yet. Run "Test this PC" first.')
    return { file: names.at(-1), data: await fs.promises.readFile(path.join(this.o.dir, names.at(-1)), 'utf8') }
  }
}

/** The last comparison of graphics card and processor as the report has it: null when there was none yet. */
function comparison(last) { if (!last) return null; const { at, meaning, ...facts } = last; return { at: new Date(at).toISOString(), ...facts } }

/** The report for people, as lines, so that it can be read when the file is opened in any editor. */
function readable(f, startedAt) {
  const cell = (x, width) => String(x ?? '-').padStart(width), ms = (x) => (x === null ? '-' : x + ' ms'), busy = (r, k) => (r[k] === null ? 'not measured' : r[k] + ' % (highest ' + r[k + 'Max'] + ' %)'), played = f.rows.filter((r) => r.status !== 'not-played'), c = f.graphicsComparison
  const lines = [f.app.name + ' ' + f.app.version + ', milestone ' + f.app.milestone + ', build ' + f.app.build, 'Test of this PC (' + f.test + '), ' + stamp(startedAt), '', 'RESULT: ' + f.text, '',
    'Processor:      ' + f.pc.processor + ', ' + plural(f.pc.logicalProcessors, 'logical processor'), 'Memory:         ' + (f.pc.memoryMB / 1024).toFixed(1) + ' GB',
    'Graphics card:  ' + (f.pc.graphicsCard ? f.pc.graphicsCard + ', ' + (f.pc.graphicsMemoryMB / 1024).toFixed(1) + ' GB' : 'no NVIDIA card found') + ' (the live solver does not use it)',
    'Comparison:     graphics card and processor ' + (c ? 'compared ' + stamp(Date.parse(c.at)) + (c.card ? ', ' + c.card : '') + '. ' + c.text + (c.detail ? ' (' + c.detail + ')' : '') : 'not compared yet'),
    'System:         ' + f.pc.system + ', build ' + f.pc.systemBuild, 'Solver:         EightMax ' + f.solver.version + ', build ' + f.solver.build + '. ' + f.solver.text, '',
    'Tables  Result  Seconds  Hands  Decisions  Confirmed  Late  Refused  Retries  Held  Half within  95 % within  Longest  Over 1.5 s  With less']
  for (const r of f.rows) {
    lines.push(r.status === 'not-played' ? cell(r.tables, 6) + '  ' + r.text
      : cell(r.tables, 6) + '  ' + r.status + cell(r.seconds, 9) + cell(r.hands, 7) + cell(r.decisions, 11) + cell(r.confirmed, 11) + cell(r.late, 6) + cell(r.refused, 9) + cell(r.retries, 9) + cell(r.held, 6) + cell(ms(r.p50), 13) + cell(ms(r.p95), 13) + cell(ms(r.max), 9) + cell(r.over, 12) + cell(r.lighter, 11))
  }
  lines.push('', ...played.map((r) => plural(r.tables, 'table') + ': ' + r.text + ' Processor ' + busy(r, 'cpu') + ', memory ' + busy(r, 'memory') + ', graphics card ' + busy(r, 'gpu') + '.'))
  if (f.hours) lines.push('', ...hoursReadable(f.hours))
  if (f.solverStudyOpen) lines.push('', 'Solver study was open during the test. That can make the decisions slower.')
  return [...lines, '', 'Played with: ' + HEAVIEST.name + ', prizes for the first three. It takes the most calculation for each decision.' + (f.hours ? ' The long part plays other games too.' : ''), 'Confirmed: the action was carried out and an independent check of the poker rules agreed.', 'Half within, 95 % within, longest: how long the tables had to wait for a decision, with all its tries, until its action was carried out. Over 1.5 s: how many decisions took longer than that.', 'With less: decisions for which the solver calculated less than usual, because an answer had come too late before. They come in time then, but are less certain.', 'Late: the answer took longer than 1.5 seconds. It was not used, and the solver was asked again.',
    'Refused: the answer was not usable. It was not used, and the solver was asked again.', 'Held: the table was stopped because something was not right.']
}

/** What the long part of the test of four hours has found, as lines. */
function hoursReadable(h) {
  const n = (x) => (x === null ? '-' : x.toLocaleString('en-US')), limit = LIMIT_MS / 1000 + ' seconds', busy = (x, unit) => (x ? x.average + ' ' + unit + ' on average, highest ' + x.highest + ' ' + unit : 'not measured'), m = h.memoryOfProgram
  return ['THE LONG PART: ' + duration(h.minutes * 60000) + ' of ' + duration(h.wantedMinutes * 60000) + ' with ' + plural(h.tables, 'table'),
    'Hands: ' + n(h.hands) + '. Actions: ' + n(h.decisions) + '. Finished tournaments: ' + n(h.tournaments) + '.',
    'Time of a decision' + (h.over === null ? '' : ', with all its tries') + ': half within ' + n(h.median) + ' ms, average ' + n(h.average) + ' ms, 95 % within ' + n(h.p95) + ' ms, 99 % within ' + n(h.p99) + ' ms, longest ' + n(h.max) + ' ms.',
    ...(h.over === null ? ['The test was begun with an older version of the program. Of each decision it had written down only the last try, so the times of the tries before are missing here.', 'Answers within ' + limit + ': ' + h.inTimePercent + ' %; the aim is 99.9 %.']
      : ['Decisions that took longer than ' + limit + ': ' + n(h.over) + (h.never ? ', and ' + n(h.never) + ' more never came, because their game was ended before' : '') + '. In time: ' + h.inTimePercent + ' %; the aim is 99.9 %.']),
    'Answers after ' + limit + ': ' + n(h.late) + ', none of them was used. Decisions for which the solver then calculated less, so that its answers came in time: ' + n(h.lighter) + '. Unusable answers: ' + n(h.refused) + '.',
    'Processor: ' + busy(h.processor, '%') + '. Memory of the PC: ' + busy(h.memoryOfPc, '%') + '. Graphics card: ' + busy(h.graphicsCard, '%') + '.',
    'Memory of the app, without its window and the solver: ' + (m ? m.firstThirdMB + ' MB at the beginning, ' + m.lastThirdMB + ' MB at the end' + (m.ok === null ? ' (not judged, that needs half an hour without a break)' : ', up to ' + m.allowedMB + ' MB would be in order') : 'not measured') + '.',
    'The program or the PC ended without warning: ' + plural(h.unexpectedEnds, 'time') + '. Play stood still: ' + plural(h.stoodStill, 'time') + '. Tables on hold: ' + n(h.held) + ', of these ' + n(h.recovered) + ' went on.',
    'Actions carried out twice: ' + n(h.wrong.twice) + '. For an older hand or too late: ' + n(h.wrong.old) + '. At a wrong table: ' + n(h.wrong.table) + '. Not confirmed by the check of the rules: ' + n(h.wrong.rules) + '.',
    'Tried on purpose: ' + h.tried.map((x) => x.what + ' ' + plural(x.well + x.not, 'time') + (x.not ? ', ' + x.not + ' of them with a problem' : '')).join('; ') + '.',
    'Interruptions: ' + (h.interruptions.map((x) => stamp(x.from) + ' ' + x.why + ' (' + duration(x.ms) + ')').join('; ') || 'none') + '.', '',
    'Minutes   Hands  Actions  Over 1.5 s  Late  Game', ...h.games.map((g) => String(g.minutes).padStart(7) + String(g.hands).padStart(8) + String(g.decisions).padStart(9) + String(g.over ?? '-').padStart(12) + String(g.late).padStart(6) + '  ' + g.name), ...(h.notes.length ? ['', ...h.notes.map((x) => stamp(x.at) + ' ' + x.text)] : [])]
}

module.exports = { Diagnostics, PcTest, SolverCheck, PLAN, systemVersion, stamp }
