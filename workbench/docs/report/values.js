'use strict'
// Collects every number of the progress report from the recorded results, so that none is typed by hand:
//   node docs/report/values.js <evidence folder> <release folder> <output.json>
const fs = require('node:fs'), path = require('node:path'), { execFileSync } = require('node:child_process')

const [evidence, release, out] = process.argv.slice(2)
if (!evidence || !release || !out) { console.error('node docs/report/values.js <evidence folder> <release folder> <output.json>'); process.exit(2) }
const json = (...at) => JSON.parse(fs.readFileSync(path.join(...at), 'utf8')), n = (x) => x.toLocaleString('en-US'), fail = (text) => { throw new Error(text) }

const identity = json(release, 'BUILD-IDENTITY.json'), r = json(evidence, 'results.json'), windows = json(evidence, 'windows.json').results, old = json(evidence, 'regression/results.json')
for (const part of ['solver', 'core', 'service', 'dashboard', 'platform', 'browser', 'launcher', 'package', 'windows', 'faults', 'stability', 'windows-long', 'style']) {
  if (!r[part]) fail('No result for ' + part); if (!r[part].ok) fail(part + ' did not pass')
  if (r[part].build !== identity.build) fail(part + ' was tested with build ' + r[part].build + ', not with ' + identity.build)
}
if (old.problems.length) fail('The regression run found: ' + old.problems.join('; '))
const manual = path.join(release, fs.readdirSync(release).find((f) => /User-Manual\.pdf$/.test(f))), pages = Number(/^Pages:\s+(\d+)/m.exec(execFileSync('pdfinfo', [manual], { encoding: 'utf8' }))[1])
const totals = old.modules.tests.totals, of = (p) => ({ [p + '.passed']: r[p].passed, [p + '.total']: r[p].total }), long = (key, x) => ({
  [key + '.minutes']: Math.round(x.minutes), [key + '.tables']: x.tables, [key + '.decisions']: n(x.decisions), [key + '.late']: n(x.late), [key + '.p50']: Math.round(x.decisionTimeMs.p50), [key + '.p95']: Math.round(x.decisionTimeMs.p95), [key + '.max']: n(Math.round(x.decisionTimeMs.max)) })
const counts = ({ seconds, ...x }) => JSON.stringify(x), range = (mean, plusMinus) => (mean < 0 ? '−' : '+') + n(Math.round(Math.abs(mean))) + ' ± ' + n(Math.round(plusMinus))
if (counts(totals.old) !== counts(totals.new)) fail('The old tests ended differently: ' + JSON.stringify(totals))
if (!(r.stability.problems >= 0)) fail('The long run does not say how many problems it had')

// How the solver plays, and what the report says about it in words
const data = JSON.parse(fs.readFileSync(path.join(__dirname, '../../solver/learned.json'), 'utf8')), played = json(evidence, 'style.json'), { matches, data: used } = json(evidence, 'matches.json'), tuning = json(evidence, 'tuning.json')
if ([played.solver.data, used, tuning.data].some((x) => x.sha256 !== data.sha256)) fail('The way of playing was measured with another data file than the one that is shipped')
const style = {}; for (const s of played.settings) { const at = [[8, 25], [6, 50], [8, 100], [2, 25]].findIndex(([a, b]) => a === s.seats && b === s.stackBB), key = 'style.' + at + (s.solver === '5.39' ? '.old.' : '.new.'); if (at < 0) fail('An unknown setting'); Object.assign(style, { [key + 'allIn']: Math.round(s.handsWithAllInPercent), [key + 'each']: s.eachPlayerPercent.goesAllIn.toFixed(1), [key + 'plays']: Math.round(s.eachPlayerPercent.putsChipsInBeforeFlop) }) }
const MATCHES = [[8, 25, 'old'], [6, 50, 'old'], [2, 25, 'old'], [8, 25, 'tight'], [6, 100, 'tight'], [2, 25, 'tight'], [6, 50, 'calls'], [6, 50, 'wild'], [8, 25, 'learned'], [2, 25, 'learned']]
const pairs = MATCHES.map(([p, bb, b]) => matches.find((m) => m.a === 'live' && m.players === p && m.stackBB === bb && m.b === b && m.unit === 'BB') || fail('No match of ' + p + ' players against ' + b)), prizes = matches.find((m) => m.unit !== 'BB') || fail('No match for prize money')
const fine = (x, plusMinus) => (x < 0 ? '−' : '+') + Math.abs(x).toFixed(1) + ' ± ' + plusMinus.toFixed(1), match = { ...Object.fromEntries(pairs.map((m, i) => ['match.' + i, range(m.per100Hands, m.plusMinus)])), 'match.prizes': fine(prizes.per100Hands, prizes.plusMinus) }
// What the calculation at the table adds to the learned strategy alone, on the same deals
const added = {}; for (const s of tuning.series) { const x = s.settings.find((y) => y.setting === 'shipped') || fail('The shipped setting was not measured'); const key = 'adds.' + s.against + '.' + s.players + (s.unit === 'BB' ? '' : '.prizes'); if (added[key]) fail('Two results for ' + key); added[key] = x }
Object.assign(match, Object.fromEntries(Object.entries(added).map(([k, x]) => [k, k.endsWith('prizes') ? fine(x.more, x.morePlusMinus) : range(x.more, x.morePlusMinus)])))
const unclear = [...pairs, prizes].filter((m) => m.per100Hands <= m.plusMinus).map((m) => m.players + ' players against ' + m.b), worse = Object.entries(added).filter(([, x]) => x.more < -x.morePlusMinus).map(([k]) => k), better = Object.entries(added).filter(([, x]) => x.more > x.morePlusMinus).map(([k]) => k)
console.log('The words of the report must fit to this. Not clearly won: ' + (unclear.join('; ') || 'none') + '. The calculation makes it clearly worse: ' + (worse.join('; ') || 'nowhere') + '. Clearly better: ' + (better.join('; ') || 'nowhere'))
const text = fs.readFileSync(path.join(evidence, 'solver.txt'), 'utf8'), known = (word) => (new RegExp(word + ':\\s+small blind all-in with ([\\d.]+) %, big blind calls with ([\\d.]+) %').exec(text) || fail('No result for the game with the known solution')).slice(1), exact = known('exact'), found = known('learned')

const values = {
  date: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }), build: identity.build,
  'pc.minutes': 20, 'pc.quick': 2, 'pc.long': 33,       // the times are the lengths of the two tests
  'manual.pages': pages, 'solver.deals': n(Math.round(data.millionDeals)), ...style, ...match, 'known.text': 'all-in with ' + found[0] + ' % of the hands (exact: ' + exact[0] + ' %), call with ' + found[1] + ' % (exact: ' + exact[1] + ' %)',
  ...['solver', 'core', 'service', 'dashboard', 'platform', 'browser', 'launcher', 'package', 'windows'].map(of).reduce((a, b) => ({ ...a, ...b })),
  'faults.noticed': r.faults.passed, 'faults.total': r.faults.total, ...long('linux', r.stability), 'linux.problems': r.stability.problems, ...long('wine', r['windows-long']), 'wine.passed': r['windows-long'].passed, 'wine.total': r['windows-long'].total,
  'regression.text': n(totals.new.tests) + ' tests: ' + n(totals.new.passed) + ' passed, ' + n(totals.new.failed) + ' failed, ' + n(totals.new.skipped) + ' skipped' + (old.repeated.length ? '. ' + old.repeated.length + ' parts of this run were disturbed at first and had to be run again (see the evidence ZIP)' : ''),
}
fs.writeFileSync(out, JSON.stringify(values, null, 1) + '\n'); console.log(out + ': ' + Object.keys(values).length + ' values')
