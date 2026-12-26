'use strict'
// Charts before the flop and the walk through a hand (explorer.js): the groups of hands, the strategy for all hands, the hands of the players, and the way from one place of a hand to the next.
//   node --test tests/ui/library-explorer.test.js
const { test, before } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { registerHooks } = require('node:module')
const browser = require('./browser.js'), { FAILED_REQUEST } = browser, { still, until, readRange } = require('./library-service.js'), { cardsIn } = require('./library-spots.js'), { UserError } = require('../../app/service/errors.js')

registerHooks({ load: (url, about, next) => next(url, url.includes('/app/ui/') ? { ...about, format: 'module' } : about) })
let M, E
before(async () => { M = await import('../../app/ui/matrix.js'); E = await import('../../app/ui/explorer.js') })

const ui = (name, options, run) => browser.ui(name, { media: { reducedMotion: 'reduce' }, scene: 'library', ...options }, run), h = (name) => M.KINDS.find((k) => k.name === name).h, pair = (text) => M.comboOf(...cardsIn(text)), plain = (s) => s.replace(/[\u00a0\s]+/g, ' ').trim()
const open = async (d) => { await d.tab('library'); await d.page.click('label:has(input[name=library-view][value=explorer])'); await d.page.locator('.next-move').first().waitFor(); await still(d) }
const go = async (d, words) => { await d.page.locator('.next-move', { hasText: words }).first().click(); await still(d) }, field = (d, name) => d.page.locator('.explorer-square .combo[data-h="' + h(name) + '"]'), says = async (d, name) => plain(await field(d, name).getAttribute('aria-label'))
const deal = async (d, cards) => { for (const c of cardsIn(cards)) await d.page.click('.deck-card[data-card="' + c + '"]'); await still(d) }, heading = (d) => d.text('.explorer-square h2'), next = async (d) => (await d.page.locator('.next-move').allInnerTexts()).map(plain), way = async (d) => (await d.page.locator('.way button').evaluateAll((l) => l.map((b) => b.childNodes[0].textContent + [...b.querySelectorAll('.sr')].map((x) => x.textContent).join('')))).map(plain)
const asked = (d, name) => d.f.requests.filter((r) => r.name === name), charts = (d) => asked(d, 'GET /api/library/chart').map((r) => Object.fromEntries(new URLSearchParams(r.query))), nodes = (d) => asked(d, 'POST /api/library/node').map((r) => r.body)
/** From the first chart (six players, 100 BB, BTN to act) to the flop: BTN raises to 2.5 BB, SB folds, BB calls. */
const toFlop = async (d, cards = '7c8h9s') => { await go(d, 'Raise to 2.5'); await go(d, 'Fold'); await go(d, 'Call'); if (cards) await deal(d, cards) }

// ---- without a browser

test('before the flop every kind of hand is in exactly one group', () => {
  const list = E.groupsOf([]), all = list.flatMap((g) => g.hands); assert.equal(all.length, 169); assert.equal(new Set(all).size, 169); const of = (name) => list.find((g) => g.hands.includes(h(name))).name
  assert.deepEqual(['TT', '99', '55', 'KTs', 'ATo', 'A9s', 'A2o', '76s', '32s', '86s', '95s', 'T9o', 'JTs', 'T8s', 'KQo'].map(of), ['Pair TT to AA', 'Pair 66 to 99', 'Pair 22 to 55', 'Two cards T or higher, one suit', 'Two cards T or higher, two suits', 'Ace with a lower card, one suit', 'Ace with a lower card, two suits', 'Neighbours of one suit (like 76s)', 'Neighbours of one suit (like 76s)', 'One rank between, one suit (like 86s)', 'Other cards of one suit', 'Other cards', 'Two cards T or higher, one suit', 'One rank between, one suit (like 86s)', 'Two cards T or higher, two suits'])
})
test('after the flop: what two cards make with the shared ones, and what they could still become', () => {
  const groups = (cards, board) => { const list = E.groupsOf(cardsIn(board)), c = pair(cards); return list.filter((g) => g.hands.includes(c)).map((g) => g.name) }
  for (const [cards, board, ...want] of [['AhAd', '7c8h9s', 'Pair above the shared cards'], ['JcTd', '7c8h9s', 'Straight'], ['9h9d', '7c8h9s', 'Three of a kind'], ['9h8d', '7c8h9s', 'Two pair'], ['Ad9h', '7c8h9s', 'Top pair'], ['2h2d', '7c8h9s', 'Low or middle pair'], ['KhQh', '7h8h2s', 'No pair', 'One card short of a flush'], ['Td5d', '7c8h9s', 'No pair', 'Straight draw with two or more ranks'], ['Th6d', '7c8h9s', 'Straight'],
    ['QhTd', '7c8h2s', 'No pair'], ['JhTd', '7c8h2s', 'No pair', 'Straight draw with one rank (gutshot)'], ['Ah2h', '7h8h9h', 'Flush'], ['AhKd', '7h8h9h', 'No pair', 'One card short of a flush'], ['7d7h', '7c8h8s', 'Full house'], ['8d8c', '7c8h8s', 'Four of a kind or better'], ['AhKd', '7c8h8s', 'No pair'], ['8dAc', '7c8h8s', 'Three of a kind'], ['Ad5h', '2c3h4s', 'Straight'], ['AdKh', '2c3h4s', 'No pair', 'Straight draw with one rank (gutshot)'],
    ['2c3d', '9c9d9h9sKd', 'No pair'], ['AcKd', '5c6d7h8s9c', 'No pair'], ['TcKd', '5c6d7h8s9c', 'Straight'], ['KhQh', '7h8h2sTd3c', 'No pair']]) assert.deepEqual(groups(cards, board), want, cards + ' on ' + board)
  for (const board of ['7c8h9s', 'AsAdKh2c', '5c6c7c8c9d']) { const cards = cardsIn(board), list = E.groupsOf(cards), made = list.filter((g) => !/draw|short/.test(g.name)).flatMap((g) => g.hands), n = 52 - cards.length; assert.equal(made.length, n * (n - 1) / 2, board); assert.equal(new Set(made).size, made.length); assert.ok(made.every((c) => !M.COMBOS[c].some((x) => cards.includes(x)))) }
})
test('the groups are those of the marks that the service gives the hands (when both parts of the app are there)', { skip: !fs.existsSync(path.join(__dirname, '../../app/service/library/marks.js')) }, () => {
  const marks = require('../../app/service/library/marks.js'), name = (id) => marks.MARKS.get(id).name.replace(/ on the (flop|turn|river)$/, '')
  for (const { h: n, combos } of M.KINDS) assert.equal(E.groupsOf([]).find((g) => g.hands.includes(n)).name, name('cards:' + marks.kindOf(M.COMBOS[combos[0]])))
  for (const board of ['7c8h9s', 'AsAdKh', '2c3h4s', '7h8hTh', 'KcQdJs2h', '5c5d5h9s', '9c9d9h9sKd', '5c6c7c8c9d', 'AcKdQhJs9c', '2c2d7h7sKc']) {
    const cards = cardsIn(board), street = { 3: 'flop', 4: 'turn', 5: 'river' }[cards.length], here = E.groupsOf(cards), at = Array.from({ length: 1326 }, () => []); for (const g of here) for (const c of g.hands) at[c].push(g.name)
    M.COMBOS.forEach((own, c) => { if (own.some((x) => cards.includes(x))) { assert.deepEqual(at[c], []); return } const want = [name('hand-' + street + ':' + marks.handOf(own, cards)), ...(street === 'river' ? [] : marks.drawsOf(own, cards).map((d) => name('draw-' + street + ':' + d)))]; assert.deepEqual(at[c].slice().sort(), want.sort(), M.cardName(own[0]) + M.cardName(own[1]) + ' on ' + board) })
  }
})
test('a group counts what the player can still have, and a hand with twelve pairs of cards counts twelve times', () => {
  const s = { hands: 169, actor: 2, choices: [{ type: 'fold' }, { type: 'raise', amount: 200 }], shares: [Array(169).fill(1000), Array(169).fill(0)], ranges: { 2: Array(169).fill(0) } }, set = (name, held, raises) => { s.ranges[2][h(name)] = held; s.shares[0][h(name)] = 1000 - raises; s.shares[1][h(name)] = raises }
  set('AA', 1000, 1000); set('AKo', 500, 500); set('KQs', 1000, 0); const both = E.partOf(s, [h('AA'), h('AKo')]); assert.equal(both.part, 12 / 16, 'AA counts 6, AKo half of 12, KQs 4'); assert.deepEqual(both.shares.map((x) => Math.round(x * 1000)), [250, 750]); assert.deepEqual(E.partOf(s, [h('72o')]), { part: 0, shares: [0, 0] })
  s.shares.forEach((r) => { r[h('AA')] = -1 }); assert.equal(E.partOf(s, [h('AA')]).part, 0, 'a hand that was never learned counts nowhere')
})
test('the difference between two versions: folding, calling, raising and all-in are compared, not every size of a raise', () => {
  const strategy = (sizes, rows) => ({ hands: 169, choices: [{ type: 'fold', amount: 0 }, { type: 'call', amount: 0 }, ...sizes.map((amount) => ({ type: 'raise', amount }))], shares: rows.map((x) => Array(169).fill(x)) }), a = strategy([200, 300], [200, 100, 400, 300]), b = strategy([250, 5000], [500, 100, 300, 100]), [one] = E.differ(a, b, 5000)
  assert.deepEqual(one.change.map((x) => Math.round(x * 100)), [30, 0, -40, 10]); assert.equal(Math.round(one.off * 100), 40); assert.equal(E.differ(a, a, 5000).every((x) => x.off === 0), true); b.shares.forEach((r) => { r[7] = -1 }); assert.equal(E.differ(a, b, 5000)[7], null)
})

// ---- charts

ui('a chart: who has to act, what it costs, every hand with its actions, and where the numbers come from', {}, async (d) => {
  await open(d); assert.deepEqual(charts(d), [{ kind: 'cash', players: '6', depthBB: '100', ante: 'none', position: 'BTN', facing: 'nothing', version: '5.41' }]); assert.equal(await heading(d), 'Before the flop: BTN has to act'); await d.says('.explorer-square .meta', 'Pot 1.5 BB, 1.0 BB to call, 3 players in the hand'); await d.says('.source', 'Solver 5.41, learned beforehand, an estimate')
  assert.deepEqual((await next(d)).map((x) => x.replace(/ [\d.]+%$/, '')), ['Fold', 'Call', 'Raise to 2.0 BB', 'Raise to 2.5 BB']); const parts = (await next(d)).map((x) => parseFloat(/([\d.]+)%$/.exec(x)[1])); assert.ok(Math.abs(parts.reduce((a, b) => a + b) - 100) < 0.3, String(parts))
  assert.match(await says(d, 'AA'), /^AA, pair of aces: raise to 2\.5 BB \d+ of 100 times and raise to 2\.0 BB \d+ of 100 times$/); assert.match(await says(d, '72o'), /^72o, seven two offsuit: fold 100 of 100 times$/); await d.says('.explorer-side', 'This strategy was learned beforehand, from hands that the solver played against itself. The numbers are estimates.')
  assert.deepEqual(await way(d), ['UTG, HJ and CO fold']); await d.says('.this-hand', 'Press a field of the square to look at one hand.'); assert.equal(await d.page.locator('.groups .group').count(), 11); await d.clean('a chart')
})

ui('every field of the form asks for its chart; what was chosen stays as long as it exists', { allow: FAILED_REQUEST }, async (d) => {
  await open(d); const last = () => charts(d).at(-1), facing = () => d.page.locator('#chart-before').evaluate((s) => s.selectedOptions[0].textContent), pick = async (id, value) => { await d.page.selectOption('#chart-' + id, value); await still(d) }
  assert.deepEqual(await d.page.locator('#chart-before optgroup').evaluateAll((l) => l.map((g) => g.label)), ['Nobody has bet before', 'Somebody has only called the big blind', 'Somebody has raised', 'Somebody has gone all-in', 'You have raised, and somebody raises again (3-bet)'])
  await pick('before', 'CO raise 2.5'); assert.equal(last().facing, 'CO raise 2.5'); assert.equal(await heading(d), 'Before the flop: BTN has to act'); assert.deepEqual(await way(d), ['UTG and HJ fold', 'CO raises to 2.5 BB'])
  await pick('position', 'BB'); assert.deepEqual([last().position, last().facing], ['BB', 'CO raise 2.5'], 'the raise of CO is still possible'); await pick('position', 'UTG'); assert.deepEqual([last().position, last().facing], ['UTG', 'nothing'], 'nobody can have raised before UTG'); await d.says('.chart-form', 'UTG: under the gun, acts first before the flop.')
  await pick('players', '2'); assert.deepEqual([last().players, last().position], ['2', 'BTN/SB'], 'UTG is not there any more'); await pick('kind', 'tournament'); assert.equal(last().kind, 'tournament'); await pick('ante', 'big'); assert.equal(last().ante, 'big'); await d.page.click('[data-depth="20"]'); await still(d); assert.equal(last().depthBB, '20'); assert.equal(await d.page.locator('[data-depth="20"]').getAttribute('aria-pressed'), 'true')
  await pick('version', '5.40'); assert.equal(last().version, '5.40'); await d.says('.source', 'Solver 5.40, learned beforehand'); await d.says('.explorer-side', 'What the players can hold comes from solver 5.41.')
  await d.page.fill('#chart-depth', '7,5'); await d.page.locator('#chart-depth').blur(); await still(d); assert.equal(last().depthBB, '7.5', 'a comma is a point'); const n = charts(d).length; await d.page.fill('#chart-depth', '2000'); await d.page.locator('#chart-depth').blur(); await d.says('.explorer-square .problem', 'Write a stack from 1 to 1,000 big blinds.'); assert.equal(await d.$('chart-depth').getAttribute('aria-invalid'), 'true'); assert.equal(charts(d).length, n)
  await d.page.fill('#chart-depth', '60'); await d.page.locator('#chart-depth').blur(); await still(d); assert.equal(await d.page.locator('.explorer-square .problem').isVisible(), false); await pick('version', '5.41'); await pick('position', 'BB'); assert.match(await facing(), /^BTN\/SB (raises|only)/)
  d.f.library.chart = () => { throw new UserError('bad-chart', 'This chart is not possible.') }; await pick('ante', 'none'); await d.says('.explorer-square .problem', 'This chart is not possible.'); assert.equal(await d.page.locator('.next-move').count() > 0, true, 'what was there stays')
})

ui('only the newest question counts: the page ends the older one, and its answer does not take the place of the newer one', {}, async (d) => {
  await open(d); const real = d.f.answer.bind(d.f); let free; const gate = new Promise((r) => { free = r }); d.f.answer = async (req, res) => { if (/chart\?.*position=CO/.test(req.url)) await gate; return real(req, res) }
  await d.page.selectOption('#chart-position', 'CO'); await d.says('.explorer-square [role=status]', 'The solver is asked'); const older = d.page.waitForEvent('requestfailed', (r) => /chart\?.*position=CO/.test(r.url())); await d.page.selectOption('#chart-position', 'SB'); await d.page.waitForFunction(() => document.querySelector('.explorer-square h2').textContent.includes('SB has to act')); assert.equal((await older).failure().errorText, 'net::ERR_ABORTED'); free(); await still(d)
  assert.equal(await heading(d), 'Before the flop: SB has to act'); assert.equal(await d.$('chart-position').inputValue(), 'SB'); assert.equal(await d.text('.explorer-square [role=status]'), '')
})

ui('a chart that takes its time is a calculation: it can be followed at the top, and nobody waits for it when something else is chosen', { config: { hands: 4 }, allow: FAILED_REQUEST }, async (d) => {
  await open(d); const n = charts(d).length; await d.page.selectOption('#chart-version', '5.39'); await still(d); assert.equal(charts(d).length, n, 'half a minute only when asked for'); await d.says('.chart-form', 'It is asked for each of the 169 hands, and it does not know what has happened before.'); await d.page.click('#chart-make'); await d.says('.library-work', 'Making the chart for BTN'); await d.says('.explorer-square [role=status]', 'This takes longer. How far it is stands at the top.'); assert.equal(await d.$('chart-make').isDisabled(), true)
  d.f.library.finish(); d.f.push(); await d.says('.source', 'Solver 5.39, played out, an estimate'); await still(d); await d.says('.holders', 'not known'); assert.deepEqual((await d.page.locator('#explorer-view option').allTextContents()).map(plain), ['What BTN does with every hand'], '5.39 says nothing about the hands of the players'); assert.equal(await d.$('chart-make').isEnabled(), true)
  await d.page.click('#chart-make'); await until(() => d.f.library.job); const { id } = d.f.library.job; await d.page.selectOption('#chart-version', '5.41'); await until(() => asked(d, 'POST /api/library/job/cancel').some((r) => r.body.id === id)); await d.says('.source', 'Solver 5.41'); assert.equal(await d.page.locator('.explorer-square .problem').isVisible(), false)
  await d.page.click('[data-depth="20"]'); await still(d); await d.page.selectOption('#chart-before', 'push'); await d.says('.chart-form', 'For all-in or fold every hand is played out.'); await d.page.click('#chart-make'); await until(() => d.f.library.job); d.f.library.fail('The solver did not answer in time. Please try again.'); d.f.push(); await d.says('.explorer-square .problem', 'The solver did not answer in time. Please try again.'); assert.equal(await d.$('chart-make').isEnabled(), true)
})

// ---- the walk through a hand

ui('a walk: a press on an action goes on, cards are chosen for every street, and every step can be taken back', {}, async (d) => {
  await open(d); await go(d, 'Raise to 2.5'); assert.equal(await heading(d), 'Before the flop: SB has to act'); assert.deepEqual(await way(d), ['UTG, HJ and CO fold', 'BTN raises to 2.5 BB']); await go(d, 'Fold'); await go(d, 'Call'); assert.equal(await heading(d), 'The flop is missing: choose three cards.'); assert.equal(await d.page.locator('.explorer-square .matrix').isVisible(), false); await d.clean('the cards')
  await d.page.click('.deck-card[data-card="20"]'); await d.says('#explorer-missing', 'Choose three cards for the flop. 1 chosen.'); assert.equal(await d.page.locator('.deck-card[data-card="20"]').getAttribute('aria-pressed'), 'true'); await d.page.click('.deck-card[data-card="20"]'); assert.equal(await d.text('#explorer-missing'), 'Choose three cards for the flop.'); await deal(d, '7c8h9s')
  assert.equal(await heading(d), 'On the flop: BB has to act'); await d.says('.explorer-square .meta', 'Pot 5.5 BB, nothing to call, 2 players in the hand'); assert.deepEqual(await way(d), ['UTG, HJ and CO fold', 'BTN raises to 2.5 BB', 'SB folds', 'BB calls 1.5 BB', 'Flop seven of clubs, eight of hearts, nine of spades']); assert.equal(nodes(d).at(-1).spot.board, '7c8h9s'); assert.equal((await next(d))[0].startsWith('Check'), true); await d.clean('the flop')
  await go(d, 'Check'); await go(d, 'Check'); await d.says('#explorer-missing', 'Choose the next card.'); const gone = await d.page.locator('.deck-card:disabled').evaluateAll((l) => l.map((b) => Number(b.dataset.card)).sort((a, b) => a - b)); assert.deepEqual(gone, cardsIn('7c8h9s').sort((a, b) => a - b), 'what lies on the table cannot be chosen again'); await deal(d, '2d'); assert.equal(await heading(d), 'On the turn: BB has to act')
  // back: one step, then the cards of the flop are chosen again, then the time before the raise
  await d.page.click('#explorer-back'); await still(d); assert.equal(await heading(d), 'On the flop: BTN has to act'); assert.equal(nodes(d).at(-1).spot.board, '7c8h9s'); await d.page.click('.way button:has-text("Flop")'); await still(d); assert.equal(await heading(d), 'The flop is missing: choose three cards.'); await d.page.click('#explorer-random'); await still(d); assert.equal(await heading(d), 'On the flop: BB has to act'); assert.equal(cardsIn(nodes(d).at(-1).spot.board).length, 3)
  await d.page.click('.way button:has-text("BTN raises")'); await still(d); assert.equal(await heading(d), 'Before the flop: BTN has to act'); assert.deepEqual([nodes(d).at(-1).spot.board, nodes(d).at(-1).spot.actions.length], ['', 3]); await d.page.click('.way button:has-text("UTG, HJ and CO fold")'); await still(d); assert.equal(await heading(d), 'Before the flop: UTG has to act'); assert.equal(await d.page.locator('#explorer-back').isVisible(), false)
  for (const x of ['Fold', 'Fold', 'Fold', 'Fold', 'Fold']) await go(d, x); assert.equal(await heading(d), 'The hand is over.'); await d.says('.explorer-square .empty', 'The hand is over here. Go one step back, or press an action in the line above.'); await d.page.click('#explorer-back'); await still(d); assert.equal(await heading(d), 'Before the flop: SB has to act')
})

ui('the number of players changes: whoever acts as late as before is asked, and every position of the app is known here', {}, async (d) => {
  await open(d); const { LABELS } = require('../../app/engine/position-map.js'), at = async (n) => { await d.page.selectOption('#chart-players', String(n)); await still(d); return [charts(d).at(-1).position, (await d.page.locator('#chart-position option').allTextContents())] }
  await d.page.selectOption('#chart-position', 'HJ'); await still(d); for (const [n, want] of [[8, 'HJ'], [4, 'UTG'], [6, 'UTG'], [3, 'BTN'], [2, 'BTN/SB'], [7, 'SB'], [5, 'SB']]) assert.deepEqual(await at(n), [want, LABELS[n]], n + ' players'); assert.equal(await d.page.locator('.explorer-square .problem').isVisible(), false)
})

ui('an own amount for a raise, with its limits', {}, async (d) => {
  await open(d); const problem = () => d.text('.explorer-square .problem'); await d.says('.own-move', 'Another raise, to'); await d.page.click('#explorer-send'); assert.equal(await problem(), 'Write the amount as a number, for example 7.5.'); await d.page.fill('#explorer-amount', '1.5'); await d.page.press('#explorer-amount', 'Enter'); assert.equal(await problem(), 'This is possible from 2 to 100 BB.'); await d.page.fill('#explorer-amount', '101'); await d.page.click('#explorer-send'); assert.equal(await problem(), 'This is possible from 2 to 100 BB.')
  await d.page.fill('#explorer-amount', '3,2'); await d.page.press('#explorer-amount', 'Enter'); await still(d); assert.equal((await way(d)).at(-1), 'BTN raises to 3.2 BB'); assert.deepEqual(nodes(d).at(-1).spot.actions.at(-1), { type: 'raise', amount: 320 }); assert.equal(await d.$('explorer-amount').inputValue(), ''); await go(d, 'Fold'); await go(d, 'Call'); await deal(d, 'KcQd2s'); await d.says('.own-move', 'Another bet')
})

ui('groups of hands: how often each action is taken with them; a press shows only these hands', {}, async (d) => {
  await open(d); await toFlop(d); const names = await d.page.locator('.group b').allInnerTexts(); assert.deepEqual(names.slice(0, 3), ['Straight', 'Three of a kind', 'Two pair']); assert.ok(names.includes('Straight draw with two or more ranks'))
  await d.page.click('.group:has-text("Three of a kind")'); await d.says('#explorer-meaning', 'Only the hands of the group "Three of a kind" are shown.'); assert.match(await says(d, '99'), /^99, pair of nines: bet /); assert.equal(await says(d, 'AKo'), 'AKo, ace king offsuit: not in the group "Three of a kind"'); await d.says('.groups', 'Bet 4.2 BB'); assert.equal(await d.page.locator('.group:has-text("Three of a kind")').getAttribute('aria-pressed'), 'true'); await d.clean('a group')
  await d.page.keyboard.press('Escape'); assert.equal(await d.page.locator('#explorer-meaning').isVisible(), false); assert.match(await says(d, 'AKo'), /of 100 times/); assert.equal(asked(d, 'POST /api/emergency-stop').length, 0, 'Esc has only closed the group')
})

ui('one hand: its actions, each pair of cards, the own hand is marked, and a calculation of its own', {}, async (d) => {
  await open(d); await field(d, 'A5s').click(); await d.says('.one-kind', 'A5s ace five suited'); assert.match(await d.text('.hand-shares'), /^Raise to 2\.0 BB \d+% Raise to 2\.5 BB \d+%$/); assert.equal(await d.page.locator('.pairs-of-cards').isVisible(), false); await d.page.click('#explorer-mine'); await d.says('#explorer-mine', 'My hand, marked'); assert.match(await says(d, 'A5s'), /, your hand$/); assert.deepEqual(await d.page.locator('.explorer-square .combo[data-mine] b').allTextContents(), ['A5s'], 'it has a frame')
  await d.page.click('#explorer-hand'); await d.says('.this-hand .worth', 'Raise to 2.5'); const sent = asked(d, 'POST /api/library/answer').at(-1).body; assert.deepEqual([sent.version, sent.spot.hero, cardsIn(sent.spot.cards).length], ['5.41', 0, 2]); assert.equal(M.KINDS[M.kindOf(...cardsIn(sent.spot.cards))].name, 'A5s')
  // the numbers belong to this place: when the hand goes on, they are taken away, and the own hand stays marked
  await toFlop(d, '7c5h9s'); assert.equal(await d.page.locator('.this-hand .worth').isVisible(), false); assert.match(await says(d, 'A5s'), /, your hand$/); await d.says('.one-kind', 'A5s'); assert.equal(await d.page.locator('.pair-row').count(), 3, 'one five lies on the table'); await d.page.click('.pair-row >> nth=1'); await d.says('.one-kind', /ace of \w+ and five of \w+/); assert.equal(await d.page.locator('.pair-row >> nth=1').getAttribute('aria-pressed'), 'true'); await d.clean('one hand')
  await field(d, 'KQs').click(); await d.says('.one-kind', 'KQs'); assert.equal(await d.text('#explorer-mine'), 'This is my hand'); await field(d, 'KQs').click(); await d.says('.one-kind', 'A5s'); await d.page.click('#explorer-mine'); assert.doesNotMatch(await says(d, 'A5s'), /your hand/)
})

ui('a calculation of one hand is ended and not shown when another hand or another place is looked at, and the button is free again', {}, async (d) => {
  await open(d); await field(d, 'A5s').click(); const real = d.f.answer.bind(d.f); let free; const gate = new Promise((r) => { free = r }); d.f.answer = async (req, res) => { if (/library\/answer/.test(req.url)) await gate; return real(req, res) }; const ended = () => d.page.waitForEvent('requestfailed', (r) => /library\/answer/.test(r.url())), quiet = async () => { assert.equal(await d.$('explorer-hand').getAttribute('aria-busy'), null); assert.equal(await d.page.locator('.this-hand .worth').isVisible(), false); assert.equal(await d.page.locator('.explorer-square .problem').isVisible(), false) }
  await d.page.click('#explorer-hand'); let older = ended(); await go(d, 'Raise to 2.5'); await older; await quiet(); await d.page.click('#explorer-hand'); older = ended(); await field(d, 'A4s').click(); await older; await quiet(); free(); await still(d); await quiet()
  await d.page.click('#explorer-hand'); await d.page.locator('.this-hand .worth').first().waitFor()
})

// ---- other things to see in the square

ui('the hands of the players: in the list, in the square, and given by the user', { setup: (f) => f.library.answer('POST /api/library/range/save', null, { name: 'Tight caller', text: 'QQ+, AKs' }) }, async (d) => {
  await open(d); await toFlop(d); assert.deepEqual((await d.page.locator('.holder b').allInnerTexts()).map(plain), ['BTN', 'BB, has to act']); await d.says('.holders', /BTN 97\.5 BB behind about [\d.]+% of all hands/); await d.page.click('.holder:has-text("BTN")'); await d.says('#explorer-meaning', /^BTN can have about [\d.]+% of all hands here/); assert.equal(await d.$('explorer-view').inputValue(), 'range:0'); assert.equal(await says(d, 'AA'), 'AA, pair of aces: as likely as any other hand here'); assert.equal(await says(d, '72o'), '72o, seven two offsuit: not possible here'); await d.clean('the hands of a player')
  await d.page.click('.holder:has-text("BTN")'); assert.equal(await d.$('explorer-view').inputValue(), 'do'); await d.page.click('summary:has-text("Give the others hands of your choice")'); const box = d.page.locator('.opponents select'); assert.equal(await box.count(), 1, 'BB has to act, so only BTN can be given hands'); await box.selectOption({ label: 'Tight caller, 1.7%' }); await still(d); assert.deepEqual(nodes(d).at(-1).spot.ranges, { 0: 'QQ+, AKs' }); await d.page.click('.holder:has-text("BTN")'); assert.equal(await says(d, 'JJ'), 'JJ, pair of jacks: not possible here'); assert.equal(await says(d, 'KK'), 'KK, pair of kings: as likely as any other hand here')
  // it stays while the hand goes on: BB checks, and now BTN himself has to act, so it waits; after his check it counts again
  await go(d, 'Check'); assert.deepEqual(nodes(d).at(-1).spot.ranges, {}); await go(d, 'Check'); await deal(d, '2d'); assert.deepEqual(nodes(d).at(-1).spot.ranges, { 0: 'QQ+, AKs' })
  // the range is deleted in another window: nothing is calculated without it, and the page says why. With another choice it goes on
  const { library } = d.f, words = 'The range "Tight caller", which you gave BTN, was deleted. Choose other hands for BTN, or "As the solver sees it".', n = nodes(d).length
  library.answer('POST /api/library/range/delete', null, { id: library.ranges.find((r) => r.name === 'Tight caller').id }); d.f.push(); await d.says('.opponent-box .problem', words); assert.equal(await box.evaluate((b) => b.selectedOptions[0].textContent), 'Tight caller (deleted)')
  await d.page.selectOption('#explorer-view', 'other'); await d.says('.explorer-square .problem', words); assert.equal(nodes(d).length, n); await d.clean('a range that was deleted')
  await box.selectOption(''); await still(d); assert.equal(nodes(d).length, n + 1); assert.deepEqual(nodes(d).at(-1).spot.ranges, {}); for (const at of ['.opponent-box', '.explorer-square']) assert.equal(await d.page.locator(at + ' .problem').isVisible(), false, at)
})

ui('what another version does differently, and what every hand is worth', {}, async (d) => {
  await open(d); await d.page.selectOption('#explorer-view', 'other'); await d.says('#explorer-meaning', /^With the hands BTN can have here, 5\.40 does something else in about \d+ of 100 cases\./); assert.equal(nodes(d).at(-1).version, '5.40'); const other = (await d.page.locator('.explorer-square .combo').evaluateAll((l) => l.map((c) => c.getAttribute('aria-label')))).filter((x) => /5\.40 (raises|folds|checks or calls)/.test(x)); assert.ok(other.length > 5); assert.match(plain(other[0]), /5\.40 .* \d+ of 100 times (more|less)/); assert.equal(await says(d, '72o'), '72o, seven two offsuit: the same in both versions'); await d.clean('the difference')
  await d.page.selectOption('#explorer-view', 'worth'); await d.says('#explorer-meaning', 'What the best choice is worth, in big blinds, compared with folding. These are estimates.'); assert.equal(nodes(d).at(-1).values, true); assert.match(await says(d, 'AA'), /^AA, pair of aces: \+[\d.]+ big blinds$/); assert.equal(await says(d, '72o'), '72o, seven two offsuit: 0.00 big blinds', 'folding costs nothing more'); await d.clean('what hands are worth'); const n = nodes(d).length
  await d.page.selectOption('#explorer-view', { label: 'Fold' }); await d.says('#explorer-meaning', 'What it is worth to fold'); assert.equal(nodes(d).length, n, 'the numbers are there already'); await field(d, 'AA').click(); assert.match(await d.text('.hand-shares'), /Raise to 2\.5 BB \d+% \+\d\.\d\d ±0\.12 BB/)
  await go(d, 'Raise to 2.5'); assert.equal(await d.$('explorer-view').inputValue(), 'do', 'at the next place there are no values yet'); await go(d, 'Fold'); await go(d, 'Call'); await deal(d, '7c8h9s'); assert.equal(await d.page.locator('#explorer-view option', { hasText: 'The best choice' }).count(), 0, 'after the flop only a solved river has values')
})

ui('a river between two players can be solved; the flop and the turn lead to the page "Solver study"', {}, async (d) => {
  await open(d); await toFlop(d); await d.says('.river-box', 'A full solution of the flop or the turn between two players still needs solver 5.39.'); assert.equal(await d.$('explorer-solve').isVisible(), false); await go(d, 'Check'); await go(d, 'Check'); await deal(d, '2d'); await go(d, 'Check'); await go(d, 'Check'); await deal(d, '3d'); assert.equal(await heading(d), 'On the river: BB has to act'); await d.says('.river-box', 'Two players are left, so this river can be solved'); assert.equal(await d.$('explorer-study').isVisible(), false)
  await d.page.click('#explorer-solve'); await d.says('.source', 'Solver 5.41, solved for this river'); assert.equal(nodes(d).at(-1).solved, true); await d.says('.explorer-side', 'Another strategy could win at most 0.43% of the pot more against it.'); await d.says('.river-box', 'This river is solved.'); assert.equal(await d.$('explorer-solve').isVisible(), false); await d.page.selectOption('#explorer-view', 'worth'); await d.says('#explorer-meaning', 'What the best choice is worth'); await d.clean('a solved river')
  await go(d, 'Check'); assert.equal(nodes(d).at(-1).solved, undefined, 'the next place is asked for anew'); await d.page.click('.way button:has-text("Flop")'); await still(d); await deal(d, 'AcKd5h'); await d.page.click('#explorer-study'); await d.page.locator('#p-study').waitFor()
})

// ---- where a walk can begin, and what is kept

ui('a chart is kept under a name and opened again from the review; a decision of a hand leads here with the cards of the user', {}, async (d) => {
  await open(d); await d.page.selectOption('#chart-position', 'CO'); await still(d); await d.page.selectOption('#chart-before', 'HJ raise 3'); await still(d); await d.says('.explorer-side', 'Title'); await d.page.locator('.explorer-side input[type=text]').last().fill('CO against a raise'); await d.page.click('.explorer-side .btn:has-text("Keep this calculation")'); await until(() => d.f.library.calculations.length === 1); d.f.push(); await d.says('.explorer-side', 'You find it in the part "Review", under "Calculations".'); assert.equal(d.f.library.calculations[0].title, 'CO against a raise')
  await d.page.selectOption('#chart-position', 'SB'); await still(d); await d.page.click('label:has(input[name=library-view][value=review])'); const list = d.page.locator('.calculation'); if (!await list.first().isVisible()) await d.page.click('label:has(input[name=study-view][value=calculations])').catch(() => {}); await list.first().click(); await d.page.click('.btn:visible:has-text("Open it in the charts")'); await still(d)
  assert.equal(await heading(d), 'Before the flop: CO has to act'); assert.deepEqual([await d.$('chart-position').inputValue(), await d.$('chart-before').inputValue()], ['CO', 'HJ raise 3']); assert.deepEqual(await way(d), ['UTG folds', 'HJ raises to 3.0 BB'])
})

ui('without a connection nothing can be pressed; afterwards it goes on where it was', { allow: FAILED_REQUEST }, async (d) => {
  await open(d); await go(d, 'Raise to 2.5'); await field(d, 'AA').click(); await d.f.vanish(); await d.page.waitForFunction(() => document.documentElement.dataset.link === 'lost'); const free = () => d.page.locator('.explorer-part').evaluate((n) => [...n.querySelectorAll('button, input, select')].filter((x) => x.checkVisibility() && !x.matches(':disabled') && !x.matches('.combo, .group, .holder, #explorer-mine, .explorer-side input[type=text]')).map((x) => x.id || x.className || x.textContent)); assert.deepEqual(await free(), [])
  await d.f.comeBack(); await d.page.waitForFunction(() => document.documentElement.dataset.link === 'on'); await go(d, 'Fold'); assert.equal(await heading(d), 'Before the flop: BB has to act')
})

ui('in a small, a narrow and a very large window everything can be read and reached', {}, async (d) => {
  await open(d); await toFlop(d); await field(d, 'T9s').click()
  for (const [width, height] of [[1366, 768], [1280, 620], [1100, 800], [1024, 700], [760, 900], [640, 360], [3840, 2160]]) { await d.page.setViewportSize({ width, height }); await d.page.waitForTimeout(150); await d.clean('the flop in ' + width + ' x ' + height) }
  await d.page.setViewportSize({ width: 760, height: 900 }); await go(d, 'Check'); await go(d, 'Check'); await d.clean('the cards in a narrow window')
})

ui('damaged answers never break the page', {}, async (d) => {
  await open(d); const real = d.f.library.node.bind(d.f.library)
  for (const [i, broken] of [(c) => { delete c.strategy }, (c) => { c.strategy.players = null; c.strategy.ranges = null }, (c) => { c.notes = 'x'; c.strategy.choices[0].percent = null }, (c) => { c.here.history = null }, (c) => { c.strategy.method = 'other' }].entries()) {
    d.f.library.node = (b) => { const c = JSON.parse(JSON.stringify(real(b))); broken(c); return c }; await d.page.selectOption('#chart-position', i % 2 ? 'BTN' : 'CO'); await still(d); await d.page.locator('.next-move').last().click(); await still(d); assert.equal(await d.page.locator('.explorer-square h2').isVisible(), true, String(i))
  }
})
