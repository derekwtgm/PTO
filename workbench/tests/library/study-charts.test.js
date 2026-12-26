'use strict'
// Charts before the flop and the strategy for all hands: numbers of hands, what happened before in words, the form for the page, and with the real solver a chart for every line of every menu.
const test = require('node:test'), assert = require('node:assert/strict')
const charts = require('../../app/service/library/charts.js'), spot = require('../../app/service/library/spot.js'), { LABELS } = require('../../app/engine/position-map.js')
const { needs, Real, Told, read, library, invented, refused, UserError } = require('./study-helpers.js')

const ALL = process.env.EMW_LONG === '1'
const says = (code, words) => (e) => { assert.ok(e instanceof UserError, String(e.stack)); assert.equal(e.code, code); assert.match(e.message, words); return true }
const wanted = (o) => { const w = charts.wanted(o), { steps, push } = charts.readLine(w.line, w.names); return { ...w, steps, push } }

test('starting hands and combinations have the numbers of the solver', () => {
  assert.equal(charts.COMBO.length, 1326); assert.equal(charts.SIZE.reduce((a, b) => a + b), 1326); assert.equal(new Set(Array.from({ length: 169 }, (_, c) => charts.handName(c))).size, 169)
  for (const [k, [x, y, c]] of charts.COMBO.entries()) { assert.equal(k, x * (x - 1) / 2 + y); assert.ok(x > y); const [a, b] = [x >> 2, y >> 2], s = (x & 3) === (y & 3); assert.equal(charts.handName(c), '23456789TJQKA'[a] + '23456789TJQKA'[b] + (a === b ? '' : s ? 's' : 'o')) }
  for (let c = 0; c < 169; c++) { const [x, y] = charts.cardsOf(c); assert.equal(charts.COMBO.find(([a, b]) => a === Math.max(x, y) && b === Math.min(x, y))[2], c); assert.equal(charts.COMBO.filter((k) => k[2] === c).length, charts.SIZE[c]) }
  assert.deepEqual([0, 168, 12 * 13 + 11, 11 * 13 + 12].map(charts.handName), ['22', 'AA', 'AKs', 'AKo'])
})

test('how much of a range is left, as a number, as 169 cells and by name', () => {
  const none = () => new Array(169).fill(0), aces = none(); aces[168] = 1000; aces[12 * 13 + 11] = 500
  assert.equal(charts.percent(aces, []), 0.7, 'eight hands of 1,326 count like nine equal ones'); assert.equal(charts.percent(new Array(169).fill(1000), []), 100); assert.equal(charts.percent(none(), []), 0)
  // one hand that is ten times as likely as all others: nearly every hand is still possible
  const wide = new Array(169).fill(100); wide[168] = 1000; assert.equal(charts.percent(wide, []), 74.8, '992 of 1,326')
  assert.deepEqual(charts.likely(aces, []), ['AA', 'AKs']); assert.equal(charts.cells(aces, [])[12 * 13 + 11], 50)
  aces[11 * 13 + 12] = 400; assert.deepEqual(charts.likely(aces, []), ['AA', 'AKs'], 'less than half as likely as the first one')
  assert.deepEqual(charts.likely(new Array(169).fill(1000), []), [], 'everything is possible: nothing to name')
  // after the flop: cards on the board are gone. The board has the ace of spades, so three combinations of aces are left
  const board = [51, 0, 5], after = charts.COMBO.map(([, , c]) => c === 168 ? 1000 : c === 0 ? 250 : 0)
  assert.equal(charts.cells(after, board)[168], 100); assert.equal(charts.cells(after, board)[0], 25); assert.equal(charts.percent(after, board), Math.round((3 + 3 * 0.25) ** 2 / (3 + 3 * 0.25 ** 2) / (49 * 48 / 2) * 1000) / 10); assert.deepEqual(charts.likely(after, board), ['AA'])
  assert.equal(charts.counts(1326, board).reduce((a, b) => a + b), 49 * 48 / 2)
})

const answer = (o = {}) => ({ version: '5.41', build: 'b', method: 'learned', gap: 0, unit: 'bb', ms: 1, choices: [{ type: 'fold', amount: 0 }, { type: 'call', amount: 0 }, { type: 'raise', amount: 4000 }], shares: [0, 1, 2].map((c) => Array.from({ length: 169 }, (_, h) => h % 3 === c ? 1000 : 0)), values: null, ranges: { 0: new Array(169).fill(1000), 1: new Array(169).fill(0) }, ...o })
const at = (o = {}) => ({ actor: 0, position: 'BTN', positions: ['BTN', 'BB'], street: 'preflop', pot: 150, bb: 100, board: [], legal: { canRaise: true, maxRaiseTo: 4000 }, ...o })

test('the form for the page: units, shares of all hands, hands that were never learned', () => {
  const only = new Array(169).fill(0); only[0] = 1000; only[1] = 500      // 22 folds, the next one (23o: twelve combinations, half as likely) calls
  const s = charts.strategy(answer({ ranges: { 0: only, 1: new Array(169).fill(1000) }, values: [new Array(169).fill(0), new Array(169).fill(250), new Array(169).fill(null)] }), at())
  assert.deepEqual(s.choices.map((c) => c.percent), [50, 50, 0]); assert.equal(s.values[1][5], 2.5); assert.equal(s.values[2][5], null); assert.equal(s.hands, 169); assert.equal(s.unlearned, 0); assert.deepEqual(s.players, [{ seat: 0, position: 'BTN', percent: 1.2 }, { seat: 1, position: 'BB', percent: 100 }])
  const shares = answer().shares.map((r) => r.map((x, h) => h < 10 ? -1 : x)), t = charts.strategy(answer({ shares, unit: 'prize', values: [0, 1, 2].map(() => new Array(169).fill(125)) }), at()); assert.equal(t.unlearned, 10); assert.equal(t.values[0][3], 1.25); assert.equal(t.evUnit, 'prize')
  const flop = charts.strategy(answer({ shares: [0, 1, 2].map((c) => charts.COMBO.map(([x, y]) => [51, 0, 5].includes(x) || [51, 0, 5].includes(y) ? -1 : c ? 0 : 1000)), ranges: { 0: new Array(1326).fill(1000) } }), at({ board: [51, 0, 5], street: 'flop' })); assert.equal(flop.unlearned, 0, 'hands with a card of the board are not missing'); assert.equal(flop.choices[0].percent, 100)
})

test('all-in or fold compares only these two', () => {
  const values = [new Array(169).fill(0), Array.from({ length: 169 }, (_, h) => h - 5), new Array(169).fill(-1)]
  const push = charts.pushOnly(answer({ values: [new Array(169).fill(0), new Array(169).fill(900), Array.from({ length: 169 }, (_, h) => h - 100)], noise: [0, 1, 2].map(() => new Array(169).fill(3)) }), at())
  assert.deepEqual(push.choices.map((c) => c.type), ['fold', 'raise']); assert.equal(push.shares[1].filter((x) => x === 1000).length, 68); assert.equal(push.shares[0][100], 1000); assert.equal(push.noise.length, 2); assert.equal(push.method, 'played')
  assert.throws(() => charts.pushOnly(answer({ values }), at({ legal: { canRaise: true, maxRaiseTo: 9000 } })), says('no-push', /fewer big blinds/)); assert.throws(() => charts.pushOnly(answer({ values }), at({ legal: { canRaise: false, maxRaiseTo: 0 } })), says('no-push', /nothing to raise/))
})

test('values of several runs: the mean, and how far it can be wrong', () => {
  const run = (x) => answer({ values: [[0, 0], [x, null], [2 * x, 5]], shares: [[1, 1], [1, 1], [1, 1]] }), m = charts.mean([run(10), run(20), run(30), run(40)])
  assert.deepEqual(m.values, [[0, 0], [25, null], [50, 5]]); assert.ok(Math.abs(m.noise[1][0] - Math.sqrt(500 / 3 / 4)) < 1e-9); assert.equal(m.noise[1][1], null); assert.equal(m.noise[2][1], 0); assert.equal(m.ms, 4); assert.equal(charts.mean([run(10)]).noise, null); assert.equal(charts.mean([answer(), answer()]).values, null)
})

test('what happened before is read from words and said in words', () => {
  const names = LABELS[6], read = (t) => charts.readLine(t, names)
  for (const [text, steps, words] of [
    ['nothing', [], ''], ['', [], ''], ['CO raise 2.5', [{ position: 'CO', type: 'raise', to: 2.5 }], 'CO raises to 2.5 BB'], ['co RAISES 3bb , btn calls', [{ position: 'CO', type: 'raise', to: 3 }, { position: 'BTN', type: 'call', to: null }], 'CO raises to 3 BB, BTN calls'],
    ['UTG limp, SB all-in', [{ position: 'UTG', type: 'call', to: null }, { position: 'SB', type: 'all-in', to: null }], 'UTG only calls the big blind, SB goes all-in'], ['CO raise, BTN raise, CO raise', ['CO', 'BTN', 'CO'].map((position) => ({ position, type: 'raise', to: null })), 'CO raises, BTN raises again, CO raises again'],
  ]) { const r = read(text); assert.deepEqual(r.steps, steps, text); assert.equal(r.push, false); assert.equal(charts.phrase(r.steps), words) }
  assert.equal(read('push').push, true); assert.deepEqual(read('CO raise 2, push'), { push: true, steps: [{ position: 'CO', type: 'raise', to: 2 }] })
  for (const [text, words] of [['MP raise', /"MP" does not sit at this table. These positions do: UTG, HJ, CO, BTN, SB, BB/], ['CO jump', /"CO jump" could not be read/], ['CO raise x', /could not be read/], ['CO raise -3', /could not be read/], ['CO', /could not be read/], ['CO raise 3 4', /could not be read/], [Array(50).fill('CO raise').join(), /too many actions/], ['x'.repeat(700), /for example/]]) assert.throws(() => read(text), says('bad-chart', words), text)
  assert.throws(() => charts.readLine(7, names), says('bad-chart', /for example/))
})

test('a word is enough: who comes before and after is chosen in the usual way', () => {
  const line = (facing, position, players = 6, o = {}) => charts.wanted({ facing, position, players, ...o }).line
  assert.equal(line('raise', 'BB'), 'BTN raise'); assert.equal(line('raise', 'BB', 6, { from: 'CO', toBB: '3' }), 'CO raise 3'); assert.equal(line('raise', 'CO'), 'HJ raise'); assert.equal(line('raise', 'BB', 2), 'BTN/SB raise'); assert.equal(line('limp', 'BB'), 'SB limp'); assert.equal(line('all-in', 'BB'), 'BTN all-in')
  assert.equal(line('squeeze', 'BB'), 'BTN raise, SB call'); assert.equal(line('3-bet', 'CO'), 'CO raise, BTN raise'); assert.equal(line('3-bet', 'CO', 6, { from: 'BB', toBB: 11 }), 'CO raise, BB raise 11'); assert.equal(line('4-bet', 'BTN'), 'CO raise, BTN raise, CO raise'); assert.equal(line('nothing', 'SB'), 'nothing'); assert.equal(line('CO raise 4', 'BB'), 'CO raise 4')
  for (const [o, words] of [[{ position: 'UTG', facing: 'raise' }, /UTG acts first/], [{ position: 'BB', facing: '3-bet' }, /Nobody acts after BB/], [{ position: 'BTN', facing: 'squeeze' }, /nobody between CO and BTN/], [{ position: 'MP' }, /Choose the position/], [{ position: 'CO', players: 9 }, /two to eight/], [{ position: 'CO', depthBB: 0.5 }, /1 to 1,000/], [{ position: 'CO', depthBB: NaN }, /1 to 1,000/], [{ position: 'CO', ante: 'some' }, /who pays the ante/], [{ position: 'CO', kind: 'home' }, /cash game or a tournament/], [{ position: 'CO', from: 'XX' }, /Choose a player/]]) assert.throws(() => charts.wanted(o), says('bad-chart', words), JSON.stringify(o))
  assert.throws(() => charts.wanted({ position: 'CO', version: '5.38' }), says('no-version', /5.41, 5.40 and 5.39/))
})

test('a line becomes a situation in which the position has to act, or a sentence why not', () => {
  const walked = (o, sizes = []) => { const { base, steps, position } = wanted(o), way = charts.walk(base, steps, position); let x = way.next(); while (!x.done) x = way.next(sizes.shift()); const p = spot.play(x.value.situation); assert.equal(p.position, position); return p.situation.actions.map((a) => a.type[0] + (a.amount || '')).join(' ') }
  assert.equal(walked({ position: 'UTG' }), ''); assert.equal(walked({ position: 'SB' }), 'f f f f'); assert.equal(walked({ position: 'BB', facing: 'CO raise 2.5' }), 'f f r250 f f'); assert.equal(walked({ position: 'CO', facing: 'CO raise, BTN raise 9' }, [300]), 'f f r300 r900 f f')
  assert.equal(walked({ position: 'BB', players: 2, facing: 'limp' }), 'c'); assert.equal(walked({ position: 'BTN', depthBB: 20, facing: 'UTG limp, CO all-in' }), 'c f r2000'); assert.equal(walked({ position: 'UTG', facing: 'UTG raise 2, BB raise 8' }), 'r200 f f f f r800'); assert.equal(walked({ position: 'BB', facing: 'UTG limp, SB call' }), 'c f f f c')
  for (const [o, words] of [[{ position: 'BB' }, /the big blind has won/], [{ position: 'CO', facing: 'BTN raise 3' }, /CO has to act before BTN. Say first what CO does, for example "CO raise, BTN raise"/], [{ position: 'BB', facing: 'CO raise 1.5' }, /CO can raise to between 2.0 BB and 100.0 BB here/], [{ position: 'BB', facing: 'CO raise 300' }, /can raise to/], [{ position: 'BB', facing: 'CO check' }, /CO cannot check here/],
    [{ position: 'BTN', facing: 'CO raise 3, BTN call' }, /BTN has nothing to decide any more after this/], [{ position: 'BB', depthBB: 1, facing: 'limp' }, /nothing to decide any more/], [{ position: 'CO', facing: 'CO raise 3, BTN fold, CO raise 9' }, /CO has nothing to decide any more at this point/], [{ position: 'BB', depthBB: 2, facing: 'CO all-in, SB raise' }, /SB cannot raise here/]]) assert.throws(() => walked(o, [300, 900]), says('bad-chart', words), JSON.stringify(o))
})

test('a raise without a size gets the usual one, but none that makes the rest impossible', async () => {
  // 10 BB: this solver goes all-in with nearly everything, but then nobody could raise again
  const often = (h, i, p) => i === (p.legal.canCheck ? 1 : 2) + 2 ? 900 : i === 1 ? 100 : 0, L = library(new Told((q) => invented(q, { hand: often, value: (c, p, h) => c.type === 'raise' ? h - 80 : 0 })))
  const one = await L.call('GET /api/library/chart', { players: 6, depthBB: 10, position: 'BB', facing: 'CO raise' }); assert.match(one.ask.facing, /^CO raise [\d.]+$/, 'all-in is a line of its own'); assert.equal(one.spot.actions[2].type, 'raise'); assert.notEqual(one.spot.actions[2].amount, 1000)
  const two = await L.call('GET /api/library/chart', { players: 6, depthBB: 10, position: 'CO', facing: 'CO raise, BTN raise' }); assert.equal(two.here.position, 'CO'); assert.equal(two.what, 'chart'); assert.equal(two.strategy.hands, 169); assert.match(two.words, /^CO: CO raises to [\d.]+ BB, BTN raises again to [\d.]+ BB \(6 players, 10 BB\)$/)
  for (const q of L.ctx.solver.asked) assert.equal(q.lane, 'study')
  await L.close()
  // this one likes to raise to 5 of the 10 big blinds; then only one more raise would fit, and three are asked for
  const middle = library(new Told((q) => invented(q, { hand: (h, i) => i === 3 ? 900 : i === 1 ? 100 : 0 }))), first = await middle.call('GET /api/library/chart', { players: 6, depthBB: 10, position: 'BB', facing: 'CO raise' }); assert.equal(first.ask.facing, 'CO raise 5')
  const four = await middle.call('GET /api/library/chart', { players: 6, depthBB: 10, position: 'CO', facing: 'CO raise, BTN raise, CO raise, BTN raise' }); assert.equal(four.here.position, 'CO'); assert.equal(four.spot.actions.filter((a) => a.type === 'raise').length, 4); assert.ok(four.spot.actions[2].amount < 500, JSON.stringify(four.ask.facing))
  await middle.close()
})

test('a chart keeps the line that was played, and says which hands were never learned', async () => {
  // twenty hands were never learned; a raise is worth more the higher the number of the hand is, and more than nothing from number 16 on. For number 7 there is no result
  const handIn = ([x, y]) => charts.COMBO.find(([a, b]) => a === Math.max(x, y) && b === Math.min(x, y))[2]; let trouble = 'refused-input'
  const S = new Told((q) => {
    const cards = q.args[0] === '--live541' && read(q).p.cards; if (cards && handIn(cards) === 7) throw refused(trouble, 'no hands fit together')
    return invented(q, { hand: (h, i) => h < 20 ? -1 : i === 0 ? 1000 : 0, value: (c, p) => c.type === 'raise' ? handIn(p.cards) - 15 + c.amount / 1e6 : 0 })
  }), L = library(S), chart = (o) => L.call('GET /api/library/chart', { players: 6, depthBB: 100, ...o })
  const a = await chart({ position: 'BB', facing: 'UTG limp, SB call' }); assert.equal(a.ask.facing, 'UTG limp, SB limp'); assert.match(a.words, /^BB: UTG only calls the big blind, SB only calls the big blind \(6 players, 100 BB\)$/); assert.equal((await chart({ position: 'BB', facing: 'co raise 3, btn call' })).ask.facing, 'CO raise 3, BTN call'); assert.equal((await chart({ position: 'BB', facing: 'CO raise 100' })).ask.facing, 'CO all-in')
  // each of the twenty is asked for by itself and takes what is worth most
  assert.deepEqual(a.strategy.played, Array.from({ length: 20 }, (_, h) => h).filter((h) => h !== 7)); assert.equal(a.strategy.unlearned, 1); const last = a.strategy.choices.length - 1; assert.deepEqual([0, 15, 16, 19, 20].map((h) => a.strategy.shares[last][h]), [0, 1000, 1000, 1000, 0]); assert.deepEqual(a.strategy.shares.map((r) => r[7]), a.strategy.choices.map(() => -1)); assert.deepEqual(a.strategy.shares.map((r) => r[14]), a.strategy.choices.map((c, i) => i ? 0 : 1000))
  assert.match(a.notes.join(), /^20 starting hands were never learned by 5.41 in this situation. For them the best move was found by playing the hand out, which is less certain. The solver found no result for 1 of them.$/); assert.deepEqual(S.asked.slice(0, 21).map((q) => q.args[0]), ['--node541', ...new Array(20).fill('--live541')])
  trouble = 'crash'; await assert.rejects(chart({ position: 'BB', facing: 'UTG limp' }), says('crash', /stopped unexpectedly/), 'a solver that fails is no hand without a result')
  S.asked.length = 0; const b = await chart({ position: 'CO', version: '5.40' }); assert.equal(S.asked.length, 1, '5.40 cannot play hands out for this'); assert.equal(b.strategy.unlearned, 20); assert.match(b.notes.join(), /20 starting hands were never learned by 5.40 in this situation\.$/)
  await L.close()
})

test('a chart for which many hands have to be played out becomes a job that says how far it is', async () => {
  let open = charts.QUICK; const soon = () => new Promise((go) => setTimeout(go, 2)), S = new Told(async (q) => { await soon(); return invented(q, { hand: (h, i) => h < open ? -1 : i === 0 ? 1000 : 0, value: (c) => c.type === 'call' ? 5 : 0 }) }), L = library(S), chart = () => L.call('GET /api/library/chart', { players: 6, depthBB: 100, position: 'CO' })
  assert.equal((await chart()).strategy.played.length, charts.QUICK); open++; S.asked.length = 0
  const { job, ...more } = await chart(); assert.ok(job); assert.deepEqual(more, {}); const said = new Set(); for (let x; (x = (await L.call('GET /api/library/calculation', { id: job })).job); await soon()) said.add(x.text)
  assert.ok([...said].some((x) => /^Playing out hand \d+ of 41$/.test(x)), [...said].join()); const r = await L.finished({ job }), call = r.strategy.choices.findIndex((c) => c.type === 'call'); assert.equal(r.what, 'chart'); assert.equal(r.strategy.played.length, open); assert.ok(r.strategy.shares[call].slice(0, open).every((x) => x === 1000) && r.strategy.shares[call][open] === 0)
  assert.equal(S.asked.length, 2 + open, 'the learned strategy twice, then each hand once'); assert.equal(L.jobs.state(job).progress, 1); await L.close()
})

test('the bar of such a chart grows with the hands that are played out, it is not full after the first question', async () => {
  const L = library(new Told((q) => invented(q, { hand: (h, i) => h < 60 ? -1 : i === 0 ? 1000 : 0 }))), said = [], bar = async (o) => { said.length = 0; await L.study.chart(charts.wanted({ players: 6, position: 'CO', ...o }), { signal: new AbortController().signal, progress: (part, text) => said.push([part, text]) }); return said.map(([part]) => part) }
  const parts = await bar({}); assert.equal(parts.length, 61); assert.ok(parts[0] > 0 && parts[0] <= 0.1, 'the question about all hands: ' + parts[0]); assert.deepEqual([3, 30, 60].map((k) => [Math.round(parts[k] * 1000), said[k][1]]), [[98, 'Playing out hand 3 of 60'], [525, 'Playing out hand 30 of 60'], [1000, 'Playing out hand 60 of 60']]); assert.ok(parts.every((x, i) => !i || x > parts[i - 1]))
  // one kind of work has the whole bar
  assert.deepEqual((await bar({ depthBB: 20, facing: 'push' })).map((x) => x * charts.RUNS.push), Array.from({ length: charts.RUNS.push }, (_, i) => i + 1)); const old = await bar({ version: '5.39' }); assert.equal(old.length, 169); assert.equal(old[0], 1 / 169); assert.equal(old.at(-1), 1)
  await L.close()
})

test('a tournament chart is calculated with the prizes and the players at other tables that are given, and without them it says that chips are counted', async () => {
  const S = new Told((q) => invented(q, { utility: q.args[0] === '--node541' && read(q).sections.prizes ? 'ICM' : 'chips' })), L = library(S), base = { kind: 'tournament', players: '6', depthBB: '15', ante: 'each', position: 'BTN' }, CHIPS = 'Counted in chips, because no prizes are given.'
  const chart = async (o) => { S.asked.length = 0; const got = await L.call('GET /api/library/chart', { ...base, ...o }); return got.job ? L.finished(got) : got }, told = () => S.asked.map((q) => [read(q).sections.prizes, read(q).sections.field])
  // the address has text: percent, and "players x big blinds of each"
  const top = await chart({ prizes: '50, 30,20' }); assert.deepEqual(told(), [[[[5000, 3000, 2000]], undefined]]); assert.equal(top.strategy.evUnit, 'prize'); assert.deepEqual(top.notes, []); assert.deepEqual([top.ask.prizes, top.ask.others, top.spot.prizes, 'unknown' in top.spot], [[50, 30, 20], null, [50, 30, 20], false]); assert.equal(top.words, 'BTN: everybody before has folded (6 players, 15 BB, prizes 50%, 30%, 20%)')
  const bubble = await chart({ prizes: '28 17 12 9 7 5.5 4.5 3.5 2.5% 2.5 2 2 1.5 1.5 1.5', others: '7 x 15; 3x8.5', facing: 'CO raise 2' }); assert.deepEqual(told(), [[[[2800, 1700, 1200, 900, 700, 550, 450, 350, 250, 250, 200, 200, 150, 150, 150]], [[1500, 7, 850, 3]]]]); assert.deepEqual(bubble.spot.others, [{ players: 7, stackBB: 15 }, { players: 3, stackBB: 8.5 }]); assert.match(bubble.words, /, 15 prizes, 10 players at other tables\)$/)
  // the menu asks for the sizes of a raise in the same game, and what was found can be asked for again as it stands
  S.asked.length = 0; await L.call('GET /api/library/chart/options', { ...base, position: 'BB', prizes: '50,30,20', others: '6x15' }); assert.ok(S.asked.length > 0); assert.ok(told().every(([p, f]) => String(p) === '5000,3000,2000' && String(f) === '1500,6')); assert.deepEqual(charts.wanted(top.ask).base.prizes, [50, 30, 20])
  // no prizes: nothing else than chips can be counted, and that is said here and wherever somebody goes on from here
  for (const more of [{}, { prizes: '' }, { prizes: ' ', others: '' }]) { const plain = await chart(more); assert.deepEqual(told(), [[undefined, undefined]]); assert.deepEqual(plain.notes, [CHIPS]); assert.equal('prizes' in plain.ask, false); assert.deepEqual((await L.call('POST /api/library/node', { spot: { ...plain.spot, actions: [...plain.spot.actions, { type: 'fold' }] } })).notes, [CHIPS]) }
  for (const version of ['5.40', '5.39']) { assert.ok((await chart({ version })).notes.includes(CHIPS), version); assert.ok((await chart({ version, prizes: '50,30,20', others: '6x15' })).notes.some((x) => x === version + ' does not know other tables. It counts chips here, not prizes.'), version) }
  assert.deepEqual((await chart({ kind: 'cash' })).notes, []); assert.deepEqual((await chart({ prizes: '100' })).notes, [], 'the winner takes everything: then chips are what counts')
  // nonsense is refused in plain words, by the menu too
  for (const [o, words] of [[{ prizes: 'half' }, /must be percent, the first place first/], [{ prizes: '20,30,50' }, /no place may get more than the one before it/], [{ prizes: '50,-3' }, /must be percent/], [{ prizes: '80,40' }, /more than 100 percent/], [{ prizes: Array(301).fill(0.1).join() }, /at most 300 prizes/], [{ prizes: '65,35', others: 'many' }, /players at other tables: give up to 10 groups/], [{ prizes: '65,35', others: '3x4x5' }, /at other tables/], [{ others: '12x25' }, /only when there are prizes/], [{ kind: 'cash', prizes: '65,35' }, /cash game has no prizes/]]) for (const name of ['chart', 'chart/options']) await assert.rejects(L.call('GET /api/library/' + name, { ...base, ...o }), says('bad-situation', words), JSON.stringify(o))
  await L.close()
})

test('the menu names every line, and only possible ones', async () => {
  const L = library(new Told((q) => invented(q))), menu = async (o) => L.call('GET /api/library/chart/options', o), ids = (m, id) => m.facing.find((g) => g.id === id)?.list.map((x) => x.id) || []
  const bb = await menu({ players: '6', depthBB: '100', position: 'BB' }); assert.deepEqual(bb.positions, LABELS[6]); assert.deepEqual(bb.facing.map((g) => g.id), ['limp', 'raise', 'all-in', 'squeeze', 'cold', '4-bet']); assert.equal(ids(bb, 'raise').length, 5 * 2); assert.deepEqual(ids(bb, 'all-in'), ['UTG', 'HJ', 'CO', 'BTN', 'SB'].map((x) => x + ' all-in')); assert.equal(ids(bb, 'squeeze').length, 10)
  const co = await menu({ players: 6, depthBB: 20, position: 'CO' }); assert.deepEqual(ids(co, 'first'), ['nothing', 'push']); assert.deepEqual(ids(co, '3-bet'), ['BTN', 'SB', 'BB'].map((x) => 'CO raise, ' + x + ' raise')); assert.equal(co.facing.find((g) => g.id === '3-bet').list[0].words, 'CO raises, BTN raises again')
  assert.deepEqual((await menu({ players: 6, depthBB: 1, position: 'BB' })).facing, [], 'the big blind is all-in with the blind'); const one = await menu({ players: 2, depthBB: 1, position: 'BTN/SB' }); assert.deepEqual(one.facing.map((g) => [g.id, g.list.length]), [['first', 1]])
  assert.deepEqual(ids(await menu({ players: 6, depthBB: 20, position: 'CO', version: '5.40' }), 'first'), ['nothing']); await assert.rejects(menu({ players: 6, position: 'MP' }), says('bad-chart', /Choose the position/))
  await L.close()
})

test('a chart of 5.39 asks every starting hand once, as a job; one of 5.40 has no values', async () => {
  const L = library(new Told((q) => invented(q, { value: (c) => c.type === 'raise' ? (Number(q.wire.split(' ')[5]) >> 2) * 10 - 60 : c.type === 'call' ? -5 : 0 }))), r = await L.finished(await L.call('GET /api/library/chart', { players: 6, depthBB: 20, position: 'BB', facing: 'CO raise 2.5', version: '5.39' }))
  const own = L.ctx.solver.asked.filter((q) => q.args[0] === '--live539'); assert.equal(own.length, 169); assert.equal(new Set(own.map((q) => q.wire.split(' ').slice(5, 7).join())).size, 169); assert.equal(r.strategy.version, '5.39'); assert.equal(r.strategy.ranges, null); assert.deepEqual(r.versions, ['5.39'])
  const s = r.strategy; for (let h = 0; h < 169; h++) assert.equal(s.shares.reduce((a, x) => a + x[h], 0), 1000); assert.ok(s.shares[0][0] === 1000 && s.shares[0][168] === 0, 'low cards fold, aces do not'); assert.ok(r.notes.some((x) => x.startsWith('5.39 does not know')))
  await assert.rejects(L.call('GET /api/library/chart', { players: 6, depthBB: 20, position: 'CO', facing: 'push', version: '5.40' }), says('no-values', /5.40 cannot say/))
  const push = await L.finished(await L.call('GET /api/library/chart', { players: 6, depthBB: 20, position: 'CO', facing: 'push', version: '5.39' })); assert.deepEqual(push.strategy.choices.map((c) => [c.type, c.amount]), [['fold', 0], ['raise', 2000]])
  await L.close()
})

/** A chart, also one that comes as a job because many hands were never learned. */
const made = async (L, body) => { const r = await L.call('GET /api/library/chart', body); return r.job ? L.finished(r) : r }

/** Every line of the menu of one table: how many charts there are, and what is missing in them. */
async function sweep(L, base, seen) {
  const menu = await L.call('GET /api/library/chart/options', base), lines = menu.facing.flatMap((g) => g.list.map((x) => x.id)).filter((x) => x !== 'push')
  if (!lines.length) assert.ok(base.position === 'BB' && base.depthBB === 1, JSON.stringify(base))
  await L.study.each(ALL ? lines : lines.filter((_, i) => i % 9 === base.players % 9 || lines.length < 4), 2, null, async (facing) => {
    const { strategy: s, here, ask } = await made(L, { ...base, facing }), name = JSON.stringify({ ...base, facing })
    assert.equal(here.position, base.position, name); assert.equal(ask.facing.split(',').length, facing.split(',').length, name); assert.equal(s.shares.length, s.choices.length); assert.equal(s.unlearned, 0, name)
    for (let h = 0; h < 169; h++) { const all = s.shares.reduce((a, r) => a + r[h], 0); assert.ok(all >= 995 && all <= 1005, name + ' ' + charts.handName(h) + ' ' + all) }
    seen.charts++; if (s.played) seen.played++
  })
}

test('a tournament chart with the real program: with prizes more hands are given up than when only chips count, near the prizes even more', { ...needs, timeout: 900000 }, async () => {
  const L = library(new Real()), base = { kind: 'tournament', players: 6, depthBB: 15, ante: 'each', position: 'BTN' }
  const folds = async (more) => { const { strategy: s, notes } = await made(L, { ...base, ...more }); assert.equal(s.evUnit, more.prizes ? 'prize' : 'bb'); assert.equal(notes.some((x) => x.startsWith('Counted in chips')), !more.prizes); assert.equal(s.choices[0].type, 'fold'); return s.choices[0].percent }
  const all = [await folds({}), await folds({ prizes: '50,30,20' }), await folds({ prizes: '28,17,12,9,7,5.5,4.5,3.5,2.5,2.5,2,2,1.5,1.5,1.5', others: '10x15' })]; assert.ok(all[0] + 5 < all[1] && all[1] < all[2], all.join()); await L.close()
})

test('there is a chart for every line of every menu', { ...needs, timeout: 3600000 }, async () => {
  const L = library(new Real()), seen = { charts: 0, played: 0 }
  for (const players of ALL ? [2, 3, 4, 5, 6, 7, 8] : [2, 6, 8]) for (const depthBB of ALL ? [1, 2, 4, 7, 12, 20, 35, 60, 100, 200, 300] : [1, 10, 100]) for (const [kind, ante] of ALL ? [['cash', 'none'], ['tournament', 'each'], ['tournament', 'big']] : [[depthBB > 50 ? 'cash' : 'tournament', depthBB > 50 ? 'none' : 'big']]) for (const position of LABELS[players]) await sweep(L, { kind, players, depthBB, ante, position }, seen)
  console.log(JSON.stringify(seen)); assert.ok(seen.charts > (ALL ? 3000 : 60)); await L.close()
})

test('the big blind has a chart for every raise it can face, of any size', { ...needs, timeout: 900000 }, async () => {
  const L = library(new Real()); let charts = 0
  for (const [players, depthBB] of [[2, 100], [6, 100], [8, 25], [6, 6]]) for (const from of players === 2 ? ['BTN/SB'] : ['UTG', 'BTN', 'SB']) {
    const sizes = [2, 2.05, 2.2, 2.5, 2.75, 3, 3.5, 4, 5, 6, 8, 11, 15, 22, 40, 70, 99].filter((x) => x < depthBB)
    await L.study.each([...(ALL ? sizes : sizes.filter((_, i) => i % 3 === 0)).map((x) => from + ' raise ' + x), from + ' all-in'], 2, null, async (facing) => { const { strategy: s, here } = await made(L, { players, depthBB, position: 'BB', facing }); assert.equal(here.position, 'BB'); assert.equal(s.unlearned, 0, facing); assert.deepEqual(s.choices.slice(0, 2).map((c) => c.type), ['fold', 'call']); charts++ })
  }
  assert.ok(charts > 40); await L.close()
})

test('5.40 and all-in or fold with the real program', { ...needs, timeout: 900000 }, async () => {
  const L = library(new Real()), old = await L.call('GET /api/library/chart', { players: '6', depthBB: '100', position: 'BB', facing: 'CO raise', version: '5.40' }); assert.equal(old.strategy.version, '5.40'); assert.equal(old.strategy.unlearned, 0); assert.ok(old.notes.some((x) => /comes from solver 5.41/.test(x)))
  const { strategy: s } = await made(L, { kind: 'tournament', players: 6, depthBB: 8, ante: 'each', position: 'SB', facing: 'push' }); assert.deepEqual(s.choices.map((c) => [c.type, c.amount]), [['fold', 0], ['raise', 790]], '8 big blinds, of which 0.1 were paid as an ante'); assert.equal(s.method, 'played')
  const push = (name) => s.shares[1][Array.from({ length: 169 }, (_, h) => h).find((h) => charts.handName(h) === name)]; assert.deepEqual(['AA', 'KK', 'AKs', 'AKo', 'TT'].map(push), [1000, 1000, 1000, 1000, 1000]); assert.equal(s.noise.length, 2); assert.ok(s.noise[1].every((x) => x > 0 && x < 1), 'the chance error of each value is told')
  await L.close()
})
