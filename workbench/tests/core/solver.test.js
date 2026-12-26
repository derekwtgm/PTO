'use strict'
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { createHash } = require('node:crypto')
const { Solver } = require('../../app/service/solver.js'), { BUILD, sleep, until, game, needs, programs, realSolver } = require('./helpers.js')

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emw-solver-')); test.after(() => fs.rmSync(dir, { recursive: true, force: true }))
const sha = (f) => createHash('sha256').update(fs.readFileSync(f)).digest('hex')
const running = () => fs.readdirSync('/proc').filter((p) => /^\d+$/.test(p)).filter((p) => { try { return fs.readFileSync('/proc/' + p + '/cmdline', 'utf8').includes(dir) } catch { return false } }).length
let made = 0
/** A stand-in program. body sees `line` (the question), `id` and `way` (what it was started with); it answers the five start-up questions correctly first. change: spoils these answers. */
function program(body, { mode = 0o755, change = '' } = {}) {
  const file = path.join(dir, 'solver' + ++made)
  fs.writeFileSync(file, `#!${process.execPath}
const line = require('fs').readFileSync(0, 'utf8').trim(), id = Number(line.split(' ')[line.startsWith('hand ') ? 2 : 0]), way = process.argv.slice(2).join(' '), say = (x) => process.stdout.write(typeof x === 'string' ? x : JSON.stringify(x)), stay = () => setInterval(() => {}, 1000)
const build = '${BUILD}', answer = { build, id, type: 'call', amount: 0, choices: [] }
const fold = { type: 'fold', amount: 0, value: 0 }, raise = { type: 'raise', amount: 220, value: 31.5 }, aces = { build, id: 1, method: 'exact', choices: [{ ...fold }, { type: 'call', amount: 0, value: 1080 }] }, first = { build, id: 2, method: 'played', samples: 2048, learned: true, choices: [{ ...fold }, { ...raise }] }
const tie = { build, id: 3, choices: [{ ...fold }, { type: 'call', amount: 0, value: 40 }] }, open = { build, id: 4, samples: 4096, learned: true, choices: [{ ...fold }, { ...raise }] }, old = { build, id: 5, exact: true, type: 'call', continueEV: 40 }
if (id <= 5) { if (way !== ['--live541', '--live541', '--live540', '--live540', '--live539'][id - 1]) process.exit(2); ${change}; say([aces, first, tie, open, old][id - 1]) } else { ${body} }
`, { mode })
  return file
}
const make = (exe, more = {}) => new Solver({ exe, sha256: sha(exe), build: BUILD, slots: 4, ...more })
async function ready(exe, slots = 4, more = {}) { const s = make(exe, { slots, ...more }); assert.equal((await s.verify()).ok, true); const t = await s.selfTest(); assert.equal(t.ok, true, t.text); return s }
const ask = (s, over = {}) => s.decide({ wire: '7 rest of the question', deadline: performance.now() + 5000, ...over })
const fails = async (p) => { try { await p } catch (e) { return e.code } return 'no failure' }

test('asks one process per question and returns its answer; all versions are in the same program', async () => {
  const s = await ready(program('say({ ...answer, line, way })')), a = await ask(s, { wire: 'hand 2 7 0' }), b = await ask(s, { wire: '8 a question to 5.40', version: '5.40' }), c = await ask(s, { wire: '9 an old question', version: '5.39' })
  assert.deepEqual([a, b, c].map(({ reply }) => [reply.id, reply.line, reply.way]), [[7, 'hand 2 7 0', '--live541'], [8, '8 a question to 5.40', '--live540'], [9, '9 an old question', '--live539']])
  assert.ok(a.solveMs > 0 && a.waitMs >= 0); assert.deepEqual(s.status(), { status: 'ready', text: 'Ready, EightMax 5.41', version: '5.41', build: BUILD, busy: 0, queued: 0, slots: 4, study: 0 })
  // everything else the program can do is asked in its own words, and the answer comes as it is
  assert.deepEqual(await s.ask({ args: ['--spot541', 'x'], wire: 'hand 1 12', deadline: performance.now() + 5000 }), { build: BUILD, id: 12, type: 'call', amount: 0, choices: [], line: 'hand 1 12', way: '--spot541 x' })
})

test('every way to fail has its own reason and leaves no process', { concurrency: true }, async () => {
  const cases = { 'say("not json")': 'bad-reply', 'say("")': 'bad-reply', 'say("[1,2")': 'bad-reply', 'say(JSON.stringify(answer) + "{}")': 'bad-reply', 'say("5")': 'bad-reply', 'say("null")': 'bad-reply', 'say("x".repeat(200000)); stay()': 'bad-reply', 'process.exit(2)': 'refused-input', 'process.exit(3)': 'refused-input', 'say(answer); process.exitCode = 5': 'crash', 'process.kill(process.pid, "SIGSEGV")': 'crash', 'process.stdin.destroy(); process.exit(1)': 'crash' }
  await Promise.all(Object.entries(cases).map(async ([body, want], i) => { const s = await ready(program(body)); assert.equal(await fails(i % 4 === 3 ? s.ask({ args: ['--node541'], wire: 'hand 1 9', deadline: performance.now() + 5000 }) : ask(s, { version: ['5.41', '5.40', '5.39'][i % 4] })), want, body); assert.equal(s.status().status, 'ready'); await until(() => s.status().busy === 0) }))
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

// ---- the two lanes: decisions of the tables, and the work of the study library

const study = (s, id, over = {}) => s.ask({ args: ['--node541'], wire: 'hand 1 ' + id, deadline: performance.now() + 15000, ...over })
/** Takes some time for study work and answers a decision at once. */
const SLOW = (ms) => 'if (way === "--node541") setTimeout(() => say(answer), ' + ms + '); else say(answer)'

test('a decision never waits behind study work', async () => {
  const s = await ready(program(SLOW(400)), 2), work = Array.from({ length: 6 }, (_, i) => study(s, 20 + i)); let done = 0; for (const w of work) w.then(() => done++)
  await until(() => s.status().study === 1); await sleep(50)
  for (let i = 0; i < 3; i++) { const all = await Promise.all([1, 2].map(() => ask(s))); for (const a of all) assert.ok(a.waitMs < 30, 'waited ' + a.waitMs) }
  assert.ok(done < 6, 'the study work is still going on'); assert.deepEqual((await Promise.all(work)).map((r) => r.id), [20, 21, 22, 23, 24, 25]); assert.equal(s.status().study, 0)
})

test('study work gets half of the slots, and one while tables are playing; it is asked again when play takes its room', async () => {
  let playing = false; const log = path.join(dir, 'study-log'), s = await ready(program(`if (way === '--node541') { require('fs').appendFileSync(${JSON.stringify(log)}, id + '\\n'); setTimeout(() => say(answer), 500) } else say(answer)`), 6, { playing: () => playing })
  const work = Array.from({ length: 5 }, (_, i) => study(s, 30 + i)); let most = 0; const watch = setInterval(() => { most = Math.max(most, s.status().study) }, 5)
  await until(() => fs.existsSync(log) && fs.readFileSync(log, 'utf8').split('\n').length > 3); assert.equal(s.status().study, 3); playing = true; assert.equal((await ask(s)).reply.id, 7)
  await until(() => s.status().study === 1, 3000); let after = 0; const look = setInterval(() => { after = Math.max(after, s.status().study) }, 5)
  assert.deepEqual((await Promise.all(work)).map((r) => r.id), [30, 31, 32, 33, 34], 'every question gets its answer'); clearInterval(watch); clearInterval(look); assert.deepEqual([most, after], [3, 1])
  const asked = fs.readFileSync(log, 'utf8').trim().split('\n').map(Number).sort(); assert.deepEqual(asked, [30, 31, 31, 32, 32, 33, 34], 'the two newest were asked again')
  // with one slot there is always one for study work
  playing = false; const one = await ready(program(SLOW(100)), 1); assert.deepEqual((await Promise.all([study(one, 40), study(one, 41), ask(one)])).map((r) => (r.reply || r).id), [40, 41, 7])
})

test('killAll ends both lanes, and study work can be withdrawn and be too slow like a decision', async () => {
  const s = await ready(program('stay()'), 4), a = new AbortController(), work = [50, 51, 52, 53].map((id) => fails(study(s, id))), plays = [1, 2].map(() => fails(ask(s))), gone = fails(study(s, 54, { signal: a.signal })), late = fails(study(s, 55, { deadline: performance.now() + 200 }))
  await until(() => running() === 4); a.abort(); assert.equal(await gone, 'aborted'); assert.equal(await late, 'late'); assert.deepEqual([s.status().busy, s.status().study], [2, 2])
  s.killAll(); assert.deepEqual(await Promise.all([...work, ...plays]), new Array(6).fill('aborted')); await until(() => running() === 0 && s.status().busy + s.status().study === 0, 3000)
})

test('study work runs behind the tables and may have longer answers', async () => {
  const s = await ready(program('setTimeout(() => say({ ...answer, nice: require("os").getPriority(), long: "x".repeat(Number(process.argv[3]) || 0) }), 50)')), nice = async (p) => (await p).nice
  assert.equal(await nice(study(s, 60)), os.constants.priority.PRIORITY_BELOW_NORMAL); assert.equal((await ask(s)).reply.nice, os.getPriority())
  const long = (n, lane, most) => s.ask({ args: ['x', String(n)], wire: '7 x', lane, most, deadline: performance.now() + 5000 }); assert.equal((await long(900000, 'study')).long.length, 900000)
  for (const [n, lane, most] of [[70000, 'play'], [1100000, 'study'], [5000, 'study', 4000]]) assert.equal(await fails(long(n, lane, most)), 'bad-reply'); assert.equal((await long(3000000, 'study', 4e6)).long.length, 3000000)
})

test('what the program says about its trouble reaches the message and the log', async () => {
  const log = [], s = await ready(program('process.stderr.write(id === 7 ? "bad question: hand\\nand more\\u0007" : id === 8 ? "no result" : "y".repeat(3000)); process.exitCode = id === 9 ? 5 : id === 8 ? 3 : 2'), 4, { log: (x) => log.push(x) })
  const told = async (id, version) => { try { await ask(s, { wire: id + ' x', version }) } catch (e) { return [e.name, e.code, e.message, e.reason] } }
  assert.deepEqual(await told(7), ['SolverError', 'refused-input', 'The solver could not calculate this situation: hand and more', 'hand and more']); assert.deepEqual(await told(8, '5.40'), ['SolverError', 'refused-input', 'The solver could not calculate this situation: no result', 'no result'])
  const [, code, message, reason] = await told(9, '5.39'); assert.deepEqual([code, message, reason], ['crash', 'The solver stopped unexpectedly: ' + 'y'.repeat(200), 'y'.repeat(200)])
  assert.deepEqual(log, ['The solver (--live541) ended with code 2: hand and more', 'The solver (--live540) ended with code 3: no result', 'The solver (--live539) ended with code 5: ' + 'y'.repeat(200)])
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
  const s = await ready(program('if (id === 99) say(answer); else stay()'), 3), many = Array.from({ length: 8 }, (_, i) => fails(ask(s, { wire: 10 + i + ' x', version: ['5.41', '5.39', '5.40'][i % 3] })))
  await until(() => running() === 3); s.killAll()
  assert.deepEqual(await Promise.all(many), new Array(8).fill('aborted')); await until(() => running() === 0 && s.status().busy === 0, 3000)
  assert.equal((await ask(s, { wire: '99 x' })).reply.id, 99)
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
      const withdrawn = fails(ask(s, { wire: '11 x', signal: a.signal })), late = fails(ask(s, { wire: '12 x', deadline: performance.now() + 300 })), stopped = fails(ask(s, { wire: '13 x' }))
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

test('the start-up test finds every kind of wrong answer to its five known questions', { concurrency: true }, async () => {
  const good = make(program('say(answer)')); await good.verify(); const t = await good.selfTest(); assert.deepEqual([t.ok, Number.isInteger(t.ms) && t.ms > 0], [true, true]); assert.match(t.text, new RegExp('^The solver answers correctly. One decision took ' + t.ms + ' ms.$'))
  for (const change of ['first.choices[1].type = "call"', 'first.choices.push({ ...first.choices[1], type: "call", value: -5 })']) { const s = make(program('say(answer)', { change })); await s.verify(); assert.equal((await s.selfTest()).ok, true, 'to call with aces is as good as to raise: ' + change) }
  const spoilt = ['aces.choices[1].value = 1079.9', 'aces.choices[0].value = 1', 'aces.choices.pop()', 'aces.choices = null', 'aces.method = "played"', 'aces.build = "x"', 'aces.id = 2', 'first.method = "learned"', 'first.samples = 0', 'first.learned = false', 'first.choices[1].value = null', 'first.choices[1].value = -1', 'first.choices.pop()', 'first.build = "x"', 'first.id = 1', 'tie.choices[1].value = 41', 'tie.choices[1].value = null', 'tie.choices[0].value = 1', 'tie.choices.pop()', 'tie.choices = null', 'tie.build = "x"', 'tie.id = 2', 'open.samples = 1024', 'open.learned = false', 'open.choices[1].value = null', 'open.choices.pop()', 'open.build = "x"', 'open.id = 1', 'old.exact = false', 'old.type = "fold"', 'old.continueEV = 39', 'old.build = "x"', 'old.id = 1']
  const wait = spoilt.slice(), work = async () => {
    for (let change; (change = wait.shift());) { const s = make(program('say(answer)', { change })); await s.verify(); const r = await s.selfTest(); assert.deepEqual([r.ok, s.status().status, await fails(ask(s))], [false, 'failed', 'not-ready'], change); assert.match(r.text, /wrong answer/); assert.match(s.status().text, /Repair files/) }
  }
  await Promise.all([work(), work(), work()])
  // no answer at all: refused, crashed, unreadable
  for (const change of ['process.exit(2)', 'process.exit(9)', 'say("?"); process.exit(0)']) { const s = make(program('', { change })); await s.verify(); const r = await s.selfTest(); assert.deepEqual([r.ok, r.ms, s.status().status], [false, null, 'failed'], change); assert.equal(r.text, 'The solver could not be started correctly.') }
})

for (const which of [0, 1]) test('what a version has learned is a file of its own, and is checked like the program: ' + ['5.41', '5.40'][which], async () => {
  const at = fs.mkdtempSync(path.join(dir, 'data-')), files = ['live541.dat', 'live540.dat'].map((name) => path.join(at, name)), file = files[which], text = 'what was learned'; for (const f of files) fs.writeFileSync(f, text)
  const exe = program('say(answer)'), s = make(exe, { data: files.map((f, i) => ({ version: ['5.41', '5.40'][i], file: f, sha256: sha(f) })) }), seen = []; s.on('status', (x) => seen.push(x.status))
  const back = async () => { fs.rmSync(file, { recursive: true, force: true }); fs.writeFileSync(file, text); assert.equal((await s.verify()).ok, true); assert.equal((await s.selfTest()).ok, true); assert.equal((await ask(s)).reply.id, 7) }
  await back()
  for (const [what, damage, want] of [['missing', () => fs.rmSync(file), 'missing'], ['changed', () => fs.appendFileSync(file, '!'), 'failed'], ['cut', () => fs.writeFileSync(file, text.slice(3)), 'failed'], ['empty', () => fs.writeFileSync(file, ''), 'failed'], ['unreadable', () => { fs.rmSync(file); fs.mkdirSync(file) }, 'blocked']]) {
    damage(); const v = await s.verify(); assert.deepEqual([v.ok, v.code, s.status().status], [false, want, want], what); assert.match(v.text, /Check & repair/); if (want !== 'blocked') assert.match(v.text, /^A part of the solver is missing or damaged\./, what)
    assert.equal((await s.selfTest()).ok, false, what); assert.equal(await fails(ask(s)), want === 'failed' ? 'not-ready' : want, what); await back()
  }
  assert.deepEqual(seen.slice(0, 5), ['ready', 'missing', 'starting', 'ready', 'failed'])
  const below = make(exe, { data: [{ version: '5.41', file: path.join(file, 'x.dat'), sha256: sha(file) }] }); assert.equal((await below.verify()).code, 'missing')
  // nothing is said about the file when the program itself is missing
  const none = new Solver({ exe: path.join(dir, 'nothing'), sha256: sha(exe), build: BUILD, data: [{ version: '5.41', file: path.join(dir, 'neither'), sha256: '' }] }); assert.match((await none.verify()).text, /^The solver program is missing/)
})

test('a program that does not find what it has learned makes the solver "missing" until it is repaired', async () => {
  const flag = path.join(dir, 'away'), exe = program(`if (require('fs').existsSync(${JSON.stringify(flag)})) process.exit(4); say(answer)`), s = await ready(exe), seen = []; s.on('status', (x) => seen.push([x.status, x.text]))
  assert.equal((await ask(s)).reply.id, 7); fs.writeFileSync(flag, '')
  assert.deepEqual(await Promise.all([fails(ask(s)), fails(ask(s, { wire: '8 x', version: '5.40' }))]), ['missing', 'missing']); assert.equal(seen.length, 1); assert.equal(seen[0][0], 'missing'); assert.match(seen[0][1], /^A part of the solver is missing or damaged\. .*Repair files/)
  assert.equal(await fails(ask(s)), 'missing'); assert.equal(await fails(ask(s, { version: '5.39' })), 'missing'); await until(() => running() === 0 && s.status().busy === 0)
  fs.rmSync(flag); assert.equal((await s.verify()).ok, true); assert.equal((await s.selfTest()).ok, true); assert.equal((await ask(s)).reply.id, 7)
  // already in the start-up test
  const first = make(program('', { change: 'if (id === 2) process.exit(4)' })); await first.verify(); const r = await first.selfTest(); assert.deepEqual([r.ok, first.status().status, r.text], [false, 'missing', first.status().text]); assert.match(r.text, /^A part of the solver is missing/)
})

test('the real solver: known answers, always the same answer to the same question, in every version', needs, async () => {
  const s = await realSolver({ slots: 2 }), same = (r) => ({ ...r, id: 0, ms: 0 })
  for (const [i, version] of ['5.41', '5.40', '5.39'].entries()) {
    const first = 100 + 1000 * i; let n = first
    for (let hand = 0; n < first + 8; hand++) {
      const g = game({ stackBB: 40, solver: version }, { seed: 5 + hand }); g.build = s.build; g.deal()
      while (g.playing && n < first + 30) {
        const k = g.issue(++n, performance.now()), [a, b] = await Promise.all([k.id, 5000 + n].map((id) => s.decide({ wire: version === '5.41' ? k.wire.replace(/^(hand \d+) \d+/, '$1 ' + id) : k.wire.replace(/^\d+/, id), version: k.version, deadline: performance.now() + 5000 })))
        assert.deepEqual([k.version, a.reply.id, b.reply.id], [version, k.id, 5000 + n]); assert.deepEqual(same(a.reply), same(b.reply)); assert.equal(g.commit(k, a, k.turnStarted + 1).mode, version)
      }
      const last = g.reading(++n); if (last && !g.playing) { const [a, b] = await Promise.all([1, 2].map(() => s.ask({ args: ['--read541'], wire: last.wire, lane: 'play', deadline: performance.now() + 5000 }))); assert.deepEqual(same(a), same(b)); g.learn(last, a); assert.equal(g.known().hands, 1) }
    }
    assert.ok(n >= first + 8, 'only ' + (n - first) + ' decisions')
  }
})

test('the real solver without what it has learned, or with a cut file, says so', needs, async () => {
  const { exe, data, ...o } = programs()
  for (const which of [0, 1]) for (const cut of [false, true]) {
    const at = fs.mkdtempSync(path.join(dir, 'real-')), here = (file) => path.join(at, path.basename(file)); for (const file of [exe, ...data.map((d) => d.file)]) fs.copyFileSync(file, here(file))
    const spoilt = here(data[which].file); if (cut) fs.truncateSync(spoilt, 100000); else fs.rmSync(spoilt)
    const s = new Solver({ ...o, exe: here(exe), data: data.map((d) => ({ ...d, file: here(d.file) })) }), what = path.basename(spoilt) + (cut ? ' cut' : ' missing'); assert.equal((await s.verify()).code, cut ? 'failed' : 'missing', what)
    s.data = []; assert.equal((await s.verify()).ok, true); const r = await s.selfTest(); assert.deepEqual([r.ok, s.status().status], [false, 'missing'], what); assert.match(r.text, /^A part of the solver is missing or damaged/)      // as if it had vanished after the check
  }
})
