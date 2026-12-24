'use strict'
// Does the live solver judge the others rightly when they play as it thinks they do?   EMW_INPUTS=<folder> node --test tests/solver/beliefs.test.js
const { test } = require('node:test'), assert = require('node:assert/strict'), { execFileSync } = require('node:child_process'), fs = require('node:fs'), os = require('node:os'), path = require('node:path')
const INPUTS = process.env.EMW_INPUTS, STREETS = ['before the flop', 'on the flop', 'on the turn', 'on the river']

test('what it believes about the hands of the others is what they really hold', { skip: INPUTS ? false : 'EMW_INPUTS is not set', timeout: 300000 }, (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emw-beliefs-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  execFileSync('g++', ['-std=c++20', '-O2', path.join(__dirname, 'beliefs.cpp'), '-o', path.join(dir, 'beliefs')], { stdio: ['ignore', 'ignore', 'pipe'] })
  for (const [hands, players, stack] of [[20000, 6, 100], [20000, 8, 25], [12000, 2, 40]]) {
    const lines = execFileSync(path.join(dir, 'beliefs'), [path.join(INPUTS, 'linux/live540.dat'), hands, players, stack, 0].map(String), { encoding: 'utf8' }).trim().split('\n').map((l) => l.split(' ').map(Number))
    for (const [i, [count, ...rest]] of lines.entries()) {
      const where = STREETS[i] + ', ' + players + ' players, ' + stack + ' big blinds: ', gain = rest.pop()
      assert.ok(count > 1000, where + count); assert.ok(gain > .15, where + 'the actions tell something: ' + gain)
      // The hands of the others are not independent of each other, and it works them out one by one: a few percent are left.
      for (let k = 0; k < 6; k++) assert.ok(Math.abs(rest[2 * k] - rest[2 * k + 1]) < 5, where + 'kind ' + (k + 1) + ' believed ' + rest[2 * k] + ' %, real ' + rest[2 * k + 1] + ' %')
      t.diagnostic(where + rest.reduce((s, x, k) => s + (k % 2 ? '/' + x.toFixed(1) + ' ' : x.toFixed(1)), '') + '(percent believed/real), gain ' + gain)
    }
  }
})
