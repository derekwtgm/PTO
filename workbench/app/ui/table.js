// One poker table: where the seats go, how big everything can be, and the drawing itself.
import { DASH, STREET, obj, arr, num, str, el, icon, setIcon, put, attr, show, able, keyed, whole, nth, ms, bb, BB, said, saidYou, colourOf, handWords, cardLine, POSITION, Card, letter } from './kit.js'
import { Choices, sentence, earlier } from './decision.js'

// ---- sizes. All in "em" of the table's own letter size, so one number makes a table bigger or smaller.

// named: the height of a seat with a line for the name of its player.
const PLATE = { w: 8.9, h: 3.75, named: 4.85 }, MIDDLE = { w: 10.6, h: 4.3 }, HEAD = 2.1, FOOT = 2.1, EDGE = 1.3, SLACK = 0.3, GAP = 0.4, SPACE = 0.8
/** Seats above, beside and below the board. Wide: one seat on each side of the board. Tall: the board has a row for itself. */
const WIDE = { 1: [1, 0, 0], 2: [0, 2, 0], 3: [0, 2, 1], 4: [1, 2, 1], 5: [1, 2, 2], 6: [2, 2, 2], 7: [2, 2, 3], 8: [3, 2, 3], 9: [3, 2, 4], 10: [4, 2, 4] }
const TALL = { 1: [[], [1]], 2: [[1], [1]], 3: [[1], [2]], 4: [[2], [2]], 5: [[1, 2], [2]], 6: [[1, 2], [2, 1]], 7: [[2, 2], [2, 1]], 8: [[2, 2], [2, 2]] }

const high = (named) => (named ? PLATE.named : PLATE.h)

/** The smallest free area for the seats, in em. */
function area(shape, seats, named) {
  if (shape === 'tall') { const [up, down] = TALL[seats] || TALL[8], rows = Math.max(up.length, down.length); return { w: 2 * PLATE.w + GAP, h: 2 * rows * (high(named) + GAP) + MIDDLE.h } }
  const [top, sides, bottom] = WIDE[Math.min(10, Math.max(1, seats))], most = Math.max(top, bottom)
  return { w: Math.max(most * PLATE.w + (most - 1) * GAP, (sides ? 2 * PLATE.w + 2 * SPACE : 0) + MIDDLE.w), h: (most ? 2 * (high(named) + GAP) : 0) + Math.max(high(named), MIDDLE.h) }      // the board is always in the middle, also when only one side has seats
}
/** The smallest whole table with its two lines of text, in em. */
export function needs(shape, seats, foot = true, named = false) { const a = area(shape, seats, named); return { w: a.w + EDGE, h: a.h + HEAD + (foot ? FOOT : EDGE / 2) + SLACK } }

/** The part of w x h px that the oval uses: a table is neither a long corridor nor a tower. More room stays free around it. */
export function oval(shape, seats, w, h, em, named = false) {
  const least = area(shape, seats, named), [flat, high] = shape === 'tall' ? [1.05, 1.5] : [2.15, 0.66]
  return { w: Math.min(w, Math.max(h * flat, least.w * em)), h: Math.min(h, Math.max(w * high, least.h * em)) }
}

/**
 * Centre of every seat in px, clockwise from the bottom, for a free area of w x h px and a letter size of em px.
 * The seats follow the edge of the table; when there is more room than needed they spread out.
 */
export function places(shape, seats, w, h, em, named = false) {
  const pw = PLATE.w * em, ph = high(named) * em, gap = GAP * em, mid = MIDDLE.h * em, out = [], reach = Math.max(0, (w - pw) / 2), x = (dx) => w / 2 + dx
  if (shape === 'tall') {
    const [up, down] = TALL[seats] || TALL[8], band = (h - mid) / 2 - gap      // band: free height above and below the board
    const row = (k, rows) => ph / 2 + (rows > 1 ? k * Math.max(ph + gap, (band - ph) / (rows - 1)) : 0)
    // the row at the end of the table is pulled in a little, so that the seats follow the round end
    const side = (count, k, rows) => count === 1 ? 0 : rows > 1 && k === 0 ? Math.max(pw / 2 + gap / 2, reach * 0.66) : reach
    const above = [], below = []
    up.forEach((count, k) => above.push({ y: row(k, up.length), dx: side(count, k, up.length), count }))
    down.forEach((count, k) => { const r = down.length - 1 - k; below.push({ y: h - row(r, down.length), dx: side(count, r, down.length), count }) })
    const left = [...below].reverse().concat([...above].reverse()), right = above.concat(below)
    for (const r of left) out.push([x(r.count === 1 ? 0 : -r.dx), r.y])
    for (const r of right) if (r.count > 1) out.push([x(r.dx), r.y])
    // one seat in the middle at an end: it stands between left and right in the clockwise order already
    return out
  }
  const [top, sides, bottom] = WIDE[Math.min(10, Math.max(1, seats))]
  const across = (count) => { const step = count < 2 ? 0 : Math.max(pw + gap, Math.min(reach * 2 * (count === 2 ? 0.46 : 0.8) / (count - 1), pw * 1.9)); return Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * step) }
  for (const dx of across(bottom).reverse()) out.push([x(dx), h - ph / 2])
  if (sides) out.push([x(-reach), h / 2])
  for (const dx of across(top)) out.push([x(dx), ph / 2])
  if (sides) out.push([x(reach), h / 2])
  return out
}

/** The same places, but the seat of the user gets the lowest one that is nearest to the middle. The others follow clockwise as before. */
export function turned(at, w, you) {
  if (you === null) return at
  const off = ([x]) => Math.abs(x - w / 2), low = at.reduce((best, p, i) => (p[1] > at[best][1] + 1 || (Math.abs(p[1] - at[best][1]) <= 1 && off(p) < off(at[best]) - 1) ? i : best), 0)
  return at.map((_, i) => at[(i + low - you + at.length) % at.length])
}

const LEAST = 10.4, ROOM = 1.06      // px: smaller letters cannot be read. The names of the players come when the letters stay a bit larger than that, and go only below it, so that a line of text more or less changes nothing
/** One table, drawn as large as its box allows, now and whenever the box changes. Returns the function that fits it again after its seats have changed. */
export function fitted(box, view) {
  const fit = () => {
    const w = box.clientWidth, h = box.clientHeight, seats = Math.max(2, view.seats.length); if (!w || !h) return
    // the user and one other player: one sits at the bottom, the other one opposite
    const rem = letter(), size = (shape, named = false) => { const n = needs(shape, seats, false, named); return Math.min(1.7 * rem, w / n.w, h / n.h) }, shape = seats > 8 || (size('wide') >= size('tall') && !(view.turned && seats === 2)) ? 'wide' : 'tall'
    const named = view.names && size(shape, true) >= LEAST * (view.named ? 1 : ROOM); view.layout({ em: Math.max(LEAST, size(shape, named)), shape, named })
  }
  new ResizeObserver(fit).observe(box); return fit
}

const SIDE = 20, BELOW = 15.4       // room for the values of eight choices, in rem; also in app.css
/**
 * How n tables fill w x h px best: columns, rows, letter size, shape of the tables and whether the values of the choices
 * fit beside or below each table. rem is the letter size of the page. When the tables would get too small to read,
 * they keep a readable size and the page scrolls. now: the plan in use, kept when it is nearly as good, so that a message
 * line that appears or goes away does not turn all tables around. names: the seats have names to show; they get a line for them where the letters stay large enough and the values of the choices keep their place.
 */
export function plan(n, seats, w, h, rem, now, names = false) {
  const least = Math.max(LEAST, 0.72 * rem), plain = planned(n, seats, w, h, rem, now, false), p = names && planned(n, seats, w, h, rem, now, true)
  return p && !p.height && (p.why !== 'none' || plain.why === 'none') && p.em >= least * (now && now.named ? 1 : ROOM) ? p : plain
}
function planned(n, seats, w, h, rem, now, named) {
  const gap = 0.8 * rem, most = (n >= 5 ? 1.32 : n >= 3 ? 1.4 : 1.65) * rem, least = Math.max(LEAST, 0.72 * rem)
  let best = null
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols), cw = (w - gap * (cols - 1)) / cols, ch = (h - gap * (rows - 1)) / rows, empty = cols * rows - n
    for (const shape of seats > 8 ? ['wide'] : ['wide', 'tall']) {
      const need = needs(shape, seats, true, named)
      for (const why of n <= 4 ? ['none', 'side', 'below'] : ['none']) {
        const em = Math.min(most, (cw - (why === 'side' ? SIDE * rem : 0)) / need.w, (ch - (why === 'below' ? BELOW * rem : 0)) / need.h)
        const tw = cw - (why === 'side' ? SIDE * rem : 0) - EDGE * em, th = ch - (why === 'below' ? BELOW * rem : 0) - (HEAD + FOOT) * em, o = oval(shape, seats, tw, th, em, named), full = o.w * o.h / (tw * th)
        const values = why === 'none' ? 0 : em >= 0.9 * rem ? (why === 'side' ? 0.54 : 0.4) : -9
        const score = em / rem + values - empty * 0.08 + full * 0.15 + (shape === 'wide' ? 0.05 : 0) - (em < least ? 9 : 0) + (now && now.cols === cols && now.shape === shape && now.why === why ? 0.15 : 0)
        if (!best || score > best.score) best = { score, cols, rows, em, shape, why, named, height: null }
      }
    }
  }
  if (best.em < least) {
    const fits = ['wide', 'tall'].map((shape) => { const need = needs(shape, seats, true, named), rows = Math.ceil(n / Math.max(1, Math.floor((w + gap) / (need.w * least + gap)))); return { cols: Math.ceil(n / rows), rows, shape, high: need.h * least } })
    const f = fits.reduce((a, b) => b.rows * b.high < a.rows * a.high ? b : a)
    best = { cols: f.cols, rows: f.rows, em: least, shape: f.shape, why: 'none', named, height: f.high }
  }
  return best
}

// ---- words

const STATE = { waiting: ['off', 'Not open yet'], dealing: ['busy', 'Dealing'], thinking: ['busy', null], acting: ['good', null], 'your-turn': ['busy', 'Your turn'], result: ['good', 'Hand finished'], held: ['warn', 'On hold'], paused: ['off', 'Paused'], stopped: ['off', 'Stopped'] }
/** Is this the seat that the user plays? */
export const isYou = (seat, table) => num(obj(table).you) !== null && seat === table.you
/** State of a table in a few words: [drawing, words] */
export function stateOf(table) {
  const t = obj(table), who = str(obj(arr(t.seats)[t.actor]).position, 'A player')
  if (t.status === 'thinking') return ['busy', who + ' is thinking']
  if (t.status === 'acting') { const last = obj(arr(t.actions).slice(-1)[0]); return ['good', isYou(last.seat, t) ? 'You have acted' : str(obj(t.decision).position || last.position, 'A player') + ' has acted'] }
  const [mark, words] = STATE[t.status] || ['off', str(t.text, 'State unknown')], won = t.status === 'result' && champion(t)
  return [mark, won ? happened(won) : words]
}

// Places of a tournament: { seat, you, place, shared, prize } for everybody who is out, and for the winner.
const placed = (x) => arr(obj(x).places).map(obj)
/** Who has won the tournament at this table; nobody while it goes on. */
export const champion = (table) => placed(obj(table).tournament).find((x) => x.place === 1)
/** What the user got in this tournament, as soon as that is certain. */
export const myPlace = (table) => placed(obj(table).tournament).find((x) => x.you)
const prizeWords = (x) => (x.prize === 100 ? 'all prizes' : x.prize ? x.prize + '% of the prizes' : 'no prize')
/** "3rd place, 20% of the prizes" */
const placeWords = (x) => (x.shared ? 'shared ' : '') + nth(x.place) + ' place, ' + prizeWords(x)
/** "Seat 2 is out", "You win the tournament" */
export const happened = (x) => (x.place === 1 ? (x.you ? 'You win' : 'Seat ' + (x.seat + 1) + ' wins') + ' the tournament' : x.you ? 'You are out' : 'Seat ' + (x.seat + 1) + ' is out')
/** "Seat 2 is out: 4th place, no prize", "You win the tournament: 50% of the prizes" */
export const outcome = (x) => happened(x) + ': ' + (x.place === 1 ? prizeWords(x) : placeWords(x))
/** A finished hand in a list: who won what, and who went out in it or won the tournament */
export const handText = (h) => [str(h.text, DASH), ...placed(h).sort((a, b) => b.place - a.place).map(outcome)].join('. ')
/** The place of a user who is out while the others play on, and how the last tournament ended: "Last winner: Seat 4. Your last result: 3rd place, 20% of the prizes." */
export function results(table) {
  const { lastWinner, last } = obj(obj(table).tournament), now = myPlace(table), over = champion(table), x = over ? now : last
  return [now && !over && outcome(now) + '.', lastWinner && 'Last winner: ' + lastWinner + '.', x && 'Your last result: ' + placeWords(x) + '.'].filter(Boolean).join(' ')
}

/** A table you put on hold yourself goes on; one that had a problem tries again. */
export const againWord = (held) => (obj(held).code === 'user' ? 'Continue' : 'Try again')

/** Is this action the bet that opens a round after the flop? The others that put in more are raises. */
const opens = (actions, a) => a.type === 'raise' && a.street !== 'preflop' && arr(actions).find((x) => obj(x).type === 'raise' && x.street === a.street) === a

/** What the small text on a seat says: [word, amount, tone]. x: the place of a player who is out */
function doing(seat, table, x) {
  const s = obj(seat), t = obj(table), size = (x) => bb(x, t.bb), won = arr(obj(t.result).winners).find((w) => obj(w).seat === s.seat)
  if (s.out) return ['out', x ? nth(x.place) : '', 'quiet']
  if (won) return ['wins', size(won.amount), 'won']
  if (s.folded) return ['folded', '', 'quiet']
  if (s.seat === t.actor && !t.result) return ['to act', num(s.bet) > 0 ? size(s.bet) : '', 'turn']
  if (s.allIn) return ['all-in', num(s.bet) > 0 ? size(s.bet) : '', 'all-in']
  if (t.result || !num(t.hand)) return ['', '', '']
  const last = arr(t.actions).filter((a) => obj(a).seat === s.seat && a.street === t.street).pop(), put_ = num(s.bet) > 0 ? size(s.bet) : ''
  if (last) return [{ check: 'checks', call: 'calls', raise: opens(t.actions, last) ? 'bets' : 'raises to' }[last.type] || '', put_, '']
  return put_ ? [num(s.bet) === num(t.straddle) ? 'straddle' : 'blind', put_, ''] : ['', '', '']
}

/** The forced bets as a sentence: "Blinds 0.5 and 1.0 BB, ante 0.1 BB from everybody, straddle 2.0 BB". In a tournament they are told in chips, like its levels. */
export function stakes(table) {
  const t = obj(table), chips = !!t.tournament, x = (n) => (chips ? whole(n) : bb(n, t.bb) + BB), ante = num(t.ante) && t.anteType !== 'none'
  return 'Blinds ' + (chips ? whole(t.sb) + '/' + whole(t.bb) : bb(t.sb, t.bb) + ' and ' + x(t.bb)) + (ante ? ', ante ' + x(t.ante) + (t.anteType === 'big' ? ' from the big blind for all' : ' from everybody') : ', no ante') + (num(t.straddle) ? ', straddle ' + x(t.straddle) : '')
}

// ---- one seat

class Seat {
  constructor() {
    this.pos = el('b', { class: 'pos' }); this.button = el('i', { class: 'dealer', title: 'Dealer button' }, 'D'); this.stack = el('span', { class: 'stack' })
    this.cards = [new Card(), new Card()]; this.word = el('span', { class: 'word' }); this.amount = el('b', { class: 'amount' }); this.words = el('span', { class: 'sr' }); this.you = el('span', { class: 'you', 'aria-hidden': 'true', hidden: true }, 'You')
    // Who sits there, and whether the solver has adjusted to this player: in words in a line of their own where the table has room for it, else as small signs that slip out of sight where they do not fit.
    this.who = el('span'); this.signs = [icon('adjust', 'adjusted'), icon('pawn')]; this.sign = icon('adjust', 'adjusted'); this.small = el('span', { class: 'signs' }, this.signs); this.third = el('span', { class: 'line who', 'aria-hidden': 'true' }, this.who, this.sign)
    this.node = el('li', { class: 'seat' }, el('span', { class: 'line', 'aria-hidden': 'true' }, this.pos, this.button, this.small, this.stack), el('span', { class: 'line', 'aria-hidden': 'true' }, el('span', { class: 'hole' }, this.cards.map((c) => c.node)), el('span', { class: 'does' }, this.word, this.amount)), this.third, this.words, this.you)
  }
  /** player: { name, words, practice } or null; used: the solver uses what it knows about this player */
  update(seat, table, showCards, player = null, used = false) {
    const s = obj(seat), t = obj(table), turn = s.seat === t.actor && !t.result, you = isYou(s.seat, t), held = arr(s.cards), open = showCards || turn || you || (obj(t.result).showdown && !s.folded), x = s.out && placed(t.tournament).find((p) => p.seat === s.seat)      // x: place and prize of a player who is out
    const key = [s.seat, s.position, s.stack, s.bet, s.folded, s.allIn, s.out, held, open, turn, t.dealer, t.bb, t.you, t.straddle, t.status, t.street, t.result ? t.result.text : 0, t.actions ? t.actions.length : 0, player && player.name, used, x && x.place].join()
    if (key === this.key) return
    this.key = key
    put(this.who, player ? player.name : ''); show(this.small, used || (player && player.practice)); [used, player && player.practice].forEach((yes, i) => attr(this.signs[i], 'data-off', !yes)); attr(this.sign, 'data-off', !used)
    const name = str(s.position, 'Seat ' + ((num(s.seat) ?? 0) + 1)), [word, amount, tone] = doing(s, t, x), dealer = s.seat === t.dealer
    put(this.pos, name); this.node.classList.toggle('full', dealer && name.length > 5); attr(this.node, 'title', [POSITION[name] && name + ': ' + POSITION[name], player && player.words[0].toUpperCase() + player.words.slice(1), used && 'The solver has adjusted to this player', x && 'Out: ' + placeWords(x)].filter(Boolean).join('. ') || null); show(this.button, dealer); put(this.stack, s.out ? '' : bb(s.stack, t.bb))
    show(this.you, you); const face = turn || you || tone === 'won' ? 'light' : 'dark', unknown = s.out || !num(t.hand) ? 'slot' : 'back'      // at a platform's table only our own cards are known
    this.cards.forEach((c, i) => c.set(held[i], held.length ? (open ? face : 'back') : unknown))
    put(this.word, word); put(this.amount, amount)
    attr(this.node, 'data-tone', tone || null)
    put(this.words, name + (you ? ', your seat' : '') + (player ? ', ' + player.words : '') + (used ? ', the solver has adjusted to this player' : '') + (dealer ? ', dealer' : '') + (s.out ? ', out' + (x ? ', ' + placeWords(x) : '') : ', stack ' + bb(s.stack, t.bb) + BB + (open && held.length ? ', ' + handWords(held) : '') + (word ? ', ' + word + (amount ? ' ' + amount + BB : '') : '')))
  }
}

// ---- what happened in this hand

const STREETS = Object.keys(STREET), STREET_NAMES = { preflop: 'Before the flop', flop: 'Flop', turn: 'Turn', river: 'River' }, NEW_CARDS = { preflop: [0, 0], flop: [0, 3], turn: [3, 4], river: [4, 5] }

export class Story {
  constructor() { this.node = el('div', { class: 'story' }); this.key = null }
  /** Returns true when something was added. */
  update(table) {
    const t = obj(table), list = arr(t.actions).map((a, i) => ({ ...obj(a), i })), result = t.result ? str(obj(t.result).text) : '', before = !!t.decision && earlier(t.decision, t), key = [t.id, t.hand, list.length, result, before].join()
    if (key === this.key) return false
    this.key = key
    const parts = STREETS.filter((s) => list.some((a) => a.street === s))
    if (!list.length && !result) parts.push('none')
    if (before) parts.unshift('before')
    if (result) parts.push('end')
    keyed(this.node, parts, (s) => [t.id, t.hand, s].join(), (s) => {
      if (s === 'before') return { node: el('p', { class: 'hint' }, 'The decision above was made in the previous hand.') }
      if (s === 'none') return { node: el('p', { class: 'hint' }, 'The cards were dealt. Nobody has acted yet.') }
      if (s === 'end') return { node: el('p', { class: 'outcome' }, result) }
      const rows = el('ol'), cards = arr(t.board).slice(...NEW_CARDS[s]); return { node: el('div', { class: 'street' }, el('h4', {}, STREET_NAMES[s], cards.length ? cardLine(cards, 'light') : null), rows), rows }
    }, (part, s) => { if (part.rows) keyed(part.rows, list.filter((a) => a.street === s), (a) => a.i, (a) => ({ node: el('li', {}, el('i', { class: 'swatch', 'data-kind': a.type === 'raise' ? (a.allIn ? 'raise' : 'small') : colourOf(a) }), el('span', {}, el('b', {}, isYou(a.seat, t) ? 'You' : str(a.position, 'A player')), ' ' + (isYou(a.seat, t) ? saidYou : said)(a, t.bb, opens(list, a))), el('span', { class: 'took' }, num(a.ms) === null ? '' : ms(a.ms))) })) })
    return true
  }
}

// ---- the table

export class TableView {
  /** o: {onOpen(id), onRelease(id, button), foot: false = without the line for the last decision} */
  constructor(o = {}) {
    this.o = o; this.id = null; this.shape = null; this.em = 0
    this.name = el(o.onOpen ? 'button' : 'h2', o.onOpen ? { type: 'button', class: 'table-name' } : { class: 'table-name' }); this.mark = icon('off', 'mark'); this.state = el('span'); this.count = el('span', { class: 'table-hand' })
    this.seatList = el('ul', { class: 'seats' }); this.board = Array.from({ length: 5 }, () => new Card('slot')); this.boardWords = el('span', { class: 'sr' }); this.pot = el('p', { class: 'pot' }); this.potWord = el('span'); this.potSize = el('b'); this.pot.append(this.potWord, ' ', this.potSize)
    this.middle = el('div', { class: 'middle' }, el('div', { class: 'board' }, this.board.map((c) => c.node), this.boardWords), this.pot)
    this.notice = el('div', { class: 'notice', hidden: true }); this.noticeText = el('p'); this.againWord = el('span', { class: 'say' }, 'Try again'); this.again = el('button', { type: 'button', class: 'btn', 'data-busy': 'Trying' }, this.againWord); this.notice.append(this.noticeText, this.again)
    this.play = el('div', { class: 'play-area' }, el('div', { class: 'felt', 'aria-hidden': 'true' }), this.middle, this.seatList)
    this.stage = el('div', { class: 'stage' }, this.play, this.notice)
    this.key = el('i', { class: 'swatch' }); this.last = el('span', { class: 'sentence' }); this.took = el('span', { class: 'took' }); this.foot = el('footer', {}, this.key, this.last, this.took)
    this.why = new Choices(false); this.story = new Story(); this.whyBox = el('div', { class: 'why-box', hidden: true }, this.why.node, this.story.node)
    this.main = el('div', { class: 'table-main' }, el('header', {}, this.name, el('span', { class: 'table-state' }, this.mark, this.state), this.count), this.stage)
    this.node = el('article', { class: 'table' }, this.main, this.whyBox)
    this.seats = []; if (o.foot !== false) this.main.append(this.foot)
    if (o.onOpen) this.node.addEventListener('click', (e) => { if (!e.target.closest('button') || e.target.closest('.table-name')) o.onOpen(this.id) })
    this.again.addEventListener('click', () => o.onRelease?.(this.id, this.again))
    // the list of actions follows the play, also when its size changes, unless you scrolled up in it
    this.follow = true; const list = this.story.node; list.addEventListener('scroll', () => { this.follow = list.scrollTop + list.clientHeight >= list.scrollHeight - 30 }, { passive: true })
    this.watch = new ResizeObserver(() => { this.arrange(); this.toEnd() }); this.watch.observe(this.stage); this.watch.observe(list)
  }

  /** Size and shape from plan(); why: 'none' | 'side' | 'below'; named: every seat has a line for the name of its player */
  layout({ em, shape, why = 'none', named = false }) {
    if (named !== !!this.named) { this.named = named; attr(this.node, 'data-named', named) }
    if (em !== this.em) { this.em = em; this.node.style.setProperty('--em', em.toFixed(2) + 'px') }
    if (shape !== this.shape) { this.shape = shape; this.node.dataset.shape = shape }
    if (why !== this.whyAt) {
      this.whyAt = why; this.node.dataset.why = why; show(this.whyBox, why !== 'none')
      if (this.o.foot !== false) (why === 'side' ? this.whyBox : this.main).insertBefore(this.foot, why === 'side' ? this.why.node : null)      // the sentence stands next to its values
      this.explain()
    }
    this.arrange()
  }

  explain() {
    if (this.whyBox.hidden || !this.table) return
    const list = this.story.node, dealt = !!num(this.table.hand)
    show(this.why.node, !!this.table.decision); this.why.update(this.table.decision, this.table); show(list, this.whyAt === 'side' && dealt)
    if (!list.hidden && this.story.update(this.table)) this.toEnd()
  }
  toEnd() { if (this.follow) this.story.node.scrollTop = this.story.node.scrollHeight }

  /** Puts the seats around the table; the user sits at the bottom, in the middle. Runs only when the size or the number of seats changed. */
  arrange() {
    const w = this.stage.clientWidth, full = this.stage.clientHeight, n = this.seats.length, key = [w, full, n, this.em, this.shape, this.named, this.turned && this.table.you].join()
    if (!w || !n || !this.em || key === this.arranged) return
    this.arranged = key
    const o = oval(this.shape, n, w, full, this.em, this.named)
    this.play.style.inset = ((full - o.h) / 2).toFixed(1) + 'px ' + ((w - o.w) / 2).toFixed(1) + 'px'
    turned(places(this.shape, n, o.w, o.h, this.em, this.named), o.w, this.turned ? this.table.you : null).forEach(([x, y], i) => { if (this.seats[i]) this.seats[i].node.style.transform = 'translate(' + (x - PLATE.w * this.em / 2).toFixed(1) + 'px,' + (y - high(this.named) * this.em / 2).toFixed(1) + 'px)' })
  }

  /** free: a table on hold can go on now; who: seat => the player there (opponents.js), or null where everybody is the same */
  update(table, { showCards = true, label, free = true, who = null } = {}) {
    this.names = !!who; const t = obj(table), adjusted = arr(obj(t.habits).used), d = t.decision ? obj(t.decision) : null, held = t.held ? obj(t.held) : null, waiting = t.status === 'waiting' || !num(t.hand), used = document.activeElement === this.again
    this.id = t.id; this.table = t
    const title = label || 'Table ' + whole(t.id), [mark, words] = stateOf(t)
    put(this.name, title); if (this.o.onOpen) attr(this.name, 'aria-label', title + ', open in detail')
    setIcon(this.mark, mark); attr(this.mark, 'data-mark', mark); put(this.state, words); attr(this.state, 'data-long', words.length > 20); attr(this.state, 'title', str(t.text) || null)
    put(this.count, waiting ? '' : 'Hand ' + whole(t.hand)); attr(this.node, 'data-status', str(t.status, 'unknown'))
    show(this.notice, !!held || waiting); show(this.play, !held && !waiting); show(this.again, !!held && held.canRetry !== false && !!this.o.onRelease); put(this.againWord, againWord(held)); able(this.again, free)
    if (used && !this.again.offsetParent) this.name.focus()      // the pressed button is gone: the keyboard goes on at the same table
    put(this.noticeText, held ? str(held.text, 'This table is on hold. Choose "Try again" to continue.') : str(t.text, 'This table opens later.'))

    const seats = arr(t.seats)
    if (seats.length !== this.seats.length) { this.seats = seats.map((_, i) => this.seats[i] || new Seat()); this.seatList.replaceChildren(...this.seats.map((s) => s.node)); this.arranged = null }
    this.turned = seats.length > t.you && isYou(t.you, t); seats.forEach((s, i) => this.seats[i].update(s, t, showCards, who && who(obj(s).seat), adjusted.includes(obj(s).seat)))
    const board = arr(t.board), result = t.result ? obj(t.result) : null, winners = arr(result && result.winners)
    this.board.forEach((c, i) => c.set(board[i], 'light')); put(this.boardWords, board.length ? 'Shared cards: ' + handWords(board) : 'No shared cards yet')
    if (winners.length === 1) { put(this.potWord, isYou(winners[0].seat, t) ? 'You win' : str(winners[0].position, 'A player') + ' wins'); put(this.potSize, bb(winners[0].amount, t.bb) + BB) } else if (winners.length) { put(this.potWord, winners.length + ' players win'); put(this.potSize, bb(winners.reduce((sum, x) => sum + (num(x.amount) || 0), 0), t.bb) + BB) } else { const gone = result && num(t.pot) === 0; put(this.potWord, gone ? str(result.text, 'The hand is over') : 'Pot'); put(this.potSize, gone ? '' : bb(t.pot, t.bb) + BB) }
    attr(this.pot, 'data-tone', winners.length ? 'won' : null); attr(this.pot, 'title', result ? str(result.text) || null : null)

    put(this.last, d ? sentence(d, t) : 'No decision yet'); put(this.took, d && num(d.ms) !== null ? ms(d.ms) : ''); attr(this.foot, 'data-earlier', !!d && earlier(d, t)); show(this.key, !!d); show(this.foot, !waiting && num(t.you) === null); if (d) attr(this.key, 'data-kind', colourOf(d, d.choices))
    attr(this.took, 'data-late', num(d && d.ms) > 1500)
    this.explain()
    this.arrange()
  }
}

