'use strict'
// How the study library is connected to the service: its addresses, its part of the state, the room its requests have, and its end. The library here is a
// stand-in; the real one has its own tests (tests/library). (On Linux; with EMW_WINE the Windows files under Wine.)
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), http = require('node:http')
const { WINE, wait, until, programFolder, withFakePlatform, Service, request, raw } = require('./helpers.js')

const open = [], start = async (o = {}) => { const s = await Service.start(o); open.push(s); return s }
test.afterEach(async () => { for (const s of open.splice(0)) if (!s.exit) { s.child.stdin?.end(); await s.ended } })
const FAST = { tables: 2, mode: 'practice', seats: 4, stackBB: 20, speed: 'max' }

/** The program with a library made of this text; without one it is not a part of the program yet. */
const withLibrary = (text) => programFolder((a) => { withFakePlatform(a); const dir = path.join(a, 'service/library'); fs.rmSync(dir, { recursive: true, force: true }); if (text !== undefined) { fs.mkdirSync(dir); if (text !== null) fs.writeFileSync(path.join(dir, 'index.js'), text) } })
const CALCULATIONS = ['answer', 'node', 'compare', 'review', 'chart', 'training/start', 'training/answer', 'training/skip']      // whatever makes the solver work
const STAND_IN = `'use strict'
const fs = require('node:fs'), path = require('node:path'), { EventEmitter } = require('node:events')
exports.createLibrary = ({ dir, solver, history, session, log, UserError, ...more }) => {
  if (!solver.ask || !history.record || !session.view || Object.keys(more).length) throw new Error('not what was agreed')
  const events = new EventEmitter(), note = (text) => { fs.mkdirSync(dir, { recursive: true }); fs.appendFileSync(path.join(dir, 'notes.txt'), text + '\\\\n') }; let rev = 1, job = null, broken = false
  const count = (body) => ({ size: JSON.stringify(body).length })
  return {
    view() { if (broken) throw new Error('no view'); return { hands: 3, rev, job, last: null, problem: null } },
    routes: {
      'GET /api/library': () => ({ counts: { hands: 3 } }), 'GET /api/library/hands': (query) => ({ asked: query.get('text') }), 'POST /api/library/hand/change': count, 'POST /api/library/import': count,
      'POST /api/library/answer': async ({ ms = 0 }, left) => { note('answer'); left.addEventListener('abort', () => note('left')); await new Promise((r) => setTimeout(r, ms)); return {} }, 'POST /api/library/range/save': () => { throw new UserError('no-name', 'Give the range a name.') },
      'POST /api/library/review': () => { job = { id: 'aabbccdd', what: 'review', text: 'Reviewing a hand', progress: 0.5, cancel: true }; rev++; events.emit('change'); return { job: job.id } }, 'POST /api/library/hand/delete': () => { broken = true; return {} },
      ...Object.fromEntries(['node', 'compare', 'chart', 'training/start', 'training/answer', 'training/skip'].map((x) => ['POST /api/library/' + x, () => { note(x); return {} }])),
      'GET /api/library/export': () => ({ download: { name: 'hands.txt', type: 'text/plain; charset=utf-8', data: 'a hand' } }), 'GET /api/state': () => ({ taken: true }),
    },
    halt() { note('halt'); job = null; events.emit('change'); return Promise.reject(new Error('a job did not end')) },
    async close() { await new Promise((r) => setTimeout(r, 100)); note('close') }, on(name, f) { events.on(name, f); return this },
  }
}
`
const app = withLibrary(STAND_IN.replaceAll('\\\\n', '\\n')), notes = (s) => { try { return fs.readFileSync(path.join(s.data, 'library/notes.txt'), 'utf8').trim().split('\n') } catch { return [] } }

test('its addresses answer like all others, and its part of the state comes with every picture', async () => {
  const s = await start({ app }), stream = await s.stream(); assert.deepEqual(stream.states[0].library, { hands: 3, rev: 1, job: null, last: null, problem: null })
  assert.deepEqual((await s.get('/api/library')).json, { ok: true, counts: { hands: 3 } }); assert.deepEqual((await s.get('/api/library/hands?text=a%20b')).json, { ok: true, asked: 'a b' })
  const refused = await s.post('/api/library/range/save', {}); assert.deepEqual([refused.status, refused.json], [409, { ok: false, code: 'no-name', message: 'Give the range a name.' }]); assert.equal((await s.get('/api/library/import')).status, 405); assert.equal((await s.get('/api/library/nothing')).status, 404); assert.equal((await request(s.port, '/api/library')).status, 401)
  const file = await s.get('/api/library/export'); assert.deepEqual([file.text, file.headers['content-disposition']], ['a hand', 'attachment; filename="hands.txt"'])
  await s.good('/api/library/review', {}); const v = await stream.when('told at once', (x) => x.library.job, 1000); assert.deepEqual([v.library.rev, v.library.job.text], [2, 'Reviewing a hand'])
  assert.equal((await s.state()).app.version, '0.37.0', 'the library cannot take the place of another address')
})

test('its requests have more room, and all others have as much as before', async () => {
  // like a browser: the connection stays open, so a request that is refused can be sent to its end
  const s = await start({ app }), body = (n) => JSON.stringify({ x: 'y'.repeat(n - 8) }), post = (where, n) => request(s.port, where, { method: 'POST', token: s.token, body: body(n), headers: { Connection: 'keep-alive' } }), KB = 1024
  const status = async (where, n) => { const r = await post(where, n); if (r.status === 413) { assert.equal(r.json.code, 'too-big'); assert.match(r.json.message, where.startsWith('/api/library/') ? /^This is too much at once\. Divide it, / : /Reload the page and try again\.$/) } else if (r.status === 200) assert.equal(r.json.size, n); return r.status }
  assert.deepEqual([await status('/api/library/hand/change', 64 * KB), await status('/api/library/hand/change', 64 * KB + 1)], [200, 413])
  assert.deepEqual([await status('/api/library/import', 64 * KB + 1), await status('/api/library/import', 8192 * KB), await status('/api/library/import', 8192 * KB + 1)], [200, 200, 413], 'a text of 4 MB fits, also when every sign of it needs two')
  // the page can send a long text to its end, so it sees the answer; something without measure is refused before it is sent, and at all other addresses everything that is too long, as before
  assert.deepEqual([await status('/api/library/import', 40000 * KB), await status('/api/library/hand/change', 500 * KB)], [413, 413])
  const head = (where, n) => raw(s.port, 'POST ' + where + ' HTTP/1.1\r\nHost: 127.0.0.1:' + s.port + '\r\nAuthorization: Bearer ' + s.token + '\r\nContent-Length: ' + n + '\r\n\r\n{'); for (const [where, n] of [['library/import', 65537 * KB], ['library/hand/change', 513 * KB], ['session/start', 17 * KB], ['settings', 17 * KB]]) assert.match((await head('/api/' + where, n)).text, /^HTTP\/1\.1 413 /, where)
  for (const where of ['/api/session/start', '/api/table/hint', '/api/settings', '/api/profile/save']) assert.deepEqual([(await post(where, 16 * KB)).status !== 413, await status(where, 16 * KB + 1)], [true, 413], where)
  assert.equal((await s.state()).session.state, 'idle')
})

test('the emergency stop ends its work, and at the end of the program it can finish what it is writing', async () => {
  const s = await start({ app }), stream = await s.stream(); await s.good('/api/library/review', {}); await s.good('/api/session/start', { config: FAST }); await until('plays', async () => (await s.state()).session.totals.decisions > 2, 20000)
  await s.good('/api/session/emergency'); await stream.when('ended', (v) => v.session.state === 'emergency' && !v.library.job); assert.deepEqual(notes(s), ['halt']); await until('told in the log', () => /did not end cleanly: Error: a job did not end/.test(s.log)); assert.equal(s.exit, null, 'a part that does not end cleanly ends nothing else')
  s.send({ op: 'emergency', source: 'hotkey' }); await until('the key as well', () => notes(s).length === 2); s.send({ op: 'quit' }); assert.equal((await s.ended).code, 0); assert.deepEqual(notes(s), ['halt', 'halt', 'close'])
})

test('a calculation is not begun for a page that has given up waiting', { skip: WINE ? 'only on Linux, where a program can be stopped for a moment' : false }, async () => {
  const s = await start({ app }), send = async (where) => { const socket = require('node:net').connect(s.port, '127.0.0.1'); await new Promise((r) => socket.on('connect', r)); return () => socket.end('POST ' + where + ' HTTP/1.1\r\nHost: 127.0.0.1:' + s.port + '\r\nAuthorization: Bearer ' + s.token + '\r\nContent-Length: 2\r\n\r\n{}') }
  const all = await Promise.all(CALCULATIONS.map((x) => send('/api/library/' + x))); await s.state()
  s.child.kill('SIGSTOP'); for (const go of all) go(); await wait(300); s.child.kill('SIGCONT'); await s.state(); await wait(300); assert.deepEqual(notes(s), []); for (const x of CALCULATIONS) await until('told in the log: ' + x, () => s.log.includes('given up waiting for an answer: /api/library/' + x + '\n'))
  await s.good('/api/library/answer', {}); assert.deepEqual(notes(s), ['answer'])
})

test('when the page closes the connection, the library hears it at once and can end the calculation', async () => {
  const s = await start({ app }), asked = http.request({ host: '127.0.0.1', port: s.port, path: '/api/library/answer', method: 'POST', headers: { Authorization: 'Bearer ' + s.token } }).on('error', () => {}); asked.end('{"ms":60000}')
  await until('begun', () => notes(s).length === 1); asked.destroy(); await until('heard', () => notes(s).length === 2, 2000); await s.good('/api/library/answer', {}); await wait(100); assert.deepEqual(notes(s), ['answer', 'left', 'answer'], 'an answer that has arrived is no reason')
})

test('without the library, or with a damaged one, everything else works and the page can say why', async () => {
  const s = await start({ app: withLibrary(undefined) }); assert.equal((await s.state()).library, null); assert.equal((await s.get('/api/library')).status, 404); assert.doesNotMatch(s.log, /library/); await s.good('/api/session/start', { config: FAST }); s.send({ op: 'quit' }); assert.equal((await s.ended).code, 0)
  for (const [name, text] of [['its first file is missing', null], ['its first file is cut off', STAND_IN.slice(0, 900)], ['it does not start', 'exports.createLibrary = () => { throw new Error("no") }']]) {
    const x = await start({ app: withLibrary(text) }), { library } = await x.state(); assert.deepEqual(library, { hands: 0, rev: 0, job: null, last: null, problem: 'The study library could not be loaded. Press "Repair files". The tables still work.' }, name); await until('told in the log', () => /The study library could not be loaded: /.test(x.log)); await x.stream(); await x.good('/api/session/start', { config: FAST }); await until('plays', async () => (await x.state()).session.totals.decisions > 2, 20000)
    await x.good('/api/session/emergency'); x.send({ op: 'quit' }); assert.equal((await x.ended).code, 0); if (WINE) break
  }
  const y = await start({ app }); await y.post('/api/library/hand/delete', {}); const v = await y.state(); assert.match(v.library.problem, /could not be loaded/); assert.equal(v.session.state, 'idle'); await until('told in the log', () => /The view of the study library failed: Error: no view/.test(y.log))
})
