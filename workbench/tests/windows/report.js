#!/usr/bin/env node
'use strict'
// Results of a computer of GitHub for people who cannot download its artifacts, because that needs a sign-in: the files, packed into
// lines of text that read.js puts together again. There are two places for such lines:
//   notices   (annotations of the check run) can be read by anybody. Measured on 25 December 2026: only the first 10 of each step are
//             kept, and each is cut off after 4,096 characters without a sign. For one job probably 50 are kept (not measured).
//   the log   of the job has room for everything, but it can be read only when the job has ended. A line of 200,000 characters kept the
//             computer busy for 38 seconds, one of 4,000 for 0.05, so the lines are short.
//   node tests/windows/report.js notices main|texts <folder with results>        one step of the workflow for each set
//   node tests/windows/report.js log <folder with results>
// A line:  emw1 <set> <number>/<how many> <sum of the packing> <sum of this piece> <base64>.  The packing is brotli over {"files": {name:
// text, or {"base64": ...} when it is no text}}; the file "left out.json" in it says what had no room.
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib'), { createHash } = require('node:crypto')

const NOTICE = { lines: 10, length: 3900 }, LOG = { lines: 3000, length: 1400 }, HEAD = 60, OVER = 'left out.json'
const LINE = /\bemw1 ([a-z0-9-]{1,20}) (\d+)\/(\d+) ([0-9a-f]{10}) ([0-9a-f]{8}) ([A-Za-z0-9+/=]*)/g

const sumOf = (data) => createHash('sha256').update(data).digest('hex').slice(0, 10), pieceSum = (text) => zlib.crc32(text).toString(16).padStart(8, '0')
const readable = (data) => { const text = data.toString('utf8'); return Buffer.from(text).equals(data) ? text : null }
const press = (files, quality) => zlib.brotliCompressSync(JSON.stringify({ files: Object.fromEntries(files.map((f) => [f.name, readable(f.data) ?? { base64: f.data.toString('base64') }])) }),
  { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: quality, [zlib.constants.BROTLI_PARAM_LGWIN]: 24, [zlib.constants.BROTLI_PARAM_MODE]: zlib.constants.BROTLI_MODE_TEXT } })

/** The last part of a text that is too long: how a test ended says more than how it began. */
function ending(file, bytes) {
  if (readable(file.data) === null) return null
  const from = file.data.indexOf(10, file.data.length - bytes) + 1
  return { name: file.name, data: Buffer.concat([Buffer.from('[the first ' + from + ' bytes are left out]\n'), file.data.subarray(from)]) }
}

/** files: [{ name, data }], the most important ones first. As many as fit into the lines; of a text that is too long the last part. */
function lines(set, files, { lines: most, length }, quality = 11) {
  const room = length - HEAD, cost = (f) => press([f], quality).length, sizes = files.map(cost)
  // What the files need together is a little more or less than the sum, so the limit goes down until everything fits.
  for (let limit = Math.floor(most * room / 4) * 3 - 200; ; limit = Math.floor(limit * 0.9)) {
    const kept = [], left = []; let used = 0
    for (const [i, f] of files.entries()) {
      let one = f, size = sizes[i]
      for (let bytes = f.data.length >> 1; one && used + size > limit && bytes > 2000; bytes >>= 1) { one = ending(f, bytes); if (one) size = cost(one) }
      if (!one || used + size > limit) { left.push({ name: f.name, bytes: f.data.length }); continue }
      if (one !== f) left.push({ name: f.name, bytes: f.data.length, kept: one.data.length })
      kept.push(one); used += size
    }
    const list = left.length ? [{ name: OVER, data: Buffer.from(JSON.stringify(left.length > 200 ? [...left.slice(0, 200), { name: 'and ' + (left.length - 200) + ' more' }] : left)) }] : []
    const data = press([...kept, ...list], quality), text = data.toString('base64'), n = Math.ceil(text.length / room); if (n > most && limit > 0) continue
    return Array.from({ length: n }, (_, i) => { const piece = text.slice(i * room, (i + 1) * room); return ['emw1', set, (i + 1) + '/' + n, sumOf(data), pieceSum(piece), piece].join(' ') })
  }
}

/** Reads such lines out of any texts, in any order, also twice: [{ set, files: Map(name, Buffer), problem }]. A set with a hole or a damaged piece has a problem and no files. */
function together(texts) {
  const sets = new Map()
  for (const text of texts) for (const [, set, i, n, sum, check, piece] of text.matchAll(LINE)) {
    const key = set + ' ' + sum + ' ' + n, s = sets.get(key) || { set, sum, n: Number(n), pieces: new Map(), damaged: new Set() }; sets.set(key, s)
    if (pieceSum(piece) === check) s.pieces.set(Number(i), piece); else s.damaged.add(Number(i))
  }
  return [...sets.values()].map(({ set, sum, n, pieces, damaged }) => {
    const missing = Array.from({ length: n }, (_, i) => i + 1).filter((i) => !pieces.has(i)), files = new Map()
    if (missing.length) return { set, files, problem: missing.map((i) => 'piece ' + i + ' of ' + n + (damaged.has(i) ? ' is damaged' : ' is missing')).join(', ') }
    const data = Buffer.from(Array.from({ length: n }, (_, i) => pieces.get(i + 1)).join(''), 'base64'); if (sumOf(data) !== sum) return { set, files, problem: 'the pieces do not belong together' }
    for (const [name, x] of Object.entries(JSON.parse(zlib.brotliDecompressSync(data)).files)) files.set(name, typeof x === 'string' ? Buffer.from(x) : Buffer.from(x.base64, 'base64'))
    return { set, files, problem: null }
  })
}

/** Every file below a folder: [{ name, data }]. */
const all = (folder) => fs.readdirSync(folder, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.join(e.parentPath, e.name)).map((f) => ({ name: path.relative(folder, f).split(path.sep).join('/'), data: fs.readFileSync(f) }))
const FIRST = ['result.json', 'machine.json']
/** What is in which set, the most important files first: the verdict, then the small files, then the large ones. */
function choose(set, files, part = '') {
  const rank = (f) => { const at = FIRST.indexOf(f.name); return at >= 0 ? at : f.name.startsWith(part + '.') ? 2 : 3 }, order = (list) => list.sort((a, b) => rank(a) - rank(b) || a.data.length - b.data.length || (a.name < b.name ? -1 : 1))
  if (set === 'main') return order(files.filter((f) => /\.json$/.test(f.name)))
  if (set === 'texts') return order(files.filter((f) => /\.(txt|log|jsonl)$/.test(f.name)))
  return order(files)
}

module.exports = { lines, together, choose, all, NOTICE, LOG, OVER }

if (require.main === module) {
  const [how, ...rest] = process.argv.slice(2), set = how === 'log' ? 'all' : rest.shift(), folder = rest[0]
  if (!folder || !['log', 'notices'].includes(how)) { console.error('node tests/windows/report.js notices main|texts <folder>, or log <folder>'); process.exit(2) }
  const files = fs.existsSync(folder) ? all(folder) : []
  if (!files.length) { console.log('::notice title=results::there are no files with results'); process.exit(0) }
  let part = ''; try { part = JSON.parse(files.find((f) => f.name === 'result.json').data).part } catch { /* the test did not get that far */ }
  // On four processors of a common computer the best quality takes about a second for each megabyte; the log has megabytes.
  const out = lines(set, choose(set, files, part), how === 'log' ? LOG : NOTICE, how === 'log' ? 9 : 11)
  for (const [i, line] of out.entries()) console.log(how === 'log' ? line : '::notice title=results ' + set + ' ' + (i + 1) + ' of ' + out.length + '::' + line)
}
