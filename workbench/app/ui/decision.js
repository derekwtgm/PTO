// What the solver thought about one decision: the value of every choice as a bar, how often it takes each of them, which
// hands the others can still hold, and what all this is based on. Used at the tables, for the user's own seat and in the replay.
import { DASH, STREET, obj, arr, num, str, el, icon, put, attr, show, keyed, whole, ms, bb, BB, signed, two, listed, said, saidYou, choiceName, colourOf, cardLine, unbet } from './kit.js'
import { OPPONENTS, NEWEST, solverName, styleName, older } from './opponents.js'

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

const ORDER = { fold: 0, check: 1, call: 1 }, FEW = 8      // FEW: so many rows have room beside a table (table.js, app.css)
/** Folding, checking or calling, then the bets by their size. 5.41 itself lists the sizes first that it has learned. */
const inOrder = (choices) => arr(choices).map(obj).sort((a, b) => (ORDER[a.type] ?? 2) - (ORDER[b.type] ?? 2) || (num(a.amount) ?? 0) - (num(b.amount) ?? 0))
/** Of many choices the ones that matter: the chosen one, the best estimate, what is taken most often, and what is no bet. The chosen one stands first, then what is taken most often, then the better estimate. */
function foremost(list) {
  const best = list.reduce((a, c) => (num(c.ev) !== null && (!a || c.ev > a.ev) ? c : a), null), by = (rank) => (a, b) => rank(b) - rank(a) || (num(b.share) ?? 0) - (num(a.share) ?? 0) || (num(b.ev) ?? 0) - (num(a.ev) ?? 0)
  return list.slice().sort(by((c) => (c.chosen ? 4 : c === best ? 3 : c.share > 0 ? 2 : c.type !== 'raise' ? 1 : 0))).slice(0, FEW).sort(by((c) => (c.chosen ? 1 : 0)))
}
/** Chance alone easily makes a difference of twice its standard error, seldom one of three times. The study library judges by the same rule. */
const canBeChance = (by, noise) => noise > 0 && Math.abs(by) <= 2 * noise
/** Why a small difference says nothing. On a solved river nothing is left to chance, but the solution is not followed to its very end. */
const unclear = (d) => (d.method === 'solved' ? 'the solution is not exact enough to tell' : 'such a difference can be chance')

/**
 * Bars from the line that stands for zero. In big blinds zero is folding; with prizes the values are shares of the prize pool.
 * The name stands beside every bar, so the colour is never needed to tell them apart. 5.41 also tells how sure each value is:
 * a thin line over the end of its bar. A practice opponent has no values; its bars show how often it does what.
 */
const OWN = 'Your choice is not one of those that the solver considers here. It was valued just for this comparison.', RARE = ' The solver never makes this raise itself and only estimates how the others would answer it, so take this value with care.'
export class Choices {
  /** full: there is room for words: how often a choice is taken, how far away the next best one was, and why not always the best is taken */
  constructor(full = true) {
    this.unit = el('p', { class: 'unit' }); this.rows = el('ul', { class: 'choices' }); this.note = el('p', { class: 'unit' }); this.mix = el('p', { class: 'unit' }); this.full = full; this.open = false; this.last = []
    this.gain = el('span'); this.heads = el('div', { class: 'heads', 'aria-hidden': 'true', hidden: true }, el('span'), this.gain, el('span', {}, 'taken'), el('span', {}, 'learned'))
    this.more = el('button', { type: 'button', class: 'btn quiet rest', 'aria-expanded': 'false', hidden: true, onclick: () => { this.open = !this.open; this.update(...this.last) } })
    this.node = el('div', { class: 'why', 'data-full': full }, this.unit, ...(full ? [this.heads] : []), this.rows, ...(full ? [this.more, this.note, this.mix] : []))
  }
  /** allInAt: the whole bet that is all-in, when the caller knows it. word: what the tick stands for. */
  update(decision, table, { allInAt = null, word = 'chosen' } = {}) {
    const d = obj(decision), size = num(d.bb) ?? obj(table).bb, plays = !!d.style, all = inOrder(d.choices).filter((c) => num(plays ? c.share : c.ev) !== null), key = [d.id, d.hand, d.style, d.mode, d.method, this.open].join('|') + '|' + all.map((c) => [c.type, c.amount, c.ev, c.share, c.learned, c.se, c.noise, c.chosen]).join(); this.last = [decision, table, { allInAt, word }]
    if (key === this.key) return
    this.key = key
    const many = all.length > FEW, list = many && !(this.full && this.open) ? foremost(all) : all, prize = d.evUnit === 'prize', reach = (c) => num(c.se) ?? 0, low = plays ? 0 : Math.min(0, ...list.map((c) => c.ev - reach(c))), high = plays ? 100 : Math.max(0, ...list.map((c) => c.ev + reach(c))), span = high - low || 1, zero = -low / span, at = (x) => (x - low) / span * 100 + '%'
    const lead = (older(d.mode) ? 'Solver ' + d.mode + ': ' : '') + (many ? FEW + ' of ' + all.length + ' choices: ' : ''), mixed = plays || all.some((c) => num(c.share) !== null), learned = this.full && !plays && d.learned !== false && all.some((c) => num(c.learned) !== null)
    put(this.unit, !list.length ? 'No values for this decision' : plays ? this.full ? 'This player does not calculate. How often it does each of these in such a place:' : 'Practice opponent: how often it does what'
      : this.full ? (prize ? 'Expected share of the prize pool in percent' : 'Expected gain in big blinds, compared with folding') + (learned ? '. Taken: how often it chooses this now. Learned: how often it would by heart, before calculating.' : mixed ? ', and how often it is taken' : '')
        : lead ? lead + (prize ? 'share of the prizes' : 'gain in BB') + (mixed ? ', how often taken' : '') : (prize ? 'Share of the prizes' : 'Expected gain in BB') + (mixed ? ', and how often taken' : ''))
    attr(this.rows, 'data-shares', mixed); attr(this.rows, 'data-learned', learned); attr(this.rows, 'data-plays', plays); show(this.heads, learned); put(this.gain, prize ? '%' : 'BB'); show(this.more, many); attr(this.more, 'aria-expanded', String(this.open)); put(this.more, this.open ? 'Show only the most important ' + FEW : 'Show all ' + all.length + ' choices by size')
    const top = num(allInAt) ?? allInOf(d, obj(table)), bet = unbet(d)
    keyed(this.rows, list, (c) => c.type + c.amount, () => {
      const name = el('span', { class: 'name' }), bar = el('i'), axis = el('u'), sure = el('s'), value = el('span', { class: 'value' }), share = el('span', { class: 'share' }), before = el('span', { class: 'share' }), tick = icon('check'), track = el('span', { class: 'track' }, axis, bar, sure)
      return { node: el('li', {}, tick, name, track, value, share, before), name, track, bar, axis, sure, value, share, before, tick }
    }, (row, c) => {
      const allIn = c.type === 'raise' && (c.allIn === true || (c.chosen && d.allIn === true) || c.amount === top), name = choiceName(c, size, allIn, bet, all), n = num(c.share) === null ? null : times(c.share), short = (x) => (x ? x + '%' : 'never'), worth = plays ? n : c.ev, from = Math.min(0, worth)
      put(row.name, name); put(row.value, plays ? '' : prize ? two(c.ev) : signed(c.ev)); show(row.value, !plays); put(row.share, n === null ? '' : n && this.full && !learned ? n + ' of 100 times' : short(n)); show(row.share, mixed); put(row.before, learned ? short(times(num(c.learned) ?? 0)) : ''); show(row.before, learned)
      attr(row.node, 'data-chosen', !!c.chosen); attr(row.node, 'data-never', n === 0 && !c.chosen); attr(row.node, 'data-below', worth < 0)
      attr(row.node, 'aria-label', name + ': ' + (plays ? n ? n + ' of 100 times' : 'never' : (prize ? two(c.ev) + ' percent' : signed(c.ev) + ' big blinds') + (reach(c) >= 0.005 ? ', give or take ' + two(reach(c)) : '') + (n === null ? '' : n ? ', taken ' + n + ' of 100 times' : ', never taken') + (learned ? ', learned ' + times(num(c.learned) ?? 0) : '')) + (c.chosen ? ', ' + word : ''))
      row.bar.dataset.kind = colourOf(c, all); row.bar.style.left = at(from); row.bar.style.width = Math.abs(worth) / span * 100 + '%'; row.axis.style.left = zero * 100 + '%'; show(row.sure, !plays && reach(c) / span >= 0.01); row.sure.style.left = at(worth - reach(c)); row.sure.style.width = 2 * reach(c) / span * 100 + '%'; attr(row.track, 'title', row.sure.hidden ? null : 'The thin line: chance can easily move this estimate by ' + two(reach(c)) + (prize ? ' points' : BB) + ' up or down')
    })
    if (!this.full) return
    const [note, ahead] = plays ? ['', 0] : this.compare(d, all, size, prize, top); put(this.note, note); show(this.note, !!note && word === 'chosen')
    // 5.40 and 5.41: what they mostly take is not always the choice with the best number
    const usual = usually(all), own = all.find((c) => c.also === true), behind = !!usual && all.some((c) => c !== own && c.ev > usual.ev + 0.005), known = d.learned !== false      // own: a size of the user that the solver never takes
    const mixes = !plays && mixed && (all.filter((c) => c.share > 0).length > 1 || (known && (behind || (ahead < 0 && word === 'chosen')))); show(this.mix, mixes || !!own)
    const said = OWN + (own?.rare === true ? RARE : '')
    put(this.mix, !mixes ? said : (own ? said + ' ' : '') + 'The solver mixes its play so that it cannot be read' + (known ? ', and it also follows what it has learned' : '') + '. So it does not always take the best estimate.')
  }
  /** ["The next best choice, call, looked 0.80 BB worse.", 0.8]. With 5.41 also whether chance alone can explain it; one of the two is the best of all, and noise belongs to the difference to that one. */
  compare(d, list, size, prize, top = null) {
    const chosen = list.find((c) => c.chosen), next = list.filter((c) => c !== chosen).sort((a, b) => b.ev - a.ev)[0]
    if (!chosen || !next) return ['', 0]
    const by = chosen.ev - next.ev, ahead = Math.abs(by) < 0.005 ? 0 : by, name = choiceName(next, size, next.type === 'raise' && (next.allIn === true || next.amount === top), unbet(d), list).toLowerCase() + (next.type === 'raise' ? BB : ''), far = two(Math.abs(by)) + (prize ? ' points' : BB), noise = num((by < 0 ? chosen : next).noise) ?? Math.hypot(num(chosen.se) ?? 0, num(next.se) ?? 0), why = unclear(d)
    return [(ahead < 0 ? 'By the estimate alone, ' + name + ' looked ' + far + ' better.' : 'The next best choice, ' + name + (ahead ? ', looked ' + far + ' worse.' : ', looked just as good.')) + (ahead && canBeChance(by, noise) ? ' ' + why[0].toUpperCase() + why.slice(1) + '.' : ''), ahead]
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
/** The choice that 5.40 or 5.41 takes most often */
const usually = (choices) => arr(choices).reduce((a, c) => (obj(c).share > (a ? a.share : 0) ? c : a), null)
/** How often the solver itself takes what the user did: most often, often (25 of 100 times or more), or null. */
function habit(d) {
  const own = arr(d.choices).map(obj).find((c) => c.type === d.type && (c.amount || 0) === (d.amount || 0))
  return !own ? null : own === usually(d.choices) ? 'takes your choice most often' : own.share >= 25 ? 'often takes your choice too' : null
}
/** The loss that is really held against a decision, by the same rules as in the study library. 5.41 also says how sure it is: what can be chance is no mistake, and neither is what it often does itself, unless that costs more than a small mistake (dear). What the learned strategy does itself counts as a small mistake at most (counts). */
export const lossOf = (x) => { const d = obj(x), loss = num(d.loss) ?? 0; return num(d.noise) !== null && (canBeChance(loss, d.noise) || (habit(d) && d.dear !== true)) ? 0 : num(d.counts) ?? loss }
/** Is it certain that something else was better? The same rule as in the study library (isClear): a solved river needs more, and a raise that the solver never makes itself is never certain. */
const certain = (d, loss, noise) => loss > (d.method === 'solved' ? 5 : 3) * noise && !arr(d.choices).map(obj).some((c) => c.rare === true && c.type === d.type && (c.amount || 0) === (d.amount || 0))
/** What the solver thinks of a decision of the user, in calm words. x: an entry of "review", or a decision "by you" */
export function verdict(x, bigBlind) {
  const d = obj(x), best = obj(d.best), loss = num(d.loss)
  if (loss === null || !best.type) return 'The solver has no estimate for this decision.'
  if (best.type === d.type && (best.amount || 0) === (d.amount || 0)) return 'The solver saw nothing better.'
  const other = wouldDo(best, bigBlind, best.allIn === true, unbet(d)), too = habit(d), far = two(loss) + (d.evUnit === 'prize' ? '% of the prizes' : BB), noise = num(d.noise)
  if (loss < 0.005) return 'To ' + other + ' looked just as good to the solver.'
  if (canBeChance(loss, noise)) return 'To ' + other + ' looked ' + far + ' better, but ' + unclear(d) + '.' + (too ? ' The solver ' + too + '.' : '')
  if (noise !== null && too) return d.dear === true ? 'To ' + other + ' looked better to the solver. Estimated loss: ' + far + (certain(d, loss, noise) ? '.' : ', but that is not certain.') + ' The solver ' + too + ', but here its own calculation speaks against it.' : 'By the estimate alone, to ' + other + ' looked ' + far + ' better. But the solver ' + too + '.'
  if (num(d.counts) !== null) return 'By the estimate alone, to ' + other + ' looked ' + far + ' better. But the strategy that the solver has learned often plays like you here, so no more than a small mistake is counted.'
  return (too ? 'By the estimate alone, to ' + other + ' looked better. But the solver ' + too + '.' : 'To ' + other + ' looked better to the solver.') + ' Estimated loss: ' + far + (noise === null || certain(d, loss, noise) ? '.' : loss <= 3 * noise && d.method !== 'solved' ? ', probably not by chance.' : ', but that is not certain.')
}

/** How the numbers of a decision came about, in words. */
function basisOf(d) {
  const old = d.mode === '5.39', n = whole(d.samples), hands = n + ' calculated hands' + (old ? '' : ', each played to its end')
  if (d.method === 'solved') return 'the river between two players, solved in ' + n + ' rounds for the hands that both can hold, ' + (num(d.gap) >= 0.0005 ? (d.gap * 100).toFixed(1) + '% of the pot' : 'less than 0.1% of the pot') + ' away from the exact solution'
  if (d.method === 'exact') return 'every hand that the opponent can still hold, calculated exactly'
  if (d.exact) return 'every possible hand of the opponent, ' + n + ' in all'
  return num(d.samples) ? hands : d.by === 'you' && !arr(d.choices).length ? 'nothing, because the solver did not answer in time' : 'nothing to calculate, there was only one choice'
}
/** With prizes a lost chip counts more than a won one. */
const riskOf = (x) => (x >= 1.005 ? 'a lost chip counts ' + two(x) + ' times as much as a won one, so the solver is more careful' : 'a lost chip counts as much as a won one')

/** A list of facts, each with its name in front. What has no words is not shown. */
export class Facts {
  constructor(...names) { this.node = el('dl', { class: 'facts' }); this.lines = {}; for (const name of names) this.add(name) }
  add(name) { const value = el('dd'), node = el('div', {}, el('dt', {}, name), value); this.node.append(node); return this.lines[name] = { node, value } }
  tell(name, words) { const { node, value } = this.lines[name]; show(node, !!words); put(value, words || '') }
  /** How the numbers of a decision came about. The solver is named when it was an older one: the newest one stands in the line at the top. nameOf(seat) */
  origin(d, nameOf) {
    this.tell('Calculated by', !d.style && older(d.mode) && solverName(d.mode)); this.tell('Based on', !d.style && basisOf(d))
    this.tell('Risk', num(d.risk) !== null && riskOf(d.risk)); this.tell('Adjusted to', listed(arr(d.adapted).filter((seat) => num(seat) !== null).map(nameOf)))
  }
}

/** Everything about one decision. facts: more lines for the list at the end, [name, ...] */
export class DecisionView {
  constructor(more = []) {
    const tag = (title) => { const text = el('span'), node = el('p', { class: 'tag', hidden: true }, icon('info'), el('span', {}, el('b', {}, title), text)); return { node, text } }
    this.headline = el('h2'); this.when = el('p', { class: 'when' }); this.choices = new Choices(); this.yours = tag('Your decision. '); this.close = tag('Close decision. '); this.rare = tag('Rare situation. ')
    this.facts = new Facts('Player', 'Calculated by', 'Decision time', 'Based on', 'Risk', 'Adjusted to', 'Others can hold'); this.more = more.map((name) => this.facts.add(name)); this.known = {}
    this.node = el('section', { class: 'decision' }, this.headline, this.when, this.choices.node, this.yours.node, this.close.node, this.rare.node, this.facts.node)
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
    show(this.choices.node, !!d); show(this.facts.node, !!d); if (!d) { for (const t of [this.yours, this.close, this.rare]) show(t.node, false); return }
    const old = d.mode === '5.39', own = d.by === 'you', { facts } = this, nameOf = (seat) => this.known.names[seat] || 'Seat ' + (seat + 1), style = str(d.style)
    this.choices.update(d, table, { word: own ? 'your choice' : 'chosen' })
    show(this.yours.node, own); put(this.yours.text, own ? verdict(d, num(d.bb) ?? table.bb) : ''); show(this.close.node, !!d.close); put(this.close.text, d.mode === NEWEST ? 'The solver often takes more than one choice here, each at least 25 of 100 times.' : 'At first it was not clear which choice is best, so the solver calculated ' + (old ? 'twice' : 'four times') + ' as many hands.')
    show(this.rare.node, d.learned === false); put(this.rare.text, 'The solver met nothing like it while it learned, so only the estimates counted.')
    facts.tell('Player', style && (styleName(style) ? styleName(style) + ', a practice opponent: ' + OPPONENTS[style][1] : 'a practice opponent')); facts.origin(d, nameOf); facts.tell('Others can hold', holding(d.assumed, nameOf).join('\n'))
    facts.tell('Decision time', num(d.ms) !== null && ms(d.ms) + (num(d.solverMs) !== null ? (d.tries > 1 ? ' with ' + d.tries + ' tries. In the last one' : ', of which') + ' the solver needed ' + ms(d.solverMs) : '') + (num(d.waitMs) >= 1 ? ' and waiting ' + ms(d.waitMs) : '') + (num(d.less) ? '. It calculated less than usual, because answers came too late' : ''))
  }
}
