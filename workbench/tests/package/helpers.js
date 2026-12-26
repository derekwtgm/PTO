// Shared by the package tests. run.sh (on Windows: tests/windows/run.js) prepares the folders and passes them in the environment.
'use strict'
const fs = require('node:fs'), path = require('node:path'), { spawn, spawnSync } = require('node:child_process')
const tree = require('../../tools/tree.js'), pack = require('../../tools/pack.js'), native = require('../windows/native.js'), { WIN, WHERE } = native, { SMALLS } = require('./smalls.js')

const SOURCE = path.resolve(__dirname, '../..')
const need = (name) => process.env[name] || (() => { throw new Error(name + ' is not set: start these tests with tests/package/run.sh') })()
const WORK = need('PACKAGE_WORK')                  // everything temporary, also the pictures of the windows
const BUILD = process.env.PACKAGE_BUILD             // a finished build: release/ program/ work/
const { IDENTITY, sha256, list } = tree
const APP = 'EightMax Workbench', EXE = APP + '.exe'
const KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\EightMaxWorkbench'

/** A new empty folder in the work folder. */
function folder(name) {
  const at = path.join(WORK, name)
  native.remove(at)
  fs.mkdirSync(at, { recursive: true })
  return at
}
function run(file, args, options = {}) {
  const r = spawnSync(file, args, { encoding: 'utf8', maxBuffer: 1 << 28, ...options })
  if (r.error) throw r.error
  return r
}
const must = (file, args, options) => { const r = run(file, args, options); if (r.status !== 0) throw new Error(file + ' ' + args.join(' ') + ' ended with ' + r.status + '\n' + r.stdout + r.stderr); return r.stdout }
const node = (script, args, options) => run(process.execPath, [path.join(SOURCE, script), ...args], options)
/** {path: sha256} of every file below a folder. */
const sums = (at) => Object.fromEntries(list(at).map((rel) => [rel, sha256(fs.readFileSync(path.join(at, rel)))]))
/** The one file of the release whose name ends like this. */
function released(ending) {
  const names = fs.readdirSync(path.join(BUILD, 'release')).filter((n) => n.endsWith(ending))
  if (names.length !== 1) throw new Error('One file *' + ending + ' expected in the release, found ' + names.length)
  return path.join(BUILD, 'release', names[0])
}

// ---- Wine, or Windows itself ----

const PREFIX = process.env.PACKAGE_PREFIX
const environment = () => native.environment({}, { HOME: process.env.HOME, PATH: '/usr/bin:/bin', LANG: 'C.UTF-8', WINEPREFIX: PREFIX, WINEDEBUG: '-all',
  WINEDLLOVERRIDES: 'mscoree,mshtml=;winemenubuilder.exe=d', DISPLAY: process.env.PACKAGE_DISPLAY || '' })
const WINE = process.env.PACKAGE_WINE || '/usr/lib/wine/wine64'
const wine = ([program, ...args], options = {}) => { const from = performance.now(), r = run(...native.command(WINE, program, args), { env: environment(), timeout: 120000, ...options }); return { ...r, ms: Math.round(performance.now() - from) } }
const helper = (...args) => wine([path.join(WORK, 'helper.exe'), ...args])
/** Starts a Windows program and does not wait. `ended` is the promise of its exit code. */
function start([program, ...args]) {
  const p = spawn(...native.command(WINE, program, args), { env: environment(), stdio: 'ignore' })
  return { ended: new Promise((done) => p.on('exit', done)) }
}
const windowsPath = WIN ? (file) => path.resolve(file) : (file) => file.startsWith(PREFIX + '/drive_c/') ? 'C:\\' + file.slice((PREFIX + '/drive_c/').length).replaceAll('/', '\\') : 'Z:' + file.replaceAll('/', '\\')
/** Where the tests themselves find a file with this Windows path. */
const linuxPath = WIN ? (file) => file : (file) => file.startsWith('C:\\') ? path.join(PREFIX, 'drive_c', file.slice(3).replaceAll('\\', '/')) : file.slice(2).replaceAll('\\', '/')

let places = null
/** The folders of the user, as the tests themselves find them. */
function user() {
  if (places) return places
  const [local, roaming, profile] = WIN ? [process.env.LOCALAPPDATA, process.env.APPDATA, process.env.USERPROFILE] : wine(['cmd', '/c', 'echo %LOCALAPPDATA%& echo %APPDATA%& echo %USERPROFILE%']).stdout.split(/\r?\n/).map((l) => l.trim())
  return places = { local: linuxPath(local), program: path.join(linuxPath(local), 'Programs', APP), data: path.join(linuxPath(local), APP),
    menu: path.join(linuxPath(roaming), 'Microsoft/Windows/Start Menu/Programs', APP + '.lnk'), desktop: path.join(linuxPath(profile), 'Desktop', APP + '.lnk') }
}
/** The entry of the app in "Apps" of Windows, or null. */
function entry() {
  const r = helper('entry', KEY.replace('HKCU\\', ''))
  if (r.status !== 0) return null
  return Object.fromEntries(r.stdout.trim().split('\n').map((l) => { const [name, kind, value] = l.trim().split('|'); return [name, kind === 'D' ? Number(value) : value] }))
}
const shortcut = (file) => { if (!fs.existsSync(file)) return null; const [target, args, dir, about] = helper('link', windowsPath(file)).stdout.trim().split('|'); return { target, args, dir, about } }

/** Runs a command line exactly as it is written: /D= and _?= must be last and without quotes, but Wine would add some. */
function line(text) {
  const at = path.join(WORK, 'line.txt')
  fs.writeFileSync(at, text)
  return helper('run', windowsPath(at))
}
/** Runs a Setup silently. where: a Windows folder for /D=. */
const setup = (exe, where) => line('"' + windowsPath(exe) + '" /S' + (where ? ' /D=' + where : ''))
/** Runs the uninstaller like Windows does. It goes on in a copy of itself (Un.exe) so that it can delete itself: wait for that one. */
function uninstall(program) {
  const r = line('"' + windowsPath(program) + '\\Uninstall.exe" /S')
  if (r.status !== 0 || helper('ended', 'Un.exe', '60').status !== 0) throw new Error('The uninstaller did not start or did not end')
}
/** Without the copy: then its exit code can be seen, but Uninstall.exe itself stays. */
const uninstallInPlace = (program) => line('"' + windowsPath(program) + '\\Uninstall.exe" /S _?=' + windowsPath(program))
/** Nothing of the app is installed, running or saved any more. Only for the Wine prefix of these tests, or a computer that is thrown away. */
function clean() {
  if (WIN && process.env.GITHUB_ACTIONS !== 'true') throw new Error('These tests delete the installed app with its settings and history')
  for (const name of ['Un.exe', 'helper.exe', ...smalls]) wine(['taskkill', '/f', '/im', name])      // after a failed test
  fs.rmSync(path.join(user().program, 'stuck.txt'), { force: true })
  wine([path.join(WORK, 'standin.exe'), '--quit'])
  for (const at of [user().program, user().data]) native.remove(at)
  for (const at of [user().menu, user().desktop]) fs.rmSync(at, { force: true })
  wine(['reg', 'delete', KEY, '/f'])
}

// ---- small programs: the real Setup script with a tiny program folder, so that a build takes a second ----

const file = (at, rel, data) => { const to = path.join(at, rel); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, data); fs.utimesSync(to, tree.STAMP, tree.STAMP) }
const smalls = []
/** o: {version, files: {path: text}, launcher: bytes, source: another copy of this source, mb: the size this Setup believes in}; without it the one of smalls.js.
    Returns {program, setup}: the program folder and its Setup. */
function small(name, o = SMALLS[name]) {
  if (process.env.PACKAGE_SMALLS) { const ready = path.join(process.env.PACKAGE_SMALLS, name); smalls.push(name + '-Setup.exe'); return { program: path.join(ready, 'program'), setup: path.join(ready, name + '-Setup.exe') } }
  const at = folder(name), source = o.source || SOURCE, program = path.join(at, 'program'), lists = path.join(at, 'lists')
  smalls.push(name + '-Setup.exe')
  fs.mkdirSync(lists, { recursive: true })
  const files = { 'READ ME FIRST.txt': 'read me ' + o.version, 'User Manual.pdf': '%PDF-1.4 ' + o.version, 'app/build.json': JSON.stringify({ ...IDENTITY, version: o.version, build: sha256(o.version).slice(0, 16) }),
    'app/runtime/node.exe': 'node ' + o.version, 'app/solver/mwcli.exe': 'solver', 'app/service/main.js': '// main ' + o.version, 'app/service/platforms/one.js': '// one', 'app/ui/index.html': '<!doctype html>' + o.version, ...o.files }
  for (const [rel, data] of Object.entries(files)) file(program, rel, data)
  const manifest = pack.manifest(program)
  fs.writeFileSync(path.join(lists, 'manifest.txt'), manifest)
  file(program, EXE, Buffer.concat([o.launcher || fs.readFileSync(path.join(WORK, 'standin.exe')), Buffer.from('version ' + o.version)]))
  file(program, 'repair.dat', pack.repair(program, manifest))
  must(process.execPath, [path.join(source, 'tools/release.js'), 'lists', program, lists])
  if (o.mb) { const list = path.join(lists, 'files.nsh'); fs.writeFileSync(list, fs.readFileSync(list, 'utf8').replace(/^!define APP_KB \d+$/m, '!define APP_KB ' + Math.round(o.mb) * 1024)) }
  const out = path.join(at, name + '-Setup.exe')
  must('makensis', ['-NOCONFIG', '-NOCD', '-V2', '-WX', '-INPUTCHARSET', 'UTF8', '-DPROGRAM=' + program, '-DLISTS=' + lists, '-DOUT=' + out, path.join(source, 'installer/setup.nsi')])
  return { program, setup: out }
}

/** A picture of the whole screen. */
const picture = (file) => native.shot(file, null, process.env.PACKAGE_DISPLAY)

module.exports = { WIN, WHERE, SOURCE, WORK, BUILD, PREFIX, IDENTITY, APP, EXE, KEY, tree, pack, sha256, list, folder, run, must, node, sums, released,
  wine, start, helper, line, windowsPath, linuxPath, user, entry, shortcut, setup, uninstall, uninstallInPlace, clean, small, picture }
