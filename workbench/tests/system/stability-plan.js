'use strict'
// What the long run plays, and what it does to the app on purpose. Nothing here starts anything: a plan is made once, saved, and followed.

// Sixteen kinds of games. Together: practice hands, tournaments and cash games, 2 to 8 players, 2 to 300 big blinds and more, every kind of
// blinds, ante and prizes. `new` needs an app that knows these settings (solver 5.41): who sits at the table, how quickly the solver adjusts to
// the players, and the stage of a larger tournament.
const GAMES = [
  { name: 'practice hands with the usual settings', config: { mode: 'practice', seats: 8, stackBB: 25, ante: 'each' } },
  { name: 'tournament, 50 BB, blinds go up', config: { mode: 'tournament', seats: 8, stackBB: 50, blinds: 'rising', levelHands: 8, ante: 'each', payouts: 'top3' }, new: { adapt: 'normal' } },
  { name: 'cash game, 100 BB, with a rake, the solver versions and four kinds of practice opponents', config: { mode: 'cash', seats: 8, stackBB: 100, ante: 'none', rake: 5, rakeCap: 3 }, new: { adapt: 'quick', players: ['solver', '5.40', '5.39', 'solver', 'calls', 'tight', 'wild', 'learned'] } },
  { name: 'practice hands for two, 10 BB', config: { mode: 'practice', seats: 2, stackBB: 10, ante: 'big' }, new: { adapt: 'quick' } },
  { name: 'fast tournament for six', config: { mode: 'tournament', seats: 6, stackBB: 25, blinds: 'turbo', levelHands: 4, ante: 'big' }, new: { adapt: 'normal', players: ['solver', 'shoves', 'folds', 'solver', 'raises', 'big'] } },
  { name: 'cash game with a straddle, 5 to 300 BB', config: { mode: 'cash', seats: 6, stacks: [5, 12, 40, 100, 200, 300], ante: 'each', straddle: true, rake: 2.5, refill: 'always' }, new: { adapt: 'careful' } },
  { name: 'practice hands for five, 200 BB', config: { mode: 'practice', seats: 5, stackBB: 200, ante: 'none' }, new: { adapt: 'off' } },
  { name: 'tournament with an own blind plan and own prizes', config: { mode: 'tournament', seats: 8, stackBB: 100, blinds: 'own', levels: [{ sb: 50, bb: 100, ante: 0, hands: 10 }, { sb: 75, bb: 150, ante: 15, hands: 8 }, { sb: 150, bb: 300, ante: 30, hands: 8 }, { sb: 400, bb: 800, ante: 100, hands: 8 }, { sb: 1000, bb: 2000, ante: 250, hands: 8 }, { sb: 3000, bb: 6000, ante: 750, hands: 10 }], ante: 'each', payouts: 'own', prizes: [60, 30, 10] }, new: { adapt: 'own', adaptZ: 1, adaptLeast: 20 } },
  { name: 'cash game for three, 300 BB', config: { mode: 'cash', seats: 3, stackBB: 300, ante: 'each' }, new: { adapt: 'normal', players: ['solver', 'random', 'learned'] } },
  { name: 'practice hands for seven, 5 BB', config: { mode: 'practice', seats: 7, stackBB: 5, ante: 'each' }, new: { adapt: 'normal', stage: { prizes: [50, 30, 20], others: [{ players: 3, stackBB: 20 }, { players: 5, stackBB: 8 }] } } },
  { name: 'tournament for four, 15 BB, blinds stay', config: { mode: 'tournament', seats: 4, stackBB: 15, blinds: 'fixed', ante: 'none', payouts: 'top2' } },
  { name: 'cash game for two, 50 BB, with a high rake', config: { mode: 'cash', seats: 2, stackBB: 50, ante: 'none', rake: 10, rakeCap: 1 }, new: { adapt: 'quick' } },
  { name: 'short tournaments, 10 BB: many of them end and begin again', config: { mode: 'tournament', seats: 8, stackBB: 10, blinds: 'rising', levelHands: 2, ante: 'each', payouts: 'top4' }, new: { adapt: 'normal' } },
  { name: 'practice hands, everybody with other chips', config: { mode: 'practice', seats: 8, stacks: [2.1, 5, 10, 20, 40, 80, 150, 300], ante: 'big' }, new: { stage: { prizes: [40, 25, 15, 10, 6, 4], others: [{ players: 40, stackBB: 45 }] } } },
  { name: 'cash game for seven, 30 BB, with pauses between the actions', config: { mode: 'cash', seats: 7, stackBB: 30, ante: 'each', speed: 'fast' }, new: { adapt: 'normal' } },
  { name: 'tournament, 200 BB, blinds go up', config: { mode: 'tournament', seats: 8, stackBB: 200, blinds: 'rising', levelHands: 8, ante: 'each', payouts: 'top4' }, new: { adapt: 'careful' } },
]
const SHORT = [12, 2, 0, 5, 4, 9, 7, 13]      // when there is no time for all of them: these first

// What is done while the tables play. codes: what the app may note until the step is over; at any other time such a note is a fault or counts against it.
const STEPS = Object.freeze({
  pause: { text: 'Pause and Resume', codes: ['paused:user'] },
  'kill-solver': { text: 'a solver process was ended by force', codes: ['refused:crash', 'refused:bad-reply', 'unread:'] },      // Wine tells the app that such a process ended in good order, but there is no answer
  hold: { text: 'a table on hold, and "Try again"', codes: ['held:user', 'paused:all-held'] },      // the pause: when it was the only table
  burst: { text: 'forty requests at once, up to 24 at the same moment', codes: [] },
  stop: { text: 'Stop, then the saved game went on (practice hands began anew)', codes: [] },
  'freeze-solver': { text: 'a solver process stood still', codes: ['late:late', 'late:expired', 'unread:late'] },
  speed: { text: 'another speed while playing', codes: [] },
  lie: { text: 'a solver that gives wrong answers, two answers, or none', codes: ['refused:', 'late:', 'unread:', 'held:solver', 'held:too-slow', 'paused:all-held', 'paused:solver-', 'paused:user'] },
  emergency: { text: 'emergency stop, Reset, then the saved game went on', codes: [] },
  dashboard: { text: 'a dashboard was closed and opened again; play pauses when no other one is open', codes: ['paused:dashboard-closed'] },
  'no-strategy': { text: 'the strategy file of the solver was taken away and came back', codes: ['paused:solver-', 'paused:user', 'refused:crash', 'refused:refused-input', 'unread:'] },
  seat: { text: 'a game with a seat of the user: wrong, old, doubled and forbidden actions', codes: [] },
  'no-solver': { text: 'the solver program was taken away and came back', codes: ['paused:solver-', 'paused:user', 'refused:crash', 'unread:'] },
  'kill-service': { text: 'the service was ended by force; it started again and the saved game went on', codes: [] },
  restart: { text: 'the whole program was closed and started again; the saved game went on', codes: [] },
})
const GENTLE = Object.keys(STEPS).filter((k) => !['kill-service', 'restart'].includes(k))

const MINUTES = 240, SESSION_MINUTES = 15, STEP_MINUTES = 2.5
const LIMITS = Object.freeze({ inTime: 0.999, memoryShare: 0.25, memoryMB: 64, memoryMinutes: 30, page: { heapMB: 8, elements: 500, listeners: 100, ownMB: 128 } })      // of the agreement for 6.14, chapter 5; page: so much more than a quarter may the page of the window need later

/** Settings that the app can play: what it does not know, or does not accept in this combination, is left out and told. */
function fitting(game, { defaults, validateConfig }, fixed) {
  const known = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => Object.hasOwn(defaults, k))), base = { ...known(game.config), ...known(fixed) }, more = known(game.new || {}), left = Object.keys(game.new || {}).filter((k) => !Object.hasOwn(more, k))
  for (const drop of [[], ['stage'], ['stage', 'players'], ['stage', 'players', 'adapt', 'adaptZ', 'adaptLeast']]) {
    const own = Object.fromEntries(Object.entries(more).filter(([k]) => !drop.includes(k)))
    try { return { config: validateConfig({ ...own, ...base, ...known(fixed) }), left: [...new Set([...left, ...Object.keys(more).filter((k) => drop.includes(k))])] } } catch (e) { if (drop.length > 3) throw new Error('The app does not accept "' + game.name + '": ' + e.message) }
  }
  return null
}

/**
 * The plan of a run. app: { defaults, validateConfig } of the program that is tested. solver, settings: for every session. steps: the kinds of steps that are
 * wanted; without it all of them. Service and program are only restarted in the first and in the last sessions, so that between them one
 * service plays for hours: only then its memory says something. window: the window of the app is open all the time, in a real browser.
 */
function makePlan({ minutes = MINUTES, tables = 10, solver = null, settings = {}, steps = Object.keys(STEPS), seed = 6140, window = false, app }) {
  const count = Math.max(Math.ceil(minutes / SESSION_MINUTES), Math.min(SHORT.length, Math.ceil(minutes))), order = count < GAMES.length ? SHORT.concat(GAMES.map((_, i) => i).filter((i) => !SHORT.includes(i))) : GAMES.map((_, i) => i)
  const fixed = { ...settings, tables, ...(solver ? { solver } : {}) }, left = new Set()
  const sessions = Array.from({ length: count }, (_, n) => {
    const game = GAMES[order[n % order.length]], fit = fitting(game, app, { speed: game.config.speed || 'max', ...fixed, seed: seed + n }); fit.left.forEach((k) => left.add(k))
    return { n, name: game.name, config: fit.config, ms: Math.round(minutes / count * 60000), steps: [] }
  })
  const gentle = GENTLE.filter((k) => steps.includes(k)), wanted = gentle.length ? Math.max(gentle.length, Math.round(minutes / STEP_MINUTES)) : 0
  const shift = gentle.length && count % gentle.length === 0 ? 1 : 0      // so that a session never gets the same kind every time
  for (let i = 0; i < wanted; i++) sessions[i % count].steps.push(gentle[(i + shift * Math.floor(i / count)) % gentle.length])
  const hard = count > 3 ? [[0, 'kill-service'], [1, 'restart'], [count - 2, 'kill-service'], [count - 1, 'restart']] : [[0, 'kill-service'], [count - 1, 'restart']]
  for (const [n, kind] of hard) if (steps.includes(kind)) sessions[n].steps.splice(Math.ceil(sessions[n].steps.length / 2), 0, kind)
  // spread over the session, with some time before the first one and after the last one
  for (const s of sessions) s.steps = s.steps.map((kind, i) => ({ kind, at: Math.round(s.ms * (i + 1) / (s.steps.length + 1)) }))
  return { format: 'eightmax-long-run', version: 1, minutes, tables, solver, settings, seed, window: Boolean(window), sessions, leftOut: [...left] }
}

/** Is this session one of the first two or of the last two? Only there everything is closed once in a while; in between one service and one window live for hours. */
const atTheEdge = (n, count) => n < 2 || n > count - 3

/** Is this note of the app one that the step allows? */
const allows = (kind, code) => (STEPS[kind]?.codes || []).some((c) => c.endsWith(':') || c.endsWith('-') ? code.startsWith(c) : code === c)

module.exports = { GAMES, STEPS, LIMITS, MINUTES, makePlan, atTheEdge, allows }
