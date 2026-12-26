'use strict'
// The only place that knows whether a test runs on Windows itself or in Wine on Linux. Used by the tests of the launcher,
// of the package and of the whole app; the tests ask here instead of having two versions.
const fs = require('node:fs'), http = require('node:http'), os = require('node:os'), path = require('node:path'), { execFileSync, spawnSync } = require('node:child_process')

const WIN = process.platform === 'win32', runner = process.env.GITHUB_ACTIONS === 'true'
/** The Windows half of the tests can also run in Wine, with the node.exe for Windows (tests/windows/in-wine.sh). That proves the scripts, not Windows. */
const IN_WINE = WIN && fs.existsSync(path.join(process.env.SystemRoot || 'C:\\Windows', 'system32', 'winecfg.exe'))
/** What a result says about the computer: never "Windows" for Wine, and never "a PC at home" for a computer of GitHub. */
const WHERE = !WIN ? 'Wine 9 on Linux, not Windows' : IN_WINE ? 'Wine 9 on Linux, not Windows (the Windows half of the test programs)'
  : os.version() + ' ' + os.release() + (runner ? ', a computer of GitHub (' + (process.env.ImageOS || 'image') + ' ' + (process.env.ImageVersion || 'unknown') + ')' : '')

/** A path as a Windows program must get it. */
const toWindows = (file) => (WIN ? path.resolve(file) : 'Z:' + path.resolve(file).replaceAll('/', '\\'))
/** Program and arguments for spawn(): the program itself, or Wine with the program as its first argument. */
const command = (wine, exe, args) => (WIN ? [exe, args] : [wine, [exe, ...args]])
/** What a program finds in its environment. On Windows everything but what belongs to these tests, as after a double-click. Names do not
    depend on capitals there: "Path" and "PATH" together would be one too many. */
function environment(extra, forWine) {
  if (!WIN) return { ...forWine, ...extra }
  const names = new Set(Object.keys(extra).map((n) => n.toLowerCase()))
  return { ...Object.fromEntries(Object.entries(process.env).filter(([n]) => !names.has(n.toLowerCase()) && !/^(EMW|PACKAGE|NODE|NPM|PLAYWRIGHT|GITHUB|RUNNER|ACTIONS)_/i.test(n))), ...extra }
}
/** A folder that is always there, for programs that must not depend on where they are started. */
const ANYWHERE = WIN ? 'C:\\' : '/'

/** A PowerShell script of the tests: gives back its path, or throws a sentence that says what to do. PowerShell itself would only leave a number when it is missing.
    On Linux some tests need the script as well, with a stand-in for PowerShell. */
function script(file, windows = WIN) {
  const text = file + '.txt', name = path.basename(file); if (fs.existsSync(file)) return file      // tools/release.js puts these scripts into the source package as text
  throw new Error('The PowerShell script ' + file + ' is needed here, and it is not there. ' + (fs.existsSync(text) ? 'The source package holds it as text, with ".txt" after its name. Give it its name with this command, then start again:\n  ' + (windows ? 'ren "' + text + '" ' + name : 'mv "' + text + '" "' + file + '"') : 'It is a part of the source of EightMax Workbench: take ' + name + ' from there, then start again.'))
}

/** tests/launcher/probe.cpp, made on Linux. Only needed on Windows. */
const probe = (...args) => execFileSync(process.env.EMW_PROBE, args.map(String), { encoding: 'utf8', maxBuffer: 1 << 27, windowsHide: true, timeout: 30000 })
/** Windows only: [{ id, parent, name, file, line, mb, own, threads, handles, born, cpuMs }] of all processes, or of those whose command line or file contains this text. */
const processes = (text = '') => JSON.parse(probe('processes', text))
/** The processes of a program folder. */
const below = (folder, list = processes()) => list.filter((p) => p.file.toLowerCase().startsWith(path.resolve(folder).toLowerCase() + '\\'))
/** Windows only: the windows of our launcher: [{ process, title, visible, minimised, parts }]. */
const launchers = () => JSON.parse(probe('list'))
/** Windows only: closes the windows of a browser, as with the cross in the corner. */
const closeBrowser = (id) => { probe('close-browser', id) }
/** Ends processes; one that is gone meanwhile is fine. */
const kill = (list) => { for (const p of list) try { process.kill(p.id ?? p, 'SIGKILL') } catch { /* gone */ } }

/** Windows holds files that were just used for a moment (search index, virus protection): try again for some seconds. */
const remove = (at) => fs.rmSync(at, { recursive: true, force: true, maxRetries: WIN ? 12 : 0, retryDelay: 250 })
/** Another name for the same file. Windows does not delete any name of a program while one of them runs, so programs are copied there. */
const place = (from, to) => (WIN && /\.exe$/i.test(to) ? fs.copyFileSync(from, to) : fs.linkSync(from, to))
/** A folder with the same files, see place(). */
function mirror(from, to, each = place) {
  fs.mkdirSync(to, { recursive: true })
  for (const e of fs.readdirSync(from, { withFileTypes: true })) { const a = path.join(from, e.name), b = path.join(to, e.name); if (e.isDirectory()) mirror(a, b, each); else each(a, b) }
}
/** A folder with copies of all files. Not fs.cpSync: for Windows that one of Node.js 22 makes another name of a folder with a special letter. */
const copy = (from, to) => mirror(from, to, (a, b) => fs.copyFileSync(a, b))
/** Takes a program away that may be running. Windows refuses to delete it then, but not to rename it: so it gets another name first. */
function takeAway(file, running = () => []) {
  if (!WIN) { fs.rmSync(file); kill(running()); return }
  const aside = path.join(path.dirname(path.dirname(file)), 'taken away ' + process.hrtime.bigint())
  fs.renameSync(file, aside)
  for (let i = 0; ; i++) { kill([...running(), ...processes(aside)]); try { fs.rmSync(aside); return } catch (e) { if (i > 40) throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100) } }
}
/** Unpacks a ZIP with what the system has. */
function unzip(zip, to) {
  const r = WIN ? spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', 'Add-Type -AssemblyName System.IO.Compression.FileSystem; [IO.Compression.ZipFile]::ExtractToDirectory($env:EMW_FROM, $env:EMW_TO)'], { encoding: 'utf8', env: { ...process.env, EMW_FROM: path.resolve(zip), EMW_TO: path.resolve(to) }, windowsHide: true, timeout: 300000 })
    : spawnSync('unzip', ['-q', zip, '-d', to], { encoding: 'utf8' })
  if (r.status !== 0) throw new Error('The ZIP could not be unpacked: ' + (r.error || r.stderr))
}
/** A picture of the screen, or of a part of it: [left, top, right, bottom]. */
function shot(file, part, screen) {
  if (WIN) { probe('shot', path.resolve(file), ...(part || [])); return }
  const crop = part ? ['-crop', (part[2] - part[0]) + 'x' + (part[3] - part[1]) + '+' + part[0] + '+' + part[1], '+repage'] : []
  execFileSync('import', ['-display', screen, '-window', 'root', ...crop, file])
}

/** One page or answer: { status, text }. Not fetch(): in Wine that one of the Node.js for Windows gets no connection. */
const page = (url) => new Promise((resolve, reject) => { http.get(url, (r) => { let text = ''; r.setEncoding('utf8').on('data', (t) => { text += t }).on('end', () => resolve({ status: r.statusCode, text })).on('error', reject) }).on('error', reject) })
/** A browser for the tests: Chromium on Linux, Microsoft Edge on Windows. The package needs no browser of its own for that. */
const browser = (more = {}) => { let p; try { p = require('playwright') } catch { p = require('playwright-core') } return p.chromium.launch({ ...(WIN ? { channel: 'msedge' } : {}), ...more }) }

module.exports = { WIN, IN_WINE, WHERE, ANYWHERE, toWindows, command, environment, script, probe, processes, below, launchers, closeBrowser, kill, remove, place, mirror, copy, takeAway, unzip, shot, page, browser }
