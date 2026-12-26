'use strict'
// Looks at the app all the time while the long run plays, through the same states that the dashboard gets. It answers two questions: does
// everything still move, and for how long have all the tables really played? What was played is judged later, from the history files.

// So long may nothing happen, in ms. Measured before: at most 0.4 s without a decision at any table and 0.8 s at one table.
const LIMITS = Object.freeze({ play: 3000, table: 8000, think: 2500, stream: 5000, gap: 5000 })

/**
 * see() takes the states, look() is called four times a second and gives what is wrong: [{ kind, text, table }]. Kinds:
 *   freeze   the tables play, but no decision comes at any of them
 *   table    one table stands still, although it is not on hold
 *   silent   the solver was asked, and there is neither an answer nor a late or refused one: the app does not notice that it gets no answer
 *   stream   the app sends no states any more
 *   paused, held   the app has stopped playing, or a table has, and nobody asked for it
 *   back     something that can only grow has become less; a card twice; decisions that were not confirmed
 */
class Watch {
  #playing = false; #open = false; #tables = new Map(); #last = null; #seen = 0; #moved = 0; #count = -1; #session = null; #looked; #told = new Set(); #odd = []; #since = null
  /** slower: everything may take so many times as long, for Wine. */
  constructor({ tables, slower = 1, now = () => performance.now() }) {
    this.tables = tables; this.now = now; this.limits = Object.fromEntries(Object.entries(LIMITS).map(([k, v]) => [k, v * slower])); this.#looked = now()
    this.played = 0; this.longest = { play: 0, table: 0, state: 0 }; this.states = 0      // played: ms in which all tables played; longest: the longest times without a decision
  }

  /** The looking begins. Before that the program was started, which may take a while. */
  begin() { this.#looked = this.now() }
  /** From now on the tables are expected to play, or not. In between nothing that stands still is wrong. */
  expect(playing) { this.#playing = playing; this.#since = playing ? this.now() : null; this.#start() }
  /** Since when the tables are expected to play, or null while something is done to the app. The same value before and after something means that nothing was done meanwhile. */
  get calm() { return this.#since }
  /** Is a stream of states open? */
  stream(open) { this.#open = open; this.#seen = this.now() }
  get last() { return this.#last }

  #start() { const t = this.now(); this.#moved = this.#seen = t; this.#told.clear(); this.#odd = []; for (const x of this.#tables.values()) x.moved = x.asked = t }
  #tell(kind, text, table = null) { const key = kind + ':' + table; if (this.#told.has(key)) return null; this.#told.add(key); return { kind, text, ...(table ? { table } : {}) } }

  see(v) {
    // Two ways lead here: the stream, and a single question of the test. What was sent first can come second; it says nothing about now. A new service counts from the beginning, but later.
    if (this.#last && v.rev < this.#last.rev && v.time <= this.#last.time) return
    const t = this.now(), { session, tables } = v
    if (this.#last) this.longest.state = Math.max(this.longest.state, t - this.#seen)
    this.states++; this.#seen = t; this.#last = v
    if (session.id !== this.#session) { this.#session = session.id; this.#tables.clear(); this.#count = -1; this.#moved = t }
    const n = session.totals.decisions, odd = (text, table) => this.#odd.push(['back', text, table])
    if (n !== this.#count) { if (n < this.#count) odd('the number of decisions went from ' + this.#count + ' to ' + n); if (this.#playing && this.#count >= 0) this.longest.play = Math.max(this.longest.play, t - this.#moved); this.#count = n; this.#moved = t }
    if (session.totals.confirmed !== n) odd(n + ' decisions, but ' + session.totals.confirmed + ' confirmed')
    for (const g of tables) {
      const { decisions, late, refused } = g.stats, tries = late + refused, before = this.#tables.get(g.id), turn = g.hand + ' ' + g.revision
      if (!before) { this.#tables.set(g.id, { decisions, tries, turn, hand: g.hand, held: Boolean(g.held), status: g.status, moved: t, asked: t }); continue }
      if (g.hand < before.hand || decisions < before.decisions) odd('table ' + g.id + ' went from hand ' + before.hand + ' to ' + g.hand + ' and from ' + before.decisions + ' to ' + decisions + ' decisions', g.id)
      if (decisions !== before.decisions || g.hand !== before.hand || g.held || before.held) { if (this.#playing && decisions !== before.decisions && !before.held) this.longest.table = Math.max(this.longest.table, t - before.moved); before.moved = t }
      if (g.status !== 'thinking' || before.status !== 'thinking' || turn !== before.turn || tries !== before.tries) before.asked = t
      Object.assign(before, { decisions, tries, turn, hand: g.hand, held: Boolean(g.held), status: g.status })
      const cards = [...g.board, ...g.seats.flatMap((p) => p.cards || [])]
      if (new Set(cards).size !== cards.length) odd('table ' + g.id + ', hand ' + g.hand + ': a card twice', g.id)
      if (g.seats.some((p) => p.stack < 0 || p.bet < 0)) odd('table ' + g.id + ', hand ' + g.hand + ': less than no chips', g.id)
    }
  }

  /** What is wrong now. Also counts the time in which all tables played: not while nothing was decided for a while, and not while this program itself stood still. */
  look() {
    const t = this.now(), gap = t - this.#looked, v = this.#last, found = this.#odd.splice(0).map(([kind, text, table]) => this.#tell(kind, text, table)); this.#looked = t
    if (gap > this.limits.gap) { this.#start(); return [{ kind: 'gap', text: 'the test itself stood still for ' + Math.round(gap / 1000) + ' s', ms: gap }] }
    const running = v && v.session.state === 'running'
    if (running && v.tables.length === this.tables && t - this.#moved <= this.limits.play) this.played += gap
    if (this.#open && t - this.#seen > this.limits.stream) found.push(this.#tell('stream', 'no state of the app for ' + Math.round((t - this.#seen) / 100) / 10 + ' s'))
    if (this.#playing && v && t - this.#seen <= this.limits.play) {
      if (!running) found.push(this.#tell('paused', v.session.state + ': ' + (v.session.reason ? v.session.reason.code + ', ' + v.session.reason.text : v.session.text)))
      else {
        const now = this.#seen, still = now - this.#moved, held = v.tables.filter((g) => g.held)      // now: when the app was last heard. What it does not tell is a matter of the stream
        for (const g of held) found.push(this.#tell('held', 'table ' + g.id + ' waits: ' + g.held.code + ', ' + g.held.text, g.id))
        if (still > this.limits.play && held.length < v.tables.length) found.push(this.#tell('freeze', 'no decision at any table for ' + Math.round(still / 100) / 10 + ' s'))
        for (const [id, x] of this.#tables) {
          if (x.held) continue
          if (x.status === 'thinking' && now - x.asked > this.limits.think) found.push(this.#tell('silent', 'table ' + id + ' has waited ' + Math.round((now - x.asked) / 100) / 10 + ' s for the solver, and nothing was counted as late', id))
          else if (now - x.moved > this.limits.table) found.push(this.#tell('table', 'table ' + id + ' stands still for ' + Math.round((now - x.moved) / 100) / 10 + ' s', id))
        }
      }
    }
    return found.filter(Boolean)
  }
}

module.exports = { Watch, LIMITS }
