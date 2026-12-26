'use strict'
// The page "Play" before the start: every choice with the mouse and with the keyboard, wrong entries, saved settings and
// saved games. What the page sends is given to the real check of the app (service/config.js), which must accept it as it is.
//   node --test tests/ui/setup.test.js
const { test, before } = require('node:test'), assert = require('node:assert/strict'), { registerHooks } = require('node:module')
const { ui, FAILED_REQUEST } = require('./browser.js'), { DEFAULTS } = require('./fixture.js'), app = require('../../app/service/config.js')

registerHooks({ load: (url, about, next) => next(url, url.includes('/app/ui/') ? { ...about, format: 'module' } : about) })
let S, O
before(async () => { S = await import('../../app/ui/setup.js'); O = await import('../../app/ui/opponents.js') })

const pick = (d, name, value) => d.page.click('label:has(input[name="' + name + '"][value="' + value + '"])')
const more = (d) => d.page.click('#more > summary'), focus = (d) => d.page.evaluate(() => document.activeElement.id), turn = (d, id) => d.page.click('.switch:has(#' + id + ')')
/** Presses Start, lets the app refuse it and gives back what was sent. */
async function sent(d) {
  d.f.failNext = { code: 'x', message: 'Not now.' }; await Promise.all([d.page.waitForResponse('**/api/session/start'), d.page.click('#setup-start')]); await d.says('#notes', 'Not now.')
  const { config } = d.f.requests.at(-1).body; assert.deepEqual(app.validateConfig(config), config, 'the app would change or refuse this'); return config
}
const LEVELS = [[50, 100, 10], [75, 150, 15], [100, 200, 25], [150, 300, 40], [200, 400, 50]].map(([sb, bb, ante]) => ({ sb, bb, ante, hands: 8 }))

// ---- the parts without a browser

test('the limits, the defaults and the prizes are those of the app', () => {
  assert.deepEqual(S.FALLBACK, app.defaults); assert.deepEqual(S.LIMITS, app.LIMITS); assert.deepEqual(S.PRIZES, app.PRIZES)
  assert.deepEqual(Object.keys(O.SOLVERS).sort(), ['solver', ...app.SOLVERS].sort()); assert.deepEqual(Object.keys(O.OPPONENTS).sort(), Object.keys(app.STYLES).sort(), 'everybody who can sit at a table has a name')
})

test('300,000 mixed settings: the page finds something wrong exactly when the app would refuse them', () => {
  let seed = 7; const r = () => (seed = (seed * 48271) % 2147483647) / 2147483647, of = (l) => l[Math.floor(r() * l.length)], some = (n, f) => Array.from({ length: n }, (_, i) => f(i))
  const number = () => of([0, 1, 2, 2.1, 2.0999, 5, 4.99, 10, 9.99, 25, 100, 1000, 1000.01, 10000, 10001, -3, NaN, 0.5, 12.345])
  const level = (i) => { const bb = of([1, 2, 20, 100 * (i + 1), 100 * (i + 1), 100 * (i + 1), 1e6, 1e6 + 1, 2.5, NaN]); return { sb: of([1, 0, bb / 2, bb / 2, bb / 2, bb, bb + 1, NaN]), bb, ante: of([0, 0, 1, bb / 10, bb, bb - 1, bb + 1, -1, 1.5]), hands: of([1, 8, 8, 8, 200, 201, 0, 1.5]) } }
  const WHO = ['solver', 'solver', 'solver', '5.41', '5.40', '5.39', ...Object.keys(app.STYLES), ...Object.keys(app.STYLES)], READY = Object.keys(S.STAGES).filter((x) => x !== 'own')
  const stage = () => ({ prizes: of([[50, 30, 20], [100], [60, 40.01], [60, 40.004], [20, 30], [30.001, 30.004], [0.01, 0.01], [50, 0], [NaN], some(20, () => 5), some(15, () => 6), some(8, () => 12.5), some(8, () => 12.51)]), others: some(of([0, 0, 1, 2, 10]), () => r() < 0.9 ? { players: of([1, 4, 100]), stackBB: of([0.1, 25, 40.126]) } : { players: of([0, 1, 10001, 2.5, NaN, 10000]), stackBB: of([0, 0.1, 10000, 10001, NaN]) }) })
  const plan = (k) => r() < 0.8 ? { sb: 50 * (k + 1), bb: 100 * (k + 1), ante: 10, hands: 8 } : level(k), accepts = (c) => { try { app.validateConfig(c); return true } catch { return false } }, count = { fine: 0, wrong: 0 }
  for (let i = 0; i < 300000; i++) {
    const seats = of([2, 3, 4, 5, 6, 7, 8]), mode = of(['practice', 'tournament', 'tournament', 'cash']), ante = of(mode === 'cash' ? ['each', 'none'] : ['each', 'big', 'none']), blinds = of(['fixed', 'rising', 'turbo', 'own']), payouts = of(['winner', 'top2', 'top3', 'top4', 'own'])
    // An own plan and own prizes are filled in by the page as soon as they are chosen, and where nobody pays an ante the field for it is not there.
    const levels = r() < 0.3 && !(mode === 'tournament' && blinds === 'own') ? null : some(of([1, 2, 3]), plan), prizes = r() < 0.3 && !(mode === 'tournament' && payouts === 'own') ? null : of([[50, 30, 20], [100], [60, 40], [33.34, 33.33, 33.33], [33.3, 33.3, 33.3], [20, 30, 50], [99.99, 0.01], [100, 0], some(8, () => 12.5), [NaN, 50], [70, 20, 11]])
    const chosen = { ...DEFAULTS, tables: of([1, 4, 4, 4, 10, 0, 11, 2.5, NaN]), mode, seats, stackBB: r() < 0.6 ? 25 : number(), stacks: r() < 0.7 ? null : some(seats, () => r() < 0.9 ? of([10, 25, 400]) : number()), ante, levelHands: r() < 0.7 ? 8 : of([1, 200, 201, 0, NaN, 2.5]), levels: levels && ante === 'none' ? levels.map((l) => ({ ...l, ante: 0 })) : levels, blinds, prizes, payouts,
      straddle: r() < 0.5, rake: r() < 0.7 ? 0 : of([5, 10, 10.1, -1, NaN, 2.55]), rakeCap: r() < 0.7 ? 0 : of([3, 100, 100.5, -1, NaN]), you: r() < 0.3, seed: r() < 0.8 ? null : of([1, 0, 4294967295, 4294967296, 1.5, NaN, -4]),
      solver: of(['5.41', '5.41', '5.41', '5.40', '5.39']), adapt: of(['off', 'careful', 'normal', 'quick', 'own', 'own']), adaptZ: r() < 0.7 ? 1.5 : of([0, 5, 5.01, -0.1, NaN, 2.33]), adaptLeast: r() < 0.7 ? 12 : of([1, 1000, 1001, 0, 2.5, NaN]), players: r() < 0.5 ? null : some(seats, () => of(WHO)), stage: r() < 0.6 ? null : r() < 0.5 ? S.stageOf(of(READY), { seats, stackBB: 25, stacks: null }) : stage() }
    const { config, wrong } = S.checked(chosen); count[wrong.length ? 'wrong' : 'fine']++
    if (wrong.length) assert.ok(!accepts(chosen), 'the page refuses what the app accepts: ' + JSON.stringify([wrong[0], chosen])); else assert.ok(accepts(JSON.parse(JSON.stringify(config))), 'the app refuses what the page accepts: ' + JSON.stringify(config))
    for (const w of wrong) assert.match(w.text, /^[A-Z][^{}]+[.]$/)
  }
  assert.ok(count.fine > 30000 && count.wrong > 30000, JSON.stringify(count))
})

test('a new level is higher and in round numbers; the sum of the prizes says what is missing', () => {
  let l = { ...LEVELS[0] }; const line = []; for (let i = 0; i < 8; i++) { line.push(l.sb + '/' + l.bb + '/' + l.ante); l = S.higher(l) }
  assert.deepEqual(line, ['50/100/10', '75/150/15', '125/250/25', '200/400/40', '300/600/60', '450/900/90', '750/1500/150', '1250/2500/250'])
  for (const first of [{ sb: 1, bb: 2, ante: 0, hands: 5 }, { sb: 3, bb: 3, ante: 1, hands: 1 }, { sb: 999, bb: 999999, ante: 9, hands: 200 }]) {
    const plan = [first]; while (plan.length < 30 && plan.at(-1).bb < 1e6) plan.push(S.higher(plan.at(-1)))
    plan.slice(1).forEach((x, i) => assert.ok(x.bb > plan[i].bb && x.sb >= plan[i].sb && x.hands === first.hands, JSON.stringify([plan[i], x]))); assert.deepEqual(S.checked({ ...DEFAULTS, mode: 'tournament', stackBB: 10, blinds: 'own', levels: plan }).wrong.filter((w) => !w.text.startsWith('With these blinds')), [])
  }
  assert.deepEqual([[50, 30, 20], [50, 30], [60, 50], [NaN, 50], [33.33, 33.33, 33.33]].map((x) => S.sumOf(x).text), ['Together 100%', 'Together 80%, 20% too little', 'Together 110%, 10% too much', 'Together 50%, 50% too little', 'Together 99.99%, 0.01% too little'])
})

test('one sentence describes the choices', () => {
  const says = (c, words) => assert.equal(S.describe({ ...DEFAULTS, ...c }), words)
  says({}, '4 tables, practice hands, 8 players each, stacks of 25 BB'); says({ tables: 1, seats: 2 }, '1 table, practice hands, 2 players, stacks of 25 BB'); says({ you: true, tables: 7, ante: 'none' }, '1 table with you in seat 1, practice hands, 8 players, stacks of 25 BB, no ante')
  says({ stacks: [10, 25, 1500], seats: 3 }, '4 tables, practice hands, 3 players each, stacks of 10 to 1,500 BB'); says({ stacks: [40, 40], seats: 2 }, '4 tables, practice hands, 2 players each, stacks of 40 BB')
  says({ mode: 'tournament', ante: 'big' }, '4 tables, tournament, 8 players each, stacks of 25 BB, fixed blinds, winner takes all, the big blind pays the ante'); says({ mode: 'tournament', blinds: 'turbo', levelHands: 1, payouts: 'top2', solver: '5.39' }, '4 tables, tournament, 8 players each, stacks of 25 BB, fast rising blinds every 1 hand, prizes for the top two, the old way of deciding')
  says({ mode: 'tournament', blinds: 'own', levels: LEVELS, payouts: 'own', prizes: [60, 40] }, '4 tables, tournament, 8 players each, stacks of 25 BB, own blind plan with 5 levels, own prizes for 2 places')
  says({ mode: 'cash', stackBB: 100, straddle: true, rake: 5, rakeCap: 3, refill: 'always' }, '4 tables, cash game, 8 players each, buy-in of 100 BB, with a straddle, 5% rake up to 3 BB, filled up before every hand'); says({ mode: 'cash', seats: 3, straddle: true, rake: 2.5 }, '4 tables, cash game, 3 players each, buy-in of 25 BB, 2.5% rake')
  // who plays, a stage of a tournament, how the solver adjusts: only what is not usual, and only where it makes a difference
  const A = '4 tables, practice hands, 4 players each', B = ', stacks of 25 BB'
  says({ seats: 4, players: ['solver', 'calls', 'wild', 'big'] }, A + ' (3 practice opponents)' + B); says({ seats: 4, players: ['5.41', '5.40', '5.40', 'calls'] }, A + ' (1 practice opponent, once EightMax 5.41 and twice EightMax 5.40)' + B); says({ seats: 4, players: ['5.39', '5.39', '5.39', '5.39'], solver: '5.40' }, A + ' (4 times The old way, 5.39)' + B); says({ seats: 4, players: ['solver', 'solver', 'solver', 'solver'] }, A + B)
  says({ seats: 4, you: true, players: ['calls', 'calls', 'solver', 'solver'], solver: '5.40' }, '1 table with you in seat 1, practice hands, 4 players (1 practice opponent)' + B + ', solver 5.40')
  for (const [kind, words] of [['near', 'near the prizes'], ['bubble', 'one before the prizes'], ['final', 'at the final table'], ['satellite', 'in a satellite']]) { says({ seats: 4, stage: S.stageOf(kind, { seats: 4, stackBB: 25 }) }, A + B + ', ' + words); says({ seats: 4, mode: 'cash', stage: S.stageOf(kind, { seats: 4, stackBB: 25 }) }, '4 tables, cash game, 4 players each, buy-in of 25 BB') }
  says({ seats: 4, stage: { prizes: [100], others: [] } }, A + B + ', at your own stage of a tournament'); says({ seats: 4, stacks: [40, 9, 55, 14], stage: S.stageOf('short', { seats: 4 }) }, A + ', stacks of 9 to 55 BB, at the final table with short stacks')
  says({ seats: 4, adapt: 'off' }, A + B + ', without adjusting to the players'); says({ seats: 4, adapt: 'careful' }, A + B + ', adjusting carefully'); says({ seats: 4, adapt: 'quick' }, A + B + ', adjusting quickly'); says({ seats: 4, adapt: 'own', adaptZ: 2 }, A + B + ', adjusting with your own numbers')
  says({ seats: 4, adapt: 'quick', solver: '5.40' }, A + B + ', solver 5.40'); says({ seats: 4, adapt: 'off', solver: '5.40', players: ['solver', 'solver', 'solver', '5.41'] }, A + ' (once EightMax 5.41)' + B + ', solver 5.40, without adjusting to the players')
  for (const odd of [null, undefined, 'x', 5, [], { stacks: 'x', levels: 5, prizes: {}, mode: 'chess', tables: null }, { players: 'x', stage: 5, seats: 'x' }, { players: [null, 7, {}], stage: { prizes: 'x', others: 3 }, adapt: 9 }]) assert.equal(typeof S.describe(odd), 'string')
})

// ---- choosing

ui('every choice reaches the app, and the app accepts it', { scene: 'idle', allow: FAILED_REQUEST }, async (d) => {
  assert.deepEqual(await sent(d), DEFAULTS)
  for (const n of [1, 2, 4, 6, 8, 10]) { await pick(d, 'tables', n); assert.equal((await sent(d)).tables, n) }
  for (const n of [3, 5, 7, 9]) { await d.page.fill('#tables-own', String(n)); assert.equal((await sent(d)).tables, n) }
  await pick(d, 'tables', 6); assert.equal(await d.page.inputValue('#tables-own'), '')      // a button takes back the typed number
  for (const n of [10, 25, 50, 100, 200]) { await pick(d, 'stack', n); assert.equal((await sent(d)).stackBB, n) }
  await d.page.fill('#stack-own', '37.5'); assert.equal((await sent(d)).stackBB, 37.5)
  for (const n of [2, 3, 4, 5, 6, 7, 8]) { await pick(d, 'seats', n); assert.equal((await sent(d)).seats, n) }
  for (const s of ['relaxed', 'normal', 'fast', 'max']) { await pick(d, 'speed', s); assert.equal((await sent(d)).speed, s) }
  await more(d)
  for (const a of ['big', 'none', 'each']) { await pick(d, 'ante', a); assert.equal((await sent(d)).ante, a) }
  for (const [v, hint] of [['5.39', 'Only for comparison. It looks at one round of betting only and goes all-in far too often.'], ['5.40', 'The solver of the version before. It compares fewer bet sizes and plays the same against everybody.'], ['5.41', 'The newest one. It follows what it has learned, works out which hands the others can hold, compares many bet sizes and can adjust to the players.']]) { await pick(d, 'solver', v); assert.equal((await sent(d)).solver, v); assert.equal(await d.text('#solver-hint'), hint) }
  await d.page.fill('#seed', '4711'); assert.equal((await sent(d)).seed, 4711); assert.equal(await d.text('#setup-what'), '6 tables, practice hands, 8 players each, stacks of 37.5 BB, top speed, the cards of number 4711.'); await d.page.fill('#seed', ''); assert.equal((await sent(d)).seed, null)
})

ui('a tournament: blinds, hands for each level, prizes', { scene: 'idle', allow: FAILED_REQUEST }, async (d) => {
  await pick(d, 'mode', 'tournament'); assert.equal((await sent(d)).mode, 'tournament'); await more(d)
  for (const b of ['fixed', 'rising', 'turbo', 'own']) { await pick(d, 'blinds', b); assert.equal((await sent(d)).blinds, b); assert.equal(await d.$('hands-line').isVisible(), ['rising', 'turbo'].includes(b)); assert.equal(await d.$('levels').isVisible(), b === 'own') }
  await pick(d, 'blinds', 'rising'); await d.page.fill('#level-hands', '12'); assert.equal((await sent(d)).levelHands, 12)
  for (const [p, hint] of [['top2', 'They get 65 and 35% of the prizes.'], ['top3', 'They get 50, 30 and 20% of the prizes.'], ['top4', 'They get 40, 30, 20 and 10% of the prizes.'], ['own', 'In percent of all prizes. These are points, no money. The solver then plays for prizes, not for chips.'], ['winner', 'These are points, no money.']]) { await pick(d, 'payouts', p); assert.equal((await sent(d)).payouts, p); await d.says('#prizes-hint', hint); assert.equal(await d.$('prizes').isVisible(), p === 'own') }
  await pick(d, 'payouts', 'top3'); assert.equal(await d.text('#setup-what'), '4 tables, tournament, 8 players each, stacks of 25 BB, rising blinds every 12 hands, prizes for the top three, normal speed.')
})

ui('the ante goes up only where the blinds go up, and the hint says so', { scene: 'idle', allow: FAILED_REQUEST }, async (d) => {
  const UP = ' When the blinds go up, the ante goes up too.', WORDS = { each: 'Everybody pays 0.1 BB before the cards are dealt.', big: 'The big blind pays 1 BB for the whole table.', none: 'Only the two blinds are paid.' }; await more(d)
  for (const [mode, blinds] of [['practice'], ['tournament', 'fixed'], ['tournament', 'rising'], ['tournament', 'turbo'], ['practice']]) for (const ante of ['each', 'big', 'none']) {
    await pick(d, 'mode', mode); if (blinds) await pick(d, 'blinds', blinds); await pick(d, 'ante', ante); const config = await sent(d), levels = mode === 'tournament' ? app.structureOf(config).levels : [{ ante: 0 }], up = levels.at(-1).ante > levels[0].ante
    assert.equal(up, ante !== 'none' && ['rising', 'turbo'].includes(blinds)); assert.equal(await d.text('#ante-hint'), WORDS[ante] + (up ? UP : ''), [mode, blinds, ante].join())
  }
  await pick(d, 'mode', 'cash'); for (const ante of ['each', 'none']) { await pick(d, 'ante-cash', ante); assert.equal(await d.text('#ante-cash-hint'), WORDS[ante]) }
})

ui('a cash game: buy-in, straddle, rake, buying in again', { scene: 'idle', allow: FAILED_REQUEST }, async (d) => {
  await pick(d, 'mode', 'cash'); assert.equal(await d.text('#stack-name'), 'Buy-in'); await more(d)
  for (const a of ['none', 'each']) { await pick(d, 'ante-cash', a); assert.equal((await sent(d)).ante, a) }
  for (const on of [true, false, true]) { await turn(d, 'straddle'); assert.equal((await sent(d)).straddle, on) }
  await d.page.fill('#rake', '2.5'); await d.page.fill('#rake-cap', '3'); const c = await sent(d); assert.deepEqual([c.rake, c.rakeCap], [2.5, 3])
  for (const r of ['always', 'broke', 'always']) { await pick(d, 'refill', r); assert.equal((await sent(d)).refill, r) }
  assert.equal(await d.text('#setup-what'), '4 tables, cash game, 8 players each, buy-in of 25 BB, with a straddle, 2.5% rake up to 3 BB, filled up before every hand, normal speed.')
  await pick(d, 'seats', 3); await d.says('#straddle-hint', 'Only with four players or more.'); assert.doesNotMatch(await d.text('#setup-what'), /straddle/); assert.equal((await sent(d)).straddle, true); await pick(d, 'seats', 4); assert.equal(await d.$('straddle-hint').isVisible(), false)
  // the choice of a tournament that a cash game does not know does not get lost, and is not sent
  await pick(d, 'mode', 'practice'); await pick(d, 'ante', 'big'); await pick(d, 'mode', 'cash'); assert.equal((await sent(d)).ante, 'each'); await pick(d, 'mode', 'tournament'); assert.equal((await sent(d)).ante, 'big')
})

ui('only what belongs to the chosen game takes room, and "More choices" stays as it was left', { scene: 'idle' }, async (d) => {
  const seen = () => d.page.evaluate(() => [...document.querySelectorAll('.setup-form .entry')].filter((e) => e.checkVisibility()).map((e) => e.querySelector('legend, .name').textContent)), FEW = ['Your part', 'Tables', 'Players at each table', 'Starting stack', 'Pause between actions'], LAST = ['Who sits where', 'Way of deciding', 'Adjust to the players', 'Same cards again']
  assert.deepEqual(await seen(), FEW); await more(d)
  assert.deepEqual(await seen(), [...FEW, 'Who pays the ante?', 'Different stacks', 'Stage of a tournament', ...LAST])
  await pick(d, 'mode', 'tournament'); assert.deepEqual(await seen(), [...FEW, 'Who pays the ante?', 'Different stacks', 'Blinds', 'Prizes', ...LAST])
  await pick(d, 'mode', 'cash'); assert.deepEqual(await seen(), [...FEW.with(3, 'Buy-in'), 'Who pays the ante?', 'Different stacks', 'Straddle', 'Rake', 'Buy in again', ...LAST])
  for (const id of ['profiles', 'games', 'last-session', 'save-box']) assert.equal(await d.$(id).isVisible(), false, id)      // nothing is saved yet
  const open = () => d.$('more').evaluate((e) => e.open), kept = (is) => d.page.waitForFunction((is) => (sessionStorage.getItem('more') || '') === is, is)      // the browser reports the click a moment later
  await kept('open'); await d.page.reload(); await d.drawn(); assert.equal(await open(), true); await more(d); await kept(''); await d.page.reload(); await d.drawn(); assert.equal(await open(), false); await d.tab('help'); await d.tab('play'); assert.equal(await open(), false)
})

ui('"I want to play myself": one table, seat 1, and the number of tables is not forgotten', { scene: 'idle' }, async (d) => {
  await pick(d, 'tables', 8); await d.says('#you-hint', 'Otherwise the solver plays every seat, and you watch.'); await turn(d, 'you')
  assert.equal(await d.$('tables-line').isVisible(), false); await d.says('#you-hint', 'One table. You have seat 1 and see only your own cards until a hand is over.'); assert.equal(await d.text('#setup-what'), '1 table with you in seat 1, practice hands, 8 players, stacks of 25 BB, normal speed.')
  const next = () => d.page.evaluate(() => [...document.querySelectorAll('#what-next li')].filter((e) => e.checkVisibility()).map((e) => e.textContent)); assert.equal((await next()).length, 4); assert.match((await next()).join(' '), /You sit at the bottom, in seat 1\..* large buttons appear\..* After the hand you see/)
  await turn(d, 'you'); assert.equal(await d.page.locator('input[name=tables]:checked').inputValue(), '8'); assert.match((await next()).join(' '), /the other tables open step by step\..* You watch\./); await turn(d, 'you')
  await d.page.click('#setup-start'); await d.page.waitForFunction(() => document.querySelector('.seat-bar')?.checkVisibility()); const { config } = d.f.requests.filter((r) => r.name === 'POST /api/session/start').at(-1).body; assert.deepEqual([config.you, config.tables], [true, 8]); assert.deepEqual(app.validateConfig(config), config); assert.equal(d.f.state().tables.length, 1)
})

ui('what happens after Start: the other tables are only mentioned when there are others', { scene: 'idle' }, async (d) => {
  await d.says('#what-next', 'When a whole hand was played without a problem, the other tables open step by step.'); assert.equal(await d.page.locator('#what-next li:visible').count(), 4)
  await d.page.click('.count-box >> nth=0'); assert.equal(await d.$('next-open').isVisible(), false); assert.doesNotMatch(await d.text('#what-next'), /other tables/)
  await d.page.click('.count-box >> nth=1'); assert.equal(await d.$('next-open').isVisible(), true)
})

// ---- own stacks, own blinds, own prizes

ui('every seat gets its own stack', { scene: 'idle', allow: FAILED_REQUEST }, async (d) => {
  const cells = () => d.page.evaluate(() => [...document.querySelectorAll('#stacks input')].filter((e) => e.checkVisibility()).map((e) => e.value))
  await pick(d, 'stack', 50); await more(d); await turn(d, 'stacks-on'); assert.deepEqual(await cells(), Array(8).fill('50')); assert.equal(await d.$('stack-same').isVisible(), false); await d.says('#stack-each', 'Every seat has its own stack, see "More choices".')
  await d.page.fill('#stack-1', '10'); await d.page.fill('#stack-8', '200.5'); const c = await sent(d); assert.deepEqual(c.stacks, [10, 50, 50, 50, 50, 50, 50, 200.5]); assert.match(await d.text('#setup-what'), /stacks of 10 to 200\.5 BB/)
  await pick(d, 'seats', 3); assert.deepEqual(await cells(), ['10', '50', '50']); assert.deepEqual((await sent(d)).stacks, [10, 50, 50]); await pick(d, 'seats', 8); assert.deepEqual((await sent(d)).stacks, c.stacks, 'the stacks of the other seats are kept')
  // a wrong one is marked at its field, also when another kind of game makes it wrong
  await d.page.fill('#stack-3', '2'); assert.equal(await d.text('#stacks-problem'), 'Seat 3: please enter a number from 2.1 to 10,000.'); assert.equal(await d.$('stack-3').getAttribute('aria-invalid'), 'true'); await d.page.fill('#stack-3', ''); assert.equal(await d.text('#stacks-problem'), 'Seat 3: please enter a number from 2.1 to 10,000.'); await d.page.fill('#stack-3', '7')
  assert.equal(await d.$('stacks-problem').isVisible(), false); await pick(d, 'mode', 'cash'); assert.equal(await d.$('stacks-problem').isVisible(), false); await pick(d, 'mode', 'tournament'); assert.equal(await d.text('#stacks-problem'), 'Seat 3: please enter a number from 10 to 1,000.')
  await more(d); const n = d.posts().length; await d.page.click('#setup-start'); assert.equal(await focus(d), 'stack-3'); assert.equal(await d.$('stack-3').isVisible(), true, 'the closed part opens by itself'); assert.equal(d.posts().length, n)
  await turn(d, 'stacks-on'); assert.equal(await d.$('stacks-problem').isVisible(), false); const back = await sent(d); assert.deepEqual([back.stacks, back.stackBB], [null, 50]); await turn(d, 'stacks-on'); assert.equal(await d.page.inputValue('#stack-8'), '200.5')
})

ui('an own blind plan: add, remove, wrong entries, the ante, at most 30 levels', { scene: 'idle', allow: FAILED_REQUEST }, async (d) => {
  const rows = () => d.page.evaluate(() => [...document.querySelectorAll('#level-rows tr')].map((r) => [r.querySelector('th').textContent, ...[...r.querySelectorAll('input')].map((i) => i.value)].join(' ')))
  await pick(d, 'mode', 'tournament'); await more(d); await pick(d, 'blinds', 'own'); assert.deepEqual(await rows(), ['1 50 100 10 8', '2 75 150 15 8', '3 100 200 25 8', '4 150 300 40 8', '5 200 400 50 8']); assert.deepEqual((await sent(d)).levels, LEVELS)
  assert.equal(await d.text('#levels-hint'), 'Everything is in chips. 25 BB of level 1 are 2,500 chips. The last level stays until the end.')
  await d.page.click('#level-add'); assert.deepEqual((await rows()).at(-1), '6 300 600 75 8', 'the last level again, with higher blinds'); await d.page.fill('#level-6-hands', '20'); assert.deepEqual((await sent(d)).levels, [...LEVELS, { sb: 300, bb: 600, ante: 75, hands: 20 }])
  await d.page.getByRole('button', { name: 'Remove level 2' }).click(); assert.equal((await rows()).length, 5); assert.deepEqual((await rows()).slice(0, 2), ['1 50 100 10 8', '2 100 200 25 8']); assert.equal(await d.page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Remove level 2', 'the keyboard stays where it was')
  // each kind of wrong entry, at its own field
  for (const [field, value, text] of [['level-3-bb', '199', 'Level 3: the big blind must not be lower than in level 2.'], ['level-2-bb', '1', 'Level 2: the big blind must be a whole number from 2 to 1,000,000.'], ['level-2-bb', '', 'Level 2: the big blind must be a whole number from 2 to 1,000,000.'], ['level-2-bb', '1000001', 'Level 2: the big blind must be a whole number from 2 to 1,000,000.'], ['level-2-bb', '250.5', 'Level 2: the big blind must be a whole number from 2 to 1,000,000.'],
    ['level-2-sb', '201', 'Level 2: the small blind must be a whole number from 1 up to the big blind.'], ['level-2-sb', '0', 'Level 2: the small blind must be a whole number from 1 up to the big blind.'], ['level-2-sb', '49', 'Level 2: the small blind must not be lower than in level 1.'], ['level-1-ante', '100', 'Level 1: the ante must be a whole number, lower than the big blind.'], ['level-1-ante', '-1', 'Level 1: the ante must be a whole number, lower than the big blind.'], ['level-3-hands', '0', 'Level 3: please enter 1 to 200 hands.'], ['level-3-hands', '201', 'Level 3: please enter 1 to 200 hands.']]) {
    const was = await d.page.inputValue('#' + field), n = d.posts().length; await d.page.fill('#' + field, value); assert.equal(await d.text('#levels-problem'), text, field + ' ' + value); assert.equal(await d.$(field).getAttribute('aria-invalid'), 'true'); assert.equal(await d.page.locator('#levels [aria-invalid]').count(), 1, field + ' ' + value)
    await d.page.click('#setup-start'); assert.equal(await focus(d), field); assert.equal(d.posts().length, n); await d.page.fill('#' + field, was); assert.equal(await d.$('levels-problem').isVisible(), false)
  }
  await d.page.fill('#level-1-bb', '9000'); await d.page.fill('#level-1-sb', '100'); assert.match(await d.text('#levels-problem'), /^Level 2: the big blind must not be lower/); for (const n of [2, 3, 4, 5]) await d.page.fill('#level-' + n + '-bb', '9000'); assert.equal(await d.text('#levels-problem'), 'With these blinds a player would start with more than 100,000 chips. Choose lower blinds or a smaller stack.'); await pick(d, 'stack', 10); assert.equal(await d.$('levels-problem').isVisible(), false)
  // the ante belongs to the levels: paid by one player it may be as high as the big blind, and without an ante there is no such column
  await d.page.fill('#level-1-ante', '9000'); assert.equal(await d.$('levels-problem').isVisible(), true); await pick(d, 'ante', 'big'); assert.equal(await d.$('levels-problem').isVisible(), false); await d.says('#ante-hint', 'How much is paid stands in your plan below.'); assert.equal((await sent(d)).levels[0].ante, 9000)
  await d.page.fill('#level-1-ante', '99999'); await pick(d, 'ante', 'none'); assert.equal(await d.$('level-1-ante').isVisible(), false); assert.equal(await d.$('levels-problem').isVisible(), false); await d.says('#ante-hint', 'Only the two blinds are paid.'); assert.equal((await sent(d)).ante, 'none')
  while (await d.$('level-add').isEnabled()) await d.page.click('#level-add'); assert.equal((await rows()).length, 30); for (let i = 0; i < 29; i++) await d.page.click('#level-rows tr:nth-child(2) button'); assert.equal((await rows()).length, 1); assert.equal(await d.page.locator('#level-rows button:visible').count(), 0, 'one level always stays'); assert.equal((await sent(d)).levels.length, 1)
})

ui('own prizes: the sum runs along, wrong ones are explained, never more prizes than players', { scene: 'idle', allow: FAILED_REQUEST }, async (d) => {
  const cells = () => d.page.evaluate(() => [...document.querySelectorAll('#prizes input')].filter((e) => e.checkVisibility()).map((e) => e.value)), problem = async (text) => { if (text === null) assert.equal(await d.$('prizes-problem').isVisible(), false); else assert.equal(await d.text('#prizes-problem'), text) }
  await pick(d, 'mode', 'tournament'); await more(d); await pick(d, 'payouts', 'own'); assert.deepEqual(await cells(), ['50', '30', '20']); assert.equal(await d.text('#prizes-sum'), 'Together 100%'); assert.deepEqual((await sent(d)).prizes, [50, 30, 20])
  await d.page.fill('#prize-1', '55'); assert.equal(await d.text('#prizes-sum'), 'Together 105%, 5% too much'); await problem('All prizes together must be 100%.'); let n = d.posts().length; await d.page.click('#setup-start'); assert.equal(await focus(d), 'prize-1'); assert.equal(d.posts().length, n)
  await d.page.click('#prize-add'); assert.equal(await focus(d), 'prize-4'); await problem('Place 4: please enter a number from 0.01 to 100.'); await d.page.keyboard.type('30'); await problem('Place 4 must not get more than place 3.'); assert.equal(await d.$('prize-4').getAttribute('aria-invalid'), 'true')
  await d.page.fill('#prize-1', '50.5'); await d.page.fill('#prize-2', '29.5'); await d.page.fill('#prize-3', '10'); await d.page.fill('#prize-4', '10'); await problem(null); assert.deepEqual((await sent(d)).prizes, [50.5, 29.5, 10, 10])
  await d.page.click('#prize-less'); assert.equal(await d.text('#prizes-sum'), 'Together 90%, 10% too little'); await d.page.click('#prize-less'); await d.page.click('#prize-less'); assert.equal(await d.$('prize-less').isEnabled(), false); await d.page.fill('#prize-1', '100'); assert.equal(await d.text('#prizes-hint'), 'In percent of all prizes. These are points, no money.', 'a single prize is the same as "winner takes all": the solver plays for chips'); assert.deepEqual((await sent(d)).prizes, [100])
  for (const [i, x] of [[1, '40'], [2, '30'], [3, '20'], [4, '10']]) { if (i > 1) await d.page.click('#prize-add'); await d.page.fill('#prize-' + i, x) } await problem(null)
  await pick(d, 'seats', 3); await problem('There are more prizes than players. Choose fewer prizes or more players.'); assert.equal(await d.$('prize-add').isEnabled(), false); await pick(d, 'seats', 4); await problem(null); assert.equal(await d.$('prize-add').isEnabled(), false); await pick(d, 'seats', 5); assert.equal(await d.$('prize-add').isEnabled(), true)
  // the ready ones know the number of players too
  for (const [seats, p, ok] of [[2, 'top2', true], [2, 'top3', false], [3, 'top3', true], [3, 'top4', false], [4, 'top4', true]]) { await pick(d, 'seats', seats); await pick(d, 'payouts', p); await problem(ok ? null : 'There are more prizes than players. Choose fewer prizes or more players.'); if (!ok) { n = d.posts().length; await more(d); await d.page.click('#setup-start'); assert.equal(await d.page.evaluate(() => document.activeElement.value), p, 'the choice that is wrong has the focus'); assert.equal(d.posts().length, n) } }
})

// ---- who plays, how the solver adjusts, a stage of a tournament

ui('who sits where: one choice for every seat, a mixed table, all like the first; the seat of the user is not asked', { scene: 'idle', allow: FAILED_REQUEST }, async (d) => {
  const seen = () => d.page.evaluate(() => [...document.querySelectorAll('#players select')].filter((e) => e.checkVisibility()).map((e) => e.value)), choose = (seat, who) => d.page.selectOption('#player-' + seat, who), first = () => d.text('#next-first')
  await more(d); assert.equal(await d.$('players').isVisible(), false); assert.equal(await d.text('#players-hint'), 'Otherwise the solver plays every seat.'); assert.match(await first(), /^One table opens\. The solver plays every player, each one knowing only their own two cards\.$/)
  await turn(d, 'players-on'); assert.deepEqual(await seen(), Array(8).fill('solver')); assert.deepEqual((await sent(d)).players, Array(8).fill('solver')); assert.equal(await d.text('#setup-what'), '4 tables, practice hands, 8 players each, stacks of 25 BB, normal speed.', 'nobody else plays, so nothing is told')
  // every choice says in words what this player does
  const options = await d.page.evaluate(() => [...document.querySelectorAll('#player-1 option')].map((o) => [o.value, o.textContent, o.parentElement.label])), all = [...Object.entries(O.SOLVERS).map(([k, [n, w]]) => [k, n + ': ' + w, 'Solvers']), ...Object.entries(O.OPPONENTS).map(([k, [n, w]]) => [k, n + ': ' + w, 'Practice opponents'])]
  assert.deepEqual(options, all); for (const [k] of all) { await choose(3, k); assert.equal((await sent(d)).players[2], k) }
  await choose(1, '5.40'); await choose(3, 'calls'); await choose(8, 'wild'); assert.equal(await d.text('#setup-what'), '4 tables, practice hands, 8 players each (2 practice opponents and once EightMax 5.40), stacks of 25 BB, normal speed.'); assert.match(await first(), /The players that you chose sit there/); assert.equal(await d.text('#you-hint'), 'Otherwise you watch.')
  // with fewer players the others are kept for later
  await pick(d, 'seats', 3); assert.deepEqual(await seen(), ['5.40', 'solver', 'calls']); assert.deepEqual((await sent(d)).players, ['5.40', 'solver', 'calls']); await pick(d, 'seats', 8); assert.deepEqual((await sent(d)).players, ['5.40', 'solver', 'calls', 'solver', 'solver', 'solver', 'solver', 'wild'])
  await d.page.click('#players-same'); assert.deepEqual(await seen(), Array(8).fill('5.40')); await d.page.click('#players-mixed'); assert.deepEqual(await seen(), ['solver', 'calls', 'tight', 'wild', 'random', 'shoves', 'big', 'folds'])
  // the user has seat 1: it is not asked, and the buttons leave it alone
  await choose(1, 'wild'); await turn(d, 'you'); assert.deepEqual(await seen(), ['calls', 'tight', 'wild', 'random', 'shoves', 'big', 'folds']); assert.equal((await sent(d)).players[0], 'solver', 'what was chosen for the seat of the user is not sent'); assert.equal(await d.text('#players-hint'), 'Practice opponents play in a fixed way, most of them with typical mistakes. "The solver" is the one you choose below. Seat 1 is yours.'); assert.match(await d.text('#next-yours'), /The players that you chose sit around you/); await choose(2, 'raises'); await d.page.click('#players-same'); assert.deepEqual(await seen(), Array(7).fill('raises')); await d.page.click('#players-mixed'); assert.deepEqual(await seen(), ['solver', 'calls', 'tight', 'wild', 'random', 'shoves', 'big'])
  await turn(d, 'you'); assert.equal((await seen())[0], 'wild', 'the choice for seat 1 is still there')
  // a choice that no seat uses says so, and nobody is asked how to adjust when nobody can
  const line = () => d.$('adapt-line').isVisible(); await d.says('#solver-hint', 'The newest one.'); await choose(1, 'learned'); await d.page.click('#players-same'); assert.equal(await d.text('#solver-hint'), 'No seat uses this now, because you chose every player above.'); assert.equal(await line(), false); await choose(8, '5.41'); assert.equal(await line(), true); await choose(8, 'solver'); await d.says('#solver-hint', 'The newest one.'); assert.equal(await line(), true); await pick(d, 'solver', '5.40'); assert.equal(await line(), false)
  await turn(d, 'you'); await choose(2, 'calls'); await d.page.click('#players-same'); assert.equal(await line(), false); await pick(d, 'solver', '5.41'); assert.equal(await line(), true, 'nobody else sits there, but the solver helps the user'); await d.page.click('#players-mixed'); await turn(d, 'you')
  await turn(d, 'players-on'); assert.equal((await sent(d)).players, null); assert.equal(await d.$('players').isVisible(), false); await turn(d, 'players-on'); assert.deepEqual((await seen()).slice(1, 3), ['solver', 'calls'], 'and they come back')
})

ui('how soon the solver adjusts to the players, also with own numbers that explain themselves', { scene: 'idle', allow: FAILED_REQUEST }, async (d) => {
  await more(d); assert.equal(await d.page.locator('input[name=adapt]:checked').inputValue(), 'normal'); const own = () => d.$('adapt-own').isVisible(), hints = new Set()
  for (const [v, words, told] of [['off', 'It plays the same against everybody.', ', without adjusting to the players'], ['careful', '30 decisions', ', adjusting carefully'], ['normal', '12 decisions', ''], ['quick', '5 decisions', ', adjusting quickly'], ['own', '0.75 is quick, 1.5 normal and 2.5 careful', ', adjusting with your own numbers']]) {
    await pick(d, 'adapt', v); await d.says('#adapt-hint', words); hints.add(await d.text('#adapt-hint')); assert.equal((await sent(d)).adapt, v); assert.equal(await own(), v === 'own'); assert.equal(await d.text('#setup-what'), '4 tables, practice hands, 8 players each, stacks of 25 BB' + told + ', normal speed.') }
  assert.equal(hints.size, 5)
  // the numbers in the sentences are those of the app
  for (const [v, { z, least }] of Object.entries(app.ADAPT)) { await pick(d, 'adapt', v); const words = await d.text('#adapt-hint'); assert.ok(words.includes(least + ' decisions'), v); await pick(d, 'adapt', 'own'); assert.match(await d.text('#adapt-hint'), new RegExp('\\b' + String(z).replace('.', '\\.') + ' (is )?' + v + '\\b')) }
  assert.deepEqual([await d.page.inputValue('#adapt-least'), await d.page.inputValue('#adapt-z')], ['12', '1.5']); await d.page.fill('#adapt-least', '40'); await d.page.fill('#adapt-z', '2.25'); let c = await sent(d); assert.deepEqual([c.adaptLeast, c.adaptZ], [40, 2.25])
  // a wrong number counts only while it is used
  await d.page.fill('#adapt-z', '7'); assert.equal(await d.text('#adapt-problem'), 'Please enter a number from 0 to 5 for how clear a difference must be.'); const n = d.posts().length; await more(d); await d.page.click('#setup-start'); assert.equal(await focus(d), 'adapt-z'); assert.equal(d.posts().length, n)
  await pick(d, 'adapt', 'normal'); assert.equal(await d.$('adapt-problem').isVisible(), false); c = await sent(d); assert.deepEqual([c.adapt, c.adaptZ], ['normal', 1.5]); await pick(d, 'adapt', 'own'); assert.equal(await d.$('adapt-problem').isVisible(), true); await pick(d, 'solver', '5.40'); assert.equal(await d.$('adapt-problem').isVisible(), false); assert.equal((await sent(d)).solver, '5.40')
})

ui('a stage of a tournament for practice hands: the ready-made ones', { scene: 'idle', allow: FAILED_REQUEST }, async (d) => {
  const stage = (kind) => d.page.selectOption('#stage', kind), prizes = [28, 17, 12, 9, 7, 5.5, 4.5, 3.5, 2.5, 2.5, 2, 2, 1.5, 1.5, 1.5]; assert.equal(prizes.reduce((a, x) => a + x, 0), 100)
  await more(d); assert.equal(await d.text('#stage-hint'), 'Only the chips of each hand count.'); assert.deepEqual(await d.page.evaluate(() => [...document.querySelectorAll('#stage option')].map((o) => o.value)), ['none', ...Object.keys(S.STAGES)])
  await stage('near'); assert.deepEqual((await sent(d)).stage, { prizes, others: [{ players: 12, stackBB: 25 }] }); await d.says('#stage-hint', '20 players are left, and 15 of them get a prize'); await d.says('#stage-hint', 'These are points, no money.'); assert.match(await d.text('#setup-what'), /stacks of 25 BB, near the prizes, normal speed\.$/)
  // the other tables follow this one: as many players as are missing here, with the average stack
  await stage('bubble'); await pick(d, 'seats', 6); await d.page.fill('#stack-own', '40'); assert.deepEqual((await sent(d)).stage, { prizes, others: [{ players: 10, stackBB: 40 }] }); await d.says('#stage-hint', 'the next one who is out gets nothing')
  await stage('satellite'); assert.deepEqual((await sent(d)).stage, { prizes: [20, 20, 20, 20, 20], others: [{ players: 6, stackBB: 40 }] }); await d.says('#stage-hint', '5 of them get the same prize')
  await stage('final'); assert.deepEqual((await sent(d)).stage, { prizes: prizes.slice(0, 6), others: [] }); await d.says('#stage-hint', 'The first place gets 28% of all prizes, the lowest one here 5.5%.'); assert.equal(await d.$('stacks-on').isChecked(), false)
  // short stacks: every seat gets its own stack, and they go away again with the stage, but not when the user has changed them
  await stage('short'); let c = await sent(d); assert.deepEqual([c.stacks, c.stage], [[40, 9, 55, 14, 6, 30], { prizes: prizes.slice(0, 6), others: [] }]); await d.says('#stage-hint', 'The stacks are very different'); assert.match(await d.text('#setup-what'), /stacks of 6 to 55 BB, at the final table with short stacks/)
  await stage('bubble'); c = await sent(d); assert.deepEqual([c.stacks, c.stackBB, c.stage.others], [null, 40, [{ players: 10, stackBB: 40 }]]); await stage('short'); await d.page.fill('#stack-2', '10'); assert.match(await d.text('#setup-what'), /at the final table, normal/); await stage('near'); c = await sent(d); assert.deepEqual([c.stacks, c.stage.others], [[40, 10, 55, 14, 6, 30], [{ players: 14, stackBB: 25.83 }]])
  // only practice hands have it, and only the newest solver can do it
  await pick(d, 'mode', 'cash'); assert.equal(await d.$('stage').isVisible(), false); assert.equal((await sent(d)).stage, null); await pick(d, 'mode', 'practice'); assert.equal((await sent(d)).stage.prizes.length, 15)
  const ONLY = 'Only solver 5.41 can play at a stage of a larger tournament. Choose it for every seat that a solver plays.', told = async (yes) => { assert.equal(await d.$('stage-problem').isVisible(), yes); if (yes) { assert.equal(await d.text('#stage-problem'), ONLY); assert.equal(await d.text('#setup-what'), 'Please change what is explained above.'); const n = d.posts().length; await d.page.click('#setup-start'); assert.equal(await focus(d), 'stage'); assert.equal(d.posts().length, n) } else await sent(d) }
  await pick(d, 'solver', '5.40'); await told(true); await pick(d, 'solver', '5.41'); await told(false); await turn(d, 'players-on'); await d.page.selectOption('#player-4', '5.39'); await told(true); await d.page.selectOption('#player-4', 'shoves'); await told(false); await stage('none'); assert.equal((await sent(d)).stage, null)
})

ui('own numbers for a stage: the prizes that can still be won and the players at other tables', { scene: 'idle', allow: FAILED_REQUEST }, async (d) => {
  const stage = (kind) => d.page.selectOption('#stage', kind), cells = () => d.page.evaluate(() => [...document.querySelectorAll('#stage-prizes input')].filter((e) => e.checkVisibility()).map((e) => e.value)), groups = () => d.page.evaluate(() => [...document.querySelectorAll('#stage-groups li')].map((li) => [...li.querySelectorAll('input')].map((x) => x.value))), problem = async (text, at) => { if (text === null) assert.equal(await d.$('stage-problem').isVisible(), false); else { assert.equal(await d.text('#stage-problem'), text); assert.equal(await d.$(at).getAttribute('aria-invalid'), 'true') } }
  await more(d); await stage('own'); assert.equal((await cells()).length, 15); assert.deepEqual(await groups(), [['8', '25']], 'it begins with the bubble'); await stage('satellite'); await stage('own'); assert.deepEqual(await cells(), ['20', '20', '20', '20', '20']); assert.deepEqual(await groups(), [['4', '25']], 'or with the stage before'); assert.equal(await d.text('#stage-sum'), 'Together 100%'); assert.match(await d.text('#setup-what'), /in a satellite/, 'the same numbers are the same stage')
  await d.page.fill('#stage-prize-1', '30'); assert.equal(await d.text('#stage-sum'), 'Together 110%'); await problem('All prizes that can still be won must not be more than 100% together.', 'stage-prize-5'); await d.page.click('#stage-less'); assert.equal(await d.text('#stage-sum'), 'Together 90%'); await problem(null); let c = await sent(d); assert.deepEqual(c.stage, { prizes: [30, 20, 20, 20], others: [{ players: 4, stackBB: 25 }] }); assert.match(await d.text('#setup-what'), /at your own stage of a tournament/)      // less than 100 percent: some prizes are gone already
  await d.page.click('#stage-add'); assert.equal(await focus(d), 'stage-prize-5'); await problem('Place 5: please enter a number from 0.01 to 100.', 'stage-prize-5'); await d.page.keyboard.type('21'); await problem('Place 5 must not get more than place 4.', 'stage-prize-5'); let n = d.posts().length; await d.page.click('#setup-start'); assert.equal(await focus(d), 'stage-prize-5'); assert.equal(d.posts().length, n); await d.page.fill('#stage-prize-5', '2,5'.replace(',', '.')); await problem(null)
  // groups of players at other tables: up to ten, or nobody
  await d.page.click('#group-add'); assert.equal(await focus(d), 'stage-players-2'); assert.deepEqual(await groups(), [['4', '25'], ['4', '25']], 'a new group is like the one before'); await d.page.fill('#stage-players-2', '30'); await d.page.fill('#stage-stack-2', '12.5'); c = await sent(d); assert.deepEqual(c.stage.others, [{ players: 4, stackBB: 25 }, { players: 30, stackBB: 12.5 }])
  for (const [field, wrong, text] of [['stage-players-2', '0', 'Group 2: please enter 1 to 10,000 players.'], ['stage-players-1', '2.5', 'Group 1: please enter 1 to 10,000 players.'], ['stage-stack-2', '0', 'Group 2: please enter 0.1 to 10,000 BB.'], ['stage-stack-1', '', 'Group 1: please enter 0.1 to 10,000 BB.']]) { const was = await d.page.inputValue('#' + field); await d.page.fill('#' + field, wrong); await problem(text, field); await d.page.fill('#' + field, was); await problem(null) }
  while (await d.$('group-add').isEnabled()) await d.page.click('#group-add'); assert.equal((await groups()).length, 10); await sent(d); await d.page.click('[aria-label="Remove group 10"]'); assert.equal(await d.page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Remove group 9'); for (let i = 9; i > 0; i--) await d.page.click('[aria-label="Remove group ' + i + '"]')
  assert.equal(await focus(d), 'group-add'); assert.equal(await d.text('#groups-hint'), 'Nobody: this is the last table.'); assert.deepEqual((await sent(d)).stage.others, [])
  // twenty places at most, one at least, and never more than there are players
  while (await d.$('stage-add').isEnabled()) { await d.page.click('#stage-add'); await d.page.keyboard.type('0.5') } assert.equal((await cells()).length, 20); assert.equal(await d.text('#stage-problem'), 'There are more prizes than players. Enter fewer prizes or more players at other tables.'); n = d.posts().length; await d.page.click('#setup-start'); assert.equal(await focus(d), 'stage'); assert.equal(d.posts().length, n); await d.page.click('#group-add'); assert.deepEqual(await groups(), [['10', '25']]); await d.page.fill('#stage-players-1', '12'); await problem(null); assert.equal((await sent(d)).stage.prizes.length, 20)
  while (await d.$('stage-less').isEnabled()) await d.page.click('#stage-less'); assert.deepEqual(await cells(), ['30']); assert.deepEqual((await sent(d)).stage.prizes, [30]); await stage('none'); assert.equal(await d.$('stage-own').isVisible(), false); await sent(d)
})

ui('settings of an earlier version: what has changed is told, and it can be put away', { scene: 'idle' }, async (d) => {
  const NOTICE = 'The table settings now use the new solver 5.41. If you want to play with an older solver again, you can choose it there. Settings that you saved with a name were not changed.', count = () => d.page.locator('#notes .message').count()
  assert.equal(await count(), 0); d.f.notice = NOTICE; d.f.push(); await d.says('#notes', NOTICE); assert.equal(await d.page.locator('#notes .message[data-tone=info]').count(), 1); await d.clean('the notice'); await d.tab('help'); await d.says('#notes', NOTICE); await d.tab('play')
  await d.page.click('[aria-label="Close this message"]'); await d.page.waitForFunction(() => !document.querySelector('#notes .message')); d.f.push(); await d.drawn(); assert.equal(await count(), 0, 'closed is closed')
  d.f.notice = NOTICE + ' '; d.f.push(); await d.says('#notes', NOTICE); await d.page.click('#setup-start'); await d.says('#s-play dd', 'Checking table 1'); assert.equal(await count(), 0, 'it goes away with the next game')
  for (const odd of [{}, [], '']) { d.f.notice = odd; d.f.push(); await d.drawn(); assert.equal(await count(), 0) }
})

ui('settings that could not be opened: told at the top of the page, not only under "Check & repair"; the place of the old file stays inside a small window', { scene: 'idle' }, async (d) => {
  const text = 'The saved settings could not be opened, so the standard settings are used.', fix = 'The file was not changed, and it is read again before anything is saved.', count = () => d.page.locator('#notes .message').count(), wait = (n) => d.page.waitForFunction((x) => document.querySelectorAll('#notes .message').length === x, n)
  assert.equal(await count(), 0); d.f.patch = (s) => { s.diagnostics = s.diagnostics.map((x) => x.id === 'settings' ? { ...x, status: 'warn', text, fix } : x) }; d.f.push(); await d.says('#notes', text + ' ' + fix); assert.equal(await d.page.locator('#notes .message[data-tone=warn]').count(), 1); await d.tab('help'); await d.says('#notes', text); await d.tab('play'); await d.clean('the warning')
  await d.page.click('[aria-label="Close this message"]'); await wait(0); d.f.push(); await d.drawn(); assert.equal(await count(), 0, 'closed is closed'); d.f.patch = null
  d.f.notice = 'The file with your earlier settings could not be opened, so a new one was begun. The old file was kept as C:\\Users\\SomebodyWithARatherLongName\\AppData\\Local\\EightMax Workbench\\settings.not-opened-2026-12-26.json. To use it again, close this program, delete settings.json in the same folder and give the old file this name.'; d.f.push(); await d.says('#notes', 'settings.not-opened-2026-12-26.json')
  for (const [width, height] of [[1366, 768], [683, 467], [480, 800]]) { await d.page.setViewportSize({ width, height }); await d.drawn(); await d.clean('the place of the old file, ' + width) }
})

// ---- wrong entries

ui('wrong numbers are explained next to the field and are not sent', { scene: 'idle' }, async (d) => {
  for (const [n, ok] of [['0', false], ['11', false], ['2.5', false], ['-3', false], ['7', true]]) { await d.page.fill('#tables-own', n); assert.equal(await d.$('tables-problem').isVisible(), !ok, n); assert.equal(await d.$('tables-own').getAttribute('aria-invalid'), ok ? null : 'true') }
  await d.page.fill('#tables-own', '12'); await d.page.click('#setup-start'); assert.equal(await d.text('#tables-problem'), 'Please enter a whole number from 1 to 10.'); assert.equal(await d.text('#setup-what'), 'Please correct the number marked above.')
  assert.equal(await focus(d), 'tables-own')
  await d.page.fill('#tables-own', ''); assert.equal(await d.page.locator('input[name=tables]:checked').inputValue(), '4')      // an emptied field falls back to a button
  // a stack that is allowed for practice hands but not for a tournament
  await d.page.fill('#stack-own', '5'); assert.equal(await d.$('stack-problem').isVisible(), false)
  await d.page.click('.kind >> nth=1'); assert.equal(await d.text('#stack-problem'), 'Please enter a number from 10 to 1,000 for a tournament.'); await d.page.click('#do-start'); assert.equal(await focus(d), 'stack-own')
  // where the wrong field is hidden, the closed choices open by themselves
  await d.page.fill('#stack-own', '40'); await more(d); await d.page.fill('#seed', '0'); await more(d); assert.equal(await d.$('seed').isVisible(), false); await d.page.click('#do-start'); assert.equal(await d.$('seed').isVisible(), true); assert.equal(await focus(d), 'seed')
  assert.deepEqual(d.posts(), [])
  await d.page.fill('#seed', '7'); await d.page.press('#seed', 'Enter'); await d.says('#s-play dd', 'Checking table 1'); assert.deepEqual(d.posts(), ['/api/session/start'])
})

ui('a comma stands for the point: 0,5 percent are never 5, and 1,200 are thousands where so much is possible', { scene: 'idle', allow: FAILED_REQUEST }, async (d) => {
  const type = async (field, text) => { await d.page.fill(field, ''); await d.page.focus(field); await d.page.keyboard.type(text); return d.page.inputValue(field) }
  await pick(d, 'mode', 'cash'); await more(d); for (const [field, text, value] of [['#rake', '0,5', '0.5'], ['#rake-cap', '1,5', '1.5'], ['#stack-own', '1,200', '1200'], ['#stack-own', '12,5', '12.5']]) assert.equal(await type(field, text), value, field + ': ' + text)
  let c = await sent(d); assert.deepEqual([c.rake, c.rakeCap, c.stackBB], [0.5, 1.5, 12.5]); await turn(d, 'stacks-on'); assert.equal(await type('#stack-2', '37,5'), '37.5'); assert.equal(await type('#stack-3', '1,200'), '1200'); await d.page.fill('#stack-3', '40'); c = await sent(d); assert.deepEqual(c.stacks.slice(0, 4), [12.5, 37.5, 40, 12.5])
  await pick(d, 'mode', 'tournament'); await pick(d, 'payouts', 'own'); for (const [field, text, value] of [['#prize-1', '62,5', '62.5'], ['#prize-2', '25', '25'], ['#prize-3', '12,5', '12.5']]) assert.equal(await type(field, text), value); assert.equal(await d.text('#prizes-sum'), 'Together 100%')
  await pick(d, 'adapt', 'own'); assert.equal(await type('#adapt-z', '1,25'), '1.25'); await pick(d, 'mode', 'practice'); await d.page.selectOption('#stage', 'own'); for (const [field, text, value] of [['#stage-prize-1', '27,5', '27.5'], ['#stage-stack-1', '12,5', '12.5'], ['#stage-stack-1', '1,200', '1200']]) assert.equal(await type(field, text), value, field + ': ' + text)
})

ui('a text that is no number is explained too, and nothing starts with another number instead', { scene: 'idle' }, async (d) => {
  const type = async (field, text) => { await d.page.focus(field); await d.page.keyboard.press('ControlOrMeta+a'); await d.page.keyboard.type(text) }, bad = (field) => d.page.evaluate((x) => document.querySelector(x).validity.badInput, field)
  for (const text of ['--4', '1-3', '5e']) {
    await type('#tables-own', text); assert.equal(await bad('#tables-own'), true, text); assert.equal(await d.text('#tables-problem'), 'Please enter a whole number from 1 to 10.', text); assert.equal(await d.text('#setup-what'), 'Please correct the number marked above.', text)
    assert.equal(await d.page.locator('input[name=tables]:checked').count(), 0, 'a button is chosen that nobody pressed')
    await d.page.keyboard.press('Enter'); await d.page.click('#setup-start'); await d.page.click('#do-start'); await d.page.waitForTimeout(150); assert.deepEqual(d.posts(), [], text); assert.equal(await focus(d), 'tables-own')
  }
  // a button takes the text away, as it does with a number
  await pick(d, 'tables', 6); assert.equal(await bad('#tables-own'), false); assert.equal(await d.$('tables-problem').isVisible(), false); assert.match(await d.text('#setup-what'), /^6 tables, /)
  for (const text of ['--20', '20-30']) { await type('#stack-own', text); assert.equal(await d.text('#stack-problem'), 'Please enter a number from 2.1 to 10,000.'); assert.equal(await d.page.locator('input[name=stack]:checked').count(), 0) }
  await d.page.click('#setup-start'); assert.equal(await focus(d), 'stack-own'); await type('#stack-own', '40')
  await more(d); await type('#seed', '1-1'); assert.equal(await d.text('#seed-problem'), 'Please enter a whole number from 1 to 4,294,967,295, or leave the field empty.'); await more(d); await d.page.click('#setup-start'); assert.equal(await focus(d), 'seed'); assert.deepEqual(d.posts(), [])
  await type('#seed', '11'); await d.page.keyboard.press('Enter'); await d.says('#s-play dd', 'Checking table 1'); const { tables, stackBB, seed } = d.f.requests.at(-1).body.config; assert.deepEqual([tables, stackBB, seed], [6, 40, 11])
})

ui('every field knows its limits, and they are those of the app', { scene: 'idle', allow: FAILED_REQUEST }, async (d) => {
  await more(d)
  for (const [mode, field, key, good, wrong, at, text] of [
    ['practice', 'stack-own', 'stackBB', ['2.1', '10000'], ['2', '10000.1', '0', '-5'], 'stack-problem', 'Please enter a number from 2.1 to 10,000.'], ['tournament', 'stack-own', 'stackBB', ['10', '1000'], ['9.9', '1001'], 'stack-problem', 'Please enter a number from 10 to 1,000 for a tournament.'], ['cash', 'stack-own', 'stackBB', ['5', '1000'], ['4.9', '1000.5'], 'stack-problem', 'Please enter a number from 5 to 1,000 for a cash game.'],
    ['practice', 'tables-own', 'tables', ['1', '10'], ['0', '11'], 'tables-problem', 'Please enter a whole number from 1 to 10.'], ['practice', 'seed', 'seed', ['1', '4294967295'], ['0', '4294967296', '1.5'], 'seed-problem', 'Please enter a whole number from 1 to 4,294,967,295, or leave the field empty.'],
    ['cash', 'rake', 'rake', ['0', '10'], ['10.1', '-1'], 'rake-problem', 'Please enter 0 to 10 percent.'], ['cash', 'rake-cap', 'rakeCap', ['0', '100'], ['100.5', '-1'], 'rake-problem', 'Please enter 0 to 100 BB for the most that is taken. 0 means no limit.'], ['tournament', 'level-hands', 'levelHands', ['1', '200'], ['0', '201', '2.5', ''], 'hands-problem', 'Please enter a whole number from 1 to 200.'],
    ['practice', 'adapt-z', 'adaptZ', ['0', '5', '0.05'], ['5.1', '-1', ''], 'adapt-problem', 'Please enter a number from 0 to 5 for how clear a difference must be.'], ['cash', 'adapt-least', 'adaptLeast', ['1', '1000'], ['0', '1001', '2.5', ''], 'adapt-problem', 'Please enter 1 to 1,000 decisions.']]) {
    await pick(d, 'mode', mode); if (field === 'level-hands') await pick(d, 'blinds', 'rising'); await pick(d, 'adapt', field.startsWith('adapt') ? 'own' : 'normal'); const was = await d.page.inputValue('#' + field)
    for (const x of wrong) { await d.page.fill('#' + field, x); assert.equal(await d.text('#' + at), text, field + ' ' + x); assert.equal(await d.$(field).getAttribute('aria-invalid'), 'true'); assert.equal(await d.text('#setup-what'), 'Please correct the number marked above.'); assert.throws(() => app.validateConfig({ ...DEFAULTS, mode, blinds: 'rising', [key]: x === '' ? NaN : Number(x) }), field + ' ' + x) }
    for (const x of good) { await d.page.fill('#' + field, x); assert.equal(await d.$(at).isVisible(), false, field + ' ' + x); assert.equal(await d.$(field).getAttribute('aria-invalid'), null); assert.equal((await sent(d))[key], Number(x)) }
    await d.page.fill('#' + field, was)
  }
  // an empty field for the rake means that nothing is taken; a wrong entry of another game does not stop this one
  await pick(d, 'mode', 'cash'); await d.page.fill('#rake', ''); await d.page.fill('#rake-cap', ''); const c = await sent(d); assert.deepEqual([c.rake, c.rakeCap], [0, 0])
  await d.page.fill('#rake', '99'); await pick(d, 'mode', 'practice'); assert.equal((await sent(d)).rake, 0); await pick(d, 'mode', 'cash'); assert.equal(await d.text('#rake-problem'), 'Please enter 0 to 10 percent.', 'it is still there and still wrong')
})

ui('what the app refuses is told, and two quick presses start once', { scene: 'idle', allow: FAILED_REQUEST }, async (d) => {
  d.f.refuse['POST /api/session/start'] = 'The solver is still starting. Please try again in a moment.'; await d.page.click('#setup-start'); await d.says('#notes', 'The solver is still starting. Please try again in a moment.'); assert.equal(await d.$('setup-start').isEnabled(), true); assert.equal(await d.$('setup').isVisible(), true)
  delete d.f.refuse['POST /api/session/start']; d.f.delay = 400; const n = d.posts().length; await d.page.dblclick('#setup-start'); assert.equal(await d.$('setup-start').getAttribute('aria-busy'), 'true'); await d.page.press('#tables-own', 'Enter'); await d.says('#s-play dd', 'Checking table 1'); assert.equal(d.posts().length, n + 1); assert.equal(await d.page.locator('#notes .message').count(), 0)
})

ui('new states never change what is being typed or chosen', { scene: 'idle' }, async (d) => {
  await pick(d, 'mode', 'tournament'); await more(d); await pick(d, 'blinds', 'own'); await pick(d, 'payouts', 'own'); await turn(d, 'stacks-on'); await turn(d, 'players-on'); await d.page.click('#players-mixed'); await pick(d, 'adapt', 'own')
  const all = () => d.page.evaluate(() => [...document.querySelectorAll('#setup input, #setup select')].map((e) => e.id + e.value + e.checked).join())
  for (const [field, text] of [['stage-prize-2', '3'], ['stage-players-1', '0'], ['adapt-z', '9'], ['adapt-least', '']]) {
    if (field === 'stage-prize-2') { await pick(d, 'mode', 'practice'); await d.page.selectOption('#stage', 'own') } if (field === 'adapt-z') await pick(d, 'mode', 'tournament')
    await d.page.focus('#' + field); await d.page.keyboard.press('ControlOrMeta+a'); await d.page.keyboard.press('Delete'); await d.page.keyboard.type(text); const before = await all(); for (let i = 0; i < 3; i++) { d.f.sample(); d.f.changed(); d.f.push(); await d.drawn() } assert.equal(await all(), before, field); assert.equal(await focus(d), field)
  }
  for (const [field, text] of [['stack-3', '4'], ['level-2-bb', '17'], ['prize-2', '3'], ['seed', '12-'], ['level-4-hands', '']]) {
    await d.page.focus('#' + field); await d.page.keyboard.press('ControlOrMeta+a'); await d.page.keyboard.press('Delete'); await d.page.keyboard.type(text); const before = await all()
    d.f.hands.length = 0; for (let i = 0; i < 3; i++) { d.f.sample(); d.f.changed(); d.f.push(); await d.drawn() } assert.equal(await all(), before, field); assert.equal(await focus(d), field)
  }
})

// ---- the last settings, saved settings, saved games

const EVERYTHING = { tables: 7, mode: 'tournament', seats: 6, stackBB: 60, stacks: [60, 60, 60, 60, 60, 120], speed: 'max', ante: 'big', levelHands: 20, levels: [{ sb: 25, bb: 50, ante: 50, hands: 3 }, { sb: 50, bb: 125, ante: 125, hands: 9 }], blinds: 'own', prizes: [70, 30], payouts: 'own', straddle: true, rake: 1.5, rakeCap: 2, refill: 'always', you: false, solver: '5.39', adapt: 'own', adaptZ: 0.35, adaptLeast: 7, players: ['solver', '5.41', '5.40', '5.39', 'learned', 'wild'], stage: null, seed: 77 }

ui('the last settings are filled in again, those of an older version too', { scene: 'idle', allow: FAILED_REQUEST, setup: (f) => { f.last = EVERYTHING } }, async (d) => {
  await d.says('#setup-what', '7 tables, tournament, 6 players each (2 practice opponents, once EightMax 5.41, once EightMax 5.40 and once The old way, 5.39), stacks of 60 to 120 BB, own blind plan with 2 levels, own prizes for 2 places, the big blind pays the ante, the old way of deciding, adjusting with your own numbers, top speed, the cards of number 77.')
  assert.equal(await d.page.inputValue('#tables-own'), '7'); assert.equal(await d.page.locator('input[name=tables]:checked').count(), 0); assert.deepEqual(await sent(d), EVERYTHING)
  // the settings of 6.12 lack the new parts
  d.f.last = { tables: 2, mode: 'tournament', seats: 6, stackBB: 60, speed: 'max', blinds: 'rising', payouts: 'top3', seed: null }; await d.page.reload(); await d.says('#setup-what', '2 tables, tournament, 6 players each, stacks of 60 BB, rising blinds, prizes for the top three, top speed.'); assert.deepEqual(await sent(d), { ...DEFAULTS, ...d.f.last })
  // practice hands at an own stage, with chosen players
  const STAGE = { ...DEFAULTS, seats: 3, players: ['5.41', 'big', 'solver'], adapt: 'careful', stage: { prizes: [40, 30, 12.5], others: [{ players: 5, stackBB: 12.5 }, { players: 1, stackBB: 300 }] } }; d.f.last = STAGE; await d.page.reload(); await d.says('#setup-what', '4 tables, practice hands, 3 players each (1 practice opponent and once EightMax 5.41), stacks of 25 BB, at your own stage of a tournament, adjusting carefully, normal speed.'); assert.deepEqual(await sent(d), STAGE)
  for (const kind of Object.keys(S.STAGES).filter((x) => x !== 'own')) { const stacks = kind === 'short' ? [40, 9, 55, 14, 6] : null, c = { ...DEFAULTS, seats: 5, stacks, stage: S.stageOf(kind, { seats: 5, stackBB: 25, stacks }) }; d.f.last = c; await d.page.reload(); await d.drawn(); assert.equal(await d.page.inputValue('#stage'), kind); assert.deepEqual(await sent(d), c) }
  for (const odd of [null, 'x', [], { tables: 'many', stacks: 5, levels: 'x', prizes: {}, mode: 'chess', you: 'no' }, { players: 'x', stage: 5, adapt: 'x', adaptZ: {}, solver: 7 }, { players: [5, null, {}], stage: { prizes: 'x', others: [null, 5] }, seats: 99 }]) { d.f.last = odd; await d.page.reload(); await d.drawn(); assert.equal(await d.$('setup-start').isVisible(), true) }
  await d.scene('idle'); await d.page.reload(); await d.drawn(); assert.deepEqual(await sent(d), DEFAULTS)
})

ui('saved settings: save under a name, choose, replace, delete after one question', { scene: 'idle', allow: FAILED_REQUEST }, async (d) => {
  const names = () => d.page.evaluate(() => [...document.querySelectorAll('#profile option')].map((o) => o.textContent)), save = () => d.page.locator('#save-ask')
  assert.equal(await d.$('profiles').isVisible(), false); await pick(d, 'mode', 'cash'); await pick(d, 'stack', 200); await save().click(); assert.equal(await focus(d), 'save-name'); assert.equal(await save().isVisible(), false); await d.says('#save-hint', 'You can then choose them again at the top of this page.')
  // a name is needed, and what the app refuses is told at the field
  for (const empty of ['', '   ']) { await d.page.fill('#save-name', empty); await d.page.click('#save-yes'); assert.equal(await d.text('#save-problem'), 'Please enter a name, for example "My evening game".'); assert.equal(await focus(d), 'save-name'); assert.equal(await d.$('save-name').getAttribute('aria-invalid'), 'true') } assert.deepEqual(d.posts(), [])
  await d.page.fill('#save-name', 'x'.repeat(41)); assert.equal((await d.page.inputValue('#save-name')).length, 40); assert.equal(await d.$('save-problem').isVisible(), false)
  d.f.refuse['POST /api/profile/save'] = 'There is room for 30 saved settings. Delete one that you do not need any more.'; await d.page.click('#save-yes'); await d.says('#save-problem', 'There is room for 30 saved settings.'); assert.equal(await d.$('save-box').isVisible(), true); delete d.f.refuse['POST /api/profile/save']
  // two quick presses save once
  d.f.delay = 300; let n = d.posts().length; await d.page.fill('#save-name', '  Deep cash  '); await d.page.dblclick('#save-yes'); await d.says('#save-done', 'Saved as "Deep cash".'); d.f.delay = 0; assert.equal(d.posts().length, n + 1); const { name, config } = d.f.requests.at(-1).body; assert.deepEqual([name, config], ['Deep cash', { ...DEFAULTS, mode: 'cash', stackBB: 200 }])
  assert.equal(await d.$('save-box').isVisible(), false); assert.equal(await focus(d), 'save-ask'); await d.page.waitForFunction(() => document.querySelector('#profiles').checkVisibility()); assert.deepEqual(await names(), ['Choose one of 1', 'Deep cash'])
  // a second one with Enter, then the first one is chosen: everything is as it was
  await pick(d, 'mode', 'practice'); assert.equal(await d.text('#save-done').catch(() => ''), ''); await turn(d, 'you'); await save().click(); await d.page.keyboard.type('Alone'); await d.page.keyboard.press('Enter'); await d.says('#save-done', 'Saved as "Alone".'); await d.page.waitForFunction(() => document.querySelectorAll('#profile option').length === 3); assert.deepEqual(await names(), ['Choose one of 2', 'Alone', 'Deep cash'])
  await d.page.selectOption('#profile', 'Deep cash'); assert.deepEqual(await sent(d), { ...DEFAULTS, mode: 'cash', stackBB: 200 }); assert.equal(await d.page.inputValue('#profile'), 'Deep cash'); await d.page.selectOption('#profile', 'Alone'); assert.deepEqual(await sent(d), { ...DEFAULTS, stackBB: 200, you: true })
  await pick(d, 'seats', 2); assert.equal(await d.page.inputValue('#profile'), '', 'changed choices are no longer the saved ones')
  // the same name in other letters replaces the entry, and says so before
  await save().click(); await d.page.fill('#save-name', 'ALONE'); await d.says('#save-hint', '"Alone" exists already and will be replaced.'); await d.page.click('#save-yes'); await d.page.waitForFunction(() => [...document.querySelectorAll('#profile option')].some((o) => o.textContent === 'ALONE')); assert.deepEqual(await names(), ['Choose one of 2', 'ALONE', 'Deep cash'])
  // wrong choices are not saved; Esc closes the box and does not stop anything
  await turn(d, 'you'); await d.page.fill('#tables-own', '99'); n = d.posts().length; await save().click(); assert.equal(await d.$('save-box').isVisible(), false); assert.equal(await focus(d), 'tables-own'); await pick(d, 'tables', 4); await save().click(); await d.page.fill('#tables-own', '99'); await d.page.click('#save-yes'); assert.equal(await focus(d), 'tables-own'); assert.equal(d.posts().length, n); await pick(d, 'tables', 4)
  await d.page.keyboard.press('Escape'); assert.equal(await d.$('save-box').isVisible(), false); assert.equal(await focus(d), 'save-ask'); assert.equal(d.posts().length, n); await save().click(); await d.page.click('#save-no'); assert.equal(await focus(d), 'save-ask')
  // delete: one question, "Keep" comes first; the list goes away with the last one
  const drop = d.page.locator('#profile-drop'), button = (t) => drop.getByRole('button', { name: t, exact: true }); assert.equal(await drop.locator('button:visible').count(), 0); await d.page.selectOption('#profile', 'Deep cash'); await button('Delete').click(); assert.match(await d.text('#profile-drop'), /Delete "Deep cash"\?/); assert.equal(await d.page.evaluate(() => document.activeElement.textContent), 'Keep')
  await d.page.keyboard.press('Enter'); assert.equal(await d.page.evaluate(() => document.activeElement.textContent), 'Delete'); await d.page.keyboard.press('Enter'); await d.page.keyboard.press('Escape'); assert.equal(await d.page.locator('#profile-drop .asking').isVisible(), false); assert.equal(d.posts().length, n)
  await button('Delete').click(); d.f.delay = 300; await button('Delete').dblclick(); await d.page.waitForFunction(() => document.querySelectorAll('#profile option').length === 2); d.f.delay = 0; assert.equal(d.posts().length, n + 1); assert.deepEqual(d.f.requests.at(-1).body, { name: 'Deep cash' }); assert.equal(await focus(d), 'profile')
  await d.page.selectOption('#profile', 'ALONE'); d.f.refuse['POST /api/profile/delete'] = 'The settings could not be saved.'; await button('Delete').click(); await button('Delete').click(); await d.says('#notes', 'The settings could not be saved.'); delete d.f.refuse['POST /api/profile/delete']; await d.page.selectOption('#profile', 'ALONE'); await button('Delete').click(); await button('Delete').click(); await d.page.waitForFunction(() => !document.querySelector('#profiles').checkVisibility())
  assert.equal(await d.page.evaluate(() => document.activeElement.name), 'mode', 'the keyboard does not fall out of the page')
})

ui('saved games: what they are, continue, delete after one question', { scene: 'saves', allow: FAILED_REQUEST }, async (d) => {
  const list = () => d.page.evaluate(() => [...document.querySelectorAll('#games-list li')].map((l) => [l.querySelector('p').textContent.replace(/\u00a0/g, ' '), [...l.querySelectorAll('button')].filter((b) => b.checkVisibility()).map((b) => b.textContent).join('+')])), row = (n) => d.page.locator('#games-list > li').nth(n)
  await d.says('#games', 'Saved games'); await d.page.waitForSelector('#games-list li'); const DAMAGED = 'This saved game is damaged and cannot be continued. Nothing was changed. You can delete it.'
  assert.deepEqual(await list(), [['1 table, 8 players, 43 hands played', 'Continue+Delete'], ['4 tables, 6 players each, 1,204 hands played', 'Continue+Delete'], [DAMAGED, 'Delete']]); assert.match(await row(0).innerText(), /^Tournament, (today|yesterday), \d\d:\d\d/); assert.match(await row(1).innerText(), /^Cash game, /)
  await d.page.click('#games-all'); assert.equal((await list()).length, 5); assert.equal(await d.text('#games-all'), 'Show only the newest'); await d.page.click('#games-all'); assert.equal((await list()).length, 3); assert.equal(await d.text('#games-all'), 'Show all 5')
  assert.match(await row(1).locator('button').first().getAttribute('aria-label'), /^Continue: Cash game, .*, 4 tables, 6 players each, 1,204 hands played$/); assert.match(await row(1).getByRole('button', { name: /^Delete: Cash game, / }).innerText(), /Delete/)
  // delete: Esc and Keep leave everything as it is
  const n = d.posts().length, ask = async (i) => { await row(i).getByRole('button', { name: /^Delete: / }).click(); assert.match(await row(i).innerText(), /Delete this game\?/); assert.equal(await d.page.evaluate(() => document.activeElement.textContent), 'Keep') }
  await ask(2); await d.page.keyboard.press('Escape'); assert.doesNotMatch(await row(2).innerText(), /Delete this game/); await ask(2); await row(2).getByRole('button', { name: 'Keep' }).click(); assert.equal(d.posts().length, n)
  d.f.refuse['POST /api/save/delete'] = 'This saved game could not be deleted. Close other programs that may be using its file, then try again.'; await ask(2); await row(2).getByRole('button', { name: 'Delete', exact: true }).click(); await d.says('#notes', 'This saved game could not be deleted.'); assert.equal((await list()).length, 3); delete d.f.refuse['POST /api/save/delete']
  await ask(2); d.f.delay = 250; const before = d.posts().length; await row(2).getByRole('button', { name: 'Delete', exact: true }).dblclick(); await d.page.waitForFunction(() => !/damaged/.test(document.querySelector('#games-list').textContent)); d.f.delay = 0; assert.equal(d.posts().length, before + 1); assert.deepEqual(d.f.requests.filter((r) => r.name === 'POST /api/save/delete').at(-1).body, { id: 'game-02' }); assert.equal((await list()).length, 3, 'an older one moves up')
  // continue: refused, then two quick presses begin once
  d.f.refuse['POST /api/save/continue'] = DAMAGED; await row(1).getByRole('button', { name: /^Continue/ }).click(); await d.says('#notes', DAMAGED); delete d.f.refuse['POST /api/save/continue']; assert.equal(await d.$('setup').isVisible(), true)
  d.f.delay = 250; const m = d.posts().length; await row(1).getByRole('button', { name: /^Continue/ }).dblclick(); await d.page.waitForFunction(() => /Checking|playing/.test(document.querySelector('#s-play dd').textContent)); d.f.delay = 0; assert.equal(d.posts().length, m + 1); assert.deepEqual(d.f.requests.filter((r) => r.name === 'POST /api/save/continue').at(-1).body, { id: 'game-01' }); assert.equal(await d.$('setup').isVisible(), false)
})

ui('saved games appear when there are some and go away with the last one; a list that cannot be read is told', { scene: 'idle', allow: FAILED_REQUEST }, async (d) => {
  assert.equal(await d.$('games').isVisible(), false); assert.equal(d.f.requests.some((r) => r.name === 'GET /api/saves'), false, 'nothing is asked for that is not there')
  d.f.scene('saves'); d.f.refuse['GET /api/saves'] = 'no'; d.f.push(); await d.says('#games-problem', 'The list of saved games could not be read. The app tries again by itself.'); delete d.f.refuse['GET /api/saves']; d.f.push(); await d.page.waitForSelector('#games-list li'); assert.equal(await d.$('games-problem').isVisible(), false)
  d.f.saved.splice(1); d.f.push(); await d.page.waitForFunction(() => document.querySelectorAll('#games-list li').length === 1); assert.equal(await d.$('games-more').isVisible(), false)
  await d.page.locator('#games-list').getByRole('button', { name: /^Delete: / }).click(); await d.page.locator('#games-list').getByRole('button', { name: 'Delete', exact: true }).click(); await d.page.waitForFunction(() => !document.querySelector('#games').checkVisibility()); assert.equal(await focus(d), 'setup-start')
  // a game that was stopped is in the list at once
  await d.scene('stopped', { tables: 2, mode: 'cash' }); await d.page.waitForSelector('#games-list li'); assert.match(await d.text('#games-list'), /^Cash game, today, .* 2 tables, 8 players each, [\d,]+ hands? played/)
})

// ---- the keyboard

ui('everything of the set-up works with the keyboard alone', { scene: 'saves', allow: FAILED_REQUEST }, async (d) => {
  const { page } = d, at = () => page.evaluate(() => { const e = document.activeElement, seen = [e, e.nextElementSibling, e.closest('label')].filter(Boolean).some((x) => { const s = getComputedStyle(x); return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2 }); return { name: e.id || (e.name ? e.name + '=' + e.value : e.getAttribute('aria-label') || e.textContent.trim()), seen, body: e === document.body } })
  const walk = async (from) => { const out = []; await page.focus(from); for (let i = 0; i < 90; i++) { const x = await at(); if (x.body) break; assert.ok(x.seen, 'the focus cannot be seen on ' + x.name); out.push(x.name); await page.keyboard.press('Tab') } return out }, SIDE = (await page.locator('#games-list button:visible').count()) + 1
  // the kinds of game with the arrow keys, the switches with Space, the closed part with Enter
  await page.focus('input[name=mode]:checked'); await page.keyboard.press('ArrowRight'); assert.equal(await page.locator('input[name=mode]:checked').inputValue(), 'tournament'); await page.focus('#more > summary'); await page.keyboard.press('Enter'); assert.equal(await d.$('ante-hint').isVisible(), true)
  await page.focus('#stacks-on'); await page.keyboard.press('Space'); await page.focus('input[name=blinds]:checked'); for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight'); await page.focus('input[name=payouts]:checked'); await page.keyboard.press('ArrowLeft'); assert.equal(await page.locator('input[name=payouts]:checked').inputValue(), 'own')
  const level = (n) => ['sb', 'bb', 'ante', 'hands'].map((k) => 'level-' + n + '-' + k).concat('Remove level ' + n), all = await walk('#profile')
  assert.deepEqual(all.slice(0, all.length - SIDE), ['profile', 'mode=tournament', 'you', 'tables=4', 'tables-own', 'seats=8', 'speed=normal', 'More choices', 'ante=each', 'stacks-on', ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => 'stack-' + n), 'blinds=own', ...[1, 2, 3, 4, 5].flatMap(level), 'level-add', 'payouts=own', 'prize-1', 'prize-2', 'prize-3', 'prize-add', 'prize-less', 'players-on', 'solver=5.41', 'adapt=normal', 'seed', 'setup-start', 'save-ask'])
  // a level and a prize without the mouse
  await page.focus('#level-add'); await page.keyboard.press('Enter'); assert.equal(await d.$('level-6-bb').isVisible(), true); await page.keyboard.press('Shift+Tab'); assert.equal((await at()).name, 'Remove level 6'); await page.keyboard.press('Space'); assert.equal((await at()).name, 'Remove level 5'); assert.equal(await page.locator('#level-rows tr').count(), 5)
  await page.focus('#level-5-hands'); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.type('33'); await page.keyboard.press('Enter'); await d.says('#s-play dd', 'Checking table 1'); const { config } = d.f.requests.at(-1).body; assert.deepEqual([config.mode, config.blinds, config.payouts, config.levels[4].hands, config.stacks.length], ['tournament', 'own', 'own', 33, 8]); assert.deepEqual(app.validateConfig(config), config)
  await d.scene('saves'); await page.focus('input[name=mode]:checked'); await page.keyboard.press('ArrowRight'); assert.equal(await page.locator('input[name=mode]:checked').inputValue(), 'cash'); await page.focus('#stacks-on'); await page.keyboard.press('Space'); const cash = await walk('input[name=mode]:checked')
  assert.deepEqual(cash.slice(0, cash.length - SIDE), ['mode=cash', 'you', 'tables=4', 'tables-own', 'seats=8', 'stack=25', 'stack-own', 'speed=normal', 'More choices', 'ante-cash=each', 'stacks-on', 'straddle', 'rake', 'rake-cap', 'refill=broke', 'players-on', 'solver=5.41', 'adapt=normal', 'seed', 'setup-start', 'save-ask'])
})
