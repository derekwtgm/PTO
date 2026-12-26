'use strict'
// settings.json: kept, repaired field by field, and never half written. (Linux)
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { SERVICE, folder } = require('./helpers.js')
const { Settings, patiently } = require(path.join(SERVICE, 'settings.js')), { defaults, validateConfig } = require(path.join(SERVICE, 'session.js'))

const make = (content) => {
  const dir = folder('data'), log = [], file = path.join(dir, 'settings.json')
  if (content !== undefined) fs.writeFileSync(file, content)
  return { dir, file, log, open: () => new Settings({ dir, defaults, validateConfig, log: (t) => log.push(t) }) }
}
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'))
const view = (last, more = {}) => ({ last: { ...defaults, ...last }, showCards: true, profiles: [], notice: null, ...more })
const OWN = { tables: 3, mode: 'tournament', seats: 4, stackBB: 20, stacks: [20, 30.5, 40, 50], ante: 'each', blinds: 'own', levels: [{ sb: 50, bb: 100, ante: 10, hands: 9 }, { sb: 100, bb: 200, ante: 0, hands: 20 }], payouts: 'own', prizes: [60, 30, 10], seed: 9 }      // fields that need each other

test('a first start uses the standard settings and writes nothing', () => {
  const m = make(), s = m.open()
  assert.deepEqual(s.view(), view()); assert.equal(s.problem, null); assert.deepEqual(fs.readdirSync(m.dir), [])
})

test('settings survive a restart', async () => {
  const m = make(), s = m.open(), last = { ...defaults, tables: 7, mode: 'tournament', stackBB: 40, seed: 5 }
  await s.update({ last }); await s.update({ showCards: false })
  assert.deepEqual(m.open().view(), view(last, { showCards: false })); assert.deepEqual(fs.readdirSync(m.dir), ['settings.json'])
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
    assert.deepEqual(s.view(), view(), what)
    assert.match(s.problem.text, /damaged.*settings\.damaged\.json/); assert.ok(s.problem.fix)
    assert.deepEqual(fs.readdirSync(m.dir), ['settings.damaged.json'], what); assert.deepEqual(fs.readFileSync(path.join(m.dir, 'settings.damaged.json')), Buffer.from(content))
    await s.update({ showCards: false }); assert.equal(read(m.file).showCards, false); assert.equal(s.problem, null, 'solved by saving again')
  }
})

test('every field is judged alone', () => {
  const m = make(JSON.stringify({ v: 9, unknown: 1, showCards: 'yes', last: { tables: 99, mode: 'tournament', seats: 6, stackBB: 5, speed: 'warp', blinds: 'rising', payouts: 'top3', seed: 77, extra: '<script>', __proto__: { x: 1 } } })), s = m.open()
  assert.deepEqual(s.view(), view({ mode: 'tournament', seats: 6, blinds: 'rising', payouts: 'top3', seed: 77 }))
  assert.match(s.problem.text, /standard value/); assert.match(m.log.join(), /showCards, tables, stackBB, speed|showCards.*tables/); assert.deepEqual(fs.readdirSync(m.dir), ['settings.json'])
  assert.deepEqual(make('{"last":5}').open().view().last, { ...defaults })
  assert.equal(make('\ufeff{"showCards":false}').open().view().showCards, false)
  // 5 BB is possible for practice hands, and the mode is looked at first wherever it stands in the file
  assert.equal(make('{"last":{"stackBB":5,"mode":"practice"}}').open().view().last.stackBB, 5)
  assert.equal(make('{"last":{"stackBB":5000,"mode":"practice"}}').open().problem, null)
})

test('the settings of 6.12 are taken over without a problem, and the user is told about the new solver', async () => {
  // every kind of file that 6.12 has written: the fields it had, with the limits it had
  for (const last of [{ tables: 4, mode: 'practice', seats: 8, stackBB: 25, speed: 'normal', blinds: 'fixed', payouts: 'winner', seed: null }, { tables: 10, mode: 'tournament', seats: 6, stackBB: 1000, speed: 'max', blinds: 'rising', payouts: 'top3', seed: 4294967295 }, { tables: 1, mode: 'practice', seats: 6, stackBB: 10000, speed: 'relaxed', blinds: 'rising', payouts: 'top3', seed: 1 }]) {
    const m = make(JSON.stringify({ v: 1, last, showCards: false }, null, 2)), s = m.open(); assert.match(s.notice, /new solver 5\.41/); assert.deepEqual(s.view(), view(last, { showCards: false, notice: s.notice })); assert.equal(s.problem, null); assert.deepEqual(m.log, [])
    await s.flush(); assert.equal(read(m.file).v, 2); assert.deepEqual(m.open().view(), view(last, { showCards: false }), 'and they stay when they are saved in the new form')
  }
})

test('fields that need each other come back together, and a wrong one takes only what depends on it with it', async () => {
  const m = make(), s = m.open(); await s.update({ last: validateConfig(OWN) }); assert.deepEqual(m.open().view(), view(validateConfig(OWN))); assert.equal(m.open().problem, null)
  const back = (last) => { const x = make(JSON.stringify({ v: 2, last })), o = x.open(); return [o.view().last, (/value: (.*)/.exec(x.log.join()) || [])[1]] }, { levels, prizes, ...rest } = OWN
  assert.deepEqual(back({ ...OWN, levels: 'x' }), [validateConfig({ ...rest, prizes, blinds: 'fixed' }), 'levels, blinds']); assert.deepEqual(back({ ...OWN, prizes: [50] }), [validateConfig({ ...rest, levels, payouts: 'winner' }), 'prizes, payouts'])
  assert.deepEqual(back({ ...OWN, seats: 9 }), [validateConfig({ ...OWN, seats: 8, stacks: null }), 'seats, stacks']); assert.deepEqual(back({ ...OWN, mode: 'x', rake: -1 }), [validateConfig({ ...OWN, mode: 'practice' }), 'mode, rake'])
  // a whole that is allowed is taken as a whole, also when no field of it would be allowed alone
  const together = (c) => { if ((c.seats === 3) !== (c.tables === 2)) throw new Error('only together'); return { ...c } }, w = make(JSON.stringify({ last: { ...defaults, seats: 3, tables: 2 } })), o = new Settings({ dir: w.dir, defaults, validateConfig: together, log: (t) => w.log.push(t) }); assert.deepEqual([o.view().last.seats, o.view().last.tables, o.problem, w.log], [3, 2, null, []])
})

test('settings with a name: saved, replaced, deleted, and there again after a restart', async () => {
  const m = make(), s = m.open(), cash = validateConfig({ mode: 'cash', stackBB: 100, you: true, tables: 1 }), names = () => s.view().profiles.map((p) => p.name)
  await s.saveProfile('  My evening game ', { mode: 'cash', stackBB: 100, you: true, tables: 1 }); await s.saveProfile('Übung 2', OWN)
  assert.deepEqual(s.view().profiles, [{ name: 'My evening game', config: cash }, { name: 'Übung 2', config: validateConfig(OWN) }]); assert.deepEqual(s.view().last, { ...defaults }, 'the last settings are something else'); assert.deepEqual(m.open().view(), s.view()); assert.equal(m.open().problem, null)
  await s.saveProfile('MY EVENING GAME', { seats: 3 }); assert.deepEqual(names(), ['Übung 2', 'MY EVENING GAME']); assert.equal(s.view().profiles[1].config.seats, 3); await s.saveProfile('u\u0308bung 2', { seats: 5 }); assert.deepEqual(names(), ['MY EVENING GAME', 'u\u0308bung 2'], 'the same letters, typed in another way')
  s.view().profiles.pop(); assert.equal(names().length, 2, 'a view is a copy')
  await s.deleteProfile(' my evening GAME '); assert.deepEqual(m.open().view().profiles.map((p) => p.name), ['u\u0308bung 2']); assert.deepEqual(fs.readdirSync(m.dir), ['settings.json'])
  for (const name of ['my evening game', 'x', '', undefined, null, 7, {}, ['u\u0308bung 2'], '__proto__']) assert.throws(() => s.deleteProfile(name), { code: 'no-profile', message: 'These settings do not exist any more.' })
  await Promise.all(Array.from({ length: 12 }, () => s.saveProfile('Twice', {}))); assert.deepEqual(m.open().view().profiles.map((p) => p.name), ['u\u0308bung 2', 'Twice'], 'a double click')
})

test('names and settings that cannot be saved are refused with a sentence, and nothing changes', async () => {
  const m = make(), s = m.open(); await s.saveProfile('One', {}); const before = fs.readFileSync(m.file, 'utf8'), refused = (name, config, code, text) => assert.throws(() => s.saveProfile(name, config), (e) => { assert.equal(e.name, 'UserError'); assert.equal(e.code, code); assert.match(e.message, text); return true })
  for (const name of ['', '   ', 'x'.repeat(41), 'two\nlines', 'a\u0000b', undefined, null, 7, {}, ['One'], true]) refused(name, {}, 'bad-name', /^Give the settings a name with 1 to 40 characters\.$/)
  refused('Two', { tables: 11 }, 'bad-setting', /between 1 and 10 tables/); refused('Two', 'x', 'bad-setting', /choose them again/); refused('One', { seats: 1 }, 'bad-setting', /players/)
  assert.equal(fs.readFileSync(m.file, 'utf8'), before); assert.equal(s.view().profiles.length, 1)
  await s.saveProfile('x'.repeat(40), {}); await s.saveProfile('\u{1f0a1}'.repeat(40), {}); await s.saveProfile('<b>"&\'</b> \\ ../../x', {}); assert.equal(m.open().view().profiles.length, 4)
  for (let i = 5; i <= 30; i++) await s.saveProfile('Number ' + i, { seats: 2 + i % 7 }); refused('Number 31', {}, 'too-many', /^There is room for 30 saved settings\. Delete one/); await s.saveProfile('number 30', { seats: 2 }); assert.equal(s.view().profiles.length, 30); assert.equal(m.open().view().profiles.length, 30)
  await s.deleteProfile('Number 9'); await s.saveProfile('Number 31', {}); assert.equal(m.open().view().profiles.at(-1).name, 'Number 31')
})

test('damaged settings with a name are left out and told, and everything else stays', async () => {
  const good = [{ name: 'A', config: { seats: 3 } }, { name: 'B', config: {} }], load = (profiles, last = { seats: 5 }) => { const m = make(JSON.stringify({ v: 2, last, showCards: false, profiles })); return { m, s: m.open() } }
  const wrong = [null, 7, 'x', [], {}, { name: 'C' }, { config: {} }, { name: '', config: {} }, { name: ' C', config: {} }, { name: 'x'.repeat(41), config: {} }, { name: 'C', config: { seats: 77 } }, { name: 'C', config: [] }, { name: 'C', config: null }, { name: 'a', config: {} }, { name: { toString: 'x' }, config: {} }]
  for (const p of wrong) { const { m, s } = load([good[0], p, good[1]]); assert.deepEqual(s.view(), view({ seats: 5 }, { showCards: false, profiles: [{ name: 'A', config: { ...defaults, seats: 3 } }, { name: 'B', config: { ...defaults } }] }), JSON.stringify(p)); assert.match(s.problem.text, /^Some of the settings that you saved with a name were damaged/); assert.match(s.problem.fix, /save those settings again\.$/); assert.match(m.log.join(), /left out: 1$/) }
  for (const p of [5, 'x', {}, null]) { const { s } = load(p); assert.deepEqual(s.view().profiles, []); assert.ok(s.problem); assert.equal(s.view().last.seats, 5) }
  const many = load(Array.from({ length: 34 }, (_, i) => ({ name: 'N' + i, config: {} }))); assert.equal(many.s.view().profiles.length, 30); assert.match(many.m.log.join(), /left out: 4/)
  const both = load([null], { seats: 99 }).s; assert.match(both.problem.text, /standard value again\. Some of the settings/); await both.saveProfile('New', {}); assert.equal(both.problem, null, 'solved by saving again')
})

test('whoever saves settings with a name is told when the disk does not take them', async () => {
  const m = make(), s = m.open(); fs.mkdirSync(m.file); fs.writeFileSync(path.join(m.file, 'x'), '')
  await assert.rejects(s.saveProfile('One', {}), { code: 'not-saved', message: /could not be saved\. Check that the disk is not full\./ }); assert.equal(s.view().profiles.length, 1, 'it can be used until the program ends')
  fs.rmSync(m.file, { recursive: true }); await s.saveProfile('One', {}); assert.equal(s.problem, null); assert.equal(m.open().view().profiles.length, 1)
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

test('only what a moment can solve is tried again', async () => {
  const tries = async (code, good) => { let n = 0; const r = await patiently(async () => { if (++n === good) return 'done'; throw Object.assign(new Error('no'), { code }) }).catch((e) => e.code); return [r, n] }
  for (const code of ['EBUSY', 'EPERM', 'EACCES']) assert.deepEqual(await tries(code, 3), ['done', 3]); assert.deepEqual(await tries('EBUSY', 99), ['EBUSY', 6]); for (const code of ['ENOSPC', 'ENOENT', undefined]) assert.deepEqual(await tries(code, 2), [code, 1])
})

test('the new file is on the disk before it takes the place of the old one', async (t) => {
  const m = make(), s = m.open(), steps = [], { open, rename } = fs.promises
  t.mock.method(fs.promises, 'open', async (...a) => { const h = await open(...a); for (const k of ['writeFile', 'sync', 'close']) { const real = h[k].bind(h); h[k] = async (...b) => { const r = await real(...b); steps.push(k); return r } } return h }); t.mock.method(fs.promises, 'rename', async (...a) => { steps.push('rename'); return rename(...a) })
  await s.update({}); assert.deepEqual(steps, ['writeFile', 'sync', 'close', 'rename'])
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
