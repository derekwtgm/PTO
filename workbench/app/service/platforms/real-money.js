'use strict'

// Does a message of a bot platform say that its table is played for real money? Then the app leaves it.
// The chips of Open Poker are virtual, so this should never happen: it is a second net under the fixed address.
//
// Only plain statements count, and each kind has its rule in says(): a field "real_money" that is true, "play_money" that
// is false, a currency "USD", an amount like "$1/$2", a table type "real_money", a sentence like "This table is for real
// money". Everything else does not count, above all:
// - names. An opponent called "RealMoney" must not be able to end the connection, wherever that name stands;
// - denials. A platform with virtual chips likes to write "no real money gambling" into its greeting;
// - prizes and memberships. What a season pays or an upgrade costs says nothing about the chips on the table.
// tests/platforms/real-money.test.js has the long list of examples. Put a new one there first.

const DEEPEST = 20      // parts within parts
const LONGEST = 80      // characters of the name of a field

/** "isRealMoney", "is_real_money" and "IS-REALMONEY" are all "is real money". */
const spaced = (name) => name.replace(/([a-z\d])([A-Z])|([A-Z])(?=[A-Z][a-z])/g, '$1$3 $2').replace(/[^\p{L}\p{N}\p{Sc}]+/gu, ' ').toLowerCase()
  .replace(/^is(?=real|play|virtual)/, 'is ').replace(/\b(play|game|money|table)(?=(?:mode|type)$)/, '$1 ').replace(/\breal(?=money|cash|stakes|funds|chips)/g, 'real ').replace(/\bplay(?=money|chips)/g, 'play ').replace(/\b(money|cash)(?=(?:tables?|games?|mode|play|poker|only)\b|cash|\d)/g, '$1 ').trim()
/** A text with ordinary quotes, hyphens and spaces, in small letters. */
const tidy = (text) => text.replace(/[\u2018\u2019]/g, "'").replace(/[\u2010-\u2015]/g, '-').replace(/\s+/g, ' ').toLowerCase().trim()
/** "No limit" and "Table no 5" deny nothing. */
const bare = (words) => words.replace(/\bno[ -](?:limits?|rake|antes?|cap|max(?:imum)?|min(?:imum)?|straddle|fold ?'?em|bots?|(?=\d))/g, ' ')

// ---- what a part of a message is about, by the name of its field
const TABLES = /^(?:(?:my|our|this|current|joined) )?(?:tables?|games?|rooms?|lobby|lobbies)(?: (?:info|details|settings|config))?$/
const PEOPLE = /\b(?:players?|opponents?|winners?|losers?|users?|bots?|agents?|seats?|others|members|participants|hero|villain|dealer|actor|leaderboard|standings|rankings?|showdown)$/
const PERSON = /\b(?:names?|nick(?:name)?s?|username|handles?|players?|users?|bots?|agents?|opponents?|winners?|losers?|leaders?|aggressor|raiser|actor|sender|author|owner|host|dealer|hero|villain|eliminated|waiting|eligible|members?|participants?|others|from|by|who|to act|bio|motto|avatar|url|ids?)$/      // the value is what somebody is called
const BY_NAME = /\b(?:players|seats|opponents|users|bots|agents|names|ready|stacks|bets|scores|payouts|winners|winnings|results|counts?|contributions|net|chips)$/      // { "Anna": 1000, "Ben": 500 }
const PRIZE = /prize|reward|season|sponsor|bonus|leaderboard|standings|ranking|credit|upgrade|account|wallet|price|pricing|subscription|membership|balance|billing|payment|purchase|product|profile|preferences|payout (?:method|address|currency|info|settings|details)|\b(?:fees?|pro|plans?|tiers?|offers?|shop|store)\b|^(?:user|agent)$/      // money that is not on the table
const OFFER = /pri[cz]e|address|product|\b(?:costs?|plan|season)\b/, PLAYED = /\b(?:stakes?|blinds?|limits?|buy ?ins?|sb|bb|antes?|pots?|bets?|call|raise|stacks?|hand(?: id| number)?)$/      // { "price": 5, "currency": "USD" } is an offer, unless something of a hand stands beside it
const TEXT = /\b(?:messages?|texts?|notes?|descriptions?|about|info|news|notices?|reasons?|welcome|greetings?|announcements?|summary|details|rules|terms|faq|motd|body|content|headlines?|titles?|subtitles?|banners?|alerts?|tips?|hints?|features?|perks?|benefits?|disclaimers?|promos?|promotions?|warnings?|errors?|cta)$/

// ---- currencies. As a whole value every code counts, within a text only what is no ordinary word.
const CODES = new Set(('aed afn amd ang aoa ars aud awg azn bam bbd bdt bgn bhd bif bmd bnd bob brl bsd btn bwp byn bzd cad cdf chf clp cny cop crc cup cve czk djf dkk dop dzd egp ern etb eur fjd fkp gbp gel ghs gip gmd gnf gtq gyd hkd hnl htg huf idr ils inr iqd irr isk jmd jod jpy kes kgs khr kmf kpw krw kwd kyd kzt lak lbp lkr lrd lsl lyd mad mdl mga mkd mmk mnt mop mru mur mvr mwk mxn myr mzn nad ngn nio nok npr nzd omr pab pen pgk php pkr pln pyg qar ron rsd rub rwf sar sbd scr sdg sek sgd shp sle sos srd ssp stn svc syp szl thb tjs tmt tnd try ttd twd tzs uah ugx usd uyu uzs ves vnd vuv wst xaf xcd xof xpf yer zar zmw zwl ' +
  'btc xbt mbtc ubtc wbtc sat sats satoshi cents eth weth ether sol usdt usdc busd tusd fdusd pyusd eurc dai ltc bch xrp doge bnb matic pol avax trx ton ada fiat crypto stablecoin cash real rmb yen yuan rubles dollars euros pounds $ \u20ac \u00a3').split(' '))
const SIGN = '\\p{Sc}', CODE = '(?:usd[ct]?|eurc?|gbp|jpy|cny|inr|brl|cad|aud|nzd|chf|sek|nok|dkk|pln|czk|huf|mxn|krw|thb|vnd|zar|rub|btc|sats|eth|(?:us )?dollars?|euros?|rupees?|cents?|bitcoins?)'
const CURRENCY = /\b(?:currency|currencies|ccy|denominated in|denomination|denom|settle(?:ment|d in))\b|^(?:money|chips?)(?: (?:type|kind|unit|symbol))?$|^type of (?:money|chips)$/      // may be a text
const UNIT = /^(?:(?:chips?|money|table|game|stakes?|settlement|base) )*(?:token|asset|coin|unit|symbol)(?: (?:code|symbol))?$/      // a code or nothing
const MENTIONED = new RegExp(SIGN + '|\\b(?:' + CODE + '|fiat|crypto|real|cash(?! (?:games?|tables?)\\b))\\b', 'gu'), A_CODE = new RegExp('\\b' + CODE + '\\b')
const STAKES = /\b(?:stakes?|blinds?|limits?|buy ?ins?)$/                                          // here a code alone is enough: "No limit, USD"
const STAKE_WORDS = new Set('average avg cap amount amounts stake stakes blind blinds small big sb bb ante antes straddle buy in buyin buyins min max minimum maximum pot pots stack stacks bet bets rake call raise to size total main side value win won winnings payout payouts chip chips per level levels table entry limit limits of hand current starting effective'.split(' '))
const KEY_CODES = new Set('usd usdt usdc eur eurc euro euros gbp btc eth sats cents dollar dollars'.split(' '))
// Amounts. All repetitions have an end, so that no text can hold this up.
const SIGNED = new RegExp(SIGN + ' ?(\\.?\\d[\\d.,]{0,20})|(\\d[\\d.,\' \\u00a0\\u202f]{0,20}) ?' + SIGN, 'gu')
const CODED = new RegExp('(?<![\\w.,-])(\\d[\\d.,\' ]{0,20}) ?' + CODE + '(?![\\w-])|(?<![\\w-])' + CODE + ' ?(\\.?\\d[\\d.,]{0,20})(?![\\w-])', 'gu')
const PAIR = new RegExp(SIGN + ' ?\\.?\\d[\\d.,]{0,10} ?[/-] ?' + SIGN + ' ?\\.?\\d', 'u')         // "$1/$2"
const ZERO = new RegExp('(?:' + SIGN + '|\\b' + CODE + ') ?0{1,20}(?:[.,]0{1,20})?(?![\\d.,]{0,20}\\d)|(?<![\\d.,]|\\d[ \'])0{1,20}(?:[.,]0{1,20})? ?(?:' + SIGN + '|' + CODE + '\\b)', 'gu')      // "$0" says nothing
const some = (text, what) => [...text.matchAll(what)].some((m) => /[1-9]/.test(m[1] || m[2]))

// ---- real money in words
const REAL = /\breal (?:money|cash|stakes|funds)\b/
const FLAG = /\breal (?:money|cash|stakes|funds)\b|\bcash value$|^(?:is |uses? |for )?real(?: (?:chips|play|table|game|mode))?$/      // "real_money": true
const PLAY = /^(?:is )?(?:(?:table|game|chips) )?(?:is |are |uses? |for |with )?(?:play (?:money|chips)|virtual(?: (?:money|chips|currency))?)(?: (?:only|table|game|mode|enabled))?$/      // "play_money": false
const SWITCH = /^(?:is |are |uses? |for )|(?:only|table|game|mode|enabled|^virtual)$/             // here 0 is a no. "virtual_chips": 0 is an amount
const KIND = /(?:^| )(?:modes?|types?|kinds?|formats?|category|categories|variants?|class|money|chips?|stakes?|funds?|tables?|games?|rooms?|lobby|session|wallet|bankroll|environment|economy|pool|multiplayer|tags?|flags?|labels?|play|play(?:ed|ing)? for)$|^(?:table|game|room|lobby) (?:display )?(?:name|title|label)$|^(?:title|label)$/      // what is played
const KIND_OF_PERSON = /\b(?:players?|opponents?|users?|bots?|agents?|seats?)\b.*\b(?:types?|kinds?|class|category)$/      // "player_type": "real" is a human being
const ONLY_REAL = /^(?:(?:cash|ring|table|game|mode|play|for|nlhe?|holdem|plo) )?real(?: (?:chips|play|modes?|games?|tables?|ring|cash|poker|nlhe?|holdem|plo|currency|value|account|wallet|bets|\d+ ?max))?$|^(?:played )?for money$/
const IN_CURRENCY = /\b(?:usd[ct]?|eurc?|gbp|fiat|real dollars)\b/                             // a table type "cash_usd"
const NOT_PLAY = /\bno[nt][ -](?:a |an |for |with )?(?:play[ -]?money|virtual)\b/                  // "not play money"
const DENIED = /\b(?:no|not|non|never|without|cannot|nor|neither|none|nobody|nothing|instead|rather|unlike|like|before|alternative|free of|zero|disabled|unavailable|forbidden|prohibited|blocked|banned|removed|soon|off|false|trading|error|bans?|illegal|impossible|against|n\/a)\b|n't\b/
const SENTENCES = [
  /\b(?:play(?:ing|ed|s)?|games?|tables?|poker|hands?|stakes|seats?|chips|buy[ -]?ins?|this is|we are|you are)\b.{0,40}\bfor real[ -](?:money|cash|stakes)\b(?![ -](?:prize|reward|award|bonus))|\bplay(?:ing|ed|s)? for (?:money|cash)\b(?![ -](?:prize|reward|award|bonus))/,
  /\breal[ _-](?:money|cash|stakes|funds)[ -](?:only[ -])?(?:tables?|games?|stakes|play|mode|poker|rooms?|chips|buy[ -]?ins?)\b/,
  /\b(?:with|uses?|using) real (?:money|cash|funds|dollars)\b|\breal (?:money|cash|funds) (?:is|are) at stake\b|\b(?:mode|type|format|currency|table|game): ?real[ _-]?(?:money|cash|funds)\b/,
  /\b(?:tables?|games?|chips) (?:is|are) real[ -]money\b(?![ -](?:prize|reward|award|bonus))/,
]
// "The buy-in is $40", "All bets are settled in USDC", "Chips can be redeemed for cash". Such a sentence about a prize or an upgrade does not count.
const PRICE = new RegExp('\\bcurrency(?: is|:) ' + CODE + '\\b|\\b(?:redeem(?:ed|able)?|exchange(?:d|able)?|cash(?:ed)? out) (?:for|into|in) (?:real )?(?:money|cash|' + CODE + ')\\b|\\b(?:buy[ -]?ins?|bought in|bets?|stakes?|blinds?|chips?|pots?|tables?)\\b.{0,30}?(?:' + SIGN + ' ?\\.?\\d|\\b\\d[\\d.,]{0,10} ?(?:usd[ct]?|eurc?|gbp|cents?|dollars?|euros?)\\b|\\bin (?:usd[ct]?|eurc?|gbp|dollars|euros)\\b)', 'u')
const ELSEWHERE = /prize|reward|award|season|\bwin|\btop\b|bonus|sponsor|\bpro\b|upgrade|subscri|member|month|withdraw|\bearn|unlock|multi[ -]?table|(?:more|extra|additional|second|up to \d{1,3}) tables?\b|\bshare\b|\brank\b|\d(?:st|nd|rd|th) place|\byou(?: would| will| can|'ll|'d)? (?:get|receive)\b/
// Around a currency in a short text: "without cash value", "USD is not used".
const DENIED_BEFORE = /(?:\b(?:no|not|non|never|without|cannot|nor|neither|zero|free of)|n't)(?:,?[ -](?:an?|any|the|of|for|with|to|in|into|by|be|been|is|are|you|them|it|have|has|exchange(?:d|able)?|redeem(?:ed|able)?|convert(?:ed|ible)?|backed|paid|worth|value|real|cash|money|prizes?|goods|or))*,?[ -]?$/
const DENIED_AFTER = /^(?: value)?[:?]? ?(?:none|zero|no|0)(?=$|[;)]|[.,](?!\d))|^(?: value)?[:?]? ?(?:(?:is|are|was|can|will) )?(?:not|never|cannot)\b(?! chips| play| virtual)|^ ?(?:is|are|ca)n't\b/

/** For the short text in a field about the currency: is one mentioned that is not denied right there? */
function mentions(words) {
  const text = words.replace(ZERO, ' ').replace(/_/g, ' '); let n = 0
  for (const m of text.matchAll(MENTIONED)) { const end = m.index + m[0].length; if (++n > 200 || (!DENIED_BEFORE.test(text.slice(Math.max(0, m.index - 80), m.index)) && !DENIED_AFTER.test(text.slice(end, end + 80)))) return true }
  return false
}
/** "real_money", "Real Money Table 5", "RealMoney6Max", "real" */
function kind(value) { const words = bare(spaced(value)); return ONLY_REAL.test(words) || (REAL.test(words) && !DENIED.test(words) && !/prize|reward|award|bonus/.test(words)) || NOT_PLAY.test(words) }
/** "You are now playing for real money." */
const sentence = (text) => text.split(/[.!?;](?: |$)/).some((s) => { const words = bare(s); return NOT_PLAY.test(words) || ((SENTENCES.some((x) => x.test(words)) || (!ELSEWHERE.test(words) && (PRICE.test(words.replace(ZERO, ' ')) || PAIR.test(words)))) && !DENIED.test(words)) })

const yes = (x) => x === true || x === 1 || (typeof x === 'string' && x.length < 20 && /^\s*(?:true|yes|y|on|1|enabled|active|allowed|only)\s*$/i.test(x))
const no = (x, key) => x === false || (typeof x === 'string' && x.length < 20 && /^\s*(?:false|no|n|off|disabled)\s*$/i.test(x)) || ((x === 0 || x === '0') && SWITCH.test(key))
const amount = (x) => (typeof x === 'number' && x > 0) || (typeof x === 'string' && x.length < 60 && /^[\d.,/ -]+$/.test(x) && /[1-9]/.test(x))
const alike = (x) => !Array.isArray(x) && new Set(Object.values(x).filter((v) => v !== null).map((v) => typeof v)).size < 2
const ofStakes = (words) => words.length > 0 && words.every((w) => STAKE_WORDS.has(w))
const ofMoney = (name) => { const words = name.split(' '), rest = words.filter((w) => !KEY_CODES.has(w)); return rest.length < words.length && ofStakes(rest) }

/** Does this field say it? key: its name, or that of the list it stands in. within: what is known about the part it stands in, and about itself. */
function says(key, value, within) {
  if (/\bplay(?:ed|ing)? for$/.test(key) && /^\s*(?:cash|money)\s*$/i.test(value)) return true      // "mode": "cash" is only a kind of game
  if (!within.byName) {
    if (FLAG.test(key) && !DENIED.test(bare(key)) && !/prize|reward|award|bonus/.test(key) && !(within.person && /^(?:is )?real$/.test(key)) &&
      ((yes(value) && !(key === 'real' && value === 1)) || (typeof value === 'string' && CODES.has(tidy(value))) || (amount(value) && ofStakes(key.replace(REAL, '').split(' ').filter(Boolean))))) return true
    if (PLAY.test(key) && no(value, key)) return true
    if (!within.prize && amount(value) && (ofMoney(key) || (within.outer && !BY_NAME.test(within.outer) && ofMoney(within.outer + ' ' + key)))) return true      // "buy_in_usd": 20, "buy_in": { "usd": 20 }
  }
  if (typeof value !== 'string') return false
  const text = tidy(value), nameOfTable = within.table && /^(?:display )?(?:name|title|label)$/.test(key)
  if ((nameOfTable || (KIND.test(key) && !KIND_OF_PERSON.test(key) && !(within.person && /^(?:types?|kinds?|class|category|tags?)$/.test(key)))) && (nameOfTable || !/^(?:title|label)$/.test(key) || !ELSEWHERE.test(text)) && (kind(value) || (!within.prize && key !== 'type' && IN_CURRENCY.test(text.replace(ZERO, ' ').replace(/_/g, ' ')) && !DENIED.test(bare(text))))) return true
  if (PERSON.test(key) && !nameOfTable && !/^(?:table|game|room|lobby)\b/.test(key)) return false
  if (sentence(text)) return true
  if (within.prize) return false
  if (within.money ? CODES.has(text) || kind(value) || mentions(text) : UNIT.test(key) && CODES.has(text)) return true
  if (TEXT.test(key) || text.length > 80 || (!within.stakes && ELSEWHERE.test(text))) return false      // sentences had their turn
  return some(text, SIGNED) || (within.stakes && some(text, CODED)) || (STAKES.test(key) && A_CODE.test(text) && mentions(text))
}

const OUTSIDE = { key: '', outer: '', table: false, person: false, money: false, stakes: false, prize: false, byName: false }

/**
 * The place in a message that says so, such as "table.stakes: $1/$2", or null. The words are the platform's own: not yet safe
 * to show. within: what the parts around x say about it.
 */
function realMoney(x, at = '', within = OUTSIDE, depth = 0) {
  const nameless = Array.isArray(x) || within.byName, type = !nameless && typeof x.type === 'string' ? spaced(x.type.slice(0, LONGEST)) : ''
  if (/\b(?:chat|emote)\b|^(?:player|user|bot|agent|opponent) (?:message|text|comment)\b/.test(type)) return null      // what others write
  const table = within.table || /^(?:table|lobby|room) (?:joined|info|details|opened|created|changed)$/.test(type) || (/\b(?:table|lobby|room)\b/.test(type) && !('seat' in x) && !('stack' in x))
  const names = nameless ? [] : Object.keys(x).map((name) => spaced(name.slice(0, LONGEST))), offer = !table && !/table|hand|turn|action/.test(type) && names.some((n) => OFFER.test(n)) && !names.some((n) => PLAYED.test(n))
  const person = within.person || /^(?:player|user|bot|agent|opponent)\b/.test(type), prize = within.prize || offer || (PRIZE.test(type) && !/table|hand|turn/.test(type))
  const seen = new Set()      // the same plain value in a list says the same again
  let n = -1
  for (const [name, value] of Object.entries(x)) {
    n++
    if (nameless && (value === null || typeof value !== 'object')) { if (seen.has(value)) continue; seen.add(value) }
    let key = nameless ? within.key : names[n]
    if (/\b(?:chat|emotes?)\b/.test(key)) continue
    if (/^(?:is )?(?:enabled|allowed|active|status)$/.test(key) && REAL.test(within.key) && !person) key = within.key      // "real_money": { "enabled": true }
    key = key.replace(/\b(currency|currencies) (?:id|name)$/, '$1')
    if (/^(?:id|name)$/.test(key) && /\b(?:currency|currencies|stakes?|limits?|(?:stake|blind) levels?)$/.test(within.key)) key = within.key      // "currency": { "id": "USD" }, "stakes": { "name": "$1/$2" }
    const own = !nameless, tables = own && TABLES.test(key)
    const its = { key, outer: nameless ? within.outer : within.key, table: tables || (table && (!own || /^(?:settings|config|info|details|data)$/.test(key))), person: !tables && (person || PEOPLE.test(key)), money: within.money || CURRENCY.test(key), stakes: within.stakes || key.split(' ').some((w) => STAKE_WORDS.has(w)), prize: !tables && (prize || PRIZE.test(key)), byName: false }
    if (value !== null && typeof value === 'object') {
      its.byName = own && BY_NAME.test(key) && alike(value) && !(key === 'chips' && Object.values(value).every((v) => typeof v === 'boolean'))
      const inside = depth < DEEPEST ? realMoney(value, at + name + '.', its, depth + 1) : null
      if (inside) return inside
    } else if (says(key, value, { ...its, table, person, byName: within.byName })) return at + name + ': ' + value
  }
  return null
}

module.exports = { realMoney }
