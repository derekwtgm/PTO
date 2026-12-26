'use strict'
// Every position before the flop, big blind included: how many hands the learned strategy of 5.41 plays there, at many stack depths, asked like the app asks.   node tests/solver/positions.js <mwcli> <result.json>
// It also looks for contradictions. These would be faults: aces that are given up (more than 3 %, the learning leaves small remains), a big blind that gives up although it may check, a later seat that opens clearly fewer hands
// than the one before it (the small blind left out: it plays on without position), and somebody who may raise again after a small raise and never does (less than 1 % of the hands): once, with 5 to 15 big blinds, a small raise
// was answered like an all-in, only with folding and calling. Only counted: a better pair that is played clearly less than the next worse one (rare hands are learned last).
const fs = require('node:fs'), { spawnSync } = require('node:child_process')
const RANK = '23456789TJQKA', NAMES = { 2: ['BTN/SB', 'BB'], 3: ['BTN', 'SB', 'BB'], 6: ['BTN', 'SB', 'BB', 'UTG', 'HJ', 'CO'], 8: ['BTN', 'SB', 'BB', 'UTG', 'UTG+1', 'MP', 'HJ', 'CO'] }
const DEPTHS = [3, 5, 8, 10, 12, 15, 20, 25, 40, 60, 100, 200, 300], BETWEEN = [3, 4, 5, 6.3, 8, 9, 10, 12.5, 14, 15, 17, 20, 22, 25, 32, 40, 60, 100, 200, 300], PRIZES = [5000, 3000, 2000], PAIR = (r) => r * 14, count = (k) => { const a = Math.floor(k / 13), b = k % 13; return a === b ? 6 : a > b ? 4 : 12 }, one = (x) => Math.round(10 * x) / 10

function positions(exe, tell = () => {}) {
  let asked = 0; const result = { asked: 0, faults: [], unevenPairs: 0, pairs: 0, acesGivenUp: 0, opens: [], bigBlind: [], squeeze: [], again: { asked: 0, least: 100, where: '' } }
  /** The shares of all 169 hands at a decision: everybody has the same chips; actions as [kind, hundredths of a big blind]. */
  const node = (players, bb, seat, actions, prizes) => {
    const hand = [1, 0, 1, 50, 100, 10, 0, 0, 0, 0, 0, seat, ...Array.from({ length: 8 }, (_, i) => i < players ? Math.round(bb * 100) : 0), -1, -1, 0, actions.length, ...actions.flat()], r = spawnSync(exe, ['--node541'], { input: 'hand ' + hand.length + ' ' + hand.join(' ') + '\n' + (prizes ? 'prizes ' + PRIZES.length + ' ' + PRIZES.join(' ') + '\n' : ''), encoding: 'utf8', maxBuffer: 1 << 26 })
    if (r.status !== 0) throw new Error(players + ' players, ' + bb + ' BB, seat ' + seat + ': ' + r.stderr); asked++; return JSON.parse(r.stdout)
  }
  const share = (a, wanted) => { let n = 0, all = 0; for (let k = 0; k < 169; k++) { all += count(k); a.choices.forEach((c, i) => { if (wanted(c)) n += count(k) * a.shares[i][k] / 1000 }) } return one(100 * n / all) }
  const summary = (a) => ({ plays: share(a, (c) => c.type !== 'fold'), calls: share(a, (c) => c.type === 'call' || c.type === 'check'), raises: share(a, (c) => c.type === 'raise' && c.amount < a.maxRaiseTo), allIn: share(a, (c) => c.type === 'raise' && c.amount >= a.maxRaiseTo) })
  const folds = (a, k) => { const i = a.choices.findIndex((c) => c.type === 'fold'); return i < 0 ? 0 : a.shares[i][k] / 1000 }, aces = (a, where) => { const f = folds(a, 168); result.acesGivenUp = Math.max(result.acesGivenUp, f); if (f > 0.03) result.faults.push('aces are given up in ' + one(100 * f) + ' %: ' + where) }

  for (const players of [8, 6, 3, 2]) for (const bb of DEPTHS) {
    const names = NAMES[players], order = players === 2 ? [0] : [...Array.from({ length: players - 3 }, (_, i) => i + 3), 0, 1], big = players === 2 ? 1 : 2, at = players + ' players, ' + bb + ' BB'; let before = null
    order.forEach((seat, i) => {      // everybody before has folded
      const left = order.slice(0, i).map(() => [0, 0]), rest = order.slice(i + 1).map(() => [0, 0]), a = node(players, bb, seat, left), s = summary(a); result.opens.push({ players, bb, position: names[seat], ...s }); aces(a, names[seat] + ', ' + at)
      for (let r = 1; r < 13; r++) { result.pairs++; result.unevenPairs += folds(a, PAIR(r)) > folds(a, PAIR(r - 1)) + 0.1 }
      if (before && names[seat] !== 'SB' && s.plays < before.plays - 3) result.faults.push(names[seat] + ' opens ' + s.plays + ' % of the hands, the seat before it ' + before.plays + ' %: ' + at); before = s
      // the big blind against a raise of this seat to 2.5 big blinds, and against its call
      if (bb >= 5) { const b = node(players, bb, big, [...left, [2, 250], ...rest]); aces(b, 'BB against ' + names[seat] + ', ' + at); result.bigBlind.push({ players, bb, against: names[seat], after: 'raise', ...summary(b) }) }
      const c = node(players, bb, big, [...left, [1, 0], ...rest]); if (c.choices.some((x) => x.type === 'fold')) result.faults.push('the big blind gives up a free look against ' + names[seat] + ': ' + at); result.bigBlind.push({ players, bb, against: names[seat], after: 'call', ...summary(c) })
    })
    if (players >= 6 && bb >= 15) { const q = node(players, bb, 0, [[2, 250], [1, 0], ...Array.from({ length: players - 5 }, () => [0, 0])]); aces(q, 'BTN after a raise and a call, ' + at); result.squeeze.push({ players, bb, ...summary(q) }) }
    tell(at)
  }
  // Raising again: the big blind after a raise of every seat to 2, 2.5, 3 and 4 big blinds, and the first raiser after a small second raise by each player behind; at the learned stack depths and between them, for chips and with prize money.
  const again = (players, bb, seat, actions, prizes, where) => { const s = summary(node(players, bb, seat, actions, prizes)), more = one(s.raises + s.allIn), text = where + ', ' + players + ' players, ' + bb + ' BB' + (prizes ? ', prize money' : ''); result.again.asked++; if (more < result.again.least) { result.again.least = more; result.again.where = text } if (more < 1) result.faults.push('hardly ever raises again (' + more + ' %): ' + text) }
  for (const prizes of [false, true]) for (const players of [8, 6, 3, 2]) for (const bb of BETWEEN) {
    const names = NAMES[players], order = players === 2 ? [0] : [...Array.from({ length: players - 3 }, (_, i) => i + 3), 0, 1], big = players === 2 ? 1 : 2, every = [...order, big], pass = (n) => Array.from({ length: n }, () => [0, 0])
    order.forEach((seat, i) => {
      for (const to of [200, 250, 300, 400]) if (to < 90 * bb) again(players, bb, big, [...pass(i), [2, to], ...pass(order.length - i - 1)], prizes, 'BB after a raise to ' + to / 100 + ' by ' + names[seat])
      for (let j = i + 1; j < every.length; j++) for (const to of [460, 670]) if (to < 75 * bb) again(players, bb, seat, [...pass(i), [2, 210], ...pass(j - i - 1), [2, to], ...pass(every.length - j - 1)], prizes, names[seat] + ' after a raise to 2.1 and a second one to ' + to / 100 + ' by ' + names[every[j]])
    })
    tell(players + ' players, ' + bb + ' BB, raising again' + (prizes ? ', prize money' : ''))
  }
  result.asked = asked; result.ok = !result.faults.length; return result
}
module.exports = { positions }

if (require.main === module) {
  const [exe, out] = process.argv.slice(2); if (!exe || !out) { console.error('node tests/solver/positions.js <mwcli> <result.json>'); process.exit(2) }
  const r = positions(exe); fs.writeFileSync(out, JSON.stringify(r, null, 1) + '\n'); console.log(r.asked + ' situations, ' + r.faults.length + ' faults, aces given up in at most ' + one(100 * r.acesGivenUp) + ' %, ' + r.unevenPairs + ' of ' + r.pairs + ' neighbouring pairs the wrong way round; raises again with at least ' + r.again.least + ' % of the hands (' + r.again.where + ')'); for (const x of r.faults) console.log('  ' + x); process.exitCode = r.ok ? 0 : 1
}
