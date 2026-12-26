'use strict'
// The questions of the study library to each version of the solver, and their answers in one common form (docs/design-6.14.md 1).
// Pure functions: no files, no processes. What a situation is and what has happened in it stands in spot.js; p below is what spot.play() gives.
// 5.40 and 5.39 are asked with the lines of the game itself (decision.js), so a review asks exactly what a table would have asked.
const D = require('../decision.js'), { Refusal } = require('../errors.js')

const { SEATS, NO_PRIZES, PRIZE_POOL } = D
const VERSIONS = Object.freeze(['5.41', '5.40', '5.39'])
const ARGS = Object.freeze({ '5.41': ['--live541'], '5.40': ['--live540'], '5.39': ['--live539'], node: ['--node541'], spots: ['--spot541'] })
const STYLES = Object.freeze({ learned: 0, calls: 1, tight: 2, wild: 3, random: 4, shoves: 5, folds: 6, raises: 7, big: 8 })
const STEP = Object.freeze({ fold: 0, check: 1, call: 1, raise: 2 })
const CLASSES = 169, COMBOS = 1326
const MOST = 1024 * 1024                 // the longest answer in bytes that is read for the study library
const OLD_CHIPS = 8000000                // 5.39 refuses to calculate with more chips at one table

const isInt = Number.isSafeInteger
const sum = (list) => list.reduce((a, b) => a + b, 0)
const bad = (why) => { throw new Refusal('bad-reply', 'The solver answer was not usable: ' + why) }
const wrongSolver = (why) => { throw new Refusal('wrong-solver', why) }

// ------------------------------------------------------------------ the questions

const section = (name, numbers) => [name, numbers.length, ...numbers].join(' ')
/** Percent of the prizes in the unit of the older versions, 0.01 %. Rounded, so that 33.33 does not become 3332.9999999999995. */
const units = (percent) => Math.round(percent * 1e8) / 1e6

/** Everything that all modes of 5.41 want to know about the hand. cards: null when they do not matter. */
function hand541(p, { id, roll, seed, seat, cards }) {
  const h = p.hand
  return section('hand', [id, roll, seed, h.sb, h.bb, h.ante, h.bigBlindAnte ? 1 : 0, h.straddle, h.rake, h.rakeCap, h.dealer, seat, ...h.chips,
    ...(cards || [-1, -1]), p.board.length, ...p.board, h.actions.length, ...h.actions.flatMap((a) => [STEP[a.type], a.type === 'raise' ? a.amount : 0])])
}

function sections(p, o, more) {
  const out = [hand541(p, o)]
  if (p.prizes) out.push(section('prizes', p.prizes.map(units)))
  if (p.prizes && p.others) out.push(section('field', p.others.flatMap((x) => [x.chips, x.players])))
  if (o.adapt) out.push(section('adapt', [1, Math.round(o.adapt.z * 100), o.adapt.least]))
  if (o.adapt) for (const [seat, numbers] of Object.entries(o.seen || {})) if (Number(seat) !== o.seat) out.push(section('seen', [seat, ...numbers]))
  for (const [seat, weights] of Object.entries(p.ranges)) out.push(section('range', [seat, ...Array.from(weights, (w) => Math.round(w * 1000))]))
  return [...out, ...more].join(' ')
}

const styled = (p, seat) => Object.entries(p.styles).filter(([s]) => Number(s) !== seat).flatMap(([s, word]) => [s, STYLES[word]])

/** The prizes as the older versions want them: eight whole numbers of 0.01 %. They know only one table: with other tables they can count nothing but chips. */
const prizesOld = (p) => p.prizes && !p.others ? Object.freeze([...p.prizes.map((x) => Math.round(units(x))), ...NO_PRIZES].slice(0, SEATS)) : NO_PRIZES

/**
 * One decision, asked with the version of this name. also: a bet or a list of bets that are valued too (1: to call); 5.41 takes six of them, the older ones one.
 * Returns { version, args, wire, id, also, view, prizes, read(reply, build) -> the answer in the common form }.
 */
function live(p, { version = '5.41', id = 1, roll = 500, seed = 1, also = [], effort = 3, adapt = null, seen = null } = {}) {
  // to check is always one of the choices, so nobody has to ask for it (and 5.41 refuses that)
  const view = p.view, seat = view.seat, list = [...new Set([].concat(also || []))].filter((x) => x > (view.legal.canCheck ? 1 : 0)), prizes = prizesOld(p)
  if (version === '5.40') {
    const luck = { roll, seed }, extra = list[0] || 0
    const q = { version, args: ARGS[version], id, also: list, view, prizes, wire: D.wire(id, view, p.hand, { prizes, luck, also: extra }) }
    return { ...q, read: (reply, build) => common(D.check(reply, id, view, { build: build || reply?.build, prizes, luck, also: extra }), reply, version) }
  }
  if (version === '5.39') {
    // This version chooses its sizes by itself. A size of ours can still be valued: it is asked for as the smallest raise that is allowed.
    const size = list.find((x) => x > 1), mine = size ? { ...view, legal: { ...view.legal, minRaiseTo: size } } : view
    const q = { version, args: ARGS[version], id, also: list, view: mine, prizes, wire: D.wire539(id, mine, prizes) }, asked = (x) => x.type === 'raise' && x.amount === size ? { ...x, also: true } : x
    return { ...q, read: (reply, build) => { const x = common(D.check539(reply, id, mine, { build: build || reply?.build, prizes }), reply, version); return { ...x, choices: x.choices.map(asked) } } }
  }
  const against = styled(p, seat), wire = sections(p, { id, roll, seed, seat, cards: view.hero, adapt, seen },
    [...(list.length ? [section('also', list)] : []), ...(effort !== 2 ? [section('effort', [effort])] : []), ...(against.length ? [section('against', against)] : [])])
  return { version, args: ARGS[version], id, also: list, view, prizes: p.prizes, wire, read: (reply, build) => read541(reply, { id, roll, also: list, view, money: !!p.prizes, build: build || reply?.build, cap: p.cap, unknown: against.length ? [] : null }) }
}

/** The strategy for all hands at a decision. want: 'values', 'solved' (the river between two players), '5.40' (what the older version has learned). */
function node(p, { id = 1, seed = 1, want = [], effort = 2, adapt = null, seen = null } = {}) {
  const wants = [].concat(want || []).map((x) => ({ values: 1, solved: 2, '5.40': 3 })[x])
  if (wants.includes(undefined)) throw new TypeError('Unknown wish for a strategy')
  const wire = sections(p, { id, roll: 500, seed, seat: p.actor, cards: null, adapt, seen }, [...(effort !== 2 ? [section('effort', [effort])] : []), ...(wants.length ? [section('want', wants)] : [])])
  return { version: wants.includes(3) ? '5.40' : '5.41', args: ARGS.node, id, wire, read: (reply, build) => readNode(reply, { id, p, wants, build: build || reply?.build }) }
}

/** New situations for training: hands are dealt from here until the seat has to act on a street (0 to 3). p: a situation without actions. raises: [least, most] raises before the flop, null: any number. */
function spots(p, { id = 1, seed = 1, seat, street, number = 1, tries = 200000, raises = null }) {
  const against = styled(p, seat)
  const wire = sections(p, { id, roll: 500, seed, seat, cards: null }, [section('pick', [street, number, tries, ...(raises || [])]), ...(against.length ? [section('against', against)] : [])])
  return { version: '5.41', args: ARGS.spots, id, wire }
}

// ------------------------------------------------------------------ the answers

/** One form for the answers of all versions. unit: 'bb' values are chips, 'prize' values are 0.01 % of the prizes. What a version does not tell is null. */
function common(d, reply, version) {
  return { version, build: reply.build, method: d.exact ? 'exact' : d.samples ? 'played' : 'learned', samples: d.samples, gap: 0, unit: d.utility === 'ICM' ? 'prize' : 'bb', type: d.type, amount: d.amount, learned: d.learned, unknown: null, risk: null, ms: reply.ms,
    choices: d.choices.map((x) => ({ type: x.type, amount: x.amount, value: x.value, se: x.type === 'fold' && d.utility !== 'ICM' ? 0 : reply.se, share: x.share ?? null, learned: null, ...(x.also ? { also: true } : {}) })), assumed: d.assumed, adapted: [] }
}

/** Two bets above what anybody can still match are the same bet. most: the largest that is not. */
const same = (a, b, most) => a.type === b.type && (a.type !== 'raise' || Math.min(a.amount, most) === Math.min(b.amount, most))

/** Checks an answer of --live541 against its question. */
function read541(reply, { id, roll, also, view: c, money, build, cap, unknown }) {
  if (!reply || typeof reply !== 'object' || Array.isArray(reply)) bad('it is empty')
  if (reply.build !== build) wrongSolver('The answer came from another solver version')
  if (reply.mode !== '5.41' || reply.id !== id || reply.roll !== roll) wrongSolver('The answer belongs to another question')
  if (reply.utility !== (money ? 'ICM' : 'chips')) bad('it values something else than asked')
  for (const k of ['samples', 'se', 'gap', 'ms', 'unknown']) if (!Number.isFinite(reply[k]) || reply[k] < 0) bad('a number is missing')
  if (!['learned', 'exact', 'played', 'solved'].includes(reply.method) || typeof reply.learned !== 'boolean') bad('it does not say how it was found')
  if (money && !(Number.isFinite(reply.risk) && reply.risk > 0)) bad('the price of a lost chip is missing')
  if (!Array.isArray(reply.choices) || !reply.choices.length || reply.choices.length > 24) bad('the list of choices is missing')
  const met = new Set(), choices = reply.choices.map((x) => {
    if (!x || !Number.isFinite(x.value) || !Number.isFinite(x.se) || x.se < 0) bad('a choice has no value')
    if (![x.share, x.learned].every((y) => isInt(y) && y >= 0 && y <= 1000) || (x.also !== undefined && (x.also !== true || x.share !== 0))) bad('the shares of the choices are wrong')
    if (!D.markedRight(x)) bad('a remark about a choice is wrong')
    const why = D.illegal(x.type, x.amount, c), key = x.type + x.amount
    if (why) throw new Refusal('illegal', 'The solver listed an action that is not allowed: ' + why)
    if (met.has(key)) bad('a choice is listed twice')
    met.add(key)
    return { type: x.type, amount: x.amount, value: D.cut(x.value), se: D.cut(x.se), share: x.share, learned: x.learned, ...(Number.isFinite(x.noise) && x.noise >= 0 ? { noise: D.cut(x.noise) } : {}), ...D.marks(x) }
  })
  if (sum(choices.map((x) => x.share)) !== 1000) bad('the shares of the choices are wrong')
  let left = roll; const drawn = choices.find((x) => (left -= x.share) < 0)
  if (drawn.type !== reply.type || drawn.amount !== reply.amount) bad('the chosen action is not the one that was drawn')
  for (const x of also) if (!choices.some((y) => same(y, x === 1 ? { type: 'call', amount: 0 } : { type: 'raise', amount: x }, cap))) bad('a choice to value is missing')
  if (!Array.isArray(reply.assumed) || reply.assumed.length !== SEATS) bad('the hands of the opponents are missing')
  const assumed = reply.assumed.map((permille, seat) => ({ seat, permille }))
  if (assumed.some(({ seat, permille }) => !isInt(permille) || (c.rows[seat][3] || seat === c.seat ? permille !== -1 : permille < (unknown ? -1 : 0) || permille > 1000))) bad('the hands of the opponents are wrong')
  if (!Array.isArray(reply.adapted) || !reply.adapted.every((x) => isInt(x) && x >= 0 && x < SEATS)) bad('it does not say to whom it was adjusted')
  return { version: '5.41', build, method: reply.method, samples: reply.samples, gap: reply.gap, unit: money ? 'prize' : 'bb', type: reply.type, amount: reply.amount, learned: reply.learned, unknown: reply.unknown, risk: money ? reply.risk : null, ms: reply.ms,
    choices, assumed: assumed.filter((x) => x.permille >= 0), adapted: reply.adapted }
}

/** Checks an answer of --node541. shares[c][h] per mille, -1 where a hand is impossible or was never learned; ranges[seat][h] 0 to 1000. */
function readNode(reply, { id, p, wants, build }) {
  if (!reply || typeof reply !== 'object' || Array.isArray(reply)) bad('it is empty')
  if (reply.build !== build) wrongSolver('The answer came from another solver version')
  if (reply.mode !== 'node541' || reply.id !== id || reply.actor !== p.actor || reply.street !== D.STREETS.indexOf(p.street) || reply.pot !== p.pot) wrongSolver('The answer belongs to another question')
  const hands = p.street === 'preflop' ? CLASSES : COMBOS, table = (rows, n, fits) => Array.isArray(rows) && rows.length === n && rows.every((r) => Array.isArray(r) && r.length === hands && r.every(fits))
  if (!Array.isArray(reply.choices) || !reply.choices.length || reply.choices.length > 24) bad('the list of choices is missing')
  for (const x of reply.choices) { const why = D.illegal(x.type, x.amount, p.view); if (why) throw new Refusal('illegal', 'The solver listed an action that is not allowed: ' + why) }
  if (!table(reply.shares, reply.choices.length, (x) => isInt(x) && x >= -1 && x <= 1000)) bad('the shares are missing')
  if (reply.values !== undefined && !table(reply.values, reply.choices.length, (x) => x === null || Number.isFinite(x))) bad('the values are wrong')
  const seats = Object.keys(reply.ranges || {}).map(Number)
  if (seats.length !== p.live.length || !seats.every((s) => p.live.includes(s)) || !table(Object.values(reply.ranges), seats.length, (x) => isInt(x) && x >= 0 && x <= 1000)) bad('the hands of the players are missing')
  const old = wants.includes(3)
  if (reply.method !== (old ? 'learned 5.40' : reply.method === 'solved' && wants.includes(2) ? 'solved' : 'learned')) bad('it does not say how it was found')
  return { version: old ? '5.40' : '5.41', build, method: old ? 'learned' : reply.method, gap: Number.isFinite(reply.gap) ? reply.gap : 0, unit: reply.utility === 'ICM' ? 'prize' : 'bb', ms: reply.ms,
    choices: reply.choices.map((x) => ({ type: x.type, amount: x.amount })), shares: reply.shares, values: reply.values || null, ranges: reply.ranges }
}

module.exports = { VERSIONS, ARGS, STYLES, STEP, CLASSES, COMBOS, MOST, OLD_CHIPS, PRIZE_POOL, section, live, node, spots, same, read541, readNode }
