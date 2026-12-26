// Who can sit at a table, and what the solver has found out about each player, both in plain words.
import { obj, arr, num, str, el, icon, put, attr, show, keyed, whole, plural, listed, get } from './kit.js'

/** Everybody who can be chosen for a seat: name and what this player does. The keys are those of the settings (service/config.js); a test compares them. */
export const SOLVERS = {
  solver: ['The solver', 'the one you choose below'],
  '5.41': ['EightMax 5.41', 'the newest solver'],
  '5.40': ['EightMax 5.40', 'the solver of the version before'],
  '5.39': ['The old way, 5.39', 'goes all-in far too often'],
}
export const OPPONENTS = {
  learned: ['By heart', 'plays what the solver has learned, without calculating'],
  calls: ['Caller', 'calls every bet, never raises'],
  tight: ['Picky', 'plays only good hands'],
  wild: ['Wild', 'raises half of the time, any cards'],
  random: ['Dice', 'acts by chance'],
  shoves: ['Gambler', 'goes all-in or folds'],
  big: ['Big bets', 'bets twice as much'],
  folds: ['Timid', 'gives up a little too often, the solver hardly ever notices it'],
  raises: ['Pushy', 'raises far too often'],
}
const has = Object.hasOwn
/** The solver of this version of the app, and all versions that have learned a strategy. The only place with this number: every sentence of the page takes it from here, those of index.html too (data-newest). */
export const NEWEST = '5.41', LEARNED = [NEWEST, '5.40']
/** The name of a practice opponent, or null. */
export const styleName = (style) => has(OPPONENTS, style) ? OPPONENTS[style][0] : null
/** A version of the solver by its name: "EightMax 5.41", "The old way, 5.39". */
export const solverName = (version) => version !== 'solver' && has(SOLVERS, version) ? SOLVERS[version][0] : 'EightMax ' + str(version, '')
/** Wherever an older solver has calculated something, the page says so. */
export const older = (version) => version !== NEWEST && version !== 'solver' && has(SOLVERS, version)

/** Which player of the settings has this seat: a key of SOLVERS or OPPONENTS. "solver" is replaced by the version that plays. The seat of the user has none. */
export function playerAt(config, seat) {
  const { solver, players, you } = obj(config), own = arr(players)[seat]
  return you === true && seat === 0 ? null : own === undefined || own === 'solver' ? str(solver) || null : own
}
/** Does somebody at these tables watch the others and adjust? Only 5.41 can; also when it only helps the user. */
export function adjusts(config) {
  const c = obj(config)
  return c.adapt !== 'off' && Array.from({ length: Math.min(num(c.seats) ?? 0, 10) }, (_, i) => playerAt(c, i) ?? c.solver).includes(NEWEST)
}
const called = (who) => (has(OPPONENTS, who) ? { name: OPPONENTS[who][0], words: 'practice opponent ' + OPPONENTS[who][0] + ', ' + OPPONENTS[who][1], practice: true } : { name: 'Solver ' + who, words: 'solver ' + who, practice: false })
/** Who sits where, for the plates of a table: seat => { name, words, practice }, or null where everybody is the same. */
export function seating(config) {
  if (!arr(obj(config).players).some((x) => x !== 'solver')) return null
  return (seat) => { const who = playerAt(config, seat); return who === null ? null : called(who) }
}
/** Who made a decision, in the same form; null for the user and for the newest solver, which stands in the line at the top. */
export function decidedBy(decision) {
  const { by, style, mode } = obj(decision)
  return by === 'you' ? null : style ? (has(OPPONENTS, style) ? called(style) : { name: 'Practice', words: 'a practice opponent', practice: true }) : older(mode) ? called(mode) : null
}
/** Who plays besides the chosen solver, for one line about a game: "3 practice opponents", "twice EightMax 5.40". */
export function besides(config) {
  const c = obj(config), all = arr(c.players).slice(c.you === true ? 1 : 0).filter((x) => x !== 'solver'), practice = all.filter((x) => has(OPPONENTS, x)).length
  const same = Object.keys(SOLVERS).map((v) => [v, all.filter((x) => x === v).length]).filter(([, n]) => n)
  return [practice && plural(practice, 'practice opponent'), ...same.map(([v, n]) => (n === 1 ? 'once ' : n === 2 ? 'twice ' : n + ' times ') + solverName(v))].filter(Boolean)
}
/** Whose decisions these are, when it is not the newest solver alone: "EightMax 5.41, 3 practice opponents and twice EightMax 5.40", else ''. */
export function deciders(config) {
  const c = obj(config), all = arr(c.players), others = besides(c)
  return !c.solver || (c.solver === NEWEST && !others.length) ? '' : listed([...(c.you === true || !all.length || all.includes('solver') ? [solverName(c.solver)] : []), ...others])
}

// ---- what is known about the players

// More than usual, less than usual. "Usual" is what the learned strategy does in the same places.
const TRAIT = {
  plays: ['Plays more hands', 'Plays fewer hands'], raises: ['Bets and raises more often', 'Bets and raises less often'], allin: ['Goes all-in more often', 'Goes all-in less often'],
  folds: ['Gives up more often against a bet', 'Gives up less often against a bet'], calls: ['Calls more often', 'Calls less often'], size: ['Bets larger amounts', 'Bets smaller amounts'],
}
// Six numbers of eight players are looked at after every hand. Among so many, a difference of 2 standard errors comes up by chance all the time, one of 4 hardly ever.
const VISIBLE = 2, LIKELY = 2.5, CLEAR = 4, ANY_CARDS = 0.75
export const sureness = (z) => { const x = Math.abs(num(z) ?? 0); return x >= CLEAR ? 'clear' : x >= LIKELY ? 'probably not chance' : 'can be chance' }
/** What a player does more or less than usual, the clearest first: [{ key, text, numbers, sure, used }]. A small difference is told only when the solver uses it. */
export function differences(traits) {
  return Object.entries(TRAIT).flatMap(([key, [more, less]]) => {
    const { did, usual, z, counts } = obj(obj(traits)[key]), sure = num(z)
    if (sure === null || num(did) === null || num(usual) === null || Math.abs(sure) < (counts === true ? VISIBLE / 2 : VISIBLE)) return []
    return [{ key, z: sure, text: sure > 0 ? more : less, numbers: key === 'size' ? whole(did) + '% of the usual size' : whole(did) + ' of 100 times, usual ' + (usual < 1 ? 'less than 1' : whole(usual)), sure: sureness(sure), used: counts === true }]
  }).sort((a, b) => Math.abs(b.z) - Math.abs(a.z))
}

/** From how many percent on the solver is sure enough of a player to adjust to them. */
const needed = (x) => num(x.needed) === null ? null : Math.ceil(x.needed)
/** Why the solver does not adjust to a player, although something may stand out; '' when it does. */
const notYet = (x) => {
  if (x.used === true || num(x.sure) === null || needed(x) === null) return ''
  return x.sure < x.needed ? 'The solver is ' + Math.min(Math.floor(x.sure), needed(x) - 1) + '% sure so far that this player plays differently. It adjusts from ' + needed(x) + '% on.' : 'The solver is sure enough that this player plays differently, but it has not seen any habit often enough to use it.'
}

const HOW = { careful: 'careful', normal: 'normal', quick: 'quick', own: 'your own numbers' }

/** The part "What the solver knows about the players" of one table. It asks the app only while it can be seen, and only when a hand more is known. */
export class Known {
  constructor() {
    this.about = el('p', { class: 'hint' }); this.list = el('ul', { class: 'known' }); this.problem = el('p', { class: 'problem', hidden: true })
    this.node = el('div', { class: 'known-box' }, this.about, this.problem, this.list); this.asked = null; this.number = 0
  }
  /** table: as in the state; config: of the session; names: seat => name of the player there, or null. */
  update(table, config, names) {
    const { hands, used } = obj(table.habits), key = [table.id, hands, arr(used)].join()
    this.names = names; this.config = obj(config); this.you = num(table.you); this.seats = arr(table.seats)
    if (key !== this.asked && this.node.checkVisibility()) { if (this.table !== table.id) { this.table = table.id; this.data = null } this.asked = key; this.load(table.id) }
    this.draw()
  }
  async load(id) {
    const mine = ++this.number; let data = null
    try { data = obj(await get('/api/table/habits?table=' + id)) } catch { /* the sentence below says it, and the next hand asks again */ }
    if (mine !== this.number) return
    this.failed = !data; if (data) this.data = data
    this.draw()
  }
  draw() {
    const d = obj(this.data), hands = num(d.hands) ?? 0, seats = arr(d.seats).map(obj).filter((x) => num(x.seat) !== null), used = seats.filter((x) => x.used === true).length, least = num(d.least), from = seats.map(needed).find((x) => x !== null) ?? null
    show(this.problem, this.failed === true); put(this.problem, this.failed ? 'This could not be read. The app tries again after the next hand.' : '')
    put(this.about, !this.data ? '' : !hands ? 'Nothing yet. The solver looks at every finished hand.' : plural(hands, 'finished hand') + (hands === 1 ? ' counts' : ' count') + '. Usual is what the solver has learned to do in the same places. It adjusts to ' + (used ? used === seats.length ? 'all of them' : used + ' of ' + seats.length + ' players' : 'nobody yet')
      + (least === null ? '' : '. The setting is ' + (HOW[this.config.adapt] || 'normal') + ': it ' + (from === null ? '' : 'must be ' + from + '% sure that a player plays differently, and ') + 'needs at least ' + plural(least, 'decision') + ' of a kind') + '.')
    keyed(this.list, seats, (x) => x.seat, () => {
      const name = el('b'), kind = el('span'), count = el('span', { class: 'many' }), note = el('p', { class: 'hint' }), list = el('ul')
      return { node: el('li', {}, el('div', { class: 'who' }, name, kind, count), list, note), name, kind, count, note, list }
    }, (v, x) => {
      const position = str(obj(this.seats[x.seat]).position) || str(x.position), all = differences(x.traits), who = this.names ? this.names(x.seat) : null
      put(v.name, (this.you === x.seat ? 'You' : 'Seat ' + (x.seat + 1)) + (position ? ' (' + position + ')' : '')); put(v.kind, who ? who.name : ''); put(v.count, plural(num(x.hands) ?? 0, 'hand')); attr(v.node, 'data-used', x.used === true)
      keyed(v.list, all, (f) => f.key, () => { const sign = icon('adjust', 'adjusted'), text = el('b'), numbers = el('span'), sure = el('span', { class: 'sure' }), sr = el('span', { class: 'sr' }); return { node: el('li', {}, sign, el('span', {}, text, ' ', numbers), sure, sr), text, numbers, sure, sr } },
        (f, { text, numbers, sure, used }) => { put(f.text, text + ':'); put(f.numbers, numbers); put(f.sure, sure); attr(f.node, 'data-used', used); put(f.sr, used ? ', the solver uses this' : '') })
      show(v.list, all.length > 0)
      const words = [!all.length && (x.used === true ? 'Only small differences, and the solver uses them.' : 'Nothing stands out so far.'), num(x.loose) >= ANY_CARDS && 'What this player does says little about the cards.', notYet(x)].filter(Boolean); put(v.note, words.join(' ')); show(v.note, words.length > 0)
    })
  }
}
