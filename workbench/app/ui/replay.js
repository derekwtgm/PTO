// Finished hands once more, step by step: the list of the hands of a session, and beside it the player (player.js) with one of them.
// A hand is asked for once and then belongs to this page, so it does not matter what the tables play meanwhile.
import { DASH, obj, arr, num, str, el, icon, put, attr, show, able, keyed, whole, plural, bb, BB, gain, clock, moment, cardLine, intoView, AppError, get, post, press } from './kit.js'
import { KIND } from './setup.js'
import { createPlayer } from './player.js'
import { hasLibrary } from './library.js'
export { without } from './player.js'

const PAGE = 50, MOST = 1000, AGAIN_MS = 2500      // hands: more with every press on "More", and at most; how often a list that grows is asked for again

/** "Now: practice hands, 4 tables, 8 players", "yesterday, 18:20: bot platform" */
export function sessionName(session) {
  const s = obj(session), kind = s.source === 'platform' ? ['bot platform'] : [KIND[s.mode] || 'earlier version', plural(num(s.tables) ?? 1, 'table'), num(s.seats) !== null && s.seats + ' players']
  return (s.current ? 'Now' : moment(s.startedAt)) + ': ' + kind.filter(Boolean).join(', ')
}

const keyOf = (h) => h.table + '/' + h.hand, asText = (hand) => '/api/replay?session=' + encodeURIComponent(hand.session) + (num(hand.table) === null ? '' : '&table=' + hand.table) + '&hand=' + hand.hand

/** The part of the page "History" that shows hands again: { choice, node, show(yes), open({ session, table, hand }), update(state) }. online(): is there a connection to the app? library(id): shows a hand that was kept in the study library. */
export function createReplay({ online, tell, library }) {
  let sessions = [], picked = null, tableNo = 0, hands = [], total = 0, wanted = PAGE      // the list. picked: an earlier session that you chose; null stands for the present one
  let visible = false, asked = 0, asking = false, last = 0, was = null, due = true         // asked: only the answer to the newest question counts. due: there may be a new session
  let wish = 0, chosen = null                                                              // chosen: the hand you asked for. The player has the one that is there already

  // ---- the parts

  const pick = (label, id, chose) => { const box = el('select', { id, onchange: () => chose(box.value) }); return { node: el('label', { class: 'own' }, label, box), box } }
  const session = pick('Session', 'replay-session', (id) => { picked = id; tableNo = 0; anew() }), table = pick('Table', 'replay-table', (no) => { tableNo = Number(no); anew() })
  const count = el('h2'), problem = el('p', { class: 'problem', role: 'alert', hidden: true }), none = el('p', { class: 'empty' }), list = el('ul', { class: 'hands', 'aria-label': 'Finished hands, the newest first' })
  const more = el('button', { type: 'button', class: 'btn', id: 'replay-more', 'data-busy': 'Loading', hidden: true, onclick: () => { wanted = Math.min(MOST, wanted + PAGE); attr(more, 'aria-busy', 'true'); load() } }, el('span', { class: 'say' }, 'More')), enough = el('p', { class: 'hint', hidden: true }, 'The list ends here. "Previous hand" beside the table goes further back.')
  const scroll = el('div', { class: 'scroll' }, list, more, enough)

  const player = createPlayer({ id: 'replay', other: (way) => other(way) }), side = el('div', { class: 'detail-side', hidden: true }, player.decision, player.story)
  const refused = el('p', { class: 'problem', id: 'replay-refused', role: 'alert' }), nothing = el('p', { class: 'empty' }, 'Choose a hand from the list. It is shown here step by step, with all cards and what the solver thought.'), empty = el('div', { class: 'player-empty' }, refused, nothing)
  const node = el('div', { class: 'replay', hidden: true }, el('section', { class: 'panel', 'aria-label': 'Choose a hand' }, count, problem, none, scroll), empty, player.node, side), choice = el('div', { class: 'row', hidden: true })

  // the history deletes its oldest files by itself; what is kept in the study library stays
  let kept = null, can = false      // kept: { hand, id }: the hand on the table is in the library already. can: there is a library
  const keep = el('button', { type: 'button', class: 'btn', id: 'replay-keep', 'data-busy': 'Keeping', hidden: true, onclick: () => press(keep, async () => { const { hand } = player, { id } = obj(await post('/api/library/hand/keep', { session: hand.session, table: hand.table, hand: hand.hand })), here = document.activeElement === keep; if (!str(id)) throw new AppError('no-id', 'The hand could not be kept. Please try again.'); kept = { hand, id }; draw(); if (here && !there.hidden) there.focus() }, tell) }, icon('star'), el('span', { class: 'say' }, 'Keep in the library'))
  const there = el('button', { type: 'button', class: 'btn', id: 'replay-kept', hidden: true, onclick: () => library(kept.id) }, icon('starred'), el('span', {}, 'Show it in the library')), told = el('p', { class: 'sr', role: 'status' })
  choice.append(session.node, table.node, keep, there); node.append(told)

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
    const mine = ++wish; player.stop(); chosen = hand; mark(); attr(node, 'aria-busy', 'true'); let found = null
    try { found = obj(await get(asText(hand))); if (!arr(found.frames).length) throw new Error('This hand could not be shown. Choose another one.') } catch (e) { found = null; if (mine === wish) put(refused, e.message) }
    if (mine !== wish) return
    attr(node, 'aria-busy', null); player.set(found && { ...hand, frames: found.frames, title: str(found.title, 'Hand ' + whole(hand.hand)), previous: num(found.previous), next: num(found.next) }); if (found) put(refused, '')
    draw(); intoView(found ? player.node : empty)
  }
  /** A hand that was the newest when it was opened may have a next one by now: the list knows it. */
  const beside = (way) => { const h = player.hand; return h[way] ?? (way === 'next' ? hands.filter((x) => x.table === h.table && x.hand > h.hand && h.session === about().id).reduce((a, x) => Math.min(a, x.hand), Infinity) : Infinity) }
  const other = (way) => { const h = player.hand, hand = h && beside(way); if (Number.isFinite(hand)) open({ session: h.session, table: h.table, hand }) }
  const reach = () => { if (player.hand) player.reach({ previous: Number.isFinite(beside('previous')), next: Number.isFinite(beside('next')) }) }
  function draw() { const none = !player.hand; show(side, !none); show(empty, none); show(refused, !!refused.textContent); show(nothing, !refused.textContent); reach(); const mine = !none && kept?.hand === player.hand; show(keep, !none && !mine && can); show(there, mine); put(told, mine ? 'This hand is in the study library now.' : '') }
  draw()

  return {
    choice, node,
    /** open: is this part on the page? yes: can it be seen now? */
    show(yes, open) { visible = yes; player.show(yes); show(node, open); show(choice, open); if (yes) load() },
    open(hand) { picked = hand.session; if (tableNo !== hand.table) tableNo = 0; due = true; anew(); open(hand) },
    update(state) {
      able(keep, online()); if (hasLibrary(state) !== can) { can = !can; draw() }
      const s = obj(state.session), now = s.id + '/' + s.state, plays = ['checking', 'running'].includes(s.state)
      if (now !== was) { was = now; due = true }
      if (visible && online() && !asking && Date.now() - last > AGAIN_MS && (due || (plays && about().current && scroll.scrollTop < 40))) load()
    },
  }
}
