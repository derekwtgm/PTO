'use strict'
// Live states: pace, slow readers, dead connections. (Linux, web server alone)
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), net = require('node:net')
const { SERVICE, folder, openStream, request, wait, until } = require('./helpers.js')
const { Dashboard, MAX_STREAMS } = require(path.join(SERVICE, 'http.js'))

const token = 'd1'.repeat(32)
let rev = 0, built = 0, padding = ''
const counts = []
const dashboard = new Dashboard({ token, dir: folder('ui'), log: () => {}, routes: {}, state: () => { built++; return { v: 1, rev: ++rev, padding } } })
dashboard.on('dashboards', (n) => counts.push(n))
let port
test.before(async () => { port = await dashboard.listen(0) })
test.after(() => dashboard.close())
test.afterEach(async () => { for (const s of dashboard.streams) s.res.destroy(); padding = ''; await until('all closed', () => dashboard.dashboards === 0) })

/** Asks for the stream and then does not read. */
function lazyReader() {
  return new Promise((resolve) => {
    const socket = net.connect({ host: '127.0.0.1', port, highWaterMark: 1024 }, () => { socket.pause(); socket.write('GET /api/stream HTTP/1.1\r\nHost: 127.0.0.1:' + port + '\r\nAuthorization: Bearer ' + token + '\r\n\r\n'); resolve(socket) })
    socket.on('error', () => {})
  })
}

test('the first state comes at once, then one every 2 seconds', async () => {
  const s = await openStream(port, token), began = performance.now()
  assert.equal(s.status, 200); assert.match(s.headers['content-type'], /^application\/x-ndjson/); assert.equal(s.headers['cache-control'], 'no-store')
  await until('first state', () => s.states.length === 1, 200)
  await wait(4500)
  assert.equal(s.states.length, 3); assert.ok(s.times[2] - began > 3800 && s.times[2] - began < 4500, String(s.times[2] - began))
  assert.equal(s.last.ok, true)
  s.close(); await until('nobody left', () => dashboard.dashboards === 0, 300)
  const before = built; await wait(2300); assert.equal(built, before, 'no work without a dashboard')
  assert.deepEqual(counts, [1, 0])
})

test('at most 5 states per second, and the last change is always sent', async () => {
  const s = await openStream(port, token)
  await until('first', () => s.states.length)
  const end = performance.now() + 2000
  while (performance.now() < end) { dashboard.push(); await wait(3) }
  const last = ++rev
  dashboard.push(); await wait(300)
  assert.ok(s.states.length <= 13 && s.states.length >= 9, s.states.length + ' states in 2.3 seconds')
  for (let i = 1; i < s.times.length; i++) assert.ok(s.times[i] - s.times[i - 1] > 150, 'gap ' + (s.times[i] - s.times[i - 1]))
  assert.ok(s.last.rev > last)
  await wait(500); dashboard.push(); const at = performance.now(), n = s.states.length
  await until('a single change is sent at once', () => s.states.length > n, 100); assert.ok(performance.now() - at < 60)
})

test('a slow reader costs no memory, gets the newest state later, and does not slow down others', async () => {
  padding = 'x'.repeat(1e6)
  const quick = await openStream(port, token), lazy = await lazyReader()
  await until('two streams', () => dashboard.dashboards === 2)
  const stream = [...dashboard.streams].at(-1)
  let most = 0
  const end = performance.now() + 6000, before = process.memoryUsage().rss
  while (performance.now() < end) { dashboard.push(); most = Math.max(most, stream.res.writableLength + stream.res.socket.writableLength); await wait(20) }
  assert.ok(stream.waiting && stream.missed, 'the reader is behind'); assert.ok(most < 3 * padding.length, 'waiting bytes: ' + most)
  assert.ok(quick.states.length > 25, 'the other dashboard got ' + quick.states.length)
  assert.ok(process.memoryUsage().rss - before < 150e6, 'memory')
  assert.equal(dashboard.dashboards, 2, 'a slow dashboard is still a dashboard')
  padding = 'end'; dashboard.push(); await until('the others have it', () => quick.last.padding === 'end', 1000)
  let text = ''
  lazy.on('data', (d) => { text = (text + d).slice(-500) }); lazy.resume()
  await until('the newest state comes at once, not with the next beat after 2 seconds', () => text.includes('"padding":"end"'), 1200)
  assert.equal(stream.waiting, false)
  lazy.destroy()
})

test('closed, cut and half-closed connections are noticed at once', async () => {
  for (const how of ['destroy', 'end', 'resetAndDestroy']) {
    const socket = await lazyReader()
    socket.resume(); await until('connected', () => dashboard.dashboards === 1)
    const at = performance.now(); socket[how]()
    await until(how, () => dashboard.dashboards === 0, 500); assert.ok(performance.now() - at < 200, how)
  }
})

test('three dashboards at most, places become free again', async () => {
  assert.ok(MAX_STREAMS < 6, 'a browser opens six connections at most, and one must be free for "Stop"'); const all = []
  for (let i = 0; i < MAX_STREAMS; i++) all.push(await openStream(port, token))
  assert.equal(dashboard.dashboards, 3)
  const r = await request(port, '/api/stream', { token }); assert.equal(r.status, 429); assert.match(r.json.message, /Close the ones/); assert.equal(dashboard.dashboards, 3)
  all[0].close(); await until('one left', () => dashboard.dashboards === 2)
  all.push(await openStream(port, token)); assert.equal(all.at(-1).status, 200)
  dashboard.close()
  await until('all ended', () => all.every((s) => s.ended), 1000)
})
