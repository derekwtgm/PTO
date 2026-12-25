// The page "Play" before the start: all choices, what is wrong with them, saved settings and saved games.
import { $, DASH, obj, arr, num, str, el, icon, put, attr, show, able, keyed, whole, plural, listed, moment, asking, comma, get, post, settle, press } from './kit.js'

export const COUNTS = [1, 2, 4, 6, 8, 10]
const STACKS = [10, 25, 50, 100, 200], SEATS = 8, MOST_LEVELS = 30, FEW = 3
const SPEED = { relaxed: 'relaxed speed', normal: 'normal speed', fast: 'fast', max: 'top speed' }
export const KIND = { practice: 'practice hands', tournament: 'tournament', cash: 'cash game' }
const TOP = { top2: 'two', top3: 'three', top4: 'four' }
// The limits and the defaults are those of the app (service/config.js); a test compares them.
export const LIMITS = { practice: [2.1, 10000], tournament: [10, 1000], cash: [5, 1000] }
export const PRIZES = { winner: [100], top2: [65, 35], top3: [50, 30, 20], top4: [40, 30, 20, 10] }
export const FALLBACK = { tables: 4, mode: 'practice', seats: 8, stackBB: 25, stacks: null, speed: 'normal', ante: 'each', levelHands: 8, levels: null, blinds: 'fixed', prizes: null, payouts: 'winner', straddle: false, rake: 0, rakeCap: 0, refill: 'broke', you: false, solver: '5.40', seed: null }
/** The first levels of the ready-made plan: where an own plan begins. */
const PLAN = [[50, 100, 10], [75, 150, 15], [100, 200, 25], [150, 300, 40], [200, 400, 50]].map(([sb, bb, ante]) => ({ sb, bb, ante, hands: 8 }))

const large = (x) => x.toLocaleString('en-US')
/** "10 tables, practice hands, 8 players each, stacks of 25 BB" */
export function describe(config) {
  const c = { ...FALLBACK, ...obj(config) }, one = c.you || c.tables === 1, own = arr(c.stacks).filter((x) => num(x) !== null), from = Math.min(...own), to = Math.max(...own)
  const parts = [c.you ? '1 table with you in seat 1' : plural(c.tables, 'table'), KIND[c.mode] || DASH, whole(c.seats) + ' players' + (one ? '' : ' each')]
  parts.push((c.mode === 'cash' ? 'buy-in of ' : 'stacks of ') + (own.length ? large(from) + (to > from ? ' to ' + large(to) : '') : num(c.stackBB) === null ? DASH : large(c.stackBB)) + ' BB')
  if (c.mode === 'tournament') {
    const every = c.levelHands === FALLBACK.levelHands ? '' : ' every ' + plural(c.levelHands, 'hand')
    parts.push({ rising: 'rising blinds' + every, turbo: 'fast rising blinds' + every, own: 'own blind plan with ' + plural(arr(c.levels).length, 'level') }[c.blinds] || 'fixed blinds', TOP[c.payouts] ? 'prizes for the top ' + TOP[c.payouts] : c.payouts === 'own' ? 'own prizes for ' + plural(arr(c.prizes).length, 'place') : 'winner takes all')
  }
  if (c.mode === 'cash') parts.push(c.straddle && c.seats > 3 && 'with a straddle', c.rake > 0 && c.rake + '% rake' + (c.rakeCap > 0 ? ' up to ' + c.rakeCap + ' BB' : ''), c.refill === 'always' && 'filled up before every hand')
  parts.push(c.ante === 'none' ? 'no ante' : c.ante === 'big' && c.mode !== 'cash' && 'the big blind pays the ante', c.solver === '5.39' && 'the old way of deciding')
  return parts.filter(Boolean).join(', ')
}

// ---- what can be wrong

const between = (x, least, most) => typeof x === 'number' && x >= least && x <= most, wholeIn = (x, least, most) => Number.isInteger(x) && x >= least && x <= most
const from = (least, most) => 'from ' + large(least) + ' to ' + large(most)

/** One level of an own blind plan: { at: part of the level, text }. */
function wrongLevel(l, before, n, ante) {
  if (!wholeIn(l.bb, 2, 1e6)) return { at: 'bb', text: 'the big blind must be a whole number ' + from(2, 1e6) + '.' }
  if (!wholeIn(l.sb, 1, l.bb)) return { at: 'sb', text: 'the small blind must be a whole number from 1 up to the big blind.' }
  if (before && l.bb < before.bb) return { at: 'bb', text: 'the big blind must not be lower than in level ' + (n - 1) + '.' }
  if (before && l.sb < before.sb) return { at: 'sb', text: 'the small blind must not be lower than in level ' + (n - 1) + '.' }
  if (ante !== 'none' && !wholeIn(l.ante, 0, ante === 'big' ? l.bb : l.bb - 1)) return { at: 'ante', text: 'the ante must be a whole number, ' + (ante === 'big' ? 'at most as high as' : 'lower than') + ' the big blind.' }
  return wholeIn(l.hands, 1, 200) ? null : { at: 'hands', text: 'please enter 1 to 200 hands.' }
}
/** One mistake marks one field: a level is not compared with one that is wrong itself. */
function wrongPlan(c) {
  const found = []; let before = null
  arr(c.levels).forEach((l, i) => { const w = wrongLevel(l, before, i + 1, c.ante); before = w ? null : l; if (w) found.push({ at: 'level-' + (i + 1) + '-' + w.at, text: 'Level ' + (i + 1) + ': ' + w.text }) })
  return found
}

/** What own prizes are together, and what is missing. */
export function sumOf(prizes) {
  const sum = Math.round(prizes.reduce((a, x) => a + (num(x) || 0), 0) * 100) / 100, off = Math.round(Math.abs(100 - sum) * 100) / 100
  return { sum, text: 'Together ' + large(sum) + '%' + (off ? ', ' + large(off) + '% too ' + (sum > 100 ? 'much' : 'little') : '') }
}
function wrongPrizes(c) {
  const list = arr(c.prizes), at = list.findIndex((x) => !between(x, 0.01, 100)), up = list.findIndex((x, i) => i > 0 && x > list[i - 1])
  if (at >= 0) return [{ at: 'prize-' + (at + 1), text: 'Place ' + (at + 1) + ': please enter a number from 0.01 to 100.' }]
  if (up > 0) return [{ at: 'prize-' + (up + 1), text: 'Place ' + (up + 1) + ' must not get more than place ' + up + '.' }]
  return sumOf(list).sum === 100 ? [] : [{ at: 'prizes', text: 'All prizes together must be 100%.' }]
}

const inTournament = (c, k, ...values) => c.mode === 'tournament' && values.includes(c[k])
/** Parts that only some games use. A part that is not used cannot be wrong: it then goes back to its default. */
const PARTS = {
  tables: [(c) => !c.you, (c) => wholeIn(c.tables, 1, 10) ? [] : [{ at: 'tables-own', text: 'Please enter a whole number from 1 to 10.' }]],
  stackBB: [(c) => !c.stacks, (c) => between(c.stackBB, ...LIMITS[c.mode]) ? [] : [{ at: 'stack-own', text: 'Please enter a number ' + from(...LIMITS[c.mode]) + { practice: '.', tournament: ' for a tournament.', cash: ' for a cash game.' }[c.mode] }]],
  stacks: [() => true, (c) => arr(c.stacks).flatMap((x, i) => between(x, ...LIMITS[c.mode]) ? [] : [{ at: 'stack-' + (i + 1), text: 'Seat ' + (i + 1) + ': please enter a number ' + from(...LIMITS[c.mode]) + '.' }])],
  levelHands: [(c) => inTournament(c, 'blinds', 'rising', 'turbo'), (c) => wholeIn(c.levelHands, 1, 200) ? [] : [{ at: 'level-hands', text: 'Please enter a whole number from 1 to 200.' }]],
  levels: [(c) => inTournament(c, 'blinds', 'own'), wrongPlan],
  prizes: [(c) => inTournament(c, 'payouts', 'own'), wrongPrizes],
  rake: [(c) => c.mode === 'cash', (c) => between(c.rake, 0, 10) ? [] : [{ at: 'rake', text: 'Please enter 0 to 10 percent.' }]],
  rakeCap: [(c) => c.mode === 'cash', (c) => between(c.rakeCap, 0, 100) ? [] : [{ at: 'rake-cap', text: 'Please enter 0 to 100 BB for the most that is taken. 0 means no limit.' }]],
  seed: [() => true, (c) => c.seed === null || wholeIn(c.seed, 1, 2 ** 32 - 1) ? [] : [{ at: 'seed', text: 'Please enter a whole number ' + from(1, 2 ** 32 - 1) + ', or leave the field empty.' }]],
}
/** The choices as the app gets them, and what is wrong with them: [{ at: id of the field, text }]. Empty means that the app accepts them. */
export function checked(chosen) {
  const c = { ...chosen }, wrong = []
  for (const [part, [used, look]] of Object.entries(PARTS)) { const found = look(c); if (!found.length) continue; if (used(c)) wrong.push(...found); else c[part] = FALLBACK[part] }
  if (c.mode !== 'tournament' || wrong.length) return { config: c, wrong }
  if ((c.payouts === 'own' ? c.prizes : PRIZES[c.payouts]).length > c.seats) wrong.push({ at: 'prizes', text: 'There are more prizes than players. Choose fewer prizes or more players.' })
  if (c.blinds === 'own' && Math.max(...(c.stacks || [c.stackBB])) * c.levels[0].bb > 1e5) wrong.push({ at: 'level-1-bb', text: 'With these blinds a player would start with more than 100,000 chips. Choose lower blinds or a smaller stack.' })
  return { config: c, wrong }
}

/** The next level after this one: about half as much again, in round numbers. */
export function higher({ sb, bb, ante, hands }) {
  const next = bb * 1.5, step = Math.max(1, 10 ** Math.floor(Math.log10(next)) / 2), big = Math.min(1e6, Math.max(bb + 1, Math.round(next / step) * step))
  return { sb: Math.max(sb, Math.round(big * sb / bb)), bb: big, ante: Math.round(big * ante / bb), hands }
}

// ---- the panel

const radios = (name) => [...document.querySelectorAll('input[name="' + name + '"]')]
const chosen = (name) => { const r = radios(name).find((x) => x.checked); return r ? r.value : null }
export const choose = (name, value) => { for (const r of radios(name)) r.checked = r.value === String(value) }
/** What stands in a number field. For "1-3" the browser gives the same as for an empty field, but nobody meant to leave it empty. */
const typed = (field) => (field.validity.badInput ? 'no number' : field.value.trim())
/** The number in a field; instead: what an empty field means. */
const value = (field, instead = NaN) => { const t = typed(field); return t === '' ? instead : Number(t) }
/** Where a wrong entry is explained: the id of the field begins like this. */
const EXPLAINED = [['tables', 'tables-problem'], ['stack-own', 'stack-problem'], ['stack-', 'stacks-problem'], ['level-hands', 'hands-problem'], ['level', 'levels-problem'], ['prize', 'prizes-problem'], ['rake', 'rake-problem'], ['seed', 'seed-problem']]
const RULE = {
  ante: { each: 'Everybody pays 0.1 BB before the cards are dealt. When the blinds go up, the ante goes up too.', big: 'The big blind pays 1 BB for the whole table.', none: 'Only the two blinds are paid.' },
  cash: { each: 'Everybody pays 0.1 BB before the cards are dealt.', none: 'Only the two blinds are paid.' },
  blinds: { fixed: 'Small and big blind are 50/100 chips all the time.', rising: 'In chips: 50/100, 75/150, 100/200, 150/300 and so on.', turbo: 'In chips: 50/100, 100/200, 150/300, 250/500 and so on.', own: '' },
  refill: { broke: 'Everybody keeps the chips that are left until they are gone.', always: 'Who has less than the starting stack is filled up.' },
  solver: { '5.40': 'It follows what it has learned and works out which hands the others can hold.', '5.39': 'Only for comparison. It looks at one round of betting only and goes all-in far too often.' },
}

/** began(): play starts now. */
export function createSetup({ tell, goTo, online, began }) {
  let state = {}, edited = false, filled = false, list = null, asked = '', all = false, failed = false

  // ---- fields that are made here: one for every seat, every level, every prize

  const cell = (id, name, more) => { const field = el('input', { type: 'number', id, step: 'any', inputmode: 'decimal', ...more }); return { field, node: el('label', { class: 'cell' }, el('span', {}, name), field) } }
  const seats = Array.from({ length: SEATS }, (_, i) => cell('stack-' + (i + 1), 'Seat ' + (i + 1), { 'aria-describedby': 'stacks-problem' })); $('stacks').append(...seats.map((s) => s.node))
  const prizes = Array.from({ length: SEATS }, (_, i) => cell('prize-' + (i + 1), ['1st', '2nd', '3rd'][i] || i + 1 + 'th', { min: 0, max: 100, placeholder: '%', 'aria-describedby': 'prizes-sum prizes-problem' })); $('prizes').append(...prizes.map((p) => p.node))
  for (const f of [$('stack-own'), ...seats.map((x) => x.field)]) comma(f, () => true)
  for (const f of [$('rake'), $('rake-cap'), ...prizes.map((x) => x.field)]) comma(f)
  let places = 3
  const CELLS = { sb: 'small blind', bb: 'big blind', ante: 'ante', hands: 'hands' }, levels = []
  function addLevel(l) {
    const fields = Object.fromEntries(Object.keys(CELLS).map((k) => [k, el('input', { type: 'number', min: 0, step: 1, inputmode: 'numeric', value: l[k], 'aria-describedby': 'levels-problem' })])), number = el('th', { scope: 'row' })
    const away = el('button', { type: 'button', class: 'btn quiet', onclick: () => { const at = levels.indexOf(row); levels.splice(at, 1); row.node.remove(); changed(); (levels[at] || levels[at - 1]).away.focus() } }, icon('close')), row = { fields, number, away, node: el('tr', {}, number, ...Object.values(fields).map((f) => el('td', {}, f)), el('td', {}, away)) }
    levels.push(row); $('level-rows').append(row.node)
  }
  const planOf = () => levels.map(({ fields }) => Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, value(f)])))
  $('level-add').addEventListener('click', () => { const l = planOf().pop(); addLevel(wrongLevel(l, null, 1, chosen('ante')) ? l : higher(l)); changed() })
  $('prize-add').addEventListener('click', () => { places++; changed(); prizes[places - 1].field.focus() })
  $('prize-less').addEventListener('click', () => { prizes[--places].field.value = ''; changed() })

  // ---- reading, filling, checking

  function read() {
    const mode = chosen('mode') || 'practice', n = Number(chosen('seats')), ante = chosen(mode === 'cash' ? 'ante-cash' : 'ante')
    return checked({
      tables: value($('tables-own'), Number(chosen('tables'))), mode, seats: n, stackBB: value($('stack-own'), Number(chosen('stack'))), stacks: $('stacks-on').checked ? seats.slice(0, n).map((s) => value(s.field)) : null, speed: chosen('speed'), ante,
      levelHands: value($('level-hands')), levels: levels.length ? planOf().map((l) => ante === 'none' && !wholeIn(l.ante, 0, l.bb) ? { ...l, ante: 0 } : l) : null, blinds: chosen('blinds'), prizes: chosen('payouts') === 'own' || prizes.some((p) => typed(p.field)) ? prizes.slice(0, places).map((p) => value(p.field)) : null, payouts: chosen('payouts'),
      straddle: $('straddle').checked, rake: value($('rake'), 0), rakeCap: value($('rake-cap'), 0), refill: chosen('refill'), you: $('you').checked, solver: chosen('solver'), seed: value($('seed'), null),
    })
  }
  function fill(from) {
    const c = { ...FALLBACK, ...Object.fromEntries(Object.entries(obj(from)).filter(([k, v]) => k in FALLBACK && v !== null && v !== undefined)) }
    choose('tables', c.tables); $('tables-own').value = COUNTS.includes(c.tables) ? '' : c.tables
    choose('stack', c.stackBB); $('stack-own').value = STACKS.includes(c.stackBB) ? '' : c.stackBB
    for (const k of ['mode', 'seats', 'speed', 'ante', 'blinds', 'payouts', 'refill', 'solver']) choose(k, c[k])
    choose('ante-cash', c.ante === 'none' ? 'none' : 'each')
    for (const [id, k] of [['level-hands', 'levelHands'], ['rake', 'rake'], ['rake-cap', 'rakeCap'], ['seed', 'seed']]) $(id).value = c[k] ?? ''
    $('you').checked = c.you === true; $('straddle').checked = c.straddle === true; $('stacks-on').checked = !!c.stacks
    seats.forEach((s, i) => { s.field.value = arr(c.stacks)[i] ?? '' }); prizes.forEach((p, i) => { p.field.value = arr(c.prizes)[i] ?? '' }); places = arr(c.prizes).length || 3
    levels.splice(0).forEach((row) => row.node.remove()); for (const l of arr(c.levels)) addLevel(obj(l))
    edited = false; check(false)
  }

  /** Only what belongs to the chosen game takes room. What is needed for the first time is filled in sensibly. */
  function arrange(c) {
    const own = { stacks: !!c.stacks, levels: c.mode === 'tournament' && c.blinds === 'own', prizes: c.mode === 'tournament' && c.payouts === 'own' }, many = c.mode === 'tournament' && ['rising', 'turbo'].includes(c.blinds)
    for (const node of document.querySelectorAll('#setup [data-only]')) show(node, node.dataset.only.split(' ').includes(c.mode))
    for (const node of document.querySelectorAll('#setup [data-you]')) show(node, node.dataset.you === (c.you ? 'yes' : 'no'))
    show($('tables-line'), !c.you); show($('next-open'), !c.you && c.tables !== 1); show($('stack-same'), !own.stacks); show($('stack-each'), own.stacks); show($('stacks'), own.stacks); show($('hands-line'), many); show($('levels'), own.levels); show($('prizes'), own.prizes); show($('prizes-tools'), own.prizes); show($('straddle-hint'), c.seats < 4)
    seats.forEach((s, i) => show(s.node, i < c.seats)); prizes.forEach((p, i) => show(p.node, i < places)); able($('prize-add'), places < Math.min(SEATS, c.seats)); able($('prize-less'), places > 1); able($('level-add'), levels.length < MOST_LEVELS)
    levels.forEach(({ fields, number, away }, i) => { put(number, i + 1); attr(away, 'aria-label', 'Remove level ' + (i + 1)); show(away, levels.length > 1); for (const [k, f] of Object.entries(fields)) { f.id = 'level-' + (i + 1) + '-' + k; attr(f, 'aria-label', 'Level ' + (i + 1) + ', ' + CELLS[k]) } }); attr($('levels'), 'data-ante', c.ante)
    put($('stack-name'), c.mode === 'cash' ? 'Buy-in' : 'Starting stack'); put($('you-hint'), c.you ? 'One table. You have seat 1 and see only your own cards until a hand is over.' : 'Otherwise the solver plays every seat, and you watch.')
    put($('ante-hint'), own.levels && c.ante !== 'none' ? 'How much is paid stands in your plan below.' : RULE.ante[c.ante]); put($('ante-cash-hint'), RULE.cash[c.ante]); put($('blinds-hint'), RULE.blinds[c.blinds]); show($('blinds-hint'), !own.levels); put($('refill-hint'), RULE.refill[c.refill]); put($('solver-hint'), RULE.solver[c.solver])
    const first = own.levels && levels.length ? value(levels[0].fields.bb) : NaN; if (own.levels) put($('levels-hint'), (first > 0 && !c.stacks && c.stackBB > 0 ? 'Everything is in chips. ' + large(c.stackBB) + ' BB of level 1 are ' + large(Math.round(c.stackBB * first)) + ' chips. ' : 'Everything is in chips. ') + 'The last level stays until the end.')
    const ready = PRIZES[c.payouts]; put($('prizes-hint'), (ready ? ready.length > 1 ? 'They get ' + listed(ready) + '% of the prizes. ' : '' : 'In percent of all prizes. ') + 'These are points, no money.' + (c.payouts === 'winner' || (own.prizes && places < 2) ? '' : ' The solver then plays for prizes, not for chips.'))
    if (own.prizes) put($('prizes-sum'), sumOf(arr(c.prizes)).text)
  }
  /** Shows what would be started, and what is wrong with a number. */
  function check(loud = true) {
    const { config, wrong } = read(), waits = str(obj(state.session).waits), said = new Map()
    arrange(config)
    for (const w of loud ? wrong : []) { const id = EXPLAINED.find(([begins]) => w.at.startsWith(begins))[1]; if (!said.has(id)) said.set(id, w.text) }
    for (const [, id] of EXPLAINED) { put($(id), said.get(id)); show($(id), said.has(id)) }
    for (const field of $('setup').querySelectorAll('input[type=number]')) attr(field, 'aria-invalid', loud && wrong.some((w) => w.at === field.id) ? 'true' : null)
    put($('setup-what'), waits || (wrong.length ? 'Please correct the number marked above.' : describe(config) + ', ' + SPEED[config.speed] + (config.seed === null ? '.' : ', the cards of number ' + config.seed + '.')))
    return { config, wrong }
  }
  /** Something was chosen or typed. */
  function changed() {
    const has = (field) => typed(field) !== ''
    edited = true; $('profile').value = ''; put($('save-done'), '')
    if (chosen('blinds') === 'own' && !levels.length) PLAN.forEach(addLevel)
    if (chosen('payouts') === 'own' && !prizes.some((p) => has(p.field))) { const ready = PRIZES.top3.slice(0, Math.min(3, Number(chosen('seats')))); if (ready.length < 3) ready.splice(0, 2, ...PRIZES.top2); places = ready.length; ready.forEach((x, i) => { prizes[i].field.value = x }) }
    if ($('stacks-on').checked) { const all = value($('stack-own'), Number(chosen('stack'))); for (const s of seats.slice(0, Number(chosen('seats')))) if (!has(s.field) && all > 0 && !s.field.matches(':focus')) s.field.value = all }
    check()
  }
  $('setup').addEventListener('input', (e) => {
    const { id, name } = e.target
    if (id === 'profile' || id === 'save-name') return
    for (const [field, group, usual] of [[$('tables-own'), 'tables', FALLBACK.tables], [$('stack-own'), 'stack', FALLBACK.stackBB]]) {      // the field and the ready numbers beside it are one choice
      if (name === group) field.value = ''
      if (id === field.id) { if (typed(field) !== '') choose(group, null); else if (!chosen(group)) choose(group, usual) }
    }
    changed()
  })
  $('setup').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('input[type=number]')) { e.preventDefault(); $('setup-start').click() } })
  const more = $('more'); try { more.open = sessionStorage.getItem('more') === 'open' } catch { /* it then starts closed */ }
  more.addEventListener('toggle', () => { try { sessionStorage.setItem('more', more.open ? 'open' : '') } catch { /* it then starts closed */ } })

  /** The choices when they are all right. Otherwise the first wrong field gets the focus. */
  function ready() {
    const { config, wrong } = check()
    if (!wrong.length) return config
    const [{ at }] = wrong, field = $(at === 'prizes' ? chosen('payouts') === 'own' ? 'prize-1' : 'more' : at)
    if (more.contains(field)) more.open = true
    const to = field === more ? radios('payouts').find((r) => r.checked) : field; to.focus(); return null
  }
  /** Start from the big button or from the bar at the top: both use the set-up of this page. */
  function start(button) {
    tell(''); goTo('play')
    const config = ready(); if (!config) return Promise.resolve()
    began(); edited = false
    return press(button, () => settle(button, '/api/session/start', { config }), tell)
  }
  $('setup-start').addEventListener('click', () => start($('setup-start')))

  // ---- saved settings

  const profiles = () => arr(obj(state.settings).profiles).map(obj).filter((p) => str(p.name)), named = (name) => profiles().find((p) => p.name.toLowerCase() === name.trim().toLowerCase())
  const drop = asking('Delete', () => 'Delete "' + $('profile').value + '"?', (b) => press(b, async () => { await post('/api/profile/delete', { name: $('profile').value }); $('profile').value = ''; $('profile').focus() }, tell)); $('profile-drop').append(drop.node)
  $('profile').addEventListener('change', () => { tell(''); const p = named($('profile').value); if (p) { fill(p.config); $('profile').value = p.name } drawProfiles() })
  function drawProfiles() {
    const all = profiles(), box = $('profile'), { value } = box, names = all.map((p) => p.name).sort((a, b) => a.localeCompare(b)), key = names.join('\n')
    if (box.dataset.names !== key) { box.dataset.names = key; box.replaceChildren(el('option', { value: '' }, 'Choose one of ' + names.length), ...names.map((n) => el('option', { value: n }, n))); box.value = names.includes(value) ? value : '' }
    if (!all.length && $('profiles').contains(document.activeElement)) radios('mode').find((r) => r.checked)?.focus()      // the last one was deleted, and the list goes away
    show($('profiles'), all.length > 0); show(drop.node, box.value !== ''); drop.able(online())
  }
  function saveBox(open) { show($('save-box'), open); show($('save-ask'), !open); attr($('save-ask'), 'aria-expanded', String(open)); if (open) { put($('save-done'), ''); naming(false); $('save-name').select() } (open ? $('save-name') : $('save-ask')).focus() }
  function naming(loud) {
    const name = $('save-name').value.trim(), problem = name ? '' : 'Please enter a name, for example "My evening game".', known = named(name)
    put($('save-problem'), loud ? problem : ''); show($('save-problem'), loud && !!problem); attr($('save-name'), 'aria-invalid', loud && problem ? 'true' : null)
    put($('save-hint'), known ? '"' + known.name + '" exists already and will be replaced.' : 'You can then choose them again at the top of this page.')
    return problem ? null : name
  }
  $('save-ask').addEventListener('click', () => { if (ready()) saveBox(true) }); $('save-no').addEventListener('click', () => saveBox(false)); $('save-name').addEventListener('input', () => naming(false))
  $('save-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('save-yes').click() } })
  $('save-yes').addEventListener('click', () => {
    const name = naming(true), config = name && ready(); if (!name) $('save-name').focus()
    if (config) press($('save-yes'), async () => { await post('/api/profile/save', { name, config }); saveBox(false); put($('save-done'), 'Saved as "' + name + '".') }, (text) => { put($('save-problem'), text); show($('save-problem'), !!text) })
  })

  // ---- saved games

  async function loadGames() {
    try { list = arr((await get('/api/saves')).saves).map(obj); failed = false } catch { failed = true; asked = '' }
    drawGames()
  }
  function drawGames() {
    const few = all ? arr(list) : arr(list).slice(0, FEW)
    show($('games'), num(state.saves) > 0 && (failed || few.length > 0)); put($('games-problem'), failed ? 'The list of saved games could not be read. The app tries again by itself.' : ''); show($('games-problem'), failed)
    keyed($('games-list'), few, (g) => g.id, (g) => {
      const name = el('b'), about = el('p', { class: 'hint' }), go = el('button', { type: 'button', class: 'btn', 'data-busy': 'Continuing', onclick: () => { began(); press(go, () => settle(go, '/api/save/continue', { id: g.id }), tell) } }, el('span', { class: 'say' }, 'Continue'))
      const away = asking('Delete', () => 'Delete this game?', (b) => press(b, async () => { await post('/api/save/delete', { id: g.id }); list = arr(list).filter((x) => x.id !== g.id); drawGames(); ($('games-list').querySelector('button') || $('setup-start')).focus() }, tell))
      return { node: el('li', {}, el('div', {}, name, about), el('div', { class: 'row' }, go, away.node)), name, about, go, away }
    }, (v, g) => {      // for a game that cannot be continued the app tells the reason instead of what it is
      const kind = g.mode === 'cash' ? 'Cash game' : 'Tournament', told = str(g.text), fine = told.startsWith(kind + ', '), about = fine ? told.slice(kind.length + 2) : told
      put(v.name, kind + ', ' + moment(g.savedAt)); put(v.about, about); show(v.go, fine); attr(v.go, 'aria-label', 'Continue: ' + v.name.textContent + ', ' + about); able(v.go, online() && obj(obj(state.session).can).start === true); v.away.able(online()); v.away.name('Delete: ' + v.name.textContent)
    })
    put($('games-all'), all ? 'Show only the newest' : 'Show all ' + arr(list).length); show($('games-more'), arr(list).length > FEW)
  }
  $('games-all').addEventListener('click', () => { all = !all; drawGames() })

  return {
    start,
    /** The Esc key closes an open question first. */
    close() { if ($('setup').hidden) return false; if (!$('save-box').hidden) { saveBox(false); return true } return [...$('setup').querySelectorAll('.asking')].some((q) => q.checkVisibility() && (q.dispatchEvent(new Event('keep')), true)) },
    update(next, visible) {
      state = next; const s = obj(state.session)
      if (!filled && state.settings) { fill(obj(state.settings).last); filled = true }
      if (!visible) return
      able($('setup-start'), online() && obj(s.can).start === true); able($('save-yes'), online()); drawProfiles()
      const now = [state.saves, s.id, s.state].join(); if (now !== asked) { asked = now; if (num(state.saves) > 0) loadGames() } drawGames(); check(edited)
    },
  }
}
