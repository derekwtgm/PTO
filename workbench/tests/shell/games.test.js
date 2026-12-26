'use strict'
// Saved games, saved settings and earlier hands through the whole service, with the real solver. On Linux; with EMW_WINE the Windows
// files under Wine.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { SERVICE, WINE, wait, until, folder, programFolder, withFakePlatform, Service } = require('./helpers.js'), { defaults } = require(path.join(SERVICE, 'session.js')), { History } = require(path.join(SERVICE, 'history.js')), { play } = require('../core/hands.js')

const app = programFolder(withFakePlatform), open = []
/** A service with an open dashboard, because without one nothing plays for longer than a few seconds. */
const start = async (o = {}) => { const s = await Service.start({ app, ...o }); open.push(s); s.page = await s.stream(); return s }
test.afterEach(async () => { for (const s of open.splice(0)) if (!s.exit) { s.child.stdin.end(); await s.ended } })
const CUP = { mode: 'tournament', tables: 2, seats: 3, stackBB: 15, speed: 'max', blinds: 'rising', levelHands: 5, seed: 77 }, SENTENCE = /^[A-Z0-9"].*[.…!]$/, ID = /^\d{4}-\d\d-\d\d_\d{6}_[0-9a-f]{8}$/
const begin = (s, config = {}) => s.good('/api/session/start', { config: { ...CUP, ...config } }), hands = (s, n) => until(n + ' hands', async () => { const v = await s.state(); await s.goOn(v); return v.session.totals.hands >= n && v }, 180000, 30)
const refused = (r, status, code) => { assert.equal(r.status, status, r.text); assert.equal(r.json.code, code); assert.match(r.json.message, SENTENCE); return r.json.message }
const saves = async (s) => (await s.get('/api/saves')).json.saves
/** The lines of the history files. What is just being written does not count yet. */
const lines = (s, name = '') => fs.readdirSync(path.join(s.data, 'history')).filter((f) => f.includes(name)).flatMap((f) => fs.readFileSync(path.join(s.data, 'history', f), 'utf8').split('\n').slice(0, -1).map((l) => JSON.parse(l)))
const story = (list, table) => list.filter((h) => h.kind === 'hand' && h.table === table).map((h) => [h.hand, h.board, h.players.map((p) => [p.seat, p.cards, p.before, p.stack]), h.actions.map((a) => [a.seat, a.type, a.amount])])

test('a game goes on after the program was closed, with the same cards and decisions as if it had never stopped', async () => {
  const a = await start(); assert.equal((await a.state()).saves, 0); assert.deepEqual(await saves(a), []); assert.deepEqual(fs.readdirSync(path.join(a.data, 'saves')), []); await begin(a); await a.page.when('saved', (v) => v.saves === 1, 20000)
  await hands(a, 12); const [one] = await saves(a); assert.match(one.id, ID); assert.deepEqual([one.mode, one.tables, one.seats], ['tournament', 2, 3]); assert.match(one.text, /^Tournament, 2 tables, 3 players each, \d+ hands? played$/); assert.match(refused(await a.post('/api/save/delete', { id: one.id }), 409, 'save-open'), /Press Stop first/)
  // closed in the middle of the game: within two seconds, and every finished hand is in the file
  const began = performance.now(); a.child.stdin.end(); await a.ended; assert.equal(a.exit.code, 0); assert.ok(a.exit.at - began < 2000, 'took ' + (a.exit.at - began)); const first = lines(a), file = JSON.parse(fs.readFileSync(path.join(a.data, 'saves', one.id + '.json'), 'utf8')), count = first.filter((l) => l.kind === 'hand').length; assert.equal(file.hands, count); assert.ok(count >= 12)
  const b = await start({ data: a.data }); await until('the list is read', async () => (await b.state()).saves === 1); assert.deepEqual((await saves(b)).map((g) => [g.id, g.hands]), [[one.id, count]]); const last = (await b.state()).settings.last
  assert.deepEqual(await b.good('/api/save/continue', { id: one.id }), { ok: true }); const v = await hands(b, 12); assert.deepEqual([v.session.config.seed, v.session.config.levelHands, v.tables.length], [77, 5, 2]); assert.ok(v.tables[0].hand > first.filter((l) => l.kind === 'hand' && l.table === 1).length); await b.good('/api/session/stop')
  assert.deepEqual((await b.state()).settings.last, last, 'the last table settings stay as they were chosen'); const [again, ...more] = await saves(b); assert.equal(more.length, 0, 'the same entry'); assert.equal(again.id, one.id); assert.equal(again.hands, count + (await b.state()).session.totals.hands); assert.ok(again.savedAt > one.savedAt)
  const id = v.session.id.slice(0, 8), second = lines(b, id); assert.equal(second[0].from, one.id)
  // the same game without a break
  const c = await start(); await begin(c); await hands(c, again.hands); await c.good('/api/session/stop'); c.child.stdin.end(); await c.ended; const whole = lines(c)
  for (const table of [1, 2]) { const parts = [...story(first, table), ...story(second, table)], full = story(whole, table), n = Math.min(parts.length, full.length); assert.ok(n > first.filter((h) => h.kind === 'hand' && h.table === table).length + 1, 'table ' + table + ': ' + n); assert.deepEqual(parts.slice(0, n), full.slice(0, n)) }
  await wait(300); await b.good('/api/save/delete', { id: one.id }); await b.page.when('told at once', (x) => x.saves === 0, 1000); assert.deepEqual(fs.readdirSync(path.join(b.data, 'saves')), []); refused(await b.post('/api/save/delete', { id: one.id }), 409, 'no-save'); refused(await b.post('/api/save/continue', { id: one.id }), 409, 'no-save')
})

test('a game is safe also when the program or the PC ends without a warning, and after an emergency stop', async () => {
  const s = await start(); await begin(s, { mode: 'cash', stackBB: 20 }); await hands(s, 3); s.send({ op: 'emergency', source: 'hotkey' }); await s.event('status', (e) => e.state === 'emergency'); const n = (await s.state()).session.totals.hands; assert.equal((await saves(s))[0].hands, n); const [{ id }] = await saves(s)
  assert.match(refused(await s.post('/api/save/continue', { id }), 409, 'emergency'), /Press Reset first/); await s.good('/api/session/reset'); await s.good('/api/save/continue', { id }); await hands(s, 3); await wait(2300); const before = (await s.state()).session.totals.hands; s.child.kill('SIGKILL'); await s.ended
  const b = await start({ data: s.data }), [game] = await saves(b); assert.ok(game.hands >= n + 3 && game.hands <= n + before + 3 && game.hands > n, 'at most the last two seconds are lost: ' + game.hands); await b.good('/api/save/continue', { id }); await hands(b, 1)
  // practice hands have nothing to continue
  await b.good('/api/session/stop'); await begin(b, { mode: 'practice' }); await hands(b, 2); await b.good('/api/session/stop'); assert.equal((await saves(b)).length, 1); await begin(b, { mode: 'cash' }); await hands(b, 1); await b.good('/api/session/pause'); assert.equal((await saves(b)).length, 2, 'the start button makes a new entry')
})

test('nothing is continued while something else plays, and a double click starts one game', async () => {
  const s = await start(); await begin(s, { tables: 1 }); await hands(s, 1); await s.good('/api/session/pause'); const [{ id }] = await saves(s); assert.match(refused(await s.post('/api/save/continue', { id }), 409, 'already-playing'), /Press Stop first/); refused(await s.post('/api/save/delete', { id }), 409, 'save-open'); await s.good('/api/session/stop')
  await s.good('/api/check/run', { length: 'quick' }); refused(await s.post('/api/save/continue', { id }), 409, 'test-running'); await s.good('/api/check/cancel')
  await s.good('/api/platform/connect', { key: 'a-key-of-the-bot-12345' }); assert.match(refused(await s.post('/api/save/continue', { id }), 409, 'platform-connected'), /Press Disconnect/); await s.good('/api/platform/disconnect'); await until('off', async () => (await s.post('/api/session/reset')).json.code === 'no-emergency' && (await s.state()).session.waits === null)
  const answers = await Promise.all(Array.from({ length: 5 }, () => s.post('/api/save/continue', { id }))); assert.deepEqual(answers.map((r) => r.status).sort(), [200, 409, 409, 409, 409]); for (const r of answers) if (r.status === 409) assert.match(refused(r, 409, r.json.code), SENTENCE); await hands(s, 1); await s.good('/api/session/stop'); await until('written', () => lines(s).filter((l) => l.kind === 'end').length === 2); assert.equal(lines(s).filter((l) => l.kind === 'session' && l.from === id).length, 1)
  // the start button and "Continue" at the same moment: one of them wins, whichever it is, and the other hears a sentence
  const both = await Promise.all([s.post('/api/save/continue', { id }), begin(s, { mode: 'cash' }).then(() => ({ status: 200 }), () => ({ status: 409 }))]); assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]); await s.good('/api/session/stop')
})

test('cut off right after a game was saved: the history has every hand that the saved game counts', async () => {
  const s = await start(), dir = path.join(s.data, 'saves'); await begin(s, { mode: 'cash', tables: 4, stackBB: 20 }); await until('the first save', () => fs.readdirSync(dir).some((f) => f.endsWith('.json')), 60000, 1); s.child.kill('SIGKILL'); await s.ended
  const [file] = fs.readdirSync(dir).filter((f) => f.endsWith('.json')), { hands: n, game } = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')), played = lines(s).filter((l) => l.kind === 'hand'); assert.ok(n > 0)
  for (const [i, t] of game.tables.entries()) for (let hand = 1; hand <= (t ? t.handNo : 0); hand++) assert.ok(played.some((h) => h.table === i + 1 && h.hand === hand), 'hand ' + hand + ' of table ' + (i + 1) + ' is missing')
})

test('a slow disk: nothing is overtaken, and Exit still waits for the game', { skip: WINE ? 'only on Linux, where the disk can be made slow' : false }, async () => {
  const slow = path.join(folder('preload'), 'slow.js'); fs.writeFileSync(slow, `const { promises } = require('node:fs'), late = (f) => /saves/.test(String(f)) ? new Promise((r) => setTimeout(r, 400)) : null
for (const name of ['open', 'readFile']) { const real = promises[name]; promises[name] = async (f, ...a) => { await late(f); return real.call(promises, f, ...a) } }`)
  const s = await start({ env: { NODE_OPTIONS: '--require=' + slow } }); await begin(s, { mode: 'cash', stackBB: 20 }); await hands(s, 4); await s.good('/api/session/stop'); const [{ id, hands: n }] = await saves(s); assert.equal(n, (await s.state()).session.totals.hands)
  // the test of the PC, a new game or the bot platform begins while the file is being read: then this game does not go on beside it
  for (const [where, body, code, stop] of [['/api/check/run', { length: 'quick' }, 'test-running', '/api/check/cancel'], ['/api/platform/connect', { key: 'a-key-of-the-bot-12345' }, 'platform-connected', '/api/platform/disconnect'], ['/api/session/start', { config: { ...CUP, mode: 'practice' } }, 'already-playing', '/api/session/stop'], ['/api/session/emergency', {}, 'emergency', '/api/session/reset']]) {
    const answer = s.post('/api/save/continue', { id }); await wait(120); await s.good(where, body); refused(await answer, 409, code); const { check, platform } = await s.state(); assert.equal([check.state === 'running', platform.status !== 'off', ['checking', 'running'].includes((await s.state()).session.state)].filter(Boolean).length, code === 'emergency' ? 0 : 1); await s.good(stop); await until('over', async () => { const v = await s.state(); return v.platform.status === 'off' && !v.session.waits })
  }
  await s.good('/api/save/continue', { id }); await hands(s, 2); const began = performance.now(); s.send({ op: 'quit' }); await s.ended; assert.equal(s.exit.code, 0); assert.ok(s.exit.at - began < 2000, 'took ' + (s.exit.at - began))
  const file = JSON.parse(fs.readFileSync(path.join(s.data, 'saves', id + '.json'), 'utf8')), all = lines(s), last = all.findLast((l) => l.kind === 'session' && l.from === id); assert.equal(file.hands, n + all.filter((l) => l.kind === 'hand' && l.session === last.id).length); assert.deepEqual(fs.readdirSync(path.join(s.data, 'saves')), [id + '.json'])
})

test('a damaged game and a solver that is not ready are told with a sentence, and nothing has changed', async () => {
  let exe; const own = programFolder((a) => { withFakePlatform(a); exe = path.join(a, 'solver', process.env.EMW_WINE ? 'mwcli.exe' : 'mwcli') }), s = await start({ app: own }); await begin(s, { tables: 1 }); await hands(s, 2); await s.good('/api/session/stop'); const [{ id }] = await saves(s), file = path.join(s.data, 'saves', id + '.json'), good = fs.readFileSync(file, 'utf8'), before = (await s.state()).session
  fs.writeFileSync(file, good.slice(0, -40)); assert.match(refused(await s.post('/api/save/continue', { id }), 409, 'bad-save'), /damaged.*Nothing was changed/); const { rev, ...now } = (await s.state()).session; assert.deepEqual(now, before); assert.match((await saves(s))[0].text, /damaged/); fs.writeFileSync(file, good)
  fs.renameSync(exe, exe + '.away'); await s.good('/api/diagnostics/run'); await until('missing', async () => (await s.state()).solver.status === 'missing', 20000); assert.match(refused(await s.post('/api/save/continue', { id }), 409, 'solver-missing'), /solver program is missing.*Repair files/); fs.renameSync(exe + '.away', exe)
})

test('settings with a name through the dashboard, and they are there after a restart', async () => {
  const s = await start(), config = { ...CUP, stackBB: 40, stacks: [10, 20, 40] }; assert.deepEqual((await s.state()).settings.profiles, []); assert.deepEqual(await s.good('/api/profile/save', { name: ' Evening ', config }), { ok: true })
  const v = await s.page.when('shown at once', (x) => x.settings.profiles.length === 1, 1000); assert.deepEqual(v.settings.profiles, [{ name: 'Evening', config: { ...defaults, ...config } }]); assert.deepEqual(v.settings.last, { ...defaults }); await s.good('/api/profile/save', { name: 'evening', config: { ...config, tables: 9 } }); await s.good('/api/profile/save', { name: 'Two', config })
  for (const [body, status, code] of [[{ name: 'x' }, 400, 'bad-request'], [{ config }, 409, 'bad-name'], [{ name: '', config }, 409, 'bad-name'], [{ name: 'x'.repeat(41), config }, 409, 'bad-name'], [{ name: 5, config }, 409, 'bad-name'], [{ name: 'x', config: 5 }, 409, 'bad-setting'], [{ name: 'x', config: { ...config, seats: 9 } }, 409, 'bad-setting'], [{ name: 'x', config: null }, 409, 'bad-setting']]) refused(await s.post('/api/profile/save', body), status, code)
  for (const name of ['nobody', '', null, 5, undefined]) refused(await s.post('/api/profile/delete', { name }), 409, 'no-profile'); await s.good('/api/profile/delete', { name: 'TWO' })
  // the page learns it at once, not only with the picture that comes every two seconds anyway
  for (let i = 0; i < 3; i++) for (const [what, n] of [['save', 2], ['delete', 1]]) { await wait(250); await s.good('/api/profile/' + what, { name: 'Three', config }); await s.page.when(what + ' is told at once', (x) => x.settings.profiles.length === n, 800) } s.child.stdin.end(); await s.ended
  const b = await start({ data: s.data }); assert.deepEqual((await b.state()).settings, { last: { ...defaults }, showCards: true, profiles: [{ name: 'evening', config: { ...defaults, ...config, tables: 9 } }], notice: null })
})

test('a data folder of 6.13: its settings, saved games and hands are there, and a game goes on with the solver it was begun with', async () => {
  const from = path.join(__dirname, '../core/fixtures/6.13'), data = folder('data'); for (const name of ['settings.json', 'saves', 'history']) fs.cpSync(path.join(from, name), path.join(data, name), { recursive: true })
  const file = path.join(data, 'settings.json'), was = JSON.parse(fs.readFileSync(file, 'utf8')); fs.writeFileSync(file, JSON.stringify({ ...was, last: { ...was.last, solver: '5.40', stackBB: 33 } }))
  const s = await start({ data }), v = await s.state(); assert.deepEqual([v.settings.last.solver, v.settings.last.stackBB, v.settings.profiles[0].config.solver, v.settings.showCards, v.saves], ['5.41', 33, '5.40', false, 2]); assert.match(v.settings.notice, SENTENCE); await until('told', async () => (await s.state()).diagnostics.find((d) => d.id === 'settings').text === 'Your settings are saved. ' + v.settings.notice, 20000)
  const { sessions } = (await s.get('/api/sessions')).json; assert.deepEqual(sessions.map((x) => x.id.slice(0, 8)), ['2db1fdb9', '97cc4e39', '4e9ca7e8', '4cabbddf', '2c29b14c']); let shown = 0
  for (const { id } of sessions) for (const h of (await s.get('/api/hands?limit=1000&session=' + id)).json.hands) { const { json } = await s.get('/api/replay?session=' + id + '&table=' + h.table + '&hand=' + h.hand); assert.equal(json.ok, true, json.message); assert.equal(json.frames.at(-1).result.text, h.text); assert.ok(json.frames.some((f) => f.decision)); shown++ } assert.equal(shown, 20)
  const old = (await saves(s)).find((g) => g.mode === 'tournament'); assert.equal(old.text, 'Tournament, 1 table, 4 players, 12 hands played'); await s.good('/api/save/continue', { id: old.id }); const w = await hands(s, 3); assert.deepEqual([w.session.config.solver, w.tables[0].habits, w.session.totals.refused], ['5.40', null, 0]); assert.ok(w.tables[0].hand > 14)
  assert.equal((await s.state()).settings.notice, v.settings.notice, 'nothing has changed in the settings'); await s.good('/api/session/stop'); const played = lines(s).filter((l) => l.kind === 'decision' && l.session === w.session.id); assert.ok(played.length > 3 && played.every((d) => d.mode === '5.40')); assert.ok(fs.readFileSync(path.join(data, 'saves', old.id + '.json'), 'utf8').startsWith('{"format":"eightmax-workbench-save","version":2,'))
  await begin(s, { mode: 'practice', solver: '5.40' }); await hands(s, 1); assert.equal((await s.state()).settings.notice, null); await s.good('/api/session/stop'); s.child.stdin.end(); await s.ended; const b = await start({ data }); assert.deepEqual([(await b.state()).settings.last.solver, (await b.state()).settings.notice], ['5.40', null], 'chosen in this version, so it stays')
})

test('hands of this session and of earlier ones, page by page, and the replay', async () => {
  const data = folder('data'), dir = path.join(data, 'history'); fs.mkdirSync(dir, { recursive: true }); for (const f of fs.readdirSync(path.join(__dirname, 'fixtures'))) fs.copyFileSync(path.join(__dirname, 'fixtures', f), path.join(dir, f))
  const s = await start({ data }), get = async (where) => (await s.get(where)).json; let list = (await get('/api/sessions')).sessions; assert.deepEqual(list.map((x) => [x.id.slice(0, 8), x.source, x.mode, x.tables, x.seats, x.current]), [['53e37f56', 'simulator', 'tournament', 10, 6, false], ['41afb196', 'platform', null, 1, null, false]]); assert.deepEqual(await get('/api/hands'), { ok: true, total: 0, hands: [] })
  await begin(s); await hands(s, 6); await s.good('/api/session/stop'); const { session } = await s.state(), all = await get('/api/hands'); assert.equal(all.total, session.totals.hands); assert.equal(all.hands.length, all.total); assert.ok(all.hands[0].endedAt >= all.hands.at(-1).endedAt); assert.deepEqual(Object.keys(all.hands[0]).sort().join(), 'allIn,bb,board,endedAt,hand,places,players,pot,table,text,you')
  assert.deepEqual((await get('/api/hands?session=' + session.id + '&limit=2&offset=1')).hands, all.hands.slice(1, 3)); assert.ok((await get('/api/hands?table=2')).hands.every((h) => h.table === 2)); assert.equal((await get('/api/hands?session=current&table=&limit=&offset=')).total, all.total); [list] = (await get('/api/sessions')).sessions; assert.deepEqual([list.id, list.current, list.startedAt], [session.id, true, session.startedAt])
  // the replay: complete pictures of every hand
  for (const h of all.hands) {
    const r = await get('/api/replay?session=current&table=' + h.table + '&hand=' + h.hand), same = all.hands.filter((x) => x.table === h.table).map((x) => x.hand); assert.equal(r.title, 'Table ' + h.table + ', hand ' + h.hand); assert.deepEqual([r.previous, r.next], [same.includes(h.hand - 1) ? h.hand - 1 : null, same.includes(h.hand + 1) ? h.hand + 1 : null])
    assert.ok(r.frames.length >= 2); for (const f of r.frames) { assert.equal(f.seats.length, 3); assert.match(f.note, /\S/); assert.equal(f.pot, f.seats.reduce((n, x) => n + x.total, 0)); if (f.status === 'acting') assert.equal(f.decision.mode, '5.41') } const end = r.frames.at(-1); assert.equal(end.result.text, h.text); assert.equal(h.pot, end.result.winners.reduce((n, x) => n + x.amount, 0), 'the list says what was played for'); assert.ok(end.pot >= h.pot, 'the picture has all chips that were paid in')
  }
  // hands of 6.12 and of the platform are listed, and their replay says why there is none
  const old = await get('/api/hands?session=53e37f56-' + (await get('/api/sessions')).sessions[1].id.slice(9) + '&table=1'); assert.equal(old.total, 3); const [, was, bot] = (await get('/api/sessions')).sessions; assert.match(refused(await s.get('/api/replay?session=' + was.id + '&table=1&hand=2'), 409, 'no-replay'), /earlier version/); const [game] = (await get('/api/hands?session=' + bot.id)).hands; assert.equal(game.table, null); assert.match(refused(await s.get('/api/replay?session=' + bot.id + '&table=&hand=' + game.hand), 409, 'no-replay'), /bot platform/)
  // a tournament that is nearly over: the picture has every seat, also those nobody plays at any more
  const w = new History({ dir }), id = '00000000-0000-4000-8000-000000000007', config = { mode: 'tournament', seats: 6, stackBB: 10, blinds: 'turbo', levelHands: 1 }; w.begin({ id, source: 'simulator', startedAt: Date.now() - 1e6, seed: 3, config: { ...defaults, ...config } }); let late = null
  play({ config, seed: 3, hands: 60, session: id }, (h, d) => { for (const x of d) w.add(x); w.hand(h); if (!h.players.some((p) => p.seat === 5)) late ??= h }); await w.flush(); const { frames: [dealt] } = await get('/api/replay?session=' + id + '&table=1&hand=' + late.hand); assert.deepEqual(dealt.seats.map((x) => x.out), [0, 1, 2, 3, 4, 5].map((n) => !late.players.some((p) => p.seat === n)))
  // numbers and names that do not fit
  for (const bad of ['table=0', 'table=11', 'table=x', 'table=1.5', 'table=-1', 'limit=0', 'limit=1001', 'limit=1e2', 'offset=-1', 'offset=x', 'offset=99999999999', 'session=../x', 'session=a%00b', 'session=' + 'x'.repeat(65), 'session=%2e%2e%2f']) refused(await s.get('/api/hands?' + bad), 400, 'bad-request')
  for (const bad of ['', 'table=1', 'table=1&hand=', 'table=1&hand=0', 'table=1&hand=x', 'table=1&hand=-1', 'hand=1&table=11', 'session=..&hand=1']) refused(await s.get('/api/replay?' + bad), 400, 'bad-request')
  refused(await s.get('/api/hands?session=nobody'), 404, 'no-session'); for (const gone of ['table=1&hand=999', 'hand=1', 'session=nobody&table=1&hand=1', 'table=9&hand=1']) refused(await s.get('/api/replay?' + gone), 404, 'no-hand')
  for (const id of ['x', '../x', '', null, 5, undefined, {}, ['x'], '2026-12-24_100000_ABCDEF01', '2026-12-24_100000_abcdef01.json']) for (const what of ['continue', 'delete']) refused(await s.post('/api/save/' + what, { id }), 400, 'bad-request'); refused(await s.post('/api/save/continue', { id: '2026-12-24_100000_abcdef01' }), 409, 'no-save')
  // files of the data folder are no pages
  for (const where of ['/saves/', '/history/', '/settings.json', '/../saves', '/api/saves/x', '/api/history/2026.jsonl', '/%2e%2e/settings.json']) assert.ok([400, 404].includes((await s.get(where)).status), where)
})
