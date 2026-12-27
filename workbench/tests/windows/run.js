#!/usr/bin/env node
'use strict'
// One part of the tests on Windows itself. However it ends, <out>/result.json says so (report.js brings it to the people who read it):
//   node tests/windows/run.js machine --out <folder> [--width 1920] [--height 1080] [--scale 100] [--guard on]
//   node tests/windows/run.js system|package|launcher|defender|update|same-answers --release <folder> --tools <folder> --out <folder> --minutes <n> [--tables <n>] [--before <folder>]
// release: the files that tools/build.sh made; before: those of an earlier release, for the update; tools: the test programs that tests/windows/tools.sh made on Linux. For trials: --only <group,group>.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawn, spawnSync } = require('node:child_process')
const native = require('./native.js'), { complete } = require('../../tools/pack.js')

// These tests install the app, remove it and delete its settings and history. Never on the PC of a person.
if (!native.WIN || process.env.GITHUB_ACTIONS !== 'true') { console.error('Only for a Windows computer of GitHub, which is thrown away afterwards.'); process.exit(2) }

const ROOT = path.resolve(__dirname, '../..'), NAME = 'EightMax Workbench', [part, ...rest] = process.argv.slice(2), o = {}
for (let i = 0; i < rest.length; i += 2) o[rest[i].replace(/^--/, '')] = rest[i + 1]
const OUT = path.resolve(o.out), MINUTES = Number(o.minutes || 30), TABLES = String(o.tables || 10), RELEASE = o.release && path.resolve(o.release), TOOLS = o.tools && path.resolve(o.tools), ONLY = o.only ? o.only.split(',') : []
// A space and a special letter are in every path of these tests, as they can be in the name of a person.
const BIG = path.join(process.env.RUNNER_TEMP || os.tmpdir(), 'EightMax é tests')      // on the runner on drive D:, with a lot of room
const HOME = path.join(fs.realpathSync.native(os.tmpdir()), 'EightMax é tests')        // on drive C:, where the program is installed. realpath: not RUNNER~1
const read = (file) => { try { return fs.readFileSync(file, 'utf8').replace(/^\ufeff/, '') } catch { return '' } }, json = (file) => { try { return JSON.parse(read(file)) } catch { return null } }
const fresh = (base, name) => { const at = path.join(base, name); native.remove(at); fs.mkdirSync(at, { recursive: true }); return at }
const released = (ending) => { const f = fs.readdirSync(RELEASE).filter((n) => ending.test(n)); if (f.length !== 1) throw new Error('One file like ' + ending + ' expected, found ' + f.length); return path.join(RELEASE, f[0]) }
/** Skips that are known and explained. Any other one is reported like a failure: a test that nobody ran must not look like a good one. */
const KNOWN = json(path.join(__dirname, 'known-skips.json')), known = (title) => native.IN_WINE || KNOWN.some((k) => title.includes(k.title))
/** Text of tests for the log of the job. Without the mark a line that begins with two colons would be an order to GitHub. */
const show = (text) => console.log(text.split(/\r?\n/).map((l) => '| ' + l.slice(0, 2000)).join('\n'))
process.env.EMW_PROBE = TOOLS ? path.join(TOOLS, 'launcher', 'tools', 'probe.exe') : ''

/** Runs a program to its end, for `minutes` at most. What it prints goes to <out>/<name>.txt. */
function run(name, file, args, { minutes = MINUTES, env = {}, cwd = BIG } = {}) {
  return new Promise((resolve) => {
    const from = Date.now(), log = path.join(OUT, name + '.txt'), to = fs.openSync(log, 'w'); let late = false, over = false
    const done = (code) => { if (over) return; over = true; clearTimeout(timer); fs.closeSync(to); const text = read(log), seconds = Math.round((Date.now() - from) / 1000); console.log(name + ': exit code ' + code + ' after ' + seconds + ' s' + (late ? ', ended by force' : '')); show(text.slice(-12000)); resolve({ code, late, seconds, text }) }
    const child = spawn(file, args, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', to, to] })
    const timer = setTimeout(() => { late = true; spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F']) }, minutes * 60000)
    child.on('error', (e) => { fs.writeSync(to, String(e)); done(null) }); child.on('exit', done)
  })
}
const powershell = (name, script, args, options) => run(name, 'powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', native.script(path.join(__dirname, script)), ...args], options)
/** The portable program as a user unpacks it. */
const portable = (at) => { native.unzip(released(/portable.*\.zip$/i), at); return path.join(at, NAME) }

const none = { passed: 0, failed: 0, skipped: 0, reasons: [], late: false }
const add = (a, b) => ({ passed: a.passed + b.passed, failed: a.failed + b.failed, skipped: a.skipped + b.skipped, reasons: [...a.reasons, ...b.reasons], late: a.late || b.late })
const lost = (r, what = '') => ({ ...none, failed: 1, late: r.late, reasons: [what + 'no result, exit code ' + r.code + (r.late ? ', ended by force' : '')] })
const short = (error) => String(error || '').split('\n')[0].slice(0, 300)
/** What "node --test --test-reporter=tap" has printed. Nothing counted is a failure too. */
function tap(name, r) {
  const n = (word) => Number((new RegExp('^# ' + word + ' (\\d+)$', 'm').exec(r.text) || [0, 0])[1]), all = (re) => [...r.text.matchAll(re)].map((m) => m[1].trim())
  if (!n('pass') || (r.code !== 0 && !n('fail') && !n('cancelled'))) return lost(r, name + ': ')
  const skips = [...all(/^\s*ok \d+ - (.*?) # SKIP/gm), ...all(/^\s*# (NOT TESTED.*)$/gm)], strange = skips.filter((s) => !known(s))
  return { passed: n('pass'), failed: n('fail') + n('cancelled') + strange.length, skipped: skips.length, late: r.late, reasons: [...all(/^\s*not ok \d+ - (.*)$/gm).map((t) => name + ': ' + t), ...strange.map((s) => name + ', skipped: ' + s)] }
}

const parts = {
  /** Sets the screen and writes down which computer this is. Nothing of it is a test: what could not be set is only said. */
  async machine() {
    await powershell('display', 'display.ps1', ['-Width', String(o.width || 1920), '-Height', String(o.height || 1080), '-ScalePercent', String(o.scale || 100), '-Out', path.join(OUT, 'display.json')], { minutes: 3 })
    await powershell('machine', 'machine.ps1', ['-Out', path.join(OUT, 'machine.json'), ...(o.guard === 'on' ? ['-Guard'] : [])], { minutes: 5 })
    const about = json(path.join(OUT, 'machine.json')), screen = json(path.join(OUT, 'display.json')); if (!about) return lost({ code: 'none' }, 'machine: ')
    fs.writeFileSync(path.join(OUT, 'machine.json'), JSON.stringify({ ...about, node: process.version, where: native.WHERE, screen: screen && { asked: screen.requested, before: screen.before, now: screen.after, scaling: screen.scaleResult } }, null, 1) + '\n')
    for (const f of ['display.json', 'display.txt', 'machine.txt']) fs.rmSync(path.join(OUT, f), { force: true })
    return { ...none, passed: 1 }
  },
  /** From the installation to the uninstallation, with ten tables: tests/system/windows.js. */
  async system() {
    const r = await run('system', process.execPath, [path.join(ROOT, 'tests/system/windows.js'), RELEASE, fresh(BIG, 'system'), '--tables', TABLES, '--seconds', '60', '--pc-test', '--shots', path.join(OUT, 'pictures'), '--out', path.join(OUT, 'system.json')]), x = json(path.join(OUT, 'system.json'))
    return x ? { passed: x.passed, failed: x.failed, skipped: x.notRun, late: r.late, reasons: [...x.results.filter((t) => !t.ok).map((t) => t.name + ': ' + short(t.error)), ...(x.notRun ? [x.notRun + ' parts were not reached'] : [])] } : lost(r)
  },
  /** The update that people do: the earlier release first, then this one over it, with everything that was saved: tests/system/update.js. */
  async update() {
    const r = await run('update', process.execPath, [path.join(ROOT, 'tests/system/update.js'), path.resolve(o.before), RELEASE, fresh(BIG, 'update'), '--helper', path.join(TOOLS, 'package', 'helper.exe'), '--shots', path.join(OUT, 'pictures'), '--out', path.join(OUT, 'update.json')]), x = json(path.join(OUT, 'update.json'))
    return x ? { passed: x.passed, failed: x.failed, skipped: x.notRun, late: r.late, reasons: [...x.results.filter((t) => !t.ok).map((t) => t.name + ': ' + short(t.error)), ...(x.notRun ? [x.notRun + ' parts were not reached'] : [])] } : lost(r)
  },
  /** Does solver 5.41 say here what it says on Linux, to the last digit? tests/solver/same-answers.js. */
  async 'same-answers'() {
    const at = portable(fresh(BIG, 'same answers')); complete(at)
    const r = await run('same-answers', process.execPath, [path.join(ROOT, 'tests/solver/same-answers.js'), path.join(at, 'app', 'solver', 'mwcli.exe'), path.join(OUT, 'same-answers.json')]), x = json(path.join(OUT, 'same-answers.json')); if (!x) return lost(r)
    return { passed: x.same, failed: x.questions - x.same, skipped: 0, late: r.late, reasons: x.different.slice(0, 5).map((d) => d.mode + ': ' + d.different.length + ' other numbers, the first one ' + d.different[0].join(' ')) }
  },
  /** Setup and uninstaller in every situation: the groups setup, upgrade and windows of tests/package. */
  async package() {
    const work = fresh(BIG, 'package'), build = fresh(BIG, 'package build'); native.copy(path.join(TOOLS, 'package'), work); native.copy(RELEASE, path.join(build, 'release'))
    fs.renameSync(portable(fresh(BIG, 'unpacked')), path.join(build, 'program')); complete(path.join(build, 'program')); let all = none      // the whole program, as after the first start
    for (const group of ONLY.length ? ONLY : ['setup', 'upgrade', 'windows']) all = add(all, tap(group, await run('package-' + group, process.execPath, ['--test', '--test-reporter=tap', path.join(ROOT, 'tests/package', group + '.test.js')], { minutes: MINUTES / 3, env: { PACKAGE_WORK: work, PACKAGE_BUILD: build, PACKAGE_SMALLS: path.join(work, 'smalls') } })))
    for (const at of fs.readdirSync(work).filter((n) => /^pictures/.test(n))) native.copy(path.join(work, at), path.join(OUT, at))
    return all
  },
  /** The launcher with the stand-in for the service, then with the real program. On drive C:, because start.test.js links and moves folders into the program folder of the user. */
  async launcher() {
    const work = fresh(HOME, 'launcher'); native.copy(path.join(TOOLS, 'launcher'), work)
    const r = await run('launcher', process.execPath, [path.join(ROOT, 'tests/launcher/run.js'), ...ONLY, '--shots', path.join(OUT, 'pictures')], { env: { EMW_WORK: work, EMW_PROGRAM: portable(fresh(HOME, 'portable')) } }), x = json(path.join(work, 'results.json')); if (!x) return lost(r)
    fs.copyFileSync(path.join(work, 'results.json'), path.join(OUT, 'launcher.json')); const bad = x.results.filter((t) => !t.ok), left = x.results.filter((t) => t.skipped), strange = left.filter((t) => !known(t.title))
    return { passed: x.results.length - bad.length - left.length, failed: bad.length + strange.length, skipped: left.length, late: r.late, reasons: [...bad.map((t) => t.group + ', ' + t.title + ': ' + short(t.error)), ...strange.map((t) => t.group + ', skipped: ' + t.title)] }
  },
  /** Microsoft Defender looks at Setup, ZIP, the unpacked program and the source ZIP, which holds the PowerShell scripts of the tests as text: defender.ps1. */
  async defender() {
    const r = await powershell('defender', 'defender.ps1', ['-Setup', released(/-Setup\.exe$/), '-Zip', released(/portable.*\.zip$/i), '-Source', released(/-source\.zip$/i), '-Out', OUT]), x = json(path.join(OUT, 'defender-scan.json')); if (!x) return lost(r)
    const list = (v) => (v ? [].concat(v) : []), scans = list(x.scans), saves = list(x.attachment), found = scans.filter((s) => s.exit !== 0 || s.threatsFound !== 0), gone = saves.filter((s) => !s.presentAfterWrite || !s.presentAfterSave || !/^0x0000000/.test(s.saveHresult || '')), detections = list(x.detections)
    return { passed: scans.length + saves.length - found.length - gone.length, failed: found.length + gone.length + detections.length + (scans.length ? 0 : 1), skipped: 0, late: r.late,
      reasons: [...found.map((s) => 'pass ' + s.pass + ', ' + s.target + ': ' + (list(s.threats).join(', ') || 'no clear answer') + ' (exit code ' + s.exit + ')'), ...gone.map((s) => 'saved like a download, ' + s.file + ': ' + (s.saveHresult || s.saveError || 'taken away')), ...detections.map((d) => 'detected: ' + d.threat)] }
  },
}

;(async () => {
  for (const at of [OUT, BIG, HOME]) fs.mkdirSync(at, { recursive: true })
  const from = Date.now(); let r; try { if (!parts[part]) throw new Error('unknown part ' + part); r = await parts[part]() } catch (e) { show(String(e.stack || e)); r = { ...none, failed: 1, reasons: [String(e.stack || e).slice(0, 2000)] } }
  const good = r.passed && !r.failed && !r.late; if (part === 'machine') { show(read(path.join(OUT, 'machine.json'))); process.exit(good ? 0 : 1) }
  const result = { format: 'm614-result', version: 1, part, class: r.late ? 'TIMED OUT' : good ? 'PASS' : 'FAIL', build: RELEASE ? json(path.join(RELEASE, 'BUILD-IDENTITY.json'))?.build ?? null : null, where: native.WHERE, minutes: +((Date.now() - from) / 60000).toFixed(1), passed: r.passed, failed: r.failed, skipped: r.skipped, reasons: r.reasons.slice(0, 40) }
  fs.writeFileSync(path.join(OUT, 'result.json'), JSON.stringify(result, null, 1) + '\n'); show(JSON.stringify(result, null, 1)); process.exit(good ? 0 : 1)
})()
