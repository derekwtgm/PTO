// What the solver says about one decision, for the study library: the judgement in words, what every choice is worth as bars, what the others can hold,
// and the versions of the solver side by side. Nothing here asks the app for anything. The forms are those of app/service/library/study.js.
import { BB, DASH, obj, arr, num, str, el, icon, setIcon, put, attr, show, keyed, two, signed, bb, whole, listed, cardLine, choiceName, colourOf } from './kit.js'
import { times, holding, wouldDo } from './decision.js'
import { EXPLAINED, Matrix, picture, shaded } from './matrix.js'

export const ORIGIN = { simulator: 'Simulator', you: 'Played by you', import: 'Added from a text', training: 'Training', platform: 'Bot platform' }, GAME = { cash: 'Cash game', tournament: 'Tournament' }
/** A judgement: [its word, the sign beside it] */
export const JUDGED = { best: ['Good', 'good'], fine: ['Fine', 'good'], small: ['Small mistake', 'info'], mistake: ['Mistake', 'warn'], big: ['Big mistake', 'bad'] }
const SURE = { sure: 'The calculation is clear about this, as long as the others play as it assumes.', likely: 'This is likely, but not certain.' }

/** The marks and tags of the library with their numbers: [{ id, name, group, hands }] */
export const counted = (list) => arr(list).map((x) => (typeof x === 'string' ? { id: x } : obj(x))).map((x) => ({ id: str(x.id, str(x.name)), name: str(x.name, str(x.id)), group: str(x.group), hands: num(x.hands) })).filter((x) => x.id)
/** Cards in a place that stays: they are laid anew only when they are other ones. */
export function lay(node, cards, face = 'dark') { const key = arr(cards).join(); if (node.laid !== key) { node.laid = key; node.replaceChildren(...(key ? [cardLine(cards, face)] : [])) } }

/** What the words and bars must know about a situation. x: a decision with street and legal. bet: nobody has bet yet, so a raise is a bet; raise: it is possible; most: the whole bet that is all-in. */
export const aboutOf = (x, size, more = {}) => ({ size: num(size) ?? 100, bet: str(obj(x).street) !== 'preflop' && obj(obj(x).legal).canCheck === true, raise: obj(obj(x).legal).canRaise === true, most: num(obj(obj(x).legal).maxRaiseTo), ...more })

const isIt = (c, a) => c.type === a.type && (c.type !== 'raise' || c.amount === a.amount)
/** The choice of an answer that an action means. A raise that is only rounded in another way, or that nobody can pay in full, is the same bet as one of the solver's own, and then the answer names it only once. When two such raises were asked about, one of them gives it its name, so the other one can be twice as far away as that rule allows (nearly() in app/service/decision.js). */
function meant(list, a, size) {
  const exact = a && list.find((c) => isIt(c, a)); if (exact || a?.type !== 'raise') return exact || null
  const far = (c) => Math.abs(c.amount - a.amount), nearest = (l) => l.reduce((x, c) => (!x || far(c) < far(x) ? c : x), null), raises = list.filter((c) => c.type === 'raise'); return nearest(raises.filter((c) => far(c) <= Math.max(a.amount / 15, size * 0.15))) || nearest(raises.filter((c) => c.amount < a.amount))
}
const value = (x, prize) => (prize ? two(x) : signed(x)), unitOf = (prize) => (prize ? ' % of the prizes' : BB)
/** The choice in the middle of a sentence: "to call", "to bet 3.0 BB" */
export const toDo = (c, about) => 'to ' + wouldDo(c, about.size, c.type === 'raise' && c.amount >= about.most, about.bet)

const MOST = 7      // so many choices are shown at first: 5.41 looks at up to fourteen
/** What every choice is worth: a bar from the line that stands for zero, the number with its chance error, and how often the solver takes it. What was played and what is worth most is said in words. */
export class Values {
  constructor() {
    this.unit = el('p', { class: 'unit' }); this.rows = el('ul', { class: 'choices worth' }); this.none = el('p', { class: 'unit', hidden: true }); this.all = false; this.key = null
    this.more = el('button', { type: 'button', class: 'btn quiet', hidden: true, onclick: () => { this.all = !this.all; this.draw() } }); this.node = el('div', { class: 'why' }, this.unit, this.rows, this.none, this.more)
  }
  /** answer: { choices: [{ type, amount, ev, noise, share, best, main }], evUnit }. about: aboutOf(…) with played and idea: { type, amount }, or asked: bets that were asked for */
  update(answer, about) { const key = JSON.stringify([answer, about]); if (key === this.key) return; this.key = key; this.answer = obj(answer); this.about = about; this.draw() }
  draw() {
    const { about } = this, prize = this.answer.evUnit === 'prize', list = arr(this.answer.choices).map(obj).filter((c) => num(c.ev) !== null), top = bestOf(list), played = meant(list, about.played, about.size), idea = meant(list, about.idea, about.size), asked = (c) => c !== played && c !== idea && c.type === 'raise' && arr(about.asked).includes(c.amount), first = (c) => c === top || c.type !== 'raise' || c.main === true || asked(c) || c === played || c === idea
    const order = [...list.filter(first), ...list.filter((c) => !first(c)).sort((a, b) => (num(b.share) ?? 0) - (num(a.share) ?? 0) || b.ev - a.ev)], few = new Set(order.slice(0, Math.max(MOST, list.filter(first).length))), shown = this.all ? list : list.filter((c) => few.has(c)), mixed = list.some((c) => num(c.share) !== null)
    const low = Math.min(0, ...list.map((c) => c.ev)), high = Math.max(0, ...list.map((c) => c.ev)), span = high - low || 1, zero = -low / span
    put(this.unit, !list.length ? 'The solver gave no values here.' : (prize ? 'Expected share of the prizes in percent' : 'Expected gain in big blinds, compared with folding') + '. ±: chance error of the difference to the best choice.' + (mixed ? ' Behind it: how often the solver does it.' : ''))
    const act = about.bet ? 'bet' : 'raise'; show(this.none, about.raise && list.length > 0 && !list.some((c) => c.type === 'raise')); put(this.none, 'No ' + act + ' is listed: the solver seldom or never ' + act + 's with this hand here, so what it is worth could only be guessed.')
    show(this.more, list.length > few.size); put(this.more, this.all ? 'Show fewer choices' : 'Show all ' + list.length + ' choices')
    keyed(this.rows, shown, (c) => c.type + c.amount, () => { const name = el('b'), tags = el('small'), bar = el('i'), axis = el('u'), [worth, noise, share] = ['value', 'noise', 'share'].map((x) => el('span', { class: x })); return { node: el('li', {}, el('span', { class: 'name' }, name, tags), el('span', { class: 'track' }, axis, bar), worth, noise, share), name, tags, bar, axis, worth, noise, share } }, (v, c) => {
      const name = choiceName(c, about.size, c.type === 'raise' && c.amount >= about.most, about.bet, list), n = num(c.share) === null ? null : times(c.share), tags = [c === played && 'played', c === idea && 'your idea', asked(c) && 'asked for', c === top && 'best'].filter(Boolean).join(' · '), unsure = num(c.noise)
      put(v.name, name); put(v.tags, tags); show(v.tags, !!tags); put(v.worth, value(c.ev, prize)); put(v.noise, unsure ? '±' + two(unsure) : ''); put(v.share, n === null ? '' : n ? n + '%' : 'never'); show(v.share, mixed)
      attr(v.node, 'data-chosen', c === played); attr(v.node, 'data-best', c === top); attr(v.node, 'data-never', n === 0 && !tags); attr(v.node, 'data-below', c.ev < 0)
      attr(v.node, 'aria-label', name + ': ' + value(c.ev, prize) + (prize ? ' percent' : ' big blinds') + (unsure ? ', give or take ' + two(unsure) : '') + (n === null ? '' : n ? ', taken ' + n + ' of 100 times' : ', never taken') + (tags ? ', ' + tags.replaceAll(' · ', ', ') : ''))
      v.bar.dataset.kind = colourOf(c, list); v.bar.style.left = (c.ev >= 0 ? zero : zero + c.ev / span) * 100 + '%'; v.bar.style.width = Math.abs(c.ev) / span * 100 + '%'; v.axis.style.left = zero * 100 + '%'
    })
  }
}
const bestOf = (list) => list.find((c) => c.best === true) || list.reduce((a, c) => (!a || c.ev > a.ev ? c : a), null)

/** What another choice would have been worth, against the best one and against what was played, in calm sentences. idea, played: { type, amount } */
export function compared(answer, about) {
  const list = arr(obj(answer).choices).map(obj).filter((c) => num(c.ev) !== null), mine = meant(list, about.idea, about.size), done = meant(list, about.played, about.size), top = bestOf(list), prize = obj(answer).evUnit === 'prize', off = (c) => num(c.noise) ?? 0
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
    const fact = (name) => { const text = el('dd'), title = el('dt', {}, name), node = el('div', {}, title, text); this.facts[name] = { node, title, text }; return node }
    this.node = el('div', { class: 'judged' }, el('p', { class: 'judged-word' }, this.mark, this.word), this.words, el('dl', { class: 'figures' }, fact('Lost'), fact('Chance error'), fact('Score')))
  }
  update(decision) {
    const d = obj(decision), [word, sign] = JUDGED[d.word] || [str(d.title, 'No result'), 'off'], prize = d.evUnit === 'prize', known = !!JUDGED[d.word], lost = num(d.loss), blinds = num(d.lossBB)
    setIcon(this.mark, sign); attr(this.mark, 'data-mark', sign); put(this.word, word)
    const said = str(d.words), rest = said.startsWith(word + ': ') ? said.slice(word.length + 2) : said      // the word stands above the sentence already
    put(this.words, rest ? rest[0].toUpperCase() + rest.slice(1) : !known ? 'The solver found no result for this decision.' : d.word === 'best' ? 'The calculation sees nothing that is clearly better.' : SURE[d.sure] || 'How sure this is was not told.')
    const free = d.word === 'best' && lost >= 0.005; put(this.facts.Lost.title, free ? 'Difference' : 'Lost')      // what a good decision differs by is chance or taste, and the sums leave it out as well
    for (const [name, text] of [['Lost', !known || lost === null ? '' : lost < 0.005 ? 'nothing' : two(lost) + unitOf(prize) + (d.capped === true ? free || blinds === null ? '' : ', ' + two(blinds) + BB + ' counted' : prize && blinds !== null ? ' (' + two(blinds) + BB + ')' : '') + (free ? ', not counted' : '')], ['Chance error', known && num(d.noise) ? '±' + two(d.noise) + unitOf(prize) : ''], ['Score', known && num(d.score) !== null ? whole(d.score) + ' of 100' : '']]) { put(this.facts[name].text, text); show(this.facts[name].node, !!text) }
  }
}

/** What the others can hold, one line for each player: [{ seat, position, percent, likely: names of hands, cells: how much of each of the 169 kinds of hands is left, 0 to 100 }]. With cells the line begins with a small picture of them; pressed, the large square stands below it. */
export class Holding {
  constructor() { this.seat = null; this.square = null; this.all = []; this.list = el('ul', { class: 'holding' }); this.node = el('div', { class: 'can-hold' }, el('h4', {}, 'What the others can hold here, as the solver sees it'), this.list) }
  update(list) {
    const all = this.all = arr(list).map(obj).filter((x) => num(x.percent) !== null), drawn = (x) => arr(x.cells).length === 169 && x.cells.every((c) => num(c) !== null); show(this.node, all.length > 0); if (!all.some((x) => x.seat === this.seat && drawn(x))) this.seat = null
    keyed(this.list, all, (x) => x.seat, (x) => {
      const plain = el('span'), small = el('span', { class: 'small-square' }), words = el('span'), box = el('div', { class: 'picture', hidden: true }), press = el('button', { type: 'button', class: 'holder', 'aria-expanded': 'false', onclick: () => { this.seat = this.seat === x.seat ? null : x.seat; this.update(this.all) } }, small, words)
      return { plain, small, words, press, box, node: el('li', { 'data-seat': x.seat }, plain, press, box) }
    }, (v, x) => {
      const likely = arr(x.likely).filter((y) => str(y)), who = str(x.position, 'Seat ' + (x.seat + 1)), said = holding([x], () => who)[0] + (likely.length ? ', most likely ' + listed(likely) : ''), has = drawn(x), open = has && this.seat === x.seat, key = String(x.cells)
      put(v.plain, said); put(v.words, said); show(v.plain, !has); show(v.press, has); show(v.box, open); attr(v.press, 'aria-expanded', String(open)); if (!has) return
      const parts = x.cells.map((c) => c / 100); if (v.key !== key) { v.key = key; v.small.replaceChildren(picture(parts)) } if (!open) return
      this.square ||= new Matrix(); this.square.name('What ' + who + ' can hold'); if (this.square.node.parentNode !== v.box) v.box.append(this.square.node); this.square.update(shaded(parts), { idle: 'The higher a field is filled, the more likely the hand is. ' + EXPLAINED })
    })
  }
  /** Esc closes the large square. */
  close() { if (this.seat === null || !this.square.node.checkVisibility()) return false; const at = this.seat; this.seat = null; this.update(this.all); this.list.known.get(at).press.focus(); return true }
}

/** The versions of the solver side by side: a row for every choice, a column for every version, the oldest one first; below them where they agree and where not. */
export class Versions {
  constructor() { this.node = el('div', { class: 'versions' }); this.key = null }
  /** calculation: { answers (one for each version), rows: [{ type, amount, cells: { '5.41': { ev, share, size, best } }, chosen }], judged, says, failed } */
  update(calculation, about) {
    const a = obj(calculation), key = JSON.stringify([a, about]); if (key === this.key) return; this.key = key
    const list = arr(a.answers).map(obj).filter((v) => str(v.version)).sort((x, y) => x.version.localeCompare(y.version)), rows = arr(a.rows).map(obj).filter((r) => str(r.type)), judged = arr(a.judged).map(obj), prize = (v) => v.evUnit === 'prize', failed = arr(a.failed).map(obj), notes = [...new Set(list.flatMap((v) => arr(v.notes)).filter((x) => str(x)))]
    const own = (c, r) => !!num(c.size) && bb(c.size, about.size) !== bb(r.amount, about.size), cell = (v, r) => { const c = obj(obj(r.cells)[v.version]), n = num(c.share) === null ? null : times(c.share), known = num(c.ev) !== null || n !== null; return el('td', { 'data-best': c.best === true }, known ? [el('b', {}, num(c.ev) === null ? DASH : value(c.ev, prize(v))), n === null ? null : el('span', {}, n ? n + '%' : 'never'), c.best === true ? el('small', {}, 'best') : null, own(c, r) ? el('small', {}, 'with ' + bb(c.size, about.size) + BB) : null] : [el('span', {}, DASH), el('span', { class: 'sr' }, 'no value')]) }
    const name = (r) => choiceName(r, about.size, r.type === 'raise' && r.amount >= about.most, about.bet, rows), word = (v) => { const j = judged.find((x) => x.by === v.version); return j && JUDGED[j.word] ? el('td', {}, JUDGED[j.word][0]) : el('td', {}, el('span', {}, DASH), el('span', { class: 'sr' }, 'does not judge')) }
    this.node.replaceChildren(...(!list.length ? [] : [el('table', { class: 'side-by-side' }, el('caption', { class: 'sr' }, 'What each version of the solver says about the choices'),
      el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, 'Choice'), list.map((v) => el('th', { scope: 'col' }, str(v.version), el('small', {}, prize(v) ? '% of prizes' : 'BB'))))),
      el('tbody', {}, rows.map((r) => el('tr', { 'data-chosen': r.chosen === true }, el('th', { scope: 'row' }, name(r), r.chosen === true ? el('small', {}, 'played') : null), list.map((v) => cell(v, r))))),
      judged.length ? el('tfoot', {}, el('tr', {}, el('th', { scope: 'row' }, 'What was played'), list.map(word))) : null)]),
    ...(arr(a.says).length || failed.length ? [el('ul', { class: 'says' }, [...arr(a.says).filter((x) => str(x)), ...failed.map((f) => str(f.version, 'One version') + (list.some((v) => v.version === f.version) ? ': ' : ' gave no result: ') + str(f.text, 'The reason was not told.'))].map((x) => el('li', {}, x)))] : []),
    ...(rows.some((r) => list.some((v) => own(obj(obj(r.cells)[v.version]), r))) ? [el('p', { class: 'hint' }, 'Where a version has "with" and a size below its value, it uses that size itself. The value is the one of the size at the beginning of the row.')] : []),
    ...(notes.length ? [el('p', { class: 'hint' }, notes.join(' '))] : []))
  }
}

/** A result that was calculated: { what, here (the situation), answers, … }. update() returns whether it can be shown here; charts and strategies for all hands cannot. */
export class Result {
  constructor() { this.values = new Values(); this.versions = new Versions(); this.words = el('p'); this.notes = el('p', { class: 'hint' }); this.node = el('div', { class: 'result' }, this.words, this.values.node, this.versions.node, this.notes) }
  update(calculation, about = null) {
    const c = obj(calculation), one = obj(arr(c.answers)[0]), at = obj(c.here), on = about || aboutOf(at, c.bb ?? at.bb, { asked: arr(obj(c.ask).also) }), compares = c.what === 'compare', values = c.what === 'answer'
    if (compares) this.versions.update(c, on); if (values) { this.values.update({ choices: one.choices, evUnit: one.evUnit }, on); put(this.words, on.idea ? compared(one, on) : ''); put(this.notes, arr(c.notes).filter((x) => str(x)).join(' ')) }
    show(this.versions.node, compares); show(this.values.node, values); show(this.words, values && !!on.idea); show(this.notes, values && !!this.notes.textContent)
    return compares || values
  }
}
