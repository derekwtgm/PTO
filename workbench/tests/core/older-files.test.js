'use strict'
// What 6.13 has written stays usable: its settings, its saved games and its histories. The files in fixtures/6.13 were written by the program 0.36.0 itself
// while it was tried out (chosen settings, a tournament, a cash game with a seat of the user, practice hands with 5.39); nothing in them is made by hand.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { createHash } = require('node:crypto')
const { Settings } = require('../../app/service/settings.js'), { Saves } = require('../../app/service/saves.js'), { History } = require('../../app/service/history.js'), { frames } = require('../../app/service/replay.js')
const { GameTable } = require('../../app/service/table.js'), { Session, defaults, validateConfig } = require('../../app/service/session.js')
const { BUILD, Luck, anything, think, session, until, needs, realSolver, FakeHistory } = require('./helpers.js')

const OLD = path.join(__dirname, 'fixtures/6.13'), TOURNAMENT = '2026-12-25_192113_2c29b14c', CASH = '2026-12-25_192125_4e9ca7e8', digest = (x) => createHash('sha256').update(x).digest('hex')
const dir = fs.mkdtempSync(path.join(process.env.EMW_TEST_DIR || os.tmpdir(), 'older-')); test.after(() => fs.rmSync(dir, { recursive: true, force: true })); let folders = 0
/** A copy of a folder of 6.13, or a new empty one. */
const copy = (name) => { const to = path.join(dir, 'f' + ++folders); if (name) fs.cpSync(path.join(OLD, name), to, { recursive: true }); else fs.mkdirSync(to); return to }

// ------------------------------------------------------------------ settings

const settings = (text, at = copy()) => { const file = path.join(at, 'settings.json'), log = []; if (text !== undefined) fs.writeFileSync(file, typeof text === 'string' ? text : JSON.stringify(text)); const open = () => new Settings({ dir: at, defaults, validateConfig, log: (t) => log.push(t) }); return { s: open(), open, log, read: () => JSON.parse(fs.readFileSync(file, 'utf8')) } }
const real = JSON.parse(fs.readFileSync(path.join(OLD, 'settings.json'), 'utf8'))

test('the settings of 6.13 are taken over as they are; new fields get their standard value', async () => {
  const { s, read, log } = settings(real); await s.flush(); assert.deepEqual([real.v, real.last.solver, real.profiles[0].config.solver, real.showCards], [1, '5.39', '5.40', false])
  assert.deepEqual(s.view(), { last: { ...defaults, ...real.last }, showCards: false, profiles: [{ name: 'Evening cash', config: { ...defaults, ...real.profiles[0].config } }], notice: null }, '5.39 was chosen on purpose, and what has a name stays as it is')
  assert.deepEqual([log, s.problem], [[], null]); assert.deepEqual(read(), { v: 2, last: { ...defaults, ...real.last }, showCards: false, profiles: [{ name: 'Evening cash', config: { ...defaults, ...real.profiles[0].config } }] }, 'written in the new form at once')
})

test('5.40 was the newest solver of 6.13: it becomes 5.41 once, the user is told, and can choose 5.40 again', async () => {
  const before = { ...real, last: { ...real.last, solver: '5.40', stackBB: 77 } }, { s, open, read } = settings(before); await s.flush()
  const v = s.view(); assert.deepEqual([v.last.solver, v.last.stackBB, v.profiles[0].config.solver], ['5.41', 77, '5.40']); assert.equal(v.notice, 'The table settings now use the new solver 5.41. If you want to play with an older solver again, you can choose it there. Settings that you saved with a name were not changed.')
  assert.deepEqual([read().v, read().last.solver], [2, '5.41']); await s.update({ showCards: true }); assert.equal(s.view().notice, v.notice, 'told until the next game'); await s.update({ last: { ...v.last, solver: '5.40' } }); assert.equal(s.view().notice, null)
  for (let i = 0; i < 2; i++) { const again = open(); await again.flush(); assert.deepEqual([again.view().last.solver, again.view().notice], ['5.40', null], 'a choice of the user in this version stays') }
  // a file from before 5.40, when there was only one solver, and the standard settings of 6.13
  for (const last of [{ tables: 3 }, { ...defaults, solver: '5.40' }]) { const x = settings({ v: 1, last }); await x.s.flush(); assert.equal(x.s.view().last.solver, '5.41'); assert.ok(x.s.view().notice); assert.equal(x.read().v, 2) }
  // nothing was saved yet: nothing to tell
  const fresh = settings(); await fresh.s.flush(); assert.deepEqual([fresh.s.view().last.solver, fresh.s.view().notice], ['5.41', null]); assert.throws(fresh.read, { code: 'ENOENT' })
})

test('settings of 6.13 that are damaged in part: the rest is taken over, and the file is not touched before the user has seen it', async () => {
  const bad = { ...real, last: { ...real.last, solver: '5.40', stackBB: 'many' } }, { s, read } = settings(bad); await s.flush(); assert.deepEqual([s.view().last.solver, s.view().last.stackBB, s.view().last.seats], ['5.41', 25, 6]); assert.match(s.problem.text, /^Some saved settings were not usable/); assert.deepEqual(read(), bad)
  await s.update({ last: s.view().last }); assert.equal(s.problem, null); assert.equal(read().v, 2)
})

// ------------------------------------------------------------------ saved games

const saves = (at) => new Saves({ dir: at, log() {}, take: () => null, busy: () => false })
/** A decision as 6.13 wrote it down. Since then it also says how many tries it took and how long the last one was. Here each one took one try; the user's own have neither. */
const asThen = ({ tries, lastMs, ...d }) => { assert.deepEqual([tries, lastMs], d.by === 'you' ? [null, null] : [1, d.ms]); return JSON.stringify(d) }

test('the saved games of 6.13 go on exactly as they did in 6.13, to the last chip of 60 more hands', async () => {
  const s = saves(copy('saves')), list = await s.list(), { games } = require(path.join(OLD, 'continued.json')); assert.deepEqual(list.map((g) => [g.id, g.text]), [[CASH, 'Cash game, 1 table, 6 players, 4 hands played'], [TOURNAMENT, 'Tournament, 1 table, 4 players, 12 hands played']]); assert.equal(games.length, 2)
  for (const { id, hands, from, to, round, lines: count, sha256, first } of games) {
    const saved = await s.open(id), config = validateConfig(saved.config), t = new GameTable({ id: 1, config, seed: saved.seed, build: BUILD, saved: saved.tables[0] }), luck = new Luck(saved.seed), lines = []; let n = 0
    assert.deepEqual([saved.hands, t.handNo, config.solver, config.adapt, config.players, config.stage, t.habits], [hands, from, '5.40', 'normal', null, null, null])
    while (t.handNo < to) {
      if (t.deal() === 'won') continue
      while (t.playing) {
        const ticket = t.issue(++n, 1000)
        if (t.yours) { const { type, amount } = anything(t.t, luck, 2); lines.push(asThen(t.play(ticket, type, amount, 1100))) } else lines.push(asThen(t.commit(ticket, { reply: think(ticket), waitMs: 1 }, 1050)))
      }
      lines.push(JSON.stringify(t.record()))
    }
    assert.equal(lines.find((l) => l.includes('"winners"')), first); assert.deepEqual([t.round, lines.length, digest(lines.join('\n'))], [round, count, sha256], id)
  }
})

test('a saved game of 6.13 is continued in a session and then saved in the new form; a newer form is refused', async () => {
  const at = copy('saves'), s = saves(at), saved = await s.open(TOURNAMENT), x = session(); x.s.start(saved.config, saved); await until(() => x.history.hands.length >= 5); x.s.stop()
  assert.equal(x.history.begun.at(-1).from, TOURNAMENT); assert.deepEqual(x.history.hands.slice(0, 5).map((h) => h.hand), [13, 14, 15, 16, 17]); const now = x.s.saved(); assert.equal(now.hands, 12 + x.history.hands.length); assert.deepEqual(now.config, { ...defaults, ...saved.config })
  const w = new Saves({ dir: at, log: (t) => { throw new Error(t) }, take: () => now, busy: () => false }); w.begin(TOURNAMENT); w.touch(); await w.flush(); const text = fs.readFileSync(path.join(at, TOURNAMENT + '.json'), 'utf8'); assert.ok(text.startsWith('{"format":"eightmax-workbench-save","version":2,'), text.slice(0, 80)); assert.equal((await w.open(TOURNAMENT)).hands, now.hands)
  fs.writeFileSync(path.join(at, TOURNAMENT + '.json'), text.replace('"version":2', '"version":3')); const later = saves(at); assert.match((await later.list()).find((g) => g.id === TOURNAMENT).text, /written by a newer version/); await assert.rejects(later.open(TOURNAMENT), { code: 'bad-save', message: 'This saved game was written by a newer version of EightMax Workbench and cannot be continued here. Nothing was changed.' })
})

test('the saved games of 6.13 with the real solver: every question and every answer is fine', needs, async (tt) => {
  const s = saves(copy('saves')), solver = await realSolver()
  for (const id of [TOURNAMENT, CASH]) {
    const saved = await s.open(id), history = new FakeHistory(), x = new Session({ solver, history }); x.start({ ...saved.config, speed: 'max' }, saved); const end = performance.now() + 100000, late = (e) => e.code === 'late:late'; let shown = null
    while (history.hands.length < 8) {      // the user only calls and checks
      const [t] = x.view().tables; assert.ok(performance.now() < end, 'too slow'); if (t.held?.code === 'too-slow') x.resume(); else assert.equal(t.held, null, JSON.stringify(t.held))      // other programs use this computer as well
      if (t.turn && t.turn !== shown) { const { hand, revision } = t; try { x.act({ table: 1, hand, revision, type: t.turn.canCheck ? 'check' : 'call', amount: 0 }) } catch (e) { if (e.name !== 'UserError') throw e } shown = t.turn }
      await new Promise((r) => setTimeout(r, 5))
    }
    x.stop(); assert.equal(x.view().session.totals.refused, 0); tt.diagnostic('late answers: ' + history.events.filter(late).length); assert.deepEqual(history.events.filter((e) => !['checked', 'stopped', 'released', 'resumed'].includes(e.code) && !late(e) && !/^(held|paused):?/.test(e.code)), []); assert.ok(history.decisions.every((d) => d.mode === '5.40' || d.by === 'you')); assert.equal(history.hands[0].hand, saved.tables[0].handNo + 1)
  }
  solver.killAll()
})

// ------------------------------------------------------------------ histories

test('the games in the history of 6.13 are listed, and all their hands are shown as 6.13 showed them', async () => {
  const h = new History({ dir: copy('history'), build: BUILD }), was = require(path.join(OLD, 'shown.json')), sessions = await h.sessions(), pictures = []; let hands = 0; assert.deepEqual(sessions, was.sessions)
  for (const { id } of sessions) for (const x of (await h.pastHands({ session: id, limit: 1000 })).hands) {
    const r = await h.record({ session: id, table: x.table, hand: x.hand }), all = frames(r.hand, r.decisions, r.config?.seats); hands++
    for (const { habits, ...f } of all) { assert.equal(habits, null); pictures.push(f) }
  }
  const sorted = (_, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a < b ? -1 : 1)) : x
  assert.deepEqual([hands, pictures.length, digest(JSON.stringify(pictures, sorted))], [was.hands, was.pictures, was.sha256])
})
