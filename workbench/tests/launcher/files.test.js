// Checking and repairing without a window: --check, --repair, --out (SPEC.md sections 2, 3 and 7).
'use strict'
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib')
const { execFileSync } = require('node:child_process')
const { IN_WINE } = require('../windows/native.js'), { EXE, WIN, template, win, wine, sha256, read, probeStart } = require('./bench.js')
const { parse } = require('../../tools/pack.js')
const { list } = require('../../tools/tree.js')

const covered = (folder) => list(folder).filter((f) => f !== EXE && f !== 'repair.dat')
const COUNT = 13
const as = (folder, file) => sha256(fs.readFileSync(path.join(folder, file)))
/** Everything is as delivered, and nothing else lies around. */
const complete = (folder, extra = []) => {
  assert.deepEqual(covered(folder), [...covered(template), ...extra].sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b))))
  for (const f of covered(template)) assert.equal(as(folder, f), as(template, f), f)
}
const problems = (r) => r.result.problems.map((p) => [p.path, p.problem])
/** What every result must look like for the service and the dashboard. */
const wellFormed = (r) => {
  assert.deepEqual(Object.keys(r.result), ['state', 'ok', 'count', 'at', 'restored', 'problems', 'antivirus', 'text'])
  assert.equal(r.result.state, 'done'); assert.equal(r.result.count, COUNT); assert.equal(r.result.ok, r.result.problems.length === 0); assert.ok(Math.abs(Date.now() - r.result.at) < 60000)
  for (const p of r.result.problems) { assert.deepEqual(Object.keys(p), ['path', 'problem', 'text']); assert.match(p.text, /^[A-Z].*[.)]$/) }
  assert.match(r.result.text, /^[A-Z0-9].*\.$/)
}

/** repair.dat taken apart, so that single parts can be damaged. */
function parts(folder) {
  const data = fs.readFileSync(path.join(folder, 'repair.dat')), first = data.indexOf('\n') + 1, second = data.indexOf('\n', first) + 1, size = Number(data.toString('latin1', first, second)), rows = data.toString('utf8', second, second + size).trim().split('\n').map((l) => { const [sum, plain, offset, packed, ...name] = l.split(' '); return { sum, plain: Number(plain), offset: Number(offset), packed: Number(packed), path: name.join(' ') } })
  return { data, rows, blobs: second + size }
}
function repairFile(rows, blobs) {
  const index = Buffer.from(rows.map((r) => [r.sum, r.plain, r.offset, r.packed, r.path].join(' ') + '\n').join(''))
  return Buffer.concat([Buffer.from('EMWREP1\n' + index.length + '\n'), index, blobs])
}

module.exports = [
  ['a complete folder', async (t) => {
    const folder = await t.folder(), r = await t.headless(folder, ['--check'])
    assert.equal(r.code, 0); wellFormed(r)
    assert.equal(r.result.text, 'All 13 program files are complete.')
    assert.ok(!fs.existsSync(t.data), 'a check leaves no trace')
    const again = await t.headless(folder, ['--repair'])
    assert.equal(again.code, 0); assert.deepEqual(again.result.restored, [])
    complete(folder)
    return 'check in ' + r.ms + ' ms'
  }],

  ['missing, changed, cut off and extra files', async (t) => {
    const folder = await t.folder(), at = (f) => path.join(folder, f)
    fs.rmSync(at('app/service/main.js'))
    const page = fs.readFileSync(at('app/ui/app.js')); page[100] ^= 1; t.replace(at('app/ui/app.js'), page)
    const solver = fs.readFileSync(at('app/solver/mwcli.exe')); t.replace(at('app/solver/mwcli.exe'), solver.subarray(0, solver.length >> 1))
    t.replace(at('app/ui/index.html'), '')
    fs.writeFileSync(at('app/ui/notes of mine.txt'), 'extra'); fs.writeFileSync(at('my list.txt'), 'extra')
    const before = Object.fromEntries(list(folder).map((f) => [f, as(folder, f)]))
    const check = await t.headless(folder, ['--check'])
    assert.equal(check.code, 1); wellFormed(check)
    assert.deepEqual(problems(check), [['app/service/main.js', 'missing'], ['app/solver/mwcli.exe', 'changed'], ['app/ui/app.js', 'changed'], ['app/ui/index.html', 'changed']])
    assert.equal(check.result.antivirus, false); assert.match(check.result.problems[1].text, /poker solver \(mwcli\.exe\)/)
    assert.deepEqual(Object.fromEntries(list(folder).map((f) => [f, as(folder, f)])), before, '--check changes nothing')
    const repair = await t.headless(folder, ['--repair'])
    assert.equal(repair.code, 0); wellFormed(repair)
    assert.deepEqual(repair.result.restored, ['app/service/main.js', 'app/solver/mwcli.exe', 'app/ui/app.js', 'app/ui/index.html'])
    assert.equal(repair.result.text, '4 files were restored. All 13 program files are complete now.')
    complete(folder, ['app/ui/notes of mine.txt', 'my list.txt'])
    assert.equal((await t.headless(folder, ['--check'])).code, 0)
  }],

  ['the first start: what the solver has learned is only in repair.dat, and nothing is called repaired', async (t) => {
    const folder = await t.folder(), at = (f) => path.join(folder, f), LEARNED = 'app/solver/live540.dat'; fs.rmSync(at(LEARNED))
    const check = await t.headless(folder, ['--check'])
    assert.equal(check.code, 1); wellFormed(check); assert.deepEqual(problems(check), [[LEARNED, 'missing']]); assert.equal(check.result.problems[0].text, 'The learned strategy (live540.dat) is missing.')
    const first = await t.headless(folder, ['--repair'])
    assert.equal(first.code, 0); wellFormed(first); assert.deepEqual(first.result.restored, []); assert.equal(first.result.text, 'All 13 program files are complete.'); complete(folder)
    // Together with another file, or when it was changed, it is a repair like any other.
    fs.rmSync(at(LEARNED)); fs.rmSync(at('app/ui/app.js')); const both = await t.headless(folder, ['--repair']); assert.deepEqual(both.result.restored, [LEARNED, 'app/ui/app.js']); complete(folder)
    t.replace(at(LEARNED), 'changed'); const changed = await t.headless(folder, ['--repair']); assert.deepEqual(changed.result.restored, [LEARNED]); complete(folder)
    // Without repair.dat it is a missing file.
    fs.rmSync(at(LEARNED)); fs.rmSync(at('repair.dat')); const none = await t.headless(folder, ['--repair']); assert.equal(none.code, 1); assert.match(none.result.text, /^1 of 13 program files is missing or changed, and the repair file \(repair\.dat\) is not there\./)
    assert.equal(none.result.problems[0].text, 'The learned strategy (live540.dat) could not be restored: the repair file (repair.dat) is not in the program folder.')
    return 'unpacked in ' + first.ms + ' ms'
  }],

  ['the app folder is missing completely', async (t) => {
    const folder = await t.folder(); fs.rmSync(path.join(folder, 'app'), { recursive: true }); fs.rmSync(path.join(folder, 'User Manual.pdf'))
    const check = await t.headless(folder, ['--check'])
    assert.equal(check.code, 1); assert.equal(check.result.problems.length, 12)
    const r = await t.headless(folder, ['--repair'])
    assert.equal(r.code, 0, r.result.text); assert.equal(r.result.restored.length, 12); complete(folder)
    return 'restored in ' + r.ms + ' ms'
  }],

  ['a write-protected file, half-written leftovers and download marks', async (t) => {
    const folder = await t.folder(), at = (f) => path.join(folder, f)
    t.replace(at('app/ui/app.js'), 'wrong'); fs.chmodSync(at('app/ui/app.js'), 0o444)
    fs.writeFileSync(at('app/ui/app.js.0123abcd.emw-new'), 'half')
    // In Wine the extra stream of a file is a second file with this name. In Windows it belongs to the file, so also to all its hard links: here only to files of this folder.
    const marked = ['app/service/main.js', 'repair.dat', EXE, 'app/solver/mwcli.exe'], marks = marked.map((f) => f + ':Zone.Identifier'), there = (m) => read(at(m)).includes('ZoneId=3')
    for (const f of marked) t.replace(at(f), fs.readFileSync(at(f)))
    for (const m of marks) fs.writeFileSync(at(m), '[ZoneTransfer]\nZoneId=3\n')
    await t.headless(folder, ['--check'])
    assert.ok(marks.every(there), '--check only looks')
    const r = await t.headless(folder, ['--repair'])
    assert.equal(r.code, 0, r.result.text); complete(folder)
    assert.ok(!marks.some(there), 'the marks are gone')
  }],

  ['repair.dat is missing, empty, cut off or not ours', async (t) => {
    const folder = await t.folder(), file = path.join(folder, 'repair.dat'), whole = fs.readFileSync(file), main = path.join(folder, 'app/service/main.js')
    fs.rmSync(main)
    const cases = [[null, /repair file \(repair\.dat\) is not there/], [Buffer.alloc(0), /damaged/], [Buffer.from('EMWREP1\n'), /damaged/], [Buffer.from('EMWREP1\n99999999999999999999\n'), /damaged/], [Buffer.from('EMWREP1\n-5\nabc'), /damaged/], [Buffer.from('EMWREP2' + whole.toString('latin1', 7, 3000), 'latin1'), /damaged/], [Buffer.alloc(5000, 65), /damaged/], [whole.subarray(0, 700), /damaged/]]
    for (const [data, text] of cases) {
      if (data) t.replace(file, data); else fs.rmSync(file)
      const r = await t.headless(folder, ['--repair'])
      assert.equal(r.code, 1); wellFormed(r); assert.match(r.result.text, text); assert.match(r.result.text, /Install EightMax Workbench again/)
      assert.deepEqual(problems(r), [['app/service/main.js', 'repair-failed']]); assert.ok(!fs.existsSync(main))
      assert.deepEqual(fs.readdirSync(path.dirname(main)), [], 'nothing half-written stays')
    }
  }],

  ['a damaged repair.dat never installs a wrong file', async (t) => {
    const folder = await t.folder(), at = (f) => path.join(folder, f), { data, rows, blobs } = parts(folder), row = (p) => rows.find((r) => r.path === p), body = data.subarray(blobs)
    const bad = ['app/service/main.js', 'app/ui/app.js', 'app/build.json', 'app/ui/index.html']
    const spoil = () => { for (const f of bad) fs.rmSync(at(f), { force: true }) }
    const extra = [zlib.deflateSync(Buffer.alloc(300e6)), zlib.deflateSync('<title>something else</title>\n')], first = body.length, second = first + extra[0].length
    const cases = {
      'a changed byte in one part': () => { const d = Buffer.from(data); d[blobs + row('app/service/main.js').offset + 40] ^= 0x10; return [d, ['app/service/main.js']] },
      'two entries exchanged': () => { const a = row('app/service/main.js'), b = row('app/ui/app.js'); return [repairFile(rows.map((r) => r === a ? { ...a, offset: b.offset, packed: b.packed } : r === b ? { ...b, offset: a.offset, packed: a.packed } : r), body), ['app/service/main.js', 'app/ui/app.js']] },
      'other content with a fitting index': () => [repairFile(rows.map((r) => r.path === 'app/ui/index.html' ? { ...r, sum: sha256('x'), offset: second, packed: extra[1].length } : r), Buffer.concat([body, ...extra])), ['app/ui/index.html']],
      'a part that never ends': () => [repairFile(rows.map((r) => r.path === 'app/ui/app.js' ? { ...r, offset: first, packed: extra[0].length } : r), Buffer.concat([body, ...extra])), ['app/ui/app.js']],
      'positions outside the file': () => [repairFile(rows.map((r) => r.path === 'app/ui/app.js' ? { ...r, offset: 999999999999 } : r.path === 'app/build.json' ? { ...r, packed: 99999999999999 } : r), body), ['app/build.json', 'app/ui/app.js']],
      'a broken line in the index': () => [repairFile(rows.map((r) => r.path === 'app/ui/app.js' ? { ...r, plain: 'x' } : r), body), ['app/ui/app.js']],
      'the end cut off': () => [data.subarray(0, blobs + row('app/ui/app.js').offset + 20), ['app/ui/app.js', 'app/ui/index.html']],
    }
    for (const [name, make] of Object.entries(cases)) {
      const [file, lost] = make(); spoil(); t.replace(at('repair.dat'), file)
      const r = await t.headless(folder, ['--repair'])
      assert.equal(r.code, 1, name); assert.deepEqual(problems(r), lost.map((p) => [p, 'repair-failed']), name); assert.match(r.result.text, /damaged/)
      for (const f of bad) if (lost.includes(f)) assert.ok(!fs.existsSync(at(f)), name + ': ' + f); else assert.equal(as(folder, f), as(template, f), name + ': ' + f)
      assert.ok(!list(folder).some((f) => f.endsWith('.emw-new')), name)
    }
    return Object.keys(cases).length + ' kinds of damage'
  }],

  ['a read-only program folder', async (t) => {
    if (IN_WINE) return { skipped: 'Wine knows no rights for folders' }
    const folder = await t.folder(); fs.rmSync(path.join(folder, 'app/ui/app.js'))
    if (WIN) {                                                                // as in "C:\Program Files": everybody may read, nobody may write
      const rights = (...what) => execFileSync('icacls', [folder, ...what], { stdio: 'pipe' }); t.after.push(() => rights('/remove:d', '*S-1-1-0'))
      rights('/deny', '*S-1-1-0:(OI)(CI)(WD,AD,WEA,WA,DC)')
    } else {
      execFileSync('mount', ['--bind', folder, folder]); t.after.push(() => execFileSync('umount', [folder]))
      execFileSync('mount', ['-o', 'remount,ro,bind', folder])
    }
    if (WIN) assert.throws(() => execFileSync('cmd.exe', ['/d', '/c', 'type nul > "' + path.join(folder, 'x') + '"'], { stdio: 'pipe', windowsVerbatimArguments: true }), 'the folder cannot be written')      // not with Node: as an administrator it has a right to go around these rules, and uses it
    else assert.throws(() => fs.writeFileSync(path.join(folder, 'x'), ''), /EROFS/)
    assert.equal((await t.headless(folder, ['--check'])).code, 1)
    const r = await t.headless(folder, ['--repair'])
    assert.equal(r.code, 1); wellFormed(r); assert.deepEqual(problems(r), [['app/ui/app.js', 'repair-failed']])
    assert.match(r.result.text, /does not allow changes in the program folder\. Move the whole folder to a place of your own/); assert.equal(r.result.antivirus, false)
  }],

  ['no space left on the drive', async (t) => {
    if (WIN) return { skipped: 'needs a drive of 8 KB, which only Linux makes' }
    const folder = await t.folder(), ui = path.join(folder, 'app/ui'); fs.rmSync(ui, { recursive: true }); fs.mkdirSync(ui)
    execFileSync('mount', ['-t', 'tmpfs', '-o', 'size=8k', 'none', ui]); t.after.push(() => execFileSync('umount', [ui]))
    fs.writeFileSync(path.join(ui, 'other.bin'), Buffer.alloc(4096))
    const r = await t.headless(folder, ['--repair'])
    assert.equal(r.code, 1); wellFormed(r); assert.ok(problems(r).some(([p, what]) => p === 'app/ui/app.js' && what === 'repair-failed') || problems(r).some(([p]) => p === 'app/ui/index.html'), JSON.stringify(problems(r)))
    assert.match(r.result.text, /not enough free space/); assert.deepEqual(fs.readdirSync(ui).filter((f) => f.endsWith('.emw-new')), [])
  }],

  ['a file that another program holds', async (t) => {
    const folder = await t.folder(), file = path.join(folder, 'app/ui/app.js'); t.replace(file, 'wrong')
    const long = await probeStart('hold', win(file), 9000)
    assert.equal(long.first, '1')
    const r = await t.headless(folder, ['--repair'])
    assert.equal(r.code, 1); wellFormed(r); assert.deepEqual(problems(r), [['app/ui/app.js', 'repair-failed']]); assert.match(r.result.text, /another program is using it\. Restart the PC/)
    long.child.kill('SIGKILL'); await long.ended
    const short = await probeStart('hold', win(file), 700)
    const again = await t.headless(folder, ['--repair'])
    assert.equal(again.code, 0, again.result.text); complete(folder); await short.ended
  }],

  ['a virus scanner takes the restored solver away again', async (t) => {
    const folder = await t.folder(), solver = path.join(folder, 'app/solver/mwcli.exe'); fs.rmSync(solver); fs.rmSync(path.join(folder, 'app/ui/app.js'))
    const scanner = await probeStart('eat', win(solver), 5000)
    const r = await t.headless(folder, ['--repair'])
    assert.equal(r.code, 1); wellFormed(r); assert.equal(r.result.antivirus, true)
    assert.deepEqual(problems(r), [['app/solver/mwcli.exe', 'removed-again']]); assert.deepEqual(r.result.restored, ['app/ui/app.js'])
    assert.equal(r.result.text, 'Windows Security probably removed the poker solver (mwcli.exe). This is most likely a false alarm.')
    const [, eaten] = await scanner.ended
    assert.equal(eaten, '1', 'restored once and not again and again')
    const later = await t.headless(folder, ['--repair'])                       // the user has allowed the file
    assert.equal(later.code, 0); complete(folder)
  }],

  ['odd folder names, a long path and another current directory', async (t) => {
    const names = ['a & b', '100% %TEMP% %PATH%', 'wow! !x!', 'caret ^ x', "it's here", '[1] (2) {3}', 'Prüfung é 日本語 Ω', "all; of, it = + @ # $ ~ ` & % ! ^ ' ( ) [ ] é 本", 'a'.repeat(120) + '/' + 'b'.repeat(120) + '/' + 'c'.repeat(60)]
    for (const [i, name] of names.entries()) {
      const folder = await t.folder(name + '/EightMax Workbench'), repair = i >= names.length - 2      // the two hardest also get something to repair
      if (repair) fs.rmSync(path.join(folder, 'app/service/main.js'))
      const r = await t.headless(folder, [repair ? '--repair' : '--check'], { cwd: [WIN ? 'C:\\Windows' : '/usr', t.home, WIN && path.dirname(folder).length > 250 ? t.home : path.dirname(folder)][i % 3] })
      assert.equal(r.code, 0, name + ': ' + (r.result && r.result.text)); assert.deepEqual(r.result.restored, repair ? ['app/service/main.js'] : []); complete(folder)
    }
    return names.length + ' folders, the longest with ' + win(path.join(t.home, names.at(-1), 'EightMax Workbench/app/service/main.js')).length + ' characters'
  }],

  ['wrong options and a result file that cannot be written', async (t) => {
    const folder = await t.folder(), run = (args) => wine(path.join(folder, EXE), args, { cwd: t.home, limit: 10000 })       // a message box would wait for a click
    assert.equal((await run(['--check', '--fix-everything'])).code, 2); assert.equal((await run(['--fix-everything', '--repair'])).code, 2)
    assert.equal((await run(['--check', '--out'])).code, 2)
    assert.equal((await run(['--out', '--check'])).code, 2)
    assert.equal((await run(['--check', '--out', win(path.join(t.home, 'no such folder/x.json'))])).code, 2)
    assert.equal((await run(['--check', '--out', 'here.json'])).code, 0); assert.equal(JSON.parse(read(path.join(t.home, 'here.json'))).ok, true)
    const damaged = fs.readFileSync(path.join(folder, EXE)), where = damaged.lastIndexOf('EMWMAN1 '); damaged[where + 20] = 0x5a; t.replace(path.join(folder, EXE), damaged)
    const r = await t.headless(folder, ['--check'])
    assert.equal(r.code, 2); assert.equal(r.result.ok, false); assert.match(r.result.text, /is damaged\. Install EightMax Workbench again/)
  }],
]
