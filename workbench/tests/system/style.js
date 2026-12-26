'use strict'
// How do the three versions of the solver play? Not a test, there is nothing to pass. Four tables play practice hands with the real solver
// through the app's own parts: 5.41, 5.40 and 5.39 with the same cards. Measured is how often players take part, raise, go
// all-in and show their cards, how long a decision takes, and how far the estimates are from what the chips really brought.
//   node tests/system/style.js <built app folder> <seconds for each setting and solver> <result.json>
const fs = require('node:fs'), path = require('node:path'), [, , program, seconds, out] = process.argv
if (!program || !(Number(seconds) > 0) || !out) { console.error('node tests/system/style.js <built app folder> <seconds for each setting and solver> <result.json>'); process.exit(2) }
const app = path.resolve(program), { Solver } = require(path.join(app, 'service/solver.js')), { Session } = require(path.join(app, 'service/session.js')), { History } = require(path.join(app, 'service/history.js'))
const SETTINGS = [{ seats: 8, stackBB: 25 }, { seats: 6, stackBB: 50 }, { seats: 8, stackBB: 100 }, { seats: 2, stackBB: 25 }], TABLES = 4, SEED = 20261224
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), tenth = (x) => Math.round(10 * x) / 10, percent = (n, of) => of ? tenth(100 * n / of) : null

/** Mean of a list, and half the width of its 95 % range. */
function mean(list) {
  const m = list.reduce((a, x) => a + x, 0) / list.length, v = list.reduce((a, x) => a + (x - m) ** 2, 0) / (list.length - 1)
  return list.length > 1 ? { mean: tenth(m), plusMinus: tenth(1.96 * Math.sqrt(v / list.length)) } : null
}

async function one(solver, { seats, stackBB }, version) {
  const history = new History({}), session = new Session({ solver, history }), made = new Map(), hands = [], key = (x) => x.table + '/' + x.hand, add = history.add.bind(history), hand = history.hand.bind(history)
  history.add = (d) => { if (!made.has(key(d))) made.set(key(d), []); made.get(key(d)).push(d); add(d) }; history.hand = (h) => { hands.push(h); hand(h) }
  session.start({ tables: TABLES, mode: 'practice', seats, stackBB, speed: 'max', seed: SEED, solver: version }); await wait(seconds * 1000)
  if (!session.playing) throw new Error('Play has stopped: ' + JSON.stringify(session.view().session.reason)); session.stop()
  const of = (h) => made.get(key(h)) || [], all = hands.flatMap(of), before = (d) => d.street === 'preflop', { late, refused } = session.summary().totals, times = all.map((d) => d.ms).sort((a, b) => a - b)
  // One entry for each player in each hand: what did this player do with it?
  const each = hands.flatMap((h) => h.players.map((p) => { const own = of(h).filter((d) => d.seat === p.seat); return { in: own.some((d) => before(d) && d.paid > 0), raised: own.some((d) => before(d) && d.type === 'raise'), allIn: own.some((d) => d.allIn), shown: h.showdown && !own.some((d) => d.type === 'fold') } }))
  const share = (what) => percent(each.filter((x) => x[what]).length, each.length)
  // Everything bet or called: the estimate is the gain compared with folding, and folding would have kept exactly these chips.
  const allIn = (type) => {
    const list = hands.flatMap((h) => of(h).filter((d) => d.type === type && d.allIn).map((d) => ({ said: d.value / d.bb, got: (h.players.find((p) => p.seat === d.seat).stack - d.paid) / d.bb, called: of(h).some((x) => x.id > d.id && x.type !== 'fold') })))
    return list.length ? { number: list.length, estimatedBB: mean(list.map((c) => c.said)), realBB: mean(list.map((c) => c.got)), tooHighByBB: mean(list.map((c) => c.said - c.got)), ...(type === 'raise' ? { calledPercent: percent(list.filter((c) => c.called).length, list.length) } : {}) } : { number: 0 }
  }
  return { solver: version, seats, stackBB, hands: hands.length, handsWithAllInPercent: percent(hands.filter((h) => of(h).some((d) => d.allIn)).length, hands.length), handsWithAllInBeforeFlopPercent: percent(hands.filter((h) => of(h).some((d) => d.allIn && before(d))).length, hands.length),
    eachPlayerPercent: { putsChipsInBeforeFlop: share('in'), raisesBeforeFlop: share('raised'), goesAllIn: share('allIn'), showsCards: share('shown') }, handsThatReachTheFlopPercent: percent(hands.filter((h) => h.board.length >= 3 && of(h).some((d) => !before(d))).length, hands.length),
    decisions: all.length, late, refused, decisionTimeMs: { p50: tenth(times[times.length >> 1]), p95: tenth(times[Math.floor(times.length * 0.95)]), max: tenth(times.at(-1)) }, notLearnedPercent: version !== '5.39' ? percent(all.filter((d) => d.learned === false).length, all.length) : undefined,
    averagePotBB: tenth(hands.reduce((a, h) => a + h.pot / h.bb, 0) / hands.length), betsWithEverything: allIn('raise'), callsWithEverything: allIn('call') }
}

;(async () => {
  const info = JSON.parse(fs.readFileSync(path.join(app, 'build.json'), 'utf8')), { file, sha256, version, build, data } = info.solver
  const solver = new Solver({ exe: path.join(app, file), sha256, build, version, data: data.map((d) => ({ ...d, file: path.join(app, d.file) })) }), settings = []
  await solver.verify(); const check = await solver.selfTest(); if (!check.ok) throw new Error('The solver does not work: ' + check.text)
  for (const s of SETTINGS) for (const v of ['5.41', '5.40', '5.39']) { const r = await one(solver, s, v); settings.push(r); console.log(JSON.stringify(r)) }
  fs.writeFileSync(out, JSON.stringify({ about: 'How the solver plays: practice hands, four tables, the same cards for all three versions', solver: info.solver, build: info.build, seed: SEED, secondsForEach: Number(seconds), settings }, null, 1) + '\n'); process.exit(0)
})().catch((e) => { console.error(e); process.exit(1) })
