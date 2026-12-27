'use strict'
// A second count of what a raise before the flop brings to somebody who knows the answers of solver 5.41, and how often it gives up against an all-in at the table.
//   node tests/solver/second-count.js <mwcli> <live541.dat> <result.json> [effort 0..4] [earlier mwcli] [earlier mwcli for the all-ins]      (the numbers of an earlier solver stand beside the new ones; without the last one the same solver is asked everything)
//   node tests/solver/second-count.js <as above, with both earlier programs> 2/8        only every eighth place, beginning with the second one, for one of eight computers (.github/workflows/m614-checks.yml)
//   node tests/solver/second-count.js join <result.json> <all these shares ...>
//   node tests/solver/second-count.js same <result.json> <live541.dat> <places> <the same three programs>        the shares were counted by programs that other computers have made from the same source: do the released ones say the same there?
// giving-up.js and small-raises.js ask the solver itself what such a raise is worth. There the others answer by heart, as the learned strategy with its rule for raises does, and a mistake in the values could stay hidden.
// Here everybody who still has to answer decides with every hand they can hold, as at the table, and what the raise brings against these answers is counted with the exact chances of the cards (they stand at the end of live541.dat).
// That is exact when all give up, and when the last one who can still answer an all-in calls it or gives up. Any other raise over the raise counts as an all-in, which the raiser calls or not, whichever is better. After a call it is only
// an estimate, as if nobody bet any more: too good for weak and middle hands, which would have to give up later, and too bad for the best ones. The first one who does not give up is taken as the only opponent.
// What the raiser could win without this raise is still the solver's own estimate, and it varies by chance. So every hand is asked twice, with other random numbers: one answer says whether to raise, the other one what that brings, and the other way round.
// That way luck adds nothing, and a very small gain can also come out a little below zero. Where the solver would make the raise itself with a hand, knowing its answers brings nothing more, so it counts as nothing.
// Nothing here can pass or fail. It is a look from another side; the validation report tells its worst places.
// The first version, of 27 December 2026, was wrong: it took what is won without the raise from the worst choice instead of from giving up when the big blind could check, and with prizes it forgot that the others play on after somebody
// has given up. Two separate reviewers found that. They also found that an all-in over a call of the button is given up far too often at the table, although the strategy knows better by heart. So all-ins of every kind are asked here, too,
// and every raise is also counted against the answers by heart (gainLearned): what the calculation at the table costs or saves there.
const fs = require('node:fs'), os = require('node:os'), { spawn } = require('node:child_process'), { createHash } = require('node:crypto')
const RANK = '23456789TJQKA', KINDS = 169, HANDS = 1326, ANTE = 0.1, NAMES = { 2: ['BTN/SB', 'BB'], 3: ['BTN', 'SB', 'BB'], 4: ['BTN', 'SB', 'BB', 'CO'], 6: ['BTN', 'SB', 'BB', 'UTG', 'HJ', 'CO'], 8: ['BTN', 'SB', 'BB', 'UTG', 'UTG+1', 'MP', 'HJ', 'CO'] }
const PRIZES = [50, 30, 20], TWO = [65, 35], EQUAL = [100, 100, 100], sum = (list) => list.reduce((a, b) => a + b, 0)
const own = (k) => { const a = Math.floor(k / 13), b = k % 13; return a === b ? [4 * a, 4 * a + 1] : a > b ? [4 * a, 4 * b] : [4 * b, 4 * a + 1] }, count = (k) => { const a = Math.floor(k / 13), b = k % 13; return a === b ? 6 : a > b ? 4 : 12 }, name = (k) => { const a = Math.floor(k / 13), b = k % 13; return RANK[Math.max(a, b)] + RANK[Math.min(a, b)] + (a === b ? '' : a > b ? 's' : 'o') }

// players, big blinds, prizes, who raises, what happened before, to how many big blinds
const SPOTS = [
  // first raises, with short and middle stacks
  [4, 15, PRIZES, 'CO', '', 3], [4, 15, PRIZES, 'BTN', 'f', 3], [4, 15, PRIZES, 'SB', 'f f', 3], [4, 10, PRIZES, 'CO', '', 2.5], [4, 25, PRIZES, 'CO', '', 4], [6, 15, PRIZES, 'UTG', '', 3], [6, 20, PRIZES, 'BTN', 'f f f', 4], [3, 15, TWO, 'BTN', '', 3],
  [4, 15, null, 'CO', '', 3], [6, 15, null, 'CO', 'f f', 3], [6, 12, null, 'UTG', '', 3], [2, 8, null, 'BTN/SB', '', 3], [2, 15, null, 'BTN/SB', '', 4], [6, 25, null, 'BTN', 'f f f', 5], [8, 12, null, 'UTG', '', 2.5], [2, 12, null, 'BTN/SB', '', 2.5],
  // second and third raises, raises over a call
  [6, 40, null, 'BTN', 'f f f r2.1 f r6.7', 14], [6, 25, null, 'BTN', 'f f f r2.1 f r6.7', 13.4], [6, 100, null, 'BTN', 'f f f r2.5 f r9', 20], [2, 40, null, 'BTN/SB', 'r2.1 r6.7', 14], [6, 20, null, 'BB', 'f f f r2.1 f', 6.7], [6, 20, null, 'BB', 'f f f r2.1 f', 4.6], [6, 40, null, 'BB', 'f f f r2.1 f', 6.7], [6, 20, null, 'BB', 'f f f r2.1 f', 14],
  [6, 15, null, 'SB', 'f f f c', 3], [6, 25, null, 'BB', 'f f f c f', 4], [6, 15, PRIZES, 'BB', 'f f f c f', 4], [3, 20, TWO, 'BB', 'r2.1 f', 5], [6, 25, PRIZES, 'BB', 'f f f r2.1 f', 6.7], [4, 20, PRIZES, 'BB', 'f r2.1 f', 6.7], [4, 25, PRIZES, 'BB', 'f r2.1 f', 6.7],
  // raises to a fifth of the stack and more
  [4, 15, PRIZES, 'SB', 'f f', 5], [4, 20, PRIZES, 'SB', 'f f', 6], [4, 20, PRIZES, 'SB', 'f f', 12], [4, 30, PRIZES, 'SB', 'f f', 8], [3, 20, TWO, 'SB', 'f', 8], [6, 20, PRIZES, 'SB', 'f f f f', 5], [4, 20, PRIZES, 'BTN', 'f', 6], [4, 20, EQUAL, 'SB', 'f f', 6], [4, 20, null, 'SB', 'f f', 12], [4, 20, null, 'SB', 'f f', 6],
  [2, 40, null, 'BTN/SB', '', 6], [2, 25, null, 'BTN/SB', '', 5], [2, 30, null, 'BTN/SB', '', 5], [2, 100, null, 'BTN/SB', '', 6], [2, 100, null, 'BTN/SB', '', 10], [2, 40, null, 'BTN/SB', '', 4], [3, 20, null, 'SB', 'f', 6], [6, 100, null, 'BTN', 'f f f', 4], [2, 40, null, 'BTN/SB', '', 20], [2, 20, null, 'BTN/SB', '', 10],
]

/** All-ins ("a") at tables of every size: after a call or two, over a first raise with and without a call, as the third and the fourth raise, and as the first one; for chips, and some of them with prizes. */
const ORDER = { 2: ['BTN/SB', 'BB'], 3: ['BTN', 'SB', 'BB'], 4: ['CO', 'BTN', 'SB', 'BB'], 6: ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'], 8: ['UTG', 'UTG+1', 'MP', 'HJ', 'CO', 'BTN', 'SB', 'BB'] }
const before = (n, who, word, by) => ORDER[n].slice(0, ORDER[n].indexOf(by)).map((seat) => seat === who ? word : 'f').join(' '), first = (n) => ORDER[n].slice(0, -1), STACKS = [10, 15, 20, 25, 30, 40, 60, 100, 200]
const ALLINS = [
  ...[2, 3, 4, 6, 8].flatMap((n) => first(n).flatMap((who) => STACKS.map((bb) => ['after a call', n, bb, who, 'BB', before(n, who, 'c', 'BB')]))), ...[4, 6].flatMap((n) => ['CO', 'BTN'].flatMap((who) => STACKS.map((bb) => ['after a call', n, bb, who, 'SB', before(n, who, 'c', 'SB')]))),
  ...[2, 3, 6].flatMap((n) => first(n).flatMap((who) => STACKS.map((bb) => ['over the first raise', n, bb, who, 'BB', before(n, who, 'r2.1', 'BB')]))),
  ...[20, 25, 30, 40, 60, 100, 200].flatMap((bb) => [[2, 'BTN/SB', 'r2.1 r6.7'], [3, 'BTN', 'r2.1 f r6.7'], [6, 'CO', 'f f r2.1 f f r6.7'], [6, 'BTN', 'f f f r2.1 f r6.7'], [6, 'SB', 'f f f f r2.1 r6.7']].map(([n, by, words]) => ['as the third raise', n, bb, 'BB', by, words])),
  ...[2, 3, 6].flatMap((n) => first(n).flatMap((who) => [8, 12, 20, 40, 100].map((bb) => ['as the first raise', n, bb, null, who, before(n, null, '', who)]))),
  ...[40, 60, 100, 200].flatMap((bb) => [[2, 'BTN/SB', 'r2.1 r6.7 r14'], [6, 'CO', 'f f r2.1 f f r6.7 r14'], [6, 'BTN', 'f f f r2.1 f r6.7 r14']].map(([n, who, words]) => ['as the fourth raise', n, bb, who, 'BB', words])),
  ...[[3, 'BTN'], [4, 'CO'], [4, 'BTN'], [6, 'CO'], [6, 'BTN'], [6, 'SB']].flatMap(([n, who]) => [10, 15, 20, 30, 40].map((bb) => ['with prizes, after a call', n, bb, who, 'BB', before(n, who, 'c', 'BB'), PRIZES])),
  ...[20, 25, 30, 40, 60].flatMap((bb) => [[6, 'CO', 'f f r2.1 f f r6.7'], [6, 'BTN', 'f f f r2.1 f r6.7']].map(([n, by, words]) => ['with prizes, as the third raise', n, bb, 'BB', by, words, PRIZES])),
  ...[3, 4, 6].flatMap((n) => first(n).flatMap((who) => [8, 12, 20].map((bb) => ['with prizes, as the first raise', n, bb, null, who, before(n, null, '', who), PRIZES]))),
  // two others are in: the first one who does not give up is taken as the only opponent
  ...[10, 20, 30, 50, 100].flatMap((bb) => [[3, 'c c'], [4, 'f c c'], [6, 'f f f c c'], [6, 'f f c c f']].map(([n, words]) => ['after two calls', n, bb, null, 'BB', words])),
  ...[20, 40, 100].flatMap((bb) => [[3, 'r2.1 c'], [4, 'f r2.1 c'], [6, 'f f f r2.1 c'], [6, 'f f r2.1 c f']].map(([n, words]) => ['over a raise and a call', n, bb, null, 'BB', words])),
  ...[15, 25].flatMap((bb) => [[3, 'c c'], [4, 'f c c'], [6, 'f f f c c']].map(([n, words]) => ['with prizes, after two calls', n, bb, null, 'BB', words, PRIZES])), ...[15, 25].flatMap((bb) => [[3, 'r2.1 c'], [4, 'f r2.1 c'], [6, 'f f f r2.1 c']].map(([n, words]) => ['with prizes, over a raise and a call', n, bb, null, 'BB', words, PRIZES])),
  ...[20, 40, 60].flatMap((bb) => [[3, 'BTN'], [6, 'UTG'], [6, 'CO'], [6, 'BTN'], [8, 'UTG']].map(([n, who]) => ['with prizes, over the first raise', n, bb, who, 'BB', before(n, who, 'r2.1', 'BB'), PRIZES])),
].map(([kind, n, bb, answers, by, words, prizes = null]) => Object.assign([n, bb, prizes, by, words, 'a'], { kind, answers }))

/** Of all hands of each kind that do not share a card with one hand of our kind: how many there are, how often ours wins against them, how often both are equal. */
function chances(data) {
  const bytes = Buffer.alloc(KINDS * HANDS * 4), file = fs.openSync(data, 'r'); fs.readSync(file, bytes, 0, bytes.length, fs.fstatSync(file).size - bytes.length); fs.closeSync(file)
  const hands = [], kindOf = ([a, b]) => { const x = a >> 2, y = b >> 2, high = Math.max(x, y), low = Math.min(x, y); return (a & 3) === (b & 3) || x === y ? high * 13 + low : low * 13 + high }, at = (row, k) => bytes.readUInt16LE(2 * (row * HANDS + k)) / 65535
  for (let b = 1; b < 52; b++) for (let a = 0; a < b; a++) hands.push([a, b])
  const ours = []; for (let k = HANDS - 1; k >= 0; k--) ours[kindOf(hands[k])] = hands[k]      // the table has the hand of each kind with the smallest number
  const make = () => Array.from({ length: KINDS }, () => new Float64Array(KINDS)), ways = make(), wins = make(), same = make()
  for (let i = 0; i < KINDS; i++) { hands.forEach((h, k) => { if (h.some((c) => ours[i].includes(c))) return; const j = kindOf(h); ways[i][j]++; wins[i][j] += at(i, k); same[i][j] += at(KINDS + i, k) }); for (let j = 0; j < KINDS; j++) if (ways[i][j]) { wins[i][j] /= ways[i][j]; same[i][j] /= ways[i][j] } }
  const aces = 168, kings = 154, x = wins[aces][kings] + same[aces][kings] / 2; if (Math.abs(x - 0.8195) > 0.002 || Math.abs(wins[kings][aces] + same[kings][aces] / 2 + x - 1) > 0.001) throw new Error('This is not the table of chances: aces against kings ' + x)
  return { ways, wins, same }
}
/** What the chips are worth: themselves, or with prizes percent of the prizes (ICM, every order of finishing). Who is out gets the next place. */
function worth(chips, prizes) {
  if (!prizes) return chips; const out = chips.map(() => 0), all = sum(prizes), left = chips.filter((c) => c > 0).length
  const rec = (alive, place, chance) => { if (place >= prizes.length) return; const total = sum(alive.map((i) => chips[i])); for (const i of alive) { const q = chance * chips[i] / total; out[i] += q * prizes[place]; rec(alive.filter((x) => x !== i), place + 1, q) } }
  rec(chips.map((c, i) => i).filter((i) => chips[i] > 0), 0, 1); return out.map((x, i) => 100 * (chips[i] > 0 ? x : prizes[left] || 0) / all)
}

async function secondCount(exe, data, { spots = SPOTS, effort = 1, tell = () => {}, parallel = os.cpus().length } = {}) {
  const cards = chances(data), builds = new Set(); let busy = 0; const queue = [], slot = async (work) => { if (busy >= parallel) await new Promise((r) => queue.push(r)); busy++; try { return await work() } finally { busy--; queue.shift()?.() } }
  const ask = (mode, text) => slot(() => new Promise((done, fail) => { const p = spawn(exe, [mode]); let out = '', why = ''; p.stdout.on('data', (x) => { out += x }); p.stderr.on('data', (x) => { why += x }); p.on('error', fail); p.on('close', (code) => { if (code !== 0) return fail(new Error((why || 'exit ' + code) + ' ' + text)); try { const x = JSON.parse(out); builds.add(x.build); done(x) } catch (e) { fail(e) } }); p.stdin.end(text + '\n') }))
  const every = (work) => Promise.all(Array.from({ length: KINDS }, (_, k) => work(k))), rows = []
  for (const spot of spots) {
    const [players, bb, prizes, by, before, size] = spot
    const me = NAMES[players].indexOf(by), left = Array(players).fill(bb - ANTE), put = left.map(() => 0), out = left.map(() => false), steps = [], unit = prizes ? 1 : 100; let turn = players > 3 ? 3 : 0
    const pay = (i, high) => { const x = Math.min(left[i], high - put[i]); left[i] -= x; put[i] += x }; pay(players === 2 ? 0 : 1, 0.5); pay(players === 2 ? 1 : 2, 1)
    const act = (word) => { if (word === 'f') { out[turn] = true; steps.push(0, 0) } else if (word === 'c') { pay(turn, Math.max(...put)); steps.push(1, 0) } else { pay(turn, word === 'a' ? put[turn] + left[turn] : Number(word.slice(1))); steps.push(2, Math.round(100 * put[turn])) } do turn = (turn + 1) % players; while (out[turn]) }
    const question = (seat, hero, acts = steps, also = 0, seed = 7) => { const h = [1, 500, seed, 50, 100, 10, 0, 0, 0, 0, 0, seat, ...Array.from({ length: 8 }, (_, i) => i < players ? Math.round(100 * bb) : 0), ...hero, 0, acts.length / 2, ...acts]; return ['hand ' + h.length + ' ' + h.join(' '), ...(prizes ? ['prizes ' + prizes.length + ' ' + prizes.join(' ')] : []), ...(also ? ['also 1 ' + Math.round(100 * also)] : []), 'effort 1 ' + effort].join('\n') }
    let often = 100      // in so many of 100 hands does this place come up when everybody plays as learned; a raise of any size below all-in counts as the raise
    for (const word of before.split(' ').filter(Boolean)) {
      const is = await ask('--node541', question(turn, [-1, -1])), weight = is.ranges[turn].map((x, k) => x * count(k)), does = (c) => word === 'f' ? c.type === 'fold' : word === 'c' ? c.type === 'call' || c.type === 'check' : c.type === 'raise' && c.amount < is.maxRaiseTo
      often *= sum(is.choices.map((c, i) => does(c) ? sum(weight.map((w, k) => w * Math.max(0, is.shares[i][k]) / 1000)) : 0)) / sum(weight); act(word)
    }
    if (turn !== me) throw new Error('It is not the turn of ' + by)
    const had = left.map((x, i) => x + put[i]), rest = [...left], bets = [...put], dead = sum(put) + ANTE * players, reach = (await ask('--node541', question(me, [-1, -1]))).ranges[me].map((x) => x / 1000), twice = [0, 1].map(() => ({ best: Array(KINDS).fill(0), says: Array(KINDS).fill(0), itself: Array(KINDS).fill(false) })), to = size === 'a' ? had[me] : size, amount = Math.round(100 * to)
    await every(async (k) => {      // the best that this player can do without the raise, by the solver's own values (for chips: more than giving up, for prizes: percent of them in the end), and what the solver says about the raise
      if (reach[k]) await Promise.all(twice.map(async ({ best, says, itself }, n) => {
      const c = (await ask('--live541', question(me, own(k), steps, to, 1000 * (n + 1) + k))).choices, it = c.find((x) => x.type === 'raise' && Math.abs(x.amount - amount) < 2), others = c.filter((x) => x !== it && !x.also).map((x) => x.value); if (!it || !others.length) throw new Error('No value for the raise to ' + to + ' with ' + name(k)); best[k] = Math.max(...others) / unit; says[k] = it.value / unit; itself[k] = !it.also && says[k] >= best[k]
      }))
    })
    act(size === 'a' ? 'a' : 'r' + to); const pot = sum(put) + ANTE * players, answers = []
    while (turn !== me) {      // everybody who still has to answer, each one when those before have given up
      const seat = turn, acts = [...steps], hold = (await ask('--node541', question(seat, [-1, -1], acts))).ranges[seat].map((x) => x / 1000), does = Array.from({ length: KINDS }, () => [0, 0, 0]), knows = Array.from({ length: KINDS }, () => [0, 0, 0])      // what they do at the table, and what they have learned to do
      await every(async (k) => { if (hold[k]) for (const c of (await ask('--live541', question(seat, own(k), acts))).choices) { const i = c.type === 'fold' ? 0 : c.type === 'raise' ? 2 : 1; does[k][i] += c.share / 1000; knows[k][i] += c.learned / 1000 } }); for (const x of knows) { const all = sum(x); if (all) x.forEach((y, i) => { x[i] = y / all }) } answers.push({ seat, hold, does, knows }); act('f')
    }
    const last = answers.at(-1).seat, without = [...rest]; without[last] += dead; const gaveUp = worth(without, prizes)[me], stolen = [...rest]; stolen[me] = had[me] + pot - to; const steal = worth(stolen, prizes)[me], brought = Array(KINDS).fill(0), byHeart = Array(KINDS).fill(0)
    const ends = answers.map(({ seat }) => { const stack = Math.min(had[me], had[seat]), others = pot - to - bets[seat], end = (a, b, gets) => { const x = [...rest]; x[me] = had[me] - a + gets; x[seat] = had[seat] - b + others + a + b - gets; return worth(x, prizes)[me] }, c = Math.min(to, had[seat]), three = (a, b) => [end(a, b, 0), end(a, b, others + a + b), end(a, b, (others + a + b) / 2)]; return { allIn: three(stack, stack), called: three(to, c), up: end(to, stack, 0) } })
    for (let i = 0; i < KINDS; i++) {
      if (!reach[i]) continue; const { ways, wins, same } = cards
      const brings = (what) => { let alive = 1, value = 0; answers.forEach(({ hold, [what]: does }, n) => {
        const e = ends[n], total = sum(hold.map((x, j) => x * ways[i][j])) || 1; let fold = 0, call = 0, raised = 0, shown = 0
        for (let j = 0; j < KINDS; j++) { const w = hold[j] * ways[i][j] / total; if (!w) continue; const a = wins[i][j], b = same[i][j], worthIt = ([l, v, d]) => a * v + b * d + (1 - a - b) * l; fold += w * does[j][0]; call += w * does[j][1] * worthIt(e.called); raised += w * does[j][2]; shown += w * does[j][2] * worthIt(e.allIn) }
        value += alive * (call + Math.max(shown, raised * e.up)); alive *= fold
      }); return value + alive * steal - (prizes ? 0 : gaveUp) }
      brought[i] = brings('does'); byHeart[i] = brings('knows')
    }
    const weight = reach.map((x, k) => x * count(k)), all = sum(weight), of4 = (list) => Math.round(1e4 * sum(list.map((x, k) => weight[k] * x)) / all) / 1e4
    const over = (value) => value(0).map((_, k) => sum([0, 1].map((n) => { const by = twice[n], from = twice[1 - n]; return by.itself[k] || value(n)[k] <= by.best[k] ? 0 : value(1 - n)[k] - from.best[k] })) / 2)      // one answer chooses, the other one counts
    const more = over(() => brought), gain = of4(more), gainLearned = of4(over(() => byHeart)), estimate = of4(over((n) => twice[n].says))
    const error = Math.sqrt(sum([0, 1].map((n) => sum(brought.map((x, k) => !weight[k] || twice[n].itself[k] || x <= twice[n].best[k] ? 0 : (weight[k] * (twice[0].best[k] - twice[1].best[k])) ** 2 / 2)))) / 4) / all      // of the gain, by chance (one standard error, from how far the two answers are apart)
    const most = more.map((x, k) => [weight[k] * x, name(k) + ' ' + x.toFixed(2)]).filter((x) => x[0] > 0).sort((x, y) => y[0] - x[0]).slice(0, 5).map((x) => x[1]), answer = answers.map(({ seat, hold, does, knows }) => { const w = hold.map((x, k) => x * count(k)), all = sum(w), part = (what, n) => Math.round(1000 * sum(w.map((x, k) => x * what[k][n])) / all) / 10; return { seat: NAMES[players][seat], givesUp: part(does, 0), calls: part(does, 1), raises: part(does, 2), learned: { givesUp: part(knows, 0), calls: part(knows, 1), raises: part(knows, 2) } } })
    // an all-in for chips: how often may all give up together, before it pays with any two cards that still win 15 of 100 pots when somebody calls (the limit of check541.cpp)
    const high = Math.max(...bets), risk = to - bets[me], called = 0.15 * (dead + risk + to - high), limit = size === 'a' && !prizes ? Math.round(1000 * (risk + (high <= bets[me] ? 0.15 * dead : 0) - called) / (risk - called + dead)) / 10 : undefined, together = (f) => Math.round(1000 * answer.reduce((n, a) => n * f(a) / 100, 1)) / 10
    rows.push({ ...(spot.kind ? { kind: spot.kind, after: spot.answers } : {}), players, bb, prizes, by, before, to: Math.round(100 * to) / 100, ...(size === 'a' ? { allIn: true } : {}), unit: prizes ? 'percent of the prizes' : 'BB', often: Number(often.toPrecision(3)), gain, error: Math.round(1e4 * error) / 1e4, gainLearned, estimate, ...(limit === undefined ? {} : { limit }), allGiveUp: together((a) => a.givesUp), allGiveUpLearned: together((a) => a.learned.givesUp), most, answers: answer }); tell(rows.at(-1))
  }
  return { effort, build: [...builds].join(' '), ...summary(rows), rows }
}
/** What all the raises together say. */
function summary(rows) {
  /** What all the raises of one table size and one stack bring together in 100 hands to somebody who sits in every seat equally often: against the answers at the table, and against those by heart. */
  const together = (list, what = 'gain') => { const o = {}; for (const r of list) { const at = r.players + ' players, ' + r.bb + ' BB'; o[at] = (o[at] || 0) + r.often * r[what] / r.players } return Object.fromEntries(Object.entries(o).map(([at, x]) => [at, Math.round(100 * x) / 100])) }
  const of = (unit) => { const list = rows.filter((r) => r.unit === unit); if (!list.length) return null; const top = list.reduce((a, b) => b.gain > a.gain ? b : a); return { raises: list.length, average: Math.round(1e4 * sum(list.map((r) => r.gain)) / list.length) / 1e4, most: top.gain, where: rows.indexOf(top), averageLearned: Math.round(1e4 * sum(list.map((r) => r.gainLearned)) / list.length) / 1e4, averageEstimate: Math.round(1e4 * sum(list.map((r) => r.estimate)) / list.length) / 1e4 } }
  const kinds = [...new Set(rows.map((r) => r.kind))].filter(Boolean), per = (what) => Object.fromEntries(kinds.map((kind) => [kind, together(rows.filter((r) => r.kind === kind), what)]))
  return { chips: of('BB'), prizes: of('percent of the prizes'), per100: per('gain'), per100Learned: per('gainLearned') }
}
/** What the result file keeps of an all-in as an earlier solver answered it. */
const short = (r) => ({ gain: r.gain, gainLearned: r.gainLearned, allGiveUp: r.allGiveUp, allGiveUpLearned: r.allGiveUpLearned })
/** The result file, from all rows of this solver and of the earlier ones. */
function finished({ program, build, strategy, effort, rows, allIns, earlier }) {
  const { chips, prizes } = summary(rows), a = summary(allIns), result = { program, build, strategy, effort, chips, prizes, rows, per100: a.per100, per100Learned: a.per100Learned, allIns }; if (!earlier) return result
  const was = summary(earlier.rows), each = (what) => earlier.rows.map((r) => r[what])
  return { ...result, earlier: { program: earlier.program, build: earlier.build, chips: was.chips, prizes: was.prizes, gain: each('gain'), gainLearned: each('gainLearned'), estimate: each('estimate'), programAllIns: earlier.programAllIns, buildAllIns: earlier.buildAllIns, per100: summary(earlier.allIns).per100, allIns: earlier.allIns.map(short) } }
}
/** Puts the shares of several computers together again, each place where it belongs. Their programs come from the same source: the build id of the solver is a check sum of it. The files themselves can differ, as every computer adds something of its own system. */
function joined(shares) {
  const n = shares.length, by = [...shares].sort((a, b) => a.share[0] - b.share[0]), head = (x) => JSON.stringify([x.build, x.strategy, x.effort, x.earlier.build, x.earlier.buildAllIns]), files = (of) => [...new Set(by.map(of))].join(' '); if (by.some((x, i) => x.share[1] !== n || x.share[0] !== i + 1)) throw new Error('Shares are missing or stand there twice: ' + by.map((x) => x.share.join('/')).join(', ')); if (by.some((x) => !x.build || head(x) !== head(by[0]))) throw new Error('The shares were not made with the same programs')
  const all = (of, spots) => spots.map((spot, k) => { const r = of(by[k % n])[Math.floor(k / n)]; if (!r || r.players !== spot[0] || r.bb !== spot[1] || r.by !== spot[3] || r.before !== spot[4] || (r.kind || '') !== (spot.kind || '')) throw new Error('A place is missing: ' + JSON.stringify(spot)); return r })
  const { build, strategy, effort, earlier } = by[0]; return finished({ program: files((x) => x.program), build, strategy, effort, rows: all((x) => x.rows, SPOTS), allIns: all((x) => x.allIns, ALLINS), earlier: { program: files((x) => x.earlier.program), build: earlier.build, programAllIns: files((x) => x.earlier.programAllIns), buildAllIns: earlier.buildAllIns, rows: all((x) => x.earlier.rows, SPOTS), allIns: all((x) => x.earlier.allIns, ALLINS) } })
}
/** Asks some places again, spread evenly, with other programs of the same builds, and compares every number. */
async function same(result, data, places, [now, raises, allIns], { hash, tell = () => {} }) {
  const spread = (list, n) => Array.from({ length: n }, (_, i) => Math.floor((i + 0.5) * list.length / n)), few = Math.max(1, Math.round(places / 4)), text = (x) => JSON.stringify(x), out = { programs: [now, raises, allIns].map(hash), places: 0, different: 0 }
  const look = async (exe, build, spots, picked, have, as) => { const { rows, build: is } = await secondCount(exe, data, { spots: picked.map((k) => spots[k]), effort: result.effort }); if (is !== build) throw new Error('This is build ' + is + ', the count was made with ' + build); rows.forEach((r, i) => { const ok = text(as(r)) === text(have(picked[i])); out.places++; if (!ok) out.different++; tell((ok ? 'the same: ' : 'DIFFERENT: ') + text(spots[picked[i]])) }) }
  const { rows, earlier } = result, value = (r) => [r.gain, r.gainLearned, r.estimate]; await look(now, result.build, SPOTS, spread(SPOTS, few), (k) => rows[k], (r) => r); await look(now, result.build, ALLINS, spread(ALLINS, places - few), (k) => result.allIns[k], (r) => r)
  await look(raises, earlier.build, SPOTS, spread(SPOTS, few), (k) => [earlier.gain[k], earlier.gainLearned[k], earlier.estimate[k]], value); await look(allIns, earlier.buildAllIns, ALLINS, spread(ALLINS, few), (k) => earlier.allIns[k], short); return out
}
module.exports = { secondCount, finished, joined, same, chances, SPOTS, ALLINS }

if (require.main === module) {
  const joins = process.argv[2] === 'join', again = process.argv[2] === 'same', [exe, data, file, effort = '1', earlier, earlierAllIns = earlier, share = '1/1'] = process.argv.slice(2), [, i, n] = (/^(\d+)\/(\d+)$/.exec(share) || []).map(Number); if (again ? process.argv.length !== 9 : joins ? !file : !exe || !data || !file || !(i >= 1 && i <= n)) { console.error('See the first lines of tests/solver/second-count.js'); process.exit(2) }
  const tell = (r) => console.log((r.kind ? r.kind + ': ' : '') + r.players + ' players, ' + r.bb + ' BB' + (r.prizes ? ', prizes ' + r.prizes.join('/') : '') + ', ' + (r.before || 'first') + ', ' + r.by + (r.allIn ? ' all-in' : ' raises to ' + r.to) + (r.limit === undefined ? '' : ': all give up ' + r.allGiveUp + ' (by heart ' + r.allGiveUpLearned + ', limit ' + r.limit + ')') + ': brings ' + r.gain + ' ' + r.unit + ' ± ' + r.error + ' per hand (by heart ' + r.gainLearned + ', the solver itself says ' + r.estimate + '), comes up in ' + r.often + ' of 100 hands; ' + r.answers.map((a) => a.seat + ' gives up ' + a.givesUp + ' (learned ' + a.learned.givesUp + '), calls ' + a.calls + ' (' + a.learned.calls + '), raises ' + a.raises + ' (' + a.learned.raises + ')').join('; ') + '; most: ' + r.most.join(', '))
  ;(async () => {
    const hash = (f) => createHash('sha256').update(fs.readFileSync(f)).digest('hex'), save = (to, x) => fs.writeFileSync(to, JSON.stringify(x, null, 1) + '\n'); let result
    if (again) { const [to, strategy, places, ...programs] = process.argv.slice(3), x = JSON.parse(fs.readFileSync(to, 'utf8')); if (hash(strategy) !== x.strategy) throw new Error('This is another strategy file'); x.same = await same(x, strategy, Number(places), programs, { hash, tell: console.log }); save(to, x); console.log(x.same.places + ' places asked again, ' + x.same.different + ' different'); process.exitCode = x.same.different ? 1 : 0; return }
    if (joins) save(data, result = joined(process.argv.slice(4).map((f) => JSON.parse(fs.readFileSync(f, 'utf8')))))
    else {
      const mine = (spots) => spots.filter((_, k) => k % n === i - 1), asks = (program, spots) => secondCount(program, data, { spots: mine(spots), effort: Number(effort), tell }), both = async (raises, allIns) => { const a = await asks(raises, SPOTS), b = await asks(allIns, ALLINS); return { build: a.build, buildAllIns: b.build, rows: a.rows, allIns: b.rows } }
      const { buildAllIns, ...now } = await both(exe, exe), raw = { program: hash(exe), strategy: hash(data), effort: Number(effort), ...now }; if (n === 1) save(file, finished(raw))
      if (earlier) raw.earlier = { program: hash(earlier), programAllIns: hash(earlierAllIns), ...await both(earlier, earlierAllIns) }
      if (n > 1) return save(file, { share: [i, n], ...raw }); save(file, result = finished(raw))
    }
    for (const [text, x] of [['now', result], ['earlier', result.earlier]]) if (x) console.log(text + ': ' + JSON.stringify(x.chips) + ' ' + JSON.stringify(x.prizes))
    const over = result.allIns.filter((r) => r.allGiveUp > r.limit + 2); console.log('all-ins: ' + result.allIns.length + ', those for chips given up more than 2 points above the limit: ' + over.length + (over.length ? ', the worst: ' + JSON.stringify(over.reduce((a, b) => b.gain > a.gain ? b : a)) : ''))
  })().catch((e) => { console.error(e.message); process.exitCode = 1 })
}
