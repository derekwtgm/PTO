'use strict'
// The page "Play" and the five buttons, in a real browser: set-up, start, pause, resume, stop, emergency stop, tables,
// one table in detail, hold and try again, messages, keyboard, odd data, smoothness with ten tables.
//   node --test tests/ui/play.test.js
const assert = require('node:assert/strict'), { ui, FAILED_REQUEST } = require('./browser.js'), { DEFAULTS, MIXED } = require('./fixture.js')
const SCENES = ['idle', 'checking', 'playing', 'paused', 'paused-dashboard', 'paused-check', 'paused-slow', 'paused-solver', 'paused-all-held', 'held', 'stopped', 'emergency', 'emergency-idle', 'solver-blocked', 'files-damaged', 'check-running', 'platform-playing']
const buttons = (page) => page.evaluate(() => Object.fromEntries(['start', 'pause', 'resume', 'stop', 'emergency'].map((k) => [k, !document.getElementById('do-' + k).disabled])))
const plain = (x) => x.replace(/\u00a0/g, ' '), size = (chips, bb) => (Math.round(chips * 10 / bb) / 10).toFixed(1)
/** After the flop, a raise that did not have to answer a bet is called a bet. */
const first = (x) => x.street !== 'preflop' && x.choices.some((c) => c.type === 'check')

ui('in every situation exactly the buttons work that the app allows', {}, async (d) => {
  for (const scene of SCENES) {
    await d.scene(scene, { tables: 4 }); const { reset, ...can } = d.f.state().session.can
    assert.deepEqual(await buttons(d.page), can, scene); assert.equal(await d.page.locator('#notes button', { hasText: 'Reset' }).count(), reset ? 1 : 0, scene)
  }
  // the app decides, not the page: a state that never occurs otherwise
  d.f.scene('playing', { tables: 2 }); d.f.patch = (s) => { s.session.can = { start: true, pause: false, resume: true, stop: false, emergency: false } }; d.f.push()
  await d.page.waitForFunction(() => document.getElementById('do-emergency').disabled); assert.deepEqual(await buttons(d.page), { start: true, pause: false, resume: true, stop: false, emergency: false })
  d.f.patch = (s) => { delete s.session.can }; d.f.push(); await d.page.waitForFunction(() => document.getElementById('do-start').disabled)
  assert.deepEqual(await buttons(d.page), { start: false, pause: false, resume: false, stop: false, emergency: false }, 'without a word from the app nothing is offered')
})

ui('Start opens the tables step by step; Pause, Resume and Stop do what they say', { scene: 'idle' }, async (d) => {
  d.f.live = true
  assert.equal(await d.text('#setup-what'), '4 tables, practice hands, 8 players each, stacks of 25 BB, normal speed.')
  await d.page.click('.count-box >> nth=4'); await d.page.click('label:has(input[name=speed][value=fast])')
  assert.equal(await d.text('#setup-what'), '8 tables, practice hands, 8 players each, stacks of 25 BB, fast.')
  await d.page.click('#setup-start')
  await d.says('#run-step-text', 'Checking 1 table before opening more'); assert.equal(await d.$('setup').isVisible(), false)
  assert.deepEqual(d.f.requests.find((r) => r.name === 'POST /api/session/start').body, { config: { ...DEFAULTS, tables: 8, speed: 'fast' } })
  await d.says('#grid .table:nth-child(8) .notice', 'Opens after the check of the other tables')
  d.f.passChecks(); d.f.push(); await d.says('#s-play dd', '8 tables playing'); assert.equal(await d.$('run-step').isVisible(), false)
  assert.match(await d.page.title(), /^8 tables playing - EightMax Workbench$/)
  await d.page.click('#do-pause'); await d.says('#s-play dd', 'Paused'); await d.says('#notes', 'You pressed Pause. Nothing plays until you press Resume.')
  await d.page.click('#do-resume'); await d.says('#s-play dd', '8 tables playing'); assert.equal(await d.page.locator('#notes .message').count(), 0)
  await d.page.click('#do-stop'); await d.says('#s-play dd', 'Stopped'); await d.says('#last-text', /8 tables, practice hands.* hands? and .* decisions were played, a typical decision took \d+ ms/)
  await d.page.click('#last-tables'); assert.equal(await d.page.locator('#grid .table').count(), 8); await d.says('#last-tables', 'Hide its tables')
  await d.page.click('#last-history'); assert.equal(await d.$('p-history').isVisible(), true)
  await d.page.click('#do-start'); await d.says('#run-step-text', 'Checking 1 table'); assert.equal(await d.$('p-play').isVisible(), true)      // Start in the bar works from every page with the same settings
  assert.equal(d.f.requests.filter((r) => r.name === 'POST /api/session/start').at(-1).body.config.tables, 8)
})

ui('the simulator waits for a bot platform or a test: the reason stands beside the grey button and in the message', { scene: 'platform-waiting' }, async (d) => {
  const CONNECTED = 'A bot platform is connected. Press Disconnect on the page "Bot platforms" first: simulator and platform never play at the same time.', TESTING = 'The test of this PC is running. Wait until it is finished, or cancel it first.'
  for (const [scene, words] of [['platform-waiting', CONNECTED], ['platform-playing', CONNECTED], ['check-running', TESTING]]) {
    await d.scene(scene); assert.equal(await d.text('#setup-what'), words, scene); assert.equal(await d.$('setup-start').isDisabled(), true); assert.equal((await buttons(d.page)).start, false)
    await d.page.click('.count-box >> nth=2'); assert.equal(await d.text('#setup-what'), words, 'the reason stays while something is chosen'); await d.page.fill('#tables-own', '3'); await d.page.press('#tables-own', 'Enter'); await d.page.waitForTimeout(100); assert.deepEqual(d.posts(), [], 'Enter starts what the button does not start')
  }
  for (const [scene, words] of [['platform-paused', CONNECTED], ['check-paused', TESTING]]) {
    await d.scene(scene); assert.deepEqual((await d.page.locator('#notes .message p').allInnerTexts()).map(plain), ['You pressed Pause. Nothing plays until you press Resume. ' + words])
    assert.equal(await d.page.locator('#notes button', { hasText: 'Resume' }).isDisabled(), true); assert.equal((await buttons(d.page)).resume, false)
  }
  // when nothing is in the way any more, the description of the set-up comes back with the number that was typed
  await d.scene('check-running'); await d.page.click('.count-box >> nth=0'); d.f.check = { ...d.f.check, state: 'cancelled' }; d.f.push(); await d.says('#setup-what', /^1 table, practice hands/); assert.equal(await d.$('setup-start').isDisabled(), false)
})

ui('every table on the screen says what the app says', { scene: 'playing', tables: 10, size: 'large' }, async (d) => {
  const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'], SUITS = 'cdhs'
  const cards = (list) => list.map((c) => RANKS[c >> 2] + SUITS[c & 3])
  for (let round = 0; round < 6; round++) {
    d.f.advance(1 + round * 3); d.f.push(); await d.drawn()
    const seen = await d.page.evaluate(() => [...document.querySelectorAll('#grid .table')].map((t) => ({
      name: t.querySelector('.table-name').textContent, hand: t.querySelector('.table-hand').textContent, pot: t.querySelector('.pot').textContent, last: t.querySelector('.sentence').textContent, took: t.querySelector('.took').textContent,
      board: [...t.querySelectorAll('.board .card')].filter((c) => c.dataset.face === 'light').map((c) => c.textContent + c.dataset.suit),
      seats: [...t.querySelectorAll('.seat')].map((s) => ({ pos: s.querySelector('.pos').textContent, stack: s.querySelector('.stack').textContent, cards: [...s.querySelectorAll('.card')].filter((c) => c.dataset.suit).map((c) => c.textContent + c.dataset.suit), dealer: !s.querySelector('.dealer').hidden, tone: s.dataset.tone || '', amount: s.querySelector('.amount').textContent, sr: s.querySelector('.sr').textContent })) })))
    const state = d.f.state().tables
    assert.equal(seen.length, 10)
    state.forEach((t, i) => {
      const v = seen[i], where = 'table ' + t.id + ', round ' + round
      assert.equal(v.name, 'Table ' + t.id); assert.equal(v.hand, 'Hand ' + t.hand, where); assert.deepEqual(v.board, cards(t.board), where)
      if (!t.result) assert.equal(plain(v.pot), 'Pot ' + size(t.pot, t.bb) + ' BB', where)
      const x = t.decision, words = { fold: 'folds', check: 'checks', call: (x.allIn ? 'calls all-in with ' : 'calls ') + size(x.paid, x.bb) + ' BB', raise: (x.allIn ? 'goes all-in to ' : first(x) ? 'bets ' : 'raises to ') + size(x.amount, x.bb) + ' BB' }[x.type]
      assert.equal(plain(v.last), x.position + ' ' + words, where); assert.equal(plain(v.took), x.ms + ' ms', where)
      t.seats.forEach((s, k) => {
        const w = v.seats[k], at = where + ', seat ' + k
        assert.equal(w.pos, s.position || 'Seat ' + (k + 1), at); assert.equal(w.stack, s.out ? '' : size(s.stack, t.bb), at); assert.deepEqual(w.cards, cards(s.cards), at); assert.equal(w.dealer, k === t.dealer, at)
        if (!t.result) { assert.equal(w.tone === 'turn', k === t.actor, at); if (s.bet > 0 && !s.folded) assert.equal(w.amount, size(s.bet, t.bb), at) }
        if (s.folded) assert.equal(w.tone, 'quiet', at)
        assert.ok(w.sr.startsWith(s.position), at)
      })
    })
  }
})

ui('after a new deal the last decision is marked as one of the hand before', { scene: 'playing', tables: 4 }, async (d) => {
  const first = () => d.f.state().tables[0], foot = d.page.locator('#grid .table >> nth=0').locator('footer'), marked = () => foot.evaluate((n) => n.hasAttribute('data-earlier'))
  for (let hand = 0; hand < 3; hand++) {
    for (let i = 0; i < 400 && !(first().status === 'dealing' && first().decision); i++) d.f.tables[0].step()
    d.f.push(); await d.drawn(); assert.equal(first().actions.length, 0); assert.equal(await marked(), true); await d.says('#grid .table .story', /^ ?The decision above was made in the previous hand\. ?The cards were dealt\. Nobody has acted yet\. ?$/)
    await d.page.click('#grid .table-name >> nth=0'); await d.says('.detail .when', /^Decided in the previous hand, (before|on) the (flop|turn|river), with/); await d.page.click('.detail-back')
    while (!first().actions.length) d.f.tables[0].step()
    d.f.push(); await d.drawn(); assert.equal(await marked(), false); await d.page.click('#grid .table-name >> nth=0'); await d.says('.detail .when', /^Decided before the flop with/); await d.page.click('.detail-back')
  }
})

ui('hidden cards: only the player whose turn it is keeps them, and the choice is remembered', { scene: 'playing', tables: 4 }, async (d) => {
  const faces = () => d.page.evaluate(() => [...document.querySelectorAll('#grid .seat')].map((s) => [s.dataset.tone === 'turn', [...s.querySelectorAll('.card')].map((c) => c.dataset.face).join()]))
  assert.ok((await faces()).every(([turn, f]) => f === (turn ? 'light,light' : 'dark,dark')))
  await d.page.click('.runline .switch'); await d.page.waitForFunction(() => document.querySelector('.seat .card[data-face=back]')); assert.ok((await faces()).every(([turn, f]) => f === (turn ? 'light,light' : 'back,back')))
  assert.equal(await d.page.locator('#grid .seat .sr', { hasText: / of (clubs|hearts|spades|diamonds)/ }).count(), 4)      // the text for screen readers does not give them away either
  assert.deepEqual(d.f.requests.at(-1), { name: 'POST /api/settings', query: {}, body: { showCards: false } })
  await d.page.reload(); await d.drawn(); assert.equal(await d.$('show-cards').isChecked(), false); assert.ok((await faces()).some(([, f]) => f === 'back,back'))
})

ui('the switch of the speed stays where it was put while the app follows; when the app refuses, it shows again what is played', { scene: 'playing', tables: 4, allow: FAILED_REQUEST }, async (d) => {
  await d.page.evaluate(() => { window.seen = []; const look = () => { const now = document.querySelector('#run-speed input:checked')?.value; if (seen.at(-1) !== now) seen.push(now); requestAnimationFrame(look) }; look() })
  for (const s of ['fast', 'max', 'relaxed']) { await d.page.click('#run-speed label:has(input[value=' + s + '])'); await d.page.waitForTimeout(450) }
  assert.deepEqual(await d.page.evaluate(() => seen), ['normal', 'fast', 'max', 'relaxed'], 'it never jumps back')
  d.f.refuse['POST /api/session/speed'] = 'The speed could not be changed.'; await d.page.click('#run-speed label:has(input[value=normal])'); await d.says('#notes', 'The speed could not be changed.'); await d.page.waitForFunction(() => document.querySelector('#run-speed input:checked').value === 'relaxed')
})

ui('speed can be changed while playing', { scene: 'playing', tables: 4 }, async (d) => {
  for (const s of ['relaxed', 'fast', 'max', 'normal']) { await d.page.click('#run-speed label:has(input[value=' + s + '])'); await d.page.waitForFunction((x) => document.querySelector('#run-speed input:checked').value === x, s); await d.drawn(); assert.deepEqual(d.f.requests.at(-1), { name: 'POST /api/session/speed', query: {}, body: { speed: s } }) }
})

/** Folding, checking or calling, then the bets by their size: the page shows them in this order, however the solver lists them. */
const bySize = (choices) => [...choices].sort((a, b) => (a.type === 'raise') - (b.type === 'raise') || (b.type === 'fold') - (a.type === 'fold') || a.amount - b.amount)

ui('a table in detail: the values of all choices, the facts, the actions of the hand', { scene: 'playing', tables: 4 }, async (d) => {
  await d.page.click('#grid .table >> nth=2'); assert.equal(await d.$('detail').isVisible(), true)
  assert.equal(await d.page.evaluate(() => document.activeElement.id), 'detail')
  for (let round = 0; round < 8; round++) {
    d.f.advance(2); d.f.push(); await d.drawn(); const more = d.page.locator('.detail .decision .rest[aria-expanded=false]'); if (await more.isVisible()) await more.click()      // more than eight: asked for once, all of them stay
    const t = d.f.state().tables[2], x = t.decision, choices = bySize(x.choices), rows = await d.page.evaluate(() => [...document.querySelectorAll('.detail-side .choices li')].map((r) => ({ name: r.querySelector('.name').textContent, value: r.querySelector('.value').textContent, chosen: r.hasAttribute('data-chosen'), tick: getComputedStyle(r.querySelector('.icon')).visibility, bar: r.querySelector('.track i').getBoundingClientRect().width, left: r.querySelector('.track i').getBoundingClientRect().left, axis: r.querySelector('.track u').getBoundingClientRect().left, track: r.querySelector('.track').getBoundingClientRect().width })))
    assert.equal(rows.length, choices.length)
    // there is room for the bars and for the thin lines that tell how sure each estimate is
    const low = Math.min(0, ...choices.map((c) => c.ev - c.se)), span = Math.max(0, ...choices.map((c) => c.ev + c.se)) - low || 1
    choices.forEach((c, i) => {
      const r = rows[i], text = Math.abs(c.ev).toFixed(2)
      assert.equal(r.value, text === '0.00' ? text : (c.ev > 0 ? '+' : '−') + text); assert.equal(r.chosen, c.chosen); assert.equal(r.tick, c.chosen ? 'visible' : 'hidden')
      assert.match(r.name, { fold: /^Fold$/, check: /^Check$/, call: /^Call$/, raise: first(x) ? /^(Bet|All-in) / : /^(Raise to|All-in) / }[c.type]); if (c.type === 'raise') assert.ok(r.name.endsWith(' ' + size(c.amount, x.bb)))
      assert.ok(Math.abs(r.bar - Math.abs(c.ev) / span * r.track) < 1.5, 'length of the bar'); assert.ok(Math.abs((c.ev >= 0 ? r.left : r.left + r.bar) - r.axis) < 1.5, 'the bar starts at the line for zero')
    })
    assert.equal(await d.page.locator('.detail .tag', { hasText: 'Close decision' }).isVisible(), x.close); assert.equal(await d.page.locator('.detail .tag', { hasText: 'Rare situation' }).isVisible(), !x.learned)
    const facts = await d.text('.detail .facts'); assert.ok(facts.includes(x.ms + ' ms, of which the solver needed ' + x.solverMs + ' ms')); if (x.samples) assert.ok(facts.includes(x.samples.toLocaleString('en-US')))
    await d.says('.detail-side .unit', 'Expected gain in big blinds, compared with folding' + (x.learned ? '. Taken: how often it chooses this now. Learned: how often it would by heart, before calculating.' : ', and how often it is taken'))
    assert.equal(await d.page.locator('.detail .story li').count(), t.actions.length); if (t.result) assert.equal(await d.text('.detail .outcome'), t.result.text)
  }
  await d.page.click('.others button >> nth=0'); await d.says('.detail .table-name', 'Table 1'); assert.equal(await d.page.locator('.pick[aria-pressed=true]').innerText(), '1')
  await d.page.click('.detail-back'); assert.equal(await d.$('detail').isVisible(), false); assert.equal(await d.page.evaluate(() => document.activeElement.textContent), 'Table 1')
  await d.scene('playing', { tables: 1, mode: 'tournament', payouts: 'top3' }); await d.says('.detail-side .unit', 'Expected share of the prize pool in percent'); await d.says('.detail .tour', /Tournament 1, level \d+\. Blinds [\d,]+\/[\d,]+, ante [\d,]+ from everybody\. \d of 8 players left\./); assert.equal(await d.page.locator('.detail-back').isVisible(), false)
})

ui('Hold stops one table, Continue and "Try again" let it go on', { scene: 'playing', tables: 4 }, async (d) => {
  await d.page.click('#grid .table >> nth=1'); await d.page.click('text=Hold this table'); await d.says('.detail .held', 'You put this table on hold.')
  assert.deepEqual(d.f.requests.at(-1), { name: 'POST /api/table/hold', query: {}, body: { table: 2 } }); await d.says('#s-play dd', '3 tables playing, 1 on hold')
  assert.equal(await d.page.locator('#notes .message').count(), 0)      // no alarm for something you did yourself
  await d.page.click('.detail .held button'); await d.says('#s-play dd', '4 tables playing'); assert.deepEqual(d.f.requests.at(-1), { name: 'POST /api/table/release', query: {}, body: { table: 2 } })
  await d.page.click('.detail-back')
  // a table that stopped itself: a message with a way to the table, and the reason on the table
  await d.scene('held', { tables: 4 }); await d.says('#notes', 'Table 3 is on hold. The solver was too slow three times in a row.'); await d.says('#grid .table:nth-child(3) .notice', 'then choose "Try again"')
  await d.page.click('text=Show table 3'); await d.says('.detail .table-name', 'Table 3'); assert.equal(await d.page.locator('#notes .message').count(), 0)
  await d.page.click('.detail-back'); await d.says('#notes', 'Table 3 is on hold'); await d.page.click('#grid .table:nth-child(3) .notice button'); await d.says('#s-play dd', '4 tables playing')
  assert.equal(await d.$('detail').isVisible(), false)      // the button on the table does not open the detail view
  await d.scene('held-two', { tables: 6 }); await d.says('#notes', 'Table 5 is on hold')
  d.f.tables[4].held.canRetry = false; d.f.push(); await d.page.waitForFunction(() => document.querySelector('#grid .table:nth-child(5) .notice button').hidden)
})

ui('paused: every reason is told together with what to do next', {}, async (d) => {
  for (const [scene, words, button, request] of [['paused', 'You pressed Pause. Nothing plays until you press Resume.', 'Resume', '/api/session/resume'], ['paused-dashboard', 'The dashboard was closed, so play was paused. Press Resume to go on.', 'Resume', '/api/session/resume'],
    ['paused-check', 'Table 2 did not pass its check, so no more tables were opened. The solver was too slow', 'Try again', '/api/session/resume'], ['paused-slow', 'The check of table 1 took too long', 'Resume', '/api/session/resume'], ['paused-all-held', 'Every table is on hold', 'Resume', '/api/session/resume'], ['paused-ready-again', 'The solver is ready again. Press Resume to go on.', 'Resume', '/api/session/resume']]) {
    await d.scene(scene, { tables: 4 }); await d.says('#notes', words); assert.equal(await d.page.locator('#notes .message').count(), 1, scene)
    await d.page.locator('#notes button', { hasText: button }).click(); await d.page.waitForFunction(() => !document.querySelector('#notes .message') || !/Resume|did not pass/.test(document.querySelector('#notes').textContent)); assert.equal(d.posts().at(-1), request, scene)
  }
  await d.scene('paused-ready-again', { tables: 4 }); assert.equal(await d.page.locator('#notes .message').getAttribute('data-tone'), 'info', 'good news is no warning'); assert.equal((await buttons(d.page)).resume, true)
  await d.scene('paused-solver', { tables: 4 }); await d.says('#notes', 'Windows did not allow the solver to start.'); assert.equal((await buttons(d.page)).resume, false)
  await d.page.locator('#notes button', { hasText: 'Open "Check & repair"' }).click(); assert.equal(await d.$('p-repair').isVisible(), true)
  // the same button on the table and in the detail view also continues a pause that was caused by the table
  await d.tab('play'); await d.scene('paused-check', { tables: 4 }); await d.page.click('#grid .table:nth-child(2) .notice button'); await d.says('#s-play dd', /Opening|playing/); assert.equal(d.posts().at(-1), '/api/session/resume')
})

ui('emergency stop: button, key Esc, Reset', { scene: 'playing', tables: 4 }, async (d) => {
  await d.page.click('#do-emergency'); await d.says('#s-play dd', 'Emergency stop'); await d.says('#notes', 'Emergency stop from the dashboard. Nothing plays until you press Reset.')
  assert.deepEqual(await buttons(d.page), { start: false, pause: false, resume: false, stop: false, emergency: false }); await d.says('#spoken', 'Emergency stop'); assert.equal(await d.page.locator('#grid .table').count(), 4)
  await d.page.keyboard.press('Escape'); assert.equal(d.posts().length, 1)      // it is active already
  await d.page.locator('#notes button', { hasText: 'Reset' }).click(); await d.says('#s-play dd', 'Ready to start'); assert.equal(await d.$('setup').isVisible(), true); assert.equal((await buttons(d.page)).start, true)
  // Esc works from every page and also while the cursor stands in a field
  for (const place of ['play', 'performance', 'history', 'library', 'platform', 'study', 'repair', 'help']) {
    await d.scene('playing', { tables: 2 }); await d.tab(place); if (place === 'platform') await d.page.focus('#pf-key')
    const before = d.posts().length; await d.page.keyboard.press('Escape'); await d.says('#s-play dd', 'Emergency stop'); assert.deepEqual(d.posts().slice(before), ['/api/session/emergency'], place)
  }
})

ui('Esc closes what is open first, and only the next press stops', { scene: 'playing', tables: 4 }, async (d) => {
  await d.page.click('#grid .table >> nth=0'); await d.page.keyboard.press('Escape'); assert.equal(await d.$('detail').isVisible(), false); assert.deepEqual(d.posts(), [])
  await d.page.click('#leave-ask'); assert.equal(await d.page.evaluate(() => document.activeElement.id), 'leave-no'); await d.page.keyboard.press('Escape'); assert.equal(await d.$('leave-box').isVisible(), false); assert.deepEqual(d.posts(), []); assert.equal(await d.page.evaluate(() => document.activeElement.id), 'leave-ask')
  // a key that is held down counts once
  await d.page.keyboard.down('Escape'); await d.page.keyboard.down('Escape'); await d.page.keyboard.down('Escape'); await d.page.keyboard.up('Escape'); await d.says('#s-play dd', 'Emergency stop'); assert.deepEqual(d.posts(), ['/api/session/emergency'])
  // one table fills the page at once: there is nothing to close, so the first press stops
  await d.scene('playing', { tables: 1 }); assert.equal(await d.$('detail').isVisible(), true); await d.page.keyboard.press('Escape'); await d.says('#s-play dd', 'Emergency stop')
})

ui('a button answers at once, cannot be pressed twice, and a refusal is told in the words of the app', { scene: 'playing', tables: 2, allow: FAILED_REQUEST }, async (d) => {
  d.f.delay = 500
  await d.page.click('#do-pause'); assert.equal(await d.$('do-pause').getAttribute('aria-busy'), 'true'); assert.equal(await d.page.evaluate(() => { const s = getComputedStyle(document.getElementById('do-pause'), '::after'); return s.content + s.visibility }), '"Pausing"visible')
  await d.page.click('#do-pause', { force: true }); await d.page.click('#do-pause', { force: true }); await d.says('#s-play dd', 'Paused'); assert.deepEqual(d.posts(), ['/api/session/pause']); await d.page.waitForFunction(() => !document.getElementById('do-pause').hasAttribute('aria-busy'))
  // the emergency stop is different: every press is sent
  await d.scene('playing', { tables: 2 }); d.f.requests.length = 0; await d.page.evaluate(() => { const b = document.getElementById('do-emergency'); b.click(); b.click() }); await d.says('#s-play dd', 'Emergency stop'); await d.page.waitForTimeout(700); assert.deepEqual(d.posts(), ['/api/session/emergency', '/api/session/emergency'])
  d.f.delay = 0
  await d.scene('idle'); d.f.failNext = { code: 'busy', message: 'The program is connected to a platform. Press Disconnect there first.' }; await d.page.click('#do-start'); await d.says('#notes .message[data-tone=bad]', 'The program is connected to a platform. Press Disconnect there first.')
  await d.page.click('[aria-label="Close this message"]'); await d.page.waitForFunction(() => !document.querySelector('#notes .message'))
  d.f.failNext = { code: 'busy', message: 'Not now.' }; await d.page.click('#do-start'); await d.says('#notes', 'Not now.'); await d.page.click('#do-start'); await d.says('#s-play dd', 'Checking table 1'); assert.equal(await d.page.locator('#notes .message').count(), 0)      // the next button clears it
  // the app does not answer the emergency stop: the page says what else stops it
  await d.scene('playing', { tables: 2 }); await d.page.route('**/api/session/emergency', (r) => r.abort()); await d.page.click('#do-emergency'); await d.says('#notes', 'Press Ctrl+Alt+F12, or press "Emergency stop" in the small EightMax Workbench window.')
})

ui('a double click on what begins, continues or ends play is sent once, and it presses nothing that comes into the place of the button', { size: { width: 1280, height: 720 } }, async (d) => {
  // as Windows reports it: the second press at the same place has the count 2, and both have the time at which the button was pressed, however busy the computer is. The new state follows 200 ms after the answer of the app.
  const cdp = await d.context.newCDPSession(d.page), press = async (x, y, clickCount, timestamp) => { for (const type of ['mousePressed', 'mouseReleased']) await cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount, timestamp }) }
  const twice = async (where, gap) => { const b = await d.page.locator(where).first().boundingBox(), n = d.posts().length, at = [b.x + b.width / 2, b.y + b.height / 2]; await d.page.mouse.move(...at); const from = Date.now() / 1000; await press(...at, 1, from); await d.page.waitForTimeout(gap); await press(...at, 2, from + gap / 1000); await d.page.waitForTimeout(400); return d.posts().slice(n) }
  await d.page.evaluate(() => { window.presses = []; addEventListener('click', (e) => window.presses.push([e.detail, e.timeStamp]), true) })
  const calm = async (where, message = 0) => { assert.equal(await d.$('leave-box').isVisible(), false, where + ' asks whether the app should be closed'); assert.equal(await d.page.locator('#notes .message').count(), message, where); assert.equal(await d.page.locator('#notes [data-tone=bad]').count(), 0, where) }
  for (const gap of [30, 90, 150, 280, 420]) {
    await d.scene('idle'); assert.deepEqual(await twice('#setup-start', gap), ['/api/session/start'], 'Start, ' + gap); await calm('Start, ' + gap); assert.equal(await d.$('detail').isVisible(), false, 'Start, ' + gap + ': no table is opened')
    d.f.passChecks(); d.f.push(); await d.drawn(); assert.deepEqual(await twice('#do-pause', gap), ['/api/session/pause']); await calm('Pause, ' + gap, 1); assert.deepEqual(await twice('#notes .message .btn', gap), ['/api/session/resume']); await calm('Resume, ' + gap)
    assert.deepEqual(await twice('#do-stop', gap), ['/api/session/stop'], 'Stop, ' + gap); await calm('Stop, ' + gap); await d.scene('emergency'); assert.deepEqual(await twice('#notes .message .btn', gap), ['/api/session/reset'], 'Reset, ' + gap); await calm('Reset, ' + gap)
    await d.scene('held'); await d.page.locator('#grid .table .notice .btn:visible').first().waitFor(); assert.deepEqual(await twice('#grid .table .notice .btn:visible', gap), ['/api/table/release'], 'Try again, ' + gap); assert.equal(await d.$('detail').isVisible(), false)
    await d.scene('saves'); await d.page.locator('#games-list .row > .btn').first().waitFor(); assert.deepEqual(await twice('#games-list .row > .btn', gap), ['/api/save/continue'], 'Continue, ' + gap); await calm('Continue, ' + gap)
    await d.scene('playing', { tables: 2 }); await d.page.click('#grid .table-name >> nth=0'); assert.deepEqual(await twice('.holdrow .btn', gap), ['/api/table/hold'], 'Hold, ' + gap); await calm('Hold, ' + gap)
    assert.deepEqual(await twice('.detail .held .btn', gap), ['/api/table/release'], 'Continue of a table, ' + gap); await calm('Continue of a table, ' + gap); await d.page.click('.detail-back')
  }
  const presses = await d.page.evaluate(() => window.presses), apart = presses.flatMap(([count, at], i) => (count === 2 ? [Math.round(at - presses[i - 1][1])] : [])); assert.deepEqual([...new Set(apart)], [30, 90, 150, 280, 420], 'the page saw double clicks of these lengths')
  // presses that follow each other more slowly are two presses, also at the same place
  await d.scene('emergency'); const b = await d.page.locator('#notes .message .btn').first().boundingBox(); await d.page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await d.page.waitForTimeout(600); await d.page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); assert.equal(await d.$('leave-box').isVisible(), true)
})

ui('messages: the most important first, at most three, with a way to the solution', {}, async (d) => {
  for (const [scene, words] of [['solver-blocked', 'Windows did not allow the solver to start.'], ['files-changed', '2 of 41 program files are missing or changed.'], ['files-damaged', 'Windows Security probably removed the poker solver'], ['platform-error', 'Open Poker did not accept the key.']]) { await d.scene(scene); await d.says('#notes', words); assert.equal(await d.page.locator('#notes .message').count(), 1, scene) }
  await d.page.locator('#notes button').click(); assert.equal(await d.$('p-platform').isVisible(), true); await d.page.waitForFunction(() => !document.querySelector('#notes .message')); await d.tab('play')
  await d.scene('restarted'); await d.says('#notes', 'A part of the program stopped unexpectedly and was started again'); await d.page.click('[aria-label="Close this message"]'); await d.page.waitForFunction(() => !document.querySelector('#notes .message')); d.f.push(); await d.drawn(); assert.equal(await d.page.locator('#notes .message').count(), 0)
  d.f.scene('held', { tables: 4 }); d.f.fileState = { state: 'done', ok: false, count: 41, problems: [], text: 'Files are missing.' }; d.f.diagnose('disk', 'fail', 'The disk is almost full.', 'Delete something.'); d.f.platform = { ...d.f.platform, status: 'error', text: 'Lost.' }; d.f.push(); await d.says('#notes', 'There is 1 more message.')
  const list = await d.page.locator('#notes .message p').allInnerTexts(); assert.equal(list.length, 4); assert.match(list[0], /Files are missing/); assert.match(list[1], /Table 3 is on hold/)
  // the solver is gone, so play was paused and the files were checked again: one trouble, one message
  d.f.scene('paused-solver', { tables: 2 }); d.f.fileState = { state: 'done', ok: false, count: 41, problems: [], text: 'Files are missing.' }; d.f.push(); await d.drawn(); assert.deepEqual(await d.page.locator('#notes .message p').allInnerTexts(), [d.f.reason.text])
  d.f.stop(); d.f.push(); await d.says('#notes', 'Files are missing.')      // without the pause the files are named again
})

ui('what was told about your own press goes away with the next button, and when things move on', { scene: 'idle', allow: FAILED_REQUEST }, async (d) => {
  const told = () => d.page.locator('#notes .message', { hasText: 'Not now.' }).count(), refuse = async (press) => { d.f.failNext = { code: 'x', message: 'Not now.' }; await press(); await d.says('#notes', 'Not now.') }
  // every button that does something takes it back at once, not only the ones at the top
  const start = () => d.page.click('#setup-start'), hold = () => d.page.click('text=Hold this table'), goOn = () => d.page.click('.detail .held button'), inside = () => d.page.locator('#notes button', { hasText: 'Resume' }).click(), speed = (s) => d.page.click('#run-speed label:has(input[value=' + s + '])')
  const slow = async (press, says) => { d.f.delay = 400; await press(); await d.page.waitForTimeout(100); assert.equal(await told(), 0, 'the old message still stands there: ' + press); d.f.delay = 0; await says() }
  await refuse(start); await slow(start, () => d.says('#s-play dd', 'Checking table 1')); d.f.passChecks(); d.f.push(); await d.says('#s-play dd', '4 tables playing')
  await refuse(() => speed('fast')); await slow(() => speed('max'), async () => { while (d.f.state().session.config.speed !== 'max') await d.page.waitForTimeout(20) })
  await d.page.click('#grid .table >> nth=1'); await refuse(hold); await slow(hold, () => d.says('.detail .held', 'You put this table on hold.')); await refuse(goOn); await slow(goOn, () => d.says('#s-play dd', '4 tables playing')); await d.page.click('.detail-back')
  await d.page.click('#do-pause'); await d.says('#s-play dd', 'Paused'); await refuse(inside); await slow(inside, () => d.says('#s-play dd', '4 tables playing'))
  await d.scene('held', { tables: 4 }); const again = () => d.page.click('#grid .table:nth-child(3) .notice button'), show = () => d.page.click('text=Show table 3'); await refuse(again); await show(); await d.page.waitForTimeout(100); assert.equal(await told(), 0); await d.page.click('.detail-back'); await refuse(again); await slow(again, () => d.says('#s-play dd', '4 tables playing'))
  // the emergency stop as well, also when the app does not answer
  await refuse(() => d.page.click('#do-pause')); await slow(() => d.page.keyboard.press('Escape'), () => d.says('#s-play dd', 'Emergency stop'))
  // a number that is wrong sends nothing, but it is a new press too
  await d.scene('idle'); await refuse(start); await d.page.fill('#tables-own', '12'); await start(); await d.page.waitForTimeout(100); assert.equal(await told(), 0); await d.page.fill('#tables-own', '')
  // the simulator, the platform or the test goes on, whoever pressed the button: the message is out of date, but not the one that has just come
  for (const [what, change] of [['the simulator', () => d.f.start({ tables: 1 })], ['the platform', () => { d.f.platform = { ...d.f.platform, status: 'signed-in' } }], ['the test', () => { d.f.check = { ...d.f.check, state: 'cancelled' } }]]) {
    await d.scene('idle'); await d.page.waitForTimeout(50); await refuse(() => d.page.click('#do-start')); change(); d.f.push(); await d.page.waitForTimeout(150); assert.equal(await told(), 1, what + ': gone before anybody could read it')
    await d.scene('idle'); if (!await told()) await refuse(() => d.page.click('#do-start')); await d.page.waitForTimeout(1100); d.f.push(); await d.page.waitForTimeout(150); assert.equal(await told(), 1, what + ': nothing has changed, so it stays'); change(); d.f.push(); await d.page.waitForFunction(() => !document.querySelector('#notes .message[data-tone=bad]'))
  }
})

ui('the keyboard stays where the pressed button was: Hold, Continue, "Try again"', { scene: 'playing', tables: 4 }, async (d) => {
  const focus = () => d.page.evaluate(() => { const e = document.activeElement; return e.id || (e.querySelector('.say') || e).textContent.trim() }), press = async (says) => { await d.page.keyboard.press('Enter'); await says(); await d.drawn() }
  await d.page.click('#grid .table >> nth=1'); await d.page.locator('.detail button', { hasText: 'Hold this table' }).focus()
  for (let i = 0; i < 2; i++) { await press(() => d.says('.detail .held', 'You put this table on hold.')); assert.equal(await focus(), 'Continue'); await press(() => d.page.waitForFunction(() => document.querySelector('.detail .held').hidden)); assert.equal(await focus(), 'Hold this table') }
  assert.deepEqual(d.posts(), ['/api/table/hold', '/api/table/release', '/api/table/hold', '/api/table/release'])
  // the mouse somewhere else: nothing takes the focus away from there
  await d.page.focus('.detail-back'); d.f.hold(2); d.f.push(); await d.says('.detail .held', 'You put this table on hold.'); assert.equal(await focus(), 'All tables'); await d.page.click('.detail-back')
  // on the table itself the name of the table is next; Enter there opens it
  await d.scene('held', { tables: 4 }); await d.page.focus('#grid .table:nth-child(3) .notice button'); await press(() => d.says('#s-play dd', '4 tables playing')); assert.equal(await focus(), 'Table 3'); await d.page.keyboard.press('Enter'); await d.says('.detail .table-name', 'Table 3')
  // nothing takes its place that could be used now: the focus goes to the view itself, not to the top of the page
  await d.page.click('.detail-back'); await d.scene('paused-check', { tables: 4 }); await d.page.click('#grid .table-name >> nth=1'); await d.page.focus('.detail .held button'); await press(() => d.page.waitForFunction(() => document.querySelector('.detail .held').hidden)); assert.equal(await focus(), 'detail')
})

ui('Ctrl+Alt+F12 belongs to another program: a message says so, and no text promises the key', { scene: 'idle', allow: FAILED_REQUEST }, async (d) => {
  const USUAL = ['Stops all play at once. Keys: Esc in this window, Ctrl+Alt+F12 anywhere in Windows.', 'Inside the study, the Esc key belongs to the study. To stop play from there, press Ctrl+Alt+F12 or the red button.', 'Emergency stop from anywhere in Windows, even when this window is not visible.']
  const WITHOUT = ['Stops all play at once. Key: Esc in this window. Ctrl+Alt+F12 does not work, because another program uses it.', 'Inside the study, the Esc key belongs to the study. To stop play from there, press the red button.', 'Does not work at the moment, because another program uses these keys. Use the red button.']
  const texts = () => d.page.evaluate(() => [document.querySelector('#do-emergency').title, document.querySelector('#st-esc').textContent, document.querySelector('#he-key').textContent]), wait = (want) => d.page.waitForFunction((x) => document.querySelector('#do-emergency').title === x, want[0]), count = () => d.page.locator('#notes .message').count()
  for (const works of [null, true, undefined]) { d.f.hotkey = works; d.f.push(); await d.drawn(); assert.deepEqual(await texts(), USUAL, String(works)); assert.equal(await count(), 0) }      // null: the launcher has not said it yet
  await d.scene('key-taken'); await wait(WITHOUT); assert.deepEqual(await texts(), WITHOUT)
  await d.says('#notes', 'Another program uses the keys Ctrl+Alt+F12, so they do not stop play. Use the red button or the Esc key in this window, or Emergency stop in the small EightMax Workbench window.'); assert.equal(await count(), 1)
  await d.page.route('**/api/session/emergency', (r) => r.abort()); await d.page.click('#do-emergency'); await d.says('#notes', 'The app did not answer, so this window could not stop it. Press "Emergency stop" in the small EightMax Workbench window.'); await d.page.locator('.message', { hasText: 'did not answer' }).locator('[aria-label="Close this message"]').click()
  await d.page.click('[aria-label="Close this message"]'); await d.page.waitForFunction(() => !document.querySelector('#notes .message')); d.f.push(); await d.drawn(); assert.equal(await count(), 0, 'closed is closed'); assert.deepEqual(await texts(), WITHOUT, 'the texts stay right without the message')
  await d.tab('repair'); await d.says('#dg-list', 'Emergency key'); await d.clean('the row in the list of checks')
  d.f.hotkey = true; d.f.push(); await wait(USUAL); assert.deepEqual(await texts(), USUAL, 'the key works again')
})

ui('everything can be reached and used with the keyboard, and the focus can be seen', { scene: 'idle' }, async (d) => {
  const focus = () => d.page.evaluate(() => {
    const e = document.activeElement, all = [e, e.nextElementSibling].filter(Boolean).map((x) => getComputedStyle(x)).filter((s) => s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2 && s.outlineColor === 'rgb(242, 184, 75)')
    return { id: e.id, name: e.name || '', value: e.value || '', text: (e.textContent || '').trim(), seen: all.length > 0, body: e === document.body }
  })
  const path = []
  for (let i = 0; i < 40; i++) { await d.page.keyboard.press('Tab'); const x = await focus(); if (x.body) break; assert.ok(x.seen, 'no visible focus on ' + JSON.stringify(x)); path.push(x.id || x.name + x.value || x.text) }
  assert.deepEqual(path, ['do-start', 'do-emergency', 't-play', 'leave-ask', 'modepractice', 'you', 'tables4', 'tables-own', 'seats8', 'stack25', 'stack-own', 'speednormal', 'More choices', 'setup-start', 'save-ask'])
  await d.page.focus('#t-play'); for (const p of ['performance', 'history', 'library', 'platform', 'study', 'repair', 'help', 'play']) { await d.page.keyboard.press('ArrowRight'); assert.equal((await focus()).id, 't-' + p); assert.equal(await d.$('p-' + p).isVisible(), true) }
  await d.page.keyboard.press('End'); assert.equal((await focus()).id, 't-help'); await d.page.keyboard.press('Home'); assert.equal((await focus()).id, 't-play'); await d.page.keyboard.press('ArrowLeft'); assert.equal((await focus()).id, 't-help'); await d.page.keyboard.press('Home')
  // from the first key to a playing table without a mouse
  await d.page.focus('input[name=tables][value="4"]'); await d.page.keyboard.press('ArrowRight'); assert.equal((await focus()).value, '6'); await d.page.focus('#more summary'); await d.page.keyboard.press('Enter'); assert.equal(await d.page.locator('input[name=ante]').first().evaluate((e) => e.closest('details').open), true)
  await d.page.focus('#setup-start'); await d.page.keyboard.press('Enter'); await d.says('#s-play dd', 'Checking table 1'); assert.equal(d.f.requests.at(-1).body.config.tables, 6)
  d.f.passChecks(); d.f.push(); await d.says('#s-play dd', '6 tables playing')
  await d.page.focus('#grid .table-name'); await d.page.keyboard.press('Enter'); assert.equal(await d.$('detail').isVisible(), true); await d.page.keyboard.press('Tab'); assert.equal((await focus()).text, 'All tables'); assert.ok((await focus()).seen); await d.page.keyboard.press('Enter'); assert.equal((await focus()).text, 'Table 1')
  await d.page.focus('#show-cards'); await d.page.keyboard.press('Space'); await d.page.waitForFunction(() => document.querySelector('.seat .card[data-face=back]'))
})

ui('screen readers hear important changes, and every picture has words', { scene: 'playing', tables: 2 }, async (d) => {
  assert.equal(await d.$('notes').getAttribute('aria-live'), 'polite'); assert.equal(await d.$('spoken').getAttribute('aria-live'), 'assertive')
  await d.page.click('#do-pause'); await d.says('#spoken', 'Paused. You pressed Pause.'); await d.page.click('#do-resume'); await d.says('#spoken', '2 tables playing.')
  assert.equal(await d.page.getByRole('button', { name: /EMERGENCY STOP/ }).count(), 1); assert.equal(await d.page.getByRole('tab').count(), 8); assert.equal(await d.page.getByRole('tab', { selected: true }).count(), 1)
  assert.equal(await d.page.getByRole('button', { name: 'Table 2, open in detail' }).count(), 1); assert.match(await d.page.locator('.seat .sr').first().textContent(), /stack [\d.]+.BB/)
  await d.page.click('#grid .table >> nth=0'); assert.match(await d.page.locator('.detail .choices li[data-chosen]').getAttribute('aria-label'), /^(Fold|Check|Call|Bet .+|Raise to .+|All-in .+): ([+−]\d+\.\d\d|0\.00) big blinds, (give or take \d+\.\d\d, )?taken \d+ of 100 times, learned \d+, chosen$/)
})

ui('missing, unknown and wrong data never break the page', { scene: 'playing', tables: 4, allow: /^warning: Could not show / }, async (d) => {
  const whole = d.f.state(), paths = []
  const walk = (x, at) => { if (at.length) paths.push(at); if (at.length < 4 && x && typeof x === 'object') for (const k of Array.isArray(x) ? ['0'] : Object.keys(x)) walk(x[k], [...at, k]) }
  walk(whole, []); let n = 0
  for (const at of paths) for (const wrong of [undefined, null, 'text', -7, [], {}, true]) {
    d.f.patch = (s) => { const out = structuredClone(s); let o = out; for (const k of at.slice(0, -1)) o = o[k]; if (wrong === undefined) delete o[at.at(-1)]; else o[at.at(-1)] = wrong; return out }; d.f.push(); n++
    if (n % 40 === 0) await d.page.evaluate(() => new Promise((r) => requestAnimationFrame(() => setTimeout(r))))
  }
  for (const text of ['null', '[]', '5', '"x"', '{', '{}', '{"v":99}']) for (const r of d.f.streams) r.write(text + '\n')
  d.f.patch = null; d.f.push(); await d.drawn(); assert.ok(n > 1000, String(n))
  // afterwards everything is there again
  await d.says('#s-play dd', '4 tables playing'); assert.equal(await d.page.locator('#grid .table').count(), 4); assert.equal(await d.page.locator('#grid .seat').count(), 32); assert.deepEqual(await buttons(d.page), { start: false, pause: true, resume: false, stop: true, emergency: true }); await d.clean('after odd data')
  // text from the app stays text
  d.f.patch = (x) => { const s = structuredClone(x); s.session.reason = { code: 'x', text: '<img src=x onerror=alert(1)><b>bold</b>' }; s.session.state = 'paused'; s.tables[0].decision.position = '<i>me</i>'; return s }; d.f.push(); await d.says('#notes', '<img src=x onerror=alert(1)><b>bold</b>'); assert.equal(await d.page.locator('#notes b, #notes img, .sentence i').count(), 0)
})

ui('wrong data in the seat of the user, the help, the look back, a table in detail and the settings: no part even stumbles', { scene: 'your-turn', tables: 1 }, async (d) => {
  let n = 0; const at = (state, path) => path.reduce((x, k) => (x === null || x === undefined ? x : x[k]), state)
  /** Every value below a place of the state gets every wrong value once. The words at the top tell when such a state has been drawn. */
  const hurt = async (root, fits = /./) => {
    const paths = [], walk = (x, path) => { if (path.length > root.length && fits.test(path.join('.'))) paths.push(path); if (x && typeof x === 'object') for (const k of Array.isArray(x) ? Object.keys(x).slice(0, 1) : Object.keys(x)) walk(x[k], [...path, k]) }
    walk(at(d.f.state(), root), root); assert.ok(paths.length >= 20, root.join('.') + ': only ' + paths.length + ' places')
    for (const path of paths) for (const wrong of [undefined, null, 'text', -7, 1e12, [], {}]) {
      const mark = 'state ' + ++n; d.f.patch = (x) => { const s = structuredClone(x), o = at(s, path.slice(0, -1)), k = path.at(-1); if (wrong === undefined) delete o[k]; else o[k] = wrong; s.session.text = mark; return s }; d.f.push()
      await d.page.waitForFunction((m) => document.querySelector('#s-play dd span').textContent === m, mark); assert.deepEqual(d.faults, [], path.join('.') + ' = ' + JSON.stringify(wrong))
    }
    d.f.patch = null; d.f.push(); await d.drawn(); await d.clean('after wrong data in ' + root.join('.'))
  }
  await d.page.click('.move-head button'); await d.says('section[aria-label="What the solver would do"]', 'Based on'); await hurt(['tables', '0', 'turn'])
  await d.scene('your-hand-over'); await d.page.locator('section[aria-label="Your decisions"] summary').first().click(); await hurt(['tables', '0', 'review', '0'])
  await d.scene('playing', { tables: 1, players: MIXED }); d.f.advance(20); d.f.push(); await d.drawn(); await hurt(['tables', '0'], /decision|habits/); await hurt(['session', 'config'])
})

ui('ten tables at five states a second: only what changed is written, and the page stays quick', { scene: 'playing', tables: 10, size: 'large' }, async (d, t) => {
  await d.page.evaluate(() => { window.seen = 0; new MutationObserver((l) => { window.seen += l.length }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true }) })
  for (const page of ['play', 'performance', 'library', 'repair', 'help']) { await d.tab(page); await d.drawn(); await d.page.evaluate(() => { window.seen = 0 }); for (let i = 0; i < 5; i++) { d.f.rev++; d.f.push(); await d.drawn() }; assert.equal(await d.page.evaluate(() => window.seen), 0, page + ': the same state was written again') }
  await d.tab('play'); d.f.advance(1); d.f.push(); await d.drawn(); t.diagnostic('one step of ten tables changes ' + await d.page.evaluate(() => window.seen) + ' places')
  // top speed for four seconds. What counts is the time of the processor, not that of the clock: other programs on a busy computer are not the fault of the page.
  const cdp = await d.context.newCDPSession(d.page); await cdp.send('Performance.enable', { timeDomain: 'threadTicks' }); const measure = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]))
  d.f.setSpeed('max'); let states = 0; const push = d.f.push; d.f.push = function () { states++; return push.call(this) }; d.f.run()
  await d.page.evaluate(() => { window.gap = 0; let last = performance.now(); const go = (now) => { window.gap = Math.max(window.gap, now - last); last = now; requestAnimationFrame(go) }; requestAnimationFrame(go) })
  const a = await measure(); await d.page.waitForTimeout(4000); const b = await measure(), busy = (b.TaskDuration - a.TaskDuration) / (b.Timestamp - a.Timestamp), gap = await d.page.evaluate(() => window.gap)
  t.diagnostic(states + ' states in 4 s; the page was busy ' + (busy * 100).toFixed(0) + '% of the time, ' + ((b.TaskDuration - a.TaskDuration) / states * 1000).toFixed(1) + ' ms for each state; longest time between two pictures ' + gap.toFixed(0) + ' ms')
  assert.ok(states >= 14, 'only ' + states + ' states'); assert.ok(busy < 0.25, 'busy ' + busy)
})

ui('a long session does not make the page grow', { scene: 'playing', tables: 10 }, async (d, t) => {
  const cdp = await d.context.newCDPSession(d.page), size = async () => { await cdp.send('HeapProfiler.collectGarbage'); const m = Object.fromEntries((await (await cdp.send('Performance.enable'), cdp.send('Performance.getMetrics'))).metrics.map((x) => [x.name, x.value])); return { nodes: m.Nodes, listeners: m.JSEventListeners, heap: m.JSHeapUsedSize / 1e6, shown: await d.page.evaluate(() => document.querySelectorAll('*').length) } }
  const play = async (n) => { for (let i = 0; i < n; i++) { d.f.advance(2); d.f.push(); if (i % 5 === 4) await d.page.evaluate(() => new Promise((r) => requestAnimationFrame(() => setTimeout(r)))) } await d.drawn() }
  await d.tab('history'); await d.page.waitForFunction(() => document.querySelectorAll('[data-kind=decisions] tbody tr').length > 20); await d.tab('play')
  await play(100); const a = await size(); await play(400); const b = await size()
  t.diagnostic('after 100 states: ' + JSON.stringify(a) + ', after 500: ' + JSON.stringify(b))
  assert.ok(b.nodes < a.nodes * 1.25 + 500, 'nodes ' + a.nodes + ' -> ' + b.nodes); assert.ok(b.listeners < a.listeners * 1.25 + 50, 'listeners ' + a.listeners + ' -> ' + b.listeners); assert.ok(b.heap < a.heap + 12, 'heap ' + a.heap + ' -> ' + b.heap)
})

ui('without animation when Windows asks for less motion', { scene: 'idle', media: { reducedMotion: 'reduce' } }, async (d) => {
  assert.deepEqual(await d.page.evaluate(() => [...document.querySelectorAll('button, input + span, .switch i')].map((e) => getComputedStyle(e).transitionDuration).filter((x) => x !== '0s')), [])
})

ui('a key that is kept pressed presses a button once', { scene: 'playing', tables: 2 }, async (d) => {
  await d.page.locator('#grid .table-name').first().click(); await d.$('detail').waitFor(); const hold = d.page.locator('#detail button', { hasText: 'Hold this table' }); await hold.focus(); const before = d.posts().length
  for (let i = 0; i < 12; i++) { await d.page.keyboard.down('Enter'); await d.page.waitForTimeout(30) } await d.page.keyboard.up('Enter')      // every further "down" is a repetition, as from a key that stays down
  await d.page.waitForTimeout(150); assert.deepEqual(d.posts().slice(before), ['/api/table/hold']); assert.ok(d.f.state().tables[0].held)
  await d.page.keyboard.press('Enter'); await d.page.waitForTimeout(150); assert.deepEqual(d.posts().slice(before), ['/api/table/hold', '/api/table/release'], 'pressed again, it works again')
})

ui('an emergency stop that nobody heard is told until play has really stopped', { scene: 'playing', tables: 2, allow: FAILED_REQUEST }, async (d) => {
  const words = 'The app did not answer, so this window could not stop it.', note = () => d.page.locator('.message', { hasText: words })
  await d.f.vanish(); await d.says('#s-play dd', 'No connection'); await d.page.click('#do-emergency'); await d.says('#notes', words)
  await d.f.comeBack(); await d.says('#s-play dd', '2 tables playing'); await d.drawn(); assert.equal(await note().count(), 1, 'the tables still play')
  d.f.emergency('the keys Ctrl+Alt+F12'); d.f.push(); await d.says('#s-play dd', 'Emergency stop'); assert.equal(await note().count(), 0)
  // the same while the tables are only being opened: that they play afterwards is no reason to be silent about the stop
  await d.scene('checking', { tables: 4 }); await d.says('#s-play dd', 'Opening'); await d.f.vanish(); await d.says('#s-play dd', 'No connection'); await d.page.click('#do-emergency'); await d.says('#notes', words)
  await d.f.comeBack(); await d.says('#s-play dd', 'Opening'); await d.drawn(); assert.equal(await note().count(), 1, 'the tables are still opened')
  d.f.passChecks(); d.f.push(); await d.says('#s-play dd', '4 tables playing'); await d.drawn(); assert.equal(await note().count(), 1, 'now they play, although Emergency stop was pressed')
  d.f.pause(); d.f.push(); await d.says('#s-play dd', 'Paused'); await d.drawn(); assert.equal(await note().count(), 0)
})

ui('after a restart of the inner program the hint to press Start goes when somebody has pressed it', { scene: 'idle' }, async (d) => {
  const patch = (s) => { s.diagnostics = [...s.diagnostics, { id: 'restart', label: 'Restart of the inner program', status: 'warn', text: 'A part of the program stopped unexpectedly and was started again (once). All tables were stopped.', fix: 'You can press Start again.', action: null }] }
  d.f.patch = patch; d.f.push(); await d.says('#notes', 'was started again (once). All tables were stopped. You can press Start again.')
  await d.scene('playing', { tables: 2 }); d.f.patch = patch; d.f.push(); await d.drawn(); assert.equal(await d.page.locator('.message', { hasText: 'All tables were stopped' }).count(), 0)
})

ui('a table opened in a low window stands below the bar, and the keyboard never goes behind the bar', { scene: 'playing', tables: 6, size: { width: 1093, height: 534 } }, async (d) => {
  for (const [width, height] of [[1093, 534], [911, 512], [683, 467]]) {
    await d.page.setViewportSize({ width, height }); await d.page.waitForTimeout(80); await d.page.locator('#grid .table-name').nth(3).click(); await d.$('detail').waitFor(); await d.page.waitForTimeout(80)
    const place = () => d.page.evaluate(() => { const e = document.activeElement.id === 'detail' ? document.querySelector('#detail button') : document.activeElement, r = e.getBoundingClientRect(), bar = document.querySelector('.bar').getBoundingClientRect(); return { on: document.activeElement !== document.body, inBar: !!e.closest('.bar'), top: r.top, bar: bar.bottom, name: e.innerText } })
    let v = await place(); assert.ok(v.top >= v.bar && v.top < height, width + ': "' + v.name + '" at ' + v.top.toFixed(0) + ', the bar ends at ' + v.bar.toFixed(0))
    for (let i = 0; i < 10; i++) { await d.page.keyboard.press('Tab'); v = await place(); if (!v.on) break; assert.ok(v.inBar || v.top >= v.bar - 1, width + ', Tab ' + (i + 1) + ': "' + v.name + '" is behind the bar') }
    await d.page.keyboard.press('Escape')
  }
})

ui('after Stop: a table of the session that has ended opens where it can be seen, with enough height, and goes back to its place', { scene: 'stopped', tables: 10 }, async (d) => {
  for (const [width, height] of [[1280, 720], [1366, 768], [1920, 1080], [3072, 1728], [1000, 800], [1093, 534]]) {
    const size = width + 'x' + height; await d.page.setViewportSize({ width, height }); await d.page.waitForTimeout(80); if ((await d.text('#last-tables')) === 'Show its tables') await d.page.click('#last-tables'); await d.page.locator('#grid .table-name').nth(6).click(); await d.$('detail').waitFor(); await d.page.waitForTimeout(120)
    const at = await d.page.evaluate(() => { const r = (x) => document.querySelector(x).getBoundingClientRect(), stage = r('#detail .detail-stage'), bar = r('.bar'); return { top: r('#detail').top, bar: bar.bottom, high: stage.height, seen: Math.min(innerHeight, stage.bottom) - stage.top, name: document.querySelector('#detail .table-name').textContent, focus: document.activeElement.id } })
    assert.equal(at.name, 'Table 7'); assert.equal(at.focus, 'detail'); assert.ok(at.top >= at.bar - 1, size + JSON.stringify(at)); assert.ok(at.high >= 250 && at.seen >= 0.9 * Math.min(at.high, height - at.bar - 160), size + ' ' + JSON.stringify(at))
    await d.page.click('.detail-back'); assert.equal(await d.text('.table-name:focus'), 'Table 7'); const name = await d.page.locator('.table-name:focus').boundingBox(); assert.ok(name.y >= 0 && name.y < height, size)
  }
})

ui('a table opened in an ordinary window moves nothing: the bar with the five buttons stays where it is', { scene: 'playing', tables: 4 }, async (d) => {
  const late = (t) => t.t.status === 'playing' && t.actions.some((a) => a.street === 'river')
  for (let i = 0; i < 20000 && !late(d.f.tables[1]); i++) d.f.advance()
  assert.ok(late(d.f.tables[1]), 'a table with a long list of actions, up to the river'); d.f.pause(); d.f.push(); await d.drawn()
  const stays = async (when) => assert.deepEqual(await d.page.evaluate(() => ({ bar: document.querySelector('.bar').getBoundingClientRect().top, page: document.scrollingElement.scrollTop, more: document.scrollingElement.scrollHeight - innerHeight })), { bar: 0, page: 0, more: 0 }, when)
  for (const [width, height] of [[1366, 768], [1366, 696], [1280, 720], [1440, 900], [1536, 864], [1536, 792], [1920, 1080], [1100, 800]]) {
    await d.page.setViewportSize({ width, height }); await d.page.waitForTimeout(80); await stays(width + ' x ' + height + ', all tables')
    for (let i = 0; i < 4; i++) {
      await d.page.locator('#grid .table-name').nth(i).click(); await d.$('detail').waitFor(); await d.page.waitForTimeout(80); await stays(width + ' x ' + height + ', table ' + (i + 1) + ', ' + d.f.tables[i].actions.length + ' actions')
      await d.page.keyboard.press('Escape'); await d.$('grid').waitFor(); await stays(width + ' x ' + height + ', all tables again')
    }
  }
})

ui('two players left with large stacks: the dealer button keeps its shape and its distance, in every window', { scene: 'playing', tables: 10, media: { reducedMotion: 'reduce' } }, async (d) => {
  const stacks = [2490, 12040, 99990, 765000, 799000, 400000]
  d.f.patch = (s) => { s.tables = s.tables.map((t, k) => { const stack = stacks[k % stacks.length], pair = [t.dealer, (t.dealer + 2) % t.seats.length]; return { ...t, bb: 100, sb: 50, actor: t.dealer, seats: t.seats.map((x, i) => ({ ...x, position: i === pair[0] ? 'BTN/SB' : i === pair[1] ? 'BB' : null, stack: pair.includes(i) ? stack : 0, bet: 0, folded: false, allIn: false, out: !pair.includes(i), cards: pair.includes(i) ? [12, 25] : [], last: null })) } }) }
  for (const [width, height] of [[3072, 1728], [1920, 1080], [1366, 768], [1100, 800], [683, 467]]) {
    await d.page.setViewportSize({ width, height }); d.f.push(); await d.drawn()
    const found = await d.page.evaluate(() => [...document.querySelectorAll('#grid .seat')].filter((s) => s.querySelector('.dealer')?.checkVisibility()).map((s) => { const r = (q) => s.querySelector(q).getBoundingClientRect(), d = r('.dealer'), n = r('.stack'), b = s.getBoundingClientRect(); return { number: s.querySelector('.stack').textContent, gap: n.left - d.right, round: d.width / d.height, room: b.right - n.right } }))
    assert.equal(found.length, 10); for (const x of found) { const where = width + ' px, ' + x.number + ' '; assert.ok(x.gap > 1.5, where + 'gap ' + x.gap.toFixed(1)); assert.ok(Math.abs(x.round - 1) < 0.06, where + 'button ' + x.round.toFixed(2)); assert.ok(x.room >= 0, where + 'stands out by ' + (-x.room).toFixed(1)) }
    await d.clean(width + 'x' + height)
  }
})

ui('the winner of a tournament stands above the table as a whole sentence, in every window', { scene: 'idle', media: { reducedMotion: 'reduce' } }, async (d) => {
  for (const tables of [1, 2, 4, 10]) {
    d.f.patch = null; d.f.scene('playing', { tables, mode: 'tournament', payouts: 'top3' }); d.f.patch = (s) => { s.tables = s.tables.map((t) => ({ ...t, status: 'result', actor: null, hand: 1234, result: { text: 'BB wins 9.4 BB with a straight', winners: [{ seat: 7, position: 'BB', amount: 940 }], showdown: true }, seats: t.seats.map((x) => x.seat === 7 ? x : { ...x, out: true, position: null, stack: 0, bet: 0, cards: [] }), tournament: { ...t.tournament, left: 1, lastWinner: 'Seat 8', places: [{ seat: 7, you: false, place: 1, shared: false, prize: 50 }, { seat: 0, you: false, place: 2, shared: false, prize: 30 }] } })) }
    for (const [width, height] of [[1920, 1080], [1366, 768], [1280, 720], [1100, 800], [683, 467]]) {
      await d.page.setViewportSize({ width, height }); d.f.push(); await d.drawn(); const where = tables + ' tables, ' + width + 'x' + height
      const lost = await d.page.evaluate(() => [...document.querySelectorAll('.table')].filter((t) => t.checkVisibility()).filter((t) => { const s = t.querySelector('.table-state').getBoundingClientRect(), h = t.querySelector('header').getBoundingClientRect(); return s.top > h.top + 3 || s.right > h.right + 1 }).length); assert.equal(lost, 0, where); assert.equal(await d.text((tables > 1 ? '#grid' : '.detail') + ' .table-state'), 'Seat 8 wins the tournament'); await d.clean(where)
    }
  }
})

ui('the line under a table never makes the table wider: the sentence first, then the time if it has room', { scene: 'playing', tables: 10, media: { reducedMotion: 'reduce' } }, async (d) => {
  let seen = 0, left = 0
  d.f.patch = (s) => { s.tables = s.tables.map((t) => t.decision ? { ...t, decision: { ...t.decision, position: 'UTG+1', street: 'preflop', type: 'raise', amount: 12490, allIn: true, bb: 100, ms: 1422 } } : t) }
  for (const [width, height] of [[1920, 1080], [1366, 768], [1100, 800], [911, 512], [683, 467]]) {
    await d.page.setViewportSize({ width, height }); d.f.push(); await d.drawn()
    const v = await d.page.evaluate(() => [...document.querySelectorAll('#grid .table')].map((t) => { const m = t.querySelector('.table-main'), f = t.querySelector('footer'), s = f.querySelector('.sentence'), k = f.querySelector('.took'), b = f.getBoundingClientRect(), r = k?.getBoundingClientRect(); return { wide: m.scrollWidth - m.clientWidth, text: s?.textContent || '', cut: s ? s.scrollWidth - s.clientWidth : 0, time: !k?.textContent ? 'none' : r.top >= b.bottom - 1 ? 'hidden' : r.bottom <= b.bottom + 1 && r.right <= b.right + 1 ? 'shown' : 'cut' } }))
    for (const x of v) { assert.ok(x.wide <= 1, width + ': ' + x.wide + ' px too wide'); assert.notEqual(x.time, 'cut', width + ': the time is cut'); if (/124\.9/.test(x.text)) { seen++; if (x.time === 'hidden') left++; assert.ok(x.cut <= 1, width + ': "' + x.text + '" is cut by ' + x.cut) } }
    await d.clean(width + 'x' + height)
  }
  assert.ok(seen > 5, 'no long sentence was shown'); assert.ok(left > 0, 'the time was never left out')
})
