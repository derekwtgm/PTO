'use strict'
// Diagnostics and "Test this PC" with the real core and the real solver. (Linux)
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path')
const { SERVICE, INPUTS, ROOT, folder, until, wait, processes } = require('./helpers.js')
const { Diagnostics, PcTest, SolverCheck, PLAN, systemVersion } = require(path.join(SERVICE, 'checks.js')), { Solver } = require(path.join(SERVICE, 'solver.js')), { Session, defaults } = require(path.join(SERVICE, 'session.js'))
const { History } = require(path.join(SERVICE, 'history.js')), { GPU_TEXT } = require(path.join(SERVICE, 'monitor.js'))

const PINS = require(path.join(ROOT, 'tools/inputs.json')), { version, build } = PINS.solver, PIN = PINS.linux['solver/mwcli'].sha256, SENTENCE = /^[A-Z0-9"].*[.…]$/
/** The files of the solver in a folder of their own: the program and what it has learned, for 5.41 and for 5.40. */
const LEARNED = ['live541.dat', 'live540.dat']
const copy = () => { const dir = folder('solver'), exe = path.join(dir, 'mwcli'); for (const f of ['mwcli', ...LEARNED]) fs.copyFileSync(path.join(INPUTS, 'linux', f), path.join(dir, f)); fs.chmodSync(exe, 0o755); return exe }
const beside = (exe, name) => path.join(path.dirname(exe), name)
/** A stand-in for the solver program: a shell script with its own hash. */
const script = (text) => { const exe = path.join(folder('script'), 'mwcli'); fs.writeFileSync(exe, '#!/bin/sh\n' + text, { mode: 0o755 }); for (const f of LEARNED) fs.copyFileSync(path.join(INPUTS, 'linux', f), beside(exe, f)); return { exe, sha256: require('node:crypto').createHash('sha256').update(fs.readFileSync(exe)).digest('hex') } }
const { EventEmitter } = require('node:events')

function parts({ exe = copy(), sha256 = PIN, data = folder('data'), files = () => null, hotkey, launcher = true, restarted = 0, plan, slots } = {}) {
  const solver = new Solver({ exe, sha256, data: LEARNED.map((f) => ({ version: PINS.linux['solver/' + f].strategy, file: beside(exe, f), sha256: PINS.linux['solver/' + f].sha256 })), version, build, slots }), solverCheck = new SolverCheck(solver), log = [], monitor = Object.assign(new EventEmitter(), { processor: { name: 'Test processor', threads: 8 }, gpu: { available: false, text: GPU_TEXT.none }, card: null })
  const settings = { problem: null }, history = new History({ dir: path.join(data, 'history') }), study = { view: () => ({ status: 'off' }) }
  const app = { name: 'EightMax Workbench', version: '0.37.0', milestone: '6.14', build: '0123456789abcdef' }
  const diagnostics = new Diagnostics({ solver, solverCheck, monitor, settings, history, data, files, ...(hotkey ? { hotkey } : {}), launcher, restarted, log: (t) => log.push(t) })
  const pc = new PcTest({ Session, History, defaults, solver, solverCheck, monitor, study, dir: path.join(data, 'reports'), app, log: (t) => log.push(t), plan })
  const beat = setInterval(() => monitor.emit('sample', { cpu: 40, memory: 30, gpu: null, p50: 1, p95: 1, appMB: 80 }), 200); test.after(() => clearInterval(beat))
  return { solver, solverCheck, monitor, settings, history, study, diagnostics, pc, data, log, exe, row: (id) => diagnostics.view().find((d) => d.id === id) }
}
function readable(rows) {
  for (const r of rows) {
    assert.deepEqual(Object.keys(r), ['id', 'label', 'status', 'text', 'fix', 'action']); assert.ok(['ok', 'warn', 'fail', 'running'].includes(r.status))
    assert.match(r.text, SENTENCE, r.id); if (r.status === 'warn' || r.status === 'fail') assert.match(r.fix, SENTENCE, r.id + ' says what to do'); if (r.status === 'ok') assert.equal(r.fix, null)
    assert.ok(!/undefined|null|NaN|\[object/.test(r.text + (r.fix || '')), r.text)
  }
}

test('everything in order', async () => {
  const p = parts({ files: () => ({ state: 'done', ok: true, text: 'All 41 program files are complete.' }) })
  let changes = 0; p.diagnostics.on('change', () => changes++)
  const run = p.diagnostics.run(); assert.equal(p.diagnostics.run(), run, 'a second run joins the first')
  assert.deepEqual([...new Set(p.diagnostics.view().map((d) => d.status))].sort(), ['ok', 'running']); readable(p.diagnostics.view())
  await run
  const rows = p.diagnostics.view(); readable(rows)
  assert.deepEqual(rows.map((r) => r.id), ['files', 'solver', 'solver-answer', 'data-folder', 'disk', 'memory', 'processor', 'system', 'settings', 'graphics'])
  assert.deepEqual(rows.filter((r) => r.status !== 'ok'), []); assert.match(p.row('solver-answer').text, /answers correctly.*\d+ ms/); assert.equal(p.solver.status().status, 'ready'); assert.ok(changes >= 9)
  assert.deepEqual(fs.readdirSync(p.data), [], 'nothing is left in the data folder')
})

test('problems with the solver program', async () => {
  const gone = parts({ exe: '/nowhere/mwcli' }); await gone.diagnostics.run(); readable(gone.diagnostics.view())
  assert.equal(gone.row('solver').status, 'fail'); assert.equal(gone.row('solver').action, 'repair-files'); assert.match(gone.row('solver').text, /missing/); assert.equal(gone.row('solver-answer').status, 'fail')
  const other = parts({ sha256: 'ab'.repeat(32) }); await other.diagnostics.run(); readable(other.diagnostics.view()); assert.match(other.row('solver').text, /damaged/); assert.equal(other.row('solver').action, 'repair-files')
  const blocked = parts(); fs.chmodSync(blocked.exe, 0o644); await blocked.diagnostics.run(); readable(blocked.diagnostics.view())
  assert.equal(blocked.row('solver').status, 'fail'); assert.equal(blocked.row('solver').action, 'open-windows-security'); assert.match(blocked.row('solver').fix, /Windows Security/); assert.equal(blocked.row('solver-answer').action, 'open-windows-security')
  const wrong = parts(script('read x; echo \'{"build":"' + build + '","mode":"5.41","id":1,"type":"fold","amount":0,"choices":[{"type":"fold","amount":0,"value":0,"share":1000}]}\'')); await wrong.diagnostics.run(); readable(wrong.diagnostics.view())
  assert.equal(wrong.row('solver').status, 'ok', 'the file itself is the right one'); assert.equal(wrong.row('solver-answer').status, 'fail'); assert.match(wrong.row('solver-answer').text, /wrong answer/)
})

for (const name of LEARNED) test('the solver has three files: without ' + name + ', or with a damaged one, it does not work either', async () => {
  const p = parts({ plan: { quick: [{ tables: 1, ms: 300 }], long: [] } }), file = beside(p.exe, name), good = fs.readFileSync(file), rows = () => ['solver', 'solver-answer'].map((id) => p.row(id)), bad = Buffer.from(good); bad[bad.length - 7] ^= 1
  for (const [what, change, status] of [['gone', () => fs.unlinkSync(file), 'missing'], ['damaged', () => fs.writeFileSync(file, bad), 'failed'], ['cut off', () => fs.writeFileSync(file, good.subarray(0, 1e6)), 'failed'], ['empty', () => fs.writeFileSync(file, ''), 'failed']]) {
    change(); await p.diagnostics.run(); readable(p.diagnostics.view()); assert.equal(p.solver.status().status, status, what)
    for (const r of rows()) { assert.deepEqual([r.status, r.action], ['fail', 'repair-files'], what); assert.match(r.text, /^A part of the solver is missing or damaged\. Open "Check & repair"/) } assert.deepEqual(processes(p.exe), [])
    await p.pc.start('quick'); assert.match(p.pc.view().text, /^Not passed: the solver does not work\./, what); fs.writeFileSync(file, good); await p.diagnostics.run(); assert.deepEqual(rows().map((r) => r.status), ['ok', 'ok'], what)
  }
  // taken away while the program runs: noticed at the next question of a game, without a new run of the checks
  fs.renameSync(file, file + '.away'); await p.solver.decide(name === LEARNED[0] ? { version: '5.41', wire: 'hand 24 1 0 1 50 100 10 0 0 0 0 0 0 2500 2500 0 0 0 0 0 0 50 49 0 0' } : { version: '5.40', wire: '1 0 1 50 100 10 0 0 0 0 0 0 2500 2500 0 0 0 0 0 0 50 49 0 0 0 0 0 0 0 0 0 0 0' }).catch(() => {}); assert.deepEqual(rows().map((r) => [r.status, r.action]), Array(2).fill(['fail', 'repair-files'])); readable(rows())
})

test('a solver that vanishes later, and one that comes back after a repair', async () => {
  const p = parts(), both = (key) => ['solver', 'solver-answer'].map((id) => p.row(id)[key]); await p.diagnostics.run(); assert.deepEqual(both('status'), ['ok', 'ok'])
  fs.renameSync(p.exe, p.exe + '.away'); await p.solver.decide({ version: '5.41', wire: 'x' }).catch(() => {})
  assert.deepEqual(both('status'), ['fail', 'fail'], 'shown without a new run: no file, no answer'); assert.deepEqual(both('action'), ['repair-files', 'repair-files'])
  fs.renameSync(p.exe + '.away', p.exe); await p.diagnostics.run(); assert.deepEqual(both('status'), ['ok', 'ok']); assert.equal(p.solver.status().status, 'ready')
})

test('what the launcher says about the files', () => {
  let files = null; const p = parts({ files: () => files })
  assert.equal(p.row('files').status, 'running')
  files = { state: 'checking', text: 'Checking file 3 of 41.' }; assert.deepEqual([p.row('files').status, p.row('files').text], ['running', 'Checking file 3 of 41.'])
  files = { state: 'done', ok: false, antivirus: false, text: 'One file is damaged.' }; assert.deepEqual([p.row('files').status, p.row('files').action], ['fail', 'repair-files'])
  files = { state: 'done', ok: false, antivirus: true, text: 'Windows Security removed a file.' }; assert.deepEqual([p.row('files').status, p.row('files').action], ['fail', 'open-windows-security'])
  readable([p.row('files')])
  const alone = parts({ launcher: false }); assert.equal(alone.row('files').status, 'warn'); readable([alone.row('files')])
  assert.equal(p.row('restart'), undefined); const again = parts({ restarted: 2 }); assert.match(again.row('restart').text, /2 times/); readable([again.row('restart')])
})

test('the data folder, the disk, the memory and the processor', async (t) => {
  const file = path.join(folder('x'), 'not-a-folder'); fs.writeFileSync(file, ''); const p = parts({ data: file }); await p.diagnostics.run(); readable(p.diagnostics.view())
  assert.equal(p.row('data-folder').status, 'fail'); assert.match(p.row('data-folder').text, /saved games and reports will be lost\.$/); assert.match(p.log.join(), /cannot be written/)
  const q = parts(), GIB = 1024 ** 3, disk = (free) => t.mock.method(fs.promises, 'statfs', async () => ({ bsize: 4096, bavail: Math.floor(free / 4096) })), memory = (free) => t.mock.method(os, 'freemem', () => free)
  for (const [bytes, status, text] of [[50 * GIB, 'ok', '50.0 GB'], [500 * GIB, 'ok', '500 GB'], [1.2 * GIB, 'warn', '1.2 GB'], [50e6, 'fail', '48 MB']]) { disk(bytes); const r = await q.diagnostics.checkDisk(); assert.equal(r.status, status); assert.ok(r.text.includes(text), r.text); assert.equal(!!r.fix, status !== 'ok') }
  for (const [bytes, status] of [[8 * GIB, 'ok'], [1 * GIB, 'warn'], [0.2 * GIB, 'fail']]) { memory(bytes); const r = await q.diagnostics.checkMemory(); assert.equal(r.status, status); assert.equal(!!r.fix, status !== 'ok') }
  for (const [threads, status] of [[16, 'ok'], [4, 'ok'], [2, 'warn'], [1, 'warn']]) { q.monitor.processor = { name: 'P', threads }; assert.equal((await q.diagnostics.checkProcessor()).status, status) }
  q.history.problem = 'The history could not be saved (the disk is full). Play goes on.'; assert.equal(q.row('history').status, 'warn'); readable([q.row('history')])
  q.monitor.gpu = { available: true, name: 'RTX', memoryTotalMB: 8188, text: 'Only information.' }; assert.match(q.row('graphics').text, /RTX, 8.0 GB/)
})

test('settings and the emergency key are shown as they are now, not as they were at the last check', async () => {
  let works = null; const p = parts({ hotkey: () => works }); assert.equal(p.row('settings').status, 'running'); await p.diagnostics.run(); assert.equal(p.row('settings').status, 'ok'); assert.equal(p.row('key'), undefined)
  p.settings.problem = { text: 'Your settings could not be saved.', fix: 'Check that the disk is not full.' }; assert.deepEqual([p.row('settings').status, p.row('settings').text], ['warn', 'Your settings could not be saved.']); readable([p.row('settings')])
  assert.equal(p.row('data-folder').text, 'Settings, history, saved games and reports can be saved.'); p.settings.problem = null; assert.deepEqual([p.row('settings').status, p.row('settings').fix, p.row('settings').text], ['ok', null, 'Your settings are saved.'])
  p.settings.notice = 'The table settings now use the new solver.'; assert.equal(p.row('settings').text, 'Your settings are saved. The table settings now use the new solver.'); readable([p.row('settings')])
  works = true; assert.equal(p.row('key'), undefined); works = false; readable([p.row('key')]); assert.equal(p.row('key').status, 'warn'); assert.match(p.row('key').text, /Another program uses the keys Ctrl\+Alt\+F12/); assert.match(p.row('key').fix, /red button.*Esc key.*Emergency stop/)
})

test('a check that hangs or fails does not stop the others', async () => {
  const p = parts(); p.diagnostics.o.limitMs = 300
  p.diagnostics.items.find((i) => i.id === 'disk').check = () => new Promise(() => {}); p.diagnostics.items.find((i) => i.id === 'system').check = async () => { throw new Error('boom') }
  await p.diagnostics.run(); readable(p.diagnostics.view())
  assert.match(p.row('disk').text, /did not finish/); assert.equal(p.row('system').status, 'warn'); assert.match(p.log.join(), /boom/); assert.equal(p.row('settings').status, 'ok')
})

test('names of Windows versions', () => {
  assert.deepEqual(systemVersion('Windows 10 Pro', '10.0.19045'), { name: 'Windows 10 Pro', build: '10.0.19045' }); assert.equal(systemVersion('Windows 10 Home', '10.0.22631').name, 'Windows 11 Home'); assert.equal(systemVersion('Windows 11 Pro', '10.0.26100').name, 'Windows 11 Pro')
})

// ---- test this PC

test('the plan is the one of the specification', () => {
  assert.deepEqual(PLAN.quick.map((s) => s.tables), [1, 2, 4, 6, 8, 10]); assert.ok(PLAN.quick.every((s) => s.ms === 12000)); assert.deepEqual(PLAN.long.slice(0, 6), PLAN.quick); assert.deepEqual({ ...PLAN.long[6] }, { tables: 10, ms: 1800000, endurance: true }); assert.equal(PLAN.long.length, 7)
})

test('a short test with real tables: progress, result, report', async () => {
  const p = parts({ plan: { quick: [{ tables: 1, ms: 1200 }, { tables: 3, ms: 1500 }], long: [{ tables: 1, ms: 500 }] } }), seen = []
  p.pc.on('change', () => seen.push(p.pc.view()))
  assert.throws(() => p.pc.start('huge'), { code: 'bad-length' }); await assert.rejects(p.pc.report(), { code: 'no-report', status: 404 })
  const done = p.pc.start('quick'); assert.throws(() => p.pc.start('quick'), { code: 'test-running' }); assert.equal(p.pc.running, true)
  await done
  assert.equal(p.pc.running, false)
  for (let i = 1; i < seen.length; i++) assert.ok(seen[i].progress >= seen[i - 1].progress && seen[i].progress <= 1, 'progress only grows')
  const texts = seen.map((s) => s.text).join(' '); for (const x of ['Step 1 of 3: checking the solver.', 'Step 2 of 3: opening 1 table.', 'Step 3 of 3: opening 3 tables.', 'playing 3 tables at full speed']) assert.ok(texts.includes(x), x)
  const { state, progress, text, result } = p.pc.view()
  assert.equal(state, 'done'); assert.equal(progress, 1); assert.equal(text, 'Passed. This PC plays 3 tables at full speed without problems.'); assert.equal(result.ok, true); assert.equal(result.recommended, 3)
  for (const r of result.rows) { assert.equal(r.status, 'passed'); assert.ok(r.decisions > 5 && r.confirmed === r.decisions && r.held === 0 && r.refused === 0 && r.hands >= 1); assert.ok(r.p50 > 0 && r.p50 <= r.p95 && r.p95 <= r.max && r.max < 1500); assert.equal(r.cpu, 40); assert.equal(r.gpu, null); assert.ok(r.rulesCheck.actions > 0) }
  assert.deepEqual(result.rows.map((r) => r.tables), [1, 3])
  const files = fs.readdirSync(path.join(p.data, 'reports')); assert.deepEqual(files, [result.file]); assert.match(result.file, /^pc-test-\d{4}-\d\d-\d\d-\d\d-\d\d-\d\d-quick\.json$/)
  const { file, data } = await p.pc.report(), report = JSON.parse(data); assert.equal(file, result.file); assert.equal(data, fs.readFileSync(path.join(p.data, 'reports', file), 'utf8'))
  assert.equal(Object.keys(report)[0], 'readable'); const lines = report.readable.join('\n')
  for (const x of ['EightMax Workbench 0.37.0, milestone 6.14, build 0123456789abcdef', 'RESULT: Passed.', 'Test processor, 8 logical processors', 'EightMax ' + version + ', build ' + build, 'Memory:', 'System:', 'no NVIDIA card found']) assert.ok(lines.includes(x), x)
  assert.ok(!/undefined|null|NaN|\[object/.test(lines), lines)
  for (const secret of [os.hostname(), os.homedir() + '/', p.data, p.exe, '/tmp']) assert.ok(!data.includes(secret), 'the report contains ' + secret)
  assert.equal(p.history.counts.decisions, 0, 'the history of the user is not touched'); assert.equal(fs.existsSync(path.join(p.data, 'history')), false)
  // after a restart of the program the newest report is found in the folder
  assert.equal((await new PcTest({ ...p.pc.o }).report()).file, result.file); await until('no solver is left', () => !processes(p.exe).length, 1000)
})

test('cancel: nothing plays any more when it returns, and a new test can start at once', async () => {
  const p = parts({ plan: { quick: [{ tables: 4, ms: 60000 }], long: [{ tables: 1, ms: 300 }] } }), first = p.pc.start('quick')
  await until('tables play', () => p.pc.session && p.pc.session.view().session.totals.decisions > 5, 10000)
  const session = p.pc.session; p.pc.cancel()
  assert.equal(p.pc.running, false); assert.equal(session.playing, false); assert.equal(p.pc.session, null); assert.deepEqual([p.pc.view().state, p.pc.view().result], ['cancelled', null])
  const before = session.view().session.totals.decisions, second = p.pc.start('long')
  await first; assert.equal(p.pc.running, true, 'the end of the first test does not touch the second'); await second
  assert.equal(p.pc.view().state, 'done'); assert.equal(session.view().session.totals.decisions, before); p.pc.cancel(); assert.equal(p.pc.view().state, 'done')
  assert.equal(fs.readdirSync(path.join(p.data, 'reports')).length, 1, 'only the finished test has a report')
  const early = p.pc.start('quick'); p.pc.cancel('Stopped early.'); await early; assert.equal(p.pc.view().text, 'Stopped early.'); await wait(300); assert.deepEqual(processes(p.exe), [])
})

test('cancelled while the report is being written: "No report was saved" is true', async (t) => {
  const p = parts({ plan: { quick: [{ tables: 1, ms: 300 }], long: [] } }), write = fs.promises.writeFile; let after = null
  t.mock.method(fs.promises, 'writeFile', async (file, data) => { if (/pc-test-/.test(file)) { await write(file, data.slice(0, 100)); p.pc.cancel() } await write(file, data) })
  await p.pc.start('quick'); after = p.pc.view(); assert.equal(after.state, 'cancelled'); assert.match(after.text, /No report was saved/); assert.deepEqual(fs.readdirSync(path.join(p.data, 'reports')), []); await assert.rejects(p.pc.report(), { code: 'no-report' })
})

test('the time in which the PC was asleep is not counted as played', async () => {
  const p = parts({ plan: { quick: [{ tables: 2, ms: 60000 }], long: [] } }), now = performance.now; let asleep = 0
  performance.now = () => now.call(performance) + asleep
  try {
    const done = p.pc.start('quick'); await until('tables play', () => p.pc.session && /playing/.test(p.pc.view().text) && p.pc.session.view().session.totals.decisions > 5, 10000); await wait(500); assert.equal(p.pc.running, true)
    asleep = 9000; await wait(300); assert.equal(p.pc.running, true, 'a PC that is busy for some seconds is no reason'); asleep = 9000 + 3600000; await done
  } finally { performance.now = now }
  const v = p.pc.view(); assert.equal(v.state, 'cancelled'); assert.match(v.text, SENTENCE); assert.match(v.text, /asleep.*No report was saved\. Please start it again\.$/); assert.deepEqual(fs.readdirSync(p.data), []); await wait(200); assert.deepEqual(processes(p.exe), [])
})

test('a PC that is too slow: the number of tables that went well is named and used for the long step', async () => {
  // From question 101 of a session on every answer comes too late, so one table finishes its time and two do not. The last step has
  // time for about 40 decisions: then one answer that is late because this computer was busy is still below 5 of 100.
  const real = path.join(INPUTS, 'linux/mwcli'), slow = script('read line; id=${line#hand * }; id=${id%% *}; if [ "$id" -gt 100 ]; then sleep 2; fi; echo "$line" | ' + real + ' "$@"')
  const p = parts({ ...slow, plan: { quick: [1, 2, 4].map((tables) => ({ tables, ms: 700 })), long: [{ tables: 1, ms: 300 }, { tables: 2, ms: 60000 }, { tables: 4, ms: 300 }, { tables: 10, ms: 2500, endurance: true }] } })
  await p.pc.start('long')
  const { text, result } = p.pc.view(); assert.equal(result.ok, false); assert.equal(result.recommended, 1, text + ' ' + JSON.stringify(result.rows))
  assert.deepEqual(result.rows.map((r) => r.status), ['passed', 'failed', result.rows[2].status, 'passed']); assert.equal(result.rows[3].tables, 1, 'the long step plays the number that went well')
  assert.ok(result.rows[1].held >= 1); assert.equal(result.rows[1].code, 'too-slow'); assert.match(result.rows[1].text, /^Table \d was stopped because the solver was too slow three times in a row\.$/); assert.ok(result.rows[1].late >= 3)
  assert.match(text, /^This PC plays up to 1 table well at full speed\. With 2 tables there was a problem: Table \d was stopped/); assert.ok(!/undefined/.test(JSON.stringify(result)))
})

test('a solver that does not work: told at once, nothing is played', async () => {
  const p = parts({ exe: '/nowhere/mwcli', plan: { quick: [{ tables: 1, ms: 300 }, { tables: 2, ms: 300 }], long: [] } }); await p.pc.start('quick')
  const { text, result } = p.pc.view(); assert.match(text, /^Not passed: the solver does not work/); assert.deepEqual(result.rows.map((r) => r.status), ['not-played', 'not-played']); assert.equal(result.recommended, 0); assert.ok(!JSON.stringify(result).includes('nowhere'))
})

test('when a step fails: late answers, slow answers, one held table', async () => {
  const p = parts(); let late = 0, p95 = 900, held = null
  const fake = class extends EventEmitter {
    start(c) { this.c = c; this.playing = true } stop() { this.playing = false; this.stopped = true }
    view() { return { session: { state: this.stopped ? 'stopped' : 'running', reason: null, can: { stop: !this.stopped }, totals: { hands: 9, decisions: 100 - late, confirmed: 100 - late, late, refused: 0, retries: late, tournaments: 0 }, playedMs: 1000 }, tables: [{ id: 1, held: null }, { id: 2, held }] } }
    get latency() { return { count: 100, p50: 100, p95, max: 1500, recent: [] } }
  }
  const step = async () => { const t = new PcTest({ ...p.pc.o, Session: fake, plan: { quick: [{ tables: 2, ms: 150 }], long: [] } }); await t.start('quick'); return t.view() }
  for (const [n, ok] of [[0, true], [4, true], [5, false], [50, false]]) { late = n; const v = await step(); assert.equal(v.result.ok, ok, n + ' late'); if (!ok) assert.match(v.text, /took longer than 1\.5 seconds/) }
  late = 0
  for (const [ms, ok] of [[1499, true], [1500, false]]) { p95 = ms; const v = await step(); assert.equal(v.result.ok, ok, 'p95 ' + ms) }
  p95 = 900; held = { code: 'sync', text: 'x', canRetry: true }; const v = await step(); assert.equal(v.result.ok, false); assert.equal(v.result.rows[0].held, 1); assert.match(v.text, /^Not passed\. Table 2 was stopped because an action could not be confirmed at the table\./)
})

test('an unexpected error in a test ends the test, not the program; a full disk keeps the report in memory', async () => {
  const p = parts({ plan: { quick: [{ tables: 1, ms: 300 }], long: [{ tables: 1, ms: 300 }] } })
  const broken = new PcTest({ ...p.pc.o, Session: class { start() { throw new TypeError('inner') } view() { return { session: { can: {} } } } } }); await broken.start('quick')
  assert.equal(broken.view().state, 'done'); assert.equal(broken.view().result, null); assert.match(broken.view().text, /try again\.$/); assert.match(p.log.join(), /inner/)
  fs.writeFileSync(path.join(p.data, 'reports'), 'a file in the way'); await p.pc.start('quick'); assert.match(p.pc.view().text, /could not be saved.*download/); assert.ok(JSON.parse((await p.pc.report()).data).ok)
})

test('diagnostics and PC test at the same moment ask the solver once', async () => {
  const p = parts({ plan: { quick: [{ tables: 1, ms: 200 }], long: [] } }); let asked = 0; const { selfTest } = p.solver; p.solver.selfTest = function () { asked++; return selfTest.call(this) }
  const both = [p.diagnostics.run(), p.pc.start('quick'), p.diagnostics.run()]; await Promise.all(both); assert.equal(asked, 1); assert.equal(p.row('solver-answer').status, 'ok'); assert.equal(p.pc.view().result.ok, true)
})
