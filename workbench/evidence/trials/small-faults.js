// The small faults that the progress report lists among the limits, asked again with the final solver.   node small-faults.js <solver program: mwcli>
// Every question is asked with other random cards, ten or five times. For each choice: how often the solver does it (of 100), what it is worth by its own estimate (big blinds), and how often it has learned to do it (of 1,000).
const { spawnSync } = require('child_process'), exe = process.argv[2], RANK = '23456789TJQKA', SUIT = 'cdhs', card = (t) => RANK.indexOf(t[0]) * 4 + SUIT.indexOf(t[1]), mean = (l) => l.reduce((a, b) => a + b, 0) / l.length
const NAMES = { 2: ['BTN/SB', 'BB'], 3: ['BTN', 'SB', 'BB'], 6: ['BTN', 'SB', 'BB', 'UTG', 'HJ', 'CO'] }
function ask({ players, bb, by, actions = '', hero, against }, seed) {
  const chips = Array.from({ length: 8 }, (_, i) => i < players ? Math.round(100 * (bb[i] ?? bb[0])) : 0), steps = []; for (const w of actions.split(' ').filter(Boolean)) steps.push(...(w === 'f' ? [0, 0] : w === 'c' ? [1, 0] : [2, Math.round(100 * Number(w.slice(1)))]))
  const h = [1, 500, seed, 50, 100, 10, 0, 0, 0, 0, 0, NAMES[players].indexOf(by), ...chips, ...hero.match(/../g).map(card), 0, steps.length / 2, ...steps], text = ['hand ' + h.length + ' ' + h.join(' '), ...(against ? ['against ' + against.length + ' ' + against.join(' ')] : []), 'effort 1 2']
  const r = spawnSync(exe, ['--live541'], { input: text.join('\n') + '\n', maxBuffer: 1e8 }); if (r.status) throw new Error(r.stderr + text.join(' | ')); return JSON.parse(r.stdout)
}
function many(title, q, times) {
  const all = Array.from({ length: times }, (_, i) => ask(q, 101 + i)), names = [...new Set(all.flatMap((a) => a.choices.map((c) => c.type + (c.amount ? ' ' + c.amount / 100 : ''))))].sort((a, b) => (Number(a.split(' ')[1]) || 0) - (Number(b.split(' ')[1]) || 0)); console.log('\n' + title + ' (' + times + ' times)')
  for (const n of names) { const got = all.map((a) => a.choices.find((c) => c.type + (c.amount ? ' ' + c.amount / 100 : '') === n)).filter(Boolean), v = got.filter((c) => c.value !== null).map((c) => c.value / 100); console.log('  ' + n.padEnd(12) + (got.reduce((s, c) => s + c.share, 0) / times / 10).toFixed(1).padStart(6) + ' of 100, worth ' + (v.length ? mean(v).toFixed(2) : '–').padStart(6) + ' (' + v.map((x) => x.toFixed(2)).join(' ') + '), learned ' + got[0].learned) }
}
for (const bb of [25, 50, 100]) many('King-deuce of two suits on the button, 3 players, ' + bb + ' BB, both behind are known to call everything', { players: 3, bb: [bb], by: 'BTN', hero: 'Kc2d', against: [1, 1, 2, 1] }, 10)
many('King-deuce of two suits on the button, 6 players, 50 BB, three folds, both behind are known to call everything', { players: 6, bb: [50], by: 'BTN', actions: 'f f f', hero: 'Kc2d', against: [1, 1, 2, 1] }, 10)
many('King-jack of two suits on the button, 6 players, 15 BB: UTG is all-in with 0.6 (less than the big blind), two folds', { players: 6, bb: [15, 15, 15, .6, 15, 15], by: 'BTN', actions: 'c f f', hero: 'KhJd' }, 10)
for (const [bb, to, heroes] of [[40, 20, ['JcTc', 'QcJc', 'QcTc', 'KcJd']], [100, 50, ['AcQd', 'JcTc']]]) for (const hero of heroes) many(hero + ' in the big blind, 2 players, ' + bb + ' BB, the button raises to ' + to, { players: 2, bb: [bb], by: 'BB', actions: 'r' + to, hero }, 5)
