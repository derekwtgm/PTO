'use strict'
// The files of the study library: many entries, ends in the middle of a write, damaged files, a full disk, files that another program holds,
// two starts one after the other. What was on the disk once must be there again, and what is damaged must not disappear quietly. (Linux)
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { spawn } = require('node:child_process'), { crc32 } = require('node:zlib')
const { LIBRARY, folder, wait, until, Luck, instead, refused, plain, SENTENCE } = require('./helpers.js'), { Store } = require(path.join(LIBRARY, 'store.js'))

const open = (dir, o = {}) => { const log = [], s = new Store({ dir, name: 'hands', saveMs: 1, againMs: 20, log: (t) => log.push(t), ...o }); return Object.assign(s, { log }) }
const file = (dir, end = '') => path.join(dir, 'hands' + end + '.jsonl'), read = (f) => fs.readFileSync(f), lines = (f) => read(f).toString().split('\n').slice(0, -1)
const all = (s) => s.list().map((e) => s.get(e.id)), busy = (code, syscall) => () => () => Promise.reject(refused(code, syscall))
/** Some entries, saved. */
async function filled(n, o) { const dir = folder('store'), s = open(dir, o); for (let i = 0; i < n; i++) s.put({ n: i, text: 'entry ' + i + ' ♠ ' + 'x'.repeat(i % 50) }); await s.flush(); return { dir, s } }

test('entries are added, read, changed and removed, also after a new start; the newest is the first', async () => {
  const { dir, s } = await filled(3); let changes = 0
  assert.equal(s.count, 3); assert.deepEqual(s.list().map((e) => e.n), [2, 1, 0]); const [two, one, zero] = s.list().map((e) => e.id); assert.match(two, /^[0-9a-f]{8}$/); assert.equal(s.get('nobody'), null); assert.equal(s.brief('nobody'), null); assert.equal(s.has(one), true)
  assert.equal(s.put({ id: 'my-own_1', n: 9, list: [1, { a: null }] }), 'my-own_1'); assert.deepEqual(s.get('my-own_1'), { id: 'my-own_1', n: 9, list: [1, { a: null }] })
  assert.deepEqual(s.change(one, { n: 11, note: 'new', text: undefined }), { id: one, n: 11, text: undefined, note: 'new' }); assert.deepEqual(s.get(one), { id: one, n: 11, note: 'new' }); assert.equal(s.change('nobody', { n: 1 }), null)
  assert.equal(s.remove([zero, 'nobody', zero]), 1); assert.equal(s.get(zero), null); assert.equal(s.remove([]), 0)
  assert.equal(s.put({ id: two, n: 22 }), two, 'the same id again replaces the entry'); const now = all(s); assert.deepEqual(now.map((e) => e.n), [9, 22, 11], 'a changed entry keeps its place'); await s.close()
  const t = open(dir, { changed: () => changes++ }); assert.deepEqual(all(t), now); assert.equal(t.problem, null); assert.deepEqual(t.log, []); assert.equal(changes, 0); t.put({ n: 1 }); assert.equal(changes, 1); assert.equal(t.count, 4)
  assert.throws(() => t.put({ id: '../x', n: 1 })); assert.throws(() => t.put({ id: 5 })); await t.flush(); assert.equal(open(dir).count, 4); assert.deepEqual(fs.readdirSync(dir), ['hands.jsonl'])
})

test('a list is from memory; large fields are read from the file when somebody looks at them', async () => {
  const dir = folder('store'), s = open(dir), big = Array.from({ length: 900 }, (_, i) => ({ i })), id = s.put({ name: 'a', big, small: [1, 2] }); s.put({ name: 'b' })
  const look = (t) => { const [b, a] = t.list(); assert.deepEqual([b.name, a.name, a.small], ['b', 'a', [1, 2]]); assert.equal('big' in b, false); assert.deepEqual(a.big, big); assert.ok(Object.keys(a).includes('big')); assert.deepEqual(plain(a), t.get(a.id)) }
  look(s); await s.flush(); look(s); const t = open(dir); look(t); const [, a] = t.list(); t.change(id, { big: [7] }); assert.deepEqual(a.big, [7], 'always what is there now'); t.remove([id]); assert.equal(a.big, undefined)
  const own = open(folder('own'), { short: (r) => ({ id: r.id, twice: r.n * 2 }), wake: (x) => { x.woken = true } }); own.put({ n: 4, secret: 1 }); assert.deepEqual(own.list().map(({ id, ...x }) => x), [{ twice: 8, woken: true }]); const list = own.list(); list.pop(); assert.equal(own.list().length, 1, 'a list is a copy')
})

test('there is room for so many and no more: the user is told, and nothing is deleted', async () => {
  const { dir, s } = await filled(5, { most: 5 }); assert.equal(s.room, 0); assert.throws(() => s.put({ n: 6 }), (e) => e.name === 'UserError' && e.code === 'library-full' && SENTENCE.test(e.message) && /room for 5 hands.*Nothing is deleted/.test(e.message)); assert.equal(s.count, 5)
  s.change(s.list()[0].id, { n: 44 }); s.put({ id: s.list()[1].id, n: 33 }); s.remove([s.list()[4].id]); assert.equal(s.room, 1); s.put({ n: 6 }); await s.flush(); const t = open(dir, { most: 3 }); assert.equal(t.count, 5, 'a smaller room takes nothing away'); assert.equal(t.room, 0); assert.throws(() => t.put({ n: 7 }), { code: 'library-full' })
  assert.throws(() => s.put({ id: s.list()[0].id, text: 'x'.repeat(17e6) }), { code: 'too-large' }); assert.equal(s.list()[0].n, 6)
})

test('cut off anywhere: every whole line is there, the rest is kept and told, and the file goes on', async () => {
  const { dir } = await filled(4); fs.appendFileSync(file(dir), ''); const s = open(dir), ids = s.list().map((e) => e.id).reverse(); s.change(ids[1], { n: 100 }); s.remove([ids[0]]); await s.close(); const whole = read(file(dir)), places = []
  for (let i = 0; i < whole.length; i++) if (whole[i] === 10) places.push(i + 1)
  /** What must be there when so many bytes were written. */
  const expected = (bytes) => { const n = places.filter((p) => p <= bytes).length + (places.includes(bytes + 1) ? 1 : 0), out = [0, 1, 2, 3].slice(0, Math.max(0, n - 1)); if (n >= 6) out[1] = 100; return n >= 7 ? out.slice(1) : out }
  for (let bytes = 0; bytes <= whole.length; bytes += bytes > places[3] ? 1 : 7) {
    const at = folder('cut'); fs.writeFileSync(file(at), whole.subarray(0, bytes)); const t = open(at), want = expected(bytes), ends = bytes === 0 || places.includes(bytes) || places.includes(bytes + 1)
    assert.deepEqual(t.list().map((e) => e.n).reverse(), want, 'after ' + bytes + ' bytes'); assert.equal(t.problem === null, ends, bytes + ': ' + t.problem); if (!ends) { assert.match(t.problem, SENTENCE); assert.match(t.problem, /cut off.*The last change is missing, everything else is there/) }
    all(t); t.put({ n: 'more' }); await t.idle(); const u = open(at); assert.deepEqual(u.list().map((e) => e.n).reverse(), [...want, 'more']); assert.equal(u.problem, null, 'told once'); all(u); await u.close()
    if (!ends) assert.equal(read(file(at, '.damaged')).toString(), whole.subarray(places.filter((p) => p <= bytes).at(-1) || 0, bytes).toString() + '\n'); else assert.equal(fs.existsSync(file(at, '.damaged')), false)
  }
})

test('a program that is ended by force while it writes: what it had told to be saved is there', async () => {
  const dir = folder('killed'), known = new Map(); let cut = 0, steps = 0
  for (let round = 1; round <= 12; round++) {
    const child = spawn(process.execPath, [path.join(__dirname, 'writer.js'), dir, String(round)], { stdio: ['ignore', 'pipe', 'inherit'] }), closed = new Promise((r) => child.on('close', r)); let text = '', ready = false
    child.stdout.on('data', (d) => { text += d; if (ready && String(d).includes('"big":true')) { ready = false; setTimeout(() => child.kill('SIGKILL'), round % 4) } })      // in the middle of a large write
    await until('the first steps', () => /"done":/.test(text), 20000); await wait((round * 97) % 200); ready = true; await closed
    const told = text.split('\n').slice(0, -1).map((l) => JSON.parse(l)); let open_ = null
    assert.equal(told[0].start, known.size, 'the program itself found everything again')
    for (const x of told) { if (x.will) open_ = x.will; if (x.done) { for (const { id, n } of open_) if (n) known.set(id, [round, n]); else known.delete(id); open_ = null; steps++ } }
    const s = open(dir), maybe = new Map((open_ || []).map(({ id, n }) => [id, n])); if (/cut off/.test(s.problem || '')) cut++; else assert.equal(s.problem, null)
    for (const [id, [r, n]] of known) { const e = s.get(id), last = maybe.get(id); assert.ok(e ? (e.seed === String(r) || e.n === last || e.seed !== undefined) && (e.n === n || e.n === last) : last === 0, 'entry ' + id + ' of round ' + round) }
    for (const { id } of s.list()) assert.ok(known.has(id) || maybe.get(id), 'nothing is there that nobody has written')
    for (const id of new Set([...known.keys(), ...maybe.keys()])) { const e = s.get(id); if (e) known.set(id, [round, e.n]); else known.delete(id) }      // from here on this counts
    await s.close(); assert.deepEqual(fs.readdirSync(dir).filter((f) => f.endsWith('.new')), [])
  }
  assert.ok(steps > 12 && known.size > 10, [steps, known.size].join()); console.log('# steps ' + steps + ', entries ' + known.size + ', cut lines ' + cut)
})

test('a wrong byte anywhere costs one line at most, and it is told and kept', async () => {
  const { dir } = await filled(40), whole = read(file(dir)), was = new Map(all(open(dir)).map((e) => [e.id, e])), luck = new Luck(5), ends = [...whole.keys()].filter((i) => whole[i] === 10)
  for (let i = 0; i < 250; i++) {
    const at = folder('flipped'), bytes = Buffer.from(whole), place = luck.below(bytes.length), line = ends.findIndex((e) => e >= place); bytes[place] ^= 1 << luck.below(8); fs.writeFileSync(file(at), bytes)
    const s = open(at), joined = whole[place] === 10, lost = [...was.keys()].filter((id) => !s.has(id))
    assert.ok(lost.length <= (joined ? 2 : 1), lost.length + ' lost'); for (const e of all(s)) assert.deepEqual(e, was.get(e.id), 'never a wrong entry')
    assert.match(s.problem, SENTENCE); assert.match(s.problem, joined ? /damaged|cut off/ : /damaged/); if (line === 0 && !joined) assert.equal(lost.length, 0, 'the first line'); await s.idle(); const kept = read(file(at, '.damaged')); assert.ok(kept.includes(bytes.subarray((ends[line - 1] ?? -1) + 1, place)), 'the damaged line is kept')
    const t = open(at); assert.deepEqual(t.list().map((e) => e.id), s.list().map((e) => e.id)); assert.equal(t.problem, null)
  }
})

test('foreign and strange files: nothing is thrown away, and nothing breaks', async () => {
  const at = async (contents) => { const dir = folder('foreign'); fs.writeFileSync(file(dir), contents); const s = open(dir), before = s.problem; s.put({ n: 1 }); await s.idle(); const t = open(dir); assert.equal(t.list().at(0).n, 1); await t.close(); return { dir, s, before, t } }
  let x = await at('This is\r\nno library.'); assert.match(x.before, /2 lines could not be read/); assert.equal(read(file(x.dir, '.damaged')).toString(), 'This is\r\nno library.\n')
  x = await at(Buffer.alloc(3e6)); assert.match(x.before, /cut off/); assert.equal(read(file(x.dir, '.damaged')).length, 3e6 + 1); x = await at(Buffer.concat([Buffer.alloc(40e6, 'y'), Buffer.from('\n{"crc":"00000000","gone":["a"]}\n')])); assert.match(x.before, /2 lines/); assert.equal(read(file(x.dir, '.damaged')).length, 40e6 + 1 + 32); assert.equal(x.t.count, 1)
  x = await at('\n\n[1]\n{"record":{"id":"../../x"}}\nnull\n'); assert.match(x.before, /3 lines/); x = await at(''); assert.equal(x.before, null)
  x = await at('{"record":{"id":{"toString":1}}}\n{"record":{"id":"a","n":5}}\n'); assert.match(x.before, /One line could not be read/, 'an id that cannot be turned into a text'); assert.equal(x.t.count, 2)
  // mended by hand: without the check sum a line is taken as it is, and gets a new one
  const { dir } = await filled(3), [head, one, two, three] = lines(file(dir)), mended = '{ "record": ' + JSON.stringify({ ...JSON.parse(two).record, n: 77 }) + ' }'; fs.writeFileSync(file(dir), [head, one, mended, three, ''].join('\n')); const s = open(dir)
  assert.deepEqual(all(s).map((e) => e.n), [2, 77, 0]); assert.equal(s.problem, null); await s.idle(); assert.ok(lines(file(dir)).slice(1).every((l) => /^\{"crc":"[0-9a-f]{8}",/.test(l))); assert.deepEqual(all(open(dir)).map((e) => e.n), [2, 77, 0])
})

test('a file of a newer version is left alone', async () => {
  const { dir } = await filled(3), text = lines(file(dir)).slice(1).join('\n') + '\n', sealed = (head) => '{"crc":"' + crc32(head).toString(16).padStart(8, '0') + '",' + head + '\n' + text, head = '"format":"eightmax-workbench-library","version":2,"store":"hands"}', other = '"format":"something-else","version":1,"store":"hands"}'
  for (const newer of ['{' + head + '\n' + text, sealed(head), sealed(other), '{' + head.replace(':2', ':{"toString":1}') + '\n' + text]) {
    fs.writeFileSync(file(dir), newer); const s = open(dir)
    assert.equal(s.count, 0); assert.match(s.problem, SENTENCE); assert.match(s.problem, /newer version/); for (const work of [() => s.put({ n: 1 }), () => s.remove(['a'])]) assert.throws(work, { name: 'UserError', code: 'library-newer' }); await s.close(); assert.equal(read(file(dir)).toString(), newer)
  }
})

test('another form of the list: all entries get the new one, and the file too', async () => {
  const { dir } = await filled(5, { short: (r) => ({ id: r.id, n: r.n }) }), o = { short: (r) => ({ id: r.id, letters: r.text.length }), form: 2 }, s = open(dir, o), short = s.list(), full = all(s); assert.ok(short.every((e) => e.letters > 5 && e.n === undefined)); assert.equal(s.problem, null)
  await s.idle(); assert.ok(lines(file(dir)).slice(1).every((l) => l.includes('"form":2'))); const t = open(dir, o); assert.deepEqual(t.list(), short); assert.deepEqual(all(t), full); assert.deepEqual(all(s), full)
})

test('a full disk: the entries stay in memory, the user is told, and later they are written after all', async () => {
  const { dir, s } = await filled(6), before = read(file(dir)); let changes = 0; const real = fs.promises.open
  /** Half of the text arrives, then the disk is full. */
  const full = () => async (f, mode) => { const h = await real(f, mode); if (mode === 'a' || mode === 'w') h.appendFile = async (bytes) => { await h.write(Buffer.from(bytes).subarray(0, Math.ceil(bytes.length * 0.6))); throw refused('ENOSPC') }; return h }
  const id = await instead(fs.promises, 'open', full, async () => { const id = s.put({ n: 6, text: 'later' }); s.change(s.list()[1].id, { n: 55 }); await s.flush(); assert.match(s.problem, SENTENCE); assert.match(s.problem, /could not be saved \(the disk is full\)/); assert.equal(s.count, 7); assert.equal(s.get(id).text, 'later'); assert.deepEqual(read(file(dir)), before, 'no half line stays'); await wait(60); return id })
  await until('it is written', () => !s.problem); assert.deepEqual(open(dir).list().map((e) => e.n), [6, 55, 4, 3, 2, 1, 0]); assert.equal(s.get(id).text, 'later'); assert.equal(s.log.length, 1, 'said once'); assert.equal(open(dir).problem, null)
  // also when even the half line cannot be taken back
  await instead(fs.promises, 'truncate', busy('EIO', 'ftruncate'), () => instead(fs.promises, 'open', full, async () => { s.put({ n: 7 }); await s.flush(); assert.ok(s.problem) })); await until('it is written', () => !s.problem); await s.close(); const t = open(dir, { changed: () => changes++ })      // closed, because Windows does not swap a file that somebody has open
  assert.deepEqual(t.list().map((e) => e.n), [7, 6, 55, 4, 3, 2, 1, 0]); assert.match(t.problem, /One line could not be read/, 'the half line is kept as damaged'); await t.idle(); all(t); assert.equal(open(dir).problem, null)
  // a disk that stays full: at some time nothing more is taken in
  const big = 'x'.repeat(9e6); await instead(fs.promises, 'open', full, async () => { let n = 0; assert.throws(() => { for (; n < 12; n++) t.put({ big }) }, { code: 'library-not-saved' }); assert.ok(n > 6 && n < 10, String(n)); assert.equal(t.remove([t.list()[0].id]), 1, 'what is not needed can be deleted all the same') })
})

test('a file that another program holds: while reading, writing and swapping', async () => {
  const { dir, s } = await filled(4)
  await instead(fs.promises, 'open', busy('EBUSY', 'open'), async () => { s.put({ n: 4 }); await s.flush(); assert.match(s.problem, /another program uses its file/) }); await until('saved', () => !s.problem); assert.equal(open(dir).count, 5)
  // at the start: nothing can be added until it was read, or the entries in it would be lost
  let changes = 0; const t = await instead(fs, 'openSync', () => () => { throw refused('EBUSY', 'open') }, async () => { const t = open(dir, { changed: () => changes++ }); assert.equal(t.count, 0); assert.match(t.problem, SENTENCE); assert.match(t.problem, /could not be opened \(another program/); assert.throws(() => t.put({ n: 5 }), { code: 'library-closed' }); await wait(50); assert.equal(t.log.length, 1); return t })
  await until('opened', () => t.count === 5); assert.equal(t.problem, null); assert.equal(changes, 1); t.put({ n: 5 }); await t.flush(); assert.equal(open(dir).count, 6)
  // a single entry
  const id = t.list()[2].id; t.get(id); await t.close(); await instead(fs, 'openSync', () => () => { throw refused('EACCES', 'open') }, () => assert.throws(() => t.get(id), (e) => e.code === 'library-read' && SENTENCE.test(e.message))); assert.equal(t.get(id).id, id)
})

test('changed or removed by another program while this one runs: told, and nothing wrong is shown', async () => {
  const { dir, s } = await filled(5), [a, b] = s.list(), text = read(file(dir)); s.get(a.id); await s.idle(); fs.writeFileSync(file(dir), Buffer.concat([Buffer.from('\n\n\n'), text]))
  assert.throws(() => s.get(b.id), { code: 'library-read' }); const id = s.put({ n: 5 }); await s.flush(); assert.match(s.problem, /changed by another program/); assert.equal(s.get(id).n, 5); assert.equal(open(dir).count, 6)
  fs.rmSync(file(dir)); const more = s.put({ n: 6 }); await s.flush(); assert.equal(s.get(more).n, 6); assert.deepEqual(open(dir).list().map((e) => e.n), [6]); await assert.doesNotReject(s.close())
})

test('the file is made smaller when more than half of it is out of date, and work goes on meanwhile', async () => {
  const dir = folder('tidy'), s = open(dir), text = 'x'.repeat(20000), ids = Array.from({ length: 60 }, (_, n) => s.put({ n, text })); await s.flush(); const full = fs.statSync(file(dir)).size
  for (const id of ids.slice(0, 50)) s.change(id, { round: 1 }); await s.idle(); assert.ok(fs.statSync(file(dir)).size > 1.8 * full, 'not yet worth a new file')
  const [first, second] = ids; s.change(first, { note: 'while' }); s.remove([second]); const added = s.put({ n: 'new' }); let during = 0; const real = fs.promises.open
  await instead(fs.promises, 'open', () => async (f, mode) => { const h = await real(f, mode); if (mode === 'w') { const add = h.appendFile.bind(h); h.appendFile = async (b) => { await add(b); during++; s.change(ids[2], { during }); s.remove([ids[3]]); s.put({ n: 'during ' + during }) } } return h }, async () => { for (const id of ids.slice(5, 45)) s.change(id, { round: 2 }); await s.idle() }); await s.idle(); assert.ok(fs.statSync(file(dir)).size < 1.2 * full, 'it is smaller')
  assert.ok(during > 1); const now = all(s); assert.equal(now.length, 60 + 1 + during - 2); assert.equal(s.get(first).note, 'while'); assert.equal(s.get(ids[2]).during, during); assert.equal(s.get(second), null); assert.equal(s.get(added).n, 'new'); assert.equal(s.problem, null)
  const t = open(dir); assert.deepEqual(all(t), now); assert.equal(t.problem, null); assert.deepEqual(t.list().map((e) => e.n).slice(-3), [4, 2, 0], 'the order stays'); assert.deepEqual(fs.readdirSync(dir), ['hands.jsonl']); assert.deepEqual(s.log, [])
})

test('the end of the program: what is waiting is written, and nothing is taken in that could not be saved any more', async () => {
  const { dir, s } = await filled(3, { saveMs: 60000 }), id = s.put({ n: 3 }), [, two] = s.list(), end = s.close()
  for (const work of [() => s.put({ n: 4 }), () => s.change(two.id, { n: 5 }), () => s.remove([two.id])]) assert.throws(work, (e) => e.name === 'UserError' && e.code === 'library-ending' && SENTENCE.test(e.message))
  await end; assert.throws(() => s.put({ n: 4 }), { code: 'library-ending' }); assert.deepEqual(s.list().map((e) => e.n), [3, 2, 1, 0]); const t = open(dir); assert.deepEqual(all(t), all(s)); assert.equal(t.get(id).n, 3); assert.equal(t.problem, null)
})

test('a file that cannot be swapped goes on as it is; a half written new one is removed at the next start', async () => {
  const dir = folder('swap'), s = open(dir), text = 'x'.repeat(30000), id = s.put({ text }); let tries = 0
  await instead(fs, 'renameSync', () => () => { tries++; throw refused('EPERM', 'rename') }, async () => { for (let i = 0; i < 90; i++) s.change(id, { i, text }); await s.flush(); await s.idle(); assert.equal(tries, 6) })
  assert.equal(s.problem, null, 'nothing is lost, so nobody has to know'); assert.match(s.log[0], /could not be written anew: EPERM/); assert.equal(s.get(id).i, 89); assert.deepEqual(fs.readdirSync(dir), ['hands.jsonl']); s.change(id, { i: 'last' }); await s.close(); assert.equal(tries, 6, 'not again at once')
  fs.writeFileSync(file(dir) + '.new', 'half'); const before = fs.statSync(file(dir)).size, t = open(dir); assert.equal(t.get(id).i, 'last'); await t.idle(); assert.ok(fs.statSync(file(dir)).size < before / 20); assert.equal(open(dir).get(id).i, 'last'); assert.deepEqual(fs.readdirSync(dir), ['hands.jsonl'])
})

test('the same as a plain list in memory, through many steps and new starts', async () => {
  for (const seed of [1, 2, 3]) {
    const dir = folder('model'), luck = new Luck(seed); let model = [], s = open(dir)
    for (let step = 0; step < 900; step++) {
      const what = luck.below(20), at = luck.below(model.length || 1), old = model[at], text = 'x'.repeat(luck.below(9) ? luck.below(300) : 90000)
      if (what < 7) { const id = s.put({ step, text }); model.push({ id, step, text }) } else if (what < 12 && old) { model[at] = { ...old, step, text }; assert.deepEqual(s.change(old.id, { step, text }), model[at]) } else if (what < 14 && old) { const gone = model.filter(() => luck.below(12) === 0).map((e) => e.id); assert.equal(s.remove(gone), gone.length); model = model.filter((e) => !gone.includes(e.id)) }
      else if (what === 14) await s.flush(); else if (what === 15) await wait(2); else if (what === 16) { await s.close(); s = open(dir) } else if (old) assert.deepEqual(s.get(old.id), old)
      assert.equal(s.count, model.length)
    }
    assert.deepEqual(all(s).reverse(), model); await s.close(); assert.deepEqual(all(open(dir)).reverse(), model); assert.equal(s.problem, null); assert.deepEqual(s.log, [])
  }
})
