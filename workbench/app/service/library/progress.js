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
    return { at: hand.playedAt, kind: hand.kind, position: own.position, street, stack: S.depthOf(own.before, hand.bb), pot, word, score, lossBB, source: 'hands' }
  })
}

/** The parts in which the user is clearly weaker than in all others, the weakest first. By the score, because it counts what was lost against the size of the pot: on the river pots are larger, and so is what can be lost. */
function weakest(list) {
  const of = (l) => { const m = l.reduce((a, d) => a + d.score, 0) / l.length; return { n: l.length, mean: m, part: l.reduce((a, d) => a + (d.score - m) ** 2, 0) / Math.max(1, l.length - 1) / l.length } }, out = []
  for (const [part, , values] of PARTS) for (const [id, name] of values) {
    const here = list.filter((d) => d[part] === id), rest = list.filter((d) => d[part] !== id); if (here.length < ENOUGH || rest.length < ENOUGH) continue
    const a = of(here), b = of(rest), worse = b.mean - a.mean, chance = Math.sqrt(a.part + b.part)
    if (worse > CLEAR * chance && worse >= 1) out.push({ part, id, name, decisions: here.length, score: cut(a.mean), rest: cut(b.mean), sure: worse / (chance || 1e-9), here })
  }
  return out.sort((x, y) => (x.score - x.rest) - (y.score - y.rest)).slice(0, WEAKEST)
}

const DEPTH = { '0-10': [3, 10], '10-20': [10, 20], '20-40': [20, 40], '40-80': [40, 80], '80-150': [80, 150], '150+': [150, 250] }
/** A scenario for practising one part, in the kind of game and with the stacks that were most common in it. */
function proposal({ part, id, name, here }) {
  const most = (key) => [...Map.groupBy(here, (d) => d[key])].sort((a, b) => b[1].length - a[1].length)[0][0], kind = part === 'kind' ? id : most('kind'), depth = DEPTH[part === 'stack' ? id : most('stack')]
  const usual = kind === 'cash' ? 6 : 8, players = part === 'position' && !LABELS[usual].includes(id) ? (id === 'BTN/SB' ? 2 : 8) : usual, game = kind === 'cash' ? { rakePercent: 5, rakeCapBB: 3 } : { ante: 100, anteType: 'big' }
  return S.check({ name: 'To practise: ' + name, text: 'A proposal from your progress, for the part "' + name + '".', kind, situation: { ...game, players, depthBB: depth }, ...(part === 'street' ? { street: id } : {}), ...(part === 'position' ? { position: id } : {}), ...(part === 'pot' ? { filters: { pot: id } } : {}) })
}

function create(ctx, { answers }) {
  const known = new WeakMap()            // what the library has in memory of a hand -> its decisions. It is another object after every change of the hand

  /** All judged decisions from a moment on, the oldest first. */
  async function decisions(from, kind) {
    const out = answers.list().filter((a) => a.word && a.at >= from && (!kind || a.kind === kind)).map((a) => ({ ...a, source: 'training' })), { hands } = ctx.parts; let since = performance.now()
    for (const short of hands?.list() ?? []) {
      if (!OWN.includes(short.origin) || !short.hero || short.loss === null || short.playedAt < from || (kind && short.kind !== kind)) continue
      if (!known.has(short)) { const hand = hands.get(short.id); known.set(short, hand ? ofHand(hand) : []) }
      out.push(...known.get(short)); if (performance.now() - since > REST) { await new Promise(setImmediate); since = performance.now() }
    }
    return out.sort((a, b) => a.at - b.at)
  }

  const routes = {
    /**
     * days: only the last so many days, today included; without it everything. kind: cash or tournament. Returns
     *   { days, kind, total, from { training, hands } (how many decisions come from where), byDay [{ day, … }], parts [{ id, name, values [{ id, name, …, missing (so many decisions are needed before something can be said about it) }] }],
     *     enough (decisions a part needs), weak [{ part, id, name, decisions, score, rest (score of all other decisions), text, scenario (to practise it: for training/start or scenario/save) }], text (one sentence) }.
     * total, days and values have the same numbers: decisions, score, loss, count, share.
     */
    'GET /api/library/progress': async (query) => {
      const days = query.get('days') ? Number(query.get('days')) : null, kind = query.get('kind') || null, today = new Date(); today.setHours(0, 0, 0, 0)
      if ((days !== null && !(Number.isSafeInteger(days) && days >= 1 && days <= 36500)) || (kind && !['cash', 'tournament'].includes(kind))) throw new UserError('bad-request', 'The program did not understand this request. Reload the page and try again.')
      const from = days === null ? 0 : new Date(today.getFullYear(), today.getMonth(), today.getDate() - days + 1).getTime(), list = await decisions(from, kind), missing = Math.max(0, 2 * ENOUGH - list.length), weak = missing ? [] : weakest(list)
      return { days, kind, total: numbers(list), from: { training: list.filter((d) => d.source === 'training').length, hands: list.filter((d) => d.source === 'hands').length }, byDay: [...Map.groupBy(list, (d) => dayOf(d.at))].map(([day, l]) => ({ day, ...numbers(l) })),
        parts: PARTS.map(([id, name, values]) => ({ id, name, values: values.map(([value, title]) => [value, title, list.filter((d) => d[id] === value)]).filter(([, , l]) => l.length).map(([value, title, l]) => ({ id: value, name: title, ...numbers(l), missing: Math.max(0, ENOUGH - l.length) })) })),
        enough: ENOUGH, weak: weak.map(({ here, sure, ...x }) => ({ ...x, text: x.name + ': your score is ' + x.score.toFixed(0) + ' of 100 here, and ' + x.rest.toFixed(0) + ' in all other decisions.', scenario: proposal({ ...x, here }) })),
        text: missing ? (list.length ? 'There ' + (list.length === 1 ? 'is 1 judged decision' : 'are ' + list.length + ' judged decisions') : 'There are no judged decisions') + '. To see where you are weaker, at least ' + 2 * ENOUGH + ' are needed: ' + missing + (missing === 1 ? ' is' : ' are') + ' missing.'
          : weak.length ? 'Here you were weaker than elsewhere, by more than chance usually explains.' : 'No part is clearly weaker than the others. More decisions can show smaller differences.' }
    },
  }
  return { routes }
}

module.exports = { create, ofHand, weakest, proposal, numbers, dayOf, PARTS, ENOUGH, CLEAR }
