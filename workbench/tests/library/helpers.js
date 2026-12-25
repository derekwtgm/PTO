'use strict'
// Shared by the tests of the study library. Everything is written below EMW_TEST_DIR (default: the system's temporary folder).
const fs = require('node:fs'), os = require('node:os'), path = require('node:path')

const LIBRARY = path.resolve(__dirname, '../../app/service/library'), BASE = path.join(process.env.EMW_TEST_DIR || path.join(os.tmpdir(), 'emw-tests'), 'library-' + process.pid)
process.on('exit', () => fs.rmSync(BASE, { recursive: true, force: true }))
let folders = 0
/** A new empty folder. */
function folder(name = 'x') { const dir = path.join(BASE, ++folders + '-' + name); fs.mkdirSync(dir, { recursive: true }); return dir }
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
async function until(what, check, ms = 5000, every = 5) {
  for (const end = performance.now() + ms; ; await wait(every)) { const x = await check(); if (x) return x; if (performance.now() > end) throw new Error('Did not happen within ' + ms + ' ms: ' + what) }
}
/** Random numbers from a seed, so that a failure can be repeated: next() is 0 up to 1, below(n) a whole number, of(list) one of a list. */
class Luck {
  constructor(seed) { this.x = seed >>> 0 || 1 }
  next() { this.x ^= this.x << 13; this.x >>>= 0; this.x ^= this.x >>> 17; this.x ^= this.x << 5; this.x >>>= 0; return this.x / 2 ** 32 }
  below(n) { return Math.floor(this.next() * n) }
  of(list) { return list[this.below(list.length)] }
}
/** While work() runs, a function of an object is another one. */
async function instead(object, name, other, work) { const real = object[name]; object[name] = other(real.bind(object)); try { return await work() } finally { object[name] = real } }
const refused = (code, syscall = 'write') => Object.assign(new Error(code), { code, syscall })
const plain = (x) => JSON.parse(JSON.stringify(x))
/** A sentence for the user: whole, and without anything a person cannot read. */
const SENTENCE = /^[A-Z"][^{}<>]*[.?]$/

module.exports = { LIBRARY, folder, wait, until, Luck, instead, refused, plain, SENTENCE }

// ---- hands written by hand

const { positionsOf } = require('../../app/service/library/walk.js')
const RANKS = '23456789TJQKA', SUITS = 'cdhs', TYPES = { f: 'fold', x: 'check', c: 'call', b: 'raise', r: 'raise' }
/** "AhKd" -> [50, 45] */
const cards = (text) => (text.match(/../g) || []).map((x) => RANKS.indexOf(x[0]) * 4 + SUITS.indexOf(x[1]))
/**
 * A hand in short form, ready for complete() of walk.js: { seats, hero (a position), cards: { BB: '7c2d' }, stacks: { BB: 600 } (else 10,000), play, … }.
 * play: "UTG f, HJ r250, BB c | 7h6c2h | BB x, HJ b200, BB f": f folds, x checks, c calls, b and r bet or raise to so much; between two lines the shared cards.
 */
function hand({ seats = 6, dealer = 0, hero = null, cards: own = {}, stacks = {}, play, sb = 50, bb = 100, ante = 0, anteType = ante ? 'each' : 'none', straddle = 0, wins = null, ...more }) {
  const names = positionsOf(Array.from({ length: seats }, (_, i) => i), dealer), seat = Object.fromEntries([...names].map(([s, name]) => [name, s])), at = (name) => { if (!(name in seat)) throw new Error('No position ' + name); return seat[name] }
  const parts = play.split('|').map((x) => x.trim()), actions = parts.filter((_, i) => i % 2 === 0).flatMap((x) => x.split(',').map((y) => y.trim()).filter(Boolean)).map((x) => { const [name, what] = x.split(' '); return { seat: at(name), type: TYPES[what[0]], amount: Number(what.slice(1)) || 0 } })
  const h = { sb, bb, ante, anteType, straddle, dealer, you: null, hero: hero && at(hero), board: parts.filter((_, i) => i % 2).flatMap(cards), actions, players: [...names].map(([s, name]) => ({ seat: s, before: stacks[name] ?? 10000, cards: own[name] ? cards(own[name]) : null })), ...more }
  if (wins) { const paid = new Map(h.players.map((p) => [p.seat, 0])); h.winners = [{ seat: at(wins), amount: 0 }]; const { walk } = require('../../app/service/library/walk.js'), { ledger } = walk(h); h.winners[0].amount = ledger.pots().pots.reduce((a, p) => a + p.amount, 0); paid.clear() }
  return h
}
Object.assign(module.exports, { cards, hand })
