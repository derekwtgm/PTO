// The 169 kinds of starting hands as a square of 13 by 13 fields: pairs from corner to corner, two cards of one suit above them, of two suits below them.
// The same square shows what a solver does with every hand (coloured parts), how much of every hand is in a range (how high a field is filled) and what a hand
// is worth (numbers). Nobody needs the colours for it: an action that costs more chips stands higher in its field, and every field says its name and its numbers.
import { BB, obj, arr, num, el, svg, put, attr, show, keyed, signed, listed, choiceName } from './kit.js'
import { times } from './decision.js'

// ---- hands and their numbers (docs/design-6.14.md 1): a card is rank x 4 + suit, 1,326 pairs of cards, 169 kinds of hands

const RANKS = '23456789TJQKA', ONE = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'jack', 'queen', 'king', 'ace'], MANY = ONE.map((x) => x + (x === 'six' ? 'es' : 's'))
/** The kinds of hands by their number: { h, name: 'AKs', words: 'ace king suited', combos: the numbers of its pairs of cards } */
export const KINDS = Array.from({ length: 169 }, (_, h) => {
  const a = Math.floor(h / 13), b = h % 13, high = Math.max(a, b), low = Math.min(a, b)
  return { h, name: RANKS[high] + RANKS[low] + (a === b ? '' : a > b ? 's' : 'o'), words: a === b ? 'pair of ' + MANY[a] : ONE[high] + ' ' + ONE[low] + (a > b ? ' suited' : ' offsuit'), combos: [] }
})
/** The pairs of cards by their number: [higher card, lower card] */
export const COMBOS = []
export const kindOf = (x, y) => { const a = Math.max(x >> 2, y >> 2), b = Math.min(x >> 2, y >> 2); return a === b || (x & 3) === (y & 3) ? a * 13 + b : b * 13 + a }
for (let x = 1; x < 52; x++) for (let y = 0; y < x; y++) { KINDS[kindOf(x, y)].combos.push(COMBOS.length); COMBOS.push([x, y]) }
/** "Ah": a card as it is written in a text */
export const cardName = (card) => RANKS[card >> 2] + 'cdhs'[card & 3]
export const comboOf = (x, y) => (x > y ? x * (x - 1) / 2 + y : y * (y - 1) / 2 + x)
/** The groups that can be chosen with one press */
export const GROUPS = { pairs: (h) => h % 14 === 0, suited: (h) => Math.floor(h / 13) > h % 13, offsuit: (h) => Math.floor(h / 13) < h % 13 }

/**
 * One number for each kind of hand. list: 169 numbers, or 1,326 for the pairs of cards; weights (as many): how much each of them counts. known(x): is x a number of a hand that exists?
 * What has no weight at all is counted equally, because the field still says what would be done with it. null: not one hand of this kind exists.
 */
export function byKind(list, weights = null, known = (x) => x !== null && x >= 0) {
  if (list.length === 169) return list.map((x) => (known(x) ? x : null))
  return KINDS.map(({ combos }) => {
    const there = combos.filter((c) => known(list[c])); if (!there.length) return null
    const all = weights ? there.reduce((n, c) => n + weights[c], 0) : 0
    return all > 0 ? there.reduce((n, c) => n + list[c] * weights[c], 0) / all : there.reduce((n, c) => n + list[c], 0) / there.length
  })
}
/** How many percent of all hands a range is. weights: 0 to 1, 169 or 1,326 of them */
export const percentOf = (weights) => (weights.length === 169 ? KINDS.reduce((n, k) => n + k.combos.length * weights[k.h], 0) : weights.reduce((n, w) => n + w, 0)) / 13.26

// ---- what stands in the fields. A field: { parts: [{ colour, share, high }] from left to right (0 to 1), note: a short text in it, words, quiet: 0 to 2 }

const between = (from, to, x) => 'color-mix(in oklab, ' + to + ' ' + Math.round(x * 100) + '%, ' + from + ')', dim = (colour, percent) => 'color-mix(in srgb, ' + colour + ' ' + Math.round(percent) + '%, var(--panel-2))'
/** The colour and the height of every action. Several raises go from orange to red and stand higher the larger they are. The colours are mixed so dark that white letters can be read on them. */
export function tones(choices) {
  const raises = arr(choices).filter((c) => c.type === 'raise').map((c) => c.amount).sort((a, b) => a - b)
  return arr(choices).map((c) => { if (c.type !== 'raise') return c.type === 'fold' ? { colour: dim('var(--fold)', 94), high: 0.2 } : { colour: dim('var(--call)', 74), high: 0.6 }; const x = raises.length > 1 ? raises.indexOf(c.amount) / (raises.length - 1) : 1; return { colour: dim(between('var(--small)', 'var(--raise)', x), 56 + 36 * x), high: 0.8 + 0.2 * x } })
}
const often = (share) => times(share * 100) + ' of 100 times', FADED = [100, 50, 18]      // what the player seldom has here is drawn paler, what they hardly ever have almost disappears
/**
 * What is done with every hand. strategy: { choices, shares: for every choice the hands, in thousandths }, held: how much of each hand the player still has (as many numbers as there are hands) or null.
 * name(choice): its words. board: the shared cards. played: the kinds of hands whose moves were not learned but played out. unknown: what is said about a hand without numbers.
 */
export function mixed({ choices, shares }, { name, board = [], held = null, played = [], unknown = 'never learned' }) {
  const tone = tones(choices), sums = shares.map((list) => byKind(list, held)), left = held && byKind(held), order = choices.map((c, i) => i).sort((a, b) => tone[b].high - tone[a].high), most = left ? Math.max(...left) || 1 : 1
  return KINDS.map(({ h, combos }) => {
    const all = sums.reduce((n, list) => n + (list[h] ?? 0), 0); if (combos.every((c) => COMBOS[c].some((x) => board.includes(x)))) return { parts: [], words: 'cannot be held here, the cards lie on the table', quiet: 2 }; if (!all) return { parts: [], note: '?', words: unknown, quiet: 1 }
    const parts = order.map((i) => ({ i, share: (sums[i][h] ?? 0) / all })).filter((p) => p.share > 0), has = left ? left[h] / most : 1, quiet = has < 0.04 ? 2 : has < 0.25 ? 1 : 0
    return { parts: parts.map(({ i, share }) => ({ ...tone[i], share, ...(quiet && { colour: dim(tone[i].colour, FADED[quiet]) }) })), words: listed(parts.slice().sort((a, b) => b.share - a.share).map((p) => name(choices[p.i]) + ' ' + often(p.share))) + (played.includes(h) ? ', played out' : '') + (quiet ? quiet > 1 ? ', hardly ever held here' : ', seldom held here' : ''), quiet }
  })
}
const GOLD = dim('var(--gold)', 52), SLATE = dim('var(--edge)', 88)
/** How much of every hand is in a range: 169 weights from 0 to 1. The field is filled as high as its weight, and says a part of it as a number. */
export const shaded = (weights) => KINDS.map(({ h }) => { const w = weights[h], n = times(w * 100); return { parts: w > 0 ? [{ colour: GOLD, share: 1, high: w }] : [], note: n > 0 && n < 100 ? String(n) : '', words: !n ? 'not in the range' : n === 100 ? 'in the range' : 'in the range ' + n + ' of 100 times' } })
/** Numbers with a sign: what is above zero is warm and what is below it is cold, the farther away the higher. write(x): the short text, say(x): the words */
export function valued(values, { write = (x) => signed(x), say = (x) => signed(x) + ' big blinds' } = {}) {
  const top = Math.max(1e-9, ...values.map((x) => Math.abs(x ?? 0)))
  return KINDS.map(({ h }) => { const x = values[h]; return x === null ? { parts: [], words: 'not known', quiet: 1 } : { parts: [{ colour: x < 0 ? SLATE : GOLD, share: 1, high: Math.min(1, Math.sqrt(Math.abs(x) / top)) }], note: write(x), words: say(x) } })
}
/** The words of an action in a field: "raise to 2.5 BB" */
export const inField = (choice, size, most, bet) => choiceName(choice, size, choice.type === 'raise' && choice.amount >= most, bet).toLowerCase() + (choice.type === 'raise' ? BB : '')

// ---- the square

/** What a press on the name of a row or a column paints: "KK and KQs to K2s". The hands on the other side of the pair belong to the higher card. */
const lineOf = (row, r) => { const hand = (low) => KINDS[row ? r * 13 + low : low * 13 + r].name; return hand(r) + (r ? ' and ' + hand(r - 1) + (r > 1 ? ' to ' + hand(0) : '') : '') }
export const EXPLAINED = 'T stands for ten, s for two cards of one suit, o for two cards of different suits.'

/**
 * label: what the square shows. pick(h): a field was pressed. edit: the square can be painted: { weight(): of the brush, 0 to 1; level(h): what the field has now; paint([h, …], weight): changes fields; done(): the brush was lifted }.
 * The square is one stop for the Tab key; arrows, Home, End, Page up and Page down go through it, Space or Enter presses a field, and with Shift the arrows paint along.
 */
export class Matrix {
  constructor({ label = '', pick = null, edit = null } = {}) {
    this.pick = pick; this.edit = edit; this.cells = []; this.views = Array(169); this.chosen = null; this.over = null; this.here = [0, 0]; this.stroke = null; this.idle = EXPLAINED
    const field = (h) => { const mix = el('span', { class: 'mix' }), note = el('small'), node = el('button', { type: 'button', class: 'combo', role: 'gridcell', tabindex: '-1', 'data-h': h }, mix, el('b', {}, KINDS[h].name), note); this.views[h] = { node, mix, note, key: '' }; return node }
    const head = (r, row) => el('button', { type: 'button', class: 'line-head', role: row ? 'rowheader' : 'columnheader', tabindex: '-1', 'data-line': row ? 'row' : 'column', 'data-r': r, 'aria-label': lineOf(row, r), title: lineOf(row, r) }, RANKS[r])
    const ranks = Array.from({ length: 13 }, (_, i) => 12 - i)
    this.grid = el('div', { class: 'matrix', role: 'grid', 'aria-label': label, 'aria-multiselectable': edit ? 'true' : null, 'data-edit': !!edit }, edit ? el('div', { role: 'row' }, el('span', { role: 'columnheader', 'aria-label': 'Hands' }), ranks.map((r) => head(r, false))) : null, ranks.map((r) => el('div', { role: 'row' }, edit ? head(r, true) : null, ranks.map((c) => field(r * 13 + c)))))
    this.said = el('p', { class: 'matrix-said', 'aria-hidden': 'true' }); this.legend = el('ul', { class: 'legend', hidden: true }); this.node = el('div', { class: 'matrix-box' }, this.grid, this.said, this.legend)
    this.rows = [...this.grid.children].map((row) => [...row.children].filter((x) => x.matches('button'))); this.stop = this.views[168].node; this.stop.tabIndex = 0; this.listen()
  }
  name(label) { attr(this.grid, 'aria-label', label) }

  /** cells: 169 fields (above) by the number of the hand. chosen: the hand that is looked at. mine: hands with a frame, called own (words). legend: [{ colour, name, text }]. idle: what the line below says while nothing is pointed at. */
  update(cells, { chosen = null, mine = [], own = 'your hand', legend = [], idle = EXPLAINED } = {}) {
    this.cells = cells; this.chosen = chosen; this.idle = idle
    cells.forEach((cell, h) => {
      const v = this.views[h], key = JSON.stringify([cell, chosen === h, mine.includes(h)]); if (v.key === key) return; v.key = key
      v.mix.replaceChildren(...arr(cell.parts).map((p) => { const i = el('i'); i.style.background = p.colour; i.style.width = p.share * 100 + '%'; i.style.height = p.high * 100 + '%'; return i }))
      put(v.note, cell.note); attr(v.node, 'data-quiet', cell.quiet || null); attr(v.node, 'data-mine', mine.includes(h)); attr(v.node, 'aria-selected', String(this.edit ? arr(cell.parts).length > 0 : chosen === h)); attr(v.node, 'aria-label', KINDS[h].name + ', ' + KINDS[h].words + ': ' + cell.words + (mine.includes(h) ? ', ' + own : ''))
    })
    keyed(this.legend, legend, (x) => x.name, () => { const mark = el('i', { class: 'swatch' }), name = el('span'), text = el('b'); return { node: el('li', {}, mark, name, text), mark, name, text } }, (v, x) => { v.mark.style.background = x.colour; put(v.name, x.name); put(v.text, x.text) }); show(this.legend, legend.length > 0); this.say()
  }
  /** The line below: the field under the pointer, else the one that is chosen */
  say() { const h = this.over ?? this.chosen, cell = this.cells[h]; put(this.said, cell ? KINDS[h].name + ': ' + cell.words + '.' : this.idle) }

  listen() {
    const { grid } = this, of = (node) => { const field = node?.closest?.('.combo'); return field && grid.contains(field) ? Number(field.dataset.h) : null }, look = (h) => { if (h !== this.over) { this.over = h; this.say() } }
    grid.addEventListener('pointerover', (e) => look(of(e.target))); grid.addEventListener('pointerleave', () => look(null))
    grid.addEventListener('focusin', (e) => { this.stop.tabIndex = -1; this.stop = e.target; this.stop.tabIndex = 0; if (e.target.matches(':focus-visible')) look(of(e.target)) }); grid.addEventListener('focusout', () => look(null))
    grid.addEventListener('click', (e) => {
      const line = e.target.closest('.line-head'), h = of(e.target); if (line) this.line(line.dataset.line, Number(line.dataset.r)); if (h === null) return
      if (!this.edit) this.pick?.(h); else if (e.detail === 0) { this.edit.paint([h], this.other(h)); this.edit.done() }      // a press with a key; the mouse has painted already
    })
    grid.addEventListener('keydown', (e) => {
      const row = this.rows.findIndex((r) => r.includes(e.target)), at = row < 0 ? -1 : this.rows[row].indexOf(e.target), last = this.rows.length - 1, off = this.edit ? 1 : 0, col = row === 0 && off ? at + 1 : at; if (row < 0 || e.ctrlKey || e.altKey || e.metaKey) return      // the first line has no field above the names of the rows
      const to = { ArrowRight: [row, col + 1], ArrowLeft: [row, col - 1], ArrowDown: [row + 1, col], ArrowUp: [row - 1, col], Home: [row, off], End: [row, 99], PageUp: [off, col], PageDown: [last, col] }[e.key]; if (!to) return
      e.preventDefault(); const next = this.rows[Math.max(0, Math.min(last, to[0]))], shift = next === this.rows[0] && off ? 1 : 0, field = next[Math.max(0, Math.min(next.length - 1, to[1] - shift))], from = of(e.target), h = of(field); field.focus()
      if (this.edit && e.shiftKey && from !== null && h !== null && h !== from) { this.edit.paint([h], this.edit.level(from)); this.edit.done() }      // painting along: the next field gets what the last one has
    })
    if (!this.edit) return
    let last = null
    const paint = (x, y) => { const h = of(document.elementFromPoint(x, y)); if (h === null || this.stroke.seen.has(h)) return; this.stroke.seen.add(h); look(h); this.edit.paint([h], this.stroke.weight) }
    grid.addEventListener('pointerdown', (e) => { const h = of(e.target); if (h === null || e.button) return; this.stroke = { weight: this.other(h), seen: new Set() }; last = [e.clientX, e.clientY]; grid.setPointerCapture(e.pointerId); paint(...last) })
    grid.addEventListener('pointermove', (e) => { if (!this.stroke) return; const [x, y] = last, n = Math.ceil(Math.hypot(e.clientX - x, e.clientY - y) / 8); for (let i = 1; i <= n; i++) paint(x + (e.clientX - x) * i / n, y + (e.clientY - y) * i / n); last = [e.clientX, e.clientY] })      // a quick hand leaves out fields: every field on the way counts
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture']) grid.addEventListener(end, () => { if (this.stroke) { this.stroke = null; this.edit.done() } })
  }
  /** What a press does with a field: it gets the weight of the brush, and when it has that already it is taken out. */
  other(h) { const weight = this.edit.weight(); return Math.abs(this.edit.level(h) - weight) < 0.0005 ? 0 : weight }
  /** The same for many fields: only when all of them have the weight of the brush they are taken out. */
  all(list) { const weight = this.edit.weight(); this.edit.paint(list, list.every((h) => Math.abs(this.edit.level(h) - weight) < 0.0005) ? 0 : weight); this.edit.done() }
  line(what, r) { this.all(Array.from({ length: r + 1 }, (_, low) => (what === 'row' ? r * 13 + low : low * 13 + r))) }
}

/** The square as a small picture without words, for a place beside a text that says the most important. weights: 169 numbers from 0 to 1 */
export function picture(weights) {
  const levels = [0.2, 0.4, 0.6, 0.8, 1], fields = (list) => list.map(({ h }) => 'M' + (12 - h % 13) + ' ' + (12 - Math.floor(h / 13)) + 'h.86v.86h-.86z').join('')
  return svg('svg', { class: 'matrix-small', viewBox: '0 0 12.86 12.86', 'aria-hidden': 'true' }, svg('path', { class: 'none', d: fields(KINDS) }), ...levels.map((top, i) => svg('path', { d: fields(KINDS.filter(({ h }) => weights[h] > (levels[i - 1] ?? 0) && weights[h] <= top)), opacity: top })))
}
