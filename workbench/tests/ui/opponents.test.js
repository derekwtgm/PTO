'use strict'
// Who sits at the tables, and what the solver has found out about each player: the names, the signs on the seats, and the part
// "What the solver knows about the players" beside a table.
//   node --test tests/ui/opponents.test.js
const { test, before } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { registerHooks } = require('node:module')
const { ui, SIZES, FAILED_REQUEST } = require('./browser.js'), { DEFAULTS, MIXED } = require('./fixture.js'), app = require('../../app/service/config.js'), { GameTable } = require('../../app/service/table.js')

registerHooks({ load: (url, about, next) => next(url, url.includes('/app/ui/') ? { ...about, format: 'module' } : about) })
let O
before(async () => { O = await import('../../app/ui/opponents.js') })

const plain = (x) => x.replace(/\u00a0/g, ' '), ASK = 'GET /api/table/habits'
/** Six numbers of a player, as the app gives them: only what is named differs from the usual. */
const traits = (own = {}) => ({ ...Object.fromEntries([['plays', 44], ['raises', 24], ['allin', 5], ['folds', 53], ['calls', 33], ['size', 100]].map(([k, usual]) => [k, { did: usual, usual, z: 0.1, counts: false, decisions: 40, most: 40 }])), ...own })
const player = (seat, position, own = {}, more = {}) => ({ seat, position, hands: 40, decisions: 90, loose: 0.5, used: Object.values(own).some((x) => x.counts), sure: Object.values(own).some((x) => x.counts) ? 99.9 : 31.7, needed: 86.6, traits: traits(own), ...more })
/** One of these numbers: did and usual in 100 decisions, so many standard errors apart. most: so many of the decisions are of the same kind. */
const trait = (did, usual, z, counts = true, decisions = 40, most = decisions) => ({ did, usual, z, counts, decisions, most })

// ---- the parts without a browser

test('who has a seat: the solver of the game, another version, a practice opponent, or the user', () => {
  const c = { ...DEFAULTS, seats: 4, players: ['solver', '5.40', 'wild', '5.39'], solver: '5.41' }, at = (config) => [0, 1, 2, 3].map((i) => O.playerAt(config, i))
  assert.deepEqual(at(c), ['5.41', '5.40', 'wild', '5.39']); assert.deepEqual(at({ ...c, solver: '5.39' }), ['5.39', '5.40', 'wild', '5.39']); assert.deepEqual(at({ ...c, you: true }), [null, '5.40', 'wild', '5.39']); assert.deepEqual(at({ ...c, players: null }), ['5.41', '5.41', '5.41', '5.41'])
  const who = O.seating(c); assert.deepEqual([0, 1, 2, 3].map((i) => who(i).name), ['Solver 5.41', 'Solver 5.40', 'Wild', 'Solver 5.39']); assert.deepEqual([0, 1, 2, 3].map((i) => who(i).practice), [false, false, true, false]); assert.equal(who(2).words, 'practice opponent Wild, raises half of the time, any cards'); assert.equal(O.seating({ ...c, you: true })(0), null)
  for (const same of [null, undefined, 'x', [], ['solver', 'solver']]) assert.equal(O.seating({ ...c, players: same }), null, 'nobody needs a name where everybody is the same')
  assert.deepEqual([O.solverName('5.41'), O.solverName('5.39'), O.solverName('5.55'), O.styleName('calls'), O.styleName('toString'), O.styleName(null)], ['EightMax 5.41', 'The old way, 5.39', 'EightMax 5.55', 'Caller', null, null])
  for (const odd of [null, undefined, 'x', 5, {}, { players: 5 }, { players: [null, {}] }]) { assert.equal(O.playerAt(odd, 0) === undefined, false); assert.equal(typeof O.adjusts(odd), 'boolean'); assert.ok(Array.isArray(O.besides(odd))); O.seating(odd)?.(0) }
})

test('the page has the number of the newest solver in one place, so no sentence can keep an old one', () => {
  const { NEWEST, VERSIONS: versions } = require('../../app/service/versions.js'), dir = path.join(__dirname, '../../app/ui'), html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8')
  assert.equal(O.NEWEST, NEWEST); assert.equal(O.LEARNED[0], NEWEST); assert.deepEqual(O.LEARNED, Object.keys(versions).filter((v) => versions[v].data), 'those with a file of what they have learned'); assert.deepEqual(Object.keys(O.SOLVERS).filter((x) => x !== 'solver'), Object.keys(versions)); assert.equal(O.SOLVERS[NEWEST][1], 'the newest solver')
  // in the page itself only the choice of a solver names it; every sentence has a place that is filled when the page opens
  const choice = '<input type="radio" name="solver" value="' + NEWEST + '"><span>EightMax ' + NEWEST + '</span>'; assert.equal(html.split(choice).length, 2); assert.equal(html.replace(choice, '').includes(NEWEST), false); assert.ok(html.split('<span data-newest></span>').length >= 7)
  // in the programs: its name, the number, and what is said about this version where it can be chosen
  const found = fs.readdirSync(dir).filter((f) => f.endsWith('.js')).flatMap((f) => fs.readFileSync(path.join(dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map((l) => l.replace(/(^|\s)\/\/.*$/, '').trim()).filter((l) => l.includes(NEWEST)).map((l) => f + ' ' + l.split(NEWEST)[0]))
  assert.deepEqual(found, ["opponents.js '", "opponents.js export const NEWEST = '", "setup.js '"])
})

test('whoever has decided is named, unless it was the user or the newest solver', () => {
  const by = (d) => { const x = O.decidedBy(d); return x && [x.name, x.practice] }
  assert.deepEqual([{ mode: '5.41' }, { mode: '5.40' }, { mode: '5.39' }, { mode: '5.41', style: 'calls' }, { mode: '5.41', style: 'new one' }, { mode: '5.40', by: 'you' }].map(by), [null, ['Solver 5.40', false], ['Solver 5.39', false], ['Caller', true], ['Practice', true], null]); assert.equal(O.decidedBy({ style: 'big' }).words, 'practice opponent Big bets, bets twice as much')
  assert.deepEqual(['5.41', '5.40', '5.39', 'solver', 'calls', 'toString', undefined, null].map(O.older), [false, true, true, false, false, false, false, false]); for (const odd of [null, undefined, 'x', 5, {}, []]) { assert.equal(O.decidedBy(odd), null); assert.equal(O.deciders(odd), '') }
  const c = { ...DEFAULTS, seats: 4, solver: '5.41' }, says = (own, words) => assert.equal(O.deciders({ ...c, ...own }), words)
  says({}, ''); says({ you: true }, ''); says({ solver: '5.40' }, 'EightMax 5.40'); says({ players: ['solver', 'calls', 'wild', '5.40'] }, 'EightMax 5.41, 2 practice opponents and once EightMax 5.40'); says({ players: ['calls', 'calls', '5.39', '5.39'] }, '2 practice opponents and twice The old way, 5.39')
  says({ you: true, players: ['calls', 'calls', 'calls', 'calls'] }, 'EightMax 5.41 and 3 practice opponents')      // the solver helps the user
})

test('the page knows exactly when the app watches the players', () => {
  let seed = 5; const r = () => (seed = (seed * 48271) % 2147483647) / 2147483647, of = (l) => l[Math.floor(r() * l.length)], WHO = ['solver', 'solver', ...app.SOLVERS, ...Object.keys(app.STYLES)], count = [0, 0]
  for (let i = 0; i < 400; i++) {
    const seats = of([2, 3, 6, 8]), config = app.validateConfig({ tables: 1, seats, solver: of(app.SOLVERS), adapt: of(['off', 'careful', 'normal', 'quick', 'own']), you: r() < 0.4, players: r() < 0.3 ? null : Array.from({ length: seats }, () => of(WHO)) }), table = new GameTable({ id: 1, seed: i + 1, build: 'x', config })
    const watches = table.habits !== null; assert.equal(O.adjusts(config), watches, JSON.stringify(config)); count[+watches]++
    // and for which seats: a player is told as used when somebody at another seat adjusts
    if (watches) { table.habits.seats = Array.from({ length: 8 }, (_, s) => s < seats ? { used: true, hands: 1, seen: new Array(141).fill(0), traits: {} } : null); const who = O.adjusting(config); assert.deepEqual(table.view().habits.used, Array.from({ length: seats }, (_, s) => s).filter((s) => who.some((i) => i !== s)), JSON.stringify(config)) }
  }
  assert.ok(count[0] > 80 && count[1] > 80, String(count))
})

test('what a player does differently in words: the clearest first, and how sure it is', () => {
  const says = (own, sure = 99.9, least = 12) => O.differences({ sure, traits: traits(own) }, least).map((x) => [x.text, x.numbers, x.sure, x.used])
  assert.deepEqual(says({}), []); assert.deepEqual(says({ plays: trait(90, 44, 6.31, true, 1234), folds: trait(3, 53, -8.2), size: trait(177, 100, 2.6, false, 6), raises: trait(30, 24, 2.1, false) }), [
    ['Gives up less often against a bet', '3 of 100 times, usual 53, from 40 decisions', 'clear', true], ['Plays more hands', '90 of 100 times, usual 44, from 1,234 decisions', 'clear', true], ['Bets larger amounts', '177% of the usual size, from 6 bets', 'probably not chance', false], ['Bets and raises more often', '30 of 100 times, usual 24, from 40 decisions', 'can be chance', false]])
  // one hand: an all-in was called, and the solver is 4% sure that this player plays differently. However far it is from the usual, it is not clear
  assert.deepEqual(says({ folds: trait(0, 97, -5.7, false, 1), calls: trait(100, 3, 5.7, false, 1) }, 4.6), [['Gives up less often against a bet', '0 of 100 times, usual 97, from 1 decision', 'seen too seldom', false], ['Calls more often', '100 of 100 times, usual 3, from 1 decision', 'seen too seldom', false]])
  // the solver asks for so many decisions of one kind: all kinds together can be more, and then the line says why it is not enough
  assert.deepEqual(says({ calls: trait(100, 33, 9, false, 17, 9), size: trait(138, 100, 4.1, false, 8, 5), raises: trait(50, 14, 4.05, false, 11, 9) }).map(([, ...x]) => x), [['100 of 100 times, usual 33, from 17 decisions, at most 9 of one kind', 'seen too seldom', false], ['138% of the usual size, from 8 bets, at most 5 of one kind', 'seen too seldom', false], ['50 of 100 times, usual 14, from 11 decisions', 'seen too seldom', false]])
  // and with many decisions it is as sure as the solver is of this player as a whole
  const word = (z, sure, seen = 40, least = 12, key = 'calls') => says({ [key]: trait(60, 30, z, true, seen) }, sure, least)[0][2]; assert.deepEqual([[9, 100], [9, 95], [9, 94.9], [9, 80], [9, 79.9], [9, 0], [3.9, 100], [2.4, 100], [-9, 100]].map(([z, sure]) => word(z, sure)), ['clear', 'clear', 'probably not chance', 'probably not chance', 'can be chance', 'can be chance', 'probably not chance', 'can be chance', 'clear'])
  assert.deepEqual([[12], [11], [5, 5], [4, 5], [30, 30], [29, 30]].map(([seen, least]) => word(9, 100, seen, least)), ['clear', 'seen too seldom', 'clear', 'seen too seldom', 'clear', 'seen too seldom']); assert.deepEqual([[6, 12], [5, 12], [3, 5], [2, 5], [15, 30], [14, 30]].map(([seen, least]) => word(9, 100, seen, least, 'size')), ['clear', 'seen too seldom', 'clear', 'seen too seldom', 'clear', 'seen too seldom'], 'half as many bets are enough for their size, at least three')
  // a small difference is only told when the solver uses it, and a tiny one never
  assert.deepEqual(says({ allin: trait(7, 5, 1.4, false) }), []); assert.equal(says({ allin: trait(7, 5, 1.4) }).length, 1); assert.deepEqual(says({ allin: trait(5.2, 5, 0.4) }), [])
  assert.deepEqual(says({ allin: trait(9, 0.4, 5) })[0], ['Goes all-in more often', '9 of 100 times, usual less than 1, from 40 decisions', 'clear', true])
  assert.deepEqual([[0, 99], [2.5, 99], [4, 99], [4, null], [null, 99], ['x', 'x']].map((x) => O.sureness(...x)), ['can be chance', 'probably not chance', 'clear', 'can be chance', 'can be chance', 'can be chance'])
  const words = new Set(); for (const z of [5, -5]) for (const k of Object.keys(traits())) words.add(says({ [k]: trait(10, 20, z) })[0][0]); assert.equal(words.size, 12, 'more and less have words of their own for each of the six')
  for (const odd of [null, undefined, 'x', {}, { plays: null, raises: 5 }, { plays: { z: 'x', did: 1, usual: 1 } }, { plays: { z: 9 } }]) { assert.deepEqual(O.differences(odd), []); assert.deepEqual(O.differences({ sure: 'x', traits: odd }), []) }
})

// ---- at the tables

const plates = (d, where = '#grid .table >> nth=0') => d.page.locator(where).evaluate((t) => [...t.querySelectorAll('.seat')].map((s) => ({ name: s.querySelector('.who > span').checkVisibility() ? s.querySelector('.who > span').textContent : null, marked: s.querySelector('.who .adjusted').checkVisibility(), signs: [...s.querySelectorAll('.signs .icon')].map((x) => x.checkVisibility()), title: s.title, sr: s.querySelector('.sr').textContent })))

ui('every seat says who plays there and shows a sign at players the solver has adjusted to', { scene: 'playing', tables: 2, config: { players: MIXED } }, async (d) => {
  const NAMES = ['Solver 5.41', 'Caller', 'Picky', 'Wild', 'Dice', 'Gambler', 'Big bets', 'Solver 5.40']
  d.f.advance(200); d.f.push(); await d.drawn(); const seen = await plates(d), { habits, seats } = d.f.state().tables[0]; assert.deepEqual(seen.map((s) => s.name), NAMES); assert.ok(habits.used.length > 2 && habits.used.length < 8, 'the picture shows both: ' + habits.used)
  seen.forEach((s, i) => {
    const used = habits.used.includes(i); assert.equal(s.marked, used, 'seat ' + i); assert.deepEqual(s.signs, [false, false], 'one sign is enough'); assert.equal(/the solver has adjusted to this player/.test(s.sr), used); assert.equal(/The solver has adjusted to this player$/.test(s.title), used)
    assert.ok(s.sr.startsWith(seats[i].position + ', '), s.sr); assert.ok(s.sr.includes(i === 0 ? 'solver 5.41' : i === 7 ? 'solver 5.40' : 'practice opponent ' + NAMES[i] + ', '), s.sr)
  })
  assert.match(seen[1].title, /^(.+: .+\. )?Practice opponent Caller, calls every bet, never raises/); await d.clean('names')
  // the same news writes nothing; when the solver begins to adjust, one seat changes
  await d.page.evaluate(() => { window.seen = 0; new MutationObserver((l) => { window.seen += l.length }).observe(document.querySelector('#grid'), { subtree: true, childList: true, attributes: true, characterData: true }) }); d.f.rev++; d.f.push(); await d.drawn(); assert.equal(await d.page.evaluate(() => window.seen), 0)
  const first = habits.used[0]; d.f.patch = (s) => { const x = structuredClone(s); x.tables[0].habits.used = x.tables[0].habits.used.filter((n) => n !== first); return x }; d.f.push(); await d.drawn(); assert.equal((await plates(d))[first].marked, false); d.f.patch = null
  // the user has a seat without a name; everybody the same: no names at all
  await d.scene('your-turn', { players: MIXED }); assert.deepEqual((await plates(d, '.detail .table')).map((s) => s.name), ['', ...NAMES.slice(1)]); await d.clean('the seat of the user')
  await d.scene('playing', { tables: 2 }); d.f.advance(200); d.f.push(); await d.drawn(); assert.ok((await plates(d)).every((s) => s.name === null && !/solver 5|practice/i.test(s.title + s.sr)))
})

ui('where the tables are too small for names, small signs tell the same', { scene: 'playing', tables: 10, size: 'laptop', config: { players: MIXED } }, async (d) => {
  d.f.advance(300); d.f.push(); await d.drawn(); const { habits } = d.f.state().tables[0], seen = await plates(d)
  seen.forEach((s, i) => { assert.equal(s.name, null); assert.deepEqual(s.signs, [habits.used.includes(i), i > 0 && i < 7], 'seat ' + i); assert.equal(s.marked, false); assert.match(s.sr, /solver 5|practice opponent/) }); await d.clean('ten tables with signs')
  // the window grows and shrinks: names come and go, and the tables stay in order
  for (const [size, names] of [[SIZES.desk, true], [SIZES.laptop, false], [SIZES.large, true]]) { await d.page.setViewportSize(size); await d.drawn(); assert.equal((await plates(d)).every((s) => s.name !== null), names, size.width); await d.clean(size.width + ' px wide') }
  // the solver adjusts to other solvers too: the sign needs no names
  await d.scene('playing', { tables: 10 }); await d.page.setViewportSize(SIZES.laptop); d.f.patch = (s) => { const x = structuredClone(s); for (const t of x.tables) t.habits = { hands: 90, used: [2, 5] }; return x }; d.f.push(); await d.drawn(); assert.deepEqual((await plates(d)).map((s) => s.signs), Array.from({ length: 8 }, (_, i) => [i === 2 || i === 5, false])); await d.clean('signs without names')
})

// ---- the part in the detail view

const part = (d) => d.page.locator('.detail-side section', { has: d.page.locator('.known-box') })
const rows = (d) => d.page.evaluate(() => [...document.querySelectorAll('.known > li')].map((li) => ({ who: li.querySelector('b').textContent, kind: li.querySelector('.who span').textContent, hands: li.querySelector('.many').textContent, found: [...li.querySelectorAll('ul li')].map((x) => [x.children[1].textContent, x.querySelector('.sure').textContent, getComputedStyle(x.querySelector('.icon')).visibility === 'visible']), note: li.querySelector('p').hidden ? '' : li.querySelector('p').textContent })))

ui('the detail view tells what the solver knows about each player, and asks only when there is news', { scene: 'playing', tables: 4, config: { players: MIXED } }, async (d) => {
  const asked = () => d.f.requests.filter((r) => r.name === ASK), KNOWN = { hands: 40, z: 1.5, least: 12, seats: [
    player(0, 'BTN', {}), player(1, 'SB', { plays: trait(100, 44, 6.3), folds: trait(0, 53, -10.6) }), player(2, 'BB', { plays: trait(12, 48, -3.9) }), player(3, 'UTG', { raises: trait(60, 24, 7) }, { loose: 0.92 }),
    player(4, null, { calls: trait(41, 33, 2.2, false) }), player(5, 'MP', {}, { used: true, sure: 86.9 }), player(6, 'HJ', { size: trait(177, 100, 4.5), allin: trait(60, 4, 6, false, 5), raises: trait(30, 24, 1.9) }), player(7, 'CO', {}, { hands: 1, decisions: 1, sure: 86.58 })] }
  d.f.advance(100); d.f.tables[1].known = () => KNOWN; d.f.push(); await d.drawn(); assert.equal(asked().length, 0, 'nothing is asked while no table is open in detail')
  await d.page.click('#grid .table-name >> nth=1'); await d.says('.known-box .hint', /^40 finished hands count\./); assert.deepEqual(asked().map((r) => r.query), [{ table: '2' }])
  assert.equal(await d.text('.known-box .hint'), '40 finished hands count. Usual is what the solver has learned to do in the same places. It adjusts to 5 of 7 opponents. The setting is normal: it must be 87% sure that a player plays differently, and needs at least 12 decisions of one kind, for example against a raise before the flop.')
  const seats = d.f.state().tables[1].seats, name = (i) => 'Seat ' + (i + 1) + ' (' + seats[i].position + ')', many = '40 hands, 90 decisions counted', yes = 'The solver is more than 99% sure that this player plays differently. It adjusts from 87% on.'; assert.deepEqual((await rows(d)).map((r) => ({ ...r, found: r.found.map(([a, ...b]) => [plain(a), ...b]) })), [
    { who: name(0), kind: 'Solver 5.41', hands: many, found: [], note: 'Nothing stands out so far. This is the solver itself, and nobody else here adjusts.' },
    { who: name(1), kind: 'Caller', hands: many, found: [['Gives up less often against a bet: 0 of 100 times, usual 53, from 40 decisions', 'clear', true], ['Plays more hands: 100 of 100 times, usual 44, from 40 decisions', 'clear', true]], note: yes },
    { who: name(2), kind: 'Picky', hands: many, found: [['Plays fewer hands: 12 of 100 times, usual 48, from 40 decisions', 'probably not chance', true]], note: yes },
    { who: name(3), kind: 'Wild', hands: many, found: [['Bets and raises more often: 60 of 100 times, usual 24, from 40 decisions', 'clear', true]], note: 'What this player does says little about the cards. ' + yes },
    { who: name(4), kind: 'Dice', hands: many, found: [['Calls more often: 41 of 100 times, usual 33, from 40 decisions', 'can be chance', false]], note: 'The solver is 31% sure so far that this player plays differently. It adjusts from 87% on.' },
    { who: name(5), kind: 'Gambler', hands: many, found: [], note: 'Only small differences, and the solver uses them. The solver is 87% sure that this player plays differently. It adjusts from 87% on.' },
    { who: name(6), kind: 'Big bets', hands: many, found: [['Goes all-in more often: 60 of 100 times, usual 4, from 5 decisions', 'seen too seldom', false], ['Bets larger amounts: 177% of the usual size, from 40 bets', 'clear', true], ['Bets and raises more often: 30 of 100 times, usual 24, from 40 decisions', 'can be chance', true]], note: 'What can be chance counts only in part. What has no sign is not used: it was seen too seldom, or the difference is too small. ' + yes },
    { who: name(7), kind: 'Solver 5.40', hands: '1 hand, 1 decision counted', found: [], note: 'Nothing stands out so far. The solver is 86% sure so far that this player plays differently. It adjusts from 87% on.' }])
  await d.clean('the part about the players')
  // within a hand nothing new is known; after it the page asks once
  const table = d.f.tables[1]; while (table.t.status !== 'playing') table.step(); d.f.push(); await d.drawn(); const n = asked().length, hands = table.stats.hands; for (let i = 0; i < 3; i++) { table.step(); d.f.push(); await d.drawn() } if (table.stats.hands === hands) assert.equal(asked().length, n, 'nothing is asked in the middle of a hand')
  while (table.stats.hands === hands) table.step(); d.f.push(); await d.drawn(); assert.equal(asked().length, n + 1); d.f.rev++; d.f.push(); await d.drawn(); assert.equal(asked().length, n + 1)
  // another table: its own answer, never the one before
  d.f.tables[2].known = () => ({ hands: 1, z: 2.5, least: 30, seats: [player(1, 'SB', { plays: trait(90, 44, 5) }, { hands: 1 })] }); d.f.push(); await d.drawn(); await d.page.click('.others button >> nth=2'); await d.says('.known-box .hint', /^1 finished hand counts\./); assert.match(await d.text('.known-box .hint'), /It adjusts to 1 of 1 opponent\./); assert.equal((await rows(d)).length, 1); assert.deepEqual(asked().at(-1).query, { table: '3' })
  // a page that is not visible asks nothing
  const m = asked().length; await d.tab('help'); while (d.f.tables[2].stats.hands < 60) d.f.tables[2].step(); d.f.push(); await d.drawn(); assert.equal(asked().length, m); await d.tab('play'); await d.page.waitForFunction(() => true); d.f.push(); await d.drawn(); assert.equal(asked().length, m + 1, 'and catches up afterwards')
})

ui('who adjusts to whom: only opponents are counted, and it says so when only the help for the user adjusts', { scene: 'your-turn', tables: 1, config: { seats: 3, players: ['solver', 'calls', 'shoves'] } }, async (d) => {
  const known = (used, seats = ['BTN', 'SB', 'BB'].map((x, i) => player(i, x, {}, used.includes(i) ? { used: true, sure: 99.9 } : {}))) => ({ hands: 20, z: 1.5, least: 12, seats }), about = () => d.text('.known-box .hint'), look = async (config, used, seats) => { await d.scene('your-turn', { tables: 1, seats: 3, ...config }); d.f.tables[0].known = () => known(used, seats); d.f.tables[0].stats.hands++; d.f.push(); await d.says('.known-box .hint', /^20 finished hands count/); await d.drawn(); return (await rows(d)).map((r) => r.note) }
  let notes = await look({ players: ['solver', 'calls', 'shoves'] }, [1]); assert.match(await about(), /No solver that adjusts plays here\. Only the help for you and the look back on your decisions use this: they adjust to 1 of 2 opponents\. The setting/); assert.equal(notes[0], 'Nothing stands out so far. No solver plays here that could adjust to you.'); assert.match(notes[2], /^Nothing stands out so far\. The solver is 31% sure so far/); await d.clean('only the help adjusts')
  notes = await look({ players: ['solver', '5.41', 'shoves'] }, [0, 2]); assert.match(await about(), /same places\. It adjusts to 2 of 3 players\. The setting/); assert.match(notes[0], /The solver is more than 99% sure that this player plays differently/, 'a solver plays against the user and adjusts')
  notes = await look({ players: ['solver', '5.41', 'shoves'] }, [], [player(2, 'BB', { calls: trait(100, 33, 6, false, 17, 9) }, { sure: 99.9 })]); assert.deepEqual([...(await rows(d))[0].found[0].slice(0, 2).map(plain), notes[0]], ['Calls more often: 100 of 100 times, usual 33, from 17 decisions, at most 9 of one kind', 'seen too seldom', 'The solver is sure enough that this player plays differently, but it does not use any habit yet: each was seen too seldom, or the difference is too small.'])
  notes = await look({ solver: '5.40', players: ['solver', '5.41', 'shoves'] }, [2]); assert.match(await about(), /same places\. It adjusts to 1 of 2 opponents\. The setting/, 'an older solver helps, so only the one at the table adjusts'); assert.equal(notes[1], 'Nothing stands out so far. This is the solver itself, and nobody else here adjusts.')
  // the solver that plays against the user is out of the tournament: until the next one begins only the help adjusts
  d.f.patch = (s) => { const x = structuredClone(s); for (const t of x.tables) t.seats[1].out = true; return x }; notes = await look({ players: ['solver', '5.41', 'shoves'] }, [1, 2]); assert.match(await about(), /No solver that adjusts plays here\. Only the help for you .* they adjust to 2 of 2 opponents\./); assert.match(notes[0], /No solver plays here that could adjust to you\.$/); d.f.patch = null
})
test('whoever is out of the tournament adjusts to nobody, as long as somebody is left who does: the page and the app agree', () => {
  const c = { ...DEFAULTS, mode: 'tournament', seats: 4, players: ['solver', 'calls', 'solver', 'wild'] }, seats = (...out) => [0, 1, 2, 3].map((i) => ({ out: out.includes(i) })); assert.deepEqual([[], [1, 3], [0], [2, 1], [0, 2]].map((out) => O.adjusting(c, seats(...out))), [[0, 2], [0, 2], [2], [0], [0, 2]])
  for (const odd of [null, undefined, [], [null, 5]]) assert.deepEqual(O.adjusting(c, odd ?? undefined), [0, 2])
})

ui('nothing known yet, a game without adjusting, an answer that fails, late or damaged answers', { scene: 'playing', tables: 1, config: { players: MIXED }, allow: [FAILED_REQUEST, /^warning: Could not show /] }, async (d) => {
  const about = () => d.text('.known-box .hint'), hand = async () => { const t = d.f.tables[0], n = t.stats.hands; while (t.stats.hands === n) t.step(); d.f.push(); await d.drawn() }
  d.f.tables[0].known = () => ({ hands: 0, z: 1.5, least: 12, seats: [] }); await hand(); await d.says('.known-box .hint', 'Nothing yet. The solver looks at every finished hand.'); assert.equal((await rows(d)).length, 0)
  delete d.f.tables[0].known; await hand(); await d.says('.known-box .hint', /finished hands? counts?\./); assert.equal((await rows(d)).length, 8)
  // what cannot be read is told, the last answer stays, and the next hand asks again
  d.f.refuse[ASK] = 'Not now.'; await hand(); await d.says('.known-box .problem', 'This could not be read. The app tries again after the next hand.'); assert.equal((await rows(d)).length, 8); await d.clean('an answer that failed'); delete d.f.refuse[ASK]; await hand(); assert.equal(await d.page.locator('.known-box .problem').isVisible(), false)
  // a late answer never replaces a newer one
  const real = await about(); let first = true; await d.page.route('**/api/table/habits*', async (r) => { if (first) { first = false; await new Promise((ok) => setTimeout(ok, 700)); return r.fulfill({ json: { ok: true, hands: 999, z: 1, least: 1, seats: [] } }) } return r.continue() }); await hand(); await hand(); await d.page.waitForTimeout(900); assert.doesNotMatch(await about(), /999/); assert.notEqual(await about(), real); await d.page.unroute('**/api/table/habits*')
  // odd answers never break the page
  for (const odd of [null, [], 'x', { seats: 'x' }, { hands: 'x', seats: [null, 5, {}, { seat: 'x' }, { seat: 2 }, { seat: 3, traits: 'x', hands: null }, { seat: 4, traits: { plays: { did: 1, usual: null, z: 9, counts: true }, size: null } }] }, { hands: 5, z: 'x', least: 'x', seats: [{ seat: 99 }] }]) { await d.page.route('**/api/table/habits*', (r) => r.fulfill({ json: odd })); await hand(); await d.page.unroute('**/api/table/habits*') }
  await hand(); await d.says('.known-box .hint', /finished hands count\./); assert.equal((await rows(d)).length, 8)
  // nobody adjusts: the part is not there, and nothing is asked
  const n = () => d.f.requests.filter((r) => r.name === ASK).length; for (const config of [{ players: MIXED, adapt: 'off' }, { solver: '5.40' }]) { await d.scene('playing', { tables: 1, ...config }); const was = n(); assert.equal(await part(d).isVisible(), false); await hand(); assert.equal(n(), was) }
})

ui('the user is "You" there as well, and nobody needs a name of the settings', { scene: 'your-turn' }, async (d) => {
  d.f.tables[0].known = () => ({ hands: 40, z: 0.75, least: 5, seats: [player(0, 'BB', { folds: { did: 80, usual: 53, z: 4.4, counts: true } }), player(1, 'UTG')] }); d.f.tables[0].stats.hands++; d.f.push(); await d.says('.known-box .hint', /^40 finished hands count/); const [you, other] = await rows(d); assert.match(you.who, /^You \(/); assert.equal(plain(you.found[0][0]), 'Gives up more often against a bet: 80 of 100 times, usual 53'); assert.match(other.who, /^Seat 2 \(/); assert.equal(other.kind, ''); await d.clean('with the user at the table')
})
