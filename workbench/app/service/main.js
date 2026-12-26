// The service behind the dashboard. It puts the parts together, talks to the launcher (SPEC.md section 3), and makes
// sure that nothing plays on when the dashboard, the launcher or a part of the program is gone.
//   main.js --launcher                                        started by "EightMax Workbench.exe"
//   main.js --data <folder> [--port N] [--token <64 hex>]     development and tests
'use strict'
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto')

const APP = path.resolve(__dirname, '..')      // the program folder follows from this file, never from the current folder
const ALONE_MS = 4500, STATUS_GAP_MS = 250, LINE_LIMIT = 64 * 1024, CLOSE_MS = 1200, KEY_MS = 60000
const TOKEN = /^[0-9a-f]{64}$/

// ------------------------------------------------------------------ log: standard error, kept by the launcher in logs\service.log

const secrets = new Set(), repeated = new Map()

/** Removes secrets and the name of the user's folder from a text. */
function clean(text) {
  for (const s of secrets) for (const form of [s, encodeURIComponent(s), JSON.stringify(s).slice(1, -1), Buffer.from(s).toString('base64')]) text = text.replaceAll(form, '(hidden)')
  text = text.replace(/\bBearer\s+[^\s"',;]+/gi, 'Bearer (hidden)')
  const home = os.homedir()
  if (home.length > 3) for (const form of [home, home.replaceAll('\\', '\\\\'), home.replaceAll('\\', '/')]) text = text.replaceAll(form, '~')
  return text
}

/** One line with a time. Of lines that differ only in numbers, five a minute are written and the rest is counted. */
function log(text) {
  text = clean(String(text)).slice(0, 4000).trimEnd().replace(/\r?\n/g, os.EOL + '    ')
  const now = new Date(), two = (n, width = 2) => String(n).padStart(width, '0'), key = text.replace(/\d+/g, '#').slice(0, 200)
  const time = now.getFullYear() + '-' + two(now.getMonth() + 1) + '-' + two(now.getDate()) + ' ' + two(now.getHours()) + ':' + two(now.getMinutes()) + ':' + two(now.getSeconds()) + '.' + two(now.getMilliseconds(), 3) + '  '
  let same = repeated.get(key)
  if (!same || now - same.since > 60000) {
    if (same && same.count > 5) process.stderr.write(time + '(' + (same.count - 5) + ' more lines like the next one were left out)' + os.EOL)
    repeated.delete(key); repeated.set(key, same = { since: now, count: 0 })
    if (repeated.size > 200) repeated.delete(repeated.keys().next().value)
  }
  if (++same.count <= 5) process.stderr.write(time + text + os.EOL)
}

// ------------------------------------------------------------------ the end

const send = (message) => process.stdout.write(JSON.stringify(message) + '\n')
let service = null, leaving = false

/** Ends the process as soon as the files and the last lines are written. */
function leave(code, saved) {
  if (leaving) return
  leaving = true; process.exitCode = code
  const end = () => process.exit(code)
  setTimeout(end, 500)
  Promise.resolve(saved).then(() => process.stderr.write('', () => process.stdout.write('', end)))
}

function fatal(text, code = 1, saved) { log('Giving up: ' + text); send({ ev: 'fatal', text }); leave(code, saved) }

/** Something nobody expected: stop all play first, then tell, then end, so that the launcher can start the service again. */
function crash(error) {
  if (leaving) return
  let halted = '', saved
  try { if (service) { service.halt('a problem inside the program'); halted = 'All tables were stopped. '; saved = service.abandon() } } catch (e) { log('Stopping the tables failed: ' + (e && e.stack || e)) }
  log('Unexpected problem: ' + (error && error.stack || error))
  const damaged = !service && (error instanceof SyntaxError || (error && ['MODULE_NOT_FOUND', 'ENOENT'].includes(error.code)))
  fatal(damaged ? 'A part of the program is missing or damaged. Press "Check & repair".' : 'Something unexpected happened inside the program. ' + halted + 'Details are in the log folder.', 1, saved)
}
process.on('uncaughtException', crash)
process.on('unhandledRejection', crash)
for (const stream of [process.stdout, process.stderr]) stream.on('error', () => { if (service) service.close('nobody reads the messages any more'); else leave(1) })

// ------------------------------------------------------------------ the service

/** o: { token, port, data, files (result of the launcher or null), restarted, launcher: boolean } */
async function run(o) {
  const { UserError } = require('./errors.js'), { Dashboard, refusal } = require('./http.js'), { Settings } = require('./settings.js'), { Monitor } = require('./monitor.js')
  const { Diagnostics, PcTest, SolverCheck, stamp } = require('./checks.js'), { Study } = require('./study.js'), { Comparison } = require('./graphics.js')
  const { Solver } = require('./solver.js'), { History, nameOf } = require('./history.js'), { Session, defaults, validateConfig } = require('./session.js'), { Saves, isId } = require('./saves.js'), { Pace } = require('./pace.js'), { frames } = require('./replay.js')

  const info = JSON.parse(fs.readFileSync(path.join(APP, 'build.json'), 'utf8'))
  const app = { name: info.name, version: info.version, milestone: info.milestone, build: info.build }
  const folder = (name) => path.join(o.data, name)
  // Windows starts a program with a very long path only when the path is written in its long form.
  const program = (file) => { const full = path.join(APP, ...file.split('/')); return full.length < 240 ? full : path.toNamespacedPath(full) }
  for (const name of ['history', 'saves', 'reports']) try { fs.mkdirSync(folder(name), { recursive: true }) } catch (e) { log('The folder "' + name + '" could not be made: ' + e.code) }

  const solver = new Solver({ ...info.solver, exe: program(info.solver.file), data: info.solver.data.map((d) => ({ ...d, file: program(d.file) })), playing: () => playing(), log }), solverCheck = new SolverCheck(solver)
  const history = new History({ dir: folder('history'), build: info.build })
  // The bot platform has a list and files of its own: what it does belongs to no session of the simulator, which may only be paused.
  const platformHistory = new History({ dir: folder('history'), build: info.build })
  const pace = new Pace(), session = new Session({ solver, history, pace }), saves = new Saves({ dir: folder('saves'), log, take: () => session.saved(), busy: () => session.playing || session.state === 'paused', before: () => history.flush() })
  const settings = new Settings({ dir: o.data, defaults, validateConfig, log })
  const study = new Study({ exe: program(info.study.file), sha256: info.study.sha256, dir: o.data, log })
  const monitor = new Monitor({ latency: () => { const of = test.session || session; return { of, ...of.latency } }, log })
  // Measured as Solver study calculates: with its program and as many threads as it gets.
  const graphics = new Comparison({ exe: study.exe, sha256: study.sha256, threads: study.threads, cwd: o.data, dir: folder('reports'), nvidia: () => monitor.card?.name, log })
  const test = new PcTest({ Session, History, defaults, solver, solverCheck, monitor, study, graphics, dir: folder('reports'), app, log })
  let files = o.files, hotkey = null      // hotkey: does Ctrl+Alt+F12 belong to us? The launcher tells.
  const diagnostics = new Diagnostics({ solver, solverCheck, monitor, graphics, settings, history: { get problem() { return [history.problem || platformHistory.problem, saves.problem].filter(Boolean).join(' ') || null } }, data: o.data, files: () => files, hotkey: () => hotkey, launcher: o.launcher, restarted: o.restarted, log })
  const platform = loadPlatform({ solver, history: platformHistory, pace, UserError }), library = loadLibrary({ dir: folder('library'), solver, history, session, UserError })

  // ---- simulator, platform and test never play at the same time

  let connecting = false, closing = false
  const platformView = () => {
    try { return JSON.parse(JSON.stringify(platform.view()), (_, x) => (typeof x === 'string' ? clean(x) : x)) } catch (e) {
      log('The view of the platform failed: ' + (e && e.stack || e))
      return { ...NO_PLATFORM, text: 'Something went wrong in this part of the program. The simulator still works.' }
    }
  }
  const platformOn = () => connecting || platform.playing
  const playing = () => session.playing || test.running || platformOn()
  const TESTING = 'The test of this PC is running. Wait until it is finished, or cancel it first.'
  const COMPARING = 'Graphics card and processor are being compared. Wait until that is finished, or press "Stop the comparison" on the page "Check & repair" first.'
  const CONNECTED = 'A bot platform is connected. Press Disconnect on the page "Bot platforms" first: simulator and platform never play at the same time.'

  function onlyOne(who) {
    if (closing) throw new UserError('closing', 'The program is closing. Start "EightMax Workbench.exe" again to go on.')
    if (test.running) throw new UserError('test-running', TESTING)
    if (graphics.running) throw new UserError('comparing', COMPARING)
    if (who !== 'platform' && platformOn()) throw new UserError('platform-connected', CONNECTED)
    if (who !== 'session' && session.playing) throw new UserError('session-playing', 'Tables are playing in the simulator. Press Pause or Stop there first.')
    if (session.state === 'emergency') throw new UserError('emergency', 'The emergency stop is still active. Press Reset first.')
  }

  /** Graphics card and processor are only compared while nothing else calculates: that would make the measured times wrong, and Solver study uses the same card. */
  function mayCompare() {
    onlyOne('graphics')
    if (['starting', 'running'].includes(study.view().status)) throw new UserError('study-running', 'Solver study is open, and it uses the graphics card and the processor too. Press "Close the study" on the page "Solver study" first.')
    if (libraryView()?.job) throw new UserError('library-busy', 'The study library is calculating. Wait until it is finished, or cancel the calculation there first.')
  }
  /** What stands in the way, as the sentence of the refusal, or null. */
  const refused = (may) => { try { may(); return null } catch (e) { if (e instanceof UserError) return e.message; throw e } }

  /** Emergency stop of everything that plays. Never refuses. */
  function halt(source) {
    const parts = [() => session.emergency(source), () => platform.emergency(), () => test.cancel('The emergency stop ended the test. No report was saved.'), () => { ended(graphics.stop('The emergency stop ended the comparison, so it has no result.')) }, () => { ended(library.halt()) }, () => solver.killAll()]
    for (const stop of parts) try { stop() } catch (e) { log('A part did not stop cleanly: ' + (e && e.stack || e)) }
  }

  /** A part that needs a moment to end. A failure is told in the log, it must not stop anything else. */
  const ended = (work) => Promise.resolve(work).catch((e) => log('A part did not end cleanly: ' + (e && e.stack || e)))

  // ---- the dashboard

  const libraryView = () => { try { return library.view() } catch (e) { log('The view of the study library failed: ' + (e && e.stack || e)); return NO_LIBRARY } }
  let rev = Date.now()                 // goes on rising after a restart of the service, so an open page never takes a new state for an old one
  function state() {
    const view = session.view(), waits = test.running ? TESTING : graphics.running ? COMPARING : platformOn() ? CONNECTED : null      // why the simulator cannot start or go on now
    if (waits) Object.assign(view.session.can, { start: false, resume: false })
    return { v: 1, rev: ++rev, time: Date.now(), app: { ...app, launcher: o.launcher, hotkey }, session: { ...view.session, waits }, solver: solver.status(), performance: monitor.view(), tables: view.tables,
      platform: platformView(), check: test.view(), diagnostics: diagnostics.view(), files, study: study.view(), graphics: { ...graphics.view(), waits: refused(mayCompare) }, library: libraryView(), settings: settings.view(), saves: saves.count }
  }

  /** What only the launcher can do: open folders, check files, end the app. */
  function ask(what) {
    if (!o.launcher) throw new UserError('no-launcher', 'This is only available when the program was started with "EightMax Workbench.exe".')
    send({ ev: 'request', what })
  }
  const OPEN = { logs: 'open-logs', reports: 'open-reports', manual: 'open-manual', 'windows-security': 'open-windows-security' }

  // The key itself is kept only as long as something could still repeat it: a minute after its last use.
  let keyUses = 0, keyUsedAt = 0
  /** People copy more than the key: quotation marks, "Bearer", "Authorization:", characters that nobody sees. */
  const bareKey = (text) => { for (let before = null; before !== text;) { before = text; text = text.replace(/[\u200b-\u200d\u2060]/g, '').trim().replace(/^(["'`])(.*)\1$/s, '$2').replace(/^(authorization\s*:|bearer\s)/i, '') } return text }
  async function withKey(key, use) {
    if (typeof key !== 'string' || !/^[\x21-\x7e]{8,500}$/.test(key = bareKey(key))) throw refusal(400, 'bad-key', 'Paste the whole key that the platform gave you for your bot.')
    secrets.add(key); keyUses++
    try {
      const { ok, text } = await use(key) || {}
      if (ok === false) throw new UserError('not-accepted', text)
      return { text: clean(text || 'Done.') }
    } catch (e) {
      if (e instanceof UserError) throw new UserError(e.code, clean(e.message))
      log('The platform part failed: ' + (e && e.stack || e))
      throw new UserError('platform', 'The connection did not work. Check your internet connection and try again.')
    } finally { keyUses--; keyUsedAt = performance.now() }
  }

  // ---- what a request may contain

  const wrong = () => refusal(400, 'bad-request', 'The program did not understand this request. Reload the page and try again.')
  const whole = (x, least, most) => { if (!Number.isInteger(x) || x < least || x > most) throw wrong(); return x }
  /** A number that stands in the address of a request. otherwise: what it is when it is left out; without that it is needed. */
  const number = (query, name, least, most, otherwise) => {
    const text = query.get(name) || ''
    if (!text && otherwise !== undefined) return otherwise
    if (!/^\d{1,9}$/.test(text)) throw wrong()
    return whole(Number(text), least, most)
  }
  const TABLES = 10, MANY = 1e9
  const turn = ({ table, hand, revision }) => ({ table: whole(table, 1, TABLES), hand: whole(hand, 1, MANY), revision: whole(revision, 0, MANY) })
  const settingsIn = (config) => { if (config === undefined) throw refusal(400, 'bad-request', 'The table settings are missing. Reload the page and try again.'); return config }
  const saveId = (id) => { if (!isId(id)) throw wrong(); return id }
  const sessionIn = (query) => { const id = query.get('session') || 'current'; if (!/^[\w-]{1,64}$/.test(id)) throw wrong(); return id }
  /** The records of the simulator, or with ?source=platform those of the bot platform. */
  const recorded = (query) => {
    const source = query.get('source') || 'simulator'
    if (!['simulator', 'platform'].includes(source)) throw wrong()
    return source === 'platform' ? platformHistory : history
  }
  const today = () => stamp(Date.now()).slice(0, 16).replace(/\D/g, '-')
  const download = (name, type, data) => ({ download: { name, type: type + '; charset=utf-8', data } })
  const routes = {
    ...library.routes,                   // all of them begin with /api/library, so none can take the place of one of these
    'POST /api/session/start': ({ config }) => {
      onlyOne('session')
      const wanted = validateConfig(settingsIn(config))
      session.start(wanted); saves.begin(nameOf(session.view().session)); settings.update({ last: wanted })
    },
    'POST /api/session/pause': () => session.pause(),
    'POST /api/session/resume': () => { onlyOne('session'); session.resume() },
    'POST /api/session/stop': () => session.stop(),
    'POST /api/session/emergency': () => halt('dashboard'),
    'POST /api/session/reset': () => session.reset(),
    'POST /api/session/speed': ({ speed }) => { session.setSpeed(speed); settings.update({ speed }) },
    'POST /api/table/hold': ({ table }) => session.hold(table),
    'POST /api/table/release': ({ table }) => session.release(table),
    'POST /api/table/act': ({ type, amount = 0, ...at }) => {
      if (!['fold', 'check', 'call', 'raise'].includes(type)) throw wrong()
      session.act({ ...turn(at), type, amount: whole(amount, 0, MANY) })
    },
    'POST /api/table/hint': (at) => session.hint(turn(at)),
    'GET /api/table/habits': (query) => session.habits(number(query, 'table', 1, TABLES)),
    'GET /api/saves': async () => ({ saves: await saves.list() }),
    'POST /api/save/continue': async ({ id }) => {
      const saved = await saves.open(saveId(id))
      onlyOne('session')                 // not before: something else may have begun while the file was read
      session.start(saved.config, saved); saves.begin(id)
    },
    'POST /api/save/delete': ({ id }) => saves.delete(saveId(id)),
    'POST /api/profile/save': ({ name, config }) => settings.saveProfile(name, settingsIn(config)).finally(changed),
    'POST /api/profile/delete': ({ name }) => settings.deleteProfile(name).finally(changed),
    // Finished hands of all sessions, also those of the bot platform: it writes into the same folder.
    'GET /api/sessions': async () => ({ sessions: await history.sessions() }),
    'GET /api/hands': async (query) => {
      const found = await history.pastHands({ session: sessionIn(query), table: number(query, 'table', 1, TABLES, null), limit: number(query, 'limit', 1, 1000, 50), offset: number(query, 'offset', 0, MANY, 0) })
      if (!found) throw refusal(404, 'no-session', 'The hands of this session are not there any more. Choose another one.')
      return found
    },
    'GET /api/replay': async (query) => {
      const table = number(query, 'table', 1, TABLES, null), hand = number(query, 'hand', 1, MANY), found = await history.record({ session: sessionIn(query), table, hand })
      if (!found) throw refusal(404, 'no-hand', 'This hand is not there any more. Choose another one.')
      return { title: 'Table ' + table + ', hand ' + hand, frames: frames(found.hand, found.decisions, found.config?.seats), previous: found.previous, next: found.next }
    },
    'GET /api/history': (query) => {
      const table = number(query, 'table', 1, TABLES, null), limit = number(query, 'limit', 1, 1000, 100), from = recorded(query)
      return { decisions: from.recent({ table, limit }), hands: from.hands({ table, limit }), stats: from.seatStats() }
    },
    'GET /api/export/decisions.csv': (query) => download('EightMax-' + (recorded(query) === history ? '' : 'platform-') + 'decisions-' + today() + '.csv', 'text/csv', recorded(query).exportCsv()),
    'GET /api/export/session.json': (query) => {
      const { version, build } = solver.status(), { cpu, memory } = monitor.view(), from = recorded(query)
      return download('EightMax-' + (from === history ? 'session-' : 'platform-') + today() + '.json', 'application/json', JSON.stringify(from.exportJson({ app, solver: { version, build }, pc: { processor: cpu.name, logicalProcessors: cpu.threads, memoryMB: memory.totalMB } }, from === history ? session.summary() : null)))
    },
    'POST /api/check/run': ({ length, goOn }) => { onlyOne('test'); test.start(length, goOn === true) },
    'POST /api/check/cancel': () => { if (!test.running) throw new UserError('no-test', 'No test is running.'); test.cancel() },
    'POST /api/check/end': () => test.end(),
    'GET /api/check/report': async () => { const { file, data } = await test.report(); return download(file, 'application/json', data) },
    'POST /api/diagnostics/run': () => { if (o.launcher) ask('check-files'); diagnostics.run() },      // the program files are the first line of the same list
    'POST /api/files/check': () => ask('check-files'),
    'POST /api/files/repair': () => ask('repair-files'),
    'POST /api/open': ({ what }) => { if (typeof what !== 'string' || !Object.hasOwn(OPEN, what)) throw refusal(400, 'bad-request', 'The program does not know what to open. Reload the page and try again.'); ask(OPEN[what]) },
    'POST /api/study/start': () => { if (test.running || graphics.running) onlyOne('study'); study.start() },
    'POST /api/study/stop': () => { study.stop() },
    'POST /api/graphics/run': () => { mayCompare(); graphics.start() },
    'POST /api/graphics/stop': () => { graphics.stop() },
    'POST /api/platform/test': ({ key }) => withKey(key, (k) => platform.test(k)),
    'POST /api/platform/connect': ({ key }) => withKey(key, async (k) => {
      onlyOne('platform')
      if (platformOn()) throw new UserError('platform-connected', 'The program is already connected. Press Disconnect first.')
      connecting = true
      try { return await platform.connect(k) } finally { connecting = false; changed() }
    }),
    'POST /api/platform/disconnect': () => { platform.disconnect('You pressed Disconnect.') },
    'POST /api/settings': ({ showCards }) => { if (typeof showCards !== 'boolean') throw refusal(400, 'bad-request', 'The program did not understand this setting. Reload the page and try again.'); settings.update({ showCards }); changed() },
    'POST /api/exit': () => ask('exit'),
  }
  const begins = ['session/start', 'session/resume', 'table/release', 'table/act', 'save/continue', 'check/run', 'study/start', 'graphics/run', 'platform/test', 'platform/connect',
    ...['answer', 'node', 'compare', 'review', 'chart', 'import', 'training/start', 'training/answer', 'training/skip'].map((x) => 'library/' + x)].map((x) => '/api/' + x)
  // The study library may calculate beside everything else, but not beside a measurement of time.
  for (const [address, run] of Object.entries(library.routes)) if (begins.includes(address.split(' ')[1])) routes[address] = (asked, left) => { if (graphics.running) onlyOne('library'); return run(asked, left) }
  // A situation with ranges for eight players needs more room than a click; a text of 4 MB with hands is longer in a request, because every line break takes two signs there.
  const larger = (where) => where === '/api/library/import' ? 8 * 1024 * 1024 : where.startsWith('/api/library/') ? 64 * 1024 : undefined
  const dashboard = new Dashboard({ token: o.token, dir: path.join(APP, 'ui'), state, routes, begins, larger, log })

  // ---- the launcher

  let told = '', toldAt = -Infinity, telling = null
  function tell() {
    if (!o.launcher || telling || closing) return
    telling = setTimeout(() => {
      telling = null
      const { state: now, text } = session.view().session
      const line = JSON.stringify({ ev: 'status', state: now, text: test.running ? test.view().text : graphics.running ? 'Testing the graphics card' : platformOn() ? platformView().text : text, dashboards: dashboard.dashboards, playing: playing() || graphics.running })      // playing: the launcher keeps the PC awake
      if (line === told) return
      told = line; toldAt = performance.now(); process.stdout.write(line + '\n')
    }, Math.max(0, STATUS_GAP_MS - (performance.now() - toldAt)))
  }
  function changed() { dashboard.push(); tell() }
  for (const part of [session, settings, saves, study, graphics, test, diagnostics, platform, library]) if (part.on) part.on('change', changed)
  // A game is saved now and then while its tables play, and at once when they stop doing so for any reason. The last hand can be told after that.
  session.on('hand', () => { saves.touch(); if (!session.playing) saves.flush() })
  session.on('change', () => { if (!session.playing) saves.flush() })
  monitor.on('sample', () => dashboard.push())
  // The solver is gone, although the launcher had found its file: that is no longer true, so it looks again, once each time.
  const ours = [info.solver, ...info.solver.data].map(({ file }) => 'app/' + file)
  let looked = false, unsure = 0      // unsure: so many answers of the launcher came after which the solver was not looked at yet
  function lookAgain() {
    if (unsure) return
    const { status } = solver.status(), found = files && files.state === 'done' && !(files.problems || []).some((p) => ours.includes(p.path))
    if (status === 'ready') looked = false
    else if (!looked && ['missing', 'blocked'].includes(status) && o.launcher && found) { looked = true; ask('check-files') }
  }
  solver.on('status', lookAgain)
  dashboard.on('dashboards', tell)

  // ---- nobody watches

  let aloneSince = null
  dashboard.on('dashboards', (open) => { if (!open) aloneSince = performance.now() })
  const watch = setInterval(() => {
    if (keyUses || platformOn()) keyUsedAt = performance.now()
    else if (secrets.size > 1 && performance.now() - keyUsedAt > KEY_MS) for (const s of secrets) if (s !== o.token) secrets.delete(s)
    if (dashboard.dashboards || !(playing() || graphics.running)) { aloneSince = null; return }
    aloneSince ??= performance.now()
    if (performance.now() - aloneSince < ALONE_MS) return      // looked at 4 times a second, so play stops before the small window says after 5 s that it is paused
    aloneSince = null
    log('No dashboard is open any more. Play stops.')
    if (session.playing) session.pause('dashboard-closed', 'The dashboard was closed, so play was paused. Press Resume to go on.')
    if (platformOn()) platform.disconnect('The dashboard was closed, so the program left the platform.')
    test.cancel('The dashboard was closed, so the test was ended. No report was saved.')
    graphics.stop('The dashboard was closed, so the comparison was ended. It has no result.')
  }, 250)

  /** Stops play, ends the child programs, saves, and leaves within 2 seconds. */
  async function close(why, code = 0) {
    if (closing) return
    closing = true
    log('Closing: ' + why)
    const late = setTimeout(() => leave(code), CLOSE_MS), work = []
    clearInterval(watch); clearTimeout(telling)
    const steps = [() => { if (session.view().session.can.stop) session.stop('exit', 'The program was closed.') }, () => work.push(platform.disconnect('The program was closed.')), () => work.push(test.cancel('The program was closed. No report was saved.')), () => work.push(graphics.stop('The program was closed, so the comparison has no result.')), () => work.push(ended(library.close())), () => solver.killAll(),
      () => work.push(study.stop()), () => monitor.stop(), () => dashboard.close(), () => work.push(saves.flush()), () => work.push(history.flush(), platformHistory.flush()), () => work.push(settings.flush())]
    for (const step of steps) try { step() } catch (e) { log('Closing a part failed: ' + (e && e.stack || e)) }
    await Promise.allSettled(work)
    clearTimeout(late); leave(code)
  }

  service = {
    halt, close,
    /** After a crash: ends the other programs and saves what can be saved. */
    abandon() { study.stop(); monitor.stop(); return Promise.allSettled([saves.flush(), history.flush(), platformHistory.flush(), settings.flush(), library.close()]) },
    files(result) {
      const news = result.state === 'done' && !(files && files.state === 'done' && files.at === result.at)
      files = result; changed()
      if (!news) return
      if ((result.restored || []).length) looked = false      // a repair that does not last is a new case
      dashboard.listFiles()                           // a repaired page file or solver becomes usable again
      unsure++; diagnostics.runAgain().finally(() => { unsure--; lookAgain() })      // only then it is known whether the solver is there now
    },
    hotkey(works) { hotkey = works; changed() },
  }

  monitor.start()
  const port = await listen(dashboard, o.port)
  if (closing) return
  send({ ev: 'ready', v: 1, port, build: info.build })
  if (!o.launcher) process.stderr.write('Dashboard: http://127.0.0.1:' + port + '/#' + o.token + '\n')
  log(info.name + ' ' + info.version + ' build ' + info.build + ' is ready on port ' + port + (o.restarted ? ', restart number ' + o.restarted : ''))
  tell()
  diagnostics.run()
}

/** A fixed port can still be held for a moment by the service that just ended. */
async function listen(dashboard, port) {
  for (let tries = 1; ; tries++) {
    try { return await dashboard.listen(port) } catch (e) {
      if (e.code === 'EADDRINUSE' && tries < 10) { await new Promise((r) => setTimeout(r, 250)); continue }
      if (!port) throw e
      fatal('The program could not use its address on this PC again, because another program took it. Close EightMax Workbench completely, then start it again.', 3)
      return new Promise(() => {})
    }
  }
}

const NO_PLATFORM = { id: 'openpoker', name: 'Open Poker', verified: false, status: 'error', text: 'This part of the program could not be loaded. Press "Repair files". The simulator still works.', hands: 0, decisions: 0, confirmed: 0, table: null }

function loadPlatform({ solver, history, pace, UserError }) {
  try { const { OpenPoker } = require('./platforms/openpoker.js'); return new OpenPoker({ solver, history, pace }) } catch (e) {
    log('The platform part could not be loaded: ' + (e && e.stack || e))
    const refuse = async () => { throw new UserError('platform-broken', NO_PLATFORM.text) }
    return { playing: false, view: () => NO_PLATFORM, test: refuse, connect: refuse, disconnect() {}, emergency() {} }
  }
}

const NO_LIBRARY = { hands: 0, rev: 0, job: null, last: null, problem: 'The study library could not be loaded. Press "Repair files". The tables still work.' }

/** The study library is a part of its own (docs/design-6.14.md 3). Without it, or when it is damaged, everything else works. */
function loadLibrary(o) {
  const dir = path.join(__dirname, 'library'), none = { routes: {}, view: () => null, halt() {}, close() {} }
  if (!fs.existsSync(dir)) return none
  try { return require(path.join(dir, 'index.js')).createLibrary({ ...o, log }) } catch (e) { log('The study library could not be loaded: ' + (e && e.stack || e)); return { ...none, view: () => NO_LIBRARY } }
}

// ------------------------------------------------------------------ start

/** Whole lines from the launcher. A line that is too long is left out. */
function readLines(stream, onLine, onEnd) {
  let rest = '', skip = false
  stream.setEncoding('utf8')
  stream.on('data', (text) => {
    const lines = (rest + text).split('\n')
    rest = lines.pop()
    for (const line of lines) {
      if (skip || line.length > LINE_LIMIT) { skip = false; log('A message of the launcher was too long and was left out.') } else if (line.trim()) onLine(line)
    }
    if (rest.length > LINE_LIMIT) { rest = ''; skip = true }
  })
  for (const name of ['end', 'close', 'error']) stream.on(name, onEnd)
}

function withLauncher() {
  let started = false
  const orders = {
    hello(m) {
      if (started) return
      started = true
      const good = m.v === 1 && TOKEN.test(m.token) && Number.isInteger(m.port) && m.port >= 0 && m.port < 65536 && typeof m.data === 'string' && path.isAbsolute(m.data)
      if (!good) return fatal('The parts of the program do not fit together. Press "Check & repair", or install the program again.', 2)
      secrets.add(m.token)
      run({ token: m.token, port: m.port, data: m.data, files: m.files || null, restarted: Number(m.restarted) || 0, launcher: true }).catch(crash)
    },
    files(m) { if (service && m.result && typeof m.result === 'object') service.files(m.result) },
    hotkey(m) { if (service && typeof m.works === 'boolean') service.hotkey(m.works) },
    emergency(m) { if (service) service.halt(m.source === 'hotkey' ? 'hotkey' : 'launcher') },
    quit() { if (service) service.close('the launcher asked for it'); else leave(0) },
  }
  readLines(process.stdin, (line) => {
    let m = null
    try { m = JSON.parse(line) } catch { /* told below */ }
    if (m && Object.hasOwn(orders, m.op)) orders[m.op](m); else log('A message of the launcher was not understood.')
  }, () => { if (service) service.close('the launcher is gone'); else leave(0) })
}

function withoutLauncher(args) {
  const usage = (why) => { process.stderr.write(why + '\nThis part is started by "EightMax Workbench.exe". For development: node main.js --data <folder> [--port N] [--token <64 hex digits>]\n'); process.exit(2) }
  const o = { port: '0', token: crypto.randomBytes(32).toString('hex') }
  for (let i = 0; i < args.length; i += 2) {
    const name = args[i].slice(2)
    if (!['--data', '--port', '--token'].includes(args[i]) || args[i + 1] === undefined) usage('Not understood: ' + args[i])
    o[name] = args[i + 1]
  }
  if (!o.data) usage('The data folder is missing.')
  if (!/^\d{1,5}$/.test(o.port) || Number(o.port) > 65535) usage('The port must be a number from 0 to 65535.')
  if (!TOKEN.test(o.token)) usage('The token must have 64 hex digits.')
  secrets.add(o.token)
  for (const name of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(name, () => { if (service) service.close('stopped from outside'); else leave(0) })
  run({ token: o.token, port: Number(o.port), data: path.resolve(o.data), files: null, restarted: 0, launcher: false }).catch(crash)
}

const args = process.argv.slice(2)
if (args.length === 1 && args[0] === '--launcher') withLauncher(); else withoutLauncher(args)
