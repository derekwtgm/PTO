// tools/strategy.js: a strategy goes into the repository in parts and comes back byte for byte, or not at all.
'use strict'
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto'), { spawnSync } = require('node:child_process')
const { pack, unpack, read, PART } = require('../../tools/strategy.js')

const TOOL = path.join(__dirname, '../../tools/strategy.js'), home = fs.mkdtempSync(path.join(process.env.EMW_TEST_DIR || os.tmpdir(), 'strategy-')), at = (...names) => path.join(home, ...names), sha256 = (data) => crypto.createHash('sha256').update(data).digest('hex')
test.after(() => fs.rmSync(home, { recursive: true, force: true }))

// Half noise, half order: some parts do not get smaller, others do.
const data = Buffer.concat([crypto.randomBytes(300000), Buffer.alloc(200000, 'strategy '), crypto.randomBytes(100000)]), source = at('live541.dat'), fast = { quality: 1, part: 90000 }
fs.writeFileSync(source, data)
/** A fresh packed copy, and what unpacking it says. Whatever is wrong: neither the file nor a half of it is left. */
const packed = async (name) => { await pack(source, at(name), fast); return at(name) }
const refused = async (folder, reason) => { const to = path.join(folder, '../back of ' + path.basename(folder)); await assert.rejects(unpack(folder, to), reason); assert.deepEqual(fs.readdirSync(home).filter((n) => n.startsWith('back of')), []) }
const change = (folder, make) => { const file = path.join(folder, 'parts.json'), list = JSON.parse(fs.readFileSync(file, 'utf8')); make(list); fs.writeFileSync(file, JSON.stringify(list)) }

test('there and back in several parts', async () => {
  const folder = await packed('good'), list = read(folder), files = fs.readdirSync(folder).sort()
  assert.equal(list.name, 'live541.dat'); assert.equal(list.bytes, data.length); assert.equal(list.sha256, sha256(data)); assert.ok(list.parts.length >= 5, list.parts.length + ' parts')
  assert.deepEqual(files, [...list.parts.map((p) => p.file), 'parts.json']); assert.equal(list.parts[0].file, 'live541.dat.br.00')
  for (const p of list.parts) { const part = fs.readFileSync(path.join(folder, p.file)); assert.equal(part.length, p.bytes); assert.equal(sha256(part), p.sha256); assert.ok(p.bytes <= fast.part) }
  await unpack(folder, at('new folder', 'back.dat')); assert.ok(fs.readFileSync(at('new folder', 'back.dat')).equals(data)); assert.deepEqual(fs.readdirSync(at('new folder')), ['back.dat'])
})

test('one part stays below the 50 MB of which GitHub warns', () => { assert.ok(PART < 50e6 && PART > 10e6) })

test('packing again replaces the older parts, and only those', async () => {
  const folder = await packed('again'); fs.writeFileSync(at('small.dat'), 'a small one'); await pack(at('small.dat'), folder, fast)
  assert.deepEqual(fs.readdirSync(folder).sort(), ['parts.json', 'small.dat.br.00']); await unpack(folder, at('small.back')); assert.equal(fs.readFileSync(at('small.back'), 'utf8'), 'a small one')
  fs.writeFileSync(path.join(folder, 'my notes.txt'), 'mine'); await assert.rejects(pack(source, folder, fast), /holds other files: my notes\.txt/); assert.ok(fs.existsSync(path.join(folder, 'small.dat.br.00'))); assert.ok(!fs.existsSync(folder + '.new'))
})

test('an empty file, and a drive that does not keep what was written, are noticed before an older strategy is replaced', async () => {
  const folder = await packed('kept'), before = fs.readFileSync(path.join(folder, 'parts.json'), 'utf8'), empty = at('empty.dat'); fs.writeFileSync(empty, ''); await assert.rejects(pack(empty, folder, fast), /is empty/)
  const real = fs.writeSync; fs.writeSync = (file, part, ...more) => { const wrong = Buffer.from(part); wrong[7] ^= 1; return real(file, wrong, ...more) }
  try { await assert.rejects(pack(source, folder, fast), /is damaged/) } finally { fs.writeSync = real }
  assert.equal(fs.readFileSync(path.join(folder, 'parts.json'), 'utf8'), before); assert.ok(!fs.existsSync(folder + '.new'))
})

test('every kind of damage is noticed and nothing is written', async (t) => {
  const last = (list) => list.parts.at(-1), part = (folder, i) => path.join(folder, read(folder).parts.at(i).file)
  const kinds = {
    'one changed bit': [(f) => { const p = part(f, 1), d = fs.readFileSync(p); d[500] ^= 4; fs.writeFileSync(p, d) }, /live541\.dat\.br\.01 is damaged/],
    'a part is missing': [(f) => fs.rmSync(part(f, 2)), /br\.02 is missing/],
    'two parts exchanged': [(f) => { fs.renameSync(part(f, 0), at('x')); fs.renameSync(part(f, 1), part(f, 0)); fs.renameSync(at('x'), part(f, 1)) }, /br\.00 is damaged/],
    'the end cut off': [(f) => fs.truncateSync(part(f, -1), last(read(f)).bytes - 1), /is damaged/],
    'a part grew': [(f) => fs.appendFileSync(part(f, -1), 'x'), /is damaged/],
    'the last part is not named': [(f) => change(f, (l) => l.parts.pop()), /unexpected end|is not the file/],
    'the check sum of another file': [(f) => change(f, (l) => { l.sha256 = sha256('other') }), /is not the file that was packed/],
    'a smaller size than there is': [(f) => change(f, (l) => { l.bytes -= 1 }), /holds more than its list says/],
    'a larger size than there is': [(f) => change(f, (l) => { l.bytes += 1 }), /is not the file that was packed/],
    'a part somewhere else': [(f) => change(f, (l) => { l.parts[0].file = '../live541.dat' }), /part 0 is not described correctly/],
    'a name with a folder': [(f) => change(f, (l) => { l.name = '../x' }), /not a list that this program understands/],
    'no list': [(f) => fs.rmSync(path.join(f, 'parts.json')), /There is no packed strategy in/],
    'half a list': [(f) => fs.truncateSync(path.join(f, 'parts.json'), 90), /There is no packed strategy in/],
    'the list of another program': [(f) => change(f, (l) => { l.version = 2 }), /not a list that this program understands/],
  }
  for (const [i, [name, [spoil, reason]]] of Object.entries(kinds).entries()) await t.test(name, async () => { const folder = await packed('bad' + i); spoil(folder); await refused(folder, reason) })
})

test('an older file stays when the new one is wrong', async () => {
  const folder = await packed('keep'); fs.writeFileSync(at('here.dat'), 'the older one'); fs.appendFileSync(path.join(folder, read(folder).parts[0].file), 'x')
  await assert.rejects(unpack(folder, at('here.dat'))); assert.equal(fs.readFileSync(at('here.dat'), 'utf8'), 'the older one')
})

test('the command: what it prints, its exit codes, and its memory with a file of 400 MB', () => {
  const large = at('large.dat'), file = fs.openSync(large, 'w'), block = Buffer.concat([crypto.randomBytes(1 << 19), Buffer.alloc((1 << 20) - (1 << 19))]); for (let i = 0; i < 400; i++) { block.writeUInt32LE(i, 100); fs.writeSync(file, block) } fs.closeSync(file)
  // Its own quality would need minutes here, so this one goes through the function.
  const run = (code) => spawnSync(process.execPath, ['-e', code + '.then(() => console.log(process.resourceUsage().maxRSS >> 10), (e) => { console.error(e); process.exit(1) })', TOOL, large, at('large'), at('large.back')], { encoding: 'utf8' })
  const p = run('require(process.argv[1]).pack(process.argv[2], process.argv[3], { quality: 0 })'), u = run('require(process.argv[1]).unpack(process.argv[3], process.argv[4])')
  for (const r of [p, u]) { assert.equal(r.status, 0, r.stderr); assert.ok(Number(r.stdout) < 300, r.stdout.trim() + ' MB of memory') }
  assert.equal(fs.statSync(at('large.back')).size, 400 << 20)
  const tool = (...args) => spawnSync(process.execPath, [TOOL, ...args], { encoding: 'utf8' }), good = tool('unpack', at('large'), at('large.back'))
  assert.equal(good.status, 0, good.stderr); assert.match(good.stdout, /^unpacked large\.dat: 419\.4 MB, SHA-256 [0-9a-f]{64}, in \d+ parts? with [\d.]+ MB\n$/)
  const bad = tool('unpack', at('nowhere'), at('x.dat')); assert.equal(bad.status, 1); assert.match(bad.stderr, /^strategy: There is no packed strategy in /)
  assert.equal(tool('pack', source).status, 2); assert.equal(tool('sell', 'a', 'b').status, 2); assert.equal(tool('pack', source, at('p'), 'more').status, 2)
})
