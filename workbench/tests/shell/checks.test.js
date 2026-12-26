'use strict'
// Diagnostics and "Test this PC" with the real core and the real solver. (Linux)
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path')
const { SERVICE, INPUTS, ROOT, folder, until, wait, processes } = require('./helpers.js')
const { Diagnostics, PcTest, SolverCheck, PLAN, systemVersion } = require(path.join(SERVICE, 'checks.js')), { Solver } = require(path.join(SERVICE, 'solver.js')), { Session, defaults } = require(path.join(SERVICE, 'session.js'))
const { History } = require(path.join(SERVICE, 'history.js')), { GPU_TEXT } = require(path.join(SERVICE, 'monitor.js')), { told, NOTHING } = require(path.join(SERVICE, 'graphics.js'))

const PINS = require(path.join(ROOT, 'tools/inputs.json')), { version, build } = PINS.solver, PIN = PINS.linux['solver/mwcli'].sha256, SENTENCE = /^[A-Z0-9"].*[.…]$/
/** The files of the solver in a folder of their own: the program and what it has learned, for 5.41 and for 5.40. */
const LEARNED = ['live541.dat', 'live540.dat']
// Each copy has 350 MB, so none outlives its test: all together would fill the disk.
const copies = [], own = (name) => { const dir = folder(name); copies.push(dir); return dir }; test.afterEach(() => { for (const dir of copies.splice(0)) fs.rmSync(dir, { recursive: true, force: true }) })
const copy = () => { const dir = own('solver'), exe = path.join(dir, 'mwcli'); for (const f of ['mwcli', ...LEARNED]) fs.copyFileSync(path.join(INPUTS, 'linux', f), path.join(dir, f)); fs.chmodSync(exe, 0o755); return exe }
const beside = (exe, name) => path.join(path.dirname(exe), name)
/** A stand-in for the solver program: a shell script with its own hash. */
const script = (text) => { const exe = path.join(own('script'), 'mwcli'); fs.writeFileSync(exe, '#!/bin/sh\n' + text, { mode: 0o755 }); for (const f of LEARNED) fs.copyFileSync(path.join(INPUTS, 'linux', f), beside(exe, f)); return { exe, sha256: require('node:crypto').createHash('sha256').update(fs.readFileSync(exe)).digest('hex') } }
const { EventEmitter } = require('node:events')

function parts({ exe = copy(), sha256 = PIN, data = folder('data'), files = () => null, hotkey, launcher = true, restarted = 0, plan, slots, graphics } = {}) {
  const solver = new Solver({ exe, sha256, data: LEARNED.map((f) => ({ version: PINS.linux['solver/' + f].strategy, file: beside(exe, f), sha256: PINS.linux['solver/' + f].sha256 })), version, build, slots }), solverCheck = new SolverCheck(solver), log = [], monitor = Object.assign(new EventEmitter(), { processor: { name: 'Test processor', threads: 8 }, gpu: { available: false, text: GPU_TEXT.none }, card: null })
  const settings = { problem: null }, history = new History({ dir: path.join(data, 'history') }), study = { view: () => ({ status: 'off' }) }
  const app = { name: 'EightMax Workbench', version: '0.37.0', milestone: '6.14', build: '0123456789abcdef' }
  const diagnostics = new Diagnostics({ solver, solverCheck, monitor, graphics, settings, history, data, files, ...(hotkey ? { hotkey } : {}), launcher, restarted, log: (t) => log.push(t) })
  const pc = new PcTest({ Session, History, defaults, solver, solverCheck, monitor, study, graphics, dir: path.join(data, 'reports'), app, log: (t) => log.push(t), plan })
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
  assert.throws(() => p.pc.start('huge'), { code: 'bad-length', message: 'Choose one of the three tests.' }); await assert.rejects(p.pc.report(), { code: 'no-report', status: 404 })
  const done = p.pc.start('quick'); assert.throws(() => p.pc.start('quick'), { code: 'test-running' }); assert.equal(p.pc.running, true)
  await done
  assert.equal(p.pc.running, false)
  for (let i = 1; i < seen.length; i++) assert.ok(seen[i].progress >= seen[i - 1].progress && seen[i].progress <= 1, 'progress only grows')
  const texts = seen.map((s) => s.text).join(' '); for (const x of ['Step 1 of 3: checking the solver.', 'Step 2 of 3: opening 1 table.', 'Step 3 of 3: opening 3 tables.', 'playing 3 tables at full speed']) assert.ok(texts.includes(x), x)
  const { state, progress, text, result } = p.pc.view()
  assert.equal(state, 'done'); assert.equal(progress, 1); assert.equal(text, 'Passed. This PC plays 3 tables at full speed without problems.'); assert.equal(result.ok, true); assert.equal(result.recommended, 3)
  for (const r of result.rows) { assert.equal(r.status, 'passed'); assert.ok(r.decisions > 5 && r.confirmed === r.decisions && r.held === 0 && r.refused === 0 && r.hands >= 1); assert.ok(r.p50 > 0 && r.p50 <= r.p95 && r.p95 <= r.max && (r.max > 1500) === (r.over > 0)); assert.equal(r.cpu, 40); assert.equal(r.gpu, null); assert.ok(r.rulesCheck.actions > 0) }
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

test('the comparison of graphics card and processor: in the list of checks and in the report, also when there was none yet', async () => {
  let result = null; const at = Date.UTC(2026, 11, 26, 9, 30), last = (o) => { result = o && told({ at, seconds: 65, threads: 8, ...NOTHING, ...o }) }, graphics = { view: () => ({ status: result ? 'done' : 'off', text: 'not used here', result }) }
  const p = parts({ graphics, plan: { quick: [{ tables: 1, ms: 200 }], long: [] } }), report = async () => { await p.pc.start('quick'); const { data } = await p.pc.report(), x = JSON.parse(data); assert.ok(!/undefined|null|NaN|\[object/.test(x.readable.join('\n'))); return { ...x, line: x.readable.filter((l) => l.startsWith('Comparison:')) } }
  const row = () => { const r = p.row('graphics'); readable([r]); return r }, card = { card: 'NVIDIA GeForce RTX 4060 Ti', memoryMB: 8188 }; await p.diagnostics.run(); assert.ok(row().text.endsWith(' Graphics card and processor were not compared yet.'))
  const none = await report(); assert.equal(none.graphicsComparison, null); assert.deepEqual(none.line, ['Comparison:     graphics card and processor not compared yet'])
  assert.deepEqual(Object.keys(none), ['readable', 'ok', 'text', 'recommended', 'test', 'startedAt', 'finishedAt', 'app', 'pc', 'solver', 'solverStudyOpen', 'graphicsComparison', 'rows', 'line'], 'everything that older reports have is in its place')
  last({ kind: 'measured', ...card, processorSeconds: 5.21, cardSeconds: 0.84, times: 6.2, agreed: true }); assert.deepEqual([row().status, row().fix], ['ok', null]); assert.match(row().text, /6\.2 times as fast as with the processor alone\. Both came to the same result\.$/)
  const good = await report(); assert.deepEqual(good.graphicsComparison, { at: '2026-12-26T09:30:00.000Z', seconds: 65, threads: 8, kind: 'measured', ...card, processorSeconds: 5.21, cardSeconds: 0.84, times: 6.2, agreed: true, instead: null, detail: null, text: result.text })
  assert.match(good.line[0], /^Comparison:     graphics card and processor compared 2026-12-\d\d \d\d:\d\d:\d\d, NVIDIA GeForce RTX 4060 Ti\. The graphics card helps: .* the same result\.$/)
  last({ kind: 'differs', ...card, agreed: false }); assert.equal(row().status, 'warn'); assert.equal(row().fix, result.meaning); assert.match(row().fix, /^In Solver study choose "CPU only"/); assert.match((await report()).line[0], /did not come to the same result as the processor, so its results cannot be trusted\.$/)
  last({ kind: 'driver', detail: 'no OpenCL driver found' }); assert.equal(row().status, 'ok', 'a PC without a card for this has no fault'); assert.match((await report()).line[0], /^Comparison:     graphics card and processor compared [\d-]+ [\d:]+\. No graphics card can be used, .* nothing to compare\. \(no OpenCL driver found\)$/)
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
  const p = parts(), configs = []; let late = 0, p95 = 900, held = null, over = 0, lighter = 0
  const fake = class extends EventEmitter {
    start(c) { configs.push(c); this.c = c; this.playing = true } stop() { this.playing = false; this.stopped = true }
    view() { return { session: { state: this.stopped ? 'stopped' : 'running', reason: null, can: { stop: !this.stopped }, totals: { hands: 9, decisions: 100 - late, confirmed: 100 - late, late, refused: 0, retries: late, tournaments: 0 }, playedMs: 1000 }, tables: [{ id: 1, held: null }, { id: 2, held }] } }
    get latency() { const at = (x) => typeof x === 'number' ? x : x[this.c.tables] || 0; return { count: 100, p50: 100, p95, max: 1500, over: at(over), late, lighter: at(lighter), recent: [] } }
  }
  const step = async () => { const t = new PcTest({ ...p.pc.o, Session: fake, plan: { quick: [{ tables: 2, ms: 150 }], long: [] } }); await t.start('quick'); return t.view() }
  for (const [n, ok] of [[0, true], [4, true], [5, false], [50, false]]) { late = n; const v = await step(); assert.equal(v.result.ok, ok, n + ' late'); if (!ok) assert.match(v.text, /took longer than 1\.5 seconds/) }
  late = 0
  for (const [ms, ok] of [[1499, true], [1500, false]]) { p95 = ms; const v = await step(); assert.equal(v.result.ok, ok, 'p95 ' + ms) }
  p95 = 900; for (const [n, says] of [[0, 'Every action was correct and in time.'], [1, 'Every action was correct, but 1 decision took longer than 1.5 seconds.'], [3, 'Every action was correct, but 3 decisions took longer than 1.5 seconds.']]) { over = n; const [row] = (await step()).result.rows; assert.deepEqual([row.ok, row.over, row.lighter, row.text], [true, n, 0, says]) }
  for (const c of configs) assert.deepEqual([c.mode, c.seats, c.stackBB, c.blinds, c.payouts, c.speed, c.tables], ['tournament', 8, 50, 'rising', 'top3', 'max', 2], 'the kind of game that needs the most calculation')
  // It went well, but this PC has no room left: the result says so, and recommends the highest number of tables without that. Each entry: decisions over the limit and with less calculation by number of tables, then the end of the sentence, and the number recommended.
  const LESS = ' the solver calculated less, so that its answers came in time', steps = async (fails = 0) => { const t = new PcTest({ ...p.pc.o, Session: class extends fake { get latency() { return { ...super.latency, p95: this.c.tables === fails ? 1600 : 900 } } }, plan: { quick: [1, 2, 4, 6].map((tables) => ({ tables, ms: 120 })), long: [] } }); await t.start('quick'); return t.view().result }
  for (const [o, l, says, best] of [[0, 0, 'without problems.', 6], [{ 6: 2 }, { 6: 1204 }, 'but 2 decisions took longer than 1.5 seconds, and for 1,204 decisions' + LESS + '. With 4 tables that did not happen.', 6 - 2], [{ 1: 1, 4: 1, 6: 1 }, { 1: 9, 4: 9, 6: 1 }, 'but 1 decision took longer than 1.5 seconds, and for 1 decision' + LESS + '. With 2 tables that did not happen.', 2], [{ 4: 3 }, { 4: 7 }, 'without problems.', 6], [1, 9, 'but 1 decision took longer than 1.5 seconds, and for 9 decisions' + LESS + '.', 6]]) {
    over = o; lighter = l; const r = await steps(); assert.deepEqual([r.ok, r.recommended, r.text], [true, best, 'Passed. This PC plays 6 tables at full speed' + (says[0] === 'b' ? ', ' : ' ') + says])
  }
  over = { 4: 3 }; lighter = { 4: 88 }; const tight = await steps(6); assert.deepEqual([tight.ok, tight.recommended, tight.text], [false, 2, 'This PC plays up to 4 tables at full speed, but 3 decisions took longer than 1.5 seconds, and for 88 decisions' + LESS + '. With 2 tables that did not happen. With 6 tables there was a problem: Too many decisions took longer than 1.5 seconds.'])
  assert.deepEqual(tight.rows.map((r) => [r.over, r.lighter]), [[0, 0], [0, 0], [3, 88], [0, 0]]); assert.equal(tight.rows[2].text, 'Every action was correct, but 3 decisions took longer than 1.5 seconds, and for 88 decisions' + LESS + '.'); over = lighter = 0
  held = { code: 'sync', text: 'x', canRetry: true }; const v = await step(); assert.equal(v.result.ok, false); assert.equal(v.result.rows[0].held, 1); assert.match(v.text, /^Not passed\. Table 2 was stopped because an action could not be confirmed at the table\./)
})

test('an unexpected error in a test ends the test, not the program; a full disk keeps the report in memory', async () => {
  const p = parts({ plan: { quick: [{ tables: 1, ms: 300 }], long: [{ tables: 1, ms: 300 }] } })
  const broken = new PcTest({ ...p.pc.o, Session: class { start() { throw new TypeError('inner') } view() { return { session: { can: {} } } } } }); await broken.start('quick')
  assert.equal(broken.view().state, 'done'); assert.equal(broken.view().result, null); assert.match(broken.view().text, /try again\.$/); assert.match(p.log.join(), /inner/)
  fs.writeFileSync(path.join(p.data, 'reports'), 'a file in the way'); await p.pc.start('quick'); assert.match(p.pc.view().text, /could not be saved.*download/); assert.ok(JSON.parse((await p.pc.report()).data).ok)
})

// ---- the test of four hours, much shorter

const HOURS = (ms, more = {}) => ({ quick: [{ tables: 1, ms: 200 }], hours: [{ tables: 1, ms: 300 }, { tables: 10, ms, endurance: true, keeps: true, gameMs: ms / 3, saveMs: 400, stillMs: 8000, ...more }] }), KEPT = 'pc-test-not-finished.json'
// Six seconds are enough to try twelve things with real tables, but not on a computer that has far more to do than it can. There it may take longer, and one of them may be left out.
const CROWDED = os.loadavg()[0] > 2 * os.availableParallelism(), SHORT = CROWDED ? 24 : 6

test('the test of four hours: the plan, and a short one with real tables', async () => {
  assert.deepEqual(PLAN.hours.slice(0, 6), PLAN.quick); assert.equal(PLAN.hours.length, 7); const { tables, ms, endurance, keeps, gameMs, saveMs } = PLAN.hours[6]; assert.deepEqual([tables, ms, endurance, keeps, gameMs, saveMs], [10, 4 * 3600000, true, true, 600000, 60000]); assert.equal(ms / gameMs % 8, 0, 'every kind of game gets the same time')
  const p = parts({ plan: HOURS(SHORT * 1000) }), seen = [], file = path.join(p.data, 'reports', KEPT); let saved = null; p.pc.on('change', () => { seen.push(p.pc.view()); if (fs.existsSync(file)) saved = JSON.parse(fs.readFileSync(file, 'utf8')) })
  assert.equal(p.pc.view().unfinished, null); await p.pc.start('hours')
  const { state, text, result, unfinished } = p.pc.view(); assert.equal(state, 'done'); assert.equal(unfinished, null); assert.ok(saved.test.decisions === undefined && saved.test.played > 0, 'saved while it played'); assert.ok(seen.every((v) => v.state !== 'running' || v.unfinished === null))
  const { hours } = result, row = result.rows[1]; assert.ok(!hours.wrong.twice && !hours.wrong.old && !hours.wrong.table && !hours.wrong.rules, JSON.stringify(hours.wrong)); assert.ok(hours.decisions > 30 && hours.hands > 3 && hours.stoodStill === 0 && hours.unexpectedEnds === 0); assert.equal(hours.complete, true)
  assert.ok(hours.median > 0 && hours.median <= hours.p95 && hours.p95 <= hours.p99 && hours.p99 <= Math.round(hours.max) && (Math.round(hours.max) > 1500) === (hours.over > 0) && hours.average > 0); assert.deepEqual(hours.games.map((g) => g.name.split(',')[0]), ['Practice hands', 'Tournament', 'Cash game']); assert.ok(hours.tried.every((x) => (x.well === 3 || (CROWDED && x.well > 0)) && x.not === 0), JSON.stringify([hours.tried, hours.notes]))
  assert.deepEqual([row.decisions, row.over, row.late, row.p50, row.endurance, row.tables], [hours.decisions, hours.over, hours.late, hours.median, true, 1]); assert.equal(result.ok, hours.ok && result.rows[0].ok)
  for (let i = 1; i < seen.length; i++) assert.ok(seen[i].progress >= seen[i - 1].progress && seen[i].progress <= 1, 'progress only grows'); assert.ok(seen.some((v) => /^Step 3 of 3: playing 1 table at full speed \(Cash game, 6 players, 100 BB, with a rake\), \d+ seconds? left\.$/.test(v.text)))
  const files = fs.readdirSync(path.join(p.data, 'reports')); assert.deepEqual(files, [result.file], 'only the report is left'); assert.match(result.file, /-hours\.json$/); const { readable: lines } = JSON.parse((await p.pc.report()).data), all = lines.join('\n')
  for (const x of ['RESULT: ' + text, 'THE LONG PART: ' + SHORT + ' seconds of ' + SHORT + ' seconds with 1 table', 'Hands: ', 'Time of a decision, with all its tries: half within ' + hours.median + ' ms', '99 % within', 'Decisions that took longer than 1.5 seconds: ' + hours.over, 'Answers after 1.5 seconds: ' + hours.late + ', none of them was used.', 'Processor: 40 % on average', 'Memory of the app, without its window and the solver: 80 MB at the beginning, 80 MB at the end', 'so that its answers came in time: ' + hours.lighter + '.', 'Played with: Tournament, 8 players, 50 BB, blinds go up, prizes for the first three. It takes the most calculation for each decision. The long part plays other games too.', 'Actions carried out twice: 0. For an older hand or too late: 0. At a wrong table: 0. Not confirmed by the check of the rules: 0.', 'emergency stop, reset and go on ' + hours.tried[2].well + ' time', 'Interruptions: none.']) assert.ok(all.includes(x), x + '\n' + all)
  assert.ok(!/undefined|null|NaN|\[object/.test(all), all); assert.equal(p.history.counts.decisions, 0); await wait(300); assert.deepEqual(processes(p.exe), [])
})

test('the test of four hours goes on after it was cancelled, and after the program ended without warning; the user is asked', async () => {
  const p = parts({ plan: HOURS(6000, { gameMs: 3000 }) }), file = path.join(p.data, 'reports', KEPT), played = (pc, n) => until('some hands of the long part', () => pc.running && pc.session && /at full speed \(/.test(pc.view().text) && pc.session.view().session.totals.decisions > n, 20000)
  assert.throws(() => p.pc.start('hours', true), { code: 'no-test' }); await assert.rejects(p.pc.end(), { code: 'no-test' })
  const first = p.pc.start('hours'); await played(p.pc, 8); await until('some time was counted and saved', () => fs.existsSync(file) && JSON.parse(fs.readFileSync(file, 'utf8')).test.played > 0, 20000)      // not a number of actions: while the first table is still being checked, for the whole of its first hand, no time counts
  await assert.rejects(p.pc.end(), { code: 'test-running' }); const { session } = p.pc; await p.pc.cancel(); await first
  let v = p.pc.view(); assert.equal(session.playing, false); assert.deepEqual([v.state, v.text], ['cancelled', 'You cancelled the test. What was measured until then is kept.']); assert.deepEqual([v.unfinished.canGoOn, v.unfinished.minutes, v.unfinished.of], [true, 0, 0]); assert.match(v.unfinished.text, /^The test of 6 seconds is not finished\. Measured so far: \d seconds?\. You cancelled the test\. It can go on where it stopped\.$/)
  const one = JSON.parse(fs.readFileSync(file, 'utf8')).test; assert.ok(one.hands >= 0 && one.times.length > 3 && one.stopped); assert.throws(() => p.pc.start('hours'), { code: 'test-unfinished' }); assert.equal(p.pc.running, false)
  // other tests can be made meanwhile
  await p.pc.start('quick'); assert.equal(p.pc.view().state, 'done'); assert.ok(p.pc.view().unfinished)
  // the program was started again: it goes on, and then ends without warning: what is on the disk at that moment is all that is left
  const second = new PcTest({ ...p.pc.o }); assert.deepEqual(second.view().unfinished, v.unfinished); assert.equal(second.view().state, 'idle'); const two = second.start('hours', true); assert.equal(second.view().unfinished, null); assert.ok(second.view().progress > 0); await played(second, 8); await wait(900)
  const cut = fs.readFileSync(file); second.cancel('The program was closed. No report was saved.'); await two; await second.cancel(); assert.match(second.view().unfinished.text, / The program was closed\. It can/); fs.writeFileSync(file, cut)
  const third = new PcTest({ ...p.pc.o }); assert.match(third.view().unfinished.text, / The program or the PC ended without warning\. It can go on where it stopped\.$/); const before = JSON.parse(cut).test; await third.start('hours', true)
  const { result, text } = third.view(), h = result.hours; assert.equal(third.view().state, 'done'); assert.equal(h.unexpectedEnds, 1); assert.deepEqual(h.interruptions.map((x) => x.why), ['You cancelled the test.', 'The program or the PC ended without warning.']); assert.equal(result.ok, false); assert.match(text, /The long part was played for 6 seconds with 1 table and had problems: The program or the PC ended without warning 1 time\./)
  assert.ok(h.hands >= before.hands && h.decisions >= before.times.reduce((a, x) => a + x[1], 0) && before.hands >= one.hands); assert.equal(h.complete, true); assert.equal(result.startedAt, new Date(before.startedAt).toISOString()); assert.equal(fs.existsSync(file), false); assert.equal(result.rows.length, 2); await wait(300); assert.deepEqual(processes(p.exe), [])
})

test('an unfinished test of four hours can be ended, also by another version of the program, which cannot go on with it', async () => {
  const p = parts({ plan: HOURS(60000) }), first = p.pc.start('hours'); await until('the long part plays', () => /at full speed \(/.test(p.pc.view().text) && p.pc.session.view().session.totals.decisions > 5, 20000); await p.pc.cancel('The emergency stop ended the test. No report was saved.'); await first
  const other = new PcTest({ ...p.pc.o, app: { ...p.pc.o.app, build: 'fedcba9876543210' } }), { unfinished } = other.view(); assert.equal(unfinished.canGoOn, false); assert.match(unfinished.text, /The emergency stop ended the test\. It was begun with another version of the program, so it cannot go on\.$/); assert.throws(() => other.start('hours', true), { code: 'no-test' }); assert.throws(() => other.start('hours'), { code: 'test-unfinished' })
  await other.end(); const { state, text, result, unfinished: none } = other.view(); assert.deepEqual([state, none, result.ok, result.hours.complete], ['done', null, false, false]); assert.match(text, /Then the test was ended before its time\.$|had problems/); assert.deepEqual(fs.readdirSync(path.join(p.data, 'reports')), [result.file]); await assert.rejects(other.end(), { code: 'no-test' })
  fs.writeFileSync(path.join(p.data, 'reports', KEPT), '{"half'); assert.equal(new PcTest({ ...p.pc.o }).view().unfinished, null, 'a damaged file is not offered')
})

/** The file of a test of four hours that was interrupted, without the time that it takes to play one. */
const interrupted = async (p, { played = 210 * 60000, wanted = 240 * 60000, tables = 10 } = {}) => {
  const { Endurance } = require(path.join(SERVICE, 'endurance.js')), { version, build } = p.solver.status(), file = path.join(p.data, 'reports', KEPT)
  const rows = PLAN.quick.map((s) => ({ tables: s.tables, ok: true, status: 'passed', text: 'Every action was correct and in time.', code: null, seconds: 12, hands: 9, decisions: 90, confirmed: 90, late: 0, refused: 0, retries: 0, held: 0, decisionsPerSecond: 7.5, p50: 100, p95: 200, max: 300, cpu: 10, cpuMax: 20, memory: 30, memoryMax: 31, gpu: null, gpuMax: null, appMB: 80, appMBMax: 90, rulesCheck: null, events: {}, endurance: false }))
  const m = new Endurance({ startedAt: Date.now() - 5 * 3600000, tables, wanted, rows: [...rows, ...rows].slice(0, p.pc.o.plan.hours.length - 1), answer: { ok: true, ms: 100, text: 'The solver answers correctly.' }, made: { build: p.pc.o.app.build, solver: version, solverBuild: build } }); Object.assign(m, { life: 1, played, hands: 41000 }); m.stop('You cancelled the test.')
  fs.mkdirSync(path.dirname(file), { recursive: true }); await m.save(file); return file
}
const problem = (code) => Object.assign(new Error(code), { code })

test('an interrupted test of four hours whose file is there but cannot be opened: tried again, told, never written over, and offered as soon as that works', async (t) => {
  const p = parts({ exe: '/nowhere/mwcli', plan: HOURS(60000) }), file = await interrupted(p), bytes = fs.readFileSync(file), offered = new PcTest({ ...p.pc.o }).view().unfinished, real = fs.readFileSync; let held = 0, tries = 0, code = 'EBUSY'
  t.mock.method(fs, 'readFileSync', (f, ...o) => { if (f === file) { tries++; if (held > 0) { held--; throw problem(code) } } return real(f, ...o) })
  assert.match(offered.text, /3 hours 30 minutes\. You cancelled the test\. It can go on where it stopped\.$/); held = 3; assert.deepEqual(new PcTest({ ...p.pc.o }).view().unfinished, offered, 'held for a moment'); assert.deepEqual([tries, p.log], [4, []])
  held = Infinity; const pc = new PcTest({ ...p.pc.o }), { unfinished } = pc.view(), { text } = unfinished; assert.deepEqual(unfinished, { minutes: null, of: null, canGoOn: false, canEnd: false, text }); assert.match(text, SENTENCE); assert.match(text, /interrupted, but its file cannot be opened at the moment\. .*The file was not changed, and the program tries again/); assert.deepEqual(p.log, ['The file of the interrupted test could not be opened: EBUSY'])
  for (const goOn of [false, true]) assert.throws(() => pc.start('hours', goOn), { code: 'test-unfinished', message: text }); await assert.rejects(pc.end(), { code: 'test-unfinished', message: text })
  await pc.start('quick'); assert.deepEqual([pc.view().state, pc.view().unfinished], ['done', unfinished], 'the other tests can be made meanwhile'); assert.deepEqual(real(file), bytes, 'nobody has written over it')
  held = 0; await until('offered again', () => pc.view().unfinished.canGoOn, 10000); assert.deepEqual(pc.view().unfinished, offered); assert.throws(() => pc.start('hours'), { code: 'test-unfinished', message: /Go on with it, or end it first/ }); assert.equal(p.log.length, 1, 'told once')
  // whoever presses a button does not have to wait for the next look, and other errors are no missing file either
  for (code of ['EACCES', 'EIO']) { held = Infinity; const other = new PcTest({ ...p.pc.o }); assert.equal(other.view().unfinished.canEnd, false, code); held = 0; assert.throws(() => other.start('hours'), { message: /Go on with it, or end it first/ }) }
  held = Infinity; const last = new PcTest({ ...p.pc.o }); held = 0; await last.end(); assert.equal(last.view().unfinished, null); assert.equal(last.view().result.hours.minutes, 210); assert.equal(fs.existsSync(file), false)
})

test('the report of a test of four hours cannot be written: what was measured is kept until it is safely on the disk', async (t) => {
  const p = parts({ exe: '/nowhere/mwcli', plan: HOURS(60000) }), file = await interrupted(p), dir = path.dirname(file), bytes = fs.readFileSync(file), pc = new PcTest({ ...p.pc.o }), before = pc.view().unfinished, { writeFile: write, rename } = fs.promises, names = [], moved = []; let full = true, busy = 0
  t.mock.method(fs.promises, 'writeFile', async (f, data, o) => { if (!/pc-test-\d/.test(f)) return write(f, data, o); names.push([path.extname(f), o.flush]); if (busy-- > 0) throw problem('EPERM'); if (full) { await write(f, data.slice(0, 100)); throw problem('ENOSPC') } await write(f, data, o) }); t.mock.method(fs.promises, 'rename', (a, b) => { if (/pc-test-\d/.test(b) && moved.push(b) < 3) throw problem('EBUSY'); return rename(a, b) })
  for (const time of ['the first time', 'and again']) {
    await pc.end(); const { state, text, result, unfinished } = pc.view(); assert.equal(state, 'done', time); assert.match(text, / The report could not be saved on the disk, but you can download it now\. What was measured is kept, so you can try again\.$/); assert.equal(result.hours.minutes, 210); assert.deepEqual(unfinished, before, 'nothing has changed')
    assert.deepEqual(fs.readdirSync(dir), [KEPT], 'no half of a report'); assert.deepEqual(fs.readFileSync(file), bytes); assert.deepEqual(JSON.parse((await pc.report()).data).hours, result.hours); assert.deepEqual(new PcTest({ ...p.pc.o }).view().unfinished, before, 'also when the program is started again')
  }
  full = false; busy = 2; const work = pc.end(); assert.deepEqual(pc.view().unfinished, before, 'offered until it is done'); await assert.rejects(pc.end(), { code: 'test-running', message: /report .* is being written/ }); for (const x of ['quick', 'hours']) assert.throws(() => pc.start(x), { code: 'test-running' }); await work
  const { text, result, unfinished } = pc.view(); assert.equal(unfinished, null); assert.ok(!/could not/.test(text), text); assert.deepEqual(fs.readdirSync(dir), [result.file]); assert.equal(JSON.parse(fs.readFileSync(path.join(dir, result.file), 'utf8')).hours.minutes, 210); await assert.rejects(pc.end(), { code: 'no-test' })
  assert.deepEqual(names, Array(5).fill(['.new', true]), 'it gets its name when all of it is on the disk, and what is held for a moment is tried again'); assert.equal(moved.length, 3); assert.equal(new PcTest({ ...p.pc.o }).view().unfinished, null)
})

test('a test of four hours whose report was written is over, also when its file could not be deleted any more', async (t) => {
  const { unlink } = fs.promises; let held = 0, file = null; t.mock.method(fs.promises, 'unlink', (f) => f === file && held-- > 0 ? Promise.reject(problem('EBUSY')) : unlink(f))
  const ended = async (tries) => { const p = parts({ exe: '/nowhere/mwcli', plan: HOURS(60000) }); file = await interrupted(p); held = tries; const pc = new PcTest({ ...p.pc.o }); await pc.end(); assert.equal(pc.view().unfinished, null); return { p, report: path.join(path.dirname(file), pc.view().result.file) } }
  const short = await ended(3); assert.deepEqual([fs.readdirSync(path.dirname(file)), short.p.log], [[path.basename(short.report)], []], 'held for a moment')
  const { p, report } = await ended(Infinity), bytes = fs.readFileSync(report); assert.ok(fs.existsSync(file)); assert.deepEqual(p.log, ['The file of the finished test could not be deleted: EBUSY'])
  held = 0; assert.equal(new PcTest({ ...p.pc.o }).view().unfinished, null); await until('deleted at the next start', () => !fs.existsSync(file)); assert.deepEqual(fs.readFileSync(report), bytes)
})

test('a full disk while the test of four hours is cancelled, and when it is finished: nothing that was measured is lost', async (t) => {
  const p = parts({ plan: HOURS(60000) }), wanted = 60000, file = await interrupted(p, { played: 40000, wanted, tables: 1 }), saved = () => JSON.parse(fs.readFileSync(file, 'utf8')).test, { open, writeFile } = fs.promises, room = (f) => { if (full && /pc-test-.*\.new$/.test(f)) throw problem('ENOSPC') }; let full = false, pc = new PcTest({ ...p.pc.o })
  t.mock.method(fs.promises, 'open', async (f, ...o) => { room(f); return open(f, ...o) }); t.mock.method(fs.promises, 'writeFile', async (f, ...o) => { room(f); return writeFile(f, ...o) })
  const run = pc.start('hours', true); await until('it plays', () => pc.session && /at full speed \(/.test(pc.view().text) && pc.session.view().session.totals.decisions > 4, 20000); full = true; await pc.cancel('The emergency stop ended the test. No report was saved.'); await run
  assert.match(pc.view().unfinished.text, /The emergency stop ended the test\. It can go on where it stopped\. The newest numbers are not on the disk yet\. Check that the disk is not full and that no protection program blocks EightMax Workbench before you close the program\.$/); assert.notEqual(saved().stopped?.why, 'The emergency stop ended the test.')
  full = false; await pc.cancel('The program was closed. No report was saved.'); assert.equal(saved().stopped.why, 'The emergency stop ended the test.', 'saved when the program is closed'); assert.ok(!/not on the disk/.test(pc.view().unfinished.text)); assert.equal(pc.view().state, 'cancelled')
  // played to its end, and there is no room for anything: the program must not take that for an end without warning
  const last = saved(); last.played = wanted - 300; fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, 'utf8')), test: last })); pc = new PcTest({ ...p.pc.o }); full = true; await pc.start('hours', true)
  let v = pc.view(); assert.equal(v.state, 'done'); assert.equal(v.result.hours.complete, true); assert.match(v.text, /What was measured is kept, so you can try again\.$/); assert.equal(v.unfinished.canGoOn, false); assert.match(v.unfinished.text, /^The test of 60 seconds is finished, but its report is not on the disk yet\. .* then press "End it and save the report"\. Do this before you close the program, because the newest numbers are not on the disk either\.$/); assert.ok(saved().played < wanted)
  full = false; await pc.cancel('The program was closed. No report was saved.'); assert.ok(saved().played >= wanted && saved().stopped); pc = new PcTest({ ...p.pc.o }); v = pc.view(); assert.equal(v.unfinished.canGoOn, false); assert.match(v.unfinished.text, /is finished, but its report is not on the disk yet\. .* then press "End it and save the report"\.$/)
  await pc.end(); const { result, unfinished } = pc.view(); assert.equal(unfinished, null); assert.deepEqual([result.hours.complete, result.hours.unexpectedEnds, result.hours.interruptions.map((x) => x.why)], [true, 0, ['You cancelled the test.', 'The emergency stop ended the test.']]); assert.deepEqual(fs.readdirSync(path.dirname(file)), [result.file]); await until('no solver is left', () => !processes(p.exe).length)
})

test('a file of an interrupted test that cannot be used is not offered, but a new test does not write over it', async (t) => {
  const old = '{"format":"eightmax-pc-test","version":2,"test":{', p = parts({ plan: HOURS(60000) }), file = path.join(p.data, 'reports', KEPT), earlier = file.replace('.json', '.earlier.json'); fs.mkdirSync(path.dirname(file)); fs.writeFileSync(file, old)
  const pc = new PcTest({ ...p.pc.o }); assert.equal(pc.view().unfinished, null); assert.deepEqual(p.log, ['The file of the interrupted test could not be used. When a new one begins, it is kept as pc-test-not-finished.earlier.json.'])
  const run = pc.start('hours'); await until('the new one has saved something', () => fs.existsSync(earlier) && fs.existsSync(file), 20000); await pc.cancel(); await run; assert.equal(fs.readFileSync(earlier, 'utf8'), old); assert.equal(new PcTest({ ...p.pc.o }).view().unfinished.canGoOn, true); await until('no solver is left', () => !processes(p.exe).length)
  // the numbers of the new one could never be saved, only its report: what stands there is still the old file, and it stays
  const q = parts({ plan: HOURS(1500) }), there = path.join(q.data, 'reports', KEPT), { open } = fs.promises; fs.mkdirSync(path.dirname(there)); fs.writeFileSync(there, old); t.mock.method(fs.promises, 'open', async (f, ...o) => { if (f === there + '.new') throw problem('ENOSPC'); return open(f, ...o) })
  await q.pc.start('hours'); const { state, result, unfinished } = q.pc.view(); assert.deepEqual([state, unfinished], ['done', null]); assert.deepEqual(fs.readdirSync(path.dirname(there)).sort(), [KEPT, result.file].sort()); assert.equal(fs.readFileSync(there, 'utf8'), old); await until('no solver is left', () => !processes(q.exe).length)
})

test('the test of four hours without a solver: gone for a moment, gone for good, and back after a repair', async () => {
  const p = parts({ plan: HOURS(4000, { gameMs: 4000, stillMs: 700 }) }), away = p.exe + '.away', later = () => until('actions', () => p.pc.session && /at full speed \(/.test(p.pc.view().text) && p.pc.session.view().session.totals.decisions > 4, 20000)
  const first = p.pc.start('hours'); await later(); fs.renameSync(p.exe, away); await until('the tables are paused', () => p.pc.session.state === 'paused', 8000); await wait(300); fs.renameSync(away, p.exe); await until('they play again', () => p.pc.session?.state === 'running', 15000); assert.equal(p.pc.running, true)
  fs.renameSync(p.exe, away); await first; const { state, text, unfinished } = p.pc.view(); assert.equal(state, 'cancelled'); assert.match(text, /^The solver program could not be used any more\. Look at the checks of the program and repair the files\. What was measured until then is kept\.$/); assert.equal(unfinished.canGoOn, true)
  await p.pc.start('hours', true); assert.equal(p.pc.view().state, 'cancelled', 'still no solver'); assert.match(p.pc.view().text, /repair the files\. What was measured until then is kept\.$/); fs.renameSync(away, p.exe); await p.pc.start('hours', true)
  const { result } = p.pc.view(); assert.equal(p.pc.view().state, 'done'); assert.ok(result.hours.solverGone >= 2); assert.deepEqual(result.hours.interruptions.map((x) => x.why), ['The solver program could not be used any more. Look at the checks of the program and repair the files.'], 'the second try was no new interruption'); assert.equal(result.hours.complete, true); assert.match(result.hours.trouble.join(' '), /solver could not be used/)
})

test('an error in the program ends the test of four hours, and what was measured is kept', async () => {
  const p = parts({ plan: HOURS(60000) }); let n = 0; const broken = new PcTest({ ...p.pc.o, Session: class extends Session { constructor(o) { super(o); this.long = !(o.history instanceof History) } view() { if (this.long && ++n === 30) throw new TypeError('inner'); return super.view() } } })
  await broken.start('hours'); assert.deepEqual([broken.view().state, broken.view().text], ['cancelled', 'An error in the program ended the test. What was measured until then is kept.']); assert.equal(broken.view().unfinished.canGoOn, true); assert.match(p.log.join(), /inner/); await wait(300); assert.deepEqual(processes(p.exe), [])
})

test('diagnostics and PC test at the same moment ask the solver once', async () => {
  const p = parts({ plan: { quick: [{ tables: 1, ms: 200 }], long: [] } }); let asked = 0; const { selfTest } = p.solver; p.solver.selfTest = function () { asked++; return selfTest.call(this) }
  const both = [p.diagnostics.run(), p.pc.start('quick'), p.diagnostics.run()]; await Promise.all(both); assert.equal(asked, 1); assert.equal(p.row('solver-answer').status, 'ok'); assert.equal(p.pc.view().result.ok, true)
})
