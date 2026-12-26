'use strict'
// The study library of the stand-in for the app (fixture.js): the addresses of docs/design-6.14.md 3.4. The hands were played by the stand-in
// itself, so every one of them could have happened; what the solver says about them is invented. A calculation goes on only when a test says so:
// work(0.5) moves it on, finish() ends it, fail(text) breaks it. slow: a calculation that is cancelled takes its time to end. With pace (milliseconds) it goes on by itself, for a look by hand.
const { UserError } = require('../../app/service/errors.js'), { PAIRS: COMBOS, drawn, play, strategyOf, chartSpot, chartOptions } = require('./library-spots.js'), { Training } = require('./library-training.js')
const { untold, STYLES, LATE } = require('../../app/service/library/spot.js'), { RAISES } = require('../../app/service/library/text.js'), { filledIn } = require('../../app/service/library/hands.js')      // what the app says about a hand from a text

const STREETS = ['preflop', 'flop', 'turn', 'river'], VERSIONS = ['5.41', '5.40', '5.39'], BUILD = { '5.41': 'b41c0de5a1e77001', '5.40': '4c1d0e7fa2b98356', '5.39': '9e1dfa7fa1cbd35c' }
const hex = (n) => (n >>> 0).toString(16).padStart(8, '0'), mixed = (n) => Math.imul(n ^ (n >>> 15), 0x9e3779b1) >>> 0, two = (x) => Math.round(x * 100) / 100
const unknown = (h) => untold({ unknown: h.origin !== 'import' ? [] : h.kind === 'cash' ? h.rules.rakePercent === null ? ['rake'] : [] : h.rules.prizes ? [] : ['prizes'] }), small = (text) => text[0].toLowerCase() + text.slice(1), plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's'), no = (code, text) => { throw new UserError(code, text) }

// ---- hands and ranges: a small reader and writer of its own, for the usual texts (the real one is app/service/library/ranges.js)

const RANKS = '23456789TJQKA', PAIRS = [], KINDS = Array.from({ length: 169 }, () => []); for (let x = 1; x < 52; x++) for (let y = 0; y < x; y++) { const a = Math.max(x >> 2, y >> 2), b = Math.min(x >> 2, y >> 2); KINDS[a === b || (x & 3) === (y & 3) ? a * 13 + b : b * 13 + a].push(PAIRS.length); PAIRS.push([x, y]) }
const kindName = (h) => { const a = Math.floor(h / 13), b = h % 13; return RANKS[Math.max(a, b)] + RANKS[Math.min(a, b)] + (a === b ? '' : a > b ? 's' : 'o') }, cardOf = (t) => RANKS.indexOf(t[0].toUpperCase()) * 4 + 'cdhs'.indexOf(t[1].toLowerCase()), numberOf = (h, l, s) => (h === l || s === 's' ? h * 13 + l : l * 13 + h), cut = (x) => Math.round(x * 1000) / 1000
/** Text -> { weights, classes, text, hands, percent } */
function readRange(text) {
  const weights = Array(1326).fill(0), bad = (piece, why) => no('bad-range', '"' + piece + '" ' + why), of = (c) => RANKS.indexOf(c.toUpperCase())
  for (const [i, piece] of text.split(/[\s,;]+/).filter(Boolean).entries()) {
    const [what, given] = piece.split(':'), weight = given === undefined ? 1 : parseFloat(given) / (given.endsWith('%') ? 100 : 1), at = '(piece ' + (i + 1) + ') '; let combos
    if (!(weight >= 0 && weight <= 1)) bad(piece, at + 'has a wrong weight. Write a number from 0 to 1 behind the colon, like AKs:0.5, or a percentage, like AKs:50%.')
    const two = /^([2-9tjqka][cdhs])([2-9tjqka][cdhs])$/i.exec(what), part = /^(\d+)%$/.exec(what), one = /^([2-9tjqka])([2-9tjqka])([so]?)(\+|-([2-9tjqka])([2-9tjqka])[so]?)?$/i.exec(what)
    if (what === 'random') combos = PAIRS.map((_, c) => c)
    else if (part) combos = Array.from({ length: 169 }, (_, h) => h).sort((a, b) => Math.floor(b / 13) + b % 13 + (b % 14 ? 0 : 9) - Math.floor(a / 13) - a % 13 - (a % 14 ? 0 : 9)).flatMap((h) => KINDS[h]).slice(0, Math.round(part[1] * 13.26))
    else if (two) { const [x, y] = [cardOf(two[1]), cardOf(two[2])].sort((a, b) => b - a); combos = [x * (x - 1) / 2 + y] } else if (one) {
      const high = Math.max(of(one[1]), of(one[2])), low = Math.min(of(one[1]), of(one[2])), end = one[5] ? Math.min(of(one[5]), of(one[6])) : low, list = []; if (high === low) for (let r = one[4] === '+' ? 12 : high; r >= end; r--) list.push([r, r]); else for (let l = one[4] === '+' ? high - 1 : low; l >= end; l--) list.push([high, l])
      combos = list.flatMap(([h, l]) => (h === l ? [''] : one[3] ? [one[3].toLowerCase()] : ['s', 'o']).flatMap((s) => KINDS[numberOf(h, l, s || 's')]))
    } else bad(piece, at + 'is no hand. Write hands like QQ+, AKs, AJo+, A5s-A2s, 76s-54s, AhKd or 30%, with commas between them.')
    for (const c of combos) weights[c] = cut(weight)
  }
  const hands = weights.reduce((a, b) => a + b, 0); return { weights, classes: KINDS.map((list) => cut(list.reduce((n, c) => n + weights[c], 0) / list.length)), text: writeRange(weights), hands: cut(hands), percent: Math.round(hands / 13.26 * 10) / 10 }
}
function writeRange(weights) {
  const out = [], single = [], add = (what, w) => { if (w) out.push(what + (w === 1 ? '' : ':' + w)) }, of = KINDS.map((list) => { if (list.every((c) => weights[c] === weights[list[0]])) return weights[list[0]]; for (const c of list) if (weights[c]) single.push([PAIRS[c].map((x) => RANKS[x >> 2] + 'cdhs'[x & 3]).join(''), weights[c]]); return 0 })
  if (of[0] && of.every((w) => w === of[0])) return '100%' + (of[0] === 1 ? '' : ':' + of[0])
  const runs = (line) => { for (let i = 0, j; i < line.length; i = j) { for (j = i + 1; j < line.length && of[line[j]] === of[line[i]];) j++; const [a, b] = [kindName(line[i]), kindName(line[j - 1])]; add(j === i + 1 ? a : i ? a + '-' + b : b + '+', of[line[i]]) } }
  runs(Array.from({ length: 13 }, (_, i) => (12 - i) * 14)); for (const s of ['s', 'o']) for (let h = 12; h > 0; h--) runs(Array.from({ length: h }, (_, i) => numberOf(h, h - 1 - i, s)))
  for (const [what, w] of single) add(what, w); return out.join(', ')
}
const EXAMPLES = [['All pairs', '22+'], ['A careful first raise', '88+, ATs+, KQs, AJo+, KQo'], ['Strong hands and some bluffs', 'JJ+, AQs+, AKo, A5s-A2s:0.5, 76s:0.25']].map(([name, text], i) => { const r = readRange(text); return { id: 'ready-' + (i + 1), name, text: r.text, percent: r.percent, ready: true } })

/** What a hand is found by. Only the simple marks: [id, name, group] */
function marksOf(h) {
  const hero = h.players.find((p) => p.seat === h.hero), raises = h.actions.filter((a) => a.street === 'preflop' && a.type === 'raise').length, last = STREETS[Math.max(0, h.board.length - 2)], won = hero && hero.stack > hero.before
  return [hero && ['position:' + hero.position, hero.position, 'Position'], ['pot:' + raises, ['Limped pot', 'Single raised pot', '3-bet pot', '4-bet pot'][Math.min(3, raises)], 'Kind of pot'], ['street:' + last, 'Ended ' + { preflop: 'before the flop', flop: 'on the flop', turn: 'on the turn', river: 'on the river' }[last], 'Last street'],
    h.showdown && ['showdown', 'Showdown', 'End of the hand'], hero && ['result:' + (won ? 'won' : 'lost'), won ? 'Won' : 'Lost', 'End of the hand']].filter(Boolean)
}

class Library {
  /** played(options): hands with their decisions as a session of the stand-in has them; frames: the replay of a hand; shown: a decision in the form of the state. */
  constructor(owner, { played, frames, shown }) { Object.assign(this, { owner, played, framesOf: frames, shown }); this.training = new Training(this); this.clear() }

  clear() { clearInterval(this.timer); Object.assign(this, { hands: [], calculations: [], results: new Map(), broken: new Map(), rev: 1, number: 0, job: null, waiting: [], last: null, problem: null, pace: 0, refuse: {}, prize: false, unclear: null, missing: null, slow: false, ranges: [] }); this.training.clear() }
  changed() { this.rev++; this.owner.changed() }
  get marks() { const all = new Map(); for (const h of this.hands) for (const [id, name, group] of marksOf(h)) { const m = all.get(id) || { id, name, group, hands: 0 }; m.hands++; all.set(id, m) } return [...all.values()].sort((a, b) => a.group.localeCompare(b.group) || b.hands - a.hands) }
  view() { const { job, last } = this; return { hands: this.hands.length, calculations: this.calculations.length, rev: this.rev, job: job && { id: job.id, what: job.what, text: job.text, progress: job.progress, cancel: !job.ending, waiting: this.waiting.length }, last, problem: this.problem } }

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
      this.keep({ ...one, decisions: [] }, { playedAt, origin: 'import', hero, table: null, rules: { rakePercent: null, rakeCapBB: null, prizes: null, others: null }, players: h.players.map((p, k) => ({ ...p, cards: open(p) ? p.cards : null, name: 'player' + (k + 1) })) })
    }
    this.rev++
  }
  find(id) { return this.hands.find((h) => h.id === id) || no('no-hand', 'This hand is not in the library any more.') }
  title(h) { return h.title || (h.table ? 'Table ' + h.table + ', hand ' : 'Hand ') + h.hand }
  lossOf(h) { return h.review ? h.review.worst?.loss ?? 0 : null }
  summary(h) {
    const p = h.players.find((x) => x.seat === h.hero)
    return { id: h.id, title: h.title, playedAt: h.playedAt, origin: h.origin, kind: h.kind, hero: p ? { seat: p.seat, position: p.position, cards: p.cards, resultBB: h.unfinished ? null : two((p.stack - p.before) / h.bb) } : null, players: h.players.length, potBB: two(h.pot / h.bb), board: h.board, marks: marksOf(h).map(([id]) => id), tags: h.tags, star: h.star, loss: this.lossOf(h), text: h.text }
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
      return { step, seat: a.seat, position: a.position, street: a.street, type: a.type, amount: a.amount, paid: a.paid, allIn: a.allIn, pot: f.pot, toCall: Math.min(top - bet, s.stack), currentBet: top, bet, stack: s.stack, players: f.seats.filter((x) => !x.out && !x.folded).length, legal: h.legal?.[step] || { canCheck: top === bet, callAmount: Math.min(top - bet, s.stack), canRaise: all > top, minRaiseTo: Math.min(all, Math.max(2 * top, top + h.bb)), maxRaiseTo: all } }
    })
  }

  // ---- what the solver says, invented but always the same for the same question. The forms are those of app/service/library/study.js.

  /** An answer: values in big blinds or percent of the prizes, shares in percent, the choices from fold to all-in. noise: how far the difference to the best choice can be wrong by chance. */
  think(h, step, version = '5.41', also = [], taken = null, given = null) {
    const d = this.steps(h)[step] || no('no-step', 'This hand has no such step.'), { legal } = d, luck = (k) => mixed(parseInt(h.id, 16) + step * 131 + VERSIONS.indexOf(version) * 17 + k) % 1000 / 1000, player = h.players.find((p) => p.seat === d.seat), tenth = (x) => Math.round(x * 10) / 10
    if (!player.cards) no('needs-cards', 'The cards of ' + d.position + ' are missing. Choose two cards.')
    for (const x of also) if (x > 1 && !(legal.canRaise && x >= legal.minRaiseTo && x <= legal.maxRaiseTo)) no('bad-size', d.position + ' cannot raise to ' + x / h.bb + ' BB here. Possible is ' + legal.minRaiseTo / h.bb + ' to ' + legal.maxRaiseTo / h.bb + ' BB.')
    const pot = d.pot / h.bb, part = this.prize ? 0.1 : 1, sizes = !legal.canRaise ? [] : [...new Set((version === '5.41' ? [0.25, 0.33, 0.5, 0.66, 0.75, 1, 1.25, 1.5, 2] : version === '5.40' ? [0.5, 1] : [0.66]).map((x) => Math.round((d.toCall + x * (d.pot + d.toCall)) / 10) * 10 + (legal.canCheck ? 0 : d.toCall)).filter((x) => x >= legal.minRaiseTo && x < legal.maxRaiseTo * 0.9)), legal.maxRaiseTo]
    const extra = [...new Set(also)].filter((x) => x > 1 && !sizes.includes(x)), worth = (x, k) => two((luck(k) - (x > 0 ? 0.35 + Math.abs(Math.log(x / (d.pot + d.toCall + 1))) * 0.12 : 0.4)) * (1 + pot / 3) * part)
    const choices = [...(legal.canCheck ? [['check', 0]] : [['fold', 0], ['call', 0]]), ...sizes.map((x) => ['raise', x]), ...extra.map((x) => ['raise', x, true])].map(([type, amount, own], k) => ({ type, amount, ev: type === 'fold' ? 0 : worth(amount, k + 1), noise: two((0.02 + luck(k + 40) * pot / 80) * part), share: 0, learned: version === '5.41' ? tenth(luck(k + 90) * 30) : null, ...(own ? { also: true } : {}) })).sort((x, y) => (x.type === 'raise') - (y.type === 'raise') || x.amount - y.amount)
    const best = choices.reduce((x, y) => (y.ev > x.ev ? y : x)), own = choices.filter((c) => !c.also).sort((x, y) => y.ev - x.ev), often = own[1] && own[0].ev - own[1].ev < 0.4 * part ? 55 + Math.floor(luck(77) * 45) : 100; own[0].share = often; if (own[1]) own[1].share = 100 - often
    best.best = true; best.noise = 0; own[0].main = true; if (version === '5.39') for (const c of choices) c.share = null
    if (taken) { const mine = choices.find((c) => c.type === taken.type && (c.type !== 'raise' || c.amount === taken.amount)); if (mine) mine.chosen = true }
    for (const c of choices) c.chosen = taken ? c.chosen === true : c.main === true      // without a hand it is what the solver does
    return { version, build: BUILD[version], mode: version, method: 'played', samples: 65536, gap: 0, learned: version === '5.41' ? luck(6) > 0.1 : version === '5.40', unknown: 0.05, evUnit: this.prize ? 'prize' : 'bb', ms: 180 + Math.round(luck(5) * 200), bb: h.bb, type: own[0].type, amount: own[0].amount, ev: own[0].ev, adapted: [], choices,
      assumed: h.players.filter((p) => p.seat !== d.seat && !h.actions.slice(0, step).some((x) => x.seat === p.seat && x.type === 'fold')).map((p, i) => ({ seat: p.seat, position: p.position, percent: given?.ranges?.[p.seat] ? readRange(given.ranges[p.seat]).percent : tenth(4 + luck(60 + i) * 60) })) }
  }
  /** A decision with its judgement (design 3.5). */
  judge(h, step, version = '5.41') {
    const d = this.steps(h)[step], taken = { type: d.type, amount: d.type === 'raise' ? d.amount : 0 }, { choices, assumed, type, amount, ...rest } = this.think(h, step, version, d.type === 'raise' ? [d.amount] : [], taken), own = choices.find((c) => c.chosen), best = choices.find((c) => c.best), loss = two(best.ev - own.ev), chips = this.prize ? loss * 10 : loss, pot = d.pot / h.bb
    const near = chips <= Math.max(0.5, 0.04 * pot), word = own === best || loss <= 2 * own.noise || (near && own.share >= 25) ? 'best' : chips <= Math.max(0.1, 0.01 * pot) || (near && own.share >= 5) ? 'fine' : near ? 'small' : chips <= Math.max(2, 0.12 * pot) ? 'mistake' : 'big', sure = word === 'best' ? null : loss > 3 * own.noise ? 'sure' : 'likely'
    const words = word === 'best' ? 'Good: no other choice is clearly worth more.' : { fine: 'Fine', small: 'Small mistake', mistake: 'Mistake', big: 'Big mistake' }[word] + ': another choice is worth about ' + (this.prize ? loss.toFixed(2) + ' % of the prizes' : loss.toFixed(1) + ' BB') + ' more. ' + { sure: 'The calculation is clear about this, as long as the others play as it assumes.', likely: 'This is likely, but not certain.' }[sure]
    return { step, seat: d.seat, position: d.position, street: d.street, pot: d.pot, toCall: d.toCall, ...taken, word, sure, loss, noise: own.noise, lossBB: chips, lossPot: two(chips / pot), score: word === 'best' ? 100 : Math.round(1000 * (1 - Math.min(1, chips / (1 + 0.25 * pot)))) / 10, share: own.share, words, ev: own.ev, best: { type: best.type, amount: best.amount, ev: best.ev }, main: { type, amount }, choices, assumed: assumed.map((x) => ({ ...x, likely: x.percent > 50 ? [] : ['AA', 'KK', 'AKs', 'QQ', 'AQs'].slice(0, 2 + x.seat % 3), cells: Array.from({ length: 169 }, (_, c) => (c % 14 === 0 || c % 13 + Math.floor(c / 13) > 24 - x.percent / 4 ? 100 - c % 7 * 10 : 0)) })), ...rest, ...(version === '5.41' && !unknown(h).length ? {} : { notes: [...unknown(h), ...(version === '5.41' ? [] : ['What the others can hold here comes from solver 5.41.'])] }) }
  }
  review(h, { seat = 'hero', version = '5.41', against = null } = {}) {
    const all = seat === 'all', who = seat === 'hero' ? h.hero : seat; if (!all && !h.players.find((p) => p.seat === who)?.cards) no('no-hero', 'This hand does not say which player you were. Choose a player first.')
    const decisions = this.steps(h).filter((d) => (all ? h.players.find((p) => p.seat === d.seat).cards : d.seat === who)).map((d) => (this.unclear === d.step ? { step: d.step, seat: d.seat, position: d.position, street: d.street, type: d.type, amount: d.amount, word: null, words: 'The solver found no result for this situation.' } : this.judge(h, d.step, version)))
    const good = decisions.filter((d) => d.word), worst = good.reduce((a, d) => (d.word !== 'best' && (!a || d.lossBB > a.lossBB) ? d : a), null), total = (list) => ({ score: Math.round(list.reduce((a, d) => a + d.score, 0) / list.length * 10) / 10, loss: two(list.reduce((a, d) => a + d.lossBB, 0)), count: Object.fromEntries(['best', 'fine', 'small', 'mistake', 'big'].map((w) => [w, list.filter((d) => d.word === w).length])) })
    h.review = { version, build: BUILD[version], at: Date.now(), seat: all ? 'all' : who, against, unit: this.prize ? 'prize' : 'bb', judged: good.length, ...total(good), worst: worst && { step: worst.step, word: worst.word, loss: worst.lossBB }, unclear: decisions.length - good.length, streets: Object.fromEntries(STREETS.map((s) => [s, good.filter((d) => d.street === s)]).filter(([, l]) => l.length).map(([s, l]) => [s, { judged: l.length, ...total(l) }])), decisions }
    const notes = [...unknown(h), ...(Object.values(against || {}).some((x) => !Object.hasOwn(STYLES, x)) ? ['The hands you gave were counted at every decision, whatever the player did before.'] : [])]; if (notes.length) h.review.notes = notes
    return h.review
  }
  /** Where a decision is, as the service describes it with every calculation. */
  here(h, step) { const d = this.steps(h)[step]; return { words: { preflop: 'Before the flop', flop: 'Flop', turn: 'Turn', river: 'River' }[d.street] + drawn(h.board.slice(0, { preflop: 0, flop: 3, turn: 4, river: 5 }[d.street])) + ': ' + d.position + ' has to act, pot ' + (d.pot / h.bb).toFixed(1) + ' BB', status: 'betting', missing: 0, street: d.street, actor: d.seat, position: d.position, bb: h.bb, pot: d.pot, toCall: d.toCall, legal: d.legal, cards: h.players.find((p) => p.seat === d.seat).cards } }
  /** The versions side by side: a row for each bet that was made, that a version likes, or that an older one knows. */
  compare(h, step) {
    const d = this.steps(h)[step], taken = { type: d.type, amount: d.type === 'raise' ? d.amount : 0 }, bets = (a) => a.choices.filter((c) => c.type === 'raise' && (a.version !== '5.41' || c.share > 0 || c.best || c.amount === taken.amount)).map((c) => c.amount), sizes = [...new Set([...VERSIONS.flatMap((v) => bets(this.think(h, step, v))), ...(taken.amount ? [taken.amount] : [])])].sort((a, b) => a - b)
    const columns = VERSIONS.filter((v) => v !== this.missing).map((v) => this.think(h, step, v, sizes)), rows = [...(d.legal.canCheck ? [['check', 0]] : [['fold', 0], ['call', 0]]), ...sizes.map((x) => ['raise', x])].map(([type, amount]) => ({ type, amount, cells: Object.fromEntries(columns.map((c) => { const x = c.choices.find((y) => y.type === type && y.amount === amount); return [c.version, x ? { ev: x.ev, evBB: x.ev, noise: x.noise, share: x.share, ...(x.also ? { also: true } : {}), ...(x.best ? { best: true } : {}), ...(x.main ? { main: true } : {}) } : null] })), difference: {}, ...(type === taken.type && amount === taken.amount ? { chosen: true } : {}) }))
    const judged = columns.filter((c) => c.version !== '5.39').map((c) => { const { word, sure, loss, noise, score, words } = this.judge(h, step, c.version); return { by: c.version, word, sure, loss, noise, score, evUnit: c.evUnit, words } })
    return { here: this.here(h, step), taken, versions: columns.map((c) => c.version).reverse(), answers: columns.map((c) => ({ ...c, notes: c.version === '5.39' ? ['5.39 does not know what has happened in the hand. It sees only cards, chips and the pot.'] : [] })).reverse(), rows, views: [], judged,
      says: ['5.41 and 5.40 do the same: the solver calls most often (5.41: 72 of 100 times).', 'By the numbers of 5.41, what 5.39 does is worth about 0.4 BB less than its best choice.'], failed: this.missing ? [{ version: this.missing, text: 'The solver found no result for this situation.' }] : [] }
  }
  /** What was calculated, with everything that stands beside it: { id, what, title, words, at, versions, build, ask, … }. For a while it can be kept. */
  result(what, ask, more) { const id = hex(mixed(++this.number * 31)), record = { id, what, title: { answer: 'One decision', compare: 'Solver versions side by side', node: 'Strategy for all hands', chart: 'Chart before the flop' }[what], words: more.here?.words ?? '', at: Date.now(), versions: ['5.41'], build: BUILD['5.41'], ask, ...more }; this.results.set(id, record); return record }
  /** One decision of a hand, and the versions side by side, as they are kept. */
  decision(h, step, version = '5.41', also = [], given = null) { const from = { hand: h.id, step }; return this.result('answer', { effort: 3, also, ...from }, { versions: [version], ...from, counted: h.rules, bb: h.bb, here: this.here(h, step), answers: [this.think(h, step, version, also, null, given)], notes: unknown(h) }) }
  comparison(h, step) { const from = { hand: h.id, step }; return this.result('compare', from, { ...from, counted: h.rules, bb: h.bb, ...this.compare(h, step) }) }

  // ---- places in a hand: charts and the strategy for all hands (library-spots.js)

  /** The place of a request: { spot }, or { id, step } for a decision of a hand; then the fields of spot take the place of those of the hand. */
  place({ spot, id, step }) {
    if (!id) return play(spot); const h = this.find(id), d = this.steps(h)[step] || no('no-step', 'This hand has no such step.'), own = h.players.find((p) => p.seat === d.seat).cards, name = (c) => '23456789TJQKA'[c >> 2] + 'cdhs'[c & 3], stacks = Array(8).fill(0); for (const p of h.players) stacks[p.seat] = p.before
    return play({ kind: h.kind, sb: h.sb, bb: h.bb, ante: h.ante, anteType: h.anteType, dealer: h.dealer, stacks, hero: d.seat, cards: own ? own.map(name).join('') : null, board: h.board.slice(0, { preflop: 0, flop: 3, turn: 4, river: 5 }[d.street]).map(name).join(''), actions: h.actions.slice(0, step), ...spot })
  }
  node(b) {
    const at = this.place(b), { here, spot } = at, version = b.version || '5.41', two = here.players.filter((p) => !p.folded).length === 2, solved = !!b.solved && here.street === 'river' && two && version === '5.41', given = {}, notes = untold(spot); if (here.status !== 'betting') no(here.missing ? 'needs-board' : 'hand-over', here.words)
    for (const [seat, text] of Object.entries(spot.ranges)) { const p = here.players.find((x) => x.seat === Number(seat)); if (p.seat === here.actor) no('own-range', 'You gave hands to ' + p.position + ', who has to act here. That is possible only for the other players.'); if (p.folded) no('folded', p.position + ' has folded. Take the hands of this player out.'); given[seat] = readRange(text).weights }
    if (version === '5.40') notes.push('What the players can hold comes from solver 5.41.'); const strategy = strategyOf(at, { version, solved, values: !!b.values && here.street === 'preflop' && version === '5.41', given, build: BUILD[version] }); if (strategy.unlearned) notes.push(strategy.unlearned + ' hands that ' + here.position + ' can hold here were never learned.')
    return this.result('node', { solved, values: !!b.values, ...(b.id ? { hand: b.id, step: b.step } : {}) }, { versions: [version], bb: spot.bb, spot, here, strategy, notes })
  }
  chart(q) {
    const at = chartSpot(q), { spot, here } = at, version = q.version || '5.41', push = /(^|, )push$/.test(q.facing), said = here.history.filter((a) => a.type !== 'fold').map((a) => a.words).join(', '), words = here.position + ': ' + (said || 'everybody before has folded') + (push ? ', only all-in or fold' : '') + ' (' + q.players + ' players, ' + Number(q.depthBB) + ' BB)'
    let strategy = strategyOf(at, { version, build: BUILD[version] }), notes = [...untold(spot), ...(version === '5.40' ? ['What the players can hold comes from solver 5.41.'] : version === '5.39' ? ['5.39 does not know what has happened in the hand. It sees only cards, chips and the pot.'] : [])]; const { prizes, others, ...form } = q
    if (version === '5.39') strategy = { ...strategy, method: 'played', ranges: null, players: [] }; else if (strategy.unlearned) { const played = strategy.shares[0].flatMap((x, h) => (x < 0 ? [h] : [])); strategy = { ...strategy, unlearned: 0, played, shares: strategy.shares.map((r, k) => r.map((x) => (x < 0 ? (k ? 0 : 1000) : x))) }; notes.push(played.length + ' starting hands were never learned by 5.41 in this situation. For them the best move was found by playing the hand out, which is less certain.') }
    return this.result('chart', { ...form, players: Number(q.players), depthBB: Number(q.depthBB), version, ...(spot.prizes ? { prizes: spot.prizes, others: spot.others } : {}) }, { versions: [version], bb: spot.bb, spot, here, strategy, notes, words })
  }
  /** One hand at a place that was built step by step, every choice with its value. */
  single(b) {
    const at = play(b.spot), { spot, here } = at, two = spot.cards?.match(/../g).map((c) => '23456789TJQKA'.indexOf(c[0]) * 4 + 'cdhs'.indexOf(c[1])).sort((x, y) => y - x) || no('needs-cards', 'The cards of ' + here.position + ' are missing. Choose two cards.'), i = here.street === 'preflop' ? COMBOS.find(([x, y]) => x === two[0] && y === two[1])[2] : two[0] * (two[0] - 1) / 2 + two[1]
    const s = strategyOf(at, { version: b.version, values: true }), list = s.choices.map((c, k) => ({ type: c.type, amount: c.amount, ev: s.values[k][i] ?? 0, noise: 0.08, share: Math.max(0, s.shares[k][i]) / 10, learned: null })), best = list.reduce((x, y) => (y.ev > x.ev ? y : x)), main = list.reduce((x, y) => (y.share > x.share ? y : x)); best.best = true; best.noise = 0; main.main = main.chosen = true
    return this.result('answer', { effort: b.effort, also: [] }, { versions: [b.version], bb: spot.bb, spot, here, answers: [{ version: b.version, build: BUILD[b.version], mode: b.version, method: 'played', samples: 65536, gap: 0, learned: true, unknown: 0, evUnit: 'bb', ms: 260, bb: spot.bb, type: main.type, amount: main.amount, ev: main.ev, adapted: [], choices: list, assumed: s.players.filter((p) => p.seat !== here.actor).map((p) => ({ ...p, likely: ['AA', 'KK'], cells: Array(169).fill(50) })) }], notes: [] })
  }

  // ---- calculations that take their time: one at a time, the others wait

  add(what, text, run) {
    const job = { id: 'job-' + hex(mixed(++this.number)), what, title: text, text, progress: 0, run }
    if (this.job) this.waiting.push(job); else this.job = job
    if (this.pace && !this.timer) this.timer = setInterval(() => (this.job ? this.work(0.1) : (clearInterval(this.timer), this.timer = null)), this.pace)
    this.owner.changed(); return { job: job.id }
  }
  over(ok, text, cancelled = false) { const { id, what } = this.job; if (!ok) this.broken.set(id, [cancelled ? 'cancelled' : 'job-failed', cancelled ? 'This calculation was cancelled.' : text]); this.last = { id, what, ok, text, ...(cancelled && { cancelled }) }; this.job = this.waiting.shift() || null; this.changed() }
  work(part) { this.job.progress = Math.min(1, this.job.progress + part); if (this.job.progress >= 0.999) this.finish(); else this.owner.changed() }
  finish() { const { id, run, title } = this.job; run(id); this.over(true, 'Finished: ' + small(title) + '.') }
  fail(text = 'The solver did not answer in time. Please try again.') { this.over(false, text) }

  // ---- the addresses

  answer(name, q, b) {
    if (this.refuse[name]) no('refused', this.refuse[name]); if (/library\/(scenario|training|progress)/.test(name)) return this.training.answer(name, q, b) ?? null
    switch (name) {
      case 'GET /api/library': { const tags = new Map(), number = (key) => Object.fromEntries([...new Set(this.hands.map((h) => h[key]))].map((v) => [v, this.hands.filter((h) => h[key] === v).length])); for (const h of this.hands) for (const t of h.tags) tags.set(t, (tags.get(t) || 0) + 1)
        return { counts: { hands: this.hands.length, reviewed: this.hands.filter((h) => h.review).length, star: this.hands.filter((h) => h.star).length, calculations: this.calculations.length, kind: number('kind'), origin: number('origin') }, tags: [...tags].map(([id, hands]) => ({ id, hands })), marks: this.marks, limits: { hands: 20000, calculations: 2000 } } }
      case 'GET /api/library/hands': { const list = this.wanted(q), offset = Number(q.get('offset')) || 0; return { total: list.length, hands: list.slice(offset, offset + (Number(q.get('limit')) || 50)).map((h) => this.summary(h)) } }
      case 'GET /api/library/hand': { const h = this.find(q.get('id')), { review, decisions, ...hand } = h; return { hand: { ...hand, title: h.title, marks: marksOf(h).map(([id]) => id) }, frames: this.frames(h), decisions: this.steps(h), review, ...(h.unsure || h.posts ? { notes: [...(h.unsure ? [RAISES] : []), ...(h.posts ? [LATE] : [])] } : {}) } }
      case 'POST /api/library/hand/keep': { const s = this.owner.find(b.session), hand = s.hands.find((h) => h.table === b.table && h.hand === b.hand) || no('no-hand', 'This hand is not there any more. Choose another one.'), had = this.hands.length, id = this.keep({ hand: { ...hand, session: s.id }, decisions: s.decisions.filter((d) => d.table === b.table && d.hand === b.hand), config: s.config }); const same = this.hands.length === had; if (!same) this.changed(); return { id, same } }
      case 'POST /api/library/hand/change': { const h = this.find(b.id), rules = b.rules ? filledIn(b.rules, h) : h.rules, had = h.review; for (const k of ['title', 'note', 'tags', 'star', 'hero']) if (b[k] !== undefined) h[k] = b[k]; if (JSON.stringify(rules) !== JSON.stringify(h.rules)) Object.assign(h, { rules, review: null }); this.changed(); return { ...(b.rules && { rules: h.rules }), ...(had && !h.review && { dropped: true }) } }
      case 'POST /api/library/hand/delete': { const had = this.hands.length; this.hands = this.hands.filter((h) => !b.ids.includes(h.id)); this.changed(); return { deleted: had - this.hands.length } }
      case 'POST /api/library/import': return this.read(b.text)
      case 'POST /api/library/review': {
        const list = b.ids.map((id) => this.find(id)), done = [], skipped = [], one = (h) => { try { const r = this.review(h, b); done.push({ id: h.id, score: r.score, loss: r.loss, worst: r.worst }) } catch (e) { if (list.length === 1) throw e; skipped.push({ id: h.id, reason: e.message }) } }
        return this.add('review', list.length === 1 ? 'Reviewing a hand' : 'Reviewing ' + plural(list.length, 'hand'), (id) => { for (const h of list) one(h); this.results.set(id, { what: 'review', words: plural(done.length, 'hand') + ' reviewed' + (skipped.length ? ', ' + skipped.length + ' left out' : '') + '.', at: Date.now(), versions: [b.version || '5.41'], ask: b, hands: done, skipped }) })
      }
      case 'POST /api/library/compare': { const h = this.find(b.id); this.think(h, b.step); return this.add('compare', 'Comparing the versions of the solver', (id) => this.results.set(id, this.comparison(h, b.step))) }
      case 'POST /api/library/spot': return this.place(b)
      case 'POST /api/library/node': { const c = this.node(b); return { calculation: c.id, ...c, kept: false } }
      case 'GET /api/library/chart/options': return chartOptions(Object.fromEntries(q))
      case 'GET /api/library/chart': { const o = Object.fromEntries(q), run = () => { const c = this.chart(o); return { calculation: c.id, ...c, kept: false } }; if (o.version !== '5.39' && !/push/.test(o.facing)) return run(); chartSpot(o); return this.add('chart', 'Making the chart for ' + o.position, (id) => this.results.set(id, { ...run(), id })) }
      case 'POST /api/library/answer': if (!b.id) { const c = this.single(b); return { calculation: c.id, ...c, kept: false, answer: c.answers[0] } } else { const c = this.decision(this.find(b.id), b.step, b.version, b.also, b.spot); return { calculation: c.id, ...c, kept: false, answer: c.answers[0] } }
      case 'GET /api/library/calculations': return { calculations: this.calculations.map(({ id, what, title, note = '', words, at, versions, build, hand, step, bb }) => ({ id, what, title, note, words, at, versions, build, hand, step, bb })) }
      case 'GET /api/library/calculation': {
        const id = q.get('id'), waits = this.job?.id === id ? 'running' : this.waiting.some((j) => j.id === id) ? 'waiting' : null; if (waits) return { id, job: { state: waits, text: '', progress: 0 } }
        if (this.broken.has(id)) no(...this.broken.get(id)); const found = this.results.get(id) || this.calculations.find((c) => c.id === id) || no('no-calculation', 'This calculation is not there any more. Please calculate it again.'), { counted, ...rest } = found, h = counted && this.hands.find((x) => x.id === found.hand); return { ...rest, ...(h && JSON.stringify(h.rules) !== JSON.stringify(counted) && { changed: 'This calculation counted ' + (h.kind === 'tournament' ? 'other prizes' : 'another rake') + ' than the hand has now. Calculate it again to see the difference.' }), kept: this.calculations.some((c) => c.id === found.id) }
      }
      case 'POST /api/library/calculation/keep': { const c = this.results.get(b.id) || this.calculations.find((x) => x.id === b.id) || no('no-calculation', 'This calculation is not there any more. Please calculate it again, then keep it.'); this.calculations = [{ ...c, title: b.title || c.title, note: b.note || '' }, ...this.calculations.filter((x) => x.id !== c.id)]; this.changed(); return { id: c.id } }
      case 'POST /api/library/calculation/delete': { const had = this.calculations.length; this.calculations = this.calculations.filter((c) => c.id !== b.id); this.changed(); return { deleted: had - this.calculations.length } }
      case 'GET /api/library/ranges': return { ranges: [...this.ranges.slice().sort((a, b) => a.name.localeCompare(b.name)), ...EXAMPLES] }
      case 'POST /api/library/range/read': return readRange(b.text)
      case 'POST /api/library/range/save': {
        const title = b.name.replace(/\s+/g, ' ').trim(), same = (r) => r.name.toLowerCase() === title.toLowerCase(); if (!title) no('no-name', 'Give this range a name.'); if (EXAMPLES.some(same)) no('ready-name', 'An example of the app has this name. Choose another one.')
        const r = readRange(b.text), old = this.ranges.find(same), range = { id: old ? old.id : hex(mixed(++this.number * 53)), name: title, text: r.text, percent: r.percent, at: Date.now() }; if (!r.hands) no('bad-range', 'This range has no hands. Write hands like QQ+, AKs, AJo+, A5s-A2s, 76s-54s, AhKd or 30%, with commas between them.'); this.ranges = [...this.ranges.filter((x) => x !== old), range]; this.changed(); return { ...range, replaced: !!old }
      }
      case 'POST /api/library/range/delete': { const had = this.ranges.length; this.ranges = this.ranges.filter((r) => r.id !== b.id); this.changed(); return { deleted: had - this.ranges.length } }
      case 'POST /api/library/job/cancel': { const there = this.job?.id === b.id || this.waiting.some((j) => j.id === b.id); if (this.job?.id === b.id) { if (this.slow) Object.assign(this.job, { text: 'Cancelling', ending: true }), this.owner.changed(); else this.over(false, 'Cancelled: ' + small(this.job.title) + '.', true) } else this.waiting = this.waiting.filter((j) => j.id !== b.id); return { cancelled: there } }
    }
    return null
  }
  /** Text in: every line "hand" or "hand #7" is one, "hand?" one whose raises can be meant in more than one way, "same" is one that is there already, everything else cannot be read. */
  read(text) {
    const ids = [], skipped = [], one = /^hand( #\d+)?\??$/, unsure = []; let same = 0
    const fresh = this.played({ mode: 'cash', seats: 6, tables: 1, seed: 900 + this.number }, text.split('\n').filter((x) => one.test(x.trim())).length)
    text.split('\n').forEach((line, i) => { const word = line.trim(); if (one.test(word)) { const next = fresh.shift(), hero = next.hand.players[0].seat; if (word.endsWith('?')) unsure.push(i + 1); ids.push(this.keep(next, { origin: 'import', hero, playedAt: Date.now() - 4e8 - i * 1000, ...(word.endsWith('?') && { unsure: true }) })) } else if (word === 'same') same++; else if (word) skipped.push({ line: i + 1, reason: 'This is not the beginning of a hand.' }) })
    if (ids.length) this.changed()
    return { added: ids.length, same, skipped, ids, ...(unsure.length && { notes: [{ about: 'raises', text: RAISES, hands: unsure.length, line: unsure[0] }] }) }
  }
  /** The file: what is in it does not matter to the page, only which hands were asked for. */
  file(q) { const ids = (q.get('ids') || '').split(',').filter(Boolean), list = ids.length ? this.hands.filter((h) => ids.includes(h.id)) : this.wanted(q), form = q.get('form'); return { name: 'EightMax-hands.' + (form === 'text' ? 'txt' : form), type: { json: 'application/json', csv: 'text/csv; charset=utf-8', text: 'text/plain; charset=utf-8' }[form], body: list.map((h) => h.id).join('\n') } }
}

/** Waits until something is true in the stand-in. */
const until = async (f) => { for (const end = Date.now() + 15000; !(await f()); await new Promise((r) => setTimeout(r, 20))) if (Date.now() > end) throw new Error('Not reached: ' + f) }
/** Waits until the page "Study library" has written nothing for a moment, so that everything it has asked for has arrived, also on a slow machine. */
const still = (d) => d.page.evaluate(() => new Promise((r) => { let timer; const done = () => { watch.disconnect(); r() }, again = () => { clearTimeout(timer); timer = setTimeout(done, 400) }, watch = new MutationObserver(again); watch.observe(document.querySelector('#p-library'), { subtree: true, childList: true, attributes: true, characterData: true }); again() }))

module.exports = { Library, marksOf, readRange, until, still }
