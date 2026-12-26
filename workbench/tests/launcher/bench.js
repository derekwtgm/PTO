// Shared by the launcher tests: Wine or Windows itself, program folders with a fake service, and a launcher that can be watched and operated.
'use strict'
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http'), crypto = require('node:crypto')
const { spawn, spawnSync, execFile, execFileSync } = require('node:child_process'), { promisify } = require('node:util'), native = require('../windows/native.js'), { WIN, WHERE, ANYWHERE, place, takeAway } = native

const ROOT = path.resolve(__dirname, '../..')
const WORK = whole(path.resolve(process.env.EMW_WORK || path.join(os.tmpdir(), 'emw-launcher-tests')))
const INPUTS = path.resolve(process.env.EMW_INPUTS || path.join(ROOT, '..', '..', 'inputs'))
const PREFIX = path.resolve(process.env.EMW_WINEPREFIX || path.join(WORK, 'wineprefix'))
const SCREEN = process.env.EMW_DISPLAY || ':91'
const WINE = process.env.EMW_WINE || ['/usr/lib/wine/wine64', '/usr/bin/wine64', '/usr/bin/wine'].find((f) => fs.existsSync(f)) || 'wine'
const SERVER = process.env.EMW_WINESERVER || ['/usr/lib/wine/wineserver64', '/usr/bin/wineserver64', '/usr/bin/wineserver'].find((f) => fs.existsSync(f)) || 'wineserver'
const NAME = 'EightMax Workbench', EXE = NAME + '.exe'
const BUTTON = { security: 101, retry: 102, logs: 103, open: 104, emergency: 105, repair: 106, exit: 107 }

/** The temporary folder of Windows often comes with an old short name, C:\Users\SOMEBO~1. The launcher always shows the real one. */
function whole(folder) { if (!WIN) return folder; fs.mkdirSync(folder, { recursive: true }); return fs.realpathSync.native(folder) }
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const win = native.toWindows
const sha256 = (data) => crypto.createHash('sha256').update(data).digest('hex')
const lines = (file) => read(file).split('\n').slice(0, -1).map((l) => JSON.parse(l))
const read = (file) => { try { return fs.readFileSync(file, 'utf8') } catch { return '' } }

const wineEnv = (extra = {}) => native.environment(extra, { HOME: os.homedir(), PATH: '/usr/bin:/bin', LANG: 'C.UTF-8', DISPLAY: SCREEN, WINEPREFIX: PREFIX, WINEDEBUG: process.env.WINEDEBUG || '-all', WINEDLLOVERRIDES: 'mscoree,mshtml=;winemenubuilder.exe=d' })
/** Windows starts no program with a path of more than 259 characters. Then it goes by its old short names, as in the Explorer. */
const startable = (exe) => (WIN && exe.length > 259 ? JSON.parse(native.probe('short', exe)) : exe)
/** How a test starts a Windows program: here with spawn(), there through Wine. */
const launch = (exe, args, options) => spawn(...native.command(WINE, startable(exe), args), options)

/** Runs a Windows program to its end. */
function wine(exe, args = [], { env = {}, cwd = ANYWHERE, limit = 60000 } = {}) {
  return new Promise((resolve, reject) => {
    const began = performance.now(), child = launch(path.isAbsolute(exe) ? win(exe) : exe, args, { env: wineEnv(env), cwd, stdio: ['ignore', 'pipe', 'pipe'] })
    let out = '', err = ''
    child.stdout.on('data', (d) => { out += d }); child.stderr.on('data', (d) => { err += d })
    const timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error(path.basename(exe) + ' ' + args.join(' ') + ' did not end within ' + limit + ' ms')) }, limit)
    child.on('error', reject)
    child.on('exit', (code) => { clearTimeout(timer); setTimeout(() => resolve({ code, out, err, ms: Math.round(performance.now() - began) }), 5) })
  })
}

/** For a very busy computer: with EMW_SLOWER=3 the tests wait three times as long for what has to happen. The limits of the program itself stay. */
const SLOWER = Math.max(1, Number(process.env.EMW_SLOWER) || 1)

async function until(what, limit, look, every = 60) {
  limit *= SLOWER; const end = performance.now() + limit
  for (;;) {
    const value = await look()
    if (value) return value
    if (performance.now() > end) throw new Error('Not within ' + limit + ' ms: ' + what)
    await sleep(every)
  }
}

// ---- things built once

const tools = path.join(WORK, 'tools'), template = path.join(WORK, 'template', NAME); process.env.EMW_PROBE = path.join(tools, 'probe.exe')

function compile(output, sources, libraries, flags = []) {
  const stamp = sha256(sources.map((s) => fs.readFileSync(s)).join('') + flags + libraries)
  if (fs.existsSync(output) && read(output + '.stamp') === stamp) return
  if (WIN) throw new Error(path.basename(output) + ' was made from another state of the source, or not at all. Make it again on Linux: tests/windows/tools.sh')
  execFileSync('x86_64-w64-mingw32-g++-posix', ['-std=c++20', '-O1', '-Wall', '-Wextra', '-static', '-s', '-DUNICODE', '-D_UNICODE', '-DNOMINMAX', '-D_WIN32_WINNT=0x0A00', ...flags, '-o', output, ...sources, ...libraries], { stdio: 'inherit' })
  fs.writeFileSync(output + '.stamp', stamp)
}

/** The program folder of the tests: the real runtime and solver files, the fake service, and a launcher made for exactly this folder.
    Windows has no compiler for this. There the folder comes from a Linux computer (tests/windows/tools.sh), and only its age is checked. */
async function build() {
  fs.mkdirSync(tools, { recursive: true })
  const source = path.join(ROOT, 'launcher/src'), shared = ['json.cpp', 'base.cpp'].map((f) => path.join(source, f)), libraries = ['-lbcrypt', '-lole32', '-lshell32', '-luuid', '-ladvapi32']
  compile(path.join(tools, 'probe.exe'), [path.join(__dirname, 'probe.cpp'), ...shared], ['-lgdiplus', '-lgdi32', '-lpsapi', ...libraries])
  compile(path.join(tools, 'fake-browser.exe'), [path.join(__dirname, 'fake-browser.cpp')], ['-lws2_32', '-lshell32'], ['-municode', '-mwindows'])
  compile(path.join(tools, 'unit.exe'), [path.join(__dirname, 'unit.cpp'), ...['service.cpp', 'files.cpp'].map((f) => path.join(source, f)), ...shared], ['-lz', ...libraries], ['-municode'])

  const parts = [...fs.readdirSync(source).map((f) => path.join(source, f)), ...['launcher.rc', 'launcher.manifest', 'icon.ico', 'build.sh'].map((f) => path.join(ROOT, 'launcher', f)), path.join(__dirname, 'fake-service.js'), __filename, path.join(ROOT, 'tools/pack.js')]
  const stamp = sha256(parts.map((f) => sha256(fs.readFileSync(f))).join())
  if (read(path.join(WORK, 'template.stamp')) === stamp) return
  if (WIN) throw new Error('The program folder of the tests was made from another state of the source. Make it again on Linux: tests/windows/tools.sh')
  fs.rmSync(path.join(WORK, 'template'), { recursive: true, force: true })
  const put = (rel, data) => { const to = path.join(template, rel); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, data) }
  for (const f of ['node.exe', 'LICENSE', 'PROVENANCE.json']) put('app/runtime/' + f, fs.readFileSync(path.join(INPUTS, 'windows', f)))
  for (const f of ['mwcli.exe', 'live540.dat', 'EightMax.exe']) put('app/solver/' + f, fs.readFileSync(path.join(INPUTS, 'windows', f)))
  put('app/solver/README.txt', 'The solver.\n'); put('app/ui/index.html', '<title>EightMax Workbench</title>\n'); put('app/ui/app.js', '// test\n'.repeat(500))
  put('app/service/main.js', fs.readFileSync(path.join(__dirname, 'fake-service.js')))
  const { version, milestone } = require(path.join(ROOT, 'tools/tree.js')).IDENTITY; put('app/build.json', JSON.stringify({ name: NAME, version, milestone, build: '0123456789abcdef' }))
  put('User Manual.pdf', '%PDF-1.4 test\n'); put('READ ME FIRST.txt', 'Start EightMax Workbench.exe\n')
  await finishProgram(template)
  fs.writeFileSync(path.join(WORK, 'template.stamp'), stamp)
}

/** Adds the launcher and repair.dat to a program folder, with the real packing tool and build script. */
async function finishProgram(folder) {
  const { manifest, repair } = require(path.join(ROOT, 'tools/pack.js')), list = manifest(folder), file = path.join(WORK, 'manifest-' + sha256(folder).slice(0, 8) + '.txt')
  fs.writeFileSync(file, list)
  const made = await promisify(execFile)('bash', [path.join(ROOT, 'launcher/build.sh'), file, path.join(folder, EXE)])      // fails when the script fails
  if (made.stderr) throw new Error('launcher/build.sh: ' + made.stderr)
  fs.writeFileSync(path.join(folder, 'repair.dat'), repair(folder, list))
  fs.rmSync(file)
}

let screenProcess = null
async function openScreen() {
  if (WIN) {
    if ((await probe('screen')).code !== 0) throw new Error('No window can be opened here')
    if ((await probe('free-front')).code !== 0) console.log('Windows may keep the windows of these tests in the background.')
    return
  }
  fs.mkdirSync(PREFIX, { recursive: true })
  spawnSync(SERVER, ['-p60'], { env: wineEnv(), stdio: 'ignore' })    // stays for a minute after the last program, so that not every start pays for it
  if (!fs.existsSync('/tmp/.X11-unix/X' + SCREEN.slice(1))) {
    screenProcess = spawn('Xvfb', [SCREEN, '-screen', '0', '1600x1300x24', '-nolisten', 'tcp'], { stdio: 'ignore' })
    await until('the virtual screen', 5000, () => fs.existsSync('/tmp/.X11-unix/X' + SCREEN.slice(1)))
  }
  const set = (key, name, value, type = 'REG_SZ') => wine('reg', ['add', key, '/v', name, '/t', type, '/d', String(value), '/f'])
  await set('HKCU\\Software\\Wine\\X11 Driver', 'Managed', 'N')     // without a window manager Wine would wait two seconds for an answer each time
  await set('HKCU\\Control Panel\\Desktop', 'FontSmoothing', 2)
  await set('HKCU\\Control Panel\\Desktop', 'FontSmoothingType', 2, 'REG_DWORD')
  await set('HKCU\\Control Panel\\Desktop', 'LogPixels', 96, 'REG_DWORD')
  for (const font of ['Segoe UI', 'Segoe UI Semibold']) await set('HKCU\\Software\\Wine\\Fonts\\Replacements', font, 'Liberation Sans')
  if ((await probe('screen')).code !== 0) throw new Error('Wine shows no windows in ' + PREFIX + ': its programs were started without a screen or on another one. End them (wineserver -k with this WINEPREFIX) and try again.')
}
const closeScreen = () => { if (screenProcess) screenProcess.kill() }

/** Types keys on the screen, for whatever window has the keyboard: 'Control_L+Alt_L+F12'. */
const type = (...keys) => (WIN ? native.probe('keys', ...keys) : execFileSync('python3', [path.join(__dirname, 'keys.py'), SCREEN, ...keys]))

/** A helper program that goes on in the background; resolves when it has begun. */
function probeStart(...args) {
  return new Promise((resolve, reject) => {
    const child = launch(win(path.join(tools, 'probe.exe')), args.map(String), { env: wineEnv(), cwd: ANYWHERE, stdio: ['ignore', 'pipe', 'ignore'] })
    let out = ''
    const ended = new Promise((done) => child.on('exit', () => setTimeout(() => done(out.trim().split(/\s+/)), 5)))
    child.stdout.on('data', (d) => { out += d; if (out.includes('\n')) resolve({ child, ended, first: out.trim().split(/\s+/)[0] }) })
    child.on('error', reject)
  })
}

const probe = async (...args) => { const r = await wine(path.join(tools, 'probe.exe'), args.map(String)); return { ...r, json: r.out.trim() ? JSON.parse(r.out) : null } }

/** Processes whose command line mentions this folder. */
function processesOf(folder) {
  const wanted = win(folder), found = []
  if (WIN) return native.processes(wanted).filter((p) => p.line.toLowerCase().includes(wanted.toLowerCase()))
  for (const id of fs.readdirSync('/proc').filter((n) => /^\d+$/.test(n))) {
    const line = read('/proc/' + id + '/cmdline').replaceAll('\0', ' ').trim()
    if (line.includes(wanted) && !/\sState:\sZ/.test(read('/proc/' + id + '/status')) && !line.startsWith('/')) found.push({ id: Number(id), line })
  }
  return found
}
/** What a process uses, in MB. */
const memoryOf = (id) => (WIN ? native.processes().find((p) => p.id === id).mb : Number(/VmRSS:\s+(\d+)/.exec(read('/proc/' + id + '/status'))[1]) >> 10)
/** Stops a process where it is, and lets it go on. */
const freeze = (id) => (WIN ? native.probe('suspend', id) : process.kill(id, 'SIGSTOP')), thaw = (id) => { try { if (WIN) native.probe('resume', id); else process.kill(id, 'SIGCONT') } catch { /* ended meanwhile */ } }

/** A value in the registry of the test user until the test is over. */
async function registry(test, key, name, value) {
  const which = name ? ['/v', name] : ['/ve']
  assert.equal((await wine('reg', ['add', key, ...which, '/t', 'REG_SZ', '/d', value, '/f'])).code, 0)
  test.after.push(() => wine('reg', ['delete', key, '/f']))
}

/** Answers the message box of the launcher in this folder, not one of a test that runs beside it; returns what it said. */
async function dialog(folder, button, limit = 8000) {
  const ours = win(folder).toLowerCase() + '\\', box = await until('a message box', limit, async () => (await probe('dialogs')).json.find((b) => b.program.toLowerCase().startsWith(ours)))
  await probe('answer', box.process, button)
  return box
}

// ---- one test

class Test {
  constructor(group, name) {
    this.group = group; this.name = name; this.running = []; this.after = []
    this.home = fs.mkdtempSync(path.join(WORK, 'run', group + '-')); this.data = path.join(this.home, 'data')
  }

  /** A fresh program folder. Big files are hard links to the template: replace(), never write into them. The launcher is a real copy, because Wine names the folder of the first link for all of them, and dialog() needs the right one; on Windows all programs are (native.place). */
  async folder(name = NAME, from = template) {
    const to = path.join(this.home, name)
    fs.mkdirSync(path.dirname(to), { recursive: true })
    if (WIN) { native.mirror(from, to); return to }
    execFileSync('cp', ['-al', '--', from, to])
    if (fs.existsSync(path.join(from, EXE))) { fs.rmSync(path.join(to, EXE)); execFileSync('cp', ['-p', '--', path.join(from, EXE), path.join(to, EXE)]) }
    return to
  }
  /** Tells the fake service how to behave from its next start on. */
  mode(text, data = this.data) { fs.mkdirSync(data, { recursive: true }); fs.writeFileSync(path.join(data, 'fake-mode'), text) }
  replace(file, data) { fs.rmSync(file, { force: true, recursive: true }); fs.writeFileSync(file, data) }

  async headless(folder, args, options = {}) {
    const out = path.join(this.home, 'out-' + this.after.length + '-' + Math.random().toString(36).slice(2, 8) + '.json')
    const r = await wine(path.join(folder, EXE), [...args, '--data', win(options.data || this.data), '--out', win(out)], options)   // a message box would wait for a click, and the limit would end the test
    return { ...r, result: read(out) ? JSON.parse(read(out)) : null }
  }

  start(folder, args = ['--no-browser'], { env = {}, cwd = ANYWHERE, data = this.data, exe = EXE, program = win(path.join(folder, exe)) } = {}) {
    const launcher = new Launcher(this, folder, args, { env, cwd, data, program })
    this.running.push(launcher)
    return launcher
  }

  async clean() {
    for (const l of this.running) l.child.kill('SIGKILL')
    for (const step of this.after.reverse()) await step()
    await sleep(50)
    native.kill(processesOf(this.home))
    if (!process.env.EMW_KEEP) native.remove(this.home)
  }
}

class Launcher {
  constructor(test, folder, args, { env, cwd, data, program }) {
    this.test = test; this.folder = folder; this.data = data; this.urlFile = path.join(test.home, 'url-' + test.running.length + '.txt')
    this.child = launch(program, ['--data', win(data), '--url-file', win(this.urlFile), ...args], { env: wineEnv(env), cwd, stdio: 'ignore' })
    this.code = undefined; this.began = performance.now()
    this.ended = new Promise((resolve) => this.child.on('exit', (code) => { this.code = code; this.lasted = performance.now() - this.began; resolve(code) }))
  }
  get key() { return sha256(Buffer.from(win(this.data).toUpperCase(), 'utf16le')).slice(0, 16) }
  log() { return read(path.join(this.data, 'logs/launcher.log')) }
  serviceLog() { return read(path.join(this.data, 'logs/service.log')) }
  /** The ms between two notes in the log of the launcher, the first one at its last place. Unlike a clock of the test, this does not count how long a busy computer needs to look. */
  between(first, then) {
    const lines = this.log().split('\n'), a = lines.findLastIndex((l) => l.includes(first)), b = lines.findIndex((l, i) => i > a && l.includes(then)), at = (l) => Date.parse(l.slice(0, 23).replace(' ', 'T'))
    if (a < 0 || b < 0) throw new Error('Not in the log: ' + first + ', then ' + then + '\n' + this.log())
    return at(lines[b]) - at(lines[a])
  }
  /** What each start of the fake service has left behind. */
  services() { return lines(path.join(this.data, 'fake-service.jsonl')) }
  async ready(limit = 20000) {
    await until('the service is ready\n' + this.log(), limit, () => read(this.urlFile) || this.code !== undefined)
    if (this.code !== undefined) throw new Error('The launcher ended with code ' + this.code + '\n' + this.log())
    this.url = new URL(read(this.urlFile))
    return this.url
  }
  request(method, where, body = '') {
    return new Promise((resolve, reject) => {
      const r = http.request({ host: '127.0.0.1', port: Number(new URL(read(this.urlFile)).port), method, path: where }, (res) => { let t = ''; res.on('data', (d) => { t += d }).on('end', () => resolve(JSON.parse(t || 'null'))) })
      r.on('error', reject); r.end(body)
    })
  }
  /** Every message a fake service of this data folder has received, also of those that are gone. */
  received(op) { return lines(path.join(this.data, 'fake-received.jsonl')).filter((m) => !op || m.op === op) }
  say(message) { return this.request('POST', '/say', typeof message === 'string' ? message : JSON.stringify(message) + '\n') }
  state(change) { return this.request('POST', '/state', JSON.stringify(change)) }
  crash(code = 7) { return this.request('POST', '/exit', String(code)) }
  /** A connected dashboard; call the result to close it. */
  async dashboard() {
    const port = Number(new URL(read(this.urlFile)).port)
    const r = http.get({ host: '127.0.0.1', port, path: '/stream' }); r.on('error', () => {})
    await new Promise((resolve, reject) => { r.on('response', (res) => { res.on('error', () => {}); res.resume(); resolve() }); setTimeout(() => reject(new Error('no stream')), 5000).unref() })
    return () => r.destroy()
  }
  /** The window as the user sees it, or null. */
  async view(name = this.key) {
    const all = (await probe('list')).json, w = all.find((x) => x.class === 'EightMaxWorkbench.' + name) || null
    if (!w) return null
    const shown = w.parts.filter((p) => p.shown), texts = shown.filter((p) => !p.id).map((p) => p.text)
    return { ...w, shown, texts, all: texts.join('\n'), buttons: shown.filter((p) => p.id && p.enabled).map((p) => p.id), headline: texts.at(-2), body: texts.at(-1) }
  }
  async until(what, look, limit = 10000) {
    let last = null
    try { return await until(what, limit, async () => { last = await this.view(); return last && look(last) ? last : null }, 100) } catch (e) { e.message += '\nThe window said: ' + JSON.stringify(last && { ...last, shown: undefined, parts: undefined, all: undefined }) + '\n' + this.log(); throw e }
  }
  async click(button) {
    const v = await this.view()
    const r = await probe('click', v.process, BUTTON[button])
    if (r.code) throw new Error('The button "' + button + '" cannot be clicked now')
  }
  async close() { const v = await this.view(); await probe('close', v.process) }
  async end(limit = 8000) {
    limit *= SLOWER
    const code = await Promise.race([this.ended, sleep(limit).then(() => 'still running')])
    if (code === 'still running') throw new Error('The launcher did not end within ' + limit + ' ms\n' + this.log())
    return code
  }
}

module.exports = { ROOT, WORK, INPUTS, PREFIX, SCREEN, WIN, WHERE, SLOWER, NAME, EXE, BUTTON, tools, template, sleep, until, win, wine, wineEnv, sha256, read, build, finishProgram, openScreen, closeScreen, probe, probeStart, type, registry, dialog, processesOf, memoryOf, freeze, thaw, place, takeAway, Test }
