'use strict'
// Hands as text: reading the line-by-line form in which many poker programs write finished hands, and writing it; the app's own complete form
// (JSON), and a table for a spreadsheet. The form is recognised by its lines, not by who has written it. Every hand that is read is played
// again through the rules of the app, and what does not add up is refused with its line and the reason (docs/study-library.md).
const { complete, begin, strength, madeOf, shown, isCards, whole, STREETS, CARDS, SEATS } = require('./walk.js'), { cardOf, nameOfCard } = require('./ranges.js'), { KNOWN } = require('../decision.js')

const FORMAT = 'eightmax-workbench-hands', VERSION = 1
const isObject = (x) => x !== null && typeof x === 'object' && !Array.isArray(x), sum = (list) => list.reduce((a, b) => a + b, 0)

/** A part of a text that cannot be used. n: its line, from 0. */
class Unreadable extends Error { constructor(n, reason) { super(reason); this.n = n } }
const no = (n, reason) => { throw new Unreadable(n, reason) }

// ---------------------------------------------------------------- words and numbers of a text

const SIGN = '(?:\\p{Sc}|\\b[A-Z]{1,3}\\$)', MONEY = SIGN + '?\\s?\\d(?:[\\d.,\'’]*\\d)?(?:\\s?\\p{Sc})?', EVERY = new RegExp(MONEY, 'gu')
/** The first line of a hand: "Hand #123", "Game ID: 123", "Hand History for Game 123". */
const HEADER = /(?:\b(?:hand|game)\b[^#"]{0,12}#|\b(?:hand|game)\s?-?id\b\s*:?\s*#?|\bhand history for (?:game|hand)\b\s*#?|\b(?:hand|game) (?:no|nr|number)\b\.?\s*:?\s*#?|^\W{0,6}hand\s(?=\d{4}))\s*:?\s*([A-Z]{0,4}\d[\d-]{0,30})/i
const NO_HEADER = /^(?:seat|table|dealt|total|board|uncalled)\b|\bsaid\b|^[^"“]{1,40}:\s*["“]/i
const SEAT = /^seat\s*#?\s*(\d{1,2})\s*:\s*(\S.*)$/i, STACK = new RegExp('[([]\\s*(' + MONEY + ')([^()[\\]]*)[)\\]]', 'gu')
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

/** The cards in each pair of brackets: [[50, 45], …]. Also with commas, "10h", the suit first ("HA") and the signs of the suits. Brackets with something else are left out. */
function cardsIn(text) {
  const out = []
  for (const [, inside] of text.matchAll(/\[([^\]]*)\]/g)) { const cards = inside.split(/[\s,]+/).filter(Boolean).map((t) => cardOf(t) ?? cardOf(t.slice(1) + t[0])); if (cards.length && !cards.includes(null)) out.push(cards) }
  return out
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const ZONES = { UTC: 'UTC', GMT: 'UTC', Z: 'UTC', ET: 'America/New_York', EST: 'America/New_York', EDT: 'America/New_York', CT: 'America/Chicago', CST: 'America/Chicago', CDT: 'America/Chicago', MT: 'America/Denver', MST: 'America/Denver', MDT: 'America/Denver', PT: 'America/Los_Angeles', PST: 'America/Los_Angeles', PDT: 'America/Los_Angeles', BRT: 'America/Sao_Paulo',
  BST: 'Europe/London', WET: 'Europe/Lisbon', WEST: 'Europe/Lisbon', CET: 'Europe/Paris', CEST: 'Europe/Paris', EET: 'Europe/Helsinki', EEST: 'Europe/Helsinki', MSK: 'Europe/Moscow', IST: 'Asia/Kolkata', JST: 'Asia/Tokyo', AEST: 'Australia/Sydney', AEDT: 'Australia/Sydney' }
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
/** When a hand was played, from the lines before the seats; null when nothing of it is understood. */
function timeIn(text) {
  for (const form of TIMES) {
    const found = form.exec(text); if (!found) continue
    const g = found.groups, half = g.half?.toLowerCase(); let month = g.name ? MONTHS.indexOf(g.name.toLowerCase()) + 1 : Number(g.mo), day = Number(g.d); if (month > 12 && !g.name) [month, day] = [day, month]      // 12/24/2026: the month is the first
    const parts = [Number(g.y), month, day, half ? Number(g.h) % 12 + (half === 'pm' ? 12 : 0) : Number(g.h), Number(g.m), Number(g.s || 0)], check = new Date(Date.UTC(parts[0], month - 1, day))
    if (check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day || parts[0] < 1990 || parts[0] > 2100 || parts[3] > 23 || parts[4] > 59 || parts[5] > 59) continue
    const after = /^\s*[([]?\s*(?:(?:UTC|GMT)\s*(?<plus>[+-]\d{1,2})(?::?(?<rest>\d\d))?|(?<zone>[A-Z]{1,4})\b)/.exec(text.slice(found.index + found[0].length))?.groups || {}
    return after.plus ? moment(parts, 'UTC') - (Number(after.plus) * 60 + Math.sign(after.plus) * Number(after.rest || 0)) * 60000 : moment(parts, ZONES[g.zone?.toUpperCase()] || ZONES[after.zone] || null)
  }
  return null
}

/** The blinds and the ante in the first lines of a hand: "(50/100)", "$0.50/$1.00", "(50/100 ante 10)", "(10/50/100)". [small, big, ante], as far as they are there. */
function stakesIn(game) {
  const text = game.replace(/\b(?:19|20)\d\d[/.-]\d{1,2}[/.-]\d{1,2}\b|\b\d{1,2}[/.-]\d{1,2}[/.-](?:19|20)\d\d\b|\b\d{1,2}:\d\d(?::\d\d)?\b|.*number of players.*/gi, ' ')
  for (const m of text.matchAll(new RegExp('(' + MONEY + ')\\s*/\\s*(' + MONEY + ')(?:\\s*/\\s*(' + MONEY + '))?', 'gu'))) {
    const list = m.slice(1).filter(Boolean), point = pointOf(list), [a, b, c] = list.map((x) => numberIn(x, point)), ante = new RegExp('\\bante\\b\\W{0,3}(' + MONEY + ')', 'iu').exec(text.slice(m.index))
    if (c === undefined) { if (a < b) return ante ? [...list, ante[1]] : list } else if (b < c && (a >= b || Math.abs(c - 2 * b) <= Math.abs(b - 2 * a))) return [list[1], list[2], list[0]]; else if (a < b) return list      // ante/small/big, or small/big/ante
  }
  return []
}

// ---------------------------------------------------------------- one hand of a text

/** Everything that stands in the lines of one hand, in their order, without judging it: who sits where, what was said about the game, and what happened. */
function gather(lines, from, to) {
  const s = { from, seats: new Map(), head: [], events: [], posts: [], cards: new Map(), dealt: [], inside: new Set(), collected: [], told: [], back: [], button: null, me: null, rake: null, fees: [], board: null, unfinished: false }; let n = from, over = false
  const button = (line) => { const m = /\bseat\s*#?\s*(\d{1,2})\s+is\s+(?:the\s+)?(?:button|dealer)\b/i.exec(line) || /\b(?:button|dealer)\b(?:\s+is)?\s*:?\s*(?:in|at)?\s*seat\s*#?\s*(\d{1,2})\b/i.exec(line); if (m) s.button = Number(m[1]); return !!m }
  for (; n < to && !SEAT.test(lines[n]); n++) { s.head.push(lines[n]); button(lines[n]) }
  if (n === to) no(from, 'The seats of the players are missing in this hand.')
  for (; n < to; n++) {
    const line = lines[n], m = SEAT.exec(line); if (!m) { if (!line || button(line) || /^(?:table|total number)\b/i.test(line)) continue; break }
    const all = [...m[2].matchAll(STACK)], x = all.filter((y) => /\bchips\b/i.test(y[2])).at(-1) || all.filter((y) => !/\bbount/i.test(y[2])).at(-1), name = x && m[2].slice(0, x.index).trim(), seat = Number(m[1])
    if (!name && [...s.seats.values()].some((p) => p.name.toLowerCase() === 'seat ' + seat)) break      // somebody has chosen this name
    if (!name) no(n, 'The chips of this player cannot be read.'); if (s.seats.has(seat)) no(n, 'There are two players at this seat.')
    const p = { seat, name, stack: x[1], n }; s.seats.set(seat, p); if (/\b(?:dealer|button)\b/i.test(m[2].slice(x.index + x[0].length))) s.button = seat; if (/\[me\]$/i.test(name)) s.me = p
  }
  const byLength = [...s.seats.values()].sort((a, b) => b.name.length - a.name.length)
  /** Whose line is this? [player, the rest of it]; the longest name first, because a name can begin like another one. fits: what the rest must look like. */
  const whose = (text, fits) => { for (const p of byLength) if (text.startsWith(p.name)) { const rest = text.slice(p.name.length), words = rest.replace(/^\s*[:.]?\s*/, ''); if ((!rest || /^[\s:.]/.test(rest)) && (!fits || fits.test(words))) return [p, words] } return [null, text] }
  const own = (p, text, at) => {
    const cards = cardsIn(text).find((list) => list.length === 2); if (!cards) return false; const old = s.cards.get(p); if (old && !(old.includes(cards[0]) && old.includes(cards[1]))) no(at, 'The text gives this player other cards than before.')
    if (cards[0] === cards[1] || [...s.cards].some(([q, list]) => q !== p && list.some((c) => cards.includes(c)))) no(at, TWO); s.cards.set(p, cards); return true
  }

  /** A line about what a player does. */
  const act = (p, text, at) => {
    // the brackets of cards are no money, and neither is the number of a side pot
    const words = text.toLowerCase(), amounts = moneyIn(text.replace(/\[[^\]]*\]/g, (x) => (cardsIn(x).length ? ' ' : x)).replace(/#\s*\d+|\bpot[\s-]?\d+\b/gi, ' ')), all = /\ball[\s-]?in\b/.test(words), is = (form) => form.test(words), event = (type, more) => s.events.push({ p, type, text: null, all, n: at, ...more })
    s.inside.add(p)
    if (is(/^(?:posts?|straddles?|small blind|big blind|antes?|pays?|paid|puts?)\b/)) {
      if (is(/\b(?:dead|missed|returning|both|blinds)\b|small\s*(?:&|and|\+|\/)\s*big/)) no(at, 'A player pays a missed blind here. The library has no place for that.')
      const kind = is(/\bantes?\b/) ? 'ante' : is(/\bstraddle/) ? 'straddle' : is(/\bsmall blind\b|\bsb\b/) ? 'sb' : is(/\bbig blind\b|\bbb\b/) ? 'bb' : null
      if (!kind || !amounts.length) no(at, 'It is not clear what this player pays here.')
      s.posts.push({ p, kind, text: amounts[0], all, n: at })
    } else if (is(/^folds?\b/)) { own(p, text, at); event('fold') } else if (is(/^checks?\b/)) event('check')
    else if (is(/^calls?\b/)) event('call', { text: amounts[0] ?? null })
    else if (is(/^bets?\b/)) event('raise', { text: amounts[0], bet: true })
    else if (is(/^(?:re-?)?raises?\b/) || (is(/^all[\s-]?in\s*\(raise\)/) && amounts.length)) event('raise', { text: amounts.at(-1), to: is(/\bto\b/) })
    else if (is(/^(?:is |goes |was )?all[\s-]?in\b/)) event('all-in', { text: amounts[0] ?? null })
    else if (is(/^set dealer\b/)) s.button = p.seat
    else if (is(/\buncalled\b/)) { if (amounts.length) s.back.push({ p, text: amounts[0], n: at }) }
    else if (is(/^(?:collect|wins?\b|won\b|hand result)/)) { if (amounts.length && !is(/\b(?:bount|tourn|jackpot|prize|place|ticket|cash\s?out|insurance)/)) (over ? s.told : s.collected).push({ p, text: amounts[0], n: at }) }
    else own(p, text, at)
  }

  for (; n < to; n++) {
    const line = lines[n]; if (!line) continue
    const seat = over && SEAT.exec(line), sitting = seat && s.seats.get(Number(seat[1])), [p, text] = whose(line, ACTION)
    if (sitting && seat[2].startsWith(sitting.name)) {
      const rest = seat[2].slice(sitting.name.length), won = new RegExp('\\b(?:won|wins|collected)\\b[^\\d\\p{Sc}]{0,12}(' + MONEY + ')', 'iu').exec(rest); own(sitting, rest, n); if (won) s.told.push({ p: sitting, text: won[1], n })
      if (s.button === null && /\((?:button|dealer)\)/i.test(rest)) s.button = sitting.seat
      continue
    }
    if (p) { act(p, text, n); continue }
    if (/^(?:\*{2,}|-{3,})|^(?:flop|turn|river)\b\W*\[/i.test(line)) {
      const word = line.toLowerCase(); if (/\b(?:first|second|third|1st|2nd|3rd)\b.*\b(?:flop|turn|river|board|show\s?down)\b|\btwice\b/.test(word)) no(n, TWICE)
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
      for (const part of line.split('|').slice(1)) if (!/\brake\b/i.test(part)) s.fees.push(...moneyIn(part))      // what some places take besides, for a jackpot for example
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

/** The hand of these lines: { made (what complete() of walk.js gives), about (what else is known), unsure (can it also have been another hand?) }. habit: see habits(). Throws Unreadable. */
function readLines(lines, from, to, number, habit = habits()) {
  const s = gather(lines, from, to), head = s.head.join('\n'), game = s.head.filter((x) => !/^table\b/i.test(x)).join('\n'), tournament = TOURNAMENT.test(game)
  if (OTHER_GAMES.test(game) || !HOLDEM.test(game)) no(from, "This is not Texas hold'em. The library knows only no-limit hold'em.")
  if (LIMITED.test(game) && !NO_LIMIT.test(game)) no(from, "This is not no-limit hold'em. The library knows no other kind.")

  // who is in the hand: everybody who does something in it. Others sit out, or wait for the next hand
  const players = [...s.seats.values()].filter((p) => s.inside.has(p)).sort((a, b) => a.seat - b.seat), seat = new Map(), n2 = players.length === 2
  if (players.length < 2) no(from, 'Fewer than two players take part in this hand, or its lines cannot be read.')
  if (players.length > SEATS) no(from, 'There are ' + players.length + ' players in this hand. The library knows tables with 2 to ' + SEATS + ' players.')
  players.forEach((p, i) => seat.set(p, players.at(-1).seat <= SEATS && players[0].seat > 0 ? p.seat - 1 : i))      // a table with nine or ten seats: those who are there move together

  // the size of a chip: one factor for the whole hand makes whole numbers of all sums
  const stakes = stakesIn(game), all = [...players.map((p) => p.stack), ...[...s.posts, ...s.events, ...s.collected, ...s.told, ...s.back, s.rake].map((x) => x?.text), ...s.fees, ...stakes].filter(Boolean), point = pointOf(all), value = (x) => numberIn(x, point)
  const digits = Math.max(0, ...all.map((x) => (point ? (bare(x).split(point)[1] || '').length : 0))), sign = players.map((p) => /\p{Sc}/u.exec(p.stack)?.[0]).find(Boolean) || '', cents = Math.max(digits, sign ? 2 : 0), of = (kind) => s.posts.filter((x) => x.kind === kind)
  const [small, small2] = of('sb'), [big, big2] = of('bb'), [straddle, straddle2] = of('straddle'), twice = small2 || big2 || straddle2; if (twice) no(twice.n, 'More than one player pays this blind. The library has no place for that.')
  let factor = 10 ** cents; const large = Math.max(0, ...[big?.text, stakes[1]].filter(Boolean).map(value)); while (large > 0 && large * factor < 20 && factor < 1e9) factor *= 10
  const chips = (x) => Math.round(value(x) * factor), before = new Map(players.map((p) => [p, chips(p.stack)])), antes = of('ante'), unit = factor > 1 || sign ? { factor, sign, grain: factor / 10 ** cents } : undefined, say = (x) => shown(x, unit)
  for (const p of players) if (!before.get(p)) no(p.n, 'This player takes part in the hand, but has no chips.')

  // the blinds are what was paid. Who had not enough for a whole one paid less, and then the first line knows
  const paid = (p) => sum(s.posts.filter((x) => x.p === p).map((x) => chips(x.text))), broke = players.some((p) => paid(p) === before.get(p)), odd = s.posts.find((x) => x.all && paid(x.p) !== before.get(x.p))
  if (odd) no(odd.n, odd.p.name + ' is all-in in the text, but would have ' + say(before.get(odd.p) - paid(odd.p)) + ' left here.')
  const size = (post, told, name) => {
    if (!post && !broke) no(from, 'Nobody pays the ' + name + ' blind in this hand. The library has no place for that.')
    if (post && paid(post.p) < before.get(post.p)) return chips(post.text)
    if (told === undefined || (post && chips(told) < chips(post.text))) no(post ? post.n : from, 'It is not known how large the ' + name + ' blind is: the player who pays it had not enough chips, and the first line of the hand does not say it.')
    return chips(told)
  }
  const bb = size(big, stakes[1], 'big'), sb = size(small, stakes[0], 'small'), only = big && antes.length <= 1 && (antes[0]?.p ?? big.p) === big.p
  // the ante is what was paid. When those who pay it had not enough for a whole one, the first line knows it
  const most = Math.max(0, ...antes.map((x) => chips(x.text))), short = (p) => paid(p) === before.get(p), named = stakes[2] ? chips(stakes[2]) : 0, ante = named > most && (antes.length ? antes.every((x) => short(x.p)) : big && short(big.p)) ? named : most

  // the button is before the player who pays the small blind (with two players it is this player). In the text it can also lie at an empty seat
  const told = s.button === null ? null : s.seats.get(s.button), next = (p, by) => players[(players.indexOf(p) + by + players.length) % players.length], dealer = small ? (n2 ? small.p : next(small.p, -1)) : seat.has(told) ? told : big ? next(big.p, n2 ? -1 : -2) : null
  if (!dealer) no(from, 'It is not known who has the dealer button.')
  if (small && seat.has(told) && told !== dealer && !n2) no(small.n, 'The small blind is not paid by the first player after the dealer button. The library has no place for that.')

  const raw = { sb, bb, ante, anteType: !ante ? 'none' : only ? 'big' : 'each', straddle: straddle ? chips(straddle.text) : 0, dealer: seat.get(dealer), you: null, board: [], actions: [], ...(unit && { unit }),
    players: players.map((p) => ({ seat: seat.get(p), before: before.get(p), cards: s.cards.get(p) || null, ...nameIn(p.name) })) }
  const player = new Map(players.map((p) => [seat.get(p), p])), where = []; let unclear = false, counted = habit.counted      // where: the line of each action; unclear: was there a raise with a single number? counted: did chips that nobody called count as won?
  /** What the rules say about a hand stands with the line of the action it is about. */
  const judged = (f, last) => { try { return f() } catch (e) { if (e.code !== 'impossible') throw e; return no(e.step === null ? last : where[e.step] ?? last, e.message) } }
  const start = judged(() => begin(raw), straddle ? straddle.n : from), hidden = new Set([...s.cards].filter(([p]) => seat.has(p)).flatMap(([, list]) => list))
  for (const p of players) {      // what everybody has paid before the cards must be what the rules ask for
    const due = start.p[seat.get(p)], mine = s.posts.filter((x) => x.p === p)
    for (const [list, want, name] of [[mine.filter((x) => x.kind === 'ante'), due.antePaid, 'ante'], [mine.filter((x) => x.kind !== 'ante'), due.bet, 'blind']]) { const got = sum(list.map((x) => chips(x.text))); if (got !== want) no(list[0]?.n ?? from, p.name + (got ? ' pays ' + say(got) : ' pays nothing') + ' as ' + (name === 'ante' ? 'an ante' : 'a blind') + ' here, but ' + (want ? say(want) + ' would be right.' : 'nothing was due.')) }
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
      if ((action.type === 'check' && !legal.canCheck) || (action.type === 'call' && legal.canCheck) || (action.type === 'raise' && (!legal.canRaise || action.amount < legal.minRaiseTo || action.amount > legal.maxRaiseTo))) prove(action, e.n)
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
    const taken = s.rake ? chips(s.rake.text) : null, fees = sum(s.fees.map(chips)), grain = 2 * (unit?.grain || 1)
    if (!got.size) { if (L.live.length > 1) { if (taken) no(last, 'The text does not say who won this hand.'); return { rake: 0 } } got.set(player.get(L.live[0]), pot - (taken || 0)) }
    counted = habit.counted
    if (!s.back.length && back.size) { counted ||= sum([...got.values()]) > pot; if (counted) for (const [p, x] of back) if ((got.get(p) || 0) >= x) got.set(p, got.get(p) - x) }
    const paidOut = sum([...got.values()]), rake = pot - paidOut
    if (rake < 0) no(last, 'The winners got ' + say(paidOut) + ', but there was only ' + say(pot) + ' in the pot.')
    if (taken !== null ? rake > taken + fees + grain || rake < taken - grain : rake > pot / 10 + grain) no(last, 'The pot does not add up: ' + say(pot) + ' was paid in, ' + say(paidOut) + ' was won' + (taken === null ? '.' : ', and ' + say(taken) + ' was taken as rake.'))
    return { rake, winners: [...got].filter(([, x]) => x > 0).map(([p, amount]) => ({ seat: seat.get(p), amount })).sort((a, b) => a.seat - b.seat) }
  }

  const open = s.dealt.filter((x) => x.open).map((x) => x.p), hero = s.me || (open.length === 1 ? open[0] : open.length ? open.find((p) => /^hero$/i.test(p.name)) : s.dealt.length === 1 ? s.dealt[0].p : null)
  const about = { ref: number, playedAt: timeIn(head), kind: tournament ? 'tournament' : 'cash', origin: 'import', hero: hero ? seat.get(hero) : null, rules: { rakePercent: tournament ? 0 : null, rakeCapBB: tournament ? 0 : null }, ...(unit && { unit }) }
  const fits = []; let made = null, problem = null, unsure = false
  for (const reading of READINGS.slice().sort((a, b) => habit[b] - habit[a])) {
    try { const m = judged(() => complete(play(reading)), last); fits.push(reading); if (!made) { made = m; habit.counted = counted } unsure ||= m.hand.actions.some((a, i) => a.amount !== made.hand.actions[i].amount) } catch (e) { if (!(e instanceof Unreadable)) throw e; if (!problem || e.n > problem.n) problem = e }      // the reading that comes furthest is the likely one
    if (!unclear) break
  }
  if (!made) throw problem
  if (unclear && fits.length === 1) habit[fits[0]]++
  return { made, about, unsure }
}
/** The name of a player, tidy. "Player 3" is what the app itself writes for somebody without a name. */
const nameIn = (x) => { const name = x.replace(/\s+/g, ' ').trim().slice(0, 60).trim(); return name && !/^player \d$/i.test(name) ? { name } : {} }

// ---------------------------------------------------------------- a whole text

/** Where the hands of a text begin: { starts: [{ from, to, number }], before: the first line that belongs to none, or -1 }. */
function split(lines) {
  const heads = [], starts = []; let before = -1
  lines.forEach((line, n) => { const m = !NO_HEADER.test(line) && HEADER.exec(line); if (m) heads.push({ from: n, number: m[1] }) })
  heads.forEach((h, i) => {
    const end = heads[i + 1]?.from ?? lines.length, seats = lines.slice(h.from + 1, Math.min(end, h.from + 25)).some((x) => SEAT.test(x)), old = starts.at(-1)
    if (old && old.number === h.number && !(old.seats && seats)) { old.seats ||= seats; return }      // another line about the same hand
    if (seats || !lines[h.from - 1]) starts.push({ ...h, seats })                                     // else it is a remark inside a hand
  })
  starts.forEach((h, i) => { h.to = starts[i + 1]?.from ?? lines.length })
  const first = starts[0]?.from ?? lines.length; for (let n = 0; n < first && before < 0; n++) if (lines[n]) before = n
  return { starts, before }
}
/** The lines of a text without what cannot be seen: marks at the start of a file, signs for the direction of writing, empty bytes of another way of writing letters. */
const tidyLines = (text) => text.split(/\r\n|\n|\r/).map((x) => x.slice(0, 2000).replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/(\d)[\u00a0\u2009\u202f](?=\d{3}(?!\d))/g, '$1').replace(/\s{2,}|[^\S ]/g, ' ').trim())      // not /\s+/: that takes ten times as long, and nothing else gets its turn meanwhile
/** "(1 500 in chips)": a space between the thousands. Only when the seats are written like that, else it would be another number. */
const SPACED = /^seat\s*#?\s*\d+\s*:.*[([]\s*\p{Sc}?\s?\d{1,3}(?: \d{3})+(?:[.,]\d+)?\s*(?:\p{Sc}\s*)?(?:in chips\s*)?[)\]]/iu

/**
 * Reads a text, hand after hand, so that the caller can rest in between: { line, made, about } or { line, reason }. line counts from 1; made is what complete()
 * of walk.js gives, about is what else is known (for take() of hands.js).
 */
function* read(text) {
  let clean = text.replace(/^[\ufeff\ufffd]+/, ''); if (clean.includes('\0')) clean = clean.replaceAll('\0', '')
  const start = /\S/.exec(clean)?.[0]; if (start === '{' || start === '[') { yield* readJson(clean); return }
  const lines = tidyLines(clean), { starts, before } = split(lines), habit = habits()
  if (before >= 0) yield { line: before + 1, reason: starts.length ? 'This is not the beginning of a hand.' : 'No hand was found here. A hand begins with a line like "Hand #123: Hold\'em No Limit (50/100)".' }
  const hand = ({ from, to, number }) => {
    if (lines.slice(from, Math.min(to, from + 25)).some((x) => SPACED.test(x))) for (let n = from + 1; n < to; n++) lines[n] = lines[n].replace(/(?<![\d:/.,-])\d{1,3}(?: \d{3})+(?![\d:/-])/g, (x) => x.replaceAll(' ', ''))
    try { const { unsure, ...found } = readLines(lines, from, to, number, habit); return [{ line: from + 1, ...found }, unsure] } catch (e) { if (!(e instanceof Unreadable)) throw e; return [{ line: e.n + 1, reason: e.message }, false] }
  }
  for (const [i, start] of starts.entries()) {
    let [found, unsure] = hand(start)
    // a raise can mean several things, and no hand before this one has shown which: the next ones may show it
    if (unsure && !habit.asked && !READINGS.some((x) => habit[x])) { habit.asked = true; for (const next of starts.slice(i + 1, i + 1 + AHEAD)) hand(next); [found] = hand(start) }
    yield found
  }
}

// ---------------------------------------------------------------- the app's own form

/** One line for each hand, so that a damaged line costs only this hand. Between the lines stands a comma. */
const JSON_HEAD = '{"format":"' + FORMAT + '","version":' + VERSION + ',"hands":[\n', JSON_END = '\n]}\n'
const writeJson = ({ key, ...hand }, { names = true } = {}) => JSON.stringify(names ? hand : { ...hand, players: hand.players.map(({ name, ...p }) => p) })

function* readJson(text) {
  const lines = text.split('\n'), newer = 'This file was written by a newer version of EightMax Workbench.', filled = lines.filter((x) => x.trim()).length
  let all; try { all = JSON.parse(text) } catch { all = null }
  if (all !== null) {
    if (isObject(all) && Array.isArray(all.hands) && all.version > VERSION) { yield { line: 1, reason: newer }; return }
    const list = Array.isArray(all) ? all : Array.isArray(all.hands) ? all.hands : [all]; if (!list.length) yield { line: 1, reason: 'There is no hand in this file.' }
    for (const [i, x] of list.entries()) yield one(x, filled === list.length + 2 ? i + 2 : 1)
    return
  }
  // damaged, a part of such a file, or one hand in each line: every line for itself
  let n = 0
  for (const x of lines) {
    n++; const t = x.trim().replace(/,$/, ''), head = /^\{"format":"eightmax-workbench-hands","version":(\d+),"hands":\[$/.exec(t); if (!t || t === ']}' || t === ']' || t === '[') continue
    if (head) { if (head[1] > VERSION) { yield { line: n, reason: newer }; return } continue }
    let hand; try { hand = JSON.parse(t) } catch { yield { line: n, reason: 'This line is damaged.' }; continue }
    if (hand?.kind === 'session' && hand.source) { yield { line: n, reason: 'This is a file of the history. Hands of the history are kept on the page History.' }; return }
    yield one(hand, n)
  }
}
function one(x, line) { try { const raw = fromJson(x); return { line, made: complete(raw), about: raw } } catch (e) { if (e.code !== 'impossible' && !(e instanceof Unreadable)) throw e; return { line, reason: e.message } } }

const number = (x, least, most) => typeof x === 'number' && x >= least && x <= most, words = (x, most) => typeof x === 'string' && x.length <= most, listOf = (x, most, fine) => Array.isArray(x) && x.length <= most && x.every(fine)
const JUDGED = ['best', 'fine', 'small', 'mistake', 'big']
/** A hand from a file can be anything. What is needed must be right; what only stands beside it is left out when it is not. */
function fromJson(x) {
  const bad = (reason) => no(0, reason)
  if (!isObject(x) || !listOf(x.players, 20, isObject) || !listOf(x.actions, 2000, isObject) || !Array.isArray(x.board)) bad('This is not a hand of the study library.')
  if (!x.actions.every((a) => ['fold', 'check', 'call', 'raise'].includes(a.type) && (a.type !== 'raise' || whole(a.amount, 1)))) bad('The actions of this hand cannot be read.')
  if (!x.players.every((p) => p.cards === null || p.cards === undefined || isCards(p.cards, 2)) || !isCards(x.board)) bad('The cards of this hand cannot be read.')
  if (x.unfinished !== true && !listOf(x.winners, SEATS, (w) => isObject(w) && whole(w.amount))) bad('The result of this hand cannot be read.')
  const r = isObject(x.rules) ? x.rules : {}, keep = (from, names, fine) => Object.fromEntries(names.filter((k) => fine(from[k])).map((k) => [k, from[k]])), time = (y) => Number.isSafeInteger(y) && y > 0
  const unit = isObject(x.unit) && whole(x.unit.factor, 1) && /^10{0,9}$/.test(String(x.unit.factor)) && words(x.unit.sign, 4) ? { factor: x.unit.factor, sign: x.unit.sign, grain: whole(x.unit.grain, 1) && x.unit.factor % x.unit.grain === 0 ? x.unit.grain : 1 } : null, prizes = listOf(r.prizes, 20, (y) => number(y, 0, 100)) && r.prizes.length ? r.prizes : null
  const others = listOf(r.others, 10, (g) => isObject(g) && whole(g.players, 1) && number(g.stackBB, 0, 1e6)) && r.others.length ? r.others.map(({ players, stackBB }) => ({ players, stackBB })) : null, seen = isObject(x.seen) && Object.entries(x.seen).every(([s, list]) => /^[0-7]$/.test(s) && listOf(list, KNOWN, Number.isSafeInteger) && list.length === KNOWN)
  const decision = (d) => isObject(d) && whole(d.seat) && ['cards', 'board', 'choices'].every((k) => Array.isArray(d[k])) && d.choices.every(isObject), judged = (d) => isObject(d) && whole(d.step) && d.step < x.actions.length && whole(d.seat) && (d.word === null || (JUDGED.includes(d.word) && [d.loss, d.lossBB].every((y) => y === undefined || number(y, 0, 1e9))))
  return {
    sb: x.sb, bb: x.bb, ante: x.ante, anteType: x.anteType, straddle: x.straddle, dealer: x.dealer, you: whole(x.you) ? x.you : null, board: x.board, rake: x.rake, ...(x.unfinished === true ? { unfinished: true } : { winners: x.winners.length ? x.winners.map(({ seat, amount }) => ({ seat, amount })) : null }), ...(unit && { unit }),
    players: x.players.map((p) => ({ seat: p.seat, before: p.before, cards: p.cards ?? null, ...(words(p.name, 200) && nameIn(p.name)) })), actions: x.actions.map((a) => ({ seat: a.seat, type: a.type, amount: a.type === 'raise' ? a.amount : 0, ...('ms' in a && { ms: a.ms }) })),
    origin: x.origin, hero: x.hero, kind: x.kind, rules: { rakePercent: null, rakeCapBB: null, ...keep(r, ['rakePercent'], (y) => number(y, 0, 100)), ...keep(r, ['rakeCapBB', 'straddle'], (y) => number(y, 0, 1e9)), prizes, others },
    ...keep(x, ['title', 'note'], (y) => words(y, 5000)), tags: Array.isArray(x.tags) ? x.tags.filter((y) => words(y, 200)).slice(0, 20) : [], star: x.star === true, ...keep(x, ['addedAt', 'playedAt', 'startedAt', 'endedAt'], time), ...keep(x, ['source', 'session', 'mode'], (y) => words(y, 60)), ...keep(x, ['table', 'hand'], (y) => y === null || whole(y)),
    ...(words(x.ref, 40) && /^[A-Z]{0,4}\d[\d-]*$/i.test(x.ref) && { ref: x.ref }), ...(seen && { seen: x.seen }), decisions: listOf(x.decisions, 500, decision) ? x.decisions : [], review: isObject(x.review) && listOf(x.review.decisions, 2000, judged) ? x.review : null,
  }
}

// ---------------------------------------------------------------- writing

const inBrackets = (cards) => '[' + cards.map(nameOfCard).join(' ') + ']'
/**
 * One hand in the line-by-line form. number: what stands behind "Hand #". names: with the names of the players, when they are known; else everybody is
 * "Player 1" to "Player 8". The player a hand is about is the one in the line "Dealt to"; cards of others stand where they folded or showed them.
 */
function writeText(h, number, { names = false } = {}) {
  const out = [], say = (...parts) => out.push(parts.join('')), x = (n) => shown(n, h.unit), used = new Set()
  const all = h.players.map((p) => { const name = names && p.name && !used.has(p.name) ? p.name : 'Player ' + (p.seat + 1); used.add(name); return { ...p, name, paid: p.ante + p.blind, bet: p.blind, fold: null } }), at = new Map(all.map((p) => [p.seat, p])), hero = at.get(h.hero ?? -1)
  const after = [...all.filter((p) => p.seat > h.dealer), ...all.filter((p) => p.seat <= h.dealer)], cards = (p) => (p.cards ? ' ' + inBrackets(p.cards) : ''), end = (p) => (p.paid === p.before ? ' and is all-in' : '')
  say('Hand #', number, ': ', h.kind === 'tournament' ? 'Tournament, ' : '', "Hold'em No Limit (", x(h.sb), '/', x(h.bb), h.ante ? ' ante ' + x(h.ante) : '', ') - ', new Date(h.playedAt).toISOString().slice(0, 19).replaceAll('-', '/').replace('T', ' '), ' UTC')
  say("Table 'Study library' ", SEATS, '-max Seat #', h.dealer + 1, ' is the button'); for (const p of all) say('Seat ', p.seat + 1, ': ', p.name, ' (', x(p.before), ' in chips)')
  for (const p of after) if (p.ante) say(p.name, ': posts the ante ', x(p.ante), p.ante === p.before ? ' and is all-in' : '')
  for (const [name, p] of [['small blind', all.find((p) => p.position.endsWith('SB'))], ['big blind', all.find((p) => p.position === 'BB')], ['straddle', h.straddle && all.find((p) => p.blind && !p.position.endsWith('B'))]]) if (p?.blind) say(p.name, ': posts ', name, ' ', x(p.blind), end(p))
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
    say('*** NOT FINISHED ***'); return out.join('\r\n') + '\r\n'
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
  return out.join('\r\n') + '\r\n'
}

const COLUMNS = ['Time (UTC)', 'Id', 'Title', 'From', 'Game', 'Position', 'Own cards', 'Shared cards', 'Players', 'Pot (BB)', 'Result (BB)', 'Largest mistake (BB)', 'How it ended', 'Star', 'Tags', 'Note']
/** On a PC that writes "0,5", the spreadsheet programs expect a semicolon between the columns, and otherwise put a whole line into one cell. */
const HALF = (0.5).toLocaleString() === '0,5'
/** A table for a spreadsheet: head() and line(h, note), h as it stands in the list. A cell that begins like a formula gets a mark, because the words of the user must stay words. */
function csv({ comma = HALF, origins = {}, kinds = {} } = {}) {
  const between = comma ? ';' : ',', cell = (x) => { const s = x === null || x === undefined ? '' : typeof x === 'number' ? String(x).replace('.', comma ? ',' : '.') : /^[=+\-@\t\r]/.test(x) ? "'" + x : x; return /[",;\r\n]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s }, line = (list) => list.map(cell).join(between) + '\r\n', cards = (list) => list?.map(nameOfCard).join(' ')
  return { head: () => '\ufeff' + line(COLUMNS), line: (h, note) => line([new Date(h.playedAt).toISOString().slice(0, 19).replace('T', ' '), h.id, h.title, origins[h.origin] || h.origin, kinds[h.kind] || h.kind, h.hero?.position, cards(h.hero?.cards), cards(h.board), h.players, h.potBB, h.hero?.resultBB, h.loss, h.text, h.star ? 'yes' : '', h.tags.join('; '), note]) }
}

module.exports = { read, readJson, writeText, writeJson, csv, timeIn, stakesIn, pointOf, FORMAT, VERSION, JSON_HEAD, JSON_END, COLUMNS }
