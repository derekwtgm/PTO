'use strict'
// The versions of the live solver and everything that differs between them (SPEC.md 4.1): how the program is started, what it has learned, how
// a question is written and how its answer is checked. Whoever asks a solver names the version. All of them are in the same program.
const { wire541, wire, wire539, check541, check, check539 } = require('./decision.js')
const { SOLVERS } = require('./config.js')

// data: the file beside the program with what the version has learned. story: it needs the whole hand so far, not only the chips on the table.
// mostChips: with more at one table it refuses to calculate; a long cash game can come there. MOST_CHIPS: the same for 5.41 and 5.40.
const VERSIONS = Object.freeze({
  '5.41': { args: ['--live541'], data: 'live541.dat', story: true, write: wire541, check: check541 },
  '5.40': { args: ['--live540'], data: 'live540.dat', story: true, write: wire, check },
  '5.39': { args: ['--live539'], data: null, story: false, mostChips: 8000000, write: (id, c, hand, { prizes }) => wire539(id, c, prizes), check: check539 },
})
const NEWEST = SOLVERS[0], MOST_CHIPS = 1e9, READ = Object.freeze(['--read541'])      // READ: asks 5.41 what a finished hand says about its players

/** The version that helps the user in a game with this one: 5.39 knows nothing of what happened before in the hand. */
const helperOf = (version) => version === '5.39' ? '5.40' : version
/** The version that decides instead when this one cannot calculate with so many chips. */
const ableWith = (version, chips) => chips > VERSIONS[version].mostChips ? '5.40' : version

/**
 * A question to a version. view: capture(); hand: the story of the hand; more: { luck, prizes, also, effort … }, see the wire functions.
 * Whoever changes nothing in the result can write it again and must get the same text.
 */
const ask = (version, id, view, hand, more = {}) => ({ ...more, id, version, view, args: VERSIONS[version].args, wire: VERSIONS[version].write(id, view, hand, more) })
/** The decision in the answer to a question, or a Refusal. */
const read = (q, reply) => VERSIONS[q.version].check(reply, q.id, q.view, q)

module.exports = { VERSIONS, NEWEST, MOST_CHIPS, READ, helperOf, ableWith, ask, read }
