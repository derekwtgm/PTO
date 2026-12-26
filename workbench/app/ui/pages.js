// The other pages: Performance, History, Bot platforms, Solver study, Check & repair, Help.
import { $, DASH, obj, arr, num, str, el, icon, setIcon, put, attr, show, able, keyed, whole, ms, percent, plural, BB, signed, two, gigabytes, duration, clock, moment, said, saidYou, cardLine, get, post, press, save, colourOf } from './kit.js'
import { LineChart } from './charts.js'
import { TableView, plan, handText } from './table.js'
import { choose } from './setup.js'
import { createReplay } from './replay.js'
import { NEWEST, besides, deciders, decidedBy, older, seating } from './opponents.js'

const TYPICAL = '#4a8fe0', SLOW = '#d08a1e'      // checked for colour-blind readers on the panel colour
const head = (...names) => el('thead', {}, el('tr', {}, names.map((n) => el('th', { scope: 'col' }, n))))
const table = (label, ...names) => { const body = el('tbody'); return { node: el('table', { class: 'data', 'aria-label': label }, head(...names), body), body } }
const cellRow = (n) => { const cells = Array.from({ length: n }, () => el('td')); return { node: el('tr', {}, cells), cells } }

// ---- Performance

export function createPerformance() {
  const tile = (label, about) => { const value = el('b'), note = el('span', { class: 'hint' }, about); return { node: el('div', { class: 'tile' }, el('span', { class: 'label' }, label), value, note), value, note } }
  const typical = tile('Typical decision', 'half of all decisions are faster'), slow = tile('Slow decisions', '95 of 100 decisions are faster'), slowest = tile('Slowest decision', 'in this session'), over = tile('Over 1,500 ms')
  const time = new LineChart({ title: 'Decision time', about: 'From the first question to the solver until the action is confirmed. An answer later than 1,500 ms is thrown away and the solver is asked again. The time goes on through all tries. It stands still only while play does.', series: [{ key: 'p50', name: 'Typical', color: TYPICAL }, { key: 'p95', name: '95 of 100 are faster', color: SLOW }], unit: 'ms', top: 1600, ticks: [0, 500, 1000, 1500], limit: { value: 1500, name: 'Limit 1,500 ms' }, height: 17 })
  const small = (title, about) => new LineChart({ title, about, series: [{ key: 'v', name: title, color: TYPICAL }], unit: '%', top: 100, ticks: [0, 50, 100], height: 8.5 })
  const cpu = small('Processor'), memory = small('Memory'), gpu = small('Graphics card'), gpuText = el('p', { class: 'hint' })
  const cpuNote = el('p', { class: 'hint' }), memoryNote = el('p', { class: 'hint' })
  cpu.node.querySelector('figcaption').append(cpuNote); memory.node.querySelector('figcaption').append(memoryNote); gpu.node.querySelector('figcaption').append(gpuText)
  const whose = el('p', { class: 'hint', hidden: true }); time.node.querySelector('figcaption').append(whose)
  const per = table('Numbers for each table', 'Table', 'Hands', 'Decisions', 'Typical', '95 of 100 under', 'Too late', 'Not usable', 'Repeated'), perEmpty = el('p', { class: 'empty' }, 'The numbers of each table appear here while tables are open.')
  const testing = el('p', { class: 'tag', hidden: true }, icon('info'), el('span', {}, el('b', {}, 'The test of this PC is running. '), 'These four numbers belong to the test.')), before = el('p', { class: 'hint', hidden: true }, 'These numbers belong to the last session, not to the test.')
  const awaySay = el('span'), away = el('p', { class: 'tag', hidden: true }, icon('info'), awaySay)      // the numbers of a bot platform; everything below belongs to the simulator
  $('p-performance').append(testing, away, el('div', { class: 'tiles' }, typical.node, slow.node, slowest.node, over.node),
    el('div', { class: 'perf' }, el('div', { class: 'perf-main' }, time.node, el('section', { class: 'panel' }, el('h3', {}, 'Each table'), el('p', { class: 'hint' }, 'An answer that is too late or not usable is thrown away, and the solver is asked again. After a late answer solver ' + NEWEST + ' calculates less for a while, so its estimates are less certain then.'), before, el('div', { class: 'scroll' }, per.node), perEmpty)), el('div', { class: 'perf-side' }, cpu.node, memory.node, gpu.node)))
  return {
    update(state) {
      const p = obj(state.performance), l = obj(p.latency), s = obj(p.series), c = obj(p.cpu), m = obj(p.memory), g = obj(p.gpu), test = obj(state.check).state === 'running'
      show(testing, test); put(slowest.note, test ? 'in this test' : 'in this session')
      put(typical.value, ms(l.p50)); put(slow.value, ms(l.p95)); put(slowest.value, ms(l.max))
      put(over.value, l.count ? whole(l.over) : DASH); put(over.note, (l.count ? 'of ' + plural(l.count, 'decision') : 'the limit for a decision') + (l.late ? '; ' + plural(l.late, 'late answer') + ' thrown away' : '') + (l.lighter ? '; ' + whole(l.lighter) + ' decided with less calculation' : ''))
      const bot = obj(state.platform), its = obj(obj(bot.table).stats), plays = ['playing', 'waiting'].includes(bot.status) && (num(its.decisions) || num(its.late)) > 0
      show(away, plays); if (plays) put(awaySay, 'Your bot at ' + str(bot.name, 'the platform') + ': ' + plural(its.decisions, 'decision') + (num(its.p50) !== null ? ', typical ' + ms(its.p50) + ', 95 of 100 under ' + ms(its.p95) : '') + ', ' + plural(its.late, 'late answer') + '. The numbers below belong to the simulator.')
      const config = obj(state.session).config, players = test ? '' : deciders(config)
      show(whose, !!players); put(whose, players && 'These times belong to ' + players + '.' + (/practice/.test(players) ? ' Practice opponents do not calculate. Their quick answers count too, so the typical time is shorter than without them.' : ''))
      time.update({ p50: arr(s.p50), p95: arr(s.p95) }, s.everyMs)
      cpu.update({ v: arr(s.cpu) }, s.everyMs); memory.update({ v: arr(s.memory) }, s.everyMs)
      put(cpuNote, [str(c.name), num(c.threads) ? whole(c.threads) + ' threads' : ''].filter(Boolean).join(', '))
      put(memoryNote, num(m.totalMB) ? gigabytes(m.usedMB) + ' of ' + gigabytes(m.totalMB) + ' in use' + (num(m.appMB) !== null ? '. The app itself has ' + gigabytes(m.appMB) + ' of it; its window and the solver are not counted here.' : '') : '')
      const has = g.available === true
      show(gpu.box, has); show(gpu.details, has); if (has) gpu.update({ v: arr(s.gpu) }, s.everyMs); else put(gpu.now, '')
      put(gpuText, has ? [str(g.name), num(g.memoryTotalMB) ? gigabytes(g.memoryUsedMB) + ' of ' + gigabytes(g.memoryTotalMB) : '', num(g.temperatureC) !== null ? whole(g.temperatureC) + ' °C' : ''].filter(Boolean).join(', ') : str(g.text, 'No graphics card is measured. Playing does not need one.'))
      const rows = arr(state.tables).filter((t) => num(obj(t).id) !== null)
      show(perEmpty, !rows.length); show(per.node, !!rows.length); show(before, test && !!rows.length)
      keyed(per.body, rows, (t) => t.id, () => cellRow(8), (r, t) => { const x = obj(t.stats); [t.id, whole(x.hands), whole(x.decisions), ms(x.p50), ms(x.p95), whole(x.late), whole(x.refused), whole(x.retries)].forEach((v, i) => put(r.cells[i], v)) })
    },
  }
}

// ---- History

export function createHistory({ tell, online, library }) {
  const filter = el('div', { class: 'seg', id: 'history-filter' }), box = el('fieldset', { class: 'opt inline' }, el('legend', {}, 'Table'), filter)
  const csv = el('button', { type: 'button', class: 'btn', id: 'save-csv', 'data-busy': 'Saving' }, icon('save'), el('span', { class: 'say' }, 'Decisions for Excel (CSV)')), json = el('button', { type: 'button', class: 'btn', id: 'save-json', 'data-busy': 'Saving' }, icon('save'), el('span', { class: 'say' }, 'Everything (JSON)'))
  const saved = el('p', { class: 'fine', role: 'status' })
  const list = table('Recent decisions', 'Time', 'Table', 'Hand', 'Player', 'Cards', 'Shared cards', 'Decision', 'Value', 'Needed'), hands = table('Finished hands', 'Time', 'Table', 'Hand', 'Result', 'Shared cards'), players = table('How the players play', 'Player', 'Hands', 'Plays', 'Raises', 'Raises again')
  const none = el('p', { class: 'empty' }, 'No decisions yet. They appear here as soon as tables are playing.'), noHands = el('p', { class: 'empty' }, 'No finished hands yet.'), noPlayers = el('p', { class: 'empty' }, 'This needs some finished hands.'), playersTitle = el('h2')
  const mixed = el('p', { class: 'hint', hidden: true }, 'The practice opponents count here too. Choose a table to see every seat for itself.')
  const again = createReplay({ online, tell, library }), way = (value, name) => el('label', {}, el('input', { type: 'radio', name: 'history-view', value, checked: value === 'lists' }), el('span', {}, name)), ways = el('div', { class: 'seg' }, way('lists', 'Overview'), way('replay', 'Replay hands'))
  const files = el('div', { class: 'row' }, el('span', { class: 'label' }, 'Save as a file'), csv, json), lists = el('div', { class: 'history' }, el('section', { class: 'panel wide' }, el('h2', {}, 'Recent decisions'), el('div', { class: 'scroll', tabindex: '0', role: 'region', 'aria-label': 'Recent decisions' }, list.node), none),
    el('div', { class: 'history-side' }, el('section', { class: 'panel' }, el('h2', {}, 'Finished hands'), el('div', { class: 'scroll', tabindex: '0', role: 'region', 'aria-label': 'Finished hands' }, hands.node), noHands),
      el('section', { class: 'panel' }, playersTitle, el('p', { class: 'hint' }, '"Plays": paid to see the hand. "Raises": raised before the flop. "Raises again": raised after another raise.'), mixed, el('div', { class: 'scroll' }, players.node), noPlayers)))
  $('p-history').append(el('div', { class: 'toolbar' }, el('fieldset', { class: 'opt inline', 'aria-label': 'What to show' }, ways), box, files, again.choice, saved), lists, again.node,
    el('p', { class: 'hint', id: 'history-room' }, 'The app keeps up to 300 MB of what was played. When there is no more room, the oldest games that it played by itself are removed first, and your own hands last. Hands in the study library always stay.'))
  list.node.dataset.kind = 'decisions'; hands.node.dataset.kind = 'hands'
  // picked: '' = all tables of the simulator, a table number, or 'platform' = the bot platform, which has records of its own
  // due: something has changed since the lists were asked for
  let picked = '', tables = 0, named = '', last = 0, asking = false, due = false, open = false, visible = false, platform = {}, seats = null, practice = false      // seats: who has which seat; open: the page; visible: the page with its lists
  /** The page shows its lists or the replay. Only what can be seen asks for data. */
  function turn(view) {
    choose('history-view', view); visible = open && view === 'lists'; for (const part of [box, files, saved, lists]) show(part, view === 'lists')
    again.show(open && view === 'replay', view === 'replay'); if (visible) load()
  }
  ways.addEventListener('change', (e) => turn(e.target.value))
  filter.addEventListener('change', (e) => { picked = e.target.value; last = 0; load() })
  csv.addEventListener('click', () => download(csv, '/api/export/decisions.csv' + (picked === 'platform' ? '?source=platform' : ''), 'EightMax-decisions.csv'))
  json.addEventListener('click', () => download(json, '/api/export/session.json' + (picked === 'platform' ? '?source=platform' : ''), 'EightMax-session.json'))
  const download = (button, path, name) => press(button, async () => { const file = await save(path, name); put(saved, file + ' was saved in your Downloads folder.') }, tell)

  function drawFilter(n, name) {
    if (n === tables && name === named && filter.firstChild) return
    tables = n; named = name; const chosen = picked
    if (Number(picked) > n) picked = ''
    if (!n && name && picked === '') picked = 'platform'      // nothing was played in the simulator
    const options = [['', 'All'], ...Array.from({ length: n }, (_, i) => [String(i + 1), String(i + 1)]), ...(name ? [['platform', name]] : [])]
    filter.replaceChildren(...options.map(([value, name]) => { const input = el('input', { type: 'radio', name: 'history-table', value }); input.checked = value === picked; return el('label', {}, input, el('span', {}, name)) }))
    if (picked !== chosen && visible) load()
  }
  /** Who sits there, beside the name of the place: a practice opponent or an older solver. who: { name, words, practice } or null */
  const sign = (who) => who && el('span', { class: 'by', title: who.words[0].toUpperCase() + who.words.slice(1) }, who.practice && icon('pawn'), who.name)
  const value = (d) => { const v = num(d.ev) ?? (num(d.value) === null ? null : d.utility === 'ICM' ? d.value / 100 : d.value / (num(d.bb) || 100)); return v === null ? DASH : d.evUnit === 'prize' || d.utility === 'ICM' ? two(v) + '%' : signed(v) + BB }
  /** The number of the table, or the name of the bot platform. */
  const where = (d) => num(d.table) !== null ? whole(d.table) : d.source === platform.id ? str(platform.name, DASH) : DASH
  /** The number of a hand of the simulator opens it once more, step by step. */
  const number = (h) => el('button', { type: 'button', class: 'link', title: 'Show this hand step by step', 'aria-label': 'Hand ' + h.hand + ' of table ' + h.table + ', show it step by step', onclick: () => replay({ session: h.session, table: h.table, hand: h.hand }) }, whole(h.hand))
  const rate = (a, b) => num(b) ? percent(100 * (num(a) || 0) / b) : DASH

  async function load() {
    if (asking) return
    asking = true; due = false; const wanted = picked
    try {
      const data = obj(await get('/api/history?limit=100' + (picked === '' ? '' : picked === 'platform' ? '&source=platform' : '&table=' + picked)))
      if (wanted !== picked) return      // another table was chosen meanwhile
      const decisions = arr(data.decisions || data.recent).filter((d) => d && typeof d === 'object'), done = arr(data.hands), stats = obj(data.stats || data.seatStats || data.seats)
      show(none, !decisions.length); show(list.node, !!decisions.length)
      keyed(list.body, decisions, (d) => [d.session, d.id, d.table, d.hand, d.time].join(), (d) => {
        const r = cellRow(9), kind = el('i', { class: 'swatch', 'data-kind': colourOf(d, d.choices) })
        ;[clock(d.time), where(d), whole(d.hand), (d.by === 'you' ? 'You, ' : '') + str(d.position, DASH), cardLine(d.cards), cardLine(d.board), null, value(d), ms(d.ms)].forEach((x, i) => { if (i === 6) r.cells[i].append(kind, (d.by === 'you' ? saidYou : said)(d, d.bb)); else r.cells[i].append(x) })
        const by = sign(decidedBy(d)); if (by) r.cells[3].append(' ', by)
        if (d.close) r.cells[7].append(el('span', { class: 'hint' }, ' close'))
        if (d.by === 'you' && older(d.mode)) r.cells[7].append(el('span', { class: 'hint' }, ' by ' + d.mode))      // what the user did is valued by the solver that helps
        return r
      })
      show(noHands, !done.length); show(hands.node, !!done.length)
      keyed(hands.body, done, (h) => [h.session, h.table, h.hand, h.endedAt].join(), (h) => { const r = cellRow(5); [clock(h.endedAt), where(h), num(h.table) === null ? whole(h.hand) : number(h), handText(h), cardLine(h.board)].forEach((x, i) => r.cells[i].append(x)); return r })
      const all = picked === '' || picked === 'platform', mine = all ? arr(stats.byPosition) : arr(stats.bySeat).filter((x) => x.table === Number(picked))
      put(playersTitle, all ? 'How the players play, by position' : 'How the players play at table ' + picked)
      show(noPlayers, !mine.length); show(players.node, !!mine.length)
      const seat = (x) => num(x.seat), who = (x) => (seat(x) === null || !seats ? null : seats(x.seat))
      show(mixed, all && picked === '' && practice)
      keyed(players.body, mine, (x) => [str(x.position), seat(x) ?? '', who(x)?.name].join('/'), (x) => { const r = cellRow(5), name = el('span'), by = sign(who(x)); r.cells[0].append(name, ...(by ? [' ', by] : [])); r.cells[0] = name; return r },
        (r, x) => [seat(x) !== null ? 'Seat ' + (x.seat + 1) : str(x.position, DASH), whole(x.hands), rate(x.vpip, x.hands), rate(x.pfr, x.hands), rate(x.three, x.threeOpp)].forEach((v, i) => put(r.cells[i], v)))
    } catch (e) { if (e.code === 'no-answer') due = true; if (visible) tell(e.message) } finally { asking = false; last = Date.now(); if (wanted !== picked) load() }
  }
  put(playersTitle, 'How the players play')
  const replay = (hand) => { turn('replay'); again.open(hand) }
  return {
    replay,
    show(yes) { open = yes; turn(filter.closest('fieldset').hidden ? 'replay' : 'lists') },
    update(state) {
      const { config } = obj(state.session); platform = obj(state.platform); seats = seating(config); practice = besides(config).some((x) => /practice/.test(x)); again.update(state)
      drawFilter(arr(state.tables).length, num(platform.decisions) > 0 || num(platform.hands) > 0 ? str(platform.name, 'Bot platform') : named)
      const s = obj(state.session).state + '/' + platform.status, playing = /^(checking|running)\/|\/playing$/.test(s), reading = [...$('p-history').querySelectorAll('.scroll')].some((x) => x.scrollTop > 40)
      if (this.was !== s) { this.was = s; due = true }
      if (visible && online() && (playing || due) && !asking && !reading && Date.now() - last > 2500) load()
    },
  }
}

/** What closing the window does: the small EightMax window ends the program, unless the simulator still has a session that could go on. */
const programCloses = (state) => obj(state.session).state === 'paused' ? '' : ' and the program closes'

// ---- Bot platforms

const PLATFORM = { off: ['off', 'Not connected.'], connecting: ['busy', 'Connecting'], 'signed-in': ['good', 'Signed in.'], waiting: ['busy', 'Waiting for a seat at a table.', 'Waiting to play'], playing: ['good', 'Playing.'], error: ['bad', 'There is a problem with the connection.', 'Problem'] }
/** [drawing, words for the page, short words for the line at the top] */
export const platformWords = (p) => { const [mark, words, brief] = PLATFORM[obj(p).status] || ['off', str(obj(p).text, DASH)]; return [mark, words, brief || words.replace(/\.$/, '')] }

export function createPlatform({ tell, online }) {
  const view = new TableView({}), box = $('pf-table'), key = $('pf-key')
  box.append(view.node); show(view.node, false)
  const fit = () => { const w = box.clientWidth, h = box.clientHeight; if (w && h) view.layout(plan(1, Math.max(2, view.seats.length), w, h, parseFloat(getComputedStyle(document.documentElement).fontSize))) }
  new ResizeObserver(fit).observe(box)
  const problem = (text) => { put($('pf-problem'), text); show($('pf-problem'), !!text) }, fine = (text) => { put($('pf-fine'), text); show($('pf-fine'), !!text) }
  /** The key goes to the app once and is removed from the page at the same moment, whatever the answer is. */
  function withKey(button, path, done) {
    problem(''); fine('')
    const value = key.value.trim()
    if (!value) { problem('Please paste the key first. You get it from the platform when you register a bot there.'); key.focus(); return }
    key.value = ''
    press(button, async () => { const answer = await post(path, { key: value }, 40000); done(answer) }, problem)
  }
  $('pf-test').addEventListener('click', () => withKey($('pf-test'), '/api/platform/test', (a) => fine(str(a.text || a.message, 'The connection works.') + ' Paste the key again to connect.')))
  $('pf-connect').addEventListener('click', () => withKey($('pf-connect'), '/api/platform/connect', () => fine('')))
  key.addEventListener('keydown', (e) => { if (e.key === 'Enter') $('pf-connect').click() })
  $('pf-disconnect').addEventListener('click', () => press($('pf-disconnect'), () => post('/api/platform/disconnect'), tell))
  return {
    update(state, showCards) {
      const p = obj(state.platform), on = !['off', 'error', undefined].includes(p.status), [mark, words] = platformWords(p)
      put($('pf-name'), str(p.name, 'Bot platforms')); put($('pf-from'), str(p.name, 'the platform')); show($('pf-unverified'), p.verified === false)
      setIcon($('pf-icon'), mark); attr($('pf-icon'), 'data-mark', mark); put($('pf-text'), str(p.text, words))
      show($('pf-sign-in'), !on); show($('pf-disconnect'), on); show($('pf-facts'), on || num(p.hands) > 0)
      // what the app would refuse is not offered: the key would have to be pasted again
      const session = obj(state.session).state, why = obj(state.check).state === 'running' ? 'The test of this PC is running. Wait until it is finished, or cancel it first.' : obj(state.graphics).status === 'running' ? str(obj(state.session).waits) : ['checking', 'running'].includes(session) ? 'Tables are playing in the simulator. Press Pause or Stop there first.' : session === 'emergency' ? 'The emergency stop is still active. Press Reset first.' : ''
      put($('pf-why'), why); show($('pf-why'), !!why); $('pf-connect').classList.toggle('go', !why)
      able($('pf-connect'), online() && !why); able($('pf-test'), online()); able($('pf-disconnect'), online())
      show($('pf-stay'), on); put($('pf-stay'), 'If you close this window, the bot leaves the platform' + programCloses(state) + '.')
      put($('pf-hands'), whole(p.hands)); put($('pf-decisions'), whole(p.decisions)); put($('pf-confirmed'), whole(p.confirmed))
      const t = p.table ? obj(p.table) : null
      show(view.node, !!t); show($('pf-empty'), !t); if (t) { view.update(t, { showCards, label: str(p.name, 'Platform') + ' table' }); fit() }
    },
  }
}

// ---- Solver study

export function createStudy({ tell }) {
  const frame = $('st-frame')
  $('st-start').addEventListener('click', () => press($('st-start'), () => post('/api/study/start', {}, 60000), tell))
  $('st-stop').addEventListener('click', () => press($('st-stop'), () => post('/api/study/stop'), tell))
  let shown = null
  return {
    update(state) {
      const s = obj(state.study), url = s.status === 'running' && /^http:\/\/127\.0\.0\.1:\d+(\/|$)/.test(str(s.url)) ? s.url : null, [mark, words] = { off: ['off', 'The solver study is closed.'], starting: ['busy', 'The solver study is starting. This can take some seconds.'], running: ['good', 'The solver study is open. It calculates with the older EightMax 5.39.'], failed: ['bad', 'The solver study could not be started. Try again, or open "Check & repair".'] }[s.status] || ['off', str(s.text, DASH)]
      setIcon($('st-icon'), mark); attr($('st-icon'), 'data-mark', mark); put($('st-text'), s.status === 'failed' ? str(s.text, words) : words)
      const busy = s.status === 'starting', open = s.status === 'running'
      show($('st-start'), !open && !busy); show($('st-stop'), open || busy); show($('st-intro'), !open); show($('st-esc'), open); show(frame, !!url)
      put($('st-start').querySelector('.say'), s.status === 'failed' ? 'Try again' : 'Open the solver study')
      attr($('p-study'), 'data-open', String(!!url))
      if (url === shown) return
      shown = url
      // The study is our own program, but it stays in its frame: it cannot replace this page.
      frame.replaceChildren(...(url ? [el('iframe', { src: url, title: 'EightMax solver study', sandbox: 'allow-scripts allow-same-origin allow-downloads allow-modals allow-forms', allow: 'clipboard-write' })] : []))
    },
  }
}

// ---- Check & repair

const LAMP = { ok: 'good', warn: 'warn', fail: 'bad', running: 'busy' }, LAMP_WORDS = { ok: 'In order', warn: 'Please note', fail: 'Problem', running: 'Checking' }

export function createRepair({ tell, online }) {
  const open = (what) => post('/api/open', { what })
  const DO = { 'repair-files': ['Repair files', (b) => press(b, () => post('/api/files/repair'), tell)], 'check-files': ['Check files', (b) => press(b, () => post('/api/files/check'), tell)], 'open-windows-security': ['Open Windows Security', (b) => press(b, () => open('windows-security'), tell)], 'open-logs': ['Open log folder', (b) => press(b, () => open('logs'), tell)], 'run-check': ['Quick test', (b) => press(b, () => post('/api/check/run', { length: 'quick' }), tell)] }
  const on = (id, run) => $(id).addEventListener('click', () => press($(id), run, tell))
  on('dg-run', () => post('/api/diagnostics/run', {}, 60000)); on('fi-check', () => post('/api/files/check')); on('fi-repair', () => post('/api/files/repair')); on('fi-security', () => open('windows-security')); on('lo-open', () => open('logs'))
  on('pc-quick', () => post('/api/check/run', { length: 'quick' })); on('pc-long', () => post('/api/check/run', { length: 'long' })); on('pc-hours', () => post('/api/check/run', { length: 'hours' })); on('pc-go-on', () => post('/api/check/run', { length: 'hours', goOn: true })); on('pc-end', () => post('/api/check/end', {}, 20000)); on('pc-cancel', () => post('/api/check/cancel')); on('pc-save', () => save('/api/check/report', 'EightMax-PC-test.json'))
  on('gc-run', () => post('/api/graphics/run')); on('gc-stop', () => post('/api/graphics/stop'))
  const result = $('pc-result')
  let drawn = null, compared = null

  /** The result in one sentence and one line for every number of tables; below a line with a problem stands its reason. */
  const VERDICT = { passed: ['good', 'passed'], failed: ['bad', 'problem'], 'not-played': ['off', 'not played'] }
  function drawResult(r, words) {
    const text = JSON.stringify([r, words]); if (text === drawn) return
    drawn = text
    const rows = arr(r.rows).map(obj), columns = [['decisions', 'Decisions', whole], ['p50', 'Typical', ms], ['p95', '95 of 100 under', ms], ['max', 'Slowest', ms], ['over', 'Over 1,500 ms', whole], ['late', 'Late answers', whole], ['lighter', 'With less', whole], ['cpu', 'Processor', percent]], t = table('Results of the test', 'Tables', ...columns.map((c) => c[1]), 'Result')
    for (const x of rows) {
      const [mark, word] = VERDICT[x.status] || VERDICT[x.ok === false ? 'failed' : 'passed'], played = x.status !== 'not-played', reason = (mark !== 'good' || num(x.over) || num(x.lighter)) && str(x.text)      // also when it went well, but not quite
      const verdict = el('td', {}, el('span', { class: 'verdict' }, icon(mark, 'mark is-' + mark), word)), first = el('th', { scope: 'row' }, whole(x.tables), x.endurance ? el('span', { class: 'hint' }, num(x.seconds) ? ' for ' + duration(x.seconds * 1000) : ' for a long time') : null)
      t.body.append(el('tr', { 'data-more': !!reason }, first, played ? columns.map(([k, , format]) => el('td', {}, format(x[k]))) : el('td', { colspan: columns.length }), verdict))
      if (reason) t.body.append(el('tr', { class: 'reason' }, el('td', { colspan: columns.length + 2 }, reason)))
    }
    result.replaceChildren(el('p', { class: 'verdict-line' }, words), ...(rows.length ? [el('div', { class: 'scroll' }, t.node)] : []), ...(r.hours ? longPart(obj(r.hours)) : []))
  }

  /** Everything that the four hours have measured. The file with the results has the same numbers and more. */
  function longPart(h) {
    const wrong = obj(h.wrong), memory = obj(h.memoryOfProgram), t = table('Numbers of the long part', 'What', 'Measured'), load = (x) => num(obj(x).average) === null ? 'not measured' : percent(obj(x).average) + ' on average, highest ' + percent(obj(x).highest), megabytes = (x) => whole(Math.round(x)) + ' MB', times = (n) => plural(n, 'time')
    const lines = [['Played', duration(num(h.minutes) * 60000) + ' with ' + plural(h.tables, 'table')], ['Hands and decisions', whole(h.hands) + ' and ' + whole(h.decisions)], ['Finished tournaments', whole(h.tournaments)], ['Time of a decision', 'half within ' + ms(h.median) + ', average ' + ms(h.average)], ['95 and 99 of 100 within', ms(h.p95) + ' and ' + ms(h.p99)], ['Slowest', ms(h.max)],
      ['Over 1,500 ms', num(h.over) === null ? 'not known, an older version began this test' : plural(h.over, 'decision') + (h.never ? ', and ' + whole(h.never) + ' never came' : '') + (num(h.inTimePercent) === null ? '' : '; ' + h.inTimePercent + '% were in time')], ['Late answers', whole(h.late) + ', none of them was used'], ['With less calculation', plural(num(h.lighter) || 0, 'decision') + (num(h.lighter) ? ', so that the answers came in time' : '')], ['Not usable', whole(h.refused)], ['Processor', load(h.processor)], ['Memory of the PC', load(h.memoryOfPc)], ['Graphics card', load(h.graphicsCard)],
      ['Memory of the app', num(memory.firstThirdMB) === null ? 'not measured' : megabytes(memory.firstThirdMB) + ' at the beginning, ' + megabytes(memory.lastThirdMB) + ' at the end, without its window and the solver'], ['Ended without warning', times(h.unexpectedEnds)], ['Stood still', times(h.stoodStill)], ['Tables on hold', times(h.held)], ['Solver not usable', times(h.solverGone)],
      ['Carried out twice', times(wrong.twice)], ['Too old', times(wrong.old)], ['At a wrong table', times(wrong.table)], ['Against the rules', times(wrong.rules)], ['Tried on purpose', times(arr(h.tried).reduce((n, x) => n + x.well + x.not, 0)) + ', ' + times(arr(h.tried).reduce((n, x) => n + x.not, 0)) + ' with a problem'], ['Interrupted', times(arr(h.interruptions).length)]]
    for (const [what, says] of lines) t.body.append(el('tr', {}, el('th', { scope: 'row' }, what), el('td', {}, says)))
    return [el('h3', {}, 'The long part'), el('div', { class: 'scroll long-part' }, t.node)]
  }

  /** Graphics card and processor: what came out, what it means, and the numbers that were measured. The words come from the app. */
  function drawComparison(g) {
    const r = g.result ? obj(g.result) : null, note = ['stopped', 'failed'].includes(g.status) ? str(g.text) : '', at = r && moment(r.at), text = JSON.stringify([r, note, at]); if (text === compared) return
    compared = text; if (!r) return $('gc-result').replaceChildren(el('p', {}, note))
    const mark = { measured: num(r.times) < 1 ? 'warn' : 'good', differs: 'bad', none: 'off', driver: 'off' }[r.kind] || 'warn', lamp = icon(mark, 'mark'), t = table('Numbers of the comparison', 'What', 'Measured'), known = (x) => num(x) !== null; attr(lamp, 'data-mark', mark)
    for (const [is, what, says] of [[r.card, 'Graphics card', str(r.card) + (r.memoryMB ? ', ' + gigabytes(r.memoryMB) : '')], [known(r.processorSeconds), 'One round, processor alone', two(r.processorSeconds) + ' s'], [known(r.cardSeconds), 'One round, with the card', two(r.cardSeconds) + ' s'], [typeof r.agreed === 'boolean', 'Results', r.agreed ? 'the same' : 'different'],
      [r.card, 'Threads of the processor', whole(r.threads) + ', as in Solver study'], [true, 'Compared', at + ', took ' + duration(num(r.seconds) * 1000)]]) if (is) t.body.append(el('tr', {}, el('th', { scope: 'row' }, what), el('td', {}, says)))
    $('gc-result').replaceChildren(...(note ? [el('p', {}, note), el('h3', {}, 'The comparison before')] : []), el('div', { class: 'state-line' }, lamp, el('p', {}, str(r.text))), el('p', {}, str(r.meaning)), el('div', { class: 'scroll long-part' }, t.node))
  }

  return {
    update(state) {
      const list = arr(state.diagnostics).map(obj), f = obj(state.files), c = obj(state.check), g = obj(state.graphics), playing = ['checking', 'running'].includes(obj(state.session).state), comparing = g.status === 'running'
      keyed($('dg-list'), list, (d) => str(d.id, d.label), () => { const mark = icon('off', 'mark'), label = el('b'), says = el('span', { class: 'sr' }), text = el('span'), fix = el('p', { class: 'fix' }), button = el('button', { type: 'button', class: 'btn' }), v = { mark, label, says, text, fix, button, act: null }; button.addEventListener('click', () => v.act?.(button)); v.node = el('li', {}, mark, el('div', {}, el('p', {}, label, says, text), fix), button); return v }, (v, d) => {
        const lamp = LAMP[d.status] || 'off'; setIcon(v.mark, lamp); attr(v.mark, 'data-mark', lamp); put(v.label, str(d.label, 'Check')); put(v.says, ' ' + (LAMP_WORDS[d.status] || '') + '. '); put(v.text, str(d.text)); put(v.fix, str(d.fix)); show(v.fix, !!d.fix)
        const act = DO[d.action]; show(v.button, !!act); if (act) { put(v.button, act[0]); v.act = act[1] }
      })
      const busy = f.state === 'checking' || f.state === 'repairing', lamp = busy ? 'busy' : f.ok === true ? 'good' : f.ok === false ? 'bad' : 'off'
      setIcon($('fi-icon'), lamp); attr($('fi-icon'), 'data-mark', lamp); const problems = arr(f.problems).map(obj), restored = arr(f.restored), none = state.files === null || state.files === undefined
      // the whole sentence with what to do stands in the list of checks; here follow the names of the files
      put($('fi-text'), lamp === 'bad' && problems.length ? problems.length === 1 ? 'One file is not in order:' : problems.length + ' files are not in order:' : str(f.text, none ? 'The program files are checked by the small EightMax window when the app starts.' : 'Not checked yet.'))
      able($('fi-check'), !busy); able($('fi-repair'), !busy)
      show($('fi-problems'), problems.length > 0 || restored.length > 0)
      keyed($('fi-problems'), [...problems.map((p) => ({ k: 'p' + p.path, text: str(p.text, 'This file is not in order.'), path: str(p.path) })), ...restored.map((p) => ({ k: 'r' + p, text: 'Replaced with the original.', path: str(p) }))], (x) => x.k, () => { const text = el('span'), path = el('span', { class: 'path' }); return { node: el('li', {}, text, path), text, path } }, (v, x) => { put(v.text, x.text); put(v.path, x.path) })
      show($('fi-security'), problems.length > 0 || f.antivirus === true || ['missing', 'blocked'].includes(obj(state.solver).status))
      const running = c.state === 'running', kept = running ? null : c.unfinished, hours = c.length === 'hours'
      show($('pc-running'), running); show($('pc-cancel'), running); put($('pc-cancel').querySelector('.say'), hours ? 'Interrupt the test' : 'Cancel the test'); show($('pc-quick'), !running); show($('pc-long'), !running); show($('pc-hours'), !running && !kept)
      for (const id of ['pc-quick', 'pc-long', 'pc-hours', 'pc-go-on']) able($(id), online() && !playing && !comparing)
      able($('pc-cancel'), online()); able($('pc-end'), online()); show($('pc-kept'), !!kept); if (kept) { put($('pc-kept-text'), str(kept.text)); show($('pc-go-on'), kept.canGoOn === true) }
      show($('pc-end'), kept?.canEnd !== false)      // false while its file cannot be opened
      if (running) { put($('pc-text'), str(c.text, 'The test is running') + '.'.repeat(/[.!]$/.test(str(c.text)) ? 0 : 1)); $('pc-progress').value = Math.round((num(c.progress) || 0) * 100); put($('pc-stay'), hours ? 'Keep this window open. If you close it, the test stops' + programCloses(state) + '. What was measured is kept, and the test can go on later.' : 'Keep this window open until the test is finished. If you close it, the test ends' + programCloses(state) + '.') }
      const done = c.state === 'done' && c.result
      show(result, c.state === 'done' || c.state === 'cancelled'); show($('pc-save'), !!done); const hint = running ? '' : playing ? 'Press Stop first. The test needs the whole PC.' : comparing ? 'Graphics card and processor are being compared. The test can start after that.' : c.state === 'idle' ? str(c.text) : ''
      show($('pc-hint'), !!hint); put($('pc-hint'), hint)
      if (c.state === 'done') drawResult(obj(c.result), str(c.text, str(obj(c.result).text, 'The test is finished.'))); else if (c.state === 'cancelled') { drawn = null; result.replaceChildren(el('p', {}, str(c.text, 'The test was cancelled.'))) }
      const waits = comparing ? '' : str(g.waits)
      show($('gc-run'), !comparing); show($('gc-stop'), comparing); able($('gc-run'), online() && !waits); able($('gc-stop'), online()); show($('gc-hint'), !!waits); put($('gc-hint'), waits)
      show($('gc-running'), comparing); if (comparing) { put($('gc-text'), str(g.text, 'The comparison is running.')); put($('gc-stay'), 'Leave other programs closed until it is finished, or the measured times are wrong. If you close this window, the comparison ends' + programCloses(state) + '.') }
      show($('gc-result'), !comparing && !!(g.result || ['stopped', 'failed'].includes(g.status))); if (!comparing) drawComparison(g)
    },
    /** How many entries need attention, for the number on the tab. */
    problems: (state) => arr(state.diagnostics).filter((d) => obj(d).status === 'fail').length,
  }
}

// ---- Help

export function createHelp({ tell }) {
  $('he-manual').addEventListener('click', () => press($('he-manual'), () => post('/api/open', { what: 'manual' }), tell))
  return { update(state) { const a = obj(state.app), s = obj(state.solver); put($('he-version'), a.name ? str(a.name) + ' ' + str(a.version) + ', milestone ' + str(a.milestone, DASH) + ', build ' + str(a.build, DASH) + '. Solver: EightMax ' + str(s.version, DASH) + ', build ' + str(s.build, DASH) + '.' : '') } }
}

