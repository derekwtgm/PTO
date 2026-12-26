'use strict'
// Situations of the study library: the question that is built from a stored hand must be the one the table has asked, and what cannot be must be refused in words.
const test = require('node:test'), assert = require('node:assert/strict')
const { SOLVERS = [] } = require('../../app/service/config.js'), spot = require('../../app/service/library/spot.js'), { hands, games, story, GAMES, read, readRange } = require('./study-helpers.js'), { nobody } = require('../core/numbers.js')
spot.useRanges(readRange)

for (const [version, each] of [['5.40', 60], ['5.39', 60]]) test('questions from stored hands are those of the table, character by character: ' + version, () => {
  let count = 0, unposted = 0; const kinds = new Set(), streets = {}
  for (const { hand, lines, config } of games(version, each)) {
    assert.equal(lines.length, hand.actions.length)
    lines.forEach((line, step) => {
      const [id, roll, seed] = line.split(' ').map(Number), more = version === '5.40' ? { id, roll, seed } : { id }
      const q = spot.question(spot.fromHand(hand, step), { version, ...more })
      assert.equal(q.wire, line, JSON.stringify(config) + ', hand ' + hand.hand + ', step ' + step)
      assert.deepEqual(q.args, [version === '5.40' ? '--live540' : '--live539']); assert.equal(q.at.actor, hand.actions[step].seat); assert.equal(q.at.street, hand.actions[step].street); assert.equal(q.at.position, hand.actions[step].position)
      // a hand that does not know the rule of the straddle gives the same question, but for a straddle that nobody could pay
      if (version === '5.40') { const { straddle, ...rules } = hand.rules, other = spot.question(spot.fromHand({ ...hand, rules }, step), { version, ...more }).wire.split(' '), mine = line.split(' '); if (straddle && !hand.straddle) { unposted++; other[7] = mine[7] } assert.deepEqual(other, mine) }
      count++; kinds.add(config.mode + config.seats); streets[q.at.street] = (streets[q.at.street] || 0) + 1
    })
  }
  assert.ok(count >= 3000, count + ' decisions'); assert.equal(kinds.size, GAMES.length); assert.ok(version === '5.39' || unposted > 10)
  assert.ok(Object.values(streets).length === 4 && Object.values(streets).every((x) => x > 100), JSON.stringify(streets))
})

test('the same with 5.41, with prizes and with what was known about the players at that time', { skip: SOLVERS.includes('5.41') ? false : 'the tables do not know solver 5.41 yet' }, () => {
  let count = 0; const names = new Set(), stage = { mode: 'practice', seats: 6, stackBB: 30, ante: 'big', stage: { prizes: [30, 20, 14.5, 11, 8.25, 6.25, 5, 5], others: [{ players: 12, stackBB: 30 }, { players: 3, stackBB: 8.5 }] } }
  for (const [i, config] of [...GAMES, stage].entries()) for (const { hand, lines } of hands({ config: { ...config, solver: '5.41', you: true }, seed: 700 + i, hands: 30 })) lines.forEach((line, step) => {
    const [id, roll, seed] = line.split(' ').slice(2, 5).map(Number); assert.equal(spot.question(spot.fromHand(hand, step), { id, roll, seed, effort: 2, adapt: { z: 1.5, least: 12 }, seen: hand.seen }).wire, line, JSON.stringify(config) + ', hand ' + hand.hand + ', step ' + step)
    count++; for (const name of line.match(/[a-z]+/g)) names.add(name)
  })
  assert.ok(count >= 3000, count + ' decisions'); assert.deepEqual([...names].sort(), ['adapt', 'field', 'hand', 'prizes', 'seen'])
})

const BASE = { kind: 'cash', sb: 50, bb: 100, ante: 0, anteType: 'none', straddle: 0, rakePercent: 5, rakeCapBB: 3, prizes: null, others: null, dealer: 0, stacks: [10000, 10000, 10000, 0, 0, 0, 0, 0], hero: 1, cards: 'AhKd', board: '7c8h9sTd',
  actions: [{ type: 'raise', amount: 250 }, { type: 'call' }, { type: 'call' }, { type: 'check' }, { type: 'check' }, { type: 'raise', amount: 300 }, { type: 'call' }, { type: 'fold' }], ranges: {}, styles: {} }
const refuses = (change, pattern, code = 'bad-situation') => assert.throws(() => spot.play({ ...BASE, ...change }), (e) => { assert.equal(e.name, 'UserError'); assert.equal(e.code, code); assert.match(e.message, pattern); return true })

test('a situation is played step by step and told in words', () => {
  const p = spot.play(BASE)
  assert.equal(p.words, 'Turn 7♣ 8♥ 9♠ 10♦: SB has to act against BTN, pot 13.5 BB, nothing to call'); assert.deepEqual(p.legal, { canCheck: true, callAmount: 0, canRaise: true, minRaiseTo: 100, maxRaiseTo: 9450 })
  assert.deepEqual(p.history.map((x) => x.words), ['BTN raises to 2.5 BB', 'SB calls 2.0 BB', 'BB calls 1.5 BB', 'SB checks', 'BB checks', 'BTN bets 3.0 BB', 'SB calls 3.0 BB', 'BB folds']); assert.deepEqual(p.history[5], { step: 5, seat: 0, position: 'BTN', street: 'flop', type: 'raise', amount: 300, pot: 750, toCall: 0, paid: 300, allIn: false, words: 'BTN bets 3.0 BB' })
  // whoever puts in the last chip is all-in, with a bet, a raise or a call; before the flop also when a blind is in already
  const last = spot.play({ ...BASE, stacks: [2000, 1000, 10000], actions: [{ type: 'raise', amount: 250 }, { type: 'raise', amount: 1000 }, { type: 'call' }, { type: 'raise', amount: 2000 }] }).history, call = spot.play({ ...BASE, stacks: [10000, 1000, 600], actions: [{ type: 'raise', amount: 300 }, { type: 'call' }, { type: 'raise', amount: 600 }, { type: 'raise', amount: 1200 }, { type: 'call' }] }).history, bet = spot.play({ ...BASE, stacks: [1000, 1000, 1000], actions: [{ type: 'call' }, { type: 'call' }, { type: 'check' }, { type: 'raise', amount: 900 }] }).history
  assert.deepEqual([...last, ...call, ...bet].filter((x) => x.allIn).map((x) => x.words), ['SB goes all-in to 10.0 BB', 'BTN goes all-in to 20.0 BB', 'BB goes all-in to 6.0 BB', 'SB calls all-in with 7.0 BB', 'SB goes all-in to 9.0 BB']); assert.deepEqual([last[0], call[1], bet[0]].map((x) => x.allIn), [false, false, false])
  assert.deepEqual([p.status, p.actor, p.position, p.street, p.pot, p.toCall, p.missing, p.live, p.positions], ['betting', 1, 'SB', 'turn', 1350, 0, 0, [0, 1], { 0: 'BTN', 1: 'SB', 2: 'BB' }]); assert.deepEqual(p.board, [20, 26, 31, 33]); assert.deepEqual(p.cards, [50, 45])
  // cards that are still to come are asked for, and cards that are not on the table yet are not used
  const flop = spot.play({ ...BASE, board: '', actions: BASE.actions.slice(0, 3) }); assert.deepEqual([flop.status, flop.missing, flop.words, flop.actor, flop.legal, flop.view], ['awaiting-board', 3, 'The flop is missing: choose three cards.', -1, null, null])
  assert.equal(spot.play({ ...BASE, board: '7c8h9s' }).words, 'The turn is missing: choose one card.'); const early = spot.play({ ...BASE, board: '7c8h9sTdJc' }); assert.deepEqual(early.board, [20, 26, 31, 33]); assert.equal(spot.question({ ...BASE, board: '7c8h9sTdJc' }).wire, spot.question(BASE).wire)
  assert.equal(spot.play({ ...BASE, actions: [{ type: 'fold' }, { type: 'fold' }] }).words, 'The hand is over.'); assert.equal(spot.play({ ...BASE, actions: [], stacks: [10000, 10000, 10000, 10000] }).words, 'Before the flop: UTG has to act, 4 players in the hand, pot 1.5 BB, 1.0 BB to call')
  // a raise that nobody can match in full: all that can be matched is the cap
  assert.equal(spot.play({ ...BASE, stacks: [3000, 10000, 4000], actions: [{ type: 'call' }] }).cap, 4000); assert.equal(spot.play({ ...BASE, stacks: [3000, 10000, 4000], actions: [{ type: 'call' }] }).legal.maxRaiseTo, 10000)
})

test('the tidy form has everything, reads cards in several ways and stays the same when it is checked again', () => {
  const tidy = spot.check({ stacks: [2500, 2500], cards: 'ah, 10d', board: [0, 5, 10], actions: [{ type: 'call', amount: 0 }], ranges: { 1: '', 0: null } })
  assert.deepEqual(tidy, { kind: 'cash', sb: 50, bb: 100, ante: 0, anteType: 'none', straddle: 0, rakePercent: 0, rakeCapBB: 0, prizes: null, others: null, dealer: 0, stacks: [2500, 2500, 0, 0, 0, 0, 0, 0], hero: null, cards: 'AhTd', board: '2c3d4h', actions: [{ type: 'call', amount: 0 }], ranges: {}, styles: {} })
  assert.deepEqual(spot.check(tidy), tidy); assert.deepEqual(spot.check(JSON.parse(JSON.stringify(spot.check(BASE)))), spot.check(BASE)); assert.equal(spot.check({ ...BASE, ante: 25, anteType: undefined }).anteType, 'each')
  const before = JSON.stringify(BASE); spot.question(BASE, { seat: 1, against: { 0: 'wild' } }); assert.equal(JSON.stringify(BASE), before)
})

test('what cannot be is refused in words', () => {
  refuses({ stacks: [100] }, /two players/); refuses({ stacks: [100, 0, 50.5] }, /whole number of chips/); refuses({ stacks: [9e8, 9e8, 1] }, /a billion/); refuses({ dealer: 5 }, /dealer button/); refuses({ sb: 200 }, /blinds/); refuses({ bb: 2e7, sb: 1e7 }, /blinds/); refuses({ ante: 500, anteType: 'each' }, /ante/); refuses({ anteType: 'some' }, /ante/)
  refuses({ straddle: 150 }, /two big blinds/); refuses({ rakePercent: 80 }, /rake/); refuses({ kind: 'sit and go' }, /cash game or a tournament/); refuses({ hero: 6 }, /player who has chips/); refuses({ cards: 'Ah' }, /two cards/); refuses({ cards: 'AhXx' }, /"Xx" is not a card/); refuses({ cards: 'AhAh' }, /twice/); refuses({ cards: '7c2d' }, /twice/); refuses({ board: '7c8h' }, /board has three/)
  refuses({ prizes: [65, 35] }, /cash game has no prizes/); refuses({ kind: 'tournament', prizes: [35, 65] }, /first place first/); refuses({ kind: 'tournament', prizes: [80, 40] }, /more than 100/); refuses({ kind: 'tournament', prizes: new Array(301).fill(0.1) }, /at most 300 prizes/); refuses({ kind: 'tournament', prizes: [] }, /prizes/); refuses({ kind: 'tournament', others: [{ players: 3, stackBB: 20 }] }, /only when there are prizes/); refuses({ kind: 'tournament', prizes: [65, 35], others: [{ players: 0, stackBB: 20 }] }, /other tables/)
  refuses({ actions: [{ type: 'raise', amount: 150 }] }, /Action 1 is not possible: BTN can raise to between 2\.0 BB and 100\.0 BB here, not to 1\.5 BB/); refuses({ actions: [{ type: 'check' }] }, /BTN cannot check/); refuses({ actions: [{ type: 'raise', amount: 250 }, { type: 'call' }, { type: 'call' }, { type: 'fold' }] }, /Action 4 .*SB has nothing to fold to/)
  refuses({ actions: [{ type: 'fold' }, { type: 'fold' }, { type: 'fold' }] }, /Action 3 comes after the end of the hand/); refuses({ board: '', actions: BASE.actions.slice(0, 4) }, /The flop is missing: action 4 comes after it/); refuses({ actions: [{ type: 'bet', amount: 5 }] }, /Action 1 .* could not be read/); refuses({ actions: 'all' }, /could not be read/)
  refuses({ ranges: { 7: 'AA' } }, /could not be read/); refuses({ styles: { 0: 'crazy' } }, /no way of playing called "crazy"/); refuses({ ranges: { 0: 'AA' }, styles: { 2: 'wild' } }, /cannot use both/); for (const s of [null, 5, [], 'x']) assert.throws(() => spot.check(s), /no situation/)
  // things that belong to the question
  const asks = (change, o, pattern, code) => assert.throws(() => spot.question({ ...BASE, ...change }, o), (e) => { assert.equal(e.name, 'UserError'); assert.match(e.message, pattern); if (code) assert.equal(e.code, code); return true })
  asks({ hero: 0 }, {}, /turn of SB here, not of BTN/, 'not-your-turn'); asks({ cards: null }, {}, /cards of SB are missing/, 'needs-cards'); asks({ board: '7c8h9s' }, {}, /turn is missing/, 'needs-board'); asks({ actions: [{ type: 'fold' }, { type: 'fold' }] }, {}, /over/, 'hand-over'); asks({}, { version: '5.38' }, /versions/); asks({}, { version: '5.39', want: 'node' }, /no strategy/)
  asks({ styles: { 1: 'wild' } }, {}, /only for the other players/); asks({ stacks: [9000000, 10000, 10000], sb: 50 }, { version: '5.39' }, /8,000,000/)
  asks({ ranges: { 2: 'AA' } }, {}, /BB has folded/, 'folded'); asks({ ranges: { 1: 'AA' } }, {}, /only for the other players/, 'own-range'); asks({ ranges: { 0: 'XX' } }, {}, /"XX" is not a hand/, 'bad-range'); asks({ ranges: { 0: 'AA:0' } }, {}, /hands you gave BTN are empty/)
  assert.doesNotThrow(() => spot.question({ ...BASE, cards: null }, { want: 'node' }))
})

test('a hand gives only what the player could know, and names what is missing', () => {
  const { hand } = hands({ config: { mode: 'cash', seats: 4, stackBB: 40, ante: 'none' }, seed: 5, hands: 12, style: 'sticky' }).find((x) => x.hand.actions.some((a) => a.street === 'turn')), step = hand.actions.findIndex((a) => a.street === 'turn'), who = hand.actions[step].seat
  const s = spot.fromHand(hand, step), text = JSON.stringify(s); assert.equal(s.hero, who); assert.equal(s.board.length, 8); assert.equal(s.actions.length, step); assert.equal(s.cards, hand.players.find((p) => p.seat === who).cards.map(spot.nameOf).join(''))
  for (const p of hand.players) if (p.seat !== who) for (const c of p.cards) assert.ok(!text.includes(spot.nameOf(c)))
  assert.ok(!text.includes(spot.nameOf(hand.board[4] ?? 99) || 'none')); assert.equal(spot.fromHand(hand, 0).board, '')
  const other = hand.players.find((p) => p.seat !== who).seat; assert.equal(spot.fromHand(hand, step, other).hero, other); assert.throws(() => spot.question(spot.fromHand(hand, step, other)), /turn of/)
  const foreign = { ...hand, players: hand.players.map((p) => ({ ...p, cards: null })) }; assert.equal(spot.fromHand(foreign, step).cards, null); assert.throws(() => spot.question(spot.fromHand(foreign, step)), /cards of .* are missing/); assert.doesNotThrow(() => spot.question(spot.fromHand(foreign, step), { want: 'node' }))
  assert.throws(() => spot.fromHand({ ...hand, players: hand.players.map(({ before, ...p }) => p) }, 0), /chips of the players are missing/); assert.throws(() => spot.fromHand(hand, 999), /no such step/)
  // the situation after the last action: the hand is over, or it goes on where the record ends
  assert.ok(['over', 'awaiting-board'].includes(spot.play(spot.fromHand(hand, hand.actions.length)).status))
})

test('prizes, other tables and what is known about the others stand in the question as each version wants them', () => {
  const stage = { ...BASE, kind: 'tournament', prizes: [50.5, 29.25, 20.25], others: [{ players: 12, stackBB: 30.5 }, { players: 3, stackBB: 8 }] }, seen = { 0: nobody(4), 1: nobody(5), 2: nobody(6) }
  const ask = (s, o) => { const q = spot.question(s, o); return { ...q, sections: o?.version === '5.39' ? null : read(q).sections, numbers: q.wire.split(' ').map(Number) } }, plain = ask(BASE).sections
  assert.deepEqual(Object.keys(plain), ['hand', 'effort']); assert.deepEqual(plain.effort, [[3]]); const s = ask(stage, { effort: 4, also: [300, 100, 700], adapt: { z: 1.96, least: 30 }, seen, against: { 0: 'shoves' } }).sections
  assert.deepEqual([s.prizes, s.field, s.adapt, s.also, s.effort, s.against], [[[5050, 2925, 2025]], [[3050, 12, 800, 3]], [[1, 196, 30]], [[300, 100, 700]], [[4]], [[0, 5]]]); assert.deepEqual(s.seen.map((x) => [x[0], x.length, x[1]]), [[0, 142, 4000], [2, 142, 6000]], 'never of the one who acts')
  const range = ask(BASE, { against: { 0: 'AA, KK:0.25' } }).sections.range; assert.equal(range.length, 1); assert.equal(range[0].length, 1327); assert.equal(range[0].slice(1).reduce((a, b) => a + b), 6 * 1000 + 6 * 250)
  // when the winner takes everything, a chip is always worth the same: chips are counted, and big blinds shown
  for (const prizes of [[100], [100, 0, 0]]) { assert.equal(ask({ ...stage, prizes }).sections.prizes, undefined); assert.equal(ask({ ...stage, prizes }).sections.field, undefined); assert.equal(spot.play({ ...stage, prizes }).prizes, null) }
  // the older versions know prizes of one table only, in eight whole numbers; with other tables they count chips, and that is said
  const eight = (o, version) => version === '5.40' ? ask(o, { version }).numbers.slice(27, 35) : ask(o, { version }).numbers.slice(-40, -32); for (const version of ['5.40', '5.39']) { assert.deepEqual(eight({ ...stage, others: null }, version), [5050, 2925, 2025, 0, 0, 0, 0, 0]); assert.deepEqual(eight(stage, version), new Array(8).fill(0)); assert.match(ask(stage, { version }).missing.join(), /does not know other tables/); assert.equal(ask({ ...stage, others: null }, { version }).missing.some((x) => /other tables/.test(x)), false) }
  assert.deepEqual(['AA', 'wild'].map((x) => ask(BASE, { version: '5.40', against: { 0: x } }).missing), [['5.40 does not use the hands you gave the others.'], ['5.40 does not know how the others play.']]); assert.deepEqual(ask(BASE).missing, [])
  // a size of ours is asked from 5.39 as the smallest raise, and is not one of its own choices
  const old = ask(BASE, { version: '5.39', also: [300] }); assert.equal(old.numbers[4], 300); assert.equal(ask(BASE, { version: '5.39' }).numbers[4], 100); assert.equal(ask(BASE, { version: '5.39', also: [1] }).numbers[4], 100)
})

test('prizes and players at other tables can be text, as a user writes them; what is no number is refused and never guessed', () => {
  const paid = (prizes, others) => { const s = spot.check({ ...BASE, kind: 'tournament', prizes, others }); return [s.prizes, s.others] }, of = (...list) => list.map(([players, stackBB]) => ({ players, stackBB })), bad = (prizes, others, pattern) => refuses({ kind: 'tournament', prizes, others }, pattern)
  for (const text of ['50, 30, 20', '50,30,20', ' 50 30 20 ', '50%; 30%; 20%', '50 %, 30 %, 20 %', '50\n30\n20', '50,, 30, 20,']) assert.deepEqual(paid(text), [[50, 30, 20], null], text); assert.deepEqual(paid('28; 17; 5,5'), [[28, 17, 5.5], null], 'between semicolons a comma is a decimal point'); assert.deepEqual(paid('28, 17, 5.5, .5'), [[28, 17, 5.5, 0.5], null]); assert.deepEqual([paid(''), paid('  ', ' ')], [[null, null], [null, null]])
  assert.deepEqual(paid('60, 40', '12 x 25, 3 x 8.5')[1], of([12, 25], [3, 8.5])); for (const text of ['12x25,3x8.5', '12 X 25; 3 * 8,5', '12\u00d725 3 \u00d7 8.5']) assert.deepEqual(paid('60, 40', text)[1], of([12, 25], [3, 8.5]), text)
  for (const text of ['half', '50, x', '50, 30-20', '1e1', '50, Infinity', '-5', '50 30 2 0 1', '%', '0x10', '50' + ' '.repeat(10000)]) bad(text, '', /must be percent, the first place first/); for (const text of ['12', '12 x', 'x 25', '12 with 25', '12 x 25 x 3', '1.5 x 20', '3 x 8,5', '0 x 20', '12 x 25%x']) bad('60, 40', text, /for example 12 x 25/)
  // the same check for rake and prizes stands alone, for a hand that is filled in later
  assert.deepEqual(spot.money({ kind: 'cash', bb: 100, rakePercent: 5, rakeCapBB: 3 }), { rakePercent: 5, rakeCapBB: 3, prizes: null, others: null }); assert.throws(() => spot.money({ kind: 'cash', bb: 100, prizes: '60, 40' }), /cash game has no prizes/); assert.throws(() => spot.money({ kind: 'cash', bb: 100, rakePercent: 51 }), /between 0 and 50 percent/)
})

test('what a text does not say about its game goes along with the situation, and every version tells it', () => {
  const RAKE = 'The rake of this game is not known and was not counted.', PRIZES = 'Counted in chips, because the prizes are not known.', o = { play: 'r250 f c k r300 c k k r600 c' }, none = { rakePercent: null, rakeCapBB: null }, of = (h, step = 4) => spot.fromHand(story(h), step), told = (s, version) => spot.question(s, { version }).missing
  const cash = of({ ...o, rules: none }), chips = of({ ...o, kind: 'tournament' }); assert.deepEqual([cash.unknown, chips.unknown], [['rake'], ['prizes']]); assert.equal(cash.rakePercent, 0)
  for (const version of ['5.41', '5.40', '5.39']) { assert.equal(told(cash, version)[0], RAKE); assert.equal(told(chips, version)[0], PRIZES) } assert.deepEqual([told(cash), told(chips)], [[RAKE], [PRIZES]]); assert.deepEqual(spot.question(cash, { want: 'node' }).missing, [RAKE])
  // it changes nothing about the question, and it stays when somebody goes on from here
  const { unknown, ...bare } = cash; assert.equal(spot.question(cash).wire, spot.question(bare).wire); assert.deepEqual(told(bare), []); assert.deepEqual(spot.check(cash), cash); assert.deepEqual(told({ ...cash, actions: [...cash.actions, { type: 'raise', amount: 300 }], hero: 2, cards: '9c9d' }), [RAKE]); assert.deepEqual(told(spot.play({ ...cash, ranges: { 2: 'QQ+' } }).situation), [RAKE])
  // it is gone as soon as somebody fills it in, and nothing else can stand there
  for (const s of [{ ...cash, rakePercent: 5 }, { ...cash, kind: 'tournament' }, { ...chips, prizes: [60, 40] }, { ...chips, kind: 'cash' }, { ...cash, unknown: ['toString', 'prizes', 7] }, { ...cash, unknown: 'rake' }, { ...cash, unknown: { 0: 'rake' } }]) { assert.deepEqual(told(s), []); assert.equal('unknown' in spot.check(s), false) }
  // to a question of a training nobody has given prizes: that is something else than a text that does not know them
  assert.deepEqual([of({ ...o, kind: 'tournament', origin: 'training' }).unknown, told(of({ ...o, kind: 'tournament', origin: 'training' }))], [['chips'], ['Counted in chips, because no prizes are given.']]); assert.equal(of({ ...o, kind: 'tournament', origin: 'training', rules: { rakePercent: 0, prizes: [60, 40] } }).unknown, undefined)
  // who knows the game says so: the simulator, and a hand that was saved with its rules. There no prizes means that the first place gets everything
  for (const h of [{ ...o, rules: { rakePercent: 0 } }, { ...o, rules: { rakePercent: 5, rakeCapBB: 3 } }, { ...o, kind: 'tournament', origin: 'simulator' }, { ...o, kind: 'tournament', origin: 'you' }, { ...o, kind: 'tournament', rules: { ...none, prizes: [60, 40] } }]) assert.equal(of(h).unknown, undefined, JSON.stringify(h))
})
