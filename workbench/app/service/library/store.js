'use strict'
// One list of the study library on the disk (docs/study-library.md): a file of JSON lines that is only added to, and written anew when more
// than half of it is out of date. The last line of an entry counts. Memory holds only what lists and filters need; the whole entry is read
// from the file when somebody asks for it, so a large library neither fills the memory nor makes the start slow.
const fs = require('node:fs'), path = require('node:path'), { crc32 } = require('node:zlib'), { randomBytes } = require('node:crypto'), { setTimeout: delay } = require('node:timers/promises')
const { UserError } = require('../errors.js')

const FORMAT = 'eightmax-workbench-library', VERSION = 1
const SAVE_MS = 300, AGAIN_MS = 5000, TIRED_MS = 600000      // until something new is written; until a failed write is tried again; until a file that could not be written anew is tried again
const PIECE = 1024 * 1024, LONGEST = 16 * 1024 * 1024, WAITING = 64 * 1024 * 1024      // bytes: read or written at a time, longest line, most that waits for a full disk
const OLD = 1024 * 1024                  // so many bytes that are out of date are not worth a new file
const SMALL = 2000                       // a field with more characters is not kept in memory
const ID = /^[\w-]{1,40}$/, SUM = 18     // SUM: length of {"crc":"01234567",
const LINE = /^\{"crc":"([0-9a-f]{8})",(?:"id":"([\w-]{1,40})","form":(\d{1,6}),"size":(\d{1,8}),"short":|"gone":|"format":)/
const BUSY = ['EPERM', 'EACCES', 'EBUSY'], REASON = { ENOSPC: 'the disk is full', EACCES: 'the program may not use its file', EPERM: 'the program may not use its file', EBUSY: 'another program uses its file' }
const isObject = (x) => x !== null && typeof x === 'object' && !Array.isArray(x)
const parsed = (text) => { try { return JSON.parse(text) } catch { return null } }
const because = (e) => REASON[e.code] || 'error ' + (e.code || 'unknown')
const many = (n) => n.toLocaleString('en-US')
/** What the disk refuses is told to the user. Everything else is a fault of this program. */
const ofDisk = (e) => { if (!e.syscall) throw e; return e }

/** A line with its check sum, which covers everything behind it: also a single wrong digit is noticed. */
function sealed(rest) { const body = Buffer.from(rest + '}'); return Buffer.concat([Buffer.from('{"crc":"' + crc32(body).toString(16).padStart(8, '0') + '",'), body, Buffer.from('\n')]) }
/** Is the check sum of this line right? line: without its line end. */
const intact = (line, sum) => crc32(line.subarray(SUM)) === parseInt(sum, 16)

/** Adds bytes to the end of a file, all of them or none, and waits until they are really on the disk. */
async function append(file, bytes, size) {
  try {
    const handle = await fs.promises.open(file, 'a')
    try { await handle.appendFile(bytes); await handle.sync() } finally { await handle.close() }
  } catch (e) { await fs.promises.truncate(file, size).catch(() => {}); throw e }
}

/** The fields of an entry that stay in memory, and the names of the others. */
function split(record) {
  const small = {}, large = []
  for (const [name, x] of Object.entries(record)) if (x !== undefined) { if (JSON.stringify(x).length > SMALL) large.push(name); else small[name] = x }
  return [small, large]
}

class Store {
  #dir; #name; #file; #log; #changed; #short; #wake; #form; #againMs; #saveMs
  // id -> { id, short, line (only as long as it is not in the file), from, length (of the line in the file), at (of the record in the line), stale }, in the order in which they came
  #entries = new Map()
  #list = null; #seen = null             // the list as it was asked for last; the entry whose large fields were looked at last
  #waiting = []; #bytes = 0; #timer = null; #work = Promise.resolve(); #leaving = false      // waiting: what is not on the disk yet, [{ line, entry }]
  #handle = null; #size = 0; #live = 0; #cut = false      // the file, open for reading; its size; how much of it counts; does it end in the middle of a line?
  #damaged = []; #stale = false; #tiredUntil = 0          // damaged: [[from, length]] that are not in a file of their own yet. stale: the file should be written anew
  #closed = null; #newer = false; #failed = null; #lost = null; #strange = false      // what can be wrong, see problem

  /**
   * o: { dir, name (of the file), most, what (word for the user: "hands"), short(record) -> what stands in memory (with its id), form (number of
   *      this kind of short: another one makes all of them new), wake(short) (called for each one that was read), log, changed (called when something is new for the user) }
   * Without short() the small fields stay in memory, and the large ones are read when somebody looks at them.
   */
  constructor({ dir, name, most = Infinity, what = name, short = null, form = 1, wake = null, log = () => {}, changed = () => {}, againMs = AGAIN_MS, saveMs = SAVE_MS }) {
    this.#dir = dir; this.#name = name; this.#file = path.join(dir, name + '.jsonl'); this.most = most; this.what = what
    this.#short = short; this.#form = form; this.#wake = wake; this.#log = log; this.#changed = changed; this.#againMs = againMs; this.#saveMs = saveMs
    this.#open()
  }

  // ---- what the others use

  get count() { return this.#entries.size }
  get room() { return Math.max(0, this.most - this.#entries.size) }
  has(id) { return this.#entries.has(id) }

  /** Newest first, from memory. These objects belong to the store: do not change them. */
  list() { return (this.#list ??= [...this.#entries.values()].map((e) => e.short).reverse()).slice() }
  /** What the list has of one entry, or null. */
  brief(id) { return this.#entries.get(id)?.short ?? null }
  /** The whole entry, or null when there is none with this id. */
  get(id) { return this.#entries.has(id) ? JSON.parse(this.text(id)) : null }

  /** The whole entry as JSON text. */
  text(id) {
    const e = this.#entries.get(id)
    for (let tries = 1; ; tries++) {
      try { return this.#line(e).toString('utf8', e.at, e.length - 2) } catch (error) {
        this.#shut()
        if (ofDisk(error) && tries < 2) continue
        this.#log('An entry of the library (' + this.#name + ') could not be read: ' + error.code)
        throw new UserError('library-read', 'This entry of the study library could not be read from the disk. Close other programs that may be using the folder "library", then start this program again.')
      }
    }
  }

  /** Adds an entry, or replaces the one with the same id. Returns the id. */
  put(record) {
    this.#usable()
    const id = record.id ?? this.#newId()
    if (typeof id !== 'string' || !ID.test(id)) throw new Error('An entry of the library cannot have this id')
    if (!this.#entries.has(id) && !this.room) throw new UserError('library-full', 'The study library is full: there is room for ' + many(this.most) + ' ' + this.what + '. Nothing is deleted by itself. Delete what you do not need any more, then try again.')
    this.#write(id, record); return id
  }

  /** Replaces some fields of an entry. Returns the whole new entry, or null when there is none with this id. */
  change(id, fields) {
    const record = this.get(id)
    if (!record) return null
    this.#usable(); const next = { ...record, ...fields, id }
    this.#write(id, next); return next
  }

  /** Returns how many of them were there. */
  remove(ids) {
    this.#usable(false)
    const there = [...new Set(ids)].filter((id) => this.#entries.has(id))
    this.#gone(there)
    for (let i = 0; i < there.length; i += 1000) this.#add(sealed('"gone":' + JSON.stringify(there.slice(i, i + 1000))), null)
    return there.length
  }

  /** Writes what is waiting. Resolves when it is on the disk or has failed. */
  flush() {
    clearTimeout(this.#timer); this.#timer = null
    if (this.#waiting.length || this.#damaged.length) this.#later(() => this.#save())
    return this.#work
  }

  /** Resolves when nothing is going on any more, also no work on the file itself. */
  async idle() { for (let work = this.flush(); ; work = this.#work) { await work; if (work === this.#work) return } }

  /** Writes what is waiting at the end of the program: nothing else is begun any more, and the file is let go. */
  async close() { this.#leaving = true; await this.flush(); this.#shut() }

  /** A sentence for the user, or null. */
  get problem() {
    const its = 'The study library (' + this.what + ')'
    if (this.#newer) return its + ' was written by a newer version of EightMax Workbench and cannot be used here. Nothing was changed.'
    if (this.#closed) return its + ' could not be opened (' + because(this.#closed) + '). It is tried again every few seconds.'
    if (this.#failed) return its + ' could not be saved (' + because(this.#failed) + '). What is new stays here as long as this program runs. Saving is tried again every few seconds.'
    return this.#strange ? its + ' was changed by another program while this one was running. Start this program again to see what is there.' : this.#lost
  }

  // ---- memory

  /** May something new be taken in now? */
  #usable(more = true) {
    if (this.#leaving) throw new UserError('library-ending', 'The program is about to end, so nothing more can be saved in the study library.')
    if (this.#newer || this.#closed) throw new UserError(this.#newer ? 'library-newer' : 'library-closed', this.problem)
    if (more && this.#bytes > WAITING) throw new UserError('library-not-saved', this.#failed ? this.problem : 'The study library is still being saved. Wait a moment, then try again.')
  }

  #newId() { for (;;) { const id = randomBytes(4).toString('hex'); if (!this.#entries.has(id)) return id } }

  #set(id, entry) { this.#live += entry.length - (this.#entries.get(id)?.length || 0); this.#entries.set(id, entry); this.#list = null }
  #gone(ids) { for (const id of ids) { this.#live -= this.#entries.get(id)?.length || 0; this.#entries.delete(id) } this.#list = null }

  #write(id, record) {
    const entry = this.#pack(id, { id, ...record })
    if (entry.length > LONGEST) throw new UserError('too-large', 'This is too large for the study library.')
    this.#set(id, entry); this.#add(entry.line, entry)
  }

  #add(line, entry) {
    this.#waiting.push({ line, entry }); this.#bytes += line.length
    this.#timer ??= setTimeout(() => this.flush(), this.#saveMs).unref(); this.#changed()
  }

  /** An entry with its line: first what stands in memory, with its length, so that a start does not have to read the rest. */
  #pack(id, record) {
    record.id = id
    const short = JSON.stringify(this.#short ? this.#short(record) : split(record)), front = '"id":"' + id + '","form":' + this.#form + ',"size":' + Buffer.byteLength(short) + ',"short":' + short + ',"record":'
    const line = sealed(front + JSON.stringify(record))
    return { id, short: this.#awake(id, JSON.parse(short)), line, from: -1, length: line.length, at: SUM + Buffer.byteLength(front), stale: false }
  }

  /** What stands in memory of an entry. A large field is read from the file when somebody looks at it. */
  #awake(id, short) {
    if (this.#short) return this.#wake ? this.#wake(short) || short : short
    const [fields, large] = short
    for (const name of large) Object.defineProperty(fields, name, { enumerable: true, configurable: true, get: () => this.#look(id)?.[name] })
    return fields
  }

  #look(id) { const entry = this.#entries.get(id); if (entry && this.#seen?.entry !== entry) this.#seen = { entry, record: this.get(id) }; return entry ? this.#seen.record : null }

  // ---- reading

  /** The whole line of an entry. Throws when the file does not have it any more as it was written. */
  #line(e) {
    if (e.line) return e.line
    this.#handle ??= fs.openSync(this.#file, 'r')
    const line = Buffer.allocUnsafe(e.length); let bytes = fs.readSync(this.#handle, line, 0, e.length, e.from)
    if (bytes === e.length - 1) line[bytes++] = 10      // the last line of a file whose end was cut off just before the line break
    if (bytes !== e.length || line[e.length - 1] !== 10 || !intact(line.subarray(0, -1), line.toString('latin1', 8, 16))) throw Object.assign(new Error('The file has something else at this place'), { code: 'changed', syscall: 'read' })
    return line
  }

  #shut() { if (this.#handle !== null) try { fs.closeSync(this.#handle) } catch { /* nothing to lose */ } this.#handle = null }

  /** Reads the file at the start. A file that another program holds is tried again: until then nothing is added, so nothing can get lost. */
  #open() {
    const before = this.#closed
    try { this.#closed = null; this.#read() } catch (e) {
      this.#closed = ofDisk(e); if (!before) this.#log('The library (' + this.#name + ') could not be opened: ' + e.code)
      if (!this.#leaving) setTimeout(() => this.#open(), this.#againMs).unref()
    }
    if (before && !this.#closed) this.#changed()
    if (this.#closed || this.#newer) return
    this.#work = this.#work.then(() => this.#unlinkNew())      // what a power cut has left half written; the file beside it is whole
    if (this.#damaged.length) this.flush(); else this.#tidyLater()
  }

  #read() {
    this.#entries.clear(); this.#list = null; this.#live = this.#size = 0; this.#damaged = []; this.#cut = this.#stale = false
    let handle, buffer = Buffer.allocUnsafe(PIECE), at = 0, kept = 0, skipped = -1      // buffer: what is not looked at yet, from this place of the file on. skipped: where a line began that is too long
    try { handle = fs.openSync(this.#file, 'r') } catch (e) { if (e.code === 'ENOENT') return; throw e }
    try {
      for (let ended = false; !ended && !this.#newer;) {
        if (kept === buffer.length) {
          if (kept < LONGEST) buffer = Buffer.concat([buffer], kept * 4); else { if (skipped < 0) skipped = at; at += kept; kept = 0 }
        }
        const bytes = fs.readSync(handle, buffer, kept, buffer.length - kept, at + kept), text = buffer.subarray(0, kept + bytes)
        ended = !bytes; let begin = 0
        for (let end; (end = text.indexOf(10, begin)) >= 0 && !this.#newer; begin = end + 1) {
          if (skipped >= 0) { this.#damaged.push([skipped, at + end - skipped]); skipped = -1 } else this.#take(text.subarray(begin, end), at + begin)
        }
        if (ended && (skipped >= 0 || begin < text.length)) {      // the last line has no end: the program was cut off while it wrote. Everything of it can be there all the same
          this.#cut = true
          if (skipped >= 0) this.#damaged.push([skipped, at + text.length - skipped]); else this.#take(text.subarray(begin), at + begin)
        }
        text.copy(buffer, 0, begin); at += begin; kept = text.length - begin
      }
      this.#size = fs.fstatSync(handle).size
    } finally { fs.closeSync(handle) }
    if (this.#newer) { this.#entries.clear(); this.#damaged = []; return }
    const n = this.#damaged.length, tail = n === 1 && this.#cut && this.#damaged[0][0] + this.#damaged[0][1] === this.#size, place = 'kept in the file ' + this.#name + '.damaged.jsonl in the folder "library".'
    if (!n) return
    this.#log('The library (' + this.#name + ') has damaged lines: ' + n + (tail ? ', the last one was cut off' : ''))
    this.#lost = tail ? 'The program was cut off while the study library (' + this.what + ') was being saved. The last change is missing, everything else is there. What was left of it is ' + place
      : 'A part of the study library (' + this.what + ') was damaged. ' + (n === 1 ? 'One line could not be read and was left out. It is ' : many(n) + ' lines could not be read and were left out. They are ') + place
  }

  /** Takes in one line of the file, or notes that it is damaged. */
  #take(line, from) {
    if (!line.length) return
    const [front, sum, id, form, size] = LINE.exec(line.toString('latin1', 0, 140)) || [], bad = () => void this.#damaged.push([from, line.length])
    if (!sum) return this.#byHand(parsed(line.toString())) || bad()
    if (!intact(line, sum)) return bad()
    if (!id) return void this.#other(JSON.parse(line.toString()))
    const begin = front.length, at = begin + Number(size) + 10, place = { line: null, from, length: line.length + 1, at }      // 10: ,"record":
    if (Number(form) === this.#form) return this.#set(id, { id, short: this.#awake(id, JSON.parse(line.toString('utf8', begin, at - 10))), ...place, stale: false })
    this.#stale = true                   // written by a version that kept something else in memory
    this.#set(id, { ...this.#pack(id, JSON.parse(line.toString('utf8', at, line.length - 1))), ...place, stale: true })
  }

  /** The first line of the file, or entries that were removed. */
  #other(x) { if (x.gone) this.#gone(x.gone); else this.#newer ||= x.format !== FORMAT || typeof x.version !== 'number' || x.version > VERSION }

  /** A line that somebody has mended: {"record":{...}}, without a check sum. It gets a new one. */
  #byHand(x) {
    const names = isObject(x) ? Object.keys(x).join() : ''
    if (names === 'format,version,store' || (names === 'gone' && Array.isArray(x.gone))) this.#other(x)
    else if (names === 'record' && isObject(x.record) && typeof x.record.id === 'string' && ID.test(x.record.id)) {
      try { this.#set(x.record.id, { ...this.#pack(x.record.id, x.record), stale: true }) } catch { return false }      // it is no entry of this list
    } else return false
    return this.#stale = true
  }

  // ---- writing

  /** One thing after the other. What failed is tried again: a virus scanner holds a file only for a moment, and a full disk can be emptied. */
  #later(work) {
    const before = this.problem
    this.#work = this.#work.then(work).then(() => { this.#failed = null }, (e) => {
      if (!this.#failed) this.#log('The library (' + this.#name + ') could not be saved: ' + (e.code || e.stack))
      this.#failed = ofDisk(e); if (!this.#leaving) this.#timer ??= setTimeout(() => this.flush(), this.#againMs).unref()
    }).then(() => { if (this.problem !== before) this.#changed() })
  }

  #head() { return sealed('"format":"' + FORMAT + '","version":' + VERSION + ',"store":"' + this.#name + '"') }

  async #save() {
    const batch = this.#waiting.slice()
    if (batch.length) {
      await fs.promises.mkdir(this.#dir, { recursive: true })
      const size = await fs.promises.stat(this.#file).then((s) => s.size, (e) => { if (e.code === 'ENOENT') return 0; throw e }), parts = [size ? Buffer.from(this.#cut ? '\n' : '') : this.#head()]
      if (size !== this.#size && !this.#cut) { this.#strange = true; this.#log('The library (' + this.#name + ') was changed by another program') }
      let at = size + parts[0].length
      for (const w of batch) { w.from = at; at += w.line.length; parts.push(w.line) }
      try { await append(this.#file, Buffer.concat(parts), size) } catch (e) { this.#cut = true; throw e }      // when a part of it is there all the same, the next line begins on a new one
      this.#waiting.splice(0, batch.length); this.#size = at; this.#cut = false
      for (const { line, entry, from } of batch) { this.#bytes -= line.length; if (entry) { entry.from = from; entry.line = null } }
    }
    if (this.#damaged.length) await this.#setAside()
    this.#tidyLater()
  }

  /** Damaged lines are copied to a file of their own. Only then the file may be written anew without them. */
  async #setAside() {
    const from = await fs.promises.open(this.#file, 'r')
    try {
      const to = await fs.promises.open(path.join(this.#dir, this.#name + '.damaged.jsonl'), 'a'), piece = Buffer.allocUnsafe(PIECE)
      try {
        for (const [at, length] of this.#damaged) {
          for (let done = 0; done < length;) { const { bytesRead } = await from.read(piece, 0, Math.min(PIECE, length - done), at + done); if (!bytesRead) break; await to.appendFile(piece.subarray(0, bytesRead)); done += bytesRead }
          await to.appendFile('\n')
        }
        await to.sync()
      } finally { await to.close() }
    } finally { await from.close() }
    this.#damaged = []; this.#stale = true
  }

  #tidyLater() {
    const old = this.#size - this.#live
    if (this.#leaving || this.#strange || this.#damaged.length || performance.now() < this.#tiredUntil || !(this.#stale || (old > OLD && old > this.#live))) return
    this.#tiredUntil = performance.now() + TIRED_MS
    this.#work = this.#work.then(() => this.#tidy()).then((done) => { if (done) this.#tiredUntil = 0 }, async (e) => {      // nothing is lost: the old file goes on
      this.#log('The library (' + this.#name + ') could not be written anew: ' + (e.code || e.stack)); ofDisk(e)
    }).finally(() => this.#unlinkNew())
  }

  #unlinkNew() { return fs.promises.rm(this.#file + '.new', { force: true }).catch(() => {}) }

  /** Writes a new file with what counts, and swaps it in, so that a power cut leaves either the old or the new one. Returns whether it is done. */
  async #tidy() {
    const temporary = this.#file + '.new', head = this.#head(), places = [], out = await fs.promises.open(temporary, 'w')
    let parts = [head], bytes = head.length, size = bytes
    try {
      for (const e of [...this.#entries.values()]) {      // also what is still waiting, so that the order stays; it comes once more at the end
        const { line, at } = e.line ? e : e.stale ? this.#pack(e.id, JSON.parse(this.#line(e).toString('utf8', e.at, e.length - 2))) : { line: this.#line(e), at: e.at }
        places.push([e, size, line.length, at]); parts.push(line); size += line.length; bytes += line.length
        if (bytes < PIECE) continue
        await out.appendFile(Buffer.concat(parts)); parts = []; bytes = 0
        if (this.#leaving) return false      // the program ends: what is new has to be written, the rest can wait
      }
      await out.appendFile(Buffer.concat(parts)); await out.sync()
    } finally { await out.close() }
    for (let tries = 1; ; tries++) {
      this.#shut()                       // Windows does not swap a file that is open
      try { fs.renameSync(temporary, this.#file); break } catch (e) { if (tries === 6 || !BUSY.includes(e.code)) throw e; await delay(60 * tries) }
    }
    const waiting = new Set(this.#waiting.map((w) => w.entry))
    for (const [e, from, length, at] of places) {
      if (waiting.has(e)) continue
      if (this.#entries.get(e.id) === e) this.#live += length - e.length
      Object.assign(e, { from, length, at, line: null, stale: false })
    }
    this.#size = size; this.#stale = this.#cut = false
    return true
  }
}

module.exports = { Store, FORMAT, VERSION }
