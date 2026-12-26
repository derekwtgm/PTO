'use strict'
// The long part of the test of four hours ("Test this PC"): what it plays, what it counts, and the file from which it goes on after the program
// or the PC was restarted. When it begins and ends, and what the page shows of it, stands in checks.js.
const fs = require('node:fs'), { setTimeout: delay } = require('node:timers/promises')
const { LIMIT_MS, ASLEEP_MS } = require('./decision.js'), { UserError } = require('./errors.js'), { Pace } = require('./pace.js'), { swapIn, patientlySync } = require('./settings.js')

// Eight kinds of games, one after the other, then again from the first one. What is not named has its usual value.
const GAMES = Object.freeze([
  { name: 'Practice hands, 8 players, 25 BB', config: {} },
  { name: 'Tournament, 8 players, 50 BB, blinds go up', config: { mode: 'tournament', stackBB: 50, blinds: 'rising', payouts: 'top3' } },
  { name: 'Cash game, 6 players, 100 BB, with a rake', config: { mode: 'cash', seats: 6, stackBB: 100, ante: 'none', rake: 5, rakeCap: 3 } },
  { name: 'Practice hands, 2 players, 10 BB', config: { seats: 2, stackBB: 10, ante: 'big' } },
  { name: 'Short tournament, 6 players, 10 BB', config: { mode: 'tournament', seats: 6, stackBB: 10, blinds: 'turbo', levelHands: 4, ante: 'big' } },
  { name: 'Cash game, 8 players, 5 to 300 BB, with a straddle', config: { mode: 'cash', stacks: [5, 10, 20, 40, 80, 150, 200, 300], straddle: true, refill: 'always' } },
  { name: 'Practice hands, 5 players, 200 BB', config: { seats: 5, stackBB: 200, ante: 'none' } },
  { name: 'Tournament, 4 players, 15 BB', config: { mode: 'tournament', seats: 4, stackBB: 15, payouts: 'top2' } },
])
// It takes the most calculation for each decision, so a PC that is fast enough for it is fast enough for the others. The short steps of the test and its half hour play it.
const HEAVIEST = GAMES[1]
// What is tried on purpose during every game, in this order.
const TRIED = Object.freeze({ pause: 'pause and go on', hold: 'one table on hold and back', emergency: 'emergency stop, reset and go on', save: 'stop and go on with the saved game' })
const IN_TIME = 0.999, GROWTH = 0.25, GROWTH_MB = 64, LEAST_MINUTES = 30      // the limits. Memory is only compared when the program ran for half an hour without a break
const NOTES = 40, FORMAT = 'eightmax-pc-test', VERSION = 2

const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length, most = (list) => Math.max(...list), tenth = (x) => Math.round(x * 10) / 10, given = (x) => x !== null && x !== undefined
const many = (n, word) => n.toLocaleString('en-US') + ' ' + word + (n === 1 ? '' : 's')

/**
 * The numbers of the test. o: { startedAt, tables, wanted (ms), rows (of the short steps), answer (of the known questions), made (which build and solver) }, or what a file holds.
 * times: how many decisions took so many milliseconds, from the moment a table needed them, with all their tries. never: decisions that had taken longer than the limit already when their game was ended, so they were
 * never made. older: { decisions, late } from a file of version 1. It knew only the last try of each decision, so nobody knows any more how many of them took longer than the limit.
 */
class Endurance {
  constructor(o) {
    Object.assign(this, { played: 0, hands: 0, tournaments: 0, sum: 0, max: 0, never: 0, lighter: 0, older: null, late: 0, refused: 0, retries: 0, held: 0, recovered: 0, gone: 0, stoodStill: 0, ended: 0, wrong: { twice: 0, old: 0, table: 0, rules: 0 }, tried: Object.fromEntries(Object.keys(TRIED).map((k) => [k, { well: 0, not: 0 }])),
      games: GAMES.map(() => ({ ms: 0, hands: 0, decisions: 0, over: 0, late: 0 })), minutes: [], life: 0, breaks: [], notes: [], stopped: null }, o)
    this.times = new Map(o.times); this.decisions = 0; for (const n of this.times.values()) this.decisions += n
  }

  /** How many decisions took so many milliseconds: [[ms, how many]], the shortest first. */
  #sorted() { return [...this.times].sort((a, b) => a[0] - b[0]) }

  /** Which kind of game is played at this moment of the test, from when and until when. */
  at(gameMs) { const n = Math.floor(this.played / gameMs), index = n % GAMES.length; return { ...GAMES[index], n, index, from: n * gameMs, until: Math.min(this.wanted, (n + 1) * gameMs) } }

  note(text) { if (this.notes.length < NOTES) this.notes.push({ at: Date.now(), text }) }

  /**
   * Stands in the place of the history of a game. Nothing of it goes to the disk, but every action is looked at once more, apart from what the tables count
   * themselves: is there one decision for each action, for the hand that is played at that table, and none a second time?
   */
  recorder(tables, game) {
    const ids = new Set(), open = new Map(Array.from({ length: tables }, (_, i) => [i + 1, { hand: null, list: [], late: 0 }])), { wrong } = this, own = this.games[game]      // late: answers that were too late since the last decision there
    const givenUp = (t) => { if (t.late) { this.never++; t.late = 0 } }
    return {
      begin: () => {}, end: () => open.forEach(givenUp),
      add: (d) => {
        const ms = Math.max(0, Math.round(d.ms)), t = open.get(d.table); this.times.set(ms, (this.times.get(ms) || 0) + 1); this.decisions++; own.decisions++; this.sum += d.ms; this.max = Math.max(this.max, d.ms); if (ms > LIMIT_MS) own.over++; if (d.less) this.lighter++
        if (t) t.late = 0
        if (ids.has(d.id)) { wrong.twice++; return }
        ids.add(d.id)
        if ((d.lastMs ?? d.ms) > LIMIT_MS) wrong.old++                                                 // this answer was too old, however long the ones before it took
        if (!t || (t.list.length && d.hand > t.hand)) wrong.table++; else if (t.hand !== null && d.hand < t.hand) wrong.old++; else { t.hand = d.hand; t.list.push(d) }
      },
      hand: (h) => {
        const t = open.get(h.table), fits = (a, d) => d && a.seat === d.seat && a.street === d.street && a.type === d.type && a.amount === d.amount && a.paid === d.paid
        this.hands++; own.hands++
        if (!t || (t.list.length && t.hand !== h.hand)) wrong.table++; else if (t.list.length > h.actions.length) wrong.twice++; else if (!h.actions.every((a, i) => fits(a, t.list[i]))) wrong.rules++
        if (t) Object.assign(t, { hand: h.hand + 1, list: [] })
      },
      event: ({ code, table }) => {
        const [group, why] = code.split(':')
        if (code === 'tournament') this.tournaments++
        if (group === 'late' || group === 'refused') { this[group]++; this.retries++; if (group === 'late') { own.late++; if (open.has(table)) open.get(table).late++ } }
        if (code === 'held:too-slow' || code === 'held:solver') this.retries--                          // after the third time nobody asks again by himself
        if (group === 'held' && (why === 'sync' || why === 'internal')) { wrong.rules++; const t = open.get(table); t.list = []; givenUp(t) }      // the program's own check of the rules did not agree; the table begins a new hand
      },
    }
  }

  /** The load of one minute: samples of the monitor. */
  minute(samples) {
    const value = (k, f) => { const l = samples.map((s) => s[k]).filter(given); return l.length ? Math.round(f(l)) : null }
    if (samples.length) this.minutes.push([this.life, value('cpu', mean), value('cpu', most), value('memory', mean), value('gpu', mean), value('gpu', most), value('appMB', most)])
  }

  // ---- interruptions

  /** The test stops in good order: the user, the emergency stop, a closed dashboard, the end of the program. why: a sentence */
  stop(why) { this.stopped = { at: Date.now(), why } }
  /** What was saved while it played, and was never stopped, has ended without warning. */
  cutOff() { this.ended++; this.stopped = { at: this.savedAt, why: 'The program or the PC ended without warning.' } }
  /** It begins or goes on, perhaps in another run of the program. */
  goOn() { const { stopped } = this; if (stopped) this.breaks.push({ from: stopped.at, ms: Math.max(0, Date.now() - stopped.at), why: stopped.why }); this.stopped = null; this.life++ }

  // ---- the file

  text() { const { times, decisions, ...rest } = this; return JSON.stringify({ format: FORMAT, version: VERSION, savedAt: Date.now(), test: { ...rest, times: this.#sorted() } }) }
  /** aside: the path under which a file is kept that stands there already. */
  save(file, aside = null) { return swapIn(file, this.text(), aside) }
  /** The test in this file, or null when there is none or nothing can be done with what stands in it. Throws when the file is there but cannot be opened (patient: after some tries): then nobody knows what was measured. */
  static read(file, patient = true) {
    const open = () => fs.readFileSync(file, 'utf8'); let text
    try { text = patient ? patientlySync(open) : open() } catch (e) { if (e.code === 'ENOENT') return null; throw e }
    try {
      const { format, version, savedAt, test: t } = JSON.parse(text), whole = (n) => Number.isFinite(n) && n >= 0
      if (version === 1) { t.never = 0; t.older = { decisions: t.times.reduce((n, x) => n + x[1], 0), late: t.late }; for (const g of t.games) g.over = 0; if (!t.times.every(([ms]) => ms <= LIMIT_MS)) return null }
      t.lighter ??= 0
      const numbers = [savedAt, ...['startedAt', 'tables', 'wanted', 'played', 'hands', 'tournaments', 'sum', 'max', 'never', 'lighter', 'late', 'refused', 'retries', 'held', 'recovered', 'gone', 'stoodStill', 'ended', 'life'].map((k) => t[k]), ...Object.values(t.wrong), ...Object.values(t.tried).flatMap((x) => [x.well, x.not]), ...t.games.flatMap((g) => [g.ms, g.hands, g.decisions, g.over, g.late]), ...t.times.flat(), ...(t.older ? [t.older.decisions, t.older.late] : [])]
      if (format !== FORMAT || ![1, VERSION].includes(version) || !numbers.every(whole) || t.games.length !== GAMES.length || Object.keys(t.tried).join() !== Object.keys(TRIED).join() || t.times.some((x) => x.length !== 2) || ![t.rows, t.minutes, t.breaks, t.notes].every(Array.isArray) || !t.made || !t.answer) return null
      const m = new Endurance({ ...t, savedAt }); if (!m.stopped) m.cutOff(); return m
    } catch { return null }
  }

  // ---- what came out

  /** The time in which this share of all decisions was made, in whole milliseconds. */
  within(share) { let left = Math.max(1, Math.ceil(this.decisions * share)); for (const [ms, n] of this.#sorted()) if ((left -= n) <= 0) return ms; return null }

  /** The memory of the program in the longest time without a break: does it grow from the first third to the last one? */
  memory() {
    const lives = new Map(); for (const m of this.minutes) if (given(m[6])) lives.set(m[0], [...(lives.get(m[0]) || []), m[6]])
    const list = [...lives.values()].sort((a, b) => b.length - a.length)[0]; if (!list) return null
    const third = Math.max(1, Math.floor(list.length / 3)), first = mean(list.slice(0, third)), last = mean(list.slice(-third)), allowed = first * (1 + GROWTH) + GROWTH_MB
    return { minutes: list.length, firstThirdMB: tenth(first), lastThirdMB: tenth(last), allowedMB: tenth(allowed), highestMB: most(list), ok: list.length < LEAST_MINUTES ? null : last <= allowed }
  }

  result() {
    // In time is a decision that was made within the limit, with all its tries. One that never came was not. Of an older file every late answer counts as one that was not, as it did then.
    const { decisions, never, older, late, wrong } = this, over = this.#sorted().reduce((n, [ms, x]) => ms > LIMIT_MS ? n + x : n, 0), all = decisions + never + (older ? older.late : 0), inTime = all ? (decisions - over) / all : 0, load = (i, j) => { const [a, b] = [i, j].map((k) => this.minutes.map((m) => m[k]).filter(given)); return a.length ? { average: Math.round(mean(a)), highest: most(b) } : null }
    const r = { tables: this.tables, minutes: tenth(this.played / 60000), wantedMinutes: tenth(this.wanted / 60000), hands: this.hands, decisions, tournaments: this.tournaments, median: this.within(0.5), average: decisions ? tenth(this.sum / decisions) : null, p95: this.within(0.95), p99: this.within(0.99), max: decisions ? tenth(this.max) : null,
      over: older ? null : over, never, late, lighter: this.lighter, inTimePercent: all ? Math.floor(inTime * 1e5) / 1e3 : null, ...(older ? { lastTryOnly: older.decisions } : {}), refused: this.refused, retries: this.retries, held: this.held, recovered: this.recovered, solverGone: this.gone, stoodStill: this.stoodStill, unexpectedEnds: this.ended, wrong: { ...wrong }, tried: Object.entries(this.tried).map(([k, x]) => ({ what: TRIED[k], ...x })),
      processor: load(1, 2), memoryOfPc: load(3, 3), graphicsCard: load(4, 5), memoryOfProgram: this.memory(), interruptions: this.breaks, notes: this.notes, games: GAMES.map(({ name }, i) => ({ name, ...this.games[i], ...(older ? { over: null } : {}), minutes: tenth(this.games[i].ms / 60000) })).filter((g) => g.ms > 0) }
    const trouble = [], says = (n, text) => { if (n) trouble.push(text(n)) }, times = (n) => many(n, 'time'), memory = r.memoryOfProgram
    says(this.ended, (n) => 'The program or the PC ended without warning ' + times(n) + '.'); says(this.stoodStill, (n) => 'Play stood still ' + times(n) + '.'); says(this.gone, (n) => 'The solver could not be used for a while ' + times(n) + '.')
    says(wrong.twice, (n) => many(n, 'action') + ' carried out twice.'); says(wrong.table, (n) => many(n, 'action') + ' at a wrong table.'); says(wrong.old, (n) => many(n, 'action') + ' for an older hand or after the time limit.'); says(wrong.rules, (n) => many(n, 'action') + ' that a check of the rules did not confirm.')
    says(this.held, (n) => 'A table had to be put on hold ' + times(n) + '.'); says(r.tried.reduce((n, x) => n + x.not, 0), (n) => 'After a pause, a hold, an emergency stop or a saved game play did not go on as it should ' + times(n) + '.')
    if (!decisions) trouble.push('No action was played.'); else if (inTime < IN_TIME) trouble.push('Only ' + r.inTimePercent + ' % of the ' + (older ? 'answers came' : 'decisions were made') + ' within ' + LIMIT_MS / 1000 + ' seconds. The aim is ' + IN_TIME * 100 + ' %.')
    if (memory && memory.ok === false) trouble.push('The memory of the program grew from ' + Math.round(memory.firstThirdMB) + ' to ' + Math.round(memory.lastThirdMB) + ' MB.')
    return { ...r, ok: !trouble.length, complete: this.played >= this.wanted, trouble }
  }
}

/**
 * Plays until the time of the test is over or the signal comes. Whatever goes wrong is counted and play goes on, so that the report can say how often it happened.
 * Returns null, or, when the solver does not come back within a minute, the code of its problem.
 * step: { gameMs: how long each kind of game is played, saveMs: how often the numbers are saved, stillMs: after how long without an answer play has stood still }
 * o: { Session, solver, again() -> asks the solver whether it works, monitor, defaults, seed, signal, why(table, code) -> sentence, show(session, game), save() }
 */
async function endure(m, { gameMs, saveMs, stillMs }, o) {
  const { solver, signal } = o, kinds = Object.keys(TRIED), samples = [], take = (s) => samples.push(s), nap = (ms) => delay(ms, undefined, { signal })      // nap throws when the signal comes
  const held = new Map()                 // number of a table on hold -> { at: since when, n: how many actions it had }
  const pace = new Pace()                // of this computer, so it stays the same from game to game
  let game = null, session = null, opened = 0, todo = [], trial = null, answers = 0, actions = 0, saved = performance.now(), looked, moved, acted      // moved: the last answer of any kind. acted: the last action
  const fresh = () => { looked = moved = acted = performance.now() }, numbers = () => session.view().tables.map((t) => t.stats.decisions)

  /** The solver can be gone for a moment, for example while a virus scanner holds its file. */
  const works = async () => { for (let i = 0; i < 7; i++) { if (i) await nap(stillMs); if (solver.status().status === 'ready' || (await o.again())) return true } return false }
  /** kept: that game goes on. A new one has other cards every time. */
  const open = (kept = null) => {
    session = new o.Session({ solver, history: m.recorder(m.tables, game.index), pace }); o.show(session, game); answers = actions = 0; held.clear()
    session.start(kept ? kept.config : { ...o.defaults, ...game.config, tables: m.tables, speed: 'max', seed: o.seed + 1000 * game.n + ++opened }, kept)
  }
  /** Ends the game that is played. Returns what can go on: null for practice hands. */
  const close = () => { if (session.view().session.can.stop) session.stop(); const kept = session.saved(); return kept && JSON.parse(JSON.stringify(kept)) }

  // Does what a user could do. True when the tables obey: nothing is played while they must not.
  const still = async (number, solverToo = true) => {
    const before = number(); await nap(400)
    for (let i = 0; solverToo && solver.status().busy && i < 60; i++) await nap(50)      // a busy PC needs a moment to end the programs that were calculating
    return number() === before && !(solverToo && solver.status().busy)
  }
  const all = () => session.view().session.totals.decisions
  const TRY = {
    pause: async () => { session.pause(); const well = await still(all); session.resume(); return well },
    hold: async () => { const id = 1 + game.n % m.tables; session.hold(id); const well = await still(() => numbers()[id - 1], false); session.release(id); return well },
    emergency: async () => { session.emergency('the test of this PC'); const well = await still(all), kept = close(); session.reset(); open(kept); return well },
    save: async () => { const { hands } = session.view().session.totals, kept = close(), well = await still(all) && (kept !== null || !game.config.mode || !hands); open(kept); return well },
  }

  o.monitor.on('sample', take); fresh()
  try {
    while (m.played < m.wanted || trial) {
      if (!trial && (!game || m.played >= game.until)) {
        if (session) close()
        game = m.at(gameMs); todo = kinds.map((kind, i) => ({ kind, at: game.from + gameMs * (i + 1) / (kinds.length + 1) })).filter((x) => x.at >= m.played && x.at < game.until)
        if (!(await works())) return 'solver-' + solver.status().status
        open(); fresh()
      }
      await nap(100)
      // The clock goes on while the PC sleeps. That is no time in which tables have played.
      const now = performance.now(), gap = now - looked; looked = now
      if (gap > ASLEEP_MS) { m.breaks.push({ from: Date.now() - Math.round(gap), ms: Math.round(gap), why: 'The PC was asleep or did not react.' }); if (trial) trial.at += gap; fresh(); continue }
      const { session: { state, reason, totals }, tables } = session.view(), sum = totals.decisions + totals.late + totals.refused
      if (totals.decisions !== actions) { actions = totals.decisions; acted = now }
      if (sum !== answers) { answers = sum; moved = now }
      if (state === 'running' && now - acted < stillMs / 3) { m.played += gap; m.games[game.index].ms += gap }
      for (const t of tables) {
        const h = held.get(t.id), n = t.stats.decisions
        if (t.held && !h) { m.held++; m.note(o.why(t, t.held.code)); held.set(t.id, { at: now, n }) } else if (h && !t.held && n > h.n) { m.recovered++; held.delete(t.id) } else if (h && t.held && state === 'running' && now - h.at > stillMs / 3) { h.at = now; session.release(t.id) }
      }
      if (state === 'paused') {          // by the program itself: the solver is gone, a table could not be opened, or all of them are on hold
        const { code } = reason
        if (/^solver-|^ready-again$/.test(code)) { m.gone++; m.note(o.why(null, code)); if (!(await works())) return code }
        await nap(1000); session.resume(); fresh()
      } else if (now - moved > stillMs) {
        m.stoodStill++; m.note('Nothing was played for ' + many(Math.round((now - moved) / 1000), 'second') + '. The tables were started again.'); if (trial) { m.tried[trial.kind].not++; trial = null }
        open(close()); fresh()
      } else if (trial) {
        const over = now - trial.at > 6 * stillMs
        if (over || tables.every((t, i) => t.stats.decisions > trial.from[i])) { m.tried[trial.kind][trial.well && !over ? 'well' : 'not']++; if (over || !trial.well) m.note((over ? 'Not all tables went on: ' : 'Something was still played: ') + TRIED[trial.kind] + '.'); trial = null }
      } else if (todo.length && m.played >= todo[0].at && state === 'running' && !held.size) {
        const { kind } = todo.shift(), well = await TRY[kind]()
        trial = { kind, well, from: numbers(), at: performance.now() }; answers = actions = 0; fresh()
      }
      if (performance.now() - saved > saveMs) { saved = performance.now(); m.minute(samples.splice(0)); o.save() }
    }
    m.minute(samples)
    return null
  } catch (e) {
    if (signal.aborted) return null
    if (e instanceof UserError && /^solver-/.test(e.code)) return e.code
    throw e
  } finally {
    o.monitor.off('sample', take)
    if (session && session.view().session.can.stop) session.stop()
  }
}

module.exports = { Endurance, endure, GAMES, TRIED, HEAVIEST }
