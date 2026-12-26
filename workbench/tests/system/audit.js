'use strict'
// An independent check of what the simulator has written into its history files. Every hand is played once more with the separate rules of
// app/engine/hand-ledger.js. Everything around it is worked out here a second time, from the settings alone and without the code of the game:
// blinds and antes of each level, chips and button from hand to hand, positions, who had to act, which choices there were, who had the best hand,
// and that each action belongs to exactly one decision of the right table, hand and seat.
// node tests/system/audit.js <history folder or files> [--json]
const fs = require('node:fs'), path = require('node:path'), readline = require('node:readline')
const { HandLedger } = require('../../app/engine/hand-ledger.js')

const LIMIT_MS = 1500, SEATS = 8, EXAMPLES = 40, NOTES = 5000
const MEMORY = 20                        // so many hands of a table are remembered: a game can go on from a save that is a little older than its history
const CLOCK_MS = 1000                    // a computer corrects its clock now and then; smaller steps back are nobody's fault
const EARLY_MS = 5                       // so much earlier than it was told a timer of the app may end, so an answer can be too late a little before the limit
const OLD_CHIPS = 8000000                // with more chips at the table solver 5.39 is not asked any more
const STREETS = ['preflop', 'flop', 'turn', 'river'], BOARD = { preflop: 0, flop: 3, turn: 4, river: 5 }
const NAME = /^(\d{4}-\d\d-\d\d_\d{6}_[0-9a-f]{8})(?:-(\d{1,4}))?\.jsonl$/

/** Every kind of fault: what the long run counts it as, and what it means. */
const KINDS = Object.freeze({
  'id-twice': ['twice', 'a decision was written down twice'],
  'turn-twice': ['twice', 'two decisions for one turn'],
  'hand-twice': ['twice', 'a hand was played twice'],
  'no-table': ['table', 'a table that is not open'],
  'wrong-table': ['table', 'a decision that does not belong to this hand of this table'],
  'wrong-cards': ['table', 'a decision made with the cards of somebody else'],
  'wrong-player': ['table', 'decided by the solver for the user, or the other way round'],
  'after-hand': ['stale', 'a decision for a hand that was over'],
  'old-view': ['stale', 'a decision made for another board, pot or blinds than there were'],
  'not-playing': ['stale', 'played while the game or the table stood still'],
  'too-late': ['stale', 'played after the time limit'],
  'out-of-turn': ['illegal', 'an action of a player who did not have to act'],
  'illegal-action': ['illegal', 'an action that the rules do not allow'],
  'illegal-choice': ['illegal', 'the solver listed a choice that the rules do not allow'],
  'not-decided': ['confirm', 'an action that nobody decided'],
  'other-action': ['confirm', 'the table did something else than was decided'],
  'wrong-payment': ['chips', 'blinds, antes or bets were not paid as they should be'],
  'wrong-blinds': ['chips', 'blinds or antes do not follow from the settings'],
  'wrong-start': ['chips', 'a hand began with other chips or players than the hand before it left'],
  'wrong-button': ['chips', 'the dealer button or a position is wrong'],
  'wrong-result': ['chips', 'pot, rake, winners or chips after the hand are wrong'],
  'wrong-ranking': ['chips', 'the best hand did not win, or it has a wrong name'],
  'double-card': ['cards', 'a card was dealt twice, or it does not exist'],
  'wrong-board': ['cards', 'the cards on the table do not fit the course of the hand'],
  'not-finished': ['hands', 'a hand was written down although it was not over'],
  'hand-missing': ['hands', 'a hand is missing'],
  'wrong-tournament': ['hands', 'the end of a tournament does not fit its last hand'],
  'wrong-solver': ['solver', 'decided with another solver or another aim than the settings say'],
  'wrong-choice': ['solver', 'the action does not follow from the choices of the solver'],
  'wrong-opponents': ['solver', 'the opponents of the solver are not those of the hand'],
  'broken-line': ['file', 'a line cannot be read'],
  'bad-record': ['file', 'something is missing in a line'],
  'foreign-line': ['file', 'a line of another session'],
  'lost-lines': ['file', 'lines could not be saved'],
  'after-end': ['file', 'something was written after the end of the session'],
  'no-end': ['file', 'the end of the session is missing'],
  'wrong-time': ['file', 'a time that cannot be true'],
  'wrong-wait': ['file', 'the time of a decision, the number of its tries, or that less was calculated for it, does not fit what was noted before it'],
  'wrong-event': ['file', 'something happened that cannot have happened at this moment'],
  'wrong-totals': ['file', 'the numbers at the end of the session do not fit its lines'],
})
const CLASSES = [...new Set(Object.values(KINDS).map((k) => k[0]))]

// ---- the rules around a hand, written a second time

const RISING = [[50, 100, 10], [75, 150, 15], [100, 200, 25], [150, 300, 40], [200, 400, 50], [300, 600, 75], [400, 800, 100], [500, 1000, 125], [700, 1400, 175], [1000, 2000, 250], [1500, 3000, 400], [2000, 4000, 500], [3000, 6000, 750], [4000, 8000, 1000], [6000, 12000, 1500], [8000, 16000, 2000]]
const TURBO = [[50, 100], [100, 200], [150, 300], [250, 500], [400, 800], [600, 1200], [1000, 2000], [1500, 3000], [2500, 5000], [4000, 8000], [6000, 12000], [10000, 20000]]
const AROUND = { 2: ['BTN/SB', 'BB'], 3: ['BTN', 'SB', 'BB'], 4: ['BTN', 'SB', 'BB', 'UTG'], 5: ['BTN', 'SB', 'BB', 'UTG', 'CO'], 6: ['BTN', 'SB', 'BB', 'UTG', 'HJ', 'CO'], 7: ['BTN', 'SB', 'BB', 'UTG', 'UTG+1', 'HJ', 'CO'], 8: ['BTN', 'SB', 'BB', 'UTG', 'UTG+1', 'MP', 'HJ', 'CO'] }
const RANKING = ['a high card', 'a pair', 'two pair', 'three of a kind', 'a straight', 'a flush', 'a full house', 'four of a kind', 'a straight flush']

/** The levels of a game: { sb, bb, ante, hands }. The last one, and one without a number of hands, never ends. */
function levelsOf(c) {
  const level = ([sb, bb, each = Math.round(bb / 10)], hands) => ({ sb, bb, ante: c.ante === 'none' ? 0 : c.ante === 'big' ? bb : each, hands })
  if (c.mode === 'tournament' && c.blinds === 'own') return c.levels.map((l) => ({ ...l, ante: c.ante === 'none' ? 0 : l.ante }))
  const rows = c.mode !== 'tournament' || c.blinds === 'fixed' ? [[50, 100, 10]] : c.blinds === 'rising' ? RISING : TURBO
  return rows.map((row) => level(row, rows.length > 1 ? c.levelHands : Infinity))
}
/** The number of the level in which this hand of a game is played, counted from 0. */
function levelAt(levels, hand) {
  let i = 0
  for (let left = hand; i < levels.length - 1 && left > levels[i].hands; i++) left -= levels[i].hands
  return i
}
/** What everybody starts with, by seat. */
function startOf(c) {
  const bb = levelsOf(c)[0].bb
  return Array.from({ length: SEATS }, (_, seat) => seat < c.seats ? Math.round((c.stacks ? c.stacks[seat] : c.stackBB) * bb) : 0)
}
const isTournament = (c) => c.mode === 'tournament'
/** Is there more than one prize, so that chips and prizes are not the same? */
const forPrizes = (c) => isTournament(c) ? (c.payouts === 'own' ? c.prizes.length : c.payouts === 'winner' ? 1 : 2) > 1 : c.mode === 'practice' && Boolean(c.stage)
const nextSeat = (from, chips) => { for (let i = 1; i <= SEATS; i++) if (chips[(from + i) % SEATS] > 0) return (from + i) % SEATS; return -1 }

/** The best five of seven cards as a number that can be compared: the kind of hand times 13^5, then the ranks that decide. */
function strength(cards) {
  const count = new Array(13).fill(0), suits = [[], [], [], []]
  for (const c of cards) { count[c >> 2]++; suits[c & 3].push(c >> 2) }
  const down = (list) => [...list].sort((a, b) => b - a), ranks = down(count.keys()).filter((r) => count[r]), of = (n) => ranks.filter((r) => count[r] >= n)
  const top = (list) => { const has = (r) => list.includes(r < 0 ? 12 : r); for (let high = 12; high > 2; high--) if ([0, 1, 2, 3, 4].every((k) => has(high - k))) return high; return -1 }
  const value = (kind, ...decide) => decide.concat(0, 0, 0, 0, 0).slice(0, 5).reduce((a, r) => a * 13 + r, kind), rest = (n, ...used) => ranks.filter((r) => !used.includes(r)).slice(0, n)
  const flush = suits.find((s) => s.length > 4), [three] = of(3), pairs = of(2).filter((r) => r !== three)
  if (flush && top(flush) >= 0) return value(8, top(flush))
  if (of(4).length) return value(7, of(4)[0], ...rest(1, of(4)[0]))
  if (three !== undefined && pairs.length) return value(6, three, pairs[0])
  if (flush) return value(5, ...down(flush).slice(0, 5))
  if (top(ranks) >= 0) return value(4, top(ranks))
  if (three !== undefined) return value(3, three, ...rest(2, three))
  if (pairs.length > 1) return value(2, pairs[0], pairs[1], ...rest(1, pairs[0], pairs[1]))
  return pairs.length ? value(1, pairs[0], ...rest(3, pairs[0])) : value(0, ...rest(5))
}
const kindOf = (value) => RANKING[Math.floor(value / 13 ** 5)]

// ---- times

/**
 * How long decisions took: how many in each whole millisecond, the exact sum and the longest. Small also after a million of them.
 * Until 26 December 2026 the app wrote down only how long the last try of a decision took. old: how many such times are among these. longer: how many of those decisions took longer than the limit all the
 * same, because answers that came too late were noted before them. How long they really took is not known.
 */
class Times {
  constructor(saved = null) { this.steps = new Map(saved ? saved.steps : []); for (const k of ['count', 'sum', 'max', 'old', 'longer']) this[k] = saved?.[k] || 0 }
  add(ms, { old = false, longer = false } = {}) { const step = Math.max(0, Math.round(ms)); this.steps.set(step, (this.steps.get(step) || 0) + 1); this.count++; this.sum += ms; this.max = Math.max(this.max, ms); if (old) this.old++; if (longer) this.longer++ }
  join(other) { for (const [step, n] of other.steps) this.steps.set(step, (this.steps.get(step) || 0) + n); for (const k of ['count', 'sum', 'old', 'longer']) this[k] += other[k]; this.max = Math.max(this.max, other.max); return this }
  /** The time within which this share of all decisions was made. */
  within(share) {
    let left = Math.max(1, Math.ceil(this.count * share))
    for (const [step, n] of [...this.steps].sort((a, b) => a[0] - b[0])) if ((left -= n) <= 0) return step
    return null
  }
  above(ms) { let n = 0; for (const [step, k] of this.steps) if (step > ms) n += k; return n }
  view() { return { count: this.count, average: this.count ? Math.round(this.sum / this.count * 10) / 10 : null, median: this.within(0.5), p95: this.within(0.95), p99: this.within(0.99), max: this.count ? Math.round(this.max * 10) / 10 : null, over: this.above(LIMIT_MS) + this.longer, ...(this.old ? { lastTryOnly: this.old } : {}) } }
  toJSON() { return { steps: [...this.steps].sort((a, b) => a[0] - b[0]), count: this.count, sum: this.sum, max: this.max, ...(this.old ? { old: this.old, longer: this.longer } : {}) } }
}

/** Adds the numbers of one plain object to another, also deeper inside. */
function add(to, from) {
  for (const [k, v] of Object.entries(from)) { if (typeof v === 'number') to[k] = (to[k] || 0) + v; else if (v && typeof v === 'object') add(to[k] ||= {}, v) }
  return to
}

// ---- one session

const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]), sum = (list) => list.reduce((a, b) => a + b, 0)
const isCount = (x) => Number.isSafeInteger(x) && x >= 0, isCard = (c) => isCount(c) && c < 52, isList = Array.isArray
const wellFormed = {
  decision: (d) => [d.id, d.table, d.hand, d.seat, d.pot, d.bb, d.amount, d.paid].every(isCount) && [d.cards, d.board, d.choices].every(isList) && STREETS.includes(d.street) && typeof d.type === 'string' && (d.ms === null || Number.isFinite(d.ms)) && (d.ms === null || d.tries === undefined || (isCount(d.tries) && Number.isFinite(d.lastMs))) && (d.less === undefined || [1, 2].includes(d.less)) && Number.isFinite(d.time),
  hand: (h) => [h.table, h.hand, h.sb, h.bb, h.ante, h.straddle, h.dealer, h.pot, h.rake].every(isCount) && [h.board, h.players, h.actions, h.winners].every(isList) && h.players.length > 1 && h.players.every((p) => [p.seat, p.before, p.ante, p.blind, p.stack].every(isCount) && p.seat < SEATS && isList(p.cards)) &&
    h.actions.every((a) => [a.seat, a.amount, a.paid].every(isCount) && STREETS.includes(a.street)) && h.winners.every((w) => [w.seat, w.amount].every(isCount)) && [h.startedAt, h.endedAt].every(Number.isFinite) && typeof h.text === 'string',
  event: (e) => typeof e.code === 'string' && Number.isFinite(e.time),
  end: (e) => e.totals && e.decisionTimes && Number.isFinite(e.playedMs) && Number.isFinite(e.time),
}
/** The seats of a hand in the order of their positions, the dealer first. */
const around = (L, dealer) => L.participants.map((_, i, all) => all[(all.indexOf(dealer) + i) % all.length])
/** Where decision and action of the table differ, in words. */
const differs = (d, a) => ['seat', 'street', 'position', 'type', 'amount', 'paid', 'allIn', 'ms'].filter((k) => d[k] !== a[k])

/** What the lines have said since a table began to wait for its decision: answers that could not be used, the first and the last of them, how often play stood still meanwhile, and how long. */
const NO_WAIT = Object.freeze({ late: 0, refused: 0, first: null, last: null, stops: 0, stood: 0 })

class SessionAudit {
  #line = 0; #part = 0; #ids = new Set(); #tables = new Map(); #before; #torn; #halted = null; #haltedAt = 0; #end = null; #last = null
  #passed = [{ time: -Infinity }, { time: -Infinity }]; #doubt = null; #steps = 0      // the two lines before this one, a line whose time may be wrong, how often the clock was set

  /** before: `tables` of the result of the session whose saved game goes on here. torn: it ended together with the whole computer, so its last lines may never have reached the disk, although the save did. */
  constructor({ before = null, torn = false } = {}) {
    this.#before = before; this.#torn = torn
    this.head = null; this.times = new Times(); this.faults = []; this.found = {}; this.notes = []      // notes: what the app itself has noted, except finished tournaments
    this.counts = { hands: 0, decisions: 0, actions: 0, tournaments: 0, late: 0, refused: 0, retries: 0, held: 0, lost: 0, never: 0, events: {}, cut: { hands: 0, decisions: 0 } }      // never: decisions that did not come any more after answers that were too late
    this.waits = { slow: [], never: [] }                             // which decisions took longer than the limit or never came, and from when to when their tables waited: the first ones. times and counts have them all
    this.seen = { mode: {}, players: {}, depth: {}, level: {}, ante: {}, street: {}, position: {}, action: {}, solver: {}, method: {}, style: {}, aim: {}, close: 0, learned: 0, adapted: 0, lighter: 0, straddle: 0, rake: 0, showdown: 0, sidePot: 0, split: 0, allIn: 0, withoutAction: 0 }
  }

  #fault(kind, x, text) {
    this.found[kind] = (this.found[kind] || 0) + 1
    if (this.faults.length < EXAMPLES) this.faults.push({ kind, line: this.#line, part: this.#part, table: x?.table ?? null, hand: x?.hand ?? null, text: String(text).slice(0, 300) })
  }
  #count(group, key, n = 1) { this.seen[group][key] = (this.seen[group][key] || 0) + n }

  /** One line of a file, without its line feed. */
  line(text) {
    this.#line++
    let x = null
    try { x = JSON.parse(text) } catch { /* told below */ }
    if (!x || typeof x !== 'object') return this.#fault('broken-line', null, 'line ' + this.#line + ': ' + text.slice(0, 120))
    if (this.#end) return this.#fault('after-end', x, x.kind)
    if (x.kind === 'session') return this.#begin(x)
    if (!this.head) return this.#fault('bad-record', x, 'the file does not begin with its session')
    if (x.kind === 'note') return /missing/.test(x.text) ? this.#fault('lost-lines', null, x.text) : undefined
    if (!Object.hasOwn(wellFormed, x.kind)) return this.#fault('bad-record', x, 'unknown kind of line: ' + x.kind)
    if (!wellFormed[x.kind](x)) return this.#fault('bad-record', x, x.kind + ': ' + text.slice(0, 200))
    if (x.session !== undefined && (x.session !== this.head.id || x.source !== 'simulator')) this.#fault('foreign-line', x, x.source + ' ' + x.session)
    this.#clock(x)
    return this[x.kind](x)
  }

  #begin(x) {
    this.#part = x.part; this.#line = 1
    if (this.head) { if (x.id !== this.head.id || JSON.stringify(x.config) !== JSON.stringify(this.head.config)) this.#fault('foreign-line', null, 'part ' + x.part + ' belongs to another session'); return }
    if (x.less !== undefined && !(isList(x.less) && x.less.length === 2 && x.less.every((n) => isCount(n) && n <= 2) && x.less.some(Boolean))) this.#fault('bad-record', null, 'less: ' + JSON.stringify(x.less))
    this.slow = x.less !== undefined                                  // an answer was too late before, in this game or in an earlier one on the same computer
    this.head = x; const c = this.config = x.config; this.levels = levelsOf(c); this.start = startOf(c)
    if (x.part !== 1) this.#fault('lost-lines', null, 'the first file of the session is missing')
    for (let id = 1; id <= c.tables; id++) {
      // left: chips after the last finished hand. game: its number in the tournament, null when it is not known. again: a finished game goes on here, so its last hands may come again.
      const old = this.#before?.[id - 1], fresh = { hand: 0, left: null, dealer: -1, game: 0, level: 0, over: false, told: true, log: [], open: null }
      this.#tables.set(id, { id, ...(old ? structuredClone(old) : fresh), again: Boolean(x.from), known: Boolean(old) || !x.from, news: null, held: false, renewed: false, lastId: 0, endedAt: -Infinity, list: null, stray: null, ...NO_WAIT, since: x.startedAt, still: null })
    }
  }

  /**
   * The times of the lines never run backwards. When only one line does, its time is wrong, or that of the line before it was too late. When all
   * that follow do too, somebody has set the clock of the computer: then nothing is said about the hands of that moment.
   */
  #clock(x) {
    if (this.config.you) return                                     // what happened in a hand of the user is told after the hand
    const now = { time: x.kind === 'hand' ? x.endedAt : x.time, line: this.#line, x }, wrong = (l) => this.#fault('wrong-time', l.x, 'line ' + l.line + ' has the time ' + l.time + ', the lines around it ' + now.time)
    let [older, last] = this.#passed
    if (this.#doubt) {
      const doubt = this.#doubt; this.#doubt = null
      if (now.time >= last.time - CLOCK_MS) wrong(doubt); else { last = doubt; this.#steps++; for (const t of this.#tables.values()) { t.endedAt = t.since = -Infinity; if (t.list) t.list.clock = false } }
    } else if (now.time < last.time - CLOCK_MS) {
      if (now.time < older.time - CLOCK_MS) { this.#doubt = now; return }
      wrong(last); last = older
    }
    this.#passed = [last, now]
  }

  // ---- how long the tables had to wait

  /** Play stands still at this table, or goes on. Then the clock of its next decision does the same. */
  #stands(t, time) {
    const still = Boolean(this.#halted || t.held)
    if (still && t.still === null) { t.still = time; t.stops++ } else if (!still && t.still !== null) { t.stood += time - t.still; t.still = null }
  }

  /** The table begins to wait for its next decision: nothing was noted for that one yet. */
  #anew(t, time) { const stands = t.still !== null; Object.assign(t, NO_WAIT, { since: time, still: stands ? time : null, stops: stands ? 1 : 0 }) }

  #waits(list, x) { if (list.length < NOTES) list.push(x) }

  /** Does the time of a decision fit what the app has noted since the action before it? In a game of the user this can only be said of a whole hand, because its decisions are written down when it is over. */
  #waited(t, d) {
    const old = d.tries === undefined, last = old ? d.ms : d.lastMs, mine = Boolean(this.config.you), { late, first } = t, bad = late + t.refused, longer = old && !mine && late > 0, least = late * (LIMIT_MS - EARLY_MS) + last
    if (!(last >= 0 && last <= LIMIT_MS)) this.#fault('too-late', d, last + ' ms')
    this.times.add(d.ms, { old, longer })
    if (longer || Math.round(d.ms) > LIMIT_MS) this.#waits(this.waits.slow, { table: t.id, hand: d.hand, from: Math.min(first ?? Infinity, d.time - Math.round(d.ms)), to: d.time, ms: Math.round((longer ? least : d.ms) * 10) / 10, tries: old ? bad + 1 : d.tries, ...(longer ? { atLeast: true } : {}) })
    if (old) return
    // With one try and without a pause it is the time of that try. Otherwise the table cannot have waited longer than since the action before, without the time in which play stood still.
    const most = mine ? Infinity : bad || t.stops ? this.#doubt ? Infinity : d.time - t.since - t.stood + CLOCK_MS : last, tries = mine ? d.tries : bad + 1
    if (d.tries !== tries || d.tries < 1) this.#fault('wrong-wait', d, d.tries + ' tries instead of ' + tries)
    else if (d.ms < (mine ? last : least) - 0.001 || d.ms > most + 0.001) this.#fault('wrong-wait', d, d.ms + ' ms with ' + d.tries + ' tries, the last one ' + last + ' ms' + (bad || t.stops ? '; ' + (d.time - t.since) + ' ms since the action before, ' + t.stood + ' of them on hold or paused' : ''))
  }

  /** The hand is broken off, or the game is over, while a table waits: after an answer that was too late this decision took longer than the limit and never came. */
  #never(t, time) {
    if (t.late && !this.config.you) { this.counts.never++; this.#waits(this.waits.never, { table: t.id, hand: t.list ? t.list.hand : t.hand + 1, from: t.first, to: t.last, late: t.late, refused: t.refused, ms: t.late * LIMIT_MS, atLeast: true }) }
    this.#anew(t, time)
  }

  // ---- lines

  event(e) {
    const { events } = this.counts, group = e.code.split(':')[0], t = this.#tables.get(e.table)
    events[e.code] = (events[e.code] || 0) + 1
    if (e.code !== 'tournament' && this.notes.length < NOTES) this.notes.push({ time: e.time, code: e.code, ...(e.table === undefined ? {} : { table: e.table }) })
    if (group === 'late' || group === 'refused') this.counts[group]++
    if (e.table !== undefined && !t) return this.#fault('no-table', e, 'table ' + e.table)
    if (t && (group === 'late' || group === 'refused')) { t[group]++; this.slow = true; t.first ??= e.time - (group === 'late' ? LIMIT_MS : 0); t.last = e.time }
    // a pause needs a game that plays, Resume a pause, "Try again" a table on hold
    const odd = { paused: this.#halted, resumed: this.#halted !== 'paused', held: t?.held || this.#halted === 'stopped', released: !t?.held || this.#halted === 'stopped', stopped: this.#halted === 'stopped', emergency: this.#halted === 'stopped' }[group]
    if (odd) this.#fault('wrong-event', e, e.code + ' while the ' + (this.#halted ? 'game was ' + this.#halted : 'game played') + (t ? ', table ' + t.id + (t.held ? ' on hold' : ' not on hold') : ''))
    if (!this.#halted) this.#haltedAt = e.time
    if (group === 'paused') this.#halted = 'paused'; else if (e.code === 'resumed') this.#halted = null; else if (e.code === 'stopped' || e.code === 'emergency') this.#halted = 'stopped'
    // too many chips for any solver at a table of a cash game: it begins again, with a new hand and the stacks of the beginning
    if (e.code === 'chips') { if (this.config.mode !== 'cash' || t.list) this.#fault('wrong-event', e, 'the table began again ' + (t.list ? 'in the middle of hand ' + t.list.hand : 'in a game that is no cash game')); t.renewed = true }
    if (group === 'held') { this.counts.held++; t.held = true; t.heldAt = e.time; if (e.code === 'held:sync' || e.code === 'held:internal') { t.renewed = true; this.#never(t, e.time) } } else if (e.code === 'released') t.held = false
    for (const x of t ? [t] : this.#tables.values()) this.#stands(x, e.time)
    if (e.code === 'tournament') {
      this.counts.tournaments++
      // A game that goes on from a save may be a little older than its history. Then only the next hand says which tournament has ended here.
      const wrong = t.again ? null : this.#notWon(t, e.text); if (t.again) t.news = e.text
      if (wrong) this.#fault('wrong-tournament', { table: t.id, hand: t.hand }, wrong)
      t.told = true
    }
    return undefined
  }

  /** A hand in which the user plays is written down when it is over, so a pause that was pressed at its end can stand before it. */
  #earlier(time, halt) { return this.config.you && time <= halt }

  decision(d) {
    const t = this.#tables.get(d.table)
    this.counts.decisions++; this.#last = d
    if (this.#ids.has(d.id)) return this.#fault('id-twice', d, 'decision ' + d.id)
    this.#ids.add(d.id)
    if (!t) return this.#fault('no-table', d, 'table ' + d.table)
    if (d.id < t.lastId) this.#fault('wrong-table', d, 'decision ' + d.id + ' is older than ' + t.lastId + ', which this table had before')
    t.lastId = Math.max(t.lastId, d.id)
    if (d.less) { this.seen.lighter++; if (!this.slow) this.#fault('wrong-wait', d, 'less was calculated, but no answer was too late before') }
    if ((this.#halted && !this.#earlier(d.time, this.#haltedAt)) || (t.held && !this.#earlier(d.time, t.heldAt))) this.#fault('not-playing', d, 'the ' + (this.#halted ? 'game was ' + this.#halted : 'table was on hold'))
    if (d.ms !== null) this.#waited(t, d); else if (d.by !== 'you') this.#fault('bad-record', d, 'a decision without a time')
    if (!this.config.you) this.#anew(t, d.time)
    this.#settle(t, d.hand)
    const now = t.list ? t.list.hand : t.again ? d.hand : t.hand + 1
    if (d.hand < now) return this.#fault('after-hand', d, 'hand ' + (t.list ? now + ' is being played' : t.hand + ' is over'))
    if (d.hand > now) t.stray = d; else (t.list ||= { hand: now, all: [], clock: !this.#doubt }).all.push(d)
    return undefined
  }

  /** The decisions of a hand of the user are told when it is over: together they had as many tries as were noted meanwhile. */
  #ofHand(t, h, all) {
    const bad = t.late + t.refused, old = all.some((d) => d.tries === undefined), tries = sum(all.map((d) => d.tries - 1))
    if (!old && tries !== bad) this.#fault('wrong-wait', h, tries + ' answers were not used, noted were ' + bad)
    if (old && t.late) { this.times.longer++; this.#waits(this.waits.slow, { table: t.id, hand: h.hand, from: t.first, to: t.last, ms: LIMIT_MS, tries: null, atLeast: true }) }      // which decision, and whether it was only one, is not known
    this.#anew(t, h.endedAt)
  }

  /** A decision for a later hand than the one that is played waits for the next line of its table: either it came from another table, or the end of the hand is missing. */
  #settle(t, hand) {
    const { stray } = t; t.stray = null
    if (!stray) return
    if (hand === (t.list ? t.list.hand : t.hand + 1)) { this.#fault('wrong-table', stray, 'the table was playing hand ' + hand); return }
    if (t.list) { if (!t.renewed) this.#fault('hand-missing', stray, 'hand ' + t.list.hand + ' was never finished'); this.#cut(t) }
    t.list = { hand: stray.hand, all: [stray], clock: !this.#doubt }
  }

  hand(h) {
    const t = this.#tables.get(h.table)
    this.counts.hands++
    if (!t) return this.#fault('no-table', h, 'table ' + h.table)
    if (this.#halted === 'stopped' && !this.#earlier(h.endedAt, this.#haltedAt)) this.#fault('not-playing', h, 'the game was stopped')
    this.#settle(t, h.hand)
    const list = t.list?.hand === h.hand ? t.list : { all: [], clock: true }
    if (this.config.you) this.#ofHand(t, h, list.all.filter((d) => d.ms !== null)); else if (!t.late && !t.refused) this.#anew(t, h.endedAt)
    if (t.list && t.list !== list) this.#fault('hand-missing', h, 'hand ' + t.list.hand + ' was never finished')
    t.list = null
    if (this.#doubt) list.clock = false
    this.#follows(t, h, h.players.map((p) => [p.seat, ...p.cards]))
    try { this.#replay(t, h, list) } catch (e) { this.#fault(e.kind || 'bad-record', h, e.message) }
    // what the next hand of this table has to fit to, even when something was wrong with this one
    const chips = this.#by(h, (p) => p.stack)
    t.log.push({ hand: h.hand, dealer: h.dealer, before: this.#by(h, (p) => p.before), cards: h.players.map((p) => [p.seat, ...p.cards]), stacks: chips, game: t.game, level: t.level }); if (t.log.length > MEMORY) t.log.shift()
    Object.assign(t, { hand: h.hand, left: chips, dealer: h.dealer, again: false, known: true, renewed: false, open: null, endedAt: h.endedAt, over: isTournament(this.config) && chips.filter((x) => x > 0).length < 2, told: false })
    return undefined
  }

  end(e) {
    this.#end = e
    const { counts: n, times } = this
    const holds = (n.events['held:too-slow'] || 0) + (n.events['held:solver'] || 0), wrong = []
    const is = (name, told, found) => { if (told !== found) wrong.push(name + ' ' + told + ' instead of ' + found) }
    n.retries = e.totals.retries
    for (const k of ['hands', 'late', 'refused', 'tournaments']) is(k, e.totals[k], n[k])
    is('decisions', this.config.you ? Math.min(e.totals.decisions, n.decisions) : e.totals.decisions, n.decisions)      // those of a hand of the user that was stopped are counted, but not told
    is('confirmed', e.totals.confirmed, e.totals.decisions); is('retries', e.totals.retries, n.late + n.refused - holds)
    is('times', e.decisionTimes.count, times.count); if (e.decisionTimes.late === undefined) is('over', e.decisionTimes.over, n.late); else { is('over', e.decisionTimes.over, times.above(LIMIT_MS)); is('late answers', e.decisionTimes.late, n.late) }      // until 26 December 2026 the late answers were counted there
    is('p50', e.decisionTimes.p50, times.within(0.5)); is('p95', e.decisionTimes.p95, times.within(0.95)); is('max', e.decisionTimes.max ?? 0, times.max)
    if (e.decisionTimes.lighter !== undefined) is('decisions with less calculation', this.config.you ? Math.min(e.decisionTimes.lighter, this.seen.lighter) : e.decisionTimes.lighter, this.seen.lighter)
    if (!this.head.from && e.audited && ![...this.#tables.values()].some((t) => t.renewed)) { is('audited hands', e.audited.hands, n.hands); is('audited showdowns', e.audited.showdowns, this.seen.showdown) }
    if (wrong.length) this.#fault('wrong-totals', null, wrong.join('; '))
    if (!this.#halted) this.#fault('wrong-totals', null, 'the session ended without having been stopped')
    if (!this.#steps && (e.playedMs < 0 || e.playedMs > e.time - this.head.startedAt + 1000)) this.#fault('wrong-time', null, 'played ' + e.playedMs + ' ms in ' + (e.time - this.head.startedAt))
  }

  // ---- one hand

  #by(h, f) { const out = new Array(SEATS).fill(0); for (const p of h.players) out[p.seat] = f(p); return out }

  /** The news that somebody has won a tournament: null when only that player has chips, else what is wrong with it. */
  #notWon(t, text) {
    const left = (t.left || []).flatMap((x, i) => x > 0 ? i : []), [, seat] = /^Seat (\d) /.exec(text) || []
    return t.left && (left.length !== 1 || (seat !== undefined && Number(seat) - 1 !== left[0])) ? text + '; players with chips: ' + (left.map((i) => i + 1).join(', ') || 'none') : null
  }

  /** Does this hand begin with what the hand before it has left? */
  #fits(t, h) {
    const want = this.#expected(t), l = want.game === null ? h : this.levels[levelAt(this.levels, want.game)]
    return Boolean(h.players) && !(t.news && this.#notWon(t, t.news)) && (!want.chips || same(this.#by(h, (p) => p.before), want.chips)) && (want.dealer === null || h.dealer === want.dealer) && h.sb === l.sb && h.bb === l.bb && h.ante === l.ante
  }

  /** Is this the hand that had to come now? When a saved game goes on, the table is first put back to what it was before this hand. */
  #follows(t, h, cards) {
    const old = t.again ? t.open?.hand === h.hand ? t.open : t.log.find((x) => x.hand === h.hand) : null, torn = t.again && this.#torn, gone = t.again && t.known ? Math.max(0, h.hand - t.hand - 1) : 0
    const other = Boolean(old) && cards.some(([seat, ...two]) => { const was = old.cards.find((x) => x[0] === seat); return was && !same(was.slice(1), two) })
    if (h.hand !== t.hand + 1) {
      if (!t.again || (gone && !torn)) this.#fault(h.hand > t.hand ? 'hand-missing' : 'hand-twice', h, 'the hand before was ' + t.hand)
      if (t.again) {
        const before = t.log.find((x) => x.hand === h.hand - 1), first = h.hand === 1 ? { stacks: null, dealer: -1, game: 0, level: 0 } : null, { stacks = null, dealer = -1, game = null, level = 0 } = before || first || {}
        Object.assign(t, { left: stacks, dealer, game, level, known: Boolean(before || first), told: true, log: t.log.filter((x) => x.hand < h.hand) }); t.over = isTournament(this.config) && stacks !== null && stacks.filter((x) => x > 0).length < 2      // what was played after the save never happened for the games that follow
      }
    }
    if (torn) {
      // The save may be younger than all that is left of the history. A hand that does not go on from there says so, and nothing more can be said about it.
      if (gone || other || !this.#fits(t, h)) { this.counts.lost += h.players ? Math.max(1, gone) : gone; Object.assign(t, { left: null, dealer: -1, game: null, level: 0, known: false, over: false, told: true, news: null, log: [] }); return }
      t.told = true
    }
    if (t.news) { const wrong = this.#notWon(t, t.news); t.news = null; if (wrong) this.#fault('wrong-tournament', h, wrong) }
    // A hand that a stop has cut off, or that was played after the last save, is dealt again with the same cards.
    if (other) this.#fault('wrong-start', h, 'other cards than before the game was continued')
    if (t.over && !t.told && h.players) this.#fault('wrong-tournament', h, 'nothing was said about the end of the last tournament')
  }

  /** { chips, dealer, game } a hand must begin with, as far as it is known. */
  #expected(t) {
    const c = this.config, fresh = { chips: this.start, dealer: nextSeat(-1, this.start), game: 1, level: 0 }
    if (t.renewed) return fresh
    if (!t.known) return { chips: null, dealer: null, game: null, level: null }
    if (!t.left) return fresh
    if (isTournament(c)) return t.over ? fresh : { chips: t.left, dealer: nextSeat(t.dealer, t.left), game: t.game === null ? null : t.game + 1, level: t.level }
    const chips = c.mode === 'practice' ? this.start : t.left.map((x, i) => x === 0 || (c.refill === 'always' && x < this.start[i]) ? this.start[i] : x)
    return { chips, dealer: nextSeat(t.dealer, chips), game: null, level: 0 }
  }

  /** Throws only when the hand cannot be followed any further. */
  #replay(t, h, list) {
    const c = this.config, want = this.#expected(t), before = this.#by(h, (p) => p.before), at = new Map(h.players.map((p) => [p.seat, p])), stop = (kind, text) => { throw Object.assign(new Error(text), { kind }) }
    // the level: known from the number of the hand, or, when a saved game goes on that nobody has seen before, at least one of the plan
    let level = want.game === null ? this.levels.findIndex((l, i) => i >= (want.level || 0) && l.sb === h.sb && l.bb === h.bb && l.ante === h.ante) : levelAt(this.levels, want.game)
    if (level < 0) { this.#fault('wrong-blinds', h, 'no level with ' + [h.sb, h.bb, h.ante].join('/')); level = 0 }
    const { sb, bb, ante } = this.levels[level]
    if (h.sb !== sb || h.bb !== bb || h.ante !== ante || h.anteType !== c.ante || h.mode !== c.mode) this.#fault('wrong-blinds', h, [h.mode, h.sb, h.bb, h.ante, h.anteType].join('/') + ' instead of ' + [c.mode, sb, bb, ante, c.ante].join('/') + (want.game ? ' in hand ' + want.game + ' of the game' : ''))
    Object.assign(t, { game: want.game, level })
    if (want.chips && !same(before, want.chips)) this.#fault('wrong-start', h, 'began with ' + before + ' instead of ' + want.chips)
    if (want.dealer !== null && h.dealer !== want.dealer) this.#fault('wrong-button', h, 'dealer in seat ' + (h.dealer + 1) + ' instead of ' + (want.dealer + 1))
    if ((h.you ?? null) !== (c.you ? 0 : null)) this.#fault('wrong-player', h, 'the seat of the user is ' + h.you)
    const cards = [...h.players.flatMap((p) => p.cards), ...h.board]
    if (!h.players.every((p) => p.cards.length === 2) || !cards.every(isCard) || new Set(cards).size !== cards.length) stop('double-card', cards.join(' '))

    const L = this.#ledger(h, before, stop), order = around(L, h.dealer)
    for (const [i, seat] of order.entries()) if (at.get(seat).position !== AROUND[order.length][i]) this.#fault('wrong-button', h, 'seat ' + (seat + 1) + ' is ' + at.get(seat).position + ' instead of ' + AROUND[order.length][i])
    if (h.players.some((p) => p.ante !== L.p[p.seat].antePaid || p.blind !== L.p[p.seat].bet) || h.straddle !== (L.straddleSeat >= 0 ? L.straddleAmount : 0)) stop('wrong-payment', 'blinds and antes ' + h.players.map((p) => p.ante + '+' + p.blind) + ', straddle ' + h.straddle)
    this.#play(L, h, h.actions, list, at, (n) => h.board.slice(0, n), stop)
    if (L.status === 'awaiting-board') { try { L.dealBoard(h.board.slice(L.board.length)) } catch (e) { stop('wrong-board', e.message) } }
    if (L.status !== 'complete' && L.status !== 'showdown') stop('not-finished', L.status + ', board ' + h.board)
    if (!same(L.board, h.board)) stop('wrong-board', h.board + ' instead of ' + L.board)
    this.#result(L, h, at)
    if (list.clock && (h.startedAt > h.endedAt + CLOCK_MS || t.endedAt > h.startedAt + CLOCK_MS)) this.#fault('wrong-time', h, 'from ' + h.startedAt + ' to ' + h.endedAt + ', the hand before until ' + t.endedAt)
    this.#look(L, h, before, level)
  }

  #ledger(h, before, stop) {
    const c = this.config, cash = c.mode === 'cash'
    try {
      return new HandLedger({ seats: SEATS, button: h.dealer, stacks: before, sb: h.sb, bb: h.bb, ante: h.ante, anteType: c.ante === 'big' ? 'big-blind' : 'individual', straddle: cash && c.straddle ? { amount: 2 * h.bb } : undefined,
        rake: cash && c.rake ? { percent: c.rake, cap: Math.round((c.rakeCap || 0) * h.bb) } : undefined })
    } catch (e) { return stop('wrong-start', e.message) }
  }

  /** All actions of a hand, each with its decision. */
  #play(L, h, actions, list, at, board, stop) {
    const all = list.all.slice(); let last = null
    for (const a of actions) {
      while (L.status === 'awaiting-board' && BOARD[a.street] > L.board.length) { const n = L.board.length || 2; try { L.dealBoard(board(n + 1).slice(L.board.length)) } catch (e) { stop('wrong-board', e.message) } }
      if (L.status !== 'betting' || L.streetName !== a.street) stop('out-of-turn', a.type + ' on the ' + a.street + ' of seat ' + (a.seat + 1) + ', but the table was at ' + L.status + ' on the ' + L.streetName)
      const d = this.#decided(h, a, all, last)
      if (d) { this.#view(L, h, a, d, at, board); last = d }
      if (a.seat !== L.actor) stop('out-of-turn', 'seat ' + (a.seat + 1) + ' instead of ' + (L.actor + 1))
      let e
      try { e = L.apply({ seat: a.seat, type: a.type, amount: a.amount }) } catch (error) { stop('illegal-action', a.type + ' ' + a.amount + ' on the ' + a.street + ' of seat ' + (a.seat + 1) + ': ' + error.message) }
      if (e.amount !== a.paid || (e.allIn === true) !== a.allIn || (a.type !== 'raise' && a.amount !== 0)) stop('wrong-payment', a.type + ' paid ' + a.paid + ' instead of ' + e.amount + ', all-in ' + a.allIn)
      this.counts.actions++; this.#count('action', a.allIn ? 'all-in' : a.type); this.#count('street', a.street); this.#count('position', a.position)
    }
    for (const d of all) this.#extra(h, d, last)
    if (!list.clock || h.startedAt === undefined) return
    for (const d of list.all) if (d.time < h.startedAt - CLOCK_MS || d.time > h.endedAt + CLOCK_MS) { this.#fault('wrong-time', d, 'decided at ' + d.time + ', the hand went from ' + h.startedAt + ' to ' + h.endedAt); return }
  }

  /** The decision for this action. What stands before it in the list and belongs to no action is told. */
  #decided(h, a, all, last) {
    const fits = all.findIndex((d) => !differs(d, a).length)
    if (fits < 0 || (fits > 0 && a.ms === null && differs(all[0], a).length < 3)) {
      const [d] = all, wrong = d ? differs(d, a) : []
      if (!d || wrong.length > 2 || (wrong.includes('ms') && wrong.length > 1)) { this.#fault('not-decided', h, a.type + ' ' + a.amount + ' on the ' + a.street + ' of seat ' + (a.seat + 1)); return null }
      this.#fault('other-action', d, wrong.map((k) => k + ' ' + a[k] + ' instead of ' + d[k]).join(', ')); return all.shift()
    }
    for (const d of all.splice(0, fits)) this.#extra(h, d, last)
    return all.shift()
  }

  #extra(h, d, last) {
    const again = last && d.seat === last.seat && d.street === last.street && d.pot === last.pot
    this.#fault(again ? 'turn-twice' : 'wrong-table', d, d.type + ' ' + d.amount + ' on the ' + d.street + ' of seat ' + (d.seat + 1) + (again ? ' was decided a second time' : ' is no action of hand ' + h.hand))
  }

  /** Was the decision made for exactly this moment of the hand, and with a choice the player had? */
  #view(L, h, a, d, at, board) {
    const c = this.config, mine = c.you && a.seat === 0, l = L.legal(a.seat), seen = board(BOARD[a.street])
    if (!same(d.cards, at.get(a.seat)?.cards || d.cards)) this.#fault('wrong-cards', d, d.cards + ' instead of ' + at.get(a.seat).cards)
    if (!same(d.board, seen) || d.pot !== L.pot || d.bb !== h.bb) this.#fault('old-view', d, 'board ' + d.board + ', pot ' + d.pot + ', bb ' + d.bb + ' instead of ' + seen + ', ' + L.pot + ', ' + h.bb)
    if (d.by !== (mine ? 'you' : 'solver')) this.#fault('wrong-player', d, 'decided by ' + d.by)
    if (!l) return
    const may = ({ type, amount }) => type === 'fold' ? l.canFold && !amount : type === 'check' ? l.canCheck && !amount : type === 'call' ? l.canCall && !amount : type === 'raise' && l.canRaise && amount > L.currentBet && amount <= l.maxRaiseTo && (amount >= l.fullMinRaiseTo || amount === l.maxRaiseTo)
    const wrong = d.choices.find((x) => !may(x)); if (wrong) this.#fault('illegal-choice', d, wrong.type + ' ' + wrong.amount)
    const keys = d.choices.map((x) => x.type + x.amount), taken = d.choices.find((x) => x.type === d.type && x.amount === d.amount), old = d.mode === '5.39'
    if (new Set(keys).size !== keys.length) this.#fault('wrong-choice', d, 'a choice is there twice')
    if (!taken ? !mine || d.choices.length : d.value !== taken.value) this.#fault('wrong-choice', d, taken ? 'value ' + d.value + ' instead of ' + taken.value : d.type + ' ' + d.amount + ' is not in the list')
    if (!mine && !old && (sum(d.choices.map((x) => x.share)) !== 1000 || !(taken?.share > 0))) this.#fault('wrong-choice', d, 'shares ' + d.choices.map((x) => x.share))
    if (!mine) this.#solver(L, d)
  }

  /** Did the solver of the settings decide, for the right aim, and against the players of this hand? */
  #solver(L, d) {
    const c = this.config, seat = c.players?.[d.seat] ?? 'solver', version = /^5\./.test(seat) ? seat : c.solver, style = seat === 'solver' || seat === version ? null : seat
    const modes = style ? ['5.41'] : version === '5.39' && sum(L.start) > OLD_CHIPS ? ['5.39', '5.40', '5.41'] : [version]
    if (!modes.includes(d.mode)) this.#fault('wrong-solver', d, 'solver ' + d.mode + ' instead of ' + modes[0])
    if ((d.style ?? null) !== style && !(style && typeof d.style === 'number')) this.#fault('wrong-solver', d, 'style ' + d.style + ' instead of ' + style)
    if (d.utility !== (forPrizes(c) ? 'ICM' : 'chips')) this.#fault('wrong-solver', d, 'played for ' + d.utility)
    const others = L.live.filter((i) => i !== d.seat), told = (d.assumed || []).map((x) => x.seat)
    if (d.mode !== '5.39' && !style && !same(told, others)) this.#fault('wrong-opponents', d, 'seats ' + told + ' instead of ' + others)
    this.#count('solver', d.mode); this.#count('aim', d.utility); if (d.method) this.#count('method', d.method); if (style) this.#count('style', style)
    if (d.close) this.seen.close++; if (d.learned) this.seen.learned++; if (d.adapted?.length) this.seen.adapted++
  }

  #result(L, h, at) {
    const { refunds } = L.pots(), { live, pot } = L, wrong = []
    const awards = L.showdown(Object.fromEntries(h.players.map((p) => [p.seat, p.cards])), { perLevelOddChips: this.config.mode !== 'cash' }), won = awards.slice(), is = (name, told, found) => { if (String(told) !== String(found)) wrong.push(name + ' ' + told + ' instead of ' + found) }
    for (const r of refunds) won[r.seat] -= r.amount
    is('pot', h.pot, pot); is('rake', h.rake, L.rake.total); is('showdown', h.showdown, live.length > 1)
    is('chips after the hand', this.#by(h, (p) => p.stack), L.p.map((q, i) => q.stack + awards[i]))
    is('winners', h.winners.map((w) => w.seat + ':' + w.amount + ':' + w.position), won.flatMap((x, i) => x > 0 ? i + ':' + x + ':' + at.get(i).position : []))
    if (sum(h.players.map((p) => p.stack)) + h.rake !== sum(h.players.map((p) => p.before))) wrong.push('chips appeared or vanished')
    if (wrong.length) this.#fault('wrong-result', h, wrong.join('; '))
    if (live.length < 2) return
    // The rules above rank the hands with the function of the game. This is a second one: of those who could win the main pot, only the best may.
    const ranks = live.map((seat) => strength([...at.get(seat).cards, ...h.board])), best = Math.max(...ranks), first = live.filter((_, i) => ranks[i] === best), main = h.winners.filter((w) => first.includes(w.seat))
    const named = h.winners.find((w) => live.includes(w.seat) && w.hand !== kindOf(ranks[live.indexOf(w.seat)]))
    if (main.length !== first.length && L.pots().pots[0].amount >= first.length) this.#fault('wrong-ranking', h, 'the best hand is in seat ' + first.map((i) => i + 1))
    if (named) this.#fault('wrong-ranking', h, 'seat ' + (named.seat + 1) + ' won with ' + named.hand)
    if (first.length > 1) this.seen.split++
  }

  /** What was played: for the report, which has to say what a long run has covered. */
  #look(L, h, before, level) {
    const depth = [...before].sort((a, b) => b - a)[1] / h.bb, steps = [10, 20, 40, 80, 150, 300], to = steps.findIndex((x) => depth < x)
    this.#count('mode', h.mode); this.#count('players', h.players.length); this.#count('depth', to < 0 ? '300+' : to ? steps[to - 1] + '-' + steps[to] : '0-10'); this.#count('ante', h.anteType + (h.ante ? '' : ' (0)')); if (isTournament(this.config)) this.#count('level', level + 1)
    const all = [['straddle', h.straddle], ['rake', h.rake], ['showdown', h.showdown], ['sidePot', L.pots().pots.length > 1], ['allIn', h.actions.some((a) => a.allIn) || h.players.some((p) => p.before === p.ante + p.blind)], ['withoutAction', !h.actions.length]]
    for (const [k, is] of all) if (is) this.seen[k]++
  }

  // ---- the end

  /** A hand that was not finished: checked as far as it went. Afterwards it is remembered, because a continued game deals it again. */
  #cut(t) {
    if (t.stray) this.#settle(t, t.stray.hand)
    const { list } = t; t.list = null
    if (!list) return
    this.counts.cut.hands++; this.counts.cut.decisions += list.all.length
    const cards = new Map(list.all.map((d) => [d.seat, d.cards])), boards = list.all.reduce((a, d) => d.board.length > a.length ? d.board : a, []), open = { hand: list.hand, cards: [...cards].map(([seat, two]) => [seat, ...two]) }
    if (t.renewed) { t.open = null; return }                        // a table that had to begin anew forgets this hand
    this.#follows(t, { table: t.id, hand: list.hand }, open.cards)
    const want = this.#expected(t), at = new Map([...cards].map(([seat, two]) => [seat, { cards: two }])), stop = (kind, text) => { throw Object.assign(new Error(text), { kind }) }
    Object.assign(t, { open, again: false })
    if (!want.chips) return
    // How far a tournament is may be unknown when it goes on. Then the big blind shows the level, unless several levels have the same one.
    const levels = want.game === null ? this.levels.filter((l, i) => i >= want.level && l.bb === list.all[0].bb) : [this.levels[levelAt(this.levels, want.game)]]
    if (!levels.length) return this.#fault('wrong-blinds', list.all[0], 'no level with the big blind ' + list.all[0].bb)
    const [{ sb, bb, ante }] = levels; if (levels.some((l) => l.sb !== sb || l.ante !== ante)) return
    try {
      const h = { table: t.id, hand: list.hand, dealer: want.dealer, sb, bb, ante }
      const L = this.#ledger(h, want.chips, stop), order = around(L, h.dealer), name = (d) => AROUND[order.length][order.indexOf(d.seat)], d = list.all.find((x) => x.position !== name(x))
      if (d) this.#fault('wrong-button', d, 'seat ' + (d.seat + 1) + ' is ' + d.position + ' instead of ' + name(d))
      this.#play(L, h, list.all, list, at, (n) => boards.slice(0, n), stop)
    } catch (e) { this.#fault(e.kind || 'bad-record', { table: t.id, hand: list.hand }, e.message) }
  }

  /** killed: true when the program was ended in the middle on purpose, false when it was not, null when nobody knows. */
  finish({ killed = null, half = false } = {}) {
    // A program that is ended in the first moment of a game leaves an empty file: nothing was recorded, so nothing is wrong.
    if (!this.head && (this.#line || killed === false)) this.#fault('bad-record', null, 'the file does not begin with its session')
    if (!this.#end && killed === false) this.#fault('no-end', null, 'the last line is number ' + this.#line)
    if (half && (this.#end || killed === false)) this.#fault('broken-line', null, 'the last line is not complete')
    for (const t of this.#tables.values()) { this.#never(t, 0); this.#cut(t) }
    const tables = [...this.#tables.values()].map(({ hand, left, dealer, game, level, over, told, log, open, known }) => known ? { hand, left, dealer, game, level, over, told, log, open } : null)
    const classes = Object.fromEntries(CLASSES.map((c) => [c, 0])); for (const [kind, n] of Object.entries(this.found)) classes[KINDS[kind][0]] += n
    const { id = null, from = null, build = null, config = null, startedAt = null } = this.head || {}
    return { session: id, from, build, startedAt, config, parts: this.#part, complete: Boolean(this.#end), endedAt: this.#end?.time ?? this.#last?.time ?? null, playedMs: this.#end?.playedMs ?? null, clockSet: this.#steps,
      counts: this.counts, times: this.times.toJSON(), waits: this.waits, seen: this.seen, found: this.found, classes, faults: this.faults, notes: this.notes, tables }
  }
}

// ---- files

/** The files of a session, in their order. Read line by line: they can have hundreds of megabytes. */
async function auditFiles(files, { before = null, killed = null, torn = false } = {}) {
  const audit = new SessionAudit({ before, torn })
  let half = false
  for (const file of files) {
    const { size } = fs.statSync(file), end = Buffer.alloc(1), fd = fs.openSync(file, 'r')
    try { if (size) fs.readSync(fd, end, 0, 1, size - 1) } finally { fs.closeSync(fd) }
    half = size > 0 && end[0] !== 10
    let held = null                      // the last line of a file that was cut off may be only a half
    for await (const line of readline.createInterface({ input: fs.createReadStream(file), crlfDelay: Infinity })) { if (held !== null) audit.line(held); held = line }
    if (held !== null && !(half && file === files.at(-1) && !whole(held))) audit.line(held)
  }
  return audit.finish({ killed, half })
}
const whole = (text) => { try { JSON.parse(text); return true } catch { return false } }

/** The first line of a file as an object, or null. */
function firstLine(file) {
  const fd = fs.openSync(file, 'r'), piece = Buffer.alloc(32 * 1024)
  try { return JSON.parse(piece.toString('utf8', 0, fs.readSync(fd, piece, 0, piece.length, 0)).split('\n', 1)[0]) } catch { return null } finally { fs.closeSync(fd) }
}

/** The sessions in a folder, oldest first: [{ name, files, head: the first line }]. The names have only whole seconds, the first lines more. */
function sessionsIn(folder) {
  const found = new Map()
  for (const file of fs.readdirSync(folder)) { const [, name, part = '1'] = NAME.exec(file) || []; if (name) found.set(name, [...(found.get(name) || []), [Number(part), path.join(folder, file)]]) }
  return [...found].map(([name, parts]) => { const files = parts.sort((a, b) => a[0] - b[0]).map((x) => x[1]); return { name, files, head: firstLine(files[0]) } })
    .sort((a, b) => (a.head?.startedAt || 0) - (b.head?.startedAt || 0) || (a.name < b.name ? -1 : 1))
}

/** Several results as one: { sessions, hands ... } without the state of the tables. waits: the decisions for which a table had to wait longest, also those that never came. */
function joined(results) {
  const all = { sessions: 0, complete: 0, playedMs: 0, counts: {}, seen: {}, found: {}, classes: Object.fromEntries(CLASSES.map((c) => [c, 0])), faults: [], waits: [], clockSet: 0 }, times = new Times()
  for (const r of results) {
    all.sessions++; if (r.complete) all.complete++; all.playedMs += r.playedMs || 0; all.clockSet += r.clockSet
    for (const k of ['counts', 'seen', 'found', 'classes']) add(all[k], r[k])
    times.join(new Times(r.waits ? r.times : { ...r.times, old: r.times.count })); all.faults.push(      // a result without waits comes from an older version of this check, and so do its times
      ...r.faults.map((f) => ({ session: r.name || r.session, ...f }))); all.faults.length = Math.min(all.faults.length, EXAMPLES)
    if (r.waits) all.waits = [...all.waits, ...[...r.waits.slow, ...r.waits.never.map((x) => ({ ...x, never: true }))].map((x) => ({ session: r.name || r.session, ...x }))].sort((a, b) => b.ms - a.ms).slice(0, EXAMPLES)
  }
  return { ...all, times: times.view(), steps: times }
}

/** A whole folder. Games that were continued are checked across their sessions. */
async function auditFolder(folder, options = {}) {
  const games = new Map(), results = []
  for (const { name, files, head } of sessionsIn(folder)) {
    const r = { name, ...await auditFiles(files, { ...options, before: games.get(head?.from) || null }) }
    games.set(head?.from || name, r.tables); results.push(r)
  }
  return results
}

module.exports = { KINDS, CLASSES, NAME, Times, SessionAudit, add, auditFiles, auditFolder, sessionsIn, joined, strength, kindOf, levelsOf, levelAt, startOf }

if (require.main === module) {
  const args = process.argv.slice(2).filter((x) => x !== '--json'), started = performance.now()
  if (!args.length) { console.error('node tests/system/audit.js <history folder or files> [--json]'); process.exit(2) }
  ;(fs.statSync(args[0]).isDirectory() ? auditFolder(args[0]) : auditFiles(args).then((r) => [r])).then((results) => {
    const all = joined(results), wrong = Object.keys(all.found).length > 0, { steps, ...told } = all
    if (process.argv.includes('--json')) console.log(JSON.stringify(told, null, 1))
    else {
      console.log(all.sessions + ' sessions, ' + all.counts.hands + ' hands, ' + all.counts.decisions + ' decisions, ' + all.counts.actions + ' actions checked in ' + Math.round(performance.now() - started) / 1000 + ' s'); console.log('times', JSON.stringify(all.times))
      if (all.times.lastTryOnly) console.log('An older version wrote down ' + all.times.lastTryOnly + ' of these times: only how long the last try took. So average, percentiles and maximum are too low where answers came too late')
      if (all.waits.length) console.log(all.times.over + ' decisions took longer than ' + LIMIT_MS + ' ms, ' + all.counts.never + ' never came, ' + all.counts.late + ' answers came too late and were not used. The longest waits:')
      for (const w of all.waits.slice(0, 10)) console.log('  ' + [w.session, 'table ' + w.table, 'hand ' + w.hand, (w.atLeast ? 'at least ' : '') + Math.round(w.ms) + ' ms', w.never ? 'never came' : (w.tries ?? 'several') + ' tries'].join(' | '))
      console.log('played', JSON.stringify(all.seen))
      for (const [kind, n] of Object.entries(all.found)) console.log(String(n).padStart(6) + ' x ' + kind + ': ' + KINDS[kind][1])
      for (const f of all.faults) console.log('  ' + [f.session, 'table ' + f.table, 'hand ' + f.hand, 'line ' + f.line, f.kind, f.text].join(' | '))
      console.log(wrong ? 'FAULTS FOUND' : 'no fault found')
    }
    process.exitCode = wrong ? 1 : 0
  })
}
