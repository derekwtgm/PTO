'use strict'
// Do results survive the way over notices and the log of a job? The answers of GitHub are made here in the form it really sends (looked
// at on 25 December 2026): notices newest first, cut off after 4,096 characters, only ten for each step.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawnSync } = require('node:child_process'), { randomBytes } = require('node:crypto')
const { lines, together, choose, NOTICE, LOG, OVER } = require('./report.js')

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'report-')); test.after(() => fs.rmSync(temp, { recursive: true, force: true }))
const file = (name, data) => ({ name, data: Buffer.isBuffer(data) ? data : Buffer.from(typeof data === 'string' ? data : JSON.stringify(data)) })
const RESULT = { format: 'm614-result', part: 'system', class: 'FAIL', build: '0123456789abcdef', where: 'Windows Server', passed: 15, failed: 1, skipped: 2, reasons: ['Pause and Resume with the mouse'] }
const FILES = [file('result.json', RESULT), file('machine.json', { system: 'Windows Server', processor: 'x'.repeat(300) }), file('system.txt', 'ok   Käse ä^b;c,d=e\r\nFAIL {"a":1}\n'), file('numbers.json', { list: randomBytes(4000).toString('hex') }), file('pictures/one.jpg', randomBytes(9000)), file('empty.txt', '')]

/** What GitHub makes of the lines that the steps of a job have printed. */
function annotations(steps, more = []) {
  const kept = steps.flatMap((printed) => printed.filter((l) => l.startsWith('::notice ')).slice(0, 10)).map((l) => /^::notice title=(.*?)::(.*)$/s.exec(l))
  return [...more, ...kept.map(([, title, message]) => ({ path: '.github', start_line: 1, annotation_level: 'notice', title, message: message.slice(0, 4096), raw_details: '' }))].reverse()
}
/** The log of a job, as it can be read when the job has ended. */
const jobLog = (steps) => '\ufeff' + steps.flat().map((l, i) => '2026-12-25T20:50:' + String(i % 60).padStart(2, '0') + '.4650361Z ' + l.replace(/^::notice .*?::/, '##[notice]').slice(0, 4106)).join('\n') + '\n'
const printed = (args) => { const r = spawnSync(process.execPath, [path.join(__dirname, 'report.js'), ...args], { encoding: 'utf8', maxBuffer: 1 << 26 }); assert.equal(r.status, 0, r.stderr); return r.stdout.trimEnd().split('\n') }
const same = (got, want) => { assert.deepEqual([...got.keys()].sort(), want.map((f) => f.name).sort()); for (const f of want) assert.ok(f.data.equals(got.get(f.name)), f.name) }
const folder = (name, files) => { const at = path.join(temp, name); for (const f of files) { const to = path.join(at, f.name); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, f.data) } return at }

test('files come back unchanged from notices, newest first, between other ones', () => {
  const all = lines('main', FILES, NOTICE); assert.ok(all.length > 1 && all.length <= 10); for (const l of all) assert.ok(l.length <= 3900 && !/[%\r\n]/.test(l), l.slice(0, 80))
  const answer = annotations([all.map((l, i) => '::notice title=results main ' + (i + 1) + '::' + l)], [{ annotation_level: 'failure', title: '', message: 'Process completed with exit code 1.' }])
  const [set, ...others] = together(answer.map((a) => a.message)); assert.equal(others.length, 0); assert.equal(set.set, 'main'); assert.equal(set.problem, null); same(set.files, FILES)
})

test('files come back unchanged from the log of a job, also when it has them twice', () => {
  const all = lines('all', FILES, LOG); for (const l of all) assert.ok(l.length <= 1400); const log = jobLog([['Run node tests/windows/report.js', ...all], all])
  const sets = together([log]); assert.equal(sets.length, 1); assert.equal(sets[0].problem, null); same(sets[0].files, FILES)
})

test('a hole and a damaged piece are named, and nothing is guessed', () => {
  const all = lines('main', FILES, NOTICE), n = all.length; assert.ok(n >= 3, String(n))
  const [hole] = together(all.filter((_, i) => i !== 1)); assert.equal(hole.problem, 'piece 2 of ' + n + ' is missing'); assert.equal(hole.files.size, 0)
  const [cut] = together(all.map((l, i) => i === 0 ? l.slice(0, 3000) : l)); assert.equal(cut.problem, 'piece 1 of ' + n + ' is damaged'); assert.equal(cut.files.size, 0)
  const [good] = together([...all.map((l, i) => i === 0 ? l.slice(0, 3000) : l), all[0]]); assert.equal(good.problem, null)      // the whole one came by the other way
  const [other] = together(all.map((l) => l.replace(/ [0-9a-f]{10} /, ' 0123456789 '))); assert.equal(other.problem, 'the pieces do not belong together'); assert.equal(other.files.size, 0)
})

test('two packings with the same name are kept apart', () => {
  const a = lines('main', [file('result.json', 'first')], NOTICE), b = lines('main', [file('result.json', 'second')], NOTICE)
  assert.deepEqual(together([...a, ...b]).map((s) => [s.problem, String(s.files.get('result.json'))]), [[null, 'first'], [null, 'second']])
})

test('too much for ten notices: the verdict is there, a long text keeps its end, the rest is listed', () => {
  const long = Array.from({ length: 9000 }, (_, i) => 'line ' + i + ' ' + randomBytes(9).toString('hex')).join('\n'), files = [file('result.json', RESULT), file('system.txt', long), file('picture.jpg', randomBytes(60000)), file('small.txt', 'the last one')]
  const all = lines('texts', files, NOTICE), [{ files: got, problem }] = together(all); assert.equal(problem, null); assert.ok(all.length <= 10, String(all.length))
  assert.deepEqual(JSON.parse(got.get('result.json')), RESULT); assert.equal(String(got.get('small.txt')), 'the last one'); assert.ok(!got.has('picture.jpg'))
  const end = String(got.get('system.txt')); assert.match(end, /^\[the first \d+ bytes are left out\]\nline \d+ /); assert.ok(long.endsWith(end.slice(end.indexOf('\n') + 1))); assert.ok(end.length > 5000)
  const left = JSON.parse(got.get(OVER)); assert.deepEqual(left.map((l) => l.name).sort(), ['picture.jpg', 'system.txt']); assert.equal(left.find((l) => l.name === 'system.txt').kept, end.length)
})

test('any mixture of sizes keeps to ten notices, and says what is missing', () => {
  for (let round = 0; round < 12; round++) {
    const files = Array.from({ length: 1 + Math.floor(Math.random() * 12) }, (_, i) => file('f' + i + (i % 3 ? '.txt' : '.jpg'), i % 3 ? randomBytes(Math.floor(Math.random() ** 3 * 60000)).toString('hex').replace(/.{40}/g, '$&\n') : randomBytes(Math.floor(Math.random() ** 3 * 40000))))
    const all = lines('main', files, NOTICE, 5), [{ files: got, problem }] = together(all); assert.equal(problem, null); assert.ok(all.length <= 10); for (const l of all) assert.ok(l.length <= 3900)
    const left = new Set(got.has(OVER) ? JSON.parse(got.get(OVER)).map((l) => l.name) : []); for (const f of files) assert.ok(left.has(f.name) || f.data.equals(got.get(f.name)), f.name)
  }
})

test('the verdict and the text of the part itself come first', () => {
  const files = ['a.json', 'machine.json', 'result.json', 'b.log', 'system.json', 'system.txt', 'p.jpg'].map((n) => file(n, n === 'a.json' ? '1' : 'xx'))
  assert.deepEqual(choose('main', files, 'system').map((f) => f.name), ['result.json', 'machine.json', 'system.json', 'a.json']); assert.deepEqual(choose('texts', files, 'system').map((f) => f.name), ['system.txt', 'b.log']); assert.equal(choose('all', files, 'system').length, files.length)
})

test('read.js: from the answers of GitHub to a table and the files', () => {
  const results = folder('results', FILES), steps = [['notices', 'main'], ['notices', 'texts'], ['log']].map((a) => printed([...a, results])), at = path.join(temp, 'answers'), to = path.join(temp, 'deep/down/read')      // so deep that a name which leads out ends in this test
  assert.ok(steps[0][0].startsWith('::notice title=results main 1 of ')); fs.mkdirSync(at)
  const job = (id, name, more) => ({ id, name, status: 'completed', conclusion: 'success', started_at: '2026-12-25T20:00:00Z', completed_at: '2026-12-25T20:12:00Z', steps: [], ...more })
  const jobs = [job(1, 'build'), job(2, 'system 2025', { conclusion: 'failure', steps: [{ name: 'run system', status: 'completed', conclusion: 'failure' }] }), job(3, 'long', { status: 'in_progress', conclusion: null, completed_at: null, steps: [{ name: 'start', status: 'completed', conclusion: 'success' }, { name: 'so far 20 minutes, 1234 hands', status: 'in_progress', conclusion: null }] }), job(4, 'defender', { conclusion: 'skipped' })]
  const put = (name, x) => fs.writeFileSync(path.join(at, name), typeof x === 'string' ? x : JSON.stringify(x)); put('run.json', { id: 77, head_sha: 'abcdef0123456789', status: 'in_progress', conclusion: null, created_at: '2026-12-25T19:59:00Z' }); put('jobs-1.json', { total_count: 4, jobs })
  put('notices-1-1.json', annotations([['::notice title=build::release 0123456789abcdef']])); put('notices-2-1.json', annotations(steps, [{ annotation_level: 'failure', title: '', message: 'Process completed with exit code 1.' }])); put('notices-3-1.json', [])
  const read = () => spawnSync(process.execPath, [path.join(__dirname, 'read.js'), '--saved', at, to], { encoding: 'utf8' }); let r = read(); assert.equal(r.status, 1, r.stdout + r.stderr)
  for (const part of ['Run 77, commit abcdef012, 2026-12-25T19:59:00Z: in_progress', 'build: success, 12 min', 'release 0123456789abcdef', 'system 2025: failure, 12 min | FAIL: 15 passed, 1 failed, 2 skipped | build 0123456789abcdef | Windows Server', 'failed steps: run system', '- Pause and Resume with the mouse', 'failure: Process completed with exit code 1.', 'now: so far 20 minutes, 1234 hands (1 of 2 steps are over)', 'defender: skipped']) assert.ok(r.stdout.includes(part), part + '\n' + r.stdout)
  assert.ok(!r.stdout.includes('emw1')); assert.ok(!r.stdout.includes('cannot be read')); for (const f of FILES.filter((x) => !/jpg$/.test(x.name))) assert.ok(f.data.equals(fs.readFileSync(path.join(to, 'system-2025', f.name))), f.name); assert.ok(!fs.existsSync(path.join(to, 'system-2025/pictures/one.jpg')))
  put('log-2.txt', jobLog(steps)); r = read(); assert.ok(FILES.find((f) => f.name === 'pictures/one.jpg').data.equals(fs.readFileSync(path.join(to, 'system-2025/pictures/one.jpg'))), 'the picture came with the log')
  put('notices-2-1.json', annotations(steps).filter((n) => !n.message.startsWith('emw1 main 2/'))); fs.rmSync(path.join(at, 'log-2.txt')); r = read(); assert.match(r.stdout, /results "main" cannot be read: piece 2 of \d+ is missing/)
  put('jobs-1.json', { total_count: 1, jobs: [jobs[0], jobs[2]] }); assert.equal(read().status, 3); put('jobs-1.json', { total_count: 1, jobs: [jobs[0]] }); put('run.json', { id: 77, head_sha: 'abcdef0123456789', status: 'completed', conclusion: 'success', created_at: '2026-12-25T19:59:00Z' }); assert.equal(read().status, 0)
  // The first job of the long run was not at its end, the second one was: the verdict says that this is good.
  put('notices-5-1.json', annotations([lines('main', [file('result.json', { ...RESULT, class: 'NOT FINISHED', reasons: [] })], NOTICE).map((l) => '::notice title=results::' + l)])); const long = job(5, 'long-1'), all = [jobs[0], long, job(6, 'long-2')]
  put('jobs-1.json', { jobs: all }); assert.equal(read().status, 1); put('jobs-1.json', { jobs: [...all, job(7, 'verdict')] }); assert.equal(read().status, 0); put('jobs-1.json', { jobs: [...all, job(7, 'verdict', { conclusion: 'failure' })] }); assert.equal(read().status, 1)
  put('jobs-1.json', { jobs: [] }); r = read(); assert.equal(r.status, 1); assert.match(r.stdout, /started no job/)
  // A job without any result; a file whose end came as a notice and which is whole in the log; a name that leads out of the folder.
  put('jobs-1.json', { jobs: [job(8, 'package', { conclusion: 'failure' })] }); assert.equal(read().status, 1); const whole = Buffer.from('from the beginning to the end\n'), one = (set, text, way) => lines(set, [file('run.txt', text), file('../../../out.txt', 'x')], way)
  put('jobs-1.json', { jobs: [job(9, 'launcher')] }); put('notices-9-1.json', annotations([one('texts', 'the end\n', NOTICE).map((l) => '::notice title=results::' + l)])); put('log-9.txt', jobLog([one('all', whole, LOG)])); assert.equal(read().status, 0)
  assert.ok(whole.equals(fs.readFileSync(path.join(to, 'launcher/run.txt')))); assert.ok(fs.existsSync(path.join(to, 'launcher/out.txt'))); for (const out of ['../out.txt', '../../out.txt', '../../../out.txt']) assert.ok(!fs.existsSync(path.join(to, out)), out)
})

test('no results at all are said, not hidden', () => { fs.mkdirSync(path.join(temp, 'nothing')); assert.deepEqual(printed(['notices', 'main', path.join(temp, 'nothing')]), ['::notice title=results::there are no files with results']); assert.deepEqual(printed(['log', path.join(temp, 'not there')]), ['::notice title=results::there are no files with results']) })
