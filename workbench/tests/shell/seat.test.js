'use strict'
// The user plays a seat: through the whole service with the real solver, as the dashboard does it. On Linux; with EMW_WINE the
// Windows files under Wine.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), net = require('node:net'), path = require('node:path')
const { WINE, wait, until, programFolder, withFakePlatform, Service } = require('./helpers.js')
const LINUX = { skip: WINE ? 'only on Linux: Windows has no such signals' : false }

const app = programFolder(withFakePlatform), open = []
test.afterEach(async () => { for (const s of open.splice(0)) if (!s.exit) { s.child.stdin.end(); await s.ended } })
const SENTENCE = /^[A-Z0-9"].*[.…!]$/, CASH = { mode: 'cash', seats: 6, stackBB: 30, speed: 'max', you: true, seed: 4711 }
/** A service with an open dashboard in which the user sits at the table. */
async function sit(config = {}) {
  const s = await Service.start({ app }), stream = await s.stream(); open.push(s); await s.good('/api/session/start', { config: { ...CASH, ...config } }); return { s, stream, done: '' }
}
const table = (v) => v.tables[0], at = (t, more) => ({ table: 1, hand: t.turn.hand, revision: t.turn.revision, ...more }), key = (t) => t.turn.hand + ' ' + t.turn.revision
/** The table when it is the user's turn. A picture from before the last action does not count. */
const turn = (x) => x.stream.when('the user\'s turn', (v) => table(v)?.turn && key(table(v)) !== x.done, 15000).then(table)
const act = async (x, t, what = move(t)) => { await x.s.good('/api/table/act', at(t, what)); x.done = key(t) }
const refused = (r, status, code) => { assert.equal(r.status, status, r.text); assert.equal(r.json.code, code); assert.match(r.json.message, SENTENCE); return r.json.message }
const move = (t) => t.turn.canCheck ? { type: 'check', amount: 0 } : { type: 'call', amount: 0 }
const read = (dir) => fs.readdirSync(dir, { withFileTypes: true, recursive: true }).filter((f) => f.isFile()).map((f) => fs.readFileSync(path.join(f.parentPath, f.name), 'utf8')).join('\n')

test('the user\'s actions: carried out once, refused with a sentence when they do not fit', async () => {
  const x = await sit({ tables: 7 }), { s, stream } = x; let t = await turn(x); const v = await s.state()
  assert.deepEqual([v.session.state, v.session.config.tables, v.tables.length, v.settings.last.tables, v.settings.last.you, t.you, t.status], ['running', 1, 1, 7, true, 0, 'your-turn'], 'the number of tables that was chosen is remembered')
  // what cannot be a request of the page
  const good = at(t, move(t)), nothing = async (body, status, code) => { const before = (await s.state()).session.totals.decisions; refused(await s.post('/api/table/act', body), status, code); assert.equal((await s.state()).session.totals.decisions, before) }
  for (const wrong of [{ table: 0 }, { table: 11 }, { table: '1' }, { table: null }, { hand: 0 }, { hand: '1' }, { hand: 1.5 }, { revision: -1 }, { revision: '7' }, { revision: undefined }, { type: 'bet' }, { type: 'constructor' }, { type: null }, { type: ['fold'] }, { amount: -5 }, { amount: 2.5 }, { amount: '250' }, { amount: null }, { amount: 1e10 }]) await nothing({ ...good, ...wrong }, 400, 'bad-request')
  await nothing({}, 400, 'bad-request'); for (const wrong of [{ table: 0 }, { hand: null }, { revision: 'x' }]) refused(await s.post('/api/table/hint', { ...good, ...wrong }), 400, 'bad-request')
  // what the table does not allow
  await nothing({ ...good, table: 2 }, 409, 'no-table'); await nothing({ ...good, hand: good.hand + 1 }, 409, 'stale'); await nothing({ ...good, revision: good.revision + 1 }, 409, 'stale'); await nothing({ ...good, type: t.turn.canCheck ? 'call' : 'check' }, 409, 'illegal')
  if (t.turn.canRaise) { await nothing({ ...good, type: 'raise', amount: t.turn.minRaiseTo - 1 }, 409, 'illegal'); await nothing({ ...good, type: 'raise', amount: t.turn.maxRaiseTo + 1 }, 409, 'illegal'); await nothing({ ...good, type: 'raise' }, 409, 'illegal') }
  // a double click, five times
  for (let i = 0; i < 5; i++) {
    t = await turn(x); const body = at(t, move(t)), answers = await Promise.all([1, 2, 3].map(() => s.post('/api/table/act', body))); x.done = key(t); assert.deepEqual(answers.map((r) => r.status).sort(), [200, 409, 409]); for (const r of answers) if (r.status === 409) assert.ok(['not-your-turn', 'stale'].includes(r.json.code) && SENTENCE.test(r.json.message), r.text)
    const mine = (y) => y.actions.filter((a) => a.seat === 0).length, later = table(await s.state()); if (later.hand === body.hand) assert.equal(mine(later), mine(t) + 1)
  }
  // paused, held, stopped: the turn comes again, and nothing else is accepted in between
  t = await turn(x); await s.good('/api/session/pause'); const { turn: during } = table(await s.state()); await nothing(at(t, move(t)), 409, 'not-playing'); await s.good('/api/session/resume'); const again = await turn(x); assert.deepEqual([again.turn.hand, again.turn.revision, during === null || during.revision === t.turn.revision], [t.turn.hand, t.turn.revision, true])
  await s.good('/api/table/hold', { table: 1 }); await stream.when('held', (y) => y.session.state === 'paused'); await s.good('/api/session/resume'); await stream.when('goes on', (y) => table(y).status === 'your-turn'); t = await turn(x); assert.equal(t.turn.revision, again.turn.revision); await act(x, t); const last = await turn(x); await s.good('/api/session/stop'); await nothing(at(last, move(last)), 409, 'not-playing')
})

test('help from the solver: all choices, once, and for the present turn only', async () => {
  const x = await sit(), { s } = x, t = await turn(x); assert.equal(t.turn.hint, null)
  const both = await Promise.all([s.post('/api/table/hint', at(t)), s.post('/api/table/hint', at(t))]); assert.deepEqual(both.map((r) => r.json), [{ ok: true }, { ok: true }])
  const { turn: { hint } } = table(await s.state()); assert.equal(hint.state, 'ready'); assert.ok(hint.choices.length > 1 && hint.choices.every((c) => Number.isFinite(c.ev) && c.share >= 0)); assert.ok(Math.abs(hint.choices.reduce((n, c) => n + c.share, 0) - 100) < 1e-6); assert.ok(hint.choices.some((c) => c.type === hint.type && c.amount === hint.amount))
  await act(x, t, { type: hint.type, amount: hint.amount }); const late = await s.post('/api/table/hint', at(t)); assert.ok(['not-your-turn', 'stale'].includes(late.json.code)); refused(late, 409, late.json.code)
  // when the hand is over, the user's decision is in the history with what the solver thinks of it
  const { decisions } = await until('the hand is over', async () => { const { json } = await s.get('/api/history?limit=1000'), v = table(await s.state()); if (v.turn && !json.hands.length) await s.post('/api/table/act', at(v, move(v))); return json.hands.length && json }, 20000), mine = decisions.filter((d) => d.by === 'you'), first = mine.at(-1)
  assert.deepEqual([first.type, first.amount, first.ms, first.solverMs, first.waitMs], [hint.type, hint.amount, null, null, null]); assert.ok((first.samples > 0 || first.method === 'exact') && first.loss >= 0 && first.best && Number.isFinite(first.value)); const best = Math.max(...first.choices.map((c) => c.value)); assert.ok(Math.abs(best - first.value - first.loss) < 1e-9)
  const [head, ...rows] = (await s.get('/api/export/decisions.csv')).text.trim().split('\r\n'); assert.ok(head.includes(',Decided by,Way of deciding,How often (%),Best choice,Estimated loss,Calculation,')); assert.equal(rows.filter((r) => r.includes(',you,EightMax 5.41,')).length, mine.length); assert.ok(rows.some((r) => r.includes(',solver,EightMax 5.41,')))
})

test('the last hand is kept, also when Stop, Pause, the emergency key or Exit come right at its end, while the solver still looks at it', async () => {
  // Two players: when the user folds, the hand is over at once. The review of the solver needs longer than the next request.
  const over = async (x) => { for (;;) { const t = await turn(x); if (!t.turn.canCheck) return act(x, t, { type: 'fold' }); await act(x, t) } }
  const saved = (s) => { const [f] = fs.readdirSync(path.join(s.data, 'saves')); return JSON.parse(fs.readFileSync(path.join(s.data, 'saves', f), 'utf8')).hands }, kept = (s) => read(path.join(s.data, 'history')).split('\n').filter((l) => l.startsWith('{"kind":"hand"')).length
  for (const how of ['stop', 'pause', 'emergency', 'exit']) {
    const x = await sit({ seats: 2 }), { s } = x; await over(x); await turn(x); await over(x)
    if (how === 'exit') { s.send({ op: 'quit' }); const began = performance.now(), { code, at: ended } = await s.ended; assert.equal(code, 0); assert.ok(ended - began < 2000) } else if (how === 'emergency') { s.send({ op: 'emergency', source: 'hotkey' }); await s.event('status', (e) => e.state === 'emergency') } else await s.good('/api/session/' + how)
    const hands = how === 'exit' ? 2 : (await s.state()).session.totals.hands; assert.ok(hands >= 2); if (how !== 'exit') { const { saves } = (await s.get('/api/saves')).json; assert.deepEqual(saves.map((g) => g.hands), [hands], how); await until('in the file', () => kept(s) === hands, 5000) } assert.equal(saved(s), hands, how); assert.equal(kept(s), hands, how)
  }
})

test('while a hand is played, nothing that leaves the service tells the cards of the others or what they decided', async () => {
  const x = await sit(), { s, stream } = x, hands = [], CARD = (c) => '23456789TJQKA'[c >> 2] + 'cdhs'[c % 4], known = new Set(), clean = (v) => { const { performance: _, ...rest } = v; return JSON.stringify(rest) }
  // two cards as a list of numbers or as a cell of the table, never a part of a board
  const forms = (two) => [two, [two[1], two[0]]].flatMap(([a, b]) => ['[' + a + ',' + b + ']', CARD(a) + CARD(b), ',' + CARD(a) + ' ' + CARD(b) + ',', '"' + CARD(a) + ' ' + CARD(b) + '"']), asked = ['/api/state', '/api/sessions', '/api/saves', '/api/history?limit=1000', '/api/history?table=1&limit=1000', '/api/hands?limit=1000', '/api/hands?table=1', '/api/export/decisions.csv', '/api/export/session.json']
  /** Everything that somebody could read at this moment. */
  const everything = async (hand) => {
    const out = [], { json: v } = await s.get('/api/state'); assert.equal(table(v).hand, hand); assert.ok(table(v).turn, 'the hand goes on while everything is read'); out.push(clean(v)); for (const where of asked.slice(1)) out.push((await s.get(where)).text)
    out.push((await s.get('/api/hands?session=' + v.session.id + '&limit=1000')).text); refused(await s.get('/api/replay?table=1&hand=' + hand), 404, 'no-hand'); refused(await s.get('/api/replay?session=' + v.session.id + '&table=1&hand=' + hand), 404, 'no-hand')
    const { decisions, hands: list } = JSON.parse(out[3]); assert.ok(decisions.every((d) => d.hand < hand) && list.every((h) => h.hand < hand)); assert.equal(JSON.parse(out[0]).tables[0].decision, null); return [...out, read(s.data), s.log, JSON.stringify(s.events)].join('\n')
  }
  // the user stays in as often as possible, so that hands of every length are among them, and asks the solver now and then
  for (let n = 0; n < 60 && hands.length < 14; n++) {
    const t = await turn(x), { hand } = t; let h = hands.at(-1)
    if (h?.hand !== hand) { hands.push(h = { hand, text: '', from: stream.states.length }) }
    assert.deepEqual(t.seats.map((p) => p.cards === null), t.seats.map((p) => p.seat !== 0)); assert.equal(t.decision, null)
    if (n % 3 === 0) await s.good('/api/table/hint', at(t)); h.text += await everything(hand); await act(x, t, n % 11 === 10 ? { type: t.turn.canCheck ? 'check' : 'fold' } : move(t))
  }
  // Afterwards everything is told, and with that it is looked for in what was said before. The last hand goes on, so its record does not exist.
  await turn(x); hands.pop(); assert.ok(hands.length >= 5, hands.length + ' hands'); const { decisions } = (await s.get('/api/history?limit=1000')).json; await until('written', () => read(path.join(s.data, 'history')).includes('"hand":' + hands.at(-1).hand + ','), 3000); const later = read(s.data) + (await s.get('/api/export/decisions.csv')).text; let looked = 0
  for (const h of hands) {
    const { frames } = (await s.get('/api/replay?table=1&hand=' + h.hand)).json, others = frames[0].seats.filter((p) => p.seat !== 0); assert.ok(others.every((p) => p.cards.length === 2)); const theirs = decisions.filter((d) => d.hand === h.hand && d.by === 'solver'); assert.ok(theirs.length || frames.at(-1).actions.every((a) => a.seat === 0))
    const during = h.text + stream.states.filter((v) => table(v)?.hand === h.hand && !table(v).result).map(clean).join('\n'); for (const p of others) { const own = forms(p.cards); if (own.some((f) => known.has(f))) continue; looked++; assert.ok(own.some((f) => later.includes(f)), 'these cards are found where they may be'); for (const f of own) assert.ok(!during.includes(f), 'hand ' + h.hand + ' told ' + f + ' too early') }
    for (const d of theirs) assert.ok(!new RegExp('"id":' + d.id + '[,}]').test(during.replaceAll('"tables":[{"id":1,', '')), 'decision ' + d.id + ' of hand ' + h.hand + ' was told too early')
    // on the page nobody's cards are seen after the hand either, when they were not shown
    for (const v of stream.states) if (table(v)?.hand === h.hand && table(v).result) for (const p of table(v).seats) if (p.seat !== 0 && (p.folded || !table(v).result.showdown)) assert.equal(p.cards, null)
    for (const p of frames[0].seats) for (const f of forms(p.cards)) known.add(f)
  }
  assert.ok(looked >= hands.length * 4, looked + ' pairs of cards were looked for')
  // closed in the middle of a hand: its decisions are lost, and never told
  const { hand } = await turn(x); s.child.stdin.end(); await s.ended; const kinds = read(path.join(s.data, 'history')).trim().split('\n').map((l) => JSON.parse(l)); assert.ok(kinds.length > 20 && !kinds.some((l) => ['hand', 'decision'].includes(l.kind) && l.hand === hand)); assert.ok(!/"cards"|\[\d+,\d+\]/.test(s.log))
})

test('a page that has given up waiting: its action is not carried out later, and no game goes on behind the user\'s back', LINUX, async () => {
  const x = await sit({ seats: 2 }), { s } = x, t = await turn(x), { decisions } = (await s.state()).session.totals
  /** Asks while the service stands still, as on a PC that is much too busy, and leaves before it goes on. */
  const giveUp = async (where, body) => {
    const socket = net.connect(s.port, '127.0.0.1'), text = JSON.stringify(body); await new Promise((r) => socket.once('connect', r)); await wait(50); s.child.kill('SIGSTOP'); await wait(50)
    socket.write('POST ' + where + ' HTTP/1.1\r\nHost: 127.0.0.1:' + s.port + '\r\nAuthorization: Bearer ' + s.token + '\r\nContent-Type: application/json\r\nContent-Length: ' + Buffer.byteLength(text) + '\r\n\r\n' + text); await wait(50); socket.destroy(); await wait(150); s.child.kill('SIGCONT'); await until('noticed', () => s.log.includes(where + ' was not carried out') || /given up waiting/.test(s.log.slice(mark)), 5000).catch(() => {}); mark = s.log.length; await wait(150)
  }
  let mark = s.log.length; await giveUp('/api/table/act', at(t, move(t))); const v = await s.state(); assert.equal(v.session.totals.decisions, decisions); assert.equal(table(v).turn.revision, t.turn.revision, 'still the user\'s turn')
  await until('a hand is over', async () => { const y = await s.state(); if (table(y).turn) await s.post('/api/table/act', at(table(y), { type: table(y).turn.canCheck ? 'check' : 'fold' })); return y.session.totals.hands > 0 }, 20000); await s.good('/api/session/stop'); const [{ id }] = (await s.get('/api/saves')).json.saves
  mark = s.log.length; await giveUp('/api/save/continue', { id }); assert.equal((await s.state()).session.state, 'stopped'); await s.good('/api/save/continue', { id }); assert.equal((await s.state()).session.state, 'running'); assert.match(s.log, /given up waiting/)
})
