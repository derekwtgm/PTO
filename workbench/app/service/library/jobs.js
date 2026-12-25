'use strict'
// Work of the study library that takes longer than a click: one job at a time, the others wait in a row. A job can be cancelled, and says how
// far it is. What it found can be asked for by its number for ten minutes.
const { randomBytes } = require('node:crypto'), { UserError } = require('../errors.js'), { refusal } = require('../http.js')

const KEPT_MS = 600000, ENDS_MS = 10000, WAITING = 20      // how long a result is there; how long a cancelled job may take to end; how many may wait
const lower = (text) => text.charAt(0).toLowerCase() + text.slice(1)

class Jobs {
  #jobs = new Map(); #row = []; #now = null; #last = null; #closed = false; #changed; #log; #keptMs; #endsMs; #idle = []

  constructor({ changed = () => {}, log = () => {}, keptMs = KEPT_MS, endsMs = ENDS_MS } = {}) { this.#changed = changed; this.#log = log; this.#keptMs = keptMs; this.#endsMs = endsMs }

  /**
   * what: a word for the program ("study", "review", "import"); text: a sentence for the user ("Studying the flop");
   * work({ signal, progress(part 0..1, text) }) -> result. A UserError tells the user what is wrong; another error is a fault of this program.
   */
  add({ what, text, work }) {
    if (this.#closed) throw new UserError('stopping', 'EightMax Workbench is stopping.')
    if (this.#row.length >= WAITING) throw new UserError('too-many', 'There are already ' + WAITING + ' calculations waiting. Wait until some of them are finished, or cancel some.')
    let id; do id = randomBytes(4).toString('hex'); while (this.#jobs.has(id))
    const job = { id, what, title: text, text, work, state: 'waiting', progress: 0, stop: new AbortController(), result: null, error: null }
    this.#jobs.set(id, job); this.#row.push(job); this.#next(); this.#changed(); return id
  }

  /** For the page: the job that runs (or null), and how the last one ended. */
  view() {
    const job = this.#now
    return { job: job && { id: job.id, what: job.what, text: job.text, progress: job.progress, cancel: !job.stop.signal.aborted, waiting: this.#row.length }, last: this.#last }
  }

  /** { state: 'waiting' | 'running' | 'done' | 'failed' | 'cancelled', text, progress }, or null when nobody knows this number (any more). */
  state(id) { const job = this.#jobs.get(id); return job ? { state: job.state, text: job.text, progress: job.progress } : null }

  /** What a job has found; null while it is not finished, was cancelled or is not known any more. Throws the error of a job that has failed. */
  result(id) { const job = this.#jobs.get(id); if (job?.error) throw job.error; return job?.state === 'done' ? job.result : null }

  /** Returns whether there was something to cancel. */
  cancel(id) {
    const job = this.#jobs.get(id)
    if (!job || job.stop.signal.aborted || !['waiting', 'running'].includes(job.state)) return false
    job.stop.abort()
    if (job.state === 'waiting') { this.#row.splice(this.#row.indexOf(job), 1); this.#end(job, 'cancelled') } else { job.text = 'Cancelling'; job.late = setTimeout(() => this.#giveUp(job), this.#endsMs) }
    this.#changed(); return true
  }

  /** Ends everything. Resolves when nothing runs any more. */
  halt() { for (const job of this.#jobs.values()) this.cancel(job.id); return this.idle() }
  /** The same at the end of the program: nothing new is taken in any more. */
  close() { this.#closed = true; return this.halt() }
  /** Resolves when nothing runs and nothing waits. */
  idle() { return this.#now || this.#row.length ? new Promise((resolve) => this.#idle.push(resolve)) : Promise.resolve() }

  #next() { if (!this.#now && this.#row.length) this.#run(this.#row.shift()) }

  async #run(job) {
    this.#now = job; job.state = 'running'
    const progress = (part, text) => {
      if (this.#now !== job || job.stop.signal.aborted) return      // a job that is told to end has nothing more to say
      const next = Math.min(1, Math.max(job.progress, Number(part) || 0))
      if (next === job.progress && (!text || text === job.text)) return
      job.progress = next; if (text) job.text = text
      this.#changed()
    }
    await null                           // add() returns the number of the job before anything of it happens
    try { const result = await job.work({ signal: job.stop.signal, progress }); if (this.#now === job) this.#finish(job, job.stop.signal.aborted ? 'cancelled' : 'done', result) } catch (e) {
      if (this.#now === job) this.#finish(job, job.stop.signal.aborted ? 'cancelled' : 'failed', null, e)
    }
  }

  /** A job that does not end although it was told to must not hold up the others. What it still does is ignored. */
  #giveUp(job) { if (this.#now !== job) return; this.#log('A calculation of the study library did not end when it was cancelled: ' + job.what); this.#finish(job, 'cancelled') }

  #finish(job, state, result = null, error = null) {
    clearTimeout(job.late); this.#now = null
    if (state === 'done') { job.result = result; job.progress = 1 }
    if (state === 'failed') {
      job.error = error?.name === 'UserError' ? error : refusal(500, 'job-failed', 'Something went wrong inside the program. This was not finished: ' + lower(job.title) + '. Please try again. The details are in the log.')
      if (job.error !== error) this.#log('A calculation of the study library failed (' + job.what + '): ' + (error?.stack || error))
    }
    this.#end(job, state); this.#next(); this.#changed()
  }

  #end(job, state) {
    job.state = state; job.work = null
    const text = state === 'failed' ? job.error.message : (state === 'done' ? 'Finished: ' : 'Cancelled: ') + lower(job.title) + '.'
    this.#last = { id: job.id, what: job.what, ok: state === 'done', text, ...(state === 'cancelled' && { cancelled: true }) }; job.text = text
    setTimeout(() => this.#jobs.delete(job.id), this.#keptMs).unref()
    if (!this.#now && !this.#row.length) for (const resolve of this.#idle.splice(0)) resolve()
  }
}

module.exports = { Jobs, WAITING }
