'use strict'
// Hands as text: reading the line-by-line form in which many poker programs write finished hands, and writing it; the app's own complete form
// (JSON), and a table for a spreadsheet. The form is recognised by its lines, not by who has written it. Every hand that is read is played
// again through the rules of the app, and what does not add up is refused with its line and the reason (docs/study-library.md).
const { complete, begin, walk, strength, madeOf, shown, isCards, whole, STREETS, CARDS, SEATS } = require('./walk.js'), { cardOf, nameOfCard } = require('./ranges.js'), { possible } = require('../decision.js'), { money, LATE } = require('./spot.js')

const FORMAT = 'eightmax-workbench-hands', VERSION = 1
const isObject = (x) => x !== null && typeof x === 'object' && !Array.isArray(x), sum = (list) => list.reduce((a, b) => a + b, 0)

/** A part of a text that cannot be used. n: its line, from 0. */
class Unreadable extends Error { constructor(n, reason) { super(reason); this.n = n } }
const no = (n, reason) => { throw new Unreadable(n, reason) }
/** What is told about a part that cannot be used. line: its first one, from 1. An error that nobody has expected costs only this part too; it goes along, for the log. */
const refused = (e, line) => (e instanceof Unreadable ? { line: e.n + 1, reason: e.message } : e.code === 'impossible' ? { line, reason: e.message } : { line, reason: 'This hand cannot be read. The details are in the log.', error: e })
/** No hand of a game is as large as this. The tables wait while a hand is read, so whatever is larger is not read to its end: letters of a hand, lines before its first seat, lines of its head, seats, actions, letters of a sum, digits behind its point. */
const MOST = { letters: 2e5, before: 200, head: 40, seats: 20, actions: 1000, sum: 30, digits: 8 }, TOO_MANY = 'There are more than 1,000 actions in this hand.'

// ---------------------------------------------------------------- words and numbers of a text
// A line can have 2,000 letters and a text can consist of such lines, so no expression here may begin its search again at every letter: "[^\]]*" up to a sign that never comes does.

const SIGN = '(?:\\p{Sc}|\\b[A-Z]{1,3}\\$)', MONEY = SIGN + '?\\s?\\d(?:[\\d.,\'’]*\\d)?(?:\\s?\\p{Sc})?', EVERY = new RegExp(MONEY, 'gu')
/** The first line of a hand: "Hand #123", "Game ID: 123", "Hand History for Game 123". */
const HEADER = /(?:\b(?:hand|game)\b[^#"]{0,12}#|\b(?:hand|game)\s?-?id\b\s*:?\s*#?|\bhand history for (?:game|hand)\b\s*#?|\b(?:hand|game) (?:no|nr|number)\b\.?\s*:?\s*#?|^\W{0,6}hand\s(?=\d{4}))\s*:?\s*([A-Z]{0,4}\d[\d-]{0,30})/i
const NO_HEADER = /^(?:seat|table|dealt|total|board|uncalled)\b|\bsaid\b|^[^"“]{1,40}:\s*["“]/i
const SEAT = /^seat\s*#?\s*(\d{1,2})\s*:\s*(\S.*)$/i, BRACKETS = /[([]([^()[\]]*)[)\]]/g, STACK = new RegExp('^\\s*(' + MONEY + ')(.*)$', 'su')
const HOLDEM = /\bhold\W{0,3}em\b|\bNLHE?\b/i, OTHER_GAMES = /\b(?:omaha|plo\d?|stud|razz|badugi|triple draw|five card draw|5 card draw|short[ -]?deck|courchevel|pineapple)\b|\b6\+/i
const NO_LIMIT = /\bno[\s-]?limit\b|\bNL(?:HE?)?\d*\b/i, LIMITED = /\b(?:pot|fixed|spread)[\s-]?limit\b|\blimit\b|\b(?:PL|FL)(?:HE?)?\b|\bLHE\b/i
const TOURNAMENT = /\btourn|\bsit\s?(?:&|and|n)\s?go\b|\bsng\b|\bmtt\b|\blevel\b|\bfreeroll\b/i
/** What a player does: only after these words a line that begins with a name is about the play. Everything else (somebody leaves, writes, thinks) does not matter. */
const ACTION = new RegExp('^(?:posts?\\b|straddles?\\b|(?:small|big) blind\\b|antes?\\b|(?:pays?|paid|puts?)\\b.*\\b(?:blind|ante|straddle)|folds?\\s*(?:$|[^\\w\\s])|checks?\\s*(?:$|[^\\w\\s])|(?:calls?|bets?|(?:re-?)?raises?|collect(?:s|ed)?|wins?|won|hand result)\\b.*\\d|calls?\\s*(?:$|[^\\w\\s])|' +
  '(?:is |goes |was )?all[\\s-]?in\\b|shows?\\b|showed\\b|showdown\\b|mucks?\\b|mucked\\b|does(?:n\'t| not) show\\b|(?:cards? dealt|hand)\\b.*\\[|set dealer\\b|returns? uncalled\\b|has not acted\\b)', 'i')
const TWO = 'The same card is in this hand twice.', TWICE = 'The shared cards were dealt more than once in this hand. The library knows only hands with one set of shared cards.'

/** The money in a piece of text, as it stands there. */
const moneyIn = (text) => text.match(EVERY) || [], bare = (token) => token.replace(/[^\d.,]/g, '')
/** Which sign stands before the cents in these numbers: "." or ",", or null when there are none. "1,500" alone is one thousand five hundred. */
function pointOf(tokens) {
  const list = tokens.map(bare), both = list.find((x) => x.includes('.') && x.includes(',')); if (both) return both.lastIndexOf(',') > both.lastIndexOf('.') ? ',' : '.'
  return ['.', ','].find((sign) => list.some((x) => x.includes(sign) && !new RegExp('^[1-9]\\d{0,2}(\\' + sign + '\\d{3})+$').test(x))) || null
}
const numberIn = (token, point) => Number([...bare(token)].filter((c) => /\d/.test(c) || c === point).join('').replace(',', '.'))

/** The brackets that begin with money: [{ text (the money), more (what else is in it), from, to (where it stands) }, …] */
const sumsIn = (line) => [...line.matchAll(BRACKETS)].flatMap((m) => { const x = STACK.exec(m[1]); return x ? [{ text: x[1], more: x[2], from: m.index, to: m.index + m[0].length }] : [] })

/** The cards in each pair of brackets: [[50, 45], …]. Also with commas, "10h", the suit first ("HA") and the signs of the suits. Brackets with something else are left out. */
function cardsIn(text) {
  const out = []
  for (const [, inside] of text.matchAll(/\[([^\][]*)\]/g)) { const cards = inside.split(/[\s,]+/).filter(Boolean).map((t) => cardOf(t) ?? cardOf(t.slice(1) + t[0])); if (cards.length && !cards.includes(null)) out.push(cards) }
  return out
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const ZONES = { UTC: 'UTC', GMT: 'UTC', Z: 'UTC', ET: 'America/New_York', EST: 'America/New_York', EDT: 'America/New_York', CT: 'America/Chicago', CST: 'America/Chicago', CDT: 'America/Chicago', MT: 'America/Denver', MST: 'America/Denver', MDT: 'America/Denver', PT: 'America/Los_Angeles', PST: 'America/Los_Angeles', PDT: 'America/Los_Angeles', BRT: 'America/Sao_Paulo',
  BST: 'Europe/London', WET: 'Europe/Lisbon', WEST: 'Europe/Lisbon', CET: 'Europe/Paris', CEST: 'Europe/Paris', EET: 'Europe/Helsinki', EEST: 'Europe/Helsinki', MSK: 'Europe/Moscow', IST: 'Asia/Kolkata', JST: 'Asia/Tokyo', AEST: 'Australia/Sydney', AEDT: 'Australia/Sydney',
  AKST: 'America/Anchorage', AKDT: 'America/Anchorage', HST: 'Pacific/Honolulu', AT: 'America/Halifax', ADT: 'America/Halifax', NT: 'America/St_Johns', NST: 'America/St_Johns', NDT: 'America/St_Johns', ART: 'America/Argentina/Buenos_Aires', BRST: 'America/Sao_Paulo', CLT: 'America/Santiago', CLST: 'America/Santiago', COT: 'America/Bogota', PET: 'America/Lima', VET: 'America/Caracas', UYT: 'America/Montevideo',
  TRT: 'Europe/Istanbul', SAST: 'Africa/Johannesburg', PKT: 'Asia/Karachi', ICT: 'Asia/Bangkok', HKT: 'Asia/Hong_Kong', SGT: 'Asia/Singapore', PHT: 'Asia/Manila', KST: 'Asia/Seoul', AWST: 'Australia/Perth', ACST: 'Australia/Adelaide', ACDT: 'Australia/Adelaide', NZT: 'Pacific/Auckland', NZST: 'Pacific/Auckland', NZDT: 'Pacific/Auckland' }
const clocks = new Map()
/** The moment of a time on the clocks of a zone (of this PC without one). */
function moment([y, mo, d, h, mi, s], zone) {
  if (!zone) return new Date(y, mo - 1, d, h, mi, s).getTime()
  const wanted = Date.UTC(y, mo - 1, d, h, mi, s); if (zone === 'UTC') return wanted
  if (!clocks.has(zone)) clocks.set(zone, new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }))
  const shown = (t) => { const p = Object.fromEntries(clocks.get(zone).formatToParts(t).map((x) => [x.type, Number(x.value)])); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) }
  let t = wanted; for (let i = 0; i < 2; i++) t += wanted - shown(t)
  return t
}
/** The usual ways to write a time. Which parts are what: y year, mo month, d day, h m s the clock, half am or pm, zone. */
const CLOCK = '(?<h>\\d{1,2}):(?<m>\\d\\d)(?::(?<s>\\d\\d))?(?:\\s*(?<half>[ap]m)\\b)?', SO = '[\\sT,-]*(?:at\\s+)?', TIMES = [
  '(?<y>\\d{4})[/.-](?<mo>\\d{1,2})[/.-](?<d>\\d{1,2})' + SO + CLOCK, '(?<d>\\d{1,2})[/. -](?<mo>\\d{1,2})[/. -](?<y>\\d{4})' + SO + CLOCK, '(?<d>\\d{1,2})[. -]*(?<name>[a-z]{3})[a-z]*[. ,-]*(?<y>\\d{4})' + SO + CLOCK,
  '(?<name>[a-z]{3})[a-z]*[. ]*(?<d>\\d{1,2})(?:,?\\s*(?<y>\\d{4}))' + SO + CLOCK, '(?<name>[a-z]{3})[a-z]*[. ]*(?<d>\\d{1,2})' + SO + CLOCK + '(?:\\s*(?<zone>[A-Z]{2,5}))?\\s*,?\\s*(?<y>\\d{4})', CLOCK + '(?:\\s*(?<zone>[A-Z]{2,5}))?\\s*[,-]*\\s*(?<y>\\d{4})[/.-](?<mo>\\d{1,2})[/.-](?<d>\\d{1,2})',
].map((form) => new RegExp('(?<![\\w])' + form + '(?!\\d)', 'i'))
/** What can stand behind the clock: a part of a second, then "+02:00", "UTC+2" or the letters of a zone. BESIDE: the same moment on another clock, "23:15:30 XYZ [2024/01/15 21:15:30 ET]". */
const BEHIND = /^(?:[.,]\d{1,9})?(?:\s*[([]?\s*(?:UTC|GMT)\s*(?<plus>[+-]\d{1,2})(?::?(?<rest>\d\d))?(?!\d)|\s?(?<iso>[+-]\d\d):?(?<more>\d\d)(?!\d)|(?<whole>[+-]\d\d)(?!\d)|\s*[([]?\s*(?<zone>[A-Z]{1,5})\b)?/, BESIDE = /^ ?[A-Z]{0,5} ?[([]([^()[\]\n]{8,60})[)\]]/
/** What a date shows about the others of its text: in "15/03/2023" the day stands first, in "03/15/2023" the month, "03/04/2023" does not tell. With points between the numbers ("03.04.2023") the day always does. */
function firstIn(line) { const m = /(?<![\w/.-])(\d{1,2})([/ -])(\d{1,2})\2\d{4}(?!\d)/.exec(line); return !m || (m[1] > 12) === (m[3] > 12) ? null : m[1] > 12 ? 'day' : 'month' }
/**
 * When a hand was played, from the lines before the seats; null when nothing of it is understood. at: the moment; zone: is it known on which clock? If not, it is the clock of this PC;
 * order: a sentence about a date that can be two days, and how it was read. first: what other dates of the text show, see firstIn().
 */
function whenIn(text, first = null) {
  for (const form of TIMES) {
    const found = form.exec(text); if (!found) continue
    const g = found.groups, half = g.half?.toLowerCase(); let month = g.name ? MONTHS.indexOf(g.name.toLowerCase()) + 1 : Number(g.mo), day = Number(g.d); const date = form === TIMES[1] && day <= 12 && month <= 12 && day !== month && /^\d+[/ -]\d+[/ -]\d{4}/.exec(found[0])?.[0]      // it can be two days
    if (!g.name && (month > 12 || (date && first === 'month'))) [month, day] = [day, month]      // 12/24/2026: the month is the first
    const parts = [Number(g.y), month, day, half ? Number(g.h) % 12 + (half === 'pm' ? 12 : 0) : Number(g.h), Number(g.m), Number(g.s || 0)], check = new Date(Date.UTC(parts[0], month - 1, day))
    if (check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day || parts[0] < 1990 || parts[0] > 2100 || parts[3] > 23 || parts[4] > 59 || parts[5] > 59) continue
    const after = text.slice(found.index + found[0].length), z = BEHIND.exec(after).groups, plus = z.plus || z.iso || z.whole, hours = plus ? Number(plus.slice(1)) : 99, minutes = Number(z.rest || z.more || 0), away = hours < 15 && minutes < 60
    const zone = away ? 'UTC' : ZONES[g.zone?.toUpperCase()] || ZONES[z.zone] || null, beside = zone ? null : BESIDE.exec(after), other = beside && whenIn(beside[1], first); if (other?.zone) return other
    return { at: moment(parts, zone) - (away ? (plus[0] === '-' ? -1 : 1) * (hours * 60 + minutes) * 60000 : 0), zone: !!zone, order: date && !first ? 'The date ' + date + ' can be two days. The first number was taken as the day: ' + check.toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }) + '.' : null }
  }
  return null
}
const timeIn = (text) => whenIn(text)?.at ?? null

/** The blinds and the ante in the first lines of a hand: "(50/100)", "$0.50/$1.00", "(50/100 ante 10)", "(10/50/100)". [small, big, ante], as far as they are there. Both blinds can be equal, when no other numbers look like blinds. */
function stakesIn(game) {
  const text = game.split('\n').filter((x) => !/number of players/i.test(x)).join('\n').replace(/\b(?:19|20)\d\d[/.-]\d{1,2}[/.-]\d{1,2}\b|\b\d{1,2}[/.-]\d{1,2}[/.-](?:19|20)\d\d\b|\b\d{1,2}:\d\d(?::\d\d)?\b/g, ' ')
  const all = [...text.matchAll(EVERY)], slash = (i) => i + 1 < all.length && /^\s*\/\s*$/.test(text.slice(all[i].index + all[i][0].length, all[i + 1].index)); let equal = null
  for (let i = 0; i < all.length; i++) {
    if (!slash(i)) continue
    const at = all[i].index, list = all.slice(i, i + (slash(i + 1) ? 3 : 2)).map((m) => m[0]), point = pointOf(list), [a, b, c] = list.map((x) => numberIn(x, point)), named = () => { const ante = new RegExp('\\bante\\b\\W{0,3}(' + MONEY + ')', 'iu').exec(text.slice(at)); return ante ? [...list, ante[1]] : list }; i += list.length - 1
    if (c === undefined) { if (a < b) return named(); if (a === b && a) equal ||= named() }
    else if (b < c && (a >= b || Math.abs(c - 2 * b) <= Math.abs(b - 2 * a))) return [list[1], list[2], list[0]]; else if (a < b) return list      // ante/small/big, or small/big/ante
    else if (a === b && a) equal ||= list; else if (b === c && b) equal ||= [list[1], list[2], list[0]]
  }
  return equal || []
}

// ---------------------------------------------------------------- one hand of a text

/** What writeText() says at the end of a hand about its game, because no usual text says it: see rulesIn(). */
const RULE = /^game: (prizes|other tables|rake) (.+)$/i
/** The rules of a game that stand beside a hand, checked as in every situation. null: they are not right, so nobody knows them, and every review says so. */
const ruled = (x) => { try { return money(x) } catch (e) { if (e.name !== 'UserError') throw e; return null } }

/** Everything that stands in the lines of one hand, in their order, without judging it: who sits where, what was said about the game, and what happened. */
function gather(lines, from, to) {
  const s = { from, seats: new Map(), head: [], events: [], posts: [], cards: new Map(), dealt: [], inside: new Set(), collected: [], told: [], back: [], button: null, me: null, rake: null, fees: [], board: null, unfinished: false, rules: {} }, first = Math.min(to, from + MOST.before); let n = from, over = false, size = 0
  const button = (line) => { const m = /\bseat\s*#?\s*(\d{1,2})\s+is\s+(?:the\s+)?(?:button|dealer)\b/i.exec(line) || /\b(?:button|dealer)\b(?:\s+is)?\s*:?\s*(?:in|at)?\s*seat\s*#?\s*(\d{1,2})\b/i.exec(line); if (m) s.button = Number(m[1]); return !!m }
  for (; n < first && !SEAT.test(lines[n]); n++) if (lines[n]) { if (s.head.length < MOST.head) s.head.push(lines[n]); button(lines[n]) }
  if (n === first) no(from, 'The seats of the players are missing in this hand.')
  for (; n < to; n++) {
    const line = lines[n]; if (!line) continue
    const m = SEAT.exec(line); if (!m) { if (button(line) || /^(?:table|total number)\b/i.test(line)) continue; break }
    const all = sumsIn(m[2]), x = all.filter((y) => /\bchips\b/i.test(y.more)).at(-1) || all.filter((y) => !/\bbount/i.test(y.more)).at(-1), name = x && m[2].slice(0, x.from).trim(), seat = Number(m[1])
    if (!name && [...s.seats.values()].some((p) => p.name.toLowerCase() === 'seat ' + seat)) break      // somebody has chosen this name
    if (!name) no(n, 'The chips of this player cannot be read.'); if (s.seats.has(seat)) no(n, 'There are two players at this seat.'); if (s.seats.size === MOST.seats) no(n, 'There are more than ' + MOST.seats + ' seats in this hand. The library knows tables with 2 to ' + SEATS + ' players.')
    const p = { seat, name, stack: x.text, n }; s.seats.set(seat, p); if (/\b(?:dealer|button)\b/i.test(m[2].slice(x.to))) s.button = seat; if (/\[me\]$/i.test(name)) s.me = p
  }
  const byLength = [...s.seats.values()].sort((a, b) => b.name.length - a.name.length)
  /** Whose line is this? [player, the rest of it]; the longest name first, because a name can begin like another one. fits: what the rest must look like. */
  const whose = (text, fits) => { for (const p of byLength) if (text.startsWith(p.name)) { const rest = text.slice(p.name.length); if (rest && !/^[\s:.]/.test(rest)) continue; const words = rest.replace(/^\s*[:.]?\s*/, ''); if (!fits || fits.test(words)) return [p, words] } return [null, text] }
  const own = (p, text, at) => {
    const cards = cardsIn(text).find((list) => list.length === 2); if (!cards) return false; const old = s.cards.get(p); if (old && !(old.includes(cards[0]) && old.includes(cards[1]))) no(at, 'The text gives this player other cards than before.')
    if (cards[0] === cards[1] || [...s.cards].some(([q, list]) => q !== p && list.some((c) => cards.includes(c)))) no(at, TWO); s.cards.set(p, cards); return true
  }

  /** A line about what a player does. */
  const act = (p, text, at) => {
    // the brackets of cards are no money, and neither is the number of a side pot
    const words = text.toLowerCase(), amounts = moneyIn(text.replace(/\[[^\][]*\]/g, (x) => (cardsIn(x).length ? ' ' : x)).replace(/#\s*\d+|\bpot[\s-]?\d+\b/gi, ' ')), all = /\ball[\s-]?in\b/.test(words), is = (form) => form.test(words)
    const event = (type, more) => { if (s.events.length >= MOST.actions) no(at, TOO_MANY); s.events.push({ p, type, text: null, all, n: at, ...more }) }, much = () => { if (!amounts.length) no(at, 'The text does not say how much this player bets here.') }
    s.inside.add(p)
    if (is(/^(?:posts?|straddles?|small blind|big blind|antes?|pays?|paid|puts?)\b/)) {
      // "small & big blinds $1.50", "dead blind $0.50", only "posts $1": who is new at the table or has missed a blind pays one out of turn (late). What it is follows from the sum
      const ante = is(/\bantes?\b/), sb = is(/\bsmall blind\b|\bsb\b/), bb = is(/\bbig blind\b|\bbb\b/), missed = (sb && bb) || is(/\b(?:dead|missed|returning|both|blinds|out of position)\b|small\s*(?:&|and|\+|\/)\s*big/), kind = missed ? 'late' : ante ? 'ante' : is(/\bstraddle/) ? 'straddle' : sb ? 'sb' : bb ? 'bb' : is(/^posts?\b/) ? 'late' : null
      if (!kind || !amounts.length || (missed && ante)) no(at, VAGUE)
      for (const x of kind === 'late' ? amounts : amounts.slice(0, 1)) s.posts.push({ p, kind, text: x, all, n: at, dead: !bb && (sb || is(/\bdead\b/)), vague: kind === 'late' && !missed })
    } else if (is(/^folds?\b/)) { own(p, text, at); event('fold') } else if (is(/^checks?\b/)) event('check')
    else if (is(/^calls?\b/)) event('call', { text: amounts[0] ?? null })
    else if (is(/^bets?\b/)) { much(); event('raise', { text: amounts[0], bet: true }) }
    else if (is(/^(?:re-?)?raises?\b/) || (is(/^all[\s-]?in\s*\(raise\)/) && amounts.length)) { much(); const to = words.search(/\bto\b/); event('raise', { text: amounts.at(-1), to: to >= 0 && /\d/.test(words.slice(to)) }) }
    else if (is(/^(?:is |goes |was )?all[\s-]?in\b/)) event('all-in', { text: amounts[0] ?? null })
    else if (is(/^set dealer\b/)) s.button = p.seat
    else if (is(/\buncalled\b/)) { if (amounts.length) s.back.push({ p, text: amounts[0], n: at }) }
    else if (is(/^(?:collect|wins?\b|won\b|hand result)/)) { if (amounts.length && !is(/\b(?:bount|tourn|jackpot|prize|place|ticket|cash\s?out|insurance)/)) (over ? s.told : s.collected).push({ p, text: amounts[0], n: at }) }
    else own(p, text, at)
  }

  for (; n < to; n++) {
    const line = lines[n]; if (!line) continue
    size += line.length + 1; if (size > MOST.letters) { if (!over && !s.collected.length) no(n, 'This hand is longer than any hand can be.'); break }      // behind the end of a hand anything can stand
    const seat = over && SEAT.exec(line), sitting = seat && s.seats.get(Number(seat[1])), [p, text] = whose(line, ACTION)
    if (sitting && seat[2].startsWith(sitting.name)) {
      const rest = seat[2].slice(sitting.name.length), won = new RegExp('\\b(?:won|wins|collected)\\b[^\\d\\p{Sc}]{0,12}(' + MONEY + ')', 'iu').exec(rest); own(sitting, rest, n); if (won) s.told.push({ p: sitting, text: won[1], n })
      if (s.button === null && /\((?:button|dealer)\)/i.test(rest)) s.button = sitting.seat
      continue
    }
    if (p) { act(p, text, n); continue }
    const rule = (over || s.unfinished) && RULE.exec(line); if (rule) { const name = rule[1].toLowerCase(); s.rules[name] = (s.rules[name] ? s.rules[name] + ', ' : '') + rule[2]; continue }
    if (/^(?:\*{2,}|-{3,})|^(?:flop|turn|river)\b\W*\[/i.test(line)) {
      const word = line.toLowerCase(), one = word.search(/\b(?:first|second|third|1st|2nd|3rd)\b/); if (/\btwice\b/.test(word) || (one >= 0 && /\b(?:flop|turn|river|board|show\s?down)\b/.test(word.slice(one)))) no(n, TWICE)
      if (/\bsummary\b/.test(word)) over = true
      else if (/\bnot finished\b/.test(word)) s.unfinished = true
      else if (!over) { const street = /\bpre\W?\s?flop\b/.test(word) ? 0 : ['flop', 'turn', 'river'].findIndex((x) => new RegExp('\\b' + x + '\\b').test(word)) + 1; if (street) s.events.push({ street, cards: cardsIn(line).flat(), n }) }
      continue
    }
    const dealt = /^dealt to\s*:?\s*(.*)$/i.exec(line), back = /^uncalled bet\b(.*)\breturned to\s+(.*)$/i.exec(line)
    if (dealt) { const [who, rest] = whose(dealt[1]); if (who) { s.inside.add(who); s.dealt.push({ p: who, open: own(who, rest, n) }) } }
    else if (back) { const [who] = whose(back[2]), [x] = moneyIn(back[1]); if (who && x) s.back.push({ p: who, text: x, n }) }
    else if (/^(?:total pot|rake)\b/i.test(line)) {
      const rake = new RegExp('\\brake\\b\\W{0,3}(' + MONEY + ')', 'iu').exec(line); if (rake) s.rake = { text: rake[1], n }
      for (const part of line.split('|').slice(1)) if (!/\brake\b/i.test(part)) s.fees.push(...moneyIn(part).map((text) => ({ text, n })))      // what some places take besides, for a jackpot for example
    } else if (/^board\b.*\[/i.test(line)) s.board = { cards: cardsIn(line).flat(), n }
    else if (whose(line)[0]) continue                                                                            // what somebody says, or that somebody leaves
    else if (/\b(?:run|ran|dealt) (?:it )?twice\b/i.test(line) && !/["“]/.test(line)) no(n, TWICE)
    else button(line)
  }
  return s
}

/** What a raise with a single number means: what is added to the own bet, the new bet, or how much is on top of the last bet. The likeliest first. AHEAD: so many hands are asked at most what is meant, once in a text. */
const READINGS = ['added', 'to', 'by'], AHEAD = 20
/** What the clear hands of a text have shown about the unclear ones, because a text says a thing the same way everywhere: how often each reading was the only one that fits, and whether chips that nobody called count as won. */
const habits = () => ({ added: 0, to: 0, by: 0, counted: false, asked: false })
/** What the user must know about a hand that was read. RAISES also stands beside the hand itself. */
const RAISES = 'The raises in this text can be meant in more than one way. Please compare the pot.', VAGUE = 'It is not clear what this player pays here.', CLOCKS = 'The time zone of this text is not known. Its times were read as on the clock of this PC.'

/**
 * The hand of these lines: { made (what complete() of walk.js gives), about (what else is known), reading (what its raises with a single number were taken for), unsure (can it also have been another hand?), notes (what the user must know: [[what it is about, sentence], …]) }.
 * habit: see habits(); first: see firstIn(). Throws Unreadable.
 */
function readLines(lines, from, to, number, habit = habits(), first = null) {
  const s = gather(lines, from, to), head = s.head.join('\n'), game = s.head.filter((x) => !/^table\b/i.test(x)).join('\n'), tournament = TOURNAMENT.test(game)
  if (OTHER_GAMES.test(game) || !HOLDEM.test(game)) no(from, "This is not Texas hold'em. The library knows only no-limit hold'em.")
  if (LIMITED.test(game) && !NO_LIMIT.test(game)) no(from, "This is not no-limit hold'em. The library knows no other kind.")

  // who is in the hand: everybody who does something in it. Others sit out, or wait for the next hand
  const players = [...s.seats.values()].filter((p) => s.inside.has(p)).sort((a, b) => a.seat - b.seat), seat = new Map(), n2 = players.length === 2
  if (players.length < 2) no(from, 'Fewer than two players take part in this hand, or its lines cannot be read.')
  if (players.length > SEATS) no(from, 'There are ' + players.length + ' players in this hand. The library knows tables with 2 to ' + SEATS + ' players.')
  players.forEach((p, i) => seat.set(p, players.at(-1).seat <= SEATS && players[0].seat > 0 ? p.seat - 1 : i))      // a table with nine or ten seats: those who are there move together

  // the size of a chip: one factor for the whole hand makes whole numbers of all sums
  const written = stakesIn(game), sums = [...players.map((p) => ({ text: p.stack, n: p.n })), ...[...s.posts, ...s.events, ...s.collected, ...s.told, ...s.back, s.rake].filter((x) => x?.text), ...s.fees, ...written.map((text) => ({ text, n: from }))], point = pointOf(sums.map((x) => x.text)), value = (x) => numberIn(x, point)
  const behind = (x) => (point ? (bare(x).split(point)[1] || '').length : 0), theSum = ({ text }) => 'The sum ' + (text.length > MOST.sum ? text.trim().slice(0, MOST.sum) + '…' : text.trim()), odd = sums.find(({ text }) => text.length > MOST.sum || !Number.isFinite(value(text)) || behind(text) > MOST.digits); if (odd) no(odd.n, theSum(odd) + ' cannot be read.')
  const digits = sums.reduce((a, x) => Math.max(a, behind(x.text)), 0), sign = players.map((p) => /\p{Sc}/u.exec(p.stack)?.[0]).find(Boolean) || '', cents = Math.max(digits, sign ? 2 : 0), of = (kind) => s.posts.filter((x) => x.kind === kind)
  // the two blinds are those of the first players after the button. Everybody else who pays one pays it out of turn, and only in a cash game there is that
  const told = s.button === null ? null : s.seats.get(s.button), next = (p, by) => players[(players.indexOf(p) + by + players.length) % players.length], due = (list, p) => list.find((x) => x.p === p) || list[0], small = due(of('sb'), seat.has(told) && next(told, n2 ? 0 : 1)), big = due(of('bb'), small && next(small.p, 1)), [straddle, twice] = of('straddle')
  const late = s.posts.filter((x) => !['ante', 'straddle'].includes(x.kind) && x.p !== small?.p && x.p !== big?.p), [odd1] = late
  if (twice || (odd1 && tournament)) no((twice || odd1).n, 'More than one player pays this blind. The library has no place for that.')
  if (odd1 && (!small || !big)) no(odd1.n, odd1.vague ? VAGUE : 'A player pays a missed blind here, but nobody pays the ' + (small ? 'big' : 'small') + ' blind. The library has no place for that.')
  // two equal numbers in the first line are the blinds only when nobody who had chips left has paid another one
  const left = (x) => x && Math.abs(value(x.p.stack) - sum(s.posts.filter((y) => y.p === x.p).map((y) => value(y.text)))) > 1e-9, stakes = written.length && value(written[0]) === value(written[1]) && [small, big].some((x) => left(x) && value(x.text) !== value(written[1])) ? [] : written
  let factor = 10 ** cents; const blind = Math.max(0, ...[big?.text, stakes[1]].filter(Boolean).map(value)); while (blind > 0 && blind * factor < 20 && factor < 1e9) factor *= 10
  const chips = (x) => Math.round(value(x) * factor), large = sums.find((x) => !whole(chips(x.text))); if (large) no(large.n, theSum(large) + ' is larger than the library can count.')
  const before = new Map(players.map((p) => [p, chips(p.stack)])), antes = of('ante'), unit = factor > 1 || sign ? { factor, sign, grain: factor / 10 ** cents } : undefined, say = (x) => shown(x, unit)
  for (const p of players) if (!before.get(p)) no(p.n, 'This player takes part in the hand, but has no chips.')

  // the blinds are what was paid. Who had not enough for a whole one paid less, and then the first line knows
  const posted = new Map(); for (const x of s.posts) posted.set(x.p, (posted.get(x.p) || 0) + chips(x.text))
  const paid = (p) => posted.get(p) || 0, broke = players.some((p) => paid(p) === before.get(p)), wrong = s.posts.find((x) => x.all && paid(x.p) !== before.get(x.p))
  if (wrong) no(wrong.n, wrong.p.name + ' is all-in in the text, but would have ' + say(before.get(wrong.p) - paid(wrong.p)) + ' left here.')
  const size = (post, told, name) => {
    if (!post && !broke) no(from, 'Nobody pays the ' + name + ' blind in this hand. The library has no place for that.')
    if (post && paid(post.p) < before.get(post.p)) return chips(post.text)
    if (told === undefined || (post && chips(told) < chips(post.text))) no(post ? post.n : from, 'It is not known how large the ' + name + ' blind is: the player who pays it had not enough chips, and the first line of the hand does not say it.')
    return chips(told)
  }
  const bb = size(big, stakes[1], 'big'), sb = size(small, stakes[0], 'small'), posts = [...Map.groupBy(late, (x) => x.p)].map(([p, list]) => {
    const got = sum(list.map((x) => chips(x.text))), all = paid(p) === before.get(p), dead = list.every((x) => x.dead), live = got > bb ? bb : dead || (got === sb && sb < bb && list.every((x) => x.kind === 'late')) ? 0 : got
    if (!(got === sb + bb || got === (live ? bb : sb) || (all && got < (dead ? sb : sb + bb)))) no(list[0].n, list[0].vague ? VAGUE : p.name + ' pays ' + say(got) + ' as a missed blind here, but ' + (dead ? say(sb) : say(bb) + ', ' + say(sb) + ' or both') + ' would be right.')
    return { seat: seat.get(p), live, dead: got - live }
  })
  const only = big && antes.length <= 1 && (antes[0]?.p ?? big.p) === big.p
  // the ante is what was paid. When those who pay it had not enough for a whole one, the first line knows it
  const most = Math.max(0, ...antes.map((x) => chips(x.text))), short = (p) => paid(p) === before.get(p), named = stakes[2] ? chips(stakes[2]) : 0, ante = named > most && (antes.length ? antes.every((x) => short(x.p)) : big && short(big.p)) ? named : most

  // the button is before the player who pays the small blind (with two players it is this player). In the text it can also lie at an empty seat
  const dealer = small ? (n2 ? small.p : next(small.p, -1)) : seat.has(told) ? told : big ? next(big.p, n2 ? -1 : -2) : null
  if (!dealer) no(from, 'It is not known who has the dealer button.')
  if (small && seat.has(told) && told !== dealer && !n2) no(small.n, 'The small blind is not paid by the first player after the dealer button. The library has no place for that.')

  const raw = { sb, bb, ante, anteType: !ante ? 'none' : only ? 'big' : 'each', straddle: straddle ? chips(straddle.text) : 0, ...(posts.length && { posts }), dealer: seat.get(dealer), you: null, board: [], actions: [], ...(unit && { unit }),
    players: players.map((p) => ({ seat: seat.get(p), before: before.get(p), cards: s.cards.get(p) || null, ...nameIn(p.name) })) }
  const player = new Map(players.map((p) => [seat.get(p), p])), where = []; let unclear = false, counted = habit.counted      // where: the line of each action; unclear: was there a raise with a single number? counted: did chips that nobody called count as won?
  /** What the rules say about a hand stands with the line of the action it is about. */
  const judged = (f, last) => { try { return f() } catch (e) { if (e.code !== 'impossible') throw e; return no(e.step === null ? last : where[e.step] ?? last, e.message) } }
  const start = judged(() => begin(raw), straddle ? straddle.n : from), hidden = new Set([...s.cards].filter(([p]) => seat.has(p)).flatMap(([, list]) => list))
  for (const p of players) {      // what everybody has paid before the cards must be what the rules ask for
    const due = start.p[seat.get(p)], mine = s.posts.filter((x) => x.p === p), dead = posts.find((x) => x.seat === seat.get(p))?.dead || 0
    for (const [list, want, name] of [[mine.filter((x) => x.kind === 'ante'), due.antePaid - dead, 'ante'], [mine.filter((x) => x.kind !== 'ante'), due.bet + dead, 'blind']]) { const got = sum(list.map((x) => chips(x.text))); if (got !== want) no(list[0]?.n ?? from, p.name + (got ? ' pays ' + say(got) : ' pays nothing') + ' as ' + (name === 'ante' ? 'an ante' : 'a blind') + ' here, but ' + (want ? say(want) + ' would be right.' : 'nothing was due.')) }
  }
  const last = (s.collected[0] || s.told[0] || s.events.at(-1))?.n ?? from      // where the end of the hand stands

  /** Plays what happened. reading: what a raise with a single number means. */
  const play = (reading) => {
    const L = begin(raw), actions = [], board = [], prove = (action, n) => { where[actions.length] = n; judged(() => complete({ ...raw, board, actions: [...actions, action], unfinished: true }), n); no(n, 'This cannot have happened at this place.') }; where.length = 0
    for (const e of s.events) {
      if (e.street) {
        const need = e.street === 1 ? 3 : 1, cards = e.street === 1 ? e.cards.slice(0, 3) : e.cards.slice(-1)
        if (L.status === 'betting') no(e.n, 'The ' + STREETS[e.street] + ' comes too early: it is the turn of ' + player.get(L.actor).name + '.')
        if (L.status !== 'awaiting-board' || L.street !== e.street - 1) no(e.n, 'The ' + STREETS[e.street] + ' does not belong here.')
        if (cards.length !== need || new Set([...board, ...cards]).size !== board.length + need) no(e.n, 'The cards of the ' + STREETS[e.street] + ' cannot be read.')
        if (cards.some((c) => hidden.has(c))) no(e.n, TWO)
        L.dealBoard(cards); board.push(...cards); continue
      }
      const mine = seat.get(e.p); if (e.type === 'all-in' && !e.text && L.actor !== mine) continue      // only a remark about the action before
      if (L.status !== 'betting' || L.actor !== mine) prove({ seat: mine, type: e.type === 'all-in' ? 'raise' : e.type, amount: 0 }, e.n)
      const legal = L.legal(), p = L.p[mine], given = e.text === null ? null : chips(e.text), action = { seat: mine, type: e.type, amount: 0 }
      if (e.type === 'all-in') { if (given !== null && given !== p.stack && given !== p.bet + p.stack) no(e.n, e.p.name + ' has ' + say(p.stack) + ' here, not ' + say(given) + '.'); action.type = p.bet + p.stack > L.currentBet ? 'raise' : 'call'; if (action.type === 'raise') action.amount = p.bet + p.stack }
      if (e.type === 'raise') { const plain = e.to || (e.bet && !L.currentBet); unclear ||= !plain; action.amount = plain ? given : { added: p.bet + given, to: given, by: L.currentBet + given }[reading] }
      if (e.type === 'call' && given !== null && !legal.canCheck && given !== legal.callAmount && given !== p.bet + legal.callAmount) no(e.n, e.p.name + ' calls ' + say(given) + ', but ' + say(legal.callAmount) + ' would be right here.')
      if ((action.type === 'fold' && legal.canCheck) || (action.type === 'check' && !legal.canCheck) || (action.type === 'call' && legal.canCheck) || (action.type === 'raise' && (!legal.canRaise || action.amount < legal.minRaiseTo || action.amount > legal.maxRaiseTo))) prove(action, e.n)
      L.apply(action); where[actions.length] = e.n; actions.push(action)
      if (e.all && p.stack > 0) no(e.n, e.p.name + ' is all-in in the text, but would have ' + say(p.stack) + ' left here.')
    }
    // everybody is all-in: some texts give the missing shared cards only at the end
    if (L.status === 'awaiting-board' && s.board?.cards.length === 5 && board.every((c, i) => c === s.board.cards[i])) for (const [a, b] of [[0, 3], [3, 4], [4, 5]]) if (board.length === a) { const cards = s.board.cards.slice(a, b); try { L.dealBoard(cards) } catch { no(s.board.n, 'The shared cards cannot be read.') } board.push(...cards) }
    if (s.unfinished) return { ...raw, board, actions, unfinished: true }
    if (L.status === 'betting' || L.status === 'awaiting-board') judged(() => complete({ ...raw, board, actions }), s.events.at(-1)?.n ?? from)      // says what is missing
    return { ...raw, board, actions, ...won(L) }
  }

  /** Who got what: { winners, rake }. */
  const won = (L) => {
    const { pots, refunds } = L.pots(), pot = sum(pots.map((p) => p.amount)), back = new Map(refunds.map((r) => [player.get(r.seat), r.amount])), got = new Map()
    for (const x of s.back) if (chips(x.text) !== (back.get(x.p) || 0)) no(x.n, say(back.get(x.p) || 0) + ' was not called here, not ' + say(chips(x.text)) + '.')
    for (const x of s.collected.length ? s.collected : s.told) got.set(x.p, (got.get(x.p) || 0) + chips(x.text))
    const taken = s.rake ? chips(s.rake.text) : null, fees = sum(s.fees.map((x) => chips(x.text))), grain = 2 * (unit?.grain || 1)
    if (!got.size) { if (L.live.length > 1) { if (taken) no(last, 'The text does not say who won this hand.'); return { rake: 0 } } got.set(player.get(L.live[0]), pot - (taken || 0)) }
    counted = habit.counted
    if (!s.back.length && back.size) { counted ||= sum([...got.values()]) > pot; if (counted) for (const [p, x] of back) if ((got.get(p) || 0) >= x) got.set(p, got.get(p) - x) }
    const paidOut = sum([...got.values()]), rake = pot - paidOut
    if (rake < 0) no(last, 'The winners got ' + say(paidOut) + ', but there was only ' + say(pot) + ' in the pot.')
    if (taken !== null ? rake > taken + fees + grain || rake < taken - grain : rake > pot / 10 + grain) no(last, 'The pot does not add up: ' + say(pot) + ' was paid in, ' + say(paidOut) + ' was won' + (taken === null ? '.' : ', and ' + say(taken) + ' was taken as rake.'))
    return { rake, winners: [...got].filter(([, x]) => x > 0).map(([p, amount]) => ({ seat: seat.get(p), amount })).sort((a, b) => a.seat - b.seat) }
  }

  const open = s.dealt.filter((x) => x.open).map((x) => x.p), hero = s.me || (open.length === 1 ? open[0] : open.length ? open.find((p) => /^hero$/i.test(p.name)) : s.dealt.length === 1 ? s.dealt[0].p : null)
  const rake = /^(\d*\.?\d+)%(?:, at most (\d*\.?\d+) BB)?/.exec(s.rules.rake || ''), known = tournament ? s.rules.prizes && ruled({ kind: 'tournament', bb, prizes: s.rules.prizes, others: (s.rules['other tables'] || '').replaceAll(' BB', '') }) : rake && ruled({ kind: 'cash', bb, rakePercent: Number(rake[1]), rakeCapBB: Number(rake[2] || 0) })
  const when = whenIn(head, first), about = { ref: number, playedAt: when?.at ?? null, kind: tournament ? 'tournament' : 'cash', origin: 'import', hero: hero ? seat.get(hero) : null, rules: { rakePercent: tournament ? 0 : null, rakeCapBB: tournament ? 0 : null, ...(known && (tournament ? { prizes: known.prizes, others: known.others } : { rakePercent: known.rakePercent, rakeCapBB: known.rakeCapBB })) }, ...(unit && { unit }) }
  const fits = []; let made = null, problem = null, unsure = false
  for (const reading of READINGS.slice().sort((a, b) => habit[b] - habit[a])) {
    try { const m = judged(() => complete(play(reading)), last); fits.push(reading); if (!made) { made = m; habit.counted = counted } unsure ||= m.hand.actions.some((a, i) => a.amount !== made.hand.actions[i]?.amount) } catch (e) { if (!(e instanceof Unreadable)) throw e; if (!problem || e.n > problem.n) problem = e }      // the reading that comes furthest is the likely one
    if (!unclear) break
  }
  if (!made) throw problem
  if (unclear && fits.length === 1) habit[fits[0]]++
  return { made, about, unsure, reading: fits[0], notes: [...(when && !when.zone ? [['zone', CLOCKS]] : []), ...(when?.order ? [['order', when.order]] : []), ...(posts.length ? [['late', LATE]] : [])] }
}
/** The name of a player, tidy. "Player 3" is what the app itself writes for somebody without a name. */
const nameIn = (x) => { const name = x.replace(/\s+/g, ' ').trim().slice(0, 60).trim(); return name && !/^player \d$/i.test(name) ? { name } : {} }

// ---------------------------------------------------------------- a whole text

/** Where the hands of a text begin: { starts: [{ from, to, number }], before: the first line that belongs to none, or -1, first: which number of a date is the day, see firstIn() }. */
function* split(lines) {
  const heads = [], starts = [], dates = new Set(); let before = -1
  for (let n = 0; n < lines.length; n++) { const line = lines[n], m = line && !NO_HEADER.test(line) && HEADER.exec(line); if (m) heads.push({ from: n, number: m[1] }); if (n % 1000 === 999) yield null }
  for (const [i, h] of heads.entries()) {
    const near = lines.slice(h.from, Math.min(heads[i + 1]?.from ?? lines.length, h.from + 25)), seat = near.findIndex((x, k) => k && SEAT.test(x)), seats = seat > 0, old = starts.at(-1)
    for (const x of near.slice(0, seats ? seat : 3)) dates.add(firstIn(x)); if (i % 200 === 199) yield null
    if (old && old.number === h.number && !(old.seats && seats)) { old.seats ||= seats; continue }      // another line about the same hand
    if (seats || !lines[h.from - 1]) starts.push({ ...h, seats })                                       // else it is a remark inside a hand
  }
  starts.forEach((h, i) => { h.to = starts[i + 1]?.from ?? lines.length })
  const end = starts[0]?.from ?? lines.length; for (let n = 0; n < end && before < 0; n++) if (lines[n]) before = n
  return { starts, before, first: dates.has('day') === dates.has('month') ? null : dates.has('day') ? 'day' : 'month' }
}
/** The lines of a text without what cannot be seen: marks at the start of a file, signs for the direction of writing, empty bytes of another way of writing letters. */
const tidy = (line) => line.slice(0, 2000).replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/(\d)[\u00a0\u2009\u202f](?=\d{3}(?!\d))/g, '$1').replace(/\s{2,}|[^\S ]/g, ' ').trim()      // not /\s+/: that takes ten times as long, and nothing else gets its turn meanwhile
function* linesOf(text) { const lines = text.split(/\r\n|\n|\r/); for (let n = 0; n < lines.length; n++) { if (lines[n]) lines[n] = tidy(lines[n]); if (n % 1000 === 999) yield null } return lines }
/** "(1 500 in chips)": a space between the thousands. Only when the seats are written like that, else it would be another number. */
const SPACED = /^seat\s*#?\s*\d+\s*:.*[([]\s*\p{Sc}?\s?\d{1,3}(?: \d{3})+(?:[.,]\d+)?\s*(?:\p{Sc}\s*)?(?:in chips\s*)?[)\]]/iu

/**
 * Reads a text, hand after hand: { line, made, about, notes } or { line, reason, error, over }. line counts from 1; made is what complete() of walk.js gives, about is what else is known (for take() of
 * hands.js), notes what the user must know about it, see readLines(). error: only when something went wrong that nobody has expected, for the log.
 * over: what comes after this is of no use either, also in the next parts of the same file, because it is a file of another kind or of a newer version.
 * In between it gives null: a moment at which the caller can rest, because everything else waits while a text is read.
 */
function* pieces(text) {
  let clean = text.replace(/^[\ufeff\ufffd]+/, ''); if (clean.includes('\0')) clean = clean.replaceAll('\0', '')
  const start = /\S/.exec(clean)?.[0]; if (start === '{' || start === '[') { yield* readJson(clean); return }
  const lines = yield* linesOf(clean), { starts, before, first } = yield* split(lines), habit = habits()
  if (before >= 0) yield { line: before + 1, reason: starts.length ? 'This is not the beginning of a hand.' : 'No hand was found here. A hand begins with a line like "Hand #123: Hold\'em No Limit (50/100)".' }
  const hand = ({ from, to, number }) => {
    try {
      if (lines.slice(from, Math.min(to, from + 25)).some((x) => SPACED.test(x))) for (let n = from + 1, size = 0; n < to && size < 2 * MOST.letters; n++) { lines[n] = lines[n].replace(/(?<![\d:/.,-])\d{1,3}(?: \d{3})+(?![\d:/-])/g, (x) => x.replaceAll(' ', '')); size += lines[n].length }
      const { made, about, unsure, reading, notes } = readLines(lines, from, to, number, habit, first)
      if (unsure && !READINGS.every((x) => (habit[x] > 0) === (x === reading))) { about.unsure = true; notes.push(['raises', RAISES]) }      // when only one meaning was ever clear in this text, it is that one here too
      return { line: from + 1, made, about, notes }
    } catch (e) { return refused(e, from + 1) }
  }
  for (const [i, start] of starts.entries()) {
    let found = hand(start)
    // a raise can mean several things, and no hand before this one has shown which: the next ones may show it
    if (found.about?.unsure && !habit.asked && !READINGS.some((x) => habit[x])) { habit.asked = true; for (const next of starts.slice(i + 1, i + 1 + AHEAD)) { yield null; hand(next) } found = hand(start) }
    yield found
  }
}
/** The same without the rests. */
function* read(text) { for (const x of pieces(text)) if (x) yield x }

// ---------------------------------------------------------------- the app's own form

/** One line for each hand, so that a damaged line costs only this hand. Between the lines stands a comma. */
const JSON_HEAD = '{"format":"' + FORMAT + '","version":' + VERSION + ',"hands":[\n', JSON_END = '\n]}\n'
const writeJson = ({ key, ...hand }, { names = true } = {}) => JSON.stringify(names ? hand : { ...hand, players: hand.players.map(({ name, ...p }) => p) })

function* readJson(text) {
  const lines = text.split('\n'), newer = 'This file was written by a newer version of EightMax Workbench.', filled = lines.filter((x) => x.trim()).length
  let all; try { all = JSON.parse(text) } catch { all = null }
  if (all !== null) {
    if (isObject(all) && Array.isArray(all.hands) && all.version > VERSION) { yield { line: 1, reason: newer, over: true }; return }
    const list = Array.isArray(all) ? all : Array.isArray(all.hands) ? all.hands : [all]; if (!list.length) yield { line: 1, reason: 'There is no hand in this file.' }
    const session = all.format === SESSION ? { config: all.session?.config, by: Map.groupBy(Array.isArray(all.decisions) ? all.decisions.filter(isObject) : [], (d) => d.table + '|' + d.hand) } : null
    if (session && (all.session?.source ?? 'simulator') !== 'simulator') { yield { line: 1, reason: 'This file holds hands of a bot platform. The app saves too little about them to play them again.', over: true }; return }
    for (const [i, x] of list.entries()) { if (i % 100 === 99) yield null; yield one(x, filled === list.length + 2 ? i + 2 : 1, session) }
    return
  }
  // damaged, a part of such a file, or one hand in each line: every line for itself
  let n = 0
  for (const x of lines) {
    n++; if (n % 1000 === 0) yield null
    const t = x.trim().replace(/,$/, ''), head = /^\{"format":"eightmax-workbench-hands","version":(\d+),"hands":\[$/.exec(t); if (!t || t === ']}' || t === ']' || t === '[') continue
    if (head) { if (head[1] > VERSION) { yield { line: n, reason: newer, over: true }; return } continue }
    let hand; try { hand = JSON.parse(t) } catch { yield { line: n, reason: 'This line is damaged.' }; continue }
    if (hand?.kind === 'session' && hand.source) { yield { line: n, reason: 'This is a file of the history. Hands of the history are kept on the page History.', over: true }; return }
    yield one(hand, n)
  }
}
/** session: what stands beside the hands in a file of the page History. */
function one(x, line, session = null) { try { const raw = session ? ofSession(x, session) : isObject(x) && x.format === RECORDED ? recorded(x) : fromJson(x); return { line, made: complete(raw), about: raw, notes: [...(raw.unsure ? [['raises', RAISES]] : []), ...(raw.posts?.length ? [['late', LATE]] : [])] } } catch (e) { return { ...refused(e, line), line } } }

/** The file that the page History saves, and the recorded hands of 6.4 to 6.6. */
const SESSION = 'eightmax-workbench-session', RECORDED = 'eightmax-workbench-recorded-hand'
/** A hand from a file of the page History: the kind of the game, its prizes, its rake and the player are found as for a hand that is kept there. hands.js needs this file first, so it is asked for only here. */
function ofSession(x, { config, by }) {
  fromJson(x); const { fromHistory } = require('./hands.js'); try { return fromJson(fromHistory({ hand: x, decisions: by.get(x.table + '|' + x.hand) || [], config: isObject(config) ? config : null })) } catch (e) { if (e.name !== 'UserError') throw e; return no(0, e.message) }
}
/**
 * A hand that Workbench 6.4 to 6.6 had recorded for its page "Solver analysis". Everything that is needed stands in it, only in other words: cards like "As", what somebody raises to as "to", and in
 * the winnings the chips that nobody had called. Who the user was is not said; hero is the player whose decision such a hand was made for, when there was one.
 */
function recorded(x) {
  const bad = (reason) => no(0, reason), cards = (list) => (Array.isArray(list) ? list.map((c) => cardOf(c) ?? -1) : null), all = (list) => listOf(list, MOST.actions, isObject), { game: g, result: r } = x
  if (x.version !== 1) bad('This hand was recorded in a form that this version of EightMax Workbench does not know.'); if (!isObject(g) || !all(x.players) || !all(x.actions) || !(r === null || isObject(r))) bad('This recorded hand is damaged.')
  const cup = g.classification === 'tournament', c = isObject(x.tournamentContext) ? x.tournamentContext : {}, left = listOf(c.otherStacks, 1e5, (y) => number(y, 0, 1e12)) ? c.otherStacks.slice().sort((a, b) => b - a) : [], total = listOf(c.payouts, 1000, (y) => number(y, 0, 1e15)) ? sum(c.payouts) : 0
  const others = [...Map.groupBy(left, new Set(left).size > 10 ? (y, i) => Math.floor(i * 10 / left.length) : (y) => y).values()].map((l) => ({ players: l.length, stackBB: Math.round(sum(l) / l.length / g.bb * 100) / 100 }))      // a situation has room for ten groups; similar stacks share one then
  const seats = x.players.filter((p) => p.dealtIn === true), rake = isObject(g.rake) ? { rakePercent: g.rake.percent, rakeCapBB: (g.rake.capsByPlayers?.[seats.length] ?? g.rake.cap ?? 0) / g.bb } : { rakePercent: 0, rakeCapBB: 0 }
  const raw = fromJson({ origin: 'import', kind: cup ? 'tournament' : 'cash', hero: x.actions[x.source?.scenario?.heroActionIndex]?.seat ?? null, sb: g.sb, bb: g.bb, ante: g.ante, anteType: { individual: 'each', 'big-blind': 'big' }[g.anteType] || 'none', straddle: x.straddleSeat >= 0 && isObject(g.straddle) ? g.straddle.amount : 0, dealer: x.button,
    board: cards(x.board), rake: r?.rake ?? 0, players: seats.map((p) => ({ seat: p.seat, before: p.startStack, cards: cards(p.holeCards) })), actions: x.actions.map((a) => ({ seat: a.seat, type: a.type, amount: a.to })), ...(r ? { winners: [] } : { unfinished: true }),
    rules: { ...rake, prizes: total > 0 ? c.payouts.filter((y) => y > 0).map((y) => Math.round(y / total * 1e5) / 1e3) : null, others: others.length ? others : null } })
  if (!r) return raw; if (!listOf(r.awards, MOST.seats, (y) => whole(y))) bad('The result of this hand cannot be read.')
  complete({ ...raw, unfinished: true }); const { refunds } = walk(raw).ledger.pots()      // first everything but the winners is looked at: walk() does not check stacks and blinds
  return { ...raw, winners: r.awards.map((amount, seat) => ({ seat, amount: amount - sum(refunds.filter((b) => b.seat === seat).map((b) => b.amount)) })).filter((w) => w.amount > 0) }
}

const number = (x, least, most) => typeof x === 'number' && x >= least && x <= most, words = (x, most) => typeof x === 'string' && x.length <= most, listOf = (x, most, fine) => Array.isArray(x) && x.length <= most && x.every(fine)
const JUDGED = ['best', 'fine', 'small', 'mistake', 'big'], DEEPEST = 40
/** Do lists lie inside each other more than so many times? Whatever writes them down again would not come to an end. */
const deeper = (x, left) => x !== null && typeof x === 'object' && (left === 0 || Object.values(x).some((y) => deeper(y, left - 1)))
/** A hand from a file can be anything. What is needed must be right; what only stands beside it is left out when it is not. */
function fromJson(x) {
  const bad = (reason) => no(0, reason)
  if (deeper(x, DEEPEST)) bad('This hand is damaged: too many lists lie inside each other.')
  if (isObject(x) && words(x.format, 80) && /^eightmax/i.test(x.format)) bad('The study library cannot read this kind of file ("' + x.format + '"). It comes from another part or another version of EightMax Workbench.')
  if (!isObject(x) || !listOf(x.players, 20, isObject) || !listOf(x.actions, Infinity, isObject) || !Array.isArray(x.board)) bad('This is not a hand of the study library.')
  if (x.actions.length > MOST.actions) bad(TOO_MANY)
  if (!x.actions.every((a) => ['fold', 'check', 'call', 'raise'].includes(a.type) && (a.type !== 'raise' || whole(a.amount, 1)))) bad('The actions of this hand cannot be read.')
  if (!x.actions.every((a) => whole(a.seat) && x.players.some((p) => p.seat === a.seat))) bad('This hand is damaged: an action has no player.')
  if (!x.players.every((p) => p.cards === null || p.cards === undefined || isCards(p.cards, 2)) || !isCards(x.board)) bad('The cards of this hand cannot be read.')
  if (!listOf(x.posts ?? [], SEATS, isObject)) bad('The blinds of this hand cannot be read.')
  if (x.unfinished !== true && !listOf(x.winners, SEATS, (w) => isObject(w) && whole(w.amount))) bad('The result of this hand cannot be read.')
  const r = isObject(x.rules) ? x.rules : {}, keep = (from, names, fine) => Object.fromEntries(names.filter((k) => fine(from[k])).map((k) => [k, from[k]])), time = (y) => Number.isSafeInteger(y) && y > 0
  const unit = isObject(x.unit) && whole(x.unit.factor, 1) && /^10{0,9}$/.test(String(x.unit.factor)) && words(x.unit.sign, 4) ? { factor: x.unit.factor, sign: x.unit.sign, grain: whole(x.unit.grain, 1) && x.unit.factor % x.unit.grain === 0 ? x.unit.grain : 1 } : null, game = { kind: x.kind === 'tournament' ? 'tournament' : 'cash', bb: x.bb }, paid = ruled({ ...game, prizes: r.prizes, others: r.others }), taken = (r.rakePercent ?? null) !== null && ruled({ ...game, rakePercent: r.rakePercent, rakeCapBB: r.rakeCapBB ?? 0 })
  const seen = isObject(x.seen) && Object.entries(x.seen).every(([s, list]) => /^[0-7]$/.test(s) && possible(list)), trust = seen && isObject(x.trust) && number(x.trust.z, 0, 5) && whole(x.trust.least, 1) && x.trust.least <= 1000 ? { z: x.trust.z, least: x.trust.least } : null
  const decision = (d) => isObject(d) && whole(d.seat) && ['cards', 'board', 'choices'].every((k) => Array.isArray(d[k])) && d.choices.every(isObject), judged = (d) => isObject(d) && whole(d.step) && d.step < x.actions.length && whole(d.seat) && (d.word === null || (JUDGED.includes(d.word) && [d.loss, d.lossBB].every((y) => y === undefined || number(y, 0, 1e9))))
  return {
    sb: x.sb, bb: x.bb, ante: x.ante, anteType: x.anteType, straddle: x.straddle, ...(x.posts?.length && { posts: x.posts.map(({ seat, live, dead }) => ({ seat, live, dead })) }), dealer: x.dealer, you: whole(x.you) ? x.you : null, board: x.board, rake: x.rake, ...(x.unfinished === true ? { unfinished: true } : { winners: x.winners.length ? x.winners.map(({ seat, amount }) => ({ seat, amount })) : null }), ...(unit && { unit }),
    players: x.players.map((p) => ({ seat: p.seat, before: p.before, cards: p.cards ?? null, ...(words(p.name, 200) && nameIn(p.name)) })), actions: x.actions.map((a) => ({ seat: a.seat, type: a.type, amount: a.type === 'raise' ? a.amount : 0, ...('ms' in a && { ms: a.ms }) })),
    origin: x.origin, hero: x.hero, kind: x.kind, rules: { rakePercent: taken ? taken.rakePercent : null, rakeCapBB: taken ? taken.rakeCapBB : null, ...keep(r, ['straddle'], (y) => number(y, 0, 1e9)), prizes: paid?.prizes ?? null, others: paid?.others ?? null },
    ...keep(x, ['title', 'note'], (y) => words(y, 5000)), tags: Array.isArray(x.tags) ? x.tags.filter((y) => words(y, 200)).slice(0, 20) : [], star: x.star === true, ...keep(x, ['addedAt', 'playedAt', 'startedAt', 'endedAt'], time), ...keep(x, ['source', 'session', 'mode'], (y) => words(y, 60)), ...keep(x, ['table', 'hand'], (y) => y === null || whole(y)),
    ...(x.unsure === true && { unsure: true }), ...(words(x.ref, 40) && /^[A-Z]{0,4}\d[\d-]*$/i.test(x.ref) && { ref: x.ref }), ...(seen && { seen: x.seen }), ...(trust && { trust }), decisions: listOf(x.decisions, 500, decision) ? x.decisions : [], review: isObject(x.review) && listOf(x.review.decisions, 2000, judged) ? x.review : null,
  }
}

// ---------------------------------------------------------------- writing

const inBrackets = (cards) => '[' + cards.map(nameOfCard).join(' ') + ']'
/** What is known about the game and stands in no usual text: the prizes and the players at other tables of a tournament, the rake of a cash game. Other programs pass over these lines, this one reads them again. Long lists get several lines, because a long line is cut when it is read. */
function rulesIn(h) {
  const { prizes, others, rakePercent = null, rakeCapBB } = h.rules || {}, out = []
  if (h.kind !== 'tournament') return rakePercent === null ? out : ['Game: rake ' + rakePercent + '%' + (!rakePercent ? '' : rakeCapBB ? ', at most ' + rakeCapBB + ' BB' : ', no limit')]
  const list = prizes || (['simulator', 'you'].includes(h.origin) ? [100] : []); for (let i = 0; i < list.length; i += 50) out.push('Game: prizes ' + list.slice(i, i + 50).map((x) => x + '%').join(', '))      // the simulator plays without prizes for the first place
  if (prizes && others) out.push('Game: other tables ' + others.map((g) => g.players + ' x ' + g.stackBB + ' BB').join(', ')); return out
}
/**
 * One hand in the line-by-line form. number: what stands behind "Hand #". names: with the names of the players, when they are known; else everybody is
 * "Player 1" to "Player 8". The player a hand is about is the one in the line "Dealt to"; cards of others stand where they folded or showed them.
 */
function writeText(h, number, { names = false } = {}) {
  const out = [], say = (...parts) => out.push(parts.join('')), x = (n) => shown(n, h.unit), used = new Set()
  const all = h.players.map((p) => { const name = names && p.name && !used.has(p.name) ? p.name : 'Player ' + (p.seat + 1); used.add(name); return { ...p, name, paid: p.ante + p.blind, bet: p.blind, fold: null, late: h.posts?.find((y) => y.seat === p.seat) } }), at = new Map(all.map((p) => [p.seat, p])), hero = at.get(h.hero ?? -1)
  const after = [...all.filter((p) => p.seat > h.dealer), ...all.filter((p) => p.seat <= h.dealer)], cards = (p) => (p.cards ? ' ' + inBrackets(p.cards) : ''), end = (p) => (p.paid === p.before ? ' and is all-in' : '')
  say('Hand #', number, ': ', h.kind === 'tournament' ? 'Tournament, ' : '', "Hold'em No Limit (", x(h.sb), '/', x(h.bb), h.ante ? ' ante ' + x(h.ante) : '', ') - ', new Date(h.playedAt).toISOString().slice(0, 19).replaceAll('-', '/').replace('T', ' '), ' UTC')
  say("Table 'Study library' ", SEATS, '-max Seat #', h.dealer + 1, ' is the button'); for (const p of all) say('Seat ', p.seat + 1, ': ', p.name, ' (', x(p.before), ' in chips)')
  for (const p of after) { const ante = p.ante - (p.late?.dead || 0); if (ante) say(p.name, ': posts the ante ', x(ante), ante === p.before ? ' and is all-in' : '') }
  for (const [name, p] of [['small blind', all.find((p) => p.position.endsWith('SB'))], ['big blind', all.find((p) => p.position === 'BB')], ['straddle', h.straddle && all.find((p) => p.blind === h.straddle)]]) if (p?.blind) say(p.name, ': posts ', name, ' ', x(p.blind), end(p))
  for (const p of after) if (p.late) say(p.name, ': posts ', p.late.dead ? (p.late.live ? 'small & big blinds ' : 'small blind ') : 'big blind ', x(p.late.live + p.late.dead), end(p))
  say('*** HOLE CARDS ***'); if (hero) say('Dealt to ', hero.name, cards(hero))

  let street = 0, top = Math.max(h.bb, h.straddle)
  const open = (to) => { while (street < to) { street++; top = 0; for (const p of all) p.bet = 0; const now = h.board.slice(0, CARDS[street]); say('*** ', STREETS[street].toUpperCase(), ' *** ', street === 1 ? inBrackets(now) : inBrackets(now.slice(0, -1)) + ' ' + inBrackets(now.slice(-1))) } }
  for (const a of h.actions) {
    open(STREETS.indexOf(a.street)); const p = at.get(a.seat); p.paid += a.paid; p.bet += a.paid; if (a.type === 'fold') p.fold = street
    say(p.name, ': ', a.type === 'fold' ? 'folds' + (p === hero ? '' : cards(p)) : a.type === 'check' ? 'checks' : a.type === 'call' ? 'calls ' + x(a.paid) : top ? 'raises ' + x(p.bet - top) + ' to ' + x(p.bet) : 'bets ' + x(p.bet), a.allIn ? ' and is all-in' : ''); top = Math.max(top, p.bet)
  }
  open(CARDS.indexOf(h.board.length)); const live = after.filter((p) => p.fold === null), others = live.filter((p) => p !== hero)
  if (h.unfinished) {
    for (const p of others) if (p.cards) say(p.name, ': shows', cards(p)); else if (!p.paid && !h.actions.some((a) => a.seat === p.seat)) say(p.name, ': has not acted yet')
    say('*** NOT FINISHED ***'); rulesIn(h).forEach((x) => say(x)); return out.join('\r\n') + '\r\n'
  }
  const won = new Map(h.winners.map((w) => [w.seat, w.amount])), made = (p) => madeOf(strength(p.cards, h.board))
  for (const p of all) { const back = p.stack - p.before + p.paid - (won.get(p.seat) || 0); if (back) say('Uncalled bet (', x(back), ') returned to ', p.name) }
  if (h.showdown) { say('*** SHOW DOWN ***'); for (const p of live) say(p.name, ': ', p.cards ? 'shows' + cards(p) + ' (' + made(p) + ')' : 'mucks hand') }
  for (const p of after) if (won.has(p.seat)) say(p.name, ' collected ', x(won.get(p.seat)), ' from pot')
  if (!h.showdown) for (const p of others) if (p.cards) say(p.name, ': shows', cards(p))
  say('*** SUMMARY ***'); say('Total pot ', x(h.rake + sum([...won.values()])), ' | Rake ', x(h.rake)); if (h.board.length) say('Board ', inBrackets(h.board))
  for (const p of all) {
    const got = won.has(p.seat) ? ' (' + x(won.get(p.seat)) + ')' : null
    say('Seat ', p.seat + 1, ': ', p.name, p.seat === h.dealer ? ' (button)' : p.position === 'SB' ? ' (small blind)' : p.position === 'BB' ? ' (big blind)' : '', ' ',
      p.fold !== null ? 'folded ' + ['before the Flop', 'on the Flop', 'on the Turn', 'on the River'][p.fold] : h.showdown && p.cards ? 'showed' + cards(p) + (got ? ' and won' + got : ' and lost') + ' with ' + made(p) : got ? 'collected' + got : 'mucked')
  }
  rulesIn(h).forEach((x) => say(x)); return out.join('\r\n') + '\r\n'
}

const COLUMNS = ['Time (UTC)', 'Id', 'Title', 'From', 'Game', 'Position', 'Own cards', 'Shared cards', 'Players', 'Pot (BB)', 'Result (BB)', 'Largest mistake (BB)', 'How it ended', 'Star', 'Tags', 'Note']
/** On a PC that writes "0,5", the spreadsheet programs expect a semicolon between the columns, and otherwise put a whole line into one cell. */
const HALF = (0.5).toLocaleString() === '0,5'
/** A table for a spreadsheet: head() and line(h, note), h as it stands in the list. A cell that begins like a formula gets a mark, because the words of the user must stay words. */
function csv({ comma = HALF, origins = {}, kinds = {} } = {}) {
  const between = comma ? ';' : ',', cell = (x) => { const s = x === null || x === undefined ? '' : typeof x === 'number' ? String(x).replace('.', comma ? ',' : '.') : /^[=+\-@\t\r]/.test(x) ? "'" + x : x; return /[",;\r\n]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s }, line = (list) => list.map(cell).join(between) + '\r\n', cards = (list) => list?.map(nameOfCard).join(' ')
  return { head: () => '\ufeff' + line(COLUMNS), line: (h, note) => line([new Date(h.playedAt).toISOString().slice(0, 19).replace('T', ' '), h.id, h.title, origins[h.origin] || h.origin, kinds[h.kind] || h.kind, h.hero?.position, cards(h.hero?.cards), cards(h.board), h.players, h.potBB, h.hero?.resultBB, h.loss, h.text, h.star ? 'yes' : '', h.tags.join('; '), note]) }
}

module.exports = { read, pieces, writeText, writeJson, csv, timeIn, whenIn, stakesIn, pointOf, ZONES, RAISES, FORMAT, VERSION, JSON_HEAD, JSON_END, COLUMNS }
