'use strict'
// Remembers what was decided: the newest entries in memory for the dashboard and the downloads, everything in files
// under history/ (one JSON object per line). A full or read-only disk never stops the game.
const fs = require('node:fs'), path = require('node:path')
const { PreflopStats } = require('./stats.js')

const KEEP = { decisions: 20000, hands: 2000, events: 1000 }
const FILE_LIMIT = 100 * 1024 * 1024, FOLDER_LIMIT = 300 * 1024 * 1024
const NAME = /^\d{4}-\d\d-\d\d_\d{6}_[0-9a-f]{8}\.jsonl$/
const RANKS = '23456789TJQKA', SUITS = 'cdhs'
const cards = (list) => list.map((c) => RANKS[c >> 2] + SUITS[c & 3]).join(' ')

/** A list that keeps its newest entries without moving the whole list each time. */
class Recent {
  constructor(size) { this.size = size; this.items = [] }
  push(x) { this.items.push(x); if (this.items.length >= this.size * 1.2) this.items = this.items.slice(-this.size) }
  newest(n, keep = () => true) { const out = []; for (let i = this.items.length - 1; i >= 0 && out.length < n; i--) if (keep(this.items[i])) out.push(this.items[i]); return out }
  all() { return this.items.slice(-this.size) }
}

class History {
  #dir; #build; #file = null; #size = 0; #buffer = []; #timer = null; #writing = Promise.resolve(); #limits
  problem = null                         // sentence for the diagnostics when files cannot be written

  constructor({ dir = null, build = '', keep = KEEP, fileLimit = FILE_LIMIT, folderLimit = FOLDER_LIMIT } = {}) {
    this.#dir = dir; this.#build = build; this.#limits = { fileLimit, folderLimit }
    this.keep = keep; this.sessions = []; this.#clear()
  }

  #clear() { this.decisions = new Recent(this.keep.decisions); this.finished = new Recent(this.keep.hands); this.events = new Recent(this.keep.events); this.stats = new PreflopStats(); this.counts = { decisions: 0, hands: 0 } }

  /** A new session: the downloads and the statistics start again, the files of earlier sessions stay. */
  begin(session) {
    this.flush()
    this.#clear(); this.session = { ...session, build: this.#build }
    this.#file = null
    if (this.#dir) {
      const t = new Date(session.startedAt), two = (n) => String(n).padStart(2, '0')
      this.#file = path.join(this.#dir, t.getFullYear() + '-' + two(t.getMonth() + 1) + '-' + two(t.getDate()) + '_' + two(t.getHours()) + two(t.getMinutes()) + two(t.getSeconds()) + '_' + session.id.replace(/[^0-9a-f]/gi, '').slice(0, 8).toLowerCase().padEnd(8, '0') + '.jsonl')
      this.#size = 0
      this.#later(() => this.#tidy())
    }
    this.#write('session', this.session)
  }

  add(d) { this.counts.decisions++; this.decisions.push(d); this.#write('decision', d) }
  hand(h) { this.counts.hands++; this.finished.push(h); this.stats.add(h); this.#write('hand', h) }
  event(e) { const x = { time: Date.now(), ...e }; this.events.push(x); this.#write('event', x) }
  end(e) { this.#write('end', { time: Date.now(), ...e }); this.flush() }

  // ---- reading

  recent({ table = null, limit = 100 } = {}) { return this.decisions.newest(limit, table === null ? undefined : (d) => d.table === table) }
  hands({ table = null, limit = 50 } = {}) { return this.finished.newest(limit, table === null ? undefined : (h) => h.table === table) }
  seatStats() { return this.stats.view() }

  exportCsv() {
    const cell = (x) => { const s = x === null || x === undefined ? '' : String(x); return /[",\n]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s }
    const bb = (x, d) => Math.round(x / d.bb * 100) / 100, value = (x, d) => d.utility === 'ICM' ? (x / 100).toFixed(2) + ' % of prizes' : (x / d.bb).toFixed(2) + ' BB'
    const rows = [['Time', 'Source', 'Table', 'Hand', 'Street', 'Seat', 'Position', 'Own cards', 'Board', 'Pot (BB)', 'Action', 'Bet total (BB)', 'Paid (BB)', 'All-in', 'Decision time (ms)', 'Calculated hands', 'Close decision', 'Estimated value', 'All choices']]
    for (const d of this.decisions.all()) rows.push([new Date(d.time).toISOString(), d.source, d.table, d.hand, d.street, d.seat + 1, d.position, cards(d.cards), cards(d.board), bb(d.pot, d), d.type, d.amount ? bb(d.amount, d) : '', bb(d.paid, d), d.allIn ? 'yes' : 'no', Math.round(d.ms), d.samples, d.close ? 'yes' : 'no',
      value(d.value, d), d.choices.map((c) => c.type + (c.amount ? ' ' + bb(c.amount, d) + ' BB' : '') + ': ' + value(c.value, d)).join('; ')])
    return '\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n'
  }

  exportJson(extra = {}) {
    return { format: 'eightmax-workbench-session', version: 1, cards: 'number = rank x 4 + suit; ranks 2..A = 0..12, suits c d h s = 0..3', amounts: 'chips; bb = big blind in chips',
      session: this.session || null, counts: { ...this.counts, decisionsIncluded: this.decisions.all().length, handsIncluded: this.finished.all().length }, ...extra, statistics: this.stats.view(), events: this.events.all(), hands: this.finished.all(), decisions: this.decisions.all() }
  }

  // ---- files

  #write(kind, data) {
    if (!this.#file || this.#size > this.#limits.fileLimit) return
    const line = JSON.stringify({ kind, ...data }) + '\n'
    this.#size += line.length
    if (this.#size > this.#limits.fileLimit) this.#buffer.push(JSON.stringify({ kind: 'note', text: 'This file reached its size limit. The session went on.' }) + '\n')
    else this.#buffer.push(line)
    this.#timer ??= setTimeout(() => this.flush(), 1000).unref()
  }

  /** Writes what is waiting. Resolves when it is on the disk or has failed. */
  flush() {
    clearTimeout(this.#timer); this.#timer = null
    const text = this.#buffer.join(''), file = this.#file
    this.#buffer = []
    if (text && file) this.#later(async () => { await fs.promises.mkdir(this.#dir, { recursive: true }); await fs.promises.appendFile(file, text) })
    return this.#writing
  }

  #later(work) {
    this.#writing = this.#writing.then(work).then(() => { this.problem = null }, (e) => { this.problem = 'The history could not be saved (' + (e.code === 'ENOSPC' ? 'the disk is full' : e.code === 'EACCES' || e.code === 'EPERM' ? 'no permission to write' : 'error ' + (e.code || 'unknown')) + '). Play goes on.' })
    return this.#writing
  }

  /** Oldest files go first when the folder gets too big. Touches only files this class has named. */
  async #tidy() {
    await fs.promises.mkdir(this.#dir, { recursive: true })
    const files = []
    for (const name of await fs.promises.readdir(this.#dir)) if (NAME.test(name)) files.push({ name, size: (await fs.promises.stat(path.join(this.#dir, name))).size })
    files.sort((a, b) => a.name < b.name ? 1 : -1)
    let sum = 0
    for (const f of files) { sum += f.size; if (sum > this.#limits.folderLimit && path.join(this.#dir, f.name) !== this.#file) await fs.promises.rm(path.join(this.#dir, f.name)) }
  }
}

module.exports = { History, cards }
