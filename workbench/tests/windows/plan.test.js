'use strict'
// The request, the verdict, and the workflow itself, which can only run at GitHub: whatever can be wrong in it before that is looked for here.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawnSync } = require('node:child_process'), { createHash } = require('node:crypto')
const { BUTTONS, plan, differences, verdict } = require('./plan.js'), REPOSITORY = path.resolve(__dirname, '../../..'), WORKFLOW = path.join(REPOSITORY, '.github/workflows/m614-windows.yml'), REQUEST = path.join(REPOSITORY, 'm614-windows-request.json')
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'plan-')); test.after(() => fs.rmSync(temp, { recursive: true, force: true }))
const write = (name, data) => { const at = path.join(temp, name); fs.mkdirSync(path.dirname(at), { recursive: true }); fs.writeFileSync(at, typeof data === 'string' ? data : JSON.stringify(data)); return at }
const GOOD = { format: 'm614-windows-request', version: 1, round: 3, tests: [{ id: 'system', scale: 125 }, { id: 'system-2022', part: 'system', runner: 'windows-2022', guard: true, minutes: 60, tables: 4 }], long: { minutes: 240 } }

const BEFORE = { commit: 'c'.repeat(40), build: 'b'.repeat(16), files: { 'Setup.exe': 'a'.repeat(64) } }

test('an update test: the earlier release is built from its own commit, and its own request says what must come out', () => {
  const { commit, ...expect } = BEFORE, from = write('update.json', { ...GOOD, tests: [{ id: 'update' }], long: null, before: BEFORE }), to = path.join(temp, 'before.json'), run = (file) => spawnSync(process.execPath, [path.join(__dirname, 'plan.js'), 'before', file, to], { encoding: 'utf8' })
  assert.equal(run(from).stdout.trim(), commit); const { round, expect: found, before, tests } = plan(fs.readFileSync(to, 'utf8')); assert.deepEqual([round, found, before, tests.length], [GOOD.round, expect, null, 1])
  fs.rmSync(to); const none = run(write('no update.json', GOOD)); assert.deepEqual([none.status, none.stdout, fs.existsSync(to)], [0, '', false])
})

test('a request gets every value that it does not say', () => {
  const p = plan(JSON.stringify(GOOD)); assert.deepEqual(p.tests, [{ id: 'system', part: 'system', runner: 'windows-latest', scale: 125, guard: 'off', tables: 10, minutes: 45, limit: 65 }, { id: 'system-2022', part: 'system', runner: 'windows-2022', scale: 100, guard: 'on', tables: 4, minutes: 60, limit: 80 }])
  assert.deepEqual([p.long, p.legs, p.names], [{ minutes: 240, tables: 10, runner: 'windows-latest', guard: 'off' }, [1, 2], ['programs', 'build', 'system', 'system-2022', 'long']]); const short = plan(JSON.stringify({ ...GOOD, long: null })); assert.deepEqual([short.long, short.legs, short.names.length], [null, [], 4])
})

test('a request with a mistake is refused, so that no round tests less than was meant', () => {
  const one = (t) => ({ ...GOOD, tests: [t] }), wrong = { 'another format': { ...GOOD, format: 'x' }, '"longer" is not known': { ...GOOD, longer: {} }, '"table" is not known': one({ id: 'system', table: 4 }), 'part of all': one({ id: 'all' }), 'minutes of system': one({ id: 'system', minutes: 500 }), 'tables of system': one({ id: 'system', tables: '10' }), 'tables of system must be one of 1, 2, 4': one({ id: 'system', tables: 3 }), 'runner of system': one({ id: 'system', runner: 'ubuntu-latest' }), 'scale of system': one({ id: 'system', scale: 110 }),
    'same id': { ...GOOD, tests: [{ id: 'system' }, { id: 'system' }] }, 'name of another job': one({ id: 'long-1', part: 'system' }), 'small letters': one({ id: 'a b', part: 'system' }), 'nothing is asked for': { ...GOOD, tests: [], long: null }, 'long.minutes': { ...GOOD, long: { minutes: 400 } }, round: { ...GOOD, round: 0 }, 'expect.build': { ...GOOD, expect: { build: 'new' } }, 'expect.files': { ...GOOD, expect: { files: { '../x': 'a'.repeat(64) } } },
    'belong together': one({ id: 'update' }), 'and the earlier release, "before"': { ...GOOD, before: BEFORE }, 'before needs the commit': { ...one({ id: 'update' }), before: { ...BEFORE, commit: 'main' } }, 'and its build id': { ...one({ id: 'update' }), before: { commit: BEFORE.commit } }, 'before.files': { ...one({ id: 'update' }), before: { ...BEFORE, files: { 'Setup.exe': 'x' } } }, '"branch" is not known in before': { ...one({ id: 'update' }), before: { ...BEFORE, branch: 'main' } } }
  for (const [says, request] of Object.entries(wrong)) assert.throws(() => plan(JSON.stringify(request)), (e) => e.message.startsWith('The request is not valid: ') && e.message.includes(says), says)
  assert.throws(() => plan('{ "format": '))
})

test('a request may ask for the numbers of tables that the page offers', () => {
  const page = fs.readFileSync(path.join(REPOSITORY, 'workbench/app/ui/index.html'), 'utf8'); assert.deepEqual([...page.matchAll(/name="tables" value="(\d+)"/g)].map((m) => Number(m[1])), BUTTONS)
})

test('only the expected build is accepted', () => {
  const sum = createHash('sha256').update('setup').digest('hex'), release = path.dirname(write('release/Setup.exe', 'setup')); write('release/BUILD-IDENTITY.json', { build: 'a'.repeat(16) }); const of = (expect) => differences(plan(JSON.stringify({ ...GOOD, expect })), release)
  assert.deepEqual(of({ build: 'a'.repeat(16), files: { 'Setup.exe': sum } }), []); assert.deepEqual(of({}), []); assert.match(of({ build: 'b'.repeat(16) })[0], /^build a+ instead of b+$/); assert.deepEqual(of({ files: { 'Setup.exe': 'c'.repeat(64), 'Other.exe': sum } }), ['Setup.exe has other bytes', 'Other.exe was not built']); assert.equal(differences(plan(JSON.stringify(GOOD)), temp).length, 1)
})

test('the verdict: only a result that says PASS is one', () => {
  const at = path.join(temp, 'all'), r = (name, x) => write('all/results-' + name + '/result.json', { passed: 5, failed: 0, skipped: 1, minutes: 2, build: 'x', where: 'Windows', ...x }), names = ['programs', 'build', 'system', 'long'], needs = { plan: { result: 'success', outputs: { names: JSON.stringify(names) } }, programs: { result: 'success' }, build: { result: 'success' }, windows: { result: 'success' }, long: { result: 'success' } }
  const of = (more = {}) => verdict(at, { ...needs, ...more }), bad = (list) => list.filter((x) => !x.ok).map((x) => x.name); r('build', { class: 'PASS' }); r('system', { class: 'PASS' }); r('long-1', { class: 'NOT FINISHED' })
  assert.deepEqual(bad(of()), ['long'], 'not at its end'); r('long-2', { class: 'PASS' }); assert.deepEqual(bad(of()), [], 'the second job has brought it to its end'); assert.deepEqual(bad(of({ programs: { result: 'failure' } })), ['programs'])
  r('system', { class: 'TIMED OUT' }); r('system-2022', { class: 'PASS' }); assert.deepEqual(bad(of()), ['system']); fs.rmSync(path.join(at, 'results-system'), { recursive: true }); assert.deepEqual(of()[2], { name: 'system', ok: false, text: 'NO RESULT' }); assert.equal(verdict(path.join(temp, 'nothing'), needs).filter((x) => x.ok).length, 1)
  const run = (n) => spawnSync(process.execPath, [path.join(__dirname, 'plan.js'), 'verdict', at], { encoding: 'utf8', env: { ...process.env, NEEDS: JSON.stringify(n) } }); assert.equal(run(needs).status, 1); assert.match(run(needs).stdout, /^::error title=verdict::3 of 4 parts passed%0Aok     programs: success%0A/m); r('system', { class: 'PASS' }); assert.equal(run(needs).status, 0)
})

// ---- the workflow. Python reads it, because Node.js cannot read this format.

const yaml = spawnSync('python3', ['-c', 'import yaml, json, sys; print(json.dumps(yaml.safe_load(open(sys.argv[1]))))', WORKFLOW], { encoding: 'utf8' }), skip = !fs.existsSync(WORKFLOW) ? 'not in this copy of the source' : yaml.status !== 0 && 'needs Python with the package yaml'
const text = skip ? '' : fs.readFileSync(WORKFLOW, 'utf8'), flow = skip ? { jobs: {} } : JSON.parse(yaml.stdout), jobs = Object.entries(flow.jobs), steps = jobs.flatMap(([job, j]) => j.steps.map((s) => ({ job, ...s }))), ACTIONS = ['checkout', 'setup-node', 'upload-artifact', 'download-artifact']

test('the workflow: started by the request only, reads only, and uses nothing from others', { skip }, () => {
  const { branches } = flow.true.push; assert.deepEqual(flow.true, { push: { branches, paths: ['m614-windows-request.json'] } }); assert.ok(branches.length === 1 && /^[\w/-]+-0yv73h$/.test(branches[0]), 'the working branch, and only that'); assert.deepEqual(flow.permissions, { contents: 'read' }); for (const [name, j] of jobs) { assert.equal(j.permissions, undefined, name); assert.ok(Number.isInteger(j['timeout-minutes']) || j['timeout-minutes'].includes('matrix.test.limit'), name) }
  assert.doesNotMatch(text, /secrets\.|github\.token|GITHUB_TOKEN|git push|pull_request/i); const used = [...text.matchAll(/uses: *(\S+)(.*)/g)]; assert.ok(used.length > 20)
  for (const [, action, version] of used) { const m = /^actions\/([a-z-]+)@[0-9a-f]{40}$/.exec(action); assert.ok(m && ACTIONS.includes(m[1]), action); assert.match(version, /^ # v\d+\.\d+\.\d+$/, action) }
  assert.equal(new Set(used.map((m) => m[1])).size, ACTIONS.length, 'one version of each'); for (const s of steps.filter((x) => x.uses?.includes('/checkout@'))) assert.equal(s.with['persist-credentials'], false)
})

test('the workflow: every script can be read, every name in it exists', { skip }, () => {
  for (const s of steps.filter((x) => x.run && x.shell !== 'pwsh')) { const r = spawnSync('bash', ['-n'], { input: s.run.replace(/\$\{\{.*?\}\}/g, 'X'), encoding: 'utf8' }); assert.equal(r.status, 0, s.job + ': ' + r.stderr); for (const [, file] of s.run.matchAll(/(workbench\/tests\/[\w./-]+\.(?:js|sh|json))/g)) if (!file.includes('*')) assert.ok(fs.existsSync(path.join(REPOSITORY, file)), file) }
  for (const [name, j] of jobs) {
    const needs = [j.needs || []].flat(), all = JSON.stringify(j), ids = []; for (const n of needs) assert.ok(flow.jobs[n], n)
    for (const [, other, output] of all.matchAll(/needs\.(\w+)\.outputs\.(\w+)/g)) { assert.ok(needs.includes(other), name + ' uses ' + other); assert.ok(output in flow.jobs[other].outputs, output) }
    for (const s of j.steps) { for (const [, id] of JSON.stringify(s).matchAll(/steps\.(\w+)\./g)) assert.ok(ids.includes(id), name + ': step ' + id + ' comes later or not at all'); if (s.id) { assert.ok(!ids.includes(s.id), s.id); ids.push(s.id) } }
  }
  assert.deepEqual(Object.keys(flow.jobs.plan.outputs).sort(), ['legs', 'long', 'names', 'tests']); const lines = spawnSync(process.execPath, [path.join(__dirname, 'plan.js'), 'jobs', write('request.json', GOOD)], { encoding: 'utf8' }).stdout.trim().split('\n'); assert.deepEqual(lines.map((l) => l.slice(0, l.indexOf('='))).sort(), ['legs', 'long', 'names', 'tests'])
})

test('the workflow: what a job downloads was uploaded before, and no job has more notices than GitHub keeps', { skip }, () => {
  const up = steps.filter((s) => s.uses?.includes('/upload-')), down = steps.filter((s) => s.uses?.includes('/download-')), before = (job) => [flow.jobs[job].needs || []].flat().flatMap((n) => [n, ...before(n)])
  for (const s of down) { const { name, pattern } = s.with, from = up.filter((u) => (name ? u.with.name === name : u.with.name.startsWith(pattern.replace('*', '')))); assert.ok(from.length, name || pattern); if (name) assert.ok(before(s.job).includes(from[0].job), name) }
  const names = up.map((u) => u.job + ' ' + u.with.name); assert.equal(new Set(names).size, names.length, 'a name can be used only once')
  for (const [name, j] of jobs) { const n = j.steps.reduce((sum, s) => sum + (/report\.js notices/.test(s.run) ? 10 : /long\.js/.test(s.run) ? 1 : 0), 0); assert.ok(n <= 45, name + ': ' + n) }
})

test('the workflow: the verdict waits for every job, and finds each result under the name it looks for', { skip }, () => {
  const { verdict: last, ...others } = flow.jobs; assert.deepEqual([...last.needs].sort(), Object.keys(others).sort()); assert.equal(last.if, '${{ always() }}')
  const sent = steps.filter((s) => s.uses?.includes('/upload-') && s.with.path.endsWith('/results')); assert.deepEqual(sent.map((s) => [s.job, s.with.name]), [['build', 'results-build'], ['windows', 'results-${{ matrix.test.id }}'], ['long', 'results-long-${{ matrix.leg }}']])
  for (const s of sent) assert.ok(s.if.includes('always()'), s.job); assert.equal(others.windows.name, '${{ matrix.test.id }}')
})

test('the workflow and long.js: twelve parts, each after the one before, and the states are saved', { skip }, () => {
  const { long } = flow.jobs, watch = long.steps.filter((s) => /long\.js watch/.test(s.run)); assert.deepEqual(watch.map((s) => Number(/watch (\d+)/.exec(s.run)[1])), Array.from({ length: 12 }, (_, i) => i + 1)); assert.match(fs.readFileSync(path.join(__dirname, 'long.js'), 'utf8'), /PARTS = 12, SPAN = 27\b/); assert.ok(12 * 27 + 20 < long['timeout-minutes'] && long['timeout-minutes'] < 360)
  watch.forEach((s, i) => { assert.equal(s.id, 'w' + (i + 1)); assert.ok(s.name.startsWith('Part ' + (i + 1) + ' of 12')); if (i) assert.ok(s.if.includes('steps.w' + i + '.outputs.running') && s.name.includes('steps.w' + i + '.outputs.now')) }); assert.equal(long.strategy['max-parallel'], 1)
  for (const s of long.steps.filter((x) => /long\.js save/.test(x.run))) { const next = long.steps[long.steps.indexOf(s) + 1], folder = /--to "\$RUNNER_TEMP\/([\w-]+)"/.exec(s.run)[1]; assert.ok(next.with.path.endsWith('/' + folder) && next.if.includes('steps.' + s.id + '.outcome')); assert.match(next.with.name, /^long-state-\$\{\{ matrix\.leg \}\}-/) }
  // the last state goes to the next job whether the run has reached its end or not: only so the next job sees that there is nothing left to do
  const last = long.steps.find((s) => s.id === 'last'); assert.equal(long.steps.findIndex((s) => s.id === 'finish') + 1, long.steps.indexOf(last)); assert.ok(last.if.includes("steps.finish.outputs.left != ''"), last.if); assert.match(fs.readFileSync(path.join(__dirname, 'long.js'), 'utf8'), /outputs\(\{ left: !x \}\)/)
})

test('the request in the repository is one that works', { skip: !fs.existsSync(REQUEST) && 'not in this copy of the source' }, () => { plan(fs.readFileSync(REQUEST, 'utf8')) })
