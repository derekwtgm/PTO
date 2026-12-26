// Charts before the flop, and the walk through a hand after them: what a solver does with every hand at one place of a hand, and which hands the players can have there.
// Everything on the screen belongs to one situation (a "spot" of app/service/library/spot.js). A chart is only the place where a walk begins: a press on an action goes on.
import { BB, DASH, POSITION, STREET, obj, arr, num, str, el, put, attr, show, able, keyed, segment, walkable, bb, listed, said, signed, two, choiceName, cardWords, cardLine, Card, comma, AppError, told, button, field, newest, get, post, press } from './kit.js'
import { times } from './decision.js'
import { aboutOf, lay, Result } from './values.js'
import { KINDS, COMBOS, Matrix, byKind, cardName, kindOf, mixed, shaded, valued, tones, inField, picture } from './matrix.js'
import { createOpponents, options } from './ranges.js'
import { createKeeper } from './review.js'
import { GOALS, prizeText, groupText, goalText, goalIn, goalWords, prizeWords, prizeFields } from './setup.js'
import { NEWEST, LEARNED } from './opponents.js'

const SOON_MS = 300, LONG_MS = 60000, CARDS = { preflop: 0, flop: 3, turn: 4, river: 5 }, SEATS = { 2: 'BTN/SB BB', 3: 'BTN SB BB', 4: 'UTG BTN SB BB', 5: 'UTG CO BTN SB BB', 6: 'UTG HJ CO BTN SB BB', 7: 'UTG UTG+1 HJ CO BTN SB BB', 8: 'UTG UTG+1 MP HJ CO BTN SB BB' }      // a word about waiting comes only after so long; what every hand is worth can take this long on a busy computer; the versions that have a strategy for all hands; so many shared cards lie on the table; who sits there, in the order in which they act before the flop
const sum = (list) => list.reduce((a, b) => a + b, 0)

// ---- groups of hands: what two cards make together with the shared ones. The names and the borders are those of app/service/library/marks.js

const OWN = ['Pair TT to AA', 'Pair 66 to 99', 'Pair 22 to 55', 'Two cards T or higher, one suit', 'Two cards T or higher, two suits', 'Ace with a lower card, one suit', 'Ace with a lower card, two suits', 'Neighbours of one suit (like 76s)', 'One rank between, one suit (like 86s)', 'Other cards of one suit', 'Other cards']
const MADE = ['Four of a kind or better', 'Full house', 'Flush', 'Straight', 'Three of a kind', 'Two pair', 'Pair above the shared cards', 'Top pair', 'Low or middle pair', 'No pair'], DRAWS = ['One card short of a flush', 'Straight draw with two or more ranks', 'Straight draw with one rank (gutshot)']
function ownOf(h) {
  const a = Math.floor(h / 13), b = h % 13, high = Math.max(a, b), low = Math.min(a, b), one = a > b; if (a === b) return high >= 8 ? 0 : high >= 4 ? 1 : 2
  return low >= 8 ? (one ? 3 : 4) : high === 12 ? (one ? 5 : 6) : !one ? 10 : high - low === 1 ? 7 : high - low === 2 ? 8 : 9
}
/** The highest card of a straight in these ranks (one bit for each), or -1. The ace also stands below the two. */
const straightIn = (bits) => { const x = bits << 1 | bits >> 12 & 1; for (let i = 9; i >= 0; i--) if ((x >> i & 31) === 31) return i + 3; return -1 }
const bitsOf = (cards) => cards.reduce((bits, c) => bits | 1 << (c >> 2), 0), topOf = (bits, n) => Array.from({ length: 13 }, (_, i) => 12 - i).filter((r) => bits >> r & 1).slice(0, n)
/** From a straight on: the number of its name in MADE and what decides between two of them. null: less than a straight */
function strong(cards) {
  const count = Array(13).fill(0), suits = [0, 0, 0, 0]; for (const c of cards) { count[c >> 2]++; suits[c & 3] |= 1 << (c >> 2) }
  const most = (n, but = -1) => { for (let r = 12; r >= 0; r--) if (count[r] >= n && r !== but) return r; return -1 }, best = Math.max(...suits.map(straightIn)), four = most(4), three = most(3), pair = three < 0 ? -1 : most(2, three), flush = suits.find((bits) => topOf(bits, 5).length === 5), line = straightIn(bitsOf(cards))
  return best >= 0 ? [0, 99, best] : four >= 0 ? [0, four, topOf(bitsOf(cards) & ~(1 << four), 1)[0]] : pair >= 0 ? [1, three, pair] : flush ? [2, ...topOf(flush, 5)] : line >= 0 ? [3, line] : null
}
/** What the two cards add to the shared ones. What lies on the table for everybody is nothing of one's own. */
function madeOf(x, y, board) {
  const a = x >> 2, b = y >> 2, shared = board.map((c) => c >> 2), count = (r) => shared.filter((z) => z === r).length, top = Math.max(...shared), best = strong([x, y, ...board])
  if (best) return (board.length === 5 && String(strong(board)) === String(best)) || shared.some((r) => count(r) === 4) ? 9 : best[0]
  if (a === b) return count(a) ? 4 : a > top ? 6 : 8
  if (count(a) === 2 || count(b) === 2) return 4
  return count(a) && count(b) ? 5 : count(a) || count(b) ? ((count(a) && a === top) || (count(b) && b === top) ? 7 : 8) : 9
}
function drawsOf(x, y, board) {
  const all = [x, y, ...board], own = bitsOf(all), shared = bitsOf(board), out = []; if ([x, y].some((c) => all.filter((z) => (z & 3) === (c & 3)).length === 4)) out.push(0)
  if (straightIn(own) < 0) { let ranks = 0; for (let r = 0; r < 13; r++) if (!(own >> r & 1) && straightIn(own | 1 << r) > straightIn(shared | 1 << r)) ranks++; if (ranks) out.push(ranks > 1 ? 1 : 2) }
  return out
}
/** The groups that exist: [{ name, hands: their numbers }]. Before the flop the numbers are kinds of hands (0 to 168), later pairs of cards (0 to 1,325). */
export function groupsOf(board) {
  const sort = (names, of) => names.map((name, i) => ({ name, hands: of.flatMap(([n, list]) => (list.includes(i) ? [n] : [])) })).filter((g) => g.hands.length); if (!board.length) return sort(OWN, KINDS.map(({ h }) => [h, [ownOf(h)]]))
  const free = COMBOS.map(([x, y], c) => [c, x, y]).filter(([, x, y]) => !board.includes(x) && !board.includes(y)); return [...sort(MADE, free.map(([c, x, y]) => [c, [madeOf(x, y, board)]])), ...(board.length < 5 ? sort(DRAWS, free.map(([c, x, y]) => [c, drawsOf(x, y, board)])) : [])]
}

// ---- numbers of a strategy: { choices, shares[choice][hand] in thousandths (-1: not there), values, noise, ranges { seat: [0 to 1000] }, actor }

/** How much each hand counts: how likely the player who acts still has it, times the number of its pairs of cards. */
const weightsOf = (s) => { const own = obj(s.ranges)[s.actor]; return s.shares[0].map((x, i) => (x < 0 ? 0 : (own ? own[i] : 1000) * (s.hands === 169 ? KINDS[i].combos.length : 1))) }
/** How often each choice is taken with some of the hands, 0 to 1, and how large a part of all hands they are. */
export function partOf(s, hands) { const w = weightsOf(s), all = sum(w), some = sum(hands.map((i) => w[i])); return { part: all ? some / all : 0, shares: s.choices.map((_, c) => (some ? sum(hands.map((i) => w[i] * s.shares[c][i])) / some / 1000 : 0)) } }
const DOES = ['folds', 'checks or calls', 'raises', 'goes all-in']
/** What another version does differently with every kind of hand: null, or { off: in how many of all cases it does something else (0 to 1), change: for folding, calling, raising, all-in }. most: the bet that is all-in */
export function differ(a, b, most, held = null) {
  const of = (s) => { const list = s.shares.map((row) => byKind(row, held)); return KINDS.map(({ h }) => { const n = [0, 0, 0, 0]; s.choices.forEach((c, i) => { n[c.type === 'fold' ? 0 : c.type !== 'raise' ? 1 : c.amount >= most ? 3 : 2] += list[i][h] ?? 0 }); const all = sum(n); return all ? n.map((x) => x / all) : null }) }, [x, y] = [of(a), of(b)]
  return KINDS.map(({ h }) => { if (!x[h] || !y[h]) return null; const change = y[h].map((v, i) => v - x[h][i]); return { change, off: sum(change.map(Math.abs)) / 2 } })
}
const changed = (d) => listed(d.change.map((v, i) => [v, i]).filter(([v]) => Math.abs(v) >= 0.005).sort((a, b) => Math.abs(b[0]) - Math.abs(a[0])).map(([v, i]) => DOES[i] + ' ' + times(Math.abs(v) * 100) + ' of 100 times ' + (v > 0 ? 'more' : 'less')))

/** How a strategy was found: in a few words beside the square, and as sentences */
const HOW = { learned: ['learned beforehand, an estimate', 'This strategy was learned beforehand, from hands that the solver played against itself. The numbers are estimates.'], played: ['played out, an estimate', 'Hands were played to their end to find this. The numbers are estimates, and close decisions can be wrong.'], solved: ['solved for this river', 'It was calculated for exactly this river and for the hands that the players can have here.'], exact: ['exact for these hands', 'Nothing comes after this decision, so the value is exact for these hands.'] }

export function createExplorer({ tell, online, goTo }) {
  const want = { kind: 'cash', players: 6, depthBB: 100, ante: 'none', position: 'BTN', facing: 'nothing', version: NEWEST }
  let shown = null, made = null, view = 'do', group = null, pick = null, mine = null, other = null, picked = []      // shown: { spot, here, strategy (null when cards are missing or the hand is over), notes, … }; made: where it comes from, { form: what the form said then, words and more: its chart, chart: the chart itself when hands were played out for it, walked: the hand went on from there, hand: another page has opened it }; pick: the hand that is looked at, { h, c: its pair of cards or null }; mine: the hand of the user; other: the strategy of the other version
  const asked = newest(), single = newest(); let waiting = 0, asking = false, job = null, looked = null, visible = false, started = false, cached = {}, had = null, behind = null      // behind: asks for what the form or the hands of the others say, as long as its answer is not there

  // ---- what the solver is asked

  const wait = el('p', { class: 'hint', role: 'status' }), problem = el('p', { class: 'problem', role: 'alert', hidden: true }), say = (words) => { put(problem, words); show(problem, !!words) }
  /** Only the newest question counts: the one before is ended, and so is a chart that is still being made for it. work(signal): { strategy, … }, a place without a decision, or { job }. Hands that are missing for a player are asked for here, where the line of this player can be seen. Such a refusal does not end a chart that is still being made, as long as the form says what it said when this chart was asked for. */
  async function ask(work, then = take, slow = 'The solver is asked …') {
    const said = JSON.stringify(want); if (job?.said === said && shown?.strategy) try { opponents.value(free(shown.here)) } catch (e) { say(told(e)); return false }
    const now = asked(), over = () => { asking = false; clearTimeout(waiting); put(wait, '') }; over(); asking = true; say(''); waiting = setTimeout(() => { put(wait, slow); asking = false; enable() }, SOON_MS); if (job) { const { id } = job; job = null; if (online()) post('/api/library/job/cancel', { id }).catch(() => {}) }
    try { if (shown?.strategy) opponents.value(free(shown.here)); const got = obj(await work(now)); if (now.aborted) return false; over(); if (!str(got.job)) { then(got); return true } job = { id: got.job, then, said }; looked = null; put(wait, 'This takes longer. How far it is stands at the top.'); enable(); return true } catch (e) { if (now.aborted) return false; over(); say(told(e)); enable(); return false }
  }
  async function follow(library) {
    if (!job || job.busy || obj(library.job).id === job.id || !online()) return; const key = obj(library.job).id + '|' + obj(library.last).id, mine = job; if (key === looked) return; looked = key; mine.busy = true
    try { const got = obj(await get('/api/library/calculation?' + new URLSearchParams({ id: mine.id }))); if (job !== mine || got.job) return; job = null; put(wait, ''); say(''); mine.then(got) } catch (e) { if (job !== mine) return; if (e.code === 'no-answer') looked = null; else { job = null; put(wait, ''); if (e.code !== 'cancelled') say(e.message) } } finally { mine.busy = false; enable() }
  }
  const version = () => (LEARNED.includes(want.version) ? want.version : NEWEST), free = (here) => (seat) => seat !== here.actor && arr(here.players).some((p) => p.seat === seat && !p.folded)
  /** The strategy at a place of a hand, with the hands that the user gave the others there. */
  const node = (now, spot, here, more = {}) => post('/api/library/node', { spot: { ...spot, ranges: {}, styles: {}, ...opponents.value(free(here)) }, version: version(), ...more }, LONG_MS, now)
  /** Goes to a place of a hand. When a card is missing or the hand is over, there is no strategy. A walk that comes back to a chart that knows more than the learned strategy gets it again. */
  const walk = (spot, then) => ask(async (now) => { const { chart, form: by } = obj(made); if ((!then || then === walked) && chart && obj(chart.strategy).version === by.version && JSON.stringify(chart.spot.actions) === JSON.stringify(spot.actions) && !Object.keys(opponents.value(free(chart.here))).length) return chart; const at = obj(await post('/api/library/spot', { spot: { ...spot, ranges: {}, styles: {} } }, undefined, now)); return obj(at.here).status === 'betting' ? node(now, at.spot, at.here) : at }, then)
  /** The same place with the hands that the others have now. */
  const again = () => walk(shown.spot)
  /** The chart of the form. The lists of the form depend on each other, so they are asked for first. */
  const chart = () => { behind = chart; return ask(async (now) => {
    if (!want.depthBB) throw new AppError('bad-stack', 'Write a stack from 1 to 1,000 big blinds.'); const { facing, ...rest } = want, lists = obj(await get('/api/library/chart/options?' + new URLSearchParams(rest), LONG_MS, now))
    fill(lists); if (slow()) return { form: true }
    const got = obj(await get('/api/library/chart?' + new URLSearchParams(want), LONG_MS, now)), given = got.here && Object.keys(opponents.value(free(got.here))).length; return given ? { ...await node(now, got.spot, got.here), chart: got.words } : got
  }, charted) }
  const charted = (got) => take(got, { form: { ...want }, words: str(got.chart ?? got.words), more: beside(), chart: !got.chart && (slow() || obj(got.strategy).played) ? got : null }), opened = (got) => take(got, { form: { ...want }, hand: true })
  /** What the words of a chart leave out: the kind of game, the ante and the prizes, as the form calls them */
  const beside = () => [kind, ante, ...(kind.value === 'tournament' ? [goals] : [])].map((box) => (box === goals && !want.prizes ? 'No prizes' : box.selectedOptions[0].textContent))
  /** Does the form still say what it said when the place that is shown was asked for? but: this choice does not matter */
  const fits = (but) => Object.keys({ ...made.form, ...want }).every((k) => k === but || made.form[k] === want[k])
  function take(got, from = made) { behind = null; if (got.form) { draw(); return } if (!got.here) return; if (!arr(got.here.players).length) throw new AppError('damaged', 'This place in a hand cannot be shown. Choose another one.'); const s = obj(got.strategy).shares ? got.strategy : null, words = opponents.words(free(got.here)), unused = got.what === 'chart' && words; shown = { ...got, strategy: s, notes: [...arr(got.notes), unused && 'The hands that you gave the others are not counted in this chart.'] }; made = from; cached = {}; other = null; group = null; picked = []; pick = pick || mine !== null ? { h: pick?.h ?? mine, c: null } : null; forget(); if (!s || (/^worth/.test(view) && !s.values) || (/^range/.test(view) && !obj(s.ranges)[view.slice(6)]) || view === 'other') view = 'do'; if (s) keeper.set(got, str(got.words, 'Strategy'), unused ? '' : words); draw() }

  // ---- the form for a chart

  const select = (id, items) => el('select', { id }, items.map(([v, w]) => el('option', { value: v }, w))), kind = select('chart-kind', [['cash', 'Cash game'], ['tournament', 'Tournament']]), players = select('chart-players', [2, 3, 4, 5, 6, 7, 8].map((n) => [n, n + ' players'])), ante = select('chart-ante', [['none', 'No ante'], ['each', 'Everybody pays 0.1 BB'], ['big', 'The big blind pays 1 BB']])
  const depth = el('input', { type: 'text', id: 'chart-depth', inputmode: 'decimal', autocomplete: 'off', maxlength: '6' }), depths = el('div', { class: 'row', role: 'group', 'aria-label': 'Usual stacks' }, [10, 20, 40, 100, 200].map((n) => button(String(n), () => { depth.value = n; change() }, { 'data-depth': n, 'aria-label': n + ' big blinds' }))), position = el('select', { id: 'chart-position' }), where = el('p', { class: 'hint' }), before = el('select', { id: 'chart-before' }), solver = select('chart-version', [...LEARNED.map((v) => [v, v === NEWEST ? v + ', the newest' : v]), ['5.39', '5.39, takes half a minute']])
  const make = button('Calculate this chart', () => press(make, () => { if (!read()) depth.focus(); return slow() && want.depthBB ? ask((now) => get('/api/library/chart?' + new URLSearchParams(want), LONG_MS, now), charted) : chart() }, say), { id: 'chart-make', class: 'btn go', 'data-busy': 'Starting' }), slowly = el('p', { class: 'hint' }), form = el('fieldset', { class: 'chart-form' }, field('Kind of game', kind), field('Players', players), el('div', {}, field('Stack of everybody, in BB', depth), depths), field('Ante', ante), field('Who has to act', position), where, field('What has happened before', before), field('Solver', solver), slowly), apart = el('p', { class: 'hint', id: 'chart-apart', hidden: true })
  const slow = () => want.version === '5.39' || /(^|, )push$/.test(want.facing)
  const goals = el('select', { id: 'chart-prizes', 'aria-describedby': 'chart-goal' }), goal = el('p', { class: 'hint', id: 'chart-goal' }), aims = prizeFields('chart-own'), goalField = field('Prizes', goals); options(goals, GOALS); form.firstChild.after(goalField, goal, aims.node)
  /** What is played for goes along as text, and only when there is something. Own numbers begin with those that counted before. */
  function aim(seats, stackBB) {
    const paid = kind.value === 'tournament', x = paid ? goals.value : ''; if (x === 'own' && aims.node.hidden && want.prizes) for (const k of ['prizes', 'others']) aims[k].value = want[k] || ''
    show(goalField, paid); show(goal, paid); show(aims.node, x === 'own'); const text = x === 'own' ? { prizes: aims.prizes.value.trim(), others: aims.others.value.trim() } : x ? goalText(x, seats, stackBB) : {}; put(goal, goalWords(x, seats) + (x === 'own' && !text.prizes && !text.others ? ' Until then only chips count.' : ''))
    for (const k of ['prizes', 'others']) if (text[k]) want[k] = text[k]; else delete want[k]
  }
  /** What stands in the form now is what is wanted. A stack that is none is 0: no chart fits to it, and none is made for it. */
  function read() {
    const n = Number(depth.value.replace(',', '.')), good = n >= 1 && n <= 1000; attr(depth, 'aria-invalid', good ? null : 'true')
    const now = Number(players.value), of = (x) => SEATS[x].split(' '), seats = of(now), at = of(want.players).includes(position.value) ? position.value : want.position, late = of(want.players).reverse().indexOf(at); if (now !== want.players) opponents.clear()      // until its lists are there, the form can name a position of the number before
    Object.assign(want, { kind: kind.value, players: now, depthBB: good ? n : 0, ante: ante.value, position: seats.includes(at) ? at : seats[Math.max(0, seats.length - 1 - late)], facing: before.value || want.facing }); aim(now, n); return good      // a position that is not there any more: the one that acts as late
  }
  const change = () => { read(); chart() }
  form.addEventListener('change', (e) => { if (e.target !== solver) { change(); return } want.version = solver.value; if (made && (made.walked || made.hand) && LEARNED.includes(want.version) && fits('version')) walk(shown.spot, (got) => take(got, { ...made, form: { ...want } })); else chart() })
  /** The lists of the form. What was chosen stays when it still exists; else the nearest is taken. */
  function fill({ positions, position: at, facing }) {
    const groups = arr(facing).map((g) => ({ group: str(g.name), items: arr(g.list).map((x) => [x.id, x.words]) })), all = groups.flatMap((g) => g.items.map(([id]) => id)), short = (x) => x.replace(/ raise [\d.]+/g, ' raise'), first = (f) => all.find(f)
    options(position, arr(positions).map((p) => [p, p])); position.value = want.position = str(at, want.position); options(before, groups); before.value = want.facing = all.includes(want.facing) ? want.facing : first((x) => short(x) === short(want.facing)) ?? first((x) => x === 'nothing') ?? first((x) => /^BTN(\/SB)? raise/.test(x)) ?? all[0] ?? 'nothing'
  }
  comma(depth); const reset = (from = {}) => { players.value = want.players; depth.value = want.depthBB; attr(depth, 'aria-invalid', null); ante.value = want.ante; solver.value = want.version; kind.value = want.kind; Object.assign(want, { prizes: prizeText(from.prizes), others: groupText(from.others) }); goals.value = goalIn(want, want.players, want.depthBB); aims.node.hidden = true; aim(want.players, want.depthBB) }

  // ---- the middle: where the hand stands, the way to it, the square, and the actions to go on with

  const heading = el('h2'), chips = el('p', { class: 'meta' }), source = el('span', { class: 'source' }), meaning = el('span', { class: 'hint', id: 'explorer-meaning' }), still = el('p', { class: 'still', role: 'status' }), sees = el('select', { id: 'explorer-view', onchange: () => look(sees.value) }), way = el('ol', { class: 'way', 'aria-label': 'What has happened. A press goes back to the time before it.' }), back = button('One step back', () => walk(until(arr(shown.here.history).length - 1), walked), { id: 'explorer-back' })
  const matrix = new Matrix({ label: 'All hands', pick: (h) => { pick = pick?.h !== h ? { h, c: null } : mine !== null && mine !== h ? { h: mine, c: null } : null; forget(); draw() } }), next = el('ul', { class: 'next-moves', 'aria-label': 'Press an action to go on' }), amount = el('input', { type: 'text', id: 'explorer-amount', inputmode: 'decimal', autocomplete: 'off', maxlength: '9' }), amountName = el('span')
  const own = el('form', { class: 'own-move', onsubmit: (e) => { e.preventDefault(); if (!send.disabled) send.click() } }, el('label', { class: 'own' }, amountName, amount, 'BB')), send = button('Go on', () => { const to = sized(); if (to) { amount.value = ''; walk(after({ type: 'raise', amount: to }), walked) } }, { id: 'explorer-send' }), onward = el('div', { class: 'onward' }, next, own), wayLine = el('div', { class: 'way-line', hidden: true }, back, way), ended = el('p', { class: 'empty' }); own.append(send); comma(amount)
  const deck = el('div', { class: 'deck', role: 'group', 'aria-label': 'All cards' }, [3, 2, 1, 0].map((suit) => el('div', {}, Array.from({ length: 13 }, (_, i) => (12 - i) * 4 + suit).map((c) => { const view = new Card(); view.set(c, 'light'); return el('button', { type: 'button', class: 'deck-card', 'data-card': c, 'aria-label': cardWords(c), onclick: () => lift(c) }, view.node) })))), stops = walkable(deck, 'div', 'button')
  const chance = button('Random cards', () => { const left = [...deck.querySelectorAll('.deck-card:not(:disabled)')].map((b) => Number(b.dataset.card)).filter((c) => !picked.includes(c)); while (picked.length < shown.here.missing) picked.push(...left.splice(Math.floor(Math.random() * left.length), 1)); dealt() }, { id: 'explorer-random' }), choose = el('div', { class: 'choose-cards', hidden: true }, el('div', { class: 'row' }, el('p', { id: 'explorer-missing' }), chance), deck)
  const walked = (got) => take(got, { ...made, walked: got !== made.chart }), until = (step) => ({ ...shown.spot, board: str(shown.spot.board).slice(0, 2 * CARDS[shown.here.history[step].street]), actions: shown.spot.actions.slice(0, step) }), after = (action) => ({ ...shown.spot, actions: [...shown.spot.actions, action] })
  /** Back to the time before the cards of a street were chosen. */
  const undealt = (street) => ({ ...shown.spot, board: str(shown.spot.board).slice(0, 2 * { flop: 0, turn: 3, river: 4 }[street]), actions: shown.spot.actions.slice(0, shown.here.history.filter((a) => CARDS[a.street] < CARDS[street]).length) })
  function lift(card) { picked = picked.includes(card) ? picked.filter((c) => c !== card) : [...picked, card]; if (picked.length >= shown.here.missing) dealt(); else draw() }
  function dealt() { const spot = { ...shown.spot, board: str(shown.spot.board) + picked.map(cardName).join('') }; draw(); walk(spot, walked) }
  function sized() {
    const { legal, bb: size } = shown.here, x = Number(amount.value.trim().replace(',', '.')), to = Math.round(x * size), near = size / 20, plain = (n) => String(Number((n / size).toFixed(2)))
    if (!amount.value.trim() || !Number.isFinite(x)) { say('Write the amount as a number, for example 7.5.'); amount.focus(); return 0 } if (to < legal.minRaiseTo - near || to > legal.maxRaiseTo + near) { say('This is possible from ' + plain(legal.minRaiseTo) + ' to ' + plain(legal.maxRaiseTo) + BB + '.'); amount.focus(); return 0 } return Math.max(legal.minRaiseTo, Math.min(legal.maxRaiseTo, to))
  }
  /** Another thing to look at in the same place. What is not there yet is asked for. */
  function look(to) {
    const now = view, s = shown.strategy, failed = (yes) => { if (!yes && view === to) { view = now; draw() } }
    if (behind && ((/^worth/.test(to) && !s.values) || (to === 'other' && !other))) { behind().then(() => (behind || !sees.querySelector('[value="' + to + '"]') ? draw() : look(to))); return } view = to      // other hands were chosen a moment ago: their strategy comes first
    if (/^worth/.test(to) && !s.values) ask((end) => node(end, shown.spot, shown.here, { values: true }), (got) => { const { choices, values, noise } = obj(got.strategy), names = (l) => arr(l).map((c) => c.type + c.amount).join(); if (arr(s.played).length && values && names(choices) === names(s.choices)) Object.assign(s, { values, noise }); else take(got); view = to; draw() }, 'What every hand is worth is calculated. This can take half a minute.').then(failed)
    else if (to === 'other' && !other) ask((end) => node(end, shown.spot, shown.here, { version: rival() }), (got) => { other = obj(got.strategy).shares ? got.strategy : null; draw() }).then(failed)
    else draw()
  }
  const rival = () => LEARNED.find((v) => v !== obj(shown.strategy).version), river = () => shown?.strategy && shown.here.street === 'river' && shown.here.players.filter((p) => !p.folded).length === 2 && shown.strategy.version === NEWEST

  // ---- the side: one hand, the groups, the players

  const handHead = el('div', { class: 'one-kind' }), handTitle = el('h3'), handWords = el('span', { class: 'hint' }), isMine = button('This is my hand', () => { mine = mine === pick.h ? null : pick.h; draw() }, { 'aria-pressed': 'false', id: 'explorer-mine' }), handRows = el('ul', { class: 'hand-shares' }), cardsList = el('ul', { class: 'pairs-of-cards', 'aria-label': 'The pairs of cards of this hand' }), result = new Result(), calculate = button('Calculate this hand', () => press(calculate, one, say), { 'data-busy': 'Calculating', id: 'explorer-hand' }), handHint = el('p', { class: 'hint' }), origin = el('p', { class: 'hint' }), outcome = el('div', { class: 'result' }, origin, result.node), handBox = el('section', { class: 'this-hand', 'aria-label': 'One hand' }, handHead, handHint, handRows, cardsList, el('div', { class: 'row' }, calculate, isMine), outcome)
  handHead.append(handTitle, handWords)
  const groups = el('ul', { class: 'groups', 'aria-label': 'Groups of hands' }), people = el('ul', { class: 'holders', 'aria-label': 'What the players can have' }), opponents = createOpponents({ styles: false, changed: () => { if (behind !== chart) behind = again; behind() } }), given = el('details', { class: 'as-table' }, el('summary', {}, 'Give the others hands of your choice'), opponents.node)
  const solve = button('Solve this river', () => ask((now) => node(now, shown.spot, shown.here, { solved: true, values: true }), walked, 'The river is solved …'), { id: 'explorer-solve', class: 'btn go' }), solveHint = el('p', { class: 'hint' }), study = button('Open "Solver study"', () => goTo('study'), { id: 'explorer-study' }), full = el('div', { class: 'river-box' }, solveHint, el('div', { class: 'row' }, solve, study)), why = el('p', { class: 'hint' }), notes = el('p', { class: 'hint' }), keeper = createKeeper({ tell, online, where: 'It is kept. You find it in the part "Review", under "Calculations".' })
  const side = el('section', { class: 'panel explorer-side', 'aria-label': 'About this place' }, el('div', { class: 'scroll' }, handBox, full, el('section', {}, el('h3', {}, 'Groups of hands'), groups), el('section', {}, el('h3', {}, 'What the players can have'), people, given), el('section', {}, el('h3', {}, 'Where the numbers come from'), why, notes, keeper.node)))
  const play = el('div', { class: 'explorer-play', hidden: true }, onward, el('div', { class: 'explorer-see' }, el('div', { class: 'explorer-head' }, el('label', { class: 'own' }, 'The square shows', sees), el('p', {}, source, ' ', meaning)), matrix.node)), middle = el('section', { class: 'panel explorer-square', 'aria-label': 'The strategy' }, el('div', { class: 'scroll' }, el('div', { class: 'range-head' }, heading, chips), wayLine, problem, wait, still, play, choose, ended))
  const part = el('div', { class: 'explorer-part' }, el('section', { class: 'panel explorer-form', 'aria-label': 'Choose a chart' }, el('div', { class: 'scroll' }, el('h3', {}, 'Charts before the flop'), apart, form), make), middle, side)
  /** The solver takes its time for one hand: every choice with its value. It is no longer wanted when another hand or another place is looked at. */
  async function one() {
    const now = single(), { h, c } = pick, there = cards(h), pair = COMBOS[c ?? there[0]], got = obj(await post('/api/library/answer', { spot: { ...shown.spot, ranges: {}, styles: {}, ...opponents.value(free(shown.here)), hero: shown.here.actor, cards: pair.map(cardName).join('') }, version: version(), effort: 3 }, LONG_MS, now)), { version: above, method } = shown.strategy
    result.update(got); put(origin, 'Calculated just now for this hand alone, by solver ' + str(obj(arr(got.answers)[0]).version, version()) + '. ' + (handRows.firstChild ? 'The numbers above are from solver ' + above + ', ' + str(HOW[method]?.[0], 'an estimate') + '. ' : '') + 'At a table the solver plays by a calculation like this one.'); show(outcome, true)
  }
  const forget = () => { single(); show(outcome, false) }
  const cards = (h) => { const board = arr(shown.here.board); return KINDS[h].combos.filter((c) => !COMBOS[c].some((x) => board.includes(x))) }

  // ---- drawing

  function draw() {
    const { strategy: s, here } = shown || {}, about = here && aboutOf(here, here.bb), { size, most, bet } = about || {}, name = (c) => choiceName(c, size, c.type === 'raise' && c.amount >= most, bet) + (c.type === 'raise' ? BB : ''), low = (c) => inField(c, size, most, bet)
    show(side, !!s); if (!shown) { enable(); return }
    const live = here.players.filter((p) => !p.folded), acts = here.status === 'betting'; put(heading, acts ? STREET[here.street][0].toUpperCase() + STREET[here.street].slice(1) + ': ' + here.position + ' has to act' : str(here.words)); put(chips, 'Pot ' + bb(here.pot, here.bb) + BB + (acts ? ', ' + (here.toCall ? bb(here.toCall, here.bb) + BB : 'nothing') + ' to call' : '') + ', ' + live.length + ' players in the hand' + (arr(obj(shown.spot).prizes).length ? '. ' + prizeWords(shown.spot, true) : '')); show(choose, here.status === 'awaiting-board'); show(ended, here.status === 'over'); put(ended, 'The hand is over here. Go one step back, or press an action in the line above.'); show(play, !!s)
    drawWay(here); if (here.status === 'awaiting-board') drawDeck(here); const words = [shown.changed, ...arr(shown.notes)].filter((x) => str(x)).join(' '); put(notes, words); show(notes, !!words); if (!s) { enable(); return }
    const [how, more] = HOW[s.method] || [str(s.method), ''], tone = tones(s.choices); put(source, 'Solver ' + str(s.version) + ', ' + how + '.'); put(why, 'Solver ' + str(s.version) + '. ' + more + (s.method === 'solved' ? ' Another strategy could win at most ' + two(Math.max(0.01, s.gap * 100)) + '% of the pot more against it.' : ''))
    options(sees, [['do', 'What ' + s.position + ' does with every hand'], ...(s.values || (s.version === NEWEST && here.street === 'preflop') ? [{ group: 'What a hand is worth', items: [['worth', 'The best choice'], ...s.choices.map((c, i) => ['worth:' + i, name(c)])] }] : []), ...(s.ranges ? [{ group: 'Which hands a player can have', items: arr(s.players).map((p) => ['range:' + p.seat, p.position]) }] : []), ...(LEARNED.includes(s.version) && s.method !== 'solved' ? [{ group: 'Another version of the solver', items: [['other', 'What ' + rival() + ' does differently']] }] : [])]); if (sees.value !== view) sees.value = view
    square(s, here, low)
    keyed(next, s.choices.map((c, i) => ({ c, i })), ({ c }) => c.type + c.amount, () => { const level = el('i'), text = el('b'), part = el('span'), v = { level, text, part, go: el('button', { type: 'button', class: 'next-move', onclick: () => walk(after({ type: v.c.type, amount: v.c.amount }), walked) }, el('span', { class: 'level' }, level), text, part) }; v.node = el('li', {}, v.go); return v }, (v, { c, i }) => { v.c = c; v.level.style.background = tone[i].colour; v.level.style.height = tone[i].high * 100 + '%'; put(v.text, name(c)); put(v.part, num(c.percent) === null ? DASH : c.percent.toFixed(1) + '%'); attr(v.go, 'title', 'Go on after: ' + s.position + ' ' + said({ ...c, allIn: c.type === 'raise' && c.amount >= most, paid: here.toCall }, size, bet)) })
    show(own, obj(here.legal).canRaise === true); put(amountName, bet ? 'Another bet' : 'Another raise, to')
    drawHand(s, here, name, tone); drawGroups(s, here, low, tone); drawPeople(s, here); opponents.set(here.players.filter((p) => !p.folded), here.actor)
    const solved = s.method === 'solved'; show(full, live.length === 2 && here.street !== 'preflop'); show(solve, river() && !solved); show(study, here.street !== 'river'); put(solveHint, here.street !== 'river' ? 'A full solution of the flop or the turn between two players still needs solver 5.39. It has a page of its own.' : solved ? 'This river is solved. The square can show what every hand is worth.' : s.version !== NEWEST ? 'A river between two players can be solved with solver ' + NEWEST + '.' : 'Two players are left, so this river can be solved: the solver then calculates it for exactly these cards, and says what every hand is worth.'); enable()
  }
  /** Everything that has happened, street by street. Players who fold one after the other are one entry. */
  function drawWay(here) {
    const items = [], history = arr(here.history); let street = 'preflop'
    for (const [i, a] of history.entries()) { if (a.street !== street) { street = a.street; items.push({ street }) } const last = items.at(-1); if (a.type === 'fold' && last?.fold) { last.fold.push(a.position); continue } items.push({ step: i, words: a.words, fold: a.type === 'fold' ? [a.position] : null }) }
    const now = ['flop', 'turn', 'river'][[3, 4, 5].indexOf(arr(here.board).length)]; if (now && now !== street) items.push({ street: now })
    keyed(way, items, (x) => (x.street ? x.street + here.board.slice(0, CARDS[x.street]) : x.step + x.words + x.fold), (x) => { const v = { go: el('button', { type: 'button', class: 'step-back', onclick: () => walk(v.x.street ? undealt(v.x.street) : until(v.x.step), walked) }) }; if (x.street) { v.go.append(x.street[0].toUpperCase() + x.street.slice(1) + ' ', cardLine(here.board.slice(x.street === 'flop' ? 0 : CARDS[x.street] - 1, CARDS[x.street]))); v.go.title = 'Choose other cards' } else { put(v.go, x.fold?.length > 1 ? listed(x.fold) + ' fold' : x.words); v.go.title = 'Back to the time before this' } v.node = el('li', {}, v.go); return v }, (v, x) => { v.x = x })
    show(wayLine, items.length > 0); show(back, history.length > 0)
  }
  function drawDeck(here) {
    const used = [...arr(here.board), ...arr(here.cards)]; put(choose.querySelector('p'), here.missing === 1 ? 'Choose the next card.' : 'Choose three cards for the flop. ' + (picked.length ? picked.length + ' chosen.' : '')); for (const b of deck.querySelectorAll('button')) { const c = Number(b.dataset.card); attr(b, 'aria-pressed', String(picked.includes(c))); b.taken = used.includes(c) } stops()
  }
  /** A number for a field of the square: short and rounded. Four digits leave no room for a plus. */
  const brief = (x) => { const n = Math.abs(x), text = n.toFixed(n >= 9.95 ? 0 : 1); return (!Number(text) ? '' : x < 0 ? '−' : n < 999.5 ? '+' : '') + text }
  /** What the square can show: [its fields, what it is called, a sentence about it]. held: how likely the player who acts still has each hand, or null; name(choice): its words; inside: only these hands, or null; which: what follows behind the colon in the name of the view */
  const VIEWS = {
    do: (s, here, { held, name, inside }) => [mixed({ choices: s.choices, shares: inside ? s.shares.map((row) => row.map((x, i) => (inside.has(i) ? x : -1))) : s.shares }, { name, board: arr(here.board), held, played: s.hands === 169 ? arr(s.played) : [], unknown: s.method === 'solved' ? 'left out of the solution' : undefined }), 'What ' + s.position + ' does with every hand', ''],
    worth(s, here, { held, name, inside, which }) {
      const best = (i) => s.values.reduce((a, row, c) => (num(row[i]) !== null && (a < 0 || row[i] > s.values[a][i]) ? c : a), -1), prize = s.evUnit === 'prize', list = s.shares[0].map((_, i) => { const c = which === undefined ? best(i) : Number(which); return c < 0 || (inside && !inside.has(i)) ? null : num(s.values[c][i]) })
      const cells = valued(byKind(list, held, (x) => x !== null), { write: brief, say: (x) => signed(x) + (prize ? ' percent of the prizes' : ' big blinds') })
      return [cells, 'What every hand is worth', (which === undefined ? 'What the best choice is worth' : 'What it is worth to ' + name(s.choices[which])) + (prize ? ', in percent of the prizes.' : ', in big blinds, compared with folding.') + ' These are estimates.']
    },
    range(s, here, { which }) {
      const p = obj(arr(s.players).find((x) => String(x.seat) === which)), weights = byKind(s.ranges[which]).map((x) => (x ?? 0) / 1000), words = (w) => (!w ? 'not possible here' : w >= 0.995 ? 'as likely as any other hand here' : times(w * 100) + ' percent as likely as the most likely hand')
      return [shaded(weights).map((cell, h) => ({ ...cell, words: words(weights[h]) })), 'Which hands ' + p.position + ' can have', p.position + ' can have about ' + num(p.percent)?.toFixed(1) + '% of all hands here, as the solver sees it. A full field is one of the most likely hands.']
    },
    other(s, here, { held }) {
      const all = differ(s, other, obj(here.legal).maxRaiseTo || Infinity, s.hands === 169 ? null : held), own = weightsOf(s), weight = KINDS.map(({ h, combos }) => (!all[h] ? 0 : s.hands === 169 ? own[h] : sum(combos.map((c) => own[c])))), n = sum(weight), mean = n ? sum(weight.map((w, h) => (w ? w * all[h].off : 0))) / n : 0
      const top = weight.map((w, h) => [w ? all[h].off : 0, KINDS[h].name]).filter(([x]) => x >= 0.1).sort((a, b) => b[0] - a[0]).slice(0, 5).map(([, x]) => x), words = (d) => (!d ? 'not known in both versions' : d.off < 0.005 ? 'the same in both versions' : other.version + ' ' + changed(d))
      return [shaded(all.map((d) => (d && d.off >= 0.005 ? d.off : 0))).map((cell, h) => ({ ...cell, words: words(all[h]) })), 'What ' + other.version + ' does differently', 'With the hands ' + s.position + ' can have here, ' + other.version + ' does something else in about ' + times(mean * 100) + ' of 100 cases.' + (top.length ? ' The largest differences: ' + listed(top) + '.' : '') + (arr(obj(shown.spot).others).length ? ' ' + LEARNED.find((v) => v !== NEWEST) + ' does not know other tables. It counts chips here, not prizes.' : '')]
    },
  }
  function square(s, here, name) {
    const [what, which] = view.split(':'), own = obj(s.ranges)[s.actor] || null, only = group && groupNow(here).find((g) => g.name === group), inside = only ? new Set(only.hands) : null; let [cells, label, says] = VIEWS[what](s, here, { held: own, name, inside, which })
    if (inside) { const kinds = new Set(only.hands.map((i) => (s.hands === 169 ? i : kindOf(...COMBOS[i])))); cells = cells.map((cell, h) => (kinds.has(h) ? cell : { parts: [], words: 'not in the group "' + group + '"', quiet: 2 })); says = 'Only the hands of the group "' + group + '" are shown. ' + says }
    put(meaning, says); show(meaning, !!says); matrix.name(label); matrix.update(cells, { chosen: pick?.h ?? null, mine: mine === null ? [] : [mine] })
  }
  function drawHand(s, here, name, tone) {
    const has = !!pick, h = pick?.h, prize = s.evUnit === 'prize'; show(handHead, has); show(handHint, !has); put(handHint, 'Press a field of the square to look at one hand.'); const there = has ? cards(h) : [], held = obj(s.ranges)[s.actor], kinds = s.hands === 169; for (const x of [handRows, calculate.parentNode]) show(x, has && there.length > 0); show(cardsList, has && !kinds && there.length > 0); if (!has) { show(outcome, false); return }
    const c = pick.c, at = (list, known) => (kinds ? list[h] : c !== null ? list[c] : byKind(list, held, known)[h]), rows = s.choices.map((x, i) => ({ x, i, share: at(s.shares[i]), worth: s.values ? at(s.values[i], (y) => y !== null) : null, noise: s.noise ? at(s.noise[i], (y) => y !== null) : null })), known = rows.some((r) => r.share > 0), solved = s.method === 'solved'
    put(handTitle, KINDS[h].name); put(handWords, KINDS[h].words + (c === null ? '' : ', ' + COMBOS[c].map(cardWords).join(' and ')) + (there.length ? '' : '. The cards lie on the table, so nobody can have it.')); attr(isMine, 'aria-pressed', String(mine === h)); put(isMine.firstChild, mine === h ? 'My hand, marked' : 'This is my hand')
    if (there.length && (solved || !known)) { put(handHint, !solved ? 'The solver has never learned what to do with this hand here. "Calculate this hand" plays it out.' : known ? 'These numbers belong to the solved river. To calculate this hand alone would not be more exact.' : 'The solution leaves this hand out, because ' + s.position + ' practically never has it here. "Calculate this hand" looks at it alone.'); show(handHint, true) }
    show(calculate, !(solved && known))      // a second calculation would only give other numbers for the same thing
    keyed(handRows, known ? rows.filter((r) => r.share > 0 || num(r.worth) !== null) : [], (r) => r.x.type + r.x.amount, () => { const level = el('i'), text = el('b'), often = el('span', { class: 'often' }), worth = el('span', { class: 'worth-of' }); return { level, text, often, worth, node: el('li', {}, el('span', { class: 'level' }, level), text, often, worth) } }, (v, r) => { v.level.style.background = tone[r.i].colour; v.level.style.height = tone[r.i].high * 100 + '%'; const n = times(r.share / 10); put(v.text, name(r.x)); put(v.often, n ? n + '%' : 'never'); put(v.worth, num(r.worth) === null ? '' : signed(r.worth) + (num(r.noise) ? ' ±' + two(r.noise) : '') + (prize ? '%' : BB)) })
    keyed(cardsList, kinds ? [] : there, (x) => x, (x) => { const mix = el('span', { class: 'mix' }), text = el('span', { class: 'does' }), go = el('button', { type: 'button', class: 'pair-row', onclick: () => { pick = { h: pick.h, c: pick.c === x ? null : x }; forget(); draw() } }, cardLine(COMBOS[x]), el('span', { class: 'bar-of' }, mix), text); return { go, mix, text, node: el('li', {}, go) } }, (v, x) => {
      const list = s.choices.map((y, i) => [Math.max(0, s.shares[i][x]) / 1000, i]).filter(([n]) => n > 0).sort((a, b) => b[0] - a[0]), key = list.join(); if (v.key !== key) { v.key = key; v.mix.replaceChildren(...bars(list, tone)) } put(v.text, list.length ? name(s.choices[list[0][1]]) + ' ' + times(list[0][0] * 100) + '%' : solved ? 'left out' : 'never learned'); attr(v.go, 'aria-pressed', String(c === x)); attr(v.go, 'data-seldom', !!held && !held[x]); attr(v.go, 'title', held && !held[x] ? s.position + ' cannot have these cards here any more' : null)
    })
  }
  /** The parts of a bar: the largest bet stands first, and every action has its height, as in the square. */
  const bars = (list, tone) => list.slice().sort((a, b) => tone[b[1]].high - tone[a[1]].high).map(([n, i]) => { const bar = el('i'); bar.style.background = tone[i].colour; bar.style.width = n * 100 + '%'; bar.style.height = tone[i].high * 100 + '%'; return bar })
  const groupNow = (here) => (cached.groups ||= groupsOf(arr(here.board)))
  function drawGroups(s, here, low, tone) {
    const all = groupNow(here).map((g) => ({ ...g, ...partOf(s, g.hands) })).filter((g) => g.part > 0)
    keyed(groups, all, (g) => g.name, (g) => { const text = el('b'), part = el('span', { class: 'meta' }), mix = el('span', { class: 'mix' }), list = el('p', { class: 'hint' }), go = el('button', { type: 'button', class: 'group', onclick: () => { group = group === g.name ? null : g.name; if (!/^(do|worth)/.test(view)) view = 'do'; draw() } }, text, part, el('span', { class: 'bar-of' }, mix)); return { text, part, mix, list, go, node: el('li', {}, go, list) } }, (v, g) => {
      const parts = g.shares.map((n, i) => [n, i]).filter(([n]) => n > 0.0005), words = listed(parts.slice().sort((a, b) => b[0] - a[0]).map(([n, i]) => low(s.choices[i]) + ' ' + times(n * 100) + '%')), open = group === g.name, key = parts.join()
      put(v.text, g.name); put(v.part, g.part < 0.001 ? 'below 0.1%' : (g.part * 100).toFixed(1) + '%'); if (v.key !== key) { v.key = key; v.mix.replaceChildren(...bars(parts, tone)) } put(v.list, words[0].toUpperCase() + words.slice(1) + '.'); show(v.list, open); attr(v.go, 'aria-pressed', String(open)); attr(v.go, 'aria-label', g.name + ': ' + v.part.textContent + ' of the hands. ' + v.list.textContent)
    })
  }
  function drawPeople(s, here) {
    keyed(people, here.players.filter((p) => !p.folded), (p) => p.seat, (p) => { const text = el('b'), chips = el('span'), part = el('span', { class: 'meta' }), small = el('span', { class: 'small-square' }), go = el('button', { type: 'button', class: 'holder', onclick: () => look(view === 'range:' + p.seat ? 'do' : 'range:' + p.seat) }, small, text, chips, part); return { text, chips, part, small, go, node: el('li', {}, go) } }, (v, p) => {
      const range = obj(s.ranges)[p.seat], of = arr(s.players).find((x) => x.seat === p.seat), key = range ? String(range) : ''; put(v.text, p.position + (p.seat === s.actor ? ', has to act' : '')); put(v.chips, bb(p.stack, here.bb) + BB + ' behind' + (p.bet ? ', bet ' + bb(p.bet, here.bb) + BB : '')); put(v.part, of && num(of.percent) !== null ? 'about ' + of.percent.toFixed(1) + '% of all hands' : 'not known'); if (v.key !== key) { v.key = key; v.small.replaceChildren(...(range ? [picture(byKind(range).map((x) => (x ?? 0) / 1000))] : [])) } show(v.go, true); attr(v.go, 'aria-pressed', String(view === 'range:' + p.seat)); v.known = !!range
    })
  }
  function enable() {
    put(where, want.position + ': ' + str(POSITION[want.position], 'a player at the table') + '.'); put(slowly, want.version === '5.39' ? 'Solver 5.39 has learned nothing beforehand. It is asked for each of the 169 hands, and it does not know what has happened before. When you go on from its chart, ' + NEWEST + ' answers.' : 'For all-in or fold every hand is played out. This takes a while.'); show(slowly, slow()); for (const b of depths.children) attr(b, 'aria-pressed', String(Number(b.dataset.depth) === want.depthBB)); show(middle, !!shown || !!problem.textContent || !!wait.textContent)      // also when no chart comes
    const yes = online(), old = !!shown && !fits(), failed = !!problem.textContent, busy = !!wait.textContent; if (!asking) {      // an answer that comes at once changes nothing for the blink of an eye
      const now = beside(), gone = arr(obj(made).more).filter((x) => !now.includes(x)); put(still, !old ? '' : 'You still see ' + (made.hand ? 'the hand that you have opened' : (made.walked ? 'a hand from the chart for ' : 'the chart for ') + made.words) + (shown.strategy ? ', solver ' + shown.strategy.version : '') + '.' + (gone.length ? ' It was made with: ' + gone.join(', ') + '.' : '') + (busy || failed ? '' : ' Press "Calculate this chart" for your new choices.'))
      attr(part, 'data-old', old); put(apart, 'You have opened a hand. These choices do not describe it, they are for a new chart.' + (LEARNED.includes(want.version) ? ' Only the solver counts for both.' : '')); show(apart, !!made?.hand && !old); show(make, slow() || (old && !busy) || (shown ? !!made.hand : failed))
    }
    able(form, yes); able(make, yes && !job); able(back, yes); able(solve, yes); able(send, yes); able(amount, yes); able(calculate, yes); able(sees, yes); able(chance, yes); for (const b of deck.querySelectorAll('button')) able(b, yes && !b.taken)
    for (const v of next.known?.values() ?? []) able(v.go, yes); for (const b of way.querySelectorAll('button')) able(b, yes); for (const v of people.known?.values() ?? []) able(v.go, v.known); for (const x of opponents.node.querySelectorAll('select, input')) able(x, yes); keeper.enable()
  }
  reset(); fill({ positions: ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'], position: 'BTN', facing: [] }); draw()

  return {
    node: part,
    /** { calculation }: a chart or a strategy that was kept. { id, step }: a decision of a hand in the library. { spot }: any place of a hand. */
    open(what) {
      const { calculation, id, step, spot } = obj(what); started = true; view = 'do'; behind = null; opponents.clear(); if (made) made = { ...made, form: {} }      // nobody gave the players of this hand any hands yet, and what was there before is not what is wanted now
      if (!before.options.length && !str(calculation)) get('/api/library/chart/options?' + new URLSearchParams({ ...want, facing: 'nothing' })).then((lists) => { if (!before.options.length) fill(obj(lists)) }).catch(() => {})      // a hand was opened before any chart: the form for the charts gets its lists too
      const mark = (got) => { opened(got); const own = arr(obj(got.here).cards); if (own.length === 2) { mine = kindOf(...own); pick = { h: mine, c: null } } draw() }
      if (str(calculation)) ask((now) => get('/api/library/calculation?' + new URLSearchParams({ id: calculation }), undefined, now), (got) => { const { ask: from } = got; if (got.what === 'chart' && from) { Object.assign(want, Object.fromEntries(Object.keys(want).filter((k) => from[k] !== undefined).map((k) => [k, from[k]]))); reset(from); ask(async (now) => { fill(obj(await get('/api/library/chart/options?' + new URLSearchParams({ ...want, facing: 'nothing' }), LONG_MS, now))); return got }, charted) } else { const by = obj(got.strategy).version; if (LEARNED.includes(by)) want.version = solver.value = by; opened(got) } })      // a strategy brings its solver along: the hand goes on with it
      else if (str(id)) ask((now) => post('/api/library/node', { id, step, version: version() }, LONG_MS, now), mark); else if (spot) walk(spot, mark)
    },
    show(yes) { visible = yes; if (yes && !started && online()) { started = true; chart() } },
    /** Esc: the group, then the hand that is looked at */
    close() { if (group) { group = null; draw(); return true } return false },
    update(state) {
      const library = obj(state.library), rev = num(library.rev); if (visible && !started && online()) { started = true; chart() }
      if (visible && rev !== had && online()) { had = rev; opponents.refresh(rev) } follow(library); enable()
    },
  }
}
