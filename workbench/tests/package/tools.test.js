// The build tools on their own, with small files. Runs on Linux.
'use strict'
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib'), crypto = require('node:crypto')
const h = require('./helpers.js'), { zip } = require('../../tools/zip.js'), { SOURCE, sha256 } = h, day = new Date(require('../../tools/tree.js').STAMP)      // every file of a release has this date
const at = h.folder('tools'), file = (name) => path.join(at, name)
const write = (rel, data) => { fs.mkdirSync(path.dirname(file(rel)), { recursive: true }); fs.writeFileSync(file(rel), data); return file(rel) }
const LAUNCHER = 'EightMax Workbench.exe'

test('zip.js: other programs read the same names, bytes and times', () => {
  const entries = [{ name: 'Top folder/ü ñ 日本 (1) [x] & co.txt', data: Buffer.from('hello'.repeat(500)) }, { name: 'Top folder/empty', data: Buffer.alloc(0) },
    { name: 'Top folder/noise.bin', data: crypto.randomBytes(200000) }, { name: 'Top folder/run.sh', data: Buffer.from('#!/bin/sh\n'), mode: 0o755 }, { name: 'a.txt', data: Buffer.from('a') }]
  const data = zip(entries), z = write('one.zip', data)
  assert.deepEqual(zip([...entries].reverse()), data, 'the order of the input does not matter')
  h.must('unzip', ['-tq', z])
  const seen = JSON.parse(h.must('python3', ['-I', '-c', 'import sys, json, hashlib, zipfile\nz = zipfile.ZipFile(sys.argv[1])\nprint(json.dumps([[i.filename, hashlib.sha256(z.read(i)).hexdigest(), i.date_time, i.external_attr >> 16] for i in z.infolist()]))', z]))
  assert.deepEqual(seen.map((s) => [s[0], s[1]]).sort(), entries.map((e) => [e.name, sha256(e.data)]).sort())
  for (const [name, , time, mode] of seen) { assert.deepEqual(time, [day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate(), 0, 0, 0]); assert.equal(mode, name.endsWith('.sh') ? 0o100755 : 0o100644) }
})

test('zip.js refuses names that would be dangerous or ambiguous on Windows', () => {
  const one = (name) => ({ name, data: Buffer.from('x') })
  for (const name of ['../x', 'a/../../x', '/x', 'C:/x', 'a\\b', 'a//b', './a', 'a/', '', 'a\nb']) assert.throws(() => zip([one(name)]), /not allowed/, JSON.stringify(name))
  assert.throws(() => zip([one('A.txt'), one('a.txt')]), /same name/)
})

test('pack.js: the file list and repair.dat bring every byte back, and wrong files are refused', () => {
  write('program/app/build.json', '{"build":"0123456789abcdef"}'); write('program/app/b/two.bin', crypto.randomBytes(5000)); write('program/User Manual.pdf', 'pdf'); write('program/READ ME FIRST.txt', ''); write('program/not listed.txt', 'x')
  const list = file('manifest.txt')
  assert.equal(h.node('tools/pack.js', ['manifest', file('program'), list]).status, 0)
  assert.deepEqual(fs.readFileSync(list, 'utf8').trim().split('\n').map((l) => l.split(' ').slice(2).join(' ')), ['4', 'READ ME FIRST.txt', 'User Manual.pdf', 'app/b/two.bin', 'app/build.json'])
  assert.equal(h.node('tools/pack.js', ['repair', file('program'), list, file('repair.dat')]).status, 0)
  const repair = fs.readFileSync(file('repair.dat')), [, length] = repair.toString('latin1', 0, 40).split('\n'), start = 8 + length.length + 1 + Number(length)
  for (const row of repair.toString('utf8', 8 + length.length + 1, start).trim().split('\n')) {
    const [sum, size, offset, packed, ...rel] = row.split(' '), data = zlib.inflateSync(repair.subarray(start + Number(offset), start + Number(offset) + Number(packed)))
    assert.equal(sha256(data), sum); assert.equal(data.length, Number(size)); assert.deepEqual(data, fs.readFileSync(path.join(file('program'), rel.join(' '))))
  }
  write('program/app/b/two.bin', 'changed after the list was made')
  assert.notEqual(h.node('tools/pack.js', ['repair', file('program'), list, file('repair.dat')]).status, 0)
  write('program/app/odd ü.js', '')
  assert.notEqual(h.node('tools/pack.js', ['manifest', file('program'), list]).status, 0, 'the launcher would refuse this name')
})

test('release.js: only a launcher of this build and version is accepted', () => {
  const list = write('list.txt', 'EMWMAN1 0123456789abcdef 0\n'), wide = Buffer.from(h.IDENTITY.version, 'utf16le')
  const status = (...parts) => h.node('tools/release.js', ['launcher', write('x.exe', Buffer.concat(parts.map((p) => Buffer.from(p)))), list]).status
  assert.equal(status('MZ', fs.readFileSync(list), wide), 0)
  assert.notEqual(status('MZ', wide), 0, 'no file list')
  assert.notEqual(status('MZ', 'EMWMAN1 ffffffffffffffff 0\n', wide), 0, 'the list of another build')
  assert.notEqual(status('MZ', fs.readFileSync(list)), 0, 'another version')
  assert.notEqual(status('#!', fs.readFileSync(list), wide), 0, 'not a Windows program')
})

test('release.js: texts, and a manual that is not a PDF or belongs to another program', () => {
  write('texts/app/build.json', JSON.stringify({ name: 'EightMax Workbench', version: '1.2.3', milestone: '9.9', solver: { version: '5.99' } }))
  const status = (manual) => h.node('tools/release.js', ['texts', file('texts'), manual]).status, called = (title) => '%PDF-1.7 << /Title (' + title + " - Beginner's manual) >>"
  assert.equal(status('-'), 0)
  assert.match(fs.readFileSync(file('texts/User Manual.pdf'), 'latin1'), /^%PDF[^]*PLACEHOLDER[^]*%%EOF\n$/)
  const right = 'EightMax Workbench 1.2.3, milestone 9.9, solver 5.99'
  assert.equal(status(write('manual.pdf', called(right))), 0)
  assert.equal(fs.readFileSync(file('texts/User Manual.pdf'), 'utf8'), called(right))
  for (const other of [right.replace('1.2.3', '1.2.2'), right.replace('9.9', '9.8'), right.replace('5.99', '5.98'), 'EightMax Workbench 1.2.3', '']) assert.notEqual(status(write('other.pdf', called(other))), 0, other)
  assert.equal(fs.readFileSync(file('texts/User Manual.pdf'), 'utf8'), called(right), 'a wrong one is not copied')
  assert.notEqual(status(write('manual.docx', 'PK')), 0)
})

test('tree.js stops at a wrong or missing input file', () => {
  const inputs = file('inputs/windows'), real = path.join(process.env.EMW_INPUTS, 'windows')
  fs.mkdirSync(inputs, { recursive: true })
  for (const name of fs.readdirSync(real)) fs.symlinkSync(path.join(real, name), path.join(inputs, name))
  const attempt = (out) => h.node('tools/tree.js', ['windows', file(out), '--inputs', file('inputs')])
  fs.rmSync(path.join(inputs, 'LICENSE')); fs.writeFileSync(path.join(inputs, 'LICENSE'), 'another text')
  let r = attempt('tree 1')
  assert.notEqual(r.status, 0); assert.match(r.stderr, /LICENSE is not the pinned file/)
  fs.rmSync(path.join(inputs, 'mwcli.exe'))
  fs.rmSync(path.join(inputs, 'LICENSE')); fs.symlinkSync(path.join(real, 'LICENSE'), path.join(inputs, 'LICENSE'))
  r = attempt('tree 2')
  assert.notEqual(r.status, 0); assert.match(r.stderr, /mwcli\.exe is missing\. docs\/BUILD\.md/)
})

// The box in the uninstaller says that everything saved goes. A new folder or file of the app needs its line in un.DeleteData, and its name in SPEC.md.
test('setup.nsi: the uninstaller knows everything that the app writes into its data folder, and nothing else', () => {
  const read = (rel) => fs.readFileSync(path.join(SOURCE, rel), 'utf8'), all = (text, what) => [...new Set([...text.matchAll(what)].map((m) => m[1]))].sort(), part = /\nFunction un\.DeleteData\r?\n([^]*?)\nFunctionEnd/.exec(read('installer/setup.nsi'))[1]
  const folders = all(part, /DELETE_DATA_FOLDER "([^"]+)"/g), files = all(part, /Delete "\$LOCALAPPDATA\\\$\{APP\}\\([^"]+)"/g).map((p) => new RegExp('^' + p.replaceAll('.', '\\.').replaceAll('*', '.*') + '$')), goes = (name) => files.some((p) => p.test(name))
  const main = read('app/service/main.js'), launcher = fs.readdirSync(path.join(SOURCE, 'launcher/src')).filter((f) => f.endsWith('.cpp')).map((f) => read('launcher/src/' + f)).join('\n')
  assert.deepEqual(folders, [...new Set([...all(main, /\bfolder\('([\w-]+)'\)/g), ...all(launcher, /\.data, (?:[^)"]*\? )?L"([\w-]+)/g)])].sort(), 'the folders of the service and of the launcher')
  assert.deepEqual(folders, all(/\nData folder: .*/.exec(read('SPEC.md'))[0], /`([\w-]+)\\`/g), 'the folders in SPEC.md')
  for (const name of ['settings.json', 'settings.json.new', 'settings.damaged.json', 'settings.newer-2026-12-26.json', 'settings.not-opened-2026-12-26-2.json', 'write-test.tmp']) assert.ok(goes(name), name)
  for (const name of ['settings.txt', 'my settings.json', 'settings of a friend.json', 'notes.txt', 'hands.jsonl']) assert.ok(!goes(name), name)
  const settings = read('app/service/settings.js'), names = all(settings, /'(settings\.[\w.-]*)'/g); assert.deepEqual(names, ['settings.', 'settings.damaged.json', 'settings.json'], 'a new name in settings.js: does the uninstaller know it?'); assert.match(settings, /const KEPT = \/\^settings\\\.\(not-opened\|newer\)-/)
})

test('setup.nsi: the same Setup from a copy of the source with other file times', () => {
  const copy = file('a copy (2)'), launcher = Buffer.from('MZ')
  for (const rel of ['tools', 'installer', 'launcher/icon.ico', 'app/engine/HASHES.txt']) fs.cpSync(path.join(SOURCE, rel), path.join(copy, rel), { recursive: true })
  for (const rel of h.list(copy)) fs.utimesSync(path.join(copy, rel), new Date(2001, 1, 3), new Date(2001, 1, 3))
  const one = h.small('one', { version: '1.2.3', launcher }), two = h.small('two', { version: '1.2.3', launcher, source: copy })
  assert.equal(sha256(fs.readFileSync(one.setup)), sha256(fs.readFileSync(two.setup)))
})

test('release.js source: no strategy files, no test results, nothing a build made, and the scripts for Windows as text', () => {
  const copy = file('whole'), extra = ['strategy/live541/parts.json', 'strategy/live541/live541.dat.br.00', 'evidence/one.json', 'docs/report/report.html', 'tests/windows/machine.ps1', 'tests/system/processes.ps1', 'solver/mwcli.exe', 'tools/one.log', 'app/node_modules/x.js'], stay = ['tests/windows/native.js', 'tests/windows/build.sh', 'solver/strategy.txt', 'docs/BUILD.md']
  for (const rel of ['tools', 'app/engine/HASHES.txt']) fs.cpSync(path.join(SOURCE, rel), path.join(copy, rel), { recursive: true })
  for (const rel of [...extra, ...stay]) write('whole/' + rel, 'x of ' + rel)
  const pack = (from, to) => { h.must(process.execPath, [path.join(from, 'tools/release.js'), 'source', file(to)]); return fs.readFileSync(file(to)) }, zip = pack(copy, 'source.zip'), have = h.must('unzip', ['-Z1', file('source.zip')]).trim().split('\n').map((n) => n.replace(/^workbench\//, ''))
  for (const rel of extra) assert.ok(!have.includes(rel), rel); for (const rel of stay) assert.ok(have.includes(rel), rel)
  // Whoever has the source package has everything: the scripts are in it as text. Packed again it gives the same bytes, also when the scripts have their names again and the texts are still there.
  const scripts = extra.filter((rel) => rel.endsWith('.ps1')), again = file('unpacked'); assert.equal(scripts.length, 2); h.must('unzip', ['-q', file('source.zip'), '-d', again]); for (const rel of scripts) assert.equal(fs.readFileSync(path.join(again, 'workbench', rel + '.txt'), 'utf8'), 'x of ' + rel)
  assert.deepEqual(pack(path.join(again, 'workbench'), 'source 2.zip'), zip); for (const rel of scripts) fs.copyFileSync(path.join(again, 'workbench', rel + '.txt'), path.join(again, 'workbench', rel)); assert.deepEqual(pack(path.join(again, 'workbench'), 'source 3.zip'), zip)
})

test('build.sh says what is wrong before it does anything', () => {
  const env = { ...process.env, EMW_INPUTS: '' }, inputs = process.env.EMW_INPUTS
  const build = (...args) => { const r = h.run('bash', [path.join(SOURCE, 'tools/build.sh'), ...args], { env, cwd: at }); assert.notEqual(r.status, 0); return r.stderr }
  assert.match(build('--out', file('o')), /pinned input files/)
  assert.match(build('--inputs', inputs, '--out', at), /not empty/)
  assert.match(build('--inputs', inputs, '--out', file('o'), '--manual', file('nothing.pdf')), /there is no manual/)
  assert.match(build('--inputs', inputs, '--out', file('o'), '--manual', write('m.pdf', '%PDF-'), '--launcher', write('l.sh', '')), /only for test builds/)
  assert.match(build('--fast'), /unknown option/)
  assert.match(build('--out'), /needs a value/)
  if (!fs.existsSync(path.join(SOURCE, 'docs/User Manual.pdf'))) assert.match(build('--inputs', inputs, '--out', file('o')), /needs the finished manual/)
  assert.ok(!fs.existsSync(file('o')), 'nothing was written')
})
