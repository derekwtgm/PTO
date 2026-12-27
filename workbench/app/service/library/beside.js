'use strict'
// What can stand beside a hand: words of the user, a review, and the decisions that were kept with it. A file (text.js) can come from anybody, so nothing of that is taken over as it is there. A review and
// the kept decisions are built anew from the fields that the app writes itself, each with its kind and its limits; what nobody knows is left behind. When something does not fit, the whole review goes, or
// all of the kept decisions: a judgement with a hole in it would be a wrong one.
const { isCards, SEATS, STREETS } = require('./walk.js'), { WORDS } = require('./judge.js'), { STYLES } = require('../config.js')

const LONG = { label: 64, sentence: 2000, range: 40000 }, MOST = { decisions: 500, judged: 2000, choices: 64, notes: 50 }, SUM = 1e12
const isObject = (x) => x !== null && typeof x === 'object' && !Array.isArray(x)

/**
 * Words without what nobody can see: every kind of line end becomes \n; other control characters, empty signs and marks for the direction of writing go, because something can be hidden behind them. The two signs
 * that join emoji and the letters of some languages stay.
 */
const visible = (x) => x.replace(/\r\n?|[\v\f\x85\u2028\u2029]/g, '\n').replace(/(?![\t\n\u200c\u200d])[\p{Cc}\p{Cf}]/gu, '')

// ---- one value from a file: each of these gives a function that returns it as the app keeps it, or throws

class Unfit extends Error {}
const fits = (fine, x) => { if (!fine) throw new Unfit('This does not fit'); return x }
const number = (least, most) => (x) => fits(typeof x === 'number' && x >= least && x <= most, x), count = (least = 0, most = SUM) => (x) => fits(Number.isSafeInteger(x) && x >= least && x <= most, x)
const one = (...list) => (x) => fits(list.includes(x), x), text = (most) => (x) => visible(fits(typeof x === 'string', x).slice(0, most)), cards = (n) => (x) => fits(isCards(x, n), x).slice()
/** Not known is an answer too. */
const or = (of) => (x) => x === null ? null : of(x)
const list = (most, of, least = 0) => (x) => fits(Array.isArray(x) && x.length >= least && x.length <= most, x).map((y) => of(y))
/** An object with one value of the same kind for each of these names, or for some of them. */
const each = (names, of) => (x) => Object.fromEntries(Object.entries(fits(isObject(x), x)).map(([k, y]) => [fits(names.includes(k), k), of(y)]))
/** An object with these fields. Only those in needed must be there. */
function form(fields, ...needed) { const all = Object.entries(fields); return (x) => { fits(isObject(x) && needed.every((k) => x[k] !== undefined)); return Object.fromEntries(all.filter(([k]) => x[k] !== undefined).map(([k, of]) => [k, of(x[k])])) } }

// ---- the forms

const seat = count(0, SEATS - 1), time = count(0, 1e13), sum = number(-SUM, SUM), error = number(0, SUM), percent = number(0, 100), permille = number(0, 1000), flag = one(true, false), label = text(LONG.label), PLACES = Array.from({ length: SEATS }, (_, i) => String(i))
const ACTION = { type: one('fold', 'check', 'call', 'raise'), amount: count() }, action = form(ACTION, 'type', 'amount'), notes = list(MOST.notes, text(LONG.sentence))
/** Who decided what, and how the solver came to its numbers: the same in both forms. */
const DECISION = { seat, position: or(label), street: or(one(...STREETS)), ...ACTION, pot: count(), bb: count(1), ms: or(sum), mode: or(label), method: one('learned', 'exact', 'played', 'solved', 'style'), samples: or(count()), gap: or(sum), learned: or(flag), risk: or(error), adapted: list(SEATS, seat) }

/** What study.js writes: reviewHand(), and for each decision weigh(). */
const TOTAL = { judged: count(), score: or(percent), loss: error, count: each(WORDS, count()) }, total = form(TOTAL)
const JUDGED = {
  step: count(), ...DECISION, cards: cards(2), toCall: count(), ev: or(sum), word: or(one(...WORDS)), sure: or(one('sure', 'likely')), loss: error, noise: or(error), lossBB: error, capped: flag, lossPot: or(error), score: or(percent), share: or(percent), words: text(LONG.sentence),
  best: form({ ...ACTION, ev: or(sum) }, 'type', 'amount'), main: action, version: label, build: label, evUnit: one('bb', 'prize'), unknown: or(sum), notes,
  assumed: list(SEATS, form({ seat, position: or(label), percent, likely: list(20, label), cells: list(169, percent, 169) }, 'seat', 'percent')),
  choices: list(MOST.choices, form({ ...ACTION, ev: or(sum), se: or(error), noise: or(error), share: or(percent), learned: or(percent), also: flag, rare: flag, best: flag, main: flag, chosen: flag }, 'type', 'amount')),
}
const review = form({ version: label, build: label, at: time, seat: (x) => x === 'all' ? x : seat(x), against: or(each(PLACES, or(text(LONG.range)))), unit: one('bb', 'prize'), ...TOTAL, unclear: count(), worst: or(form({ step: count(), word: one(...WORDS), loss: error }, 'step')),
  streets: each(STREETS, total), seats: each(PLACES, total), notes, decisions: list(MOST.judged, form(JUDGED, 'step', 'seat', 'word')) }, 'decisions')

/** What the history keeps of a decision at the table (SPEC.md 4.4), without the names of the session and the table. */
const decisions = list(MOST.decisions, form({ time, id: count(), by: one('solver', 'you'), ...DECISION, cards: cards(2), board: cards(), paid: count(), allIn: flag, exact: flag, close: flag, utility: one('chips', 'ICM'), value: or(sum), solverMs: or(sum), waitMs: or(sum), tries: or(count()), lastMs: or(sum), less: count(), style: one(...Object.keys(STYLES)),
  choices: list(MOST.choices, form({ ...ACTION, value: or(sum), se: or(error), noise: or(error), share: or(permille), learned: or(permille), also: flag, rare: flag }, 'type', 'amount')), assumed: list(SEATS, form({ seat, permille }, 'seat', 'permille')),
  best: or(form({ ...ACTION, allIn: flag }, 'type', 'amount')), loss: or(error), noise: or(error), counts: or(error), dear: flag, canCheck: flag }, 'seat', 'cards', 'board', 'choices'))

// ---- what text.js asks for

const kept = (work, none) => { try { return work() } catch (e) { if (e instanceof Unfit) return none; throw e } }
/** The review of a hand with these actions, or null when there is none, or when something in it cannot be. Every decision is one of this player, and it is judged once. */
const reviewOf = (x, actions) => kept(() => { const r = review(x), steps = new Set(r.decisions.map((d) => d.step)); return fits(steps.size === r.decisions.length && r.decisions.every((d) => actions[d.step]?.seat === d.seat) && (!r.worst || steps.has(r.worst.step)), r) }, null)
/** The decisions that were kept with a hand, or none. */
const decisionsOf = (x) => kept(() => decisions(x), [])

/** Two builds of the solver can have the same version, so what an earlier one has calculated has to say so. The first argument: a review or a calculation as it was stored; ours: the build of the solver in this program, when it is known. */
const former = ({ version, versions = [version], build }, ours) => !!build && !!ours && build !== ours && versions.includes('5.41')

module.exports = { visible, reviewOf, decisionsOf, former }
