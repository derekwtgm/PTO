'use strict'
// The web server alone: who gets in, what every answer looks like, and what happens with bad, slow or huge requests. (Linux)
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), net = require('node:net')
const { spawn } = require('node:child_process')
const { SERVICE, folder, request, raw, openStream, wait, until } = require('./helpers.js')
const { Dashboard, HEADERS, BODY_LIMIT } = require(path.join(SERVICE, 'http.js')), { UserError } = require(path.join(SERVICE, 'errors.js'))

const token = 'c0'.repeat(32), logged = [], got = []
const ui = folder('ui')
fs.mkdirSync(path.join(ui, 'fonts'))
for (const [name, text] of [['index.html', '<!doctype html><title>x</title>'], ['app.css', 'body{}'], ['kit.js', '1'], ['fonts/a.woff2', 'f'], ['notes.md', 'secret'], ['.hidden.js', 'secret'], ['two words.js', 'secret']]) fs.writeFileSync(path.join(ui, name), text)
fs.writeFileSync(path.join(ui, '..', 'outside.js'), 'secret')
const dashboard = new Dashboard({ token, dir: ui, log: (t) => logged.push(t), state: () => ({ v: 1, rev: 1 }), times: { headersMs: 1000, requestMs: 1500 }, begins: ['/api/begin'], routes: {
  'POST /api/begin': (body) => { got.push(body); return {} },
  'POST /api/thing': (body) => { got.push(body); return { echo: body } },
  'POST /api/refused': () => { throw new UserError('not-now', 'Not now. Try later.') },
  'POST /api/broken': () => { throw new Error('inner detail /home/somebody') },
  'POST /api/later': async () => { await wait(20); throw new UserError('late', 'Still not.') },
  'GET /api/list': (query) => ({ table: query.get('table') }),
  'GET /api/file': () => ({ download: { name: 'x.csv', type: 'text/csv; charset=utf-8', data: 'a,ä' } }),
  'GET /api/pieces': (query) => ({ download: { name: 'x.json', type: 'application/json; charset=utf-8', data: pieces(Number(query.get('n')), Number(query.get('size')), Number(query.get('wrong') ?? -1), query.get('told')) } }),
} })
const made = { pieces: 0, over: 0 }
/** So many pieces of a file, each with its number and as many letters of two bytes as wanted. At the piece "wrong" something goes wrong: told, or a fault of the program. */
async function* pieces(n, size, wrong, told) {
  try { for (let i = 0; i < n; i++) { if (i === wrong) throw told ? new UserError('not-read', told) : new Error('inner detail'); made.pieces++; await null; yield i + ' ' + 'ä'.repeat(size) + '\n' } } finally { made.over++ }
}
let port
test.before(async () => { port = await dashboard.listen(0) })
test.after(() => dashboard.close())
const call = (where, o = {}) => request(port, where, { token, ...o })

function proper(r, what) {
  for (const [k, v] of Object.entries(HEADERS)) assert.equal(r.headers[k.toLowerCase()], v, what + ': header ' + k)
  assert.ok(!('x-powered-by' in r.headers) && !('access-control-allow-origin' in r.headers) && !('set-cookie' in r.headers), what)
  if (r.status >= 400 && r.json) { assert.equal(r.json.ok, false); assert.match(r.json.code, /^[a-z-]+$/); assert.match(r.json.message, /^[A-Z].*\.$/) }
}
/** Headers of an answer to raw bytes. */
const parsed = (r) => ({ ...r, headers: Object.fromEntries(r.text.split('\r\n\r\n')[0].split('\r\n').slice(1).map((l) => [l.slice(0, l.indexOf(':')).toLowerCase(), l.slice(l.indexOf(':') + 2)])), json: (() => { try { return JSON.parse(r.text.split('\r\n\r\n')[1]) } catch { return null } })() })

test('the policy is the one of the specification', () => {
  const spec = fs.readFileSync(path.join(__dirname, '../../SPEC.md'), 'utf8')
  assert.ok(spec.includes('`Content-Security-Policy: ' + HEADERS['Content-Security-Policy'] + '`'))
  for (const h of ['Cache-Control', 'X-Content-Type-Options', 'Referrer-Policy', 'Cross-Origin-Resource-Policy', 'X-Frame-Options']) assert.ok(spec.replace(/\s+/g, ' ').includes('`' + h + ': ' + HEADERS[h] + '`'), h)
})

test('page files need no token, everything under /api/ does', async () => {
  for (const [where, type] of [['/', 'text/html; charset=utf-8'], ['/index.html', 'text/html; charset=utf-8'], ['/app.css', 'text/css; charset=utf-8'], ['/kit.js', 'text/javascript; charset=utf-8'], ['/fonts/a.woff2', 'font/woff2'], ['/kit.js?v=2', 'text/javascript; charset=utf-8']]) {
    const r = await request(port, where)
    assert.equal(r.status, 200, where); assert.equal(r.headers['content-type'], type); proper(r, where)
  }
  for (const where of ['/api/state', '/api/stream', '/api/thing', '/api/nothing', '/api/']) {
    const r = await request(port, where)
    assert.equal(r.status, 401, where); assert.equal(r.json.code, 'not-connected'); proper(r, where)
  }
  assert.equal((await call('/api/state')).json.v, 1)
})

test('only the exact token counts', async () => {
  const wrong = [undefined, '', 'Bearer', 'Bearer ', 'Bearer ' + token.slice(0, -1), 'Bearer ' + token + '0', 'Bearer ' + 'c1'.repeat(32), token, 'bearer ' + token, 'Basic ' + token, 'Bearer  ' + token, 'Bearer ' + token.toUpperCase(), 'Bearer ' + token + ', Bearer ' + token, 'undefined']
  for (const Authorization of wrong) assert.equal((await request(port, '/api/state', { headers: { Authorization } })).status, 401, String(Authorization))
  assert.equal((await request(port, '/api/state?token=' + token)).status, 401)
  assert.equal((await call('/api/state')).status, 200)
})

test('only our own address and our own page', async () => {
  for (const Host of ['127.0.0.1', 'localhost', '127.0.0.1:' + (port + 1), 'evil.example', 'evil.example:' + port, '127.0.0.1:' + port + '.', '127.0.0.1:' + port + '.evil.example', '[::1]:' + port, '0.0.0.0:' + port, ' ']) {
    for (const where of ['/', '/api/state']) { const r = await call(where, { headers: { Host } }); assert.equal(r.status, Host === ' ' ? r.status : 403, Host); assert.notEqual(r.status, 200, Host); proper(r, Host) }
  }
  for (const Host of ['127.0.0.1:' + port, 'localhost:' + port]) assert.equal((await call('/api/state', { headers: { Host } })).status, 200)
  for (const Origin of ['null', 'http://evil.example', 'https://127.0.0.1:' + port, 'http://127.0.0.1', 'http://127.0.0.1:' + (port + 1), 'http://127.0.0.1:' + port + '/', '', 'file://']) {
    for (const where of ['/', '/api/state']) { const r = await call(where, { headers: { Origin } }); assert.equal(r.status, 403, 'Origin ' + Origin); proper(r, Origin) }
  }
  for (const Origin of ['http://127.0.0.1:' + port, 'http://localhost:' + port]) assert.equal((await call('/api/thing', { method: 'POST', body: {}, headers: { Origin } })).status, 200)
})

test('somebody else does not keep a connection, the dashboard does', async () => {
  const own = 'Host: 127.0.0.1:' + port + '\r\n', auth = 'Authorization: Bearer ' + token + '\r\n', ask = (where, headers) => 'GET ' + where + ' HTTP/1.1\r\n' + headers + '\r\n'
  // names below .localhost lead to this PC without any DNS, and a page may ask six times under each of them
  for (const [what, bytes, status] of [['another name', ask('/', 'Host: h1.localhost:' + port + '\r\n'), 403], ['another page', ask('/api/state', own + 'Origin: http://evil.example\r\n'), 403], ['no token', ask('/api/state', own), 401], ['a wrong token', ask('/api/stream', own + 'Authorization: Bearer x\r\n'), 401], ['two hosts', ask('/', own + own), 400], ['a file of the page', ask('/kit.js', own), 200], ['a file of the page, with a wrong token', ask('/', own + 'Authorization: Bearer x\r\n'), 200]]) {
    const r = parsed(await raw(port, bytes, { limit: 1500 })); assert.equal(r.status, status, what); assert.equal(r.headers.connection, 'close', what); assert.ok(r.ms < 1000, what); proper(r, what)
  }
  for (const where of ['/kit.js', '/api/state']) assert.equal((await raw(port, ask(where, own).repeat(9), { limit: 1500 })).text.split('HTTP/1.1 ').length, 2, 'many questions at once get one answer, and no work is done for the others')
  for (let round = 0; round < 3; round++) await Promise.all(Array.from({ length: 60 }, (_, i) => raw(port, ask('/api/state', 'Host: h' + i + '.localhost:' + port + '\r\n'), { limit: 3000 })))
  assert.equal((await call('/api/state')).status, 200)
  for (const where of ['/api/state', '/kit.js']) await assert.rejects(raw(port, ask(where, own + auth), { limit: 700 }), /kept the connection open.*200 OK/s, 'a second question of the dashboard needs no new connection')
})

test('missing and doubled headers are refused', async () => {
  const auth = 'Authorization: Bearer ' + token + '\r\n', host = 'Host: 127.0.0.1:' + port + '\r\n', end = 'Connection: close\r\n\r\n'
  const cases = { 'no host': auth, 'two hosts': host + host + auth, 'second host differs': host + 'Host: evil.example\r\n' + auth, 'two tokens': host + auth + auth, 'wrong and right token': host + 'Authorization: Bearer x\r\n' + auth, 'two origins': host + auth + ('Origin: http://127.0.0.1:' + port + '\r\n').repeat(2) }
  for (const [name, headers] of Object.entries(cases)) for (const where of ['/api/state', '/']) {
    const r = parsed(await raw(port, 'GET ' + where + ' HTTP/1.1\r\n' + headers + end))
    assert.equal(r.status, 400, name); proper(r, name)
  }
  for (const [name, headers] of Object.entries({ 'two lengths': 'Content-Length: 2\r\nContent-Length: 2\r\n', 'different lengths': 'Content-Length: 2\r\nContent-Length: 3\r\n', 'length and chunks': 'Content-Length: 2\r\nTransfer-Encoding: chunked\r\n', 'bad length': 'Content-Length: -1\r\n' })) {
    const before = got.length, r = parsed(await raw(port, 'POST /api/thing HTTP/1.1\r\n' + host + auth + headers + end + '{}'))
    assert.equal(r.status, 400, name); proper(r, name); assert.equal(got.length, before, name)
  }
})

test('only the listed files, whatever the path looks like', async () => {
  const paths = ['/../outside.js', '/%2e%2e/outside.js', '/..%2foutside.js', '/..%5coutside.js', '/..\\outside.js', '//outside.js', '/./kit.js', '/fonts/../kit.js', '/%6bit.js', '/kit.js%00', '/kit.js/', '/KIT.JS', '/notes.md', '/.hidden.js', '/two%20words.js',
    '/fonts', '/fonts/', '/service/main.js', '/build.json', '/C:/Windows/win.ini', '/etc/passwd', '/index.html;x', '/__proto__', '/constructor', '*', 'http://127.0.0.1:' + port + '/kit.js', 'kit.js']
  for (const p of paths) {
    const r = parsed(await raw(port, 'GET ' + p + ' HTTP/1.1\r\nHost: 127.0.0.1:' + port + '\r\nConnection: close\r\n\r\n'))
    assert.ok(r.status === 404 || r.status === 400, p + ' gave ' + r.status); assert.ok(!r.text.includes('secret'), p); proper(r, p)
  }
  for (const p of ['/%61pi/state', '/API/state', '//api/state', '/x/../api/state']) assert.equal((await call(p)).status, 404, p)
  assert.equal((await call('/api/../api/state')).status, 404)
})

test('a missing page file says what to do', async () => {
  const r = await request(port, '/app.js')
  assert.equal(r.status, 404); assert.match(r.text, /Check & repair/); assert.match(r.headers['content-type'], /^text\/plain/); proper(r, 'missing')
})

test('wrong methods and unknown requests', async () => {
  for (const [method, where, status, allow] of [['POST', '/', 405, 'GET'], ['PUT', '/kit.js', 405, 'GET'], ['OPTIONS', '/', 405, 'GET'], ['GET', '/api/thing', 405, 'POST'], ['DELETE', '/api/thing', 405, 'POST'], ['OPTIONS', '/api/thing', 405, 'POST'], ['TRACE', '/api/state', 405, 'GET'], ['POST', '/api/state', 405, 'GET'], ['POST', '/api/stream', 405, 'GET'], ['PATCH', '/api/list', 405, 'GET'], ['POST', '/api/unknown', 404], ['GET', '/api/thing/', 404]]) {
    const r = await call(where, { method })
    assert.equal(r.status, status, method + ' ' + where); assert.equal(r.headers.allow, allow); proper(r, where)
  }
  assert.equal((await call('/', { method: 'HEAD' })).status, 405)
  const c = await raw(port, 'CONNECT example.com:443 HTTP/1.1\r\nHost: 127.0.0.1:' + port + '\r\n\r\n')
  assert.ok(!c.text.includes(' 200'))
})

test('bodies: JSON objects up to 16 KiB', async () => {
  const post = (body, headers) => call('/api/thing', { method: 'POST', body, headers })
  assert.deepEqual((await post(undefined)).json, { ok: true, echo: {} })
  assert.deepEqual((await post('{"a":"ä€"}')).json.echo, { a: 'ä€' })
  const full = JSON.stringify({ a: 'x'.repeat(BODY_LIMIT - 8) })
  assert.equal(full.length, BODY_LIMIT); assert.equal((await post(full)).status, 200)
  for (const [what, body] of [['array', '[]'], ['null', 'null'], ['number', '5'], ['text', '"x"'], ['broken', '{"a":'], ['not UTF-8', Buffer.from([0x7b, 0x22, 0xff, 0x22, 0x3a, 0x31, 0x7d])], ['two objects', '{}{}']]) {
    const r = await post(body); assert.equal(r.status, 400, what); assert.equal(r.json.code, 'bad-json'); proper(r, what)
  }
  const before = got.length
  const big = await post(full + ' ')
  assert.equal(big.status, 413); proper(big, 'too big'); assert.equal(big.headers.connection, 'close')
  // without a length, in pieces, and never ending
  const chunk = '4000\r\n' + 'x'.repeat(0x4000) + '\r\n', head = 'POST /api/thing HTTP/1.1\r\nHost: 127.0.0.1:' + port + '\r\nAuthorization: Bearer ' + token + '\r\nTransfer-Encoding: chunked\r\n\r\n'
  const r = parsed(await raw(port, head + chunk + chunk + chunk))
  assert.equal(r.status, 413); proper(r, 'pieces'); assert.ok(r.ms < 1500, 'closed after ' + r.ms)
  // a huge announced body is refused before it is sent, also without a token
  for (const auth of ['Authorization: Bearer ' + token + '\r\n', '']) { const h = await raw(port, 'POST /api/thing HTTP/1.1\r\nHost: 127.0.0.1:' + port + '\r\n' + auth + 'Content-Length: 5000000000\r\n\r\n{'); assert.equal(h.status, auth ? 413 : 401); assert.ok(h.ms < 1500) }
  assert.equal(got.length, before)
})

test('slow and silent connections are closed', async () => {
  const head = 'POST /api/thing HTTP/1.1\r\nHost: 127.0.0.1:' + port + '\r\nAuthorization: Bearer ' + token + '\r\n', before = got.length
  const [half, silent, body, junk, long] = await Promise.all([raw(port, head), raw(port, ''), raw(port, head + 'Content-Length: 10\r\n\r\n{'), raw(port, '\x16\x03\x01\x02\x00\x01hello\r\n\r\n'), raw(port, 'GET / HTTP/1.1\r\nX: ' + 'y'.repeat(20000) + '\r\n\r\n')])
  for (const [name, r, status] of [['half a head', half, 408], ['nothing at all', silent, 408], ['half a body', body, 408], ['not HTTP', junk, 400], ['endless head', long, 431]]) {
    assert.equal(r.status, status, name); proper(parsed(r), name); assert.ok(r.ms < 4000, name + ' ' + r.ms)
  }
  assert.equal(got.length, before)
  assert.equal((await call('/api/state')).status, 200)
})

// The client is a program of its own, because this one stands still in between, like the service on a PC that is much too busy.
const CLIENT = `const s = require('node:net').connect(+process.argv[1], '127.0.0.1', () => process.stdout.write('here')); s.on('error', () => {})
s.on('data', (d) => { process.stdout.write(d); s.destroy() })
process.stdin.once('data', () => { s.write(process.argv[2].replaceAll('|', '\\r\\n')); if (process.argv[3] === 'leaves') setTimeout(() => s.destroy(), 60); process.stdin.destroy() })`
test('a page that has given up waiting: nothing begins behind its back, but what it wanted to end does end', async () => {
  for (const [where, how, done] of [['/api/begin', 'leaves', 0], ['/api/begin', 'waits', 1], ['/api/thing', 'leaves', 1]]) for (let round = 0; round < 3; round++) {
    const before = got.length, log = logged.length, child = spawn(process.execPath, ['-e', CLIENT, port, 'POST ' + where + ' HTTP/1.1|Host: 127.0.0.1:' + port + '|Authorization: Bearer ' + token + '|Content-Length: 2||{}', how], { stdio: ['pipe', 'pipe', 'inherit'] })
    let said = ''; child.stdout.on('data', (d) => { said += d }); const over = new Promise((r) => child.on('close', r))
    while (!said) await wait(5)
    await wait(20); await new Promise((r) => child.stdin.write('now', r)); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 350)      // nothing at all happens here for 350 ms
    await over; await wait(50); const what = where + ', the page ' + how + ', round ' + round
    assert.equal(got.length - before, done, what); assert.equal(/ 200 OK/.test(said), how === 'waits', what); assert.equal(logged.splice(log).some((l) => /has given up waiting/.test(l)), done === 0, what)
  }
})

test('errors: a sentence for the user, details only in the log', async () => {
  const refused = await call('/api/refused', { method: 'POST' }); assert.equal(refused.status, 409); assert.deepEqual(refused.json, { ok: false, code: 'not-now', message: 'Not now. Try later.' }); proper(refused, 'refused')
  assert.equal((await call('/api/later', { method: 'POST' })).json.code, 'late')
  assert.equal(logged.length, 0, logged.join())
  const broken = await call('/api/broken', { method: 'POST' })
  assert.equal(broken.status, 500); assert.equal(broken.json.code, 'internal'); assert.ok(!broken.text.includes('detail')); proper(broken, 'broken')
  assert.match(logged.join(), /POST \/api\/broken failed: Error: inner detail/)
})

test('queries and downloads', async () => {
  assert.equal((await call('/api/list?table=3&x=1')).json.table, '3'); assert.equal((await call('/api/list')).json.table, null)
  const r = await call('/api/file')
  assert.equal(r.text, 'a,ä'); assert.equal(r.headers['content-disposition'], 'attachment; filename="x.csv"'); assert.equal(r.headers['content-length'], '4'); proper(r, 'download')
})

test('a file that is made while it is sent: whole and in its order, no faster than it is taken, and never half of it as a whole one', async () => {
  const text = Array.from({ length: 300 }, (_, i) => i + ' ' + 'ä'.repeat(20000) + '\n').join(''), r = await call('/api/pieces?n=300&size=20000'); assert.equal(r.text, text); assert.equal(r.status, 200); assert.equal(r.headers['content-disposition'], 'attachment; filename="x.json"'); assert.equal(r.headers['content-type'], 'application/json; charset=utf-8'); proper(r, 'pieces'); assert.deepEqual(made, { pieces: 300, over: 1 })
  // what goes wrong before the first piece is told; later the connection is cut, and the reason is in the log
  const log = logged.length, refused = await call('/api/pieces?n=9&size=9&wrong=0&told=Not%20now.'); assert.deepEqual([refused.status, refused.json], [409, { ok: false, code: 'not-read', message: 'Not now.' }]); proper(refused, 'refused'); assert.equal(logged.length, log)
  const broken = await call('/api/pieces?n=9&size=9&wrong=0'); assert.equal(broken.status, 500); assert.ok(!broken.text.includes('detail')); assert.match(logged.at(-1), /inner detail/)
  await assert.rejects(call('/api/pieces?n=9&size=9&wrong=5'), /aborted|hang up|ECONNRESET/); assert.match(logged.at(-1), /^The file of \/api\/pieces could not be made to its end: Error: inner detail/); assert.equal(made.over, 4)
  // a page that takes nothing: only little is made in advance, and nothing any more when the page is gone
  const before = made.pieces, socket = net.connect(port, '127.0.0.1'); socket.on('error', () => {}); socket.pause(); socket.write('GET /api/pieces?n=5000&size=50000 HTTP/1.1\r\nHost: 127.0.0.1:' + port + '\r\nAuthorization: Bearer ' + token + '\r\n\r\n')
  let had = -1; while (made.pieces !== had || had === before) { had = made.pieces; await wait(200) } assert.ok(had - before < 500, had - before + ' of 5000 pieces were made in advance'); const over = made.over; socket.destroy(); for (let i = 0; i < 100 && made.over === over; i++) await wait(20)
  assert.equal(made.over, over + 1); assert.ok(made.pieces - had <= 1); assert.equal((await call('/api/state')).status, 200)
})

test('listens only on this PC and survives many connections', async () => {
  assert.equal(dashboard.server.address().address, '127.0.0.1')
  const open = Array.from({ length: 100 }, () => net.connect(port, '127.0.0.1').on('error', () => {}))
  await wait(300); assert.equal((await call('/api/state')).status, 200, 'while a hundred others say nothing'); open.forEach((s) => s.destroy()); await wait(50)
  assert.equal((await call('/api/state')).status, 200)
})

test('without the key nobody uses up the connections: files of the page, half a request, answers that are not read', async () => {
  const own = 'GET /kit.js HTTP/1.1\r\nHost: 127.0.0.1:' + port + '\r\n', stream = await openStream(port, token), socket = net.connect(port, '127.0.0.1'); let said = ''; socket.on('data', (d) => { said += d })
  /** The connection of the dashboard on which it stops play. It was there first, and it is quiet meanwhile. */
  const ask = async () => { said = ''; socket.write('GET /api/state HTTP/1.1\r\nHost: 127.0.0.1:' + port + '\r\nAuthorization: Bearer ' + token + '\r\n\r\n'); await until('the dashboard is heard', () => /200 OK/.test(said) && said.endsWith('}'), 5000) }; await ask()
  for (const [what, bytes] of [['files', own + '\r\n'], ['half a request', own], ['answers that are not read', (own + '\r\n').repeat(60)]]) for (let round = 0; round < 2; round++) {
    const open = Array.from({ length: 80 }, () => { const s = net.connect(port, '127.0.0.1').on('error', () => {}); s.pause(); s.write(bytes); return s }); await wait(150)
    assert.equal((await call('/api/state')).status, 200, what); await ask(); assert.ok(dashboard.server._connections <= 40, what + ': ' + dashboard.server._connections); assert.equal(dashboard.dashboards, 1); open.forEach((s) => s.destroy()); await wait(20)
  }
  stream.close(); socket.destroy()
})
