'use strict'
// Two players, fold or all-in: a game with an exact solution. The learning method of 5.40 has to find it (known.cpp).
const test = require('node:test'), assert = require('node:assert/strict'), { spawnSync } = require('node:child_process'), fs = require('node:fs'), os = require('node:os'), path = require('node:path')
test('the learning method finds the exact solution of a small game', { timeout: 300000 }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emw-known-')), program = path.join(dir, 'known')
  try {
    const c = spawnSync('g++', ['-std=c++20', '-O3', '-fno-math-errno', path.join(__dirname, 'known.cpp'), '-o', program, '-lpthread'], { encoding: 'utf8' }); assert.equal(c.status, 0, c.stderr)
    const r = spawnSync(program, ['20'], { encoding: 'utf8' }); console.log(r.stdout.trim()); assert.equal(r.status, 0, r.stdout + r.stderr)
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})
