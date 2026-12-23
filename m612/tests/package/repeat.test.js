// Two builds of the same source must give the same bytes. run.sh made the second one from the source ZIP, in a folder with
// another name, with another time zone and other file permissions. Runs on Linux.
'use strict'
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const h = require('./helpers.js'), AGAIN = process.env.PACKAGE_AGAIN

test('the program folder is the same, byte for byte', () => {
  assert.notEqual(path.resolve(AGAIN), path.resolve(h.BUILD))
  assert.deepEqual(h.sums(path.join(AGAIN, 'program')), h.sums(path.join(h.BUILD, 'program')))
})

test('every release file is the same, byte for byte', (t) => {
  const first = h.sums(path.join(h.BUILD, 'release')), second = h.sums(path.join(AGAIN, 'release'))
  const added = Object.keys(first).filter((n) => !(n in second))
  if (added.length) {
    t.diagnostic('Added by hand after the build, so not compared: ' + added.join(', ') + ' and SHA256SUMS.txt')
    for (const n of [...added, 'SHA256SUMS.txt']) { delete first[n]; delete second[n] }
  }
  assert.deepEqual(second, first)
  assert.ok(Object.keys(second).length >= 5)
  for (const n of Object.keys(second)) t.diagnostic(second[n] + '  ' + n)
})

test('files of the program have one fixed time', () => {
  for (const rel of h.list(path.join(AGAIN, 'program'))) assert.equal(fs.statSync(path.join(AGAIN, 'program', rel)).mtimeMs, h.tree.STAMP.getTime(), rel)
})
