'use strict'
// What can be chosen before the start (SPEC.md 4.3), and how a tournament and a cash game follow from it.
const TS = require('../engine/tournament-structure.js')
const { UserError } = require('./errors.js')

const PAUSES = Object.freeze({ relaxed: 1500, normal: 700, fast: 150, max: 0 })   // ms between two actions at a table
const BLINDS = Object.freeze({ sb: 50, bb: 100, ante: 10 })                       // practice hands, cash games and the first level of every ready-made blind plan
const PRIZE_POOL = 10000                                                          // so one prize unit is 0.01 % of the pool
const LIMITS = Object.freeze({ practice: [2.1, 10000], tournament: [10, 1000], cash: [5, 1000] })
const ANTES = Object.freeze({ each: 'individual', big: 'big-blind', none: 'none' })
const PRIZES = Object.freeze({ winner: [100], top2: [65, 35], top3: [50, 30, 20], top4: [40, 30, 20, 10] })
// Fields that need another one come after it.
const defaults = Object.freeze({ tables: 4, mode: 'practice', seats: 8, stackBB: 25, stacks: null, speed: 'normal', ante: 'each', levelHands: 8, levels: null, blinds: 'fixed', prizes: null, payouts: 'winner', straddle: false, rake: 0, rakeCap: 0, refill: 'broke', you: false, solver: '5.40', seed: null })

const whole = (x, least, most) => Number.isInteger(x) && x >= least && x <= most
const number = (x, least, most) => typeof x === 'number' && x >= least && x <= most
const cut = (x, digits) => Math.round(x * 10 ** digits) / 10 ** digits

/** The clean settings, or a UserError with a sentence. A field that is missing gets its default. */
function validateConfig(input = {}) {
  const c = { ...defaults }, no = (message) => { throw new UserError('bad-setting', message) }
  if (!input || typeof input !== 'object' || Array.isArray(input)) no('The settings could not be read. Please choose them again.')
  for (const k of Object.keys(defaults)) if (input[k] !== undefined) c[k] = input[k]
  const oneOf = (k, list, text) => { if (!list.includes(c[k])) no(text) }
  if (!whole(c.tables, 1, 10)) no('Choose between 1 and 10 tables.')
  oneOf('mode', Object.keys(LIMITS), 'Choose practice hands, a tournament or a cash game.')
  if (!whole(c.seats, 2, 8)) no('Choose between 2 and 8 players for each table.')
  oneOf('speed', Object.keys(PAUSES), 'Choose one of the four speeds.')
  oneOf('ante', Object.keys(ANTES), 'Choose who pays the ante: everybody, only the big blind, or nobody.')
  oneOf('blinds', ['fixed', 'rising', 'turbo', 'own'], 'Choose how the blinds go up.')
  oneOf('payouts', [...Object.keys(PRIZES), 'own'], 'Choose who gets a prize.')
  oneOf('refill', ['broke', 'always'], 'Choose when players buy in again.')
  oneOf('solver', ['5.40', '5.39'], 'Choose one of the two ways of deciding.')
  for (const k of ['straddle', 'you']) if (typeof c[k] !== 'boolean') no('The settings could not be read. Please choose them again.')
  const [least, most] = LIMITS[c.mode], range = ' from ' + least + ' to ' + most.toLocaleString('en-US') + ' big blinds.'
  if (!number(c.stackBB, least, most)) no('Choose a starting stack' + range)
  c.stackBB = cut(c.stackBB, 2)
  if (c.stacks !== null) {
    if (!Array.isArray(c.stacks) || c.stacks.length !== c.seats || !c.stacks.every((x) => number(x, least, most))) no('Give each of the ' + c.seats + ' players a starting stack' + range)
    c.stacks = c.stacks.map((x) => cut(x, 2))
  }
  if (!whole(c.levelHands, 1, 200)) no('Choose between 1 and 200 hands for each level.')
  if (c.levels !== null) {
    if (!Array.isArray(c.levels) || !whole(c.levels.length, 1, 30)) no('Your blind plan needs between 1 and 30 levels.')
    c.levels = c.levels.map((l, i) => {
      const { sb, bb, ante = 0, hands } = l || {}, at = 'Level ' + (i + 1) + ' of your blind plan: ', before = c.levels[i - 1]
      if (!whole(bb, 2, 1e6) || !whole(sb, 1, bb)) no(at + 'the small blind must be at least 1 chip and not more than the big blind, and the big blind at least 2 chips.')
      if (!whole(ante, 0, bb)) no(at + 'the ante must be a whole number of chips, at most the big blind.')
      if (!whole(hands, 1, 200)) no(at + 'choose between 1 and 200 hands.')
      if (before && (bb < before.bb || sb < before.sb)) no(at + 'the blinds must not be lower than in the level before.')
      return { sb, bb, ante, hands }
    })
  }
  if (c.prizes !== null) {
    if (!Array.isArray(c.prizes) || !whole(c.prizes.length, 1, 8) || !c.prizes.every((x) => number(x, 0.01, 100))) no('Give between 1 and 8 prizes, each more than 0 percent.')
    c.prizes = c.prizes.map((x) => cut(x, 2))
    if (Math.abs(c.prizes.reduce((a, b) => a + b, 0) - 100) > 0.001) no('Your prizes must add up to 100 percent.')
    if (c.prizes.some((x, i) => i > 0 && x > c.prizes[i - 1])) no('A lower place must not get more than a higher one.')
  }
  if (!number(c.rake, 0, 10)) no('Choose a rake from 0 to 10 percent.')
  if (!number(c.rakeCap, 0, 100)) no('Choose the most that is taken from one pot: 0 to 100 big blinds, 0 for no limit.')
  c.rake = cut(c.rake, 1); c.rakeCap = c.rakeCap && Math.max(0.01, cut(c.rakeCap, 2))      // a tiny limit must not become 0, which means none
  if (c.seed !== null && !whole(c.seed, 1, 2 ** 32 - 1)) no('The number for repeating the same cards must be a whole number from 1 to 4,294,967,295.')
  // what belongs together
  if (c.mode === 'cash' && c.ante === 'big') no('In a cash game everybody pays the ante, or nobody does.')
  if (c.mode === 'tournament') {
    if (c.blinds === 'own' && !c.levels) no('Fill in your blind plan, or choose a ready one.')
    const high = c.blinds === 'own' && c.ante === 'each' ? c.levels.findIndex((l) => l.ante >= l.bb) : -1
    if (high >= 0) no('Level ' + (high + 1) + ' of your blind plan: an ante that everybody pays must be lower than the big blind.')
    if (c.payouts === 'own' && !c.prizes) no('Fill in your prizes, or choose ready ones.')
    if (c.payouts === 'own' && c.prizes.length > c.seats) no('There are more prizes than players.')
    if (PRIZES[c.payouts]?.length > c.seats) no('There are more prizes than players.')
    if (Math.max(...stacksOf(c)) > TS.LIMITS.maxStack) no('With these blinds a starting stack would have more than 100,000 chips. Choose a smaller stack or lower blinds.')
    const plan = TS.validateStructure(structureOf(c))
    if (!plan.ok) no('This blind plan cannot be played: ' + plan.errors[0].message + '.')
  }
  return c
}

/** The blind plan of a tournament in the form of the engine. */
function structureOf(c) {
  const base = TS.preset(c.blinds === 'rising' ? 'standard-hands' : c.blinds === 'turbo' ? 'turbo-hands' : 'fixed-25bb'), kind = ANTES[c.ante]
  const ante = (l, individual) => kind === 'none' ? 0 : kind === 'big-blind' ? l.big : individual ? l.ante : Math.round(l.big / 10)
  if (c.blinds === 'own') base.levels = c.levels.map((l) => ({ small: l.sb, big: l.bb, ante: kind === 'none' ? 0 : l.ante, hands: l.hands }))
  else base.levels = base.levels.map((l) => ({ ...l, ante: ante(l, base.anteType === 'individual'), ...(c.blinds === 'fixed' ? {} : { hands: c.levelHands }) }))
  if (c.blinds !== 'fixed') Object.assign(base, { name: c.blinds === 'own' ? 'Own blind plan' : 'Blinds go up every ' + c.levelHands + ' hands', speed: 'custom', progression: base.levels.length > 1 ? 'hands' : 'fixed', breaks: [] })
  if (base.progression === 'fixed') base.levels = base.levels.map(({ hands, ...l }) => l)
  return { ...base, anteType: kind, startingStack: Math.min(TS.LIMITS.maxStack, stacksOf(c, base.levels[0].big)[0]) }
}

/** What each player starts with, in chips: big blinds of the first level. */
function stacksOf(c, bb = c.mode === 'tournament' && c.blinds === 'own' ? c.levels[0].bb : BLINDS.bb) {
  return Array.from({ length: c.seats }, (_, i) => Math.round((c.stacks ? c.stacks[i] : c.stackBB) * bb))
}

/** The prizes of a tournament in the form of the engine, or null when the winner gets everything. */
function payoutsOf(c) {
  const list = c.payouts === 'own' ? c.prizes : PRIZES[c.payouts]
  return list.length > 1 ? TS.payoutsFromPercent(list, PRIZE_POOL) : null
}

module.exports = { PAUSES, BLINDS, PRIZE_POOL, LIMITS, ANTES, PRIZES, defaults, validateConfig, structureOf, stacksOf, payoutsOf }
