'use strict'
// Saved games: written while tables play, listed, continued, deleted; damaged and foreign files; names that are no names. The tables,
// their states and the session are the real ones, only the solver is a stand-in. (Linux)
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { SERVICE, folder, until, wait } = require('./helpers.js'), { StandIn } = require('../core/hands.js'), { Saves, isId } = require(path.join(SERVICE, 'saves.js')), { Session } = require(path.join(SERVICE, 'session.js')), { History, nameOf } = require(path.join(SERVICE, 'history.js'))

const START = Date.parse('2026-12-24T10:00:00Z'), CASH = { mode: 'cash', tables: 2, seats: 6, stackBB: 50, speed: 'max', seed: 77 }, CUP = { mode: 'tournament', tables: 3, seats: 8, stackBB: 30, blinds: 'turbo', payouts: 'top3', speed: 'max', seed: 99 }
const name = (n) => nameOf({ startedAt: START + n * 1000, id: String(n).padStart(8, '0') }), sentence = /^[A-Z][^{}]*\.$/, plain = (x) => JSON.parse(JSON.stringify(x))
const files = (dir) => fs.readdirSync(dir).sort()
/** A session with its saved games, put together as main.js does it. */
function table(dir, o = {}) {
  const log = [], history = new History({ keep: { decisions: 20000, hands: 20000, events: 100 } }), session = new Session({ solver: new StandIn(o), history }), saves = new Saves({ dir, log: (t) => log.push(t), take: () => session.saved(), busy: () => session.view().session.can.stop, before: () => history.flush(), gapMs: o.gapMs, againMs: o.againMs })
  session.on('hand', () => { if (session.playing) saves.touch(); else saves.flush() }); session.on('change', () => { if (!session.playing) saves.flush() }); open.push(session)
  return { log, history, session, saves, hands: () => session.view().session.totals.hands,
    start(config) { session.start(config); saves.begin(nameOf(session.view().session)) }, async go(id) { const saved = await saves.open(id); session.start(saved.config, saved); saves.begin(id) },
    async until(n) { await until(n + ' hands', () => this.hands() >= n, 20000, 1) } }
}
const open = []; test.after(() => { for (const s of open) s.emergency('test') })
/** Some saved games on the disk, the number says which is older. */
async function saved(dir, numbers, { config = CASH, hands = 2 } = {}) {
  const t = table(folder('one')); t.start(config); await t.until(hands); t.session.stop(); const game = t.session.saved(), text = []
  fs.mkdirSync(dir, { recursive: true })
  for (const n of numbers) { const s = new Saves({ dir, log() {}, take: () => ({ ...game, hands: n }), busy: () => true }); s.begin(name(n)); s.touch(); await s.flush(); text.push(fs.readFileSync(path.join(dir, name(n) + '.json'), 'utf8')); await wait(3) }
  return { game: plain(game), text }
}

test('a game is written while it is played, and at once when it is paused, stopped or cut off', async () => {
  const dir = folder('saves'), t = table(dir), read = () => JSON.parse(fs.readFileSync(path.join(dir, files(dir)[0]), 'utf8')); let writes = 0; const { rename } = fs.promises; fs.promises.rename = async (...a) => { await rename(...a); writes++ }
  try {
    assert.deepEqual(await t.saves.list(), []); assert.equal(t.saves.count, 0); t.start(CASH); assert.deepEqual(files(dir), [], 'nothing before the first hand is finished'); await until('the first file', () => files(dir).length === 1 && writes === 1); assert.match(files(dir)[0], /^\d{4}-\d\d-\d\d_\d{6}_[0-9a-f]{8}\.json$/); assert.equal(files(dir)[0].slice(-13, -5), t.session.view().session.id.slice(0, 8))
    await t.until(300); const before = writes; assert.ok(before <= 1 + Math.ceil(t.session.view().session.playedMs / 2000), before + ' writes for 300 hands')
    t.session.pause(); await t.saves.flush(); assert.equal(read().hands, t.hands()); assert.deepEqual(read().game, plain(t.session.saved())); const at = writes
    for (let i = 0; i < 5; i++) await t.saves.flush(); assert.equal(writes, at, 'nothing new, nothing written')
    t.session.resume(); await t.until(t.hands() + 5); t.session.stop(); await t.saves.flush(); assert.equal(read().hands, t.hands()); assert.equal(files(dir).length, 1); assert.equal(t.saves.count, 1)
    t.start(CUP); await t.until(4); t.session.emergency(); await t.saves.flush(); assert.equal(files(dir).length, 2); const [first, second] = await t.saves.list(); assert.deepEqual([first.hands, first.mode, second.mode], [t.hands(), 'tournament', 'cash'])
    t.session.reset(); await t.saves.flush(); assert.equal(t.saves.count, 2, 'the game stays after Reset')
    t.start({ mode: 'practice', tables: 1, speed: 'max' }); await t.until(5); t.session.stop(); await t.saves.flush(); assert.equal(files(dir).length, 2, 'practice hands have nothing to continue'); assert.deepEqual(t.log, [])
  } finally { fs.promises.rename = rename }
})

test('the list: newest first, with sentences for people', async () => {
  const dir = folder('saves'), t = table(dir); let changes = 0; t.saves.on('change', () => changes++)
  t.start({ ...CASH, tables: 1, seats: 2 }); await t.until(1); t.session.stop(); const one = t.hands(); await wait(5); t.start(CUP); await t.until(6); t.session.stop(); const six = t.hands(), list = await t.saves.list()
  assert.deepEqual(list.map(({ id, savedAt, ...x }) => x), [{ mode: 'tournament', tables: 3, seats: 8, hands: six, text: 'Tournament, 3 tables, 8 players each, ' + six + ' hands played' }, { mode: 'cash', tables: 1, seats: 2, hands: one, text: 'Cash game, 1 table, 2 players, ' + one + (one === 1 ? ' hand played' : ' hands played') }])
  assert.ok(list.every((g) => isId(g.id) && Math.abs(g.savedAt - Date.now()) < 20000) && list[0].savedAt > list[1].savedAt); assert.equal(changes, 2); list.pop(); assert.equal((await t.saves.list()).length, 2, 'a list is a copy'); assert.deepEqual(await new Saves({ dir: path.join(dir, 'not there'), log() {}, take() {}, busy() {} }).list(), [])
})

/** The cards, actions and chips of all hands of a table, in order. */
const story = (t, id) => t.history.finished.items.filter((h) => h.table === id).map((h) => [h.hand, h.dealer, h.board, h.players.map((p) => [p.seat, p.cards, p.before, p.stack]), h.actions.map((a) => [a.seat, a.type, a.amount])])
test('a continued game goes on as if it had never stopped, also after a restart of the program, and stays one entry', async () => {
  for (const config of [CASH, CUP, { ...CUP, solver: '5.39', seats: 5, tables: 1 }, { ...CASH, straddle: true, rake: 5, refill: 'always' }]) {
    const whole = table(folder('x')); whole.start(config); await whole.until(25 * config.tables); whole.session.stop()
    const dir = folder('saves'), parts = []; let id
    for (let i = 0; i < 4; i++) {
      const t = table(dir)               // as after a new start of the program
      if (i) await t.go(id); else t.start(config)
      assert.equal(t.session.saved()?.hands ?? 0, parts.reduce((n, x) => n + x.hands(), 0), 'the hands before count'); await t.until(3 + 2 * i * config.tables); if (i % 2) t.session.stop(); else t.session.pause(); await t.saves.flush(); [{ id }] = await t.saves.list(); assert.equal(t.saves.count, 1); parts.push(t)
      if (i) assert.equal(t.history.session.from, id); assert.equal((await t.saves.list())[0].hands, parts.reduce((n, x) => n + x.hands(), 0))
    }
    for (let k = 1; k <= config.tables; k++) { const all = parts.flatMap((t) => story(t, k)), full = story(whole, k); assert.ok(all.length > 4, String(all.length)); assert.deepEqual(all.slice(0, full.length), full.slice(0, all.length), config.mode + ', table ' + k) }
  }
})

test('a tournament that was won is told once, also when the game is stopped at that very moment and goes on from its file', async () => {
  const dir = folder('saves'), a = table(dir, { gapMs: 0 }), told = (t) => t.session.view().session.totals.tournaments; let before = null
  a.start({ mode: 'tournament', tables: 1, seats: 2, stackBB: 10, speed: 'fast', seed: 1234 }); await until('the first one is won', () => told(a) === 1, 30000, 1); await wait(20); a.session.stop(); await a.saves.flush()
  const b = table(dir), [one] = await b.saves.list(); b.session.once('hand', () => { before = told(b) }); await b.go(one.id); await b.until(1); b.session.stop()
  assert.equal(before, 0, 'the winner was told again before the next hand'); assert.equal(b.session.view().tables[0].tournament.number, 2)
})

test('damaged files: listed when they are ours, refused with a sentence, and never opened by the tables', async () => {
  const dir = folder('saves'), { text: [good] } = await saved(dir, [1]), t = table(dir), file = path.join(dir, name(1) + '.json'), at = good.indexOf('"game":') + 100
  const damage = { 'cut off': good.slice(0, -20), 'cut after the beginning': good.slice(0, good.indexOf('"game":') + 7), 'one digit': good.replace(/"dealer":\d/, (x) => x.slice(0, -1) + (Number(x.at(-1)) + 1) % 8), 'another beginning': good.replace(/"hands":\d+,"game"/, '"hands":5,"game"'), 'zeros in the middle': good.slice(0, at) + '\0'.repeat(200) + good.slice(at + 200), 'something behind it': good + 'x', 'no JSON, but with the right sum': null }
  const sum = (body) => require('node:crypto').createHash('sha256').update(body).digest('hex'), body = good.slice(good.indexOf('"savedAt"'), -30); damage['no JSON, but with the right sum'] = good.slice(0, good.indexOf('"sha256"')) + '"sha256":"' + sum(body) + '",' + body
  for (const [what, text] of Object.entries(damage)) {
    fs.writeFileSync(file, text); const [entry, ...more] = await t.saves.list(); assert.equal(more.length, 0, what); assert.deepEqual([entry.id, entry.mode, entry.tables, entry.seats], [name(1), 'cash', 2, 6], what); if (!what.startsWith('no JSON')) assert.match(entry.text, /damaged and cannot be continued.*You can delete it\.$/)
    await assert.rejects(t.saves.open(name(1)), (e) => { assert.equal(e.code, 'bad-save'); assert.match(e.message, /^This saved game is damaged and cannot be continued\. Nothing was changed\. You can delete it\.$/); return true }, what)
  }
  fs.writeFileSync(file, good.replace('"version":2', '"version":3')); const [newer] = await t.saves.list(); assert.match(newer.text, /newer version of EightMax Workbench/); await assert.rejects(t.saves.open(name(1)), { code: 'bad-save', message: /newer version.*Nothing was changed\.$/ })
  fs.writeFileSync(file, good); assert.equal((await t.saves.list())[0].text, 'Cash game, 2 tables, 6 players each, 1 hand played'); await t.go(name(1)); await t.until(2); t.session.stop()
  // the sum is right, but the tables find something that cannot be: the core refuses, and nothing has changed
  const game = JSON.parse(good).game, wrong = { ...game, tables: [{ ...game.tables[0], handNo: 'x' }, game.tables[1]] }, s = new Saves({ dir, log() {}, take: () => wrong, busy: () => false }); s.begin(name(2)); s.touch(); await s.flush()
  const before = plain(t.session.view().session); await assert.rejects(t.go(name(2)), { code: 'bad-save', message: sentence }); assert.deepEqual(plain(t.session.view().session), before)
})

test('files that are not ours are left alone: not listed, not opened, not removed', async () => {
  const dir = folder('saves'), { text: [good] } = await saved(dir, [1]), t = table(dir), put = (n, data) => fs.writeFileSync(path.join(dir, n), data)
  put('notes.json', good); put(name(2) + '.txt', good); put(name(3) + '.json', ''); put(name(4) + '.json', '{"mine":1}'); put(name(5) + '.json', Buffer.alloc(3000)); put(name(6) + '.json', ' ' + good); put(name(7).toUpperCase().replace('0000', 'FFFF') + '.json', good); put('../outside.json', good); fs.mkdirSync(path.join(dir, name(8) + '.json')); fs.symlinkSync(path.join(dir, '..', 'outside.json'), path.join(dir, name(9) + '.json')); put(name(10) + '.json', Buffer.concat([Buffer.from(good), Buffer.alloc(17 * 1024 * 1024, 32)])); put('settings.json.new', 'x'); put(name(11) + '.json', good.replace('"tables":2', '"tables":99')); put(name(12) + '.json', good.replace('"mode":"cash"', '"mode":"practice"'))
  const before = files(dir); assert.deepEqual((await t.saves.list()).map((g) => g.id), [name(1)]); assert.equal(t.saves.count, 1)
  for (const id of [name(2), name(3), name(4), name(5), name(6), name(8), name(9), name(10), name(11), name(12), 'notes', '../outside', '..\\outside', '/etc/passwd', '', '.', name(1) + '.json', name(1) + '\0', name(1) + '/', '__proto__', 'x'.repeat(5000), null, undefined, 7, {}, [name(1)], { toString: () => name(1) }]) { await assert.rejects(t.saves.open(id), { code: 'no-save', message: 'This saved game does not exist any more.' }); await assert.rejects(t.saves.delete(id), { code: 'no-save' }) }
  assert.deepEqual(files(dir), before); assert.ok(fs.existsSync(path.join(dir, '..', 'outside.json'))); fs.rmSync(path.join(dir, '..', 'outside.json'))
})

test('twenty games stay: the oldest go, never the one being played and never a file that is not ours', async () => {
  const dir = folder('saves'), numbers = Array.from({ length: 20 }, (_, i) => i + 1), { game } = await saved(dir, numbers); assert.equal(files(dir).length, 20); fs.writeFileSync(path.join(dir, name(50) + '.json'), 'mine'); fs.writeFileSync(path.join(dir, name(51) + '.json'), Buffer.alloc(99))
  const damaged = path.join(dir, name(1) + '.json'), text = fs.readFileSync(damaged, 'utf8'); fs.writeFileSync(damaged, text.slice(0, -9))      // the oldest is damaged, but ours
  const t = table(dir); assert.equal((await t.saves.list()).length, 20); t.start(CASH); await t.until(3); await until('the new game is there', () => t.saves.count === 20 && files(dir).length === 22 && !fs.existsSync(damaged)); assert.ok(fs.existsSync(path.join(dir, name(2) + '.json'))); t.session.stop(); await t.saves.flush(); assert.equal(files(dir).length, 22, 'one new, one old')
  // the oldest one is played: it stays, and is the newest afterwards
  await t.go(name(2)); await t.until(1); t.session.stop(); assert.deepEqual((await t.saves.list()).slice(0, 1).map((g) => g.id), [name(2)]); assert.equal(t.saves.count, 20)
  // a clock that was set back makes a new game look like the oldest: it stays while it is the one being played, and the oldest of the others goes
  const s = new Saves({ dir, log() {}, take: () => game, busy: () => true }), real = Date.now; Date.now = () => START - 1e9; try { s.begin(name(70)); s.touch(); await s.flush() } finally { Date.now = real }
  assert.equal((await s.list()).at(-1).id, name(70)); assert.equal(s.count, 20); assert.ok(!fs.existsSync(path.join(dir, name(3) + '.json')))
  // many more than twenty, put there by somebody: a look removes nothing, the next new game brings it back to twenty
  await saved(dir, Array.from({ length: 9 }, (_, i) => 60 + i)); for (let i = 0; i < 9; i++) fs.copyFileSync(path.join(dir, name(60) + '.json'), path.join(dir, name(80 + i) + '.json')); const many = table(dir), n = files(dir).length; assert.equal((await many.saves.list()).length, n - 2); assert.equal(files(dir).length, n); many.start(CASH); await many.until(1); many.session.stop(); await many.saves.flush(); assert.equal((await many.saves.list()).length, 20); assert.equal(files(dir).length, 22); assert.equal(fs.readFileSync(path.join(dir, name(50) + '.json'), 'utf8'), 'mine')
})

test('deleting: a stopped game, a damaged one, twice, and never the one that is open', async () => {
  const dir = folder('saves'); await saved(dir, [1, 2, 3]); const t = table(dir); fs.writeFileSync(path.join(dir, name(1) + '.json'), fs.readFileSync(path.join(dir, name(1) + '.json'), 'utf8').slice(0, -5)); let changes = 0; t.saves.on('change', () => changes++)
  await t.saves.list(); changes = 0; await t.saves.delete(name(1)); assert.deepEqual(files(dir), [name(2) + '.json', name(3) + '.json']); assert.equal(t.saves.count, 2); assert.equal(changes, 1)
  const twice = await Promise.allSettled([t.saves.delete(name(2)), t.saves.delete(name(2))]); assert.deepEqual(twice.map((r) => r.reason?.code), [undefined, 'no-save']); assert.deepEqual(files(dir), [name(3) + '.json'])
  await t.go(name(3)); await t.until(3); for (const act of ['x', 'pause']) { if (act === 'pause') t.session.pause(); await assert.rejects(t.saves.delete(name(3)), { code: 'save-open', message: 'This game is still open. Press Stop first, then you can delete it.' }) } await t.saves.flush(); assert.equal(files(dir).length, 1)
  t.session.stop(); await t.saves.delete(name(3)); assert.deepEqual(files(dir), []); await t.saves.flush(); await wait(50); assert.deepEqual(files(dir), [], 'it does not come back'); await assert.rejects(t.saves.open(name(3)), { code: 'no-save' })
  await saved(dir, [4]); const real = fs.promises.unlink; fs.promises.unlink = () => Promise.reject(Object.assign(new Error('in use'), { code: 'EBUSY', syscall: 'unlink' })); try { await assert.rejects(t.saves.delete(name(4)), { code: 'not-deleted', message: sentence }) } finally { fs.promises.unlink = real } assert.equal(t.saves.count, 1); await t.saves.delete(name(4)); assert.equal(t.saves.count, 0)
})

test('a full disk: play goes on, the user is told, the old file stays whole, and later it is written after all', async () => {
  const dir = folder('saves'), t = table(dir, { againMs: 60, gapMs: 30 }), real = fs.promises.open; let changes = 0; t.saves.on('change', () => changes++); t.start(CUP); await until('a first file', () => files(dir).filter((f) => f.endsWith('.json')).length === 1); t.session.pause(); await t.saves.flush(); const [file] = files(dir), before = fs.readFileSync(path.join(dir, file), 'utf8')
  fs.promises.open = async (f, ...a) => { const h = await real(f, ...a); if (String(f).endsWith('.new')) h.writeFile = async () => { await h.write('half'); throw Object.assign(new Error('full'), { code: 'ENOSPC', syscall: 'write' }) }; return h }
  try {
    changes = 0; t.session.resume(); const n = t.hands(); await t.until(n + 30); assert.equal(t.session.state, 'running'); await until('it is told', () => t.saves.problem); assert.match(t.saves.problem, /^Your game could not be saved, because the disk is full\. Play goes on\. Saving is tried again every few seconds\.$/); assert.ok(changes > 0); t.session.stop(); await t.saves.flush(); assert.deepEqual(files(dir), [file], 'nothing half written is left'); assert.equal(fs.readFileSync(path.join(dir, file), 'utf8'), before)
    assert.equal((await t.saves.open(file.slice(0, -5))).hands, t.hands(), 'as long as the program runs, the newest hands can still be continued')
  } finally { fs.promises.open = real }
  await until('it is written', () => !t.saves.problem); assert.equal(JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')).hands, t.hands()); assert.ok(t.log.length > 0)
})

test('what a power cut or a killed program leaves behind', async () => {
  const dir = folder('saves'); await saved(dir, [1]); fs.writeFileSync(path.join(dir, name(1) + '.json.new'), 'half'); fs.writeFileSync(path.join(dir, name(2) + '.json.new'), 'half'); fs.writeFileSync(path.join(dir, 'other.json.new'), 'not ours'); const t = table(dir); assert.equal((await t.saves.list()).length, 1); assert.deepEqual(files(dir), [name(1) + '.json', 'other.json.new'])
  const { spawn } = require('node:child_process'), code = `const { StandIn } = require(${JSON.stringify(path.join(__dirname, '../core/hands.js'))}), { Saves } = require(${JSON.stringify(path.join(SERVICE, 'saves.js'))}), { Session } = require(${JSON.stringify(path.join(SERVICE, 'session.js'))}), { History } = require(${JSON.stringify(path.join(SERVICE, 'history.js'))});
    const session = new Session({ solver: new StandIn(), history: new History() }), saves = new Saves({ dir: ${JSON.stringify(dir)}, log() {}, take: () => session.saved(), busy: () => true, gapMs: 0 }); session.on('hand', () => saves.touch());
    saves.open(${JSON.stringify(name(1))}).then((g) => { session.start({ ...g.config, speed: 'max' }, g); saves.begin(${JSON.stringify(name(1))}); console.log('ready') })`
  let last = 1; const hands = () => JSON.parse(fs.readFileSync(path.join(dir, name(1) + '.json'), 'utf8')).hands
  for (let i = 0; i < 8; i++) {
    const child = spawn(process.execPath, ['-e', code], { stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise((r) => child.stdout.once('data', r)); await until('the child has saved more hands', () => hands() > last + 2, 20000, 1); await wait(3 * i); child.kill('SIGKILL'); await new Promise((r) => child.on('close', r))
    const s = table(dir), g = await s.saves.open(name(1)); assert.ok(g.hands > last + 2, g.hands + ' after ' + last); last = g.hands; assert.deepEqual(files(dir), [name(1) + '.json', 'other.json.new'])
  }
  await t.go(name(1)); await t.until(2); t.session.stop()
})

test('files that come and go while the program runs, and many questions at once', async () => {
  const dir = folder('saves'), { text: [one] } = await saved(dir, [1]), t = table(dir); assert.equal((await t.saves.list()).length, 1); fs.writeFileSync(path.join(dir, name(2) + '.json'), one); assert.equal((await t.saves.list()).length, 2); fs.rmSync(path.join(dir, name(1) + '.json')); assert.deepEqual((await t.saves.list()).map((g) => g.id), [name(2)]); assert.equal(t.saves.count, 1)
  // a list that has not changed reads no file again
  const real = fs.promises.readFile; let reads = 0; fs.promises.readFile = (...a) => { reads++; return real(...a) }; try { await Promise.all(Array.from({ length: 50 }, () => t.saves.list())); assert.equal(reads, 0) } finally { fs.promises.readFile = real }
  await saved(dir, Array.from({ length: 20 }, (_, i) => 10 + i), { config: { ...CUP, tables: 10 }, hands: 60 }); const fresh = table(dir), began = performance.now(), list = await fresh.saves.list(), ms = performance.now() - began; assert.equal(list.length, 20); assert.ok(ms < 1000, ms + ' ms'); console.log('# 20 saved games with 10 tables each (' + Math.round(fs.statSync(path.join(dir, name(12) + '.json')).size / 1024) + ' KB) are listed in ' + ms.toFixed(0) + ' ms after a start')
  const vanish = fs.promises.lstat; fs.promises.lstat = async (f) => { if (f.includes(name(15))) fs.rmSync(f, { force: true }); return vanish(f) }; try { assert.equal((await fresh.saves.list()).length, 19) } finally { fs.promises.lstat = vanish }
})

test('a slow disk and many reasons to write at the same moment: the last state is written, and not once for every reason', async () => {
  const dir = folder('saves'), t = table(dir), { open: real } = fs.promises; let writes = 0; fs.promises.open = async (f, ...a) => { if (String(f).endsWith('.new')) { writes++; await wait(80) } return real(f, ...a) }
  try { t.start(CASH); await t.until(3); t.session.pause(); for (let i = 0; i < 40; i++) { t.saves.touch(); t.saves.flush() } await t.saves.flush(); assert.ok(writes <= 4, writes + ' writes'); assert.equal((await t.saves.list())[0].hands, t.hands()) } finally { fs.promises.open = real }
})

test('two games in a row are two entries, and nothing of the first gets into the second', async () => {
  const dir = folder('saves'), t = table(dir); t.start(CASH); await t.until(20); t.session.stop(); t.start({ ...CUP, tables: 1 }); assert.equal(t.session.saved(), null); await t.until(5); t.session.pause(); await t.saves.flush()
  const [cup, cash] = await t.saves.list(); assert.deepEqual([cup.mode, cash.mode, cup.tables, cash.tables], ['tournament', 'cash', 1, 2]); assert.notEqual(cup.id, cash.id); assert.equal((await t.saves.open(cash.id)).seed, 77); assert.equal((await t.saves.open(cup.id)).seed, 99);
})
