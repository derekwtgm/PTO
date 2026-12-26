'use strict'
// How much solver 5.41 calculates on this computer, so that its answers come in time (SPEC.md 4.2).

const USUAL = 2                          // so much 5.41 calculates for a decision at a table (0 to 4, see wire541 in decision.js)
const LIGHTER = 2                        // at most so many steps less than that
const CALM = [1000, 8000]                // after so many decisions in time it calculates one step more again, at first and at most

/**
 * One pace for all tables and for one game after the other, because the computer is the same. A river between two players is solved exactly. That takes several times as long as anything else, so it has a pace of
 * its own: else one heavy river would make all other decisions less certain too.
 * After an answer that came too late it calculates one step less, else the next decision would wait for the same late answer again. After enough decisions in time, of either kind, it calculates one step more again.
 * When that was too early, it waits twice as long before it tries the next time, and half as long again when it went well.
 */
class Pace {
  #most; #own
  constructor([first, most] = CALM) { this.#most = [first, most]; this.#own = [0, 1].map(() => ({ less: 0, calm: 0, after: first, tried: false })) }

  /** So many steps less than usual are calculated now. solves: is it a decision that 5.41 solves exactly? */
  less(solves) { return this.#own[Number(solves)].less }
  /** The same for both kinds: [in general, rivers between two players]. */
  view() { return this.#own.map((p) => p.less) }

  /** An answer came too late, although so much less was calculated. Ten tables can be late at once: what was asked before the first of them told it says nothing new. */
  late(solves, less) {
    const p = this.#own[Number(solves)]; if (less < p.less) return
    if (p.tried) p.after = Math.min(this.#most[1], 2 * p.after)
    p.less = Math.min(LIGHTER, p.less + 1); p.calm = 0; p.tried = false
  }

  /**
   * An answer could not be used, although so much less was calculated. So many steps less for the next try of the same decision. When less was not good enough, it is more: else every try, and every "Try again",
   * would bring the same useless answer.
   */
  next(solves, less, code) {
    if (code === 'unsupported') return Math.max(0, less - 1)
    if (code === 'late' || code === 'expired') this.late(solves, less)
    return Math.min(LIGHTER, Math.max(less + 1, this.less(solves)))
  }

  /** A decision of 5.41 was made in time, at whatever table. */
  inTime() {
    for (const p of this.#own) {
      if (++p.calm < p.after) continue
      p.calm = 0; if (p.less) { p.less--; p.tried = true } else { p.after = Math.max(this.#most[0], p.after / 2); p.tried = false }
    }
  }
}

module.exports = { Pace, USUAL, LIGHTER, CALM }
