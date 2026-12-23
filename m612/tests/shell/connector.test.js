'use strict'
// The whole service with the real connector and the real solver. The platform is the stand-in of tests/platforms, on this
// computer: in the copy of the program folder the connector's address is replaced. (Linux)
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { wait, until, programFolder, Service } = require('./helpers.js')
const { serve } = require('../platforms/ws-server.js'), { MockOpenPoker } = require('../platforms/mock-openpoker.js')

const KEY = 'bot_live_"q\\8Zx/+=3vKp', SENTENCE = /^[A-Z0-9"].*[.…!]$/, FAST = { tables: 1, mode: 'practice', seats: 6, stackBB: 20, speed: 'max', blinds: 'fixed', payouts: 'winner', seed: 77 }
let server, app, s, refuse = 0
const rooms = []
test.before(async () => {
  server = await serve((peer) => {
    const room = { peer, over: false, game: new MockOpenPoker({ seed: 6, send: (t) => peer.send(t) }) }; rooms.push(room)
    peer.on('text', (t) => room.game.receive(t)); peer.on('closed', () => { room.over = true }); room.game.open()
  }, () => refuse)
  app = programFolder((a) => { const file = path.join(a, 'service/platforms/openpoker.js'), text = fs.readFileSync(file, 'utf8'); assert.equal(text.split("'wss://openpoker.ai/ws'").length, 2); fs.writeFileSync(file, text.replace("'wss://openpoker.ai/ws'", "'ws://127.0.0.1:" + server.port + "/ws'")) })
})
test.after(() => server.close())
test.beforeEach(async () => { s = await Service.start({ app }); refuse = 0; rooms.length = 0 })
test.afterEach(async () => { if (!s.exit) s.send({ op: 'quit' }); await s.ended; assert.equal(s.exit.code, 0) })
const platform = async () => (await s.state()).platform, playing = () => until('an action was accepted', async () => (await platform()).confirmed >= 3, 20000)

test('test the key, connect, play, disconnect; the key never appears', async () => {
  const stream = await s.stream(); assert.equal((await platform()).verified, false)
  const tested = await s.good('/api/platform/test', { key: KEY }); assert.match(tested.text, SENTENCE); await until('gone again', () => rooms.length === 1 && rooms[0].over); assert.equal((await platform()).status, 'off')
  for (const form of ['Bearer ' + KEY, 'Authorization: Bearer ' + KEY + '\r\n', '"' + KEY + '"', "'authorization:bearer " + KEY + "'", '\u200b' + KEY]) assert.equal((await s.post('/api/platform/test', { key: form })).status, 200, form)
  for (const wrong of ['Bearer', '"" ', KEY.slice(0, 8) + '\n' + KEY.slice(8), 'Bearer ' + KEY + ' ' + KEY]) assert.equal((await s.post('/api/platform/test', { key: wrong })).status, 400, wrong)
  const connected = await s.good('/api/platform/connect', { key: ' ' + KEY + '\n' }); assert.match(connected.text, SENTENCE); await playing()
  const v = await platform(); assert.equal(v.status, 'playing'); assert.ok(v.decisions >= v.confirmed); assert.ok(v.table.seats.length > 1 && v.table.decision.choices.length); await until('told', () => { const e = s.events.at(-1); return e.playing && e.state === 'idle' && /Playing hand/.test(e.text) })
  const refused = (await s.post('/api/session/start', { config: FAST })).json, { session } = await s.state(); assert.deepEqual([refused.code, refused.message, session.can.start, session.can.emergency], ['platform-connected', session.waits, false, true]); assert.match(session.waits, /^A bot platform is connected\. Press Disconnect on the page "Bot platforms" first/); await s.good('/api/platform/disconnect'); await until('left', () => rooms.at(-1).over); assert.deepEqual(rooms.at(-1).game.problems, [])
  await until('told', () => !s.events.at(-1).playing); const kept = (await s.get('/api/history?source=platform')).json; assert.ok(kept.decisions.length >= 3 && kept.decisions.every((d) => d.source === 'openpoker')); await s.good('/api/session/start', { config: FAST })
  assert.ok(server.requests.every((r) => r.headers.authorization === 'Bearer ' + KEY && r.url === '/ws')); const all = s.log + JSON.stringify(stream.states) + JSON.stringify(s.events) + JSON.stringify(kept); for (const form of [KEY, JSON.stringify(KEY).slice(1, -1), encodeURIComponent(KEY), KEY.slice(-8)]) assert.ok(!all.includes(form) && !all.includes(JSON.stringify(form).slice(1, -1)))
})

test('the platform and the simulator have records of their own, on the screen, in the downloads and on the disk', async () => {
  await s.stream(); await s.good('/api/platform/connect', { key: KEY }); await until('hands were finished', async () => (await platform()).hands >= 2, 30000); await s.good('/api/platform/disconnect')
  const own = (await s.get('/api/history?source=platform&limit=1000')).json, sources = (list) => [...new Set(list.map((x) => x.source))]
  assert.deepEqual([sources(own.decisions), sources(own.hands)], [['openpoker'], ['openpoker']]); assert.ok(own.hands.length >= 2 && own.hands.every((h) => SENTENCE.test(h.text + '.')) && own.stats.byPosition.length > 1)
  assert.deepEqual((await s.get('/api/history')).json.decisions, [], 'the list of the simulator is still empty'); assert.equal((await s.get('/api/history?source=other')).status, 400)
  await s.good('/api/session/start', { config: FAST }); await until('the simulator plays', async () => (await s.state()).session.totals.hands >= 2, 20000); await s.good('/api/session/stop')
  const simulator = (await s.get('/api/history?limit=1000')).json; assert.deepEqual([sources(simulator.decisions), sources(simulator.hands)], [['simulator'], ['simulator']]); assert.deepEqual((await s.get('/api/history?source=platform&limit=1000')).json, own, 'the simulator does not touch the records of the platform')
  const csv = await s.get('/api/export/decisions.csv?source=platform'), json = await s.get('/api/export/session.json?source=platform'); assert.match(csv.headers['content-disposition'], /filename="EightMax-platform-decisions-[\d-]+\.csv"/); assert.match(json.headers['content-disposition'], /filename="EightMax-platform-[\d-]+\.json"/)
  assert.equal(csv.text.trim().split('\r\n').length, own.decisions.length + 1); assert.deepEqual([json.json.session.source, json.json.decisions.length, json.json.hands.length, json.json.summary.hands, json.json.summary.decisions], ['openpoker', own.decisions.length, own.hands.length, own.hands.length, own.decisions.length])
  s.send({ op: 'quit' }); await s.ended; const files = fs.readdirSync(path.join(s.data, 'history')).map((f) => fs.readFileSync(path.join(s.data, 'history', f), 'utf8').trim().split('\n').map((l) => JSON.parse(l))); assert.equal(files.length, 2)
  for (const [source, list] of [['openpoker', own], ['simulator', simulator]]) { const f = files.find((x) => x[0].source === source), count = (kind) => f.filter((x) => x.kind === kind).length; assert.deepEqual([f[0].kind, f[0].source, f.at(-1).kind, count('decision'), count('hand')], ['session', source, 'end', list.decisions.length, list.hands.length], source) }
})

test('emergency stop by the key combination leaves the platform at once', async () => {
  await s.stream(); await s.good('/api/platform/connect', { key: KEY }); await playing(); s.send({ op: 'emergency', source: 'hotkey' }); await until('left', () => rooms.at(-1).over, 1000); const { actions } = rooms.at(-1).game; await wait(400); assert.equal(rooms.at(-1).game.actions, actions)
  const v = await s.state(); assert.equal(v.session.state, 'emergency'); assert.notEqual(v.platform.status, 'playing'); assert.equal((await s.post('/api/platform/connect', { key: KEY })).json.code, 'emergency'); await s.good('/api/session/reset'); await s.good('/api/platform/connect', { key: KEY }); await playing()
})

test('the dashboard is closed: the program leaves the platform after five seconds', async () => {
  const stream = await s.stream(); await s.good('/api/platform/connect', { key: KEY }); await playing(); stream.close(); const began = performance.now(); await until('left', () => rooms.at(-1).over, 7000); assert.ok(performance.now() - began > 4500); assert.match((await platform()).text, /The dashboard was closed/)
})

test('a refused key and a platform that is not there: a sentence, and the program goes on', async () => {
  await s.stream(); refuse = 401
  for (const where of ['test', 'connect']) { const r = await s.post('/api/platform/' + where, { key: KEY }); assert.equal(r.status, 409); assert.equal(r.json.code, 'not-accepted'); assert.match(r.json.message, /did not accept the connection.*try again\.$/) }
  assert.equal((await platform()).status, 'error'); await s.good('/api/session/start', { config: FAST }); await until('plays', async () => (await s.state()).session.totals.decisions > 2, 10000)
})
