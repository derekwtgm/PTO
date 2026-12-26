#!/usr/bin/env node
'use strict'
// The long run (tests/system/stability.js) on a computer of GitHub. Nobody sees what a step of a job does before the step is over, and a job
// ends after six hours. So the run is a process of its own; several steps after each other wait and tell how far it is; and its state is saved
// from time to time, so that a second job can go on with it when the first one was cut off.
//   node tests/windows/long.js start --at <folder> --release <folder> --tools <folder> --minutes <n> --tables <n> [--state <folder with saved states>]
//   node tests/windows/long.js watch <1 to 12> --at <folder>         waits until this part of the time is over, or the run
//   node tests/windows/long.js save --at <folder> --to <new folder>  a copy of the state, while the run goes on
//   node tests/windows/long.js finish --at <folder> --out <folder>   waits for the end, stops what is still running, writes result.json for report.js
// For $GITHUB_OUTPUT: finished (start: there is nothing left to do), running and now (watch), left (finish: the run is not at its end).
// For trials: --program <folder> instead of --release, --span <minutes of a part>, --runs <file> instead of stability.js.
const fs = require('node:fs'), path = require('node:path'), { spawn } = require('node:child_process'), native = require('./native.js')

const PARTS = 12, SPAN = 27          // together 324 minutes; before and after them a job has some work, too, and at most 360 minutes
const SILENT = 10 * 60000            // stability.js writes its state every minute, but not while it checks the recorded hands
const [what, ...rest] = process.argv.slice(2), extra = rest.includes('--') ? rest.splice(rest.indexOf('--')).slice(1) : [], number = what === 'watch' ? Number(rest.shift()) : 0, o = {}
for (let i = 0; i < rest.length; i += 2) o[rest[i].replace(/^--/, '')] = rest[i + 1]
if (!['start', 'hold', 'watch', 'save', 'finish'].includes(what) || !o.at) { console.error('node tests/windows/long.js start|watch|save|finish --at <folder> ..., see its first lines'); process.exit(2) }
const AT = path.resolve(o.at), RUN = path.join(AT, 'run'), NOTE = path.join(AT, 'note.json'), OVER = path.join(AT, 'over.json'), OUTPUT = path.join(AT, 'output.txt')

const wait = (ms) => new Promise((r) => setTimeout(r, ms)), text = (file) => { try { return fs.readFileSync(file, 'utf8') } catch { return '' } }, get = (file) => { try { return JSON.parse(text(file)) } catch { return null } }
/** As a whole: another process may read the file at any moment. */
const put = (file, x) => { fs.writeFileSync(file + '.new', JSON.stringify(x, null, 1) + '\n'); fs.renameSync(file + '.new', file) }
const note = get(NOTE) || {}, remember = (x) => put(NOTE, Object.assign(note, x)), over = () => get(OVER), minutes = () => Math.round((Date.now() - note.startedAt) / 6000) / 10
const tell = (kind, title, t) => console.log('::' + kind + ' title=' + title + '::' + t.replaceAll('%', '%25').replaceAll('\n', '%0A')), outputs = (x) => { if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, Object.entries(x).map(([k, v]) => k + '=' + v + '\n').join('')) }
/** Without the mark a line that begins with two colons would be an order to GitHub. */
const show = (t) => { if (t) console.log(t.trimEnd().split(/\r?\n/).map((l) => '| ' + l.slice(0, 2000)).join('\n')) }

/** How far the run is, in one sentence, and how much has gone wrong. */
function progress() {
  const s = get(path.join(RUN, 'state.json')); if (!s) return { text: 'the run has not told anything yet', wrong: 0, at: note.startedAt }
  const bad = [[s.stepsFailed, 'failed steps'], [s.problems, 'problems'], [s.stoodStill, 'standstills'], [s.crashes, 'crashes']].filter(([n]) => n)
  return { text: s.playedMinutes + ' of ' + s.ofMinutes + ' minutes played, ' + s.stepsDone + ' things done to the app, ' + (bad.length ? bad.map(([n, k]) => n + ' ' + k).join(', ') : 'nothing wrong') + (s.session ? '; game ' + s.session : ''), wrong: bad.reduce((n, [x]) => n + x, 0), last: s.lastProblem, at: Date.parse(s.at) }
}
const lines = (at) => text(path.join(at, 'journal.jsonl')).split('\n').map((l) => { try { return JSON.parse(l) } catch { return null } }).filter(Boolean)
/** The saved state that is the furthest, whatever its name is. */
function newest(folder) {
  const all = fs.existsSync(folder) ? fs.readdirSync(folder).map((n) => ({ name: n, at: path.join(folder, n) })).map((x) => ({ ...x, lines: lines(x.at) })).filter((x) => x.lines.length) : []
  return all.sort((a, b) => b.lines.at(-1).at - a.lines.at(-1).at)[0] || null
}
/** The program that is tested, as a user unpacks it. */
function unpacked() {
  if (o.program) return path.resolve(o.program)
  const zips = fs.readdirSync(o.release).filter((n) => /portable.*\.zip$/i.test(n)), to = path.join(AT, 'unpacked'); if (zips.length !== 1) throw new Error('One portable ZIP expected, found ' + zips.length)
  native.remove(to); fs.mkdirSync(to, { recursive: true }); native.unzip(path.join(o.release, zips[0]), to); return path.join(to, fs.readdirSync(to)[0])
}

const actions = {
  start() {
    if (fs.existsSync(NOTE)) throw new Error('There is a run in this folder already'); fs.mkdirSync(AT, { recursive: true })
    const old = o.state && newest(o.state), liar = path.join(path.resolve(o.tools || AT), 'lying-solver.exe'); let args = [RUN, '--continue']
    if (old && old.lines.some((l) => l.t === 'end')) { outputs({ finished: true }); console.log('The run has reached its end in an earlier job: ' + old.name); return 0 }
    if (old) { native.copy(old.at, RUN); native.copy(unpacked(), path.join(RUN, 'program')) } else args = [unpacked(), RUN, '--minutes', o.minutes, '--tables', o.tables, '--window']
    if (fs.existsSync(liar)) args.push('--liar', liar)
    remember({ startedAt: Date.now(), probe: o.tools ? path.join(path.resolve(o.tools), 'launcher', 'tools', 'probe.exe') : '', span: Number(o.span || SPAN), shown: 0, wrong: old ? progress().wrong : 0, from: old ? old.name : null })
    // Nothing of this step may stay open in it, or GitHub would wait here for the end of the run: no input, no output, a group of its own.
    spawn(process.execPath, [__filename, 'hold', '--at', AT, '--', path.resolve(o.runs || path.join(__dirname, '../system/stability.js')), ...args], { detached: true, stdio: 'ignore', windowsHide: true }).unref()
    outputs({ finished: false }); console.log(old ? 'The run goes on with ' + old.name + ': ' + progress().text : 'The run has begun: ' + o.minutes + ' minutes, ' + o.tables + ' tables'); return 0
  },
  /** Not for people: the process that starts stability.js and writes down how it ended. */
  hold() {
    const to = fs.openSync(OUTPUT, 'a'), c = spawn(process.execPath, extra, { cwd: AT, stdio: ['ignore', to, to], windowsHide: true }); remember({ holder: process.pid, pid: c.pid })
    return new Promise((r) => { const done = (code, signal, error) => { put(OVER, { code, signal, error, at: Date.now() }); r(0) }; c.on('error', (e) => done(null, null, e.message)); c.on('exit', (code, signal) => done(code, signal)) })
  },
  async watch() {
    const end = note.startedAt + number * note.span * 60000; if (!(number >= 1 && number <= PARTS)) throw new Error('watch needs a number from 1 to ' + PARTS)
    while (!over() && Date.now() < end) await wait(Math.min(2000, note.span * 5000))
    const x = over(), p = progress(), news = text(OUTPUT).slice(note.shown); show(news.slice(-20000)); if (x && note.told) { outputs({ running: false, now: 'the run is over' }); console.log('The run is over.'); return 0 }
    const silent = !x && Date.now() - p.at > SILENT, bad = p.wrong > note.wrong || silent || (x && x.code !== 0)
    const told = minutes() + ' min: ' + p.text + (x ? '; the run is over' + (x.code === 0 ? '' : ', exit code ' + x.code) : silent ? '; no sign of life for ' + Math.round((Date.now() - p.at) / 60000) + ' minutes' : '') + (p.wrong > note.wrong && p.last ? '; the last one: ' + p.last.slice(0, 500) : '')
    tell(bad ? 'error' : 'notice', 'long run, part ' + number + ' of ' + PARTS, told); outputs({ running: !x, now: p.text.replace(/;.*/s, '') })
    remember({ shown: note.shown + news.length, wrong: p.wrong, told: Boolean(x) }); return bad ? 1 : 0
  },
  /** What a run needs to go on elsewhere: everything but the program. In this order, because a game that was checked meanwhile moves from "files" to "checked". */
  save() {
    const to = path.resolve(o.to), skip = new Set(['program', 'wine', 'running.json', 'service.json', 'address.txt', 'display.json']); if (fs.existsSync(to)) throw new Error('This folder is there already: ' + to); fs.mkdirSync(to, { recursive: true })
    const names = fs.readdirSync(RUN).filter((n) => !skip.has(n) && !n.endsWith('.new')), order = (n) => ['files', 'checked', 'data'].indexOf(n), rank = (n) => (order(n) < 0 ? 3 : order(n)), lost = []
    const one = (a, b) => { try { fs.copyFileSync(a, b) } catch (e) { lost.push(path.relative(RUN, a) + ': ' + e.code) } }      // removed, or being written, just now
    for (const n of names.sort((a, b) => rank(a) - rank(b))) { const a = path.join(RUN, n), b = path.join(to, n); if (fs.statSync(a).isDirectory()) native.mirror(a, b, one); else one(a, b) }
    if (!lines(to).length || !get(path.join(to, 'plan.json'))) throw new Error('The run has no state that could be saved')
    console.log('Saved: ' + progress().text + (lost.length ? '. Not copied: ' + lost.slice(0, 5).join(', ') : '')); return 0
  },
  async finish() {
    const out = path.resolve(o.out); fs.mkdirSync(out, { recursive: true }); while (!over() && Date.now() < note.startedAt + PARTS * note.span * 60000) await wait(Math.min(2000, note.span * 5000))
    const x = over(), took = minutes(), p = progress(); if (!x) { native.kill([note.holder, note.pid].filter(Boolean)); await wait(1000); if (native.WIN) { process.env.EMW_PROBE = note.probe; native.kill(native.below(path.join(RUN, 'program'))) } }
    show(text(OUTPUT).slice(note.shown).slice(-20000)); const r = get(path.join(RUN, 'result.json')), plan = get(path.join(RUN, 'plan.json')), limits = r ? r.limits : [], of = (v) => limits.filter((l) => l.verdict === v)
    const verdict = !x ? 'NOT FINISHED' : x.code === 0 && r && r.complete ? 'PASS' : 'FAIL'
    const reasons = [...(!x ? [p.text] : r && r.complete ? [] : ['the run did not reach its end: ' + (x.error || 'exit code ' + x.code) + (r && r.gaveUp ? ', ' + r.gaveUp : ''), ...text(OUTPUT).trim().split('\n').slice(-5).map((l) => l.slice(0, 300))]), ...of('failed').map((l) => l.limit + ': ' + l.value), ...of('not tested').map((l) => 'not tested: ' + l.limit + ': ' + l.value)]
    const result = { format: 'm614-result', version: 1, part: 'long', class: verdict, build: plan?.program?.build ?? null, where: native.WHERE, minutes: took, passed: of('passed').length, failed: of('failed').length + (x && !(r && r.complete) ? 1 : 0), skipped: of('not tested').length, reasons: reasons.slice(0, 40) }
    fs.writeFileSync(path.join(out, 'result.json'), JSON.stringify(result, null, 1) + '\n'); show(JSON.stringify(result, null, 1))
    for (const [from, to] of [['run/result.json', 'long.json'], ['run/result.txt', 'long.txt'], ['run/state.json', 'state.json'], ['run/plan.json', 'plan.json'], ['run/journal.jsonl', 'journal.jsonl'], ['output.txt', 'output.txt'], ...(fs.existsSync(RUN) ? fs.readdirSync(RUN).filter((n) => /^standstill-/.test(n)).map((n) => ['run/' + n, n]) : [])]) if (fs.existsSync(path.join(AT, from))) fs.copyFileSync(path.join(AT, from), path.join(out, to))
    if (verdict !== 'PASS' && fs.existsSync(path.join(RUN, 'data', 'logs'))) native.copy(path.join(RUN, 'data', 'logs'), path.join(out, 'logs'))
    outputs({ left: !x }); if (!x) tell('warning', 'long run', 'not at its end when the time of this job was over: ' + p.text); return verdict === 'FAIL' ? 1 : 0
  },
}

Promise.resolve().then(actions[what]).then((code) => { process.exitCode = code }, (e) => { console.error(e); tell('error', 'long run', e.message); process.exitCode = 1 })
