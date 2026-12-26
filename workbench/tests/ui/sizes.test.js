'use strict'
// The parts that are new in 6.13 and 6.14 on screens of 1280x720, 1366x768, 1920x1080 and 3840x2160 with the Windows scaling 100, 125,
// 150 and 200 percent: every situation is looked at from the top to the end, with everything open, by the strict reader of audit.js.
//   node --test tests/ui/sizes.test.js
const assert = require('node:assert/strict'), { ui, FAILED_REQUEST } = require('./browser.js'), { MIXED } = require('./fixture.js')
const SCREENS = [[1280, 720], [1366, 768], [1920, 1080], [3840, 2160]], TOUR = { mode: 'tournament', payouts: 'top3', blinds: 'rising' }, CASH = { mode: 'cash', stackBB: 100, straddle: true, rake: 5, rakeCap: 3 }

/** The whole page has no faults: at the top, and after every scroll step of everything that scrolls. */
async function everywhere(d, where) {
  await d.clean(where)
  const parts = await d.page.evaluate(() => { window.parts = [document.scrollingElement, ...document.querySelectorAll('main, .detail-side, .setup, .scroll, .story, .grid')].filter((e) => (e.checkVisibility?.() ?? true) && e.clientHeight > 40 && e.scrollHeight > e.clientHeight + 1 && (e === document.scrollingElement || /auto|scroll/.test(getComputedStyle(e).overflowY))); return window.parts.map((e) => Math.min(8, Math.ceil(e.scrollHeight / e.clientHeight / 0.9))) })
  for (let i = 0; i < parts.length; i++) for (let k = 1; k <= parts[i]; k++) { await d.page.evaluate(([i, k]) => { const e = window.parts[i]; e.scrollTop = k * e.clientHeight * 0.9 }, [i, k]); await d.clean(where + ', part ' + i + ' scrolled ' + k); if (k === parts[i]) await d.page.evaluate((i) => { window.parts[i].scrollTop = 0 }, i) }
}

for (const scale of [1, 1.25, 1.5, 2]) {
  const words = scale * 100 + ' %', media = { deviceScaleFactor: scale, reducedMotion: 'reduce' }
  /** Looks at the present situation on all four screens. */
  const look = async (d, where, more) => { for (const [w, h] of SCREENS) { await d.page.setViewportSize({ width: Math.round(w / scale), height: Math.round(h / scale) }); await d.page.evaluate(() => new Promise((r) => setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(r)), 60))); const at =      // the seats move with the next picture of the window, which can take longer on a busy computer
      w + 'x' + h + ' at ' + words + ', ' + where; await everywhere(d, at); await more?.(at, w / scale, h / scale) } }

  ui(words + ': the set-up, with everything open, wrong entries, saved games and settings', { media, scene: 'idle' }, async (d) => {
    const pick = (name, value) => d.page.click('label:has(input[name=' + name + '][value="' + value + '"])'), seen = async (...ids) => { for (const id of ids) assert.equal(await d.$(id).isVisible(), true, id) }; await look(d, 'set-up')
    await d.page.click('#more > summary'); await d.page.click('.switch:has(#you)'); await seen('you-hint', 'solver-hint', 'seed'); await look(d, 'practice hands, play myself, more choices')
    await pick('mode', 'tournament'); await pick('blinds', 'own'); await pick('payouts', 'own'); await d.page.click('.switch:has(#stacks-on)'); await seen('levels', 'prizes', 'stacks', 'prizes-sum'); await look(d, 'tournament with own lists')
    for (const x of await d.page.locator('#levels input, #prizes input, #stacks input, #level-hands').all()) if (await x.isVisible()) await x.fill('99999999'); await d.page.fill('#seed', '-1'); await d.page.locator('#seed').blur(); await seen('stacks-problem', 'levels-problem', 'prizes-problem', 'seed-problem'); await look(d, 'every entry is wrong')
    await d.page.reload(); await d.drawn(); await pick('mode', 'cash'); await seen('rake', 'rake-cap', 'refill-hint'); await look(d, 'cash game')
    await d.scene('saves'); await seen('profile', 'games-list', 'games-all'); await d.page.click('#games-all'); await d.page.click('#save-ask'); await seen('save-name'); await look(d, 'saved games and settings, the name is asked for'); await d.page.keyboard.press('Escape')
    await d.page.selectOption('#profile', { index: 1 }); await d.page.click('#profile-drop'); await look(d, 'the question before a setting is deleted'); await d.page.keyboard.press('Escape'); await d.page.click('#games-list button:has-text("Delete") >> nth=0'); await look(d, 'the question before a game is deleted')
  })

  ui(words + ': who sits where, how the solver adjusts, and the stage of a tournament, with everything open', { media, scene: 'idle' }, async (d) => {
    const press = async (id) => { while (await d.$(id).isEnabled()) await d.page.click('#' + id) }, seen = async (...ids) => { for (const id of ids) assert.equal(await d.$(id).isVisible(), true, id) }
    await d.page.click('#more > summary'); await d.page.click('.switch:has(#players-on)'); await d.page.click('#players-mixed'); await d.page.click('label:has(input[name=adapt][value=own])'); await d.page.selectOption('#stage', 'bubble'); await look(d, 'a mixed table on the bubble')
    await d.page.selectOption('#stage', 'own'); await press('stage-add'); await press('group-add'); await seen('players', 'adapt-own', 'stage-own', 'stage-prize-20', 'stage-players-10'); await look(d, 'twenty prizes and ten groups of players')
    for (const x of await d.page.locator('#stage-own input, #adapt-own input').all()) await x.fill('99999999'); await d.page.locator('#adapt-least').blur(); await seen('stage-problem', 'adapt-problem'); await look(d, 'every one of these entries is wrong')
  })

  ui(words + ': the user plays a seat', { media, scene: 'your-turn', allow: FAILED_REQUEST }, async (d) => {
    /** With the table at the top of the window, as the page itself puts it, all buttons are in the window, and All-in stands apart. */
    const reach = async (at) => {
      if (await d.page.evaluate(() => document.scrollingElement.scrollHeight > innerHeight + 1)) await d.page.evaluate(() => document.getElementById('detail').scrollIntoView({ block: 'start' }))
      const v = await d.page.evaluate(() => { const r = (n) => document.querySelector('.move.' + n).getBoundingClientRect(), all = ['fold', 'call', 'raise'].map(r), a = r('all-in'); return { out: [...all, a].filter((b) => b.top < 0 || b.bottom > innerHeight + 1 || b.left < 0 || b.right > innerWidth + 1).length, apart: Math.min(...all.map((b) => Math.max(a.left - b.right, b.left - a.right, a.top - b.bottom, b.top - a.bottom))), between: Math.min(all[1].left - all[0].right, all[2].left - all[1].right), high: Math.min(...[...all, a].map((b) => b.height)) } })
      assert.equal(v.out, 0, at + ': a button is outside of the window'); assert.ok(v.apart >= 12 && v.apart > v.between, at + ': All-in is only ' + v.apart.toFixed(0) + ' px away'); assert.ok(v.high >= 30, at + ': the buttons are only ' + v.high.toFixed(0) + ' px high')
    }
    for (const [scene, config] of [['your-turn', {}], ['your-check', TOUR], ['your-turn', { ...CASH, stackBB: 1000 }], ['your-turn', { ...TOUR, payouts: 'winner', seats: 2, stackBB: 1000 }], ['your-short-stack', {}], ['your-call-all-in', {}], ['your-wait', {}]]) { await d.scene(scene, config); await look(d, scene + ' ' + JSON.stringify(config), reach) }
    await d.scene('your-turn'); d.f.adviceMs = 0; await d.page.click('.move-head button'); await d.says('.detail-side', 'The solver would '); await look(d, 'with the answer of the solver', reach); d.f.refuse['POST /api/table/act'] = 'The hand has moved on. Look at the table again.'; await d.page.click('.move.call'); await d.says('.seat-bar', 'The hand has moved on.'); await look(d, 'a refused action', reach)
    // after the flop, with ten parts of the pot, and every choice of the solver in the help and in the look back
    await d.scene('your-check', { stackBB: 100, players: MIXED }); const t = d.f.tables[0], all = async (box) => { for (const x of await d.page.locator(box + ' .rest').all()) await x.click() }; t.many = 24; d.f.untilTurn((x) => x.sizes.length === 11); d.f.push(); await d.drawn(); assert.equal(await d.page.locator('.sizes button').count(), 10)
    await d.page.click('.move-head button'); const HELP = 'section[aria-label="What the solver would do"]', LOOK = 'section[aria-label="Your decisions"]'; await d.says(HELP, 'Based on'); await all(HELP); assert.ok(await d.page.locator(HELP + ' .choices li').count() >= 20); await look(d, 'ten parts of the pot, eight different players, every choice of the solver', reach)
    d.f.untilOver((x) => x.review.length > 1); d.f.push(); await d.says(LOOK, 'Your decisions in hand ' + t.handNo); for (const x of await d.page.locator(LOOK + ' summary').all()) await x.click(); await all(LOOK); await look(d, 'the look back with every choice')
    await d.scene('your-hand-over'); await look(d, 'the look back'); await d.scene('your-turn'); d.f.pause(); d.f.push(); await d.drawn(); await look(d, 'paused')
    await d.scene('your-turn'); d.f.tables[0].held = { code: 'sync', text: 'The table did not confirm an action. "Try again" starts this table with a new hand.', canRetry: true }; d.f.push(); await d.drawn(); await look(d, 'on hold')
  })

  ui(words + ': when the game begins, the table and all buttons are in the window', { media, scene: 'idle', live: true, size: { width: Math.round(1280 / scale), height: 720 / scale } }, async (d) => {
    await d.page.click('.switch:has(#you)'); await d.page.click('#setup-start'); await d.page.waitForFunction(() => document.querySelector('.move.call') && !document.querySelector('.move.call').disabled, null, { timeout: 20000 }); await d.page.waitForTimeout(100)
    assert.deepEqual(await d.page.evaluate(() => [...document.querySelectorAll('.move, .move-head button, #move-amount, .detail .seat')].filter((e) => { const r = e.getBoundingClientRect(), top = document.querySelector('.bar').getBoundingClientRect(); return e.checkVisibility() && (r.top < (getComputedStyle(document.querySelector('.bar')).position === 'sticky' ? top.bottom - 1 : 0) || r.bottom > innerHeight + 1 || r.right > innerWidth + 1) }).map((e) => e.className || e.id)), []); await d.clean('the first turn')
  })

  ui(words + ': one table to watch', { media, scene: 'playing', tables: 1 }, async (d) => {
    for (const config of [{}, { ...CASH, stackBB: 1000 }, { ...TOUR, ante: 'big' }, { solver: '5.39' }, { seats: 2, mode: 'cash' }]) { await d.scene('playing', { tables: 1, ...config }); if (config.mode === 'cash') { d.f.advance(120); d.f.push(); await d.drawn() } await look(d, 'one table ' + JSON.stringify(config)) }
  })

  ui(words + ': eight different players: the tables, what the solver knows about them, every choice, and who has decided in the history', { media, scene: 'playing', tables: 4, config: { players: MIXED } }, async (d) => {
    // the lists beside the tables are not scrolled here: half a line at the edge of a list is no fault
    for (const [w, h] of SCREENS) { await d.page.setViewportSize({ width: Math.round(w / scale), height: Math.round(h / scale) }); await d.page.waitForTimeout(100); await d.clean(w + 'x' + h + ' at ' + words + ', four tables') }
    await d.scene('playing', { tables: 1, players: MIXED }); const t = d.f.tables[0]; t.many = 24; d.f.advance(300); const mine = () => t.decision && t.decision.choices.length >= 20; for (let i = 0; i < 2000 && !mine(); i++) d.f.advance(1); assert.ok(mine()); d.f.push(); await d.drawn()
    await d.page.click('.detail .decision .rest'); await d.says('.detail .known-box', 'It adjusts to '); assert.ok(await d.page.locator('.detail .decision .choices li').count() >= 20); await look(d, 'every choice, and what is known about the players')
    await d.tab('performance'); await look(d, 'whose times'); await d.tab('history'); await d.page.waitForFunction(() => document.querySelectorAll('[data-kind=decisions] .by').length > 20); await look(d, 'who has decided')
  })

  ui(words + ': Check & repair, with the comparison of graphics card and processor', { media, scene: 'idle' }, async (d) => {
    await d.tab('repair'); await look(d, 'not compared yet'); const OTHER = { card: 'Intel(R) UHD Graphics 770', memoryMB: 12999, instead: 'NVIDIA GeForce RTX 4060 Ti', processorSeconds: 2, cardSeconds: 5, times: 0.4 }
    for (const [scene, config] of [['graphics-running', { before: true }], ['graphics-done', {}], ['graphics-done', { result: OTHER }], ['graphics-done', { result: { kind: 'differs' } }], ['graphics-failed', { why: 'changed', before: true }]]) { await d.scene(scene, config); await look(d, scene + ' ' + JSON.stringify(config)) }
  })

  ui(words + ': History, step by step, and Help', { media, scene: 'history', allow: FAILED_REQUEST }, async (d) => {
    await d.tab('help'); await look(d, 'help'); d.f.advance(60); d.f.push(); await d.tab('history'); await d.page.waitForFunction(() => document.querySelectorAll('[data-kind=decisions] tbody tr').length > 20); const narrow = (at, w) => w < 900; for (const [w, h] of SCREENS) if (!narrow('', w / scale)) { await d.page.setViewportSize({ width: Math.round(w / scale), height: Math.round(h / scale) }); await d.page.waitForTimeout(60); await everywhere(d, w + 'x' + h + ' at ' + words + ', overview') }
    await d.page.click('label:has(input[name=history-view][value=replay])'); await d.page.waitForFunction(() => document.querySelectorAll('.hands .hand').length > 5); await look(d, 'the list of hands')
    for (const [session, wanted] of [[2, (h) => h.board.length === 5], [1, (h) => h.allIn]]) {
      const { id } = d.f.sessions()[session]; await d.page.selectOption('#replay-session', id); const { hands } = d.f.pastHands(new URLSearchParams({ session: id })); await d.page.waitForFunction((n) => document.querySelectorAll('.hands .hand').length === n, hands.length); const h = hands.find(wanted) || hands[0]; await d.page.evaluate((k) => document.querySelector('.hand[data-key="' + k + '"]').click(), h.table + '/' + h.hand); await d.says('.player-head h2', 'Table ' + h.table + ', hand ' + h.hand)
      await look(d, 'the first step'); for (let k = 0; k < 4; k++) await d.page.keyboard.press('ArrowRight'); await look(d, 'a step with a decision'); await d.page.evaluate(() => document.getElementById('replay-last').click()); await look(d, 'the last step')
    }
    const { id } = d.f.sessions()[3]; await d.page.selectOption('#replay-session', id); await d.page.waitForTimeout(150); await d.page.evaluate(() => document.querySelector('.hands .hand').click()); await d.says('#replay-refused', 'cannot be shown'); await look(d, 'a hand that cannot be shown')
  })
}
