'use strict'
// The window and the app: the key in the address, a lost connection, an app that was closed or started again, the security
// rules of the page, and the files themselves.
//   node --test tests/ui/connection.test.js
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { ui, open, FAILED_REQUEST } = require('./browser.js')
const { FILES } = require('./fixture.js'), { MAX_STREAMS } = require('../../app/service/http.js'), UI = path.resolve(__dirname, '../../app/ui')
const enabled = (page) => page.evaluate(() => ['start', 'pause', 'resume', 'stop', 'emergency'].filter((k) => !document.getElementById('do-' + k).disabled))

ui('the key disappears from the address at once and works until the window is closed', { scene: 'playing', tables: 2 }, async (d) => {
  assert.equal(d.page.url(), d.base + '/'); assert.equal(await d.page.evaluate(() => sessionStorage.getItem('token')), d.f.token); assert.equal(await d.page.evaluate(() => localStorage.length + document.cookie.length), 0)
  const seen = []; d.page.on('request', (r) => { if (r.url().includes('/api/')) seen.push(r.headers().authorization) })
  await d.page.reload(); await d.drawn(); await d.page.click('#do-pause'); await d.says('#s-play dd', 'Paused'); assert.ok(seen.length >= 2 && seen.every((x) => x === 'Bearer ' + d.f.token))
  await d.page.goBack().catch(() => {}); assert.ok(!d.page.url().includes(d.f.token))
})

ui('without the key the page says how to open it, and with the key it starts', { scene: 'idle', hash: '', link: 'no-key' }, async (d) => {
  await d.says('#away', 'Please open this page from the app'); await d.says('#away', 'Choose "Open dashboard" in the small EightMax Workbench window.'); assert.deepEqual(d.f.requests, [])
  assert.equal(await d.page.evaluate(() => [...document.querySelectorAll('#app > :not(#away)')].every((e) => e.inert)), true); await d.page.keyboard.press('Escape'); assert.deepEqual(d.posts(), []); await d.clean('window without a key')
  await d.page.evaluate((t) => { location.hash = t }, d.f.token); await d.says('#s-play dd', 'Ready to start'); assert.equal(await d.$('away').isVisible(), false); assert.equal(d.page.url(), d.base + '/')
})

ui('a window of an earlier start is told so', { scene: 'idle', hash: '#' + 'ab'.repeat(32), link: 'refused', allow: FAILED_REQUEST }, async (d) => {
  await d.says('#away', 'This window belongs to an earlier start of the app'); await d.page.keyboard.press('Escape'); assert.deepEqual(d.posts(), []); assert.equal(await d.$('away-again').isVisible(), false); await d.clean('window of an earlier start')
})

ui('connection lost and back again: nothing is offered that cannot work, and the state is fresh afterwards', { scene: 'playing', tables: 4, allow: FAILED_REQUEST }, async (d) => {
  await d.f.vanish(); await d.says('#notes', 'The connection to the app is interrupted. Without this window the app pauses play after 5 seconds. Trying to connect again.')
  assert.deepEqual(await enabled(d.page), ['emergency']); await d.says('#s-play dd', 'No connection'); assert.equal(await d.page.locator('.strip .mark[data-mark=good]').count(), 0); assert.match(await d.page.title(), /^No connection/); await d.clean('connection lost')
  await d.page.click('#do-emergency'); await d.says('#notes', 'The app did not answer, so this window could not stop it. Press Ctrl+Alt+F12, or press "Emergency stop" in the small EightMax Workbench window.')
  d.f.pause('dashboard-closed', 'The dashboard was closed, so play was paused. Press Resume to go on.'); await d.f.comeBack(); await d.says('#s-play dd', 'Paused'); await d.says('#notes', 'The dashboard was closed, so play was paused.'); assert.deepEqual(await enabled(d.page), ['resume', 'stop', 'emergency']); assert.equal(await d.page.locator('#notes .message').count(), 1)
})

ui('without a connection nothing that starts or changes something can be pressed, on every page', { scene: 'idle', allow: FAILED_REQUEST }, async (d) => {
  const off = (list) => d.page.evaluate((x) => x.map((s) => [s, document.querySelector(s).matches(':disabled') || !document.querySelector(s).checkVisibility()]).filter((y) => !y[1]).map((y) => y[0]), list), link = (x) => d.page.waitForFunction((y) => document.documentElement.dataset.link === y, x)
  const HOLD = '.holdrow button', AGAIN = '.detail .held button', SPEED = '#run-speed input[value=fast]', MORE = '.deed-more:not([hidden])', CASES = [
    ['the set-up', ['#setup-start'], () => d.scene('idle')],
    ['the name of a setting', ['#save-yes'], () => d.page.click('#save-ask')],
    ['saved settings and games', ['#profiles .btn.quiet', '#games-list li:first-child .btn:not(.quiet)', '#games-list li:first-child .btn.quiet'], async () => { await d.scene('saves'); await d.page.selectOption('#profile', { index: 1 }) }],
    ['the turn of the user', ['.move.fold', '.move.call', '.move.raise', '.move.all-in', '.sizes .btn', '#move-amount', '.amounts > input', '.move-head button'], async () => { await d.scene('your-turn'); await d.page.waitForFunction(() => !document.querySelector('.move.call').disabled) }],
    ['the speed', [SPEED], () => d.scene('playing', { tables: 4 })],
    ['a table on hold', ['#grid .table:nth-child(3) .notice button'], () => d.scene('held', { tables: 4 })],
    ['one table', [HOLD], () => d.page.click('#grid .table-name >> nth=0')],
    ['one table on hold', [AGAIN], async () => { await d.page.click('.detail-back'); await d.page.click('#grid .table-name >> nth=2') }],
    ['a message', [], async () => { await d.page.click('.detail-back'); await d.scene('paused', { tables: 4 }); assert.equal(await d.page.locator('#notes button', { hasText: 'Resume' }).isEnabled(), true) }],
    ['Bot platforms', ['#pf-connect', '#pf-test'], async () => { await d.scene('idle'); await d.tab('platform') }], ['a connected platform', ['#pf-disconnect'], () => d.scene('platform-waiting')],
    ['hands of the study library', ['#library-review', '.library-tools .btn.quiet', '#library-save-text', '#library-save-csv', '#library-save-json', '.star'], async () => { await d.scene('library'); await d.tab('library'); await d.page.check('.hand-list input >> nth=0') }],
    ['hands from a text', ['#add-send', '#add-pick'], () => d.page.click('#library-add')], ['a calculation for the library', ['#library-cancel'], async () => { d.f.library.answer('POST /api/library/review', null, { ids: [d.f.library.hands[0].id] }); d.f.push(); await d.$('library-cancel').waitFor() }],
    ['one hand of the library and "What if"', ['#review-start', '#study-star', MORE + ' > .row > .btn', MORE + ' > .row > .btn:nth-child(3)', MORE + ' > .row > .btn:nth-child(4)', MORE + ' .what-if .btn[data-busy=Calculating]', MORE + ' .what-if .btn[data-busy=Keeping]'], async () => {
      d.f.library.finish(); d.f.push(); await d.page.click('#add-back'); await d.page.click('.hand-list .open >> nth=0'); await d.page.click('.deed >> nth=0'); await d.page.click(MORE + ' > .row > .btn >> nth=1'); await d.page.selectOption(MORE + ' .what-if select', { index: 0 }); await d.page.click(MORE + ' .what-if .btn[data-busy=Calculating]'); await d.page.locator(MORE + ' .what-if .btn[data-busy=Keeping]').waitFor()
    }],
    ['the notes about a hand', ['#note-hero', '.study-view:not([hidden]) .btn.quiet'], () => d.page.click('label:has(input[name=study-view][value=notes])')],
    ['a kept calculation', ['.calculations .deed-more > .row .btn.quiet'], async () => { const { library } = d.f, [h] = library.hands; library.calculations = [library.comparison(h, 0)]; library.changed(); d.f.push(); await d.page.click('label:has(input[name=study-view][value=calculations])'); await d.page.click('.calculation'); await d.page.locator('.calculations .deed-more > .row .btn.quiet').waitFor() }],
    ['a range of the user', ['#range-keep', '.range-side .btn.quiet'], async () => { d.f.library.answer('POST /api/library/range/save', null, { name: 'Mine', text: 'AA, KK' }); d.f.push(); await d.page.click('label:has(input[name=library-view][value=ranges])'); await d.page.click('.choose-line:has-text("Mine")'); await d.page.click('.range-square .combo[data-h="0"]'); await d.says('.range-side', 'You have changed this range.') }],
    ['charts and the walk through a hand', ['#chart-kind', '#chart-players', '#chart-depth', '[data-depth="20"]', '#chart-ante', '#chart-position', '#chart-before', '#chart-version', '#explorer-back', '#explorer-view', '.next-move', '.step-back', '#explorer-amount', '#explorer-send', '#explorer-hand'], async () => { await d.page.click('label:has(input[name=library-view][value=explorer])'); await d.page.click('.next-move >> nth=0'); await d.says('.explorer-square h2', 'SB has to act'); await d.page.click('.explorer-square .combo[data-h="168"]') }],
    ['the cards of the board', ['.deck-card[data-card="0"]', '#explorer-random'], async () => { await d.page.click('.next-move:has-text("Call") >> nth=0'); await d.page.click('.next-move:has-text("Check") >> nth=0'); await d.$('explorer-random').waitFor() }],
    ['the scenarios of the training', ['#train-start', '.train-one .btn.quiet', '.train-past .choose-line'], async () => { const t = d.f.library.training, ask = (name, b) => t.answer('POST /api/library/' + name, null, b); t.live(40); ask('scenario/save', { scenario: { name: 'Mine' } }); const { session } = ask('training/start', { scenario: 'ready-opening', questions: 5 }); ask('training/skip', { id: session.id, question: 1 }); d.f.push(); await d.page.click('label:has(input[name=library-view][value=training])'); await d.page.click('.choose-line:has-text("Mine") >> visible=true') }],
    ['a scenario that is being made', ['#scenario-keep'], () => d.page.click('#scenario-new')],
    ['a question of the training', ['#train-skip', '#train-end', '.train-moves .move.call', '.train-moves .move.raise', '.train-moves .move.all-in', '#train-amount', '.train-moves .sizes button'], async () => { await d.page.keyboard.press('Escape'); await d.page.click('.train-past .choose-line'); await d.page.locator('.train-moves .move.call:not([disabled])').waitFor() }],
    ['an answered question', ['#train-next', '#train-end', '#train-keep', '#train-explore'], async () => { await d.page.waitForTimeout(450); await d.page.click('.train-moves .move.call'); await d.page.locator('#train-next').waitFor() }],
    ['the summary of a training', ['#train-repeat', '.train-over .deed', '.train-over .btn.quiet'], async () => { await d.page.click('#train-end'); await d.page.locator('.train-over').waitFor() }],
    ['the progress', ['#progress-days', '#progress-kind', '.weak .btn'], async () => { await d.page.click('label:has(input[name=library-view][value=progress])'); await d.page.locator('.weak .btn').first().waitFor() }],
    ['a hand of the history', ['#replay-keep'], async () => { await d.scene('history'); await d.tab('history'); await d.page.click('label:has(input[name=history-view][value=replay])'); await d.page.click('.hands .hand >> nth=0'); await d.$('replay-keep').waitFor() }],
    ['the test of this PC and the comparison of card and processor', ['#pc-quick', '#pc-long', '#gc-run'], async () => { await d.scene('idle'); await d.tab('repair') }], ['a running test', ['#pc-cancel'], () => d.scene('check-running')], ['a running comparison', ['#gc-stop'], () => d.scene('graphics-running')]]
  for (const [what, list, go] of CASES) {
    await go(); assert.deepEqual(await off(list), list, what + ': nothing to press here even with a connection'); const n = d.f.requests.length
    await d.f.vanish(); await link('lost'); await d.says('#s-play dd', 'No connection'); assert.deepEqual(await off(list), [], what); assert.equal(await d.page.locator('#notes button:visible', { hasText: /Resume|Try again|Reset/ }).count(), 0, what)
    if (what === 'the set-up') { await d.page.fill('#tables-own', '3'); await d.page.press('#tables-own', 'Enter'); await d.page.waitForTimeout(100); assert.equal(await d.$('setup-start').getAttribute('aria-busy'), null, 'Enter in a field starts nothing either') }
    await d.f.comeBack(); await link('on'); await d.page.waitForFunction((x) => x.every((s) => !document.querySelector(s).matches(':disabled')), list); assert.deepEqual(d.f.requests.slice(n).filter((r) => r.name.startsWith('POST')), [], what)
  }
})

ui('a connection that is silent for 7 seconds counts as lost', { scene: 'playing', tables: 2, link: null }, async (d) => {
  await d.context.clock.install(); await d.page.reload(); await d.drawn(); clearInterval(d.f.beat)
  await d.context.clock.runFor(5000); assert.equal(await d.page.evaluate(() => document.documentElement.dataset.link), 'on')
  const silent = [...d.f.streams]; for (const ms of [3500, 100, 2000]) await d.context.clock.runFor(ms)
  assert.ok(await soon(() => d.f.streams.size === 1 && !silent.some((s) => d.f.streams.has(s)), 5000), 'the silent connection is closed, and there is a new one'); await d.says('#s-play dd', '2 tables playing')      // it connected again by itself
})

ui('an app that does not come back: a clear word after 15 seconds, and "Try again" works', { scene: 'playing', tables: 2, allow: FAILED_REQUEST }, async (d) => {
  await d.context.clock.install(); await d.page.reload(); await d.drawn(); await d.f.vanish()
  await d.page.waitForFunction(() => document.documentElement.dataset.link === 'lost'); for (let i = 0; i < 24; i++) { await d.context.clock.runFor(1000); await d.page.evaluate(() => 0) }
  await d.says('#away', 'The app does not answer any more'); await d.says('#away', 'nothing is being played. Start EightMax Workbench again'); assert.equal(await d.page.evaluate(() => document.activeElement.id), 'away-title'); await d.clean('the app does not come back')
  await d.f.comeBack(); await d.page.click('#away-again'); await d.context.clock.runFor(3000); await d.says('#s-play dd', '2 tables playing'); assert.equal(await d.$('away').isVisible(), false)
})

ui('Close the app: asks first, then says that it is closed', { scene: 'playing', tables: 2, allow: FAILED_REQUEST }, async (d) => {
  await d.page.click('#leave-ask'); await d.says('#leave-box', 'Close EightMax Workbench? Play stops and this window closes. The history and your saved games stay on this PC.'); await d.page.click('#leave-no'); assert.equal(await d.$('leave-box').isVisible(), false); assert.deepEqual(d.posts(), [])
  await d.page.click('#leave-ask'); await d.page.mouse.click(700, 700); assert.equal(await d.$('leave-box').isVisible(), false); if (await d.$('detail').isVisible()) await d.page.click('.detail-back')
  // the page tries to close its window; Chromium allows that only for windows opened by a program
  await d.page.evaluate(() => { window.close = () => { document.documentElement.dataset.shut = 'yes' } })
  await d.page.click('#leave-ask'); await d.page.click('#leave-yes'); await d.says('#away', 'EightMax Workbench is closed'); assert.deepEqual(d.posts(), ['/api/exit']); await d.page.waitForFunction(() => document.documentElement.dataset.shut === 'yes'); await d.page.waitForTimeout(700); assert.equal(await d.page.evaluate(() => document.documentElement.dataset.link), 'closed')
})

ui('the window holds a lock so that the browser does not put it to sleep, and two windows work side by side', { scene: 'playing', tables: 2 }, async (d) => {
  // the other lock is its place among the connections (kit.js). Places a, b and c belong to single requests and come and go
  const locks = async () => (await d.page.evaluate(async () => (await navigator.locks.query()).held.map((l) => [l.name, l.mode]))).filter(([name]) => !/-[abc]$/.test(name)).sort(), awake = ['eightmax-workbench-dashboard', 'shared'], place = (x) => ['eightmax-workbench-' + x, 'exclusive']
  assert.deepEqual(await locks(), [place('d'), awake])
  const second = await d.context.newPage(); await second.goto(d.f.url); await second.waitForFunction(() => document.documentElement.dataset.link === 'on'); await second.click('#do-pause'); await d.says('#s-play dd', 'Paused'); assert.equal(d.f.streams.size, 2)
  assert.deepEqual(await locks(), [place('d'), awake, awake, place('e')]); await second.close()
})

// ---- six connections are all that a browser opens to the app, for all windows together

const link = (page, x) => page.waitForFunction((y) => document.documentElement.dataset.link === y, x), soon = async (check, ms = 1000) => { const end = performance.now() + ms; while (!check()) { if (performance.now() > end) return false; await new Promise((r) => setTimeout(r, 5)) } return true }
/** The charts of the study library in a window, with one hand chosen. */
const charts = async (page) => { await page.click('#t-library'); await page.click('label:has(input[name=library-view][value=explorer])'); await page.locator('.next-move').first().waitFor(); await page.click('.explorer-square .combo[data-h="168"]') }
/** Six actions, pressed one after the other, and the calculation of one hand: with d.f.mute none of these questions is answered. */
const askMuch = async (page) => { for (let i = 0; i < 6; i++) await page.locator('.next-move').nth(i % 3).click(); await page.click('#explorer-hand') }

for (const [what, press, name, words] of [['the red button', (d) => d.page.click('#do-emergency'), 'emergency', 'Emergency stop'], ['Esc', (d) => d.page.keyboard.press('Escape'), 'emergency', 'Emergency stop'], ['Pause', (d) => d.page.click('#do-pause'), 'pause', 'Paused'], ['Stop', (d) => d.page.click('#do-stop'), 'stop', 'Stopped']]) ui(what + ' is heard at once, whatever waits for an answer', { scene: 'playing', tables: 2 }, async (d) => {
  await charts(d.page); d.f.mute = /library\/(node|answer)$/; await askMuch(d.page); d.f.mute = /library/; await d.page.click('label:has(input[name=library-view][value=hands])'); await d.page.waitForTimeout(300); const n = d.posts().length
  await press(d); assert.ok(await soon(() => d.posts().slice(n).includes('/api/session/' + name)), 'nothing was heard while ' + d.f.muted.size + ' questions had no answer'); await d.says('#s-play dd', words)
  // the newest action, the hand, and one of the two lists: the other list waits in the window. The five questions before the newest one are ended
  assert.deepEqual([...d.f.muted].map((h) => h.name.replace(/hands\?.*|library$/, '…')).sort(), ['GET /api/…', 'POST /api/library/answer', 'POST /api/library/node']); assert.deepEqual(d.f.givenUp, Array(5).fill('POST /api/library/node'))
})

ui('what stops or steers play waits for nothing; everything else shares three places', { scene: 'playing', tables: 2, allow: FAILED_REQUEST }, async (d) => {
  const post = (list) => d.page.evaluate(async (l) => { const K = await import('/kit.js'); for (const x of l) K.post('/api/' + x, {}, x === 'library/node' ? 60000 : undefined).catch(() => {}) }, list), heard = () => d.posts().map((x) => x.slice(5))
  d.f.mute = /library\/(node|spot)|hint/; await post(['library/node', 'library/node', 'library/node', 'library/spot', 'library/spot', 'table/hint']); await d.page.waitForTimeout(300); assert.deepEqual(heard().sort(), ['library/node', 'library/node', 'library/spot'], 'long questions leave one place for the short ones')
  const AT_ONCE = ['session/pause', 'session/resume', 'session/stop', 'session/emergency', 'session/reset', 'session/speed', 'table/act', 'table/hold', 'table/release', 'save/continue', 'check/cancel', 'study/stop', 'graphics/stop', 'platform/disconnect', 'library/job/cancel']
  for (const x of AT_ONCE) { await post([x]); assert.ok(await soon(() => heard().at(-1) === x), x) } assert.equal(d.f.muted.size, 3)
  d.f.speak(); assert.ok(await soon(() => heard().length === 6 + AT_ONCE.length), 'the others have their turn as soon as a place is free')
  d.f.mute = /library/; await post(Array(5).fill('library/spot')); await d.page.waitForTimeout(300); assert.equal(d.f.muted.size, 3); await post(['exit']); assert.ok(await soon(() => heard().at(-1) === 'exit'), 'exit')
})

ui('three windows work at once; a fourth one says so and goes on by itself; the red button is heard in every window', { scene: 'playing', tables: 2 }, async (d) => {
  const more = async () => { const p = await d.context.newPage(); p.setDefaultTimeout(10000); await p.goto(d.f.url); return p }, all = [d.page, await more(), await more()]; for (const p of all) await link(p, 'on')
  const four = await more(); await link(four, 'many'); assert.match(await four.locator('#away').innerText(), /^Too many windows of the dashboard are open\s+Three can work at the same time\. Close one that you do not need, and this window goes on by itself\. The key Esc stops all play from here as well\.$/); assert.equal(await four.locator('#away-again').isVisible(), false); assert.equal(d.f.streams.size, 3); assert.deepEqual([MAX_STREAMS, await d.page.evaluate(async () => (await import('/kit.js')).STATE.length)], [3, 3], 'the page, its words and the service agree')
  for (const p of all) await charts(p); d.f.mute = /library\/(node|answer)$/; for (const p of all) await askMuch(p)
  for (const [i, p] of all.entries()) { d.f.scene('playing', { tables: 2 }); d.f.push(); await p.waitForFunction(() => !document.getElementById('do-pause').disabled); const n = d.posts().length; await p.click('#do-emergency'); assert.ok(await soon(() => d.posts().slice(n).includes('/api/session/emergency')), 'window ' + (i + 1)) }
  d.f.scene('playing', { tables: 2 }); d.f.push(); const n = d.posts().length; await four.keyboard.press('Escape'); assert.ok(await soon(() => d.posts().slice(n).includes('/api/session/emergency')), 'Esc in the window that is one too many'); await four.waitForFunction(() => /goes on by itself\. All play was stopped\.$/.test(document.getElementById('away-text').innerText))
  assert.ok(d.f.muted.size <= 2, 'five connections at most, so the sixth is free'); d.f.speak(); await all[1].close(); await link(four, 'on'); assert.equal(await four.locator('#away').isVisible(), false); await four.waitForFunction(() => document.querySelector('#s-play dd').innerText.includes('Emergency stop')); assert.equal(d.f.streams.size, 3)
})

ui('windows of another browser count as well', { scene: 'playing', tables: 2 }, async (d) => {
  const other = await d.context.browser().newContext(), more = async () => { const p = await other.newPage(); p.setDefaultTimeout(10000); await p.goto(d.f.url); return p }
  try { const two = await more(), three = await more(); await link(two, 'on'); await link(three, 'on'); const four = await more(); await link(four, 'many'); await d.page.waitForTimeout(2500); assert.equal(await four.evaluate(() => document.documentElement.dataset.link), 'many'); await two.close(); await link(four, 'on'); assert.equal(d.f.streams.size, 3) } finally { await other.close() }
})

test('the security rules are really in force: foreign and inline code does not run', async () => {
  const d = await open({ scene: 'idle' })
  try {
    await d.page.evaluate(() => { const s = document.createElement('script'); s.textContent = 'window.bad = 1'; document.head.append(s); const i = document.createElement('img'); i.src = 'http://127.0.0.1:9/x.png'; document.body.append(i); const e = document.createElement('div'); e.setAttribute('onclick', 'window.bad = 2'); document.body.append(e); e.click(); const c = document.createElement('style'); c.textContent = 'body{color:red}'; document.head.append(c) })
    await d.page.waitForTimeout(200); assert.equal(await d.page.evaluate(() => window.bad), undefined)
    for (const what of ['script-src-elem inline', 'img-src', 'script-src-attr inline', 'style-src-elem inline']) assert.ok(d.faults.some((x) => x.includes('blocked by the security rules: ' + what)), what + ' was not noticed: ' + d.faults.join(' | '))
  } finally { await d.close() }
})

test('the files: few, small, without inline code, foreign addresses, markup from data, or words the app must not use', () => {
  const on = fs.readdirSync(UI).sort(); assert.deepEqual(on, [...FILES].sort()); assert.ok(on.length <= 23)      // 13 up to milestone 6.13; opponents.js is new (docs/records/6.14-core-page.md), and the study library has nine files of its own (docs/records/6.14-page.md)
  const read = (f) => fs.readFileSync(path.join(UI, f), 'utf8'), html = read('index.html')
  assert.ok(on.reduce((n, f) => n + fs.statSync(path.join(UI, f)).size, 0) < 650000)      // 290,000 up to 6.13; the study library alone has 230,000 (docs/records/6.14-page2.md). The limit was raised for the fields for prizes, other tables and rake (docs/records/6.14-fixes-library-2.md), for the decision time and the study library together, and for the corrections after the review by a beginner (docs/records/6.14.md)
  assert.doesNotMatch(html, /\son[a-z]+\s*=|\sstyle\s*=|<style|javascript:/i); assert.equal((html.match(/<script/g) || []).length, 1); assert.match(html, /<script type="module" src="\/app\.js"><\/script>/)
  for (const f of on) {
    const text = read(f); assert.doesNotMatch(text, /https?:\/\/(?!www\.w3\.org\/|127\\?\.0)/, f + ' names a foreign address'); assert.doesNotMatch(text, /\r|\t/, f)
    assert.doesNotMatch(text, /\bGTO\b|\boptimal|unbeatable|\bperfect|artificial|machine learning/i, f); assert.doesNotMatch(text, /\bAI\b/, f)
    if (f.endsWith('.js')) assert.doesNotMatch(text, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|localStorage|console\.log|debugger/, f)
  }
  // every id the scripts ask for exists, and every icon that is used is in the list
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])), made = new Set(['history-filter', 'save-csv', 'save-json'])      // these are made by the scripts
  for (const f of on.filter((x) => x.endsWith('.js'))) for (const m of read(f).matchAll(/\$\('([^']+)'\)/g)) assert.ok(ids.has(m[1]) || made.has(m[1]), f + ' asks for #' + m[1])
  for (const m of (html + on.filter((x) => x.endsWith('.js')).map(read).join('')).matchAll(/(?:href="#i-|icon\(')([a-z]+)/g)) assert.ok(ids.has('i-' + m[1]), 'icon ' + m[1])
})
