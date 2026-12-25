'use strict'
// What the calculation at the table adds to the learned strategy: a measurement, there is nothing to pass. The same deals are played by both, and with
// other settings, against several kinds of players (solver/tune540.cpp).
//   node tests/solver/tuning.js <live540.dat> <folder source/native of 5.39> <seconds for each kind of player> <result.json> [setting ...]
// A setting is calm,small[,early[,floor]], see Live::weigh and Live::soft in solver/live540.hpp (with prizes the third is prized). Without one only the shipped setting is measured.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawnSync } = require('node:child_process'), { createHash } = require('node:crypto')
const [data, native, seconds, out, ...settings] = process.argv.slice(2)
if (!data || !native || !(Number(seconds) > 0) || !out) { console.error('node tests/solver/tuning.js <live540.dat> <folder source/native of 5.39> <seconds for each kind of player> <result.json> [setting ...]'); process.exit(2) }

// players, big blinds, against whom, prizes in units of 0.01 %
const SERIES = [[2, 25, 'learned'], [8, 25, 'learned'], [6, 50, 'learned'], [2, 25, 'old'], [8, 25, 'old'], [6, 50, 'old'], [2, 25, 'tight'], [8, 25, 'tight'], [6, 100, 'tight'], [2, 25, 'shoves'], [8, 25, 'shoves'], [6, 50, 'shoves'], [6, 50, 'wild'], [6, 50, 'calls'], [6, 15, 'learned', '5000 3000 2000'], [3, 15, 'learned', '5000 3000 2000'], [6, 15, 'old', '5000 3000 2000'], [6, 15, 'tight', '5000 3000 2000'], [6, 15, 'shoves', '5000 3000 2000'], [3, 15, 'shoves', '5000 3000 2000'], [6, 15, 'wild', '5000 3000 2000']]
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emw-tuning-')), program = path.join(dir, 'tune540'), lines = path.join(dir, 'lines.jsonl')
try {
  const c = spawnSync('g++', ['-std=c++20', '-O2', '-march=x86-64', '-DOLD_SOLVER', '-I' + path.resolve(native), path.join(__dirname, '../../solver/tune540.cpp'), '-o', program], { encoding: 'utf8' }); if (c.status !== 0) { console.error(c.stderr); process.exit(1) }
  for (const [i, [players, bb, against, prizes]] of SERIES.entries()) {
    const r = spawnSync(program, [path.resolve(data), seconds, players, bb, against, 20261225 + i, Math.max(1, os.cpus().length), ...settings].map(String), { encoding: 'utf8', env: { ...process.env, JSON: lines, ...(prizes ? { PRIZES: prizes } : {}) } })
    if (r.status !== 0) { console.error(r.stderr || r.stdout); process.exit(1) } console.log(r.stdout.trim())
  }
  fs.writeFileSync(out, JSON.stringify({ about: 'learned: the learned strategy alone. shipped: solver 5.40 as in the app; other names are other settings of its calculation at the table. more: how much better than the learned strategy alone on the same deals', data: { sha256: createHash('sha256').update(fs.readFileSync(data)).digest('hex') }, seconds: Number(seconds), series: fs.readFileSync(lines, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) }, null, 1) + '\n')
} finally { fs.rmSync(dir, { recursive: true, force: true }) }
