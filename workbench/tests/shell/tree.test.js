'use strict'
// tools/tree.js and tools/pin.js with inputs of their own: several strategy files, one of them as large as the last one can become. (Linux)
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { execFileSync, spawnSync } = require('node:child_process')
const { ROOT, folder } = require('./helpers.js')

const sum = (file) => execFileSync('sha256sum', [file], { encoding: 'utf8' }).slice(0, 64)
/** A copy of what the tools need, and small input files. big: bytes of the newest strategy file. */
function source({ big = 1000 } = {}) {
  const at = folder('source'), inputs = path.join(at, 'inputs'), put = (rel, text) => { const to = path.join(at, rel); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, text) }
  for (const rel of ['tools/tree.js', 'tools/pin.js', 'tools/inputs.json', 'installer/solver-readme.txt', 'app/engine', 'app/package.json']) fs.cpSync(path.join(ROOT, rel), path.join(at, rel), { recursive: true })
  for (const platform of ['windows', 'linux']) for (const name of platform === 'linux' ? ['mwcli', 'live541.dat', 'live540.dat', 'eightmax'] : ['mwcli.exe', 'live541.dat', 'live540.dat']) put('inputs/' + platform + '/' + name, platform + ' ' + name)
  for (const platform of ['windows', 'linux']) { const file = path.join(inputs, platform, 'live541.dat'); fs.truncateSync(file, big - 4); fs.appendFileSync(file, 'last') }
  const pins = () => JSON.parse(fs.readFileSync(path.join(at, 'tools/inputs.json'), 'utf8')), node = (...args) => spawnSync(process.execPath, args, { encoding: 'utf8' })
  return { at, inputs, pins, node, pin: (build) => node(path.join(at, 'tools/pin.js'), inputs, build), readme: () => fs.readFileSync(path.join(at, 'installer/solver-readme.txt'), 'utf8') }
}

test('pin.js writes the check sums of all files of the solver and its build, and nothing else', () => {
  const s = source(), before = s.pins(), { version } = before.solver, r = s.pin('0123456789abcdef'); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, new RegExp(version.replace('.', '\\.') + ', build 0123456789abcdef is pinned'))
  const now = s.pins(), want = structuredClone(before); want.solver.build = '0123456789abcdef'
  for (const [platform, names] of [['windows', ['mwcli.exe', 'live541.dat', 'live540.dat']], ['linux', ['mwcli', 'live541.dat', 'live540.dat']]]) for (const name of names) { want[platform]['solver/' + name].sha256 = sum(path.join(s.inputs, platform, name)); assert.notEqual(want[platform]['solver/' + name].sha256, before[platform]['solver/' + name].sha256) }
  assert.deepEqual(now, want); assert.ok(s.readme().includes('solver ' + version + ', build 0123456789abcdef')); assert.ok(s.readme().includes(before.study.version + ', build ' + before.study.build))
})

test('pin.js does not say "is pinned" when a place for the build is missing', () => {
  const s = source(), file = path.join(s.at, 'installer/solver-readme.txt'), pins = fs.readFileSync(path.join(s.at, 'tools/inputs.json'), 'utf8')
  fs.writeFileSync(file, s.readme().replace(/solver 5\.41, build/, 'solver 5.40, build')); const r = s.pin('0123456789abcdef')
  assert.equal(r.status, 1); assert.match(r.stderr, /no place for solver 5\.41 in solver-readme\.txt/); assert.equal(fs.readFileSync(path.join(s.at, 'tools/inputs.json'), 'utf8'), pins, 'nothing was written')
})

test('tree.js: build.json names every strategy file, the newest first; 250 MB are copied and checked in pieces', () => {
  const s = source({ big: 250e6 }); assert.equal(s.pin('0123456789abcdef').status, 0)
  // the program of 5.39 is not touched by pin.js
  const file = path.join(s.at, 'tools/inputs.json'), change = (a, b) => { const text = fs.readFileSync(file, 'utf8'); assert.ok(text.includes(a)); fs.writeFileSync(file, text.replace(a, b)) }
  change(s.pins().linux['solver/eightmax'].sha256, sum(path.join(s.inputs, 'linux/eightmax')))
  const out = path.join(s.at, 'out'), r = s.node('-e', 'const info = require(process.argv[1]).build("linux", process.argv[2], process.argv[3]); console.log(JSON.stringify({ info, most: process.resourceUsage().maxRSS / 1024 }))', path.join(s.at, 'tools/tree.js'), out, s.inputs)
  assert.equal(r.status, 0, r.stderr); const { info, most } = JSON.parse(r.stdout)
  assert.deepEqual(info.solver.data, ['541', '540'].map((n) => ({ version: n[0] + '.' + n.slice(1), file: 'solver/live' + n + '.dat', sha256: sum(path.join(s.inputs, 'linux/live' + n + '.dat')) })))
  assert.deepEqual([info.solver.version, info.milestone, info.solver.file], ['5.41', '6.14', 'solver/mwcli']); assert.deepEqual(JSON.parse(fs.readFileSync(path.join(out, 'app/build.json'), 'utf8')), info)
  assert.equal(sum(path.join(out, 'app/solver/live541.dat')), info.solver.data[0].sha256); assert.equal(fs.statSync(path.join(out, 'app/solver/mwcli')).mode & 0o777, 0o755); assert.equal(fs.statSync(path.join(out, 'app/solver/live541.dat')).mode & 0o777, 0o644)
  assert.ok(most < 180, 'memory of the tool: ' + most.toFixed(0) + ' MB')
  // the wrong file, and a list that does not begin with the version of the program
  fs.appendFileSync(path.join(s.inputs, 'linux/live540.dat'), 'x'); const wrong = s.node(path.join(s.at, 'tools/tree.js'), 'linux', path.join(s.at, 'out 2'), '--inputs', s.inputs); assert.notEqual(wrong.status, 0); assert.match(wrong.stderr, /live540\.dat is not the pinned file/)
  assert.equal(s.pin('0123456789abcdef').status, 0); const parts = fs.readFileSync(file, 'utf8').split('"linux": {'); fs.writeFileSync(file, parts[0] + '"linux": {' + parts[1].replace('"strategy": "5.41"', '"strategy": "5.42"')); const other = s.node(path.join(s.at, 'tools/tree.js'), 'linux', path.join(s.at, 'out 3'), '--inputs', s.inputs); assert.notEqual(other.status, 0); assert.match(other.stderr, /strategy file of solver 5\.41 first/)
})
