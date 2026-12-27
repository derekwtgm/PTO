'use strict'
// Breaks one rule of the core at a time, in a copy, and shows whether a test notices. A test set that lets a broken rule
// pass is not good enough.   node tests/system/faults.js [--only 3,7] [--parallel 2] [--out result.json]
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawn } = require('node:child_process')
const SRC = path.resolve(__dirname, '../..'), option = (name, otherwise) => { const i = process.argv.indexOf('--' + name); return i < 0 ? otherwise : process.argv[i + 1] }
const only = option('only', null), parallel = Number(option('parallel', 2)), out = option('out', null)
const FILES = ['errors', 'config', 'decision', 'versions', 'solver', 'table', 'pace', 'session', 'history', 'stats'], PARTS = ['app/engine', 'app/ui/kit.js', 'app/service/worth.js', 'tests/core', 'tools/inputs.json', ...FILES.map((f) => 'app/service/' + f + '.js')]

// [file, original text, broken text, tests that should notice]
const FAULTS = [
 // tickets: one action, for this hand and this player, in time
 ['table.js', "if (!this.#issued.has(ticket)) no(", "if (false) no(", 'table'],
 ['table.js', "if (this.#spent.has(ticket)) no(", "if (false) no(", 'table'],
 ['table.js', "if (ticket !== this.#open) no(", "if (false) no(", 'table'],
 ['table.js', "if (ticket.by !== by) no(", "if (false) no(", 'table table-kinds cash'],
 ['table.js', "if (!(now <= ticket.expires)) no(", "if (false) no(", 'table'],
 ['table.js', "if (t.actor !== ticket.seat) no(", "if (false) no(", 'table'],
 ['table.js', "this.handNo !== ticket.hand || ", "", 'table'],
 ['table.js', "t.revision !== ticket.revision || ", "", 'table'],
 ['table.js', " || this.question(q.id, q).wire !== ticket.wire) no('stale'", ") no('stale'", 'table'],
 ['table.js', "expires: mine ? Infinity : turnStarted + LIMIT_MS", "expires: mine ? Infinity : turnStarted + 2 * LIMIT_MS", 'table'],
 // the action is confirmed by the table and by the second calculation
 ['table.js', "note.message !== said || ", "", 'table'],
 ['table.js', "if (this.pot !== before.pot + d.paid) throw", "if (false) throw", 'table'],
 ['table.js', "|| t.actions !== before.actions + 1", "", 'table'],
 ['table.js', "    this.#confirm(d, seat, view, before)\n", "", 'table'],
 ['table.js', "if (!r.audit.ok) throw new SyncError(", "if (false) throw new SyncError(", 'table table-kinds cash'],
 ['table.js', "if (this.#cash) try { this.#cash.reconcile() } catch { throw", "if (false) try { this.#cash.reconcile() } catch { throw", 'table table-kinds cash'],
 ['table.js', "if (why) throw new Refusal('illegal', 'This is not possible now: '", "if (false) throw new Refusal('illegal', 'This is not possible now: '", 'table table-kinds cash session your-seat your-seat-secret'],
 // what is told after a hand
 ['table.js', "if (top > second && !t.players[who].folded && got[who] >= top - second) got[who] -= top - second", "", 'table table-kinds cash'],
 ['table.js', "i === t.bbAnteSeat ? x - t.bbAntePaid : x", "x", 'table table-kinds cash'],
 ['table.js', "(this.#counted ? this.#counted[k] : 0)", "0", 'table table-kinds cash'],
 ['table.js', "this.#before[i] - p.stack + this.t.awards[i]", "0", 'table table-kinds cash'],
 ['table.js', "this.#rake() }\n\n  #finished", "0 }\n\n  #finished", 'table table-kinds cash'],
 ['table.js', "this.actions = []; this.decision = null; this.#last.fill(null)", "this.actions = []; this.decision = null", 'table table-kinds cash'],
 ['table.js', "pot: this.pot, sb: t.blinds.sb", "pot: this.pot + t.blinds.sb, sb: t.blinds.sb", 'table table-kinds cash'],
 ['table.js', "pay(t.sb, 'blind', sb); pay(t.bb, 'blind', bb)", "pay(t.sb, 'blind', sb)", 'table table-kinds cash'],
 // the kinds of games
 ['table.js', "(seed ^ Math.imul(table, 0x9e3779b9)", "(seed", 'table table-kinds cash'],
 ['table.js', "^ (this.actions.length * 2 + 1)) % 1000", "^ 1) % 1000", 'table table-kinds cash decision'],
 ['table.js', "straddle: cash && c.straddle ? 2 * blinds.bb : 0, rake:", "straddle: 0, rake:", 'table table-kinds cash'],
 ['table.js', "rake: cash ? Math.round(c.rake * 10) : 0", "rake: 0", 'decision'],
 ['table.js', "bigBlindAnte: this.t.anteType === 'big-blind'", "bigBlindAnte: false", 'table table-kinds cash'],
 ['table.js', "p.stack > 0 && this.config.refill !== 'always' ? p.stack", "p.stack > 0 ? p.stack", 'table table-kinds cash'],
 ['table.js', "structure.levels[0].ante = chips; if (levelIndex === 0) t.blinds = { ...t.blinds, ante: chips }", "structure.levels[0].ante = chips", 'table table-kinds cash'],
 // the seat of the user
 ['table.js', "const hidden = (p, i) => this.you !== null && i !== this.you &&", "const hidden = (p, i) => false &&", 'table table-kinds cash session your-seat your-seat-secret'],
 ['table.js', "!this.result?.showdown || p.folded) && !watching", "!this.result?.showdown) && !watching", 'table table-kinds cash session your-seat your-seat-secret'],
 ['table.js', "decision: this.decision && this.you === null ? shown(", "decision: this.decision ? shown(", 'table table-kinds cash session your-seat your-seat-secret'],
 // saved games
 ['table.js', "t.bankroll = x.stacks.reduce((a, b) => a + b, 0); t.rng.state = x.rng", "t.bankroll = x.stacks.reduce((a, b) => a + b, 0)", 'table table-kinds cash saved-games'],
 ['table.js', "!same(session.setup.stacks, setup.stacks) || ", "", 'table table-kinds cash saved-games'],
 ['table.js', "this.handNo = saved.handNo; ", "", 'table table-kinds cash saved-games'],
 // the answer of the solver
 ['decision.js', "(chips / bb >= 999.95 ? WHOLE : TENTHS).format(chips / bb)", "(chips / bb).toFixed(1)", 'table decision'],
 ['decision.js', "d.street !== 'preflop' && (d.canCheck", "(d.canCheck", 'table decision history'],
 ['decision.js', ".some((x) => x.type === 'check')", ".some((x) => x.type === 'call')", 'table history decision'],
 ['decision.js', "if (reply.build !== build)", "if (false)", 'decision'],
 ['decision.js', "if (reply.id !== id)", "if (false)", 'decision session'],
 ['decision.js', "if (reply.mode !== '5.40' || reply.roll !== luck.roll)", "if (false)", 'decision'],
 ['decision.js', "if (reply.samples !== (reply.choices.length === 1 ? 0 : reply.extended ? 16384 : 4096))", "if (false)", 'decision'],
 ['decision.js', "|| own.reduce((a, x) => a + x.share, 0) !== 1000)", ")", 'decision'],
 ['decision.js', "if (own.find((x) => (left -= x.share) < 0) !== chosen)", "if (false)", 'decision'],
 ['decision.js', "if (extra.length > 1 || extra.some((x) => x.also !== true || x.share !== 0 || !asked(x)))", "if (false)", 'decision'],
 ['decision.js', "if (also && !reply.choices.some(asked))", "if (false)", 'decision'],
 ['decision.js', "if (nobody || c.rows[seat][3] || seat === c.seat ? x !== -1 : !permille(x))", "if (!permille(x) && x !== -1)", 'decision'],
 ['decision.js', "if (!supported)", "if (false)", 'decision'],
 ['decision.js', "if (why) refuse(", "if (false) refuse(", 'decision'],
 ['decision.js', "if (seen.has(key)) bad(", "if (false) bad(", 'decision'],
 ['decision.js', "if (!chosen) refuse(", "if (false) refuse(", 'decision'],
 ['decision.js', "if (reply.choices.some((x) => x.value > chosen.value + 1e-9))", "if (false)", 'decision'],
 ['decision.js', "amount > l.maxRaiseTo", "false", 'decision'],
 ['decision.js', "return amount >= l.minRaiseTo || amount === l.maxRaiseTo ? null", "return true ? null", 'decision'],
 ['decision.js', "if (reply.utility !== (prizes[0] > 0 ? 'ICM' : 'chips'))", "if (false)", 'decision'],
 ['decision.js', "hero: t.players[t.actor].cards.slice()", "hero: t.players[(t.actor + 1) % t.players.length].cards.slice()", 'decision'],
 ['decision.js', "exact = c.board.length === 5 && live === 2", "exact = false", 'decision'],
 ['decision.js', "decided(reply, c, chosen, reply.close)", "decided(reply, c, chosen, false)", 'table decision'],
 ['decision.js', "decided(reply, c, chosen, reply.close)", "decided(reply, c, chosen, reply.extended)", 'table decision'],
 ['decision.js', "if (reply.close && !reply.extended)", "if (false)", 'decision'],
 // the session: pause, stop, hold, opening step by step
 ['session.js', "    if (abort.signal.aborted || run.over || !this.playing || t.held) return\n", "", 'session'],
 ['session.js', "for (const t of this.#run.tables) { t.game.discard(); t.abort?.abort(); t.abort = null; t.yours = null; t.hint = null }", "", 'session'],
 ['session.js', "if (t.failures <= RETRIES)", "if (t.failures <= RETRIES + 1)", 'session'],
 ['session.js', "if (this.playing && run.tables.every((x) => x.held)) return", "if (false) return", 'session'],
 ['session.js', "    this.#solver.killAll()\n", "", 'session'],
 ['session.js', "if (this.#state === 'emergency') throw new UserError('emergency'", "if (false) throw new UserError('emergency'", 'session'],
 ['session.js', "if (this.#state === 'checking') return this.pause('check-failed'", "if (false) return this.pause('check-failed'", 'session'],
 ['session.js', "if (GONE.includes(code)) return", "if (false) return", 'session'],
 ['session.js', "t.stats.hands >= 1 || (run.step > 0 && t.stats.decisions >= 2)", "t.stats.decisions >= 2", 'session'],
 ['session.js', "if (!run.tables.every((t) => t.step !== run.step || this.#stepDone(run, t))) return", "", 'session'],
 ['session.js', "t.renew ||= renew", "t.renew ||= false", 'session'],
 ['session.js', "for (const t of run.tables) if (t.held) this.#unhold(t)", "", 'session'],
 ['session.js', "seed: run.seed } : null", "seed: run.seed + 1 } : null", 'session'],
 ['session.js', "else if (run.since !== null) { run.playedMs += now - run.since; run.since = null }", "", 'session'],
 ['session.js', "paused && ready && this.#reason.code.startsWith('solver-') ? READY_AGAIN : this.#reason", "this.#reason", 'session'],
 ['session.js', "Math.ceil(this.count * share)", "Math.ceil(Math.min(this.count, 2000) * share)", 'session'],
 ['session.js', "startsWith('solver-') ?", "length ?", 'session'],
 ['session.js', "for (const t of this.#run.tables) if (t.sleep) this.#rouse(t)", "", 'session'],
 // the time of a decision: through all tries, but not while play stands still, and answers that were thrown away have a number of their own
 ['table.js', "ms: before.ms + lastMs, waitMs", "ms: lastMs, waitMs", 'session'],
 ['table.js', "tries: before.tries + 1, lastMs, ...(less", "tries: before.tries + 1, lastMs: before.ms + lastMs, ...(less", 'session'],
 ['session.js', "t.failures++; t.wait.tries++", "t.failures++", 'session'],
 ['session.js', "const now = this.#now(); for (const t of this.#run.tables) this.#count(t, now)\n", "\n", 'session'],
 ['session.js', "    this.#count(t, this.#now()); t.held = { code", "    t.held = { code", 'session'],
 ['session.js', "w.ms += now - w.since - asleep; w.since = null", "w.ms += now - w.since; w.since = null", 'session'],
 ['session.js', "w.ms += now - w.since - asleep; w.since = null", "w.since = null", 'session'],
 ['session.js', "t.failures = 0; t.wait = null; ", "t.failures = 0; ", 'session'],
 ['session.js', "Object.assign(t, { wait: null, kept: []", "Object.assign(t, { kept: []", 'session'],
 ['session.js', "over: timing.over, late: totals.late, lighter, limit", "over: totals.late, late: totals.late, lighter, limit", 'session'],
 ['session.js', "if (left > short) return this.#long[left - short - 1]", "if (left > short) return LIMIT_MS", 'session'],
 // after answers that come too late less is calculated for a while, and more again when that is in time
 ['session.js', "wait.less ?? this.#pace.less(g.solves)", "wait.less ?? 0", 'session pace'],
 ['session.js', "less = wait.less ?? this.#pace.less(g.solves)", "less = this.#pace.less(g.solves)", 'session pace'],
 ['pace.js', "if (code === 'unsupported') return Math.max(0, less - 1)\n", "\n", 'session'],
 ['session.js', "this.#pace.next(t.game.solves, t.wait.less, code)", "this.#pace.next(false, t.wait.less, code)", 'pace'],
 ['session.js', "{ less: this.#pace.view() }", "{}", 'pace'],
 ['pace.js', "p.calm = 0; if (p.less) { p.less--; p.tried = true }", "p.calm = 0; if (false) { p.less--; p.tried = true }", 'pace session'],
 ['pace.js', "    if (p.tried) p.after = Math.min(this.#most[1], 2 * p.after)\n", "", 'pace session'],
 ['pace.js', "if (less < p.less) return\n", "\n", 'pace'],
 ['session.js', "if (d.less) run.lighter++; ", "", 'session'],
 ['table.js', "...(less ? { less } : {})", "", 'session'],
 // the session: the user's seat and saved games
 ['session.js', "if (hand !== g.handNo || revision !== g.t.revision) throw", "if (false) throw", 'session your-seat your-seat-secret'],
 ['session.js', "if (!t.yours || !g.yours) throw", "if (false) throw", 'session your-seat your-seat-secret'],
 ['session.js', "if (run.config.you) t.kept.push([entry, d]); else ", "", 'session your-seat your-seat-secret'],
 ['session.js', "      for (const t of run.tables) t.finish?.()\n", "", 'session your-seat your-seat-secret'],
 ['session.js', "loss = Math.max(0, best.value - yours.value)", "loss = 0", 'session your-seat your-seat-secret'],
 ['session.js', "if (config.you) { run.passed = true; this.#state = 'running' } else", "", 'session your-seat your-seat-secret'],
 ['session.js', "hands: run.handsBefore + run.totals.hands", "hands: run.totals.hands", 'session saved-games'],
 // the solver program
 ['solver.js', "if (!job.child || job.reaper || ", "if (!job.child || ", 'solver'],
 ['solver.js', "if (!job.test) job.fail", "job.fail", 'solver'],
 ['solver.js', "job.child.kill('SIGKILL')", "job.child.kill()", 'solver'],
 ['solver.js', "active.size < this.#room(lane)", "true", 'solver'],
 ['solver.js', "if (out.length > job.most) job.fail", "if (false) job.fail", 'solver'],
 ['solver.js', "Math.abs(value('call') - 40) < 1e-9", "true", 'solver'],
 ['solver.js', "Math.abs(x.continueEV - 40) < 1e-9", "true", 'solver'],
 ['solver.js', "x.samples >= 4096 && x.learned === true", "x.samples >= 4096", 'solver'],
 ['solver.js', "!== sha256) return no(", "=== 'x') return no(", 'solver'],
 ['solver.js', "else if (code !== 0) job.fail", "else if (false) job.fail", 'solver'],
 ['solver.js', "else if (code === 4) {", "else if (false) {", 'solver'],
 // solver 5.41: its answer says what was asked, and how it was calculated
 ['decision.js', "if (reply.mode !== '5.41' || reply.roll !== luck.roll)", "if (false)", 'newest'],
 ['decision.js', "if (!fits || (method !== 'solved' && gap !== 0)", "if ((method !== 'solved' && gap !== 0)", 'newest'],
 ['decision.js', "method === 'solved' ? two && c.board.length === 5 &&", "method === 'solved' ?", 'newest'],
 ['decision.js', "reply.samples <= MOST_SAMPLES[effort]", "true", 'newest'],
 ['decision.js', "trust && !style && seen[seat] && assumed.some((x) => x.seat === seat)", "true", 'newest'],
 ['decision.js', "if (won ? !(Number.isFinite(reply.risk) && reply.risk > 0.999) : reply.risk !== undefined)", "if (false)", 'newest'],
 ['decision.js', "if (!choices.every((x) => permille(x.learned) && isError(x.se) && (x.noise === undefined || isError(x.noise))))", "if (false)", 'newest'],
 ['decision.js', " && (x.noise === undefined || isError(x.noise))", "", 'newest'],
 // how unsure a difference is: the table must say the same as the study library
 ['decision.js', "return Number.isFinite(a.noise) && Number.isFinite(b.noise) ? Math.hypot(a.noise, b.noise) : ", "return ", 'your-seat'],
 ['decision.js', "if (a === b || d.method === 'exact') return 0", "if (a === b) return 0", 'decision'],
 ['decision.js', "if (a === b || d.method === 'exact') return 0", "if (d.method === 'exact') return 0", 'decision'],
 ['session.js', "SMALL[1] * d.pot) * rate", "SMALL[1] * d.pot)", 'your-seat'],
 ['session.js', "const dear = r.method && often && ", "const dear = r.method && ", 'your-seat'],
 ['session.js', "loss > 2 * noise && counts > Math.max(", "counts > Math.max(", 'your-seat'],
 ['decision.js', "...(d.dear ? { dear: true } : {}) } : {}) }", "} : {}) }", 'your-seat'],
 ['session.js', "best: first, loss, ...(r.method ? { noise } : {})", "best: first, loss", 'your-seat'],
 ['decision.js', "return amount > 1 ? Math.min(amount, maxRaiseTo, Math.max(minRaiseTo, richest)) : amount", "return amount", 'newest'],
 ['decision.js', "own.filter((x) => x.share >= 250).length > 1", "false", 'newest'],
 // what is known about the players
 ['decision.js', "x && seat !== own ? [['seen'", "x ? [['seen'", 'newest'],
 ['decision.js', "if (!possible(now) || now[0] !== hands * 1000 || ", "if (!Array.isArray(now) || now[0] !== hands * 1000 || ", 'habits'],
 ['decision.js', "!possible(now) || now[0] !== hands * 1000 || ", "!possible(now) || ", 'habits'],
 ['table.js', "(possible(x.seen) && count(x.hands)", "(count(x.hands)", 'saved-games'],
 ['decision.js', "if (reply.build !== build || reply.id !== id || reply.mode !== 'read541')", "if (false)", 'habits'],
 ['decision.js', "reply.seats.map((x) => x?.seat).join() !== players.join()", "false", 'habits'],
 ['table.js', "this.#trust && this.#adjusts() ? {", "this.#trust ? {", 'habits newest'],
 ['table.js', "this.habits.hands++; this.habits.unread = null }", "this.habits.unread = null }", 'habits'],
 ['table.js', "shown: this.result.showdown ? t.players.flatMap((p, seat) => p.folded || !p.cards.length ?", "shown: true ? t.players.flatMap((p, seat) => !p.cards.length ?", 'habits'],
 ['table.js', "...(this.you !== null && this.habits ? { trust: { ...this.#trust }, seen: this.#seenNow() } : {})", "", 'habits'],
 ['table.js', "trust: { ...this.#trust }, seen: this.#seenNow()", "seen: this.#seenNow()", 'habits'],
 ['decision.js', "![sure, needed].every((x) => Number.isFinite(x) && x >= 0 && x <= 100)", "false", 'habits'],
 ['decision.js', "lost > (d.method === 'solved' ? 5 : 3) * noise", "lost > 3 * noise", 'decision'],
 ['decision.js', "* noise && !choices.some((x) => x?.rare)", "* noise", 'decision'],
 // the two witnesses: what the learned strategy does itself is a small mistake at most
 ['decision.js', "itself(d, own, given) >= SELF ? Math.min(", "false ? Math.min(", 'decision your-seat'],
 ['decision.js', "!d.learned || given || d.adapted?.length ? 0 : own.type", "!d.learned || given ? 0 : own.type", 'decision'],
 ['decision.js', "own.type !== 'check' && Number.isFinite(own.learned) && own.share >= MOSTLY ?", "false ?", 'decision'],
 ['decision.js', "x.type === 'raise' && !x.rare ? x.learned || 0 : 0", "x.type === 'raise' ? x.learned || 0 : 0", 'decision'],
 ['session.js', "counts = held(r, yours, loss, { bb: d.bb, pot: d.pot, rate })", "counts = held(r, yours, loss, { bb: d.bb, pot: d.pot })", 'your-seat'],
 ['table.js', "if (this.habits && saved.habits !== undefined) this.#remember(saved.habits)", "", 'saved-games'],
 ['table.js', "[2, 'twice the pot']", "[3, 'twice the pot']", 'table-kinds'],
 ['session.js', "    if (t.game.habits?.unread) return this.#getToKnow(run, t)\n", "", 'habits'],
 ['session.js', "      if (abort.signal.aborted) return                  // asked again when play goes on\n", "", 'habits'],
 ['session.js', "      g.unlearned(); this.#history.event(", "      this.#history.event(", 'habits'],
 ['session.js', "if (!abort.signal.aborted) t.saved = g.save()", "", 'habits'],
 // the versions, and the two lanes of the solver
 ['versions.js', "chips > VERSIONS[version].mostChips ? '5.40' : version", "version", 'versions table-kinds cash'],
 ['versions.js', "version === '5.39' ? '5.40' : version", "version", 'versions your-seat'],
 ['solver.js', "this.playing() ? 1 : Math.max(1, Math.floor(this.slots / 2))", "Math.max(1, Math.floor(this.slots / 2))", 'solver'],
 ['solver.js', "if (lane === 'play') this.#makeRoom(); ", "", 'solver'],
 ['solver.js', "for (const { waiting, active } of Object.values(this.#lanes)) for", "for (const { waiting, active } of [this.#lanes.play]) for", 'solver'],
 ['solver.js', "if (job.again && code !== 0 && !job.done) waiting.unshift(job)\n      else if", "if", 'solver'],
 // the settings of a game
 ['config.js', "if (c.mode !== 'practice') no('A stage", "if (false) no('A stage", 'config'],
 ['config.js', "(c.solver !== '5.41' && (c.you || who.includes('solver')))", "false", 'config'],
 ['config.js', "c.players.length !== c.seats || ", "", 'config'],
 ['config.js', "if (clean.prizes.some((x, i) => i > 0 && x > clean.prizes[i - 1])) no(", "if (false) no(", 'config'],
 ['config.js', "if (Math.abs(c.prizes.reduce((a, b) => a + b, 0) - 100) > 0.001) no(", "if (false) no(", 'config'],
 ['config.js', "if (before && (bb < before.bb || sb < before.sb)) no(", "if (false) no(", 'config'],
 ['config.js', "if (c.mode === 'cash' && c.ante === 'big') no(", "if (false) no(", 'config'],
 ['config.js', "c.stacks.length !== c.seats || ", "", 'config'],
 ['config.js', "kind === 'big-blind' ? l.big :", "", 'config table table-kinds cash'],
 // history and its numbers
 ['history.js', "this.#size + line.length > this.#limits.file", "false", 'history'],
 ['history.js', "let sum = this.#limits.file ", "let sum = 0 ", 'history'],
 ['history.js', "if (sum > this.#limits.folder) await", "if (sum > this.#limits.folder + this.#limits.file) await", 'history'],
 ['history.js', "part.padStart(4, '0')", "part", 'history'],
 ['history.js', "a.again !== b.again ? Number(a.again) - Number(b.again) : ", "", 'history'],
 ['history.js', "Number(a.again) - Number(b.again)", "Number(b.again) - Number(a.again)", 'history'],
 ['history.js', "s !== null && s.source === 'simulator' && s.config?.you !== true", "s !== null && s.config?.you !== true", 'history'],
 ['history.js', "await fs.promises.truncate(file, size).catch(() => {}); ", "", 'history'],
 ['history.js', "entry.text = text + entry.text; ", "", 'history'],
 ['history.js', "this.#timer ??= setTimeout(() => this.flush(), this.againMs).unref()", "", 'history'],
 ['history.js', "if (entry.text.length <= this.#limits.waiting) return", "return", 'history'],
 ['history.js', "s.replaceAll('\"', '\"\"')", "s", 'history'],
 ['history.js', "failed ??= e; continue }", "throw e }", 'history'],
 ['stats.js', "if (raises === 1) f.add('threeOpp')", "if (raises >= 1) f.add('threeOpp')", 'history'],
]

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'emw-faults-'))
/** A copy of the core and its tests in a folder of its own. */
function copyTo(name) {
  const dir = path.join(work, name)
  for (const rel of PARTS) { fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); fs.cpSync(path.join(SRC, rel), path.join(dir, rel), { recursive: true }) }
  return dir
}
/** Runs these tests in a copy. noticed: null when they all pass, or the name of the first test that does not. The limits only end what would go on for ever; on a busy computer one file can need a minute and a half. */
async function run(dir, tests, limit = 400000) {
  const p = spawn(process.execPath, ['--test', '--test-timeout=240000', '--test-concurrency=1', ...tests.split(' ').map((t) => path.join(dir, 'tests/core', t + '.test.js'))], { env: { ...process.env, EMW_INPUTS: '' }, stdio: ['ignore', 'pipe', 'ignore'] })
  let said = ''; p.stdout.on('data', (d) => { said += d })
  const end = setTimeout(() => p.kill('SIGKILL'), limit), code = await new Promise((r) => p.on('close', (c, signal) => r(signal || c)))
  clearTimeout(end); fs.rmSync(dir, { recursive: true, force: true })
  return code === 0 ? null : (/^not ok \d+ - (.*)/m.exec(said) || [null, 'the test run ended with ' + code])[1]
}
async function one([file, a, b, tests], i) {
  const dir = copyTo('f' + i), target = path.join(dir, 'app/service', file), text = fs.readFileSync(target, 'utf8'), result = { number: i, file, rule: a.trim(), brokenTo: b.trim() }
  if (text.split(a).length !== 2) return { ...result, outcome: 'the original text was not found exactly once' }
  fs.writeFileSync(target, text.replace(a, () => b))
  const by = await run(dir, tests); return { ...result, outcome: by ? 'noticed' : 'NOT NOTICED', by }
}
;(async () => {
  // Without a fault every test has to pass in such a copy. Otherwise "noticed" would mean nothing.
  const list = FAULTS.map((f, i) => [f, i]).filter(([, i]) => !only || only.split(',').map(Number).includes(i)), results = []
  const wrong = await run(copyTo('control'), [...new Set(list.flatMap(([f]) => f[3].split(' ')))].join(' '), 1800000)   // all test files that are used, one after the other
  if (wrong) { console.log('Even without a fault a test does not pass: ' + wrong); fs.rmSync(work, { recursive: true, force: true }); process.exitCode = 2; return }
  await Promise.all(Array.from({ length: parallel }, async () => { while (list.length) { const [f, i] = list.shift(), r = await one(f, i); results.push(r); console.log(r.outcome.padEnd(12), String(i).padStart(3), r.file.padEnd(12), r.rule.slice(0, 80).replace(/\n/g, ' '), '|', r.by || '') } }))
  fs.rmSync(work, { recursive: true, force: true }); results.sort((x, y) => x.number - y.number)
  const noticed = results.filter((r) => r.outcome === 'noticed').length; console.log(noticed + ' of ' + results.length + ' deliberate faults were noticed')
  if (out) fs.writeFileSync(out, JSON.stringify({ test: 'deliberate faults in the core', noticed, of: results.length, results }, null, 1) + '\n')
  process.exitCode = noticed === results.length ? 0 : 1
})()
