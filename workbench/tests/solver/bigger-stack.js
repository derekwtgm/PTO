'use strict'
// How often does the solver call when a player with more chips goes all-in after the flop? A measurement, there is nothing to pass. It plays at the app's own table for two:
// the solver has 20 big blinds, the user has 20, 60 or 100 and goes all-in at the first chance after the flop. Chips that nobody can match must make no difference.
//   node tests/solver/bigger-stack.js <hands> <mwcli> [another mwcli ...]     live540.dat has to lie beside each mwcli
const { spawnSync } = require('node:child_process')
const { GameTable } = require('../../app/service/table.js'), { validateConfig } = require('../../app/service/config.js')
const [hands, ...solvers] = process.argv.slice(2); if (!(Number(hands) > 0) || !solvers.length) { console.error('node tests/solver/bigger-stack.js <hands> <mwcli> [another mwcli ...]'); process.exit(2) }

const ask = (exe, wire) => { const r = spawnSync(exe, ['--live540'], { input: wire + '\n', encoding: 'utf8' }); if (r.status !== 0) { console.error(r.stderr || 'The solver ended with ' + r.status); process.exit(1) } return JSON.parse(r.stdout) }
for (const exe of solvers) {
  const { build } = ask(exe, '1 500 1 50 100 10 0 0 0 0 0 0 2000 2000 0 0 0 0 0 0 51 50 0 0 0 0 0 0 0 0 0 0 0'); console.log('Solver build ' + build + ', ' + hands + ' hands with each stack')
  for (const stack of [20, 60, 100]) {
    const g = new GameTable({ id: 1, config: validateConfig({ mode: 'practice', seats: 2, stacks: [stack, 20], you: true }), seed: 4711, build }); let id = 0, asked = 0, called = 0, lost = 0
    for (let n = 0; n < Number(hands); n++) {
      g.deal(); let all = false
      while (g.playing) {
        const now = Date.now(), ticket = g.issue(++id, now)
        if (g.yours) { const t = g.turn(); if (g.t.street !== 'preflop' && t.canRaise && !all) { all = true; g.play(ticket, 'raise', t.maxRaiseTo, now) } else g.play(ticket, t.canCheck ? 'check' : 'call', 0, now); continue }
        const reply = ask(exe, ticket.wire), call = reply.choices.find((c) => c.type === 'call'); g.commit(ticket, { reply, waitMs: 0 }, now + 1)
        if (all && call) { asked++; called += call.share / 1000; lost += call.share / 1000 * Math.max(0, -call.value) / 100 }
      }
    }
    console.log('  the user has ' + String(stack).padStart(3) + ' BB, the solver 20 BB: ' + asked + ' times all-in after the flop, the solver calls ' + (100 * called / asked).toFixed(1) + ' %; calls with a negative estimate cost it ' + (lost / asked).toFixed(2) + ' BB for each all-in')
  }
}
