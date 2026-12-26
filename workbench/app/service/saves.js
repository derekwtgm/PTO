'use strict'
// The last games that can be continued (SPEC.md 4.8): one file for each in saves\, written while it is played. Only names of our own
// pattern are opened, and only files that begin as ours do are listed, counted and removed.
const fs = require('node:fs'), path = require('node:path'), { createHash } = require('node:crypto'), { EventEmitter } = require('node:events')
const { UserError } = require('./errors.js'), { swapIn, patiently } = require('./settings.js')

const GAMES = 20, GAP_MS = 2000, AGAIN_MS = 5000
const VERSION = 2                        // of the files written here. 1: until 0.36; it had fewer settings and nothing about the players, and is still read
const LARGEST = 16 * 1024 * 1024         // bytes; ten tables need about 50 KB
const ID = /^\d{4}-\d\d-\d\d_\d{6}_[0-9a-f]{8}$/
const BEGIN = '{"format":"eightmax-workbench-save","version":'
const HEAD = new RegExp('^' + BEGIN.replace('{', '\\{') + '(\\d{1,6}),"sha256":"([0-9a-f]{64})","savedAt":(\\d{1,15}),"mode":"(tournament|cash)","tables":(10|[1-9]),"seats":([2-8]),"hands":(\\d{1,12}),"game":')
const GONE = 'This saved game does not exist any more.', DAMAGED = 'This saved game is damaged and cannot be continued. Nothing was changed. You can delete it.'
const NEWER = 'This saved game was written by a newer version of EightMax Workbench and cannot be continued here. Nothing was changed.'

const isId = (x) => typeof x === 'string' && ID.test(x)
const digest = (text) => createHash('sha256').update(text).digest('hex')
const count = (n, word) => n.toLocaleString('en-US') + ' ' + word + (n === 1 ? '' : 's')

/** The text of a file. What the list shows stands at the beginning, so that also a damaged game can be told from the others. */
function pack(game) {
  const { config: { mode, tables, seats }, hands } = game, content = JSON.stringify({ savedAt: Date.now(), mode, tables, seats, hands, game }).slice(1)
  return BEGIN + VERSION + ',"sha256":"' + digest(content) + '",' + content
}

/** { entry: what the list shows, problem: why it cannot be continued or null } of a file, or null when it is none of ours. */
function look(id, text) {
  const [head, version, sum, ...fields] = HEAD.exec(text) || []
  if (!head) return null
  const [savedAt, mode, tables, seats, hands] = fields.map((x, i) => i === 1 ? x : Number(x)), problem = Number(version) > VERSION ? NEWER : digest(text.slice(text.indexOf('"savedAt"'))) === sum ? null : DAMAGED
  return { entry: { id, savedAt, mode, tables, seats, hands, text: problem || (mode === 'cash' ? 'Cash game' : 'Tournament') + ', ' + count(tables, 'table') + ', ' + seats + ' players' + (tables > 1 ? ' each' : '') + ', ' + count(hands, 'hand') + ' played' }, problem }
}

class Saves extends EventEmitter {
  #dir; #log; #take; #busy; #before; #gapMs; #againMs
  #known = new Map()                     // id -> { size, at, found: look() } of every file with a name of ours, as it was when it was read
  #game = null; #news = false            // the game that was begun last, and whether it has hands that are not written yet
  #waiting = new Map()                   // id -> text that still has to be written
  #timer = null; #again = null; #tookAt = -Infinity; #work
  problem = null                         // sentence for the diagnostics when a game cannot be saved; play goes on

  /** o: { dir, log, take() -> the game as Session.saved() gives it, busy() -> is it being played or paused?, before() -> resolves when the history has its hands } */
  constructor({ dir, log, take, busy, before = () => {}, gapMs = GAP_MS, againMs = AGAIN_MS }) {
    super()
    this.#dir = dir; this.#log = log; this.#take = take; this.#busy = busy; this.#before = before; this.#gapMs = gapMs; this.#againMs = againMs
    this.#work = this.#start()
  }

  /** How many games the list has. */
  get count() { return this.#games().length }
  #games() { return [...this.#known.values()].filter((k) => k.found).map((k) => k.found.entry).sort((a, b) => b.savedAt - a.savedAt) }
  #file(id) { return path.join(this.#dir, id + '.json') }

  // ---- the game that is being played

  /** A game begins: a new one, or an earlier one that goes on and stays the same entry. */
  begin(id) { this.#game = id }

  /** A hand is finished. Written soon, but not more often than every 2 seconds. */
  touch() { this.#news = true; this.#timer ??= setTimeout(() => this.flush(), Math.max(0, this.#tookAt + this.#gapMs - performance.now())) }

  /** Writes at once what is not written yet. Resolves when it is on the disk or has failed. */
  flush() {
    clearTimeout(this.#timer); this.#timer = null
    const game = this.#news ? this.#take() : null
    if (game) { this.#waiting.set(this.#game, pack(game)); this.#tookAt = performance.now() }
    this.#news = false
    if (this.#waiting.size) this.#then(() => this.#write())
    return this.#work
  }

  // ---- the list

  /** Newest first: { id, savedAt, mode, tables, seats, hands, text }. For a game that cannot be continued the text says why. */
  async list() { await this.#then(() => this.#read()); return this.#games().map((g) => ({ ...g })) }

  /** Everything that is needed to go on with a game, as Session.start() wants it. */
  async open(id) {
    await this.list()
    if (!this.#known.get(id)?.found) throw new UserError('no-save', GONE)
    let text = this.#waiting.get(id), game = null      // waiting: newer than its file, which could not be written
    try { text ??= await patiently(() => fs.promises.readFile(this.#file(id), 'utf8')) } catch (e) {
      if (e.code === 'ENOENT') throw new UserError('no-save', GONE)
      this.#log('A saved game could not be opened: ' + (e.code || e.stack))
      throw new UserError('bad-save', 'This saved game could not be opened. Close other programs that may be using its file, then try again.')
    }
    const { problem } = look(id, text) || { problem: DAMAGED }
    if (!problem) try { ({ game } = JSON.parse(text)) } catch { /* told below */ }
    if (!game) throw new UserError('bad-save', problem || DAMAGED)
    return { ...game, id }
  }

  async delete(id) {
    if (id === this.#game && this.#busy()) throw new UserError('save-open', 'This game is still open. Press Stop first, then you can delete it.')
    await this.#then(async () => {
      await this.#read()
      if (!this.#known.get(id)?.found) throw new UserError('no-save', GONE)
      if (!await this.#remove(id)) throw new UserError('not-deleted', 'This saved game could not be deleted. Close other programs that may be using its file, then try again.')
      this.#waiting.delete(id); await this.#read()
    })
  }

  // ---- files

  /** One thing after the other: nothing is read or removed while it is being written. */
  #then(work) { const done = this.#work.then(work); this.#work = done.catch(() => {}); return done }

  /** What a power cut has left half written goes away; the game itself is in the file beside it. */
  async #start() {
    for (const name of await fs.promises.readdir(this.#dir).catch(() => [])) if (name.endsWith('.json.new') && isId(name.slice(0, -9))) await fs.promises.unlink(path.join(this.#dir, name)).catch(() => {})
    await this.#read()
  }

  /** Looks which games are there. Only what is new or has changed is read. */
  async #read() {
    const now = new Map(), { count } = this
    for (const name of await fs.promises.readdir(this.#dir).catch(() => [])) {
      const id = name.slice(0, -5), before = this.#known.get(id)
      if (!name.endsWith('.json') || !isId(id)) continue
      try {
        const s = await fs.promises.lstat(this.#file(id)), { size, mtimeMs: at } = s
        if (before && before.size === size && before.at === at) now.set(id, before)
        else if (s.isFile() && size <= LARGEST) now.set(id, { size, at, found: look(id, await fs.promises.readFile(this.#file(id), 'utf8')) })
      } catch (e) { if (!e.syscall) throw e }      // it has just gone away, or another program holds it
    }
    this.#known = now
    if (this.count !== count) this.emit('change')
  }

  async #write() {
    const { problem } = this, waiting = [...this.#waiting]
    let failed = null
    await this.#before()                 // the history first: when the program is cut off now, the game must not count hands that are in no file
    for (const [id, text] of waiting) {
      try { await fs.promises.mkdir(this.#dir, { recursive: true }); await swapIn(this.#file(id), text); if (this.#waiting.get(id) === text) this.#waiting.delete(id) } catch (e) { failed = e; this.#log('A game could not be saved: ' + (e.code || e.stack)) }
    }
    if (failed) this.#again ??= setTimeout(() => { this.#again = null; this.flush() }, this.#againMs).unref()
    this.problem = failed ? 'Your game could not be saved' + (failed.code === 'ENOSPC' ? ', because the disk is full' : '') + '. Play goes on. Saving is tried again every few seconds.' : null
    if (this.problem !== problem) this.emit('change')
    await this.#read()
    // The oldest games go when there are too many, but never the one that is being played.
    const others = this.#games().filter((g) => g.id !== this.#game), old = others.slice(GAMES - (this.count - others.length))
    for (const { id } of old) await this.#remove(id)
    if (old.length) await this.#read()
  }

  async #remove(id) {
    try { await patiently(() => fs.promises.unlink(this.#file(id))); return true } catch (e) {
      if (e.code === 'ENOENT') return true
      this.#log('A saved game could not be removed: ' + (e.code || e.stack)); return false
    }
  }
}

module.exports = { Saves, isId }
