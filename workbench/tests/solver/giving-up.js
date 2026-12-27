'use strict'
// Does solver 5.41 give up too often? Somebody raises in a way that the solver itself seldom does, and knows its answers: how much more does that bring than what the solver itself would do in that seat? Whole decisions, as at the table.
//   node tests/solver/giving-up.js <mwcli> <result.json> [effort 0..4]
// Found in the second examination of the solver, 26 December 2026: against raises of more than half of a stack, raises over a call, third and fourth raises, and before a jump in the prizes, everybody gave up far too often, so such a
// raise brought up to 1.7 big blinds per hand. Ace-king gave up against a first all-in with 25 big blinds, although by the solver's own estimate a call wins about five. And on dry flops the big blind bet half of its hands
// into the raiser and gave nearly all of them up again. The limits below are what may be left. Chance makes a gain a little too large, never too small: of two values that are the same, one always looks better.
// The first repair went too far in places, found in the third examination on 27 December 2026: between two players the big blind called a first raise to six big blinds with king-two, so somebody who raises so with good hands
// alone won .1 big blinds per hand more than usual. With a big blind that was all-in from posting, the small blind called with jack-two. And with prize money the big blind went all-in with nine of ten hands against a raise of a
// third of the stack. So this looks at the other side, too: large first raises, and how far the answers move away from the learned ones.
const fs = require('node:fs'), os = require('node:os'), { spawn } = require('node:child_process')
const RANK = '23456789TJQKA', SUIT = 'cdhs', NAMES = { 2: ['BTN/SB', 'BB'], 3: ['BTN', 'SB', 'BB'], 4: ['BTN', 'SB', 'BB', 'CO'], 6: ['BTN', 'SB', 'BB', 'UTG', 'HJ', 'CO'], 8: ['BTN', 'SB', 'BB', 'UTG', 'UTG+1', 'MP', 'HJ', 'CO'] }
const PRIZES = [50, 30, 20], EQUAL = [100, 100, 100], cards = (t) => (t.match(/../g) || []).map((c) => 4 * RANK.indexOf(c[0]) + SUIT.indexOf(c[1]))
const own = (k) => { const a = Math.floor(k / 13), b = k % 13; return a === b ? [4 * a, 4 * a + 1] : a > b ? [4 * a, 4 * b] : [4 * b, 4 * a + 1] }, count = (k) => { const a = Math.floor(k / 13), b = k % 13; return a === b ? 6 : a > b ? 4 : 12 }, name = (k) => { const a = Math.floor(k / 13), b = k % 13; return RANK[Math.max(a, b)] + RANK[Math.min(a, b)] + (a === b ? '' : a > b ? 's' : 'o') }

// what kind, players, big blinds, prizes, who raises, what happened before, the raises in big blinds, what they may bring at most: big blinds per hand, with prizes percent of the prizes
const RAISES = [
  ['a large part of the stack', 6, 20, null, 'BB', 'f f f r2.1 f', [14, 17], 0.05], ['a large part of the stack', 6, 15, null, 'BB', 'f f r2.1 f f', [12.5], 0.05], ['a large part of the stack', 2, 10, null, 'BTN/SB', '', [6, 8], 0.05], ['a large part of the stack', 6, 10, null, 'SB', 'f f f f', [8], 0.05], ['a large part of the stack', 6, 40, null, 'BB', 'f f f r2.1 f', [34], 0.05],
  ['over a call', 6, 15, null, 'SB', 'f f f c', [2.5, 4], 0.25], ['over a call', 6, 25, null, 'BB', 'f f f c f', [2.5, 5.5], 0.25], ['over a call', 6, 100, null, 'BB', 'f f f c f', [5.5], 0.25], ['over a call', 8, 15, null, 'SB', 'f f f f f c', [2.5], 0.25], ['over a call', 6, 15, PRIZES, 'SB', 'f f f c', [4], 0.05],
  ['third raise', 6, 40, null, 'BTN', 'f f f r2.1 f r6.7', [14], 0.3], ['third raise', 6, 25, null, 'BTN', 'f f f r2.1 f r6.7', [13.4], 0.3], ['third raise', 6, 50, null, 'BTN', 'f f f r2.1 f r6.7', [14], 0.3], ['third raise', 6, 100, null, 'SB', 'f f f f r2.5 r9', [18], 0.3], ['third raise', 6, 50, null, 'CO', 'f f r2.1 f f r9.45', [18.9], 0.3], ['third raise', 2, 40, null, 'BTN/SB', 'r2.1 r6.7', [14], 0.3],
  ['a large first raise', 2, 40, null, 'BTN/SB', '', [6], 0.05], ['a large first raise', 2, 25, null, 'BTN/SB', '', [5], 0.03], ['a large first raise', 3, 20, null, 'SB', 'f', [4, 6, 9], 0.05],
  ['before a jump in the prizes', 4, 30, PRIZES, 'BTN', 'f', [2.5, 3], 0.02], ['before a jump in the prizes', 3, 30, [65, 35], 'BTN', '', [3], 0.02], ['before a jump in the prizes', 6, 30, PRIZES, 'BTN', 'f f f', [3], 0.02],
]
// players, big blinds (one number, or each seat), prizes, who decides, what happened before, hands, how often they may give up: at least, at most (per cent)
const HANDS = [
  [6, 20, null, 'BTN', 'a f f', 'AhKh AhKd QhQd JhJd', 0, 10], [6, 25, null, 'CO', 'a f', 'AhKh AhKd QhQd JhJd', 0, 15], [8, 25, null, 'MP', 'a f', 'KhKd QhQd', 0, 15], [6, 40, null, 'BTN', 'a f f', 'QhQd JhJd', 0, 10], [6, 25, null, 'CO', 'a f', 'KhQh 8h8d KhJd', 85, 100],
  [4, [0.7, 8, 25, 8], EQUAL, 'CO', '', 'QhJd Ah8d 6h6d', 60, 100], [4, 4, PRIZES, 'BB', 'a f f', 'Ah8d', 80, 100], [4, [20, 8, 8, 2], PRIZES, 'BB', 'f a f', 'AhKh', 60, 100], [6, 10, PRIZES, 'CO', 'a c', 'JhJd', 80, 100],
  [6, [30, 30, 1, 30, 30, 30], null, 'SB', 'f f f r2.1', 'Jh2d Th6d', 90, 100], [2, 40, null, 'BB', 'r6', 'Kh2d Qh7d', 90, 100],
  [4, [8, 8, 8, 0.7], PRIZES, 'BTN', 'c', 'Ah9d', 0, 10], [4, [8, 8, 8, 0.7], null, 'BTN', 'c', 'Ah9d KhJh', 0, 10],
]
// With prize money against a raise of an unusual size: players, big blinds, prizes, who answers, what happened before, how many more of all their hands than the strategy has learned they may raise again with at most, and give up at most (points of 100)
const ANSWERS = [[4, 15, PRIZES, 'BB', 'f f r5', 20, 15], [4, 20, PRIZES, 'BB', 'f f r6', 20, 15], [3, 20, [65, 35], 'BB', 'f r8', 20, 15], [4, 30, PRIZES, 'BB', 'f f r8', 20, 15], [6, 15, PRIZES, 'BB', 'r3 f f f f', 20, 15]]
// The big blind after a call against the button: boards on which it bet about half of its hands into the raiser, none of them a good pair
const FLOPS = ['Kd5s2c', 'Ks3h2d', 'Ah6c5d', 'Ac3h2d'], FLOP = { players: 6, bb: 40, seat: 'BB', actions: 'f f f r2.1 f c', hands: 60, most: 25 }

async function giving(exe, { raises = RAISES, hands = HANDS, answers = ANSWERS, flops = FLOPS, effort = 3, tell = () => {}, parallel = os.cpus().length } = {}) {
  let busy = 0; const queue = [], slot = async (work) => { if (busy >= parallel) await new Promise((r) => queue.push(r)); busy++; try { return await work() } finally { busy--; queue.shift()?.() } }
  const ask = (mode, text) => slot(() => new Promise((done, fail) => { const p = spawn(exe, [mode]); let out = '', why = ''; p.stdout.on('data', (x) => { out += x }); p.stderr.on('data', (x) => { why += x }); p.on('error', fail); p.on('close', (code) => { if (code !== 0) return fail(new Error((why || 'exit ' + code) + ' ' + text)); try { done(JSON.parse(out)) } catch (e) { fail(e) } }); p.stdin.end(text + '\n') }))
  const question = (players, bb, prizes, by, actions, hero, board = '', also = []) => {
    const chips = Array.from({ length: 8 }, (_, i) => i < players ? Math.round(100 * (Array.isArray(bb) ? bb[i] : bb)) : 0), steps = actions.split(' ').filter(Boolean).flatMap((w) => w === 'f' ? [0, 0] : w === 'c' ? [1, 0] : [2, w === 'a' ? 0 : Math.round(100 * Number(w.slice(1)))]), seat = NAMES[players].indexOf(by)
    let turn = players > 3 ? 3 : 0; for (let i = 0; i < steps.length; i += 2) { if (steps[i] === 2 && !steps[i + 1]) steps[i + 1] = chips[turn] - 10; turn = (turn + 1) % players }      // an all-in is only used where nobody has acted twice
    const b = cards(board), h = [1, 500, 7, 50, 100, 10, 0, 0, 0, 0, 0, seat, ...chips, ...hero, b.length, ...b, steps.length / 2, ...steps]
    return ['hand ' + h.length + ' ' + h.join(' '), ...(prizes ? ['prizes ' + prizes.length + ' ' + prizes.join(' ')] : []), ...(also.length ? ['also ' + also.length + ' ' + also.map((x) => Math.round(100 * x)).join(' ')] : []), 'effort 1 ' + effort].join('\n')
  }
  const out = { effort, raises: [], hands: [], answers: [], flops: [] }
  for (const [kind, players, bb, prizes, by, actions, sizes, most] of raises) {      // all hands that the raiser can have here after what he did before
    const w = (await ask('--node541', question(players, bb, prizes, by, actions, [-1, -1]))).ranges[NAMES[players].indexOf(by)], gain = sizes.map(() => 0), top = sizes.map(() => []); let all = 0
    await Promise.all(w.map(async (x, k) => {
      const weight = count(k) * x / 1000; if (weight < 0.02) return; const a = await ask('--live541', question(players, bb, prizes, by, actions, own(k), '', sizes)), best = Math.max(...a.choices.filter((c) => !c.also).map((c) => c.value)); all += weight
      sizes.forEach((to, i) => { const c = a.choices.find((y) => y.also && y.amount === Math.round(100 * to)), more = c ? (c.value - best) / (prizes ? 1 : 100) : 0; if (more > 0) { gain[i] += weight * more; top[i].push([weight * more, name(k) + ' ' + more.toFixed(2)]) } })
    }))
    sizes.forEach((to, i) => { const brings = Math.round(gain[i] / all * 1e4) / 1e4, row = { kind, players, bb, prizes, by, before: actions, to, unit: prizes ? 'percent of the prizes' : 'BB', gain: brings, limit: most, ok: brings <= most, most: top[i].sort((x, y) => y[0] - x[0]).slice(0, 3).map((x) => x[1]) }; out.raises.push(row); tell(row) })
  }
  for (const [players, bb, prizes, by, actions, list, least, most] of hands) for (const hero of list.split(' ').filter(Boolean)) {
    const a = await ask('--live541', question(players, bb, prizes, by, actions, cards(hero))), folds = (a.choices.find((c) => c.type === 'fold') || { share: 0 }).share / 10, row = { players, bb, prizes, by, before: actions, hero, givesUp: folds, least, most, ok: folds >= least && folds <= most }; out.hands.push(row); tell(row)
  }
  for (const [players, bb, prizes, by, actions, again, gives] of answers) {      // what they do with all their hands, and what the strategy has learned
    const w = (await ask('--node541', question(players, bb, prizes, by, actions, [-1, -1]))).ranges[NAMES[players].indexOf(by)], did = [0, 0], learned = [0, 0]; let all = 0
    await Promise.all(w.map(async (x, k) => { const weight = count(k) * x / 1000; if (weight < 0.02) return; const a = await ask('--live541', question(players, bb, prizes, by, actions, own(k))); all += weight; for (const c of a.choices) if (c.type !== 'call') { did[+(c.type === 'fold')] += weight * c.share / 10; learned[+(c.type === 'fold')] += weight * c.learned / 10 } }))
    const part = (x) => Math.round(10 * x / all) / 10, row = { players, bb, prizes, by, before: actions, raisesAgain: part(did[0]), raisesAgainLearned: part(learned[0]), givesUp: part(did[1]), givesUpLearned: part(learned[1]), again, gives }; row.ok = row.raisesAgain - row.raisesAgainLearned <= again && row.givesUp - row.givesUpLearned <= gives; out.answers.push(row); tell(row)
  }
  for (const board of flops) {      // how often it bets, and with hands that the strategy hardly ever bets: never
    const f = FLOP, node = await ask('--node541', question(f.players, f.bb, null, f.seat, f.actions, [-1, -1], board)), w = node.ranges[NAMES[f.players].indexOf(f.seat)], list = []; let all = 0
    for (let b = 1, k = 0; b < 52; b++) for (let a = 0; a < b; a++, k++) if (w[k] > 0) { all += w[k]; list.push([all, a, b]) }
    let bets = 0, learned = 0, never = 0; await Promise.all(Array.from({ length: f.hands }, async (_, i) => { const [, a, b] = list.find((x) => x[0] >= all * (i + 0.5) / f.hands), r = await ask('--live541', question(f.players, f.bb, null, f.seat, f.actions, [a, b], board)), bet = r.choices.filter((c) => c.type === 'raise'), x = bet.reduce((n, c) => n + c.share, 0) / 10, y = bet.reduce((n, c) => n + c.learned, 0) / 10; bets += x / f.hands; learned += y / f.hands; if (y < 9.5 && x > 0) never++ }))
    const row = { board, bets: Math.round(10 * bets) / 10, learned: Math.round(10 * learned) / 10, neverLearned: never, most: f.most, ok: bets <= f.most && never === 0 }; out.flops.push(row); tell(row)
  }
  const most = (prizes) => Math.max(0, ...out.raises.filter((x) => Boolean(x.prizes) === prizes).map((x) => x.gain)); out.mostBB = most(false); out.mostPercent = most(true)
  out.ok = [...out.raises, ...out.hands, ...out.answers, ...out.flops].every((x) => x.ok); return out
}
module.exports = { giving, RAISES, HANDS, ANSWERS, FLOPS }

if (require.main === module) {
  const [exe, file, effort = '3'] = process.argv.slice(2); if (!exe || !file) { console.error('node tests/solver/giving-up.js <mwcli> <result.json> [effort 0..4]'); process.exit(2) }
  const spot = (r) => r.players + ' players, ' + r.bb + ' BB' + (r.prizes ? ', prizes ' + r.prizes.join('/') : '') + ', ' + (r.before || 'first') + ', ' + r.by
  const tell = (r) => console.log((r.ok ? '  ' : 'X ') + (r.kind ? r.kind + ': ' + spot(r) + ' raises to ' + r.to + ': brings ' + r.gain + ' ' + r.unit + ' per hand (limit ' + r.limit + '); most: ' + r.most.join(', ') : r.again ? spot(r) + ' raises again with ' + r.raisesAgain + ' % of all hands (learned ' + r.raisesAgainLearned + ' %, at most ' + r.again + ' points more), gives up ' + r.givesUp + ' % (learned ' + r.givesUpLearned + ' %, at most ' + r.gives + ' points more)' : r.board ? 'flop ' + r.board + ': bets ' + r.bets + ' % (learned ' + r.learned + ' %), with hands that it has not learned to bet: ' + r.neverLearned : spot(r) + ' with ' + r.hero + ' gives up in ' + r.givesUp + ' % (' + r.least + ' to ' + r.most + ')'))
  giving(exe, { effort: Number(effort), tell }).then((r) => { fs.writeFileSync(file, JSON.stringify(r, null, 1) + '\n'); console.log(r.ok ? 'passed' : 'FAILED'); process.exitCode = r.ok ? 0 : 1 }, (e) => { console.error(e.message); process.exitCode = 1 })
}
