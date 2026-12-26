'use strict'
// The check of the long run (audit.js) checked itself: it must find nothing in thousands of good hands of every kind of game, also when games were
// paused, cut off and continued, and it must notice every kind of wrong record. The hands come from the real tables and the real history of the
// service; only the solver is a stand-in, so that thousands of them take seconds.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path')
const { KINDS, Times, SessionAudit, auditFiles, auditFolder, sessionsIn, joined, strength, kindOf } = require('./audit.js')
const { Session } = require('../../app/service/session.js'), { History, nameOf } = require('../../app/service/history.js'), { Refusal } = require('../../app/service/errors.js'), { StandIn, Luck } = require('../core/hands.js'), EM = require('../../app/engine/engine.js')

const BASE = fs.mkdtempSync(path.join(process.env.EMW_TEST_DIR || os.tmpdir(), 'emw-audit-')); test.after(() => fs.rmSync(BASE, { recursive: true, force: true }))
let folders = 0; const folder = () => { const dir = path.join(BASE, String(++folders)); fs.mkdirSync(dir); return dir }
const until = async (what, check, ms = 300000) => { for (const end = performance.now() + ms; !check();) { if (performance.now() > end) throw new Error('Did not happen: ' + what); await new Promise((r) => setTimeout(r, 2)) } }

/** Plays a game into a folder until so many hands are finished; `during` may press buttons. saved: the game goes on from there. Returns { name, saved }. */
async function played(dir, config, hands, { saved = null, during = null, limits = {}, style = 'usual', solver = new StandIn({ style }) } = {}) {
  const history = new History({ dir, build: 'test', limits }), s = new Session({ solver, history }), luck = new Luck(config.seed || 5)
  s.on('change', () => {               // the user, where there is one: plays anything that is allowed
    const t = s.view().tables[0], { turn } = t || {}; if (!turn || s.state !== 'running') return
    const list = [turn.canCheck ? ['check', 0] : ['fold', 0], ...(turn.canCheck ? [] : [['call', 0]]), ...turn.sizes.slice(0, 2).map((x) => ['raise', x.to])], [type, amount] = list[luck.below(list.length)]
    setImmediate(() => { try { s.act({ table: 1, hand: turn.hand, revision: turn.revision, type, amount }) } catch (e) { if (!['stale', 'not-your-turn', 'not-playing', 'held'].includes(e.code)) throw e } })
  })
  s.start({ speed: 'max', ...config }, saved)
  await until(hands + ' hands', () => s.view().session.totals.hands >= hands)
  if (during) await during(s)
  if (s.playing || s.state === 'paused') s.stop()
  await history.flush(); const name = nameOf(history.session)
  return { name, saved: s.saved() && { ...s.saved(), id: saved ? saved.id : name }, session: s }
}

const GAMES = [
  { mode: 'practice', tables: 10, seats: 8, stackBB: 100, ante: 'none' }, { mode: 'practice', tables: 6, seats: 2, stackBB: 7.5, ante: 'big' }, { mode: 'practice', tables: 6, seats: 5, stacks: [300, 12, 2.1, 40, 25.55], ante: 'each' },
  { mode: 'tournament', tables: 10, seats: 8, stackBB: 20, blinds: 'rising', levelHands: 3, payouts: 'top4', ante: 'each' }, { mode: 'tournament', tables: 8, seats: 6, stackBB: 30, blinds: 'turbo', levelHands: 4, payouts: 'top2', ante: 'big' },
  { mode: 'tournament', tables: 6, seats: 7, stackBB: 15, blinds: 'turbo', levelHands: 2, ante: 'each' }, { mode: 'tournament', tables: 6, seats: 4, stackBB: 12, blinds: 'fixed', ante: 'none' },
  { mode: 'tournament', tables: 8, seats: 3, stacks: [60, 20, 40], blinds: 'own', levels: [{ sb: 10, bb: 20, ante: 0, hands: 6 }, { sb: 15, bb: 30, ante: 5, hands: 6 }, { sb: 50, bb: 100, ante: 10, hands: 10 }], payouts: 'own', prizes: [70, 30], ante: 'each' },
  { mode: 'cash', tables: 10, seats: 8, stacks: [20, 35, 20, 12, 20, 20, 150, 35], straddle: true, refill: 'always', ante: 'each' }, { mode: 'cash', tables: 10, seats: 6, stackBB: 50, rake: 5, rakeCap: 3, ante: 'none' }, { mode: 'cash', tables: 6, seats: 4, stackBB: 40, rake: 2.5, straddle: true, ante: 'none' },
]

test('thousands of good hands of every kind of game have no fault', async () => {
  const dir = folder(); let seed = 10
  await Promise.all(GAMES.map((config, i) => played(dir, { ...config, seed: ++seed }, 450, { style: ['usual', 'wild', 'sticky', 'calm', 'maniac'][i % 5] })))
  await played(dir, { mode: 'practice', seats: 6, stackBB: 40, you: true, seed: 5 }, 40); await played(dir, { mode: 'tournament', seats: 4, stackBB: 10, blinds: 'rising', levelHands: 4, payouts: 'top2', you: true, seed: 6 }, 60)
  const results = await auditFolder(dir), all = joined(results); assert.deepEqual(all.faults, []); assert.deepEqual(all.found, {}); assert.equal(all.sessions, GAMES.length + 2); assert.equal(all.complete, all.sessions)
  const { seen, counts } = all; assert.ok(counts.hands > 5000, counts.hands + ' hands'); assert.ok(counts.actions >= counts.decisions - 4 && counts.actions <= counts.decisions, 'every decision is an action that was checked, also those of unfinished hands: ' + counts.actions + ' of ' + counts.decisions)
  // what these hands hold is told: every number of players, position, street and level, antes of every kind, side pots, shared pots
  assert.deepEqual(Object.keys(seen.players), ['2', '3', '4', '5', '6', '7', '8']); assert.equal(Object.keys(seen.position).length, 9); assert.deepEqual(Object.keys(seen.street).sort(), ['flop', 'preflop', 'river', 'turn']); assert.deepEqual(Object.keys(seen.mode).sort(), ['cash', 'practice', 'tournament'])
  assert.deepEqual(Object.keys(seen.ante).sort(), ['big', 'each', 'each (0)', 'none (0)']); assert.ok(Object.keys(seen.level).length >= 8); assert.ok(Object.keys(seen.depth).length >= 5); for (const k of ['straddle', 'rake', 'showdown', 'sidePot', 'split', 'allIn', 'withoutAction']) assert.ok(seen[k] > 5, k + ' ' + seen[k])
  assert.deepEqual(Object.keys(seen.aim).sort(), ['ICM', 'chips']); assert.ok(counts.tournaments > 30, counts.tournaments + ' tournaments')
})

test('a game may be paused, held, stopped, cut off and continued, and its hands still fit together', async () => {
  const dir = folder(), cup = { mode: 'tournament', tables: 5, seats: 6, stackBB: 25, blinds: 'rising', levelHands: 4, payouts: 'top3', seed: 77 }
  const buttons = async (s) => {
    const more = async (n) => { const from = s.view().session.totals.hands; await until('more hands', () => s.view().session.totals.hands >= from + n) }
    for (let i = 0; i < 3; i++) { s.pause(); s.resume(); await more(5); s.hold(2); s.hold(4); await more(5); s.release(4); s.pause(); s.release(2); s.resume(); await more(5) }
  }
  // Stop in the middle of hands, go on; emergency stop, go on; the program is ended: the save is a little older than the history and the last line is only a half
  const one = await played(dir, cup, 60, { during: buttons }), two = await played(dir, cup, 40, { saved: one.saved, during: (s) => s.emergency() }); let old = null
  const three = await played(dir, cup, 90, { saved: two.saved, during: async (s) => { old = { ...s.saved(), id: one.name }; const n = s.view().session.totals.hands; await until('hands after the save', () => s.view().session.totals.hands >= n + 25) } })
  const file = path.join(dir, three.name + '.jsonl'), text = fs.readFileSync(file, 'utf8'), end = text.lastIndexOf('{"kind":"event"'); fs.writeFileSync(file, text.slice(0, end - 150))
  await played(dir, cup, 80, { saved: old }); await played(dir, cup, 0, { saved: old })      // the last one is stopped before a hand is over
  const results = await auditFolder(dir), all = joined(results); assert.deepEqual(all.faults, []); assert.deepEqual(results.map((r) => r.complete), [true, true, false, true, true]); assert.ok(all.counts.cut.hands >= 3, all.counts.cut.hands + ' unfinished hands'); assert.equal(all.counts.events['paused:user'], 6)
  assert.deepEqual(results.slice(1).map((r) => r.from), new Array(4).fill(one.name))
  // what the app itself has noted comes with its time, so that somebody who knows what was done to the app can say what was expected
  for (const r of results) { const { tournament = 0, ...events } = r.counts.events; assert.equal(r.notes.length, Object.values(events).reduce((a, b) => a + b, 0)); for (const [code, n] of Object.entries(events)) assert.equal(r.notes.filter((x) => x.code === code).length, n); assert.ok(r.notes.every((x) => x.time >= r.startedAt && x.time <= Date.now()) && !r.notes.some((x) => x.code === 'tournament')) }
  assert.deepEqual(results[0].notes.filter((x) => x.table).map((x) => [x.code, x.table]).slice(0, 4), [['held:user', 2], ['held:user', 4], ['released', 4], ['released', 2]])
  // the caller can say what must be there: a session that was not ended on purpose needs its last line
  assert.deepEqual((await auditFiles([file], { killed: true })).found, {}); const strict = await auditFiles([file], { killed: false }); assert.deepEqual(Object.keys(strict.found).sort(), ['broken-line', 'no-end'])
  const empty = path.join(dir, 'empty.jsonl'); fs.writeFileSync(empty, ''); assert.deepEqual((await auditFiles([empty])).found, {}); assert.deepEqual((await auditFiles([empty], { killed: false })).found, { 'bad-record': 1, 'no-end': 1 })
  // what the game before has left counts: other chips, another number of hands or another card are noticed in the next session
  const next = async (change) => { const before = structuredClone(results[0].tables); change(before); return (await auditFiles([path.join(dir, two.name + '.jsonl')], { before })).found }
  assert.deepEqual(await next(() => {}), {}); assert.ok((await next((t) => { const { left } = t.find((x) => !x.over), [a, b] = [0, 1, 2, 3, 4, 5].filter((i) => left[i]); left[a] -= 10; left[b] += 10 }))['wrong-start']); assert.ok((await next((t) => { t[1].hand++ }))['wrong-blinds'] === undefined)
  assert.ok((await next((t) => { for (const x of t) { const seats = x.left.flatMap((n, i) => n > 0 ? i : []); x.dealer = seats.find((i) => i > x.dealer) ?? seats[0] } }))['wrong-button'], 'the button has moved by two seats')
  assert.ok((await next((t) => { for (const x of t) x.game += 3 }))['wrong-blinds']); const open = results[0].tables.findIndex((t) => t.open?.cards.length); assert.ok(open >= 0); assert.ok((await next((t) => { t[open].open.cards[0][1] = (t[open].open.cards[0][1] + 1) % 52 }))['wrong-start'])
  const down = await auditFiles([path.join(dir, one.name + '.jsonl')], { before: structuredClone(results[0].tables).map((t) => ({ ...t, hand: 0, over: false, game: null, level: 1 })) });      // from the first hand on: only so many faults are kept as examples
  assert.ok(down.faults.some((f) => f.kind === 'wrong-blinds' && /^no level with 50\/100/.test(f.text)), 'blinds never go down, also when the number of the hand is not known: ' + JSON.stringify(down.faults.slice(0, 3)))
})

test('a save from the moment in which a tournament was won: its end is told again when the game goes on, and the hands after it are dealt again', async () => {
  const { cup } = await lines(), won = cup.findIndex((x, i) => i > 200 && E('tournament')(x)), { table } = cup[won], mine = (x) => x.table === table, after = cup.findIndex((x, i) => i > won && H(x) && mine(x) && x.hand >= cup.findLast((y, j) => j < won && H(y) && mine(y)).hand + 3)
  const first = new SessionAudit(); for (const x of cup.slice(0, after + 1)) first.line(JSON.stringify(x)); const { tables, faults } = first.finish({ killed: true }); assert.deepEqual(faults, []); assert.ok(won > 0 && after > won)
  // the second session: this table only, from its news on; the others were not played any more
  const all = (change, torn) => { const l = structuredClone([{ ...cup[0], from: 'the first one' }, ...cup.slice(won).filter((x) => mine(x) && (D(x) || H(x) || E('tournament')(x)))]); change(l); const a = new SessionAudit({ before: tables, torn }); for (const x of l) a.line(JSON.stringify(x)); return a.finish({ killed: true }) }, second = (change = () => {}) => all(change, false).found
  assert.deepEqual(second(), {})
  assert.deepEqual(second((l) => { l[1].text = l[1].text.replace(/^Seat (\d)/, (_, n) => 'Seat ' + (n % 5 + 1)) }), { 'wrong-tournament': 1 }, 'another winner')
  assert.ok(second((l) => { l.splice(2, l.findIndex(H) - 1) })['wrong-tournament'], 'the first hand of the next tournament is missing')
  const others = (l) => { const h = l.find(H), { seat, cards } = h.players[0], turned = [cards[1], cards[0]]; h.players[0].cards = turned; for (const d of l) if (D(d) && d.hand === h.hand && d.seat === seat) d.cards = turned }; assert.ok(second(others)['wrong-start'], 'other cards than the first time')
  // when the last lines may be lost, other cards say that the game went on differently in the lost part: also for the first hand of a tournament, which always begins with the same chips
  const torn = all(others, true); assert.deepEqual(torn.found, {}); assert.equal(torn.counts.lost, 1); assert.equal(all(() => {}, true).counts.lost, 0)
})

test('a game that is ended by force again and again, each time goes on from an older save and is played differently: that is no fault', async () => {
  for (const config of [{ mode: 'tournament', tables: 2, seats: 3, stackBB: 12, blinds: 'turbo', levelHands: 3, seed: 31 }, { mode: 'cash', tables: 2, seats: 4, stackBB: 40, straddle: true, seed: 32 }]) {
    const dir = folder(), first = new Map(); let saved = null, from = null, again = 0, other = 0
    for (let n = 0; n < 5; n++) {
      const { name } = await played(dir, config, 4, { saved, style: ['usual', 'wild', 'calm'][n % 3], during: async (s) => { const { hands } = s.view().session.totals; saved = s.saved(); await until('hands after the save', () => s.view().session.totals.hands >= hands + 14) } })
      saved = { ...saved, id: from ??= name }; const file = path.join(dir, name + '.jsonl'), list = fs.readFileSync(file, 'utf8').split('\n'), end = list.findLastIndex((l) => l.startsWith('{"kind":"hand"')); fs.writeFileSync(file, list.slice(0, end + 1).join('\n') + '\n')
      for (const h of list.slice(0, end + 1).map((l) => JSON.parse(l)).filter(H)) { const key = h.table + '/' + h.hand, how = JSON.stringify([h.players, h.actions]); if (first.has(key)) { again++; if (first.get(key) !== how) other++ } first.set(key, how) }
    }
    const all = joined(await auditFolder(dir)); assert.equal(all.sessions, 5); assert.deepEqual(all.faults, []); assert.ok(again > 20 && other > 10, again + ' hands were dealt again, ' + other + ' of them went differently')
  }
})

test('a hand that was not finished, in a tournament nobody knows the beginning of: the blinds may have gone up for it', async () => {
  const { cup } = await lines(), after = (h) => cup.find((x) => H(x) && x.table === h.table && x.hand === h.hand + 1), h = cup.find((x) => H(x) && after(x)?.bb > x.bb && after(x).actions.length), of = (n) => cup.filter((x) => x.table === h.table && x.hand === n)
  const list = [{ ...cup[0], from: 'a game that is not here' }, ...of(h.hand), ...of(h.hand + 1).filter(D)], found = (l) => check(l, { killed: true }).found; assert.deepEqual(found(list), {})
  assert.deepEqual(found(list.map((x) => x.hand === h.hand + 1 ? { ...x, bb: 7 } : x)), { 'wrong-blinds': 1 }); assert.ok(found(list.map((x) => x.hand === h.hand + 1 ? { ...x, bb: h.bb } : x))['old-view'] > 0, 'the blinds of the level before')
})

test('hands that never reached the disk because the whole computer ended are counted; in any other case they are a fault', async () => {
  const dir = folder(), config = { mode: 'tournament', tables: 3, seats: 5, stackBB: 20, blinds: 'rising', levelHands: 4, seed: 41 }, all = (s, n) => until('hands at every table', () => s.view().tables.every((t) => t.stats.hands >= n))
  const one = await played(dir, config, 10, { during: (s) => all(s, 8) }), file = path.join(dir, one.name + '.jsonl'), two = await played(dir, config, 6, { saved: one.saved, during: (s) => all(s, 1) }), next = path.join(dir, two.name + '.jsonl')
  const list = fs.readFileSync(file, 'utf8').split('\n'), ends = list.flatMap((l, i) => l.startsWith('{"kind":"hand"') ? i : []); fs.writeFileSync(file, list.slice(0, ends.at(-8) + 1).join('\n') + '\n')      // the last seven hands are gone, but the save has them
  const { tables, found } = await auditFiles([file]); assert.deepEqual(found, {}); assert.ok((await auditFiles([next], { before: tables })).found['hand-missing'] > 0)
  const torn = await auditFiles([next], { before: tables, torn: true, killed: false }); assert.deepEqual(torn.faults, []); assert.equal(torn.counts.lost, 7)
  // a whole game is lost: it went on from a save of the first one, was played differently, and only its own save is left
  let early = null; const long = await played(dir, config, 12, { during: async (s) => { early = s.saved(); const n = s.view().session.totals.hands; await until('hands after the save', () => s.view().session.totals.hands >= n + 45) } }), lost = await played(dir, config, 9, { saved: { ...early, id: long.name }, style: 'wild' }), third = await played(dir, config, 6, { saved: lost.saved, during: (s) => all(s, 1) })
  const left = (await auditFiles([path.join(dir, long.name + '.jsonl')])).tables, after = (torn) => auditFiles([path.join(dir, third.name + '.jsonl')], { before: left, torn }), late = await after(true); assert.deepEqual(late.faults, []); assert.ok(late.counts.lost > 0 && Object.keys((await after(false)).found).length > 0)
  // only the news that a tournament was won is lost
  const { cup } = await lines(), won = cup.findIndex((x, i) => i > 200 && E('tournament')(x)), begun = new SessionAudit(); for (const x of cup.slice(0, won)) begun.line(JSON.stringify(x)); const state = begun.finish({ killed: true }).tables
  for (const torn of [true, false]) { const a = new SessionAudit({ before: state, torn }); for (const x of [{ ...cup[0], from: 'x' }, ...cup.slice(won + 1).filter((x) => x.table === cup[won].table && (D(x) || H(x) || E('tournament')(x)))]) a.line(JSON.stringify(x)); const r = a.finish({ killed: true }); assert.deepEqual(r.found, torn ? {} : { 'wrong-tournament': 1 }); assert.equal(r.counts.lost, 0) }
  // the long run knows from its journal which it was
  const { Run } = require('./stability.js'), { makePlan } = require('./stability-plan.js'), plan = makePlan({ minutes: 4, app: require('../../app/service/config.js') }), [a, b] = [file, next].map((f) => JSON.parse(fs.readFileSync(f, 'utf8').split('\n', 1)[0]).startedAt)
  for (const [end, upS, lost, faults] of [[[], 1, 7, []], [[], 1000, 0, ['hand-missing']], [[{ t: 'stopped', at: a + 2 }], 1, 0, ['hand-missing']]]) {      // upS: how long the computer has been running, then and now
    const work = folder(), lines = [{ t: 'start', at: a - 5, upS: 1000, place: 'here' }, { t: 'game', at: a + 1, n: 0, name: one.name, saves: true }, ...end, { t: 'start', at: b - 1, upS, place: 'here' }, { t: 'game', at: b + 1, n: 0, name: two.name, saves: true }]
    fs.mkdirSync(path.join(work, 'program/service'), { recursive: true }); fs.writeFileSync(path.join(work, 'program/service/main.js'), ''); fs.writeFileSync(path.join(work, 'program/build.json'), '{"solver":{"file":"solver/mwcli"}}')
    fs.writeFileSync(path.join(work, 'plan.json'), JSON.stringify(plan)); fs.writeFileSync(path.join(work, 'journal.jsonl'), lines.map((l) => JSON.stringify(l) + '\n').join('')); fs.mkdirSync(path.join(work, 'files')); for (const f of [file, next]) fs.copyFileSync(f, path.join(work, 'files', path.basename(f)))
    const run = new Run(work, {}), checked = (await run.check(), run.checked()), last = checked.find((r) => r.name === two.name); assert.equal(checked.length, 2); assert.deepEqual(Object.keys(last.found), faults); assert.equal(last.counts.lost, lost)
    assert.equal(/7 hands of these moments never reached the disk/.test(fs.readFileSync(path.join(work, 'result.txt'), 'utf8')), lost > 0)
  }
})

test('a table of a cash game that has too many chips for the solver begins again, and only then', async () => {
  const dir = folder(), config = { mode: 'cash', tables: 1, seats: 4, stackBB: 60, ante: 'none' }, read = async (seed) => { const { name } = await played(dir, { ...config, seed }, 30); return fs.readFileSync(path.join(dir, name + '.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)) }
  // the same table with other cards from its first hand on, as if the app had begun it again after hand 30
  const a = await read(1), b = await read(2), cut = a.findLastIndex((x) => x.kind === 'hand') + 1, late = Date.now() - b[0].startedAt, hand = a[cut - 1].hand, more = b.slice(1).filter((x) => x.kind === 'decision' || x.kind === 'hand').map((x) => ({ ...x, session: a[0].id, hand: x.hand + hand, ...(x.kind === 'hand' ? { startedAt: x.startedAt + late, endedAt: x.endedAt + late } : { id: x.id + 1e6, time: x.time + late }) }))
  const found = (list, event, change = {}) => { const x = new SessionAudit(); for (const l of [...a.slice(0, cut), ...(event ? [{ kind: 'event', time: Date.now(), code: 'chips', table: 1, text: 'x', ...event }] : []), ...list]) x.line(JSON.stringify(l.kind === 'session' ? { ...l, config: { ...l.config, ...change } } : l)); return x.finish() }
  const good = found(more, {}); assert.deepEqual(good.found, {}); assert.ok(good.counts.hands >= 60); assert.ok(found(more, null).found['wrong-start'], 'without a word about it'); assert.ok(found(more.slice(3), {}).found['hand-missing'] || found(more.slice(3), {}).found['not-decided'])
  const middle = found([more[0], { kind: 'event', time: Date.now(), code: 'chips', table: 1, text: 'x' }, ...more.slice(1)], {}); assert.equal(middle.found['wrong-event'], 1)
})

test('a long session has several files, and none of its hands is lost between them', async () => {
  const dir = folder(), { name } = await played(dir, { ...GAMES[3], seed: 3 }, 200, { limits: { file: 300000, folder: 1e9 } }), [{ files }] = sessionsIn(dir); assert.ok(files.length > 5, files.length + ' files'); assert.deepEqual(files.slice(0, 2).map((f) => path.basename(f)), [name + '.jsonl', name + '-2.jsonl'])
  const r = await auditFiles(files, { killed: false }); assert.deepEqual(r.found, {}); assert.equal(r.parts, files.length); assert.ok(r.counts.hands >= 200)
  const gap = await auditFiles([...files.slice(0, 2), ...files.slice(3)], { killed: false }); assert.ok(gap.found['hand-missing'] > 0 && gap.found['wrong-totals'] > 0, JSON.stringify(gap.found))
  // without its first file; and with a second file that was written with other settings, or by another session
  assert.equal((await auditFiles(files.slice(1), { killed: false })).found['lost-lines'], 1); const second = fs.readFileSync(files[1], 'utf8'), rest = second.slice(second.indexOf('\n')), head = JSON.parse(second.slice(0, second.indexOf('\n')))
  for (const other of [{ config: { ...head.config, seats: 4 } }, { id: 'another' }]) { fs.writeFileSync(files[1], JSON.stringify({ ...head, ...other }) + rest); const x = await auditFiles(files, { killed: false }); assert.equal(x.found['foreign-line'], 1); assert.match(x.faults[0].text, /part 2 belongs to another session/) }
})

// ---- how long the tables had to wait for their decisions

/** A game of one table at a clock that only the solver and this test move. plan: for each question [how long its answer takes, what is wrong with it], from the first one on; afterwards 100 ms. Returns the lines of its history. */
async function slowGame(plan, during, config = {}) {
  const dir = folder(), by = { now: 0 }, clock = () => Date.UTC(2026, 11, 26, 12) + Math.round(by.now), waits = { asked: 0, held: false }
  class Timed extends History { event(e) { super.event({ time: clock(), ...e }) } end(e) { super.end({ time: clock(), ...e }) } }
  class Slow extends StandIn {
    decide(q) {
      const [ms, why] = plan[this.asked] || [100]; if (why === 'wait') { this.asked++; return new Promise((resolve, reject) => { q.signal.addEventListener('abort', () => reject(new Refusal('aborted', 'aborted'))); by.now += ms; waits.held = true }) }
      by.now += ms; if (!why) return super.decide(q)
      this.asked++; return Promise.reject(new Refusal(why, 'on purpose: ' + why))
    }
  }
  const history = new Timed({ dir, build: 'test' }), solver = new Slow(), s = new Session({ solver, history, now: () => by.now, clock }); s.start({ speed: 'max', mode: 'cash', tables: 1, seats: 6, stackBB: 200, seed: 12, ...config })
  await during({ s, by, solver, waits: async () => { await until('a question without an answer', () => waits.held); waits.held = false } }); if (s.state !== 'stopped') s.stop(); await history.flush()
  return fs.readFileSync(path.join(dir, nameOf(history.session) + '.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l))
}
/** The same lines as the app wrote them until 26 December 2026: of each decision only how long its last try took, and the late answers where now the decisions above the limit are counted. */
const asBefore = (list) => {
  const l = structuredClone(list), times = l.filter((x) => D(x) && x.ms !== null).map((d) => d.lastMs).sort((a, b) => a - b), at = (share) => Math.round(times[Math.max(1, Math.ceil(times.length * share)) - 1])
  for (const h of l.filter(H)) for (const a of h.actions) if (a.ms !== null) a.ms = l.find((d) => D(d) && d.table === h.table && d.hand === h.hand && d.seat === a.seat && d.street === a.street && d.ms === a.ms && d.type === a.type).lastMs
  for (const d of l.filter(D)) { if (d.ms !== null) d.ms = d.lastMs; delete d.tries; delete d.lastMs }
  const { decisionTimes: t, totals } = l.at(-1); Object.assign(t, { p50: at(0.5), p95: at(0.95), max: times.at(-1), over: totals.late }); delete t.late; return l
}
const HOUR = 3600000, LATE = [1500, 'expired']

test('the times are those of whole decisions: late answers, a hold and a pause between two tries, and a decision that never came', async () => {
  const plan = []; plan[2] = [1530, 'late']; plan[3] = LATE; plan[4] = [310]; plan[6] = [40, 'crash']; plan[7] = [250]; plan[9] = plan[10] = plan[11] = LATE; plan[12] = [300]; plan[14] = [200, 'wait']; plan[15] = [350]; plan[60] = plan[61] = LATE; plan[62] = [700, 'wait']
  const list = await slowGame(plan, async ({ s, by, waits }) => {
    await until('the table is on hold', () => s.view().tables[0].held); by.now += HOUR; s.resume(); await waits(); s.pause(); by.now += HOUR; s.resume(); await waits(); s.stop()
  }), r = check(list), all = joined([r]), taken = list.filter(D)
  assert.deepEqual(r.faults, []); assert.deepEqual(taken.filter((d) => d.tries > 1 || d.ms > 300).map((d) => [Math.round(d.ms), d.tries, Math.round(d.lastMs)]), [[3340, 3, 310], [290, 2, 250], [4800, 4, 300], [550, 1, 350]])
  assert.deepEqual([all.times.over, all.times.max, all.counts.late, all.counts.never, 'lastTryOnly' in all.times], [2, 4800, 7, 1, false]); assert.equal(all.times.average, Math.round(taken.reduce((n, d) => n + d.ms, 0) / taken.length * 10) / 10); assert.equal(all.times.p99, 4800); assert.ok(taken.length < 100)
  const at = (d) => ({ table: 1, hand: d.hand, from: d.time - Math.round(d.ms), to: d.time, ms: d.ms, tries: d.tries }), [a, b] = taken.filter((d) => d.ms > 1500); assert.deepEqual(r.waits, { slow: [at(a), { ...at(b), from: b.time - 4800 - HOUR }], never: [{ table: 1, hand: r.waits.never[0].hand, from: r.waits.never[0].from, to: r.waits.never[0].from + 3000, late: 2, refused: 0, ms: 3000, atLeast: true }] })
  assert.deepEqual(all.waits.map((x) => [x.ms, x.tries, Boolean(x.never)]), [[4800, 4, false], [3340, 3, false], [3000, undefined, true]], 'the longest first')
  // an app that counts the pause or the hold, that forgets a try or counts one that nobody noted is found out
  const wrong = (change) => { const l = structuredClone(list), d = l.find((x) => D(x) && x.ms === b.ms), p = l.find((x) => D(x) && x.ms === 550); change(d, p, l); return Object.keys(check(l).found) }
  const both = (l, d, ms) => { const h = l.find((x) => H(x) && x.hand === d.hand); h.actions.find((x) => x.ms === d.ms).ms = ms; d.ms = ms }
  assert.deepEqual(wrong(() => {}), []); for (const change of [(d, p, l) => both(l, d, d.ms + HOUR), (d, p, l) => both(l, p, p.ms + HOUR), (d, p, l) => both(l, d, d.lastMs), (d, p, l) => both(l, d, d.ms - 1500), (d) => { d.tries = 1 }, (d) => { d.tries = 5 }, (d, p) => { p.tries = 2 }]) assert.ok(wrong(change).includes('wrong-wait'), String(change))
  // written by an older version: nothing is claimed that it does not say. That these two took longer is known from the late answers before them, how long they took is not
  const old = check(asBefore(list)), told = joined([old]).times; assert.deepEqual(old.faults, []); assert.deepEqual([told.count, told.lastTryOnly, told.over, told.max], [taken.length, taken.length, 2, Math.max(...taken.map((d) => d.lastMs))]); assert.ok(told.max < 1500 && told.average < all.times.average)
  assert.deepEqual(old.waits.slow.map((x) => [x.hand, x.tries, x.atLeast, x.ms]), [[a.hand, 3, true, 3300], [b.hand, 4, true, 4785]]); assert.equal(old.waits.never.length, 1)
  // both kinds together, saved and joined, as in a run that an older version of the test has begun
  const saved = [r, old].map((x) => JSON.parse(JSON.stringify(x))), sum = joined(saved).times; assert.deepEqual([sum.count, sum.lastTryOnly, sum.over, sum.max], [2 * taken.length, taken.length, 4, 4800])
  const { waits, ...earlier } = saved[0]; assert.equal(joined([earlier]).times.lastTryOnly, taken.length, 'what an older version of this check has saved')
})

test('the times of a game with a seat of the user: its decisions are written down after the hand, and together they had as many tries as were noted', async () => {
  const plan = []; plan[1] = plan[2] = LATE; plan[3] = [400]; const luck = new Luck(3), play = (s) => { const t = s.view().tables[0], { turn } = t; if (turn && s.state === 'running') s.act({ table: 1, hand: turn.hand, revision: turn.revision, type: turn.canCheck ? 'check' : luck.below(2) ? 'call' : 'fold', amount: 0 }) }
  const list = await slowGame(plan, async ({ s }) => { const timer = setInterval(() => play(s), 1); try { await until('some hands', () => s.view().session.totals.hands >= 6) } finally { clearInterval(timer) } }, { you: true, seats: 3 }), r = check(list), slow = list.filter((x) => D(x) && x.ms > 1500)
  assert.deepEqual(r.faults, []); assert.deepEqual(slow.map((d) => [d.ms, d.tries, d.lastMs]), [[3400, 3, 400]]); assert.deepEqual(r.waits.slow.map((x) => [x.hand, x.ms, x.tries]), [[slow[0].hand, 3400, 3]]); assert.ok(list.some((x) => D(x) && x.by === 'you' && x.tries === null && x.lastMs === null))
  for (const change of [(d) => { d.tries = 2 }, (d) => { d.lastMs = d.ms + 1; d.ms -= 1 }]) { const l = structuredClone(list); change(l.find((x) => D(x) && x.ms === 3400)); assert.ok(check(l).found['wrong-wait'] > 0) }
  const old = check(asBefore(list)); assert.deepEqual(old.faults, []); assert.deepEqual([joined([old]).times.over, old.waits.slow.map((x) => [x.hand, x.ms, x.atLeast])], [1, [[slow[0].hand, 1500, true]]], 'at least one decision of this hand took longer')
})

// ---- wrong records

let good = null
/** The lines of three good sessions: a tournament that was paused and held, a cash game with straddle and rake, practice hands. Once for all cases. */
async function lines() {
  if (good) return good
  const dir = folder(), buttons = async (s) => { s.pause(); s.resume(); s.hold(1); const n = s.view().session.totals.hands; await until('hands beside a held table', () => s.view().session.totals.hands >= n + 8); s.release(1); await until('and after it', () => s.view().session.totals.hands >= n + 20) }
  good = {}
  for (const [key, config, hands, during] of [['cup', { mode: 'tournament', tables: 3, seats: 5, stackBB: 12, blinds: 'rising', levelHands: 4, payouts: 'top3', seed: 8 }, 120, buttons], ['cash', { mode: 'cash', tables: 3, seats: 6, stackBB: 40, straddle: true, rake: 5, rakeCap: 3, ante: 'each', seed: 9 }, 80], ['practice', { mode: 'practice', tables: 2, seats: 4, stackBB: 30, ante: 'big', seed: 4 }, 60]]) {
    const { name } = await played(dir, config, hands, { during }); good[key] = fs.readFileSync(path.join(dir, name + '.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l))
  }
  return good
}
const check = (list, options = { killed: false }) => { const a = new SessionAudit(); for (const x of list) a.line(typeof x === 'string' ? x : JSON.stringify(x)); return a.finish(options) }
const D = (x) => x.kind === 'decision', H = (x) => x.kind === 'hand', E = (code) => (x) => x.kind === 'event' && x.code === code
const find = (l, f, from = 40) => { const i = l.findIndex((x, i) => i >= from && f(x)); assert.ok(i >= 0, 'no such line in the good session'); return i }
/** The hand that the decision at this place belongs to. */
const handOf = (l, i) => l.find((x, j) => j > i && H(x) && x.table === l[i].table && x.hand === l[i].hand)

// Each case: what must be found, the session, and what is changed in its lines.
const CASES = [
  ['id-twice', 'cup', 'a decision written twice', (l) => { const i = find(l, D); l.splice(i, 0, l[i]) }],
  ['turn-twice', 'cup', 'the same action again with a new number', (l) => { const i = find(l, D); l.splice(i + 1, 0, { ...l[i], id: 999999 }) }],
  ['hand-twice', 'cup', 'a hand written twice', (l) => { const i = find(l, H); l.splice(i + 1, 0, l[i]) }],
  ['no-table', 'cup', 'a decision of a table that is not open', (l) => { l[find(l, D)].table = 4 }],
  ['no-table', 'cup', 'a hand of a table that is not open', (l) => { l[find(l, H)].table = 9 }],
  ['no-table', 'cup', 'an event of a table that is not open', (l) => { l[find(l, E('released'))].table = 0 }],
  ['wrong-table', 'cup', 'a decision that went to the table beside it', (l) => { const i = l.findIndex((x, j) => j > 40 && D(x) && l.slice(j + 1).find((y) => (D(y) || H(y)) && y.table === x.table % 3 + 1)?.hand === x.hand); l[i].table = l[i].table % 3 + 1 }],
  ['after-hand', 'cup', 'a decision that went to a table which was at a later hand', (l) => { const i = l.findIndex((x, j) => j > 40 && D(x) && l.slice(j + 1).find((y) => D(y) && y.table === x.table % 3 + 1)?.hand > x.hand); l[i].table = l[i].table % 3 + 1 }],
  ['wrong-table', 'cup', 'a decision that went to a table which was at an earlier hand', (l) => { const i = find(l, (x) => D(x) && x.table === 1 && x.hand > 6); l[i].table = 2; l[i].hand += 9 }],
  ['wrong-table', 'cup', 'a decision older than the one before it', (l) => { const i = find(l, (x) => D(x) && x.table === 2, 100); l[i].id = 1000000 }],
  ['wrong-cards', 'cup', 'decided with the cards of another player', (l) => { const i = find(l, D), h = handOf(l, i); l[i].cards = h.players.find((p) => p.seat !== l[i].seat).cards }],
  ['wrong-player', 'cup', 'the user is said to have decided', (l) => { l[find(l, D)].by = 'you' }],
  ['wrong-player', 'cup', 'a hand with a seat of the user in a game without one', (l) => { l[find(l, H)].you = 0 }],
  ['after-hand', 'cup', 'a decision that came when its hand was over', (l) => { const i = find(l, D), h = l.indexOf(handOf(l, i)); l.splice(h + 1, 0, { ...l[i], id: 999999 }) }],
  ['after-hand', 'cup', 'a decision of an older hand in the middle of the next one', (l) => { const i = find(l, (x, j) => D(x) && x.hand > 1 && x.board.length > 0); l[i].hand-- }],
  ['old-view', 'cup', 'decided for the board of the street before', (l) => { const d = l[find(l, (x) => D(x) && x.board.length === 4, 0)]; d.board = d.board.slice(0, 3) }],
  ['old-view', 'cup', 'decided for a pot without the last bet', (l) => { l[find(l, D)].pot -= 50 }],
  ['old-view', 'cup', 'decided for other blinds', (l) => { l[find(l, D)].bb *= 2 }],
  ['not-playing', 'cup', 'a decision while the game was paused', (l) => { const i = find(l, E('paused:user'), 0), j = l.findIndex((x, k) => k > i && D(x)); const [d] = l.splice(j, 1); l.splice(i + 1, 0, d) }],
  ['not-playing', 'cup', 'a decision of a table on hold', (l) => { const i = find(l, E('held:user'), 0), j = l.findIndex((x, k) => k > i && D(x) && x.table === 1); const [d] = l.splice(j, 1); l.splice(i + 1, 0, d) }],
  ['not-playing', 'cup', 'a hand after the stop', (l) => { const i = l.findLastIndex(H), [h] = l.splice(i, 1); l.splice(find(l, E('stopped'), 0) + 1, 0, h) }],
  ['too-late', 'cup', 'played after 1.6 seconds', (l) => { const i = find(l, D), h = handOf(l, i); h.actions.find((a) => a.ms === l[i].ms).ms = 1600; l[i].ms = l[i].lastMs = 1600 }],
  ['too-late', 'cup', 'the same in a history of an older version', (l) => { const i = find(l, D), h = handOf(l, i); h.actions.find((a) => a.ms === l[i].ms).ms = 1600; l[i].ms = 1600; for (const x of l) { delete x.tries; delete x.lastMs } }],
  ['wrong-wait', 'cup', 'a table that waited longer than its only try took', (l) => { const i = find(l, D), h = handOf(l, i); h.actions.find((a) => a.ms === l[i].ms).ms = 900; l[i].ms = 900 }],
  ['wrong-wait', 'cup', 'less was calculated, but no answer was too late', (l) => { l[find(l, D)].less = 1 }],
  ['bad-record', 'cup', 'a game that began with less than there is', (l) => { l[0].less = [0, 3] }],
  ['wrong-wait', 'cup', 'three tries, but no answer was refused', (l) => { l[find(l, D)].tries = 3 }],
  ['wrong-wait', 'cup', 'an answer that came too late is noted, but the decision has only one try', (l) => { const i = find(l, D); l.splice(i, 0, { kind: 'event', time: l[i].time, code: 'late:late', table: l[i].table, text: 'The solver was too slow' }) }],
  ['out-of-turn', 'cup', 'two players acted in the wrong order', (l) => { const { actions: a } = l[find(l, (x) => H(x) && x.actions.length > 4)];[a[1], a[2]] = [a[2], a[1]] }],
  ['out-of-turn', 'cup', 'an action on a later street than the table was at', (l) => { l[find(l, (x) => H(x) && x.actions.length > 3)].actions[0].street = 'flop' }],
  ['illegal-action', 'cup', 'a raise that is too small', (l) => { const h = l[find(l, (x) => H(x) && x.actions[0].type === 'raise' && !x.actions[0].allIn)], [a] = h.actions, d = l.find((x) => D(x) && x.ms === a.ms); a.amount = a.paid = d.amount = d.paid = h.bb + 1 }],
  ['illegal-action', 'cup', 'a check instead of an answer to the blind', (l) => { const [a] = l[find(l, (x) => H(x) && x.actions[0].type === 'fold')].actions, d = l.find((x) => D(x) && x.ms === a.ms); a.type = d.type = 'check' }],
  ['illegal-choice', 'cup', 'the solver listed a check where there was a bet', (l) => { const d = l[find(l, (x) => D(x) && x.type !== 'fold' && x.choices[0].type === 'fold')]; d.choices[0].type = 'check' }],
  ['not-decided', 'cup', 'an action that nobody has decided', (l) => { l.splice(find(l, D), 1) }],
  ['other-action', 'cup', 'the table raised more than was decided', (l) => { const d = l[find(l, (x) => D(x) && x.type === 'raise' && !x.allIn)]; d.amount -= 10; d.choices.find((x) => x.amount === d.amount + 10).amount -= 10 }],
  ['other-action', 'cup', 'the table folded where a call was decided', (l) => { l[find(l, (x) => D(x) && x.type === 'fold' && x.choices.length > 1)].type = 'call' }],
  ['wrong-payment', 'cup', 'a blind that was paid only in part', (l) => { const p = l[find(l, H)].players.find((x) => x.position === 'BB'); p.blind -= 5 }],
  ['wrong-payment', 'cash', 'a straddle that is not told', (l) => { l[find(l, (x) => H(x) && x.straddle)].straddle = 0 }],
  ['wrong-payment', 'cup', 'a call that cost less than the bet', (l) => { const h = l[find(l, (x) => H(x) && x.actions.some((a) => a.type === 'call'))], a = h.actions.find((x) => x.type === 'call'); a.paid--; l.find((x) => D(x) && x.ms === a.ms).paid-- }],
  ['wrong-blinds', 'cup', 'the blinds went up a hand too late', (l) => { const a = l.filter((x) => H(x) && x.table === 1), i = a.findIndex((h, j) => j && h.bb > a[j - 1].bb); a[i].bb = a[i - 1].bb; a[i].sb = a[i - 1].sb }],
  ['wrong-blinds', 'practice', 'an ante of another kind', (l) => { l[find(l, H)].anteType = 'each' }],
  ['wrong-start', 'cup', 'a player brought more chips than he had left', (l) => { const h = l[find(l, H)]; h.players[0].before += 100; h.players[0].stack += 100 }],
  ['wrong-start', 'cup', 'a player who was out sits at the table again', (l) => { const h = l[find(l, (x) => H(x) && x.players.length === 3)], seat = [0, 1, 2, 3, 4].find((i) => !h.players.some((p) => p.seat === i)); h.players.push({ ...h.players[0], seat, cards: [[0, 1], [2, 3], [4, 5]].find((c) => ![...h.board, ...h.players.flatMap((p) => p.cards)].some((x) => c.includes(x))) }) }],
  ['wrong-start', 'cash', 'nobody bought in again for a player without chips', (l) => { const h = l[find(l, (x) => H(x) && x.players.length === 6)]; h.players.pop() }],
  ['wrong-button', 'cup', 'the button stayed where it was', (l) => { const a = l.filter((x) => H(x) && x.table === 2 && x.players.length === 5); a[1].dealer = a[0].dealer }],
  ['wrong-button', 'cup', 'a wrong name for a seat', (l) => { const [a, b] = l[find(l, H)].players;[a.position, b.position] = [b.position, a.position] }],
  ['wrong-result', 'cup', 'one chip too many for the winner', (l) => { l[find(l, H)].players[0].stack++ }],
  ['wrong-result', 'cash', 'a rake that is too high', (l) => { l[find(l, (x) => H(x) && x.rake)].rake++ }],
  ['wrong-result', 'cup', 'another pot than the bets', (l) => { l[find(l, H)].pot += 10 }],
  ['wrong-result', 'cup', 'the pot went to another player', (l) => { const h = l[find(l, (x) => H(x) && x.winners.length === 1 && x.showdown)], [w] = h.winners, other = h.players.find((p) => p.seat !== w.seat); h.players.find((p) => p.seat === w.seat).stack -= w.amount; other.stack += w.amount; w.seat = other.seat }],
  ['wrong-ranking', 'cup', 'a wrong name for the best hand', (l) => { const h = l[find(l, (x) => H(x) && x.winners[0]?.hand === 'a pair')]; h.winners[0].hand = 'two pair' }],
  ['double-card', 'cup', 'a card in two hands', (l) => { const { players: [a, b] } = l[find(l, H)]; b.cards[0] = a.cards[0] }],
  ['double-card', 'cup', 'a card that does not exist', (l) => { l[find(l, H)].players[0].cards[0] = 52 }],
  ['wrong-board', 'cup', 'a card too many on the table', (l) => { const h = l[find(l, (x) => H(x) && x.board.length === 3)]; h.board.push([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].find((c) => ![...h.board, ...h.players.flatMap((p) => p.cards)].includes(c))) }],
  ['not-finished', 'cup', 'a hand told before its end', (l) => { const h = l[find(l, (x) => H(x) && x.showdown && !x.actions.some((a) => a.allIn) && x.actions.length > 8 && x.board.length === 5)]; const a = h.actions.pop(); l.splice(l.findIndex((x) => D(x) && x.ms === a.ms), 1) }],
  ['hand-missing', 'cup', 'a hand is missing', (l) => { const i = find(l, H), [h] = l.splice(i, 1); for (let j = i - 1; j >= 0; j--) if (D(l[j]) && l[j].table === h.table && l[j].hand === h.hand) l.splice(j, 1) }],
  ['hand-missing', 'cup', 'the end of a hand is missing', (l) => { l.splice(find(l, H), 1) }],
  ['wrong-tournament', 'cup', 'nobody was told who won a tournament', (l) => { l.splice(find(l, E('tournament'), 0), 1) }],
  ['wrong-tournament', 'cup', 'another winner than the one with the chips', (l) => { const e = l[find(l, E('tournament'), 0)], [, n] = /^Seat (\d)/.exec(e.text); e.text = e.text.replace(/\d/, n % 5 + 1) }],
  ['wrong-tournament', 'cup', 'a tournament ended although two players had chips', (l) => { const i = find(l, H, 0); l.splice(i + 1, 0, { kind: 'event', time: l[i + 1].time ?? l[i].endedAt, code: 'tournament', table: l[i].table, text: 'Seat 1 wins the tournament' }) }],
  ['wrong-solver', 'cup', 'decided by another version', (l) => { l[find(l, D)].mode = '5.12' }],
  ['wrong-solver', 'cup', 'played for chips where the prizes count', (l) => { l[find(l, D)].utility = 'chips' }],
  ['wrong-solver', 'cup', 'a practice opponent where the solver should sit', (l) => { l[find(l, D)].style = 'wild' }],
  ['wrong-choice', 'cup', 'an action that is not in the list of the solver', (l) => { const d = l[find(l, (x) => D(x) && x.choices.length > 2)]; d.choices = d.choices.filter((x) => x.type !== d.type || x.amount !== d.amount) }],
  ['wrong-choice', 'cup', 'an action the solver never takes', (l) => { const d = l[find(l, (x) => D(x) && x.choices.length > 2)], c = d.choices.find((x) => x.type === d.type && x.amount === d.amount), other = d.choices.find((x) => x !== c); other.share += c.share; c.share = 0 }],
  ['wrong-choice', 'cup', 'the value of another choice', (l) => { l[find(l, (x) => D(x) && x.type !== 'fold')].value += 1 }],
  ['wrong-choice', 'cup', 'the same choice twice', (l) => { const d = l[find(l, D)]; d.choices.push({ ...d.choices[0], share: 0 }) }],
  ['wrong-opponents', 'cup', 'a player who had folded counts as an opponent', (l) => { const d = l[find(l, (x) => D(x) && x.assumed.length === 2)], seat = [0, 1, 2, 3, 4].find((i) => i !== d.seat && !d.assumed.some((x) => x.seat === i)); d.assumed.push({ seat, permille: 500 }) }],
  ['broken-line', 'cup', 'half a line in the middle', (l) => { const i = find(l, D); l[i] = JSON.stringify(l[i]).slice(0, 90) }],
  ['bad-record', 'cup', 'a hand without its players', (l) => { delete l[find(l, H)].players }],
  ['bad-record', 'cup', 'a kind of line that nobody knows', (l) => { l[find(l, H)].kind = 'hands' }],
  ['bad-record', 'cup', 'the first line is missing', (l) => { l.shift() }],
  ['foreign-line', 'cup', 'a decision of another session', (l) => { l[find(l, D)].session = 'another' }],
  ['foreign-line', 'cup', 'a hand that did not come from the simulator', (l) => { l[find(l, H)].source = 'openpoker' }],
  ['lost-lines', 'cup', 'the history could not be saved for a long time', (l) => { l.splice(find(l, D), 0, { kind: 'note', text: 'Lines are missing here, because they could not be saved.' }) }],
  ['after-end', 'cup', 'something after the end', (l) => { l.push(l.at(-2)) }],
  ['no-end', 'cup', 'the session has no end', (l) => { l.pop() }],
  ['wrong-time', 'cup', 'a decision a minute before the one before it', (l) => { l[find(l, D)].time -= 60000 }],
  ['out-of-turn', 'cup', 'another seat acts in a hand that was not finished when the game was stopped', (l) => {
    const i = l.findLastIndex(H), { table, hand } = l[i], last = l.findLast((x) => D(x) && x.table === table && x.hand === hand)
    for (let k = l.length - 1; k >= i; k--) if (l[k].table === table && (D(l[k]) || H(l[k]))) l.splice(k, 1)
    last.seat = (last.seat + 1) % 5
  }],
  ['wrong-time', 'cup', 'a hand that began a minute after its first action', (l) => { const i = find(l, D), h = handOf(l, i), at = l[i].time; for (const x of l.slice(i + 1)) for (const k of ['time', 'startedAt', 'endedAt']) if (x[k] >= at) x[k] += 60000; h.startedAt = h.endedAt }],
  ['wrong-time', 'cup', 'a hand that began before the hand before it had ended', (l) => { l[find(l, (x) => H(x) && x.hand > 3)].startedAt -= 60000 }],
  ['wrong-event', 'cup', 'Resume without a pause', (l) => { l.splice(find(l, E('paused:user'), 0), 1) }],
  ['wrong-event', 'cup', 'a table went on that was not on hold', (l) => { l.splice(find(l, E('held:user'), 0), 1) }],
  ['wrong-totals', 'cup', 'a decision too many in the numbers at the end', (l) => { l.at(-1).totals.decisions++ }],
  ['wrong-totals', 'cup', 'a late answer that is not in the numbers', (l) => { const i = find(l, D); l.splice(i, 0, { kind: 'event', time: l[i].time, code: 'late:late', table: l[i].table, text: 'The solver was too slow' }) }],
  ['wrong-totals', 'cup', 'a game that ended, but nobody has stopped it', (l) => { l.splice(find(l, E('stopped')), 1) }],
  ['wrong-totals', 'cup', 'other times than those of the decisions', (l) => { l.at(-1).decisionTimes.p95++ }],
]

test('every kind of wrong record is noticed', async (t) => {
  const from = await lines(); for (const key of Object.keys(from)) assert.deepEqual(check(from[key]).faults, [], 'the unchanged session ' + key)
  assert.deepEqual([...new Set(CASES.map((c) => c[0]))].sort(), Object.keys(KINDS).sort(), 'there is a case for each kind'); assert.ok(CASES.length > 60)
  for (const [kind, key, name, change] of CASES) await t.test(kind + ': ' + name, () => { const l = structuredClone(from[key]); change(l); const r = check(l); assert.ok(r.found[kind] > 0, 'found only ' + JSON.stringify(r.found) + ' ' + JSON.stringify(r.faults.slice(0, 3))); assert.ok(r.classes[KINDS[kind][0]] > 0) })
})

test('whatever is changed in a record that says what happened, the check notices it', async () => {
  // Numbers that only describe how the solver worked (also the size of a raise that it did not choose), and words for people. Everything else in a line must be noticed when it is another.
  const FREE = /^(decision\.(samples|exact|close|learned|solverMs|waitMs|less|se|gap|method|risk|adapted(\.\d+)?|choices\.\d+\.(amount|value|share|se|noise|learned|also)|assumed\.\d+\.permille)|hand\.text|event\.text|session\.(startedAt|seed|build|from|config\..*)|end\.(audited\.(actions|sidePotHands|splitPots|allInHands)|decisionTimes\.(last|limit)|playedMs|time))$/
  // In a hand that was not finished these stand nowhere else.
  const ONCE = /^decision\.(time|(cards|board)\.\d)$/
  const from = await lines(), missed = {}, SEEN = { undefined: 0, preflop: 0, flop: 3, turn: 4, river: 5 }; let tried = 0      // cards that came after the last action were seen by nobody who decided
  const places = (x, at = []) => Object.entries(x).flatMap(([k, v]) => v !== null && typeof v === 'object' ? places(v, [...at, k]) : [[...at, k]])
  const other = (v, k) => /^time$|At$/.test(k) ? v + 60000 : typeof v === 'number' ? v + 1 : typeof v === 'boolean' ? !v : typeof v === 'string' ? 'x' + v : 7
  // Dealing a hand uses up a number, too, so the next one is often nobody's: the number of a decision becomes that of another decision. That the check of the tables is over ("checked") is a note that nothing depends on.
  /** Every value of these lines, one after the other, is made another one. */
  const sweep = (list, wanted, options) => {
    const texts = list.map((x) => JSON.stringify(x)); assert.deepEqual(check(texts, options).found, {})
    for (const i of wanted) for (const at of places(list[i])) {
      const name = list[i].kind + '.' + at.join('.'); if (at[0] === 'kind' || FREE.test(name) || (name === 'event.code' && list[i].code === 'checked') || (ONCE.test(name) && !handOf(list, i)) || (H(list[i]) && at[0] === 'board' && at[1] >= SEEN[list[i].actions.at(-1)?.street])) continue
      const x = structuredClone(list[i]), last = at.at(-1), inside = at.slice(0, -1).reduce((o, k) => o[k], x); inside[last] = name === 'decision.id' ? (list.find((d) => D(d) && d.id > x.id) || list.find(D)).id : other(inside[last], last); tried++
      if (!Object.keys(check(texts.toSpliced(i, 1, JSON.stringify(x)), options).found).length) { const what = name.replace(/\.\d+/g, '[]'); missed[what] = (missed[what] || 0) + 1 }
    }
  }
  const cut = from.cup.slice(0, find(from.cup, H, 60)); sweep(cut, cut.flatMap((x, i) => D(x) && !handOf(cut, i) ? i : []).slice(-3), { killed: true })
  // the first lines of each game: enough for hands of every street, and short enough to be checked a thousand times
  for (const [key, n] of [['cup', 130], ['cash', 110], ['practice', 90]]) sweep(from[key].slice(0, n), Array.from({ length: 12 }, (_, i) => 3 + i * 7), { killed: true })
  for (const f of [H, E('paused:user'), E('held:user'), E('tournament')]) { const i = find(from.cup, f, 0); sweep(from.cup.slice(0, i + 60), [i], { killed: true }) }
  sweep(from.cup, [from.cup.length - 1], { killed: false }); assert.ok(tried > 600, tried + ' values')
  assert.deepEqual(missed, {})
})

test('a hand of the user is written down when it is over: a pause that was pressed at its end is no fault, an action after the pause is one', async () => {
  const dir = folder(), { name } = await played(dir, { mode: 'cash', tables: 1, seats: 4, stackBB: 30, you: true, seed: 6 }, 12), list = fs.readFileSync(path.join(dir, name + '.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l))
  const h = list.findIndex((x, i) => i > 20 && H(x)), first = list.findIndex((x) => D(x) && x.hand === list[h].hand), { endedAt } = list[h]; assert.deepEqual(check(list).faults, [])
  const with_ = (time, code, back) => check([...list.slice(0, first), { kind: 'event', time, code, text: 'x', ...(back === 'released' ? { table: 1 } : {}) }, ...list.slice(first, h + 1), { kind: 'event', time: endedAt, code: back, text: 'x', ...(back === 'released' ? { table: 1 } : {}) }, ...list.slice(h + 1)]).found
  for (const [code, back] of [['paused:user', 'resumed'], ['held:user', 'released']]) { assert.deepEqual(with_(endedAt, code, back), {}, code); assert.ok(with_(list[first].time - 1, code, back)['not-playing'] > 0, code + ' before the hand') }
  const stop = list.findIndex(E('stopped')), last = list.findLastIndex(H), early = (time) => { const l = structuredClone(list), [x] = l.splice(stop, 1); l.splice(last, 0, { ...x, time }); return check(l).found }
  assert.deepEqual(early(list[last].endedAt), {}); assert.ok(early(list[last].endedAt - 1)['not-playing'] > 0)
})

test('a computer whose clock is set in the middle of the run makes no false alarm', async () => {
  const { cup } = await lines(), i = 300; assert.ok(cup[i].time ?? cup[i].endedAt)
  const set = (ms) => { const l = structuredClone(cup); for (const x of l.slice(i)) for (const k of ['time', 'startedAt', 'endedAt']) if (x[k]) x[k] -= ms; const r = check(l); assert.deepEqual(r.faults, []); return r.clockSet }
  assert.equal(set(3600000), 1); assert.equal(set(600), 0, 'half a second is what a computer corrects by itself')
})

test('the own ranking of hands agrees with the game, and names them right', () => {
  const luck = new Luck(99), deck = Array.from({ length: 52 }, (_, i) => i), order = (f, a, b) => Math.sign(f(a) - f(b)); let kinds = new Set()
  for (let n = 0; n < 60000; n++) {
    for (let i = 0; i < 9; i++) { const j = i + luck.below(52 - i);[deck[i], deck[j]] = [deck[j], deck[i]] }
    const board = deck.slice(4, 9), a = [deck[0], deck[1], ...board], b = [deck[2], deck[3], ...board]; kinds.add(kindOf(strength(a)))
    assert.equal(order(strength, a, b), order(EM.evaluate, a, b), a + ' / ' + b)
  }
  const cards = (text) => text.split(' ').map((c) => '23456789TJQKA'.indexOf(c[0]) * 4 + 'cdhs'.indexOf(c[1])), is = (text) => kindOf(strength(cards(text)))
  assert.deepEqual(['As Ks Qs Js Ts 2c 2d', '5h 4h 3h 2h Ah Kc Kd', '7c 7d 7h 7s 2c 2d 2h', '7c 7d 7h 2s 2c 2d Kh', 'As 9s 5s 3s 2s 4c 5d', '5h 4c 3h 2h Ah Kc Kd', 'Ah Kc Qd Jc Th 9s 9c', '7c 7d 7h 2s 3c Jd Kh', '7c 7d 3h 3s 2c 2d Kh', '7c 7d 3h 4s 9c Qd Kh', '7c 8d 3h 4s 9c Qd Kh'].map(is),
    ['a straight flush', 'a straight flush', 'four of a kind', 'a full house', 'a flush', 'a straight', 'a straight', 'three of a kind', 'two pair', 'a pair', 'a high card'])
  assert.ok(strength(cards('7c 7d 3h 3s 2c 2d Kh')) > strength(cards('7c 7d 3h 3s 2c 2d Qh'))); assert.ok(strength(cards('6h 5c 4h 3h 2h Kc Kd')) > strength(cards('5h 4c 3h 2h Ah Kc Kd')), 'the ace counts low in the smallest straight'); assert.ok(kinds.size >= 8)
})

test('a game in which the smaller pair wins is found out, although the function that both the game and the separate rules use says so', async () => {
  const { evaluate } = EM, dir = folder(), K = 15 ** 5; let found
  try { EM.evaluate = (cards) => { const v = evaluate(cards); return Math.floor(v / K) === 1 ? 3 * K - 1 - v : v }; await played(dir, { mode: 'practice', tables: 2, seats: 6, stackBB: 12, ante: 'each', seed: 21 }, 60); [found] = await auditFolder(dir) } finally { EM.evaluate = evaluate }
  assert.ok(found.faults.some((f) => f.kind === 'wrong-ranking' && /^the best hand is in seat \d/.test(f.text)), JSON.stringify(found.found)); assert.deepEqual(Object.keys(found.found), ['wrong-ranking'])
})

test('times: counted in whole milliseconds, joined from several sessions, exact at the edges', () => {
  const a = new Times(), b = new Times(); for (let i = 1; i <= 99; i++) a.add(i); b.add(1500.4); const all = new Times(JSON.parse(JSON.stringify(a))).join(new Times(JSON.parse(JSON.stringify(b))))
  assert.deepEqual(all.view(), { count: 100, average: 64.5, median: 50, p95: 95, p99: 99, max: 1500.4, over: 0 }); all.add(1501); assert.equal(all.view().over, 1); assert.equal(all.within(1), 1501); assert.deepEqual(new Times().view(), { count: 0, average: null, median: null, p95: null, p99: null, max: null, over: 0 })
  const c = new Times(); c.add(300, { old: true }); c.add(1499, { old: true, longer: true }); const both = new Times(JSON.parse(JSON.stringify(c))).join(all).view(); assert.deepEqual([both.count, both.max, both.over, both.lastTryOnly], [103, 1501, 2, 2])
})
