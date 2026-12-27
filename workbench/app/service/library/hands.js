'use strict'
// The hands of the study library (docs/design-6.14.md 3.1, 3.3, 3.4): taking them in, changing, finding and showing them. Every hand is played
// again through the rules of the app before it is taken (walk.js), so what stands in the library can have happened.
const { createHash } = require('node:crypto'), { visible, former } = require('./beside.js')
const { refusal } = require('../http.js'), { PRIZES } = require('../config.js')
const { complete, frames, steps, whole, SEATS } = require('./walk.js'), { MARKS, marksOf, wonOf } = require('./marks.js'), T = require('./text.js'), { money, LATE } = require('./spot.js'), { inBlinds } = require('../decision.js')

const MOST = 20000, FORM = 1              // FORM: raise it when shortOf() or the marks change, then the marks of all hands are found again
const ORIGINS = ['simulator', 'you', 'import', 'training', 'platform'], WORDS = ['clean', 'small', 'mistake', 'big']
/** What else is kept of a hand when it is known: where it comes from, what the simulator knew about the players at that time and how soon it adjusted, and whether its text can be meant in more than one way. */
const KEPT = ['source', 'session', 'startedAt', 'endedAt', 'table', 'hand', 'mode', 'seen', 'trust', 'unit', 'unsure', 'styled']
const LONG = { title: 120, note: 5000, tag: 40, tags: 20 }, LIMIT = 50, MOST_LISTED = 500
const LARGEST = 4e6, LEFT_OUT = 5000, SLICE = 10, LOGGED = 5      // bytes of a text; reasons in one answer; milliseconds of reading or writing before other work has its turn; faults of one text that are written into the log
const FORMS = { text: ['txt', 'text/plain; charset=utf-8'], csv: ['csv', 'text/csv; charset=utf-8'], json: ['json', 'application/json; charset=utf-8'] }
const ORIGIN = { simulator: 'Simulator', you: 'Played by you', import: 'Added from a text', training: 'Training', platform: 'Bot platform' }, KIND = { cash: 'Cash game', tournament: 'Tournament' }
const isObject = (x) => x !== null && typeof x === 'object' && !Array.isArray(x), two = (x) => Math.round(x * 100) / 100
const no = (code, message, status = 400) => { throw refusal(status, code, message) }
const badRequest = () => no('bad-request', 'The program did not understand this request. Reload the page and try again.')
const isTime = (x) => Number.isSafeInteger(x) && x > 0 && x < 1e13
const gcd = (a, b) => { while (b) [a, b] = [b, a % b]; return a }

// ---- one hand

/**
 * What tells two hands apart: everything that was played, and the number (ref) of a hand that came from a text. The size of a chip does not matter.
 * The first eight digits are the id of the hand, so the same hand has the same id on every PC.
 */
function keyOf(h, ref = null) {
  const unit = [h.sb, h.bb, h.ante, h.straddle, ...h.players.map((p) => p.before), ...h.actions.map((a) => a.amount)].reduce(gcd, 0) || 1, sorted = (cards) => cards && [...cards].sort((a, b) => a - b)
  const all = [h.sb / unit, h.bb / unit, h.ante / unit, h.anteType, h.straddle / unit, h.dealer, h.players.map((p) => [p.seat, p.before / unit, sorted(p.cards)]), sorted(h.board.slice(0, 3)), h.board.slice(3), h.actions.map((a) => [a.seat, a.type, a.amount / unit]), ref, h.unfinished === true, ...(h.posts ? [h.posts.map((p) => [p.seat, p.live / unit, p.dead / unit])] : [])]
  return createHash('sha256').update(JSON.stringify(all)).digest('hex')
}
/** Blinds that were paid out of turn, in words for the line above the replay. */
const extra = (h) => LATE + ' ' + h.posts.map(({ seat, live, dead }) => h.players.find((p) => p.seat === seat).position + ' paid ' + inBlinds(live + dead, h.bb) + (dead ? (live ? ', of which ' + inBlinds(dead, h.bb) + ' only lies in the pot' : ', which only lies in the pot') : '') + '.').join(' ')
/** The ids a hand with this key can have: the first one, unless another hand has it already. */
const idsOf = (key) => [0, 8, 16, 24].map((i) => key.slice(i, i + 8))
/** The number that stands in the text of a hand, for a hand that has none of its own; and is a number the one of this very hand? */
const numberOf = (h) => h.ref || String(parseInt(h.id, 16))
const refOf = (h, number) => (number && !idsOf(keyOf(h)).some((id) => String(parseInt(id, 16)) === number) ? number : null)

/** The largest mistake of the hero that a review has found: { word, loss (in big blinds) }, word is "clean" when there is none. null without a review of the hero. */
function worstOf(h) {
  const list = isObject(h.review) && Array.isArray(h.review.decisions) ? h.review.decisions.filter((d) => isObject(d) && d.word && (h.hero === null || d.seat === h.hero)) : []
  if (!list.length) return null
  return list.reduce((a, d) => ({ word: WORDS[Math.max(WORDS.indexOf(a.word), WORDS.indexOf(d.word))] || 'clean', loss: WORDS.indexOf(d.word) > 0 ? Math.max(a.loss, two(Number(d.lossBB ?? d.loss) || 0)) : a.loss }), { word: 'clean', loss: 0 })
}
const marked = (h, list = steps(h)) => ({ ...h, marks: marksOf(h, list, worstOf(h)?.word ?? null) })

/** What stands in memory of a hand: the line of the list, and what it is searched by. */
function shortOf(h) {
  const p = h.players.find((x) => x.seat === h.hero)
  return { id: h.id, title: h.title, playedAt: h.playedAt, origin: h.origin, kind: h.kind, hero: p ? { seat: p.seat, position: p.position, cards: p.cards, resultBB: h.unfinished ? null : two((p.stack - p.before) / h.bb) } : null, players: h.players.length, potBB: two(wonOf(h) / h.bb), board: h.board,
    marks: h.marks, tags: h.tags, star: h.star, loss: worstOf(h)?.loss ?? null, text: h.text, addedAt: h.addedAt, key: h.key, more: [h.note, h.ref, ...h.players.map((x) => x.name)].filter(Boolean).join(' ') }
}
const lineOf = ({ addedAt, key, find, ...line }) => line
/** A hand as it stands in the list. */
const summary = (hand) => lineOf(wake(shortOf(hand)))
const shared = new Map()                  // twenty thousand hands have the same few marks and tags: one copy of each word is enough
const once = (word) => { if (shared.size > 50000) shared.clear(); if (!shared.has(word)) shared.set(word, word); return shared.get(word) }
function wake({ more, ...h }) { h.marks = h.marks.map(once); h.tags = h.tags.map(once); h.find = [h.title, h.text, ...h.tags, more].join('\n').toLowerCase(); return h }

/** The words of the user, tidy. A tag cannot have a comma, because commas stand between the tags. */
const line = (x, most) => visible(x).replace(/\s+/g, ' ').trim().slice(0, most).trim()
function fieldsOf(x, h) {
  const out = {}
  if (x.title !== undefined) { if (typeof x.title !== 'string') badRequest(); out.title = line(x.title, LONG.title) }
  if (x.note !== undefined) { if (typeof x.note !== 'string') badRequest(); if (x.note.length > LONG.note) no('too-long', 'This note is too long: ' + LONG.note.toLocaleString('en-US') + ' letters are possible.'); out.note = visible(x.note).trimEnd() }
  if (x.tags !== undefined) {
    if (!Array.isArray(x.tags) || !x.tags.every((t) => typeof t === 'string')) badRequest()
    const tags = new Map(); for (const t of x.tags.map((t) => line(t.replaceAll(',', ' '), LONG.tag))) if (t && !tags.has(t.toLowerCase())) tags.set(t.toLowerCase(), t)
    out.tags = [...tags.values()]; if (out.tags.length > LONG.tags) no('too-many-tags', 'A hand can have up to ' + LONG.tags + ' tags.')
  }
  if (x.star !== undefined) { if (typeof x.star !== 'boolean') badRequest(); out.star = x.star }
  if (x.hero !== undefined) { if (x.hero !== null && !h.players.some((p) => p.seat === x.hero)) no('no-seat', 'There is no player at this seat in this hand.'); out.hero = x.hero }
  return out
}

const CHANGES = ['title', 'note', 'tags', 'star', 'hero', 'rules'], COUNTED = ['prizes', 'others', 'rakePercent', 'rakeCapBB'], FIXED = { simulator: 'the simulator has played it', you: 'the simulator has played it', training: 'they belong to its scenario' }
/** What cannot be changed is refused by its name: else "ok" would look as if it had been done. */
const only = (x, names) => { const odd = Object.keys(x).find((k) => !names.includes(k)); if (odd !== undefined) no('bad-request', 'A hand has no "' + odd.slice(0, 40) + '" that can be changed. Reload the page and try again.') }
/** A number, or what a user has written for one: "2,5" or "5 %". An empty field stands for: not known. */
const typed = (x) => x === undefined || x === null || (typeof x === 'string' && !x.trim()) ? null : typeof x !== 'string' ? x : /^\s*\d*[.,]?\d+\s*%?\s*$/.test(x) ? parseFloat(x.replace(',', '.')) : NaN
/**
 * The rules of a hand after the user has filled in what its text did not say: the prizes and the players at other tables of a tournament, the rake of a cash game. x: some of COUNTED, as values or as the
 * user wrote them. They are checked like those of every situation (spot.js); what is left empty is not known.
 */
function filledIn(x, h) {
  if (!isObject(x)) badRequest(); only(x, COUNTED); if (Object.hasOwn(FIXED, h.origin)) no('known', 'The prizes and the rake of this hand cannot be changed, because ' + FIXED[h.origin] + '.', 409)
  const { prizes, others, ...taken } = { ...h.rules, ...x }, percent = typed(taken.rakePercent), cap = typed(taken.rakeCapBB)
  if (h.kind === 'tournament' && (percent || cap)) no('bad-rake', 'A tournament takes no rake from the pots. Take the rake out.'); if (percent === null && cap) no('bad-rake', 'The limit of the rake says nothing without the rake. Fill in the rake in percent too.')
  const known = percent !== null, now = money({ kind: h.kind, bb: h.bb, prizes, others, ...(known && { rakePercent: percent, rakeCapBB: cap ?? 0 }) })
  return { ...h.rules, prizes: now.prizes, others: now.others, ...(h.kind === 'cash' && { rakePercent: known ? now.rakePercent : null, rakeCapBB: known ? now.rakeCapBB : null }) }
}

/** The rules of the game that a hand cannot tell itself, from the settings of a session. straddle: what is posted by a player who has the chips for it. */
function rulesOf(c, h) {
  const cash = c?.mode === 'cash', list = c?.mode === 'tournament' ? (c.payouts === 'own' ? c.prizes : PRIZES[c.payouts]) : null, stage = c?.mode === 'practice' && c.stage ? c.stage : null
  return { rakePercent: cash ? c.rake || 0 : 0, rakeCapBB: cash ? c.rakeCap || 0 : 0, prizes: stage ? stage.prizes.slice() : list?.length > 1 ? list.slice(0, h.players.length) : null, others: stage?.others?.length ? stage.others.map((g) => ({ ...g })) : null, straddle: cash && c.straddle ? 2 * h.bb : 0 }
}

/** A hand of the history as something put() takes. found: the answer of History.record(). */
function fromHistory({ hand, decisions, config }) {
  if (!hand.players.every((p) => whole(p.before, 1))) no('no-chips', 'This hand cannot be kept, because the chips of the players were not saved with it. Choose a hand that the simulator has played with this version.', 409)
  const c = config || { mode: hand.mode }
  return { ...hand, origin: hand.you === null ? 'simulator' : 'you', hero: hand.you, playedAt: hand.endedAt, kind: c.mode === 'tournament' || (c.mode === 'practice' && c.stage) ? 'tournament' : 'cash', rules: rulesOf(c, hand),
    decisions: decisions.map(({ source, session, table, hand: number, ...d }) => d) }
}

// ---- the hands

function create(ctx) {
  const store = ctx.store('hands', { most: MOST, what: 'hands', form: FORM, short: shortOf, wake }), { changed = () => {}, log = () => {} } = ctx
  const get = (id) => (typeof id === 'string' ? store.get(id) : null), need = (id) => get(id) || no('no-hand', 'This hand is not in the library any more.', 404)
  let counted = null                      // the numbers of the overview, until something changes
  const moved = () => { counted = null; changed() }

  /**
   * Takes a hand in: what complete() of walk.js needs, and what is known besides (origin, hero, kind, rules, title, …). Returns { id, fresh }: a hand that is there
   * already stays as it is. made: what complete() has given, when somebody has asked it already.
   */
  function take(raw, made = complete(raw)) {
    const { hand } = made, ref = raw.ref ? refOf(hand, String(raw.ref)) : null, key = keyOf(hand, ref), ids = idsOf(key), same = ids.find((id) => store.brief(id)?.key === key)
    if (same) return { id: same, fresh: false }
    const id = ids.find((x) => !store.has(x)); if (!id) throw new Error('No id is left for this hand')
    const now = Date.now(), hero = hand.players.some((p) => p.seat === raw.hero) ? raw.hero : null, { players, board, actions, winners, showdown, text, unfinished, ...about } = hand
    const { marks, decisions, review, title, note, tags, star, ...rest } = raw, own = fieldsOf({ title: title ?? '', note: note ?? '', tags: tags ?? [], star: star === true }, hand)
    const h = { id, key, origin: ORIGINS.includes(raw.origin) ? raw.origin : 'import', ...own, addedAt: isTime(raw.addedAt) ? raw.addedAt : now, playedAt: Math.floor((isTime(raw.playedAt) ? raw.playedAt : now) / 1000) * 1000, kind: raw.kind === 'tournament' ? 'tournament' : 'cash',
      rules: { rakePercent: 0, rakeCapBB: 0, prizes: null, others: null, ...raw.rules }, hero, marks: [], review: isObject(review) ? review : null, ...Object.fromEntries(KEPT.filter((k) => rest[k] !== undefined).map((k) => [k, rest[k]])), ...about, board, players, actions, winners, showdown, text, ...(unfinished && { unfinished }), ...(ref && { ref }), decisions: Array.isArray(decisions) ? decisions : [] }
    store.put(marked(h, made.steps)); moved(); return { id, fresh: true }
  }
  const put = (hand) => take(hand).id

  /** Replaces fields: what the user can change, and "review". Returns the new hand, or null when there is none with this id. With other prizes or another rake the review is gone, because it did not count them. */
  function change(id, fields) {
    const { title, tags } = fields, long = (x, most) => typeof x === 'string' && line(x, Infinity).length > most; if (long(title, LONG.title)) no('too-long', 'This title is too long: ' + LONG.title + ' letters are possible.'); if (Array.isArray(tags) && tags.some((t) => long(t, LONG.tag))) no('too-long', 'One of the tags is too long: ' + LONG.tag + ' letters are possible. Commas stand between the tags.')      // what the user has just written is never cut without a word
    const h = get(id); if (!h) return null
    const rules = fields.rules === undefined ? h.rules : filledIn(fields.rules, h), other = JSON.stringify(rules) !== JSON.stringify(h.rules)
    const next = { ...h, ...fieldsOf(fields, h), ...(other && { rules, review: null }), ...(fields.review !== undefined && { review: isObject(fields.review) ? fields.review : null }) }
    const out = store.change(id, other || fields.hero !== undefined || fields.review !== undefined ? marked(next) : next); moved(); return out
  }
  function remove(ids) { const n = store.remove(ids); if (n) moved(); return n }

  // ---- finding

  const words = (q, name) => [...new Set((q.get(name) || '').split(',').map((x) => x.trim()).filter(Boolean))]
  /** A number of milliseconds, or a day like 2026-12-24: its first moment, or with end its last one, on the clock of this PC. */
  function time(x, end) {
    const day = /^(\d{4})-(\d\d)-(\d\d)$/.exec(x || ''); if (!day) return x && Number.isFinite(Number(x)) ? Number(x) : null
    return new Date(Number(day[1]), day[2] - 1, Number(day[3]) + (end ? 1 : 0)).getTime() - (end ? 1 : 0)
  }
  /** Sorts by a number. What is not known (null) comes at the end. */
  const by = (of, sign) => (a, b) => { const x = of(a), y = of(b); return x === null || y === null ? (x === null) - (y === null) : sign * (x - y) }
  const up = (of) => by(of, 1), down = (of) => by(of, -1), result = (h) => h.hero?.resultBB ?? null
  const SORTS = { newest: down((h) => h.playedAt), oldest: up((h) => h.playedAt), added: null, pot: down((h) => h.potBB), won: down(result), lost: up(result), loss: down((h) => h.loss) }

  /** The hands that fit the filters of the list (URLSearchParams), sorted: what stands in memory of them. */
  function find(q) {
    const tests = [], add = (test) => tests.push(test), text = (q.get('text') || '').toLowerCase().split(/\s+/).filter(Boolean), marks = new Map(), tags = words(q, 'tag').map((t) => t.toLowerCase()), origin = words(q, 'origin'), kind = words(q, 'kind'), from = time(q.get('from')), to = time(q.get('to'), true), loss = parseFloat(q.get('loss'))
    for (const m of words(q, 'mark')) { const { group = m, several = true } = MARKS.get(m) || {}, key = several ? m : group; if (!marks.has(key)) marks.set(key, []); marks.get(key).push(m) }
    if (origin.length) add((h) => origin.includes(h.origin)); if (kind.length) add((h) => kind.includes(h.kind)); if (/^(1|true|yes)$/.test(q.get('star') || '')) add((h) => h.star)
    if (from !== null) add((h) => h.playedAt >= from); if (to !== null) add((h) => h.playedAt <= to); if (loss > 0) add((h) => h.loss !== null && h.loss >= loss)
    // of a group in which a hand can have only one mark, any of the chosen ones is enough: UTG or HJ. Of the others all must be there
    for (const list of marks.values()) add(list.length > 1 ? (h) => h.marks.some((m) => list.includes(m)) : (h) => h.marks.includes(list[0]))
    if (tags.length) add((h) => tags.every((t) => h.tags.some((x) => x.toLowerCase() === t))); if (text.length) add((h) => text.every((w) => h.find.includes(w)))
    const list = store.list().filter((h) => tests.every((test) => test(h))), sort = q.get('sort'), order = Object.hasOwn(SORTS, sort || '') ? SORTS[sort] : SORTS.newest
    return order ? list.sort(order) : list      // equal ones stay in the order in which they were added, the newest first
  }

  /** How many hands there are of everything that can be chosen: { counts, tags, marks }. */
  function overview() {
    if (counted) return counted
    const list = store.list(), number = (of) => { const n = new Map(); for (const h of list) for (const x of of(h)) n.set(x, (n.get(x) || 0) + 1); return n }, marks = number((h) => h.marks), all = new Map()
    for (const h of list) for (const t of h.tags) { const key = t.toLowerCase(), e = all.get(key); if (e) e.hands++; else all.set(key, { id: t, hands: 1 }) }
    return (counted = { counts: { hands: list.length, reviewed: list.filter((h) => h.loss !== null).length, star: list.filter((h) => h.star).length, kind: Object.fromEntries(number((h) => [h.kind])), origin: Object.fromEntries(number((h) => [h.origin])) },
      tags: [...all.values()].sort((a, b) => a.id.localeCompare(b.id)), marks: [...MARKS.values()].filter((m) => marks.has(m.id)).map(({ id, name, group }) => ({ id, name, group, hands: marks.get(id) })) })
  }

  // ---- texts and files

  /** Gives other work its turn now and then: the tables must not wait for a long text. */
  function breather() { let since = performance.now(); return async () => { if (performance.now() - since > SLICE) { await new Promise(setImmediate); since = performance.now() } } }

  /**
   * Adds the hands of a text (text.js): { added, same (were there already), skipped: [{ line, reason }], ids (of the added ones), notes: [{ about, text, hands (so many it is about), line (of the first one) }]
   * (what the user must know about hands that were read; missing when there is nothing), over (true: the rest was not read, and more of the same file would be of no use) }. When there is no room for more,
   * the first ones that fitted stay.
   */
  async function read(text) {
    if (typeof text !== 'string') badRequest()
    if (Buffer.byteLength(text) > LARGEST) no('too-large', 'This text is larger than 4 MB. Divide it, and add the parts one after the other.', 413)
    if (!text.trim()) no('no-text', 'There is no text here. Paste the text of a finished hand, or choose a file.')
    const out = { added: 0, same: 0, skipped: [], ids: [] }, rest = breather(), notes = new Map(); let more = 0, last = 0, faults = 0
    const fault = (line, e) => { if (++faults <= LOGGED) log('A hand of a text could not be read (line ' + line + '): ' + String(e?.stack || e).slice(0, 2000)) }
    for (const x of T.pieces(text)) {
      if (!x) { await rest(); continue }
      let { reason, over = false } = x; if (x.error) fault(x.line, x.error)
      if (x.made) try {
        const { id, fresh } = take(x.about, x.made); if (fresh) { out.added++; out.ids.push(id) } else out.same++
        for (const [about, words] of x.notes) if (notes.has(about)) notes.get(about).hands++; else notes.set(about, { about, text: words, hands: 1, line: x.line })
      } catch (e) {
        over = e.name === 'UserError' && e.code.startsWith('library-')      // the library is full, or nothing more can be saved
        if (e.name === 'UserError') reason = e.message + (over ? ' The hands of this text from here on were not added.' : ''); else { fault(x.line, e); reason = 'This hand could not be added. The details are in the log.' }
      }
      if (reason) { last = x.line; if (out.skipped.length < LEFT_OUT) out.skipped.push({ line: x.line, reason }); else more++ }
      if (over) { out.over = true; break } await rest()
    }
    if (more) out.skipped.push({ line: last, reason: 'There were ' + more.toLocaleString('en-US') + ' more parts that could not be used. This is the last one.' })
    if (faults > LOGGED) log('There were ' + (faults - LOGGED) + ' more hands like this in the same text')
    if (notes.size) out.notes = [...notes.values()]
    return out
  }

  /** The hands of these ids, or those that fit the filters, as one file. It is made while it is sent, piece by piece: a full library has some 350 MB. names: with the names of the players? */
  async function write(q) {
    const form = q.get('form') || 'json', ids = words(q, 'ids'); if (!Object.hasOwn(FORMS, form)) badRequest()
    const list = ids.length ? ids.map((id) => store.brief(id)).filter(Boolean) : find(q), names = q.get('names') ? /^(1|true|yes)$/.test(q.get('names')) : form === 'json'; if (!list.length) no('no-hands', 'There is no hand to save.', 404)
    async function* pieces() {
      const table = T.csv({ origins: ORIGIN, kinds: KIND }), rest = breather(); let open = form === 'csv' ? table.head() : form === 'json' ? T.JSON_HEAD : '', first = true
      for (const { id } of list) {
        await rest(); const h = get(id); if (!h) continue      // deleted a moment ago
        open += form === 'csv' ? table.line(summary(h), h.note) : form === 'json' ? (first ? '' : ',\n') + T.writeJson(h, { names }) : (first ? '' : '\r\n') + T.writeText(h, numberOf(h), { names }); first = false
        if (open.length > 1e6) { yield open; open = '' }
      }
      yield form === 'json' ? open + T.JSON_END : open
    }
    return { download: { name: 'EightMax-hands.' + FORMS[form][0], type: FORMS[form][1], data: pieces() } }
  }

  const count = (x, least, most, other) => { const n = Number(x); return x !== null && x !== '' && Number.isInteger(n) ? Math.min(most, Math.max(least, n)) : other }
  /** A review as the page gets it: one of an earlier build says so. */
  const judged = (r) => r && former(r, ctx.solver?.status?.().build) ? { ...r, notes: [...(r.notes || []), 'An earlier build of solver 5.41 made this review. "Review again" asks the one in this program.'] } : r
  const routes = {
    'GET /api/library/hands': (q) => { const list = find(q), offset = count(q.get('offset'), 0, 1e9, 0); return { total: list.length, hands: list.slice(offset, offset + count(q.get('limit'), 1, MOST_LISTED, LIMIT)).map(lineOf) } },
    'GET /api/library/hand': (q) => { const h = need(q.get('id')), { key, decisions, review, ...hand } = h; return { hand, frames: frames(h), decisions: steps(h), review: judged(review), ...((h.unsure || h.posts) && { notes: [...(h.unsure ? [T.RAISES] : []), ...(h.posts ? [extra(h)] : [])] }) } },
    'POST /api/library/hand/keep': async ({ session = 'current', table = null, hand }) => {
      if (typeof session !== 'string' || !whole(hand, 1) || (table !== null && !whole(table, 1))) badRequest()
      const found = await ctx.history.record({ session, table, hand }); if (!found) no('no-hand', 'This hand is not in the history any more. Choose another one.', 404)
      const { id, fresh } = take(fromHistory(found)); return { id, same: !fresh }
    },
    'POST /api/library/hand/change': ({ id, ...fields }) => { const had = need(id).review; only(fields, CHANGES); const h = change(id, fields); return { hand: summary(h), ...(fields.rules !== undefined && { rules: h.rules }), ...(had && !h.review && { dropped: true }) } },
    'POST /api/library/import': ({ text }) => read(text),
    'GET /api/library/export': write,
    'POST /api/library/hand/delete': ({ ids }) => { if (!Array.isArray(ids) || !ids.every((id) => typeof id === 'string')) badRequest(); return { deleted: remove(ids) } },
  }

  return {
    routes, view: () => ({ hands: store.count }), overview, get, put, take, change, remove, find, frames, steps, summary,
    /** All hands as they stand in the list, newest first by the time they were added. */
    list: () => store.list(), get count() { return store.count }, get room() { return store.room },
  }
}

module.exports = { create, keyOf, idsOf, numberOf, refOf, worstOf, rulesOf, filledIn, fromHistory, MOST, LONG, ORIGINS, SEATS }
