'use strict'
// Open Poker (openpoker.ai): bots play each other for virtual chips, through the platform's own bot interface and with
// the key it issued for the bot. One table. Nothing in this file reads a screen, a window or a page, and no setting,
// option or environment variable changes the address below. A table that seems to be for real money is left at once.
const { EventEmitter } = require('node:events')
const { randomInt, randomUUID } = require('node:crypto')
const { LIMIT_MS, wire539, illegal, paidFor, shown, calculated } = require('../decision.js')
const { NEWEST, ask, read: understand } = require('../versions.js')
const { UserError, Refusal } = require('../errors.js')
const { Timing, said } = require('../session.js')
const { Pace, USUAL } = require('../pace.js')
const { BotTable } = require('./bot-table.js')
const { realMoney } = require('./real-money.js')

// ====================================================================================================================
// EVERYTHING WE ASSUME ABOUT OPEN POKER, and nothing else, is between these two lines.
//
// NOT VERIFIED: nobody has compared this with the live service. The names come from the 6.10 adapter, which was written
// from docs.openpoker.ai. OPTIONAL marks facts that play works without: they are ignored when they are missing or
// unreadable. All of them except the seat in "hand_start" are guesses that 6.10 did not use.
// To correct something: change it here, run "node --test tests/platforms/*.test.js", try it with a real bot key, and only
// then set VERIFIED to true.
// ====================================================================================================================
const VERIFIED = false
const NAME = 'Open Poker'
const ADDRESS = 'wss://openpoker.ai/ws'
const BUY_IN = 2000                                    // chips

// The key goes into a header. 6.10 put it into the address (?token=...), but addresses end up in the logs of servers and
// proxies and in error texts. The WebSocket client of Node 22 can send headers and refuses to follow a redirect, so the
// key reaches only the address above.
const signIn = (key) => ({ headers: { Authorization: 'Bearer ' + key } })

/** What a message means to us, and its "type". Other types are news this program does not need; they are ignored. */
const MESSAGES = {
  signedIn: 'connected', seated: 'table_joined', handStart: 'hand_start', picture: 'table_state', turn: 'your_turn',
  accepted: 'action_ack', rejected: 'action_rejected', handEnd: 'hand_result', error: 'error', lost: 'resync_response',
  broke: 'busted',                                     // a guess: we have no chips left
}
/** News that this program knows and does not need. */
const NEWS = new Set(['lobby_joined', 'hole_cards', 'community_cards', 'player_action'])

const OPTIONAL = true
const STREET_NAMES = ['preflop', 'flop', 'turn', 'river']
const ACTIONS = { fold: 'fold', check: 'check', call: 'call', raise: 'raise', allIn: 'all_in' }   // our name: theirs. all_in is a guess
const ACCEPTED = 'accepted'

/** Where a fact is in a message: [name of the field, the fact in plain words, how to read it, OPTIONAL]. */
const PLAYER = {                                       // chips and folded are needed only for players in the hand
  seat: ['seat', 'which seat a player has', seat], dealtIn: ['in_hand', 'whether a player is in the hand', flag], stack: ['stack', 'how many chips a player has', chips],
  bet: ['bet', 'how many chips a player has bet', chips], folded: ['folded', 'whether a player has folded', flag],
}
const WINNER = { seat: ['seat', 'who won', seat], amount: ['amount', 'how much a player won', chips] }
const FIELDS = {
  seated: { table: ['table_id', 'at which table we sit', id, OPTIONAL] },
  handStart: {
    hand: ['hand_id', 'which hand starts', id], table: ['table_id', 'at which table it starts', id, OPTIONAL], seat: ['seat', 'which seat is ours', seat, OPTIONAL], dealer: ['dealer_seat', 'who has the dealer button', seat, OPTIONAL],
    sb: ['blinds.small_blind', 'how high the small blind is', chips, OPTIONAL], bb: ['blinds.big_blind', 'how high the big blind is', chips, OPTIONAL], ante: ['blinds.ante', 'how high the ante is', chips, OPTIONAL],
  },
  picture: {                                           // pot: all chips of the hand, including the bets in front of the players
    hand: ['hand_id', 'which hand it shows', id], table: ['table_id', 'which table it shows', id], street: ['street', 'which betting round is being played', street],
    pot: ['pot', 'how many chips are in the pot', chips], board: ['board', 'which cards are on the table', cards(5)], actor: ['actor_seat', 'whose turn it is', seat],
    seat: ['hero.seat', 'which seat is ours', seat], cards: ['hero.hole_cards', 'which two cards we hold', cards(2, 2)], players: ['players', 'who is at the table', listOf(player, 32)],
  },
  turn: {
    hand: ['hand_id', 'in which hand we have to act', id], table: ['table_id', 'at which table we have to act', id], token: ['turn_token', 'for which turn the action is', id],
    pot: ['pot', 'how many chips are in the pot', chips], board: ['community_cards', 'which cards are on the table', cards(5)], offers: ['valid_actions', 'what we may do', offers],
  },
  accepted: { id: ['client_action_id', 'which action it accepted', id], status: ['status', 'whether it accepted the action', id], hand: ['hand_id', 'in which hand', id, OPTIONAL] },
  handEnd: { hand: ['hand_id', 'which hand is over', id, OPTIONAL], winners: ['winners', 'who won', listOf((x, at, kind) => pick(WINNER, x, true, kind, at + '.'), 32), OPTIONAL] },
  error: { message: ['message', 'what is wrong', id, OPTIONAL] },
  rejected: { message: ['reason', 'why', id, OPTIONAL] },
}

/** Amounts of a raise mean the total bet in this betting round, not the chips added. */
function offers(list, at, kind) {
  const out = { fold: false, check: false, call: null, raise: null, allIn: null, other: [] }, seen = new Set()
  if (!Array.isArray(list)) unreadable()
  list.forEach((x, i) => {
    const here = at + '[' + i + '].', { action } = pick({ action: ['action', 'what we may do', id] }, x, true, kind, here), type = Object.keys(ACTIONS).find((k) => ACTIONS[k] === action)
    if (!type) return void out.other.push(String(action))     // an action this program never uses
    if (seen.has(type)) unreadable()
    seen.add(type)
    if (type === 'call') out.call = pick({ amount: ['amount', 'how much it costs to call', chips] }, x, true, kind, here).amount
    else if (type === 'raise') out.raise = pick({ min: ['min', 'how high a raise must be', chips], max: ['max', 'how high a raise may be', chips] }, x, true, kind, here)
    else if (type === 'allIn') out.allIn = pick({ amount: ['amount', 'how much an all-in is', chips, OPTIONAL] }, x, true, kind, here)
    else out[type] = true
  })
  return out
}

const SAY = {                                          // what we send
  join: () => ({ type: 'join_lobby', buy_in: BUY_IN }),
  act: ({ hand, token, id, type, amount }) => ({ type: 'action', hand_id: hand, turn_token: token, client_action_id: id, action: ACTIONS[type], ...(type === 'raise' ? { amount } : {}) }),
}
// ====================================================================================================================

// ---- reading messages. A reader returns the value or throws; pick() turns that into a sentence that says what is missing.

function unreadable() { throw new TypeError('unreadable') }
function id(x) { return (typeof x === 'string' && x.length > 0 && x.length <= 500) || Number.isSafeInteger(x) ? x : unreadable() }
function chips(x) { return Number.isSafeInteger(x) && x >= 0 ? x : unreadable() }
function seat(x) { return Number.isSafeInteger(x) && x >= 0 && x < 1000 ? x : unreadable() }
function flag(x) { return typeof x === 'boolean' ? x : unreadable() }
function street(x) { return STREET_NAMES.includes(x) ? STREET_NAMES.indexOf(x) : unreadable() }
function card(x) { return typeof x === 'string' && /^[2-9TJQKA][cdhs]$/.test(x) ? '23456789TJQKA'.indexOf(x[0]) * 4 + 'cdhs'.indexOf(x[1]) : unreadable() }
function listOf(read, most, least = 0) { return (x, at, kind) => Array.isArray(x) && x.length >= least && x.length <= most ? x.map((y, i) => read(y, at + '[' + i + ']', kind)) : unreadable() }
function cards(most, least) { return listOf(card, most, least) }
function player(x, at, kind) {
  const { seat: number, dealtIn } = pick({ seat: PLAYER.seat, dealtIn: PLAYER.dealtIn }, x, true, kind, at + '.'), rest = pick(PLAYER, x, dealtIn, kind, at + '.')
  return { seat: number, dealtIn, stack: rest.stack, bet: rest.stack === null ? null : rest.bet ?? 0, folded: rest.folded }
}

/** Reads the facts of a list like FIELDS.turn. strict: a missing fact is a Refusal; otherwise it is null. */
function pick(facts, from, strict, kind, prefix = '') {
  const out = {}
  for (const [name, [path, words, read, optional]] of Object.entries(facts)) {
    const raw = path.split('.').reduce((x, key) => x !== null && typeof x === 'object' && Object.hasOwn(x, key) ? x[key] : undefined, from)
    out[name] = null
    try { out[name] = read(raw, prefix + path, kind) } catch (e) {        // no reader accepts undefined or null
      if (!strict || optional) continue
      if (e instanceof Refusal) throw e
      throw new Refusal('missing', NAME + (raw === undefined || raw === null ? ' did not say ' : ' sent something unreadable instead of saying ') + words + ' ("' + prefix + path + '" in "' + MESSAGES[kind] + '").')
    }
  }
  return out
}
const read = (kind, message, strict = true) => pick(FIELDS[kind], message, strict, kind)
const KINDS = new Map(Object.entries(MESSAGES).map(([kind, type]) => [type, kind]))

// ---- the connection

const SIGN_IN_MS = 10000, CONFIRM_MS = 4000, SILENT_MS = 300000, IDLE_MS = 60000
const RETRIES = 2                                      // new questions after a late or unusable answer, as in the simulator
const LONGEST_MESSAGE = 256 * 1024, MEMORY = 1000     // characters; how many turns, hands and actions are remembered
const LOOK = ' Look at your seat on the ' + NAME + ' website before you connect again.'
const UNCONFIRMED = ' The last action was not confirmed, check it on the platform before connecting again.'
const BROKE = 'Our chips at this table are used up, so the connection was closed. To buy in again with ' + BUY_IN.toLocaleString('en-US') + ' chips, paste the key and press Connect.'

function cleanKey(x) {
  const key = typeof x === 'string' ? x.trim().replace(/^Bearer\s+/i, '') : ''
  if (!key) throw new UserError('no-key', 'Paste the bot key that ' + NAME + ' gave you first.')
  if (!/^[\x21-\x7e]{8,500}$/.test(key)) throw new UserError('bad-key', 'This does not look like a bot key. Copy it again from ' + NAME + ': one line, without spaces.')
  return key
}

/** Words of the platform that can be shown: one short line. */
const plain = (text) => String(text).replace(/[^\x20-\x7e]+/g, ' ').replace(/"/g, "'").replace(/\S{25,}/g, '...').trim().slice(0, 160)
/** The same, but nothing at all when a part of the key is in them. */
function safe(text, key) {
  if (typeof text !== 'string') return ''
  const low = text.toLowerCase(), secret = key.toLowerCase()
  for (let i = 0; i + 6 <= secret.length; i++) if (low.includes(secret.slice(i, i + 6))) return ''
  return plain(text)
}
/** The platform's own words for the user, in quotes. */
function quote(text, key) { const words = safe(text, key); return words ? ' It says: "' + words + '".' : '' }

/** For the case that the platform says something important under another name. */
function unknown(link) { const names = [...link.unknown].filter(Boolean).map((x) => '"' + x + '"'); return names.length ? ' It also sent messages that this program does not know: ' + names.join(', ') + '.' : '' }

/** Remembers the newest ones. */
function remember(map, name, value) { map.set(name, value); if (map.size > MEMORY) map.delete(map.keys().next().value) }

/** The newest picture of the table, read completely. */
function picture(link) {
  if (!link.picture) throw new Refusal('missing', NAME + ' asked for an action without showing the table first.')
  return read('picture', link.picture)
}

/** Which version is asked when one cannot help in a turn. OLDEST needs only the chips on the table, the others the story of the whole hand. */
const OLDER = { '5.41': '5.40', '5.40': '5.39' }, OLDEST = '5.39'
/** Why a version could not help, for the history. The connection goes on with an older one. */
const OLD_WAY = {
  'refused-input': (version) => 'Solver ' + version + ' could not calculate this situation',
  illegal: (version) => NAME + ' does not offer what solver ' + version + ' chose',
  unclear: () => 'What happened before in this hand was no longer certain',
}

/**
 * A decision by the rules, in the words of the platform's offers. c: the question. A platform may take no higher raise than the
 * richest opponent can still answer. A raise above that is the same bet, the chips on top of it would only come back. So it is
 * sent as the highest one. Everything else that is not offered is refused.
 */
function offered(d, c) {
  const { canRaise, minRaiseTo, maxRaiseTo } = c.legal, enough = Math.max(...c.rows.filter((r, i) => i !== c.seat && !r[3] && r[0] > 0).map((r) => r[0] + r[1]))
  const amount = (x) => { const to = Math.min(maxRaiseTo, Math.max(minRaiseTo, x.amount)); return x.type === 'raise' && canRaise && Math.min(to, x.amount) >= enough ? to : x.amount }
  const to = amount(d), why = illegal(d.type, to, c), paid = paidFor(d.type, to, c), choices = []
  if (why) throw new Refusal('illegal', 'The solver chose an action that ' + NAME + ' does not offer: ' + why)
  for (const x of d.choices.map((x) => ({ ...x, amount: amount(x) }))) {      // two raises that mean the same are one choice
    const twin = choices.find((y) => y.type === x.type && y.amount === x.amount)
    if (twin) { if (x.share !== null) twin.share += x.share } else choices.push(x)
  }
  choices.find((x) => x.type === d.type && x.amount === to).value = d.value
  return { ...d, amount: to, paid, allIn: paid > 0 && paid === c.rows[c.seat][0], choices }
}

class OpenPoker extends EventEmitter {
  #solver; #history; #Socket; #now; #pace
  #link = null                                         // everything that belongs to one connection; null = not connected
  #play = null                                         // what the dashboard shows of the last connection that played
  #status = 'off'; #text = 'Not connected'; #lastId = 0

  /** pace: how much 5.41 calculates on this computer, the same as at the other tables. WebSocketClass exists for the tests, which have to answer in place of the platform. The program never passes it. */
  constructor({ solver, history, WebSocketClass = globalThis.WebSocket, now = () => performance.now(), pace = new Pace() }) {
    super()
    this.#solver = solver; this.#history = history; this.#Socket = WebSocketClass; this.#now = now; this.#pace = pace
  }

  /** True from connect() until the connection has ended. */
  get playing() { return this.#link !== null && !this.#link.testing }

  /** Signs in and leaves again without joining a table. Resolves to { ok, text }; throws a UserError when it cannot be tried. */
  test(key) { return this.#open(key, true) }

  /**
   * Signs in and asks for a seat at one table. Resolves to { ok, text } as soon as the sign-in has worked or failed; the
   * play then goes on until disconnect(), emergency() or a problem. view() shows how it is going.
   */
  connect(key) { return this.#open(key, false) }

  /** Closes the connection. text: why, for the user. Nothing happens when there is no connection. */
  disconnect(text = 'You disconnected from ' + NAME + '.') { this.#leave(text, 'disconnected') }

  /** Closes the connection at once and drops a running decision. An action that was already sent cannot be taken back. */
  emergency() { this.#leave('Emergency stop. The connection to ' + NAME + ' was closed.', 'emergency') }

  #leave(text, code) {
    const hand = this.playing && this.#play.table.hand
    this.#stop('off', text + (hand && !hand.over && hand.dealtIn ? ' A hand was still being played; ' + NAME + ' finishes it without this program.' : ''), code)
  }

  /** The "platform" object of SPEC.md section 6. */
  view() {
    const p = this.#play, game = p && p.table.view(), time = p && p.timing.view()
    return { id: 'openpoker', name: NAME, verified: VERIFIED, status: this.#status, text: this.#text, hands: p ? p.stats.hands : 0, decisions: p ? p.sent : 0, confirmed: p ? p.stats.decisions : 0,
      table: game ? { id: 1, status: p.status, text: p.text, held: null, ...game, turn: null, review: null, decision: p.decision, stats: { ...p.stats, p50: time.p50, p95: time.p95 }, tournament: null, cash: null, habits: null } : null }
  }

  // ---- opening and closing

  async #open(given, testing) {
    if (this.#link) throw new UserError('already-connected', NAME + ' is already connected. Press Disconnect first.')
    const key = cleanKey(given)
    // With this switch any computer could pretend to be the platform and receive the key. The launcher removes it.
    if (process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0') throw new UserError('not-safe', 'Checking of secure connections is switched off on this PC (NODE_TLS_REJECT_UNAUTHORIZED), so the key would not be safe. Start EightMax Workbench with its own icon and try again.')
    const solver = this.#solver.status()
    if (!testing && solver.status !== 'ready') throw new UserError('solver-' + solver.status, solver.status === 'starting' ? 'The solver is still starting. Please try again in a moment.' : solver.text)
    return new Promise((done) => {
      const link = this.#link = { id: randomUUID(), testing, key, done, socket: null, signedIn: false, table: null, picture: null, turn: null, due: null, pending: null, abort: null, unknown: new Set(),
        clock: null, limit: null, silence: null, quiet: null, idle: null, tokens: new Map(), hands: new Map(), confirmed: new Map() }
      if (!testing) this.#play = { table: new BotTable(NAME), status: 'waiting', text: 'Waiting for the first hand', decision: null, sent: 0, stats: { hands: 0, decisions: 0, late: 0, refused: 0, retries: 0 }, timing: new Timing() }
      link.clock = setTimeout(() => this.#stop('error', NAME + ' did not confirm the sign-in within ' + SIGN_IN_MS / 1000 + ' seconds. Check the internet connection and try again.' + unknown(link), 'sign-in'), SIGN_IN_MS)
      try { link.socket = new this.#Socket(ADDRESS, signIn(key)) } catch {     // the text of this error can contain the key
        return this.#stop('error', 'The connection to ' + NAME + ' could not be opened. Copy the key again and try once more.', 'sign-in')
      }
      link.socket.onmessage = (e) => this.#receive(link, e.data)
      link.socket.onclose = link.socket.onerror = (e) => this.#closed(link, e)
      this.#go('connecting', testing ? 'Testing the sign-in' : 'Connecting to ' + NAME)
    })
  }

  #closed(link, e) {
    if (this.#link !== link) return
    const words = quote(e && e.reason, link.key)
    // A refused key and a missing internet connection look the same from here.
    if (!link.signedIn) this.#stop('error', NAME + ' did not accept the connection.' + words + ' Check the bot key and the internet connection, then try again.', 'sign-in')
    else this.#stop('error', 'The connection to ' + NAME + ' ended.' + words + (link.pending ? '' : LOOK), 'connection-lost')
  }

  /** The only way a connection ends. After the first line nothing of it can decide or send anything any more. */
  #stop(status, text, code) {
    const link = this.#link
    if (!link) return
    this.#link = null
    for (const timer of [link.clock, link.limit, link.silence, link.idle, link.pending && link.pending.timer]) clearTimeout(timer)
    if (link.abort) link.abort.abort()
    if (link.socket) {
      link.socket.onmessage = link.socket.onclose = link.socket.onerror = null
      try { link.socket.close() } catch { /* it was not open any more */ }
    }
    link.key = ''
    if (link.pending) { status = 'error'; text += UNCONFIRMED }
    if (!link.testing) { this.#play.status = 'stopped'; this.#play.text = 'Disconnected' }
    link.done({ ok: false, text })                     // no effect when the sign-in has already been decided
    this.#history.event({ source: 'openpoker', code: 'platform:' + code, text })
    if (link.signedIn && !link.testing) this.#history.end({ reason: code, text, ...this.#play.stats })
    this.#go(status, text)
  }

  /** Something was missing, contradictory or impossible: no action, the end of the connection, and a sentence that says why. */
  #giveUp(e) {
    const link = this.#link, known = e instanceof Refusal
    if (!link) return
    this.#stop('error', (known ? e.message : 'Something unexpected happened in this program.') + (link.pending ? '' : ' Nothing more was sent and the connection was closed.' + LOOK), known ? e.code : 'internal')
  }

  #go(status, text) { this.#status = status; this.#text = text; this.emit('change') }
  #show(status, text) { this.#play.status = status; this.#play.text = text; this.emit('change') }

  /**
   * Without a word for a long time in the middle of a hand the connection is dead, even if nobody closed it. Between two
   * hands it may only be a quiet table: then the user decides.
   */
  #listen(link) {
    clearTimeout(link.silence)
    if (link.quiet !== null) { this.#go(this.#status, link.quiet); link.quiet = null }
    link.silence = setTimeout(() => {
      const hand = link.testing ? null : this.#play.table.hand, silent = NAME + ' has not said anything for ' + SILENT_MS / 60000 + ' minutes'
      if (hand && !hand.over) return this.#stop('error', silent + ', so the connection was closed.' + LOOK, 'connection-lost')
      link.quiet = this.#text; this.#go(this.#status, silent + '. If it goes on like this, press Disconnect and then Connect.')
    }, SILENT_MS)
  }

  // ---- messages from the platform

  #receive(link, data) {
    if (this.#link !== link) return
    try {
      this.#listen(link)
      if (typeof data !== 'string' || data.length > LONGEST_MESSAGE) throw new Refusal('missing', NAME + ' sent a message this program cannot read.')
      let m = null
      try { m = JSON.parse(data) } catch { /* answered below */ }
      if (m === null || typeof m !== 'object' || typeof m.type !== 'string') throw new Refusal('missing', NAME + ' sent a message this program cannot read.')
      this.#handle(link, KINDS.get(m.type), m)
    } catch (e) { this.#giveUp(e) }
  }

  #handle(link, kind, m) {
    const cash = realMoney(m)
    if (cash) throw new Refusal('real-money', 'A message from ' + NAME + ' seems to say that this table is for real money ("' + (safe(cash, link.key) || safe(cash.slice(0, cash.indexOf(': ')), link.key) || safe(m.type, link.key)) + '"). This program plays for virtual chips only.')
    if (!kind) { if (!NEWS.has(m.type) && link.unknown.size < 5) link.unknown.add(safe(m.type, link.key)); return }
    if (kind === 'error' || kind === 'rejected') {
      const words = quote(read(kind, m).message, link.key)
      return this.#stop('error', (kind === 'rejected' ? NAME + ' refused the action.' : link.signedIn ? NAME + ' reported a problem.' : NAME + ' refused the sign-in.') + words + (link.signedIn ? link.pending ? '' : LOOK : ' Check the bot key and try again.'), kind)
    }
    if (kind === 'signedIn') return this.#signedIn(link)
    if (!link.signedIn) throw new Refusal('contradiction', NAME + ' sent news of a table before it confirmed the sign-in.')
    if (kind === 'lost') throw new Refusal('missing', NAME + ' says that messages were lost on the way.')
    if (kind === 'broke') return this.#stop('off', BROKE, 'broke')
    if (kind === 'seated') return this.#seated(link, read(kind, m))
    if (kind === 'handStart') return this.#handStart(link, read(kind, m))
    if (kind === 'picture') return this.#picture(link, m, read(kind, m, false))
    if (kind === 'turn') {
      const turn = read(kind, m), { offers } = turn
      offers.other = offers.other.map((x) => safe(x, link.key) || '...')      // these names can be shown and saved
      return this.#turn(link, turn)
    }
    if (kind === 'accepted') return this.#accepted(link, read(kind, m))
    if (kind === 'handEnd') return this.#handEnd(link, read(kind, m))
  }

  #signedIn(link) {
    if (link.signedIn) return                          // said twice: still one sign-in and one seat
    link.signedIn = true; clearTimeout(link.clock)
    const text = link.testing ? 'The sign-in works. No table was joined.' : 'Signed in. Asking for a seat with ' + BUY_IN.toLocaleString('en-US') + ' chips.'
    link.done({ ok: true, text })
    if (link.testing) return this.#stop('off', text, 'tested')
    this.#history.begin({ id: link.id, source: 'openpoker', startedAt: Date.now() })      // one file for each connection
    this.#history.event({ source: 'openpoker', code: 'platform:connected', text })
    this.#status = 'signed-in'; this.#text = text
    link.socket.send(JSON.stringify(SAY.join()))
    this.emit('change')
  }

  #seated(link, { table }) {
    if (link.table !== null && table !== null && table !== link.table) throw new Refusal('wrong-table', NAME + ' gave us a seat at a second table. This program plays at one table only.')
    link.table ??= table
    if (this.#status === 'signed-in') this.#go('waiting', 'We have a seat. Waiting for the next hand.')
  }

  #handStart(link, h) {
    const { table } = this.#play, now = table.hand
    this.#sameTable(link, h.table)
    if (link.hands.has(h.hand)) {                      // said twice, or late; the hand is not started again
      if (now.id === h.hand && h.seat !== null && h.seat !== now.seat) throw new Refusal('wrong-seat', 'Two messages give us different seats in the same hand.')
      return
    }
    if (link.turn) throw new Refusal('stale', 'A new hand started before our action was sent.')
    this.#asked(link, null)
    this.#handOver(null)                               // in case nobody told us the end of the last one
    clearTimeout(link.idle)
    remember(link.hands, h.hand); link.picture = null; link.handStarted = Date.now()
    table.begin(h)
    this.#show('dealing', 'Dealing hand ' + table.hand.number)
  }

  /** table: the number of the table in a message, or null. */
  #sameTable(link, table) {
    if (link.table !== null && table !== null && table !== link.table) throw new Refusal('wrong-table', NAME + ' shows another table than the one where we have a seat.')
    link.table ??= table
  }

  #picture(link, m, s) {
    const { table } = this.#play
    // Pictures of a hand that was already going on when we came, or late ones of an older hand.
    if (!table.hand || (s.hand !== null && s.hand !== table.hand.id)) return
    this.#sameTable(link, s.table)
    link.picture = m
    table.observe(s)
    const { over, number, dealtIn, seat: ours } = table.hand
    if (over) return void this.emit('change')
    this.#asked(link, link.turn || link.pending ? null : table.due)
    // Before our first hand the platform may show 0 chips because we have not bought in yet.
    if (dealtIn === false && this.#play.stats.hands && s.players && s.players.some((p) => p.seat === ours && p.stack === 0)) return this.#stop('off', BROKE, 'broke')
    if (dealtIn !== null) { this.#status = dealtIn ? 'playing' : 'waiting'; this.#text = dealtIn ? 'Playing hand ' + number : 'We have a seat. This hand is played without us.' }
    const who = table.turnOf
    if (link.pending && link.pending.number === number) this.emit('change')
    else if (link.due) this.#show('waiting', 'Our turn. Waiting for ' + NAME + ' to ask for the action')
    else this.#show(who ? 'thinking' : 'dealing', who ? (who.mine ? 'Our seat (' + who.name + ')' : who.name) + ' is thinking' : 'Dealing hand ' + number)
  }

  /**
   * due: the turn that the newest picture announced and for which nobody has asked us yet, or null. When such a turn goes by,
   * the platform asks in a way this program does not understand. Without this look it would lose its blinds hand after hand.
   */
  #asked(link, due) {
    if (link.due !== null && link.due !== due) throw new Refusal('not-asked', 'It was our turn, but ' + NAME + ' did not ask for our action in a way this program knows.' + unknown(link))
    link.due = due
  }

  #turn(link, turn) {
    const { token, ...rest } = turn, same = JSON.stringify(rest), name = JSON.stringify([turn.hand, token].map(String))      // the numbers may begin again in every hand
    if (link.tokens.has(name)) {                       // one turn gets one action, however often it is announced
      if (link.tokens.get(name) !== same) throw new Refusal('contradiction', NAME + ' announced the same turn twice with different facts.')
      return
    }
    if (link.pending) throw new Refusal('contradiction', NAME + ' asked for the next action before it confirmed the last one.')
    if (link.turn) throw new Refusal('contradiction', NAME + ' asked for two actions at the same time.')
    const c = this.#play.table.question(picture(link), turn)
    remember(link.tokens, name, same)
    link.turn = turn; link.due = null
    this.#show('thinking', 'Our seat (' + this.#play.table.turnOf.name + ') is thinking')
    this.#decide(link, turn, c).catch((e) => { if (this.#link === link) this.#giveUp(e) })
  }

  #handEnd(link, { hand, winners }) {
    const { table } = this.#play, now = table.hand
    if (!now || now.over || (hand !== null && hand !== now.id)) return
    if (link.turn) throw new Refusal('stale', 'The hand ended before our action was sent.')
    this.#asked(link, null)
    this.#handOver(winners)
    const v = table.view()
    this.#show('result', v && v.result ? v.result.text : 'The hand is over')
  }

  #handOver(winners) {
    const { table, stats } = this.#play, now = table.hand
    if (!now || now.over) return
    table.finish(winners)
    const link = this.#link
    clearTimeout(link.idle)
    link.idle = setTimeout(() => this.#go('waiting', 'We have a seat. Waiting for the next hand.' + unknown(link)), IDLE_MS)
    if (!now.dealtIn) return
    stats.hands++
    const { hand, bb, board, pot, seats, actions, result } = table.view(), won = result.winners.reduce((n, w) => n + w.amount, 0)
    this.#history.hand({ source: 'openpoker', session: this.#link.id, table: null, hand, startedAt: this.#link.handStarted, endedAt: Date.now(), bb, board, pot: won || pot,
      players: seats.filter((s) => !s.out).map(({ seat, position, cards }) => ({ seat, position, cards })), actions, winners: result.winners, showdown: result.showdown, text: result.text })
  }

  // ---- our turn

  /**
   * From "your turn" to the sent action. c: the question. Solver 5.41 is asked, and when it cannot help here 5.40, at once and in the time
   * that is left. Both need the story of the whole hand. When that is not known, or when 5.40 cannot help either, 5.39 is asked: it needs
   * only the chips on the table. Everything is looked at again right before sending. Nothing is kept about the other players here.
   * After an answer that came too late 5.41 calculates less, for the next try and for a while after it (pace.js).
   */
  async #decide(link, turn, c) {
    const { table, stats } = this.#play, solves = c.board.length === 5 && c.rows.filter((r) => !r[3]).length === 2
    const first = this.#now(); let began = first, less = this.#pace.less(solves), story = table.story(c), version = story ? NEWEST : OLDEST      // the time limit is that of one try; the time of the decision goes through all of them
    for (let failures = 0; ;) {
      const number = this.#lastId = this.#lastId % 2000000000 + 1, more = { luck: { roll: randomInt(1000), seed: randomInt(2 ** 47) }, build: this.#solver.status().build, effort: USUAL - less }
      const chips = wire539(number, c), asked = ask(version, number, c, story, more).wire
      const a = await this.#ask(link, { id: number, wire: asked, version, deadline: began + LIMIT_MS })
      // From here to the send nothing else can run: an emergency stop comes either before or after it.
      if (this.#link !== link) return
      const now = this.#now()
      c = table.question(picture(link), turn)
      if (wire539(number, c) !== chips) throw new Refusal('stale', 'The table changed while the solver was calculating.')
      if (story) story = table.story(c)
      let trouble = a.error || null, d = null
      if (!trouble && now > began + LIMIT_MS) trouble = { code: 'late' }
      if (!trouble && version !== OLDEST && !(story && ask(version, number, c, story, more).wire === asked)) trouble = { code: 'unclear' }
      if (!trouble) try { d = this.#understood(a.reply, ask(version, number, c, story, more), story) } catch (e) { if (!(e instanceof Refusal)) throw e; trouble = e }
      if (d) {
        const mine = version === NEWEST; if (mine) this.#pace.inTime()
        return this.#send(link, turn, c, { ...d, id: number, waitMs: a.waitMs, ms: now - first, tries: failures + 1, lastMs: now - began, ...(mine && less ? { less } : {}) })
      }
      if (['missing', 'blocked', 'not-ready', 'aborted'].includes(trouble.code)) throw new Refusal('solver-' + trouble.code, trouble.code === 'aborted' ? 'The calculation was stopped.' : trouble.message)
      if (version !== OLDEST && Object.hasOwn(OLD_WAY, trouble.code)) {      // still the same attempt with the same time limit, and no newer version until this turn is over
        const why = OLD_WAY[trouble.code](version)
        version = trouble.code === 'unclear' ? OLDEST : OLDER[version]; if (version === OLDEST) story = null
        this.#history.event({ source: 'openpoker', code: 'old-way:' + trouble.code, text: why + ', so solver ' + version + ' was asked.' })
        continue
      }
      const late = trouble.code === 'late'; if (version === NEWEST) less = this.#pace.next(solves, less, trouble.code)
      stats[late ? 'late' : 'refused']++
      this.#history.event({ source: 'openpoker', code: (late ? 'late:' : 'refused:') + trouble.code, text: late ? 'The solver did not answer in time' : trouble.message })
      if (++failures > RETRIES) throw new Refusal('solver', late ? 'The solver was too slow three times in a row. Close other programs, then connect again.' : 'The solver gave no usable answer three times in a row (' + trouble.message + ').')
      stats.retries++; this.emit('change')
      began = this.#now()
    }
  }

  /** The decision in an answer of the solver, or a Refusal. It has to follow the rules, as the solver knows only these, and then the offers of the platform. */
  #understood(reply, q, story) {
    const c = q.view, [stack, bet] = c.rows[c.seat], rules = { ...c, legal: story ? story.legal : { ...c.legal, maxRaiseTo: stack + bet } }
    return offered(understand({ ...q, view: rules }, reply), c)
  }

  /** Asks the solver, but never waits longer than the deadline, whatever the solver does. Resolves to its answer or { error }. */
  #ask(link, question) {
    return new Promise((resolve) => {
      const abort = link.abort = new AbortController(), timer = link.limit = setTimeout(() => { resolve({ error: { code: 'late' } }); abort.abort() }, Math.max(0, question.deadline - this.#now()))
      new Promise((answer) => answer(this.#solver.decide({ ...question, signal: abort.signal }))).then(resolve, (error) => resolve({ error })).finally(() => clearTimeout(timer))
    })
  }

  #send(link, turn, c, d) {
    if (link.socket.readyState > 1) throw new Refusal('not-playing', 'The connection to ' + NAME + ' ended before the action could be sent.')
    const p = this.#play, { position } = p.table.acted(c, d, d.ms), hand = p.table.hand.number
    const decision = { id: d.id, street: c.street, seat: c.seat, position, type: d.type, amount: d.amount, paid: d.paid, allIn: d.allIn, ms: d.ms, by: 'solver', cards: c.hero, board: c.board, pot: c.pot, bb: c.bb,
      samples: d.samples, exact: d.exact, close: d.close, mode: d.mode, learned: d.learned, utility: d.utility, value: d.value, solverMs: d.solverMs, waitMs: d.waitMs, tries: d.tries, lastMs: d.lastMs, choices: d.choices, assumed: d.assumed, ...calculated(d), ...(d.less ? { less: d.less } : {}) }
    const { raise } = turn.offers, name = d.type === 'raise' && !(raise && raise.min <= d.amount && d.amount <= raise.max) ? 'allIn' : d.type
    link.turn = null
    link.pending = { id: randomUUID(), hand: turn.hand, number: hand, decision, timer: setTimeout(() => this.#stop('error', NAME + ' did not answer the action within ' + CONFIRM_MS / 1000 + ' seconds, so the connection was closed.', 'unconfirmed'), CONFIRM_MS) }
    p.sent++; p.decision = shown(decision); p.status = 'acting'; p.text = this.#ours(decision) + ', waiting for ' + NAME + ' to accept it'
    link.socket.send(JSON.stringify(SAY.act({ hand: turn.hand, token: turn.token, id: link.pending.id, type: name, amount: d.amount })))
    this.emit('change')                                // only now: whoever listens cannot come between the last look and the action
  }

  #ours(d) { return (d.position ? 'Our seat (' + d.position + ') ' : 'Our seat ') + said(d) }

  #accepted(link, a) {
    const p = this.#play, sent = link.pending
    if (link.confirmed.has(a.id)) {
      if (a.status === ACCEPTED) return                // said twice
      throw new Refusal('contradiction', NAME + ' first accepted an action and refused it afterwards.')
    }
    if (!sent || a.id !== sent.id) throw new Refusal('contradiction', NAME + ' answered an action that this program did not send. Perhaps the same key is in use in another program.')
    if (a.status !== ACCEPTED || (a.hand !== null && a.hand !== sent.hand)) return this.#stop('error', NAME + ' did not accept the action.', 'rejected')
    clearTimeout(sent.timer)
    link.pending = null; remember(link.confirmed, a.id)
    p.stats.decisions++; p.timing.add(sent.decision.ms)
    // no table number: the numbers in the history belong to the tables of the simulator
    this.#history.add({ time: Date.now(), source: 'openpoker', session: link.id, table: null, hand: sent.number, ...sent.decision })
    const { number, over } = p.table.hand
    if (number === sent.number && !over) this.#show('acting', this.#ours(sent.decision)); else this.emit('change')
  }
}

module.exports = { OpenPoker }
