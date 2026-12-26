// The page "Play": the line while playing, the tables, one table in detail. What comes before the start is in setup.js.
import { $, obj, arr, num, str, el, icon, put, attr, show, able, keyed, whole, plural, ms, bb, BB, gain, intoView, letter, post, settle, press } from './kit.js'
import { COUNTS, choose, createSetup, describe } from './setup.js'
import { DecisionView } from './decision.js'
import { TableView, Story, plan, fitted, stakes, isYou, againWord, champion, mine, outcome, lastTold } from './table.js'
import { createSeat } from './seat.js'
import { Known, seating } from './opponents.js'

/** changed: called when a table is opened or closed in detail, because the messages above depend on it. online(): is there a connection to the app? replay(hand): shows a finished hand on the page "History" */
export function createPlay({ tell, goTo, changed, online, replay }) {
  let state = {}, openId = null, lastShown = false, showCards = true, cardsAsked = null, speedAsked = 0, opener = null, seated = null
  const grid = $('grid'), views = new Map(), setup = createSetup({ tell, goTo, online, began: () => { lastShown = false } })
  $('last-tables').addEventListener('click', () => { lastShown = !lastShown; render(); if (lastShown) grid.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) })
  $('last-history').addEventListener('click', () => goTo('history'))

  // ---- the line while playing

  $('run-speed').addEventListener('change', (e) => { speedAsked = Date.now(); tell(''); post('/api/session/speed', { speed: e.target.value }).catch((x) => { speedAsked = 0; tell(x.message); drawLine() }) })
  $('show-cards').addEventListener('change', (e) => {
    showCards = e.target.checked; cardsAsked = Date.now(); render()
    post('/api/settings', { showCards }).catch(() => { /* the switch still works in this window */ })
  })

  function drawLine() {
    const s = obj(state.session), c = obj(s.config), step = s.step ? obj(s.step) : null
    put($('run-what'), describe(c)); if (Date.now() - speedAsked > 1000) choose('run-speed', c.speed)      // states from before the press do not turn it back
    $('show-cards').checked = showCards; show($('show-cards').closest('label'), !c.you); able($('run-speed').closest('fieldset'), online() && ['checking', 'running', 'paused'].includes(s.state))
    show($('run-step'), !!step)
    if (step) {
      put($('run-step-text'), str(step.text, 'Opening the tables step by step'))
      const target = num(step.target) || 0, steps = [...COUNTS.filter((n) => n < target), target]
      keyed($('run-steps'), steps, (n) => n, (n) => ({ node: el('li', {}, String(n)) }), (view, n) => attr(view.node, 'data-is', n < step.open ? 'done' : n === step.open ? 'now' : null))
    }
  }

  // ---- the tables

  /** When play was paused because of held tables, trying again also has to continue: Resume does both. */
  const stuck = () => { const s = obj(state.session); return s.state === 'paused' && ['check-failed', 'all-held'].includes(obj(s.reason).code) }
  const release = (id, button) => press(button, () => stuck() ? settle(button, '/api/session/resume') : settle(button, '/api/table/release', { table: id }), tell)
  /** Can a table on hold go on now? */
  const free = () => { const s = obj(state.session); return online() && ['checking', 'running', 'paused'].includes(s.state) && (!stuck() || obj(s.can).resume === true) }
  function open(id, from) { openId = id; opener = from || document.activeElement; $('main').scrollTop = 0; render(); changed(); $('detail').focus({ preventScroll: true }); if ($('setup').hidden) intoView($('detail')); else $('detail').scrollIntoView({ block: 'start' }) }
  function close() {
    if (openId === null) return false
    const id = openId; openId = null; render(); changed()
    const back = views.get(id); (back ? back.name : opener)?.focus?.(); return true
  }

  let planned = '', current = null
  function arrange(count, seats, names) {
    const rem = letter(), w = grid.clientWidth, h = grid.clientHeight, key = [count, seats, w, h, rem, names].join()
    if (!w || !h || !count || key === planned) return
    planned = key
    const p = plan(count, seats, w, h, rem, current && current.count === count && current.seats === seats ? current : null, names); current = { ...p, count, seats }
    grid.style.gridTemplateColumns = 'repeat(' + p.cols + ', minmax(0, 1fr))'
    grid.style.gridTemplateRows = p.height ? 'none' : 'repeat(' + p.rows + ', minmax(0, 1fr))'
    grid.style.gridAutoRows = p.height ? p.height.toFixed(0) + 'px' : ''
    attr(grid, 'data-scrolls', !!p.height)
    for (const v of views.values()) v.layout(p)
  }
  new ResizeObserver(() => { const t = arr(state.tables); if (!grid.hidden) arrange(t.length, seatsOf(t), !!named()) }).observe(grid)
  /** Who sits where, when the players were chosen one by one. */
  const named = () => seating(obj(state.session).config)
  const seatsOf = (tables) => Math.max(2, ...tables.map((t) => arr(obj(t).seats).length))

  function drawTables(tables) {
    const who = named(), known = keyed(grid, tables, (t) => t.id, (t) => { const v = new TableView({ onOpen: (id) => open(id), onRelease: release }); views.set(t.id, v); planned = ''; return v }, (v, t) => v.update(t, { showCards, free: free(), who }))
    if (views.size !== known.size) { for (const id of [...views.keys()]) if (!known.has(id)) views.delete(id); planned = '' }
    arrange(tables.length, seatsOf(tables), !!who)
  }

  // ---- one table in detail

  const detail = createDetail({ close, open: (id) => { openId = id; render(); changed() }, release, free, online, tell, replay })

  // ---- all together

  const SHOWS = ['checking', 'running', 'paused', 'emergency']
  function render() {
    const s = obj(state.session), tables = arr(state.tables).filter((t) => num(obj(t).id) !== null), playing = SHOWS.includes(s.state) && tables.length > 0, ended = s.state === 'stopped' && tables.length > 0
    const looking = playing || (ended && lastShown)
    if (openId !== null && (!looking || !tables.some((t) => t.id === openId))) openId = null
    const single = looking && tables.length === 1 && !ended, table = single ? tables[0] : tables.find((t) => t.id === openId)
    // everything that takes room comes first: the tables measure the room that is left for them
    attr($('p-play'), 'data-view', table && !ended ? 'detail' : looking ? (playing ? 'grid' : 'both') : 'setup')
    show($('setup'), !playing); show($('runline'), playing && (!table || single)); show($('detail'), !!table); show(grid, looking && !table)
    setup.update(state, !playing); if (!playing) drawSetup(s, ended); else if (!table || single) drawLine()
    if (table) detail.update(table, tables, s, showCards, single); else if (looking) drawTables(tables)
    if (single && num(table.you) !== null && seated !== s.id) { seated = s.id; intoView($('detail')) }
  }
  function drawSetup(s, ended) {
    show($('last-session'), ended); show($('what-next'), !ended)
    if (!ended) return
    const t = obj(s.totals), seed = num(obj(s.config).seed), over = num(t.tournaments), all = arr(state.tables), [one] = all, x = !champion(one) && mine(one)      // x: the place of the user in a tournament that was not over yet
    const result = all.length === 1 ? ((x ? outcome(x) + '. ' : '') + lastTold(one)).trim() : over ? plural(over, 'tournament') + (over === 1 ? ' was' : ' were') + ' played to the end.' : ''
    put($('last-result'), result); show($('last-result'), !!result)
    put($('last-text'), describe(s.config) + '. ' + whole(t.hands) + (t.hands === 1 ? ' hand' : ' hands') + ' and ' + whole(t.decisions) + ' decisions were played' + (num(s.p50) !== null ? ', a typical decision took ' + ms(s.p50) : '') + '.' + (seed === null ? '' : ' To play the same cards again, keep the same choices and enter ' + seed + ' under "Same cards again" in "More choices".'))
    put($('last-tables'), lastShown ? 'Hide its tables' : 'Show its tables'); attr($('last-tables'), 'aria-expanded', String(lastShown))
  }

  return {
    start: setup.start, close: () => setup.close() || detail.leaveField() || close(),
    /** Number of the table that is shown in detail; the view itself says why it is on hold. */
    get shownTable() { return $('detail').hidden ? null : obj(arr(state.tables).length === 1 ? state.tables[0] : { id: openId }).id },
    openTable(id) { goTo('play'); lastShown = true; open(id) },
    update(next) {
      state = next
      const wish = obj(next.settings).showCards
      if (typeof wish === 'boolean' && (cardsAsked === null || Date.now() - cardsAsked > 3000)) showCards = wish
      render()
    },
  }
}

// ---- the detail view

function createDetail({ close, open, release, free, online, tell, replay }) {
  const box = $('detail'), section = (label, ...parts) => el('section', { 'aria-label': label }, ...parts)
  const back = el('button', { type: 'button', class: 'btn detail-back', onclick: () => close() }, icon('back'), el('span', {}, 'All tables')), others = el('div', { class: 'others', role: 'group', 'aria-label': 'Choose a table' })
  const top = el('div', { class: 'detail-top' }, back, others)
  const view = new TableView({ foot: false }), stage = el('div', { class: 'detail-stage' }, view.node), decision = new DecisionView(['This table']), about = decision.more[0], seat = createSeat({ online, replay })
  const held = el('div', { class: 'held', hidden: true }), heldText = el('p'), againSay = el('span', { class: 'say' }, 'Try again'), again = el('button', { type: 'button', class: 'btn go', 'data-busy': 'Trying', onclick: () => release(id, again) }, againSay); held.append(el('b', {}, 'This table is on hold'), heldText, again)
  const hold = el('button', { type: 'button', class: 'btn', 'data-busy': 'Holding', onclick: () => press(hold, () => settle(hold, '/api/table/hold', { table: id }), tell) }, icon('pause'), el('span', { class: 'say' }, 'Hold this table')), holdRow = el('div', { class: 'row holdrow' }, hold, el('p', { class: 'hint' }, 'Hold stops only this table, so that you can read in peace.'))
  const story = new Story(), bets = el('p', { class: 'tour' }), money = new Accounts(), judged = section('The last decision', decision.node)
  const KNOWN = 'What the solver knows about the players', known = new Known(), players = section(KNOWN, el('h3', {}, KNOWN), known.node)
  // Hold stands above everything that changes its length, so it is always at the same place and never has to be looked for
  const side = el('div', { class: 'detail-side' }, held, holdRow, judged, ...seat.sides, section('This hand', bets, money.node, el('h3', {}, 'What happened in this hand'), story.node), players)
  box.append(top, el('div', { class: 'detail-left' }, stage, seat.bar), side)
  const fit = fitted(stage, view); let id = null

  return {
    leaveField: seat.close,
    update(table, all, session, showCards, single) {
      const fresh = table.id !== id, playing = num(table.you) !== null, stats = obj(table.stats), t = table.tournament ? obj(table.tournament) : null, had = document.activeElement; id = table.id
      show(top, !single); attr(box, 'data-single', single)
      if (!single) keyed(others, all, (x) => x.id, (x) => { const b = el('button', { type: 'button', class: 'pick', onclick: () => open(x.id) }, String(x.id)); return { node: b } }, (v, x) => { attr(v.node, 'aria-pressed', String(x.id === id)); attr(v.node, 'data-held', !!x.held); attr(v.node, 'aria-label', 'Table ' + x.id + (x.held ? ', on hold' : '')) })
      if (fresh) side.scrollTop = 0
      seat.update(table, session); attr(box, 'data-you', !seat.bar.hidden)
      const who = seating(session.config); view.update({ ...table, held: null, status: table.held ? 'held' : table.status }, { showCards: showCards || playing, who }); fit()
      show(held, !!table.held); if (table.held) { put(heldText, str(obj(table.held).text, 'Choose "Try again" to continue.')); put(againSay, againWord(table.held)); show(again, obj(table.held).canRetry !== false && session.state !== 'stopped' && session.state !== 'emergency') }
      // who plays alone at the only table needs no "Hold": Pause does the same
      able(again, free()); show(holdRow, !table.held && !playing); able(hold, online() && session.state === 'running')
      // the pressed button goes away: the keyboard goes on with the one that takes its place
      if ((had === hold || had === again) && !had.offsetParent) { const next = had === hold ? again : hold; (next.offsetParent && !next.disabled ? next : box).focus() }
      show(judged, !playing); if (!playing) decision.update(table.decision, table)
      put(about.value, whole(stats.hands) + (stats.hands === 1 ? ' hand, ' : ' hands, ') + whole(stats.decisions) + ' decisions' + (num(stats.p50) !== null ? ', typical ' + ms(stats.p50) : '') + ((n) => n ? ', ' + whole(n) + (n === 1 ? ' answer' : ' answers') + ' thrown away' : '')((num(stats.late) || 0) + (num(stats.refused) || 0)))
      put(bets, ((t ? 'Tournament ' + whole(t.number) + ', level ' + whole(t.level) + '. ' : '') + stakes(table) + '.' + (t ? ' ' + whole(t.left) + ' of ' + whole(t.players) + ' players left.' + (num(t.handsToNextLevel) === null || champion(table) ? '' : t.handsToNextLevel === 0 ? ' The blinds go up with the next hand.' : ' The blinds go up in ' + t.handsToNextLevel + (t.handsToNextLevel === 1 ? ' hand.' : ' hands.')) + ' ' + lastTold(table) : '')).trim())
      money.update(table); story.update(table); show(players, !!table.habits); if (table.habits) known.update(table, session.config, who)
    },
  }
}

/** Cash games: what every seat has bought in and won or lost so far, and what was taken from the pots. */
class Accounts {
  constructor() {
    this.body = el('tbody'); this.rake = el('p', { class: 'hint' }); const head = (word) => el('th', { scope: 'col' }, word)
    this.node = el('div', { class: 'accounts', hidden: true }, el('h3', {}, 'Bought in and result'), el('table', { class: 'data' }, el('thead', {}, el('tr', {}, head('Seat'), head('Bought in'), head('Result'))), this.body), this.rake)
  }
  update(table) {
    const cash = obj(table.cash), size = table.bb; show(this.node, !!table.cash); if (!table.cash) return
    keyed(this.body, arr(cash.seats), (x) => x.seat, () => { const name = el('th', { scope: 'row' }), bought = el('td'), result = el('td'); return { node: el('tr', {}, name, bought, result), name, bought, result } }, (v, x) => {
      const n = num(x.result)
      const at = str(obj(arr(table.seats)[x.seat]).position); put(v.name, (isYou(x.seat, table) ? 'You' : 'Seat ' + (x.seat + 1)) + (at && ' (' + at + ')')); put(v.bought, bb(x.boughtIn, size) + BB); put(v.result, gain(n, size)); attr(v.result, 'data-tone', n > 0 ? 'good' : null)
    })
    put(this.rake, num(cash.rake) ? 'Taken from the pots so far: ' + bb(cash.rake, size) + BB + '.' : 'Nothing was taken from the pots.')
  }
}
