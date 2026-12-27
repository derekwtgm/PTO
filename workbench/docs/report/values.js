'use strict'
// Collects every number of the reports from the recorded results, so that none is typed by hand:
//   node docs/report/values.js <evidence folder> <release folder> <output.json> [--draft]
// The output has one set of values for each report of this folder, build.js takes the right one. Every test must have run with the build, the source of the
// solver and the strategy file of the release, and must have passed. A test that failed stops this program, unless open.json beside it says in plain words
// what failed and why it stays open: { "<part>": "…" }. Then the reports print FAILED and these words.
// --draft: what is missing or does not fit is told and left out.
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib'), { execFileSync } = require('node:child_process')
const { num, range, table } = require('./parts.js'), { validation } = require('./of-validation.js'), { comparison } = require('./of-comparison.js'), { stability, journalOf, first, guarded, quiet } = require('./of-stability.js')

const draft = process.argv.includes('--draft'), [evidence, release, out] = process.argv.slice(2).filter((x) => !x.startsWith('--'))
if (!evidence || !release || !out) { console.error('node docs/report/values.js <evidence folder> <release folder> <output.json> [--draft]'); process.exit(2) }
const ROOT = path.join(__dirname, '../..'), at = (...p) => path.join(evidence, ...p), json = (file) => JSON.parse(fs.readFileSync(file, 'utf8')), there = (...p) => fs.existsSync(at(...p))
const troubles = [], wrong = (text) => { if (!draft) throw new Error(text); troubles.push(text); return null }
/** One of the parts that may be missing in a draft. */
const attempt = (name, make) => { try { return make() } catch (e) { if (!draft) throw e; troubles.push(name + ': ' + e.message); return {} } }

const identity = json(path.join(release, 'BUILD-IDENTITY.json')), results = there('results.json') ? json(at('results.json')) : {}, open = fs.existsSync(path.join(__dirname, 'open.json')) ? json(path.join(__dirname, 'open.json')) : {}
const learned = attempt('learned541.json', () => json(path.join(ROOT, 'solver/learned541.json'))), shipped = identity.solver.data.find((d) => d.version === '5.41').sha256, source = require('../../tests/solver/helpers.js').sourceOf()
if (learned.sha256 !== shipped) wrong('solver/learned541.json tells of another strategy file than the one of the release')

/** A recorded part: it must fit the release, and it must have passed or be told in open.json. */
function part(name) {
  const r = results[name]; if (!r) return wrong('No result for ' + name)
  if (r.build !== identity.build) return wrong(name + ' was tested with build ' + r.build + ', not with ' + identity.build)
  if (!r.ok && !open[name]) wrong(name + ' did not pass, and open.json says nothing about it')
  return r
}
/** What a test on a computer of GitHub said (tests/windows/read.js puts its files together). */
function native(name) {
  const file = at('native', name, 'result.json'); if (!fs.existsSync(file)) return wrong('No result from Windows itself for ' + name)
  const r = json(file); if (r.build !== identity.build) return wrong('native/' + name + ' was tested with build ' + r.build + ', not with ' + identity.build)
  if (r.class !== 'PASS' && !open['native-' + name]) wrong('native/' + name + ' did not pass, and open.json says nothing about it: ' + r.reasons.join(' | '))
  return { ...r, ok: r.class === 'PASS', total: r.passed + r.failed + r.skipped }
}
const failed = { html: '<b class="not">FAILED</b>' }, state = (r) => !r ? '–' : r.ok ? num(r.passed) + ' of ' + num(r.total) + (r.skipped ? ', ' + num(r.skipped) + ' not possible there' : '') : { html: failed.html + ', ' + num(r.passed) + ' of ' + num(r.total) }
const LINUX = 'Linux', WINE = 'Wine', WINDOWS = 'Windows'

// ---- what was tested ----

const old = attempt('regression', () => json(at('regression/results.json'))), totals = old.modules && old.modules.tests.totals, counts = ({ seconds, ...x }) => JSON.stringify(x)
if (old.problems && old.problems.length) wrong('The regression run found: ' + old.problems.join('; ')); if (totals && counts(totals.old) !== counts(totals.new)) wrong('The old tests ended differently: ' + JSON.stringify(totals))
const said = (r, what) => r ? what(r) : '–', p = Object.fromEntries(['solver', 'validation', 'core', 'faults', 'service', 'library', 'dashboard', 'browser', 'long-run', 'platform', 'launcher', 'package', 'windows', 'update'].map((k) => [k, part(k)])), n = Object.fromEntries(['system', 'package', 'launcher', 'defender', 'update', 'same-answers'].map((k) => [k, native(k)]))
const tests = [
  'The solver', ['Rules, games with a known solution, clear situations, the older versions unchanged', state(p.solver), LINUX], ['Mathematical checks (report of its own)', state(p.validation), LINUX],
  ['Questions to solver 5.41 that the program for Linux had answered: is every answer the same?', state(n['same-answers']), WINDOWS],
  'The app', ['Decisions, tables, own seat, session, history, solver connection', state(p.core), LINUX + '. Most of these tests use a stand-in for the solver, some the real one.'], ['Faults built into the core on purpose', said(p.faults, (r) => r.ok ? num(r.passed) + ' of ' + num(r.total) + ' noticed' : failed), LINUX],
  ['Service, saved games, replay, self-checks, settings, security of the connection', state(p.service), LINUX], ['Study library: files, hands, marks, texts, ranges', state(p.library), LINUX], ['Every page of the dashboard', state(p.dashboard), LINUX + ', real browser, most with a stand-in for the service'],
  ['Dashboard with mouse and keyboard', state(p.browser), LINUX + ', real browser, service and solver'], ['The tools of the four-hour test: do they notice wrong records and an app that is ill?', state(p['long-run']), LINUX],
  ['Bot interface with a stand-in for the platform', state(p.platform), { html: LINUX + '. <b>Not the real service.</b>' }], ['Tests of version 6.6 (regression)', totals ? num(totals.new.tests) + ' tests: ' + num(totals.new.passed) + ' passed, ' + num(totals.new.failed) + ' failed, ' + num(totals.new.skipped) + ' skipped' : '–', LINUX + '. The old tests in the old program, with the eight rule files of the new app. Every one ended as with the old files.'],
  'The Windows program', ['Start program (launcher)', state(p.launcher), WINE], ['Start program (launcher)', state(n.launcher), WINDOWS], ['Setup, update, uninstall, portable ZIP', state(p.package), WINE + ' and Linux'], ['Setup, update, uninstall', state(n.package), WINDOWS],
  ['The first Setup of 26 December, used and then replaced by this one: every file new, everything saved still there', state(p.update), WINE], ['The same', state(n.update), WINDOWS],
  ['Whole package from Setup to uninstall', state(p.windows), WINE], ['Whole package from Setup to uninstall, at 125 % scaling', state(n.system), WINDOWS], ['Microsoft Defender looks through Setup, ZIP and program', state(n.defender), WINDOWS],
]

// ---- the long runs ----

/** [name in the report, result, journal]. On Windows itself the last job has the whole run, also when a second one had to go on with it. */
function longRuns() {
  const list = [], jobs = fs.existsSync(at('native')) ? fs.readdirSync(at('native')).filter((d) => /^long-\d+$/.test(d) && there('native', d, 'long.json')).sort() : [], last = jobs.at(-1)
  if (last) { const r = json(at('native', last, 'long.json')); if (r.program.build !== identity.build) wrong('The long run on Windows itself used build ' + r.program.build); list.push(['Native Windows', r, at('native', last, 'journal.jsonl')]) } else wrong('No long run on Windows itself')
  for (const [name, title] of [['endurance', 'Linux'], ['windows-endurance', 'Wine']]) if (part(name)) list.push([title, json(at(name + '.json')), at(name + '.journal.jsonl')])
  for (const [title, r] of list) if (r.verdict === 'failed' && !open['long-' + title]) wrong('The long run (' + title + ') did not pass, and open.json says nothing about it')
  return list
}
const runs = attempt('long runs', longRuns), its = attempt('stability', () => stability(runs.map(([name, result, journal]) => { const machine = path.join(path.dirname(journal), 'machine.json'); return { name, result, journal: fs.existsSync(journal) ? journalOf(fs.readFileSync(journal, 'utf8')) : null, machine: name === 'Native Windows' && fs.existsSync(machine) ? json(machine) : null } })))
/** The runs of the first files of this milestone (another build, told apart from the others). */
const replaced = ['first', 'second', 'third'].flatMap((set) => there(set + '-files') ? fs.readdirSync(at(set + '-files')).filter((d) => /^long-\d+$/.test(d) && there(set + '-files', d, 'long.json')).sort().map((d, i) => ({ set, name: 'Native Windows, ' + set + ' files' + (i ? ' (' + (i + 1) + ')' : ''), result: json(at(set + '-files', d, 'long.json')) })) : [])
for (const r of replaced) if (r.result.program.build === identity.build) wrong(r.set + '-files holds a run of this build')
const long = Array.isArray(runs) ? runs : [], sum = (f) => long.reduce((a, [, r]) => a + f(r), 0), late = sum((r) => r.late.unasked), whole = long.every(([, r]) => r.over && !r.decisionTimes.lastTryOnly), slow = whole ? sum((r) => r.over.unasked + r.never.unasked) : 0, forced = whole ? sum((r) => r.over.onPurpose + r.never.onPurpose) : 0, faults = sum((r) => Object.values(r.faults.byClass).reduce((a, x) => a + x, 0)), broken = sum((r) => r.faults.crashes + r.faults.standstills + r.faults.silent)
const main = long.length && long[0][0] === 'Native Windows' ? long[0][1] : null, short = long.filter(([, r]) => r !== main).map(([name, r]) => num(r.playedMinutes) + ' minutes ' + (name === 'Wine' ? 'in Wine' : 'on ' + name))
const words = long.length ? (main ? 'On real Windows, in ' + num(main.playedMinutes) + ' minutes: ' + num(main.decisions) + ' decisions in ' + num(main.hands) + ' hands. ' + (short.length ? 'Together with the shorter runs (' + short.join(', ') + '): ' : 'That is ') : 'All runs together: ') + num(sum((r) => r.decisions)) + ' decisions in ' + num(sum((r) => r.hands)) + ' hands, ' + (broken ? num(broken) + ' crashes, standstills or silent failures' : 'no crash, no standstill and no silent failure of the solver') + ', ' + (faults ? num(faults) + ' faults in the recorded hands' : 'no fault in the recorded hands') + ', and ' +
  (whole ? (slow ? num(slow) + (slow === 1 ? ' decision' : ' decisions') : 'no decision') + ' that took longer than 1.5 seconds or never came' + (late ? ' (' + num(late) + (late === 1 ? ' answer' : ' answers') + ' came too late)' : '') + (forced ? ', apart from ' + num(forced) + ' while something was done to the app on purpose' : '') : late ? num(late) + (late === 1 ? ' answer' : ' answers') + ' later than 1.5 seconds' : 'no answer later than 1.5 seconds') + '. A late answer is never played: the question is asked again.' : ''      // whole: false for runs of an older version, which wrote down only the last try of each decision

/** Ten tables for an hour on Windows itself with its virus protection switched on, and an hour on Linux in which nothing was done to the app. */
const apart = (folder, more) => attempt(folder, () => { const result = json(at(folder, 'long.json')); if (result.program.build !== identity.build && folder.startsWith('native')) wrong(folder + ' was made with build ' + result.program.build); if (result.verdict === 'failed' && !open[folder]) wrong(folder + ' did not pass, and open.json says nothing about it'); return { result, journal: journalOf(fs.readFileSync(at(folder, 'journal.jsonl'), 'utf8')), ...(more ? { machine: json(at(folder, 'machine.json')) } : {}) } })
const shield = apart('native/guarded', true), calm = apart('quiet-hour', false), hour = calm.result ? quiet(calm, long.find(([name]) => name === 'Linux')?.[1]) : null
/** The same questions to solver 5.41 on Linux and on Windows itself (tests/solver/same-answers.js). row: the state and the words of one row of the request, words: a sentence for the validation report. */
const again = attempt('the same answers on Windows', () => {
  const x = json(at('native/same-answers/same-answers.json')); if (x.now.platform !== 'win32' || x.now.program !== identity.solver.sha256 || x.before.build !== identity.solver.build || x.same !== x.questions) throw new Error('The answers on Windows are not all the same, or another program was asked')
  return { row: '<td class="done">Done</td><td>Also between Linux and Windows: ' + num(x.questions) + ' questions were asked again on real Windows, and all ' + num(x.numbers) + ' entries in the answers (numbers and words) were the same. The answers of 5.40 and 5.39 are the same as in 6.13.</td>', questions: x.questions, words: 'The solver program in your Setup is the one for Windows. On a real Windows it was asked ' + num(x.questions) + ' questions that the one for Linux had answered, and all ' + num(x.numbers) + ' entries in the answers (numbers and words) were the same.' }
})
/** How often raises over the bet of somebody else were valued on the flop, in random hands (trials/sweep-*, made by tests/solver/sweep.js). */
const flops = attempt('the trial with random hands', () => { const rows = ['chips', 'prizes'].flatMap((x) => zlib.gunzipSync(fs.readFileSync(at('trials/sweep-' + x + '.jsonl.gz'))).toString().trim().split('\n').map((l) => JSON.parse(l))).filter((r) => r.street === 1 && r.call > 0), raises = rows.filter((r) => r.choices.some((c) => c[0] === 'raise')).length; return num(raises) + ' of ' + num(rows.length) })

// ---- how the solver plays ----

const maths = attempt('validation.json', () => json(at('validation.json'))), matches = attempt('matches.json', () => json(at('matches.json')))
for (const [name, x] of [['validation.json', maths], ['matches.json', matches]]) if (x.files) { if (x.files.source !== source) wrong(name + ' was made with another source of the solver'); if (x.files['live541.dat'] !== shipped) wrong(name + ' was made with another strategy file') }
const solverOf = (x) => JSON.stringify([x.version, x.build, x.data.map((d) => [d.version, d.sha256])])      // the measurement runs with the Linux build of the same app: another build id, because its program files are others
const style = attempt('style.json', () => { const s = json(at('style.json')); part('style'); if (solverOf(s.solver) !== solverOf(identity.solver)) wrong('style.json was made with solver ' + s.solver.build); return s }), SEATS = [[8, 25], [6, 50], [8, 100], [2, 25]]
const played = (seats, bb, solver) => (style.settings || []).find((s) => s.seats === seats && s.stackBB === bb && s.solver === solver), percent = (x, d = 0) => Number.isFinite(x) ? num(x, d) + ' %' : '–'
const plays = table({ head: ['', '5.39', '5.40', '5.41', '5.41: takes part before the flop', '5.41: raises before the flop'], rows: ['Hands in which somebody goes all-in', ...SEATS.map(([s, bb]) => { const x = ['5.39', '5.40', '5.41'].map((v) => played(s, bb, v)), y = x[2]; return [s + ' players, ' + bb + ' BB', ...x.map((z) => percent(z && z.handsWithAllInPercent)), percent(y && y.eachPlayerPercent.putsChipsInBeforeFlop), percent(y && y.eachPlayerPercent.raisesBeforeFlop)] })] })
const windows = long.filter(([, r]) => r.window?.browser && r.window.looks), shownIn = windows.length ? 'The window of the app was open during the test, as it is for you: ' + windows.map(([name, r]) => 'on ' + name + ' in ' + r.window.browser + ', looked at ' + num(r.window.looks) + ' times, ' + (r.window.wrong ? num(r.window.wrong) + ' times it was wrong' : 'and always right')).join('; ') + '.' : ''

const compared = attempt('comparison', () => comparison(matches, learned, maths)), checked = attempt('mathematical checks', () => validation(maths, learned))

const best = (solver, players, bb) => maths.parts && maths.parts.best && maths.parts.best.list.find((x) => x.solver === solver && x.players === players && x.bb === bb && !x.prizes), wins = (x) => x ? range(x.wins, x.plusMinus, 1) : '–'
const manual = fs.readdirSync(release).find((f) => /User-Manual\.pdf$/.test(f)), size = (re) => { const f = fs.readdirSync(release).find((x) => re.test(x)); return f ? num(fs.statSync(path.join(release, f)).size / 1e6) + ' MB' : wrong('Not in the release folder: ' + re) || '–' }
const stamp = new Date()      // the day on which the reports are made

const values = {
  common: { date: new Date(stamp).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }), build: identity.build, 'solver.build': identity.solver.build },
  report: {
    'learned.decisions': num(learned.billionDecisions || 0), 'learned.deals': num(learned.millionDeals || 0), 'learned.hours': num(learned.hours || 0, 1), 'learned.megabytes': num(learned.megabytes || 0),
    'best.541': wins(best('5.41', 2, 25)), 'best.540': wins(best('5.40', 2, 25)), 'best.words': checked['best.words'] || '', 'table.short': compared['table.short'] || '', 'table.versions': compared['table.versions'] || '', 'compare.words': compared['compare.words'] || '', 'layers.words': compared['layers.words'] || '', 'reference.all': compared['reference.all'] || '', 'prizes.stacks': compared['prizes.stacks'] || '', 'layers.first': compared['layers.first'] || '', 'weak.words': compared['weak.words'] || '', 'textbook.judged': checked['textbook.judged'] || '', 'older.words': compared['older.words'] || '', 'layers.stays': compared['layers.stays'] || '', 'raisers.words': compared['raisers.words'] || '', 'adjusting.words': compared['adjusting.words'] || '', 'small.bb': checked['small.bb'] || '', 'giving.bb': checked['giving.bb'] || '', 'giving.before': checked['giving.before'] || '', 'second.most': checked['second.most'] || '', 'second.before': checked['second.before'] || '', 'moves.worst': checked['moves.worst'] || '', 'moves.worst.learned': checked['moves.worst.learned'] || '', 'moves.worst.brings': checked['moves.worst.brings'] || '', ...Object.fromEntries(['played.one', 'played.costs', 'allins.before.common', 'allins.before.gives', 'allins.before.most', 'allins.learned', 'allins.mean', 'allins.mean.before', 'allins.left.kinds', 'allins.left.most', 'allins.prizes.words', 'noticed.short'].map((k) => [k, checked[k] || ''])), 'textbook.plays': checked['textbook.plays'] || '', 'textbook.itself': checked['textbook.itself'] || '', 'textbook.mistakes': checked['textbook.mistakes'] ?? '', 'timid.normal': checked['timid.normal'] || '–', 'timid.quick': checked['timid.quick'] || '–', 'table.worse': compared['table.worse'] || '',
    'table.same': again.row || '<td>–</td><td></td>', 'flop.raises': typeof flops === 'string' ? flops : '–', 'long.guarded': shield.result ? guarded(shield, main).short : '',
    'table.plays': plays, 'table.tests': table({ head: ['Test', 'Passed', 'Where'], left: 3, className: 'tests', rows: tests }), 'table.long': its['table.stability.short'] || '', 'table.limits': its['table.stability.limits'] || '', 'long.words': words, 'long.beside': shield.result ? guarded(shield, main).beside : '', 'long.quiet': hour ? hour.report : '', 'long.window': shownIn, 'long.machine': its['long.machine'] || '',
    'table.open': Object.keys(open).length ? table({ head: ['Test', 'What failed, and why it stays open'], left: 2, className: 'tight', rows: Object.entries(open) }) : '<p>No test of this build failed in the end.</p>',
    'platform.words': p.platform ? 'With a stand-in for the platform ' + num(p.platform.passed) + ' of ' + num(p.platform.total) + ' tests passed.' : '',
    'size.setup': size(/-Setup\.exe$/), 'size.portable': size(/-portable\.zip$/), 'manual.pages': manual ? Number((/^Pages:\s+(\d+)/m.exec(execFileSync('pdfinfo', [path.join(release, manual)], { encoding: 'utf8' })) || [0, 0])[1]) : wrong('No manual in the release folder') || 0,
  },
  validation: { ...checked, 'layers.raisers': compared['layers.raisers'] || '', 'windows.same': again.words || '' }, comparison: again.words && compared['matches.where'] ? { ...compared, 'matches.where': compared['matches.where'] + ' The matches were played by a test program made from the same source as solver 5.41. To ' + num(again.questions) + ' questions the solver for Windows gave the same answers as the one for Linux; section 1 of the validation report tells how that was checked.' } : compared, stability: { ...its, 'stability.words': words, 'table.stability.first': first(replaced, main), 'table.stability.guarded': shield.result ? guarded(shield, main).html : '', 'stability.quiet': calm.result ? hour.stability : '' },
}
fs.writeFileSync(out, JSON.stringify(values, null, 1) + '\n')
console.log(out + ': ' + Object.entries(values).map(([k, v]) => k + ' ' + Object.keys(v).length).join(', ') + (troubles.length ? '\nDRAFT. Missing or not right:\n  ' + troubles.join('\n  ') : ''))
