// The windows of Setup and of the uninstaller, used like a person does, with pictures in <work>/pictures.
// On Linux it runs under Wine: those pictures show the texts and the layout, not the look of Windows itself.
'use strict'
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const h = require('./helpers.js')
const { APP, EXE, WORK } = h, SETUP = APP + ' Setup', REMOVE = 'Remove ' + APP
const DONE = 0, CANCELLED = 1, STOPPED = 2, NOT_HERE = 3, STILL_OPEN = 4

const pictures = h.folder('pictures')
const before = h.small('old'), now = h.small('new')
const home = h.user().program, data = h.user().data, at = (rel) => path.join(home, rel)
const write = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text) }
const pause = (ms) => new Promise((r) => setTimeout(r, ms))

/** Waits until the window shows this text. Returns its controls and saves a picture. */
function see(title, text, picture, seconds = 20) {
  const r = h.helper('read', title, text, String(seconds))
  assert.equal(r.status, 0, 'The window "' + title + '" should show "' + text + '", but shows:\n' + r.stdout)
  const all = r.stdout.trim().split('\n').map((l) => { const [kind, id, on, ticked, fits, ...rest] = l.trim().split('|'); return { kind, id: Number(id), on: on === 'on', ticked: ticked === 'ticked', cut: fits === 'CUT', text: rest.join('|') } })
  if (picture) h.picture(path.join(pictures, picture + '.png'))
  // The line with the version is drawn twice by NSIS, and a message box makes its own room.
  for (const c of all) assert.ok(!c.cut || [1028, 1256, 65535].includes(c.id), 'This text does not fit into its place: ' + c.text)
  return all
}
const press = (title, button) => { const r = h.helper('press', title, button); assert.equal(r.status, 0, button + ': ' + r.stderr) }
const running = () => !h.wine([path.join(WORK, 'standin.exe'), '--running']).status
async function startApp() {
  h.start([at(EXE)])
  for (let i = 0; i < 100 && !running(); i++) await pause(50)
}
const startUninstaller = () => h.start([at('Uninstall.exe'), '_?=' + h.windowsPath(home)])

test.beforeEach(() => h.clean())
test.after(() => h.clean())

test('the first installation needs two clicks and starts the app', async () => {
  const s = h.start([now.setup])
  see(SETUP, 'There is nothing else to choose', 'install-1')
  press(SETUP, 'Install')
  const last = see(SETUP, APP + ' is ready', 'install-2')
  assert.ok(last.some((c) => c.text === '&Start ' + APP + ' now' && c.ticked))
  assert.ok(last.some((c) => c.text.startsWith('You find it on your desktop and in the Start menu')))
  assert.ok(!running())
  press(SETUP, 'Finish')
  assert.equal(await s.ended, DONE)
  for (let i = 0; i < 100 && !running(); i++) await pause(50)
  assert.ok(running(), 'the app was started')
})

test('Setup started twice: the second one shows the window of the first and ends', async () => {
  const first = h.start([now.setup])
  see(SETUP, 'Install ' + APP)
  assert.equal(h.helper('front', SETUP, '0').status, 0, 'another window is in front now')
  assert.equal(await h.start([now.setup]).ended, NOT_HERE)
  assert.equal(h.helper('front', SETUP, '1').status, 0, 'the first window came back to the front')
  press(SETUP, 'Cancel')
  assert.equal(await first.ended, CANCELLED)
})

test('the first page says what will happen to an installed copy', async () => {
  for (const [version, text, picture] of [['0.36.0', 'Version 0.36.0 is on this PC. Click Install to replace it with version 0.37.0', 'upgrade'], ['0.37.0', 'Version 0.37.0 is already on this PC', 'same'], ['0.38.1', 'This PC already has a newer version (0.38.1)', 'newer']]) {
    h.wine(['reg', 'add', h.KEY, '/v', 'DisplayVersion', '/d', version, '/f'])
    const s = h.start([now.setup])
    assert.ok(see(SETUP, text, picture).some((c) => c.text.includes('Your settings and your history are kept')))
    press(SETUP, 'Cancel')
    assert.equal(await s.ended, CANCELLED)
    assert.ok(!fs.existsSync(home))
  }
})

test('without the tick the app is not started', async () => {
  const s = h.start([now.setup])
  see(SETUP, 'Install ' + APP); press(SETUP, 'Install'); see(SETUP, 'is ready')
  assert.equal(h.helper('tick', SETUP, '&Start', '0').status, 0)
  press(SETUP, 'Finish')
  assert.equal(await s.ended, DONE)
  await pause(1500)
  assert.ok(!running())
})

test('the app does not close: Setup says so, tries again, and gives up when told', async () => {
  h.setup(before.setup)
  write(at('stuck.txt'), '')
  await startApp()
  const s = h.start([now.setup])
  see(SETUP, 'Install ' + APP); press(SETUP, 'Install')
  see(SETUP, 'is still open and did not close by itself', 'still-open')
  press(SETUP, 'Retry')
  see(SETUP, 'is still open and did not close by itself')
  fs.rmSync(at('stuck.txt'))
  press(SETUP, 'Retry')
  see(SETUP, 'is ready')
  press(SETUP, 'Finish')
  assert.equal(await s.ended, DONE)
})

test('a file is in use: the message names it, and Cancel changes nothing', async () => {
  h.setup(before.setup)
  const all = h.sums(home), holder = h.start([path.join(WORK, 'helper.exe'), 'hold', h.windowsPath(at('User Manual.pdf')), '60'])
  await pause(700)
  const s = h.start([now.setup])
  see(SETUP, 'Install ' + APP); press(SETUP, 'Install')
  see(SETUP, h.windowsPath(at('User Manual.pdf')), 'file-in-use')
  press(SETUP, 'Cancel')
  assert.equal(await s.ended, STILL_OPEN)
  h.wine(['taskkill', '/f', '/im', 'helper.exe'])
  await holder.ended
  assert.deepEqual(h.sums(home), all)
})

test('a file cannot be written: Setup says what to do and does not claim success', async () => {
  h.setup(before.setup)
  fs.rmSync(at('app/ui'), { recursive: true }); fs.writeFileSync(at('app/ui'), 'a file stands where a folder belongs')
  const s = h.start([now.setup])
  see(SETUP, 'Install ' + APP); press(SETUP, 'Install')
  see(SETUP, 'This file could not be written', 'cannot-write')
  press(SETUP, 'Cancel')
  see(SETUP, 'Run Setup again to finish', 'stopped')
  press(SETUP, 'Cancel')
  assert.equal(await s.ended, STOPPED)
})

test('the uninstaller keeps or deletes the saved data, as the person chooses', async () => {
  const own = ['browser/edge/Local State', 'history/a.jsonl', 'library/calculations.jsonl', 'library/hands.damaged.jsonl', 'library/hands.jsonl', 'library/hands.jsonl.new', 'library/ranges.jsonl', 'library/training.jsonl', 'logs/launcher.log', 'reports/r.json',
    'saves/a.json', 'saves/a.json.new', 'settings.json', 'settings.json.new', 'settings.damaged.json', 'settings.newer-2026-12-26.json', 'settings.not-opened-2026-12-26-2.json', 'write-test.tmp']
  for (const [remove, foreign] of [[false, ['my file.txt']], [true, ['my file.txt', 'settings.txt']], [true, []]]) {
    h.setup(now.setup)
    for (const rel of own) write(path.join(data, rel), 'saved')
    for (const rel of foreign) write(path.join(data, rel), 'mine')
    write(path.join(WORK, 'linked/kept.txt'), 'mine')
    const s = startUninstaller()
    const box = see(REMOVE, 'Click Uninstall to remove the program', 'remove-1').find((c) => c.text.startsWith('&Also delete my settings'))
    assert.ok(box && !box.ticked, 'nothing is deleted unless the person says so'); for (const what of ['saved games', 'study library', 'history', 'reports', 'logs']) assert.ok(box.text.includes(what), 'the box names what goes: ' + what)
    if (remove) assert.equal(h.helper('tick', REMOVE, '&Also delete', '1').status, 0)
    press(REMOVE, 'Uninstall')
    see(REMOVE, 'was removed', !remove ? 'remove-2' : foreign.length ? 'remove-8' : 'remove-3')
    const last = see(REMOVE, remove && !foreign.length ? 'Thank you for trying it' : h.windowsPath(data))
    assert.equal(last.some((c) => c.text.includes('it also contains files that the program does not know')), remove && foreign.length > 0, 'the last page says why the folder is still there')
    press(REMOVE, 'Close')
    assert.equal(await s.ended, DONE)
    assert.deepEqual(fs.existsSync(data) ? h.list(data) : 'nothing', !remove ? [...own, ...foreign].sort() : foreign.length ? foreign : 'nothing')
    assert.equal(h.entry(), null)
    for (const folder of [home, data]) fs.rmSync(folder, { recursive: true, force: true })
  }
})

test('what another program holds stays there, and the last page names each folder and says what to do', async () => {
  h.setup(now.setup); for (const rel of ['library/hands.jsonl', 'library/ranges.jsonl', 'saves/a.json']) write(path.join(data, rel), 'saved')
  const hold = (file, ...more) => h.start([path.join(WORK, 'helper.exe'), 'hold', h.windowsPath(file), '90', ...more]), holders = [hold(path.join(data, 'library/hands.jsonl')), hold(at('User Manual.pdf'), 'write')]
  await pause(1000)
  const s = startUninstaller(); see(REMOVE, 'Click Uninstall to remove the program'); assert.equal(h.helper('tick', REMOVE, '&Also delete', '1').status, 0); press(REMOVE, 'Uninstall')
  const last = see(REMOVE, 'Some of your saved data is still in use', 'remove-9', 60).map((c) => c.text).join(' ')
  for (const part of [h.windowsPath(data), 'Some files of the program are still in use', h.windowsPath(home)]) assert.ok(last.includes(part), part)
  assert.deepEqual([h.list(data), fs.existsSync(at('User Manual.pdf'))], [['library/hands.jsonl'], true])
  press(REMOVE, 'Close'); assert.equal(await s.ended, DONE)
  h.wine(['taskkill', '/f', '/im', 'helper.exe']); await Promise.all(holders.map((x) => x.ended))
})

test('the uninstaller does not ask about data that is not there, and says which folder it left', async () => {
  h.setup(now.setup)
  write(at('My notes.txt'), 'mine')
  const s = startUninstaller()
  assert.ok(!see(REMOVE, 'Click Uninstall to remove the program', 'remove-4').some((c) => c.text.includes('Also delete')))
  press(REMOVE, 'Uninstall')
  see(REMOVE, 'This folder was not deleted, because it contains files that do not belong to the program', 'remove-5')
  press(REMOVE, 'Close')
  assert.equal(await s.ended, DONE)
  assert.ok(fs.existsSync(at('My notes.txt')))
})

test('the path of a folder is shown completely, also when it has no space where the line could end', async () => {
  const far = path.join(WORK, 'a-folder-with-a-very-long-name-and-without-any-space-where-a-line-could-end', APP)
  h.setup(now.setup, h.windowsPath(far)); write(path.join(far, 'My notes.txt'), 'mine')
  const s = h.start([path.join(far, 'Uninstall.exe'), '_?=' + h.windowsPath(far)])
  see(REMOVE, 'Click Uninstall to remove the program', 'remove-6'); press(REMOVE, 'Uninstall')
  see(REMOVE, h.windowsPath(far), 'remove-7'); press(REMOVE, 'Close')
  assert.equal(await s.ended, DONE)
  assert.deepEqual(h.list(far).filter((f) => f !== 'Uninstall.exe'), ['My notes.txt'])
  fs.rmSync(path.dirname(far), { recursive: true, force: true })
})

test('a PC that cannot take the program gets a sentence, not a code', { skip: h.WIN && 'only Wine can pretend to be Windows 8.1' }, async () => {
  const old = 'HKCU\\Software\\Wine\\AppDefaults\\' + path.basename(now.setup)
  h.wine(['reg', 'add', old, '/v', 'Version', '/d', 'win81', '/f'])
  try {
    const s = h.start([now.setup])
    see(SETUP, 'needs Windows 10 or Windows 11', 'old-windows')
    press(SETUP, 'OK')
    assert.equal(await s.ended, NOT_HERE)
  } finally { h.wine(['reg', 'delete', old, '/f']) }
})

test('every page fits at 150 and 200 percent', { skip: h.WIN && 'Windows takes over another size of the letters only after signing out' }, async () => {
  const scale = (dpi) => h.wine(['reg', 'add', 'HKCU\\Control Panel\\Desktop', '/v', 'LogPixels', '/t', 'REG_DWORD', '/d', String(dpi), '/f'])
  try {
    for (const dpi of [144, 192]) {
      scale(dpi)
      let s = h.start([now.setup])
      see(SETUP, 'Install ' + APP, 'scale-' + dpi + '-1'); press(SETUP, 'Install')
      see(SETUP, 'is ready', 'scale-' + dpi + '-2')
      h.helper('tick', SETUP, '&Start', '0'); press(SETUP, 'Finish')
      await s.ended
      write(path.join(data, 'settings.json'), '{}')
      s = startUninstaller()
      see(REMOVE, 'Click Uninstall', 'scale-' + dpi + '-3'); press(REMOVE, 'Uninstall')
      see(REMOVE, 'was removed', 'scale-' + dpi + '-4'); press(REMOVE, 'Close')
      await s.ended
      h.clean()
    }
  } finally { scale(96) }
})
