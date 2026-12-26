'use strict'
// What --read541 tells about a player, 141 whole numbers in thousandths, invented so that they could come from real hands (decision.possible, Seen::sound in solver/model541.hpp).

/** Somebody of whom nothing is known after so many hands. */
const nobody = (hands = 0) => Array.from({ length: 141 }, (_, i) => i === 0 ? hands * 1000 : i > 96 && i < 121 ? 1000 : 0)

/** The numbers after one more hand, in which they acted so many times (or some times). draw(i, n): a whole number from 0 up to n - 1 for the number i. */
function grown(old, draw, acted = null) {
  const x = old.slice(), move = (i, most, low, high) => { x[i] = Math.min(high, Math.max(low, x[i] + draw(i, 2 * most + 1) - most)) + 0 }      // + 0: never -0, which a line of text does not know
  x[0] += 1000
  for (let i = 1; i < 25; i++) { x[i] += i > 1 || acted === null ? 1000 * (draw(i, 3) === 0) : 1000 * acted; x[i + 24] += draw(i + 24, 700); x[i + 48] = Math.min(x[i + 24], x[i + 48] + draw(i + 48, 200)); move(i + 72, 400, -9000, 9000); x[i + 96] = Math.min(40000, x[i + 96] + draw(i + 96, 300)) }
  for (const i of [121, 122]) { x[i] += 1000 * draw(i, 2); move(i + 2, 900, -3 * x[i], 3 * x[i]) }
  for (let i = 125; i < 130; i++) move(i, 1500, -1e9, 1e9)
  x[130] += 1000 * draw(130, 2); for (let i = 131; i < 141; i++) move(i, 800, -20000, 16000)
  return x
}

module.exports = { nobody, grown }
