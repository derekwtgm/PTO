'use strict'
// What came out of the long run: worked out from its journal (stability-files.js) and from the check of the recorded hands (audit.js), nothing else.
// So the same result comes out again at any time, also after the run was cut off and went on.
const { joined, CLASSES } = require('./audit.js'), { STEPS, LIMITS, allows } = require('./stability-plan.js')

const ORDINARY = new Set(['resumed', 'released', 'checked', 'stopped', 'emergency', 'chips'])      // notes of the app that follow a button, tell that all is well, or belong to the game (chips: a cash table begins again)
const AFTER_MS = 1500                    // a step is over when all tables play again. What it did can still be noted a moment later
const one = (x) => Math.round(x * 10) / 10, mean = (list) => list.length ? list.reduce((a, b) => a + b, 0) / list.length : null, most = (list) => list.length ? Math.max(...list) : null
const plural = (n, word) => n.toLocaleString('en-US') + ' ' + word + (n === 1 ? '' : 's')

const TORN_MS = 60000
/** Two beginnings of the test on the same computer, in the same folder, without a restart of the computer between them. */
const sameLife = (a, b) => Boolean(a?.place) && a.place === b.place && Math.abs(a.at - a.upS * 1000 - b.at + b.upS * 1000) < 30000
/** Puts the lines of the journal in order: how far each session of the plan has come, what was done to the app and when, and what went wrong. */
function progressOf(plan, lines) {
  const p = { startedAt: null, endedAt: null, gaveUp: null, sessions: plan.sessions.map(() => ({ played: 0, done: new Map(), game: null, finished: false })), windows: [], lives: [], problems: [], crashes: [], freezes: [], cuts: [], names: new Map(), killed: new Set(), torn: [], unsure: new Set(), longest: {}, ranOn: null }
  let open = null, last = null, life = null, before = null; const games = []
  const end = (t) => { if (open) { open.to = t; open = null } }
  for (const x of lines) {
    const s = p.sessions[x.n]
    if (x.t === 'start') {
      p.startedAt ??= x.at; if (!p.endedAt) p.ranOn = x.ranOn; end(x.at)
      if (last && !p.endedAt) { p.cuts.push({ from: last.at, to: x.at, ms: x.at - last.at, why: last.t === 'stopped' ? 'the test was stopped on request' : p.gaveUp ? 'the test had given up' : 'the test was cut off' }); if (games.length) p.killed.add(games.at(-1).name)
        // Only on the same computer, in the same folder and without a restart everything is still there that the program has written. After a restart, or in a copy that was made while it played, the last lines may be missing.
        if (last.t !== 'stopped' && !p.gaveUp && !sameLife(before, x)) { p.torn.push(x.at); for (const g of games.toReversed()) { p.killed.add(g.name); p.unsure.add(g.name); if (g.at < last.at - TORN_MS) break } }
      }
      life = null; p.gaveUp = null; before = x
    }
    if (x.t === 'life') p.lives.push(life = { life: p.lives.length + 1, at: x.at, how: x.how, samples: [] })
    if (x.t === 'game') { p.names.set(x.name, x.n); games.push(x); if (x.how !== 'seat' && x.saves) s.game ||= x.name }
    if (x.t === 'sample') { if (s) s.played = Math.max(s.played, x.played); life?.samples.push(x); for (const [k, v] of Object.entries(x.longest || {})) p.longest[k] = Math.max(p.longest[k] || 0, v) }
    if (x.t === 'step') p.windows.push(open = { n: x.n, i: x.i, kind: x.kind, from: x.at, to: null, ok: null })
    if (x.t === 'stepped') { Object.assign(open || {}, { ok: x.ok, notTested: x.notTested, error: x.error, backMs: x.backMs, told: x.told }); end(x.at + AFTER_MS); s.done.set(x.i, x) }
    if (x.t === 'killed') p.killed.add(x.name)
    if (x.t === 'problem') p.problems.push(x)
    if (x.t === 'crash') p.crashes.push(x)
    if (x.t === 'freeze') p.freezes.push(x)
    if (x.t === 'gap') p.cuts.push({ from: x.at - x.ms, to: x.at, ms: x.ms, why: 'the computer or the test stood still' })
    if (x.t === 'done') { s.played = Math.max(s.played, x.played); s.finished = true }
    if (x.t === 'gave-up') p.gaveUp = x.text
    if (x.t === 'end') p.endedAt = x.at
    last = x
  }
  p.playedMs = p.sessions.reduce((n, s, i) => n + Math.min(s.played, plan.sessions[i].ms), 0)
  return p
}

/** Which notes of the app belong to something that was done on purpose at that moment, and which do not. checked: results of audit.js with their notes. */
function notesOf(checked, windows) {
  const planned = {}, outside = {}, examples = []
  for (const r of checked) for (const e of r.notes || []) {
    if (ORDINARY.has(e.code)) continue
    const w = windows.find((x) => e.time >= x.from && e.time <= (x.to ?? Infinity) && allows(x.kind, e.code))
    if (w) planned[e.code] = (planned[e.code] || 0) + 1; else { outside[e.code] = (outside[e.code] || 0) + 1; if (examples.length < 40) examples.push({ session: r.name, ...e }) }
  }
  return { planned, outside, examples }
}
const of = (notes, group) => Object.entries(notes).filter(([code]) => code.startsWith(group + ':')).reduce((n, [, x]) => n + x, 0)

/** The memory of the service in the longest time without a restart: the first third against the last one. */
function memoryOf(lives) {
  const long = (l) => l.samples.length ? l.samples.at(-1).at - l.samples[0].at : 0, life = [...lives].sort((a, b) => long(b) - long(a))[0]; if (!life || life.samples.length < 3) return null
  const own = life.samples.every((x) => x.service), size = (x) => own ? x.service.memoryMB : x.appMB, list = life.samples.map(size), third = Math.max(1, Math.floor(list.length / 3)), first = mean(list.slice(0, third)), last = mean(list.slice(-third)), minutes = long(life) / 60000
  const handles = own ? life.samples.map((x) => x.service.handles).filter(Number.isFinite) : [], grown = (l) => l.length ? { first: one(mean(l.slice(0, third))), last: one(mean(l.slice(-third))) } : null
  return { minutes: one(minutes), measuredBy: own ? 'the test' : 'the app itself', firstThirdMB: one(first), lastThirdMB: one(last), growthMB: one(last - first), allowedMB: one(first * LIMITS.memoryShare + LIMITS.memoryMB), startMB: list[0], endMB: list.at(-1), mostMB: most(list), openFiles: grown(handles), threads: own ? grown(life.samples.map((x) => x.service.threads)) : null }
}

/** plan and lines: of the run. checked: the results of audit.js, each with its name and n, the number of its session in the plan. */
/** unchecked: the names of recorded games that were not checked. */
function resultOf({ plan, lines, checked, program, unchecked = [] }) {
  const p = progressOf(plan, lines), absent = [...p.names.keys()].filter((name) => !unchecked.includes(name) && !checked.some((c) => c.name === name)), lostGames = absent.filter((name) => p.unsure.has(name)).length, gone = absent.length - lostGames, all = joined(checked), { counts, classes, times, seen } = all, notes = notesOf(checked, p.windows), samples = p.lives.flatMap((l) => l.samples), memory = memoryOf(p.lives)
  const played = one(p.playedMs / 60000), complete = Boolean(p.endedAt) && !p.gaveUp, silent = p.freezes.filter((x) => x.kinds.includes('silent')).length, stood = p.freezes.filter((x) => x.kinds.some((k) => k !== 'silent')).length      // when no table hears from the solver both are true
  const late = of(notes.outside, 'late'), lateAll = of(notes.outside, 'late') + of(notes.planned, 'late'), share = (n) => counts.decisions ? counts.decisions / (counts.decisions + n) : null, percent = (x) => x === null ? 'nothing was played' : Math.floor(x * 1e5) / 1e3 + ' %'
  const strange = Object.entries(notes.outside).filter(([code]) => !code.startsWith('late:') && code !== 'unread:late')
  const steps = Object.keys(STEPS).map((kind) => { const list = p.windows.filter((w) => w.kind === kind && w.ok !== null), good = list.filter((w) => w.ok), back = good.map((w) => w.backMs).filter(Number.isFinite); return { kind, text: STEPS[kind].text, planned: plan.sessions.reduce((n, s) => n + s.steps.filter((x) => x.kind === kind).length, 0), done: list.length, ok: good.length, notTested: list.filter((w) => w.notTested).length, why: list.find((w) => w.notTested)?.notTested || null, failed: list.filter((w) => !w.ok && !w.notTested).map((w) => w.error), backMs: back.length ? { average: Math.round(mean(back)), most: Math.round(most(back)) } : null, told: good.map((w) => w.told).filter((x) => x && Object.keys(x).length) } })
  const bad = steps.reduce((n, s) => n + s.failed.length, 0), did = steps.reduce((n, s) => n + s.ok, 0), untried = steps.filter((s) => s.planned && !s.ok && !s.failed.length)

  // Every limit: what was found, and whether that is good enough. What could not be tried says so; it never counts as passed.
  const limits = [], nothing = !counts.decisions, limit = (id, text, verdict, value) => limits.push({ id, limit: text, value, verdict: verdict === null ? 'not tested' : verdict ? 'passed' : 'failed' })
  const none = (id, text, n, value) => limit(id, text, n ? false : nothing ? null : true, value || (n ? plural(n, 'case') : 'none'))
  none('crash', 'The program never ends by itself', p.crashes.length); none('freeze', 'Play never stands still', stood)
  none('silent', 'The app always notices when the solver does not answer', silent)
  none('twice', 'No action is carried out twice', classes.twice); none('table', 'No action at a wrong table or for a wrong seat', classes.table)
  none('illegal', 'No action against the rules of the game', classes.illegal); none('stale', 'No action for an older hand, and none after the time limit', classes.stale)
  const rest = CLASSES.filter((c) => !['twice', 'table', 'illegal', 'stale'].includes(c)); none('records', 'All other checks of the recorded hands: chips, cards, blinds, winners, one decision for each action', rest.reduce((n, c) => n + classes[c], 0))
  limit('time', 'At least 99.9 % of all decisions within 1.5 seconds', nothing ? null : share(late) >= LIMITS.inTime, percent(share(late)) + (lateAll ? '; ' + plural(late, 'late answer') + ', and ' + (lateAll - late) + ' more while something was done to the app on purpose' : ''))
  limit('memory', 'Memory of the service: the last third at most a quarter plus 64 MB above the first third', !memory || memory.minutes < LIMITS.memoryMinutes ? null : memory.growthMB <= memory.allowedMB, memory ? memory.firstThirdMB + ' MB, later ' + memory.lastThirdMB + ' MB, in ' + memory.minutes + ' minutes without a restart' + (memory.minutes < LIMITS.memoryMinutes ? ' (at least ' + LIMITS.memoryMinutes + ' are needed)' : '') : 'no samples')
  limit('unasked', 'The app never pauses, holds a table or refuses an answer without a reason', strange.length || p.problems.length ? false : nothing ? null : true, strange.length || p.problems.length ? [...strange.map(([code, n]) => n + ' x ' + code), ...(p.problems.length ? [plural(p.problems.length, 'other problem')] : [])].join(', ') : 'never')
  limit('recovery', 'After everything that was done on purpose the tables play again', bad ? false : did ? true : null, did + ' of ' + (did + bad) + ' times' + (untried.length ? '; not tried: ' + untried.map((s) => s.text).join(', ') : ''))
  limit('length', plan.minutes + ' minutes with ' + plural(plan.tables, 'table') + ' at the same time', p.playedMs >= plan.minutes * 60000 - 1000 * plan.sessions.length, played + ' minutes')
  limit('checked', 'All recorded hands were checked', unchecked.length || gone ? false : nothing ? null : true, [plural(all.sessions, 'session'), ...(unchecked.length ? [unchecked.length + ' not checked'] : []), ...(gone ? [gone + ' without any record'] : [])].join(', '))
  const failed = limits.filter((x) => x.verdict === 'failed'), open = limits.filter((x) => x.verdict === 'not tested')

  const cpu = samples.map((x) => x.cpu).filter(Number.isFinite), cards = samples.map((x) => x.gpu).filter(Boolean), used = samples.map((x) => x.usedMB).filter(Number.isFinite), solvers = samples.map((x) => x.solvers).filter(Boolean)
  const life = p.lives.filter((l) => l.samples.length > 1 && l.samples.at(-1).service && l.samples[0].service && l.samples.at(-1).at > l.samples[0].at), rate = (k) => { const s = life.reduce((n, l) => n + l.samples.at(-1).service[k] - l.samples[0].service[k], 0), t = life.reduce((n, l) => n + l.samples.at(-1).at - l.samples[0].at, 0) / 1000; return t && Number.isFinite(s) ? one(s / t * 100) : null }
  return {
    test: 'long run of the complete program', complete, verdict: failed.length ? 'failed' : !complete ? 'not finished' : open.length ? 'passed, but not everything was tested' : 'passed', gaveUp: p.gaveUp, limits,
    ranOn: p.ranOn, program, startedAt: p.startedAt && new Date(p.startedAt).toISOString(), endedAt: p.endedAt && new Date(p.endedAt).toISOString(), solver: plan.solver, settings: plan.settings, leftOut: plan.leftOut,
    playedMinutes: played, plannedMinutes: plan.minutes, tables: plan.tables, sessions: { planned: plan.sessions.length, finished: p.sessions.filter((s) => s.finished).length, started: all.sessions },
    hands: counts.hands || 0, decisions: counts.decisions || 0, tournaments: counts.tournaments || 0, decisionTimes: { ...times, limitMs: 1500 }, late: { unasked: late, onPurpose: lateAll - late }, refused: { unasked: of(notes.outside, 'refused'), onPurpose: of(notes.planned, 'refused') }, triedAgain: counts.retries || 0, onHold: counts.held || 0,
    shareInTime: { withoutFaults: percent(share(late)), withAll: percent(share(lateAll)) }, faults: { crashes: p.crashes.length, standstills: stood, silent, byClass: classes, byKind: all.found, examples: all.faults }, notes,
    processor: { averagePercent: cpu.length ? one(mean(cpu)) : null, mostPercent: most(cpu), serviceShareOfOneCore: rate('cpuS'), solverShareOfOneCore: rate('childrenS') }, memory: { service: memory, launcherMostMB: most(samples.map((x) => x.launcher?.memoryMB).filter(Number.isFinite)), solversMostMB: most(solvers.map((x) => x.memoryMB)), computerUsedMB: used.length ? { first: used[0], last: used.at(-1), most: most(used) } : null },
    graphicsCard: cards.length ? { name: cards[0].name, averagePercent: one(mean(cards.map((x) => x.percent).filter(Number.isFinite)) ?? 0), mostPercent: most(cards.map((x) => x.percent).filter(Number.isFinite)), mostMemoryMB: most(cards.map((x) => x.memoryUsedMB)), mostC: most(cards.map((x) => x.temperatureC).filter(Number.isFinite)) } : 'none was seen on this computer', longestWithoutDecisionMs: p.longest,
    steps, restarts: p.lives.length ? p.lives.length - 1 : 0, interruptions: p.cuts, lostHands: counts.lost || 0, lostGames, problems: p.problems.map(({ at, n, text, kind }) => ({ at: new Date(at).toISOString(), session: n, kind, text })), stoodStill: p.freezes.map(({ at, n, text, kinds }) => ({ at: new Date(at).toISOString(), session: n, kinds, text })), crashes: p.crashes.map(({ at, n, text, log }) => ({ at: new Date(at).toISOString(), session: n, text, log })),
    played: seen, games: plan.sessions.map((s, i) => { const mine = checked.filter((r) => r.n === i), sum = joined(mine); return { name: s.name, minutes: one(Math.min(p.sessions[i].played, s.ms) / 60000), of: one(s.ms / 60000), hands: sum.counts.hands || 0, decisions: sum.counts.decisions || 0, tournaments: sum.counts.tournaments || 0, median: sum.times.median ?? null, p95: sum.times.p95 ?? null, p99: sum.times.p99 ?? null, max: sum.times.max ?? null, late: sum.counts.late || 0, config: s.config } }),
  }
}

/** The result as a page of text. */
function told(r) {
  const n = (x) => x === null || x === undefined ? '-' : typeof x === 'number' ? x.toLocaleString('en-US') : x, t = r.decisionTimes
  return ['Long run: ' + r.verdict.toUpperCase() + (r.gaveUp ? ' (' + r.gaveUp + ')' : ''), r.ranOn ? r.ranOn.how + '; ' + r.ranOn.processor + ', ' + r.ranOn.processors + ' processors, ' + r.ranOn.memoryGB + ' GB' : '', '',
    ...r.limits.map((x) => (x.verdict + '            ').slice(0, 11) + x.limit + ': ' + x.value), '',
    n(r.playedMinutes) + ' of ' + n(r.plannedMinutes) + ' minutes with ' + r.tables + ' tables, ' + n(r.hands) + ' hands, ' + n(r.decisions) + ' decisions, ' + n(r.tournaments) + ' finished tournaments',
    'time of a decision: median ' + n(t.median) + ' ms, average ' + n(t.average) + ', 95 % within ' + n(t.p95) + ', 99 % within ' + n(t.p99) + ', longest ' + n(t.max) + '; later than 1,500 ms: ' + n(t.over) + ' played, ' + n(r.late.unasked) + ' answers not used',
    'processor of the computer: ' + n(r.processor.averagePercent) + ' % on average, at most ' + n(r.processor.mostPercent) + ' %; graphics card: ' + (typeof r.graphicsCard === 'string' ? r.graphicsCard : r.graphicsCard.averagePercent + ' % on average'),
    'done on purpose: ' + r.steps.filter((s) => s.done).map((s) => s.text + ' (' + s.ok + ' of ' + s.done + (s.backMs ? ', all tables played again after ' + n(s.backMs.most) + ' ms at most' : '') + ')').join('; '),
    r.interruptions.length ? 'interruptions that do not count: ' + r.interruptions.map((x) => x.why + ', ' + Math.round(x.ms / 1000) + ' s').join('; ') + (r.lostHands || r.lostGames ? '; ' + [r.lostHands ? plural(r.lostHands, 'hand') : '', r.lostGames ? 'the whole record of ' + plural(r.lostGames, 'game') : ''].filter(Boolean).join(' and ') + ' of these moments never reached the disk' : '') : 'no interruptions', ...r.steps.flatMap((x) => x.failed.map((e) => 'DID NOT WORK ' + x.text + ': ' + e)), ...r.steps.filter((x) => x.why).map((x) => 'NOT TESTED ' + x.text + ': ' + x.why), ...r.problems.slice(0, 20).map((x) => 'PROBLEM ' + x.at + ' ' + x.text), ...r.crashes.map((x) => 'ENDED BY ITSELF ' + x.at + ' ' + x.text), ...r.stoodStill.slice(0, 20).map((x) => 'STOOD STILL ' + x.at + ' ' + x.text), ...r.faults.examples.slice(0, 20).map((f) => 'FAULT ' + [f.session, 'table ' + f.table, 'hand ' + f.hand, f.kind, f.text].join(' | '))].join('\n')
}

module.exports = { progressOf, notesOf, memoryOf, resultOf, told }
