'use strict'
// The page on the real app: the real service with the real solver, and a stand-in only for the bot platform. Also checks
// that fixture.js, on which the other tests run, tells the same kind of story as the real app.
//   EMW_APP=<app folder made by tools/tree.js linux <folder>> node --test tests/ui/service.test.js
//   EMW_INPUTS=<folder with the pinned programs> node --test tests/ui/service.test.js     builds the app folder itself
const { test, before, after } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawn, execFileSync } = require('node:child_process')
const { open, SIZES, FAILED_REQUEST } = require('./browser.js'), { Fixture, MIXED } = require('./fixture.js')
const ROOT = path.resolve(__dirname, '../..'), skip = process.env.EMW_APP || process.env.EMW_INPUTS ? false : 'EMW_APP and EMW_INPUTS are not set'
const TESTING = 'The test of this PC is running. Wait until it is finished, or cancel it first.', CONNECTED = 'A bot platform is connected. Press Disconnect on the page "Bot platforms" first: simulator and platform never play at the same time.'
const KEY = 'op-test-0123456789-secret', sleep = (n) => new Promise((r) => setTimeout(r, n))

let folder, app, free
before(() => {
  if (skip) return
  free = os.loadavg()[0] < os.cpus().length / 2
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'emw-ui-')); app = process.env.EMW_APP
  if (!app) { execFileSync(process.execPath, [path.join(ROOT, 'tools/tree.js'), 'linux', path.join(folder, 'tree')], { stdio: 'pipe' }); app = path.join(folder, 'tree/app') }
})
after(() => { if (folder) fs.rmSync(folder, { recursive: true, force: true }) })

// ---- the form of the data: every field with the kinds of values it had, and the words of fields that name a state

const NAMES = /(^|\.)(status|state|street|evUnit|mode|speed|blinds|payouts|kind|source|utility|length|action|type)$/
function form(value, seen = { kinds: new Map(), words: new Map() }, at = '') {
  const kind = value === null ? 'null' : Array.isArray(value) ? 'list' : typeof value
  if (!seen.kinds.has(at)) seen.kinds.set(at, new Set())
  seen.kinds.get(at).add(kind)
  if (kind === 'string' && NAMES.test(at)) { if (!seen.words.has(at)) seen.words.set(at, new Set()); seen.words.get(at).add(value) }
  if (kind === 'list') for (const x of value) form(x, seen, at + '[]')
  else if (kind === 'object') for (const k of Object.keys(value)) form(value[k], seen, at ? at + '.' + k : k)
  return seen
}

const real = { state: form({}), history: form({}) }

/** A service of its own and a window on it. Every state the service sends meanwhile is remembered in `real`. */
const on = (name, options, run) => test(name, { skip }, async (t) => {
  const child = spawn(process.execPath, ['--require', path.join(__dirname, 'stand-in-platform.cjs'), path.join(app, 'service/main.js'), '--data', fs.mkdtempSync(path.join(folder, 'data-'))], { stdio: ['pipe', 'ignore', 'pipe'] }), gone = new Promise((r) => child.on('exit', r)); let log = ''
  child.stderr.on('data', (x) => { log += x }); let d = null, watching = true, watcher, state = null
  try {
    for (const end = Date.now() + 20000; !/Dashboard: \S+/.test(log);) { if (child.exitCode !== null || Date.now() > end) throw new Error('The service did not start: ' + log); await sleep(20) }
    const [base, token] = /Dashboard: (\S+)/.exec(log)[1].split('/#'), get = async (url) => (await fetch(base + url, { headers: { Authorization: 'Bearer ' + token } })).json()
    const until = async (fits, ms = 60000) => { for (const end = Date.now() + ms; ;) { const s = state = await get('/api/state'); form(s, real.state); if (fits(s)) return s; if (Date.now() > end) throw new Error('Not reached: ' + fits + '\n' + JSON.stringify(s.session) + '\n' + log.slice(-1500)); await sleep(40) } }
    await until((s) => s.solver.status === 'ready'); watcher = (async () => { while (watching) { form(state = await get('/api/state'), real.state); await sleep(120) } })().catch(() => {})
    d = await open({ at: { base, token }, media: { reducedMotion: 'reduce' }, ...options }); await run(d, { get, until, base, token, child, t }); form(await get('/api/history?limit=1000'), real.history)
    assert.deepEqual(d.faults, [], 'messages, errors, blocked content or foreign addresses'); assert.doesNotMatch(log, /Unexpected problem|Error:/); assert.ok(!log.includes(KEY), 'the key of the platform stands in the log')
  } catch (e) {      // on a busy computer it is often the app that tells why: a table on hold, a late answer
    if (state) t.diagnostic('the app at that moment: ' + JSON.stringify([state.session.state, state.session.text, state.session.reason, state.session.can, state.solver, state.performance.latency, state.tables.map((x) => [x.status, x.held, x.hand])])); throw e
  } finally { watching = false; await d?.close(); child.kill('SIGTERM'); await gone; await watcher }
})

/** Waits until something is reached in a game that needs some time. On a busy computer answers can come too late, and then tables are put on hold. Here somebody sits at the page who does what it says: "Try again", or Resume when everything stands. When the computer was free at the beginning, nothing may be put on hold. */
const playUntil = async (d, until, fits, ms) => {
  for (const end = Date.now() + ms; ;) {
    const s = await until(() => true); if (fits(s)) return s
    if (Date.now() > end) throw new Error('Not reached in ' + ms / 1000 + ' s: ' + fits)
    const press = s.session.can.resume ? d.page.locator('#do-resume') : s.tables.some((t) => t.held) ? d.page.locator('button:has-text("Try again")').first() : null
    if (press) { assert.ok(!free, 'something is on hold, although the computer had nothing else to do: ' + s.session.text); await press.click({ timeout: 2000 }).catch(() => {}) } await sleep(50)
  }
}

on('practice hands: started, held, paused and stopped in the page, read at every size', { size: 'laptop' }, async (d, { until, t }) => {
  await d.page.click('.count-box >> nth=3'); await d.page.click('#more summary'); await d.page.click('label:has(input[name=speed][value=max])'); await d.page.click('#setup-start')
  await playUntil(d, until, (s) => s.session.text === '6 tables playing', 120000); await d.says('#s-play', '6 tables playing')
  await d.page.click('#run-speed label:has-text("Fast")'); await until((x) => x.session.config.speed === 'fast'); await until((x) => x.tables.some((y) => y.result && y.result.winners.length)); await d.page.click('#do-pause'); await d.says('#notes', 'You pressed Pause.'); const s = await until((x) => x.session.state === 'paused')
  for (const [name, size] of Object.entries(SIZES)) { await d.page.setViewportSize(size); await d.page.waitForTimeout(150); await d.clean('six real tables, ' + name) }
  await d.page.setViewportSize(SIZES.desk); await d.page.click('#do-resume'); await d.says('#s-play', '6 tables playing')
  await d.page.click('#grid .table-name >> nth=3'); await d.page.click('text=Hold this table'); await d.says('.detail .held', 'You put this table on hold.'); await d.clean('a real table in detail'); await d.page.click('.detail .held button'); await d.page.click('.detail-back')
  for (const page of ['performance', 'history', 'repair', 'help']) { await d.tab(page); await d.page.waitForTimeout(700); await d.clean('page ' + page + ' with real data') }
  await d.page.click('#do-stop'); await d.tab('play'); await d.says('#last-text', /^6 tables, practice hands, 8 players each, stacks of \d+ BB. [\d,]+ hands and [\d,]+ decisions were played, a typical decision took [\d,]+ ms\./); const { p50 } = (await until((x) => x.session.state === 'stopped')).session; await d.says('#last-text', 'a typical decision took ' + Math.round(p50).toLocaleString('en-US') + ' ms.')
  t.diagnostic(s.session.totals.decisions + ' decisions before the pause, typical ' + Math.round(s.performance.latency.p50) + ' ms')
})

on('tournaments with prizes and rising blinds, and the emergency stop', { size: 'desk' }, async (d, { until }) => {
  await d.page.click('.count-box >> nth=1'); await d.page.click('.kind >> nth=1'); await d.page.click('#more summary'); for (const x of ['input[name=seats][value="6"]', 'input[name=stack][value="10"]', 'input[name=speed][value=max]', 'input[name=blinds][value=rising]', 'input[name=payouts][value=top3]']) await d.page.click('label:has(' + x + ')')
  await d.page.click('#setup-start'); await until((s) => s.session.totals.tournaments > 0 || s.session.totals.hands > 30); await d.says('#s-play', '2 tables playing')
  // paused at a moment with a decision on the first table; right after a new tournament began there is none
  for (let i = 0; i < 10; i++) { await d.page.click('#do-pause'); await d.says('#notes', 'You pressed Pause.'); if ((await until((s) => s.session.state === 'paused')).tables[0].decision) break; await d.page.click('#do-resume'); await d.says('#s-play', '2 tables playing'); await until((s) => s.tables[0].decision) }
  await d.clean('a real tournament')
  await d.page.click('#grid .table-name >> nth=0'); await d.says('.detail .tour', /^Tournament \d+, level \d+\. Blinds \d+\/\d+, ante \d+ from everybody\. \d of 6 players left/); await d.says('.detail-side .unit', 'Expected share of the prize pool in percent'); await d.clean('a real tournament in detail'); await d.page.click('.detail-back')
  await d.page.click('#do-resume'); await d.says('#s-play', '2 tables playing'); await d.page.keyboard.press('Escape'); await d.says('#s-play', 'Emergency stop'); await d.clean('emergency stop'); await d.page.locator('#notes button', { hasText: 'Reset' }).click(); await d.says('#s-play', 'Ready to start')
})

on('eight different players at the stage of a tournament: their names, what the solver finds out about them, their decisions in the history', { size: 'laptop' }, async (d, { get, until }) => {
  const WHO = ['Solver 5.41', 'Caller', 'Picky', 'Wild', 'Dice', 'Gambler', 'Big bets', 'Timid'], STYLE = { calls: 'Caller', tight: 'Picky', wild: 'Wild', random: 'Dice', shoves: 'Gambler', big: 'Big bets', folds: 'Timid' }, plain = (x) => x.replace(/\u00a0/g, ' ')
  await d.page.click('.count-box >> nth=1'); await d.page.click('#more summary'); await d.page.selectOption('#stage', 'bubble'); await d.page.click('label:has(#players-on)'); await d.page.click('#players-mixed'); for (const x of ['input[name=adapt][value=quick]', 'input[name=speed][value=max]']) await d.page.click('label:has(' + x + ')')
  await d.clean('the choices for a mixed table'); await d.page.click('#setup-start'); await playUntil(d, until, (s) => s.tables[0].habits.used.length > 2 && s.tables.some((t) => t.decision && t.decision.adapted.length), 150000); await d.page.click('#do-pause'); const s = await until((x) => x.session.state === 'paused'), { hands, used } = s.tables[0].habits
  await d.clean('real tables with eight different players'); await d.page.click('#grid .table-name >> nth=0'); await d.says('.detail .known-box', hands + ' finished hands count.'); await d.says('.detail .known-box', 'It adjusts to ' + used.length + ' of 7 opponents'); await d.clean('what the real solver knows')
  const says = await d.page.locator('.detail .known > li').evaluateAll((l) => l.map((x) => ({ note: x.querySelector(':scope > .hint').textContent, habits: [...x.querySelectorAll('ul li')].map((y) => [y.hasAttribute('data-used'), y.querySelector('.sure').textContent]) })))
  assert.match(says[0].note, /This is the solver itself, and nobody else here adjusts\.$/); assert.ok(says.every((x) => x.habits.every(([used, sure]) => !used || sure !== 'seen too seldom')), JSON.stringify(says)); assert.ok(says.some((x) => x.habits.some(([used]) => used)))
  assert.deepEqual(await d.page.locator('.detail .known > li').evaluateAll((l) => l.map((x) => [x.querySelector('.who').children[1].textContent, x.hasAttribute('data-used')])), WHO.map((name, i) => [name, used.includes(i)])); await d.page.click('.detail-back')
  await d.tab('performance'); await d.says('#p-performance', 'These times belong to EightMax 5.41 and 7 practice opponents.')
  await d.tab('history'); await d.page.waitForFunction(() => document.querySelectorAll('[data-kind=decisions] tbody tr').length === 100); const { decisions } = await get('/api/history?limit=100'); assert.deepEqual((await d.page.locator('[data-kind=decisions] tbody tr td:nth-child(4)').allTextContents()).map(plain), decisions.map((x) => x.position + (x.style ? ' ' + STYLE[x.style] : ''))); await d.clean('their decisions in the history')
})

on('the user against older solvers and practice opponents: parts of the pot, help of the solver, and the look-back', { size: 'laptop' }, async (d, { until }) => {
  await d.page.click('label:has(#you)'); await d.page.click('#more summary'); for (const x of ['input[name=seats][value="5"]', 'input[name=speed][value=fast]']) await d.page.click('label:has(' + x + ')')
  await d.page.click('label:has(#players-on)'); for (const [seat, who] of [[2, '5.40'], [3, '5.39'], [4, 'learned'], [5, 'raises']]) await d.page.selectOption('#player-' + seat, who); await d.page.click('#setup-start')
  const HELP = 'section[aria-label="What the solver would do"]', LOOK = 'section[aria-label="Your decisions"]', look = d.page.locator(LOOK); let helped = false, last = '', valued = false
  for (const end = Date.now() + 200000; !helped || !valued || !await look.isVisible();) {
    assert.ok(Date.now() < end, 'help and a look-back within 200 s'); const { turn, street, hand, bb, review } = (await playUntil(d, until, (x) => x.tables[0] && (x.tables[0].turn || x.tables[0].review), 90000)).tables[0]; valued ||= !!review && review.some((x) => x.choices.some((c) => c.also && c.yours && c.amount === x.amount)); if (!turn || hand + '/' + turn.revision === last) { await sleep(60); continue }
    await d.page.waitForFunction(() => !document.querySelector('.move.call').disabled); last = hand + '/' + turn.revision
    if (street !== 'preflop' && turn.sizes.length > 5 && !helped) {
      assert.deepEqual(await d.page.locator('.sizes button').allInnerTexts(), turn.sizes.slice(0, -1).map((x) => x.percent + '%')); await d.clean('ten parts of a real pot'); await d.page.click('.move-head button'); await until((x) => x.tables[0].turn && x.tables[0].turn.hint && x.tables[0].turn.hint.state === 'ready'); await d.says(HELP, 'Based on'); await d.clean('real help'); helped = true
    }
    // an amount that is not among the sizes of the solver: afterwards it values this one as well
    if (street === 'preflop' && turn.minRaiseTo + 17 < turn.maxRaiseTo && !valued) { await d.page.fill('#move-amount', String((turn.minRaiseTo + 17) / bb)); await d.page.click('.move.raise') } else await d.page.click('.move.call')
  }
  await d.says(LOOK, /The solver saw nothing|Estimated loss in this hand/); await d.page.locator(LOOK + ' .seen summary').first().click(); await d.says(LOOK, 'Based on'); await d.clean('a real look-back')
})

on('Solver study: the real solver app opens inside the page, keeps its keys to itself, and closes', { size: 'desk' }, async (d, { until }) => {
  await d.tab('study'); await d.page.click('#st-start'); await d.page.locator('iframe').waitFor({ timeout: 60000 }); const frame = d.page.frameLocator('iframe'); await frame.locator('text=Push/fold').first().waitFor(); await frame.locator('text=Postflop').first().click(); await d.clean('the solver study')
  await frame.locator('body').press('Escape'); await sleep(300); assert.equal((await until(() => true)).session.state, 'idle', 'Esc inside the study must not stop anything')
  await d.page.click('#st-stop'); await d.says('#st-text', 'The solver study is closed.'); assert.equal(await d.page.locator('iframe').count(), 0); await until((s) => s.study.status === 'off')
})

on('Test this PC starts, blocks playing with a clear word, and can be cancelled', { size: 'desk', allow: FAILED_REQUEST }, async (d, { until }) => {
  await d.tab('repair'); await d.page.click('#dg-run'); await until((s) => s.diagnostics.every((x) => x.status !== 'running')); await d.page.click('#pc-quick'); await d.says('#s-play', 'Testing this PC'); await d.says('#pc-text', /\w/); await until((s) => s.check.progress > 0.02 || s.check.progress > 2); await d.clean('a real test of the PC')
  await d.tab('play'); assert.equal((await until(() => true)).session.waits, TESTING); assert.equal(await d.text('#setup-what'), TESTING); assert.deepEqual([await d.$('do-start').isDisabled(), await d.$('setup-start').isDisabled()], [true, true])
  await d.tab('performance'); await d.says('#p-performance > .tag', 'These four numbers belong to the test.'); await d.clean('the numbers of a real test')
  await d.tab('repair'); await d.page.click('#pc-cancel'); await d.says('#pc-result', 'You cancelled the test. No report was saved.'); await until((s) => s.check.state === 'cancelled'); await d.clean('after the cancelled test'); await d.tab('play'); await d.says('#setup-what', /^4 tables, practice hands/); assert.equal(await d.$('setup-start').isDisabled(), false)
})

on('Compare graphics card and processor: the real program looks for a card, and the page tells what came out', { size: 'laptop' }, async (d, { until, t }) => {
  await d.tab('repair'); await d.says('#dg-list', 'Graphics card and processor were not compared yet.'); await d.page.click('#gc-run'); const { result } = (await until((s) => s.graphics.status === 'done', 1200000)).graphics; t.diagnostic(result.kind + ': ' + (result.detail || result.text))
  await d.says('#gc-result .state-line', result.text); assert.equal(await d.text('#gc-result > p'), result.meaning); await d.says('#dg-list', result.text); assert.deepEqual([await d.$('gc-run').isEnabled(), await d.$('gc-stop').isVisible()], [true, false]); await d.clean('the result of a real comparison')
})

on('Bot platforms: refused, connected, playing with the real solver, disconnected', { size: 'desk', allow: FAILED_REQUEST }, async (d, { until }) => {
  await d.tab('platform'); await d.page.fill('#pf-key', 'short'); await d.page.click('#pf-connect'); await d.says('#pf-problem', 'Paste the whole key that the platform gave you for your bot.')
  await d.page.fill('#pf-key', 'refuse-' + KEY); await d.page.click('#pf-test'); await d.says('#pf-problem', 'Open Poker did not accept the connection.'); await d.clean('a refused key')
  await d.page.fill('#pf-key', KEY); await d.page.click('#pf-test'); await d.says('#pf-fine', /./); await d.page.fill('#pf-key', KEY); await d.page.click('#pf-connect')
  await d.says('#s-platform', /Signed in|Waiting|Playing/); const s = await until((x) => x.platform.decisions >= 4 && x.platform.table && x.platform.table.decision && x.platform.table.decision.board.length, 120000); await d.says('.platform-table .table-name', 'Open Poker table')
  for (const [name, size] of Object.entries(SIZES)) { await d.page.setViewportSize(size); await d.page.waitForTimeout(150); await d.clean('the table of the platform, ' + name) }
  assert.ok(s.platform.table.seats.filter((x) => x.cards.length).length <= 1, 'only our own cards are known')
  await d.says('#pf-stay', 'If you close this window, the bot leaves the platform and the program closes.'); await d.tab('play'); assert.equal(s.session.waits, CONNECTED); assert.equal(await d.text('#setup-what'), CONNECTED); assert.equal(await d.$('setup-start').isDisabled(), true); await d.tab('platform')
  // Pressed in the short moment between an action and its confirmation, leaving is a problem to look at, and the app says so.
  await d.page.click('#pf-disconnect'); await d.says('#pf-text', /You pressed Disconnect\./); const { status, text } = (await until((x) => x.platform.status === 'off' || x.platform.status === 'error')).platform
  assert.equal(status === 'error', / The last action was not confirmed, check it on the platform/.test(text), text); await d.says('#s-platform', status === 'off' ? 'Not connected' : 'Problem'); assert.equal(await d.$('pf-sign-in').isVisible(), true)
})

test('the stand-in for the app in the other tests has the same fields and words as the real app', { skip }, async (t) => {
  const f = new Fixture(), made = { state: form({}), history: form({}) }
  const url = await f.listen()
  try {
    for (const scene of ['idle', 'checking', 'playing', 'paused', 'paused-dashboard', 'paused-check', 'paused-slow', 'paused-solver', 'paused-ready-again', 'paused-all-held', 'held', 'stopped', 'emergency', 'solver-blocked', 'files-damaged', 'no-launcher', 'key-taken', 'no-gpu', 'check-running', 'check-after-play', 'check-paused', 'check-done', 'check-problem', 'check-cancelled', 'study-starting', 'study-running', 'study-failed', 'platform-error', 'platform-waiting', 'platform-paused', 'platform-playing']) for (const config of [{}, { mode: 'tournament', blinds: 'rising', payouts: 'top3', seats: 6, stackBB: 10 }, { players: MIXED.map((x) => (x === '5.40' ? 'folds' : x)), adapt: 'quick', stage: { prizes: [50, 30, 20], others: [{ players: 3, stackBB: 20 }] } }]) { f.scene(scene, { tables: 2, ...config }); for (let i = 0; i < 120; i++) { if (i % 4 === 0 || i < 8) form(JSON.parse(JSON.stringify(f.state())), made.state); if (f.platformTable) f.stepPlatform(); f.advance(1) } }
    for (const change of [(s) => { s.platform = { ...s.platform, status: 'connecting', text: 'Connecting to Open Poker' } }, (s) => { s.platform = { ...s.platform, status: 'signed-in', text: 'Signed in.' } }, (s) => { s.diagnostics = s.diagnostics.map((x) => ({ ...x, status: 'running', text: 'Checking' })) }, (s) => { s.platformTable.show('waiting', 'Waiting for the first hand') }, (s) => { s.platformTable.show('stopped', 'Disconnected') }, (s) => { s.ours = null }, (s) => { s.solver = { ...s.solver, status: 'starting', text: 'The solver is starting' } }]) { f.scene('platform-playing', { tables: 1 }); change(f); form(JSON.parse(JSON.stringify(f.state())), made.state) }
    for (const [scene, config] of [['graphics-running', {}], ['graphics-running', { before: true }], ['graphics-done', {}], ...['none', 'driver', 'unfit'].map((kind) => ['graphics-done', { result: { kind, detail: 'no OpenCL driver' } }]), ['graphics-stopped', {}], ['graphics-failed', {}]]) { f.scene(scene, { tables: 2, ...config }); form(JSON.parse(JSON.stringify(f.state())), made.state) }
    for (const [scene, config] of [['your-turn', {}], ['your-first-turn', {}], ['your-hand-over', {}], ['your-hand-over', { solver: '5.40' }], ['your-turn', { players: ['solver', '5.40', '5.39', 'learned', 'raises'], seats: 5 }]]) {      // the user's seat, with help in every state
      f.scene(scene, { tables: 1, ...config }); const t = f.tables[0], look = () => form(JSON.parse(JSON.stringify(f.state())), made.state); look(); if (t.status !== 'your-turn') f.untilTurn()
      const wish = { table: 1, hand: t.handNo, revision: t.t.revision }; f.adviceMs = 20; const answer = f.advise(wish); look(); await answer; look(); f.adviceFails = true; await f.advise(wish); look(); f.adviceFails = false; f.adviceMs = 0; for (let i = 0; i < 40; i++) { f.untilTurn(i % 3 ? undefined : (x) => x.sizes.some((y) => y.percent)); look(); await f.advise({ table: 1, hand: t.handNo, revision: t.t.revision }); look(); f.untilOver(); look() }
    }
    for (const speed of ['relaxed', 'normal', 'fast', 'max']) { f.scene('playing', { tables: 1, speed }); form(JSON.parse(JSON.stringify(f.state())), made.state) }
    for (const [scene, config] of [['playing', { tables: 2 }], ['playing', { tables: 2, mode: 'tournament', payouts: 'top3' }], ['platform-playing', {}], ['playing', { tables: 2, players: MIXED }], ['playing', { tables: 2, players: ['5.41', '5.40', '5.39'], seats: 3 }], ['your-hand-over', { seats: 5 }]]) { f.scene(scene, config); if (f.config && f.config.you) for (let i = 0; i < 40; i++) { const x = f.untilTurn(); if (x.canRaise && i % 2) f.book(f.tables[0], f.tables[0].actYou({ type: 'raise', amount: Math.min(x.maxRaiseTo, x.minRaiseTo + 7) })); f.untilOver() } else f.advance(200); form(await (await fetch(new URL('/api/history?limit=1000', url), { headers: { Authorization: 'Bearer ' + f.token } })).json(), made.history) }
  } finally { await f.close() }
  // What this run cannot see, or not every time, in the real app: the launcher, an NVIDIA card, a finished test of the PC,
  // reasons for a hold or a pause, the short moment in which the winner stands on the table of the platform, and in
  // the short game of the user a player to whom the solver has adjusted already, a hand before which something was known, a huge raise of the user and an all-in,
  // a loss that counts only in part because the learned strategy plays like that too; and an answer that came too late, after which the solver calculates less.
  const unseen = [/^platform\.table\.result\.winners\[\]/, /^files\./, /^performance\.gpu\./, /^check\.result\./, /^tables\[\]\.held\./, /^session\.reason\./, /^diagnostics\[\]\./, /^tables\[\]\.(review\[\]|turn\.hint)\.adapted\[\]/, /^tables\[\]\.review\[\]\.(allIn|best\.allIn|counts|choices\[\]\.(rare|allIn))$/, /^tables\[\]\.decision\.less$/], unseenHistory = [/^hands\[\]\.seen\./, /^decisions\[\]\.(best\.allIn|counts|less|choices\[\]\.rare)$/], faults = []
  for (const part of ['state', 'history']) {
    const a = real[part], b = made[part]
    for (const [k, kinds] of a.kinds) if (!b.kinds.has(k)) faults.push('only in the real app: ' + part + ' ' + k); else for (const x of kinds) if (!b.kinds.get(k).has(x)) faults.push(part + ' ' + k + ' can be ' + x + ' in the real app')
    for (const k of b.kinds.keys()) if (!a.kinds.has(k) && !(part === 'state' ? unseen : unseenHistory).some((x) => x.test(k))) faults.push('only in the stand-in: ' + part + ' ' + k)
    for (const [k, words] of a.words) for (const w of words) if (!(b.words.get(k) || new Set()).has(w)) faults.push(part + ' ' + k + ' can say "' + w + '" in the real app')
  }
  t.diagnostic(real.state.kinds.size + ' fields of the real state compared'); assert.deepEqual(faults, [])
})
