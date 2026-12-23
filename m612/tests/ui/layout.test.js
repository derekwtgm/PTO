'use strict'
// Layout at the three window sizes with 1, 2, 4, 6, 8 and 10 tables, in every situation and on every page: nothing overlaps,
// nothing is cut off, nothing scrolls sideways, every text has a contrast of at least 4.5 : 1, every control has a name.
//   node --test tests/ui/layout.test.js
const assert = require('node:assert/strict'), { ui, SIZES } = require('./browser.js')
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
    for (const [scene, options] of [['checking', { tables: 10 }], ['held-two', { tables: 10 }], ['held', { tables: 4 }], ['paused', { tables: 6 }], ['paused-check', { tables: 8 }], ['paused-all-held', { tables: 10 }], ['paused-solver', { tables: 2 }], ['emergency', { tables: 10 }], ['stopped', { tables: 4 }], ['idle', {}], ['emergency-idle', {}], ['solver-blocked', {}], ['files-damaged', {}], ['restarted', {}]]) {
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
    await all('performance', [['playing', { tables: 10 }], ['idle'], ['no-gpu', { tables: 4 }, async () => { for (const s of await d.page.locator('.as-table summary').all()) if (await s.isVisible()) await s.click(); await d.page.waitForTimeout(100) }]])
    const rows = () => d.page.waitForFunction(() => document.querySelectorAll('[data-kind=decisions] tbody tr').length > 20)
    await d.tab('play'); await d.scene('playing', { tables: 10 }); await d.tab('history'); await rows(); await d.clean(name + ', history')
    await d.page.click('#history-filter label >> nth=3'); await d.page.waitForFunction(() => /at table 3/.test(document.querySelector('#p-history').textContent)); await d.clean(name + ', history of table 3')
    await all('platform', [['platform-playing'], ['platform-waiting'], ['platform-error'], ['idle']])
    await all('study', [['idle'], ['study-starting'], ['study-running'], ['study-failed']])
    await all('repair', [['check-problem'], ['check-done'], ['check-running'], ['check-cancelled'], ['files-damaged'], ['files-changed'], ['files-repairing'], ['files-restored'], ['no-launcher'], ['disk-full', { tables: 2 }], ['restarted'], ['idle']])
    await all('help', [['idle']])
  })
}

ui('sizes between and beside the usual ones: half a screen, a small laptop, a zoomed page', { size: 'laptop', media: STILL, scene: 'playing', tables: 10 }, async (d) => {
  for (const [width, height] of [[1536, 1640], [1366, 690], [1280, 720], [2048, 1152], [2560, 1440], [960, 1000]]) {
    await d.page.setViewportSize({ width, height })
    for (const [scene, options] of [['playing', { tables: 10 }], ['held', { tables: 4 }], ['playing', { tables: 1 }], ['idle', {}]]) { await d.scene(scene, options); await d.clean(width + 'x' + height + ', ' + scene) }
  }
})
