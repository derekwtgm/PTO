'use strict'
// All-ins before the flop at many tables, against players of known styles: what does the rule for them (Live::guard) win or lose there, and what would the learned strategy alone (solver/allin541.cpp)? A measurement, there is nothing to pass.
//   node tests/solver/allins-played.js <live541.dat> <result.json> [seconds for each table]
// second-count.js asks what somebody can win who knows all answers. This is the other side: players who do not know them, and play well, wildly, or go all-in far too often. A rule that helps against the one must not cost much against the others.
// The result file is written after each table. Started again, it goes on with the tables that are missing (for another strategy file or another source of the solver it begins anew).
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawnSync } = require('node:child_process'), { createHash } = require('node:crypto'), { sourceOf } = require('./helpers.js')
const [data, out, seconds = '6'] = process.argv.slice(2); if (!data || !out || !(Number(seconds) > 0)) { console.error('node tests/solver/allins-played.js <live541.dat> <result.json> [seconds for each table]'); process.exit(2) }

// One style: everybody plays it. Two: one player has the first one, all others the second.
const STYLES = [['learned'], ['wild', 'learned'], ['shoves', 'learned'], ['raises'], ['wild']], CHIPS = [[2, 25], [2, 60], [3, 20], [3, 40], [4, 25], [4, 60], [6, 15], [6, 25], [6, 50], [6, 100], [8, 25], [8, 60]], PRIZES = [[3, 15], [4, 15], [4, 30], [6, 12], [6, 20], [6, 35], [8, 25]]
const plan = [['equal', CHIPS], ['unequal', CHIPS], ['prizes', PRIZES]].flatMap(([kind, tables]) => STYLES.flatMap((style) => tables.filter(([players]) => players > 2 || style.length === 1).map(([players, bb]) => ({ kind, style: style.join(' '), players, bb }))))
const hash = (f) => createHash('sha256').update(fs.readFileSync(f)).digest('hex'), files = { strategy: hash(data), source: sourceOf() }, same = (a, b) => ['kind', 'style', 'players', 'bb'].every((k) => a[k] === b[k])
let result = null; try { result = JSON.parse(fs.readFileSync(out, 'utf8')); if (JSON.stringify([result.files, result.seconds]) !== JSON.stringify([files, Number(seconds)])) result = null } catch { /* begin anew */ } result ||= { files, seconds: Number(seconds), threads: os.cpus().length, rows: [] }
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'allin541-')), program = path.join(dir, 'allin541'), c = spawnSync('g++', ['-std=c++20', '-O3', '-march=x86-64-v2', '-ffp-contract=off', path.join(__dirname, '../../solver/allin541.cpp'), '-o', program, '-lpthread'], { encoding: 'utf8' })
try {
  if (c.status !== 0) throw new Error(c.stderr.slice(0, 2000))
  for (const m of plan) {
    if (result.rows.some((x) => same(x, m))) continue; const file = path.join(dir, 'row.json'); fs.rmSync(file, { force: true })
    const r = spawnSync(program, [path.resolve(data), m.players, m.bb, seconds, ...m.style.split(' ')].map(String), { encoding: 'utf8', env: { ...process.env, THREADS: String(os.cpus().length), SEED: '614', JSON: file, SPREAD: m.kind === 'unequal' ? '0.6' : '0', PRIZES: m.kind === 'prizes' ? '50 30 20' : '' } }); if (r.status !== 0) throw new Error(JSON.stringify(m) + ': ' + (r.stderr || r.error || 'exit ' + r.status))
    const { hands, changed, all, alone, others } = JSON.parse(fs.readFileSync(file, 'utf8')); result.rows.push({ ...m, hands, changed, all, alone: alone || null, others: others || null }); fs.writeFileSync(out, JSON.stringify(result, null, 1) + '\n')
    console.log([m.kind, m.style, m.players + ' players', m.bb + ' BB'].join(', ') + ': ' + all.allIns + ' all-ins in ' + hands + ' hands, ' + changed + ' answers changed; for 100 hands ' + all.rule.toFixed(2) + ' +- ' + all.error.toFixed(2) + ' with the rule, ' + all.byHeart.toFixed(2) + ' +- ' + all.errorByHeart.toFixed(2) + ' by heart')
  }
} catch (e) { console.error(e.message); process.exitCode = 1 } finally { fs.rmSync(dir, { recursive: true, force: true }) }
