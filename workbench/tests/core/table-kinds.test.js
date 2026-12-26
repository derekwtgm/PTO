'use strict'
// Tables for two to eight players in every kind of game, with random but allowed play. What the table says about a hand is compared
// with the independent rules of hand-ledger.js, which see nothing but the record of the finished hand (SPEC.md 4.4 and 4.9).
const test = require('node:test'), assert = require('node:assert/strict')
const { HandLedger } = require('../../app/engine/hand-ledger.js'), { inBlinds } = require('../../app/service/decision.js')
const { choose, readBrain, game, Luck, anything, proofs } = require('./helpers.js')

const LABELS = { 2: ['BTN/SB', 'BB'], 3: ['BTN', 'SB', 'BB'], 4: ['UTG', 'BTN', 'SB', 'BB'], 5: ['UTG', 'CO', 'BTN', 'SB', 'BB'], 6: ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'], 7: ['UTG', 'UTG+1', 'HJ', 'CO', 'BTN', 'SB', 'BB'], 8: ['UTG', 'UTG+1', 'MP', 'HJ', 'CO', 'BTN', 'SB', 'BB'] }
const SEEN = { preflop: 0, flop: 3, turn: 4, river: 5 }, sum = (list) => list.reduce((a, b) => a + b, 0)
let id = 0

/** The position of every seat, from who is dealt in and who deals. */
function places(seats, dealer) {
  const names = LABELS[seats.length], at = names.findIndex((x) => x.startsWith('BTN')), round = [...seats.filter((i) => i >= dealer), ...seats.filter((i) => i < dealer)]      // the dealer first, then clockwise
  return new Map(round.map((seat, k) => [seat, names[(at + k) % names.length]]))
}

/** What kind of hand somebody has, found by counting. */
function kind(cards) {
  const count = new Array(13).fill(0), suits = [0, 1, 2, 3].map((s) => cards.filter((c) => c % 4 === s).map((c) => c >> 2)), run = (ranks) => { const has = new Set(ranks.flatMap((r) => r === 12 ? [12, -1] : [r])); return [...has].some((r) => [1, 2, 3, 4].every((k) => has.has(r + k))) }
  for (const c of cards) count[c >> 2]++
  const pairs = count.filter((n) => n >= 2).length, [flush] = suits.filter((s) => s.length >= 5)
  if (flush && run(flush)) return 'a straight flush'
  if (count.includes(4)) return 'four of a kind'
  if (count.includes(3) && pairs > 1) return 'a full house'
  return flush ? 'a flush' : run(cards.map((c) => c >> 2)) ? 'a straight' : count.includes(3) ? 'three of a kind' : pairs > 1 ? 'two pair' : pairs ? 'a pair' : 'a high card'
}

/** Reads the record of a finished hand as somebody who knows nothing else, and plays it again. seen: the chips at the table after every action but the last. known: what was known about the players before it. */
function reread(h, config, seen, known) {
  const at = (seat) => h.players.find((p) => p.seat === seat), by = (f) => Array.from({ length: 8 }, (_, i) => { const p = at(i); return p ? f(p) : 0 }), what = JSON.stringify([config, h])
  assert.deepEqual(Object.keys(h).sort(), ['actions', 'ante', 'anteType', 'bb', 'board', 'dealer', 'hand', 'mode', 'players', 'pot', 'rake', 'sb', 'showdown', 'straddle', 'table', 'text', 'winners', 'you', ...(config.you ? ['seen', 'trust'] : [])].sort()); if (config.you) assert.deepEqual([h.seen, h.trust], [known, { z: 1.5, least: 12 }], 'for a later look at the decisions of the user')
  for (const p of h.players) assert.deepEqual(Object.keys(p), ['seat', 'position', 'cards', 'before', 'ante', 'blind', 'stack'])
  const cash = h.mode === 'cash', L = new HandLedger({ seats: 8, button: h.dealer, stacks: by((p) => p.before), sb: h.sb, bb: h.bb, ante: h.ante, anteType: h.anteType === 'big' ? 'big-blind' : 'individual', straddle: h.straddle ? { amount: h.straddle } : undefined, rake: cash && config.rake ? { percent: config.rake, cap: Math.round((config.rakeCap || 0) * 100) } : undefined })
  // the forced bets
  assert.deepEqual(by((p) => p.ante), L.p.map((q) => q.antePaid), what); assert.deepEqual(by((p) => p.blind), L.p.map((q) => q.bet), what); assert.equal(h.straddle > 0, L.straddleSeat >= 0, what)
  assert.equal(h.anteType, config.ante); assert.ok(h.anteType !== 'none' || h.ante === 0)
  // by the simple rule of SPEC.md 4.9: chips from before, less what is paid
  const left = by((p) => p.before - p.ante - p.blind)
  h.actions.forEach((a, i) => {
    const now = seen[i] || { stacks: left, pot: h.pot }; if (L.board.length < SEEN[a.street]) L.dealBoard(h.board.slice(L.board.length, SEEN[a.street]))
    assert.equal(L.streetName, a.street, what); const e = L.apply({ seat: a.seat, type: a.type, amount: a.amount }); left[a.seat] -= a.paid
    assert.deepEqual([e.amount, e.allIn === true, a.position], [a.paid, a.allIn, at(a.seat).position], what); assert.deepEqual(left, now.stacks, what); assert.equal(sum(by((p) => p.before)) - sum(left), now.pot, what)
  })
  if (L.status === 'awaiting-board') L.dealBoard(h.board.slice(L.board.length))
  assert.deepEqual(L.board, h.board, what); assert.ok(['complete', 'showdown'].includes(L.status), what)
  const { refunds } = L.pots(), live = L.live, { pot } = L, awards = L.showdown(Object.fromEntries(h.players.map((p) => [p.seat, p.cards])), { perLevelOddChips: !cash })
  assert.deepEqual(by((p) => p.stack), left.map((x, i) => x + awards[i]), what); assert.deepEqual([h.pot, h.rake], [pot, L.rake.total], what)
  // who won: without the chips that nobody called
  const won = awards.slice(); for (const r of refunds) won[r.seat] -= r.amount
  assert.deepEqual(h.winners.map((w) => [w.seat, w.amount]), won.map((x, i) => [i, x]).filter((x) => x[1] > 0), what); assert.equal(h.showdown, live.length > 1, what)
  for (const w of h.winners) { assert.equal(w.position, at(w.seat).position); assert.equal(w.hand, h.showdown ? kind([...at(w.seat).cards, ...h.board]) : undefined, what) }
  // the sentence
  const name = (w) => w.seat === h.you ? 'You' : w.position, using = (w) => w.hand ? ' with ' + w.hand : '', many = h.winners.length > 1
  if (/ share /.test(h.text)) { assert.ok(many && h.winners.every((w) => w.hand === h.winners[0].hand)); for (const w of h.winners) assert.ok(h.text.includes(name(w))); assert.ok(h.text.endsWith(' share ' + inBlinds(sum(h.winners.map((w) => w.amount)), h.bb) + using(h.winners[0]))) } else assert.equal(h.text, h.winners.map((w) => name(w) + (w.seat === h.you ? ' win ' : ' wins ') + inBlinds(w.amount, h.bb) + using(w)).join(', '))
  return { split: / share /.test(h.text), side: many && !/ share /.test(h.text), foldOut: !h.showdown, rake: h.rake }
}

const offered = new Set()
/** What the user may do: possible, rising, without doubles, all-in last. */
function buttons(turn, t) {
  const l = t.legal(), p = t.players[0], { sizes } = turn, what = JSON.stringify([turn, l])
  assert.deepEqual([turn.canCheck, turn.callAmount, turn.canRaise, turn.currentBet, turn.bet, turn.pot, turn.seat], [l.canCheck, l.callAmount, l.canRaise, t.currentBet, p.bet, t.pot(), 0], what)
  if (!l.canRaise) { assert.deepEqual([sizes, turn.minRaiseTo, turn.maxRaiseTo], [[], 0, 0], what); return }
  assert.deepEqual([turn.minRaiseTo, turn.maxRaiseTo], [Math.min(l.minRaiseTo, l.maxRaiseTo), p.stack + p.bet], what); assert.deepEqual(sizes.at(-1), { label: 'all-in', to: l.maxRaiseTo }, what)
  sizes.forEach((x, i) => { assert.ok(Number.isInteger(x.to) && (x.to >= l.minRaiseTo || x.to === l.maxRaiseTo) && x.to <= l.maxRaiseTo && (i === 0 || x.to > sizes[i - 1].to), what); assert.ok(typeof x.label === 'string' && x.label.length > 2 && !/NaN|undefined|null/.test(x.label), what) })
  // after the flop each of them is a part of the pot, up to the rounding to a tenth of a big blind
  const pot = t.pot() + l.toCall; for (const { percent, to } of sizes.slice(0, -1)) if (t.street === 'preflop') assert.equal(percent, undefined, what); else { offered.add(percent); assert.ok(Math.abs(to - t.currentBet - pot * percent / 100) <= 0.0067 * pot + Math.max(1, t.blinds.bb / 20) + 0.5, what) }
  assert.equal(new Set(sizes.map((x) => x.label)).size, sizes.length, what); return sizes.length
}

const KINDS = [
  { mode: 'practice', ante: 'each', stackBB: 25 }, { mode: 'practice', ante: 'big', stackBB: 2.1 }, { mode: 'practice', ante: 'none', stackBB: 150 }, { mode: 'practice', ante: 'big', own: [3, 40, 12, 2.1, 90, 7, 25, 300] },
  { mode: 'tournament', ante: 'each', stackBB: 20, blinds: 'turbo', levelHands: 5 }, { mode: 'tournament', ante: 'big', stackBB: 15, blinds: 'rising', levelHands: 4, payouts: 'top2' }, { mode: 'tournament', ante: 'none', stackBB: 30, blinds: 'fixed' }, { mode: 'tournament', ante: 'big', blinds: 'own', levels: [{ sb: 1, bb: 2, ante: 1, hands: 4 }, { sb: 2, bb: 3, ante: 3, hands: 200 }], own: [10, 30, 12, 55.5, 90, 17, 25, 200] },
  { mode: 'cash', ante: 'each', stackBB: 20, straddle: true, rake: 5, rakeCap: 1 }, { mode: 'cash', ante: 'none', stackBB: 100, rake: 10 }, { mode: 'cash', ante: 'each', own: [5, 30, 12, 55.55, 90, 17, 25, 200], straddle: true, refill: 'always', rake: 2.5, rakeCap: 0.5 },
]
for (const { own, ...base } of KINDS) test('two to eight players: ' + JSON.stringify({ ...base, ...(own ? { stacks: 'own' } : {}) }), () => {
  const met = { splits: 0, sides: 0, foldOuts: 0, rakes: 0, hands: 0, turns: 0, tournaments: 0, sizes: new Set(), dealt: new Set() }
  for (let seats = 2; seats <= 8; seats++) for (const you of [false, true]) {
    const config = { ...base, seats, you, ...(own ? { stacks: own.slice(0, seats) } : {}) }, g = game(config, { id: seats, seed: 40 + seats }), luck = new Luck(seats * 10 + you), stacks = () => g.t.players.map((p) => p.stack)
    let inPlay = null, finished = false
    for (let hand = 1; hand <= 45; hand++) {
      const q = g.reading(++id); assert.equal(q !== null, finished, 'a finished hand is read once, before the next one is dealt'); finished = false; if (q) g.learn(q, readBrain(q.wire))
      const was = stacks(), known = Object.fromEntries(g.habits.seats.flatMap((x, seat) => x ? [[seat, x.seen]] : []))
      if (g.deal() === 'won') {
        assert.deepEqual([g.playing, was.filter((x) => x > 0).length, was[g.lastWinner]], [false, 1, sum(was)]); assert.equal(g.view().tournament.lastWinner, you && g.lastWinner === 0 ? 'You' : 'Seat ' + (g.lastWinner + 1))
        met.tournaments++; hand--; continue
      }
      const dealt = g.t.players.flatMap((p, i) => p.cards.length ? [i] : []), names = places(dealt, g.t.dealer), calm = hand % 4, chips = []; met.dealt.add(dealt.length)
      assert.equal(g.handNo, hand); assert.deepEqual(g.positions.map((x) => x || undefined), g.t.players.map((_, i) => names.get(i))); assert.ok(g.view().seats.length === seats && dealt.every((i) => i < seats))
      while (g.playing) {
        const a = anything(g.t, luck, calm), k = g.issue(++id, 0); assert.equal(g.turn() !== null, g.yours)
        if (g.yours) { met.turns++; met.sizes.add(buttons(g.turn(), g.t)) }
        const d = k.by === 'you' ? g.play(k, a.type, a.amount, 1e9) : g.commit(k, { reply: choose(k, a.type, a.amount) }, 1); assert.equal(d.position, names.get(d.seat))
        if (g.playing) chips.push({ stacks: Array.from({ length: 8 }, (_, i) => g.t.players[i]?.stack || 0), pot: g.t.pot() })       // after the last action the winners have already been paid
      }
      finished = true; const h = g.record(), r = reread(h, config, chips, known), v = g.view(); met.hands++; met.splits += r.split; met.sides += r.side; met.foldOuts += r.foldOut; met.rakes += r.rake > 0
      assert.deepEqual(h.players.map((p) => [p.seat, p.position]), dealt.map((i) => [i, names.get(i)])); assert.deepEqual([h.table, h.hand, h.mode, h.dealer, h.you, h.bb], [seats, hand, config.mode, g.t.dealer, you ? 0 : null, g.t.blinds.bb])
      assert.deepEqual([v.pot, v.result.text, v.actor, v.street], [h.pot, h.text, -1, ['preflop', 'flop', 'turn', 'river'][Math.max(0, h.board.length - 2)]]); assert.deepEqual(v.actions, h.actions)
      // nobody makes or loses chips: a tournament keeps those of its start, in the other games a hand keeps those it began with, less the rake
      assert.equal(sum(h.players.map((p) => p.stack)), sum(h.players.map((p) => p.before)) - h.rake); if (config.mode === 'tournament') { inPlay ??= sum(stacks()); assert.equal(sum(stacks()), inPlay) }
    }
    assert.equal(g.audited.hands, 45)
  }
  const what = JSON.stringify({ ...met, sizes: [...met.sizes] })
  assert.equal(met.hands, 45 * 14); assert.ok(met.foldOuts > 40 && met.splits + met.sides > 5 && met.turns > 300, what); assert.ok(base.rake ? met.rakes > 100 : met.rakes === 0, what); if (base.mode === 'tournament') assert.ok(met.tournaments > 3, what)
  assert.deepEqual([...met.dealt].sort(), [2, 3, 4, 5, 6, 7, 8]); assert.ok(met.sizes.has(undefined) && met.sizes.has(1) && (met.sizes.size > 2 || base.stackBB < 3), what)
})

test('the user is offered all ten parts of the pot after the flop', () => { assert.deepEqual([...offered].sort((a, b) => a - b), [20, 25, 33, 50, 66, 75, 100, 125, 150, 200]) })

test('the best hand is named as a person would name it', () => {
  // seven cards, by rank and suit, and what they are
  const c = (text) => text.split(' ').map((x) => '23456789TJQKA'.indexOf(x[0]) * 4 + 'cdhs'.indexOf(x[1]))
  for (const [text, want] of [['Ah Kh Qh Jh Th 2c 3d', 'a straight flush'], ['Ac 2c 3c 4c 5c Kd Kh', 'a straight flush'], ['9c 9d 9h 9s Ac Kd 2h', 'four of a kind'], ['9c 9d 9h As Ac Kd 2h', 'a full house'], ['9c 9d 9h As Ac Ad 2h', 'a full house'], ['2c 4c 6c 8c Tc Ad Ah', 'a flush'], ['Ac 2d 3h 4s 5c 9d 9h', 'a straight'], ['7c 7d 7h As Kc Jd 2h', 'three of a kind'], ['7c 7d As Ac Kc Kd 2h', 'two pair'], ['7c 7d As Kc Jd 4c 2h', 'a pair'], ['7c 8d As Kc Jd 4c 2h', 'a high card']]) assert.equal(kind(c(text)), want, text)
})

test('an ante for everybody can begin in a later level, also in a saved tournament', () => {
  const config = { mode: 'tournament', seats: 4, stackBB: 200, blinds: 'own', levels: [{ sb: 50, bb: 100, ante: 0, hands: 2 }, { sb: 75, bb: 150, ante: 0, hands: 1 }, { sb: 100, bb: 200, ante: 25, hands: 2 }, { sb: 100, bb: 200, ante: 0, hands: 9 }] }
  const quiet = (g) => { while (g.playing) { const k = g.issue(++id, 0); g.commit(k, { reply: choose(k, g.t.legal().canCheck ? 'check' : 'fold') }, 1) } }
  let g = game(config), saves = 0
  for (const [n, ante, bb] of [[1, 0, 100], [2, 0, 100], [3, 0, 150], [4, 25, 200], [5, 25, 200], [6, 0, 200], [7, 0, 200]]) {
    g.deal(); const v = g.view(); assert.deepEqual([g.handNo, v.ante, v.bb, v.tournament.ante, v.anteType], [n, ante, bb, ante, 'each'])
    quiet(g); const h = g.record(); assert.deepEqual([h.ante, h.anteType, ...new Set(h.players.map((p) => p.ante))], [ante, 'each', ante])
    const saved = JSON.parse(JSON.stringify(g.save())); if (n % 2) { g = game(config, { saved }); saves++ } assert.deepEqual(g.t.players.map((p) => p.stack), JSON.parse(JSON.parse(saved.tournament).body).table.stacks)
  }
  assert.equal(saves, 4)
})

test('the results with an ante of the big blind count the ante as part of the pot, whoever wins', () => {
  // Everybody gives up: the small blind and the ante are won, the half of the big blind that nobody answered comes back.
  const g = game({ seats: 4, ante: 'big' }); g.deal(); const bb = g.position(g.t.bb); while (g.playing) { const k = g.issue(++id, 0); g.commit(k, { reply: choose(k, 'fold') }, 1) }
  assert.deepEqual(g.result.winners.map((w) => w.amount), [50 + 50 + 100]); assert.equal(g.result.text, bb + ' wins 2.0 BB')
})

test('all those questions described their tables', () => assert.ok(proofs.count > 50000, 'only ' + proofs.count))
