// The page "Study library": the frame with its six parts, the line that says what is being calculated for it, and the first part, the list of the hands.
// A part is made when it is opened for the first time. It asks for data only while it can be seen, and again when the state says that something has changed (library.rev).
import { $, DASH, BB, obj, arr, num, str, el, icon, setIcon, put, attr, show, able, keyed, segment, walkable, whole, two, signed, plural, moment, listed, AppError, get, post, save, press, asking } from './kit.js'
import { choose } from './setup.js'
import { ORIGIN, GAME, counted, lay } from './values.js'
import { createReview } from './review.js'
import { createExplorer } from './explorer.js'
import { createRanges } from './ranges.js'
import { createTraining, createProgress } from './training.js'

const PARTS = {
  hands: ['Hands', createHands], review: ['Review', createReview], explorer: ['Charts & explorer', createExplorer],
  ranges: ['Ranges', createRanges], training: ['Training', createTraining], progress: ['Progress', createProgress],
}

const MISSING = 'The study library could not be loaded. Open "Check & repair" and press "Repair files". Everything else works.'
/** The service has a study library. Then its number of changes is above 0. */
export const hasLibrary = (state) => num(obj(obj(state).library).rev) > 0

/** goTo(page): opens another page of the app. */
export function createLibrary({ tell, online, goTo }) {
  const parts = {}, work = createWork({ tell, online }), home = el('div', { class: 'library' }), bar = el('div', { class: 'toolbar' }, segment('library-view', Object.entries(PARTS).map(([n, [words]]) => [n, words]), 'hands', 'What to show'))
  let at = 'hands', open = false, there = false, state = {}      // there: the service has a library; without one nothing is asked for
  $('p-library').append(bar, work.node, home); bar.addEventListener('change', (e) => turn(e.target.value))
  /** What every part gets. go(part, what) opens a part and tells it what to show; part(name) is null as long as nobody has opened it. */
  const frame = { tell, online, goTo, go, part: (name) => parts[name] || null }

  function turn(to) {
    at = to; choose('library-view', to)
    if (open && there && !parts[to]) home.append((parts[to] = PARTS[to][1](frame)).node)
    for (const [name, part] of Object.entries(parts)) { show(part.node, name === to); part.show?.(open && there && name === to) }
    if (open && there) parts[to].update?.(state)
  }
  function go(name, what) { turn(name); parts[name]?.open?.(what) }
  return {
    go,
    show(yes) { open = yes; turn(at) },
    /** Esc: true when something was open and is closed now. */
    close: () => parts[at]?.close?.() === true,
    update(next) {
      state = next; if (!open) return; const library = obj(next.library), yes = hasLibrary(next); if (yes !== there) { there = yes; turn(at) } else if (yes) parts[at].update?.(next)
      show(bar, yes); show(home, yes); work.update(yes ? library : { ...library, problem: str(library.problem, MISSING) }, ['checking', 'running'].includes(obj(next.session).state))
    },
  }
}

/** One line for what the library calculates. When it is over the line says how it ended, until it is closed or something else begins. */
function createWork({ tell, online }) {
  let job = null, seen, ended = null, more = '', shared = false      // seen: the last result that is known; what was over before this window was opened is no news. more: which hands a review has left out
  const mark = icon('busy', 'mark'), text = el('p'), bar = el('progress', { max: '1', 'aria-label': 'How far the calculation is' }), spoken = el('p', { class: 'sr', role: 'status' })
  const stop = el('button', { type: 'button', class: 'btn', id: 'library-cancel', 'data-busy': 'Stopping', onclick: () => press(stop, cancel, tell) }, el('span', { class: 'say' }, 'Cancel'))
  const away = el('button', { type: 'button', class: 'btn quiet', id: 'library-ended', 'aria-label': 'Close this message', onclick: () => { ended = null; draw() } }, icon('close'))
  const line = el('div', { class: 'library-work', hidden: true }, mark, text, bar, stop, away), problem = el('p', { class: 'problem', role: 'alert', hidden: true })

  /** The app answers first, and the new state follows. Until then the button stays busy; when the next calculation has taken its place, it can be pressed again. */
  async function cancel() { const { id } = job; await post('/api/library/job/cancel', { id }); for (let i = 0; i < 40 && job?.id === id; i++) await new Promise((r) => setTimeout(r, 25)) }
  /** A review of several hands leaves out those that cannot be judged. It says why, wherever the user is when it ends. */
  async function leftOut(id) {
    try {
      const skipped = arr(obj(await get('/api/library/calculation?' + new URLSearchParams({ id }))).skipped).map(obj); if (ended?.id !== id || !skipped.length) return
      more = ' ' + plural(skipped.length, 'hand') + (skipped.length === 1 ? ' was' : ' were') + ' left out. ' + [...new Set(skipped.map((x) => str(x.reason)).filter(Boolean))].slice(0, 3).join(' '); draw()
    } catch (e) { if (!(e instanceof AppError)) console.error(e) }
  }
  function draw() {
    show(line, !!(job || ended)); show(bar, !!job); show(stop, !!job); show(away, !job)
    if (!job && !ended) return
    const tone = job ? 'busy' : ended.ok ? 'good' : ended.cancelled === true ? 'info' : 'bad', words = str(obj(job || ended).text, job ? 'The solver is calculating' : ended.ok ? 'The calculation is finished.' : 'The calculation could not be finished.') + (job ? shared ? '. This takes longer while tables are playing.' : '' : more)
    setIcon(mark, tone); attr(mark, 'data-mark', tone); put(text, words); able(stop, online() && obj(job).cancel !== false)
    if (job) { const part = Math.max(0, Math.min(1, num(job.progress) ?? 0)); if (bar.value !== part) bar.value = part } else put(spoken, words)      // read out only once: how far it is changes all the time
  }
  return {
    node: el('div', { class: 'library-status' }, line, spoken, problem),
    /** playing: the tables use the solver too, and they come first. */
    update(library, playing = false) {
      shared = playing; const now = obj(library.job), last = obj(library.last), id = last.id ?? null
      job = now.id === undefined || now.id === null ? null : now
      if (seen !== undefined && id !== seen && id !== null) { ended = last; more = ''; if (last.ok === true && last.what === 'review') leftOut(id) }
      if (job) ended = null
      seen = id; draw(); put(problem, str(library.problem)); show(problem, !!problem.textContent)
    },
  }
}

// ---- the part "Hands"

const PAGE = 50, SOON_MS = 300, AGAIN_MS = 2500, SAVE_MS = 6e5      // hands on a page; how soon the list is asked for again after a change and after a failure; how long a file with a full library may take
const STEP = 1e6, PART = 2e6, LARGEST = 4e6, FILE = 2e9, VAIN = 5, SHOWN = 200      // a file is read in steps of this many bytes and goes to the app in parts of this size, so that nothing takes long; how large a single hand and a whole file may be; after so many parts without any hand the rest is not read; so many reasons are listed
const SORTS = [['newest', 'Newest first'], ['oldest', 'Oldest first'], ['added', 'Added last'], ['pot', 'Largest pot'], ['won', 'Largest win'], ['lost', 'Largest loss'], ['loss', 'Largest mistake']]
const PERIODS = [['', 'At any time'], ['1', 'Today'], ['7', 'In the last 7 days'], ['30', 'In the last 30 days'], ['365', 'In the last 12 months']], MISTAKES = [['', 'Any'], ['0.5', '0.5 BB or more'], ['2', '2 BB or more'], ['5', '5 BB or more'], ['10', '10 BB or more']]

const withNumber = (words, n) => words + (num(n) === null ? '' : ' (' + whole(n) + ')')
/** The moment at which the first of so many days began, today is the last of them. Counted in days of the calendar: where the clocks change, a day has 23 or 25 hours. */
export const since = (days, now = new Date()) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - days + 1).getTime()
/** The options of a box in step with a list: [value, words] or { group, items: [[value, words], …] } */
function options(box, items) {
  keyed(box, items, (x) => x.group ?? 'o' + x[0], (x) => ({ node: x.group ? el('optgroup', { label: x.group }) : el('option', { value: x[0] }) }), (v, x) => { if (x.group) options(v.node, x.items); else put(v.node, x[1]) })
}

function createHands({ tell, online, goTo, go }) {
  const blank = () => ({ text: '', marks: [], tags: [], kind: '', origin: '', days: '', loss: '', star: false })
  let want = blank(), sort = 'newest', page = 0, hands = [], total = 0, about = {}, chosen = new Set()
  let visible = false, had = null, due = true, busy = false, asked = 0, last = 0, pause = 0, typing = null, stored = null, adding = false      // stored: how many hands the library has, from the state

  // ---- the filters

  const pick = (id, label, items, chose) => { const box = el('select', { id, onchange: () => chose(box.value) }); options(box, items); return { box, node: el('label', { class: 'one' }, el('span', {}, label), box) } }
  const search = el('input', { type: 'search', id: 'library-text', autocomplete: 'off', spellcheck: 'false', maxlength: '200', placeholder: 'Title, note, result', oninput: () => { clearTimeout(typing); typing = setTimeout(() => { want.text = search.value; anew() }, 250) } })
  const more = (what) => (value) => { if (value && !want[what].includes(value)) want[what].push(value); anew() }
  const mark = pick('library-mark', 'Mark', [], more('marks')), tag = pick('library-tag', 'Your tag', [], more('tags')), kind = pick('library-kind', 'Game', [], (v) => { want.kind = v; anew() }), origin = pick('library-origin', 'From', [], (v) => { want.origin = v; anew() })
  const days = pick('library-days', 'Played', PERIODS, (v) => { want.days = v; anew() }), loss = pick('library-loss', 'Largest mistake', MISTAKES, (v) => { want.loss = v; anew() }), order = pick('library-sort', 'Order', SORTS, (v) => { sort = v; anew() })
  const star = el('input', { type: 'checkbox', id: 'library-star', role: 'switch', onchange: () => { want.star = star.checked; anew() } }), starred = el('label', { class: 'switch' }, star, el('i'), el('span', {}, 'Only with a star'))
  const chips = el('ul', { class: 'chips', 'aria-label': 'Chosen marks and tags' }), clear = el('button', { type: 'button', class: 'btn', id: 'library-clear', hidden: true, onclick: () => { want = blank(); anew(); search.focus() } }, 'Clear the filters')
  const heading = el('summary', {}, 'Filters'), filters = el('section', { class: 'panel library-filter', 'aria-label': 'Filters' }, el('div', { class: 'scroll' }, el('details', { open: matchMedia('(min-width: 1101px)').matches }, heading, el('div', { class: 'filters' }, el('label', { class: 'one' }, el('span', {}, 'Search'), search), mark.node, tag.node, chips, kind.node, origin.node, days.node, loss.node, starred, clear))))

  // ---- the list and what can be done with it

  const count = el('h2'), where = el('span', { class: 'label' }), button = (id, words, run, more = {}) => el('button', { type: 'button', class: 'btn', id, onclick: run, ...more }, el('span', { class: 'say' }, words))
  const back = button('library-back', 'Previous 50', () => leaf(-1)), next = button('library-next', 'Next 50', () => leaf(1)), pager = el('div', { class: 'row' }, where, back, next)
  const add = el('button', { type: 'button', class: 'btn go', id: 'library-add', onclick: () => turn(true) }, icon('add'), el('span', {}, 'Add hands'))
  const all = el('input', { type: 'checkbox', id: 'library-all', onchange: () => { chosen = new Set(all.checked ? hands.map((h) => h.id) : []); drawChosen() } }), many = el('span', { role: 'status' })
  const enable = () => { const yes = online(); able(review, yes); drop.able(yes); for (const b of files.querySelectorAll('button')) able(b, yes); for (const v of list.known?.values() ?? []) able(v.star, yes) }      // without a connection nothing can be changed
  const review = button('library-review', 'Review', () => press(review, judge, tell), { 'data-busy': 'Starting' })
  const drop = asking('Delete', () => 'Delete ' + plural(chosen.size, 'hand') + '? This cannot be undone.', (b) => press(b, async () => { await post('/api/library/hand/delete', { ids: [...chosen] }); chosen.clear(); await load(); (list.querySelector('.open:not([tabindex])') || add).focus() }, tell))
  const file = (form, words) => { const b = button('library-save-' + form, words, () => press(b, async () => { const name = await save('/api/library/export?' + asFile(form), 'EightMax-hands.' + (form === 'text' ? 'txt' : form), SAVE_MS); put(saved, name + ' was saved in your Downloads folder.') }, tell), { 'data-busy': 'Saving' }); return b }
  const files = el('div', { class: 'row' }, el('span', { class: 'label' }, 'Save as a file'), file('text', 'Text'), file('csv', 'Excel (CSV)'), file('json', 'Everything (JSON)')), saved = el('p', { class: 'fine', role: 'status' })
  const acts = el('div', { class: 'row' }, review, drop.node), tools = el('div', { class: 'library-tools' }, el('label', { class: 'tick' }, all, many), acts, files, saved)
  const names = el('div', { class: 'names', 'aria-hidden': 'true' }, ['', 'Cards', 'Hand', 'Shared cards', 'Pot', 'Result', 'Largest mistake'].map((x) => el('span', {}, x)))
  const list = el('ul', { class: 'hand-list', 'aria-label': 'Hands in the library' }), problem = el('p', { class: 'problem', role: 'alert', hidden: true }), none = el('p', { class: 'empty', hidden: true }, 'No hand fits these filters.'), scroll = el('div', { class: 'scroll' }, names, list)
  const listing = el('section', { class: 'panel library-list', 'aria-label': 'The hands' }, el('div', { class: 'library-head' }, count, pager, order.node, add), tools, problem, none, scroll)
  const begin = el('button', { type: 'button', class: 'btn', id: 'library-first-add', onclick: () => turn(true) }, 'Add hands')
  const first = el('section', { class: 'library-first', hidden: true }, el('h2', {}, 'The library is empty'), el('p', {}, 'Hands that you keep here stay until you delete them. You can look at them step by step, let the solver review every decision, and compare the versions of the solver.'),
    el('ol', { class: 'ways' }, el('li', {}, el('div', {}, el('h3', {}, 'Keep a hand that was played here'), el('p', {}, 'Open "History", choose "Replay hands" and a hand. Then press "Keep in the library".')), el('button', { type: 'button', class: 'btn', id: 'library-history', onclick: () => goTo('history') }, 'Open History')),
      el('li', {}, el('div', {}, el('h3', {}, 'Add hands from a text'), el('p', {}, 'Many poker programs save finished hands as text. Paste such a text here, or choose the files.')), begin)))
  const adder = createAdder({ tell, online, done: () => { due = true; load() }, leave: (fresh) => { if (fresh) { want = blank(); sort = 'added'; anew() } turn(false) } })
  const node = el('div', { class: 'library-hands' }, filters, listing, first, adder.node), walk = walkable(list, 'li', 'input, button')

  /** Which hands: the address of the list and of the files say it in the same way. */
  function query() {
    const q = new URLSearchParams(), set = (name, value) => { if (value) q.set(name, value) }
    set('text', want.text.trim()); set('mark', want.marks.join()); set('tag', want.tags.join()); set('kind', want.kind); set('origin', want.origin); set('star', want.star ? '1' : ''); set('loss', want.loss); set('sort', sort)
    if (want.days) q.set('from', since(Number(want.days)))
    return q
  }
  const asFile = (form) => { const q = chosen.size ? new URLSearchParams({ ids: [...chosen].join() }) : query(); q.set('form', form); return q }
  const filtered = () => { const q = query(); q.delete('sort'); return [...q.keys()].length }

  /** A hand that was only watched does not say who the user was. There everybody whose cards are known is judged, as in the part "Review". */
  async function judge() {
    const picked = hands.filter((h) => chosen.has(h.id)), mine = (h) => num(obj(h.hero).seat) !== null
    for (const [seat, list] of [['hero', picked.filter(mine)], ['all', picked.filter((h) => !mine(h))]]) if (list.length) await post('/api/library/review', { ids: list.map((h) => h.id), seat })
  }
  /** Other hands are wanted: from the first page on, and nothing is chosen any more, so that nothing is deleted that nobody sees. */
  function anew() { page = 0; chosen.clear(); scroll.scrollTop = 0; put(saved, ''); drawFilters(); load() }
  function leaf(by) { page = Math.max(0, page + by); chosen.clear(); scroll.scrollTop = 0; load() }
  function turn(yes) { adding = yes; draw(); if (yes) adder.begin(); else { (listing.hidden ? begin : add).focus(); if (due && online()) load() } }

  async function load() {
    const mine = ++asked, newest = () => mine === asked, q = query(); q.set('limit', PAGE); if (page) q.set('offset', page * PAGE)
    busy = true; due = false
    try {
      const [overview, data] = (await Promise.all([get('/api/library'), get('/api/library/hands?' + q)])).map(obj); if (!newest()) return
      about = overview; hands = arr(data.hands).map(obj).filter((h) => str(h.id)); total = num(data.total) ?? hands.length; pause = SOON_MS; put(problem, '')
      if (!hands.length && page && total) { page = Math.ceil(total / PAGE) - 1; return load() }      // the last page is gone, because its hands were deleted
      const still = new Set(hands.map((h) => h.id)); for (const id of chosen) if (!still.has(id)) chosen.delete(id)
    } catch (e) { if (!newest()) return; due = true; pause = AGAIN_MS; put(problem, e.message); if (!(e instanceof AppError)) console.error(e) }
    busy = false; last = Date.now(); draw()
  }

  // ---- drawing

  function drawFilters() {
    const marks = counted(about.marks), tags = counted(about.tags), counts = obj(about.counts), groups = [...new Set(marks.map((m) => m.group))], word = (m) => [m.id, withNumber(m.name, m.hands)], offer = (list, taken) => list.filter((m) => !taken.includes(m.id)).map(word)
    options(mark.box, [['', !marks.length ? 'No marks yet' : want.marks.length ? 'One more mark' : 'Any mark'], ...groups.map((g) => (g ? { group: g, items: offer(marks.filter((m) => m.group === g), want.marks) } : null)).filter((g) => g && g.items.length), ...offer(marks.filter((m) => !m.group), want.marks)])
    options(tag.box, [['', !tags.length ? 'No tags yet' : want.tags.length ? 'One more tag' : 'Any tag'], ...offer(tags, want.tags)]); able(mark.box, marks.length > 0); able(tag.box, tags.length > 0)
    options(kind.box, [['', 'Every game'], ...Object.entries(GAME).map(([v, w]) => [v, withNumber(w, obj(counts.kind)[v])])]); options(origin.box, [['', 'Everywhere'], ...Object.entries(ORIGIN).map(([v, w]) => [v, withNumber(w, obj(counts.origin)[v])])])
    keyed(chips, [...want.marks.map((id) => ['marks', id, marks]), ...want.tags.map((id) => ['tags', id, tags])], ([what, id]) => what + id, ([what, id]) => { const words = el('span'); return { words, node: el('li', {}, el('button', { type: 'button', class: 'chip', onclick: () => { want[what] = want[what].filter((x) => x !== id); anew(); search.focus() } }, words, icon('close'))) } }, (v, [what, id, all]) => { const name = str(obj(all.find((m) => m.id === id)).name, id); put(v.words, name); attr(v.node.firstChild, 'aria-label', 'Take away the ' + (what === 'marks' ? 'mark ' : 'tag ') + name) })
    for (const [box, value] of [[mark.box, ''], [tag.box, ''], [kind.box, want.kind], [origin.box, want.origin], [days.box, want.days], [loss.box, want.loss], [order.box, sort]]) if (box.value !== value) box.value = value
    if (search.value !== want.text && document.activeElement !== search) search.value = want.text
    if (star.checked !== want.star) star.checked = want.star
    show(chips, want.marks.length + want.tags.length > 0); show(clear, filtered() > 0); put(heading, filtered() ? 'Filters (' + filtered() + ' chosen)' : 'Filters')
  }

  function create(h) {
    const v = { h }, box = el('input', { type: 'checkbox', onchange: () => { if (box.checked) chosen.add(v.h.id); else chosen.delete(v.h.id); drawChosen() } })
    const star = el('button', { type: 'button', class: 'star', onclick: () => press(star, async () => { const yes = v.h.star !== true; await post('/api/library/hand/change', { id: v.h.id, star: yes }); fill(v, { ...v.h, star: yes }); if (busy) load() }, tell) }, icon('star'))      // a list that was asked for before that would bring the old star back
    const cards = el('span'), seat = el('span', { class: 'seat-name' }), title = el('b'), text = el('span'), meta = el('span', { class: 'meta' }), board = el('span', { class: 'shared' }), figure = (name) => { const value = el('span'); return { value, node: el('span', { class: 'figure', 'data-name': name }, el('span', { class: 'sr' }, name + ' '), value) } }, pot = figure('Pot'), result = figure('Result'), worst = figure('Largest mistake')
    const open = el('button', { type: 'button', class: 'open', onclick: () => go('review', v.h.id) }, el('span', { class: 'mine' }, cards, seat), el('span', { class: 'what' }, el('span', { class: 'result-line' }, title, text), meta), board, pot.node, result.node, worst.node)
    return Object.assign(v, { node: el('li', { 'data-key': h.id }, el('label', { class: 'tick' }, box), star, open), box, star, cards, seat, title, text, meta, board, pot, result, worst })
  }
  function fill(v, h) {
    v.h = h; const hero = obj(h.hero), title = str(h.title), text = str(h.text), name = title || text || 'Hand ' + h.id, won = num(hero.resultBB), worst = num(h.loss)
    lay(v.cards, hero.cards); put(v.seat, str(hero.position)); put(v.title, title || text || name); put(v.text, title && text !== title ? text : '')
    put(v.meta, [moment(h.playedAt), GAME[h.kind], num(h.players) !== null && plural(h.players, 'player'), ORIGIN[h.origin], ...arr(h.tags).filter((t) => str(t)).map((t) => '#' + t)].filter((x) => x && x !== DASH).join(' · '))
    lay(v.board, h.board); put(v.pot.value, num(h.potBB) === null ? DASH : h.potBB.toFixed(1) + BB); put(v.result.value, won === null ? DASH : signed(won) + BB); attr(v.result.value, 'data-tone', won > 0 ? 'good' : null)
    put(v.worst.value, worst === null ? 'not reviewed' : worst < 0.005 ? 'none' : two(worst) + BB); attr(v.worst.value, 'data-tone', worst === null ? 'quiet' : null)
    setIcon(v.star.firstChild, h.star === true ? 'starred' : 'star'); attr(v.star, 'aria-pressed', String(h.star === true)); attr(v.star, 'aria-label', 'Star: ' + name); attr(v.box, 'aria-label', 'Choose: ' + name)
  }
  function drawChosen() {
    for (const v of list.known?.values() ?? []) { const yes = chosen.has(v.h.id); if (v.box.checked !== yes) v.box.checked = yes; attr(v.node, 'data-chosen', yes) }
    const some = chosen.size > 0, every = some && chosen.size === hands.length; if (all.checked !== every) all.checked = every; if (all.indeterminate !== (some && !every)) all.indeterminate = some && !every
    put(many, some ? plural(chosen.size, 'hand') + ' chosen' : 'Choose all on this page'); show(acts, some); enable()
    for (const b of files.querySelectorAll('button')) { attr(b, 'title', some ? 'Saves the chosen hands' : 'Saves all ' + whole(total) + ' hands of this list') }
  }
  function draw() {
    const empty = stored === 0 && !total && !filtered(), from = page * PAGE
    show(adder.node, adding); show(first, empty && !adding); show(listing, !empty && !adding); show(filters, !empty && !adding); attr(node, 'data-one', empty || adding)
    if (empty || adding) return
    put(count, last ? plural(total, 'hand') : 'Loading'); put(where, hands.length ? whole(from + 1) + ' to ' + whole(from + hands.length) : ''); show(pager, total > PAGE); able(back, page > 0); able(next, from + hands.length < total)
    show(problem, !!problem.textContent); show(none, last > 0 && !hands.length && !problem.textContent); show(scroll, hands.length > 0); show(tools, hands.length > 0)
    drawFilters(); keyed(list, hands, (h) => h.id, create, fill); drawChosen(); walk()
  }
  draw()

  return {
    node,
    /** 'add': the text with hands; anything else: only the list. */
    open(what) { if (what === 'add') turn(true) },
    show(yes) { visible = yes; if (yes && (due || !last)) load() },
    close() {
      const question = node.querySelector('.asking:not([hidden])'); question?.dispatchEvent(new Event('keep'))
      if (!question && adding) turn(false); else return !!question
      return true
    },
    /** The hands before and after this one in the list, for the buttons of the replay. */
    beside(id) { const at = hands.findIndex((h) => h.id === id); return { previous: at < 1 ? null : hands[at - 1].id, next: at < 0 || at + 1 >= hands.length ? null : hands[at + 1].id } },
    update(state) {
      const library = obj(state.library), rev = num(library.rev), was = stored; stored = num(library.hands)
      if (rev !== had) { had = rev; due = true }
      if (visible && !adding && due && !busy && online() && Date.now() - last > pause) load()      // while hands are being added nobody sees the list, and every part of a large file changes it
      if (stored !== was) draw()
      adder.update(); enable()
    },
  }
}

async function bytesAt(file, at, size) {
  try { return new Uint8Array(await file.slice(at, at + size).arrayBuffer()) } catch { throw new AppError('unreadable', '"' + file.name + '" could not be read. Perhaps another program is using it. Close that program and try again.') }
}
/** The letters a file is written in: the usual ones, two bytes for each (some programs do that), or those of older Windows versions. Only a look at all of it can tell. */
async function lettersOf(file, step) {
  const [a, b] = await bytesAt(file, 0, 2), usual = new TextDecoder('utf-8', { fatal: true }); if (a === 255 && b === 254) return 'utf-16le'; if (a === 254 && b === 255) return 'utf-16be'
  for (let at = 0, last = false; !last; at += step) { last = at + step >= file.size; const bytes = await bytesAt(file, at, step); try { usual.decode(bytes, { stream: !last }) } catch { return 'windows-1252' } }
  return 'utf-8'
}

/** How many bytes a part of a text has in a request. Counted without making anything, because the page must not stand still. */
function bytesOf(text, from, to) { let n = 0; for (let i = from; i < to; i++) { const c = text.charCodeAt(i); n += c < 0x80 ? 1 : c < 0x800 || (c >= 0xd800 && c < 0xe000) ? 2 : 3 } return n }
/** The line with the number of a hand in the texts of other programs: "Hand #123", "Game ID: 123", "Hand no. 12", "Hand history for game 123456". The app looks for the same (service/library/text.js). */
const HEAD = /\b(?:hand|game)(?:\b[^#"]{0,12}#|\s?-?id\b\W{0,4}| (?:no|nr|number)\b\W{0,4}|\s(?=\d{4}))\s*[A-Z]{0,4}\d/i
/**
 * What a file says (or a text as a Blob), in parts that begin where a hand begins: { text, line, bytes, before }, line = so many lines stand before this part, bytes = its length in a request, before = how much
 * of the file stands before it, from 0 to 1. The file is read piece by piece and only the part that grows is in memory, so everything that was saved here can be read again, also a full library. A file
 * that the app has written has one hand in each line. In other texts an empty line stands before a hand, and its number in one of the first lines.
 */
export async function* partsOf(file, most = PART, step = STEP) {
  const kind = await lettersOf(file, step), letters = new TextDecoder(kind)
  let text = '', own = null, empty = true, here = 0, line = 0, bytes = 0, read = 0, from = { here, line, bytes }, start = from, block = from      // from, start, block: where this part, its last hand and the last lines without an empty one begin
  const tooLarge = (at) => new AppError('too-large', (file.name ? '"' + file.name + '"' : 'This text') + ' has more than 4 MB without a line where a new hand begins, from line ' + whole(at.line + 1) + ' on. Divide it there, and add the parts one after the other.')
  const part = (to) => { const x = { text: text.slice(from.here, to.here), line: from.line, bytes: to.bytes - from.bytes, before: read / (file.size || 1) }; if (x.bytes > LARGEST) throw tooLarge(from); read += kind === 'utf-8' ? x.bytes : x.text.length * (kind === 'windows-1252' ? 1 : 2); return x }
  for (let at = 0, last = false; !last; at += step) {
    last = at + step >= file.size; text += letters.decode(await bytesAt(file, at, step), { stream: !last }); const first = own === null && /[^\s\ufeff]/.exec(text); if (first) own = '[{'.includes(first[0])
    for (let end; here < text.length; here = end, line++) {
      end = text.indexOf('\n', here) + 1 || (last ? text.length : 0); if (!end) break      // the rest of this line comes with the next piece
      const blank = text.charCodeAt(here) <= 32 && !text.slice(here, end).trim()
      if (own || (empty && !blank)) block = { here, line, bytes }
      if (own || (!blank && line - block.line < 3 && HEAD.test(text.slice(here, end)))) start = block
      bytes += bytesOf(text, here, end); empty = blank
      if (bytes - from.bytes > most && start.here > from.here) { yield part(start); from = start }
    }
    const lately = own ? { here, line, bytes } : start; if (text.length - lately.here > LARGEST) { if (lately.here > from.here) yield part(lately); throw tooLarge(lately) }
    const gone = from.here; text = text.slice(gone); here -= gone; for (const x of new Set([from, start, block])) x.here -= gone      // what went out is let go
  }
  yield part({ here: text.length, bytes })
}

/** Hands from a text or from files. The page reads the files itself, and the app gets only what stands in them. done(): something may have been added. leave(fresh): back to the list; fresh: show what was added first. */
function createAdder({ tell, online, done, leave }) {
  const text = el('textarea', { id: 'add-text', rows: '9', spellcheck: 'false', autocomplete: 'off', 'aria-describedby': 'add-hint add-problem' }), problem = el('p', { class: 'problem', id: 'add-problem', role: 'alert', hidden: true })
  const file = el('input', { type: 'file', id: 'add-file', accept: '.txt,.json,.jsonl,.log,text/plain,application/json', multiple: true, class: 'sr', tabindex: '-1', 'aria-label': 'Files with hands' }), pick = el('button', { type: 'button', class: 'btn', id: 'add-pick', 'data-busy': 'Reading', onclick: () => file.click() }, el('span', { class: 'say' }, 'Choose files'))
  const send = el('button', { type: 'button', class: 'btn go', id: 'add-send', 'data-busy': 'Adding', onclick: () => { if (!text.value.trim()) { wrong('Paste the text of a finished hand first, or choose a file.', true); text.focus(); return undefined } return start(send, [new Blob([text.value])]) } }, el('span', { class: 'say' }, 'Add these hands'))
  const back = el('button', { type: 'button', class: 'btn', id: 'add-back', onclick: () => leave(false) }, icon('back'), el('span', {}, 'Back to the list')), seeThem = el('button', { type: 'button', class: 'btn', id: 'add-show', hidden: true, onclick: () => leave(true) }, 'Show the added hands')
  const result = el('p', { class: 'note', role: 'status' }), remarks = el('ul', { class: 'left-out', id: 'add-remarks', 'aria-label': 'What you should know about these hands', hidden: true }), left = el('ul', { class: 'left-out', id: 'add-left', 'aria-label': 'What was left out', hidden: true }), rest = el('p', { class: 'hint', hidden: true })
  const node = el('section', { class: 'panel library-add', hidden: true, 'aria-label': 'Add hands' }, el('div', { class: 'library-head' }, el('h2', {}, 'Add hands'), back), el('p', { id: 'add-hint' }, 'Paste the text of finished hands, as many poker programs save them, or choose the files. Files with hands that this app has saved can be read again too, also those of version 6.4 to 6.6. Only no-limit hold\'em with 2 to 8 players can be added, and somebody must have paid the small blind.'),
    el('label', { for: 'add-text', class: 'label' }, 'Text of the hands'), text, problem, el('div', { class: 'row' }, send, pick, el('span', { class: 'hint' }, 'Large files take a while.')), file, el('div', { class: 'row' }, result, seeThem), remarks, left, rest)
  const wrong = (words, typed = false) => { put(problem, words); show(problem, !!words); attr(text, 'aria-invalid', words && typed ? 'true' : null) }      // typed: the fault is in the field, not in a file

  async function read(source, sum) {
    const { name, size } = source, how = (done) => { if (size > PART) put(result, 'Reading ' + (name ? '"' + name + '"' : 'the text') + ': ' + Math.floor(100 * done) + ' % done.') }; let empty = true, vain = 0
    if (size > FILE) throw new AppError('too-large', '"' + name + '" is larger than 2 GB. Divide it, and add the parts one after the other.'); how(0)
    for await (const { text: words, line, before } of partsOf(source)) {
      if (!words.trim()) continue; empty = false; how(before); if (vain === VAIN) throw new AppError('no-hands', 'No hand was found in the first ' + VAIN * PART / 1e6 + ' MB of ' + (name ? '"' + name + '"' : 'this text') + ', so the rest was not read.')
      const got = obj(await post('/api/library/import', { text: words }, 120000)), place = (x) => ({ ...obj(x), line: (num(obj(x).line) ?? 1) + line, name }), odd = arr(got.skipped), added = num(got.added) ?? 0, same = num(got.same) ?? 0
      for (const x of arr(got.notes).map(place)) { const known = sum.notes.get(x.about); if (known) known.hands += num(x.hands) ?? 1; else if (str(x.text)) sum.notes.set(x.about, { ...x, hands: num(x.hands) ?? 1 }) }      // one kind of remark once, with the first place
      sum.added += added; sum.same += same; sum.left += odd.length; sum.skipped.push(...odd.slice(0, SHOWN - sum.skipped.length).map(place)); vain = added || same ? NaN : vain + 1; if (got.over === true) break      // the library is full, or the app cannot use this kind of file. The reason is among the others
    }
    if (empty) throw new AppError('empty', '"' + name + '" is empty.')
  }
  /** Texts one after the other: files, or a Blob without a name with the text of the field. A file that cannot be used does not keep the others from being read; only without the app it goes no further. What was added stays, and is told. */
  async function run(sources) {
    const sum = { added: 0, same: 0, left: 0, skipped: [], notes: new Map() }, faults = [], typed = !sources[0].name; wrong(''); put(result, ''); for (const list of [remarks, left, rest]) show(list, false)
    const line = (x, words) => el('li', {}, el('b', {}, (x.name ? x.name + ', line ' : 'Line ') + whole(x.line)), ' ' + words)
    try {
      for (const source of sources) try { await read(source, sum) } catch (e) { if (!(e instanceof AppError)) throw e; faults.push(e.message); if (e.code === 'no-answer') break }
      if (typed && !faults.length && !sum.left && sum.added + sum.same) text.value = ''      // what could not be used can be looked at and corrected
    } finally {
      wrong(faults.join(' '), typed)
      const told = [sum.added && plural(sum.added, 'hand') + (sum.added === 1 ? ' was added' : ' were added'), sum.same && plural(sum.same, 'hand') + (sum.same === 1 ? ' was' : ' were') + ' in the library already', sum.left && plural(sum.left, 'part') + ' of the text could not be used'].filter(Boolean)
      put(result, told.length ? listed(told) + '.' : problem.textContent ? '' : 'No hand was found in this text.'); show(seeThem, sum.added > 0)
      for (const [list, lines] of [[remarks, [...sum.notes.values()].map((x) => line(x, x.text + (x.hands > 1 ? ' This concerns ' + plural(x.hands, 'hand') + '.' : '')))], [left, sum.skipped.map((x) => line(x, str(x.reason, 'This could not be read.')))]]) { list.replaceChildren(...lines); show(list, lines.length > 0) }
      put(rest, sum.left > sum.skipped.length ? 'And ' + whole(sum.left - sum.skipped.length) + ' more.' : ''); show(rest, !!rest.textContent)
      if (sum.added) done()
    }
  }
  file.addEventListener('change', () => { const all = [...file.files]; file.value = ''; if (all.length) start(pick, all) })
  /** One after the other: while one of the two buttons is at work, the other one rests. */
  const update = () => { for (const [button, other] of [[send, pick], [pick, send]]) able(button, online() && !other.hasAttribute('aria-busy')) }
  async function start(button, sources) { const over = press(button, () => run(sources), tell); update(); await over; update() }
  return { node, begin() { text.focus() }, update }
}
