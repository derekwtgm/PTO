'use strict'
// How the long run (stability.js) starts and ends the program, talks to it and looks at its processes. Two kinds of program folders:
// - the app folder built for Linux: there is no launcher, so this file does what the launcher would do;
// - the Windows program with its own launcher, in Windows itself or in Wine on Linux.
// What only one system can do stands in the classes for that system at the end, never in the rest of the long run.
// Is a folder the program, and can it be played with here? Only suitable() decides that, and it is asked before anything is copied.
const fs = require('node:fs'), http = require('node:http'), os = require('node:os'), path = require('node:path'), { spawn, spawnSync } = require('node:child_process')
const { Service } = require('./service.js'), { patiently, put, get } = require('./stability-files.js'), { script } = require('../windows/native.js')

const NAME = 'EightMax Workbench', EXE = NAME + '.exe', MIB = 2 ** 20
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
/** The first value that is not empty, asked again and again; null when the time is over. */
async function sooner(ask, ms, every = 20) { const end = performance.now() + ms; for (;;) { const x = await ask(); if (x) return x; if (performance.now() > end) return null; await wait(every) } }

/** Looks for processes in Windows. */
const LOOKS = path.join(__dirname, 'processes.ps1')
/** Where the app lies in a program folder: in its folder "app", as in the finished program and in what tools/tree.js makes, or directly in it. */
const appOf = (program) => path.join(program, fs.existsSync(path.join(program, 'app')) ? 'app' : '.')
/** Says where the app lies in this program folder and whether it is the Windows program. When the long run cannot play with it here, it throws what is wrong, in plain words. */
function suitable(program, system = process.platform) {
  const app = appOf(program), windows = fs.existsSync(path.join(program, EXE)), missing = [path.join(app, 'service', 'main.js'), path.join(app, 'build.json')].find((f) => !fs.existsSync(f))
  if (missing) throw new Error('This is no program folder: ' + program + '. There is no ' + path.relative(program, missing) + ' in it. The unpacked portable ZIP is needed, or for Linux what tools/tree.js has made from the source')
  if (system === 'win32') { if (!windows) throw new Error('On Windows the folder with "' + EXE + '" is needed. There is none in ' + program); script(LOOKS) }
  return { app, windows }
}

/** What the runs on every system have in common. program: the folder that is played with (a copy), work: the folder of the long run. */
class Host {
  constructor({ program, work }) {
    this.program = program; this.work = work; this.data = path.join(work, 'data'); this.aside = path.join(work, 'aside'); this.port = 0; this.token = ''
    this.app = appOf(program); this.info = JSON.parse(fs.readFileSync(path.join(this.app, 'build.json'), 'utf8'))
    this.solver = path.join(this.app, this.info.solver.file); fs.mkdirSync(this.data, { recursive: true }); fs.mkdirSync(this.aside, { recursive: true })
  }

  /** The strategy file of a version of the solver, or null when it has none. */
  strategy(version) { const x = [this.info.solver.data].flat().find((d) => d && d.file.includes(version.replace('.', ''))); return x ? path.join(this.app, x.file) : null }

  /** One request. Rejects when there is no answer in time; an answer that says no is an answer. */
  request(method, url, body, { ms = 10000, token = this.token, agent } = {}) {
    return new Promise((resolve, reject) => {
      const data = body === undefined ? null : typeof body === 'string' ? body : JSON.stringify(body), began = performance.now()
      const q = http.request({ host: '127.0.0.1', port: this.port, method, path: url, agent, headers: { Authorization: 'Bearer ' + token, ...(data === null ? {} : { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) }) } }, (r) => {
        let text = ''; r.setEncoding('utf8').on('data', (t) => { text += t }).on('error', no).on('close', () => {
          clearTimeout(timer); if (!r.complete) return no(new Error(url + ': the answer was cut off'))
          let json = null; try { json = JSON.parse(text) } catch { /* a page or a file */ } resolve({ status: r.statusCode, json, text, ms: performance.now() - began })
        })
      })
      const no = (e) => { clearTimeout(timer); reject(e) }, timer = setTimeout(() => { no(Object.assign(new Error(url + ': no answer within ' + ms + ' ms'), { silent: true })); q.destroy() }, ms)
      q.on('error', no); q.end(data)
    })
  }
  async get(url, o) { const r = await this.request('GET', url, undefined, o); if (r.status !== 200) throw new Error(url + ' ' + r.status + ' ' + r.text.slice(0, 200)); return r.json }
  async post(url, body = {}, o) { const r = await this.request('POST', url, body, o); if (r.status !== 200) throw Object.assign(new Error(url + ' ' + r.status + ' ' + r.text.slice(0, 200)), { code: r.json?.code }); return r.json }
  state(o) { return this.get('/api/state', o) }
  /** Where the page of the app is, with its key. */
  get address() { return 'http://127.0.0.1:' + this.port + '/#' + this.token }
  /** What these processes need together, without what they share with others: { ownMB }, or null. They are those of the browser with the window of the app (stability-window.js). */
  async size(pids) { const list = pids.map((pid) => proc.look(pid)).filter(Boolean); return list.length ? { ownMB: Math.round(list.reduce((n, x) => n + (x.ownMB ?? x.memoryMB), 0)) } : null }

  /** An open stream is an open dashboard. visit(state) is called for every state. */
  stream(visit) {
    return new Promise((resolve, reject) => {
      const s = { closed: false, close: () => { s.closed = true; q.destroy() } }
      const q = http.get({ host: '127.0.0.1', port: this.port, path: '/api/stream', headers: { Authorization: 'Bearer ' + this.token }, agent: false }, (r) => {
        if (r.statusCode !== 200) return reject(new Error('stream ' + r.statusCode))
        let rest = ''; r.setEncoding('utf8').on('data', (t) => { rest += t; const lines = rest.split('\n'); rest = lines.pop(); for (const l of lines) if (l.trim() && !s.closed) visit(JSON.parse(l)) }).on('error', () => {}).on('close', () => { s.closed = true })
        resolve(s)
      })
      q.on('error', (e) => { s.closed = true; reject(e) })
    })
  }

  /** Takes a file of the program away. Windows refuses that as long as a program uses the file: then false. */
  take(file, tries = 40) { try { patiently(() => fs.renameSync(file, path.join(this.aside, path.basename(file))), tries); return true } catch (e) { if (e.code === 'ENOENT') return fs.existsSync(path.join(this.aside, path.basename(file))); return false } }
  /** Puts back whatever was taken away. A file that the launcher has repaired meanwhile stays. */
  bringBack() {
    const back = []
    for (const [name, file] of [this.solver, ...[this.info.solver.data].flat().filter(Boolean).map((d) => path.join(this.app, d.file))].map((f) => [path.basename(f), f])) {
      const aside = path.join(this.aside, name); if (!fs.existsSync(aside)) continue
      patiently(() => fs.renameSync(aside, file), 200); back.push(name)
    }
    return back
  }

  /** Puts another program in the place of the solver, which finds the real one beside itself. Between the two names there is no moment to speak of without a solver. */
  replaceSolver(standIn) {
    const fresh = this.solver + '.new'; fs.copyFileSync(standIn, fresh); fs.copyFileSync(this.solver, this.realSolver()); for (const f of [fresh, this.realSolver()]) fs.chmodSync(f, 0o755)
    if (!this.take(this.solver)) { for (const f of [fresh, this.realSolver()]) fs.rmSync(f); return false }
    fs.renameSync(fresh, this.solver); return true
  }
  realSolver() { return this.solver.replace(/(\.exe)?$/, '-real$1') }
  /** Ends what replaceSolver() and take() began. */
  restoreSolver() { const back = this.bringBack(); for (const f of [this.realSolver(), this.solver + '.new']) patiently(() => fs.rmSync(f, { force: true }), 200); return back }

  /** The processor, the memory and the system, for the result. */
  describe() { return { system: os.type() + ' ' + os.release(), processor: os.cpus()[0]?.model.replace(/\s+/g, ' ').trim() || 'unknown', processors: os.availableParallelism(), memoryGB: Math.round(os.totalmem() / 2 ** 30), testProgram: 'Node.js ' + process.version } }
}

// ------------------------------------------------------------------ processes of Linux, also those that Wine runs

const text = (file) => { try { return fs.readFileSync(file, 'utf8') } catch { return '' } }
/** Is this the command line of a solver process that works out a decision? Solver 5.41 has others that read what a finished hand says about the players. */
const decides = (command, name) => command.includes(name) && !command.includes('--read')
/** The name of the Windows program that this command line starts, or null. No search pattern: other programs have command lines of 100,000 letters, and a solver process lives for half a second. */
const windowsName = (command) => { const i = command.toLowerCase().indexOf('.exe'); return i < 0 ? null : command.slice(Math.max(command.lastIndexOf('\\', i), command.lastIndexOf('/', i)) + 1, i + 4) }
const proc = {
  children: (pid) => text('/proc/' + pid + '/task/' + pid + '/children').trim().split(' ').filter(Boolean).map(Number),
  command: (pid) => text('/proc/' + pid + '/cmdline').replaceAll('\0', ' ').trim(),
  /** Tells apart two processes that had the same number one after the other. null: there is none, or it has ended and only its parent has not looked yet. */
  born: (pid) => { const x = text('/proc/' + pid + '/stat').split(') ').pop().split(' '); return /^[ZX]$/.test(x[0]) ? null : Number(x[19]) || null },
  look(pid) {
    const status = text('/proc/' + pid + '/status'), kb = (what, from = status) => [...from.matchAll(new RegExp('^' + what + ':\\s+(\\d+)', 'gm'))].reduce((n, m) => n + Number(m[1]), 0), times = text('/proc/' + pid + '/stat').split(') ').pop().split(' ')
    if (!status || !kb('VmRSS')) return null
    const shares = text('/proc/' + pid + '/smaps_rollup'); let files = null; try { files = fs.readdirSync('/proc/' + pid + '/fd').length } catch { /* just ended */ }
    return { pid, memoryMB: Math.round(kb('VmRSS') / 102.4) / 10, ownMB: shares ? Math.round((kb('Private_Clean', shares) + kb('Private_Dirty', shares)) / 102.4) / 10 : null, threads: kb('Threads'), handles: files, cpuS: (Number(times[11]) + Number(times[12])) / 100, childrenS: (Number(times[13]) + Number(times[14])) / 100 }
  },
}
const together = (list) => ({ count: list.length, memoryMB: Math.round(list.reduce((n, x) => n + x.memoryMB, 0)) })
const end = (pid, signal = 'SIGKILL') => { try { process.kill(pid, signal); return true } catch { return false } }
/** A run is done by one process at a time. Is the one that wrote this still there? After a restart of the computer its number can belong to something else, on Linux also before. */
const me = () => ({ pid: process.pid, born: proc.born(process.pid), booted: Math.round(Date.now() / 1000 - os.uptime()) })
const alive = ({ pid, born, booted }) => { try { process.kill(pid, 0) } catch { return false } return Math.abs(booted - me().booted) < 60 && born === proc.born(pid) }
/** Notes in this file that the run belongs to this process now; null, or who has it. One that was ended by force a moment ago can take some time to go when the computer is busy. */
async function claim(lock, ms = 10000) { const other = get(lock); if (other && other.pid !== process.pid && !await sooner(() => !alive(other), ms, 50)) return other; put(lock, me()); return null }
/** Waits for the end of a program without standing still itself: its exit code, or null when it did not start or took too long. */
const finish = (child, ms) => new Promise((resolve) => { const t = setTimeout(() => { child.kill('SIGKILL'); resolve(null) }, ms), over = (code) => { clearTimeout(t); resolve(code) }; child.on('error', () => over(null)).on('exit', over) })

/** The app folder built for Linux, with the service of tests/system/service.js: started the way the launcher does it. */
class LinuxHost extends Host {
  how = 'the app built for Linux, on Linux'; canFreeze = true; restarts = 0; #answering = null

  async #begin(port, restarted) {
    const s = this.service = new Service(this.app, { data: this.data }); if (this.token) s.token = this.token; this.token = s.token
    await s.start({ port, restarted }); this.port = s.port; put(path.join(this.work, 'service.json'), { pid: s.child.pid, born: proc.born(s.child.pid) }); let heard = 0
    clearInterval(this.#answering); this.#answering = setInterval(() => { for (; heard < s.messages.length; heard++) if (s.messages[heard].ev === 'request' && /-files$/.test(s.messages[heard].what)) this.#files(s.messages[heard].what === 'repair-files') }, 100)
  }
  /** What the launcher answers when it was asked to look at the program files, or to repair them. */
  #files(repair) {
    const restored = repair ? this.bringBack() : [], gone = [this.solver, ...[this.info.solver.data].flat().filter(Boolean).map((d) => path.join(this.app, d.file))].filter((f) => !fs.existsSync(f)).map((f) => 'app/' + path.relative(this.app, f))
    this.service.say({ op: 'files', result: { state: 'done', ok: !gone.length, count: 41, at: Date.now(), restored, problems: gone.map((file) => ({ path: file, text: 'missing' })), antivirus: false, text: gone.length ? 'A file of the program is missing.' : 'All program files are complete.' } })
  }
  async open() { this.restarts = 0; await this.#begin(0, 0) }
  /** The service has ended by itself or was ended: starts it again at the same address. */
  async again() { await this.service.exited; await this.#begin(this.port, ++this.restarts) }
  get over() { return this.service && this.service.over ? { who: 'service', ...this.service.over, log: this.service.log.slice(-2000) } : null }
  async shut() { clearInterval(this.#answering); const s = this.service; if (s.over) return s.over; await s.quit(); return s.over }
  repair() { this.#files(true) }
  killService() { return end(this.service.child.pid) }
  /** Does something to a solver process that is calculating just now; its number, or null when none was seen. */
  async solverProcess(signal, ms = 5000) { return sooner(() => proc.children(this.service.child.pid).find((p) => decides(proc.command(p), path.basename(this.solver)) && end(p, signal)), ms, 2) }
  async processes() {
    const { pid } = this.service.child, service = proc.look(pid); return { service, launcher: null, solvers: together(proc.children(pid).map(proc.look).filter(Boolean)) }
  }
  /** Ends what an earlier run has left behind when it was cut off. */
  async tidy() { const old = get(path.join(this.work, 'service.json')); if (old && old.born && proc.born(old.pid) === old.born) { await wait(1000); if (proc.born(old.pid) === old.born) end(old.pid) } this.restoreSolver() }
  async leave() {}
}

// ------------------------------------------------------------------ the Windows program

/** The Windows program folder with its launcher. What differs between Windows and Wine stands in the two classes below. */
class LauncherHost extends Host {
  launcher = null; ended = null
  get exe() { return path.join(this.program, EXE) }

  async open() {
    const note = path.join(this.work, 'address.txt'); fs.rmSync(note, { force: true }); this.ended = null
    const child = this.launcher = this.run(this.exe, ['--no-browser', '--url-file', this.there(note), '--data', this.there(this.data)]); child.on('exit', (code, signal) => { if (this.launcher === child) this.ended = { who: 'launcher', code, signal } }); child.on('error', () => {})
    const address = await sooner(() => { if (this.ended) throw new Error('The launcher ended: ' + JSON.stringify(this.ended) + '\n' + this.log()); return /:(\d+)\/.*#([0-9a-f]{64})$/.exec(text(note).trim()) }, 180000, 100)
    if (!address) throw new Error('The launcher gave no address\n' + this.log())
    this.port = Number(address[1]); this.token = address[2]
  }
  log() { return text(path.join(this.data, 'logs', 'launcher.log')).slice(-2000) }
  /** The launcher starts the service again by itself, at the same address. */
  async again() { if (!await sooner(async () => { if (this.ended) throw new Error('The launcher ended: ' + JSON.stringify(this.ended)); try { return await this.state({ ms: 2000 }) } catch { return null } }, 120000, 100)) throw new Error('The launcher did not start the service again\n' + this.log()) }
  get over() { return this.ended ? { ...this.ended, log: this.log() } : null }
  async shut() {
    const { launcher } = this; await this.call(this.exe, ['--quit', '--data', this.there(this.data)])
    if (launcher && !await sooner(() => this.ended, 20000, 50)) throw new Error('The launcher did not end\n' + this.log()); const { code } = this.ended || { code: 0 }; this.launcher = null; this.ended = null; return { code, signal: null }
  }
  repair() { this.request('POST', '/api/files/repair', {}).catch(() => {}) }
  call(exe, args) { return finish(this.run(exe, args), 60000) }
  async killService() { const { service } = await this.processes(); return Boolean(service && end(service.pid)) }
}

/** The Windows program in Wine. prefix, display and server belong to this run only. */
class WineHost extends LauncherHost {
  how = 'the Windows program in Wine, on Linux (not in Windows itself)'; canFreeze = true; wine = '/usr/lib/wine/wine64'
  constructor(o) {
    super(o); this.prefix = path.join(this.work, 'wine'); this.display = o.display || ':96'
    this.env = { HOME: process.env.HOME, PATH: '/usr/bin:/bin', LANG: 'C.UTF-8', WINEPREFIX: this.prefix, WINEDEBUG: '-all', WINEDLLOVERRIDES: 'mscoree,mshtml=;winemenubuilder.exe=d', DISPLAY: this.display }
  }
  there(file) { return 'Z:' + file.replaceAll('/', '\\') }
  run(exe, args) { return spawn(this.wine, [this.there(exe), ...args], { env: this.env, stdio: 'ignore' }) }
  async open() {
    const note = path.join(this.work, 'display.json'), old = get(note)
    if (!old || proc.born(old.pid) !== old.born) {
      const x = this.screen = spawn('Xvfb', [this.display, '-screen', '0', '1280x800x24', '-nolisten', 'tcp'], { stdio: 'ignore', detached: true }); x.unref(); let over = false; x.on('exit', () => { over = true }); await wait(1000)
      if (over) throw new Error('The display ' + this.display + ' is used by something else. Give another one with --display :<number>'); put(note, { pid: x.pid, born: proc.born(x.pid) })
    }
    if (!fs.existsSync(path.join(this.prefix, 'system.reg'))) { fs.mkdirSync(this.prefix, { recursive: true }); spawnSync('/usr/lib/wine/wineserver64', ['-p600'], { env: this.env, stdio: 'ignore' }); const code = await finish(spawn(this.wine, ['wineboot', '-i'], { env: this.env, stdio: 'ignore' }), 300000); if (code !== 0) throw new Error('Wine could not be prepared: ' + code) }
    return super.open()
  }
  #all() {
    const mine = 'WINEPREFIX=' + this.prefix
    return fs.readdirSync('/proc').filter((x) => /^\d+$/.test(x)).map(Number).map((pid) => ({ pid, name: windowsName(proc.command(pid)) })).filter((x) => x.name && text('/proc/' + x.pid + '/environ').split('\0').includes(mine))
  }
  async solverProcess(signal, ms = 10000) { const name = path.basename(this.solver); return sooner(() => this.#all().find((x) => x.name === name && decides(proc.command(x.pid), name) && end(x.pid, signal))?.pid, ms, 5) }
  async processes() {
    const all = this.#all(), of = (name) => all.filter((x) => x.name.toLowerCase() === name.toLowerCase()).map((x) => proc.look(x.pid)).filter(Boolean)
    return { service: of('node.exe')[0] || null, launcher: of(EXE)[0] || null, solvers: together([...of('mwcli.exe'), ...of('mwcli-real.exe')]) }
  }
  async tidy() { if (this.#all().length) { await this.call(this.exe, ['--quit', '--data', this.there(this.data)]); await sooner(() => !this.#all().some((x) => /^(EightMax|node|mwcli)/i.test(x.name)), 10000, 100); for (const x of this.#all()) if (/^(EightMax|node|mwcli)/i.test(x.name)) end(x.pid) } this.restoreSolver() }
  async leave() { spawnSync('/usr/lib/wine/wineserver64', ['-k'], { env: this.env, timeout: 20000 }); const note = path.join(this.work, 'display.json'), old = get(note); if (old && proc.born(old.pid) === old.born) end(old.pid, 'SIGTERM'); fs.rmSync(note, { force: true }) }
}

/** This test can also run in Wine as a whole, to try it out. That proves nothing about Windows, so the result must say it. */
const inWine = (root = process.env.SystemRoot || 'C:\\Windows') => fs.existsSync(path.join(root, 'System32', 'winecfg.exe'))

/** The Windows program in Windows itself. One PowerShell program (processes.ps1) stays open and answers questions about processes. */
class WindowsHost extends LauncherHost {
  how = inWine() ? 'the Windows program and this test in Wine (not in Windows itself)' : 'the Windows program in Windows'; canFreeze = !inWine(); #waiting = new Map(); #last = 0; #helper = null; #script = script(LOOKS)
  unseen = null; patience = 30000      // unseen: why nobody can look at the processes just now. That is another reason than that no solver process was there
  there(file) { return file }
  run(exe, args) { return spawn(exe, args, { stdio: 'ignore' }) }
  #ask(what, ms = this.patience) {
    if (!this.#helper) {
      const h = this.#helper = spawn(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'), ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', this.#script], { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true, env: { ...process.env, EMW_FOLDER: this.program } })
      let rest = ''; const over = (why) => { if (this.#helper === h) this.#helper = null; this.unseen = why; for (const w of this.#waiting.values()) w(null); this.#waiting.clear() }
      h.on('error', (e) => over('PowerShell, which looks for the processes, did not start (' + (e.code || e.message) + ')')); h.on('exit', (code, signal) => over('the script that looks for the processes ended by itself (' + (signal || 'code ' + code) + ')')); h.stdin.on('error', () => {})
      h.stdout.setEncoding('utf8').on('data', (t) => { rest += t; const lines = rest.split('\n'); rest = lines.pop(); for (const l of lines) { let x; try { x = JSON.parse(l) } catch { continue } this.#waiting.get(x.id)?.(x); this.#waiting.delete(x.id) } })
    }
    const id = ++this.#last
    return new Promise((resolve) => { const t = setTimeout(() => { this.#waiting.delete(id); this.unseen = 'the script that looks for the processes gave no answer in ' + ms / 1000 + ' seconds'; resolve(null) }, ms); this.#waiting.set(id, (x) => { clearTimeout(t); if (x) this.unseen = null; resolve(x) }); this.#helper.stdin.write(id + ' ' + what + '\n') })
  }
  async #all() { const x = await this.#ask('list'); return x && [x.processes].flat().filter(Boolean) }
  async solverProcess(signal) { const x = await this.#ask(signal === 'SIGKILL' ? 'end-solver' : 'freeze-solver'); if (x?.refused) this.canFreeze = false; return x && (x.ended || x.frozen) || null }
  async processes() {
    const all = await this.#all(); if (!all) return { service: null, launcher: null, solvers: null }
    const seen = (p) => p && { pid: p.pid, memoryMB: Math.round(p.memory / MIB * 10) / 10, ownMB: Math.round(p.own / MIB * 10) / 10, threads: p.threads, handles: p.handles, cpuS: p.cpu, childrenS: null }, of = (name) => all.filter((p) => p.name.toLowerCase() === name.toLowerCase()).map(seen)
    return { service: of('node.exe')[0] || null, launcher: of(EXE)[0] || null, solvers: together([...of('mwcli.exe'), ...of('mwcli-real.exe')]) }
  }
  async size(pids) { const x = await this.#ask('size ' + pids.join(',')); return x?.own ? { ownMB: Math.round(x.own / MIB) } : null }
  async tidy() { if ((await this.#all())?.length) { await this.call(this.exe, ['--quit', '--data', this.data]); await wait(3000); for (const p of await this.#all() || []) end(p.pid) } this.restoreSolver() }
  async leave() { this.#helper?.stdin.end() }
}

/** The way that fits the given program folder and this computer. */
function hostFor(o) {
  const { windows } = suitable(o.program); return process.platform === 'win32' ? new WindowsHost(o) : windows ? new WineHost(o) : new LinuxHost(o)
}

module.exports = { hostFor, suitable, Host, LinuxHost, WineHost, WindowsHost, proc, sooner, wait, windowsName, inWine, claim, EXE }
