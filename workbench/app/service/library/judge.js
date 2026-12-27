'use strict'
// How good was a decision? (docs/design-6.14.md 3.5) Pure functions: an answer of the solver in the common form of questions.js goes in, a word, a loss and a score come out.
// The solver only estimates. So no mistake is claimed when the difference is not clearly larger than the chance error of the calculation, and even "sure" speaks
// of this error alone: what the solver assumes about the other players can be wrong all the same. That is why the strategy it has learned is heard, too: what that
// does itself is a small mistake at most, and so is a fold or a call that the solver now takes at least every second time (held in decision.js).
const { PRIZE_POOL } = require('../config.js'), { inBlinds, noiseOf, isClear, itself, held, OFTEN, SMALL } = require('../decision.js'), { prizeModel, chipValue } = require('../worth.js')

const WORDS = Object.freeze(['best', 'fine', 'small', 'mistake', 'big'])
const LIMITS = Object.freeze({ fine: [0.1, 0.01], small: SMALL, mistake: [2, 0.12] })      // up to so many big blinds or this part of the pot, whichever is more
const SOMETIMES = 50        // per mille: the solver itself takes it now and then. What it does often (OFTEN), or more often than anything else, is a matter of taste as long as it costs less than a mistake; above that its own calculation counts more
const TITLE = Object.freeze({ best: 'Good', fine: 'Fine', small: 'Small mistake', mistake: 'Mistake', big: 'Big mistake' })
const RARE = ' The solver never makes this raise itself and only estimates how the others would answer it, so take this with care.'
const NEVER = ' But the solver itself does not do that here, so take this with care.'
const SURE = Object.freeze({ sure: 'The calculation is clear about this, as long as the others play as it assumes.', likely: 'This is likely, but not certain.' })
const EPS = 1e-9

const sum = (list) => list.reduce((a, b) => a + b, 0)
const bestOf = (choices) => choices.reduce((a, x) => x.value > a.value ? x : a)
/** What the solver does most often; when it tells no shares, what it values most. */
const mainOf = (answer) => answer.choices.reduce((a, x) => (x.share ?? -1) > (a.share ?? -1) ? x : a, answer.choices.find((x) => x.type === answer.type && x.amount === answer.amount) || answer.choices[0])

/**
 * Judges the action that was taken. answer: in the common form, taken: { type, amount }, bb and pot in chips, rate: with prizes, what one chip is worth here in the unit of the answer (chipValue).
 * most: a raise above it is the same bet as this one (spot.play: cap). allIn: the whole bet that is all-in. open: nobody has bet yet, so a raise is called a bet. given: somebody has said what the others can hold or how they play. Returns
 *   word (best, fine, small, mistake, big), sure ('sure', 'likely', or null when no mistake is claimed), loss (as calculated, big blinds or percent of the prizes), noise (the same unit), lossBB (what of it counts, big
 *   blinds in any case), capped (true when only a part of the loss counts), lossPot (the same as part of the pot), score (0 to 100), best and taken (the choices of the answer), share (per mille, how often the solver does the same; null when it does not tell) and words.
 */
function judge({ answer, taken, bb, pot, rate = 1, most = Infinity, allIn = Infinity, open = answer.choices.some((x) => x.type === 'check'), given = false }) {
  const same = (x) => x.type === taken.type && (x.type !== 'raise' || Math.min(x.amount, most) === Math.min(taken.amount, most)), prize = answer.unit === 'prize'
  const own = answer.choices.find(same); if (!own) throw new RangeError('The action to judge is not one of the choices')
  if (prize && !(rate > 0)) throw new RangeError('The value of a chip is missing')
  const per = prize ? rate : 1, best = bestOf(answer.choices), lost = Math.max(0, best.value - own.value), noise = noiseOf(answer, best, own), counts = held(answer, own, lost, { bb, pot, rate: per, given }), chips = counts / per
  const unit = prize ? PRIZE_POOL / 100 : bb, close = lost <= Math.max(2 * noise, unit / 200) + EPS      // what the page shows as "nothing" is no loss either
  const upTo = ([blinds, part]) => chips <= Math.max(blinds * bb, part * pot) + EPS, share = own.share ?? null
  const taste = upTo(LIMITS.small), word = own === best || close || (taste && (share >= OFTEN || own === mainOf(answer))) ? 'best' : upTo(LIMITS.fine) || (taste && share >= SOMETIMES) ? 'fine' : upTo(LIMITS.small) ? 'small' : upTo(LIMITS.mistake) ? 'mistake' : 'big'
  const sure = word === 'best' ? null : isClear(answer, lost, noise, best, own) ? 'sure' : 'likely'
  return { word, sure, loss: lost / unit, noise: noise / unit, lossBB: chips / bb, ...(counts < lost ? { capped: true } : {}), lossPot: pot > 0 ? chips / pot : 0, score: word === 'best' ? 100 : 100 * (1 - Math.min(1, chips / (bb + 0.25 * pot))), best, taken: own, share,
    words: words({ word, sure, lost, close, share, best: doing(best, { bb, open, allIn }), own: own === best, bb, prize, learned: answer.learned, rare: own.rare || best.rare, never: (best.share ?? 10) < 10, self: counts < lost ? itself(answer, own, given) : 0, act: own.type === 'raise' ? (open ? 'bets' : 'raises') : own.type + 's' }) }
}

/** A difference in words. In a solved pot a very small one can be clear, and "0.0 BB more" would say that there is none. */
const amount = (x, bb, prize) => prize ? (x / (PRIZE_POOL / 100)).toFixed(2) + ' % of the prizes' : x < 0.05 * bb ? (x / bb).toFixed(2) + ' BB' : inBlinds(x, bb)
const doing = (x, { bb, open, allIn }) => x.type === 'raise' ? x.amount >= allIn ? 'going all-in' : (open ? 'betting ' : 'raising to ') + inBlinds(x.amount, bb) : x.type === 'call' ? 'calling' : x.type === 'check' ? 'checking' : 'folding'

/** The judgement in a sentence or two, for somebody who has just begun. never: the best choice is one that the solver itself does not take. The page shows both, so it has to be said. */
function words({ word, sure, lost, close, share, best, own, bb, prize, learned, rare, never, self, act }) {
  const often = share >= 10 ? ' The solver does the same in ' + Math.round(share / 10) + ' of 100 cases' + (['mistake', 'big'].includes(word) ? ', but its own calculation speaks against it here.' : '.') : '', doubt = learned === false ? ' The solver has never learned such a situation, so take this with care.' : rare ? RARE : ''
  const seems = best + ' seems to be worth ' + amount(lost, bb, prize) + ' more', but = ', but the solver ' + (never ? 'itself does not do that here.' : 'plays it both ways.')      // behind "does not do that here", "the same" would mean the wrong choice: then it stands in front
  if (word === 'best') return (own ? 'Good: no other choice is worth more.' + often : close ? 'Good: the calculation sees no clear difference to ' + best + '.' + often : never && often ? 'Good: t' + often.slice(2) + ' ' + seems[0].toUpperCase() + seems.slice(1) + but : 'Good: ' + seems + but + often) + doubt
  if (self) return TITLE[word] + ': ' + seems + '. But the strategy that the solver has learned ' + act + ' here in ' + Math.round(self / 10) + ' of 100 cases itself, so no more than a small mistake is counted.' + doubt
  return TITLE[word] + ': ' + best + ' is worth about ' + amount(lost, bb, prize) + ' more.' + often + ' ' + SURE[sure] + (doubt || (never && !often ? NEVER : ''))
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

module.exports = { WORDS, TITLE, LIMITS, judge, total, bestOf, mainOf, prizeModel, chipValue, doing }
