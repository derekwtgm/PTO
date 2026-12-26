'use strict'
// long.js with a small stand-in for stability.js: it is started, told about, saved, cut off and continued like the real run on a computer of GitHub.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawnSync } = require('node:child_process')
const LONG = path.join(__dirname, 'long.js'), at = fs.mkdtempSync(path.join(os.tmpdir(), 'emw long ')); test.after(() => fs.rmSync(at, { recursive: true, force: true }))

// The stand-in plays a tenth of a minute every 100 ms. What it is asked to do besides stands in the file "mode" of the program folder.
const STANDIN = path.join(at, 'standin.js'), PROGRAM = path.join(at, 'program'); fs.mkdirSync(PROGRAM)
fs.writeFileSync(STANDIN, `
const fs = require('fs'), path = require('path'), args = process.argv.slice(2), more = args.includes('--continue'), work = args[more ? 0 : 1], f = (n) => path.join(work, n), put = (n, x) => fs.writeFileSync(f(n), JSON.stringify(x)), add = (x) => fs.appendFileSync(f('journal.jsonl'), JSON.stringify({ at: Date.now(), ...x }) + '\\n')
if (!more) { fs.mkdirSync(f('data/logs'), { recursive: true }); fs.mkdirSync(f('files')); fs.cpSync(args[0], f('program'), { recursive: true }); put('plan.json', { minutes: Number(args[3]), args, program: { build: 'b'.repeat(16) } }) }
const mode = fs.readFileSync(f('program/mode'), 'utf8'), { minutes } = JSON.parse(fs.readFileSync(f('plan.json'))); console.log('::error::this line must not become an order to GitHub'); if (mode === 'broken') { console.error('nothing works here'); process.exit(2) }
let played = more ? JSON.parse(fs.readFileSync(f('state.json'))).playedMinutes : 0; put('running.json', { pid: process.pid }); fs.writeFileSync(f('data/logs/launcher.log'), 'log of the app'); fs.writeFileSync(f('files/game.jsonl'), 'a hand'); add({ t: 'start', args })
setInterval(() => {
  played = Math.round(played * 10 + 1) / 10; const bad = mode === 'bad' && played > 0.3 ? 1 : 0, over = played >= minutes
  put('state.json.new', { at: new Date().toISOString(), playedMinutes: played, ofMinutes: minutes, session: '1 of 2: a game', stepsDone: 3, stepsFailed: 0, problems: bad, stoodStill: 0, crashes: 0, lastProblem: bad ? 'a table waits' : null }); fs.renameSync(f('state.json.new'), f('state.json')); add({ t: 'sample', played })
  if (!over) return
  add({ t: 'end' }); put('result.json', { complete: true, verdict: bad ? 'failed' : 'passed', limits: [{ limit: 'The program never ends by itself', value: 'none', verdict: 'passed' }, { limit: 'Memory', value: '5 minutes', verdict: 'not tested' }, { limit: 'Never without a reason', value: bad + ' problem', verdict: bad ? 'failed' : 'passed' }] }); fs.writeFileSync(f('result.txt'), 'in words'); console.log('finished'); process.exit(bad)
}, 100)`)

const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8')), folder = (name) => path.join(at, name), alive = (pid) => { try { return !/\) Z /.test(fs.readFileSync('/proc/' + pid + '/stat', 'utf8')) } catch { return false } }      // Z: ended, only its number is still there
/** One step of the job. */
function step(what, name, ...args) {
  const file = folder('output'); fs.writeFileSync(file, ''); const from = Date.now(), r = spawnSync(process.execPath, [LONG, ...what.split(' '), '--at', folder(name), ...args], { encoding: 'utf8', env: { ...process.env, GITHUB_OUTPUT: file }, timeout: 60000 })
  return { code: r.status, text: r.stdout, error: r.stderr, ms: Date.now() - from, orders: r.stdout.split('\n').filter((l) => l.startsWith('::')), out: Object.fromEntries(fs.readFileSync(file, 'utf8').trim().split('\n').map((l) => l.split('='))) }
}
const start = (name, mode, minutes, span, ...more) => { fs.writeFileSync(path.join(PROGRAM, 'mode'), mode); return step('start', name, '--program', PROGRAM, '--runs', STANDIN, '--minutes', String(minutes), '--tables', '7', '--span', String(span), ...more) }

test('a good run: the first step does not wait, the others tell how far it is, the last one judges', () => {
  const s = start('good', 'good', 2, 0.02); assert.ok(!fs.existsSync(folder('good/over.json')), 'it came back before the end'); assert.equal(s.code, 0, s.error); assert.equal(s.out.finished, 'false'); assert.match(s.text, /2 minutes, 7 tables/)
  const one = step('watch 1', 'good'); assert.equal(one.code, 0, one.text); assert.equal(one.out.running, 'true'); assert.match(one.out.now, /^\d(\.\d)? of 2 minutes played, 3 things done to the app, nothing wrong$/); assert.equal(one.orders.length, 1); assert.match(one.orders[0], /^::notice title=long run, part 1 of 12::.*game 1 of 2: a game$/); assert.match(one.text, /^\| ::error::/m)
  const two = step('watch 12', 'good'); assert.equal(two.code, 0); assert.equal(two.out.running, 'false'); assert.match(two.orders[0], /2 of 2 minutes played.*the run is over/); assert.ok(!two.text.includes('| ::error::'), 'only what is new')
  const three = step('watch 3', 'good'); assert.deepEqual([three.code, three.orders, three.out.now], [0, [], 'the run is over'])
  const end = step('finish', 'good', '--out', folder('good out')), r = read(folder('good out/result.json')); assert.equal(end.code, 0); assert.equal(end.out.left, 'false'); assert.deepEqual({ ...r, where: 0, minutes: 0 }, { format: 'm614-result', version: 1, part: 'long', class: 'PASS', build: 'b'.repeat(16), where: 0, minutes: 0, passed: 2, failed: 0, skipped: 1, reasons: ['not tested: Memory: 5 minutes'] })
  assert.deepEqual(fs.readdirSync(folder('good out')).sort(), ['journal.jsonl', 'long.json', 'long.txt', 'output.txt', 'plan.json', 'result.json', 'state.json']); assert.deepEqual(read(folder('good/run/plan.json')).args.slice(2), ['--minutes', '2', '--tables', '7', '--window'])
})

test('something goes wrong: the step that sees it first fails, the next one does not, and the result says what it was', () => {
  start('bad', 'bad', 8, 0.02); const one = step('watch 1', 'bad'); assert.equal(one.code, 1); assert.match(one.orders[0], /^::error .*1 problems.*the last one: a table waits$/); assert.equal(step('save', 'bad', '--to', folder('bad states/one')).code, 0)
  const two = step('watch 2', 'bad'); assert.equal(two.code, 0, 'nothing new'); assert.match(two.orders[0], /^::notice .*1 problems/)
  const end = step('finish', 'bad', '--out', folder('bad out')), r = read(folder('bad out/result.json')); assert.equal(end.code, 1); assert.equal(r.class, 'FAIL'); assert.deepEqual([r.failed, r.reasons[0]], [1, 'Never without a reason: 1 problem']); assert.equal(fs.readFileSync(folder('bad out/logs/launcher.log'), 'utf8'), 'log of the app')
  start('bad again', 'bad', 8, 0.02, '--state', folder('bad states')); const next = step('watch 1', 'bad again'); assert.match(next.orders[0], /^::notice .*1 problems/, 'the job that goes on does not call it new either'); assert.equal(next.code, 0); assert.equal(step('finish', 'bad again', '--out', folder('bad again out')).code, 1)
})

test('a run that cannot begin is told at once, with its last words', () => {
  start('broken', 'broken', 3, 1); const one = step('watch 1', 'broken'); assert.ok(one.ms < 40000, 'it does not wait until its time is over'); assert.equal(one.code, 1); assert.match(one.orders[0], /the run is over, exit code 2/)
  const end = step('finish', 'broken', '--out', folder('broken out')), r = read(folder('broken out/result.json')); assert.equal(end.code, 1); assert.equal(r.class, 'FAIL'); assert.equal(r.failed, 1); assert.match(r.reasons.join(), /did not reach its end: exit code 2.*nothing works here/)
})

test('the time of the job is over: everything is stopped, and another job goes on with the saved state that is the furthest', () => {
  start('first', 'good', 12, 0.02); step('watch 1', 'first'); const states = folder('states'), [a, b] = ['long-state-1-2', 'long-state-1-1'].map((n) => path.join(states, n)); fs.mkdirSync(states)      // the names do not say which one is newer
  let s = step('save', 'first', '--to', b); assert.equal(s.code, 0, s.error); assert.deepEqual(fs.readdirSync(b).sort(), ['data', 'files', 'journal.jsonl', 'plan.json', 'state.json']); assert.notEqual(step('save', 'first', '--to', b).code, 0, 'never over an older one')
  fs.renameSync(b, a); step('watch 2', 'first'); s = step('save', 'first', '--to', b); const saved = read(path.join(b, 'state.json')).playedMinutes; assert.ok(saved > read(path.join(a, 'state.json')).playedMinutes)
  const note = read(folder('first/note.json')); note.startedAt -= 12 * note.span * 60000; fs.writeFileSync(folder('first/note.json'), JSON.stringify(note))
  const end = step('finish', 'first', '--out', folder('first out')), r = read(folder('first out/result.json')); assert.equal(end.code, 0); assert.equal(end.out.left, 'true'); assert.equal(r.class, 'NOT FINISHED'); assert.match(r.reasons[0], /of 12 minutes played/); assert.ok(!alive(note.pid) && !alive(note.holder), 'nothing is left running')
  s = start('second', 'good', 99, 1, '--state', states); assert.equal(s.code, 0, s.error); assert.match(s.text, /goes on with long-state-1-1/); const over = step('watch 1', 'second'); assert.equal(over.code, 0, over.text); assert.match(over.orders[0], /12 of 12 minutes played/)
  const begins = fs.readFileSync(folder('second/run/journal.jsonl'), 'utf8').split('\n').filter((l) => l.includes('"start"')).map((l) => JSON.parse(l).args); assert.equal(begins.length, 2); assert.deepEqual(begins[1], [folder('second/run'), '--continue']); assert.equal(step('finish', 'second', '--out', folder('second out')).code, 0)
  step('save', 'second', '--to', path.join(states, 'long-state-2-end')); s = start('third', 'good', 6, 1, '--state', states); assert.equal(s.out.finished, 'true'); assert.ok(!fs.existsSync(folder('third/run')), 'nothing is started for a run that is over')
})
