// Ranges: which hands a player can have, and how much each of them counts. A range stands in the square (matrix.js) and as text beside it, and both can be changed.
// The app reads the text and writes it tidily (app/service/library/ranges.js), so there is only one place that knows how hands are written.
import { obj, arr, num, str, el, put, attr, show, able, keyed, segment, walkable, whole, AppError, get, post, press, asking } from './kit.js'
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
  let weights = Array(1326).fill(0), text = '', was = '', from = null, back = [], fresh = true, stale = false, writing = 0, asked = 0, typing = null      // was: the text of the range that was opened (from); back: what stood here before; stale: the square has changed, and the app has not written its text yet; writing: when it was asked for that (0: it is not being asked)
  let list = [], had = null, visible = false, busy = false, last = 0, pause = 0, came = false
  const button = (words, run, more = {}) => el('button', { type: 'button', class: 'btn', onclick: run, ...more }, el('span', { class: 'say' }, words))

  // ---- the square and the brush

  const level = (h) => { const { combos } = KINDS[h]; return combos.reduce((n, c) => n + weights[c], 0) / combos.length }
  const brushes = segment('range-brush', [['1', '100%'], ['0.75', '75%'], ['0.5', '50%'], ['0.25', '25%']], '1', 'How much a hand counts'), own = el('input', { type: 'number', id: 'range-own', min: '1', max: '100', step: '1', inputmode: 'numeric', placeholder: '1 to 100' })
  const ownBrush = () => { const x = Number(own.value); return own.value !== '' && x >= 1 && x <= 100 ? Math.round(x) / 100 : null }, brush = () => ownBrush() ?? Number(brushes.querySelector('input:checked')?.value ?? 1)
  brushes.addEventListener('change', () => { own.value = '' }); own.addEventListener('input', () => { const mine = ownBrush() !== null; for (const box of brushes.querySelectorAll('input')) box.checked = !mine && box.value === '1' })
  const matrix = new Matrix({ label: 'The hands of the range', edit: { weight: brush, level, paint(hands, weight) { remember(); for (const h of hands) for (const c of KINDS[h].combos) weights[c] = weight; draw() }, done() { fresh = true; write() } } })
  const all = (words, id, fits) => button(words, () => matrix.all(KINDS.filter(({ h }) => fits(h)).map(({ h }) => h)), { id }), helpers = el('div', { class: 'row', role: 'group', 'aria-label': 'Many hands at once' }, all('Pairs', 'range-pairs', GROUPS.pairs), all('Suited', 'range-suited', GROUPS.suited), all('Offsuit', 'range-offsuit', GROUPS.offsuit), all('All hands', 'range-all', () => true))
  const undo = button('Take back', () => { const before = back.pop(); if (!before) return; asked++; clearTimeout(typing); stale = false; ({ weights, text, was, from } = before); field.value = text; name.value = before.name; say(''); draw() }, { id: 'range-back' }), clear = button('Empty', () => begin(null), { id: 'range-new' })

  // ---- text, name, keeping

  const size = el('b'), pairs = el('span', { class: 'hint' }), title = el('h2'), problem = el('p', { class: 'problem', id: 'range-problem', role: 'alert', hidden: true }), told = el('p', { class: 'fine', role: 'status' })
  const field = el('textarea', { id: 'range-text', rows: '5', spellcheck: 'false', autocomplete: 'off', 'aria-describedby': 'range-hint range-problem', oninput: () => { clearTimeout(typing); typing = setTimeout(read, TYPED_MS) }, onchange: () => { clearTimeout(typing); read(true) } })
  const name = el('input', { type: 'text', id: 'range-name', maxlength: '80', autocomplete: 'off', oninput: () => { put(told, ''); drawName() } }), note = el('p', { class: 'hint' })
  const keep = button('Keep this range', () => press(keep, async () => {
    if (!name.value.trim()) { name.focus(); throw new AppError('no-name', 'Give this range a name first.') }
    const got = obj(await post('/api/library/range/save', { name: name.value, text: raw() })); from = { id: got.id, name: str(got.name) }; text = was = field.value = str(got.text); name.value = from.name; put(told, got.replaced === true ? 'Kept. It has taken the place of the old one.' : 'Kept.'); knownRev = null; load(); draw()
  }, say), { id: 'range-keep', class: 'btn go', 'data-busy': 'Keeping' })
  const drop = asking('Delete this range', () => 'Delete "' + obj(from).name + '"? This cannot be undone.', (b) => press(b, async () => { await post('/api/library/range/delete', { id: from.id }); from = null; was = ''; knownRev = null; put(told, 'Deleted. The hands still stand here.'); await load(); draw(); name.focus() }, tell))
  const say = (words) => { put(problem, words); show(problem, !!words); attr(field, 'aria-invalid', words && /piece|hand|range/i.test(words) && document.activeElement === field ? 'true' : null) }

  // ---- the kept ones

  const lines = el('ul', { class: 'choose-lines', 'aria-label': 'Your ranges' }), ready = el('ul', { class: 'choose-lines', 'aria-label': 'Examples' }), none = el('p', { class: 'hint' }, 'You have not kept a range yet. Choose hands in the square, give them a name and press "Keep this range".')
  const shelf = el('section', { class: 'panel range-list', 'aria-label': 'Kept ranges' }, el('div', { class: 'scroll' }, el('h3', {}, 'Your ranges'), none, lines, el('h3', {}, 'Examples'), ready))
  const walks = [walkable(lines, 'li', 'button', (x) => x.firstChild.hasAttribute('aria-current')), walkable(ready, 'li', 'button', (x) => x.firstChild.hasAttribute('aria-current'))]
  const node = el('div', { class: 'range-part' }, shelf,
    el('section', { class: 'panel range-square', 'aria-label': 'The square of all hands' }, el('div', { class: 'range-head' }, title, el('p', { role: 'status' }, size, ' ', pairs)), el('div', { class: 'range-tools' }, el('div', { class: 'row' }, el('span', { class: 'label' }, 'How much a hand counts'), brushes), el('label', { class: 'own' }, 'Another', own, '%')), matrix.node, el('div', { class: 'range-tools' }, helpers, el('div', { class: 'row' }, undo, clear))),
    el('section', { class: 'panel range-side', 'aria-label': 'Text and name' }, el('label', { class: 'one' }, el('span', {}, 'The same as text'), field), problem, el('p', { class: 'hint', id: 'range-hint' }, 'For example: QQ+, AKs, AJo+, A5s-A2s, 76s-54s:0.5, AhKd, 30%. The number behind a colon says how much the hands count.'),
      el('label', { class: 'one' }, el('span', {}, 'Name'), name), note, el('div', { class: 'row' }, keep, drop.node), told, el('p', { class: 'hint' }, 'A press on a field takes a hand in or out, and drawing over the square does it with many. A range that was kept can be given to another player in "What if" and in the explorer.')))

  /** Before the first change of a stroke: what stands here now can be brought back. */
  function remember() { if (!fresh) return; fresh = false; back.push({ weights: weights.slice(), text, was, from, name: name.value }); if (back.length > STEPS) back.shift(); put(told, '') }
  /** Another range, or none, takes the place of this one. */
  function begin(range) {
    remember(); fresh = true; asked++; clearTimeout(typing); from = range && !range.ready ? { id: range.id, name: range.name } : null; name.value = from ? from.name : ''; field.value = text = was = str(obj(range).text); say('')
    if (text) read(true); else { weights = Array(1326).fill(0); draw() }
  }
  /** The range as a plain text, every kind of hand by itself. The app makes the short one from it. */
  function raw() {
    const with_ = (what, w) => what + (w === 1 ? '' : ':' + w)
    return KINDS.flatMap(({ name: kind, combos }) => (combos.every((c) => weights[c] === weights[combos[0]]) ? (weights[combos[0]] ? [with_(kind, weights[combos[0]])] : []) : combos.filter((c) => weights[c]).map((c) => with_(COMBOS[c].map(cardName).join(''), weights[c])))).join(' ')
  }
  /** The square was changed: the app writes the text. */
  async function write() {
    const mine = ++asked; stale = true; clearTimeout(typing); draw(); if (!online()) return; writing = Date.now()
    try { const got = obj(await post('/api/library/range/read', { text: raw() })); if (mine !== asked) return; stale = false; field.value = text = str(got.text); say('') } catch (e) { if (mine !== asked) return; say(e.message); if (!(e instanceof AppError)) console.error(e) }
    draw()
  }
  /** The text was changed: the app reads it. tidy: nobody writes in the field any more, so the tidy text can take its place. */
  async function read(tidy = false) {
    if (field.value === text && arr(weights).some((w) => w) && !tidy) return; const mine = ++asked, typed = field.value
    try {
      const got = obj(await post('/api/library/range/read', { text: typed })), next = arr(got.weights); if (mine !== asked) return; if (next.length !== 1326) throw new AppError('no-range', 'The app could not read this range.')
      if (next.some((w, c) => w !== weights[c])) { remember(); fresh = true; weights = next.slice() }
      stale = false; text = str(got.text); if (tidy) field.value = text; if (was && tidy && typed === was) was = text; say('')
    } catch (e) { if (mine !== asked) return; say(e.message); if (!(e instanceof AppError)) console.error(e) }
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
    const old = same(), other = !!old && old.id !== obj(from).id, renamed = !!from && name.value.trim().toLowerCase() !== from.name.toLowerCase(), changed = text !== was, some = weights.some((w) => w)
    put(note, !some ? 'Choose hands in the square first, or write them above.' : other ? 'You have a range with this name already. It will be replaced.' : renamed ? 'With another name this becomes one more range. The old one stays as it is.' : from && changed ? 'You have changed this range. The change is not kept yet.' : ''); show(note, !!note.textContent)
    put(keep.firstChild, other ? 'Replace the old one' : from && !renamed ? 'Keep the change' : 'Keep this range'); able(keep, online() && some && (!from || renamed || changed))
  }
  function draw() {
    const percent = percentOf(weights), n = weights.reduce((a, w) => a + w, 0), example = !from && was && text === was ? list.find((r) => r.ready && r.text === was) : null
    matrix.update(shaded(KINDS.map(({ h }) => level(h)))); put(size, share(percent) + ' of all hands.'); put(pairs, whole(n) + ' of the 1,326 pairs of cards that can be dealt'); put(title, from ? from.name : example ? example.name : 'A new range')
    const fill = (box, items) => keyed(box, items, (r) => r.id, (r) => { const words = el('span'), part = el('span', { class: 'meta' }), v = { r, words, part, press: el('button', { type: 'button', class: 'choose-line', onclick: () => begin(v.r) }, words, part) }; v.node = el('li', {}, v.press); return v }, (v, r) => { v.r = r; put(v.words, r.name); put(v.part, share(r.percent)); attr(v.press, 'aria-current', r.id === obj(from).id || r === example ? 'true' : null); attr(v.press, 'title', r.text) })
    fill(lines, list.filter((r) => !r.ready)); fill(ready, list.filter((r) => r.ready)); show(none, came && !list.some((r) => !r.ready)); for (const walk of walks) walk()
    show(drop.node, !!from); able(undo, back.length > 0); able(clear, n > 0); enable()
  }
  function enable() { drop.able(online()); drawName() }
  draw()

  return {
    node,
    /** { text, name }: hands from another part, for example what an opponent can hold. */
    open(what) { if (str(obj(what).text)) { begin({ text: what.text, ready: true }); name.value = str(what.name).slice(0, 80); drawName() } },
    show(yes) { visible = yes; if (yes && !came && !busy) load() },
    close() { const question = node.querySelector('.asking:not([hidden])'); question?.dispatchEvent(new Event('keep')); return !!question },
    update(state) {
      const rev = num(obj(state.library).rev), due = rev !== had; had = rev
      if (visible && !busy && online() && (due || !came) && (due || Date.now() - last > pause)) load()
      if (stale && online() && fresh && Date.now() - writing > AGAIN_MS) write()      // the connection was lost before the app had written the text
      enable()
    },
  }
}

/**
 * What the others are thought to hold, or how they play, as the user wants it: a line for every player. styles: ways of playing can be chosen too. changed(): something else was chosen.
 * Hands and ways of playing do not go together: when the solver is told how somebody plays, it finds out itself which hands he has then.
 * A chosen range can be deleted in the meantime. Then the line says so, and value() refuses, so that nothing is calculated without it behind the user's back.
 */
export function createOpponents({ styles = true, changed = () => {} }) {
  let players = [], actor = null, ranges = [], want = {}      // want: seat -> { kind: 'range' | 'style' | 'text', value, name (of the range) }; actor: who has to act now, he gets no line
  const list = el('ul', { class: 'opponents' }), told = el('p', { class: 'hint', role: 'status', hidden: true }), lost = el('p', { class: 'problem', role: 'status', hidden: true }), node = el('div', { class: 'opponent-box' }, list, told, lost)
  const place = (seat) => str(obj(players.find((p) => String(p.seat) === String(seat))).position, 'the other player'), gone = (w) => w.kind === 'range' && !ranges.some((r) => r.id === w.value)
  /** What stands in the way: ranges that were chosen for these seats, and are not there any more. */
  const missing = (fits = () => true) => Object.entries(want).filter(([seat, w]) => fits(Number(seat)) && gone(w)).map(([seat, w]) => 'The range "' + w.name + '", which you gave ' + place(seat) + ', was deleted. Choose other hands for ' + place(seat) + ', or "As the solver sees it".').join(' ')
  const textOf = (w) => (w.kind === 'text' ? w.value.trim() : str(obj(ranges.find((r) => r.id === w.value)).text))
  function choose(p, value) {
    const [kind, rest] = [value.split(':')[0], value.slice(value.indexOf(':') + 1)]; put(told, '')
    if (!value) delete want[p.seat]; else {
      want[p.seat] = { kind, value: kind === 'text' ? '' : rest, name: str(obj(ranges.find((r) => r.id === rest)).name) }; const other = Object.keys(want).filter((s) => (want[s].kind === 'style') !== (kind === 'style')); for (const s of other) delete want[s]
      if (other.length) put(told, 'Chosen hands and a way of playing cannot be used together. So ' + other.map(place).join(' and ') + ' was set back.')
    }
    draw(); if (kind === 'text') list.known.get(p.seat).field.focus(); else changed()
  }
  const items = () => [['', 'As the solver sees it'], ...[['Your ranges', ranges.filter((r) => !r.ready).map((r) => ['range:' + r.id, r.name + ', ' + share(r.percent)])], ['Examples', ranges.filter((r) => r.ready).map((r) => ['range:' + r.id, r.name])], ['Ways of playing', styles ? STYLES.map(([word, name]) => ['style:' + word, name]) : []]].filter(([, x]) => x.length).map(([group, x]) => ({ group, items: x })), ['text:', 'Write the hands …']]
  function draw() {
    const all = items()
    keyed(list, players.filter((p) => p.seat !== actor), (p) => p.seat, (p) => {
      const words = el('span'), box = el('select', { onchange: () => choose(v.p, box.value) }), field = el('input', { type: 'text', autocomplete: 'off', spellcheck: 'false', maxlength: '4000', placeholder: 'QQ+, AKs, AJo+', onchange: () => { if (want[v.p.seat]) { want[v.p.seat].value = field.value; changed() } } }), v = { p, words, box, field, node: el('li', {}, el('label', { class: 'one' }, words, box), field) }; return v
    }, (v, p) => { v.p = p; const w = want[p.seat], value = !w ? '' : w.kind === 'text' ? 'text:' : w.kind + ':' + w.value; put(v.words, str(p.position, 'Seat ' + (p.seat + 1))); options(v.box, w && gone(w) ? [...all, [value, w.name + ' (deleted)']] : all); if (v.box.value !== value) v.box.value = value; show(v.field, obj(w).kind === 'text'); attr(v.field, 'aria-label', 'The hands of ' + str(p.position)) })
    show(told, !!told.textContent); put(lost, missing((seat) => seat !== actor)); show(lost, !!lost.textContent)
  }
  return {
    node,
    /** players: [{ seat, position }], in the order in which they are shown. What was chosen for a player who is not among them is forgotten. acts: the seat that has to act; what was chosen for it waits until it is another one's turn. */
    set(next, acts = null) { players = arr(next); actor = acts; for (const seat of Object.keys(want)) if (!players.some((p) => String(p.seat) === seat)) delete want[seat]; draw() },
    async refresh(rev) { try { ranges = await rangeList(rev); draw() } catch (e) { if (!(e instanceof AppError)) console.error(e) } },
    /** What was chosen for the seats that fit, as a situation takes it: { ranges: { seat: text } }, { styles: { seat: word } } or nothing. Refused when one of the ranges was deleted. */
    value(fits = () => true) { const why = missing(fits); if (why) throw new AppError('range-gone', why); const by = (kind) => Object.fromEntries(Object.entries(want).filter(([seat, w]) => fits(Number(seat)) && (w.kind === 'style') === (kind === 'style')).map(([seat, w]) => [seat, w.kind === 'style' ? w.value : textOf(w)]).filter(([, x]) => x)), ranged = by('range'), styled = by('style'); return Object.keys(styled).length ? { styles: styled } : Object.keys(ranged).length ? { ranges: ranged } : {} },
    /** The same in words: "BTN: my range", for the note of a kept calculation. */
    words: (fits = () => true) => Object.entries(want).filter(([seat]) => fits(Number(seat))).map(([seat, w]) => { const name = w.kind === 'style' ? STYLES.find(([x]) => x === w.value)?.[1] : w.kind === 'range' ? obj(ranges.find((r) => r.id === w.value)).name : w.value; return name ? str(obj(players.find((p) => String(p.seat) === seat)).position) + ': ' + name : '' }).filter(Boolean).join('; '),
    clear() { want = {}; put(told, ''); draw() },
  }
}
