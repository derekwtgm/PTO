'use strict'
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { createHash } = require('node:crypto')
const { Solver } = require('../../app/service/solver.js'), { check, check539 } = require('../../app/service/decision.js')
const { BUILD, sleep, until, game } = require('./helpers.js')

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emw-solver-')); test.after(() => fs.rmSync(dir, { recursive: true, force: true }))
const sha = (f) => createHash('sha256').update(fs.readFileSync(f)).digest('hex')
const running = () => fs.readdirSync('/proc').filter((p) => /^\d+$/.test(p)).filter((p) => { try { return fs.readFileSync('/proc/' + p + '/cmdline', 'utf8').includes(dir) } catch { return false } }).length
let made = 0
/** A stand-in program. body sees `line` (the question), `id` and `way` (what it was started with); it answers the three start-up questions correctly first. change: spoils these answers. */
function program(body, { mode = 0o755, change = '' } = {}) {
  const file = path.join(dir, 'solver' + ++made)
  fs.writeFileSync(file, `#!${process.execPath}
const line = require('fs').readFileSync(0, 'utf8').trim(), id = Number(line.split(' ')[0]), way = process.argv.slice(2).join(' '), say = (x) => process.stdout.write(typeof x === 'string' ? x : JSON.stringify(x)), stay = () => setInterval(() => {}, 1000)
const build = '${BUILD}', answer = { build, id, type: 'call', amount: 0, choices: [] }
const tie = { build, id: 1, choices: [{ type: 'fold', amount: 0, value: 0 }, { type: 'call', amount: 0, value: 40 }] }, open = { build, id: 2, samples: 4096, learned: true, choices: [{ type: 'fold', amount: 0, value: 0 }, { type: 'raise', amount: 220, value: 31.5 }] }, old = { build, id: 3, exact: true, type: 'call', continueEV: 40 }
if (id <= 3) { if (way !== (id === 3 ? '--live539' : '--live540')) process.exit(2); ${change}; say([tie, open, old][id - 1]) } else { ${body} }
`, { mode })
  return file
}
const make = (exe, more = {}) => new Solver({ exe, sha256: sha(exe), build: BUILD, slots: 4, ...more })
async function ready(exe, slots = 4) { const s = make(exe, { slots }); assert.equal((await s.verify()).ok, true); const t = await s.selfTest(); assert.equal(t.ok, true, t.text); return s }
const ask = (s, over = {}) => s.decide({ id: 7, wire: '7 rest of the question', deadline: performance.now() + 5000, ...over })
const fails = async (p) => { try { await p } catch (e) { return e.code } return 'no failure' }

test('asks one process per question and returns its answer; the old way of deciding is in the same program', async () => {
  const s = await ready(program('say({ ...answer, line, way })')), a = await ask(s), b = await ask(s, { id: 8, wire: '8 an old question', old: true })
  assert.deepEqual([a.reply.line, a.reply.way], ['7 rest of the question', '--live540']); assert.deepEqual([b.reply.line, b.reply.way], ['8 an old question', '--live539'])
  assert.ok(a.solveMs > 0 && a.waitMs >= 0); assert.equal(s.status().busy, 0); assert.deepEqual([s.status().version, s.status().build, s.status().status], ['5.40', BUILD, 'ready'])
})

test('every way to fail has its own reason and leaves no process', { concurrency: true }, async () => {
  const cases = { 'say("not json")': 'bad-reply', 'say("")': 'bad-reply', 'say("[1,2")': 'bad-reply', 'say(JSON.stringify(answer) + "{}")': 'bad-reply', 'say("5")': 'bad-reply', 'say("null")': 'bad-reply', 'say("x".repeat(200000)); stay()': 'bad-reply', 'process.exit(2)': 'refused-input', 'process.exit(3)': 'refused-input', 'say(answer); process.exitCode = 5': 'crash', 'process.kill(process.pid, "SIGSEGV")': 'crash', 'process.stdin.destroy(); process.exit(1)': 'crash' }
  await Promise.all(Object.entries(cases).map(async ([body, want], i) => { const s = await ready(program(body)); assert.equal(await fails(ask(s, { old: i % 2 > 0 })), want, body); assert.equal(s.status().status, 'ready'); await until(() => s.status().busy === 0) }))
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
  assert.equal(most, 2); assert.deepEqual(order.slice().sort(), [11, 12, 13, 14, 15, 16])
  // the order by the times the Solver has measured: on a busy computer a program that was started first can write its line later
  const [, , ...waited] = all.map((a) => a.waitMs); assert.ok(waited.every((x, i) => x >= 60 && (!i || x > waited[i - 1] - 30)), 'waited ' + waited)
  assert.deepEqual(all.map((a) => a.reply.id), [11, 12, 13, 14, 15, 16]); assert.ok(all[5].waitMs > 100, 'waited ' + all[5].waitMs)
  const slots = new Solver({ exe: 'x', sha256: '', build: BUILD }).slots; assert.equal(slots, Math.min(10, Math.max(1, os.availableParallelism() - 1)))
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
  const s = await ready(program('if (id === 99) say(answer); else stay()'), 3), many = Array.from({ length: 8 }, (_, i) => fails(ask(s, { id: 10 + i, wire: 10 + i + ' x', old: i === 1 })))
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
  const s = make(program('say(answer)')); await s.verify()
  const done = s.selfTest(); s.killAll(); await sleep(20); s.killAll(); assert.equal((await done).ok, true); assert.equal(s.status().status, 'ready')
})

test('a missing, blocked, changed or wrong program is recognised and explained', async () => {
  const good = program('say(answer)'), hash = sha(good), gone = new Solver({ exe: path.join(dir, 'nothing'), sha256: hash, build: BUILD })
  assert.equal((await gone.verify()).code, 'missing'); assert.equal((await gone.selfTest()).ok, false); assert.equal(await fails(ask(gone)), 'missing'); assert.match(gone.status().text, /Repair files/)
  const s = await ready(good); const seen = []; s.on('status', (x) => seen.push(x.status))
  fs.renameSync(good, good + '.away'); assert.equal(await fails(ask(s)), 'missing'); assert.equal(s.status().status, 'missing'); assert.equal(await fails(ask(s)), 'missing')
  fs.renameSync(good + '.away', good); assert.equal((await s.verify()).ok, true); assert.equal((await s.selfTest()).ok, true); assert.equal((await ask(s)).reply.id, 7); assert.deepEqual(seen, ['missing', 'starting', 'ready'])
  fs.appendFileSync(good, '\n'); assert.equal((await s.verify()).code, 'failed'); assert.equal((await s.selfTest()).ok, false); assert.equal(await fails(ask(s)), 'not-ready')
  const l = make(program('say(answer)', { mode: 0o644 })); await l.verify(); assert.equal((await l.selfTest()).ok, false); assert.equal(l.status().status, 'blocked')
})

test('the start-up test finds every kind of wrong answer to its three known questions', { concurrency: true }, async () => {
  const good = make(program('say(answer)')); await good.verify(); const t = await good.selfTest(); assert.deepEqual([t.ok, Number.isInteger(t.ms) && t.ms > 0], [true, true]); assert.match(t.text, new RegExp('^The solver answers correctly. One decision took ' + t.ms + ' ms.$'))
  const spoilt = ['tie.choices[1].value = 41', 'tie.choices[1].value = null', 'tie.choices[0].value = 1', 'tie.choices.pop()', 'tie.choices = null', 'tie.build = "x"', 'tie.id = 2', 'open.samples = 1024', 'open.learned = false', 'open.choices[1].value = null', 'open.choices.pop()', 'open.build = "x"', 'open.id = 1', 'old.exact = false', 'old.type = "fold"', 'old.continueEV = 39', 'old.build = "x"', 'old.id = 1']
  const wait = spoilt.slice(), work = async () => {
    for (let change; (change = wait.shift());) { const s = make(program('say(answer)', { change })); await s.verify(); const r = await s.selfTest(); assert.deepEqual([r.ok, s.status().status, await fails(ask(s))], [false, 'failed', 'not-ready'], change); assert.match(r.text, /wrong answer/); assert.match(s.status().text, /Repair files/) }
  }
  await Promise.all([work(), work(), work()])
  // no answer at all: refused, crashed, unreadable
  for (const change of ['process.exit(2)', 'process.exit(9)', 'say("?"); process.exit(0)']) { const s = make(program('', { change })); await s.verify(); const r = await s.selfTest(); assert.deepEqual([r.ok, r.ms, s.status().status], [false, null, 'failed'], change); assert.equal(r.text, 'The solver could not be started correctly.') }
})

test('what the solver has learned is a file of its own, and is checked like the program', async () => {
  const exe = program('say(answer)'), file = path.join(dir, 'live540.dat'), text = 'what was learned'; fs.writeFileSync(file, text); const s = make(exe, { data: { file, sha256: sha(file) } }), seen = []; s.on('status', (x) => seen.push(x.status))
  const back = async () => { fs.rmSync(file, { recursive: true, force: true }); fs.writeFileSync(file, text); assert.equal((await s.verify()).ok, true); assert.equal((await s.selfTest()).ok, true); assert.equal((await ask(s)).reply.id, 7) }
  await back()
  for (const [what, damage, want] of [['missing', () => fs.rmSync(file), 'missing'], ['changed', () => fs.appendFileSync(file, '!'), 'failed'], ['cut', () => fs.writeFileSync(file, text.slice(3)), 'failed'], ['empty', () => fs.writeFileSync(file, ''), 'failed'], ['unreadable', () => { fs.rmSync(file); fs.mkdirSync(file) }, 'blocked']]) {
    damage(); const v = await s.verify(); assert.deepEqual([v.ok, v.code, s.status().status], [false, want, want], what); assert.match(v.text, /Check & repair/); if (want !== 'blocked') assert.match(v.text, /^A part of the solver is missing or damaged\./, what)
    assert.equal((await s.selfTest()).ok, false, what); assert.equal(await fails(ask(s)), want === 'failed' ? 'not-ready' : want, what); await back()
  }
  assert.deepEqual(seen.slice(0, 5), ['ready', 'missing', 'starting', 'ready', 'failed'])
  const below = make(exe, { data: { file: path.join(file, 'x.dat'), sha256: sha(file) } }); assert.equal((await below.verify()).code, 'missing')
  // nothing is said about the file when the program itself is missing
  const none = new Solver({ exe: path.join(dir, 'nothing'), sha256: sha(exe), build: BUILD, data: { file: path.join(dir, 'neither'), sha256: '' } }); assert.match((await none.verify()).text, /^The solver program is missing/)
})

test('a program that does not find what it has learned makes the solver "missing" until it is repaired', async () => {
  const flag = path.join(dir, 'away'), exe = program(`if (require('fs').existsSync(${JSON.stringify(flag)})) process.exit(4); say(answer)`), s = await ready(exe), seen = []; s.on('status', (x) => seen.push([x.status, x.text]))
  assert.equal((await ask(s)).reply.id, 7); fs.writeFileSync(flag, '')
  assert.equal(await fails(ask(s, { old: true })), 'crash'); assert.equal(s.status().status, 'ready', 'the old way of deciding does not need the file')
  assert.deepEqual(await Promise.all([fails(ask(s)), fails(ask(s, { id: 8, wire: '8 x' }))]), ['missing', 'missing']); assert.equal(seen.length, 1); assert.equal(seen[0][0], 'missing'); assert.match(seen[0][1], /^A part of the solver is missing or damaged\. .*Repair files/)
  assert.equal(await fails(ask(s)), 'missing'); assert.equal(await fails(ask(s, { old: true })), 'missing'); await until(() => running() === 0 && s.status().busy === 0)
  fs.rmSync(flag); assert.equal((await s.verify()).ok, true); assert.equal((await s.selfTest()).ok, true); assert.equal((await ask(s)).reply.id, 7)
  // already in the start-up test
  const first = make(program('', { change: 'if (id === 2) process.exit(4)' })); await first.verify(); const r = await first.selfTest(); assert.deepEqual([r.ok, first.status().status, r.text], [false, 'missing', first.status().text]); assert.match(r.text, /^A part of the solver is missing/)
})

const inputs = process.env.EMW_INPUTS, skip = inputs ? false : 'EMW_INPUTS is not set', pinned = require('../../tools/inputs.json'), real = (dataDir = path.join(inputs, 'linux')) => {
  const exe = path.join(dataDir, 'mwcli'), { linux } = pinned; return new Solver({ exe, sha256: linux['solver/mwcli'].sha256, build: pinned.solver.build, version: pinned.solver.version, data: { file: path.join(dataDir, 'live540.dat'), sha256: linux['solver/live540.dat'].sha256 }, slots: 2 })
}
test('the real solver: known answers, always the same answer to the same question, in both ways of deciding', { skip }, async () => {
  const s = real(), v = await s.verify(); assert.equal(v.ok, true, v.text); const t = await s.selfTest(); assert.equal(t.ok, true, t.text)
  for (const old of [false, true]) {
    let n = old ? 1000 : 100, first = n
    for (let hand = 0; n < first + 8; hand++) {
      const g = game({ stackBB: 40, solver: old ? '5.39' : '5.40' }, { seed: 5 + hand }); g.build = pinned.solver.build; g.deal()
      while (g.playing && n < first + 30) {
        const k = g.issue(++n, performance.now()), q = g.question(k.id, { old }), [a, b] = await Promise.all([k.id, 5000 + n].map((id) => s.decide({ id, wire: k.wire.replace(/^\d+/, id), old: k.old, deadline: performance.now() + 5000 })))
        assert.equal(k.old, old); assert.equal(b.reply.id, 5000 + n); const same = (r) => ({ ...r, id: 0, ms: 0 }); assert.deepEqual(same(a.reply), same(b.reply))
        assert.doesNotThrow(() => (old ? check539 : check)(a.reply, k.id, q.view, q)); g.commit(k, a, k.turnStarted + 1)
      }
    }
    assert.ok(n >= first + 8, 'only ' + (n - first) + ' decisions')
  }
})

test('the real solver without what it has learned, or with a cut file, says so', { skip }, async () => {
  const at = fs.mkdtempSync(path.join(dir, 'real-')); fs.copyFileSync(path.join(inputs, 'linux/mwcli'), path.join(at, 'mwcli'))
  for (const cut of [false, true]) {
    if (cut) fs.writeFileSync(path.join(at, 'live540.dat'), fs.readFileSync(path.join(inputs, 'linux/live540.dat')).subarray(0, 100000))
    const s = real(at); assert.equal((await s.verify()).code, cut ? 'failed' : 'missing')
    s.data = null; assert.equal((await s.verify()).ok, true); const r = await s.selfTest(); assert.deepEqual([r.ok, s.status().status], [false, 'missing'], cut ? 'cut' : 'missing'); assert.match(r.text, /^A part of the solver is missing or damaged/)      // as if it had vanished after the check
  }
})
