'use strict'
// Long run of the complete service with the real solver: one session over a third of the time, then many short ones.
// Everything the dashboard receives is checked while it runs, buttons are pressed all the time, and after each session
// its history files are read and compared with the totals.
//   node tests/system/soak.js <built app folder> <empty data folder> [minutes] [tables] [result.json]
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), assert = require('node:assert/strict')
const { Service } = require('./service.js')

const [app, data, minutes = '1', tables = '10', out] = process.argv.slice(2), T = Number(tables), END = Date.now() + Number(minutes) * 60000
if (fs.existsSync(data) && fs.readdirSync(data).length) throw new Error('The data folder must be empty: ' + data)
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), pick = (list) => list[Math.floor(Math.random() * list.length)]
const problems = [], problem = (text) => { if (problems.length < 100) problems.push(new Date().toISOString() + ' ' + text); console.log('PROBLEM', text) }

const seen = { states: 0, tables: 0 }, last = new Map()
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
    const chips = g.seats.reduce((n, p) => n + p.stack + (g.actor >= 0 ? p.total : 0), 0), want = config.seats * Math.round(config.stackBB * 100)
    if (chips !== want) problem('table ' + g.id + ' hand ' + g.hand + ': ' + chips + ' chips instead of ' + want)
    const cards = [...g.board, ...g.seats.flatMap((p) => p.cards)]; if (new Set(cards).size !== cards.length) problem('table ' + g.id + ': a card twice')
    if (g.held) problem('table ' + g.id + ' held: ' + g.held.code + ' ' + g.held.text)
    if (g.seats.some((p) => p.stack < 0 || p.bet < 0)) problem('table ' + g.id + ': negative chips')
    if (g.decision && !(g.decision.ms <= 1500)) problem('table ' + g.id + ': a decision took ' + g.decision.ms)
    const before = last.get(g.id); if (before && before.session === s.id && (g.hand < before.hand || g.stats.decisions < before.decisions)) problem('table ' + g.id + ' went backwards'); last.set(g.id, { session: s.id, hand: g.hand, decisions: g.stats.decisions })
  }
}
const place = path.join(data, 'history'), nameOf = (file) => /^(.*_[0-9a-f]{8})(?:-\d+)?\.jsonl$/.exec(file)[1], read = [], times = []
/** Reads the files of the session that has just ended: they must contain exactly what the dashboard was told. */
async function check(round) {
  const name = fs.readdirSync(place).map(nameOf).sort().at(-1), lines = () => { const files = fs.readdirSync(place).filter((f) => nameOf(f) === name).sort((a, b) => a.length - b.length || (a < b ? -1 : 1)); return files.flatMap((f) => fs.readFileSync(path.join(place, f), 'utf8').trim().split('\n')).map((l) => JSON.parse(l)) }
  for (let i = 0; i < 50 && !lines().some((x) => x.kind === 'end'); i++) await wait(200)
  const all = lines(), count = (kind) => all.filter((x) => x.kind === kind).length, ids = new Set(), end = all.at(-1); if (read.includes(name)) problem('no new file for this session'); read.push(name)
  for (const x of all) if (x.kind === 'decision') { times.push(x.ms); if (ids.has(x.id)) problem('decision ' + x.id + ' twice in ' + name); ids.add(x.id) }
  if (count('decision') !== round.decisions || count('hand') !== round.hands || end.kind !== 'end' || end.totals.decisions !== round.decisions) problem(name + ' holds ' + count('decision') + ' decisions and ' + count('hand') + ' hands and ends with ' + end.kind + ', the session had ' + round.decisions + ' and ' + round.hands)
}
const proc = (pid) => { try { const st = fs.readFileSync('/proc/' + pid + '/status', 'utf8'), kids = fs.readFileSync('/proc/' + pid + '/task/' + pid + '/children', 'utf8').trim().split(' ').filter(Boolean).length; return { rssMB: Math.round(/VmRSS:\s+(\d+)/.exec(st)[1] / 1024), files: fs.readdirSync('/proc/' + pid + '/fd').length, children: kids } } catch { return null } }

;(async () => {
  const s = await new Service(app, { data }).start(), stream = await s.stream(inspect), rounds = [], samples = []
  await s.until((v) => v.solver.status === 'ready')
  const began = Date.now(), totals = { hands: 0, decisions: 0, confirmed: 0, late: 0, refused: 0, retries: 0, tournaments: 0 }, audited = {}, presses = { pause: 0, hold: 0, emergency: 0, stop: 0, speed: 0 }; let worst = { p95: 0, max: 0, over: 0 }, round = 0
  const sampler = setInterval(() => { const p = proc(s.child.pid); if (p) samples.push({ minute: +((Date.now() - began) / 60000).toFixed(1), ...p }) }, Math.min(30000, Number(minutes) * 60000 / 12))
  while (Date.now() < END) {
    const config = { tables: T, mode: round % 2 ? 'tournament' : 'practice', seats: round % 4 < 2 ? 8 : 6, stackBB: pick([15, 25, 50, 100]), speed: 'max', blinds: pick(['fixed', 'rising']), payouts: pick(['winner', 'top3']), seed: null }
    await s.post('/api/session/start', { config }); settings.set((await s.state()).session.id, config)
    const left = END - Date.now(), until = Date.now() + Math.min(left, round ? Math.max(15000, Math.min(150000, left / 2)) : left / 3)
    await s.until((v) => v.session.state === 'running', 90000)
    while (Date.now() < until) {
      await wait(Math.min(4000 + Math.random() * 12000, Math.max(0, until - Date.now()) + 100)); const what = pick(['pause', 'hold', 'speed', 'none'])
      if (what === 'pause') {
        await s.post('/api/session/pause'); const a = await s.state(); await wait(700); const b = await s.state(); presses.pause++
        if (a.session.totals.decisions !== b.session.totals.decisions || b.session.state !== 'paused' || b.solver.busy) problem('something went on after Pause'); await s.post('/api/session/resume')
      } else if (what === 'hold') {
        const id = 1 + Math.floor(Math.random() * T); holding = true; await s.post('/api/table/hold', { table: id }); const a = (await s.state()).tables[id - 1]; await wait(500); const b = (await s.state()).tables[id - 1]; presses.hold++
        if (a.stats.decisions !== b.stats.decisions || b.status !== 'held') problem('table ' + id + ' went on after Hold'); await s.post('/api/table/release', { table: id }); await wait(300); holding = false
      } else if (what === 'speed') { presses.speed++; await s.post('/api/session/speed', { speed: 'normal' }); await wait(400); await s.post('/api/session/speed', { speed: 'max' }) }
    }
    const how = round % 3 === 2 ? 'emergency' : 'stop'; await s.post('/api/session/' + how); presses[how]++; const v = await s.state(); inspect(v)
    for (const k of Object.keys(totals)) totals[k] += v.session.totals[k]
    for (const [k, n] of Object.entries(v.session.audited)) audited[k] = (audited[k] || 0) + n
    const l = v.performance.latency; worst = { p95: Math.max(worst.p95, l.p95), max: Math.max(worst.max, l.max), over: worst.over + l.over }; rounds.push({ mode: config.mode, seats: config.seats, stackBB: config.stackBB, blinds: config.blinds, payouts: config.payouts, seconds: Math.round(v.session.playedMs / 1000), hands: v.session.totals.hands, decisions: v.session.totals.decisions, late: v.session.totals.late, p50: Math.round(l.p50), p95: Math.round(l.p95), max: Math.round(l.max) })
    console.log(new Date().toISOString(), JSON.stringify(rounds.at(-1)), JSON.stringify(proc(s.child.pid)))
    await check(rounds.at(-1)); if (how === 'emergency') await s.post('/api/session/reset'); round++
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
  const result = { test: 'stability run of the complete service', ranOn: { system: os.type() + ' ' + os.release(), processors: os.availableParallelism(), memoryGB: Math.round(os.totalmem() / 2 ** 30), node: process.version }, program: JSON.parse(fs.readFileSync(path.join(app, 'build.json'), 'utf8')), minutes: +((Date.now() - began) / 60000).toFixed(1), tables: T, totals, audited, decisionTimeMs: { p50: within(0.5), p95: within(0.95), max: Math.round(Math.max(worst.max, times.at(-1)) * 10) / 10, over: worst.over, measured: times.length }, history: kept, statesChecked: seen.states, tablePicturesChecked: seen.tables, presses, memory, samples, rounds, serviceLogTail: s.log.slice(-1500), problems, ok: problems.length === 0 }
  if (out) fs.writeFileSync(out, JSON.stringify(result, null, 1) + '\n')
  console.log(JSON.stringify({ ...result, rounds: rounds.length, samples: undefined, program: undefined }, null, 1)); assert.equal(problems.length, 0)
})().catch((e) => { console.error(e); process.exit(1) })
