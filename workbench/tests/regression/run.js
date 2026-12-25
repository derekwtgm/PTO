#!/usr/bin/env node
// Repeats the regression evidence of evidence/regression with one command, on Linux:
//
//   node tests/regression/run.js --base66 <folder> --solver539 <folder> --inputs <folder> --out <new folder> [options]
//
//   --base66 <folder>      EightMax-Test-Workbench of release 0.37.0 Milestone 6.6, unpacked
//   --solver539 <folder>   source of EightMax 5.39, unpacked (contains source/native and validation/5.39)
//   --inputs <folder>      the programs of release 6.12: windows/mwcli.exe, windows/node.exe, linux/mwcli. The way of deciding of solver 5.39
//                          is still in the app (as a setting, and for bot platforms); solver 5.40 has tests of its own in tests/solver
//   --out <folder>         everything this run writes; the folders above are only read
// Options:
//   --wine <program>       starts Windows programs (default: wine). Not found: those parts are reported as "not run"
//   --solver538 <folder>   linux/mwcli and windows/mwcli.exe of EightMax 5.38, for the old side of benchmark.cjs.
//                          Without it the --live538 mode inside 5.39 answers instead, and the report says so
//   --preview610 <folder>  EightMax-Test-Workbench of the 6.10 preview: its own tests are run too
//   --tests quick|all      quick (default): old tests of the engine's modules that need only a few seconds each.
//                          all: the complete test suite of the 6.6 release (about 50 minutes)
//   --parts a,b            of: modules, solver, decisions, preview (default: all)
//   --evidence <folder>    also write the results there, with the folder names of this computer replaced
//   --again yes            --out is the folder of a complete earlier run with the same files: only the old tests that did not
//                          end well there are run once more. All earlier results of these tests stay in the report
//
// On a busy computer a part can be disturbed, for example when Wine cannot start a program. What does not end well is run a
// second time; the first result stays in the report, with its output. More than five such cases count as a failure.
//
// Exit code 0: everything that ran passed and both solver builds agree. 1: something failed. 2: could not run.
'use strict'
const fs = require('node:fs'), path = require('node:path'), os = require('node:os')
const { createHash } = require('node:crypto'), { spawn, spawnSync } = require('node:child_process')
const { positions } = require('./positions.js'), { tables, publish, repeats } = require('./report.js')

const APP = path.resolve(__dirname, '../../app')
const LIST = require('./tests-66.json').tests
const PINS = require('../../tools/inputs.json')
const MODULES = fs.readFileSync(path.join(APP, 'engine/HASHES.txt'), 'utf8').trim().split('\n').map((l) => l.split(/\s+/)).map(([sha256, file]) => ({ file, sha256 }))
// EightMax 5.39 as it was shipped with 6.12. The pins of today are those of solver 5.40.
const BUILD_539 = 'd93991ba8df8340a', OF_539 = { linux: '4dcd704c62b3740c7150b1d257d46d5c03e6bc494a4847efad7d350ca6626acd', windows: 'c889254705431a3cce3f25dc1aac380f4fabfe6d98d671d6423cdf59f66f5a9d' }
// EightMax 5.38 as recorded in the release notes of Workbench 0.37.0 Milestone 6.8.
const V538 = { build: '87c58f3920659021', sha256: '82a127965bc809b13cebf946e248a2d56295cd2370c457dd647511c0dba45617' }
const PER_STREET = 100   // decisions compared, for each of the four streets
const TOURNAMENTS = 1000 // tournaments played for each table size, as many as in the published totals
const REPEATS = 5        // parts that may need a second time before the whole run counts as disturbed
const PARTS = ['modules', 'solver', 'decisions', 'preview']

const sha256 = (file) => createHash('sha256').update(fs.readFileSync(file)).digest('hex')
const read = (file) => fs.readFileSync(file, 'utf8')
const json = (file) => JSON.parse(read(file))
const stop = (text) => { console.error('regression: ' + text); process.exit(2) }

function options(argv) {
  const o = { wine: 'wine', tests: 'quick', parts: PARTS.join() }, needed = ['base66', 'solver539', 'inputs', 'out'], folders = [...needed, 'solver538', 'preview610', 'evidence']
  for (let i = 0; i < argv.length; i += 2) {
    const k = argv[i].replace(/^--/, '')
    if (![...folders, 'wine', 'tests', 'parts', 'again'].includes(k) || argv[i + 1] === undefined) stop('unknown or incomplete option ' + argv[i] + ' (see the first lines of this file)')
    o[k] = argv[i + 1]
  }
  for (const k of needed) if (!o[k]) stop('--' + k + ' is missing (see the first lines of this file)')
  for (const k of folders) if (o[k]) o[k] = path.resolve(o[k])
  o.parts = o.parts.split(',')
  if (!['quick', 'all'].includes(o.tests)) stop('--tests must be quick or all')
  if (o.parts.some((p) => !PARTS.includes(p))) stop('--parts knows only ' + PARTS.join(', '))
  const files = [[o.base66, 'src/engine.js'], [o.solver539, 'validation/5.39/benchmark.cjs'], [o.inputs, 'linux/mwcli'], [o.solver538, 'linux/mwcli'], [o.solver538, 'windows/mwcli.exe'], [o.preview610, 'm610/test.cjs']]
  for (const [dir, f] of files) if (dir && !fs.existsSync(path.join(dir, f))) stop('not found: ' + path.join(dir, f))
  if (/[^\w./-]/.test(o.out) || o.out.length > 50) stop('--out must be at most 50 characters long, without spaces: programs started by the old tests cannot work with other names: ' + o.out)
  if (o.again ? !fs.existsSync(path.join(o.out, 'results.json')) : fs.existsSync(o.out) && fs.readdirSync(o.out).length) stop(o.again ? '--again needs the results.json of an earlier run in ' + o.out : '--out must be a new or empty folder: ' + o.out)
  return o
}

// ---------------------------------------------------------------- running programs

const children = new Set()
const end = (child) => { try { process.kill(-child.pid, 'SIGKILL') } catch { /* already gone */ } }
process.on('exit', () => children.forEach(end))
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(2))

/** Runs one program to its end, output into files. Ends its whole process group when it takes too long. */
function run(cmd, args, { cwd, env, out, err, timeout = 900000 }) {
  return new Promise((resolve) => {
    const began = performance.now(), files = [out, err].map((f) => { fs.mkdirSync(path.dirname(f), { recursive: true }); return fs.openSync(f, 'w') })
    const child = spawn(cmd, args, { cwd, env, detached: true, stdio: ['ignore', ...files] })
    let late = false
    const timer = setTimeout(() => { late = true; end(child) }, timeout)
    const done = (exit, signal, error) => {
      if (!children.delete(child)) return
      clearTimeout(timer); files.forEach((f) => fs.closeSync(f))
      resolve({ exit, seconds: Math.round((performance.now() - began) / 100) / 10, ...(signal && { signal }), ...(late && { late }), ...(error && { error }) })
    }
    children.add(child)
    child.on('error', (e) => done(null, null, e.message))
    child.on('close', (code, signal) => done(code, signal))
  })
}

/**
 * Runs the Windows Node.js under Wine. cmd opens the output files: Node.js under Wine cannot use what a Linux program
 * hands over. wine-sockets.cjs makes up for something Wine cannot do; it explains itself.
 */
async function windowsNode(o, args, { cwd, out, err, node = path.join(o.out, 'win/node.exe') }) {
  const rel = (p) => path.relative(cwd, p).replace(/\//g, '\\'), said = out + '.cmd'
  fs.mkdirSync(path.dirname(out), { recursive: true })
  const command = 'set NODE_OPTIONS=--require=Z:' + path.join(o.out, 'win/wine-sockets.cjs') + '&& ' + rel(node) + ' ' + args + ' < NUL > ' + rel(out) + ' 2> ' + rel(err)
  const r = await run(o.wine, ['cmd', '/c', command], { cwd, env: o.wineEnv, out: said, err: said + '2' })
  for (const f of [said, said + '2']) if (!fs.statSync(f).size) fs.rmSync(f)
  return r
}

const fine = (r) => r.exit === 0
/** Keeps the output of a first try beside the second one: "name.tap" becomes "name.first.tap", that of a second try "name.second.tap". */
const setAside = (...files) => { for (const f of files) if (fs.existsSync(f)) fs.renameSync(f, ['.first$1', '.second$1', '.third$1'].map((x) => f.replace(/(\.\w+)$/, x)).find((x) => !fs.existsSync(x))) }

/** work() -> result. When the result is not well(), the work is done a second time, and the first result stays as .first. */
async function twice(work, files, well = fine) {
  const first = await work()
  if (well(first)) return first
  setAside(...files)
  return { ...await work(), first }
}

/** Calls work(item) for every item, a limited number at the same time. */
async function pool(items, limit, work) {
  const queue = [...items]
  await Promise.all(Array.from({ length: limit }, async () => { while (queue.length) await work(queue.shift()) }))
}

/** A small environment for Linux programs: nothing of this computer's settings reaches a test. */
function cleanEnv(dir) {
  const env = { PATH: [path.dirname(process.execPath), '/usr/local/bin', '/usr/bin', '/bin'].join(':'), LANG: 'C.UTF-8', HOME: path.join(dir, 'home'), TMPDIR: path.join(dir, 'tmp') }
  for (const k of ['NODE_PATH', 'PLAYWRIGHT_BROWSERS_PATH']) if (process.env[k]) env[k] = process.env[k]   // the browser some old tests use
  fs.mkdirSync(env.HOME, { recursive: true }); fs.mkdirSync(env.TMPDIR, { recursive: true })
  return env
}

// ---------------------------------------------------------------- 1 and 2: the modules of the engine and their old tests

/** The totals and the names of failed and skipped tests in the output of "node --test --test-reporter=tap". */
function tap(file) {
  const text = fs.existsSync(file) ? read(file).replace(/\r/g, '') : ''
  const total = (k) => { const m = [...text.matchAll(new RegExp('^# ' + k + ' (\\d+)$', 'gm'))].pop(); return m ? Number(m[1]) : null }
  return { tests: total('tests'), passed: total('pass'), failed: total('fail'), cancelled: total('cancelled'), skipped: total('skipped'),
    failures: [...text.matchAll(/^not ok \d+ - (.*)$/gm)].map((m) => m[1]),
    skips: [...text.matchAll(/^ok \d+ - (.*?) # SKIP ?(.*)$/gm)].map((m) => ({ test: m[1], reason: m[2] })) }
}

/** Every test of a file with its result, as text: equal texts mean the same tests ended the same way. */
const outcomes = (file) => (read(file).match(/^(not )?ok .*$/gm) || []).join('\n')

const good = (r) => r.exit === 0 && r.tests > 0 && r.failed === 0 && r.cancelled === 0 && r.passed + r.skipped === r.tests

const say = (r) => (good(r) ? 'passed ' : 'FAILED ') + (r.passed ?? '?') + ' of ' + (r.tests ?? '?') + (r.skipped ? ', ' + r.skipped + ' skipped' : '') + ' (' + r.seconds + ' s)'
const well = (row) => good(row.old) && good(row.new) && row.sameOutcome

/**
 * One old test file in both copies, at the same time, so that both have the same conditions and can be compared; one after
 * the other when the test looks for programs on the whole computer. Earlier results of the same file stay as .first.
 */
async function bothCopies(o, row, trees, logOf, isolated) {
  const tapOf = (k) => logOf(k, row.file) + '.tap', errOf = (k) => logOf(k, row.file) + '.err', before = row.old && { old: row.old, new: row.new }
  if (before) setAside(...Object.keys(trees).flatMap((k) => [tapOf(k), errOf(k)]))
  const one = async ([k, tree]) => {
    const dir = path.join(o.out, 'run', k), command = [process.execPath, '--test', '--test-reporter=tap', 'tests/' + row.file]
    if (isolated) command.unshift('python3', path.join(__dirname, 'loopback.py'))
    row[k] = { ...await run(command[0], command.slice(1), { cwd: tree, env: cleanEnv(dir), out: tapOf(k), err: errOf(k) }), ...tap(tapOf(k)), ...(before && { first: before[k] }) }
    fs.rmSync(dir, { recursive: true, force: true })
  }
  if (LIST.find((t) => t.file === row.file).apart) { row.apart = true; for (const x of Object.entries(trees)) await one(x) } else await Promise.all(Object.entries(trees).map(one))
  row.sameOutcome = outcomes(tapOf('old')) === outcomes(tapOf('new'))
}

const totals = (rows) => Object.fromEntries(['old', 'new', 'wine'].map((k) => {
  const ran = rows.map((r) => r[k]).filter(Boolean), sum = (f) => Math.round(ran.reduce((a, r) => a + (r[f] || 0), 0))
  return [k, ran.length ? { files: ran.length, filesPassed: ran.filter(good).length, tests: sum('tests'), passed: sum('passed'), failed: sum('failed'), cancelled: sum('cancelled'), skipped: sum('skipped'), seconds: sum('seconds') } : 'not run']
}))

/** Only the old tests that did not end well in an earlier run, in the copies that this run made. Everything else is taken over. */
async function again(o, report) {
  const trees = { old: path.join(o.out, 'tree-66'), new: path.join(o.out, 'tree-app') }, { rows } = report.modules.tests
  const same = () => MODULES.every((m) => [path.join(APP, 'engine', m.file), path.join(o.base66, 'src', m.file), ...Object.values(trees).map((t) => path.join(t, 'src', m.file))].every((f) => sha256(f) === m.sha256))
  const logOf = (k, file) => path.join(o.out, 'logs', { old: 'tests-66', new: 'tests-app' }[k], file.replace('.test.cjs', ''))
  if (!same()) stop('the modules are not the ones of the earlier run')
  for (const row of rows) if (!well(row)) { await bothCopies(o, row, trees, logOf, report.modules.tests.withoutNetwork); console.log('      ' + row.file.replace('.test.cjs', '').padEnd(40) + '6.6 ' + say(row.old) + '   app ' + say(row.new)) }
  if (!same()) report.modules.unchangedAfterTheTests = false
  report.modules.tests.totals = totals(rows)
}

async function modules(o, report) {
  const trees = { old: path.join(o.out, 'tree-66'), new: path.join(o.out, 'tree-app') }
  console.log('Copying the 6.6 folder twice')
  for (const t of Object.values(trees)) {
    fs.cpSync(o.base66, t, { recursive: true, preserveTimestamps: true })
    // The ZIP of the release has no Linux permission bits; its shell fixtures need them.
    for (const f of fs.readdirSync(path.join(t, 'tests/fixtures'), { recursive: true })) if (f.endsWith('.sh')) fs.chmodSync(path.join(t, 'tests/fixtures', f), 0o755)
  }
  for (const m of MODULES) fs.copyFileSync(path.join(APP, 'engine', m.file), path.join(trees.new, 'src', m.file))

  const sums = new Map(read(path.join(o.base66, 'SHA256SUMS.txt')).trim().split('\n').map((l) => [l.slice(66), l.slice(0, 64)]))
  const identity = () => MODULES.map((m) => {
    const files = [path.join(APP, 'engine', m.file), ...[o.base66, trees.old, trees.new].map((t) => path.join(t, 'src', m.file))]
    const hashes = [...files.map(sha256), sums.get('src/' + m.file)]
    return { file: m.file, bytes: fs.statSync(files[0]).size, sha256: hashes[0], identical: hashes.every((h) => h === m.sha256) }
  })
  const list = LIST.filter((t) => o.tests === 'all' || t.quick)
  const changed = list.filter((t) => sums.get('tests/' + t.file) !== sha256(path.join(o.base66, 'tests', t.file))).map((t) => t.file)
  const isolated = spawnSync('python3', [path.join(__dirname, 'loopback.py'), 'true']).status === 0
  const rows = list.map((t) => ({ file: t.file, uses: t.uses, ...(t.reads && { reads: t.reads }) }))
  report.modules = { identity: identity(), tests: { set: o.tests, command: 'node --test --test-reporter=tap tests/<file>', changedTestFiles: changed, withoutNetwork: isolated, rows } }
  const logOf = (k, file) => path.join(o.out, 'logs', { old: 'tests-66', new: 'tests-app', wine: 'tests-app-wine' }[k], file.replace('.test.cjs', ''))

  console.log('Running ' + list.length + ' old test files on Linux, each with the 6.6 modules and with the modules of the app')
  for (const [i, row] of rows.entries()) {
    const name = row.file.replace('.test.cjs', '')
    for (const time of ['first', 'second']) {
      const before = time === 'second'
      await bothCopies(o, row, trees, logOf, isolated)
      if (well(row)) break
      if (!before) console.log('      ' + name.padEnd(40) + 'a second time, because the first ended with: 6.6 ' + say(row.old) + ', app ' + say(row.new) + (row.sameOutcome ? '' : ', single tests ended differently'))
    }
    console.log(String(i + 1).padStart(4) + '  ' + name.padEnd(40) + '6.6 ' + say(row.old) + '   app ' + say(row.new))
  }

  if (o.wineWorks) {
    const again = rows.filter((r) => list.find((t) => t.file === r.file).wine)
    console.log('Running ' + again.length + ' of them with the modules of the app and the shipped Windows Node.js under Wine')
    await pool(again, 2, async (row) => {
      const log = logOf('wine', row.file)
      row.wine = await twice(async () => ({ ...await windowsNode(o, '--test --test-reporter=tap tests\\' + row.file, { cwd: trees.new, out: log + '.tap', err: log + '.err' }), ...tap(log + '.tap') }), [log + '.tap', log + '.err'], good)
      console.log('      ' + row.file.replace('.test.cjs', '').padEnd(40) + 'Wine ' + say(row.wine) + (row.wine.first ? ', the second time; the first: ' + say(row.wine.first) : ''))
    })
  }
  report.modules.campaign = await campaign(o, trees)
  report.modules.unchangedAfterTheTests = identity().every((m) => m.identical)
  report.modules.tests.totals = totals(rows)
}

/** The tournament campaign of the release: a script plays complete tournaments and the rule audit checks every hand. */
async function campaign(o, trees) {
  const tool = 'tools/tournament-campaign-0370m5.cjs', runs = {}, file = (k) => path.join(o.out, 'logs/campaign', k + '/campaign-0370m5.json')
  const to = (k) => ({ cwd: k === 'old' ? trees.old : trees.new, out: path.join(o.out, 'logs/campaign', k + '.out'), err: path.join(o.out, 'logs/campaign', k + '.err') })
  console.log('Playing ' + 2 * TOURNAMENTS + ' complete tournaments with the 6.6 modules and with the modules of the app')
  await Promise.all(['old', 'new'].map(async (k) => { runs[k] = await run(process.execPath, [tool, '--per-format', String(TOURNAMENTS), '--out', path.dirname(file(k))], { ...to(k), env: cleanEnv(path.join(o.out, 'run', k)) }) }))
  if (o.wineWorks) runs.wine = await windowsNode(o, tool.replace('/', '\\') + ' --per-format ' + TOURNAMENTS + ' --out ..\\logs\\campaign\\wine', to('wine'))
  const played = Object.fromEntries(Object.keys(runs).filter((k) => fs.existsSync(file(k))).map((k) => [k, json(file(k)).formats])), compared = {}
  if (played.old && played.new) compared['Modules of 6.6 and of the app'] = compare(played.old, played.new)
  if (played.new && played.wine) compared['Modules of the app: Linux and Windows Node.js under Wine'] = compare(played.new, played.wine)
  // The release published some of the totals, for six and for eight seats.
  const text = read(path.join(o.base66, 'docs/EightMax-0.37.0-Milestone-5-Development-Report.md')), table = text.slice(text.indexOf('**Headless campaign.**'))
  const names = { hands: (f) => f.hands, 'tournaments saved and resumed': (f) => f.savedAndResumed, 'level changes': (f) => f.levelChanges, breaks: (f) => f.breaks, 'hands with a big-blind ante': (f) => f.stats.bbAnteHands, 'simultaneous eliminations': (f) => f.simultaneousEliminations, ties: (f) => f.tiedPlaces }
  const published = {}, now = {}
  if (played.new) for (const [label, of] of Object.entries(names)) {
    published[label] = new RegExp('^\\| ' + label + ' \\| ([\\d,]+) \\| ([\\d,]+) \\|', 'm').exec(table)?.slice(1).map((n) => Number(n.replace(/,/g, '')))
    now[label] = ['tournament-6max', 'tournament-8max'].map((f) => of(played.new[f]))
  }
  if (played.new) compared['Modules of the app and the totals published with the release'] = compare(now, published)
  return { tournaments: 2 * TOURNAMENTS, hands: played.new && Object.values(played.new).reduce((a, f) => a + f.hands, 0), problems: played.new && Object.values(played.new).reduce((a, f) => a + f.auditProblems, 0), runs, compared, published }
}

// ---------------------------------------------------------------- comparing two results

const TIMES = new Set(['ms', 'wall', 'meanWall538', 'meanWall539'])   // measured times differ from run to run

/** Every single value of a result as path -> value, without the measured times. */
function values(x, at = '', out = new Map()) {
  if (x !== null && typeof x === 'object') for (const [k, v] of Object.entries(x)) { if (!TIMES.has(k)) values(v, at ? at + '.' + k : k, out) } else out.set(at, x)
  return out
}

/** Compares two results value by value: how many are exactly equal, the largest difference and the first differences. */
function compare(a, b, ignore = () => false) {
  const A = values(a), B = values(b), keys = [...new Set([...A.keys(), ...B.keys()])].filter((k) => !ignore(k))
  const number = (k) => typeof A.get(k) === 'number' && typeof B.get(k) === 'number'
  const differences = keys.filter((k) => A.get(k) !== B.get(k)).map((k) => ({ at: k, a: A.get(k), b: B.get(k), ...(number(k) && { by: Math.abs(A.get(k) - B.get(k)) }) }))
  return { identical: differences.length === 0, values: keys.length, numbers: keys.filter(number).length, equal: keys.length - differences.length, largest: Math.max(0, ...differences.map((d) => d.by || 0)), differences: differences.slice(0, 20) }
}

// ---------------------------------------------------------------- 3: the solver's own validation, on both builds

function script(file, lines) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, ['#!/bin/sh', ...lines, ''].join('\n'), { mode: 0o755 })
}
const quote = (s) => "'" + s.replace(/'/g, "'\\''") + "'"

async function solver(o, report) {
  const native = path.join(o.solver539, 'source/native'), checks = path.join(o.solver539, 'validation/5.39')
  const platforms = o.wineWorks ? ['linux', 'windows'] : ['linux'], mingw = 'x86_64-w64-mingw32-g++-posix'
  const result = report.solver = { old: o.solver538 ? 'EightMax 5.38, build ' + V538.build : 'the --live538 mode inside EightMax 5.39', icm: {}, pots: {}, benchmark: {}, compared: {} }
  const of = (p, f) => path.join(o.out, 'logs/solver', p, f)

  for (const p of platforms) {
    if (p === 'windows' && spawnSync(mingw, ['--version']).status !== 0) { result.icm[p] = result.pots[p] = { notRun: mingw + ' is not installed' }; continue }
    console.log('Prize money and side pot checks, ' + p)
    const linux = p === 'linux', dir = path.join(o.out, 'checks', p), env = cleanEnv(dir), numbers = of(p, 'icm-values.txt')
    fs.mkdirSync(path.dirname(numbers), { recursive: true })
    // check-icm.py stays unchanged. It calls "g++"; this stand-in compiles the same source for the wanted system and puts
    // a start script in the place of the program, which also keeps the printed values for the comparison of the builds.
    const compiler = linux ? quote(spawnSync('sh', ['-c', 'command -v g++'], { encoding: 'utf8' }).stdout.trim()) : mingw + ' -static'
    script(path.join(dir, 'bin/g++'), ['for a in "$@"; do [ "$last" = -o ] && out=$a; last=$a; done', compiler + ' "$@" || exit 1',
      linux ? 'mv "$out" "$out.program"' : 'mv "$out.exe" "$out.program.exe"', 'cp ' + quote(path.join(dir, 'start')) + ' "$out"'])
    script(path.join(dir, 'start'), [(linux ? '"$0.program"' : 'env -u TMPDIR ' + quote(o.wine) + ' "$0.program.exe"') + ' > ' + quote(numbers), 'code=$?', 'cat ' + quote(numbers), 'exit $code'])
    const icm = await twice(() => run('python3', [path.join(checks, 'check-icm.py')], { cwd: checks, out: of(p, 'check-icm.out'), err: of(p, 'check-icm.err'),
      env: { ...(linux ? env : o.wineEnv), TMPDIR: env.TMPDIR, PATH: path.join(dir, 'bin') + ':' + env.PATH, PYTHONDONTWRITEBYTECODE: '1' } }), [of(p, 'check-icm.out'), of(p, 'check-icm.err')])
    result.icm[p] = { ...icm, ...(icm.exit === 0 && { result: json(of(p, 'check-icm.out')) }) }

    const program = path.join(dir, linux ? 'check-pots' : 'check-pots.exe')
    let pots = await run(linux ? 'g++' : mingw, ['-std=c++20', '-O2', '-I', native, ...(linux ? [] : ['-static']), path.join(checks, 'check-pots.cpp'), '-o', program], { cwd: dir, env, out: of(p, 'check-pots-compile.out'), err: of(p, 'check-pots-compile.err') })
    if (pots.exit === 0) pots = await twice(() => run(linux ? program : o.wine, linux ? [] : [program], { cwd: dir, env: linux ? env : o.wineEnv, out: of(p, 'check-pots.out'), err: of(p, 'check-pots.err') }), [of(p, 'check-pots.out'), of(p, 'check-pots.err')])
    result.pots[p] = { ...pots, ...(pots.exit === 0 && { result: json(of(p, 'check-pots.out')) }) }
  }

  // benchmark.cjs expects the folder of the Workbench: it is copied unchanged into that layout, with the pinned programs
  // under the expected names. "windows": Linux Node.js starts the Windows programs through Wine. "windows-node": the
  // shipped Windows Node.js runs the script too, so everything runs under Wine.
  for (const p of o.wineWorks ? [...platforms, 'windows-node'] : platforms) {
    console.log('benchmark.cjs, ' + p)
    const root = path.join(o.out, 'benchmark', p), cwd = path.join(root, 'package/EightMax-Test-Workbench'), proof = path.join(root, 'proof/benchmark.json'), file = p === 'linux' ? 'linux/mwcli' : 'windows/mwcli.exe'
    for (const d of [path.dirname(proof), ...['m69', 'src', 'native/live539', 'solvers/eightmax-5.38'].map((d) => path.join(cwd, d))]) fs.mkdirSync(d, { recursive: true })
    fs.copyFileSync(path.join(checks, 'benchmark.cjs'), path.join(cwd, 'm69/benchmark.cjs')); fs.copyFileSync(path.join(APP, 'engine/engine.js'), path.join(cwd, 'src/engine.js'))
    for (const [name, from] of [['native/live539/mwcli.exe', path.join(o.inputs, file)], ['solvers/eightmax-5.38/mwcli.exe', path.join(o.solver538 || o.inputs, file)]]) {
      if (p === 'windows') script(path.join(cwd, name), ['exec ' + quote(o.wine) + ' ' + quote(from) + ' "$@"'])
      else { fs.copyFileSync(from, path.join(cwd, name)); fs.chmodSync(path.join(cwd, name), 0o755) }
    }
    const to = { cwd, out: of(p, 'benchmark.out'), err: of(p, 'benchmark.err') }
    const r = await twice(() => p === 'windows-node' ? windowsNode(o, 'm69\\benchmark.cjs', to) : run(process.execPath, ['m69/benchmark.cjs'], { ...to, env: p === 'linux' ? cleanEnv(root) : o.wineEnv }), [to.out, to.err])
    const wrote = r.exit === 0 && fs.existsSync(proof)
    if (wrote) fs.copyFileSync(proof, of(p, 'benchmark.json'))
    result.benchmark[p] = { ...r, ...(wrote ? { metrics: json(proof).metrics } : { exit: r.exit || 'no result' }) }
  }

  const add = (label, a, b, load = json, ignore) => { if (fs.existsSync(a) && fs.existsSync(b)) result.compared[label] = compare(load(a), load(b), ignore) }
  const lines = (f) => read(f).trim().split(/\s+/).map(Number)
  add('Prize money helper: Linux and Windows build', of('linux', 'icm-values.txt'), of('windows', 'icm-values.txt'), lines)
  add('Prize money check: Linux build and released record', of('linux', 'check-icm.out'), path.join(checks, 'icm.json'))
  add('Side pot check: Linux and Windows build', of('linux', 'check-pots.out'), of('windows', 'check-pots.out'))
  add('Side pot check: Linux build and released record', of('linux', 'check-pots.out'), path.join(checks, 'pots.json'))
  add('Benchmark: Linux and Windows build', of('linux', 'benchmark.json'), of('windows', 'benchmark.json'))
  add('Benchmark: Windows build started by Linux Node.js and by Windows Node.js', of('windows', 'benchmark.json'), of('windows-node', 'benchmark.json'))
  // The record names the real 5.38 build; the stand-in for it inside 5.39 reports another id.
  for (const [p, label] of [['linux', 'Linux'], ['windows', 'Windows']]) add('Benchmark: ' + label + ' build and released record', of(p, 'benchmark.json'), path.join(checks, 'benchmark.json'), json, (k) => !o.solver538 && /before\.build$/.test(k))
}

// ---------------------------------------------------------------- the same decisions asked of both builds

function ask(o, p, q) {
  return new Promise((resolve) => {
    const began = performance.now(), linux = p === 'linux', exe = path.join(o.inputs, linux ? 'linux/mwcli' : 'windows/mwcli.exe')
    const child = spawn(linux ? exe : o.wine, linux ? ['--live539'] : [exe, '--live539'], { stdio: 'pipe', detached: true, env: linux ? {} : o.wineEnv })
    const timer = setTimeout(() => end(child), 30000)
    let text = '', errors = ''
    children.add(child)
    child.on('error', (e) => { errors += e.message }); child.stdin.on('error', () => {}); child.stdout.on('data', (s) => { text += s }); child.stderr.on('data', (s) => { errors += s })
    child.on('close', (exit, signal) => { children.delete(child); clearTimeout(timer); resolve({ exit, signal, text: text.trim(), errors: errors.trim(), wall: performance.now() - began }) })
    child.stdin.end(q.wire + '\n')
  })
}

async function decisions(o, report) {
  const { list, check } = positions(APP, PER_STREET), builds = o.wineWorks ? ['linux', 'windows'] : ['linux'], answers = {}, refused = [], repeated = []
  console.log(list.length + ' decisions from played hands, asked of ' + (o.wineWorks ? 'both builds' : 'the Linux build'))
  await Promise.all(builds.map(async (p) => {
    const answer = async (q) => {
      const a = await ask(o, p, q)
      try {
        a.reply = JSON.parse(a.text)
        check(a.reply, q.id, q.capture, { build: BUILD_539, prizes: q.prizes })   // the app's own check of a solver answer
      } catch (e) { a.why = e.message }
      return a
    }
    answers[p] = []
    for (const q of list) {
      let a = await answer(q)
      const bad = () => ({ build: p, id: q.id, exit: a.exit, ...(a.signal && { signal: a.signal }), seconds: Math.round(a.wall / 100) / 10, why: a.why, answer: a.text.slice(0, 400), errors: a.errors.slice(-400) })
      if (a.why) { repeated.push(bad()); a = await answer(q) }
      if (a.why) refused.push(bad())
      answers[p].push(a)
    }
  }))
  const count = (f) => { const c = {}; list.forEach((q, i) => { const k = f(q, answers.linux[i].reply || {}); c[k] = (c[k] || 0) + 1 }); return c }
  const middle = (x) => { const s = [...x].sort((a, b) => a - b); return Math.round(s[Math.floor(s.length / 2)] * 10) / 10 }
  report.decisions = { questions: list.length, refused, repeated, byStreet: count((q) => q.street), byPlayers: count((q) => q.players), byValue: count((q) => q.utility),
    byRaise: count((q) => q.capture.legal.canRaise ? 'allowed' : 'not allowed'), byAction: count((q, r) => r.type), bySamples: count((q, r) => r.exact ? 'exact' : r.samples),
    middleMs: Object.fromEntries(builds.map((p) => [p, { solver: middle(answers[p].map((a) => a.reply?.ms ?? NaN)), process: middle(answers[p].map((a) => a.wall)) }])),
    ...(o.wineWorks && { compared: compare(answers.linux.map((a) => a.reply), answers.windows.map((a) => a.reply)) }) }
  // One line for each question: what was asked, then the answer of each build as the program printed it.
  fs.mkdirSync(path.join(o.out, 'logs'), { recursive: true })
  fs.writeFileSync(path.join(o.out, 'logs/decisions.jsonl'), list.map((q, i) => JSON.stringify({ id: q.id, street: q.street, players: q.players, value: q.utility, asked: q.wire, ...Object.fromEntries(builds.map((p) => [p, answers[p][i].text])) })).join('\n') + '\n')
}

// ---------------------------------------------------------------- the tests of the 6.10 preview

// acceptance.cjs plays with mwcli.exe, which Linux cannot start.
const PREVIEW = [['m610/test.cjs', true], ['m69/contract.cjs', true], ['m69/guards.cjs', true], ['m610/acceptance.cjs', false]]

async function preview(o, report) {
  const tree = path.join(o.out, 'tree-610')
  fs.cpSync(o.preview610, tree, { recursive: true })
  const there = MODULES.filter((m) => fs.existsSync(path.join(tree, 'src', m.file)))      // the preview has no cash games
  report.preview = { sameModules: there.length >= 7 && there.every((m) => sha256(path.join(tree, 'src', m.file)) === m.sha256), sameNode: sha256(path.join(tree, 'runtime/node/node.exe')) === PINS.windows['runtime/node.exe'].sha256, rows: [] }
  for (const [file, linux] of PREVIEW) {
    console.log('6.10: ' + file)
    const row = { file }, log = path.join(o.out, 'logs/preview-610', path.basename(file, '.cjs')), to = (p) => ({ cwd: tree, out: log + '-' + p + '.out', err: log + '-' + p + '.err' })
    const logs = (p) => [to(p).out, to(p).err]
    if (linux) row.linux = await twice(() => run(process.execPath, [file], { ...to('linux'), env: cleanEnv(path.join(o.out, 'run/preview')) }), logs('linux'))
    if (o.wineWorks) row.wine = await twice(() => windowsNode(o, file.replace('/', '\\'), { ...to('wine'), node: path.join(tree, 'runtime/node/node.exe') }), logs('wine'))
    report.preview.rows.push(row)
  }
  // browser.cjs wants Microsoft Edge: it runs unchanged with the stand-ins of stand-ins-610.cjs, if Playwright is here.
  const env = { ...o.wineEnv, NODE_PATH: process.env.NODE_PATH || '', STAND_IN_WINE: o.wine, NODE_OPTIONS: '--require ' + path.join(o.out, 'win/stand-ins-610.cjs') }, row = { file: 'm610/browser.cjs' }
  report.preview.rows.push(row)
  if (!o.wineWorks || spawnSync(process.execPath, ['-e', 'require("playwright")'], { env: { ...env, NODE_OPTIONS: '' } }).status !== 0) return
  fs.copyFileSync(path.join(__dirname, 'stand-ins-610.cjs'), path.join(o.out, 'win/stand-ins-610.cjs'))
  console.log('6.10: ' + row.file + ', with Chromium in the place of Microsoft Edge')
  const out = path.join(o.out, 'logs/preview-610/browser-stand-in.out'), err = path.join(o.out, 'logs/preview-610/browser-stand-in.err')
  row.standIn = await twice(() => run(process.execPath, [row.file], { cwd: tree, env, out, err, timeout: 120000 }), [out, err])
}

// ---------------------------------------------------------------- the whole run

/** Whether the Windows programs can be started here, and with what. */
function findWine(o) {
  o.wineEnv = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('NODE_')))
  const exe = path.join(o.inputs, 'windows/mwcli.exe'), node = path.join(o.inputs, 'windows/node.exe'), say = (args) => (spawnSync(o.wine, args, { encoding: 'utf8', timeout: 120000, env: o.wineEnv }).stdout || '').trim()
  o.wineWorks = [exe, node].every((f) => fs.existsSync(f)) && say([exe, '--build-id']) === 'EightMaxBuild=' + BUILD_539
  if (!o.wineWorks) return
  o.wineVersion = say(['--version'])
  fs.mkdirSync(path.join(o.out, 'win'), { recursive: true }); fs.symlinkSync(node, path.join(o.out, 'win/node.exe'))
  fs.copyFileSync(path.join(__dirname, 'wine-sockets.cjs'), path.join(o.out, 'win/wine-sockets.cjs'))
}

function machine(o) {
  const first = (cmd, args) => { const r = spawnSync(cmd, args, { encoding: 'utf8' }); return r.status === 0 ? r.stdout.trim().split('\n')[0] : 'not installed' }
  return { system: /^PRETTY_NAME="(.*)"/m.exec(read('/etc/os-release'))?.[1], processor: os.cpus()[0]?.model, processors: os.cpus().length, memoryGB: Math.round(os.totalmem() / 2 ** 30),
    linuxNode: process.version, wine: o.wineWorks ? o.wineVersion : 'not run: Windows programs cannot be started here', python: first('python3', ['--version']), linuxCompiler: first('g++', ['--version']), windowsCompiler: first('x86_64-w64-mingw32-g++-posix', ['--version']) }
}

/** Everything that did not come out as it should, one line each. */
function judge(report) {
  const bad = []
  for (const p of report.programs) if (p.pinned === false) bad.push(p.file + (p.sha256 === 'missing' ? ' is missing' : ' is not the pinned program'))
  if (report.modules) {
    const { identity, unchangedAfterTheTests, tests } = report.modules
    if (!identity.every((m) => m.identical) || !unchangedAfterTheTests) bad.push('a module differs from the 6.6 release')
    for (const [k, r] of Object.entries(report.modules.campaign.runs)) if (r.exit !== 0) bad.push('the tournament campaign (' + k + ')')
    for (const [k, c] of Object.entries(report.modules.campaign.compared)) if (!c.identical) bad.push('different tournaments: ' + k)
    for (const f of tests.changedTestFiles) bad.push('the test file ' + f + ' differs from the 6.6 release')
    for (const r of tests.rows) if (!r.sameOutcome) bad.push(r.file + ' ends differently with the 6.6 modules and with the modules of the app')
    for (const r of tests.rows) for (const [k, label] of [['old', '6.6 modules'], ['new', 'modules of the app'], ['wine', 'modules of the app, Wine']]) if (r[k] && !good(r[k])) bad.push(r.file + ' (' + label + ')')
  }
  if (report.solver) {
    for (const [k, part] of [['check-icm.py', report.solver.icm], ['check-pots.cpp', report.solver.pots], ['benchmark.cjs', report.solver.benchmark]]) for (const [p, r] of Object.entries(part)) if (!r.notRun && r.exit !== 0) bad.push(k + ' (' + p + ')')
    for (const [k, c] of Object.entries(report.solver.compared)) if (!c.identical) bad.push('different values: ' + k)
  }
  if (report.decisions?.refused.length) bad.push(report.decisions.refused.length + ' solver answers refused by the app')
  if (report.decisions?.compared?.identical === false) bad.push('the two solver builds answer differently')
  for (const r of report.preview?.rows || []) for (const p of ['linux', 'wine', 'standIn']) if (r[p] && r[p].exit !== 0) bad.push('6.10 ' + r.file + ' (' + p + ')')
  if (report.repeated.length > REPEATS) bad.push(report.repeated.length + ' parts needed a second time: this computer was disturbed too much')
  return bad
}

async function main() {
  if (process.platform !== 'linux') stop('this script runs on Linux')
  const o = options(process.argv.slice(2)), began = performance.now()
  try { os.setPriority(0, Math.max(15, os.getPriority(0))) } catch { /* only a courtesy to other programs */ }
  fs.mkdirSync(o.out, { recursive: true })
  if (o.again) {
    const report = json(path.join(o.out, 'results.json')), before = report.seconds
    if (!report.modules || report.programs.some((p) => p.pinned === false)) stop('the earlier run is not complete')
    await again(o, report)
    return finish(o, report, before + Math.round((performance.now() - began) / 1000))
  }
  findWine(o)
  const programs = [['linux/mwcli', o.inputs, OF_539.linux], ['windows/mwcli.exe', o.inputs, OF_539.windows], ['windows/node.exe', o.inputs, PINS.windows['runtime/node.exe'].sha256],
    ...(o.solver538 ? [['linux/mwcli', o.solver538], ['windows/mwcli.exe', o.solver538, V538.sha256]] : [])]
  const report = { date: new Date().toISOString().slice(0, 10), machine: machine(o), programs: programs.map(([f, dir, pin]) => {
    const hash = fs.existsSync(path.join(dir, f)) ? sha256(path.join(dir, f)) : 'missing'
    return { file: (dir === o.solver538 ? '5.38 ' : '') + f, sha256: hash, ...(pin && { pinned: hash === pin }) }
  }) }
  const parts = { modules, solver, decisions, preview: o.preview610 && preview }
  for (const p of o.parts) await parts[p]?.(o, report)
  finish(o, report, Math.round((performance.now() - began) / 1000))
}

function finish(o, report, seconds) {
  report.repeated = repeats(report)
  report.problems = judge(report)
  report.seconds = seconds
  fs.writeFileSync(path.join(o.out, 'results.json'), JSON.stringify(report, null, 1) + '\n')
  fs.writeFileSync(path.join(o.out, 'TABLES.md'), tables(report))
  if (o.evidence) publish(o, report, APP)
  if (report.repeated.length) console.log('\nRun a second time:\n  ' + report.repeated.map((r) => r.part + ', ' + r.where + ': first ' + r.first + ', then ' + r.then).join('\n  '))
  console.log(report.problems.length ? '\nNOT everything passed:\n  ' + report.problems.join('\n  ') : '\nEverything that ran passed.')
  if (!o.wineWorks && !o.again) console.log('The Windows parts were NOT RUN: Windows programs cannot be started here.')
  console.log('Results: ' + path.join(o.out, 'TABLES.md') + ' (' + report.seconds + ' s)')
  process.exit(report.problems.length ? 1 : 0)
}

main().catch((e) => { console.error(e); process.exit(2) })
