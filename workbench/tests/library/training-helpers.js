'use strict'
// What the tests of the training share: names for cards and boards while the file of the library that knows them (marks.js) is not there yet, a solver that makes situations as the real one does, and the
// training with everything around it. The rest comes from study-helpers.js.
const fs = require('node:fs'), Module = require('node:module'), path = require('node:path')
const { Told, Luck, read, invented, library } = require('./study-helpers.js'), spot = require('../../app/service/library/spot.js')
const APP = path.join(__dirname, '../../app/service/library'), MARKS = path.join(APP, 'marks.js')

// ------------------------------------------------------------------ names for cards and boards, found by counting instead of by rules

const rank = (c) => c >> 2, suit = (c) => c & 3, times = (list, x) => list.filter((y) => y === x).length
/** The highest rank of a straight in these ranks, or -1. */
const runOf = (ranks) => { const has = (r) => ranks.includes(r === -1 ? 12 : r); for (let top = 12; top >= 3; top--) if ([0, 1, 2, 3, 4].every((k) => has(top - k))) return top; return -1 }
/** What five cards make, as numbers to compare one after the other: the kind (0 high card … 8 straight flush), then the ranks that count. */
function five(cards) {
  const ranks = cards.map(rank), kinds = [...new Set(ranks)].sort((a, b) => times(ranks, b) - times(ranks, a) || b - a), count = kinds.map((r) => times(ranks, r)), run = runOf(ranks), flush = new Set(cards.map(suit)).size === 1
  const kind = run >= 0 && flush ? 8 : count[0] === 4 ? 7 : count[0] === 3 && count[1] === 2 ? 6 : flush ? 5 : run >= 0 ? 4 : count[0] === 3 ? 3 : count[0] === 2 && count[1] === 2 ? 2 : count[0] === 2 ? 1 : 0
  return [kind, ...(run >= 0 && (kind === 8 || kind === 4) ? [run] : kinds)]
}
const above = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] ?? -1) !== (b[i] ?? -1)) return (a[i] ?? -1) > (b[i] ?? -1); return false }
const choose = (list, n) => n === 0 ? [[]] : list.flatMap((x, i) => choose(list.slice(i + 1), n - 1).map((rest) => [x, ...rest]))
const best = (cards) => choose(cards, 5).map(five).reduce((a, x) => above(x, a) ? x : a)

/** The part of marks.js that the training uses, written on its own from the description of the marks. */
const names = {
  GROUPS: [
    ['position', 'Position', ['UTG', 'UTG+1', 'MP', 'HJ', 'CO', 'BTN', 'SB', 'BB', 'BTN/SB'].map((x) => [x, x])], ['stack', 'Own stack', ['0-10', '10-20', '20-40', '40-80', '80-150', '150+'].map((x) => [x, 'Stack ' + x + ' BB'])],
    ['cards', 'Own cards', [['big-pair', 'Pair TT to AA'], ['middle-pair', 'Pair 66 to 99'], ['small-pair', 'Pair 22 to 55'], ['high-suited', 'Two cards T or higher, one suit'], ['high', 'Two cards T or higher, two suits'], ['ace-suited', 'Ace with a lower card, one suit'], ['ace', 'Ace with a lower card, two suits'],
      ['connectors', 'Neighbours of one suit (like 76s)'], ['gappers', 'One rank between, one suit (like 86s)'], ['suited', 'Other cards of one suit'], ['other', 'Other cards']]],
    ['suits', 'Suits of the flop', [['three', 'Flop with three suits'], ['two', 'Flop with two cards of one suit'], ['one', 'Flop of one suit']]],
    ['high', 'Highest card of the flop', [['A', 'Ace on the flop'], ['K', 'King high flop'], ['Q', 'Queen high flop'], ['JT', 'Jack or ten high flop'], ['low', 'Flop with nine or lower']]],
    ['form', 'Form of the flop', [['pair', 'Pair on the flop'], ['connected', 'Flop on which a straight is possible']]],
    ['hand-flop', 'Own hand on the flop', [['nothing', 'No pair on the flop'], ['low-pair', 'Low or middle pair on the flop'], ['top-pair', 'Top pair on the flop'], ['overpair', 'Pair above the shared cards on the flop'], ['two-pair', 'Two pair on the flop'], ['three', 'Three of a kind on the flop'], ['straight', 'Straight on the flop'],
      ['flush', 'Flush on the flop'], ['full-house', 'Full house on the flop'], ['four', 'Four of a kind or better on the flop']]],
    ['draw-flop', 'Own draw on the flop', [['flush', 'One card short of a flush on the flop'], ['straight', 'Straight draw with two or more ranks on the flop'], ['gutshot', 'Straight draw with one rank (gutshot) on the flop']]],
  ],
  classOf: (x, limits) => { const below = limits.filter((l) => l <= x); return below.length === limits.length ? limits.at(-1) + '+' : (below.at(-1) || 0) + '-' + limits[below.length] },
  kindOf([a, b]) {
    const [low, high] = [rank(a), rank(b)].sort((x, y) => x - y), one = suit(a) === suit(b)
    if (low === high) return high > 7 ? 'big-pair' : high > 3 ? 'middle-pair' : 'small-pair'
    if (low > 7) return one ? 'high-suited' : 'high'
    if (high === 12) return one ? 'ace-suited' : 'ace'
    return one ? ({ 1: 'connectors', 2: 'gappers' })[high - low] ?? 'suited' : 'other'
  },
  handOf(cards, board) {
    const mine = best([...cards, ...board]), theirs = board.length === 5 ? five(board) : null, shared = board.map(rank), own = cards.map(rank), top = Math.max(...shared)
    if (mine[0] >= 4) return (theirs && !above(mine, theirs)) || shared.some((r) => times(shared, r) === 4) ? 'nothing' : { 4: 'straight', 5: 'flush', 6: 'full-house', 7: 'four', 8: 'four' }[mine[0]]
    if (own[0] === own[1]) return shared.includes(own[0]) ? 'three' : own[0] > top ? 'overpair' : 'low-pair'
    const met = own.filter((r) => shared.includes(r)); if (met.some((r) => times(shared, r) === 2)) return 'three'
    return met.length === 2 ? 'two-pair' : met.length ? met[0] === top ? 'top-pair' : 'low-pair' : 'nothing'
  },
  drawsOf(cards, board) {
    const all = [...cards, ...board], out = [], ranks = all.map(rank), shared = board.map(rank)
    for (let s = 0; s < 4; s++) if (times(all.map(suit), s) === 4 && cards.some((c) => suit(c) === s)) out.push('flush')
    const outs = runOf(ranks) >= 0 ? 0 : Array.from({ length: 13 }, (_, r) => r).filter((r) => !ranks.includes(r) && runOf([...ranks, r]) > runOf([...shared, r])).length
    return [...out, ...(outs > 1 ? ['straight'] : outs ? ['gutshot'] : [])]
  },
}
if (!fs.existsSync(MARKS)) {
  const { _resolveFilename: usual } = Module
  Module._resolveFilename = function (request, parent, ...rest) { return request === './marks.js' && parent?.filename && path.dirname(parent.filename) === APP ? MARKS : usual.call(this, request, parent, ...rest) }
  require.cache[MARKS] = Object.assign(new Module(MARKS), { filename: MARKS, loaded: true, exports: names })
}

// ------------------------------------------------------------------ a decision, looked at from outside

const STRAIGHTS = Array.from({ length: 10 }, (_, i) => [0, 1, 2, 3, 4].map((k) => (i + k + 12) % 13))
/**
 * What a decision is called, found out from the page's view of it (study.here) and in another way than scenarios.js does it: what happened is written as a word of letters and read with patterns.
 * Returns the names of scenarios.FILTERS that fit.
 */
function seen(here) {
  const letter = (h) => ({ fold: 'f', check: 'k', call: 'c', raise: 'r' })[h.type], mine = (h) => h.seat === here.actor, early = here.street === 'preflop', now = here.history.filter((h) => h.street === here.street), pre = here.history.filter((h) => h.street === 'preflop')
  const word = pre.map(letter).join(''), upToMine = pre.slice(0, pre.findIndex(mine) < 0 ? pre.length : pre.findIndex(mine)).map(letter).join(''), first = pre.find(mine), fresh = early && !first, count = (x) => word.split(x).length - 1, me = here.players.find((x) => x.seat === here.actor), out = {}
  out.pot = [!count('r') ? early && !count('c') ? 'unopened' : 'limped' : { 1: 'raised', 2: '3bet', 3: '4bet' }[count('r')] ?? '5bet']
  out.before = [/^[^r]*c/.test(word) && (fresh || count('r')) && 'isolation', (/^[^r]*r[^r]*c[^r]*r/.test(word) || (fresh && /^[^r]*r[^r]*c[^r]*$/.test(word))) && 'squeeze', /B/.test(here.position) && here.position !== 'BTN' && upToMine.split('r').length === 2 && (fresh || (first && /[cr]/.test(letter(first)))) && 'defence'].filter(Boolean)
  out.role = early ? [!first ? 'first' : pre.some((h) => mine(h) && h.type === 'raise') ? 'raised' : 'called'] : pre.filter((h) => h.type === 'raise').slice(-1).map((h) => mine(h) ? 'raiser' : 'caller')
  const price = Math.max(...here.players.map((x) => x.bet)) - me.bet, bets = now.filter((h) => h.type === 'raise'), bettor = bets.length && here.players.find((x) => x.seat === bets.at(-1).seat)
  out.facing = !bets.length || price <= 0 ? ['nothing'] : [!bettor.stack || price >= me.stack ? 'all-in' : early || bets.length > 1 ? 'raise' : 'bet']
  if (out.facing[0] !== 'nothing' && !early) {      // what the last bet added to the price (as far as this player can pay it), against the pot before it and what its player had to put in to call
    const last = bets.at(-1), old = Math.max(0, ...bets.slice(0, -1).map((h) => h.amount)), before = last.amount - last.paid
    if (Math.min(last.amount, me.stack + me.bet) - old > last.pot + old - before) out.facing.push('overbet')
  }
  const left = here.players.filter((x) => !x.folded).length; out.left = [left > 4 ? '5+' : '' + left]
  out.suits = []; out.high = []; out.form = []; out.hand = []; out.draw = []; out.cards = here.cards ? [names.kindOf(here.cards)] : []
  if (!early) {
    const flop = here.board.slice(0, 3), ranks = flop.map(rank)
    out.suits = [['', 'one', 'two', 'three'][new Set(flop.map(suit)).size]]; out.high = ['low,low,low,low,low,low,low,low,JT,JT,Q,K,A'.split(',')[Math.max(...ranks)]]
    out.form = new Set(ranks).size < 3 ? ['pair'] : STRAIGHTS.some((s) => ranks.every((r) => s.includes(r))) ? ['connected'] : []
    if (here.cards) { out.hand = [names.handOf(here.cards, here.board)]; if (here.board.length < 5) { const d = names.drawsOf(here.cards, here.board); out.draw = d.length ? d : ['none'] } }
  }
  return out
}

// ------------------------------------------------------------------ a solver that makes situations

/**
 * What --spot541 answers: hands played by chance until this seat has to decide on this street, one of its decisions there. The same question gives the same answer. trick changes a situation before it is sent.
 */
function dealt(q, { most = 40, build = 'told', trick = (x) => x, ...more } = {}) {
  const { id, seed, sections, p } = read(q), [street, number, tries, least = 0, most_ = 400] = sections.pick[0], seat = sections.hand[0][11], given = sections.against?.[0] || [], style = {}, l = new Luck(seed % 2 ** 31 + 1), spots = []; let tried = 0
  for (let i = 0; i < given.length; i += 2) style[given[i]] = given[i + 1]
  while (spots.length < Math.min(number, most) && tried < Math.min(tries, 3000)) {
    const deck = Array.from({ length: 52 }, (_, c) => c), card = () => deck.splice(l.below(deck.length), 1)[0], hands = p.hand.chips.map((c) => c ? [card(), card()] : null), board = Array.from({ length: 5 }, card), L = p.ledger.clone(), steps = [], ours = []; let raises = 0; tried++
    while (L.live.includes(seat) && (L.status === 'betting' || (L.status === 'awaiting-board' && L.street < street))) {
      if (L.status === 'awaiting-board') { L.dealBoard(L.board.length ? [board[L.board.length]] : board.slice(0, 3)); continue }
      const legal = L.legal(), who = L.actor, x = l.next(), bold = { 1: 0, 3: 0.5 }[style[who]] ?? 0.22; if (who === seat && L.street === street && raises >= least && raises <= most_) ours.push(steps.length)
      const raise = x < bold && legal.canRaise, fold = !raise && !legal.canCheck && x > (style[who] === 1 ? 2 : 0.75), size = Math.round(legal.minRaiseTo + l.next() ** 3 * L.pot * 2), to = raise ? l.below(9) ? Math.min(legal.maxRaiseTo, Math.max(legal.minRaiseTo, size)) : legal.maxRaiseTo : 0
      steps.push([raise ? 2 : fold ? 0 : 1, to]); if (raise && L.streetName === 'preflop') raises++; L.apply({ seat: who, type: raise ? 'raise' : fold ? 'fold' : legal.canCheck ? 'check' : 'call', amount: to })
    }
    if (ours.length) spots.push(trick({ steps: steps.slice(0, ours[l.below(ours.length)]), street, cards: hands[seat].slice(), board, known: [0, 3, 4, 5][street], hands, learned: [{ type: 'fold', amount: 0, share: l.below(1001) }] }, spots.length))
  }
  return { build, mode: 'spot541', id, spots, tried, ms: 1, ...more }
}

/** What a move is worth to this stand-in, in chips: chance, but always the same for the same place, cards and move. */
function worth(c, p) { if (c.type === 'fold') return 0; const l = new Luck([...JSON.stringify([p.pot, p.history.length, p.cards, p.board, c.type, c.amount])].reduce((a, x) => (a * 31 + x.charCodeAt(0)) % 2147483647, 7)); l.next(); return Math.round((l.next() - 0.5) * 6 * Math.max(100, p.pot / 4)) }
/** A solver for whole trainings. deal, value: other ways to make situations and values. real: a solver that makes the situations instead. */
const player = ({ deal = {}, value = worth, real = null, slots, ...more } = {}) => new Told(async (q) => { await new Promise(setImmediate); return q.args[0] === '--spot541' ? real ? { ...await real.ask({ ...q, deadline: Infinity }), build: 'told' } : dealt(q, deal) : invented(q, { value, ...more }) }, { slots })      // like another program, it leaves the app time for its clocks

// ------------------------------------------------------------------ the training with everything around it

const has = (name) => fs.existsSync(path.join(APP, name)), WORD = ['best', 'fine', 'small', 'mistake', 'big']
/** The hands of the library, as far as the training and the progress use them, as long as that part is not there. Every hand is played once, as the real part does it. */
function shelfOfHands(ctx) {
  const lossOf = (h) => { const own = (h.review?.decisions || []).filter((d) => d.word && d.seat === h.hero); return own.length ? Math.max(...own.map((d) => WORD.indexOf(d.word) > 0 ? d.lossBB : 0)) : null }
  const store = ctx.store('hands', { most: 20000, what: 'hands', short: (h) => ({ id: h.id, title: h.title, playedAt: h.playedAt, origin: h.origin, kind: h.kind, hero: h.hero === null ? null : { seat: h.hero }, loss: lossOf(h) }) })
  return { get: (id) => store.get(id), list: () => store.list(), change: (id, x) => store.change(id, x), put(raw) {
    const stacks = Array.from({ length: 8 }, (_, i) => raw.players.find((p) => p.seat === i)?.before || 0), { sb, bb, ante, anteType, straddle, dealer } = raw, p = spot.play({ kind: 'cash', sb, bb, ante, anteType, straddle, dealer, stacks, board: raw.board, actions: raw.actions.map(({ type, amount }) => ({ type, amount })) })
    if (p.history.some((h, i) => h.seat !== raw.actions[i].seat) || p.board.length !== raw.board.length || (p.status === 'over') === !!raw.unfinished || new Set([...raw.players.flatMap((x) => x.cards || []), ...raw.board]).size !== raw.board.length + 2 * raw.players.filter((x) => x.cards).length) throw new Error('This hand could not have happened')
    return store.put({ review: null, ...raw, players: raw.players.map((x) => ({ ...x, position: p.positions[x.seat], stack: p.ledger.p[x.seat].stack })), actions: raw.actions.map((a, i) => ({ ...a, street: p.history[i].street, position: p.history[i].position })) })
  } }
}

/** dir, keep: as library() of study-helpers.js has them, for a new start of the app. wait, answer: see training.js. */
function trainer(solver, { log = [], wait, answer, ...o } = {}) {
  const L = library(solver, { log, ...o }), { ctx } = L; ctx.parts.hands = has('hands.js') ? require(path.join(APP, 'hands.js')).create(ctx) : shelfOfHands(ctx)
  const training = require('../../app/service/library/training.js').create(ctx, { wait, answer }); ctx.parts.training = training
  const call = async (name, body = {}) => { const [how, what] = name.split(' '), at = how + ' /api/library/' + what, out = await training.routes[at](how === 'GET' ? new URLSearchParams(body) : body); return JSON.parse(JSON.stringify(out)) }
  return { ...L, log, training, call, start: (scenario, questions, seed) => call('POST training/start', { scenario, questions, seed }), look: (id, question) => call('GET training', { id, ...(question ? { question } : {}) }),
    answer: (id, question, { type, amount }) => call('POST training/answer', { id, question, type, amount }), skip: (id, question) => call('POST training/skip', { id, question }), async close() { await training.close(); await L.close() } }
}
/** Some move that is possible here. x: from 0 to 1. */
function moveOf({ here: { legal, pot, bb } }, x = 0) {
  if (x < 0.4 || (x > 0.7 && !legal.canRaise)) return { type: legal.canCheck ? 'check' : 'call', amount: 0 }
  if (x <= 0.7) return legal.canCheck ? { type: 'check', amount: 0 } : { type: 'fold', amount: 0 }
  return { type: 'raise', amount: x > 0.95 ? legal.maxRaiseTo : Math.min(legal.maxRaiseTo, Math.max(legal.minRaiseTo, Math.round(legal.minRaiseTo + (x - 0.7) * 4 * (pot + bb)))) }
}

/**
 * Does a question keep what its scenario promises? Everything is read from what the page gets. Returns a sentence about what is wrong, or null.
 * Everybody's chips at the beginning of the hand are what is left and what was paid.
 */
function broken({ situation: g, position, street, filters, styles }, { here, styles: known }) {
  const at = here.players.map((x) => x.seat), dealer = here.players.find((x) => ['BTN', 'BTN/SB'].includes(x.position)).seat, order = at.map((_, i) => here.players[(at.indexOf(dealer) + i) % at.length]), chips = order.map((x) => (x.stack + x.total) / here.bb), names = seen(here)
  if (here.status !== 'betting' || here.actor !== 0 || here.players.length !== g.players) return 'wrong table'
  if (position !== 'any' && !position.includes(here.position)) return 'position ' + here.position
  if (street !== 'any' && !street.includes(here.street)) return 'street ' + here.street
  if (g.stacksBB ? chips.some((x, i) => Math.abs(x - g.stacksBB[i]) > 0.006) : chips.some((x) => x < g.depthBB[0] - 0.26 || x > g.depthBB[1] + 0.26) || (!g.mixed && new Set(chips).size > 1)) return 'stacks ' + chips
  for (const [name, values] of Object.entries(filters)) if (!names[name].some((x) => values.includes(x))) return name + ' is ' + names[name] + ', not ' + values
  const want = styles?.one ? null : here.players.flatMap((x) => x.seat && (styles?.all || styles?.[x.position]) ? [x.position + ' ' + (styles.all || styles[x.position])] : []), is = known.map((x) => x.position + ' ' + x.style)
  if (want ? is.sort().join() !== want.sort().join() : is.length !== 1 || known[0].style !== styles.one || !known[0].seat) return 'ways of playing ' + is
  return styles && !known.some((x) => !here.players.find((y) => y.seat === x.seat).folded) ? 'whoever plays in a known way has folded' : null
}
/** The same situations with other cards for the opponents and another future of the board: everything that the user must not know is different. */
function elsewhere(reply) {
  reply.spots?.forEach((x, n) => {
    const l = new Luck(n + 5), open = [...x.cards, ...x.board.slice(0, x.known)], rest = Array.from({ length: 52 }, (_, c) => c).filter((c) => !open.includes(c)), card = () => rest.splice(l.below(rest.length), 1)[0]
    x.hands = x.hands.map((h, seat) => h && (seat ? [card(), card()] : h)); x.board = x.board.map((c, i) => i < x.known ? c : card()); x.learned = x.learned.map((y) => ({ ...y, share: 7 }))
  })
  return reply
}
/** What may be in a reply with an open question, name by name. Anything else is a secret, or was forgotten here. */
const MAY = { reply: ['state', 'text', 'session', 'scenario', 'question', 'answers'], question: ['question', 'here', 'styles'], here: ['words', 'status', 'missing', 'street', 'actor', 'position', 'bb', 'pot', 'toCall', 'legal', 'board', 'cards', 'players', 'history'], players: ['seat', 'position', 'stack', 'bet', 'total', 'folded'],
  history: ['step', 'seat', 'position', 'street', 'type', 'amount', 'pot', 'toCall', 'paid', 'words'], styles: ['seat', 'position', 'style', 'name'], legal: ['canCheck', 'callAmount', 'canRaise', 'minRaiseTo', 'maxRaiseTo'] }
/** Is there something in an open question that the player at the table does not see? Returns a sentence about it, or null. */
function secret(view, seed) {
  const { question: q } = view, { here } = q, strange = (x, name) => Object.keys(x).filter((k) => !MAY[name].includes(k)).map((k) => name + '.' + k)
  const all = [...strange(view, 'reply'), ...strange(q, 'question'), ...strange(here, 'here'), ...strange(here.legal, 'legal'), ...here.players.flatMap((x) => strange(x, 'players')), ...here.history.flatMap((x) => strange(x, 'history')), ...q.styles.flatMap((x) => strange(x, 'styles'))]
  if (all.length) return all.join(); if (here.cards.length !== 2 || here.board.length !== { preflop: 0, flop: 3, turn: 4, river: 5 }[here.street]) return 'too many cards'
  return seed !== undefined && JSON.stringify(view).includes(seed) ? 'the seed' : null
}
/** Goes through a training until it is over. move(question, n) gives the answer, null skips. Returns every reply with an open question, every reply to an answer, and the last view. */
async function through(T, view, move = () => null) {
  const views = [], replies = [], { id } = view.session
  for (; view.state !== 'over'; view = await T.look(id)) {
    if (view.state === 'searching') continue
    if (view.state !== 'question') throw new Error(view.state + ': ' + view.text)
    const m = move(view.question, views.push(view)), { question } = view.question; replies.push(m ? await T.answer(id, question, m) : await T.skip(id, question))
  }
  return { id, views, replies, end: view }
}

module.exports = { APP, names, five, best, rank, suit, seen, dealt, worth, player, trainer, moveOf, broken, elsewhere, secret, through, has }
