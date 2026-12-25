// What the solver says about one decision, for the study library: the judgement in words, what every choice is worth as bars, what the others can hold,
// and the versions of the solver side by side. Nothing here asks the app for anything. The forms are those of docs/design-6.14.md 3.4 and 3.5.
import { BB, DASH, obj, arr, num, str, el, icon, setIcon, put, attr, show, keyed, two, signed, bb, whole, listed, cardLine, choiceName, colourOf } from './kit.js'
import { times, holding, wouldDo } from './decision.js'

export const ORIGIN = { simulator: 'Simulator', you: 'Played by you', import: 'Added from a text', training: 'Training', platform: 'Bot platform' }, GAME = { cash: 'Cash game', tournament: 'Tournament' }
/** A judgement: [its word, the sign beside it] */
export const JUDGED = { best: ['Good', 'good'], fine: ['Fine', 'good'], small: ['Small mistake', 'info'], mistake: ['Mistake', 'warn'], big: ['Big mistake', 'bad'] }
const SURE = { sure: 'The calculation is clear about this.', likely: 'This is likely, but not certain.' }, STREETS = ['preflop', 'flop', 'turn', 'river']

/** The marks and tags of the library with their numbers: [{ id, name, group, hands }] */
export const counted = (list) => arr(list).map((x) => (typeof x === 'string' ? { id: x } : obj(x))).map((x) => ({ id: str(x.id, str(x.name)), name: str(x.name, str(x.id)), group: str(x.group), hands: num(x.hands) })).filter((x) => x.id)
/** Cards in a place that stays: they are laid anew only when they are other ones. */
export function lay(node, cards, face = 'dark') { const key = arr(cards).join(); if (node.laid !== key) { node.laid = key; node.replaceChildren(...(key ? [cardLine(cards, face)] : [])) } }

/**
 * The situation in which a player of this hand has to act (design 3.2). step: how many actions have happened before. The solver learns nothing of what came later: neither the cards that were
 * dealt afterwards nor the cards of the others.
 */
export function spotOf(hand, step) {
  const h = obj(hand), rules = obj(h.rules), players = arr(h.players).map(obj), acts = arr(h.actions).map(obj), hero = num(obj(acts[step]).seat), own = arr(obj(players.find((p) => p.seat === hero)).cards), prizes = arr(rules.prizes).length ? rules.prizes : null, stacks = Array(8).fill(0)
  for (const p of players) stacks[p.seat] = p.before
  return { kind: prizes ? 'tournament' : str(h.kind, 'cash'), sb: h.sb, bb: h.bb, ante: h.anteType === 'none' ? 0 : num(h.ante) ?? 0, anteType: str(h.anteType, 'none'), straddle: num(rules.straddle) ?? num(h.straddle) ?? 0, rakePercent: num(rules.rakePercent) ?? 0, rakeCapBB: num(rules.rakeCapBB) ?? 0,
    prizes, others: prizes ? rules.others ?? null : null, dealer: h.dealer, stacks, hero, cards: own.length === 2 ? own : null, board: arr(h.board).slice(0, [0, 3, 4, 5][Math.max(0, STREETS.indexOf(obj(acts[step]).street))]), actions: acts.slice(0, step).map((a) => ({ type: a.type, amount: a.type === 'raise' ? a.amount : 0 })) }
}
/** What the words and bars must know about a situation. x: a decision with street and legal. bet: nobody has bet yet, so a raise is a bet; most: the whole bet that is all-in. */
export const aboutOf = (x, size, more = {}) => ({ size: num(size) ?? 100, bet: str(obj(x).street) !== 'preflop' && obj(obj(x).legal).canCheck === true, most: num(obj(obj(x).legal).maxRaiseTo), ...more })

const isIt = (c, a) => !!a && c.type === a.type && (c.type !== 'raise' || c.amount === a.amount)
const value = (x, prize) => (prize ? two(x) : signed(x)), unitOf = (prize) => (prize ? ' % of the prizes' : BB)
/** The choice in the middle of a sentence: "to call", "to bet 3.0 BB" */
const toDo = (c, about) => 'to ' + wouldDo(c, about.size, c.type === 'raise' && c.amount >= about.most, about.bet)

const MOST = 7      // so many choices are shown at first: 5.41 looks at up to fourteen
/** What every choice is worth: a bar from the line that stands for zero, the number with its chance error, and how often the solver takes it. What was played and what is worth most is said in words. */
export class Values {
  constructor() {
    this.unit = el('p', { class: 'unit' }); this.rows = el('ul', { class: 'choices worth' }); this.all = false; this.key = null
    this.more = el('button', { type: 'button', class: 'btn quiet', hidden: true, onclick: () => { this.all = !this.all; this.draw() } }); this.node = el('div', { class: 'why' }, this.unit, this.rows, this.more)
  }
  /** answer: { choices: [{ type, amount, ev, noise, share, best, main }], evUnit }. about: aboutOf(…) with played and idea: { type, amount } */
  update(answer, about) { const key = JSON.stringify([answer, about]); if (key === this.key) return; this.key = key; this.answer = obj(answer); this.about = about; this.draw() }
  draw() {
    const { about } = this, prize = this.answer.evUnit === 'prize', list = arr(this.answer.choices).map(obj).filter((c) => num(c.ev) !== null), top = bestOf(list), first = (c) => c === top || c.type !== 'raise' || c.main === true || isIt(c, about.played) || isIt(c, about.idea)
    const order = [...list.filter(first), ...list.filter((c) => !first(c)).sort((a, b) => (num(b.share) ?? 0) - (num(a.share) ?? 0) || b.ev - a.ev)], few = new Set(order.slice(0, Math.max(MOST, list.filter(first).length))), shown = this.all ? list : list.filter((c) => few.has(c)), mixed = list.some((c) => num(c.share) !== null)
    const low = Math.min(0, ...list.map((c) => c.ev)), high = Math.max(0, ...list.map((c) => c.ev)), span = high - low || 1, zero = -low / span
    put(this.unit, !list.length ? 'The solver gave no values here.' : (prize ? 'Expected share of the prizes in percent' : 'Expected gain in big blinds, compared with folding') + '. ±: chance error of the difference to the best choice.' + (mixed ? ' Behind it: how often the solver does it.' : ''))
    show(this.more, list.length > few.size); put(this.more, this.all ? 'Show fewer choices' : 'Show all ' + list.length + ' choices')
    keyed(this.rows, shown, (c) => c.type + c.amount, () => { const name = el('b'), tags = el('small'), bar = el('i'), axis = el('u'), [worth, noise, share] = ['value', 'noise', 'share'].map((x) => el('span', { class: x })); return { node: el('li', {}, el('span', { class: 'name' }, name, tags), el('span', { class: 'track' }, axis, bar), worth, noise, share), name, tags, bar, axis, worth, noise, share } }, (v, c) => {
      const name = choiceName(c, about.size, c.type === 'raise' && c.amount >= about.most, about.bet), n = num(c.share) === null ? null : times(c.share), tags = [isIt(c, about.played) && 'played', isIt(c, about.idea) && 'your idea', c === top && 'best'].filter(Boolean).join(' · '), unsure = num(c.noise)
      put(v.name, name); put(v.tags, tags); show(v.tags, !!tags); put(v.worth, value(c.ev, prize)); put(v.noise, unsure ? '±' + two(unsure) : ''); put(v.share, n === null ? '' : n ? n + '%' : 'never'); show(v.share, mixed)
      attr(v.node, 'data-chosen', isIt(c, about.played)); attr(v.node, 'data-best', c === top); attr(v.node, 'data-never', n === 0 && !tags); attr(v.node, 'data-below', c.ev < 0)
      attr(v.node, 'aria-label', name + ': ' + value(c.ev, prize) + (prize ? ' percent' : ' big blinds') + (unsure ? ', give or take ' + two(unsure) : '') + (n === null ? '' : n ? ', taken ' + n + ' of 100 times' : ', never taken') + (tags ? ', ' + tags.replaceAll(' · ', ', ') : ''))
      v.bar.dataset.kind = colourOf(c, list); v.bar.style.left = (c.ev >= 0 ? zero : zero + c.ev / span) * 100 + '%'; v.bar.style.width = Math.abs(c.ev) / span * 100 + '%'; v.axis.style.left = zero * 100 + '%'
    })
  }
}
const bestOf = (list) => list.find((c) => c.best === true) || list.reduce((a, c) => (!a || c.ev > a.ev ? c : a), null)

/** What another choice would have been worth, against the best one and against what was played, in calm sentences. idea, played: { type, amount } */
export function compared(answer, about) {
  const list = arr(obj(answer).choices).map(obj).filter((c) => num(c.ev) !== null), mine = list.find((c) => isIt(c, about.idea)), done = list.find((c) => isIt(c, about.played)), top = bestOf(list), prize = obj(answer).evUnit === 'prize', off = (c) => num(c.noise) ?? 0
  if (!mine) return 'The solver gave no value for this choice.'
  const far = (x) => two(Math.abs(x)) + unitOf(prize), out = [], lost = top.ev - mine.ev, gain = done ? mine.ev - done.ev : 0
  out.push(mine === top ? 'By these numbers no other choice is worth more.' : lost <= 2 * off(mine) + 0.005 ? 'There is no clear difference to the best choice, ' + toDo(top, about) + '.' : 'This is worth about ' + far(lost) + ' less than the best choice, ' + toDo(top, about) + '.')
  if (done && done !== mine && done !== top) out.push(Math.abs(gain) <= 2 * Math.hypot(off(mine), off(done)) + 0.005 ? 'There is no clear difference to what was played either.' : 'It is worth about ' + far(gain) + (gain > 0 ? ' more' : ' less') + ' than what was played, ' + toDo(done, about) + '.')
  return out.join(' ')
}

/** The judgement of one decision: a word, how sure it is, what was lost, and points from 0 to 100. */
export class Judgement {
  constructor() {
    this.mark = icon('good', 'mark'); this.word = el('b'); this.words = el('p'); this.facts = {}
    const fact = (name) => { const text = el('dd'), node = el('div', {}, el('dt', {}, name), text); this.facts[name] = { node, text }; return node }
    this.node = el('div', { class: 'judged' }, el('p', { class: 'judged-word' }, this.mark, this.word), this.words, el('dl', { class: 'figures' }, fact('Lost'), fact('Chance error'), fact('Score')))
  }
  update(decision) {
    const d = obj(decision), [word, sign] = JUDGED[d.word] || ['No result', 'off'], prize = d.evUnit === 'prize', known = !!JUDGED[d.word], lost = num(d.loss), blinds = num(d.lossBB)
    setIcon(this.mark, sign); attr(this.mark, 'data-mark', sign); put(this.word, word)
    const said = str(d.words), rest = said.startsWith(word + ': ') ? said.slice(word.length + 2) : said      // the word stands above the sentence already
    put(this.words, rest ? rest[0].toUpperCase() + rest.slice(1) : !known ? 'The solver found no result for this decision.' : d.word === 'best' ? 'The calculation sees nothing that is clearly better.' : SURE[d.sure] || 'How sure this is was not told.')
    for (const [name, text] of [['Lost', !known || lost === null ? '' : lost < 0.005 ? 'nothing' : two(lost) + unitOf(prize) + (prize && blinds !== null ? ' (' + two(blinds) + BB + ')' : '')], ['Chance error', known && num(d.noise) ? '±' + two(d.noise) + unitOf(prize) : ''], ['Score', known && num(d.score) !== null ? whole(d.score) + ' of 100' : '']]) { put(this.facts[name].text, text); show(this.facts[name].node, !!text) }
  }
}

/** What the others can hold, one line for each player. The place behind the words is for a small picture of these hands (matrix.js); data-seat tells whose hands they are. */
export class Holding {
  constructor() { this.list = el('ul', { class: 'holding' }); this.node = el('div', { class: 'can-hold' }, el('h4', {}, 'What the others can hold here, as the solver sees it'), this.list) }
  update(list) {
    const all = arr(list).map(obj).filter((x) => num(x.percent) !== null); show(this.node, all.length > 0)
    keyed(this.list, all, (x) => x.seat, (x) => { const words = el('span'); return { words, node: el('li', { 'data-seat': x.seat }, words, el('div', { class: 'picture', hidden: true })) } }, (v, x) => {
      const likely = arr(x.likely).map((y) => str(y, str(obj(y).hand, str(obj(y).name)))).filter(Boolean)
      put(v.words, holding([x], () => str(x.position, 'Seat ' + (x.seat + 1)))[0] + (likely.length ? ', most likely ' + listed(likely) : ''))
    })
  }
}

/** The versions of the solver side by side: a row for every choice, a column for every version, the oldest one first; below them where they agree and where not. */
export class Versions {
  constructor() { this.node = el('div', { class: 'versions' }); this.key = null }
  update(answer, about) {
    const a = obj(answer), key = JSON.stringify([a, about]); if (key === this.key) return; this.key = key
    const list = arr(a.versions).map(obj).filter((v) => str(v.version)).sort((x, y) => x.version.localeCompare(y.version)), rows = arr(a.rows).map(obj).filter((r) => str(r.type)), judged = arr(a.judged).map(obj), prize = (v) => v.evUnit === 'prize', failed = arr(a.failed).map(obj), notes = [...new Set(list.flatMap((v) => arr(v.notes)).filter((x) => str(x)))]
    const cell = (v, r) => { const c = obj(obj(r.cells)[v.version]), n = num(c.share) === null ? null : times(c.share), known = num(c.ev) !== null || n !== null; return el('td', { 'data-best': c.best === true }, known ? [el('b', {}, num(c.ev) === null ? DASH : value(c.ev, prize(v))), n === null ? null : el('span', {}, n ? n + '%' : 'never'), c.best === true ? el('small', {}, 'best') : null] : [el('span', {}, DASH), el('span', { class: 'sr' }, 'no value')]) }
    const name = (r) => choiceName(r, about.size, r.type === 'raise' && r.amount >= about.most, about.bet), word = (v) => { const j = judged.find((x) => x.by === v.version); return j && JUDGED[j.word] ? el('td', {}, JUDGED[j.word][0]) : el('td', {}, el('span', {}, DASH), el('span', { class: 'sr' }, 'does not judge')) }
    this.node.replaceChildren(...(!list.length ? [] : [el('table', { class: 'side-by-side' }, el('caption', { class: 'sr' }, 'What each version of the solver says about the choices'),
      el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, 'Choice'), list.map((v) => el('th', { scope: 'col' }, str(v.version), el('small', {}, prize(v) ? '% of prizes' : 'BB'))))),
      el('tbody', {}, rows.map((r) => el('tr', { 'data-chosen': r.chosen === true }, el('th', { scope: 'row' }, name(r), r.chosen === true ? el('small', {}, 'played') : null), list.map((v) => cell(v, r))))),
      judged.length ? el('tfoot', {}, el('tr', {}, el('th', { scope: 'row' }, 'What was played'), list.map(word))) : null)]),
    ...(arr(a.words).length || failed.length ? [el('ul', { class: 'says' }, [...arr(a.words).filter((x) => str(x)), ...failed.map((f) => str(f.version, 'One version') + ' gave no result: ' + str(f.text, 'the reason was not told.'))].map((x) => el('li', {}, x)))] : []),
    ...(notes.length ? [el('p', { class: 'hint' }, notes.join(' '))] : []))
  }
}

/** A result that was calculated, whatever it is: { what, ask, answer, here }. Returns whether it can be shown here. */
export class Result {
  constructor() { this.values = new Values(); this.versions = new Versions(); this.words = el('p'); this.node = el('div', { class: 'result' }, this.words, this.values.node, this.versions.node) }
  update(calculation, about = null) {
    const c = obj(calculation), answer = obj(c.answer), at = obj(c.what === 'compare' ? answer.at : c.here), idea = c.what === 'answer' && num(arr(obj(c.ask).also)[0]) > 1 ? { type: 'raise', amount: obj(c.ask).also[0] } : null, on = about || aboutOf(at, at.bb, { played: answer.taken, idea }), known = ['compare', 'answer'].includes(c.what)
    show(this.values.node, c.what === 'answer'); show(this.versions.node, c.what === 'compare'); show(this.words, c.what === 'answer' && !!on.idea)
    if (c.what === 'compare') this.versions.update(answer, on); else if (known) { this.values.update(answer, on); put(this.words, on.idea ? compared(answer, on) : '') }
    return known
  }
}
