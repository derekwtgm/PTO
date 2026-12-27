// How do the practice opponents that play like the solver answer a large raise or bet?   node practice-answers.js <solver program: mwcli>
// Two players. First part: the button raises before the flop, and the big blind has to answer, with all 1,326 hands, from the 169 kinds. Second part: a raise to 2.1 big blinds and a call, the big blind checks the flop, the button bets, and the big blind
// has to answer, on eight flops, with every seventh of the hands that it can hold there. Nothing is drawn by chance but the flops: the answers are the chances that the program itself tells.
const { spawnSync } = require('child_process'), exe = process.argv[2], SIZES = [2.1, 3, 4.5, 5, 6, 8, 12, 20]
const run = (mode, lines) => { const r = spawnSync(exe, [mode], { input: lines.join('\n') + '\n', maxBuffer: 1e8 }); if (r.status) throw new Error(r.stderr + lines.join(' | ')); return JSON.parse(r.stdout) }
const hand = (bb, x, y, board, steps) => { const h = [1, 500, 7, 50, 100, 10, 0, 0, 0, 0, 0, 1, bb * 100, bb * 100, 0, 0, 0, 0, 0, 0, x, y, board.length, ...board, steps.length / 2, ...steps]; return 'hand ' + h.length + ' ' + h.join(' ') }
const kinds = []; for (let a = 0; a < 13; a++) for (let b = 0; b <= a; b++) { if (a === b) kinds.push([4 * a, 4 * a + 1, 6]); else { kinds.push([4 * a, 4 * b, 4]); kinds.push([4 * a, 4 * b + 1, 12]) } }
const PLAYERS = [[0, 'By heart'], [6, 'Timid (gives up more often)'], [7, 'Pushy (raises more often)'], [8, 'Big bets (larger bets)']]
const show = (name, row) => console.log('  ' + name.padEnd(44) + row.map((x) => String(Math.round(100 * x.fold)).padStart(4) + ' /' + String(Math.round(100 * x.up)).padStart(3)).join(' '))
const part = (a, type) => a.choices.filter((c) => c.type === type).reduce((s, c) => s + c.share / 1000, 0)
for (const bb of [25, 50, 100]) {
  console.log('Before the flop, ' + bb + ' big blinds each. Of 100 hands: gives up / raises again\n  ' + 'a raise to (big blinds)'.padEnd(44) + SIZES.map((x) => String(x).padStart(9)).join(' ')); const to = (x) => [2, Math.round(100 * x)]
  show('the solver by heart, with its rule for raises', SIZES.map((x) => { const a = run('--node541', [hand(bb, -1, -1, [], to(x))]); let n = 0, fold = 0, up = 0; for (let i = 0; i < a.shares[0].length; i++) if (a.shares[0][i] >= 0) { n++; a.choices.forEach((c, k) => { if (c.type === 'fold') fold += a.shares[k][i] / 1000; if (c.type === 'raise') up += a.shares[k][i] / 1000 }) } return { fold: fold / n, up: up / n } }))
  for (const [style, name] of PLAYERS) show(name, SIZES.map((x) => { let n = 0, fold = 0, up = 0; for (const [c, d, w] of kinds) { const a = run('--live541', [hand(bb, c, d, [], to(x)), 'style 1 ' + style]); n += w; fold += w * part(a, 'fold'); up += w * part(a, 'raise') } return { fold: fold / n, up: up / n } }))
}
// after the flop: the two cards of a hand by its number in the list of the program (0-1, 0-2, 1-2, … or 0-1, 0-2, 0-3, …: looked up from the hands that are impossible with a known board)
const pairs = (order) => { const l = []; if (order) { for (let b = 1; b < 52; b++) for (let a = 0; a < b; a++) l.push([a, b]) } else for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) l.push([a, b]); return l }
const FLOPS = [[48, 29, 6], [33, 22, 3], [45, 41, 14], [19, 15, 9], [50, 38, 10], [24, 25, 47], [28, 20, 12], [44, 7, 1]], BETS = [[1, 'the pot'], [2, '2 pots'], [4, '4 pots'], [0, 'all-in']]
for (const bb of [50]) {
  console.log('On the flop, ' + bb + ' big blinds each, 4.4 in the pot. Of 100 hands: gives up / raises\n  ' + 'a bet of'.padEnd(44) + BETS.map(([, name]) => name.padStart(9)).join(' '))
  const rows = PLAYERS.map(() => BETS.map(() => ({ n: 0, fold: 0, up: 0 }))), own = BETS.map(() => ({ n: 0, fold: 0, up: 0 }))
  for (const board of FLOPS) BETS.forEach(([pots], i) => {
    const bet = pots ? 440 * pots : bb * 100 - 10 - 210, steps = [2, 210, 1, 0, 1, 0, 2, bet], a = run('--node541', [hand(bb, -1, -1, board, steps)]), order = [0, 1].find((o) => pairs(o).every(([x, y], k) => (a.shares[0][k] < 0) || !(board.includes(x) || board.includes(y)))); if (order === undefined) throw new Error('the order of the hands'); const list = pairs(order), range = a.ranges[1]
    list.forEach(([x, y], k) => { if (a.shares[0][k] < 0 || !(range[k] > 0)) return; const w = range[k]; own[i].n += w; a.choices.forEach((c, j) => { if (c.type === 'fold') own[i].fold += w * a.shares[j][k] / 1000; if (c.type === 'raise') own[i].up += w * a.shares[j][k] / 1000 })
      if (k % 7) return; PLAYERS.forEach(([style], p) => { const b = run('--live541', [hand(bb, x, y, board, steps), 'style 1 ' + style]), r = rows[p][i]; r.n += w; r.fold += w * part(b, 'fold'); r.up += w * part(b, 'raise') }) }) })
  const mean = (l) => l.map((r) => ({ fold: r.fold / r.n, up: r.up / r.n })); show('the solver by heart, with its rule for raises', mean(own)); PLAYERS.forEach(([, name], p) => show(name, mean(rows[p])))
}
