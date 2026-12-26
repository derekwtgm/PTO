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
const { readFileSync } = fs, read = (f) => JSON.parse(readFileSync(f, 'utf8'))      // the real one, also while a test holds the file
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

test('nothing that stands in the file can stop the start', async (t) => {
  // what cannot be turned into a number or a text makes an error of every comparison
  const odd = [null, true, -1, 0.5, 'x', '', [], {}, { toString: 1 }, { toString: 1, valueOf: 1 }, [{ toString: 1 }], { length: 5 }, { toJSON: 1 }], places = (x, at = []) => Object.keys(x).flatMap((k) => [[...at, k], ...(x[k] !== null && typeof x[k] === 'object' ? places(x[k], [...at, k]) : [])]); let tried = 0
  const full = { v: 2, last: { ...defaults, ...OWN, players: ['solver', 'wild', '5.40', 'learned'] }, showCards: false, profiles: [{ name: 'A', config: { ...defaults, mode: 'practice', stage: { prizes: [50, 30], others: [{ players: 3, stackBB: 20 }] } } }], news: { solver: '5.41', kept: 'settings.newer-2026-01-01.json' } }
  { const { last, profiles } = make(JSON.stringify(full)).open().view(); assert.deepEqual([last, profiles], [full.last, full.profiles]) }
  for (const at of places(full)) for (const x of odd) {
    const file = structuredClone(full), last = at.at(-1); at.slice(0, -1).reduce((o, k) => o[k], file)[last] = x
    const m = make(JSON.stringify(file)), what = at.join('.') + ' = ' + JSON.stringify(x), s = m.open(), all = [s.view().last, ...s.view().profiles.map((p) => p.config)]; await s.flush(); tried++
    assert.deepEqual(all.map(validateConfig), all, what); assert.ok(!fs.existsSync(path.join(m.dir, 'settings.damaged.json')), what + ': the rest of the file is still good')
  }
  assert.ok(tried > 500, String(tried)); assert.equal(make('{"v":{"toString":1},"last":{"tables":4}}').open().view().last.tables, 4)
  // when something fails that nobody has thought of, the file counts as damaged
  const m = make(JSON.stringify(full)); t.mock.method(Settings.prototype, 'recall', () => { throw new TypeError('nobody has thought of this') }); const s = m.open(); assert.deepEqual(s.view(), view())
  assert.match(s.problem.text, /damaged.*settings\.damaged\.json/); assert.deepEqual(read(path.join(m.dir, 'settings.damaged.json')), full); assert.match(m.log[0], /^settings\.json could not be taken over: TypeError: nobody has thought of this/)
})

test('the settings of 6.12 are taken over without a problem, and the user is told about the new solver', async () => {
  // every kind of file that 6.12 has written: the fields it had, with the limits it had
  for (const last of [{ tables: 4, mode: 'practice', seats: 8, stackBB: 25, speed: 'normal', blinds: 'fixed', payouts: 'winner', seed: null }, { tables: 10, mode: 'tournament', seats: 6, stackBB: 1000, speed: 'max', blinds: 'rising', payouts: 'top3', seed: 4294967295 }, { tables: 1, mode: 'practice', seats: 6, stackBB: 10000, speed: 'relaxed', blinds: 'rising', payouts: 'top3', seed: 1 }]) {
    const m = make(JSON.stringify({ v: 1, last, showCards: false }, null, 2)), s = m.open(); assert.match(s.notice, /new solver 5\.41/); assert.deepEqual(s.view(), view(last, { showCards: false, notice: s.notice })); assert.equal(s.problem, null); assert.deepEqual(m.log, [])
    await s.flush(); assert.equal(read(m.file).v, 2); assert.deepEqual(m.open().view(), s.view(), 'and they stay when they are saved in the new form')
  }
})

test('what is told about the settings is told again after a restart, until a game was started', async () => {
  const m = make(JSON.stringify({ last: { tables: 4, seats: 6, solver: '5.40' } })), first = m.open(), { notice } = first; await first.flush(); assert.match(notice, /^The table settings now use the new solver 5\.41\./)
  // nothing of this is a start of a game
  for (const change of [(s) => s.update({ showCards: false }), (s) => s.saveProfile('Evening', {}), (s) => s.update({ speed: 'max' }), (s) => s.deleteProfile('evening')]) { const s = m.open(); assert.equal(s.notice, notice); assert.equal(s.problem, null); await change(s); assert.equal(s.notice, notice) }
  const s = m.open(); assert.deepEqual([s.notice, s.view().last.speed, s.view().last.tables], [notice, 'max', 4]); await s.update({ last: s.view().last }); assert.equal(s.notice, null)
  assert.equal(m.open().notice, null, 'and then never again'); assert.deepEqual(Object.keys(read(m.file)), ['v', 'last', 'showCards', 'profiles'])
  // what stands in the file is told only when it is true
  for (const [news, more = {}] of [[{ solver: '5.41' }, { solver: '5.40' }], [{ solver: '5.99' }], [{ solver: true }], [{ kept: 'settings.newer-2026-01-01.json' }], [{ kept: '../settings.json' }], [{ kept: 'settings.json' }], [{ kept: 7 }], [7], ['solver'], [null]]) { const x = make(JSON.stringify({ v: 2, last: { ...defaults, ...more }, news })).open(); assert.deepEqual([x.notice, x.problem], [null, null], JSON.stringify(news)) }
})

// ------------------------------------------------------------------ a file that another program holds

/** Another program holds the file. open: so many times it cannot be opened. move: so many times it cannot be renamed. swap: so many times the new file cannot take its place. */
function held(t, file, { open = 0, move = 0, swap = 0 }) {
  const left = { open, move, swap }, { readFile, rename } = fs.promises, no = (what, code) => { if (left[what] > 0) { left[what]--; throw Object.assign(new Error('in use'), { code }) } }
  t.mock.method(fs, 'readFileSync', (f, ...o) => { if (f === file) no('open', 'EBUSY'); return readFileSync(f, ...o) }); t.mock.method(fs.promises, 'readFile', async (f, ...o) => { if (f === file) no('open', 'EBUSY'); return readFile(f, ...o) })
  t.mock.method(fs.promises, 'rename', async (from, to) => { if (from === file) no('move', 'EPERM'); else if (to === file && from.endsWith('.new')) no('swap', 'EACCES'); return rename(from, to) })
  return left
}
const NAMES = [{ name: 'Sunday cup', config: validateConfig({ tables: 4, mode: 'tournament' }) }, { name: 'Cash 100', config: validateConfig({ mode: 'cash', tables: 2 }) }]
const SAVED = { v: 2, last: validateConfig({ tables: 4, seats: 6 }), showCards: false, profiles: NAMES }, TEXT = JSON.stringify(SAVED), now = new Date(), TODAY = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
const listed = (s) => s.view().profiles.map((p) => p.name)

test('a file that is held for a moment at the start is read a little later, and nothing is told', (t) => {
  const m = make(TEXT), left = held(t, m.file, { open: 5 }), began = performance.now(), s = m.open(); assert.deepEqual(s.view(), view(SAVED.last, { showCards: false, profiles: NAMES })); assert.deepEqual([left.open, s.problem, m.log], [0, null, []]); assert.ok(performance.now() - began >= 890, 'with the same pauses as for writing')
})

test('a file that could not be opened at the start is read again before it would be replaced, and the changes of the user come on top', async (t) => {
  const start = validateConfig({ mode: 'cash', tables: 1 }), more = { name: 'New', config: validateConfig({ seats: 3 }) }, whole = { last: SAVED.last, showCards: false, profiles: NAMES }
  for (const [what, change, wanted] of [['a game is started', (s) => s.update({ last: start }), { ...whole, last: start }], ['another speed', (s) => s.update({ speed: 'relaxed' }), { ...whole, last: { ...SAVED.last, speed: 'relaxed' } }], ['the switch for the cards', (s) => s.update({ showCards: true }), { ...whole, showCards: true }],
    ['a name', (s) => s.saveProfile('New', { seats: 3 }), { ...whole, profiles: [...NAMES, more] }], ['a name that is there', (s) => s.saveProfile('sunday CUP', { seats: 3 }), { ...whole, profiles: [NAMES[1], { ...more, name: 'sunday CUP' }] }],
    ['a name that is deleted again, and several things at once', async (s) => { const both = [s.saveProfile('New', { seats: 3 }), s.deleteProfile('new'), s.update({ last: start }), s.update({ speed: 'max' })]; assert.deepEqual([s.view().last.speed, listed(s)], ['max', []], 'seen at once'); await Promise.all(both) }, { ...whole, last: { ...start, speed: 'max' } }]]) {
    const m = make(TEXT), left = held(t, m.file, { open: 6 }), s = m.open(); assert.deepEqual(s.view(), view(), what); assert.equal(left.open, 0)
    assert.equal(s.problem.text, 'The saved settings could not be opened, so the standard settings are used.'); assert.match(s.problem.fix, /^The file was not changed, and it is read again before anything is saved\./); assert.equal(readFileSync(m.file, 'utf8'), TEXT)
    left.open = 2; await change(s); assert.equal(left.open, 0); assert.deepEqual(s.view(), { ...wanted, notice: null }, what); assert.equal(s.problem, null); assert.deepEqual(read(m.file), { v: 2, ...wanted }, what); assert.deepEqual(fs.readdirSync(m.dir), ['settings.json']); assert.deepEqual(m.open().view(), s.view())
    assert.deepEqual(m.log, ['The settings could not be opened: EBUSY', 'The settings could be opened now'])
  }
})

test('a file that cannot be opened at all is kept under another name, and the user is told where', async (t) => {
  const m = make(TEXT), left = held(t, m.file, { open: Infinity, move: 2 }), name = 'settings.not-opened-' + TODAY; let s = m.open(); fs.writeFileSync(path.join(m.dir, name + '.json'), 'of this morning')
  await s.update({ last: { ...defaults, tables: 9 } }); assert.deepEqual(fs.readdirSync(m.dir).sort(), ['settings.json', name + '-2.json', name + '.json'].sort()); assert.equal(readFileSync(path.join(m.dir, name + '-2.json'), 'utf8'), TEXT); assert.equal(readFileSync(path.join(m.dir, name + '.json'), 'utf8'), 'of this morning')
  assert.equal(s.problem, null); assert.deepEqual([read(m.file).last.tables, read(m.file).profiles], [9, []])
  const told = 'The file with your earlier settings could not be opened, so a new one was begun. The old file was kept as ' + path.join(m.dir, name + '-2.json') + '. To use it again, close this program, delete settings.json in the same folder and give the old file this name.'
  assert.equal(s.notice, told, 'although this very game was started'); left.open = 0; s = m.open(); assert.deepEqual([s.notice, s.problem], [told, null], 'also after a restart'); await s.update({ showCards: false }); assert.equal(s.notice, told)
  // the advice works
  fs.rmSync(m.file); fs.renameSync(path.join(m.dir, name + '-2.json'), m.file); assert.deepEqual(listed(m.open()), ['Sunday cup', 'Cash 100'])
  s = make(TEXT); left.open = 0; const other = s.open(); other.news = { kept: name + '.json' }; await other.update({ last: SAVED.last }); assert.equal(other.notice, null); assert.equal(read(s.file).news, undefined, 'until the next game')
})

test('a file that can neither be opened nor moved is never written over; what the user has changed is saved as soon as it is possible', async (t) => {
  const m = make(TEXT), left = held(t, m.file, { open: Infinity, move: Infinity }), s = m.open(), start = validateConfig({ tables: 7 }), untouched = () => { assert.equal(readFileSync(m.file, 'utf8'), TEXT); assert.deepEqual(fs.readdirSync(m.dir), ['settings.json']) }
  await s.update({ last: start }); untouched(); assert.equal(s.problem.text, 'Your settings could not be saved, because the file settings.json is protected or used by another program.'); assert.match(s.problem.fix, /tries to save again at your next change\. Until then the file stays as it is\.$/); assert.equal(s.notice, null)
  await assert.rejects(s.saveProfile('New', {}), { code: 'not-saved', message: /is protected or used by another program\. Close other programs/ }); untouched(); assert.deepEqual([listed(s), s.view().last.tables], [['New'], 7], 'they can be used until the program ends')
  Object.assign(left, { open: 1, move: 0 }); await s.update({ showCards: true }); assert.deepEqual(s.view(), view(start, { profiles: [...NAMES, { name: 'New', config: { ...defaults } }] })); assert.equal(s.problem, null); assert.deepEqual(m.open().view(), s.view()); assert.deepEqual(fs.readdirSync(m.dir), ['settings.json'])
})

test('what is found when the file is read again is told too', async (t) => {
  const again = async (text, change = (s) => s.update({ showCards: true })) => { const m = make(TEXT), left = held(t, m.file, { open: 6 }), s = m.open(); assert.equal(left.open, 0); if (text === null) fs.rmSync(m.file); else fs.writeFileSync(m.file, typeof text === 'string' ? text : JSON.stringify(text)); const e = await change(s).then(() => null, (x) => x); return { m, s, e } }
  const gone = await again(null); assert.deepEqual([gone.s.problem, gone.s.notice, read(gone.m.file).profiles], [null, null, []])
  const damaged = await again('{"v":2,"la'); assert.match(damaged.s.problem.text, /damaged.*settings\.damaged\.json/); assert.equal(readFileSync(path.join(damaged.m.dir, 'settings.damaged.json'), 'utf8'), '{"v":2,"la'); assert.equal(read(damaged.m.file).showCards, true); await damaged.s.update({}); assert.equal(damaged.s.problem, null)
  const partly = await again({ ...SAVED, profiles: [null, NAMES[0]] }); assert.match(partly.s.problem.text, /^Some of the settings that you saved with a name were damaged/); assert.deepEqual(listed(partly.s), ['Sunday cup'])
  const newer = await again({ ...SAVED, v: 3, later: 1 }); assert.match(newer.s.problem.text, /newer version of the program/); assert.match(newer.s.notice, /settings\.newer-/); assert.deepEqual(read(path.join(newer.m.dir, 'settings.newer-' + TODAY + '.json')), { ...SAVED, v: 3, later: 1 }); assert.deepEqual(listed(newer.s), ['Sunday cup', 'Cash 100'])
  const older = await again({ last: { tables: 3, solver: '5.40' } }); assert.deepEqual([older.s.view().last.solver, older.s.view().last.tables, read(older.m.file).v], ['5.41', 3, 2]); assert.match(older.s.notice, /new solver 5\.41/)
  // there is no room for one more name: this could not be seen before
  const full = { ...SAVED, profiles: Array.from({ length: 30 }, (_, i) => ({ name: 'N' + i, config: SAVED.last })) }, { s, e, m } = await again(full, (x) => x.saveProfile('One more', {})); assert.deepEqual([e.code, listed(s).length, listed(s).at(-1), read(m.file).profiles.length], ['too-many', 30, 'N29', 30])
})

test('when the new file cannot take the place of the old one, the old one comes back', async (t) => {
  const m = make(TEXT), left = held(t, m.file, { open: Infinity, swap: 6 }), s = m.open(); await s.update({ showCards: true }); assert.equal(left.swap, 0); assert.match(s.problem.text, /could not be saved/); assert.equal(readFileSync(m.file, 'utf8'), TEXT); assert.deepEqual([fs.readdirSync(m.dir), s.notice], [['settings.json'], null])
  await s.update({}); assert.deepEqual(fs.readdirSync(m.dir).sort(), ['settings.json', 'settings.not-opened-' + TODAY + '.json']); assert.match(s.notice, /not-opened/); assert.equal(s.problem, null)
})

test('settings that a newer version has saved are not called damaged, and their file is kept before the first writing', async (t) => {
  const later = { ...SAVED, v: 3, last: { ...SAVED.last, solver: '5.42', colour: 'blue' }, theme: 'dark', profiles: [{ name: 'Late', config: { ...SAVED.last, solver: '5.42' } }, ...NAMES], news: { solver: '5.41' } }, text = JSON.stringify(later), m = make(text), name = 'settings.newer-' + TODAY + '.json'; let s = m.open()
  for (let i = 0; i < 2; i++) { s = m.open(); assert.equal(s.problem.text, 'Your settings were saved by a newer version of the program. What this version does not know got its standard value or was left out.'); assert.match(s.problem.fix, /before you press Start\. The file is kept under another name before this version saves anything/); assert.deepEqual(s.view(), view(SAVED.last, { showCards: false, profiles: NAMES })); await s.flush(); assert.equal(readFileSync(m.file, 'utf8'), text); assert.deepEqual(fs.readdirSync(m.dir), ['settings.json'], 'looking at it changes nothing') }
  const left = held(t, m.file, { move: 6 }); await s.update({ last: SAVED.last }); assert.equal(left.move, 0); assert.match(s.problem.text, /could not be saved/); assert.equal(readFileSync(m.file, 'utf8'), text, 'not written over before the other file is there')
  await s.update({ last: SAVED.last }); assert.equal(s.problem, null); assert.equal(readFileSync(path.join(m.dir, name), 'utf8'), text); assert.deepEqual(read(m.file), { ...SAVED, news: { kept: name } })
  assert.equal(s.notice, 'Your earlier settings were saved by a newer version of the program, and this version does not use what it does not know. The old file was kept as ' + path.join(m.dir, name) + '. To use it again with the newer version, close this program, delete settings.json in the same folder and give the old file this name.')
  s = m.open(); assert.match(s.notice, /newer version/); assert.equal(s.problem, null); await s.update({ last: SAVED.last }); assert.equal(s.notice, null); assert.deepEqual(fs.readdirSync(m.dir).sort(), ['settings.json', name], 'one copy is enough')
  // it is told also when this version understands everything in it, and an own file is never called newer
  assert.match(make(JSON.stringify({ ...SAVED, v: 3 })).open().problem.text, /newer version/); for (const v of [2, 1, undefined, null, 'x', '1', true, {}]) assert.equal(make(JSON.stringify({ ...SAVED, v })).open().problem, null, String(v))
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
    const s=new Settings({dir:${JSON.stringify(m.dir)},defaults,validateConfig,log(){}});let i=0;(function go(){s.update({last:{...defaults,seed:++i}}).then(()=>{if(i===2)process.stdout.write('saving');go()})})()`
  for (let i = 0; i < 12; i++) {
    const child = spawn(process.execPath, ['-e', code]), done = new Promise((r) => child.on('close', r)); await Promise.race([done, new Promise((r) => child.stdout.once('data', r))]); await new Promise((r) => setTimeout(r, i * 7)); child.kill('SIGKILL'); await done      // how long it needs to start depends on the PC
    const s = m.open(); assert.equal(s.problem, null); assert.ok(read(m.file).last)
  }
  assert.ok(read(m.file).last.seed > 1, 'the child did save')
})
