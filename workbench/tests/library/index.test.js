'use strict'
// The library as a whole: its parts and their addresses, the overview, the small part of the state of the app, faults in one part, the end of the
// program and a new start; and that twenty thousand hands do not make it slow.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { LIBRARY, folder, Luck, hand, until, SENTENCE } = require('./helpers.js'), { play } = require('../core/hands.js'), { createLibrary, LIMITS } = require(path.join(LIBRARY, 'index.js')), { fromHistory } = require(path.join(LIBRARY, 'hands.js'))

const open = (o = {}) => { const log = [], events = [], lib = createLibrary({ dir: folder('library'), log: (t) => log.push(t), ...o }).on('change', () => events.push(lib_.view())), lib_ = lib; return Object.assign(lib, { log, events, hands: lib.parts.hands, ask: (address, x) => lib.routes[address](typeof x === 'string' ? new URLSearchParams(x) : x) }) }
const told = (code) => (e) => e.name === 'UserError' && e.code === code && SENTENCE.test(e.message), some = (o) => ({ ...hand({ play: 'UTG f, HJ r250, CO f, BTN f, SB f, BB c | 7h6c2h | BB x, HJ r400, BB f', hero: 'HJ', cards: { HJ: 'AhKd' }, ...o }), ...o })
/** A file with a part of the library for a test. */
const part = (text) => { const file = path.join(folder('part'), 'part.js'); fs.writeFileSync(file, "'use strict'\n" + text); return file }

test('every address of these parts is there, and what is asked with nothing is answered with a sentence', async () => {
  const lib = open(), OWN = ['GET /api/library', 'POST /api/library/job/cancel', 'GET /api/library/hands', 'GET /api/library/hand', 'POST /api/library/hand/keep', 'POST /api/library/hand/change', 'POST /api/library/hand/delete', 'POST /api/library/import', 'GET /api/library/export', 'GET /api/library/ranges', 'POST /api/library/range/save', 'POST /api/library/range/delete', 'POST /api/library/range/read']
  for (const address of OWN) assert.equal(typeof lib.routes[address], 'function', address)
  for (const address of OWN) for (const x of address.startsWith('GET') ? ['', 'id=x&ids=x&form=x&mark=x,y&tag=,&from=x&to=x&loss=x&limit=x&offset=-1&sort=x&star=x', 'limit=0&from=2024-01-01&to=2024-13-45'] : [{}, { id: null, ids: 5, text: [], name: {}, tags: 'x', session: {}, hand: -1 }, { id: 'nobody', ids: ['nobody'], text: '', name: '' }]) {
    try { const got = await lib.ask(address, x); assert.equal(typeof got, 'object'); JSON.stringify(got) } catch (e) { assert.equal(e.name, 'UserError', address + ' ' + JSON.stringify(x) + ': ' + e.stack); assert.match(e.message, SENTENCE); assert.ok(e.status === undefined || (e.status >= 400 && e.status < 500)) }
  }
})

test('the overview and the state: numbers, tags, marks, limits, and a revision that grows with every change', async () => {
  const lib = open(), { rev, hands, job, last: ended, problem } = lib.view(); assert.deepEqual([hands, job, ended, problem], [0, null, null, null]); assert.deepEqual(lib.ask('GET /api/library').counts, { hands: 0, reviewed: 0, star: 0, kind: {}, origin: {}, calculations: 0, training: 0, ranges: 0 }); assert.deepEqual(lib.ask('GET /api/library').limits, LIMITS)
  const a = lib.hands.put(some({ tags: ['River', 'hard'] })), b = lib.hands.put(some({ seats: 5, play: 'UTG r250, CO f, BTN f, SB f, BB f', hero: 'UTG', cards: { UTG: 'QcQd' }, kind: 'tournament', origin: 'training', tags: ['river'], star: true })); let last = lib.view().rev; assert.ok(last > rev)
  assert.equal(lib.hands.put(some({ tags: ['x'] })), a, 'there already'); assert.equal(lib.view().rev, last, 'nothing has changed')
  for (const f of [() => lib.ask('POST /api/library/hand/change', { id: a, note: 'x' }), () => lib.hands.change(b, { review: { decisions: [{ step: 0, seat: 0, word: 'best', loss: 0 }] } }), () => lib.ask('POST /api/library/range/save', { name: 'x', text: 'AA' })]) { const n = lib.events.length; f(); assert.ok(lib.view().rev > last); last = lib.view().rev; assert.ok(lib.events.length > n && lib.events.at(-1).rev === last) }
  const { counts, tags, marks } = lib.ask('GET /api/library'); assert.deepEqual(counts, { hands: 2, reviewed: 1, star: 1, kind: { cash: 1, tournament: 1 }, origin: { import: 1, training: 1 }, calculations: 0, training: 0, ranges: 1 }); assert.deepEqual(tags, [{ id: 'hard', hands: 1 }, { id: 'river', hands: 2 }], 'written as in the newest hand')
  const mark = (id) => marks.find((m) => m.id === id); assert.deepEqual(mark('position:HJ'), { id: 'position:HJ', name: 'HJ', group: 'Position', hands: 1 }); assert.equal(mark('players:6').hands, 1); assert.ok(marks.every((m) => m.hands > 0 && m.name && m.group && /^[a-z0-9-]+:/.test(m.id))); for (const m of marks) assert.equal(lib.ask('GET /api/library/hands', 'mark=' + m.id).total, m.hands, m.id)
  assert.equal(lib.view().hands, 2); lib.ask('POST /api/library/hand/delete', { ids: [a, b] }); assert.equal(lib.view().hands, 0); assert.ok(lib.view().rev > last); await lib.close()
})

test('long work: one after the other, seen in the state, ended by the user or with everything', async () => {
  const file = part("exports.create = (ctx) => ({ routes: { 'POST /api/library/x': ({ n }) => ({ job: ctx.jobs.add({ what: 'x', text: 'Work ' + n, work: ({ signal, progress }) => new Promise((yes, no) => { progress(0.5, 'half'); signal.addEventListener('abort', () => no(signal.reason)); setTimeout(yes, 60, n) }) }) }) }, halt: () => { ctx.halted = true }, close: () => { ctx.closed = true }, view: () => ({ hands: 'wrong', studying: 1 }), ctx })")
  const more = open({ files: { study: file } }), first = more.ask('POST /api/library/x', { n: 1 }).job, second = more.ask('POST /api/library/x', { n: 2 }).job; await until('the first one begins', () => more.view().job); assert.deepEqual((({ id, what, waiting, progress }) => [id, what, waiting, progress])(more.view().job), [first, 'x', 1, 0.5])
  assert.equal(more.view().studying, 1); assert.equal(more.view().hands, 0, 'a part cannot change what belongs to the others'); assert.deepEqual(more.ask('POST /api/library/job/cancel', { id: first }), { cancelled: true }); assert.deepEqual(more.ask('POST /api/library/job/cancel', { id: 'nobody' }), { cancelled: false }); await until('the second one is finished', () => more.view().last?.id === second); assert.equal(more.view().last.ok, true)
  assert.ok(more.events.some((v) => v.job?.id === first && v.job.progress === 0.5) && more.events.some((v) => v.last?.id === second && !v.job), 'the page is told when a job begins, goes on and ends')
  more.ask('POST /api/library/x', { n: 3 }); more.ask('POST /api/library/x', { n: 4 }); await until('it begins', () => more.view().job); await more.halt(); assert.equal(more.view().job, null); assert.equal(more.parts.study.ctx.halted, true); await more.close(); assert.equal(more.parts.study.ctx.closed, true); assert.throws(() => more.ask('POST /api/library/x', { n: 5 }), told('stopping'))
})

test('a part that is missing or broken does not take the others with it', async () => {
  const lib = open({ files: { ranges: part('throw new Error("broken")'), study: path.join(folder('none'), 'nothing.js'), training: part('exports.create = () => { throw new Error("no") }') } }); assert.equal(typeof lib.routes['GET /api/library/hands'], 'function'); assert.equal(lib.routes['GET /api/library/ranges'], undefined); assert.match(lib.view().problem, /cannot be used.*log/); assert.match(lib.view().problem, SENTENCE)
  assert.ok(lib.log.some((x) => x.includes('broken')) && lib.log.some((x) => /no part "study"/.test(x))); assert.ok(lib.hands.put(some({}))); assert.equal(lib.ask('GET /api/library').counts.hands, 1); assert.throws(() => open({ files: { study: part("exports.create = () => ({ routes: { 'GET /api/library/hands': () => ({}) } })") } }), /Two parts/)
  // the parts that come later have everything they need from the earlier ones
  const x = open({ solver: 1, history: 2, session: 3, files: { study: part('exports.create = (ctx) => ({ routes: {}, ctx })') } }), { ctx } = x.parts.study; assert.deepEqual([ctx.solver, ctx.history, ctx.session, typeof ctx.log, ctx.UserError.name, typeof ctx.store, typeof ctx.jobs.add, typeof ctx.changed, ctx.parts.hands === x.parts.hands, ctx.parts.ranges.readRange('AA').hands], [1, 2, 3, 'function', 'UserError', 'function', 'function', 'function', true, 6]); assert.equal(ctx.store('hands'), ctx.store('hands')); assert.equal(ctx.store('calculations').room, LIMITS.calculations)
})

test('the end of the program: what is new is written, and a new start has the same', async () => {
  const dir = folder('library'), lib = open({ dir }), all = []; play({ config: { mode: 'cash', seats: 6, stackBB: 100, rake: 5, rakeCap: 3, straddle: true, ante: 'none' }, seed: 8, hands: 40, style: 'wild' }, (h, decisions, table) => all.push(lib.hands.put(fromHistory({ hand: h, decisions, config: table?.config ?? { mode: 'cash', rake: 5, rakeCap: 3, straddle: true } })))); lib.ask('POST /api/library/hand/change', { id: all[3], title: 'the third', tags: ['x'] }); const before = lib.ask('GET /api/library'), list = lib.ask('GET /api/library/hands', 'limit=500'); await lib.close()
  const next = open({ dir }); assert.deepEqual(next.ask('GET /api/library'), before); assert.deepEqual(next.ask('GET /api/library/hands', 'limit=500'), list); assert.ok(next.view().rev >= lib.view().rev, 'the page notices a new start'); assert.equal(next.view().problem, null); assert.throws(() => lib.hands.put(some({})), told('library-ending')); await next.close()
  assert.deepEqual(fs.readdirSync(dir), ['hands.jsonl'], 'no file without contents')
})

test('twenty thousand hands: the start, the lists and the overview stay quick', async () => {
  const dir = folder('many'), lib = open({ dir }), luck = new Luck(9), store = lib.store('hands'), models = []
  for (const config of [{ mode: 'cash', seats: 6, stackBB: 100, rake: 5, rakeCap: 3, straddle: true, ante: 'none' }, { mode: 'tournament', seats: 8, stackBB: 25, ante: 'each' }]) play({ config, seed: 4, hands: 150, style: 'sticky' }, (h, decisions) => models.push(lib.hands.get(lib.hands.put({ ...fromHistory({ hand: h, decisions, config: { ...config, payouts: 'top2' } }), hero: h.players[models.length % h.players.length].seat }))))
  for (let i = store.count; i < LIMITS.hands; i++) { const m = models[i % models.length], id = i.toString(16).padStart(8, '0'); store.put({ ...m, id, key: id + m.key.slice(8), playedAt: 1766440000000 + luck.below(1e9), title: i % 10 ? '' : 'Hand no. ' + i, tags: i % 7 ? [] : [luck.of(['bluff', 'river', 'ask somebody'])], star: i % 50 === 0 }); if (i % 2000 === 0) await store.flush() }
  await lib.close(); const size = fs.statSync(path.join(dir, 'hands.jsonl')).size / 1e6, start = process.cpuUsage(), at = performance.now()
  /** Time of the processor since then, in milliseconds: other programs on this PC do not count. */
  const spent = (since) => { const { user, system } = process.cpuUsage(since); return (user + system) / 1000 }, next = open({ dir }), begun = [spent(start), performance.now() - at]; assert.equal(next.hands.count, LIMITS.hands)
  const times = {}; for (const [name, q] of Object.entries({ newest: '', mark: 'mark=position:BTN,pot:3bet&sort=pot', text: 'text=wins bb&kind=cash&from=2025-12-22', tag: 'tag=river&star=1&sort=won', deep: 'offset=19950&sort=lost' })) { const list = []; let got; for (let i = 0; i < 5; i++) { const s = process.cpuUsage(); got = next.ask('GET /api/library/hands', q); list.push(spent(s)) } times[name] = Math.round(list.sort((a, b) => a - b)[2]); assert.ok(got.total > 0, name) }
  { const s = process.cpuUsage(); next.ask('GET /api/library'); times.overview = Math.round(spent(s)) } const memory = process.memoryUsage()
  console.log('20,000 hands, ' + size.toFixed(0) + ' MB: start ' + begun.map(Math.round).join(' ms of the processor, ') + ' ms on the clock; ' + Object.entries(times).map(([k, v]) => k + ' ' + v + ' ms').join(', ') + '; memory ' + Math.round(memory.heapUsed / 1e6) + ' MB')
  assert.ok(begun[0] < 2000 * 1.5, 'start: ' + begun[0]); for (const [name, ms] of Object.entries(times)) assert.ok(ms < 100 * 1.5, name + ': ' + ms); assert.throws(() => next.hands.put(some({})), told('library-full')); assert.equal(next.ask('POST /api/library/hand/delete', { ids: [next.hands.list()[0].id] }).deleted, 1); assert.ok(next.hands.put(some({}))); await next.close()
})
