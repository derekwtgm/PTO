'use strict'
// Complete hands in which messages get lost, come twice, come late, are old ones or are changed at random. Whatever
// happens: every action that is sent is allowed at the real table, there is one per turn, and the end is an orderly one. And what
// solver 5.41 or 5.40 hears about a hand is what has really happened, as long as the pictures that do arrive are right.
require('./luck.js')
const { test } = require('node:test'), assert = require('node:assert/strict')
const { RNG } = require('../../app/engine/engine.js')
const { MockOpenPoker } = require('./mock-openpoker.js')
const { KEY, rig, told } = require('./helpers.js')

const NOT_CONFIRMED = /last action was not confirmed, check it on the platform before connecting again/

/** Changes one value somewhere in a message. Returns what was changed, or null. */
function spoil(rng, message) {
  const all = []
  const walk = (x, at) => { for (const k of Object.keys(x)) { all.push([x, k, [...at, k].join('.')]); if (x[k] && typeof x[k] === 'object') walk(x[k], [...at, k]) } }
  walk(message, [])
  const [owner, key, name] = all[Math.floor(rng.next() * all.length)], old = owner[key], roll = rng.next()
  // Two facts only the platform can check: the smallest raise and its own token for the turn.
  if (/\.min$/.test(name) || name === 'turn_token' || name === 'type') return null
  if (roll < 0.15) delete owner[key]
  else if (roll < 0.25) owner[key] = null
  else if (typeof old === 'number') owner[key] = roll < 0.5 ? old + 1 : roll < 0.75 ? Math.max(0, old - 1) : roll < 0.9 ? old * 2 : Math.floor(rng.next() * 3000)
  else if (typeof old === 'boolean') owner[key] = !old
  else if (typeof old === 'string') owner[key] = /^[2-9TJQKA][cdhs]$/.test(old) ? '23456789TJQKA'[Math.floor(rng.next() * 13)] + 'cdhs'[Math.floor(rng.next() * 4)] : roll < 0.6 ? old + 'x' : ['preflop', 'flop', 'turn', 'river', 'fold', 'call', 'check', 'raise'][Math.floor(rng.next() * 8)]
  else if (Array.isArray(old)) owner[key] = roll < 0.6 ? old.slice(1) : roll < 0.8 ? [...old, ...old.slice(0, 1)] : []
  else owner[key] = {}
  return JSON.stringify(old) === JSON.stringify(owner[key]) ? null : name
}

test('300 connections with random damage: only allowed actions, one per turn, always an orderly end', async () => {
  const ends = { refused: 0, stalled: 0, through: 0 }, did = {}, texts = new Set()
  let actions = 0, hands = 0, stories = 0, without = 0
  for (let seed = 1; seed <= 300; seed++) {
    const rng = new RNG(Math.imul(seed, 1597334677)), damage = [], late = [], old = [], often = seed % 3 ? 0.05 : 0.01
    for (let i = 0; i < 20; i++) rng.next()
    let moving = 0, done = false, count = 0, asked = null
    const wrong = [], listen = (q) => {
      // A platform that does not show who has folded can lose exactly the picture from which we would have known it.
      if (q.version === '5.39') without++; else if (!damage.some((x) => x.startsWith('changed')) && !asked.hand.foldedBare && !asked.hand.foldedLeave) { stories++; if (JSON.stringify(told(q)) !== JSON.stringify(told(asked.truth.story))) wrong.push(asked.hand.id) }
      return {}
    }
    const post = (f) => { moving++; setImmediate(() => { moving--; f() }) }
    const r = rig({ behave: listen, onSend: (text) => post(() => mock.receive(text)) })
    const note = (what) => { damage.push(what); did[what.split(' ')[0]] = (did[what.split(' ')[0]] || 0) + 1 }
    const mock = new MockOpenPoker({ seed: seed + 5000, hands: 12, send: (text) => post(() => r.socket.say(text)), onDone: () => { done = true }, onTurn: (x) => { asked = x }, tamper: (m) => {
      const out = [m], back = late.splice(0), roll = rng.next(), copy = JSON.parse(JSON.stringify(m))
      count++; old.push(copy)
      if (count > 2 && roll < often) {
        const how = Math.floor(rng.next() * 5)
        if (how === 0) { note('lost ' + m.type); out.pop() }
        if (how === 1) { note('twice ' + m.type); out.push(m) }
        if (how === 2) { note('late ' + m.type); late.push(out.pop()) }
        if (how === 3) { const x = old[Math.floor(rng.next() * old.length)]; note('old ' + x.type); out.push(x) }
        if (how === 4) { const where = spoil(rng, copy); if (where) { note('changed ' + m.type + ' ' + where); out[0] = copy } }
      }
      return [...out, ...back]
    } })
    const going = r.p.connect(KEY)
    mock.open()
    assert.equal((await going).ok, true)
    let quiet = 0
    while (r.p.playing && !done && quiet < 8) { await new Promise((x) => setImmediate(x)); quiet = moving || r.solver.open.size ? 0 : quiet + 1 }
    for (let i = 0; i < 8; i++) await new Promise((x) => setImmediate(x))
    const where = 'connection ' + seed + ' (' + damage.join(', ') + '): ' + r.p.view().text
    assert.deepEqual(mock.problems, [], where); assert.deepEqual(wrong, [], 'hands that were told wrongly: ' + where)
    if (r.p.playing) { ends[done ? 'through' : 'stalled']++; const open = r.p.view().decisions > r.p.view().confirmed; r.p.disconnect(); assert.equal(NOT_CONFIRMED.test(r.p.view().text), open, where) } else {
      ends.refused++; assert.ok(damage.length, 'refused without any damage: ' + where)
      assert.equal(r.p.view().status, 'error', where); assert.match(r.p.view().text, /\. (Nothing more was sent and the connection was closed\. Look at your seat on the Open Poker website before you connect again|The last action was not confirmed, check it on the platform before connecting again)\.$/, where)
      texts.add(r.p.view().text.replace(/\d+/g, '#').split('. ')[0])
    }
    assert.doesNotMatch(r.p.view().text, /unexpected|undefined|null|NaN|\[object|usable answer|too slow/, where)      // the solver itself always answers here
    const sent = r.socket.sent.length; r.socket.say({ type: 'connected' }); assert.equal(r.socket.sent.length, sent); assert.equal(r.solver.open.size, 0, where); assert.equal(r.socket.closed, 1, where)
    actions += mock.actions; hands += mock.hands
  }
  assert.ok(ends.refused > 100 && ends.through > 20 && actions > 1500 && stories > 1000 && without > 50, JSON.stringify({ ends, did, actions, hands, stories, without }))
  if (process.env.EMW_TELL) console.log(JSON.stringify({ ends, did, actions, hands, stories, without }), '\n' + [...texts].sort().join('\n'))
})
