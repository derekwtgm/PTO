'use strict'
// Long run of the complete service with the real solver: one session over a third of the time, then many short ones of every
// kind of game, saved games that go on, and tables with a (simulated) user. Everything the dashboard receives is checked while it
// runs, buttons are pressed all the time, and after each session its history files are read and compared with the totals.
//   node tests/system/soak.js <built app folder> <empty data folder> [minutes] [tables] [result.json] [--attach <file of --url-file> --exe <EightMax Workbench.exe>]
// --attach: the launcher has started the program already, as on Windows itself. Memory and handles are not measured then.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), assert = require('node:assert/strict')
const { Service, Attached } = require('./service.js')

const args = process.argv.slice(2), option = (name) => { const i = args.indexOf(name); return i < 0 ? null : args.splice(i, 2)[1] }, note = option('--attach'), exe = option('--exe')
const [app, data, minutes = '1', tables = '10', out] = args, T = Number(tables), END = Date.now() + Number(minutes) * 60000
if (fs.existsSync(note ? path.join(data, 'history') : data) && fs.readdirSync(note ? path.join(data, 'history') : data).length) throw new Error('The data folder must be empty: ' + data)
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), pick = (list) => list[Math.floor(Math.random() * list.length)]
const problems = [], problem = (text) => { if (problems.length < 100) problems.push(new Date().toISOString() + ' ' + text); console.log('PROBLEM', text) }

const seen = { states: 0, tables: 0, turns: 0, hidden: 0 }, last = new Map()
/** The starting stacks in big blinds, and what a big blind is at the start. */
const stacks = (c) => c.stacks || new Array(c.seats).fill(c.stackBB), unit = (c) => c.mode === 'tournament' && c.blinds === 'own' ? c.levels[0].bb : 100
/** What the user may not see must not be in the page: cards of the others, and any decision. */
function hiding(g) {
  if (g.decision) problem('a decision is shown to the user'); if (g.you !== 0) problem('the seat of the user is ' + g.you)
  const gone = !g.seats[0].cards || !g.seats[0].cards.length      // out of the tournament: sees everything
  for (const p of g.seats.slice(1)) if (p.cards && p.cards.length && !gone && (g.actor >= 0 || !g.result || !g.result.showdown || p.folded)) problem('the user sees the cards of seat ' + (p.seat + 1) + ' in hand ' + g.hand); else if (p.cards === null) seen.hidden++
}
const settings = new Map()      // session -> what it was started with. A last picture of the old session can still arrive while the next one starts
let holding = false
/** Rules that hold in every state, whatever is going on. */
function inspect(v) {
  seen.states++
  const s = v.session, t = s.totals, config = settings.get(s.id)
  if (!config || holding) return
  if (t.confirmed !== t.decisions) problem('confirmed ' + t.confirmed + ' of ' + t.decisions)
  if (t.refused) problem('refused answers: ' + t.refused)
  for (const g of v.tables) {
    seen.tables++
    if (g.status === 'waiting' && !g.hand) continue
    const chips = g.seats.reduce((n, p) => n + p.stack + (g.actor >= 0 ? p.total : 0), 0), want = g.cash ? g.cash.seats.reduce((n, p) => n + p.boughtIn, 0) - g.cash.rake : stacks(config).reduce((n, x) => n + Math.round(x * unit(config)), 0)
    if (chips !== want) problem('table ' + g.id + ' hand ' + g.hand + ': ' + chips + ' chips instead of ' + want)
    if (g.cash && (config.rake ? g.cash.rake < 0 : g.cash.rake !== 0)) problem('table ' + g.id + ': a rake of ' + g.cash.rake)
    if (g.cash && g.actor < 0) g.cash.seats.forEach((c, i) => { if (c.result !== g.seats[i].stack - c.boughtIn) problem('table ' + g.id + ': the result of seat ' + (i + 1) + ' is wrong') })
    const cards = [...g.board, ...g.seats.flatMap((p) => p.cards || [])]; if (new Set(cards).size !== cards.length) problem('table ' + g.id + ': a card twice')
    if (config.you) hiding(g); else if (g.seats.some((p) => p.cards === null) || g.you !== null || g.turn || g.review) problem('table ' + g.id + ': something of a user, but nobody plays')
    if (g.held) problem('table ' + g.id + ' held: ' + g.held.code + ' ' + g.held.text)
    if (g.seats.some((p) => p.stack < 0 || p.bet < 0)) problem('table ' + g.id + ': negative chips')
    if (g.decision && !(g.decision.lastMs <= 1500 && g.decision.ms >= g.decision.lastMs)) problem('table ' + g.id + ': an answer was used after ' + g.decision.lastMs + ' ms, and the decision took ' + g.decision.ms)      // the decision itself may take longer: a late answer is thrown away, and the time goes on
    const before = last.get(g.id); if (before && before.session === s.id && (g.hand < before.hand || g.stats.decisions < before.decisions)) problem('table ' + g.id + ' went backwards'); last.set(g.id, { session: s.id, hand: g.hand, decisions: g.stats.decisions })
  }
}
const place = path.join(data, 'history'), nameOf = (file) => /^(.*_[0-9a-f]{8})(?:-\d+)?\.jsonl$/.exec(file)[1], read = [], times = []
/** Reads the files of the session that has just ended: they must contain exactly what the dashboard was told. goOn: the game before it; open: decisions of a hand that was cut off. */
async function check(round, goOn, open) {
  const name = fs.readdirSync(place).map(nameOf).sort().at(-1), lines = () => { const files = fs.readdirSync(place).filter((f) => nameOf(f) === name).sort((a, b) => a.length - b.length || (a < b ? -1 : 1)); return files.flatMap((f) => fs.readFileSync(path.join(place, f), 'utf8').trim().split('\n')).map((l) => JSON.parse(l)) }
  for (let i = 0; i < 50 && !lines().some((x) => x.kind === 'end'); i++) await wait(200)
  const all = lines(), count = (kind) => all.filter((x) => x.kind === kind).length, ids = new Set(), end = all.at(-1); if (read.includes(name)) problem('no new file for this session'); read.push(name)
  for (const x of all) if (x.kind === 'decision') { if (x.by === 'solver') { times.push(x.ms); if (!(x.lastMs <= 1500 && x.ms >= x.lastMs)) problem('decision ' + x.id + ' was played after ' + x.lastMs + ' ms in ' + name) } else if (x.ms !== null) problem('a time for the user'); if (ids.has(x.id)) problem('decision ' + x.id + ' twice in ' + name); ids.add(x.id) }
  if (count('decision') + open !== round.decisions || count('hand') !== round.hands || end.kind !== 'end' || end.totals.decisions !== round.decisions) problem(name + ' holds ' + count('decision') + ' decisions and ' + count('hand') + ' hands and ends with ' + end.kind + ', the session had ' + round.decisions + ' and ' + round.hands)
  // A game that goes on deals the hand that was cut off once more: the same players get the same cards and have the same chips.
  if (goOn) for (const t of goOn.tables) {
    const next = all.find((x) => x.kind === 'hand' && x.table === t.id), cut = t.actor >= 0; if (!next) continue
    if (next.hand !== t.hand + (cut ? 0 : 1)) problem('table ' + t.id + ' goes on with hand ' + next.hand + ' after hand ' + t.hand + (cut ? ', which was cut off' : ''))
    else if (cut) { seen.same = (seen.same || 0) + 1; for (const p of next.players) { const old = t.seats[p.seat]; if (p.before !== old.stack + old.total || (old.cards && old.cards.join() !== p.cards.join())) problem('table ' + t.id + ', hand ' + t.hand + ': seat ' + (p.seat + 1) + ' has other cards or chips after going on') } }
  }
}
/** What the next session plays: the kinds of games take turns, everything else is drawn. */
function draw(round) {
  const mode = ['practice', 'tournament', 'cash'][round % 3], seats = round % 4 < 2 ? 8 : pick([2, 3, 4, 6, 7]), c = { tables: T, mode, seats, stackBB: pick([15, 25, 50, 100]), speed: 'max', seed: null, solver: '5.41' }
  if (Math.random() < 0.35) c.stacks = Array.from({ length: seats }, () => pick([12, 20, 35, 60, 150]))
  c.ante = pick(mode === 'cash' ? ['each', 'none'] : ['each', 'each', 'big', 'none'])
  if (mode === 'tournament') { c.blinds = pick(['fixed', 'rising', 'turbo', 'own']); c.levelHands = pick([4, 8]); if (c.blinds === 'own') c.levels = [{ sb: 10, bb: 20, ante: 0, hands: 6 }, { sb: 15, bb: 30, ante: 5, hands: 6 }, { sb: 50, bb: 100, ante: 10, hands: 10 }]; c.payouts = seats < 4 ? 'winner' : pick(['winner', 'top2', 'top3', 'top4', 'own']); if (c.payouts === 'own') c.prizes = [60, 30, 10] }
  if (mode === 'cash') { c.straddle = pick([false, true]); c.rake = pick([0, 2.5, 5]); c.rakeCap = pick([0, 3]); c.refill = pick(['broke', 'always']) }
  return c
}
/** Plays the seat of the user until the time is over: draws among what is possible, and sometimes asks for help first or presses twice. */
async function user(s, until, counts) {
  while (Date.now() < until) {
    const v = await s.state(), g = v.tables[0], t = g && g.turn; if (!t) { if (g && g.held) return; await wait(15); continue }
    seen.turns++; const where = { table: 1, hand: t.hand, revision: t.revision }
    if (Math.random() < 0.2) { const h = await s.request('POST', '/api/table/hint', where); counts.hints++; if (h.status !== 200) problem('no help: ' + h.text.slice(0, 200)); else { const x = (await s.state()).tables[0].turn; if (!x || !x.hint || x.hint.state !== 'ready' || !x.hint.choices.length) problem('the help is not in the picture: ' + JSON.stringify(x && x.hint)) } }
    const x = Math.random(), act = t.canRaise && x < 0.25 ? { type: 'raise', amount: pick(t.sizes).to } : t.canCheck ? { type: 'check', amount: 0 } : x < 0.65 ? { type: 'call', amount: 0 } : { type: 'fold', amount: 0 }
    const twice = Math.random() < 0.2, answers = await Promise.all([s.request('POST', '/api/table/act', { ...where, ...act }), ...(twice ? [s.request('POST', '/api/table/act', { ...where, ...act })] : [])])
    if (answers.filter((a) => a.status === 200).length !== 1) problem('an action of the user was carried out ' + answers.filter((a) => a.status === 200).length + ' times: ' + answers.map((a) => a.text.slice(0, 200)).join(' | ')); counts.acts++; if (twice) counts.twice++
  }
}
const proc = (pid) => { try { const st = fs.readFileSync('/proc/' + pid + '/status', 'utf8'), kids = fs.readFileSync('/proc/' + pid + '/task/' + pid + '/children', 'utf8').trim().split(' ').filter(Boolean).length; return { rssMB: Math.round(/VmRSS:\s+(\d+)/.exec(st)[1] / 1024), files: fs.readdirSync('/proc/' + pid + '/fd').length, children: kids } } catch { return null } }

;(async () => {
  const s = await (note ? new Attached(app, { data, note, exe }) : new Service(app, { data })).start(), stream = await s.stream(inspect), rounds = [], samples = []; let again = null
  await s.until((v) => v.solver.status === 'ready')
  const began = Date.now(), totals = { hands: 0, decisions: 0, confirmed: 0, late: 0, refused: 0, retries: 0, tournaments: 0 }, audited = {}, presses = { pause: 0, hold: 0, emergency: 0, stop: 0, speed: 0, continued: 0, acts: 0, hints: 0, twice: 0 }; let worst = { p95: 0, max: 0, over: 0 }, round = Number(process.env.EMW_ROUND) || 0      // EMW_ROUND=4: begins with the seat of the user
  const sampler = setInterval(() => { const p = s.child && proc(s.child.pid); if (p) samples.push({ minute: +((Date.now() - began) / 60000).toFixed(1), ...p }) }, Math.min(30000, Number(minutes) * 60000 / 12))
  while (Date.now() < END) {
    // Sometimes the game of the last round goes on, sometimes the user plays one table, else something new begins.
    const goOn = again, you = !goOn && round % 5 === 4, config = goOn ? goOn.config : you ? { ...draw(round), tables: 1, you: true } : draw(round); again = null
    if (goOn) { await s.post('/api/save/continue', { id: goOn.id }); presses.continued++ } else await s.post('/api/session/start', { config })
    settings.set((await s.state()).session.id, config)
    const left = END - Date.now(), until = Date.now() + Math.min(left, round ? Math.max(15000, Math.min(150000, left / 2)) : Math.min(left / 3, 30 * 60000))      // more than half an hour in one session only makes check() slow
    await s.until((v) => v.session.state === 'running', 90000)
    if (you) await user(s, Math.min(until, Date.now() + 20000), presses)
    while (!you && Date.now() < until) {
      await wait(Math.min(4000 + Math.random() * 12000, Math.max(0, until - Date.now()) + 100)); const what = pick(['pause', 'hold', 'speed', 'none'])
      if (what === 'pause') {
        await s.post('/api/session/pause'); const a = await s.state(); await wait(700); const b = await s.state(); presses.pause++
        if (a.session.totals.decisions !== b.session.totals.decisions || b.session.state !== 'paused' || b.solver.busy) problem('something went on after Pause'); await s.post('/api/session/resume')
      } else if (what === 'hold') {
        const id = 1 + Math.floor(Math.random() * T); holding = true; await s.post('/api/table/hold', { table: id }); const a = (await s.state()).tables[id - 1]; await wait(500); const b = (await s.state()).tables[id - 1]; presses.hold++
        if (a.stats.decisions !== b.stats.decisions || b.status !== 'held') problem('table ' + id + ' went on after Hold'); await s.post('/api/table/release', { table: id }); await wait(300); holding = false
      } else if (what === 'speed') { presses.speed++; await s.post('/api/session/speed', { speed: 'normal' }); await wait(400); await s.post('/api/session/speed', { speed: 'max' }) }
    }
    const how = round % 4 === 3 ? 'emergency' : 'stop'; await s.post('/api/session/' + how); presses[how]++; const v = await s.state(); inspect(v)
    // Tournaments and cash games are kept as they were after their last finished hands.
    if (config.mode !== 'practice' && v.session.totals.hands) {
      const [first] = (await s.get('/api/saves')).saves, hands = v.session.totals.hands + (goOn ? goOn.hands : 0)
      if (!first || first.hands !== hands || first.mode !== config.mode || first.tables !== config.tables) problem('the saved game is ' + JSON.stringify(first) + ' instead of ' + hands + ' hands of ' + config.mode); else if (Math.random() < 0.6) again = { id: first.id, config, hands, tables: v.tables, audited: v.session.audited }; else if (Math.random() < 0.3) await s.post('/api/save/delete', { id: first.id })
    }
    for (const k of Object.keys(totals)) totals[k] += v.session.totals[k]
    for (const [k, n] of Object.entries(v.session.audited)) audited[k] = (audited[k] || 0) + n - (goOn ? goOn.audited[k] : 0)      // a game that goes on also has the counts of its first part
    const l = v.performance.latency; worst = { p95: Math.max(worst.p95, l.p95), max: Math.max(worst.max, l.max), over: worst.over + l.over }; rounds.push({ mode: config.mode, ...(you ? { you } : {}), ...(goOn ? { goesOn: true } : {}), seats: config.seats, stackBB: config.stackBB, blinds: config.blinds, payouts: config.payouts, seconds: Math.round(v.session.playedMs / 1000), hands: v.session.totals.hands, decisions: v.session.totals.decisions, late: v.session.totals.late, p50: Math.round(l.p50), p95: Math.round(l.p95), max: Math.round(l.max) })
    console.log(new Date().toISOString(), JSON.stringify(rounds.at(-1)), s.child ? JSON.stringify(proc(s.child.pid)) : '')
    if (out) fs.writeFileSync(out + '.progress', JSON.stringify({ at: new Date().toISOString(), minutes: +((Date.now() - began) / 60000).toFixed(1), totals, worst, rounds: rounds.length, last: rounds.at(-1), problems }) + '\n')      // what is left when the computer is lost
    // Who played has not seen the end of a hand that Stop has cut off, so its decisions stay out of the files.
    await check(rounds.at(-1), goOn, you && v.tables[0].actor >= 0 ? v.tables[0].actions.length : 0); if (how === 'emergency') await s.post('/api/session/reset'); round++
  }
  clearInterval(sampler); stream.close(); const over = await s.quit()
  if (over.code !== 0) problem('the service ended with ' + JSON.stringify(over))
  // Beyond 300 MB the oldest files are removed, and only them.
  const left = [...new Set(fs.readdirSync(place).map(nameOf))].sort(), kept = { sessions: left.length, of: rounds.length, MB: Math.round(fs.readdirSync(place).reduce((n, f) => n + fs.statSync(path.join(place, f)).size, 0) / 2 ** 20) }
  if (left.join() !== read.slice(-left.length).join() || kept.MB > 300 || (left.length < rounds.length && kept.MB < 150)) problem('history files kept: ' + JSON.stringify(kept))
  if (audited.hands !== totals.hands || audited.actions > totals.decisions) problem('rule check saw ' + JSON.stringify(audited))
  // over all decisions of the run, not over the few hundred that the dashboard looks at
  times.sort((a, b) => a - b); const within = (share) => Math.round(times[Math.min(times.length - 1, Math.ceil(times.length * share) - 1)] * 10) / 10
  const third = Math.max(1, Math.floor(samples.length / 3)), mean = (l, k) => l.reduce((n, x) => n + x[k], 0) / l.length, early = samples.slice(third, 2 * third), late = samples.slice(-third)
  const memory = early.length ? { middleMB: Math.round(mean(early, 'rssMB')), endMB: Math.round(mean(late, 'rssMB')), filesMiddle: Math.round(mean(early, 'files')), filesEnd: Math.round(mean(late, 'files')) } : null
  const result = { test: 'stability run of the complete service', ranOn: { system: os.type() + ' ' + os.release(), processors: os.availableParallelism(), memoryGB: Math.round(os.totalmem() / 2 ** 30), node: process.version }, program: JSON.parse(fs.readFileSync(path.join(app, 'build.json'), 'utf8')), minutes: +((Date.now() - began) / 60000).toFixed(1), tables: T, totals, audited, decisionTimeMs: { p50: within(0.5), p95: within(0.95), max: Math.round(Math.max(worst.max, times.at(-1)) * 10) / 10, over: worst.over, measured: times.length }, history: kept, statesChecked: seen.states, tablePicturesChecked: seen.tables, turnsOfTheUser: seen.turns, hiddenHands: seen.hidden, handsDealtAgain: seen.same || 0, presses, memory, samples, rounds, serviceLogTail: s.log.slice(-1500), problems, ok: problems.length === 0 }
  if (out) fs.writeFileSync(out, JSON.stringify(result, null, 1) + '\n')
  console.log(JSON.stringify({ ...result, rounds: rounds.length, samples: undefined, program: undefined }, null, 1)); assert.equal(problems.length, 0)
})().catch((e) => { console.error(e); process.exit(1) })
