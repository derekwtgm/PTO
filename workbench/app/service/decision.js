'use strict'
// What the live solver is asked, and how its answer is checked before anything happens at a table (SPEC.md 4.1).
// Pure functions. Used for the simulator and for platforms with an official bot interface.
const { Refusal } = require('./errors.js')
const { PRIZE_POOL, STYLES } = require('./config.js')

const LIMIT_MS = 1500                    // from a question to the solver to the confirmed action: a later answer is never used, and the solver is asked again. A whole decision, with all its tries, should not take longer either
const ASLEEP_MS = 10000                  // longer than any busy PC lets a timer wait: it was asleep or did not react
const SEATS = 8                          // the solver always takes eight seats; missing ones are empty
const WEIGHTS = [100, 85, 65, 40]        // 5.39: how often opponents hold strong pairs / other pairs / suited / other hands
const NO_PRIZES = Object.freeze(new Array(SEATS).fill(0))
const STREETS = Object.freeze(['preflop', 'flop', 'turn', 'river'])
const STEP = Object.freeze({ fold: 0, check: 1, call: 1, raise: 2 })
const KNOWN = 141                        // so many whole numbers of --read541 say what is known about a player
const TRAITS = Object.freeze(['plays', 'raises', 'allin', 'folds', 'calls', 'size'])
// Of which kinds of decisions they speak, as in solver/modes541.hpp: 0 to 2 before the flop (nobody has raised, one raise, more than that), 3 to 5 after it (no bet, a bet, a raise). The size speaks of the raises.
const KINDS = Object.freeze({ plays: [0, 1], raises: [0, 1, 2, 3, 4, 5], allin: [0, 1, 2, 3, 4, 5], folds: [1, 2, 4, 5], calls: [1, 2, 4, 5] })
const MOST_SAMPLES = Object.freeze([4096, 8192, 16384, 65536, 262144])      // 5.41: the most hands that are played out for one decision, by effort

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
 * How the questions of 5.41 and 5.40 begin and end. hand: what everybody at the table has seen of this hand,
 * { sb, bb, ante, bigBlindAnte, straddle, rake (per mille), rakeCap, dealer, chips (before the hand, by seat), actions: [{type, amount}] }.
 * luck: { roll 0..999, seed }.
 */
const opening = (id, c, hand, luck) => [id, luck.roll, luck.seed, hand.sb, hand.bb, hand.ante, hand.bigBlindAnte ? 1 : 0, hand.straddle || 0, hand.rake || 0, hand.rakeCap || 0, hand.dealer, c.seat,
  ...Array.from({ length: SEATS }, (_, i) => hand.chips[i] || 0), ...c.hero, c.board.length, ...c.board]
const steps = (hand) => [hand.actions.length, ...hand.actions.flatMap((a) => [STEP[a.type], a.type === 'raise' ? a.amount : 0])]
/** Several parts of a question for 5.41, each with its name and how many numbers follow. A part without numbers is left out. */
const sections = (parts) => parts.filter(([, list]) => list.length).map(([name, list]) => name + ' ' + list.length + ' ' + list.join(' ')).join(' ')
/** What somebody has to know who asks 5.41 about a hand with prize money: the prizes that can still be won, and the players at other tables. */
const money = (prizes, field) => [['prizes', prizes.filter((x) => x > 0)], ['field', field.flat()]]
/** What is known about the players, and when it counts. trust: { z, least } or null; seen: by seat the numbers of --read541 or nothing. */
const habits = (trust, seen, own) => trust ? [['adapt', [1, Math.round(trust.z * 100), trust.least]], ...seen.flatMap((x, seat) => x && seat !== own ? [['seen', [seat, ...x]]] : [])] : []

/** The highest bet of the player to act that somebody can still match, as 5.41 names it when it goes all-in. A user who bets more has made the same bet. */
const matched = (amount, c) => {
  const { minRaiseTo, maxRaiseTo } = c.legal, richest = Math.max(0, ...c.rows.map(([stack, bet, , out], seat) => out || !stack || seat === c.seat ? 0 : stack + bet))
  return amount > 1 ? Math.min(amount, maxRaiseTo, Math.max(minRaiseTo, richest)) : amount
}
/** Two raises that are only rounded in another way: they differ by no more than a thirtieth, or by what the buttons of the page (a twentieth of a big blind) and the solver (a fortieth) round together. To go all-in is never a rounded size. */
const nearly = (a, b, c) => a === b || (Math.abs(a - b) <= Math.max((Math.max(a, b) - c.currentBet) / 30, c.bb * 0.075) && Math.max(a, b) < matched(c.legal.maxRaiseTo, c))
/** The one rule for "this is the same bet": nobody can match more than the smaller one, or both are only rounded in another way. That the page writes the same number for both is not needed: of a pot of 5.5 BB the solver bets three quarters as 4.15, written 4.2, and the button sends 4.1. a, b: raises, in chips; c: the view of the player to act. */
const sameBet = (a, b, c) => matched(a, c) === matched(b, c) || nearly(a, b, c)
/**
 * An answer in which a raise that somebody has made, or asked about, stands only once. When it is the same bet as one of the solver's own sizes, that choice counts, with its value and with how often the solver takes it, under the
 * amount of this raise, and the line that was only valued goes. Else the page would say of one bet that it is the best choice and that it is never made.
 */
function asMade(answer, amount, c) {
  const far = (x) => Math.abs(x.amount - amount), own = answer.choices.filter((x) => x.type === 'raise' && !x.also && sameBet(x.amount, amount, c)).sort((a, b) => far(a) - far(b))[0]; if (!own || !far(own)) return answer
  const named = (x) => x.type === 'raise' && x.amount === own.amount ? { ...x, amount } : x; return { ...named(answer), choices: answer.choices.filter((x) => x.type !== 'raise' || x.amount !== amount).map(named) }
}

/**
 * The line for "mwcli --live541". prizes: what the places still to be won pay, the first one first; field: other players of the tournament as
 * [chips, how many]. also: a choice that is valued too, although nobody takes it: 0 nothing, 1 to call, else a raise. effort 0..4: how much is
 * calculated. style: the name of a practice opponent, who acts without calculating. trust, seen: see habits().
 */
function wire541(id, c, hand, { prizes = NO_PRIZES, field = [], luck, also = 0, effort = 2, style = null, trust = null, seen = [] }) {
  return sections([['hand', [...opening(id, c, hand, luck), ...steps(hand)]], ...money(prizes, field),
    ...(style ? [['style', [STYLES[style]]]] : [...habits(trust, seen, c.seat), ['also', also ? [matched(also, c)] : []], ['effort', effort === 2 ? [] : [effort]]])])
}

/** The line for "mwcli --read541": a whole finished hand and what was known before it. board: as far as it was dealt; shown: [seat, card, card] of everybody who showed. */
function wireRead(id, hand, { board, shown, prizes = NO_PRIZES, field = [], trust, seen }) {
  return sections([['hand', [...opening(id, { seat: hand.dealer, hero: [-1, -1], board }, hand, { roll: 0, seed: 0 }), ...steps(hand)]], ...money(prizes, field), ...habits(trust, seen, null), ['shown', shown.flat()]])
}

/** The line for "mwcli --live540". prizes: eight amounts from first place down, or all 0 to value chips. */
function wire(id, c, hand, { prizes = NO_PRIZES, luck, also = 0 }) { return [...opening(id, c, hand, luck), ...prizes, also, ...steps(hand)].join(' ') }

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

/** What the answers of all versions have in common: the answer belongs to the question, and every choice in it is possible. most: so many choices it can have. */
function sameQuestion(reply, id, c, build, prizes, numbers, most = 8) {
  if (!reply || typeof reply !== 'object' || Array.isArray(reply)) bad('it is empty')
  if (reply.build !== build) refuse('wrong-solver', 'The answer came from another solver version')
  if (reply.id !== id) refuse('wrong-solver', 'The answer belongs to another question')
  if (reply.utility !== (prizes[0] > 0 ? 'ICM' : 'chips')) bad('it values something else than asked')
  for (const k of numbers) if (!Number.isFinite(reply[k]) || (k !== 'continueEV' && reply[k] < 0)) bad('a number is missing')
  if (!Array.isArray(reply.choices) || !reply.choices.length || reply.choices.length > most) bad('the list of choices is missing')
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

/** also: a choice that is only valued. rare: a raise that 5.41 never makes itself, so how the others answer it is only estimated; it stands in an answer only when somebody asked for it. */
const marks = (x) => ({ ...(x.also ? { also: true } : {}), ...(x.rare ? { rare: true } : {}) }), markedRight = (x) => x.rare === undefined || (x.rare === true && x.also === true && x.type === 'raise')
/** The own choices of an answer of 5.41 or 5.40, after a look at the one that is only valued: it is there when it was asked for, and nothing takes it. */
function onlyAsked(reply, also) {
  const extra = reply.choices.filter((x) => x.also !== undefined), asked = (x) => also === 1 ? x.type === 'call' : x.type === 'raise' && x.amount === also
  if (extra.length > 1 || extra.some((x) => x.also !== true || x.share !== 0 || !asked(x))) bad('it lists a choice nobody asked for')
  if (also && !reply.choices.some(asked)) bad('the choice to value is missing')
  return reply.choices.filter((x) => x.also === undefined)
}

const permille = (x) => isInt(x) && x >= 0 && x <= 1000, isError = (x) => Number.isFinite(x) && x >= 0      // isError: a standard error
/** The shares of the choices make a whole, and the chosen one is the one that the number of the question picks among them. */
function drawn(own, chosen, luck) {
  if (!own.every((x) => permille(x.share)) || own.reduce((a, x) => a + x.share, 0) !== 1000) bad('the shares of the choices are wrong')
  let left = luck.roll
  if (own.find((x) => (left -= x.share) < 0) !== chosen) bad('the chosen action is not the one that was drawn')
}

/** How many of all possible hands each opponent can still hold; a number stands exactly for those who are in the hand. nobody: a practice opponent does not think about it. */
function holding(reply, c, nobody = false) {
  if (!Array.isArray(reply.assumed) || reply.assumed.length !== SEATS) bad('the hands of the opponents are missing')
  reply.assumed.forEach((x, seat) => { if (nobody || c.rows[seat][3] || seat === c.seat ? x !== -1 : !permille(x)) bad('the hands of the opponents are wrong') })
  return reply.assumed.map((permille, seat) => ({ seat, permille })).filter((x) => x.permille >= 0)
}

const decided = (reply, c, chosen, close) => {
  const paid = paidFor(reply.type, reply.amount, c)
  return { type: reply.type, amount: reply.amount, paid, allIn: paid > 0 && paid === c.rows[c.seat][0], samples: reply.samples, close, value: chosen.value, se: reply.se, solverMs: reply.ms, utility: reply.utility }
}

/**
 * Checks an answer of solver 5.41 against the question it belongs to. Returns the decision, or throws a Refusal:
 * wrong-solver (another program or another question), unsupported (not calculated as it must be here), bad-reply, illegal.
 */
function check541(reply, id, c, { build, prizes = NO_PRIZES, luck, also = 0, effort = 2, style = null, trust = null, seen = [] }) {
  const chosen = sameQuestion(reply, id, c, build, prizes, ['se', 'ms', 'samples', 'unknown'], 24), { choices, method, gap } = reply, won = prizes[0] > 0
  if (reply.mode !== '5.41' || reply.roll !== luck.roll) refuse('wrong-solver', 'The answer belongs to another question')
  if (typeof reply.learned !== 'boolean' || !(reply.unknown <= 1) || !Number.isFinite(gap)) bad('a remark is missing')
  if (won ? !(Number.isFinite(reply.risk) && reply.risk > 0.999) : reply.risk !== undefined) bad('the risk does not belong to this question')
  if (!choices.every((x) => permille(x.learned) && isError(x.se) && (x.noise === undefined || isError(x.noise)))) bad('a number of a choice is missing')
  if (!choices.every(markedRight)) bad('a remark about a choice is wrong')
  const to = matched(also, c), own = onlyAsked(reply, to), two = c.rows.filter((r) => !r[3]).length === 2
  // nothing is claimed that cannot be so: "exact" only where a call ends the betting between two players, "solved" only on the river between two, a style only when it was asked for
  const fits = style || method === 'style' ? style && method === 'style' && reply.samples === 0
    : method === 'learned' ? choices.length === 1 && reply.samples === 0
      : method === 'exact' ? two && choices.every((x) => x.type === 'fold' || x.type === 'call') && reply.samples === 0
        : method === 'solved' ? two && c.board.length === 5 && isInt(reply.samples) && reply.samples > 0
          : method === 'played' && choices.length > 1 && isInt(reply.samples) && reply.samples > 0 && reply.samples <= MOST_SAMPLES[effort]
  if (!fits || (method !== 'solved' && gap !== 0) || Math.abs(gap) > 1) refuse('unsupported', 'The answer was not calculated in a way that fits this situation')
  drawn(own, chosen, luck)
  const assumed = holding(reply, c, !!style), { adapted } = reply
  if (!Array.isArray(adapted) || new Set(adapted).size !== adapted.length || !adapted.every((seat) => trust && !style && seen[seat] && assumed.some((x) => x.seat === seat))) bad('it adjusts to a player nobody knows')
  // Nothing was calculated for a practice opponent, so their choices have no value. Close: two choices are about equally good, so both are really taken.
  const value = (x) => style ? null : cut(x), close = !style && own.filter((x) => x.share >= 250).length > 1, named = (x) => to > 1 && x.type === 'raise' && x.amount === to ? also : x.amount      // the bet that was asked about has the amount it was asked with
  return { ...decided({ ...reply, amount: named(reply) }, c, chosen, close), value: value(chosen.value), se: cut(reply.se), exact: method === 'exact', mode: '5.41', learned: reply.learned,
    choices: choices.map((x) => ({ type: x.type, amount: named(x), value: value(x.value), share: x.share, learned: x.learned, se: cut(x.se), ...(x.noise === undefined ? {} : { noise: cut(x.noise) }), ...marks(x) })), assumed,
    method, gap: Math.max(0, cut(gap, 5)), adapted: adapted.slice(), ...(won ? { risk: cut(reply.risk) } : {}), ...(style ? { style } : {}) }
}
/** What the solver itself does so often (per mille), or more often than anything else, is a matter of taste as long as it costs no more than a small mistake: so many big blinds or this part of the pot, whichever is more. */
const OFTEN = 250, SMALL = Object.freeze([0.5, 0.04])
/**
 * Two witnesses are heard before a play is called a mistake: the calculation, and the strategy that 5.41 has learned. itself(): how often that strategy does the same, per mille. A raise counts as the same whatever its size, as long
 * as the strategy really makes such raises here: how much more one size wins than another hangs on how often the others pay it, and that is only assumed. The strategy is no witness (0) where it has never learned the situation,
 * or where the calculation knows more about the others than it does: when it has adjusted to one of them, or when their hands or ways of playing were given.
 * A fold or a call that 5.41 now takes at least every second time (MOSTLY) counts as well. Against an all-in before the flop from somebody it does not know, mostly at least as many hands go on as it has learned, the best ones first (Live::guard in
 * solver/live541.hpp). These are not always the hands that go on by heart, and the estimate can speak against them. Nobody has made a mistake who does what the solver does itself.
 */
const MOSTLY = 500, itself = (d, own, given = false) => !d.learned || given || d.adapted?.length ? 0 : own.type === 'raise' ? own.rare ? 0 : d.choices.reduce((n, x) => n + (x.type === 'raise' && !x.rare ? x.learned || 0 : 0), 0)
  : own.type !== 'check' && Number.isFinite(own.learned) && own.share >= MOSTLY ? Math.max(own.learned, own.share) : own.learned || 0
/** What of a loss counts: a play that the learned strategy makes itself in one of ten cases or more costs no more than a small mistake, whatever the calculation says. lost: in the unit of the answer; rate: what a chip is worth in that unit. */
const SELF = 100, held = (d, own, lost, { bb, pot, rate = 1, given = false }) => itself(d, own, given) >= SELF ? Math.min(lost, Math.max(SMALL[0] * bb, SMALL[1] * pot) * rate) : lost
/** Three digits after the point say more than a value is good for, and the history stays small. Never -0: a file does not know it. The study library rounds the same way, else the two could disagree at a limit. */
const cut = (x, digits = 3) => Math.round(x * 10 ** digits) / 10 ** digits + 0

/**
 * Can these numbers, thousandths as --read541 tells them, come from hands that were read? The twin of Seen::sound() in solver/model541.hpp: the solver refuses others, so numbers from a damaged file would stop
 * the table at its next question. In this order: hands; for each of 6 kinds of decisions and 4 actions how often they did it, how often it was usual, the variance of that, how much more likely it is and how sure that is;
 * raises before and after the flop, and their sizes; what shown cards say (5), how many were shown; and the evidence (10).
 */
function possible(x) {
  if (!Array.isArray(x) || x.length !== KNOWN || !x.every(isInt)) return false
  const some = 2 + x[0] / 500, within = (i, low, high) => x[i] >= low - 1 && x[i] <= high + 1, all = (from, count, low, high) => { for (let i = from; i < from + count; i++) if (!within(i, low, high)) return false; return true }
  if (!within(0, 0, 1e10) || !all(1, 48, 0, 1e12) || !all(73, 24, -9000, 9000) || !all(97, 24, 1000, 40000) || !all(121, 2, 0, 1e12) || !all(125, 5, -1e9, 1e9) || !within(130, 0, 1e10) || !all(131, 10, -20000, 16000)) return false
  for (let i = 49; i < 73; i++) if (!within(i, 0, x[i - 24] + some)) return false
  return [0, 1].every((i) => within(123 + i, -3 * x[121 + i] - some, 3 * x[121 + i] + some))
}

/** What the answer of --read541 says about each player, or a Refusal. players: the seats that were in the hand; seen: what was known before it. */
function checkRead(reply, id, { build, players, seen }) {
  if (!reply || typeof reply !== 'object' || Array.isArray(reply)) bad('it is empty')
  if (reply.build !== build || reply.id !== id || reply.mode !== 'read541') refuse('wrong-solver', 'The answer belongs to another question')
  if (!Array.isArray(reply.seats) || reply.seats.map((x) => x?.seat).join() !== players.join()) bad('it does not name the players of the hand')
  const count = (x) => isInt(x) && x >= 0
  return reply.seats.map(({ seat, hands, decisions, loose, used, sure, needed, traits, seen: now }) => {
    if (!possible(now) || now[0] !== hands * 1000 || hands !== (seen[seat] ? seen[seat][0] / 1000 : 0) + 1) bad('the numbers of a player are wrong')
    if (!count(decisions) || !Number.isFinite(loose) || loose < 0 || loose > 1 || typeof used !== 'boolean' || ![sure, needed].every((x) => Number.isFinite(x) && x >= 0 && x <= 100)) bad('a number of a player is missing')
    const told = TRAITS.map((name) => { const { did, usual, z, counts } = traits?.[name] || {}; if (![did, usual, z].every(Number.isFinite) || typeof counts !== 'boolean') bad('a number of a player is missing'); return [name, { did: cut(did, 1), usual: cut(usual, 1), z: cut(z, 2), counts }] })
    return { seat, hands, decisions, loose: cut(loose), used, sure: cut(sure, 1), needed: cut(needed, 1), traits: Object.fromEntries(told), seen: now.slice() }
  })
}

/**
 * How many decisions stand behind each of the six numbers, and how many of them are of the same kind at most: { decisions, most }. seen: what is known about a player. "Calls 100 of 100 times" can come from a single one,
 * and the solver uses a number only when it has seen enough decisions of one kind (Trust::least). So whoever shows these numbers must show this as well.
 */
const behind = (seen) => Object.fromEntries(TRAITS.map((name) => {
  const all = (list) => list.reduce((n, x) => n + x, 0), kinds = KINDS[name] ? KINDS[name].map((k) => all(seen.slice(1 + 4 * k, 5 + 4 * k))) : seen.slice(121, 123)
  return [name, { decisions: Math.round(all(kinds) / 1000), most: Math.round(Math.max(...kinds) / 1000) }]
}))

/** The same as check541() for an answer of solver 5.40. */
function check(reply, id, c, { build, prizes = NO_PRIZES, luck, also = 0 }) {
  const chosen = sameQuestion(reply, id, c, build, prizes, ['se', 'ms', 'samples'])
  if (reply.mode !== '5.40' || reply.roll !== luck.roll) refuse('wrong-solver', 'The answer belongs to another question')
  for (const k of ['learned', 'extended', 'close']) if (typeof reply[k] !== 'boolean') bad('a remark is missing')
  if (reply.close && !reply.extended) bad('a close decision was not looked at longer')
  const own = onlyAsked(reply, also)
  if (reply.samples !== (reply.choices.length === 1 ? 0 : reply.extended ? 16384 : 4096)) refuse('unsupported', 'The answer is not based on enough calculated hands')
  drawn(own, chosen, luck)
  return { ...decided(reply, c, chosen, reply.close), exact: false, mode: '5.40', learned: reply.learned,
    choices: reply.choices.map((x) => ({ type: x.type, amount: x.amount, value: x.value, share: x.share, ...(x.also ? { also: true } : {}) })), assumed: holding(reply, c) }
}

/** The same for an answer of solver 5.39: the best number is taken. */
function check539(reply, id, c, { build, prizes = NO_PRIZES }) {
  const chosen = sameQuestion(reply, id, c, build, prizes, ['continueEV', 'se', 'ms'])
  // two players left on the river: every possible hand is counted; otherwise 16,384 deals, 32,768 when it is close
  const live = c.rows.filter((r) => !r[3]).length, exact = c.board.length === 5 && live === 2
  const supported = exact ? reply.exact === true && isInt(reply.samples) && reply.samples > 0 && reply.samples <= 990
    : reply.exact === false && reply.samples === (reply.extended === true ? 32768 : 16384)
  if (!supported) refuse('unsupported', 'The answer is not based on enough calculated hands')
  if (reply.choices.some((x) => x.value > chosen.value + 1e-9)) bad('the chosen action is not the best of the list')
  return { ...decided(reply, c, chosen, reply.extended === true), exact: reply.exact, mode: '5.39', learned: true, choices: reply.choices.map((x) => ({ type: x.type, amount: x.amount, value: x.value, share: null })), assumed: [] }
}

/** A decision as the dashboard shows it (SPEC.md section 6). d: a record of the history (SPEC.md 4.4). */
function shown(d) {
  const prize = d.utility === 'ICM', unit = (x) => x === null || x === undefined ? null : prize ? x / (PRIZE_POOL / 100) : x / d.bb
  return { id: d.id, by: d.by, seat: d.seat, position: d.position, street: d.street, cards: d.cards, board: d.board, type: d.type, amount: d.amount, paid: d.paid, allIn: d.allIn, bb: d.bb,
    ms: d.ms, solverMs: d.solverMs, waitMs: d.waitMs, ...(d.tries ? { tries: d.tries, lastMs: d.lastMs } : {}), ...(d.less ? { less: d.less } : {}), samples: d.samples, exact: d.exact, close: d.close, mode: d.mode, learned: d.learned, evUnit: prize ? 'prize' : 'bb', ev: unit(d.value),
    choices: choicesShown(d, unit).map((x) => ({ ...x, chosen: x.type === d.type && x.amount === d.amount })),
    assumed: (d.assumed || []).map((x) => ({ seat: x.seat, percent: x.permille / 10 })), ...calculated(d), ...(d.by === 'you' ? { best: d.best, loss: unit(d.loss), ...(d.noise === undefined ? {} : { noise: unit(d.noise) }), ...(d.counts === undefined ? {} : { counts: unit(d.counts) }), ...(d.dear ? { dear: true } : {}) } : {}) }
}
/**
 * The choices of a decision in the units of the page: values in big blinds or percent of the prizes, shares in percent. Only 5.41 says what it had learned (learned), how sure a value is (se), and how sure
 * its difference to the best one of the list is (noise, see noiseOf).
 */
function choicesShown(d, unit) {
  const best = d.choices.reduce((a, x) => x.value > a.value ? x : a, d.choices[0])
  return d.choices.map((x) => ({ type: x.type, amount: x.amount, ev: unit(x.value), share: x.share === null || x.share === undefined ? null : x.share / 10, ...marks(x), ...(x.learned === undefined ? {} : { learned: x.learned / 10, se: unit(x.se), noise: unit(noiseOf(d, best, x)) }) }))
}
/**
 * The standard error of the difference between two choices, in the unit of their values: one rule for the table and for the study library. 5.41 plays all choices with the same cards, so this error is far smaller than the
 * errors of the two values (se) suggest, and it tells it for each choice against its own best one (noise). On a solved river, where nothing is left to chance, it tells in the same way how far the calculation was from
 * settled. The errors of the values are used only where that was not told. Where every hand was counted there is no error.
 */
function noiseOf(d, a, b) {
  if (a === b || d.method === 'exact') return 0
  return Number.isFinite(a.noise) && Number.isFinite(b.noise) ? Math.hypot(a.noise, b.noise) : Math.hypot(a.se || 0, b.se || 0)
}
/**
 * Is it clear which of two choices is worth more? lost: the difference, noise: its error (noiseOf). Chance alone passes three times its error in one of 400 cases. On a solved river larger errors are ten times as frequent as that (measured,
 * docs/records/6.14.md), so there it takes five times the error. And how the others answer a raise that the solver never makes itself is only estimated: that is never clear.
 */
const isClear = (d, lost, noise, ...choices) => lost > (d.method === 'solved' ? 5 : 3) * noise && !choices.some((x) => x?.rare)
/** How 5.41 came to its answer. Records of the older solvers have nothing of it. */
const calculated = (d) => d.method === undefined ? {} : { method: d.method, gap: d.gap, adapted: d.adapted, ...(d.risk === undefined ? {} : { risk: d.risk }), ...(d.style ? { style: d.style } : {}) }

module.exports = { LIMIT_MS, ASLEEP_MS, SEATS, WEIGHTS, NO_PRIZES, STREETS, PRIZE_POOL, KNOWN, TRAITS, capture, nearly, sameBet, asMade, wire541, wire, wire539, wireRead, illegal, paidFor, check541, check, check539, checkRead, behind, possible, shown, choicesShown, noiseOf, isClear, itself, held, marks, markedRight, OFTEN, SMALL, cut, calculated, inBlinds, unbet }
