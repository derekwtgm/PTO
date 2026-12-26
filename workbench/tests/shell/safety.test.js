'use strict'
// What happens when something goes wrong: nobody watches, two things want to play, a part of the program crashes, and a
// connector that is careless with the key. Real core, real solver, a stand-in for the connector. On Linux; with EMW_WINE
// the Windows files under Wine.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { WINE, wait, until, folder, native, programFolder, withFakePlatform, Service, processes } = require('./helpers.js')

const app = programFolder(withFakePlatform), open = []
const start = async (o = {}) => { const s = await Service.start({ app, ...o }); open.push(s); return s }
test.afterEach(async () => { for (const s of open.splice(0)) if (!s.exit) { s.child.stdin.end(); await s.ended } })
const SENTENCE = /^[A-Z0-9"].*[.…!]$/, FAST = { tables: 2, mode: 'practice', seats: 6, stackBB: 20, speed: 'max', blinds: 'fixed', payouts: 'winner', seed: 77 }, SLOW = { ...FAST, speed: 'fast' }
const solvers = (at = app) => processes(WINE ? native(path.join(at, 'solver')) : path.join(at, 'solver'))
const play = async (s, config = FAST) => { await s.good('/api/session/start', { config }); await until('playing', async () => (await s.state()).session.totals.decisions > 3, 60000) }
const refused = async (s, where, code, body) => { const r = await s.post(where, body); assert.equal(r.status, 409, where + ' ' + r.text); assert.equal(r.json.code, code, where); assert.match(r.json.message, SENTENCE) }

// ---- nobody watches

test('the dashboard is closed: play stops after five seconds, in the simulator, on a platform and in the test of the PC', async () => {
  const [a, b, c, d] = await Promise.all([start(), start(), start(), start()])
  const streams = await Promise.all([a, b, c, d].map((s) => s.stream()))
  await play(a, SLOW); await b.good('/api/platform/connect', { key: 'a-good-key-123' }); await c.good('/api/check/run', { length: 'quick' }); await play(d, SLOW)
  const closed = performance.now(); for (const s of streams) s.close()
  await wait(2500); const back = await d.stream(); await until('all told', async () => (await a.state()).session.state === 'paused', 6000); const took = performance.now() - closed; assert.ok(took > 4400 && took < 5600, 'after ' + took)
  const v = await a.state(); assert.equal(v.session.reason.code, 'dashboard-closed'); assert.match(v.session.reason.text, SENTENCE); assert.equal(v.session.can.resume, true); await until('told', () => { const e = a.events.at(-1); return e.state === 'paused' && !e.playing && e.dashboards === 0 })
  await until('left the platform', async () => (await b.state()).platform.status === 'off', 1000); assert.match((await b.state()).platform.calls.at(-1), /^disconnect: The dashboard was closed/)
  await until('test ended', async () => (await c.state()).check.state === 'cancelled', 1000); assert.match((await c.state()).check.text, /dashboard was closed/); await wait(200)
  assert.ok(['checking', 'running'].includes((await d.state()).session.state), 'a reload within five seconds does not pause'); back.close()
  await a.stream(); await a.good('/api/session/resume'); const n = (await a.state()).session.totals.decisions; await until('goes on', async () => (await a.state()).session.totals.decisions > n + 2, 10000)
})

test('a connection that is there but dead counts as closed as soon as the system reports it', async () => {
  const s = await start(), one = await s.stream(), two = await s.stream(); await s.event('status', (e) => e.dashboards === 2)
  two.close(); await until('noticed', () => s.events.at(-1).dashboards === 1, 1000); one.close(); await until('noticed', () => s.events.at(-1).dashboards === 0, 1000)
})

// ---- only one thing plays

test('simulator, platform and test never play at the same time', async () => {
  const s = await start(), key = 'a-good-key-123'; await s.stream()
  await play(s, SLOW); await refused(s, '/api/platform/connect', 'session-playing', { key }); await refused(s, '/api/check/run', 'session-playing', { length: 'quick' }); await s.good('/api/session/pause')
  await s.good('/api/platform/connect', { key }); await refused(s, '/api/session/resume', 'platform-connected'); await refused(s, '/api/session/start', 'platform-connected', { config: FAST }); await refused(s, '/api/check/run', 'platform-connected', { length: 'quick' }); await refused(s, '/api/platform/connect', 'platform-connected', { key })
  await s.event('status', (e) => e.playing && e.state === 'paused'); await s.good('/api/platform/disconnect'); await s.good('/api/session/resume'); await s.good('/api/session/stop')
  await s.good('/api/check/run', { length: 'quick' }); await refused(s, '/api/session/start', 'test-running', { config: FAST }); await refused(s, '/api/platform/connect', 'test-running', { key }); await refused(s, '/api/check/run', 'test-running', { length: 'long' }); await refused(s, '/api/study/start', 'test-running')
  await s.good('/api/session/emergency'); const v = await s.state(); assert.equal(v.check.state, 'cancelled'); assert.equal(v.session.state, 'emergency'); assert.equal(v.platform.calls.at(-1), 'emergency'); for (const [where, body] of [['/api/session/start', { config: FAST }], ['/api/platform/connect', { key }], ['/api/check/run', { length: 'quick' }]]) await refused(s, where, 'emergency', body)
  await s.good('/api/session/reset'); await s.good('/api/platform/connect', { key }); s.send({ op: 'emergency', source: 'hotkey' }); await until('left', async () => (await s.state()).platform.status === 'off'); await s.good('/api/session/reset')
  // Two at the same moment: exactly one may win.
  const both = await Promise.all([s.post('/api/platform/connect', { key }), s.post('/api/session/start', { config: FAST }), s.post('/api/platform/connect', { key }), s.post('/api/check/run', { length: 'quick' })]); assert.equal(both.filter((r) => r.status === 200).length, 1, both.map((r) => r.text).join('\n'))
})

// ---- crashes

for (const [name, key] of [['an exception in a timer', 'throw-in-timer-9Zx'], ['a promise nobody looked after', 'forgotten-promise-9Zx']]) {
  test(name + ' while tables play: all play stops, the launcher is told, and a new start works on the same port', async () => {
    const s = await start(); await s.stream(); await s.good('/api/study/start'); await until('study', async () => (await s.state()).study.status === 'running', 20000); await play(s, { ...FAST, tables: 4, mode: 'cash' }); await until('some hands', async () => (await s.state()).session.totals.hands > 5, 60000); await s.good('/api/platform/test', { key })
    const { text, at } = await s.event('fatal'); assert.match(text, SENTENCE); assert.match(text, /All tables were stopped/); const end = await s.ended; assert.equal(end.code, 1); assert.ok(end.at - at < 1000)
    await until('no program is left', () => !solvers().length, 1500); assert.ok(!(s.log + JSON.stringify(s.events)).includes(key)); assert.match(s.log, /Unexpected problem: Error: (boom|lost) \(hidden\)\r?\n {4,}at /, 'the log says where')
    const [file] = fs.readdirSync(path.join(s.data, 'history')); const kinds = fs.readFileSync(path.join(s.data, 'history', file), 'utf8').trim().split('\n').map((l) => JSON.parse(l)); assert.equal(kinds.at(-1).kind, 'end', 'the history is complete')
    const [game] = fs.readdirSync(path.join(s.data, 'saves')); assert.equal(JSON.parse(fs.readFileSync(path.join(s.data, 'saves', game), 'utf8')).hands, kinds.filter((l) => l.kind === 'hand').length, 'the game can be continued after its last hand')
    const again = await start({ data: s.data, hello: { port: s.port, token: s.token, restarted: 1 } }); assert.equal(again.port, s.port); assert.equal((await again.state()).session.state, 'idle')
  })
}

test('a missing or damaged part of the program', async () => {
  const spoil = { 'the core is missing': [(a) => fs.unlinkSync(path.join(a, 'service/table.js')), 1], 'a file is cut off': [(a) => fs.truncateSync(path.join(a, 'service/session.js'), 5000), 1], 'build.json is missing': [(a) => fs.unlinkSync(path.join(a, 'build.json')), 1], 'build.json is damaged': [(a) => fs.writeFileSync(path.join(a, 'build.json'), '{"name":'), 1] }
  for (const [name, [change, code]] of Object.entries(spoil)) { const s = new Service({ app: programFolder(change) }); open.push(s); s.hello(); const { text } = await s.event('fatal', undefined, 20000); assert.match(text, /missing or damaged.*Check & repair/, name); assert.equal((await s.ended).code, code); if (WINE) break }
  // A broken connector must not take the simulator with it.
  const s = await start({ app: programFolder((a) => fs.writeFileSync(path.join(a, 'service/platforms/openpoker.js'), 'this is not code')) }); await s.stream()
  const v = await s.state(); assert.equal(v.platform.status, 'error'); assert.match(v.platform.text, /Repair files/); await refused(s, '/api/platform/connect', 'platform-broken', { key: 'a-good-key-123' }); await play(s); s.send({ op: 'emergency', source: 'hotkey' }); await s.event('status', (e) => e.state === 'emergency')
})

test('the data folder cannot be used: everything still plays, and the diagnostics say it', async () => {
  const file = path.join(folder('x'), 'data'); fs.writeFileSync(file, 'a file'); const s = new Service({ app, data: folder('cwd') }); open.push(s); s.hello({ data: native(file) }); s.port = (await s.event('ready', undefined, 20000)).port; await s.stream()
  await until('ready', async () => (await s.state()).solver.status === 'ready', 20000); await play(s, { ...FAST, mode: 'cash' }); await until('told', async () => /history could not be saved .*Your game could not be saved/.test((await s.state()).diagnostics.find((d) => d.id === 'history')?.text), 8000); assert.deepEqual((await s.get('/api/saves')).json, { ok: true, saves: [] }); assert.equal((await s.get('/api/sessions')).json.sessions.length, 1); const rows = (await s.state()).diagnostics; assert.equal(rows.find((d) => d.id === 'data-folder').status, 'fail'); for (const r of rows) assert.match(r.text, SENTENCE)
  s.send({ op: 'quit' }); assert.equal((await s.ended).code, 0)
})

// ---- the key

test('the key never appears: not in answers, states, messages, the log or a file', async () => {
  const s = await start(), stream = await s.stream(), answers = [], keys = []
  const use = async (where, start) => { const key = start + '-"Q\\w%/+=' + Math.random().toString(36).slice(2) + '\''; keys.push(key); const r = await s.post(where, { key }); answers.push(r.text); return r }
  await play(s); await s.good('/api/session/stop')
  assert.equal((await use('/api/platform/test', 'fine')).json.text, 'The key (hidden) works.'); assert.equal((await use('/api/platform/test', 'refused')).json.code, 'not-accepted'); assert.equal((await use('/api/platform/test', 'usererror')).json.code, 'offline')
  const odd = await use('/api/platform/test', 'error'); assert.equal(odd.json.code, 'platform'); assert.match(odd.json.message, SENTENCE)
  for (const kind of ['usererror', 'refused']) { assert.equal((await use('/api/platform/connect', kind)).status, 409, kind); assert.equal((await s.state()).check.state, 'idle') }
  assert.equal((await use('/api/platform/connect', 'fine')).json.ok, true); assert.match((await s.state()).platform.text, /Playing with \(hidden\)/); await s.event('status', (e) => /\(hidden\)/.test(e.text)); await s.good('/api/platform/disconnect'); await stream.when('the late word came', (v) => /A late word about/.test(v.platform.text))
  await use('/api/platform/connect', 'broken-view'); const v = await s.state(); assert.equal(v.platform.status, 'error'); assert.match(v.platform.text, SENTENCE); await s.good('/api/session/emergency')
  for (const key of ['', '   ', 'short', 'with space in it', 'line\nbreak-123456', 'x'.repeat(600), 'umlaut-äöü-123', 5, null, { a: 1 }]) { const r = await s.post('/api/platform/test', { key }); assert.equal(r.status, 400, JSON.stringify(key)); assert.match(r.json.message, SENTENCE) }
  answers.push((await s.get('/api/export/session.json')).text, (await s.get('/api/export/decisions.csv')).text, (await s.get('/api/history')).text); for (const p of ['export/session.json', 'export/decisions.csv', 'history']) answers.push((await s.get('/api/' + p + '?source=platform')).text); s.send({ op: 'quit' }); await s.ended
  const files = fs.readdirSync(s.data, { recursive: true }).map((f) => path.join(s.data, f)).filter((f) => fs.statSync(f).isFile()).map((f) => fs.readFileSync(f, 'utf8')); assert.ok(files.length >= 2, 'settings and history')
  const everything = { answers: answers.join('\n'), states: JSON.stringify(stream.states), messages: JSON.stringify(s.events), log: s.log, files: files.join('\n') }
  for (const key of keys) for (const form of [key, encodeURIComponent(key), Buffer.from(key).toString('base64'), JSON.stringify(key).slice(1, -1), key.slice(-9)]) for (const [where, text] of Object.entries(everything)) assert.ok(!text.includes(form) && !text.includes(JSON.stringify(form).slice(1, -1)), 'found in ' + where + ': ' + form)
  assert.match(s.log, /socket failed for Authorization: Bearer \(hidden\)/)
})
