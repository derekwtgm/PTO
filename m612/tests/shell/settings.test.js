'use strict'
// settings.json: kept, repaired field by field, and never half written. (Linux)
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { SERVICE, folder } = require('./helpers.js')
const { Settings } = require(path.join(SERVICE, 'settings.js')), { defaults, validateConfig } = require(path.join(SERVICE, 'session.js'))

const make = (content) => {
  const dir = folder('data'), log = [], file = path.join(dir, 'settings.json')
  if (content !== undefined) fs.writeFileSync(file, content)
  return { dir, file, log, open: () => new Settings({ dir, defaults, validateConfig, log: (t) => log.push(t) }) }
}
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'))

test('a first start uses the standard settings and writes nothing', () => {
  const m = make(), s = m.open()
  assert.deepEqual(s.view(), { last: { ...defaults }, showCards: true }); assert.equal(s.problem, null); assert.deepEqual(fs.readdirSync(m.dir), [])
})

test('settings survive a restart', async () => {
  const m = make(), s = m.open(), last = { ...defaults, tables: 7, mode: 'tournament', stackBB: 40, seed: 5 }
  await s.update({ last }); await s.update({ showCards: false })
  assert.deepEqual(m.open().view(), { last, showCards: false }); assert.deepEqual(fs.readdirSync(m.dir), ['settings.json'])
  s.view().last.tables = 1; assert.equal(s.view().last.tables, 7, 'a view is a copy')
})

test('many changes at once: the last one wins', async () => {
  const m = make(), s = m.open()
  for (let i = 1; i <= 10; i++) s.update({ last: { ...defaults, tables: i } })
  await s.flush(); assert.equal(read(m.file).last.tables, 10)
})

test('a damaged file is kept, the standard is used, and the user is told', async () => {
  for (const [what, content] of [['cut off', '{"v":1,"last":{"tables":'], ['empty', ''], ['zeros after a power cut', Buffer.alloc(200)], ['a list', '[1]'], ['a word', '"x"'], ['null', 'null'], ['random bytes', Buffer.from([255, 254, 0, 1, 2])]]) {
    const m = make(content), s = m.open()
    assert.deepEqual(s.view(), { last: { ...defaults }, showCards: true }, what)
    assert.match(s.problem.text, /damaged.*settings\.damaged\.json/); assert.ok(s.problem.fix)
    assert.deepEqual(fs.readdirSync(m.dir), ['settings.damaged.json'], what); assert.deepEqual(fs.readFileSync(path.join(m.dir, 'settings.damaged.json')), Buffer.from(content))
    await s.update({ showCards: false }); assert.equal(read(m.file).showCards, false); assert.equal(s.problem, null, 'solved by saving again')
  }
})

test('every field is judged alone', () => {
  const m = make(JSON.stringify({ v: 9, unknown: 1, showCards: 'yes', last: { tables: 99, mode: 'tournament', seats: 6, stackBB: 5, speed: 'warp', blinds: 'rising', payouts: 'top3', seed: 77, extra: '<script>', __proto__: { x: 1 } } })), s = m.open()
  assert.deepEqual(s.view(), { last: { ...defaults, mode: 'tournament', seats: 6, blinds: 'rising', payouts: 'top3', seed: 77 }, showCards: true })
  assert.match(s.problem.text, /standard value/); assert.match(m.log.join(), /showCards, tables, stackBB, speed|showCards.*tables/); assert.deepEqual(fs.readdirSync(m.dir), ['settings.json'])
  assert.deepEqual(make('{"last":5}').open().view().last, { ...defaults })
  assert.equal(make('\ufeff{"showCards":false}').open().view().showCards, false)
  // 5 BB is possible for practice hands, and the mode is looked at first wherever it stands in the file
  assert.equal(make('{"last":{"stackBB":5,"mode":"practice"}}').open().view().last.stackBB, 5)
  assert.equal(make('{"last":{"stackBB":5000,"mode":"practice"}}').open().problem, null)
})

test('when saving is not possible the program goes on and says so', async () => {
  const m = make(), s = m.open()
  fs.mkdirSync(m.file); fs.writeFileSync(path.join(m.file, 'x'), '')      // a folder in the way
  await s.update({ showCards: false })
  assert.equal(s.view().showCards, false); assert.match(s.problem.text, /could not be saved/); assert.deepEqual(fs.readdirSync(m.dir), ['settings.json'], 'no temporary file is left')
  fs.rmSync(m.file, { recursive: true }); await s.update({ showCards: true }); assert.equal(s.problem, null); assert.equal(read(m.file).showCards, true)
  const unreadable = make(); fs.mkdirSync(unreadable.file); assert.match(unreadable.open().problem.text, /could not be opened/)
})

test('a virus scanner holds the file for a moment, as on Windows', async (t) => {
  const m = make(), s = m.open(), real = fs.promises.rename; let refuse = 4, asked = 0
  t.mock.method(fs.promises, 'rename', (...a) => { asked++; return refuse-- > 0 ? Promise.reject(Object.assign(new Error('in use'), { code: 'EPERM' })) : real(...a) })
  await s.update({ showCards: false }); assert.equal(asked, 5); assert.equal(s.problem, null); assert.equal(read(m.file).showCards, false)
  refuse = Infinity; await s.update({ showCards: true }); assert.match(s.problem.text, /could not be saved/); assert.ok(asked < 20, 'it gives up'); assert.equal(read(m.file).showCards, false, 'the old settings are still there'); assert.deepEqual(fs.readdirSync(m.dir), ['settings.json'])
})

test('the file is always whole, also when the process dies while saving', async () => {
  const { spawn } = require('node:child_process'), m = make(JSON.stringify({ v: 1, showCards: true, last: { ...defaults } }))
  const code = `const {Settings}=require(${JSON.stringify(path.join(SERVICE, 'settings.js'))}),{defaults,validateConfig}=require(${JSON.stringify(path.join(SERVICE, 'session.js'))});
    const s=new Settings({dir:${JSON.stringify(m.dir)},defaults,validateConfig,log(){}});let i=0;(function go(){s.update({last:{...defaults,seed:++i}}).then(go)})()`
  for (let i = 0; i < 12; i++) {
    const child = spawn(process.execPath, ['-e', code]); await new Promise((r) => setTimeout(r, 90 + i * 13)); child.kill('SIGKILL'); await new Promise((r) => child.on('close', r))
    const s = m.open(); assert.equal(s.problem, null); assert.ok(read(m.file).last)
  }
  assert.ok(read(m.file).last.seed > 1, 'the child did save')
})
