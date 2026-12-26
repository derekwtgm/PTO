'use strict'
// Layout at the three window sizes with 1, 2, 4, 6, 8 and 10 tables, in every situation and on every page: nothing overlaps,
// nothing is cut off, nothing scrolls sideways, every text has a contrast of at least 4.5 : 1, every control has a name.
//   node --test tests/ui/layout.test.js
const assert = require('node:assert/strict'), { ui, SIZES } = require('./browser.js'), { still } = require('./library-service.js'), { cardsIn } = require('./library-spots.js')
const COUNTS = [1, 2, 4, 6, 8, 10], STILL = { reducedMotion: 'reduce' }, TOUR = { mode: 'tournament', payouts: 'top3', blinds: 'rising' }

/** All tables are on the screen at once: the grid does not scroll and every table lies inside of it. */
const allInView = (page) => page.evaluate(() => {
  const grid = document.getElementById('grid'), g = grid.getBoundingClientRect(), main = document.getElementById('main')
  return { scrolls: grid.hasAttribute('data-scrolls') || main.scrollHeight > main.clientHeight + 1, outside: [...grid.querySelectorAll('.table')].filter((t) => { const r = t.getBoundingClientRect(); return r.top < g.top - 1 || r.bottom > g.bottom + 1 || r.bottom > innerHeight || r.right > innerWidth }).length, count: grid.querySelectorAll('.table').length, letters: Math.min(...[...grid.querySelectorAll('.table')].map((t) => parseFloat(getComputedStyle(t).fontSize))) }
})

ui('the check itself: faults that are put into the page on purpose are all found', { scene: 'playing', tables: 4, media: STILL }, async (d) => {
  await d.clean('before')
  const FAULTS = {
    'text on text': () => { document.querySelector('.table:last-child .seat .stack').style.transform = 'translateX(-3em)' },
    'text on a box': () => { document.querySelector('.table:last-child .pot').style.transform = 'translateX(-7em)' },
    'overlap: li.seat': () => { const [a, b] = document.querySelectorAll('.table:last-child .seat'); b.style.transform = a.style.transform },
    'a seat outside of its table': () => { document.querySelector('.table:nth-child(3) .seat').style.transform = 'translateY(200em)' },
    'does not fit into': () => { document.querySelector('#do-pause').style.cssText = 'width:3rem;min-width:0;grid-template-columns:none;white-space:nowrap;overflow:visible;padding:0'; document.querySelector('#do-pause .say').style.marginLeft = '-2rem' },
    'cut off': () => { document.querySelector('.table-main').style.overflow = 'hidden'; document.querySelector('.table-state').style.cssText = 'position:relative;left:60em' },
    'scrolls sideways|outside the window': () => { document.querySelector('#run-what').style.cssText = 'position:absolute;left:90vw;white-space:nowrap' },
    'contrast': () => { document.querySelector('#t-history').style.color = '#5a6478' },
    'letters of only': () => { document.querySelector('.seat .word').style.fontSize = '8px' },
    'no name for screen readers': () => { document.querySelector('#do-stop .say').textContent = ''; document.querySelector('#do-stop').removeAttribute('data-busy') },
    'a lamp without words': () => { document.querySelector('#s-pc dd span').textContent = '' },
    'too small to hit': () => { document.querySelector('.btn.quiet').style.cssText = 'min-height:0;height:10px;padding:0;font-size:9.5px;line-height:1' },
    'ids used twice': () => { document.querySelector('.seat').id = 'grid' },
  }
  for (const spoil of Object.values(FAULTS)) await d.page.evaluate(spoil)
  const found = await d.audit()
  for (const words of Object.keys(FAULTS)) assert.ok(found.some((x) => new RegExp(words).test(x)), 'not found: ' + words + ' in ' + JSON.stringify(found, null, 1))
})

for (const size of Object.keys(SIZES)) {
  const name = SIZES[size].width + 'x' + SIZES[size].height

  ui(name + ': 1 to 10 tables are playing, all in view', { size, media: STILL, scene: 'playing', tables: 10 }, async (d, t) => {
    const letters = []
    for (const n of COUNTS) for (const [what, config] of [['8 players', {}], ['6 players in a tournament with long numbers', { ...TOUR, seats: 6, stackBB: 1000 }]]) {
      await d.scene('playing', { tables: n, ...config }); const where = name + ', ' + n + ' tables, ' + what
      await d.clean(where)
      if (n === 1) { assert.equal(await d.$('detail').isVisible(), true, where); continue }      // one table: the large view at once
      const v = await allInView(d.page); assert.deepEqual([v.count, v.outside, v.scrolls], [n, 0, false], where + ' not all in view'); assert.ok(v.letters >= 10.4, where); if (what === '8 players') letters.push(n + ' tables ' + v.letters.toFixed(1) + ' px')
    }
    t.diagnostic(name + ', letter size: ' + letters.join(', '))
  })

  ui(name + ': while the tables open, on hold, paused, stopped, in detail', { size, media: STILL, scene: 'checking', tables: 10 }, async (d) => {
    for (const [scene, options] of [['checking', { tables: 10 }], ['held-two', { tables: 10 }], ['held', { tables: 4 }], ['paused', { tables: 6 }], ['paused-check', { tables: 8 }], ['paused-all-held', { tables: 10 }], ['paused-solver', { tables: 2 }], ['emergency', { tables: 10 }], ['stopped', { tables: 4 }], ['idle', {}], ['emergency-idle', {}], ['solver-blocked', {}], ['files-damaged', {}], ['restarted', {}], ['key-taken', {}], ['paused-ready-again', { tables: 4 }], ['platform-paused', { tables: 6 }], ['check-paused', { tables: 6 }], ['check-after-play', { tables: 6 }]]) {
      await d.scene(scene, options); await d.clean(name + ', ' + scene)
      if (/held|check|paused|emergency$/.test(scene) && options.tables > 1) assert.deepEqual(Object.values(await allInView(d.page)).slice(0, 3), [false, 0, options.tables], name + ', ' + scene + ' not all in view')
    }
    await d.scene('held-two', { tables: 10 })
    for (const id of [1, 2]) { await d.page.locator('#grid .table-name').nth(id - 1).click(); await d.drawn(); await d.clean(name + ', table ' + id + ' in detail'); await d.page.click('.detail-back') }
    // the set-up with everything open and with wrong numbers
    await d.scene('idle'); await d.page.click('#more summary'); await d.page.click('.kind >> nth=1'); await d.page.fill('#stack-own', '1'); await d.page.fill('#tables-own', '12'); await d.clean(name + ', set-up with all options')
    await d.page.click('#leave-ask'); await d.clean(name + ', question before closing')
  })

  ui(name + ': the other pages', { size, media: STILL, scene: 'playing', tables: 10 }, async (d) => {
    const all = async (page, scenes) => { await d.tab(page); for (const [scene, options, more] of scenes) { await d.scene(scene, options); if (more) await more(); await d.clean(name + ', ' + page + ', ' + scene) } }
    await all('performance', [['playing', { tables: 10 }], ['idle'], ['check-running'], ['check-after-play', { tables: 10 }], ['no-gpu', { tables: 4 }, async () => { for (const s of await d.page.locator('.as-table summary').all()) if (await s.isVisible()) await s.click(); await d.page.waitForTimeout(100) }]])
    const rows = () => d.page.waitForFunction(() => document.querySelectorAll('[data-kind=decisions] tbody tr').length > 20)
    await d.tab('play'); await d.scene('playing', { tables: 10 }); await d.tab('history'); await rows(); await d.clean(name + ', history')
    await d.page.click('#history-filter label >> nth=3'); await d.page.waitForFunction(() => /at table 3/.test(document.querySelector('#p-history').textContent)); await d.clean(name + ', history of table 3')
    await all('library', [['library'], ['idle']])      // more about this page in library.test.js
    await all('platform', [['platform-playing'], ['platform-waiting'], ['platform-paused', { tables: 2 }], ['platform-error'], ['idle']])
    await all('study', [['idle'], ['study-starting'], ['study-running'], ['study-failed']])
    await all('repair', [['check-problem'], ['check-done'], ['check-running'], ['check-cancelled'], ['files-damaged'], ['files-changed'], ['files-repairing'], ['files-restored'], ['no-launcher'], ['disk-full', { tables: 2 }], ['restarted'], ['key-taken'], ['graphics-running'], ['graphics-done'], ['graphics-done', { result: { kind: 'differs' } }], ['graphics-stopped', { before: true }], ['graphics-failed'], ['idle']])
    await all('help', [['idle']])
  })
}

ui('one table in a window up to 1100 px wide: it has the full width, and the text stands below it', { size: 'laptop', media: STILL, scene: 'playing', tables: 1 }, async (d) => {
  for (const [width, height] of [[1100, 800], [1024, 700], [960, 600], [911, 512], [683, 467]]) {
    await d.page.setViewportSize({ width, height })
    for (const [scene, options] of [['playing', {}], ['playing', { ...TOUR, stackBB: 1000 }], ['playing', { seats: 6, stackBB: 10000 }], ['held', {}], ['paused', {}], ['checking', {}]]) {
      const where = width + 'x' + height + ', ' + scene + ' ' + JSON.stringify(options); await d.scene(scene, { tables: 1, ...options }); d.f.tables[0].decision = d.f.tables[0].decision && { ...d.f.tables[0].decision, close: true }; d.f.push(); await d.drawn(); await d.clean(where)
      const v = await d.page.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(), main = getComputedStyle(document.getElementById('main')), all = document.getElementById('main').clientWidth - parseFloat(main.paddingLeft) - parseFloat(main.paddingRight); return { wide: r('.detail-stage').width / all, below: r('.detail-side').top - r('.detail-stage').bottom, table: r('.detail .table').width / r('.detail-stage').width } })
      assert.ok(v.wide > 0.99 && v.table > 0.99, where + ': the table has only ' + (v.wide * 100).toFixed(0) + ' % of the width'); assert.ok(v.below >= 0, where + ': the text does not stand below the table')
    }
  }
})

ui('the line on top keeps its height, whatever its numbers are', { size: 'laptop', media: STILL, scene: 'playing', tables: 10 }, async (d) => {
  const N = '\u00a0', TEXTS = { 's-play': ['Paused', '1 table playing, 9 on hold', '9 tables playing, 1 on hold'], 's-solver': ['Ready', 'Working, EightMax 5.41', 'Blocked by Windows'], 's-platform': ['Problem', 'Waiting to play', 'Not connected'],
    's-time': ['no decisions yet', 'typical 84' + N + 'ms, slowest 391' + N + 'ms', 'typical 1,234' + N + 'ms, slowest 154,999' + N + 'ms, 123 late', 'typical 1,234' + N + 'ms at Open Poker, 12 late'], 's-pc': ['measuring', 'processor 5%, memory 9%, graphics 3%', 'processor 100%, memory 100%, graphics 100%', 'processor 100%, memory 100%, graphics not measured'] }
  const faults = []
  for (let width = 480; width <= 2000; width += 8) {
    await d.page.setViewportSize({ width, height: 768 })
    const heights = await d.page.evaluate((all) => {      // every text once, beside short ones in the other parts
      const strip = document.querySelector('.strip'), spots = Object.keys(all).map((id) => document.querySelector('#' + id + ' dd span')), lists = Object.values(all), out = new Set()
      lists.forEach((list, i) => { spots.forEach((s, k) => { s.textContent = lists[k][0] }); for (const text of list) { spots[i].textContent = text; out.add(strip.getBoundingClientRect().height.toFixed(1)) } }); return [...out]
    }, TEXTS)
    if (heights.length > 1) faults.push(width + ' px: ' + heights.join(' or ') + ' px high')
  }
  assert.deepEqual(faults, [])
  // the usual screens lose nothing to a row that is kept free: one row is enough there
  for (const width of [1366, 1440, 1536, 1600, 1920]) { await d.page.setViewportSize({ width, height: 768 }); const rows = await d.page.evaluate(() => { const e = document.querySelector('#s-pc dd'); return e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight) }); assert.ok(rows < 1.1, width + ' px: ' + rows.toFixed(1) + ' rows') }
  // a very busy processor: the same words as always; the lamp, the title and the text for screen readers say the rest
  await d.page.setViewportSize({ width: 1366, height: 768 }); const line = () => d.page.evaluate(() => { const e = document.getElementById('s-pc'); return [e.querySelector('dd span').textContent.replace(/[\d.]+%/g, '#'), e.querySelector('.mark').dataset.mark, e.title, e.querySelector('.sr').textContent] }), calm = ['processor #, memory #, graphics #', 'good', '', '']
  await d.scene('playing', { tables: 10 }); assert.deepEqual(await line(), calm); d.f.series.cpu = d.f.series.cpu.fill(99); d.f.push(); await d.page.waitForFunction(() => document.querySelector('#s-pc .mark').dataset.mark === 'warn'); assert.deepEqual(await line(), [calm[0], 'warn', 'The processor is very busy.', 'The processor is very busy.']); await d.clean('a very busy processor')
  d.f.series.cpu = d.f.series.cpu.fill(20); d.f.push(); await d.page.waitForFunction(() => document.querySelector('#s-pc .mark').dataset.mark === 'good'); assert.deepEqual(await line(), calm)
})

ui('History in a low window: the page ends below its lists, with the line about the room', { size: { width: 911, height: 512 }, media: STILL, scene: 'playing', tables: 4, setup: (f) => f.advance(160) }, async (d) => {
  await d.tab('history'); await d.page.waitForFunction(() => document.querySelectorAll('[data-kind=decisions] tbody tr').length === 100)
  for (const [width, height] of [[911, 512], [683, 467], [1024, 700], [1366, 600]]) {
    await d.page.setViewportSize({ width, height }); await d.page.waitForTimeout(80); const v = await d.page.evaluate(() => { const page = document.scrollingElement, main = document.getElementById('main'), end = document.getElementById('history-room').getBoundingClientRect().bottom; return { page: page.scrollHeight - page.scrollTop - end, main: main.scrollHeight - main.scrollTop + main.getBoundingClientRect().top - end } })
    assert.ok(v.page < 60 && v.main < 60, width + 'x' + height + ': ' + Math.max(v.page, v.main).toFixed(0) + ' px of nothing below the last line'); if (width > 760) await d.clean(width + 'x' + height + ', history')      // in a narrower window the widest list scrolls sideways in its own box
  }
})

ui('sizes between and beside the usual ones: half a screen, a small laptop, a zoomed page', { size: 'laptop', media: STILL, scene: 'playing', tables: 10 }, async (d) => {
  for (const [width, height] of [[1536, 1640], [1366, 690], [1280, 720], [1101, 800], [2048, 1152], [2560, 1440], [960, 1000]]) {
    await d.page.setViewportSize({ width, height })
    for (const [scene, options] of [['playing', { tables: 10 }], ['held', { tables: 4 }], ['playing', { tables: 1 }], ['idle', {}]]) { await d.scene(scene, options); await d.clean(width + 'x' + height + ', ' + scene) }
  }
})

// ---- charts and the walk through a hand: the square of all hands and the choices to go on with

/** How many of the 13 rows and of the choices are whole in the window with nothing over them, and is the field for an own amount too? */
const inSight = (page) => page.evaluate(() => {
  const whole = (e) => { const r = e.getBoundingClientRect(); return [r.top + 2, r.bottom - 2].every((y) => e.contains(document.elementFromPoint((r.left + r.right) / 2, y))) }, cells = [...document.querySelectorAll('.explorer-square .combo')]
  return { rows: cells.filter((c, i) => i % 13 === 0 && whole(c) && whole(cells[i + 12])).length, choices: [...document.querySelectorAll('.next-move')].filter(whole).length, own: ['explorer-amount', 'explorer-send'].every((id) => whole(document.getElementById(id))) }
})
const toEnd = (page) => page.evaluate(() => { document.querySelector('.explorer-square .combo[data-h="0"]').scrollIntoView({ block: 'end' }) }), toTop = (page) => page.evaluate(() => { for (const e of [document.scrollingElement, document.querySelector('main'), document.querySelector('.explorer-square > .scroll')]) e.scrollTop = 0 })
const explorer = async (d) => { await d.tab('library'); await d.page.click('label:has(input[name=library-view][value=explorer])'); await d.page.locator('.next-move').first().waitFor(); await still(d) }
/** A river with a long way to it, solved: twelve choices, as in the app. */
const solvedRiver = async (d) => {
  const go = async (words) => { await d.page.locator('.next-move', { hasText: words }).first().click(); await still(d) }, deal = async (cards) => { for (const c of cardsIn(cards)) await d.page.click('.deck-card[data-card="' + c + '"]'); await still(d) }
  for (const x of ['Raise to 2.5', 'Fold', 'Call', '7c8h9s', 'Check', 'Bet', 'Call', '2d', 'Check', 'Check', '3d']) await (/^\d/.test(x) ? deal(x) : go(x)); await d.page.click('#explorer-solve'); await d.says('.source', 'solved for this river'); await still(d); assert.equal(await d.page.locator('.next-move').count(), 12)
}
/** Everything that the square can show, with the numbers that have to be asked for first. */
const views = async (d) => { const list = await d.page.locator('#explorer-view option').evaluateAll((l) => l.map((o) => o.value)); for (const x of list.filter((v) => /^(worth|other)$/.test(v))) { await d.page.selectOption('#explorer-view', x); await still(d) } return list }

ui('the square of all hands: whatever it shows, no number stands over a name, and its 13 rows and the choices are in the window', { size: 'laptop', media: STILL, scene: 'library' }, async (d, t) => {
  await explorer(d); const least = { '1280x720': 11, '1366x768': 13, '1536x864': 13, '1920x1080': 13 }, seen = []
  for (const place of ['a chart', 'a solved river']) {
    if (place !== 'a chart') { await d.page.selectOption('#explorer-view', 'do'); await solvedRiver(d) } const list = await views(d), choices = await d.page.locator('.next-move').count(); assert.ok(list.length > 8, String(list))
    for (const [size, rows] of Object.entries(least)) {
      const [width, height] = size.split('x').map(Number), all = []; await d.page.setViewportSize({ width, height })
      for (const view of list) {
        const where = size + ', ' + place + ', ' + view; await d.page.selectOption('#explorer-view', view); await toTop(d.page); await d.clean(where); const now = await inSight(d.page); all.push(now.rows); assert.ok(now.rows >= (place === 'a chart' ? 13 : rows), where + ': only ' + now.rows + ' of 13 rows are in the window'); assert.deepEqual([now.choices, now.own], [choices, true], where)
        await toEnd(d.page); assert.deepEqual(await inSight(d.page), { rows: 13, choices, own: true }, where + ': at the last row not everything is in the window'); if (/^(do|worth)$/.test(view)) await d.clean(where + ', at the last row')
      }
      seen.push(size + ' ' + place + ' ' + Math.min(...all) + (Math.min(...all) < Math.max(...all) ? ' to ' + Math.max(...all) : ''))
    }
  }
  t.diagnostic('whole rows at once: ' + seen.join(', '))
})

ui('the square of all hands in other windows: its last row can be reached, and every choice is still in the window', { size: 'laptop', media: STILL, scene: 'library' }, async (d) => {
  await explorer(d); await solvedRiver(d); await d.page.selectOption('#explorer-view', 'worth'); await still(d)
  for (const [width, height] of [[1101, 700], [1200, 720], [1240, 800], [1366, 640], [1280, 600], [1100, 800], [1024, 700], [911, 512], [683, 467], [2560, 1440], [3072, 1728]]) {
    const where = width + 'x' + height; await d.page.setViewportSize({ width, height }); await d.page.waitForTimeout(80); await toTop(d.page); await d.clean(where); await toEnd(d.page); await d.clean(where + ', at the last row'); const end = await inSight(d.page); assert.deepEqual([end.rows, end.choices], [13, 12], where)
  }
})
