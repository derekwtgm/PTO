'use strict'
// The parts of the long run (stability.js): its files survive every kind of interruption, its plan contains what it must, its watcher notices
// what stands still, and its result never says "passed" about something that went wrong or was not tried. Nothing is started here; a short real run
// is in stability-run.test.js.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawn, spawnSync } = require('node:child_process')
const { Journal, put, get, hold, copy } = require('./stability-files.js'), { GAMES, STEPS, makePlan, allows } = require('./stability-plan.js'), { Watch } = require('./stability-watch.js'), { progressOf, notesOf, memoryOf, resultOf, told } = require('./stability-result.js'), { steps, NotTested, buildLiar } = require('./stability-steps.js'), { windowsName, inWine, claim, proc, hostFor, suitable, LinuxHost, WineHost, WindowsHost, EXE } = require('./stability-host.js')
const { Run, prepare } = require('./stability.js'), { Times, CLASSES } = require('./audit.js'), config = require('../../app/service/config.js'), REPORT = path.join(__dirname, '../../docs/report/of-stability.js')

const folder = fs.mkdtempSync(path.join(process.env.EMW_TEST_DIR || os.tmpdir(), 'long run & test ')), place = (name) => path.join(folder, name)
test.after(() => fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 }))
const plain = (x) => JSON.parse(JSON.stringify(x))

// ---- the program folder

/** A small program folder: with the app in its folder "app", as in the finished program, or directly in it. without: this file is missing. */
function tree(name, { inside = 'app', exe = false, without = '' } = {}) {
  const at = place(name), info = { name: 'EightMax Workbench', version: '1.2.3', milestone: 'x', build: 'b', solver: { file: 'solver/mwcli', version: '5.41', build: 's' } }
  for (const [rel, text] of [['service/main.js', ''], ['service/config.js', 'module.exports = require(' + JSON.stringify(require.resolve('../../app/service/config.js')) + ')'], ['build.json', JSON.stringify(info)], ['solver/mwcli', 'x']]) if (rel !== without) { const f = path.join(at, inside, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text) }
  if (exe) fs.writeFileSync(path.join(at, EXE), ''); return at
}
const PLAY = { minutes: 1, tables: 1, steps: [] }, everything = (at) => fs.readdirSync(at, { recursive: true }).sort()

test('every form of the program folder is accepted from the beginning to the end', { skip: process.platform !== 'linux' && 'two of these folders are for Linux' }, () => {
  // what tools/tree.js makes, the folder "app" in it, and the Windows program
  for (const [name, form, kind] of [['tree', {}, LinuxHost], ['app itself', { inside: '.' }, LinuxHost], ['Windows program', { exe: true }, WineHost]]) {
    const from = tree(name, form), work = place(name + ' run'); assert.equal(prepare(from, work, PLAY).program.version, '1.2.3'); assert.deepEqual(everything(path.join(work, 'program')), everything(from))
    const host = hostFor({ program: path.join(work, 'program'), work }); assert.equal(host.constructor, kind, name); assert.equal(host.app, path.join(work, 'program', form.inside || 'app')); assert.ok(fs.existsSync(host.solver))
  }
})

test('a wrong folder is refused in plain words before anything is copied or cleared away', () => {
  const good = tree('good'), none = place('nothing here'), says = (folder, rel) => (e) => e.message.startsWith('This is no program folder: ' + folder + '. There is no ' + path.normalize(rel) + ' in it.')
  for (const [from, rel] of [[tree('a', { without: 'service/main.js' }), 'app/service/main.js'], [tree('b', { without: 'build.json' }), 'app/build.json'], [tree('c', { inside: '.', without: 'build.json' }), 'build.json'], [none, 'service/main.js']]) {
    const work = place('run of ' + path.basename(from)), half = path.join(work, 'program', 'half'); assert.throws(() => prepare(from, work, PLAY), says(from, rel)); assert.ok(!fs.existsSync(work)); assert.throws(() => hostFor({ program: from, work }), says(from, rel))
    // what an earlier start has begun to copy stays, too, until there is something better
    fs.mkdirSync(path.dirname(half), { recursive: true }); fs.writeFileSync(half, ''); assert.throws(() => prepare(from, work, PLAY), says(from, rel)); assert.ok(fs.existsSync(half))
  }
  assert.throws(() => suitable(good, 'win32'), (e) => e.message === 'On Windows the folder with "' + EXE + '" is needed. There is none in ' + good)
  // The run copies the program into its work folder and empties the place first. One folder inside the other would mean a copy without an end, or no program any more.
  const outer = place('outer'), inner = tree('outer/program'), before = everything(outer); for (const [program, work] of [[inner, outer], [inner, path.join(inner, 'run')], [good, path.join(good, 'app', 'run')]]) assert.throws(() => prepare(program, work, PLAY), /neither of them can lie in the other one/)
  assert.deepEqual(everything(outer), before); assert.ok(!fs.existsSync(path.join(good, 'app', 'run')))
  const r = spawnSync(process.execPath, [path.join(__dirname, 'stability.js'), none, place('never')], { encoding: 'utf8' }); assert.equal(r.status, 2, r.stderr); assert.match(r.stderr, /^This is no program folder: .*nothing here\. /); assert.ok(!fs.existsSync(place('never')))
})

test('without the script that looks for processes in Windows the run does not begin, and says how to get it', () => {
  // as in the source package, which holds this script as text (tools/release.js)
  const its = (rel) => place('source/tests/' + rel), script = its('system/processes.ps1'), program = tree('Windows program 2', { exe: true }), work = place('source run'); for (const rel of ['system/stability-host.js', 'system/stability-files.js', 'system/service.js', 'windows/native.js']) { fs.mkdirSync(path.dirname(its(rel)), { recursive: true }); fs.copyFileSync(path.join(__dirname, '..', rel), its(rel)) }
  const host = require(its('system/stability-host.js')), native = require(its('windows/native.js')), own = process.platform === 'win32', commands = [[true, 'ren "' + script + '.txt" processes.ps1'], [false, 'mv "' + script + '.txt" "' + script + '"']]; for (const ask of [() => host.suitable(program, 'win32'), () => new host.WindowsHost({ program, work })]) {
    assert.throws(ask, (e) => e.message.startsWith('The PowerShell script ' + script + ' is needed here, and it is not there. It is a part of the source')); fs.writeFileSync(script + '.txt', 'x')
    assert.throws(ask, (e) => e.message.startsWith('The PowerShell script ' + script + ' is needed here') && e.message.endsWith('\n  ' + commands[own ? 0 : 1][1]))
    for (const [windows, command] of commands) assert.throws(() => native.script(script, windows), (e) => e.message.endsWith('\n  ' + command)); fs.renameSync(script + '.txt', script); ask(); fs.rmSync(script)
  }
  host.suitable(program, 'linux')      // the Windows program in Wine: there Linux itself is asked
})

// ---- files

test('the journal: cut off at any byte, it keeps every line that was finished, and goes on behind it', () => {
  const file = place('journal'), a = new Journal(file); for (let i = 0; i < 4; i++) a.add('step', { i, text: 'Zeile\n"' + i + '" é' }); a.close()
  const whole = fs.readFileSync(file), lines = plain(a.lines), ends = []; assert.equal(lines.length, 4); for (let i = 0; i < whole.length; i++) if (whole[i] === 10) ends.push(i)
  for (let cut = 0; cut <= whole.length; cut++) {
    fs.writeFileSync(file, whole.subarray(0, cut)); const b = new Journal(file), full = ends.filter((e) => e <= cut).length; assert.deepEqual(b.lines, lines.slice(0, full), 'cut at ' + cut); assert.equal(b.broken, cut && !ends.includes(cut) && whole[cut - 1] !== 10 ? 1 : 0)
    b.add('later', { cut }); b.close(); const c = new Journal(file); assert.equal(c.lines.length, full + 1); assert.deepEqual(c.lines.at(-1).cut, cut); assert.equal(c.broken, b.broken); c.close()
  }
})

test('a file that is replaced is always whole: the old contents or the new ones', () => {
  const file = place('state.json'); assert.equal(get(file), null); put(file, { n: 1 }); fs.writeFileSync(file + '.new', '{"n":'); assert.deepEqual(get(file), { n: 1 }); put(file, { n: 2 }); assert.deepEqual(get(file), { n: 2 }); assert.ok(!fs.existsSync(file + '.new'))
  fs.writeFileSync(file, '{"n":3'); assert.equal(get(file), null); put(file, 'text\n'); assert.equal(fs.readFileSync(file, 'utf8'), 'text\n')
  // cut off before the new file takes the place of the old one; and a virus scanner that holds the file for a moment
  const { renameSync } = fs; let tries = 0; const failing = (code, times) => { tries = 0; fs.renameSync = (...a) => { if (tries++ < times) throw Object.assign(new Error(code), { code }); return renameSync(...a) } }
  try {
    put(file, { n: 4 }); failing('ENOSPC', 1); assert.throws(() => put(file, { n: 5 }), { code: 'ENOSPC' }); assert.equal(tries, 1); assert.deepEqual(get(file), { n: 4 })
    failing('EBUSY', 3); put(file, { n: 6 }); assert.equal(tries, 4); assert.deepEqual(get(file), { n: 6 })
  } finally { fs.renameSync = renameSync }
})

test('a history file stays there after the app has removed it, and with everything that was added later', () => {
  const file = place('a.jsonl'), to = place('kept'); fs.mkdirSync(to); fs.writeFileSync(file, '1\n'); const second = hold(file, to); assert.equal(hold(file, to), second); fs.appendFileSync(file, '2\n'); assert.equal(fs.readFileSync(second, 'utf8'), '1\n2\n'); fs.rmSync(file); assert.equal(fs.readFileSync(second, 'utf8'), '1\n2\n'); assert.equal(hold(file, to), null)
  // where the disk knows no second names, there is a copy instead, which follows
  const other = place('b.jsonl'), copy = path.join(to, 'b.jsonl'); fs.writeFileSync(other, '1\n'); fs.writeFileSync(copy, '1\n'); fs.appendFileSync(other, '2\n'); hold(other, to); assert.equal(fs.readFileSync(copy, 'utf8'), '1\n2\n')
})

test('the program folder is copied with everything in it, whatever the folders are called', () => {
  const from = place('from'), file = (...x) => { const f = path.join(from, ...x); fs.mkdirSync(path.dirname(f), { recursive: true }); return f }, names = ['app/service/main.js', 'Zo\u00eb & \u4f60\u597d/a b.txt', 'app/solver/mwcli', 'empty/']
  for (const x of names) if (x.endsWith('/')) fs.mkdirSync(file(x), { recursive: true }); else fs.writeFileSync(file(x), x); if (process.platform !== 'win32') { fs.chmodSync(file('app/solver/mwcli'), 0o755); fs.symlinkSync('app/service', file('link')); names.push('link') }
  const to = place('to/\u00e9'); copy(from, to); assert.deepEqual(fs.readdirSync(to, { recursive: true }).sort(), fs.readdirSync(from, { recursive: true }).sort()); for (const x of names.slice(0, 3)) assert.equal(fs.readFileSync(path.join(to, x), 'utf8'), x)
  if (process.platform !== 'win32') { assert.equal(fs.statSync(path.join(to, 'app/solver/mwcli')).mode & 0o777, 0o755); assert.equal(fs.readlinkSync(path.join(to, 'link')), 'app/service') }
})

test('a run belongs to one process at a time; one that was ended by force a moment ago is no hindrance', async (t) => {
  const lock = place('running.json'), other = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' }), gone = new Promise((r) => other.on('exit', r)); t.after(() => other.kill('SIGKILL')); assert.equal(await claim(lock), null); const mine = get(lock); assert.equal(mine.pid, process.pid); assert.equal(await claim(lock), null, 'this process itself')
  const its = { ...mine, pid: other.pid, born: proc.born(other.pid) }; put(lock, its); assert.deepEqual(await claim(lock, 200), its); assert.deepEqual(get(lock), its)
  setTimeout(() => other.kill('SIGKILL'), 300); assert.equal(await claim(lock), null); assert.deepEqual(get(lock), mine); await gone; put(lock, { ...its, booted: mine.booted - 3600, pid: process.ppid }); assert.equal(await claim(lock, 200), null, 'before a restart of the computer')
  if (process.platform !== 'linux') return
  put(lock, { ...mine, pid: process.ppid, born: 1 }); assert.equal(await claim(lock, 200), null, 'the number belongs to something else now')
  // one that has ended, but its parent never looks: its number and its beginning are still there
  const parent = spawn('sh', ['-c', 'sleep 0.3 & echo $!; exec sleep 30'], { stdio: ['ignore', 'pipe', 'ignore'] }); t.after(() => parent.kill('SIGKILL')); const pid = Number(await new Promise((r) => parent.stdout.once('data', (x) => r(String(x))))), born = proc.born(pid); assert.ok(born > 0); put(lock, { ...mine, pid, born })
  assert.equal(await claim(lock, 5000), null); assert.match(fs.readFileSync('/proc/' + pid + '/stat', 'utf8'), /\) Z /)
})

// ---- plan

/** An app that knows all settings of solver 5.41, for a plan with them. It accepts a stage only with that solver. */
const newer = { defaults: { ...config.defaults, solver: '5.41', adapt: 'normal', adaptZ: 1.5, adaptLeast: 12, players: null, stage: null }, validateConfig: (c) => { if (c.stage && c.solver && c.solver !== '5.41') throw new Error('Only solver 5.41 can play at a stage'); return { ...newer.defaults, ...c } } }

test('the plan for four hours: every kind of game and step, and hours without a restart in the middle', () => {
  const p = makePlan({ app: config }), all = p.sessions.flatMap((s) => s.steps.map((x) => x.kind)); assert.equal(p.sessions.length, 16); assert.equal(p.sessions.reduce((n, s) => n + s.ms, 0), 240 * 60000); assert.equal(p.tables, 10)
  const has = (f) => p.sessions.filter((s) => f(s.config)).length; for (const mode of ['practice', 'tournament', 'cash']) assert.ok(has((c) => c.mode === mode) >= 5, mode); for (const n of [2, 3, 4, 5, 6, 7, 8]) assert.ok(has((c) => c.seats === n), n + ' players')
  for (const blinds of ['fixed', 'rising', 'turbo', 'own']) assert.ok(has((c) => c.mode === 'tournament' && c.blinds === blinds), blinds); for (const ante of ['each', 'big', 'none']) assert.ok(has((c) => c.ante === ante), ante); const depths = p.sessions.flatMap((s) => s.config.stacks || [s.config.stackBB]); assert.ok(Math.min(...depths) < 3 && Math.max(...depths) >= 300)
  assert.ok(has((c) => c.straddle) && has((c) => c.rake > 0) && has((c) => c.refill === 'always') && has((c) => c.speed === 'fast'))
  for (const kind of Object.keys(STEPS)) assert.ok(all.filter((x) => x === kind).length >= (['kill-service', 'restart'].includes(kind) ? 2 : 6), kind)
  const quiet = p.sessions.filter((s) => !s.steps.some((x) => ['kill-service', 'restart'].includes(x.kind))); assert.ok(quiet.length >= 12); assert.deepEqual(quiet.map((s) => s.n), quiet.map((_, i) => quiet[0].n + i), 'one after the other')
  for (const s of p.sessions) { assert.equal(new Set(s.steps.map((x) => x.kind)).size, s.steps.length, 'nothing twice in session ' + s.n); for (const [i, x] of s.steps.entries()) assert.ok(x.at > (i ? s.steps[i - 1].at : 0) && x.at < s.ms); assert.deepEqual(s.config, config.validateConfig(s.config)) }
  assert.deepEqual(makePlan({ app: config }), p, 'the same plan every time')
})

test('shorter plans: all kinds of steps, and the kinds of games mixed from the beginning', () => {
  for (const minutes of [1, 2, 3, 5, 13, 30, 60, 120, 195]) {
    const p = makePlan({ minutes, app: config }), all = new Set(p.sessions.flatMap((s) => s.steps.map((x) => x.kind))); assert.deepEqual(Object.keys(STEPS).filter((k) => !all.has(k)), [], minutes + ' minutes'); assert.ok(Math.abs(p.sessions.reduce((n, s) => n + s.ms, 0) - minutes * 60000) < 1000)
    if (minutes >= 3) assert.equal(new Set(p.sessions.slice(0, 3).map((s) => s.config.mode)).size, 3); if (p.sessions.length > 1) for (const s of p.sessions.filter((x) => x.steps.length < 13)) assert.equal(new Set(s.steps.map((x) => x.kind)).size, s.steps.length)
  }
  const p = makePlan({ minutes: 4, tables: 3, steps: ['pause', 'kill-service'], settings: { speed: 'fast' }, solver: '5.39', app: config }); assert.deepEqual([...new Set(p.sessions.flatMap((s) => s.steps.map((x) => x.kind)))].sort(), ['kill-service', 'pause']); assert.ok(p.sessions.every((s) => s.config.tables === 3 && s.config.speed === 'fast' && s.config.solver === '5.39')); assert.deepEqual(makePlan({ minutes: 4, steps: [], app: config }).sessions.flatMap((s) => s.steps), [])
})

test('settings that the app knows are used, and what it does not know is told', () => {
  const p = makePlan({ app: newer }), has = (f) => p.sessions.some((s) => f(s.config)); assert.deepEqual(p.leftOut, []); for (const adapt of ['off', 'careful', 'normal', 'quick', 'own']) assert.ok(has((c) => c.adapt === adapt), adapt); assert.ok(p.sessions.filter((s) => s.config.stage).length >= 2)
  const who = new Set(p.sessions.flatMap((s) => s.config.players || [])); for (const x of ['solver', '5.40', '5.39', 'calls', 'tight', 'wild', 'learned', 'random', 'shoves', 'folds', 'raises', 'big']) assert.ok(who.has(x), x); for (const s of p.sessions) if (s.config.players) assert.equal(s.config.players.length, s.config.seats)
  const old = makePlan({ app: newer, solver: '5.40' }); assert.deepEqual(old.leftOut, ['stage']); assert.ok(old.sessions.every((s) => !s.config.stage && s.config.solver === '5.40')); assert.ok(old.sessions.some((s) => s.config.players))
  const known = Object.hasOwn(config.defaults, 'adapt'); assert.equal(makePlan({ app: config }).leftOut.length > 0, !known); assert.throws(() => makePlan({ app: { ...newer, validateConfig: () => { throw new Error('no') } } }), /does not accept/)
})

test('every step of the plan can be done, and allows only what belongs to it', () => {
  assert.deepEqual(Object.keys(steps).sort(), Object.keys(STEPS).sort()); assert.ok(GAMES.length >= 16)
  assert.ok(allows('lie', 'refused:bad-reply') && allows('no-solver', 'paused:solver-missing') && allows('dashboard', 'paused:dashboard-closed') && allows('freeze-solver', 'late:late') && allows('hold', 'paused:all-held')); assert.ok(!allows('pause', 'refused:crash') && !allows('burst', 'late:late') && !allows('dashboard', 'paused:user') && !allows('freeze-solver', 'late:latest') && !allows('nothing', 'late:late'))
  // solver 5.41 also reads what a finished hand says about the players; that can fail for the same reasons
  assert.ok(['kill-solver', 'lie', 'no-solver', 'no-strategy'].every((k) => allows(k, 'unread:crash')) && allows('freeze-solver', 'unread:late') && !allows('hold', 'unread:late') && !allows('freeze-solver', 'unread:crash'))
})

// ---- steps

/** An app in Windows: a program in use stays where it is, and a moment without one while tables play is noticed. o: what goes wrong. */
function windows(o = {}) {
  let looks = 0; const x = { state: 'running', busy: true, log: [], ...o }, still = (what) => { x.log.push(what); assert.ok(x.state !== 'running' && !x.busy, what + ' while a solver process works') }, view = () => ({ session: { state: x.state, reason: x.state === 'paused' ? { code: x.reason || 'user' } : null, can: { resume: x.state === 'paused' }, totals: { decisions: 9, late: 0, refused: o.unnoticed ? 0 : ++looks } }, solver: { busy: x.busy, status: 'ready' }, tables: [] })
  const post = async (url) => { const what = url.split('/').at(-1); if (what === 'pause') { if (x.state !== 'running') throw new Error('409'); x.state = 'paused'; setTimeout(() => { x.busy = false }, 80) } if (what === 'resume') { x.state = 'running'; x.busy = true } x.log.push(what) }
  const host = { solver: '/x/mwcli.exe', aside: place('aside'), request: async (_, url) => post(url), repair: () => { x.log.push('repair'); if (x.file) fs.writeFileSync(x.file, 'x') }, replaceSolver: () => { still('exchange'); return !o.stuck }, restoreSolver: () => still('back'),
    take: (file) => { if (x.busy) return false; x.log.push('take'); if (o.stuck) return false; fs.rmSync(file); setTimeout(() => { x.state = 'paused'; x.reason = 'solver-missing' }, 100); return true } }
  const until = async (fits) => { for (let i = 0; i < 200; i++) { if (fits(view())) return view(); await new Promise((r) => setTimeout(r, 10)) } throw new Error('not within 2 s') }
  return { x, r: { slower: 0.1, host, post, until, state: async () => view(), standIn: () => 'liar' } }
}

test('the program that gives wrong answers takes the place of the solver while nothing plays, and the real one comes back in the same way', async () => {
  const order = ['pause', 'exchange', 'resume', 'pause', 'back', 'repair'], a = windows(); assert.ok((await steps.lie(a.r, { ms: 1000 })).refused > 0); assert.deepEqual(a.x.log, order)
  const b = windows({ unnoticed: true }); await assert.rejects(steps.lie(b.r, { ms: 1000 }), /none of the wrong answers was noticed/); assert.deepEqual(b.x.log, order, 'also when something is wrong')
  const c = windows({ stuck: true }); await assert.rejects(steps.lie(c.r, { ms: 1000 }), NotTested); assert.deepEqual(c.x.log, ['pause', 'exchange', 'resume'], 'play goes on')
})

test('a file that a solver process uses is taken away while nothing plays; one that never comes free is "not tested", and play goes on', async () => {
  const file = place('mwcli.exe'); fs.writeFileSync(file, 'x'); fs.mkdirSync(place('aside'), { recursive: true }); const a = windows({ file }); a.r.host.solver = file; assert.equal((await steps['no-solver'](a.r)).file, 'mwcli.exe'); assert.deepEqual(a.x.log, ['pause', 'take', 'resume', 'repair', 'resume'])
  const b = windows({ stuck: true }); await assert.rejects(steps['no-solver'](b.r), NotTested); assert.deepEqual(b.x.log, ['pause', 'take', 'resume']); assert.equal(b.x.state, 'running')
})

test('emergency stop: a solver process that goes on is a fault, and where processes cannot be seen that is told', async () => {
  const run = async (solvers, more = {}) => { const log = [], s = { config: {} }, r = { slower: 0.1, state: async () => ({ session: { state: 'emergency', totals: { decisions: 9 } }, ...more }), post: async (url) => { log.push(url.split('/').at(-1)) }, kept: async () => log.push('kept'), begin: async () => log.push('begin'), host: { processes: async () => ({ solvers: solvers.length > 1 ? solvers.shift() : solvers[0] }), request: async () => ({ status: 409 }) } }; return { told: await steps.emergency(r, s), log } }
  const good = await run([{ count: 2 }, { count: 1 }, { count: 0 }]); assert.deepEqual(good.log, ['emergency', 'reset', 'kept', 'begin']); assert.deepEqual(Object.keys(good.told), ['ms'])
  await assert.rejects(run([{ count: 1 }]), /went on after the emergency stop/); await assert.rejects(run([{ count: 0 }], { session: { state: 'running', totals: { decisions: 9 } } }), /the state is running/); assert.match((await run([null])).told.solverProcesses, /could not be seen/)
})

// ---- watcher

/** A game of three tables on a clock of its own. play(ms): so long everything is fine; state(change): the states come, but with this change. */
function watched(o = {}) {
  let t = 1000; const w = new Watch({ tables: 3, now: () => t, ...o }), found = []
  const v = { session: { id: 'a', state: 'running', text: 'x', reason: null, totals: { decisions: 0, confirmed: 0 } }, tables: [1, 2, 3].map((id) => ({ id, status: 'thinking', held: null, hand: 1, revision: 0, board: [], seats: [{ stack: 5, bet: 0, cards: [1, 2] }, { stack: 5, bet: 0, cards: null }], stats: { decisions: 0, late: 0, refused: 0 } })) }
  const act = (g) => { g.revision++; g.stats.decisions++; v.session.totals.decisions++; v.session.totals.confirmed++; if (g.revision > 9) { g.revision = 0; g.hand++ } }
  const pass = (ms, each) => { for (const end = t + ms; t < end;) { t += 250; each(); found.push(...w.look()) } }
  w.stream(true); w.expect(true); w.see(plain(v))
  return { w, v, act, found, jump: (ms) => { t += ms; found.push(...w.look()) }, play: (ms, tables = v.tables) => pass(ms, () => { tables.forEach(act); w.see(plain(v)) }), state: (ms, change = () => {}) => pass(ms, () => { change(); w.see(plain(v)) }), silence: (ms) => pass(ms, () => {}) }
}
const kinds = (x) => x.found.map((f) => f.kind)

test('while everything plays nothing is wrong, and all of the time counts', () => {
  const x = watched(); x.play(60000); assert.deepEqual(x.found, []); assert.equal(x.w.played, 60000); assert.deepEqual(x.w.longest, { play: 250, table: 250, state: 250 })
})

test('what stands still is noticed once: all tables, one table, the solver, the app', () => {
  let x = watched(); x.play(5000); for (const g of x.v.tables) g.status = 'result'; x.state(2750); assert.deepEqual(kinds(x), []); x.state(20000); assert.deepEqual(kinds(x).slice(0, 1), ['freeze']); assert.deepEqual(kinds(x).filter((k) => k === 'freeze'), ['freeze']); assert.equal(x.w.played, 8000)
  x = watched(); x.v.tables[1].status = 'result'; x.play(30000, [x.v.tables[0], x.v.tables[2]]); assert.deepEqual(x.found.map((f) => [f.kind, f.table]), [['table', 2]])
  x = watched(); x.play(5000); x.play(2250, [x.v.tables[0], x.v.tables[1]]); assert.deepEqual(kinds(x), []); x.play(30000, [x.v.tables[0], x.v.tables[1]]); assert.deepEqual(x.found.map((f) => [f.kind, f.table]), [['silent', 3]], 'asked, and neither answered nor late')
  x = watched(); x.play(5000); x.silence(4750); assert.deepEqual(kinds(x), []); x.silence(20000); assert.deepEqual(kinds(x), ['stream']); assert.equal(x.w.played, 8000)
  x = watched({ slower: 3 }); x.play(5000); for (const g of x.v.tables) g.status = 'result'; x.state(8000); assert.deepEqual(kinds(x), []); x.state(5000); assert.deepEqual(kinds(x).slice(0, 1), ['freeze'])
})

test('a state that was sent before the tables played again says nothing about now', async () => {
  const x = watched(), state = (rev, time, state) => x.w.see({ ...plain(x.v), rev, time, session: { ...plain(x.v.session), state, reason: state === 'paused' ? { code: 'user', text: 'x' } : null } }), now = () => x.jump(250)
  state(5, 100, 'paused'); x.w.expect(false); state(9, 200, 'running'); x.w.expect(true); now(); state(6, 150, 'paused'); now(); assert.deepEqual(x.found, []); state(10, 210, 'running'); now(); assert.deepEqual(x.found, [])
  state(3, 900, 'paused'); now(); assert.deepEqual(kinds(x), ['paused'], 'the service began anew and is paused now'); const y = watched(); y.w.see({ ...plain(y.v), rev: 7, time: 900 }); y.w.see({ ...plain(y.v), rev: 8, time: 500, session: { ...plain(y.v.session), state: 'paused' } }); y.jump(250); assert.deepEqual(kinds(y), ['paused'], 'the clock was set back')
  // the long run asks the app itself whether all tables play again, and the watcher learns it at the same moment
  const work = place('again'); fs.mkdirSync(path.join(work, 'program/service'), { recursive: true }); fs.writeFileSync(path.join(work, 'program/service/main.js'), ''); fs.writeFileSync(path.join(work, 'program/build.json'), '{"solver":{"file":"solver/mwcli"}}'); fs.writeFileSync(path.join(work, 'plan.json'), JSON.stringify({ ...makePlan({ minutes: 1, tables: 1, app: config }), slower: 1 }))
  const run = new Run(work, {}), view = (rev, state) => ({ rev, time: rev, session: { id: 'a', state, text: '', reason: state === 'paused' ? { code: 'ready-again', text: 'x' } : null, can: {}, config: { tables: 1 }, totals: { decisions: rev, confirmed: rev } }, solver: { status: 'ready' }, tables: [{ id: 1, hand: 1, revision: rev, status: 'thinking', held: null, board: [], seats: [], stats: { decisions: rev, late: 0, refused: 0 } }] }); let rev = 1
  run.watch.begin(); run.watch.see(view(1, 'paused')); run.state = async () => view(++rev, 'running'); await run.playing(run.sessions[0]); run.watch.expect(true); assert.deepEqual(run.watch.look(), []); run.watch.see(view(++rev, 'paused')); assert.deepEqual(run.watch.look().map((f) => f.kind), ['paused'])
})

test('answers that are late and counted are no silent failure, whatever else they are', () => {
  const x = watched(), [a, b, c] = x.v.tables; let n = 0; x.state(20000, () => { x.act(a); x.act(b); if (++n % 6 === 0) c.stats[n % 12 ? 'late' : 'refused']++ }); assert.deepEqual(kinds(x), ['table'], 'it is only told that this table does not get on')
})

test('a pause or a table on hold that nobody asked for is told, and is no standstill', () => {
  let x = watched(); x.play(2000); Object.assign(x.v.session, { state: 'paused', reason: { code: 'too-slow', text: 'slow' } }); x.state(30000); assert.deepEqual(kinds(x), ['paused']); assert.match(x.found[0].text, /too-slow, slow/); assert.equal(x.w.played, 2000)
  x = watched(); x.play(2000); x.v.tables[0].held = { code: 'solver', text: 'no answer' }; x.play(20000, x.v.tables.slice(1)); assert.deepEqual(x.found.map((f) => [f.kind, f.table]), [['held', 1]])
  x = watched(); x.play(2000); for (const g of x.v.tables) g.held = { code: 'solver', text: 'no answer' }; x.state(20000); assert.deepEqual(x.found.map((f) => [f.kind, f.table]), [['held', 1], ['held', 2], ['held', 3]], 'all of them wait for the user')
  x = watched(); x.w.expect(false); x.v.session.state = 'paused'; x.state(30000); x.v.tables[0].held = { code: 'user', text: '' }; x.state(30000); assert.deepEqual(kinds(x), [], 'asked for'); x.v.session.state = 'running'; x.v.tables[0].held = null; x.w.expect(true); x.play(5000); assert.deepEqual(kinds(x), []); assert.equal(x.w.played, 5000)
})

test('numbers that go back, unconfirmed decisions and a card twice are told', () => {
  const after = (change) => { const x = watched(); x.play(5000); change(x.v); x.play(1000); assert.ok(kinds(x).length && kinds(x).every((k) => k === 'back'), String(change)); return x }
  after((v) => { v.session.totals.decisions -= 20 }); after((v) => { v.session.totals.confirmed-- }); after((v) => { v.tables[0].hand -= 2 }); after((v) => { v.tables[1].stats.decisions -= 9 }); after((v) => { v.tables[2].board = [7, 1] }); after((v) => { v.tables[2].seats[1].stack = -1 })
  const x = watched(); x.play(5000); Object.assign(x.v.session, { id: 'b' }); x.v.session.totals = { decisions: 0, confirmed: 0 }; for (const g of x.v.tables) Object.assign(g, { hand: 1, stats: { decisions: 0, late: 0, refused: 0 } }); x.play(5000); assert.deepEqual(kinds(x), [], 'a new game begins at nothing')
})

test('time in which the test itself stood still, or not all tables played, does not count', () => {
  const x = watched(); x.play(5000); x.jump(60000); assert.deepEqual(kinds(x), ['gap']); assert.equal(x.found[0].ms, 60000); assert.equal(x.w.played, 5000); x.play(5000); assert.deepEqual(kinds(x), ['gap']); assert.equal(x.w.played, 10000)
  const y = watched(); y.v.tables.pop(); y.play(5000); assert.equal(y.w.played, 0)
  let t = 0; const z = new Watch({ tables: 1, now: () => t }); t = 90000; z.begin(); t = 90250; assert.deepEqual(z.look(), [], 'the start of the program, which can take minutes, is no standstill')
})

// ---- result

const T0 = Date.UTC(2026, 0, 1), MIN = 60000
/** The journal of a run in which everything went well, and the results of the check of its hands. */
function goodRun({ minutes = 60, plan = makePlan({ minutes, app: config }) } = {}) {
  const lines = []; let t = T0, seen = 0; const add = (kind, more) => { lines.push({ t: kind, at: t += 100, ...more }) }
  add('start', { ranOn: { how: 'here', processor: 'P', processors: 4, memoryGB: 16 } }); add('life', { how: 'the program was started', pid: 1 }); if (plan.window) add('window', { browser: 'Chromium 1' })
  const checked = plan.sessions.map((s, n) => {
    const name = 'game' + n; add('game', { n, name, how: 'new', saves: true }); let played = 0; const todo = s.steps.map((x, i) => ({ ...x, i }))
    while (played < s.ms) { t += 10000; played = Math.min(s.ms, played + 10000); add('sample', { n, played, cpu: 50, appMB: 90, usedMB: 5000, ...(plan.window && t >= seen && (seen = t + 60000) ? { window: { opened: T0, right: true, heapMB: 3, elements: 18000, listeners: 390, ownMB: 300, cpuS: (t - T0) / 10000 } } : {}), service: { memoryMB: 100 + n, threads: 11, handles: 40, cpuS: (t - T0) / 10000, childrenS: (t - T0) / 500 }, solvers: { count: 3, memoryMB: 60 }, longest: { play: 300, table: 700, state: 400 } }); while (todo.length && todo[0].at <= played) { const { i, kind } = todo.shift(); add('step', { n, i, kind }); t += 2000; add('stepped', { n, i, kind, ok: true, backMs: 500, told: {} }) } }
    add('done', { n, played }); const times = new Times(); for (let i = 0; i < 10000; i++) times.add(200 + i % 1000)
    return { name, n, complete: true, playedMs: s.ms, clockSet: 0, counts: { hands: 1000, decisions: 10000, actions: 10000, tournaments: 5, late: 0, refused: 0, retries: 0, held: 0, events: {}, cut: { hands: 0, decisions: 0 } }, seen: {}, found: {}, classes: Object.fromEntries(CLASSES.map((c) => [c, 0])), faults: [], times: times.toJSON(), notes: [] }
  })
  add('end'); return { plan, lines, checked, program: { version: '1' } }
}
const verdicts = (r) => Object.fromEntries(r.limits.map((x) => [x.id, x.verdict])), failed = (r) => r.limits.filter((x) => x.verdict !== 'passed').map((x) => x.id)

test('a run in which everything went well has passed every limit, with all its numbers', () => {
  const r = resultOf(goodRun({ minutes: 240, plan: makePlan({ app: config }) })); assert.deepEqual(failed(r).filter((x) => x !== 'memory'), []); assert.equal(verdicts(r).memory, 'passed'); assert.equal(r.verdict, 'passed'); assert.equal(r.complete, true)
  assert.deepEqual([r.playedMinutes, r.hands, r.decisions, r.tournaments, r.tables, r.restarts], [240, 16000, 160000, 80, 10, 0]); assert.deepEqual([r.decisionTimes.p95, r.decisionTimes.p99, r.decisionTimes.max, r.decisionTimes.over], [1149, 1189, 1199, 0]); assert.ok(r.decisionTimes.median >= 699 && r.decisionTimes.median <= 700); assert.ok(Math.abs(r.decisionTimes.average - 699.5) < 1)
  assert.deepEqual([r.processor.averagePercent, r.processor.serviceShareOfOneCore, r.processor.solverShareOfOneCore], [50, 10, 200]); assert.equal(r.graphicsCard, 'none was seen on this computer'); { const x = goodRun({ minutes: 240, plan: makePlan({ app: config }) }); for (const l of x.lines) if (l.service) l.service.childrenS = null; assert.deepEqual([resultOf(x).processor.serviceShareOfOneCore, resultOf(x).processor.solverShareOfOneCore], [10, null], 'what Windows does not tell is unknown, not 0') } assert.deepEqual(r.longestWithoutDecisionMs, { play: 300, table: 700, state: 400 }); assert.equal(r.games.length, 16); assert.equal(r.games[3].decisions, 10000); assert.ok(r.steps.every((s) => s.ok === s.planned && s.backMs.most === 500)); assert.match(told(r), /^Long run: PASSED\n/)
})

test('whatever goes wrong makes exactly its limit fail, and never the word "passed" for the whole', () => {
  const wrong = (change, ids, verdict = 'failed') => { const x = goodRun(); change(x); const r = resultOf(x); assert.deepEqual(failed(r).sort(), [ids].flat().sort(), String(change)); assert.equal(r.verdict, verdict); if (verdict === 'failed') assert.match(told(r), /^Long run: FAILED/); return r }
  const line = (t, more) => (x) => { x.lines.splice(-1, 0, { t, at: x.lines.at(-1).at, n: 0, ...more }) }, note = (code, n = 1) => (x) => { for (let i = 0; i < n; i++) x.checked[1].notes.push({ code, time: x.lines.at(-1).at + 5000, table: 1 }) }, fault = (kind) => (x) => { x.checked[2].classes[kind] = 1; x.checked[2].found['x-' + kind] = 1; x.checked[2].faults.push({ kind: 'x', line: 1, table: 1, hand: 1, text: 'y' }) }
  wrong(line('crash', { text: 'the service ended by itself', log: '' }), 'crash'); for (const [kinds, ids] of [[['freeze'], 'freeze'], [['table'], 'freeze'], [['stream'], 'freeze'], [['silent'], 'silent'], [['freeze', 'silent'], ['freeze', 'silent']]]) wrong(line('freeze', { kinds, text: 'x' }), ids); wrong(line('problem', { kind: 'held', text: 'x' }), 'unasked')
  for (const c of CLASSES) wrong(fault(c), ['twice', 'table', 'illegal', 'stale'].includes(c) ? c : 'records')
  for (const code of ['refused:crash', 'held:solver', 'paused:solver-missing', 'paused:user', 'something:new', 'unread:crash']) assert.match(wrong(note(code), 'unasked').limits.find((x) => x.id === 'unasked').value, new RegExp(code)); wrong(note('late:late', 81), 'time'); assert.match(wrong(note('late:late', 80), [], 'passed').limits.find((x) => x.id === 'time').value, /^99\.9 %; 80 late answers/); wrong(note('unread:late', 9), [], 'passed'); wrong(note('resumed', 9), [], 'passed')
  { const r = wrong(note('room', 16), [], 'passed'); assert.equal(r.notes.room, 16); assert.match(told(r), /\nthe app has removed its oldest files with hands 16 times, because its history is kept below a limit/); assert.doesNotMatch(told(resultOf(goodRun())), /has removed/) }
  wrong((x) => { const s = x.lines.find((l) => l.t === 'stepped' && l.kind === 'pause'); Object.assign(s, { ok: false, error: 'it went on' }) }, 'recovery'); wrong((x) => { for (const l of x.lines) if (l.t === 'sample' && l.n > 4) l.service.memoryMB += 95 }, 'memory'); wrong((x) => { for (const l of x.lines) if (l.t === 'sample' && l.n > 4) l.service.memoryMB += 80 }, [], 'passed')
  assert.match(wrong((x) => { x.unchecked = ['game2']; x.checked.splice(2, 1) }, 'checked').limits.find((x) => x.id === 'checked').value, /^\d+ sessions, 1 not checked$/); assert.match(wrong((x) => { x.checked.splice(2, 1) }, 'checked').limits.find((x) => x.id === 'checked').value, /^\d+ sessions, 1 without any record$/); wrong((x) => { for (const l of x.lines) if (l.n === 7 && 'played' in l) l.played = Math.min(l.played, 100000) }, 'length'); wrong((x) => { for (const l of x.lines) if ('played' in l) l.played = l.n === 7 ? Math.min(l.played, 100000) : l.played * 2 }, 'length'); wrong((x) => { x.checked = []; x.lines = x.lines.filter((l) => l.t !== 'game') }, ['twice', 'table', 'illegal', 'stale', 'records', 'time', 'crash', 'freeze', 'silent', 'unasked', 'checked'], 'passed, but not everything was tested')
})

test('answers that are late while the solver was held up on purpose are told, but not held against the app', () => {
  assert.deepEqual(resultOf(checkedRun()).limits, resultOf(goodRun()).limits)
  const x = goodRun(), { at } = x.lines.find((l) => l.t === 'step' && l.kind === 'freeze-solver'); for (let i = 0; i < 500; i++) x.checked[1].notes.push({ code: 'late:late', time: at + 1, table: 1 })
  const r = resultOf(x); assert.deepEqual(failed(r), []); assert.deepEqual(r.late, { unasked: 0, onPurpose: 500 }); assert.equal(r.shareInTime.withoutFaults, '100 %'); assert.notEqual(r.shareInTime.withAll, '100 %'); assert.match(r.limits.find((l) => l.id === 'time').value, /^100 %; 0 late answers, and 500 more while something was done to the app on purpose$/)
})

/** The same run, checked by the present version of audit.js: it also says which decisions a table had to wait for longer than the limit, and which never came. */
function checkedRun() { const x = goodRun(); for (const r of x.checked) { r.counts.never = 0; r.waits = { slow: [], never: [] } } return x }
/** One more decision of a session that took so long, or one that never came. to: when it was over. */
const waited = (x, n, to, ms, never = false) => {
  const r = x.checked[n], item = { table: 2, hand: 7, from: to - ms, to, ms, tries: 1 + Math.ceil(ms / 1500) }; r.counts.late += Math.floor(ms / 1500); if (never) { r.counts.never++; r.waits.never.push({ ...item, atLeast: true }); return }
  const times = new Times(r.times); times.add(ms); r.times = times.toJSON(); r.counts.decisions++; r.waits.slow.push(item)
}

test('decisions that took longer than the limit, those that never came and answers that were thrown away: each has its own number', () => {
  const x = checkedRun(), end = x.lines.at(-1).at, all = x.checked.length * 10000, time = (r) => r.limits.find((l) => l.id === 'time'), late = (n) => { for (let i = 0; i < n; i++) x.checked[1].notes.push({ code: 'late:late', time: end + 5000, table: 2 }) }
  // a hundred answers came too late, but all for one decision: that is one decision which was not in time, and its whole time is the longest one
  late(100); waited(x, 1, end, 154900); let r = resultOf(x); assert.deepEqual(failed(r), []); assert.deepEqual([r.over, r.never, r.late, r.decisionTimes.max, r.decisionTimes.over, 'lastTryOnly' in r.decisionTimes], [{ unasked: 1, onPurpose: 0 }, { unasked: 0, onPurpose: 0 }, { unasked: 100, onPurpose: 0 }, 154900, 1, false])
  assert.equal(time(r).value, Math.floor(all / (all + 1) * 1e5) / 1e3 + ' %; 1 decision took longer; 100 late answers, and 0 more while something was done to the app on purpose'); assert.deepEqual([r.games[1].over, r.games[1].never, r.games[0].over], [1, 0, 0])
  assert.match(told(r), /longest 154,900; longer than 1,500 ms: 1, never came: 0; answers that came too late and were not used: 100\nwaited long: game1 \| table 2 \| hand 7 \| 154,900 ms \| 105 tries\n/)
  // one single answer came too late and the decision never came: exactly as long as the limit, and still nothing that was done on purpose
  { const y = checkedRun(); waited(y, 0, end, 1500, true); assert.deepEqual([resultOf(y).never, resultOf(y).longestWaits[0].onPurpose], [{ unasked: 1, onPurpose: 0 }, false]) }
  // at most one of a thousand may be longer or never come
  waited(x, 0, end, 4500, true); r = resultOf(x); assert.deepEqual([r.never.unasked, r.decisions], [1, all + 1]); assert.match(time(r).value, /; 1 decision took longer; 1 decision never came; 100 late/); assert.match(told(r), /game0 \| table 2 \| hand 7 \| at least 4,500 ms \| never came/)
  for (const never of [false, true]) { const y = checkedRun(), most = all / 1000; for (let i = 0; i < most; i++) waited(y, 2, end, 1600, never); assert.equal(time(resultOf(y)).verdict, 'passed'); for (let i = 0; i < 2; i++) waited(y, 2, end, 1600, never); assert.deepEqual(failed(resultOf(y)), ['time']) }
  // what an older version has checked: there nobody knows for how many decisions the late answers came, and the times are those of the last tries
  const old = resultOf(goodRun()); assert.equal(old.decisionTimes.lastTryOnly, all); assert.ok(told(old).includes('\nof ' + all.toLocaleString('en-US') + ' decisions an older version has recorded only how long the last try took'))
})

test('the stability report tells the same numbers, and says what is not known about an older run', { skip: !fs.existsSync(REPORT) && 'the source package has no docs/report' }, () => {
  const { stability: report } = require(REPORT), x = checkedRun(), end = x.lines.at(-1).at, old = resultOf(goodRun()); let r; for (let i = 0; i < 100; i++) x.checked[1].notes.push({ code: 'late:late', time: end + 5000, table: 2 }); waited(x, 1, end, 154900); waited(x, 0, end, 4500, true)
  x.checked[0].seen = { street: { flop: 1 }, action: { call: 1 }, solver: { 5.41: 1 }, aim: { chips: 1 }, adapted: 1 }; r = resultOf(x); const tables = report([{ name: 'New', result: r, samples: [] }, { name: 'Old', result: old, samples: [] }]), rows = Object.fromEntries([...tables['table.stability.numbers'].matchAll(/<tr>(.*?)<\/tr>/gs)].map(([, row]) => [...row.matchAll(/<t[dh][^>]*>(.*?)<\/t[dh]>/gs)].map((c) => c[1])).filter((c) => c.length === 3).map(([k, ...v]) => [k, v]))
  assert.deepEqual([rows['What was measured'], rows.Longest, rows['Decisions longer than 1,500 ms'], rows['Decisions that never came after a late answer'], rows['Late answers, thrown away and asked again']], [['the whole decision', 'only the last try of each decision'], ['154,900 ms', '1,199 ms'], ['1', 'not known'], ['1', '0'], ['100', '0']])
})

test('the window of the app: a limit of its own, told in the result and in the report', { skip: !fs.existsSync(REPORT) && 'the source package has no docs/report' }, () => {
  const { stability: report } = require(REPORT), run = (change = () => {}, minutes = 60, window = true) => { const x = goodRun({ plan: makePlan({ minutes, app: config, window }) }); x.checked[0].seen = { street: { flop: 1 }, action: { call: 1 }, solver: { 5.41: 1 }, aim: { chips: 1 }, adapted: 1 }; change(x, x.lines.filter((l) => l.window)); return resultOf(x) }, limit = (r) => r.limits.find((x) => x.id === 'window')
  const good = run(); assert.deepEqual([failed(good), good.verdict, good.window.browser, good.window.wrong], [[], 'passed', 'Chromium 1', 0]); assert.ok(good.window.looks > 50 && good.window.minutes >= 40, JSON.stringify(good.window)); assert.match(limit(good).value, /^looked at \d+ times, always right; memory of its page 3 MB, later 3 MB, in [\d.]+ minutes$/); assert.match(told(good), /\nwindow of the app, in Chromium 1: 10 % of one processor core; all processes of the browser together 300 MB, later 300 MB\n/)
  for (const change of [(x, l) => l.forEach((s, i) => { s.window.elements += 1000 * i }), (x, l) => { Object.assign(l[20].window, { right: false, says: 'No connection', told: 'All tables play' }) }, (x, l) => { l[9].window.faults = ['an error in the page: x'] }]) { const r = run(change); assert.deepEqual([failed(r), r.verdict], [['window'], 'failed'], String(change)) }
  const short = run(undefined, 20), none = run((x) => { delete x.lines.find((l) => l.t === 'window').browser; x.lines.find((l) => l.t === 'window').error = 'no browser is installed'; for (const l of x.lines) delete l.window }); for (const r of [short, none]) assert.deepEqual([limit(r).verdict, r.verdict], ['not tested', 'passed, but not everything was tested']); assert.equal(limit(none).value, 'no browser is installed')
  // a run without the window has no such limit, and the report says that it was not open
  const old = run(undefined, 60, false), page = (...runs) => report(runs.map((r, i) => ({ name: 'Run ' + (i + 1), result: r, samples: [] })))['table.stability.window'].replace(/<[^>]+>/g, '|').replace(/\|+/g, '|'); assert.equal(limit(old), undefined); assert.ok(told(old).includes('the window of the app was not open')); assert.match(page(old), /was not open in these runs/)
  const both = page(good, old, none); assert.match(both, /\|Shown in\|Chromium 1\|not open\|could not be opened\|/); assert.match(both, /\|Memory of its page, first third \/ last third\|3\.0 MB \/ 3\.0 MB\|–\|–\|/); assert.match(both, /\|Processor time, share of one core\|10 %\|–\|–\|/)
})

test('a decision that took long because of what was done on purpose: only when the solver was disturbed at that time, and nearly all of the wait lies in it', () => {
  const step = (x, kind) => { const from = x.lines.find((l) => l.t === 'step' && l.kind === kind).at; return { from, to: x.lines.find((l) => l.t === 'stepped' && l.at > from).at } }
  for (const [kind, before, after, own] of [['freeze-solver', 100, 1000, true], ['freeze-solver', 1400, 1000, true], ['freeze-solver', 6000, 1000, false], ['lie', 100, 1900, true], ['kill-solver', 100, 1900, true], ['pause', 100, 1900, false], ['burst', 100, 1900, false], ['stop', 100, 1900, false]]) for (const never of [false, true]) {
    const x = checkedRun(), { from } = step(x, kind); waited(x, 1, from + after, before + after + 700, never); Object.assign(x.checked[1].waits[never ? 'never' : 'slow'][0], { from: from - before }); const r = resultOf(x), name = never ? 'never' : 'over', other = never ? 'over' : 'never', where = kind + ' ' + before
    assert.deepEqual([r[name], r[other]], [{ unasked: own ? 0 : 1, onPurpose: own ? 1 : 0 }, { unasked: 0, onPurpose: 0 }], where); assert.equal(r.shareInTime.withoutFaults === '100 %', own, where); assert.notEqual(r.shareInTime.withAll, '100 %'); assert.equal(r.longestWaits[0].onPurpose, own)
  }
  // more slow decisions than the check has written down one by one: the rest counts as not on purpose
  const x = checkedRun(); for (let i = 0; i < 5; i++) waited(x, 1, step(x, 'freeze-solver').from + 1000, 1600); x.checked[1].waits.slow.length = 2; assert.deepEqual(resultOf(x).over, { unasked: 3, onPurpose: 2 })
})

test('the app says that the PC was asleep: that is no fault when the whole computer stood still, and one when only the app did', () => {
  const x = checkedRun(), at = x.lines.find((l) => l.t === 'sample' && l.n === 1).at, note = { code: 'asleep', time: at + 300, table: 1 }; x.checked[1].notes.push(note); assert.deepEqual(failed(resultOf(x)), ['unasked'])
  x.lines.splice(x.lines.findIndex((l) => l.at > at), 0, { t: 'gap', at, ms: 60000 }); assert.deepEqual(failed(resultOf(x)), []); note.time = at - 61000; assert.deepEqual(failed(resultOf(x)), ['unasked'])
})

test('what could not be tried says "not tested", and an unfinished run is not a passed one', () => {
  const short = resultOf(goodRun({ minutes: 20 })); assert.deepEqual(failed(short), ['memory']); assert.equal(verdicts(short).memory, 'not tested'); assert.equal(short.verdict, 'passed, but not everything was tested'); assert.match(short.limits.find((x) => x.id === 'memory').value, /at least 30 are needed/)
  const x = goodRun(); for (const l of x.lines) if (l.t === 'stepped' && l.kind === 'freeze-solver') Object.assign(l, { ok: false, notTested: 'not on this system', backMs: 5 }); const r = resultOf(x), s = r.steps.find((k) => k.kind === 'freeze-solver'); assert.equal(verdicts(r).recovery, 'passed'); assert.match(r.limits.find((k) => k.id === 'recovery').value, /not tried: a solver process stood still/); assert.deepEqual([s.ok, s.notTested, s.why], [0, s.planned, 'not on this system']); assert.match(told(r), /NOT TESTED a solver process stood still: not on this system/)
  const y = goodRun(); y.lines.pop(); assert.equal(resultOf(y).verdict, 'not finished'); y.lines.push({ t: 'gave-up', at: T0 * 2, text: 'too much' }, { t: 'end', at: T0 * 2 }); assert.equal(resultOf(y).complete, false); assert.equal(resultOf(y).gaveUp, 'too much'); const empty = resultOf({ plan: y.plan, lines: [], checked: [], program: {} }); assert.equal(empty.verdict, 'failed'); assert.equal(empty.decisions, 0); assert.ok(told(empty).length > 100)
})

test('notes of the app are judged by the moment: allowed while that very thing was done on purpose, and shortly after', () => {
  const w = [{ kind: 'kill-solver', from: 1000, to: 2000 }, { kind: 'lie', from: 5000, to: null }], at = (time, code) => notesOf([{ name: 'a', notes: [{ time, code }] }], w)
  assert.deepEqual(at(1500, 'refused:crash').outside, {}); assert.deepEqual(at(1500, 'refused:crash').planned, { 'refused:crash': 1 }); for (const [time, code] of [[999, 'refused:crash'], [2001, 'refused:crash'], [1500, 'refused:refused-input'], [1500, 'late:late'], [4999, 'late:late']]) assert.deepEqual(at(time, code).outside, { [code]: 1 }, code + ' at ' + time); assert.deepEqual(at(9e9, 'held:too-slow').outside, {}, 'still going on')
  const p = progressOf({ sessions: [{ ms: 1 }] }, [{ t: 'start', at: 1 }, { t: 'step', at: 10, n: 0, i: 0, kind: 'pause' }, { t: 'stepped', at: 20, n: 0, i: 0, ok: true }, { t: 'step', at: 30, n: 0, i: 1, kind: 'hold' }, { t: 'start', at: 90 }]); assert.deepEqual(p.windows.map((x) => [x.kind, x.from, x.to]), [['pause', 10, 1520], ['hold', 30, 90]])
})

test('a run that was cut off: the time between does not count, and every beginning of its journal can be read', () => {
  const x = goodRun({ minutes: 4 }), { lines, plan } = x, full = progressOf(plan, lines); assert.equal(full.playedMs, 4 * MIN)
  for (let i = 0; i <= lines.length; i++) { const p = progressOf(plan, lines.slice(0, i)); assert.ok(p.playedMs <= full.playedMs); resultOf({ ...x, lines: lines.slice(0, i) }); const again = progressOf(plan, [...lines.slice(0, i), { t: 'start', at: T0 * 2 }]); assert.equal(again.playedMs, p.playedMs); if (i > 0 && i < lines.length) assert.equal(again.cuts.length, 1); assert.ok(!again.windows.some((w) => w.to === null)) }
  const at = lines.findIndex((l) => l.t === 'sample' && l.n === 1) + 1, p = progressOf(plan, [...lines.slice(0, at), { t: 'start', at: T0 + 9e6 }]); assert.ok(p.killed.has('game1')); assert.equal(p.sessions[1].game, 'game1'); assert.equal(p.sessions[0].finished, true); assert.equal(p.sessions[1].finished, false); assert.equal(p.sessions[1].played, 10000); assert.match(p.cuts[0].why, /cut off/); assert.deepEqual(p.torn, [T0 + 9e6])
  // Nothing is lost when only the test or the program was ended: the same computer, the same folder, no restart. In every other case the last lines may be gone.
  const began = { ...lines[0], upS: 1000, place: 'here' }, since = (lines[at - 1].at - lines[0].at) / 1000, goesOn = (more, first = began) => progressOf(plan, [first, ...lines.slice(1, at), { t: 'start', at: T0 + 9e6, ...more }]); assert.deepEqual([...goesOn({ upS: 10000, place: 'here' }).killed], ['game1'])
  for (const [more, torn] of [[{ upS: 10000, place: 'here' }, false], [{ upS: 9990, place: 'here' }, false], [{ upS: 9000, place: 'here' }, true], [{ upS: 60, place: 'here' }, true], [{ upS: 20000, place: 'here' }, true], [{ upS: 10000, place: 'there' }, true], [{ upS: 10000 }, true], [{}, true]]) assert.deepEqual(goesOn(more).torn, torn ? [T0 + 9e6] : [], JSON.stringify(more))
  assert.deepEqual(goesOn({ upS: 10000 }, lines[0]).torn, [T0 + 9e6], 'a journal that does not say where it was begun'); assert.ok(since < 9000)
  assert.deepEqual(progressOf(plan, [began, ...lines.slice(1, at), { t: 'gave-up', at: T0 + 8e6, text: 'x' }, { t: 'start', at: T0 + 9e6 }]).torn, [], 'a run that gave up has closed the program before'); const there = { upS: 50, place: 'there' }
  assert.deepEqual(progressOf(plan, [began, ...lines.slice(1, at), { t: 'start', at: T0 + 9e6, ...there }, { t: 'start', at: T0 + 9.1e6, ...there, upS: 150 }]).torn, [T0 + 9e6], 'moved once, and ended by force once more there'); const moved = progressOf(plan, [...lines, { t: 'start', at: T0 + 9e6, ranOn: { how: 'there' } }]); assert.deepEqual([moved.ranOn.how, moved.cuts.length], ['here', 0], 'only the last check was made elsewhere')
  // Whoever copies the folder while it plays has not everything of the same moment: which of the last games are whole, nobody knows.
  const some = [began, ...['a', 'b', 'c', 'd'].map((name, i) => ({ t: 'game', n: 0, name, saves: true, at: T0 + [1000, 50000, 100000, 130000][i] })), { t: 'sample', n: 0, played: 1, at: T0 + 140000 }], went = (more) => { const { killed, unsure } = progressOf(plan, [...some, { t: 'start', at: T0 + 9e6, ...more }]); return [[...killed].sort().join(''), [...unsure].sort().join('')] }
  assert.deepEqual(went({}), ['bcd', 'bcd']); assert.deepEqual(went({ upS: 10000, place: 'here' }), ['d', ''])
  // A game that is known from the journal only: gone with the last lines, or never recorded.
  const cut = (more) => resultOf({ plan, lines: [began, ...lines.slice(1, at), { t: 'start', at: T0 + 9e6, ...more }, { t: 'end', at: T0 + 9e6 + 1 }], checked: x.checked.slice(0, 1), program: {} }), gone = cut({}), none = cut({ upS: 10000, place: 'here' }), limit = (r) => r.limits.find((l) => l.id === 'checked')
  assert.deepEqual([gone.lostGames, limit(gone).verdict, none.lostGames, limit(none).verdict], [1, 'passed', 0, 'failed']); assert.match(told(gone), /the whole record of 1 game of these moments never reached the disk/)
  const asked = progressOf(plan, [...lines.slice(0, at), { t: 'stopped', at: T0 + 8e6 }, { t: 'start', at: T0 + 9e6 }]); assert.match(asked.cuts[0].why, /on request/); assert.equal(asked.cuts[0].ms, 1e6); assert.deepEqual(asked.torn, [])
})

test('a run that is stopped in the middle of a game says that this game is not checked yet, not that it has no record', () => {
  const work = place('stopped'), name = '2026-12-26_000000_aaaaaaaa'; for (const d of ['program/service', 'data/history']) fs.mkdirSync(path.join(work, d), { recursive: true }); fs.writeFileSync(path.join(work, 'program/service/main.js'), ''); fs.writeFileSync(path.join(work, 'program/build.json'), '{"solver":{"file":"solver/mwcli"}}')
  fs.writeFileSync(path.join(work, 'plan.json'), JSON.stringify(makePlan({ minutes: 1, app: config }))); fs.writeFileSync(path.join(work, 'journal.jsonl'), [{ t: 'start', at: T0 }, { t: 'game', at: T0 + 1, n: 0, name, saves: true }].map((l) => JSON.stringify(l) + '\n').join('')); const says = () => new Run(work, {}).result().limits.find((l) => l.id === 'checked').value
  assert.match(says(), /, 1 without any record$/); fs.writeFileSync(path.join(work, 'data/history', name + '.jsonl'), ''); assert.match(says(), /, 1 not checked$/)
})

test('the program that gives wrong answers spoils some of them, and takes the real solver with it when it is ended', { skip: process.platform !== 'linux' && 'the Windows half was tried in Wine' }, async (t) => {
  const dir = place('liar'), pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms)); let liar; fs.mkdirSync(dir); try { liar = buildLiar(dir, false) } catch (e) { if (e instanceof NotTested) return t.skip(e.message); throw e }
  const real = liar + '-real', answer = '{"ok":true,"id":77,"build":"de035ef2115b6a7e","type":"call","amount":60,"roll":0.25}\n', script = (line) => { fs.writeFileSync(real, '#!/bin/sh\n' + line + '\n', { mode: 0o755 }) }
  const start = () => { const c = spawn(liar, ['--live541'], { stdio: ['pipe', 'pipe', 'ignore'] }); c.stdin.on('error', () => {}); c.stdin.end('question 77\n'); return c }, over = (c) => new Promise((resolve) => { let s = ''; c.stdout.on('data', (d) => { s += d }); c.on('close', (code) => resolve({ code, s })) })
  script('read q w; [ "$q $w $1" = "question 77 --live541" ] && printf %s\\\\n \'' + answer.trim() + '\'')
  const kinds = { true: (x) => x === answer, other: (x) => x === answer.replace('77', '1'), build: (x) => x === answer.replace('de035ef2115b6a7e', '0'.repeat(16)), move: (x) => x === answer.replace('"call","amount":60', '"raise","amount":3'), two: (x) => x === answer + answer, half: (x) => x === answer.slice(0, Math.floor(answer.length / 2)), words: (x) => /^no answer\s$/.test(x), none: (x) => x === '' }, seen = {}
  for (let i = 0; i < 2; i++) for (const { s } of await Promise.all(Array.from({ length: 80 }, () => over(start())))) { const kind = Object.keys(kinds).find((k) => kinds[k](s)); assert.ok(kind, 'an answer of an unknown kind: ' + s); seen[kind] = (seen[kind] || 0) + 1 }
  assert.ok(seen.true > 80 && Object.keys(seen).length >= 5, JSON.stringify(seen))      // three in four are left alone
  script('echo $$ > "' + dir + '/pid-$$"; exec sleep 60')
  const list = Array.from({ length: 6 }, start), pids = () => fs.readdirSync(dir).filter((f) => f.startsWith('pid-')).map((f) => Number(f.slice(4))), alive = (pid) => { try { return !/\) Z /.test(fs.readFileSync('/proc/' + pid + '/stat', 'utf8')) } catch { return false } }
  for (let i = 0; i < 100 && !pids().length; i++) await pause(50); await pause(200); const born = pids().filter(alive); assert.ok(born.length, 'the real solver was never started'); for (const c of list) c.kill('SIGKILL')
  for (let i = 0; i < 60 && born.some(alive); i++) await pause(50); assert.deepEqual(born.filter(alive), [])
})

test('a Windows program is found in Wine by its name, however long the command lines of other programs are', () => {
  for (const [line, name] of [['Z:\\a b\\program\\app\\solver\\mwcli.exe --live540   ', 'mwcli.exe'], ['app\\solver\\mwcli-real.exe --live540', 'mwcli-real.exe'], ['Z:\\x\\EightMax Workbench.exe --data Z:\\y\\z.exe', 'EightMax Workbench.exe'], ['/usr/bin/node a.js', null], ['', null], ['x'.repeat(2e5), null]]) assert.equal(windowsName(line), name)
  const began = performance.now(); for (let i = 0; i < 50; i++) windowsName('a'.repeat(2e5) + ' b.ex'); assert.ok(performance.now() - began < 1000, 'a search pattern needs minutes for this, and a solver process is gone after half a second')
})

test('a trial of the Windows half in Wine is never told as a run in Windows', () => {
  const root = place('windows'); fs.mkdirSync(path.join(root, 'System32'), { recursive: true }); assert.equal(inWine(root), false); fs.writeFileSync(path.join(root, 'System32', 'winecfg.exe'), ''); assert.equal(inWine(root), true)
})

test('in Windows one PowerShell program answers the questions about processes; one that has ended is started again', { skip: process.platform !== 'linux' && 'its stand-in is a script for Linux' }, async () => {
  const root = place('pc'), shell = path.join(root, 'System32/WindowsPowerShell/v1.0/powershell.exe'), work = place('pc work'), program = path.join(work, 'program'), heard = place('heard'), said = () => fs.readFileSync(heard, 'utf8').trim().split('\n'); for (const d of [path.dirname(shell), path.join(program, 'service')]) fs.mkdirSync(d, { recursive: true })
  fs.writeFileSync(path.join(program, 'build.json'), '{"solver":{"file":"solver/mwcli.exe"}}'); fs.writeFileSync(shell, '#!' + process.execPath + `
    const fs = require('node:fs'), heard = ${JSON.stringify(heard)}, note = (x) => fs.appendFileSync(heard, x + '\\n'); note('starts ' + process.argv.at(-1).split('/').pop() + ' for ' + process.env.EMW_FOLDER); let freezes = 0
    const p = (pid, name, mb) => ({ pid, name, memory: mb * 1048576, own: 1572864, handles: 9, threads: 3, cpu: 1.5 }), answers = { 'end-solver': () => ({ ended: 41 }), 'freeze-solver': () => [{ frozen: 42 }, { frozen: 0 }, { frozen: 0, refused: true }][freezes++], list: () => ({ processes: [p(1, 'node.exe', 100), p(2, 'EightMax Workbench.exe', 16), p(3, 'mwcli.exe', 40), p(4, 'mwcli-real.exe', 2.4)] }) }
    require('node:readline').createInterface({ input: process.stdin }).on('close', () => note('ends')).on('line', (l) => { note(l); const [id, what] = l.split(' '); if (what === 'list' && fs.existsSync(heard + '.end')) { fs.unlinkSync(heard + '.end'); process.exit(1) } console.log(JSON.stringify({ id: Number(id), ...answers[what]() })) })`, { mode: 0o755 })
  const before = process.env.SystemRoot; process.env.SystemRoot = root
  try {
    const host = new WindowsHost({ program, work }); assert.deepEqual([host.how, host.canFreeze], ['the Windows program in Windows', true]); assert.deepEqual([await host.solverProcess('SIGKILL'), await host.solverProcess('SIGSTOP'), await host.solverProcess('SIGSTOP'), host.canFreeze, await host.solverProcess('SIGSTOP'), host.canFreeze], [41, 42, null, true, null, false])
    const seen = await host.processes(); assert.deepEqual([seen.service.pid, seen.service.memoryMB, seen.service.ownMB, seen.launcher.pid, seen.solvers], [1, 100, 1.5, 2, { count: 2, memoryMB: 42 }])
    fs.writeFileSync(heard + '.end', ''); assert.deepEqual(await host.processes(), { service: null, launcher: null, solvers: null }, 'nothing is made up'); assert.equal((await host.processes()).service.pid, 1); await host.leave(); for (let i = 0; i < 100 && said().at(-1) !== 'ends'; i++) await new Promise((r) => setTimeout(r, 50))
    const start = 'starts processes.ps1 for ' + program; assert.deepEqual(said(), [start, '1 end-solver', '2 freeze-solver', '3 freeze-solver', '4 freeze-solver', '5 list', '6 list', start, '7 list', 'ends'])
  } finally { if (before === undefined) delete process.env.SystemRoot; else process.env.SystemRoot = before }
})

test('in Windows: when nobody can look for processes, that is the reason that is told, and not that there was no solver process', { skip: process.platform !== 'linux' && 'its stand-in is a script for Linux' }, async () => {
  const root = place('pc 2'), shell = path.join(root, 'System32/WindowsPowerShell/v1.0/powershell.exe'), work = place('pc 2 work'), program = tree('Windows program 3', { exe: true }), log = []; fs.mkdirSync(path.dirname(shell), { recursive: true }); fs.mkdirSync(work)
  const before = process.env.SystemRoot, is = (text) => { fs.rmSync(shell, { force: true }); if (text) fs.writeFileSync(shell, text, { mode: 0o755 }) }; process.env.SystemRoot = root
  try {
    const host = new WindowsHost({ program, work }), r = { host, slower: 1, state: async () => ({ session: { totals: { late: 0, refused: 0 } } }), close: () => log.push('close'), open: async () => { log.push('open') }, cut: () => log.push('cut') }
    const reason = async (...kinds) => { for (const kind of kinds) await assert.rejects(steps[kind](r, {}), (e) => { assert.ok(e instanceof NotTested, kind + ': ' + e.message); r.why = e.message; return true }); return r.why }, all = ['kill-solver', 'freeze-solver', 'kill-service']
    for (const kind of all) assert.equal(await reason(kind), 'PowerShell, which looks for the processes, did not start (ENOENT)', kind); assert.deepEqual([log, r.expected], [['close', 'open'], false], 'the dashboard is open again, and what ends now has ended by itself')
    is('#!/bin/sh\nexit 1\n'); for (const kind of all) assert.equal(await reason(kind), 'the script that looks for the processes ended by itself (code 1)', kind)
    is('#!/bin/sh\nexec sleep 20\n'); host.patience = 200; assert.equal(await reason('kill-solver'), 'the script that looks for the processes gave no answer in 0.2 seconds'); await host.leave()
    // one that answers: then it is true that there was none, and a service that cannot be ended is a fault
    const eyes = new WindowsHost({ program, work }); r.host = eyes; is('#!' + process.execPath + "\nrequire('node:readline').createInterface({ input: process.stdin }).on('line', (l) => { const [id, what] = l.split(' '); console.log(JSON.stringify({ id: Number(id), ...(what === 'list' ? { processes: [] } : { ended: 0, frozen: 0 }) })) })\n")
    assert.equal(await reason('kill-solver', 'freeze-solver'), 'no solver process could be caught while it was calculating'); await assert.rejects(steps['kill-service'](r, {}), (e) => !(e instanceof NotTested) && /the service could not be ended/.test(e.message)); await eyes.leave()
  } finally { if (before === undefined) delete process.env.SystemRoot; else process.env.SystemRoot = before }
})

test('a process that cannot be made to stand still is "not tested", with the reason, and never a failure', async () => {
  const run = (host) => steps['freeze-solver']({ slower: 1, state: async () => ({ session: { totals: { late: 0 } } }), host }); let asked = 0
  await assert.rejects(run({ canFreeze: false, solverProcess: async () => { asked++ } }), (e) => e instanceof NotTested && /cannot be made to stand still/.test(e.message)); assert.equal(asked, 0)
  await assert.rejects(run({ canFreeze: true, solverProcess: async function () { this.canFreeze = false; return null } }), (e) => e instanceof NotTested && /cannot be made to stand still/.test(e.message)); await assert.rejects(run({ canFreeze: true, solverProcess: async () => null }), (e) => e instanceof NotTested && /could be caught/.test(e.message))
})

test('memory: the longest time without a restart, its first third against its last one', () => {
  const life = (from, minutes, size) => ({ samples: Array.from({ length: minutes * 6 + 1 }, (_, i) => ({ at: from + i * 10000, service: { memoryMB: size(i / (minutes * 6)), handles: 40, threads: 11 } })) })
  const m = memoryOf([life(0, 5, () => 500), life(1e7, 60, (x) => 100 + 90 * x), life(2e7, 5, () => 900)]); assert.equal(m.minutes, 60); for (const [is, want] of [[m.firstThirdMB, 115], [m.lastThirdMB, 175], [m.growthMB, 60], [m.allowedMB, 92.75]]) assert.ok(Math.abs(is - want) < 0.5, is + ' instead of ' + want); assert.deepEqual(m.openFiles, { first: 40, last: 40 }); assert.equal(memoryOf([]), null); assert.equal(memoryOf([{ samples: [{ at: 1 }] }]), null)
  // another process that carries the name of the service for a moment says nothing about it
  const x = goodRun({ minutes: 240, plan: makePlan({ app: config }) }), before = resultOf(x).memory.service, line = x.lines.filter((l) => l.t === 'sample' && l.n === 6)[3]; line.service = { ...line.service, pid: 999, memoryMB: 0.2, threads: 1 }; const after = resultOf(x).memory.service; assert.deepEqual([before.measuredBy, after.measuredBy], ['the test', 'the app itself']); assert.deepEqual([after.firstThirdMB, after.lastThirdMB, after.growthMB], [90, 90, 0])
  assert.deepEqual(memoryOf([{ samples: [1, 2, 3, 4, 5, 6].map((i) => ({ at: i * MIN, appMB: 80, service: { memoryMB: 80, ownMB: 100 + 10 * i, handles: 1, threads: 1 } })) }]).reserved, { firstThirdMB: 115, lastThirdMB: 155 }); assert.equal(m.reserved, null)
  const own = memoryOf([{ samples: [1, 2, 3].map((i) => ({ at: i * MIN, appMB: 80 + i, service: null })) }]); assert.equal(own.measuredBy, 'the app itself'); assert.equal(own.endMB, 83)
})
