'use strict'
// Finished hands found again: in memory, in the files of the present session and in those of earlier ones. The two files in
// fixtures/ were written by the released 6.12, one by its simulator and one by its connection to a bot platform (shortened). (Linux)
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { monitorEventLoopDelay } = require('node:perf_hooks')
const { SERVICE, folder } = require('./helpers.js'), { play } = require('../core/hands.js'), { History } = require(path.join(SERVICE, 'history.js')), { frames } = require(path.join(SERVICE, 'replay.js')), { inBlinds } = require(path.join(SERVICE, 'decision.js')), { validateConfig } = require(path.join(SERVICE, 'config.js'))

const plain = (x) => JSON.parse(JSON.stringify(x))
const ID = (n) => String(n).padStart(8, '0') + '-aaaa-4000-8000-000000000000', START = Date.parse('2026-12-24T10:00:00Z')
const begin = (h, n = 1, config = { mode: 'practice', tables: 3, seats: 8 }) => h.begin({ id: ID(n), source: 'simulator', startedAt: START + n * 60000, seed: 5, config })
/** Plays at some tables and gives everything to the history, the hands of the tables in turn as in a real session. Returns [{ hand, decisions }] in the order of the file. */
function fill(h, { tables = 3, hands = 12, config, seed = 9 } = {}) {
  const all = []; for (let id = 1; id <= tables; id++) play({ id, seed, hands, config }, (hand, decisions) => all.push({ hand, decisions }))
  all.sort((a, b) => a.hand.hand - b.hand.hand || a.hand.table - b.hand.table)
  // the decisions of tables that play at the same time stand mixed in the file
  for (let i = 0; i < all.length; i += tables) { const now = all.slice(i, i + tables), most = Math.max(...now.map((x) => x.decisions.length)); for (let k = 0; k < most; k++) for (const x of now) if (x.decisions[k]) h.add(x.decisions[k]); for (const x of now) h.hand(x.hand) }
  return plain(all)
}
const files = (dir) => fs.readdirSync(dir).filter((f) => f.endsWith('.jsonl')).map((f) => path.join(dir, f))
const numbers = (p) => p.hands.map((h) => h.table + '/' + h.hand)
const newest = (all, table) => all.filter((x) => !table || x.hand.table === table).map((x) => x.hand.table + '/' + x.hand.hand).reverse()
const oldFiles = (dir) => { for (const f of fs.readdirSync(path.join(__dirname, 'fixtures'))) fs.copyFileSync(path.join(__dirname, 'fixtures', f), path.join(dir, f)); return dir }
/** What was played for: what the winners got and the rake (files of 6.12 have none). */
const played = (h) => h.winners.reduce((a, w) => a + w.amount, h.rake ?? 0)
const fixture = (part) => { const f = fs.readdirSync(path.join(__dirname, 'fixtures')).find((x) => x.includes(part)); return fs.readFileSync(path.join(__dirname, 'fixtures', f), 'utf8').trim().split('\n').map((l) => JSON.parse(l)) }

test('the list of sessions: the present one and those in the files, newest first', async () => {
  const dir = oldFiles(folder('h')), a = new History({ dir }); begin(a, 1, { mode: 'cash', tables: 2, seats: 5 }); fill(a, { tables: 1, hands: 1 }); a.end({}); await a.flush()
  const h = new History({ dir }); assert.deepEqual((await h.sessions()).map((s) => [s.id.slice(0, 8), s.source, s.mode, s.tables, s.seats, s.current]), [['00000001', 'simulator', 'cash', 2, 5, false], ['53e37f56', 'simulator', 'tournament', 10, 6, false], ['41afb196', 'platform', null, 1, null, false]])
  begin(h, 2); const list = await h.sessions(); assert.equal(list.length, 4); assert.deepEqual(list[0], { id: ID(2), startedAt: START + 120000, source: 'simulator', mode: 'practice', tables: 3, seats: 8, current: true }, 'at once, also when nothing is in its file yet')
  await h.flush(); assert.deepEqual(await h.sessions(), list, 'not twice when it is in its file'); assert.deepEqual(list.map((s) => s.startedAt), list.map((s) => s.startedAt).sort((x, y) => y - x))
  assert.deepEqual(await new History().sessions(), []); assert.deepEqual(await new History({ dir: path.join(dir, 'not there') }).sessions(), [])
  const memory = new History(); begin(memory); assert.equal((await memory.sessions()).length, 1)
})

test('what is not a file of ours is not in the list and stops nothing', async () => {
  const dir = folder('h'), good = JSON.stringify({ kind: 'session', id: ID(7), source: 'simulator', startedAt: START, config: { mode: 'practice', tables: 1, seats: 2 } })
  const put = (name, text) => fs.writeFileSync(path.join(dir, name), text)
  put('2026-01-01_000000_00000001.jsonl', ''); put('2026-01-01_000000_00000002.jsonl', good.slice(0, 40) + '\n'); put('2026-01-01_000000_00000003.jsonl', Buffer.alloc(5000)); put('2026-01-01_000000_00000004.jsonl', good)      // the line is still being written
  put('2026-01-01_000000_00000005.jsonl', '{"kind":"hand","id":"x","startedAt":1}\n'); put('2026-01-01_000000_00000006.jsonl', '{"kind":"session","id":7,"startedAt":1}\n[1]\n'); put('2026-01-01_000000_00000008.jsonl', '{"kind":"session","id":"' + 'x'.repeat(20000) + '","startedAt":1}\n')
  put('2026-01-01_000000_0000000a.jsonl', '{"kind":"session","id":"' + ID('0000000a') + '","startedAt":"soon"}\n'); fs.mkdirSync(path.join(dir, '2026-01-01_000000_00000009.jsonl')); put('my own notes.jsonl', good + '\n'); put('2026-01-01_000000_00000007.jsonl.bak', good + '\n')
  const h = new History({ dir }); assert.deepEqual(await h.sessions(), []); for (let n = 1; n < 10; n++) assert.equal(await h.pastHands({ session: ID(n) }), null); assert.deepEqual(await h.pastHands({ session: 'current' }), { total: 0, hands: [] })
  put('2026-01-01_000000_00000007.jsonl', good + '\n'); put('2026-01-01_000000_00000004.jsonl', good + '\n'); assert.deepEqual((await h.sessions()).map((s) => s.id), [ID(7), ID(7)], 'looked at again when it is complete')
})

test('the hands of an earlier session: newest first, by table, page by page', async () => {
  const dir = folder('h'), w = new History({ dir, limits: { file: 60000 } }); begin(w); const all = fill(w, { config: { you: true, tables: 1 } }); w.end({}); await w.flush(); assert.ok(files(dir).length > 3, 'several files')
  const h = new History({ dir }), whole = await h.pastHands({ session: ID(1), limit: 500 }); assert.equal(whole.total, 36); assert.deepEqual(numbers(whole), newest(all))
  whole.hands.forEach((s, i) => {
    const { hand } = all.at(-1 - i), me = hand.players.find((p) => p.seat === 0)
    assert.deepEqual(s, { table: hand.table, hand: hand.hand, endedAt: hand.endedAt, players: 8, pot: played(hand), bb: 100, board: hand.board, text: hand.text, allIn: hand.actions.some((a) => a.allIn), you: me.stack - me.before, places: [] })
  })
  assert.ok(whole.hands.some((s) => s.you < 0) && whole.hands.some((s) => s.you > 0) && whole.hands.some((s) => s.allIn) && whole.hands.some((s) => !s.allIn))
  const pages = []; for (let offset = 0; ; offset += 7) { const p = await h.pastHands({ session: ID(1), limit: 7, offset }); assert.equal(p.total, 36); if (!p.hands.length) break; pages.push(...p.hands) } assert.deepEqual(pages, whole.hands)
  const two = await h.pastHands({ session: ID(1), table: 2, limit: 5, offset: 3 }); assert.equal(two.total, 12); assert.deepEqual(numbers(two), newest(all, 2).slice(3, 8)); assert.deepEqual(await h.pastHands({ session: ID(1), table: 9 }), { total: 0, hands: [] }); assert.deepEqual((await h.pastHands({ session: ID(1), offset: 1e6 })), { total: 36, hands: [] })
  assert.equal((await h.pastHands({ session: ID(1) })).hands.length, 36); assert.deepEqual(await h.pastHands({ session: 'current' }), { total: 0, hands: [] }, 'nothing has been played yet since the start of the program')
})

test('the pot in the list is what was played for: chips that nobody called went straight back and are not counted, also in files of 6.13 and 6.12', async () => {
  for (const config of [{ mode: 'cash', seats: 8, stackBB: 25, rake: 5, rakeCap: 3 }, { mode: 'tournament', seats: 6, stackBB: 10, blinds: 'turbo', levelHands: 2 }, { mode: 'practice', seats: 8 }]) {
    const dir = folder('h'), w = new History({ dir }); begin(w, 1, config); const all = fill(w, { tables: 1, hands: 80, config }).map((x) => x.hand).reverse(); await w.flush()
    for (const h of [w, new History({ dir })]) (await h.pastHands({ session: ID(1), limit: 200 })).hands.forEach((s, i) => { assert.equal(s.pot, played(all[i])); if (all[i].winners.length === 1 && !all[i].rake) assert.ok(s.text.includes(inBlinds(s.pot, s.bb)), 'the same number twice: ' + s.text) })
    assert.ok(all.filter((h) => h.pot > played(h)).length > 2, 'hands in which chips went back, ' + config.mode); assert.ok(all.every((h) => h.pot >= played(h)))
  }
  const old = path.join(__dirname, '../core/fixtures/6.13/history'), h = new History({ dir: old }), stored = files(old).flatMap((f) => fs.readFileSync(f, 'utf8').trim().split('\n').map((l) => JSON.parse(l))).filter((x) => x.kind === 'hand'); let other = 0
  for (const s of await h.sessions()) for (const x of (await h.pastHands({ session: s.id, limit: 100 })).hands) { const was = stored.find((y) => y.session === s.id && y.table === x.table && y.hand === x.hand); assert.equal(x.pot, played(was)); other += x.pot !== was.pot } assert.ok(other > 8, 'hands of 6.13 in which chips went back: ' + other)
  // who won is not known, or a record is damaged: the pot as it stands there
  const m = new History(), one = { table: 1, bb: 100, pot: 700, players: [{ seat: 0 }, { seat: 1 }], actions: [], text: 'x' }; begin(m); [undefined, [], [null], 'x', [{ seat: 1 }], [{ seat: 1, amount: '7' }], [{ seat: 1, amount: 200 }, { seat: 0, amount: 100 }]].forEach((winners, i) => m.hand({ ...one, hand: i + 1, winners })); m.hand({ table: 1, hand: 9, players: [], actions: [] })
  assert.deepEqual((await m.pastHands()).hands.map((x) => x.pot), [null, 300, 700, 700, 700, 700, 700, 700])
})

test('a tournament: each hand of the list says who went out in it with which place and prize, and who has won, as the table did; files of 6.13 too', async () => {
  let many = 0, shared = 0
  for (const config of [{ mode: 'tournament', seats: 8, stackBB: 10, blinds: 'turbo', levelHands: 1, payouts: 'top3', you: true }, { mode: 'tournament', seats: 5, stacks: [10, 10, 20, 20, 40], payouts: 'own', prizes: [55.5, 24.5, 20] }, { mode: 'tournament', seats: 3, stackBB: 10 }]) {
    const dir = folder('h'), w = new History({ dir }), wanted = [], whole = validateConfig(config); begin(w, 1, whole); let last = []
    play({ seed: 3, hands: 120, config, style: 'maniac' }, (hand, decisions, g) => { w.hand(hand); const all = g.view().tournament.places, fresh = all.filter((x) => !last.some((y) => y.seat === x.seat)); last = all[0]?.place === 1 ? [] : all; wanted.unshift(fresh); many += fresh.length > 1; shared += fresh.some((x) => x.shared) }); await w.flush()
    for (const h of [w, new History({ dir })]) assert.deepEqual((await h.pastHands({ session: ID(1), limit: 200 })).hands.map((x) => x.places), wanted)
    const now = w.hands({ limit: 200 }); assert.deepEqual(now.map((x) => x.places), wanted, 'the same in the overview of the page'); assert.ok(!('places' in w.finished.items[0]), 'and nothing of it in the record'); assert.ok(wanted.filter((x) => x[0]?.place === 1).length > 3)
  }
  assert.ok(many > 10 && shared > 0, many + ' and ' + shared)
  // the two tournaments of 6.13 for four players, of which the first two get something: one player went out, then the next one
  const old = new History({ dir: path.join(__dirname, '../core/fixtures/6.13/history') }), told = []; for (const s of (await old.sessions()).filter((x) => x.mode === 'tournament').reverse()) told.push(...(await old.pastHands({ session: s.id, limit: 100 })).hands.reverse().flatMap((h) => h.places.map((x) => [h.hand, x.seat, x.place, x.shared, x.prize])))
  assert.deepEqual(told, [[4, 2, 4, false, 0], [10, 1, 3, false, 0]])
  // a cash game: who has no chips buys in again. And settings that nobody knows: no place, and the list is still there
  const m = new History(), one = { mode: 'tournament', table: 1, bb: 100, dealer: 0, pot: 200, players: [{ seat: 0, before: 100, stack: 200 }, { seat: 1, before: 100, stack: 0 }], actions: [], winners: [{ seat: 0, amount: 200 }], text: 'x' }, lines = async (config, h) => { begin(m, 1, config); m.hand({ ...one, hand: 1, ...h }); return (await m.pastHands()).hands[0].places.map((x) => [x.seat, x.place, x.prize]) }
  assert.deepEqual([await lines({ payouts: 'top2' }), await lines({ payouts: 'winner' }), await lines({ payouts: 'top2' }, { mode: 'cash' }), await lines({ payouts: 'all' }), await lines(undefined)], [[[0, 1, 65], [1, 2, 35]], [[0, 1, 100], [1, 2, 0]], [], [], []])
})

test('one hand with everything that belongs to it, also when that stands in two files', async () => {
  const dir = folder('h'), w = new History({ dir, limits: { file: 40000 } }), config = { mode: 'practice', tables: 3, seats: 6 }; begin(w, 1, config); const all = fill(w, { config: { seats: 6 } }); w.end({}); await w.flush()
  const parts = files(dir).map((f) => fs.readFileSync(f, 'utf8')), cut = all.filter(({ hand, decisions }) => parts.every((t) => { const n = decisions.filter((d) => t.includes('"id":' + d.id + ',"street":"' + d.street + '","seat":' + d.seat + ',"position":"' + d.position) && t.includes('"table":' + hand.table + ',"hand":' + hand.hand + ',"id":' + d.id + ',')).length; return n < decisions.length }))
  assert.ok(cut.length > 2, 'hands that go over the end of a file: ' + cut.length)
  const h = new History({ dir })
  for (const { hand, decisions } of all) assert.deepEqual(await h.record({ session: ID(1), table: hand.table, hand: hand.hand }), { hand, decisions, previous: hand.hand > 1 ? hand.hand - 1 : null, next: hand.hand < 12 ? hand.hand + 1 : null, config })
  for (const wrong of [{ table: 1, hand: 13 }, { table: 4, hand: 1 }, { hand: 1 }, { table: 1, hand: 0 }]) assert.equal(await h.record({ session: ID(1), ...wrong }), null); assert.equal(await h.record({ session: ID(2), table: 1, hand: 1 }), null)
})

test('the present session: from memory, and what memory no longer has from its files', async (t) => {
  const dir = folder('h'), h = new History({ dir, keep: { decisions: 150, hands: 10, events: 10 }, limits: { file: 100000 } }); begin(h); const all = fill(h, { hands: 30 }); await h.flush()
  assert.ok(h.finished.items.length <= 12 && h.decisions.items.length <= 180); const seen = await h.pastHands({ session: 'current', limit: 200 }); assert.equal(seen.total, 90); assert.deepEqual(numbers(seen), newest(all)); assert.deepEqual(await h.pastHands({ session: ID(1), limit: 200 }), seen, 'its id means the same')
  for (const { hand, decisions } of all) { const r = await h.record({ table: hand.table, hand: hand.hand }); assert.deepEqual(plain([r.hand, r.decisions, r.previous, r.next]), [hand, decisions, hand.hand > 1 ? hand.hand - 1 : null, hand.hand < 30 ? hand.hand + 1 : null]) }
  // nothing can be written now: the new hands are in memory only, the old ones in the file, and both are found
  t.mock.method(fs.promises, 'appendFile', () => Promise.reject(Object.assign(new Error('full'), { code: 'ENOSPC', syscall: 'write' })))
  const more = fill(h, { tables: 1, hands: 3, seed: 77 }).map((x) => x.hand.text); const now = await h.pastHands({ limit: 5 }); assert.equal(now.total, 90, 'the same hand is not listed twice'); assert.deepEqual(now.hands.slice(0, 3).map((x) => x.text), more.reverse())
  const none = new History({ keep: { decisions: 5, hands: 5, events: 5 } }); begin(none); const some = fill(none, { tables: 1, hands: 20 }); assert.ok((await none.pastHands()).total <= 6); const last = await none.record({ table: 1, hand: 20 }); assert.deepEqual(plain(last.hand), some.at(-1).hand, 'without a folder memory is all there is'); assert.ok(last.decisions.length <= 6)
})

test('a new session that begins at the same moment mixes nothing up', async () => {
  for (const keep of [undefined, { decisions: 100, hands: 8, events: 10 }]) {
    const h = new History({ dir: folder('h'), keep }); begin(h, 1); const all = fill(h, { hands: 12, seed: 4 }), { hand, decisions } = all[4]
    const asked = [h.record({ session: 'current', table: hand.table, hand: hand.hand }), h.pastHands({ limit: 99 })]; begin(h, 2); fill(h, { hands: 12, seed: 6 })
    const [r, p] = await Promise.all(asked); assert.deepEqual(plain([r.hand, r.decisions]), [hand, decisions]); assert.deepEqual(p.hands.map((x) => x.text), all.map((x) => x.hand.text).reverse()); assert.notDeepEqual(plain(await h.record({ table: hand.table, hand: hand.hand })).hand, hand)
  }
})

/** Counts the bytes that are read from the files. */
function reading(t) {
  const real = fs.promises.open, count = { bytes: 0, files: new Set() }
  t.mock.method(fs.promises, 'open', async (file, ...rest) => { const handle = await real(file, ...rest), read = handle.read.bind(handle); count.files.add(file); handle.read = async (...a) => { const r = await read(...a); count.bytes += r.bytesRead; return r }; return handle })
  return count
}

test('a file is read once, also for many requests at the same time, and then only what is new in it', async (t) => {
  const dir = folder('h'), w = new History({ dir }); begin(w); let all = fill(w, { hands: 60 }); await w.flush()
  const h = new History({ dir }), count = reading(t), { size } = fs.statSync(files(dir)[0]); assert.ok(size > 1e6, String(size))
  const same = await Promise.all(Array.from({ length: 20 }, () => h.pastHands({ session: ID(1), limit: 1 }))); for (const p of same) assert.deepEqual(numbers(p), newest(all).slice(0, 1)); assert.ok(count.bytes < size * 1.3 + 1e6, 'read ' + count.bytes + ' of ' + size)
  count.bytes = 0; await h.pastHands({ session: ID(1), limit: 1 }); assert.ok(count.bytes < 20000, 'nothing new: ' + count.bytes)
  play({ id: 1, seed: 1, hands: 61 }, (hand, decisions) => { if (hand.hand < 61) return; for (const d of decisions) w.add(d); w.hand(hand); all.push(plain({ hand, decisions })) }); await w.flush()
  count.bytes = 0; const p = await h.pastHands({ session: ID(1), limit: 2 }); assert.equal(p.total, 181); assert.deepEqual(numbers(p), ['1/61', '3/60']); assert.ok(count.bytes < 200000, 'only the end: ' + count.bytes)
})

test('a line that is just being written is taken when it is complete', async () => {
  const dir = folder('h'), w = new History({ dir }); begin(w); const all = fill(w, { tables: 2, hands: 4 }); await w.flush(); const [file] = files(dir), text = fs.readFileSync(file), last = text.lastIndexOf('\n{"kind":"hand"') + 1, before = text.lastIndexOf('\n{"kind":"decision"') + 1; assert.ok(before < last)
  for (const cut of [before + 1, before + 200, last - 1, last + 1, last + 30, last + 900, text.length - 1]) {
    fs.writeFileSync(file, text.subarray(0, cut)); const h = new History({ dir }), first = await h.pastHands({ session: ID(1) }); assert.deepEqual(numbers(first), newest(all).slice(cut > last ? 1 : 2), 'cut at ' + cut)
    fs.appendFileSync(file, text.subarray(cut)); const { total } = await h.pastHands({ session: ID(1) }), { hand, decisions } = all.at(-1), r = await h.record({ session: ID(1), table: 2, hand: 4 }); assert.equal(total, 8); assert.deepEqual([r.hand, r.decisions], [hand, decisions], 'cut at ' + cut)
  }
})

test('cut and damaged lines are left out, and everything else is found', async () => {
  const dir = folder('h'), w = new History({ dir }); begin(w); const all = fill(w, { tables: 2, hands: 20 }); w.end({}); await w.flush(); const [file] = files(dir), lines = fs.readFileSync(file, 'utf8').trimEnd().split('\n')
  const at = (kind, table, hand, n = 0) => lines.map((l, i) => [i, l]).filter(([, l]) => l.startsWith('{"kind":"' + kind) && l.includes('"table":' + table + ',"hand":' + hand + ',')).at(n)[0]
  const broken = lines.slice(), end = at('hand', 2, 20)
  broken[at('hand', 1, 2)] = lines[at('hand', 1, 2)].slice(0, 700)                       // cut off in the middle
  broken[at('hand', 1, 5)] = lines[at('hand', 1, 5)].replace('"players":[', '"players":7,"x":[')        // readable, but no hand
  broken[at('decision', 1, 7, 1)] = lines[at('decision', 1, 7, 1)].slice(0, 400)         // the beginning is good
  broken[at('decision', 1, 8, 1)] = '\u0000'.repeat(300)
  broken[at('decision', 1, 9)] = 'x'.repeat(3 * 1024 * 1024)                              // longer than several pieces
  broken[at('hand', 2, 3)] += lines[at('hand', 2, 3)]                                     // two lines without an end between them
  broken.splice(4, 0, '', '[]', 'null', '{"kind":"hand"}', '{"kind":"decision","table":1,"hand":3}', '\ud83d')
  broken.length = end + 7; broken.push(broken.pop().slice(0, 100))                         // the last line, as after a power cut
  fs.writeFileSync(file, broken.join('\n')); fs.appendFileSync(file, Buffer.from([10, 255, 254, 0, 10, 123]))
  const h = new History({ dir }), gone = new Set(['1/2', '1/5', '2/3', '2/20']), p = await h.pastHands({ session: ID(1), limit: 100 }); assert.deepEqual(numbers(p), newest(all).filter((x) => !gone.has(x))); assert.equal(p.total, 36)
  for (const { hand, decisions } of all) {
    const key = hand.table + '/' + hand.hand, r = await h.record({ session: ID(1), table: hand.table, hand: hand.hand }), lost = { '1/7': 1, '1/8': 1, '1/9': 0 }[key]
    if (gone.has(key)) assert.equal(r, null); else assert.deepEqual([r.hand, r.decisions], [hand, decisions.filter((_, i) => i !== lost)], key)
  }
  assert.equal((await h.record({ session: ID(1), table: 1, hand: 6 })).previous, 4, 'the hand before it that is still there')
  // a hand that stands there twice, for example in a file that somebody has put together from two: the decisions of one of them, not of both
  const twice = folder('h'); fs.writeFileSync(path.join(twice, path.basename(file)), [...lines, ...lines.slice(1)].join('\n') + '\n'); const { hand, decisions } = all[4]; assert.deepEqual((await new History({ dir: twice }).record({ session: ID(1), table: hand.table, hand: hand.hand })).decisions, decisions)
})

test('a line says all-in also when the blinds alone took the last chips of somebody', async () => {
  const dir = folder('h'), w = new History({ dir }), wanted = []; begin(w); let alone = 0
  play({ seed: 1, hands: 110, config: { mode: 'tournament', stackBB: 10, blinds: 'turbo', levelHands: 2 } }, (hand, decisions) => {
    for (const d of decisions) w.add(d); w.hand(hand); const said = hand.actions.some((a) => a.allIn), dealt = frames(hand, decisions, 8)[0].seats.some((s) => !s.out && s.stack === 0); if (dealt && !said) alone++; wanted.unshift(dealt || said)
  }); await w.flush(); assert.ok(alone > 0, 'also a hand without any all-in of a player'); for (const h of [w, new History({ dir })]) assert.deepEqual((await h.pastHands({ session: ID(1), limit: 200 })).hands.map((x) => x.allIn), wanted)
})

test('files of 6.12, of the simulator and of a bot platform, are listed with what they have', async () => {
  const h = new History({ dir: oldFiles(folder('h')) }), [{ id }, ...lines] = fixture('53e37f56'), p = await h.pastHands({ session: id, table: 1 }), last = lines.filter((x) => x.kind === 'hand' && x.table === 1).at(-1)
  assert.equal(p.total, 3); assert.deepEqual(p.hands[0], { table: 1, hand: 3, endedAt: last.endedAt, players: last.players.length, pot: played(last), bb: last.bb, board: last.board, text: last.text, allIn: last.actions.some((a) => a.allIn), you: null, places: [] })
  const r = await h.record({ session: id, table: 1, hand: 3 }); assert.equal(r.decisions.length, r.hand.actions.length); assert.equal(r.hand.players[0].before, undefined); assert.equal(r.config.mode, 'tournament')
  const [bot, ...said] = fixture('41afb196'), q = await h.pastHands({ session: bot.id }), hands = said.filter((x) => x.kind === 'hand'); assert.equal(q.total, hands.length); assert.deepEqual(q.hands[0], { table: null, hand: 3, endedAt: hands.at(-1).endedAt, players: hands.at(-1).players.length, pot: played(hands.at(-1)), bb: 100, board: hands.at(-1).board, text: hands.at(-1).text, allIn: false, you: null, places: [] })
  const one = await h.record({ session: bot.id, table: null, hand: 1 }); assert.equal(one.hand.source, 'openpoker'); assert.equal(one.decisions.length, 1); assert.deepEqual([one.previous, one.next], [null, 2])
})

test('files that vanish or change while they are read', async (t) => {
  const dir = folder('h'), w = new History({ dir, limits: { file: 700000 } }); begin(w); const all = fill(w, { hands: 60 }); w.end({}); await w.flush(); const parts = files(dir).sort((a, b) => fs.statSync(a).mtimeMs - fs.statSync(b).mtimeMs); assert.ok(parts.length > 1, String(parts.length))
  // the first part goes away: its hands with it, the others stay
  const h = new History({ dir }); assert.equal((await h.pastHands({ session: ID(1) })).total, 180); fs.rmSync(files(dir).find((f) => /_\w{8}\.jsonl$/.test(f))); const left = await h.pastHands({ session: ID(1), limit: 500 }); assert.ok(left.total > 0 && left.total < 180, String(left.total)); assert.deepEqual(numbers(left), newest(all).slice(0, left.total)); assert.equal((await h.sessions()).length, 1)
  assert.deepEqual((await h.record({ session: ID(1), table: 3, hand: 60 })).decisions, all.at(-1).decisions); assert.equal(await h.record({ session: ID(1), table: 1, hand: 1 }), null)
  // it goes away between two pieces, and right before a line is read
  const again = new History({ dir }), real = fs.promises.open; let reads = 0
  const mock = t.mock.method(fs.promises, 'open', async (...a) => { const handle = await real(...a), read = handle.read.bind(handle); handle.read = async (...b) => { if (++reads === 3) for (const f of files(dir)) fs.rmSync(f); if (reads > 3) throw Object.assign(new Error('gone'), { code: 'EIO', syscall: 'read' }); return read(...b) }; return handle })
  const p = await again.pastHands({ session: ID(1) }); assert.deepEqual(p.hands, []); mock.mock.restore(); assert.equal(await again.pastHands({ session: ID(1) }), null, 'the session is not there any more'); assert.deepEqual(await again.sessions(), []); assert.equal(await again.record({ session: ID(1), table: 1, hand: 60 }), null)
  // somebody puts a shorter file in its place
  const other = folder('h'), v = new History({ dir: other }); begin(v); const old = fill(v, { tables: 1, hands: 9 }); await v.flush(); const x = new History({ dir: other }); assert.equal((await x.pastHands({ session: ID(1) })).total, 9)
  const [file] = files(other), text = fs.readFileSync(file, 'utf8').split('\n'), third = text.findIndex((l) => l.startsWith('{"kind":"hand"') && l.includes('"hand":3,')); fs.writeFileSync(file, text.slice(0, third + 1).join('\n') + '\n'); const less = await x.pastHands({ session: ID(1) }); assert.deepEqual(numbers(less), newest(old).slice(-3)); assert.equal(less.total, 3)
  // something else stands now where a hand was: that line is left out, the others stay
  const now = fs.readFileSync(file, 'utf8'), line = now.split('\n').find((l) => l.startsWith('{"kind":"hand"') && l.includes('"hand":2,')); fs.writeFileSync(file, now.replace(line, '{"kind":"hand","x":"' + '-'.repeat(Buffer.byteLength(line) - 22) + '"}')); assert.deepEqual(numbers(await x.pastHands({ session: ID(1) })), ['1/3', '1/1']); assert.equal(await x.record({ session: ID(1), table: 1, hand: 2 }), null)
})

test('a fault of this program is not taken for a missing file', async (t) => {
  const dir = folder('h'), w = new History({ dir }); begin(w); fill(w, { hands: 2 }); await w.flush(); const h = new History({ dir })
  const mock = t.mock.method(fs.promises, 'stat', () => { throw new TypeError('a mistake in the code') }); await assert.rejects(h.pastHands({ session: ID(1) }), /a mistake in the code/); mock.mock.restore(); assert.equal((await h.pastHands({ session: ID(1) })).total, 6, 'and the next request works again')
})

test('what the page sends never becomes a path', async (t) => {
  const outer = folder('h'), dir = path.join(outer, 'history'), secret = JSON.stringify({ kind: 'session', id: '../00000001', source: 'simulator', startedAt: 1 }) + '\n'; fs.mkdirSync(dir)
  fs.writeFileSync(path.join(outer, '2026-01-01_000000_00000001.jsonl'), secret); fs.writeFileSync(path.join(outer, 'settings.json'), secret); const w = new History({ dir }); begin(w); fill(w, { hands: 1 }); await w.flush()
  const h = new History({ dir }), count = reading(t)
  for (const session of ['../00000001', '../../settings', '..\\settings.json', '00000001', '/etc/passwd', '', '.', '__proto__', 'constructor', 'x'.repeat(5000), ID(1).toUpperCase() + ' ', '%2e%2e/']) { assert.equal(await h.pastHands({ session }), null, session); assert.equal(await h.record({ session, table: 1, hand: 1 }), null) }
  assert.equal((await h.pastHands({ session: ID(1) })).total, 3); for (const f of count.files) assert.equal(path.dirname(f), dir)
})

test('only the last few sessions are remembered, and all stay readable', async (t) => {
  const dir = folder('h'), all = []; for (let n = 1; n <= 9; n++) { const w = new History({ dir }); begin(w, n); all.push(fill(w, { tables: 1, hands: 3 + n, seed: n })); w.end({}); await w.flush() }
  const h = new History({ dir }); for (let round = 0; round < 3; round++) for (let n = 9; n >= 1; n--) { const p = await h.pastHands({ session: ID(n) }); assert.deepEqual(numbers(p), newest(all[n - 1])); assert.deepEqual((await h.record({ session: ID(n), table: 1, hand: 2 })).decisions, all[n - 1][1].decisions) }
  const mixed = await Promise.all(Array.from({ length: 60 }, (_, i) => h.pastHands({ session: ID(1 + i % 9) }))); mixed.forEach((p, i) => assert.equal(p.total, 4 + i % 9))
  // of four sessions it is known where their hands stand; the fifth takes the place of the one that was not looked at for the longest time
  const other = new History({ dir }), count = reading(t), again = async (n) => { count.bytes = 0; await other.pastHands({ session: ID(n), limit: 1 }); return count.bytes > fs.statSync(files(dir).find((f) => f.includes('_' + ID(n).slice(0, 8)))).size }
  const looked = []; for (const n of [1, 2, 3, 4, 1, 5, 1, 3, 4, 5, 2]) looked.push(await again(n)); assert.deepEqual(looked, [true, true, true, true, false, true, false, false, false, false, true])
  // no file stays open
  if (fs.existsSync('/proc/self/fd')) { const handles = () => fs.readdirSync('/proc/self/fd').filter((x) => { try { return fs.readlinkSync('/proc/self/fd/' + x).startsWith(dir) } catch { return false } }).length; for (let n = 1; n < 9; n++) await h.record({ session: ID(n), table: 1, hand: 2 }); assert.equal(handles(), 0) }
})

test('tables that are playing never wait noticeably while 100 MB are read', async () => {
  const dir = folder('h'), w = new History({ dir }); begin(w); fill(w, { tables: 10, hands: 12, config: { mode: 'cash' } }); await w.flush(); const [file] = files(dir), [first, ...rest] = fs.readFileSync(file, 'utf8').trimEnd().split('\n'), out = fs.openSync(file, 'w'); let size = fs.writeSync(out, first + '\n'), hands = 0
  for (let round = 0; size < 100 * 1024 * 1024; round++) { size += fs.writeSync(out, rest.map((l) => l.replace(/"hand":(\d+)/, (_, n) => '"hand":' + (Number(n) + round * 12))).join('\n') + '\n'); hands += 120 } fs.closeSync(out)
  const h = new History({ dir }), delay = monitorEventLoopDelay({ resolution: 1 }); delay.enable(); const began = performance.now(), p = await h.pastHands({ session: ID(1) }), ms = performance.now() - began; delay.disable()
  const t = performance.now(), r = await h.record({ session: ID(1), table: 7, hand: p.total / 20 }), one = performance.now() - t
  console.log('# ' + (size / 1e6).toFixed(0) + ' MB with ' + p.total + ' hands in ' + ms.toFixed(0) + ' ms; nothing else waited longer than ' + (delay.max / 1e6).toFixed(0) + ' ms; one more hand in ' + one.toFixed(0) + ' ms'); fs.rmSync(file)
  assert.equal(p.total, hands); assert.equal(r.decisions.length, r.hand.actions.length); assert.ok(delay.max < 60e6, 'the longest wait: ' + delay.max / 1e6 + ' ms'); assert.ok(ms < 30000 && one < 1000, ms + ' / ' + one)
})
