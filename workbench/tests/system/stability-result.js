'use strict'
// What came out of the long run: worked out from its journal (stability-files.js) and from the check of the recorded hands (audit.js), nothing else.
// So the same result comes out again at any time, also after the run was cut off and went on.
const { joined, CLASSES } = require('./audit.js'), { STEPS, LIMITS, allows } = require('./stability-plan.js')

const ORDINARY = new Set(['resumed', 'released', 'checked', 'stopped', 'emergency', 'chips', 'room'])      // notes of the app that follow a button, tell that all is well, or belong to the game (chips: a cash table begins again; room: the oldest files of the history have gone, because it is kept below a limit)
const AFTER_MS = 1500                    // a step is over when all tables play again. What it did can still be noted a moment later
const LIMIT_MS = 1500                    // for a decision
const one = (x) => Math.round(x * 10) / 10, mean = (list) => list.length ? list.reduce((a, b) => a + b, 0) / list.length : null, most = (list) => list.length ? Math.max(...list) : null
const plural = (n, word) => n.toLocaleString('en-US') + ' ' + word + (n === 1 ? '' : 's')

const TORN_MS = 60000
/** Two beginnings of the test on the same computer, in the same folder, without a restart of the computer between them. */
const sameLife = (a, b) => Boolean(a?.place) && a.place === b.place && Math.abs(a.at - a.upS * 1000 - b.at + b.upS * 1000) < 30000
/** Puts the lines of the journal in order: how far each session of the plan has come, what was done to the app and when, and what went wrong. */
function progressOf(plan, lines) {
  const p = { startedAt: null, endedAt: null, gaveUp: null, sessions: plan.sessions.map(() => ({ played: 0, done: new Map(), game: null, finished: false })), windows: [], lives: [], problems: [], crashes: [], freezes: [], cuts: [], window: null, names: new Map(), killed: new Set(), torn: [], unsure: new Set(), longest: {}, ranOn: null }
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
    if (x.t === 'life') p.lives.push(life = { life: p.lives.length + 1, at: x.at, how: x.how, pid: x.pid, samples: [] })
    if (x.t === 'game') { p.names.set(x.name, x.n); games.push(x); if (x.how !== 'seat' && x.saves) s.game ||= x.name }
    if (x.t === 'sample') { if (s) s.played = Math.max(s.played, x.played); life?.samples.push(sampleOf(life, x)); for (const [k, v] of Object.entries(x.longest || {})) p.longest[k] = Math.max(p.longest[k] || 0, v) }
    if (x.t === 'step') p.windows.push(open = { n: x.n, i: x.i, kind: x.kind, from: x.at, to: null, ok: null })
    if (x.t === 'stepped') { Object.assign(open || {}, { ok: x.ok, notTested: x.notTested, error: x.error, backMs: x.backMs, told: x.told }); end(x.at + AFTER_MS); s.done.set(x.i, x) }
    if (x.t === 'killed') p.killed.add(x.name)
    if (x.t === 'window') p.window = x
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

/** Which notes of the app belong to something that was done on purpose at that moment, and which do not. checked: results of audit.js with their notes. cuts: when the computer itself stood still; then the app may say so. */
function notesOf(checked, windows, cuts = []) {
  const planned = {}, outside = {}, examples = []; let room = 0
  for (const r of checked) for (const e of r.notes || []) {
    if (e.code === 'room') room++
    if (ORDINARY.has(e.code) || (e.code === 'asleep' && cuts.some((x) => e.time >= x.from && e.time <= x.to + AFTER_MS))) continue
    const w = windows.find((x) => e.time >= x.from && e.time <= (x.to ?? Infinity) && allows(x.kind, e.code))
    if (w) planned[e.code] = (planned[e.code] || 0) + 1; else { outside[e.code] = (outside[e.code] || 0) + 1; if (examples.length < 40) examples.push({ session: r.name, ...e }) }
  }
  return { planned, outside, examples, room }
}
/**
 * How many decisions took longer than the limit, or never came after an answer that was too late, and how many of them because of what was done to the app on purpose: then the solver was disturbed at
 * that time, and outside of it the table did not wait longer than the limit either. all: joined results of audit.js.
 */
function waitsOf(checked, windows, all) {
  const disturbed = windows.filter((w) => ['late:late', 'late:expired', 'refused:crash'].some((code) => allows(w.kind, code)))
  const onPurpose = (x) => { const meanwhile = disturbed.reduce((ms, w) => ms + Math.max(0, Math.min(x.to, w.to ?? Infinity) - Math.max(x.from, w.from)), 0); return meanwhile > 0 && x.to - x.from - meanwhile <= LIMIT_MS }
  const count = (list, n) => { const mine = checked.reduce((k, r) => k + (r.waits ? r.waits[list].filter(onPurpose).length : 0), 0); return { unasked: n - mine, onPurpose: mine } }
  return { over: count('slow', all.times.over), never: count('never', all.counts.never || 0), longest: all.waits.slice(0, 20).map((x) => ({ ...x, onPurpose: onPurpose(x) })) }
}
const of = (notes, group) => Object.entries(notes).filter(([code]) => code.startsWith(group + ':')).reduce((n, [, x]) => n + x, 0)

/** A sample that belongs to this service. In Wine a process that is just being started can carry the name of the service for a moment; what was measured of it says nothing about the service, so it counts as not measured. */
function sampleOf(life, x) { return x.service && life.pid && x.service.pid && x.service.pid !== life.pid ? { ...x, service: null } : x }

/** The memory of the service in the longest time without a restart: the first third against the last one. reserved: what it needs for itself alone, also when Windows has moved a part of it out of the main memory. */
function memoryOf(lives) {
  const long = (l) => l.samples.length ? l.samples.at(-1).at - l.samples[0].at : 0, life = [...lives].sort((a, b) => long(b) - long(a))[0]; if (!life || life.samples.length < 3) return null
  const own = life.samples.every((x) => x.service), size = (x) => own ? x.service.memoryMB : x.appMB, list = life.samples.map(size), third = Math.max(1, Math.floor(list.length / 3)), first = mean(list.slice(0, third)), last = mean(list.slice(-third)), minutes = long(life) / 60000
  const handles = own ? life.samples.map((x) => x.service.handles).filter(Number.isFinite) : [], grown = (l) => l.length ? { first: one(mean(l.slice(0, third))), last: one(mean(l.slice(-third))) } : null
  const alone = life.samples.map((x) => x.service?.ownMB).filter(Number.isFinite), part = Math.max(1, Math.floor(alone.length / 3))
  return { minutes: one(minutes), measuredBy: own ? 'the test' : 'the app itself', firstThirdMB: one(first), lastThirdMB: one(last), growthMB: one(last - first), allowedMB: one(first * LIMITS.memoryShare + LIMITS.memoryMB), startMB: list[0], endMB: list.at(-1), mostMB: most(list), openFiles: grown(handles), threads: own ? grown(life.samples.map((x) => x.service.threads)) : null, reserved: alone.length > 2 ? { firstThirdMB: one(mean(alone.slice(0, part))), lastThirdMB: one(mean(alone.slice(-part))) } : null }
}

/**
 * The window of the app (stability-window.js), or null when the run was without it: did it always show what was played, and what did its page need in the longest time without being opened anew, the first
 * third against the last one? In the first ten minutes every page of the app is opened for the first time and stays from then on; they are left out.
 */
const OPENING_MS = 10 * 60000
function windowOf(p, plan) {
  if (!plan.window) return null; const seen = p.lives.flatMap((l) => l.samples).filter((x) => x.window), all = seen.map((x) => x.window), judged = all.filter((x) => x.right !== null), wrong = seen.filter((x) => x.window.right === false), faults = all.flatMap((x) => x.faults || []), pages = new Map()
  for (const x of seen) if (x.window.opened) { if (!pages.has(x.window.opened)) pages.set(x.window.opened, []); if (x.at - x.window.opened >= OPENING_MS) pages.get(x.window.opened).push(x) }
  const long = (l) => l.length ? l.at(-1).at - l[0].at : 0, page = [...pages.values()].sort((a, b) => long(b) - long(a))[0] || [], minutes = one(long(page) / 60000), third = Math.max(1, Math.floor(page.length / 3))
  const of = (key) => { const list = page.map((x) => x.window[key]).filter(Number.isFinite); if (!list.length) return null; const first = mean(list.slice(0, third)), last = mean(list.slice(-third)); return { first: one(first), last: one(last), most: most(list), allowed: one(first * (1 + LIMITS.memoryShare) + LIMITS.page[key]) } }
  const needs = Object.fromEntries(Object.keys(LIMITS.page).map((k) => [k, of(k)])), grown = Object.entries(needs).filter(([, x]) => x && x.last > x.allowed).map(([k]) => k), cpu = page.length > 1 ? page.at(-1).window.cpuS - page[0].window.cpuS : null
  return { browser: p.window?.browser || null, error: p.window ? p.window.error || null : 'it was never opened', looks: judged.length, wrong: wrong.length, faults: faults.length, examples: [...wrong.map((x) => new Date(x.at).toISOString() + ' ' + (x.window.error || (x.window.told ? 'it showed "' + x.window.says + '" instead of "' + x.window.told + '"' : 'the hands at the tables did not change'))), ...faults].slice(0, 20), minutes, ...needs, grown, shareOfOneCore: Number.isFinite(cpu) && minutes ? one(cpu / (minutes * 60) * 100) : null }
}

/** plan and lines: of the run. checked: the results of audit.js, each with its name and n, the number of its session in the plan. */
/** unchecked: the names of recorded games that were not checked. */
function resultOf({ plan, lines, checked, program, unchecked = [] }) {
  const p = progressOf(plan, lines), absent = [...p.names.keys()].filter((name) => !unchecked.includes(name) && !checked.some((c) => c.name === name)), lostGames = absent.filter((name) => p.unsure.has(name)).length, gone = absent.length - lostGames, all = joined(checked), { counts, classes, times, seen } = all, notes = notesOf(checked, p.windows, p.cuts), waits = waitsOf(checked, p.windows, all), samples = p.lives.flatMap((l) => l.samples), memory = memoryOf(p.lives), window = windowOf(p, plan)
  const played = one(p.playedMs / 60000), complete = Boolean(p.endedAt) && !p.gaveUp, silent = p.freezes.filter((x) => x.kinds.includes('silent')).length, stood = p.freezes.filter((x) => x.kinds.some((k) => k !== 'silent')).length      // when no table hears from the solver both are true
  const late = of(notes.outside, 'late'), lateAll = of(notes.outside, 'late') + of(notes.planned, 'late')
  // In time is a decision that took no longer than the limit, with all its tries. One that never came was not in time either. Results of an older version of the check do not say how many decisions
  // the late answers belong to: there each of them counts as one that was not in time.
  const before = notesOf(checked.filter((r) => !r.waits), p.windows), { over, never } = waits, share = (all) => counts.decisions ? (counts.decisions - over.unasked - (all ? over.onPurpose : 0)) / (counts.decisions + never.unasked + of(before.outside, 'late') + (all ? never.onPurpose + of(before.planned, 'late') : 0)) : null, percent = (x) => x === null ? 'nothing was played' : Math.floor(x * 1e5) / 1e3 + ' %'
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
  limit('time', 'At least 99.9 % of all decisions within 1.5 seconds', nothing ? null : share() >= LIMITS.inTime, [percent(share()), ...(over.unasked ? [plural(over.unasked, 'decision') + ' took longer'] : []), ...(never.unasked ? [plural(never.unasked, 'decision') + ' never came'] : []), ...(lateAll ? [plural(late, 'late answer') + ', and ' + (lateAll - late) + ' more while something was done to the app on purpose'] : [])].join('; '))
  limit('memory', 'Memory of the service: the last third at most a quarter plus 64 MB above the first third', !memory || memory.minutes < LIMITS.memoryMinutes ? null : memory.growthMB <= memory.allowedMB, memory ? memory.firstThirdMB + ' MB, later ' + memory.lastThirdMB + ' MB, in ' + memory.minutes + ' minutes without a restart' + (memory.minutes < LIMITS.memoryMinutes ? ' (at least ' + LIMITS.memoryMinutes + ' are needed)' : '') : 'no samples')
  if (window) limit('window', 'The window of the app always shows what is played, and what its page needs does not keep growing', window.error || !window.looks ? null : window.wrong || window.faults || window.grown.length ? false : window.minutes < LIMITS.memoryMinutes ? null : true, window.error ? window.error : !window.looks ? 'nobody looked at it' :
    ['looked at ' + plural(window.looks, 'time') + ', ' + (window.wrong ? plural(window.wrong, 'time') + ' it was wrong' : 'always right'), ...(window.faults ? [plural(window.faults, 'fault') + ' of the page'] : []), ...(window.heapMB ? ['memory of its page ' + window.heapMB.first + ' MB, later ' + window.heapMB.last + ' MB, in ' + window.minutes + ' minutes'] : []), ...(window.grown.length ? ['grown too much: ' + window.grown.join(', ')] : []), ...(window.minutes < LIMITS.memoryMinutes ? ['at least ' + LIMITS.memoryMinutes + ' minutes are needed'] : [])].join('; '))
  limit('unasked', 'The app never pauses, holds a table or refuses an answer without a reason', strange.length || p.problems.length ? false : nothing ? null : true, strange.length || p.problems.length ? [...strange.map(([code, n]) => n + ' x ' + code), ...(p.problems.length ? [plural(p.problems.length, 'other problem')] : [])].join(', ') : 'never')
  limit('recovery', 'After everything that was done on purpose the tables play again', bad ? false : did ? true : null, did + ' of ' + (did + bad) + ' times' + (untried.length ? '; not tried: ' + untried.map((s) => s.text).join(', ') : ''))
  limit('length', plan.minutes + ' minutes with ' + plural(plan.tables, 'table') + ' at the same time', p.playedMs >= plan.minutes * 60000 - 1000 * plan.sessions.length, played + ' minutes')
  limit('checked', 'All recorded hands were checked', unchecked.length || gone ? false : nothing ? null : true, [plural(all.sessions, 'session'), ...(unchecked.length ? [unchecked.length + ' not checked'] : []), ...(gone ? [gone + ' without any record'] : [])].join(', '))
  const failed = limits.filter((x) => x.verdict === 'failed'), open = limits.filter((x) => x.verdict === 'not tested')

  const cpu = samples.map((x) => x.cpu).filter(Number.isFinite), cards = samples.map((x) => x.gpu).filter(Boolean), used = samples.map((x) => x.usedMB).filter(Number.isFinite), solvers = samples.map((x) => x.solvers).filter(Boolean)
  const life = p.lives.filter((l) => l.samples.length > 1 && l.samples.at(-1).service && l.samples[0].service && l.samples.at(-1).at > l.samples[0].at), rate = (k) => { const at = (x) => x.service[k] ?? NaN, s = life.reduce((n, l) => n + at(l.samples.at(-1)) - at(l.samples[0]), 0), t = life.reduce((n, l) => n + l.samples.at(-1).at - l.samples[0].at, 0) / 1000; return t && Number.isFinite(s) ? one(s / t * 100) : null }
  return {
    test: 'long run of the complete program', complete, verdict: failed.length ? 'failed' : !complete ? 'not finished' : open.length ? 'passed, but not everything was tested' : 'passed', gaveUp: p.gaveUp, limits,
    ranOn: p.ranOn, program, startedAt: p.startedAt && new Date(p.startedAt).toISOString(), endedAt: p.endedAt && new Date(p.endedAt).toISOString(), solver: plan.solver, settings: plan.settings, leftOut: plan.leftOut,
    playedMinutes: played, plannedMinutes: plan.minutes, tables: plan.tables, sessions: { planned: plan.sessions.length, finished: p.sessions.filter((s) => s.finished).length, started: all.sessions },
    hands: counts.hands || 0, decisions: counts.decisions || 0, tournaments: counts.tournaments || 0, decisionTimes: { ...times, limitMs: LIMIT_MS }, over, never, longestWaits: waits.longest, late: { unasked: late, onPurpose: lateAll - late }, refused: { unasked: of(notes.outside, 'refused'), onPurpose: of(notes.planned, 'refused') }, triedAgain: counts.retries || 0, onHold: counts.held || 0,
    shareInTime: { withoutFaults: percent(share()), withAll: percent(share(true)) }, faults: { crashes: p.crashes.length, standstills: stood, silent, byClass: classes, byKind: all.found, examples: all.faults }, notes,
    processor: { averagePercent: cpu.length ? one(mean(cpu)) : null, mostPercent: most(cpu), serviceShareOfOneCore: rate('cpuS'), solverShareOfOneCore: rate('childrenS') }, memory: { service: memory, launcherMostMB: most(samples.map((x) => x.launcher?.memoryMB).filter(Number.isFinite)), solversMostMB: most(solvers.map((x) => x.memoryMB)), computerUsedMB: used.length ? { first: used[0], last: used.at(-1), most: most(used) } : null }, window,
    graphicsCard: cards.length ? { name: cards[0].name, averagePercent: one(mean(cards.map((x) => x.percent).filter(Number.isFinite)) ?? 0), mostPercent: most(cards.map((x) => x.percent).filter(Number.isFinite)), mostMemoryMB: most(cards.map((x) => x.memoryUsedMB)), mostC: most(cards.map((x) => x.temperatureC).filter(Number.isFinite)) } : 'none was seen on this computer', longestWithoutDecisionMs: p.longest,
    steps, restarts: p.lives.length ? p.lives.length - 1 : 0, interruptions: p.cuts, lostHands: counts.lost || 0, lostGames, problems: p.problems.map(({ at, n, text, kind }) => ({ at: new Date(at).toISOString(), session: n, kind, text })), stoodStill: p.freezes.map(({ at, n, text, kinds }) => ({ at: new Date(at).toISOString(), session: n, kinds, text })), crashes: p.crashes.map(({ at, n, text, log }) => ({ at: new Date(at).toISOString(), session: n, text, log })),
    played: seen, games: plan.sessions.map((s, i) => { const mine = checked.filter((r) => r.n === i), sum = joined(mine); return { name: s.name, minutes: one(Math.min(p.sessions[i].played, s.ms) / 60000), of: one(s.ms / 60000), hands: sum.counts.hands || 0, decisions: sum.counts.decisions || 0, tournaments: sum.counts.tournaments || 0, median: sum.times.median ?? null, p95: sum.times.p95 ?? null, p99: sum.times.p99 ?? null, max: sum.times.max ?? null, over: sum.times.over, never: sum.counts.never || 0, late: sum.counts.late || 0, config: s.config } }),
  }
}

/** The result as a page of text. */
function told(r) {
  const n = (x) => x === null || x === undefined ? '-' : typeof x === 'number' ? x.toLocaleString('en-US') : x, t = r.decisionTimes, { over, never, late } = r, meant = (x) => x.onPurpose ? ' (and ' + n(x.onPurpose) + ' more while something was done to the app on purpose)' : ''
  return ['Long run: ' + r.verdict.toUpperCase() + (r.gaveUp ? ' (' + r.gaveUp + ')' : ''), r.ranOn ? r.ranOn.how + '; ' + r.ranOn.processor + ', ' + r.ranOn.processors + ' processors, ' + r.ranOn.memoryGB + ' GB' : '', '',
    ...r.limits.map((x) => (x.verdict + '            ').slice(0, 11) + x.limit + ': ' + x.value), '',
    n(r.playedMinutes) + ' of ' + n(r.plannedMinutes) + ' minutes with ' + r.tables + ' tables, ' + n(r.hands) + ' hands, ' + n(r.decisions) + ' decisions, ' + n(r.tournaments) + ' finished tournaments',
    'time of a decision, with all its tries: median ' + n(t.median) + ' ms, average ' + n(t.average) + ', 95 % within ' + n(t.p95) + ', 99 % within ' + n(t.p99) + ', longest ' + n(t.max) + '; longer than 1,500 ms: ' + n(over.unasked) + meant(over) + ', never came: ' + n(never.unasked) + meant(never) + '; answers that came too late and were not used: ' + n(late.unasked) + meant(late),
    ...(t.lastTryOnly ? ['of ' + plural(t.lastTryOnly, 'decision') + ' an older version has recorded only how long the last try took: where answers came too late, the real times are longer than those above'] : []),
    ...r.longestWaits.slice(0, 5).map((x) => 'waited long: ' + [x.session, 'table ' + x.table, 'hand ' + x.hand, (x.atLeast ? 'at least ' : '') + n(Math.round(x.ms)) + ' ms', x.never ? 'never came' : (x.tries ?? 'several') + ' tries', ...(x.onPurpose ? ['on purpose'] : [])].join(' | ')),
    'processor of the computer: ' + n(r.processor.averagePercent) + ' % on average, at most ' + n(r.processor.mostPercent) + ' %; graphics card: ' + (typeof r.graphicsCard === 'string' ? r.graphicsCard : r.graphicsCard.averagePercent + ' % on average'),
    ...(r.window && !r.window.error ? ['window of the app, in ' + r.window.browser + ': ' + n(r.window.shareOfOneCore) + ' % of one processor core; all processes of the browser together ' + (r.window.ownMB ? n(r.window.ownMB.first) + ' MB, later ' + n(r.window.ownMB.last) + ' MB' : 'not measured'), ...r.window.examples.slice(0, 5).map((x) => 'window: ' + x)] : r.window ? [] : ['the window of the app was not open']),
    'done on purpose: ' + r.steps.filter((s) => s.done).map((s) => s.text + ' (' + s.ok + ' of ' + s.done + (s.backMs ? ', all tables played again after ' + n(s.backMs.most) + ' ms at most' : '') + ')').join('; '),
    r.interruptions.length ? 'interruptions that do not count: ' + r.interruptions.map((x) => x.why + ', ' + Math.round(x.ms / 1000) + ' s').join('; ') + (r.lostHands || r.lostGames ? '; ' + [r.lostHands ? plural(r.lostHands, 'hand') : '', r.lostGames ? 'the whole record of ' + plural(r.lostGames, 'game') : ''].filter(Boolean).join(' and ') + ' of these moments never reached the disk' : '') : 'no interruptions', ...(r.notes.room ? ['the app has removed its oldest files with hands ' + plural(r.notes.room, 'time') + ', because its history is kept below a limit'] : []), ...r.steps.flatMap((x) => x.failed.map((e) => 'DID NOT WORK ' + x.text + ': ' + e)), ...r.steps.filter((x) => x.why).map((x) => 'NOT TESTED ' + x.text + ': ' + x.why), ...r.problems.slice(0, 20).map((x) => 'PROBLEM ' + x.at + ' ' + x.text), ...r.crashes.map((x) => 'ENDED BY ITSELF ' + x.at + ' ' + x.text), ...r.stoodStill.slice(0, 20).map((x) => 'STOOD STILL ' + x.at + ' ' + x.text), ...r.faults.examples.slice(0, 20).map((f) => 'FAULT ' + [f.session, 'table ' + f.table, 'hand ' + f.hand, f.kind, f.text].join(' | '))].join('\n')
}

module.exports = { progressOf, notesOf, waitsOf, sampleOf, memoryOf, windowOf, resultOf, told }
