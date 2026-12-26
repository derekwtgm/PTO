'use strict'
// The user plays a seat: the buttons, the amount, the keys, help from the solver, the look back after the hand, and
// everything that can come between: a slow or refused answer, a double click, a pause, a lost connection, a new hand.
//   node --test tests/ui/seat.test.js
const { test, before } = require('node:test'), assert = require('node:assert/strict'), { registerHooks } = require('node:module')
const { ui, FAILED_REQUEST } = require('./browser.js'), { SimTable } = require('./fixture.js'), app = require('../../app/service/config.js'), { GameTable } = require('../../app/service/table.js')

registerHooks({ load: (url, about, next) => next(url, url.includes('/app/ui/') ? { ...about, format: 'module' } : about) })
let S
before(async () => { S = await import('../../app/ui/seat.js') })

const ACT = 'POST /api/table/act', HINT = 'POST /api/table/hint', one = (chips, bb) => (Math.round(chips / bb * 10 + 1e-9) / 10).toFixed(1)
const turnOf = (d) => d.f.state().tables[0].turn, big = (d) => d.f.state().tables[0].bb, asked = (d, name = ACT) => d.f.requests.filter((r) => r.name === name).map((r) => r.body), focus = (d) => d.page.evaluate(() => document.activeElement.id || document.activeElement.className)
const word = (d, name) => d.text('.move.' + name + ' .say'), can = (d) => d.page.evaluate(() => ['fold', 'call', 'raise', 'all-in'].filter((n) => !document.querySelector('.move.' + n).disabled).join(' '))
const ready = (d) => d.page.waitForFunction(() => !document.querySelector('.move.call').disabled), shut = (d) => d.page.waitForFunction(() => document.querySelector('.move.call').disabled)
/** The others play on until the user has to act again, and the page shows it. */
const next = async (d, wanted) => { d.f.untilTurn(wanted); d.f.push(); await d.drawn(); await ready(d); return turnOf(d) }
/** The game goes on, and the user goes all-in at every turn, until the table looks as wanted. */
const allIn = (d, wanted) => { const table = d.f.tables[0]; for (let i = 0; i < 20000; i++) { const t = d.f.state().tables[0]; if (wanted(t)) return t; const l = table.status === 'your-turn' && table.t.legal(); if (l) d.f.book(table, table.actYou(l.canRaise ? { type: 'raise', amount: l.maxRaiseTo } : { type: l.canCheck ? 'check' : 'call' })); else d.f.stepTable(table) } assert.fail('this never happened') }
/** The words on the button of a size, and the size that stands in the field at first: a third of the pot where that is possible. */
const onButton = (x) => x.percent ? x.percent + '%' : x.label, usual = (t) => t.sizes.find((x) => x.percent === 33) || t.sizes[0]
/** The user may act now, or the hand moves on until it is so. */
const HAND = (t) => ({ table: 1, hand: t.hand, revision: t.revision })

// ---- amounts, without a browser

test('the amount: steps of the slider, the number in the field, the limits', () => {
  const turn = (minRaiseTo, maxRaiseTo) => ({ minRaiseTo, maxRaiseTo })
  assert.deepEqual([[200, 1300], [200, 2500], [200, 6200], [200, 13000], [200, 60000], [200, 1e6], [200, 1e8]].map(([a, b]) => S.stepOf(turn(a, b), 100)), [10, 50, 50, 500, 500, 10000, 50000]); assert.equal(S.stepOf(turn(2, 9), 2), 1, 'never less than one chip')
  assert.deepEqual([0, 200, 224, 226, 1284, 99999].map((x) => S.snap(x, turn(200, 1287), 100)), [200, 200, 220, 230, 1280, 1287]); assert.deepEqual([S.inField(250, 100), S.inField(2475, 100), S.inField(1005, 100), S.inField(333, 150)], ['2.5', '24.8', '10.1', '2.2'])
  const t = turn(235, 2487); for (const [text, chips] of [['2.4', 235], ['2.35', 235], ['24.9', 2487], ['24.87', 2487], ['5', 500], [' 7.25 ', 725], ['2.3', null], ['25', null], ['', null], ['abc', null], ['-3', null], ['1e1', 1000], ['Infinity', null]]) assert.equal(S.chipsOf(text, t, 100), chips, JSON.stringify(text))
  // what the page writes into the field is always allowed, and read again it is the same text
  for (const bb of [2, 7, 100, 125, 3750]) for (let least = bb; least < 9 * bb; least += Math.ceil(bb / 3)) { const x = turn(least, least * 7 + 3); for (const chips of [x.minRaiseTo, x.maxRaiseTo]) assert.equal(S.chipsOf(S.inField(chips, bb), x, bb), chips, [bb, chips].join()); for (let c = x.minRaiseTo; c < x.maxRaiseTo; c += S.stepOf(x, bb)) { const back = S.chipsOf(S.inField(c, bb), x, bb); assert.ok(back !== null && S.inField(back, bb) === S.inField(c, bb), [bb, c, back].join()) } }
})

// ---- the buttons

ui('your turn: the buttons say what they do, in every kind of situation', { scene: 'your-turn' }, async (d) => {
  for (const [scene, config] of [['your-turn', {}], ['your-turn', { mode: 'cash', stackBB: 100, straddle: true, seats: 5 }], ['your-turn', { mode: 'tournament', payouts: 'top3', blinds: 'turbo', levelHands: 2 }], ['your-check', {}], ['your-first-turn', {}]]) {
    await d.scene(scene, config); await ready(d); const t = turnOf(d), bb = big(d), where = scene + JSON.stringify(config), bet = t.currentBet === 0
    assert.equal(await d.text('.move-head [role=status]'), 'Your turn ' + (t.canCheck ? 'Checking is free.' : one(t.callAmount, bb) + ' BB to call.') + ' The pot is ' + one(t.pot, bb) + ' BB.', where); assert.equal(await can(d), t.canCheck ? 'call raise all-in' : 'fold call raise all-in', where)
    assert.deepEqual([await word(d, 'fold'), await word(d, 'call'), await word(d, 'raise'), await word(d, 'all-in')], ['Fold', t.canCheck ? 'Check' : 'Call ' + one(t.callAmount, bb) + ' BB', (bet ? 'Bet ' : 'Raise to ') + one(usual(t).to, bb) + ' BB', 'All-in ' + one(t.maxRaiseTo, bb) + ' BB'], where)
    assert.deepEqual(await d.page.locator('.sizes button').allInnerTexts(), t.sizes.slice(0, -1).map(onButton), where); assert.equal(await d.page.locator('.sizes button[aria-pressed=true]').innerText(), onButton(usual(t))); assert.equal(await d.page.inputValue('#move-amount'), one(usual(t).to, bb)); assert.equal(await d.page.locator('.sizes .of').isVisible(), t.sizes.some((x) => x.percent), where)
    assert.deepEqual(await d.page.evaluate(() => { const f = document.getElementById('move-amount'); return [f.min, f.max, f.labels[0].textContent.includes('in big blinds')] }), [one(t.minRaiseTo, bb), one(t.maxRaiseTo, bb), true])
  }
  await d.scene('your-check'); await ready(d); assert.equal(await d.page.locator('.move.fold').getAttribute('title'), 'Checking is free, so there is no need to fold.')
  await d.scene('your-call-all-in'); await ready(d); assert.equal(await can(d), 'fold call'); assert.equal(await word(d, 'call'), 'Call all-in, ' + one(turnOf(d).callAmount, big(d)) + ' BB'); assert.equal(await d.page.locator('.sizes button').count(), 0); assert.equal(await d.$('move-amount').isEnabled(), false); assert.equal(await d.$('move-slide').isEnabled(), false)
  // so few chips that no size makes sense: only the least raise, or only all-in
  await d.scene('your-short-stack'); let t = await next(d, (x) => x.sizes.length === 1 && x.minRaiseTo < x.maxRaiseTo); assert.equal(await d.page.locator('.sizes button').count(), 0); assert.equal(await word(d, 'raise'), (t.currentBet ? 'Raise to ' : 'Bet ') + one(t.minRaiseTo, big(d)) + ' BB')
  t = await next(d, (x) => x.canRaise && x.minRaiseTo === x.maxRaiseTo); assert.equal(await can(d), (t.canCheck ? '' : 'fold ') + 'call all-in'); assert.equal(await word(d, 'raise'), t.currentBet ? 'Raise' : 'Bet'); assert.equal(await d.$('move-amount').isEnabled(), false)
  await d.scene('your-wait'); await d.drawn(); assert.equal(await can(d), ''); assert.match(await d.text('.move-head [role=status]'), /^Please wait [A-Z+\d]+ is thinking\.$/); assert.equal(await d.page.locator('.move-head button').isEnabled(), false)
  // the table shows it too, and the user sits at the bottom
  for (const seats of [2, 3, 5, 8]) {
    await d.scene('your-turn', { seats }).catch(() => d.scene('your-first-turn', { seats })); await ready(d); const at = await d.page.evaluate(() => { const all = [...document.querySelectorAll('.detail .seat')].map((s) => ({ you: s.querySelector('.you').checkVisibility(), y: s.getBoundingClientRect().bottom })); return { you: all.filter((s) => s.you).length, low: all.every((s) => s.you || s.y <= all.find((x) => x.you).y + 1) } }); assert.deepEqual(at, { you: 1, low: true }, seats + ' players')
  }
})

ui('one press is one action, with the hand and the revision it was made for', { scene: 'your-turn' }, async (d) => {
  const press = async (name, type, amount) => { const t = turnOf(d), n = asked(d).length; await d.page.click('.move.' + name); await d.page.waitForFunction((x) => !document.querySelector('.seat-bar').hasAttribute('data-turn') || x === null, null); await d.drawn(); assert.equal(asked(d).length, n + 1); assert.deepEqual(asked(d).at(-1), { ...HAND(t), type, amount: typeof amount === 'function' ? amount(t) : amount }); const a = d.f.tables[0].actions.at(-1); assert.deepEqual([a.seat, a.type], [0, type]) }
  await press('fold', 'fold', 0); await d.says('.move-head', /^You folded /); assert.equal(await can(d), '')
  await next(d, (t) => !t.canCheck && t.canRaise); await press('call', 'call', 0)
  await next(d, (t) => t.canCheck); await press('call', 'check', 0)
  await next(d, (t) => t.sizes.length > 2); await press('raise', 'raise', (t) => usual(t).to)
  await next(d, (t) => t.sizes.length > 2); await d.page.click('.sizes button >> nth=1'); assert.equal(await word(d, 'raise'), (turnOf(d).currentBet ? 'Raise to ' : 'Bet ') + one(turnOf(d).sizes[1].to, big(d)) + ' BB'); await press('raise', 'raise', (t) => t.sizes[1].to)
  await next(d, (t) => t.canRaise); await press('all-in', 'raise', (t) => t.maxRaiseTo); await d.says('.move-head', /^(You are all-in|The hand is over) /)
})

ui('a double click acts once, also when the next turn is there at once', { scene: 'your-turn' }, async (d) => {
  d.f.delay = 250; await d.page.dblclick('.move.call'); assert.equal(await d.page.locator('.move.call').getAttribute('aria-busy'), 'true'); assert.equal(await can(d), '', 'nothing can be pressed while the answer is on its way'); await d.page.keyboard.press('f'); await d.page.keyboard.press('c'); await d.page.waitForTimeout(400); d.f.delay = 0; assert.equal(asked(d).length, 1)
  // The other player answers without a pause: the new turn comes with the answer. The clock of the page stands still meanwhile.
  await d.context.clock.install(); await d.page.reload(); await next(d, (t) => t.canCheck); const act = d.f.act; d.f.act = function (wish) { act.call(this, wish); this.untilTurn((t, table) => t.revision !== wish.revision || table.handNo !== wish.hand); this.push() }
  await d.context.clock.pauseAt(Date.now() + 5000); const key = turnOf(d); await d.page.click('.move.call'); await d.page.waitForFunction(() => !document.querySelector('.move.call').hasAttribute('aria-busy')); await d.context.clock.runFor(100); assert.notDeepEqual(HAND(turnOf(d)), HAND(key)); assert.equal(await d.page.locator('.seat-bar').getAttribute('data-turn'), '')
  assert.equal(await can(d), '', 'too early for a new decision'); await d.page.click('.move.call', { force: true }); await d.page.keyboard.press('c'); await d.context.clock.runFor(100); assert.equal(asked(d).length, 2)
  await d.context.clock.runFor(400); assert.match(await can(d), /call/); await d.page.click('.move.call'); await d.context.clock.runFor(100); assert.equal(asked(d).length, 3); assert.deepEqual(asked(d).map((a) => a.hand + '/' + a.revision).filter((x, i, l) => l.indexOf(x) !== i), [], 'never twice for the same turn')
})

ui('a refused action shows its sentence, and the buttons come back', { scene: 'your-turn', allow: FAILED_REQUEST }, async (d) => {
  d.f.refuse[ACT] = 'The table did not confirm your action, so it was put on hold.'; await d.page.click('.move.call'); await d.says('#move-problem', 'The table did not confirm your action'); assert.equal(await d.$('move-problem').getAttribute('role'), 'alert'); await ready(d); assert.equal(await can(d), 'fold call raise all-in'); assert.equal(await d.page.locator('#notes .message').count(), 0, 'told once, beside the buttons')
  // the words go away with the next press
  delete d.f.refuse[ACT]; await d.page.click('.sizes button >> nth=1'); assert.equal(await d.$('move-problem').isVisible(), false); assert.match(await d.text('.move-head [role=status]'), /to call\. The pot is/)
  // the hand has moved on, and this page does not know it yet: refused, then the new situation is there with the sentence for a moment
  const old = turnOf(d), t = d.f.tables[0]; clearTimeout(d.f.pushTimer); d.f.pushTimer = 1; d.f.book(t, t.actYou({ type: 'call' })); d.f.untilTurn(); const now = turnOf(d); assert.notEqual(now.revision, old.revision)
  await d.page.click('.move.call'); await d.says('#move-problem', 'The table has moved on. Look at it again, then choose.'); assert.deepEqual(asked(d).at(-1), { ...HAND(old), type: 'call', amount: 0 }); d.f.pushTimer = null; d.f.push(); await d.drawn(); assert.equal(await d.$('move-problem').isVisible(), true, 'time to read it'); await ready(d)
  await d.page.click('.move.call'); await shut(d); await d.drawn(); assert.deepEqual(asked(d).at(-1), { ...HAND(now), type: now.canCheck ? 'check' : 'call', amount: 0 }); assert.equal(await d.$('move-problem').isVisible(), false)
})

// Two windows show the same table. The other one has acted, and this one does not know it yet; news: now it does, and it is the user's turn again.
const TURN = /^Your turn (Checking is free\.|[\d.]+ BB to call\.) The pot is [\d.]+ BB\.$/, seen = (d) => d.text('.move-head [role=status]'), red = (d) => d.$('move-problem').isVisible()
const other = (d) => { clearTimeout(d.f.pushTimer); d.f.pushTimer = 1; const t = d.f.tables[0]; d.f.book(t, t.actYou({ type: turnOf(d).canCheck ? 'check' : 'call' })) }, news = async (d) => { d.f.untilTurn(); d.f.pushTimer = null; d.f.push(); await d.drawn(); await ready(d) }

ui('two windows press in the same moment: "It is not your turn" never stands beside the next turn', { scene: 'your-turn', allow: FAILED_REQUEST }, async (d) => {
  other(d); await d.page.click('.move.call'); await d.says('#move-problem', 'It is not your turn.'); await news(d); assert.equal(await red(d), false, 'the refusal belongs to the turn before'); assert.match(await seen(d), TURN)
  // the refusal is slow: when it comes, the next turn is there already
  let send = null; await d.page.route('**' + ACT.slice(5), async (r) => { const response = await r.fetch(); await new Promise((ok) => { send = ok }); await r.fulfill({ response }) })
  other(d); await d.page.click('.move.call'); while (!send) await d.page.waitForTimeout(20); d.f.untilTurn(); d.f.pushTimer = null; d.f.push(); await d.drawn(); send(); await ready(d); assert.equal(await red(d), false, 'the refusal comes too late'); assert.match(await seen(d), TURN)
  await d.page.unroute('**' + ACT.slice(5)); await d.page.click('.move.call'); await shut(d); assert.equal(asked(d).length, 3)
})

ui('another window pauses in the same moment: the bar says "Paused", and nothing of it stands beside "Your turn" when it goes on', { scene: 'your-turn', allow: FAILED_REQUEST }, async (d) => {
  for (const button of ['.move.call', '.move-head button']) {
    await ready(d); clearTimeout(d.f.pushTimer); d.f.pushTimer = 1; d.f.pause(); const refused = d.page.waitForResponse((r) => r.status() === 409); await d.page.click(button); await refused; await d.page.waitForFunction((b) => !document.querySelector(b).hasAttribute('aria-busy'), button); assert.equal(await red(d), false, button)
    d.f.pushTimer = null; d.f.push(); await d.says('.move-head [role=status]', /^Paused\s+Press Resume to go on\.$/); await d.page.click('#do-resume'); await ready(d); assert.equal(await red(d), false, button); assert.match(await seen(d), TURN)
  }
  // but what is said about the amount is still true after a pause
  await d.page.fill('#move-amount', await d.$('move-amount').getAttribute('max')); await d.says('#move-problem', /^That would be all your chips\./); await d.page.click('#do-pause'); await d.says('.move-head [role=status]', /^Paused/); await d.page.click('#do-resume'); await ready(d); assert.equal(await red(d), true, 'why "Raise" is grey')
})

ui('a sentence about the turn before does not hide the pot and the amount to call of the next one', { scene: 'your-turn', allow: FAILED_REQUEST }, async (d) => {
  // the limits of an amount belong to one turn
  await d.page.fill('#move-amount', '0.1'); await d.page.press('#move-amount', 'Enter'); await d.says('#move-problem', /^Please enter an amount from /); other(d); await news(d); assert.equal(await red(d), false, 'the old limits'); assert.match(await seen(d), TURN); assert.equal(await d.$('move-amount').getAttribute('aria-invalid'), null)
  // why a press did not count: time to read it, then the usual words come back by themselves
  other(d); d.f.untilTurn(); await d.page.click('.move.call'); await d.says('#move-problem', 'The table has moved on. Look at it again, then choose.'); d.f.pushTimer = null; d.f.push(); await d.drawn(); assert.equal(await red(d), true, 'time to read it'); const from = Date.now()
  await d.page.waitForFunction(() => document.querySelector('#move-problem').hidden); assert.ok(Date.now() - from > 1500, 'it was gone after ' + (Date.now() - from) + ' ms'); assert.match(await seen(d), TURN); assert.match(await can(d), /call/)
  // the same when the reason itself is slow, or no answer comes at all, and the next turn is there before it
  for (const [reason, end] of [['The table has moved on. Look at it again, then choose.', (r, response) => r.fulfill({ response })], [/The app did not answer|connection/i, (r) => r.abort()]]) {
    let send = null; await d.page.route('**' + ACT.slice(5), async (r) => { const response = await r.fetch(); await new Promise((ok) => { send = ok }); await end(r, response) })
    other(d); d.f.untilTurn(); await d.page.click('.move.call'); while (!send) await d.page.waitForTimeout(20); d.f.pushTimer = null; d.f.push(); await d.drawn(); assert.equal(await red(d), false); send(); await d.says('#move-problem', reason); const from = Date.now()
    await d.page.waitForFunction(() => document.querySelector('#move-problem').hidden, null, { timeout: 15000 }); assert.ok(Date.now() - from > 1500, 'it was gone after ' + (Date.now() - from) + ' ms'); assert.match(await seen(d), TURN); await d.page.unroute('**' + ACT.slice(5)); await ready(d)
  }
})

ui('an answer that does not come: the page says so, and nothing is sent twice', { scene: 'your-turn', allow: FAILED_REQUEST }, async (d) => {
  await d.page.route('**' + ACT.slice(5), (r) => r.abort()); await d.page.click('.move.call'); await d.says('#move-problem', /The app did not answer|connection/i); await ready(d); assert.equal(asked(d).length, 0); await d.page.unroute('**' + ACT.slice(5)); await d.page.click('.move.call'); await shut(d); assert.equal(asked(d).length, 1)
})

// ---- the keys

ui('keys: F folds, C checks or calls, R goes to the amount, Enter there raises', { scene: 'your-turn' }, async (d) => {
  await ready(d); let t = turnOf(d); await d.page.keyboard.press('f'); await shut(d); await d.drawn(); assert.deepEqual(asked(d), [{ ...HAND(t), type: 'fold', amount: 0 }])
  t = await next(d, (x) => !x.canCheck && x.canRaise); await d.page.keyboard.press('C'); await shut(d); await d.drawn(); assert.deepEqual(asked(d).at(-1), { ...HAND(t), type: 'call', amount: 0 })
  t = await next(d, (x) => x.canCheck); let n = asked(d).length; await d.page.keyboard.press('f'); await d.page.waitForTimeout(100); assert.equal(asked(d).length, n, 'nothing is folded while checking is free'); await d.page.keyboard.press('c'); await shut(d); await d.drawn(); assert.deepEqual(asked(d).at(-1), { ...HAND(t), type: 'check', amount: 0 })
  t = await next(d, (x) => x.sizes.length > 2); await d.page.keyboard.press('r'); assert.equal(await focus(d), 'move-amount'); assert.equal(await d.page.evaluate(() => getSelection().toString() || document.activeElement.value), one(usual(t).to, big(d)), 'the number is selected, so that typing replaces it')
  const more = t.minRaiseTo + big(d); await d.page.keyboard.type(one(more, big(d))); await d.page.keyboard.press('Enter'); await shut(d); await d.drawn(); assert.deepEqual(asked(d).at(-1), { ...HAND(t), type: 'raise', amount: Math.round(Number(one(more, big(d))) * big(d)) })
  // letters in a field are letters; Esc leaves the field first and stops only then
  t = await next(d, (x) => x.canRaise && x.minRaiseTo < x.maxRaiseTo); n = asked(d).length; await d.page.keyboard.press('r'); await d.page.keyboard.type('fcr'); await d.page.waitForTimeout(100); assert.equal(asked(d).length, n); await d.page.keyboard.press('Escape'); assert.equal(await focus(d), ''); assert.equal(d.posts().includes('/api/session/emergency'), false)
  // with Ctrl, Alt or the Windows key they belong to the browser, a key that stays pressed counts once, and in a question or on another page nothing is played
  for (const key of ['Control+f', 'Alt+c', 'Meta+r', 'Control+Shift+c']) await d.page.keyboard.press(key).catch(() => {}); await d.page.click('#leave-ask'); await d.page.keyboard.press('c'); await d.page.click('#leave-no'); await d.tab('help'); await d.page.keyboard.press('c'); await d.page.keyboard.press('f'); await d.tab('play'); await d.page.waitForTimeout(100); assert.equal(asked(d).length, n)
  await d.page.keyboard.down('c'); for (let i = 0; i < 5; i++) await d.page.keyboard.down('c'); await d.page.keyboard.up('c'); await shut(d); await d.drawn(); assert.equal(asked(d).length, n + 1)
  t = await next(d); await d.page.keyboard.press('Escape'); await d.says('#s-play dd', 'Emergency stop'); await d.page.keyboard.press('c'); await d.page.waitForTimeout(100); assert.equal(asked(d).length, n + 1)
})

ui('a press in the moment in which a turn appears was meant for what was there before: it does nothing', { scene: 'your-turn' }, async (d) => {
  // the clock of the page stands still, so that "in the same moment" is exact
  await d.context.clock.install(); await d.page.reload(); await ready(d); await d.context.clock.pauseAt(Date.now() + 5000)
  for (const wanted of [(t) => t.canCheck, (t) => !t.canCheck && t.canRaise]) {      // canRaise: the key never calls all-in at once
    const old = turnOf(d), mark = 'turn ' + asked(d).length; d.f.untilTurn((t) => wanted(t) && (!old || t.revision !== old.revision)); d.f.patch = (x) => ({ ...x, session: { ...x.session, text: mark } }); d.f.push()
    // the page draws only while its clock runs: small steps until the words at the top tell that the new turn is there
    for (const end = Date.now() + 20000; await d.text('#s-play dd span') !== mark;) { assert.ok(Date.now() < end, 'the new turn is not drawn'); await d.page.waitForTimeout(20); await d.context.clock.runFor(20) } await d.context.clock.runFor(60)
    const n = asked(d).length; assert.match(await d.text('.move-head [role=status]'), /^Your turn /, 'the page says at once that it is your turn'); assert.equal(await can(d), '', 'the buttons follow a little later')
    for (const key of ['c', 'f', 'r']) await d.page.keyboard.press(key); await d.page.click('.move.call', { force: true }); await d.context.clock.runFor(100); assert.equal(asked(d).length, n); assert.notEqual(await focus(d), 'move-amount')
    await d.context.clock.runFor(200); assert.match(await can(d), /call/); const t = turnOf(d); await d.page.keyboard.press('c'); await d.context.clock.runFor(100); assert.equal(asked(d).length, n + 1); assert.deepEqual(asked(d).at(-1), { ...HAND(t), type: t.canCheck ? 'check' : 'call', amount: 0 }); await d.context.clock.runFor(500)
  }
})

ui('no key goes all-in by itself', { scene: 'your-call-all-in' }, async (d) => {
  // a call for all chips: C only goes to the button, and Enter there is the second press
  await ready(d); let t = turnOf(d); await d.page.keyboard.press('c'); await d.says('#move-problem', 'This call takes all your chips. Press Enter if you want it.'); assert.match(await focus(d), /\bcall\b/); await d.page.keyboard.down('c'); await d.page.keyboard.up('c'); await d.page.waitForTimeout(100); assert.deepEqual(asked(d), []); await d.page.keyboard.press('Enter'); await shut(d); assert.deepEqual(asked(d), [{ ...HAND(t), type: 'call', amount: 0 }])
  // the largest amount in the field: Raise is blocked, Enter goes to the button "All-in", also when the key stays pressed
  await d.scene('your-turn'); await ready(d); t = turnOf(d); await d.page.keyboard.press('r'); await d.page.keyboard.type(one(t.maxRaiseTo, big(d))); await d.says('#move-problem', 'That would be all your chips. Use the button "All-in" for it.'); assert.equal(await can(d), 'fold call all-in')
  await d.page.keyboard.down('Enter'); for (let i = 0; i < 6; i++) await d.page.keyboard.down('Enter'); await d.page.keyboard.up('Enter'); assert.match(await focus(d), /all-in/); await d.page.waitForTimeout(150); assert.equal(asked(d).length, 1); await d.page.keyboard.press('Enter'); await shut(d); assert.deepEqual(asked(d).slice(1), [{ ...HAND(t), type: 'raise', amount: t.maxRaiseTo }])
  // the button stands apart from the others
  await d.scene('your-turn'); await ready(d); const gap = await d.page.evaluate(() => { const r = (n) => document.querySelector('.move.' + n).getBoundingClientRect(); return [r('call').left - r('fold').right, r('raise').left - r('call').right, r('all-in').left - r('raise').right] }); assert.ok(gap[2] >= 24 && gap[2] > 2 * Math.max(gap[0], gap[1]), JSON.stringify(gap))
})

// ---- the amount

ui('the amount: sizes, field and slider always show the same, and the button says it', { scene: 'your-turn' }, async (d) => {
  const t = turnOf(d), bb = big(d), low = t.minRaiseTo, high = t.maxRaiseTo, step = S.stepOf(t, bb), all = () => d.page.evaluate(() => { const f = document.getElementById('move-amount'), s = document.getElementById('move-slide'); return { field: f.value, slide: Number(s.value), said: s.getAttribute('aria-valuetext'), raise: document.querySelector('.move.raise .say').textContent.replace(/\u00a0/g, ' '), size: document.querySelector('.sizes [aria-pressed=true]')?.textContent ?? null } })
  const shows = async (chips, size = null) => assert.deepEqual(await all(), { field: one(chips, bb), slide: chips, said: one(chips, bb) + ' big blinds', raise: 'Raise to ' + one(chips, bb) + ' BB', size })
  await shows(usual(t).to, onButton(usual(t))); for (const x of t.sizes.slice(0, -1)) { await d.page.locator('.sizes button', { hasText: onButton(x) }).click(); await shows(x.to, onButton(x)) }
  // the slider with the keys: one step, ten steps, to the ends; the last step is all-in, and that has a button of its own
  await d.page.focus('#move-slide'); const from = t.sizes.at(-2).to; await d.page.keyboard.press('ArrowRight'); await shows(S.snap(from + step, t, bb)); await d.page.keyboard.press('ArrowLeft'); await d.page.keyboard.press('PageDown'); await shows(Math.max(low, S.snap(S.snap(from, t, bb) - 10 * step, t, bb)), (t.sizes.find((x) => x.to === Math.max(low, S.snap(S.snap(from, t, bb) - 10 * step, t, bb))) || { label: null }).label)
  await d.page.keyboard.press('Home'); assert.equal((await all()).slide, low); await d.page.keyboard.press('ArrowDown'); assert.equal((await all()).slide, low, 'never below the least'); await d.page.keyboard.press('End'); assert.deepEqual([(await all()).slide, (await all()).raise, await can(d)], [high, 'Raise', 'fold call all-in']); await d.page.keyboard.press('ArrowUp'); assert.equal((await all()).slide, high)
  await d.page.keyboard.press('ArrowLeft'); assert.equal(await d.$('move-problem').isVisible(), false); assert.match(await can(d), /raise/)
  // the mouse on the slider gives round numbers
  const box = await d.$('move-slide').boundingBox(); await d.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); const middle = (await all()).slide; assert.equal(middle % step, 0); assert.ok(Math.abs(middle - (low + high) / 2) < (high - low) * 0.06, String(middle)); assert.equal((await all()).field, one(middle, bb))
  // typing: what stands there is what counts; the field is put in order when it is left
  await d.page.fill('#move-amount', String(low / bb + 1.23)); assert.equal((await all()).field, String(low / bb + 1.23)); await d.page.keyboard.press('Tab'); assert.equal((await all()).field, one(Math.round(low + 1.23 * bb), bb))
  for (const wrong of [one(low - 0.2 * bb, bb), one(high + bb, bb), '', '0', '-3']) {
    await d.page.fill('#move-amount', wrong); assert.equal(await can(d), 'fold call all-in', JSON.stringify(wrong)); assert.equal((await all()).raise, 'Raise'); await d.page.press('#move-amount', 'Enter'); assert.equal(await d.text('#move-problem'), 'Please enter an amount from ' + one(low, bb) + ' to ' + one(high, bb) + ' BB.'); assert.equal(await d.$('move-amount').getAttribute('aria-invalid'), 'true'); assert.equal(await focus(d), 'move-amount')
  }
  await d.page.focus('#move-amount'); await d.page.keyboard.press('ControlOrMeta+a'); await d.page.keyboard.type('2-3'); assert.equal(await can(d), 'fold call all-in'); await d.page.keyboard.press('Enter'); assert.equal(await d.$('move-problem').isVisible(), true); assert.deepEqual(asked(d), [])
  // a new state of the same turn leaves the typing alone; Enter on the slider raises as well
  await d.page.fill('#move-amount', one(low + bb, bb)); d.f.hands.length = 0; for (let i = 0; i < 3; i++) { d.f.sample(); d.f.changed(); d.f.push(); await d.drawn() } assert.equal((await all()).field, one(low + bb, bb)); assert.equal(await focus(d), 'move-amount'); await d.page.focus('#move-slide'); await d.page.keyboard.press('Enter'); await shut(d); assert.equal(asked(d).at(-1).type, 'raise'); assert.equal(asked(d).at(-1).amount, S.chipsOf(one(low + bb, bb), t, bb))
})

test('the sizes of the stand-in are those of the real table, in every kind of game', () => {
  let seed = 5; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647, met = new Set()
  for (let i = 0; i < 300; i++) {
    const config = app.validateConfig({ tables: 1, seats: 2 + i % 7, you: true, stackBB: [10, 25, 60, 200][i % 4], ...(i % 3 ? {} : { mode: 'cash', straddle: i % 2 === 0 }), ...(i % 3 === 1 ? { mode: 'tournament', blinds: 'own', levels: [{ sb: 63, bb: 127, ante: 13, hands: 200 }] } : {}) }), g = new GameTable({ id: 1, seed: i + 1, build: 'x', config }); g.deal()
    while (g.playing) {
      const l = g.t.legal(), x = r(); if (g.yours) { const { sizes } = g.turn(); assert.deepEqual(SimTable.prototype.sizes.call({ t: g.t }, l), sizes); for (const y of sizes) met.add(y.percent ?? y.label.replace(/^[\d.]+/, '')) }
      const least = Math.min(l.minRaiseTo, l.maxRaiseTo); g.t.execute(g.t.request(...(l.canRaise && x < 0.15 ? ['raise', Math.min(l.maxRaiseTo, least + Math.round(r() * g.t.pot()))] : [l.canCheck ? 'check' : x < 0.25 ? 'fold' : 'call', 0]), 0), 0)
    }
  }
  assert.deepEqual([20, 25, 33, 50, 66, 75, 100, 125, 150, 200, ' BB', ' times the bet', 'all-in'].filter((x) => !met.has(x)), [], 'all of them were met')
})

ui('after the flop: ten parts of the pot, short on the button, in full words for the mouse and for screen readers', { scene: 'your-check', config: { stackBB: 100 } }, async (d) => {
  const WORDS = { 20: '20% of the pot', 25: 'a quarter of the pot', 33: 'a third of the pot', 50: 'half the pot', 66: 'two thirds of the pot', 75: 'three quarters of the pot', 100: 'the pot', 125: '125% of the pot', 150: 'one and a half times the pot', 200: 'twice the pot' }
  const shown = () => d.page.evaluate(() => [...document.querySelectorAll('.sizes button')].map((b) => [b.innerText, b.getAttribute('aria-label').replace(/\u00a0/g, ' '), b.title === b.getAttribute('aria-label')])), all = (t) => t.sizes.length === 11
  let t = await next(d, (x) => all(x) && x.canCheck); const bb = big(d); assert.deepEqual(await shown(), Object.keys(WORDS).map((p, i) => [p + '%', p + '%: bet ' + one(t.sizes[i].to, bb) + ' BB, ' + WORDS[p], true]))
  assert.equal(await d.text('.sizes .of'), 'Part of the pot'); assert.equal(await d.page.locator('.sizes').getAttribute('aria-label'), 'Bet'); await d.clean('ten sizes for a bet')
  for (const [i, x] of t.sizes.slice(0, -1).entries()) { await d.page.locator('.sizes button').nth(i).click(); assert.equal(await word(d, 'raise'), 'Bet ' + one(x.to, bb) + ' BB'); assert.equal(await d.page.locator('.sizes button[aria-pressed=true]').innerText(), x.percent + '%') }
  t = await next(d, (x) => all(x) && !x.canCheck && x.currentBet > 0); assert.deepEqual((await shown()).map((x) => x[1]), Object.keys(WORDS).map((p, i) => p + '%: raise to ' + one(t.sizes[i].to, bb) + ' BB, the call plus ' + WORDS[p])); assert.equal(await d.page.locator('.sizes').getAttribute('aria-label'), 'Raise to'); await d.clean('ten sizes for a raise')
  // the smallest window, large letters on a small screen: table, buttons, sizes and field stand in it together, and every button can be hit
  for (const [width, height] of [[640, 360], [761, 420], [900, 621], [1101, 768]]) {
    await d.page.setViewportSize({ width, height }); await d.drawn(); await d.clean('ten sizes in ' + width + ' x ' + height); await d.page.locator('.detail-left').evaluate((e) => e.scrollIntoView({ block: 'end' }))
    const got = await d.page.evaluate(() => { const box = (e) => e.getBoundingClientRect(), all = [...document.querySelectorAll('.seat-bar button, .seat-bar input')].map(box), sizes = [...document.querySelectorAll('.sizes button')].map(box); return { inside: all.every((b) => b.top >= 0 && b.bottom <= innerHeight + 1 && b.left >= 0 && b.right <= innerWidth), row: new Set(sizes.map((b) => Math.round(b.top))).size, least: [Math.min(...sizes.map((b) => b.width)), Math.min(...sizes.map((b) => b.height))], wide: Math.max(...sizes.map((b) => b.width)) - Math.min(...sizes.map((b) => b.width)) } })
    assert.ok(got.inside && got.row === 1 && got.least[0] >= 32 && got.least[1] >= 24 && got.wide < 1.5, width + ' x ' + height + ': ' + JSON.stringify(got))
  }
  // before the flop there are few sizes with words of their own; an old or damaged answer without a percent still shows its words
  await d.page.setViewportSize({ width: 1366, height: 768 }); t = await next(d, (x, y) => y.t.street === 'preflop' && x.sizes.length > 3 && x.currentBet > 2 * y.t.blinds.bb); assert.deepEqual(await d.page.locator('.sizes button').allInnerTexts(), ['2.5 times the bet', '3 times the bet', '4 times the bet']); assert.equal(await d.page.locator('.sizes .of').isVisible(), false); assert.equal(await d.page.locator('.sizes button').first().getAttribute('aria-label'), null)
  for (const [percent, name] of [[undefined, 'half the pot'], ['x', 'half the pot'], [null, 'half the pot'], [50, '50%']]) { d.f.patch = (s) => { const x = s.tables[0].turn; if (x) { x.revision = 1000 + d.f.rev; x.sizes = [{ label: 'half the pot', to: x.minRaiseTo + 7, percent }, null, 5, x.sizes.at(-1)] } return s }; d.f.changed(); d.f.push(); await d.drawn(); assert.deepEqual(await d.page.locator('.sizes button').allInnerTexts(), [name]) }
})

ui('an amount with a comma: 7,5 is never 75, but 1,200 are thousands where so much is possible', { scene: 'your-turn', config: { stackBB: 100 } }, async (d) => {
  let t = await next(d, (x) => x.minRaiseTo < 5 * big(d) && x.maxRaiseTo > 80 * big(d)); await d.page.keyboard.press('r'); await d.page.keyboard.type('7,5', { delay: 30 }); assert.equal(await d.page.inputValue('#move-amount'), '7.5'); assert.match(await word(d, 'raise'), / 7\.5 BB$/)
  await d.page.keyboard.press('Enter'); await shut(d); assert.deepEqual(asked(d).at(-1), { ...HAND(t), type: 'raise', amount: 7.5 * big(d) })
  await d.scene('your-turn', { stackBB: 5000 }); t = await next(d, (x) => x.maxRaiseTo > 2000 * big(d)); await d.page.keyboard.press('r'); await d.page.keyboard.type('1,200', { delay: 30 }); assert.equal(await d.page.inputValue('#move-amount'), '1200'); assert.match(await word(d, 'raise'), / 1,200 BB$/)
})

ui('amounts that are no round number of big blinds: exactly the limits of the app are sent', { scene: 'your-turn', config: { mode: 'tournament', blinds: 'own', levels: [{ sb: 63, bb: 127, ante: 13, hands: 200 }], stackBB: 24 } }, async (d) => {
  let t = await next(d, (x) => x.canRaise && x.minRaiseTo % 127 && x.sizes.length > 1); const bb = big(d); assert.equal(bb, 127); await d.page.fill('#move-amount', one(t.minRaiseTo, bb)); await d.page.press('#move-amount', 'Enter'); await shut(d); await d.drawn(); assert.deepEqual(asked(d).at(-1), { ...HAND(t), type: 'raise', amount: t.minRaiseTo })
  t = await next(d, (x) => x.canRaise && x.sizes.length > 1); await d.page.fill('#move-amount', one(t.maxRaiseTo, bb)); await d.says('#move-problem', 'That would be all your chips.'); await d.page.click('.move.all-in'); await shut(d); await d.drawn(); assert.deepEqual(asked(d).at(-1), { ...HAND(t), type: 'raise', amount: t.maxRaiseTo }); assert.equal(d.faults.length, 0)
})

// ---- help and the look back

const LOOK = 'section[aria-label="Your decisions"]', HELP = 'section[aria-label="What the solver would do"]'
/** Folding, checking or calling, then the bets by their size. */
const bySize = (choices) => [...choices].sort((a, b) => (a.type === 'raise') - (b.type === 'raise') || (b.type === 'fold') - (a.type === 'fold') || a.amount - b.amount)
const facts = (d, box) => d.page.evaluate((box) => Object.fromEntries([...document.querySelectorAll(box + ' .facts > div')].filter((x) => x.checkVisibility()).map((x) => [x.querySelector('dt').textContent, x.querySelector('dd').innerText.replace(/\u00a0/g, ' ')])), box)
/** What is held against a decision: not what can be chance, and not what the solver often does itself. */
const counts = (x) => (x.loss <= 2 * x.noise || x.choices.find((c) => c.yours).share >= 25 ? 0 : x.loss)

ui('"What would the solver do?": asked once, thinking, the answer with estimates and shares', { scene: 'your-turn', setup: (f) => { f.adviceMs = 400 } }, async (d) => {
  const t = turnOf(d), bb = big(d), help = 'section[aria-label="What the solver would do"]'; assert.equal(await d.page.locator(help).isVisible(), false); await d.page.locator('.move-head button').dblclick(); await d.says(help, 'What would the solver do? The solver is thinking. It estimates what each choice is worth.'); assert.equal(await d.page.locator('.move-head button').isEnabled(), false); assert.match(await can(d), /call/, 'the user may act without waiting for it')
  await d.says(help, 'It takes this most often here. It sees only what you see, and its numbers are estimates.'); assert.deepEqual(asked(d, HINT), [HAND(t)]); const { hint } = turnOf(d), best = [...hint.choices].sort((a, b) => b.share - a.share)[0]; assert.deepEqual([hint.type, hint.amount], [best.type, best.amount])
  // more than eight choices: the eight that matter, the one that is taken most often first; the others on request
  const more = d.page.locator(help + ' .rest'); assert.equal(await more.isVisible(), hint.choices.length > 8); if (hint.choices.length > 8) { assert.equal(await d.page.locator(help + ' .choices li').count(), 8); assert.match(await d.page.locator(help + ' .choices li').first().getAttribute('aria-label'), /taken most often$/); await d.clean('the hint with the most important choices'); await more.click() }
  assert.match(await d.text(help + ' h2'), { fold: /^The solver would fold$/, call: /^The solver would call$/, raise: /^The solver would (raise to [\d.]+ BB|go all-in)$/ }[hint.type]); const rows = await d.page.evaluate((x) => [...document.querySelectorAll(x + ' .choices li')].map((l) => ({ name: l.querySelector('.name').textContent.replace(/\u00a0/g, ' '), value: l.querySelector('.value').textContent, share: [...l.querySelectorAll('.share')].map((x) => x.textContent), chosen: l.hasAttribute('data-chosen'), said: l.getAttribute('aria-label') })), help)
  assert.equal(rows.length, hint.choices.length); bySize(hint.choices).forEach((c, i) => { const x = Math.abs(c.ev).toFixed(2); assert.equal(rows[i].value, x === '0.00' ? x : (c.ev > 0 ? '+' : '−') + x); assert.equal(rows[i].chosen, c === best); [c.share, c.learned].forEach((x, k) => assert.match(rows[i].share[k], x ? /^\d+%$/ : /^never$/)); if (c === best) assert.match(rows[i].said, /taken most often$/) })
  assert.ok(hint.learned); assert.match((await facts(d, help))['Based on'], /^[\d,]+ calculated hands, each played to its end$|^the river between two players|^every hand that the opponent/)
  await d.says(help, 'The solver mixes its play so that it cannot be read, and it also follows what it has learned.'); assert.equal(await d.page.locator('.move-head button').isEnabled(), false, 'the answer is there already'); await d.clean('the hint')
  // with the next turn the old answer goes away
  await d.page.click('.move.call'); await next(d); assert.equal(await d.page.locator(help).isVisible(), false); assert.equal(await d.page.locator('.move-head button').isEnabled(), true)
})

ui('help and look back where the solver has learned nothing: it mixes, but it does not follow what it has learned', { scene: 'your-hand-over' }, async (d) => {
  const NEW = 'The solver mixes its play so that it cannot be read. So it does not always take the best estimate.', OLD = 'and it also follows what it has learned', mixed = [{ type: 'fold', amount: 0, ev: 0, share: 13 }, { type: 'call', amount: 0, ev: 0.2, share: 87 }], look = 'section[aria-label="Your decisions"]', help = 'section[aria-label="What the solver would do"]'
  for (const learned of [true, false]) {
    d.f.patch = (s) => { s.tables[0].review = [{ street: 'preflop', type: 'call', amount: 0, best: { type: 'call', amount: 0 }, loss: 0, evUnit: 'bb', learned, choices: mixed.map((c, i) => i ? { ...c, yours: true } : c) }]; return s }; d.f.push(); await d.page.reload(); await d.drawn()
    await d.page.click(look + ' .seen summary'); await d.says(look, learned ? OLD : NEW); assert.equal((await d.text(look)).includes(OLD), learned)
  }
  d.f.patch = null; await d.scene('your-turn'); await d.drawn()
  for (const learned of [true, false]) {
    d.f.patch = (s) => { const { turn } = s.tables[0]; if (turn) turn.hint = { state: 'ready', text: '', type: 'call', amount: 0, evUnit: 'bb', learned, choices: mixed }; return s }; d.f.push(); await d.page.reload(); await d.drawn()
    await d.says(help, learned ? OLD : NEW); assert.equal((await d.text(help)).includes(OLD), learned)
  }
})

ui('help that is refused, fails or comes too late', { scene: 'your-turn', allow: FAILED_REQUEST }, async (d) => {
  const ask = d.page.locator('.move-head button'), help = d.page.locator('section[aria-label="What the solver would do"]')
  d.f.refuse[HINT] = 'It is not your turn.'; await ask.click(); await d.says('#move-problem', 'It is not your turn.'); await ready(d); assert.equal(await ask.isEnabled(), true); delete d.f.refuse[HINT]
  d.f.adviceFails = true; await ask.click(); await d.says('section[aria-label="What the solver would do"]', 'The solver could not answer. Please try again.'); assert.equal(await ask.isEnabled(), true, 'it can be asked again'); d.f.adviceFails = false; await ask.click(); await d.says('section[aria-label="What the solver would do"]', 'It takes this most often here.')
  // the user acts first: what comes later belongs to a hand that has moved on
  await d.page.click('.move.call'); await next(d); d.f.adviceMs = 700; await ask.click(); await d.says('section[aria-label="What the solver would do"]', 'The solver is thinking.'); await d.page.click('.move.call'); await next(d); await d.page.waitForTimeout(900); await d.drawn(); assert.equal(await help.isVisible(), false); assert.equal(await d.$('move-problem').isVisible(), false); assert.match(await can(d), /call/)
})

ui('after the hand: what you did, what the solver would have preferred, and how much that was, without blame', { scene: 'your-hand-over' }, async (d) => {
  const look = 'section[aria-label="Your decisions"]', view = () => d.f.state().tables[0], t = view(), lost = t.review.reduce((s, x) => s + counts(x), 0); assert.ok(lost > 0.005); await d.says(look, 'Your decisions in hand ' + t.hand); await d.says('.move-head', /^The hand is over /); assert.equal(await can(d), '')
  await d.says(look, 'Estimated loss in this hand: ' + lost.toFixed(2)); await d.says(look, 'All of this is an estimate. The solver knew only what you knew, not the cards of the others.')
  const rows = await d.page.evaluate((x) => [...document.querySelectorAll(x + ' .seen summary')].map((s) => s.textContent.replace(/[\u00a0\s]+/g, ' ').trim()), look); assert.equal(rows.length, t.review.length)
  t.review.forEach((x, i) => { assert.match(rows[i], /^(Before the flop|On the flop|On the turn|On the river): you (fold|check|call|bet [\d.]+ BB|raise to [\d.]+ BB|go all-in)\. /); assert.match(rows[i], x.loss < 0.005 ? /The solver saw nothing better\.$/ : counts(x) ? /To (fold|check|call|bet [\d.]+ BB|raise to [\d.]+ BB|go all-in) looked better to the solver\. Estimated loss: \d+\.\d\d BB(\.|, probably not by chance\.)$/ : /[Tt]o (fold|check|call|bet [\d.]+ BB|raise to [\d.]+ BB|go all-in) looked \d+\.\d\d BB better(, but such a difference can be chance\.( The solver (takes your choice most often|often takes your choice too)\.)?|\. But the solver (takes your choice most often|often takes your choice too)\.)$/); assert.doesNotMatch(rows[i], /mistake|wrong|bad|error/i) })
  // the values behind each decision, with the keyboard too
  assert.equal(await d.page.locator(look + ' .choices:visible').count(), 0); await d.page.focus(look + ' .seen summary'); await d.page.keyboard.press('Enter'); assert.equal(await d.page.locator(look + ' .choices:visible').count(), 1); assert.equal(await d.page.locator(look + ' .choices:visible li').count(), Math.min(8, t.review[0].choices.length)); assert.match(await d.page.locator(look + ' .choices:visible li[data-chosen]').first().getAttribute('aria-label'), /your choice$/); await d.clean('the look back')
  // the cards of everybody who showed them are open now, and the review stays while the next hand is dealt and played
  await next(d); assert.equal(view().review, null); await d.says(look, 'Your decisions in hand ' + t.hand); assert.equal(await d.page.locator(look + ' .choices:visible').count(), 1, 'what was opened stays open')
  await d.page.getByRole('button', { name: 'Look at this hand again' }).click(); await d.page.waitForFunction(() => document.querySelector('#p-history').checkVisibility() && document.querySelector('.player')?.checkVisibility()); await d.says('.player-head', 'Table 1, hand ' + t.hand); assert.deepEqual(d.f.requests.filter((r) => r.name === 'GET /api/replay').at(-1).query, { session: d.f.id, table: '1', hand: String(t.hand) })
  await d.tab('play'); d.f.untilOver((x) => x.handNo > t.hand); d.f.push(); await d.says(look, 'Your decisions in hand ' + view().hand)
})

ui('the look back when the solver is late, answers only a part, or there was nothing to decide', { scene: 'your-hand-over' }, async (d) => {
  const look = 'section[aria-label="Your decisions"]', shown = () => d.page.locator(look).isVisible(), all = d.f.state().tables[0].review, change = async (review) => { d.f.patch = (s) => { s.tables[0].review = review; return s }; d.f.push(); await d.drawn() }
  await d.page.reload(); d.f.patch = (s) => { s.tables[0].review = null; return s }; await d.page.reload(); await d.drawn(); await d.says(look, 'The solver is looking at them.'); assert.equal(await d.page.locator(look + ' button:visible').count(), 0)
  await change(all.slice(1)); await d.says(look, 'The solver did not answer in time for 1 of ' + all.length + '.'); assert.equal(await d.page.locator(look + ' .seen > li').count(), all.length - 1); await change([]); await d.says(look, 'The solver did not answer in time for ' + all.length + ' of ' + all.length + '.'); assert.doesNotMatch(await d.text(look), /nothing better|Estimated loss/); await change(all.map((x) => ({ ...x, loss: 0 }))); await d.says(look, 'The solver saw nothing better.')
  // prizes are told in percent
  await change(all.map((x) => ({ ...x, loss: 0.5, evUnit: 'prize', noise: 0, choices: x.choices.map((c) => ({ ...c, share: c.yours ? 0 : 50 })) }))); await d.says(look, 'Estimated loss in this hand: ' + (all.length * 0.5).toFixed(2) + '% of the prizes.'); await d.says(look, 'Estimated loss: 0.50% of the prizes.')
  // a hand without a decision of the user has no look back, and a new game forgets the old one
  d.f.patch = null; await d.scene('your-wait'); await d.drawn(); d.f.patch = (s) => { const t = s.tables[0]; t.review = null; t.actions = t.actions.filter((a) => a.seat !== 0); t.result = { text: 'BTN wins 2.0 BB', showdown: false, winners: [] }; return s }; d.f.push(); await d.drawn(); assert.equal(await shown(), false)
})

ui('the look back with solver 5.41: only what is clear counts as a loss, and how it was calculated', { scene: 'your-hand-over' }, async (d) => {
  const t = d.f.state().tables[0], c = (type, amount, ev, share, more) => ({ type, amount, ev, share, learned: share, se: 0.2, ...more })
  const note = (loss, noise, share, more = {}) => ({ street: 'flop', type: 'call', amount: 0, best: { type: 'fold', amount: 0 }, loss, noise, evUnit: 'bb', learned: true, mode: '5.41', samples: 2048, method: 'played', gap: 0, adapted: [], choices: [c('fold', 0, 0, 100 - share), c('call', 0, -loss, share, { yours: true })], ...more })
  const change = async (review) => { d.f.patch = (s) => { s.tables[0].review = review; return s }; d.f.push(); await d.page.reload(); await d.drawn() }, rows = () => d.page.evaluate((x) => [...document.querySelectorAll(x + ' .seen summary')].map((s) => s.textContent.replace(/[\u00a0\s]+/g, ' ').trim()), LOOK)
  await change([note(0.9, 0.5, 0), note(1.2, 0.1, 30), note(1.4, 0.5, 0), note(3, 0.5, 24)]); await d.says(LOOK, 'Estimated loss in this hand: 4.40 BB.')
  assert.deepEqual(await rows(), ['On the flop: you call. To fold looked 0.90 BB better, but such a difference can be chance.', 'On the flop: you call. By the estimate alone, to fold looked 1.20 BB better. But the solver often takes your choice too.', 'On the flop: you call. To fold looked better to the solver. Estimated loss: 1.40 BB, probably not by chance.', 'On the flop: you call. To fold looked better to the solver. Estimated loss: 3.00 BB.'])
  await change([note(0.9, 0.5, 0), note(1.2, 0.1, 30)]); await d.says(LOOK, 'The solver saw nothing that is clearly better.'); assert.doesNotMatch(await d.text(LOOK), /Estimated loss/); await change([note(0, 0.5, 100)]); await d.says(LOOK, 'The solver saw nothing better.')
  // an all-in is called all-in, whoever would go all-in and in every line
  const all = { type: 'raise', amount: 2500, allIn: true }, line = () => d.page.locator(LOOK + ' .choices li').evaluateAll((l) => l.map((x) => x.querySelector('.name').textContent.replace(/\u00a0/g, ' ')))
  await change([{ ...note(3, 0.5, 0), best: all, choices: [c('fold', 0, 0, 0), c('call', 0, -1, 0, { yours: true }), c('raise', 2500, 2, 100, { allIn: true })] }, { ...note(3, 0.5, 0), ...all, choices: [c('fold', 0, 0, 100), c('raise', 2500, -3, 0, { allIn: true, yours: true })] }])
  assert.deepEqual(await rows(), ['On the flop: you call. To go all-in looked better to the solver. Estimated loss: 3.00 BB.', 'On the flop: you go all-in. To fold looked better to the solver. Estimated loss: 3.00 BB.']); assert.deepEqual(await line(), ['Fold', 'Call', 'All-in 25.0', 'Fold', 'All-in 25.0'])
  // how it was calculated, with the names of the players in that hand; they stay when the next hand is dealt
  const names = t.seats.map((x) => x.position), many = Array.from({ length: 20 }, (_, i) => c('raise', 300 + 50 * i, -1 - i / 10, 0)); await change([note(3, 0.5, 0, { adapted: [2, 5], risk: 1.2, choices: [...note(3, 0.5, 0).choices, ...many] }), note(1, 0.1, 0, { mode: '5.40', noise: undefined, method: undefined, adapted: undefined })])
  const open = d.page.locator(LOOK + ' .seen summary'); await open.nth(0).click(); const want = { 'Based on': '2,048 calculated hands, each played to its end', Risk: 'a lost chip counts 1.20 times as much as a won one, so the solver is more careful', 'Adjusted to': names[2] + ' and ' + names[5] }; assert.deepEqual(await facts(d, LOOK + ' li:first-child'), want); assert.equal(await d.page.locator(LOOK + ' .choices:visible li').count(), 8); await d.clean('the look back in detail')
  await d.page.locator(LOOK + ' .rest:visible').click(); assert.equal(await d.page.locator(LOOK + ' .choices:visible li').count(), 22); await d.clean('the look back with all choices'); await d.page.locator(LOOK + ' .rest:visible').click()
  d.f.patch = null; await next(d); assert.notDeepEqual(d.f.state().tables[0].seats.map((x) => x.position), names); assert.deepEqual(await facts(d, LOOK + ' li:first-child'), want)
  await open.nth(1).click(); assert.equal((await facts(d, LOOK + ' li:nth-child(2)'))['Calculated by'], 'EightMax 5.40')
})

ui('help with solver 5.41: how it was calculated and to whom it adjusted; an older solver is named', { scene: 'your-turn' }, async (d) => {
  const names = d.f.state().tables[0].seats.map((x) => x.position), choices = [{ type: 'fold', amount: 0, ev: 0, share: 13, learned: 40, se: 0 }, { type: 'call', amount: 0, ev: 0.2, share: 87, learned: 60, se: 0.1 }], hint = async (x) => { d.f.patch = (s) => { const { turn } = s.tables[0]; if (turn) turn.hint = { state: 'ready', text: '', type: 'call', amount: 0, evUnit: 'bb', learned: true, mode: '5.41', samples: 2048, method: 'played', gap: 0, adapted: [], choices, ...x }; return s }; d.f.push(); await d.page.reload(); await d.drawn(); await d.says(HELP, 'It takes this most often here.'); return facts(d, HELP) }
  assert.deepEqual(await hint({}), { 'Based on': '2,048 calculated hands, each played to its end' }); await d.clean('help')
  assert.deepEqual(await hint({ method: 'solved', samples: 900, gap: 0.0123, risk: 1.5, evUnit: 'prize', adapted: [3] }), { 'Based on': 'the river between two players, solved in 900 rounds for the hands that both can hold, 1.2% of the pot away from the exact solution', Risk: 'a lost chip counts 1.50 times as much as a won one, so the solver is more careful', 'Adjusted to': names[3] })
  assert.deepEqual(await hint({ mode: '5.40', method: undefined, adapted: undefined, gap: undefined, choices: choices.map(({ learned, se, ...x }) => x) }), { 'Calculated by': 'EightMax 5.40', 'Based on': '2,048 calculated hands, each played to its end' }); assert.equal(await d.page.locator(HELP + ' .heads').isVisible(), false)
})

// ---- what can come between

ui('Pause, Stop, Emergency stop and a lost connection in the middle of a turn', { scene: 'your-turn', allow: FAILED_REQUEST, media: { reducedMotion: 'reduce' } }, async (d) => {
  const head = (words) => d.says('.move-head', words), t = turnOf(d); await d.says('#run-what', /^1 table with you in seat 1, practice hands, 8 players/); await d.says('#s-play dd', 'You are playing')
  await d.page.click('.sizes button >> nth=1'); const wanted = await d.page.inputValue('#move-amount'); await d.page.click('#do-pause'); await head('Paused Press Resume to go on.'); assert.equal(await can(d), ''); assert.equal(await d.$('move-amount').isEnabled(), false); await d.page.keyboard.press('c'); await d.page.keyboard.press('f'); await d.page.waitForTimeout(100); assert.deepEqual(asked(d), [])
  await d.page.click('#do-resume'); await head('Your turn'); await ready(d); assert.equal(await d.page.inputValue('#move-amount'), wanted, 'the chosen amount is still there'); assert.deepEqual(HAND(turnOf(d)), HAND(t))
  // no connection: nothing to press, and afterwards the turn is still there
  await d.f.vanish(); await head('No connection The buttons come back as soon as the app answers again.'); assert.equal(await can(d), ''); await d.f.comeBack(); await head('Your turn'); await ready(d)
  // a table on hold: the reason stands on the table, with the button that helps
  d.f.tables[0].held = { code: 'sync', text: 'The table did not confirm an action. "Try again" starts this table with a new hand.', canRetry: true }; d.f.push(); await head('This table is on hold'); assert.equal(await can(d), ''); await d.page.locator('.detail .notice button, .detail .held button').locator('visible=true').first().click(); await d.page.waitForFunction(() => !/on hold/.test(document.querySelector('.move-head').textContent)); assert.equal(d.posts().at(-1), '/api/table/release')
  await next(d); await d.page.click('#do-emergency'); await head('Emergency stop Nothing is being played.'); assert.equal(await can(d), ''); await d.scene('your-turn'); await ready(d); await d.page.click('#do-stop'); await d.says('#s-play dd', 'Stopped'); assert.equal(await d.page.locator('.seat-bar').isVisible(), false, 'nothing to press after the end'); await d.clean('after Stop')
})

ui('after Stop the table of the user does not claim that nothing was decided', { scene: 'your-turn' }, async (d) => {
  await d.page.click('.move.call'); await shut(d); await d.page.click('#do-stop'); await d.says('#s-play dd', 'Stopped'); await d.page.click('#last-tables'); await d.page.locator('#grid .table').waitFor(); assert.equal(await d.page.locator('#grid .story b', { hasText: 'You' }).count() > 0, true); assert.doesNotMatch(await d.text('#grid'), /No decision yet/)
})

ui('the hand moves on or ends while the user still chooses', { scene: 'your-turn' }, async (d) => {
  // another window of the same app acts: this one sees the new hand and forgets the amount of the old one
  const t = turnOf(d); await d.page.fill('#move-amount', one(t.minRaiseTo + 3 * big(d), big(d))); d.f.act({ ...HAND(t), type: 'fold' }); d.f.push(); await d.says('.move-head', /^You folded/); assert.equal(await can(d), ''); assert.equal(await d.$('move-amount').isEnabled(), false)
  const now = await next(d, (x) => x.sizes.length > 2); assert.ok(now.hand > t.hand); assert.equal(await d.page.inputValue('#move-amount'), one(now.sizes[0].to, big(d))); assert.equal(await d.page.locator('.sizes button[aria-pressed=true]').count(), 1)
  await d.page.focus('#move-amount'); d.f.untilOver(); d.f.push(); await d.says('.move-head', /^The hand is over /); await d.page.keyboard.press('Enter'); await d.page.keyboard.press('c'); await d.page.waitForTimeout(100); assert.deepEqual(asked(d), [], 'the key was meant for a turn that is over')
})

ui('the user sees only the own cards until the hand is over, and all cards when out of the tournament', { scene: 'your-turn' }, async (d) => {
  const cards = () => d.page.evaluate(() => [...document.querySelectorAll('.detail .seat')].map((s) => ({ you: s.querySelector('.you').checkVisibility(), faces: [...s.querySelectorAll('.card')].map((c) => c.dataset.face).join(), said: s.querySelector('.sr').textContent })))
  let all = await cards(); assert.equal(all.length, 8); for (const s of all) { assert.equal(s.faces, s.you ? 'light,light' : 'back,back'); assert.equal(/ of (clubs|hearts|spades|diamonds)/.test(s.said), s.you); assert.equal(/your seat/.test(s.said), s.you) }
  assert.equal(await d.page.locator('.switch:has(#show-cards)').isVisible(), false, 'there is nothing to choose'); assert.equal(await d.page.locator('.holdrow button').isVisible(), false); assert.equal(await d.page.locator('.detail .decision:visible').count(), 0); assert.equal(await d.page.locator('.detail-back').isVisible(), false); assert.equal(await d.$('grid').isVisible(), false)
  // shown at the showdown
  d.f.untilOver((x) => x.result.showdown && x.t.players.filter((p) => !p.folded).length > 1); d.f.push(); await d.says('.move-head', /^The hand is over /); all = await cards(); const seats = d.f.state().tables[0].seats; seats.forEach((s, i) => assert.equal(all[i].faces.startsWith('back'), !s.you && i !== 0 && s.folded, 'seat ' + i))
  // out of the tournament: the others play on, open
  await d.scene('your-turn', { mode: 'tournament', stackBB: 10, blinds: 'turbo', levelHands: 1 }); allIn(d, (t) => t.status === 'thinking' && t.seats[0].out); d.f.push(); await d.says('.move-head', /^You are out: .* The others play on until one player has all the chips\. Then a new tournament starts\./)
  all = await cards(); all.forEach((s, i) => { if (!s.you && !d.f.state().tables[0].seats[i].out) assert.match(s.faces, /^(light|dark),(light|dark)$/) }); assert.equal(await can(d), ''); await d.clean('out of the tournament')
})

ui('a tournament ends: place and prize of the user at once, while the others play on, at the end, in the next one and after Stop', { scene: 'your-first-turn' }, async (d) => {
  const CUP = { mode: 'tournament', seats: 4, stackBB: 10, blinds: 'turbo', levelHands: 1, payouts: 'top3' }, got = (t) => t.tournament.places.find((x) => x.you), show = async () => { d.f.push(); await d.drawn() }, bar = () => d.text('.move-head [role=status]'), tour = () => d.text('.detail .tour'), head = () => d.text('.detail .table-state')
  /** A tournament in which the user gets what is wanted: the table in the moment when that is decided */
  const cup = async (wanted, more = {}) => { for (let seed = 1; seed < 300; seed++) { d.f.scene('your-first-turn', { ...CUP, ...more, seed }); const t = allIn(d, got); if (wanted(got(t))) { await show(); return t } } assert.fail('no such tournament') }
  const seat = (i) => d.page.evaluate((i) => { const s = document.querySelectorAll('.detail .seat')[i]; return [...s.querySelectorAll('.word, .amount, .sr')].map((x) => x.textContent) }, i), WAIT = ' The others play on until one player has all the chips. Then a new tournament starts.'
  // out in third place: the bar says it already in this hand, then the seats too
  let t = await cup((x) => x.place === 3 && !x.shared); const OUT = 'You are out: 3rd place, 20% of the prizes', MINE = 'Your last result: 3rd place, 20% of the prizes.'
  assert.equal(await bar(), OUT + ' ' + t.result.text + '.'); assert.equal(await head(), 'Hand finished'); assert.ok((await tour()).endsWith(' ' + OUT + '.'), await tour()); assert.match(await tour(), / 2 of 4 players left\. /); assert.doesNotMatch(await tour(), /last (winner|result)/i, 'this tournament goes on'); await d.clean('the user goes out')
  d.f.pause(); await show(); assert.match(await bar(), /^Paused /); assert.ok((await tour()).endsWith(' ' + OUT + '.'), 'to read in peace'); d.f.resume()
  t = allIn(d, (x) => x.seats[0].out && x.status === 'thinking'); await show(); assert.equal(await bar(), OUT + WAIT); assert.deepEqual(await seat(0), ['out', '3rd', 'Seat 1, your seat, out, 3rd place, 20% of the prizes']); const fourth = t.tournament.places.find((x) => x.place === 4).seat; assert.deepEqual(await seat(fourth), ['out', '4th', 'Seat ' + (fourth + 1) + ', out, 4th place, no prize']); await d.clean('the others play on')
  // the end: who has won, at the table and in the bar, and no word about blinds that go up
  t = allIn(d, (x) => x.tournament.left === 1); await show(); const winner = 'Seat ' + (t.seats.findIndex((s) => s.stack > 0) + 1); assert.equal(await head(), winner + ' wins the tournament'); assert.equal(await bar(), OUT + ' ' + winner + ' wins the tournament. A new tournament starts.'); assert.ok((await tour()).endsWith(' 1 of 4 players left. Last winner: ' + winner + '. ' + MINE), await tour()); await d.clean('the end of the tournament')
  // the next tournament and the page after Stop still know it
  allIn(d, (x) => x.tournament.number === 2 && x.status === 'your-turn'); await show(); assert.match(await bar(), /^Your turn /); assert.ok((await tour()).endsWith(' Last winner: ' + winner + '. ' + MINE), await tour())
  d.f.stop(); await show(); assert.equal(await d.text('#last-result'), 'Last winner: ' + winner + '. ' + MINE); await d.clean('after Stop')
  // stopped while the others play on: the place in this tournament, and both results of the one before
  await cup((x) => x.place === 3 && !x.shared); t = allIn(d, (x) => x.tournament.number > 1 && got(x) && x.tournament.left > 1); const words = (x) => (x.shared ? 'shared ' : '') + ['', '1st', '2nd', '3rd', '4th'][x.place] + ' place, ' + (x.prize ? x.prize + '% of the prizes.' : 'no prize.'), before = 'Last winner: ' + t.tournament.lastWinner + '. Your last result: ' + words(t.tournament.last)
  await show(); const both = 'You are out: ' + words(got(t)) + ' ' + before; assert.ok((await tour()).endsWith(' ' + both), await tour()); d.f.stop(); await show(); assert.equal(await d.text('#last-result'), both)
  // the user wins; the winner takes everything; two go out in the same hand with the same stacks
  t = await cup((x) => x.place === 1, { seats: 3, payouts: 'top2' }); assert.equal(await bar(), 'You win the tournament: 65% of the prizes ' + t.result.text + '. A new tournament starts.'); assert.equal(await head(), 'You win the tournament'); assert.ok((await tour()).endsWith('Last winner: You. Your last result: 1st place, 65% of the prizes.'), await tour()); await d.clean('the user wins')
  t = await cup((x) => x.place === 1, { seats: 2, payouts: 'winner' }); assert.match(await bar(), /^You win the tournament: all prizes /); t = await cup((x) => x.place === 2, { seats: 2, payouts: 'winner' }); assert.equal(await bar(), 'You are out: 2nd place, no prize ' + t.result.text + '. Seat 2 wins the tournament. A new tournament starts.')
  await cup((x) => x.place === 3 && x.shared); assert.match(await bar(), /^You are out: shared 3rd place, 10% of the prizes /)
  // a table without a tournament says nothing of this kind
  await d.scene('your-hand-over'); assert.match(await bar(), /^The hand is over /); assert.equal(await head(), 'Hand finished'); assert.doesNotMatch(await tour(), /last/i); d.f.stop(); await show(); assert.equal(await d.$('last-result').isVisible(), false)
})

ui('two quick presses on different buttons, and a hint while acting: one action', { scene: 'your-turn', setup: (f) => { f.delay = 0 }, allow: FAILED_REQUEST }, async (d) => {      // the hint may come after the action, and is then refused
  await ready(d); d.f.delay = 200; await d.page.evaluate(() => { document.querySelector('.move.call').click(); document.querySelector('.move.fold').click(); document.querySelector('.move.all-in').click() }); await shut(d); await d.page.waitForTimeout(350); assert.equal(asked(d).length, 1); assert.equal(asked(d)[0].type, 'call'); d.f.delay = 0
  await next(d); await d.page.evaluate(() => { document.querySelector('.move-head button').click(); document.querySelector('.move.call').click() }); await shut(d); await d.drawn(); assert.equal(asked(d).length, 2); assert.equal(asked(d, HINT).length, 1); assert.equal(await d.page.locator('#notes .message').count(), 0)
})

ui('top speed for ten seconds with the keyboard: every press counts once', { scene: 'your-first-turn', live: true, config: { speed: 'max', seats: 3 }, allow: FAILED_REQUEST }, async (d, t) => {
  const until = Date.now() + 10000; while (Date.now() < until) { const { turn } = d.f.state().tables[0]; if (turn && await d.page.evaluate(() => !document.querySelector('.move.call').disabled)) await d.page.keyboard.press(turn.canCheck ? 'c' : 'f'); else await d.page.waitForTimeout(15) }
  await d.page.waitForTimeout(300); const { hand } = d.f.state().tables[0], mine = asked(d); t.diagnostic(mine.length + ' actions in ' + hand + ' hands'); assert.ok(mine.length >= 6 && hand >= 4, mine.length + ' actions in ' + hand + ' hands'); assert.equal(new Set(mine.map((a) => a.hand + '/' + a.revision)).size, mine.length, 'an action was sent twice'); assert.equal(await d.page.locator('#notes .message').count(), 0)
})
