'use strict'
// The square of the 169 kinds of hands (matrix.js) and the part "Ranges" of the study library: hands as a square and as text, both ways, and the ranges that are kept.
//   node --test tests/ui/library-ranges.test.js
const { test, before } = require('node:test'), assert = require('node:assert/strict'), { registerHooks } = require('node:module')
const browser = require('./browser.js'), { FAILED_REQUEST } = browser, { readRange, still, until } = require('./library-service.js')

registerHooks({ load: (url, about, next) => next(url, url.includes('/app/ui/') ? { ...about, format: 'module' } : about) })
let M
before(async () => { M = await import('../../app/ui/matrix.js') })

const ui = (name, options, run) => browser.ui(name, { media: { reducedMotion: 'reduce' }, scene: 'library', ...options }, run), plain = (s) => s.replace(/[\u00a0\s]+/g, ' ').trim()
const h = (name) => M.KINDS.find((k) => k.name === name).h, field = (d, name) => d.page.locator('.range-square .combo[data-h="' + h(name) + '"]')
const open = async (d) => { await d.tab('library'); await d.page.click('label:has(input[name=library-view][value=ranges])'); await d.page.locator('.choose-line').first().waitFor() }
/** The square as the page shows it: name -> [filled how high in percent, number in the field] for every hand that is in the range */
const filled = (d) => d.page.locator('.range-square .combo').evaluateAll((l) => Object.fromEntries(l.filter((c) => c.getAttribute('aria-selected') === 'true').map((c) => [c.querySelector('b').textContent, [parseFloat(c.querySelector('i').style.height), c.querySelector('small').textContent]])))
const names = async (d) => Object.keys(await filled(d)).sort(), text = (d) => d.$('range-text').inputValue(), expand = (t) => { const r = readRange(t); return M.KINDS.filter((k) => r.classes[k.h] > 0).map((k) => k.name).sort() }
/** The field says this, and the square shows it too: a text that was typed stands in the field before the app has read it. */
const written = (d, t) => d.page.waitForFunction(([x, l]) => document.querySelector('#range-text').value === x && [...document.querySelectorAll('.range-square .combo[aria-selected=true] b')].map((b) => b.textContent).sort().join() === l, [t, expand(t).join()]), posted = (d, name) => d.f.requests.filter((r) => r.name === 'POST /api/library/range/' + name).map((r) => r.body)
const type = async (d, t) => { await d.page.fill('#range-text', t); await d.page.locator('#range-text').blur() }
/** The answers of an address wait until the test lets them go, as on a very busy computer. */
const hold = (d, what) => { const real = d.f.answer.bind(d.f); let free; const gate = new Promise((r) => { free = r }); d.f.answer = async (req, res) => { if (req.url.includes(what)) await gate; return real(req, res) }; return () => { d.f.answer = real; free() } }
const kept = (d) => d.f.library.ranges.map((r) => r.name + ' = ' + r.text), at = (d) => d.page.evaluate(() => document.activeElement.id), line = (d, name) => d.page.locator('.choose-line', { hasText: name })

// ---- hands and their numbers, without a browser

test('the 169 kinds of hands and the 1,326 pairs of cards have the numbers of the agreement', () => {
  assert.deepEqual(['AA', 'AKs', 'AKo', '22', '32s', '32o', 'T9s', 'KK'].map(h), [168, 12 * 13 + 11, 11 * 13 + 12, 0, 13, 1, 8 * 13 + 7, 154]); assert.equal(new Set(M.KINDS.map((k) => k.name)).size, 169)
  assert.deepEqual([M.COMBOS.length, M.COMBOS[0], M.COMBOS[1325], M.comboOf(50, 47), M.comboOf(47, 50)], [1326, [1, 0], [51, 50], 50 * 49 / 2 + 47, 50 * 49 / 2 + 47]); assert.ok(M.COMBOS.every(([x, y], c) => M.comboOf(x, y) === c && M.KINDS[M.kindOf(x, y)].combos.includes(c)))
  assert.deepEqual([M.KINDS[h('77')].combos.length, M.KINDS[h('T9s')].combos.length, M.KINDS[h('T9o')].combos.length], [6, 4, 12]); assert.deepEqual([50, 33, 0].map(M.cardName), ['Ah', 'Td', '2c']); assert.deepEqual(['AKs', '66', '87o'].map((n) => M.KINDS[h(n)].words), ['ace king suited', 'pair of sixes', 'eight seven offsuit'])
  const all = (g) => M.KINDS.filter((k) => M.GROUPS[g](k.h)); assert.deepEqual(['pairs', 'suited', 'offsuit'].map((g) => all(g).length), [13, 78, 78]); assert.ok(all('suited').every((k) => k.name.endsWith('s')) && all('offsuit').every((k) => k.name.endsWith('o')) && all('pairs').every((k) => k.name.length === 2))
})
test('one number for each kind of hand: what a hand still counts is taken into account, and a hand that cannot be there has none', () => {
  const list = Array(1326).fill(-1), weights = Array(1326).fill(0), [a, b, c] = M.KINDS[h('T9s')].combos; list[a] = 100; list[b] = 400; list[c] = 1000; assert.equal(M.byKind(list)[h('T9s')], 500); assert.equal(M.byKind(list)[h('T9o')], null)
  weights[a] = 0.25; weights[b] = 0.75; assert.equal(M.byKind(list, weights)[h('T9s')], 325); weights[a] = weights[b] = 0; assert.equal(M.byKind(list, weights)[h('T9s')], 500, 'nobody holds it: the field still says what would be done')
  const values = Array(169).fill(null); values[3] = -2.5; assert.deepEqual(M.byKind(values, null, (x) => x !== null).filter((x) => x !== null), [-2.5]); const one = Array(169).fill(1); assert.equal(Math.round(M.percentOf(one) * 1000), 100000); assert.equal(M.percentOf(readRange('QQ+, AKs:0.5').classes).toFixed(3), (20 / 13.26).toFixed(3)); assert.equal(M.percentOf(readRange('AhKd').weights).toFixed(3), (1 / 13.26).toFixed(3))
})
test('the parts of a field: the more chips an action costs, the higher it stands, so that nobody needs the colours', () => {
  const choices = [{ type: 'fold', amount: 0 }, { type: 'call', amount: 0 }, { type: 'raise', amount: 300 }, { type: 'raise', amount: 5000 }, { type: 'raise', amount: 900 }], tone = M.tones(choices), high = tone.map((t) => t.high); assert.ok(high[0] < high[1] && high[1] < high[2] && high[2] < high[4] && high[4] < high[3]); assert.equal(high[3], 1); assert.equal(new Set(tone.map((t) => t.colour)).size, 5); assert.equal(M.tones([{ type: 'raise', amount: 5 }])[0].high, 1)
  const shares = choices.map(() => Array(169).fill(-1)), set = (name, list) => list.forEach((x, i) => { shares[i][h(name)] = x }), name = (c) => M.inField(c, 100, 5000, false).replace(/\u00a0/g, ' '); set('AKs', [0, 100, 700, 200, 0]); set('72o', [998, 2, 0, 0, 0]); set('AA', [0, 0, 0, 1000, 0])
  const cells = M.mixed({ choices, shares }, { name, played: [h('72o')] }), at = (n) => cells[h(n)]
  assert.deepEqual(at('AKs').parts.map((p) => p.share), [0.2, 0.7, 0.1], 'from left to right: the largest raise first'); assert.equal(at('AKs').words, 'raise to 3.0 BB 70 of 100 times, all-in 50.0 BB 20 of 100 times and call 10 of 100 times'); assert.equal(at('AA').words, 'all-in 50.0 BB 100 of 100 times')
  assert.equal(at('72o').words, 'fold 99 of 100 times and call 1 of 100 times, played out', 'what happens now and then is not rounded to never'); assert.deepEqual([at('KK').parts, at('KK').note, at('KK').words, at('KK').quiet], [[], '?', 'never learned', 1])
})
test('after the flop a field counts what the player still holds, and says what he hardly ever has', () => {
  const choices = [{ type: 'check', amount: 0 }, { type: 'raise', amount: 200 }], board = [M.COMBOS[M.KINDS[h('AA')].combos[0]], 0].flat(), dead = (c) => M.COMBOS[c].some((x) => board.includes(x)), shares = [0, 1].map((i) => M.COMBOS.map((_, c) => (dead(c) ? -1 : i ? 1000 : 0))), held = M.COMBOS.map((_, c) => (dead(c) ? 0 : 1000))
  for (const c of M.KINDS[h('KK')].combos) held[c] = 200; for (const c of M.KINDS[h('QQ')].combos) held[c] = 10; const [one, two] = M.KINDS[h('T9s')].combos; shares[0][one] = 1000; shares[1][one] = 0; held[one] = 1000; for (const c of M.KINDS[h('T9s')].combos) if (c !== one) held[c] = 0; held[two] = 1000
  const cells = M.mixed({ choices, shares }, { name: (c) => c.type, board, held }), at = (n) => cells[h(n)]; assert.equal(at('T9s').words, 'raise 50 of 100 times and check 50 of 100 times'); assert.equal(at('KK').words, 'raise 100 of 100 times, seldom held here'); assert.equal(at('QQ').words, 'raise 100 of 100 times, hardly ever held here'); assert.deepEqual([at('JJ').quiet, at('KK').quiet, at('QQ').quiet], [0, 1, 2]); assert.equal(new Set([at('JJ'), at('KK'), at('QQ')].map((c) => c.parts[0].colour)).size, 3)
  const all = [48, 49, 50, 51]; assert.equal(M.mixed({ choices, shares }, { name: (c) => c.type, board: all.slice(0, 3) })[h('AA')].words, 'cannot be held here, the cards lie on the table')
})
test('weights as filled fields, values as numbers with a sign', () => {
  const cells = M.shaded(readRange('AA, KK:0.5, QQ:0.002').classes); assert.deepEqual(['AA', 'KK', 'QQ', 'JJ'].map((n) => [cells[h(n)].parts.map((p) => p.high), cells[h(n)].note, cells[h(n)].words]), [[[1], '', 'in the range'], [[0.5], '50', 'in the range 50 of 100 times'], [[0.002], '1', 'in the range 1 of 100 times'], [[], '', 'not in the range']])
  const values = Array(169).fill(null); values[1] = 4; values[2] = -1; const v = M.valued(values); assert.deepEqual([v[1].note, v[1].words, v[2].note, v[0].words], ['+4.00', '+4.00 big blinds', '\u22121.00', 'not known']); assert.ok(v[1].parts[0].high === 1 && v[2].parts[0].high === 0.5 && v[1].parts[0].colour !== v[2].parts[0].colour)
})

// ---- the square in the page

ui('the square: one stop for the Tab key, arrows through all fields, every field says its name and its numbers', {}, async (d) => {
  await open(d); await d.page.click('.choose-line:has-text("Strong hands")'); await written(d, 'JJ+, AQs+, A5s-A2s:0.5, 76s:0.25, AKo'); const here = () => d.page.evaluate(() => document.activeElement.getAttribute('aria-label'))
  assert.equal(await d.page.locator('.range-square .matrix [tabindex="0"]').count(), 1); assert.equal(await d.page.locator('.matrix [role=gridcell]').count(), 169); assert.equal(await d.page.locator('.matrix > [role=row]').count(), 14); await field(d, 'AA').focus(); assert.equal(await here(), 'AA, pair of aces: in the range')
  for (const [key, says] of [['ArrowRight', 'AKs, ace king suited: in the range'], ['ArrowDown', 'KK, pair of kings: in the range'], ['End', 'K2s, king two suited: not in the range'], ['PageUp', 'A2s, ace two suited: in the range 50 of 100 times'], ['ArrowRight', 'A2s, ace two suited: in the range 50 of 100 times'], ['PageDown', '22, pair of twos: not in the range'], ['Home', 'A2o, ace two offsuit: not in the range'], ['ArrowLeft', '22'], ['ArrowUp', '33 and 32s'], ['PageUp', 'AA and AKs to A2s'], ['ArrowUp', 'AA and AKo to A2o'], ['ArrowRight', 'KK and KQo to K2o'], ['ArrowDown', 'AKs, ace king suited: in the range']]) { await d.page.keyboard.press(key); assert.equal(await here(), says, key) }
  assert.equal(await d.page.locator('.range-square .matrix [tabindex="0"]').count(), 1); await d.page.keyboard.press('Tab'); assert.equal(await d.page.evaluate(() => document.activeElement.id), 'range-pairs'); await d.page.keyboard.press('Shift+Tab'); assert.match(await here(), /^AKs/)
  // the line below the square says the field under the pointer or the keyboard, else what the letters mean
  await field(d, 'A3s').hover(); await d.says('.matrix-said', 'A3s: in the range 50 of 100 times.'); await d.page.mouse.move(5, 5); await d.page.locator('#range-text').focus(); await d.says('.matrix-said', 'T stands for ten, s for two cards of one suit, o for two cards of different suits.'); await d.clean('the square')
})

ui('painting: press, press again, draw quickly over many fields, another weight, lines and groups, and take it back', {}, async (d) => {
  await open(d); await d.says('.range-head', 'A new range'); await d.says('.range-head', '0.0% of all hands'); await field(d, 'AA').click(); await written(d, 'AA'); await d.says('.range-head', '0.5% of all hands. 6 of the 1,326 pairs of cards'); await field(d, 'AA').click(); await written(d, ''); assert.deepEqual(await names(d), [])
  const middle = async (n) => { const b = await field(d, n).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2] }, draw = async (from, to, steps = 1) => { await d.page.mouse.move(...await middle(from)); await d.page.mouse.down(); await d.page.mouse.move(...await middle(to), { steps }); await d.page.mouse.up() }
  await draw('KK', 'K2s'); await written(d, 'KK, K2s+'); assert.deepEqual(await names(d), expand('KK, K2s+'), 'no field is left out, also when the hand is quick'); assert.equal(posted(d, 'read').length, 3, 'one question for the whole stroke')
  await draw('KQs', 'K9s'); await written(d, 'KK, K8s-K2s'); await d.page.click('label:has(input[name=range-brush][value="0.5"])'); await field(d, 'AKo').click(); await written(d, 'KK, K8s-K2s, AKo:0.5'); assert.deepEqual((await filled(d)).AKo, [50, '50'])
  await field(d, 'KK').click(); await written(d, 'KK:0.5, K8s-K2s, AKo:0.5'); await d.page.fill('#range-own', '35'); await field(d, 'KK').click(); await written(d, 'KK:0.35, K8s-K2s, AKo:0.5'); assert.equal(await d.page.locator('input[name=range-brush]:checked').count(), 0)
  for (let i = 0; i < 2; i++) await d.page.click('#range-back'); await written(d, 'KK, K8s-K2s, AKo:0.5'); await d.page.click('#range-back'); await written(d, 'KK, K8s-K2s')
  // a whole line, all pairs, one suit, two suits; when all of them are there already they are taken out
  await d.page.click('label:has(input[name=range-brush][value="1"])'); assert.equal(await d.$('range-own').inputValue(), ''); await d.page.click('#range-new'); await written(d, ''); await d.page.click('.line-head[data-line=row][data-r="12"]'); await written(d, 'AA, A2s+'); await d.page.click('.line-head[data-line=column][data-r="11"]'); await written(d, 'KK+, A2s+, K2o+')
  await d.page.click('.line-head[data-line=row][data-r="12"]'); await written(d, 'KK, K2o+'); await d.page.click('#range-pairs'); await written(d, '22+, K2o+'); await d.page.click('#range-suited'); await d.page.click('#range-offsuit'); await written(d, '100%'); await d.says('.range-head', '100.0% of all hands. 1,326 of the 1,326'); await d.page.click('#range-pairs'); assert.deepEqual((await names(d)).length, 156)
  await d.page.click('#range-all'); await written(d, '100%'); await d.page.click('#range-all'); await written(d, ''); assert.equal(await d.$('range-new').isDisabled(), true)
  // every hand by half; the line below the field says what a number with % means, and a text from other programs is understood
  await d.page.click('label:has(input[name=range-brush][value="0.5"])'); await d.page.click('#range-all'); await written(d, '100%:0.5'); await d.says('#range-hint', '30% are the hands that win most often, 100% is every hand.'); await d.page.fill('#range-text', 'random'); await d.page.locator('#range-text').blur(); await written(d, '100%'); await d.page.click('#range-new'); await written(d, ''); await d.page.click('label:has(input[name=range-brush][value="1"])')
  // with the keyboard: Space presses a field, Shift and an arrow paint along
  await field(d, 'JJ').focus(); await d.page.keyboard.press('Space'); await written(d, 'JJ'); for (const key of ['Shift+ArrowRight', 'Shift+ArrowRight', 'ArrowDown', 'Enter']) await d.page.keyboard.press(key); await written(d, 'JJ, J9s+, T9s'); await d.page.keyboard.press('Enter'); await written(d, 'JJ, J9s+')
})

ui('text: what is written stands in the square, a fault is told and changes nothing, and the tidy text comes when the field is left', { allow: FAILED_REQUEST }, async (d) => {
  await open(d); await d.$('range-text').pressSequentially('QQ+ AKs:50%', { delay: 5 }); await d.page.waitForFunction(() => document.querySelectorAll('.range-square .combo[aria-selected=true]').length === 4); assert.deepEqual(await filled(d), { AA: [100, ''], KK: [100, ''], QQ: [100, ''], AKs: [50, '50'] }); assert.equal(await text(d), 'QQ+ AKs:50%', 'nobody changes a text while it is written')
  await d.page.locator('#range-text').blur(); await written(d, 'QQ+, AKs:0.5'); await d.page.fill('#range-text', 'QQ+, AXs'); await d.says('#range-problem', '"AXs" (piece 2) is no hand. Write hands like QQ+, AKs, AJo+'); assert.equal(await d.$('range-text').getAttribute('aria-invalid'), 'true'); assert.equal((await names(d)).length, 4); await d.clean('a fault in the text')
  await type(d, 'QQ+, AhKd'); await written(d, 'QQ+, AhKd'); await d.$('range-problem').waitFor({ state: 'hidden' }); assert.deepEqual((await filled(d)).AKo[1], '8'); await d.says('.range-head', '19 of the 1,326')
  // a single pair of cards stays when other fields are changed, and a press on its field takes in all of them
  await field(d, '22').click(); await written(d, 'QQ+, 22, AhKd'); await field(d, 'AKo').click(); await written(d, 'QQ+, 22, AKo'); await d.page.click('#range-back'); await d.page.click('#range-back'); await d.page.click('#range-back'); assert.equal(await text(d), 'QQ+, AKs:0.5')
  await type(d, ''); await d.page.waitForFunction(() => !document.querySelector('.range-square .combo[aria-selected=true]')); assert.equal(await d.$('range-keep').isDisabled(), true); await d.says('.range-side', 'Choose hands in the square first')
})

ui('kept ranges: a name, the same name again, another name, an example, and deleting after a question', { allow: FAILED_REQUEST }, async (d) => {
  await open(d); const lines = (label) => d.page.locator('.choose-lines[aria-label="' + label + '"] .choose-line').allInnerTexts().then((l) => l.map(plain)), kept = () => lines('Your ranges'); await d.says('.range-list', 'You have not kept a range yet.'); assert.deepEqual(await kept(), [])
  await type(d, 'TT+, AQs+'); await written(d, 'TT+, AQs+'); await d.page.click('#range-keep'); await d.says('#range-nameless', 'Give this range a name first.'); assert.equal(await d.page.evaluate(() => document.activeElement.id), 'range-name'); assert.equal(posted(d, 'save').length, 0)
  await d.page.fill('#range-name', '  My  big hands '); await d.page.click('#range-keep'); await d.says('.range-side .fine', 'Kept.'); await until(() => d.f.library.ranges.length === 1); await d.page.waitForFunction(() => document.querySelectorAll('.choose-lines[aria-label="Your ranges"] li').length === 1); assert.deepEqual(await kept(), ['My big hands 2.9%']); assert.equal(await d.$('range-name').inputValue(), 'My big hands'); await d.says('.range-head h2', 'My big hands'); assert.equal(await d.$('range-keep').isDisabled(), true, 'nothing new to keep')
  await field(d, '99').click(); await written(d, '99+, AQs+'); await d.says('.range-side', 'You have changed this range. The change is not kept yet.'); await d.says('#range-keep', 'Keep the change'); await d.clean('a changed range'); await d.page.click('#range-keep'); await until(() => d.f.library.ranges[0].text === '99+, AQs+'); await d.says('.range-side .fine', 'It has taken the place of the old one')
  await d.page.fill('#range-name', 'Another'); await d.says('.range-side', 'With another name this becomes one more range.'); await d.page.click('#range-keep'); await until(() => d.f.library.ranges.length === 2); await d.page.waitForFunction(() => document.querySelectorAll('.choose-lines[aria-label="Your ranges"] li').length === 2); assert.deepEqual(await kept(), ['Another 3.3%', 'My big hands 3.3%'])
  // an example is opened, changed and kept under a name that is there: it says that the old one goes
  await d.page.click('.choose-line:has-text("All pairs")'); await written(d, '22+'); await d.says('.range-head h2', 'All pairs'); assert.equal(await d.$('range-name').inputValue(), ''); assert.equal(await d.page.locator('.range-side .btn.quiet').isVisible(), false, 'an example cannot be deleted'); assert.equal(await d.page.locator('.choose-line[aria-current]').innerText().then((x) => plain(x)), 'All pairs 5.9%')
  await d.page.fill('#range-name', 'all pairs'); await d.page.click('#range-keep'); await d.says('#range-nameless', 'An example of the app has this name.'); await d.page.fill('#range-name', 'another'); await d.says('.range-side', 'You have a range with this name already. It will be replaced.'); await d.says('#range-keep', 'Replace the old one'); await d.page.click('#range-keep'); await until(() => d.f.library.ranges.find((r) => r.name === 'another')?.text === '22+'); assert.equal(d.f.library.ranges.length, 2)
  await d.page.waitForFunction(() => document.querySelector('.choose-line[aria-current]')?.textContent.startsWith('another')); await d.page.click('.range-side .btn.quiet'); await d.says('.range-side .asking', 'Delete "another"? This cannot be undone.'); await d.clean('the question'); await d.page.keyboard.press('Escape'); assert.equal(await d.page.locator('.range-side .asking').isVisible(), false); assert.ok(!d.posts().includes('/api/emergency-stop'), 'Esc only takes the question away')
  await d.page.click('.range-side .btn.quiet'); await d.page.click('.range-side .asking .btn >> nth=0'); await until(() => d.f.library.ranges.length === 1); await d.says('.range-side .fine', 'Deleted. The hands still stand here.'); await d.page.waitForFunction(() => document.querySelectorAll('.choose-lines[aria-label="Your ranges"] li').length === 1); assert.equal(await text(d), '22+')
})

ui('"Keep this range" keeps what is written in the field at that moment, however quickly it is pressed, and nothing when that cannot be read', { allow: FAILED_REQUEST }, async (d) => {
  await open(d); await type(d, '77+'); await written(d, '77+'); await d.page.fill('#range-name', 'My tight range')
  for (const wait of [true, false]) {
    await d.page.fill('#range-text', 'QQ+, AKx'); if (wait) await d.says('#range-problem', '"AKx" (piece 2) is no hand.'); await d.page.click('#range-keep'); await d.says('#range-problem', '"AKx" (piece 2) is no hand.'); await still(d)
    assert.deepEqual(kept(d), []); assert.equal(await text(d), 'QQ+, AKx', 'what was typed stays'); assert.equal(await d.text('.range-side .fine'), '', 'nobody says that it was kept'); assert.equal(await at(d), 'range-text'); assert.equal(await d.$('range-text').getAttribute('aria-invalid'), 'true'); await d.clean('nothing was kept')
  }
  // a text that can be read, and the button before the app has read it: by the mouse, and without leaving the field
  for (const [press, late] of [[() => d.page.click('#range-keep'), false], [() => d.page.click('#range-keep'), true], [() => d.$('range-keep').dispatchEvent('click'), false], [() => d.$('range-keep').dispatchEvent('click'), true]]) {
    await d.page.click('#range-new'); await written(d, ''); await type(d, '77+'); await written(d, '77+'); await d.page.fill('#range-name', 'My tight range')
    const free = late ? hold(d, '/range/read') : () => {}; await d.page.fill('#range-text', 'AKs, AQs'); await press(); if (late) await d.page.waitForTimeout(300); free(); await d.says('.range-side .fine', 'Kept.'); await still(d)
    assert.deepEqual(kept(d), ['My tight range = AQs+']); assert.deepEqual(await names(d), ['AKs', 'AQs']); assert.equal(await d.$('range-keep').isDisabled(), true, 'nothing is left to keep'); d.f.library.ranges = []
  }
  // something else is pressed at once, before the app has read the text: what stood there when "Keep" was pressed is kept all the same
  for (const next of [() => d.page.click('#range-back'), () => d.page.click('#range-new'), () => line(d, 'All pairs').click(), () => field(d, '22').click(), () => d.page.fill('#range-text', 'hello')]) {
    await line(d, 'All pairs').click(); await written(d, '22+'); await type(d, '77+'); await written(d, '77+'); await d.page.fill('#range-name', 'My tight range'); const free = hold(d, '/range/read'); await d.page.fill('#range-text', 'AKs, AQs'); await d.page.click('#range-keep'); await next(); free(); await until(() => kept(d).length === 1); await still(d); assert.deepEqual(kept(d), ['My tight range = AQs+'], String(next)); d.f.library.ranges = []; d.f.library.changed(); d.f.push(); await d.page.waitForFunction(() => !document.querySelector('.choose-lines[aria-label="Your ranges"] li'))
  }
  // a kept range: its button works as soon as something is typed, and what is typed while the app is keeping it stays
  await type(d, 'TT+'); await d.page.click('#range-keep'); await until(() => kept(d)[0] === 'My tight range = TT+'); await still(d); await d.page.fill('#range-text', 'TT+, AKx'); assert.equal(await d.$('range-keep').isDisabled(), false); await d.says('.range-side', 'You have changed this range. The change is not kept yet.'); await d.page.click('#range-keep'); await d.says('#range-problem', '"AKx" (piece 2) is no hand.'); assert.deepEqual(kept(d), ['My tight range = TT+'])
  await type(d, 'JJ+'); await written(d, 'JJ+'); const free = hold(d, '/range/save'); await d.page.click('#range-keep'); await d.page.fill('#range-text', 'JJ+ 22'); free(); await until(() => kept(d)[0] === 'My tight range = JJ+'); await still(d); assert.equal(await text(d), 'JJ+ 22'); await d.says('.range-side', 'You have changed this range. The change is not kept yet.'); assert.deepEqual(await names(d), expand('JJ+, 22'))
})

ui('a name that is missing is told at the first press, and the answer about the text does not take the sentence away', { allow: FAILED_REQUEST }, async (d) => {
  await open(d); await type(d, '77+'); await written(d, '77+'); const free = hold(d, '/range/read'); await d.page.fill('#range-text', 'TT+'); await d.page.click('#range-keep'); await d.says('#range-nameless', 'Give this range a name first.'); free(); await d.page.waitForFunction(() => document.querySelectorAll('.range-square .combo[aria-selected=true]').length === 5); await still(d)
  await d.says('#range-nameless', 'Give this range a name first.'); assert.equal(await at(d), 'range-name'); assert.equal(await d.$('range-name').getAttribute('aria-invalid'), 'true'); await d.clean('without a name'); assert.equal(posted(d, 'save').length, 0); await d.page.keyboard.type('B'); await d.$('range-nameless').waitFor({ state: 'hidden' }); await d.page.keyboard.type('ig pairs'); await d.page.click('#range-keep'); await d.says('.range-side .fine', 'Kept.'); assert.deepEqual(kept(d), ['Big pairs = TT+'])
  // both are missing: each sentence stands below its own field. A name stays when only hands are taken back
  await d.page.click('#range-new'); await written(d, ''); await d.page.fill('#range-text', 'hello'); await d.page.click('#range-keep'); await d.says('#range-nameless', 'Give this range a name first.'); await d.says('#range-problem', '"hello" (piece 1) is no hand.'); await still(d); await d.says('#range-nameless', 'Give this range a name first.'); await d.clean('two sentences')
  await type(d, 'AA'); await written(d, 'AA'); await field(d, 'KK').click(); await written(d, 'KK+'); await d.page.fill('#range-name', 'The best'); await d.page.click('#range-back'); await written(d, 'AA'); assert.equal(await d.$('range-name').inputValue(), 'The best')
})

ui('text and square changed quickly one after the other: nothing is lost, and what was not read yet can be taken back', { allow: FAILED_REQUEST }, async (d) => {
  await open(d); await type(d, '77+'); await written(d, '77+')
  // a field is pressed before the app has read the text: both count
  let free = hold(d, '/range/read'); await d.page.fill('#range-text', 'QQ+, AKs'); await field(d, '22').click(); free(); await written(d, 'QQ+, 22, AKs'); assert.deepEqual(await names(d), expand('QQ+, 22, AKs')); await d.page.click('#range-back'); await written(d, 'QQ+, AKs'); assert.deepEqual(await names(d), expand('QQ+, AKs')); await d.page.click('#range-back'); await written(d, '77+'); assert.deepEqual(await names(d), expand('77+'))
  // the text is changed before the app has written that of the square: nobody writes over it
  free = hold(d, '/range/read'); await field(d, 'AKs').click(); await d.page.fill('#range-text', 'JJ+'); free(); await still(d); assert.equal(await text(d), 'JJ+'); assert.deepEqual(await names(d), expand('JJ+')); await d.page.click('#range-back'); await written(d, '77+, AKs'); await d.page.click('#range-back'); await written(d, '77+')
  // a text that cannot be read goes first, the hands stay
  await d.page.fill('#range-text', '77+, AKx'); await d.says('#range-problem', '"AKx" (piece 2) is no hand.'); await d.page.click('#range-back'); await written(d, '77+'); await d.$('range-problem').waitFor({ state: 'hidden' }); assert.deepEqual(await names(d), expand('77+')); assert.equal(await d.$('range-text').getAttribute('aria-invalid'), null)
})

ui('another range is opened: hands, text, name and title always belong together, and "Take back" brings back all of them', { allow: FAILED_REQUEST }, async (d) => {
  for (const [name, t] of [['loose CALLER', 'QQ+'], ['Another one', '55, 44']]) d.f.library.answer('POST /api/library/range/save', null, { name, text: t })
  const all = async () => [await d.text('.range-head h2'), await d.$('range-name').inputValue(), await text(d), (await names(d)).join(' ')], unnamed = ['A new range', '', 'KK, KJs+', 'KJs KK KQs'], caller = ['loose CALLER', 'loose CALLER', 'QQ+', 'AA KK QQ']
  await open(d); for (const n of ['KK', 'KQs', 'KJs']) await field(d, n).click(); await written(d, 'KK, KJs+'); await line(d, 'loose CALLER').click(); await written(d, 'QQ+'); await still(d); assert.deepEqual(await all(), caller)
  await d.page.click('#range-back'); await still(d); assert.deepEqual(await all(), unnamed); assert.equal(await d.page.locator('.choose-line[aria-current]').count(), 0); await field(d, 'AA').click(); await written(d, 'KK+, KJs+'); await d.says('#range-keep', 'Keep this range'); await d.page.click('#range-keep'); await d.says('#range-nameless', 'Give this range a name first.'); assert.deepEqual(kept(d).sort(), ['Another one = 55-44', 'loose CALLER = QQ+']); await d.page.click('#range-back'); await written(d, 'KK, KJs+')
  // the hands of the range are still on their way: a field that is pressed now belongs to the hands that can be seen, not to the name of the other range
  const free = hold(d, '/range/read'); await line(d, 'loose CALLER').click(); await d.page.waitForTimeout(200); assert.deepEqual(await all(), unnamed, 'nothing changes in part'); await field(d, 'AA').click(); free(); await written(d, 'KK+, KJs+'); await still(d); assert.deepEqual(await all(), ['A new range', '', 'KK+, KJs+', 'AA KJs KK KQs'])
  // a change was kept: what is taken back after that is not what is kept
  await line(d, 'loose CALLER').click(); await written(d, 'QQ+'); await field(d, 'JJ').click(); await written(d, 'JJ+'); await d.page.click('#range-keep'); await d.says('.range-side .fine', 'Kept.'); await d.page.click('#range-back'); await written(d, 'QQ+'); await d.says('.range-side', 'You have changed this range. The change is not kept yet.'); assert.equal(await d.$('range-keep').isDisabled(), false); assert.ok(kept(d).includes('loose CALLER = JJ+'))
  // while one range is being kept another one is opened: each keeps its own hands
  const done = hold(d, '/range/save'); await d.page.click('#range-keep'); await line(d, 'Another one').click(); await written(d, '55-44'); done(); await until(() => kept(d).includes('loose CALLER = QQ+')); await still(d); assert.deepEqual(await all(), ['Another one', 'Another one', '55-44', '44 55'])
  // the question belongs to the range it names
  await d.page.click('.range-side .btn.quiet'); await d.says('.range-side .asking', 'Delete "Another one"? This cannot be undone.'); await line(d, 'loose CALLER').click(); await written(d, 'QQ+'); assert.equal(await d.page.locator('.range-side .asking').isVisible(), false); assert.equal(d.f.library.ranges.length, 2)
  await d.page.click('.range-side .btn.quiet'); await d.says('.range-side .asking', 'Delete "loose CALLER"?'); await d.page.click('.range-side .asking .btn >> nth=0'); await until(() => d.f.library.ranges.length === 1); assert.deepEqual(kept(d), ['Another one = 55-44'])
})

ui('a range that another window has kept appears by itself, and a lost connection loses no hand', { allow: FAILED_REQUEST }, async (d) => {
  await open(d); d.f.library.answer('POST /api/library/range/save', null, { name: 'From elsewhere', text: 'AA' }); d.f.push(); await d.says('.choose-lines[aria-label="Your ranges"]', 'From elsewhere')
  await field(d, 'KK').click(); await written(d, 'KK'); await d.f.vanish(); await d.page.waitForFunction(() => document.documentElement.dataset.link === 'lost'); await field(d, 'QQ').click(); await field(d, 'JJ').click(); assert.deepEqual(await names(d), ['JJ', 'KK', 'QQ']); assert.equal(await d.$('range-keep').isDisabled(), true)
  await d.f.comeBack(); await written(d, 'KK-JJ'); await d.page.fill('#range-name', 'Later'); assert.equal(await d.$('range-keep').isDisabled(), false); d.f.library.refuse['POST /api/library/range/save'] = 'The disk is full.'; await d.page.click('#range-keep'); await d.says('#range-problem', 'The disk is full.'); assert.deepEqual(await names(d), ['JJ', 'KK', 'QQ'])
})

ui('the part "Ranges" in windows from 640 x 360 to 3840 x 2160', {}, async (d) => {
  for (const [name, t] of [['My first raise from the button, six players, everybody has 100 big blinds', '22+, A2s+, K5s+, Q8s+, J8s+, T8s+, 97s+, 87s, 76s, A7o+, KTo+, QTo+'], ['BB', 'TT-22, AJs-A2s:0.5, KQs-K8s, AQo-ATo, KQo, KJo:0.35']]) d.f.library.answer('POST /api/library/range/save', null, { name, text: t })
  await open(d); await d.page.click('.choose-line:has-text("My first raise")'); await still(d); await field(d, '55').click(); await d.says('.range-side', 'You have changed this range.')
  for (const [width, height] of [[640, 360], [683, 467], [760, 900], [911, 512], [1024, 700], [1100, 800], [1101, 621], [1280, 720], [1366, 768], [1920, 1080], [3072, 1728], [3840, 2160]]) { await d.page.setViewportSize({ width, height }); await d.page.waitForTimeout(80); await d.clean(width + 'x' + height); await d.page.evaluate(() => { for (const e of document.querySelectorAll('main, .range-list .scroll')) e.scrollTop = 1e6; document.scrollingElement.scrollTop = 1e6 }); await d.clean(width + 'x' + height + ', the end'); await d.page.evaluate(() => { document.scrollingElement.scrollTop = 0; document.querySelector('main').scrollTop = 0 }) }
  await d.page.setViewportSize({ width: 1366, height: 768 }); assert.ok(await d.page.evaluate(() => { const r = document.querySelector('.range-square .matrix').getBoundingClientRect(); return r.bottom < innerHeight }), 'the whole square is in the window')
})
