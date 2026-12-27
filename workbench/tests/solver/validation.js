'use strict'
// The mathematical checks of solver 5.41, for the report. Some have a result that is known or can be counted a second way (they must pass), others measure (how much can still be won against the learned strategy).
//   node tests/solver/validation.js <live541.dat> <live540.dat> <result.json> [part ...]      parts: chances, calls, clashes, ranges, folded, values, errors, doubts, unlearned, rivers, deep, aces, sizes, answers, small, giving, prizes, river, situations, positions, textbook, known, recognise, best
// The result file is written after each part. Started again, it goes on with what is missing (for another strategy file or another source of the solver it begins anew).
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawnSync } = require('node:child_process'), { createHash } = require('node:crypto'), { sourceOf } = require('./helpers.js')
const [data, past, out, ...parts] = process.argv.slice(2)
if (!data || !past || !out) { console.error('node tests/solver/validation.js <live541.dat> <live540.dat> <result.json> [part ...]'); process.exit(2) }

// Fold or all-in, the small blind against the big blind: [big blinds, ante], or prizes and big blinds of the small blind, the big blind and the others, who have folded
const KNOWN = [{ bb: 5 }, { bb: 7, ante: 0.1 }, { bb: 10 }, { bb: 15 }, { bb: 20, ante: 0.1 }, { prizes: '50 30 20', chips: '10 10 10' }, { prizes: '50 30 20', chips: '10 10 4 4' }, { prizes: '1 1 1', chips: '12 8 6 3' }, { prizes: '50 30 20', chips: '8 15 20 10 6', ante: 0.1 }, { prizes: '65 35', chips: '6 14 12' }]
// The best answer to the learned strategy: players, big blinds, prizes
const BEST = [[2, 10], [2, 25], [2, 50], [2, 100], [2, 200], [3, 25], [6, 25], [6, 50], [6, 100], [8, 25], [3, 15, '50 30 20'], [6, 15, '50 30 20'], [8, 25, '50 30 20']]

// How soon the solver notices how somebody plays, and how often it sees something in a player like itself: players, big blinds, sessions of 300 hands, styles
const HABITS = ['calls', 'wild', 'shoves', 'raises', 'tight', 'folds', 'random', 'big'], NOTICE = [[6, 50, 300, ['learned']], [2, 25, 300, ['learned']], [6, 50, 40, HABITS], [2, 25, 40, HABITS]]

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emw-validation-')), source = (f) => path.join(__dirname, '../../solver', f), hash = (f) => createHash('sha256').update(fs.readFileSync(f)).digest('hex')
const run = (program, args, env = {}) => { const r = spawnSync(path.join(dir, program), args.map(String), { encoding: 'utf8', env: { ...process.env, ...env }, maxBuffer: 1 << 26 }); return { ok: r.status === 0, text: (r.stdout || '') + (r.stderr || '') } }
const build = (name, file) => { if (fs.existsSync(path.join(dir, name))) return; const r = spawnSync('g++', ['-std=c++20', '-O3', '-march=native', file, '-o', path.join(dir, name), '-pthread'], { encoding: 'utf8' }); if (r.status !== 0) throw new Error(r.stderr) }
const files = { 'live541.dat': hash(data), 'live540.dat': hash(past), source: sourceOf() }, lines = path.join(dir, 'lines.jsonl'), table = path.join(dir, 'tables.bin'), equity = path.join(dir, 'equity.bin')
let result = { files, parts: {} }
if (fs.existsSync(out)) { const before = JSON.parse(fs.readFileSync(out, 'utf8')); if (JSON.stringify(before.files) === JSON.stringify(files)) result = before; else fs.renameSync(out, out + '.before') }
const save = () => { fs.writeFileSync(out + '.new', JSON.stringify(result, null, 1) + '\n'); fs.renameSync(out + '.new', out) }, wanted = (p) => (!parts.length || parts.includes(p)) && !(result.parts[p] && result.parts[p].ok)
const inside = (part, args, fits) => {      // one of the checks of check541.cpp
  if (!wanted(part)) return; build('check541', path.join(__dirname, 'check541.cpp')); const r = run('check541', [part, ...args]); if (!r.ok) throw new Error(part + ': ' + r.text)
  const found = JSON.parse(r.text); result.parts[part] = { ok: fits(found), ...found }; save(); console.log((result.parts[part].ok ? 'passed  ' : 'FAILED  ') + part + '  ' + r.text.trim().slice(0, 300))
}
const listed = (part, plan, of) => {      // a list of runs, each saved at once
  if (!wanted(part)) return; const list = (result.parts[part] ||= { ok: false, list: [] }).list
  for (const x of plan) { const key = JSON.stringify(x); if (list.some((y) => y.key === key)) continue; const found = of(x); list.push({ key, ...found }); save(); console.log(part + '  ' + JSON.stringify(found)) }
  result.parts[part].ok = plan.every((x) => list.some((y) => y.key === JSON.stringify(x) && y.ok !== false)); save()
}
;(async () => { try {
  inside('chances', [data, 12], (x) => x.otherWinner === 0 && x.largestDifference < 8e-6 && x.pairs.every((p) => p.boards === 1712304))
  inside('calls', [data, 4000], (x) => Math.abs(x.mean) < 0.08 && x.within196 > 0.92 && x.within350 > 0.99)
  inside('clashes', [data, 1000000], (x) => x.ways.every((w) => w.clashes === 0 && w.spread < 1.5 && w.largestDifference < 0.002))
  // the steps of the calculation at the table against plain counts of played hands: which hands the others can hold, the cards that lie in folded hands, what each choice is worth, the errors it tells, solved rivers
  inside('ranges', [data, 12], (x) => x.off.length === 0 && x.worst < 4 && x.ranges > 60)
  inside('folded', [data, 12], (x) => x.cases.every((c) => c.deals > 50000 && c.largestDifference < 0.5 * c.withoutTheFoldedCards))
  inside('values', [data, 0.2], (x) => x.cases.length === 11 && x.cases.every((c) => c.deals > 0) && x.values > 50 && x.most < 4 && x.spread < 1.6)
  inside('errors', [data, 200], (x) => x.ways.every((w, i) => w.oneAfterTheOther === i > 0 && w.choices > 4 && w.ratio > 0.85 && w.ratio < 1.15 && w.most < 1.4))
  inside('doubts', [data, 400, 12, 3], (x) => x.hands > 350 && x.told.spread < 1.15 && x.told.beyond2 < 0.06 && x.told.beyond3 < 0.01 && x.told.clear.claims > 1000 && x.told.clear.wrong < 0.01)
  inside('unlearned', [data, 20000], (x) => x.wrong === 0 && x.withoutPrice > 100)
  inside('rivers', [data, 150, 2], (x) => x.strange === 0 && x.answers > 200 && x.loss < 0.5 && x.above1 < 0.15 && x.beyond2 < 0.12 && x.beyond3 < 0.06)
  inside('deep', [data, 60, 1000, 2], (x) => x.rivers === 60 && x.refused === 0 && x.lost < 0.025 && x.lost < x.whole.lost)
  // against players who act at random, folding aces before the flop is a mistake when only chips count: less than one time in a hundred, on average over random raise wars, for each number of raises
  inside('aces', [data, 400000], (x) => x.chips.every((k) => k.n > 10000 && k.fold < 0.01))
  // raises of every size before the flop, as at the table: no huge all-in that was never learned, some hands always raise again, and the larger the raise, the more is folded (2 points are allowed for the learning and the grid of sizes)
  inside('sizes', [data, 10, 15, 25, 50, 100, 200], (x) => x.decisions > 8000 && x.wrong === 0 && x.neverLearned === 0 && x.rows.every((r) => r.did[2] + r.did[3] >= 1) && x.rows.every((r, i) => !i || r.bb !== x.rows[i - 1].bb || r.by !== x.rows[i - 1].by || r.did[0] > x.rows[i - 1].did[0] - 2))
  // some 40,000 raises of every kind before the flop: all who still have to answer never give up together more often than the price of the raise allows (with prize money that count is only a rough one, so it is told, but not judged), and never clearly more often than against the all-in
  inside('answers', [data], (x) => x.wrong === 0 && x.kinds.length === 10 && x.kinds.every((k) => k.raises > 50 && k.moreThanAllIn === 0 && (k.kind.startsWith('prizes') || k.tooOften === 0)))
  inside('prizes', [], (x) => x.table < 1e-12 && x.sums < 1e-12 && x.others < 2e-6 && Math.abs(x.thousandEqual - 0.001) < 1e-7 && Math.abs(x.mixedSum - 1) < 1e-4 && Math.abs(x.fiveThousand - 0.0002) < 1e-7)
  inside('river', [], (x) => x.aces > 0.999 && Math.abs(x.queens - 0.5) < 0.01 && x.gap < 0.001 && x.wideGap400 < 0.005)
  inside('situations', [200000], (x) => x.faults === 0)
  const live = () => {      // the live solver as the app asks it, with the strategy file beside it
    const at = path.join(dir, 'solver'), code = path.join(dir, 'ask541.cpp'), exe = path.join(at, 'ask541'); if (fs.existsSync(exe)) return exe; fs.mkdirSync(at); fs.writeFileSync(code, '#include "modes541.hpp"\nint main(int n, char** a) { return n == 2 ? em541::mode(a[1], "check") : 2; }\n'); fs.symlinkSync(path.resolve(data), path.join(at, 'live541.dat'))
    const c = spawnSync('g++', ['-std=c++20', '-O3', '-march=native', '-I' + source(''), code, '-o', exe, '-pthread'], { encoding: 'utf8' }); if (c.status !== 0) throw new Error(c.stderr); return exe
  }
  if (wanted('small')) { const x = await require('./small-raises.js').small(live()); result.parts.small = x; save(); console.log((x.ok ? 'passed  ' : 'FAILED  ') + 'small  at most ' + x.mostBB + ' BB and ' + x.mostPercent + ' % of the prizes per hand') }
  if (wanted('giving')) { const x = await require('./giving-up.js').giving(live()); result.parts.giving = x; save(); console.log((x.ok ? 'passed  ' : 'FAILED  ') + 'giving  a raise that the solver seldom makes itself brings at most ' + x.mostBB + ' BB and ' + x.mostPercent + ' % of the prizes per hand') }
  if (wanted('positions')) {
    const { ok, ...found } = require('./positions.js').positions(live()); result.parts.positions = { ok, ...found }; save(); console.log((ok ? 'passed  ' : 'FAILED  ') + 'positions  ' + found.asked + ' situations, faults: ' + JSON.stringify(found.faults))
  }
  // Plays about which the usual books agree (tests/library/textbook.js). Judged like a decision of the user in the study library: none may be called a big mistake and at most one in twenty a mistake.
  // Then what each version does itself there: only measured. The older versions are asked with the program of the app, which lies beside the strategy files.
  if (wanted('textbook')) {
    const T = require('../library/textbook.js'), ask = T.program(live()), older = path.join(path.dirname(path.resolve(past)), 'mwcli'), judged = await T.judged(ask), itself = { '5.41': await T.played(ask) }
    for (const version of ['5.40', '5.39']) { if (!fs.existsSync(older)) throw new Error('The program mwcli must lie beside live540.dat'); itself[version] = await T.played(T.program(older), { version }) }
    result.parts.textbook = { ok: judged.count.big === 0 && judged.count.mistake <= judged.plays / 20, judged, itself }; save(); console.log((result.parts.textbook.ok ? 'passed  ' : 'FAILED  ') + 'textbook  ' + JSON.stringify(judged.count) + '  ' + Object.entries(itself).map(([v, x]) => v + ' ' + x.agrees + ' %').join(', '))
  }
  if (wanted('known') || wanted('best')) { build('train541', source('train541.cpp')); const r = run('train541', ['parts', path.resolve(data), table, equity]); if (!r.ok) throw new Error(r.text) }
  listed('known', KNOWN, (x) => {
    build('known541', source('known541.cpp')); fs.rmSync(lines, { force: true }); const r = run('known541', [equity, x.bb || 10, 3, x.ante || 0], { JSON: lines, ...(x.prizes ? { PRIZES: x.prizes, CHIPS: x.chips } : {}) })
    if (!fs.existsSync(lines)) throw new Error(r.text); return { ok: r.ok, ...JSON.parse(fs.readFileSync(lines, 'utf8')) }
  })
  // A false alarm may not be more frequent than its mathematical limit (2.6 standard errors of the measurement above it are allowed for chance); every clear habit must be noticed within 300 hands.
  // "folds" is no clear habit: that player gives up only a tenth to a quarter more often than the strategy, because most hands are clear cases for both. How often it is noticed is only reported.
  listed('recognise', NOTICE, ([players, bb, sessions, styles]) => {
    build('recognise541', source('recognise541.cpp')); const r = run('recognise541', [path.resolve(data), sessions, players, bb, 300, ...styles]); if (!r.ok) throw new Error(r.text); const rows = r.text.trim().split('\n').map((x) => JSON.parse(x))
    return { ok: rows.every((x) => x.style === 'learned' ? x.ever <= x.atMost + 2.6 * Math.sqrt(x.atMost * (1 - x.atMost) / x.sessions) : x.setting !== 'normal' || x.style === 'folds' || x.after.at(-1).adjusted >= 0.9), rows }
  })
  listed('best', BEST.flatMap(([players, bb, prizes]) => ['5.41', '5.40'].map((solver) => ({ solver, players, bb, prizes }))), (x) => {
    build('exploit541', source('exploit541.cpp')); const r = run('exploit541', ['best', table, equity, x.solver === '5.41' ? path.resolve(data) : 'old:' + path.resolve(past), x.players, x.bb, 1], { DEALS: '.3', ...(x.prizes ? { PRIZES: x.prizes } : {}) })
    const m = /\(([\d.]+) billion decisions\) wins (-?[\d.]+) \+- ([\d.]+) (.*?) per 100 hands/.exec(r.text); if (!r.ok || !m) throw new Error(r.text); return { ...x, wins: Number(m[2]), plusMinus: Number(m[3]), unit: m[4], billionDecisions: Number(m[1]) }
  })
} finally { fs.rmSync(dir, { recursive: true, force: true }) }
const failed = Object.entries(result.parts).filter(([, p]) => !p.ok).map(([k]) => k); console.log(failed.length ? 'FAILED: ' + failed.join(', ') : 'all parts that were run have passed'); process.exitCode = failed.length ? 1 : 0
})().catch((e) => { console.error(String(e && e.stack || e)); process.exitCode = 1 })
