'use strict'
// Matches between the live solver and other players: a measurement, there is nothing to pass. Every deal is played twice with the
// same cards, the second time with the seats exchanged (solver/match540.cpp).
//   node tests/solver/matches.js <live540.dat> <folder source/native of 5.39> <seconds for each match> <result.json> [number of the match ...]
// With numbers only these matches are played, and the others stay in the result file as they are.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawnSync } = require('node:child_process'), { createHash } = require('node:crypto')
const [data, native, seconds, out, ...only] = process.argv.slice(2)
if (!data || !native || !(Number(seconds) > 0) || !out) { console.error('node tests/solver/matches.js <live540.dat> <folder source/native of 5.39> <seconds for each match> <result.json>'); process.exit(2) }

// players, big blinds, ante, who, against whom, prizes in units of 0.01 %
const MATCHES = [
  [8, 25, 'each', 'live', 'old'], [6, 50, 'each', 'live', 'old'], [2, 25, 'each', 'live', 'old'],
  [8, 25, 'each', 'live', 'tight'], [6, 100, 'each', 'live', 'tight'], [2, 25, 'each', 'live', 'tight'],
  [6, 50, 'each', 'live', 'calls'], [6, 50, 'each', 'live', 'wild'],
  [8, 25, 'each', 'live', 'learned'], [2, 25, 'each', 'live', 'learned'], [6, 15, 'each', 'live', 'learned', '5000 3000 2000'],
  // the learned strategy alone: it needs no time to think, so many more deals can be played, and chance counts less
  [8, 25, 'each', 'learned', 'old'], [6, 50, 'each', 'learned', 'old'], [2, 25, 'each', 'learned', 'old'],
  [8, 25, 'each', 'learned', 'tight'], [6, 100, 'each', 'learned', 'tight'], [2, 25, 'each', 'learned', 'tight'],
  [6, 50, 'each', 'learned', 'calls'], [6, 50, 'each', 'learned', 'wild'],
]
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emw-matches-')), program = path.join(dir, 'match540'), lines = path.join(dir, 'lines.jsonl')
try {
  const c = spawnSync('g++', ['-std=c++20', '-O2', '-march=x86-64', '-DOLD_SOLVER', '-I' + path.resolve(native), path.join(__dirname, '../../solver/match540.cpp'), '-o', program], { encoding: 'utf8' }); if (c.status !== 0) { console.error(c.stderr); process.exit(1) }
  for (const [i, [players, bb, ante, a, b, prizes]] of MATCHES.entries()) if (!only.length || only.includes(String(i))) {
    const r = spawnSync(program, [path.resolve(data), seconds, players, bb, ante, a, b, 20261224 + i, Math.max(1, os.cpus().length)].map(String), { encoding: 'utf8', env: { ...process.env, JSON: lines, ...(prizes ? { PRIZES: prizes } : {}) } })
    if (r.status !== 0) { console.error(r.stderr || r.stdout); process.exit(1) } console.log(r.stdout.trim())
  }
  const sha256 = createHash('sha256').update(fs.readFileSync(data)).digest('hex'), played = fs.readFileSync(lines, 'utf8').trim().split('\n').map((l) => JSON.parse(l))
  const before = only.length && fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')) : null; if (before && before.data.sha256 !== sha256) throw new Error('The other results in ' + out + ' belong to another data file')
  const place = (m) => MATCHES.findIndex(([players, bb, , a, b]) => players === m.players && bb === m.stackBB && a === m.a && b === m.b), fresh = played.map((m) => ({ ...m, seconds: Number(seconds) }))
  const matches = [...(before ? before.matches.filter((m) => !fresh.some((f) => place(f) === place(m))) : []), ...fresh].sort((x, y) => place(x) - place(y))
  fs.writeFileSync(out, JSON.stringify({ about: 'live: solver 5.40 as in the app. old: solver 5.39 as in the app 6.12. learned: 5.40 without playing hands to their end. tight, calls, wild: three simple kinds of players (solver/match540.cpp). The result is what "a" wins against "b" in 100 hands; plusMinus is the 95 % range of chance.', data: { file: path.basename(data), sha256 }, matches }, null, 1) + '\n')
} finally { fs.rmSync(dir, { recursive: true, force: true }) }
