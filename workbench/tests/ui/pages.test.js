'use strict'
// The pages beside "Play", in a real browser: Performance, History, Bot platforms, Solver study, Check & repair, Help.
//   node --test tests/ui/pages.test.js
const assert = require('node:assert/strict'), fs = require('node:fs'), { ui, FAILED_REQUEST } = require('./browser.js'), { MIXED } = require('./fixture.js'), { TEXT: COMPARISON } = require('../../app/service/graphics.js')
const plain = (x) => x.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim(), whole = (x) => Math.round(x).toLocaleString('en-US')
const rows = (page, where) => page.locator(where + ' tbody tr').evaluateAll((list) => list.map((r) => [...r.children].map((c) => c.textContent.replace(/\u00a0/g, ' ').trim())))

ui('Performance: the numbers, the limit, the charts and the same numbers as a table', { scene: 'playing', tables: 4 }, async (d) => {
  await d.tab('performance'); const p = d.f.state().performance
  await d.says('.chart', 'From the first question to the solver until the action is confirmed. An answer later than 1,500 ms is thrown away and the solver is asked again. The time goes on through all tries. It stands still only while play does.')
  assert.deepEqual((await d.page.locator('.tile b').allInnerTexts()).map(plain), [whole(p.latency.p50) + ' ms', whole(p.latency.p95) + ' ms', whole(p.latency.max) + ' ms', '0']); assert.match(await d.text('.tile >> nth=3'), /^Over 1,500 ms 0 of \d+ decisions?$/)
  assert.equal(await d.page.locator('.chart').count(), 4); assert.equal(await d.page.locator('.limit').count(), 1); assert.equal(await d.page.locator('.plot text', { hasText: 'Limit 1,500 ms' }).count(), 1)
  assert.deepEqual((await d.page.locator('.legend li').allInnerTexts()).map(plain), ['Typical ' + whole(p.series.p50.at(-1)) + ' ms', '95 of 100 are faster ' + whole(p.series.p95.at(-1)) + ' ms'])
  // the line really shows the numbers: its last point stands at the right height between the lines for 0 and 1,500
  const geometry = await d.page.evaluate(() => { const c = document.querySelector('.chart'), y = (e) => Number(e.getAttribute('y1')), base = y(c.querySelector('.base')), limit = y(c.querySelector('.limit')); return { base, limit, last: Number(c.querySelectorAll('.line')[1].getAttribute('d').split(/[ L]/).at(-1)) } })
  assert.ok(Math.abs((geometry.base - geometry.last) / (geometry.base - geometry.limit) * 1500 - p.series.p95.at(-1)) < 8)
  // mouse and arrow keys find a moment
  const box = await d.page.locator('.plot').first().boundingBox(); await d.page.mouse.move(box.x + box.width - 9, box.y + 60); await d.says('.tip', /now.*ms.*typical.*ms.*95 of 100 are faster.*Limit 1,500 ms/)
  await d.page.mouse.move(5, 5); await d.page.waitForFunction(() => document.querySelector('.tip').hidden)
  await d.page.focus('.plot'); for (let i = 0; i < 30; i++) await d.page.keyboard.press('ArrowLeft'); await d.says('.tip', '1 min ago'); const i = p.series.p50.length - 1 - 30; await d.says('.tip', whole(p.series.p50[i]) + ' ms'); await d.says('.tip', whole(p.series.p95[i]) + ' ms'); await d.page.keyboard.press('Home'); await d.says('.tip', /4 min 58 s ago/)
  await d.page.click('.as-table summary >> nth=0'); await d.page.waitForFunction(() => document.querySelector('.chart:first-child tbody tr')); const list = await rows(d.page, '.chart:first-child'); assert.equal(list.length, 30); assert.deepEqual(list[0], ['now', whole(p.series.p50.at(-1)) + ' ms', whole(p.series.p95.at(-1)) + ' ms']); assert.deepEqual(list[6], ['1 min ago', whole(p.series.p50[i]) + ' ms', whole(p.series.p95[i]) + ' ms'])
  // each table
  assert.deepEqual(await rows(d.page, '.perf-main .panel'), d.f.state().tables.map((t) => [String(t.id), whole(t.stats.hands), whole(t.stats.decisions), whole(t.stats.p50) + ' ms', whole(t.stats.p95) + ' ms', '0', '0', '0']))
  assert.match(await d.text('.perf-side'), /Processor.*AMD Ryzen 9 9950X3D 16-Core Processor, 32 threads.*Memory.*19\.7 GB of 63\.7 GB in use\. The app itself has 164 MB of it; its window and the solver are not counted here\..*Graphics card.*NVIDIA GeForce RTX 5080/)
})

ui('Performance: answers that came too late are counted, here and in the line on top', { scene: 'held', tables: 4 }, async (d) => {
  // three answers to one question that no answer came to in time: no decision took longer than the limit, and what was thrown away has its own number
  const { count, over, late } = d.f.state().performance.latency; assert.deepEqual([over, late], [0, 3]); await d.says('#s-time', /, 3 late$/); await d.tab('performance')
  assert.equal(await d.text('.tile >> nth=3 >> b'), '0'); assert.equal(await d.text('.tile >> nth=3'), 'Over 1,500 ms 0 of ' + whole(count) + (count === 1 ? ' decision' : ' decisions') + '; 3 late answers thrown away'); assert.equal((await rows(d.page, '.perf-main .panel')).map((r) => r[5]).join(), '0,0,3,0')
})

ui('Performance: nothing measured yet, no graphics card, values above the limit', { scene: 'idle' }, async (d) => {
  await d.tab('performance'); assert.deepEqual((await d.page.locator('.tile b').allInnerTexts()), ['–', '–', '–', '–']); await d.says('.chart .chart-empty', 'Nothing measured yet.'); await d.says('.perf-main', 'The numbers of each table appear here while tables are open.')
  await d.scene('no-gpu', { tables: 2 }); await d.says('.perf-side .chart:nth-child(3)', 'That needs an NVIDIA card and its driver'); assert.equal(await d.page.locator('.perf-side .chart:nth-child(3) .plot-box').isVisible(), false); await d.says('#s-pc', 'graphics not measured')
  // a decision after two late answers: its whole time is the slowest one
  d.f.series.p95 = d.f.series.p95.map((x, k) => k === 140 ? 5230 : x); d.f.totals.late += 2; d.f.timing.add(5230); d.f.push(); await d.says('#s-time', 'slowest 5,230 ms, 2 late'); assert.equal(await d.text('.tile >> nth=2 >> b'), '5,230 ms'); assert.equal(await d.text('.tile >> nth=3'), 'Over 1,500 ms 1 of ' + whole(d.f.timing.count) + ' decisions; 2 late answers thrown away'); await d.page.waitForFunction(() => [...document.querySelectorAll('.chart:first-child .plot text')].some((t) => t.textContent === '6,000'))
  assert.equal(await d.page.evaluate(() => { const c = document.querySelector('.chart .plot'), box = c.getBoundingClientRect(); return [...c.querySelectorAll('.line')].every((l) => { const r = l.getBoundingClientRect(); return r.top >= box.top && r.bottom <= box.bottom }) }), true); assert.equal(await d.page.locator('.limit').count(), 1)
})

ui('Performance: whose times these are, as soon as it is not the newest solver alone', { scene: 'playing', tables: 2 }, async (d) => {
  await d.tab('performance'); const shown = () => d.page.locator('.chart >> nth=0 >> .hint').locator('visible=true').allInnerTexts(); assert.equal((await shown()).length, 1, 'the newest solver stands in the line on top')
  await d.scene('playing', { tables: 2, solver: '5.40' }); assert.deepEqual((await shown()).slice(1), ['These times belong to EightMax 5.40.'])
  await d.scene('playing', { tables: 2, players: MIXED }); assert.deepEqual((await shown()).slice(1), ['These times belong to EightMax 5.41, 6 practice opponents and once EightMax 5.40. Practice opponents do not calculate. Their quick answers count too, so the typical time is shorter than without them.']); await d.clean('times of a mixed table')
  d.f.patch = (s) => ({ ...s, check: { ...s.check, state: 'running', text: 'Playing 4 tables', progress: 0.4 } }); d.f.push(); await d.says('.tile:nth-child(3)', 'in this test'); assert.equal((await shown()).length, 1, 'now the numbers belong to the test')
})

ui('during a test of this PC: whose numbers are these? The tiles belong to the test, the list and the last sentence to the session', { scene: 'check-after-play', tables: 4 }, async (d) => {
  const session = d.f.timing.view().p50, tiles = async () => (await d.page.locator('.tile b').allInnerTexts()).map(plain), TEST = 'The test of this PC is running. These four numbers belong to the test.', LIST = 'These numbers belong to the last session, not to the test.'
  await d.says('#last-text', new RegExp('decisions were played, a typical decision took ' + session + ' ms\\. To play the same cards again '))
  await d.tab('performance'); assert.deepEqual(await tiles(), ['1,002 ms', '1,340 ms', '3,120 ms', '12']); await d.says('#p-performance > .tag', TEST); await d.says('.tile:nth-child(3)', 'in this test'); await d.says('.perf-main .panel', LIST); assert.equal((await rows(d.page, '.perf-main .panel')).length, 4); await d.clean('numbers of a test beside those of a session')
  // the test is over: every number belongs to the session again, and nobody says anything else
  d.f.check = { ...d.f.check, state: 'cancelled' }; d.f.push(); await d.says('.tile:nth-child(3)', 'in this session'); assert.equal((await tiles())[0], whole(session) + ' ms'); assert.equal(await d.page.locator('#p-performance', { hasText: /test/ }).locator('text=/belong to/').locator('visible=true').count(), 0)
  // a test without a session before it
  await d.scene('check-running'); await d.says('#p-performance > .tag', TEST); assert.equal(await d.page.locator('text=' + LIST).isVisible(), false); await d.says('.perf-main', 'The numbers of each table appear here while tables are open.')
  // an older app or a session without a decision: no number, no half sentence
  for (const p50 of [null, undefined]) { d.f.scene('stopped', { tables: 2 }); d.f.patch = (s) => ({ ...s, session: { ...s.session, p50 } }); d.f.push(); await d.tab('play'); await d.says('#last-text', /decisions were played\. To play the same cards again /); d.f.patch = null }
})

ui('after Stop: how to play the same cards again works as it is said there, and the tournaments that were played to the end are counted', { scene: 'stopped', tables: 2, media: { reducedMotion: 'reduce' } }, async (d) => {
  const AGAIN = / To play the same cards again from the first hand, make the same choices and enter (\d+) under "([^"]+)" in "([^"]+)"\.$/
  const seed = d.f.state().session.config.seed, [, number, field, place] = AGAIN.exec(await d.text('#last-text')); assert.equal(Number(number), seed); assert.equal(await d.$('last-result').isVisible(), false, 'practice hands: nobody wins a tournament')
  await d.page.click('summary:text-is("' + place + '")'); await d.page.getByLabel(field, { exact: true }).fill(number); await d.page.click('#setup-start'); await d.says('#run-step-text', 'Checking 1 table'); assert.equal(d.f.requests.find((r) => r.name === 'POST /api/session/start').body.config.seed, seed)
  // several tables: each has winners of its own, so the page says only how many tournaments there were
  d.f.scene('stopped', { tables: 3, mode: 'tournament' }); for (const [tournaments, words] of [[1, '1 tournament was played to the end.'], [1204, '1,204 tournaments were played to the end.']]) { d.f.patch = (s) => ({ ...s, session: { ...s.session, totals: { ...s.session.totals, tournaments } } }); d.f.push(); await d.says('#last-result', words); await d.clean(words) }
  d.f.patch = null; d.f.push(); await d.drawn(); assert.equal(await d.$('last-result').isVisible(), false, 'no tournament has ended')
  // a saved game went on from its 43rd hand: the form still shows the choices from before, so they are not the ones to keep, and the number begins with the first hand
  await d.scene('saves'); await d.page.getByRole('button', { name: /^Continue: Tournament/ }).first().click(); await d.says('#s-play dd', 'You are playing'); d.f.stop(); d.f.push(); await d.says('#s-play dd', 'Stopped')
  assert.match(await d.text('#last-text'), /^1 table with you in seat 1, tournament, 8 players, /); assert.match(await d.text('#setup-what'), /practice hands/); assert.match(await d.text('#last-text'), AGAIN)
})

ui('History: after Pause, Stop and an emergency stop the lists are complete', { scene: 'playing', tables: 4, setup: (f) => f.advance(20) }, async (d) => {
  const loads = () => d.f.requests.filter((r) => r.name === 'GET /api/history').length
  await d.tab('history')
  for (const [what, end] of [['Pause', () => d.f.pause()], ['Stop', () => d.f.stop()], ['the emergency stop', () => d.f.emergency()]]) {
    if (d.f.state_ !== 'running') { await d.scene('playing', { tables: 4 }) }
    // the lists have just been loaded; then some more is played, and at once it ends
    for (const n = loads(); loads() === n;) await d.page.waitForTimeout(20)
    await d.page.waitForTimeout(200); d.f.advance(5); end(); d.f.push(); const x = d.f.decisions.at(-1), h = d.f.hands.at(-1), want = [String(x.table), String(x.hand), x.position, x.ms + ' ms']
    try { await d.page.waitForFunction(([w, hand]) => { const r = document.querySelector('[data-kind=decisions] tbody tr'), k = document.querySelector('[data-kind=hands] tbody tr'); return r && [1, 2, 3, 8].every((c, i) => r.children[c].textContent.replace(/\u00a0/g, ' ').trim() === w[i]) && k && k.children[2].textContent === hand }, [want, String(h.hand)], { timeout: 7000 }) } catch { assert.fail('after ' + what + ' the newest decision is missing: ' + want + ', the list begins with ' + (await rows(d.page, '[data-kind=decisions]'))[0]) }
  }
  const n = loads(); await d.page.waitForTimeout(4500); assert.equal(loads(), n, 'loaded once more, and then never again while nothing is played')
})

ui('History: a choice that has gone takes its lists with it', { scene: 'stopped', tables: 4 }, async (d) => {
  await d.tab('history'); await d.page.waitForFunction(() => document.querySelectorAll('[data-kind=decisions] tbody tr').length > 50); await d.page.click('#history-filter label >> nth=3'); await d.says('.history-side .panel:nth-child(2) h2', 'at table 3')
  await d.scene('stopped', { tables: 2 }); assert.equal(await d.page.locator('#history-filter input:checked').inputValue(), ''); await d.says('.history-side .panel:nth-child(2) h2', 'by position')
  assert.deepEqual([...new Set((await rows(d.page, '[data-kind=decisions]')).map((r) => r[1]))].sort(), ['1', '2']); assert.deepEqual(d.f.requests.at(-1).query, { limit: '100' })
})

ui('History: lists that the app did not send come by themselves as soon as it answers again', { scene: 'stopped', tables: 4, allow: FAILED_REQUEST }, async (d) => {
  const link = (x) => d.page.waitForFunction((y) => document.documentElement.dataset.link === y, x), title = '.history-side .panel:nth-child(2) h2'
  await d.tab('history'); await d.says(title, 'by position'); await d.f.vanish(); await link('lost'); await d.page.click('#history-filter label >> nth=2'); await d.says('#notes', 'The app did not answer. Please try again in a moment.')
  // it does not ask again and again while nobody can answer
  await d.page.click('[aria-label="Close this message"]'); await d.page.waitForTimeout(3500); assert.doesNotMatch(await d.text('#notes'), /did not answer/); assert.match(await d.text(title), /by position/)
  await d.f.comeBack(); await link('on'); await d.says(title, 'at table 2'); assert.deepEqual([...new Set((await rows(d.page, '[data-kind=decisions]')).map((r) => r[1]))], ['2'])
})

ui('History: decisions, finished hands and habits, for all tables or one', { scene: 'playing', tables: 4, setup: (f) => f.advance(160) }, async (d) => {
  await d.tab('history'); await d.page.waitForFunction(() => document.querySelectorAll('[data-kind=decisions] tbody tr').length === 100)
  assert.deepEqual(d.f.requests.at(-1), { name: 'GET /api/history', query: { limit: '100' }, body: {} })
  const list = await rows(d.page, '[data-kind=decisions]'), all = d.f.decisions.slice(-100).reverse()
  all.forEach((x, i) => { assert.deepEqual([list[i][1], list[i][2], list[i][3], list[i][8]], [String(x.table), String(x.hand), x.position, x.ms + ' ms']); const v = x.value / x.bb, text = Math.abs(v).toFixed(2); assert.equal(list[i][7], (text === '0.00' ? text : (v > 0 ? '+' : '−') + text) + ' BB' + (x.close ? ' close' : '')); assert.match(list[i][6], { fold: /^folds$/, check: /^checks$/, call: /^calls /, raise: /^(raises to|goes all-in to) / }[x.type]) })
  const cards = (l) => l.map((c) => ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'][c >> 2] + 'cdhs'[c & 3]).join(' '), shown = await d.page.$$eval('[data-kind=hands] tbody tr', (l) => l.map((r) => [r.children[3].textContent, [...r.children[4].querySelectorAll('.card')].map((c) => c.textContent + c.dataset.suit).join(' ')]))
  assert.deepEqual(shown, d.f.hands.slice(-100).reverse().map((h) => [h.text, cards(h.board)])); await d.says('.history-side .panel:nth-child(2) h2', 'How the players play, by position'); assert.equal((await rows(d.page, '.history-side .panel:nth-child(2)')).length, 8)
  await d.page.click('#history-filter label >> nth=2'); await d.says('.history-side .panel:nth-child(2) h2', 'How the players play at table 2'); assert.deepEqual(d.f.requests.at(-1).query, { limit: '100', table: '2' })
  assert.ok((await rows(d.page, '[data-kind=decisions]')).every((r) => r[1] === '2')); assert.deepEqual((await rows(d.page, '.history-side .panel:nth-child(2)')).map((r) => r[0]), ['Seat 1', 'Seat 2', 'Seat 3', 'Seat 4', 'Seat 5', 'Seat 6', 'Seat 7', 'Seat 8'])
  await d.page.click('#history-filter label >> nth=0'); await d.says('.history-side .panel:nth-child(2) h2', 'by position')
})

ui('History: who decided stands beside the position, a practice opponent as well as an older solver', { scene: 'playing', tables: 2, config: { players: MIXED }, setup: (f) => f.advance(160) }, async (d) => {
  const NAMES = { calls: 'Caller', tight: 'Picky', wild: 'Wild', random: 'Dice', shoves: 'Gambler', big: 'Big bets' }, habits = '.history-side .panel:nth-child(2)', ALL = 'The practice opponents count here too. Choose a table to see every seat for itself.', full = () => d.page.waitForFunction(() => document.querySelectorAll('[data-kind=decisions] tbody tr').length === 100)
  await d.tab('history'); await full(); const all = d.f.decisions.slice(-100).reverse(), list = await rows(d.page, '[data-kind=decisions]')
  all.forEach((x, i) => { assert.equal(list[i][3], x.position + (x.style ? ' ' + NAMES[x.style] : x.mode === '5.40' ? ' Solver 5.40' : '')); assert.equal(list[i][7] === '–', !!x.style, 'only a practice opponent has no value') })
  assert.ok(['5.41', '5.40'].every((v) => all.some((x) => x.mode === v && !x.style)) && Object.keys(NAMES).every((s) => all.some((x) => x.style === s)), 'everybody is in the list')
  assert.equal(await d.page.locator('[data-kind=decisions] .by .icon').count(), all.filter((x) => x.style).length); assert.equal(await d.page.locator('[data-kind=decisions] .by', { hasText: 'Wild' }).first().getAttribute('title'), 'Practice opponent Wild, raises half of the time, any cards')
  await d.says(habits, ALL); assert.equal(await d.page.locator(habits + ' .by').count(), 0, 'a place among all tables belongs to nobody'); await d.clean('history with eight different players'); await d.page.click('#history-filter label >> nth=2'); await d.says(habits + ' h2', 'How the players play at table 2'); assert.equal(await d.page.locator('text=' + ALL).isVisible(), false)
  assert.deepEqual((await rows(d.page, habits)).map((r) => r[0]), ['Solver 5.41', 'Caller', 'Picky', 'Wild', 'Dice', 'Gambler', 'Big bets', 'Solver 5.40'].map((name, i) => 'Seat ' + (i + 1) + ' ' + name)); await d.clean('the seats of a table with their names')
  // the next session is played by one older solver alone: every decision says so, and no seat needs a name
  await d.scene('playing', { tables: 2, solver: '5.40' }); d.f.advance(160); d.f.push(); await d.page.waitForFunction(() => { const l = [...document.querySelectorAll('[data-kind=decisions] tbody tr')]; return l.length > 50 && l.every((r) => / Solver 5\.40$/.test(r.children[3].textContent)) }); assert.match((await rows(d.page, habits)).map((r) => r[0]).join(), /^Seat 1,Seat 2,Seat 3/)
  await d.page.click('#history-filter label >> nth=0'); await d.says(habits + ' h2', 'by position'); assert.equal(await d.page.locator('text=' + ALL).isVisible(), false, 'nobody practises here')
})

ui('History: what the user did is valued by the solver that helps; an older one is named', { scene: 'your-hand-over', config: { solver: '5.39' } }, async (d) => {
  await d.tab('history'); await d.page.waitForFunction(() => /You, /.test(document.querySelector('[data-kind=decisions] tbody').textContent)); const list = await rows(d.page, '[data-kind=decisions]'), all = d.f.decisions.slice(-100).reverse(), mine = list.filter((r) => /^You, /.test(r[3]))
  assert.ok(mine.length > 0 && mine.length === all.filter((x) => x.by === 'you').length); for (const r of mine) { assert.match(r[7], /BB( close)? by 5\.40$/); assert.doesNotMatch(r[3], /Solver/) }
  assert.ok(list.filter((r) => !mine.includes(r)).every((r) => / Solver 5\.39$/.test(r[3]) && !/ by /.test(r[7])))
})

ui('History: values of a tournament with prizes are shares of the prize pool', { scene: 'playing', tables: 2, config: { mode: 'tournament', payouts: 'top3' } }, async (d) => {
  await d.tab('history'); await d.page.waitForFunction(() => document.querySelectorAll('[data-kind=decisions] tbody tr').length > 5); const x = d.f.decisions.at(-1); assert.equal((await rows(d.page, '[data-kind=decisions]'))[0][7], (x.value / 100).toFixed(2) + '%' + (x.close ? ' close' : ''))
})

ui('History: it stays up to date, but not while you are reading further down', { scene: 'playing', tables: 4, setup: (f) => f.advance(60) }, async (d) => {
  await d.tab('history'); await d.page.waitForFunction(() => document.querySelectorAll('[data-kind=decisions] tbody tr').length > 90); const top = () => d.page.locator('[data-kind=decisions] tbody tr').first().innerText(), first = await top()
  await d.page.evaluate(() => { document.querySelector('.history .wide .scroll').scrollTop = 300 }); d.f.advance(6); await d.page.waitForTimeout(3000); d.f.push(); await d.page.waitForTimeout(300); assert.equal(await top(), first, 'the list moved while someone was reading')
  await d.page.evaluate(() => { document.querySelector('.history .wide .scroll').scrollTop = 0 }); d.f.push(); await d.page.waitForFunction((x) => document.querySelector('[data-kind=decisions] tbody tr').innerText !== x, first)
})

ui('History: a quick second choice wins; the records of a bot platform are shown by themselves when there is nothing else', { scene: 'stopped', tables: 4 }, async (d) => {
  await d.tab('history'); await d.page.waitForFunction(() => document.querySelectorAll('[data-kind=decisions] tbody tr').length > 50)
  d.f.delay = 250; await d.page.click('#history-filter label >> nth=1'); await d.page.click('#history-filter label >> nth=3'); await d.says('.history-side .panel:nth-child(2) h2', 'at table 3'); d.f.delay = 0; assert.ok((await rows(d.page, '[data-kind=decisions]')).every((r) => r[1] === '3'))
  await d.scene('platform-playing'); await d.page.waitForFunction(() => document.querySelector('[data-kind=decisions] tbody td:nth-child(2)')?.textContent === 'Open Poker', null, { timeout: 5000 }); const ours = () => d.f.decisions.filter((x) => x.source === 'openpoker').length, n = ours()
  assert.deepEqual(await d.page.locator('#history-filter label').allInnerTexts(), ['All', 'Open Poker']); assert.equal(await d.page.locator('#history-filter input:checked').inputValue(), 'platform')
  while (ours() < n + 2) d.f.stepPlatform(); await d.page.waitForTimeout(2600); d.f.push(); await d.page.waitForFunction((x) => document.querySelectorAll('[data-kind=decisions] tbody tr').length === x, n + 2); await d.clean('history of a platform')
})

ui('History: the simulator and a bot platform are never mixed, neither in the lists nor in the files', { scene: 'playing', tables: 2 }, async (d) => {
  const choices = () => d.page.locator('#history-filter label').allInnerTexts(), query = () => d.f.requests.filter((r) => r.name === 'GET /api/history').at(-1).query
  await d.tab('history'); assert.deepEqual(await choices(), ['All', '1', '2'], 'no choice for a platform that was never used')
  const t = d.f.tables[0], played = (time) => d.f.remember(t, { source: 'openpoker', session: 'x', table: null, time }); played(1); played(2)
  d.f.patch = (s) => { s.platform = { ...s.platform, decisions: 2, hands: 1 } }; d.f.push(); await d.page.waitForFunction(() => document.querySelectorAll('#history-filter label').length === 4)
  assert.deepEqual(await choices(), ['All', '1', '2', 'Open Poker']); assert.equal(await d.page.locator('#history-filter input:checked').inputValue(), '', 'the choice of the user stays'); assert.ok((await rows(d.page, '[data-kind=decisions]')).every((r) => /^[12]$/.test(r[1])))
  await d.page.click('#history-filter label >> nth=3'); await d.page.waitForFunction(() => document.querySelectorAll('[data-kind=decisions] tbody tr').length === 2); assert.deepEqual(query(), { limit: '100', source: 'platform' })
  assert.deepEqual((await rows(d.page, '[data-kind=decisions]')).map((r) => r[1]), ['Open Poker', 'Open Poker']); await d.says('.history-side .panel:nth-child(1)', 'No finished hands yet.')
  for (const [button, name] of [['#save-csv', 'EightMax-platform-decisions.csv'], ['#save-json', 'EightMax-platform-session.json']]) { const wait = d.page.waitForEvent('download'); await d.page.click(button); assert.equal((await wait).suggestedFilename(), name) }
  d.f.patch = null; d.f.push(); await d.page.waitForTimeout(300); assert.equal((await choices()).length, 4, 'what was played stays within reach after the connection has ended')
  await d.page.click('#history-filter label >> nth=0'); await d.page.waitForFunction(() => document.querySelectorAll('[data-kind=decisions] tbody tr').length > 2); assert.deepEqual(query(), { limit: '100' }); await d.clean('history of both')
})

ui('History: both files are saved with the key, under the name the app gives', { scene: 'playing', tables: 4, allow: FAILED_REQUEST }, async (d) => {
  await d.tab('history')
  for (const [button, name, check] of [['#save-csv', 'EightMax-decisions.csv', (t) => assert.ok(t.startsWith('\ufeffTime (UTC),Table\r\n') && t.split('\r\n').length > 20)], ['#save-json', 'EightMax-session.json', (t) => assert.equal(JSON.parse(t).format, 'eightmax-workbench-session')]]) {
    const wait = d.page.waitForEvent('download'); await d.page.click(button); const file = await wait; assert.equal(file.suggestedFilename(), name); check(fs.readFileSync(await file.path(), 'utf8')); await d.says('#p-history [role=status]', name + ' was saved in your Downloads folder.')
  }
  await d.page.route('**/api/export/**', (r) => r.fulfill({ status: 500, json: { ok: false, code: 'disk', message: 'The history could not be read. Run the checks under "Check & repair".' } })); await d.page.click('#save-csv'); await d.says('#notes', 'The history could not be read.')
})

ui('Bot platforms: the key is sent once and stays nowhere', { scene: 'idle', allow: FAILED_REQUEST }, async (d) => {
  const KEY = 'op-test-0123456789-secret'
  const nowhere = async () => assert.deepEqual(await d.page.evaluate((k) => [document.documentElement.outerHTML.includes(k), [...document.querySelectorAll('input')].some((i) => i.value.includes(k)), JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage), history.state, location.href, document.cookie]).includes(k)], KEY), [false, false, false], 'the key is still in the window')
  await d.tab('platform'); await d.says('#p-platform', "It never looks at another program's window and never clicks or types in one."); await d.says('#pf-unverified', 'Not yet verified with the live service.')
  await d.says('#p-platform', 'Use only a key for virtual chips. The program leaves a table that says it is for real money, but it cannot check more than the platform tells it.')
  assert.equal(await d.$('pf-key').getAttribute('type'), 'password')
  await d.page.click('#pf-connect'); await d.says('#pf-problem', 'Please paste the key first.'); assert.equal(await d.page.evaluate(() => document.activeElement.id), 'pf-key'); assert.deepEqual(d.posts(), [])
  await d.page.fill('#pf-key', '  ' + KEY + ' '); await d.page.click('#pf-test'); await d.says('#pf-fine', 'The key works. Open Poker knows this bot. Paste the key again to connect.'); assert.deepEqual(d.f.requests.at(-1), { name: 'POST /api/platform/test', query: {}, body: { key: KEY } }); await nowhere()
  d.f.failNext = { code: 'refused', message: 'Open Poker did not accept the key. Copy it again from your account.' }; await d.page.fill('#pf-key', KEY); await d.page.click('#pf-connect'); await d.says('#pf-problem', 'Open Poker did not accept the key.'); assert.equal(await d.$('pf-fine').isVisible(), false); await nowhere()
  d.f.delay = 400; await d.page.fill('#pf-key', KEY); await d.page.press('#pf-key', 'Enter'); await d.page.waitForFunction(() => document.getElementById('pf-connect').hasAttribute('aria-busy')); await nowhere(); await d.says('#pf-text', 'Signed in as a bot'); d.f.delay = 0; assert.equal(d.f.requests.at(-1).name, 'POST /api/platform/connect')
  assert.equal(await d.$('pf-sign-in').isVisible(), false); await d.says('#s-platform', 'Signed in'); await nowhere()
  await d.page.click('#pf-disconnect'); await d.says('#pf-text', 'Not connected'); assert.equal(await d.$('pf-sign-in').isVisible(), true); await d.page.reload(); await d.drawn(); await nowhere()
})

ui('Bot platforms: its table shows only the cards the platform sent, and the state in words', { scene: 'platform-playing' }, async (d) => {
  await d.tab('platform'); await d.says('.platform-table .table-name', 'Open Poker table'); await d.says('#s-platform', 'Playing')
  for (let i = 0; i < 60; i++) {      // some hands, with every state of the table
    const v = d.f.platformView(), faces = await d.page.evaluate(() => [...document.querySelectorAll('.platform-table .seat')].map((s) => [...s.querySelectorAll('.card')].map((c) => c.dataset.face).join()))
    v.seats.forEach((s, k) => { if (s.cards.length) assert.match(faces[k], /^(dark,dark|light,light)$/); else assert.equal(faces[k], s.out ? 'slot,slot' : 'back,back') }); assert.equal(faces.filter((x) => /dark|light/.test(x)).length, 1)
    for (let k = 0; k < 3; k++) d.f.stepPlatform(); d.f.push(); await d.drawn()
  }
  await d.says('#s-time', /typical \d+ ms at Open Poker/); await d.clean('the table of a platform')
  // some platforms say only that the hand is over, not who won what
  d.f.patch = (s) => ({ ...s, platform: { ...s.platform, table: { ...s.platform.table, status: 'result', actor: -1, pot: 0, result: { winners: [], showdown: false, text: 'The hand is over' } } } }); d.f.push(); await d.says('.platform-table .pot', /^ ?The hand is over ?$/); await d.clean('a hand without a known winner'); d.f.patch = null
  d.f.ours = null; d.f.push(); await d.says('.platform-table', 'No decision yet'); await d.says('#s-time', 'no decisions yet'); await d.clean('before our first decision')
  assert.deepEqual([await d.text('#pf-hands'), await d.text('#pf-decisions'), await d.text('#pf-confirmed')], ['213', '611', '611'])
  d.f.patch = (s) => ({ ...s, platform: { ...s.platform, verified: true } }); d.f.push(); await d.page.waitForFunction(() => document.getElementById('pf-unverified').hidden)
})

ui('Solver study: opens in its own frame and closes again; other addresses are never loaded', { scene: 'idle' }, async (d) => {
  await d.tab('study'); await d.says('#st-text', 'The solver study is closed.'); await d.says('#st-load', 'decisions can take longer'); assert.equal(await d.page.locator('iframe').count(), 0)
  await d.says('#st-intro', 'The study is a program of its own and calculates with the older EightMax 5.39. The tables are played by the newer EightMax 5.41, if you do not choose another solver there. So the two can come to different answers.')
  await d.page.click('#st-start'); await d.says('#st-text', 'The solver study is starting.'); assert.equal(await d.$('st-stop').isVisible(), true); await d.says('#st-text', 'The solver study is open. It calculates with the older EightMax 5.39.')
  const frame = d.page.frameLocator('iframe'); await frame.locator('h1', { hasText: 'Study app (stand-in)' }).waitFor(); assert.equal(await d.page.locator('iframe').getAttribute('sandbox'), 'allow-scripts allow-same-origin allow-downloads allow-modals allow-forms'); assert.ok((await d.page.locator('iframe').boundingBox()).height > 500)
  // other pages and new states do not load it again
  await frame.locator('input').fill('kept'); await d.tab('play'); d.f.push(); await d.drawn(); await d.tab('study'); assert.equal(await frame.locator('input').inputValue(), 'kept')
  await d.page.click('#st-stop'); await d.page.waitForFunction(() => !document.querySelector('iframe')); assert.deepEqual(d.posts(), ['/api/study/start', '/api/study/stop'])
  for (const url of ['http://example.com/', 'https://127.0.0.1:1/', 'http://127.0.0.1.example.com:80/', 'http://127.0.0.1:80@example.com/', 'javascript:alert(1)', 'http://localhost:1/', '', null, 5]) { d.f.study = { status: 'running', url, text: 'x' }; d.f.push(); await d.drawn(); assert.equal(await d.page.locator('iframe').count(), 0, String(url)) }
  await d.scene('study-failed'); await d.says('#st-text', 'Solver study did not start in time.'); await d.says('#st-start', 'Try again')
})

ui('Check & repair: every finding with what to do, and every button', { scene: 'files-damaged' }, async (d) => {
  await d.says('#repair-count', '3'); await d.page.locator('#notes button').click(); assert.equal(await d.$('p-repair').isVisible(), true); assert.equal(await d.page.locator('#notes .message').count(), 0)
  const want = d.f.state().diagnostics, items = (await d.page.locator('#dg-list li').allInnerTexts()).map(plain); assert.equal(items.length, want.length); want.forEach((w, i) => { assert.ok(items[i].startsWith(w.label), items[i]); assert.ok(items[i].includes(w.text)); if (w.fix) assert.ok(items[i].includes(w.fix)) })
  await d.says('#fi-text', 'One file is not in order:'); await d.says('#fi-problems', 'app/solver/mwcli.exe')
  await d.page.click('#fi-security'); await d.page.waitForTimeout(100); assert.deepEqual(d.f.requests.at(-1), { name: 'POST /api/open', query: {}, body: { what: 'windows-security' } })
  await d.page.click('#dg-list li:first-child button'); await d.page.waitForTimeout(100); assert.deepEqual(d.f.requests.at(-1).body, { what: 'windows-security' })
  await d.page.click('#lo-open'); await d.page.waitForTimeout(100); assert.deepEqual(d.f.requests.at(-1).body, { what: 'logs' })
  await d.page.click('#dg-list li:nth-child(2) button'); await d.says('#fi-text', 'Checking the program files'); assert.equal(await d.$('fi-repair').isDisabled(), true); await d.says('#fi-text', 'All 41 program files are complete.'); assert.equal(d.posts().at(-1), '/api/files/repair')
  await d.page.click('#fi-check'); await d.says('#fi-text', 'Checking'); await d.says('#fi-text', 'All 41 program files are complete.'); assert.equal(d.posts().at(-1), '/api/files/check')
  await d.page.click('#dg-run'); await d.says('#dg-list', 'Checking'); await d.page.waitForFunction(() => document.querySelectorAll('#dg-list [data-mark=good]').length === 10); assert.equal(await d.$('repair-count').isVisible(), false); assert.equal(d.posts().at(-1), '/api/diagnostics/run')
  await d.scene('files-restored'); await d.says('#fi-problems', 'Replaced with the original.'); await d.scene('no-launcher'); await d.says('#fi-text', 'The program files are checked by the small EightMax window')
})

ui('Check & repair: the way to Windows Security is open whenever a file or the solver is in trouble', { scene: 'idle', media: { reducedMotion: 'reduce' } }, async (d) => {      // without movement: the colours of a button must not be measured in the middle of its change
  await d.tab('repair'); const there = () => d.$('fi-security').isVisible(), damaged = (problem) => ({ state: 'done', ok: false, count: 41, at: 1, restored: [], antivirus: false, text: 'One file is not in order.', problems: [{ path: 'app/solver/mwcli.exe', problem, text: 'The poker solver (mwcli.exe) is not in order.' }] })
  assert.equal(await there(), false, 'nothing is wrong')
  for (const problem of ['missing', 'changed', 'unreadable', 'removed-again', 'repair-failed']) { d.f.scene('idle'); d.f.fileState = damaged(problem); d.f.push(); await d.drawn(); assert.equal(await there(), true, problem) }
  for (const [status, want] of [['missing', true], ['blocked', true], ['starting', false], ['ready', false]]) { d.f.scene('idle'); d.f.solver = { ...d.f.solver, status }; d.f.push(); await d.drawn(); assert.equal(await there(), want, 'solver ' + status) }
  await d.scene('solver-blocked'); await d.clean('Windows Security beside the files'); await Promise.all([d.page.waitForResponse('**/api/open'), d.page.click('#fi-security')]); assert.deepEqual(d.f.requests.at(-1).body, { what: 'windows-security' })
})

ui('closing the window ends a test and leaves a platform: the page says so beforehand', { scene: 'check-running' }, async (d) => {
  await d.tab('repair'); assert.equal(await d.text('#pc-stay'), 'Keep this window open until the test is finished. If you close it, the test ends and the program closes.')
  await d.tab('platform'); assert.equal(await d.$('pf-stay').isVisible(), false)
  for (const status of ['connecting', 'signed-in', 'waiting', 'playing']) { d.f.scene('idle'); d.f.platform = { ...d.f.platform, status, text: 'Connected.' }; d.f.push(); await d.says('#pf-stay', 'If you close this window, the bot leaves the platform and the program closes.') }
  for (const status of ['off', 'error']) { d.f.scene('idle'); d.f.platform = { ...d.f.platform, status, text: 'Not connected' }; d.f.push(); await d.drawn(); assert.equal(await d.$('pf-stay').isVisible(), false, status) }
  // a paused session keeps the program open, so the sentence must not promise the opposite
  await d.scene('platform-paused'); assert.equal(await d.text('#pf-stay'), 'If you close this window, the bot leaves the platform.'); await d.tab('repair'); await d.scene('check-paused'); assert.equal(await d.text('#pc-stay'), 'Keep this window open until the test is finished. If you close it, the test ends.')
  const { graphics } = (await d.scene('graphics-running'), d.f), stay = 'Leave other programs closed until it is finished, or the measured times are wrong. If you close this window, the comparison ends'; assert.equal(await d.text('#gc-stay'), stay + ' and the program closes.'); await d.scene('paused', { tables: 2 }); d.f.graphics = graphics; d.f.push(); await d.drawn(); assert.equal(await d.text('#gc-stay'), stay + '.')
})

ui('Test this PC: quick and long, progress, cancel, result table, file with the results', { scene: 'idle' }, async (d) => {
  await d.tab('repair'); await d.says('#pc-hint', 'The quick test takes about 2 minutes')
  await d.page.click('#pc-long'); await d.says('#pc-text', 'Step 1 of 7: checking the solver.'); assert.deepEqual(d.f.requests.at(-1), { name: 'POST /api/check/run', query: {}, body: { length: 'long' } }); assert.equal(await d.$('pc-quick').isVisible(), false); await d.says('#s-play', 'Testing this PC'); await d.page.waitForFunction(() => document.getElementById('pc-progress').value >= 25)
  await d.page.click('#pc-cancel'); await d.says('#pc-result', 'You cancelled the test. No report was saved.'); assert.equal(await d.$('pc-save').isVisible(), false)
  await d.page.click('#pc-quick'); await d.says('#pc-result', 'Passed. This PC plays 10 tables at full speed without problems.')
  const r = d.f.check.result.rows, list = await rows(d.page, '#pc-result'); assert.deepEqual(list, r.map((x) => [String(x.tables), whole(x.decisions), whole(x.p50) + ' ms', whole(x.p95) + ' ms', whole(x.max) + ' ms', '0', '0', '0', x.cpu + '%', 'passed']))
  const wait = d.page.waitForEvent('download'); await d.page.click('#pc-save'); const file = await wait; assert.equal(file.suggestedFilename(), 'EightMax-PC-test.json'); assert.equal(JSON.parse(fs.readFileSync(await file.path(), 'utf8')).recommended, 10)
  await d.scene('check-problem'); const LESS = ' decisions the solver calculated less, so that its answers came in time.', TWO = 'Every action was correct, but 2 decisions took longer than 1.5 seconds, and for 41' + LESS, NINE = 'Every action was correct, but 9 decisions took longer than 1.5 seconds, and for 6,120' + LESS; await d.says('#pc-result', 'This PC plays up to 4 tables at full speed, but 2 decisions took longer than 1.5 seconds, and for 41 decisions the solver calculated less, so that its answers came in time. With 2 tables that did not happen.'); const bad = await rows(d.page, '#pc-result'); assert.deepEqual(bad.map((x) => x[0] + ' ' + x.at(-1)), ['1 passed', '2 passed', '4 passed', TWO + ' ' + TWO, '6 problem', 'Too many decisions took longer than 1.5 seconds. Too many decisions took longer than 1.5 seconds.', '8 problem', 'Table 3 was stopped because the solver was too slow three times in a row. Table 3 was stopped because the solver was too slow three times in a row.', '10 not played', 'Not played, because 8 tables could not be opened. Not played, because 8 tables could not be opened.', '4 for 30 min passed', NINE + ' ' + NINE]); assert.deepEqual(bad.find((x) => x[0] === '4').slice(4, 8), ['1,733 ms', '2', '2', '41'])
  await d.scene('playing', { tables: 2 }); assert.deepEqual([await d.$('pc-quick').isDisabled(), await d.$('pc-long').isDisabled()], [true, true]); await d.says('#pc-hint', 'Press Stop first. The test needs the whole PC.')
})

ui('Test this PC for four hours: it can be interrupted, goes on when the user says so, and shows everything it has measured', { scene: 'idle' }, async (d) => {
  const sees = async () => { await d.drawn(); const out = {}; for (const id of ['pc-quick', 'pc-long', 'pc-hours', 'pc-cancel', 'pc-kept', 'pc-go-on', 'pc-end', 'pc-save']) out[id.slice(3)] = await d.$(id).isVisible(); return Object.keys(out).filter((k) => out[k]).join(' ') }, sent = () => { const { name, body } = d.f.requests.at(-1); return [name, body] }
  await d.tab('repair'); await d.says('#pc-hint', 'the longest one a little more than 4 hours'); assert.equal(await sees(), 'quick long hours')
  await d.page.click('#pc-hours'); await d.says('#pc-stay', 'Keep this window open. If you close it, the test stops and the program closes. What was measured is kept, and the test can go on later.'); assert.deepEqual(sent(), ['POST /api/check/run', { length: 'hours' }]); assert.equal(await d.text('#pc-cancel'), 'Interrupt the test')
  await d.page.click('#pc-cancel'); await d.says('#pc-result', 'You cancelled the test. What was measured until then is kept.'); await d.says('#pc-kept-text', 'The test of 4 hours is not finished. Measured so far: 74 minutes.'); assert.equal(await sees(), 'quick long kept go-on end', 'a new one can only begin when this one is ended'); await d.clean('a test that is not finished')
  // a short test in between does not take it away
  await d.page.click('#pc-quick'); await d.says('#pc-result', 'Passed. This PC plays 10 tables at full speed without problems.'); assert.equal(await sees(), 'quick long kept go-on end save'); assert.equal(await d.page.locator('#pc-result .long-part').count(), 0)
  await d.page.click('#pc-go-on'); await d.says('#pc-text', 'Step'); assert.deepEqual(sent(), ['POST /api/check/run', { length: 'hours', goOn: true }]); assert.equal(await d.$('pc-kept').isVisible(), false); await d.says('#pc-result', '10 tables also went well for 4 hours.'); assert.equal(await sees(), 'quick long hours save')
  const h = d.f.check.result.hours, list = Object.fromEntries(await d.page.evaluate(() => [...document.querySelectorAll('#pc-result .long-part tbody tr')].map((r) => [...r.children].map((c) => c.innerText.replace(/\s+/g, ' ').trim())))), table = await rows(d.page, '#pc-result .scroll:not(.long-part)'); assert.match(table.at(-2)[0], /^10 for 4 h$/); assert.match(table.at(-1)[0], /^Every action was correct, and 99\.998 % .* For 8,950 decisions the solver calculated less/)
  assert.deepEqual([list.Played, list['Hands and decisions'], list['Time of a decision'], list['95 and 99 of 100 within'], list.Slowest, list['Over 1,500 ms'], list['Late answers'], list['With less calculation'], list['Graphics card'], list['Memory of the app'], list['Carried out twice'], list['Tried on purpose'], list.Interrupted],
    ['4 h with 10 tables', whole(h.hands) + ' and ' + whole(h.decisions), 'half within 117 ms, average 131 ms', '236 ms and 341 ms', whole(h.max) + ' ms', '11 decisions, and 1 never came; 99.998% were in time', '12, none of them was used', '8,950 decisions, so that the answers came in time', '3% on average, highest 9%', '142 MB at the beginning, 152 MB at the end, without its window and the solver', '0 times', '96 times, 0 times with a problem', '1 time']); await d.clean('the numbers of four hours')
  // of another version: it can only be ended. And while tables play it cannot go on.
  await d.scene('check-unfinished-old'); assert.equal(await sees(), 'quick long kept end'); await d.page.click('#pc-end'); await d.says('#pc-result', 'also went well for 4 hours'); assert.deepEqual(sent(), ['POST /api/check/end', {}]); assert.equal(await sees(), 'quick long hours save')
  // a version that wrote down only the last try of a decision began the test: nobody can say how many decisions took longer than the limit
  d.f.patch = (s) => { const c = s.check; return { ...s, check: { ...c, result: { ...c.result, hours: { ...c.result.hours, over: null, lastTryOnly: 900 } } } } }; d.f.push(); await d.says('#pc-result .long-part', /Over 1,500 ms not known, an older version began this test Late answers 12, none of them was used/); d.f.patch = null; d.f.push()
  // a file that another program holds: nothing can be done with it at the moment. And a finished test whose report could not be written can only be saved once more
  await d.scene('check-unfinished-shut'); await d.says('#pc-kept-text', 'its file cannot be opened at the moment.'); assert.equal(await sees(), 'quick long kept'); await d.clean('a file that is held')
  await d.scene('check-hours-unsaved'); await d.says('#pc-result', 'What was measured is kept, so you can try again.'); await d.says('#pc-kept-text', 'its report is not on the disk yet.'); assert.equal(await sees(), 'quick long kept end save'); await d.clean('a report that could not be saved')
  await d.page.click('#pc-end'); await d.page.waitForSelector('#pc-kept', { state: 'hidden' }); assert.deepEqual(sent(), ['POST /api/check/end', {}]); assert.equal(await sees(), 'quick long hours save'); assert.doesNotMatch(await d.text('#pc-result'), /could not be saved/)
  await d.scene('check-hours'); await d.says('#pc-text', '2 hours 46 minutes left.'); await d.clean('the four-hour test plays')
  await d.scene('playing', { tables: 2 }); d.f.check = { ...d.f.check, unfinished: { minutes: 1, of: 240, canGoOn: true, text: 'The test of 4 hours is not finished.' } }; d.f.push(); await d.says('#pc-kept-text', 'not finished'); assert.deepEqual([await d.$('pc-go-on').isDisabled(), await d.$('pc-end').isDisabled()], [true, false])
})

// ---- "Compare graphics card and processor"

const STILL = { reducedMotion: 'reduce' }, HELPS = 'The graphics card helps: with it a large calculation on the flop was 6.2 times as fast as with the processor alone. Both came to the same result.', RUNS = /^The comparison has been running for \d+ seconds?\. How long it takes is different on every PC\. After 20 minutes it ends by itself\.$/
/** Which parts of the comparison are on the screen. */
const parts = async (d) => { await d.drawn(); const out = []; for (const id of ['run', 'stop', 'hint', 'running', 'result']) if (await d.$('gc-' + id).isVisible()) out.push(id); return out.join(' ') }

ui('Does the graphics card help? The button, what is told while it runs, Stop, the result, and once more', { scene: 'idle', media: STILL }, async (d) => {
  const sent = () => { const { name, query, body } = d.f.requests.at(-1); return [name, query, body] }, start = async () => { await d.page.click('#gc-run'); await d.says('#gc-text', RUNS); assert.equal(await parts(d), 'stop running'); assert.deepEqual(sent(), ['POST /api/graphics/run', {}, {}]) }
  await d.tab('repair'); assert.equal(await parts(d), 'run'); assert.equal(await d.text('#gc-run'), 'Compare graphics card and processor'); await d.says('#dg-list > li:last-child', 'Graphics card and processor were not compared yet.')
  d.f.compareMs = 1e9; await start(); await d.says('#gc-text', 'running for 1 second.'); await d.says('#s-play dd', 'Testing the graphics card'); assert.equal(await d.page.title(), 'Testing the graphics card - EightMax Workbench'); await d.clean('the comparison runs')
  await d.page.click('#gc-stop'); await d.says('#gc-result', 'You stopped the comparison'); assert.deepEqual(sent(), ['POST /api/graphics/stop', {}, {}]); assert.equal(await d.text('#gc-result'), COMPARISON.stopped); assert.equal(await parts(d), 'run result'); await d.says('#s-play dd', 'Ready to start')
  d.f.compareMs = 600; await start(); await d.says('#gc-result', HELPS); assert.equal(await parts(d), 'run result'); assert.equal(await d.page.locator('#gc-result h3').count(), 0); await d.says('#dg-list > li:last-child', HELPS)
  assert.equal(await d.text('#gc-result > p'), 'You do not have to change anything. This was one calculation, measured on this PC. Others can gain more or less. Solver study can use a graphics card for calculations on the flop and the turn between two players. The live solver and the tables never use one.')
  const list = await rows(d.page, '#gc-result'), when = list.pop(); assert.deepEqual(list, [['Graphics card', 'NVIDIA GeForce RTX 5080, 15.9 GB'], ['One round, processor alone', '5.21 s'], ['One round, with the card', '0.84 s'], ['Results', 'the same'], ['Threads of the processor', '16, as in Solver study']]); assert.equal(when[0], 'Compared'); assert.match(when[1], /^today, \d\d:\d\d, took 1 min 45 s$/); await d.clean('the result')
  // a comparison that was stopped does not take away the one before; and the emergency stop ends one as well
  d.f.compareMs = 1e9; await start(); await d.page.click('#gc-stop'); await d.says('#gc-result', 'You stopped the comparison'); assert.ok((await d.text('#gc-result')).startsWith(COMPARISON.stopped + ' The comparison before ' + HELPS)); assert.equal((await rows(d.page, '#gc-result')).length, 6); await d.clean('stopped, with an earlier result')
  await start(); await d.page.keyboard.press('Escape'); await d.says('#gc-result', 'The emergency stop ended the comparison, so it has no result.'); assert.equal(await parts(d), 'run hint result'); assert.equal(await d.text('#gc-hint'), 'The emergency stop is still active. Press Reset first.'); assert.equal(await d.$('gc-run').isDisabled(), true)
})

ui('Does the graphics card help? Every end of a comparison in its own words, and numbers only where something was measured', { scene: 'idle', size: 'laptop', media: STILL }, async (d) => {
  await d.tab('repair'); const THREADS = 'Threads of the processor', ALL = ['Graphics card', 'One round, processor alone', 'One round, with the card', 'Results', THREADS, 'Compared'], OTHER = { card: 'Intel(R) UHD Graphics 770', memoryMB: 12999, instead: 'NVIDIA GeForce RTX 4060 Ti', processorSeconds: 2, cardSeconds: 5, times: 0.4 }
  for (const [result, mark, names, words] of [
    [{}, 'good', ALL, HELPS], [{ processorSeconds: 1.1, cardSeconds: 1, times: 1.1 }, 'good', ALL, 'helps a little: with it a large calculation on the flop was 1.1 times as fast'], [{ processorSeconds: 1, cardSeconds: 1, times: 1 }, 'good', ALL, 'makes no difference'],
    [{ processorSeconds: 2, cardSeconds: 5, times: 0.4 }, 'warn', ALL, 'does not help, it is slower: with it a large calculation on the flop took 2.5 times as long'], [OTHER, 'warn', ALL, 'This was the Intel(R) UHD Graphics 770, not your NVIDIA GeForce RTX 4060 Ti.'],
    [{ kind: 'differs' }, 'bad', ['Graphics card', 'Results', THREADS, 'Compared'], 'its results cannot be trusted'], [{ kind: 'unused' }, 'warn', ['Graphics card', 'Results', THREADS, 'Compared'], 'It is not known whether the graphics card is faster'],
    ...[['broke', 'stopped in the middle'], ['unfit', 'the solver cannot calculate on it'], ['memory', 'not enough free memory']].map(([kind, words]) => [{ kind }, 'warn', ['Graphics card', THREADS, 'Compared'], words]),
    [{ kind: 'none' }, 'off', ['Compared'], 'No graphics card was found'], [{ kind: 'driver' }, 'off', ['Compared'], 'this PC has no driver'], ...[['crashed', 'ended unexpectedly'], ['slow', 'not finished after 20 minutes'], ['unclear', 'could not be understood']].map(([kind, words]) => [{ kind }, 'warn', ['Compared'], words]),
  ]) {
    await d.scene('graphics-done', { result }); const r = d.f.graphics.result, where = JSON.stringify(result), list = await rows(d.page, '#gc-result'), is = Object.fromEntries(list)
    assert.equal(await d.text('#gc-result .state-line'), r.text, where); assert.ok(r.text.includes(words), r.text); assert.equal(await d.text('#gc-result > p'), r.meaning, where); assert.equal(await d.page.locator('#gc-result .mark').getAttribute('data-mark'), mark, where); assert.deepEqual(list.map((x) => x[0]), names, where)
    assert.doesNotMatch(await d.text('#gc-result'), /null|undefined|NaN|–/, where); if (names === ALL) assert.deepEqual([is[ALL[1]], is[ALL[2]]], [r.processorSeconds.toFixed(2) + ' s', r.cardSeconds.toFixed(2) + ' s']); if (names.includes('Results')) assert.equal(is.Results, r.kind === 'differs' ? 'different' : 'the same')
    const line = d.page.locator('#dg-list > li:last-child'); assert.ok(plain(await line.innerText()).includes(r.text), where); assert.equal(await line.locator('.mark').getAttribute('data-mark'), r.kind === 'differs' ? 'warn' : 'good', where); assert.equal(await parts(d), 'run result'); await d.clean(where)
  }
  for (const why of ['missing', 'changed', 'blocked', 'ended']) { await d.scene('graphics-failed', { why }); assert.equal(await d.text('#gc-result'), COMPARISON[why]); await d.clean('not started, ' + why) }
  await d.scene('graphics-failed', { before: true }); assert.ok((await d.text('#gc-result')).startsWith(COMPARISON.missing + ' The comparison before ' + HELPS))
})

ui('Does the graphics card help? The name of a card is only text, however long it is and whatever stands in it', { scene: 'idle', media: STILL }, async (d) => {
  await d.tab('repair'); const LONG = 'NVIDIA GeForce RTX 4060 Ti SUPER OC Founders Edition 16 GB with a name of eighty', names = [LONG.slice(0, 80), 'X'.repeat(80), '<img src=x onerror="document.title=1"> & <b>"bold"</b>', '<script>document.title=2</script>&lt;i&gt;', "{{7*7}} ${1} 'quoted' \\ %s"]
  for (const [width, height] of [[1920, 1080], [1366, 768], [1093, 614], [760, 700], [480, 700]]) {
    await d.page.setViewportSize({ width, height })
    for (const card of names) for (const result of [{ card }, { card, instead: card, processorSeconds: 2, cardSeconds: 5, times: 0.4 }]) {
      await d.scene('graphics-done', { result }); const where = width + 'x' + height + ', ' + card; assert.equal((await rows(d.page, '#gc-result'))[0][1], card + ', 15.9 GB', where); if (result.instead) assert.ok((await d.text('#gc-result .state-line')).includes(' This was the ' + card + ', not your ' + card + '. '), where)
      assert.equal(await d.page.evaluate(() => document.querySelectorAll('#gc-result :is(img, b, i, script), #dg-list :is(img, i, script)').length), 0, where); await d.clean(where)
    }
  }
  assert.match(await d.page.title(), /^Ready to start - EightMax Workbench$/)
})

ui('Does the graphics card help? The button is off with the reason beside it when the app would refuse, and while it runs nothing else can start', { scene: 'playing', tables: 2, allow: FAILED_REQUEST, media: STILL }, async (d) => {
  const RUNNING = 'Graphics card and processor are being compared. Wait until that is finished, or press "Stop the comparison" on the page "Check & repair" first.', STUDY = 'Solver study is open, and it uses the graphics card and the processor too. Press "Close the study" on the page "Solver study" first.'
  const is = async (words, where) => { assert.equal(await parts(d), words ? 'run hint' : 'run', where); assert.equal(await d.$('gc-run').isDisabled(), !!words, where); if (words) assert.equal(await d.text('#gc-hint'), words, where); await d.clean('the button, ' + where) }
  await d.tab('repair'); await is('Tables are playing in the simulator. Press Pause or Stop there first.', 'tables play')
  for (const [scene, words] of [['checking', 'Tables are playing in the simulator. Press Pause or Stop there first.'], ['check-running', 'The test of this PC is running. Wait until it is finished, or cancel it first.'], ['platform-waiting', 'A bot platform is connected. Press Disconnect on the page "Bot platforms" first: simulator and platform never play at the same time.'], ['emergency', 'The emergency stop is still active. Press Reset first.'], ['study-starting', STUDY], ['study-running', STUDY], ['study-failed', ''], ['paused', ''], ['stopped', ''], ['idle', '']]) { await d.scene(scene, { tables: 2 }); await is(words, scene) }
  await d.scene('library'); d.f.library.answer('POST /api/library/review', null, { ids: [d.f.library.hands[0].id] }); d.f.push(); await d.says('#gc-hint', 'The study library is calculating.'); await is('The study library is calculating. Wait until it is finished, or cancel the calculation there first.', 'the library calculates'); d.f.library.finish(); d.f.push(); await d.$('gc-hint').waitFor({ state: 'hidden' }); await is('', 'the library is finished')
  // the page did not know yet that something else has started: the app refuses, and its words are shown
  const n = d.posts().length; d.f.refuse['POST /api/graphics/run'] = STUDY; await d.page.click('#gc-run'); await d.says('#notes', STUDY); assert.equal(d.posts().length, n + 1); assert.equal(await d.$('gc-run').isEnabled(), true); await d.clean('refused by the app')
  // the other way round
  await d.scene('graphics-running'); for (const id of ['pc-quick', 'pc-long', 'pc-hours']) assert.equal(await d.$(id).isDisabled(), true, id); assert.equal(await d.text('#pc-hint'), 'Graphics card and processor are being compared. The test can start after that.')
  const { graphics } = d.f; await d.scene('check-unfinished'); d.f.graphics = graphics; d.f.push(); await d.drawn(); assert.deepEqual([await d.$('pc-go-on').isDisabled(), await d.$('pc-end').isDisabled()], [true, false]); await d.clean('a test that is not finished, while the comparison runs')
  await d.tab('platform'); await d.page.fill('#pf-key', 'op-0123456789-abcdefgh'); assert.equal(await d.$('pf-connect').isDisabled(), true); assert.equal(await d.text('#pf-why'), RUNNING); await d.clean('Bot platforms while the comparison runs')
  await d.tab('play'); assert.equal(await d.text('#setup-what'), RUNNING); assert.deepEqual([await d.$('do-start').isDisabled(), await d.$('setup-start').isDisabled()], [true, true]); await d.clean('Play while the comparison runs')
  await d.tab('study'); await d.page.click('#st-start'); await d.says('#notes', RUNNING); assert.equal(d.f.study.status, 'off'); await d.clean('Solver study while the comparison runs')
  await d.page.waitForTimeout(1100); d.f.endComparison(COMPARISON.stopped); d.f.push(); await d.page.waitForFunction(() => !document.querySelector('#notes .message'))      // the refusal is out of date now
  await d.scene('paused', { tables: 2 }); assert.equal(await d.$('do-resume').isDisabled(), false); d.f.graphics = graphics; d.f.push(); await d.drawn(); assert.equal(await d.$('do-resume').isDisabled(), true); await d.says('#notes', RUNNING); assert.equal(await d.page.locator('#notes button', { hasText: 'Resume' }).isDisabled(), true); await d.clean('paused tables while the comparison runs')
  await d.scene('idle'); await d.tab('repair'); for (const id of ['pc-quick', 'pc-long', 'pc-hours', 'gc-run']) assert.equal(await d.$(id).isDisabled(), false, id)
})

ui('Help: the manual opens, the version is shown, the words are explained', { scene: 'idle' }, async (d) => {
  await d.tab('help'); await d.says('#he-version', 'EightMax Workbench 0.37.0, milestone 6.14, build 0123456789abcdef. Solver: EightMax 5.41, build 4c1d0e7fa2b98356.')
  await d.page.click('#he-manual'); await d.page.waitForTimeout(100); assert.deepEqual(d.f.requests.at(-1), { name: 'POST /api/open', query: {}, body: { what: 'manual' } })
  const text = await d.text('#p-help'); for (const word of ['BB, big blind', 'Ante', 'All-in', 'Estimate, value', 'EV', 'Table on hold', 'Esc', 'Ctrl Alt F12', 'UTG', 'BTN', 'It does not look at the screen', 'It does not move the mouse or press keys', 'It does not play for real money', 'Straddle, rake, buy-in', '62 of 100 times', 'Others can hold', 'Estimated loss', 'Close decision', 'Rare situation', 'I want to play myself', 'Replay hands', 'Saved games', 'Taken, learned', 'Thin line in a bar', 'Adjusted to a player', 'Practice opponents', 'Stage of a tournament', 'Risk with prizes', 'Keep in the library', 'Study library, Solver study', 'Review, score', 'Good, fine, mistake', 'Chance error (±)', 'Mark, tag', '↑ ↓']) assert.ok(text.includes(word), word)
  // sentences that say exactly what the app does, no more and no less
  for (const words of ['All play stops at once and stays stopped until you press Reset. A calculation of the Study library ends, too. Solver study and the Study library stay open, because they play no tables. Then open Check & repair.', 'This table waits and the others go on. The table says why. Try again continues it, or Continue if you held it yourself.',
    'What the solver expects a choice to bring on average, in big blinds and compared with folding. In a tournament with several prizes it is the expected share of all prizes, in percent. It is called EV in poker books. It is an estimate and can be wrong, most of all for a raise that the solver practically never makes itself.',
    'The solver, EightMax 5.41, follows a strategy that it has learned by playing against itself. From the actions of the others it works out which hands they can hold. Then it estimates what each choice is worth. Mostly it plays the hand to its end some thousand times for this. On the river between two players it calculates the rest of the hand directly instead.',
    'In the simulator the solver adjusts to a player who clearly differs from this strategy. You can switch this off before the start. On a bot platform it plays the same against everybody.', 'It does this only in the simulator, not on a bot platform.', 'The older solvers 5.40 and 5.39 can still be chosen. Where one of them has calculated something, the app says so.',
    'Learned: how often it would do this by heart, before it has calculated anything. Before the flop that includes some weak calls that it makes on purpose, so that raising with any two cards does not pay against it. A raise that it seldom or never makes with this hand is not listed there, because its value could only be guessed, so these numbers can add up to less than 100. After the flop other sizes are listed too, with the word never. Taken: how often it does this now, after calculating. Against an all-in before the flop from a player it does not know yet, it mostly goes on about as often as it has learned, even when the estimate says otherwise: a stranger may go all-in with other hands than the solver expects.', 'counts as a small mistake at most, and as nothing when the solver also often takes it now. A fold or a call that it takes now at least every second time counts as nothing, either.', 'If the solver also often takes such a choice now, it is called good, however much better another one looks. So is a fold or a call that it takes now at least every second time. Then the page shows the difference and says that it is not counted.', 'The table in detail says from how many decisions every habit comes, and how sure the solver is', 'With solver 5.41, a difference that can be chance is not counted, and neither is a choice that it often takes itself, as long as it costs no more than a small mistake.', 'Most have one strong habit, and none of them calculates.',
    'Solver 5.41: it often takes more than one choice here, each at least 25 of 100 times. The older solvers: at first it was not clear which choice is best, so they calculated more hands.', 'Its numbers are estimates. Very deep stacks and unusual bets are covered only roughly, and so is the rake.',
    'It mixes its play so that it cannot be read, and it also follows what it has learned. So it does not always take the choice with the best estimate.', 'F folds, C checks or calls. A call that takes all your chips also needs Enter.', 'goes to the field for your bet. Enter in this field raises.',
    'Good: nothing else was clearly better. Fine: it has cost up to 0.1 BB, or 1% of the pot if that is more. Small mistake: up to 0.5 BB or 4%. Mistake: up to 2 BB or 12%. Big mistake: more. What the solver plays now and then itself is called fine, and what it plays often is called good, as long as it costs no more than a small mistake.', 'A review speaks of a mistake only when the loss is more than twice as large, and says whether it is likely or clear.',
    'It can connect to one platform that offers an official interface for bots: Open Poker. So far this was tested only with a stand-in, not with the live service.', 'It does not play for real money. If a platform says that a table is for real money, the program leaves it at once.']) assert.ok(text.includes(words), words)
  assert.doesNotMatch(text, /one round of betting|too often|as a model for your own/, 'this is true only of the old way of deciding')
})

ui('answers that came too late are told also when no decision has been played yet', { scene: 'playing', tables: 1 }, async (d) => {
  d.f.patch = (s) => { s.performance = { ...s.performance, latency: { count: 0, over: 0, late: 3, p50: null, p95: null, max: null } } }; d.f.push()
  await d.says('#s-time', '3 late'); assert.doesNotMatch(await d.text('#s-time'), /no decisions yet/); assert.equal(await d.page.locator('#s-time .mark').getAttribute('data-mark'), 'warn')
  await d.tab('performance'); assert.equal(await d.text('.tile >> nth=3'), 'Over 1,500 ms – the limit for a decision; 3 late answers thrown away')
  d.f.patch = (s) => { s.performance = { ...s.performance, latency: { count: 41, over: 1, late: 1, lighter: 20, p50: 90, p95: 200, max: 1700 } } }; d.f.push(); await d.page.waitForFunction(() => document.querySelector('.tile:nth-child(4) .hint').textContent === 'of 41 decisions; 1 late answer thrown away; 20 decided with less calculation')
  d.f.patch = (s) => { s.performance = { ...s.performance, latency: { count: 0, over: 0, late: 0, p50: null, p95: null, max: null } } }; d.f.push(); await d.says('#s-time', 'no decisions yet'); await d.page.waitForFunction(() => document.querySelector('.tile:nth-child(4) .hint').textContent === 'the limit for a decision')
})

ui('Performance: the numbers of the bot are told apart from those of the simulator', { scene: 'platform-playing' }, async (d) => {
  await d.tab('performance'); const s = d.f.state().platform.table.stats; assert.ok(s.decisions > 1)
  await d.says('#p-performance', `Your bot at Open Poker: ${s.decisions} decisions, typical ${s.p50} ms, 95 of 100 under ${s.p95} ms, ${s.late} late answer${s.late === 1 ? '' : 's'}. The numbers below belong to the simulator.`); await d.clean('with a line about the bot')
  await d.scene('playing', { tables: 2 }); assert.doesNotMatch(await d.text('#p-performance'), /Your bot at/)
})

ui('Check & repair: no button leads to the page that is open', { scene: 'paused-solver', tables: 4 }, async (d) => {
  await d.page.locator('#notes button', { hasText: 'Open "Check & repair"' }).click(); await d.$('p-repair').waitFor()
  await d.drawn(); assert.equal(await d.page.locator('#notes button', { hasText: 'Check & repair' }).count(), 0); assert.ok((await d.text('#notes')).length > 20, 'the reason is still told')
  await d.tab('play'); assert.equal(await d.page.locator('#notes button', { hasText: 'Open "Check & repair"' }).count(), 1)
})

ui('Bot platforms: Connect is offered only when the app would not refuse it, and the reason is told', { scene: 'playing', tables: 2 }, async (d) => {
  const is = async (words) => { await d.drawn(); assert.equal(await d.$('pf-connect').isEnabled(), !words); if (words) await d.says('#pf-why', words); else assert.equal(await d.$('pf-why').isVisible(), false); await d.clean('Bot platforms, ' + (words || 'free')) }
  await d.tab('platform'); await d.page.fill('#pf-key', 'op-0123456789-abcdefgh'); await is('Tables are playing in the simulator. Press Pause or Stop there first.')
  await d.page.press('#pf-key', 'Enter'); await d.page.waitForTimeout(100); assert.equal(await d.page.inputValue('#pf-key'), 'op-0123456789-abcdefgh', 'the key stays'); assert.ok(!d.posts().includes('/api/platform/connect'))
  await d.scene('paused', { tables: 2 }); await is(''); await d.scene('emergency', { tables: 2 }); await is('The emergency stop is still active. Press Reset first.'); await d.scene('check-running'); await is('The test of this PC is running. Wait until it is finished, or cancel it first.')
  assert.match(await d.page.title(), /^Testing this PC - EightMax Workbench$/); await d.scene('idle'); await is('')
})

ui('Bot platforms: the table of the bot keeps its size while its actions come and go, and never collapses', { scene: 'platform-playing', media: { reducedMotion: 'reduce' } }, async (d) => {
  await d.tab('platform')
  for (const [width, height] of [[1920, 1080], [1536, 864], [1366, 768], [1280, 720], [1100, 800], [1093, 540], [911, 512], [683, 467]]) {
    await d.page.setViewportSize({ width, height }); d.f.push(); await d.drawn(); const sizes = new Set()
    for (let i = 0; i < 9; i++) { d.f.stepPlatform(); d.f.push(); await d.drawn(); sizes.add(await d.page.evaluate(() => { const t = document.querySelector('#pf-table .table'), s = t.querySelector('.stage'); return t.offsetWidth + 'x' + t.offsetHeight + ', table ' + s.offsetWidth + 'x' + s.offsetHeight })); if (i % 4 === 0) await d.clean(width + 'x' + height) }
    assert.equal(sizes.size, 1, width + 'x' + height + ': ' + [...sizes].join('; ')); assert.ok(Number(/, table \d+x(\d+)/.exec([...sizes][0])[1]) > 200, width + 'x' + height + ': ' + [...sizes][0])
  }
  // the page opened fresh in a small window
  await d.page.setViewportSize({ width: 911, height: 512 }); await d.page.goto(d.base + '/#' + d.f.token); await d.page.reload(); await d.page.waitForFunction(() => document.documentElement.dataset.link === 'on'); await d.tab('platform'); await d.drawn(); assert.ok(await d.page.evaluate(() => document.querySelector('#pf-table .stage').offsetHeight) > 200); await d.clean('opened in a small window')
})
