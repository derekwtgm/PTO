'use strict'
// What the live solver is asked, and how its answer is checked before anything happens at a table.
// Pure functions. Used for the simulator and for platforms with an official bot interface.
const { Refusal } = require('./errors.js')

const LIMIT_MS = 1500                    // from the start of a player's turn to the confirmed action
const SOLVER_BUILD = 'd93991ba8df8340a'  // EightMax 5.39
const SEATS = 8                          // the solver always takes eight seats; missing ones are empty and folded
const WEIGHTS = [100, 85, 65, 40]        // how often opponents hold strong pairs / other pairs / suited / other hands (5.39 default)
const NO_PRIZES = Object.freeze(new Array(SEATS).fill(0))
const STREETS = Object.freeze(['preflop', 'flop', 'turn', 'river'])

const isInt = Number.isSafeInteger
const TENTHS = new Intl.NumberFormat('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }), WHOLE = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
/** Chips in words, rounded exactly as the dashboard does it: "2.5 BB", "1,000 BB". */
const inBlinds = (chips, bb) => (chips / bb >= 999.95 ? WHOLE : TENTHS).format(chips / bb) + ' BB'
/** The table and the solver know only "raise". In words it is a bet when nobody has bet yet after the flop: the player could also have checked. */
const unbet = (d) => d.street !== 'preflop' && (d.choices || []).some((x) => x.type === 'check')
const refuse = (code, message) => { throw new Refusal(code, message) }

/**
 * The view of the acting player: own cards, board, everybody's chips, the legal actions. The cards of the other
 * players are not in it, so they cannot reach the solver.
 */
function capture(t) {
  const legal = t.legal()
  if (!legal) refuse('not-playing', 'No player has to act at this table')
  return {
    seat: t.actor, street: t.street, hero: t.players[t.actor].cards.slice(), board: t.board.slice(),
    currentBet: t.currentBet, bb: t.blinds.bb, pot: t.pot(),
    rows: Array.from({ length: SEATS }, (_, i) => { const p = t.players[i]; return p ? [p.stack, p.bet, p.total, p.folded ? 1 : 0] : [0, 0, 0, 1] }),
    legal: { canCheck: legal.canCheck, callAmount: legal.callAmount, canRaise: legal.canRaise, minRaiseTo: legal.minRaiseTo, maxRaiseTo: legal.maxRaiseTo },
  }
}

/** The line for "mwcli --live539". prizes: eight amounts from first place down, or all 0 to value chips. */
function wire(id, c, prizes = NO_PRIZES) {
  return [id, c.seat, c.board.length, c.currentBet, c.legal.canRaise ? c.legal.minRaiseTo : 0, ...c.hero, ...c.board,
    ...c.rows.flat(), 1, ...prizes, ...new Array(SEATS).fill(WEIGHTS).flat()].join(' ')
}

/** Why an action is not allowed here, or null. */
function illegal(type, amount, c) {
  const l = c.legal
  if (type === 'raise') {
    if (!l.canRaise) return 'raising is closed'
    if (!isInt(amount) || amount <= c.currentBet || amount > l.maxRaiseTo) return 'the raise is outside the limits'
    return amount >= l.minRaiseTo || amount === l.maxRaiseTo ? null : 'the raise is below the minimum'
  }
  if (amount !== 0) return 'only a raise has an amount'
  if (type === 'check') return l.canCheck ? null : 'there is a bet to answer'
  if (type === 'call' || type === 'fold') return l.canCheck ? 'there is nothing to ' + (type === 'call' ? 'call' : 'fold to') : null
  return 'the action is unknown'
}

/** What the player puts in now with a legal action. */
const paidFor = (type, amount, c) => type === 'call' ? c.legal.callAmount : type === 'raise' ? amount - c.rows[c.seat][1] : 0

/**
 * Checks a solver answer against the question it belongs to. Returns the decision, or throws a Refusal:
 * wrong-solver (another program or another question), unsupported (not enough samples behind it), bad-reply, illegal.
 */
function check(reply, id, c, { build = SOLVER_BUILD, prizes = NO_PRIZES } = {}) {
  const bad = (why) => refuse('bad-reply', 'The solver answer was not usable: ' + why)
  if (!reply || typeof reply !== 'object' || Array.isArray(reply)) bad('it is empty')
  if (reply.build !== build) refuse('wrong-solver', 'The answer came from another solver version')
  if (reply.id !== id) refuse('wrong-solver', 'The answer belongs to another question')
  if (reply.utility !== (prizes[0] > 0 ? 'ICM' : 'chips')) bad('it values something else than asked')
  for (const k of ['continueEV', 'se', 'ms']) if (!Number.isFinite(reply[k]) || (k !== 'continueEV' && reply[k] < 0)) bad('a number is missing')
  // two players left on the river: every possible hand is counted; otherwise 16,384 deals, 32,768 when it is close
  const live = c.rows.filter((r) => !r[3]).length, exact = c.board.length === 5 && live === 2
  const supported = exact ? reply.exact === true && isInt(reply.samples) && reply.samples > 0 && reply.samples <= 990
    : reply.exact === false && reply.samples === (reply.extended === true ? 32768 : 16384)
  if (!supported) refuse('unsupported', 'The answer is not based on enough calculated hands')
  if (!Array.isArray(reply.choices) || !reply.choices.length || reply.choices.length > 8) bad('the list of choices is missing')
  const seen = new Set()
  let chosen = null
  for (const x of reply.choices) {
    if (!x || !Number.isFinite(x.value)) bad('a choice has no value')
    const why = illegal(x.type, x.amount, c), key = x.type + x.amount
    if (why) refuse('illegal', 'The solver listed an action that is not allowed: ' + why)
    if (seen.has(key)) bad('a choice is listed twice')
    seen.add(key)
    if (x.type === reply.type && x.amount === reply.amount) chosen = x
  }
  if (!chosen) refuse('illegal', 'The chosen action is not one of the possible choices')
  if (reply.choices.some((x) => x.value > chosen.value + 1e-9)) bad('the chosen action is not the best of the list')
  const paid = paidFor(reply.type, reply.amount, c)
  return { type: reply.type, amount: reply.amount, paid, allIn: paid > 0 && paid === c.rows[c.seat][0],
    samples: reply.samples, exact: reply.exact, close: reply.extended === true, value: chosen.value, se: reply.se, solverMs: reply.ms,
    utility: reply.utility, choices: reply.choices.map((x) => ({ type: x.type, amount: x.amount, value: x.value })) }
}

module.exports = { LIMIT_MS, SOLVER_BUILD, SEATS, WEIGHTS, NO_PRIZES, STREETS, capture, wire, illegal, paidFor, check, inBlinds, unbet }
