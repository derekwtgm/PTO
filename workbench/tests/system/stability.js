#!/usr/bin/env node
'use strict'
// The long run: the real program with its real solver plays for hours at ten tables, all kinds of games one after the other. Meanwhile buttons are
// pressed and parts of the program are ended, blocked or taken away on purpose. The run can be cut off at any moment and goes on later; only
// the time in which all tables really played counts. Every recorded hand is checked with separate rules (audit.js).
//   node tests/system/stability.js <program folder> <work folder> [--minutes 240] [--tables 10] [--window] [--solver 5.40] [--settings '{"adapt":"off"}'] [--steps all|none|pause,stop,...]
//   node tests/system/stability.js <work folder> --continue       goes on after it was stopped or cut off
//   node tests/system/stability.js <work folder> --look           tells how far it is, and what has been found
// The program folder: the app built for Linux (what tools/tree.js has made, or the folder "app" in it), or the Windows program with "EightMax Workbench.exe"
// (in Windows, or in Wine on Linux). It is copied; the original is never touched. In the work folder: state.json (every minute), result.json and result.txt (after every session), journal.jsonl.
// --window: the real page of the app is open all the time in a browser that nobody sees, as it is for a user (stability-window.js; needs Playwright, and Microsoft Edge on Windows).
// More options: --display :96 (Wine), --slower 3 (everything may take so many times as long; 3 for Wine), --liar <file> (lying-solver.cpp as a program).
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { createHash } = require('node:crypto')
const { auditFiles, sessionsIn } = require('./audit.js'), { Journal, put, get, hold, copy } = require('./stability-files.js'), { hostFor, suitable, claim, sooner, wait, EXE } = require('./stability-host.js')
const { makePlan, STEPS, MINUTES } = require('./stability-plan.js'), { progressOf, resultOf, told } = require('./stability-result.js'), { steps, NotTested, buildLiar, must } = require('./stability-steps.js'), { Watch } = require('./stability-watch.js'), { Window } = require('./stability-window.js')

const SAMPLE_MS = 10000, WINDOW_MS = 60000, STATE_MS = 60000, LOOK_MS = 250, FALLS = 12      // after so many standstills and crashes going on makes no sense
class Stopped extends Error {}
const score = (r) => (r.verdict.startsWith('passed') ? 0 : 1)

class Run {
  watch = null; falls = 0; count = 0; expected = false; stopping = false; #stream = null; #timer = null; #sampledAt = 0; #sampling = null; #toldAt = 0; #lastCpu = null; #now = null; #before = 0; #lifeStarted = 0; #lookedAt = -Infinity

  constructor(work, options) {
    this.work = work; this.options = options; this.plan = get(path.join(work, 'plan.json')); this.tables = this.plan.tables; this.journal = new Journal(path.join(work, 'journal.jsonl')); this.files = path.join(work, 'files'); this.checkedAt = path.join(work, 'checked')
    for (const f of [this.files, this.checkedAt]) fs.mkdirSync(f, { recursive: true })
    this.host = hostFor({ program: path.join(work, 'program'), work, display: options.display }); this.slower = options.slower || this.plan.slower; this.progress = progressOf(this.plan, this.journal.lines)
    this.sessions = this.plan.sessions.map((s, n) => ({ ...s, played: this.progress.sessions[n].played, done: new Set(this.progress.sessions[n].done.keys()), game: this.progress.sessions[n].game, finished: this.progress.sessions[n].finished, starts: 0 }))
    this.window = this.plan.window ? new Window({ slower: this.slower, size: (pids) => this.host.size(pids) }) : null; this.watch = new Watch({ tables: this.tables, slower: this.slower }); this.count = this.sessions.reduce((n, s) => n + s.done.size, 0)
  }

  say(text) { console.log(new Date().toISOString().slice(0, 19).replace('T', ' ') + '  ' + text) }

  // ---- what the steps use, too

  get(url) { return this.host.get(url) }
  post(url, body) { return this.host.post(url, body) }
  state(o) { return this.host.state(o) }
  async until(fits, ms, what) {
    const end = performance.now() + ms; let v
    for (;;) { if (this.stopping) throw new Stopped(); v = await this.state(); if (fits(v)) return v; if (performance.now() > end) break; await wait(60) }
    throw new Error('not within ' + Math.round(ms / 100) / 10 + ' s: ' + what + '. The state is ' + JSON.stringify({ state: v.session.state, reason: v.session.reason?.code, text: v.session.text, solver: v.solver.status, busy: v.solver.busy, totals: v.session.totals }).slice(0, 500))
  }
  /** Opens the dashboard: the stream of states. */
  async open() { this.#stream = await this.host.stream((v) => this.watch.see(v)); this.watch.stream(true) }
  close() { this.watch.stream(false); this.#stream?.close(); this.#stream = null }
  standIn() { return this.options.liar || buildLiar(this.work, fs.existsSync(path.join(this.host.program, EXE))) }

  /** Every service that is started gets a line of its own: memory can only be compared between two restarts. */
  async lives(how) {
    await this.until((v) => v.solver.status === 'ready', 60000 * this.slower, 'the solver is ready'); this.expected = false; this.#lifeStarted = Date.now(); const { service } = await this.host.processes(); this.journal.add('life', { how, pid: service?.pid ?? null }); if (!this.#stream) await this.open()
    if (this.window) try { await this.window.at(this.host.address) } catch (e) { this.window.faults.push('the window could not be opened: ' + e.message.split('\n')[0]) }
  }
  /** Starts the browser for the window of the app. Without one the run goes on all the same, and the result says so. */
  async #browse() {
    try { await this.window.open(); this.journal.add('window', { browser: this.window.name }); this.say('the window of the app is open in ' + this.window.name) } catch (e) { const error = e.message.split('\n')[0].slice(0, 300); await this.window.close(); this.window = null; this.journal.add('window', { error }); this.say('the window of the app cannot be opened here: ' + error) }
  }

  /** Begins the game of a session of the plan, or goes on with it when the app has saved it. */
  async begin(s) {
    s.starts++; const saved = s.game && (await this.get('/api/saves')).saves.find((x) => x.id === s.game)
    if (saved) await this.post('/api/save/continue', { id: s.game }); else { s.game = null; await this.post('/api/session/start', { config: { ...s.config, seed: s.config.seed + 1000 * (s.starts - 1) + 100000 * this.progress.lives.length } }) }
    s.handsBefore = saved ? saved.hands : 0; const why = 'all tables are opened', end = performance.now() + 90000 * this.slower; let v = await this.until((x) => ['running', 'paused'].includes(x.session.state), 90000 * this.slower, why)
    await this.told(s, v, saved ? 'goes on' : 'new')
    while (v.session.state === 'paused') { this.problem('opening', 'when the tables were opened, the app stopped: ' + v.session.reason.code + ', ' + v.session.reason.text); await this.post('/api/session/resume'); await wait(500); v = await this.until((x) => ['running', 'paused'].includes(x.session.state), 90000 * this.slower, why); must(performance.now() < end, 'the tables could not be opened') }
  }
  /** Writes down which history file belongs to the game that has just begun. */
  async told(s, v, how) { const name = await sooner(() => this.names().find((x) => x.endsWith('_' + v.session.id.slice(0, 8))), 10000 * this.slower, 100); must(name, 'there is no history file for the session ' + v.session.id); if (how !== 'seat' && s.config.mode !== 'practice') s.game ||= name; this.newest = name; this.journal.add('game', { n: s.n, name, how, saves: s.config.mode !== 'practice' }); this.link() }
  /** The game that has just ended must be there to go on with. killed: it may be some seconds older than the last hand. */
  async kept(s, v, killed = false) {
    if (s.config.mode === 'practice' || !v.session.totals.hands) return
    const { saves } = await this.get('/api/saves'), x = saves.find((g) => g.id === s.game), hands = s.handsBefore + v.session.totals.hands; must(x, 'the game was not saved')
    must(killed ? x.hands >= s.handsBefore : x.hands === hands, 'the saved game has ' + x.hands + ' hands instead of ' + hands)
  }
  /** The session that plays now ends without a last line, because its service is ended by force. */
  cut() { this.journal.add('killed', { name: this.newest }) }

  problem(kind, text) { this.journal.add('problem', { n: this.#now?.n, kind, text }); this.say('PROBLEM ' + kind + ': ' + text) }

  // ---- looking

  /** Four times a second: does everything still move? Every ten seconds a line about processor and memory, every minute the state. */
  #look() {
    const s = this.#now, found = this.watch.look(); if (s) { s.played += this.watch.played - this.#before; this.#before = this.watch.played }
    for (const f of found) if (f.kind === 'gap') { this.journal.add('gap', { n: s?.n, ms: Math.round(f.ms) }); this.say('the computer or this test stood still for ' + Math.round(f.ms / 1000) + ' s; that time does not count') } else this.wrong.push(f)
    if (!this.expected && this.host.over && !this.dead) this.dead = this.host.over; else if (!this.expected && this.#stream?.closed && !this.dead) this.dead = { who: 'service', text: 'the connection to the app was closed', log: '' }
    if (s && performance.now() - this.#sampledAt > SAMPLE_MS && !this.#sampling) { this.#sampledAt = performance.now(); this.#sampling = this.#sample(s).catch((e) => this.say('no sample: ' + e.message)).finally(() => { this.#sampling = null }) }
    if (performance.now() - this.#toldAt > STATE_MS) this.tell()
  }
  #cpu() { let idle = 0, all = 0; for (const { times } of os.cpus()) { idle += times.idle; for (const k in times) all += times[k] } const old = this.#lastCpu; this.#lastCpu = { idle, all }; return old && all > old.all ? Math.round((1 - (idle - old.idle) / (all - old.all)) * 1000) / 10 : null }
  /** What the window of the app shows and needs. Whether it shows the right thing can only be said when nothing was done to the app meanwhile. */
  async #see() {
    const { calm } = this.watch; if (calm === null) return null; this.#lookedAt = performance.now(); let x
    try { await this.window.at(this.host.address); x = await this.window.look(async () => (await this.state({ ms: 5000 })).session.text) } catch (e) { x = { right: false, error: e.message.split('\n')[0].slice(0, 300) } }
    return this.watch.calm === calm ? x : x.error ? null : { ...x, right: null }
  }
  async #sample(s) {
    const window = this.window && performance.now() - this.#lookedAt >= WINDOW_MS ? await this.#see() : null, v = this.watch.last, cpu = this.#cpu(), p = await this.host.processes(); if (!v) return
    const { memory, gpu } = v.performance, { totals } = v.session, card = gpu.available ? { name: gpu.name, percent: gpu.percent, memoryUsedMB: gpu.memoryUsedMB, temperatureC: gpu.temperatureC } : null
    this.journal.add('sample', { n: s.n, played: Math.round(s.played), hands: totals.hands, decisions: totals.decisions, late: totals.late, busy: v.solver.busy, queued: v.solver.queued, cpu, appCpu: v.performance.cpu.percent, appMB: memory.appMB, usedMB: memory.usedMB, ...(card ? { gpu: card } : {}), ...(window ? { window } : {}), ...p, longest: Object.fromEntries(Object.entries(this.watch.longest).map(([k, x]) => [k, Math.round(x)])) }); this.link()
  }
  /** The state of the run for somebody who looks at it, and for whoever goes on with it. */
  tell(what = this.#now ? 'playing' : 'working') {
    this.#toldAt = performance.now(); const s = this.#now, played = this.sessions.reduce((n, x) => n + Math.min(x.played, x.ms), 0), p = this.journal
    put(path.join(this.work, 'state.json'), { what, at: new Date().toISOString(), playedMinutes: Math.round(played / 6000) / 10, ofMinutes: this.plan.minutes, session: s ? (s.n + 1) + ' of ' + this.sessions.length + ': ' + s.name : null, handsOfThisGame: this.watch.last?.session.totals.hands ?? 0, decisionsOfThisGame: this.watch.last?.session.totals.decisions ?? 0,
      stepsDone: p.of('stepped').length, stepsFailed: p.of('stepped').filter((x) => !x.ok && !x.notTested).length, problems: p.of('problem').length, stoodStill: p.of('freeze').length, crashes: p.of('crash').length, lastProblem: p.of('problem', 'freeze', 'crash').at(-1)?.text ?? null, process: process.pid, goOnWith: 'node ' + path.relative(process.cwd(), __filename) + ' "' + this.work + '" --continue' })
  }

  // ---- the recorded hands

  names() { const f = path.join(this.host.data, 'history'); return fs.existsSync(f) ? [...new Set(fs.readdirSync(f).map((x) => /^(\d{4}-\d\d-\d\d_\d{6}_[0-9a-f]{8})(-\d+)?\.jsonl$/.exec(x)?.[1]).filter(Boolean))] : [] }
  /** The app removes its oldest history files after a while. So each gets a second name here as soon as it is there, until it was checked. */
  link() { const f = path.join(this.host.data, 'history'); if (fs.existsSync(f)) for (const x of fs.readdirSync(f)) if (x.endsWith('.jsonl') && !fs.existsSync(path.join(this.checkedAt, x.replace(/(_[0-9a-f]{8})(-\d+)?\.jsonl$/, '$1.json')))) hold(path.join(f, x), this.files) }
  /** Checks all recorded hands that were not checked yet. Nothing plays meanwhile. Each session has a result of its own, so this can be cut off, too. */
  async check(first = false) {
    this.link(); const now = progressOf(this.plan, this.journal.lines), results = this.checked()
    for (const { name, files, head } of sessionsIn(this.files)) {
      if (results.some((r) => r.name === name)) continue
      const before = results.filter((r) => r.name === head?.from || (r.from && r.from === head?.from)).sort((a, b) => a.startedAt - b.startedAt).at(-1), torn = now.torn.some((at) => at > before?.startedAt && at <= head.startedAt), began = performance.now(), r = { name, n: now.names.get(name) ?? null, ...await auditFiles(files, { before: before?.tables || null, torn, killed: now.names.has(name) && !now.killed.has(name) ? false : null }), files: files.map((f) => ({ name: path.basename(f), size: fs.statSync(f).size })) }
      put(path.join(this.checkedAt, name + '.json'), JSON.stringify(r)); results.push(r); const wrong = Object.keys(r.found).length; this.say('checked ' + name + ': ' + r.counts.hands + ' hands, ' + r.counts.decisions + ' decisions in ' + Math.round((performance.now() - began) / 100) / 10 + ' s, ' + (wrong ? 'FAULTS: ' + JSON.stringify(r.found) : 'no fault'))
      if (!wrong) for (const f of files) fs.rmSync(f)                // files with faults are kept for whoever looks into them
    }
    if (!first) this.result()
  }
  checked() { return fs.readdirSync(this.checkedAt).filter((f) => f.endsWith('.json')).sort().map((f) => get(path.join(this.checkedAt, f))).filter(Boolean) }
  result() {
    this.link(); const checked = this.checked(), r = resultOf({ plan: this.plan, lines: this.journal.lines, checked, program: this.plan.program, unchecked: sessionsIn(this.files).map((x) => x.name).filter((name) => !checked.some((c) => c.name === name)) })
    put(path.join(this.work, 'result.json'), r); put(path.join(this.work, 'result.txt'), told(r) + '\n'); return r
  }

  // ---- the run

  async go() {
    const lock = path.join(this.work, 'running.json'), other = await claim(lock); if (other) throw new Error('This run goes on already, in process ' + other.pid + '. If that is something else, delete ' + lock)
    for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { this.stopping = true })
    const { how } = this.host, old = this.journal.lines.length; this.journal.add('start', { upS: Math.round(os.uptime()), place: createHash('sha256').update(os.hostname() + '\n' + this.work).digest('hex').slice(0, 12), ranOn: { how, ...this.host.describe() } }); this.say((old ? 'goes on: ' : 'begins: ') + how + (this.journal.broken ? ' (the last line of the journal was only half written; nothing depends on it)' : '')); this.wrong = []
    // Ended by force after its last game: only what is left of the program and the last check are missing.
    if (this.progress.endedAt) await this.tidy(); else await this.play()
    if (this.stopping) { this.journal.add('stopped'); this.tell('stopped'); this.result(); return 3 }
    await this.check(); const r = this.result(); this.tell('finished'); this.say('\n' + told(r)); this.journal.close(); fs.rmSync(lock, { force: true }); return score(r)
  }
  async tidy() { try { await this.host.tidy(); await this.host.leave() } catch (e) { this.say('could not tidy up: ' + e.message) } }

  async play() {
    try {
      await this.host.tidy(); await this.check(true); if (this.sessions.some((s) => s.steps.some((x) => x.kind === 'lie'))) try { this.standIn() } catch { /* told when it is needed */ }
      if (this.window) await this.#browse()
      await this.host.open(); this.watch.begin(); this.#timer = setInterval(() => this.#look(), LOOK_MS); await this.lives('the program was started')
      for (const s of this.sessions) if (!s.finished) await this.session(s)
      this.journal.add('end')
    } catch (e) {
      if (!(e instanceof Stopped)) { this.journal.add('gave-up', { text: e.message.slice(0, 1000) }); this.say('The run cannot go on: ' + e.stack) } else this.say('stopped on request')
    } finally {
      this.expected = true; clearInterval(this.#timer); await this.#sampling; this.close(); await this.window?.close(); try { await this.host.shut() } catch (e) { if (!this.stopping) this.problem('end', 'the program did not end as it should: ' + e.message) }
      await this.tidy()
    }
  }

  async session(s) {
    this.say('session ' + (s.n + 1) + ' of ' + this.sessions.length + ', ' + Math.round(s.ms / 6000) / 10 + ' minutes: ' + s.name + (s.played ? ', goes on after ' + Math.round(s.played / 6000) / 10 + ' minutes' : '')); this.#before = this.watch.played; this.#sampledAt = -Infinity
    await this.safely(s, () => this.begin(s)); this.#now = s; await this.playing(s); this.watch.expect(true); this.wrong.length = 0; this.tell()
    while (s.played < s.ms || s.steps.some((x, k) => !s.done.has(k))) {      // on a slow computer the time can be over before everything was tried
      if (this.stopping) throw new Stopped(); await wait(200)
      if (this.dead) { await this.crashed(s); continue }
      if (this.wrong.length) { await this.found(s, this.wrong.splice(0)); continue }
      const i = s.steps.findIndex((x, k) => x.at <= s.played && !s.done.has(k)); if (i >= 0) await this.step(s, i)
    }
    this.watch.expect(false); await this.post('/api/session/stop'); await wait(300); this.#now = null; this.journal.add('done', { n: s.n, played: Math.round(s.played) }); s.finished = true; await this.check(); this.tell()
  }

  /** One thing that is done to the app on purpose, and the way back to play. */
  async step(s, i) {
    const { kind } = s.steps[i]; this.watch.expect(false); this.journal.add('step', { n: s.n, i, kind }); let about = {}, error = null, backMs = null; const began = performance.now()
    try { about = await steps[kind](this, s) || {} } catch (e) { if (e instanceof Stopped) throw e; error = e }
    const over = performance.now(); if (this.dead && !this.expected) { error ||= new Error('the program ended by itself'); await this.crashed(s) } else { await this.playing(s); backMs = Math.round(performance.now() - over) }
    this.count++; s.done.add(i); this.wrong.length = 0; const text = error ? error.message.slice(0, 1000) : ''
    this.journal.add('stepped', { n: s.n, i, kind, ok: !error, ...(error ? { [error instanceof NotTested ? 'notTested' : 'error']: text } : {}), backMs, told: about }); this.say(STEPS[kind].text + ': ' + (error ? (error instanceof NotTested ? 'not tested: ' : 'FAILED: ') + text : 'as it should be, ' + Math.round(over - began) + ' ms') + ', all tables played again after ' + backMs + ' ms' + (Object.keys(about).length ? ' ' + JSON.stringify(about) : '')); this.watch.expect(true)
  }

  /** Waits until there has been a new decision at every table. Presses what is needed for it, like a user who reads the messages of the app. */
  async playing(s) {
    const end = performance.now() + 60000 * this.slower; let first = null, repaired = -Infinity, v = null
    while (performance.now() < end) {
      if (this.stopping) throw new Stopped(); await wait(60); if (this.dead && !this.expected) return this.crashed(s)
      try { v = await this.state({ ms: 5000 }) } catch { continue }
      const { state, can } = v.session, press = (url, body = {}) => this.host.request('POST', url, body).catch(() => null)
      if (state === 'running' && v.session.config.tables !== this.tables) await press('/api/session/stop')      // another game than the planned one, after a step that went wrong
      else if (state === 'running') {
        for (const g of v.tables) if (g.held) await press('/api/table/release', { table: g.id })      // one that has already played since then counts all the same
        first ??= new Map(v.tables.map((g) => [g.id, g.stats.decisions])); if (v.tables.length === this.tables && v.tables.every((g) => g.stats.decisions > first.get(g.id))) { this.watch.see(v); return undefined }      // the stream may still be some moments behind, and then the watcher would take the pause for a new one
      } else { first = null; if (v.solver.status !== 'ready') { if (performance.now() - repaired > 15000) { repaired = performance.now(); this.host.repair() } } else if (state === 'paused') { if (can.resume) await press('/api/session/resume') } else if (state === 'emergency') await press('/api/session/reset'); else if (state !== 'checking') await this.safely(s, () => this.begin(s)) }
    }
    this.stuck(s, { kind: 'freeze', text: 'the tables did not play again within ' + 60 * this.slower + ' s' }, v); return this.restart(s)
  }
  async safely(s, work) { try { return await work() } catch (e) { if (e instanceof Stopped) throw e; this.problem('begin', e.message); await wait(1000); return undefined } }

  /** Something is wrong although nothing was done on purpose. It is written down with everything that is known, and the run goes on: perhaps there is more to find. */
  async found(s, list) {
    const still = list.filter((f) => ['freeze', 'table', 'silent', 'stream'].includes(f.kind)); this.watch.expect(false)
    for (const f of list) if (!still.includes(f)) this.problem(f.kind, f.text)
    if (still.length) { let v = null; try { v = await this.state({ ms: 3000 }) } catch { /* it does not answer at all */ } this.stuck(s, { ...still[0], kinds: [...new Set(still.map((f) => f.kind))], text: still.map((f) => f.text).join('; ') }, v || this.watch.last); await this.restart(s) } else await this.playing(s)
    this.enough(); this.wrong.length = 0; this.watch.expect(true)
  }
  stuck(s, f, v) { const n = this.journal.of('freeze').length + 1; this.falls++; this.journal.add('freeze', { n: s.n, kinds: f.kinds || [f.kind], text: f.text }); this.say('STOOD STILL: ' + f.text); put(path.join(this.work, 'standstill-' + n + '.json'), { at: new Date().toISOString(), ...f, log: this.host.service?.log?.slice(-5000) || this.host.log?.() || '', state: v }) }
  enough() { if (this.falls > FALLS) throw new Error('Too much went wrong: the program stood still or ended ' + this.falls + ' times') }
  /** Ends the service by force and begins again. */
  async restart(s) { this.expected = true; this.close(); this.cut(); await this.host.killService(); await this.host.again(); this.dead = null; await this.lives('the service was ended because it stood still'); this.enough(); await this.safely(s, () => this.begin(s)); return this.playing(s) }
  /** The service or the launcher has ended, and nobody has asked for it. */
  async crashed(s) {
    const d = this.dead, text = 'the ' + d.who + ' ended by itself' + (d.code === undefined ? '' : ', code ' + d.code + (d.signal ? ', ' + d.signal : '')) + (d.text ? ': ' + d.text : ''); this.falls++; this.expected = true; this.close(); this.journal.add('crash', { n: s.n, text, log: d.log }); this.say('ENDED BY ITSELF: ' + text); this.cut()
    if (d.who === 'launcher') { await this.host.tidy(); await this.host.open() } else await this.host.again()
    this.dead = null; this.enough(); await this.lives('the ' + d.who + ' had ended by itself'); await this.safely(s, () => this.begin(s)); await this.playing(s); this.wrong.length = 0; this.watch.expect(true)
  }
}
/** Does folder a lie in folder b, or is it the same one? */
const within = (a, b) => { const way = path.relative(path.resolve(b), path.resolve(a)); return way.split(path.sep)[0] !== '..' && !path.isAbsolute(way) }
/** Prepares a new run: a copy of the program, and the plan. What cannot work is said before anything is copied or cleared away. */
function prepare(program, work, o) {
  if (fs.existsSync(path.join(work, 'plan.json'))) throw new Error('There is a run in this folder already. Go on with it: --continue, or give an empty folder')
  if (fs.existsSync(work) && fs.readdirSync(work).some((x) => x !== 'program')) throw new Error('The work folder must be empty: ' + work)
  const { app, windows } = suitable(program), info = JSON.parse(fs.readFileSync(path.join(app, 'build.json'), 'utf8')), wine = process.platform !== 'win32' && windows
  if (within(work, program) || within(program, work)) throw new Error('The work folder gets a copy of the program folder, so neither of them can lie in the other one: ' + program + ' and ' + work)
  const plan = makePlan({ ...o, app: require(path.resolve(app, 'service', 'config.js')) }); fs.rmSync(path.join(work, 'program'), { recursive: true, force: true })      // a copy that was cut off: the plan comes last
  fs.mkdirSync(work, { recursive: true }); copy(program, path.join(work, 'program'))
  Object.assign(plan, { slower: o.slower || (wine ? 3 : 1), program: { name: info.name, version: info.version, milestone: info.milestone, build: info.build, solver: info.solver.version, solverBuild: info.solver.build } }); put(path.join(work, 'plan.json'), plan); return plan
}

async function main(args) {
  const option = (name, value) => { const i = args.indexOf('--' + name); if (i < 0) return value; const [, v] = args.splice(i, value === false ? 1 : 2); return value === false ? true : v }
  const goOn = option('continue', false), look = option('look', false), o = { minutes: Number(option('minutes', MINUTES)), tables: Number(option('tables', 10)), window: option('window', false), solver: option('solver', null), settings: JSON.parse(option('settings', '{}')), slower: Number(option('slower', 0)) || undefined }, list = option('steps', option('faults', 'all')), more = { display: option('display', undefined), liar: option('liar', undefined), slower: o.slower }
  const places = args.map((x) => path.resolve(x)); let work = places.at(-1); o.steps = list === 'all' ? Object.keys(STEPS) : list === 'none' ? [] : list.split(',')
  const unknown = o.steps.filter((x) => !STEPS[x]); if (args.some((x) => x.startsWith('--')) || places.length !== (goOn || look ? 1 : 2) || !(o.minutes > 0) || !(o.tables >= 1 && o.tables <= 10) || unknown.length) { console.error(unknown.length ? 'Unknown steps: ' + unknown + '. There are: ' + Object.keys(STEPS) : fs.readFileSync(__filename, 'utf8').split('\n').slice(2, 11).map((l) => l.replace(/^\/\/ ?/, '')).join('\n')); return 2 }
  if (look) { const s = get(path.join(work, 'state.json')); console.log(s ? JSON.stringify(s, null, 1) : 'no state yet'); if (fs.existsSync(path.join(work, 'result.txt'))) console.log('\nAfter the last finished session:\n' + fs.readFileSync(path.join(work, 'result.txt'), 'utf8')); return 0 }
  if (goOn && !get(path.join(work, 'plan.json'))) throw new Error('There is no run in this folder: ' + work)
  if (!goOn) prepare(places[0], work, o)
  // Windows can give one folder two names, a short one (RUNNER~1) and a long one. The processes of the program are found by the long one.
  if (process.platform === 'win32') work = fs.realpathSync.native(work)
  const run = new Run(work, more); if (goOn && run.progress.endedAt && get(path.join(work, 'state.json'))?.what === 'finished') { const r = run.result(); console.log(told(r)); return score(r) }
  return run.go()
}

module.exports = { Run, prepare }

if (require.main === module) main(process.argv.slice(2)).then((code) => process.exit(code), (e) => { console.error(e.message); process.exit(2) })
