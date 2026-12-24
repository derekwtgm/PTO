// Finished hands once more, step by step: the list of the hands of a session, and a table with the buttons of a player.
// A hand is asked for once and then belongs to this page, so it does not matter what the tables play meanwhile.
import { DASH, obj, arr, num, str, el, icon, setIcon, put, attr, show, keyed, whole, plural, bb, BB, gain, clock, moment, cardLine, intoView, get } from './kit.js'
import { KIND } from './setup.js'
import { DecisionView } from './decision.js'
import { TableView, Story, fitted, stakes } from './table.js'

const PAGE = 50, MOST = 1000, STEP_MS = 1500, AGAIN_MS = 2500      // hands: more with every press on "More", and at most; how long the player shows a step; how often a list that grows is asked for again

/** "Now: practice hands, 4 tables, 8 players", "yesterday, 18:20: bot platform" */
export function sessionName(session) {
  const s = obj(session), kind = s.source === 'platform' ? ['bot platform'] : [KIND[s.mode] || 'earlier version', plural(num(s.tables) ?? 1, 'table'), num(s.seats) !== null && s.seats + ' players']
  return (s.current ? 'Now' : moment(s.startedAt)) + ': ' + kind.filter(Boolean).join(', ')
}

/** What stands in the place of the values at a step without a decision: [headline, sentence] */
export function without(frame) {
  const f = obj(frame), acted = arr(f.actions).length
  if (f.status === 'result') return ['The hand is over', str(obj(f.result).text, 'It has no winner') + '.']
  if (f.status === 'dealing') return acted ? ['No more decisions', 'Nobody can bet any more, so the missing cards are dealt.'] : ['The hand begins', 'The next step shows the first action and what the solver thought about it.']
  return ['No values for this step', 'What the solver thought here was not kept.']
}

const keyOf = (h) => h.table + '/' + h.hand, asText = (hand) => '/api/replay?session=' + encodeURIComponent(hand.session) + (num(hand.table) === null ? '' : '&table=' + hand.table) + '&hand=' + hand.hand

/** The part of the page "History" that shows hands again: { choice, node, show(yes), open({ session, table, hand }), update(state) }. online(): is there a connection to the app? */
export function createReplay({ online }) {
  let sessions = [], picked = null, tableNo = 0, hands = [], total = 0, wanted = PAGE      // the list. picked: an earlier session that you chose; null stands for the present one
  let visible = false, asked = 0, asking = false, last = 0, was = null, due = true         // asked: only the answer to the newest question counts. due: there may be a new session
  let wish = 0, chosen = null, shown = null, at = 0, timer = null                          // the player. chosen: the hand you asked for; shown: the same with its steps

  // ---- the parts

  const pick = (label, id, chose) => { const box = el('select', { id, onchange: () => chose(box.value) }); return { node: el('label', { class: 'own' }, label, box), box } }
  const session = pick('Session', 'replay-session', (id) => { picked = id; tableNo = 0; anew() }), table = pick('Table', 'replay-table', (no) => { tableNo = Number(no); anew() })
  const count = el('h2'), problem = el('p', { class: 'problem', role: 'alert', hidden: true }), none = el('p', { class: 'empty' }), list = el('ul', { class: 'hands', 'aria-label': 'Finished hands, the newest first' })
  const more = el('button', { type: 'button', class: 'btn', id: 'replay-more', 'data-busy': 'Loading', hidden: true, onclick: () => { wanted = Math.min(MOST, wanted + PAGE); attr(more, 'aria-busy', 'true'); load() } }, el('span', { class: 'say' }, 'More')), enough = el('p', { class: 'hint', hidden: true }, 'The list ends here. "Previous hand" beside the table goes further back.')
  const scroll = el('div', { class: 'scroll' }, list, more, enough)

  const view = new TableView({ foot: false }), stage = el('div', { class: 'detail-stage' }, view.node), fit = fitted(stage, view), title = el('h2'), note = el('p', { class: 'note', role: 'status' }), step = el('p', { class: 'hint' })
  const button = (id, name, drawing, run, about, after) => el('button', { type: 'button', class: 'btn' + (after ? ' after' : ''), id: 'replay-' + id, title: about || null, onclick: run }, icon(drawing), el('span', {}, name))      // after: the arrow stands behind the word
  const earlier = button('earlier', 'Previous hand', 'back', () => other('previous')), later = button('later', 'Next hand', 'next', () => other('next'), null, true)
  const first = button('first', 'First', 'first', () => go(0), 'To the beginning of the hand'), back = button('back', 'Back', 'back', () => go(at - 1), 'One step back. Key: arrow left'), play = button('play', 'Play', 'start', () => (timer ? stop() : begin()), 'One step after the other')
  const next = button('next', 'Next', 'next', () => go(at + 1), 'One step on. Key: arrow right', true), end = button('last', 'Last', 'last', () => go(Infinity), 'To the end of the hand', true)
  const player = el('section', { class: 'player', 'aria-label': 'The hand step by step', hidden: true }, el('div', { class: 'player-head' }, earlier, title, later), stage, el('div', { class: 'player-bar' }, el('div', {}, note, step), el('div', { class: 'steps', role: 'group', 'aria-label': 'Steps of the hand' }, first, back, play, next, end)))
  const decision = new DecisionView(), bets = el('p', { class: 'tour' }), story = new Story(), side = el('div', { class: 'detail-side', hidden: true }, el('section', { 'aria-label': 'The decision of this step' }, decision.node), el('section', { 'aria-label': 'The hand so far' }, bets, el('h3', {}, 'What happened so far'), story.node))
  const refused = el('p', { class: 'problem', id: 'replay-refused', role: 'alert' }), nothing = el('p', { class: 'empty' }, 'Choose a hand from the list. It is shown here step by step, with all cards and what the solver thought.'), empty = el('div', { class: 'player-empty' }, refused, nothing)
  const node = el('div', { class: 'replay', hidden: true }, el('section', { class: 'panel', 'aria-label': 'Choose a hand' }, count, problem, none, scroll), empty, player, side), choice = el('div', { class: 'row', hidden: true }, session.node, table.node)

  // ---- the sessions and their hands

  const about = () => obj(sessions.find((s) => s.id === picked) || sessions.find((s) => s.current) || sessions[0])
  function anew() { hands = []; total = 0; wanted = PAGE; scroll.scrollTop = 0; drawChoice(); load() }

  async function load() {
    const mine = ++asked, newest = () => mine === asked, all = due
    asking = true; if (!hands.length) drawList()
    try {
      if (all) { const found = arr(obj(await get('/api/sessions')).sessions).filter((s) => str(obj(s).id)); if (!newest()) return; sessions = found; due = false; if (about().current) picked = null; drawChoice() }
      const { id } = about(), data = id ? obj(await get('/api/hands?session=' + encodeURIComponent(id) + (tableNo ? '&table=' + tableNo : '') + '&limit=' + wanted)) : {}; if (!newest()) return
      const got = arr(data.hands).map(obj).filter((h) => num(h.hand) !== null), used = document.activeElement?.dataset.key
      if (!list.contains(document.activeElement) || got.some((h) => keyOf(h) === used)) hands = got      // the entry with the keyboard on it never goes away
      total = num(data.total) ?? got.length; put(problem, '')
    } catch (e) { if (!newest()) return; put(problem, e.message); due ||= all }
    asking = false; last = Date.now(); attr(more, 'aria-busy', null); drawList()
  }

  function options(box, items, value) { keyed(box, items, ([v]) => v, ([v]) => ({ node: el('option', { value: v }) }), (o, [, words]) => put(o.node, words)); if (box.value !== value) box.value = value }
  function drawChoice() {
    const s = about(), tables = num(s.tables) ?? 1
    options(session.box, sessions.map((x) => [x.id, sessionName(x)]), str(s.id)); options(table.box, [['0', 'All'], ...Array.from({ length: tables }, (_, i) => [String(i + 1), String(i + 1)])], String(tableNo))
    show(session.node, sessions.length > 0); show(table.node, tables > 1)
  }
  const entry = (h) => {
    const mine = num(h.you), button = el('button', { type: 'button', class: 'hand', 'data-key': keyOf(h), onclick: () => open({ session: about().id, table: h.table, hand: h.hand }) },
      el('span', { class: 'hand-head' }, el('b', {}, 'Hand ' + whole(h.hand)), num(h.table) !== null && num(about().tables) > 1 && el('span', {}, 'Table ' + h.table), el('span', { class: 'when' }, clock(h.endedAt).slice(0, 5))),
      el('span', {}, str(h.text, DASH)),
      el('span', { class: 'hand-foot' }, arr(h.board).length > 0 && cardLine(h.board), el('span', {}, 'Pot ' + bb(h.pot, h.bb) + BB), el('span', {}, plural(h.players, 'player')), h.allIn === true && el('span', {}, 'all-in'), mine !== null && el('b', { 'data-tone': mine > 0 ? 'good' : null }, 'You ' + gain(mine, h.bb))))
    return { node: el('li', {}, button), button }
  }
  function drawList() {
    put(count, total ? plural(total, 'finished hand') : 'Finished hands'); show(problem, !!problem.textContent)
    show(none, !hands.length && problem.hidden); put(none, asking ? 'Looking for the hands.' : !sessions.length ? 'No finished hands yet. They appear here as soon as tables are playing.' : tableNo ? 'No finished hands at this table.' : about().current ? 'No finished hands yet in this session.' : 'No finished hands of this session are left.')
    keyed(list, hands, (h) => about().id + '/' + keyOf(h), entry); mark()
    show(more, hands.length < Math.min(total, MOST)); show(enough, hands.length >= MOST && total > MOST); reach()
  }
  /** Which hand is open. The list is one stop for the Tab key, not fifty: the arrow keys go through it. */
  function mark() {
    const here = chosen && chosen.session === about().id ? keyOf(chosen) : '', all = [...list.querySelectorAll('.hand')], stopAt = all.find((b) => b === document.activeElement) || all.find((b) => b.dataset.key === here) || all[0]
    for (const b of all) { attr(b, 'aria-current', b.dataset.key === here ? 'true' : null); attr(b, 'tabindex', b === stopAt ? null : '-1') }
  }
  list.addEventListener('focusin', mark)
  list.addEventListener('keydown', (e) => {
    const all = [...list.querySelectorAll('.hand')], to = { ArrowDown: all.indexOf(e.target) + 1, ArrowUp: all.indexOf(e.target) - 1, Home: 0, End: all.length - 1 }[e.key]
    if (to === undefined) return
    e.preventDefault(); all[Math.max(0, Math.min(to, all.length - 1))].focus()
  })

  // ---- one hand

  /** Until the new hand is there, the one before stays on the page. */
  async function open(hand) {
    const mine = ++wish; stop(); chosen = hand; mark(); attr(node, 'aria-busy', 'true'); let found = null
    try { found = obj(await get(asText(hand))); if (!arr(found.frames).length) throw new Error('This hand could not be shown. Choose another one.') } catch (e) { found = null; if (mine === wish) put(refused, e.message) }
    if (mine !== wish) return
    attr(node, 'aria-busy', null); at = 0; shown = found && { ...hand, frames: found.frames, title: str(found.title, 'Hand ' + whole(hand.hand)), previous: num(found.previous), next: num(found.next) }; if (found) put(refused, '')
    draw(); intoView(found ? player : empty)
  }
  /** A hand that was the newest when it was opened may have a next one by now: the list knows it. */
  const beside = (way) => shown[way] ?? (way === 'next' ? hands.filter((h) => h.table === shown.table && h.hand > shown.hand && shown.session === about().id).reduce((a, h) => Math.min(a, h.hand), Infinity) : Infinity)
  const other = (way) => { const hand = shown && beside(way); if (Number.isFinite(hand)) open({ session: shown.session, table: shown.table, hand }) }

  const lastStep = () => shown.frames.length - 1
  function go(to) { stop(); at = Math.max(0, Math.min(to, lastStep())); draw() }
  function stop() { clearInterval(timer); timer = null; if (shown) draw() }
  function begin() { if (at === lastStep()) at = 0; timer = setInterval(() => { if (++at === lastStep()) stop(); else draw() }, STEP_MS); draw() }

  /** A button that cannot be used now only looks so: if it were switched off, the keyboard would lose its place. */
  const can = (button, yes) => attr(button, 'aria-disabled', yes ? null : 'true'), reach = () => { if (shown) { can(earlier, Number.isFinite(beside('previous'))); can(later, Number.isFinite(beside('next'))) } }
  function draw() {
    show(player, !!shown); show(side, !!shown); show(empty, !shown); show(refused, !!refused.textContent); show(nothing, !refused.textContent)
    if (!shown) return
    const frame = obj(shown.frames[at])
    put(title, shown.title); reach()
    view.update(frame, { showCards: true }); fit(); put(note, str(frame.note, DASH)); put(step, 'Step ' + (at + 1) + ' of ' + shown.frames.length)
    can(first, at > 0); can(back, at > 0); can(next, at < lastStep()); can(end, at < lastStep()); setIcon(play.firstChild, timer ? 'pause' : 'start'); put(play.lastChild, timer ? 'Pause' : 'Play')
    decision.update(frame.decision, frame, ...without(frame)); put(bets, stakes(frame) + '.'); story.update(frame)
  }
  document.addEventListener('keydown', (e) => {
    const to = { ArrowLeft: at - 1, ArrowRight: at + 1 }[e.key]
    if (to === undefined || !visible || !shown || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.target.closest('input, select, textarea, [role=tab]')) return
    e.preventDefault(); go(to)
  })
  draw()

  return {
    choice, node,
    /** open: is this part on the page? yes: can it be seen now? */
    show(yes, open) { visible = yes; show(node, open); show(choice, open); if (yes) load(); else stop() },
    open(hand) { picked = hand.session; if (tableNo !== hand.table) tableNo = 0; due = true; anew(); open(hand) },
    update(state) {
      const s = obj(state.session), now = s.id + '/' + s.state, plays = ['checking', 'running'].includes(s.state)
      if (now !== was) { was = now; due = true }
      if (visible && online() && !asking && Date.now() - last > AGAIN_MS && (due || (plays && about().current && scroll.scrollTop < 40))) load()
    },
  }
}
