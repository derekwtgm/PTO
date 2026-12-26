'use strict'
// What chips are worth in prize money. Pure functions, used where a loss has to be told in big blinds although the values are prizes: by the table for the user's own decisions and by the study library.

const sum = (list) => list.reduce((a, b) => a + b, 0)

/**
 * The expected prizes at a table when chips decide who finishes first, second and so on (Malmuth-Harville, "ICM"). The order of finishing is the same as if everybody finished after a random
 * time, the sooner the more chips they have; so the prize is an integral over time, and at any moment the players are independent. others: groups { chips, players } at other tables.
 * Returns f(chips by seat, seat, chips before the hand) -> the prize that this seat can expect.
 */
function prizeModel(prizes, others = []) {
  const places = prizes.length, SEATS = 8, groups = (others || []).filter((x) => x.chips > 0 && x.players > 0), away = sum(groups.map((x) => x.players)), mean = away ? sum(groups.map((x) => x.chips * x.players)) / away : 0
  // Moments of time, in steps of a part of a doubling. Near the bubble the prizes change within a few places, so many places need finer steps.
  const FINE = Math.min(120, 12 + Math.ceil(3.6 * Math.sqrt(places))), moments = [], logs = new Float64Array(1 + Math.max(0, ...groups.map((x) => x.players))); for (let n = 1; n < logs.length; n++) logs[n] = logs[n - 1] + Math.log(n)      // logs[n]: of 1 x 2 x ... x n
  const spread = (scale) => {
    if (moments.length) return
    for (let y = -26 * FINE; y < 12 * FINE; y++) {
      const t = 2 ** ((y + 0.5) / FINE) / scale; let gone = new Float64Array(places), from = 0, to = 0; gone[0] = 1      // gone[k]: the chance that k players of the other tables have finished; outside of from..to it is as good as 0
      for (const g of groups) {            // so many of n players: only the numbers around the mean have a chance worth counting
        const go = -Math.expm1(-g.chips * t), next = new Float64Array(places), n = g.players, wide = 9 * Math.sqrt(n * go * (1 - go)) + 9, first = Math.max(0, Math.floor(n * go - wide)), last = Math.min(places - 1, n, Math.ceil(n * go + wide))
        for (let k = first; k <= last; k++) {
          const chance = Math.exp(logs[n] - logs[k] - logs[n - k] - g.chips * t * (n - k) + k * Math.log(go))
          for (let i = from; i <= to && i + k < places; i++) next[i + k] += gone[i] * chance
        }
        if (first > last) { from = 0; to = -1 } else { from += first; to = Math.min(places - 1, to + last) }
        gone = next
      }
      const worth = Array.from({ length: SEATS }, (_, j) => { let v = 0; for (let i = from; i <= to && i + j < places; i++) v += gone[i] * prizes[i + j]; return v })      // for who finishes now, when j players of their own table have finished
      if (worth[0] > 0) moments.push({ t, width: t * Math.LN2 / FINE, worth })
    }
  }
  return (chips, seat, before = chips) => {
    const rivals = chips.map((x, i) => [x, i]).filter(([x, i]) => i !== seat && x > 0)
    if (!(chips[seat] > 0)) {      // out: placed behind everybody who has chips, and behind those who had more before this hand
      const ahead = away + rivals.length + before.filter((x, i) => i !== seat && x > before[seat] && !(chips[i] > 0)).length, same = before.filter((x, i) => i !== seat && x > 0 && x === before[seat] && !(chips[i] > 0)).length
      return sum(Array.from({ length: same + 1 }, (_, k) => prizes[ahead + k] || 0)) / (same + 1)
    }
    spread(mean || sum(chips) / chips.filter((x) => x > 0).length)
    let v = 0
    for (const { t, width, worth } of moments) {
      const p = [1]; for (const [x] of rivals) { const go = -Math.expm1(-x * t); p.push(0); for (let j = p.length - 1; j >= 0; j--) p[j] = p[j] * (1 - go) + (j ? p[j - 1] * go : 0) }
      let w = 0; for (let j = 0; j < p.length; j++) w += p[j] * worth[j]
      v += w * chips[seat] * Math.exp(-chips[seat] * t) * width
    }
    return v
  }
}

/**
 * What one chip is worth to a seat, in the unit of the prizes: the mean between winning and losing all that they and another player can play for, over all others at the table; the same as
 * in the solver. risk: how much more a lost chip counts than a won one, against the worst of the players in live. model: what prizeModel() gives, for who has it already.
 */
function chipValue({ prizes, others, model = prizeModel(prizes, others), chips, seat, live = chips.map((_, i) => i) }) {
  const now = model(chips, seat); let per = 0, n = 0, risk = 1
  for (const [i, theirs] of chips.entries()) if (i !== seat && theirs > 0) {
    const e = Math.min(chips[seat], theirs), moved = (by) => model(chips.map((x, k) => k === seat ? x + by : k === i ? x - by : x), seat, chips), gain = moved(e) - now, loss = now - moved(-e)
    per += (gain + loss) / (2 * e); n++; if (live.includes(i)) risk = Math.max(risk, gain > 0 ? Math.min(16, loss / gain) : 16)
  }
  return { value: per / n, risk }
}

module.exports = { prizeModel, chipValue }
