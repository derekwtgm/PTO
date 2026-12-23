// Decision positions for comparing two builds of the solver. The hands are played by the table-rule modules of the app
// with their scripted test policy, so the positions never depend on what a solver answered.
'use strict'
const path = require('node:path')

const STREETS = ['preflop', 'flop', 'turn', 'river']
const PRIZES = { chips: [0, 0, 0, 0, 0, 0, 0, 0], top3: [5000, 3000, 2000, 0, 0, 0, 0, 0], winner: [10000, 0, 0, 0, 0, 0, 0, 0] }
const TABLES = [
  { format: 'tournament-8max', stack: 2500 }, { format: 'tournament-6max', stack: 5000 }, { format: 'tournament-8max', stack: 700 },
  { format: 'tournament-6max', stack: 20000 }, { format: 'tournament-8max', stacks: [300, 9000, 1200, 2500, 15000, 640, 4000, 2100] },
  { format: 'tournament-6max', stacks: [0, 1500, 8000, 0, 950, 3000] }, { format: 'tournament-8max', stacks: [0, 0, 4000, 0, 0, 6500, 0, 0] },
]

/** The question of SPEC.md section 4.1, written a second time from the table itself: it must equal the line the app builds. */
function line(id, t, prizes) {
  const l = t.legal(), me = t.players[t.actor], fields = [id, t.actor, t.board.length, t.currentBet, l.canRaise ? l.minRaiseTo : 0, me.cards[0], me.cards[1]]
  for (const c of t.board) fields.push(c)
  for (let i = 0; i < 8; i++) { const p = t.players[i]; if (p) fields.push(p.stack, p.bet, p.total, p.folded ? 1 : 0); else fields.push(0, 0, 0, 1) }
  fields.push(1, ...prizes)
  for (let i = 0; i < 8; i++) fields.push(100, 85, 65, 40)
  return fields.join(' ')
}

/** perStreet positions of every street, spread over seven kinds of tables, chips and two prize structures. */
function positions(app, perStreet) {
  const { setupFromOptions, newTable, ScriptedPolicy } = require(path.join(app, 'engine/sim-tournament.js'))
  const decision = require(path.join(app, 'service/decision.js'))
  const out = [], count = Object.fromEntries(STREETS.map((s) => [s, 0])), kinds = Object.keys(PRIZES)
  for (let round = 0; STREETS.some((s) => count[s] < perStreet); round++) {
    if (round > 5000) throw new Error('Not enough positions: ' + JSON.stringify(count))
    const { setup } = setupFromOptions(TABLES[round % TABLES.length])
    const t = newTable(1, 6120 + round, setup, { audit: true }), policy = new ScriptedPolicy(900 + round, ['mixed', 'passive', 'aggressive'][round % 3])
    t.startHand()
    for (let step = 0; t.status === 'playing'; step++) {
      // Not every decision of a hand: positions that follow each other are too much alike.
      if (count[t.street] < perStreet && (step + round) % 3 === 0) {
        const id = out.length + 1, utility = kinds[out.length % kinds.length], prizes = PRIZES[utility]
        const capture = decision.capture(t), wire = decision.wire(id, capture, prizes)
        if (wire !== line(id, t, prizes)) throw new Error('The app asks something else than SPEC.md section 4.1 describes: ' + wire)
        count[t.street]++
        out.push({ id, street: t.street, players: t.players.filter((p) => !p.folded).length, utility, wire, capture, prizes })
      }
      const d = policy.decide(t)
      t.execute(t.request(d.type, d.amount, step), step)
    }
    if (!t.audit.ok) throw new Error('The rule check failed: ' + JSON.stringify(t.audit.summary().firstProblems))
  }
  return { list: out, check: decision.check }
}

module.exports = { positions }
