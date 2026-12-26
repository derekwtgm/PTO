// The real Setup program of the release: install, use, install again while the app runs, uninstall. On Linux it runs under Wine.
'use strict'
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const h = require('./helpers.js'), privacy = require('./private.js'), { page } = require('../windows/native.js')
const { APP, EXE, BUILD } = h

// What the solver has learned is only in repair.dat, and the launcher unpacks it at the first start.
const SETUP = h.released('-Setup.exe'), all = h.sums(path.join(BUILD, 'program')), learned = Object.keys(all).filter(h.pack.LATER).sort(), shipped = Object.fromEntries(Object.entries(all).filter(([rel]) => !learned.includes(rel))), work = h.folder('setup')
const real = !fs.readFileSync(path.join(BUILD, 'program', EXE)).includes(Buffer.from('Stand-in for tests', 'utf16le'))
const onlyReal = { skip: !real && 'this build has the stand-in instead of the launcher' }
const home = h.user().program, data = h.user().data
const UNUSUAL = "C:\\Meine Programme (neu) & [test] 100%\\Grüße 日本語 d'été\\" + APP
const pause = (ms) => new Promise((r) => setTimeout(r, ms))

function complete(folder, want = shipped) {
  const have = h.sums(folder)
  assert.ok(have['Uninstall.exe'])
  delete have['Uninstall.exe']
  assert.deepEqual(have, want)
}
/** What the installed launcher itself says about its files: before the first start only the learned strategies are missing, and it unpacks them. */
function check(folder) {
  const out = path.join(work, 'check.json'), ask = (option, status) => { fs.rmSync(out, { force: true }); assert.equal(h.wine([path.join(folder, EXE), option, '--out', h.windowsPath(out)]).status, status); return JSON.parse(fs.readFileSync(out, 'utf8')) }
  assert.deepEqual(ask('--check', 1).problems.map((p) => [p.path, p.problem]).sort(), learned.map((rel) => [rel, 'missing']))
  const first = ask('--repair', 0); assert.deepEqual(first.restored, []); complete(folder, all); const result = ask('--check', 0)
  assert.ok(result.ok, result.text)
  return result
}
/** Starts the installed app without a browser and waits until its page answers. */
async function startApp(folder) {
  const file = path.join(work, 'address.txt')
  fs.rmSync(file, { force: true })
  const app = h.start([path.join(folder, EXE), '--no-browser', '--url-file', h.windowsPath(file)])
  for (let i = 0; i < 600 && !(fs.existsSync(file) && fs.readFileSync(file, 'utf8').includes('#')); i++) await pause(100)
  const address = new URL(fs.readFileSync(file, 'utf8').trim())
  const answers = () => page(address.origin + '/').then((r) => r.status === 200, () => false)
  assert.ok(await answers(), 'the dashboard answers at ' + address.origin)
  return { ...app, answers }
}

test.before(() => h.clean())
test.after(() => { if (fs.existsSync(path.join(home, EXE))) h.wine([path.join(home, EXE), '--quit']); h.clean() })

test('silent installation into the normal folder', (t) => {
  const r = h.setup(SETUP)
  assert.equal(r.status, 0)
  t.diagnostic('Setup took ' + (r.ms / 1000).toFixed(1) + ' s (' + h.WHERE + ')')
  complete(home)
  const e = h.entry(), where = h.windowsPath(home), size = Object.keys(all).reduce((sum, rel) => sum + fs.statSync(path.join(BUILD, 'program', rel)).size, 0) / 1024
  assert.ok(Math.abs(e.EstimatedSize - size) < 2)
  delete e.EstimatedSize
  assert.deepEqual(e, { DisplayName: APP, DisplayVersion: h.IDENTITY.version, Publisher: 'EightMax', DisplayIcon: where + '\\' + EXE, InstallLocation: where,
    UninstallString: '"' + where + '\\Uninstall.exe"', QuietUninstallString: '"' + where + '\\Uninstall.exe" /S', NoModify: 1, NoRepair: 1 })
  for (const file of [h.user().menu, h.user().desktop]) assert.deepEqual(h.shortcut(file), { target: where + '\\' + EXE, args: '', dir: where, about: 'Start ' + APP })
  assert.ok(!fs.existsSync(data), 'Setup writes nothing into the data folder')
})

test('the installed uninstaller holds nothing private', { skip: h.WIN && 'the same file is looked at on Linux' }, () => {
  const words = privacy.words({ source: h.SOURCE, folders: [h.WORK, BUILD, process.env.EMW_INPUTS || h.SOURCE] }), all = [...words.personal, ...words.tools, ...words.inPrograms]
  h.must('python3', ['-I', path.join(__dirname, 'unpack.py'), path.join(home, 'Uninstall.exe'), path.join(work, 'uninstaller')])
  const parts = [path.join(home, 'Uninstall.exe'), ...h.list(path.join(work, 'uninstaller')).map((n) => path.join(work, 'uninstaller', n))]
  assert.deepEqual(parts.flatMap((p) => privacy.find(fs.readFileSync(p), all)), [])
})

test('the installed launcher finds all its files', onlyReal, () => { assert.ok(learned.length >= 2); assert.equal(check(home).count, Object.keys(all).length - 2) })

test('installing again while the app runs: it is ended first, and saved data stays', onlyReal, async () => {
  const app = await startApp(home)
  fs.writeFileSync(path.join(data, 'settings.json'), '{"v":1,"showCards":false}')
  assert.equal(h.setup(SETUP).status, 0)
  assert.equal(await app.ended, 0, 'the app ended by itself')
  assert.ok(!await app.answers())
  complete(home, all)
  assert.equal(fs.readFileSync(path.join(data, 'settings.json'), 'utf8'), '{"v":1,"showCards":false}')
  assert.ok(fs.existsSync(path.join(data, 'logs/launcher.log')))
})

test('uninstalling leaves no program file and keeps settings, history and files of the user', () => {
  fs.mkdirSync(path.join(data, 'history'), { recursive: true })
  fs.writeFileSync(path.join(data, 'history/mine.jsonl'), '{}'); fs.writeFileSync(path.join(home, 'app/My notes.txt'), 'mine')
  const saved = h.sums(data)
  h.uninstall(home)
  assert.deepEqual(h.list(home), ['app/My notes.txt'])
  assert.deepEqual(h.sums(data), saved)
  assert.equal(h.entry(), null)
  assert.ok(!fs.existsSync(h.user().menu) && !fs.existsSync(h.user().desktop))
})

test('a folder with spaces, brackets, signs and foreign letters', async (t) => {
  const folder = h.linuxPath(UNUSUAL), parent = h.linuxPath('C:\\Meine Programme (neu) & [test] 100%')
  fs.rmSync(parent, { recursive: true, force: true })
  assert.equal(h.setup(SETUP, UNUSUAL).status, 0)
  complete(folder)
  assert.equal(h.entry().InstallLocation, UNUSUAL)
  // Wine reads the target back without the Japanese letters. The shortcut itself holds every part of the path in full.
  const link = fs.readFileSync(h.user().desktop)
  for (const part of [...UNUSUAL.split('\\').slice(1), EXE]) assert.ok(link.includes(Buffer.from(part + '\0', 'utf16le')), part)
  assert.equal(h.shortcut(h.user().desktop).dir, UNUSUAL)
  if (real) {
    check(folder)
    const app = await startApp(folder)
    assert.equal(h.wine([path.join(folder, EXE), '--quit']).status, 0)
    assert.equal(await app.ended, 0)
  } else t.diagnostic('The app itself was not started: this build has the stand-in')
  h.uninstall(folder)
  assert.ok(!fs.existsSync(folder) && !h.entry())
  assert.deepEqual(h.list(parent), [])
  fs.rmSync(parent, { recursive: true })
})
