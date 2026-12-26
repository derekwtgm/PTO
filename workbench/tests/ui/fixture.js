'use strict'
// A stand-in for the app's service, for the tests of the dashboard: same addresses, same headers, same state (SPEC.md
// sections 5 and 6). The hands are played with the real table rules (app/engine) and the real rules for the settings
// (app/service/config.js) by the scripted test policy; there is no solver, the values of the choices are invented. Every
// special situation can be switched on by name.
//   node tests/ui/fixture.js [--scene playing] [--tables 10] [--you] [--mode cash] [--port 0]      prints the address for a look by hand
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), { randomBytes } = require('node:crypto')
const EM = require('../../app/engine/engine.js')
const ST = require('../../app/engine/sim-tournament.js')
const SC = require('../../app/engine/sim-cash.js')
const PM = require('../../app/engine/position-map.js')
const { defaults: DEFAULTS, PAUSES, BLINDS, ANTES, STYLES, validateConfig, structureOf, stacksOf, payoutsOf, placesOf, trustOf } = require('../../app/service/config.js')
const { held } = require('../../app/service/decision.js'), { UserError } = require('../../app/service/errors.js'), { MAX_STREAMS } = require('../../app/service/http.js')
const { TEXT: COMPARISON, told, NOTHING } = require('../../app/service/graphics.js')
const { Library } = require('./library-service.js')

const UI = path.resolve(__dirname, '../../app/ui')
const FILES = ['index.html', 'app.css', 'app.js', 'kit.js', 'charts.js', 'decision.js', 'table.js', 'opponents.js', 'play.js', 'setup.js', 'seat.js', 'pages.js', 'replay.js', 'player.js', 'library.js', 'library.css', 'values.js', 'review.js', 'matrix.js', 'explorer.js', 'ranges.js', 'training.js', 'icon.svg']
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml' }
const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-src http://127.0.0.1:*; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
const HEADERS = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cross-Origin-Resource-Policy': 'same-origin', 'X-Frame-Options': 'DENY', 'Content-Security-Policy': CSP }
const STEPS = [1, 2, 4, 6, 8, 10], LIMIT = 1500, STREETS = ['preflop', 'flop', 'turn', 'river'], SEEN = { preflop: 0, flop: 3, turn: 4, river: 5 }
const RANKING = ['a high card', 'a pair', 'two pair', 'three of a kind', 'a straight', 'a flush', 'a full house', 'four of a kind', 'a straight flush']
const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's'), sum = (list) => list.reduce((a, b) => a + b, 0), one = (x) => Math.round(x * 10) / 10, two = (x) => Math.round(x * 100) / 100
/** The bets that are offered to the user after the flop. A test compares them with those of the service. */
const POT_SIZES = [[0.2, '20 % of the pot'], [0.25, 'a quarter of the pot'], [1 / 3, 'a third of the pot'], [0.5, 'half the pot'], [2 / 3, 'two thirds of the pot'], [0.75, 'three quarters of the pot'], [1, 'the pot'], [1.25, '125 % of the pot'], [1.5, 'one and a half times the pot'], [2, 'twice the pot']]
/** One of every kind, with the solver and a solver of the version before. */
const MIXED = ['solver', 'calls', 'tight', 'wild', 'random', 'shoves', 'big', '5.40']
// What the solver finds out about them after many hands (of 100 decisions, the size in percent of the usual one), and what is usual. Measured once with the real one, rounded.
const USUAL = { plays: 44, raises: 24, allin: 4.6, folds: 53, calls: 33, size: 100 }
const MANNER = { calls: { plays: 100, raises: 0, allin: 0, folds: 0, calls: 100 }, tight: { plays: 14, raises: 7, allin: 1.4, folds: 73, calls: 24 }, wild: { plays: 85, raises: 49, allin: 14, folds: 11, calls: 40, size: 121 }, random: { plays: 67, raises: 33, allin: 11, folds: 34, calls: 33, size: 138 },
  shoves: { plays: 48, raises: 41, allin: 41, folds: 57, calls: 4 }, folds: { plays: 41, folds: 86, calls: 11 }, raises: { plays: 52, raises: 57, allin: 12, folds: 42 }, big: { size: 186 }, learned: {}, '5.40': { plays: 39, raises: 19, folds: 59 }, '5.39': { plays: 61, allin: 22, folds: 36 } }

function said(d) {
  const bb = (x) => (x / d.bb).toFixed(1) + ' BB'
  if (d.type === 'fold') return 'folds'
  if (d.type === 'check') return 'checks'
  if (d.allIn) return (d.type === 'call' ? 'calls all-in with ' : 'goes all-in to ') + bb(d.type === 'call' ? d.paid : d.amount)
  return d.type === 'call' ? 'calls ' + bb(d.paid) : (d.street !== 'preflop' && (d.canCheck || d.choices.some((c) => c.type === 'check')) ? 'bets ' : 'raises to ') + bb(d.amount)
}
/** The same for the user: "You raise to 2.5 BB". */
const saidYou = (d) => 'You ' + said(d).replace(/^(goes|raises|bets|calls|folds|checks)/, (word) => word === 'goes' ? 'go' : word.slice(0, -1))

/** How 5.41 came to its answer. The older ones tell nothing of it. */
const calculated = ({ method, gap, adapted, risk, style }) => method === undefined ? {} : { method, gap, adapted, ...(risk === undefined ? {} : { risk }), ...(style ? { style } : {}) }

class Timing {
  constructor() { this.count = 0; this.last = null; this.max = null; this.over = 0; this.recent = [] }
  add(ms) { this.count++; this.last = ms; if (ms > 1500) this.over++; this.max = Math.max(this.max ?? 0, ms); this.recent.push(ms); if (this.recent.length > 500) this.recent.shift() }
  view() { const s = this.recent.slice().sort((a, b) => a - b), at = (p) => s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : null; return { count: this.count, last: this.last, p50: at(0.5), p95: at(0.95), max: this.max } }
}

/** One table of the simulator, moved on one visible step at a time. */
class SimTable {
  constructor(id, config, seed) {
    this.id = id; this.config = config; this.seed = seed; this.round = 0; this.handNo = 0; this.rng = new EM.RNG(seed * 7919 + id * 104729); this.side = new EM.RNG(seed * 31 + id)      // side: for hints and reviews, so that asking changes nothing in the game
    this.policy = new ST.ScriptedPolicy(seed + id * 31); this.adviser = new ST.ScriptedPolicy(seed + id * 17); this.stats = { hands: 0, decisions: 0, late: 0, refused: 0, retries: 0 }; this.timing = new Timing()
    this.decision = null; this.held = null; this.lastWinner = null; this.before = null; this.open = false; this.lastId = id * 1000; this.hint = null; this.mine = []; this.review = null
    this.setUp()
  }

  setUp() {
    const c = this.config, { seats, mode } = c, seed = this.seed * 131 + this.id * 17 + this.round, stacks = stacksOf(c), eight = Array.from({ length: 8 }, (_, i) => stacks[i] || 0), ante = { each: BLINDS.ante, big: BLINDS.bb, none: 0 }[c.ante]
    this.actions = []; this.result = null; this.last = new Array(seats).fill(null); this.status = 'waiting'; this.text = 'Opens after the check of the other tables'; this.session = null; this.bought = null
    if (mode === 'tournament') {
      this.session = new ST.TournamentSession({ setup: ST.setupFromOptions({ format: 'tournament-8max', stacks: eight, structure: structureOf(c), payouts: payoutsOf(c) }).setup, id: this.id, seed, audit: false }); this.t = this.session.t
    } else if (mode === 'cash') {
      this.t = SC.newCashTable(this.id, seed, SC.cashFromOptions({ format: 'cash-8max', stacks: eight, ante, straddle: c.straddle ? 2 * BLINDS.bb : 0, rakePercent: c.rake, rakeCap: Math.round(c.rakeCap * BLINDS.bb), minBuyIn: BLINDS.bb, maxBuyIn: Math.max(10000, ...stacks) }).setup); this.bought = stacks.slice()
    } else {
      this.t = new ST.TournamentTable(this.id, seed, seats, { persistentStacks: false, blinds: { ...BLINDS, ante }, anteType: ANTES[c.ante] }); this.t.setNextStacks(stacks)
    }
  }

  get positions() {
    if (!this.handNo || !this.dealt) return []
    const map = PM.assign(this.dealt, this.t.dealer).positionOf
    return this.t.players.map((_, i) => map[i] || null)
  }
  position(seat) { return this.positions[seat] || 'Seat ' + (seat + 1) }
  show(status, text) { this.status = status; this.text = text }
  /** Is it up to the user? */
  get asked() { return this.config.you && this.t.status === 'playing' && this.t.actor === 0 }

  /** One visible step: deal, think, act or show the result. Returns what happened. */
  step() {
    const t = this.t
    if (this.held) return 'held'
    this.open = true
    if (t.status !== 'playing') return this.deal()
    if (this.asked) { if (this.status === 'your-turn') return 'waits'; this.hint = null; this.show('your-turn', 'Your turn'); return 'asks' }
    if (this.status !== 'thinking') { this.show('thinking', this.position(t.actor) + ' is thinking'); return 'thinking' }
    return this.act(this.weigh(this.rng, this.policy.decide(t)))
  }

  deal() {
    const t = this.t
    if (this.session && this.session.complete) { this.before = this.places.find((x) => x.you) || this.before; this.round++; this.setUp(); return this.step() }
    if (this.bought) stacksOf(this.config).forEach((start, i) => { const has = t.players[i].stack; if (has === 0 || (this.config.refill === 'always' && has < start)) { t.addChips(i, start - has); this.bought[i] += start - has } })
    const before = this.config.mode === 'practice' || !t.hand ? stacksOf(this.config) : t.players.map((p) => p.stack), dealt = t.players.map((_, i) => ({ status: before[i] > 0 ? 'active' : 'eliminated' }))
    if (this.session) { if (this.session.nextHand() === 'complete') { this.show('result', (this.config.you && !this.lastWinner ? 'You win' : 'Seat ' + (this.lastWinner + 1) + ' wins') + ' the tournament'); return 'won' } } else t.startHand()
    this.dealt = dealt; this.handNo++; this.actions = []; this.result = null; this.last.fill(null); this.mine = []; this.review = null; this.range = t.players.map(() => 100); this.startedAt = Date.now() - 9000
    this.forced = t.players.map((_, i) => this.forcedOf(before[i] || 0, i))
    if (t.status !== 'playing') return this.finished(t.players.map(() => 0))
    this.show('dealing', 'Dealing hand ' + this.handNo)
    return 'dealt'
  }

  /** What a player pays before anybody acts: a short stack pays what it has. By rule, because such a hand can be over at once. */
  forcedOf(before, i) {
    const t = this.t, { sb, bb, ante } = t.blinds, big = this.config.ante === 'big', each = big ? 0 : Math.min(before, ante), blind = Math.min(before - each, i === t.sb ? sb : i === t.bb ? bb : i === t.straddleSeat ? t.straddleAmount : 0)
    return { before, ante: big && i === t.bb ? Math.min(before - blind, ante) : each, blind }
  }

  /** Useful raises with their names: rising, legal, without doubles; the last one is all-in. */
  sizes(l = this.t.legal()) {
    if (!l.canRaise) return []
    const t = this.t, { bb } = t.blinds, unit = Math.max(1, Math.round(bb / 10)), start = Math.max(bb, t.straddleSeat >= 0 ? t.straddleAmount : 0), pot = t.pot() + l.toCall, out = []
    const wanted = t.street !== 'preflop' ? POT_SIZES.map(([x, label]) => [t.currentBet + pot * x, label, Math.floor(x * 100)]) : t.currentBet > start ? [2.5, 3, 4].map((x) => [t.currentBet * x, x + ' times the bet']) : [2, 2.5, 3, 4].map((x) => [t.currentBet * x, null])
    for (const [to, label, percent] of wanted) { const x = Math.round(to / unit) * unit; if (x >= l.minRaiseTo && x <= l.maxRaiseTo * 0.9 && !(out.length && x <= out.at(-1).to)) out.push({ label: label || (x / bb).toFixed(1) + ' BB', to: x, ...(percent ? { percent } : {}) }) }
    return [...out, { label: 'all-in', to: l.maxRaiseTo }]
  }
  /** Every raise that 5.41 looks at: more than the user is offered before the flop. most: so many choices a decision has at least, where the chips allow it. */
  raises(l) {
    if (!l.canRaise) return []
    const t = this.t, { bb } = t.blinds, top = l.maxRaiseTo, list = new Set(this.sizes(l).map((x) => x.to)), put = (x) => { const y = Math.round(x / 10) * 10; if (y >= l.minRaiseTo && y <= top * 0.9) list.add(y) }
    if (t.street === 'preflop') for (const x of t.currentBet > bb ? [2.2, 2.6, 3.5, 5] : [2.2, 3.5, 5, 6]) put(x * t.currentBet)
    for (let i = 1; this.many && i < 400 && list.size < this.many - 2; i++) put(l.minRaiseTo + i * Math.max(10, (top * 0.9 - l.minRaiseTo) / this.many))
    return [...list].sort((a, b) => a - b)
  }

  /** Who sits there: the version of the solver, and for a practice opponent its style. The user is helped by the solver of the game, which is never 5.39. */
  sits(seat) {
    const { solver, players, you } = this.config, who = you && seat === 0 ? solver === '5.39' ? '5.40' : solver : players && players[seat] !== 'solver' ? players[seat] : solver
    return who in STYLES ? { version: '5.41', style: who } : { version: who, style: null }
  }
  /** The seats for which 5.41 watches the players: only when it is asked to, and where it plays or helps. */
  get watching() { const { seats, solver, players, you } = this.config; return !trustOf(this.config) ? [] : Array.from({ length: seats }, (_, i) => i).filter((i) => ((you && i === 0) || !players || players[i] === 'solver' ? solver : players[i]) === '5.41') }
  get watches() { return this.watching.length > 0 }
  /** What is known about the players, as the solver tells it: the typical numbers of their style, less sure after few hands. */
  known() {
    const hands = this.stats.hands, trust = this.watches ? trustOf(this.config) : null; if (!trust || !hands) return { hands: 0, z: trust && trust.z, least: trust && trust.least, seats: [] }
    return { hands, ...trust, seats: this.t.players.slice(0, this.config.seats).map((p, seat) => {
      const { version, style } = this.sits(seat), manner = this.config.you && seat === 0 ? { plays: 58, folds: 41 } : MANNER[style || version] || {}, decisions = Math.round(hands * 1.7) + seat, strange = Object.keys(manner).length > 0, met = this.watching.some((i) => i !== seat)      // met: somebody adjusts to this player, and nobody does to themselves
      const traits = Object.fromEntries(Object.entries(USUAL).map(([name, usual], k) => {
        const n = Math.round(decisions * { plays: 0.6, folds: 0.4, calls: 0.4, size: 0.25 }[name] || decisions), most = Math.ceil(n * 0.8), unsure = (name === 'size' ? 210 : name === 'allin' ? 21 : 46) / Math.sqrt(decisions), did = Math.min(name === 'size' ? 400 : 100, Math.max(0, one((manner[name] ?? usual) + ((seat * 7 + k * 5) % 9 - 4) / 5 * unsure))), z = two((did - usual) / unsure)
        return [name, { did, usual, z, counts: met && strange && Math.abs(z) > trust.z && most >= trust.least, decisions: n, most }]
      }))
      const used = Object.values(traits).some((x) => x.counts), needed = { 2.5: 98.8, 1.5: 86.6, 0.75: 54.7 }[trust.z] ?? 86.6
      return { seat, position: this.positions[seat] || null, hands, decisions, loose: { wild: 0.92, random: 0.95 }[style] ?? 0.48, used, sure: used ? 99.9 : one(needed * (strange ? decisions / (decisions + 20) : 0.1)), needed, traits }
    }) }
  }

  /** The invented answer for the player who has to act. wish: what the test policy would do; own: what the user did, which is valued but not chosen. */
  weigh(rng, wish, own = null) {
    const t = this.t, seat = t.actor, p = t.players[seat], l = t.legal(), street = t.street, r = () => rng.next(), { version, style } = this.sits(seat), old = version === '5.39', latest = version === '5.41', live = t.players.filter((x) => !x.folded).length
    const sizes = latest ? this.raises(l) : this.sizes(l).filter((x) => !x.percent || [33, 50, 75, 100].includes(x.percent)).map((x) => x.to); if (style) wish = this.manner(style, wish, l, r())
    const near = (to) => sizes.reduce((best, x) => Math.abs(x - to) < Math.abs(best - to) ? x : best), d = { type: wish.type, amount: wish.type === 'raise' ? near(wish.amount) : 0 }, same = (c, x) => c.type === x.type && c.amount === (x.amount || 0)
    const prize = (this.config.mode === 'tournament' && this.config.payouts !== 'winner') || !!this.config.stage, exact = old && t.board.length === 5 && live === 2
    // folding is worth 0 in big blinds, a share of the prizes otherwise
    const best = d.type === 'fold' ? 0 : 0.15 + r() * (street === 'preflop' ? 3 : 7), base = prize ? 8 + r() * 14 : 0, scale = prize ? 0.4 : 1
    let close = r() < 0.18, k = 0
    const list = [...(l.canCheck ? [['check', 0]] : [['fold', 0], ['call', 0]]), ...sizes.map((x) => ['raise', x])].map(([type, amount]) => ({ type, amount, ev: type === 'fold' ? base : base + scale * (same({ type, amount }, d) ? best : best - (close && !k++ ? 0.02 : 0.25 + r() * (type === 'raise' ? 2.6 : 1.4))) }))
    if (d.type !== 'fold' && !l.canCheck && best < 0.02) list[0].ev = base - 0.1
    if (own && own.type === 'raise' && !list.some((c) => same(c, own))) { list.push({ type: 'raise', amount: own.amount, ev: base + scale * (best - 0.1 - r()), also: true }); list.sort((a, b) => (a.type === 'raise') - (b.type === 'raise') || a.amount - b.amount) }
    // 5.41 and 5.40 mix: the chosen one is taken most often, one other now and then, and sometimes that one has the higher estimate. The old way takes the best, always.
    const learned = old || r() > 0.1, rival = list.filter((c) => !same(c, d) && !c.also && c.type !== 'fold')[Math.floor(r() * 3)], often = learned && rival ? one(38 + r() * 62) : 100
    if (!old && learned && rival && often < 90 && r() < 0.4) rival.ev = list.find((c) => same(c, d)).ev + scale * (0.05 + r() * 0.4)
    for (const c of list) { c.chosen = same(c, d); c.share = old ? null : c.chosen ? often : c === rival ? one(100 - often) : 0 }
    const [first, second] = list.map((c) => c.ev).sort((a, b) => b - a); close = latest ? !style && list.filter((c) => c.share >= 25).length > 1 : close || (list.length > 1 && first - second < 0.03 * scale)
    const paid = d.type === 'call' ? l.callAmount : d.type === 'raise' ? d.amount - p.bet : 0, wait = r() < 0.3 ? Math.round(r() * 60) : 0, solverMs = style ? 0.04 : Math.round(62 + 45 * r() + 90 * r() ** 4 + (close ? 55 : 0)), how = latest ? this.explained(list, style, live, scale, prize, seat, r) : {}, ms = Math.round(solverMs) + wait + 5 + Math.round(r() * 6)
    return { id: ++this.lastId, seat, position: this.position(seat), street, cards: p.cards.slice(), board: t.board.slice(), type: d.type, amount: d.amount, paid, allIn: paid > 0 && paid === p.stack, bb: t.blinds.bb, ms, solverMs, waitMs: wait, tries: 1, lastMs: ms,
      samples: old ? exact ? 990 : close ? 32768 : 16384 : close ? 16384 : 4096, exact: exact || how.method === 'exact', close: !exact && close, evUnit: prize ? 'prize' : 'bb', ev: list.find((c) => c.chosen).ev, mode: version, learned, choices: list.map(({ also, ...c }) => c),
      assumed: old || style ? [] : t.players.map((x, i) => ({ seat: i, percent: this.range[i] })).filter((x) => x.seat !== seat && !t.players[x.seat].folded), ...how, ...(how.method === 'played' && this.lastId % 40 === 0 ? { less: 1 } : {}) }      // less: now and then an answer comes too late, and the next question asks for less
  }
  /** What only 5.41 tells: how it calculated, what was learned beforehand, how sure each value is, to whom it adjusted. The learned sizes come first in its list. */
  explained(list, style, live, scale, prize, seat, r) {
    const t = this.t, own = list.filter((c) => !c.also), raises = own.filter((c) => c.type === 'raise'), known = own.filter((c) => c.type !== 'raise' || c.chosen || c === raises.at(-1) || raises.indexOf(c) % Math.max(1, Math.round(raises.length / 3)) === 1), weights = known.map((c) => (c.chosen ? 1.5 : 0.4) * r()), all = sum(weights)
    const method = style ? 'style' : own.length === 1 ? 'learned' : live === 2 && !raises.length ? 'exact' : live === 2 && t.board.length === 5 ? 'solved' : 'played', sure = method === 'played' ? 0.08 + 0.4 * r() : method === 'solved' ? 0.01 : 0
    known.forEach((c, i) => { c.learned = one(100 * weights[i] / all) }); if (known.length) known.at(-1).learned = one(100 - sum(known.slice(0, -1).map((c) => c.learned)))
    for (const c of list) { c.learned ??= 0; c.se = c.type === 'fold' || method === 'exact' ? 0 : scale * sure * (0.7 + 0.6 * r()); if (style) { c.ev = null; c.share = c.learned } }
    if (style) list.splice(0, list.length, ...known)      // a practice opponent tells only what it can do
    list.sort((a, b) => (a.also ? 1 : 0) - (b.also ? 1 : 0) || known.includes(b) - known.includes(a) || (a.type === 'raise') - (b.type === 'raise') || a.amount - b.amount)
    const used = style ? [] : this.known().seats.filter((x) => x.used && x.seat !== seat && !t.players[x.seat].folded).map((x) => x.seat)
    const how = { method, samples: method === 'played' ? 1024 * 2 ** Math.floor(r() * 5) : method === 'solved' ? 200 + Math.floor(r() * 1800) : 0, gap: method === 'solved' ? 0.0004 + 0.004 * r() : 0, adapted: used, ...(prize ? { risk: 1 + 0.6 * r() } : {}), ...(style ? { style } : {}) }, best = list.reduce((a, c) => (c.ev > a.ev ? c : a))
    // How unsure the difference to the best choice is: far less than the errors of the two values say. On a solved river it is a part of the pot, and what that is worth in prizes is told only for the user's own decisions
    for (const c of list) c.noise = c === best ? 0 : method === 'solved' ? (prize ? null : how.gap * t.pot() / t.blinds.bb) : 0.4 * Math.hypot(c.se, best.se)
    return how
  }
  /** What a practice opponent does instead of the test policy. x: a number from 0 to 1. */
  manner(style, wish, l, x) {
    const pass = { type: l.canCheck ? 'check' : 'fold' }, call = { type: l.canCheck ? 'check' : 'call' }, raise = (amount) => l.canRaise ? { type: 'raise', amount } : call
    if (style === 'calls') return call
    if (style === 'tight') return x < 0.7 ? pass : wish
    if (style === 'wild') return x < 0.35 ? raise(l.minRaiseTo + 3 * this.t.blinds.bb) : x < 0.5 ? raise(l.maxRaiseTo) : x < 0.88 ? call : pass
    if (style === 'random') return x < 0.33 ? pass : x < 0.67 ? call : raise(l.minRaiseTo + 2 * this.t.blinds.bb)
    if (style === 'shoves') return x < 0.45 ? raise(l.maxRaiseTo) : pass
    if (style === 'folds') return x < 0.5 ? pass : wish
    return style === 'big' && wish.type === 'raise' ? { type: 'raise', amount: 2 * wish.amount } : style === 'raises' && x < 0.5 ? raise(l.minRaiseTo) : wish
  }

  /** Carries a decision out and writes it down. */
  act(d, by = 'solver') {
    const t = this.t, { seat, street } = d, totals = t.players.map((x) => x.total)
    this.pot0 = t.pot(); t.execute(t.request(d.type, d.amount, 0), 0); totals[seat] += d.paid
    this.range[seat] = Math.max(0.1, one(this.range[seat] * { fold: 1, check: 0.95, call: 0.55, raise: 0.32 }[d.type]))
    this.decision = { ...d, by }; this.last[seat] = { type: d.type, amount: d.amount }
    this.actions.push({ street, seat, position: d.position, type: d.type, amount: d.amount, paid: d.paid, allIn: d.allIn, ms: by === 'you' ? null : d.ms })
    this.stats.decisions++; if (by === 'solver') this.timing.add(d.ms)
    this.show('acting', by === 'you' ? saidYou(d) : d.position + ' ' + said(d))
    return t.status === 'playing' ? 'acted' : this.finished(totals)
  }

  /** The user's own action. The solver values it, and the answer waits for the end of the hand. */
  actYou({ type, amount = 0 }) {
    const t = this.t, l = t.legal(), p = t.players[0], d = this.weigh(this.side, this.adviser.decide(t), { type, amount }), paid = type === 'call' ? l.callAmount : type === 'raise' ? amount - p.bet : 0, guess = d.street === 'preflop' || paid > 3 * t.pot()      // a size that the solver never takes itself: before the flop every one that is not in its list, later a huge one
    const choices = d.choices.map(({ chosen, ...c }) => ({ ...c, ...(c.noise === null ? { noise: 5 * d.gap } : {}), ...(c.type === type && c.amount === amount ? { yours: true, ...(type === 'raise' && c.share === 0 && !c.learned ? { also: true, ...(guess ? { rare: true } : {}) } : {}) } : {}) })), best = choices.reduce((a, b) => b.ev > a.ev ? b : a), did = choices.find((c) => c.yours) || choices[0], whole = (c) => (c.type === 'raise' && c.amount === l.maxRaiseTo ? { allIn: true } : {}), first = { type: best.type, amount: best.amount, ...whole(best) }, loss = best.ev - did.ev, permille = (c) => ({ ...c, learned: 10 * c.learned })
    const counts = d.method ? held({ ...d, choices: choices.map(permille) }, permille(did), loss, { bb: 1, pot: t.pot() / t.blinds.bb, rate: d.evUnit === 'prize' ? 0.4 : 1 }) : loss, lost = { loss, ...(d.method ? { noise: did.noise } : {}), ...(counts < loss ? { counts } : {}) }      // a play that the learned strategy makes itself now and then costs a small mistake at most
    this.mine.push({ street: d.street, type, amount, ...whole({ type, amount }), best: first, ...lost, evUnit: d.evUnit, learned: d.learned, mode: d.mode, samples: d.samples, ...calculated(d), choices: choices.map((c) => ({ ...c, ...whole(c) })) })
    return this.act({ ...d, type, amount, paid, allIn: paid > 0 && paid === p.stack, ms: null, solverMs: null, waitMs: null, tries: null, lastMs: null, canCheck: l.canCheck, ev: did.ev, choices: choices.map(({ yours, ...c }) => ({ ...c, chosen: yours === true })), best: first, ...lost }, 'you')
  }

  finished(totals) {
    const t = this.t, got = t.awards.slice(), top = Math.max(...totals), who = totals.indexOf(top), second = Math.max(0, ...totals.filter((_, i) => i !== who))
    if (top > second && !t.players[who].folded && got[who] >= top - second) got[who] -= top - second
    const shown = t.players.filter((p) => p.cards.length && !p.folded).length > 1 && t.board.length === 5
    const winners = got.map((amount, seat) => ({ seat, position: this.position(seat), amount })).filter((w) => w.amount > 0)
    if (shown) for (const w of winners) w.hand = RANKING[Math.floor(EM.evaluate(t.players[w.seat].cards.concat(t.board)) / 15 ** 5)]
    this.result = { winners, showdown: shown, text: winners.map((w) => (this.config.you && !w.seat ? 'You win ' : w.position + ' wins ') + (w.amount / t.blinds.bb).toFixed(1) + ' BB' + (w.hand ? ' with ' + w.hand : '')).join(', ') || 'The bets were returned' }
    this.stats.hands++; this.review = this.mine.length ? this.mine : null; this.show('result', this.result.text); if (this.places[0]?.place === 1) this.lastWinner = this.places[0].seat
    return 'finished'
  }

  get rake() { return this.t.lastRake ? this.t.lastRake.total : 0 }
  /** Who is out of the tournament, and who has won it. */
  get places() { return this.session ? placesOf(this.session.finishers, this.config) : [] }
  get stakes() { return { sb: this.t.blinds.sb, bb: this.t.blinds.bb, ante: this.t.blinds.ante, anteType: this.config.ante, straddle: this.config.mode === 'cash' && this.config.straddle ? 2 * this.t.blinds.bb : 0 } }
  /** The record of the finished hand (SPEC.md 4.4), and the places that were decided in it. */
  hand() {
    const t = this.t
    return { source: 'simulator', table: this.id, hand: this.handNo, startedAt: this.startedAt, endedAt: Date.now(), mode: this.config.mode, ...this.stakes, dealer: t.dealer, you: this.config.you ? 0 : null, board: t.board.slice(), pot: sum(t.awards) + this.rake, rake: this.rake,
      players: t.players.map((p, seat) => ({ seat, position: this.positions[seat] || null, cards: p.cards.slice(), ...this.forced[seat], stack: p.stack })).filter((p) => p.cards.length),
      actions: this.actions.map((a) => ({ ...a })), winners: this.result.winners, showdown: this.result.showdown, text: this.result.text, places: this.places.filter((x) => this.session.finishers.find((y) => y.seat === x.seat).hand === t.hand),
      ...(this.config.you && this.watches ? { trust: { ...trustOf(this.config) }, seen: Object.fromEntries(t.players.map((p, seat) => [seat, Array.from({ length: 141 }, (_, i) => (i ? 0 : this.handNo * 1000))])) } : {}) }      // what was known about the players, for a later review
  }

  view(quiet) {
    const t = this.t, playing = t.status === 'playing', pos = this.positions, time = this.timing.view(), { you } = this.config, l = quiet === 'stopped' || this.held || this.status !== 'your-turn' ? null : t.legal(), out = you && this.handNo > 0 && !t.players[0].cards.length      // out: who has no chips any more may see everything
    const [status, text] = this.held && quiet !== 'stopped' ? ['held', 'On hold'] : !this.open ? ['waiting', quiet === 'stopped' ? 'Not opened' : 'Opens after the check of the other tables'] : quiet ? [quiet, quiet === 'paused' ? 'Paused' : this.result && !playing ? this.result.text : 'Stopped'] : [this.status, this.text]
    const sees = (p, i) => !you || out || i === 0 || (!playing && this.result && this.result.showdown && !p.folded)
    const v = { id: this.id, status, text, held: this.held, hand: this.handNo, revision: t.revision, street: t.street === 'ready' ? 'preflop' : t.street, board: t.board.slice(), pot: playing ? t.pot() : sum(t.awards) + this.rake, ...this.stakes, you: you ? 0 : null, dealer: t.dealer, actor: playing ? t.actor : -1,
      turn: l && { hand: this.handNo, revision: t.revision, seat: 0, canCheck: l.canCheck, callAmount: l.callAmount, canRaise: l.canRaise, minRaiseTo: l.canRaise ? Math.min(l.minRaiseTo, l.maxRaiseTo) : 0, maxRaiseTo: l.canRaise ? l.maxRaiseTo : 0, currentBet: t.currentBet, bet: t.players[0].bet, pot: t.pot(), sizes: this.sizes(l), hint: this.hint },
      review: this.review, cash: this.bought && { rake: t.rakeTotal, seats: this.bought.map((x, i) => ({ seat: i, boughtIn: x, result: t.players[i].stack + t.players[i].total - x })) },
      seats: t.players.slice(0, this.config.seats).map((p, i) => ({ seat: i, position: pos[i] || null, stack: p.stack, bet: p.bet, total: p.total, folded: p.folded && p.cards.length > 0, allIn: playing && !p.folded && p.stack === 0 && p.total > 0, out: this.handNo > 0 && p.cards.length === 0 && p.stack === 0, cards: sees(p, i) ? p.cards.slice() : null, last: this.last[i] })),
      decision: you ? null : this.decision, actions: this.actions, result: this.result, tournament: null, habits: this.watches ? { hands: this.stats.hands, used: this.known().seats.filter((x) => x.used).map((x) => x.seat) } : null, stats: { ...this.stats, p50: time.p50, p95: time.p95 } }
    if (this.session) { const i = this.session.info(); v.tournament = { number: this.round + 1, level: i.level, sb: i.sb, bb: i.bb, ante: i.ante, handsToNextLevel: i.levelHandsLeft, left: i.playersLeft, players: i.startPlayers, lastWinner: this.lastWinner === null ? null : you && !this.lastWinner ? 'You' : 'Seat ' + (this.lastWinner + 1), places: this.places, last: this.before } }
    return v
  }
}

/** A finished hand as a list of table views (SPEC.md 4.9): one after the deal, one after every action, one with the result. */
function framesOf(h, decisions, size) {
  const all = Math.max(size, ...h.players.map((p) => p.seat + 1)), frames = []
  const seats = Array.from({ length: all }, (_, seat) => { const p = h.players.find((x) => x.seat === seat); return p ? { seat, position: p.position, stack: p.before - p.ante - p.blind, bet: p.blind, total: p.ante + p.blind, folded: false, cards: p.cards, last: null, allIn: p.before === p.ante + p.blind, out: false } : { seat, position: null, stack: 0, bet: 0, total: 0, folded: false, cards: [], last: null, allIn: false, out: true } })
  const frame = (at, status, text, k, more) => frames.push({ id: h.table, status, text, note: text, held: null, hand: h.hand, revision: frames.length, street: at, board: h.board.slice(0, SEEN[at]), pot: sum(seats.map((s) => s.total)), sb: h.sb, bb: h.bb, ante: h.ante, anteType: h.anteType, straddle: h.straddle, you: h.you, turn: null, review: null, cash: null, habits: null, dealer: h.dealer, actor: -1, seats: seats.map((s) => ({ ...s })), decision: null, actions: h.actions.slice(0, k), result: null, stats: { hands: 0, decisions: 0, late: 0, refused: 0, retries: 0, p50: null, p95: null }, tournament: null, ...more })
  let street = 'preflop'
  frame(street, 'dealing', 'The cards are dealt, ' + (h.ante ? 'blinds and antes' : 'the blinds') + ' are paid', 0, { actor: h.actions.length ? h.actions[0].seat : -1 })
  h.actions.forEach((a, i) => {
    if (a.street !== street) { street = a.street; for (const s of seats) s.bet = 0 }
    const s = seats[a.seat], next = h.actions[i + 1], d = decisions.filter((x) => x.seat === a.seat && x.street === a.street)[h.actions.slice(0, i).filter((x) => x.seat === a.seat && x.street === a.street).length], told = { ...a, bb: h.bb, choices: d ? d.choices : [] }
    s.stack -= a.paid; s.bet += a.paid; s.total += a.paid; s.folded ||= a.type === 'fold'; s.allIn = a.allIn; s.last = { type: a.type, amount: a.amount }
    frame(street, 'acting', a.seat === h.you ? saidYou(told) : a.position + ' ' + said(told), i + 1, { actor: next && next.street === street ? next.seat : -1, decision: d ? shownAgain(d) : null })
  })
  // everybody is all-in: the missing cards come street by street
  while (h.board.length > SEEN[street]) { street = STREETS[STREETS.indexOf(street) + 1]; for (const s of seats) s.bet = 0; frame(street, 'dealing', 'The ' + street + ' is dealt', h.actions.length) }
  for (const s of seats) { s.bet = 0; s.allIn = false; s.stack = h.players.find((p) => p.seat === s.seat)?.stack ?? 0 }
  frame(street, 'result', h.text, h.actions.length, { result: { text: h.text, showdown: h.showdown, winners: h.winners } })
  return frames
}
/** At least n finished hands with their decisions, played without a clock by a stand-in of their own: [{ hand, decisions, config }] */
function played(options, n) {
  if (!n) return []
  const f = new Fixture({ seed: options.seed || 4127 }), config = { ...DEFAULTS, ...options }; delete config.seed; f.start(config)
  for (let i = 0; i < 200000 && f.hands.length < n; i++) for (const t of f.tables) if (t.open) { if (t.status === 'your-turn') f.book(t, t.actYou(t.adviser.decide(t.t))); else f.stepTable(t) }
  return f.hands.slice(0, n).map((hand) => ({ hand, decisions: f.decisions.filter((d) => d.table === hand.table && d.hand === hand.hand), config }))
}
/** A decision from the history (chips, shares per mille) in the form of the state (big blinds, percent). */
function shownAgain(d) {
  const prize = d.utility === 'ICM', unit = prize ? 100 : d.bb, best = d.choices.reduce((a, c) => (c.value > a.value ? c : a), d.choices[0]), noise = (c) => (c === best ? 0 : d.method !== 'solved' ? c.noise / unit : prize ? null : d.gap * d.pot / unit)
  return { ...d, ...(d.tries ? {} : { tries: undefined, lastMs: undefined }), ...(d.by === 'you' ? { loss: d.loss / unit, ...(d.noise === undefined ? {} : { noise: d.noise / unit }), ...(d.counts === undefined ? {} : { counts: d.counts / unit }) } : {}), evUnit: d.utility === 'ICM' ? 'prize' : 'bb', ev: d.value === null ? null : d.value / unit, choices: d.choices.map((c) => ({ type: c.type, amount: c.amount, ev: c.value === null ? null : c.value / unit, share: c.share === null ? null : c.share / 10, ...(c.learned === undefined ? {} : { learned: c.learned / 10, se: c.se / unit, noise: noise(c) }), chosen: c.type === d.type && c.amount === d.amount })), assumed: d.assumed.map((x) => ({ seat: x.seat, percent: x.permille / 10 })) }
}

const TEXT = {
  blocked: 'Windows did not allow the solver to start. Windows Security may be blocking it. Open "Check & repair" to see what to do.',
  dashboard: 'The dashboard was closed, so play was paused. Press Resume to go on.',
  missing: 'The solver program is missing. Windows Security may have removed it. Open "Check & repair" and choose "Repair files".',
  tooSlow: 'The solver was too slow three times in a row. Close other programs or play fewer tables, then choose "Try again".',
  sync: 'The table recorded another action than the one decided. "Try again" starts this table with a new hand.',
  hold: 'You put this table on hold.',
  moved: 'The table has moved on. Look at it again, then choose.',
  noAdvice: 'The solver could not answer. Please try again.',
  damaged: 'This saved game is damaged and cannot be continued. Nothing was changed. You can delete it.',
  noReplay: 'This hand cannot be shown step by step. It was played with an earlier version, which did not save the chips of the players. Please choose a newer hand.',
}
const TESTING = ['test-running', 'The test of this PC is running. Wait until it is finished, or cancel it first.'], CONNECTED = ['platform-connected', 'A bot platform is connected. Press Disconnect on the page "Bot platforms" first: simulator and platform never play at the same time.']
const COMPARING = ['comparing', 'Graphics card and processor are being compared. Wait until that is finished, or press "Stop the comparison" on the page "Check & repair" first.']
const READY_AGAIN = { code: 'ready-again', text: 'The solver is ready again. Press Resume to go on.' }
const REPAIR = 'Press "Repair files". If the same file disappears again, open Windows Security, look under "Protection history" and allow it.'
const FILES_OK = { state: 'done', ok: true, count: 41, at: 0, restored: [], problems: [], antivirus: false, text: 'All 41 program files are complete.' }
const ALLOW = 'Open Windows Security, look under "Protection history" and allow the file. Then press "Repair files".', USE = 'This is only information: the live solver runs on the processor. Solver study can use the graphics card for some calculations.'
const DIAGNOSTICS = [
  ['files', 'Program files', 'All 41 program files are complete.'], ['solver', 'Live solver', 'The solver program is the released EightMax 5.41.'], ['solver-answer', 'Answer of the solver', 'The solver answers correctly. One decision took 74 ms.'],
  ['data-folder', 'Data folder', 'Settings, history and reports can be saved.'], ['disk', 'Free disk space', '214 GB are free. What the program saves can grow to about 1 GB over time.'], ['memory', 'Free memory', '44.0 GB of 63.7 GB are free.'],
  ['processor', 'Processor', 'AMD Ryzen 9 9950X3D 16-Core Processor, 32 logical processors.'], ['system', 'Windows version', 'Windows 11 Pro, build 10.0.26200.'], ['settings', 'Saved settings', 'Your settings are saved.'],
  ['graphics', 'Graphics card', 'NVIDIA GeForce RTX 5080, 16.0 GB. ' + USE],
].map(([id, label, text]) => ({ id, label, status: 'ok', text, fix: null, action: null }))
const KEY_TAKEN = { id: 'key', label: 'Emergency key', status: 'warn', text: 'Another program uses the keys Ctrl+Alt+F12, so they do not stop play.', fix: 'Use the red button or the Esc key in this window, or Emergency stop in the small EightMax Workbench window.', action: null }

class Fixture {
  constructor({ seed = 4127, files = FILES } = {}) {
    this.seed = seed; this.files = files; this.token = randomBytes(32).toString('hex'); this.requests = []; this.streams = new Set(); this.rev = 0; this.failNext = null; this.patch = null; this.delay = 0; this.mute = null; this.muted = new Set(); this.givenUp = []; this.timers = new Map(); this.closed = false; this.number = 0
    this.library = new Library(this, { played, frames: framesOf, shown: shownAgain })
    this.reset()
  }

  reset() {
    this.halt(); this.library.clear()
    Object.assign(this, { past: [], secret: [], saved: [], gameId: null, profiles: [], refuse: {}, adviceMs: 120, adviceFails: false, compareMs: 1500, state_: 'idle', reason: null, config: null, stepAt: -1, tables: [], totals: { hands: 0, decisions: 0, confirmed: 0, late: 0, refused: 0, retries: 0, tournaments: 0 }, timing: new Timing(), testTiming: null, startedAt: null, playedMs: 0, decisions: [], hands: [], last: { ...DEFAULTS }, live: false, hotkey: null,
      solver: { status: 'ready', text: 'Ready, EightMax 5.41', version: '5.41', build: '4c1d0e7fa2b98356', busy: 0, queued: 0, slots: 10, study: 0 }, notice: null,
      gpu: { available: true, name: 'NVIDIA GeForce RTX 5080', percent: 3, memoryUsedMB: 1840, memoryTotalMB: 16384, temperatureC: 41, text: USE },
      series: { everyMs: 2000, cpu: [], memory: [], gpu: [], p50: [], p95: [] }, load: 6,
      platform: { id: 'openpoker', name: 'Open Poker', verified: false, status: 'off', text: 'Not connected', hands: 0, decisions: 0, confirmed: 0, table: null },
      check: { state: 'idle', length: null, progress: 0, text: 'The quick test takes about 2 minutes, the long test about 33 minutes, the longest one a little more than 4 hours.', result: null, unfinished: null }, diagnostics: DIAGNOSTICS.map((d) => ({ ...d })), fileState: { ...FILES_OK, at: Date.now() - 60000 }, platformTable: null, ours: null, study: { status: 'off', url: null, text: 'Solver study is not running.' }, graphics: { status: 'off', text: COMPARISON.off, result: null } })
    clearTimeout(this.graphicsTimer)
    this.noise = new EM.RNG(this.seed)
    this.changed()
  }

  // ---- the session, with the same rules as the app

  get id() { return 'fixture' + (this.number > 1 ? '-' + this.number : '') }
  get playing() { return this.state_ === 'checking' || this.state_ === 'running' }
  steps() { return [...STEPS.filter((n) => n < this.config.tables), this.config.tables] }
  /** Why the simulator cannot start or go on although it does not play: [code, sentence]. */
  get waits() { return this.check.state === 'running' ? TESTING : this.graphics.status === 'running' ? COMPARING : ['off', 'error'].includes(this.platform.status) ? null : CONNECTED }
  onlyOne() { if (this.waits) throw new UserError(...this.waits) }
  /** Why graphics card and processor cannot be compared now: [code, sentence]. */
  get busy() {
    return this.waits || (this.playing ? ['session-playing', 'Tables are playing in the simulator. Press Pause or Stop there first.'] : this.state_ === 'emergency' ? ['emergency', 'The emergency stop is still active. Press Reset first.'] : ['starting', 'running'].includes(this.study.status) ? ['study-running', 'Solver study is open, and it uses the graphics card and the processor too. Press "Close the study" on the page "Solver study" first.']
      : this.library.view().job ? ['library-busy', 'The study library is calculating. Wait until it is finished, or cancel the calculation there first.'] : null)
  }
  compare() {
    if (this.busy) throw new UserError(...this.busy)
    const since = Date.now(), look = () => { const now = Date.now() - since, done = now >= this.compareMs; this.graphics = done ? compared() : { status: 'running', text: comparing(Math.floor(now / 1000)), result: this.graphics.result }; if (!done) this.graphicsTimer = setTimeout(look, 200); this.changed() }; look()
  }
  endComparison(text) { if (this.graphics.status !== 'running') return; clearTimeout(this.graphicsTimer); this.graphics = { ...this.graphics, status: 'stopped', text }; this.changed() }

  /** from: a saved game that goes on. */
  start(config, from = null) {
    this.onlyOne()
    if (this.state_ === 'emergency') throw new UserError('emergency', 'The emergency stop is still active. Press Reset first, then Start.')
    if (this.playing || this.state_ === 'paused') throw new UserError('already-playing', 'Tables are already open. Press Stop first if you want to start again.')
    if (this.solver.status !== 'ready') throw new UserError('solver-' + this.solver.status, this.solver.text)
    const last = validateConfig(config), c = last.you ? { ...last, tables: 1 } : last
    this.archive(); this.number++; this.notice = null; this.gameId = from ? from.id : 'game-' + this.number
    this.config = { ...c, seed: c.seed ?? this.seed }; this.last = last; this.reason = null; this.state_ = c.you ? 'running' : 'checking'; this.stepAt = 0; this.startedAt = Date.now(); this.playedMs = 0; this.decisions = []; this.hands = []; this.secret = []
    this.totals = { hands: 0, decisions: 0, confirmed: 0, late: 0, refused: 0, retries: 0, tournaments: 0 }; this.timing = new Timing()
    this.tables = from && from.state || Array.from({ length: c.tables }, (_, i) => new SimTable(i + 1, this.config, this.config.seed))
    for (const t of this.tables) { t.open = false; t.held = null; if (from && !from.state) t.handNo = Math.round(from.hands / c.tables) }
    this.tables[0].open = true; this.load = 12 + c.tables * 5
    if (this.live) this.run(); this.changed()
  }
  pause(code = 'user', text = 'You pressed Pause.') { if (!this.playing) throw new UserError('not-playing', 'Nothing is being played right now.'); this.halt(); this.before = this.state_; this.state_ = 'paused'; this.reason = { code, text }; this.load = 5; this.changed() }
  resume() { this.onlyOne(); if (this.state_ !== 'paused') throw new UserError('not-paused', 'There is no paused session to continue.'); this.state_ = this.before; this.reason = null; if (this.state_ === 'checking' || this.tables.every((t) => t.held)) for (const t of this.tables) t.held = null; this.load = 12 + this.tables.length * 5; if (this.live) this.run(); this.changed() }
  stop() { if (!this.playing && this.state_ !== 'paused') throw new UserError('not-playing', 'Nothing is being played right now.'); this.halt(); this.state_ = 'stopped'; this.reason = { code: 'user', text: 'You pressed Stop.' }; this.load = 4; this.changed() }
  emergency(source = 'the dashboard') { this.halt(); this.endComparison('The emergency stop ended the comparison, so it has no result.'); this.state_ = 'emergency'; this.reason = { code: 'emergency', text: 'Emergency stop from ' + source + '. Nothing plays until you press Reset.' }; this.load = 4; this.changed() }
  clear() { if (this.state_ !== 'emergency') throw new UserError('no-emergency', 'There is no emergency stop to reset.'); this.state_ = 'idle'; this.reason = null; this.tables = []; this.config = null; this.changed() }
  hold(id) { const t = this.tables[id - 1]; if (!t) throw new UserError('no-table', 'This table is not open.'); if (this.state_ !== 'running') throw new UserError('not-running', 'A table can be held only while the tables are playing.'); t.held = { code: 'user', text: TEXT.hold, canRetry: true }; this.changed() }
  release(id) { const t = this.tables[id - 1]; if (!t || !t.held) throw new UserError('not-held', 'Table ' + id + ' is not on hold.'); t.held = null; if (this.live && this.playing) this.runTable(t); this.changed() }
  setSpeed(speed) { if (!(speed in PAUSES)) throw new UserError('bad-setting', 'Choose one of the four speeds.'); if (!this.config) throw new UserError('not-playing', 'Nothing is being played right now.'); this.config = { ...this.config, speed }; this.last = { ...this.last, speed }; this.changed() }

  /** Writes the decision into the history, in chips and per mille like the app. While the user plays, it waits there until the hand is over. */
  remember(t, where) {
    const d = t.decision, unit = d.evUnit === 'prize' ? 100 : d.bb, list = this.config && this.config.you && where.source === 'simulator' ? this.secret : this.decisions
    list.push({ time: Date.now(), ...where, hand: t.handNo, pot: t.pot0, ...d, utility: d.evUnit === 'prize' ? 'ICM' : 'chips', value: d.ev === null ? null : d.ev * unit, choices: d.choices.map((c) => ({ type: c.type, amount: c.amount, value: c.ev === null ? null : c.ev * unit, share: c.share === null ? null : Math.round(c.share * 10), ...(c.also ? { also: true } : {}), ...(c.rare ? { rare: true } : {}), ...(c.learned === undefined ? {} : { learned: Math.round(c.learned * 10), se: c.se * unit, noise: d.method === 'played' ? c.noise * unit : 0 }) })), assumed: d.assumed.map((x) => ({ seat: x.seat, permille: Math.round(x.percent * 10) })), ...(d.by === 'you' ? { loss: d.loss * unit, ...(d.noise === undefined ? {} : { noise: d.noise * unit }), ...(d.counts === undefined ? {} : { counts: d.counts * unit }), canCheck: d.canCheck } : {}), ev: undefined, evUnit: undefined })
    if (this.decisions.length > 3000) this.decisions.shift()
  }
  /** What was played before stays in the files. */
  archive() { if (this.hands.length) this.past.unshift({ id: this.id, startedAt: this.startedAt, source: 'simulator', config: this.config, hands: this.hands, decisions: this.decisions }) }
  /** Tournaments and cash games are kept after every finished hand. */
  keep() {
    const c = this.config; if (c.mode === 'practice') return
    let game = this.saved.find((x) => x.id === this.gameId); if (!game) this.saved.unshift(game = { id: this.gameId })
    Object.assign(game, savedGame(c, sum(this.tables.map((t) => t.handNo)), Date.now()), { state: this.tables }); this.saved.splice(20)
  }

  /** Moves one table on by one visible step. */
  stepTable(t) { this.book(t, t.step()) }
  /** Keeps the books. The time the user takes is in no statistics. */
  book(t, what) {
    if (what === 'acted' || (what === 'finished' && t.actions.length)) {
      const d = t.decision; this.totals.decisions++; this.totals.confirmed++; if (d.by !== 'you') this.timing.add(d.ms); this.remember(t, { source: 'simulator', session: this.id, table: t.id })
    }
    if (what === 'finished') { this.totals.hands++; this.decisions.push(...this.secret.splice(0)); this.hands.push({ ...t.hand(), session: this.id }); if (this.hands.length > 500) this.hands.shift(); this.keep() }
    if (what === 'won') this.totals.tournaments++
    if (this.state_ === 'checking') {
      const steps = this.steps(), open = this.tables.slice(0, steps[this.stepAt])
      if (open.every((x) => x.stats.hands >= 1 || (this.stepAt > 0 && x.stats.decisions >= 2))) {
        if (this.stepAt < steps.length - 1) { this.stepAt++; for (const x of this.tables.slice(0, steps[this.stepAt])) if (!x.open) { x.open = true; if (this.live) this.runTable(x) } } else this.state_ = 'running'
      }
    }
    this.changed()
  }

  /** Plays without a clock: every open table moves n steps. */
  advance(n = 1) { for (let i = 0; i < n; i++) for (const t of this.tables) if (t.open && !t.held && this.playing) this.stepTable(t) }
  /** Plays without a clock until the user has to act at table 1 and the situation is the wanted one. Before that the test policy acts for the user. */
  untilTurn(wanted = () => true) {
    const t = this.tables[0]
    for (let i = 0; i < 40000; i++) { const { turn } = t.view(null); if (!turn) this.stepTable(t); else if (wanted(turn, t)) { this.changed(); return turn } else this.book(t, t.actYou(t.adviser.decide(t.t))) }
    throw new Error('The wanted situation did not come up')
  }
  /** The same until a hand is over in which the user decided something. */
  untilOver(wanted = () => true) {
    const t = this.tables[0]
    for (let i = 0; i < 40000; i++) { if (t.status === 'result' && t.view(null).review && wanted(t)) { this.changed(); return t } if (t.status === 'your-turn') this.book(t, t.actYou(t.adviser.decide(t.t))); else this.stepTable(t) }
    throw new Error('The wanted end did not come up')
  }

  // ---- the user's seat (SPEC.md 4.6)

  /** The table where the user may act now, or a sentence. */
  mine({ table, hand, revision }) {
    const t = this.tables[table - 1]
    if (!t) throw new UserError('no-table', 'This table is not open.')
    if (!this.playing) throw new UserError('not-playing', this.state_ === 'paused' ? 'The game is paused. Press Resume first.' : 'The game has ended. Press Start to play again.')
    if (t.held) throw new UserError('held', 'This table is on hold. Press "Try again" first.')
    if (t.status !== 'your-turn') throw new UserError('not-your-turn', 'It is not your turn.')
    if (t.handNo !== hand || t.t.revision !== revision) throw new UserError('stale', TEXT.moved)
    return t
  }
  act(wish) {
    const t = this.mine(wish), l = t.t.legal(), { type, amount = 0 } = wish, why = type === 'raise' ? !l.canRaise ? 'raising is closed' : !Number.isInteger(amount) || amount <= t.t.currentBet || amount > l.maxRaiseTo ? 'the raise is outside the limits' : amount < l.minRaiseTo && amount !== l.maxRaiseTo ? 'the raise is below the minimum' : null : amount !== 0 ? 'only a raise has an amount' : type === 'check' ? l.canCheck ? null : 'there is a bet to answer' : l.canCheck ? 'there is nothing to ' + (type === 'call' ? 'call' : 'fold to') : null
    if (why) throw new UserError('illegal', 'This is not possible now: ' + why + '. Choose something else.')
    this.book(t, t.actYou({ type, amount })); if (this.live) this.runTable(t)
  }
  async advise(wish) {
    const t = this.mine(wish), hint = t.hint = { state: 'asking', text: 'The solver is thinking' }
    this.changed(); await new Promise((r) => setTimeout(r, this.adviceMs))
    if (t.hint !== hint) return
    if (this.adviceFails) t.hint = { state: 'failed', text: TEXT.noAdvice }
    else { const d = t.weigh(t.side, t.adviser.decide(t.t)), best = [...d.choices].sort((a, b) => b.share - a.share)[0]; t.hint = { state: 'ready', text: '', type: best.type, amount: best.amount, evUnit: d.evUnit, learned: d.learned, mode: d.mode, samples: d.samples, ...calculated(d), choices: d.choices.map(({ chosen, ...c }) => c) } }
    this.changed()
  }

  // ---- saved settings, saved games, earlier hands (SPEC.md 4.8, 4.9)

  saveProfile(name, config) {
    if (typeof name !== 'string' || !name || name.length > 40 || name !== name.trim()) throw new UserError('bad-name', 'Give the settings a name with 1 to 40 characters.')
    const clean = validateConfig(config), at = this.profiles.findIndex((p) => p.name.toLowerCase() === name.toLowerCase())
    if (at < 0 && this.profiles.length >= 30) throw new UserError('too-many', 'There is room for 30 saved settings. Delete one that you do not need any more.')
    if (at < 0) this.profiles.push({ name, config: clean }); else this.profiles[at] = { name, config: clean }
    this.changed()
  }
  deleteProfile(name) { if (!this.profiles.some((p) => p.name === name)) throw new UserError('no-profile', 'These settings do not exist any more.'); this.profiles = this.profiles.filter((p) => p.name !== name); this.changed() }
  game(id) { const g = this.saved.find((x) => x.id === id); if (!g) throw new UserError('no-save', 'This saved game does not exist any more.'); return g }
  goOn(id) { const g = this.game(id); if (g.text === TEXT.damaged) throw new UserError('bad-save', TEXT.damaged); this.start(g.config, g) }
  deleteGame(id) { const g = this.game(id); this.saved = this.saved.filter((x) => x !== g); this.changed() }

  sessions() { return [...(this.config ? [{ id: this.id, startedAt: this.startedAt, source: 'simulator', config: this.config, hands: this.hands, decisions: this.decisions, current: true }] : []), ...this.past] }
  find(id) { const all = this.sessions(), s = id === 'current' ? all.find((x) => x.current) : all.find((x) => x.id === id); if (!s && id !== 'current') throw new UserError('no-session', 'The hands of this session are not there any more. Choose another one.'); return s || { hands: [], decisions: [] } }
  pastHands(q) {
    const table = Number(q.get('table')), list = this.find(q.get('session') || 'current').hands.filter((h) => !table || h.table === table).reverse(), offset = Number(q.get('offset')) || 0, limit = Number(q.get('limit')) || 50
    return { total: list.length, hands: list.slice(offset, offset + limit).map((h) => { const me = h.you === 0 && h.players.find((p) => p.seat === 0); return { table: h.table, hand: h.hand, endedAt: h.endedAt, players: h.players.length, pot: sum(h.winners.map((w) => w.amount)) + h.rake, bb: h.bb, board: h.board, text: h.text, allIn: h.actions.some((a) => a.allIn), you: me ? me.stack - me.before : null, places: h.places } }) }
  }
  replay(q) {
    const s = this.find(q.get('session') || 'current'), table = Number(q.get('table')), number = Number(q.get('hand')), same = s.hands.filter((h) => h.table === table), at = same.findIndex((h) => h.hand === number), h = same[at]
    if (!h) throw new UserError('no-hand', 'This hand is not there any more. Choose another one.')
    if (!('before' in h.players[0])) throw new UserError('no-replay', TEXT.noReplay)
    return { title: 'Table ' + table + ', hand ' + number, frames: framesOf(h, s.decisions.filter((d) => d.table === table && d.hand === number), s.config?.seats ?? 0), previous: same[at - 1]?.hand ?? null, next: same[at + 1]?.hand ?? null }
  }

  /** Plays without a clock until every table is open. */
  passChecks() { for (let i = 0; i < 4000 && this.state_ === 'checking'; i++) this.advance() }

  run() { this.live = true; for (const t of this.tables) if (t.open) this.runTable(t) }
  runTable(t) {
    clearTimeout(this.timers.get(t.id))
    const go = () => {
      if (!this.playing || t.held || !this.live) return
      this.stepTable(t); if (t.status === 'your-turn') return      // nothing happens until the user acts
      const pause = PAUSES[this.config.speed], base = this.state_ === 'checking' ? Math.min(pause, 150) : pause
      this.timers.set(t.id, setTimeout(go, t.status === 'thinking' ? 70 + 60 * this.noise.next() : t.status === 'result' ? base * (this.config.you ? 4 : 2) + 5 : t.status === 'dealing' ? base / 2 + 5 : base + 5))
    }
    this.timers.set(t.id, setTimeout(go, 20 * t.id))
  }
  /** Nothing moves any more, and help that was asked for is not coming. */
  halt() { for (const x of this.timers.values()) clearTimeout(x); this.timers.clear(); for (const t of this.tables || []) t.hint = null }

  // ---- the measurements

  sample() {
    const s = this.series, r = () => this.noise.next(), l = this.timing.view(), put = (k, x) => { s[k].push(x); if (s[k].length > 150) s[k].shift() }
    const near = (k, goal, wobble) => { const was = s[k].length ? s[k][s[k].length - 1] ?? goal : goal; return Math.max(0.5, Math.min(100, was * 0.7 + goal * 0.3 + (r() - 0.5) * wobble)) }
    put('cpu', Math.round(near('cpu', this.load, 9) * 10) / 10); put('memory', Math.round(near('memory', 31, 0.8) * 10) / 10); put('gpu', this.gpu.available ? Math.round(near('gpu', 3, 3) * 10) / 10 : null)
    put('p50', this.playing && l.count ? Math.round(l.p50 + (r() - 0.5) * 24) : null); put('p95', this.playing && l.count ? Math.round(l.p95 + (r() - 0.4) * 90) : null)
  }
  /** Fills the charts as if the app had been running for some minutes. */
  warmUp(n = 150) { for (let i = 0; i < n; i++) this.sample() }

  // ---- special situations, by name

  scene(name, { tables = 10, ...config } = {}) {
    const play = () => { this.start({ ...DEFAULTS, tables, ...config }); this.passChecks(); this.advance(9); this.warmUp() }, stopped = () => { play(); this.advance(40); this.playedMs = 754000; this.stop() }
    const test = () => { this.check = { state: 'running', length: 'quick', progress: 0.42, text: 'Step 5 of 7: playing 6 tables at full speed, 7 seconds left.', result: null }; this.testTiming = { count: 5120, last: 1010, p50: 1002, p95: 1340, max: 3120, over: 12, late: 14 } }
    const mine = (wanted) => { this.start({ ...DEFAULTS, ...config, you: true }); this.advance(3); this.untilTurn(wanted); this.warmUp(30) }
    const scenes = {
      idle: () => { this.load = 4; this.warmUp(40) },
      checking: () => { this.start({ ...DEFAULTS, tables, ...config }); for (let i = 0; i < 900 && this.stepAt < 1; i++) this.advance(); this.advance(2); this.warmUp(12) },
      playing: play,
      paused: () => { play(); this.pause() },
      'paused-dashboard': () => { play(); this.pause('dashboard-closed', TEXT.dashboard) },
      'paused-check': () => { this.start({ ...DEFAULTS, tables, ...config }); for (let i = 0; i < 900 && this.stepAt < 1; i++) this.advance(); this.tables[1].held = { code: 'too-slow', text: TEXT.tooSlow, canRetry: true }; this.pause('check-failed', 'Table 2 did not pass its check, so no more tables were opened. ' + TEXT.tooSlow) },
      'paused-slow': () => { this.start({ ...DEFAULTS, tables, ...config }); this.advance(3); this.pause('check-too-slow', 'The check of table 1 took too long, so no more tables were opened. Close other programs or choose fewer tables, then press Resume.') },
      'paused-solver': () => { play(); this.scene_solver(); this.pause('solver-blocked', TEXT.blocked) },
      'paused-ready-again': () => { play(); const { solver, diagnostics } = this; this.scene_solver(); this.pause('solver-blocked', TEXT.blocked); Object.assign(this, { solver, diagnostics }) },
      'paused-all-held': () => { play(); for (const t of this.tables) t.held = { code: 'too-slow', text: TEXT.tooSlow, canRetry: true }; this.pause('all-held', 'Every table is on hold, so play was paused. Press Resume to try all tables again.') },
      held: () => { play(); this.tables[Math.min(2, tables - 1)].held = { code: 'too-slow', text: TEXT.tooSlow, canRetry: true }; this.totals.late += 3; this.tables[Math.min(2, tables - 1)].stats.late += 3 },
      'held-two': () => { play(); this.tables[0].held = { code: 'user', text: TEXT.hold, canRetry: true }; this.tables[Math.min(4, tables - 1)].held = { code: 'sync', text: TEXT.sync, canRetry: true } },
      stopped,
      'your-turn': () => mine((turn) => !turn.canCheck && turn.sizes.length > 3),
      'your-check': () => mine((turn) => turn.canCheck && turn.sizes.length > 2),
      'your-first-turn': () => mine(),
      'your-call-all-in': () => mine((turn, t) => !turn.canRaise && turn.callAmount === t.t.players[0].stack),
      'your-short-stack': () => mine((turn) => turn.canRaise && turn.sizes.length === 1),
      'your-wait': () => { mine((turn) => !turn.canCheck); const t = this.tables[0]; for (let i = 0; i < 400 && !(t.status === 'thinking' && t.t.players[0].cards.length && !t.t.players[0].folded && t.actions.length > 3); i++) { if (t.status === 'your-turn') this.book(t, t.actYou({ type: t.t.legal().canCheck ? 'check' : 'call' })); else this.stepTable(t) } },
      'your-hand-over': () => { this.start({ ...DEFAULTS, ...config, you: true }); const clear = (x) => x.loss > 3 * (x.noise || 0) && !(x.choices.find((c) => c.yours).share >= 25) && !x.choices.some((c) => c.rare); this.untilOver((t) => t.review.length > 1 && t.review.some(clear) && t.review.some((x) => x.loss === 0)); this.warmUp(30) },      // clear: a loss that counts
      // three earlier sessions, one of them of the version before, and what was saved from them
      history: () => { for (const more of [{ mode: 'tournament', payouts: 'top3', seats: 6 }, { mode: 'cash', straddle: true, rake: 5, rakeCap: 3, stackBB: 100 }, {}]) { this.start({ ...DEFAULTS, tables: 2, ...more }); this.passChecks(); this.advance(400); this.stop() }
        for (const h of this.past[1].hands) { h.places = []; for (const p of h.players) { delete p.before; delete p.ante; delete p.blind } }      // the first session: as 6.12 wrote it
        this.past.forEach((s, i) => { s.startedAt = Date.now() - (i + 1) * 9e7; s.hands.forEach((h, k) => { h.endedAt = s.startedAt + k * 41000 }) }); play() },
      saves: () => { this.warmUp(40); this.saved = [savedGame({ ...DEFAULTS, tables: 1, mode: 'tournament', you: true }, 43, Date.now() - 36e5), savedGame({ ...DEFAULTS, tables: 4, mode: 'cash', stackBB: 100, seats: 6 }, 1204, Date.now() - 9e7), { ...savedGame({ ...DEFAULTS, tables: 10, mode: 'tournament' }, 87, Date.now() - 20e7), text: TEXT.damaged }, savedGame({ ...DEFAULTS, tables: 2, mode: 'tournament', seats: 3 }, 9, Date.now() - 30e7), savedGame({ ...DEFAULTS, tables: 1, mode: 'cash' }, 1, Date.now() - 40e7)].map((g, i) => ({ id: 'game-0' + i, ...g }))
        this.profiles = [{ name: 'My evening game', config: validateConfig({ ...DEFAULTS, tables: 1, mode: 'cash', stackBB: 100, you: true, straddle: true, rake: 5, rakeCap: 3 }) }, { name: 'Quick tournament', config: validateConfig({ ...DEFAULTS, tables: 2, mode: 'tournament', blinds: 'turbo', levelHands: 5, payouts: 'top2', stackBB: 30, speed: 'fast' }) }] },
      // the study library with two pages of hands: every seventh has a star, some have a title, a note and tags, the newest hand of the user was reviewed
      library: () => { this.warmUp(20); const { library } = this; library.fill(config.hands ?? 64); library.hands.forEach((h, i) => { h.star = i % 7 === 2; if (i % 5 === 1) h.tags = i % 10 === 1 ? ['river', 'big pot'] : ['river']; if (i % 9 === 4) { h.title = 'Hand to look at ' + (i + 1); h.note = 'Was the call on the turn too loose?' } })
        const mine = library.hands.find((h) => h.origin === 'you' && h.actions.filter((a) => a.seat === 0).length > 2 && h.board.length === 5) || library.hands[0]; if (mine) library.review(mine) },
      'library-playing': () => { play(); this.library.fill(config.hands ?? 8) },
      emergency: () => { play(); this.emergency() },
      'emergency-idle': () => { this.warmUp(20); this.emergency('the keys Ctrl+Alt+F12') },
      'solver-blocked': () => { this.warmUp(20); this.scene_solver() },
      'files-damaged': () => { this.warmUp(20); this.fileState = { state: 'done', ok: false, count: 41, at: Date.now(), restored: [], antivirus: true, text: 'Windows Security probably removed the poker solver (mwcli.exe). This is most likely a false alarm. Open Windows Security, choose Virus & threat protection, then Protection history, and allow the file. Then use Check & repair.', problems: [{ path: 'app/solver/mwcli.exe', problem: 'removed-again', text: 'The poker solver (mwcli.exe) was restored, but it disappeared or was blocked again. Windows Security probably removed it.' }] }
        this.solver = { ...this.solver, status: 'missing', text: TEXT.missing }
        this.diagnose('files', 'fail', this.fileState.text, ALLOW, 'open-windows-security'); this.diagnose('solver', 'fail', TEXT.missing, REPAIR, 'repair-files'); this.diagnose('solver-answer', 'fail', TEXT.missing, 'Repair the program files, then run the checks again. If that does not help, restart the PC.', 'repair-files') },
      'files-changed': () => { this.warmUp(20); this.fileState = { state: 'done', ok: false, count: 41, at: Date.now(), restored: [], antivirus: false, text: '2 of 41 program files are missing or changed. Use Check & repair to restore them.', problems: [{ path: 'app/engine/engine.js', problem: 'changed', text: 'The file engine.js is not the original file any more.' }, { path: 'app/solver/EightMax.exe', problem: 'missing', text: 'The study program (EightMax.exe) is missing.' }] }; this.diagnose('files', 'fail', this.fileState.text, REPAIR, 'repair-files') },
      'files-repairing': () => { this.warmUp(20); this.fileState = { state: 'repairing', ok: false, count: 41, at: Date.now(), restored: [], problems: [], antivirus: false, text: 'Restoring program files: 1 of 2.' }; this.diagnose('files', 'running', this.fileState.text) },
      'files-restored': () => { this.warmUp(20); this.fileState = { ...FILES_OK, at: Date.now(), restored: ['app/solver/mwcli.exe'], text: '1 file was restored. All 41 program files are complete now.' } },
      'no-launcher': () => { this.warmUp(20); this.fileState = null; this.diagnose('files', 'warn', 'Not checked, because the program was not started with "EightMax Workbench.exe".', 'Start "EightMax Workbench.exe" to have the program files checked.') },
      restarted: () => { this.warmUp(20); this.diagnostics.splice(9, 0, { id: 'restart', label: 'Restart of the inner program', status: 'warn', text: 'A part of the program stopped unexpectedly and was started again (1 time). All tables were stopped.', fix: 'You can press Start again. If it happens often, restart the PC and use "Test this PC".', action: null }) },
      'disk-full': () => { play(); this.diagnose('disk', 'fail', 'The disk is almost full: only 60 MB are free. History and reports may be lost.', 'Empty the recycle bin or delete files you do not need, then run the checks again.') },
      'no-gpu': () => { play(); this.gpu = { available: false, text: 'The load of the graphics card cannot be shown on this PC. That needs an NVIDIA card and its driver. ' + USE }; this.series.gpu = this.series.gpu.map(() => null); this.diagnose('graphics', 'ok', this.gpu.text) },
      'key-taken': () => { this.warmUp(20); this.hotkey = false },
      'check-running': () => { this.warmUp(30); test() },
      'check-after-play': () => { stopped(); test() },
      'check-paused': () => { play(); this.pause(); test() },
      'check-done': () => { this.warmUp(60); this.check = { state: 'done', length: 'quick', progress: 1, ...checkResult() } },
      'check-problem': () => { this.warmUp(60); this.check = { state: 'done', length: 'long', progress: 1, ...checkResult(true) } },
      'check-hours': () => { this.warmUp(30); test(); this.check = { ...this.check, length: 'hours', progress: 0.31, text: 'Step 8 of 8: playing 10 tables at full speed (Cash game, 6 players, 100 BB, with a rake), 2 hours 46 minutes left.' } },
      'check-hours-done': () => { this.warmUp(60); this.check = { state: 'done', length: 'hours', progress: 1, unfinished: null, ...checkResult(false, true) } },
      'check-unfinished': () => { this.warmUp(30); this.check = { ...this.check, unfinished: UNFINISHED } },
      'check-unfinished-old': () => { this.warmUp(30); this.check = { ...this.check, unfinished: { ...UNFINISHED, canGoOn: false, text: 'The test of 4 hours is not finished. Measured so far: 74 minutes. The program was closed. It was begun with another version of the program, so it cannot go on.' } } },
      'check-unfinished-shut': () => { this.warmUp(30); this.check = { ...this.check, unfinished: { minutes: null, of: null, canGoOn: false, canEnd: false, text: 'A four-hour test was interrupted, but its file cannot be opened at the moment. Perhaps a virus scanner or a backup program is using it. The file was not changed, and the program tries again every few seconds. As soon as it can be opened, you can go on with the test here or end it. If this stays so, restart the PC.' } } },
      'check-hours-unsaved': () => { this.warmUp(60); const { text, result } = checkResult(false, true); this.check = { state: 'done', length: 'hours', progress: 1, text: text + ' The report could not be saved on the disk, but you can download it now. What was measured is kept, so you can try again.', result, unfinished: { minutes: 240, of: 240, canGoOn: false, text: 'The test of 4 hours is finished, but its report is not on the disk yet. Check that the disk is not full and that no protection program blocks EightMax Workbench, then press "End it and save the report". Do this before you close the program, because the newest numbers are not on the disk either.' } } },
      'check-cancelled': () => { this.warmUp(30); this.check = { state: 'cancelled', length: 'long', progress: 0, text: 'You cancelled the test. No report was saved.', result: null } },
      // graphics card and processor side by side. result: what the result has else than usual; before: there is an earlier result; why: the reason why it could not start.
      'graphics-running': () => { this.warmUp(20); this.graphics = { status: 'running', text: comparing(105), result: config.before ? compared().result : null } },
      'graphics-done': () => { this.warmUp(20); this.graphics = compared(config.result) },
      'graphics-stopped': () => { this.warmUp(20); this.graphics = { status: 'stopped', text: COMPARISON.stopped, result: config.before ? compared().result : null } },
      'graphics-failed': () => { this.warmUp(20); this.graphics = { status: 'failed', text: COMPARISON[config.why || 'missing'], result: config.before ? compared().result : null } },
      'study-starting': () => { this.warmUp(20); this.study = { status: 'starting', url: null, text: 'Solver study is starting…' } },
      'study-running': () => { this.warmUp(20); this.study = { status: 'running', url: this.studyUrl, text: 'Solver study is running. Large calculations use up to half of the processor and can slow down tables that are playing.' } },
      'study-failed': () => { this.warmUp(20); this.study = { status: 'failed', url: null, text: 'Solver study did not start in time. Close other programs, then start it again.' } },
      'platform-error': () => { this.warmUp(20); this.platform = { ...this.platform, status: 'error', text: 'Open Poker did not accept the key. Copy it again from your Open Poker account and try once more.' } },
      'platform-waiting': () => { this.warmUp(20); this.platform = { ...this.platform, status: 'waiting', text: 'We have a seat. Waiting for the next hand.' } },
      'platform-paused': () => { play(); this.pause(); this.platform = { ...this.platform, status: 'waiting', text: 'We have a seat. Waiting for the next hand.' } },
      'platform-playing': () => { this.warmUp(20); this.platformTable = new SimTable(1, { ...DEFAULTS, seats: 6, stackBB: 100 }, this.seed + 99); this.platformTable.handNo = 212; while (this.platformTable.handNo < 214 || !this.ours || this.platformTable.status !== 'acting' || this.ours !== this.platformTable.decision) this.stepPlatform()
        this.platform = { ...this.platform, status: 'playing', text: 'Playing hand 214', hands: 213, decisions: 611, confirmed: 611, table: null } },
    }
    if (!scenes[name]) throw new Error('No such scene: ' + name + ' (' + Object.keys(scenes).join(', ') + ')')
    this.reset(); scenes[name](); this.changed()
    return this
  }
  scene_solver() { this.solver = { ...this.solver, status: 'blocked', text: TEXT.blocked }; for (const id of ['solver', 'solver-answer']) this.diagnose(id, 'fail', TEXT.blocked, ALLOW, 'open-windows-security') }
  diagnose(id, status, text, fix = null, action = null) { this.diagnostics = this.diagnostics.map((d) => d.id === id ? { ...d, status, text, fix, action } : d) }

  /** One step at the table of the platform. We sit in seat 3. */
  stepPlatform() {
    const t = this.platformTable, before = t.decision; t.step(); if (t.decision !== before && t.decision.seat === 2) { this.ours = t.decision; this.remember(t, { source: 'openpoker', session: 'fixture-platform', table: null }) }
    this.platform = { ...this.platform, text: 'Playing hand ' + t.handNo }; this.changed()
  }
  /** Only our own cards are known, and only our own decisions, with their time. The last seat is empty. */
  platformView() {
    const t = this.platformTable, v = t.view(null), next = t.position(t.t.actor), foreign = v.status === 'acting' && t.decision !== this.ours
    return { ...v, held: null, habits: null, ...(foreign ? { status: 'thinking', text: next + ' is thinking' } : {}), decision: this.ours || null, seats: [...v.seats.map((s) => s.seat === 2 ? s : { ...s, cards: [] }), { seat: v.seats.length, position: null, stack: 0, bet: 0, total: 0, folded: false, allIn: false, out: true, cards: [], last: null }],
      actions: v.actions.map((a) => a.seat === 2 ? a : { ...a, ms: null }), stats: { hands: 213, decisions: 611, late: 0, refused: 0, retries: 0, p50: this.ours ? this.ours.ms : null, p95: this.ours ? this.ours.ms : null } }
  }

  // ---- the state (SPEC.md section 6)

  text() {
    const held = this.tables.filter((t) => t.held).length
    return { idle: 'Ready to start', checking: this.stepAt === 0 ? 'Checking table 1' : 'Opening ' + plural(this.tables.length, 'table'), running: this.config && this.config.you ? held ? 'Your table is on hold' : 'You are playing' : plural(this.tables.length - held, 'table') + ' playing' + (held ? ', ' + held + ' on hold' : ''), paused: 'Paused', stopped: 'Stopped', emergency: 'Emergency stop' }[this.state_]
  }
  step() {
    if (!this.config || !(this.state_ === 'checking' || (this.state_ === 'paused' && this.before === 'checking'))) return null
    const steps = this.steps(), open = steps[this.stepAt], next = steps[this.stepAt + 1] ?? null
    return { open, next, target: this.config.tables, text: 'Checking ' + plural(open, 'table') + (next === null ? '' : ' before opening more') }
  }
  state() {
    const s = this.state_, open = this.playing || s === 'paused', ready = this.solver.status === 'ready', quiet = s === 'paused' ? 'paused' : this.playing ? null : 'stopped', last = (k) => this.series[k][this.series[k].length - 1] ?? null, thinking = this.tables.filter((t) => t.status === 'thinking' && this.playing).length, { waits } = this
    const out = { ok: true, v: 1, rev: this.rev, time: Date.now(), app: { name: 'EightMax Workbench', version: '0.37.0', milestone: '6.14', build: '0123456789abcdef', launcher: true, hotkey: this.hotkey },
      session: { id: this.config ? this.id : null, state: s, text: this.text(), reason: s === 'paused' && ready && /^solver-/.test(this.reason.code) ? READY_AGAIN : this.reason, waits: waits && waits[1], can: { start: ready && !open && s !== 'emergency' && !waits, pause: this.playing, resume: s === 'paused' && ready && !waits, stop: open, emergency: s !== 'emergency', reset: s === 'emergency' },
        config: this.config, step: this.step(), startedAt: this.startedAt, playedMs: this.playedMs || (this.startedAt ? Date.now() - this.startedAt : 0), totals: { ...this.totals }, p50: this.config ? this.timing.view().p50 : null, audited: this.config ? { hands: this.totals.hands, actions: this.totals.decisions, showdowns: 0, sidePotHands: 0, splitPots: 0, allInHands: 0 } : null },
      solver: { ...this.solver, busy: Math.min(thinking, this.solver.slots), queued: Math.max(0, thinking - this.solver.slots) },
      performance: { cpu: { percent: last('cpu'), name: 'AMD Ryzen 9 9950X3D 16-Core Processor', threads: 32 }, memory: { percent: last('memory'), usedMB: 20214, totalMB: 65192, appMB: 164 }, gpu: this.gpu.available ? { ...this.gpu, percent: last('gpu') } : this.gpu, latency: { lighter: 0, ...(this.check.state === 'running' && this.testTiming || { ...this.timing.view(), over: this.timing.over, late: this.totals.late }), limit: LIMIT }, series: this.series },
      tables: this.tables.map((t) => t.view(quiet)), platform: { ...this.platform, table: this.platform.status === 'playing' && this.platformTable ? this.platformView() : this.platform.table },
      check: this.check, diagnostics: (this.hotkey === false ? this.diagnostics.toSpliced(9, 0, KEY_TAKEN) : this.diagnostics).map((x) => (x.id === 'graphics' && x.status === 'ok' ? { ...x, ...besideCard(x.text, this.graphics.result) } : x)), files: this.fileState, study: this.study, graphics: { ...this.graphics, waits: this.busy && this.busy[1] }, settings: { last: this.last, showCards: this.showCards !== false, profiles: this.profiles, notice: this.notice }, saves: this.saved.length, library: this.library.view() }
    return this.patch ? this.patch(out) || out : out
  }

  changed() { this.rev++; if (!this.streams.size || this.pushTimer) return; this.pushTimer = setTimeout(() => { this.pushTimer = null; this.push() }, 200) }
  push() { const line = JSON.stringify(this.state()) + '\n'; for (const res of this.streams) res.write(line) }

  // ---- HTTP

  async listen(port = 0) {
    this.studyServer = http.createServer((_, res) => { res.setHeader('Content-Type', 'text/html'); res.end('<!DOCTYPE html><title>Study</title><body style="background:#0a0e16;color:#e8ecf4;font-family:sans-serif"><h1>Study app (stand-in)</h1><input aria-label="field">') })
    await new Promise((r) => this.studyServer.listen(0, '127.0.0.1', r)); this.studyUrl = 'http://127.0.0.1:' + this.studyServer.address().port + '/'
    this.server = http.createServer((req, res) => this.answer(req, res).catch((e) => { if (!res.headersSent) { res.statusCode = 500; res.end(JSON.stringify({ ok: false, code: 'fixture', message: String(e.stack) })) } }))
    await new Promise((r) => this.server.listen(port, '127.0.0.1', r)); this.port = this.server.address().port
    this.beat = setInterval(() => { if (this.live) this.sample(); this.push() }, 2000)
    return this.url
  }
  get url() { return 'http://127.0.0.1:' + this.port + '/#' + this.token }
  /** The service is gone: open streams end, new requests are refused. */
  async vanish() { for (const s of this.streams) s.destroy(); this.streams.clear(); this.server.closeAllConnections(); await new Promise((r) => this.server.close(r)) }
  /** The service is back on the same port with the same key. */
  async comeBack() { await new Promise((r) => this.server.listen(this.port, '127.0.0.1', r)) }
  async close() { this.halt(); clearTimeout(this.graphicsTimer); clearInterval(this.beat); clearTimeout(this.pushTimer); for (const s of [this.server, this.studyServer]) if (s) { s.closeAllConnections(); s.close() } }

  /** Requests that fit this.mute get no answer until speak(), like a question that the solver thinks about for long. muted: those that wait now; givenUp: the ones that the page has ended itself. */
  speak() { this.mute = null; for (const m of this.muted) m.go() }

  async answer(req, res) {
    const url = new URL(req.url, 'http://127.0.0.1'), json = (status, body) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(body)) }
    for (const [k, v] of Object.entries(HEADERS)) res.setHeader(k, v)
    if (!url.pathname.startsWith('/api/')) {
      const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1)
      if (!this.files.includes(name) || !fs.existsSync(path.join(UI, name))) return json(404, { ok: false, code: 'not-found', message: 'There is no such page.' })
      res.setHeader('Content-Type', TYPES[path.extname(name)]); return res.end(fs.readFileSync(path.join(UI, name)))
    }
    if (req.headers.authorization !== 'Bearer ' + this.token) return json(401, { ok: false, code: 'token', message: 'This window belongs to an earlier start of the app.' })
    if (req.headers.origin && req.headers.origin !== 'http://127.0.0.1:' + this.port) return json(403, { ok: false, code: 'origin', message: 'Not allowed.' })
    let body = ''; for await (const part of req) body += part
    let data = {}; try { data = body ? JSON.parse(body) : {} } catch { return json(400, { ok: false, code: 'bad-json', message: 'The request was not readable.' }) }
    const name = req.method + ' ' + url.pathname
    if (url.pathname !== '/api/stream') this.requests.push({ name, query: Object.fromEntries(url.searchParams), body: data })
    if (this.mute?.test(name)) { const m = { name, body: data }; this.muted.add(m); const gone = await new Promise((go) => { m.go = go; res.on('close', () => go(true)) }); this.muted.delete(m); if (gone) { this.givenUp.push(name); return } }
    if (this.delay) await new Promise((r) => setTimeout(r, this.delay))
    if (this.refuse[name]) return json(409, { ok: false, code: 'no', message: this.refuse[name] })
    if (this.failNext && req.method === 'POST') { const f = this.failNext; this.failNext = null; return json(409, { ok: false, code: f.code || 'no', message: f.message }) }
    if (name === 'GET /api/stream') {
      if (this.streams.size >= MAX_STREAMS) return json(429, { ok: false, code: 'too-many', message: 'Too many dashboard windows are open. Close the ones you do not need, then reload this page.' })
      res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8'); res.write(JSON.stringify(this.state()) + '\n'); this.streams.add(res); res.on('close', () => this.streams.delete(res)); return
    }
    const send = (type, file, text) => { res.setHeader('Content-Type', type); res.setHeader('Content-Disposition', 'attachment; filename="' + file + '"'); res.end(text) }
    const t = url.searchParams.get('table'), limit = Number(url.searchParams.get('limit')) || 100, platform = url.searchParams.get('source') === 'platform', kept = this.decisions.filter((x) => (x.source === 'openpoker') === platform), mine = (x) => !t || x.table === Number(t), named = (file) => platform ? file.replace('EightMax', 'EightMax-platform') : file
    try {
      if (name === 'GET /api/library/export') { const f = this.library.file(url.searchParams); return send(f.type, f.name, f.body) }
      if (url.pathname.startsWith('/api/library')) { const said = this.library.answer(name, url.searchParams, data); if (said) return json(200, { ok: true, ...said }) }
      switch (name) {
        case 'GET /api/state': return json(200, { ok: true, ...this.state() })
        case 'GET /api/table/habits': { const id = Number(t); if (!Number.isInteger(id) || id < 1) return json(400, { ok: false, code: 'bad-request', message: 'The program did not understand this request. Reload the page and try again.' }); if (!this.tables[id - 1]) throw new UserError('no-table', 'This table is not open.'); return json(200, { ok: true, table: id, ...this.tables[id - 1].known() }) }
        case 'GET /api/saves': return json(200, { ok: true, saves: this.saved.map(({ id, savedAt, mode, tables, seats, hands, text }) => ({ id, savedAt, mode, tables, seats, hands, text })) })
        case 'GET /api/sessions': return json(200, { ok: true, sessions: this.sessions().map((s) => ({ id: s.id, startedAt: s.startedAt, source: s.source, mode: s.config.mode, tables: s.config.tables, seats: s.config.seats, current: !!s.current })) })
        case 'GET /api/hands': return json(200, { ok: true, ...this.pastHands(url.searchParams) })
        case 'GET /api/replay': return json(200, { ok: true, ...this.replay(url.searchParams) })
        case 'GET /api/history': return json(200, { ok: true, decisions: kept.filter(mine).slice(-limit).reverse(), hands: platform ? [] : this.hands.filter(mine).slice(-limit).reverse(), stats: this.stats() })
        case 'GET /api/export/decisions.csv': return send('text/csv; charset=utf-8', named('EightMax-decisions.csv'), '\ufeffTime (UTC),Table\r\n' + kept.map((d) => new Date(d.time).toISOString() + ',' + d.table).join('\r\n') + '\r\n')
        case 'GET /api/export/session.json': return send('application/json', named('EightMax-session.json'), JSON.stringify({ format: 'eightmax-workbench-session', decisions: kept }))
        case 'GET /api/check/report': return send('application/json', 'EightMax-PC-test.json', JSON.stringify(this.check.result))
        case 'POST /api/session/start': this.start(data.config); break
        case 'POST /api/session/pause': this.pause(); break
        case 'POST /api/session/resume': this.resume(); break
        case 'POST /api/session/stop': this.stop(); break
        case 'POST /api/session/emergency': this.emergency(); break
        case 'POST /api/session/reset': this.clear(); break
        case 'POST /api/session/speed': this.setSpeed(data.speed); break
        case 'POST /api/table/act': this.act(data); break
        case 'POST /api/table/hint': await this.advise(data); break
        case 'POST /api/save/continue': this.goOn(data.id); break
        case 'POST /api/save/delete': this.deleteGame(data.id); break
        case 'POST /api/profile/save': this.saveProfile(data.name, data.config); break
        case 'POST /api/profile/delete': this.deleteProfile(data.name); break
        case 'POST /api/table/hold': this.hold(data.table); break
        case 'POST /api/table/release': this.release(data.table); break
        case 'POST /api/settings': this.showCards = data.showCards; this.changed(); break
        case 'POST /api/check/run': this.runCheck(data.length, data.goOn === true); break
        case 'POST /api/check/cancel': clearInterval(this.checkTimer); this.check = this.check.length === 'hours' ? { ...this.check, state: 'cancelled', progress: 0, text: 'You cancelled the test. What was measured until then is kept.', unfinished: UNFINISHED } : { ...this.check, state: 'cancelled', progress: 0, text: 'You cancelled the test. No report was saved.' }; this.changed(); break
        case 'POST /api/check/end': if (!this.check.unfinished) throw new UserError('no-test', 'There is no test that could be ended.'); this.check = { state: 'done', length: 'hours', progress: 1, unfinished: null, ...checkResult(false, true) }; this.changed(); break
        case 'POST /api/diagnostics/run': this.diagnostics = this.diagnostics.map((d) => ({ ...d, status: 'running', text: 'Checking' })); this.changed(); setTimeout(() => { this.diagnostics = DIAGNOSTICS.map((d) => ({ ...d })); this.changed() }, 500); break
        case 'POST /api/files/check': case 'POST /api/files/repair': this.fileState = { ...this.fileState, state: name.endsWith('repair') ? 'repairing' : 'checking', text: 'Checking the program files' }; this.changed(); setTimeout(() => { this.fileState = { ...FILES_OK, at: Date.now() }; this.changed() }, 500); break
        case 'POST /api/open': break
        case 'POST /api/graphics/run': this.compare(); break
        case 'POST /api/graphics/stop': this.endComparison(COMPARISON.stopped); break
        case 'POST /api/study/start': if (this.waits && this.waits !== CONNECTED) this.onlyOne(); this.study = { status: 'starting', url: null, text: 'Solver study is starting…' }; this.changed(); setTimeout(() => { this.study = { status: 'running', url: this.studyUrl, text: 'Solver study is running.' }; this.changed() }, 400); break
        case 'POST /api/study/stop': this.study = { status: 'off', url: null, text: 'Solver study is not running.' }; this.changed(); break
        case 'POST /api/platform/test': case 'POST /api/platform/connect': if (!data.key) throw new UserError('no-key', 'Enter the key that Open Poker gave you.'); this.onlyOne(); if (name.endsWith('connect')) { this.platform = { ...this.platform, status: 'signed-in', text: 'Signed in as a bot' }; this.changed() } else return json(200, { ok: true, text: 'The key works. Open Poker knows this bot.' }); break
        case 'POST /api/platform/disconnect': this.platform = { ...this.platform, status: 'off', text: 'Not connected', table: null }; this.changed(); break
        case 'POST /api/exit': json(200, { ok: true }); setTimeout(() => this.vanish(), 50); return
        default: return json(404, { ok: false, code: 'not-found', message: 'The app does not know this request.' })
      }
      json(200, { ok: true })
    } catch (e) { if (!(e instanceof UserError)) throw e; json(409, { ok: false, code: e.code, message: e.message }) }
  }

  runCheck(length, goOn) {
    if (!['quick', 'long', 'hours'].includes(length)) throw new UserError('bad-setting', 'Choose one of the three tests.')
    this.onlyOne()
    const { unfinished = null } = this.check; if (length === 'hours' && !goOn !== !unfinished) throw goOn ? new UserError('no-test', 'There is no test that can go on. Start a new one.') : new UserError('test-unfinished', 'A test of this length is not finished yet. Go on with it, or end it first.')
    if (this.playing) throw new UserError('session-playing', 'Tables are playing in the simulator. Press Pause or Stop there first.')
    this.check = { state: 'running', length, progress: 0, text: 'Step 1 of 7: checking the solver.', result: null, unfinished: length === 'hours' ? null : unfinished }; this.testTiming = { ...new Timing().view(), over: 0, late: 0 }; this.changed()
    this.checkTimer = setInterval(() => { const p = Math.min(1, this.check.progress + 0.25); this.check = p >= 1 ? { state: 'done', length, progress: 1, unfinished: this.check.unfinished, ...checkResult(false, length === 'hours') } : { ...this.check, progress: p, text: 'Step 3 of 7: playing 2 tables at full speed, 5 seconds left.' }; if (p >= 1) clearInterval(this.checkTimer); this.changed() }, 250)
  }

  stats() {
    const seat = new Map(), pos = new Map()
    for (const h of this.hands) for (const p of h.players) for (const [map, key, id] of [[seat, h.table + '/' + p.seat, { table: h.table, seat: p.seat }], [pos, p.position, { position: p.position }]]) {
      if (!map.has(key)) map.set(key, { ...id, hands: 0, vpip: 0, pfr: 0, threeOpp: 0, three: 0, fourOpp: 0, four: 0 })
      const row = map.get(key), mine = h.actions.filter((a) => a.street === 'preflop' && a.seat === p.seat); row.hands++; if (mine.some((a) => a.type === 'call' || a.type === 'raise')) row.vpip++; if (mine.some((a) => a.type === 'raise')) row.pfr++; row.threeOpp++; if (mine.length > 1) row.three++
    }
    const order = PM.LABELS[8]
    return { bySeat: [...seat.values()].sort((a, b) => a.table - b.table || a.seat - b.seat), byPosition: [...pos.values()].sort((a, b) => order.indexOf(a.position) - order.indexOf(b.position)) }
  }
}

/** A saved game as the list shows it. */
function savedGame(c, hands, savedAt) { return { savedAt, mode: c.mode, tables: c.tables, seats: c.seats, hands, text: (c.mode === 'tournament' ? 'Tournament' : 'Cash game') + ', ' + plural(c.tables, 'table') + ', ' + c.seats + ' players' + (c.tables > 1 ? ' each' : '') + ', ' + hands.toLocaleString('en-US') + (hands === 1 ? ' hand' : ' hands') + ' played', config: c } }

/** Graphics card and processor were compared: the words are those of the app, the numbers are invented. o: what the result has else than usual. */
function compared(o = {}) {
  const kind = o.kind || 'measured', card = ['none', 'driver', 'crashed', 'slow', 'unclear'].includes(kind) ? {} : { card: 'NVIDIA GeForce RTX 5080', memoryMB: 16303 }, more = { measured: { processorSeconds: 5.21, cardSeconds: 0.84, times: 6.2, agreed: true }, differs: { agreed: false }, unused: { agreed: true } }[kind]
  const result = told({ at: Date.now() - 1000, seconds: kind === 'slow' ? 1200 : 105, threads: 16, ...NOTHING, ...card, ...more, ...o, kind }); return { status: 'done', text: result.text, result }
}
const comparing = (seconds) => 'The comparison has been running for ' + (seconds < 60 ? plural(seconds, 'second') : plural(Math.floor(seconds / 60), 'minute') + ' ' + plural(seconds % 60, 'second')) + '. How long it takes is different on every PC. After 20 minutes it ends by itself.'
/** The line about the graphics card in the list of checks tells the last result as well. */
const besideCard = (text, last) => ({ text: text + ' ' + (last ? last.text : COMPARISON.off), ...(last?.kind === 'differs' && { status: 'warn', fix: last.meaning }) })

/** The test of four hours that was interrupted, as the app tells it. */
const UNFINISHED = { minutes: 74, of: 240, canGoOn: true, text: 'The test of 4 hours is not finished. Measured so far: 74 minutes. The program or the PC ended without warning. It can go on where it stopped.' }
/** What the test of four hours has measured, with the same fields as the app. */
const HOURS = { tables: 10, minutes: 240, wantedMinutes: 240, hands: 128420, decisions: 1043117, tournaments: 812, median: 117, average: 131.4, p95: 236, p99: 341, max: 3391.2, over: 11, never: 1, late: 12, lighter: 8950, inTimePercent: 99.998, refused: 0, retries: 12, held: 0, recovered: 0, solverGone: 0, stoodStill: 0, unexpectedEnds: 0, wrong: { twice: 0, old: 0, table: 0, rules: 0 },
  tried: [['pause and go on', 24], ['one table on hold and back', 24], ['emergency stop, reset and go on', 24], ['stop and go on with the saved game', 24]].map(([what, well]) => ({ what, well, not: 0 })), processor: { average: 58, highest: 97 }, memoryOfPc: { average: 31, highest: 33 }, graphicsCard: { average: 3, highest: 9 }, memoryOfProgram: { minutes: 166, firstThirdMB: 141.5, lastThirdMB: 152.2, allowedMB: 240.9, highestMB: 171, ok: true },
  interruptions: [{ from: 1798220000000, ms: 6720000, why: 'You cancelled the test.' }], notes: [], games: [{ name: 'Practice hands, 8 players, 25 BB', ms: 1800000, hands: 16120, decisions: 131004, over: 1, late: 1, minutes: 30 }], ok: true, complete: true, trouble: [] }

/** { text, result } of a finished test, with the same fields as the app. problem: a slow PC, long test. hours: the test of four hours. */
function checkResult(problem = false, hours = false) {
  const whole = (n) => n.toLocaleString('en-US'), GOOD = 'Every action was correct and in time.', SLOW = 'Too many decisions took longer than 1.5 seconds.', less = (over, lighter) => over + ' decisions took longer than 1.5 seconds, and for ' + whole(lighter) + ' decisions the solver calculated less, so that its answers came in time', load = { memory: 31, memoryMax: 32, gpu: 3, gpuMax: 6, appMB: 170, appMBMax: 181, rulesCheck: null, events: {} }
  const row = (tables, p50, p95, max, cpu, bad, more) => ({ tables, ok: !bad, status: bad ? 'failed' : 'passed', text: bad || GOOD, code: bad ? 'slow' : null, seconds: 12.1, hands: tables * 7, decisions: Math.round(tables * 12100 / p50), confirmed: Math.round(tables * 12100 / p50), over: bad ? 27 : 0, late: bad ? 31 : 0, lighter: bad ? 60 : 0, refused: 0, retries: bad ? 31 : 0, held: 0, decisionsPerSecond: Math.round(tables * 1000 / p50), p50, p95, max, cpu, cpuMax: Math.min(100, cpu + 9), ...load, endurance: false, ...more })
  const rows = !problem ? [row(1, 71, 104, 131, 9), row(2, 74, 118, 152, 14), row(4, 82, 141, 197, 27), row(6, 91, 166, 244, 38), row(8, 104, 201, 288, 49), row(10, 117, 236, 341, 58)]
    : [row(1, 310, 480, 702, 41), row(2, 420, 690, 1010, 74), { ...row(4, 760, 1180, 1733, 98, null, { over: 2, late: 2, lighter: 41 }), text: 'Every action was correct, but ' + less(2, 41) + '.' }, row(6, 1120, 2098, 3499, 100, SLOW), row(8, 1290, 2499, 4500, 100, 'Table 3 was stopped because the solver was too slow three times in a row.'), { tables: 10, ok: false, status: 'not-played', text: 'Not played, because 8 tables could not be opened.', endurance: false }, { ...row(4, 771, 1204, 1896, 97, null, { seconds: 1800.4, endurance: true, over: 9, late: 9, lighter: 6120 }), text: 'Every action was correct, but ' + less(9, 6120) + '.' }]
  const text = problem ? 'This PC plays up to 4 tables at full speed, but ' + less(2, 41) + '. With 2 tables that did not happen. With 6 tables there was a problem: ' + SLOW + ' 4 tables also went well for 30 minutes, but ' + less(9, 6120) + '.' : 'Passed. This PC plays 10 tables at full speed without problems.'
  if (hours) {
    const words = text + ' 10 tables also went well for 4 hours.', { median, p95, max, hands, decisions, over, late } = HOURS
    return { text: words, result: { ok: true, text: words, recommended: 10, test: 'hours', solverStudyOpen: false, rows: [...rows, { ...row(10, median, p95, max, 58, null, { seconds: 14400, hands, decisions, confirmed: decisions, over, late, retries: late, lighter: HOURS.lighter, endurance: true }), text: 'Every action was correct, and 99.998 % of the decisions were made in time. For ' + whole(HOURS.lighter) + ' decisions the solver calculated less, so that its answers came in time.' }], hours: HOURS, file: 'pc-test-fixture.json' } }
  }
  return { text, result: { ok: !problem, text, recommended: problem ? 2 : 10, test: problem ? 'long' : 'quick', solverStudyOpen: false, rows, file: 'pc-test-fixture.json' } }
}

module.exports = { Fixture, SimTable, said, FILES, HEADERS, DEFAULTS, MIXED, POT_SIZES }

if (require.main === module) {
  const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1] }
  const f = new Fixture()
  f.listen(Number(arg('port', 0))).then((url) => { f.scene(arg('scene', 'playing'), { tables: Number(arg('tables', 10)), mode: arg('mode', 'practice'), you: process.argv.includes('--you') }); f.live = true; if (f.playing) f.run(); console.log(url) })
}
