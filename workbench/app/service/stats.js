'use strict'
// How the players act before the flop, counted over finished hands (the same counters as in 6.10, now also per position).
const FIELDS = ['hands', 'vpip', 'pfr', 'threeOpp', 'three', 'fourOpp', 'four']
const blank = () => Object.fromEntries(FIELDS.map((k) => [k, 0]))

class PreflopStats {
  #seats = new Map(); #positions = new Map()

  /** hand: { table, players: [{seat, position}], actions: [{street, seat, type}] } */
  add(hand) {
    const flags = new Map(hand.players.map((p) => [p.seat, new Set()]))
    let raises = 0
    for (const a of hand.actions) {
      const f = flags.get(a.seat)
      if (a.street !== 'preflop' || !f) continue
      if (raises === 1) f.add('threeOpp')
      if (raises === 2) f.add('fourOpp')
      if (a.type === 'call' || a.type === 'raise') f.add('vpip')
      if (a.type === 'raise') { f.add('pfr'); if (raises === 1) f.add('three'); if (raises === 2) f.add('four'); raises++ }
    }
    for (const p of hand.players) for (const [map, key, id] of [[this.#seats, hand.table + '/' + p.seat, { table: hand.table, seat: p.seat }], [this.#positions, p.position, { position: p.position }]]) {
      if (key === null) continue
      if (!map.has(key)) map.set(key, { ...id, ...blank() })
      const row = map.get(key); row.hands++; for (const k of flags.get(p.seat)) row[k]++
    }
  }

  view() {
    const order = ['UTG', 'UTG+1', 'MP', 'HJ', 'CO', 'BTN', 'BTN/SB', 'SB', 'BB']
    return { bySeat: [...this.#seats.values()].sort((a, b) => a.table - b.table || a.seat - b.seat), byPosition: [...this.#positions.values()].sort((a, b) => order.indexOf(a.position) - order.indexOf(b.position)) }
  }
}

module.exports = { PreflopStats }
