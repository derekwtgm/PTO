// Ranges: which hands a player can have, and how much each of them counts. A range stands in the square (matrix.js) and as text beside it, and both can be changed.
// The app reads the text and writes it tidily (app/service/library/ranges.js), so there is only one place that knows how hands are written.
import { obj, arr, num, str, el, put, attr, show, able, keyed, segment, walkable, whole, AppError, button, newest, get, post, press, asking, dismiss } from './kit.js'
import { KINDS, COMBOS, GROUPS, Matrix, cardName, percentOf, shaded } from './matrix.js'

const TYPED_MS = 400, SOON_MS = 300, AGAIN_MS = 2500, STEPS = 50      // a text is read when no key was pressed for so long; how soon the list is asked for again after a change and after a failure; so many changes can be taken back
/** How the others can play: the word for the app and what it means. The training gets the same list from the app. */
export const STYLES = [['learned', 'Like the solver'], ['calls', 'Calls every bet, never raises'], ['tight', 'Plays only good hands'], ['wild', 'Raises every second time, with any cards'], ['random', 'Folds, calls or raises by chance'], ['shoves', 'Goes all-in with almost every second hand'],
  ['folds', 'Like the solver, but gives up more often'], ['raises', 'Like the solver, but raises more often'], ['big', 'Like the solver, but with larger bets']]
const share = (percent) => (num(percent) === null ? '' : percent.toFixed(1) + '%')
/** The items of a menu: [value, words] or { group, items: [[value, words], …] }. What is chosen stays chosen when it is still there. */
export function options(box, all) { keyed(box, all, (x) => x.group ?? 'o' + x[0], (x) => ({ node: x.group ? el('optgroup', { label: x.group }) : el('option', { value: x[0] }) }), (v, x) => { if (x.group) options(v.node, x.items); else put(v.node, x[1]) }) }

let known = [], knownRev = null
/** The ranges that were kept and the examples of the app: [{ id, name, text, percent, ready }]. They are asked for again only when the library has changed since (rev). */
export async function rangeList(rev) {
  if (knownRev === null || rev !== knownRev) { const got = obj(await get('/api/library/ranges')); known = arr(got.ranges).map(obj).filter((r) => str(r.id) && str(r.name)); knownRev = rev }
  return known
}

export function createRanges({ tell, online }) {
  // The square (weights) and the field say the same, or one of them is ahead: the square while text is null, because the app has not written it yet, and the field while typed is true, because the app has not read it yet.
  // late: the hands that were pressed in the square since then, as a text. from: the range that was opened or kept: { id (null: none), name, text }.
  const asked = newest(); let weights = Array(1326).fill(0), text = '', typed = false, late = '', from = { id: null, name: '', text: '' }, back = [], fresh = true, lost = false, since = 0, typing = null, doomed = null      // back: what stood here before; fresh: nothing is being drawn just now; lost: the last question found no answer; since: when it was asked; doomed: the range that the question to delete names
  let list = [], had = null, visible = false, busy = false, last = 0, pause = 0, came = false

  // ---- the square and the brush

  const level = (h) => { const { combos } = KINDS[h]; return combos.reduce((n, c) => n + weights[c], 0) / combos.length }
  const brushes = segment('range-brush', [['1', '100%'], ['0.75', '75%'], ['0.5', '50%'], ['0.25', '25%']], '1', 'How much a hand counts'), own = el('input', { type: 'number', id: 'range-own', min: '1', max: '100', step: '1', inputmode: 'numeric', placeholder: '1 to 100' })
  const ownBrush = () => { const x = Number(own.value); return own.value !== '' && x >= 1 && x <= 100 ? Math.round(x) / 100 : null }, brush = () => ownBrush() ?? Number(brushes.querySelector('input:checked')?.value ?? 1)
  brushes.addEventListener('change', () => { own.value = '' }); own.addEventListener('input', () => { const mine = ownBrush() !== null; for (const box of brushes.querySelectorAll('input')) box.checked = !mine && box.value === '1' })
  const matrix = new Matrix({ label: 'The hands of the range', edit: { weight: brush, level, paint(hands, weight) { if (fresh) remember(); fresh = false; asked(); clearTimeout(typing); if (typed) late += hands.map((h) => ' ' + KINDS[h].name + ':' + weight).join(''); text = null; for (const h of hands) for (const c of KINDS[h].combos) weights[c] = weight; draw() }, done() { fresh = true; sync() } } })
  const all = (words, id, fits) => button(words, () => matrix.all(KINDS.filter(({ h }) => fits(h)).map(({ h }) => h)), { id }), helpers = el('div', { class: 'row', role: 'group', 'aria-label': 'Many hands at once' }, all('Pairs', 'range-pairs', GROUPS.pairs), all('Suited', 'range-suited', GROUPS.suited), all('Offsuit', 'range-offsuit', GROUPS.offsuit), all('All hands', 'range-all', () => true))
  const undo = button('Take back', () => {
    if (typed && !late) typed = false; else { const before = back.pop(), mine = from; if (!before) return; ({ weights, text, typed, late, from } = before); field.value = before.field; if (from !== mine) name.value = before.name }      // what was typed and not read goes first
    asked(); if (!typed && text !== null) field.value = text; say(''); sayName(''); draw(); sync()
  }, { id: 'range-back' }), clear = button('Empty', () => begin(null), { id: 'range-new' })

  // ---- text, name, keeping

  const size = el('b'), pairs = el('span', { class: 'hint' }), title = el('h2'), problem = el('p', { class: 'problem', id: 'range-problem', role: 'alert', hidden: true }), nameless = el('p', { class: 'problem', id: 'range-nameless', role: 'alert', hidden: true }), told = el('p', { class: 'fine', role: 'status' })
  const field = el('textarea', { id: 'range-text', rows: '5', spellcheck: 'false', autocomplete: 'off', 'aria-describedby': 'range-hint range-problem', oninput: () => { asked(); typed = true; late = ''; clearTimeout(typing); typing = setTimeout(sync, TYPED_MS); draw() }, onchange: () => { if (typed) sync(); else if (text !== null) field.value = text } })
  const name = el('input', { type: 'text', id: 'range-name', maxlength: '80', autocomplete: 'off', 'aria-describedby': 'range-nameless', oninput: () => { put(told, ''); sayName(''); drawName() } }), note = el('p', { class: 'hint' })
  const keep = button('Keep this range', () => press(keep, async () => {
    const mine = from, called = name.value; let words = here()      // what stands here at this moment is kept, or nothing, whatever is pressed next
    try {
      if (!called.trim()) throw new AppError('no-name', 'Give this range a name first.')
      if (typed || text === null) words = (await sync()) ?? words
      const got = obj(await post('/api/library/range/save', { name: called, text: words })), next = { id: got.id, name: str(got.name), text: str(got.text) }; if (!mine.id) Object.assign(mine, next); else if (from === mine && mine.id !== next.id) from = { ...next }; settled(next.id, next)
      if (from.id === next.id) { if (name.value === called) name.value = next.name; put(told, got.replaced === true ? 'Kept. It has taken the place of the old one.' : 'Kept.') } knownRev = null; load(); draw()
    } catch (e) { if (e.code === 'bad-range') { if (typed) field.focus(); say('Nothing was kept. ' + e.message, typed) } else if (['no-name', 'too-long', 'ready-name'].includes(e.code)) { name.focus(); sayName(e.message) } else throw e }
  }, (words) => { say(words, false); sayName('') }), { id: 'range-keep', class: 'btn go', 'data-busy': 'Keeping' })
  const drop = asking('Delete this range', () => { doomed = from; return 'Delete "' + from.name + '"? This cannot be undone.' }, (b) => press(b, async () => { const { id } = from; await post('/api/library/range/delete', { id }); settled(id, { id: null, name: '', text: '' }); knownRev = null; if (!from.id) put(told, 'Deleted. The hands still stand here.'); await load(); if (!from.id) name.focus() }, tell))
  /** A sentence below the text, or below the name. wrong: what stands in that field is the reason. */
  const below = (box, input) => (words, wrong = true) => { put(box, words); show(box, !!words); attr(input, 'aria-invalid', words && wrong ? 'true' : null) }, say = below(problem, field), sayName = below(nameless, name)

  // ---- the kept ones

  const lines = el('ul', { class: 'choose-lines', 'aria-label': 'Your ranges' }), ready = el('ul', { class: 'choose-lines', 'aria-label': 'Examples' }), none = el('p', { class: 'hint' }, 'You have not kept a range yet. Choose hands in the square, give them a name and press "Keep this range".')
  const shelf = el('section', { class: 'panel range-list', 'aria-label': 'Kept ranges' }, el('div', { class: 'scroll' }, el('h3', {}, 'Your ranges'), none, lines, el('h3', {}, 'Examples'), ready))
  const walks = [walkable(lines, 'li', 'button', (x) => x.firstChild.hasAttribute('aria-current')), walkable(ready, 'li', 'button', (x) => x.firstChild.hasAttribute('aria-current'))]
  const node = el('div', { class: 'range-part' }, shelf,
    el('section', { class: 'panel range-square', 'aria-label': 'The square of all hands' }, el('div', { class: 'range-head' }, title, el('p', { role: 'status' }, size, ' ', pairs)), el('div', { class: 'range-tools' }, el('div', { class: 'row' }, el('span', { class: 'label' }, 'How much a hand counts'), brushes), el('label', { class: 'own' }, 'Another', own, '%')), matrix.node, el('div', { class: 'range-tools' }, helpers, el('div', { class: 'row' }, undo, clear))),
    el('section', { class: 'panel range-side', 'aria-label': 'Text and name' }, el('label', { class: 'one' }, el('span', {}, 'The same as text'), field), problem, el('p', { class: 'hint', id: 'range-hint' }, 'For example: QQ+, AKs, AJo+, A5s-A2s, 76s-54s:0.5, AhKd, 30%. The number behind a colon says how much the hands count: 0.5 is half. 30% are the hands that win most often, 100% is every hand.'),
      el('label', { class: 'one' }, el('span', {}, 'Name'), name), nameless, note, el('div', { class: 'row' }, keep, drop.node), told, el('p', { class: 'hint' }, 'A press on a field takes a hand in or out, and drawing over the square does it with many. A range that was kept can be given to another player in "What if" and in the explorer.')))

  /** What stands here now can be brought back: hands, text, name and range of the same moment. open: with what was typed and is not read yet */
  function remember(open = typed) { back.push({ weights: weights.slice(), text, typed: open, late: open ? late : '', field: field.value, from, name: name.value }); if (back.length > STEPS) back.shift(); put(told, '') }
  /** What is kept of a range is another one now: every state that belongs to it knows that, so that nothing old looks as if it was kept. */
  function settled(id, next) { for (const x of [from, ...back.map((b) => b.from)]) if (x.id === id) Object.assign(x, next) }
  /** Another range, or none, takes the place of this one. Everything changes at once, as soon as the app has read its hands. */
  async function begin(range) {
    const { id, name: called, text: words, ready } = obj(range), own = !ready && id ? id : null, now = asked(); clearTimeout(typing); lost = false; let next = { weights: Array(1326).fill(0), text: '' }
    if (words) try { next = await read(words, now) } catch (e) { if (now.aborted) return; lost = true; since = Date.now(); say(e.message, false); if (!(e instanceof AppError)) console.error(e); return }
    remember(); ({ weights, text } = next); typed = false; late = ''; from = { id: own, name: own ? called : '', text }; field.value = text; name.value = ready ? '' : str(called).slice(0, 80); say(''); sayName(''); draw()
  }
  /** The range as a plain text, every kind of hand by itself. The app makes the short one from it. */
  function raw() {
    const with_ = (what, w) => what + (w === 1 ? '' : ':' + w)
    return KINDS.flatMap(({ name: kind, combos }) => (combos.every((c) => weights[c] === weights[combos[0]]) ? (weights[combos[0]] ? [with_(kind, weights[combos[0]])] : []) : combos.filter((c) => weights[c]).map((c) => with_(COMBOS[c].map(cardName).join(''), weights[c])))).join(' ')
  }
  /** What stands here now as a text: what was typed, with the hands that were pressed after it, or the square. */
  const here = () => (typed ? field.value + late : text ?? raw())
  /** The app reads a text and writes it tidily: { weights, text } */
  async function read(words, now) { const got = obj(await post('/api/library/range/read', { text: words }, undefined, now)), next = arr(got.weights); if (next.length !== 1326) throw new AppError('no-range', 'The app could not read this range.'); return { weights: next.slice(), text: str(got.text) } }
  /** After a change the square and the field say the same again: the text that both show now, or nothing when it could not be read. Every other change ends the question, so an old answer never takes the place of something new. */
  async function sync() {
    clearTimeout(typing); lost = false; if (!typed && text !== null) return; if (!online()) { lost = true; return } const now = asked(); since = Date.now()
    try {
      const next = await read(here(), now); if (typed && !late && next.weights.some((w, c) => w !== weights[c])) remember(false)
      if (!typed || document.activeElement !== field) field.value = next.text; ({ weights, text } = next); typed = false; late = ''; say(''); draw(); return text      // nobody changes a text while it is written
    } catch (e) {
      if (now.aborted) return; if (late && e.code === 'bad-range') { typed = false; late = ''; await sync(); return }      // the text cannot be read, and the square was changed after it: so the square counts
      lost = e.code === 'no-answer'; say(e.message, !lost); if (!(e instanceof AppError)) console.error(e)
    }
    draw()
  }
  async function load() {
    busy = true
    try { list = await rangeList(knownRev === null ? had : had); came = true; pause = SOON_MS } catch (e) { pause = AGAIN_MS; tell(e.message); if (!(e instanceof AppError)) console.error(e) }
    busy = false; last = Date.now(); draw()
  }

  // ---- drawing

  const same = () => list.find((r) => !r.ready && r.name.toLowerCase() === name.value.trim().toLowerCase())
  function drawName() {
    const old = same(), other = !!old && old.id !== from.id, renamed = !!from.id && name.value.trim().toLowerCase() !== from.name.toLowerCase(), changed = typed || text !== from.text, some = typed ? !!field.value.trim() : weights.some((w) => w)
    put(note, !some ? 'Choose hands in the square first, or write them above.' : other ? 'You have a range with this name already. It will be replaced.' : renamed ? 'With another name this becomes one more range. The old one stays as it is.' : from.id && changed ? 'You have changed this range. The change is not kept yet.' : ''); show(note, !!note.textContent)
    put(keep.firstChild, other ? 'Replace the old one' : from.id && !renamed ? 'Keep the change' : 'Keep this range'); able(keep, online() && some && (!from.id || renamed || changed))
  }
  function draw() {
    const percent = percentOf(weights), n = weights.reduce((a, w) => a + w, 0), example = !from.id && from.text && text === from.text ? list.find((r) => r.ready && r.text === text) : null
    matrix.update(shaded(KINDS.map(({ h }) => level(h)))); put(size, share(percent) + ' of all hands.'); put(pairs, whole(n) + ' of the 1,326 pairs of cards that can be dealt'); put(title, from.id ? from.name : example ? example.name : 'A new range')
    const fill = (box, items) => keyed(box, items, (r) => r.id, (r) => { const words = el('span'), part = el('span', { class: 'meta' }), v = { r, words, part, press: el('button', { type: 'button', class: 'choose-line', onclick: () => begin(v.r) }, words, part) }; v.node = el('li', {}, v.press); return v }, (v, r) => { v.r = r; put(v.words, r.name); put(v.part, share(r.percent)); attr(v.press, 'aria-current', r.id === from.id || r === example ? 'true' : null); attr(v.press, 'title', r.text) })
    fill(lines, list.filter((r) => !r.ready)); fill(ready, list.filter((r) => r.ready)); show(none, came && !list.some((r) => !r.ready)); for (const walk of walks) walk()
    if (doomed && doomed !== from) { doomed = null; dismiss(drop.node) } show(drop.node, !!from.id); able(undo, back.length > 0 || typed); able(clear, n > 0 || !!field.value); enable()
  }
  function enable() { drop.able(online()); drawName() }
  draw()

  return {
    node,
    /** { text, name }: hands from another part, for example what an opponent can hold. */
    open(what) { if (str(obj(what).text)) begin({ text: what.text, name: what.name }) },
    show(yes) { visible = yes; if (yes && !came && !busy) load() },
    close() { return dismiss(node) },
    update(state) {
      const rev = num(obj(state.library).rev), due = rev !== had; had = rev
      if (visible && !busy && online() && (due || !came) && (due || Date.now() - last > pause)) load()
      if (lost && online() && fresh && Date.now() - since > AGAIN_MS) sync()      // the connection was lost before the app had read or written what stands here
      enable()
    },
  }
}

/**
 * What the others are thought to hold, or how they play, as the user wants it: a line for every player. styles: ways of playing can be chosen too. changed(): something else was chosen.
 * Hands and ways of playing do not go together: when the solver is told how somebody plays, it finds out itself which hands they have then.
 * A chosen range can be deleted in the meantime, and a field can be empty. Then value() refuses, so that nothing is calculated without these hands behind the user's back.
 */
export function createOpponents({ styles = true, changed = () => {} }) {
  let players = [], actor = null, still = false, ranges = [], want = {}, said = []      // want: seat -> { kind: 'range' | 'style' | 'text', value, name (of the range) }; actor: who has to act now, they get no line; still: but this one does, because the range that was chosen for them is not there any more; said: what value() gave last, [seat, words] each
  const list = el('ul', { class: 'opponents' }), told = el('p', { class: 'hint', role: 'status', hidden: true }), lost = el('p', { class: 'problem', role: 'status', hidden: true }), node = el('div', { class: 'opponent-box' }, list, told, lost)
  const place = (seat) => str(obj(players.find((p) => String(p.seat) === String(seat))).position, 'the other player'), gone = (w) => w.kind === 'range' && !ranges.some((r) => r.id === w.value)
  /** What stands in the way: ranges that were chosen for these seats, and are not there any more. */
  const missing = (fits = () => true) => Object.entries(want).filter(([seat, w]) => fits(Number(seat)) && gone(w)).map(([seat, w]) => 'The range "' + w.name + '", which you gave ' + place(seat) + ', was deleted. Choose other hands for ' + place(seat) + ', or "As the solver sees it".').join(' ')
  const textOf = (w) => { const text = w.kind === 'text' ? w.value.trim() : str(obj(ranges.find((r) => r.id === w.value)).text); return STYLES.some(([word]) => word === text) ? ' ' + text : text }      // hands are never taken for the name of a way of playing: "random" as hands means all of them, and the app does not read the space
  function choose(p, value) {
    const [kind, rest] = [value.split(':')[0], value.slice(value.indexOf(':') + 1)], { field } = list.known.get(p.seat); put(told, '')
    if (!value) delete want[p.seat]; else {
      want[p.seat] = { kind, value: kind === 'text' ? field.value : rest, name: str(obj(ranges.find((r) => r.id === rest)).name) }; const other = Object.keys(want).filter((s) => (want[s].kind === 'style') !== (kind === 'style')); for (const s of other) delete want[s]
      if (other.length) put(told, 'Chosen hands and a way of playing cannot be used together. So ' + other.map(place).join(' and ') + ' was set back.')
    }
    draw(); if (kind === 'text') field.focus(); if (kind !== 'text' || field.value.trim()) changed()
  }
  const items = () => [['', 'As the solver sees it'], ...[['Your ranges', ranges.filter((r) => !r.ready).map((r) => ['range:' + r.id, r.name + ', ' + share(r.percent)])], ['Examples', ranges.filter((r) => r.ready).map((r) => ['range:' + r.id, r.name])], ['Ways of playing', styles ? STYLES.map(([word, name]) => ['style:' + word, name]) : []]].filter(([, x]) => x.length).map(([group, x]) => ({ group, items: x })), ['text:', 'Write the hands …']]
  function draw() {
    const all = items(); still ||= !!want[actor] && gone(want[actor])
    keyed(list, players.filter((p) => still || p.seat !== actor), (p) => p.seat, (p) => {
      const words = el('span'), box = el('select', { onchange: () => choose(v.p, box.value) }), field = el('input', { type: 'text', autocomplete: 'off', spellcheck: 'false', maxlength: '4000', placeholder: 'for example QQ+, AKs, AJo+', oninput: () => { if (want[v.p.seat]) want[v.p.seat].value = field.value }, onchange: () => { if (want[v.p.seat]) changed() } }), v = { p, words, box, field, node: el('li', {}, el('label', { class: 'one' }, words, box), field) }; if (obj(want[p.seat]).kind === 'text') field.value = want[p.seat].value; return v
    }, (v, p) => { v.p = p; const w = want[p.seat], value = !w ? '' : w.kind === 'text' ? 'text:' : w.kind + ':' + w.value; put(v.words, str(p.position, 'Seat ' + (p.seat + 1))); options(v.box, w && gone(w) ? [...all, [value, w.name + ' (deleted)']] : all); if (v.box.value !== value) v.box.value = value; show(v.field, obj(w).kind === 'text'); attr(v.field, 'aria-label', 'The hands of ' + str(p.position)) })
    show(told, !!told.textContent); put(lost, missing()); show(lost, !!lost.textContent)
  }
  return {
    node,
    /** players: [{ seat, position }], in the order in which they are shown. What was chosen for a player who is not among them is forgotten. acts: the seat that has to act; what was chosen for it waits until it is another one's turn. */
    set(next, acts = null) { players = arr(next); if (acts !== actor) still = false; actor = acts; for (const seat of Object.keys(want)) if (!players.some((p) => String(p.seat) === seat)) delete want[seat]; draw() },
    async refresh(rev) { try { ranges = await rangeList(rev); draw() } catch (e) { if (!(e instanceof AppError)) console.error(e) } },
    /** What was chosen for the seats that fit, as a situation takes it: { ranges: { seat: text } }, { styles: { seat: word } } or nothing. Refused when one of the ranges was deleted, and when hands are still to be written: then the field waits for them. */
    value(fits = () => true) {
      const why = missing(fits); if (why) throw new AppError('range-gone', why)
      const chosen = Object.entries(want).filter(([seat]) => fits(Number(seat))), [seat] = chosen.find(([, w]) => w.kind === 'text' && !w.value.trim()) || []
      if (seat) { const box = node.closest('details'); if (box) box.open = true; if (!node.contains(document.activeElement)) list.known.get(Number(seat)).field.focus(); throw new AppError('no-hands', 'Write the hands of ' + place(seat) + ', or choose "As the solver sees it".') }
      said = chosen.map(([seat, w]) => [Number(seat), place(seat) + ': ' + (w.kind === 'style' ? STYLES.find(([x]) => x === w.value)?.[1] : w.kind === 'range' ? w.name : w.value.trim())]); const by = (kind) => Object.fromEntries(chosen.filter(([, w]) => (w.kind === 'style') === (kind === 'style')).map(([seat, w]) => [seat, w.kind === 'style' ? w.value : textOf(w)])), ranged = by('range'), styled = by('style'); return Object.keys(styled).length ? { styles: styled } : Object.keys(ranged).length ? { ranges: ranged } : {}
    },
    /** What value() gave last, in words: "BTN: my range", for the note of a kept calculation. What is chosen after the question does not belong to its answer. Only for the seats that fit. */
    words: (fits = () => true) => said.filter(([seat]) => fits(seat)).map(([, words]) => words).join('; '),
    clear() { want = {}; said = []; still = false; for (const v of list.known?.values() ?? []) v.field.value = ''; put(told, ''); draw() },
  }
}
