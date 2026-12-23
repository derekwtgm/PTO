'use strict'
// Breaks one rule of the core at a time, in a copy, and shows whether a test notices. A test set that lets a broken rule
// pass is not good enough.   node tests/system/faults.js [--only 3,7] [--parallel 2] [--out result.json]
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawn } = require('node:child_process')
const SRC = path.resolve(__dirname, '../..'), option = (name, otherwise) => { const i = process.argv.indexOf('--' + name); return i < 0 ? otherwise : process.argv[i + 1] }
const only = option('only', null), parallel = Number(option('parallel', 2)), out = option('out', null)
const FILES = ['errors', 'decision', 'solver', 'table', 'session', 'history', 'stats'], PARTS = ['app/engine', 'app/ui/kit.js', 'tests/core', 'tools/inputs.json', ...FILES.map((f) => 'app/service/' + f + '.js')]

// [file, original text, broken text, tests that should notice]
const FAULTS = [
 ['table.js', "if (!this.#issued.has(ticket)) no(", "if (false) no(", 'table'],
 ['table.js', "if (this.#spent.has(ticket)) no(", "if (false) no(", 'table'],
 ['table.js', "if (ticket !== this.#open) no(", "if (false) no(", 'table'],
 ['table.js', "if (!(now <= ticket.expires)) no(", "if (false) no(", 'table'],
 ['table.js', "if (t.actor !== ticket.seat) no(", "if (false) no(", 'table'],
 ['table.js', "this.handNo !== ticket.hand || ", "", 'table'],
 ['table.js', "t.revision !== ticket.revision || ", "", 'table'],
 ['table.js', " || wire(ticket.id, view, this.prizes) !== ticket.wire) no('stale'", ") no('stale'", 'table'],
 ['table.js', "note.message !== said || ", "", 'table'],
 ['table.js', "if (pot !== before.pot + d.paid) throw", "if (false) throw", 'table'],
 ['table.js', "|| t.actions !== before.actions + 1", "", 'table'],
 ['table.js', "    this.#confirm(d, seat, view, before)\n", "", 'table'],
 ['table.js', "expires: turnStarted + LIMIT_MS", "expires: turnStarted + 2 * LIMIT_MS", 'table'],
 ['table.js', "if (top > second && !t.players[who].folded && got[who] >= top - second) got[who] -= top - second", "", 'table'],
 ['table.js', "(this.#counted ? this.#counted[k] : 0)", "0", 'table'],
 ['table.js', "before[i] - p.stack + this.t.awards[i]", "0", 'table'],
 ['decision.js', "(chips / bb >= 999.95 ? WHOLE : TENTHS).format(chips / bb)", "(chips / bb).toFixed(1)", 'table'],
 ['decision.js', "d.street !== 'preflop' && (d.choices", "(d.choices", 'table'],
 ['decision.js', ".some((x) => x.type === 'check')", ".some((x) => x.type === 'call')", 'table history'],
 ['decision.js', "if (reply.build !== build)", "if (false)", 'decision'],
 ['decision.js', "if (reply.id !== id)", "if (false)", 'decision session'],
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
 ['session.js', "    if (abort.signal.aborted || run.over || !this.playing || t.held) return\n", "", 'session'],
 ['session.js', "for (const t of this.#run.tables) { t.game.discard(); t.abort?.abort(); t.abort = null }", "", 'session'],
 ['session.js', "if (t.failures <= RETRIES)", "if (t.failures <= RETRIES + 1)", 'session'],
 ['session.js', "if (this.playing && run.tables.every((x) => x.held)) return", "if (false) return", 'session'],
 ['session.js', "    this.#solver.killAll()\n", "", 'session'],
 ['session.js', "if (this.#state === 'emergency') throw new UserError('emergency'", "if (false) throw new UserError('emergency'", 'session'],
 ['session.js', "if (this.#state === 'checking') return this.pause('check-failed'", "if (false) return this.pause('check-failed'", 'session'],
 ['session.js', "if (code === 'missing' || code === 'blocked' || code === 'not-ready') return", "if (false) return", 'session'],
 ['session.js', "t.stats.hands >= 1 || (run.step > 0 && t.stats.decisions >= 2)", "t.stats.decisions >= 2", 'session'],
 ['session.js', "if (!run.tables.every((t) => t.step !== run.step || this.#stepDone(run, t))) return", "", 'session'],
 ['session.js', "t.renew ||= renew", "t.renew ||= false", 'session'],
 ['session.js', "for (const t of run.tables) if (t.held) this.#unhold(t)", "", 'session'],
 ['session.js', "seed: run.seed })", "seed: run.seed + config.tables })", 'session-tables'],
 ['table.js', "(seed ^ Math.imul(table, 0x9e3779b9)", "(seed", 'table'],
 ['session.js', "else if (run.since !== null) { run.playedMs += now - run.since; run.since = null }", "", 'session'],
 ['session.js', "paused && ready && this.#reason.code.startsWith('solver-') ? READY_AGAIN : this.#reason", "this.#reason", 'session'],
 ['session.js', "Math.ceil(this.count * share)", "Math.ceil(Math.min(this.count, 2000) * share)", 'session'],
 ['session.js', "startsWith('solver-') ?", "length ?", 'session'],
 ['solver.js', "if (!job.child || job.reaper || ", "if (!job.child || ", 'solver'],
 ['solver.js', "if (!job.test) job.fail", "job.fail", 'solver'],
 ['solver.js', "job.child.kill('SIGKILL')", "job.child.kill()", 'solver'],
 ['solver.js', "this.#active.size < this.slots", "true", 'solver'],
 ['solver.js', "if (out.length > MAX_REPLY) job.fail", "if (false) job.fail", 'solver'],
 ['solver.js', "Math.abs(tie.reply.continueEV - 40) < 1e-9", "true", 'solver'],
 ['solver.js', "!== this.sha256", "=== 'x'", 'solver'],
 ['solver.js', "else if (code !== 0) job.fail", "else if (false) job.fail", 'solver'],
 ['history.js', "NAME.test(name)", "name.length > 0", 'history'],
 ['history.js', "this.#size + line.length > this.#limits.file", "false", 'history'],
 ['history.js', "let sum = this.#limits.file ", "let sum = 0 ", 'history'],
 ['history.js', "if (sum > this.#limits.folder) await", "if (sum > this.#limits.folder + this.#limits.file) await", 'history'],
 ['history.js', "part.padStart(4, '0')", "part", 'history'],
 ['history.js', "await fs.promises.truncate(file, size).catch(() => {}); ", "", 'history'],
 ['history.js', "entry.text = text + entry.text; ", "", 'history'],
 ['history.js', "this.#timer ??= setTimeout(() => this.flush(), this.againMs).unref()", "", 'history'],
 ['history.js', "if (entry.text.length <= this.#limits.waiting) return", "return", 'history'],
 ['history.js', "s.replaceAll('\"', '\"\"')", "s", 'history'],
 ['stats.js', "if (raises === 1) f.add('threeOpp')", "if (raises >= 1) f.add('threeOpp')", 'history'],
 ['table.js', "this.actions = []; this.#last.fill(null)", "this.actions = []", 'table'],
 ['table.js', "if (!r.audit.ok) throw new SyncError(", "if (false) throw new SyncError(", 'table'],
 ['table.js', "const HANDS_PER_LEVEL = 8", "const HANDS_PER_LEVEL = 9", 'table'],
 ['table.js', "pot: playing ? t.pot() :", "pot: playing ? t.pot() + t.blinds.sb :", 'table'],
 ['decision.js', "close: reply.extended === true", "close: false", 'table'],
 ['session.js', "for (const t of this.#run.tables) if (t.sleep) this.#rouse(t)", "", 'session'],
 ['history.js', "failed ??= e; continue }", "throw e }", 'history'],
]

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'emw-faults-'))
/** A copy of the core and its tests in a folder of its own. */
function copyTo(name) {
  const dir = path.join(work, name)
  for (const rel of PARTS) { fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); fs.cpSync(path.join(SRC, rel), path.join(dir, rel), { recursive: true }) }
  return dir
}
/** Runs these tests in a copy. noticed: null when they all pass, or the name of the first test that does not. */
async function run(dir, tests) {
  const p = spawn(process.execPath, ['--test', '--test-timeout=60000', '--test-concurrency=1', ...tests.split(' ').map((t) => path.join(dir, 'tests/core', t + '.test.js'))], { env: { ...process.env, EMW_INPUTS: '' }, stdio: ['ignore', 'pipe', 'ignore'] })
  let said = ''; p.stdout.on('data', (d) => { said += d })
  const end = setTimeout(() => p.kill('SIGKILL'), 120000), code = await new Promise((r) => p.on('close', (c, signal) => r(signal || c)))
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
  const wrong = await run(copyTo('control'), [...new Set(FAULTS.flatMap((f) => f[3].split(' ')))].join(' '))
  if (wrong) { console.log('Even without a fault a test does not pass: ' + wrong); fs.rmSync(work, { recursive: true, force: true }); process.exitCode = 2; return }
  const list = FAULTS.map((f, i) => [f, i]).filter(([, i]) => !only || only.split(',').map(Number).includes(i)), results = []
  await Promise.all(Array.from({ length: parallel }, async () => { while (list.length) { const [f, i] = list.shift(), r = await one(f, i); results.push(r); console.log(r.outcome.padEnd(12), String(i).padStart(3), r.file.padEnd(12), r.rule.slice(0, 80).replace(/\n/g, ' '), '|', r.by || '') } }))
  fs.rmSync(work, { recursive: true, force: true }); results.sort((x, y) => x.number - y.number)
  const noticed = results.filter((r) => r.outcome === 'noticed').length; console.log(noticed + ' of ' + results.length + ' deliberate faults were noticed')
  if (out) fs.writeFileSync(out, JSON.stringify({ test: 'deliberate faults in the core', noticed, of: results.length, results }, null, 1) + '\n')
  process.exitCode = noticed === results.length ? 0 : 1
})()
