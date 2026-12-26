'use strict'
// The page "History": finished hands of this and of earlier sessions, chosen from a list and shown once more step by step,
// while the tables play on. Also what happens when a hand cannot be shown, when the app is slow, and when it is gone.
//   node --test tests/ui/replay.test.js
const { test, before } = require('node:test'), assert = require('node:assert/strict'), { registerHooks } = require('node:module')
const { ui, FAILED_REQUEST } = require('./browser.js')

registerHooks({ load: (url, about, next) => next(url, url.includes('/app/ui/') ? { ...about, format: 'module' } : about) })
let R, K
before(async () => { R = await import('../../app/ui/replay.js'); K = await import('../../app/ui/kit.js') })

const plain = (x) => x.replace(/[\u00a0\s]+/g, ' ').trim(), HANDS = 'GET /api/hands', REPLAY = 'GET /api/replay', asked = (d, name) => d.f.requests.filter((r) => r.name === name).map((r) => r.query)
const session = (d, i) => d.f.sessions()[i], hands = (d, i, query = {}) => d.f.pastHands(new URLSearchParams({ session: session(d, i).id, limit: '50', ...query })), frames = (d, i, h) => d.f.replay(new URLSearchParams({ session: session(d, i).id, table: String(h.table), hand: String(h.hand) }))
const open = async (d) => { await d.tab('history'); await d.page.click('label:has(input[name=history-view][value=replay])'); await d.page.waitForFunction(() => document.querySelectorAll('#replay-session option').length && !/Looking/.test(document.querySelector('.replay').textContent)) }
/** Another session is chosen and its list is there. */
const choose = async (d, i) => { const want = hands(d, i); await d.page.selectOption('#replay-session', session(d, i).id); await d.page.waitForFunction((n) => document.querySelectorAll('.hands .hand').length === n, want.hands.length); return want.hands }
const at = (d) => d.page.evaluate(() => /^Step (\d+) of (\d+)$/.exec(document.querySelector('.player-bar .hint').textContent).slice(1).map(Number)), step = (d, n) => d.page.waitForFunction((x) => document.querySelector('.player-bar .hint').textContent.startsWith('Step ' + x + ' of '), n)
/** A hand of the list is on the page, at its first step. */
const show = async (d, i, h) => { await d.page.click('.hand[data-key="' + h.table + '/' + h.hand + '"]'); await d.says('.player-head h2', new RegExp('^Table ' + h.table + ', hand ' + h.hand + '$')); await step(d, 1); return frames(d, i, h).frames }
const off = (d) => d.page.evaluate(() => ['earlier', 'later', 'first', 'back', 'next', 'last'].filter((n) => document.getElementById('replay-' + n).getAttribute('aria-disabled') === 'true').join(' '))
/** The choices as the page lists them: folding, checking or calling, then the bets by their size. The solver sends them in another order. */
const bySize = (choices) => choices.slice().sort((a, b) => (a.type === 'raise') - (b.type === 'raise') || (b.type === 'fold') - (a.type === 'fold') || a.amount - b.amount)
/** Everything that a step shows is what the service sent for it. Of many choices the page shows the most important ones first, so all of them are asked for. */
const checkStep = async (d, all, n) => {
  await d.page.evaluate(() => { const more = document.querySelector('.replay .decision .rest'); if (more.checkVisibility() && more.getAttribute('aria-expanded') === 'false') more.click() })
  const f = all[n - 1], shown = await d.page.evaluate(() => ({ note: document.querySelector('.player .note').textContent, step: document.querySelector('.player-bar .hint').textContent, board: [...document.querySelectorAll('.player .board .card')].filter((c) => c.dataset.face !== 'slot').length, seats: [...document.querySelectorAll('.player .seat')].map((s) => [s.querySelectorAll('.card').length, s.querySelector('.sr').textContent]), title: document.querySelector('.replay .decision h2').textContent, rows: [...document.querySelectorAll('.replay .decision .choices li')].map((l) => l.querySelector('.value').textContent) })), where = 'step ' + n + ', ' + f.note
  assert.equal(plain(shown.note), f.note, where); assert.equal(shown.step, 'Step ' + n + ' of ' + all.length); assert.equal(shown.board, f.board.length, where); f.seats.forEach((s, i) => { if (!s.out) assert.ok(plain(shown.seats[i][1]).includes(K.handWords(s.cards)), where + ', seat ' + i) })
  if (f.decision) assert.deepEqual(shown.rows, bySize(f.decision.choices).map((c) => f.decision.evUnit === 'prize' ? c.ev.toFixed(2) : K.signed(c.ev)), where); else assert.equal(shown.title, R.without(f)[0], where)
}

// ---- words, without a browser

test('the name of a session, and what stands at a step without a decision', () => {
  const now = new Date(), at = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 18, 20).getTime(), says = (s, words) => assert.equal(plain(R.sessionName(s)), words)
  says({ current: true, startedAt: at, source: 'simulator', mode: 'practice', tables: 4, seats: 8 }, 'Now: practice hands, 4 tables, 8 players'); says({ startedAt: at, source: 'simulator', mode: 'cash', tables: 1, seats: 2 }, 'yesterday, 18:20: cash game, 1 table, 2 players'); says({ startedAt: at, source: 'platform', mode: null, tables: null, seats: null }, 'yesterday, 18:20: bot platform')
  says({ startedAt: at }, 'yesterday, 18:20: earlier version, 1 table'); for (const odd of [null, undefined, 'x', {}]) assert.equal(typeof R.sessionName(odd), 'string')
  assert.deepEqual(['dealing', 'result', 'acting'].map((status) => R.without({ status })[0]), ['The hand begins', 'The hand is over', 'No values for this step']); assert.equal(R.without({ status: 'dealing', actions: [{}] })[0], 'No more decisions'); assert.equal(R.without({ status: 'result', result: { text: 'BTN wins 3.0 BB' } })[1], 'BTN wins 3.0 BB.'); for (const odd of [null, undefined, {}]) assert.equal(R.without(odd).length, 2)
})

// ---- choosing

ui('the list: sessions, tables, hands from the newest to the oldest with result, pot, players and cards', { scene: 'history' }, async (d) => {
  await open(d); await d.says('.replay', 'Choose a hand from the list.'); assert.equal(await d.page.locator('.player').isVisible(), false); const names = (await d.page.locator('#replay-session option').allInnerTexts()).map(plain); assert.deepEqual(names, d.f.sessions().map((s) => plain(R.sessionName({ ...s, ...s.config })))); assert.match(names[0], /^Now: practice hands, 4 tables, 8 players$/); assert.match(names[2], /: cash game, 2 tables, 8 players$/); assert.match(names[3], /: tournament, 2 tables, 6 players$/)
  for (const i of [1, 2]) {
    const want = await choose(d, i), shown = await d.page.evaluate(() => [...document.querySelectorAll('.hands .hand')].map((h) => ({ text: h.innerText, cards: h.querySelectorAll('.card').length }))); assert.ok(want.length > 15 && want.every((h, k) => !k || h.endedAt <= want[k - 1].endedAt)); for (const h of want) { const { rake, winners } = session(d, i).hands.find((x) => x.table === h.table && x.hand === h.hand); assert.equal(h.pot, rake + winners.reduce((a, w) => a + w.amount, 0), 'the pot is what was played for') } await d.says('.replay .panel h2', want.length + ' finished hands')
    want.forEach((h, k) => { const text = plain(shown[k].text), where = 'session ' + i + ', entry ' + k; assert.ok(text.startsWith('Hand ' + h.hand + ' Table ' + h.table + ' '), where + ': ' + text); assert.ok(text.includes(h.text), where); assert.ok(text.includes('Pot ' + plain(K.bb(h.pot, h.bb)) + ' BB'), where); assert.ok(text.includes(h.players + ' players'), where); assert.equal(text.includes('all-in'), h.allIn, where); assert.equal(shown[k].cards, h.board.length, where); assert.equal(text.includes('You '), h.you !== null, where) })
  }
  // one table only
  await d.page.selectOption('#replay-table', '2'); const two = hands(d, 2, { table: '2' }).hands; await d.page.waitForFunction((n) => document.querySelectorAll('.hands .hand').length === n, two.length); assert.deepEqual(await d.page.locator('.hands .hand').evaluateAll((l) => l.map((b) => b.dataset.key)), two.map((h) => '2/' + h.hand)); assert.deepEqual(await d.page.locator('#replay-table option').allInnerTexts(), ['All', '1', '2']); await d.clean('the list')
  // another session begins with all its tables
  await choose(d, 1); assert.equal(await d.page.inputValue('#replay-table'), '0')
})

const cup = (f) => { while (!f.totals.tournaments) f.advance(20) }
ui('a tournament: both lists of hands say who went out, with which place and prize, and who has won', { scene: 'playing', tables: 1, config: { mode: 'tournament', seats: 4, stackBB: 10, blinds: 'turbo', levelHands: 1, payouts: 'top3' }, setup: cup }, async (d) => {
  const played = d.f.hands.slice().reverse(), nth = ['', '1st', '2nd', '3rd', '4th'], out = (x) => 'Seat ' + (x.seat + 1) + (x.place === 1 ? ' wins the tournament: 50% of the prizes' : ' is out: ' + (x.shared ? 'shared ' : '') + nth[x.place] + ' place, ' + (x.prize ? x.prize + '% of the prizes' : 'no prize')), said = played.map((h) => [h.text, ...h.places.slice().sort((a, b) => b.place - a.place).map(out)].join('. '))
  const last = played.findIndex((h) => h.places[0]?.place === 1); assert.match(said[last], /\. Seat \d is out: 2nd place, 30% of the prizes\. Seat \d wins the tournament: 50% of the prizes$/, 'the last hand of the tournament'); assert.ok(said.some((x) => / is out: (shared 3rd place, 10|3rd place, 20)% of the prizes/.test(x)), 'the third place')
  await d.tab('history'); await d.page.waitForFunction((n) => document.querySelectorAll('[data-kind=hands] tbody tr').length === n, played.length); assert.deepEqual((await d.page.locator('[data-kind=hands] tbody td:nth-child(4)').allTextContents()).map(plain), said); await d.clean('the overview')
  await open(d); await d.page.waitForFunction((n) => document.querySelectorAll('.hands .hand').length === n, played.length); (await d.page.locator('.hands .hand').allInnerTexts()).forEach((text, i) => assert.ok(plain(text).includes(said[i]), text)); await d.clean('the list of hands')
})

const many = (f) => { const s = f.past[0], [h] = s.hands, dealt = s.decisions.filter((x) => x.table === h.table && x.hand === h.hand); s.config = { ...s.config, tables: 1 }; s.hands = Array.from({ length: 1130 }, (_, i) => ({ ...h, table: 1, hand: i + 1, endedAt: s.startedAt + i * 1000 })); s.decisions = dealt.map((x) => ({ ...x, table: 1, hand: 1130 })) }
ui('"More" loads fifty further hands, up to the newest thousand; "Previous hand" goes further back', { scene: 'history', setup: many }, async (d) => {
  await open(d); await choose(d, 1); const keys = () => d.page.locator('.hands .hand').evaluateAll((l) => l.map((b) => Number(b.dataset.key.split('/')[1]))); assert.deepEqual([(await keys()).length, (await keys())[0], (await keys()).at(-1)], [50, 1130, 1081]); assert.equal(await d.page.locator('.replay label:has(#replay-table)').isVisible(), false, 'one table: nothing to choose')
  await d.page.click('#replay-more'); await d.page.waitForFunction(() => document.querySelectorAll('.hands .hand').length === 100); await d.page.focus('#replay-more'); await d.page.keyboard.press('Enter'); await d.page.waitForFunction(() => document.querySelectorAll('.hands .hand').length === 150); assert.equal(new Set(await keys()).size, 150); await d.says('.replay .panel h2', '1,130 finished hands')
  for (let n = 200; n <= 1000; n += 50) { await d.page.click('#replay-more'); await d.page.waitForFunction((x) => document.querySelectorAll('.hands .hand').length === x, n) }
  assert.equal(await d.page.locator('#replay-more').isVisible(), false); await d.says('.replay .panel', 'The list ends here. "Previous hand" beside the table goes further back.'); await d.page.locator('.hands .hand').last().click(); await d.says('.player-head h2', 'Table 1, hand 131'); await d.page.click('#replay-earlier'); await d.says('.player-head h2', 'Table 1, hand 130')
})

// ---- one hand, step by step

ui('every step of a hand: note, cards, shared cards, bets and the decision behind it', { scene: 'history' }, async (d) => {
  await open(d); for (const i of [2, 1]) { const list = await choose(d, i), h = list.filter((x) => x.board.length === 5).sort((a, b) => frames(d, i, b).frames.length - frames(d, i, a).frames.length)[0], all = await show(d, i, h); assert.ok(all.length > 8); for (let n = 1; n <= all.length; n++) { await checkStep(d, all, n); if (n < all.length) { await d.page.click('#replay-next'); await step(d, n + 1) } } assert.equal(await off(d).then((x) => x.replace(/earlier |later /g, '')), 'next last') }
  await d.says('.replay .tour', 'Blinds 0.5 and 1.0 BB'); await d.clean('the last step')
})

for (const width of [1101, 1240]) ui('three columns in a window ' + width + ' pixels wide: the values stand completely beside the table at every step', { scene: 'history', size: { width, height: 800 } }, async (d) => {
  await open(d); const [h] = await choose(d, 1), all = await show(d, 1, h); let n = 1, values = 0; for (;;) { if (all[n - 1].decision) values++; assert.deepEqual(await d.audit(), [], 'step ' + n); if (n === all.length) break; await d.page.click('#replay-next'); await step(d, ++n) } assert.ok(values > 3, String(values))
})

ui('first, back, play, pause, next, last: with the mouse and with the keyboard', { scene: 'history' }, async (d) => {
  await open(d); const list = await choose(d, 1), h = list.find((x) => frames(d, 1, x).frames.length > 7 && x.hand > 2 && x.hand < 8), n = frames(d, 1, h).frames.length; await show(d, 1, h); assert.deepEqual(await at(d), [1, n]); assert.equal(await off(d), 'first back')
  const press = async (name, to) => { await d.page.click('#replay-' + name); await step(d, to) }; await press('next', 2); assert.equal(await off(d), ''); await press('next', 3); await press('back', 2); await press('last', n); assert.equal(await off(d), 'next last'); await press('first', 1)
  // a button that cannot be used keeps the keyboard and does nothing
  await d.page.focus('#replay-back'); await d.page.keyboard.press('Enter'); await d.page.waitForTimeout(80); assert.deepEqual(await at(d), [1, n]); assert.equal(await d.page.evaluate(() => document.activeElement.id), 'replay-back')
  // arrow keys, on the page and on a button, but not in a list to choose from and not together with other keys
  await d.page.evaluate(() => document.activeElement.blur()); await d.page.keyboard.press('ArrowRight'); await step(d, 2); await d.page.keyboard.press('ArrowRight'); await step(d, 3); await d.page.keyboard.press('ArrowLeft'); await step(d, 2); await d.page.keyboard.press('Control+ArrowRight'); await d.page.keyboard.press('Shift+ArrowRight'); await d.page.focus('#replay-table'); await d.page.keyboard.press('ArrowRight'); await d.page.waitForTimeout(80); assert.equal((await at(d))[0], 2)
  await d.page.focus('input[name=history-view][value=replay]'); await d.page.keyboard.press('Tab'); await d.page.waitForTimeout(50); for (const [id, to] of [['last', n], ['first', 1], ['next', 2], ['back', 1]]) { await d.page.focus('#replay-' + id); await d.page.keyboard.press(id === 'back' ? 'Space' : 'Enter'); await step(d, to) }
  // play: one step after the other, pause, on again, and it ends by itself
  await d.page.click('#replay-play'); await d.says('#replay-play', 'Pause'); await step(d, 2); await step(d, 3); await d.page.click('#replay-play'); await d.says('#replay-play', 'Play'); const [here] = await at(d); await d.page.waitForTimeout(1700); assert.equal((await at(d))[0], here, 'it stands still'); for (let k = here; k < n - 1; k++) await d.page.keyboard.press('ArrowRight'); await d.page.click('#replay-play'); await step(d, n); await d.says('#replay-play', 'Play')
  // at the end: play starts again from the beginning; any other button takes over
  await d.page.click('#replay-play'); await step(d, 1); await step(d, 2); await d.page.click('#replay-back'); await step(d, 1); await d.says('#replay-play', 'Play'); await d.page.waitForTimeout(1700); assert.equal((await at(d))[0], 1)
  // leaving the page stops the player
  await d.page.click('#replay-play'); await step(d, 2); await d.tab('help'); await d.page.waitForTimeout(1700); await d.tab('history'); assert.equal((await at(d))[0], 2); await d.says('#replay-play', 'Play')
})

ui('previous and next hand of the same table, and the list marks the open hand', { scene: 'history' }, async (d) => {
  await open(d); const list = (await choose(d, 1)).filter((h) => h.table === 2), [newest, second] = list, oldest = list.at(-1); await show(d, 1, newest); assert.equal((await off(d)).includes('later'), true); const marked = () => d.page.locator('.hands [aria-current=true]').evaluateAll((l) => l.map((b) => b.dataset.key).join()); assert.equal(await marked(), '2/' + newest.hand)
  await d.page.click('#replay-earlier'); await d.says('.player-head h2', 'Table 2, hand ' + second.hand); assert.equal(await marked(), '2/' + second.hand); await d.page.keyboard.press('ArrowRight'); await step(d, 2); await d.page.click('#replay-later'); await d.says('.player-head h2', 'Table 2, hand ' + newest.hand); await step(d, 1)
  await show(d, 1, oldest); assert.equal((await off(d)).includes('earlier'), true); await d.page.click('#replay-earlier', { force: true }); await d.page.waitForTimeout(80); await d.says('.player-head h2', 'Table 2, hand ' + oldest.hand)
  // the open hand belongs to its session, also when another one is chosen in the list
  await choose(d, 2); assert.equal(await marked(), ''); await d.page.click('#replay-later'); await d.says('.player-head h2', 'Table 2, hand ' + (oldest.hand + 1)); assert.equal(asked(d, REPLAY).at(-1).session, session(d, 1).id)
})

ui('the list is one stop for the Tab key, the arrow keys go through it', { scene: 'history' }, async (d) => {
  await open(d); const list = await choose(d, 1), key = (h) => h.table + '/' + h.hand, on = () => d.page.evaluate(() => document.activeElement.dataset.key || document.activeElement.id); await d.page.focus('#replay-table'); await d.page.keyboard.press('Tab'); assert.equal(await on(), key(list[0])); await d.page.keyboard.press('ArrowDown'); await d.page.keyboard.press('ArrowDown'); assert.equal(await on(), key(list[2])); await d.page.keyboard.press('ArrowUp'); assert.equal(await on(), key(list[1])); await d.page.keyboard.press('End'); assert.equal(await on(), key(list.at(-1))); await d.page.keyboard.press('ArrowDown'); assert.equal(await on(), key(list.at(-1))); await d.page.keyboard.press('Home'); await d.page.keyboard.press('ArrowUp'); assert.equal(await on(), key(list[0]))
  await d.page.keyboard.press('ArrowDown'); await d.page.keyboard.press('Enter'); await d.says('.player-head h2', 'Table ' + list[1].table + ', hand ' + list[1].hand); assert.equal(await on(), key(list[1]), 'the keyboard stays in the list'); await d.page.keyboard.press('Tab'); assert.notEqual(await on(), key(list[2])); await d.page.keyboard.press('Shift+Tab'); assert.equal(await on(), key(list[1])); assert.equal(await d.page.locator('.hands .hand:not([tabindex="-1"])').count(), 1)
})

// ---- while the tables play on

ui('the tables play on: the open hand stays as it is, new hands come into the list from the top', { scene: 'history' }, async (d) => {
  await open(d); d.f.advance(60); d.f.push(); await d.page.waitForFunction(() => document.querySelectorAll('.hands .hand').length > 2, null, { timeout: 8000 }); const h = hands(d, 0).hands[0], all = await show(d, 0, h), top = await d.page.locator('.hands .hand').first().getAttribute('data-key'); await d.page.click('#replay-next'); await step(d, 2); const calls = asked(d, REPLAY).length
  for (let i = 0; i < 6; i++) { d.f.advance(30); d.f.push(); await d.page.waitForTimeout(500) } assert.notEqual(await d.page.locator('.hands .hand').first().getAttribute('data-key'), top, 'the list grows'); await checkStep(d, all, 2); assert.equal(asked(d, REPLAY).length, calls, 'the open hand is not asked for again')
  // what was the newest hand has a next one by now
  assert.equal((await off(d)).includes('later'), false); await d.page.click('#replay-later'); await d.says('.player-head h2', 'Table ' + h.table + ', hand ' + (h.hand + 1))
  // who reads further down is not disturbed, and another page asks for nothing
  await d.page.evaluate(() => { document.querySelector('.replay .scroll').scrollTop = 300 }); await d.page.waitForTimeout(100); let n = asked(d, HANDS).length; for (let i = 0; i < 7; i++) { d.f.advance(20); d.f.push(); await d.page.waitForTimeout(500) } assert.equal(asked(d, HANDS).length, n); await d.tab('help'); for (let i = 0; i < 7; i++) { d.f.advance(20); d.f.push(); await d.page.waitForTimeout(500) } assert.equal(asked(d, HANDS).length, n)
})

ui('a new session becomes "Now", the one before stays in the list', { scene: 'history' }, async (d) => {
  await open(d); const before = await d.page.locator('#replay-session option').count(), old = d.f.id; d.f.advance(100); d.f.stop(); d.f.start({ tables: 1, you: true, mode: 'practice', seats: 6, stackBB: 25, speed: 'normal' }); d.f.passChecks(); d.f.push(); await d.page.waitForFunction((n) => document.querySelectorAll('#replay-session option').length === n, before + 1, { timeout: 8000 }); const names = (await d.page.locator('#replay-session option').allInnerTexts()).map(plain); assert.match(names[0], /^Now: practice hands, 1 table, 6 players$/); assert.match(names[1], /^today, \d\d:\d\d: practice hands, 4 tables, 8 players$/); assert.notEqual(await d.page.inputValue('#replay-session'), old, 'the present session is shown'); assert.equal(await d.page.inputValue('#replay-session'), d.f.id)
})

ui('hands of the user: result, "You" at the table, in the notes and in the decisions', { scene: 'history', config: { you: true } }, async (d) => {
  for (let i = 0; i < 6; i++) { d.f.untilTurn(); const { turn } = d.f.state().tables[0]; d.f.act({ table: 1, hand: turn.hand, revision: turn.revision, type: turn.canCheck ? 'check' : i % 2 ? 'fold' : 'call' }) } d.f.untilOver(); d.f.push(); await open(d); await d.page.waitForFunction(() => document.querySelector('.hands .hand'), null, { timeout: 8000 }); const list = hands(d, 0).hands, h = list.find((x) => frames(d, 0, x).frames.some((f) => f.note.startsWith('You '))); assert.ok(h, 'the user acted in no hand'); assert.match(plain(await d.page.locator('.hand[data-key="1/' + h.hand + '"]').innerText()), /You ([+−]\d+\.\d|0\.0) BB$/)
  const all = await show(d, 0, h), n = all.findIndex((f) => f.note.startsWith('You ')) + 1; for (let k = 1; k < n; k++) await d.page.keyboard.press('ArrowRight'); await step(d, n); assert.equal(await d.page.locator('.player .you:visible').count(), 1); await d.says('.player .note', all[n - 1].note); await d.says('.replay .decision', 'You '); await d.clean('a hand of the user')
})

// ---- from other places

ui('from "Finished hands" with the mouse and the keyboard, and back to the overview', { scene: 'history' }, async (d) => {
  d.f.advance(60); d.f.push(); await d.tab('history'); const link = d.page.locator('.history-side button.link'); await link.first().waitFor(); const name = await link.first().getAttribute('aria-label'), [, hand, table] = /^Hand (\d+) of table (\d+), show it step by step$/.exec(name); await link.first().click(); await d.says('.player-head h2', 'Table ' + table + ', hand ' + hand); assert.equal(await d.page.locator('input[name=history-view][value=replay]').isChecked(), true); assert.equal(await d.page.locator('.history').isVisible(), false); assert.equal(await d.$('save-csv').isVisible(), false)
  await d.page.click('label:has(input[value=lists])'); assert.equal(await d.page.locator('.player').isVisible(), false); await link.nth(1).focus(); await d.page.keyboard.press('Enter'); await d.page.waitForFunction((x) => document.querySelector('.player-head h2').textContent !== x, 'Table ' + table + ', hand ' + hand); await d.tab('play'); await d.tab('history'); assert.equal(await d.page.locator('.player').isVisible(), true, 'the page is as you left it')
})

// ---- what can go wrong

ui('a hand that cannot be shown says why; the next one works', { scene: 'history', allow: FAILED_REQUEST }, async (d) => {
  await open(d); const old = await choose(d, 3); await d.page.click('.hands .hand >> nth=0'); await d.says('#replay-refused', 'This hand cannot be shown step by step'); assert.equal(await d.page.locator('.player').isVisible(), false); assert.equal(await d.page.locator('#notes .message').count(), 0); await d.clean('a hand of the version before'); assert.ok(old.length > 3)
  const list = await choose(d, 1); await show(d, 1, list[0]); await d.page.waitForFunction(() => !document.getElementById('replay-refused').checkVisibility())
  // a damaged answer, a hand that was deleted, a session that is gone
  const real = d.f.replay; d.f.replay = () => ({ title: 'x', frames: [], previous: null, next: null }); await d.page.click('.hands .hand >> nth=1'); await d.says('#replay-refused', 'This hand could not be shown. Choose another one.'); for (const odd of [{}, { frames: 'x' }, { frames: [null] }, { frames: [{}] }]) { d.f.replay = () => odd; await d.page.click('.hands .hand >> nth=2'); await d.page.waitForTimeout(120) } d.f.replay = real
  session(d, 1).hands = session(d, 1).hands.filter((h) => !(h.table === list[3].table && h.hand === list[3].hand)); await d.page.click('.hand[data-key="' + list[3].table + '/' + list[3].hand + '"]'); await d.says('#replay-refused', 'This hand is not there any more. Choose another one.'); const gone = d.f.past.splice(1, 1)[0]; await d.page.selectOption('#replay-session', gone.id); await d.says('.replay .problem', 'The hands of this session are not there any more. Choose another one.'); assert.equal(await d.page.locator('.hands .hand').count(), 0); await choose(d, 1); assert.equal(await d.page.locator('.replay .panel .problem').isVisible(), false)
})

ui('slow answers: only the last choice counts; without a connection the page says so and goes on by itself', { scene: 'history', allow: FAILED_REQUEST }, async (d) => {
  await open(d); const list = await choose(d, 1); d.f.delay = 250; await d.page.click('.hands .hand >> nth=0'); await d.page.click('.hands .hand >> nth=2'); await d.page.click('.hands .hand >> nth=1'); await d.says('.player-head h2', 'Table ' + list[1].table + ', hand ' + list[1].hand); await d.page.waitForTimeout(400); await d.says('.player-head h2', 'Table ' + list[1].table + ', hand ' + list[1].hand)
  await d.page.selectOption('#replay-session', session(d, 2).id); await d.page.selectOption('#replay-session', session(d, 3).id); await d.page.selectOption('#replay-session', session(d, 1).id); await d.page.waitForTimeout(700); assert.deepEqual(await d.page.locator('.hands .hand').evaluateAll((l) => l.slice(0, 3).map((b) => b.dataset.key)), list.slice(0, 3).map((h) => h.table + '/' + h.hand)); d.f.delay = 0
  await d.f.vanish(); await d.page.click('.hands .hand >> nth=3'); await d.says('#replay-refused', 'The app did not answer. Please try again in a moment.'); await d.page.selectOption('#replay-session', session(d, 0).id); await d.says('.replay .problem', 'The app did not answer.'); await d.f.comeBack(); d.f.advance(80); d.f.push(); await d.page.waitForFunction(() => document.querySelector('.hands .hand') && !document.querySelector('.replay .panel .problem').checkVisibility(), null, { timeout: 12000 })
})

ui('nothing there yet: what the page says', { scene: 'idle' }, async (d) => {
  await d.tab('history'); await d.page.click('label:has(input[name=history-view][value=replay])'); await d.says('.replay .panel', 'No finished hands yet. They appear here as soon as tables are playing.'); assert.equal(await d.page.locator('#replay-session').isVisible(), false); await d.clean('nothing there'); d.f.scene('playing', { tables: 2 }); d.f.push(); await d.says('.replay .panel', /finished hand/)
  // an earlier session without hands, and a table without hands
  d.f.past = [{ id: 'empty-one', startedAt: Date.now() - 9e7, source: 'simulator', config: { mode: 'cash', tables: 2, seats: 6 }, hands: [], decisions: [] }]; await d.tab('help'); await d.page.waitForTimeout(2600); d.f.stop(); d.f.push(); await d.tab('history'); await d.page.waitForFunction(() => [...document.querySelectorAll('#replay-session option')].some((o) => o.value === 'empty-one')); await d.page.selectOption('#replay-session', 'empty-one'); await d.says('.replay .panel', 'No finished hands of this session are left.'); await d.page.selectOption('#replay-table', '2'); await d.says('.replay .panel', 'No finished hands at this table.')
})
