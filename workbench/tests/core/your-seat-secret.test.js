'use strict'
// While a hand with the user goes on, nothing that leaves the session may tell the cards of the others or what the solver thinks of
// them (SPEC.md 4.6). Two proofs: every view is searched after every change, and games are played twice with other hidden cards and
// other thoughts of the solver. What leaves the session must then be the same, letter by letter, however a secret might be hidden in it.
const test = require('node:test'), assert = require('node:assert/strict'), { EventEmitter } = require('node:events')
const { Session } = require('../../app/service/session.js'), { GameTable } = require('../../app/service/table.js'), { Refusal } = require('../../app/service/errors.js')
const { BUILD, FakeHistory, replay, think, readBrain, choose, hash } = require('./helpers.js')

/** Plays like the real solver, but what the others do follows only from what everybody has seen. mind: other numbers behind the same choices. takes: called with every question. */
class Quiet extends EventEmitter {
  constructor(mind, takes) { super(); this.mind = mind; this.takes = takes }
  status() { return { status: 'ready', text: 'Ready', version: '5.41', build: BUILD, busy: 0, queued: 0, slots: 1, study: 0 } }
  killAll() {}
  decide(q) { return this.#soon(q.signal, () => { this.takes(q.wire); return { reply: this.answer(q), waitMs: this.mind, solveMs: 5 * this.mind } }) }
  /** What a finished hand says about the players. It follows from what everybody has seen. */
  ask({ wire, signal }) { return this.#soon(signal, () => readBrain(wire)) }
  #soon(signal, answer) {
    return new Promise((resolve, reject) => {
      const stop = () => reject(new Refusal('aborted', 'withdrawn'))
      if (signal.aborted) return stop()
      signal.addEventListener('abort', stop, { once: true }); setImmediate(() => resolve(answer()))
    })
  }
  answer({ wire, version }) {
    const q = replay(wire); if (q.seat === 0) return think({ wire, version })      // help and review for the user's own seat
    const h = hash(JSON.stringify([q.seat, q.sb, q.bb, q.ante, q.dealer, q.chips, q.board, q.steps])), { legal: l } = q, least = Math.min(l.minRaiseTo, l.maxRaiseTo), of = (n) => hash(h + ' ' + this.mind + ' ' + q.hero + ' ' + n)
    const r = l.canRaise && h % 100 < 18 ? choose({ wire, version }, 'raise', [least, Math.min(l.maxRaiseTo, least + q.bb), Math.min(l.maxRaiseTo, 3 * least), l.maxRaiseTo][(h >>> 8) % (h % 100 < 3 ? 4 : 3)]) : choose({ wire, version }, l.canCheck ? 'check' : h % 100 < 45 ? 'fold' : 'call')
    const mine = r.choices.at(-1), others = r.choices.slice(0, -1); Object.assign(mine, { value: of(1) % 900, share: 1000 }); others.forEach((c, i) => { if (c.type !== 'fold') c.value = of(i + 2) % 900 })
    if (this.mind > 1 && q.roll < 1000 - 3 * others.length) { mine.share -= 3 * others.length; for (const c of others) c.share = 3 }
    if (version === '5.41') r.choices.forEach((c, i) => Object.assign(c, { se: of(40 + i) % 50, noise: of(80 + i) % 50, learned: of(70 + i) % 900 }))
    const thought = version === '5.41' ? { samples: r.method === 'played' ? 1024 << of(20) % 5 : r.samples, unknown: of(23) % 1000 / 1000, adapted: r.adapted.filter((seat) => of(60 + seat) % 2) } : { samples: others.length ? [4096, 16384][of(20) % 2] : 0, extended: others.length > 0 && of(20) % 2 === 1, close: others.length > 0 && of(20) % 4 === 3 }
    return { ...r, choices: [mine, ...others], ...thought, learned: of(21) % 3 > 0, se: of(22) % 50, ms: this.mind * 7, assumed: r.assumed.map((x, i) => x < 0 ? x : of(30 + i) % 1001) }
  }
}

/**
 * Plays a number of hands, then stops. swap(hand): the seats that hold other cards than usual in that hand. time(hand, own cards): how long
 * the solver thinks. Returns out: everything that left the session, in order; length: how much of it before the stop; before(n): what left
 * it before the result of hand n.
 */
async function play(config, { hands, mind = 1, swap = () => [], time = () => 0, spoil }) {
  let now = 0; const out = [], history = new FakeHistory(), solver = new Quiet(mind, (wire) => { now += time(hand, replay(wire).hero.join()) }), s = new Session({ solver, history, now: () => now, clock: () => 0 }), { deal, view } = GameTable.prototype; let game = null, hand = 0, over = true, id = null, found = null
  const say = (kind, x) => out.push({ hand, over, text: kind + ' ' + JSON.stringify(x).replaceAll(id, 'this session').replace(/"playedMs":\d+/, '"playedMs":"what every clock shows"') })
  GameTable.prototype.deal = function () {
    const r = deal.call(this); game = this; if (!this.playing) return r
    let at = 0; for (const seat of swap(this.handNo)) { const { cards } = this.t.players[seat], { deck } = this.t; for (let k = 0; k < cards.length; k++, at++) [cards[k], deck[at]] = [deck[at], cards[k]] }      // from the end of the deck that is never dealt
    return r
  }
  if (spoil) GameTable.prototype.view = function () { return spoil(view.call(this), this) }
  try {
    s.on('change', () => { const v = s.view(), [t] = v.tables; id ??= v.session.id; if (t) { hand = t.hand; over = t.result !== null; try { look(v, t, game, history) } catch (e) { found ??= e } } say('view', v); say('times', s.latency) })
    const { event } = history; history.event = (e) => { say('event', e); event.call(history, e) }
    s.start({ tables: 1, speed: 'max', seed: 77, you: true, ...config }); const tick = () => new Promise(setImmediate)
    const attempt = async (what, f) => { try { say(what, await f() ?? null) } catch (e) { assert.equal(e.name, 'UserError', e.stack); say(what, [e.code, e.message]) } }
    for (let idle = 0, all = 0; history.hands.length < hands && idle < 3000 && all < 200 * hands + 3000; idle++, all++) {
      await tick(); if (found) throw found; const [t] = s.view().tables, here = { table: 1, hand: t.hand, revision: t.revision }, h = hash([t.hand, t.revision, t.seats[0].cards].join())
      if (t.status !== 'your-turn') { if (idle % 40 === 7) { await attempt('act', () => s.act({ ...here, type: 'fold' })); await attempt('hint', () => s.hint(here)) } continue }      // not our turn: refused
      const { turn } = t, size = turn.sizes[(h >>> 4) % Math.max(1, turn.sizes.length - 1)], dear = turn.callAmount > 4 * t.bb; idle = 0      // not too bold: who is out has no secrets left to look for
      if (h % 3 === 0) await attempt('hint', () => s.hint(here))
      if (h % 7 === 0) { s.pause(); await attempt('act', () => s.act({ ...here, type: 'call' })); s.resume(); await tick(); await tick() } else if (h % 7 === 1) { s.hold(1); s.release(1); s.resume(); await tick(); await tick() }
      if (h % 7 === 2) await attempt('act', () => s.act({ ...here, type: 'raise', amount: 1 }))
      const type = turn.canRaise && !dear && h % 10 < 2 ? 'raise' : turn.canCheck ? 'check' : dear || h % 10 < 4 ? 'fold' : 'call'; await attempt('act', () => s.act({ ...here, type, amount: type === 'raise' ? size.to : 0 }))
    }
    assert.equal(history.hands.length, hands); const length = out.length; s.stop(); say('summary', s.summary()); if (found) throw found; return { out: out.map((x) => x.text), length, before: (n) => out.filter((x) => x.hand < n || (x.hand === n && !x.over)).map((x) => x.text), hands: history.hands }
  } finally { Object.assign(GameTable.prototype, { deal, view }); s.emergency() }
}

/** The first proof: no pair of hidden cards, no decision and no thought of the solver is anywhere in the view. */
const searched = { views: 0, hidden: 0, shown: 0 }
function look(v, t, game, history) {
  const text = JSON.stringify(v), { players } = game.t, watching = !players[0].cards.length; searched.views++
  // help and review are about the user's own seat: there it is told how much was calculated and what the solver has learned about it, and nothing else
  const own = (x) => x && { ...x, learned: undefined, samples: undefined, exact: undefined, noise: undefined, choices: x.choices?.map((c) => ({ ...c, learned: undefined, se: undefined, noise: undefined })) }, rest = JSON.stringify({ ...v, tables: v.tables.map((x) => ({ ...x, turn: x.turn && { ...x.turn, hint: own(x.turn.hint) }, review: x.review && x.review.map(own) })) })
  assert.equal(t.decision, null); assert.ok(!/"(assumed|samples|solverMs|waitMs|value|learned|exact|close|se|noise|utility|deck|rng)":/.test(rest), rest)
  players.forEach(({ cards: [a, b], folded }, i) => {
    if (i === 0 || a === undefined) return
    const pair = text.includes('[' + a + ',' + b + ']') || text.includes('[' + b + ',' + a + ']'), open = watching || (t.result?.showdown === true && !folded)
    assert.equal(pair, open, 'seat ' + i + ': ' + text); assert.deepEqual(t.seats[i].cards, open ? [a, b] : null); if (open) searched.shown++; else searched.hidden++
  })
  if (!t.result && t.hand) for (const [kind, x] of history.order) assert.ok(kind === 'begin' || kind === 'event' || x.hand < t.hand, 'something about this hand is already in the history')
}

const met = { showdowns: 0, others: 0 }, GAMES = [{ mode: 'practice', seats: 8 }, { mode: 'practice', seats: 3, ante: 'big', stackBB: 12, solver: '5.40' }, { mode: 'tournament', seats: 6, blinds: 'turbo', levelHands: 3, payouts: 'top3', stackBB: 40 }, { mode: 'cash', seats: 5, straddle: true, rake: 5, rakeCap: 2, ante: 'none' }], HANDS = 20
/** Where two lists differ first, for a message that can be read. */
function differs(a, b) { const at = a.findIndex((x, i) => x !== b[i]); if (at < 0) return a.length === b.length ? null : 'one of them goes on'; const [x, y] = [a[at], b[at] || ''], c = [...x].findIndex((z, i) => z !== y[i]); return x.slice(Math.max(0, c - 60), c + 60) + '   and   ' + y.slice(Math.max(0, c - 60), c + 60) }

for (const config of GAMES) test('the page cannot know the cards of the others: ' + JSON.stringify(config), async () => {
  const usual = await play(config, { hands: HANDS }), others = Array.from({ length: config.seats - 1 }, (_, i) => i + 1); let compared = 0
  assert.equal(differs(usual.out, (await play(config, { hands: HANDS })).out), null, 'the same game twice')
  for (const h of usual.hands) {
    if (!h.players.some((p) => p.seat === 0)) continue        // the user is out of the tournament and sees all cards
    // everybody else holds other cards in this hand, and the solver has other thoughts all the time
    const other = await play(config, { hands: h.hand, mind: 2, swap: (n) => n === h.hand ? others : [] }), now = other.hands.at(-1); assert.equal(now.hand, h.hand)
    for (const p of h.players) assert.equal(JSON.stringify(now.players.find((x) => x.seat === p.seat).cards) === JSON.stringify(p.cards), p.seat === 0)
    compared++; if (h.showdown) { met.showdowns++; assert.equal(differs(usual.before(h.hand), other.before(h.hand)), null, 'hand ' + h.hand + ' before its showdown') } else { met.others++; assert.equal(differs(usual.out.slice(0, other.length), other.out.slice(0, other.length)), null, 'hand ' + h.hand + ' with its result') }
  }
  assert.ok(compared > 5, 'the user was in ' + compared + ' hands')
  // at a showdown the hands of those who gave up stay secret: other cards for them, the same for who is still in, and nothing changes in the whole game
  const gone = new Map(usual.hands.map((h) => [h.hand, h.players.some((p) => p.seat === 0) ? h.actions.filter((a) => a.type === 'fold' && a.seat).map((a) => a.seat) : []])); assert.ok([...gone.values()].flat().length > 8)
  const other = await play(config, { hands: HANDS, mind: 3, swap: (n) => gone.get(n) || [] }); assert.equal(differs(usual.out, other.out), null)
})

test('how long the solver thought is told only after the hand: a close decision takes longer', async () => {
  const usual = () => 40, told = (h) => h.actions.filter((a) => a.seat).map((a) => a.ms); let other = 0
  for (const config of GAMES.slice(0, 2)) for (let n = 1; n <= 6; n++) {
    const a = await play(config, { hands: n, time: usual }), b = await play(config, { hands: n, time: (hand, own) => hand === n ? 40 + hash(own) % 2 * 90 : 40 }), [x, y] = [a, b].map((g) => g.hands.at(-1))
    assert.equal(differs(a.before(n), b.before(n)), null, 'hand ' + n); assert.ok(told(x).every((ms) => ms === 40), 'after the hand it is told'); if (told(y).includes(130)) other++
  }
  assert.ok(other > 6, 'only ' + other + ' hands had other times')
})

test('the two proofs find a secret, however well it is hidden', async () => {
  const [config] = GAMES, all = [1, 2, 3, 4, 5, 6, 7]
  for (const [what, spoil] of [['one bit of one card', (v, g) => ({ ...v, dealer: v.dealer + (g.playing && g.t.players[3].cards[0] % 2 ? 0.5 : 0) })], ['one more space', (v, g) => ({ ...v, pot: g.playing && g.t.players.slice(1).some((p) => p.cards[0] >> 2 === 12) ? v.pot + 1 : v.pot })], ['a number the solver thought of', (v, g) => ({ ...v, sb: v.sb + (g.decision && g.decision.learned ? 1 : 0) })]]) {
    const a = await play(config, { hands: 6, spoil }); let found = 0
    for (let hand = 1; hand <= 6; hand++) { const b = await play(config, { hands: hand, mind: 2, swap: (n) => n === hand ? all : [], spoil }); if (differs(a.before(hand), b.before(hand))) found++ }
    assert.ok(found > 0, what)
  }
  for (const spoil of [(v, g) => ({ ...v, seats: v.seats.map((x, i) => ({ ...x, cards: g.t.players[i].cards })) }), (v, g) => ({ ...v, extra: { deep: [g.t.players[5].cards.slice().reverse()] } }), (v, g) => ({ ...v, decision: g.decision })]) await assert.rejects(play(config, { hands: 2, spoil }), { code: 'ERR_ASSERTION' })
})

test('so much was compared and searched', () => assert.ok(met.showdowns > 20 && met.others > 10 && searched.views > 20000 && searched.hidden > 100000 && searched.shown > 500, JSON.stringify([met, searched])))
