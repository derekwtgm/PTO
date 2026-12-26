'use strict'
// Plays the hands that fill the study library in the pictures, and writes them to hands.json. Only needed when other hands are wanted: the file is in the repository, so that no picture waits for them.
//   node docs/manual/hands.js <program folder of tools/tree.js linux>
// The tables of the program play them without a time limit, with fixed seeds. Seat 1 stands for the reader: first it calls everything, then it gives up too often, and at last it is a solver.
// All others are solver 5.40, which does not change any more. pictures.js spreads the hands over some weeks and lets solver 5.41 review them.
const fs = require('node:fs'), path = require('node:path'), { spawn } = require('node:child_process')

const app = path.resolve(process.argv[2] || '.', 'app'), solver = path.join(app, 'solver/mwcli'); if (!fs.existsSync(solver)) { console.error('node docs/manual/hands.js <program folder>'); process.exit(2) }
const { GameTable } = require(path.join(app, 'service/table.js')), { validateConfig } = require(path.join(app, 'service/config.js')), { build } = JSON.parse(fs.readFileSync(path.join(app, 'build.json'), 'utf8')).solver
const READERS = ['calls', 'folds', 'solver'], TABLES = 6, HANDS = 7

const ask = ({ version, wire }) => new Promise((done, failed) => {
  let out = '', err = ''; const p = spawn(solver, [version === '5.40' ? '--live540' : '--live541']); p.on('error', failed); p.stdout.on('data', (x) => { out += x }); p.stderr.on('data', (x) => { err += x })
  p.on('close', (code) => { if (code === 0) done(JSON.parse(out)); else failed(new Error('The solver ended with ' + code + ': ' + err)) }); p.stdin.end(wire + '\n')
})

/** One table for one kind of reader. Of a hand only what the import of the library needs is kept. */
async function play(reader, seed, table) {
  const config = validateConfig({ mode: 'cash', tables: TABLES, seats: 6, stackBB: 100, ante: 'none', speed: 'max', refill: 'always', adapt: 'off', solver: '5.40', players: [reader, ...Array(5).fill('solver')], seed }), g = new GameTable({ id: table, config, seed, build }), hands = []
  for (let id = 1; hands.length < HANDS;) {
    g.deal(); while (g.playing) { const ticket = g.issue(id++, 0); g.commit(ticket, { reply: await ask(ticket) }, 1) }
    const { sb, bb, ante, anteType, straddle, dealer, board, rake, players, actions, winners } = g.record()
    hands.push({ origin: 'you', hero: 0, kind: 'cash', mode: 'cash', source: 'simulator', sb, bb, ante, anteType, straddle, dealer, board, rake, rules: { rakePercent: 0, rakeCapBB: 0, prizes: null, others: null, straddle: 0 },
      players: players.map(({ seat, before, cards }) => ({ seat, before, cards })), actions: actions.map(({ seat, type, amount }) => ({ seat, type, amount })), winners: winners.map(({ seat, amount }) => ({ seat, amount })) })
  }
  return hands
}

async function main() {
  const all = []; for (const [n, reader] of READERS.entries()) all.push(...(await Promise.all(Array.from({ length: TABLES }, (_, i) => play(reader, 6141 + n, i + 1)))).flat())
  const lines = all.map((h, i) => JSON.stringify({ table: 1, hand: i + 1, ...h })); fs.writeFileSync(path.join(__dirname, 'hands.json'), '{"format":"eightmax-workbench-hands","version":1,"hands":[\n' + lines.join(',\n') + '\n]}\n')
  console.log(all.length + ' hands')
}

main().catch((e) => { console.error(e); process.exit(1) })
