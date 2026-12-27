// What are raises before the flop worth in the study library, when a way of playing is chosen there for the others?   node practice-values.js <solver program: mwcli>
// Each question is asked with five other sets of random cards. The values are the mean in big blinds, and in brackets stands how often the solver would do it, of 100. More raises than usual are asked for on purpose.
const { spawnSync } = require('child_process'), exe = process.argv[2], RANK = '23456789TJQKA', SUIT = 'cdhs', card = (t) => RANK.indexOf(t[0]) * 4 + SUIT.indexOf(t[1])
const ask = ({ players, bb, ante, rake, seat, hero, steps, against, also }, seed) => {
  const h = [1, 500, seed, 50, 100, ante, 0, 0, rake ? 50 : 0, rake ? 300 : 0, 0, seat, ...Array.from({ length: 8 }, (_, i) => i < players ? bb * 100 : 0), ...hero.match(/../g).map(card), 0, steps.length / 2, ...steps]
  const text = ['hand ' + h.length + ' ' + h.join(' '), ...(also.length ? ['also ' + also.length + ' ' + also.join(' ')] : []), ...(against ? ['against ' + against.length + ' ' + against.join(' ')] : []), 'effort 1 2'], r = spawnSync(exe, ['--live541'], { input: text.join('\n') + '\n', maxBuffer: 1e8 })
  if (r.status) throw new Error(r.stderr + text.join(' | ')); return JSON.parse(r.stdout)
}
const show = (name, q) => {
  const all = [101, 102, 103, 104, 105].map((seed) => ask(q, seed)), names = [...new Set(all.flatMap((a) => a.choices.map((c) => c.type + (c.amount ? ' ' + c.amount / 100 : ''))))].sort((a, b) => (Number(a.split(' ')[1]) || 0) - (Number(b.split(' ')[1]) || 0))
  console.log('  ' + name.padEnd(42) + names.map((n) => { const got = all.map((a) => a.choices.find((c) => c.type + (c.amount ? ' ' + c.amount / 100 : '') === n)).filter(Boolean), v = got.filter((c) => c.value !== null).map((c) => c.value / 100); return n + ': ' + (v.length ? (v.reduce((a, b) => a + b, 0) / v.length).toFixed(1) : '–') + ' (' + Math.round(got.reduce((s, c) => s + c.share, 0) / all.length / 10) + ')' }).join(', '))
}
const WAYS = [['nothing chosen', null], ['Like the solver', 0], ['Like the solver, but gives up more often', 6], ['Like the solver, but raises more often', 7], ['Like the solver, but with larger bets', 8], ['Calls every bet, never raises', 1]]
console.log('FIRST PART: the button acts first, and the same way of playing is chosen for everybody else')
for (const [players, bb] of [[2, 25], [2, 50], [2, 100], [3, 50]]) for (const hero of ['AcAd', 'KcQc', '7c6c']) {
  console.log('\n' + players + ' players, ' + bb + ' big blinds each, the button holds ' + hero)
  for (const [name, style] of WAYS) show(name, { players, bb, ante: 10, seat: 0, hero, steps: [], also: [600, 1200, 2000], against: style === null ? null : players === 2 ? [1, style] : [1, style, 2, style] })
}
console.log('\nSECOND PART: as in the ready scenarios that use a way of playing (6 players, 100 big blinds each, 5 % rake up to 3 big blinds). It is chosen for one player, and the others then play like the solver')
for (const [title, steps, also, way] of [['UTG has only called, two folds', [1, 0, 0, 0, 0, 0], [600, 800, 1200], ['UTG calls everything', [3, 1]]], ['UTG raises to 2.5, two folds', [2, 250, 0, 0, 0, 0], [1000, 1400, 2000], ['UTG is wild', [3, 3]]], ['UTG raises to 2.5, HJ calls, CO folds', [2, 250, 1, 0, 0, 0], [1000, 1400, 2000], ['UTG is wild', [3, 3]]]]) for (const hero of ['AcAd', 'KcQc', '9c8c']) {
  console.log('\n' + title + ', the button holds ' + hero)
  for (const [name, against] of [['nothing chosen', null], way]) show(name, { players: 6, bb: 100, ante: 0, rake: true, seat: 0, hero, steps, also, against })
}
console.log('\nTHIRD PART: a way of playing is chosen for only one of the others. Raises before the flop, the button acts first (everybody 50 or 100 big blinds, ante 0.1)')
for (const [players, bb] of [[3, 50], [6, 100]]) for (const hero of ['AcAd', 'KcQc', '7c6c']) {
  const steps = players === 6 ? [0, 0, 0, 0, 0, 0] : []; console.log('\n' + players + ' players, ' + bb + ' big blinds each' + (players === 6 ? ', three folds' : '') + ', the button holds ' + hero)
  for (const [name, against] of [['nothing chosen', null], ['only the big blind: only good hands', [2, 2]], ['both blinds: only good hands', [1, 2, 2, 2]], ['only the big blind: calls every bet', [2, 1]], ['only the big blind: raises with any cards', [2, 3]]]) show(name, { players, bb, ante: 10, seat: 0, hero, steps, also: [600, 1200, 2000], against })
}
console.log('\nFOURTH PART: what the study library recommends by itself, without own sizes. Two players, the button acts first, all 1,326 hands, each kind asked three times. Of 100 hands: how often it would raise to 5 big blinds or more, all-in included')
const KINDS = []; for (let a = 0; a < 13; a++) for (let b = 0; b <= a; b++) { if (a === b) KINDS.push([RANK[a] + 'c' + RANK[a] + 'd', 6]); else { KINDS.push([RANK[a] + 'c' + RANK[b] + 'c', 4]); KINDS.push([RANK[a] + 'c' + RANK[b] + 'd', 12]) } }
for (const bb of [25, 50, 100]) for (const [name, style] of WAYS) {
  let all = 0, large = 0; for (const [hero, w] of KINDS) for (const seed of [101, 102, 103]) { const a = ask({ players: 2, bb, ante: 10, seat: 0, hero, steps: [], also: [], against: style === null ? null : [1, style] }, seed); all += w; large += w * a.choices.filter((c) => c.type === 'raise' && c.amount >= 500).reduce((s, c) => s + c.share / 1000, 0) }
  console.log('  ' + (bb + ' big blinds each').padEnd(24) + name.padEnd(42) + (100 * large / all).toFixed(1))
}
