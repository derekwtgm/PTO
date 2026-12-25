'use strict'
// The study library (docs/design-6.14.md chapter 3): puts its parts together and gives their addresses to the web server. It lives in a folder
// of its own and has nothing to do with the history: what is here stays until the user deletes it.
const { EventEmitter } = require('node:events'), fs = require('node:fs'), path = require('node:path')
const { Store } = require('./store.js'), { Jobs } = require('./jobs.js')

const PARTS = ['ranges', 'hands', 'study', 'training']      // in this order; a later one can use the earlier ones
const LIMITS = { hands: 20000, calculations: 2000, training: 1000, ranges: 500 }

/**
 * dir: the folder of the library; solver, history, session: the parts of the service it works with; log(text).
 * Returns { routes, view(), halt(), close(), on('change', f) }. files: only for tests, other places for the parts.
 */
function createLibrary({ dir, solver = null, history = null, session = null, log = () => {}, UserError = require('../errors.js').UserError, files = {} }) {
  const events = new EventEmitter(), stores = new Map(), parts = {}, faults = []; let rev = Date.now(), closed = false      // rev grows with every change, also after a new start: the page asks for its lists again when it is another one
  const changed = () => { rev++; if (!closed) events.emit('change') }
  /** One list of the library, kept in a file of its own. The same name is always the same list. */
  const store = (name, o = {}) => { if (!stores.has(name)) stores.set(name, new Store({ dir, most: LIMITS[name], ...o, name, log, changed })); return stores.get(name) }
  const jobs = new Jobs({ log, changed: () => events.emit('change') }), ctx = { dir, solver, history, session, log, UserError, store, jobs, changed, parts }

  for (const name of PARTS) {
    const file = files[name] || path.join(__dirname, name + '.js')
    if (!fs.existsSync(file)) { log('The study library has no part "' + name + '"'); continue }
    // a fault in one part must not keep the tables from playing, or the hands from being shown
    try { parts[name] = require(file).create(ctx) } catch (e) { log('A part of the study library cannot be used (' + name + '): ' + (e.stack || e)); faults.push(name) }
  }

  const each = (what) => Object.values(parts).map((part) => part[what]?.())
  /** What the user must know about the files of the library, or null. */
  const problem = () => [faults.length ? 'A part of the study library cannot be used. The details are in the log.' : null, ...[...stores.values()].map((s) => s.problem)].filter(Boolean).join(' ') || null

  function overview() {
    const { counts = { hands: 0, reviewed: 0, star: 0, kind: {}, origin: {} }, tags = [], marks = [] } = parts.hands?.overview() || {}, number = (name) => stores.get(name)?.count ?? 0
    return { counts: { ...counts, calculations: number('calculations'), training: number('training'), ranges: number('ranges') }, tags, marks, limits: LIMITS }
  }

  const routes = { 'GET /api/library': overview, 'POST /api/library/job/cancel': ({ id }) => ({ cancelled: jobs.cancel(id) }) }
  for (const part of Object.values(parts)) for (const [address, run] of Object.entries(part.routes || {})) { if (routes[address]) throw new Error('Two parts of the library have the address ' + address); routes[address] = run }

  return {
    routes, parts, store,
    /** The small part of the state of the app that is about the library. */
    view: () => ({ hands: parts.hands?.count ?? 0, rev, ...jobs.view(), problem: problem(), ...Object.assign({}, ...each('extra')) }),
    /** Ends what is being calculated, for example because the user stops everything. */
    halt: () => Promise.all([jobs.halt(), ...each('halt')]),
    /** The end of the program: everything that is new is written. */
    async close() { await jobs.close(); await Promise.all(each('close')); await Promise.all([...stores.values()].map((s) => s.close())); closed = true },
    on(name, f) { events.on(name, f); return this },
  }
}

module.exports = { createLibrary, LIMITS }
