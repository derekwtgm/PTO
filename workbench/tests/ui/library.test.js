'use strict'
// The page "Study library" (docs/design-6.14.md 3 and 4): the frame with its parts and the line of a calculation, and the list of the hands
// with its filters, with what can be done with chosen hands, and with hands from a text. One hand and its review: library-review.test.js.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs')
const { ui, FAILED_REQUEST } = require('./browser.js')

const STILL = { reducedMotion: 'reduce' }, plain = (s) => s.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim()
const rows = async (d) => (await d.page.locator('.kept .open').allInnerTexts()).map(plain), entry = (d, i) => d.page.locator('.kept li').nth(i)
/** Opens the page and waits for the list. */
const open = async (d) => { await d.tab('library'); await d.page.waitForFunction(() => document.querySelector('.kept .open') || document.querySelector('.library-first').checkVisibility()) }
const part = (d, name) => d.page.click('label:has(input[name=library-view][value=' + name + '])')
/** The questions for the list, as the service got them. */
const asked = (d) => d.f.requests.filter((r) => r.name === 'GET /api/library/hands').map((r) => r.query), posted = (d, name) => d.f.requests.filter((r) => r.name === 'POST /api/library/' + name).map((r) => r.body)
const counts = (d, n) => d.page.waitForFunction((x) => document.querySelector('.library-head h2').textContent === x + ' hand' + (x === '1' ? '' : 's'), String(n))

// ---- the frame

ui('six parts: each one is made when it is opened for the first time, and only the open one can be seen', { scene: 'library' }, async (d) => {
  assert.equal(await d.page.locator('.library > *').count(), 0, 'nothing is made before the page is opened'); await open(d)
  assert.deepEqual(await d.page.locator('input[name=library-view]').evaluateAll((l) => l.map((x) => [x.value, x.parentElement.textContent])), [['hands', 'Hands'], ['review', 'Review'], ['explorer', 'Charts & explorer'], ['ranges', 'Ranges'], ['training', 'Training'], ['progress', 'Progress']])
  assert.equal(await d.page.locator('.library > *').count(), 1); let n = 1
  for (const name of ['review', 'explorer', 'ranges', 'training', 'progress']) { await part(d, name); assert.equal(await d.page.locator('.library > *').count(), ++n, name); assert.equal(await d.page.locator('.library > :visible').count(), 1, name); await d.clean(name) }
  await part(d, 'hands'); assert.equal(await d.page.locator('.library > *').count(), n, 'a part is made once'); assert.equal(await d.page.locator('.kept .open').first().isVisible(), true)
  // the part that was open is open again when the page comes back
  await part(d, 'ranges'); await d.tab('help'); await d.tab('library'); assert.equal(await d.page.locator('input[name=library-view]:checked').inputValue(), 'ranges'); assert.match(await d.text('.library > :visible'), /^Your own ranges/)
})

ui('what is calculated: its words, how far it is, Cancel; how it ended is told once', { scene: 'library' }, async (d) => {
  const line = '.library-work', { library } = d.f, begin = (text) => { library.add('review', text, () => text + ' is done.'); d.f.push() }
  library.last = { id: 'job-old', what: 'review', ok: true, text: 'This ended before the window was opened.' }; await open(d); assert.equal(await d.page.locator(line).isVisible(), false, 'old news')
  begin('First work'); await d.says(line, 'First work'); library.work(0.4); d.f.push(); await d.page.waitForFunction(() => Math.abs(document.querySelector('.library-work progress').value - 0.4) < 0.001); await d.clean('a calculation')
  await part(d, 'training'); assert.equal(await d.page.locator(line).isVisible(), true, 'it can be seen in every part')
  library.finish(); d.f.push(); await d.says(line, 'First work is done.'); assert.equal(await d.page.locator(line + ' .mark').getAttribute('data-mark'), 'good'); await d.clean('it is over'); assert.equal(await d.page.locator(line + ' progress').isVisible(), false)
  assert.equal(await d.page.locator('.library-status [role=status]').textContent(), 'First work is done.'); await d.page.click('#library-ended'); assert.equal(await d.page.locator(line).isVisible(), false)
  // it was not possible: the reason; the next work takes its place
  begin('Second work'); await d.says(line, 'Second work'); library.fail('The solver did not answer in time. Please try again.'); d.f.push(); await d.says(line, 'The solver did not answer in time.'); assert.equal(await d.page.locator(line + ' .mark').getAttribute('data-mark'), 'bad')
  begin('Third work'); library.add('review', 'Fourth work', () => 'over'); d.f.push(); await d.says(line, 'Third work')
  await d.page.click('#library-cancel'); await d.says(line, 'Fourth work'); assert.deepEqual(posted(d, 'job/cancel').length, 1); await d.page.click('#library-cancel'); await d.says(line, 'The calculation was cancelled.')
  assert.equal(await d.page.locator(line + ' .mark').getAttribute('data-mark'), 'info', 'what the user wanted is no fault'); assert.equal(library.job, null)
  library.problem = 'A part of the library could not be read. It was put aside.'; d.f.push(); await d.says('.library-status .problem', 'It was put aside.'); await d.clean('a problem')
})

ui('Esc closes what is open first, and only the next press stops', { scene: 'library-playing', tables: 2 }, async (d) => {
  await open(d); const esc = () => d.page.keyboard.press('Escape'), stops = () => d.posts().filter((p) => /emergency/.test(p)).length
  await d.page.click('#library-add'); assert.equal(await d.$('add-text').isVisible(), true); await esc(); assert.equal(await d.$('add-text').isVisible(), false); assert.equal(await d.page.evaluate(() => document.activeElement.id), 'library-add'); assert.equal(stops(), 0)
  await entry(d, 0).locator('input').check(); await d.page.click('.library-tools .btn.quiet'); await d.says('.asking:not([hidden])', 'Delete 1 hand?'); await esc(); assert.equal(await d.page.locator('.library-tools .asking').isVisible(), false); assert.equal(stops(), 0)
  await esc(); await d.says('#s-play dd', 'Emergency stop'); assert.equal(stops(), 1)
})

ui('the same state writes nothing, in every part', { scene: 'library' }, async (d) => {
  await open(d); d.f.library.add('review', 'Work', () => 'Done.'); d.f.push(); await d.says('.library-work', 'Work'); await d.page.waitForTimeout(500)
  await d.page.evaluate(() => { window.seen = []; new MutationObserver((l) => window.seen.push(...l.map((m) => m.type + ' ' + (m.attributeName || '') + ' ' + (m.target.className || m.target.parentElement?.className || m.target.tagName)))).observe(document.querySelector('#p-library'), { subtree: true, childList: true, attributes: true, characterData: true }) })
  for (const name of ['hands', 'review', 'explorer', 'ranges', 'training', 'progress']) {
    await part(d, name); await d.page.waitForTimeout(300); await d.page.evaluate(() => { window.seen = [] })
    for (let i = 0; i < 4; i++) { d.f.rev++; d.f.push(); await d.drawn() }
    assert.deepEqual(await d.page.evaluate(() => window.seen), [], name)
  }
})
