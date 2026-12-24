// Turns the result of run.js into readable tables, and copies a run into the evidence folder.
'use strict'
const fs = require('node:fs'), path = require('node:path'), os = require('node:os')

const PLATFORM = { linux: 'Linux build', windows: 'Windows build, Wine', 'windows-node': 'Windows build and Windows Node.js, Wine' }

const tally = (r) => r.passed === undefined ? 'exit ' + r.exit : (r.passed ?? '?') + ' passed, ' + (r.failed ?? '?') + ' failed, ' + (r.skipped ?? '?') + ' skipped, exit ' + r.exit

/** Everything that did not end well the first time, or not in the same way with both sets of modules: what came first and what then. */
function repeats(report) {
  const out = [], earlier = (r) => r.first ? [...earlier(r.first), tally(r.first)] : [], failed = (r) => r?.first ? [...failed(r.first), ...(r.first.failures || [])] : [], add = (part, where, r, why) => { if (r?.first) out.push({ part, where, first: earlier(r).join('; then '), why, then: tally(r) }) }
  for (const r of report.modules?.tests.rows || []) {
    const well = (x) => x.exit === 0 && !x.failed && !x.cancelled && (!x.first || well(x.first)), bad = ['old', 'new'].filter((k) => r[k]?.first && !well(r[k].first))
    for (const [k, where] of [['old', '6.6 modules'], ['new', 'modules of the app'], ['wine', 'modules of the app, Wine']]) {
      if (k === 'wine' || bad.includes(k)) add(r.file, where, r[k], failed(r[k]).join('; ') || 'no result')
      else if (!bad.length) add(r.file, where, r[k], 'single tests ended differently with the two sets of modules')
    }
  }
  for (const [part, by] of [['check-icm.py', report.solver?.icm], ['check-pots.cpp', report.solver?.pots], ['benchmark.cjs', report.solver?.benchmark]]) for (const [p, r] of Object.entries(by || {})) add(part, PLATFORM[p], r, 'see its first output')
  const refused = report.decisions?.refused || []
  for (const r of report.decisions?.repeated || []) out.push({ part: 'decision ' + r.id, where: PLATFORM[r.build], first: 'exit ' + (r.signal || r.exit) + ' after ' + r.seconds + ' s', why: r.answer ? r.why : 'no answer', then: refused.some((x) => x.build === r.build && x.id === r.id) ? 'again no usable answer' : 'a correct answer' })
  for (const r of report.preview?.rows || []) for (const [p, where] of [['linux', 'Linux Node.js'], ['wine', 'its own Windows Node.js, Wine'], ['standIn', 'Chromium in the place of Edge']]) add('6.10 ' + r.file, where, r[p], 'see its first output')
  return out
}

function tables(report) {
  const out = ['# Tables of the regression run', '', 'Written by `tests/regression/run.js`. The same numbers are in `results.json`.', '']
  const cell = (x) => String(x).replace(/\|/g, '\\|')
  const table = (head, rows) => out.push(...[head, head.map(() => '---'), ...rows].map((r) => '| ' + r.map(cell).join(' | ') + ' |'), '')
  const comparison = (c) => table(['Compared', 'Values', 'Of these, numbers', 'Exactly equal', 'Largest difference'],
    Object.entries(c).map(([k, x]) => [k, x.values, x.numbers, x.identical ? x.equal : x.equal + ' **(' + (x.values - x.equal) + ' differ)**', x.largest]))
  const say = (c) => Object.entries(c).map(([k, v]) => k + ' ' + v).join(', ')

  const m = report.modules
  if (m) {
    const { rows, totals } = m.tests, runs = [['old', '6.6'], ['new', 'App'], ['wine', 'App, Wine']]
    out.push('## The modules of the engine', '')
    table(['Module', 'Bytes', 'SHA-256', 'Same bytes in the 6.6 release and in the app'], m.identity.map((x) => ['`' + x.file + '`', x.bytes, '`' + x.sha256 + '`', x.identical ? 'yes' : '**no**']))
    out.push('## Old tests, unchanged', '', 'Command for each file, started in a copy of the 6.6 folder: `' + m.tests.command + '`', '',
      '- 6.6: with the modules of the 6.6 release, on Linux', '- App: with the modules of `app/engine`, on Linux', '- App, Wine: with the modules of `app/engine` and the shipped Windows Node.js, under Wine', '',
      'On Linux the tests had ' + (m.tests.withoutNetwork ? 'no network, only the loopback address of the computer.' : 'the network of the computer.'), '',
      'Each cell: passed / failed / skipped, exit code, seconds.', '')
    const one = (r) => !r ? '-' : (r.exit === 0 && !r.failed ? '' : '**FAILED** ') + [r.passed, r.failed, r.skipped].map((n) => n ?? '?').join(' / ') + ', exit ' + r.exit + ', ' + r.seconds + ' s'
    const all = (t) => t === 'not run' ? t : '**' + t.passed + ' / ' + t.failed + ' / ' + t.skipped + '**, ' + t.filesPassed + ' of ' + t.files + ' files, ' + t.seconds + ' s'
    table(['Test file', 'Modules it uses', ...runs.map((r) => r[1])], [...rows.map((r) => ['`' + r.file + '`', r.uses.join(', ') || (r.reads ? 'none, it only looks at the files of ' + r.reads.join(', ') : 'none'), ...runs.map(([k]) => one(r[k]))]), ['**Total**', '', ...runs.map(([k]) => all(totals[k]))]])
    out.push(rows.filter((r) => r.uses.length).length + ' of these ' + rows.length + ' files run at least one of these modules.', '',
      'Test files in which every single test ended the same way with the 6.6 modules and with the modules of the app: ' + rows.filter((r) => r.sameOutcome).length + ' of ' + rows.length + '.', '', '### Failed tests', '')
    const failed = rows.flatMap((r) => runs.flatMap(([k, label]) => (r[k]?.failures || []).map((f) => ['`' + r.file + '`', f, label])))
    if (failed.length) table(['Test file', 'Test', 'Run'], failed); else out.push('None.', '')
    out.push('### Skipped tests (a skipped test did not run: it is not a pass)', '')
    const skipped = new Map()
    for (const r of rows) for (const [k, label] of runs) for (const s of r[k]?.skips || []) {
      const key = r.file + '\n' + s.test
      if (!skipped.has(key)) skipped.set(key, ['`' + r.file + '`', s.test, s.reason || '(none given)', []])
      skipped.get(key)[3].push(label)
    }
    if (skipped.size) table(['Test file', 'Test', 'Reason given by the test', 'Run'], [...skipped.values()].map((s) => [...s.slice(0, 3), s[3].join('; ')])); else out.push('None.', '')
    const c = m.campaign
    out.push('## Tournament campaign of the release', '', 'Command: `node tools/tournament-campaign-0370m5.cjs --per-format ' + c.tournaments / 2 + '`. A script plays complete tournaments with six and with eight seats, and the independent rule check looks at every hand: ' + c.tournaments + ' tournaments, ' + c.hands + ' hands, ' + c.problems + ' problems.', '')
    table(['Run', 'Exit code', 'Seconds'], runs.filter(([k]) => c.runs[k]).map(([k, label]) => [label, c.runs[k].exit, c.runs[k].seconds]))
    comparison(c.compared)
  }

  const s = report.solver
  if (s) {
    out.push("## The solver's own validation", '', 'The old side of `benchmark.cjs` was answered by ' + s.old + '.', '')
    const rows = (check, part, text) => Object.entries(part).map(([p, r]) => ['`' + check + '`', PLATFORM[p], r.exit ?? 'not run', r.notRun || (r.exit === 0 ? text(r) : '**FAILED**')])
    table(['Check', 'Build', 'Exit code', 'Result'], [
      ...rows('check-icm.py', s.icm, (r) => r.result.tests + ' cases, largest error ' + r.result.maxAbsErrorPrizeUnits + ' prize units'),
      ...rows('check-pots.cpp', s.pots, (r) => r.result.settlements + ' settlements, ' + r.result.mismatches + ' wrong'),
      ...rows('benchmark.cjs', s.benchmark, (r) => 'every check in the script passed; ' + r.metrics.cases + ' two-player river positions, mean error 5.39 ' + r.metrics.mae539 + ' chips, 5.38 ' + r.metrics.mae538 + ' chips')])
    out.push('### Value by value', '', 'Everything the checks printed, except measured times.', '')
    comparison(s.compared)
  }

  const d = report.decisions
  if (d) {
    out.push('## The same decisions asked of both builds', '')
    table(['', ''], [['Decisions', d.questions + ' (' + say(d.byStreet) + ')'], ['Players still in the hand', Object.entries(d.byPlayers).map(([k, v]) => k + ' players: ' + v).join(', ')], ['Valued as', say(d.byValue)], ['Raising', say(d.byRaise)],
      ['Answers', say(d.byAction)], ['Deals counted', Object.entries(d.bySamples).map(([k, v]) => k + ': ' + v).join(', ')], ["Answers refused by the app's own check", d.refused.length],
      ...Object.entries(d.middleMs).map(([p, x]) => ['Middle time, ' + PLATFORM[p], x.solver + ' ms in the solver, ' + x.process + ' ms for the whole process'])])
    if (d.compared) comparison({ 'Linux and Windows build': d.compared })
  }

  const v = report.preview
  if (v) {
    out.push('## Tests of the 6.10 preview, unchanged', '', 'Its modules are ' + (v.sameModules ? 'the same bytes as in the app' : '**not** the same as in the app') + '; its Node.js is ' + (v.sameNode ? 'the pinned one' : '**not** the pinned one') + '.', '')
    const one = (r) => !r ? 'not run' : (r.exit === 0 ? 'passed' : '**FAILED**') + ', exit ' + r.exit + ', ' + r.seconds + ' s'
    table(['Test', 'Linux Node.js', 'Its own Windows Node.js, Wine', 'Linux Node.js, Chromium in the place of Edge, solver under Wine'], v.rows.map((r) => ['`' + r.file + '`', one(r.linux), one(r.wine), r.file.includes('browser') ? one(r.standIn) : '-']))
  }
  out.push('## Run again', '', 'On a busy computer a part can be disturbed, for example when Wine cannot start a program. What did not end well was run again. All results are kept: the tables above show the last one, and the output of the earlier ones is in the files with `.first` and `.second` in their names.', '')
  if (report.repeated.length) table(['Part', 'Run', 'Earlier results', 'What was wrong', 'Last result'], report.repeated.map((r) => [r.part, r.where, r.first, r.why, r.then])); else out.push('Nothing: everything ended well the first time.', '')
  if (m?.tests.rows.some((r) => r.apart && r.old.first)) out.push('One of these tests, ' + m.tests.rows.filter((r) => r.apart).map((r) => '`' + r.file + '`').join(', ') + ', looks at its end for programs of its own kind on the whole computer. At first both copies ran at the same time, and one saw the program of the other. The last time they ran one after the other.', '')
  return out.join('\n')
}

/** Copies results and logs into the evidence folder. Folder names of this computer are replaced; nothing else is changed. */
function publish(o, report, app) {
  const names = [[o.out, '<out>'], [o.base66, '<base66>'], [o.solver539, '<solver539>'], [o.solver538, '<solver538>'], [o.preview610, '<preview610>'], [o.inputs, '<inputs>'], [path.dirname(app), '<workbench>'], [path.dirname(path.dirname(process.execPath)), '<node>'], [os.homedir(), '<home>']]
    .filter(([p]) => p && p !== '/')
    // As written on Linux, by Windows programs under Wine, and by those inside a JSON text.
    .flatMap(([p, name]) => [p, 'Z:' + p.replace(/\//g, '\\'), 'Z:' + p.replace(/\//g, '\\\\'), 'Z:' + p].map((x) => [x, name])).sort((a, b) => b[0].length - a[0].length)
  const clean = (text) => names.reduce((t, [p, name]) => t.replaceAll(p, name), text)
  const write = (f, text) => { fs.mkdirSync(path.dirname(path.join(o.evidence, f)), { recursive: true }); fs.writeFileSync(path.join(o.evidence, f), clean(text)) }
  for (const f of ['logs', 'results.json', 'TABLES.md']) fs.rmSync(path.join(o.evidence, f), { recursive: true, force: true })
  for (const f of fs.readdirSync(path.join(o.out, 'logs'), { recursive: true })) {
    const from = path.join(o.out, 'logs', f), stat = fs.statSync(from)
    if (stat.isFile() && stat.size) write(path.join('logs', f), fs.readFileSync(from, 'utf8'))
  }
  write('results.json', JSON.stringify(report, null, 1) + '\n')
  write('TABLES.md', tables(report))
}

module.exports = { tables, publish, repeats }
