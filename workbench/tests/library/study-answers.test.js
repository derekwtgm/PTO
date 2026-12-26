'use strict'
// Answers of solver 5.41 are not believed blindly: what does not belong to the question, or cannot be, is refused before anybody sees it.
const test = require('node:test'), assert = require('node:assert/strict')
const spot = require('../../app/service/library/spot.js'), { invented, Refusal } = require('./study-helpers.js')

/** The small blind bets into the button on the turn, who has 94.5 big blinds left. */
const SPOT = { kind: 'tournament', sb: 50, bb: 100, dealer: 0, stacks: [10000, 10000, 10000], cards: 'AhKd', board: '7c8h9sTd', actions: [{ type: 'raise', amount: 250 }, { type: 'call' }, { type: 'fold' }, { type: 'check' }, { type: 'raise', amount: 300 }, { type: 'call' }, { type: 'raise', amount: 600 }] }
const refuses = (q, reply, code, name) => assert.throws(() => q.read(reply, 'told'), (e) => { assert.ok(e instanceof Refusal, name + ': ' + e.stack); assert.equal(e.code, code, name + ': ' + e.message); return true }, name)

test('one decision: every part of the answer is checked against the question', () => {
  const q = spot.question(SPOT, { id: 9, roll: 400, seed: 5, also: [1, 1500] }), good = () => invented(q, { value: (c) => c.type === 'raise' ? 50 : 0 }), a = q.read(good(), 'told'); assert.equal(a.choices.length, 6); assert.equal(a.choices.find((c) => c.amount === 1500).also, true); assert.equal(a.unit, 'bb'); assert.deepEqual(a.assumed, [{ seat: 1, permille: 400 }])
  const change = (f) => { const r = good(); f(r, r.choices); return r }, raise = (c) => c.find((x) => x.type === 'raise')
  for (const [name, code, f] of [
    ['another build', 'wrong-solver', (r) => { r.build = 'other' }], ['another version', 'wrong-solver', (r) => { r.mode = '5.40' }], ['another number', 'wrong-solver', (r) => { r.id = 10 }], ['another throw of the dice', 'wrong-solver', (r) => { r.roll = 401 }], ['prizes instead of chips', 'bad-reply', (r) => { r.utility = 'ICM' }],
    ['no error', 'bad-reply', (r) => { delete r.se }], ['a time below zero', 'bad-reply', (r) => { r.ms = -1 }], ['an unknown way', 'bad-reply', (r) => { r.method = 'guessed' }], ['no choices', 'bad-reply', (r) => { r.choices = [] }], ['a choice without a value', 'bad-reply', (r, c) => { c[1].value = null }], ['a share that is no number', 'bad-reply', (r, c) => { c[1].share = 0.5 }],
    ['shares that are not all', 'bad-reply', (r, c) => { c[0].share += 1 }], ['a choice twice', 'bad-reply', (r, c) => { c.push({ ...c[0], share: 0 }) }], ['an asked size with a share', 'bad-reply', (r, c) => { raise(c.filter((x) => x.also)).share = 1000; raise(c).share = 0 }], ['a raise that is too small', 'illegal', (r, c) => { raise(c).amount = 700 }], ['a raise above the chips', 'illegal', (r, c) => { c.at(-1).amount = 20000 }],
    ['to check where a bet lies', 'illegal', (r, c) => { c[1].type = 'check' }], ['another action than the one that was drawn', 'bad-reply', (r) => { r.type = 'fold'; r.amount = 0 }], ['the asked size is missing', 'bad-reply', (r, c) => { r.choices = c.filter((x) => x.amount !== 1500) }], ['hands of too few players', 'bad-reply', (r) => { r.assumed.pop() }], ['hands of a player who has folded', 'bad-reply', (r) => { r.assumed[2] = 100 }],
    ['no hands of the opponent', 'bad-reply', (r) => { r.assumed[1] = -1 }], ['adjusted to nobody', 'bad-reply', (r) => { r.adapted = [9] }], ['a call that is called a rare raise', 'bad-reply', (r, c) => { Object.assign(c.find((x) => x.type === 'call'), { rare: true }) }], ['an own raise that is called rare', 'bad-reply', (r, c) => { raise(c).rare = true }], ['a remark that is no yes', 'bad-reply', (r, c) => { c.find((x) => x.also).rare = 1 }],
  ]) refuses(q, change(f), code, name)
  for (const reply of [null, [], 'x', 5]) refuses(q, reply, 'bad-reply', String(reply))
  // the noise is used when it is there and a number, and a known way of playing leaves the hands of that player open
  assert.equal(q.read(change((r, c) => { c[0].noise = 2.5; c[1].noise = 'x' }), 'told').choices[0].noise, 2.5); assert.equal(q.read(change((r, c) => { c[1].noise = 'x' }), 'told').choices[1].noise, undefined)
  const styled = spot.question({ ...SPOT, styles: { 1: 'wild' } }, { id: 9, roll: 400 }), r = invented(styled); r.assumed[1] = -1; assert.deepEqual(styled.read(r, 'told').assumed, [])
})

test('with prizes the answer must say what a lost chip costs', () => {
  const q = spot.question({ ...SPOT, prizes: [65, 35] }, { id: 3 }), a = q.read(invented(q), 'told'); assert.equal(a.unit, 'prize'); assert.equal(a.risk, 1.2); const r = invented(q); delete r.risk; refuses(q, r, 'bad-reply', 'no risk'); refuses(q, { ...invented(q), utility: 'chips' }, 'bad-reply', 'chips')
})

test('all hands: tables of the right size, and only of players who are in the hand', () => {
  const q = spot.question(SPOT, { id: 4, want: ['node', 'solved'] }), good = () => invented(q), a = q.read(good(), 'told'); assert.equal(a.shares[0].length, 1326); assert.deepEqual(Object.keys(a.ranges), ['0', '1']); assert.equal(a.values, null)
  const change = (f) => { const r = good(); f(r); return r }
  for (const [name, code, f] of [
    ['another build', 'wrong-solver', (r) => { r.build = 'x' }], ['another number', 'wrong-solver', (r) => { r.id = 5 }], ['another player', 'wrong-solver', (r) => { r.actor = 1 }], ['another street', 'wrong-solver', (r) => { r.street = 3 }], ['another pot', 'wrong-solver', (r) => { r.pot += 1 }], ['no choices', 'bad-reply', (r) => { r.choices = null }], ['a raise that is not allowed', 'illegal', (r) => { r.choices.at(-1).amount = 99999 }],
    ['a row too few', 'bad-reply', (r) => { r.shares.pop() }], ['a hand too few', 'bad-reply', (r) => { r.shares[1].pop() }], ['a share above all', 'bad-reply', (r) => { r.shares[1][7] = 1001 }], ['values of another size', 'bad-reply', (r) => { r.values = [[1]] }], ['hands of somebody who has folded', 'bad-reply', (r) => { r.ranges[2] = r.ranges[1] }], ['no hands of one player', 'bad-reply', (r) => { delete r.ranges[1] }],
    ['an unknown way', 'bad-reply', (r) => { r.method = 'learned 5.40' }], ['solved before the river', 'bad-reply', (r) => { r.method = 'guessed' }],
  ]) refuses(q, change(f), code, name)
  assert.equal(q.read(change((r) => { r.method = 'solved'; r.gap = 0.01 }), 'told').gap, 0.01); const plain = spot.question(SPOT, { id: 4, want: 'node' }); refuses(plain, { ...invented(plain), method: 'solved' }, 'bad-reply', 'solved although nobody asked for it')
  const old = spot.question(SPOT, { id: 4, version: '5.40', want: 'node' }); assert.equal(old.read(invented(old), 'told').version, '5.40'); refuses(old, { ...invented(old), method: 'learned' }, 'bad-reply', 'the strategy of the other version'); assert.throws(() => spot.question(SPOT, { want: 'everything' }), TypeError)
})
