'use strict'
// Does the study library teach the right things? Plays about which the usual books on no-limit hold'em agree, judged by the app's own question and judge functions like a decision of the user: none of them may be called a big mistake,
// and hardly any a mistake. The list was fixed before the first result was seen; a play that is judged badly stays in it and is named in the report.
//   node tests/library/textbook.js <solver program, with live541.dat beside it> [effort]
const { spawnSync } = require('node:child_process'), spot = require('../../app/service/library/spot.js'), judging = require('../../app/service/library/judge.js'), ranges = require('../../app/service/library/ranges.js')
spot.useRanges((t) => ranges.readRange(t))

const F = { type: 'fold' }, C = { type: 'call' }, K = { type: 'check' }, R = (x) => ({ type: 'raise', amount: Math.round(x * 100) })
// Dealer 0. Six players: SB 1, BB 2, UTG 3, HJ 4, CO 5, BTN 0. Eight players: SB 1, BB 2, UTG 3 to CO 7, BTN 0. Two players: SB 0, BB 1.
const cash = (n, depth) => ({ kind: 'cash', sb: 50, bb: 100, ante: 0, anteType: 'none', dealer: 0, prizes: null, others: null, straddle: 0, rakePercent: 0, rakeCapBB: 0, stacks: Array.from({ length: 8 }, (_, i) => i < n ? Math.round(depth * 100) : 0) })
const tournament = (n, depth) => ({ ...cash(n, depth), kind: 'tournament', ante: 100, anteType: 'big' }), six = cash(6, 100)
const called = [F, F, F, R(2.5), F, C], flop = [...called, K], three = [F, R(2.5), C, F, F, C]      // the button raises to 2.5 BB and the big blind calls: 5.5 BB; or HJ raises, CO and the big blind call: 8 BB
const PLAYS = [
  // before the flop, six players with 100 BB
  ['UTG AA raises to 2.5', six, 3, 'AhAd', '', [], R(2.5)], ['UTG KK raises to 2.5', six, 3, 'KhKd', '', [], R(2.5)], ['UTG AKs raises to 2.5', six, 3, 'AhKh', '', [], R(2.5)], ['HJ AKo raises to 2.5', six, 4, 'AhKd', '', [F], R(2.5)], ['CO AQs raises to 2.5', six, 5, 'AhQh', '', [F, F], R(2.5)],
  ['BTN 88 raises to 2.5', six, 0, '8h8d', '', [F, F, F], R(2.5)], ['BTN KQs raises to 2.5', six, 0, 'KhQh', '', [F, F, F], R(2.5)], ['SB A9s raises to 3', six, 1, 'Ah9h', '', [F, F, F, F], R(3)], ['UTG 72o folds', six, 3, '7h2d', '', [], F], ['HJ J4o folds', six, 4, 'Jh4d', '', [F], F], ['BTN 72o folds', six, 0, '7h2d', '', [F, F, F], F],
  ['BTN QQ re-raises CO to 8', six, 0, 'QhQd', '', [F, F, R(2.5)], R(8)], ['BTN AKo re-raises CO to 8', six, 0, 'AhKd', '', [F, F, R(2.5)], R(8)], ['SB KK re-raises BTN to 11', six, 1, 'KhKd', '', [F, F, F, R(2.5)], R(11)], ['BB AA re-raises BTN to 11', six, 2, 'AhAd', '', [F, F, F, R(2.5), F], R(11)],
  ['BB T9s calls BTN 2.5', six, 2, 'Th9h', '', [F, F, F, R(2.5), F], C], ['BB 72o folds to UTG 2.5', six, 2, '7h2d', '', [R(2.5), F, F, F, F], F], ['BB QQ squeezes BTN and SB to 13', six, 2, 'QhQd', '', [F, F, F, R(2.5), C], R(13)], ['CO KK raises a limp by UTG to 4.5', six, 5, 'KhKd', '', [C, F], R(4.5)], ['BB 32o checks after a limp by SB', six, 2, '3h2d', '', [F, F, F, F, C], K],
  ['CO AA re-raises again to 20', six, 5, 'AhAd', '', [F, F, R(2.5), R(8), F, F], R(20)], ['UTG KK re-raises again to 20', six, 3, 'KhKd', '', [R(2.5), F, F, R(8), F, F], R(20)], ['CO AQs calls a re-raise to 8', six, 5, 'AhQh', '', [F, F, R(2.5), R(8), F, F], C], ['CO 76o folds to a re-raise to 8', six, 5, '7h6d', '', [F, F, R(2.5), R(8), F, F], F], ['UTG QJo folds to a re-raise to 9', six, 3, 'QhJd', '', [R(2.5), F, F, R(9), F, F], F],
  // other depths and numbers of players
  ['25 BB, ante: UTG AKo raises to 2.1', tournament(8, 25), 3, 'AhKd', '', [], R(2.1)], ['25 BB, ante: CO AQo raises to 2.1', tournament(8, 25), 7, 'AhQd', '', [F, F, F, F], R(2.1)], ['25 BB, ante: BTN A9o raises to 2.1', tournament(8, 25), 0, 'Ah9d', '', [F, F, F, F, F], R(2.1)], ['25 BB, ante: BB KTs calls BTN 2.1', tournament(8, 25), 2, 'KhTh', '', [F, F, F, F, F, R(2.1), F], C],
  ['25 BB, ante: BTN 99 goes all-in over CO 2.1', tournament(8, 25), 0, '9h9d', '', [F, F, F, F, R(2.1)], R(25)], ['25 BB, ante: BB 72o folds to UTG 3', tournament(8, 25), 2, '7h2d', '', [R(3), F, F, F, F, F, F], F], ['10 BB, ante: SB A5s goes all-in', tournament(8, 10), 1, 'Ah5h', '', [F, F, F, F, F, F], R(10)], ['8 BB, ante: CO KQs goes all-in', tournament(8, 8), 7, 'KhQh', '', [F, F, F, F], R(8)],
  ['6 BB, ante: BTN A2o goes all-in', tournament(8, 6), 0, 'Ah2d', '', [F, F, F, F, F], R(6)], ['10 BB, ante: BTN 72o folds', tournament(8, 10), 0, '7h2d', '', [F, F, F, F, F], F], ['40 BB: UTG AKo raises to 2.2', cash(6, 40), 3, 'AhKd', '', [], R(2.2)], ['40 BB: BTN AJo raises to 2.2', cash(6, 40), 0, 'AhJd', '', [F, F, F], R(2.2)], ['40 BB: CO TT raises to 2.2', cash(6, 40), 5, 'ThTd', '', [F, F], R(2.2)],
  ['40 BB, two players: AKo raises to 2.2', cash(2, 40), 0, 'AhKd', '', [], R(2.2)], ['100 BB, two players: AKo raises to 2.5', cash(2, 100), 0, 'AhKd', '', [], R(2.5)], ['200 BB: CO AKo raises to 2.5', cash(6, 200), 5, 'AhKd', '', [F, F], R(2.5)],
  // after the flop: the button against the big blind
  ['BTN AKo on K72 bets a third', six, 0, 'AhKd', 'Kc7h2s', flop, R(1.8)], ['BTN AKo on K72 bets half', six, 0, 'AhKd', 'Kc7h2s', flop, R(2.75)], ['BTN AA on 952 bets three quarters', six, 0, 'AhAd', '9c5h2s', flop, R(4.1)], ['BTN 77 (a set) on K72 bets a third', six, 0, '7s7d', 'Kc7h2s', flop, R(1.8)], ['BTN KQs (top pair) on Q83 bets three quarters', six, 0, 'KhQh', 'Qc8d3s', flop, R(4.1)],
  ['BTN A5s (flush draw) on K72 bets a third', six, 0, 'Ah5h', 'Kh7h2s', flop, R(1.8)], ['BTN TT on AK3 checks', six, 0, 'ThTd', 'AcKh3s', flop, K], ['BB K9o checks to the raiser on K72', six, 2, 'Kd9s', 'Kc7h2s', called, K],
  ['BB K9o on K72 calls a third', six, 2, 'Kd9s', 'Kc7h2s', [...flop, R(1.8)], C], ['BB A7o on K72 calls a third', six, 2, 'Ad7s', 'Kc7h2s', [...flop, R(1.8)], C], ['BB 98s (flush draw) on K72 calls half', six, 2, '9h8h', 'Kh7h2s', [...flop, R(2.75)], C], ['BB 77 (a set) on K72 raises a third to 7', six, 2, '7s7d', 'Kc7h2s', [...flop, R(1.8)], R(7)],
  ['BB 43o on K72 folds to a third', six, 2, '4d3s', 'Kc7h2s', [...flop, R(1.8)], F], ['BB QJo on K72 folds to three quarters', six, 2, 'QdJs', 'Kc7h2s', [...flop, R(4.1)], F],
  ['BTN AKo bets the turn, two thirds', six, 0, 'AhKd', 'Kc7h2s4d', [...flop, R(1.8), C, K], R(6)], ['BTN AA bets the turn, two thirds', six, 0, 'AhAd', '9c5h2sJd', [...flop, R(2.75), C, K], R(7.3)], ['BB KTo calls the turn, two thirds', six, 2, 'KdTs', 'Kc7h2s4d', [...flop, R(1.8), C, K, R(6)], C], ['BB A2o folds the turn to a whole pot', six, 2, 'Ad2c', 'Kc7h2s9d', [...flop, R(2.75), C, K, R(11)], F],
  ['BTN AA bets the river, two thirds', six, 0, 'AhAd', '9c5h2sJd3c', [...flop, R(2.75), C, K, K, K], R(7.3)], ['BB A5s (highest flush) raises the river', six, 2, 'Ah5h', 'Kh7h2s4d9h', [...flop, R(1.8), C, K, K, K, R(6)], R(18)], ['BB 86s (missed) folds the river to a whole pot', six, 2, '8h6h', 'Kh7h2s4dQc', [...flop, R(1.8), C, K, R(6), C, K, R(21)], F], ['BB KTo calls the river, a third', six, 2, 'KdTs', 'Kc7h2s4d9s', [...flop, R(1.8), C, K, K, K, R(3)], C],
  // three players on the flop
  ['HJ AQo on Q83, two callers: bets two thirds', six, 4, 'AhQd', 'Qc8d3s', [...three, K], R(5.3)], ['BB 54s on Q83 folds to two thirds', six, 2, '5h4h', 'Qc8d3s', [...three, K, R(5.3), F], F],
]

/** ask: a question of questions.js ({ args, wire, read }) to its answer. Returns { plays, count: { best, fine, small, mistake, big }, list: [{ name, word, alone (the word without the learned strategy as a second witness), sure, lossBB, score, best }] }. */
async function judged(ask, { effort = 3, plays = PLAYS } = {}) {
  const list = [], [blinds, part] = judging.LIMITS.mistake
  for (const [name, at, hero, cards, board, actions, take] of plays) {
    const also = take.type === 'raise' ? [take.amount] : take.type === 'call' ? [1] : [], q = spot.question({ ...at, hero, cards, board, actions }, { version: '5.41', also, effort, id: 5, seed: 1, roll: 500 }), p = q.at
    if (p.actor !== hero) throw new Error(name + ': it is the turn of ' + p.position)
    const j = judging.judge({ answer: q.read(await ask(q)), taken: { type: take.type, amount: take.amount || 0 }, bb: p.bb, pot: p.pot, most: p.cap || Infinity, open: !p.view.currentBet })
    list.push({ name, word: j.word, sure: j.sure, lossBB: Math.round(j.lossBB * 100) / 100, calculatedBB: Math.round(j.loss * 100) / 100, alone: !j.capped ? j.word : j.loss <= Math.max(blinds, part * p.pot / p.bb) ? 'mistake' : 'big', kind: take.type, bestKind: j.best.type, score: Math.round(j.score), best: judging.doing(j.best, { bb: p.bb, open: !p.view.currentBet, allIn: p.legal.maxRaiseTo }) })
  }
  return { plays: list.length, count: judging.total(list.map((x) => ({ ...x }))).count, list }
}
/**
 * What a version of the solver does itself in these situations, asked without a size of ours: how often it takes the same kind of action (folds, checks or calls, bets or raises) as the books. 5.39 tells only what it does this time.
 * Returns { plays, agrees: mean share in percent, mostly: plays in which it is every second case or more, list: [{ name, kind, share in percent, folds in percent }] }.
 */
async function played(ask, { version = '5.41', effort = 2, plays = PLAYS } = {}) {
  const list = [], kind = (x) => x.type === 'check' ? 'call' : x.type
  for (const [name, at, hero, cards, board, actions, take] of plays) {
    const q = spot.question({ ...at, hero, cards, board, actions }, { version, effort, id: 5, seed: 1, roll: 500 }), a = q.read(await ask(q)), told = a.choices.some((x) => x.share !== null)
    const share = told ? a.choices.reduce((n, x) => n + (kind(x) === kind(take) ? x.share || 0 : 0), 0) / 10 : kind(a) === kind(take) ? 100 : 0; list.push({ name, kind: kind(take), share: Math.round(share * 10) / 10, folds: told ? a.choices.reduce((n, x) => n + (x.type === 'fold' ? x.share || 0 : 0), 0) / 10 : a.type === 'fold' ? 100 : 0 })
  }
  return { plays: list.length, agrees: Math.round(10 * list.reduce((n, x) => n + x.share, 0) / list.length) / 10, mostly: list.filter((x) => x.share >= 50).length, list }
}
/** Asks a solver program directly, one process for each question. */
const program = (exe) => (q) => { const r = spawnSync(exe, q.args, { input: q.wire + '\n', encoding: 'utf8', maxBuffer: 1 << 24 }); if (r.status !== 0) throw new Error(r.status + ' ' + r.stderr); return JSON.parse(r.stdout) }

module.exports = { PLAYS, judged, played, program }
if (require.main === module) judged(program(process.argv[2]), { effort: Number(process.argv[3] || 3) }).then(({ list, count }) => {
  for (const x of list) console.log(x.name.padEnd(50) + x.word.padEnd(9) + String(x.score).padStart(4) + (x.word === 'best' ? '' : '   ' + x.best + ', ' + x.calculatedBB.toFixed(2) + ' BB more, ' + x.sure)); console.log(JSON.stringify(count))
})
