'use strict'
// Collects every number of the progress report from the recorded results, so that none is typed by hand:
//   node docs/report/values.js <evidence folder> <release folder> <output.json>
const fs = require('node:fs'), path = require('node:path'), { execFileSync } = require('node:child_process')

const [evidence, release, out] = process.argv.slice(2)
if (!evidence || !release || !out) { console.error('node docs/report/values.js <evidence folder> <release folder> <output.json>'); process.exit(2) }
const json = (...at) => JSON.parse(fs.readFileSync(path.join(...at), 'utf8')), n = (x) => x.toLocaleString('en-US'), fail = (text) => { throw new Error(text) }

const identity = json(release, 'BUILD-IDENTITY.json'), r = json(evidence, 'results.json'), windows = json(evidence, 'windows.json').results, old = json(evidence, 'regression/results.json')
for (const part of ['core', 'service', 'dashboard', 'platform', 'browser', 'launcher', 'package', 'windows', 'faults', 'stability', 'windows-long', 'style']) {
  if (!r[part]) fail('No result for ' + part); if (!r[part].ok) fail(part + ' did not pass')
  if (r[part].build !== identity.build) fail(part + ' was tested with build ' + r[part].build + ', not with ' + identity.build)
}
if (old.problems.length) fail('The regression run found: ' + old.problems.join('; '))
const manual = path.join(release, fs.readdirSync(release).find((f) => /User-Manual\.pdf$/.test(f))), pages = Number(/^Pages:\s+(\d+)/m.exec(execFileSync('pdfinfo', [manual], { encoding: 'utf8' }))[1])
const started = windows.find((x) => /^the program starts/.test(x.name)).detail, totals = old.modules.tests.totals, of = (p) => ({ [p + '.passed']: r[p].passed, [p + '.total']: r[p].total }), long = (key, x) => ({
  [key + '.minutes']: Math.round(x.minutes), [key + '.tables']: x.tables, [key + '.decisions']: n(x.decisions), [key + '.late']: n(x.late), [key + '.p50']: Math.round(x.decisionTimeMs.p50), [key + '.p95']: Math.round(x.decisionTimeMs.p95), [key + '.max']: n(Math.round(x.decisionTimeMs.max)) })
const counts = ({ seconds, ...x }) => JSON.stringify(x), range = (x) => (x.mean < 0 ? '−' : '+') + Math.abs(x.mean).toFixed(1) + ' ± ' + x.plusMinus.toFixed(1)
if (!(r.stability.problems >= 0)) fail('The long run does not say how many problems it had')
const played = json(evidence, 'style.json').settings, style = played.flatMap((s, i) => [['hands', n(s.hands)], ['allIn', Math.round(s.handsWithAllInPercent)], ['said', range(s.callsWithEverything.estimatedBB)], ['got', range(s.callsWithEverything.realBB)]].map(([k, v]) => ['style.' + i + '.' + k, v]))
if (played.some((s) => s.callsWithEverything.realBB.mean <= 0 || s.callsWithEverything.tooHighByBB.mean <= 0)) fail('The report says that calls for the whole stack won chips on average, and less than estimated. The measurement does not: change the text')
if (counts(totals.old) !== counts(totals.new)) fail('The old tests ended differently: ' + JSON.stringify(totals))

const values = {
  date: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }), build: identity.build,
  'pc.minutes': 15, 'pc.quick': 2, 'pc.long': 33, 'old.starters': 69,       // counted in the 6.6 package; the times are the lengths of the two tests
  'start.seconds': (started.readyMs / 1000).toFixed(1), 'files.count': started.files, 'manual.pages': pages,
  ...['core', 'service', 'dashboard', 'platform', 'browser', 'launcher', 'package', 'windows'].map(of).reduce((a, b) => ({ ...a, ...b })),
  'faults.noticed': r.faults.passed, 'faults.total': r.faults.total, ...long('linux', r.stability), 'linux.problems': r.stability.problems, ...long('wine', r['windows-long']), 'wine.passed': r['windows-long'].passed, 'wine.total': r['windows-long'].total, ...Object.fromEntries(style),
  'regression.text': n(totals.new.tests) + ' tests: ' + n(totals.new.passed) + ' passed, ' + n(totals.new.failed) + ' failed, ' + n(totals.new.skipped) + ' skipped' + (old.repeated.length ? '. ' + old.repeated.length + ' parts of this run were disturbed at first and had to be run again (see the evidence ZIP)' : ''),
}
fs.writeFileSync(out, JSON.stringify(values, null, 1) + '\n'); console.log(out + ': ' + Object.keys(values).length + ' values')
