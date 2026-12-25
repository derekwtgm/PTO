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
