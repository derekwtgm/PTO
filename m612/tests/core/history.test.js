'use strict'
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path')
const { History, cards } = require('../../app/service/history.js'), { PreflopStats } = require('../../app/service/stats.js'), { GameTable } = require('../../app/service/table.js')
const old = require('./fixtures/stats-6.10.cjs'), { brain } = require('./helpers.js')

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'emw-history-')); test.after(() => fs.rmSync(root, { recursive: true, force: true }))
let made = 0
const folder = () => path.join(root, 'h' + ++made)
const begin = (h, over = {}) => h.begin({ id: 'ab12cd34-0000-4000-8000-000000000000', source: 'simulator', startedAt: Date.parse('2026-12-22T10:00:00Z') + made * 1000, seed: 5, config: { tables: 1 }, ...over })

/** Real hands with made-up decisions, as the session records them. */
function record(h, hands, table = 1, seats = 8) {
  const g = new GameTable({ id: table, seed: 21, config: { mode: 'practice', seats, stackBB: 30 } }); let id = 0; const all = []
  while (g.handNo < hands) {
    g.deal()
    while (g.playing) { const k = g.issue(++id, 0), d = g.commit(k, { reply: brain(k.wire), waitMs: 0 }, 42.4); const e = { time: 1766440000000 + id, source: 'simulator', session: 's', table, hand: g.handNo, ...d }; h.add(e); all.push(e) }
    h.hand({ source: 'simulator', session: 's', table, hand: g.handNo, startedAt: 1, endedAt: 2, bb: 100, board: g.t.board.slice(), pot: 1, players: g.t.players.map((p, seat) => ({ seat, position: g.positions[seat], cards: p.cards.slice(), stack: p.stack })), actions: g.actions.map((a) => ({ ...a })), winners: g.result.winners, showdown: g.result.showdown, text: g.result.text })
  }
  return all
}
const lines = (dir) => fs.readdirSync(dir).filter((f) => f.endsWith('.jsonl')).sort().flatMap((f) => fs.readFileSync(path.join(dir, f), 'utf8').trim().split('\n').map((l) => JSON.parse(l)))
/** A small reader for the CSV file, as a spreadsheet does it. */
function csv(text) {
  const rows = [[]]; let cell = '', quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++ } else if (c === '"') quoted = false; else cell += c } else if (c === '"') quoted = true; else if (c === ',') { rows.at(-1).push(cell); cell = '' } else if (c === '\r') { /* part of the line end */ } else if (c === '\n') { rows.at(-1).push(cell); cell = ''; rows.push([]) } else cell += c
  }
  return rows.slice(0, -1)
}

test('everything of a session is in its file, in order, one JSON object per line', async () => {
  const dir = folder(), h = new History({ dir, build: 'abc' }); begin(h); const all = record(h, 12); h.event({ code: 'x', text: 'y' }); h.end({ totals: { hands: 12 } }); await h.flush()
  const l = lines(dir); assert.equal(h.problem, null); assert.equal(l[0].kind, 'session'); assert.equal(l[0].build, 'abc'); assert.equal(l[0].seed, 5); assert.equal(l.at(-1).kind, 'end'); assert.equal(l.at(-1).totals.hands, 12)
  assert.deepEqual(l.filter((x) => x.kind === 'decision').map(({ kind, ...d }) => d), JSON.parse(JSON.stringify(all))); assert.equal(l.filter((x) => x.kind === 'hand').length, 12)
  assert.match(fs.readdirSync(dir)[0], /^\d{4}-\d\d-\d\d_\d{6}_ab12cd34\.jsonl$/)
})

test('a new session starts new lists and a new file, the old file stays complete', async () => {
  const dir = folder(), h = new History({ dir }); begin(h); record(h, 3); made++; begin(h, { id: 'ffffffff-1' }); assert.equal(h.counts.decisions, 0); assert.deepEqual(h.hands(), []); record(h, 2); await h.flush()
  const l = lines(dir); assert.equal(fs.readdirSync(dir).length, 2); assert.equal(l.filter((x) => x.kind === 'hand').length, 5); assert.equal(h.hands().length, 2)
})

test('newest first, by table, limited; old entries leave the memory', () => {
  const h = new History({ keep: { decisions: 100, hands: 10, events: 5 } }); begin(h); const a = record(h, 40, 1), b = record(h, 40, 2)
  assert.deepEqual(h.recent({ limit: 3 }), b.slice(-3).reverse()); assert.ok(h.recent({ table: 1, limit: 1000 }).length <= 120); assert.ok(h.decisions.items.length <= 120 && h.finished.items.length <= 12); assert.equal(h.counts.decisions, a.length + b.length)
  assert.equal(h.hands({ table: 2, limit: 4 }).length, 4); assert.ok(h.hands({ table: 2 }).every((x) => x.table === 2)); const j = h.exportJson(); assert.equal(j.decisions.length, 100); assert.equal(j.counts.decisionsIncluded, 100); assert.equal(j.counts.decisions, a.length + b.length)
})

test('the table download opens correctly in a spreadsheet', () => {
  const h = new History(); begin(h); const all = record(h, 30), text = h.exportCsv(); assert.equal(text[0], '\ufeff')
  h.add({ ...all[0], position: 'A "quoted", name\nwith a line', utility: 'ICM', value: 512.4 })
  const rows = csv(h.exportCsv().slice(1)); assert.equal(rows.length, all.length + 2); assert.ok(rows.every((r) => r.length === rows[0].length))
  assert.equal(rows.at(-1)[6], 'A "quoted", name\nwith a line'); assert.equal(rows.at(-1)[17], '5.12 % of prizes'); assert.equal(rows[1][7], cards(all[0].cards)); assert.equal(Number(rows[1][5]), all[0].seat + 1); assert.equal(rows[1][14], '42')
  assert.equal(cards([0, 51, 34, 13]), '2c As Th 5d')
  // no cell may be read as a formula by a spreadsheet; numbers such as -4.25 are fine
  for (const r of rows.slice(1)) for (const c of r) assert.ok(!/^[=+@]|^-[^\d]/.test(c), c)
})

test('the session download is complete and readable', () => { const h = new History({ build: 'b1' }); begin(h); record(h, 5); const j = JSON.parse(JSON.stringify(h.exportJson({ note: 1 }))); assert.equal(j.format, 'eightmax-workbench-session'); assert.equal(j.session.build, 'b1'); assert.equal(j.hands.length, 5); assert.equal(j.note, 1); assert.equal(j.statistics.bySeat.length, 8) })

test('a file stops at its limit and says so, play goes on', async () => {
  const dir = folder(), h = new History({ dir, fileLimit: 30000 }); begin(h); record(h, 60); await h.flush(); const f = path.join(dir, fs.readdirSync(dir)[0]), l = lines(dir)
  assert.ok(fs.statSync(f).size <= 30200, String(fs.statSync(f).size)); assert.equal(l.at(-1).kind, 'note'); assert.equal(h.counts.hands, 60); assert.equal(h.problem, null)
})

test('the oldest files make room, and nothing else in the folder is touched', async () => {
  const dir = folder(); fs.mkdirSync(dir); const put = (n) => fs.writeFileSync(path.join(dir, n), 'x'.repeat(1000))
  const ours = Array.from({ length: 9 }, (_, i) => '2026-01-0' + (i + 1) + '_120000_0000000' + i + '.jsonl'), foreign = ['my notes.txt', '2026-01-01_120000_00000000.jsonl.bak', 'x2026-01-01_120000_00000000.jsonl']; [...ours, ...foreign].forEach(put)
  const h = new History({ dir, folderLimit: 4500 }); begin(h); record(h, 1); await h.flush(); const left = fs.readdirSync(dir); assert.deepEqual(left.filter((f) => f.startsWith('2026-01') && f.endsWith('.jsonl')).sort(), ours.slice(-4)); for (const f of foreign) assert.ok(left.includes(f)); assert.equal(left.length, 8)
})

test('when nothing can be written, play goes on and the reason can be shown', async () => {
  const dir = folder(); fs.writeFileSync(dir, 'a file where the folder should be'); const h = new History({ dir }); begin(h); const all = record(h, 3); await h.flush(); assert.match(h.problem, /could not be saved .* Play goes on\./); assert.equal(h.counts.decisions, all.length)
  fs.rmSync(dir); h.event({ code: 'later', text: 'works again' }); await h.flush(); assert.equal(h.problem, null); assert.equal(lines(dir).at(-1).code, 'later')
})

test('the preflop statistics are those of 6.10', () => {
  const h = new History(), log = []; begin(h)
  for (let table = 1; table <= 3; table++) record(h, 200, table)
  for (const x of h.finished.all().slice().reverse().reverse()) x.actions.forEach((a, i) => log.push({ mode: 'local', session: 's', table: x.table, hand: x.hand, revision: i, street: ['preflop', 'flop', 'turn', 'river'].indexOf(a.street), seat: a.seat, action: a.type, complete: i === x.actions.length - 1 }))
  const want = old(log), got = h.seatStats().bySeat; assert.equal(got.length, 24); let calls = 0
  for (const { table, seat, ...row } of got) { assert.deepEqual(row, { ...want[table + '/' + (seat + 1)] }, table + '/' + seat); calls += row.vpip }
  assert.ok(calls > 300)
})

test('per position every hand counts once, in table order', () => {
  const s = new PreflopStats(), players = ['UTG', 'CO', 'BTN', 'SB', 'BB'].map((position, seat) => ({ seat, position }))
  s.add({ table: 1, players, actions: [['UTG', 'raise'], ['CO', 'raise'], ['BTN', 'call'], ['SB', 'fold'], ['BB', 'raise'], ['UTG', 'fold'], ['CO', 'call'], ['BTN', 'fold']].map(([p, type]) => ({ street: 'preflop', seat: players.findIndex((x) => x.position === p), type })).concat({ street: 'flop', seat: 3, type: 'raise' }) })
  const v = Object.fromEntries(s.view().byPosition.map((r) => [r.position, r])); assert.deepEqual(s.view().byPosition.map((r) => r.position), ['UTG', 'CO', 'BTN', 'SB', 'BB'])
  assert.deepEqual({ ...v.UTG }, { position: 'UTG', hands: 1, vpip: 1, pfr: 1, threeOpp: 0, three: 0, fourOpp: 0, four: 0 }); assert.deepEqual({ ...v.CO }, { position: 'CO', hands: 1, vpip: 1, pfr: 1, threeOpp: 1, three: 1, fourOpp: 0, four: 0 })
  assert.deepEqual({ ...v.BB }, { position: 'BB', hands: 1, vpip: 1, pfr: 1, threeOpp: 0, three: 0, fourOpp: 1, four: 1 }); assert.deepEqual({ ...v.SB }, { position: 'SB', hands: 1, vpip: 0, pfr: 0, threeOpp: 0, three: 0, fourOpp: 1, four: 0 }); assert.equal(v.BTN.fourOpp, 1)
})

test('downloads of a full memory are quick enough not to disturb play', () => {
  const h = new History(); begin(h); const all = record(h, 60); while (h.counts.decisions < 24000) for (const d of all) h.add(d)
  let t = performance.now(); const c = h.exportCsv(); const one = performance.now() - t; t = performance.now(); const j = JSON.stringify(h.exportJson()); const two = performance.now() - t
  console.log('# csv ' + (c.length / 1e6).toFixed(1) + ' MB in ' + one.toFixed(0) + ' ms, json ' + (j.length / 1e6).toFixed(1) + ' MB in ' + two.toFixed(0) + ' ms'); assert.ok(one < 1000 && two < 1000, one + ' / ' + two)
})
