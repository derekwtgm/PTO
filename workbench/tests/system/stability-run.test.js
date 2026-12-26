'use strict'
// The long run (stability.js) itself, two minutes long, with the real app and the real solver on Linux: interrupted four times at bad moments it
// goes on and knows everything; and an app that is ill on purpose (it stands still, does not answer, ends) is found out every time.
//   EMW_INPUTS  folder with the pinned solver files; without it there is nothing to run
// On a busy computer many answers come too late. Then the run rightly says "failed" for the limit of 99.9 %; these tests look at the other limits, and
// then the first one plays one table with the solver version that needs the least work, and both get more time before something is called a standstill.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawn } = require('node:child_process')
const { sessionsIn, auditFiles } = require('./audit.js'), { get } = require('./stability-files.js'), { progressOf } = require('./stability-result.js')

const INPUTS = process.env.EMW_INPUTS, skip = !INPUTS && 'needs EMW_INPUTS', folder = fs.mkdtempSync(path.join(process.env.EMW_TEST_DIR || os.tmpdir(), 'long run (2) ')), RUN = path.join(__dirname, 'stability.js'), BUSY = ['time', 'unasked'], CROWDED = os.loadavg()[0] > 2 * os.availableParallelism()
test.after(() => fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 }))
const lines = (work) => { try { return fs.readFileSync(path.join(work, 'journal.jsonl'), 'utf8').split('\n').slice(0, -1).flatMap((l) => { try { return [JSON.parse(l)] } catch { return [] } }) } catch { return [] } }

/** One start of the run. at(lines) -> true: it is ended with this signal, in the middle of whatever it does. Resolves to { code, signal, text }. */
function start(args, work, at = null, signal = 'SIGKILL') {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [RUN, ...args], { stdio: ['ignore', 'pipe', 'pipe'] }), before = lines(work).length; let text = '', timer = null
    for (const s of [child.stdout, child.stderr]) s.on('data', (d) => { text += d }); if (at) timer = setInterval(() => { if (at(lines(work).slice(before))) { clearInterval(timer); child.kill(signal) } }, 40)
    child.on('close', (code, by) => { clearInterval(timer); resolve({ code, signal: by, text }) })
  })
}
/** Processes that were started from this folder and still run. */
const left = (work) => fs.readdirSync('/proc').filter((d) => /^\d+$/.test(d) && Number(d) !== process.pid).filter((d) => { try { return fs.readFileSync('/proc/' + d + '/cmdline', 'utf8').includes(work + '/program') } catch { return false } })
const app = (name) => { const dir = path.join(folder, name); require('../../tools/tree.js').build('linux', dir, INPUTS); return path.join(dir, 'app') }
const verdicts = (r) => Object.fromEntries(r.limits.map((l) => [l.id, l.verdict]))

test('ended by force three times and stopped once, always while something is being done: it goes on, and all of it is checked', { skip }, async () => {
  const work = path.join(folder, 'run'), one = await start([app('good'), work, '--minutes', '2', '--tables', CROWDED ? '1' : '3', '--steps', 'pause,no-solver,hold,stop,kill-service', ...(CROWDED ? ['--slower', '4', '--solver', '5.39'] : [])], work, (l) => l.some((x) => x.t === 'step' && x.kind === 'no-solver')); assert.equal(one.signal, 'SIGKILL', one.text)
  // at this moment the solver program is not at its place, and the service may still play. A second run in the same folder is refused, whatever it wants.
  assert.notEqual(get(path.join(work, 'result.json'))?.complete, true); const other = await start([app('other'), work], work); assert.equal(other.code, 2); assert.match(other.text, /There is a run in this folder already\. Go on with it: --continue/)
  const two = await start([work, '--continue'], work, (l) => l.some((x) => x.t === 'sample')); assert.equal(two.signal, 'SIGKILL', two.text); fs.appendFileSync(path.join(work, 'journal.jsonl'), '{"t":"sample","at":17')      // and the last line was only half written
  const three = await start([work, '--continue'], work, (l) => l.some((x) => x.t === 'game'), 'SIGTERM'); assert.equal(three.code, 3, three.text); assert.deepEqual(left(work), [], 'a run that is stopped ends the app')
  // and once more when the last game is over, but the program is still open and its hands are not checked yet (a quick computer may be finished by then)
  const four = await start([work, '--continue'], work, (l) => l.some((x) => x.t === 'end')); assert.ok(lines(work).some((x) => x.t === 'end'), four.text); if (four.signal) assert.notEqual(get(path.join(work, 'state.json')).what, 'finished')
  const five = await start([work, '--continue'], work); assert.ok([0, 1].includes(five.code), five.text); assert.deepEqual(left(work), [])
  const r = get(path.join(work, 'result.json')), v = verdicts(r), text = fs.readFileSync(path.join(work, 'result.txt'), 'utf8'); for (const id of ['crash', 'freeze', 'silent', 'twice', 'table', 'illegal', 'stale', 'records', 'recovery', 'length', 'checked']) assert.equal(v[id], 'passed', id + '\n' + text); assert.equal(v.memory, 'not tested', 'two minutes say nothing about memory')
  assert.equal(five.code, BUSY.every((id) => v[id] === 'passed') ? 0 : 1); assert.deepEqual(r.interruptions.filter((x) => /cut off|on request/.test(x.why)).map((x) => x.why), ['the test was cut off', 'the test was cut off', 'the test was stopped on request']); assert.ok(r.playedMinutes >= 2 && r.playedMinutes < 2.5)
  assert.deepEqual(progressOf(get(path.join(work, 'plan.json')), lines(work)).torn, [], 'the computer did not begin anew, so nothing may be missing'); assert.deepEqual([r.lostHands, r.lostGames], [0, 0])
  // the history of the app, checked once more from the beginning, says the same, so nothing is missing; what was checked and had no fault is not kept a second time
  assert.deepEqual(fs.readdirSync(path.join(work, 'files')), []); const all = sessionsIn(path.join(work, 'data', 'history')); let hands = 0, decisions = 0; for (const s of all) { const a = await auditFiles(s.files); hands += a.counts.hands; decisions += a.counts.decisions } assert.deepEqual([r.hands, r.decisions], [hands, decisions]); assert.ok(hands > 20 && all.length >= 5)
  const again = await start([work, '--continue'], work); assert.equal(again.code, five.code, 'a finished run only shows its result'); assert.match(again.text, /Long run: /); assert.equal(get(path.join(work, 'state.json')).what, 'finished')
})

test('an app that stands still, that never hears from its solver, that ends by itself, and that lets one table stand still', { skip }, async () => {
  const program = app('ill'), service = path.join(program, 'service'), work = path.join(folder, 'ill run'), change = (file, from, to) => { const f = path.join(service, file), s = fs.readFileSync(f, 'utf8'); assert.equal(s.split(from).length, 2, file + ' has changed: ' + from); fs.writeFileSync(f, s.replace(from, () => to)) }
  // Every life of the service has another illness, which breaks out when every table has played some hands; the fifth one is healthy. One minute, so that there is
  // one game only, and the illness that takes longest to be noticed comes last.
  fs.writeFileSync(path.join(service, 'illness.js'), `const fs = require('node:fs'), file = __dirname + '/lives', life = fs.existsSync(file) ? fs.statSync(file).size : 0, kind = ['all', 'silent', 'end', 'one'][life]; fs.appendFileSync(file, 'x')
const hands = {}, ill = () => Object.values(hands).filter((n) => n > 2).length === 3, never = () => new Promise(() => {})
module.exports = { deal: (t) => { hands[t.id] = (hands[t.id] || 0) + 1; if (ill() && kind === 'end') process.exit(7); return ill() && (kind === 'all' || (kind === 'one' && t.id === 2)) ? never() : null }, ask: () => ill() && kind === 'silent' ? never() : null }`)
  change('session.js', 'async #deal(run, t) {', "async #deal(run, t) { await require('./illness.js').deal(t)"); change('session.js', 'try { answer = await this.#solver.decide({', "try { await require('./illness.js').ask(); answer = await this.#solver.decide({")
  // The solver of the tests answers at once, so that nothing but the illness makes the tables wait, whatever else this computer has to do.
  for (const [from, to] of [['hands.js', 'standin.js'], ['numbers.js', 'numbers.js']]) fs.writeFileSync(path.join(service, to), fs.readFileSync(path.join(__dirname, '../core', from), 'utf8').replaceAll('../../app/service/', './')); fs.appendFileSync(path.join(service, 'solver.js'), `
const { StandIn } = require('./standin.js'), quick = new StandIn({ delay: 30 })
module.exports.Solver = class extends module.exports.Solver { status() { return { ...super.status(), build: quick.status().build } } decide(q) { return quick.decide(q) } ask(q) { return quick.ask(q) } }
`)
  const { code, text } = await start([program, work, '--minutes', '1', '--tables', '3', '--steps', 'none', '--slower', CROWDED ? '2' : '1'], work); assert.equal(code, 1, text)
  const r = get(path.join(work, 'result.json')), v = verdicts(r); for (const id of ['crash', 'freeze', 'silent']) assert.equal(v[id], 'failed', id + '\n' + text); for (const id of ['twice', 'table', 'illegal', 'stale', 'records', 'length', 'checked']) assert.equal(v[id], 'passed', id + '\n' + text)
  // An app that never hears from its solver decides nothing either. Whether both are noticed at the same look depends on the moment at which the app was last heard.
  const seen = lines(work).filter((x) => x.t === 'freeze' || x.t === 'crash').map((x) => x.t === 'crash' ? 'crash' : x.kinds.join().replace('freeze,silent', 'silent')); assert.deepEqual(seen, ['freeze', 'silent', 'crash', 'table'], text); for (const n of [1, 2, 3]) assert.ok(get(path.join(work, 'standstill-' + n + '.json')), 'what was known at that moment is kept')
  assert.match(text, /^failed +Play never stands still: /m); assert.match(text, /^Long run: FAILED/m); assert.deepEqual(left(work), [])
})
