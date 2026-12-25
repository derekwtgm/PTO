'use strict'
// "The old way, 5.39" is a mode of the new solver program. fixtures/decisions-5.39.json holds decisions of the released program of 5.39
// (build d93991ba8df8340a), recorded by tests/regression/run.js: 30 on each street, with chips and with prize money.
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), { spawnSync } = require('node:child_process')
const INPUTS = process.env.EMW_INPUTS, recorded = require('./fixtures/decisions-5.39.json')

test('The old way of deciding gives exactly the answers of the released 5.39', { skip: INPUTS ? false : 'EMW_INPUTS is not set', timeout: 300000 }, (t) => {
  for (const { question, answer } of recorded) {
    const r = spawnSync(path.join(INPUTS, 'linux/mwcli'), ['--live539'], { input: question + '\n', encoding: 'utf8', timeout: 20000 }); assert.equal(r.status, 0, r.stderr)
    const { build, ms, ...now } = JSON.parse(r.stdout); assert.deepEqual(now, answer, question)
  }
  t.diagnostic(recorded.length + ' decisions, all equal'); assert.equal(recorded.length, 120)
})
