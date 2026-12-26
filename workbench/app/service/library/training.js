'use strict'
// Training (docs/design-6.14.md 3.4, 3.6): questions that arise as in real hands, one after the other, and a judgement for every answer. The scenarios are in scenarios.js, the numbers of all trainings and
// reviews together in progress.js; both come to the web server through this part.
//
// The solver plays hands (--spot541) until the user has to decide something that fits the scenario. Every choice is valued before the question is shown, so the judgement is there at once, and the next questions
// are made while the user thinks. Question number n follows from the scenario, the seed and the questions before it. So nothing has to be saved of a question that is still open: after a new start of the app it
// is found again. Before the answer only this leaves the service: what study.here() gives, which the player at the table would see too, and how the others are known to play.
const { createHash, randomInt } = require('node:crypto')
const { UserError, Refusal } = require('../errors.js'), { STREETS } = require('../decision.js')
const spot = require('./spot.js'), questions = require('./questions.js'), judging = require('./judge.js'), S = require('./scenarios.js'), P = require('./progress.js'), { made } = require('./study.js')

const AHEAD = 3                          // so many questions are ready before they are asked for
const SPOTS = 200, HANDS = 50000         // situations in one question to the solver, and how many hands it may play for them
const TABLES = 40, LOOKS = 8             // so many tables are tried for one question, and so many fitting situations of each
const CLOSE = [0.25, 0.04]               // a close decision: the best move of another kind is worth at most so many big blinds or this part of the pot less, whichever is more
const SHORT = 10                         // with at most so many big blinds before the flop the question is whether to go all-in: see shove()
const LIMITS = Object.freeze({ questions: 200, answers: 20000, wait: 8000, answer: 12000, judging: 60000, title: 120, note: 5000 })      // ms: wait, answer: how long a request waits, less than the page does; judging: how long a judgement may take at all
const REST = 10                          // ms of work before the tables have their turn
const isInt = Number.isSafeInteger, whole = (x, least, most) => isInt(x) && x >= least && x <= most, no = (code, message) => { throw new UserError(code, message) }
const wrong = () => no('bad-request', 'The program did not understand this request. Reload the page and try again.')
const sameMove = (a, b) => a?.type === b?.type && a?.amount === b?.amount

/** Numbers from 0 to 1 that look like chance, but are always the same for the same words. */
const luck = (...words) => { let n = 0; return () => createHash('sha256').update([...words, n++].join(' ')).digest().readUInt32LE(0) / 2 ** 32 }
/** Lets other work have its turn now and then. */
const breather = () => { let since = performance.now(); return async () => { if (performance.now() - since > REST) { await new Promise(setImmediate); since = performance.now() } } }

// ------------------------------------------------------------------ situations of the solver

const bad = (why) => { throw new Refusal('bad-reply', 'The solver answer was not usable: ' + why) }
const isCard = (c) => whole(c, 0, 51)
/** Checks what --spot541 answers. Whether the steps of a situation are possible shows playedOf(). */
function read(reply, { id, build, table }) {
  if (!reply || reply.mode !== 'spot541' || reply.id !== id) bad('it belongs to another question')
  if (build && reply.build !== build) throw new Refusal('wrong-solver', 'Another solver program answered. Start the program again.')
  if (!Array.isArray(reply.spots) || reply.spots.length > SPOTS) bad('the situations are missing')
  for (const x of reply.spots) {
    const { steps, cards, board, hands, known } = x || {}, dealt = Array.isArray(hands) && hands.length === table.stacks.length ? hands.filter(Boolean).flat() : [], all = [...dealt, ...(Array.isArray(board) ? board : [])]
    if (!Array.isArray(steps) || !steps.every((s) => Array.isArray(s) && whole(s[0], 0, 2) && isInt(s[1])) || board?.length !== 5 || ![0, 3, 4, 5].includes(known)) bad('a situation is not whole')
    if (!all.every(isCard) || new Set(all).size !== all.length || !table.stacks.every((stack, i) => stack ? hands[i]?.length === 2 : hands[i] === null) || !hands[0].every((c, i) => c === cards?.[i])) bad('the cards of a situation do not fit')
  }
  return reply.spots
}
/** What the solver has dealt and played, as a situation of spot.js: played through the rules of the app, with only the cards of the board that lie on the table. */
function situationOf(table, { steps, cards, board, known }) {
  const { ledger: L } = spot.play(table), actions = []
  for (const [a, to] of steps) {
    while (L.status === 'awaiting-board') L.dealBoard(L.board.length ? [board[L.board.length]] : board.slice(0, 3))
    const l = L.legal(); if (!l) bad('a hand goes on after its end')
    const type = a === 0 ? 'fold' : a === 2 ? 'raise' : l.canCheck ? 'check' : 'call', amount = a === 2 ? to : 0
    try { L.apply({ seat: L.actor, type, amount }) } catch { bad('a move is not possible') }
    actions.push({ type, amount })
  }
  return { ...table, cards, board: board.slice(0, known), actions }
}

/** The same as spot.play() gives it. It must be the turn of the user, on the street that was asked for. */
function playedOf(table, x) {
  const p = spot.play(situationOf(table.spot, x)); if (p.status !== 'betting' || p.actor !== table.seat || p.street !== table.street || p.board.length !== x.known) bad('a situation ends at another place')
  return p
}

/** The 24 ways to give the suits other names. */
const SWAPS = [0, 1, 2, 3].flatMap((a) => [0, 1, 2, 3].flatMap((b) => [0, 1, 2, 3].flatMap((c) => new Set([a, b, c]).size === 3 ? [[a, b, c, 6 - a - b - c]] : [])))
/** What makes two questions the same for somebody who learns: position, the bets in whole big blinds, how deep the stack is (in steps of a quarter), who plays in which way, and the cards, whatever their suits are called. */
function keyOf({ position, history, bb, situation: { stacks }, actor, cards, board, styles, positions }) {
  const form = SWAPS.map((swap) => [cards, board.slice(0, 3), board.slice(3, 4), board.slice(4)].map((list) => list.map((c) => c - (c & 3) + swap[c & 3]).sort((a, b) => a - b).join('.')).join('/')).sort()[0]
  return [position, Math.round(3 * Math.log2(stacks[actor] / bb)), Object.entries(styles).map(([seat, style]) => positions[seat] + style).join(), history.map((h) => h.type[0] + (h.amount ? Math.round(h.amount / bb) : '')).join(''), form].join(' ')
}

// ------------------------------------------------------------------ the part

/** wait: how long a request waits for a question, answer: for a judgement (ms). The work goes on after that, and the next request finds what has come out. */
function create(ctx, { wait = LIMITS.wait, answer: patience = LIMITS.answer } = {}) {
  const { log = () => {}, parts: { study } } = ctx, scenarios = S.create(ctx)
  const sessions = ctx.store('training', { what: 'trainings', short: ({ id, name, kind, at, ended, questions, why }) => ({ id, name, kind, at, ended, questions, why }) })
  /** One entry for every question that was answered or skipped. What stands in memory is enough for the lists and for progress.js. */
  const answers = ctx.store('answers', { most: LIMITS.answers, what: 'answered questions', short: ({ id, session, question, at, facts, taken, judgement: { bb, cards, word, score, lossBB, evUnit } }) => ({ id, session, question, at, ...facts, cards, bb, type: taken?.type ?? null, amount: taken?.amount ?? 0, word, score, lossBB, evUnit }) })
  const progress = P.create(ctx, { answers })
  // live: the trainings that were used since the start of the app and are not over; starting: those that wait for their first question; making: questions in work; running: answers in work
  const live = new Map(), starting = new Set(), making = new Set(), running = new Set()

  // ------------------------------------------------------------------ making questions

  /** Situations at one table, as the solver has played them. raises: see raisesOf() of scenarios.js. */
  async function situations(table, raises, seed, signal) {
    const at = spot.play(table.spot), id = 1 + seed % 1e9, q = questions.spots(at, { id, seed, seat: table.seat, street: STREETS.indexOf(table.street), number: SPOTS, tries: HANDS, raises })
    try { return await study.ask({ ...q, at, read: (reply, build) => read(reply, { id, build, table: table.spot }) }, { signal }) } catch (e) { if (e.code === 'no-result') return []; throw e }
  }
  /** Everything that fits the scenario of a training and was not asked in it yet, in an order that follows from its seed. */
  async function* fitting({ scenario, seed, keys }, n, signal) {
    const pause = breather(), met = new Set()
    for (let j = 0; j < TABLES; j++) {
      const draw = luck(seed, n, j), table = S.tableOf(scenario, draw), strange = []; let looks = 0
      for (const x of await situations(table, S.raisesOf(scenario.filters), Math.floor(draw() * 2 ** 31), signal)) {
        await pause(); signal.throwIfAborted()
        let p; try { p = playedOf(table, x) } catch (e) { if (!(e instanceof Refusal) && !(e instanceof UserError)) throw e; if (!strange.length) log('Situations of the solver are left out: ' + e.message); strange.push(x); continue }
        // whoever is known to play in a special way must still be in the hand
        const facts = S.factsOf(p); if (!S.fits(scenario.filters, facts) || (scenario.styles && !Object.keys(p.styles).some((seat) => p.live.includes(Number(seat))))) continue
        const key = keyOf(p); if (keys.has(key) || met.has(key)) continue
        met.add(key); yield { n, key, p, situation: p.situation, facts, hands: x.hands, board: x.board }
        if (++looks === LOOKS) break
      }
    }
  }
  /** Bets that are valued in any case. The solver leaves an all-in out of its list when it does not do that with this hand. With few chips before the flop everybody wants to know what it would have been worth, whatever they have done. */
  const shove = ({ street, legal, bb }) => street === 'preflop' && legal.canRaise && legal.maxRaiseTo <= SHORT * bb ? [legal.maxRaiseTo] : []
  /** Is another kind of move worth almost as much as the best one? unsure: also when it only could be, by the chance error of the calculation. */
  async function isClose({ situation, p }, known, unsure = false) {
    const { choices } = known.answer, best = judging.bestOf(choices), others = choices.filter((x) => x.type !== best.type); if (!others.length) return false
    const { lossBB, noise } = await study.weigh(situation, judging.bestOf(others), { known, hands: false })
    return lossBB <= Math.max(CLOSE[0], CLOSE[1] * p.pot / p.bb) + (unsure ? 2 * study.inBlinds(noise, known) : 0)
  }
  /** What every choice of a question is worth. null: this cannot be asked, because there is no result, nothing to choose, or because it is not close and only close decisions are wanted. */
  async function solve(q, close, signal) {
    const ask = (effort) => study.decision(q.situation, { effort, judge: true, also: shove(q.p), signal })
    try {
      if (close && !await isClose(q, await ask(1), true)) return null      // most of them are far from close, and that shows quickly
      const known = await ask(3); return known.answer.choices.length < 2 || (close && !await isClose(q, known)) ? null : known
    } catch (e) { if (e.code === 'no-result') return null; throw e }
  }
  async function find(t, n, signal) {
    for await (const q of fitting(t, n, signal)) { const known = await solve(q, t.scenario.difficulty === 'close', signal); if (known) return { ...q, known } }
    return null
  }

  /** Makes the next question of a training, and then the ones after it, until enough are ready. Returns what is being made now. */
  function go(t) {
    if (t.work || t.over || t.gone || t.ready.length >= AHEAD || t.done + t.ready.length >= t.questions) return t.work
    const { signal } = t.stop = new AbortController(), made = find(t, t.done + t.ready.length + 1, signal).then((q) => { signal.throwIfAborted(); if (!q) t.over = true; else { t.ready.push(q); t.keys.add(q.key) } }).finally(() => { making.delete(made); if (t.work === made) t.work = null })
    making.add(made); made.then(() => { go(t) }, (e) => { if (!isStop(e)) log('A question of a training could not be made: ' + (e?.stack || e)) })
    return t.work = made
  }
  /** Ends what is being made. What is ready stays, and go() can begin anew at once. */
  const rest = (t) => { t.stop?.abort(); t.work = t.stop = null }
  /** The question that is open now. It is usually ready; else it is waited for. null: it takes longer than ms, or there is none (t.over). left: the page has closed the connection; when nobody else waits, the search ends. */
  async function open(t, ms, left) {
    let timer; const late = new Promise((go) => { timer = setTimeout(go, Math.max(0, ms), 'late'); left?.addEventListener('abort', () => go('late')) }); t.waiting++
    try { while (!t.ready.length && t.done < t.questions && !t.over && !t.gone) if (await Promise.race([go(t), late]) === 'late') break } catch (e) { throw said(e) } finally { clearTimeout(timer); t.waiting-- }
    if (left?.aborted) { if (!t.waiting) rest(t); left.throwIfAborted() }
    return t.ready[0] ?? null
  }
  /** Only the training that is used prepares questions, and those that somebody waits for. */
  const first = (t) => { for (const x of live.values()) if (x !== t && !x.waiting) rest(x) }
  const isStop = (e) => e?.name === 'AbortError' || e?.code === 'aborted', said = (e) => isStop(e) ? new UserError('aborted', 'The calculation was stopped. Nothing of this training is lost, you can go on with it.') : e

  // ------------------------------------------------------------------ trainings

  const begin = (record) => ({ ...record, done: 0, ready: [], keys: new Set(), shown: new Map(), work: null, stop: null, waiting: 0, held: false, over: false, gone: false, turn: Promise.resolve() })
  /** The questions of a training that were answered or skipped, as they stand in memory, the first one first. */
  const doneOf = (id) => answers.list().filter((a) => a.session === id).sort((a, b) => a.question - b.question)
  /** A training that goes on, or null when it is over. */
  function use(id) {
    if (typeof id !== 'string') wrong()
    let t = live.get(id)
    if (!t) {
      const record = sessions.get(id); if (!record) no('no-training', 'This training is not there any more.')
      if (record.ended) return null
      live.set(id, t = begin(record)); for (const a of doneOf(id)) { t.done = a.question; t.keys.add(answers.get(a.id).key) }
    }
    first(t); return t
  }
  const forget = (id) => { const t = live.get(id); if (t) { t.gone = true; rest(t); live.delete(id) } }
  /** One thing after the other for each training: a second click on an answer waits for the first one, and then finds the question answered. */
  function turn(t, work) {
    const stop = new AbortController(), run = t.turn.then(async () => { try { stop.signal.throwIfAborted(); return await work(stop.signal) } catch (e) { throw said(e) } finally { running.delete(stop) } })
    running.add(stop); t.turn = run.catch(() => {}); return run
  }

  /** A training as it stands in the list. */
  function lineOf(id, list = doneOf(id)) {
    const { name, kind, at, ended, questions: number, why } = sessions.brief(id), good = list.filter((a) => a.word), { score, loss, count } = judging.total(good)
    return { id, name, kind, at, ended, questions: number, answered: good.length, skipped: list.length - good.length, score: score === null ? null : Math.round(score * 10) / 10, loss: Math.round(loss * 100) / 100, count, ...(why ? { why } : {}) }
  }
  function finish(id, why = null) { forget(id); sessions.change(id, { ended: Date.now(), ...(why ? { why } : {}) }) }

  const stylesOf = (p) => Object.entries(p.styles).map(([seat, style]) => ({ seat: Number(seat), position: p.positions[seat], style, name: S.nameOf.get(style) }))
  /** The open question for the page. This is all that leaves the service before the answer. */
  function shown(t, q) { if (!t.shown.has(q.n)) t.shown.set(q.n, Date.now()); return { question: q.n, here: study.here(q.p), styles: stylesOf(q.p) } }
  /** A question that is over, for the page: with the judgement, everybody's cards and the whole board. spot is its situation, for looking at it more closely (answer, node, compare). */
  function told({ question, at, ms, situation, taken, judgement, hands, board, hand }) {
    const p = spot.play(situation)
    return { question, at, ms, here: study.here(p), styles: stylesOf(p), taken, judgement, cards: hands.map((cards, seat) => cards && { seat, position: p.positions[seat], cards, folded: !p.live.includes(seat) }).filter(Boolean), board, spot: situation, hand: hand && ctx.parts.hands.get(hand) ? hand : null }
  }

  const SEARCHING = 'The solver is still looking for a situation that fits this scenario. While tables are playing it takes longer.', LAST = 'No other situation was found that fits this scenario and is new in this training.'
  const nothing = ({ difficulty }) => no('nothing-found', 'The solver has played many hands and found ' + (difficulty === 'close' ? 'no close decision' : 'no situation') + ' that fits this scenario. Take out some of the filters.')
  /**
   * Where a training stands. state: "question" (question is there), "searching" (it takes longer; ask again), "stopped" (text says why there is no question; asking again tries it again), "over".
   * ms: how long a question may be waited for. left: see open().
   */
  async function view(id, ms = wait, left) {
    const t = use(id); let q = null, state = 'over', text = null
    if (t) {
      try { q = await open(t, ms, left); state = q ? 'question' : 'searching'; text = q ? null : SEARCHING; if (!t.held) go(t) } catch (e) { if (e.name !== 'UserError') throw e; state = 'stopped'; text = e.message }
      if (state === 'searching' && t.over && !t.done) { forget(id); sessions.remove([id]); nothing(t.scenario) }
      if (state === 'searching' && (t.over || t.done >= t.questions) && !t.gone) finish(id, t.over ? LAST : null)
    }
    const record = sessions.get(id); if (!record) no('no-training', 'This training is not there any more.')
    if (record.ended) { state = 'over'; q = null; text = record.why ?? null }
    return { state, text, session: lineOf(id), scenario: record.scenario, ...(record.ended ? { seed: record.seed } : {}), question: q && shown(t, q), answers: doneOf(id).map(({ id: _, session, ...a }) => a) }
  }

  /** The result of some work, or after ms a refusal that says it goes on. */
  function within(work, ms) {
    let timer; const late = new Promise((_, refuse) => { timer = setTimeout(refuse, ms, new UserError('waiting', 'The solver is still working on this answer. Press the same button again in a moment.')) })
    return Promise.race([work, late]).finally(() => clearTimeout(timer))
  }
  /** Ends an open question with a move of the user, or without one (skip). Returns what the page gets to see. */
  function settle(id, question, taken) {
    if (typeof id !== 'string' || !isInt(question)) wrong()
    const at = Date.now(), key = id + '-' + question, old = () => { const a = answers.get(key); return a && (sameMove(a.taken, taken) ? { session: lineOf(id), answer: told(a) } : no('answered', a.taken ? 'You have answered this question already.' : 'You have skipped this question already.')) }
    const before = old(); if (before) return before
    const t = use(id); if (!t) no('ended', 'This training is over. Start a new one.')
    return within(turn(t, async (signal) => {
      const again = old(); if (again) return again
      if (t.gone) no('ended', 'This training is over. Start a new one.')
      if (question !== t.done + 1) no('not-open', 'This is not the question that is open now. Reload the page and go on there.')
      const q = await open(t, LIMITS.judging); if (!q) no(...(t.over ? ['ended', LAST] : ['late', 'The solver has not found this question again. Please try it again when fewer tables are playing.']))
      if (taken) try { spot.play({ ...q.situation, actions: [...q.situation.actions, taken] }) } catch (e) { throw e.name === 'UserError' ? new UserError(e.code, e.message.replace(/^Action \d+ is/, 'This is')) : e }
      if (taken && !made(q.known, taken).answer.choices.some((x) => sameMove(x, taken))) rest(t)      // this size has to be calculated: that comes before the questions ahead
      const best = judging.bestOf(q.known.answer.choices), judged = await study.weigh(q.situation, taken ?? { type: best.type, amount: best.amount }, { known: q.known, also: shove(q.p), hands: false, signal, ms: LIMITS.judging })
      // a question that was skipped has no judgement, only the values of all choices
      const judgement = taken ? judged : { ...judged, type: null, amount: 0, ev: null, word: null, sure: null, loss: null, noise: null, lossBB: null, lossPot: null, score: null, share: null, choices: judged.choices.map((x) => ({ ...x, chosen: false })),
        words: 'You have skipped this question. By the calculation ' + judging.doing(best, { bb: q.p.bb, open: !q.p.view.currentBet, allIn: q.p.legal.maxRaiseTo }) + ' is worth most here.' }
      if (t.gone) no('no-training', 'This training is not there any more.')
      const { kind, position, street, pot, stack } = q.facts, begun = t.shown.get(question)
      answers.put({ id: key, session: id, question, at, ms: begun ? Math.max(0, at - begun) : null, facts: { kind, position, street, pot, stack, ...(taken?.type === 'raise' && taken.amount === q.p.legal.maxRaiseTo ? { allIn: true } : {}) }, key: q.key, situation: q.situation, hands: q.hands, board: q.board, taken, judgement })
      t.ready.shift(); t.done++; t.held = false; if (t.done >= t.questions) finish(id); else go(t)
      return { session: lineOf(id), answer: told(answers.get(key)) }
    }), patience)
  }

  // ------------------------------------------------------------------ a question as a hand of the library

  /**
   * The hand up to the decision, with what the user did there. A question is never played to its end, so the hand stops at this place, unless that move was the last one of the hand. Everybody's cards are known.
   * Of such a hand no rake is taken; its rules say what the game would take, for calculating.
   */
  function handOf({ question, at, situation: s, taken, hands, session }, { title, note }) {
    const p = spot.play({ ...s, actions: [...s.actions, ...(taken ? [taken] : [])] }), { sb, bb, ante, anteType, straddle, dealer, kind, rakePercent, rakeCapBB, prizes, others } = p.situation
    return { sb, bb, ante, anteType, straddle: p.ledger.straddleSeat < 0 ? 0 : straddle, dealer, you: null, players: s.stacks.flatMap((stack, seat) => stack ? [{ seat, before: stack, cards: hands[seat] }] : []), board: p.board, actions: p.history.map(({ seat, type, amount }) => ({ seat, type, amount })),
      ...(p.status === 'over' ? {} : { unfinished: true }), origin: 'training', ...(Object.keys(p.styles).length ? { styled: true } : {}), hero: 0, kind, playedAt: at, rules: { rakePercent, rakeCapBB, prizes, others, straddle },
      title: title || 'Training: ' + sessions.brief(session).name + ', question ' + question, note: note ?? stylesOf(p).map((x) => x.position + ': ' + x.name + '.').join(' '), tags: [] }
  }

  // ------------------------------------------------------------------ what the page asks for

  const routes = {
    ...scenarios.routes, ...progress.routes,
    /** { scenario (its id, or a scenario itself), questions (1 to 200, usually 20), seed? }. The same seed gives the same questions. Returns what GET training?id= gives. */
    'POST /api/library/training/start': async ({ scenario: wanted, questions: number = 20, seed }, left) => {
      const scenario = scenarios.wanted(wanted), end = performance.now() + wait; seed ??= randomInt(1, 2 ** 31)
      if (!whole(number, 1, LIMITS.questions)) no('bad-number', 'Choose 1 to ' + LIMITS.questions + ' questions.'); if (!whole(seed, 0, Number.MAX_SAFE_INTEGER)) wrong()
      const record = { name: scenario.name || 'Own scenario', kind: scenario.kind, at: Date.now(), ended: null, questions: number, seed, scenario }, t = begin(record); let id
      first(t); starting.add(t)
      try {
        if (!await open(t, wait, left) && t.over) nothing(scenario)
        live.set(id = sessions.put(record), t)
      } catch (e) { t.gone = true; rest(t); throw e } finally { starting.delete(t) }      // nothing is kept of a training that cannot begin
      return view(id, end - performance.now(), left)
    },
    /** Without an id: all trainings, the newest first. With id: where it stands (state "question", "searching" or "over"), its open question, and what was answered. With id and question: an answered question again. */
    'GET /api/library/training': (query, left) => {
      const id = query.get('id'), question = query.get('question')
      if (!id) { const by = Map.groupBy(answers.list(), (a) => a.session); return { sessions: sessions.list().map((x) => lineOf(x.id, by.get(x.id) || [])) } }
      if (!question) return view(id, wait, left)
      const a = answers.get(id + '-' + question) ?? no('no-question', 'This question was not answered yet, or its training was deleted.'); return { session: lineOf(id), answer: told(a) }
    },
    /**
     * { id, question, type, amount }: fold, check, call, or raise with amount as the bet of this street in chips, like at the tables. The same answer twice gives the same reply. The code "waiting" says that the solver
     * is still at it (that happens with a size of one's own, while tables play): the same answer, sent again, gets the judgement when it is there.
     */
    'POST /api/library/training/answer': ({ id, question, type, amount }) => {
      if (!['fold', 'check', 'call', 'raise'].includes(type) || (type === 'raise' && !isInt(amount))) wrong()
      return settle(id, question, { type, amount: type === 'raise' ? amount : 0 })
    },
    /** { id, question }: this question is not judged. The reply shows what each choice would have been worth. */
    'POST /api/library/training/skip': ({ id, question }) => settle(id, question, null),
    /** { id }: a training without an answered or skipped question is not kept (session: null). */
    'POST /api/library/training/end': async ({ id }) => {
      const t = use(id); if (t) { rest(t); await turn(t, async () => { if (!sessions.get(id)?.ended) { if (doneOf(id).length) finish(id); else { forget(id); sessions.remove([id]) } } }) }
      return { session: sessions.get(id) ? lineOf(id) : null }
    },
    /** { id }: the training with all its answers. */
    'POST /api/library/training/delete': ({ id }) => { if (typeof id !== 'string') wrong(); forget(id); const list = doneOf(id).map((a) => a.id); if (list.length) answers.remove(list); return { deleted: sessions.remove([id]) } },
    /** { id, question, title?, note? }: a question that was answered or skipped becomes a hand of the library. Returns { hand: its id }. */
    'POST /api/library/training/keep': ({ id, question, title, note }) => {
      if (typeof id !== 'string' || !isInt(question) || ![title, note].every((x) => x === undefined || typeof x === 'string')) wrong()
      const a = answers.get(id + '-' + question) ?? no('no-question', 'Answer or skip this question first. Then you can keep it.')
      const hand = ctx.parts.hands.put(handOf(a, { title: title?.trim().slice(0, LIMITS.title), note: note?.slice(0, LIMITS.note) })); answers.change(a.id, { hand }); return { hand }
    },
  }

  const stop = () => { for (const t of [...live.values(), ...starting]) { rest(t); t.held = true } for (const x of running) x.abort() }      // held: looking at the open question again starts nothing
  /** Waits until no question is being made any more. */
  const idle = async () => { while (making.size) await Promise.allSettled(making) }
  return { routes, scenarios, progress, idle,
    /** The emergency stop: no more questions are made until somebody asks for one. */
    halt: stop,
    async close() { stop(); await idle(); await Promise.all([sessions.flush(), answers.flush()]) } }
}

module.exports = { create, read, situationOf, keyOf, luck, LIMITS, CLOSE, AHEAD }
