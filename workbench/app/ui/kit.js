// Helpers for every part of the page: elements, numbers in words, cards, requests to the app.
// Everything that comes from the app enters the page as text or as a checked number, never as markup.

export const DASH = '–'
const SVG = 'http://www.w3.org/2000/svg'

// ---- reading data that may be missing or of the wrong kind

export const obj = (x) => (x !== null && typeof x === 'object' && !Array.isArray(x) ? x : {})
export const arr = (x) => (Array.isArray(x) ? x : [])
export const num = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null)
export const str = (x, instead = '') => (typeof x === 'string' && x !== '' ? x : typeof x === 'number' ? String(x) : instead)

// ---- elements

export const $ = (id) => document.getElementById(id)

/** el('p', {class: 'note', onclick: fn}, 'text', child, …) */
export function el(tag, props, ...children) {
  const node = document.createElement(tag)
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue
    if (k === 'class') node.className = v
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v)
    else node.setAttribute(k, v === true ? '' : v)
  }
  node.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false))
  return node
}

export function svg(tag, attrs, ...children) {
  const node = document.createElementNS(SVG, tag)
  for (const [k, v] of Object.entries(attrs || {})) if (v !== null && v !== undefined) node.setAttribute(k, v)
  node.append(...children)
  return node
}

/** A button with words on it, and a field with its name. */
export const button = (words, run, more = {}) => el('button', { type: 'button', class: 'btn', onclick: run, ...more }, el('span', { class: 'say' }, words)), field = (label, node) => el('label', { class: 'one' }, el('span', {}, label), node)
/** A drawing from the list at the top of index.html. Always next to words, so it is hidden from screen readers. */
export const icon = (name, extra = '') => svg('svg', { class: ('icon ' + extra).trim(), 'aria-hidden': 'true' }, svg('use', { href: '#i-' + name }))
export function setIcon(node, name) { const use = node.firstChild; if (use.getAttribute('href') !== '#i-' + name) use.setAttribute('href', '#i-' + name) }

// Ten tables with five states a second: nothing is written that is already there.
export function put(node, value) { const text = value === null || value === undefined ? '' : String(value); if (node.textContent !== text) node.textContent = text }
export function attr(node, name, value) {
  if (value === null || value === undefined || value === false) { if (node.hasAttribute(name)) node.removeAttribute(name) } else { const text = value === true ? '' : String(value); if (node.getAttribute(name) !== text) node.setAttribute(name, text) }
}
export function show(node, yes) { if (node.hidden === !!yes) node.hidden = !yes }
export function able(node, yes) { if (node.disabled === !!yes) node.disabled = !yes }
/** The size of a letter: 1rem */
export const letter = () => parseFloat(getComputedStyle(document.documentElement).fontSize)
/** Only in a low or narrow window the page itself scrolls; then the bar stays at the top, and what is opened begins right below it. */
export const intoView = (node) => { if (getComputedStyle(document.querySelector('.bar')).position === 'sticky') node.scrollIntoView({ block: 'start' }) }

/** Keeps the children of a node in step with a list, reusing the elements of unchanged keys. */
export function keyed(parent, items, keyOf, create, update) {
  const known = parent.known ||= new Map(), seen = new Set()
  let at = parent.firstChild
  for (const item of items) {
    const key = keyOf(item)
    if (seen.has(key)) continue
    seen.add(key)
    let view = known.get(key)
    if (!view) known.set(key, view = create(item))
    update?.(view, item)
    if (view.node === at) at = at.nextSibling; else parent.insertBefore(view.node, at)
  }
  for (const [key, view] of known) if (!seen.has(key)) { view.node.remove(); known.delete(key) }
  return known
}

/** Buttons in a row of which one is chosen, made of radio buttons: [[value, words], …] */
export const segment = (name, items, chosen, label) => el('fieldset', { class: 'opt inline', 'aria-label': label }, el('div', { class: 'seg' }, items.map(([value, words]) => el('label', {}, el('input', { type: 'radio', name, value, checked: value === chosen }), el('span', {}, words)))))

/**
 * A long list is one stop for the Tab key, and the arrow keys go through it. entry, control: selectors; an entry can hold several controls from left
 * to right, Tab comes to the last of them. here(entry): the one where Tab comes in first. Returns mark(), to be called when the list has changed.
 */
export function walkable(list, entry, control = '', here = () => false) {
  const all = () => [...list.querySelectorAll(entry)], inside = (one) => (control ? [...one.querySelectorAll(control)] : [one]), within = (n, most) => Math.max(0, Math.min(n, most))
  function mark() {
    const entries = all(), now = document.activeElement, stop = entries.find((x) => x.contains(now)) || entries.find(here) || entries[0]
    for (const x of entries) { const parts = inside(x), at = x === stop ? (parts.includes(now) ? parts.indexOf(now) : parts.length - 1) : -1; parts.forEach((c, i) => attr(c, 'tabindex', i === at ? null : '-1')) }
  }
  list.addEventListener('focusin', mark)
  list.addEventListener('keydown', (e) => {
    const entries = all(), row = entries.findIndex((x) => x.contains(e.target)); if (row < 0 || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return
    const parts = inside(entries[row]), at = parts.indexOf(e.target), to = { ArrowDown: [row + 1, at], ArrowUp: [row - 1, at], Home: [0, at], End: [entries.length - 1, at], ...(parts.length > 1 ? { ArrowLeft: [row, at - 1], ArrowRight: [row, at + 1] } : {}) }[e.key]
    if (at < 0 || !to) return
    e.preventDefault(); const next = inside(entries[within(to[0], entries.length - 1)]); next[within(to[1], next.length - 1)].focus()
  })
  return mark
}

// ---- numbers and words

const WHOLE = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }), ONE = new Intl.NumberFormat('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }), TWO = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const or = (x, format) => { const n = num(x); return n === null ? DASH : format(n) }

const NBSP = '\u00a0'      // a number never stands on another line than its unit
export const whole = (x) => or(x, (n) => WHOLE.format(n))
export const ms = (x) => or(x, (n) => WHOLE.format(n) + NBSP + 'ms')
export const percent = (x) => or(x, (n) => WHOLE.format(n) + '%')
/** Chips in big blinds, one decimal (2.65 is 2.7); from 1,000 big blinds on without decimals. */
export function bb(chips, bigBlind) { const c = num(chips), b = num(bigBlind); if (c === null || !b) return DASH; const x = c / b; return (Math.abs(x) >= 999.95 ? WHOLE : ONE).format(x) }
export const BB = NBSP + 'BB'
/** A value with its sign: +1.52, 0.00, −0.40 */
export function signed(x) { const n = num(x); if (n === null) return DASH; const text = two(Math.abs(n)); return text === '0.00' ? text : (n > 0 ? '+' : '−') + text }
export const two = (x) => or(x, (n) => TWO.format(Number(n.toFixed(2))))
/** What somebody has won or lost, in chips: "+3.5 BB", "−1.0 BB", "0.0 BB" */
export const gain = (chips, bigBlind) => or(chips, (n) => { const size = bb(Math.abs(n), bigBlind); return (size === '0.0' ? '' : n > 0 ? '+' : '−') + size + BB })
export const plural = (n, word) => whole(n) + ' ' + word + (n === 1 ? '' : 's')
/** "1st", "2nd", "3rd", "4th" */
export const nth = (n) => ['1st', '2nd', '3rd'][n - 1] || n + 'th'
export function gigabytes(mb) { const n = num(mb); return n === null ? DASH : n >= 1024 ? ONE.format(n / 1024) + NBSP + 'GB' : WHOLE.format(n) + NBSP + 'MB' }
export function duration(x) {
  const n = num(x); if (n === null) return DASH
  const s = Math.max(0, Math.floor(n / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60
  return h ? h + ' h' + (m ? ' ' + m + ' min' : '') : m ? m + ' min' + (s % 60 ? ' ' + s % 60 + ' s' : '') : s + ' s'
}
export function clock(x) { const n = num(x); return n === null ? DASH : new Date(n).toLocaleTimeString('en-GB', { hour12: false }) }
/** "today, 18:20", "yesterday, 09:05", "21 December, 18:20" */
export function moment(x) {
  const n = num(x); if (n === null) return DASH
  const day = (t) => new Date(t).setHours(0, 0, 0, 0), days = Math.round((day(Date.now()) - day(n)) / 864e5), year = new Date(n).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }
  return (days === 0 ? 'today' : days === 1 ? 'yesterday' : new Date(n).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...year })) + ', ' + new Date(n).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
}
/** "1, 3 and 7" */
export const listed = (items) => items.length < 2 ? items.join('') : items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1]

export const STREET = { preflop: 'before the flop', flop: 'on the flop', turn: 'on the turn', river: 'on the river' }
export const POSITION = {
  UTG: 'under the gun, acts first before the flop', 'UTG+1': 'one seat after under the gun', MP: 'middle position', HJ: 'hijack, two seats before the dealer button', CO: 'cutoff, one seat before the dealer button',
  BTN: 'dealer button, acts last after the flop', SB: 'small blind', BB: 'big blind', 'BTN/SB': 'dealer button and small blind, two players left',
}

/** The table and the solver know only "raise". In words it is a bet when nobody has bet yet after the flop: the player could also have checked. */
export const unbet = (decision) => obj(decision).street !== 'preflop' && arr(obj(decision).choices).some((c) => obj(c).type === 'check')
/** What a player did, in the words the app uses everywhere. bigBlind in chips. */
export function said(action, bigBlind, bet = unbet(action)) {
  const a = obj(action), value = (x) => bb(x, bigBlind) + BB
  switch (a.type) {
    case 'fold': return 'folds'
    case 'check': return 'checks'
    case 'call': return a.allIn ? 'calls all-in with ' + value(a.paid) : 'calls ' + value(a.paid)
    case 'raise': return (a.allIn ? 'goes all-in to ' : bet ? 'bets ' : 'raises to ') + value(a.amount)
    default: return str(a.type, 'acts')
  }
}
/** The same for the user, after "You": "raise to 2.5 BB", "go all-in to 25.0 BB" */
export const saidYou = (action, bigBlind, bet = unbet(action)) => said(action, bigBlind, bet).replace(/^(goes|raises|bets|calls|folds|checks|acts)/, (word) => (word === 'goes' ? 'go' : word.slice(0, -1)))
/** A choice the solver looked at: "Fold", "Call", "Raise to 2.5", "Bet 3.0", "All-in 25.0". among: the choices beside it. Where another size looks the same with one decimal, both have two. */
export function choiceName(choice, bigBlind, allIn, bet, among = []) {
  const c = obj(choice), size = bb(c.amount, bigBlind)
  if (c.type === 'raise') return (allIn ? 'All-in ' : bet ? 'Bet ' : 'Raise to ') + (among.some((x) => x.type === 'raise' && x.amount !== c.amount && bb(x.amount, bigBlind) === size) ? two(c.amount / bigBlind) : size)
  return { fold: 'Fold', check: 'Check', call: 'Call' }[c.type] || str(c.type, DASH)
}
/** Which of the four action colours: fold, call (also check), small (a smaller raise), raise (the largest one). */
export function colourOf(action, choices) {
  const a = obj(action)
  if (a.type === 'fold') return 'fold'
  if (a.type !== 'raise') return 'call'
  const top = Math.max(...arr(choices).filter((c) => obj(c).type === 'raise').map((c) => num(c.amount) ?? 0), 0)
  return a.allIn || !top || a.amount >= top ? 'raise' : 'small'
}

// ---- cards: 0..51 = rank x 4 + suit, ranks 2..A, suits c d h s

const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'], SUITS = 'cdhs'
const RANK_WORDS = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'jack', 'queen', 'king', 'ace'], SUIT_WORDS = ['clubs', 'diamonds', 'hearts', 'spades']
const isCard = (c) => Number.isInteger(c) && c >= 0 && c < 52
export const cardWords = (c) => isCard(c) ? RANK_WORDS[c >> 2] + ' of ' + SUIT_WORDS[c & 3] : 'hidden card'
export const handWords = (cards) => arr(cards).filter(isCard).map(cardWords).join(', ')

/** One playing card. set(card, face): face 'light' = the solver may see it, 'dark' = shown only to you, 'back' = hidden, 'slot' = not dealt. */
export class Card {
  constructor(face = 'slot') {
    this.rank = el('b'); this.suit = icon('c'); this.node = el('span', { class: 'card', 'data-face': 'slot', 'aria-hidden': 'true' }, this.rank, this.suit)
    this.card = null; this.face = null; this.set(null, face)
  }
  set(card, face) {
    if (!isCard(card) && face !== 'back') { card = null; face = 'slot' }
    if (card === this.card && face === this.face) return
    this.card = card; this.face = face
    const open = face === 'light' || face === 'dark'
    this.node.dataset.face = face
    if (open) { this.node.dataset.suit = SUITS[card & 3]; put(this.rank, RANKS[card >> 2]); setIcon(this.suit, SUITS[card & 3]) } else { delete this.node.dataset.suit; put(this.rank, '') }
  }
}
/** Cards inside a line of text, with their names for screen readers. */
export function cardLine(cards, face = 'dark') {
  const list = arr(cards).filter(isCard)
  return el('span', { class: 'cards' }, list.map((c) => { const view = new Card(); view.set(c, face); return view.node }), el('span', { class: 'sr' }, handWords(list) || 'no cards'))
}

// ---- requests to the app

let token = ''
/** The key for the app comes in the address after "#". It is kept for this window only and removed from the address bar at once. */
export function takeToken() {
  const found = /^#([0-9a-f]{16,128})$/i.exec(location.hash)
  try { if (found) sessionStorage.setItem('token', found[1]) } catch { /* the window then works until it is reloaded */ }
  if (found) token = found[1]; else if (!token) try { token = sessionStorage.getItem('token') || '' } catch { token = '' }
  if (location.hash) history.replaceState(null, '', location.pathname)
  return token !== ''
}
export const authorized = () => ({ Authorization: 'Bearer ' + token })

/** A problem the user should read: message says what happened and what to do. */
export class AppError extends Error { constructor(code, message) { super(message); this.code = code } }
export const NO_ANSWER = 'The app did not answer. Please try again in a moment.', told = (e) => { if (e instanceof AppError) return e.message; console.error(e); return 'Something went wrong in this window. Please press F5 and try again.' }

// A browser opens at most six connections to one address, for all of its windows together. Every window keeps one for the state, and an answer about a hand can take half a minute.
// So all windows share five places. Long questions never take the last one, and what stops or steers play needs none: the sixth connection is always free for it.
export const STATE = ['d', 'e', 'c']      // a third window takes one of the places of the questions
const LONG = ['a', 'b'], QUICK = ['c', ...LONG], AT_ONCE = /^\/api\/(session\/|exit)|\/(act|hold|release|continue|cancel|stop|disconnect)$/
/** Runs work() as soon as one of the places is free, and keeps the place until it is done. */
export const placed = (places, work, signal) => new Promise((done, fail) => {
  const found = new AbortController(), go = () => { if (found.signal.aborted) return; found.abort(); const run = work(); done(run); return run.catch(() => {}) }, end = () => { found.abort(); fail(signal.reason) }
  if (signal?.aborted) return end(); signal?.addEventListener('abort', end); if (!navigator.locks) return go()
  for (const p of places) navigator.locks.request('eightmax-workbench-' + p, { signal: found.signal }, go).catch(go)
})
/** Where only the newest question counts: every call ends the question before, and the app stops calculating for it. */
export const newest = () => { let stop; return () => { stop?.abort(); return (stop = new AbortController()).signal } }

async function ask(method, path, body, wait, signal) {
  const run = async () => {
    const stop = new AbortController(), end = () => stop.abort(), timer = setTimeout(end, wait); signal?.addEventListener('abort', end)
    try {
      const res = await fetch(path, { method, cache: 'no-store', signal: stop.signal, headers: method === 'POST' ? { ...authorized(), 'Content-Type': 'application/json' } : authorized(), body: method === 'POST' ? JSON.stringify(body || {}) : undefined })
      if (res.ok) return { res, data: /json/.test(res.headers.get('Content-Type') || '') && !res.headers.get('Content-Disposition') ? await res.json() : await res.blob() }
      const problem = obj(await res.json().catch(() => null))
      throw new AppError(str(problem.code, 'http-' + res.status), str(problem.message, res.status === 404 ? 'This version of the app cannot do that yet.' : 'The app could not do that. Please try again.'))
    } finally { clearTimeout(timer) }
  }
  try { const got = await (AT_ONCE.test(path) ? run() : placed(wait > 15000 ? LONG : QUICK, run, signal)); signal?.throwIfAborted(); return got } catch (e) { throw signal?.aborted ? new AppError('replaced', '') : e instanceof AppError ? e : new AppError('no-answer', NO_ANSWER) }
}
function agreed(data) { if (obj(data).ok === false) throw new AppError(str(data.code, 'no'), str(data.message, 'The app could not do that. Please try again.')); return data }
export const get = async (path, wait = 10000, signal) => agreed((await ask('GET', path, null, wait, signal)).data)
export const post = async (path, body, wait = 15000, signal) => agreed((await ask('POST', path, body, wait, signal)).data)
/** post() for a button that is gone or switched off afterwards. The app answers first, and the new state follows up to 200 ms later: until the page shows it, the button stays busy, because a second press would only be refused. */
export async function settle(button, path, body) { await post(path, body); for (let i = 0; i < 40 && button.checkVisibility() && !button.disabled; i++) await new Promise((r) => setTimeout(r, 25)) }

/** An English browser drops a comma without a word, and 7,5 would become 75. Here it stands for the point; three digits behind it are thousands in a field that takes so many. */
export function comma(field, thousands = () => false) {
  let typed = false
  field.addEventListener('beforeinput', (e) => { if (e.data === ',' && document.execCommand('insertText', false, '.')) { typed = true; e.preventDefault() } })
  field.addEventListener('input', () => { if (typed && thousands() && /^\d+\.\d{3}$/.test(field.value)) { typed = false; field.value = field.value.replace('.', '') } })
}

/** Saves a file of the app. The address needs the key, so a plain link would not do. wait: how long the whole file may take. */
export async function save(path, name, wait = 60000) {
  const { res, data } = await ask('GET', path, null, wait)
  const named = /filename="?([^";]+)"?/.exec(res.headers.get('Content-Disposition') || '')
  const file = data instanceof Blob ? data : new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), url = URL.createObjectURL(file)
  const link = el('a', { href: url, download: named ? named[1] : name }); document.body.append(link); link.click(); link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
  return link.download
}

/** Runs a request from a button: the button answers at once, cannot be pressed twice, and a problem is told in plain words. tell('') takes back what was told before. */
export async function press(button, work, tell) {
  if (button.hasAttribute('aria-busy')) return undefined
  button.setAttribute('aria-busy', 'true'); tell('')
  try { return await work() } catch (e) { if (e.code !== 'replaced') tell(told(e)); return undefined } finally { button.removeAttribute('aria-busy') }
}

/** A button for something that cannot be taken back. It asks once: in its place stand the question, the same word again and "Keep". run gets the pressed button. */
export function asking(word, question, run) {
  const first = el('button', { type: 'button', class: 'btn quiet', onclick: () => turn(true) }, word), text = el('span'), say = el('span', { class: 'say' }, word), yes = el('button', { type: 'button', class: 'btn', 'data-busy': 'Deleting', onclick: async () => { await run(yes); turn(false) } }, say), no = el('button', { type: 'button', class: 'btn', onclick: () => turn(false) }, 'Keep')
  const box = el('span', { class: 'asking', role: 'group', hidden: true, onkeep: () => turn(false) }, text, yes, no), node = el('span', {}, first, box)
  function turn(open) { const had = box.contains(document.activeElement) || document.activeElement === first; if (open) { put(text, question()); attr(box, 'aria-label', question()) } show(first, !open); show(box, open); if (had) (open ? no : first).focus() }
  return { node, able: (can) => { able(first, can); able(yes, can) }, name: (text) => attr(first, 'aria-label', text) }
}
/** Esc: a question goes, and nothing happens. Was there one? */
export const dismiss = (node) => { const question = node.querySelector('.asking:not([hidden])'); question?.dispatchEvent(new Event('keep')); return !!question }
