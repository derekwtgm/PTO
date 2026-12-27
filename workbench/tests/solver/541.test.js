'use strict'
// Solver 5.41 (Linux build), asked like the app asks it, and from the inside (check541.cpp, known541.cpp).   EMW_INPUTS=<folder> node --test tests/solver/541.test.js
const { describe, test, before, after } = require('node:test'), assert = require('node:assert/strict'), { spawnSync } = require('node:child_process'), fs = require('node:fs'), os = require('node:os'), path = require('node:path')
const INPUTS = process.env.EMW_INPUTS, EXE = INPUTS && path.join(INPUTS, 'linux/mwcli'), DATA = INPUTS && path.join(INPUTS, 'linux/live541.dat'), needs = { skip: INPUTS ? false : 'EMW_INPUTS is not set' }
const RANK = '23456789TJQKA', SUIT = 'cdhs', cards = (s) => (s.match(/../g) || []).map((c) => RANK.indexOf(c[0]) * 4 + SUIT.indexOf(c[1]))
const EQUITY_BYTES = 169 * 1326 * 4, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emw-541-')); after(() => fs.rmSync(dir, { recursive: true, force: true }))

/** One question. chips: big blinds of each seat; actions: "f c r2.5" (fold, check or call, raise to 2.5 big blinds); more: other sections as { name: numbers }. */
function line({ id = 7, roll = 500, seed = 1, chips, dealer = 0, seat = 0, hero = '', board = '', ante = 'each', actions = '', straddle = 0, rake = 0, cap = 0, prizes, effort, more = {} }) {
  const b = cards(board), a = actions.trim() ? actions.trim().split(/\s+/) : [], own = hero ? cards(hero) : [-1, -1]
  const hand = [id, roll, seed, 50, 100, { each: 10, big: 100, none: 0 }[ante], ante === 'big' ? 1 : 0, straddle, rake, cap, dealer, seat, ...Array.from({ length: 8 }, (_, i) => Math.round((chips[i] || 0) * 100)), ...own, b.length, ...b, a.length,
    ...a.flatMap((x) => x === 'f' ? [0, 0] : x === 'c' ? [1, 0] : [2, Math.round(x.slice(1) * 100)])]
  const sections = { hand, ...(prizes ? { prizes } : {}), ...(effort === undefined ? {} : { effort: [effort] }), ...more }
  return Object.entries(sections).flatMap(([k, v]) => (Array.isArray(v[0]) ? v : [v]).map((x) => [k, x.length, ...x].join(' '))).join(' ')
}
const run = (mode, input, exe = EXE, options = {}) => spawnSync(exe, [mode], { input: input + '\n', encoding: 'utf8', timeout: 60000, maxBuffer: 1 << 28, ...options })
function ask(q, mode = '--live541') { const r = run(mode, line(q)); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout) }
function decide(q) {
  const a = ask(q); a.of = (type, amount) => a.choices.find((c) => c.type === type && (amount === undefined || c.amount === amount)) || { share: 0, value: NaN }
  assert.equal(a.choices.reduce((n, c) => n + c.share, 0), 1000); return a
}
const eight = (bb) => new Array(8).fill(bb), six = (bb) => new Array(6).fill(bb), still = (a) => { const b = { ...a }; delete b.ms; return b }

describe('solver 5.41 as the app asks it', { ...needs, concurrency: 2 }, () => {
  test('situations with a clear answer before the flop', () => {
    const fold = (q) => decide({ chips: eight(25), ...q }).of('fold').share
    assert.ok(fold({ seat: 3, hero: '7s2h' }) >= 950, 'seven two is folded by the first of eight players'); assert.equal(fold({ seat: 3, hero: 'AsAh' }), 0, 'aces are played')
    for (const hero of ['AsAh', 'KdKc']) assert.ok(decide({ chips: eight(25), seat: 2, hero, actions: 'f f f f f r24.9 f' }).of('call').share >= 990, hero + ' calls the all-in of the last player')
    assert.ok(fold({ seat: 2, hero: '7s2h', actions: 'r24.9 f f f f f f' }) >= 990, 'seven two does not call an all-in')
    const worth = ['QsQh', '8s8h', 'Ts6h', '7s2h'].map((hero) => decide({ chips: eight(25), seat: 2, hero, actions: 'f f f f f r24.9 f' }).of('call').value); assert.ok(worth.every((x, i) => i === 0 || x < worth[i - 1]), 'better hands are worth more: ' + worth)
  })
  test('situations with a clear answer on the river', () => {
    // two players, the pot was raised once; the best possible hand never folds, a hand that beats nothing never calls
    const at = { chips: [50, 50], seat: 1, board: 'AhKd7c4s2h', actions: 'r2.5 c c c c c' }, bet = { ...at, seat: 0, actions: 'r2.5 c c c c c r6' }
    assert.equal(decide({ ...bet, hero: 'AsAd' }).of('fold').share, 0); assert.equal(decide({ ...bet, hero: '5h3d' }).of('fold').share, 0, 'the straight five to ace'); assert.ok(decide({ ...bet, hero: '5d3h' }).of('fold').share === 0)
    const low = decide({ ...bet, hero: '6s5s' }); assert.ok(low.of('call').share <= 20, 'six high does not call: ' + low.of('call').share); assert.ok(decide({ ...at, hero: 'AsAd' }).choices.length > 5, 'many sizes are valued')
  })
  test('a river that begins with several players: the game of two begins when the last of the others folds', () => {
    // Found on real Windows: folded players were taken for the opponent, the answer was wrong and took up to 17 s. Here only "fold" and "call" are left, so nothing is left to learn.
    const at = { chips: [500, 300, 500, 500], seat: 1, board: '5dKc3c7d4d', actions: 'c c c c  c c c c  c c c c  c r498 f f' }, a = decide({ ...at, hero: '9s8c' }), b = decide({ ...at, hero: 'Ad2d' })
    for (const x of [a, b]) { assert.equal(x.method, 'solved'); assert.ok(x.gap < 1e-4, 'nothing is missing: ' + x.gap); assert.ok(x.ms < 5000, x.ms + ' ms') }
    assert.ok(a.of('fold').share >= 990 && b.of('fold').share === 0, 'nine high folds, the highest flush calls'); assert.ok(b.of('call').value > 10000, 'the best hand at least two times of three: ' + b.of('call').value)      // how often they have a straight flush here is up to the learned strategy: two times of three are worth about 10,000 chips
    const bet = decide({ ...at, actions: 'c c c c  c c c c  c c c c  c r3 f f', hero: '6d2d' }); assert.equal(bet.method, 'solved'); assert.ok(bet.gap < .02, 'nearly solved: ' + bet.gap); assert.ok(bet.choices.length > 8, 'all sizes'); assert.equal(bet.of('fold').share, 0)
  })
  test('a river after a bet that nobody expects: what is done fits what it is worth', () => {
    // Found in a review: when neither the strategy nor the solution makes a bet, no hand was left for it, and the answer to it stayed as it was at the start (a call that loses 25 big blinds, 3 of 10 times).
    const four = (x) => [x, x, x, x], all = [{ chips: four(52.11), dealer: 3, seat: 1, hero: 'Qh9c', board: '5h9sJd7c3d', actions: 'f f c r6 c r9.3 c c c r32' }, { chips: four(81.48), dealer: 2, seat: 2, hero: 'JsAs', board: '5s5d6d5cTd', actions: 'f r4.5 f c c c r3.25 c c r24.6 r69.7' },
      { chips: [91.68, 91.68, 91.68], dealer: 0, seat: 0, hero: '6c6h', board: 'Jd6d4d9d3h', actions: 'r2.1 f c c c c r3.75 r18.75 c r64.75' }, { chips: [42.51, 42.51], dealer: 1, seat: 1, hero: 'JdJs', board: '8h5d4d7d4h', actions: 'c c r1 c r1.4 c c r10.5 r28' }]
    for (const q of all) { const a = decide(q), best = Math.max(...a.choices.map((c) => c.value)), lost = a.choices.reduce((n, c) => n + c.share * (best - c.value) / 1000, 0); assert.equal(a.method, 'solved'); assert.ok(lost < 60, q.hero + ' gives away ' + lost.toFixed(0) + ' chips: ' + JSON.stringify(a.choices)); assert.ok(a.choices.some((c) => c.noise > 0), 'and says how sure it is') }
  })
  test('very deep stacks: twelve rivers with 3,000 and 10,000 big blinds that came up in play and had no usable answer in an earlier build, whatever was calculated', { timeout: 300000 }, () => {
    const list = fs.readFileSync(path.join(__dirname, 'fixtures/deep-rivers.txt'), 'utf8').trim().split('\n'); assert.equal(list.length, 12)
    for (const [effort, most] of [[2, 0.05], [1, 0.1], [0, 0.2]]) for (const [i, q] of list.entries()) {
      const r = run('--live541', q + (effort === 2 ? '' : ' effort 1 ' + effort)), what = 'river ' + (i + 1) + ', effort ' + effort; assert.equal(r.status, 0, what + ': ' + r.stderr); const a = JSON.parse(r.stdout); assert.equal(a.method, 'solved', what); assert.ok(a.gap <= most, what + ': ' + a.gap + ' pots from the solution')
      assert.equal(a.choices.reduce((n, x) => n + x.share, 0), 1000, what); for (const x of a.choices) assert.ok(Number.isFinite(x.value) && x.se < 2e6, what); const best = Math.max(...a.choices.map((x) => x.value)), mine = a.choices.find((x) => x.type === a.type && x.amount === a.amount); assert.ok(mine && best - mine.value <= 3 * mine.noise + 1, what + ': ' + JSON.stringify(a.choices))
    }
  })
  test('an amount beside the list has its own value on the river, too', () => {
    const at = { chips: [100, 100], dealer: 0, seat: 1, board: 'Qc7h2s5d9c', actions: 'r3 r10 c c r8 c c c' }, a = decide({ ...at, hero: 'AhKh', more: { also: [100, 300] } }), one = a.of('raise', 100), three = a.of('raise', 300), check = a.of('check'), least = a.choices.filter((c) => c.type === 'raise' && !c.also).sort((x, y) => x.amount - y.amount)[0]
    assert.ok(one.also && three.also && one.share === 0 && three.share === 0 && least.amount > 600, JSON.stringify(a.choices)); assert.ok(one.value !== least.value && three.value !== least.value && one.value !== three.value, 'not the value of the nearest bet of the list'); assert.ok(Math.abs(one.value - check.value) < 100 + 3 * one.noise, 'a bet of 1 into 42 is worth nearly the same as a check: ' + [one.value, check.value])
    const deep = decide({ chips: [100, 100], dealer: 0, seat: 1, board: 'Qc7h2s5d9c', actions: 'c c c c c c', hero: 'KhJh', more: { also: [1500, 4000] } }), v = (x) => deep.of('raise', x).value; assert.ok(new Set(deep.choices.map((c) => c.value)).size === deep.choices.length && v(4000) > Math.min(...deep.choices.map((c) => c.value)), 'every bet has a value of its own')
  })
  test('all sizes that are asked for exist after the flop where the rules allow them', () => {
    const a = decide({ chips: [200, 200], seat: 1, hero: 'QsJh', board: 'Tc7d2h', actions: 'r2.5 c' }), pot = 5.2, has = (f) => a.choices.some((c) => c.type === 'raise' && Math.abs(c.amount / 100 - f * pot) < .06)
    for (const f of [.2, .25, .33, .5, .66, .75, 1, 1.25, 1.5, 2]) assert.ok(has(f) || f * pot < 1, 'a bet of ' + f + ' pots: ' + a.choices.map((c) => c.amount))
    const deep = decide({ chips: [12, 12], seat: 1, hero: 'QsJh', board: 'Tc7d2h', actions: 'r2.5 c' }); assert.ok(deep.choices.some((c) => c.amount >= 940), 'all-in: ' + deep.choices.map((c) => c.amount))
    // raises over a bet of three, with a hand that raises often: the same parts of the pot as it is after the call, from the smallest raise on that the rules allow, or the learned size next to it (65 and 120 %); on the flop, and on the river that is solved
    for (const [board, actions, method] of [['Tc7d2h', 'r2.5 c r3', 'played'], ['Tc7d2h5s9c', 'r2.5 c c c c c r3', 'solved']]) {
      const x = decide({ chips: [200, 200], seat: 0, hero: '7s7h', board, actions }), after = 5.2 + 6, sizes = x.choices.filter((c) => c.type === 'raise').map((c) => c.amount / 100); assert.equal(x.method, method)
      for (const f of [.2, .25, .33, .5, .66, .75, 1, 1.25, 1.5, 2]) { const to = 3 + f * after; assert.equal(sizes.some((y) => Math.abs(y - to) < .04 * to), to >= 6, board + ', a raise by ' + f + ' pots to ' + to.toFixed(2) + ': ' + sizes) }
    }
  })
  test('before the flop it takes only raises that it has learned, unless it knows how somebody plays; an amount that is asked for is valued', () => {
    // The others hardly learn how to answer a raise that the strategy never makes itself, so its value is too high: six big blinds with aces looked ten big blinds better than the learned choice.
    for (const q of [{ chips: eight(50), seat: 3, hero: 'AsAh' }, { chips: [25, 25], seat: 0, hero: 'KdKc' }, { chips: [50, 50, 50], seat: 1, hero: 'AsAh', actions: 'r2.5' }]) {
      const sizes = (a) => a.choices.filter((c) => c.type === 'raise' && !c.also).map((c) => c.amount), learned = ask({ ...q, hero: '' }, '--node541').choices.filter((c) => c.type === 'raise').map((c) => c.amount), plain = decide(q), known = decide({ ...q, more: { against: [(q.seat + 1) % q.chips.length, 1] } })
      assert.ok(learned.length >= 2); assert.ok(sizes(plain).length && sizes(plain).every((x) => learned.includes(x)), 'takes ' + sizes(plain) + ', learned ' + learned); assert.ok(sizes(known).length > learned.length && learned.every((x) => sizes(known).includes(x)), 'somebody who calls everything: ' + sizes(known))
      const asked = decide({ ...q, more: { also: [950] } }); assert.deepEqual(asked.choices.filter((c) => c.also).map((c) => [c.type, c.amount, c.share, Number.isFinite(c.value)]), [['raise', 950, 0, true]])
    }
  })
  test('hands that are given count: what loses for certain is not done, however the strategy plays this hand against others', () => {
    // Found in a review: queens called 100 big blinds in 61 of 100 cases although the other player could only have aces or kings, because the strategy calls with them.
    const given = (names) => { const w = new Array(1326).fill(0); for (const n of names) { const [a, b] = [n[0], n[1]].map((x) => RANK.indexOf(x)); for (let s = 0; s < 4; s++) for (let t = 0; t < 4; t++) if (a === b ? s > t : n[2] === (s === t ? 's' : 'o')) { const x = Math.max(a * 4 + s, b * 4 + t), y = Math.min(a * 4 + s, b * 4 + t); w[x * (x - 1) / 2 + y] = 1000 } } return w }
    const at = { chips: new Array(6).fill(100), ante: 'none', seat: 2, actions: 'f f f r100 f' }, call = (hero, names) => { const a = decide({ ...at, hero, more: { range: [0, ...given(names)] } }), c = a.of('call'); assert.equal(a.method, 'exact'); return [c.share, c.value] }
    for (const [hero, names] of [['QcQd', ['AA', 'KK']], ['JcJd', ['AA', 'KK', 'QQ']], ['AcQd', ['AA', 'KK', 'QQ', 'AKs', 'AKo']]]) { const [share, value] = call(hero, names); assert.ok(share === 0 && value < -2000, hero + ' against ' + names + ': ' + [share, value]) }
    for (const [hero, names] of [['QcQd', ['JJ', 'TT', 'AKo']], ['Th9h', ['32o', '42o']], ['7c2d', ['32o']]]) { const [share, value] = call(hero, names); assert.ok(share === 1000 && value > 200, hero + ' against ' + names + ': ' + [share, value]) }
    // without given hands, too: the exact value of a call decides, not only what was learned (king nine against an all-in of 100 big blinds loses several of them; how many hangs on what was learned)
    const deep = decide({ chips: [100, 100], ante: 'none', seat: 1, hero: 'Kc9d', actions: 'r100' }); assert.ok(deep.of('call').value < -200 && deep.of('call').share === 0, JSON.stringify(deep.choices))
  })
  test('somebody who only ever calls and then goes all-in does not have more hands for it than somebody nobody knows', () => {
    // Found in a review: their folding had become rare, and next to so little the small room for the unexpected was a lot, so their first all-in seemed to say nothing about their cards.
    let seen; for (let i = 0; i < 30; i++) { const a = ask({ chips: [50, 50], actions: 'r2.5 c c r3 c c r7 c c r15 c', board: '9h8h2c5sKd', hero: '', more: { adapt: [1, 150, 12], ...(seen ? { seen } : {}) } }, '--read541'); seen = a.seats.map((x) => [x.seat, ...x.seen]); if (i === 29) assert.ok(a.seats[1].used, 'he is known') }
    const q = { chips: [50, 50], seat: 0, hero: 'KsQh', actions: 'r3 r49.9' }, usual = decide(q), known = decide({ ...q, more: { adapt: [1, 150, 12], seen: [seen[1]] } }); assert.deepEqual(known.adapted, [1]); assert.ok(known.assumed[1] <= usual.assumed[1] && known.of('call').share <= usual.of('call').share, JSON.stringify([usual.assumed, known.assumed, usual.of('call'), known.of('call')]))
  })
  test('on a solved river the hands that are shown are those behind the values', () => {
    // Two players, so nobody has folded, and the chance to win against the hands that are shown gives the value of a call: value = chance x (pot + call) - call.
    const EM = require('../../app/engine/engine.js'), board = 'Kh9s4c2d3h', b = cards(board), number = (x, y) => Math.max(x, y) * (Math.max(x, y) - 1) / 2 + Math.min(x, y)
    for (const actions of ['r2.5 c c r3 c c r7 c c r27.4', 'r2.5 c c c c c c r5.5']) {
      const a = ask({ chips: [40, 40], seat: 1, board, actions, hero: '', more: { want: [1, 2] } }, '--node541'), k = a.choices.findIndex((c) => c.type === 'call'); assert.equal(a.method, 'solved'); let n = 0
      for (const hero of ['Tc9d', 'KdQd', 'AhQh', '9c8c', '7h7c']) {
        const own = cards(hero), dead = new Set([...own, ...b]), score = EM.evaluate([...own, ...b]); let win = 0, all = 0; for (let x = 1; x < 52; x++) for (let y = 0; y < x; y++) { const p = a.ranges['0'][number(x, y)]; if (!(p > 0) || dead.has(x) || dead.has(y)) continue; const other = EM.evaluate([x, y, ...b]); win += p * (score > other ? 1 : score === other ? .5 : 0); all += p }
        const said = a.values[k][number(...own)], counted = win / all * (a.pot + a.toCall) - a.toCall; if (!Number.isFinite(said)) continue; n++; assert.ok(Math.abs(said - counted) < .01 * (a.pot + a.toCall), [actions, hero, said, counted].join(' '))
      }
      assert.ok(n >= 4, 'hands that were compared: ' + n)
    }
  })
  test('the same question always gets the same answer, whatever was asked before', () => {
    const qs = [{ chips: eight(25), seat: 3, hero: 'QsJs' }, { chips: [40, 60, 25], seat: 2, hero: '9h9c', actions: 'r2.2 f', prizes: [50, 30, 20] }, { chips: [50, 50], seat: 1, hero: 'KhQh', board: 'Jh7h2c', actions: 'r2.5 c' }, { chips: [50, 50], seat: 1, hero: 'KhQh', board: 'Jh7h2c5s9d', actions: 'r2.5 c c c c c' }]
    const once = qs.map((q) => still(ask(q))); for (const [i, q] of qs.entries()) assert.deepEqual(still(ask(q)), once[i]); assert.deepEqual(still(ask({ ...qs[2], seed: 2 })).choices.map((c) => c.amount), once[2].choices.map((c) => c.amount), 'another seed: the same choices')
  })
  test('all efforts answer, and more effort calculates more', () => {
    const of = (effort) => ask({ chips: [100, 100, 100], seat: 1, hero: 'KhQh', board: 'Jh7h2c', actions: 'r2.5 c c', effort }), deals = [0, 1, 2, 3, 4].map((e) => of(e).samples); assert.ok(deals.every((x, i) => i === 0 || x >= deals[i - 1]) && deals[4] >= 8 * deals[0], 'deals: ' + deals)
    // Solved rivers too, whatever the hand: an answer that came too late is asked for again with less effort, and that must take less time.
    for (const hero of ['AsKs', '9d8h', 'KcQc', '5h5c', 'Ad4d']) { const n = [0, 1, 2].map((effort) => { const a = ask({ chips: [100, 100], seat: 1, hero, board: 'Kh8d3c5s2s', actions: 'r2.5 c c r4 c c r9 c', ante: 'none', effort }); assert.equal(a.method, 'solved'); return a.samples }); assert.ok(n[0] <= .45 * n[2] && n[1] <= .75 * n[2] && n[0] >= 20, hero + ': ' + n) }
  })
  test('one to three hundred big blinds, two to eight players, all kinds of antes', () => {
    for (const bb of [1, 1.5, 3, 8, 40, 120, 300]) for (const players of [2, 5, 8]) for (const ante of ['each', 'big', 'none']) { const chips = new Array(players).fill(bb), a = decide({ chips, seat: players === 2 ? 0 : 3 % players, hero: 'AdTd', ante }); assert.ok(a.choices.length >= 2 && a.learned === true, [bb, players, ante].join(' ') + JSON.stringify(a)) }
  })
  test('six players who all saw the flop, on every street, also with a bet and a raise before', () => {
    const chips = new Array(6).fill(60), limped = 'c c c c c c', at = { chips, dealer: 0, hero: 'QsJs' };      // seat 3 begins before the flop, seat 1 after it
    for (const [board, more] of [['Ts7s2h', ''], ['Ts7s2h', 'r3 c c'], ['Ts7s2h', 'r3 r9'], ['Ts7s2h4d', 'c c c c c c'], ['Ts7s2h4d', 'c c c c c c r5 c'], ['Ts7s2h4dKs', 'c c c c c c c c c c c c'], ['Ts7s2h4dKs', 'c c c c c c c c c c c c r6 r18']]) {
      const last = more.split(' ').filter((x) => x).slice(board.length === 6 ? 0 : board.length === 8 ? 6 : 12).length, a = decide({ ...at, seat: 1 + last, board, actions: limped + (more ? ' ' + more : '') }); assert.ok(a.samples >= 1000 && a.choices.length >= 2, board + ' ' + more + ': ' + JSON.stringify(a.choices.map((c) => [c.type, c.amount]))); if (board.length === 10) assert.ok(a.of('fold').share <= 100, 'a flush is not given up: ' + a.of('fold').share)
    }
  })
  test('every position, big blind included, at three to three hundred big blinds: no contradictions', { timeout: 300000 }, () => {
    const r = require('./positions.js').positions(EXE); assert.deepEqual(r.faults, []); assert.ok(r.asked > 400)
  })
  test('prize money: with a big stack behind and small stacks at the table a middle stack calls an all-in less often', () => {
    const at = { chips: [30, 30, 3, 3], seat: 1, hero: 'Ad9c', actions: 'f r29.9' }, spot = { ...at, dealer: 2, seat: 0, actions: 'f f f' }
    const call = (prizes) => { const a = decide({ chips: [30, 30, 3, 3], dealer: 3, seat: 1, hero: 'Ad9c', actions: 'f f r29.9', prizes }); return a.of('call').value - a.of('fold').value }; void at; void spot
    assert.ok(call([50, 30, 20]) < 0, 'with three prizes the call loses money: ' + call([50, 30, 20])); assert.ok(call(undefined) > call([50, 30, 20]))
  })
  test('bad questions are refused with the reason, nothing is guessed', () => {
    const good = line({ chips: eight(25), seat: 3, hero: 'QsJs' }), bad = {
      'no hand': 'effort 1 2', 'unknown section': good + ' tables 1 3', 'twice': good + ' effort 1 2 effort 1 2', 'cut': good.split(' ').slice(0, -2).join(' '), 'word': good.replace(' 500 ', ' many '), 'same card': line({ chips: eight(25), seat: 3, hero: 'QsQs' }), 'card on the board': line({ chips: [50, 50], seat: 1, hero: 'KhQh', board: 'Kh7h2c', actions: 'r2.5 c' }),
      'not the turn': line({ chips: eight(25), seat: 4, hero: 'QsJs' }), 'raise too small': line({ chips: eight(25), seat: 4, hero: 'QsJs', actions: 'r1.2' }), 'more than there is': line({ chips: eight(25), seat: 4, hero: 'QsJs', actions: 'r80' }), 'board without a flop': line({ chips: eight(25), seat: 3, hero: 'QsJs', board: '2c3c4c' }), 'one player': line({ chips: [25], seat: 0, hero: 'QsJs' }),
      'statistics that cannot be': line({ chips: eight(25), seat: 3, hero: 'QsJs', more: { adapt: [1, 150, 12], seen: [0, ...new Array(141).fill(-5000)] } }), 'huge statistics': line({ chips: eight(25), seat: 3, hero: 'QsJs', more: { adapt: [1, 150, 12], seen: [0, ...new Array(141).fill(9e14)] } }),
      'prizes rise': line({ chips: eight(25), seat: 3, hero: 'QsJs', prizes: [10, 50] }), 'huge': good.replace(/^hand \d+/, 'hand 99999999'),
      // with a known way of playing the board was once not compared with the actions, and hands that were given were ignored
      'a flop before the first round is over, and a known way of playing': line({ chips: [45, 45], seat: 1, hero: 'QsJs', board: '2c3c4d', actions: 'r2.1', more: { against: [0, 1] } }), 'given hands and a known way of playing': line({ chips: [45, 45], seat: 1, hero: 'QsJs', actions: 'r2.1', more: { against: [0, 1], range: [0, ...new Array(1326).fill(1)] } }) }
    for (const [why, q] of Object.entries(bad)) { const r = run('--live541', q); assert.notEqual(r.status, 0, why + ': ' + r.stdout); assert.ok(r.stderr.length > 5 || /error/.test(r.stdout), why) }
  })
  test('a missing, short or changed strategy file is refused', () => {
    const at = path.join(dir, 'program'); fs.mkdirSync(at); fs.copyFileSync(EXE, path.join(at, 'mwcli')); fs.chmodSync(path.join(at, 'mwcli'), 0o755); const go = () => run('--live541', line({ chips: eight(25), seat: 3, hero: 'QsJs' }), path.join(at, 'mwcli')), file = path.join(at, 'live541.dat')
    assert.notEqual(go().status, 0, 'missing'); const fd = fs.openSync(DATA, 'r'), head = Buffer.alloc(1 << 20); fs.readSync(fd, head); fs.closeSync(fd); fs.writeFileSync(file, head); assert.notEqual(go().status, 0, 'short')
    head.write('EM999', 0); fs.writeFileSync(file, head); assert.notEqual(go().status, 0, 'another kind of file'); fs.rmSync(file); fs.symlinkSync(DATA, file); assert.equal(go().status, 0, 'complete')
  })
  test('raises that were never learned are taken against a known player only when it is known how that player answers raises', () => {
    // Found while measuring: tight players were known for folding much in general, which says nothing about how they answer a raise. Re-raises of a size that the strategy never makes then looked good and lost.
    const known = (actions, hands = 60) => { let seen; for (let i = 0; i < hands; i++) seen = ask({ chips: [50, 50], actions, board: '9h8h2c5sKd', hero: '', more: { adapt: [1, 150, 12], ...(seen ? { seen } : {}) } }, '--read541').seats.map((x) => [x.seat, ...x.seen]); return seen[1] }
    const q = { chips: [50, 50], seat: 0, hero: 'AsAh' }, sizes = (a) => a.choices.filter((c) => c.type === 'raise' && !c.also).map((c) => c.amount), learned = sizes(decide(q)), at = (seen) => { const a = decide({ ...q, more: { adapt: [1, 150, 12], seen: [seen] } }); assert.deepEqual(a.adapted, [1]); return sizes(a) }
    // one who bets three quarters of the pot on every street, but has never had to answer a raise before the flop; and one who has called sixty of them
    assert.deepEqual(at(known('c c r1.5 c r3.8 c r9.4 c')), learned); assert.ok(at(known('r2.5 c c r3 c c r7 c c r15 c')).length > learned.length)
  })
  test('a finished hand is read, the numbers can be given back, and they change the answer only when that is switched on', () => {
    const hand = { chips: [50, 50], actions: 'r2.5 c c r4 c c r12 c c r31.4 c', board: '9h8h2c5sKd', hero: '' }; let seen = { 0: undefined, 1: undefined }
    for (let i = 0; i < 40; i++) { const more = { shown: [0, ...cards('7s6s')], ...(seen[0] ? { seen: [[0, ...seen[0]], [1, ...seen[1]]] } : {}) }, a = ask({ ...hand, more }, '--read541'); seen = Object.fromEntries(a.seats.map((x) => [x.seat, x.seen])) }
    assert.ok(seen[0].length === 141 && seen[1].length === 141, 'numbers for each player: ' + seen[0].length); const q = { chips: [50, 50], seat: 1, hero: 'KsTs', board: '9h8h2c5sKd', actions: 'r2.5 c c r4 c c c c r12' }, plain = still(ask(q))
    const known = (on) => still(ask({ ...q, more: { adapt: [on, 50, 5], seen: [0, ...seen[0]] } })); assert.deepEqual(known(0).choices, plain.choices, 'switched off'); assert.notDeepEqual(known(1).choices, plain.choices, 'switched on')
  })
  test('how sure it is that somebody plays differently grows with what he does, and only slowly', () => {
    // somebody raises all-in with everything, again and again; and somebody who only folds once
    const go = (hands, actions, seat) => { let seen; const sure = []; for (let i = 0; i < hands; i++) { const a = ask({ chips: [50, 50], actions, hero: '', more: { adapt: [1, 150, 12], ...(seen ? { seen } : {}) } }, '--read541'); seen = a.seats.map((x) => [x.seat, ...x.seen]); sure.push(a.seats[seat].sure); assert.ok(sure.at(-1) >= 0 && sure.at(-1) <= 100) } return sure }
    const shoves = go(12, 'r49.9 f', 0), folds = go(1, 'f', 0); assert.ok(shoves[0] < 95 && shoves.at(-1) > 98, 'all-in every time: ' + shoves); assert.ok(folds[0] < 60, 'one fold: ' + folds)
  })
  test('each choice says how far its distance to the best one can be chance', () => {
    const a = decide({ chips: [50, 50], seat: 1, hero: 'KhQh', board: 'Jh7h2c', actions: 'r2.5 c' }); for (const c of a.choices) assert.ok(c.noise >= 0 && Number.isFinite(c.noise), JSON.stringify(c)); assert.ok(a.choices.filter((c) => c.noise > 0).length >= a.choices.length - 1)
  })
  test('a known way of playing changes what the choices are worth, in the right direction', () => {
    // An all-in of 50 big blinds before the flop: from somebody who does that with nearly every second hand, and from somebody who only does it with the best ones. And a bluff on the river: against somebody who calls everything, and against somebody who gives up too often.
    const other = (q, style) => decide({ ...q, more: style === undefined ? {} : { against: [1 - q.seat, style] } }), shove = { chips: [50, 50], seat: 1, hero: 'Ah8c', actions: 'r49.9' }, bluff = { chips: [50, 50], seat: 1, hero: '6h5h', board: 'AsKd9c3s2d', actions: 'r2.5 c c c c c' }
    const call = (style) => other(shove, style).of('call').value, usual = call(); assert.ok(call(5) > usual + 100, 'all-in with every second hand: ' + call(5) + ', usual ' + usual); assert.ok(call(2) < call(5) - 200, 'only good hands: ' + call(2))
    const bet = (style) => { const a = other(bluff, style), of = a.choices.filter((c) => c.type === 'raise' && c.amount > 300 && c.amount < 900); assert.ok(of.length, 'a bet of about the pot'); return Math.max(...of.map((c) => c.value)) }
    assert.ok(bet(1) < 0, 'nobody bluffs somebody who calls everything: ' + bet(1)); assert.ok(bet(6) > bet(1) + 100, 'but somebody who gives up too often: ' + bet(6))
  })
  test('somebody who calls everything: a small bet and an all-in say the same about the chance to win', () => {
    // They have the same hands whatever we bet. So each bet that they call gives the chance to win: value = chance x (pot + 2 bets) - bet
    for (const [hero, low, high] of [['3h2c', 0, 10], ['KcKh', 88, 100], ['9h4d', 40, 85]]) {
      const a = decide({ chips: [100, 100], seat: 1, hero, board: 'KsQd9s8h5c', actions: 'r2.5 c c c c c', more: { against: [0, 1] } }), pot = 520, chance = a.choices.filter((c) => c.type === 'raise').map((c) => (c.value + c.amount) / (pot + 2 * c.amount) * 100)
      assert.ok(chance.length >= 4, hero); assert.ok(Math.max(...chance) - Math.min(...chance) < 1, hero + ': ' + chance.map((x) => x.toFixed(2)).join(' ')); assert.ok(chance[0] >= low && chance[0] <= high, hero + ': ' + chance[0])
    }
  })
  test('against a known way of playing every size gets an answer, also one that this player never makes', () => {
    for (const style of [1, 2, 3, 4, 5, 6, 7, 8]) for (const q of [{ chips: [50, 50], seat: 1, hero: 'AhQd', actions: 'r2.7' }, { chips: [50, 50], seat: 0, hero: 'AhQd', board: 'Qc7h2s', actions: 'r2.5 c r3.3' }]) { const a = decide({ ...q, more: { against: [1 - q.seat, style] } }); assert.ok(a.samples > 0 && a.choices.length >= 2 && a.of('fold').share <= 20, 'style ' + style + ': ' + JSON.stringify(a.choices.map((c) => [c.type, c.amount, c.share]))) }
  })
  test('the strategy of all hands at a decision adds up, and a practice situation can be found', () => {
    const a = ask({ chips: eight(25), seat: 3, hero: '' }, '--node541'); assert.ok(a.choices.length >= 3); const s = run('--spot541', line({ chips: [50, 50], seat: 1, more: { pick: [2, 3, 20000] } })); assert.equal(s.status, 0, s.stderr); const spots = JSON.parse(s.stdout).spots; assert.equal(spots.length, 3); for (const x of spots) assert.ok(x.street === 2 && x.known === 4 && x.cards.length === 2 && x.learned.length >= 2, JSON.stringify(x))
    for (const [least, most] of [[2, 2], [3, 3], [4, 400]]) { const y = run('--spot541', line({ chips: [100, 100, 100, 100], seat: 1, more: { pick: [0, 20, 1000000, least, most] } })); assert.equal(y.status, 0, y.stderr); const found = JSON.parse(y.stdout).spots; assert.equal(found.length, 20, least + ' raises'); for (const x of found) { const n = x.steps.filter((s) => s[0] === 2).length; assert.ok(n >= least && n <= most, JSON.stringify(x.steps)) } }
  })
})

test('5.40 is unchanged: 80 recorded answers, number by number', needs, () => {
  const list = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/decisions-5.40.json'), 'utf8')); assert.equal(list.length, 80); let refused = 0
  for (const [i, d] of list.entries()) { const r = run('--live540', d.q); if (d.status) { assert.equal(r.status, d.status, 'question ' + i); refused++; continue } assert.equal(r.status, 0, i + ': ' + r.stderr); const a = JSON.parse(r.stdout); delete a.ms; delete a.build; assert.deepEqual(a, d.a, 'question ' + i) }
  assert.ok(refused < 20)
})

describe('solver 5.41 from the inside', { concurrency: 2 }, () => {
  const build = (source, more = []) => { const out = path.join(dir, path.basename(source, '.cpp')), c = spawnSync('g++', ['-std=c++20', '-O2', '-march=x86-64-v2', '-ffp-contract=off', ...more, path.join(__dirname, source), '-o', out, '-lpthread'], { encoding: 'utf8' }); assert.equal(c.status, 0, c.stderr); return out }
  let check; before(() => { check = build('check541.cpp') }); const of = (...a) => { const r = spawnSync(check, a, { encoding: 'utf8', timeout: 600000 }); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout) }
  test('every choice of a situation is possible at every table that falls into it', { timeout: 600000 }, () => { const x = of('situations', '400000'); assert.equal(x.faults, 0, x.first); assert.ok(x.decisions > 1e6) })
  test('the memory of the learning: saved and loaded, also from the older form; the rarest after the flop are forgotten first, none before it; a situation without room plays like the most similar one', { timeout: 300000 }, () => {
    const x = of('memory', path.join(os.tmpdir(), 'memory-' + process.pid)); assert.equal(x.wrong, 0, x.first); assert.ok(x.situations > 1000 && x.borrowed > 1000 && x.forgotten > 100) });
  test('prize money is what the plain definition says, also with players at other tables and in large tournaments', { timeout: 300000 }, () => {
    const x = of('prizes'); assert.ok(x.table < 1e-12, 'one table: ' + x.table); assert.ok(x.sums < 1e-9); assert.ok(x.others < 1e-4, 'other tables: ' + x.others); assert.ok(Math.abs(x.thousandEqual - .001) < 1e-7); assert.ok(Math.abs(x.mixedSum - 1) < 1e-5); assert.ok(Math.abs(x.bubble - 1 / 101) < 1e-6); assert.ok(Math.abs(x.fiveThousand - .0002) < 1e-8); assert.ok(x.tiny < .003, 'a stack of one chip: ' + x.tiny)
  })
  test('the river solver finds the known solution of a small game and gets close quickly in a normal one', { timeout: 300000 }, () => {
    const x = of('river'); assert.ok(x.aces > .98, 'aces bet: ' + x.aces); assert.ok(Math.abs(x.queens - .5) < .03, 'half of the queens bluff: ' + x.queens); assert.ok(Math.abs(x.valueAces - 1.5) < .02, 'aces win one and a half pots: ' + x.valueAces); assert.ok(Math.abs(x.valueQueens) < .02); assert.ok(x.gap < .002); assert.ok(x.wideGap400 < x.wideGap100 && x.wideGap400 < .005, JSON.stringify(x))
  })
  test('random hands: every answer of the live calculation is possible', { ...needs, timeout: 600000 }, () => { const x = of('play', DATA, '120'); assert.equal(x.wrong, 0, x.first); assert.ok(x.decisions > 500 && x.solved > 5 && x.played > 100) })
  test('who wins before the flop, counted again over all boards with a second way to compare hands', { ...needs, timeout: 600000 }, () => {
    const x = of('chances', DATA, '2'); assert.equal(x.otherWinner, 0); assert.ok(x.compared === 300000 && x.largestDifference < 8e-6, String(x.largestDifference)); assert.deepEqual(x.pairs.map((p) => p.boards), [1712304, 1712304])
  })
  test('values that are estimated agree with exact ones, within the error they give themselves', { ...needs, timeout: 600000 }, () => {
    const x = of('calls', DATA, '1000'); assert.ok(x.withPrizes > 100 && x.street.every((n) => n > 100), JSON.stringify(x)); assert.ok(Math.abs(x.mean) < .12 && x.within196 > .92 && x.within350 > .985, JSON.stringify(x))
  })
  test('hands of others who can hold only a few cards come up as often as a count over all combinations says', { ...needs, timeout: 300000 }, () => {
    const x = of('clashes', DATA, '100000'); assert.deepEqual(x.ways.map((w) => [w.players, w.oneAfterTheOther, w.clashes]), [[3, false, 0], [3, true, 0], [4, true, 0]]); for (const w of x.ways) assert.ok(w.spread < 1.5 && w.largestDifference < .006, JSON.stringify(w))
  })
  test('what somebody can hold after what he did is what a count over played hands says, also for stacks and bets between the learned ones', { ...needs, timeout: 600000 }, () => {
    const x = of('ranges', DATA, '3'); assert.deepEqual(x.off, []); assert.ok(x.ranges > 60 && x.worst < 4, JSON.stringify(x))
  })
  test('the cards of players who have folded are missing for the others and on the board', { ...needs, timeout: 600000 }, () => {
    const x = of('folded', DATA, '3'); for (const c of x.cases) assert.ok(c.deals > 50000 && c.largestDifference < .5 * c.withoutTheFoldedCards, JSON.stringify(c))      // counted; the solver takes the folded hands as independent of each other, so a little stays
  })
  test('the value of every choice in eleven situations, with up to six players still in the hand, calculated in another way', { ...needs, timeout: 600000 }, () => {
    const x = of('values', DATA, '.02'); assert.equal(x.cases.length, 11); assert.ok(x.cases.every((c) => c.deals > 0) && x.values > 50 && x.most < 4 && x.spread < 1.6, JSON.stringify(x)); assert.ok(x.cases.some((c) => c.prizes))
  })
  test('solved rivers: the shares fit the values, and what is said about their certainty holds', { ...needs, timeout: 600000 }, () => {
    const x = of('rivers', DATA, '40', '2'); assert.ok(x.answers > 60 && x.pairs > 300 && x.strange === 0, JSON.stringify(x)); assert.ok(x.loss < .5 && x.above1 < .15, 'given away, in per cent of the pot: ' + JSON.stringify(x)); assert.ok(x.beyond2 < .12 && x.beyond3 < .06, 'margins: ' + JSON.stringify(x))
  })
  test('very deep stacks on the river: little is given away in the whole game with all chips, also with little calculation, and less than without the limit of the depth', { ...needs, timeout: 900000 }, () => {
    for (const [bb, effort, lost, gap] of [['300', '0', 0.04, 0.3], ['3000', '1', 0.06, 0.2], ['1000', '2', 0.025, 0.05]]) { const x = of('deep', DATA, '12', bb, effort), what = bb + ' big blinds, effort ' + effort + ': ' + JSON.stringify(x); assert.equal(x.refused, 0, what); assert.ok(x.lost < lost && x.most < gap && x.lost < x.whole.lost, what) }
  })
  test('very many raises in one hand: every answer is possible, and none takes long', { ...needs, timeout: 600000 }, () => { const x = of('long', DATA); assert.equal(x.wrong, 0, JSON.stringify(x)); assert.ok(x.answers === 20 && x.processorMs < 5000, JSON.stringify(x)) })
  test('somebody whose raises are known to be smaller or larger still goes all-in as often', { ...needs, timeout: 300000 }, () => { const x = of('bettors', DATA); assert.equal(x.wrong, 0, JSON.stringify(x)); assert.ok(x.allin > 100 && x.changed > 1000 && x.same > 1000, JSON.stringify(x)) })
  test('where nothing was learned, a check that costs nothing says nothing about the hand', { ...needs, timeout: 300000 }, () => { const x = of('unlearned', DATA, '8000'); assert.equal(x.wrong, 0, JSON.stringify(x)); assert.ok(x.withoutPrice > 50 && x.withPrice > 0, 'the longer the learning, the fewer there are: ' + JSON.stringify(x)) })
  test('the larger a raise before the flop, the more is folded; no huge all-in that was never learned, and some hands always raise again', { ...needs, timeout: 600000 }, () => {
    // Found in a review: the big blind went all-in the more often the larger the raise was, with 14 % of all hands against 8 big blinds and with 75 % against 20.
    const x = of('sizes', DATA, '15', '100'); assert.deepEqual([x.wrong, x.neverLearned], [0, 0], x.first); assert.equal(x.decisions, 2704); for (const bb of [15, 100]) for (const by of ['BTN', 'CO']) { const rows = x.rows.filter((r) => r.by === by && r.bb === bb); assert.equal(rows.length, bb === 15 ? 3 : 5); rows.forEach((r, i) => assert.ok((!i || r.did[0] > rows[i - 1].did[0] - 2) && r.did[2] + r.did[3] >= 1, JSON.stringify(rows))) }
  })
  // Found in the last review: with 5 to 15 big blinds the strategy often goes all-in and hardly ever makes a small raise, so a small raise was answered like an all-in, only with folding and calling. Two kings in the big blind only called a raise to 2.5.
  test('a small raise with short stacks is not answered like an all-in: strong hands raise again, and whoever makes it wins next to nothing by it', { ...needs, timeout: 600000 }, async () => {
    for (const [chips, seat, actions] of [[six(15), 2, 'r2.5 f f f f'], [eight(15), 2, 'f f r2.5 f f f f'], [eight(8), 2, 'r2.1 f f f f f f'], [[8, 8], 1, 'r2'], [six(15), 2, 'f r2.5 f f f'], [six(20), 5, 'f f r2.1 r4.6 f f']]) {
      const a = decide({ chips, seat, actions, hero: 'KsKh' }), again = a.choices.filter((c) => c.type === 'raise').reduce((n, c) => n + c.share, 0); assert.ok(again > 900, actions + ': two kings raise again in ' + again / 10 + ' %')
    }
    const { small } = require('./small-raises.js'), x = await small(EXE, { effort: 2, spots: [[2, 8, 0, 'BTN/SB'], [6, 12.5, 0, 'UTG'], [6, 17, 0, 'BTN', 'CO'], [6, 8, 1, 'UTG']] }); assert.equal(x.rows.length, 11); assert.ok(x.ok, JSON.stringify(x))
  })
  // Found in the second examination, on 26 December 2026. A raise to 14 or 17 of 20 big blinds was given up more often than the all-in, a raise over a call of the button in up to nine of ten cases, and a second raise was hardly ever defended against a third.
  test('nobody gives up too often: raises of every kind before the flop, against the price of the raise and against the all-in', { ...needs, timeout: 600000 }, () => {
    const x = of('answers', DATA, '10', '25', '100'); assert.equal(x.wrong, 0); assert.ok(x.kinds.length === 9 && x.kinds.every((k) => k.raises >= 50), JSON.stringify(x))
    for (const k of x.kinds) { assert.equal(k.moreThanAllIn, 0, k.kind + ', a smaller raise is given up more often than the all-in: ' + k.whereMore); if (k.kind.startsWith('chips')) assert.equal(k.tooOften, 0, k.kind + ', more often than the price allows: ' + k.where); else assert.ok(k.over < .01, JSON.stringify(k)) }
  })
  test('raises that the solver itself seldom makes bring next to nothing, big hands go on against a first all-in, and the big blind does not bet into the raiser with everything', { ...needs, timeout: 600000 }, async () => {
    const { giving, RAISES, HANDS } = require('./giving-up.js'), some = new Set(['6 20 f f f r2.1 f', '6 15 f f f c', '6 40 f f f r2.1 f r6.7', '4 30 f']), x = await giving(EXE, { effort: 2, raises: RAISES.filter((r) => some.has([r[1], r[2], r[5]].join(' '))), hands: HANDS, flops: ['Kd5s2c'] })
    assert.ok(x.raises.length >= 6 && x.hands.length > 20 && x.flops.length === 1); for (const r of [...x.raises, ...x.hands, ...x.flops]) assert.ok(r.ok, JSON.stringify(r))
  })
  // Found on 27 December 2026 by a count of its own (second-count.js): an all-in over a call, or as a third raise, was given up at the table far more often than by heart, because every single call looked a little bad against the good hands the strategy has there.
  // Whoever knew that could go all-in with any two cards and win up to three big blinds per hand. And in hands of two, where the strategy hardly ever goes all-in, the table called too much.
  // The rule against it (Live::guard) must not reach too far. While others are still in the hand it only holds for chips, when the call takes our last ones and nobody else is all-in; and when the all-in is the first thing that happens and comes up often, or several others were in for prizes, the calculation alone decides.
  test('an all-in before the flop: at least as many hands go on as by heart, the best ones first, unless the raiser is known to raise seldom', { ...needs, timeout: 900000 }, () => {
    const x = of('allins', DATA), told = JSON.stringify(x), held = x.rows.filter((r) => r.rule), rest = x.rows.filter((r) => !r.rule); assert.deepEqual([x.wrong, x.held, x.best, x.limits], [0, 0, 0, 0], told); assert.ok(held.length === 30 && rest.length === 15, told)
    assert.ok(x.moved > 200 && held.some((r) => r.withoutRule > r.byHeart + 10) && held.some((r) => r.two && !r.first && 100 - r.withoutRule > 1.5 * (100 - r.byHeart)) && held.some((r) => r.unequal) && held.some((r) => r.two && !r.dear), 'without the rule it would be different: ' + told)
    for (const r of held) assert.ok(r.givesUp <= r.byHeart + .2 && r.raisesOften <= r.byHeart + .2, JSON.stringify(r))
    for (const r of rest) assert.equal(r.givesUp, r.withoutRule, JSON.stringify(r)); const sum = (what) => held.reduce((n, r) => n + r[what], 0); assert.ok(sum('raisesOften') < sum('givesUp') - 5 * held.length && sum('raisesSeldom') > sum('givesUp') + held.length, 'what is known about the raiser counts: ' + told)
  })
  // Two earlier forms of that rule had these faults, separate reviews found them. The first one folded aces and kings, called with hands that lose even against any two cards, raised with the whole stack over the all-in of a short one, and also worked where the way of playing of the other one is given.
  // The second one forgot who else was in the hand: it called while deep players could still raise, or when a short one was all-in already. And it gave up cheap calls that win with nearly everything.
  test('answers to all-ins that are clear without any calculation', () => {
    const at = (q) => decide(q), folds = (q) => at(q).of('fold').share, deep = (n, bb) => ({ chips: new Array(n).fill(bb), seat: 3, actions: 'c ' + 'f '.repeat(n - 2) + 'r' + (bb - .1) })
    for (const hero of ['AhAd', 'KhKd']) for (const q of [deep(8, 100), deep(8, 200), deep(6, 200), { ...deep(8, 100), prizes: [5000, 3000, 2000] }]) assert.equal(folds({ ...q, hero }), 0, hero + ' ' + JSON.stringify(q))
    const equal = { chips: [20, 20, 3], seat: 1, prizes: [5000, 5000], actions: 'r2.1 r6.7 f r19.9' }; for (const hero of ['AhAd', 'AhKd', 'QhQd']) { const a = at({ ...equal, hero }); assert.ok(a.of('fold').value > a.of('call').value + .4 && a.of('fold').share === 1000, 'the third place gets nothing, and somebody else is nearly out: ' + JSON.stringify(a)) }
    const short = { chips: [15, 100, 100, 100, 100, 100], seat: 1, actions: 'f r2.1 r6.7 r14.9' }; for (const hero of ['Ad4d', 'Qh5h', 'Ad2d']) assert.ok(at({ ...short, hero }).of('raise', 9990).share < 150, 'no all-in of 100 big blinds over one of 15: ' + hero)
    assert.equal(folds({ chips: [7.6, 7.6], seat: 0, hero: 'Qh8h', actions: 'r2.5 r7.5', more: { against: [1, 2] } }), 1000, 'against somebody who plays few hands'); assert.equal(folds({ chips: [50, 50], seat: 1, hero: 'Ah8c', actions: 'r49.9', more: { against: [0, 6] } }), 1000, 'against somebody who gives up much')
    const usual = [5000, 3000, 2000], third = [3000, 3000, 3000], clear = [
      ['a cheap call after an own raise', false, { chips: six(40), seat: 2, actions: 'f f f r6 f r19.2 r39.9' }, 'Ah2d Kh6d Th9d'], ['a cheap call after an own raise', false, { chips: six(60), seat: 2, actions: 'r6 f f f f r27 r59.9' }, 'Kh8h Ah5d QhTd'],
      ['a cheap call between two players', false, { chips: [20, 20], seat: 0, actions: 'r10 r19.9' }, 'Jh3h Kh5d'], ['a cheap call, three of four get the same prize', false, { chips: [5, 5, 5, 5], seat: 2, prizes: third, actions: 'f f c r3.1 r4.9' }, '4h4d Jh8h Qh9d'],
      ['a deep player is still to act, prizes', true, { chips: [30, 8, 2.5, 20], seat: 2, prizes: usual, actions: 'r2.1 f r7.9' }, '9h5d Ah2d Kh7d'], ['three deep players are still to act', true, { chips: [100, 16, 100, 100, 100, 100], seat: 2, actions: 'r3 f r10 c r15.9' }, 'AhTd JhTh 7h6h'],
      ['a tiny stack is all-in already and three of four get the same prize', true, { chips: [20, 20, 1.1, 20], seat: 3, prizes: third, actions: 'c f r19.9' }, 'AhKd AhQh 9h9d'], ['a short stack is all-in already, prizes', true, { chips: [100, 15, 100, 100, 100, 100], seat: 0, prizes: usual, actions: 'f f f r2.1 r14.9 r99.9' }, 'AhTh KhJh 7h7d']]
    for (const [what, up, q, hands] of clear) for (const hero of hands.split(' ')) { const a = at({ ...q, hero }), v = a.of('fold').value - a.of('call').value; assert.ok(up ? v > 0 && a.of('fold').share >= 900 : v < 0 && a.of('fold').share <= 100, what + ', ' + hero + ': ' + JSON.stringify(a)) }
  })
  test('whoever goes all-in before the flop with the right hands wins hardly more at the table than against the answers by heart, for chips and for prizes', { ...needs, timeout: 600000 }, async () => {
    const { secondCount, ALLINS } = require('./second-count.js'), some = [[2, 60, 'c'], [2, 200, 'c'], [6, 60, 'f f f c f'], [8, 30, 'f f f f f f c'], [6, 40, 'f f f r2.1 f r6.7'], [6, 60, 'f f f r2.1 f'], [3, 60, 'r2.1 f'], [6, 20, 'f f c f f'], [6, 20, ''], [6, 30, 'f f f c f', 'prizes'], [4, 15, 'f r2.1 c', 'prizes']]
    const spots = some.map(([n, bb, before, prizes]) => ALLINS.find((s) => s[0] === n && s[1] === bb && !!s[2] === !!prizes && s[4] === before)); assert.ok(spots.every(Boolean)); const { rows } = await secondCount(EXE, DATA, { spots, effort: 1 }); assert.equal(rows.length, some.length)
    for (const r of rows) assert.ok(r.gain < r.gainLearned + .08 && r.gain < .2, 'so much more than without this all-in: ' + JSON.stringify(r))
  })
  // Found in the third examination, on 27 December 2026: after the flop the calculation added up places of an array that nobody had ever filled. Small raises were valued up to three big blinds too high, and were made far too often.
  test('no answer depends on memory that was never set', { ...needs, skip: needs.skip || (spawnSync('valgrind', ['--version']).status === 0 ? false : 'the memory checker valgrind is not installed'), timeout: 900000 }, () => {
    const ALL = [
      { chips: [100, 100, 100], seat: 0, hero: '7h9h', board: '6c5d4hKs', actions: 'r2.1 f c c r3.3 c r3.85', more: { also: [770] } }, { chips: [20, 20], seat: 0, hero: 'Kd7s', board: '4dTsQs', actions: 'r2.1 c r1', more: { also: [230] } }, { chips: six(150), seat: 0, hero: '8cKc', board: '3c7d7h6s', actions: 'f f f r2.1 f c c c r2.1' },
      { chips: six(100), seat: 1, hero: 'AsQd', board: 'Ts8c3d', actions: 'c c f c c c' }, { chips: [40, 40], seat: 1, hero: 'JhTc', board: 'Jd8s4c2h6d', actions: 'r2.1 c c c c c' }, { chips: six(20), seat: 2, hero: 'KdQs', actions: 'f f f r2.7 f' }, { chips: [15, 15, 15, 15], seat: 2, hero: 'Qh8d', prizes: [5000, 3000, 2000], actions: 'f f r5' }, { chips: eight(25), seat: 5, hero: 'AcKh', actions: 'r2.1 f' }, { chips: six(40), seat: 2, hero: 'Td9d', actions: 'f f f r2.7 f', more: { against: [0, 3] } }, { chips: [40, 40], seat: 1, hero: 'Td9d', board: 'Tc7s2d', actions: 'r2.1 c c r1.3', more: { against: [0, 1] } }]
    for (const q of ALL) { const r = spawnSync('valgrind', ['-q', '--error-exitcode=9', EXE, '--live541'], { input: line({ effort: 1, ...q }) + '\n', encoding: 'utf8', timeout: 300000, maxBuffer: 1 << 28 }); assert.equal(r.status, 0, JSON.stringify(q) + ': ' + r.stderr.slice(0, 1500)) }
  })
  // The validation report has the sharp limit of 1 %. This one also holds for a strategy that has learned only for a short time.
  test('aces are hardly ever folded in raise wars when only chips count', { ...needs, timeout: 300000 }, () => { const x = of('aces', DATA, '40000'); assert.equal(x.chips.length, 5); for (const k of x.chips) assert.ok(k.n > 1000 && k.fold < .06, JSON.stringify(x)) })
  test('with other random cards the values differ as much as their errors say, also when the hands of the others hardly fit together', { ...needs, timeout: 600000 }, () => {
    const x = of('errors', DATA, '80'); assert.deepEqual(x.ways.map((w) => w.oneAfterTheOther), [false, true, true], JSON.stringify(x)); for (const w of x.ways) assert.ok(w.choices > 4 && w.ratio > .8 && w.ratio < 1.2 && w.most < 1.5, JSON.stringify(x))
  })
  // Found in a review: the calculation tries three ways to play on and takes the best one from the same cards. It told the error of that one alone, so a choice looked clearly worse only because the other ways had had bad luck.
  test('when an answer says that a choice is clearly behind, it is', { ...needs, timeout: 900000 }, () => {
    const x = of('doubts', DATA, '160', '8', '1'), { told } = x; assert.ok(x.hands > 140 && told.pairs > 4000, JSON.stringify(x)); assert.ok(told.spread < 1.15 && told.beyond2 < .07 && told.beyond3 < .01, JSON.stringify(x)); assert.ok(told.clear.claims > 300 && told.clear.wrong < .01, JSON.stringify(x))
  })
  test('nothing is read or written beside its place: random hands, rivers and very long betting in a memory-checked build', { ...needs, timeout: 900000 }, () => {
    const out = path.join(dir, 'checked'), c = spawnSync('g++', ['-std=c++20', '-O1', '-g', '-march=x86-64-v2', '-fsanitize=address,undefined', '-fno-sanitize-recover=all', path.join(__dirname, 'check541.cpp'), '-o', out, '-lpthread'], { encoding: 'utf8' }); assert.equal(c.status, 0, c.stderr)
    for (const a of [['play', DATA, '6'], ['long', DATA], ['clashes', DATA, '2000']]) { const r = spawnSync(out, a, { encoding: 'utf8', timeout: 600000 }); assert.equal(r.status, 0, a[0] + ': ' + r.stderr.slice(0, 2000)) }
  })
  test('somebody who plays like the solver is hardly ever taken for somebody else, clear habits are noticed soon', { ...needs, timeout: 600000 }, () => {
    const program = build('../../solver/recognise541.cpp', ['-O3', '-march=native']), go = (...a) => { const r = spawnSync(program, [DATA, ...a], { encoding: 'utf8', timeout: 600000 }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim().split('\n').map((x) => JSON.parse(x)) }
    for (const x of go('60', '2', '25', '100', 'learned')) assert.ok(x.ever <= x.atMost + 2.6 * Math.sqrt(x.atMost * (1 - x.atMost) / 60), x.setting + ': ' + x.ever); for (const x of go('10', '6', '50', '100', 'calls', 'wild', 'shoves')) if (x.setting === 'normal') assert.ok(x.after.at(-1).adjusted >= .9, x.style + ': ' + JSON.stringify(x.after))
  })
  test('learning from the start to the file: it goes on from its checkpoint, with little room nothing that was learned is without an answer, and rare raise wars learn from similar ones', { ...needs, timeout: 900000 }, () => {
    const train = build('../../solver/train541.cpp', ['-O3', '-march=native']), at = (name) => path.join(dir, name), T = [at('t.bin'), at('e.bin')], env = { ...process.env, THREADS: '2', GIGABYTES: '.4', BOARDS: '2000', CHECK: '5', START: '.3', PATIENCE: '0', ONLY: '3 25', DEALS: '.002' }
    const goes = (more, ...args) => { const r = spawnSync(train, args, { encoding: 'utf8', timeout: 600000, env: { ...env, ...more } }); assert.equal(r.status, 0, r.stderr); return r.stdout }, go = (...args) => goes({}, ...args), learn = () => { go('train', ...T, at('a.mem'), '5', 'chips'); return Number(/([\d.]+) billion/.exec(go('show', at('a.mem')))[1]) }
    go('parts', DATA, ...T); const once = learn(), twice = learn(); assert.ok(once > 0 && twice > once * 1.5, 'the second run goes on where the first one ended: ' + [once, twice])
    const all = go('write', ...T, at('a.mem'), '-', at('all.dat'), '0.001', '200', '0', '1'), few = go('write', ...T, at('a.mem'), '-', at('live541.dat'), '0.001', '200', '0', '1', '.2'); assert.match(all, /(\d+) situations learned, \1 of them written/); assert.match(few, /round 5: 0\.2 MB/)
    // The same memory written without leaning on similar situations: two aces, which nobody may ever fold when only chips count, are folded more often then.
    assert.match(all, /[1-9]\d* groups of hands were met but never taught/); goes({ WIDE: '0' }, 'write', ...T, at('a.mem'), '-', at('alone.dat'), '0.001', '200', '0', '1')
    const folded = (name) => { const c = of('aces', at(name), '20000').chips; return c.reduce((sum, r) => sum + r.n * r.fold, 0) / c.reduce((sum, r) => sum + r.n, 0) }, [rule, alone] = ['all.dat', 'alone.dat'].map(folded); assert.ok(alone > 0 && rule < alone, 'aces folded with and without it: ' + [rule, alone])
    const x = of('files', at('all.dat'), at('live541.dat')); assert.deepEqual([x.without, x.foreign, x.outside], [0, 0, 0], JSON.stringify(x)); assert.ok(x.answers > 1000 && x.written[1] < x.written[0] && x.bytes[1] <= 200000 && x.bytes[1] > 190000 && x.bytes[0] > 300000, JSON.stringify(x))
    const program = at('mwcli'); fs.copyFileSync(EXE, program); fs.chmodSync(program, 0o755); const r = run('--live541', line({ chips: [25, 25, 25], seat: 0, hero: 'AsAh' }), program); assert.equal(r.status, 0, r.stderr); const a = JSON.parse(r.stdout); assert.ok(a.choices.length >= 3 && a.learned === true, 'the solver plays with it'); assert.equal(a.choices.find((c) => c.type === 'fold').share, 0)
  })
  test('the learning method finds the exact solutions of small games, for chips and for prize money', { ...needs, timeout: 600000 }, () => {
    const equity = path.join(dir, 'equity541.bin'), size = fs.statSync(DATA).size, fd = fs.openSync(DATA, 'r'), b = Buffer.alloc(EQUITY_BYTES); fs.readSync(fd, b, 0, b.length, size - EQUITY_BYTES); fs.closeSync(fd); fs.writeFileSync(equity, b)
    const known = build('../../solver/known541.cpp', ['-O3', '-march=native']); for (const [bb, ante, more] of [['10', '0'], ['20', '0.1'], ['0', '0', { PRIZES: '50 30 20', CHIPS: '10 10 10' }], ['0', '0', { PRIZES: '50 30 20', CHIPS: '10 10 4 4' }]]) { const r = spawnSync(known, [equity, bb, '0.25', ante], { encoding: 'utf8', env: { ...process.env, ...more } }); console.log(r.stdout.trim()); assert.equal(r.status, 0, r.stdout + r.stderr) }
  })
})
