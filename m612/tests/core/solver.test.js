'use strict'
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { createHash } = require('node:crypto')
const { Solver } = require('../../app/service/solver.js')
const { sleep, until } = require('./helpers.js')

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emw-solver-')); test.after(() => fs.rmSync(dir, { recursive: true, force: true }))
const sha = (f) => createHash('sha256').update(fs.readFileSync(f)).digest('hex')
const running = () => fs.readdirSync('/proc').filter((p) => /^\d+$/.test(p)).filter((p) => { try { return fs.readFileSync('/proc/' + p + '/cmdline', 'utf8').includes(dir) } catch { return false } }).length
let made = 0
/** A stand-in program. body sees `line` (the question) and `id`; it answers the two start-up questions correctly first. */
function program(body, mode = 0o755) {
  const file = path.join(dir, 'solver' + ++made)
  fs.writeFileSync(file, `#!${process.execPath}
const line = require('fs').readFileSync(0, 'utf8').trim(), id = Number(line.split(' ')[0]), say = (x) => process.stdout.write(typeof x === 'string' ? x : JSON.stringify(x)), stay = () => setInterval(() => {}, 1000)
const answer = { build: 'd93991ba8df8340a', id, type: 'call', amount: 0, samples: 16384, continueEV: 40, se: 1, ms: 1, exact: line.includes('32 36 40 44 48'), choices: [] }
if (id <= 2) say(answer); else { ${body} }
`, { mode })
  return file
}
async function ready(exe, slots = 4) { const s = new Solver({ exe, sha256: sha(exe), slots }); assert.equal((await s.verify()).ok, true); const t = await s.selfTest(); assert.equal(t.ok, true, t.text); return s }
const ask = (s, over = {}) => s.decide({ id: 7, wire: '7 rest of the question', deadline: performance.now() + 5000, ...over })
const fails = async (p) => { try { await p } catch (e) { return e.code } return 'no failure' }

test('asks one process per question and returns its answer', async () => {
  const s = await ready(program('say({ ...answer, line })')), a = await ask(s)
  assert.equal(a.reply.line, '7 rest of the question'); assert.ok(a.solveMs > 0 && a.waitMs >= 0); assert.equal(s.status().busy, 0)
})

test('every way to fail has its own reason and leaves no process', { concurrency: true }, async () => {
  const cases = { 'say("not json")': 'bad-reply', 'say("")': 'bad-reply', 'say("[1,2")': 'bad-reply', 'say(JSON.stringify(answer) + "{}")': 'bad-reply', 'say("5")': 'bad-reply', 'say("x".repeat(200000)); stay()': 'bad-reply', 'process.exit(2)': 'refused-input', 'process.exit(3)': 'refused-input', 'say(answer); process.exitCode = 5': 'crash', 'process.kill(process.pid, "SIGSEGV")': 'crash', 'process.stdin.destroy(); process.exit(1)': 'crash' }
  await Promise.all(Object.entries(cases).map(async ([body, want]) => { const s = await ready(program(body)); assert.equal(await fails(ask(s)), want, body); assert.equal(s.status().status, 'ready'); await until(() => s.status().busy === 0) }))
  await until(() => running() === 0)
})

test('a program that hangs is ended at the deadline, also when it ignores polite requests', async () => {
  const s = await ready(program('process.on("SIGTERM", () => {}); process.on("SIGINT", () => {}); stay()')), t = performance.now()
  assert.equal(await fails(ask(s, { deadline: t + 400 })), 'late'); const took = performance.now() - t
  assert.ok(took >= 399 && took < 900, 'took ' + took); await until(() => s.status().busy === 0 && running() === 0, 3000)
  assert.equal(await fails(ask(s, { deadline: performance.now() - 1 })), 'late'); await until(() => running() === 0, 3000)
})

test('never more processes than slots, in the order of asking; waiting time is measured', async () => {
  const log = path.join(dir, 'log'), s = await ready(program(`const f = ${JSON.stringify(log)}, fs = require('fs'); fs.appendFileSync(f, '+' + id + '\\n'); setTimeout(() => { fs.appendFileSync(f, '-' + id + '\\n'); say(answer) }, 60)`), 2)
  const all = await Promise.all([11, 12, 13, 14, 15, 16].map((id) => ask(s, { id, wire: id + ' x' })))
  let open = 0, most = 0; const order = []
  for (const l of fs.readFileSync(log, 'utf8').trim().split('\n')) { if (l[0] === '+') { open++; order.push(+l.slice(1)) } else open--; most = Math.max(most, open) }
  assert.equal(most, 2); assert.deepEqual(order.slice().sort(), [11, 12, 13, 14, 15, 16]); assert.ok(order.indexOf(16) >= 4 && order.indexOf(11) <= 1)
  assert.deepEqual(all.map((a) => a.reply.id), [11, 12, 13, 14, 15, 16]); assert.ok(all[5].waitMs > 100, 'waited ' + all[5].waitMs)
})

test('withdrawing a question works while it waits and while it is calculated', async () => {
  const s = await ready(program('stay()'), 1), a = new AbortController(), b = new AbortController(), c = new AbortController(); c.abort()
  const one = fails(ask(s, { signal: a.signal })), two = fails(ask(s, { signal: b.signal }))
  assert.equal(await fails(ask(s, { signal: c.signal })), 'aborted')
  await until(() => running() === 1); assert.deepEqual([s.status().busy, s.status().queued], [1, 1])
  b.abort(); assert.equal(await two, 'aborted'); assert.equal(s.status().queued, 0)
  a.abort(); assert.equal(await one, 'aborted'); await until(() => s.status().busy === 0 && running() === 0, 3000)
})

test('killAll ends everything at once and the solver can be used again', async () => {
  const s = await ready(program('if (id === 99) say(answer); else stay()'), 3), many = Array.from({ length: 8 }, (_, i) => fails(ask(s, { id: 10 + i, wire: 10 + i + ' x' })))
  await until(() => running() === 3); s.killAll()
  assert.deepEqual(await Promise.all(many), new Array(8).fill('aborted')); await until(() => running() === 0 && s.status().busy === 0, 3000)
  assert.equal((await ask(s, { id: 99, wire: '99 x' })).reply.id, 99)
})

// Windows says "access denied" to every order after the first one until the process is gone. Node passes that on as an 'error' of the child while kill() still runs.
test('a process that refuses to be ended is asked once, whatever happens to its question', async () => {
  const { ChildProcess } = require('node:child_process'), real = ChildProcess.prototype.kill, orders = new Map()
  const refuse = (child) => { child.emit('error', Object.assign(new Error('kill EPERM'), { code: 'EPERM', syscall: 'kill' })); return false }
  for (const [what, first] of [['the first order works, the others are refused', true], ['every order is refused', false]]) {
    orders.clear()
    ChildProcess.prototype.kill = function (signal) { const n = (orders.get(this) || 0) + 1; orders.set(this, n); assert.ok(n < 50, what + ': order after order'); return n === 1 && first ? real.call(this, signal) : refuse(this) }
    try {
      const s = await ready(program('stay()'), 3), a = new AbortController()
      const withdrawn = fails(ask(s, { id: 11, wire: '11 x', signal: a.signal })), late = fails(ask(s, { id: 12, wire: '12 x', deadline: performance.now() + 300 })), stopped = fails(ask(s, { id: 13, wire: '13 x' }))
      await until(() => running() === 3); a.abort(); s.killAll(); s.killAll()
      assert.deepEqual([await withdrawn, await late, await stopped], ['aborted', 'aborted', 'aborted']); assert.deepEqual([...orders.values()], [1, 1, 1], what)
      const slow = await ready(program('stay()'), 1); assert.equal(await fails(ask(slow, { deadline: performance.now() + 300 })), 'late'); assert.equal(Math.max(...orders.values()), 1, what)
      if (!first) assert.equal(s.status().busy, 3, 'the slot is not free before the process is gone')
    } finally { ChildProcess.prototype.kill = real; for (const child of orders.keys()) child.kill('SIGKILL') }
    await until(() => running() === 0)
  }
})

test('an emergency stop during the start-up test does not make the solver unusable', async () => {
  const exe = program('say(answer)'), s = new Solver({ exe, sha256: sha(exe) }); await s.verify()
  const done = s.selfTest(); s.killAll(); await sleep(20); s.killAll(); assert.equal((await done).ok, true); assert.equal(s.status().status, 'ready')
})

test('a missing, blocked, changed or wrong program is recognised and explained', async () => {
  const good = program('say(answer)'), hash = sha(good), gone = new Solver({ exe: path.join(dir, 'nothing'), sha256: hash })
  assert.equal((await gone.verify()).code, 'missing'); assert.equal((await gone.selfTest()).ok, false); assert.equal(await fails(ask(gone)), 'missing'); assert.match(gone.status().text, /Repair files/)
  const s = await ready(good); const seen = []; s.on('status', (x) => seen.push(x.status))
  fs.renameSync(good, good + '.away'); assert.equal(await fails(ask(s)), 'missing'); assert.equal(s.status().status, 'missing'); assert.equal(await fails(ask(s)), 'missing')
  fs.renameSync(good + '.away', good); assert.equal((await s.verify()).ok, true); assert.equal((await s.selfTest()).ok, true); assert.equal((await ask(s)).reply.id, 7); assert.deepEqual(seen, ['missing', 'starting', 'ready'])
  fs.appendFileSync(good, '\n'); assert.equal((await s.verify()).code, 'failed'); assert.equal((await s.selfTest()).ok, false); assert.equal(await fails(ask(s)), 'not-ready')
  const locked = program('say(answer)', 0o644), l = new Solver({ exe: locked, sha256: sha(locked) }); await l.verify(); assert.equal((await l.selfTest()).ok, false); assert.equal(l.status().status, 'blocked')
  for (const [i, change] of ['40', '"d93991ba8df8340a"', "'call'"].entries()) {      // wrong value, wrong build, wrong action in the known question
    const f = program(''); fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(['continueEV: 40', "build: 'd93991ba8df8340a'", "type: 'call'"][i], ['continueEV: 41', "build: 'x'", "type: 'fold'"][i])); assert.ok(change)
    const w = new Solver({ exe: f, sha256: sha(f) }); await w.verify(); assert.equal((await w.selfTest()).ok, false); assert.equal(w.status().status, 'failed')
  }
})

const real = process.env.EMW_INPUTS && path.join(process.env.EMW_INPUTS, 'linux/mwcli')
test('the real solver 5.39: known answers, always the same answer to the same question', { skip: real ? false : 'EMW_INPUTS is not set' }, async () => {
  const s = await ready(real), { GameTable } = require('../../app/service/table.js'), { check, capture } = require('../../app/service/decision.js')
  const g = new GameTable({ id: 1, seed: 5, config: { mode: 'practice', seats: 8, stackBB: 40 } }); g.deal(); let n = 100
  while (g.playing && n < 130) {
    const k = g.issue(++n, performance.now()), [a, b] = await Promise.all([s.decide({ id: k.id, wire: k.wire, deadline: performance.now() + 5000 }), s.decide({ id: 5000 + n, wire: k.wire.replace(/^\d+/, 5000 + n), deadline: performance.now() + 5000 })])
    assert.deepEqual(a.reply.choices, b.reply.choices); assert.equal(b.reply.id, 5000 + n); check(a.reply, k.id, capture(g.t)); g.commit(k, a, k.turnStarted + 1)
  }
  assert.ok(n > 103)
})
