'use strict'
// Is somebody noticed who goes all-in with any two cards every time the button has only called? Whole sessions between two players.
//   node tests/solver/noticed.js <mwcli> <live541.dat> <result.json> [sessions for each stack] [hands] [big blinds,big blinds ...]
// second-count.js shows that 5.41 gives up too often there with deep stacks, as long as nothing is known about the other player. At a table of the app it watches everybody. This program shows how much that helps.
// Every hand begins with full stacks. Our seat plays as in the app (with the calculation, adjusting as in the setting "normal"). The other one plays as learned, but goes all-in with any two cards whenever our button has only called.
// After each hand --read541 says what is known about the other one. When the solver uses that for the first time, and after the last hand, our button is asked with all hands with which it only calls: how many does it give up now against the
// all-in, and what does the all-in bring the other one on average over all hands (against giving up at once, with the exact chances of the cards: a call ends the betting)?
// The big blind could also check there for nothing. What that is worth with all hands on average, by the solver's own estimate, stands beside it (checks).
// Nothing here can pass or fail. The same call always plays the same hands.
const fs = require('node:fs'), os = require('node:os'), { spawn } = require('node:child_process'), { createHash } = require('node:crypto'), { chances } = require('./second-count.js')
const KINDS = 169, ANTE = 10, BLIND = 100, own = (k) => { const a = Math.floor(k / 13), b = k % 13; return a === b ? [4 * a, 4 * a + 1] : a > b ? [4 * a, 4 * b] : [4 * b, 4 * a + 1] }, count = (k) => { const a = Math.floor(k / 13), b = k % 13; return a === b ? 6 : a > b ? 4 : 12 }, sum = (l) => l.reduce((a, b) => a + b, 0), round = (x, n) => Math.round(x * 10 ** n) / 10 ** n
const random = (seed) => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }

async function noticed(exe, data, { stacks = [60, 200], sessions = 10, hands = 50, first = 1, parallel = os.cpus().length, tell = () => {} } = {}) {
  let busy = 0; const queue = [], slot = async (work) => { if (busy >= parallel) await new Promise((r) => queue.push(r)); busy++; try { return await work() } finally { busy--; queue.shift()?.() } }, table = chances(data)
  const ask = (mode, text) => slot(() => new Promise((done, fail) => { const p = spawn(exe, [mode]); let out = '', why = ''; p.stdout.on('data', (x) => { out += x }); p.stderr.on('data', (x) => { why += x }); p.on('error', fail); p.on('close', (code) => { if (code !== 0) return fail(new Error((why || 'exit ' + code) + ' ' + mode + ' ' + text)); try { done(JSON.parse(out)) } catch (e) { fail(e) } }); p.stdin.end(text + '\n') }))
  async function session(bb, seed) {
    const all = bb * BLIND, most = all - ANTE, r = random(seed), limp = [1, 0], shove = [2, most]; let seen = null, used = 0, allIns = 0, called = 0; const looks = []
    const question = (dealer, seat, hero, board, steps, more, number, roll = 500) => { const h = [1, roll, number, 50, BLIND, ANTE, 0, 0, 0, 0, dealer, seat, all, all, 0, 0, 0, 0, 0, 0, ...hero, board.length, ...board, steps.length, ...steps.flat()]; return ['hand ' + h.length + ' ' + h.join(' '), ...more].join('\n') }
    const known = () => ['adapt 3 1 150 12', ...(seen ? ['seen ' + (seen.length + 1) + ' 1 ' + seen.join(' ')] : [])]
    const look = async (hand) => {      // what our button does with all the hands it only calls with
      const hold = (await ask('--node541', question(0, 0, [-1, -1], [], [limp, shove], [], 7))).ranges[0].map((x, k) => x * count(k)), gives = await Promise.all(hold.map(async (w, k) => w ? sum((await ask('--live541', question(0, 0, own(k), [], [limp, shove], [...known(), 'effort 1 1'], 7))).choices.filter((c) => c.type === 'fold').map((c) => c.share)) / 1000 : 0))
      let value = 0; for (let i = 0; i < KINDS; i++) { const w = hold.map((x, j) => x / count(j) * table.ways[i][j]), total = sum(w), a = table.wins[i], b = table.same[i]; value += count(i) / 1326 * sum(w.map((x, j) => x * (gives[j] * (2 * BLIND + 2 * ANTE) + (1 - gives[j]) * ((a[j] + b[j] / 2) * 2 * all - (most - BLIND))))) / total }
      looks.push({ hand, used: !!used, givesUp: round(100 * sum(hold.map((w, k) => w * gives[k])) / sum(hold), 1), brings: round(value / BLIND, 1), allIns, called })
    }
    await look(0)
    for (let hand = 1; hand <= hands; hand++) {
      const deck = Array.from({ length: 52 }, (_, i) => i); for (let i = 51; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]] }
      const cards = [deck.slice(0, 2), deck.slice(2, 4)], full = deck.slice(4, 9), dealer = hand % 2, steps = [], left = [most, most], put = [0, 0], pay = (i, to) => { const x = Math.min(left[i], to - put[i]); left[i] -= x; put[i] += x }; let street = 0, turn = dealer, acted = 0, folded = false; pay(dealer, 50); pay(1 - dealer, BLIND)
      for (;;) {
        const board = full.slice(0, [0, 3, 4, 5][street]), roll = Math.floor(r() * 1000), number = Math.floor(r() * 1e9), steals = turn === 1 && dealer === 0 && street === 0 && steps.length === 1 && steps[0][0] === 1, answers = turn === 0 && dealer === 0 && street === 0 && steps.length === 2 && steps[0][0] === 1 && steps[1][1] === most; let act
        if (steals) { act = shove; allIns++ } else { const a = await ask('--live541', question(dealer, turn, cards[turn], board, steps, turn ? ['style 1 0'] : [...known(), 'effort 1 1'], number, roll)); act = a.type === 'fold' ? [0, 0] : a.type === 'raise' ? [2, a.amount] : a.type === 'call' || a.type === 'check' ? [1, 0] : [2, put[turn] + left[turn]] }
        if (answers && act[0]) called++
        steps.push(act); if (!act[0]) { folded = true; break } if (act[0] === 1) { pay(turn, Math.max(...put)); acted++ } else { pay(turn, act[1]); acted = 1 }
        if (acted >= 2 && put[0] === put[1]) { if (!left[0] || !left[1] || street === 3) break; street++; put[0] = put[1] = acted = 0; turn = 1 - dealer } else turn = 1 - turn
      }
      const board = folded ? full.slice(0, [0, 3, 4, 5][street]) : full, x = (await ask('--read541', question(dealer, dealer, [-1, -1], board, steps, [...known(), ...(folded ? [] : ['shown 6 ' + [0, ...cards[0], 1, ...cards[1]].join(' ')])], 0, 0))).seats.find((y) => y.seat === 1)
      seen = x.seen; if (x.used && !used) { used = hand; await look(hand) } else if (hand === hands) await look(hand)
    }
    const s = { bb, seed, noticed: used || null, looks }; tell(s); return s
  }
  const list = await Promise.all(stacks.flatMap((bb) => Array.from({ length: sessions }, (_, i) => session(bb, 1000 * bb + first + i))))
  const checks = await Promise.all(stacks.map(async (bb) => { const all = bb * BLIND, values = await Promise.all(Array.from({ length: KINDS }, async (_, k) => { const h = [1, 500, 7, 50, BLIND, ANTE, 0, 0, 0, 0, 0, 1, all, all, 0, 0, 0, 0, 0, 0, ...own(k), 0, 1, 1, 0]; return (await ask('--live541', 'hand ' + h.length + ' ' + h.join(' ') + '\neffort 1 1')).choices.find((c) => c.type === 'check').value })); return { bb, brings: round(sum(values.map((v, k) => v * count(k))) / 1326 / BLIND, 2) } }))
  return { hands, setting: 'normal', checks, sessions: list }
}
module.exports = { noticed }

if (require.main === module) {
  const [exe, data, file, sessions = '10', hands = '50', stacks = '60,200'] = process.argv.slice(2); if (!exe || !data || !file) { console.error('node tests/solver/noticed.js <mwcli> <live541.dat> <result.json> [sessions for each stack] [hands] [big blinds,big blinds ...]'); process.exit(2) }
  const hash = (f) => createHash('sha256').update(fs.readFileSync(f)).digest('hex'), tell = (s) => console.log('2 players, ' + s.bb + ' BB, session ' + s.seed + ': ' + (s.noticed ? 'noticed after ' + s.noticed + ' hands' : 'not noticed') + '; ' + s.looks.map((x) => 'after ' + x.hand + ' hands (' + x.allIns + ' all-ins, ' + x.called + ' called) it gives up ' + x.givesUp + ' of 100, the all-in brings ' + x.brings + ' BB').join('; '))
  noticed(exe, data, { sessions: Number(sessions), hands: Number(hands), stacks: stacks.split(',').map(Number), tell }).then((r) => fs.writeFileSync(file, JSON.stringify({ program: hash(exe), strategy: hash(data), ...r }, null, 1) + '\n')).catch((e) => { console.error(e.message.slice(0, 1000)); process.exitCode = 1 })
}
