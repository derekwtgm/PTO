// The page "Play": the set-up before the start, the line while playing, the tables, one table in detail.
import { $, DASH, STREET, obj, arr, num, str, el, icon, put, attr, show, able, keyed, whole, ms, cardLine, post, press } from './kit.js'
import { TableView, Choices, Story, plan, sentence, earlier, needs, againWord } from './table.js'

const COUNTS = [1, 2, 4, 6, 8, 10], STACKS = [10, 25, 50, 100, 200]
const SPEED = { relaxed: 'relaxed speed', normal: 'normal speed', fast: 'fast', max: 'top speed' }
const FALLBACK = { tables: 4, mode: 'practice', seats: 8, stackBB: 25, speed: 'normal', blinds: 'fixed', payouts: 'winner' }
const radios = (name) => [...document.querySelectorAll('input[name="' + name + '"]')]
const chosen = (name) => { const r = radios(name).find((x) => x.checked); return r ? r.value : null }
const choose = (name, value) => { for (const r of radios(name)) r.checked = r.value === String(value) }

/** "10 tables, practice hands, 8 players each, stacks of 25 BB, normal speed" */
export function describe(config) {
  const c = obj(config), parts = [whole(c.tables) + (c.tables === 1 ? ' table' : ' tables'), c.mode === 'tournament' ? 'tournament' : 'practice hands', whole(c.seats) + ' players' + (c.tables === 1 ? '' : ' each'), 'stacks of ' + str(num(c.stackBB) === null ? '' : c.stackBB.toLocaleString('en-US'), DASH) + ' BB']
  if (c.mode === 'tournament') parts.push(c.blinds === 'rising' ? 'rising blinds' : 'fixed blinds', c.payouts === 'top3' ? 'prizes for the top three' : 'winner takes all')
  return parts.join(', ')
}

/** changed: called when a table is opened or closed in detail, because the messages above depend on it. online(): is there a connection to the app? */
export function createPlay({ tell, goTo, changed, online }) {
  let state = {}, edited = false, filled = false, openId = null, lastShown = false, showCards = true, cardsAsked = null, opener = null
  const grid = $('grid'), views = new Map()

  // ---- the set-up

  /** What stands in a number field. For "1-3" the browser gives the same as for an empty field, but nobody meant to leave it empty. */
  const typed = (id) => ($(id).validity.badInput ? 'no number' : $(id).value.trim())
  function read() {
    const own = typed('tables-own'), stackOwn = typed('stack-own'), mode = chosen('mode') || 'practice', [least, most] = mode === 'tournament' ? [10, 1000] : [2.1, 10000]
    const tables = own === '' ? Number(chosen('tables')) : Number(own), stackBB = stackOwn === '' ? Number(chosen('stack')) : Number(stackOwn)
    const wrongTables = !Number.isInteger(tables) || tables < 1 || tables > 10 ? 'Please enter a whole number from 1 to 10.' : '', wrongStack = !(stackBB >= least && stackBB <= most) ? 'Please enter a number from ' + least + ' to ' + most.toLocaleString('en-US') + (mode === 'tournament' ? ' for a tournament.' : '.') : ''
    const config = { tables, mode, seats: Number(chosen('seats')), stackBB, speed: chosen('speed'), blinds: chosen('blinds'), payouts: chosen('payouts'), seed: null }
    return { config, wrongTables, wrongStack }
  }
  function fill(from) {
    const c = { ...FALLBACK, ...Object.fromEntries(Object.entries(obj(from)).filter(([k, v]) => k in FALLBACK && v !== null && v !== undefined)) }
    choose('tables', c.tables); $('tables-own').value = COUNTS.includes(c.tables) ? '' : c.tables
    choose('stack', c.stackBB); $('stack-own').value = STACKS.includes(c.stackBB) ? '' : c.stackBB
    for (const k of ['mode', 'seats', 'speed', 'blinds', 'payouts']) choose(k, c[k])
    check(false)
  }
  /** Shows what would be started, and what is wrong with a number. */
  function check(loud = true) {
    const { config, wrongTables, wrongStack } = read(), only = config.mode, waits = str(obj(state.session).waits)
    for (const node of document.querySelectorAll('#setup [data-only]')) show(node, node.dataset.only === only)
    for (const [id, field, problem] of [['tables-problem', 'tables-own', wrongTables], ['stack-problem', 'stack-own', wrongStack]]) { const say = loud || !problem ? problem : ''; put($(id), say); show($(id), !!say); attr($(field), 'aria-invalid', say ? 'true' : null) }
    show($('next-open'), config.tables !== 1)
    put($('setup-what'), waits || (wrongTables || wrongStack ? 'Please correct the number marked above.' : describe(config) + ', ' + (SPEED[config.speed] || '') + '.'))
    return { config, ok: !wrongTables && !wrongStack, first: wrongTables ? 'tables-own' : wrongStack ? 'stack-own' : null }
  }
  $('setup').addEventListener('input', (e) => {
    edited = true
    if (e.target.id === 'tables-own' && typed('tables-own') !== '') choose('tables', null)
    if (e.target.id === 'stack-own' && typed('stack-own') !== '') choose('stack', null)
    if (e.target.name === 'tables') $('tables-own').value = ''
    if (e.target.name === 'stack') $('stack-own').value = ''
    if (e.target.id === 'tables-own' && typed('tables-own') === '' && !chosen('tables')) choose('tables', FALLBACK.tables)
    if (e.target.id === 'stack-own' && typed('stack-own') === '' && !chosen('stack')) choose('stack', FALLBACK.stackBB)
    check()
  })
  for (const id of ['tables-own', 'stack-own']) $(id).addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('setup-start').click() } })

  /** Start from the big button or from the bar at the top: both use the set-up of this page. */
  function start(button) {
    tell(''); goTo('play')
    const { config, ok, first } = check()
    if (!ok) { if (first === 'stack-own') $('more').open = true; $(first).focus(); return Promise.resolve() }
    lastShown = false; edited = false
    return press(button, () => post('/api/session/start', { config }), tell)
  }
  $('setup-start').addEventListener('click', () => start($('setup-start')))
  $('last-tables').addEventListener('click', () => { lastShown = !lastShown; render(); if (lastShown) grid.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) })
  $('last-history').addEventListener('click', () => goTo('history'))

  // ---- the line while playing

  $('run-speed').addEventListener('change', (e) => { tell(''); post('/api/session/speed', { speed: e.target.value }).catch((x) => { tell(x.message); drawLine() }) })
  $('show-cards').addEventListener('change', (e) => {
    showCards = e.target.checked; cardsAsked = Date.now(); render()
    post('/api/settings', { showCards }).catch(() => { /* the switch still works in this window */ })
  })

  function drawLine() {
    const s = obj(state.session), c = obj(s.config), step = s.step ? obj(s.step) : null
    put($('run-what'), describe(c)); choose('run-speed', c.speed)
    $('show-cards').checked = showCards; able($('run-speed').closest('fieldset'), online() && ['checking', 'running', 'paused'].includes(s.state))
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
  const release = (id, button) => press(button, () => stuck() ? post('/api/session/resume') : post('/api/table/release', { table: id }), tell)
  /** Can a table on hold go on now? */
  const free = () => { const s = obj(state.session); return online() && ['checking', 'running', 'paused'].includes(s.state) && (!stuck() || obj(s.can).resume === true) }
  function open(id, from) { openId = id; opener = from || document.activeElement; $('main').scrollTop = 0; render(); changed()
    // only in a low window the page itself scrolls (then the bar is sticky), and the table may be higher than the window: its top belongs below the bar
    $('detail').focus({ preventScroll: true }); if (getComputedStyle(document.querySelector('.bar')).position === 'sticky') $('detail').scrollIntoView({ block: 'start' })
  }
  function close() {
    if (openId === null) return false
    const id = openId; openId = null; render(); changed()
    const back = views.get(id); (back ? back.name : opener)?.focus?.(); return true
  }

  let planned = '', current = null
  function arrange(count, seats) {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize), w = grid.clientWidth, h = grid.clientHeight, key = [count, seats, w, h, rem].join()
    if (!w || !h || !count || key === planned) return
    planned = key
    const p = plan(count, seats, w, h, rem, current && current.count === count && current.seats === seats ? current : null); current = { ...p, count, seats }
    grid.style.gridTemplateColumns = 'repeat(' + p.cols + ', minmax(0, 1fr))'
    grid.style.gridTemplateRows = p.height ? 'none' : 'repeat(' + p.rows + ', minmax(0, 1fr))'
    grid.style.gridAutoRows = p.height ? p.height.toFixed(0) + 'px' : ''
    attr(grid, 'data-scrolls', !!p.height)
    for (const v of views.values()) v.layout(p)
  }
  new ResizeObserver(() => { const t = arr(state.tables); if (!grid.hidden) arrange(t.length, seatsOf(t)) }).observe(grid)
  const seatsOf = (tables) => Math.max(2, ...tables.map((t) => arr(obj(t).seats).length))

  function drawTables(tables) {
    const known = keyed(grid, tables, (t) => t.id, (t) => { const v = new TableView({ onOpen: (id) => open(id), onRelease: release }); views.set(t.id, v); planned = ''; return v }, (v, t) => v.update(t, { showCards, free: free() }))
    if (views.size !== known.size) { for (const id of [...views.keys()]) if (!known.has(id)) views.delete(id); planned = '' }
    arrange(tables.length, seatsOf(tables))
  }

  // ---- one table in detail

  const detail = createDetail({ close, open: (id) => { openId = id; render(); changed() }, release, free, online, tell })

  // ---- all together

  const SHOWS = ['checking', 'running', 'paused', 'emergency']
  function render() {
    const s = obj(state.session), tables = arr(state.tables).filter((t) => num(obj(t).id) !== null), playing = SHOWS.includes(s.state) && tables.length > 0, ended = s.state === 'stopped' && tables.length > 0
    if (!filled && state.settings) { fill(obj(state.settings).last); filled = true }
    const looking = playing || (ended && lastShown)
    if (openId !== null && (!looking || !tables.some((t) => t.id === openId))) openId = null
    const single = looking && tables.length === 1 && !ended, table = single ? tables[0] : tables.find((t) => t.id === openId)
    // everything that takes room comes first: the tables measure the room that is left for them
    attr($('p-play'), 'data-view', table ? 'detail' : looking ? (playing ? 'grid' : 'both') : 'setup')
    show($('setup'), !playing); show($('runline'), playing && (!table || single)); show($('detail'), !!table); show(grid, looking && !table)
    if (!playing) drawSetup(s, ended, tables); else if (!table || single) drawLine()
    if (table) detail.update(table, tables, s, showCards, single)
    else if (looking) drawTables(tables)
  }
  function drawSetup(s, ended, tables) {
    const can = obj(s.can)
    able($('setup-start'), online() && can.start === true)
    show($('last-session'), ended); show($('what-next'), !ended)
    if (ended) {
      const t = obj(s.totals)
      put($('last-text'), describe(s.config) + '. ' + whole(t.hands) + (t.hands === 1 ? ' hand' : ' hands') + ' and ' + whole(t.decisions) + ' decisions were played' + (num(s.p50) !== null ? ', a typical decision took ' + ms(s.p50) : '') + '.')
      put($('last-tables'), lastShown ? 'Hide its tables' : 'Show its tables'); attr($('last-tables'), 'aria-expanded', String(lastShown))
    }
    check(edited)
  }

  return {
    start, close,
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

function createDetail({ close, open, release, free, online, tell }) {
  const box = $('detail')
  const back = el('button', { type: 'button', class: 'btn detail-back', onclick: () => close() }, icon('back'), el('span', {}, 'All tables')), others = el('div', { class: 'others', role: 'group', 'aria-label': 'Choose a table' })
  const top = el('div', { class: 'detail-top' }, back, others)
  const view = new TableView({ foot: false }), stage = el('div', { class: 'detail-stage' }, view.node)
  const headline = el('h2'), when = el('p', { class: 'when' }), choices = new Choices(), close_ = el('p', { class: 'tag', hidden: true }, icon('info'), el('span', {}, el('b', {}, 'Close decision. '), 'The two best choices looked almost equal, so the solver calculated twice as many hands.'))
  const facts = el('dl', { class: 'facts' }), fact = (name) => { const v = el('dd'); facts.append(el('div', {}, el('dt', {}, name), v)); return v }
  const time = fact('Decision time'), basis = fact('Based on'), about = fact('This table')
  const held = el('div', { class: 'held', hidden: true }), heldText = el('p'), againSay = el('span', { class: 'say' }, 'Try again'), again = el('button', { type: 'button', class: 'btn go', 'data-busy': 'Trying', onclick: () => release(id, again) }, againSay); held.append(el('b', {}, 'This table is on hold'), heldText, again)
  const hold = el('button', { type: 'button', class: 'btn', 'data-busy': 'Holding', onclick: () => press(hold, () => post('/api/table/hold', { table: id }), tell) }, icon('pause'), el('span', { class: 'say' }, 'Hold this table')), holdHint = el('p', { class: 'hint' }, 'Hold stops only this table, so that you can read in peace.')
  const story = new Story(), tour = el('p', { class: 'tour' })
  const side = el('div', { class: 'detail-side' },
    el('section', { class: 'decision', 'aria-label': 'The last decision' }, held, headline, when, choices.node, close_, facts),
    el('section', { 'aria-label': 'This hand' }, el('div', { class: 'row holdrow' }, hold, holdHint), tour, el('h3', {}, 'What happened in this hand'), story.node))
  box.append(top, stage, side)
  let id = null, whenKey = ''

  const fit = () => {
    const w = stage.clientWidth, h = stage.clientHeight, seats = Math.max(2, view.seats.length); if (!w || !h) return
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize), size = (shape) => { const n = needs(shape, seats, false); return Math.min(1.7 * rem, w / n.w, h / n.h) }, shape = seats > 8 || size('wide') >= size('tall') ? 'wide' : 'tall'
    view.layout({ em: Math.max(10.4, size(shape)), shape })
  }
  new ResizeObserver(fit).observe(stage)

  return {
    update(table, all, session, showCards, single) {
      const fresh = table.id !== id; id = table.id
      const d = table.decision ? obj(table.decision) : null, stats = obj(table.stats), t = table.tournament ? obj(table.tournament) : null, running = session.state === 'running', had = document.activeElement
      show(top, !single); attr(box, 'data-single', single)
      if (!single) keyed(others, all, (x) => x.id, (x) => { const b = el('button', { type: 'button', class: 'pick', onclick: () => open(x.id) }, String(x.id)); return { node: b } }, (v, x) => { attr(v.node, 'aria-pressed', String(x.id === id)); attr(v.node, 'data-held', !!x.held); attr(v.node, 'aria-label', 'Table ' + x.id + (x.held ? ', on hold' : '')) })
      if (fresh) { whenKey = ''; side.scrollTop = 0 }
      view.update({ ...table, held: null, status: table.held ? 'held' : table.status }, { showCards }); fit()
      show(held, !!table.held); if (table.held) { put(heldText, str(obj(table.held).text, 'Choose "Try again" to continue.')); put(againSay, againWord(table.held)); show(again, obj(table.held).canRetry !== false && session.state !== 'stopped' && session.state !== 'emergency') }
      able(again, free()); show(hold, !table.held); show(holdHint, !table.held); able(hold, online() && running)
      // the pressed button goes away: the keyboard goes on with the one that takes its place
      if ((had === hold || had === again) && !had.offsetParent) { const next = had === hold ? again : hold; (next.offsetParent && !next.disabled ? next : box).focus() }
      put(headline, d ? sentence(d, table) : 'No decision yet')
      const before = !!d && earlier(d, table), key = d ? [d.id, table.id, d.street, before].join() : ''
      if (key !== whenKey) { whenKey = key; when.replaceChildren(...(d ? ['Decided ' + (before ? 'in the previous hand, ' : '') + (STREET[d.street] || '') + (before ? ',' : '') + ' with ', cardLine(d.cards, 'light'), ...(arr(d.board).length ? [' and the shared cards ', cardLine(d.board, 'light')] : [])] : ['The values appear here after the first decision.'])) }
      show(choices.node, !!d); if (d) choices.update(d, table)
      show(close_, !!(d && d.close)); show(facts, !!d)
      if (d) {
        put(time, ms(d.ms) + (num(d.solverMs) !== null ? ', of which the solver needed ' + ms(d.solverMs) : '') + (num(d.waitMs) >= 1 ? ' and waiting ' + ms(d.waitMs) : ''))
        put(basis, d.exact ? 'every possible hand of the opponent, ' + whole(d.samples) + ' in all' : whole(d.samples) + ' calculated hands')
        put(about, whole(stats.hands) + (stats.hands === 1 ? ' hand, ' : ' hands, ') + whole(stats.decisions) + ' decisions' + (num(stats.p50) !== null ? ', typical ' + ms(stats.p50) : '') + ((n) => n ? ', ' + whole(n) + (n === 1 ? ' answer' : ' answers') + ' thrown away' : '')((num(stats.late) || 0) + (num(stats.refused) || 0)))
      }
      show(tour, !!t); if (t) put(tour, 'Tournament ' + whole(t.number) + ', level ' + whole(t.level) + ': blinds ' + whole(t.sb) + '/' + whole(t.bb) + ', ante ' + whole(t.ante) + '. ' + whole(t.left) + ' of ' + whole(t.players) + ' players left.' + (num(t.handsToNextLevel) === null ? '' : t.handsToNextLevel === 0 ? ' The blinds go up with the next hand.' : ' The blinds go up in ' + t.handsToNextLevel + (t.handsToNextLevel === 1 ? ' hand.' : ' hands.')) + (t.lastWinner ? ' Last winner: ' + t.lastWinner + '.' : ''))
      story.update(table)
    },
  }
}
