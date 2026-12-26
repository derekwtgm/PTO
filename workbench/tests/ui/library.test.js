'use strict'
// The page "Study library" (docs/design-6.14.md 3 and 4): the frame with its parts and the line of a calculation, and the list of the hands
// with its filters, with what can be done with chosen hands, and with hands from a text. One hand and its review: library-review.test.js.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { registerHooks } = require('node:module'), { isDeepStrictEqual } = require('node:util')
const browser = require('./browser.js'), { FAILED_REQUEST } = browser, { until, still } = require('./library-service.js')

registerHooks({ load: (url, about, next) => next(url, url.includes('/app/ui/') ? { ...about, format: 'module' } : about) })

const STILL = { reducedMotion: 'reduce' }, plain = (s) => s.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim()
/** Without movement: the strict reader measures colours, and a button that can be pressed again must not be caught in the middle of its change. */
const ui = (name, options, run) => browser.ui(name, { media: STILL, ...options }, run)
const rows = async (d) => (await d.page.locator('.hand-list .open').allInnerTexts()).map(plain), entry = (d, i) => d.page.locator('.hand-list li').nth(i)
/** Opens the page and waits for the list. */
const open = async (d) => { await d.tab('library'); await d.page.waitForFunction(() => document.querySelector('.hand-list .open') || document.querySelector('.library-first').checkVisibility()) }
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
  await part(d, 'hands'); assert.equal(await d.page.locator('.library > *').count(), n, 'a part is made once'); assert.equal(await d.page.locator('.hand-list .open').first().isVisible(), true)
  // the part that was open is open again when the page comes back
  await part(d, 'ranges'); await d.tab('help'); await d.tab('library'); assert.equal(await d.page.locator('input[name=library-view]:checked').inputValue(), 'ranges'); assert.equal(await d.page.locator('.library > .range-part').isVisible(), true)
})

ui('what is calculated: its words, how far it is, Cancel; how it ended is told once', { scene: 'library', setup: (f) => { f.library.last = { id: 'job-old', what: 'review', ok: true, text: 'This ended before the window was opened.' } } }, async (d) => {
  const line = '.library-work', { library } = d.f, begin = (text) => { library.add('compare', text, () => {}); d.f.push() }
  await open(d); d.f.push(); await d.drawn(); assert.equal(await d.page.locator(line).isVisible(), false, 'old news')
  begin('First work'); await d.says(line, 'First work'); library.work(0.4); d.f.push(); await d.page.waitForFunction(() => Math.abs(document.querySelector('.library-work progress').value - 0.4) < 0.001); await d.clean('a calculation')
  await part(d, 'training'); assert.equal(await d.page.locator(line).isVisible(), true, 'it can be seen in every part')
  library.finish(); d.f.push(); await d.says(line, 'Finished: first work.'); assert.equal(await d.page.locator(line + ' .mark').getAttribute('data-mark'), 'good'); await d.clean('it is over'); assert.equal(await d.page.locator(line + ' progress').isVisible(), false)
  assert.equal(await d.page.locator('.library-status [role=status]').textContent(), 'Finished: first work.'); await d.page.click('#library-ended'); assert.equal(await d.page.locator(line).isVisible(), false)
  // it was not possible: the reason; the next work takes its place
  begin('Second work'); await d.says(line, 'Second work'); library.fail('The solver did not answer in time. Please try again.'); d.f.push(); await d.says(line, 'The solver did not answer in time.'); assert.equal(await d.page.locator(line + ' .mark').getAttribute('data-mark'), 'bad')
  begin('Third work'); library.add('compare', 'Fourth work', () => {}); d.f.push(); await d.says(line, 'Third work')
  await d.page.click('#library-cancel'); await d.says(line, 'Fourth work'); assert.deepEqual(posted(d, 'job/cancel').length, 1); await d.page.click('#library-cancel'); await d.says(line, 'Cancelled: fourth work.')
  assert.equal(await d.page.locator(line + ' .mark').getAttribute('data-mark'), 'info', 'what the user wanted is no fault'); assert.equal(library.job, null)
  // a calculation that takes its time to end: it is told, and there is nothing more to press
  library.slow = true; begin('Fifth work'); await d.page.click('#library-cancel'); await d.says(line, 'Cancelling'); assert.equal(await d.$('library-cancel').isDisabled(), true); await d.clean('cancelling'); library.over(false, 'Cancelled: fifth work.', true); d.f.push(); await d.says(line, 'Cancelled: fifth work.'); assert.equal(await d.page.locator(line + ' .mark').getAttribute('data-mark'), 'info')
  library.problem = 'A part of the library could not be read. It was put aside.'; d.f.push(); await d.says('.library-status .problem', 'It was put aside.'); await d.clean('a problem')
})

ui('an app without the study library, or with a damaged one: the page says so and asks for nothing, and everything else works', { scene: 'history' }, async (d) => {
  const about = () => d.f.requests.filter((r) => r.name.includes('/api/library')).length, lost = 'The study library could not be loaded. Press "Repair files". The tables still work.'
  for (const [library, words] of [[undefined, 'Open "Check & repair" and press "Repair files". Everything else works.'], [null, 'Open "Check & repair"'], [{ hands: 0, rev: 0, job: null, last: null, problem: lost }, lost]]) {
    d.f.patch = (x) => ({ ...x, library }); d.f.push(); await d.tab('library'); await d.says('.library-status .problem', words); assert.equal(await d.page.locator('#p-library .toolbar, .library').filter({ visible: true }).count(), 0); await d.clean('no library')
    await d.tab('history'); await d.page.click('label:has(input[name=history-view][value=replay])'); await d.page.click('.hands .hand >> nth=0'); await d.page.locator('.player').waitFor(); assert.equal(await d.$('replay-keep').isVisible(), false, 'a hand cannot be kept'); await d.clean('the history without a library')
  }
  assert.equal(about(), 0)
  // the files were repaired: it is there without opening the page again
  await d.tab('library'); d.f.patch = null; d.f.library.fill(3); d.f.push(); await d.page.locator('.library-list').waitFor(); await counts(d, 3); assert.equal(await d.page.locator('.library-status .problem').isVisible(), false); await d.tab('history'); assert.equal(await d.$('replay-keep').isVisible(), true)
})

ui('Esc closes what is open first, and only the next press stops', { scene: 'library-playing', tables: 2 }, async (d) => {
  await open(d); const esc = () => d.page.keyboard.press('Escape'), stops = () => d.posts().filter((p) => /emergency/.test(p)).length
  await d.page.click('#library-add'); assert.equal(await d.$('add-text').isVisible(), true); await esc(); assert.equal(await d.$('add-text').isVisible(), false); assert.equal(await d.page.evaluate(() => document.activeElement.id), 'library-add'); assert.equal(stops(), 0)
  await entry(d, 0).locator('input').check(); await d.page.click('.library-tools .btn.quiet'); await d.says('.asking:not([hidden])', 'Delete 1 hand?'); await esc(); assert.equal(await d.page.locator('.library-tools .asking').isVisible(), false); assert.equal(stops(), 0)
  await esc(); await d.says('#s-play dd', 'Emergency stop'); assert.equal(stops(), 1)
})

ui('the same state writes nothing, in every part', { scene: 'library' }, async (d) => {
  await open(d); d.f.library.add('review', 'Work', () => 'Done.'); d.f.push(); await d.says('.library-work', 'Work'); await still(d)
  await d.page.evaluate(() => { window.seen = []; new MutationObserver((l) => window.seen.push(...l.map((m) => m.type + ' ' + (m.attributeName || '') + ' ' + (m.target.className || m.target.parentElement?.className || m.target.tagName)))).observe(document.querySelector('#p-library'), { subtree: true, childList: true, attributes: true, characterData: true }) })
  for (const name of ['hands', 'review', 'explorer', 'ranges', 'training', 'progress']) {
    await part(d, name); await still(d); await d.page.evaluate(() => { window.seen = [] })
    for (let i = 0; i < 4; i++) { d.f.rev++; d.f.push(); await d.drawn() }
    assert.deepEqual(await d.page.evaluate(() => window.seen), [], name)
  }
})

ui('a jump to another part begins at its top, also where the whole page scrolls', { scene: 'library' }, async (d) => {
  await open(d); await part(d, 'explorer'); await part(d, 'hands'); await entry(d, 0).locator('.open').click(); await d.page.locator('.deed').first().click(); const top = (where) => d.page.locator(where).evaluate((x) => x.getBoundingClientRect().top)
  for (const [width, height] of [[911, 512], [1024, 768], [1366, 768]]) { await d.page.setViewportSize({ width, height }); await part(d, 'review'); await d.page.locator('.deed-more:visible').getByRole('button', { name: 'What to do with every hand here' }).click(); await d.page.locator('.explorer-part').waitFor(); await still(d); const menu = await top('#p-library > .toolbar'), at = await top('.explorer-part'); assert.ok(menu > 0 && at > menu && at < height / 2, 'in ' + width + ' x ' + height + ': ' + [menu, at]) }
})

// ---- the list

ui('a hand in the list: star, cards, position, result, cards on the table, pot, tags and the largest mistake', { scene: 'library' }, async (d) => {
  await open(d); await counts(d, 64); const list = d.f.library.hands, shown = await rows(d), num = (x) => (x < 0 ? '−' : x > 0 ? '+' : '') + Math.abs(x).toFixed(2); assert.equal(shown.length, 50)
  for (const [i, h] of list.slice(0, 50).entries()) {
    const s = d.f.library.summary(h), text = shown[i]
    if (h.title) assert.ok(text.includes(h.title), text); assert.ok(text.includes(plain(h.text)), text); assert.ok(text.includes('Pot ' + s.potBB.toFixed(1) + ' BB'), text); assert.ok(text.includes(h.kind === 'cash' ? 'Cash game' : 'Tournament'), text); assert.ok(text.includes(h.players.length + ' players'), text)
    assert.ok(text.includes({ simulator: 'Simulator', you: 'Played by you', import: 'Added from a text' }[h.origin]), text); for (const t of h.tags) assert.ok(text.includes('#' + t), text)
    assert.ok(text.includes('Result ' + (s.hero ? num(s.hero.resultBB) + ' BB' : '–')), text); assert.ok(text.includes('Largest mistake ' + (s.loss === null ? 'not reviewed' : s.loss < 0.005 ? 'none' : s.loss.toFixed(2) + ' BB')), text)
    assert.equal(await entry(d, i).locator('.mine .card').count(), s.hero ? 2 : 0); assert.equal(await entry(d, i).locator('.shared .card').count(), h.board.length); if (s.hero) assert.ok(text.includes(s.hero.position), text)
    assert.equal(await entry(d, i).locator('.star').getAttribute('aria-pressed'), String(h.star))
  }
  assert.ok(list.some((h) => h.review) && shown.some((x) => /mistake \d/.test(x)), 'one of them was reviewed')
  // the star is set and taken back in the list
  const star = entry(d, 0).locator('.star'); assert.equal(await star.getAttribute('aria-pressed'), 'false'); await star.click(); await d.page.waitForFunction(() => document.querySelector('.hand-list .star').getAttribute('aria-pressed') === 'true'); assert.deepEqual(posted(d, 'hand/change'), [{ id: list[0].id, star: true }]); assert.equal(list[0].star, true)
  await star.click(); await d.page.waitForFunction(() => document.querySelector('.hand-list .star').getAttribute('aria-pressed') === 'false'); assert.equal(list[0].star, false)
})

ui('search and filters: the service is asked for exactly this, the chips can be taken away, "Clear the filters" clears everything', { scene: 'library' }, async (d) => {
  await open(d); await counts(d, 64); const { library } = d.f, last = () => { const { limit, ...q } = asked(d).at(-1); assert.equal(limit, '50'); return q }, now = async (q) => { const n = library.wanted(new URLSearchParams(q)).length, got = () => { const { from, ...x } = last(); return x }, want = { sort: 'newest', ...q }; for (let i = 0; i < 400 && !isDeepStrictEqual(got(), want); i++) await d.page.waitForTimeout(25); assert.deepEqual(got(), want); await counts(d, n); return n }
  assert.equal(await d.$('library-clear').isVisible(), false); const before = asked(d).length; await d.$('library-text').pressSequentially('look at', { delay: 15 }); assert.ok(await now({ text: 'look at' }) > 2); assert.ok(asked(d).length - before < 5, 'typing does not ask for every letter'); await d.says('.library-filter summary', 'Filters (1 chosen)')
  await d.page.click('#library-clear'); await counts(d, 64); assert.equal(await d.$('library-text').inputValue(), ''); assert.equal(await d.page.evaluate(() => document.activeElement.id), 'library-text')
  // marks with their numbers, several at once
  const marks = await d.page.locator('#library-mark optgroup').evaluateAll((l) => l.map((g) => [g.label, [...g.children].map((o) => o.textContent)])); assert.deepEqual(marks.map(([g]) => g).sort(), ['End of the hand', 'Kind of pot', 'Last street', 'Position'])
  const down = library.marks.find((m) => m.id === 'showdown'); assert.ok(marks.flatMap(([, l]) => l).includes('Showdown (' + down.hands + ')')); const place = library.marks.find((m) => m.group === 'Position')
  const first = (id) => d.page.locator('#library-' + id + ' option').first().textContent(); assert.deepEqual([await first('mark'), await first('tag')], ['Any mark', 'Any tag'])
  await d.page.selectOption('#library-mark', 'showdown'); await now({ mark: 'showdown' }); assert.deepEqual([await first('mark'), await first('tag')], ['One more mark', 'Any tag']); await d.page.selectOption('#library-mark', place.id); await now({ mark: 'showdown,' + place.id }); assert.deepEqual((await d.page.locator('.chip').allInnerTexts()).map(plain), ['Showdown', place.name]); assert.equal(await d.page.locator('#library-mark option[value=showdown]').count(), 0, 'a chosen mark is not offered again')
  await d.page.selectOption('#library-tag', 'river'); await now({ mark: 'showdown,' + place.id, tag: 'river' }); await d.clean('filters'); await d.page.getByRole('button', { name: 'Take away the mark Showdown' }).click(); await now({ mark: place.id, tag: 'river' }); await d.page.click('#library-clear'); await now({})
  for (const [id, value, q] of [['kind', 'cash', { kind: 'cash' }], ['origin', 'import', { origin: 'import' }], ['loss', '0.5', { loss: '0.5' }]]) { await d.page.selectOption('#library-' + id, value); await now(q); await d.page.selectOption('#library-' + id, ''); await now({}) }
  assert.ok(await d.page.locator('#library-origin option', { hasText: 'Added from a text (' + library.hands.filter((h) => h.origin === 'import').length + ')' }).count() === 1)
  await d.page.click('.switch:has(#library-star)'); await now({ star: '1' }); await d.page.click('.switch:has(#library-star)'); await now({})
  const day = new Date().setHours(0, 0, 0, 0); await d.page.selectOption('#library-days', '1'); await until(() => Number(last().from) === day); await d.says('.library-filter summary', 'Filters (1 chosen)'); await d.page.selectOption('#library-days', '7'); await until(() => Number(last().from) === new Date(day).setDate(new Date(day).getDate() - 6))
  await d.page.click('#library-clear'); await now({}); await d.$('library-text').fill('nothing like this'); await counts(d, 0); await d.says('.library-list .empty', 'No hand fits these filters.'); assert.equal(await d.page.locator('.library-tools').isVisible(), false); await d.clean('no hand fits')
})

ui('what stands in the search field counts at once, however quickly the next button is pressed; a chosen mark keeps its name when no hand has it any more', { scene: 'library' }, async (d) => {
  await open(d); await counts(d, 64); const { library } = d.f, wanted = (q) => library.wanted(new URLSearchParams(q)).map((h) => h.id)
  /** Writes into the search field and does something else in the same moment. */
  const quick = (words, id, value) => d.page.evaluate(([words, id, value]) => { const f = document.querySelector('#library-text'), x = document.getElementById(id); f.focus(); f.value = words; f.dispatchEvent(new Event('input', { bubbles: true })); x.focus(); if (value === undefined) x.click(); else { x.value = value; x.dispatchEvent(new Event('change', { bubbles: true })) } }, [words, id, value])
  const [file] = await Promise.all([d.page.waitForEvent('download'), quick('look at', 'library-save-json')]); assert.deepEqual(fs.readFileSync(await file.path(), 'utf8').split('\n').filter(Boolean), wanted({ text: 'look at' })); await counts(d, wanted({ text: 'look at' }).length)
  await d.page.click('#library-clear'); await counts(d, 64); await quick('look at', 'library-kind', 'cash'); await counts(d, wanted({ text: 'look at', kind: 'cash' }).length); await still(d); assert.equal(await d.$('library-text').inputValue(), 'look at'); assert.deepEqual([asked(d).at(-1).text, asked(d).at(-1).kind], ['look at', 'cash'])
  await d.page.click('#library-clear'); await counts(d, 64); const place = library.marks.find((m) => m.group === 'Position'), names = async () => (await d.page.locator('.chip').allInnerTexts()).map(plain); await d.page.selectOption('#library-mark', place.id); await counts(d, place.hands); assert.deepEqual(await names(), [place.name]); library.hands = library.hands.filter((h) => !wanted({ mark: place.id }).includes(h.id)); library.changed(); d.f.push(); await counts(d, 0); assert.ok(!library.marks.some((m) => m.id === place.id)); assert.deepEqual(await names(), [place.name])
})
ui('the question about deleting belongs to the hands it speaks of: when others are chosen it goes, and nothing is deleted', { scene: 'library' }, async (d) => {
  await open(d); await counts(d, 64); const { library } = d.f, ask = d.page.locator('.library-tools .btn.quiet'), box = d.page.locator('.library-tools .asking'); await entry(d, 0).locator('input').check(); await ask.click(); await d.says('.library-tools .asking', 'Delete 1 hand? This cannot be undone.')
  await entry(d, 1).locator('input').check(); assert.equal(await box.isVisible(), false); await ask.click(); await d.says('.library-tools .asking', 'Delete 2 hands?'); library.changed(); d.f.push(); await still(d); assert.equal(await box.isVisible(), true, 'the same two hands are chosen'); await d.page.check('#library-all'); assert.equal(await box.isVisible(), false); assert.equal(library.hands.length, 64); assert.equal(posted(d, 'hand/delete').length, 0)
})

test('the last days are days of the calendar, also when the clocks change in between', async () => {
  const { since } = await import('../../app/ui/library.js'), { TZ } = process.env, first = (days, ...now) => { const t = new Date(since(days, new Date(...now))); return [t.getFullYear(), t.getMonth() + 1, t.getDate(), t.getHours(), t.getMinutes()].join(' ') }
  try {
    process.env.TZ = 'Europe/Berlin'; assert.equal(new Date(2024, 3, 1) - new Date(2024, 2, 31), 23 * 36e5, 'here the clocks change on 31 March 2024')
    assert.equal(first(1, 2024, 3, 2, 0, 0), '2024 4 2 0 0'); assert.equal(first(7, 2024, 3, 2, 15), '2024 3 27 0 0'); assert.equal(first(7, 2024, 9, 28, 23, 59), '2024 10 22 0 0'); assert.equal(first(30, 2024, 2, 1), '2024 2 1 0 0'); assert.equal(first(365, 2025, 5, 1, 9), '2024 6 2 0 0')
  } finally { if (TZ === undefined) delete process.env.TZ; else process.env.TZ = TZ }
})

ui('the order of the list, and pages of fifty hands', { scene: 'library', config: { hands: 120 } }, async (d) => {
  await open(d); await counts(d, 120); const ids = () => d.page.locator('.hand-list li').evaluateAll((l) => l.map((x) => x.dataset.key)), { library } = d.f, want = (sort, from = 0) => library.wanted(new URLSearchParams({ sort })).slice(from, from + 50).map((h) => h.id), here = (list) => d.page.waitForFunction((x) => [...document.querySelectorAll('.hand-list li')].map((n) => n.dataset.key).join() === x, list.join())
  assert.deepEqual(await d.page.locator('#library-sort option').evaluateAll((l) => l.map((o) => o.value)), ['newest', 'oldest', 'added', 'pot', 'won', 'lost', 'loss'])
  for (const sort of ['oldest', 'added', 'pot', 'won', 'lost', 'loss', 'newest']) { await d.page.selectOption('#library-sort', sort); await here(want(sort)) }
  const place = (text) => d.says('.library-head .row .label', text), press = (what) => d.page.click('#library-' + what); await place('1 to 50'); assert.equal(await d.$('library-back').isDisabled(), true)
  await press('next'); await place('51 to 100'); await here(want('newest', 50)); await press('next'); await place('101 to 120'); assert.equal((await ids()).length, 20); assert.equal(await d.$('library-next').isDisabled(), true); await d.clean('the last page')
  // everything on the last page is deleted: the page before it is shown. What was chosen on another page is not chosen any more.
  await d.page.check('#library-all'); await d.says('.library-tools .tick', '20 hands chosen'); await press('back'); await place('51 to 100'); await d.says('.library-tools .tick', 'Choose all on this page'); await press('next'); await place('101 to 120')
  await d.page.check('#library-all'); await d.page.click('.library-tools .btn.quiet'); await d.says('.asking:not([hidden])', 'Delete 20 hands? This cannot be undone.'); await d.page.locator('.library-tools .asking .btn', { hasText: 'Delete' }).click(); await counts(d, 100); await place('51 to 100'); assert.equal(library.hands.length, 100)
  await d.page.selectOption('#library-sort', 'pot'); await place('1 to 50')
})

ui('chosen hands: review, delete with a question, and the keyboard keeps its place', { scene: 'library' }, async (d) => {
  await open(d); await counts(d, 64); const { library } = d.f, [a, b, c] = library.hands.map((h) => h.id), acts = d.page.locator('.library-tools > .row').first(); assert.equal(await acts.isVisible(), false, 'nothing is chosen')
  await entry(d, 0).locator('input').check(); await entry(d, 2).locator('input').check(); await d.says('.library-tools .tick', '2 hands chosen'); assert.equal(await d.$('library-all').evaluate((x) => x.indeterminate), true); await d.clean('two chosen')
  await d.page.click('#library-review'); await d.says('.library-work', 'Reviewing 2 hands'); assert.deepEqual(posted(d, 'review'), [{ ids: [a, c], seat: 'hero' }]); library.finish(); d.f.push(); await d.says('.library-work', 'Finished: reviewing 2 hands.'); await d.page.waitForFunction(() => !/not reviewed/.test(document.querySelector('.hand-list li').textContent)); assert.ok(!(await rows(d))[0].includes('not reviewed'))
  // some of them cannot be judged: which reasons there were is told, also when the user is in another part by then
  await still(d); library.hands[2].hero = null; await d.page.click('#library-review'); await d.says('.library-work', 'Reviewing 2 hands'); await part(d, 'ranges'); library.finish(); d.f.push(); await d.says('.library-work', 'Finished: reviewing 2 hands. 1 hand was left out. This hand does not say which player you were. Choose a player first.'); await d.clean('one was left out')
  // a hand that was only watched says of nobody that it was the user: everybody whose cards are known is judged there
  await part(d, 'hands'); library.changed(); d.f.push(); await d.page.waitForFunction(() => document.querySelectorAll('.hand-list li')[2].querySelector('.seat-name').textContent === ''); const before = posted(d, 'review').length; await d.page.click('#library-review'); await until(() => posted(d, 'review').length === before + 2); assert.deepEqual(posted(d, 'review').slice(before), [{ ids: [a], seat: 'hero' }, { ids: [c], seat: 'all' }]); await d.says('.library-work', 'Reviewing a hand'); while (library.job) library.finish(); d.f.push(); await d.says('.library-work', /Finished: reviewing a hand\.$/); assert.equal(library.hands[2].review.seat, 'all')
  assert.equal(await entry(d, 0).locator('input').isChecked(), true, 'they stay chosen')
  // tables that play come first, and the line says so
  await d.page.click('#library-review'); await d.says('.library-work', /^Reviewing [^.]*$/); d.f.patch = (s) => { s.session.state = 'running' }; d.f.push(); await d.says('.library-work', /\. This takes longer while tables are playing\.\s*Cancel$/); d.f.patch = null; while (library.job) library.finish(); d.f.push(); await d.says('.library-work', /Finished: [^.]*\.$/)
  await d.page.locator('.library-tools .btn.quiet').focus(); await d.page.keyboard.press('Enter'); await d.says('.asking:not([hidden])', 'Delete 2 hands?'); assert.equal(await d.page.evaluate(() => document.activeElement.textContent), 'Keep'); await d.page.keyboard.press('Enter'); assert.equal(library.hands.length, 64)
  await d.page.keyboard.press('Enter'); await d.page.keyboard.press('Shift+Tab'); await d.page.keyboard.press('Enter'); await counts(d, 62); assert.deepEqual(posted(d, 'hand/delete'), [{ ids: [a, c] }]); assert.equal(library.hands[0].id, b); assert.equal(await d.page.evaluate(() => document.activeElement.className), 'open', 'the focus stands on the list'); assert.equal(await acts.isVisible(), false)
})

ui('the list with the keyboard: one stop, up and down through the hands, left and right to star and box', { scene: 'library' }, async (d) => {
  await open(d); await counts(d, 64); const at = () => d.page.evaluate(() => { const e = document.activeElement, li = e.closest('.hand-list li'); return li ? [[...li.parentElement.children].indexOf(li), e.className || e.type] : e.id || e.tagName }), key = (k) => d.page.keyboard.press(k)
  assert.equal(await d.page.locator('.hand-list :is(input, button):not([tabindex])').count(), 1); await d.$('library-save-json').focus(); await key('Tab'); assert.deepEqual(await at(), [0, 'open']); await key('Tab'); assert.equal(await d.page.evaluate(() => !!document.activeElement.closest('.hand-list')), false, 'one stop'); await key('Shift+Tab')
  for (const [k, want] of [['ArrowDown', [1, 'open']], ['ArrowLeft', [1, 'star']], ['ArrowDown', [2, 'star']], ['ArrowLeft', [2, 'checkbox']], ['ArrowLeft', [2, 'checkbox']], ['End', [49, 'checkbox']], ['Home', [0, 'checkbox']], ['ArrowRight', [0, 'star']], ['ArrowUp', [0, 'star']]]) { await key(k); assert.deepEqual(await at(), want, k) }
  await key('ArrowLeft'); await key('Space'); await d.says('.library-tools .tick', '1 hand chosen'); await key('ArrowRight'); await key('ArrowRight'); const { id } = d.f.library.hands[0]; await key('Enter'); await d.page.waitForFunction(() => document.querySelector('input[name=library-view]:checked').value === 'review'); assert.ok(id)
})

ui('files: the chosen hands, or everything the filters show, in three forms', { scene: 'library' }, async (d) => {
  await open(d); await counts(d, 64); const { library } = d.f, file = async (form) => { const [got] = await Promise.all([d.page.waitForEvent('download'), d.page.click('#library-save-' + form)]); return { name: got.suggestedFilename(), ids: fs.readFileSync(await got.path(), 'utf8').split('\n').filter(Boolean) } }
  const everything = await file('json'); assert.equal(everything.name, 'EightMax-hands.json'); assert.deepEqual(everything.ids, library.hands.map((h) => h.id)); await d.says('.library-tools .fine', 'EightMax-hands.json was saved in your Downloads folder.')
  await d.page.selectOption('#library-origin', 'import'); await counts(d, library.hands.filter((h) => h.origin === 'import').length); const csv = await file('csv'); assert.equal(csv.name, 'EightMax-hands.csv'); assert.deepEqual(csv.ids, library.hands.filter((h) => h.origin === 'import').map((h) => h.id))
  await entry(d, 1).locator('input').check(); const text = await file('text'); assert.equal(text.name, 'EightMax-hands.txt'); assert.deepEqual(text.ids, [csv.ids[1]])
})
ui('a file that breaks off in the middle is not saved, and the page says so', { scene: 'library', allow: FAILED_REQUEST }, async (d) => {
  await open(d); await counts(d, 64); let files = 0; d.page.on('download', () => files++); const answer = d.f.answer.bind(d.f), half = (whole) => async (req, res) => { if (!req.url.includes('/library/export')) return answer(req, res); res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': 'attachment; filename="EightMax-hands.json"' }); res.write('{"hands":[\n' + 'x'.repeat(1e5)); setTimeout(() => (whole ? res.end() : res.destroy()), 100) }
  d.f.answer = half(false); await d.page.click('#library-save-json'); await d.says('#notes', 'The app did not answer. Please try again in a moment.'); await still(d); assert.equal(files, 0); assert.equal(await d.text('.library-tools .fine'), ''); d.f.answer = half(true); await d.page.click('#library-save-json'); await d.says('.library-tools .fine', 'EightMax-hands.json was saved'); await until(() => files === 1); d.f.answer = answer
})

// ---- hands from a text, the empty library, the page History

ui('hands from a text: what was added, what was there already, what could not be read and why', { scene: 'library', allow: FAILED_REQUEST }, async (d) => {
  await open(d); await counts(d, 64); await d.page.click('#library-add'); assert.equal(await d.page.evaluate(() => document.activeElement.id), 'add-text'); assert.equal(await d.page.locator('.library-list').isVisible(), false); await d.clean('the text'); assert.match(plain(await d.text('#add-hint')), /Files with hands that this app has saved can be read again too, also those of version 6\.4 to 6\.6\. Only no-limit hold'em with 2 to 8 players can be added, and somebody must have paid the small blind\.$/)
  await d.page.click('#add-send'); await d.says('#add-problem', 'Paste the text of a finished hand first, or choose a file.'); assert.equal(posted(d, 'import').length, 0); assert.equal(await d.$('add-text').getAttribute('aria-invalid'), 'true')
  await d.page.fill('#add-text', 'hand\nsame\nnot a hand\nhand\n\nnothing either'); await d.page.click('#add-send'); await d.says('.library-add .note', '2 hands were added, 1 hand was in the library already and 2 parts of the text could not be used.')
  assert.deepEqual((await d.page.locator('.left-out li').allInnerTexts()).map(plain), ['Line 3 This is not the beginning of a hand.', 'Line 6 This is not the beginning of a hand.']); await d.clean('the result'); assert.notEqual(await d.$('add-text').inputValue(), '', 'what could not be read can be corrected')
  await d.page.fill('#add-text', 'hand'); await d.page.click('#add-send'); await d.says('.library-add .note', '1 hand was added.'); assert.equal(await d.page.locator('.left-out li').count(), 0); assert.equal(await d.$('add-text').inputValue(), '')
  await d.page.fill('#add-text', '\n\n .\n'); d.f.library.read = () => ({}); await d.page.click('#add-send'); await d.says('.library-add .note', 'No hand was found in this text.'); assert.notEqual(await d.$('add-text').inputValue(), ''); assert.equal(await d.$('add-show').isVisible(), false); delete d.f.library.read
  d.f.library.refuse['POST /api/library/import'] = 'The library is full. Delete hands that you do not need any more.'; await d.page.click('#add-send'); await d.says('#add-problem', 'The library is full.'); await d.says('.library-add .problem', 'The library is full.'); d.f.library.refuse = {}
  await d.page.fill('#add-text', 'hand'); await d.page.click('#add-send'); await d.page.click('#add-show'); await counts(d, 68); assert.equal(await d.$('library-sort').inputValue(), 'added'); await d.says('.hand-list li:first-child', 'Added from a text')
})

ui('what the user should know about hands from a text stands under the result, once for each kind, also for several files', { scene: 'library' }, async (d) => {
  const raises = 'The raises in this text can be meant in more than one way. Please compare the pot.', told = async () => (await d.page.locator('#add-remarks li').allInnerTexts()).map(plain), some = (name, text) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(text) })
  await open(d); await counts(d, 64); await d.page.click('#library-add'); await d.page.fill('#add-text', 'hand\nhand?'); await d.page.click('#add-send'); await d.says('.library-add .note', '2 hands were added.'); assert.deepEqual(await told(), ['Line 2 ' + raises]); await d.clean('a remark'); assert.equal(await d.$('add-text').inputValue(), '', 'nothing has to be corrected')
  const read = d.f.library.read.bind(d.f.library); d.f.library.read = (text) => { const got = read(text); return { ...got, notes: [...(got.notes || []), ...(text.includes('same') ? [{ about: 'zone', text: 'The time zone is not known.', hands: 3, line: 1 }, { about: 'odd' }] : [])] } }
  await d.page.setInputFiles('#add-file', [some('one.txt', 'hand\n'), some('two.txt', 'hand\n\nhand?\nhand?\n'), some('three.txt', 'hand?\nsame\nno\n')]); await d.says('.library-add .note', '5 hands were added, 1 hand was in the library already and 1 part of the text could not be used.')
  assert.deepEqual(await told(), ['two.txt, line 3 ' + raises + ' This concerns 3 hands.', 'three.txt, line 1 The time zone is not known. This concerns 3 hands.']); assert.deepEqual((await d.page.locator('#add-left li').allInnerTexts()).map(plain), ['three.txt, line 3 This is not the beginning of a hand.']); await d.clean('remarks and reasons')
  delete d.f.library.read; await d.page.fill('#add-text', 'hand'); await d.page.click('#add-send'); await d.says('.library-add .note', '1 hand was added.'); assert.deepEqual(await told(), [])
})

ui('hands from files: several at once, with other letters, and some that cannot be used', { scene: 'library', allow: FAILED_REQUEST }, async (d) => {
  await open(d); await counts(d, 64); await d.page.click('#library-add'); const wide = Buffer.concat([Buffer.from([255, 254]), Buffer.from('hand\r\nZürich\r\n', 'utf16le')]), old = Buffer.concat([Buffer.from('caf'), Buffer.from([0xe9]), Buffer.from('\nhand\nhand\n')])
  await d.page.setInputFiles('#add-file', [{ name: 'wide.txt', mimeType: 'text/plain', buffer: wide }, { name: 'old.txt', mimeType: 'text/plain', buffer: old }]); await d.says('.library-add .note', '3 hands were added and 2 parts of the text could not be used.')
  assert.deepEqual(posted(d, 'import').map((x) => x.text), ['hand\r\nZürich\r\n', 'café\nhand\nhand\n']); assert.deepEqual((await d.page.locator('.left-out b').allInnerTexts()).map(plain), ['wide.txt, line 2', 'old.txt, line 1'])
  // Windows shows only files with these endings: those of other programs, those the library saves, and the recorded hands of 6.4 to 6.6
  assert.deepEqual((await d.$('add-file').getAttribute('accept')).split(',').filter((x) => x[0] === '.'), ['.txt', '.json', '.jsonl', '.log'])
  // what was added before the one that is too large stays, and is told
  await d.page.setInputFiles('#add-file', [{ name: 'good.txt', mimeType: 'text/plain', buffer: Buffer.from('hand\n') }, { name: 'huge.txt', mimeType: 'text/plain', buffer: Buffer.alloc(4000001, 'a') }]); await d.says('#add-problem', '"huge.txt" has more than 4 MB without a line where a new hand begins, from line 1 on. Divide it there, and add the parts one after the other.'); await d.says('.library-add .note', '1 hand was added.'); assert.equal(posted(d, 'import').length, 3)
  // files that cannot be used do not keep the others from being read; the text field has nothing to do with it
  await d.page.evaluate(() => { const real = Blob.prototype.slice; Blob.prototype.slice = function (...where) { const piece = real.apply(this, where); if (this.name === 'locked.txt') piece.arrayBuffer = () => Promise.reject(new DOMException('in use', 'NotReadableError')); return piece } }); const some = (name, text) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(text) })
  await d.page.setInputFiles('#add-file', [some('empty.txt', ' \r\n'), some('locked.txt', 'hand'), some('huge.txt', 'a'.repeat(4000001)), some('last.txt', 'hand\nhand\n')]); await d.says('.library-add .note', '2 hands were added.'); assert.equal(posted(d, 'import').length, 4); assert.equal(await d.$('add-text').getAttribute('aria-invalid'), null); await d.clean('files that cannot be used')
  assert.equal(await d.text('#add-problem'), '"empty.txt" is empty. "locked.txt" could not be read. Perhaps another program is using it. Close that program and try again. "huge.txt" has more than 4 MB without a line where a new hand begins, from line 1 on. Divide it there, and add the parts one after the other.')
  // without the app it makes no sense to go on
  await d.page.route('**/api/library/import', (r) => r.abort()); await d.page.setInputFiles('#add-file', [some('one.txt', 'hand'), some('two.txt', 'hand')]); await d.says('#add-problem', /^The app did not answer\. Please try again in a moment\.$/); assert.equal(await d.text('.library-add .note'), ''); await d.page.unroute('**/api/library/import')
  await d.page.click('#add-back'); await counts(d, 70)
})

ui('the empty library says what to do first', { scene: 'idle' }, async (d) => {
  await open(d); await d.says('.library-first', 'The library is empty'); await d.clean('empty'); for (const part of ['.library-filter', '.library-list']) assert.equal(await d.page.locator(part).isVisible(), false)
  await d.page.click('#library-first-add'); assert.equal(await d.$('add-text').isVisible(), true); await d.page.click('#add-back'); assert.equal(await d.page.evaluate(() => document.activeElement.id), 'library-first-add')
  await d.page.click('#library-history'); assert.equal(await d.$('p-history').isVisible(), true); await d.tab('library')
  await d.page.click('#library-first-add'); await d.page.fill('#add-text', 'hand'); await d.page.click('#add-send'); await d.says('.library-add .note', '1 hand was added.'); await d.page.click('#add-back'); await counts(d, 1); assert.equal(await d.page.locator('.library-first').isVisible(), false)
  // the last hand is deleted: the first steps are there again
  await entry(d, 0).locator('input').check(); await d.page.click('.library-tools .btn.quiet'); await d.page.locator('.library-tools .asking .btn', { hasText: 'Delete' }).click(); await d.says('.library-first', 'The library is empty')
})

ui('a hand of the page History is kept in the library, once, and can be opened there', { scene: 'history', allow: FAILED_REQUEST }, async (d) => {
  await d.tab('history'); await d.page.click('label:has(input[name=history-view][value=replay])'); await d.page.waitForFunction(() => document.querySelectorAll('#replay-session option').length > 2); const session = d.f.sessions()[2].id; await d.page.selectOption('#replay-session', session); await d.page.waitForFunction(() => document.querySelectorAll('.hands .hand').length > 5); assert.equal(await d.$('replay-keep').isVisible(), false, 'no hand is on the table')
  const shown = (s) => d.page.waitForFunction((x) => document.querySelector('.player-head h2').textContent === x, s), name = (n) => d.page.locator('.hands .hand').nth(n).evaluate((b) => 'Table ' + b.dataset.key.replace('/', ', hand '))
  const [first, second] = [await name(2), await name(4)]; await d.page.locator('.hands .hand').nth(2).click(); await shown(first); await d.$('replay-keep').focus(); await d.page.keyboard.press('Enter'); await d.$('replay-kept').waitFor(); assert.equal(await d.page.evaluate(() => document.activeElement.id), 'replay-kept'); await d.clean('kept')
  const [, table, hand] = /Table (\d+), hand (\d+)/.exec(first).map(Number); assert.deepEqual(posted(d, 'hand/keep'), [{ session, table, hand }]); assert.equal(d.f.library.hands.length, 1); assert.equal(d.f.library.hands[0].hand, hand)
  // another hand is not kept yet; the first one again: the same place in the library
  await d.page.locator('.hands .hand').nth(4).click(); await shown(second); assert.equal(await d.$('replay-keep').isVisible(), true); assert.equal(await d.$('replay-kept').isVisible(), false)
  d.f.refuse['POST /api/library/hand/keep'] = 'The library is full. Delete hands that you do not need any more.'; await d.page.click('#replay-keep'); await d.says('#notes', 'The library is full.'); assert.equal(await d.$('replay-keep').isVisible(), true); d.f.refuse = {}
  await d.page.locator('.hands .hand').nth(2).click(); await shown(first); await d.page.click('#replay-keep'); await d.$('replay-kept').waitFor(); assert.equal(d.f.library.hands.length, 1)
  await d.page.click('#replay-kept'); assert.equal(await d.$('p-library').isVisible(), true); assert.equal(await d.page.locator('input[name=library-view]:checked').inputValue(), 'review'); await part(d, 'hands'); await counts(d, 1)
})

// ---- when something goes wrong

ui('late answers never take the place of newer ones; without a connection the list stays, and it goes on by itself', { scene: 'library', allow: FAILED_REQUEST }, async (d) => {
  await open(d); await counts(d, 64); const real = d.f.answer.bind(d.f); let free; const gate = new Promise((r) => { free = r })
  d.f.answer = async (req, res) => { if (req.url.includes('origin=you')) await gate; return real(req, res) }      // the answer comes when the newer one has long been there
  const older = d.page.waitForEvent('requestfailed', (r) => r.url().includes('origin=you')); await d.page.selectOption('#library-origin', 'you'); await d.page.selectOption('#library-origin', 'import'); const n = d.f.library.hands.filter((h) => h.origin === 'import').length; await counts(d, n); await older; free(); await still(d); await counts(d, n)
  // something changed in the library: the open list asks again by itself, the closed one does not
  const before = asked(d).length; d.f.library.hands.find((h) => h.origin === 'import').title = 'Changed by another window'; d.f.library.changed(); d.f.push(); await d.says('.hand-list', 'Changed by another window'); assert.equal(asked(d).length, before + 1)
  await d.tab('help'); d.f.library.changed(); d.f.push(); await d.drawn(); await d.page.waitForTimeout(400); assert.equal(asked(d).length, before + 1); await d.tab('library'); await until(() => asked(d).length > before + 1); await still(d); assert.equal(asked(d).length, before + 2)
  await d.f.vanish(); await d.page.waitForFunction(() => document.documentElement.dataset.link === 'lost'); await d.page.selectOption('#library-origin', ''); await d.says('.library-list .problem', 'The app did not answer.'); assert.equal((await rows(d)).length, n); await d.f.comeBack(); await counts(d, 64); assert.equal(await d.page.locator('.library-list .problem').isVisible(), false)
})

ui('missing, unknown and wrong data never break the list', { scene: 'library' }, async (d) => {
  await open(d); await counts(d, 64); const { library } = d.f, real = library.answer.bind(library), wrongs = [undefined, null, 'text', -7, [], {}, true, '<b>x</b>'], paths = []
  const good = { 'GET /api/library': real('GET /api/library', new URLSearchParams()), 'GET /api/library/hands': real('GET /api/library/hands', new URLSearchParams({ limit: 3 })) }
  const walk = (name, x, at) => { if (at.length) paths.push([name, at]); if (at.length < 4 && x && typeof x === 'object') for (const k of Array.isArray(x) ? ['0'] : Object.keys(x)) walk(name, x[k], [...at, k]) }; for (const [name, x] of Object.entries(good)) walk(name, x, [])
  let next = null; library.answer = (name, q, b) => { if (!good[name]) return real(name, q, b); const out = structuredClone(good[name]); if (next && next[0] === name) { let o = out; for (const k of next[1].slice(0, -1)) o = o[k]; if (next[2] === undefined) delete o[next[1].at(-1)]; else o[next[1].at(-1)] = next[2] } return out }
  let n = 0; for (const [name, at] of paths) for (const wrong of wrongs) { next = [name, at, wrong]; await d.page.evaluate(() => { const box = document.querySelector('#library-sort'); box.dispatchEvent(new Event('change')) }); n++; if (n % 6 === 0) await d.page.waitForTimeout(12) }
  next = null; await d.page.selectOption('#library-sort', 'oldest'); await d.page.waitForFunction(() => document.querySelectorAll('.hand-list li').length === 3); assert.ok(n > 200, String(n)); assert.equal(await d.page.locator('.hand-list b b').count(), 0); await d.clean('after odd data')
})

// ---- windows of every size

const LOOKS = { hands: async () => {}, 'some chosen': async (d) => { await d.page.check('#library-all') }, 'the question before deleting': async (d) => { await d.page.check('#library-all'); await d.page.click('.library-tools .btn.quiet') }, 'hands from a text': async (d) => { await d.page.click('#library-add'); await d.page.fill('#add-text', 'hand\nsame\n' + 'nothing\n'.repeat(30)); await d.page.click('#add-send'); await d.page.locator('.left-out li').first().waitFor() } }
for (const [width, height] of [[640, 360], [683, 467], [853, 480], [1024, 576], [1101, 621], [1101, 800], [1280, 720], [1366, 768], [1920, 1080], [2560, 1440], [3840, 2160]]) ui(width + ' x ' + height + ': the list and what belongs to it, from top to bottom', { scene: 'library', size: { width, height } }, async (d) => {
  for (const [what, look] of Object.entries(LOOKS)) {
    await d.scene('library'); await d.tab('library'); await part(d, 'hands'); if (await d.$('add-back').isVisible()) await d.page.click('#add-back'); await counts(d, 64); if (width <= 1100) await d.page.evaluate(() => { document.querySelector('.library-filter details').open = true }); await look(d); await d.drawn()
    const where = width + ' x ' + height + ', ' + what; await d.clean(where)
    for (let i = 1; i <= 3; i++) { await d.page.evaluate((x) => { for (const e of [document.scrollingElement, ...document.querySelectorAll('main, .scroll')]) if (e.scrollHeight > e.clientHeight + 1) e.scrollTop = (e.scrollHeight - e.clientHeight) * x / 3 }, i); await d.clean(where + ', scrolled ' + i + ' of 3') }
    await d.page.evaluate(() => { for (const e of [document.scrollingElement, ...document.querySelectorAll('main, .scroll')]) e.scrollTop = 0 })
  }
})

// Every hand of this text takes a little more than half a MB, so three of them fit into a part of two MB.
ui('a large file is read in parts, each with whole hands; the lines are those of the file', { scene: 'library' }, async (d) => {
  await open(d); await counts(d, 64); await d.page.click('#library-add'); const room = (' '.repeat(999) + '\n').repeat(501), big = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => 'hand #' + i + '\n' + room + (i === 5 ? 'nothing\n' : '') + '\n').join(''), at = big.split('\n').indexOf('nothing') + 1, sent = () => posted(d, 'import').map((x) => x.text)
  await d.page.setInputFiles('#add-file', [{ name: 'big.txt', mimeType: 'text/plain', buffer: Buffer.from(big) }]); await d.says('.library-add .note', '8 hands were added and 1 part of the text could not be used.')
  assert.deepEqual(sent().map((x) => x.match(/hand #\d/g)), [['hand #1', 'hand #2', 'hand #3'], ['hand #4', 'hand #5', 'hand #6'], ['hand #7', 'hand #8']]); assert.equal(sent().join(''), big); assert.deepEqual((await d.page.locator('.left-out li').allInnerTexts()).map(plain), ['big.txt, line ' + at.toLocaleString('en-US') + ' This is not the beginning of a hand.'])
  // while it is read, the page says how far it is
  let free, n = 0; const gate = new Promise((r) => { free = r }), answer = d.f.answer.bind(d.f); d.f.answer = async (req, res) => { if (req.url.endsWith('/import') && ++n === 2) await gate; return answer(req, res) }
  await d.page.setInputFiles('#add-file', [{ name: 'big.txt', mimeType: 'text/plain', buffer: Buffer.from(big) }]); await d.says('.library-add .note', 'Reading "big.txt": 37 % done.'); await d.clean('a large file'); assert.equal(await d.$('add-send').isDisabled(), true, 'one after the other'); free(); await d.says('.library-add .note', '8 hands were added'); await d.page.waitForFunction(() => !document.getElementById('add-send').disabled)
  // the library changes with every part. The list is not seen now, so it is not asked for again and again: once at the end, and it is right when the user goes back
  const lists = () => d.f.requests.filter((r) => r.name === 'GET /api/library/hands').length, seen = lists(), parts = sent().length; d.f.answer = async (req, res) => { const got = await answer(req, res); if (req.url.endsWith('/import')) { d.f.library.changed(); d.f.push(); await d.page.waitForTimeout(400); d.f.push() } return got }
  await d.page.setInputFiles('#add-file', [{ name: 'big.txt', mimeType: 'text/plain', buffer: Buffer.from(big) }]); await until(() => sent().length === parts + 3); await d.page.waitForFunction(() => !document.getElementById('add-send').disabled); d.f.answer = answer; await still(d); assert.equal(lists(), seen + 1)
  d.f.library.changed(); d.f.push(); await d.page.waitForTimeout(400); d.f.push(); await still(d); assert.equal(lists(), seen + 1)
  clearInterval(d.f.beat); await d.page.click('#add-back'); for (let i = 0; i < 160 && lists() === seen + 1; i++) await d.page.waitForTimeout(25); assert.equal(lists(), seen + 2, 'at once, not only with the next message of the app'); d.f.beat = setInterval(() => d.f.push(), 2000); await still(d); await d.page.click('#library-add')
  // the app says that more of this file is of no use: the library is full, or it is another kind of file
  const real = d.f.library.read, put = (name, times = 1) => d.page.setInputFiles('#add-file', [{ name, mimeType: 'text/plain', buffer: Buffer.from(big.repeat(times)) }]), none = (more) => () => ({ added: 0, same: 0, skipped: [{ line: 1, reason: 'Nothing here.' }], ids: [], ...more })
  d.f.library.read = none({ over: true }); let before = sent().length; await put('full.txt'); await d.says('.library-add .note', '1 part of the text could not be used.'); assert.equal(sent().length, before + 1)
  // a part without any hand is no reason to stop: there can be hands behind it
  before = sent().length; d.f.library.read = (text) => (sent().length === before + 1 ? none()() : real.call(d.f.library, text)); await put('later.txt'); await d.says('.library-add .note', '5 hands were added and 2 parts of the text could not be used.'); assert.equal(sent().length, before + 3); assert.equal(await d.page.locator('#add-problem').isVisible(), false)
  before = sent().length; d.f.library.read = real; await put('long.txt', 2); await d.says('.library-add .note', '16 hands were added and 2 parts of the text could not be used.'); assert.equal(sent().length, before + 6)
  // but not one hand in 10 MB: the rest is not read, and the page says so
  before = sent().length; d.f.library.read = none(); await put('other.txt', 4); await d.says('#add-problem', 'No hand was found in the first 10 MB of "other.txt", so the rest was not read.'); await d.says('.library-add .note', '5 parts of the text could not be used.'); assert.equal(sent().length, before + 5)
})

ui('the file of a full library, some 350 MB, is taken; only above 2 GB it has to be divided', { scene: 'library' }, async (d) => {
  await open(d); await counts(d, 64); await d.page.click('#library-add'); await d.page.evaluate(() => { const { get } = Object.getOwnPropertyDescriptor(Blob.prototype, 'size'), told = { 'full.txt': 350e6, 'huge.txt': 2.1e9 }; Object.defineProperty(File.prototype, 'size', { configurable: true, get() { return told[this.name] ?? get.call(this) } }) })
  const file = (name) => ({ name, mimeType: 'text/plain', buffer: Buffer.from('hand #1\n') }), sent = () => posted(d, 'import').length
  await d.page.setInputFiles('#add-file', [file('huge.txt')]); await d.says('#add-problem', '"huge.txt" is larger than 2 GB. Divide it, and add the parts one after the other.'); assert.equal(sent(), 0); await d.page.setInputFiles('#add-file', [file('full.txt')]); await d.says('.library-add .note', '1 hand was added.'); assert.equal(sent(), 1); assert.equal(await d.page.locator('#add-problem').isVisible(), false)
})
test('the file of a full library is read without ever holding more than a small part of it', async () => {
  const v8 = require('node:v8'), vm = require('node:vm'), { partsOf } = await import('../../app/ui/library.js'); v8.setFlagsFromString('--expose-gc'); const gc = vm.runInNewContext('gc'), held = () => { gc(); const m = process.memoryUsage(); return m.heapUsed + m.external }
  // 20,000 hands of 16,000 letters, made when they are read: a file of 320 MB that never stands anywhere
  const N = 20000, SIZE = 16000, HEAD = Buffer.from('{"format":"eightmax-workbench-hands","version":1,"hands":[\n'), END = Buffer.from('\n]}\n'), hand = (i) => ('{"hand":' + String(i).padStart(6, '0') + ',"note":"').padEnd(SIZE - 4, 'x') + '"},\n', size = HEAD.length + N * SIZE - 2 + END.length
  const slice = (from, to) => ({ arrayBuffer: async () => { const out = Buffer.alloc(Math.max(0, Math.min(to, size) - from)); if (from < HEAD.length) HEAD.copy(out, 0, from); for (let i = Math.max(0, Math.floor((from - HEAD.length) / SIZE)); i < N && HEAD.length + i * SIZE < to; i++) { const at = HEAD.length + i * SIZE - from; Buffer.from(hand(i)).copy(out, Math.max(0, at), Math.max(0, -at)) } const end = size - END.length - from; if (end < out.length) END.copy(out, Math.max(0, end), Math.max(0, -end)); return out.buffer.slice(out.byteOffset, out.byteOffset + out.length) } })
  const seen = [], all = async () => { let next = 0, bytes = 0, n = 0; for await (const part of partsOf({ name: 'full.json', size, slice })) { for (const x of part.text.matchAll(/^\{"hand":(\d{6})/gm)) assert.equal(Number(x[1]), next++); assert.ok(part.bytes <= 2e6); bytes += part.bytes; if (++n % 40 === 0) seen.push(held()) } return [next, bytes] }
  assert.deepEqual(await all(), [N, size]); /x/.exec('x'); await new Promise(setImmediate); seen.push(held())      // the last text that was searched stays in memory, so that is a small one now
  const [, ...later] = seen; assert.ok(later.length >= 4 && Math.max(...later) - later.at(-1) < 60e6, 'MB in memory after every 80 MB, and at the end: ' + seen.map((x) => Math.round(x / 1e6)))      // the first number still has what the tests before this one have left
})

/** All the parts of a text or of the bytes of a file, without the numbers of the progress, which are checked here. */
const partsIn = async (what, most, step) => { const { partsOf } = await import('../../app/ui/library.js'), file = new Blob([what]), list = await Array.fromAsync(partsOf(file, most, step)); for (const [i, { before }] of list.entries()) assert.ok(i ? before > list[i - 1].before && before <= 1 : before === 0, 'part ' + i + ': ' + before); return list.map(({ before, ...x }) => x) }
test('a large text is cut only where a hand begins, and nothing gets lost', async () => {
  const cut = async (text, most) => { const all = await partsIn(text, most); for (const step of [1, 7, 64, 1000]) assert.deepEqual(await partsIn(text, most, step), all, 'read in steps of ' + step + ' bytes'); return all }, size = (x) => Buffer.byteLength(x), hand = (i) => 'Hand #' + i + ': Hold\'em\r\nSeat 1: Zoë (100 in chips)\r\n\r\nHand 7 has 15 seconds left to act\r\n\r\n\r\n', text = Array.from({ length: 50 }, (_, i) => hand(i + 1)).join('')
  assert.deepEqual(await cut(text), [{ text, line: 0, bytes: size(text) }]); const parts = await cut(text, 1000); assert.ok(parts.length > 4); assert.equal(parts.map((x) => x.text).join(''), text); for (const p of parts) { assert.equal(size(p.text), p.bytes); assert.ok(p.bytes <= 1000 && p.text.startsWith('Hand #'), p.text.slice(0, 40)); assert.equal(text.split('\n')[p.line], p.text.split('\n')[0]) }
  // other programs name the number of the hand in other words, or in the second line; what stands behind an empty line inside a hand is no beginning
  for (const head of ['Game started at: 2023/11/15 10:00\nGame ID: 77 1/2', 'Hand history for game 123456789', '***** Hand no. 12 *****', 'Game Number: 12', 'Hand 20231115: x', 'Some Room Game #AB12-3', 'Hand history #5']) { const one = head + '\nSeat 1: a\n\ngame 12 folds\n \n\nTotal 100\n\n', all = await cut(one.repeat(30), 300); assert.ok(all.length > 5, head); for (const p of all) assert.ok(p.text.startsWith(head), head + ' | ' + p.text.slice(0, 40)) }
  // the file of the app: a hand in each line, and lines that look like the beginning of a hand mean nothing there
  const own = '{"format":"x","hands":[\n' + Array.from({ length: 40 }, (_, i) => JSON.stringify({ id: i, note: 'é\u20ac\u{1f0a1}'.repeat(8) })).join(',\n') + '\n]}\n', some = await cut(own, 300); assert.ok(some.length > 5); assert.equal(some.map((x) => x.text).join(''), own); for (const p of some) { assert.equal(size(p.text), p.bytes); assert.ok(p.bytes <= 300); assert.equal(own.split('\n')[p.line], p.text.split('\n')[0]) }
  // no place to cut, or a hand that is larger than a part: it stays in one piece
  assert.deepEqual(await cut('a'.repeat(500), 100), [{ text: 'a'.repeat(500), line: 0, bytes: 500 }]); assert.deepEqual(await cut(''), [{ text: '', line: 0, bytes: 0 }]); const odd = await cut(hand(1) + '\r\nHand #2: x\r\n' + 'b'.repeat(300) + '\r\n\r\n' + hand(3), 200); assert.deepEqual(odd.map((x) => /#(\d)/.exec(x.text)[1]), ['1', '2', '3']); assert.ok(size(odd[1].text) > 200)
})

test('more than 4 MB without a new hand: what stands before it is read, then the line is told', async () => {
  const { partsOf } = await import('../../app/ui/library.js'), ends = async (text, name) => { const seen = []; let e = null; try { for await (const x of partsOf(name ? new File([text], name) : new Blob([text]))) seen.push(x.text.length) } catch (x) { e = x } return [seen, e && [e.code, e.message]] }, hand = 'Hand #1: x\nSeat 1: a\n\n', told = (what, line) => ['too-large', what + ' has more than 4 MB without a line where a new hand begins, from line ' + line + ' on. Divide it there, and add the parts one after the other.']
  assert.deepEqual(await ends('a'.repeat(4000001)), [[], told('This text', 1)]); assert.deepEqual(await ends('a\n'.repeat(3e6), 'x.txt'), [[], told('"x.txt"', 1)]); assert.deepEqual(await ends('a'.repeat(4000000)), [[4000000], null]); assert.deepEqual(await ends('ä'.repeat(2000001)), [[], told('This text', 1)], 'counted in the bytes of a request')
  for (const long of ['a'.repeat(9e6), 'a\n'.repeat(4.5e6)]) assert.deepEqual(await ends(hand.repeat(1500) + 'Hand #2: x\n' + long + '\n\n' + hand, 'x.txt'), [[1500 * hand.length], told('"x.txt"', '4,501')])
  // a file can have 2 GB, so it is not read to its end before that is told
  let steps = 0; const huge = { name: 'huge.txt', size: 60e6, slice: (from, to) => ({ arrayBuffer: async () => { steps++; return new Uint8Array(Math.min(to, 60e6) - from).fill(97).buffer } }) }; await assert.rejects(async () => { for await (const x of partsOf(huge)) assert.fail(x.text.length + ' letters') }, { code: 'too-large' }); assert.ok(steps > 60 && steps < 70, steps + ' steps, 61 of them to see how it is written')
  // a file of the app has one hand in each line
  assert.deepEqual(await ends('[\n{"id":"1"},\n{"id":"' + 'b'.repeat(5e6) + '"}\n]', 'x.json'), [[14], told('"x.json"', 3)])
})

test('what a file says is read in every usual way of writing letters, also when a letter lies on both sides of a cut', async () => {
  const hand = 'Hand #1: Zoë €5 \u{1f0a1}\r\nSeat 1: Ä\r\n\r\n', text = hand.repeat(40), wide = (s, swap) => { const b = Buffer.from('\ufeff' + s, 'utf16le'); return swap ? b.swap16() : b }, old = (s) => Buffer.from([...s].map((c) => c === '€' ? 0x80 : c.charCodeAt(0))), plain = text.replaceAll('\u{1f0a1}', 'ß')
  for (const [what, bytes, says] of [['as usual', Buffer.from(text), text], ['with a mark in front', Buffer.from('\ufeff' + text), text], ['two bytes', wide(text), text], ['two bytes, the other way round', wide(text, true), text], ['of older Windows versions', old(plain), plain], ['nothing', Buffer.from(''), ''], ['only at the end not as usual', Buffer.concat([Buffer.from('Hand #1: x\n'), Buffer.from([0xc3])]), 'Hand #1: x\nÃ']]) {
    for (const step of [1, 2, 3, 50, 1e6]) { const all = await partsIn(bytes, 300, step); assert.equal(all.map((x) => x.text).join(''), says, what + ', steps of ' + step); if (says.length > 1000) assert.ok(all.length > 3 && all.every((x) => x.text.startsWith('Hand #1')), what) }
  }
})

test('a class that the library styles belongs to the library alone, or names the same thing on every page', () => {
  // two parts of the page once gave two different things the same name, and each got the frame of the other one
  const css = (name) => fs.readFileSync(path.join(__dirname, '../../app/ui', name), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''), rules = (text) => [...text.matchAll(/([^{}]+)\{/g)].map((m) => m[1].trim()).filter((x) => !x.startsWith('@')).flatMap((x) => x.split(/,(?![^(]*\))/)).map((x) => x.trim())
  const named = (x) => [...x.matchAll(/\.([a-z][\w-]*)/g)].map((m) => m[1]), own = new Set(rules(css('library.css')).flatMap((x) => named(/^(\.[a-z][\w-]*|:is\([^)]*\))?/.exec(x)[0]))), everywhere = new Set(named(rules(css('app.css')).join(' '))); assert.ok(own.size > 100, String(own.size))
  assert.deepEqual([...own].filter((x) => everywhere.has(x)).sort(), ['choices', 'player', 'swatch'], 'the values of the choices, the replay, and the small sign of a colour')
})

ui('the styles of the library change nothing on the other pages', { scene: 'history', tables: 2 }, async (d) => {
  const looks = () => d.page.evaluate(() => { const sheet = document.querySelector('link[href="/library.css"]').sheet, of = ['display', 'position', 'width', 'height', 'margin', 'padding', 'color', 'backgroundColor', 'border', 'borderRadius', 'font', 'gap', 'gridTemplateColumns', 'gridTemplateRows', 'alignItems', 'justifyContent', 'textAlign', 'overflow', 'opacity', 'visibility'], all = [...document.querySelectorAll('body *')].filter((e) => !e.closest('#p-library, svg') && e.checkVisibility()), read = () => all.map((e) => { const s = getComputedStyle(e); return of.map((p) => s[p]).join('|') })
    const on = read(); sheet.disabled = true; const off = read(); sheet.disabled = false; return { n: all.length, other: all.filter((_, i) => on[i] !== off[i]).map((e) => e.tagName + '.' + e.className + ' "' + e.textContent.trim().slice(0, 30) + '"').slice(0, 5) } })
  const check = async (where) => { const { n, other } = await looks(); assert.ok(n > 40, where + ' ' + n); assert.deepEqual(other, [], where) }
  await d.tab('library'); for (const name of ['play', 'performance', 'platform', 'study', 'repair', 'help', 'history']) { await d.tab(name); await d.drawn(); await check(name) }
  await d.page.click('label:has(input[name=history-view][value=replay])'); await d.page.locator('.hands .hand').first().click(); await d.page.locator('.replay .player').waitFor(); await check('the replay')
  await d.scene('idle'); await d.tab('play'); await d.page.evaluate(() => { for (const x of document.querySelectorAll('details')) x.open = true }); await check('the settings, everything open'); await d.scene('your-turn'); await check('the seat of the user')
})
