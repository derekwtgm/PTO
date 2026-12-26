// What is in the files of a release. Runs on Linux and only reads.
'use strict'
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib')
const h = require('./helpers.js'), privacy = require('./private.js')
const { APP, EXE, BUILD, SOURCE, IDENTITY, sha256, list } = h

const release = path.join(BUILD, 'release'), program = path.join(BUILD, 'program'), work = h.folder('files')
const read = (...parts) => fs.readFileSync(path.join(...parts))
const identity = JSON.parse(read(release, 'BUILD-IDENTITY.json')), trial = identity.kind !== 'release'
const NAME = 'EightMax-Workbench-' + IDENTITY.version + '-M' + IDENTITY.milestone + (trial ? '-TEST' : '')
const PINS = Object.fromEntries(Object.entries(require('../../tools/inputs.json').windows).map(([rel, pin]) => ['app/' + rel, pin]))
const LEARNED = Object.keys(PINS).filter((rel) => PINS[rel].strategy).sort(), without = (sums) => Object.fromEntries(Object.entries(sums).filter(([rel]) => !LEARNED.includes(rel)))
const SCRIPT = /\.(cmd|bat|ps1|psm1|vbs|vbe|js[e]|wsf|hta|lnk|reg|msi|scr|pif)$/i
const inProgram = h.sums(program), unpacked = { portable: path.join(work, 'portable'), source: path.join(work, 'source') }

test('the release has all its files, and the check sums cover every one', (t) => {
  const names = fs.readdirSync(release).sort(), wanted = ['BUILD-IDENTITY.json', NAME + '-READ-ME-FIRST.txt', NAME + '-Setup.exe', NAME + '-User-Manual.pdf', NAME + '-portable.zip', NAME + '-source.zip', 'SHA256SUMS.txt']
  for (const name of wanted) assert.ok(names.includes(name), name + ' is missing')
  const others = names.filter((n) => !wanted.includes(n))
  if (others.length) t.diagnostic('Added by hand: ' + others.join(', '))
  const lines = read(release, 'SHA256SUMS.txt').toString().trim().split('\n').map((l) => l.split('  '))
  assert.deepEqual(lines.map((l) => l[1]).sort(), names.filter((n) => n !== 'SHA256SUMS.txt'))
  for (const [sum, name] of lines) assert.equal(sha256(read(release, name)), sum, name)
  h.must('sha256sum', ['--check', '--strict', 'SHA256SUMS.txt'], { cwd: release })
  for (const [name, inside] of [['-READ-ME-FIRST.txt', 'READ ME FIRST.txt'], ['-User-Manual.pdf', 'User Manual.pdf']]) assert.equal(sha256(read(release, NAME + name)), inProgram[inside], name)
})

test('both ZIP files open everywhere and hold what they should', () => {
  for (const kind of ['portable', 'source']) {
    const file = h.released('-' + kind + '.zip')
    h.must('unzip', ['-tq', file]); h.must('unzip', ['-q', file, '-d', unpacked[kind]])
    const other = h.must('python3', ['-I', '-c', 'import sys, zipfile\nz = zipfile.ZipFile(sys.argv[1])\nassert z.testzip() is None\nfor i in z.infolist(): print(i.filename, i.date_time, i.compress_type, i.flag_bits, i.extract_version, sep="|")', file]).trim().split('\n').map((l) => l.split('|'))
    for (const [name, date, method, flags, version] of other) {
      assert.equal(date, '(' + [h.tree.STAMP.getUTCFullYear(), h.tree.STAMP.getUTCMonth() + 1, h.tree.STAMP.getUTCDate(), 0, 0, 0].join(', ') + ')', name)
      assert.ok((method === '8' || method === '0') && flags === '0' && version === '20', name + ' uses only what Windows can open')
      assert.ok(!SCRIPT.test(name), name + ' is a script or shortcut')
    }
    if (h.run('sh', ['-c', 'command -v 7z']).status === 0) h.must('7z', ['t', file])
  }
  assert.deepEqual(fs.readdirSync(unpacked.portable), [APP], 'one top folder')
  // What the solver has learned is only in repair.dat, or the ZIP would be nearly twice as large.
  assert.deepEqual(h.sums(path.join(unpacked.portable, APP)), without(inProgram)); assert.deepEqual(h.pack.complete(path.join(unpacked.portable, APP)).sort(), LEARNED); assert.deepEqual(h.sums(path.join(unpacked.portable, APP)), inProgram)
  assert.ok(fs.statSync(h.released('-portable.zip')).size < 1.35 * fs.statSync(h.released('-Setup.exe')).size + 6e7, 'nothing large is in the ZIP twice')
  assert.deepEqual(fs.readdirSync(unpacked.source), ['workbench'])
})

test('the program folder, the file list, the launcher and repair.dat agree', () => {
  const text = read(BUILD, 'work/manifest.txt'), manifest = h.pack.parse(text.toString())
  assert.ok(read(program, EXE).includes(text), 'the launcher carries this list')
  assert.deepEqual(Object.fromEntries(manifest.files.map((f) => [f.path, f.sha256])), Object.fromEntries(Object.entries(inProgram).filter(([rel]) => ![EXE, 'repair.dat'].includes(rel))))
  // repair.dat is read here without the code that wrote it.
  const repair = read(program, 'repair.dat'), first = repair.indexOf(10), second = repair.indexOf(10, first + 1)
  assert.equal(repair.toString('latin1', 0, first), 'EMWREP1')
  const start = second + 1 + Number(repair.toString('latin1', first + 1, second)), rows = repair.toString('utf8', second + 1, start).trimEnd().split('\n')
  assert.equal(rows.length, manifest.files.length)
  let end = 0
  rows.forEach((row, i) => {
    const [, sum, size, offset, packed, rel] = /^(\S+) (\d+) (\d+) (\d+) (.+)$/.exec(row), data = zlib.inflateSync(repair.subarray(start + Number(offset), start + Number(offset) + Number(packed)))
    assert.deepEqual([rel, sum, Number(size), Number(offset)], [manifest.files[i].path, sha256(data), data.length, end])
    end += Number(packed)
  })
  assert.equal(start + end, repair.length)
  const build = JSON.parse(read(program, 'app/build.json'))
  assert.equal(build.build, manifest.build)
  for (const part of [build.solver, build.study, build.runtime]) assert.equal(part.sha256, inProgram['app/' + part.file], part.file)
})

test('BUILD-IDENTITY.json describes exactly these files', () => {
  assert.equal(identity.version, IDENTITY.version)
  assert.equal(identity.build, JSON.parse(read(program, 'app/build.json')).build)
  assert.deepEqual(Object.fromEntries(Object.entries(identity.program).map(([rel, f]) => [rel, f.sha256])), inProgram)
  for (const [name, f] of Object.entries(identity.release)) assert.equal(sha256(read(release, name)), f.sha256, name)
  for (const [rel, pin] of Object.entries(PINS)) {
    assert.equal(inProgram[rel], pin.sha256, rel + ' is the pinned file')
    assert.ok(identity.inputs[rel].obtained.length > 20, 'where ' + rel + ' comes from')
  }
  assert.ok(!JSON.stringify(identity.tools).includes('not found'), 'every tool has a version')
})

test('Setup is a 64-bit program without administrator rights, with our version, and holds the program folder and nothing unknown', () => {
  const file = h.released('-Setup.exe'), data = read(file), wide = (s) => Buffer.from(s, 'utf16le')
  assert.equal(data.readUInt16LE(data.readUInt32LE(0x3c) + 4), 0x8664, 'x64')
  assert.ok(data.includes('requestedExecutionLevel level="asInvoker"'))
  for (const [key, value] of [['ProductName', APP], ['ProductVersion', IDENTITY.version], ['CompanyName', 'EightMax'], ['FileDescription', APP + ' Setup']]) {
    const at = data.indexOf(wide(key + '\0'))
    assert.ok(at > 0 && data.subarray(at, at + 200).includes(wide(value + '\0')), key)
  }
  const known = path.join(work, 'known.txt'), rest = path.join(work, 'setup')
  fs.writeFileSync(known, Object.values(inProgram).join('\n'))
  const blocks = h.must('python3', ['-I', path.join(__dirname, 'unpack.py'), file, rest, known]).trim().split('\n').map((l) => l.split(' ')[1])
  for (const [rel, sum] of Object.entries(inProgram)) assert.equal(blocks.includes(sum), !LEARNED.includes(rel), rel + ' is in Setup, or only in its repair.dat')
  // First block: the installer script. Last two: the uninstaller. Between them only our two pictures and the helpers of NSIS.
  const nsis = '/usr/share/nsis/Plugins/amd64-unicode', fine = new Set([...fs.readdirSync(nsis).map((n) => sha256(read(nsis, n))), sha256(read(SOURCE, 'launcher/icon.ico')), sha256(read(BUILD, 'work/panel.bmp'))])
  for (const name of fs.readdirSync(rest).slice(1, -2)) assert.ok(fine.has(sha256(read(rest, name))), 'block ' + name + ' of Setup is unknown')
})

test('only expected kinds of files, and no script that Windows would run', () => {
  for (const rel of Object.keys(inProgram)) assert.match(rel, /^(EightMax Workbench\.exe|READ ME FIRST\.txt|User Manual\.pdf|repair\.dat|app\/(build|package)\.json|app\/runtime\/(node\.exe|LICENSE|PROVENANCE\.json)|app\/solver\/(mwcli\.exe|live54[01]\.dat|EightMax\.exe|README\.txt)|app\/engine\/[\w-]+\.(js|txt)|app\/service\/((platforms|library)\/)?[\w-]+\.js|app\/ui\/[\w/-]+\.(html|css|js|svg|png|ico|woff2))$/)
  for (const rel of [...Object.keys(inProgram), ...list(unpacked.source)]) assert.ok(!SCRIPT.test(rel), rel)
})

test('the source package is complete and says how to build', () => {
  const at = path.join(unpacked.source, 'workbench'), have = list(at)
  for (const rel of ['SPEC.md', 'docs/BUILD.md', 'tools/build.sh', 'tools/inputs.json', 'solver/build.sh', 'solver/live541.hpp', 'solver/live540.hpp', 'installer/setup.nsi', 'launcher/build.sh', 'app/service/main.js', 'app/ui/index.html', 'tests/package/run.sh']) assert.ok(have.includes(rel), rel)
  for (const rel of have) assert.ok(!/\.(exe|dll|o|obj|zip|log)$/i.test(rel), rel + ' was made by a build')
  const script = /\.ps1(\.txt)?$/i, its = have.filter((rel) => script.test(rel)); assert.ok(its.length >= 4); assert.deepEqual(its.sort(), [...new Set(list(SOURCE).filter((rel) => script.test(rel)).map((rel) => rel.replace(/(\.txt)?$/i, '.txt')))].sort(), 'the PowerShell scripts are there as text')
  for (const rel of Object.keys(inProgram).filter((r) => /^app\/((engine|service|ui)\/|package\.json$)/.test(r))) assert.equal(sha256(read(at, rel)), inProgram[rel], rel + ' is the shipped file')
  const guide = read(at, 'docs/BUILD.md').toString()
  for (const rel of its) assert.ok(guide.includes(rel.replace(/\.txt$/, '')), 'BUILD.md names ' + rel)
  for (const word of ['nodejs.org', 'eightmax-5.39', 'solver/build.sh', 'live541.dat', 'live540.dat', 'tools/build.sh', 'mingw-w64', 'nsis']) assert.ok(guide.includes(word), 'BUILD.md names ' + word)
})

test('no private name, folder or name of an AI tool in any file', () => {
  const { personal, tools, inPrograms } = privacy.words({ source: SOURCE, folders: [h.WORK, BUILD, process.env.EMW_INPUTS || SOURCE] })
  const hits = [], look = (name, data, ...lists) => hits.push(...privacy.find(name.endsWith('.pdf') ? privacy.openPdf(data) : data, lists.flat()).map((hit) => name + ': ' + hit))
  // node.exe is the official file, byte for byte. It has a long list of common words without spaces, and a temporary folder of its own.
  for (const rel of Object.keys(inProgram)) if (rel !== 'repair.dat') look(rel, read(program, rel), personal, rel === 'app/runtime/node.exe' ? [] : [tools, inPrograms].flat())
  for (const rel of list(unpacked.source)) look('source: ' + rel, read(unpacked.source, rel), personal, tools)
  for (const name of fs.readdirSync(path.join(work, 'setup'))) look('inside Setup: block ' + name, read(work, 'setup', name), personal, tools, inPrograms)
  for (const name of fs.readdirSync(release)) look(name, read(release, name), personal, /\.(exe|zip)$/.test(name) ? [] : [tools, inPrograms].flat())
  assert.deepEqual(hits, [])
})

test('READ ME FIRST.txt is readable everywhere, true, and promises nothing', () => {
  const text = read(program, 'READ ME FIRST.txt').toString('latin1'), page = read(program, 'app/ui/index.html').toString().replaceAll('&amp;', '&')
  assert.ok(!/[^\r\n\x20-\x7e]/.test(text) && !/(^|[^\r])\n/.test(text) && text.split('\r\n').every((l) => l.length < 80))
  for (const name of ['Check & repair', 'Bot platforms', 'Help', 'Open log folder', 'Start']) { assert.ok(text.includes(name), name); assert.ok(page.includes(name), 'the dashboard has "' + name + '"') }
  // Setup unpacks everything into a second place first, with 20 MB to spare in both (setup.nsi, CheckFolder); the manual says the same number (docs/manual/build.js)
  const onDisk = Object.keys(inProgram).reduce((sum, rel) => sum + fs.statSync(path.join(program, rel)).size, 0), room = Math.ceil(2 * (onDisk / 1e6 + 20) / 1000)
  assert.ok(text.includes('about ' + room + ' GB of free space'), 'Setup needs ' + room + ' GB, and the text says it'); assert.ok(onDisk < 1e9, 'the program folder stays below 1 GB: ' + onDisk)
  for (const rel of ['READ ME FIRST.txt', ...Object.keys(inProgram).filter((r) => /^app\/ui\//.test(r))]) assert.doesNotMatch(read(program, rel).toString(), /\bGTO\b|\boptimal\b|\bunbeatable\b|\bguaranteed? (win|profit)/i, rel)
})

test('a release build has the real manual', { skip: trial && 'this is a test build with a placeholder' }, () => {
  const manual = privacy.openPdf(read(program, 'User Manual.pdf')).toString('latin1')
  assert.ok(!manual.includes('PLACEHOLDER'))
  assert.ok(manual.length > 100000)
  assert.ok(manual.includes('/Title (' + require('../../tools/release.js').titled(JSON.parse(read(program, 'app/build.json')))), 'the manual of this milestone and solver')
})
