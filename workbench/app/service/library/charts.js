'use strict'
// The strategy for all hands at a decision, and the charts before the flop (docs/design-6.14.md 1.3, 3.4). Pure functions first; create() at the end asks the solver.
// A chart is no table that was made before: it is asked for when somebody wants to see it. So there is one for every position, every depth and every raise that is possible.
const { LABELS } = require('../../engine/position-map.js')
const { UserError } = require('../errors.js'), { PRIZE_POOL, SEATS, inBlinds } = require('../decision.js')
const spot = require('./spot.js'), { CLASSES, COMBOS } = require('./questions.js')

const RANKS = '23456789TJQKA', SB = 50, BB = 100      // the blinds of the simulator, so the sizes are those of its tables
const LIMITS = Object.freeze({ players: [2, SEATS], depthBB: [1, 1000], steps: 40 })
const RUNS = Object.freeze({ values: 4, push: 16 })   // so often all hands are played out with other cards: the mean is better, and the spread tells how far it can be wrong
const VERSIONS = Object.freeze(['5.41', '5.40', '5.39'])
const QUICK = 40                         // so many hands are played out while the page waits; a chart that needs more of them becomes a job
const ASKED = 0.05                       // this part of the bar belongs to the question about all hands at once, the rest to the hands that are played out one by one: that takes far longer
const SHORT = 50                         // big blinds: up to here going all-in at once is one of the first moves that 5.41 has learned

const sum = (list) => list.reduce((a, b) => a + b, 0), isInt = Number.isSafeInteger
const no = (code, message) => { throw new UserError(code, message) }
const cut = (x, digits = 4) => x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x * 10 ** digits) / 10 ** digits

// ------------------------------------------------------------------ starting hands (0 to 168) and combinations of two cards (0 to 1,325)

/** COMBO[k]: [higher card, lower card, starting hand] */
const COMBO = []; for (let x = 1; x < 52; x++) for (let y = 0; y < x; y++) { const a = x >> 2, b = y >> 2; COMBO.push([x, y, a === b || (x & 3) === (y & 3) ? a * 13 + b : b * 13 + a]) }
const SIZE = Array.from({ length: CLASSES }, (_, c) => { const a = Math.floor(c / 13), b = c % 13; return a === b ? 6 : a > b ? 4 : 12 })      // combinations of a starting hand
const handName = (c) => { const a = Math.floor(c / 13), b = c % 13; return a === b ? RANKS[a] + RANKS[a] : a > b ? RANKS[a] + RANKS[b] + 's' : RANKS[b] + RANKS[a] + 'o' }
/** Two cards of this starting hand. */
const cardsOf = (c) => { const a = Math.floor(c / 13), b = c % 13; return a > b ? [a * 4, b * 4] : [Math.max(a, b) * 4 + 1, Math.min(a, b) * 4] }
/** How many combinations stand behind each number of a list for all hands: those of the starting hand, or 1; 0 for cards that lie on the board. */
const counts = (n, board) => n === CLASSES ? SIZE : COMBO.map(([x, y]) => board.includes(x) || board.includes(y) ? 0 : 1)

/**
 * How many hands a player effectively has left, in percent of all that the board leaves possible; range: 0 to 1000 for each hand, 1000 the most likely one. The same measure as in the answer for one
 * decision: a single hand that is far more likely than the others does not make those disappear.
 */
function percent(range, board) { const n = counts(range.length, board), squares = sum(range.map((x, h) => x * x * n[h])); return squares ? cut(sum(range.map((x, h) => x * n[h])) ** 2 / squares / sum(n) * 100, 1) : 0 }
/** A range as 169 numbers from 0 to 100, for a small matrix: how much of each starting hand is left. */
function cells(range, board) {
  if (range.length === CLASSES) return range.map((x) => Math.round(x / 10))
  const left = new Array(CLASSES).fill(0), all = new Array(CLASSES).fill(0), n = counts(COMBOS, board); range.forEach((x, k) => { left[COMBO[k][2]] += x * n[k]; all[COMBO[k][2]] += n[k] })
  return left.map((x, c) => all[c] ? Math.round(x / all[c] / 10) : 0)
}
/** The most likely starting hands of a range by name, at most eight. When half of all hands are possible, there is nothing to name. */
function likely(range, board) {
  if (percent(range, board) > 50) return []
  const list = cells(range, board), most = Math.max(...list)
  return list.map((x, c) => [x, c]).filter(([x]) => x > 0 && x >= most / 2).sort((a, b) => b[0] - a[0] || b[1] % 14 - a[1] % 14 || b[1] - a[1]).slice(0, 8).map(([, c]) => handName(c))
}

// ------------------------------------------------------------------ the form for the page

/**
 * The strategy for all hands as the page gets it: { version, build, method, gap, evUnit, ms, street, position, actor, pot, hands (169 or 1326), choices: [{ type, amount, percent }],
 * shares[choice][hand] (per mille; -1: impossible or never learned), values[choice][hand] and noise[choice][hand] (big blinds or percent of the prizes, or null), ranges { seat: [0 to 1000] },
 * players: [{ seat, position, percent }], unlearned (so many hands the player can hold were never learned) }. percent: how often with all the hands the player can hold here.
 */
function strategy(answer, p) {
  const hands = answer.shares[0].length, n = counts(hands, p.board), own = answer.ranges?.[p.actor] ?? new Array(hands).fill(1000), unit = answer.unit === 'prize' ? PRIZE_POOL / 100 : p.bb, there = n.map((x, h) => x > 0 && answer.shares[0][h] >= 0)
  const weight = own.map((x, h) => there[h] ? x * n[h] : 0), all = sum(weight), table = (rows, digits) => rows ? rows.map((r) => r.map((x) => cut(x === null ? null : x / unit, digits))) : null
  return { version: answer.version, build: answer.build, method: answer.method, gap: cut(answer.gap, 5), evUnit: answer.unit, ms: cut(answer.ms, 1), street: p.street, position: p.position, actor: p.actor, pot: p.pot, bb: p.bb, hands,
    choices: answer.choices.map((c, i) => ({ type: c.type, amount: c.amount, percent: all ? cut(sum(weight.map((w, h) => w * answer.shares[i][h])) / all / 10, 1) : null })),
    shares: answer.shares, values: table(answer.values, 3), noise: table(answer.noise ?? null, 3), ranges: answer.ranges, players: Object.entries(answer.ranges || {}).map(([seat, r]) => ({ seat: Number(seat), position: p.positions[seat], percent: percent(r, p.board) })),
    unlearned: n.filter((x, h) => x > 0 && !there[h]).length, ...(answer.played ? { played: answer.played } : {}) }
}

/** The same strategy, asked several times with other random cards: the mean of the values, and how far each can be wrong by chance (one standard error). */
function mean(list) {
  const [first] = list; if (!first.values) return first
  const pick = (c, h) => list.map((a) => a.values[c][h]), known = (v) => v.every((x) => x !== null), avg = (v) => sum(v) / v.length
  return { ...first, ms: sum(list.map((a) => a.ms)), values: first.values.map((r, c) => r.map((_, h) => { const v = pick(c, h); return known(v) ? avg(v) : null })),
    noise: list.length < 2 ? null : first.values.map((r, c) => r.map((_, h) => { const v = pick(c, h); if (!known(v)) return null; const m = avg(v); return Math.sqrt(sum(v.map((x) => (x - m) ** 2)) / (v.length - 1) / v.length) })) }
}

const bestAt = (values, h) => values.reduce((a, r, c) => r[h] !== null && (a < 0 || r[h] > values[a][h]) ? c : a, -1)
/** All-in or fold and nothing else: each hand takes what is worth more. Needs the values of both. */
function pushOnly(answer, p) {
  const keep = [answer.choices.findIndex((x) => x.type === 'fold' || x.type === 'check'), answer.choices.findIndex((x) => x.type === 'raise' && x.amount === p.legal.maxRaiseTo)]
  if (keep.includes(-1)) no('no-push', p.legal.canRaise ? 'At this depth going all-in is not one of the moves the solver looks at here. Choose fewer big blinds.' : p.position + ' cannot go all-in here: there is nothing to raise.')
  const row = (rows) => keep.map((c) => rows[c]), values = row(answer.values), n = values[0].map((_, h) => bestAt(values, h))
  return { ...answer, method: 'played', choices: row(answer.choices), values, noise: answer.noise && row(answer.noise), shares: [0, 1].map((c) => n.map((best) => best < 0 ? -1 : best === c ? 1000 : 0)), played: undefined }
}

// ------------------------------------------------------------------ what has happened before

const WORD = /^(limp|limps|call|calls|check|checks|fold|folds|raise|raises|bet|bets|all-in|allin|push)$/
/**
 * Reads what has happened before the decision: "nothing", or the actions of those who did not fold, one after the other: "CO raise 2.5, BTN call". Without a size a raise is as large as the solver
 * makes it most often. "push" as the last entry: only all-in or fold. Returns { steps: [{ position, type, to (big blinds or null) }], push }.
 */
function readLine(text, names) {
  if (typeof text !== 'string' || text.length > 600) no('bad-chart', 'Say what has happened before the decision, for example "nothing" or "CO raise 2.5".')
  const items = text.split(',').map((x) => x.trim()).filter((x) => x && !/^nothing$/i.test(x)), push = /^push$/i.test(items.at(-1) || ''); if (push) items.pop()
  if (items.length > LIMITS.steps) no('bad-chart', 'These are too many actions for a chart before the flop.')
  return { push, steps: items.map((item) => {
    const [who, word = '', size, ...rest] = item.split(/\s+/), position = names.find((x) => x === who.toUpperCase()), what = word.toLowerCase(), to = size === undefined ? null : Number(size.replace(/bb$/i, ''))
    if (!position) no('bad-chart', '"' + who.slice(0, 12) + '" does not sit at this table. These positions do: ' + names.join(', ') + '.')
    if (!WORD.test(what) || rest.length || (to !== null && !(to > 0 && to <= 1e6))) no('bad-chart', '"' + item.slice(0, 40) + '" could not be read. Write it like "CO raise 2.5", "BTN call", "SB all-in" or "UTG limp".')
    return { position, type: /^(limp|call)/.test(what) ? 'call' : /^(check|fold)/.test(what) ? what.replace(/s$/, '') : /^(all|push)/.test(what) ? 'all-in' : 'raise', to: /^(raise|bet)/.test(what) ? to : null }
  }) }
}
const written = (s) => s.position + ' ' + (s.type === 'call' ? (s.limp ? 'limp' : 'call') : s.type === 'raise' ? 'raise' + (s.to ? ' ' + cut(s.to, 3) : '') : s.type)
/** The same as a sentence for the user. */
function phrase(steps) {
  let raised = false
  return steps.map((s) => { const again = raised; raised ||= s.type === 'raise' || s.type === 'all-in'
    return s.position + (s.type === 'call' ? (raised ? ' calls' : ' only calls the big blind') : s.type === 'raise' ? (again ? ' raises again' : ' raises') + (s.to ? ' to ' + cut(s.to, 3) + ' BB' : '') : s.type === 'all-in' ? ' goes all-in' : ' ' + s.type + 's') }).join(', ')
}

/** The words that need no list: who comes before and after is chosen in the most usual way. from: another player than that. */
function usual(word, position, names, from, to) {
  const at = names.indexOf(position), before = names.slice(0, at), after = names.slice(at + 1), size = to ? ' ' + to : ''
  const rival = from ?? (position === 'BB' && names.includes('BTN') ? 'BTN' : before.at(-1)), behind = from ?? after[0]
  const first = () => rival ?? no('bad-chart', position + ' acts first, so nobody can have raised before.'), later = () => behind ?? no('bad-chart', 'Nobody acts after ' + position + ' before the flop.')
  switch (word) {
    case 'limp': return (from ?? before.at(-1) ?? first()) + ' limp'
    case 'raise': return first() + ' raise' + size
    case 'all-in': return first() + ' all-in'
    case 'squeeze': { const caller = names[names.indexOf(first()) + 1]; if (caller === position) no('bad-chart', 'There is nobody between ' + rival + ' and ' + position + ' who could call. Choose another player who raises.'); return rival + ' raise' + size + ', ' + caller + ' call' }
    case '3-bet': return position + ' raise, ' + later() + ' raise' + size
    case '4-bet': return first() + ' raise, ' + position + ' raise, ' + rival + ' raise' + size
    default: return word
  }
}

/** Checks what a chart is asked for. ante: 'none', 'each' (0.1 BB from everybody) or 'big' (1 BB from the big blind); anteBB: another size. prizes and others: as in spot.js; in the address of a chart they are text. */
function wanted({ kind = 'cash', players = 6, depthBB = 100, ante = 'none', anteBB, position, facing = 'nothing', from, toBB, version = '5.41', effort = 2, prizes = null, others = null } = {}) {
  const number = (x) => typeof x === 'string' && x.trim() ? Number(x) : x; [players, depthBB, anteBB, toBB, effort] = [players, depthBB, anteBB, toBB, effort].map(number)
  if (!['cash', 'tournament'].includes(kind)) no('bad-chart', 'Choose a cash game or a tournament.')
  if (!isInt(players) || players < LIMITS.players[0] || players > LIMITS.players[1]) no('bad-chart', 'Choose from two to eight players.')
  if (!(depthBB >= LIMITS.depthBB[0] && depthBB <= LIMITS.depthBB[1])) no('bad-chart', 'Choose stacks from 1 to 1,000 big blinds.')
  if (!['none', 'each', 'big'].includes(ante) || !(anteBB === undefined || (anteBB >= 0 && anteBB <= 4))) no('bad-chart', 'Choose who pays the ante: everybody, only the big blind, or nobody. It is at most four big blinds.')
  if (!VERSIONS.includes(version)) no('no-version', 'Choose one of the versions 5.41, 5.40 and 5.39 of the solver.')
  if (!(effort === 2 || effort === 3)) no('bad-chart', 'The program did not understand this request. Reload the page and try again.')
  const names = LABELS[players], where = typeof position === 'string' ? position.toUpperCase() : '', seat = names.indexOf(where)
  if (seat < 0) no('bad-chart', 'Choose the position that has to act: ' + names.join(', ') + '.')
  if (!(from === undefined || from === null || names.includes(from))) no('bad-chart', 'Choose a player of this table: ' + names.join(', ') + '.')
  // checked at once, so that a wrong prize is named here; the menu of a chart takes a situation that is not possible for a line that cannot happen
  const base = spot.check({ kind, sb: SB, bb: BB, ante: ante === 'none' ? 0 : Math.round((anteBB ?? (ante === 'big' ? 1 : 0.1)) * BB), anteType: ante, dealer: 0, stacks: Array.from({ length: SEATS }, (_, i) => i < players ? Math.round(depthBB * BB) : 0), prizes, others, actions: [], unknown: ['chips'] })
  return { base, names, position: where, line: usual(facing, where, names, from, toBB), version, effort, ask: { kind, players, depthBB, ante, ...(anteBB === undefined ? {} : { anteBB }), position: where, version, ...(base.prizes ? { prizes: base.prizes, others: base.others } : {}), ...(effort === 3 ? { effort } : {}) } }
}
/** What the chips are played for, for the words of a chart: without it, kept charts with other prizes look the same. */
const playedFor = ({ prizes, others }) => prizes ? ', ' + (prizes.length > 4 ? prizes.length + ' prizes' : (prizes.length > 1 ? 'prizes ' : 'one prize ') + prizes.map((x) => cut(x, 2) + '%').join(', ')) + (others ? ', ' + sum(others.map((x) => x.players)) + ' players at other tables' : '') : ''

/**
 * Plays a line: everybody who is not named folds. Where a raise has no size it stops and wants one: { i (number of the step), situation }. Returns { situation (its actor is the position), done (the steps, limps and
 * all-ins by their name) }, or throws a UserError that says why this cannot happen.
 */
function* walk(base, steps, position) {
  const actions = [], done = []
  for (let i = 0; ;) {
    const situation = { ...base, actions: actions.slice() }, p = spot.play(situation), step = steps[i], who = p.position
    if (p.status !== 'betting' || p.street !== 'preflop') no('bad-chart', step ? step.position + ' has nothing to decide any more at this point.' : steps.length || position !== 'BB' ? position + ' has nothing to decide any more after this.' : 'When everybody else folds, the big blind has won: there is nothing to decide.')
    if (!step && who === position) return { situation, done }
    if (step?.position !== who) {
      if (who === position) no('bad-chart', position + ' has to act before ' + step.position + '. Say first what ' + position + ' does, for example "' + position + ' raise, ' + step.position + ' raise".')
      actions.push({ type: p.legal.canCheck ? 'check' : 'fold' }); continue
    }
    const l = p.legal, { type } = step, raise = type === 'raise' || type === 'all-in'
    if (raise ? !l.canRaise : type === 'fold' ? l.canCheck : l.canCheck === (type === 'call')) no('bad-chart', who + ' cannot ' + (raise ? 'raise' : type) + ' here.')
    if (raise) {
      const to = type === 'all-in' ? l.maxRaiseTo : step.to ? Math.round(step.to * BB) : yield { i, situation }
      if (to < l.minRaiseTo || to > l.maxRaiseTo) no('bad-chart', who + ' can raise to ' + (l.minRaiseTo < l.maxRaiseTo ? 'between ' + inBlinds(l.minRaiseTo, BB) + ' and ' : '') + inBlinds(l.maxRaiseTo, BB) + ' here.')
      actions.push({ type: 'raise', amount: to }); done.push(to === l.maxRaiseTo ? { position: who, type: 'all-in' } : { position: who, type, to: to / BB })
    } else { actions.push({ type }); done.push({ position: who, type, limp: type === 'call' && p.view.currentBet <= BB }) }
    i++
  }
}
/** Can this happen, when raises without a size are as small as possible? */
function possible(base, steps, position) {
  try { const way = walk(base, steps, position); let x = way.next(); while (!x.done) x = way.next(spot.play(x.value.situation).legal.minRaiseTo); return true } catch (e) { if (e instanceof UserError) return false; throw e }
}

// ------------------------------------------------------------------ with the solver

/** tools of study.js: node(situation, o) and decision(situation, o) ask the solver, each() runs some at a time, job() puts work into the row, result() remembers what was found. */
function create({ node, decision, each, slots, job, result, now, here }) {
  /** The sizes with which a solver raises here, in chips, the usual one first. 5.39 has learned nothing; for it 5.41 is asked. */
  async function sizesAt(situation, version, signal) {
    const { answer, at } = await node(situation, { version: version === '5.40' ? version : '5.41', signal }), all = strategy(answer, at).choices.filter((c) => c.type === 'raise'), full = (c) => c.amount === at.legal.maxRaiseTo
    return [...all.sort((a, b) => full(a) - full(b) || b.percent - a.percent).map((c) => c.amount), at.legal.minRaiseTo]
  }

  /** The situation of a chart. A raise without a size gets the usual one, but none that makes the rest of the line impossible. Returns { situation, steps (with their sizes), line, push }. */
  async function reach({ base, names, position, line, version }, signal) {
    const { steps, push } = readLine(line, names), way = walk(base, steps, position)
    let x = way.next()
    while (!x.done) {
      const { i, situation } = x.value, sizes = await sizesAt(situation, version, signal), rest = (to) => steps.map((s, k) => k === i ? { ...s, to: to / BB } : s)
      steps[i].to = (sizes.find((to) => possible(base, rest(to), position)) ?? sizes[0]) / BB; x = way.next(Math.round(steps[i].to * BB))
    }
    const { situation, done } = x.value
    return { situation, steps: done, push, line: [...done.map(written), ...(push ? ['push'] : [])].join(', ') || 'nothing' }
  }

  /**
   * Hands for which nothing was learned at this place are asked for one by one, as a table would do it, and take what is worth most of the moves in the chart. played: which ones. A hand for which there is no result
   * stays open. To play out all hands at once took longer even for fifty of them, and was wrong more often.
   */
  async function filled(answer, situation, { signal, progress }) {
    const shares = answer.shares.map((r) => r.slice()), open = shares[0].flatMap((x, h) => x < 0 ? [h] : []), played = []; let done = 0
    await each(open, slots(), signal, async (h, stop) => {
      let choices = []; try { ({ choices } = (await decision({ ...situation, cards: cardsOf(h) }, { effort: 2, signal: stop })).answer) } catch (e) { if (e.code !== 'no-result') throw e }
      progress(++done / open.length, 'Playing out hand ' + done + ' of ' + open.length); if (!choices.length) return
      const worth = answer.choices.map((c) => choices.find((x) => x.type === c.type && x.amount === c.amount)?.value ?? -Infinity), best = worth.indexOf(Math.max(...worth))
      shares.forEach((r, c) => { r[h] = c === best ? 1000 : 0 }); played.push(h)
    })
    return played.length ? { ...answer, shares, played: played.sort((a, b) => a - b) } : answer
  }

  /** Solver 5.39 has learned nothing: each of the 169 starting hands is asked for. */
  async function byHand(situation, { signal, progress }) {
    let at = null, notes = null, done = 0
    const list = await each(Array.from({ length: CLASSES }, (_, c) => c), slots(), signal, async (c, stop) => {
      const x = await decision({ ...situation, cards: cardsOf(c) }, { version: '5.39', signal: stop }); at ??= x.at; notes ??= x.notes; progress(++done / CLASSES, 'Asking solver 5.39: hand ' + done + ' of ' + CLASSES); return x.answer
    })
    const choices = list[0].choices.map(({ type, amount }) => ({ type, amount })), of = (a, c) => a.choices.find((x) => x.type === c.type && x.amount === c.amount)
    return { at, notes, answer: { version: '5.39', build: list[0].build, method: 'played', gap: 0, unit: list[0].unit, ms: sum(list.map((a) => a.ms)), choices, ranges: null,
      shares: choices.map((c) => list.map((a) => a.type === c.type && a.amount === c.amount ? 1000 : 0)), values: choices.map((c) => list.map((a) => of(a, c)?.value ?? null)), noise: choices.map((c) => list.map((a) => of(a, c)?.se ?? null)) } }
  }

  /** The chart itself. Returns what is remembered and shown, or null when more than "most" hands would have to be played out for it. */
  async function make(o, { signal, progress = () => {}, most = Infinity }) {
    const { situation, steps, line, push } = await reach(o, signal), { version, effort, position, ask } = o, own = version === '5.41', part = (from, to) => (x, text) => progress(from + x * (to - from), text)
    if (push && version === '5.40') no('no-values', '5.40 cannot say what every hand is worth, so it has no chart for all-in or fold. Choose 5.41 or 5.39.')
    const found = version === '5.39' ? await byHand(situation, { signal, progress }) : await node(situation, { version, effort, signal, progress: part(0, push ? 1 : ASKED), want: push ? ['values'] : [], runs: push ? RUNS.push : 1 }), { at } = found, notes = found.notes.slice()
    let { answer } = found; const open = answer.shares[0].filter((x) => x < 0).length, one = open === 1
    if (version === '5.39') notes.push('The percentages count all starting hands, also those that ' + position + ' would not hold here any more.')
    if (version === '5.40') notes.push('What the players can hold comes from solver 5.41.')
    if (push) {
      answer = pushOnly(answer, at)
      notes.push('Only all-in and ' + answer.choices[0].type + ' are compared here.' + (own ? ' The values come from hands that were played out against players who play like the solver, so close ones can be wrong.' : ''))
    } else if (open) {
      if (own && open > most) return null
      if (own) answer = await filled(answer, situation, { signal, progress: part(ASKED, 1) })
      const found = answer.played?.length ?? 0, left = open - found
      notes.push((one ? 'One starting hand was' : open + ' starting hands were') + ' never learned by ' + version + ' in this situation.' + (found ? ' For ' + (one ? 'it' : 'them') + ' the best move was found by playing the hand out, which is less certain.' : '') + (own && left ? ' The solver found no result for ' + (one ? 'it' : left + ' of them') + '.' : ''))
    }
    const words = position + ': ' + (steps.length ? phrase(steps) : 'everybody before has folded') + (push ? ', only all-in or ' + answer.choices[0].type : '') + ' (' + ask.players + ' players, ' + cut(ask.depthBB, 2) + ' BB' + playedFor(ask) + ')'
    return result(words, { ...ask, facing: line }, version, { bb: at.bb, spot: at.situation, here: here(at), strategy: strategy(answer, at), notes })
  }

  /** The reply to GET /api/library/chart: the chart, or { job } when it takes longer. left: the page does not wait any more. */
  async function chart(body, left) {
    const o = wanted(body), { push } = readLine(o.line, o.names), quick = o.version === '5.40' || (o.version === '5.41' && !push)
    return (quick && await now((signal) => make(o, { signal, most: QUICK }), left)) || job('chart', 'Making the chart for ' + o.position, (x) => make(o, x))
  }

  /**
   * What can have happened before a position has to act, for the menus of the page: { positions, position, versions, limits, facing: [{ id, name, list: [{ id (what "facing" wants), words }] }] }.
   * The sizes of a first raise are those that the solver uses itself. Any other one can be asked for as well.
   */
  async function options(query, left) {
    const o = wanted({ ...query, facing: 'nothing' }), { names, position, base } = o, at = names.indexOf(position), before = names.slice(0, at), after = names.slice(at + 1), pairs = before.flatMap((x, i) => before.slice(i + 1).map((y) => [x, y])), able = (line) => possible(base, readLine(line, names).steps, position)
    const first = before.filter((x) => able(x + ' raise')), sizes = await now((signal) => each(first, slots(), signal, async (who, stop) => { const { situation } = await reach({ ...o, position: who, line: 'nothing' }, stop); return (await sizesAt(situation, o.version, stop)).filter((to) => to < base.stacks[0]).sort((a, b) => a - b) }), left)
    const group = (id, name, list) => { const good = [...new Set(list)].filter(able); return good.length ? [{ id, name, list: good.map((x) => ({ id: x, words: x === 'nothing' ? 'Everybody before has folded' : x === 'push' ? 'Everybody before has folded; only all-in or fold' : phrase(readLine(x, names).steps) })) }] : [] }
    return { positions: names, position, versions: VERSIONS, limits: { players: LIMITS.players, depthBB: LIMITS.depthBB }, facing: [
      ...group('first', 'Nobody has bet before', ['nothing', ...(o.version === '5.40' || base.stacks[0] > SHORT * BB || base.stacks[0] <= BB ? [] : ['push'])]), ...group('limp', 'Somebody has only called the big blind', before.map((x) => x + ' limp')),
      ...group('raise', 'Somebody has raised', first.flatMap((x, i) => sizes[i].map((to) => x + ' raise ' + to / BB))), ...group('all-in', 'Somebody has gone all-in', before.map((x) => x + ' all-in')),
      ...group('squeeze', 'A raise and a call', pairs.map(([x, y]) => x + ' raise, ' + y + ' call')), ...group('3-bet', 'You have raised, and somebody raises again (3-bet)', after.map((y) => position + ' raise, ' + y + ' raise')),
      ...group('cold', 'Two others have raised', pairs.map(([x, y]) => x + ' raise, ' + y + ' raise')), ...group('4-bet', 'You have made a 3-bet, and it is raised again (4-bet)', before.map((x) => x + ' raise, ' + position + ' raise, ' + x + ' raise')),
      ...group('limped', 'You have only called the big blind, and somebody raises', after.map((y) => position + ' limp, ' + y + ' raise'))] }
  }

  return { chart, options, make, reach }
}

module.exports = { LIMITS, RUNS, QUICK, COMBO, SIZE, handName, cardsOf, counts, percent, cells, likely, strategy, mean, pushOnly, readLine, phrase, wanted, usual, walk, possible, create }
