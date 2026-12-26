'use strict'
// The long part of the test of four hours: what it counts and how it judges, with stand-ins for the tables that do what they are told. With real
// tables it runs in checks.test.js; at the end the real service is interrupted in every way that a user can bring about.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { EventEmitter } = require('node:events')
const { SERVICE, folder, programFolder, Service, until, wait, processes } = require('./helpers.js'), { Endurance, endure, GAMES, TRIED } = require(path.join(SERVICE, 'endurance.js')), { validateConfig, defaults } = require(path.join(SERVICE, 'config.js')), { UserError } = require(path.join(SERVICE, 'errors.js'))

const SENTENCE = /^[A-Z0-9"].*\.$/, HOUR = 3600000
const fresh = (more = {}) => new Endurance({ startedAt: 1000, tables: 3, wanted: 4 * HOUR, rows: [], answer: { ok: true }, made: { build: 'a' }, ...more })
/** One decision and its action in a hand. */
const turn = (id, table, hand, seat = 0, more = {}) => ({ id, table, hand, seat, street: 'preflop', type: 'call', amount: 100, paid: 100, ms: 200, ...more })
/** A whole hand with one decision. */
const whole = (r, d) => { r.add(d); r.hand({ table: d.table, hand: d.hand, actions: [d] }) }

test('every kind of game can be played, and together they are what the test promises', () => {
  const all = GAMES.map((g) => validateConfig({ ...defaults, ...g.config, tables: 10, speed: 'max' }))
  assert.deepEqual([...new Set(all.map((c) => c.mode))].sort(), ['cash', 'practice', 'tournament']); assert.ok(new Set(all.map((c) => c.seats)).size >= 5); assert.ok(new Set(all.map((c) => c.stackBB)).size >= 6)
  assert.deepEqual([...new Set(all.map((c) => c.ante))].sort(), ['big', 'each', 'none']); assert.ok(all.some((c) => c.straddle) && all.some((c) => c.rake) && all.some((c) => c.blinds === 'turbo') && all.some((c) => c.stacks && Math.max(...c.stacks) === 300 && Math.min(...c.stacks) === 5))
  // which one is played follows from the time alone, so a test that was interrupted goes on with the right one
  const m = fresh({ wanted: 100 }), at = (played) => { m.played = played; const { index, n, from, until } = m.at(12); return [index, n, from, until] }
  assert.deepEqual([0, 11.9, 12, 95, 97].map(at), [[0, 0, 0, 12], [0, 0, 0, 12], [1, 1, 12, 24], [7, 7, 84, 96], [0, 8, 96, 100]])
})

test('the times: median, average, 95 and 99 of 100 and the longest one', () => {
  const m = fresh(), r = m.recorder(3, 0), times = Array.from({ length: 2000 }, (_, i) => (i * 7919 % 14990) / 10 + 0.3)
  times.forEach((ms, i) => r.add(turn(i, 1, i, 0, { ms }))); times.sort((a, b) => a - b)
  const { median, average, p95, p99, max, decisions, wrong } = m.result(), at = (share) => Math.round(times[Math.ceil(times.length * share) - 1])
  assert.deepEqual([median, p95, p99, max, decisions], [at(0.5), at(0.95), at(0.99), Math.round(times.at(-1) * 10) / 10, 2000]); assert.ok(Math.abs(average - times.reduce((a, b) => a + b) / 2000) <= 0.05); assert.equal(wrong.old, 0)
  const few = fresh(), f = few.recorder(3, 0); [100, 200, 300].forEach((ms, i) => f.add(turn(i, 1, i, 0, { ms }))); assert.deepEqual([0.3, 0.5, 0.95, 0.99, 1].map((x) => few.within(x)), [100, 200, 300, 300, 300], 'at least this share, never less')
  const empty = fresh().result(); assert.deepEqual([empty.median, empty.average, empty.p99, empty.max, empty.inTimePercent, empty.processor, empty.memoryOfProgram], new Array(7).fill(null)); assert.equal(empty.ok, false); assert.deepEqual(empty.trouble, ['No action was played.'])
})

test('the times are those of whole decisions, with all their tries: a late answer is in the longest one, in the average and in the share that was in time', () => {
  const m = fresh(), r = m.recorder(3, 0), late = (table, n = 1) => { for (let i = 0; i < n; i++) r.event({ code: 'late:late', table }) }; let id = 0
  const play = (table, ms, tries = 1) => whole(r, turn(++id, table, id, 0, { ms, tries, lastMs: ms % 1500 }))
  for (let i = 0; i < 95; i++) play(1, 100); late(2, 2); play(2, 3340, 3); play(1, 1600, 2); play(1, 1500.4); for (let i = 0; i < 2; i++) play(1, 200)
  late(3, 100); play(3, 154900, 101)      // this table was on hold in between, again and again
  const x = m.result(); assert.deepEqual([x.decisions, x.median, x.p95, x.p99, x.max, x.over, x.late, x.never], [101, 100, 200, 3340, 154900, 3, 102, 0]); assert.equal(x.average, Math.round((95 * 100 + 3340 + 1600 + 1500.4 + 400 + 154900) / 101 * 10) / 10); assert.equal(x.games.length, 0); assert.deepEqual([m.games[0].over, m.games[0].late, m.wrong.old], [3, 102, 0])
  assert.equal(x.inTimePercent, 97.029, '98 of 101 decisions; the 102 answers that were thrown away have their own number'); assert.match(x.trouble.join(' '), /^Only 97\.029 % of the decisions were made within 1\.5 seconds\. The aim is 99\.9 %\.$/)
  // a decision that was never made was not in time either: the game was ended, or the table began a new hand
  late(1, 2); late(2); r.event({ code: 'refused:crash', table: 3 }); r.end({}); assert.equal(m.never, 2); assert.equal(m.result().inTimePercent, 95.145); r.end({}); assert.equal(m.never, 2, 'each of them once')
  late(1, 2); r.event({ code: 'held:too-slow', table: 1 }); assert.equal(m.never, 2, 'the table goes on with the same decision'); r.event({ code: 'held:sync', table: 1 }); assert.equal(m.never, 3); play(1, 100); r.end({}); assert.equal(m.never, 3)
})

test('actions that are not right are counted, each kind for itself, and good ones never', () => {
  const played = (...work) => { const m = fresh(), r = m.recorder(3, 0); for (const [kind, x] of work) r[kind](x); return m.wrong }, none = { twice: 0, old: 0, table: 0, rules: 0 }, hand = (table, n, ...actions) => ['hand', { table, hand: n, actions }]
  const a = turn(1, 1, 5), b = turn(2, 1, 5, 1, { type: 'fold', amount: 0, paid: 0 }), c = turn(3, 1, 6), d = turn(4, 2, 9)
  assert.deepEqual(played(['add', a], ['add', d], ['add', b], hand(1, 5, a, b), hand(1, 6), ['add', turn(5, 1, 7)], hand(1, 7, turn(5, 1, 7)), hand(2, 9, d)), none, 'also a hand without any action')
  assert.deepEqual(played(['add', a], ['add', a], ['add', b], hand(1, 5, a, b)), { ...none, twice: 1 }, 'the same decision again')
  assert.equal(played(['add', a], hand(1, 5, a), ['add', { ...a, hand: 6 }], hand(1, 6, a)).twice, 1, 'the same decision for the next hand as well'); assert.equal(played(['add', a], ['add', { ...a, table: 2 }]).twice, 1, 'and at another table')
  assert.deepEqual(played(['add', a], ['add', b], ['add', { ...b, id: 9 }], hand(1, 5, a, b)), { ...none, twice: 1 }, 'one decision more than actions')
  assert.deepEqual(played(['add', a], hand(1, 5, a), ['add', turn(8, 1, 5)], ['add', c], hand(1, 6, c)), { ...none, old: 1 }, 'after the hand was over'); assert.deepEqual(played(['add', { ...a, ms: 1500.4 }], hand(1, 5, a)), { ...none, old: 1 }, 'after the time limit')
  assert.deepEqual(played(['add', a], ['add', c], hand(1, 5, a)), { ...none, table: 1 }, 'for a hand that is not played yet'); assert.deepEqual(played(['add', { ...a, table: 7 }]), { ...none, table: 1 }, 'a table that does not exist'); assert.deepEqual(played(['add', a], hand(1, 6, a)), { ...none, table: 1 })
  for (const other of [{ seat: 3 }, { type: 'raise' }, { amount: 101 }, { paid: 99 }, { street: 'flop' }]) assert.deepEqual(played(['add', a], hand(1, 5, { ...a, ...other })), { ...none, rules: 1 }, JSON.stringify(other)); assert.deepEqual(played(['add', a], hand(1, 5, a, b)), { ...none, rules: 1 }, 'an action without a decision')
  // the program itself did not agree with a table: it begins a new hand there, and what was left of the old one is no fault of its own
  for (const why of ['sync', 'internal']) assert.deepEqual(played(['add', a], ['event', { code: 'held:' + why, table: 1 }], ['add', c], hand(1, 6, c)), { ...none, rules: 1 }, why)
  const m = fresh(), r = m.recorder(3, 4); for (const code of ['late:late', 'late:expired', 'refused:crash', 'held:too-slow', 'tournament', 'tournament', 'unread:late', 'chips', 'paused:check-failed', 'released', 'checked']) r.event({ code, table: 1 })
  assert.deepEqual([m.late, m.refused, m.retries, m.tournaments, m.games[4].late, m.wrong.rules], [2, 1, 2, 2, 2, 0])
})

test('what decides: everything but one thing is in order, and that one is told', () => {
  const good = () => { const m = fresh({ tables: 10, played: 4 * HOUR, wanted: 4 * HOUR }), r = m.recorder(10, 0); for (let i = 0; i < 10000; i++) { const d = turn(i, 1, i); r.add(d); r.hand({ table: 1, hand: i, actions: [d] }) } m.minutes = Array.from({ length: 240 }, (_, i) => [1, 50, 90, 40, null, null, 100 + i / 10]); return m }
  const best = good().result(); assert.deepEqual([best.ok, best.complete, best.trouble, best.inTimePercent], [true, true, [], 100]); assert.deepEqual(best.processor, { average: 50, highest: 90 }); assert.equal(best.graphicsCard, null); assert.equal(best.memoryOfProgram.ok, true)
  const slow = (m, n) => { m.times.set(200, m.times.get(200) - n); m.times.set(1700, n) }      // so many of the decisions took longer than the limit
  const cases = [[(m) => { m.ended = 1 }, /ended without warning 1 time\./], [(m) => { m.stoodStill = 2 }, /stood still 2 times/], [(m) => { m.gone = 1 }, /solver could not be used/], [(m) => { m.wrong.twice = 1 }, /1 action carried out twice/], [(m) => { m.wrong.table = 2 }, /2 actions at a wrong table/], [(m) => { m.wrong.old = 1 }, /older hand/],
    [(m) => { m.wrong.rules = 1 }, /check of the rules/], [(m) => { m.held = 3 }, /on hold 3 times/], [(m) => { m.tried.save.not = 1 }, /did not go on as it should 1 time/], [(m) => slow(m, 11), /Only 99\.89 % of the decisions were made within 1\.5 seconds\. The aim is 99\.9 %/], [(m) => { m.never = 11 }, /Only 99\.89 % of the decisions were made within/], [(m) => { m.minutes.forEach((x, i) => { x[6] = 100 + i }) }, /memory of the program grew from 140 to 300 MB/]]
  for (const [change, says] of cases) { const m = good(); change(m); const { ok, trouble } = m.result(); assert.equal(ok, false, String(says)); assert.equal(trouble.length, 1); assert.match(trouble[0], says); assert.match(trouble[0], SENTENCE) }
  const m = good(); slow(m, 10); assert.deepEqual([m.result().ok, m.result().inTimePercent], [true, 99.9], 'ten of ten thousand are allowed')
})

test('memory: only half an hour without a break says something, and the longest such time is taken', () => {
  const m = fresh(), add = (life, list) => list.forEach((mb) => m.minutes.push([life, 1, 1, 1, null, null, mb])); assert.equal(m.memory(), null)
  add(1, new Array(29).fill(0).map((_, i) => 100 + 20 * i)); assert.deepEqual([m.memory().minutes, m.memory().ok], [29, null]); add(1, [700]); assert.equal(m.memory().ok, false)
  add(2, [...new Array(20).fill(100), ...new Array(20).fill(189)]); assert.deepEqual(m.memory(), { minutes: 40, firstThirdMB: 100, lastThirdMB: 189, allowedMB: 189, highestMB: 189, ok: true }, 'a quarter and 64 MB more are allowed'); m.minutes.at(-1)[6] = 190; assert.equal(m.memory().ok, false)
  const samples = fresh(); samples.minute([]); samples.minute([{ cpu: 10, memory: 30, gpu: null, appMB: 80 }, { cpu: 25, memory: 31, gpu: null, appMB: 95 }]); samples.minute([{ cpu: null, memory: 30, gpu: 7, appMB: 90 }]); assert.deepEqual(samples.minutes, [[0, 18, 25, 31, null, null, 95], [0, null, null, 30, 7, 7, 90]])
})

test('the file: everything comes back, also after an end without warning, and nothing that is damaged is believed', async () => {
  const dir = folder('endurance'), file = path.join(dir, 'x.json'), m = fresh({ rows: [{ tables: 1, ok: true }] }), r = m.recorder(3, 2); m.goOn(); for (let i = 0; i < 500; i++) r.add(turn(i, 1, i, 0, { ms: i * 3 })); r.event({ code: 'late:late', table: 1 }); m.note('A note.'); m.minute([{ cpu: 10, memory: 30, gpu: 3, appMB: 80 }]); m.played = 1234567
  assert.equal(Endurance.read(file), null); assert.throws(() => Endurance.read(dir), 'what is there but cannot be opened is not missing'); await m.save(file); assert.deepEqual(fs.readdirSync(dir), ['x.json'])
  const cut = Endurance.read(file), { stopped } = cut; assert.deepEqual([cut.ended, stopped.at, stopped.why], [1, cut.savedAt, 'The program or the PC ended without warning.']); cut.ended = 0; assert.deepEqual(cut.result(), m.result()); assert.equal(Endurance.read(file).ended, 1, 'reading it twice counts once')
  cut.goOn(); assert.deepEqual([cut.life, cut.stopped, cut.breaks.length, cut.breaks[0].why], [2, null, 1, stopped.why]); assert.ok(cut.breaks[0].ms >= 0)
  m.stop('You cancelled the test.'); await m.save(file); const kept = Endurance.read(file); assert.deepEqual([kept.ended, kept.stopped.why], [0, 'You cancelled the test.']); kept.goOn(); assert.equal(kept.breaks[0].why, 'You cancelled the test.')
  const text = fs.readFileSync(file, 'utf8'), other = (change) => { const x = JSON.parse(text); change(x.test, x); fs.writeFileSync(file, JSON.stringify(x)); return Endurance.read(file) }
  assert.ok(other(() => {})); for (const change of [(t, x) => { x.version = 3 }, (t, x) => { x.format = 'x' }, (t) => { t.played = '5' }, (t) => { t.wrong.old = null }, (t, x) => { x.version = 1; t.times = [[1501, 1]] }, (t) => { t.times = [[5]] }, (t) => { t.never = null }, (t) => { t.games[0].over = '1' }, (t) => { t.older = { decisions: 5 } }, (t) => { t.times = null }, (t) => { t.games.pop() }, (t) => { delete t.tried.save }, (t) => { delete t.made }, (t) => { t.rows = {} }]) assert.equal(other(change), null, String(change))
  for (const n of [0, 1, 100, text.length - 1]) { fs.writeFileSync(file, text.slice(0, n)); assert.equal(Endurance.read(file), null) }
})

test('a file of version 1, from a program that wrote down only the last try of each decision: it comes back, and nothing is claimed that it does not say', async () => {
  const file = path.join(folder('older'), 'x.json'), m = fresh({ played: 2 * HOUR }), r = m.recorder(3, 2); for (let i = 0; i < 996; i++) whole(r, turn(i, 1, i, 0, { ms: 100 + i % 1000 })); for (let i = 0; i < 4; i++) r.event({ code: 'late:late', table: 1 }); m.games[2].ms = 2 * HOUR; m.stop('You cancelled the test.')
  const x = JSON.parse(m.text()); assert.equal(x.version, 2); x.version = 1; delete x.test.never; delete x.test.older; for (const g of x.test.games) delete g.over; fs.writeFileSync(file, JSON.stringify(x))
  const old = Endurance.read(file), a = old.result(), b = m.result(); assert.deepEqual([a.decisions, a.median, a.average, a.p95, a.p99, a.max, a.late, a.hands], [b.decisions, b.median, b.average, b.p95, b.p99, b.max, 4, b.hands], 'everything that was measured is there')
  assert.deepEqual([a.over, a.lastTryOnly, a.games[0].over, b.over, 'lastTryOnly' in b], [null, 996, null, 0, false]); assert.equal(a.inTimePercent, 99.6, 'as it was told then: 996 of 1,000 answers'); assert.deepEqual(a.trouble, ['Only 99.6 % of the answers came within 1.5 seconds. The aim is 99.9 %.'])
  // it goes on, is saved and opened again: that a part is from the older program stays known
  old.goOn(); whole(old.recorder(3, 2), turn(5000, 1, 1, 0, { ms: 3300, tries: 3, lastMs: 300 })); old.stop('You cancelled the test.'); await old.save(file); const c = Endurance.read(file).result(); assert.deepEqual([c.decisions, c.over, c.lastTryOnly, c.max, c.inTimePercent], [997, null, 996, 3300, 99.5])
})

// ---- playing

/** Tables that play whenever somebody looks at them. rules: what they do wrong, changed by the test while they play. */
function standIns(rules = {}) {
  const all = []; let ids = 0
  class Tables {
    state = 'idle'; tables = []; totals = { hands: 0, decisions: 0, late: 0, refused: 0 }; done = []
    constructor({ history }) { this.h = history; all.push(this) }
    get playing() { return this.state === 'running' }
    must(right) { if (!right) throw new UserError('wrong', 'This cannot be done now.') }
    start(config, saved) { if (rules.start) throw rules.start; this.config = validateConfig(config); this.from = saved; this.state = 'running'; this.tables = Array.from({ length: config.tables }, (_, i) => ({ id: i + 1, held: null, stats: { decisions: 0 }, hand: 0 })) }
    act(t) { const d = turn(++ids, t.id, ++t.hand); t.stats.decisions++; this.totals.decisions++; this.totals.hands++; this.h.add(d); this.h.hand({ table: t.id, hand: t.hand, actions: [d] }) }
    view() { for (const t of this.tables) if ((this.state === 'running' && !t.held && !rules.still) || (rules.deaf && this.state !== 'stopped' && this.done.length)) this.act(t); rules.look?.(this); return { session: { state: this.state, reason: this.reason, totals: { ...this.totals }, can: { stop: ['running', 'paused'].includes(this.state) } }, tables: structuredClone(this.tables) } }
    say(kind) { this.done.push(kind); rules.did?.(kind) }
    pause(code) { this.must(this.state === 'running'); this.state = 'paused'; this.reason = { code: code || 'user' }; if (!code) this.say('pause') } resume() { this.must(this.state === 'paused'); this.state = 'running'; this.reason = null; for (const t of this.tables) t.held = null; this.say('resume') }
    hold(id, code) { this.must(this.state === 'running' && !this.tables[id - 1].held); this.tables[id - 1].held = { code: code || 'user' }; if (code) this.h.event({ code: 'held:' + code, table: id }); this.say('hold ' + id) } release(id) { this.must(this.tables[id - 1].held); this.tables[id - 1].held = null; this.say('release ' + id) }
    stop() { this.must(['running', 'paused'].includes(this.state)); this.state = 'stopped'; this.say('stop') } emergency() { this.state = 'emergency'; this.say('emergency') } reset() { this.must(this.state === 'emergency'); this.state = 'idle'; this.say('reset') }
    saved() { return this.config.mode === 'practice' || !this.totals.hands ? null : { config: { ...this.config }, hands: this.totals.hands } }
  }
  return { Tables, all, rules }
}

/** Plays a test of so many milliseconds. during(m, tables) is asked again and again and may change the rules. */
async function plays({ rules = {}, more = {}, step = {}, during = () => {}, status = { status: 'ready', busy: 0 }, again = async () => true } = {}) {
  const { Tables, all } = standIns(rules), m = fresh({ wanted: 2400, ...more }), monitor = new EventEmitter(), stop = new AbortController(), shown = [], saves = [], beat = setInterval(() => { monitor.emit('sample', { cpu: 40, memory: 30, gpu: null, appMB: 80 }); during(m, all, stop) }, 50)
  m.goOn()
  try {
    const code = await endure(m, { gameMs: 800, saveMs: 300, stillMs: 1500, ...step }, { Session: Tables, solver: { status: () => status }, again, monitor, defaults, seed: 7, signal: stop.signal, why: (table, c) => (table ? 'Table ' + table.id + ': ' + c + '.' : c + '.'), show: (s, game) => shown.push([s, game.name]), save: () => saves.push(m.played) })
    assert.equal(monitor.listenerCount('sample'), 0); assert.ok(all.every((s) => !['running', 'paused'].includes(s.state)), 'nothing plays any more')
    return { m, code, all, shown, saves, r: m.result() }
  } finally { clearInterval(beat) }
}

test('a test in which everything goes well: every kind of game, everything tried in each of them, saved again and again', async () => {
  const k = os.loadavg()[0] > 2 * os.availableParallelism() ? 2 : 1, { m, code, all, shown, saves, r } = await plays({ more: { wanted: 6500 * k }, step: { gameMs: 800 * k } }); assert.equal(code, null); assert.deepEqual(r.trouble, []); assert.equal(r.complete, true); assert.ok(m.played >= 6500 * k && m.played < 7500 * k)      // a crowded computer needs more time for the same
  assert.deepEqual([...new Set(shown.map((x) => x[1]))], GAMES.map((g) => g.name)); assert.deepEqual(r.games.map((g) => g.name), GAMES.map((g) => g.name)); assert.ok(m.games.every((g) => g.ms > 500 && g.decisions > 0 && g.hands > 0)); assert.ok(Math.abs(m.games.reduce((n, g) => n + g.ms, 0) - m.played) < 1)
  // the last kind has another time of its own when the test ends: 6,500 are 8 times 800 and 100 more
  for (const [k, x] of Object.entries(m.tried)) assert.deepEqual([k, x], [k, { well: 8, not: 0 }]); assert.deepEqual(r.tried.map((x) => x.what), Object.values(TRIED))
  assert.equal(r.hands, all.reduce((n, s) => n + s.totals.hands, 0)); assert.equal(r.decisions, all.reduce((n, s) => n + s.totals.decisions, 0)); assert.ok(saves.length >= 10); assert.ok(m.minutes.length >= saves.length); assert.deepEqual(m.minutes[0], [1, 40, 40, 30, null, null, 80])
  // a tournament and a cash game go on with what was saved, practice hands begin anew; new games have other cards
  const again = all.filter((s) => s.from); assert.equal(again.length, 5 * 2); assert.ok(all.filter((s) => s.config.mode === 'practice').every((s) => !s.from)); const seeds = all.filter((s) => !s.from).map((s) => s.config.seed); assert.equal(new Set(seeds).size, seeds.length); assert.ok(all.every((s) => s.config.tables === 3 && s.config.speed === 'max'))
})

test('tables that play on after a pause, or not again after it, are told', async () => {
  const deaf = await plays({ rules: { deaf: true }, more: { wanted: 900 }, step: { gameMs: 900 } }); assert.ok(deaf.m.tried.pause.not === 1 && deaf.m.tried.pause.well === 0); assert.match(deaf.m.notes[0].text, /^Something was still played: pause and go on\.$/)
  const rules = {}; rules.did = (kind) => { if (kind === 'resume') rules.still = true }; let from = null
  const gone = await plays({ rules, more: { wanted: 900 }, step: { gameMs: 900, stillMs: 600 }, during: () => { if (rules.still) { from ??= performance.now(); if (performance.now() - from > 1200) { rules.still = false; rules.did = null } } } }); assert.deepEqual([gone.m.stoodStill, gone.m.tried.pause.not], [1, 1]); assert.match(gone.m.notes[0].text, /^Nothing was played for \d seconds?\. The tables were started again\.$/); assert.match(gone.r.trouble.join(' '), /stood still 1 time.*did not go on as it should 1 time/)
})

test('while only late answers come nothing stands still, but it is no time in which was played either', async () => {
  const began = performance.now(), { m, r } = await plays({ rules: { still: true, look: (s) => { s.totals.late++ } }, during: (m, all, stop) => { if (performance.now() - began > 3000) stop.abort() } })
  assert.equal(m.stoodStill, 0); assert.ok(m.played < 1300, 'a third of the time after which play has stood still, and one look more: ' + m.played); assert.equal(r.complete, false)
})

test('a table on hold is counted, gets another try after a moment, and one that plays again is told', async () => {
  let done = false
  const { m, all, r } = await plays({ more: { wanted: 2000 }, step: { gameMs: 4000, stillMs: 600 }, during: (_, list) => { const s = list.at(-1); if (!done && s?.state === 'running' && s.totals.decisions > 6) { done = true; s.hold(2, 'too-slow') } } })
  assert.deepEqual([m.held, m.recovered, m.stoodStill], [1, 1, 0]); assert.equal(m.notes[0].text, 'Table 2: too-slow.'); assert.ok(all.some((s) => s.done.includes('release 2'))); assert.deepEqual(r.trouble, ['A table had to be put on hold 1 time.'])
  // all on hold, or not all could be opened: the program pauses by itself, and the test presses Resume
  let twice = 0; const paused = await plays({ more: { wanted: 1500 }, step: { gameMs: 4000 }, during: (_, list) => { const s = list.at(-1); if (twice < 2 && s?.state === 'running' && s.totals.decisions > 6) { twice++; s.pause('check-failed') } } }); assert.equal(paused.code, null); assert.equal(paused.r.complete, true); assert.equal(paused.all.flatMap((s) => s.done).filter((x) => x === 'resume').length >= 2, true)
})

test('a solver that is gone for a moment is counted; one that does not come back ends the test', async () => {
  const status = { status: 'ready', busy: 0 }; let once = false, asked = 0
  const lost = (_, list) => { const s = list.at(-1); if (!once && s?.state === 'running' && s.totals.decisions > 6) { once = true; status.status = 'missing'; s.pause('solver-missing') } }
  const back = await plays({ status, during: lost, more: { wanted: 1200 }, step: { gameMs: 4000, stillMs: 100 }, again: async () => { if (++asked < 3) return false; status.status = 'ready'; return true } }); assert.equal(back.code, null); assert.equal(asked, 3); assert.deepEqual([back.m.gone, back.r.trouble, back.r.complete], [1, ['The solver could not be used for a while 1 time.'], true])
  once = false; status.status = 'ready'; const gone = await plays({ status, during: lost, more: { wanted: 1200 }, step: { gameMs: 4000, stillMs: 50 }, again: async () => false }); assert.equal(gone.code, 'solver-missing'); assert.ok(gone.m.played < 1200)
  status.status = 'blocked'; assert.equal((await plays({ status, step: { stillMs: 20 }, again: async () => false })).code, 'solver-blocked', 'before the first table is opened')
  status.status = 'ready'; assert.equal((await plays({ status, rules: { start: new UserError('solver-starting', 'x') } })).code, 'solver-starting'); await assert.rejects(plays({ rules: { start: new TypeError('inner') } }), /inner/); await assert.rejects(plays({ rules: { start: new UserError('bad-setting', 'x') } }), { code: 'bad-setting' })
})

test('the signal ends it at once, wherever it is; time in which the PC was asleep does not count', async () => {
  for (const at of ['', 'pause', 'hold 1', 'emergency']) { const rules = {}; let stop = null, ended = 0; rules.did = (kind) => { if (kind === at) { ended = performance.now(); stop.abort() } }; const { code, r } = await plays({ rules, during: (m, list, s) => { stop = s; if (!at && m.played > 100 && !ended) { ended = performance.now(); s.abort() } } }); assert.equal(code, null); assert.equal(r.complete, false, at); assert.ok(ended && performance.now() - ended < 400, at) }
  const now = performance.now; let asleep = 0
  try { performance.now = () => now.call(performance) + asleep; const { m, r } = await plays({ more: { wanted: 1500 }, during: (x) => { if (x.played > 500) asleep = HOUR } }); assert.ok(m.played < 2500); assert.deepEqual(m.breaks.map((b) => [Math.round(b.ms / 60000), b.why]), [[60, 'The PC was asleep or did not react.']]); assert.deepEqual(r.trouble, []); assert.equal(m.stoodStill, 0) } finally { performance.now = now }
})

// ---- the real service

test('the service: the dashboard is closed, the program is closed, the program is killed; every time the test goes on, and its report has everything', async () => {
  const app = programFolder(), data = folder('data'), file = path.join(data, 'reports/pc-test-not-finished.json'), start = () => Service.start({ app, data }), saved = () => JSON.parse(fs.readFileSync(file, 'utf8')).test; let s = await start()
  const { app: { build }, solver, check } = await s.state(); assert.equal(check.unfinished, null); const post = async (where, body) => { const r = await s.post('/api/check/' + where, body); return r.status === 200 ? 'done' : r.json.code }
  assert.deepEqual([await post('end'), await post('run', { length: 'hours', goOn: true })], ['no-test', 'no-test'])
  // the short steps before the long one take a minute and a half: here they are done already
  const rows = [1, 2].map((tables) => ({ tables, ok: true, status: 'passed', text: 'Every action was correct and in time.', code: null, seconds: 12, hands: 9, decisions: 90, confirmed: 90, late: 0, refused: 0, retries: 0, held: 0, decisionsPerSecond: 7.5, p50: 100, p95: 200, max: 300, cpu: 10, cpuMax: 20, memory: 10, memoryMax: 20, gpu: null, gpuMax: null, appMB: 80, appMBMax: 80, rulesCheck: null, events: {}, endurance: false }))
  const m = new Endurance({ startedAt: Date.now() - HOUR, tables: 2, wanted: 4 * HOUR, rows: [...rows, ...rows, ...rows], answer: { ok: true, ms: 100, text: 'The solver answers correctly.' }, made: { build, solver: solver.version, solverBuild: solver.build } }); m.life = 1; m.played = HOUR; m.stop('You cancelled the test.')
  s.send({ op: 'quit' }); await s.ended; await m.save(file); s = await start(); assert.deepEqual((await s.state()).check.unfinished, { minutes: 60, of: 240, canGoOn: true, text: 'The test of 4 hours is not finished. Measured so far: 60 minutes. You cancelled the test. It can go on where it stopped.' }); assert.equal((await s.state()).check.state, 'idle', 'the user is asked')
  const plays = async () => { const stream = await s.stream(); assert.equal(await post('run', { length: 'hours', goOn: true }), 'done'); await stream.when('plays', (v) => /^Step 8 of 8: playing 2 tables at full speed \(Practice hands, 5 players, 200 BB\), 3 hours left\.$/.test(v.check.text) && v.performance.latency.count > 5, 30000); return stream }
  assert.equal(await post('run', { length: 'hours' }), 'test-unfinished'); const first = await plays(); assert.equal((await s.state()).check.unfinished, null); assert.equal(await post('end'), 'test-running'); first.close()
  await until('noticed', async () => (await s.state()).check.state === 'cancelled', 15000); let c = (await s.state()).check; assert.equal(c.text, 'The dashboard was closed, so the test was ended. What was measured until then is kept.'); assert.match(c.unfinished.text, /^The test of 4 hours is not finished\. Measured so far: 60 minutes\. The dashboard was closed, so the test was ended\. It can go on where it stopped\.$/)
  await plays(); s.send({ op: 'quit' }); assert.equal((await s.ended).code, 0); assert.equal(saved().stopped.why, 'The program was closed.'); const hands = saved().hands
  s = await start(); await plays(); await until('it is noted that the test goes on', () => saved().stopped === null, 5000); s.child.kill('SIGKILL'); await s.ended; assert.equal(saved().stopped, null)
  s = await start(); c = (await s.state()).check; assert.match(c.unfinished.text, /The program or the PC ended without warning\. It can go on where it stopped\.$/); assert.equal(await post('end'), 'done'); c = (await s.state()).check; assert.deepEqual([c.state, c.unfinished, c.length], ['done', null, 'hours']); assert.equal(fs.existsSync(file), false)
  const { hours } = c.result; assert.deepEqual(hours.interruptions.map((x) => x.why), ['You cancelled the test.', 'The dashboard was closed, so the test was ended.', 'The program was closed.']); assert.equal(hours.unexpectedEnds, 1); assert.ok(hours.hands >= hands && hours.decisions > 10 && hours.minutes >= 60); assert.equal(hours.complete, false); assert.equal(c.result.ok, false)
  const report = await s.get('/api/check/report'); assert.equal(report.status, 200); assert.ok(report.json.readable.join().includes('Then the test was ended before its time') || /had problems/.test(report.json.text), report.json.text); assert.deepEqual(fs.readdirSync(path.join(data, 'reports')), [c.result.file]); assert.equal(fs.readdirSync(path.join(data, 'history')).length, 0, 'the history of the user is not touched')
  // the program was ended by force above, in the middle of play: a question that a solver was answering then is finished by a process that nobody owns any more, which ends by itself
  s.send({ op: 'quit' }); await s.ended; for (let i = 0; i < 150 && processes(path.join(app, 'solver')).length; i++) await wait(100); assert.deepEqual(processes(path.join(app, 'solver')), [])
})
