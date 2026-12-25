'use strict'
// The finished live solver 5.40 (Linux build) asked like the app asks it: spots with a clear answer, the same answer to the same question,
// bad questions, a missing or damaged strategy file.   EMW_INPUTS=<folder> node --test tests/solver/live.test.js
const { describe, test, before, after } = require('node:test'), assert = require('node:assert/strict'), { spawnSync } = require('node:child_process'), fs = require('node:fs'), os = require('node:os'), path = require('node:path')
const INPUTS = process.env.EMW_INPUTS, EXE = INPUTS && path.join(INPUTS, 'linux/mwcli'), DATA = INPUTS && path.join(INPUTS, 'linux/live540.dat')
const RANK = '23456789TJQKA', SUIT = 'cdhs', cards = (s) => (s.match(/../g) || []).map((c) => RANK.indexOf(c[0]) * 4 + SUIT.indexOf(c[1]))
const places = []; after(() => places.forEach((p) => fs.rmSync(p, { recursive: true, force: true })))

/** One line for the solver. chips: big blinds for each seat; actions: "f c r2.5" (fold, check or call, raise to 2.5 big blinds). */
function line({ id = 7, roll = 500, seed = 1, chips, dealer = 0, seat, hero, board = '', ante = 'each', actions = '', prizes = [], straddle = 0, rake = 0, cap = 0, also = 0 }) {
  const b = cards(board), a = actions.trim() ? actions.trim().split(/\s+/) : [], eight = (x, f) => Array.from({ length: 8 }, (_, i) => f(x[i] || 0))
  return [id, roll, seed, 50, 100, { each: 10, big: 100, none: 0 }[ante], ante === 'big' ? 1 : 0, straddle, rake, cap, dealer, seat, ...eight(chips, (x) => Math.round(x * 100)), ...cards(hero), b.length, ...b, ...eight(prizes, (x) => x), also,
    a.length, ...a.flatMap((x) => x === 'f' ? [0, 0] : x === 'c' ? [1, 0] : [2, Math.round(x.slice(1) * 100)])].join(' ')
}
const run = (input, exe = EXE, options = {}) => spawnSync(exe, ['--live540'], { input: input + '\n', encoding: 'utf8', timeout: 20000, ...options })
function ask(q, exe, options) {
  const r = run(line(q), exe, options); assert.equal(r.status, 0, r.stderr); const a = JSON.parse(r.stdout)
  a.of = (type, amount) => a.choices.find((c) => c.type === type && (amount === undefined || c.amount === amount)) || { share: 0, value: NaN }
  assert.equal(a.choices.reduce((n, c) => n + c.share, 0), 1000); return a
}
const eight = (bb) => new Array(8).fill(bb)

describe('the live solver 5.40', { skip: INPUTS ? false : 'EMW_INPUTS is not set', concurrency: 2 }, () => {
  test('spots with a clear answer, before the flop', () => {
    const fold = (q) => ask({ chips: eight(25), ...q }).of('fold').share
    assert.ok(fold({ seat: 3, hero: '7s2h' }) >= 950, 'seven two is folded by the first of eight players')
    assert.equal(fold({ seat: 3, hero: 'AsAh' }), 0, 'aces are played')
    for (const hero of ['AsAh', 'KdKc']) assert.equal(ask({ chips: eight(25), seat: 2, hero, actions: 'f f f f f r24.9 f' }).of('call').share, 1000, hero + ' calls the all-in of the last player')
    assert.ok(fold({ seat: 2, hero: '7s2h', actions: 'r24.9 f f f f f f' }) >= 950, 'seven two does not call an all-in')
    const worth = ['QsQh', '8s8h', 'Ts6h', '7s2h'].map((hero) => ask({ chips: eight(25), seat: 2, hero, actions: 'f f f f f r24.9 f' }).of('call').value)
    assert.ok(worth.every((x, i) => i === 0 || x < worth[i - 1]), 'better hands are worth more: ' + worth)
  })

  test('a check never looks worse than giving up, also with a hand that nobody should have there', () => {
    const at = { chips: eight(50).slice(0, 6), dealer: 0, seat: 0, actions: 'r2.5 r7.5 f c f f f c' }      // the button has called two raises, and the raiser checks
    for (const hero of ['9s4s', '7c2d', 'Js6c', 'Tc3c', 'KsQs']) for (const board of ['Ad8hQh', 'Kh9d2c', '7h6h5h']) { const a = ask({ ...at, hero, board }); assert.ok(a.of('check').value > -3, hero + ' on ' + board + ': ' + a.of('check').value / 100 + ' BB') }
  })

  test('with very many chips a free check is never worth less than giving up either', () => {
    const at = (deep, hero, board, seed) => ask({ chips: [deep, deep], dealer: 0, seat: 1, hero, board, actions: 'r2.5 c', seed }).of('check').value
    for (const deep of [250, 1000, 10000]) for (const [i, hand] of ['7c2d Kh9d2c', '8h8d QsJs4c', 'Ts9s 8d3c2h', 'Ac4c AhKd7s', 'Jd5h Td9c5s', '6s5s 7h4d2s'].entries()) for (const seed of [1, 2]) { const [hero, board] = hand.split(' '), x = at(deep, hero, board, 10 * i + seed); assert.ok(x >= 0, [deep, hand, seed, x].join(' ')) }
    const r = run('55 844 3260825488 50 100 10 0 0 0 0 1 1 1000000 1000000 1000000 1000000 0 0 0 0 26 30 3 51 49 29 0 0 0 0 0 0 0 0 0 6 0 0 2 250 1 0 1 0 1 0 1 0'); assert.equal(r.status, 0, r.stderr); assert.ok(JSON.parse(r.stdout).choices.find((c) => c.type === 'check').value >= 0, r.stdout)
  })

  test('chips that nobody can match change nothing: an all-in of ten times our chips is the same as one of exactly our chips', () => {
    const spots = [
      { own: 20, seat: 1, hero: 'Kc9s', actions: '', put: 0.1 }, { own: 20, seat: 1, hero: 'Ts9s', board: 'Kd8c2h', actions: 'r2.2 c c', put: 2.3 }, { own: 20, seat: 1, hero: 'Ah7h', board: 'Kd8c2h4s', actions: 'r2.2 c c c c', put: 2.3 },
      { own: 20, seat: 1, hero: 'Jh8h', board: 'KdQc4h3s2d', actions: 'r2.2 c c c c c c', put: 2.3 }, { own: 100, seat: 1, hero: '8h7h', board: 'Kd8c2h', actions: 'c c c', put: 1.1 }, { own: 16, seat: 1, hero: 'Jh9h', board: 'Td8c2h', actions: 'c c c', put: 1.1 }, { own: 100, seat: 1, hero: 'AhQd', actions: '', put: 0.1 },
      { own: 20, seat: 1, hero: 'Ts9s', board: 'Kd8c2h', actions: 'r2.2 c c', put: 2.3, prizes: [6500, 3500] }, { own: 25, seat: 2, hero: 'QhJh', board: 'Jd8c2h', actions: 'r2.2 c c c c', put: 2.3, third: true }
    ]
    for (const { own, put, third, ...q } of spots) {
      const [first, ...more] = [1, 2, 3, 10].map((n) => ask({ dealer: 0, ...q, chips: [own * n, own, ...(third ? [own] : [])], actions: q.actions + ' r' + (own * n - put).toFixed(2) + (third ? ' f' : '') })), what = (a) => [a.choices, a.assumed, a.type, a.samples, a.close]
      if (q.prizes) continue      // the opponent keeps the rest: with prizes that is another question, see below
      for (const a of more) assert.deepEqual(what(a), what(first), JSON.stringify(q)); assert.ok(first.choices.some((c) => c.type === 'fold') && first.choices.some((c) => c.type === 'call'))
    }
    // the all-in of a user with more chips is the all-in that the solver considers, and it keeps the amount of the user
    for (const q of [{ hero: 'AsAd', board: 'Kd8c2h' }, { hero: '7s6s', board: 'Kd8c2h' }]) {
      const at = { chips: [20, 100], dealer: 0, seat: 1, actions: 'r2.2 c', ...q }, plain = ask(at), user = ask({ ...at, also: 9770 }); assert.ok(plain.of('raise', 1770).value)
      assert.deepEqual(user.choices, plain.choices.map((c) => c.amount === 1770 ? { ...c, amount: 9770 } : c))
    }
    // with three players the estimates of its own choices must stay what they are without the question about the user's bet
    const [without, asked] = ['0', '10990'].map((also) => run('101772 477 0 50 100 10 0 0 3 0 5 3 397 3483 6333 11605 8437 1358 0 0 51 38 3 1 39 3 0 0 0 0 0 0 0 0 ' + also + ' 7 2 605 1 0 0 0 1 0 1 0 0 0 1 0')).map((r) => { assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout).choices }); assert.deepEqual(asked, without.map((c) => c.amount === 5718 ? { ...c, amount: 10990 } : c)); assert.notDeepEqual(asked, without)
    const deep = { chips: [100, 400], dealer: 0, seat: 1, hero: '7s6s', board: 'Kd8c2h', actions: 'r2.2 c' }, [all, too] = [9770, 39770].map((also) => ask({ ...deep, also }).choices.at(-1)); assert.equal(all.also, true); assert.deepEqual({ ...too, amount: 9770 }, all)
  })

  test('the size of a chip does not matter, also with a straddle of 60 million', () => {
    const at = (n, card, chips) => { const r = run([7, 500, 1, 500 * n, 1000 * n, 0, 0, 6000 * n, 0, 0, 0, 3, 500 * n, 700 * n, chips * n, chips * n, 0, 0, 0, 0, 18, card, 0, ...new Array(8).fill(0), 0, 3, 0, 0, 0, 0, 2, 18000 * n].join(' ')); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout) }
    for (const [card, chips] of [[44, 25000], [34, 49000], [19, 40000], [50, 49000]]) {
      const [small, large] = [1, 10000].map((n) => at(n, card, chips)); assert.deepEqual(large.choices.map((c) => [c.type, c.share, c.amount / 10000]), small.choices.map((c) => [c.type, c.share, c.amount]))
      large.choices.forEach((c, i) => assert.ok(Math.abs(c.value / 10000 - small.choices[i].value) < 1, c.value + ' and ' + small.choices[i].value))
    }
  })

  test('spots with a clear answer, on the river', () => {
    const at = { chips: [100, 100], seat: 0, dealer: 0 }, street = 'r2.5 c c c c c'
    const nuts = ask({ ...at, hero: 'AsKs', board: 'QsJsTs2h3d', actions: street + ' r5' }); assert.equal(nuts.of('fold').share, 0); assert.ok(nuts.choices.some((c) => c.type === 'raise' && c.share > 0), 'the best possible hand raises')
    assert.equal(ask({ ...at, hero: 'AsKs', board: 'QsJsTs2h3d', actions: street + ' r97.4' }).of('call').share, 1000, 'and calls everything')
    for (const [hero, board] of [['3h2c', 'KsQsJd9h8c'], ['3h2c', 'AsQsTd8h7c']]) for (const bet of ['r2', 'r5', 'r97.4']) {
      const a = ask({ ...at, hero, board, actions: street + ' ' + bet }); assert.ok(a.of('call').value < 0, 'the worst possible hand loses with a call'); assert.equal(a.of('call').share, 0, hero + ' does not call ' + bet)
    }
    // Worth of a call for all chips against one player: between losing everything and winning everything.
    const pot = 2.5 * 2 + 0.2, call = ask({ ...at, hero: 'KhQd', board: 'Ks8d5c2h3d', actions: street + ' r97.4' }).of('call'); assert.ok(call.value > -9740 && call.value < 9740 + 100 * pot, String(call.value))
  })

  test('the same question gets the same answer; the number of the drawing picks among the shares and changes nothing else', () => {
    const q = { chips: [30, 60, 25, 40, 18, 90], seat: 0, hero: 'KsJh', actions: 'f f f', dealer: 0 }, plain = (a) => ({ ...a, ms: 0, of: 0 }), first = ask(q)
    assert.deepEqual(plain(ask(q)), plain(first)); assert.equal(first.id, 7); assert.equal(first.mode, '5.40'); assert.ok([4096, 16384].includes(first.samples))
    for (const roll of [0, 1, 250, 500, 750, 998, 999]) {
      const a = ask({ ...q, roll }); assert.deepEqual(a.choices, first.choices); let left = roll; const want = a.choices.find((c) => (left -= c.share) < 0); assert.deepEqual([a.type, a.amount, a.roll], [want.type, want.amount, roll])
    }
    const other = ask({ ...q, seed: 99 }); for (const [i, c] of first.choices.entries()) assert.ok(Math.abs(other.choices[i].value - c.value) < 200, 'other random deals, nearly the same estimate')
  })

  test('prize money makes a player who can be knocked out more careful, a rake makes the pot smaller', () => {
    const q = { chips: [40, 15, 15, 4], seat: 2, hero: '8s8h', actions: 'f r39.9 f' }, chips = ask(q), prize = ask({ ...q, prizes: [5000, 3000, 2000] })
    assert.equal(chips.utility, 'chips'); assert.equal(prize.utility, 'ICM'); assert.ok(prize.of('fold').share >= chips.of('fold').share); assert.ok(prize.choices.every((c) => c.value >= 0 && c.value <= 5000))
    const r = { chips: [50, 50, 50, 50, 50, 50], seat: 0, hero: 'KhQh', board: 'Kd8s4c', actions: 'f f f r2.5 f c r4', ante: 'none' }, free = ask(r).of('call').value, taxed = ask({ ...r, rake: 100 }).of('call').value, capped = ask({ ...r, rake: 100, cap: 50 }).of('call').value
    assert.ok(taxed < capped && capped <= free, [free, capped, taxed].join())
  })

  test('with prizes only what is still open counts: two players left play for the difference', () => {
    // 50, 30, 20 and 20, 0, 0 are the same game for two players: everybody has the smaller prize already
    const at = { chips: [18.33, 15.64], dealer: 0, seat: 1, hero: 'JcTc', board: 'Js5cAc', actions: 'c c c r1 r3.75 r14.54' }, two = [[5000, 3000, 2000], [2000, 0, 0], [3000, 1000]].map((prizes) => ask({ ...at, prizes }))
    for (const a of two) { assert.equal(a.utility, 'ICM'); assert.deepEqual(a.choices.map((c) => [c.type, c.amount, c.share]), two[0].choices.map((c) => [c.type, c.amount, c.share])) }
    assert.ok(Math.abs(two[0].of('fold').value - two[1].of('fold').value - 3000) < 1e-6)
    const few = [[5000, 3000, 2000], [2000]].map((prizes) => ask({ chips: [1999.2, 0.8], dealer: 0, seat: 0, hero: '9s5h', prizes })); assert.deepEqual(few[0].choices.map((c) => c.share), few[1].choices.map((c) => c.share), 'the other one has nearly nothing left')
    const same = ask({ ...at, prizes: [2500, 2500] }); assert.ok(same.choices.every((c) => Math.abs(c.value - 2500) < 1e-6 && Number.isInteger(c.share)), 'nothing is open any more, and there still is an answer')
  })

  test('"close" says that the best two estimates were close, not only that it was looked at longer', () => {
    const clear = ask({ chips: [25, 25], dealer: 1, seat: 1, hero: 'Jd4h', board: 'Th7h4s7c', actions: 'r2.2 c c c r22.7' }), near = ask({ chips: eight(25), seat: 1, hero: 'Ah2h', actions: 'f f f f f f' }), sure = ask({ chips: eight(25), seat: 0, hero: '7s7h', actions: 'f f f f f' })
    assert.deepEqual([clear.extended, clear.close, clear.samples], [true, false, 16384], JSON.stringify(clear.choices)); assert.ok(clear.of('fold').value - clear.of('call').value > 1000)
    // when all prizes are equal, every choice is worth the same: nothing is closer than that
    for (const prize of ['5000', '12.5']) { const a = JSON.parse(run('7 23 12345 50 100 10 0 0 0 0 0 1 2000 2000 0 0 0 0 0 0 10 37 0 ' + prize + ' ' + prize + ' 0 0 0 0 0 0 0 1 2 1990').stdout); assert.deepEqual([a.close, a.extended], [true, true], JSON.stringify(a)) }
    // two of its raises can come to the same amount: then what it has learned about both counts together, and nothing is unusual here
    const r = run('415 606 1917579670 50 100 10 0 0 0 0 2 5 3680 4540 2785 1130 2530 335 0 0 50 37 0 5000 3000 2000 0 0 0 0 0 0 0'), one = JSON.parse(r.stdout); assert.deepEqual([one.extended, one.close, one.samples], [false, false, 4096], r.stdout)
    assert.deepEqual([near.extended, near.close, near.samples], [true, true, 16384], JSON.stringify(near.choices)); assert.deepEqual([sure.extended, sure.close, sure.samples], [false, false, 4096], JSON.stringify(sure.choices))
  })

  test('small blind, big blind and straddle of the same size: who may check gets an answer too', () => {
    const r = run('9 999 1 100 100 0 0 100 0 0 0 1 2500 2500 2500 2500 2500 0 0 0 5 49 0 0 0 0 0 0 0 0 0 0 2 0 0 0 0'); assert.equal(r.status, 0, r.stderr); const a = JSON.parse(r.stdout); assert.ok(a.choices.some((c) => c.type === 'check'))
  })

  test('what an opponent does tells what they can hold', () => {
    const a = ask({ chips: eight(25), seat: 2, hero: 'AsQh', actions: 'r24.9 f f f f f f' }), b = ask({ chips: eight(25), seat: 2, hero: 'AsQh', actions: 'f f f f f r2.2 f' })
    assert.equal(a.assumed[2], -1, 'the own seat'); assert.equal(a.assumed[4], -1, 'who has folded'); assert.ok(a.assumed[3] > 0 && a.assumed[3] < 250, 'the first player went all-in: ' + a.assumed[3]); assert.ok(b.assumed[0] > a.assumed[3], 'the last player raises with many more hands')
    assert.deepEqual(ask({ chips: eight(25), seat: 4, hero: 'AsQh', actions: 'f' }).assumed, [1000, 1000, 1000, -1, -1, 1000, 1000, 1000], 'nobody has done anything yet')
  })

  test('a choice of the user is valued too and never chosen', () => {
    const q = { chips: eight(40), seat: 3, hero: 'JsTs' }, a = ask({ ...q, also: 333 }), limp = ask({ ...q, also: 1 }), usual = ask(q)
    assert.deepEqual([a.of('raise', 333).also, a.of('raise', 333).share], [true, 0]); assert.equal(a.choices.length, usual.choices.length + 1); assert.deepEqual([limp.of('call').also, limp.of('call').share], [true, 0]); assert.equal(usual.of('call').share, 0)
    for (const c of usual.choices) assert.deepEqual(a.choices.find((x) => x.type === c.type && x.amount === c.amount), c, 'the other choices stay as they are')
    const known = usual.choices.find((c) => c.type === 'raise'); assert.deepEqual(ask({ ...q, also: known.amount }).choices, usual.choices, 'a size it knows is not listed twice')
  })

  test('straddle, ante of the big blind, two players, very short and very deep: always an answer, and in time', () => {
    const list = [{ chips: new Array(6).fill(100), seat: 4, hero: 'AsKd', straddle: 200 }, { chips: eight(12), seat: 3, hero: 'AsTd', ante: 'big' }, { chips: [3, 90], seat: 0, hero: '9s8d' }, { chips: [1.2, 90, 40], seat: 0, hero: '9s8d', dealer: 0 }, { chips: [1000, 1000], seat: 0, hero: 'QsJs', ante: 'none' },
      { chips: eight(250), seat: 3, hero: 'QsJs' }, { chips: eight(100), seat: 1, hero: '6s6d', board: '7s8s2c', actions: 'r2.5 c c c c c c c' }, { chips: eight(100), seat: 1, hero: '6s6d', board: '7s8s2c', actions: 'r2.5 c c c c c c c', prizes: [4000, 3000, 2000, 1000] }]
    for (const q of list) { const a = ask(q); assert.ok(a.ms < 1500, a.ms + ' ms'); for (const c of a.choices) assert.ok(Number.isFinite(c.value)) }
  })

  test('questions that cannot be true are refused', () => {
    const good = { chips: eight(25), seat: 3, hero: 'AsKs' }, text = line(good), n = text.split(' '), put = (i, x) => n.with(i, String(x)).join(' ')
    for (const [what, bad] of Object.entries({ empty: '', words: 'fold', short: n.slice(0, -1).join(' '), long: text + ' 1', 'number zero': put(0, 0), 'roll too large': put(1, 1000), 'negative seed': put(2, -1), 'the same card twice': line({ ...good, hero: 'AsAs' }), 'no such card': put(20, 52), 'negative chips': put(12, -5), 'no big blind': put(4, 0),
      'another seat has to act': line({ ...good, seat: 4 }), 'an empty seat asks': line({ ...good, chips: [25, 25, 25, 0, 25] }), 'only one player': line({ ...good, chips: [0, 0, 0, 25] }), 'a raise that is too small': line({ ...good, seat: 4, actions: 'r1.5' }), 'a raise beyond the chips': line({ ...good, seat: 4, actions: 'r30' }),
      'a board before the flop': line({ ...good, board: '2c3c4c' }), 'a flop without its cards': line({ chips: [25, 25], seat: 1, hero: 'AsKs', actions: 'c c' }), 'the hand is over': line({ chips: [25, 25], seat: 0, hero: 'AsKs', actions: 'f' }), 'an unknown action': n.slice(0, -1).join(' ') + ' 1 5 0', 'an impossible extra choice': line({ ...good, also: 150 }), 'prizes that rise': line({ ...good, prizes: [1, 2] }) })) {
      const r = run(bad); assert.equal(r.status, 2, what + ': ' + r.stdout); assert.equal(r.stdout, '', what); assert.ok(r.stderr.trim(), what + ': the reason is told')
    }
  })

  test('the strategy file lies beside the program, wherever that is; a missing or damaged one is noticed', () => {
    const top = fs.mkdtempSync(path.join(os.tmpdir(), 'emw-live-')), dir = path.join(top, 'Käse (1) & more'); places.push(top); fs.mkdirSync(dir); const exe = path.join(dir, 'mwcli'), data = path.join(dir, 'live540.dat'), q = { chips: eight(25), seat: 3, hero: 'AsKs' }
    fs.copyFileSync(EXE, exe); fs.chmodSync(exe, 0o755); let r = run(line(q), exe, { cwd: path.dirname(DATA) }); assert.equal(r.status, 4, 'not the file of the working folder'); assert.match(r.stderr, /live540\.dat/); assert.equal(r.stdout, '')
    fs.copyFileSync(DATA, data); assert.deepEqual(ask(q, exe, { cwd: '/' }).choices, ask(q).choices)
    const size = fs.statSync(data).size; fs.truncateSync(data, size - 1000); r = run(line(q), exe); assert.equal(r.status, 4, 'too short'); fs.truncateSync(data, 5); assert.equal(run(line(q), exe).status, 4, 'nearly empty')
    fs.copyFileSync(DATA, data); const f = fs.openSync(data, 'r+'); fs.writeSync(f, 'X', 0); fs.closeSync(f); assert.equal(run(line(q), exe).status, 4, 'another kind of file')
  })
})
