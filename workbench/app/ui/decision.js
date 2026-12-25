// What the solver thought about one decision: the value of every choice as a bar, how often it takes each of them, which
// hands the others can still hold, and what all this is based on. Used at the tables, for the user's own seat and in the replay.
import { DASH, STREET, obj, arr, num, str, el, icon, put, attr, show, keyed, whole, ms, bb, BB, signed, two, listed, said, saidYou, choiceName, colourOf, cardLine, unbet } from './kit.js'

/** The last decision as a sentence without its time: "BTN raises to 2.5 BB" */
export const sentence = (decision, table) => { const d = obj(decision), size = num(d.bb) ?? obj(table).bb; return d.by === 'you' ? 'You ' + saidYou(d, size) : str(d.position, 'A player') + ' ' + said(d, size) }

/** After a new deal the last decision still belongs to the hand before: the player has other cards or another position now. */
export function earlier(decision, table) {
  const d = obj(decision), s = obj(arr(obj(table).seats)[d.seat])
  return ('position' in s && s.position !== d.position) || (arr(s.cards).length === 2 && arr(d.cards).length === 2 && s.cards.join() !== d.cards.join())
}

const STREETS = Object.keys(STREET)
/** What "all-in" was for the player who decided, worked out from this hand's record; null when the table no longer tells. */
function allInOf(d, t) {
  const acts = arr(t.actions), last = obj(acts[acts.length - 1]), from = STREETS.indexOf(d.street), seat = obj(arr(t.seats)[d.seat])
  if (from < 0 || last.seat !== d.seat || last.street !== d.street || last.type !== d.type || (t.result && (d.type === 'raise' || arr(t.result.winners).some((w) => obj(w).seat === d.seat)))) return null
  const paid = acts.filter((a) => a.seat === d.seat && STREETS.indexOf(a.street) >= from).reduce((sum, a) => sum + (num(a.paid) || 0), 0), blind = from ? 0 : d.position === 'BB' ? t.bb : /SB$/.test(str(d.position)) ? t.sb : 0
  return num(seat.stack + paid + blind)
}

/** How often a choice is taken, in whole times out of 100. What happens now and then is never rounded to "never" or "always". */
export const times = (share) => (share <= 0 ? 0 : share >= 100 ? 100 : Math.min(99, Math.max(1, Math.round(share))))

/**
 * Bars from the line that stands for zero. In big blinds zero is folding; with prizes the values are shares of the prize pool.
 * The name stands beside every bar, so the colour is never needed to tell them apart.
 */
const OWN = 'Your choice is not one of those that the solver considers here. It was valued just for this comparison.'
export class Choices {
  /** full: there is room for words: how often a choice is taken, how far away the next best one was, and why not always the best is taken */
  constructor(full = true) {
    this.unit = el('p', { class: 'unit' }); this.rows = el('ul', { class: 'choices' }); this.note = el('p', { class: 'unit' }); this.mix = el('p', { class: 'unit' }); this.full = full
    this.node = el('div', { class: 'why', 'data-full': full }, this.unit, this.rows, ...(full ? [this.note, this.mix] : []))
  }
  /** allInAt: the whole bet that is all-in, when the caller knows it. word: what the tick stands for. */
  update(decision, table, { allInAt = null, word = 'chosen' } = {}) {
    const d = obj(decision), size = num(d.bb) ?? obj(table).bb, list = arr(d.choices).filter((c) => num(obj(c).ev) !== null), key = d.id + '|' + d.hand + '|' + list.map((c) => [c.type, c.amount, c.ev, c.share, c.chosen]).join()
    if (key === this.key) return
    this.key = key
    const prize = d.evUnit === 'prize', low = Math.min(0, ...list.map((c) => c.ev)), high = Math.max(0, ...list.map((c) => c.ev)), span = high - low || 1, zero = -low / span, mixed = list.some((c) => num(c.share) !== null)
    put(this.unit, !list.length ? 'No values for this decision' : mixed && !this.full ? (prize ? 'Share of the prizes' : 'Expected gain in BB') + ', and how often taken' : (prize ? 'Expected share of the prize pool in percent' : 'Expected gain in big blinds, compared with folding') + (mixed ? ', and how often it is taken' : '')); attr(this.rows, 'data-shares', mixed)
    const top = num(allInAt) ?? allInOf(d, obj(table)), bet = unbet(d)
    keyed(this.rows, list, (c) => c.type + c.amount, () => {
      const name = el('span', { class: 'name' }), bar = el('i'), axis = el('u'), value = el('span', { class: 'value' }), share = el('span', { class: 'share' }), tick = icon('check'), track = el('span', { class: 'track' }, axis, bar)
      return { node: el('li', {}, tick, name, track, value, share), name, bar, axis, value, share, tick }
    }, (row, c) => {
      const allIn = c.type === 'raise' && (c.allIn === true || (c.chosen && d.allIn === true) || c.amount === top), from = c.ev >= 0 ? zero : zero + c.ev / span, name = choiceName(c, size, allIn, bet), n = num(c.share) === null ? null : times(c.share), often = n === null ? '' : n ? this.full ? n + ' of 100 times' : n + '%' : 'never'
      put(row.name, name); put(row.value, prize ? two(c.ev) : signed(c.ev)); put(row.share, often); show(row.share, mixed)
      attr(row.node, 'data-chosen', !!c.chosen); attr(row.node, 'data-never', n === 0 && !c.chosen); attr(row.node, 'data-below', c.ev < 0); attr(row.node, 'aria-label', name + ': ' + (prize ? two(c.ev) + ' percent' : signed(c.ev) + ' big blinds') + (n === null ? '' : n ? ', taken ' + n + ' of 100 times' : ', never taken') + (c.chosen ? ', ' + word : ''))
      row.bar.dataset.kind = colourOf(c, list); row.bar.style.left = from * 100 + '%'; row.bar.style.width = Math.abs(c.ev) / span * 100 + '%'; row.axis.style.left = zero * 100 + '%'
    })
    if (!this.full) return
    const [note, ahead] = this.compare(d, list, size, prize); put(this.note, note); show(this.note, !!note && word === 'chosen')
    // 5.40 only: what it mostly takes is not always the choice with the best number
    const usual = usually(list), own = list.find((c) => c.also === true), behind = !!usual && list.some((c) => c !== own && c.ev > usual.ev + 0.005), known = d.learned !== false      // own: a size of the user that the solver never takes
    const mixes = mixed && (list.filter((c) => c.share > 0).length > 1 || (known && (behind || (ahead < 0 && word === 'chosen')))); show(this.mix, mixes || !!own)
    put(this.mix, !mixes ? OWN : (own ? OWN + ' ' : '') + 'The solver mixes its play so that it cannot be read' + (known ? ', and it also follows what it has learned' : '') + '. So it does not always take the best estimate.')
  }
  /** ["The next best choice, call, looked 0.80 BB worse.", 0.8] */
  compare(d, list, size, prize) {
    const chosen = list.find((c) => c.chosen), next = list.filter((c) => c !== chosen).sort((a, b) => b.ev - a.ev)[0]
    if (!chosen || !next) return ['', 0]
    const by = chosen.ev - next.ev, ahead = Math.abs(by) < 0.005 ? 0 : by, name = choiceName(next, size, false, unbet(d)).toLowerCase() + (next.type === 'raise' ? BB : ''), far = two(Math.abs(by)) + (prize ? ' points' : BB)
    return [ahead < 0 ? 'By the estimate alone, ' + name + ' looked ' + far + ' better.' : 'The next best choice, ' + name + (ahead ? ', looked ' + far + ' worse.' : ', looked just as good.'), ahead]
  }
}

/** Which hands the others can still hold: ["BTN: about 21% of all hands", "SB and BB: still any hand"]. nameOf(seat) */
export function holding(assumed, nameOf) {
  const list = arr(assumed).filter((x) => num(obj(x).percent) !== null), any = list.filter((x) => x.percent >= 99.95), few = (p) => (p < 0.1 ? 'less than 0.1' : 'about ' + (p >= 9.95 ? whole(p) : p.toFixed(1)))
  return [...list.filter((x) => x.percent < 99.95).map((x) => nameOf(x.seat) + ': ' + few(x.percent) + '% of all hands'), ...(any.length ? [listed(any.map((x) => nameOf(x.seat))) + ': still any hand'] : [])]
}

/** What somebody would do: "fold", "bet 3.0 BB", "raise to 4.5 BB", "go all-in" */
export function wouldDo(choice, bigBlind, allIn, bet) {
  const c = obj(choice)
  return c.type === 'raise' ? allIn ? 'go all-in' : (bet ? 'bet ' : 'raise to ') + bb(c.amount, bigBlind) + BB : str(c.type, DASH)
}
/** The choice that 5.40 takes most often */
const usually = (choices) => arr(choices).reduce((a, c) => (obj(c).share > (a ? a.share : 0) ? c : a), null)
/** What the solver thinks of a decision of the user, in calm words. x: an entry of "review", or a decision "by you" */
export function verdict(x, bigBlind) {
  const d = obj(x), best = obj(d.best), loss = num(d.loss)
  if (loss === null || !best.type) return 'The solver has no estimate for this decision.'
  if (best.type === d.type && (best.amount || 0) === (d.amount || 0)) return 'The solver saw nothing better.'
  const other = wouldDo(best, bigBlind, false, unbet(d)), usual = usually(d.choices), same = !!usual && usual.type === d.type && (usual.amount || 0) === (d.amount || 0)
  if (loss < 0.005) return 'To ' + other + ' looked just as good to the solver.'
  return (same ? 'By the estimate alone, to ' + other + ' looked better. But the solver takes your choice most often.' : 'To ' + other + ' looked better to the solver.') + ' Estimated loss: ' + two(loss) + (d.evUnit === 'prize' ? '% of the prizes.' : BB + '.')
}

/** Everything about one decision. facts: more lines for the list at the end, [name, ...] */
export class DecisionView {
  constructor(more = []) {
    const tag = (title) => { const text = el('span'), node = el('p', { class: 'tag', hidden: true }, icon('info'), el('span', {}, el('b', {}, title), text)); return { node, text } }
    this.headline = el('h2'); this.when = el('p', { class: 'when' }); this.choices = new Choices(); this.yours = tag('Your decision. '); this.close = tag('Close decision. '); this.rare = tag('Rare situation. ')
    this.list = el('dl', { class: 'facts' }); const fact = (name) => { const value = el('dd'), node = el('div', {}, el('dt', {}, name), value); this.list.append(node); return { node, value } }
    this.time = fact('Decision time'); this.basis = fact('Based on'); this.others = fact('Others can hold'); this.more = more.map(fact); this.known = {}
    this.node = el('section', { class: 'decision' }, this.headline, this.when, this.choices.node, this.yours.node, this.close.node, this.rare.node, this.list)
  }
  update(decision, table, empty = 'No decision yet', explain = 'The values appear here after the first decision.') {
    const d = decision ? obj(decision) : null, before = !!d && earlier(d, table), key = d ? [d.id, table.id, d.street, before].join() : empty
    put(this.headline, d ? sentence(d, table) : empty)
    if (key !== this.key) {
      this.key = key
      this.when.replaceChildren(...(d ? ['Decided ' + (before ? 'in the previous hand, ' : '') + (STREET[d.street] || '') + (before ? ',' : '') + ' with ', cardLine(d.cards, 'light'), ...(arr(d.board).length ? [' and the shared cards ', cardLine(d.board, 'light')] : [])] : [explain]))
      // after the next deal the players sit in other positions: their names are kept from when the decision was made
      const id = d && [table.id, d.id].join(); if (d && id !== this.known.id) this.known = { id, names: before ? [] : arr(table.seats).map((s) => str(obj(s).position)) }
    }
    show(this.choices.node, !!d); show(this.list, !!d); if (!d) { for (const t of [this.yours, this.close, this.rare]) show(t.node, false); return }
    const old = d.mode === '5.39', own = d.by === 'you', lines = holding(d.assumed, (seat) => this.known.names[seat] || 'Seat ' + (seat + 1)).join('\n')
    this.choices.update(d, table, { word: own ? 'your choice' : 'chosen' })
    show(this.yours.node, own); put(this.yours.text, own ? verdict(d, num(d.bb) ?? table.bb) : ''); show(this.close.node, !!d.close); put(this.close.text, 'At first it was not clear which choice is best, so the solver calculated ' + (old ? 'twice' : 'four times') + ' as many hands.')
    show(this.rare.node, d.learned === false); put(this.rare.text, 'The solver met nothing like it while it learned, so only the estimates counted.')
    show(this.time.node, num(d.ms) !== null); put(this.time.value, ms(d.ms) + (num(d.solverMs) !== null ? ', of which the solver needed ' + ms(d.solverMs) : '') + (num(d.waitMs) >= 1 ? ' and waiting ' + ms(d.waitMs) : ''))
    put(this.basis.value, d.exact ? 'every possible hand of the opponent, ' + whole(d.samples) + ' in all' : num(d.samples) ? whole(d.samples) + ' calculated hands' + (old ? '' : ', each played to its end') : own && !arr(d.choices).length ? 'nothing, because the solver did not answer in time' : 'nothing to calculate, there was only one choice')
    show(this.others.node, !!lines); put(this.others.value, lines)
  }
}
