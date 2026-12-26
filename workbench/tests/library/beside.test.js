'use strict'
// What stands beside a hand in a file: words, a review, and the kept decisions. Everything that the app writes comes back as it was, and nothing else gets in, whatever somebody has written into the file.
// That every review of study.js comes back is seen in study-helpers.js, with all the reviews of those tests.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { LIBRARY, plain } = require('./helpers.js'), { play } = require('../core/hands.js'), { visible, reviewOf, decisionsOf } = require(path.join(LIBRARY, 'beside.js'))

/** Values that a file can have anywhere. {"toString":1} cannot be turned into a number or a text: whatever tries that makes an error. */
const ODD = { toString: 1 }, STRANGE = [null, true, -1, 0.5, 1e20, Infinity, '', 'x', [], {}, ODD, [ODD], { valueOf: 1 }, { length: 169 }, { a: ODD }]
/** The way to every value inside of x; of a long list only the first two and the last one. */
const places = (x, at = []) => Object.keys(x).filter((k, i, all) => all.length < 40 || i < 2 || i === all.length - 1).flatMap((k) => [[...at, k], ...(x[k] !== null && typeof x[k] === 'object' ? places(x[k], [...at, k]) : [])])
/** A copy with another value at this place; without a value the place is empty. */
function changed(x, at, ...value) { const out = structuredClone(x), last = at.at(-1), home = at.slice(0, -1).reduce((o, k) => o[k], out); if (value.length) home[last] = value[0]; else delete home[last]; return out }

/** Everything a review can have. The hand: two players, four actions. */
const ACTIONS = [{ seat: 3 }, { seat: 0 }, { seat: 3 }, { seat: 0 }], total = (word) => ({ judged: 1, score: 40.5, loss: 1.25, count: { best: 0, fine: 0, small: 0, mistake: 0, big: 0, [word]: 1 } })
const REVIEW = {
  version: '5.41', build: '0123456789abcdef', at: 1798275129032, seat: 'all', against: { 0: 'QQ+, AKs:0.5', 1: 'wild', 2: null }, unit: 'prize', judged: 1, score: 40.5, loss: 1.25, count: { best: 0, fine: 0, small: 0, mistake: 1, big: 0 }, unclear: 1, worst: { step: 0, word: 'mistake', loss: 1.25 },
  streets: { preflop: total('mistake'), river: total('best') }, seats: { 3: total('mistake') }, notes: ['The rake of this game is not known and was left out.'],
  decisions: [
    { step: 0, seat: 3, position: 'UTG+1', street: 'preflop', cards: [48, 11], pot: 150, toCall: 100, type: 'raise', amount: 300, ev: -0.5, word: 'mistake', sure: 'likely', loss: 0.75, noise: 0.38, lossBB: 1.25, capped: true, lossPot: 0.8, score: 40.5, share: 17.4, words: 'Mistake: folding is worth about 0.75 % of the prizes more.', best: { type: 'fold', amount: 0, ev: 0.25 }, main: { type: 'call', amount: 0 },
      assumed: [{ seat: 0, position: 'BTN/SB', percent: 12.5, likely: ['AA', 'AKs', 'T9o'], cells: Array.from({ length: 169 }, (_, i) => i % 101) }, { seat: 2, position: 'BB', percent: 100 }], version: '5.41', build: '0123456789abcdef', mode: '5.41', method: 'played', samples: 16384, gap: 0, learned: true, unknown: 0.1164, ms: 3254.8, bb: 100, evUnit: 'prize', risk: 1.2, adapted: [0, 2],
      choices: [{ type: 'fold', amount: 0, ev: 0.25, se: 0, noise: 0, share: 82.6, learned: 90, best: true, main: true, chosen: false }, { type: 'raise', amount: 300, ev: -0.5, se: 0.2, noise: 0.38, share: null, learned: null, also: true, rare: true, chosen: true }], notes: ['What the others can hold here comes from solver 5.41.'] },
    { step: 3, seat: 0, position: null, street: null, type: 'check', amount: 0, word: null, words: 'The solver found no result for this situation.' },
  ],
}
const review = (x) => reviewOf(x, ACTIONS)

test('words without what nobody can see', () => {
  for (const [x, clean] of [['a\u0000b', 'ab'], ['\u202eabc\u202c', 'abc'], ['a\u200b\u00ad\ufeffb', 'ab'], ['1\r\n2\r3\u20284\u20295\v6\f7\x858', '1\n2\n3\n4\n5\n6\n7\n8'], ['a\tb', 'a\tb'], ['\x1b[31mred\x07\x9f', '[31mred'], ['x\u{e0041}\u{e0042}', 'x'], ['\ufff9a\u2066b\u2069', 'ab']]) assert.equal(visible(x), clean, JSON.stringify(x))
  for (const x of ['', 'Zoë', '♥ 10 € "=1+1"', 'a  b\n\n c ', '\u{1f469}\u200d\u{1f4bb}', '\u0645\u06cc\u200c\u062e\u0648\u0627\u0647\u0645', '中文', '\ud800']) assert.equal(visible(x), x, JSON.stringify(x))
})

test('a review that the app has written comes back as it was, and it is a new one', () => {
  const back = review(REVIEW); assert.deepEqual(back, REVIEW); for (const at of places(REVIEW)) { const get = (x) => at.reduce((o, k) => o[k], x); if (get(REVIEW) !== null && typeof get(REVIEW) === 'object') assert.notEqual(get(back), get(REVIEW), at.join('.')) }
  for (const x of [{ ...REVIEW, seat: 3, against: null, worst: null }, { decisions: [] }, { decisions: [{ step: 0, seat: 3, word: 'best', loss: 0 }] }, { ...REVIEW, score: null, decisions: REVIEW.decisions.map((d) => ({ ...d, score: null, share: null, sure: null })) }]) assert.deepEqual(review(x), x)
  // fields that nobody knows are left behind, wherever they stand
  const more = (x) => Array.isArray(x) ? x.map(more) : x !== null && typeof x === 'object' ? Object.fromEntries([...Object.entries(x).map(([k, y]) => [k, more(y)]), ...('decisions' in x || 'step' in x || 'type' in x || 'percent' in x || 'judged' in x ? [['extra', ODD], ['constructor', ODD]] : [])]) : x
  assert.deepEqual(review(more(REVIEW)), REVIEW); assert.deepEqual(review(JSON.parse(JSON.stringify(REVIEW).replace('{', '{"__proto__":{"x":1},'))), REVIEW)
  // long words are cut, and what nobody can see is taken out of them
  const long = review({ ...REVIEW, notes: ['x'.repeat(1e6)], decisions: [{ ...REVIEW.decisions[1], words: '\u202eNo \u0000result.' }], worst: null }); assert.equal(long.notes[0].length, 2000); assert.equal(long.decisions[0].words, 'No result.')
})

test('whatever stands in a review instead of the right thing: there is no review, or only what can be shown', () => {
  let none = 0, some = 0
  for (const at of places(REVIEW)) for (const value of [[], ...STRANGE.map((x) => [x])]) {
    const x = changed(REVIEW, at, ...value), got = review(x), what = at.join('.') + ' = ' + JSON.stringify(value)
    if (got === null) { none++; continue }
    some++; assert.doesNotMatch(JSON.stringify(got), /toString|valueOf|length|"a":/, what)
    for (const p of places(got)) { const y = p.reduce((o, k) => o[k], got); assert.ok(typeof y !== 'number' || (Number.isFinite(y) && Math.abs(y) <= 1e13), what); if (['cells', 'likely', 'choices', 'assumed', 'decisions', 'notes', 'adapted'].includes(p.at(-1))) assert.ok(Array.isArray(y), what) }
  }
  assert.ok(none > 1200 && some > 200, none + ' without, ' + some + ' with')
  for (const x of [undefined, null, 5, 'x', [], {}, { decisions: null }, { decisions: {} }, { decisions: 'x' }, Object.assign([], REVIEW)]) assert.equal(review(x), null, JSON.stringify(x))
  // the two that broke the page
  for (const [at, value] of [[['decisions', 0, 'assumed', 0, 'cells'], ODD], [['decisions', 0, 'assumed', 0, 'cells', 5], ODD], [['decisions', 0, 'choices', 1, 'amount'], ODD]]) assert.equal(review(changed(REVIEW, at, value)), null, at.join('.'))
  for (const cells of [Array(168).fill(1), Array(170).fill(1), Array(169).fill(101), Array(169).fill(-1), Array(169).fill('1')]) assert.equal(review(changed(REVIEW, ['decisions', 0, 'assumed', 0, 'cells'], cells)), null)
})

test('a judgement belongs to one decision of this hand and this player, and nothing is judged twice', () => {
  const [a, b] = REVIEW.decisions, of = (decisions, more = {}) => review({ ...REVIEW, worst: null, decisions, ...more })
  assert.deepEqual(of([a, b]).decisions, [a, b]); for (const list of [[a, a], [{ ...a, seat: 0 }], [{ ...a, step: 4 }], [{ ...a, step: -1 }], [{ ...a, step: 0.5 }]]) assert.equal(of(list), null, JSON.stringify(list.map((d) => [d.step, d.seat])))
  assert.equal(of([b], { worst: { step: 0, word: 'big', loss: 1 } }), null, 'the largest mistake is one of these decisions'); assert.equal(of(Array.from({ length: 2001 }, (_, step) => ({ ...b, step }))), null)
})

test('decisions of the simulator come back as they were: of every solver, of practice opponents, of the user, and from the files of earlier versions', () => {
  const all = [], KINDS = [{ solver: '5.41' }, { solver: '5.40', mode: 'tournament', payouts: 'top3' }, { solver: '5.39' }, { you: true, mode: 'cash', rake: 5 }, { you: true, mode: 'tournament', payouts: 'top2' }, { seats: 4, players: ['wild', 'solver', '5.39', 'calls'] }]
  for (const [i, config] of KINDS.entries()) play({ config, seed: i + 1, hands: 12 }, (hand, decisions) => all.push(plain(decisions)))
  for (const folder of ['../core/fixtures/6.13/history', '../shell/fixtures']) for (const name of fs.readdirSync(path.join(__dirname, folder)).filter((x) => x.endsWith('.jsonl'))) all.push(fs.readFileSync(path.join(__dirname, folder, name), 'utf8').split('\n').filter((x) => x.startsWith('{"kind":"decision"')).flatMap((x) => { try { return [JSON.parse(x)] } catch { return [] } }))
  const list = all.flat().map(({ kind, source, session, table, hand, ...d }) => d), met = new Set(list.flatMap((d) => [d.mode, d.by, d.style, d.utility, d.method, ...Object.keys(d)])); assert.ok(list.length > 500, String(list.length)); for (const x of ['5.41', '5.40', '5.39', 'you', 'solver', 'wild', 'calls', 'ICM', 'chips', 'played', 'solved', 'risk', 'adapted', 'noise', 'best', 'canCheck', 'waitMs']) assert.ok(met.has(x), x + ' is among them')
  for (let i = 0; i < list.length; i += 400) assert.deepEqual(decisionsOf(list.slice(i, i + 400)), list.slice(i, i + 400)); const you = { ...list.find((d) => d.by === 'you' && d.best), dear: true, counts: 12.5, tries: 2, lastMs: 310.5, less: 1 }; assert.deepEqual(decisionsOf([you]), [you])
  // and whatever else stands there: none of them, or only what can be shown
  let none = 0, some = 0; for (const d of [you, list.find((x) => x.method === 'played'), list.find((x) => x.style)]) for (const at of places([d])) for (const value of [[], ...STRANGE.map((x) => [x])]) { const got = decisionsOf(changed([d], at, ...value)); if (got.length) { some++; assert.doesNotMatch(JSON.stringify(got), /toString|valueOf|length|"a":/, at.join('.') + ' = ' + JSON.stringify(value)) } else none++ }
  assert.ok(none > 800 && some > 100, none + ' without, ' + some + ' with'); assert.deepEqual(decisionsOf([you, { ...you, choices: [{ type: 'raise', amount: ODD }] }]), [], 'one that does not fit: none of them')
  for (const x of [undefined, null, 5, 'x', {}, [5], [{ seat: 0 }], Array(501).fill(you)]) assert.deepEqual(decisionsOf(x), [])
})
