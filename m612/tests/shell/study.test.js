'use strict'
// "Solver study": starting and ending the real full solver (its Linux build), and programs that misbehave. (Linux)
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), net = require('node:net'), os = require('node:os'), path = require('node:path'), { createHash } = require('node:crypto')
const { SERVICE, INPUTS, ROOT, folder, until, wait, request, processes } = require('./helpers.js')
const { Study, TEXT } = require(path.join(SERVICE, 'study.js'))
process.env.HOME = folder('home')                  // the program saves its own work below the user's folder

const PIN = require(path.join(ROOT, 'tools/inputs.json')).linux['solver/eightmax'].sha256, alive = (pid) => fs.existsSync('/proc/' + pid)
const real = () => { const exe = path.join(folder('study'), 'eightmax'); fs.copyFileSync(path.join(INPUTS, 'linux/eightmax'), exe); fs.chmodSync(exe, 0o755); return exe }
/** A stand-in program with its own hash. */
const script = (text) => { const exe = path.join(folder('study'), 'eightmax'); fs.writeFileSync(exe, '#!' + process.execPath + '\n' + text, { mode: 0o755 }); return { exe, sha256: createHash('sha256').update(fs.readFileSync(exe)).digest('hex') } }
const all = []
function make(o) { const log = [], s = Object.assign(new Study({ exe: real(), sha256: PIN, dir: folder('data'), log: (t) => log.push(t), ...o }), { lines: log, seen: [] }); s.on('change', () => s.seen.push(s.view().status)); all.push(s); return s }
test.afterEach(async () => { for (const s of all.splice(0)) await s.stop() })
const sentence = (view) => assert.match(view.text, /^[A-Z].*[.…]$/)

test('starts without a browser, answers on its own address, ends completely', async () => {
  const s = make(); assert.deepEqual(s.view(), { status: 'off', url: null, text: TEXT.off })
  s.start(); s.start(); assert.equal(s.view().status, 'starting'); sentence(s.view())
  await until('running', () => s.view().status === 'running', 20000); s.start()
  assert.deepEqual(s.seen, ['starting', 'running']); const { url } = s.view(); assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/$/); sentence(s.view())
  const found = processes(s.exe); assert.equal(found.length, 1, 'one program, however often Start was pressed')
  const page = await request(new URL(url).port, '/'); assert.equal(page.status, 200); assert.match(page.text, /EightMax/)
  const at = '/proc/' + found[0] + '/', half = Math.max(1, Math.floor(os.availableParallelism() / 2))
  assert.ok(fs.readFileSync(at + 'environ', 'utf8').split('\0').includes('EIGHTMAX_THREADS=' + half)); assert.deepEqual(fs.readFileSync(at + 'cmdline', 'utf8').split('\0').slice(1, 3), ['--no-browser', '--port=' + new URL(url).port])
  await s.stop(); assert.equal(alive(found[0]), false, 'ended when stop() resolves'); assert.deepEqual(s.view(), { status: 'off', url: null, text: TEXT.off })
  await assert.rejects(request(new URL(url).port, '/')); await s.stop()
  assert.ok(!s.lines.join('\n').includes(process.env.HOME), 'no private folder in the log')
  s.start(); await until('running again', () => s.view().status === 'running', 20000)
})

test('stop during the start, and start right after stop', async () => {
  const s = make()
  for (let i = 0; i < 6; i++) { s.start(); await wait(i * 12); s.stop() }
  await wait(600); assert.equal(s.view().status, 'off'); assert.deepEqual(processes(s.exe), [], 'no program of a withdrawn start is left')
  s.start(); s.stop(); s.start(); await until('running', () => s.view().status === 'running', 20000); await wait(200); assert.equal(processes(s.exe).length, 1); assert.equal(s.view().status, 'running')
})

test('stop at any moment of the start: nothing is started afterwards', async () => {
  const s = make(script('setInterval(() => {}, 1000)'))
  for (let turns = 0; turns < 60; turns++) { s.start(); for (let i = 0; i < turns; i++) await new Promise(setImmediate); s.stop() }
  await until('all gone', () => processes(s.exe).length === 0, 3000); await wait(200); assert.deepEqual(processes(s.exe), []); assert.equal(s.view().status, 'off')
})

test('stop while a free address is being looked for: the program is not started afterwards', async () => {
  const s = make(script('setInterval(() => {}, 1000)')), { createServer } = net; let looked = false
  net.createServer = (...a) => { const server = createServer(...a), { close } = server; server.close = (done) => { looked = true; s.stop(); return close.call(server, done) }; return server }
  try { s.start(); await until('looked', () => looked) } finally { net.createServer = createServer }
  await wait(300); assert.deepEqual(processes(s.exe), []); assert.equal(s.view().status, 'off')
})

test('ends unexpectedly while it runs', async () => {
  const s = make(); s.start(); await until('running', () => s.view().status === 'running', 20000)
  process.kill(processes(s.exe)[0], 'SIGKILL'); await until('noticed', () => s.view().status === 'failed'); assert.deepEqual(s.view(), { status: 'failed', url: null, text: TEXT.closed }); sentence(s.view())
  s.start(); await until('running again', () => s.view().status === 'running', 20000)
})

test('missing, changed or not allowed: a sentence that says what to do', async () => {
  for (const [name, text, spoil] of [['missing', TEXT.missing, (exe) => fs.unlinkSync(exe)], ['changed', TEXT.changed, (exe) => fs.appendFileSync(exe, 'x')], ['blocked', TEXT.blocked, (exe) => fs.chmodSync(exe, 0o644)]]) {
    const s = make(); spoil(s.exe); s.start(); await until(name, () => s.view().status === 'failed'); assert.deepEqual(s.view(), { status: 'failed', url: null, text }, name); sentence(s.view()); assert.deepEqual(processes(s.exe), [])
  }
})

test('programs that misbehave', async () => {
  const cases = [
    ['closes at once', "console.error('no ' + process.env.HOME); process.exit(3)", {}, TEXT.ended],
    ['never says that it is ready', 'setInterval(() => {}, 1000)', { limitMs: 700 }, TEXT.slow],
    ['names an address that does not answer', "console.log('  Open:     http://127.0.0.1:1/ '); setInterval(() => {}, 1000)", {}, TEXT.slow],
    ['names an impossible address', "console.log('  Open:     http://127.0.0.1:99999/ '); setInterval(() => {}, 1000)", {}, TEXT.ended],
    ['answers with an error page', "const h = require('http').createServer((q, r) => { r.statusCode = 500; r.end() }).listen(0, '127.0.0.1', () => console.log('  Open:     http://127.0.0.1:' + h.address().port + '/ '))", { limitMs: 900 }, TEXT.slow],
  ]
  await Promise.all(cases.map(async ([name, text, o, expected]) => {
    const s = make({ ...script(text), ...o }); s.start(); await until(name, () => s.view().status === 'failed', 8000)
    assert.equal(s.view().text, expected, name); await until('ended: ' + name, () => processes(s.exe).length === 0, 3000)
  }))
})

test('a program that talks without end or ignores "please end" does not disturb', async () => {
  const s = make(script("process.on('SIGTERM', () => {}); const h = require('http').createServer((q, r) => r.end('ok')).listen(0, '127.0.0.1', () => { process.stdout.write('  Open:     http://127.0.0.1:'); setTimeout(() => { console.log(h.address().port + '/'); setInterval(() => { process.stdout.write('y'.repeat(100000)); process.stderr.write('z'.repeat(100000)) }, 5) }, 100) })"))
  s.start(); await until('running although the line came in two pieces', () => s.view().status === 'running', 5000)
  const before = process.memoryUsage().rss; await wait(1500); assert.ok(process.memoryUsage().rss - before < 60e6, 'its output is not collected')
  const [pid] = processes(s.exe), began = performance.now(); await s.stop(); assert.equal(alive(pid), false); assert.ok(performance.now() - began < 1800)
})
