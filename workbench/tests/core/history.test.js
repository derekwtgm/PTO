'use strict'
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path')
const { History, cards } = require('../../app/service/history.js'), { PreflopStats } = require('../../app/service/stats.js')
const old = require('./fixtures/stats-6.10.cjs'), { play } = require('./hands.js')

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'emw-history-')); test.after(() => fs.rmSync(root, { recursive: true, force: true }))
let made = 0
const folder = () => path.join(root, 'h' + ++made)
const begin = (h, over = {}) => h.begin({ id: 'ab12cd34-0000-4000-8000-000000000000', source: 'simulator', startedAt: Date.parse('2026-12-22T10:00:00Z') + made * 1000, seed: 5, config: { tables: 1 }, ...over })

/** Real hands with made-up decisions, as the session records them. */
function record(h, hands, table = 1, seats = 8, config = {}) {
  const all = []
  play({ id: table, seed: 21, hands, config: { seats, stackBB: 30, ...config } }, (hand, decisions) => { for (const d of decisions) h.add(d); h.hand(hand); all.push(...decisions) })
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
  const rows = csv(h.exportCsv().slice(1)); assert.equal(rows[0][0], 'Time (UTC)'); assert.equal(rows.length, all.length + 2); assert.ok(rows.every((r) => r.length === rows[0].length))
  assert.equal(rows.at(-1)[6], 'A "quoted", name\nwith a line'); assert.equal(rows.at(-1)[17], '5.12 % of prizes'); assert.equal(rows[1][7], cards(all[0].cards)); assert.equal(Number(rows[1][5]), all[0].seat + 1); all.forEach((d, i) => assert.equal(rows[i + 1][14], String(Math.round(d.ms))))
  assert.equal(cards([0, 51, 34, 13]), '2c As Th 5d')
  // the first raise of a round after the flop is a bet, also in the list of choices
  const open = (d) => d.street !== 'preflop' && d.choices.some((c) => c.type === 'check'), words = all.map((d) => d.type === 'raise' && open(d) ? 'bet' : d.type)
  assert.deepEqual(rows.slice(1, -1).map((r) => r[10]), words); assert.ok(words.includes('bet') && words.includes('raise'), String(new Set(words)))
  all.forEach((d, i) => { const said = rows[i + 1][18].split('; ').map((x) => x.split(/[ :]/)[0]); assert.deepEqual(said, d.choices.map((c) => c.type !== 'raise' ? c.type : d.allIn && d.type === 'raise' && c.amount === d.amount ? 'all-in' : open(d) ? 'bet' : 'raise')) })
  // the columns of 6.12 and 6.13 stay where they were, the new ones stand behind them
  assert.deepEqual(rows[0], ['Time (UTC)', 'Source', 'Table', 'Hand', 'Street', 'Seat', 'Position', 'Own cards', 'Board', 'Pot (BB)', 'Action', 'Bet total (BB)', 'Paid (BB)', 'All-in', 'Decision time (ms)', 'Calculated hands', 'Close decision', 'Estimated value', 'All choices', 'Decided by', 'Way of deciding', 'How often (%)', 'Best choice', 'Estimated loss',
    'Calculation', 'Standard error', 'Distance from the solution (% of pot)', 'In the learned strategy (%)', 'Adjusted to seats', 'Risk with prizes', 'Practice opponent', 'Tries'])
  all.forEach((d, i) => { const share = d.choices.find((c) => c.type === d.type && c.amount === d.amount).share / 10; assert.deepEqual(rows[i + 1].slice(19, 24), ['solver', 'EightMax 5.41', String(share), '', '']); assert.deepEqual([...rows[i + 1][18].matchAll(/ \(([\d.]+) %\)(?:;|$)/g)].map((m) => Number(m[1])), d.choices.map((c) => c.share / 10)) })
  // no cell may be read as a formula by a spreadsheet; numbers such as -4.25 are fine
  for (const r of rows.slice(1)) for (const c of r) assert.ok(!/^[=+@]|^-[^\d]/.test(c), c)
})

test('the table download tells the user\'s own decisions from those of the solver, and leaves empty what does not exist', () => {
  const h = new History(); begin(h); const all = record(h, 200, 1, 6, { you: true, stackBB: 200 }), rows = csv(h.exportCsv().slice(1)), column = (name) => rows[0].indexOf(name), own = all.filter((d) => d.by === 'you'), bb = (x, d) => (x / d.bb).toFixed(2) + ' BB'
  assert.equal(rows.length, all.length + 1); assert.ok(own.some((d) => d.value === null) && own.some((d) => d.loss > 0) && own.some((d) => d.loss === 0) && own.length < all.length, 'reviewed, failed and those of the others')
  let bets = 0
  all.forEach((d, i) => {
    const at = (name) => rows[i + 1][column(name)], open = d.street !== 'preflop' && (d.canCheck || d.choices.some((c) => c.type === 'check'))
    assert.equal(at('Decided by'), d.by); assert.equal(at('Action'), d.type === 'raise' && open ? 'bet' : d.type); if (d.by === 'you' && at('Action') === 'bet' && d.value === null) bets++
    if (d.by !== 'you') return assert.deepEqual([at('Best choice'), at('Estimated loss')], ['', ''])
    assert.deepEqual([at('Decision time (ms)'), at('Tries')], ['', ''], 'the time the user takes is nowhere')
    if (d.value === null) assert.deepEqual(['Calculated hands', 'Close decision', 'Estimated value', 'All choices', 'How often (%)', 'Best choice', 'Estimated loss'].map(at), ['', '', '', '', '', '', ''], 'a review that failed')
    else { assert.equal(at('Best choice'), (d.best.type !== 'raise' ? d.best.type : d.best.allIn || (d.allIn && d.type === 'raise' && d.best.amount === d.amount) ? 'all-in' : open ? 'bet' : 'raise') + (d.best.amount ? ' ' + d.best.amount / 100 + ' BB' : '')); assert.equal(at('Estimated loss'), bb(d.loss, d)); assert.equal(at('Calculated hands'), String(d.samples)); assert.equal(at('How often (%)'), String(d.choices.find((c) => c.type === d.type && c.amount === d.amount).share / 10)) }
  })
  assert.ok(bets > 0, 'also a bet whose review failed is called a bet')
})

test('the table download calls an all-in so: the own one of the user, that of the solver, and the best choice of a review', () => {
  const h = new History(); begin(h); const one = record(h, 1)[0], shape = (c) => ({ ev: 1, share: 0, ...c }), base = { ...one, by: 'you', street: 'preflop', canCheck: false, value: 100, loss: 20, bb: 100, utility: 'chips', evUnit: 'bb', choices: [{ type: 'fold', amount: 0, value: 0, share: 500 }, { type: 'raise', amount: 300, value: 50, share: 0 }, { type: 'raise', amount: 2500, value: 120, share: 500 }].map(shape) }
  const said = (d) => { h.add({ ...base, ...d }); const rows = csv(h.exportCsv().slice(1)), at = (name) => rows.at(-1)[rows[0].indexOf(name)]; return [at('Action'), at('All-in'), at('Best choice'), at('All choices')] }
  const names = (last) => 'fold: 0.00 BB (50 %); raise 3 BB: 0.50 BB (0 %); ' + last + ' 25 BB: 1.20 BB (50 %)'
  assert.deepEqual(said({ type: 'fold', amount: 0, allIn: false, best: { type: 'raise', amount: 2500, allIn: true } }), ['fold', 'no', 'all-in 25 BB', names('all-in')], 'the user folded, and all-in was the best')
  assert.deepEqual(said({ type: 'raise', amount: 2500, allIn: true, best: { type: 'raise', amount: 2500, allIn: true } }), ['raise', 'yes', 'all-in 25 BB', names('all-in')])
  assert.deepEqual(said({ by: 'solver', best: undefined, loss: undefined, type: 'raise', amount: 2500, allIn: true }), ['raise', 'yes', '', names('all-in')], 'the solver itself')
  // where nothing tells which bet was all-in, as in the files of older versions, it is a raise as before; a call that is all-in is no raise
  assert.deepEqual(said({ type: 'fold', amount: 0, allIn: false, best: { type: 'raise', amount: 2500 } }), ['fold', 'no', 'raise 25 BB', names('raise')])
  assert.deepEqual(said({ by: 'solver', best: undefined, loss: undefined, type: 'call', amount: 0, allIn: true }).slice(0, 3), ['call', 'yes', '']); assert.equal(said({ by: 'solver', best: undefined, loss: undefined, type: 'call', amount: 0, allIn: true })[3], names('raise'))
})

test('the table download: the time of a decision is that of all its tries, and beside it stands how many there were', () => {
  const h = new History(); begin(h); const all = record(h, 3); h.add({ ...all[0], ms: 3331.7, tries: 3, lastMs: 331.7 }); const rows = csv(h.exportCsv().slice(1)), at = (name) => rows.at(-1)[rows[0].indexOf(name)]
  assert.deepEqual([at('Decision time (ms)'), at('Tries')], ['3332', '3'])
})

test('the table download of the old way of deciding, of prizes and of records without the new fields', () => {
  const h = new History(); begin(h); const all = record(h, 10, 1, 8, { solver: '5.39' }), prizes = record(h, 20, 2, 6, { mode: 'tournament', payouts: 'top3', stackBB: 20 }), { by, mode, learned, assumed, tries, lastMs, ...older } = all[0]
  h.add({ ...older, choices: older.choices.map(({ share, ...c }) => c) }); const rows = csv(h.exportCsv().slice(1)), column = (name) => rows[0].indexOf(name)
  for (const r of rows.slice(1, all.length + 1)) { assert.deepEqual(r.slice(19), ['solver', 'EightMax 5.39', '', '', '', ...new Array(7).fill(''), '1']); assert.doesNotMatch(r[column('All choices')], /%/) }
  for (const r of rows.slice(all.length + 1, -1)) { assert.match(r[column('Estimated value')], /^-?\d+\.\d\d % of prizes$/); assert.match(r[column('All choices')], /^\w+( [\d.]+ BB)?: -?\d+\.\d\d % of prizes \([\d.]+ %\)/) }
  assert.equal(rows.length, all.length + prizes.length + 2); assert.deepEqual(rows.at(-1).slice(19), ['solver', '', '', '', '', ...new Array(8).fill('')], 'also the number of tries is not known'); assert.deepEqual(rows.at(-1).slice(0, 19), rows[1].slice(0, 19))
})

test('the table download tells how solver 5.41 has calculated, to whom it has adjusted, and which player is a practice opponent', () => {
  const h = new History(); begin(h); const chips = record(h, 60, 1, 6, { adapt: 'own', adaptZ: 0, adaptLeast: 1, players: ['solver', 'wild', '5.40', 'solver', 'folds', '5.39'] }), prizes = record(h, 40, 2, 2, { stackBB: 10, stage: { prizes: [60, 40], others: [] } }), all = [...chips, ...prizes], rows = csv(h.exportCsv().slice(1)), met = {}
  const HOW = { played: 'hands played to their end', solved: 'river solved', exact: 'exact', learned: 'only one choice', style: 'none' }
  all.forEach((d, i) => {
    const at = (name) => rows[i + 1][rows[0].indexOf(name)], mine = d.choices.find((c) => c.type === d.type && c.amount === d.amount), unit = (x) => d.utility === 'ICM' ? (x / 100).toFixed(2) + ' % of prizes' : (x / d.bb).toFixed(2) + ' BB'; met[d.method] = (met[d.method] || 0) + 1; if (d.adapted?.length) met.adapted = (met.adapted || 0) + 1
    if (d.mode !== '5.41') return assert.deepEqual(rows[i + 1].slice(24), [...new Array(7).fill(''), String(d.tries)])
    assert.deepEqual([at('Calculation'), at('In the learned strategy (%)'), at('Adjusted to seats'), at('Risk with prizes'), at('Practice opponent')], [HOW[d.method], String(mine.learned / 10), d.adapted.map((seat) => seat + 1).join(' '), d.utility === 'ICM' ? String(d.risk) : '', d.style || ''])
    assert.equal(at('Standard error'), d.style ? '' : unit(mine.se)); assert.equal(at('Distance from the solution (% of pot)'), d.method === 'solved' ? String(Math.round(d.gap * 1e4) / 100) : '')
    if (d.style) { assert.deepEqual([at('Calculated hands'), at('Close decision'), at('Estimated value')], ['', '', ''], 'nothing was calculated'); assert.match(at('All choices'), /^[\w-]+( [\d.]+ BB)? \([\d.]+ %\)(; [\w-]+( [\d.]+ BB)? \([\d.]+ %\))*$/) }
  })
  for (const k of ['played', 'solved', 'exact', 'style', 'undefined', 'adapted']) assert.ok(met[k] >= 3, k + ': ' + JSON.stringify(met))
  const j = JSON.parse(JSON.stringify(h.exportJson())); assert.deepEqual(j.decisions, JSON.parse(JSON.stringify(h.decisions.all())), 'the other download has all of it'); assert.ok(j.decisions.some((d) => d.style === 'wild') && j.decisions.some((d) => d.adapted?.length) && j.decisions.some((d) => d.risk > 1))
})

test('the session download is complete and readable', () => { const h = new History({ build: 'b1' }); begin(h); record(h, 5); const j = JSON.parse(JSON.stringify(h.exportJson({ note: 1 }))); assert.equal(j.format, 'eightmax-workbench-session'); assert.equal(j.session.build, 'b1'); assert.equal(j.hands.length, 5); assert.equal(j.note, 1); assert.equal(j.statistics.bySeat.length, 8) })

test('a full file is followed by the next one, and nothing of the session is missing', async () => {
  const dir = folder(), h = new History({ dir, build: 'abc', limits: { file: 30000 } }); begin(h); const all = record(h, 60); h.end({ totals: { hands: 60 } }); await h.flush(); assert.equal(h.problem, null)
  const files = fs.readdirSync(dir), base = files.find((f) => !/-\d+\.jsonl$/.test(f.slice(18))).replace('.jsonl', ''); assert.ok(files.length > 11, 'more than nine parts, or the order by number is not tested: ' + files.length)
  const parts = files.map((_, i) => fs.readFileSync(path.join(dir, base + (i ? '-' + (i + 1) : '') + '.jsonl'), 'utf8')), read = parts.map((t) => t.trim().split('\n').map((l) => JSON.parse(l)))
  parts.forEach((t, i) => assert.ok(t.length <= 30200, 'part ' + (i + 1) + ' has ' + t.length))
  read.forEach((l, i) => { assert.deepEqual([l[0].kind, l[0].part, l[0].build, l[0].seed], ['session', i + 1, 'abc', 5], 'each part can be read on its own'); if (i < read.length - 1) assert.deepEqual(l.at(-1), { kind: 'note', text: 'This file is full. The session goes on in part ' + (i + 2) + '.' }) })
  const l = read.flat(); assert.deepEqual(l.filter((x) => x.kind === 'decision').map(({ kind, ...d }) => d), JSON.parse(JSON.stringify(all))); assert.equal(l.filter((x) => x.kind === 'hand').length, 60); assert.equal(l.at(-1).kind, 'end')
  assert.equal(l.filter((x) => x.kind === 'end').length, 1)
})

test('a very long session keeps its newest parts and never the one that is being written', async () => {
  const dir = folder(), h = new History({ dir, limits: { file: 20000, folder: 70000 } }); begin(h)
  let most = 0
  for (let i = 0; i < 120; i++) { record(h, 1); await h.flush(); most = Math.max(most, fs.readdirSync(dir).reduce((n, f) => n + fs.statSync(path.join(dir, f)).size, 0)) }
  h.end({}); await h.flush(); const numbers = fs.readdirSync(dir).map((f) => Number(/-(\d+)\.jsonl$/.exec(f.slice(18))?.[1] || 1)).sort((a, b) => a - b)
  assert.ok(numbers.at(-1) > 12, numbers.join()); assert.equal(numbers.length, 3); assert.ok(most > 50000 && most <= 70000, 'never more than the limit: ' + most); assert.deepEqual(numbers, numbers.map((_, i) => numbers.at(-1) - numbers.length + 1 + i), 'the newest parts, without a gap')
  assert.equal(h.problem, null); assert.ok(fs.readdirSync(dir).some((f) => fs.readFileSync(path.join(dir, f), 'utf8').includes('"kind":"end"')))
})

test('the oldest files make room, and nothing else in the folder is touched', async () => {
  const dir = folder(); fs.mkdirSync(dir); const put = (n) => fs.writeFileSync(path.join(dir, n), 'x'.repeat(1000))
  const ours = Array.from({ length: 9 }, (_, i) => '2026-01-0' + (i + 1) + '_120000_0000000' + i + '.jsonl'), foreign = ['my notes.txt', '2026-01-01_120000_00000000.jsonl.bak', 'x2026-01-01_120000_00000000.jsonl']; [...ours, ...foreign].forEach(put)
  const h = new History({ dir, limits: { file: 20000, folder: 24500 } }); begin(h); record(h, 1, 1, 8, { solver: '5.40' }); await h.flush(); const left = fs.readdirSync(dir); assert.deepEqual(left.filter((f) => f.startsWith('2026-01') && f.endsWith('.jsonl')).sort(), ours.slice(-4)); for (const f of foreign) assert.ok(left.includes(f)); assert.equal(left.length, 8)
})

test('what the user has played, or a bot on its platform, stays when the app fills the whole room with games it plays by itself; only when nothing else is left do the oldest of them go', async () => {
  const dir = folder(), h = new History({ dir, limits: { file: 40000, folder: 240000 } }), game = (n, over) => { begin(h, { id: 'ab12cd3' + n + '-0000-4000-8000-000000000000', startedAt: Date.parse('2026-12-0' + n + 'T10:00:00Z'), ...over }) }, MINE = { config: { tables: 1, you: true } }
  const left = async () => (await h.sessions()).map((s) => Number(s.id[7])).sort().join(''), room = () => h.events.all().filter((e) => e.code === 'room').map((e) => e.text), fill = async (n, parts) => { while (!fs.readdirSync(dir).some((f) => f.endsWith(n + '-' + parts + '.jsonl'))) { record(h, 1); await h.flush() } }
  fs.mkdirSync(dir); game(1, MINE); record(h, 1); game(2, { source: 'platform', config: undefined }); record(h, 1); game(3); record(h, 1); game(4); await fill(4, 2); assert.equal(await left(), '1234'); assert.deepEqual(room(), [])
  await fill(4, 9); h.end({}); await h.flush(); assert.equal(await left(), '124', 'what the app had played by itself makes room'); const said = room(); assert.ok(said.length >= 4, said.join(' ')); for (const x of said) assert.match(x, /^To make room, (an older file|\d older files) of the history (was|were) removed\. The app had played those hands by itself\.$/)
  assert.ok(lines(dir).some((x) => x.kind === 'event' && x.code === 'room'), 'the files say it too'); assert.equal(h.problem, null)
  // now the user plays that much: nothing of the app is left, and then the oldest hands of the user go
  game(5, MINE); await fill(5, 9); h.end({}); await h.flush(); assert.equal(await left(), '5'); assert.match(room().at(-1), /removed, also with hands of your own or of the bot platform\.$/); assert.ok(fs.readdirSync(dir).reduce((n, f) => n + fs.statSync(path.join(dir, f)).size, 0) <= 240000)
})

test('when nothing can be written, play goes on and the reason can be shown', async () => {
  const dir = folder(); fs.writeFileSync(dir, 'a file where the folder should be'); const h = new History({ dir }); begin(h); const all = record(h, 3); await h.flush(); assert.match(h.problem, /could not be saved .* Play goes on\./); assert.equal(h.counts.decisions, all.length)
  fs.rmSync(dir); h.event({ code: 'later', text: 'works again' }); await h.flush(); assert.equal(h.problem, null); assert.equal(lines(dir).at(-1).code, 'later')
})

/** For a moment every write fails like this. half: a part of the text arrives, as on a disk that is just full. */
async function failing(code, work, half = false) {
  const real = fs.promises.appendFile; let tries = 0
  fs.promises.appendFile = async (file, text) => { tries++; if (half) await real(file, text.slice(0, Math.ceil(text.length * 0.6))); throw Object.assign(new Error(code), { code }) }
  try { await work() } finally { fs.promises.appendFile = real }
  return tries
}
const some = (h, from, n) => { for (let i = from; i < from + n; i++) h.add({ source: 'simulator', table: 1, hand: i, n: i, pad: 'x'.repeat(300) }); return from + n }
const numbers = (dir) => lines(dir).filter((x) => x.kind === 'decision').map((x) => x.n)
const upTo = (n) => Array.from({ length: n }, (_, i) => i)

test('a file that another program holds for a moment costs no line', async () => {
  const dir = folder(), h = new History({ dir, againMs: 50 }); begin(h); let n = some(h, 0, 10); await h.flush()
  const tries = await failing('EBUSY', async () => { n = some(h, n, 10); await h.flush(); assert.match(h.problem, /another program uses the file.*Play goes on/); n = some(h, n, 10); await new Promise((r) => setTimeout(r, 200)) }); assert.ok(tries >= 3, 'tried again by itself: ' + tries)
  const end = performance.now() + 3000; while (h.problem && performance.now() < end) await new Promise((r) => setTimeout(r, 10))      // nothing new is recorded, it is saved all the same
  assert.equal(h.problem, null); n = some(h, n, 10); await h.flush(); assert.deepEqual(numbers(dir), upTo(n))
})

test('a file that stays held does not hold up the file of the next session', async () => {
  const dir = folder(), h = new History({ dir, againMs: 20 }); begin(h); some(h, 0, 5); await h.flush(); const [held] = fs.readdirSync(dir), real = fs.promises.appendFile, of = (f) => fs.readFileSync(path.join(dir, f), 'utf8').trim().split('\n').map((l) => JSON.parse(l))
  fs.promises.appendFile = async (file, text) => { if (path.basename(file) === held) throw Object.assign(new Error('held'), { code: 'EBUSY' }); return real(file, text) }
  try {
    some(h, 5, 5); h.end({}); await h.flush(); made++; begin(h, { id: 'eeeeeeee-1' }); for (let i = 0; i < 30; i += 10) { some(h, i, 10); await h.flush() } h.end({}); await h.flush()
    const next = fs.readdirSync(dir).filter((f) => f !== held); assert.equal(next.length, 1); assert.deepEqual(of(next[0]).filter((x) => x.kind === 'decision').map((x) => x.n), upTo(30)); assert.equal(of(next[0]).at(-1).kind, 'end')
    assert.equal(of(held).filter((x) => x.kind === 'decision').length, 5); assert.match(h.problem, /another program uses the file.*Play goes on/, 'still told')
  } finally { fs.promises.appendFile = real }
  const end = performance.now() + 3000; while (h.problem && performance.now() < end) await new Promise((r) => setTimeout(r, 10))
  assert.equal(h.problem, null); assert.deepEqual(of(held).filter((x) => x.kind === 'decision').map((x) => x.n), upTo(10)); assert.equal(of(held).at(-1).kind, 'end')
})

test('a disk that is full in the middle of a line leaves no broken line', async () => {
  const dir = folder(), h = new History({ dir, againMs: 1e6 }); begin(h); let n = some(h, 0, 5); await h.flush()
  for (let i = 0; i < 3; i++) await failing('ENOSPC', async () => { n = some(h, n, 5); await h.flush() }, true)
  assert.match(h.problem, /the disk is full/); assert.deepEqual(numbers(dir), upTo(5)); n = some(h, n, 5); await h.flush(); assert.equal(h.problem, null); assert.deepEqual(numbers(dir), upTo(n))
})

test('what cannot be saved for a long time does not fill the memory, and the gap is told', async () => {
  const dir = folder(), h = new History({ dir, againMs: 1e6, limits: { waiting: 20000 } }); begin(h); let n = some(h, 0, 5); await h.flush()
  await failing('ENOSPC', async () => { for (let i = 0; i < 20; i++) { n = some(h, n, 10); await h.flush() } }); n = some(h, n, 3); await h.flush()
  const l = lines(dir), got = numbers(dir), gap = l.findIndex((x) => x.kind === 'note'); assert.match(l[gap].text, /Lines are missing here/); assert.equal(l.filter((x) => x.kind === 'note').length, 1); assert.match(h.problem, /A part of the history of this session is missing/)
  assert.deepEqual(got.slice(0, 5), upTo(5)); assert.ok(got.length > 20 && got.length < 70, String(got.length)); assert.deepEqual(got.slice(5), upTo(n).slice(n - got.length + 5), 'the newest are kept, without another gap')
  made++; begin(h, { id: 'ffffffff-1' }); await h.flush(); assert.equal(h.problem, null, 'the next session has no gap')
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
  // the time of the processor, which is the same when other programs use the computer as well
  const busy = () => { const { user, system } = process.cpuUsage(); return (user + system) / 1000 }
  let t = busy(); const c = h.exportCsv(); const one = busy() - t; t = busy(); const j = JSON.stringify(h.exportJson()); const two = busy() - t
  console.log('# csv ' + (c.length / 1e6).toFixed(1) + ' MB in ' + one.toFixed(0) + ' ms, json ' + (j.length / 1e6).toFixed(1) + ' MB in ' + two.toFixed(0) + ' ms'); assert.ok(one < 1000 && two < 1000, one + ' / ' + two)
})
