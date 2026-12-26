// The page "Play" before the start: all choices, what is wrong with them, saved settings and saved games.
import { $, DASH, obj, arr, num, str, el, icon, put, attr, show, able, keyed, whole, plural, listed, moment, asking, comma, get, post, settle, press } from './kit.js'
import { SOLVERS, OPPONENTS, NEWEST, adjusts, besides } from './opponents.js'

export const COUNTS = [1, 2, 4, 6, 8, 10]
const STACKS = [10, 25, 50, 100, 200], SEATS = 8, MOST_LEVELS = 30, MOST_PLACES = 20, MOST_GROUPS = 10, FEW = 3
const SPEED = { relaxed: 'relaxed speed', normal: 'normal speed', fast: 'fast', max: 'top speed' }
export const KIND = { practice: 'practice hands', tournament: 'tournament', cash: 'cash game' }
const TOP = { top2: 'two', top3: 'three', top4: 'four' }
// The limits and the defaults are those of the app (service/config.js); a test compares them.
export const LIMITS = { practice: [2.1, 10000], tournament: [10, 1000], cash: [5, 1000] }
export const PRIZES = { winner: [100], top2: [65, 35], top3: [50, 30, 20], top4: [40, 30, 20, 10] }
export const FALLBACK = { tables: 4, mode: 'practice', seats: 8, stackBB: 25, stacks: null, speed: 'normal', ante: 'each', levelHands: 8, levels: null, blinds: 'fixed', prizes: null, payouts: 'winner', straddle: false, rake: 0, rakeCap: 0, refill: 'broke', you: false, solver: NEWEST, adapt: 'normal', adaptZ: 1.5, adaptLeast: 12, players: null, stage: null, seed: null }
/** The first levels of the ready-made plan: where an own plan begins. */
const PLAN = [[50, 100, 10], [75, 150, 15], [100, 200, 25], [150, 300, 40], [200, 400, 50]].map(([sb, bb, ante]) => ({ sb, bb, ante, hands: 8 }))

const large = (x) => x.toLocaleString('en-US'), cut = (x) => Math.round(x * 100) / 100

// Practice hands as at a stage of a larger tournament. The prizes are those of fifteen places; at the final table the first ones of them can still be won.
const PLACES = [28, 17, 12, 9, 7, 5.5, 4.5, 3.5, 2.5, 2.5, 2, 2, 1.5, 1.5, 1.5], LEFT = { near: 20, bubble: 16, satellite: 12 }, SHORT = [40, 9, 55, 14, 6, 30, 20, 4]
export const STAGES = { near: 'near the prizes', bubble: 'one before the prizes', final: 'at the final table', short: 'at the final table with short stacks', satellite: 'in a satellite', own: 'at your own stage of a tournament' }
/** The numbers of a ready-made stage. At other tables sit as many players as are missing here, with the average stack of this table. */
export function stageOf(kind, { seats, stackBB, stacks }) {
  const average = arr(stacks).length ? arr(stacks).reduce((a, x) => a + x, 0) / stacks.length : stackBB, others = LEFT[kind] ? [{ players: LEFT[kind] - seats, stackBB: average >= 0.1 && average <= 10000 ? cut(average) : FALLBACK.stackBB }] : []
  return { prizes: kind === 'satellite' ? new Array(5).fill(20) : LEFT[kind] ? PLACES.slice() : PLACES.slice(0, seats), others }
}
/** Which stage the settings describe: none, a ready-made one or own numbers. */
export function stageIn(config) {
  const c = { ...FALLBACK, ...obj(config) }, same = (kind) => { const x = stageOf(kind, c); return JSON.stringify([x.prizes, x.others]) === JSON.stringify([obj(c.stage).prizes, arr(obj(c.stage).others)]) }
  if (!c.stage) return 'none'
  return same('final') ? JSON.stringify(c.stacks) === JSON.stringify(SHORT.slice(0, c.seats)) ? 'short' : 'final' : Object.keys(LEFT).find(same) || 'own'
}

// The study library plays for prizes too: in a chart, in a scenario, and in a hand that came from a text.
/** What a chart can be played for: a stage of a larger tournament as above, the usual prizes of one table, or own numbers. "" stands for chips only. */
export const GOALS = [['', 'None, only chips count'], { group: 'A larger tournament', items: [['near', 'Near the prizes'], ['bubble', 'One before the prizes (bubble)'], ['final', 'Final table'], ['satellite', 'Satellite, all prizes the same']] },
  { group: 'A tournament of one table', items: Object.entries(TOP).map(([k, n]) => [k, 'Prizes for the top ' + n]) }, ['own', 'Own numbers']]
/** Prizes and players at other tables as a user writes them; the app reads them the same way (service/library/spot.js). */
export const prizeText = (list) => arr(list).join(', '), groupText = (list) => arr(list).map((g) => g.players + ' x ' + g.stackBB).join(', ')
/** The numbers behind such a goal, as these texts. */
export const goalText = (goal, seats, stackBB) => { const x = PRIZES[goal] ? { prizes: PRIZES[goal] } : stageOf(goal, { seats, stackBB }); return { prizes: prizeText(x.prizes), others: groupText(x.others) } }
/** Which goal these texts describe. */
export const goalIn = ({ prizes, others }, seats, stackBB) => (!prizes ? '' : GOALS.flatMap((g) => g.items || []).map(([k]) => k).find((k) => { const x = goalText(k, seats, stackBB); return x.prizes === prizes && x.others === others }) || 'own')
export const goalWords = (goal, seats) => (!goal ? 'Every chip is worth the same, as if the winner took everything.' : PRIZES[goal] ? 'They get ' + listed(PRIZES[goal]) + '% of the prizes. Nobody plays at another table.' : stageWords(goal, seats))
/** What is played for, in words. brief: as a sentence of its own, in which many prizes are only counted. */
export const prizeWords = ({ prizes, others }, brief = false) => (brief && prizes.length > 8 ? prizes.length + ' prizes from ' + prizes[0] + '% to ' + prizes.at(-1) + '%' : (brief ? 'Prizes: ' : '') + listed(prizes.map((x) => x + '%'))) + (arr(others).length ? '. At other tables: ' + listed(others.map((g) => plural(g.players, 'player') + ' with ' + g.stackBB + ' BB')) : '')
/** The fields for own numbers. id: how the names of the fields begin. */
export function prizeFields(id) {
  const input = (name, more) => el('input', { type: 'text', id: id + name, autocomplete: 'off', maxlength: '2000', 'aria-describedby': id + '-how', ...more }), field = (label, node) => el('label', { class: 'one' }, el('span', {}, label), node), prizes = input('-prizes', { placeholder: '50, 30, 20' }), others = input('-others', { placeholder: '12 x 25' })
  return { prizes, others, node: el('div', { class: 'own-prizes' }, field('Prizes in percent, the first one first', prizes), field('Players at other tables', others), el('p', { class: 'hint', id: id + '-how' }, '12 x 25 means 12 players with 25 BB each. Leave it empty when nobody plays at another table.')) }
}
/** "10 tables, practice hands, 8 players each, stacks of 25 BB" */
export function describe(config) {
  const c = { ...FALLBACK, ...obj(config) }, one = c.you || c.tables === 1, own = arr(c.stacks).filter((x) => num(x) !== null), from = Math.min(...own), to = Math.max(...own), others = besides(c), used = c.you || !c.players || arr(c.players).includes('solver')
  const parts = [c.you ? '1 table with you in seat 1' : plural(c.tables, 'table'), KIND[c.mode] || DASH, whole(c.seats) + ' players' + (one ? '' : ' each') + (others.length ? ' (' + listed(others) + ')' : '')]
  parts.push((c.mode === 'cash' ? 'buy-in of ' : 'stacks of ') + (own.length ? large(from) + (to > from ? ' to ' + large(to) : '') : num(c.stackBB) === null ? DASH : large(c.stackBB)) + ' BB')
  if (c.mode === 'tournament') {
    const every = c.levelHands === FALLBACK.levelHands ? '' : ' every ' + plural(c.levelHands, 'hand')
    parts.push({ rising: 'rising blinds' + every, turbo: 'fast rising blinds' + every, own: 'own blind plan with ' + plural(arr(c.levels).length, 'level') }[c.blinds] || 'fixed blinds', TOP[c.payouts] ? 'prizes for the top ' + TOP[c.payouts] : c.payouts === 'own' ? 'own prizes for ' + plural(arr(c.prizes).length, 'place') : 'winner takes all')
  }
  if (c.mode === 'cash') parts.push(c.straddle && c.seats > 3 && 'with a straddle', c.rake > 0 && c.rake + '% rake' + (c.rakeCap > 0 ? ' up to ' + c.rakeCap + ' BB' : ''), c.refill === 'always' && 'filled up before every hand')
  if (c.mode === 'practice') parts.push(STAGES[stageIn(c)])
  parts.push(c.ante === 'none' ? 'no ante' : c.ante === 'big' && c.mode !== 'cash' && 'the big blind pays the ante', used && { '5.40': 'solver 5.40', '5.39': 'the old way of deciding' }[c.solver])
  if (c.adapt === 'off' ? adjusts({ ...c, adapt: 'normal' }) : adjusts(c)) parts.push({ off: 'without adjusting to the players', careful: 'adjusting carefully', quick: 'adjusting quickly', own: 'adjusting with your own numbers' }[c.adapt])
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

function wrongStage({ stage }) {
  if (!stage) return []
  const list = arr(stage.prizes), at = list.findIndex((x) => !between(x, 0.01, 100)), up = list.findIndex((x, i) => i > 0 && cut(x) > cut(list[i - 1]))
  if (at >= 0) return [{ at: 'stage-prize-' + (at + 1), text: 'Place ' + (at + 1) + ': please enter a number from 0.01 to 100.' }]
  if (up > 0) return [{ at: 'stage-prize-' + (up + 1), text: 'Place ' + (up + 1) + ' must not get more than place ' + up + '.' }]
  if (sumOf(list).sum > 100) return [{ at: 'stage-prize-' + list.length, text: 'All prizes that can still be won must not be more than 100% together.' }]
  return arr(stage.others).flatMap((g, i) => !wholeIn(g.players, 1, 10000) ? [{ at: 'stage-players-' + (i + 1), text: 'Group ' + (i + 1) + ': please enter 1 to 10,000 players.' }] : between(g.stackBB, 0.1, 10000) ? [] : [{ at: 'stage-stack-' + (i + 1), text: 'Group ' + (i + 1) + ': please enter 0.1 to 10,000 BB.' }])
}
/** The older solvers know neither other tables nor so many prizes. */
const olderPlays = (c) => { const who = c.players ? c.players.slice(c.you ? 1 : 0) : ['solver']; return who.some((x) => x !== NEWEST && x !== 'solver' && x in SOLVERS) || (c.solver !== NEWEST && (c.you || who.includes('solver'))) }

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
  adaptZ: [(c) => c.adapt === 'own' && adjusts(c), (c) => between(c.adaptZ, 0, 5) ? [] : [{ at: 'adapt-z', text: 'Please enter a number from 0 to 5 for how clear a difference must be.' }]],
  adaptLeast: [(c) => c.adapt === 'own' && adjusts(c), (c) => wholeIn(c.adaptLeast, 1, 1000) ? [] : [{ at: 'adapt-least', text: 'Please enter 1 to 1,000 decisions.' }]],
  stage: [(c) => c.mode === 'practice', wrongStage],
  seed: [() => true, (c) => c.seed === null || wholeIn(c.seed, 1, 2 ** 32 - 1) ? [] : [{ at: 'seed', text: 'Please enter a whole number ' + from(1, 2 ** 32 - 1) + ', or leave the field empty.' }]],
}
/** The choices as the app gets them, and what is wrong with them: [{ at: id of the field, text }]. Empty means that the app accepts them. */
export function checked(chosen) {
  const c = { ...chosen }, wrong = []
  for (const [part, [used, look]] of Object.entries(PARTS)) { const found = look(c); if (!found.length) continue; if (used(c)) wrong.push(...found); else c[part] = FALLBACK[part] }
  if (c.mode !== 'practice') c.stage = null
  if (c.stage && !wrong.length) {
    if (c.stage.prizes.length > c.seats + c.stage.others.reduce((a, g) => a + g.players, 0)) wrong.push({ at: 'stage', text: 'There are more prizes than players. Enter fewer prizes or more players at other tables.' })
    else if (olderPlays(c)) wrong.push({ at: 'stage', text: 'Only solver ' + NEWEST + ' can play at a stage of a larger tournament. Choose it for every seat that a solver plays.' })
  }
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
const place = (i) => ['1st', '2nd', '3rd'][i] || i + 1 + 'th'
/** What stands in a number field. For "1-3" the browser gives the same as for an empty field, but nobody meant to leave it empty. */
const typed = (field) => (field.validity.badInput ? 'no number' : field.value.trim())
/** The number in a field; instead: what an empty field means. */
const value = (field, instead = NaN) => { const t = typed(field); return t === '' ? instead : Number(t) }
/** Where a wrong entry is explained: the id of the field begins like this. */
const EXPLAINED = [['tables', 'tables-problem'], ['stack-own', 'stack-problem'], ['stack-', 'stacks-problem'], ['level-hands', 'hands-problem'], ['level', 'levels-problem'], ['prize', 'prizes-problem'], ['rake', 'rake-problem'], ['stage', 'stage-problem'], ['adapt', 'adapt-problem'], ['seed', 'seed-problem']]
const RULE = {
  ante: { each: 'Everybody pays 0.1 BB before the cards are dealt. When the blinds go up, the ante goes up too.', big: 'The big blind pays 1 BB for the whole table.', none: 'Only the two blinds are paid.' },
  cash: { each: 'Everybody pays 0.1 BB before the cards are dealt.', none: 'Only the two blinds are paid.' },
  blinds: { fixed: 'Small and big blind are 50/100 chips all the time.', rising: 'In chips: 50/100, 75/150, 100/200, 150/300 and so on.', turbo: 'In chips: 50/100, 100/200, 150/300, 250/500 and so on.', own: '' },
  refill: { broke: 'Everybody keeps the chips that are left until they are gone.', always: 'Who has less than the starting stack is filled up.' },
  solver: {
    '5.41': 'The newest one. It follows what it has learned, works out which hands the others can hold, compares many bet sizes and can adjust to the players.',
    '5.40': 'The solver of the version before. It compares fewer bet sizes and plays the same against everybody.',
    '5.39': 'Only for comparison. It looks at one round of betting only and goes all-in far too often.',
  },
  adapt: {
    off: 'It plays the same against everybody.', careful: 'It must be 99% sure that a player plays differently from what it has learned, and it must have seen 30 decisions of a kind. Chance seldom fools it, but it needs many hands.',
    normal: 'It must be 87% sure that a player plays differently from what it has learned, and it must have seen 12 decisions of a kind.',
    quick: 'It needs to be only 55% sure that a player plays differently, and 5 decisions of a kind are enough. It adjusts soon, but chance fools it more often.',
    own: 'How many decisions of a kind it must have seen, and how clear a difference must be: 0 believes every difference, 0.75 is quick, 1.5 normal and 2.5 careful. With low numbers it adjusts sooner, but chance fools it more often.',
  },
  stage: {
    none: 'Only the chips of each hand count.', near: '20 players are left, and 15 of them get a prize: the first 28% of all prizes, the last ones 1.5%.', bubble: '16 players are left, and 15 of them get a prize. This moment is called the bubble: the next one who is out gets nothing.',
    satellite: '12 players are left, and 5 of them get the same prize, for example a seat in a larger tournament.', own: 'Enter the prizes that can still be won, in percent of all prizes, and the players at other tables.',
  },
}

const stageWords = (kind, seats) => (RULE.stage[kind] || 'Only this table is left. The first place gets 28% of all prizes, the lowest one here ' + PLACES[seats - 1] + '%.') + (LEFT[kind] ? ' The players at other tables have the average stack of this table.' : '')

/** began(): play starts now. */
export function createSetup({ tell, goTo, online, began }) {
  let state = {}, edited = false, filled = false, list = null, asked = '', all = false, failed = false

  // ---- fields that are made here: one for every seat, every level, every prize

  const cell = (id, name, more) => { const field = el('input', { type: 'number', id, step: 'any', inputmode: 'decimal', ...more }); return { field, node: el('label', { class: 'cell' }, el('span', {}, name), field) } }
  const seats = Array.from({ length: SEATS }, (_, i) => cell('stack-' + (i + 1), 'Seat ' + (i + 1), { 'aria-describedby': 'stacks-problem' })); $('stacks').append(...seats.map((s) => s.node))
  const prizes = Array.from({ length: SEATS }, (_, i) => cell('prize-' + (i + 1), place(i), { min: 0, max: 100, placeholder: '%', 'aria-describedby': 'prizes-sum prizes-problem' })); $('prizes').append(...prizes.map((p) => p.node))
  for (const f of [$('stack-own'), ...seats.map((x) => x.field)]) comma(f, () => true)
  for (const f of [$('rake'), $('rake-cap'), $('adapt-z'), ...prizes.map((x) => x.field)]) comma(f)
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

  const option = ([key, [name, about]]) => el('option', { value: key, title: about }, name + ': ' + about)
  const picks = Array.from({ length: SEATS }, (_, i) => { const field = el('select', { id: 'player-' + (i + 1) }, el('optgroup', { label: 'Solvers' }, Object.entries(SOLVERS).map(option)), el('optgroup', { label: 'Practice opponents' }, Object.entries(OPPONENTS).map(option))); return { field, node: el('label', { class: 'cell' }, el('span', {}, 'Seat ' + (i + 1)), field) } })
  $('players').append(...picks.map((p) => p.node))
  /** The seats that can be chosen: the user has the first one. */
  const free = () => picks.slice($('you').checked ? 1 : 0, Number(chosen('seats')))
  $('players-mixed').addEventListener('click', () => { const kinds = ['solver', ...Object.keys(OPPONENTS).filter((x) => x !== 'learned')]; free().forEach((p, i) => { p.field.value = kinds[i % kinds.length] }); changed() })
  $('players-same').addEventListener('click', () => { const [first, ...others] = free(); for (const p of others) p.field.value = first.field.value; changed() })

  // the own numbers of a stage: prizes, and groups of players at other tables
  const stagePrizes = Array.from({ length: MOST_PLACES }, (_, i) => cell('stage-prize-' + (i + 1), place(i), { min: 0, max: 100, placeholder: '%', 'aria-describedby': 'stage-sum stage-problem' })); $('stage-prizes').append(...stagePrizes.map((p) => { comma(p.field); return p.node }))
  let stagePlaces = 3, stageWas = 'none'
  const groups = []
  function addGroup({ players, stackBB }) {
    const count = el('input', { type: 'number', min: 1, max: 10000, step: 1, inputmode: 'numeric', value: players, 'aria-describedby': 'stage-problem' }), stack = el('input', { type: 'number', min: 0.1, max: 10000, step: 'any', inputmode: 'decimal', value: stackBB, 'aria-describedby': 'stage-problem' }); comma(stack, () => true)
    const away = el('button', { type: 'button', class: 'btn quiet', onclick: () => { const at = groups.indexOf(row); groups.splice(at, 1); row.node.remove(); changed(); (groups[at] || groups[at - 1] || { away: $('group-add') }).away.focus() } }, icon('close')), row = { count, stack, away, node: el('li', { class: 'own' }, count, 'players with', stack, 'BB', away) }
    groups.push(row); $('stage-groups').append(row.node)
  }
  function fillStage({ prizes: list, others }) {
    stagePlaces = Math.max(1, Math.min(MOST_PLACES, list.length)); stagePrizes.forEach((p, i) => { p.field.value = list[i] ?? '' })
    groups.splice(0).forEach((g) => g.node.remove()); for (const g of others.slice(0, MOST_GROUPS)) addGroup(g)
  }
  $('stage-add').addEventListener('click', () => { stagePlaces++; changed(); stagePrizes[stagePlaces - 1].field.focus() })
  $('stage-less').addEventListener('click', () => { stagePrizes[--stagePlaces].field.value = ''; changed() })
  $('group-add').addEventListener('click', () => { addGroup(groups.length ? { players: value(groups.at(-1).count), stackBB: value(groups.at(-1).stack) } : { players: 10, stackBB: FALLBACK.stackBB }); changed(); groups.at(-1).count.focus() })
  const typedStage = () => ({ prizes: stagePrizes.slice(0, stagePlaces).map((p) => value(p.field)), others: groups.map((g) => ({ players: value(g.count), stackBB: value(g.stack) })) })

  // ---- reading, filling, checking

  function read() {
    const mode = chosen('mode') || 'practice', n = Number(chosen('seats')), ante = chosen(mode === 'cash' ? 'ante-cash' : 'ante'), stack = value($('stack-own'), Number(chosen('stack'))), stacks = $('stacks-on').checked ? seats.slice(0, n).map((s) => value(s.field)) : null, kind = $('stage').value || 'none'
    return checked({
      tables: value($('tables-own'), Number(chosen('tables'))), mode, seats: n, stackBB: stack, stacks, speed: chosen('speed'), ante,
      levelHands: value($('level-hands')), levels: levels.length ? planOf().map((l) => ante === 'none' && !wholeIn(l.ante, 0, l.bb) ? { ...l, ante: 0 } : l) : null, blinds: chosen('blinds'), prizes: chosen('payouts') === 'own' || prizes.some((p) => typed(p.field)) ? prizes.slice(0, places).map((p) => value(p.field)) : null, payouts: chosen('payouts'),
      straddle: $('straddle').checked, rake: value($('rake'), 0), rakeCap: value($('rake-cap'), 0), refill: chosen('refill'), you: $('you').checked, solver: chosen('solver'),
      adapt: chosen('adapt'), adaptZ: value($('adapt-z')), adaptLeast: value($('adapt-least')), players: $('players-on').checked ? picks.slice(0, n).map((p, i) => i === 0 && $('you').checked ? 'solver' : p.field.value) : null, stage: kind === 'none' ? null : kind === 'own' ? typedStage() : stageOf(kind, { seats: n, stackBB: stack, stacks }), seed: value($('seed'), null),
    })
  }
  function fill(from) {
    const c = { ...FALLBACK, ...Object.fromEntries(Object.entries(obj(from)).filter(([k, v]) => k in FALLBACK && v !== null && v !== undefined)) }
    choose('tables', c.tables); $('tables-own').value = COUNTS.includes(c.tables) ? '' : c.tables
    choose('stack', c.stackBB); $('stack-own').value = STACKS.includes(c.stackBB) ? '' : c.stackBB
    for (const k of ['mode', 'seats', 'speed', 'ante', 'blinds', 'payouts', 'refill', 'solver', 'adapt']) choose(k, c[k])
    choose('ante-cash', c.ante === 'none' ? 'none' : 'each')
    for (const [id, k] of [['level-hands', 'levelHands'], ['rake', 'rake'], ['rake-cap', 'rakeCap'], ['adapt-z', 'adaptZ'], ['adapt-least', 'adaptLeast'], ['seed', 'seed']]) $(id).value = c[k] ?? ''
    $('you').checked = c.you === true; $('straddle').checked = c.straddle === true; $('stacks-on').checked = !!c.stacks
    seats.forEach((s, i) => { s.field.value = arr(c.stacks)[i] ?? '' }); prizes.forEach((p, i) => { p.field.value = arr(c.prizes)[i] ?? '' }); places = arr(c.prizes).length || 3
    levels.splice(0).forEach((row) => row.node.remove()); for (const l of arr(c.levels)) addLevel(obj(l))
    $('players-on').checked = !!c.players; picks.forEach((p, i) => { p.field.value = arr(c.players)[i] || 'solver'; if (!p.field.value) p.field.value = 'solver' })
    $('stage').value = stageWas = stageIn(c); fillStage({ prizes: arr(obj(c.stage).prizes), others: arr(obj(c.stage).others).map(obj) })
    edited = false; check(false)
  }

  /** Only what belongs to the chosen game takes room. What is needed for the first time is filled in sensibly. */
  function arrange(c) {
    const kind = $('stage').value, mixed = besides(c).length > 0, own = { stacks: !!c.stacks, levels: c.mode === 'tournament' && c.blinds === 'own', prizes: c.mode === 'tournament' && c.payouts === 'own' }, many = c.mode === 'tournament' && ['rising', 'turbo'].includes(c.blinds)
    for (const node of document.querySelectorAll('#setup [data-only]')) show(node, node.dataset.only.split(' ').includes(c.mode))
    for (const node of document.querySelectorAll('#setup [data-you]')) show(node, node.dataset.you === (c.you ? 'yes' : 'no'))
    show($('players'), !!c.players); show($('players-tools'), !!c.players); picks.forEach((p, i) => show(p.node, i < c.seats && !(c.you && i === 0))); show($('adapt-line'), adjusts({ ...c, adapt: 'normal' })); show($('adapt-own'), c.adapt === 'own'); show($('stage-own'), kind === 'own')
    stagePrizes.forEach((p, i) => show(p.node, i < stagePlaces)); able($('stage-add'), stagePlaces < MOST_PLACES); able($('stage-less'), stagePlaces > 1); able($('group-add'), groups.length < MOST_GROUPS)
    groups.forEach((g, i) => { g.count.id = 'stage-players-' + (i + 1); g.stack.id = 'stage-stack-' + (i + 1); attr(g.count, 'aria-label', 'Group ' + (i + 1) + ', players'); attr(g.stack, 'aria-label', 'Group ' + (i + 1) + ', big blinds of each'); attr(g.away, 'aria-label', 'Remove group ' + (i + 1)) })
    show($('tables-line'), !c.you); show($('next-open'), !c.you && c.tables !== 1); show($('stack-same'), !own.stacks); show($('stack-each'), own.stacks); show($('stacks'), own.stacks); show($('hands-line'), many); show($('levels'), own.levels); show($('prizes'), own.prizes); show($('prizes-tools'), own.prizes); show($('straddle-hint'), c.seats < 4)
    seats.forEach((s, i) => show(s.node, i < c.seats)); prizes.forEach((p, i) => show(p.node, i < places)); able($('prize-add'), places < Math.min(SEATS, c.seats)); able($('prize-less'), places > 1); able($('level-add'), levels.length < MOST_LEVELS)
    levels.forEach(({ fields, number, away }, i) => { put(number, i + 1); attr(away, 'aria-label', 'Remove level ' + (i + 1)); show(away, levels.length > 1); for (const [k, f] of Object.entries(fields)) { f.id = 'level-' + (i + 1) + '-' + k; attr(f, 'aria-label', 'Level ' + (i + 1) + ', ' + CELLS[k]) } }); attr($('levels'), 'data-ante', c.ante)
    put($('stack-name'), c.mode === 'cash' ? 'Buy-in' : 'Starting stack'); put($('you-hint'), c.you ? 'One table. You have seat 1 and see only your own cards until a hand is over.' : mixed ? 'Otherwise you watch.' : 'Otherwise the solver plays every seat, and you watch.')
    put($('next-first'), 'One table opens. ' + (mixed ? 'The players that you chose sit there' : 'The solver plays every player') + ', each one knowing only their own two cards.'); put($('next-yours'), 'One table opens. You sit at the bottom, in seat 1. ' + (mixed ? 'The players that you chose sit around you' : 'The solver plays the others') + ', each one knowing only their own two cards.')
    put($('players-hint'), c.players ? 'Practice opponents play in a fixed way, most of them with typical mistakes. "The solver" is the one you choose below.' + (c.you ? ' Seat 1 is yours.' : '') : 'Otherwise the solver plays every ' + (c.you ? 'other seat.' : 'seat.'))
    put($('ante-hint'), own.levels && c.ante !== 'none' ? 'How much is paid stands in your plan below.' : RULE.ante[c.ante]); put($('ante-cash-hint'), RULE.cash[c.ante]); put($('blinds-hint'), RULE.blinds[c.blinds]); show($('blinds-hint'), !own.levels); put($('refill-hint'), RULE.refill[c.refill]); put($('solver-hint'), c.players && !c.you && !c.players.includes('solver') ? 'No seat uses this now, because you chose every player above.' : RULE.solver[c.solver]); put($('adapt-hint'), RULE.adapt[c.adapt])
    put($('stage-hint'), stageWords(kind, c.seats) + (kind === 'short' ? ' The stacks are very different, see "Different stacks".' : '') + (kind === 'none' ? '' : ' The solver then plays for prizes, not for chips. These are points, no money.'))
    if (kind === 'own') { const { sum } = sumOf(typedStage().prizes); put($('stage-sum'), 'Together ' + large(sum) + '%'); put($('groups-hint'), groups.length ? '' : 'Nobody: this is the last table.'); show($('groups-hint'), !groups.length) }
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
    put($('setup-what'), waits || (wrong.length ? wrong[0].at === 'stage' ? 'Please change what is explained above.' : 'Please correct the number marked above.' : describe(config) + ', ' + SPEED[config.speed] + (config.seed === null ? '.' : ', the cards of number ' + config.seed + '.')))
    return { config, wrong }
  }
  /** Something was chosen or typed. */
  function changed() {
    const has = (field) => typed(field) !== ''
    edited = true; $('profile').value = ''; put($('save-done'), '')
    if (chosen('blinds') === 'own' && !levels.length) PLAN.forEach(addLevel)
    if (chosen('payouts') === 'own' && !prizes.some((p) => has(p.field))) { const ready = PRIZES.top3.slice(0, Math.min(3, Number(chosen('seats')))); if (ready.length < 3) ready.splice(0, 2, ...PRIZES.top2); places = ready.length; ready.forEach((x, i) => { prizes[i].field.value = x }) }
    drawStage()
    if ($('stacks-on').checked) { const all = value($('stack-own'), Number(chosen('stack'))); for (const s of seats.slice(0, Number(chosen('seats')))) if (!has(s.field) && all > 0 && !s.field.matches(':focus')) s.field.value = all }
    check()
  }
  /** Another stage was chosen. Own numbers begin with those of the stage before; the short stacks go away again when nobody changed them. */
  function drawStage() {
    const kind = $('stage').value, n = Number(chosen('seats')), before = stageWas; if (kind === before) return
    stageWas = kind; const same = $('stacks-on').checked && seats.slice(0, n).every((s, i) => value(s.field) === SHORT[i])
    if (before === 'short' && same) { $('stacks-on').checked = false; for (const s of seats) s.field.value = '' }
    if (kind === 'short') { $('stacks-on').checked = true; seats.forEach((s, i) => { s.field.value = SHORT[i] }) }
    if (kind === 'own') fillStage(stageOf(before === 'none' ? 'bubble' : before, { seats: n, stackBB: value($('stack-own'), Number(chosen('stack'))), stacks: null }))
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
