'use strict'
// What can be practised (docs/design-6.14.md 3.6). A scenario says which game is played, at which point of a hand the questions come, and how the others play. Here are the ready-made ones, the check,
// the names of a decision (factsOf), by which training.js finds questions that fit and progress.js puts decisions in order, and the scenarios that the user keeps.
//
// A scenario, as the page gets it and sends it:
//   { id, name, text, ready (true: it comes with the app), kind 'cash' | 'tournament',
//     situation { sb, bb, ante, anteType, straddle, rakePercent, rakeCapBB, prizes, others (all as in spot.js; text is possible there too), players (2 to 8), depthBB [from, to] (big blinds of a player),
//       mixed (true: every player has another depth, false: all have the same one), stacksBB (null, or the big blinds of each player: first the dealer, then clockwise; then depthBB does not count) },
//     position 'any' | ['BTN', …], street 'any' | ['flop', …],
//     filters { pot: ['3bet', …], … }: the names of FILTERS. Of one name any of its values is enough, all names must fit. A name without values stands for everything and is left out,
//     styles null | { one: 'wild' } (one other player, each time at another seat) | { all: 'calls' } | { BB: 'tight', … }, difficulty 'all' | 'close' }
// What is missing in a scenario that is sent gets the usual value; one word is as good as a list with one word.
const { LABELS } = require('../../engine/position-map.js'), { UserError } = require('../errors.js'), { SEATS, STREETS } = require('../decision.js')
const spot = require('./spot.js'), { GROUPS, kindOf, handOf, drawsOf, classOf } = require('./marks.js')

const DEPTH = [1, 1000], NAME = 80, TEXT = 400, MOST = 500
const isInt = Number.isSafeInteger, whole = (x, least, most) => isInt(x) && x >= least && x <= most, number = (x, least, most) => typeof x === 'number' && x >= least && x <= most
const plain = (x) => x !== null && typeof x === 'object' && !Array.isArray(x), line = (x, most) => typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, most).trim() : ''
const no = (message, code = 'bad-scenario') => { throw new UserError(code, message) }
const wrong = () => no('The program did not understand this request. Reload the page and try again.', 'bad-request')

// ------------------------------------------------------------------ the names

/** The words for cards and boards are those of the marks of a hand, so the lists of the library and the training say the same. */
const words = (group) => GROUPS.find(([id]) => id === group)[2], bare = (group) => words(group).map(([id, name]) => [id, name.replace(/ on the flop$/, '')])
/** [name, its name for the user, values: [[value, its name], …]]. */
const FILTERS = [
  ['pot', 'Kind of pot', [['unopened', 'Nobody has entered the pot yet'], ['limped', 'Calls only, no raise (limped)'], ['raised', 'One raise'], ['3bet', 'Two raises (3-bet)'], ['4bet', 'Three raises (4-bet)'], ['5bet', 'Four raises or more']]],
  ['before', 'Special before the flop', [['isolation', 'Somebody only called before anybody raised (limp)'], ['squeeze', 'A raise and a call, and a raise after them is possible or was made (squeeze)'], ['defence', 'You are in a blind, and somebody raised']]],
  ['role', 'What you did before', [['first', 'Before the flop: it is your first decision'], ['raised', 'Before the flop: you raised, and somebody raised again'], ['called', 'Before the flop: you called, and somebody raised after that'],
    ['raiser', 'After the flop: the last raise before the flop was yours'], ['caller', 'After the flop: somebody else raised last before the flop']]],
  ['facing', 'What you have to answer', [['nothing', 'Nobody has bet or raised'], ['bet', 'A bet'], ['raise', 'A raise'], ['all-in', 'An all-in, or a bet for all your chips'], ['overbet', 'A bet larger than the pot (after the flop)']]],
  ['left', 'Players in the hand', [['2', 'Two players'], ['3', 'Three players'], ['4', 'Four players'], ['5+', 'Five or more players']]],
  ['suits', 'Suits of the flop', words('suits')], ['high', 'Highest card of the flop', words('high')], ['form', 'Form of the flop', words('form')],
  ['cards', 'Your two cards', words('cards')], ['hand', 'Your hand after the flop', bare('hand-flop')], ['draw', 'What you can still get on the flop or the turn', [...bare('draw-flop'), ['none', 'No draw']]],
]
const VALUES = new Map(FILTERS.map(([id, name, values]) => [id, { name, values: new Map(values) }]))
const KINDS = [['cash', 'Cash game'], ['tournament', 'Tournament']], DIFFICULTIES = [['all', 'All decisions'], ['close', 'Close decisions only: two different moves are worth almost the same']]
const STREET = [['preflop', 'Before the flop'], ['flop', 'Flop'], ['turn', 'Turn'], ['river', 'River']]
/** How the others can play (solver/players541.hpp). */
const STYLES = [['learned', 'Like the solver'], ['calls', 'Calls every bet, never raises'], ['tight', 'Plays only good hands'], ['wild', 'Raises every second time, with any cards'], ['random', 'Folds, calls or raises by chance'], ['shoves', 'Goes all-in with almost every second hand'],
  ['folds', 'Like the solver, but gives up more often'], ['raises', 'Like the solver, but raises more often'], ['big', 'Like the solver, but with larger bets']]
const nameOf = new Map(STYLES)

/**
 * What happened before the flop, as one player sees it. actions: [{ seat, type }] before the flop, up to now; blind: this player has paid a blind; early: it is still going on.
 * Returns { pot, before (a list), role } with the values of FILTERS. The names of the pot are those of the marks of a hand.
 */
function beforeFlop(actions, seat, { blind, early }) {
  let raises = 0, limpers = 0, callers = 0, last = null, own = null; const before = new Set()
  for (const { seat: who, type } of actions) {
    if (type !== 'call' && type !== 'raise') continue
    if (who === seat) { if (!own && blind && raises === 1) before.add('defence'); own = type === 'raise' ? 'raised' : own || 'called' }
    if (type === 'call') { if (raises) callers++; else limpers++; continue }
    if (!raises && limpers) before.add('isolation'); if (raises === 1 && callers) before.add('squeeze')
    raises++; last = who
  }
  if (early && !own) { if (!raises && limpers) before.add('isolation'); if (raises === 1 && callers) before.add('squeeze'); if (raises === 1 && blind) before.add('defence') }
  return { pot: raises ? ['raised', '3bet', '4bet', '5bet'][Math.min(raises, 4) - 1] : limpers || !early ? 'limped' : 'unopened', before: [...before], role: early ? own || 'first' : last === null ? null : last === seat ? 'raiser' : 'caller' }
}
const isBlind = (position) => ['SB', 'BB', 'BTN/SB'].includes(position), depthOf = (chips, bb) => classOf(chips / bb, [10, 20, 40, 80, 150])

/**
 * What a decision is called. p: what spot.play() gives. Returns kind, position, street, stack (class of the chips this player began the hand with), and a value for every name of FILTERS:
 * a word, a list where several can fit, or null where there is nothing to say.
 */
function factsOf(p) {
  const { actor, street, board, cards, ledger: { p: rows } } = p, early = street === 'preflop', own = rows[actor], before = p.history.filter((h) => h.street === 'preflop')
  const raises = p.history.filter((h) => h.street === street && h.type === 'raise'), bet = raises.at(-1), facing = []
  if (!bet || !p.toCall) facing.push('nothing'); else {
    facing.push(!rows[bet.seat].stack || p.toCall >= own.stack ? 'all-in' : early || raises.length > 1 ? 'raise' : 'bet')
    // larger than the pot: by how much it raises the price, against the pot after a call. Only what this player has the chips for counts
    if (!early && Math.min(bet.amount, own.stack + own.bet) - (bet.amount - bet.paid + bet.toCall) > bet.pot + bet.toCall) facing.push('overbet')
  }
  const out = { kind: p.situation.kind, position: p.position, street, stack: depthOf(p.situation.stacks[actor], p.bb), ...beforeFlop(before, actor, { blind: isBlind(p.position), early }), facing, left: p.live.length > 4 ? '5+' : String(p.live.length), suits: null, high: null, form: [], cards: cards && kindOf(cards), hand: null, draw: [] }
  if (early) return out
  const flop = board.slice(0, 3), ranks = [...new Set(flop.map((c) => c >> 2))].sort((a, b) => a - b), high = ranks.at(-1), draws = cards && board.length < 5 ? drawsOf(cards, board) : null
  return { ...out, suits: ['one', 'two', 'three'][new Set(flop.map((c) => c & 3)).size - 1], high: high === 12 ? 'A' : high === 11 ? 'K' : high === 10 ? 'Q' : high >= 8 ? 'JT' : 'low',
    form: ranks.length < 3 ? ['pair'] : high - ranks[0] <= 4 || (high === 12 && ranks[1] <= 3) ? ['connected'] : [], hand: cards && handOf(cards, board), draw: draws ? draws.length ? draws : ['none'] : [] }
}
const RAISES = { unopened: [0, 0], limped: [0, 0], raised: [1, 1], '3bet': [2, 2], '4bet': [3, 3], '5bet': [4, 400] }
/** [least, most] raises before the flop in the chosen kinds of pot, null when any will do. The solver then looks for them itself: a decision after four raises comes up once in one or two thousand. */
const raisesOf = ({ pot }) => pot ? [Math.min(...pot.map((x) => RAISES[x][0])), Math.max(...pot.map((x) => RAISES[x][1]))] : null
/** Does a decision with these names fit? */
const fits = (filters, facts) => Object.entries(filters).every(([name, values]) => [].concat(facts[name]).some((x) => values.includes(x)))

// ------------------------------------------------------------------ the check

/** One word or a list of words from these; "any", nothing and everything are the same. */
function chosen(x, all, what) {
  const list = [...new Set(x === undefined || x === null || x === 'any' ? [] : [].concat(x))], strange = list.find((y) => !all.includes(y))
  if (strange !== undefined) no((typeof strange === 'object' ? 'This' : '"' + String(strange).slice(0, 20) + '"') + ' cannot be chosen for ' + what + '. Possible is: ' + all.join(', ') + '.')
  return list.length && list.length < all.length ? all.filter((y) => list.includes(y)) : 'any'
}

/** Checks a scenario. Returns a tidy copy in which nothing is missing, or throws a UserError that says what has to be changed. */
function check(x) {
  if (!plain(x) || !plain(x.situation ?? {}) || !plain(x.filters ?? {}) || !plain(x.styles ?? {})) no('There is no scenario to use.')
  const { kind = 'cash', difficulty = 'all' } = x, g = x.situation ?? {}, { sb = 50, bb = 100, ante = 0, straddle = 0, rakePercent = 0, rakeCapBB = 0, prizes = null, others = null, stacksBB = null, mixed = false } = g, anteType = g.anteType ?? (ante ? 'each' : 'none')
  if (stacksBB !== null && (!Array.isArray(stacksBB) || !whole(stacksBB.length, 2, SEATS) || !stacksBB.every((y) => number(y, 0.01, 1e6)))) no('Give 2 to 8 players their chips in big blinds: first the dealer, then clockwise.')
  const players = stacksBB ? stacksBB.length : g.players ?? 6, depth = [].concat(g.depthBB ?? 100), [from, to = from] = depth
  if (!whole(players, 2, SEATS)) no('Choose 2 to 8 players.')
  spot.blinds(sb, bb)      // the chips below are counted in big blinds
  if (depth.length > 2 || !number(from, ...DEPTH) || !number(to, ...DEPTH) || from > to) no('The stacks must be between ' + DEPTH[0] + ' and ' + DEPTH[1].toLocaleString('en-US') + ' big blinds, the smaller number first.')
  if (typeof mixed !== 'boolean' || !DIFFICULTIES.some(([id]) => id === difficulty)) wrong()
  const situation = { sb, bb, ante, anteType, straddle, rakePercent, rakeCapBB, prizes, others, players, depthBB: [from, to], mixed, stacksBB: stacksBB && stacksBB.slice() }, names = LABELS[players], filters = {}
  for (const [name, values] of Object.entries(x.filters ?? {})) {
    const known = VALUES.get(name); if (!known) wrong()
    const list = chosen(values, [...known.values.keys()], known.name.toLowerCase()); if (list !== 'any') filters[name] = list
  }
  let styles = null
  for (const [who, style] of Object.entries(x.styles ?? {})) {
    if (!style || style === 'learned') continue
    if (typeof style === 'object') wrong(); if (!nameOf.has(style)) no('There is no way of playing called "' + String(style).slice(0, 20) + '".')
    if (!['one', 'all', ...names].includes(who)) no('With ' + players + ' players nobody sits at "' + who.slice(0, 20) + '".')
    styles = { ...styles, [who]: style }
  }
  if (styles && (styles.one || styles.all) && Object.keys(styles).length > 1) no('Choose one of these: a way of playing for one player, for all, or for certain positions.')
  const out = { name: line(x.name, NAME + 1), text: line(x.text, TEXT), kind, situation, position: chosen(x.position, names, 'the position'), street: chosen(x.street, STREETS, 'the street'), filters, styles, difficulty }
  if (out.name.length > NAME) no('This name is too long: ' + NAME + ' letters are possible.')
  // the rest is checked as for every other situation, at one of the tables that will be dealt
  const { situation: s } = spot.play(tableOf({ ...out, position: 'any', street: 'any', filters: {} }, () => 0).spot)
  Object.assign(situation, { ante: s.ante, anteType: s.anteType, prizes: s.prizes, others: s.others })
  if (filters.left?.every((y) => parseInt(y) > players)) no('With ' + players + ' players there are never so many in the hand. Choose more players, or fewer players in the hand.')
  const { streets, positions } = placesOf(out)
  if (!streets.length) no('These choices never come together. Before the flop there are no shared cards, no made hands and no draws, and after it the pot is never without calls or raises. Change the street, or take out some of the choices.')
  if (!positions.length) no('These choices never come together: the big blind is never the first one in a pot, only the blinds can be defended, and a way of playing is for another player, not for your own position. Choose other positions, or take out some of the choices.')
  return { ...out, kind: s.kind }
}

/** The streets and positions at which something can fit the filters at all, so that nobody looks for what is never there. */
function placesOf({ situation, position, street, filters: f, styles }) {
  const any = (name, list) => !f[name] || f[name].some((x) => list.includes(x)), only = (name, x) => f[name]?.length === 1 && f[name][0] === x
  const early = !['suits', 'high', 'form', 'hand', 'draw'].some((x) => f[x]) && any('role', ['first', 'raised', 'called']) && any('facing', ['nothing', 'raise', 'all-in']), later = !only('pot', 'unopened') && any('role', ['raiser', 'caller'])
  return { streets: (street === 'any' ? STREETS : street).filter((x) => x === 'preflop' ? early : later && !(x === 'river' && f.draw)),
    positions: (position === 'any' ? LABELS[situation.players] : position).filter((x) => !(x === 'BB' && only('pot', 'unopened')) && !(only('before', 'defence') && !['SB', 'BB'].includes(x)) && !(styles && Object.keys(styles).every((who) => who === x))) }
}

// ------------------------------------------------------------------ from a scenario to a table

/** Stacks that are easy to read: half big blinds, for small ones tenths. */
const tidy = (x) => x < 10 ? Math.round(x * 10) / 10 : Math.round(x * 2) / 2

/**
 * One table of a scenario. draw() gives numbers from 0 to 1. Every position and street that can fit comes equally often, and of a range of depths short and deep stacks alike.
 * Returns { spot (a situation without cards and actions), seat, street, position }. The user always sits at seat 0; the dealer button moves, as at a real table.
 */
function tableOf(scenario, draw) {
  const { situation: g, styles } = scenario, { streets, positions } = placesOf(scenario), of = (list) => list[Math.floor(draw() * list.length)], n = g.players, names = LABELS[n], [from, to] = g.depthBB
  const street = of(streets), position = of(positions), first = n === 2 ? 0 : 3, dealer = (2 * n - first - names.indexOf(position)) % n, deep = () => tidy(from * (to / from) ** draw()), all = deep(), stacks = new Array(SEATS).fill(0)
  for (let i = 0; i < n; i++) stacks[(dealer + i) % n] = Math.max(1, Math.round((g.stacksBB ? g.stacksBB[i] : g.mixed ? deep() : all) * g.bb))
  const others = Array.from({ length: n - 1 }, (_, i) => i + 1), at = (seat) => names[(seat - dealer - first + 2 * n) % n], known = {}
  if (styles?.one) known[of(others)] = styles.one; else if (styles) for (const seat of others) if (styles.all || styles[at(seat)]) known[seat] = styles.all || styles[at(seat)]
  const { players, depthBB, mixed, stacksBB, ...rules } = g
  return { spot: { kind: scenario.kind, ...rules, dealer, stacks, hero: 0, styles: known, unknown: ['chips'] }, seat: 0, street, position }
}

// ------------------------------------------------------------------ the ready-made ones

const CASH = { players: 6, depthBB: 100, rakePercent: 5, rakeCapBB: 3 }, TOURNAMENT = { ante: 100, anteType: 'big' }
const LATER = ['flop', 'turn', 'river']
const READY = [
  ['opening', 'The first raise', 'Nobody has entered the pot yet. Which hands are good enough for the first raise, and how much should it be?', 'cash', CASH, { street: 'preflop', filters: { pot: 'unopened' } }],
  ['blind-defence', 'Defending the blinds', 'You have paid a blind, and another player raises. Fold, call, or raise again?', 'cash', CASH, { street: 'preflop', position: ['SB', 'BB'], filters: { pot: 'raised', before: 'defence' } }],
  ['3-bets', 'Raising again before the flop (3-bet)', 'One player has raised before you. A second raise is called a 3-bet. Is it better than calling or folding?', 'cash', CASH, { street: 'preflop', position: ['HJ', 'CO', 'BTN', 'SB'], filters: { pot: 'raised', role: 'first' } }],
  ['4-bets', 'Your raise is raised again (4-bet)', 'You have raised, and another player raises again. Fold, call, or raise once more? This third raise is called a 4-bet.', 'cash', CASH, { street: 'preflop', filters: { pot: '3bet', role: 'raised' } }],
  ['squeeze', 'A raise and a call before you (squeeze)', 'One player has raised, another one has called. A raise now is called a squeeze: both of them have to answer it.', 'cash', CASH, { street: 'preflop', position: ['CO', 'BTN', 'SB', 'BB'], filters: { pot: 'raised', before: 'squeeze', role: 'first' } }],
  ['isolation', 'Against players who only call (limpers)', 'Somebody has only paid the big blind. This is called a limp. One of the players here calls every bet and never raises. Raise to play against few players, only call, or fold?', 'cash', CASH, { street: 'preflop', position: ['HJ', 'CO', 'BTN', 'SB', 'BB'], filters: { pot: 'limped' }, styles: { one: 'calls' } }],
  ['continuation-bet', 'The first bet on the flop', 'The last raise before the flop was yours, and nobody has bet on the flop yet. Betting now is called a continuation bet. Bet or check, and how much?', 'cash', CASH, { street: 'flop', filters: { role: 'raiser', facing: 'nothing' } }],
  ['flop-bet', 'Somebody bets on the flop', 'Another player raised last before the flop, and now you have to answer a bet. Fold, call or raise?', 'cash', CASH, { street: 'flop', filters: { role: 'caller', facing: ['bet', 'all-in'] } }],
  ['turn', 'Going on after the flop', 'The last raise before the flop was yours. The fourth card is there, and nobody has bet on it. Bet or check?', 'cash', CASH, { street: 'turn', filters: { role: 'raiser', facing: 'nothing' } }],
  ['river-bet', 'A bet on the river', 'All five cards are there, and somebody bets. Is your hand good enough to pay for it?', 'cash', CASH, { street: 'river', filters: { facing: ['bet', 'all-in'] } }],
  ['overbets', 'Bets larger than the pot', 'Somebody bets more than there is in the pot. What is your hand worth now?', 'cash', CASH, { street: LATER, filters: { facing: 'overbet' } }],
  ['multiway', 'Three or more players after the flop', 'At least three players are still in the hand. With more players it happens more often that somebody has a good hand.', 'cash', CASH, { street: LATER, filters: { left: ['3', '4', '5+'] } }],
  ['wild-player', 'Against a wild player', 'One player raises every second time, with any cards. How good must your hand be to go on?', 'cash', CASH, { filters: { facing: ['bet', 'raise', 'all-in'] }, styles: { one: 'wild' } }],
  ['caller', 'Against somebody who calls everything', 'One player calls every bet and never raises. Which hands are worth a bet, and how much?', 'cash', CASH, { street: LATER, filters: { facing: 'nothing' }, styles: { one: 'calls' } }],
  ['short-stack', 'Short stack: all-in or fold', 'Everybody has 3 to 10 big blinds, and nobody has entered the pot yet. With so few chips there is hardly room for a small raise. All-in or fold?', 'tournament', { ...TOURNAMENT, players: 8, depthBB: [3, 10] }, { street: 'preflop', filters: { pot: 'unopened' } }],
  ['all-in-call', 'Answering an all-in', 'Before the flop a player goes all-in. Is your hand good enough to call?', 'tournament', { ...TOURNAMENT, players: 8, depthBB: [5, 20], mixed: true }, { street: 'preflop', filters: { facing: 'all-in' } }],
  ['bubble', 'Just before the prizes', 'Four players are left, and three of them get a prize. Whoever is out first gets nothing, so losing chips costs more than winning the same number brings.', 'tournament', { ...TOURNAMENT, players: 4, depthBB: [5, 30], mixed: true, prizes: [50, 30, 20] }, {}],
  ['large-bubble', 'Just before the prizes of a large tournament', 'Eight players sit at your table, eight more at another one, and 15 of these 16 get a prize.', 'tournament',
    { ...TOURNAMENT, players: 8, depthBB: [6, 40], mixed: true, prizes: [27, 17.5, 12, 9, 7, 5.5, 4.5, 3.5, 2.8, 2.4, 2.2, 1.8, 1.6, 1.6, 1.6], others: [{ players: 8, stackBB: 20 }] }, {}],
  ['final-table', 'Final table', 'Everybody at this table gets a prize, and every higher place is worth more. The stacks are different.', 'tournament', { ...TOURNAMENT, players: 8, depthBB: [8, 60], mixed: true, prizes: [30, 20, 14, 10.5, 8, 6.5, 6, 5] }, {}],
  ['equal-prizes', 'Several equal prizes', 'Five players are left, and four of them get the same prize. To be first brings nothing more than to be fourth.', 'tournament', { ...TOURNAMENT, players: 5, depthBB: [4, 20], mixed: true, prizes: [25, 25, 25, 25] }, { street: 'preflop' }],
  ['two-players', 'Two players left', 'Only you and one other player are left, so you pay a blind in every hand.', 'tournament', { ...TOURNAMENT, players: 2, depthBB: [8, 40], prizes: [65, 35] }, {}],
].map(([id, name, text, kind, situation, rest]) => Object.freeze({ id: 'ready-' + id, ...check({ name, text, kind, situation, ...rest }), ready: true }))

/** Everything that can be chosen, with its name, for building a scenario. */
const CHOICES = (() => {
  const named = (list) => list.map(([id, name]) => ({ id, name }))
  return { kinds: named(KINDS), streets: named(STREET), positions: LABELS, filters: FILTERS.map(([id, name, values]) => ({ id, name, values: named(values) })), styles: named(STYLES), difficulties: named(DIFFICULTIES), limits: { players: [2, SEATS], depthBB: DEPTH, name: NAME, text: TEXT, prizes: spot.LIMITS.prizes, others: spot.LIMITS.others } }
})()

// ------------------------------------------------------------------ a decision of a hand as a scenario

const POT = { unopened: 'nobody in the pot yet', limped: 'pot without a raise', raised: 'pot with one raise', '3bet': '3-bet pot', '4bet': '4-bet pot', '5bet': 'pot with four raises or more' }
/** Situations like one decision of a hand of the library: the same table, the same point of the hand, other cards. */
function fromHand(hand, step) {
  const s = spot.fromHand(hand, step), p = spot.ready(spot.play(s), false), f = factsOf(p), seats = Array.from({ length: SEATS }, (_, i) => (s.dealer + i) % SEATS).filter((i) => s.stacks[i]), { sb, bb, ante, anteType, straddle, rakePercent, rakeCapBB, prizes, others } = s
  return check({ name: 'Like ' + p.position + ' ' + (p.street === 'preflop' ? 'before the flop' : 'on the ' + p.street) + ', ' + POT[f.pot], text: ['Situations like a decision of a hand in your library: the same table with other cards.', ...spot.untold(s)].join(' '), kind: s.kind,
    situation: { sb, bb, ante, anteType, straddle, rakePercent, rakeCapBB, prizes, others, stacksBB: seats.map((i) => Math.round(s.stacks[i] / bb * 100) / 100) },
    position: p.position, street: p.street, filters: { pot: f.pot, facing: f.facing[0], left: f.left, ...(f.role ? { role: f.role } : {}) } })
}

// ------------------------------------------------------------------ the scenarios of the user

function create(ctx) {
  const store = ctx.store('scenarios', { most: MOST, what: 'scenarios' }), same = (a) => (b) => a.name.toLowerCase() === b.name.toLowerCase(), clean = ({ at, ...x }) => x
  /** One of the ready-made scenarios or of those the user has kept, or null. */
  const get = (id) => READY.find((x) => x.id === id) ?? (typeof id === 'string' && store.has(id) ? clean(store.get(id)) : null)
  /** What a request means: the id of a scenario, or a scenario itself. */
  const wanted = (x) => typeof x === 'string' ? get(x) ?? no('This scenario is not there any more. Choose another one.', 'no-scenario') : plain(x) ? check(x) : wrong()
  const routes = {
    /** One's own scenarios by name, then those of the app (ready: true), and everything that can be chosen in one. */
    'GET /api/library/scenarios': () => ({ scenarios: [...store.list().map(clean).sort((a, b) => a.name.localeCompare(b.name)), ...READY], choices: CHOICES }),
    /** { scenario }. With the id of one of one's own scenarios it takes the place of that one, without an id that of the one with the same name. */
    'POST /api/library/scenario/save': ({ scenario }) => {
      const x = check(scenario); if (!x.name) no('Give this scenario a name.', 'no-name')
      const own = store.list(), mine = own.find(({ id }) => id === scenario.id), named = own.find(same(x)), old = mine ?? named
      if (READY.some(same(x))) no('A scenario of the app has this name. Choose another one.', 'ready-name')
      if (named && named.id !== old.id) no('Another scenario of yours has this name. Choose another one.', 'same-name')
      const id = store.put({ ...(old && { id: old.id }), ...x, at: Date.now() }); return { scenario: { id, ...x }, replaced: !!old }
    },
    'POST /api/library/scenario/delete': ({ id }) => { if (typeof id !== 'string') wrong(); if (READY.some((x) => x.id === id)) no('This scenario belongs to the app and cannot be deleted.', 'ready'); return { deleted: store.remove([id]) } },
    /** { id, step } of a hand in the library. Nothing is saved: the page shows it, and the user can change it, start with it or keep it. */
    'POST /api/library/scenario/from': ({ id, step }) => {
      const hand = typeof id === 'string' ? ctx.parts.hands.get(id) : wrong(); if (!hand) no('This hand is not in the library any more.', 'no-hand')
      if (!whole(step, 0, hand.actions.length - 1)) no('This hand has no such step.', 'no-step')
      return { scenario: fromHand(hand, step) }
    },
  }
  return { routes, get, wanted }
}

module.exports = { create, check, factsOf, beforeFlop, fits, raisesOf, tableOf, placesOf, fromHand, isBlind, depthOf, READY, CHOICES, FILTERS, STYLES, nameOf }
