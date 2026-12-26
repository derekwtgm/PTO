'use strict'
// A situation: everything that asks a solver outside a running game starts from this one form (docs/design-6.14.md 3.2). Here it is checked, played
// through the rules of the app (HandLedger, so only legal steps are possible) and put into words. questions.js turns it into questions.
const { HandLedger } = require('../../engine/hand-ledger.js'), { assign } = require('../../engine/position-map.js')
const { UserError } = require('../errors.js'), { SEATS, STREETS, inBlinds } = require('../decision.js')
const questions = require('./questions.js')

const { STYLES, COMBOS, OLD_CHIPS } = questions
const RANKS = '23456789TJQKA', SUITS = 'cdhs'
const ANTES = Object.freeze(['none', 'each', 'big'])
/** What a text does not say about its game, or what somebody who has built a situation has not given, so that nothing can count it. The words stand in "unknown" of a situation, and every answer to it tells the sentence. */
const UNKNOWN = Object.freeze({ rake: 'The rake of this game is not known and was not counted.', prizes: 'Counted in chips, because the prizes are not known.', chips: 'Counted in chips, because no prizes are given.' })
/** A hand in which a blind was paid out of turn (walk.js, "posts"). A question to the solver has no place for that, and without it the pot and the hands of this player would be wrong. */
const LATE = 'In this hand somebody paid an extra blind, because they were new at the table or had missed one. The solver cannot be asked about that, so the hand can be looked at, but not judged.'
const LIMITS = Object.freeze({ bb: 10000000, chips: 1e9, steps: 400, prizes: 300, others: 10, players: 100000 })

const isInt = Number.isSafeInteger
const whole = (x, least, most) => isInt(x) && x >= least && x <= most
const number = (x, least, most) => typeof x === 'number' && x >= least && x <= most
const sum = (list) => list.reduce((a, b) => a + b, 0)
const no = (message, code = 'bad-situation') => { throw new UserError(code, message) }
const plain = (x) => x !== null && typeof x === 'object' && !Array.isArray(x)
/** What stands for a seat in "ranges", "styles" or "against", with the number of the seat; empty entries are left out. */
const bySeat = (x) => Object.entries(x || {}).filter(([, y]) => y !== null && y !== undefined && y !== '').map(([seat, y]) => [Number(seat), y])

const nameOf = (card) => RANKS[card >> 2] + SUITS[card & 3], drawn = (cards) => cards.map((c) => RANKS[c >> 2].replace('T', '10') + '♣♦♥♠'[c & 3]).join(' ')      // for the app, and for people
/** Cards as text ("AhKd", also "Ah, Kd" or "10h") or as numbers 0 to 51. */
function cardsIn(x, what) {
  if (x === null || x === undefined || x === '') return []
  const list = Array.isArray(x) ? x : typeof x === 'string' ? x.replace(/10/g, 'T').split(/[\s,]+|(?<=[cdhs])(?=[^\s,])/i).filter(Boolean).map((c) => /^[2-9tjqka][cdhs]$/i.test(c) ? RANKS.indexOf(c[0].toUpperCase()) * 4 + SUITS.indexOf(c[1].toLowerCase()) : no('"' + String(c).slice(0, 12) + '" is not a card. ' + what + ' are written like Ah Kd: first the rank (2 to 9, T, J, Q, K, A), then the suit (c, d, h, s).')) : no(what + ' could not be read.')
  if (!list.every((c) => whole(c, 0, 51))) no(what + ' could not be read.')
  return list
}

/**
 * The prizes and the players at other tables can also be text, as a user writes them and as the address of a chart has them: "50, 30, 20" (percent, the first place first) and "12 x 25, 3 x 8.5"
 * (so many players with so many big blinds each). Between semicolons a comma can only be a decimal point ("28; 17; 5,5"). Empty text stands for none; what is no number becomes NaN, and the check says what is possible.
 */
const entries = (text) => (text.length > 10000 ? '?' : text.includes(';') ? text.replace(/(\d),(?=\d)/g, '$1.') : text).replace(/\s+/g, ' ').replace(/ ?[x*\u00d7] ?/gi, 'x').replaceAll(' %', '%').split(/[;, ]+/).filter(Boolean), numberIn = (x) => /^\d*\.?\d+%?$/.test(x) ? parseFloat(x) : NaN
const prizesIn = (x) => typeof x !== 'string' ? x ?? null : x.trim() ? entries(x).map(numberIn) : null
const othersIn = (x) => typeof x !== 'string' ? x ?? null : x.trim() ? entries(x).map((y) => { const [players, stackBB, ...rest] = y.split('x').map(numberIn); return { players, stackBB: rest.length ? NaN : stackBB } }) : null

/** What a game takes from the pot and what it pays: checks the rake, the prizes and the players at other tables. Returns a tidy copy, or throws a UserError that says what has to be changed. */
function money({ kind, bb, rakePercent = 0, rakeCapBB = 0, ...s }) {
  if (!number(rakePercent, 0, 50) || !number(rakeCapBB, 0, 10000)) no('The rake must be between 0 and 50 percent, and its limit between 0 and 10,000 big blinds (0 for no limit).')
  let prizes = prizesIn(s.prizes), others = othersIn(s.others)
  if (prizes !== null) {
    if (Array.isArray(prizes) && prizes.length > LIMITS.prizes) no('There can be at most ' + LIMITS.prizes + ' prizes.')
    if (!Array.isArray(prizes) || !prizes.length || !prizes.every((x) => number(x, 0, 100)) || prizes.some((x, i) => i > 0 && x > prizes[i - 1]) || !(prizes[0] > 0)) no('The prizes must be percent, the first place first, and no place may get more than the one before it.')
    if (sum(prizes) > 100.5) no('The prizes add up to more than 100 percent.')
    prizes = prizes.slice()
  }
  if (others !== null) {
    if (!Array.isArray(others) || others.length > LIMITS.others || !others.every((x) => plain(x) && whole(x.players, 1, LIMITS.players) && number(x.stackBB, 0, 1e6) && x.stackBB * bb >= 1)) no('The players at other tables: give up to ' + LIMITS.others + ' groups, each with a number of players and their chips in big blinds, for example 12 x 25.')
    others = others.length ? others.map((x) => ({ players: x.players, stackBB: x.stackBB })) : null
  }
  if (kind === 'cash' && prizes) no('A cash game has no prizes. Choose a tournament, or take the prizes out.')
  if (others && !prizes) no('Players at other tables matter only when there are prizes. Fill in the prizes too, or take the other tables out.')
  return { rakePercent, rakeCapBB, prizes, others }
}

/** Turns the text of a range into 1,326 weights from 0 to 1. It belongs to ranges.js; study.js connects it. */
let readRange = (text) => require('./ranges.js').readRange(text)
const useRanges = (read) => { readRange = read }

const either = (ranges, styles) => { if (ranges && styles) no('Choose either hands of your own or a known way of playing for the other players. The solver cannot use both in one calculation.') }

const blinds = (sb, bb) => { if (!whole(bb, 1, LIMITS.bb) || !whole(sb, 1, bb)) no('The blinds must be whole numbers of chips, and the small blind not larger than the big blind.') }

/**
 * Checks a situation from the page, a file or another part of the app. Returns a tidy copy in which nothing is missing, or throws a
 * UserError that says what has to be changed. Whether the actions are possible shows play().
 */
function check(s) {
  if (!plain(s)) no('There is no situation to look at.')
  const { kind = 'cash', sb = 50, bb = 100, ante = 0, straddle = 0, dealer = 0 } = s, anteType = s.anteType ?? (ante ? 'each' : 'none')
  if (!['cash', 'tournament'].includes(kind)) no('Choose a cash game or a tournament.')
  blinds(sb, bb)
  if (!ANTES.includes(anteType)) no('Choose who pays the ante: everybody, only the big blind, or nobody.')
  if (!whole(ante, 0, 4 * bb)) no('The ante must be a whole number of chips, at most four big blinds.')
  if (straddle !== 0 && !whole(straddle, 2 * bb, LIMITS.chips)) no('A straddle is at least two big blinds.')
  const { rakePercent, rakeCapBB, prizes, others } = money({ ...s, kind, bb })

  if (!Array.isArray(s.stacks) || s.stacks.length > SEATS || !s.stacks.every((x) => whole(x, 0, LIMITS.chips)) || sum(s.stacks) > LIMITS.chips) no('Give every player a whole number of chips, at most a billion for the whole table.')
  const stacks = Array.from({ length: SEATS }, (_, i) => s.stacks[i] || 0)
  if (stacks.filter((x) => x > 0).length < 2) no('At least two players need chips.')
  if (!whole(dealer, 0, SEATS - 1) || !stacks[dealer]) no('The dealer button must be at a player with chips.')

  // it goes along only as long as nobody has filled it in
  const open = { rake: kind === 'cash' && !rakePercent, prizes: kind === 'tournament' && !prizes, chips: kind === 'tournament' && !prizes }, unknown = Object.keys(UNKNOWN).filter((x) => open[x] && Array.isArray(s.unknown) && s.unknown.includes(x))

  const own = cardsIn(s.cards, 'Your cards'), board = cardsIn(s.board, 'The cards of the board')
  if (own.length !== 0 && own.length !== 2) no('A player holds two cards.')
  if (![0, 3, 4, 5].includes(board.length)) no('The board has three cards on the flop, four on the turn and five on the river.')
  if (new Set([...own, ...board]).size !== own.length + board.length) no('The same card is there twice.')

  const hero = s.hero ?? null
  if (hero !== null && (!whole(hero, 0, SEATS - 1) || !stacks[hero])) no('Choose a player who has chips.')
  const actions = s.actions ?? []
  if (!Array.isArray(actions) || actions.length > LIMITS.steps) no('The actions of the hand could not be read.')
  const steps = actions.map((a, i) => {
    if (!plain(a) || !['fold', 'check', 'call', 'raise'].includes(a.type) || !(a.type === 'raise' ? whole(a.amount, 1, LIMITS.chips) : !a.amount)) no('Action ' + (i + 1) + ' of the hand could not be read.')
    return { type: a.type, amount: a.type === 'raise' ? a.amount : 0 }
  })

  for (const [name, list] of [['ranges', s.ranges], ['styles', s.styles]]) if (list !== null && list !== undefined && (!plain(list) || !bySeat(list).every(([seat, x]) => whole(seat, 0, SEATS - 1) && stacks[seat] && typeof x === 'string'))) no(name === 'ranges' ? 'The hands you gave a player could not be read.' : 'The way of playing you chose for a player could not be read.')
  const ranges = Object.fromEntries(bySeat(s.ranges)), styles = Object.fromEntries(bySeat(s.styles))
  for (const word of Object.values(styles)) if (!Object.hasOwn(STYLES, word)) no('There is no way of playing called "' + word.slice(0, 20) + '".')
  either(Object.keys(ranges).length, Object.keys(styles).length)

  return { kind, sb, bb, ante: anteType === 'none' ? 0 : ante, anteType: ante ? anteType : 'none', straddle, rakePercent, rakeCapBB, prizes, others, dealer, stacks, hero, cards: own.length ? own.map(nameOf).join('') : null, board: board.map(nameOf).join(''), actions: steps, ranges, styles, ...(unknown.length ? { unknown } : {}) }
}

/** An action of the history in words: "raises to 2.5 BB", "goes all-in to 25.0 BB". open: nobody has bet on this street after the flop yet. */
const told = ({ type, amount, paid, allIn }, bb, open) => type === 'raise' ? (allIn ? 'goes all-in to ' : open ? 'bets ' : 'raises to ') + inBlinds(amount, bb) : type === 'call' ? (allIn ? 'calls all-in with ' : 'calls ') + inBlinds(paid, bb) : type === 'check' ? 'checks' : 'folds'
const cut = (legal) => legal && { canCheck: legal.canCheck, callAmount: legal.callAmount, canRaise: legal.canRaise, minRaiseTo: legal.canRaise ? legal.minRaiseTo : 0, maxRaiseTo: legal.canRaise ? legal.maxRaiseTo : 0 }

/**
 * Plays a situation. Returns who has to act, what is legal and what everybody has seen:
 *   status ('betting', 'awaiting-board' when cards of the board are missing, 'over'), missing (how many cards), actor, street, board (numbers), legal, pot, toCall,
 *   position (name of the actor), positions (by seat), live (seats that are still in), history (every action with its words), words (one sentence),
 *   cap (a raise above it is the same bet: nobody can pay more), and view, hand, prizes, others, ranges, styles for questions.js.
 */
function play(situation) {
  const s = check(situation), { bb } = s, all = cardsIn(s.board, 'The board'), positions = assign(s.stacks.map((stack) => ({ occupied: stack > 0, stack })), s.dealer).positionOf
  const L = new HandLedger({ seats: SEATS, button: s.dealer, stacks: s.stacks, sb: s.sb, bb, ante: s.ante, ...(s.anteType === 'big' ? { anteType: 'big-blind' } : {}), ...(s.straddle ? { straddle: { amount: s.straddle } } : {}) })
  const deal = () => { while (L.status === 'awaiting-board') { const n = L.street === 0 ? 3 : 1, at = L.board.length; if (all.length < at + n) return; L.dealBoard(all.slice(at, at + n)) } }
  const history = []
  deal()
  s.actions.forEach((a, i) => {
    const step = 'Action ' + (i + 1), who = positions[L.actor], l = L.legal()
    if (!l) no(L.status === 'awaiting-board' ? 'The ' + STREETS[L.street + 1] + ' is missing: ' + step.toLowerCase() + ' comes after it.' : step + ' comes after the end of the hand. Take it out.')
    const wrong = a.type === 'raise' ? !l.canRaise ? 'cannot raise here' : a.amount <= L.currentBet || a.amount > l.maxRaiseTo || (a.amount < l.fullMinRaiseTo && a.amount !== l.maxRaiseTo) ? 'can raise to ' + (l.minRaiseTo < l.maxRaiseTo ? 'between ' + inBlinds(l.minRaiseTo, bb) + ' and ' : '') + inBlinds(l.maxRaiseTo, bb) + ' here, not to ' + inBlinds(a.amount, bb) : null
      : a.type === 'check' ? !l.canCheck && 'cannot check, there is a bet to answer' : l.canCheck && 'has nothing to ' + (a.type === 'call' ? 'call' : 'fold to')
    if (wrong) no(step + ' is not possible: ' + who + ' ' + wrong + '.')
    const { stack, bet } = L.p[L.actor], paid = a.type === 'call' ? l.callAmount : a.type === 'raise' ? a.amount - bet : 0, entry = { step: i, seat: L.actor, position: who, street: L.streetName, type: a.type, amount: a.amount, pot: L.pot, toCall: l.callAmount, paid, allIn: paid > 0 && paid === stack }
    entry.words = who + ' ' + told(entry, bb, l.canCheck && L.street > 0)
    L.apply({ seat: L.actor, type: a.type, amount: a.amount }); history.push(entry); deal()
  })

  const l = L.legal(), actor = L.actor, live = L.live, street = L.streetName, board = L.board.slice(), missing = L.status === 'awaiting-board' ? L.street === 0 ? 3 : 1 : 0
  const rows = L.p.map((p, i) => [p.stack, p.bet, p.total, L.displayFolded(i) ? 1 : 0]), cards = cardsIn(s.cards, 'Your cards')
  const able = l ? live.filter((i) => i !== actor && L.p[i].stack > 0) : [], legal = cut(l)
  if (cards.some((c) => board.includes(c))) no('The same card is there twice.')
  const cap = l && l.canRaise ? Math.min(l.maxRaiseTo, Math.max(l.fullMinRaiseTo, ...able.map((i) => L.p[i].stack + L.p[i].bet))) : 0
  const left = live.length === 2 && l ? ' against ' + positions[live.find((i) => i !== actor)] : l ? ', ' + live.length + ' players in the hand' : ''
  const words = l ? { preflop: 'Before the flop', flop: 'Flop', turn: 'Turn', river: 'River' }[street] + (board.length ? ' ' + drawn(board) : '') + ': ' + positions[actor] + ' has to act' + left + ', pot ' + inBlinds(L.pot, bb) + (l.canCheck ? ', nothing to call' : ', ' + inBlinds(l.callAmount, bb) + ' to call')
    : missing ? 'The ' + STREETS[L.street + 1] + ' is missing: choose ' + (missing === 3 ? 'three cards' : 'one card') + '.' : 'The hand is over.'
  const weights = Object.fromEntries(Object.entries(s.ranges).map(([seat, text]) => [seat, weightsOf(text, positions[seat])]))
  return { situation: s, ledger: L, status: l ? 'betting' : missing ? 'awaiting-board' : 'over', missing, actor, street, board, legal, pot: L.pot, toCall: l ? l.callAmount : 0, bb, positions, position: positions[actor] ?? null, live, cap, history, words,
    hero: s.hero ?? (actor < 0 ? null : actor), cards: cards.length ? cards : null, prizes: valued(s), others: s.others && s.others.map((x) => ({ players: x.players, chips: Math.max(1, Math.round(x.stackBB * bb)) })), ranges: weights, styles: s.styles,
    // the hand as decision.js writes it, and the view of the player to act. Its smallest raise is the full one, as the tables of the simulator have it, even when the player has less.
    hand: { sb: s.sb, bb, ante: s.ante, bigBlindAnte: s.anteType === 'big', straddle: s.straddle, rake: Math.round(s.rakePercent * 10), rakeCap: Math.round(s.rakeCapBB * bb), dealer: s.dealer, chips: s.stacks, actions: s.actions },
    view: l && { seat: actor, street, hero: cards.length ? cards : null, board, currentBet: L.currentBet, bb, pot: L.pot, rows, legal: { canCheck: l.canCheck, callAmount: l.callAmount, canRaise: l.canRaise, minRaiseTo: l.fullMinRaiseTo, maxRaiseTo: l.maxRaiseTo } } }
}

/** Prizes count only when more than one player gets something. When the winner takes everything, a chip is always worth the same, and big blinds say more. */
const valued = (s) => s.prizes && s.prizes.filter((x) => x > 0).length > 1 ? s.prizes : null

function weightsOf(text, who) {
  const { weights } = readRange(text)
  if (!weights || weights.length !== COMBOS || !Array.prototype.some.call(weights, (x) => x > 0)) no('The hands you gave ' + who + ' are empty.')
  return weights
}

/**
 * The situation of a hand of the library (design 3.1) before its action number step (0 is the first one). seat: whose decision is looked at; without it, that of the player who
 * acted there. Only what this player could know goes in: their own cards, and of the board what was on the table. What the others turned out to have never does.
 * A hand of the simulator without prizes was played for the first place, one from a text without them does not say what it was played for, and to a question of a training nobody has given any.
 */
function fromHand(hand, step, seat) {
  const { players = [], actions = [], rules = {} } = hand, stacks = new Array(SEATS).fill(0)
  if (!players.every((p) => whole(p.seat, 0, SEATS - 1) && isInt(p.before))) no('The chips of the players are missing in this hand, so it cannot be calculated.', 'no-chips'); if (hand.posts?.length) no(LATE, 'missed-blind')
  if (!whole(step, 0, actions.length)) no('This hand has no such step.', 'no-step')
  for (const p of players) stacks[p.seat] = p.before
  const hero = seat ?? actions[step]?.seat ?? null, own = players.find((p) => p.seat === hero)?.cards, prizes = rules?.prizes ?? null
  const s = { kind: prizes ? 'tournament' : hand.kind || 'cash', sb: hand.sb, bb: hand.bb, ante: hand.anteType === 'none' ? 0 : hand.ante, anteType: hand.anteType, straddle: rules?.straddle ?? hand.straddle ?? 0, rakePercent: rules?.rakePercent || 0, rakeCapBB: rules?.rakeCapBB || 0,
    prizes, others: prizes ? rules?.others ?? null : null, dealer: hand.dealer, stacks, hero, cards: own && own.length === 2 ? own : null, board: hand.board || [], actions: actions.slice(0, step).map((a) => ({ type: a.type, amount: a.type === 'raise' ? a.amount : 0 })),
    unknown: [...(rules?.rakePercent === null ? ['rake'] : []), ...(hand.origin === 'import' ? ['prizes'] : hand.origin === 'training' ? ['chips'] : [])] }
  const at = play(s)
  return { ...at.situation, board: at.board.map(nameOf).join('') }
}

/** What is not known about the game of a situation, in sentences. */
const untold = (situation) => (situation.unknown || []).map((x) => UNKNOWN[x])

/** The player to act must be the one who is asked about, and everything they need to know must be there. */
function ready(p, cards) {
  if (p.status !== 'betting') no(p.words, p.missing ? 'needs-board' : 'hand-over')
  if (cards && p.hero !== p.actor) no('It is the turn of ' + p.position + ' here, not of ' + p.positions[p.hero] + '.', 'not-your-turn')
  if (cards && !p.cards) no('The cards of ' + p.position + ' are missing. Choose two cards.', 'needs-cards')
  for (const [what, list] of [['hands', p.ranges], ['a way of playing', p.styles]]) for (const seat of Object.keys(list).map(Number)) {
    if (seat === p.actor) no('You gave ' + what + ' to ' + p.position + ', who has to act here. That is possible only for the other players.', 'own-range')
    if (what === 'hands' && !p.live.includes(seat)) no(p.positions[seat] + ' has folded. Take the hands of this player out.', 'folded')
  }
  return p
}

/** What nobody knows of this situation, and what an older version does not know of it, as sentences for the user. Its answer is then one to a simpler question. */
function gaps(p, version) {
  const out = untold(p.situation)
  if (version === '5.41') return out
  if (p.prizes && p.others) out.push(version + ' does not know other tables. It counts chips here, not prizes.')
  if (Object.keys(p.ranges).length) out.push(version + ' does not use the hands you gave the others.')
  if (Object.keys(p.styles).length) out.push(version + ' does not know how the others play.')
  if (version === '5.39') out.push('5.39 does not know what has happened in the hand. It sees only cards, chips and the pot.')
  return out
}

/**
 * The question to a solver. o: { version ('5.41'), seat, also (bets that are valued too, 1: to call), effort (0 to 4), seed, roll, id, adapt ({ z, least } or null),
 * seen ({ seat: 141 numbers }), against ({ seat: a way of playing or the text of a range }), want ('node', or a list of 'values', 'solved', '5.40' for the strategy of all hands) }.
 * Returns { version, args, wire, read(reply, build) -> the checked answer in the common form, at (what play() gave), missing (sentences: what this version does not know) }.
 */
function question(situation, { version = '5.41', seat, against = null, want = null, ...o } = {}) {
  if (!questions.VERSIONS.includes(version)) no('Choose one of the versions 5.41, 5.40 and 5.39 of the solver.', 'no-version')
  let s = check(seat === undefined || seat === null ? situation : { ...situation, hero: seat })
  if (against) {
    const ranges = { ...s.ranges }, styles = { ...s.styles }
    for (const [who, x] of bySeat(against)) { delete ranges[who]; delete styles[who]; if (Object.hasOwn(STYLES, x)) styles[who] = x; else ranges[who] = x }
    s = check({ ...s, ranges, styles })
  }
  const p = ready(play(s), want === null), missing = gaps(p, version)
  if (want !== null) {
    if (version === '5.39') no('5.39 has learned nothing, so it has no strategy for all hands. Ask it for one hand, or for a chart before the flop.', 'no-strategy')
    const q = questions.node(p, { ...o, want: [...[].concat(want).filter((x) => x !== 'node'), ...(version === '5.40' ? ['5.40'] : [])] })
    return { ...q, at: p, missing }
  }
  if (version === '5.39' && sum(p.situation.stacks) > OLD_CHIPS) no('5.39 cannot calculate with more than 8,000,000 chips at one table.', 'too-many-chips')
  return { ...questions.live(p, { ...o, version }), at: p, missing }
}

module.exports = { blinds, check, money, play, question, fromHand, untold, ready, useRanges, either, cardsIn, nameOf, told, LIMITS, STYLES, LATE }
