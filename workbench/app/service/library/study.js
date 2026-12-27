'use strict'
// The calculations of the study library (docs/design-6.14.md 3.4, 3.5): one decision, the strategy for all hands, the versions of the solver side by side, the
// review of whole hands, and what the user keeps of all that. Every number says which version gave it, and how sure it is.
// All questions go into the lane "study" of the solver, so tables that play never wait for them. What is finished is stored; what is cancelled leaves nothing half done.
const { randomBytes } = require('node:crypto'), { former } = require('./beside.js')
const { UserError, Refusal } = require('../errors.js'), { ADAPT } = require('../config.js'), { PRIZE_POOL, inBlinds, illegal, noiseOf, nearly, asMade } = require('../decision.js')
const spot = require('./spot.js'), questions = require('./questions.js'), judging = require('./judge.js'), charts = require('./charts.js')

const SEED = 20250601                    // the same question gets the same answer, today and in a year
const LIMITS = Object.freeze({ answer: 5000, node: 10000, job: 60000 })      // ms for one question, the wait in the lane included
const AGAIN = 4                          // so often 5.40 is asked for a judgement: it does not tell how far a difference can be wrong, the spread of its answers does
const RECENT = 40                        // so many results can still be kept after they were shown
const MOST = 2000                        // saved calculations
const TITLE = Object.freeze({ answer: 'One decision', node: 'Strategy for all hands', compare: 'Solver versions side by side', chart: 'Chart before the flop' })
const STOPS = ['missing', 'blocked', 'not-ready']      // without the solver there is no use in going on
const UNUSUAL = 'Here a raise that the solver never makes itself looks better than its own choices. Be careful with that: it only estimates how the others would answer such a raise.'

/** The name of the setting how soon the solver adjusts to the others, as the page calls it. */
const setting = ({ z, least }) => ({ careful: 'Careful', normal: 'Normal', quick: 'Quick' })[Object.keys(ADAPT).find((k) => ADAPT[k].z === z && ADAPT[k].least === least)] || 'Own numbers'

const isInt = Number.isSafeInteger, whole = (x, least, most) => isInt(x) && x >= least && x <= most, plain = (x) => x !== null && typeof x === 'object' && !Array.isArray(x)
const sum = (list) => list.reduce((a, b) => a + b, 0), avg = (list) => sum(list) / list.length
const no = (code, message) => { throw new UserError(code, message) }
const cut = (x, digits = 4) => x === null || x === undefined ? null : Math.round(x * 10 ** digits) / 10 ** digits
const chunks = (list, size) => list.length ? Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size)) : [[]]
const rank = (x) => x.type === 'fold' ? -2 : x.type === 'raise' ? x.amount : -1
const sameAs = (a) => (b) => a.type === b.type && a.amount === b.amount

/** A saved calculation as it stands in the list. The rest of it, some hundred kilobytes, stays on the disk until somebody opens it. */
const lineOf = ({ id, what, title, note, words, at, versions, build, hand, step, bb }) => ({ id, what, title, note, words, at, versions, build, hand, step, bb })

/** Runs fn for every entry, some at a time. When one fails, the others are withdrawn, and only then the first error is thrown. */
async function each(list, many, signal, fn) {
  const stop = new AbortController(), end = () => stop.abort(), out = [], next = list.entries(); let first = null
  if (signal?.aborted) end(); else signal?.addEventListener('abort', end, { once: true })
  await Promise.all(Array.from({ length: Math.max(1, Math.min(many, list.length)) }, async () => {
    for (const [i, x] of next) { if (first) return; try { out[i] = await fn(x, stop.signal, i) } catch (e) { first ??= e; end() } }
  }))
  signal?.removeEventListener('abort', end)
  if (first) throw first
  return out
}

/** The same question, asked several times with other random cards: the mean, and from the spread how far each choice can be wrong against the best one. */
function mean(list) {
  if (list.length === 1) return list[0]
  const value = (a, c) => a.choices.find(sameAs(c))?.value, all = list[0].choices.filter((c) => list.every((a) => value(a, c) !== undefined)).map((c) => ({ ...c, value: avg(list.map((a) => value(a, c))), share: c.share === null ? null : avg(list.map((a) => a.choices.find(sameAs(c)).share)) }))
  const best = judging.bestOf(all), se = Math.max(...list.map((a) => Math.max(...a.choices.map((c) => c.se || 0))))
  for (const c of all) {
    const gaps = list.map((a) => value(a, best) - value(a, c)), m = avg(gaps), spread = Math.sqrt(sum(gaps.map((x) => (x - m) ** 2)) / (gaps.length - 1))
    c.noise = c === best ? 0 : Math.max(1.3 * spread, 0.5 * se) / Math.sqrt(list.length)      // four numbers often lie closer together than they should; measured, see the record of this part
  }
  return { ...list[0], samples: sum(list.map((a) => a.samples)), ms: sum(list.map((a) => a.ms)), choices: all }
}
/**
 * Answers to the same question in which other sizes were valued too: one answer with all of them. The answers can have played out different numbers of hands, so the value of a size is taken
 * over as its distance to the nearest choice that both know: choices of one answer are played with the same cards, and that distance is much surer than the value itself.
 */
function joined([first, ...more]) {
  const out = { ...first, choices: first.choices.slice() }, far = (x) => (y) => y.type === 'raise' ? Math.abs(y.amount - x.amount) : x.amount
  for (const a of more) {
    const both = a.choices.map((x) => [x, first.choices.find(sameAs(x))]).filter(([, y]) => y && y.type !== 'fold')
    for (const x of a.choices) if (x.also && !out.choices.some(sameAs(x))) { const [near, same] = both.reduce((c, y) => !c || far(x)(y[0]) < far(x)(c[0]) ? y : c, null) || [x, x]; out.choices.push({ ...x, value: x.value + same.value - near.value }) }
    out.ms += a.ms
  }
  return out
}

/** What decision() gives, with the raise that was made or asked about only once in it, see asMade() of decision.js. */
const made = (x, taken) => taken?.type === 'raise' ? { ...x, answer: asMade(x.answer, taken.amount, x.at.view) } : x
/** Does a raise that the solver never makes itself look better than all its own choices? */
const unusual = (answer) => { const own = Math.max(...answer.choices.filter((c) => !c.also).map((c) => c.value)); return answer.choices.some((c) => c.rare && c.value > own) }

function create(ctx) {
  const { solver, jobs, log = () => {} } = ctx, kept = ctx.store('calculations', { most: MOST, what: 'calculations', short: lineOf }), recent = new Map(), running = new Set(), models = new Map()
  let count = 0
  spot.useRanges((text) => ctx.parts.ranges.readRange(text))

  // ------------------------------------------------------------------ asking

  /** What went wrong, as a sentence for the user. What was withdrawn stays as it is. */
  function told(e, q) {
    if (e?.name === 'UserError' || e?.code === 'aborted') return e
    const say = (code, text) => Object.assign(new UserError(code, text), { cause: e })
    if (STOPS.includes(e?.code)) return say(e.code, e.message)
    if (e?.code === 'late') return say('late', 'The calculation took too long and was stopped. Try it again when fewer tables are playing, or choose a simpler calculation.')
    if (e?.code === 'crash') return say('crash', 'The solver stopped unexpectedly. Please try it again.')
    if (e?.code === 'refused-input') return say('no-result', Object.keys(q.at.styles).length ? 'The solver found no result: a player with the way of playing you chose would hardly have acted like this. Choose another one, or none.' : 'The solver found no result for this situation.')
    log('The study library could not use an answer of the solver: ' + (e?.stack || e))
    return say(e instanceof Refusal ? e.code : 'internal', 'The solver gave an answer that could not be used. Please try it again.')
  }
  /** One question to the solver program. Returns its checked answer in the common form of questions.js. */
  async function put(q, { signal, ms = LIMITS.job } = {}) {
    try { return q.read(await solver.ask({ args: q.args, wire: q.wire, signal, deadline: performance.now() + ms, lane: 'study', most: questions.MOST }), solver.status().build) } catch (e) { throw told(e, q) }
  }
  const slots = () => Math.max(1, Math.floor((solver.status().slots || 2) / 2)), number = () => count = count % 1e9 + 1

  /**
   * One decision, asked with one version. also: any number of other bets that are valued too (1: to call), in as many questions as the version needs for that.
   * judge: the answer is needed for a judgement, so its chance error must be known. Returns { answer (common form), at (what spot.play gives), notes (what this version does not know) }.
   */
  async function decision(situation, { version = '5.41', also = [], judge = false, seed = SEED, signal, ms, ...o } = {}) {
    const want = (list, i = 0) => spot.question(situation, { ...o, version, also: list, id: number(), seed: seed + i * 7919, roll: i ? (i * 250 + 125) % 1000 : 500 })
    const { at, missing } = want([]), l = at.legal, sizes = [...new Set([].concat(also))].filter((x) => x > 1 || !l.canCheck)
    for (const x of sizes) if (x !== 1 && (!isInt(x) || illegal('raise', x, at.view))) no('bad-size', at.position + ' cannot ' + (l.canRaise ? (at.view.currentBet ? 'raise to ' : 'bet ') + inBlinds(x, at.bb) + ' here. Possible is ' + inBlinds(l.minRaiseTo, at.bb) + ' to ' + inBlinds(l.maxRaiseTo, at.bb) + '.' : 'raise here.'))
    // 5.39 leaves out smaller bets when it is asked for a size of ours, so it is asked without one first
    const parts = [...(version === '5.39' && sizes.some((x) => x > 1) ? [[]] : []), ...chunks(version === '5.39' ? sizes.filter((x) => x > 1) : sizes, version === '5.41' ? 6 : 1)], times = judge && version === '5.40' ? AGAIN : 1
    const answers = await each(parts.flatMap((list) => Array.from({ length: times }, (_, i) => want(list, i))), slots(), signal, (q, stop) => put(q, { signal: stop, ms }))
    const answer = joined(parts.map((_, k) => mean(answers.slice(k * times, (k + 1) * times)))); return { answer, at, notes: unusual(answer) ? [...missing, UNUSUAL] : missing }
  }

  /** The strategy for all hands at a decision. runs: values are the mean of so many questions with other random cards. */
  async function node(situation, { version = '5.41', want = [], runs = 1, signal, ms = LIMITS.node, progress = () => {}, ...o } = {}) {
    const list = Array.from({ length: runs }, (_, i) => spot.question(situation, { ...o, version, want: ['node', ...want], id: number(), seed: SEED + i * 7919 })); let done = 0
    const answers = await each(list, slots(), signal, async (q, stop) => { const x = await put(q, { signal: stop, ms: ms * runs }); progress(++done / runs); return x })
    return { answer: charts.mean(answers), at: list[0].at, notes: list[0].missing }
  }

  // ------------------------------------------------------------------ forms for the page

  /** Where the hand is: who has to act, what is possible, what has happened. All amounts in chips, as in the views of the tables. */
  const here = (p) => ({ words: p.words, status: p.status, missing: p.missing, street: p.street, actor: p.actor, position: p.position, bb: p.bb, pot: p.pot, toCall: p.toCall, legal: p.legal, board: p.board, cards: p.cards,
    players: p.ledger.p.map((x, seat) => ({ seat, position: p.positions[seat] ?? null, stack: x.stack, bet: x.bet, total: x.total, folded: p.ledger.displayFolded(seat) })).filter((x) => x.position), history: p.history })

  const unitOf = (answer, bb) => answer.unit === 'prize' ? PRIZE_POOL / 100 : bb
  /** What chips are worth in prize money. With many players at other tables it takes some tenths of a second to get ready, and the same tournament is asked about again and again, so it is remembered. */
  const modelOf = (p) => {
    const key = JSON.stringify([p.prizes, p.others, p.others ? 0 : sum(p.hand.chips)]); let x = models.get(key)
    if (!x) { if (models.size >= RECENT) models.clear(); models.set(key, x = { worth: judging.prizeModel(p.prizes.map((y) => y * PRIZE_POOL / 100), p.others), chip: new Map() }) }
    return x
  }
  /** What one chip is worth to the player to act, in the unit of the answer. */
  const price = (answer, p) => {
    if (answer.unit !== 'prize') return 1
    const { worth, chip } = modelOf(p), key = p.actor + ' ' + p.hand.chips
    if (!chip.has(key)) { if (chip.size >= RECENT) chip.clear(); chip.set(key, judging.chipValue({ model: worth, chips: p.hand.chips, seat: p.actor }).value) }
    return chip.get(key)
  }
  /** The prizes that a player can expect when they give up a hand in which they could check: no version is asked for that. The pot goes to one of the others, to each of them equally often. */
  const givenUp = (p) => { const { worth } = modelOf(p), left = p.ledger.p.map((x) => x.stack); return avg(p.live.filter((i) => i !== p.actor).map((i) => worth(left.map((x, k) => k === i ? x + p.pot : x), p.actor, p.hand.chips))) }
  const judged = (answer, p, taken, rate = price(answer, p)) => judging.judge({ answer, taken, bb: p.bb, pot: p.pot, rate, most: p.cap || Infinity, allIn: p.legal.maxRaiseTo, open: !p.view.currentBet, given: [p.ranges, p.styles].some((x) => Object.keys(x || {}).length) })
  /** A value or an error in the unit of an answer, in big blinds. */
  const inBB = (x, { answer, at }) => x * unitOf(answer, at.bb) / price(answer, at) / at.bb

  /**
   * An answer for the page, like shown() in decision.js: values as "ev" in big blinds or percent of the prizes (evUnit), shares in percent, choices from fold to all-in. type, amount, ev: what the solver does
   * most often. se: standard error of a value; noise: of the difference to the best choice. best: worth most; main: what the solver does most often; chosen: what was done in the hand (else the same as main).
   */
  function shown(answer, p, taken = null) {
    const unit = unitOf(answer, p.bb), best = judging.bestOf(answer.choices), main = judging.mainOf(answer)
    return { version: answer.version, build: answer.build, mode: answer.version, method: answer.method, samples: answer.samples, gap: cut(answer.gap, 5), learned: answer.learned, unknown: cut(answer.unknown), ms: cut(answer.ms, 1), bb: p.bb, evUnit: answer.unit, ...(answer.risk ? { risk: cut(answer.risk, 3) } : {}),
      type: main.type, amount: main.amount, ev: cut(main.value / unit), adapted: answer.adapted, assumed: answer.assumed.map((x) => ({ seat: x.seat, position: p.positions[x.seat], percent: x.permille / 10 })),
      choices: answer.choices.slice().sort((a, b) => rank(a) - rank(b)).map((x) => ({ type: x.type, amount: x.amount, ev: cut(x.value / unit), se: cut(x.se / unit), noise: cut(noiseOf(answer, best, x) / unit), share: x.share === null ? null : cut(x.share / 10, 1), learned: x.learned === null ? null : cut(x.learned / 10, 1),
        ...(x.also ? { also: true } : {}), ...(x.rare ? { rare: true } : {}), ...(x === best ? { best: true } : {}), ...(x === main ? { main: true } : {}), chosen: x === (taken || main) })) }
  }

  /**
   * Judges an action in a situation: the heart of a review and of the training. o: { version, against ({ seat: way of playing or range }), adapt, seen, effort, signal, hands (false: without what the others can hold), also (bets that are valued too) }.
   * Returns { seat, position, street, cards, pot, toCall, type, amount (what was done), ev, word, sure, loss, noise, lossBB, lossPot, score, share, words, best { type, amount, ev }, main { type, amount }, notes,
   * assumed: [{ seat, position, percent, likely (names of starting hands), cells (169 numbers 0 to 100) }], and everything else that shown() gives }.
   * known: what decision() has given for this situation before, with the same o. It is enough when the action is among its choices, because then the solver would calculate the same again.
   */
  async function weigh(situation, taken, { version = '5.41', effort = 3, signal, hands = true, known = null, also: more = [], ...o } = {}) {
    if (version === '5.39') no('bad-version', '5.39 does not know what has happened in the hand, so it cannot judge a decision. Choose 5.41 or 5.40.')
    const also = [...more, ...(taken.type === 'raise' ? [taken.amount] : taken.type === 'call' ? [1] : [])], old = known && made(known, taken), had = old?.answer.choices.some(same(taken.type === 'raise' ? { ...taken, amount: Math.min(taken.amount, old.at.cap) } : taken, old.at))
    const { answer, at: p, notes } = had ? { ...old, notes: old.notes.slice() } : made(await decision(situation, { ...o, version, effort, also, judge: true, signal }), taken)
    const rate = price(answer, p), j = judged(answer, p, taken, rate), unit = unitOf(answer, p.bb), { type, amount, ev, assumed, ...rest } = shown(answer, p, j.taken)
    if (hands && assumed.length && !Object.keys(p.styles).length) {      // for a known way of playing the solver tells only how many hands are left
      const { answer: all } = await node(o.against ? spot.question(situation, { ...o, version, id: 1 }).at.situation : situation, { adapt: o.adapt, seen: o.seen, signal, ms: LIMITS.job })
      for (const x of assumed) { const range = all.ranges[x.seat]; Object.assign(x, { likely: charts.likely(range, p.board), cells: charts.cells(range, p.board) }, version !== '5.41' && { percent: charts.percent(range, p.board) }) }
      if (version !== '5.41') notes.push('What the others can hold here comes from solver 5.41.')
    }
    return { seat: p.actor, position: p.position, street: p.street, cards: p.cards, pot: p.pot, toCall: p.toCall, type: taken.type, amount: taken.type === 'raise' ? taken.amount : 0, ev: cut(j.taken.value / unit), word: j.word, sure: j.sure, loss: cut(j.loss), noise: cut(j.noise), lossBB: cut(j.lossBB), ...(j.capped ? { capped: true } : {}), lossPot: cut(j.lossPot), score: cut(j.score, 1),
      share: j.share === null ? null : cut(j.share / 10, 1), words: j.words, best: { type: j.best.type, amount: j.best.amount, ev: cut(j.best.value / unit) }, main: { type, amount }, assumed, ...rest, ...(notes.length ? { notes } : {}) }
  }

  // ------------------------------------------------------------------ results that can be kept

  /** Remembers a result for a while, so that the user can keep it, and gives it a number. ask: what was asked for; more: the answer. */
  function result(what, words, ask, { versions, ...more }) {
    let id; do id = randomBytes(4).toString('hex'); while (recent.has(id) || kept.list().some((x) => x.id === id))
    const record = { id, what, title: TITLE[what], words, at: Date.now(), versions, build: solver.status().build ?? null, ask, ...more }
    recent.set(id, record); while (recent.size > RECENT) recent.delete(recent.keys().next().value)
    return record
  }
  const reply = (record) => ({ calculation: record.id, ...record, kept: false })
  /** Something the page waits for. It ends when everything is stopped, and when the page does not wait any more (left: it has closed the connection). */
  async function now(work, left) {
    const stop = new AbortController(), end = () => stop.abort(); running.add(stop); if (left?.aborted) end(); left?.addEventListener('abort', end)
    try { return await work(stop.signal) } catch (e) { throw stopped(e) } finally { running.delete(stop) }
  }
  /** The emergency stop withdraws the questions; that is no fault, and the user has to know why there is no answer. */
  const stopped = (e, more = '') => e?.code === 'aborted' && !(e instanceof UserError) ? new UserError('aborted', 'The calculation was stopped.' + more) : e
  const job = (what, text, work) => ({ job: jobs.add({ what, text, work: async (o) => { try { return await work(o) } catch (e) { throw o.signal.aborted ? e : stopped(e) } } }) })

  // ------------------------------------------------------------------ the versions side by side

  /** The bets that are looked at: what was done in the hand, everything a version takes or likes, and all sizes of the older versions. Two sizes that the versions only round in another way count as one. */
  function rowsOf(columns, taken, p) {
    const sizes = [], add = (x) => { if (x?.type === 'raise') { const to = Math.min(x.amount, p.cap); if (!sizes.some((y) => nearly(y, to, p.view))) sizes.push(to) } }
    add(taken)
    for (const { answer, version } of columns) for (const x of answer.choices) if (version !== '5.41' || x.share > 0 || x.learned > 0 || x === judging.bestOf(answer.choices)) add(x)
    return [...(p.legal.canCheck ? ['check'] : ['fold', 'call']).map((type) => ({ type, amount: 0 })), ...sizes.sort((a, b) => a - b).map((amount) => ({ type: 'raise', amount }))]
  }

  /** All versions on the same decision. taken: what was done in the hand, or null. Returns { here, taken, answers (the oldest version first), rows, views, judged, says, failed }. */
  async function compare(situation, { taken = null, signal, progress = () => {} } = {}) {
    const p = spot.ready(spot.play(situation), true), columns = [], failed = [], also = taken?.type === 'raise' ? [taken.amount] : taken?.type === 'call' ? [1] : []; let done = 0
    const ask = async (version, sizes) => made(await decision(situation, { version, also: sizes, effort: 3, judge: true, signal }), taken), open = (c, rows) => rows.filter((x) => ['call', 'raise'].includes(x.type) && !c.answer.choices.some(same(x, p))).map((x) => x.type === 'call' ? 1 : x.amount)
    for (const version of questions.VERSIONS) {
      progress(done++ / 6, 'Asking solver ' + version)
      try { columns.push({ version, ...await ask(version, also) }) } catch (e) { if (e.code === 'aborted' || STOPS.includes(e.code)) throw e; failed.push({ version, text: e.message }) }
    }
    if (!columns.length) no('no-result', failed[0].text)
    const rows = rowsOf(columns, taken, p)
    for (const c of columns) {           // what a version did not look at by itself is asked for
      progress(done++ / 6, 'Asking solver ' + c.version + ' about the other sizes')
      const sizes = open(c, rows); if (sizes.length) try { c.answer = joined([c.answer, (await ask(c.version, sizes)).answer]) } catch (e) { if (e.code === 'aborted' || STOPS.includes(e.code)) throw e; failed.push({ version: c.version, text: 'Not every size could be calculated: ' + e.message }) }
    }
    return { here: here(p), taken, ...table(columns, rows, taken, p), failed }
  }
  /** Is this choice the bet of that row? A raise that nobody can pay in full is the same as the largest one that can be paid. */
  const same = (row, p) => (x) => x.type === row.type && (x.type !== 'raise' || Math.min(x.amount, p.cap) === row.amount)

  /**
   * rows: [{ type, amount, cells: { '5.41': { ev (unit of this version), evBB, noise, share (percent), size (when it uses a slightly other one), also, best, main } or null }, difference: { '5.40': big blinds more than by 5.41 }, chosen }].
   * evBB: big blinds more than giving up the hand here, so the numbers of all versions can be compared: prizes are turned into them with the value of a chip. views: what one version says about the favourite of another one.
   */
  function table(columns, rows, taken, p) {
    let none; const base = columns[0], nothing = (answer) => answer.unit !== 'prize' ? 0 : answer.choices.find((x) => x.type === 'fold')?.value ?? (none ??= givenUp(p))
    for (const c of columns) Object.assign(c, { rate: price(c.answer, p), zero: nothing(c.answer), best: judging.bestOf(c.answer.choices), main: judging.mainOf(c.answer), unit: unitOf(c.answer, p.bb) })
    // a choice belongs to the row with the nearest size
    const rowOf = (x) => x.type !== 'raise' ? rows.find((r) => r.type === x.type) : rows.filter((r) => r.type === 'raise').reduce((a, r) => !a || Math.abs(r.amount - Math.min(x.amount, p.cap)) < Math.abs(a.amount - Math.min(x.amount, p.cap)) ? r : a, null)
    const cell = (c, row) => {
      const x = c.answer.choices.find(same(row, p)), own = c.answer.choices.filter((y) => !y.also && rowOf(y) === row), told = c.answer.choices.some((y) => y.share !== null); if (!x && !own.length) return null
      return { ev: x ? cut(x.value / c.unit) : null, evBB: x ? cut((x.value - c.zero) / c.rate / p.bb) : null, noise: x ? cut(noiseOf(c.answer, c.best, x) / c.unit) : null, share: told ? cut(sum(own.map((y) => y.share)) / 10, 1) : null,
        ...(own.length && !own.some(same(row, p)) ? { size: own[0].amount } : {}), ...(x?.also ? { also: true } : {}), ...(rowOf(c.best) === row ? { best: true } : {}), ...(rowOf(c.main) === row ? { main: true } : {}) }
    }
    const lines = rows.map((row) => {
      const cells = Object.fromEntries(columns.map((c) => [c.version, cell(c, row)])), value = (c) => cells[c.version]?.evBB ?? null
      return { ...row, cells, difference: Object.fromEntries(columns.slice(1).filter((c) => value(c) !== null && value(base) !== null).map((c) => [c.version, cut(value(c) - value(base))])), ...(taken && rowOf(taken) === row ? { chosen: true, amount: taken.type === 'raise' ? taken.amount : 0 } : {}) }
    })
    const short = (c, x) => { const { word, sure, loss, noise, lossBB, capped, score, words } = judged(c.answer, p, x, c.rate); return { word, sure, loss: cut(loss), noise: cut(noise), lossBB: cut(lossBB), ...(capped ? { capped } : {}), score: cut(score, 1), evUnit: c.answer.unit, words } }
    const views = columns.flatMap((c) => columns.filter((o) => o !== c).flatMap((o) => { const row = rowOf(o.main), x = c.answer.choices.find(same(row, p)); return x ? [{ by: c.version, about: o.version, type: row.type, amount: row.amount, ...short(c, x) }] : [] }))
    return { versions: columns.map((c) => c.version).reverse(), answers: columns.map((c) => ({ ...shown(c.answer, p, taken && c.answer.choices.find(same(taken.type === 'raise' ? { ...taken, amount: Math.min(taken.amount, p.cap) } : taken, p))), notes: c.notes })).reverse(), rows: lines, views,
      judged: taken ? columns.filter((c) => c.version !== '5.39').map((c) => ({ by: c.version, ...short(c, taken) })) : [], says: sentences(columns, views, rowOf, p) }
  }

  /** Where the versions agree and where not, in sentences. Each number names the version it comes from. */
  function sentences(columns, views, rowOf, p) {
    const doing = (x) => x.type !== 'raise' ? x.type + 's' : x.amount >= p.legal.maxRaiseTo ? 'goes all-in' : (p.view.currentBet ? 'raises to ' : 'bets ') + inBlinds(x.amount, p.bb), groups = Map.groupBy(columns, (c) => rowOf(c.main)), out = []
    for (const list of groups.values()) {
      const [c] = list, { share } = c.main, names = list.map((x) => x.version)
      out.push((list.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names.at(-1) + ' do the same: the solver ' : names[0] + ' ') + doing(c.main) + (share === null || share >= 995 ? '.' : ' most often (' + c.version + ': ' + Math.round(share / 10) + ' of 100 times).'))
    }
    if (groups.size > 1) for (const v of views) if (v.by === columns[0].version && rowOf(columns.find((c) => c.version === v.about).main) !== rowOf(columns[0].main)) {
      const amount = v.evUnit === 'prize' ? v.loss.toFixed(2) + ' % of the prizes' : inBlinds(Math.round(v.loss * p.bb), p.bb)
      out.push('By the numbers of ' + v.by + ', ' + (v.loss > 2 * v.noise ? 'what ' + v.about + ' does is worth about ' + amount + ' less than its best choice.' : 'there is no clear difference to what ' + v.about + ' does.'))
    }
    return out
  }

  // ------------------------------------------------------------------ the review of hands

  const PARTS = ['preflop', 'flop', 'turn', 'river']
  /**
   * Reviews one hand: every decision of a seat, or of everybody whose cards are known. Returns what is stored in the hand as "review":
   *   { version, build, at, seat (number or 'all'), against, unit ('bb' or 'prize'), decisions: [{ step, … what weigh() gives, or word null and in words why there is no result }], judged (how many have a word), unclear (how many have none),
   *     score, loss (big blinds, all of them together), count { best, fine, small, mistake, big }, worst { step, word, loss (big blinds) } or null when no mistake was found,
   *     streets { flop: { judged, score, loss, count }, … } and, for all players, seats { 1: the same, … }, notes (sentences about the whole review, when there are any) }.
   */
  async function reviewHand(hand, { seat = 'hero', version = '5.41', against = null, signal, progress = () => {} } = {}) {
    const known = new Map(hand.players.map((x) => [x.seat, x])), all = seat === 'all', who = seat === 'hero' ? hand.hero ?? null : seat
    if (!all && (who === null || !known.has(who))) no('no-hero', seat === 'hero' ? 'This hand does not say which player you were. Choose a player first.' : 'There is no such player in this hand.')
    if (!all && !known.get(who).cards) no('no-cards', 'The cards of this player are not known, so the decisions cannot be judged.')
    const steps = hand.actions.map((a, step) => ({ ...a, step })).filter((a) => (all || a.seat === who) && known.get(a.seat)?.cards)
    if (!steps.length) no('no-decision', all ? 'No cards are known in this hand, so nothing can be judged.' : 'This player had nothing to decide in this hand.')
    const folded = (step, s) => hand.actions.slice(0, step).some((a) => a.seat === s && a.type === 'fold'), rivals = (a) => Object.fromEntries(Object.entries(against || {}).filter(([s]) => Number(s) !== a.seat && known.has(Number(s)) && !folded(a.step, Number(s))))
    const trust = hand.trust ?? ADAPT.normal, adapt = version === '5.41' && hand.seen ? { adapt: { ...trust }, seen: hand.seen } : {}; let done = 0, trouble = 0, met = false
    const decisions = await each(steps, slots(), signal, async (a, stop) => {
      const taken = { type: a.type, amount: a.type === 'raise' ? a.amount : 0 }, list = rivals(a), ask = (more) => weigh(spot.fromHand(hand, a.step, a.seat), taken, { version, signal: stop, ...adapt, ...more }), styled = Object.values(list).some((x) => Object.hasOwn(spot.STYLES, x)); let out; if (!styled && adapt.seen && Object.keys(hand.seen).some((s) => Number(s) !== a.seat)) met = true
      try {
        // how somebody is known to play counts more than what was seen of them in this game
        try { out = await ask(Object.keys(list).length ? { against: list, ...(styled ? { adapt: null, seen: null } : {}) } : {}) } catch (e) {
          if (e.code !== 'no-result' || !styled) throw e
          out = await ask({}); out.notes = [...(out.notes || []), 'A player with the way of playing you chose would hardly have acted like this. So here the others play as the solver usually expects it.']
        }
        trouble = 0
      } catch (e) {
        // One decision without a result does not spoil the rest. A solver that is missing, or fails again and again, does.
        if (!(e instanceof UserError) || STOPS.includes(e.code) || (['crash', 'late'].includes(e.code) && ++trouble > 1)) throw e
        out = { seat: a.seat, position: a.position ?? null, street: a.street ?? null, ...taken, word: null, words: e.message }
      }
      progress(++done / steps.length, done, steps.length); return { step: a.step, ...out }
    })
    const good = decisions.filter((d) => d.word); if (!good.length) no('no-result', decisions[0].words)
    const totals = (list) => { const t = judging.total(list); return { judged: t.decisions, score: cut(t.score, 1), loss: cut(t.loss), count: t.count } }
    const notes = [...spot.untold(spot.fromHand(hand, steps[0].step)), ...(hand.styled && !Object.keys(against || {}).length ? ['In the training you knew how some of the others play, and it counted there. It counts here only when you give them that way of playing below. Without it the judgement can be another one.'] : []),
      ...(Object.values(against || {}).some((x) => !Object.hasOwn(spot.STYLES, x)) ? ['The hands you gave were counted at every decision, whatever the player did before.'] : []),
      ...(met ? [`What the solver knew about the others in this game counts here too, with the setting "${setting(trust)}".`] : [])]
    const group = (key, list) => Object.fromEntries(list.map((k) => [k, good.filter((d) => d[key] === k)]).filter(([, l]) => l.length).map(([k, l]) => [k, totals(l)])), { worst } = judging.total(good)
    return { version, build: good[0].build, at: Date.now(), seat: all ? 'all' : who, against: against && Object.keys(against).length ? against : null, unit: good[0].evUnit, ...totals(good), unclear: decisions.length - good.length, worst: worst && { step: worst.step, word: worst.word, loss: worst.lossBB },
      streets: group('street', PARTS), ...(all ? { seats: group('seat', hand.players.map((x) => x.seat)) } : {}), ...(notes.length ? { notes } : {}), decisions }
  }

  /** The job behind "review": hand after hand. Every finished hand is stored at once, a hand that was not finished keeps what it had. */
  async function review(ids, o, { signal, progress }) {
    const { hands } = ctx.parts, done = [], skipped = [], finished = () => done.length ? ' ' + done.length + ' of ' + ids.length + ' hands were finished, and their reviews are saved.' : ''
    for (const [i, id] of ids.entries()) {
      const hand = hands.get(id), name = ids.length > 1 ? 'hand ' + (i + 1) + ' of ' + ids.length : 'the hand'
      if (!hand) { skipped.push({ id, reason: 'This hand is not in the library any more.' }); continue }
      progress(i / ids.length, 'Reviewing ' + name)
      try {
        const r = await reviewHand(hand, { ...o, signal, progress: (part, k, n) => progress((i + part) / ids.length, 'Reviewing ' + name + ': decision ' + k + ' of ' + n) })
        signal.throwIfAborted(); const now = hands.get(id); if (now && JSON.stringify(now.rules) !== JSON.stringify(hand.rules)) no('changed', 'The prizes or the rake of this hand were changed while it was reviewed. Review it again.')
        hands.change(id, { review: r }); done.push({ id, score: r.score, loss: r.loss, worst: r.worst })
      } catch (e) {
        if (e?.code === 'aborted') throw stopped(e, finished())
        if (!(e instanceof UserError)) throw e
        if ([...STOPS, 'crash', 'late'].includes(e.code)) throw new UserError(e.code, e.message + finished())
        skipped.push({ id, reason: e.message })
      }
    }
    if (!done.length) no('no-review', ids.length === 1 ? skipped[0].reason : 'None of these hands could be reviewed. The first reason: ' + skipped[0].reason)
    return { what: 'review', words: done.length + (done.length === 1 ? ' hand' : ' hands') + ' reviewed' + (skipped.length ? ', ' + skipped.length + ' left out' : '') + '.', at: Date.now(), versions: [o.version], build: solver.status().build ?? null, ask: { ids, ...o }, hands: done, skipped }
  }

  // ------------------------------------------------------------------ what the page asks for

  const wrong = () => no('bad-request', 'The program did not understand this request. Reload the page and try again.')
  const text = (x, most) => typeof x === 'string' && x.trim() ? x.trim().slice(0, most) : null
  /** What was calculated before is kept, but it says when it would come out differently now: { changed: sentences }, or nothing. Another build of 5.41 has calculated it, or its hand, one from a text, got prizes or a rake later. */
  const dated = (x) => { const words = [former(x, solver.status().build) && 'An earlier build of solver 5.41 has calculated this. The one in this program can come to other numbers.', otherRules(x)].filter(Boolean); return words.length ? { changed: words.join(' ') } : {} }
  const otherRules = ({ hand, spot: s }) => {
    const h = hand && s ? ctx.parts.hands.get(hand) : null; if (!h) return null
    const { prizes, others, rakePercent, rakeCapBB } = h.rules || {}, same = (...pairs) => pairs.every(([a, b]) => JSON.stringify(a) === JSON.stringify(b)), paid = h.kind === 'tournament'
    if (paid ? same([s.prizes, prizes ?? null], [s.others, prizes ? others ?? null : null]) : same([s.rakePercent, rakePercent || 0], [s.rakeCapBB, rakeCapBB || 0])) return null
    return 'This calculation counted ' + (paid ? 'other prizes' : 'another rake') + ' than the hand has now. Calculate it again to see the difference.'
  }
  const versionOf = (x = '5.41', list = questions.VERSIONS) => list.includes(x) ? x : no('no-version', 'Choose one of these versions of the solver: ' + list.join(', ') + '.')
  /** Ways of playing or ranges for the other players: { seat: word or text }. */
  const againstOf = (x) => {
    if (x === undefined || x === null) return null
    if (!plain(x) || !Object.entries(x).every(([s, y]) => /^[0-7]$/.test(s) && (typeof y === 'string' || y === null))) wrong()
    const list = Object.entries(x).filter(([, y]) => y), isStyle = ([, y]) => Object.hasOwn(spot.STYLES, y), ranges = list.filter((y) => !isStyle(y))
    for (const [, y] of ranges) ctx.parts.ranges.readRange(y)
    spot.either(ranges.length, list.length - ranges.length); return list.length ? Object.fromEntries(list) : null
  }
  /** The situation of a request: { spot }, or { id, step } for a decision of a hand in the library; then the fields of spot replace those of the hand. */
  function asked({ spot: s, id, step }) {
    if (id === undefined) return { situation: s, taken: null, from: {} }
    const hand = typeof id === 'string' && ctx.parts.hands.get(id); if (!hand) no('no-hand', 'This hand is not in the library any more.')
    if (!whole(step, 0, hand.actions.length - 1) || !(s === undefined || s === null || plain(s))) wrong()
    const a = hand.actions[step]; return { situation: { ...spot.fromHand(hand, step), ...s }, taken: s?.actions ? null : { type: a.type, amount: a.type === 'raise' ? a.amount : 0 }, from: { hand: id, step } }
  }
  /** A result of a job, one that was shown a short time ago, or one that was kept. */
  const find = (id) => typeof id === 'string' ? kept.get(id) ?? jobs.result(id) ?? recent.get(id) ?? null : wrong()

  /** The strategy for all hands as the page gets it. */
  async function strategy(body, signal) {
    const { solved = false, values = false } = body, version = versionOf(body.version, ['5.41', '5.40']), { situation, from } = asked(body); if (typeof solved !== 'boolean' || typeof values !== 'boolean') wrong()
    const p = spot.ready(spot.play(situation), false), own = version === '5.41', river = own && p.street === 'river' && p.live.length === 2, early = own && p.street === 'preflop', notes = []
    if (solved && !river) notes.push('Only the river between two players can be solved, and only with 5.41. This is the learned strategy.')
    if (values && !early && !(solved && river)) notes.push('What every hand is worth can be shown only before the flop and for a solved river, and only with 5.41.')
    if (Object.keys(p.styles).length) notes.push('The ways of playing you chose are not used here: this is the strategy against players who play like the solver.')
    if (!own) notes.push('What the players can hold comes from solver 5.41.')
    const want = [...(solved && river ? ['solved'] : []), ...(values && early ? ['values'] : [])], { answer, at, notes: missing } = await node(situation, { version, want, runs: values && early ? charts.RUNS.values : 1, signal }), shown = charts.strategy(answer, at)
    if (shown.unlearned) notes.push((shown.unlearned === 1 ? 'One hand' : shown.unlearned + ' hands') + ' that ' + at.position + ' can hold here ' + (shown.unlearned === 1 ? 'was' : 'were') + ' never learned.')
    return result('node', at.words, { solved, values, ...from }, { versions: [version], ...from, bb: at.bb, spot: at.situation, here: here(at), strategy: shown, notes: [...missing, ...notes] })
  }

  const maker = charts.create({ node, decision, each, slots, now, here, job, result: (words, ask, version, more) => result('chart', words, ask, { versions: [version], ...more }) })

  const routes = {
    /** Checks a situation without calculating: who has to act, what is possible, what it is called. For building one step by step. */
    'POST /api/library/spot': (body) => { const { situation, taken, from } = asked(body), p = spot.play(situation); return { spot: p.situation, here: here(p), taken, ...from } },
    'POST /api/library/answer': (body, left) => {
      const { effort = 3, also = [] } = body, version = versionOf(body.version), { situation, from } = asked(body); if (!whole(effort, 0, 4) || !Array.isArray(also) || also.length > 24 || !also.every((x) => whole(x, 1, 1e9))) wrong()
      return now(async (signal) => {
        const { answer, at, notes } = also.reduce((x, amount) => amount > 1 ? made(x, { type: 'raise', amount }) : x, await decision(situation, { version, effort, also, signal, ms: LIMITS.answer * (effort > 3 ? 4 : 1) })), one = shown(answer, at)
        return { ...reply(result('answer', at.words, { effort, also, ...from }, { versions: [version], ...from, bb: at.bb, spot: at.situation, here: here(at), answers: [one], notes })), answer: one }
      }, left)
    },
    'POST /api/library/node': (body, left) => now(async (signal) => reply(await strategy(body, signal)), left),
    'POST /api/library/compare': (body) => {
      const { situation, taken, from } = asked(body), p = spot.ready(spot.play(situation), true)
      return job('compare', 'Comparing the versions of the solver', async (o) => { const found = await compare(situation, { ...o, taken }); return result('compare', p.words, from, { ...from, bb: p.bb, spot: p.situation, ...found }) })
    },
    'POST /api/library/review': ({ ids, seat = 'hero', version, against }) => {
      if (!Array.isArray(ids) || !whole(ids.length, 1, 1000) || !ids.every((x) => typeof x === 'string') || !(['hero', 'all'].includes(seat) || whole(seat, 0, 7))) wrong()
      const o = { seat, version: versionOf(version, ['5.41', '5.40']), against: againstOf(against) }, list = [...new Set(ids)]
      return job('review', list.length > 1 ? 'Reviewing ' + list.length + ' hands' : 'Reviewing a hand', (x) => review(list, o, x))
    },
    'GET /api/library/chart': async (query, left) => { const x = await maker.chart(Object.fromEntries(query), left); return x.job ? x : reply(x) },
    'GET /api/library/chart/options': (query, left) => maker.options(Object.fromEntries(query), left),
    'GET /api/library/calculations': () => ({ calculations: kept.list().map(lineOf) }),
    'GET /api/library/calculation': (query) => {
      const id = query.get('id') || '', state = jobs.state?.(id) ?? null
      if (state && ['waiting', 'running'].includes(state.state)) return { id, job: state }
      if (state?.state === 'cancelled') no('cancelled', 'This calculation was cancelled.')
      const found = find(id) ?? no('no-calculation', 'This calculation is not there any more. Please calculate it again.')
      return { ...found, ...dated(found), kept: !!found.id && kept.list().some((x) => x.id === found.id) }
    },
    'POST /api/library/calculation/keep': ({ id, title, note }) => {
      const found = find(id) ?? no('no-calculation', 'This calculation is not there any more. Please calculate it again, then keep it.')
      if (found.what === 'review') no('kept-already', 'A review is kept with its hand.')
      return { id: kept.put({ ...found, title: text(title, 120) || found.title, note: text(note, 40000) || found.note || '' }) }      // the note names the hands that the others were given, and for each of them the page takes 4,000 letters
    },
    'POST /api/library/calculation/delete': ({ id }) => { if (typeof id !== 'string') wrong(); return { deleted: kept.remove([id]) } },
  }

  return { routes, ask: put, decision, node, weigh, inBlinds: inBB, reviewHand, compare, chart: maker.make, here, shown, each, slots,
    /** The small part of the state. */
    view: () => ({ calculations: kept.count }),
    /** The emergency stop: nothing of the study library calculates any more. Jobs are ended by the row of jobs. */
    halt() { for (const stop of running) stop.abort() },
    close() { this.halt(); return kept.flush() } }
}

module.exports = { create, mean, joined, made, each }
