#!/usr/bin/env node
'use strict'
// Runs the test groups on a finished build, one after the other, and keeps what they print as evidence:
//   node tests/record.js --inputs <folder> --build <output of tools/build.sh> --evidence <folder> --work <empty folder> [part ...]
// Parts: solver core service library dashboard platform browser launcher package windows faults (without a name: these eleven), and
//        stability=<minutes>  ten tables with the real solver on Linux       windows-long=<minutes>  the same with the Windows files in Wine
//        endurance=<minutes>  the long run of ten tables on Linux (240 minutes for a milestone): everything a user or a bad day can do to the app is done
//                             to it, and every hand is checked afterwards     windows-endurance=<minutes>  the same with the Windows files in Wine
//                             After an interruption of any kind the same call goes on with it, so its folder in --work must be left alone
//        long-run             are the tools of these two right? wrong records, an app that is ill on purpose, a run that is ended by force
//        validation           the mathematical checks of solver 5.41 (tests/solver/validation.js); takes hours, a second call goes on with it
//        matches=<seconds>    the solvers 5.41, 5.40 and 5.39 against each other and against the same reference players, 72 matches, so many seconds for
//                             each (nothing to pass); a second call goes on with it. Also needs --old-source <folder source/native of EightMax-solver-5.39-source.zip>
//        update               the earlier Setup is installed and used, then this one over it, in Wine. Also needs --before <release folder of the earlier build>
//        style=<seconds>      how the three versions play in the app, four settings, so many seconds for each (nothing to pass)
//        matches-540=<seconds>, tuning-540=<seconds>     the measurements of release 6.13 for solver 5.40, as they were (also need --old-source)
// Many tests measure time: nothing else should run meanwhile. results.json gets one entry for each part, replaced when a
// part runs again. The folder names of this computer are replaced in everything that is kept.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawn, spawnSync } = require('node:child_process'), { createHash } = require('node:crypto')

const ROOT = path.resolve(__dirname, '..'), args = process.argv.slice(2), options = {}, parts = []
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) options[args[i].slice(2)] = path.resolve(args[++i] || ''); else parts.push(args[i])
const { inputs, build, evidence, work } = options
if (!inputs || !build || !evidence || !work) { console.error('node tests/record.js --inputs <folder> --build <folder> --evidence <folder> --work <folder> [part ...]'); process.exit(2) }

const LINUX = 'Linux ' + os.release().split('-')[0] + ', Node.js ' + process.version, WINE = 'Wine 9 on Linux, not Windows'
const names = [[work, '<work>'], [build, '<build>'], [inputs, '<inputs>'], [evidence, '<evidence>'], [ROOT, '<source>'], [os.tmpdir(), '<temp>'], [os.homedir(), '~']].sort((a, b) => b[0].length - a[0].length)
/** The same folders as a Linux program, a Windows program in Wine, or JSON writes them. */
const clean = (text) => names.reduce((t, [dir, name]) => ['Z:' + dir.replaceAll('/', '\\\\'), 'Z:' + dir.replaceAll('/', '\\'), dir].reduce((s, d) => s.replaceAll(d, name), t), text)
const keep = (file, text) => { const to = path.join(evidence, file); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, clean(text)) }
const json = (file) => JSON.parse(fs.readFileSync(file, 'utf8')), folder = (name) => { const dir = path.join(work, name); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); return dir }

/** One fingerprint over the parts of the app that are written here. It must be the same in the source and in the build. */
function fingerprint(app) {
  const files = ['engine', 'service', 'ui'].flatMap((d) => fs.readdirSync(path.join(app, d), { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.relative(app, path.join(e.parentPath, e.name)))).sort()
  return createHash('sha256').update(files.map((f) => f + ' ' + createHash('sha256').update(fs.readFileSync(path.join(app, f))).digest('hex') + '\n').join('')).digest('hex').slice(0, 16)
}

/** Runs a command to its end; resolves to { code, text } and shows only its last line. */
const run = (command, list, env = {}) => new Promise((resolve) => {
  const child = spawn(command, list, { cwd: ROOT, env: { ...process.env, EMW_INPUTS: inputs, ...env }, stdio: ['ignore', 'pipe', 'pipe'] }); let text = ''
  child.stdout.on('data', (d) => { text += d }); child.stderr.on('data', (d) => { text += d }); child.on('close', (code) => resolve({ code, text }))
})
const count = (text, word) => Number((new RegExp('^\\S+ ' + word + ' (\\d+)', 'm').exec(text) || [0, NaN])[1])

/** A group of files for "node --test". */
const group = (about, dir) => async (name) => {
  const files = fs.readdirSync(path.join(ROOT, 'tests', dir)).filter((f) => f.endsWith('.test.js')).map((f) => 'tests/' + dir + '/' + f)
  const { code, text } = await run(process.execPath, ['--test', '--test-reporter=spec', '--test-concurrency=2', ...files], { EMW_TEST_DIR: folder(name) }); keep(name + '.txt', text)
  return { about, where: LINUX, code, passed: count(text, 'pass'), total: count(text, 'tests'), skipped: count(text, 'skipped') }
}
/** The app as a folder that runs on Linux: the same files with the Linux builds of the solver. */
const linuxTree = () => { const dir = path.join(folder('linux'), 'program'), r = spawnSync(process.execPath, [path.join(ROOT, 'tools/tree.js'), 'linux', dir], { env: { ...process.env, EMW_INPUTS: inputs }, encoding: 'utf8' }); if (r.status !== 0) throw new Error(r.stderr); return path.join(dir, 'app') }

const PARTS = {
  solver: group('Live solvers 5.41 and 5.40: rules, games with a known solution, situations with a clear answer', 'solver'),
  core: group('Decisions, tables, session, history, solver connection', 'core'),
  service: group('Service, self-checks, settings, security of the connection', 'shell'),
  library: group('Study library: files on the disk, hands, marks, texts, ranges', 'library'),
  dashboard: group('Pages of the dashboard, most of them with a stand-in for the service', 'ui'),
  platform: group('Bot interface with a stand-in for the platform, not the real service', 'platforms'),
  async browser() {
    const { code, text } = await run(process.execPath, ['--test', '--test-reporter=spec', 'tests/system/browser.test.js'], { EMW_APP: linuxTree() }); keep('browser.txt', text)
    return { about: 'Dashboard with mouse and keyboard: real browser, real service, real solver', where: LINUX + ', Chromium', code, passed: count(text, 'pass'), total: count(text, 'tests'), skipped: count(text, 'skipped') }
  },
  async launcher() {
    const dir = folder('launcher'), { code, text } = await run(process.execPath, ['tests/launcher/run.js'], { EMW_WORK: dir, EMW_WINEPREFIX: path.join(work, 'wine-launcher') }); keep('launcher.txt', text); const { results } = json(path.join(dir, 'results.json'))
    return { about: 'Start program (launcher)', where: WINE, code, passed: results.filter((r) => r.ok).length, total: results.length, skipped: 0 }
  },
  async package() {
    const dir = folder('package'), { code, text } = await run('bash', ['tests/package/run.sh', '--inputs', inputs, '--build', build, '--work', dir]); let all = text; const sum = { passed: 0, failed: 0, skipped: 0 }
    for (const f of fs.readdirSync(dir).filter((f) => /^(tools|files|repeat|setup|upgrade|windows)\.log$/.test(f))) all += '\n===== ' + f + ' =====\n' + fs.readFileSync(path.join(dir, f), 'utf8')
    for (const m of text.matchAll(/: (\d+) passed, (\d+) failed, (\d+) skipped/g)) { sum.passed += +m[1]; sum.failed += +m[2]; sum.skipped += +m[3] }
    keep('package.txt', all); return { about: 'Build tools, release files, second build with the same bytes, Setup, update, uninstall', where: LINUX + '; Setup in ' + WINE, code, passed: sum.passed, total: sum.passed + sum.failed + sum.skipped, skipped: sum.skipped }
  },
  update,
  windows: (name) => windows(name, ['--pc-test'], 'The whole package from Setup to uninstall, ten tables, "Test this PC"'),
  'windows-long': (name, minutes) => windows(name, ['--seconds', String(minutes * 60)], 'The whole package, ten tables for ' + minutes + ' minutes'),
  async faults() {
    const file = path.join(folder('faults'), 'faults.json'), { code, text } = await run(process.execPath, ['tests/system/faults.js', '--out', file]); keep('faults.txt', text); keep('faults.json', fs.readFileSync(file, 'utf8')); const { noticed, of } = json(file)
    return { about: 'Deliberate faults in the core that a test noticed', where: LINUX, code, passed: noticed, total: of, skipped: 0 }
  },
  async style(name, seconds) {
    const file = path.join(folder('style'), 'style.json'), { code, text } = await run(process.execPath, ['tests/system/style.js', linuxTree(), String(seconds), file]); if (code) { keep('style.txt', text); return { about: 'How the solver plays', where: LINUX, code } }
    keep('style.json', fs.readFileSync(file, 'utf8')); return { about: 'How the solver plays: a measurement, nothing to pass', where: LINUX, code, hands: json(file).settings.map((s) => s.hands) }
  },
  /** Both write their file after every step and go on with what is missing, so their folder is never emptied here. */
  async validation(name) {
    const file = path.join(work, name, 'validation.json'); fs.mkdirSync(path.dirname(file), { recursive: true }); const { code, text } = await run(process.execPath, ['tests/solver/validation.js', path.join(inputs, 'linux/live541.dat'), path.join(inputs, 'linux/live540.dat'), file]); keep('validation.txt', text)
    if (fs.existsSync(file)) keep('validation.json', fs.readFileSync(file, 'utf8')); const parts = Object.values(fs.existsSync(file) ? json(file).parts : {}); return { about: 'Mathematical checks of solver 5.41', where: LINUX, code, passed: parts.filter((p) => p.ok).length, total: parts.length, skipped: 0 }
  },
  async matches(name, seconds) {
    // Played here, or on other computers: then matches.json comes from tests/solver/matches-read.js, and what that said stands in read.txt beside it.
    const file = path.join(work, name, 'matches.json'), read = path.join(work, name, 'read.txt'), afar = fs.existsSync(read); fs.mkdirSync(path.dirname(file), { recursive: true }); const { code, text } = await run(process.execPath, ['tests/solver/matches541.js', path.join(inputs, 'linux/live541.dat'), path.join(inputs, 'linux/live540.dat'), options['old-source'], String(seconds), file]); keep('matches.txt', (afar ? fs.readFileSync(read, 'utf8') + '\n' : '') + text)
    if (fs.existsSync(file)) keep('matches.json', fs.readFileSync(file, 'utf8')); return { about: 'Solver 5.41, 5.40 and 5.39 against each other and against reference players: a measurement, nothing to pass', where: afar ? 'Linux, rented computers of GitHub' : LINUX, code, matches: fs.existsSync(file) ? json(file).matches.length : 0 }
  },
  async 'matches-540'(name, seconds) {
    const file = path.join(folder(name), 'matches.json'), { code, text } = await run(process.execPath, ['tests/solver/matches.js', path.join(inputs, 'linux/live540.dat'), options['old-source'], String(seconds), file]); keep(name + '.txt', text)
    if (!code) keep(name + '.json', fs.readFileSync(file, 'utf8')); return { about: 'Solver 5.40 against 5.39 and simple players: a measurement, nothing to pass', where: LINUX, code }
  },
  async 'tuning-540'(name, seconds) {
    const file = path.join(folder(name), 'tuning.json'), { code, text } = await run(process.execPath, ['tests/solver/tuning.js', path.join(inputs, 'linux/live540.dat'), options['old-source'], String(seconds), file]); keep(name + '.txt', text)
    if (!code) keep(name + '.json', fs.readFileSync(file, 'utf8')); return { about: 'What the calculation at the table of solver 5.40 adds to its learned strategy: a measurement, nothing to pass', where: LINUX, code }
  },
  async stability(name, minutes) {
    const dir = folder('stability'), file = path.join(dir, 'result.json'), { code, text } = await run(process.execPath, ['tests/system/soak.js', linuxTree(), path.join(dir, 'data'), String(minutes), '10', file]); keep('stability.txt', text); keep('stability.json', fs.readFileSync(file, 'utf8')); const r = json(file)
    return { about: 'Long run, ten tables with the real solver', where: LINUX, code, minutes: r.minutes, tables: r.tables, hands: r.totals.hands, decisions: r.totals.decisions, over: r.decisionTimeMs.over, late: r.totals.late, problems: r.problems.length, decisionTimeMs: r.decisionTimeMs }
  },
  endurance: (name, minutes) => endurance(name, minutes, linuxTree, LINUX, ['--window']),
  'windows-endurance': (name, minutes) => endurance(name, minutes, () => path.join(build, 'program'), WINE),
  async 'long-run'(name) {
    const { code, text } = await run(process.execPath, ['--test', '--test-reporter=spec', '--test-concurrency=1', ...['audit', 'stability', 'stability-window', 'stability-run'].map((f) => 'tests/system/' + f + '.test.js')], { EMW_TEST_DIR: folder(name) }); keep(name + '.txt', text)
    return { about: 'The tools of the long run: wrong records, an app that is ill on purpose, a run that is ended by force', where: LINUX, code, passed: count(text, 'pass'), total: count(text, 'tests'), skipped: count(text, 'skipped') }
  },
}
/** The long run (tests/system/stability.js). Its folder is never emptied here: what was played before an interruption counts. */
async function endurance(name, minutes, program, where, more = []) {
  const dir = path.join(work, name), begun = fs.existsSync(path.join(dir, 'plan.json')), its = path.join(dir, 'program'), app = path.join(its, 'app')
  if (begun && fingerprint(fs.existsSync(app) ? app : its) !== fingerprint(path.join(ROOT, 'app'))) throw new Error('The run in ' + dir + ' was begun with another state of the app. Empty this folder to begin a new one.')
  const { code, text } = await run(process.execPath, ['tests/system/stability.js', ...(begun ? [dir, '--continue'] : [program(), dir, '--minutes', String(minutes), ...more])]); keep(name + '.log.txt', text)
  const r = fs.existsSync(path.join(dir, 'result.json')) ? json(path.join(dir, 'result.json')) : null; if (!r || !(r.complete || r.gaveUp)) throw new Error('The long run is not finished' + (r ? ', ' + r.playedMinutes + ' of ' + r.plannedMinutes + ' minutes are played' : ': ' + text.trim().split('\n').at(-1)) + '. The same call goes on with it.')
  keep(name + '.json', fs.readFileSync(path.join(dir, 'result.json'), 'utf8')); keep(name + '.txt', fs.readFileSync(path.join(dir, 'result.txt'), 'utf8')); keep(name + '.journal.jsonl', fs.readFileSync(path.join(dir, 'journal.jsonl'), 'utf8'))
  return { about: 'Long run, ' + r.tables + (r.tables === 1 ? ' table: ' : ' tables: ') + r.verdict, where, code, minutes: r.playedMinutes, tables: r.tables, hands: r.hands, decisions: r.decisions, over: r.over?.unasked, never: r.never?.unasked, late: r.late.unasked, verdict: r.verdict, limits: Object.fromEntries(r.limits.map((l) => [l.id, l.verdict])), decisionTimeMs: r.decisionTimes, memory: r.memory.service, window: r.window, interruptions: r.interruptions.length }
}
/** The update of files that people already have: is everything new afterwards, and everything that was saved still there? */
async function update(name) {
  if (!options.before) throw new Error('The part "update" also needs --before <release folder of the earlier build>')
  const dir = folder(name), file = path.join(dir, 'result.json'), { code, text } = await run(process.execPath, ['tests/system/update.js', options.before, path.join(build, 'release'), path.join(dir, 'pc'), '--out', file]); keep(name + '.txt', text); keep(name + '.json', fs.readFileSync(file, 'utf8')); const r = json(file)
  return { about: 'The update from build ' + r.from.build + ' to this one, with everything that was saved', where: WINE, code, passed: r.passed, total: r.passed + r.failed + r.notRun, skipped: 0, from: r.from.build }
}
async function windows(name, more, about) {
  const dir = folder(name), file = path.join(dir, 'result.json'), { code, text } = await run(process.execPath, ['tests/system/windows.js', path.join(build, 'release'), path.join(dir, 'pc'), '--tables', '10', '--out', file, ...more]); keep(name + '.txt', text); keep(name + '.json', fs.readFileSync(file, 'utf8'))
  const r = json(file), play = r.results.find((x) => /tables play/.test(x.name)), { hands, decisions, over, late, p50, p95, max } = (play && play.detail) || {}
  return { about, where: WINE, code, passed: r.passed, total: r.passed + r.failed + r.notRun, skipped: 0, tables: r.tables, minutes: play && +(play.seconds / 60).toFixed(1), hands, decisions, over, late, decisionTimeMs: { p50, p95, max } }
}

;(async () => {
  const source = fingerprint(path.join(ROOT, 'app')), built = fingerprint(path.join(build, 'program/app')), info = json(path.join(build, 'program/app/build.json')), file = path.join(evidence, 'results.json')
  if (source !== built) throw new Error('The build was made from another state of the source. Build again first.')
  let bad = 0; fs.mkdirSync(evidence, { recursive: true })
  for (const part of parts.length ? parts : ['solver', 'core', 'service', 'library', 'dashboard', 'platform', 'browser', 'launcher', 'package', 'windows', 'faults']) {
    const [name, minutes] = part.split('='), what = PARTS[name]; if (!what) throw new Error('Unknown part: ' + name)
    const began = Date.now(); console.log(new Date().toISOString().slice(11, 19) + ' ' + name + ' ...'); const { code, ...r } = await what(name, Number(minutes)), ok = code === 0 && !(r.problems > 0)
    const all = fs.existsSync(file) ? json(file) : {}; all[name] = { ...r, ok, seconds: Math.round((Date.now() - began) / 1000), when: new Date(began).toISOString().slice(0, 16) + 'Z', build: info.build, app: source }
    fs.writeFileSync(file, JSON.stringify(all, null, 1) + '\n'); console.log((ok ? 'ok   ' : 'FAIL ') + name + ' ' + JSON.stringify(all[name])); bad += ok ? 0 : 1
    if (fingerprint(path.join(ROOT, 'app')) !== source) throw new Error('The source was changed while the tests ran. This result does not count.')
  }
  process.exit(bad ? 1 : 0)
})().catch((e) => { console.error(String(e && e.stack || e)); process.exit(2) })
