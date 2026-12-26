// The frame of the dashboard: key, connection, the five buttons, the state in words, messages, pages, the Esc key.
import { $, DASH, obj, arr, num, str, el, icon, setIcon, put, attr, show, able, keyed, whole, ms, percent, listed, takeToken, authorized, STATE, placed, post, settle, press, NO_ANSWER } from './kit.js'
import { createPlay } from './play.js'
import { createPerformance, createHistory, createPlatform, createStudy, createRepair, createHelp, platformWords } from './pages.js'
import { createLibrary } from './library.js'
import { NEWEST } from './opponents.js'

const SILENCE = 7000        // the app sends something every 2 s; longer silence means that the connection is dead
const GONE = 15000          // after this time without a connection the app is regarded as closed
const CROWDED = 4000        // no place for this window after this time: too many are open
const PAGES = ['play', 'performance', 'history', 'library', 'platform', 'study', 'repair', 'help']

for (const x of document.querySelectorAll('[data-newest]')) put(x, NEWEST)

let state = null, link = 'opening', lostAt = 0, page = 'play', stopping = 0, planned = false, said = '', stage = ''
const own = new Map()       // messages of this window: text -> { tone, at }
const online = () => link === 'on'

/** A message about something the user just did. It stays until it is closed, the next button is pressed or things move on. '' takes back all of them. */
function tell(text, tone = 'bad') { own.delete(text); if (text) own.set(text, { tone, at: Date.now() }); else own.clear(); if (own.size > 2) own.delete(own.keys().next().value); schedule() }
/** The simulator, the platform, the test of this PC or the comparison of card and processor is in another state: what was told before is out of date. What was told a moment ago belongs to the change.
 *  That an emergency stop was not heard stays true until nothing plays any more. */
const playsOn = (s) => ['checking', 'running'].includes(obj(s.session).state) || ['connecting', 'signed-in', 'waiting', 'playing'].includes(obj(s.platform).status) || obj(s.check).state === 'running'
function moveOn(s) {
  const now = [obj(s.session).state, obj(s.platform).status, obj(s.check).state, obj(s.graphics).status].join()
  if (now !== stage) for (const [text, m] of own) if (text === unheard ? !playsOn(s) : Date.now() - m.at > 1000) own.delete(text)
  stage = now
}

const play = createPlay({ tell, goTo, changed: schedule, online, replay: (hand) => { goTo('history'); pages.history.replay(hand) } })
const pages = { play, performance: createPerformance(), history: createHistory({ tell, online, library: (id) => { goTo('library'); pages.library.go('review', id) } }), library: createLibrary({ tell, online, goTo }), platform: createPlatform({ tell, online }), study: createStudy({ tell }), repair: createRepair({ tell, online }), help: createHelp({ tell }) }

// ---- the buttons

const act = (id, run) => $(id).addEventListener('click', () => run($(id)))
const send = (name) => (button) => press(button, () => settle(button, '/api/session/' + name), tell)
act('do-start', (b) => play.start(b)); act('do-pause', send('pause')); act('do-resume', send('resume')); act('do-stop', send('stop'))

/** Every press sends its own request: nothing may stand between the button and the stop. */
let unheard = '', byEsc = ''   // what was told after an emergency stop without an answer; what came of Esc in a window that is one too many
async function emergency() {
  stopping++; tell(''); let came = 'All play was stopped.'
  try { await post('/api/session/emergency', {}, 5000) } catch (e) {
    tell(came = unheard = e.message === NO_ANSWER ? 'The app did not answer, so this window could not stop it. Press ' + (keyWorks() ? 'Ctrl+Alt+F12, or press ' : '') + '"Emergency stop" in the small EightMax Workbench window.' : e.message)
  } finally { stopping--; if (link === 'many') byEsc = came; schedule() }
}
/** The app is there again. What was told while it was not is out of date; a stop that it has not carried out yet is not. */
function backAgain() {
  const still = own.has(unheard) && playsOn(state)
  byEsc = ''; own.clear(); if (still) own.set(unheard, { tone: 'bad', at: Date.now() })
}
$('do-emergency').addEventListener('click', emergency)
const canStop = () => obj(obj(state && state.session).can).emergency === true && !['closed', 'refused', 'no-key', 'opening'].includes(link)

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.repeat || e.isComposing) return
  if (link === 'many') emergency()      // nothing else can be seen, and play goes on
  else if (!$('leave-box').hidden) leaveBox(false)
  else if (page === 'play' && play.close()) { /* the table in detail is closed */ }
  else if (page === 'library' && pages.library.close()) { /* a question or a part of the page is closed */ }
  else if (canStop()) emergency()
  else return
  e.preventDefault()
}, true)
// Enter that is kept pressed would press a button again and again, also the one that takes its place.
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.repeat && e.target.closest?.('button')) e.preventDefault() }, true)

// The second press of a double click belongs to the first one. It must not press what has come into its place meanwhile: a table where "Start" was, "Close the app" where "Reset" was.
let first = null, firstAt = 0
document.addEventListener('click', (e) => {
  const on = e.target.closest('label') || e.target.closest('button, summary, input, select, article')
  if (e.detail > 1 && on !== first && e.timeStamp - firstAt < 500) { e.preventDefault(); e.stopPropagation() } else { first = on; firstAt = e.timeStamp }
}, true)

// The keys Ctrl+Alt+F12 belong to the small window. While another program has taken them, no text here may promise them.
const keyWorks = () => obj(obj(state).app).hotkey !== false
const KEY_TEXTS = [
  ['do-emergency', 'title', 'Stops all play at once. Key: Esc in this window. Ctrl+Alt+F12 does not work, because another program uses it.'],
  ['st-esc', null, 'Inside the study, the Esc key belongs to the study. To stop play from there, press the red button.'],
  ['he-key', null, 'Does not work at the moment, because another program uses these keys. Use the red button.'],
].map(([id, name, without]) => ({ node: $(id), name, without, usual: name ? $(id).getAttribute(name) : $(id).textContent }))
function drawKeys() { for (const { node, name, without, usual } of KEY_TEXTS) { const text = keyWorks() ? usual : without; if (name) attr(node, name, text); else put(node, text) } }

// ---- closing the app

function leaveBox(open) { show($('leave-box'), open); attr($('leave-ask'), 'aria-expanded', String(open)); (open ? $('leave-no') : $('leave-ask')).focus() }
$('leave-ask').addEventListener('click', () => leaveBox($('leave-box').hidden)); $('leave-no').addEventListener('click', () => leaveBox(false))
$('leave-yes').addEventListener('click', () => press($('leave-yes'), async () => { await post('/api/exit', {}, 8000); link = 'closed'; show($('leave-box'), false); render(); setTimeout(() => window.close(), 400) }, tell))
document.addEventListener('pointerdown', (e) => { if (!$('leave-box').hidden && !e.target.closest('.leave')) { show($('leave-box'), false); attr($('leave-ask'), 'aria-expanded', 'false') } })

// ---- pages

function goTo(name) {
  if (!PAGES.includes(name)) return
  const changed = name !== page; page = name
  for (const p of PAGES) { const yes = p === name; attr($('t-' + p), 'aria-selected', String(yes)); attr($('t-' + p), 'tabindex', yes ? null : '-1'); show($('p-' + p), yes) }
  if (changed) { $('main').scrollTop = 0; for (const p of ['history', 'library']) pages[p].show(name === p); render() }
}
for (const p of PAGES) $('t-' + p).addEventListener('click', () => goTo(p))
// In low windows the page scrolls under the bar with the buttons. What gets the focus must not end up behind the bar.
const bar = document.querySelector('.bar'), besideBar = () => { const high = getComputedStyle(bar).position === 'sticky' ? bar.offsetHeight + 8 + 'px' : '', { style } = document.documentElement; style.scrollPaddingTop = high; style.setProperty('--sticky', high || '0px') }
new ResizeObserver(besideBar).observe(bar); addEventListener('resize', besideBar)
document.querySelector('.tabs').addEventListener('keydown', (e) => {
  const step = { ArrowRight: 1, ArrowLeft: -1, Home: -PAGES.length, End: PAGES.length }[e.key]
  if (!step) return
  e.preventDefault()
  const to = PAGES[Math.abs(step) > 1 ? (step > 0 ? PAGES.length - 1 : 0) : (PAGES.indexOf(page) + step + PAGES.length) % PAGES.length]
  goTo(to); $('t-' + to).focus()
})

// ---- the state in words

const SESSION = { idle: ['off', 'Ready to start'], checking: ['busy', 'Checking'], running: ['good', 'Playing'], paused: ['warn', 'Paused'], stopped: ['off', 'Stopped'], emergency: ['bad', 'Emergency stop'] }
const SOLVER_BAD = ['missing', 'blocked', 'failed'], SOLVER = { starting: ['busy', 'Starting'], ready: ['good', 'Ready'], missing: ['bad', 'Program is missing'], blocked: ['bad', 'Blocked by Windows'], failed: ['bad', 'Not working'] }

/** Nothing can play while one of these runs, so it is told where otherwise the tables are. */
const testing = (s) => obj(s.check).state === 'running' ? 'Testing this PC' : obj(s.graphics).status === 'running' ? 'Testing the graphics card' : ''
function strip(id, mark, words) { const box = $(id), svg = box.querySelector('.icon'); setIcon(svg, mark); attr(svg, 'data-mark', mark); put(box.querySelector('dd span'), words) }

function drawStrip(s) {
  const session = obj(s.session), solver = obj(s.solver), p = obj(s.performance), l = obj(p.latency), cpu = num(obj(p.cpu).percent), gpu = obj(p.gpu), recent = arr(obj(p.series).cpu).slice(-5).filter((x) => num(x) !== null), busy = recent.length === 5 && Math.min(...recent) >= 95
  const [mark, words] = SESSION[session.state] || ['off', DASH]
  if (testing(s)) strip('s-play', 'busy', testing(s)); else strip('s-play', mark, str(session.text, words))
  const [solverMark, solverWords] = SOLVER[solver.status] || ['off', DASH]
  strip('s-solver', solverMark, solver.status === 'ready' ? (['checking', 'running'].includes(session.state) ? 'Working' : 'Ready') + (solver.version ? ', EightMax ' + str(solver.version) : '') : solverWords)
  // while a bot platform plays and the simulator does not, its decisions are the ones that count
  const away = obj(obj(obj(s.platform).table).stats), abroad = obj(s.platform).status === 'playing' && !['checking', 'running', 'paused'].includes(session.state) && num(away.p50) !== null
  if (abroad) strip('s-time', num(away.late) ? 'warn' : 'good', 'typical ' + ms(away.p50) + ' at ' + str(s.platform.name, 'the platform') + (num(away.late) ? ', ' + whole(away.late) + ' late' : ''))
  else strip('s-time', num(l.over) || num(l.late) ? 'warn' : num(l.count) ? 'good' : 'off', [num(l.count) && 'typical ' + ms(l.p50) + ', slowest ' + ms(l.max), num(l.late) && whole(l.late) + ' late'].filter(Boolean).join(', ') || 'no decisions yet')
  strip('s-pc', cpu === null ? 'off' : busy ? 'warn' : 'good', cpu === null ? 'measuring' : 'processor ' + percent(cpu) + ', memory ' + percent(obj(p.memory).percent) + (gpu.available === true ? ', graphics ' + percent(gpu.percent) : ', graphics not measured'))
  const [platformMark, , platformText] = platformWords(s.platform)
  strip('s-platform', platformMark, platformText)
  const tired = busy && online() ? 'The processor is very busy.' : ''; attr($('s-pc'), 'title', tired || null); put($('s-pc-busy'), tired)
  // without a connection nobody knows how things are now
  if (link !== 'on') for (const id of ['s-play', 's-solver', 's-time', 's-pc', 's-platform']) strip(id, id === 's-play' ? 'bad' : 'off', id === 's-play' ? 'No connection' : DASH)
}

function drawButtons(s) {
  const session = obj(s && s.session), can = online() ? obj(session.can) : {}
  for (const name of ['start', 'pause', 'resume', 'stop']) able($('do-' + name), can[name] === true)
  // gold marks the next sensible step
  $('do-start').classList.toggle('go', can.start === true); $('do-resume').classList.toggle('go', can.resume === true)
  able($('do-emergency'), canStop()); attr($('do-emergency'), 'aria-busy', stopping > 0 ? 'true' : null)
}

// ---- messages: what happened and what to do, the most important first

const goRepair = { name: 'Open "Check & repair"', run: () => goTo('repair') }, putAway = new Set()      // putAway: notes the user has closed
function messages(s) {
  const out = [], session = obj(s.session), can = obj(session.can), reason = obj(session.reason), waits = str(session.waits), noSolver = session.state === 'paused' && /^solver/.test(str(reason.code)), files = obj(s.files), solver = obj(s.solver), held = arr(s.tables).filter((t) => obj(t).held && t.held.code !== 'user' && !(page === 'play' && t.id === play.shownTable))
  if (link === 'lost') return [{ key: 'link', tone: 'bad', text: 'The connection to the app is interrupted. Without this window the app pauses play after 5 seconds. Trying to connect again.' }, ...[...own].map(([text, { tone }]) => ({ key: 'own' + text, tone, text, closes: text }))]
  for (const [text, { tone }] of own) out.push({ key: 'own' + text, tone, text, closes: text })
  if (session.state === 'emergency') out.push({ key: 'emergency', tone: 'bad', text: str(reason.text, 'Emergency stop. Nothing plays until you press Reset.'), acts: [{ name: 'Reset', gold: true, busy: 'Resetting', send: '/api/session/reset', off: can.reset !== true }] })
  else if (session.state === 'paused') out.push({ key: 'paused' + reason.code, tone: !reason.code || ['user', 'ready-again'].includes(reason.code) ? 'info' : 'warn', text: str(reason.text, 'Play is paused.') + (reason.code === 'user' ? ' Nothing plays until you press Resume.' : '') + (waits && ' ' + waits), acts: noSolver ? page === 'repair' ? [] : [goRepair] : [{ name: reason.code === 'check-failed' ? 'Try again' : 'Resume', busy: 'Resuming', send: '/api/session/resume', off: can.resume !== true }] })
  else if (session.state === 'stopped' && reason.text && reason.code !== 'user') out.push({ key: 'stopped', tone: 'warn', text: str(reason.text) })
  const filesBad = files.state === 'done' && files.ok === false
  // the page "Check & repair" says the same itself, right beside the buttons, and so does a pause because of the solver
  if (page === 'repair') { /* nothing to add */ } else if (filesBad && !noSolver) out.push({ key: 'files', tone: 'bad', text: str(files.text, 'Some program files are missing or damaged.'), acts: [goRepair] })
  else if (SOLVER_BAD.includes(solver.status) && !/^solver/.test(str(reason.code))) out.push({ key: 'solver', tone: 'bad', text: str(solver.text, 'The solver does not work, so no table can be played.'), acts: [goRepair] })
  if (held.length && ['checking', 'running'].includes(session.state)) out.push({ key: 'held' + held.map((t) => t.id).join(), tone: 'warn', text: held.length === 1 ? 'Table ' + held[0].id + ' is on hold. ' + str(held[0].held.text) : 'Tables ' + listed(held.map((t) => t.id)) + ' are on hold. The others go on.', acts: [{ name: 'Show table ' + held[0].id, run: () => play.openTable(held[0].id) }] })
  const checks = arr(s.diagnostics).map(obj), failed = checks.filter((d) => d.status === 'fail' && !((filesBad || SOLVER_BAD.includes(solver.status)) && ['files', 'solver', 'solver-answer'].includes(d.id)))
  if (failed.length && page !== 'repair') out.push({ key: 'check' + failed[0].id, tone: 'warn', text: str(failed[0].label, 'A check') + ': ' + str(failed[0].text) + ' ' + str(failed[0].fix), acts: [goRepair] })
  // things that happened on their own and that nobody would look for under "Check & repair"
  for (const d of checks) if (d.status === 'warn' && (['history', 'key', 'settings'].includes(d.id) || (d.id === 'restart' && session.state === 'idle')) && !putAway.has(d.id + d.text)) out.push({ key: d.id + d.text, tone: 'warn', text: str(d.text) + ' ' + str(d.fix), puts: d.id + d.text })
  const notice = str(obj(s.settings).notice); if (notice && !putAway.has(notice)) out.push({ key: 'notice', tone: 'info', text: notice, puts: notice })      // what changed in the settings of an earlier version
  if (obj(s.platform).status === 'error' && page !== 'platform') out.push({ key: 'platform', tone: 'warn', text: str(s.platform.text, 'There is a problem with the bot platform.'), acts: [{ name: 'Open "Bot platforms"', run: () => goTo('platform') }] })
  return out
}

function drawNotes(s) {
  const all = messages(s), few = all.slice(0, 3)
  if (all.length > 3) few.push({ key: 'more', tone: 'info', text: 'There ' + (all.length === 4 ? 'is 1 more message' : 'are ' + (all.length - 3) + ' more messages') + '. They appear when the ones above are solved.' })
  keyed($('notes'), few, (m) => m.key + arr(m.acts).map((a) => a.name).join(), (m) => {
    const text = el('p'), box = el('div', { class: 'row' }), buttons = arr(m.acts).map((a) => { const b = el('button', { type: 'button', class: 'btn' + (a.gold ? ' go' : ''), 'data-busy': a.busy || null }, el('span', { class: 'say' }, a.name)); b.addEventListener('click', () => { if (a.send) press(b, () => settle(b, a.send), tell); else { tell(''); a.run() } }); return b })
    if (m.closes || m.puts) box.append(el('button', { type: 'button', class: 'btn quiet', 'aria-label': 'Close this message', onclick: () => { own.delete(m.closes); putAway.add(m.puts); schedule() } }, icon('close')))
    box.prepend(...buttons)
    return { node: el('div', { class: 'message', 'data-tone': m.tone }, icon(m.tone === 'info' ? 'info' : m.tone, 'mark'), text, box), text, buttons }
  }, (v, m) => { put(v.text, m.text); arr(m.acts).forEach((a, i) => { if (v.buttons[i]) able(v.buttons[i], a.off !== true) }) })
}

// ---- when the app is not there

const AWAY = {
  'no-key': ['Please open this page from the app', 'Choose "Open dashboard" in the small EightMax Workbench window. If there is no such window, start EightMax Workbench again.'],
  refused: ['This window belongs to an earlier start of the app', 'Please close this window. Then choose "Open dashboard" in the small EightMax Workbench window.'],
  gone: ['The app does not answer any more', 'It was closed or has stopped, so nothing is being played. Start EightMax Workbench again, for example with its symbol on the desktop. You can close this window.'],
  many: ['Too many windows of the dashboard are open', 'Three can work at the same time. Close one that you do not need, and this window goes on by itself. '],
  closed: ['EightMax Workbench is closed', 'Nothing is being played any more. You can close this window.'],
}
function drawAway() {
  const away = AWAY[link], box = $('away')
  if (away) { put($('away-title'), away[0]); put($('away-text'), away[1] + (link === 'many' ? byEsc || 'The key Esc stops all play from here as well.' : '')); show($('away-again'), link === 'gone') }
  if (box.hidden === !!away) { show(box, !!away); $('app').querySelectorAll(':scope > :not(#away)').forEach((n) => { n.inert = !!away }); (away ? $('away-title') : $('t-' + page)).focus() }
}
$('away-again').addEventListener('click', () => { link = 'lost'; lostAt = Date.now(); render(); wake() })

// ---- drawing: at most once per frame, every part on its own, so that one odd value cannot stop the others

const odd = new Set()
function part(name, work) { try { work() } catch (e) { const text = name + ': ' + e.message; if (!odd.has(text)) { odd.add(text); console.warn('Could not show ' + text) } } }
function render() {
  planned = false
  const s = obj(state)
  part('away', drawAway); part('buttons', () => drawButtons(s)); part('messages', () => { if (state || own.size || link === 'lost') drawNotes(s) })
  attr(document.documentElement, 'data-link', link)
  if (!state) return
  part('keys', drawKeys); part('strip', () => drawStrip(s)); part('play', () => play.update(s)); part('study', () => pages.study.update(s)); part('repair', () => pages.repair.update(s))
  if (!['play', 'study', 'repair'].includes(page)) part(page, () => pages[page].update(s, obj(s.settings).showCards !== false))
  const count = pages.repair.problems(s); put($('repair-count'), count || ''); show($('repair-count'), count > 0); attr($('repair-count'), 'title', count ? count + ' to look at' : null)
  const session = obj(s.session), title = (link !== 'on' ? 'No connection - ' : testing(s) ? testing(s) + ' - ' : session.text ? str(session.text) + ' - ' : '') + 'EightMax Workbench'
  if (document.title !== title) document.title = title
  if (session.state !== said) { if (said) put($('spoken'), str(session.text) + '. ' + (obj(session.reason).text || '')); said = session.state }
}
function schedule() {
  if (planned) return
  planned = true
  if (document.hidden) setTimeout(render, 500); else requestAnimationFrame(render)
}

// ---- the connection: one long answer with a line for every new state

let wake = () => {}, current = null
const rest = (time) => new Promise((done) => { const timer = setTimeout(done, time); wake = () => { clearTimeout(timer); done() } })

async function listen() {
  const stop = new AbortController(); current = stop
  let heard = Infinity
  const full = () => { link = 'many'; lostAt = Date.now(); schedule() }, watch = setInterval(() => { if (Date.now() - heard > SILENCE) stop.abort() }, 1000), late = setTimeout(full, CROWDED)
  try { await placed(STATE, stream, stop.signal) } catch { /* the loop below connects again */ } finally { clearInterval(watch); clearTimeout(late); stop.abort() }
  async function stream() {
    clearTimeout(late); heard = Date.now(); if (link === 'many') { link = 'lost'; lostAt = heard }
    const res = await fetch('/api/stream', { headers: authorized(), cache: 'no-store', signal: stop.signal })
    if (res.status === 401 || res.status === 403) { link = 'refused'; return }
    if (res.status === 429) full()      // the other windows belong to another browser
    if (!res.ok || !res.body) return
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
    let rest = ''
    for (;;) {
      const { value, done } = await reader.read()
      if (done) return
      heard = Date.now(); rest += value
      const lines = rest.split('\n'); rest = lines.pop()
      const last = lines.filter((l) => l.trim()).pop()        // older lines of the same moment are out of date already
      if (!last) continue
      let next; try { next = JSON.parse(last) } catch { continue }
      if (!next || typeof next !== 'object') continue
      state = next; if (link !== 'on') { link = 'on'; backAgain() }
      moveOn(next); schedule()
    }
  }
}

async function stayConnected() {
  for (let wait = 300; ;) {
    if (link === 'no-key' || link === 'closed' || link === 'refused') { schedule(); await rest(1e9); continue }
    const before = Date.now(); await listen()
    if (link === 'closed' || link === 'refused') continue
    if (link === 'on') { link = 'lost'; lostAt = Date.now(); wait = 300 } else if (link === 'opening' && !lostAt) lostAt = before
    if (link !== 'gone' && Date.now() - lostAt > GONE) link = 'gone'
    schedule(); await rest(link === 'gone' ? 4000 : wait); wait = Math.min(2000, wait * 1.6)
  }
}

// ---- start

$('mark').addEventListener('error', plainMark); if ($('mark').complete && !$('mark').naturalWidth) plainMark()
function plainMark() { show($('mark'), false); show($('mark-plain'), true) }
addEventListener('hashchange', () => { if (/^#[0-9a-f]{16,}$/i.test(location.hash) && takeToken()) { link = 'opening'; lostAt = 0; current?.abort(); wake() } })
addEventListener('pageshow', (e) => { if (e.persisted) { current?.abort(); wake() } })
// Browsers put quiet pages to sleep. A page that holds a lock stays awake, and a sleeping page would look like a closed one.
navigator.locks?.request('eightmax-workbench-dashboard', { mode: 'shared' }, () => new Promise(() => {})).catch(() => {})
if (!takeToken()) link = 'no-key'
goTo('play'); schedule(); stayConnected()
