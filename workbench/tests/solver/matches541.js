'use strict'
// Solver 5.39, 5.40 and 5.41 compared by matches: a measurement, there is nothing to pass. Every deal is played twice with the same cards, the second time with the seats exchanged (solver/match541.cpp).
// Each version meets the same reference players with the same cards, and the versions meet each other.
//   node tests/solver/matches541.js <live541.dat> <live540.dat> <folder source/native of 5.39> <seconds for each match> <result.json> [part ...]      parts: versions, reference, prizes, adapting, alone
// The result file is written after each match. Started again, it goes on with the matches that are missing (for other strategy files or another source of the solver it begins anew).
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawnSync } = require('node:child_process'), { createHash } = require('node:crypto'), { sourceOf } = require('./helpers.js')
const [data, past, native, seconds, out, ...parts] = process.argv.slice(2)
if (!data || !past || !native || !(Number(seconds) > 0) || !out) { console.error('node tests/solver/matches541.js <live541.dat> <live540.dat> <folder source/native of 5.39> <seconds for each match> <result.json> [part ...]'); process.exit(2) }

const VERSIONS = ['adapt', 'live540', 'old'], STYLES = ['calls', 'wild', 'tight', 'shoves'], PRIZES = '5000 3000 2000', plan = []      // prizes in units of 0.01 %
const add = (part, players, bb, a, b, more = {}) => plan.push({ part, players, bb, ante: 'each', a, b, ...more })
for (const [players, bb] of [[2, 25], [6, 50], [8, 25], [2, 100], [6, 100]]) { add('versions', players, bb, 'adapt', 'live540'); add('versions', players, bb, 'adapt', 'old'); add('versions', players, bb, 'live540', 'old') }
for (const [players, bb] of [[6, 15], [3, 15]]) { add('versions', players, bb, 'adapt', 'live540', { prizes: PRIZES }); add('versions', players, bb, 'adapt', 'old', { prizes: PRIZES }); add('versions', players, bb, 'live540', 'old', { prizes: PRIZES }) }
for (const [players, bb] of [[6, 50], [2, 25], [8, 25]]) for (const b of STYLES) for (const a of VERSIONS) add('reference', players, bb, a, b)
for (const b of STYLES) for (const a of VERSIONS) add('prizes', 6, 15, a, b, { prizes: PRIZES })
for (const [players, bb, b] of [[6, 50, 'wild'], [6, 50, 'calls'], [2, 25, 'wild'], [2, 25, 'calls'], [2, 25, 'tight'], [2, 25, 'shoves'], [6, 50, 'live540']]) for (const a of ['live', 'learned']) add('adapting', players, bb, a, b)      // the same without adjusting, and the learned strategy alone
for (const [players, bb] of [[2, 25], [8, 25], [6, 50]]) add('alone', players, bb, 'adapt', 'learned')

const hash = (f) => createHash('sha256').update(fs.readFileSync(f)).digest('hex'), files = { 'live541.dat': hash(data), 'live540.dat': hash(past), source: sourceOf() }, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emw-matches-')), program = path.join(dir, 'match541'), lines = path.join(dir, 'lines.jsonl')
const cards = (m) => 20261226 + [2, 3, 6, 8].indexOf(m.players) * 1000 + m.bb + (m.prizes ? 500 : 0)      // the first number of the cards: the same for all matches at the same table, so the versions are compared with the same hands
const name = (m) => [m.players, m.stackBB ?? m.bb, m.ante, m.a, m.b, m.unit ? m.unit !== 'BB' : !!m.prizes].join(' ')
try {
  const c = spawnSync('g++', ['-std=c++20', '-O2', '-march=x86-64-v2', '-ffp-contract=off', '-DOLD_SOLVER', '-I' + path.resolve(native), path.join(__dirname, '../../solver/match541.cpp'), '-o', program], { encoding: 'utf8' }); if (c.status !== 0) { console.error(c.stderr); process.exit(1) }
  let result = { about: 'adapt: solver 5.41 as in the app, it adjusts to the others. live: the same without adjusting. learned: its learned strategy alone. live540: solver 5.40 as in the app 6.13. old: solver 5.39 as in the app 6.12. calls (calls everything), wild (raises very often), tight (plays few hands), shoves (all-in or fold): simple players that never change. per100Hands: what "a" wins against "b" in 100 hands, plusMinus is the 95 % range of chance. New players sit down after 300 deals.', files, matches: [] }
  if (fs.existsSync(out)) { const before = JSON.parse(fs.readFileSync(out, 'utf8')); if (JSON.stringify(before.files) === JSON.stringify(files)) result = before; else fs.renameSync(out, out + '.before') }
  const todo = plan.filter((m) => (!parts.length || parts.includes(m.part)) && !result.matches.some((x) => name(x) === name(m))); console.log(todo.length + ' of ' + plan.length + ' matches to play, ' + Math.ceil(todo.length * Number(seconds) / 60) + ' minutes')
  for (const m of todo) {
    fs.rmSync(lines, { force: true }); const r = spawnSync(program, [path.resolve(data), seconds, m.players, m.bb, m.ante, m.a, m.b, cards(m), Math.max(1, os.cpus().length)].map(String), { encoding: 'utf8', env: { ...process.env, OLD: path.resolve(past), SESSION: '300', JSON: lines, ...(m.prizes ? { PRIZES: m.prizes } : {}) } })
    if (r.status !== 0) { console.error(r.stderr || r.stdout); process.exit(1) } console.log(r.stdout.trim()); result.matches.push({ part: m.part, seconds: Number(seconds), ...JSON.parse(fs.readFileSync(lines, 'utf8')) }); fs.writeFileSync(out + '.new', JSON.stringify(result, null, 1) + '\n'); fs.renameSync(out + '.new', out)
  }
} finally { fs.rmSync(dir, { recursive: true, force: true }) }
