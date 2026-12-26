'use strict'
// Remembers what was decided: the newest entries in memory for the dashboard and the downloads, everything in files
// under history/ (one JSON object per line; a long session has several files). A full or read-only disk never stops the game.
// Finished hands are found again in these files, also those of earlier sessions.
const fs = require('node:fs'), path = require('node:path')
const TS = require('../engine/tournament-structure.js')
const { SEATS, unbet } = require('./decision.js'), { placesOf } = require('./config.js'), { PreflopStats } = require('./stats.js')

const KEEP = { decisions: 20000, hands: 2000, events: 1000 }
const LIMITS = { file: 100 * 1024 * 1024, folder: 300 * 1024 * 1024, waiting: 5 * 1024 * 1024 }
const SAVE_MS = 1000, AGAIN_MS = 5000
const PIECE = 256 * 1024, FIRST_LINE = 16 * 1024, SESSIONS = 4      // reading: bytes at a time, longest first line, sessions whose places are remembered
const NAME = /^(\d{4}-\d\d-\d\d_\d{6}_[0-9a-f]{8})(?:-(\d{1,4}))?\.jsonl$/
const digits = (id) => id.replace(/[^0-9a-f]/gi, '').slice(0, 8).toLowerCase().padEnd(8, '0')      // of a session, in the name of its files
/** The name of the files of a session: when it began, and the first digits of its id. */
function nameOf({ startedAt, id }) {
  const t = new Date(startedAt), two = (n) => String(n).padStart(2, '0')
  return t.getFullYear() + '-' + two(t.getMonth() + 1) + '-' + two(t.getDate()) + '_' + two(t.getHours()) + two(t.getMinutes()) + two(t.getSeconds()) + '_' + digits(id)
}
const age = (name) => name.replace(/(?:-(\d+))?\.jsonl$/, (_, part = '1') => '_' + part.padStart(4, '0'))      // sorts the parts of a session by number
const note = (text) => JSON.stringify({ kind: 'note', text }) + '\n'
const RANKS = '23456789TJQKA', SUITS = 'cdhs'
const cards = (list) => list.map((c) => RANKS[c >> 2] + SUITS[c & 3]).join(' ')
const isObject = (x) => x !== null && typeof x === 'object' && !Array.isArray(x)
const parsed = (text) => { try { const x = JSON.parse(text); return isObject(x) ? x : null } catch { return null } }
/** A file that was just removed, or that another program holds, is simply not there. Everything else is a fault of this program. */
const gone = (e) => { if (!e.syscall) throw e }
const isHand = (h) => h !== null && h.kind === 'hand' && Number.isInteger(h.hand) && [h.players, h.actions].every((list) => Array.isArray(list) && list.every(isObject))
const isDecision = (d) => d.kind === 'decision' && Number.isInteger(d.seat) && [d.cards, d.board, d.choices].every(Array.isArray) && d.choices.every(isObject)

/** A list that keeps its newest entries without moving the whole list each time. */
class Recent {
  constructor(size) { this.size = size; this.items = [] }
  push(x) { this.items.push(x); if (this.items.length >= this.size * 1.2) this.items = this.items.slice(-this.size) }
  newest(n, keep = () => true) { const out = []; for (let i = this.items.length - 1; i >= 0 && out.length < n; i--) if (keep(this.items[i])) out.push(this.items[i]); return out }
  all() { return this.items.slice(-this.size) }
}

/** Adds text to the end of a file, all of it or nothing: a full disk takes only the first half of a line. */
async function append(file, text) {
  let size = 0
  try { size = (await fs.promises.stat(file)).size } catch (e) { if (e.code !== 'ENOENT') throw e }
  try { await fs.promises.appendFile(file, text) } catch (e) { await fs.promises.truncate(file, size).catch(() => {}); throw e }
}

/** Calls back with every whole line from this place of a file on, and with where it begins. Other work has its turn after each piece. */
async function eachLine(file, from, fn) {
  const handle = await fs.promises.open(file, 'r'), piece = Buffer.allocUnsafe(PIECE)
  let at = from
  try {
    for (;;) {
      const { bytesRead } = await handle.read(piece, 0, PIECE, at), text = piece.subarray(0, bytesRead)
      let begin = 0
      for (let end; (end = text.indexOf(10, begin)) >= 0; begin = end + 1) fn(text.subarray(begin, end), at + begin)
      if (begin) at += begin             // the line that was cut here is read again as a whole
      else if (bytesRead === PIECE) at += PIECE      // no line of ours is that long
      else return
    }
  } finally { await handle.close() }
}

/** The finished hands of one session, and where they and their decisions stand in its files. */
class Places {
  hands = []                             // in the order of the files: { table, hand, lines: [part, offset, length, …] }; the last line is the hand itself
  #dir; #files = new Map(); #read = new Map(); #open = new Map(); #busy = Promise.resolve()      // read: how far, by part. open: lines whose hand is not finished yet

  constructor(dir) { this.#dir = dir }

  /** files: Map part -> name. Takes in what is new. Requests at the same time wait for each other and read nothing twice. */
  update(files) { return this.#busy = this.#busy.catch(() => {}).then(() => this.#update(files)) }

  async #update(files) {
    this.#files = files
    for (const part of [...this.#read.keys()]) if (!files.has(part)) this.#forget(part)
    for (const part of files.keys()) {
      try {
        const { size } = await fs.promises.stat(this.#path(part))
        if (size < this.#read.get(part)) this.#forget(part)      // somebody has changed it
        if (size > (this.#read.get(part) || 0)) await eachLine(this.#path(part), this.#read.get(part) || 0, (line, at) => { this.#take(part, line, at); this.#read.set(part, at + line.length + 1) })
      } catch (e) { gone(e) }            // what was read so far counts
    }
  }

  #path(part) { return path.join(this.#dir, this.#files.get(part)) }

  #forget(part) { this.#read.delete(part); this.hands = this.hands.filter((h) => h.lines.at(-3) !== part) }

  /** Of a decision only the beginning is looked at. A hand is read as a whole, so that a damaged one is not listed. */
  #take(part, line, at) {
    const [, kind, table, hand] = /^\{"kind":"(decision|hand)",.*?"table":(\d+|null),"hand":(\d+)/.exec(line.toString('latin1', 0, 300)) || [], key = table + '/' + hand
    if (!kind || (kind === 'hand' && !isHand(parsed(line.toString())))) return
    const lines = this.#open.get(key) || []
    lines.push(part, at, line.length)
    if (kind === 'decision') return void this.#open.set(key, lines)
    this.#open.delete(key); this.hands.push({ table: table === 'null' ? null : Number(table), hand: Number(hand), lines })
  }

  /** These lines as objects. What cannot be read any more is left out. */
  async read(lines) {
    const open = new Map(), out = []
    try {
      for (let i = 0; i < lines.length; i += 3) {
        const [part, at, size] = lines.slice(i, i + 3)
        try {
          if (!open.has(part)) open.set(part, await fs.promises.open(this.#path(part), 'r'))
          const { buffer, bytesRead } = await open.get(part).read(Buffer.allocUnsafe(size), 0, size, at), x = parsed(buffer.toString('utf8', 0, bytesRead))
          if (x) out.push(x)
        } catch (e) { gone(e) }
      }
    } finally { for (const handle of open.values()) await handle.close() }
    return out
  }
}

/** The files of all sessions, for reading. Names from outside never become a path: a session is found by the id in its first line. */
class Archive {
  #dir; #first = new Map(); #places = new Map()
  constructor(dir) { this.#dir = dir }

  /** The files of each session: Map name -> Map part -> file name, the parts in their order. */
  async #files() {
    const found = new Map(), names = this.#dir ? await fs.promises.readdir(this.#dir).catch(() => []) : []
    for (const file of names) { const [, name, part = '1'] = NAME.exec(file) || []; if (name) found.set(name, [...(found.get(name) || []), [Number(part), file]]) }
    for (const [name, parts] of found) found.set(name, new Map(parts.sort((a, b) => a[0] - b[0])))
    return found
  }

  /** The first line of a session, from its first file that has one. It never changes, so it is read only once. */
  async #about(files) {
    for (const file of files.values()) {
      if (this.#first.has(file)) return this.#first.get(file)
      try {
        const handle = await fs.promises.open(path.join(this.#dir, file), 'r')
        try {
          const { buffer, bytesRead } = await handle.read(Buffer.allocUnsafe(FIRST_LINE), 0, FIRST_LINE, 0), text = buffer.subarray(0, bytesRead), s = parsed(text.toString('utf8', 0, Math.max(0, text.indexOf(10))))
          if (s && s.kind === 'session' && typeof s.id === 'string' && Number.isFinite(s.startedAt)) { this.#first.set(file, s); return s }
        } finally { await handle.close() }
      } catch (e) { gone(e) }
    }
    return null
  }

  /**
   * Did nobody but the app itself play here? Then the same can be played again. What the user has played, or a bot on its platform, comes only once. So does a file that cannot be read: nobody knows whose it is.
   */
  async replaceable(file) { const s = await this.#about(new Map([[1, file]])); return s !== null && s.source === 'simulator' && s.config?.you !== true }

  /** The first lines of all sessions. */
  async sessions() {
    const left = [...(await this.#files()).values()], out = []
    await Promise.all(Array.from({ length: 8 }, async () => { while (left.length) { const s = await this.#about(left.pop()); if (s) out.push(s) } }))
    return out
  }

  /** { about, places } of a session, up to date, or null when there is no such session. */
  async session(id) {
    for (const [name, files] of await this.#files()) {
      const about = name.endsWith('_' + digits(id)) ? await this.#about(files) : null
      if (!about || about.id !== id) continue
      const places = this.#places.get(name) || new Places(this.#dir)
      this.#places.delete(name); this.#places.set(name, places)      // the one used last stands last
      if (this.#places.size > SESSIONS) this.#places.delete(this.#places.keys().next().value)
      await places.update(files)
      return { about, places }
    }
    return null
  }
}

/** What was played for: what the winners got, and the rake. "pot" in a record counts all chips that were paid in, also those that nobody called and that went straight back. It is taken when the winners are not known. */
function playedFor({ winners, rake, pot }) {
  const won = Array.isArray(winners) ? winners.reduce((a, w) => a + w?.amount, rake ?? 0) : 0
  return Number.isSafeInteger(won) && won > 0 ? won : pot ?? null
}

/** Who went out of a tournament in this hand, and who won it, as the table says it (placesOf). It follows from the chips before and after the hand, so files of 6.13 tell it too; older ones do not know the chips before. */
function placesIn(h, config) {
  if (h.mode !== 'tournament' || !h.players.every((p) => p.before > 0 && p.stack >= 0)) return []
  const left = h.players.filter((p) => p.stack > 0), gone = h.players.filter((p) => !p.stack).map((p) => ({ seat: p.seat, startStack: p.before })), list = TS.placesForHand(h.players.length, gone, h.dealer, SEATS)
  if (left.length === 1) list.push({ seat: left[0].seat, place: 1, tiedWith: [] })
  try { return placesOf(list.map((x) => ({ ...x, button: h.dealer, seats: SEATS })), config) } catch { return [] }      // prizes that this version does not know
}

/** A finished hand as one line of a list. config: the settings of its session */
function short(h, config) {
  const me = Number.isInteger(h.you) ? h.players.find((p) => p.seat === h.you) : null
  return { table: h.table ?? null, hand: h.hand, endedAt: h.endedAt ?? null, players: h.players.length, pot: playedFor(h), bb: h.bb ?? null, board: Array.isArray(h.board) ? h.board : [], text: h.text || '',
    allIn: h.actions.some((a) => a.allIn === true) || h.players.some((p) => p.before === p.ante + p.blind), you: me ? me.stack - me.before : null, places: placesIn(h, config) }
}

class History {
  #dir; #build; #limits; #archive; #name = null; #part = 1; #file = null; #size = 0
  #waiting = []; #timer = null; #writing = Promise.resolve(); #lost = false      // waiting: [{ file, text }], in the order of writing
  problem = null                         // sentence for the diagnostics when files cannot be written

  constructor({ dir = null, build = '', keep = KEEP, limits = {}, againMs = AGAIN_MS } = {}) {
    this.#dir = dir; this.#build = build; this.#limits = { ...LIMITS, ...limits }; this.#archive = new Archive(dir); this.againMs = againMs
    this.keep = keep; this.#clear()
  }

  #clear() { this.decisions = new Recent(this.keep.decisions); this.finished = new Recent(this.keep.hands); this.events = new Recent(this.keep.events); this.stats = new PreflopStats(); this.counts = { decisions: 0, hands: 0 }; this.summary = null }

  /** A new session: the downloads and the statistics start again, the files of earlier sessions stay. */
  begin(session) {
    this.flush()
    this.#clear(); this.session = { ...session, build: this.#build }; this.#lost = false
    if (!this.#dir) return
    this.#name = nameOf(session)
    this.#open(1)
  }

  /** The first or the next file of the session. Each one can be read on its own. */
  #open(part) {
    this.#part = part; this.#size = 0
    this.#file = path.join(this.#dir, this.#name + (part > 1 ? '-' + part : '') + '.jsonl')
    this.#later(() => this.#tidy())
    this.#put(JSON.stringify({ kind: 'session', ...this.session, part }) + '\n')
  }

  add(d) { this.counts.decisions++; this.decisions.push(d); this.#write('decision', d) }
  hand(h) { this.counts.hands++; this.finished.push(h); this.stats.add(h); this.#write('hand', h) }
  event(e) { const x = { time: Date.now(), ...e }; this.events.push(x); this.#write('event', x) }
  end(e) { this.summary = e; this.#write('end', { time: Date.now(), ...e }); this.flush() }

  // ---- reading

  recent({ table = null, limit = 100 } = {}) { return this.decisions.newest(limit, table === null ? undefined : (d) => d.table === table) }
  hands({ table = null, limit = 50 } = {}) { return this.finished.newest(limit, table === null ? undefined : (h) => h.table === table).map((h) => ({ ...h, places: placesIn(h, this.session.config) })) }
  seatStats() { return this.stats.view() }

  /** The sessions whose hands can be looked at again, newest first: the present one and those in the files. */
  async sessions() {
    const { session } = this, line = (s, current) => ({ id: s.id, startedAt: s.startedAt, source: s.source === 'simulator' ? 'simulator' : 'platform', mode: s.config?.mode ?? null, tables: s.config?.tables ?? 1, seats: s.config?.seats ?? null, current })
    const earlier = (await this.#archive.sessions()).filter((s) => s.id !== session?.id).map((s) => line(s, false))
    return [...(session ? [line(session, true)] : []), ...earlier].sort((a, b) => b.startedAt - a.startedAt)
  }

  /**
   * All finished hands of a session, oldest first: { about (its first line), all: [{ table, hand, record or lines }], places, memory (its
   * decisions there) }. The present session is in memory; what memory no longer has comes from its files. All of it is from one moment: a new
   * session may begin while the files are read.
   */
  async #hands(id) {
    const { session, counts } = this, own = session !== undefined && (id === 'current' || id === session.id), here = own ? this.finished.items.map((record) => ({ table: record.table, hand: record.hand, record })) : [], memory = this.decisions.items
    if (own ? counts.hands === here.length : id === 'current') return { about: session, all: here, places: null, memory }
    if (own) await this.flush()
    const found = await this.#archive.session(own ? session.id : id), key = (h) => h.table + '/' + h.hand, known = new Set(here.map(key))
    return { about: own ? session : found?.about, all: [...(found ? found.places.hands.filter((h) => !known.has(key(h))) : []), ...here], places: found?.places || null, memory }
  }

  /** A part of the finished hands of a session, newest first, each as a short line; null when there is no such session. session: an id or 'current'; table: null for all. */
  async pastHands({ session = 'current', table = null, limit = 50, offset = 0 } = {}) {
    const { about, all, places } = await this.#hands(session)
    if (!about && session !== 'current') return null
    const wanted = table === null ? all : all.filter((h) => h.table === table), page = wanted.slice(Math.max(0, wanted.length - offset - limit), Math.max(0, wanted.length - offset)).reverse()
    const older = page.filter((h) => !h.record), read = older.length ? await places.read(older.flatMap((h) => h.lines.slice(-3))) : []
    return { total: wanted.length, hands: [...page.flatMap((h) => h.record || []), ...read.filter(isHand)].map((h) => short(h, about.config)) }
  }

  /** One finished hand with its decisions, the numbers of the hands before and after it at the same table, and the settings of its session; or null. */
  async record({ session = 'current', table = null, hand }) {
    const { about, all, places, memory } = await this.#hands(session), same = all.filter((h) => h.table === table), at = same.findLastIndex((h) => h.hand === hand), found = same[at]
    if (!found) return null
    const mine = (x) => x.table === table && x.hand === hand
    let { record } = found, decisions = record ? memory.filter(mine) : []
    if (!record || decisions.length < record.actions.length) {
      let from = places, { lines } = found
      if (record) { await this.flush(); from = (await this.#archive.session(about.id))?.places; lines = from?.hands.findLast(mine)?.lines }      // its decisions have left the memory
      const read = lines ? (await from.read(lines)).filter(mine) : [], bare = ({ kind, ...x }) => x, saved = read.filter(isDecision).map(bare)
      record ||= read.filter(isHand).map(bare)[0]
      if (saved.length > decisions.length) decisions = saved
      if (!record) return null
    }
    return { hand: record, decisions, previous: same[at - 1]?.hand ?? null, next: same[at + 1]?.hand ?? null, config: about.config || null }
  }

  exportCsv() {
    const cell = (x) => { const s = x === null || x === undefined ? '' : String(x); return /[",\n]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s }
    const none = (x) => x === null || x === undefined, bb = (x, d) => Math.round(x / d.bb * 100) / 100, value = (x, d) => none(x) ? '' : d.utility === 'ICM' ? (x / 100).toFixed(2) + ' % of prizes' : (x / d.bb).toFixed(2) + ' BB'
    const rows = [['Time (UTC)', 'Source', 'Table', 'Hand', 'Street', 'Seat', 'Position', 'Own cards', 'Board', 'Pot (BB)', 'Action', 'Bet total (BB)', 'Paid (BB)', 'All-in', 'Decision time (ms)', 'Calculated hands', 'Close decision', 'Estimated value', 'All choices',
      'Decided by', 'Way of deciding', 'How often (%)', 'Best choice', 'Estimated loss',
      'Calculation', 'Standard error', 'Distance from the solution (% of pot)', 'In the learned strategy (%)', 'Adjusted to seats', 'Risk with prizes', 'Practice opponent', 'Tries']]
    const HOW = { played: 'hands played to their end', solved: 'river solved', exact: 'exact', learned: 'only one choice', style: 'none' }      // only solver 5.41 says it
    const word = (type, d) => type === 'raise' && unbet(d) ? 'bet' : type      // as on the page; the other download and the files keep the word of the table, "raise"
    const most = (d) => d.best?.allIn ? d.best.amount : d.allIn && d.type === 'raise' ? d.amount : Infinity      // the bet that is all-in, where a record tells it: of the action itself, and of the best choice in a review
    const named = (c, d) => (c.type === 'raise' && c.amount >= most(d) ? 'all-in' : word(c.type, d)) + (c.amount ? ' ' + bb(c.amount, d) + ' BB' : ''), often = (c) => !c || none(c.share) ? '' : c.share / 10
    for (const d of this.decisions.all()) {
      const known = !none(d.value), chosen = d.choices.find((c) => c.type === d.type && c.amount === d.amount)      // not known: the solver could not look at this decision of the user
      rows.push([new Date(d.time).toISOString(), d.source, d.table, d.hand, d.street, d.seat + 1, d.position, cards(d.cards), cards(d.board), bb(d.pot, d), word(d.type, d), d.amount ? bb(d.amount, d) : '', bb(d.paid, d), d.allIn ? 'yes' : 'no', none(d.ms) ? '' : Math.round(d.ms), known ? d.samples : '', known ? (d.close ? 'yes' : 'no') : '',
        value(d.value, d), d.choices.map((c) => named(c, d) + (none(c.value) ? '' : ': ' + value(c.value, d)) + (often(c) === '' ? '' : ' (' + often(c) + ' %)')).join('; '),
        d.by === 'you' ? 'you' : 'solver', d.mode ? 'EightMax ' + d.mode : '', often(chosen), d.best ? named(d.best, d) : '', value(d.loss, d),
        HOW[d.method] || '', known && chosen ? value(chosen.se, d) : '', d.method === 'solved' ? Math.round(d.gap * 1e4) / 100 : '', none(chosen?.learned) ? '' : chosen.learned / 10, (d.adapted || []).map((seat) => seat + 1).join(' '), d.risk, d.style, d.tries])      // a record without the number of tries has only the time of the last one
    }
    return '\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n'
  }

  /** numbers: the totals of a session that still goes on; at its end it has told them itself. */
  exportJson(extra = {}, numbers = null) {
    return { format: 'eightmax-workbench-session', version: 1, cards: 'number = rank x 4 + suit; ranks 2..A = 0..12, suits c d h s = 0..3', amounts: 'chips; bb = big blind in chips; pot of a hand = all chips that were paid in, also those that nobody called and that went back',
      session: this.session || null, counts: { ...this.counts, decisionsIncluded: this.decisions.all().length, handsIncluded: this.finished.all().length }, ...extra, summary: numbers || this.summary, statistics: this.stats.view(), events: this.events.all(), hands: this.finished.all(), decisions: this.decisions.all() }
  }

  // ---- files

  #write(kind, data) {
    if (!this.#file) return
    const line = JSON.stringify({ kind, ...data }) + '\n'
    if (this.#size + line.length > this.#limits.file) { this.#put(note('This file is full. The session goes on in part ' + (this.#part + 1) + '.')); this.#open(this.#part + 1) }
    this.#put(line)
  }

  #put(line) {
    let last = this.#waiting.at(-1)
    if (!last || last.file !== this.#file) this.#waiting.push(last = { file: this.#file, text: '' })
    last.text += line; this.#size += line.length; this.#limit(last)
    this.#timer ??= setTimeout(() => this.flush(), SAVE_MS).unref()
  }

  /** Memory is no disk: of lines that cannot be written for a long time, the oldest are given up. */
  #limit(entry) {
    if (entry.text.length <= this.#limits.waiting) return
    this.#lost = true
    entry.text = note('Lines are missing here, because they could not be saved.') + entry.text.slice(entry.text.indexOf('\n', entry.text.length - this.#limits.waiting / 2) + 1)
  }

  /** Writes what is waiting. Resolves when it is on the disk or has failed. */
  flush() {
    clearTimeout(this.#timer); this.#timer = null
    if (this.#waiting.length) this.#later(() => this.#save())
    return this.#writing
  }

  async #save() {
    await fs.promises.mkdir(this.#dir, { recursive: true })
    let failed = null
    for (const entry of [...this.#waiting]) {      // a file that another program holds does not hold up the files of later sessions
      const { text } = entry
      entry.text = ''                    // new lines may arrive while these are written
      try { await append(entry.file, text) } catch (e) { entry.text = text + entry.text; this.#limit(entry); failed ??= e; continue }
      if (!entry.text) this.#waiting.splice(this.#waiting.indexOf(entry), 1)
    }
    if (failed) throw failed
  }

  /** What failed is tried again: a virus scanner or a backup holds a file only for a moment, and a full disk can be emptied. */
  #later(work) {
    const reason = (code) => code === 'ENOSPC' ? 'the disk is full' : code === 'EACCES' || code === 'EPERM' ? 'no permission to write' : code === 'EBUSY' ? 'another program uses the file' : 'error ' + (code || 'unknown')
    this.#writing = this.#writing.then(work).then(() => { this.problem = this.#lost ? 'A part of the history of this session is missing in its file, because it could not be saved for a long time. Now it is being saved again.' : null }, (e) => {
      this.problem = 'The history could not be saved (' + reason(e.code) + '). Play goes on. Saving is tried again every few seconds.'
      this.#timer ??= setTimeout(() => this.flush(), this.againMs).unref()
    })
    return this.#writing
  }

  /**
   * Makes room when the folder gets too big: the oldest files go first, but those with hands of the user, or of the bot platform, only when there is nothing else left. An hour of ten tables at top speed fills
   * more than the whole room, and would else remove the few hands somebody has played on their own. Touches only files this class has named. Runs before the next file is there.
   */
  async #tidy() {
    await fs.promises.mkdir(this.#dir, { recursive: true })
    const files = [], removed = []
    for (const name of await fs.promises.readdir(this.#dir)) if (NAME.test(name)) files.push({ name, size: await fs.promises.stat(path.join(this.#dir, name)).then((s) => s.size, () => 0), again: await this.#archive.replaceable(name) })
    files.sort((a, b) => a.again !== b.again ? Number(a.again) - Number(b.again) : age(a.name) < age(b.name) ? 1 : -1)
    let sum = this.#limits.file          // the next file gets its whole room now
    for (const entry of this.#waiting) if (entry.file !== this.#file) sum += entry.text.length      // the end of the file before it is not on the disk yet
    for (const f of files) {
      sum += f.size
      if (sum > this.#limits.folder) await fs.promises.rm(path.join(this.#dir, f.name), { force: true }).then(() => removed.push(f), () => { /* in use: next time */ })
    }
    if (removed.length) this.event({ code: 'room', text: 'To make room, ' + (removed.length === 1 ? 'an older file of the history was removed' : removed.length + ' older files of the history were removed') + (removed.every((f) => f.again) ? '. The app had played those hands by itself.' : ', also with hands of your own or of the bot platform.') })
  }
}

module.exports = { History, nameOf, cards }
