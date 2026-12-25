'use strict'
// What the live solver is asked, and how its answer is checked before anything happens at a table (SPEC.md 4.1).
// Pure functions. Used for the simulator and for platforms with an official bot interface.
const { Refusal } = require('./errors.js')
const { PRIZE_POOL } = require('./config.js')

const LIMIT_MS = 1500                    // from the start of a player's turn to the confirmed action
const SEATS = 8                          // the solver always takes eight seats; missing ones are empty
const WEIGHTS = [100, 85, 65, 40]        // 5.39: how often opponents hold strong pairs / other pairs / suited / other hands
const NO_PRIZES = Object.freeze(new Array(SEATS).fill(0))
const STREETS = Object.freeze(['preflop', 'flop', 'turn', 'river'])
const STEP = Object.freeze({ fold: 0, check: 1, call: 1, raise: 2 })

const isInt = Number.isSafeInteger
const TENTHS = new Intl.NumberFormat('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }), WHOLE = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
/** Chips in words, rounded exactly as the dashboard does it: "2.5 BB", "1,000 BB". */
const inBlinds = (chips, bb) => (chips / bb >= 999.95 ? WHOLE : TENTHS).format(chips / bb) + ' BB'
/** The table and the solver know only "raise". In words it is a bet when nobody has bet yet after the flop: the player could also have checked. */
const unbet = (d) => d.street !== 'preflop' && (d.canCheck === true || (d.choices || []).some((x) => x.type === 'check'))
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

/**
 * The line for "mwcli --live540". hand: what everybody at the table has seen of this hand,
 * { sb, bb, ante, bigBlindAnte, straddle, rake (per mille), rakeCap, dealer, chips (before the hand, by seat), actions: [{type, amount}] }.
 * luck: { roll 0..999, seed }. also: what is valued too, although the solver might not consider it: 0 nothing, 1 to call, else a raise.
 */
function wire(id, c, hand, { prizes = NO_PRIZES, luck, also = 0 }) {
  const chips = Array.from({ length: SEATS }, (_, i) => hand.chips[i] || 0)
  return [id, luck.roll, luck.seed, hand.sb, hand.bb, hand.ante, hand.bigBlindAnte ? 1 : 0, hand.straddle || 0, hand.rake || 0, hand.rakeCap || 0, hand.dealer, c.seat, ...chips,
    ...c.hero, c.board.length, ...c.board, ...prizes, also, hand.actions.length, ...hand.actions.flatMap((a) => [STEP[a.type], a.type === 'raise' ? a.amount : 0])].join(' ')
}

/** The line for "mwcli --live539". prizes: eight amounts from first place down, or all 0 to value chips. */
function wire539(id, c, prizes = NO_PRIZES) {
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
const bad = (why) => refuse('bad-reply', 'The solver answer was not usable: ' + why)

/** What both ways of deciding have in common: the answer belongs to the question, and every choice in it is possible. */
function sameQuestion(reply, id, c, build, prizes, numbers) {
  if (!reply || typeof reply !== 'object' || Array.isArray(reply)) bad('it is empty')
  if (reply.build !== build) refuse('wrong-solver', 'The answer came from another solver version')
  if (reply.id !== id) refuse('wrong-solver', 'The answer belongs to another question')
  if (reply.utility !== (prizes[0] > 0 ? 'ICM' : 'chips')) bad('it values something else than asked')
  for (const k of numbers) if (!Number.isFinite(reply[k]) || (k !== 'continueEV' && reply[k] < 0)) bad('a number is missing')
  if (!Array.isArray(reply.choices) || !reply.choices.length || reply.choices.length > 8) bad('the list of choices is missing')
  const seen = new Set()
  for (const x of reply.choices) {
    if (!x || !Number.isFinite(x.value)) bad('a choice has no value')
    const why = illegal(x.type, x.amount, c), key = x.type + x.amount
    if (why) refuse('illegal', 'The solver listed an action that is not allowed: ' + why)
    if (seen.has(key)) bad('a choice is listed twice')
    seen.add(key)
  }
  const chosen = reply.choices.find((x) => x.type === reply.type && x.amount === reply.amount)
  if (!chosen) refuse('illegal', 'The chosen action is not one of the possible choices')
  return chosen
}

const decided = (reply, c, chosen) => {
  const paid = paidFor(reply.type, reply.amount, c)
  return { type: reply.type, amount: reply.amount, paid, allIn: paid > 0 && paid === c.rows[c.seat][0], samples: reply.samples, close: (reply.mode === '5.40' ? reply.close : reply.extended) === true, value: chosen.value, se: reply.se, solverMs: reply.ms, utility: reply.utility }
}

/**
 * Checks an answer of solver 5.40 against the question it belongs to. Returns the decision, or throws a Refusal:
 * wrong-solver (another program or another question), unsupported (not enough samples behind it), bad-reply, illegal.
 */
function check(reply, id, c, { build, prizes = NO_PRIZES, luck, also = 0 }) {
  const chosen = sameQuestion(reply, id, c, build, prizes, ['se', 'ms', 'samples'])
  if (reply.mode !== '5.40' || reply.roll !== luck.roll) refuse('wrong-solver', 'The answer belongs to another question')
  for (const k of ['learned', 'extended', 'close']) if (typeof reply[k] !== 'boolean') bad('a remark is missing')
  if (reply.close && !reply.extended) bad('a close decision was not looked at longer')
  const own = reply.choices.filter((x) => x.also === undefined), extra = reply.choices.filter((x) => x.also !== undefined)
  const asked = (x) => also === 1 ? x.type === 'call' : x.type === 'raise' && x.amount === also
  if (extra.length > 1 || extra.some((x) => x.also !== true || x.share !== 0 || !asked(x))) bad('it lists a choice nobody asked for')
  if (also && !reply.choices.some(asked)) bad('the choice to value is missing')
  if (reply.samples !== (reply.choices.length === 1 ? 0 : reply.extended ? 16384 : 4096)) refuse('unsupported', 'The answer is not based on enough calculated hands')
  if (!own.every((x) => isInt(x.share) && x.share >= 0 && x.share <= 1000) || own.reduce((a, x) => a + x.share, 0) !== 1000) bad('the shares of the choices are wrong')
  let left = luck.roll
  if (own.find((x) => (left -= x.share) < 0) !== chosen) bad('the chosen action is not the one that was drawn')
  if (!Array.isArray(reply.assumed) || reply.assumed.length !== SEATS) bad('the hands of the opponents are missing')
  const assumed = reply.assumed.map((permille, seat) => ({ seat, permille }))
  if (assumed.some(({ seat, permille }) => !isInt(permille) || (c.rows[seat][3] || seat === c.seat ? permille !== -1 : permille < 0 || permille > 1000))) bad('the hands of the opponents are wrong')
  return { ...decided(reply, c, chosen), exact: false, mode: '5.40', learned: reply.learned,
    choices: reply.choices.map((x) => ({ type: x.type, amount: x.amount, value: x.value, share: x.share, ...(x.also ? { also: true } : {}) })), assumed: assumed.filter((x) => x.permille >= 0) }
}

/** The same for an answer of the old way of deciding: the best number is taken. */
function check539(reply, id, c, { build, prizes = NO_PRIZES }) {
  const chosen = sameQuestion(reply, id, c, build, prizes, ['continueEV', 'se', 'ms'])
  // two players left on the river: every possible hand is counted; otherwise 16,384 deals, 32,768 when it is close
  const live = c.rows.filter((r) => !r[3]).length, exact = c.board.length === 5 && live === 2
  const supported = exact ? reply.exact === true && isInt(reply.samples) && reply.samples > 0 && reply.samples <= 990
    : reply.exact === false && reply.samples === (reply.extended === true ? 32768 : 16384)
  if (!supported) refuse('unsupported', 'The answer is not based on enough calculated hands')
  if (reply.choices.some((x) => x.value > chosen.value + 1e-9)) bad('the chosen action is not the best of the list')
  return { ...decided(reply, c, chosen), exact: reply.exact, mode: '5.39', learned: true, choices: reply.choices.map((x) => ({ type: x.type, amount: x.amount, value: x.value, share: null })), assumed: [] }
}

/** A decision as the dashboard shows it (SPEC.md section 6). d: a record of the history (SPEC.md 4.4). */
function shown(d) {
  const prize = d.utility === 'ICM', unit = (x) => x === null || x === undefined ? null : prize ? x / (PRIZE_POOL / 100) : x / d.bb
  return { id: d.id, by: d.by, seat: d.seat, position: d.position, street: d.street, cards: d.cards, board: d.board, type: d.type, amount: d.amount, paid: d.paid, allIn: d.allIn, bb: d.bb,
    ms: d.ms, solverMs: d.solverMs, waitMs: d.waitMs, samples: d.samples, exact: d.exact, close: d.close, mode: d.mode, learned: d.learned, evUnit: prize ? 'prize' : 'bb', ev: unit(d.value),
    choices: d.choices.map((x) => ({ type: x.type, amount: x.amount, ev: unit(x.value), share: x.share === null || x.share === undefined ? null : x.share / 10, chosen: x.type === d.type && x.amount === d.amount, ...(x.also ? { also: true } : {}) })),
    assumed: (d.assumed || []).map((x) => ({ seat: x.seat, percent: x.permille / 10 })), ...(d.by === 'you' ? { best: d.best, loss: unit(d.loss) } : {}) }
}

module.exports = { LIMIT_MS, SEATS, WEIGHTS, NO_PRIZES, STREETS, PRIZE_POOL, capture, wire, wire539, illegal, paidFor, check, check539, shown, inBlinds, unbet }
