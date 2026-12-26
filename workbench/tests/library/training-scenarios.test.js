'use strict'
// Scenarios: their form and check, the tables that are made from them, the names of a decision against a second way of finding them, the ready-made ones, a decision of a hand as a scenario, and those that the user keeps.
const test = require('node:test'), assert = require('node:assert/strict')
const { seen } = require('./training-helpers.js'), { games, story, Luck, library, Told } = require('./study-helpers.js'), S = require('../../app/service/library/scenarios.js'), spot = require('../../app/service/library/spot.js'), { LABELS } = require('../../app/engine/position-map.js')

const refuses = (run, code, pattern) => assert.throws(run, (e) => { assert.equal(e.name, 'UserError', e.stack); assert.equal(e.code, code, e.message); assert.match(e.message, pattern); assert.match(e.message, /^[A-Z"].*\.$/); return true })
const ODD = { toString: 1 }      // from a request: it cannot be turned into a number or a text, so whatever tries that makes an error
const luck = (seed) => { const l = new Luck(seed); return () => l.next() }
/** What study.here() gives, as far as seen() looks at it. */
const hereOf = (p) => ({ street: p.street, actor: p.actor, position: p.position, bb: p.bb, pot: p.pot, toCall: p.toCall, board: p.board, cards: p.cards, history: p.history, players: p.ledger.p.map((x, seat) => ({ seat, position: p.positions[seat] ?? null, stack: x.stack, bet: x.bet, folded: p.ledger.displayFolded(seat) })).filter((x) => x.position) })

test('what is missing in a scenario gets the usual value, and one word is as good as a list', () => {
  assert.deepEqual(S.check({}), { name: '', text: '', kind: 'cash', situation: { sb: 50, bb: 100, ante: 0, anteType: 'none', straddle: 0, rakePercent: 0, rakeCapBB: 0, prizes: null, others: null, players: 6, depthBB: [100, 100], mixed: false, stacksBB: null }, position: 'any', street: 'any', filters: {}, styles: null, difficulty: 'all' })
  const x = S.check({ name: '  My\n  river ', text: ' a  b ', kind: 'tournament', situation: { ante: 100, prizes: [50, 30, 20], others: [{ players: 3, stackBB: 12 }], players: 3, depthBB: 20 }, position: 'BTN', street: ['river', 'flop'], filters: { facing: 'bet', pot: ['3bet', 'raised'], left: [], cards: null, suits: 'any' }, styles: { BB: 'wild', SB: null }, difficulty: 'close' })
  assert.deepEqual([x.name, x.text, x.kind, x.position, x.street, x.filters, x.styles, x.difficulty], ['My river', 'a b', 'tournament', ['BTN'], ['flop', 'river'], { facing: ['bet'], pot: ['raised', '3bet'] }, { BB: 'wild' }, 'close'])
  assert.deepEqual([x.situation.anteType, x.situation.prizes, x.situation.others, x.situation.depthBB], ['each', [50, 30, 20], [{ players: 3, stackBB: 12 }], [20, 20]])
  assert.deepEqual(S.check(x), x, 'a tidy scenario stays as it is'); const typed = S.check({ kind: 'tournament', situation: { prizes: '50, 30, 20', others: '3 x 12' } }); assert.deepEqual([typed.situation.prizes, typed.situation.others], [x.situation.prizes, x.situation.others], 'as the form sends them'); assert.deepEqual([S.check({ kind: 'tournament', situation: { prizes: '', others: '' } }).situation].map((y) => [y.prizes, y.others]), [[null, null]])
  assert.deepEqual([S.check({ position: LABELS[6], street: ['preflop', 'flop', 'turn', 'river'], filters: { left: ['2', '3', '4', '5+'] }, styles: { all: 'learned' } })].map((y) => [y.position, y.street, y.filters, y.styles]), [['any', 'any', {}, null]], 'everything is the same as any')
  assert.equal(S.check({ situation: { stacksBB: [10, 20.5, 30] } }).situation.players, 3); assert.deepEqual(S.check({ situation: null, filters: null, styles: null, position: null }), S.check({}), 'nothing is as good as not there')
})

test('what cannot be is refused with a sentence that says what to change', () => {
  for (const [x, code, pattern] of [
    [null, 'bad-scenario', /no scenario/], [[], 'bad-scenario', /no scenario/], [{ filters: 'x' }, 'bad-scenario', /no scenario/], [{ kind: 'x' }, 'bad-situation', /cash game or a tournament/], [{ situation: { players: 1 } }, 'bad-scenario', /2 to 8 players/], [{ situation: { players: 9 } }, 'bad-scenario', /2 to 8 players/],
    [{ situation: { depthBB: [20, 10] } }, 'bad-scenario', /smaller number first/], [{ situation: { depthBB: 0.5 } }, 'bad-scenario', /between 1 and 1,000/], [{ situation: { depthBB: [1, 2, 3] } }, 'bad-scenario', /between 1/], [{ situation: { stacksBB: [100] } }, 'bad-scenario', /first the dealer/], [{ situation: { stacksBB: [100, 'x'] } }, 'bad-scenario', /first the dealer/],
    [{ situation: { bb: 0 } }, 'bad-situation', /blinds/], [{ situation: { ante: -1 } }, 'bad-situation', /ante/], [{ situation: { prizes: [50, 50] } }, 'bad-situation', /no prizes/], [{ kind: 'tournament', situation: { prizes: [10, 90] } }, 'bad-situation', /prizes/], [{ situation: { rakePercent: 80 } }, 'bad-situation', /rake/],
    [{ situation: { players: 3 }, position: 'UTG' }, 'bad-scenario', /"UTG" cannot be chosen for the position\. Possible is: BTN, SB, BB\./], [{ street: 'fifth' }, 'bad-scenario', /"fifth"/], [{ filters: { pot: ['raised', 'x'] } }, 'bad-scenario', /"x" cannot be chosen for kind of pot/], [{ filters: { colour: 'red' } }, 'bad-request', /did not understand/],
    [{ styles: { one: 'nice' } }, 'bad-scenario', /"nice"/], [{ styles: { one: 5 } }, 'bad-scenario', /"5"/], [{ styles: { MP: 'wild' } }, 'bad-scenario', /With 6 players nobody sits at "MP"/], [{ styles: { one: 'wild', BB: 'calls' } }, 'bad-scenario', /Choose one of these/], [{ difficulty: 'hard' }, 'bad-request', /understand/], [{ difficulty: 'constructor' }, 'bad-request', /understand/], [{ situation: { mixed: 1 } }, 'bad-request', /understand/],
    // what cannot be turned into a number or a word
    [{ situation: { bb: ODD } }, 'bad-situation', /^The blinds must be whole numbers of chips/], [{ situation: { bb: [ODD] } }, 'bad-situation', /^The blinds/], [{ situation: { sb: ODD } }, 'bad-situation', /^The blinds/], [{ position: ODD }, 'bad-scenario', /^This cannot be chosen for the position/], [{ street: [ODD] }, 'bad-scenario', /^This cannot be chosen for the street/], [{ filters: { pot: ODD } }, 'bad-scenario', /^This cannot be chosen for kind of pot/], [{ styles: { one: ODD } }, 'bad-request', /understand/],
    [{ name: 'x'.repeat(81) }, 'bad-scenario', /80 letters/], [{ street: 'preflop', filters: { suits: 'one' } }, 'bad-scenario', /never come together/], [{ street: 'flop', filters: { pot: 'unopened' } }, 'bad-scenario', /never come together/], [{ street: 'river', filters: { draw: 'flush' } }, 'bad-scenario', /never come together/],
    [{ street: 'preflop', filters: { role: 'raiser' } }, 'bad-scenario', /never come together/], [{ position: 'BB', filters: { pot: 'unopened' } }, 'bad-scenario', /never the first one/], [{ position: ['CO', 'BTN'], filters: { before: 'defence' } }, 'bad-scenario', /only the blinds/],
    [{ position: 'BB', styles: { BB: 'calls' } }, 'bad-scenario', /not for your own position/], [{ situation: { players: 4 }, filters: { left: '5+' } }, 'bad-scenario', /With 4 players there are never so many/], [{ situation: { stacksBB: [10, 20] }, filters: { left: ['3', '4'] } }, 'bad-scenario', /With 2 players/],
  ]) refuses(() => S.check(x), code, pattern)
})

test('every table has the user at seat 0 and at the wanted position, whatever the number of players', () => {
  for (let n = 2; n <= 8; n++) for (const position of LABELS[n]) {
    const x = S.check({ situation: { players: n }, position, styles: { all: 'tight' } }), t = S.tableOf(x, luck(n)), p = spot.play(t.spot)
    assert.equal(p.positions[0], position); assert.equal(t.position, position); assert.equal(t.seat, 0); assert.equal(p.situation.hero, 0); assert.equal(Object.keys(p.positions).length, n); assert.equal(p.positions[t.spot.dealer], n === 2 ? 'BTN/SB' : 'BTN')
    assert.deepEqual(t.spot.stacks, Array.from({ length: 8 }, (_, i) => i < n ? 10000 : 0)); assert.deepEqual(t.spot.styles, Object.fromEntries(Array.from({ length: n - 1 }, (_, i) => [i + 1, 'tight'])))
    const at = S.tableOf({ ...x, styles: { [LABELS[n][0]]: 'wild', [LABELS[n][1]]: 'calls' } }, luck(1)), play = spot.play(at.spot); for (const [seat, style] of Object.entries(at.spot.styles)) assert.equal(play.positions[seat], LABELS[n][style === 'wild' ? 0 : 1])
    assert.equal(Object.keys(at.spot.styles).length, LABELS[n].slice(0, 2).includes(position) ? 1 : 2, 'the user has no style')
  }
  const exact = S.check({ situation: { stacksBB: [10, 20, 30, 40.55], bb: 200, sb: 100 } }); for (const position of LABELS[4]) { const { spot: s } = S.tableOf({ ...exact, position: [position] }, luck(3)), at = spot.play(s).positions, of = (name) => s.stacks[Object.entries(at).find(([, x]) => x === name)[0]]; assert.deepEqual(['BTN', 'SB', 'BB', 'UTG'].map(of), [2000, 4000, 6000, 8110]) }
})

test('a tournament without prizes counts chips, and every question that comes from it says so', () => {
  const told = (x) => spot.untold(spot.play(S.tableOf(S.check(x), luck(5)).spot).situation), CHIPS = ['Counted in chips, because no prizes are given.']
  assert.deepEqual(told({ kind: 'tournament' }), CHIPS); assert.deepEqual(told({ kind: 'cash' }), []); assert.deepEqual(told({ kind: 'tournament', situation: { prizes: [65, 35] } }), []); assert.deepEqual(told({ kind: 'tournament', situation: { prizes: '65, 35', others: '4 x 30' } }), [])
  assert.deepEqual(S.READY.filter((x) => x.kind === 'tournament' && !x.situation.prizes).map(told).flat(), Array(S.READY.filter((x) => x.kind === 'tournament' && !x.situation.prizes).length).fill(CHIPS[0]))
})

test('positions, streets and depths come evenly; one style sits at another seat each time', () => {
  const draw = luck(5), x = S.check({ situation: { depthBB: [5, 80] }, styles: { one: 'wild' } }), all = Array.from({ length: 6000 }, () => S.tableOf(x, draw)), share = (of) => { const n = {}; for (const t of all) n[of(t)] = (n[of(t)] || 0) + 1 / all.length; return n }, even = (of, k) => { const n = share(of); assert.equal(Object.keys(n).length, k); for (const v of Object.values(n)) assert.ok(Math.abs(v - 1 / k) < 0.03, JSON.stringify(n)) }
  even((t) => t.position, 6); even((t) => t.street, 4); even((t) => Object.keys(t.spot.styles).join(), 5); assert.ok(all.every((t) => Object.values(t.spot.styles).join() === 'wild'))
  const deep = all.map((t) => t.spot.stacks[0] / 100); assert.ok(deep.every((d) => d >= 5 && d <= 80 && Number.isInteger(d < 10 ? Math.round(d * 1000) / 100 : d * 2)), 'easy numbers'); assert.ok(Math.abs(deep.filter((d) => d < 20).length / deep.length - 0.5) < 0.03, 'as often below the middle as above it')
  assert.ok(all.every((t) => new Set(t.spot.stacks.slice(0, 6)).size === 1)); const mixed = Array.from({ length: 200 }, () => S.tableOf({ ...x, situation: { ...x.situation, mixed: true } }, draw)); assert.ok(mixed.every((t) => new Set(t.spot.stacks.slice(0, 6)).size > 1 && t.spot.stacks.slice(0, 6).every((s) => s >= 500 && s <= 8000)))
  // nobody looks where nothing can be
  for (const styles of [{ BB: 'calls' }, { one: 'calls' }, { BB: 'calls', SB: 'wild' }]) assert.equal(S.placesOf(S.check({ styles })).positions.length, styles.BB && !styles.SB ? 5 : 6)
  const places = (y) => { const c = S.check(y), l = luck(9); return [...new Set(Array.from({ length: 300 }, () => { const t = S.tableOf(c, l); return t.street + ' ' + t.position }))].sort() }
  assert.deepEqual(places({ situation: { players: 3 }, filters: { pot: 'unopened' } }), ['preflop BTN', 'preflop SB']); assert.deepEqual(places({ situation: { players: 3 }, street: 'preflop', filters: { before: 'defence' } }), ['preflop BB', 'preflop SB'])
  assert.deepEqual(places({ situation: { players: 2 }, filters: { hand: 'top-pair', draw: 'flush' } }), ['flop BB', 'flop BTN/SB', 'turn BB', 'turn BTN/SB']); assert.deepEqual(places({ situation: { players: 2 }, filters: { facing: 'overbet' } }), ['flop BB', 'flop BTN/SB', 'river BB', 'river BTN/SB', 'turn BB', 'turn BTN/SB'])
})

test('the names of a decision: thousands of decisions of played hands, found in two ways', () => {
  const count = {}; let n = 0
  for (const { hand } of games('5.40', 60, 3)) for (let step = 0; step < hand.actions.length; step++) {
    const p = spot.play(spot.fromHand(hand, step)), facts = S.factsOf(p), other = seen(hereOf(p)); n++
    for (const [name, values] of Object.entries(other)) { const mine = [].concat(facts[name]).filter((x) => x !== null); assert.deepEqual(mine.sort(), values.slice().sort(), name + ' ' + p.words + ' ' + p.history.map((h) => h.words).join(', ')); for (const v of values) count[name + ':' + v] = (count[name + ':' + v] || 0) + 1 }
    assert.equal(facts.kind, hand.kind); assert.equal(facts.position, hand.actions[step].position); assert.equal(facts.street, hand.actions[step].street)
    // the solver is asked for as many raises as the kind of pot has, and for no more than the chosen kinds need
    const raises = p.history.filter((h) => h.street === 'preflop' && h.type === 'raise').length, [least, most] = S.raisesOf({ pot: [facts.pot] }), both = S.raisesOf({ pot: ['3bet', facts.pot] })
    assert.ok(raises >= least && raises <= most && (facts.pot === '5bet' || least === most), facts.pot + ' ' + raises); assert.deepEqual(both, [Math.min(2, least), Math.max(2, most)]); assert.equal(S.raisesOf({ left: ['2'] }), null)
    // a filter with one of its names lets it through, one with only other names does not
    for (const [name, , values] of S.FILTERS) { const fit = other[name], rest = values.map(([v]) => v).filter((v) => !fit.includes(v)); for (const v of fit) assert.equal(S.fits({ [name]: [v, rest[0]] }, facts), true); assert.equal(S.fits({ [name]: rest }, facts), false) }
  }
  assert.ok(n > 3000, String(n)); const all = S.FILTERS.flatMap(([name, , values]) => values.map(([v]) => name + ':' + v)), missing = all.filter((x) => !count[x]); assert.deepEqual(missing.filter((x) => !['hand:four', 'hand:full-house'].includes(x)), [], 'every name was there')
})

test('the names of a decision, some by hand', () => {
  const at = (o, step) => { const h = story(o), s = spot.fromHand(h, step ?? h.actions.length - 1); return S.factsOf(spot.play(s)) }, six = { stacks: [10000, 10000, 10000, 10000, 10000, 10000] }
  // seats 0 BTN, 1 SB, 2 BB, 3 UTG, 4 HJ, 5 CO
  const has = (facts, want) => { for (const [k, v] of Object.entries(want)) assert.deepEqual(facts[k], v, k) }
  has(at({ ...six, play: 'f f f r250 f f', cards: { 0: 'AhKd' } }, 3), { pot: 'unopened', before: [], role: 'first', facing: ['nothing'], left: '3', stack: '80-150', cards: 'high', hand: null, draw: [] })
  has(at({ ...six, play: 'r250 c f f c c', cards: { 2: '7h6h' } }, 5), { pot: 'raised', before: ['squeeze', 'defence'], role: 'first', facing: ['raise'], left: '4', position: 'BB', cards: 'connectors' })
  has(at({ ...six, play: 'c c f f c r500', cards: { 2: '2h2d' } }, 5), { pot: 'limped', before: ['isolation'], role: 'first', facing: ['nothing'], cards: 'small-pair' })
  has(at({ ...six, play: 'r250 c f r1100 f f f', cards: { 3: '9h9d' } }, 6), { pot: '3bet', before: ['squeeze'], role: 'raised', facing: ['raise'], left: '3' })
  has(at({ ...six, play: 'c f f r400 f f f', cards: { 3: 'AcTc' } }, 6), { pot: 'raised', before: ['isolation'], role: 'called', facing: ['raise'], cards: 'high-suited' })
  // BTN raises, BB calls: the flop is 7c 8h 9s
  has(at({ ...six, play: 'f f f r250 f c k r300 c', cards: { 0: 'AhKd', 2: '9h8d' } }, 7), { pot: 'raised', before: [], role: 'raiser', facing: ['nothing'], left: '2', suits: 'three', high: 'low', form: ['connected'], hand: 'nothing', draw: ['none'] })
  has(at({ ...six, play: 'f f f r250 f c k r300 c', cards: { 0: 'AhKd', 2: '9h8d' } }, 8), { pot: 'raised', before: ['defence'], role: 'caller', facing: ['bet'], hand: 'two-pair', draw: ['none'] })
  has(at({ ...six, play: 'f f f r250 f c k r551 c', cards: { 2: 'Jh9d' } }, 8), { facing: ['bet', 'overbet'], hand: 'top-pair', draw: ['gutshot'] }); has(at({ ...six, play: 'f f f r250 f c k r550 c', cards: { 2: 'TcJc' } }, 8), { facing: ['bet'], hand: 'straight' })
  has(at({ ...six, play: 'f f f r250 f c r300 r1000 r9750 c', cards: { 0: 'AhKd' } }, 9), { facing: ['all-in', 'overbet'], role: 'raiser' }); has(at({ ...six, play: 'f f f r250 f c r300 r1000 r2000 c', cards: { 0: 'AhKd' } }, 9), { facing: ['raise'] })
  // who has only 5 BB left has to answer 5 BB, not 97.5: less than the pot of 11 BB
  has(at({ ...six, stacks: [10000, 10000, 1000, 10000, 10000, 10000], play: 'f f f r500 f c k r9500 c', cards: { 2: 'Jh9d' } }, 8), { facing: ['all-in'], stack: '10-20' })
})

test('the ready-made scenarios: all that were promised, for both kinds of game, in plain words', () => {
  const ids = S.READY.map((x) => x.id.replace('ready-', '')); assert.ok(ids.length >= 12); assert.equal(new Set(S.READY.map((x) => x.id)).size, ids.length); assert.equal(new Set(S.READY.map((x) => x.name.toLowerCase())).size, ids.length)
  for (const topic of ['opening', 'blind-defence', '3-bets', '4-bets', 'squeeze', 'isolation', 'short-stack', 'bubble', 'final-table', 'continuation-bet', 'river-bet', 'overbets', 'multiway', 'wild-player', 'caller']) assert.ok(ids.includes(topic), topic)
  for (const kind of ['cash', 'tournament']) assert.ok(S.READY.filter((x) => x.kind === kind).length >= 5, kind)
  for (const { id, ready, ...x } of S.READY) { assert.ok(ready && x.name && x.text.length > 30 && /[.?]$/.test(x.text), id); assert.deepEqual(S.check(x), x, id); if (x.kind === 'cash') assert.equal(x.situation.prizes, null) }
  const names = [...S.READY.flatMap((x) => [x.name, x.text]), ...S.FILTERS.flatMap(([, name, values]) => [name, ...values.map(([, y]) => y)]), ...S.STYLES.map(([, y]) => y)].join('\n'); assert.doesNotMatch(names, /\b(GTO|optimal|perfect|unbeatable|AI|artificial|machine learning|equity|EV|ICM|OOP|IP|villain|hero|vs)\b/i)
  const choices = S.CHOICES; assert.deepEqual(choices.filters.map((f) => f.id), S.FILTERS.map(([id]) => id)); assert.ok(choices.filters.every((f) => f.values.length > 1 && f.values.every((v) => v.id && v.name))); assert.deepEqual(choices.styles.map((s) => s.id).sort(), Object.keys(spot.STYLES).sort(), 'every way of playing has a name')
})

test('a decision of a hand becomes a scenario: the same table and the same point of the hand', () => {
  const h = story({ stacks: [10000, 4000, 0, 6050, 0, 20000], dealer: 1, ante: 0, kind: 'tournament', rules: { prizes: [60, 40], others: [{ players: 2, stackBB: 15 }] }, cards: { 3: 'AhKd' }, play: 'r250 f c c r300 f r900 c' })
  const step = h.actions.findIndex((a) => a.street === 'flop' && a.type === 'raise') + 2, x = S.fromHand(h, step), a = h.actions[step]
  assert.deepEqual([x.kind, x.situation.prizes, x.situation.others, x.situation.stacksBB], ['tournament', [60, 40], [{ players: 2, stackBB: 15 }], [40, 60.5, 200, 100]]); assert.deepEqual([x.position, x.street, x.filters.left], [[a.position], ['flop'], ['2']]); assert.match(x.name, new RegExp('^Like ' + a.position + ' on the flop, '))
  const t = S.tableOf(x, luck(2)), p = spot.play(t.spot), q = spot.play(spot.fromHand(h, 0)); assert.deepEqual(Object.fromEntries(Object.entries(p.positions).map(([seat, name]) => [name, t.spot.stacks[seat]])), Object.fromEntries(Object.entries(q.positions).map(([seat, name]) => [name, q.situation.stacks[seat]])), 'everybody has the same chips at the same position')
  // every decision of many hands: the decision itself fits its scenario
  let n = 0; for (const { hand } of games('5.40', 6, 8)) for (let s = 0; s < hand.actions.length; s++) { const y = S.fromHand(hand, s), p = spot.play(spot.fromHand(hand, s)); assert.ok(S.fits(y.filters, S.factsOf(p))); assert.deepEqual([y.position === 'any' || y.position.includes(p.position), y.street], [true, [p.street]]); assert.equal(y.kind, p.situation.kind); n++ }
  assert.ok(n > 300, String(n))
  // what a text does not say about its game is not counted here either, and that stands with it
  const words = (o) => S.fromHand(story({ play: 'r250 f c k r300 c', ...o }), 4).text, usual = 'Situations like a decision of a hand in your library: the same table with other cards.'
  assert.deepEqual([{}, { rules: { rakePercent: null } }, { kind: 'tournament' }].map(words), [usual, usual + ' The rake of this game is not known and was not counted.', usual + ' Counted in chips, because the prizes are not known.'])
})

test('the scenarios of the user: kept, changed, by name, deleted; those of the app stay', async () => {
  const L = library(new Told(() => { throw new Error('no question') }), { hands: [story({ id: 'h1', play: 'r250 f c k r300 c' })] }), { routes, get: find, wanted } = S.create(L.ctx), get = () => routes['GET /api/library/scenarios'](), save = (scenario) => routes['POST /api/library/scenario/save']({ scenario }), remove = (id) => routes['POST /api/library/scenario/delete']({ id })
  assert.equal(get().scenarios.length, S.READY.length); assert.ok(get().choices.filters.length > 5)
  const one = save({ name: 'River', street: 'river' }), two = save({ name: 'Flop', street: 'flop', difficulty: 'close' }); assert.equal(one.replaced, false); assert.deepEqual(get().scenarios.slice(0, 3).map((x) => x.name), ['Flop', 'River', S.READY[0].name], 'by name, then those of the app'); assert.deepEqual(get().scenarios[1], one.scenario); assert.notEqual(one.scenario.id, two.scenario.id)
  const again = save({ name: ' river ', street: 'turn' }); assert.equal(again.replaced, true); assert.equal(again.scenario.id, one.scenario.id); const other = save({ ...two.scenario, name: 'New name' }); assert.deepEqual([other.replaced, other.scenario.id, other.scenario.name, other.scenario.difficulty], [true, two.scenario.id, 'New name', 'close']); assert.equal(get().scenarios.length, S.READY.length + 2)
  refuses(() => save({ ...two.scenario, name: 'RIVER' }), 'same-name', /has this name/); refuses(() => save({ name: S.READY[0].name.toUpperCase() }), 'ready-name', /of the app/); refuses(() => save({ street: 'flop' }), 'no-name', /name/); refuses(() => save(), 'bad-scenario', /no scenario/); refuses(() => save({ name: 'x', street: 'x' }), 'bad-scenario', /"x"/)
  // a training is started with the id of one of them, or with a scenario that is kept nowhere
  assert.deepEqual([find(one.scenario.id).street, find(S.READY[3].id), find('nobody'), find(5), find()], [['turn'], S.READY[3], null, null, null]); assert.deepEqual(wanted(one.scenario.id), { id: one.scenario.id, ...S.check(again.scenario) }); assert.equal(wanted(S.READY[3].id), S.READY[3])
  assert.deepEqual(wanted({ street: 'flop' }), S.check({ street: 'flop' })); refuses(() => wanted('nobody'), 'no-scenario', /not there any more/); refuses(() => wanted({ street: 'x' }), 'bad-scenario', /"x"/); for (const x of [undefined, null, 5, []]) refuses(() => wanted(x), 'bad-request', /understand/)
  // to change one of the app is to make one of one's own
  const mine = save({ ...S.READY[0], name: 'Mine' }); assert.notEqual(mine.scenario.id, S.READY[0].id); assert.equal(mine.scenario.ready, undefined); assert.equal(mine.replaced, false)
  refuses(() => remove(S.READY[0].id), 'ready', /belongs to the app/); assert.deepEqual([remove(one.scenario.id), remove(one.scenario.id), remove('nobody')], [{ deleted: 1 }, { deleted: 0 }, { deleted: 0 }]); refuses(() => remove(), 'bad-request', /understand/)
  const from = routes['POST /api/library/scenario/from']({ id: 'h1', step: 4 }).scenario; assert.deepEqual([from.position, from.street, from.filters], [['BTN'], ['flop'], { pot: ['raised'], facing: ['nothing'], left: ['2'], role: ['raiser'] }]); assert.equal(get().scenarios.length, S.READY.length + 2, 'nothing is saved by itself')
  refuses(() => routes['POST /api/library/scenario/from']({ id: 'x', step: 0 }), 'no-hand', /not in the library/); refuses(() => routes['POST /api/library/scenario/from']({ id: 'h1', step: 99 }), 'no-step', /no such step/); refuses(() => routes['POST /api/library/scenario/from']({}), 'bad-request', /understand/)
  await L.close()
})
