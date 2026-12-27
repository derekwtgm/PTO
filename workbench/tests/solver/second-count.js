'use strict'
// A second count of what a raise brings to somebody who knows the answers of solver 5.41. giving-up.js and small-raises.js ask the solver itself what such a raise is worth, so a mistake in its values could stay hidden there.
//   node tests/solver/second-count.js <mwcli> <live541.dat> <result.json> [effort 0..4] [earlier mwcli]      (with an earlier solver its numbers stand beside the new ones)
// Here everybody who still has to answer decides with every hand they can hold, as at the table, and what the raise brings against these answers is counted with the exact chances of the cards (they stand at the end of live541.dat).
// That is exact when all give up, and when somebody goes all-in: the raiser then calls or gives up, whichever is better. Any other raise over the raise counts as an all-in. After a call it is only an estimate, as if nobody bet any
// more, so it is too good for hands that would have to give up later. The first one who does not give up is taken as the only opponent. What the raiser could win without this raise is still the solver's own estimate.
// Nothing here can pass or fail. It is a rough look from another side, and the validation report tells its worst place.
const fs = require('node:fs'), os = require('node:os'), { spawn } = require('node:child_process'), { createHash } = require('node:crypto'), { giving } = require('./giving-up.js')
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
  const cards = chances(data); let busy = 0; const queue = [], slot = async (work) => { if (busy >= parallel) await new Promise((r) => queue.push(r)); busy++; try { return await work() } finally { busy--; queue.shift()?.() } }
  const ask = (mode, text) => slot(() => new Promise((done, fail) => { const p = spawn(exe, [mode]); let out = '', why = ''; p.stdout.on('data', (x) => { out += x }); p.stderr.on('data', (x) => { why += x }); p.on('error', fail); p.on('close', (code) => { if (code !== 0) return fail(new Error((why || 'exit ' + code) + ' ' + text)); try { done(JSON.parse(out)) } catch (e) { fail(e) } }); p.stdin.end(text + '\n') }))
  const every = (work) => Promise.all(Array.from({ length: KINDS }, (_, k) => work(k))), rows = []
  for (const [players, bb, prizes, by, before, to] of spots) {
    const me = NAMES[players].indexOf(by), left = Array(players).fill(bb - ANTE), put = left.map(() => 0), out = left.map(() => false), steps = [], unit = prizes ? 1 : 100; let turn = players > 3 ? 3 : 0
    const pay = (i, high) => { const x = Math.min(left[i], high - put[i]); left[i] -= x; put[i] += x }; pay(players === 2 ? 0 : 1, 0.5); pay(players === 2 ? 1 : 2, 1)
    const act = (word) => { if (word === 'f') { out[turn] = true; steps.push(0, 0) } else if (word === 'c') { pay(turn, Math.max(...put)); steps.push(1, 0) } else { pay(turn, Number(word.slice(1))); steps.push(2, Math.round(100 * put[turn])) } do turn = (turn + 1) % players; while (out[turn]) }
    const question = (seat, hero, acts = steps) => { const h = [1, 500, 7, 50, 100, 10, 0, 0, 0, 0, 0, seat, ...Array.from({ length: 8 }, (_, i) => i < players ? Math.round(100 * bb) : 0), ...hero, 0, acts.length / 2, ...acts]; return ['hand ' + h.length + ' ' + h.join(' '), ...(prizes ? ['prizes ' + prizes.length + ' ' + prizes.join(' ')] : []), 'effort 1 ' + effort].join('\n') }
    for (const word of before.split(' ').filter(Boolean)) act(word); if (turn !== me) throw new Error('It is not the turn of ' + by)
    const had = left.map((x, i) => x + put[i]), rest = [...left], bets = [...put], dead = sum(put) + ANTE * players, reach = (await ask('--node541', question(me, [-1, -1]))).ranges[me].map((x) => x / 1000), normal = Array(KINDS).fill(0)
    await every(async (k) => { if (!reach[k]) return; const c = (await ask('--live541', question(me, own(k)))).choices.filter((x) => !x.also), fold = c.find((x) => x.type === 'fold'), all = c.map((x) => x.value); normal[k] = (Math.max(...all) - (fold ? fold.value : Math.min(...all))) / unit })
    act('r' + to); const pot = sum(put) + ANTE * players, answers = []
    while (turn !== me) {      // everybody who still has to answer, each one when those before have given up
      const seat = turn, acts = [...steps], hold = (await ask('--node541', question(seat, [-1, -1], acts))).ranges[seat].map((x) => x / 1000), does = Array.from({ length: KINDS }, () => [0, 0, 0]), knows = Array.from({ length: KINDS }, () => [0, 0, 0])      // what they do at the table, and what they have learned to do
      await every(async (k) => { if (hold[k]) for (const c of (await ask('--live541', question(seat, own(k), acts))).choices) { const i = c.type === 'fold' ? 0 : c.type === 'raise' ? 2 : 1; does[k][i] += c.share / 1000; knows[k][i] += c.learned / 1000 } }); answers.push({ seat, hold, does, knows }); act('f')
    }
    const last = answers.at(-1).seat, without = [...rest]; without[last] += dead; const gaveUp = worth(without, prizes)[me], stolen = [...rest]; stolen[me] = had[me] + pot - to; const steal = worth(stolen, prizes)[me], more = Array(KINDS).fill(0)
    const ends = answers.map(({ seat }) => { const stack = Math.min(had[me], had[seat]), others = pot - to - bets[seat], end = (a, b, gets) => { const x = [...rest]; x[me] = had[me] - a + gets; x[seat] = had[seat] - b + others + a + b - gets; return worth(x, prizes)[me] }, c = Math.min(to, had[seat]), three = (a, b) => [end(a, b, 0), end(a, b, others + a + b), end(a, b, (others + a + b) / 2)]; return { allIn: three(stack, stack), called: three(to, c), up: end(to, stack, 0) } })
    for (let i = 0; i < KINDS; i++) {
      if (!reach[i]) continue; const { ways, wins, same } = cards; let alive = 1, value = 0
      answers.forEach(({ hold, does }, n) => {
        const e = ends[n], total = sum(hold.map((x, j) => x * ways[i][j])) || 1; let fold = 0, call = 0, raised = 0, shown = 0
        for (let j = 0; j < KINDS; j++) { const w = hold[j] * ways[i][j] / total; if (!w) continue; const a = wins[i][j], b = same[i][j], worthIt = ([l, v, d]) => a * v + b * d + (1 - a - b) * l; fold += w * does[j][0]; call += w * does[j][1] * worthIt(e.called); raised += w * does[j][2]; shown += w * does[j][2] * worthIt(e.allIn) }
        value += alive * (call + Math.max(shown, raised * e.up)); alive *= fold
      })
      more[i] = value + alive * steal - gaveUp - normal[i]
    }
    const weight = reach.map((x, k) => x * count(k)), all = sum(weight), gain = sum(more.map((x, k) => weight[k] * Math.max(0, x))) / all, estimate = (await giving(exe, { effort, parallel, raises: [['', players, bb, prizes, by, before, [to], 9]], hands: [], answers: [], flops: [] })).raises[0].gain
    const most = more.map((x, k) => [weight[k] * x, name(k) + ' ' + x.toFixed(2)]).filter((x) => x[0] > 0).sort((x, y) => y[0] - x[0]).slice(0, 5).map((x) => x[1]), answer = answers.map(({ seat, hold, does, knows }) => { const w = hold.map((x, k) => x * count(k)), all = sum(w), part = (what, n) => Math.round(1000 * sum(w.map((x, k) => x * what[k][n])) / all) / 10; return { seat: NAMES[players][seat], givesUp: part(does, 0), calls: part(does, 1), raises: part(does, 2), learned: { givesUp: part(knows, 0), calls: part(knows, 1), raises: part(knows, 2) } } })
    rows.push({ players, bb, prizes, by, before, to, unit: prizes ? 'percent of the prizes' : 'BB', gain: Math.round(1e4 * gain) / 1e4, estimate, most, answers: answer }); tell(rows.at(-1))
  }
  const of = (unit) => { const list = rows.filter((r) => r.unit === unit), top = list.reduce((a, b) => b.gain > a.gain ? b : a); return { raises: list.length, average: Math.round(1e4 * sum(list.map((r) => r.gain)) / list.length) / 1e4, most: top.gain, where: rows.indexOf(top), averageEstimate: Math.round(1e4 * sum(list.map((r) => r.estimate)) / list.length) / 1e4 } }
  return { effort, chips: of('BB'), prizes: of('percent of the prizes'), rows }
}
module.exports = { secondCount, SPOTS }

if (require.main === module) {
  const [exe, data, file, effort = '1', earlier] = process.argv.slice(2); if (!exe || !data || !file) { console.error('node tests/solver/second-count.js <mwcli> <live541.dat> <result.json> [effort 0..4] [earlier mwcli]'); process.exit(2) }
  const tell = (r) => console.log(r.players + ' players, ' + r.bb + ' BB' + (r.prizes ? ', prizes ' + r.prizes.join('/') : '') + ', ' + (r.before || 'first') + ', ' + r.by + ' raises to ' + r.to + ': brings ' + r.gain + ' ' + r.unit + ' per hand (the solver itself says ' + r.estimate + '); ' + r.answers.map((a) => a.seat + ' gives up ' + a.givesUp + ' (learned ' + a.learned.givesUp + '), calls ' + a.calls + ' (' + a.learned.calls + '), raises ' + a.raises + ' (' + a.learned.raises + ')').join('; ') + '; most: ' + r.most.join(', '))
  ;(async () => {
    const now = await secondCount(exe, data, { effort: Number(effort), tell }), was = earlier ? await secondCount(earlier, data, { effort: Number(effort), tell }) : null, hash = (f) => createHash('sha256').update(fs.readFileSync(f)).digest('hex'), short = (x) => ({ program: hash(earlier), chips: x.chips, prizes: x.prizes, gain: x.rows.map((r) => r.gain), estimate: x.rows.map((r) => r.estimate) })
    fs.writeFileSync(file, JSON.stringify({ program: hash(exe), strategy: hash(data), ...now, ...(was ? { earlier: short(was) } : {}) }, null, 1) + '\n'); for (const [text, x] of [['now', now], ['earlier', was]]) if (x) console.log(text + ': ' + JSON.stringify(x.chips) + ' ' + JSON.stringify(x.prizes))
  })().catch((e) => { console.error(e.message); process.exitCode = 1 })
}
