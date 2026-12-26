'use strict'
// The whole service as a child process, with this test in the role of the launcher and of the dashboard, the real core and
// the real solver. On Linux; with EMW_WINE the Windows files under Wine.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), http = require('node:http'), net = require('node:net'), path = require('node:path')
const { SERVICE, WINE, wait, until, folder, native, programFolder, withFakePlatform, Service, processes } = require('./helpers.js')
const LINUX = { skip: WINE ? 'only on Linux: Windows has no such signals, and only developers start it this way' : false }

const app = programFolder(withFakePlatform), open = [], build = JSON.parse(fs.readFileSync(path.join(app, 'build.json'), 'utf8')).build
const start = async (o = {}) => { const s = await Service.start({ app, ...o }); open.push(s); return s }
test.afterEach(async () => { for (const s of open.splice(0)) if (!s.exit) { s.child.stdin?.end(); if (!s.child.stdin) s.child.kill('SIGTERM'); await s.ended } })
const SENTENCE = /^[A-Z0-9"].*[.…!]$/, FAST = { tables: 2, mode: 'practice', seats: 6, stackBB: 20, speed: 'max', blinds: 'fixed', payouts: 'winner', seed: 77 }
/** The solver programs that belong to this program folder. */
const solvers = () => processes(WINE ? native(path.join(app, 'solver')) : path.join(app, 'solver'))
const play = async (s, config = {}) => { await s.good('/api/session/start', { config: { ...FAST, ...config } }); await until('playing', async () => (await s.state()).session.totals.decisions > 3, 60000) }

// ---- the launcher

test('ready, status, quit', async () => {
  const s = await start(); assert.deepEqual({ ...s.events[0], at: 0 }, { ev: 'ready', v: 1, port: s.port, build, at: 0 })
  assert.deepEqual({ ...await s.event('status'), at: 0 }, { ev: 'status', state: 'idle', text: (await s.state()).session.text, dashboards: 0, playing: false, at: 0 })
  const stream = await s.stream(); await s.event('status', (e) => e.dashboards === 1); const second = await s.stream(); await s.event('status', (e) => e.dashboards === 2); second.close(); await until('one left', () => s.events.at(-1).dashboards === 1)
  await play(s, { tables: 6 }); await s.event('status', (e) => e.playing && e.state === 'checking'); await wait(1500)
  const lines = s.events.filter((e) => e.ev === 'status'); for (let i = 1; i < lines.length; i++) assert.notDeepEqual({ ...lines[i], at: 0 }, { ...lines[i - 1], at: 0 }, 'only changes are told')
  for (let i = 4; i < lines.length; i++) assert.ok(lines[i].at - lines[i - 4].at > 900, 'at most 4 a second')
  await s.good('/api/session/stop'); await until('told', () => s.events.at(-1).state === 'stopped' && !s.events.at(-1).playing)
  await s.good('/api/session/start', { config: FAST }); await wait(300); const began = performance.now(); s.send({ op: 'quit' }); const { code, at } = await s.ended
  assert.equal(code, 0); assert.ok(at - began < 2000, 'took ' + (at - began)); assert.ok(stream.ended); assert.deepEqual(solvers(), [])
  assert.deepEqual([...new Set(s.events.map((e) => e.ev))].sort(), ['ready', 'status'])
})

test('the launcher is gone: everything ends within two seconds, also Solver study, and all decisions are on the disk', async () => {
  const s = await start(); await s.stream(); await s.good('/api/study/start'); await until('study', async () => (await s.state()).study.status === 'running', 20000); await play(s)
  assert.equal(processes(WINE ? native(path.join(app, 'solver', 'EightMax.exe')) : path.join(app, 'solver', 'eightmax')).length, 1)
  const before = (await s.state()).session.totals.decisions, began = performance.now(); s.child.stdin.end(); const { code, at } = await s.ended
  assert.equal(code, 0); assert.ok(at - began < 2000, 'took ' + (at - began)); await until('no program is left', () => !solvers().length, 1000)
  if (WINE) assert.match(s.log, /relay: 0 processes left behind/)
  const [file] = fs.readdirSync(path.join(s.data, 'history')), kinds = fs.readFileSync(path.join(s.data, 'history', file), 'utf8').trim().split('\n').map((l) => JSON.parse(l).kind)
  assert.equal(kinds[0], 'session'); assert.equal(kinds.at(-1), 'end'); assert.ok(kinds.filter((k) => k === 'decision').length >= before)
})

test('emergency stop by the key combination', async () => {
  const s = await start(); await s.stream(); await play(s, { tables: 4 }); const began = performance.now(); s.send({ op: 'emergency', source: 'hotkey' })
  const told = await s.event('status', (e) => e.state === 'emergency'); assert.equal(told.playing, false); assert.ok(told.at - began < 600, 'took ' + (told.at - began))
  const a = await s.state(); assert.equal(a.session.reason.code, 'emergency'); assert.match(a.session.reason.text, /Ctrl\+Alt\+F12/); await wait(400); const b = await s.state(); assert.equal(b.session.totals.decisions, a.session.totals.decisions); assert.equal(b.solver.busy, 0); assert.deepEqual(solvers(), [])
  assert.equal((await s.post('/api/session/start', { config: FAST })).status, 409); s.send({ op: 'emergency', source: 'launcher' }); s.send({ op: 'files', result: { state: 'checking', text: 'after it' } }); await until('read', async () => (await s.state()).files.text === 'after it'); assert.equal((await s.state()).session.state, 'emergency')
  await s.good('/api/session/reset'); await play(s)
})

test('a fixed port: used again at once after the service was killed; a taken port is told', async () => {
  const first = await start(); await play(first); first.child.kill('SIGKILL'); await first.ended
  const second = await start({ data: first.data, hello: { port: first.port, token: first.token, restarted: 1 } }); assert.equal(second.port, first.port); second.port = first.port
  const v = await second.state(); assert.equal(v.session.state, 'idle'); const row = v.diagnostics.find((d) => d.id === 'restart'); assert.equal(row.status, 'warn'); assert.match(row.text, /1 time\)/); assert.match(row.fix, SENTENCE)
  const other = net.createServer().listen(0, '127.0.0.1'); await new Promise((r) => other.once('listening', r))
  const third = new Service({ app }); open.push(third); third.hello({ port: other.address().port }); const { text } = await third.event('fatal', undefined, 20000); assert.match(text, SENTENCE); assert.match(text, /another program/); assert.equal((await third.ended).code, 3)
  // held only for a moment, as by a service that is just ending: the new one waits and gets the same address
  const { port } = other.address(); setTimeout(() => other.close(), 900); assert.equal((await start({ hello: { port } })).port, port)
})

test('a hello that does not fit is refused', async () => {
  const wrong = [{ v: 2 }, { token: 'abc' }, { token: 5 }, { token: 'A'.repeat(64) }, { port: -1 }, { port: '80' }, { port: 70000 }, { data: 'relative' }, { data: null }]
  await Promise.all((WINE ? wrong.slice(0, 2) : wrong).map(async (o) => { const s = new Service({ app }); open.push(s); s.send({ op: 'hello', v: 1, token: 'ab'.repeat(32), port: 0, data: native(s.data), files: null, restarted: 0, ...o }); const { text } = await s.event('fatal', undefined, 20000); assert.match(text, SENTENCE); assert.equal((await s.ended).code, 2, JSON.stringify(o)); assert.equal(s.events.length, 1) }))
  const early = new Service({ app }); open.push(early); early.send({ op: 'quit' }); assert.equal((await early.ended).code, 0)
})

test('strange lines from the launcher do not disturb', async () => {
  const s = new Service({ app }); open.push(s); const { stdin } = s.child
  stdin.write('\n\r\nnot json\n[]\nnull\n5\n{"op":"constructor"}\n{"op":"__proto__"}\n{"op":"files","result":{"state":"done"}}\n{"op":"emergency"}\n' + 'x'.repeat(70000) + '\n')
  const hello = Buffer.from(JSON.stringify({ op: 'hello', v: 1, token: s.token, port: 0, data: native(s.data), files: { state: 'checking', ok: false, text: 'Prüfe Dateien … 3 of 41' }, restarted: 0 }) + '\r\n')
  for (let i = 0; i < hello.length; i += 7) { stdin.write(hello.subarray(i, i + 7)); if (i % 70 === 0) await wait(1) }          // also cut in the middle of a letter
  s.port = (await s.event('ready', undefined, 20000)).port; assert.equal((await s.state()).files.text, 'Prüfe Dateien … 3 of 41')
  stdin.write('{"op":"files","result":' + '9'.repeat(100000) + '}\n'); s.hello({ port: 1 }); stdin.write('{"op":"files"}\n{"op":"files","result":null}\n{"op":"files","result":"x"}\n{"op":"dance"}\n'); s.send({ op: 'files', result: { state: 'repairing', text: 'Repairing' } })
  await until('the last line was read', async () => (await s.state()).files.text === 'Repairing'); assert.equal(s.exit, null); assert.equal(s.events.filter((e) => e.ev !== 'status').length, 1)
  const notes = s.log.split('\n').filter((l) => /message of the launcher/.test(l)); assert.ok(notes.length >= 3 && notes.length <= 12, notes.length + ' lines in the log')
})

test('results of the file check: shown, and a repaired solver is usable again', async () => {
  let exe, page; const own = programFolder((a) => { withFakePlatform(a); exe = path.join(a, 'solver', WINE ? 'mwcli.exe' : 'mwcli'); page = path.join(a, 'ui/charts.js') }); for (const f of [exe, page]) fs.renameSync(f, f + '.away')
  const row = async (id) => (await s.state()).diagnostics.find((d) => d.id === id), s = await start({ app: own, solver: false }); await until('missing', async () => (await s.state()).solver.status === 'missing')
  assert.equal((await row('solver')).action, 'repair-files'); assert.equal((await row('files')).status, 'ok'); const refused = await s.post('/api/session/start', { config: FAST }); assert.equal(refused.status, 409); assert.match(refused.json.message, SENTENCE)
  const files = (o) => { s.send({ op: 'files', result: { state: 'done', ok: true, count: 41, at: Date.now(), restored: [], problems: [], antivirus: false, text: 'x', ...o } }) }
  await s.good('/api/files/repair'); await s.event('request', (e) => e.what === 'repair-files'); files({ state: 'repairing', ok: false, text: 'Repairing file 3 of 41.' }); await until('progress', async () => (await row('files')).status === 'running'); assert.equal((await row('files')).text, 'Repairing file 3 of 41.')
  assert.equal((await s.get('/charts.js')).status, 404); for (const f of [exe, page]) fs.renameSync(f + '.away', f); files({ restored: ['app/solver/mwcli.exe'], text: 'One file was repaired.' }); await until('ready', async () => (await s.state()).solver.status === 'ready', 20000)
  assert.equal((await row('files')).text, 'One file was repaired.'); assert.equal((await row('solver')).status, 'ok'); assert.deepEqual((await s.state()).files.restored, ['app/solver/mwcli.exe']); assert.equal((await s.get('/charts.js')).status, 200); await play(s); await s.good('/api/session/stop')
  // Only a result, without progress before it, must be enough too.
  fs.renameSync(exe, exe + '.away'); files({ ok: false, antivirus: true, text: 'Windows Security removed a file.' }); await until('missing again', async () => (await s.state()).solver.status === 'missing'); assert.equal((await row('files')).action, 'open-windows-security')
  fs.renameSync(exe + '.away', exe); files({ at: Date.now() + 5 }); await until('ready again', async () => (await s.state()).solver.status === 'ready', 20000)
})

test('what only the launcher can do is asked of it', async () => {
  const s = await start()
  for (const [where, body, what] of [['/api/files/check', {}, 'check-files'], ['/api/files/repair', {}, 'repair-files'], ['/api/diagnostics/run', {}, 'check-files'], ['/api/open', { what: 'logs' }, 'open-logs'], ['/api/open', { what: 'reports' }, 'open-reports'], ['/api/open', { what: 'manual' }, 'open-manual'], ['/api/open', { what: 'windows-security' }, 'open-windows-security'], ['/api/exit', {}, 'exit']]) {
    const count = s.events.length; assert.deepEqual(await s.good(where, body), { ok: true }); await until(what, () => s.events.slice(count).some((e) => e.ev === 'request' && e.what === what))
  }
  const count = s.events.filter((e) => e.ev === 'request').length
  for (const what of ['C:\\Windows', 'toString', '', null, ['logs']]) { assert.equal((await s.post('/api/open', { what })).status, 400); assert.equal((await s.post('/api/check/run', { length: what })).status, 400) }
  await wait(300); assert.equal(s.events.filter((e) => e.ev === 'request').length, count); assert.equal(s.exit, null, 'the launcher decides when to end')
})

// ---- the dashboard

/** The fields of section 6 of the specification, and the standard settings of section 4.3. */
const STANDARD = { tables: 4, mode: 'practice', seats: 8, stackBB: 25, stacks: null, speed: 'normal', ante: 'each', blinds: 'fixed', levelHands: 8, levels: null, payouts: 'winner', prizes: null, straddle: false, rake: 0, rakeCap: 0, refill: 'broke', you: false, solver: '5.41', adapt: 'normal', adaptZ: 1.5, adaptLeast: 12, players: null, stage: null, seed: null }, CONFIG = Object.keys(STANDARD).sort().join()
const SHAPE = {
  '': 'app,check,diagnostics,files,graphics,library,ok,performance,platform,rev,saves,session,settings,solver,study,tables,time,v', app: 'build,hotkey,launcher,milestone,name,version', session: 'audited,can,config,id,p50,playedMs,reason,startedAt,state,step,text,totals,waits',
  'session.can': 'emergency,pause,reset,resume,start,stop', 'session.totals': 'confirmed,decisions,hands,late,refused,retries,tournaments', 'session.config': CONFIG, solver: 'build,busy,queued,slots,status,study,text,version',
  performance: 'cpu,gpu,latency,memory,series', 'performance.cpu': 'name,percent,threads', 'performance.memory': 'appMB,percent,totalMB,usedMB', 'performance.latency': 'count,last,late,lighter,limit,max,over,p50,p95', 'performance.series': 'cpu,everyMs,gpu,memory,p50,p95',
  'tables.0': 'actions,actor,ante,anteType,bb,board,cash,dealer,decision,habits,hand,held,id,pot,result,review,revision,sb,seats,stats,status,straddle,street,text,tournament,turn,you', 'tables.0.seats.0': 'allIn,bet,cards,folded,last,out,position,seat,stack,total', check: 'length,progress,result,state,text,unfinished', 'diagnostics.0': 'action,fix,id,label,status,text', graphics: 'result,status,text,waits', study: 'status,text,url', 'tables.0.habits': 'hands,used', settings: 'last,notice,profiles,showCards', 'settings.last': CONFIG,
}

test('playing through the interface of the dashboard', async () => {
  const s = await start(), stream = await s.stream(); assert.deepEqual(stream.states[0].settings.last, STANDARD)
  for (const [body, status, code] of [[{}, 400, 'bad-request'], [{ config: { ...FAST, tables: 11 } }, 409, 'bad-setting'], [{ config: 'x' }, 409, 'bad-setting'], [{ config: { ...FAST, stackBB: 'many' } }, 409, 'bad-setting']]) { const r = await s.post('/api/session/start', body); assert.equal(r.status, status); assert.equal(r.json.code, code); assert.match(r.json.message, SENTENCE) }
  for (const what of ['pause', 'resume', 'stop', 'reset']) { const r = await s.post('/api/session/' + what); assert.equal(r.status, 409, what); assert.match(r.json.message, SENTENCE) }
  assert.deepEqual(await s.good('/api/session/start', { config: { ...FAST, seed: null } }), { ok: true }); const v = await stream.when('running', (x) => x.session.state === 'running' && x.tables[1].decision, 20000)
  for (const [where, keys] of Object.entries(SHAPE)) assert.equal(Object.keys(where ? where.split('.').reduce((x, k) => x[k], v) : v).sort().join(), keys, where || 'state'); assert.equal(v.v, 1); assert.ok(Math.abs(v.time - Date.now()) < 5000); assert.equal(v.app.launcher, true)
  for (const key of ['id', 'seat', 'position', 'street', 'cards', 'board', 'type', 'amount', 'paid', 'allIn', 'ms', 'tries', 'lastMs', 'solverMs', 'waitMs', 'samples', 'exact', 'close', 'evUnit', 'ev', 'mode', 'learned', 'choices', 'assumed', 'method', 'gap', 'adapted']) assert.ok(v.tables[1].decision[key] !== undefined, 'decision.' + key)
  assert.deepEqual(v.settings.last, { ...STANDARD, ...FAST, seed: null }, 'the random seed is not kept as a wish'); assert.ok(v.session.config.seed > 0)
  assert.equal((await s.post('/api/session/start', { config: FAST })).status, 409); await s.good('/api/session/speed', { speed: 'fast' }); assert.equal((await s.state()).settings.last.speed, 'fast'); assert.equal((await s.post('/api/session/speed', { speed: 'warp' })).status, 409); await s.good('/api/session/speed', { speed: 'max' })
  await s.good('/api/table/hold', { table: 2 }); let t = (await s.state()).tables; assert.equal(t[1].status, 'held'); const at = t.map((x) => x.stats.decisions); await until('table 1 goes on alone', async () => (await s.state()).tables[0].stats.decisions > at[0] + 3, 10000); t = (await s.state()).tables; assert.equal(t[1].stats.decisions, at[1])
  await s.good('/api/table/release', { table: 2 }); await until('table 2 goes on', async () => (await s.state()).tables[1].stats.decisions > at[1], 10000); for (const table of [0, 3, '1', null]) assert.equal((await s.post('/api/table/hold', { table })).status, 409, 'table ' + table)
  await s.good('/api/session/pause'); const p = await s.state(); await wait(500); const q = await s.state(); assert.equal(q.session.state, 'paused'); assert.equal(q.session.totals.decisions, p.session.totals.decisions); assert.equal(q.solver.busy, 0); await s.good('/api/session/resume'); await until('goes on', async () => (await s.state()).session.totals.decisions > p.session.totals.decisions, 10000)
  await until('a hand is over', async () => (await s.state()).session.totals.hands > 1, 20000); await s.good('/api/session/stop'); const end = await s.state(); assert.equal(end.session.totals.confirmed, end.session.totals.decisions); assert.equal(end.performance.latency.count, end.session.totals.decisions)
  // history and downloads
  const all = (await s.get('/api/history?limit=1000')).json, one = (await s.get('/api/history?table=1&limit=5')).json; assert.equal(all.decisions.length, end.session.totals.decisions); assert.equal(all.hands.length, end.session.totals.hands); assert.ok(all.stats.byPosition.length && all.stats.bySeat.length)
  assert.equal(one.decisions.length, 5); assert.ok(one.decisions.every((d) => d.table === 1)); assert.ok(all.decisions[0].time >= all.decisions.at(-1).time, 'newest first'); assert.equal((await s.get('/api/history')).status, 200)
  for (const bad of ['table=11', 'table=0', 'table=x', 'limit=-1', 'limit=1e3', 'limit=100000']) assert.equal((await s.get('/api/history?' + bad)).status, 400, bad)
  const csv = await s.get('/api/export/decisions.csv'); assert.match(csv.headers['content-type'], /^text\/csv/); assert.match(csv.headers['content-disposition'], /^attachment; filename="EightMax-decisions-[\d-]+\.csv"$/); assert.equal(csv.text.trim().split('\r\n').length, end.session.totals.decisions + 1)
  const json = await s.get('/api/export/session.json'), saved = json.json; assert.match(json.headers['content-disposition'], /filename="EightMax-session-[\d-]+\.json"/); assert.equal(saved.decisions.length, end.session.totals.decisions); assert.equal(saved.app.build, build); assert.equal(saved.solver.version, '5.41'); assert.ok(saved.pc.logicalProcessors > 0)
  const { totals, playedMs, decisionTimes, audited } = saved.summary; assert.deepEqual([totals, playedMs, audited], [end.session.totals, end.session.playedMs, end.session.audited]); assert.equal(decisionTimes.count, end.session.totals.decisions); assert.equal(decisionTimes.p50, end.session.p50); assert.deepEqual([decisionTimes.over, decisionTimes.late], [saved.decisions.filter((d) => Math.round(d.ms) > 1500).length, totals.late]); assert.ok(saved.decisions.every((d) => d.tries >= 1 && d.lastMs <= 1500 && d.ms >= d.lastMs)); assert.equal(end.session.waits, null)
  await s.good('/api/settings', { showCards: false }); assert.equal((await s.state()).settings.showCards, false); assert.equal((await s.post('/api/settings', { showCards: 1 })).status, 400)
  s.send({ op: 'quit' }); await s.ended; const again = await start({ data: s.data }); assert.deepEqual((await again.state()).settings, { last: { ...STANDARD, ...FAST, seed: null, speed: 'max' }, showCards: false, profiles: [], notice: null })
  assert.ok((await again.state()).rev > end.rev, 'the numbers go on rising after a restart')
})

test('what is known about the players of a table', async () => {
  const s = await start(), ask = (x) => s.get('/api/table/habits' + x), none = await ask('?table=1'); await s.stream()      // without a page the tables stop after a few seconds
  assert.deepEqual([none.status, none.json.code], [409, 'no-table']); assert.match(none.json.message, SENTENCE)
  const config = { ...FAST, seats: 4, adapt: 'own', adaptZ: 0.5, adaptLeast: 2, players: ['solver', 'calls', 'shoves', 'solver'] }; await s.good('/api/session/start', { config }); await until('some hands', async () => { const v = await s.state(); await s.goOn(v); return v.tables.every((t) => t.habits.hands > 2) }, 120000, 100); await s.good('/api/session/pause')
  const { tables } = await s.state(); for (const { id, habits } of tables) {
    const { json } = await ask('?table=' + id); assert.deepEqual([json.ok, json.table, json.hands, json.z, json.least], [true, id, habits.hands, 0.5, 2]); assert.deepEqual(json.seats.filter((x) => x.used).map((x) => x.seat), habits.used)
    assert.deepEqual(json.seats.map((x) => [x.seat, Object.keys(x).sort().join(), Object.keys(x.traits).join()]), [0, 1, 2, 3].map((seat) => [seat, 'decisions,hands,loose,needed,position,seat,sure,traits,used', 'plays,raises,allin,folds,calls,size']))
  }
  for (const bad of ['', '?table=0', '?table=11', '?table=x', '?table=1.5']) assert.equal((await ask(bad)).status, 400, bad); assert.equal((await ask('?table=3')).status, 409)
  await s.good('/api/session/stop'); assert.equal((await ask('?table=1')).json.ok, true, 'also after the end'); await s.good('/api/session/start', { config: { ...config, adapt: 'off' } }); await until('plays', async () => { const v = await s.state(); await s.goOn(v); return v.session.totals.hands > 0 }, 60000, 100); assert.deepEqual((await ask('?table=1')).json, { ok: true, table: 1, hands: 0, z: null, least: null, seats: [] }); assert.equal((await s.state()).tables[0].habits, null)
})

test('"Test this PC" and the diagnostics through the dashboard', async () => {
  const s = await start(), stream = await s.stream(); assert.equal((await s.get('/api/check/report')).status, 404); assert.equal((await s.post('/api/check/run', { length: 'huge' })).status, 400); assert.equal((await s.post('/api/check/cancel')).status, 409)
  await s.good('/api/check/run', { length: 'quick' }); await stream.when('runs', (v) => v.check.state === 'running' && /playing 1 table/.test(v.check.text), 20000); await s.event('status', (e) => e.playing && e.state === 'idle' && /Step 2 of 7/.test(e.text))
  const v = await stream.when('its times are shown', (x) => x.performance.latency.count > 5, 10000); assert.equal(v.session.state, 'idle'); assert.equal(v.tables.length, 0); assert.match(v.session.waits, /^The test of this PC is running\. Wait .*cancel it first\.$/); assert.equal(v.session.can.start, false)
  const refused = await s.post('/api/session/start', { config: FAST }); assert.deepEqual([refused.json.code, refused.json.message], ['test-running', v.session.waits]); await s.good('/api/check/cancel'); const c = await stream.when('cancelled', (x) => x.check.state === 'cancelled'); assert.match(c.check.text, SENTENCE); await until('told', () => !s.events.at(-1).playing)
  await wait(200); assert.deepEqual(solvers(), []); assert.deepEqual(fs.readdirSync(path.join(s.data, 'reports')), []); assert.deepEqual([(await s.state()).session.waits, (await s.state()).session.can.start], [null, true])
  await s.good('/api/diagnostics/run'); const d = await stream.when('checked', (x) => x.diagnostics.every((r) => r.status !== 'running'), 20000); for (const r of d.diagnostics) assert.equal(r.status, r.id === 'disk' || r.id === 'memory' ? r.status : 'ok', r.id + ': ' + r.text)
})

test('a paused session waits for the end of the PC test, and its download keeps its own numbers', async () => {
  const s = await start(), stream = await s.stream(); await play(s); await s.good('/api/session/pause'); const mine = (await s.state()).session, numbers = async () => (await s.get('/api/export/session.json')).json; const before = await numbers(); assert.equal(before.summary.decisionTimes.count, mine.totals.decisions)
  await s.good('/api/check/run', { length: 'quick' }); const v = await stream.when('the test has played', (x) => /playing/.test(x.check.text) && x.performance.latency.count > mine.totals.decisions + 5, 30000)
  assert.deepEqual([v.session.state, v.session.can.resume, v.session.can.stop, typeof v.session.waits], ['paused', false, true, 'string']); assert.equal((await s.post('/api/session/resume')).json.message, v.session.waits)
  assert.deepEqual((await numbers()).summary, before.summary, 'saved while the test plays'); await s.good('/api/check/cancel'); await s.good('/api/session/resume'); await until('goes on', async () => (await s.state()).session.totals.decisions > mine.totals.decisions + 3, 10000)
  await s.good('/api/session/emergency'); const { totals } = (await s.state()).session; await s.good('/api/session/reset'); assert.deepEqual((await numbers()).summary.totals, totals, 'also after Reset')
})

test('the solver is gone while tables play: the files are checked again, and later the page says what to press', async () => {
  let exe; const own = programFolder((a) => { withFakePlatform(a); exe = path.join(a, 'solver', WINE ? 'mwcli.exe' : 'mwcli') }), s = await start({ app: own }), stream = await s.stream(), asked = () => s.events.filter((e) => e.ev === 'request').map((e) => e.what)
  const files = (o) => s.send({ op: 'files', result: { state: 'done', ok: true, count: 41, at: Date.now(), restored: [], problems: [], antivirus: false, text: 'x', ...o } })
  await play(s, { speed: 'fast' }); assert.deepEqual(asked(), []); await until('taken away', () => { try { fs.renameSync(exe, exe + '.away'); return true } catch { return false } })      // Windows does not give a program away while it runs
  const v = await stream.when('paused', (x) => x.session.state === 'paused', 10000); assert.equal(v.session.reason.code, 'solver-missing'); await until('asked', () => asked().length); files({ ok: false, antivirus: true, text: 'Windows Security removed a file.' })
  await stream.when('told', (x) => x.diagnostics.find((d) => d.id === 'files').status === 'fail'); await wait(500); assert.deepEqual(asked(), ['check-files'], 'asked once'); assert.equal((await s.post('/api/session/resume')).json.code, 'solver-missing')
  fs.renameSync(exe + '.away', exe); files({ restored: ['x'] }); const again = await stream.when('ready again', (x) => x.session.reason && x.session.reason.code === 'ready-again', 20000); assert.equal(again.session.state, 'paused'); assert.match(again.session.reason.text, /Press Resume/); assert.equal(again.session.can.resume, true)
  await s.good('/api/session/resume'); await until('plays', async () => (await s.state()).session.totals.decisions > v.session.totals.decisions, 10000); assert.deepEqual(asked(), ['check-files'])
})

test('the solver is taken away right after the files were found complete: they are checked again', async () => {
  let exe; const own = programFolder((a) => { withFakePlatform(a); exe = path.join(a, 'solver', WINE ? 'mwcli.exe' : 'mwcli'); fs.renameSync(exe, exe + '.away') }), s = await start({ app: own, solver: false }), asked = () => s.events.filter((e) => e.ev === 'request').map((e) => e.what)
  const v = await until('its state is known', async () => { const x = await s.state(); return x.solver.status === 'missing' && x }, 10000); assert.equal(v.session.can.start, false); await until('asked', () => asked().length); await wait(700); assert.deepEqual(asked(), ['check-files'], 'asked once')
  // the launcher finds it, brings it back and says so; later it is taken away again: a new question
  const files = (o) => s.send({ op: 'files', result: { state: 'done', ok: true, count: 41, at: Date.now(), restored: [], problems: [], antivirus: false, text: 'x', ...o } })
  files({ ok: false, antivirus: true, text: 'Windows Security removed a file.' }); await wait(300); assert.deepEqual(asked(), ['check-files']); fs.renameSync(exe + '.away', exe); files({ restored: ['x'] }); await until('ready', async () => (await s.state()).solver.status === 'ready', 20000)
  await play(s, { speed: 'fast' }); await until('taken away', () => { try { fs.renameSync(exe, exe + '.away'); return true } catch { return false } }); await until('asked again', () => asked().length === 2, 10000); await wait(300); assert.deepEqual(asked(), ['check-files', 'check-files'])
  // brought back once more: right after the repair nothing is asked, because it is there. Another file that is not in order does not matter.
  files({ ok: false, antivirus: true, text: 'Windows Security removed a file.' }); await wait(300); fs.renameSync(exe + '.away', exe); files({ restored: ['x'] }); await until('ready', async () => (await s.state()).solver.status === 'ready', 20000); await wait(500); assert.equal(asked().length, 2, 'a repair that holds needs no second look')
  files({ ok: false, problems: [{ path: 'manual.pdf', problem: 'missing', text: 'The manual is missing.' }], text: 'x' }); await wait(1500); assert.equal(asked().length, 2); await s.good('/api/session/stop').catch(() => {})
  await play(s, { speed: 'fast' }); await until('taken away', () => { try { fs.renameSync(exe, exe + '.away'); return true } catch { return false } }); await until('asked a third time', () => asked().length === 3, 10000)
  // the repair does not last: gone again before the solver was ever ready
  files({ restored: ['x'] }); await until('asked a fourth time', () => asked().length === 4, 20000); files({ ok: false, antivirus: true, problems: [{ path: 'app/solver/' + path.basename(exe), problem: 'missing', text: 'The solver is missing.' }], text: 'x' }); await wait(1500); assert.equal(asked().length, 4, 'now it is known')
})

test('what the solver has learned is in files beside it: when the one that is used goes away the files are checked again, and repaired it plays on', async () => {
  let file, other; const own = programFolder((a) => { withFakePlatform(a); file = path.join(a, 'solver', 'live541.dat'); other = path.join(a, 'solver', 'live540.dat') }), s = await start({ app: own }), stream = await s.stream(), asked = () => s.events.filter((e) => e.ev === 'request').map((e) => e.what), its = [{ path: 'app/solver/live541.dat', problem: 'missing', text: 'A file is missing.' }]
  const files = (o) => s.send({ op: 'files', result: { state: 'done', ok: true, count: 41, at: Date.now(), restored: [], problems: [], antivirus: false, text: 'x', ...o } }), solver = async () => (await s.state()).diagnostics.find((d) => d.id === 'solver')
  await play(s, { speed: 'fast' }); await until('taken away', () => { try { fs.renameSync(file, file + '.away'); return true } catch { return false } }); const v = await stream.when('paused', (x) => x.session.state === 'paused', 10000); assert.equal(v.session.reason.code, 'solver-missing'); assert.match(v.session.reason.text, /part of the solver is missing.*Repair files/)
  await until('asked', () => asked().length); files({ ok: false, problems: its, text: 'One file is missing.' }); await until('looked at', async () => (await solver()).action === 'repair-files' && (await s.state()).diagnostics.every((d) => d.status !== 'running'), 20000); await wait(300); assert.deepEqual(asked(), ['check-files'], 'known: it is not asked for again')
  fs.renameSync(file + '.away', file); files({ restored: [its[0].path], text: 'One file was repaired.' }); await stream.when('ready again', (x) => x.session.reason?.code === 'ready-again', 20000); assert.equal((await solver()).status, 'ok'); await s.good('/api/session/resume'); await until('plays', async () => (await s.state()).session.totals.decisions > v.session.totals.decisions + 3, 10000)
  // when the launcher already knows that this file is gone, it is not asked to look
  fs.renameSync(file, file + '.away'); const t = await start({ app: own, solver: false, hello: { files: { state: 'done', ok: false, count: 41, at: Date.now(), restored: [], problems: its, antivirus: false, text: 'One file is missing.' } } }); await until('missing', async () => (await t.state()).solver.status === 'missing', 20000); await until('all looked at', async () => (await t.state()).diagnostics.every((d) => d.status !== 'running'), 20000); await wait(300); assert.deepEqual(t.events.filter((e) => e.ev === 'request'), []); fs.renameSync(file + '.away', file)
  // damaged, but there: the program is not used either, whichever of the two files it is
  await s.good('/api/session/stop'); for (const f of [other, file]) {
    const good = fs.readFileSync(f), bad = Buffer.from(good); bad[1000] ^= 1; fs.writeFileSync(f, bad); await s.good('/api/diagnostics/run'); await until('noticed', async () => (await s.state()).solver.status === 'failed', 20000); const row = await solver(); assert.deepEqual([row.status, row.action], ['fail', 'repair-files']); assert.match(row.text, /missing or damaged/); assert.equal((await s.post('/api/session/start', { config: FAST })).json.code, 'solver-failed')
    fs.writeFileSync(f, good); await s.good('/api/diagnostics/run'); await until('ready', async () => (await s.state()).solver.status === 'ready', 20000)
  }
})

test('the user has the missing solver repaired: that is not followed by another check, which would hide what was repaired', async () => {
  // One of the checks is slow, so the checks after the first answer still run when the repair is reported.
  const slow = (a) => { const file = path.join(a, 'service/checks.js'), text = fs.readFileSync(file, 'utf8'), at = 'async checkDisk() {'; assert.equal(text.split(at).length, 2); fs.writeFileSync(file, text.replace(at, at + ' await delay(600);')) }
  let exe; const own = programFolder((a) => { withFakePlatform(a); slow(a); exe = path.join(a, 'solver', WINE ? 'mwcli.exe' : 'mwcli') }), s = await start({ app: own }), asked = () => s.events.filter((e) => e.ev === 'request').map((e) => e.what), its = 'app/solver/' + path.basename(exe)
  const files = (o) => s.send({ op: 'files', result: { state: 'done', ok: true, count: 41, at: Date.now(), restored: [], problems: [], antivirus: false, text: 'x', ...o } }), status = (x) => until('the solver is ' + x, async () => (await s.state()).solver.status === x, 20000)
  await status('ready'); await until('taken away', () => { try { fs.renameSync(exe, exe + '.away'); return true } catch { return false } })
  await s.good('/api/files/check'); files({ ok: false, problems: [{ path: its, problem: 'missing', text: 'The solver is missing.' }], text: 'x' }); await status('missing')
  fs.renameSync(exe + '.away', exe); await s.good('/api/files/repair'); files({ restored: [its] }); await status('ready'); await wait(1500); assert.deepEqual(asked(), ['check-files', 'repair-files'])
})

// A PC that has no time for a program: paging, an antivirus scan, the way into sleep. The page has pressed the button and waits.
test('a stop that is pressed while the service cannot run for 17 seconds is carried out afterwards', LINUX, async () => {
  const s = await start(), agent = new http.Agent({ keepAlive: true, maxSockets: 1 }), sockets = new Set()
  const ask = (method, where) => new Promise((resolve, reject) => { const r = http.request({ host: '127.0.0.1', port: s.port, path: where, method, agent, headers: { Authorization: 'Bearer ' + s.token } }, (a) => { let text = ''; a.on('data', (d) => { text += d }); a.on('end', () => resolve({ status: a.statusCode, json: JSON.parse(text) })) }); r.on('socket', (x) => sockets.add(x)); r.on('error', reject); r.end() })
  await play(s, { speed: 'fast', tables: 2 }); assert.match((await ask('GET', '/api/state')).json.session.state, /^(checking|running)$/)
  s.child.kill('SIGSTOP'); const answer = ask('POST', '/api/session/emergency'); answer.catch(() => {}); await wait(17000); s.child.kill('SIGCONT')
  assert.equal((await answer).status, 200); assert.equal(sockets.size, 1, 'on the connection that was already open'); const v = await s.state(); assert.equal(v.session.state, 'emergency'); agent.destroy()
})

test('whether the emergency key belongs to the program is shown', async () => {
  const s = await start(), stream = await s.stream(), row = (v) => v.diagnostics.find((d) => d.id === 'key'); assert.equal((await s.state()).app.hotkey, null); assert.equal(row(await s.state()), undefined)
  s.send({ op: 'hotkey', works: false }); const v = await stream.when('told', (x) => x.app.hotkey === false); assert.equal(row(v).status, 'warn'); assert.match(row(v).text, SENTENCE); assert.match(row(v).fix, SENTENCE)
  s.send({ op: 'hotkey', works: 'yes' }); s.send({ op: 'hotkey' }); s.send({ op: 'hotkey', works: true }); const w = await stream.when('works', (x) => x.app.hotkey === true); assert.equal(row(w), undefined)
})

// Windows needs some time to end a process, and refuses a second order in that time. Node tells that as an error of the child.
test('emergency stop while the solver processes are slow to end', LINUX, async () => {
  const slow = path.join(folder('preload'), 'slow.js'); fs.writeFileSync(slow, `const { ChildProcess } = require('node:child_process'), { kill } = ChildProcess.prototype
ChildProcess.prototype.kill = function (signal) {
  if (this._handle && !this._handle.slow) { const h = this._handle, real = h.kill.bind(h); let first = true; h.slow = true; h.kill = (s) => { if (!first) return -1; first = false; setTimeout(() => { try { real(s) } catch {} }, 40); return 0 } }
  return kill.call(this, signal)
}`)
  const s = await start({ env: { NODE_OPTIONS: '--require=' + slow } }), stream = await s.stream()
  for (let round = 0; round < 8; round++) {
    await s.good('/api/session/start', { config: { ...FAST, tables: 4 } }); await stream.when('the solver is busy', (v) => v.solver.busy >= 1 && v.session.totals.decisions > 5, 20000)
    if (round % 2) await s.good('/api/session/emergency'); else s.send({ op: 'emergency', source: 'hotkey' })
    const v = await stream.when('stopped', (x) => x.session.state === 'emergency', 2000); await until('all ended', async () => (await s.state()).solver.busy === 0, 2000); assert.deepEqual(solvers(), []); assert.equal((await s.state()).session.totals.decisions, v.session.totals.decisions); await s.good('/api/session/reset')
  }
  assert.equal(s.exit, null); assert.doesNotMatch(s.log, /RangeError|did not stop cleanly|Unexpected/)
})

test('Solver study through the dashboard', async () => {
  const s = await start(), stream = await s.stream(); await s.good('/api/study/start'); const v = await stream.when('running', (x) => x.study.status === 'running', 30000); assert.equal((await fetch(v.study.url)).status, 200)
  await s.good('/api/study/stop'); await stream.when('off', (x) => x.study.status === 'off'); await until('ended', () => !solvers().length, 2000); await assert.rejects(fetch(v.study.url))
})

// ---- without the launcher

test('development start: address, sentences, end', LINUX, async () => {
  const token = 'cd'.repeat(32), s = await start({ args: ['--data', path.join(folder('data'), 'new folder'), '--token', token], cwd: '/' }), v = await s.state(); assert.equal(v.app.launcher, false)
  await until('address', () => s.log.includes('Dashboard: http://127.0.0.1:' + s.port + '/#' + token)); assert.deepEqual(s.events.map((e) => e.ev), ['ready'], 'only the ready line on standard output')
  for (const [where, body] of [['/api/files/check'], ['/api/files/repair'], ['/api/open', { what: 'logs' }], ['/api/exit']]) { const r = await s.post(where, body); assert.equal(r.status, 409); assert.equal(r.json.code, 'no-launcher'); assert.match(r.json.message, /only available.*"EightMax Workbench\.exe"\.$/) }
  await play(s); s.child.kill('SIGTERM'); assert.equal((await s.ended).code, 0); assert.deepEqual(solvers(), [])
  for (const args of [[], ['--data'], ['--port', '1'], ['--data', 'x', '--port', '99999'], ['--data', 'x', '--token', 'abc'], ['--launcher', '--data', 'x'], ['--help']]) { const w = new Service({ app, args }); open.push(w); assert.equal((await w.ended).code, 2, args.join(' ')); assert.match(w.log, /EightMax Workbench\.exe/); assert.equal(w.events.length, 0) }
})

// Wine starts no program whose path has 260 characters or more. From 240 on the service uses the long form of Windows.
test('a program folder with special letters and a path of ' + (WINE ? 250 : 'more than 260') + ' characters', async () => {
  const name = "Grüße 'n % [x] ^ = !a! & more", rest = (WINE ? 250 : 290) - native(path.join(folder('tree'), name, 'app/solver/EightMax.exe')).length
  const s = await start({ app: programFolder(withFakePlatform, name + '/' + 'long '.repeat(50).slice(0, rest - 2) + 'x') }); assert.ok(native(path.join(s.app, 'solver/EightMax.exe')).length >= (WINE ? 246 : 270)); await s.stream()
  assert.equal((await s.get('/')).status, 200); await play(s); await s.good('/api/session/stop'); await s.good('/api/study/start'); await until('study', async () => (await s.state()).study.status === 'running', 20000)
})

test('a strange package.json in a folder above the program does no harm', async () => {
  for (const text of ['{ "name": "my-things", "type": "module" }', '']) {
    const inside = programFolder(withFakePlatform); fs.writeFileSync(path.join(inside, '../../package.json'), text); const s = await start({ app: inside }); assert.equal((await s.state()).session.state, 'idle')
  }
})

test('the log: time, no secrets, no private folder, no endless repetition', async () => {
  const s = await start(); await s.good('/api/study/start'); await until('study', async () => (await s.state()).study.status === 'running', 20000)
  for (let i = 0; i < 40; i++) s.child.stdin.write('nonsense ' + i + '\n')
  await until('read', () => /not understood/.test(s.log)); await play(s); await s.good('/api/session/stop'); s.child.stdin.end(); await s.ended
  const lines = s.log.split(/\r?\n/).filter((l) => l && !l.startsWith('relay:')); for (const l of lines) assert.match(l, /^(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d\.\d{3} {2}\S| {4})/)
  assert.ok(!s.log.includes(s.token)); assert.equal(lines.filter((l) => /not understood/.test(l)).length, 5); assert.ok(lines.length < 25, s.log); assert.ok(!s.log.includes(s.home))
  assert.equal(require(path.join(SERVICE, 'http.js')).BODY_LIMIT, 16384)
})
