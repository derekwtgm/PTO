'use strict'
// The study library of the stand-in for the app (fixture.js): the addresses of docs/design-6.14.md 3.4. The hands were played by the stand-in
// itself, so every one of them could have happened; what the solver says about them is invented. A calculation goes on only when a test says so:
// work(0.5) moves it on, finish() ends it, fail(text) breaks it. With pace (milliseconds) it goes on by itself, for a look by hand.
const { UserError } = require('../../app/service/errors.js')

const STREETS = ['preflop', 'flop', 'turn', 'river'], VERSIONS = ['5.41', '5.40', '5.39'], BUILD = { '5.41': 'b41c0de5a1e77001', '5.40': '4c1d0e7fa2b98356', '5.39': '9e1dfa7fa1cbd35c' }
const hex = (n) => (n >>> 0).toString(16).padStart(8, '0'), mixed = (n) => Math.imul(n ^ (n >>> 15), 0x9e3779b1) >>> 0, two = (x) => Math.round(x * 100) / 100
const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's'), no = (code, text) => { throw new UserError(code, text) }

/** What a hand is found by. Only the simple marks: [id, name, group] */
function marksOf(h) {
  const hero = h.players.find((p) => p.seat === h.hero), raises = h.actions.filter((a) => a.street === 'preflop' && a.type === 'raise').length, last = STREETS[Math.max(0, h.board.length - 2)], won = hero && hero.stack > hero.before
  return [hero && ['position:' + hero.position, hero.position, 'Position'], ['pot:' + raises, ['Limped pot', 'Single raised pot', '3-bet pot', '4-bet pot'][Math.min(3, raises)], 'Kind of pot'], ['street:' + last, 'Ended ' + { preflop: 'before the flop', flop: 'on the flop', turn: 'on the turn', river: 'on the river' }[last], 'Last street'],
    h.showdown && ['showdown', 'Showdown', 'End of the hand'], hero && ['result:' + (won ? 'won' : 'lost'), won ? 'Won' : 'Lost', 'End of the hand']].filter(Boolean)
}

class Library {
  /** played(options): hands with their decisions as a session of the stand-in has them; frames: the replay of a hand; shown: a decision in the form of the state. */
  constructor(owner, { played, frames, shown }) { Object.assign(this, { owner, played, framesOf: frames, shown }); this.clear() }

  clear() { clearInterval(this.timer); Object.assign(this, { hands: [], calculations: [], results: new Map(), rev: 1, number: 0, job: null, waiting: [], last: null, problem: null, pace: 0, refuse: {}, slow: 0 }) }
  changed() { this.rev++; this.owner.changed() }
  get marks() { const all = new Map(); for (const h of this.hands) for (const [id, name, group] of marksOf(h)) { const m = all.get(id) || { id, name, group, hands: 0 }; m.hands++; all.set(id, m) } return [...all.values()].sort((a, b) => a.group.localeCompare(b.group) || b.hands - a.hands) }
  view() { const { job, last } = this; return { hands: this.hands.length, rev: this.rev, job: job && { id: job.id, what: job.what, text: job.text, progress: job.progress, cancel: true }, last, problem: this.problem } }

  // ---- hands

  /** A hand of the simulator as the library keeps it. more: other fields, for example cards that nobody knows. */
  keep({ hand, decisions, config }, more = {}) {
    const same = this.hands.find((h) => h.session === hand.session && h.table === hand.table && h.hand === hand.hand && !more.origin); if (same) return same.id
    const id = hex(mixed(++this.number * 7919)), h = { ...structuredClone(hand), id, origin: hand.you === null ? 'simulator' : 'you', title: '', note: '', tags: [], star: false, addedAt: Date.now(), playedAt: hand.endedAt, kind: hand.mode === 'tournament' ? 'tournament' : 'cash', hero: hand.you,
      rules: { rakePercent: config?.rake ?? 0, rakeCapBB: config?.rakeCap ?? 0, prizes: null, others: null }, review: null, decisions: structuredClone(decisions), ...more }
    this.hands.unshift(h); this.hands.sort((a, b) => b.playedAt - a.playedAt); return id
  }
  /** n hands: of the user, of the simulator, and some from a text in which most cards are unknown. */
  fill(n = 12) {
    const mine = this.played({ you: true, seats: 6, tables: 1 }, Math.ceil(n / 2)), others = this.played({ mode: 'cash', seats: 8, tables: 2, rake: 5, rakeCap: 3 }, Math.ceil(n / 2)), now = Date.now()
    for (let i = 0; i < n; i++) {
      const from = i % 2 ? others[i >> 1] : mine[i >> 1], foreign = i % 6 === 3, playedAt = now - (i + 1) * 47 * 60000, one = { ...from, hand: { ...from.hand, endedAt: playedAt, session: (i % 2 ? 'cash' : 'mine') + (foreign ? '-text' : '') } }
      if (!foreign) { this.keep(one, { playedAt }); continue }
      const h = one.hand, hero = h.players[1].seat, open = (p) => p.seat === hero || (h.showdown && !h.actions.some((a) => a.seat === p.seat && a.type === 'fold'))
      this.keep({ ...one, decisions: [] }, { playedAt, origin: 'import', hero, table: null, players: h.players.map((p, k) => ({ ...p, cards: open(p) ? p.cards : null, name: 'player' + (k + 1) })) })
    }
    this.rev++
  }
  find(id) { return this.hands.find((h) => h.id === id) || no('no-hand', 'This hand is not in the library any more.') }
  title(h) { return h.title || (h.table ? 'Table ' + h.table + ', hand ' : 'Hand ') + h.hand }
  lossOf(h) { return h.review ? Math.max(0, ...h.review.decisions.map((d) => d.loss)) : null }
  summary(h) {
    const p = h.players.find((x) => x.seat === h.hero)
    return { id: h.id, title: h.title, playedAt: h.playedAt, origin: h.origin, kind: h.kind, hero: p ? { seat: p.seat, position: p.position, cards: p.cards, resultBB: two((p.stack - p.before) / h.bb) } : null, players: h.players.length, potBB: two(h.pot / h.bb), board: h.board, marks: marksOf(h).map(([id]) => id), tags: h.tags, star: h.star, loss: this.lossOf(h), text: h.text }
  }
  wanted(q) {
    const words = (k) => (q.get(k) || '').split(',').filter(Boolean), text = (q.get('text') || '').toLowerCase(), marks = words('mark'), tags = words('tag'), result = (h) => this.summary(h).hero?.resultBB ?? 0
    const list = this.hands.filter((h) => (!text || (this.title(h) + ' ' + h.note + ' ' + h.text).toLowerCase().includes(text)) && marks.every((m) => marksOf(h).some(([id]) => id === m)) && tags.every((t) => h.tags.includes(t)) && (!q.get('origin') || h.origin === q.get('origin')) && (!q.get('kind') || h.kind === q.get('kind')) &&
      (!q.get('star') || h.star) && (!q.get('from') || h.playedAt >= Number(q.get('from'))) && (!q.get('loss') || (this.lossOf(h) ?? -1) >= Number(q.get('loss'))))
    const by = { oldest: (a, b) => a.playedAt - b.playedAt, added: (a, b) => b.addedAt - a.addedAt, pot: (a, b) => b.pot / b.bb - a.pot / a.bb, won: (a, b) => result(b) - result(a), lost: (a, b) => result(a) - result(b), loss: (a, b) => (this.lossOf(b) ?? -1) - (this.lossOf(a) ?? -1) }[q.get('sort')]
    return by ? list.slice().sort(by) : list
  }
  frames(h) {      // the helper of the stand-in needs two cards for everybody; here some are unknown
    const table = h.table ?? 1, list = this.framesOf({ ...h, table, players: h.players.map((p) => ({ ...p, cards: p.cards || [] })) }, h.decisions, 0)
    for (const f of list) for (const s of f.seats) { const p = h.players.find((x) => x.seat === s.seat); if (p) s.cards = p.cards ? p.cards.slice() : null }
    return list
  }
  steps(h) {
    const frames = this.frames(h)
    return h.actions.map((a, step) => {
      const f = frames.filter((x) => x.actions.length === step && x.status !== 'result').pop(), s = f.seats[a.seat], fresh = f.street !== a.street, top = fresh ? 0 : Math.max(...f.seats.map((x) => x.bet)), bet = fresh ? 0 : s.bet, all = s.stack + bet
      return { step, seat: a.seat, position: a.position, street: a.street, type: a.type, amount: a.amount, pot: f.pot, toCall: Math.min(top - bet, s.stack), legal: { canCheck: top === bet, callAmount: Math.min(top - bet, s.stack), canRaise: all > top, minRaiseTo: Math.min(all, Math.max(2 * top, top + h.bb)), maxRaiseTo: all } }
    })
  }

  // ---- what the solver says, invented but always the same for the same question

  /** An answer in the form of the state (SPEC.md 6): big blinds, shares in percent. */
  think(h, step, version = '5.41', also = []) {
    const d = this.steps(h)[step] || no('no-step', 'This hand has no such step.'), { legal } = d, luck = (k) => mixed(parseInt(h.id, 16) + step * 131 + VERSIONS.indexOf(version) * 17 + k) % 1000 / 1000, player = h.players.find((p) => p.seat === d.seat)
    if (!player.cards) no('needs-cards', 'The cards of ' + d.position + ' are missing. Choose two cards.')
    const pot = d.pot / h.bb, sizes = !legal.canRaise ? [] : [...new Set((version === '5.41' ? [0.33, 0.5, 0.75, 1, 1.5] : version === '5.40' ? [0.5, 1] : [0.66]).map((x) => Math.round((d.toCall + x * (d.pot + d.toCall)) / 10) * 10 + (legal.canCheck ? 0 : d.toCall)).filter((x) => x >= legal.minRaiseTo && x < legal.maxRaiseTo * 0.9)), legal.maxRaiseTo]
    const taken = version === '5.41' && d.type === 'raise' && !sizes.includes(d.amount) ? [d.amount] : [], extra = [...taken, ...also.filter((x) => x > 1)].filter((x) => !sizes.includes(x))
    const list = [...(legal.canCheck ? [['check', 0]] : [['fold', 0], ['call', 0]]), ...sizes.map((x) => ['raise', x]), ...extra.map((x) => ['raise', x, true])]
    const choices = list.map(([type, amount, own], k) => ({ type, amount, ev: type === 'fold' ? 0 : two((luck(k + 1) - 0.45) * (1 + pot / 3)), se: type === 'fold' ? 0 : two(0.02 + luck(k + 40) * pot / 60), share: 0, ...(own ? { also: true } : {}) })).sort((a, b) => (a.type === 'raise') - (b.type === 'raise') || a.amount - b.amount)
    const own = choices.filter((c) => !c.also).sort((a, b) => b.ev - a.ev), often = own.length > 1 ? 55 + Math.floor(luck(77) * 45) : 100; const mixes = own[1] && own[0].ev - own[1].ev < 0.4; own[0].share = mixes ? often : 100; if (mixes) own[1].share = 100 - often
    if (version === '5.39') for (const c of choices) c.share = null
    for (const c of choices) c.chosen = c === own[0]
    return { version, build: BUILD[version], mode: version, method: 'played', samples: 65536, ms: 180 + Math.round(luck(5) * 200), learned: true, bb: h.bb, evUnit: 'bb', type: own[0].type, amount: own[0].amount, ev: own[0].ev, choices, assumed: h.players.filter((p) => p.seat !== d.seat && !h.actions.slice(0, step).some((a) => a.seat === p.seat && a.type === 'fold')).map((p, i) => ({ seat: p.seat, percent: two(4 + luck(60 + i) * 60) })) }
  }
  judge(h, step) {
    const d = this.steps(h)[step], answer = this.think(h, step), taken = answer.choices.find((c) => c.type === d.type && c.amount === d.amount), best = answer.choices.reduce((a, b) => (b.ev > a.ev ? b : a)), loss = two(best.ev - taken.ev), noise = two(Math.hypot(best.se, taken.se)), pot = d.pot / h.bb
    const word = taken === best || loss <= 2 * noise || taken.share >= 25 ? 'best' : loss <= Math.max(0.1, 0.01 * pot) || taken.share >= 5 ? 'fine' : loss <= Math.max(0.5, 0.04 * pot) ? 'small' : loss <= Math.max(2, 0.12 * pot) ? 'mistake' : 'big'
    return { ...answer, step, seat: d.seat, position: d.position, street: d.street, cards: h.players.find((p) => p.seat === d.seat).cards, type: d.type, amount: d.amount, choices: answer.choices.map((c) => ({ ...c, chosen: c === taken })), word, loss, noise, sure: word === 'best' ? null : loss > 3 * noise ? 'sure' : loss > 2 * noise ? 'likely' : null, score: word === 'best' ? 100 : Math.round(100 * (1 - Math.min(1, loss / (1 + 0.25 * pot)))), best: { type: best.type, amount: best.amount } }
  }
  review(h, { seat = 'hero', version = '5.41', against = null } = {}) {
    const who = (s) => (seat === 'all' ? !!h.players.find((p) => p.seat === s).cards : s === h.hero), decisions = this.steps(h).filter((d) => who(d.seat)).map((d) => ({ ...this.judge(h, d.step), version }))
    h.review = { at: Date.now(), version, build: BUILD[version], seat, against, score: decisions.length ? Math.round(decisions.reduce((a, d) => a + d.score, 0) / decisions.length) : null, loss: two(decisions.reduce((a, d) => a + (['best', 'fine'].includes(d.word) ? 0 : d.loss), 0)), unit: 'bb', decisions }
    return h.review
  }

  // ---- calculations that take their time: one at a time, the others wait

  add(what, text, run) {
    const job = { id: 'job-' + hex(mixed(++this.number)), what, text, progress: 0, run }
    if (this.job) this.waiting.push(job); else this.job = job
    if (this.pace && !this.timer) this.timer = setInterval(() => (this.job ? this.work(0.1) : (clearInterval(this.timer), this.timer = null)), this.pace)
    this.owner.changed(); return { job: job.id }
  }
  over(ok, text) { const { id, what } = this.job; this.last = { id, what, ok, text }; this.job = this.waiting.shift() || null; this.changed() }
  work(part) { this.job.progress = Math.min(1, this.job.progress + part); if (this.job.progress >= 0.999) this.finish(); else this.owner.changed() }
  finish() { const { id, run } = this.job, text = run(id); this.over(true, text) }
  fail(text = 'The solver did not answer in time. Please try again.') { this.over(false, text) }

  // ---- the addresses

  answer(name, q, b) {
    if (this.refuse[name]) no('refused', this.refuse[name])
    switch (name) {
      case 'GET /api/library': { const tags = new Map(), number = (key) => Object.fromEntries([...new Set(this.hands.map((h) => h[key]))].map((v) => [v, this.hands.filter((h) => h[key] === v).length])); for (const h of this.hands) for (const t of h.tags) tags.set(t, (tags.get(t) || 0) + 1)
        return { counts: { hands: this.hands.length, reviewed: this.hands.filter((h) => h.review).length, star: this.hands.filter((h) => h.star).length, calculations: this.calculations.length, kind: number('kind'), origin: number('origin') }, tags: [...tags].map(([id, hands]) => ({ id, hands })), marks: this.marks, limits: { hands: 20000, calculations: 2000 } } }
      case 'GET /api/library/hands': { const list = this.wanted(q), offset = Number(q.get('offset')) || 0; return { total: list.length, hands: list.slice(offset, offset + (Number(q.get('limit')) || 50)).map((h) => this.summary(h)) } }
      case 'GET /api/library/hand': { const h = this.find(q.get('id')), { review, decisions, ...hand } = h; return { hand: { ...hand, title: h.title, marks: marksOf(h).map(([id]) => id) }, frames: this.frames(h), decisions: this.steps(h), review } }
      case 'POST /api/library/hand/keep': { const s = this.owner.find(b.session), hand = s.hands.find((h) => h.table === b.table && h.hand === b.hand) || no('no-hand', 'This hand is not there any more. Choose another one.'), had = this.hands.length, id = this.keep({ hand: { ...hand, session: s.id }, decisions: s.decisions.filter((d) => d.table === b.table && d.hand === b.hand), config: s.config }); if (this.hands.length > had) this.changed(); return { id } }
      case 'POST /api/library/hand/change': { const h = this.find(b.id); for (const k of ['title', 'note', 'tags', 'star', 'hero']) if (b[k] !== undefined) h[k] = b[k]; this.changed(); return {} }
      case 'POST /api/library/hand/delete': { const had = this.hands.length; this.hands = this.hands.filter((h) => !b.ids.includes(h.id)); this.changed(); return { deleted: had - this.hands.length } }
      case 'POST /api/library/import': return this.read(b.text)
      case 'POST /api/library/review': { const list = b.ids.map((id) => this.find(id)); return this.add('review', 'Reviewing ' + (list.length === 1 ? this.title(list[0]) : plural(list.length, 'hand')), () => { for (const h of list) this.review(h, b); return plural(list.length, 'hand') + (list.length === 1 ? ' was' : ' were') + ' reviewed.' }) }
      case 'POST /api/library/compare': { const h = this.find(b.id); this.think(h, b.step); return this.add('compare', 'Comparing three versions of the solver', (id) => { this.results.set(id, { id, what: 'compare', title: null, at: Date.now(), kept: false, hand: h.id, step: b.step, bb: h.bb, answers: VERSIONS.slice().reverse().map((v) => this.think(h, b.step, v)) }); return 'The versions were compared.' }) }
      case 'POST /api/library/answer': { const h = this.hands.find((x) => x.actions.length >= b.spot.actions.length && x.dealer === b.spot.dealer && x.players.every((p) => b.spot.stacks[p.seat] === p.before) && b.spot.actions.every((a, i) => a.type === x.actions[i].type)) || no('bad-situation', 'There is no situation to look at.'), a = this.think(h, b.spot.actions.length, b.version, [].concat(b.also || [])), id = 'calc-' + hex(mixed(++this.number)); this.results.set(id, { id, what: 'answer', title: null, at: Date.now(), kept: false, hand: h.id, step: b.spot.actions.length, bb: h.bb, answers: [a] }); return { calculation: id, answer: a } }
      case 'GET /api/library/calculations': return { calculations: this.calculations.map(({ answers, ...c }) => ({ ...c, versions: answers.map((a) => a.version) })) }
      case 'GET /api/library/calculation': return this.calculations.find((c) => c.id === q.get('id')) || this.results.get(q.get('id')) || no('no-calculation', 'This calculation is not there any more.')
      case 'POST /api/library/calculation/keep': { const c = this.results.get(b.id) || no('no-calculation', 'This calculation is not there any more.'); this.calculations.unshift({ ...c, title: b.title, kept: true }); this.changed(); return { id: c.id } }
      case 'POST /api/library/calculation/delete': this.calculations = this.calculations.filter((c) => c.id !== b.id); this.changed(); return {}
      case 'POST /api/library/job/cancel': if (this.job?.id === b.id) this.over(false, 'The calculation was cancelled.'); else this.waiting = this.waiting.filter((j) => j.id !== b.id); return {}
    }
    return null
  }
  /** Text in: every line "hand" is one, "same" is one that is there already, everything else cannot be read. */
  read(text) {
    const ids = [], skipped = []; let same = 0
    const fresh = this.played({ mode: 'cash', seats: 6, tables: 1, seed: 900 + this.number }, text.split('\n').filter((x) => x.trim() === 'hand').length)
    text.split('\n').forEach((line, i) => { const word = line.trim(); if (word === 'hand') { const one = fresh.shift(), hero = one.hand.players[0].seat; ids.push(this.keep(one, { origin: 'import', hero, playedAt: Date.now() - 4e8 - i * 1000 })) } else if (word === 'same') same++; else if (word) skipped.push({ line: i + 1, reason: 'This is not the beginning of a hand.' }) })
    if (ids.length) this.changed()
    return { added: ids.length, same, skipped, ids }
  }
  /** The file: what is in it does not matter to the page, only which hands were asked for. */
  file(q) { const ids = (q.get('ids') || '').split(',').filter(Boolean), list = ids.length ? this.hands.filter((h) => ids.includes(h.id)) : this.wanted(q), form = q.get('form'); return { name: 'EightMax-hands.' + (form === 'text' ? 'txt' : form), type: { json: 'application/json', csv: 'text/csv; charset=utf-8', text: 'text/plain; charset=utf-8' }[form], body: list.map((h) => h.id).join('\n') } }
}

module.exports = { Library, marksOf }
