'use strict'
// How good was a decision? (docs/design-6.14.md 3.5) Pure functions: an answer of the solver in the common form of questions.js goes in, a word, a loss and a score come out.
// The solver only estimates. So no mistake is claimed when the difference is not clearly larger than the chance error of the calculation, and even "sure" speaks
// of this error alone: what the solver assumes about the other players can be wrong all the same.
const { PRIZE_POOL } = require('../config.js'), { inBlinds } = require('../decision.js')

const WORDS = Object.freeze(['best', 'fine', 'small', 'mistake', 'big'])
const LIMITS = Object.freeze({ fine: [0.1, 0.01], small: [0.5, 0.04], mistake: [2, 0.12] })      // up to so many big blinds or this part of the pot, whichever is more
const OFTEN = 250, SOMETIMES = 50        // per mille: the solver itself takes it so often. That makes a choice a matter of taste as long as it costs less than a mistake; above that its own calculation counts more
const TITLE = Object.freeze({ best: 'Good', fine: 'Fine', small: 'Small mistake', mistake: 'Mistake', big: 'Big mistake' })
const SURE = Object.freeze({ sure: 'The calculation is clear about this.', likely: 'This is likely, but not certain.' })
const EPS = 1e-9

const sum = (list) => list.reduce((a, b) => a + b, 0)
const bestOf = (choices) => choices.reduce((a, x) => x.value > a.value ? x : a)
/** What the solver does most often; when it tells no shares, what it values most. */
const mainOf = (answer) => answer.choices.reduce((a, x) => (x.share ?? -1) > (a.share ?? -1) ? x : a, answer.choices.find((x) => x.type === answer.type && x.amount === answer.amount) || answer.choices[0])

/**
 * The standard error of the difference between two choices, in the unit of the answer. All choices of one answer are played with the same cards, so the error of the difference is smaller than
 * the errors of the two values suggest. When the solver tells it ("noise": against its own best choice), that is used; otherwise the larger number that the two values allow.
 * For a solved river nothing is left to chance; what is missing there is how far the solution was from its end (gap, a part of the pot).
 */
function noiseOf(answer, a, b, pot, rate = 1) {
  if (a === b || answer.method === 'exact') return 0
  if (answer.method === 'solved') return answer.gap * pot * rate
  const told = Number.isFinite(a.noise) && Number.isFinite(b.noise)
  return told ? Math.hypot(a.noise, b.noise) : Math.hypot(a.se || 0, b.se || 0)
}

/**
 * Judges the action that was taken. answer: in the common form, taken: { type, amount }, bb and pot in chips, rate: with prizes, what one chip is worth here in the unit of the answer (chipValue).
 * most: a raise above it is the same bet as this one (spot.play: cap). open: nobody has bet yet, so a raise is called a bet. Returns
 *   word (best, fine, small, mistake, big), sure ('sure', 'likely', or null when no mistake is claimed), loss (big blinds, or percent of the prizes), noise (the same unit), lossBB (big blinds in any case),
 *   lossPot (part of the pot), score (0 to 100), best and taken (the choices of the answer), share (per mille, how often the solver does the same; null when it does not tell) and words.
 */
function judge({ answer, taken, bb, pot, rate = 1, most = Infinity, open = answer.choices.some((x) => x.type === 'check') }) {
  const same = (x) => x.type === taken.type && (x.type !== 'raise' || Math.min(x.amount, most) === Math.min(taken.amount, most)), prize = answer.unit === 'prize'
  const own = answer.choices.find(same); if (!own) throw new RangeError('The action to judge is not one of the choices')
  if (prize && !(rate > 0)) throw new RangeError('The value of a chip is missing')
  const per = prize ? rate : 1, best = bestOf(answer.choices), lost = Math.max(0, best.value - own.value), noise = noiseOf(answer, best, own, pot, per), chips = lost / per
  const upTo = ([blinds, part]) => chips <= Math.max(blinds * bb, part * pot) + EPS, share = own.share ?? null
  const taste = upTo(LIMITS.small) ? share : 0, word = own === best || lost <= 2 * noise + EPS || taste >= OFTEN ? 'best' : upTo(LIMITS.fine) || taste >= SOMETIMES ? 'fine' : upTo(LIMITS.small) ? 'small' : upTo(LIMITS.mistake) ? 'mistake' : 'big'
  const sure = word === 'best' ? null : lost > 3 * noise ? 'sure' : 'likely', unit = prize ? PRIZE_POOL / 100 : bb
  return { word, sure, loss: lost / unit, noise: noise / unit, lossBB: chips / bb, lossPot: pot > 0 ? chips / pot : 0, score: word === 'best' ? 100 : 100 * (1 - Math.min(1, chips / (bb + 0.25 * pot))), best, taken: own, share,
    words: words({ word, sure, lost, noise, share, best: doing(best, bb, open), own: own === best, bb, prize, learned: answer.learned }) }
}

const amount = (x, bb, prize) => prize ? (x / (PRIZE_POOL / 100)).toFixed(2) + ' % of the prizes' : inBlinds(x, bb)
const doing = (x, bb, open) => x.type === 'raise' ? (open ? 'betting ' : 'raising to ') + inBlinds(x.amount, bb) : x.type === 'call' ? 'calling' : x.type === 'check' ? 'checking' : 'folding'

/** The judgement in a sentence or two, for somebody who has just begun. */
function words({ word, sure, lost, noise, share, best, own, bb, prize, learned }) {
  const often = share >= 10 ? ' The solver does the same in ' + Math.round(share / 10) + ' of 100 cases' + (['mistake', 'big'].includes(word) ? ', but its own calculation speaks against it here.' : '.') : '', doubt = learned === false ? ' The solver has never learned such a situation, so take this with care.' : ''
  if (word === 'best') return (own ? 'Good: no other choice is worth more.' : lost <= 2 * noise + EPS ? 'Good: the calculation sees no clear difference to ' + best + '.' : 'Good: ' + best + ' seems to be worth ' + amount(lost, bb, prize) + ' more, but the solver plays it both ways.') + often + doubt
  return TITLE[word] + ': ' + best + ' is worth about ' + amount(lost, bb, prize) + ' more.' + often + ' ' + SURE[sure] + doubt
}

/**
 * The mean score of several judged decisions, what they cost together in big blinds, and how many there are of each word. A decision with the word "best" costs nothing: its difference is chance or a matter of
 * taste, and adding up such differences, which are never below zero, would make losses out of nothing. worst: the one with the gravest word, and of these the most expensive one; null when no mistake was found.
 */
function total(list) {
  const count = Object.fromEntries(WORDS.map((w) => [w, 0])), grave = (x) => WORDS.indexOf(x.word); for (const x of list) count[x.word]++
  return { decisions: list.length, score: list.length ? sum(list.map((x) => x.score)) / list.length : null, loss: sum(list.map((x) => x.word === 'best' ? 0 : x.lossBB)), count,
    worst: list.filter((x) => grave(x) > 1).reduce((a, x) => !a || grave(x) > grave(a) || (grave(x) === grave(a) && x.lossBB > a.lossBB) ? x : a, null) }
}

// ------------------------------------------------------------------ what a chip is worth in prize money

/**
 * The expected prizes at a table when chips decide who finishes first, second and so on (Malmuth-Harville, "ICM"). The order of finishing is the same as if everybody finished after a random
 * time, the sooner the more chips he has; so the prize is an integral over time, and at any moment the players are independent. others: groups { chips, players } at other tables.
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
      const worth = Array.from({ length: SEATS }, (_, j) => { let v = 0; for (let i = from; i <= to && i + j < places; i++) v += gone[i] * prizes[i + j]; return v })      // for who finishes now, when j players of his own table have finished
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
 * What one chip is worth to a seat, in the unit of the prizes: the mean between winning and losing all that he and another player can play for, over all others at the table; the same as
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

module.exports = { WORDS, TITLE, judge, total, bestOf, mainOf, noiseOf, prizeModel, chipValue, doing }
