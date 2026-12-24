#!/usr/bin/env node
// Shows that the old tests really test the modules of the engine: puts one wrong rule at a time into a copy and expects a test to
// fail that passes without the fault. A fault that no test notices is reported, with exit code 1.
//
//   node tests/regression/faults.js --base66 <EightMax-Test-Workbench of 6.6, unpacked> --out <new empty folder>
'use strict'
const fs = require('node:fs'), path = require('node:path')
const { spawnSync } = require('node:child_process')

const ENGINE = path.resolve(__dirname, '../../app/engine')
const FAULTS = [
  ['engine.js', "'14,5,4,3,2')straight=5", "'14,5,4,3,2')straight=14", 'The lowest straight, A 2 3 4 5, counts as the highest'],
  ['engine.js', 'this.currentBet-p.actedAt>=this.lastRaise', 'this.currentBet>p.actedAt', 'An all-in below a full raise opens the betting again'],
  ['game-format.js', "ante: tour ? { type: 'per-player', amount: 10 }", "ante: tour ? { type: 'per-player', amount: 20 }", 'The ante of the standard table is 20 instead of 10'],
  ['hand-ledger.js', 'refunds.push({ seat: contrib[0], amount })', 'refunds.push({ seat: contrib[0], amount: amount - 1 })', 'One chip of an uncalled bet is not given back'],
  ['position-map.js', 'headsUp ? dealerSeat : nextIn(dealt, n, dealerSeat)', 'nextIn(dealt, n, dealerSeat)', 'With two players the wrong one posts the small blind'],
  ['sim-audit.js', 'if (!cond) this.problem(code, message);', '', 'The independent rule check never reports a problem'],
  ['sim-tournament.js', '(j < pot.amount % winners.length ? 1 : 0)', '0', 'The odd chip of a split pot disappears'],
  ['sim-tournament.js', 'if (pots.length) pots[0].amount += dead + carry;', 'if (pots.length) pots[0].amount += carry;', 'A big-blind ante disappears from the pot'],
  ['tournament-structure.js', 'h <= sum + s.levels[k].hands', 'h < sum + s.levels[k].hands', 'The blinds go up one hand too early'],
  ['tournament-structure.js', 'total += prizeOf(f.place + k)', 'total += prizeOf(f.place)', 'Players who go out in the same hand are paid too much'],
]

const args = process.argv.slice(2), option = (k) => { const i = args.indexOf(k); return i < 0 ? '' : path.resolve(args[i + 1] || '') }
const base = option('--base66'), out = option('--out')
if (!base || !out || !fs.existsSync(path.join(base, 'src/engine.js')) || (fs.existsSync(out) && fs.readdirSync(out).length)) {
  console.error('faults: call it as described in the first lines of this file'); process.exit(2)
}
const tree = path.join(out, 'tree')
fs.cpSync(base, tree, { recursive: true })
// The ZIP of the release has no Linux permission bits; its shell fixtures need them.
for (const f of fs.readdirSync(path.join(tree, 'tests/fixtures'), { recursive: true })) if (f.endsWith('.sh')) fs.chmodSync(path.join(tree, 'tests/fixtures', f), 0o755)
for (const d of ['home', 'tmp']) fs.mkdirSync(path.join(out, d))
const env = { PATH: path.dirname(process.execPath) + ':/usr/bin:/bin', LANG: 'C.UTF-8', HOME: path.join(out, 'home'), TMPDIR: path.join(out, 'tmp') }

const run = (test) => { const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', 'tests/' + test.file], { cwd: tree, env, encoding: 'utf8', timeout: 300000 }); return r.status === 0 ? null : /^not ok \d+ - (.*)$/m.exec(r.stdout)?.[1] ?? 'exit code ' + r.status }
const healthy = new Map(), passes = (test) => { if (!healthy.has(test.file)) healthy.set(test.file, run(test) === null); return healthy.get(test.file) }

let missed = 0
for (const [file, right, wrong, what] of FAULTS) {
  const name = file.replace('.js', ''), text = fs.readFileSync(path.join(ENGINE, file), 'utf8')
  if (text.split(right).length !== 2) { console.error('faults: this text is not exactly once in ' + file + ': ' + right); process.exit(2) }
  // Without the release tests: they compare file hashes, so they notice any change at all. Tests that use few modules
  // come first, because they are the ones about this module.
  const tests = require('./tests-66.json').tests.filter((t) => t.quick && t.uses.includes(name) && !t.file.startsWith('release-')).sort((a, b) => a.uses.length - b.uses.length)
  const target = path.join(tree, 'src', file)
  let noticed = ''
  for (const t of tests) {
    fs.writeFileSync(target, text.replace(right, () => wrong)); const failed = run(t); fs.writeFileSync(target, text)
    if (failed !== null && passes(t)) { noticed = t.file + ', test "' + failed + '"'; break }
  }
  if (!noticed) missed++
  console.log(file + ': ' + what + '\n    ' + (noticed ? 'noticed by ' + noticed : 'NOT NOTICED by ' + tests.length + ' tests'))
}
console.log('\n' + (FAULTS.length - missed) + ' of ' + FAULTS.length + ' faults noticed.')
const sick = [...healthy].filter(([, ok]) => !ok).map(([file]) => file); if (sick.length) console.log('These tests fail here even without a fault and were not counted: ' + sick.join(', '))
process.exit(missed ? 1 : 0)
