'use strict'
// Small raises with short stacks. The learned strategy often goes all-in there and hardly ever makes a small raise, but an opponent may. What does that bring them against the answers of 5.41?
//   node tests/solver/small-raises.js <mwcli> <result.json> [effort 0..4]
// The solver itself sits in the seat of that opponent, with each of the 169 hands, and says what the small raise is worth and what its own best choice is worth. Gain: how much better the raise is, over all hands, where it is better.
// Once such a raise was answered like an all-in, only with folding and calling. That brought the opponent 0.05 to 0.13 big blinds per hand; now it may be 0.02 at most, with prize money 0.01 % of the prizes. Chance makes the gain
// a little too large, never too small: of two values that are the same, one always looks better.
const fs = require('node:fs'), os = require('node:os'), { spawn } = require('node:child_process')
const RANK = '23456789TJQKA', PRIZES = [5000, 3000, 2000], count = (k) => { const a = Math.floor(k / 13), b = k % 13; return a === b ? 6 : a > b ? 4 : 12 }
const NAMES = { 2: ['BTN/SB', 'BB'], 3: ['BTN', 'SB', 'BB'], 6: ['BTN', 'SB', 'BB', 'UTG', 'HJ', 'CO'], 8: ['BTN', 'SB', 'BB', 'UTG', 'UTG+1', 'MP', 'HJ', 'CO'] }
const FIRST = [200, 250, 300], SECOND = [460, 670]
// players, big blinds, prizes, who raises, who has raised before
const SPOTS = [[2, 6.3, 0, 'BTN/SB'], [2, 8, 0, 'BTN/SB'], [3, 8, 0, 'BTN'], [6, 8, 0, 'CO'], [6, 12.5, 0, 'UTG'], [6, 15, 0, 'UTG'], [8, 8, 0, 'UTG'], [8, 15, 0, 'MP'], [6, 17, 0, 'BTN', 'CO'], [6, 20, 0, 'HJ', 'UTG'], [8, 20, 0, 'MP', 'UTG'], [6, 8, 1, 'UTG'], [8, 10, 1, 'UTG'], [8, 10, 1, 'UTG+1', 'UTG']]

async function small(exe, { spots = SPOTS, effort = 3, tell = () => {}, parallel = os.cpus().length } = {}) {
  const ask = (input) => new Promise((done, fail) => { const p = spawn(exe, ['--live541']); let text = '', why = ''; p.stdout.on('data', (x) => { text += x }); p.stderr.on('data', (x) => { why += x }); p.on('error', fail); p.on('close', (code) => { if (code !== 0) return fail(new Error(why || 'exit ' + code)); try { done(JSON.parse(text)) } catch (e) { fail(e) } }); p.stdin.end(input + '\n') })
  const rows = []
  for (const [players, bb, prizes, by, after] of spots) {
    const names = NAMES[players], order = players === 2 ? [0] : [...Array.from({ length: players - 3 }, (_, i) => i + 3), 0, 1], seat = names.indexOf(by), actions = order.slice(0, order.indexOf(seat)).flatMap((s) => names[s] === after ? [2, 210] : [0, 0]), sizes = after ? SECOND : FIRST
    const found = new Array(169); let next = 0
    await Promise.all(Array.from({ length: parallel }, async () => { for (let k; (k = next++) < 169;) {
      const a = Math.floor(k / 13), b = k % 13, own = a === b ? [4 * a, 4 * a + 1] : a > b ? [4 * a, 4 * b] : [4 * b, 4 * a + 1]      // a > b: of one suit
      const hand = [1, 500, 7, 50, 100, 10, 0, 0, 0, 0, 0, seat, ...Array.from({ length: 8 }, (_, i) => i < players ? Math.round(bb * 100) : 0), ...own, 0, actions.length / 2, ...actions]
      found[k] = await ask(['hand ' + hand.length + ' ' + hand.join(' '), ...(prizes ? ['prizes ' + PRIZES.length + ' ' + PRIZES.join(' ')] : []), 'also ' + sizes.length + ' ' + sizes.join(' '), 'effort 1 ' + effort].join('\n')) } }))
    for (const to of sizes) {
      let gain = 0, hands = 0, noise = 0, all = 0; const top = []
      found.forEach((x, k) => { const raise = x.choices.find((c) => c.type === 'raise' && c.amount === to), best = Math.max(...x.choices.filter((c) => !c.also).map((c) => c.value)), n = count(k); all += n; if (!raise || !raise.also) return
        const more = (raise.value - best) / 100; noise += n * raise.noise / 100; if (more > 0) { gain += n * more; hands += n; top.push([more, (a => { const [h, l] = [Math.max(a[0], a[1]), Math.min(a[0], a[1])]; return RANK[h] + RANK[l] + (h === l ? '' : a[0] > a[1] ? 's' : 'o') })([Math.floor(k / 13), k % 13])]) } })
      rows.push({ players, bb, prizes: !!prizes, by, ...(after ? { after } : {}), to: to / 100, unit: prizes ? 'percent of the prizes' : 'BB', gain: Math.round(gain / all * 1e5) / 1e5, hands: Math.round(1000 * hands / all) / 10, noise: Math.round(noise / all * 1e4) / 1e4, most: top.sort((x, y) => y[0] - x[0]).slice(0, 3).map(([m, name]) => name + ' ' + m.toFixed(prizes ? 4 : 2)) }); tell(rows.at(-1))
    }
  }
  const most = (unit) => Math.max(0, ...rows.filter((r) => r.unit === unit).map((r) => r.gain)); return { ok: most('BB') < 0.02 && most('percent of the prizes') < 0.01, effort, mostBB: most('BB'), mostPercent: most('percent of the prizes'), rows }
}
module.exports = { small, SPOTS }

if (require.main === module) {
  const [exe, out, effort = '3'] = process.argv.slice(2); if (!exe || !out) { console.error('node tests/solver/small-raises.js <mwcli> <result.json> [effort 0..4]'); process.exit(2) }
  small(exe, { effort: Number(effort), tell: (r) => console.log(r.players + ' players, ' + r.bb + ' BB' + (r.prizes ? ', prizes' : '') + ', ' + r.by + (r.after ? ' after a raise by ' + r.after : '') + ' raises to ' + r.to + ': gains ' + r.gain + ' ' + r.unit + ' per hand, with ' + r.hands + ' % of the hands; most: ' + r.most.join(', ')) })
    .then((r) => { fs.writeFileSync(out, JSON.stringify(r, null, 1) + '\n'); console.log((r.ok ? 'passed' : 'FAILED') + ': at most ' + r.mostBB + ' big blinds and ' + r.mostPercent + ' % of the prizes per hand'); process.exitCode = r.ok ? 0 : 1 }, (e) => { console.error(e.message); process.exitCode = 1 })
}
