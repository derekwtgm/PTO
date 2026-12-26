'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const { GameTable, tableSeed } = require('../../app/service/table.js'), { defaults } = require('../../app/service/config.js'), { ScriptedPolicy } = require('../../app/engine/sim-tournament.js')
const { BUILD, parse, replay, think, choose, unproved, Luck } = require('./helpers.js')

const PRACTICE = { mode: 'practice', seats: 8, stackBB: 25, blinds: 'fixed', payouts: 'winner' }, WAYS = ['5.41', '5.40', '5.39']
/** Without validateConfig, because some of these stacks cannot be chosen in the app. */
const make = (over = {}, id = 1, seed = 11) => new GameTable({ id, seed, build: BUILD, config: { ...defaults, ...PRACTICE, ...over } })
const code = (fn) => { try { fn() } catch (e) { return e.name + ':' + e.code } return 'accepted' }
const picture = (g) => JSON.stringify([g.t.snapshot(), g.t.history.length, g.t.revision, g.t.actions, g.view(), g.t.rng.state])
/** An answer that chooses this action. */
const answer = (ticket, act) => ({ reply: choose(ticket, act.type, act.amount) })
let nextId = 1
const play = (g, act) => { const k = g.issue(nextId++, 0); return g.commit(k, act ? answer(k, act) : { reply: think(k) }, 1) }

for (const solver of WAYS) test('a ticket allows one action, and a refused one changes nothing (' + solver + ')', () => {
  const g = make({ solver }), other = make({ solver }, 2); g.deal(); other.deal()
  const refused = (want, fn) => { const before = picture(g); assert.equal(code(fn), want); assert.equal(picture(g), before) }
  const first = g.issue(1, 1000), good = { reply: think(first) }
  assert.ok(Object.isFrozen(first)); assert.equal(first.expires, 2500); assert.deepEqual([first.version, first.by], [solver, 'solver'])
  refused('Refusal:expired', () => g.commit(first, good, 2500.01)); refused('Refusal:expired', () => g.commit(first, good, NaN))
  refused('Refusal:wrong-table', () => g.commit(other.issue(1, 1000), good, 1001))
  refused('Refusal:wrong-table', () => g.commit({ ...first }, good, 1001))                      // a copy is not a ticket
  refused('Refusal:wrong-solver', () => g.commit(first, { reply: { ...good.reply, id: 2 } }, 1001))
  const second = g.issue(2, 1000)
  refused('Refusal:stale', () => g.commit(first, good, 1001))
  const d = g.commit(second, { reply: think(second) }, 1001)
  assert.equal(g.t.actions, 1); assert.equal(d.id, 2); assert.deepEqual(g.actions.length, 1)
  refused('Refusal:used', () => g.commit(second, { reply: think(second) }, 1001))
  const third = g.issue(3, 1000); g.discard()
  refused('Refusal:stale', () => g.commit(third, { reply: think(third) }, 1001))
  const fourth = g.issue(4, 1000); refused('Refusal:wrong-seat', () => g.play(fourth, 'fold', 0, 1001))                      // the solver's turn is not the user's
})

for (const solver of WAYS) test('a ticket is worthless as soon as the table has changed (' + solver + ')', () => unproved(() => {
  // The questions of 5.41 and 5.40 tell the chips from before the hand. A stack that changes in between can only be a fault of the program: the rule check finds it.
  const spoiled = make({ solver }); spoiled.deal(); const s = spoiled.issue(1, 0); spoiled.t.players[(s.seat + 1) % 8].stack -= 1
  assert.equal(code(() => spoiled.commit(s, { reply: think(s) }, 1)), solver === '5.39' ? 'Refusal:stale' : 'SyncError:sync')

  const g = make({ solver }); g.deal()
  const k = g.issue(1, 0), good = { reply: think(k) }
  g.t.revision++; assert.equal(code(() => g.commit(k, good, 1)), 'Refusal:stale'); g.t.revision--
  const actor = g.t.actor; g.t.actor = (actor + 1) % 8; assert.equal(code(() => g.commit(k, good, 1)), 'Refusal:wrong-seat'); g.t.actor = actor
  g.handNo++; assert.equal(code(() => g.commit(k, good, 1)), 'Refusal:stale'); g.handNo--
  g.t.status = 'complete'; assert.equal(code(() => g.commit(k, good, 1)), 'Refusal:not-playing'); g.t.status = 'playing'
  assert.equal(code(() => g.commit(k, good, 1)), 'accepted')
}))

test('an action that the table records differently stops the table', () => unproved(() => {
  const spoil = {
    'another action': (g) => { const run = g.t.execute; g.t.execute = function (r, now) { return run.call(this, { ...r, type: 'fold', amount: 0 }, now) } },
    'nothing happened': (g) => { g.t.execute = () => {} },
    'the table threw': (g) => { g.t.execute = () => { throw new Error('broken') } },
    'chips vanished': (g) => { const run = g.t.execute; g.t.execute = function (r, now) { run.call(this, r, now); this.players[0].total += 5; this.players[0].stack -= 5 } },
    'acted twice': (g) => { const run = g.t.execute; g.t.execute = function (r, now) { run.call(this, r, now); if (this.legal()) run.call(this, this.request(this.legal().canCheck ? 'check' : 'call', 0, now), now) } },
  }
  for (const mode of ['practice', 'tournament', 'cash']) for (const [what, how] of Object.entries(spoil)) for (const you of [false, true]) {
    const g = make({ mode, you }); g.deal(); if (you) while (!g.yours) play(g, { type: 'call', amount: 0 })
    how(g); const k = g.issue(1, 0), go = you ? () => g.play(k, 'call', 0, 1) : () => g.commit(k, answer(k, { type: 'call', amount: 0 }), 1)
    assert.equal(code(go), 'SyncError:sync', mode + ': ' + what)
    assert.equal(code(go), 'Refusal:used', 'never a second try with the same ticket')
  }
}))

test('a wrong or doubled action is noticed even when it costs no chips', () => unproved(() => {
  const spoil = { 'folded instead of checking': (r) => [{ ...r, type: 'fold' }], 'checked twice': (r, t, now) => [r, () => t.request('check', 0, now)], 'no action, only a new revision': (r, t) => { t.revision++; return [] } }
  for (const mode of ['practice', 'tournament', 'cash']) for (const [what, how] of Object.entries(spoil)) {
    const g = make({ mode }); g.deal()
    while (g.t.street === 'preflop') play(g, { type: g.t.legal().canCheck ? 'check' : 'call', amount: 0 })
    assert.equal(g.t.street, 'flop'); assert.ok(g.t.legal().canCheck)
    const run = g.t.execute, k = g.issue(1, 0); g.t.execute = function (r, now) { for (const x of how(r, this, now)) run.call(this, typeof x === 'function' ? x() : x, now) }
    assert.equal(code(() => g.commit(k, answer(k, { type: 'check', amount: 0 }), 1)), 'SyncError:sync', mode + ': ' + what)
  }
}))

const CONFIGS = [PRACTICE, { ...PRACTICE, seats: 6, stackBB: 2.1 }, { ...PRACTICE, stackBB: 10000 }, { ...PRACTICE, mode: 'tournament', stackBB: 20 }, { ...PRACTICE, mode: 'tournament', seats: 6, stackBB: 40, blinds: 'rising', payouts: 'top3' }, { ...PRACTICE, mode: 'tournament', stackBB: 1000, blinds: 'rising' }]
for (const config of CONFIGS) test('many hands: ' + JSON.stringify(config), () => {
  const g = make(config, 4, 99), p = new ScriptedPolicy(8, config.stackBB === 1000 ? 'aggressive' : 'mixed'), chips = config.seats * Math.round(config.stackBB * 100), streets = new Set(), levels = new Set(); let won = 0, decisions = 0, showdowns = 0
  while (g.handNo < 700) {
    if (g.deal() === 'won') { won++; assert.equal(g.view().tournament.left, 1); assert.equal(g.t.players[g.lastWinner].stack, chips); continue }
    if (config.mode === 'tournament') { const v = g.view().tournament; levels.add(v.level); const inThis = g.t.hand; if (config.blinds === 'rising') assert.equal(v.level, Math.min(16, Math.floor((inThis - 1) / defaults.levelHands) + 1)); else assert.equal(v.level, 1) }
    while (g.playing) {
      let a = p.decide(g.t); if (a.type === 'fold' && g.t.legal().canCheck) a = { type: 'check', amount: 0 }
      streets.add(g.t.street); const before = g.t.players.reduce((n, x) => n + x.stack + x.total, 0); assert.equal(before, chips)
      const d = play(g, a); decisions++; assert.equal(d.type, a.type); assert.equal(d.amount, a.amount)
    }
    assert.equal(g.t.players.reduce((n, x) => n + x.stack, 0), chips); showdowns += g.result.showdown; assert.ok(g.result.text.length > 5); assert.equal(g.actions.length > 0 || config.mode === 'tournament', true)
  }
  assert.equal(g.audited.hands, 700); assert.equal(g.audited.actions, decisions); assert.equal(g.audited.showdowns, showdowns); assert.ok(showdowns > 50); assert.equal(streets.size, 4)
  if (config.mode === 'tournament') { assert.ok(won >= 3, 'only ' + won + ' tournaments'); assert.ok(g.audited.sidePotHands > 5) }
  if (config.blinds === 'rising') assert.ok(levels.size > 3)
})

for (const solver of WAYS) test('prizes reach the solver only when the top three are paid (' + solver + ')', () => {
  const read = (g) => { const k = g.issue(1, 0); return [...(solver === '5.39' ? parse : replay)(k.wire).prizes, ...new Array(8).fill(0)].slice(0, 8) }      // 5.41 is told only the prizes that there are
  const a = make({ mode: 'tournament', payouts: 'top3', stackBB: 25, solver }), b = make({ mode: 'tournament', payouts: 'winner', stackBB: 25, solver }); a.deal(); b.deal()
  assert.deepEqual(read(a), [5000, 3000, 2000, 0, 0, 0, 0, 0]); assert.deepEqual(read(b), new Array(8).fill(0))
  for (const g of [a, b]) { const k = g.issue(2, 0), r = choose(k, 'call'); r.choices.at(-1).value = 50; g.commit(k, { reply: r }, 1) }
  const x = a.view().decision, y = b.view().decision
  assert.equal(x.evUnit, 'prize'); assert.equal(y.evUnit, 'bb'); assert.equal(x.ev, 0.5); assert.equal(y.ev, 0.5)   // 50 of 10,000 prize units = 0.5 %, 50 chips = 0.5 BB
})

test('the result names winners only, not chips that nobody called', () => {
  const g = make({ stackBB: 100 }); g.deal()
  const start = g.t.players.map((p) => p.stack + p.total), raiser = g.t.actor, name = g.position(raiser)
  play(g, { type: 'raise', amount: g.t.legal().maxRaiseTo })
  while (g.playing) play(g, { type: 'fold', amount: 0 })
  assert.deepEqual(g.result.winners.map((w) => [w.seat, w.amount]), [[raiser, 80 + 50 + 100 + 100]])   // antes, both blinds, and the part of the raise the big blind matched
  assert.equal(g.result.text, name + ' wins 3.3 BB'); assert.equal(g.result.showdown, false)
  assert.equal(g.t.players.reduce((a, p) => a + p.stack, 0), start.reduce((a, b) => a + b, 0))
})

test('the result is right when the blinds alone put everybody all-in', () => {
  // The engine clears the bets when it pays out, so they are written down here just before, independently of the table.
  const { Table } = require('../../app/engine/engine.js'), finish = Table.prototype.finish; let bets = null, seen = 0, returned = 0
  Table.prototype.finish = function () { bets = this.players.map((p) => p.total); return finish.call(this) }
  try {
    // Such short stacks cannot be chosen in the app. Here they make a rare case frequent.
    for (const config of [{ stackBB: 1.2, seats: 6 }, { stackBB: 1.7, seats: 8 }, { stackBB: 2.5, seats: 6 }, { stackBB: 10, seats: 6, blinds: 'rising' }]) for (let seed = 1; seed <= 60; seed++) {
      const g = make({ mode: 'tournament', ...config }, 1, seed), p = new ScriptedPolicy(seed, seed % 2 ? 'mixed' : 'aggressive')
      while (g.deal() !== 'won') {
        while (g.playing) { let a = p.decide(g.t); if (a.type === 'fold' && g.t.legal().canCheck) a = { type: 'check', amount: 0 }; play(g, a) }
        const won = g.t.awards.slice(), top = Math.max(...bets), who = bets.indexOf(top), second = Math.max(...bets.filter((_, i) => i !== who)); won[who] -= top - second       // what nobody matched goes back
        assert.deepEqual(g.result.winners.map((w) => [w.seat, w.amount]), won.map((x, i) => [i, x]).filter((x) => x[1] > 0), JSON.stringify([config, seed, g.handNo, bets]))
        if (!g.actions.length) { seen++; if (top > second && g.t.awards[who] === top - second) returned++ }
      }
    }
  } finally { Table.prototype.finish = finish }
  assert.ok(seen >= 25, 'hands without any action: ' + seen); assert.ok(returned >= 5, 'hands whose loser gets chips back: ' + returned)
})

test('amounts in sentences are rounded like the numbers on the page', async () => {
  const { inBlinds } = require('../../app/service/decision.js'), { said } = require('../../app/service/session.js')
  assert.deepEqual([[25, 100], [35, 100], [15, 100], [65, 1000], [100, 100], [99994, 100], [99995, 100], [123456789, 100]].map(([c, b]) => inBlinds(c, b)), ['0.3 BB', '0.4 BB', '0.2 BB', '0.1 BB', '1.0 BB', '999.9 BB', '1,000 BB', '1,234,568 BB'])
  assert.equal(said({ type: 'raise', amount: 225, bb: 100 }), 'raises to 2.3 BB'); assert.equal(said({ type: 'call', paid: 100005, allIn: true, bb: 100 }), 'calls all-in with 1,000 BB')
  // the first raise of a round after the flop is a bet
  assert.deepEqual([['flop', 'check'], ['river', 'check'], ['turn', 'call'], ['preflop', 'check']].map(([street, type]) => said({ type: 'raise', amount: 300, bb: 100, street, choices: [{ type }, { type: 'raise', amount: 300 }] })), ['bets 3.0 BB', 'bets 3.0 BB', 'raises to 3.0 BB', 'raises to 3.0 BB'])
  const { bb: page } = await import('data:text/javascript;base64,' + require('node:fs').readFileSync(require.resolve('../../app/ui/kit.js')).toString('base64'))
  for (let c = 0; c < 30000; c += 7) for (const b of [100, 150, 700]) assert.equal(inBlinds(c, b), page(c, b).replaceAll('\u00a0', ' ') + ' BB')
})

test('seeds: every table and round has its own cards, always the same for the same seed', () => {
  const seen = new Set()
  for (const seed of [1, 2, 3, 77, 4294967295]) for (let table = 1; table <= 10; table++) for (let round = 0; round < 40; round++) seen.add(tableSeed(seed, table, round))
  assert.equal(seen.size, 2000)
  const deal = (id, seed) => { const g = make({}, id, seed); g.deal(); return g.t.players.map((p) => p.cards).flat().join() }
  assert.equal(deal(3, 5), deal(3, 5)); assert.notEqual(deal(3, 5), deal(4, 5)); assert.notEqual(deal(3, 5), deal(3, 6))
  const g = make({}, 1, 9); g.deal(); const before = g.t.players[0].cards.join(); g.renew(); g.deal(); assert.notEqual(g.t.players[0].cards.join(), before)
})

test('what the page shows: the pot is what the players put in, and nothing of the hand before stays', () => {
  for (const config of CONFIGS) {
    const g = make(config, 6, 8); let looked = 0, ended = 0
    for (let i = 0; i < 150; i++) {
      if (g.deal() === 'won') continue
      const acted = new Set(), sum = (v) => v.seats.reduce((n, s) => n + s.total, 0)
      while (g.playing) {
        const v = g.view(); assert.equal(v.pot, sum(v)); assert.ok(v.pot >= v.sb); assert.deepEqual(v.seats.map((s) => s.last !== null), v.seats.map((_, seat) => acted.has(seat)), 'the last action of each player in this hand'); assert.equal(v.actions.length === 0, acted.size === 0)
        acted.add(play(g).seat); looked++
      }
      const v = g.view(); if (v.seats.some((s) => s.total > 0)) { assert.equal(v.pot, sum(v)); ended++ }
    }
    assert.ok(looked > 150, 'only ' + looked)
  }
})

test('the blinds go up after every eighth hand of a tournament, and not at a table with fixed blinds', () => {
  const of = (blinds) => { const g = make({ mode: 'tournament', stackBB: 1000, blinds }), p = new ScriptedPolicy(3, 'passive'), seen = []; while (seen.length < 26 && g.deal() !== 'won') { const v = g.view(); seen.push([v.tournament.level, v.bb]); while (g.playing) { let a = p.decide(g.t); if (g.t.legal().canCheck) a = { type: 'check', amount: 0 }; else if (a.type === 'raise') a = { type: 'fold', amount: 0 }; play(g, a) } } return seen }
  const up = of('rising'), level = (k) => up.slice(8 * k, 8 * k + 8); assert.equal(up.length, 26)
  for (const k of [0, 1, 2]) for (const [n, bb] of level(k)) assert.deepEqual([n, bb], [k + 1, level(k)[0][1]]); assert.equal(up[0][1], 100); assert.ok(up[8][1] > up[0][1] && up[16][1] > up[8][1], JSON.stringify(up.map((x) => x[1])))
  assert.deepEqual([...new Set(of('fixed').map(String))], ['1,100'])
})

for (const solver of WAYS.slice(1)) test('a close decision is marked as one: the solver looked at more deals (' + solver + ')', () => {
  const g = make({ solver }); g.deal(); const [usual, more] = solver === '5.39' ? [16384, 32768] : [4096, 16384], one = (extended, close = extended) => { const k = g.issue(nextId++, 0), r = choose(k, 'call'); return g.commit(k, { reply: { ...r, extended, ...(solver === '5.40' ? { close } : {}), samples: extended ? more : usual } }, 1) }
  assert.equal(one(true).close, true); assert.equal(g.view().decision.close, true); if (!g.playing) g.deal(); assert.equal(one(false).close, false)
  if (solver === '5.40') { if (!g.playing) g.deal(); const d = one(true, false); assert.deepEqual([d.close, d.samples], [false, more], 'looked at longer because the strategy rarely does it: that is not close') }
})

test('the independent rule check has the last word also about the result of a tournament', () => {
  const T = require('../../app/engine/sim-tournament.js'), Session = Object.values(T).find((x) => typeof x === 'function' && x.prototype && x.prototype.report && x.prototype.nextHand), real = Session.prototype.report, end = () => { const g = make({ mode: 'tournament', stackBB: 10 }, 1, 5); for (let i = 0; i < 3000; i++) { if (g.deal() === 'won') return 'won'; while (g.playing) play(g) } return 'no end' }
  assert.equal(end(), 'won'); Session.prototype.report = function () { const r = real.call(this); return { ...r, audit: { ...r.audit, ok: false, firstProblems: [{ message: 'the prize does not fit' }] } } }
  try { assert.throws(end, (e) => e.name === 'SyncError' && /does not match the independent rule check: the prize does not fit/.test(e.message)) } finally { Session.prototype.report = real }
})

test('who goes out gets a place and its prize, and the last player the first one: counted again from the chips alone', () => {
  // All-in most of the time, so that two or more go out in one hand. The larger stack before that hand has the better place; with equal chips they share their places and prizes.
  let together = 0, shared = 0, broken = 0; const luck = new Luck(7), none = { mode: 'tournament', stackBB: 10 }
  for (const [over, prizes] of [[{ payouts: 'top3' }, [50, 30, 20]], [{ payouts: 'winner', seats: 5 }, [100]], [{ payouts: 'top2', seats: 3, you: true }, [65, 35]], [{ payouts: 'own', prizes: [45.5, 24.5, 15, 10, 5], you: true }, [45.5, 24.5, 15, 10, 5]], [{ payouts: 'top4', seats: 6, stacks: [10, 10, 20, 20, 30, 30], you: true }, [40, 30, 20, 10]]]) {
    const g = make({ ...none, ...over }, 1, 5), sum = (list) => list.reduce((a, b) => a + b, 0), result = (all) => (over.you && all.find((x) => x.seat === 0)) || null; let all = [], last = null, won = 0
    const check = () => { const { places, last: before } = g.view().tournament; assert.deepEqual(places.map(({ prize, ...x }) => x), all.map(({ prize, ...x }) => x)); places.forEach((x, i) => assert.ok(Math.abs(x.prize - all[i].prize) < 0.011, x.prize + ' instead of ' + all[i].prize)); all = places; assert.deepEqual(before, last) }
    while (g.handNo < 250) {
      if (g.deal() === 'won') { won++; check(); assert.equal(all.length, g.config.seats); assert.equal(all[0].seat, g.lastWinner); assert.ok(Math.abs(sum(all.map((x) => x.prize)) - 100) < 1e-9, 'all prizes together'); continue }
      if (all[0]?.place === 1) { last = result(all); all = [] } if (g.playing) check()      // the blinds alone can decide a hand
      while (g.playing) { const l = g.t.legal(), k = g.issue(nextId++, 0), [type, amount] = l.canRaise && luck.below(3) ? ['raise', l.maxRaiseTo] : l.canCheck ? ['check', 0] : luck.below(4) ? ['call', 0] : ['fold', 0]; if (g.yours) g.play(k, type, amount, 1); else g.commit(k, answer(k, { type, amount }), 1) }
      const { players } = g.record(), gone = players.filter((p) => !p.stack), left = players.filter((p) => p.stack), entry = ({ seat }, place, equal) => ({ seat, you: over.you === true && seat === 0, place, shared: equal > 1, prize: sum(prizes.slice(place - 1, place - 1 + equal)) / equal })
      for (const p of gone) { const equal = gone.filter((x) => x.before === p.before).length; all.push(entry(p, left.length + 1 + gone.filter((x) => x.before > p.before).length, equal)); shared += equal > 1 } together += gone.length > 1
      if (left.length === 1) all.push(entry(left[0], 1, 1)); all.sort((a, b) => a.place - b.place || a.seat - b.seat); check()      // at once, before the end of the tournament is told
      // a problem breaks the tournament off: what the user has got stays, and the winner of the one before does not stand beside it
      if (over.you && !broken && won && result(all) && left.length > 1) { assert.notEqual(g.lastWinner, null); g.renew(); last = result(all); all = []; broken++; check(); assert.equal(g.view().tournament.lastWinner, null) }
    }
    assert.ok(won > 5, 'only ' + won + ' tournaments')
  }
  assert.ok(together > 20 && shared > 5 && broken === 1, [together, shared, broken].join()); for (const mode of ['cash', 'practice']) assert.equal(make({ mode }).view().tournament, null)
})

test('the view is complete, plain data at every moment', () => {
  for (const config of CONFIGS) {
    const g = make(config, 2, 3)
    const look = () => {
      const v = g.view(), text = JSON.stringify(v); assert.deepEqual(JSON.parse(text), v); assert.ok(!/null,null,null|NaN|undefined/.test(text.replace(/"last":null/g, '')))
      assert.equal(v.seats.length, config.seats); assert.ok(['preflop', 'flop', 'turn', 'river'].includes(v.street)); assert.ok(v.pot >= 0 && v.bb >= 100)
      if (g.playing) { assert.equal(v.actor, g.t.actor); assert.ok(v.seats.every((s) => s.out || s.position)) } else assert.equal(v.actor, -1)
      if (v.decision) { const { choices, ev } = v.decision; assert.equal(choices.filter((c) => c.chosen).length, 1); assert.equal(choices.find((c) => c.chosen).ev, ev); assert.ok(Math.abs(choices.reduce((n, c) => n + c.share, 0) - 100) < 1e-9) }
    }
    look(); for (let i = 0; i < 60; i++) { if (g.deal() === 'won') { look(); continue } look(); while (g.playing) { play(g); look() } }
  }
})
