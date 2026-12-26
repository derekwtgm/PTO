// One hand of the study library: the replay, and beside it what the solver thinks of every decision, the hand so far, the notes of the user, and the calculations
// that were kept. The step on the table and the decision that stands open beside it always belong together.
import { BB, DASH, STREET, obj, arr, num, str, el, icon, setIcon, put, attr, show, able, keyed, segment, walkable, whole, two, bb, gain, plural, moment, listed, said, saidYou, comma, AppError, button, field, newest, get, post, press, asking, dismiss } from './kit.js'
import { stakes } from './table.js'
import { createPlayer, without } from './player.js'
import { createOpponents, options } from './ranges.js'
import { GOALS, prizeText, groupText, goalText, goalIn, prizeWords, prizeFields } from './setup.js'
import { NEWEST, LEARNED } from './opponents.js'
import { ORIGIN, GAME, JUDGED, counted, lay, aboutOf, toDo, compared, Values, Judgement, Holding, Result } from './values.js'

const VIEWS = { review: 'Review', story: 'Story', notes: 'Notes', calculations: 'Calculations' }, STREETS = Object.keys(STREET)
const SOON_MS = 300, AGAIN_MS = 2500, QUIET_MS = 2000, MANY = 50      // how soon a hand is asked for again after a change and after a failure; after this time without a key a note is saved; so many kept calculations are listed at first
const elsewhere = newest(); let still = elsewhere()      // still: ends what was asked for a hand that is not looked at any more
/** What a hand is called: its title, or where it was played. */
export const nameOf = (hand) => { const h = obj(hand); return str(h.title) || (num(h.table) && num(h.hand) ? 'Table ' + h.table + ', hand ' + h.hand : str(h.text, 'A hand')) }

/** frame: what library.js gives to every part. open(id), open({ id, step }) or open({ calculation }) */
export function createReview({ tell, online, go, part }) {
  const asked = newest(); let id = null, data = null, drawn = '', wanted = null, view = 'review', visible = false, library = {}, had = null, due = false, busy = false, last = 0, pause = 0, seen = null, tops = {}      // id: the hand that was asked for; data: the one on the table; seen: the view that is shown; tops: how far the others were read
  const player = createPlayer({ id: 'study', other: (way) => { const to = part('hands')?.beside(obj(data?.hand).id)[way]; if (to) open(to) }, stepped: (frame) => decisions.at(arr(frame.actions).length - 1), silent })
  const decisions = createDecisions({ tell, online, toStep, go }), notes = createNotes({ tell, online, renew, gone: () => { leave(); go('hands') } }), kept = createKept({ tell, online, open, explore: (what) => go('explorer', what) })
  const views = { review: decisions.node, story: el('div', { class: 'study-view' }, player.decision, player.story), notes: notes.node, calculations: kept.node }, tabs = segment('study-view', Object.entries(VIEWS), view, 'What to show beside the table')
  const star = el('button', { type: 'button', class: 'star', id: 'study-star', onclick: () => press(star, async () => { const { id: of } = data.hand, yes = data.hand.star !== true; await post('/api/library/hand/change', { id: of, star: yes }); if (data?.hand.id === of) data.hand.star = yes; renew(of); draw() }, tell) }, icon('star'))
  const problem = el('p', { class: 'problem', role: 'alert', hidden: true }), words = el('p'), choose = button('Choose a hand', () => go('hands'), { id: 'study-choose' }), none = el('section', { class: 'study-none' }, el('h2', {}, 'No hand is open'), words, choose)
  const heading = el('h2', {}, 'Kept calculations'), told = el('p', { class: 'hint', id: 'study-told', hidden: true }), scroll = el('div', { class: 'scroll' }, Object.values(views)), side = el('section', { class: 'panel study-side', 'aria-label': 'About this hand' }, el('div', { class: 'study-head' }, heading, tabs, star), problem, told, scroll), node = el('div', { class: 'one-hand' }, none, player.node, side)
  tabs.addEventListener('change', (e) => { view = e.target.value; draw() })

  /** What stands in the part "Story" at a step without values from the game. */
  function silent(frame) { const [head, text] = without(frame); return head === 'No values for this step' ? ['No values from the game', 'The hand was not played here, or what the solver thought was not kept. "Review" shows what it thinks now.'] : head === 'The hand begins' ? [head, 'The next step shows the first action.'] : [head, text] }
  /** Shows the table right after this decision. */
  function toStep(step) { const at = player.hand ? player.hand.frames.findIndex((f) => arr(f.actions).length === step + 1) : -1; if (at >= 0) player.go(at) }
  /** Something was changed here. What was asked for before that is old now, and would show for a moment what was there before. */
  function renew(of) { if (busy && of === id) load() }
  function leave() { asked(); still = elsewhere(); id = null; data = null; drawn = ''; busy = false; player.set(null); draw() }

  function open(what) {
    const { id: to, step, calculation } = typeof what === 'string' ? { id: what } : obj(what)
    if (str(calculation)) { view = 'calculations'; kept.open(calculation) }
    if (str(to)) { if (to !== id && view === 'calculations') view = 'review'; id = to; wanted = num(step); load() }
    draw()
  }

  /** The hand is asked for again when the state says that something has changed. Its step stays then. */
  async function load() {
    const now = asked(), want = id; let far = false; busy = true; due = false      // far: a certain step was asked for, from another place
    try {
      const got = obj(await get('/api/library/hand?' + new URLSearchParams({ id: want }), undefined, now))
      const hand = { ...obj(got.hand), id: want }, frames = arr(got.frames).map(obj).map((f) => ({ ...f, hand: num(f.hand) > 0 ? f.hand : 1 })), key = JSON.stringify([want, frames, nameOf(hand)]), fresh = obj(data?.hand).id !== want      // a hand from a text can have no number, but the table lays cards only for one that has
      if (!frames.length) throw new AppError('no-frames', 'This hand cannot be shown step by step.')
      data = { hand, notes: arr(got.notes).filter((x) => str(x)), review: got.review ?? hand.review ?? null, decisions: arr(got.decisions).map((d) => ({ ...obj(arr(hand.actions)[obj(d).step]), ...obj(d) })).filter((d) => num(d.step) !== null && num(d.seat) !== null) }; pause = SOON_MS; put(problem, ''); if (fresh) { still = elsewhere(); tops = {}; scroll.scrollTop = 0 }
      decisions.set(data, fresh); notes.set(hand, fresh)
      if (key !== drawn) { const { at } = player; drawn = key; player.set({ title: nameOf(hand), frames, label: num(hand.table) && num(hand.hand) ? null : GAME[hand.kind] || 'Hand' }); if (!fresh && at) player.go(at) }
      if (wanted !== null) { toStep(wanted); wanted = null; far = true }
    } catch (e) { if (now.aborted) return; pause = AGAIN_MS; due = e.code !== 'no-hand'; if (e.code === 'no-hand') leave(); put(problem, e.message); if (!(e instanceof AppError)) console.error(e) }
    busy = false; last = Date.now(); draw(); if (far) node.scrollIntoView({ block: 'start' })
  }

  function draw() {
    const has = !!data, beside = has && part('hands')?.beside(data.hand.id) || {}, now = has ? view : 'calculations'; if (now !== seen) tops[seen] = scroll.scrollTop
    show(none, !has); put(words, id && !problem.textContent ? 'The hand is opened.' : 'Choose a hand in the list. Then you can go through it step by step, and the solver can review every decision.'); show(problem, !!problem.textContent); attr(node, 'data-none', !has); put(told, has ? data.notes.join(' ') : ''); show(told, !!told.textContent)
    show(tabs, has); show(star, has); show(heading, !has); for (const [name, x] of Object.entries(views)) show(x, name === now)
    for (const box of tabs.querySelectorAll('input')) { const yes = box.value === view; if (box.checked !== yes) box.checked = yes }
    if (has) { player.reach({ previous: !!beside.previous, next: !!beside.next }); const yes = data.hand.star === true; setIcon(star.firstChild, yes ? 'starred' : 'star'); attr(star, 'aria-pressed', String(yes)); attr(star, 'aria-label', 'Star: ' + nameOf(data.hand)) }
    enable(); kept.of(has ? data.hand.id : null); kept.update(had, visible && now === 'calculations'); if (now !== seen) { seen = now; scroll.scrollTop = tops[now] ?? 0; if (now === 'review') decisions.shown() }
  }
  function enable() { able(star, online()); decisions.enable(); notes.enable(); kept.enable() }
  draw()

  return {
    node, open,
    show(yes) { visible = yes; player.show(yes); if (yes) { if (id && (due || !data)) load(); draw(); decisions.shown() } },
    /** Esc: a question, or the field for another choice */
    close() { return dismiss(node) || (!!data && view === 'review' && decisions.close()) },
    update(state) {
      library = obj(state.library); const rev = num(library.rev); if (rev !== had) { if (had !== null) due = true; had = rev }
      if (visible && id && due && !busy && online() && Date.now() - last > pause) load()
      decisions.follow(library); kept.update(rev, visible && (!data || view === 'calculations')); enable()
    },
  }
}

// ---- every decision of the hand, street by street

/** toStep(step): puts the table right after this decision. go(part, what): leads to another part of the library. */
function createDecisions({ tell, online, toStep, go }) {
  let data = null, whose = '', now = -1, job = null, closed = null, rows = [], missed = false      // whose: 'all' or a seat; now: the last step that has happened on the table; closed: the step whose decision was closed by hand; missed: another decision was opened while nobody could see it
  const who = el('select', { id: 'review-seat', onchange: () => { whose = who.value; draw() } }), version = el('select', { id: 'review-version' }, LEARNED.map((v) => el('option', { value: v }, v)))
  const start = button('Review this hand', () => press(start, async () => { job = str(obj(await post('/api/library/review', { ids: [data.hand.id], seat: whose === 'all' ? 'all' : Number(whose) === data.hand.hero ? 'hero' : Number(whose), version: version.value, ...(given() ? { against: given() } : {}) })).job) || null; enable() }, tell), { id: 'review-start', class: 'btn go', 'data-busy': 'Starting' })
  const worst = button('Show the largest mistake', () => { closed = null; bring(data.review.worst.step); opened()?.deed.focus({ preventScroll: true }) }, { id: 'review-worst' }), figures = {}, fact = (name) => { const text = el('dd'), node = el('div', {}, el('dt', {}, name), text); figures[name] = text; return node }
  const sum = el('dl', { class: 'figures' }, fact('Score'), fact('Lost'), fact('Decisions')), about = el('p', { class: 'hint' }), first = el('div', { class: 'first-review' }, el('h3', {}, 'This hand was not reviewed yet'), el('p', {}, 'The solver looks at every decision once more, with more time than at a table, and compares what was done with the other choices.'))
  const list = el('div', { class: 'deeds', role: 'group', 'aria-label': 'The decisions of the hand' }), walk = walkable(list, '.deed', '', (b) => b.hasAttribute('aria-current')), nobody = el('p', { class: 'empty', hidden: true }, 'No cards of the players are known in this hand, so the solver cannot judge a decision.'), estimates = el('p', { class: 'hint' }, 'All values are estimates. They depend on what the solver assumes about the cards of the others.'), missing = el('p', { class: 'hint' })
  const options = el('div', { class: 'review-options' }, field('Whose decisions', who), field('Solver', version), el('div', { class: 'row' }, start, worst)), others = createOthers('Hands that you give a player count at every decision of this hand, whatever the player did before. For a single decision use "What if".'), node = el('div', { class: 'study-view' }, first, sum, about, missing, options, others.node, nobody, list, estimates), given = () => { const x = others.rivals.value(); return x.ranges || x.styles }

  const players = () => arr(data.hand.players).map(obj), known = () => players().filter((p) => arr(p.cards).length === 2), judged = () => { const r = data.review; return new Map(arr(obj(r).decisions).map(obj).map((d) => [d.step, d])) }
  const entries = () => [...list.known?.values() ?? []].flatMap((s) => [...s.rows.known?.values() ?? []])
  /** The decision that belongs to the step on the table: the last one that has happened. */
  const current = () => rows.filter((d) => d.step <= now).at(-1)?.step ?? null, opened = () => entries().find((x) => x.d.step === current())
  /** The decision that is open comes into view. asked: the user wants to see it, so where nothing but the page scrolls (in a low or narrow window) the page may do that. A step on the table leaves the table where it is. A decision that was pressed at the upper edge stays below the pointer: a second press there must not open its neighbour. */
  function look(asked) {
    const row = opened(), home = list.closest('.scroll'); missed = !list.checkVisibility(); if (!row || missed) return
    if (home.scrollHeight <= home.clientHeight + 1) { if (asked) row.node.scrollIntoView({ block: 'start' }); return }
    const box = home.getBoundingClientRect(), { top } = row.node.getBoundingClientRect(); if (top < box.top + 40 && top + row.deed.offsetHeight > box.top) { home.scrollTop += Math.min(0, top - box.top); return }
    if (top < box.top + 40 || top > box.bottom - 200) home.scrollTop += top - box.top - 40
  }
  function bring(step) { toStep(step); draw(); if (closed === null) look(true) }

  function draw() {
    if (!data) return
    const { hand } = data, seats = known(), can = seats.length > 0 && !arr(hand.posts).length, review = data.review && obj(data.review), seen = judged(), size = num(hand.bb) ?? 100
    keyed(who, [...seats.map((p) => [String(p.seat), str(p.position, 'Seat ' + (p.seat + 1)) + (p.seat === hand.hero ? ' (you)' : '')]), ...(seats.length > 1 ? [['all', 'Everybody whose cards are known']] : [])], ([v]) => v, ([v]) => ({ node: el('option', { value: v }) }), (v, [, words]) => put(v.node, words)); if (who.value !== whose) who.value = whose
    rows = data.decisions.filter((d) => (whose === 'all' ? seats.some((p) => p.seat === d.seat) : d.seat === Number(whose)) && STREETS.includes(d.street)).sort((a, b) => a.step - b.step)
    show(first, !review && can); show(sum, !!review); show(about, !!review); show(nobody, !seats.length); show(options, can); show(others.node, can); others.rivals.set(players().filter((p) => String(p.seat) !== whose)); show(estimates, !!review && rows.length > 0); put(start.lastChild, review ? 'Review again' : 'Review this hand'); start.classList.toggle('go', !review)
    if (review) {
      const list = arr(review.decisions).map(obj), prize = review.unit === 'prize', words = Object.entries(JUDGED).map(([w, [name]]) => [list.filter((d) => d.word === w).length, name.toLowerCase()]).filter(([n]) => n).map(([n, w]) => n + ' ' + w + (/mistake/.test(w) && n > 1 ? 's' : ''))
      put(figures.Score, num(review.score) === null ? DASH : whole(review.score) + ' of 100'); put(figures.Lost, num(review.loss) === null ? DASH : review.loss < 0.005 ? 'nothing' : two(review.loss) + BB); put(figures.Decisions, listed(words) || DASH)
      const whom = review.seat === 'all' ? 'everybody whose cards are known' : str(obj(players().find((p) => p.seat === review.seat)).position, 'one player')
      put(about, 'Decisions of ' + whom + ', reviewed ' + moment(review.at) + ' with solver ' + str(review.version, 'of an unknown version') + '.' + (review.version && review.version !== NEWEST ? ' This is an older version. ' + NEWEST + ' is newer.' : '') + (num(review.unclear) ? ' For ' + plural(review.unclear, 'decision') + ' the solver found no result.' : '') + (prize ? ' The solver counted prizes, and here they are shown in big blinds of about the same worth.' : '') + (review.against ? ' The others were given hands or a way of playing that you chose.' : '') + arr(review.notes).filter((x) => str(x)).map((x) => ' ' + x).join(''))
    }
    const rules = obj(hand.rules), cup = hand.kind === 'tournament', lacks = can && hand.origin === 'import' && (cup ? !arr(rules.prizes).length : num(rules.rakePercent) === null); show(missing, lacks); if (lacks) put(missing, 'You can fill in the ' + (cup ? 'prizes' : 'rake') + ' of this hand under "Notes".' + (review ? '' : ' Until then the solver ' + (cup ? 'counts only chips.' : 'does not count it.')))
    const mistake = num(obj(obj(review).worst).step); show(worst, mistake !== null && rows.some((d) => d.step === mistake))
    keyed(list, STREETS.filter((s) => rows.some((d) => d.street === s)), (s) => hand.id + s, (s) => { const cards = el('span'), total = el('span', { class: 'total' }), rows = el('ul'); return { cards, total, rows, node: el('section', {}, el('h4', {}, el('span', {}, STREET[s][0].toUpperCase() + STREET[s].slice(1)), cards, total), rows) } }, (v, s) => {
      lay(v.cards, arr(hand.board).slice(...{ preflop: [0, 0], flop: [0, 3], turn: [3, 4], river: [4, 5] }[s]), 'light'); const of = obj(obj(obj(review).streets)[s]); put(v.total, num(of.score) === null || whose !== String(review.seat) ? '' : 'Score ' + whole(of.score))
      keyed(v.rows, rows.filter((d) => d.street === s), (d) => d.step, create, (row, d) => fill(row, d, seen.get(d.step) || null, size))
    })
    walk(); enable()
  }

  function create() {
    const mark = icon('off', 'mark'), did = el('span', { class: 'did' }), says = el('span', { class: 'deed-word' }), points = el('span', { class: 'points' }), more = createMore({ tell, online, go, hand: () => data.hand, name: () => nameOf(data.hand) + ': ' + did.textContent })
    const row = { mark, did, says, points, more, deed: el('button', { type: 'button', class: 'deed', onclick: () => { closed = row.d.step === current() && closed !== row.d.step ? row.d.step : null; bring(row.d.step) } }, mark, did, says, points) }
    return Object.assign(row, { node: el('li', {}, row.deed, more.node) })
  }
  function fill(row, d, j, size) {
    const you = d.seat === data.hand.you, bet = d.street !== 'preflop' && obj(d.legal).canCheck === true, [word, sign] = JUDGED[obj(j).word] || [j ? 'no result' : 'not reviewed', 'off'], lost = num(obj(j).lossBB) ?? num(obj(j).loss), open = d.step === current() && closed !== d.step
    row.d = d; setIcon(row.mark, sign); attr(row.mark, 'data-mark', sign); put(row.did, (you ? 'You' : str(d.position, 'Seat ' + (d.seat + 1))) + ' ' + (you ? saidYou : said)(d, size, bet))
    put(row.says, word + (/istake/.test(word) && lost !== null ? ', ' + two(lost) + BB : '')); put(row.points, num(obj(j).score) === null || !JUDGED[j.word] ? '' : whole(j.score))
    attr(row.deed, 'aria-current', open ? 'step' : null); attr(row.deed, 'aria-expanded', String(open)); attr(row.deed, 'aria-label', row.did.textContent + ': ' + row.says.textContent + (row.points.textContent ? ', score ' + row.points.textContent + ' of 100' : '')); attr(row.deed, 'data-quiet', !j)
    row.more.update(d, j, size, open)
  }
  function enable() { const yes = online() && !!data; able(start, yes && !job && who.options.length > 0); for (const row of entries()) row.more.enable() }

  return {
    node, enable,
    set(next, fresh) {
      const { hand, review } = next, before = data?.review; data = next; const seats = known(), has = (s) => seats.some((p) => p.seat === s)
      if (fresh) { now = -1; job = null; closed = null; others.rivals.clear() }
      if (fresh || !has(Number(whose)) && whose !== 'all' || (review && review.at !== obj(before).at)) whose = review && (review.seat === 'all' || has(review.seat)) ? String(review.seat) : has(hand.hero) ? String(hand.hero) : seats.length > 1 ? 'all' : seats.length ? String(seats[0].seat) : ''
      draw()
    },
    /** Another step is on the table. The keyboard goes along when it stood in the decision before. */
    at(step) {
      if (step === now) return; const had = list.contains(document.activeElement); now = step; closed = null; draw(); const row = opened()
      if (had && row && !row.node.contains(document.activeElement)) row.deed.focus({ preventScroll: true })
      look()
    },
    /** The decisions can be seen again: what has happened meanwhile comes into view. */
    shown() { if (missed) look(); for (const row of entries()) row.more.shown() },
    follow(library) { others.follow(library); const { last } = library; if (job && obj(library.job).id !== job && (obj(last).id === job || !library.job)) { job = null; enable() } for (const row of entries()) row.more.follow(library) },
    close: () => entries().some((row) => row.more.close()),
  }
}

/** The hands or the way of playing that the user gives the others, behind a line that opens it. The lists of ranges are asked for as soon as it is open. hint: what has to be known before something is chosen; changed(): something else was chosen */
function createOthers(hint = '', changed) {
  let had = null, rev = null; const rivals = createOpponents({ changed }), node = el('details', { class: 'as-table', ontoggle: () => load() }, el('summary', {}, 'Give the others hands or a way of playing'), hint ? el('p', { class: 'hint' }, hint) : null, rivals.node), load = () => { if (node.open && rev !== null && rev !== had) { had = rev; rivals.refresh(rev) } }
  return { node, rivals, follow(library) { rev = num(library.rev); if (node.checkVisibility()) load() } }
}

/** What stands below a decision when it is open: the judgement, the values, what the others can hold, the versions side by side, and another choice. */
function createMore({ tell, online, go, hand, name }) {
  let d = null, judged = null, about = null, made = null, job = null, looked = null, fetching = false, late = null      // made: the elements, made when the decision is opened for the first time; late: a result that came while nobody could see it, until its decision is opened again
  const node = el('div', { class: 'deed-more', hidden: true })

  function make() {
    const judgement = new Judgement(), values = new Values(), others = new Holding(), compare = button('Compare the solvers', () => press(compare, async () => { job = str(obj(await post('/api/library/compare', { id: hand().id, step: d.step })).job) || null; looked = null; draw() }, tell), { 'data-busy': 'Starting' })
    const wait = el('p', { class: 'hint', role: 'status' }), side = new Result(), sideKeep = createKeeper({ tell, online }), sideBox = el('div', { class: 'outcome-box', hidden: true }, el('h4', { tabindex: '-1' }, 'The versions of the solver side by side'), side.node, sideKeep.node)
    const act = el('select', { onchange: () => draw() }), size = el('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', maxlength: '9' }), sizeName = el('span'), sizeField = el('label', { class: 'one' }, sizeName, size), hint = el('p', { class: 'hint' }), wrong = el('p', { class: 'problem', role: 'alert', hidden: true }), other = new Result(), otherKeep = createKeeper({ tell, online }), otherName = el('h4', { tabindex: '-1' }), otherSays = el('p', { class: 'hint' }), otherBox = el('div', { class: 'outcome-box', hidden: true }, otherName, otherSays, other.node, otherKeep.node), others2 = createOthers('', () => say(''))
    const calculate = button('Calculate', () => press(calculate, () => ask(), say), { 'data-busy': 'Calculating' }), form = el('div', { class: 'what-if', hidden: true }, el('form', { class: 'review-options', onsubmit: (e) => { e.preventDefault(); if (!calculate.disabled) calculate.click() } }, field('Another choice', act), sizeField, calculate), hint, others2.node, wrong, otherBox)
    const what = button('What if …', () => { show(form, form.hidden); attr(what, 'aria-expanded', String(!form.hidden)); if (!form.hidden) act.focus() }, { 'aria-expanded': 'false' }); comma(size); size.addEventListener('input', () => say(''))
    const say = (words, amount) => { put(wrong, words); show(wrong, !!words); attr(size, 'aria-invalid', amount ? 'true' : null) }      // amount: it is the reason
    const here = () => ({ id: hand().id, step: d.step }), explore = button('What to do with every hand here', () => go('explorer', here())), practise = button('Practise this', () => go('training', { from: here() }))
    const notes = el('p', { class: 'hint' }); node.append(judgement.node, values.node, others.node, notes, el('div', { class: 'row' }, compare, what, explore, practise), wait, sideBox, form)
    made = { explore, practise, others2, otherName, otherSays, judgement, values, others, notes, compare, wait, side, sideKeep, sideBox, act, size, sizeName, sizeField, hint, other, otherKeep, otherBox, calculate, form, what, say }
    const { legal, currentBet, pot, toCall } = d, chips = about.size, least = num(obj(legal).minRaiseTo) ?? 0, most = num(obj(legal).maxRaiseTo) ?? 0, like = Math.round((num(currentBet) ?? 0) + (num(pot) ?? 0) + (num(toCall) ?? 0)), start = Math.max(least, Math.min(most, like === d.amount ? Math.round(like * 0.6) : like))      // at first a bet as large as the pot
    act.append(...[...(obj(legal).canCheck ? [['check', 'Check']] : [['fold', 'Fold'], ['call', 'Call ' + bb(obj(legal).callAmount, chips) + BB]]), ...(obj(legal).canRaise ? [['raise', about.bet ? 'Bet' : 'Raise'], ...(least < most ? [['all-in', 'All-in, ' + bb(most, chips) + BB]] : [])] : [])].map(([v, w]) => el('option', { value: v }, w)))
    if (obj(legal).canRaise) { act.value = 'raise'; size.value = plain(start / chips) }
  }
  const plain = (x) => String(Number(x.toFixed(2))), range = () => { const l = obj(d.legal); return [num(l.minRaiseTo) ?? 0, num(l.maxRaiseTo) ?? 0] }
  /** The choice in the form: { type, amount in chips } or a sentence about what is wrong. */
  function chosen() {
    const { act, size } = made, [least, most] = range(); if (act.value === 'all-in') return { type: 'raise', amount: most }
    if (act.value !== 'raise') return { type: act.value, amount: 0 }
    const x = Number(size.value.trim().replace(',', '.')), chips = Math.round(x * about.size), near = about.size / 20; if (!size.value.trim() || !Number.isFinite(x)) return 'Write the amount as a number, for example 7.5.'
    if (chips < least - near || chips > most + near) return 'This is possible from ' + plain(least / about.size) + ' to ' + plain(most / about.size) + BB + '.'
    return { type: 'raise', amount: Math.max(least, Math.min(most, chips)) }
  }
  async function ask() {
    const idea = chosen(); if (typeof idea === 'string') { made.say(idea, true); made.size.focus(); return }
    // what was played is valued too, so that both can be compared. 1 stands for a call
    const { played } = about, also = [idea, played].flatMap((a) => (a.type === 'raise' ? [a.amount] : a.type === 'call' ? [1] : [])), { rivals } = made.others2, given = rivals.value(), as = rivals.words(), got = obj(await post('/api/library/answer', { id: hand().id, step: d.step, version: NEWEST, effort: 3, also: [...new Set(also)], ...(as ? { spot: given } : {}) }, 60000, still))
    const on = { ...about, idea }, asked = toDo(idea, on).slice(3); made.other.update(got, on); put(made.otherName, 'What if: ' + asked); put(made.otherSays, as && 'Calculated with these others: ' + as + '.'); show(made.otherSays, !!as); made.otherKeep.set(got, 'What if: ' + name(), 'Asked for: ' + asked + '. ' + (as && 'The others: ' + as + '. ') + compared(arr(got.answers)[0], on)); show(made.otherBox, true); bring(made.otherBox, true)
  }
  /** What was asked for is there: as much of it as possible comes into view, its heading always, and the keyboard goes to its heading. Who is writing keeps the field, and then only something they wait for at this moment (waits) moves the panel. */
  function bring(box, waits) {
    const at = document.activeElement, free = at === document.body || (node.contains(at) && !at.matches('input, select, textarea')); late = box.checkVisibility() ? null : box; if (late || !(free || waits)) return
    for (const x of [box, box.firstChild]) x.scrollIntoView({ block: 'nearest' }); if (free) box.firstChild.focus({ preventScroll: true })
  }
  /** The comparison is asked for when it can be ready: when the state no longer shows it as running and something has changed since the last question. */
  async function fetchIt(key) {
    const want = job; let there = false; fetching = true; looked = key
    try {
      const got = obj(await get('/api/library/calculation?' + new URLSearchParams({ id: want }))); if (job !== want) return
      if (!got.job) { job = null; made.side.update(got, about); made.sideKeep.set(got, name()); show(made.sideBox, true); there = true }
    } catch (e) { if (job === want) { if (e.code === 'no-answer') looked = null; else job = null } if (!(e instanceof AppError)) console.error(e) } finally { fetching = false; draw(); if (there) bring(made.sideBox) }
  }
  function draw() {
    if (!made) return; const { act } = made, raise = act.value === 'raise', [least, most] = range()
    put(made.wait, job ? 'The versions are compared now. How far this is stands at the top.' : ''); show(made.wait, !!job); show(made.sizeField, raise); show(made.hint, raise); put(made.sizeName, about.bet ? 'Bet, in BB' : 'Raise to, in BB'); put(made.hint, 'Possible is ' + plain(least / about.size) + ' to ' + plain(most / about.size) + BB + '.'); enable()
  }
  function enable() { if (!made) return; able(made.compare, online() && !job); able(made.calculate, online()); able(made.explore, online()); able(made.practise, online()); made.sideKeep.enable(); made.otherKeep.enable() }

  return {
    node, enable,
    update(decision, j, size, open) {
      d = decision; judged = j; about = aboutOf(d, size, { played: { type: d.type, amount: d.type === 'raise' ? d.amount : 0 } }); const own = arr(obj(j).choices).map(obj).find((c) => c.chosen === true && c.type === d.type); if (own) about.played = { type: own.type, amount: own.amount }; if (arr(hand().posts).length) open = false; show(node, open); if (late?.checkVisibility()) late = null; if (!open && !made) return      // posts: nothing can be calculated for such a hand, and the line above it says why
      if (!made) make(); const rules = JSON.stringify(hand().rules); if (made.rules && made.rules !== rules) { job = null; show(made.sideBox, false); show(made.otherBox, false) } made.rules = rules      // these results counted other prizes or another rake
      const { actions, players } = hand(), gone = arr(actions).slice(0, d.step).filter((a) => obj(a).type === 'fold').map((a) => a.seat); made.others2.rivals.set(arr(players).map(obj).filter((p) => p.seat !== d.seat && !gone.includes(p.seat)))
      const has = !!judged; show(made.judgement.node, has); show(made.values.node, has && arr(judged.choices).length > 0); show(made.others.node, has)
      if (has) { made.judgement.update(judged); made.values.update({ choices: judged.choices, evUnit: judged.evUnit }, about); made.others.update(judged.assumed) }
      const notes = has ? arr(judged.notes).filter((x) => str(x)).join(' ') : ''; put(made.notes, notes); show(made.notes, !!notes)
      draw()
    },
    shown() { if (late?.checkVisibility()) bring(late, true) },
    follow(library) { made?.others2.follow(library); if (!job || fetching || obj(library.job).id === job || !online()) return; const key = obj(library.job).id + '|' + obj(library.last).id; if (key !== looked) fetchIt(key) },
    close() { if (!made || node.hidden) return false; if (made.others.close()) return true; if (made.form.hidden) return false; const had = made.form.contains(document.activeElement); show(made.form, false); attr(made.what, 'aria-expanded', 'false'); if (had) made.what.focus(); return true },
  }
}

/** A title and a button below a result: it stays in the library when the user wants it. where: what is said then */
export function createKeeper({ tell, online, where = 'It is kept. You find it under "Calculations".' }) {
  let calculation = null, note = ''
  const title = el('input', { type: 'text', maxlength: '120', autocomplete: 'off' }), keep = button('Keep this calculation', () => press(keep, async () => { const had = row.contains(document.activeElement), mine = calculation; await post('/api/library/calculation/keep', { id: mine.id, title: title.value.trim(), note }); if (calculation !== mine) return; calculation = null; draw(); if (had) told.focus() }, tell), { 'data-busy': 'Keeping' }), told = el('p', { class: 'fine', role: 'status', tabindex: '-1' }), row = el('form', { class: 'review-options', onsubmit: (e) => { e.preventDefault(); if (!keep.disabled) keep.click() } }, field('Title', title), keep), node = el('div', { class: 'keeper' }, row, told)
  function draw() { show(row, !!calculation); put(told, calculation ? '' : where); enable() }
  const enable = () => able(keep, online() && !!calculation)
  return { node, enable, set(next, name, words = '') { calculation = str(obj(next).id) && obj(next).kept !== true ? next : null; note = words; title.value = name.slice(0, 120); draw() } }
}

// ---- what the user writes about the hand, and where it comes from

function createNotes({ tell, online, renew, gone }) {
  let hand = null, open = false, quiet = 0, lost = false      // lost: something was not saved because the app did not answer
  const names = new Map(), marks = () => arr(hand.marks).map((m) => str(m) || str(obj(m).id)).filter(Boolean)      // names: of the marks
  const title = el('input', { type: 'text', id: 'note-title', maxlength: '120', autocomplete: 'off' }), note = el('textarea', { id: 'note-text', rows: '5', maxlength: '5000' }), tags = el('input', { type: 'text', id: 'note-tags', maxlength: '900', autocomplete: 'off', 'aria-describedby': 'note-hint' }), told = el('p', { class: 'fine', role: 'status' }), wrong = el('p', { class: 'problem', role: 'alert', hidden: true }), again = button('Try to save again', () => press(again, store, tell), { id: 'note-again', hidden: true, 'data-busy': 'Saving' })
  const hero = el('select', { id: 'note-hero', onchange: () => press(hero, async () => { const { id } = hand, seat = hero.value === '' ? null : Number(hero.value); await post('/api/library/hand/change', { id, hero: seat }); renew(id); if (hand?.id === id) { hand.hero = seat; put(told, 'Saved.') } }, tell).then(() => { hero.value = looked() }) }), facts = {}, fact = (name) => { const text = el('dd'), node = el('div', {}, el('dt', {}, name), text); facts[name] = { text, node }; return node }
  // What a text does not say about its game. It has a button of its own: a list of prizes that is half finished would count, and the review that did not count it goes
  const amount = (id) => { const f = el('input', { type: 'text', id, inputmode: 'decimal', maxlength: '7', autocomplete: 'off' }); comma(f); return f }, rake = amount('note-rake'), cap = amount('note-cap'), own = prizeFields('note'), size = () => { const all = arr(hand.players).map((p) => num(obj(p).before) ?? 0); return [all.length, Math.round(all.reduce((a, b) => a + b, 0) / all.length / hand.bb * 10) / 10] }
  const goal = el('select', { id: 'note-goal', onchange: () => { if (goal.value === 'own') { own.prizes.focus(); return } const x = goal.value ? goalText(goal.value, ...size()) : { prizes: '', others: '' }; own.prizes.value = x.prizes; own.others.value = x.others } }), look = () => { goal.value = goalIn({ prizes: own.prizes.value.trim(), others: own.others.value.trim() }, ...size()) }; options(goal, [['', 'Not known, only chips count'], ...GOALS.slice(1)]); own.node.addEventListener('input', look)
  const why = el('p', { class: 'hint' }), bad = el('p', { class: 'problem', role: 'alert', hidden: true }), done = el('p', { class: 'fine', role: 'status' }), title2 = el('h3'), prizes = el('div', { class: 'hand-rules' }, field('What was played for', goal), own.node), rakes = el('div', { class: 'form-row' }, field('Rake in percent', rake), field('At most, in BB', cap)), say = (text) => { put(bad, text); show(bad, !!text) }; let filled = ''      // these rules stand in the fields
  const count = button('Save', () => press(count, async () => { put(done, ''); const { id, kind } = hand, got = obj(await post('/api/library/hand/change', { id, rules: kind === 'tournament' ? { prizes: own.prizes.value, others: own.others.value } : { rakePercent: rake.value, rakeCapBB: cap.value } })); renew(id); if (hand?.id !== id) return; hand.rules = obj(got.rules); fill(); put(done, 'Saved.' + (got.dropped ? ' The review did not count this and is gone. Review the hand again.' : '')) }, say), { id: 'note-rules', type: 'submit', 'data-busy': 'Saving' })
  const paid = el('form', { class: 'hand-rules', onsubmit: (e) => e.preventDefault() }, title2, why, prizes, rakes, bad, el('div', { class: 'row' }, count), done)
  /** The rules of the hand come into the fields when they are others than before; what is just being typed stays. */
  function fill(fresh) {
    const r = obj(hand.rules), cup = hand.kind === 'tournament', key = JSON.stringify([hand.kind, r]); show(paid, hand.origin === 'import'); show(prizes, cup); show(rakes, !cup); put(title2, cup ? 'Prizes' : 'Rake'); if (fresh) { say(''); put(done, '') } if (!fresh && key === filled) return; filled = key
    put(why, (cup ? 'Texts of hands do not say the prizes. Fill them in, and the solver counts them, not only chips.' : 'Texts of hands do not say how many percent are taken from each pot. Fill it in, and the solver counts it.') + ' A review that did not count this is gone then.')
    own.prizes.value = prizeText(r.prizes); own.others.value = groupText(r.others); rake.value = num(r.rakePercent) ?? ''; cap.value = num(r.rakeCapBB) || ''; look()
  }
  const list = el('dl', { class: 'facts' }, ['Played', 'Game', 'Prizes', 'Rake', 'Comes from', 'Added', 'Result', 'Marks'].map(fact)), people = el('ul', { class: 'people', 'aria-label': 'The players' }), reveal = el('input', { type: 'checkbox', id: 'note-names', role: 'switch', onchange: () => { open = reveal.checked; draw() } }), named = el('label', { class: 'switch' }, reveal, el('i'), el('span', {}, 'Show the names of the players'))
  const drop = asking('Delete this hand', () => 'Delete this hand with its notes? This cannot be undone.', (b) => press(b, async () => { await post('/api/library/hand/delete', { ids: [hand.id] }); clearTimeout(quiet); hand = null; gone() }, tell))
  const node = el('div', { class: 'study-view' }, field('Title', title), field('Note', note), field('Your tags', tags), el('p', { class: 'hint', id: 'note-hint' }, 'Separate several tags with commas, for example: river, big pot. What you write is saved by itself.'), told, wrong, again, field('The player you look at', hero), paid, el('h3', {}, 'About this hand'), list, named, people, drop.node)

  const words = () => ({ title: title.value.trim(), note: note.value.trim(), tags: [...new Set(tags.value.split(',').map((x) => x.trim().replace(/^#/, '')).filter(Boolean))] }), was = () => ({ title: str(hand.title), note: str(hand.note), tags: arr(hand.tags).filter((x) => str(x)) }), unsaved = () => !!hand && JSON.stringify(words()) !== JSON.stringify(was())
  /** Saves what was written. When this is not possible the words stay in the fields, and the reason is told. */
  async function store() {
    clearTimeout(quiet); lost = false; if (!unsaved()) { show(wrong, false); show(again, false); return }
    const mine = hand, now = words()
    try { await post('/api/library/hand/change', { id: mine.id, ...now }); Object.assign(mine, now); renew(mine.id); if (hand?.id === mine.id) { Object.assign(hand, now); put(told, 'Saved.'); show(wrong, false); show(again, false) } } catch (e) {
      const text = e instanceof AppError ? e.message : 'Something went wrong in this window.'; if (hand?.id !== mine.id) tell('What you wrote about "' + nameOf(mine) + '" was not saved. ' + text); else { lost = e.code === 'no-answer'; put(told, ''); put(wrong, 'This was not saved yet. ' + text); show(wrong, true); show(again, true) }
      if (!(e instanceof AppError)) console.error(e)
    }
  }
  // when a field is left, and when no key is pressed for a moment: the window can be closed at any time
  for (const f of [title, note, tags]) { f.addEventListener('change', store); f.addEventListener('input', () => { put(told, ''); clearTimeout(quiet); quiet = setTimeout(() => { if (online()) store() }, QUIET_MS) }) }

  const looked = () => (arr(obj(hand).players).some((p) => obj(p).seat === hand.hero) ? String(hand.hero) : '')
  function draw() {
    if (!hand) return; const players = arr(hand.players).map(obj), size = hand.bb, won = (p) => (hand.unfinished === true || num(p.stack) === null || num(p.before) === null ? null : p.stack - p.before), foreign = players.some((p) => str(p.name))
    keyed(hero, [['', 'Nobody'], ...players.map((p) => [String(p.seat), str(p.position, 'Seat ' + (p.seat + 1)) + (p.seat === hand.you ? ' (you played this seat)' : '')])], ([v]) => 'o' + v, ([v]) => ({ node: el('option', { value: v }) }), (v, [, w]) => put(v.node, w)); if (hero.value !== looked() && document.activeElement !== hero && !hero.hasAttribute('aria-busy')) hero.value = looked()
    const rules = hand.origin === 'import' ? {} : obj(hand.rules)
    for (const [name, text] of Object.entries({ Played: moment(hand.playedAt), Game: [GAME[hand.kind], plural(players.length, 'player'), stakes(hand).replace('Blinds', 'blinds')].filter(Boolean).join(', '), Prizes: arr(rules.prizes).length ? prizeWords(rules) : '', Rake: num(rules.rakePercent) ? rules.rakePercent + '%' + (num(rules.rakeCapBB) ? ' up to ' + rules.rakeCapBB + BB : '') : '', 'Comes from': (ORIGIN[hand.origin] || 'Unknown') + (num(hand.table) && num(hand.hand) ? ', table ' + hand.table + ', hand ' + hand.hand : ''), Added: moment(hand.addedAt), Result: str(hand.text), Marks: marks().map((m) => names.get(m)).filter(Boolean).join(', ') })) { put(facts[name].text, text === DASH ? '' : text); show(facts[name].node, !!facts[name].text.textContent) }
    show(named, foreign); if (reveal.checked !== open) reveal.checked = open
    keyed(people, players, (p) => p.seat, () => { const who = el('b'), name = el('span', { class: 'name' }), chips = el('span'), cards = el('span', { class: 'shown-cards' }), hidden = el('span', { class: 'meta' }, 'cards not known'), end = el('span', { class: 'gain' }); return { who, name, chips, cards, hidden, end, node: el('li', {}, who, name, chips, cards, hidden, end) } }, (v, p) => {
      put(v.who, str(p.position, 'Seat ' + (p.seat + 1))); put(v.name, foreign && open ? str(p.name) : ''); show(v.name, !!v.name.textContent); put(v.chips, bb(p.before, size) + BB); const two = arr(p.cards).length === 2; lay(v.cards, two ? p.cards : []); show(v.cards, two); show(v.hidden, !two); put(v.end, gain(won(p), size)); attr(v.end, 'data-tone', won(p) > 0 ? 'good' : null)
    })
  }
  return {
    node,
    enable() { able(again, online()); able(hero, online()); able(count, online()); drop.able(online()); if (lost && online()) store() },
    set(next, fresh) {
      if (fresh && unsaved()) store()      // it belongs to the hand before
      const keep = !fresh && unsaved(), typed = document.activeElement; hand = next; const now = was()
      if (!keep) for (const [f, value] of [[title, now.title], [note, now.note], [tags, now.tags.join(', ')]]) if (f.value !== value && (fresh || typed !== f)) f.value = value
      if (fresh) { put(told, ''); show(wrong, false); show(again, false); node.querySelector('.asking:not([hidden])')?.dispatchEvent(new Event('keep')) }
      fill(fresh); draw(); if (marks().some((m) => !names.has(m))) get('/api/library').then((x) => { for (const m of counted(obj(x).marks)) names.set(m.id, m.name); draw() }, () => {})      // the app names only marks that a hand has, and this hand can be newer than what is known
    },
  }
}

// ---- the calculations that were kept

/** open({ id, step }): shows the hand of a calculation; explore(what): the charts show what this part cannot show. */
function createKept({ tell, online, open: toHand, explore }) {
  let list = [], own = null, had = null, busy = false, asked = 0, many = MANY, opened = null, last = 0, came = false      // own: the hand on the table; opened: the calculation that stands open
  const problem = el('p', { class: 'problem', role: 'alert', hidden: true }), none = el('p', { class: 'empty', hidden: true }, 'No calculation was kept yet. Open a decision of a hand, compare the solvers or ask "What if", and press "Keep this calculation".'), all = el('p', { class: 'hint', hidden: true }, 'These are all calculations that you kept, also those of other hands and of the charts. Those of this hand come first.'), rows = el('ul', { class: 'calculations', 'aria-label': 'Kept calculations' }), more = button('Show more', () => { many += MANY; draw() }, { id: 'kept-more', hidden: true }), node = el('div', { class: 'study-view' }, problem, none, all, rows, more), sorted = () => (own ? [...list].sort((a, b) => (b.hand === own) - (a.hand === own)) : list)
  async function load(rev) {
    const mine = ++asked; busy = true
    try { const got = obj(await get('/api/library/calculations')); if (mine !== asked) return; list = arr(got.calculations).map(obj).filter((c) => str(c.id)); had = rev; came = true; put(problem, '') } catch (e) { if (mine !== asked) return; put(problem, e.message); if (!(e instanceof AppError)) console.error(e) }
    busy = false; last = Date.now(); const v = rows.known?.get(opened); if (v) v.read = false; draw()      // the hand of what stands open can have changed
  }
  function create(c) {
    const title = el('b'), meta = el('span', { class: 'meta' }), result = new Result(), about = el('p', { class: 'hint' }), wrong = el('p', { class: 'problem', role: 'alert', hidden: true }), hand = button('Open the hand', () => toHand({ id: v.c.hand, step: v.c.step })), charts = button('Open it in the charts', () => explore({ calculation: v.c.id }))
    const drop = asking('Delete', () => 'Delete this calculation?', (b) => press(b, async () => { await post('/api/library/calculation/delete', { id: v.c.id }); list = list.filter((x) => x.id !== v.c.id); draw(); (rows.querySelector('.calculation') || node.closest('.panel').querySelector('input:checked'))?.focus() }, tell)), box = el('div', { class: 'deed-more', hidden: true }, about, wrong, result.node, el('div', { class: 'row' }, hand, charts, drop.node))
    const v = { c, title, meta, result, about, wrong, hand, charts, drop, box, whole: null, deed: el('button', { type: 'button', class: 'calculation', onclick: () => { opened = opened === v.c.id ? null : v.c.id; draw(); bring(v) } }, title, meta) }
    return Object.assign(v, { node: el('li', {}, v.deed, box) })
  }
  /** The whole calculation is asked for when it is opened, and again when something in the library has changed. */
  async function read(v) {
    const first = !v.whole; v.reading = true
    try { v.whole = obj(await get('/api/library/calculation?' + new URLSearchParams({ id: v.c.id }))); put(v.wrong, '') } catch (e) { v.whole = null; put(v.wrong, e.message); if (!(e instanceof AppError)) console.error(e) }
    v.reading = false; v.read = true; draw(); if (first) bring(v)
  }
  /** What was opened comes into view, at least its beginning. */
  const bring = (v) => { if (opened === v.c.id && v.node.checkVisibility()) for (const x of [v.node, v.deed]) x.scrollIntoView({ block: 'nearest' }) }
  function draw() {
    show(problem, !!problem.textContent); show(none, came && !list.length); show(all, !!own && list.length > 0); show(more, list.length > many)
    keyed(rows, sorted().slice(0, many), (c) => c.id, create, (v, c) => {
      const open = c.id === opened; v.c = c; put(v.title, str(c.title, 'A calculation')); put(v.meta, [moment(c.at), !!own && c.hand === own && 'this hand', c.words !== c.title && str(c.words), arr(c.versions).length && 'solver ' + arr(c.versions).map((x) => str(x)).join(', ')].filter((x) => x && x !== DASH).join(' · ')); attr(v.deed, 'aria-expanded', String(open)); show(v.box, open); if (!open) return
      if (!v.reading && !v.read) read(v)
      const whole = obj(v.whole), known = !!v.whole && v.result.update(whole); show(v.result.node, known); show(v.wrong, !!v.wrong.textContent); show(v.charts, !!v.whole && !known); show(v.hand, !!str(c.hand)); put(v.about, [str(whole.changed), str(c.note)].filter(Boolean).join(' ')); show(v.about, !!v.about.textContent)
    })
    enable()
  }
  const enable = () => { for (const v of rows.known?.values() ?? []) v.drop.able(online()) }
  return { node, enable, open(id) { opened = id; const v = rows.known?.get(id); if (v) v.read = false; many = Math.max(many, sorted().findIndex((c) => c.id === id) + 1); draw() }, of(id) { if (id !== own) { own = id; draw() } }, update(rev, visible) { if (visible && !busy && online() && (rev !== had || !came) && Date.now() - last > (problem.textContent ? AGAIN_MS : SOON_MS)) load(rev) } }
}
