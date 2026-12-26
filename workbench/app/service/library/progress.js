'use strict'
// Progress (docs/design-6.14.md 3.4, 3.6): how the user decides, day by day and part by part, from the answers of all trainings and from the reviewed hands that the user has played or brought in.
// Hands of the simulator's players and of a bot platform are not the user's. Kept questions of a training are not counted either, because their answers are there already.
// A part is called weak only when there are enough decisions, and when the difference to all others is larger than chance explains.
const { LABELS } = require('../../engine/position-map.js'), { GROUPS } = require('./marks.js'), judging = require('./judge.js'), S = require('./scenarios.js'), { UserError } = require('../errors.js')

const ENOUGH = 30                        // decisions in a part, and outside of it, before anything is said about it
const CLEAR = 3                          // so many standard errors a part must be worse than the rest. About 25 parts are looked at, and one that was only unlucky should hardly ever be among the weak ones: measured, that is so in 1 to 3 of 100 looks
const WEAKEST = 3, REST = 10             // parts in the reply; ms of work before the tables have their turn
const OWN = ['you', 'import']            // where hands come from whose hero is the user
const cut = (x, digits = 1) => x === null ? null : Math.round(x * 10 ** digits) / 10 ** digits
const words = (group) => GROUPS.find(([id]) => id === group)[2], filter = (name) => S.FILTERS.find(([id]) => id === name)[2]
/** [name, its name for the user, values: [[value, its name], …]]: by what the decisions are put in order. */
const PARTS = [['street', 'Street', S.CHOICES.streets.map(({ id, name }) => [id, name])], ['position', 'Position', words('position')], ['pot', 'Kind of pot', filter('pot')], ['stack', 'Own stack', words('stack')], ['kind', 'Kind of game', S.CHOICES.kinds.map(({ id, name }) => [id, name])]]

/** The day of a moment on the clock of this PC, as 2026-12-24. */
const dayOf = (at) => { const d = new Date(at), two = (x) => String(x).padStart(2, '0'); return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()) }
/** Decisions in numbers: score (0 to 100), loss (big blinds in 100 decisions), and how many there are of each word, also as a share in percent. */
function numbers(list) {
  const { decisions, score, loss, count } = judging.total(list)
  return { decisions, score: cut(score), loss: decisions ? cut(100 * loss / decisions) : null, count, share: Object.fromEntries(Object.entries(count).map(([word, n]) => [word, decisions ? cut(100 * n / decisions) : 0])) }
}
/** The judged decisions of the user in a reviewed hand of the library. */
function ofHand(hand) {
  const own = hand.players.find((p) => p.seat === hand.hero), blind = own && S.isBlind(own.position); if (!own || !Array.isArray(hand.review?.decisions)) return []
  return hand.review.decisions.filter((d) => d.seat === hand.hero && hand.actions[d.step] && d.word && Number.isFinite(d.score) && Number.isFinite(d.lossBB)).map(({ step, word, score, lossBB }) => {
    const { street } = hand.actions[step], { pot } = S.beforeFlop(hand.actions.slice(0, step).filter((a) => a.street === 'preflop'), hand.hero, { blind, early: street === 'preflop' })
    return { at: hand.playedAt, kind: hand.kind, position: own.position, street, stack: S.depthOf(own.before, hand.bb), pot, word, score, lossBB }
  })
}

/** The parts in which the user is clearly weaker than in all others, the weakest first. By the score, because it counts what was lost against the size of the pot: on the river pots are larger, and so is what can be lost. */
function weakest(list) {
  const add = (a, d) => { a.n++; a.x += d.score; a.xx += d.score ** 2; return a }, sums = () => ({ n: 0, x: 0, xx: 0 }), all = list.reduce(add, sums()), out = []
  const of = ({ n, x, xx }) => ({ mean: x / n, chance: Math.max(0, xx / n - (x / n) ** 2) / Math.max(1, n - 1) })      // chance: the square of the standard error of the mean
  for (const [part, , values] of PARTS) {
    const by = new Map(values.map(([id]) => [id, sums()])); for (const d of list) if (by.has(d[part])) add(by.get(d[part]), d)
    for (const [id, name] of values) {
      const own = by.get(id), others = { n: all.n - own.n, x: all.x - own.x, xx: all.xx - own.xx }; if (own.n < ENOUGH || others.n < ENOUGH) continue
      const a = of(own), b = of(others), worse = b.mean - a.mean; if (worse > CLEAR * Math.sqrt(a.chance + b.chance) && worse >= 1) out.push({ part, id, name, decisions: own.n, score: cut(a.mean), rest: cut(b.mean) })
    }
  }
  return out.sort((x, y) => (x.score - x.rest) - (y.score - y.rest)).slice(0, WEAKEST)
}

const DEPTH = { '0-10': [3, 10], '10-20': [10, 20], '20-40': [20, 40], '40-80': [40, 80], '80-150': [80, 150], '150+': [150, 250] }
/** A scenario for practising one part, in the kind of game and with the stacks that were most common in it. list: the decisions of this part. */
function proposal({ part, id, name }, list) {
  const most = (key) => [...Map.groupBy(list, (d) => d[key])].sort((a, b) => b[1].length - a[1].length)[0][0], kind = part === 'kind' ? id : most('kind'), depth = DEPTH[part === 'stack' ? id : most('stack')]
  const usual = kind === 'cash' ? 6 : 8, players = part === 'position' && !LABELS[usual].includes(id) ? (id === 'BTN/SB' ? 2 : 8) : usual, game = kind === 'cash' ? { rakePercent: 5, rakeCapBB: 3 } : { ante: 100, anteType: 'big' }
  return S.check({ name: 'To practise: ' + name, text: 'A proposal from your progress, for the part "' + name + '".', kind, situation: { ...game, players, depthBB: depth }, ...(part === 'street' ? { street: id } : {}), ...(part === 'position' ? { position: id } : {}), ...(part === 'pot' ? { filters: { pot: id } } : {}) })
}

function create(ctx, { answers }) {
  const known = new WeakMap()            // what the library has in memory of a hand -> its decisions. It is another object after every change of the hand

  /** Lets the tables have their turn now and then. */
  const breather = () => { let since = performance.now(); return async () => { if (performance.now() - since > REST) { await new Promise(setImmediate); since = performance.now() } } }
  /** All judged decisions from a moment on, the oldest first, how many of them come from trainings, and what is older: so many answers, and so many reviewed hands, which are only counted and not read. */
  async function decisions(from, kind, pause) {
    const every = answers.list().filter((a) => a.word && (!kind || a.kind === kind)), list = every.filter((a) => a.at >= from), training = list.length, older = { training: every.length - training, hands: 0 }, { hands } = ctx.parts; await pause()
    for (const short of hands?.list() ?? []) {
      if (!OWN.includes(short.origin) || !short.hero || short.loss === null || (kind && short.kind !== kind)) continue
      if (short.playedAt < from) { older.hands++; continue }
      if (!known.has(short)) { const hand = hands.get(short.id); known.set(short, hand ? ofHand(hand) : []) }
      list.push(...known.get(short)); await pause()
    }
    return { list: list.sort((a, b) => a.at - b.at), training, older }
  }

  const routes = {
    /**
     * days: only the last so many days, today included; without it everything. A hand counts on the day it was played, not on that of its review. kind: cash or tournament. Returns
     *   { days, kind, total, from { training, hands } (how many decisions come from where), older { training, hands } (answers and reviewed hands before these days), byDay [{ day, … }], parts [{ id, name, values [{ id, name, …, missing (so many decisions are needed before something can be said about it) }] }],
     *     enough (decisions a part needs), weak [{ part, id, name, decisions, score, rest (score of all other decisions), text, scenario (to practise it: for training/start or scenario/save) }], text (one sentence) }.
     * total, days and values have the same numbers: decisions, score, loss, count, share.
     */
    'GET /api/library/progress': async (query) => {
      const days = query.get('days') ? Number(query.get('days')) : null, kind = query.get('kind') || null, today = new Date(); today.setHours(0, 0, 0, 0)
      if ((days !== null && !(Number.isSafeInteger(days) && days >= 1 && days <= 36500)) || (kind && !['cash', 'tournament'].includes(kind))) throw new UserError('bad-request', 'The program did not understand this request. Reload the page and try again.')
      const from = days === null ? 0 : new Date(today.getFullYear(), today.getMonth(), today.getDate() - days + 1).getTime(), pause = breather(), { list, training, older } = await decisions(from, kind, pause); await pause()
      const byDay = [], parts = []; let end = -Infinity
      for (const d of list) { if (d.at >= end) { byDay.push([dayOf(d.at), []]); end = new Date(d.at).setHours(24, 0, 0, 0) } byDay.at(-1)[1].push(d) } await pause()
      for (const [id, name, values] of PARTS) {
        const by = Map.groupBy(list, (d) => d[id]); await pause()
        parts.push({ id, name, values: values.filter(([value]) => by.has(value)).map(([value, title]) => { const own = by.get(value); return { id: value, name: title, ...numbers(own), missing: Math.max(0, ENOUGH - own.length) } }) }); await pause()
      }
      const missing = Math.max(0, 2 * ENOUGH - list.length), weak = missing ? [] : weakest(list)
      return { days, kind, total: numbers(list), from: { training, hands: list.length - training }, older, byDay: byDay.map(([day, own]) => ({ day, ...numbers(own) })), parts, enough: ENOUGH,
        weak: weak.map((x) => ({ ...x, text: x.name + ': your score is ' + x.score.toFixed(0) + ' of 100 here, and ' + x.rest.toFixed(0) + ' in all other decisions.', scenario: proposal(x, list.filter((d) => d[x.part] === x.id)) })),
        text: missing ? (list.length ? 'There ' + (list.length === 1 ? 'is 1 judged decision' : 'are ' + list.length + ' judged decisions') : 'There are no judged decisions') + (days === null ? '' : ' in this time') + '. To see where you are weaker, at least ' + 2 * ENOUGH + ' are needed: ' + missing + (missing === 1 ? ' is' : ' are') + ' missing.'
          : weak.length ? 'What stands under "What to practise next" went worse than your other decisions, by more than chance usually explains.' : 'No part is clearly weaker than the others. More decisions can show smaller differences.' }
    },
  }
  return { routes }
}

module.exports = { create, ofHand, weakest, proposal, numbers, dayOf, PARTS, ENOUGH, CLEAR }
