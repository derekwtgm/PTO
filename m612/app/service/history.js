'use strict'
// Remembers what was decided: the newest entries in memory for the dashboard and the downloads, everything in files
// under history/ (one JSON object per line; a long session has several files). A full or read-only disk never stops the game.
const fs = require('node:fs'), path = require('node:path')
const { unbet } = require('./decision.js'), { PreflopStats } = require('./stats.js')

const KEEP = { decisions: 20000, hands: 2000, events: 1000 }
const LIMITS = { file: 100 * 1024 * 1024, folder: 300 * 1024 * 1024, waiting: 5 * 1024 * 1024 }
const SAVE_MS = 1000, AGAIN_MS = 5000
const NAME = /^\d{4}-\d\d-\d\d_\d{6}_[0-9a-f]{8}(-\d{1,4})?\.jsonl$/
const age = (name) => name.replace(/(?:-(\d+))?\.jsonl$/, (_, part = '1') => '_' + part.padStart(4, '0'))      // sorts the parts of a session by number
const note = (text) => JSON.stringify({ kind: 'note', text }) + '\n'
const RANKS = '23456789TJQKA', SUITS = 'cdhs'
const cards = (list) => list.map((c) => RANKS[c >> 2] + SUITS[c & 3]).join(' ')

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

class History {
  #dir; #build; #limits; #name = null; #part = 1; #file = null; #size = 0
  #waiting = []; #timer = null; #writing = Promise.resolve(); #lost = false      // waiting: [{ file, text }], in the order of writing
  problem = null                         // sentence for the diagnostics when files cannot be written

  constructor({ dir = null, build = '', keep = KEEP, limits = {}, againMs = AGAIN_MS } = {}) {
    this.#dir = dir; this.#build = build; this.#limits = { ...LIMITS, ...limits }; this.againMs = againMs
    this.keep = keep; this.#clear()
  }

  #clear() { this.decisions = new Recent(this.keep.decisions); this.finished = new Recent(this.keep.hands); this.events = new Recent(this.keep.events); this.stats = new PreflopStats(); this.counts = { decisions: 0, hands: 0 }; this.summary = null }

  /** A new session: the downloads and the statistics start again, the files of earlier sessions stay. */
  begin(session) {
    this.flush()
    this.#clear(); this.session = { ...session, build: this.#build }; this.#lost = false
    if (!this.#dir) return
    const t = new Date(session.startedAt), two = (n) => String(n).padStart(2, '0')
    this.#name = t.getFullYear() + '-' + two(t.getMonth() + 1) + '-' + two(t.getDate()) + '_' + two(t.getHours()) + two(t.getMinutes()) + two(t.getSeconds()) + '_' + session.id.replace(/[^0-9a-f]/gi, '').slice(0, 8).toLowerCase().padEnd(8, '0')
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
  hands({ table = null, limit = 50 } = {}) { return this.finished.newest(limit, table === null ? undefined : (h) => h.table === table) }
  seatStats() { return this.stats.view() }

  exportCsv() {
    const cell = (x) => { const s = x === null || x === undefined ? '' : String(x); return /[",\n]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s }
    const bb = (x, d) => Math.round(x / d.bb * 100) / 100, value = (x, d) => d.utility === 'ICM' ? (x / 100).toFixed(2) + ' % of prizes' : (x / d.bb).toFixed(2) + ' BB'
    const rows = [['Time (UTC)', 'Source', 'Table', 'Hand', 'Street', 'Seat', 'Position', 'Own cards', 'Board', 'Pot (BB)', 'Action', 'Bet total (BB)', 'Paid (BB)', 'All-in', 'Decision time (ms)', 'Calculated hands', 'Close decision', 'Estimated value', 'All choices']]
    const word = (type, d) => type === 'raise' && unbet(d) ? 'bet' : type      // as on the page; the other download and the files keep the word of the table, "raise"
    for (const d of this.decisions.all()) rows.push([new Date(d.time).toISOString(), d.source, d.table, d.hand, d.street, d.seat + 1, d.position, cards(d.cards), cards(d.board), bb(d.pot, d), word(d.type, d), d.amount ? bb(d.amount, d) : '', bb(d.paid, d), d.allIn ? 'yes' : 'no', Math.round(d.ms), d.samples, d.close ? 'yes' : 'no',
      value(d.value, d), d.choices.map((c) => word(c.type, d) + (c.amount ? ' ' + bb(c.amount, d) + ' BB' : '') + ': ' + value(c.value, d)).join('; ')])
    return '\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n'
  }

  /** numbers: the totals of a session that still goes on; at its end it has told them itself. */
  exportJson(extra = {}, numbers = null) {
    return { format: 'eightmax-workbench-session', version: 1, cards: 'number = rank x 4 + suit; ranks 2..A = 0..12, suits c d h s = 0..3', amounts: 'chips; bb = big blind in chips',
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

  /** Oldest files go first when the folder gets too big. Touches only files this class has named. Runs before the next file is there. */
  async #tidy() {
    await fs.promises.mkdir(this.#dir, { recursive: true })
    const files = []
    for (const name of await fs.promises.readdir(this.#dir)) if (NAME.test(name)) files.push({ name, size: await fs.promises.stat(path.join(this.#dir, name)).then((s) => s.size, () => 0) })
    files.sort((a, b) => age(a.name) < age(b.name) ? 1 : -1)
    let sum = this.#limits.file          // the next file gets its whole room now
    for (const f of files) {
      sum += f.size
      if (sum > this.#limits.folder) await fs.promises.rm(path.join(this.#dir, f.name), { force: true }).catch(() => { /* in use: next time */ })
    }
  }
}

module.exports = { History, cards }
