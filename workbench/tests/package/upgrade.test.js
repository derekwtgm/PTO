// Setup and uninstaller in all the situations that are not the first installation. On Linux it runs under Wine.
// The program folder is a tiny one with a stand-in for the launcher; installer/setup.nsi is the real one.
'use strict'
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const h = require('./helpers.js'), { SIZES, STEP, sizeName } = require('./smalls.js'), native = require('../windows/native.js')
const { APP, EXE, WORK } = h, UNINSTALLER = 'Uninstall.exe'

const DONE = 0, STOPPED = 2, NOT_HERE = 3, STILL_OPEN = 4
const before = h.small('before'), now = h.small('now')
const home = h.user().program, at = (rel) => path.join(home, rel)
const write = (file, text) => { const folder = path.dirname(file); if (!fs.existsSync(folder)) fs.mkdirSync(folder, { recursive: true }); fs.writeFileSync(file, text) }      // Windows refuses to make C:\ even when it is there

/** The folder holds exactly the files of this version and the named others. */
function installed(version, others = [], folder = home) {
  const want = h.sums(version.program), have = h.sums(folder)
  assert.ok(have[UNINSTALLER], 'the uninstaller is there')
  delete have[UNINSTALLER]
  for (const rel of others) { assert.ok(rel in have, rel + ' must survive'); delete have[rel] }
  assert.deepEqual(have, want)
}
const running = () => !h.wine([path.join(WORK, 'standin.exe'), '--running']).status
async function startApp() {
  h.start([at(EXE)])
  for (let i = 0; i < 100 && !running(); i++) await new Promise((r) => setTimeout(r, 50))
  assert.ok(running(), 'the stand-in for the app runs')
}

test.beforeEach(() => h.clean())
test.after(() => h.clean())

test('an upgrade removes what the new version does not have and keeps everything of the user', () => {
  assert.equal(h.setup(before.setup).status, DONE)
  installed(before)
  const saved = { 'settings.json': '{"v":1}', 'history/2026.jsonl': '{}', 'logs/launcher.log': 'log' }
  for (const [rel, text] of Object.entries(saved)) write(path.join(h.user().data, rel), text)
  write(at('My notes.txt'), 'mine'); write(at('app/service/mine.txt'), 'mine too'); write(at('app/ui/index.html.12ab.emw-new'), 'half')
  fs.chmodSync(at('app/service/main.js'), 0o444)
  assert.equal(h.setup(now.setup).status, DONE)
  installed(now, ['My notes.txt', 'app/service/mine.txt'])
  assert.ok(!fs.existsSync(at('app/old')), 'the empty folder of the old version is gone')
  for (const [rel, text] of Object.entries(saved)) assert.equal(fs.readFileSync(path.join(h.user().data, rel), 'utf8'), text)
  assert.equal(h.entry().DisplayVersion, '0.37.0')
})

test('installing the same version again puts damaged and missing files back', () => {
  h.setup(now.setup)
  fs.writeFileSync(at('app/service/main.js'), 'damaged'); fs.rmSync(at('app/ui'), { recursive: true }); fs.rmSync(h.user().desktop)
  assert.equal(h.setup(now.setup).status, DONE)
  installed(now)
  assert.ok(fs.existsSync(h.user().desktop))
})

test('another build with the same version number is replaced completely', () => {
  const first = h.small('first')
  assert.equal(h.setup(first.setup).status, DONE)
  installed(first)
  write(path.join(h.user().data, 'settings.json'), '{"v":1}')
  assert.equal(h.setup(now.setup).status, DONE)
  installed(now)
  assert.equal(fs.readFileSync(path.join(h.user().data, 'settings.json'), 'utf8'), '{"v":1}')
})

test('going back to an older version works the same way', () => {
  h.setup(now.setup)
  assert.equal(h.setup(before.setup).status, DONE)
  installed(before)
  assert.equal(h.entry().DisplayVersion, '0.36.0')
})

test('Setup ends the running app first', async () => {
  h.setup(before.setup)
  await startApp()
  assert.equal(h.setup(now.setup).status, DONE)
  assert.ok(!running(), 'the app has ended')
  installed(now)
})

test('an app that does not end stops Setup and the uninstaller, and nothing changes', async () => {
  h.setup(before.setup)
  write(at('stuck.txt'), '')
  await startApp()
  const all = h.sums(home), entry = h.entry()
  for (const r of [h.setup(now.setup), h.uninstallInPlace(home)]) assert.equal(r.status, STILL_OPEN)
  assert.deepEqual(h.sums(home), all)
  assert.deepEqual(h.entry(), entry)
  assert.ok(fs.existsSync(h.user().desktop) && fs.existsSync(h.user().menu))
  fs.rmSync(at('stuck.txt'))
  assert.equal(h.setup(now.setup).status, DONE)
})

test('a file that another program uses stops Setup before anything changes', async () => {
  h.setup(before.setup)
  const all = h.sums(home)
  h.start([path.join(WORK, 'helper.exe'), 'hold', h.windowsPath(at('User Manual.pdf')), '9'])
  await new Promise((r) => setTimeout(r, 1000))
  assert.equal(h.setup(now.setup).status, STILL_OPEN)
  h.wine(['taskkill', '/f', '/im', 'helper.exe'])
  assert.deepEqual(h.sums(home), all)
})

test('a file that cannot be written ends Setup with an error code', () => {
  h.setup(before.setup)
  fs.rmSync(at('app/ui'), { recursive: true }); fs.writeFileSync(at('app/ui'), 'a file stands where a folder belongs')
  assert.equal(h.setup(now.setup).status, STOPPED)
  assert.equal(h.entry().DisplayVersion, '0.36.0', 'the entry in Windows does not claim the new version')
  fs.rmSync(at('app/ui'))
  assert.equal(h.setup(now.setup).status, DONE)
  installed(now)
})

test('another folder: the old copy goes away, and there is one entry in Windows', () => {
  const other = h.linuxPath('C:\\Games & Tools\\Work bench [2]')
  fs.rmSync(path.dirname(other), { recursive: true, force: true })
  h.setup(before.setup)
  write(at('My notes.txt'), 'mine')
  assert.equal(h.setup(now.setup, 'C:\\Games & Tools\\Work bench [2]\\').status, DONE)
  installed(now, [], other)
  assert.deepEqual(h.list(home), ['My notes.txt'], 'only the file of the user is left in the old folder')
  assert.equal(h.entry().InstallLocation, 'C:\\Games & Tools\\Work bench [2]')
  assert.equal(h.shortcut(h.user().desktop).target, 'C:\\Games & Tools\\Work bench [2]\\' + EXE)
  assert.equal(h.setup(before.setup).status, DONE, 'without /D= the next Setup finds this folder by itself')
  installed(before, [], other)
  h.uninstall(other)
  assert.ok(!fs.existsSync(other) && !h.entry() && !fs.existsSync(h.user().desktop) && !fs.existsSync(h.user().menu))
  fs.rmdirSync(path.dirname(other))
})

test('an old uninstaller does not touch the shortcuts and the entry of a newer copy elsewhere', () => {
  h.setup(before.setup)
  const old = path.join(h.folder('older copy'), APP)
  native.copy(home, old)
  h.uninstall(old)
  assert.ok(!fs.existsSync(old))
  installed(before)
  assert.ok(h.entry() && fs.existsSync(h.user().desktop) && fs.existsSync(h.user().menu))
})

test('a damaged list of the old version never deletes anything outside the program folder', () => {
  const row = (p) => 'a'.repeat(64) + ' 1 0 1 ' + p + '\n'
  const victims = [path.join(path.dirname(home), 'victim.txt'), h.linuxPath('C:\\victim.txt'), at('kept.txt')]
  const lists = { traps: row('../victim.txt') + row('app/../../victim.txt') + row('C:/victim.txt') + row('/victim.txt') + row('//victim.txt') + row('..') + row('.') + row('app/*') + row('*.txt') + row('kept.tx?') + row('app') + row(''),
    noise: '\u0001\u0002 x\n\n    \n' + 'b'.repeat(3000), 'end missing': row('kept.txt').slice(0, 40) }
  for (const [name, index] of Object.entries(lists)) {
    h.setup(before.setup)
    for (const v of victims) write(v, 'keep me')
    fs.writeFileSync(at('repair.dat'), 'EMWREP1\n' + index.length + '\n' + index)
    assert.equal(h.setup(now.setup).status, DONE, name)
    for (const v of victims) assert.ok(fs.existsSync(v), name + ': ' + v)
    installed(now, ['app/old/deeper/gone.js', 'app/service/gone.js', 'kept.txt'])
    h.clean()
  }
  for (const text of ['', 'EMWREP1', 'EMWREP1\n', 'EMWREP1\n999999999\n', 'EMWREP1\n-5\n', 'something else\n12\n']) {
    h.setup(before.setup)
    fs.writeFileSync(at('repair.dat'), text)
    assert.equal(h.setup(now.setup).status, DONE, JSON.stringify(text))
    installed(now, ['app/old/deeper/gone.js', 'app/service/gone.js'])
    h.clean()
  }
  for (const v of victims) fs.rmSync(v, { force: true })
})

test('a PC or folder that cannot take the program is refused before anything changes', (t) => {
  const refused = (r, folder, name) => { assert.equal(r.status, NOT_HERE, name); assert.ok(!fs.existsSync(folder), name + ': no folder is left'); assert.equal(h.entry(), null, name) }
  // Wine shows this one program an older Windows.
  const old = 'HKCU\\Software\\Wine\\AppDefaults\\' + path.basename(now.setup)
  if (h.WIN) t.diagnostic('NOT TESTED: Windows 8.1 (only Wine can pretend to be it)')
  else { h.wine(['reg', 'add', old, '/v', 'Version', '/d', 'win81', '/f']); try { refused(h.setup(now.setup), home, 'Windows 8.1') } finally { h.wine(['reg', 'delete', old, '/f']) } }
  refused(h.setup(now.setup, 'C:\\' + 'long '.repeat(40) + 'x'), h.linuxPath('C:\\' + 'long '.repeat(40) + 'x'), 'a long name')
  // A drive that is full or cannot be written, if this computer lets us make one.
  const drive = h.folder('small drive'), wanted = path.join(drive, APP)
  for (const [name, options] of [['a drive that cannot be written', 'size=50m,ro'], ['too little space', 'size=1m']]) {
    if (h.WIN || h.run('mount', ['-t', 'tmpfs', '-o', options, 'none', drive]).status !== 0) { t.diagnostic('NOT TESTED: ' + name + ' (this user may not mount a drive)'); continue }
    try { refused(h.setup(now.setup, h.windowsPath(wanted)), wanted, name) } finally { h.must('umount', [drive]) }
  }
})

// NSIS unpacks the whole program into a file in the temporary folder before it copies it. These Setups are tiny and only believe that they are big, so no drive is filled.
test('there must be room for the program and for the temporary copy that Setup makes', async (t) => {
  const free = (folder) => { const s = fs.statfsSync(folder); return Math.floor(s.bavail * s.bsize / 1048576) }, room = free(h.linuxPath('C:\\'))
  if (room < 3000 || room > 1.5e6) return t.diagnostic('NOT TESTED: free space. This needs a drive with 3,000 to 1,500,000 MB, and here are ' + room)
  /** A Setup of about this size. On Windows one of those that were made before: the largest that is not above `most`. */
  const sized = (name, version, mb, most) => { if (!h.WIN) return { mb: Math.round(mb), ...h.small(name, { version, mb }) }; const size = SIZES.findLast((s) => s <= most); assert.ok(size >= mb * 0.7, 'smalls.js has no Setup of about ' + mb + ' MB'); return { mb: size, ...h.small(sizeName(size, version)) } }, nothing = (folder) => { assert.ok(!fs.existsSync(folder)); assert.equal(h.entry(), null) }

  // Everything on one drive. The old version fits twice, the new one once and a half times: there is room for the program and for the copy, but not for both.
  const begin = room * 0.44, first = h.WIN ? SIZES.findLastIndex((s) => s <= begin) : 0, size = (steps) => (h.WIN ? SIZES[first + steps] : Math.round(begin * STEP ** steps)), of = (name, version, steps) => sized(name, version, size(steps), size(steps))
  const fits = of('fits', '0.36.0', 0), large = of('large', '0.37.0', 2), huge = of('huge', '0.37.0', 3); assert.ok(2 * fits.mb < room && 2 * large.mb > room, [room, fits.mb, large.mb].join())
  assert.equal(h.setup(large.setup).status, NOT_HERE); nothing(home)
  assert.equal(h.setup(fits.setup).status, DONE); installed(fits)
  // An update replaces the files one by one. It needs room for its copy, and for what it has more than the old version.
  assert.equal(h.setup(huge.setup).status, NOT_HERE); installed(fits)
  assert.equal(h.setup(large.setup).status, DONE); installed(large); h.clean()

  // Two drives, and only the one with the temporary folder is too small. On Linux the second drive is the memory drive of this computer.
  const [D, base] = h.WIN ? ['D:', 'D:\\'] : ['T:', '/dev/shm/'], memory = fs.existsSync(base) ? fs.mkdtempSync(base + 'setup-') : null, letter = h.WIN ? null : path.join(h.PREFIX, 'dosdevices/t:')
  try {
    const other = memory ? free(memory) : room
    if (Math.abs(other - room) < room * 0.2) return t.diagnostic('NOT TESTED: the temporary folder on another drive. This needs ' + base + ' with another amount of free space than ' + room + ' MB')
    if (letter) fs.symlinkSync(memory, letter)
    const [temp, folder] = other < room ? [D, home] : ['C:', path.join(memory, APP)], one = sized('one', '0.37.0', (other + room) / 2, Math.max(other, room) * 0.9), command = path.join(WORK, 'two drives.txt'), title = APP + ' Setup'
    if (one.mb < Math.min(other, room) * 1.05) return t.diagnostic('NOT TESTED: the temporary folder on another drive. No Setup of smalls.js lies between ' + room + ' and ' + other + ' MB')
    const line = (silent) => 'cmd /c set TEMP=' + temp + '\\& set TMP=' + temp + '\\& "' + h.windowsPath(one.setup) + '"' + silent + (folder === home ? '' : ' /D=' + (h.WIN ? folder : 'T:\\' + APP))
    assert.equal(h.line(line(' /S')).status, NOT_HERE); nothing(folder)
    fs.writeFileSync(command, line('')); const s = h.start([path.join(WORK, 'helper.exe'), 'run', h.windowsPath(command)])
    assert.equal(h.helper('read', title, 'Install ' + APP, '20').status, 0); assert.equal(h.helper('press', title, 'Install').status, 0); const r = h.helper('read', title, 'There is not enough free space', '20')
    assert.match(r.stdout, new RegExp('There is not enough free space on drive ' + temp + '\\.\\s+Setup needs ' + (one.mb + 20) + ' MB there while it works, and only \\d+ MB are free\\.\\s+Delete some files.*Nothing has been changed\\.')); assert.doesNotMatch(r.stdout, /Remove folder/)
    assert.equal(h.helper('press', title, 'OK').status, 0); assert.equal(await s.ended, NOT_HERE); nothing(folder)
  } finally { if (letter) fs.rmSync(letter, { force: true }); if (memory) fs.rmSync(memory, { recursive: true, force: true }) }
})

test('a folder that cannot exist is ignored, and the program goes into the normal one', () => {
  write(h.linuxPath('C:\\a file'), 'not a folder')
  assert.equal(h.setup(now.setup, 'C:\\a file\\below').status, DONE)
  installed(now)
  assert.equal(fs.readFileSync(h.linuxPath('C:\\a file'), 'utf8'), 'not a folder')
  fs.rmSync(h.linuxPath('C:\\a file'))
})

test('two Setups do not work at the same time', () => {
  h.start([now.setup])                              // waits at its first page
  assert.equal(h.helper('read', APP + ' Setup', 'Install ' + APP, '20').status, 0)
  assert.equal(h.setup(before.setup).status, NOT_HERE)
  assert.ok(!fs.existsSync(home) && !h.entry())
})

test('the uninstaller ends the app, removes only its own files and keeps settings and history', async () => {
  h.setup(now.setup)
  write(path.join(h.user().data, 'settings.json'), '{}'); write(path.join(h.user().data, 'history/1.jsonl'), '{}')
  write(at('app/ui/index.html.12ab.emw-new'), 'half')
  await startApp()
  h.uninstall(home)
  assert.ok(!running())
  assert.ok(!fs.existsSync(home) && !h.entry() && !fs.existsSync(h.user().menu) && !fs.existsSync(h.user().desktop))
  assert.deepEqual(h.list(h.user().data), ['history/1.jsonl', 'settings.json'])
  h.setup(now.setup)
  write(at('My notes.txt'), 'mine'); write(at('app/solver/mine.dat'), 'mine')
  fs.rmSync(at('app/ui/index.html'))
  h.uninstall(home)
  assert.deepEqual(h.list(home), ['My notes.txt', 'app/solver/mine.dat'])
  assert.ok(!fs.existsSync(at('app/ui')))
})
