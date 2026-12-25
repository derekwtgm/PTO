#!/usr/bin/env node
// The learned strategies of the solver, packed for the Git repository. GitHub refuses files over 100 MiB and warns from 50 MiB on,
// so each strategy lies there as a folder with compressed parts and a list of them:
//   node tools/strategy.js pack   <file> <folder>      live541.dat -> strategy/live541: parts.json, live541.dat.br.00, live541.dat.br.01, ...
//   node tools/strategy.js unpack <folder> <file>      and back
// Every part and the whole file are checked by SHA-256. Only one part at a time stands in memory: a strategy can have hundreds of MB.
'use strict'
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib'), { createHash } = require('node:crypto')
const { Readable, Transform, Writable } = require('node:stream'), { pipeline } = require('node:stream/promises')

const FORMAT = 'emw-strategy', LIST = 'parts.json', PART = 45e6, CHUNK = 1 << 20
const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/, SUM = /^[0-9a-f]{64}$/, partName = (name, i) => name + '.br.' + String(i).padStart(2, '0')
const size = (n) => (n / 1e6).toFixed(1) + ' MB'

/** Lets everything through, counts it and adds it to a check sum. `most`: more than this is an error, so that a wrong part cannot fill the drive. */
function counter(most = Infinity) {
  const hash = createHash('sha256'), c = new Transform({ transform(data, _, done) { c.bytes += data.length; hash.update(data); done(c.bytes > most ? new Error('it holds more than its list says') : null, data) } })
  c.bytes = 0; c.sum = () => hash.digest('hex'); return c
}

/** Cuts what comes in into files of at most `most` bytes. */
function parts(folder, name, most) {
  const list = []; let file = null, hash = null, bytes = 0
  const close = () => { if (file === null) return; fs.closeSync(file); list.push({ file: partName(name, list.length), bytes, sha256: hash.digest('hex') }); file = null }
  const out = new Writable({ highWaterMark: CHUNK, write(data, _, done) {
    try {
      while (data.length) {
        if (file === null) { file = fs.openSync(path.join(folder, partName(name, list.length)), 'w'); hash = createHash('sha256'); bytes = 0 }
        const now = data.subarray(0, most - bytes); fs.writeSync(file, now); hash.update(now); bytes += now.length; data = data.subarray(now.length); if (bytes === most) close()
      }
      done()
    } catch (e) { done(e) }
  }, final(done) { close(); done() }, destroy(e, done) { if (file !== null) fs.closeSync(file); file = null; done(e) } })
  out.list = list; return out
}

/** The list of a packed strategy, checked: it comes from a repository and names the files that are read. */
function read(folder) {
  let list; const at = path.join(folder, LIST)
  try { list = JSON.parse(fs.readFileSync(at, 'utf8')) } catch (e) { throw new Error('There is no packed strategy in ' + folder + ' (' + LIST + ': ' + (e.code === 'ENOENT' ? 'missing' : e.message) + ')') }
  const whole = (n) => Number.isSafeInteger(n) && n > 0
  if (list.format !== FORMAT || list.version !== 1 || !NAME.test(list.name) || !whole(list.bytes) || !SUM.test(list.sha256) || !Array.isArray(list.parts) || !list.parts.length) throw new Error(at + ' is not a list that this program understands')
  list.parts.forEach((p, i) => { if (p.file !== partName(list.name, i) || !whole(p.bytes) || !SUM.test(p.sha256)) throw new Error(at + ': part ' + i + ' is not described correctly') })
  return list
}

/** All parts one after the other. A part (45 MB) is read as a whole and checked before anything of it is used. */
function * packed(folder, list) {
  for (const p of list.parts) {
    let data
    try { data = fs.readFileSync(path.join(folder, p.file)) } catch (e) { throw e.code === 'ENOENT' ? new Error('The part ' + p.file + ' is missing') : e }
    if (data.length !== p.bytes || createHash('sha256').update(data).digest('hex') !== p.sha256) throw new Error('The part ' + p.file + ' is damaged (' + data.length + ' instead of ' + p.bytes + ' bytes, or another check sum)')
    for (let at = 0; at < data.length; at += CHUNK) yield data.subarray(at, at + CHUNK)
  }
}

/** Unpacks into `out` (a stream) and says whether it was the right file. */
async function unpackTo(folder, list, out) {
  const seen = counter(list.bytes)
  await pipeline(Readable.from(packed(folder, list), { objectMode: false, highWaterMark: CHUNK }), zlib.createBrotliDecompress(), seen, out)
  if (seen.bytes !== list.bytes || seen.sum() !== list.sha256) throw new Error(list.name + ' is not the file that was packed: ' + seen.bytes + ' instead of ' + list.bytes + ' bytes, or another check sum')
}

/** options.part: bytes in one part; options.quality: 0 (fast) to 11 (small). Returns the list. */
async function pack(file, folder, { part = PART, quality = 10 } = {}) {
  const name = path.basename(file), fresh = folder + '.new', { size: bytes } = fs.statSync(file)
  if (!NAME.test(name)) throw new Error('This name cannot be used: ' + name)
  if (!bytes) throw new Error(file + ' is empty')
  // Only what this program has made itself is replaced.
  const others = fs.existsSync(folder) ? fs.readdirSync(folder).filter((n) => n !== LIST && !/\.br\.\d\d+$/.test(n)) : []
  if (others.length) throw new Error(folder + ' holds other files: ' + others.join(', '))
  fs.rmSync(fresh, { recursive: true, force: true }); fs.mkdirSync(fresh, { recursive: true })
  try {
    const seen = counter(), to = parts(fresh, name, part), { constants: c } = zlib
    await pipeline(fs.createReadStream(file, { highWaterMark: CHUNK }), seen, zlib.createBrotliCompress({ chunkSize: CHUNK, params: { [c.BROTLI_PARAM_QUALITY]: quality, [c.BROTLI_PARAM_LGWIN]: 24, [c.BROTLI_PARAM_SIZE_HINT]: Math.min(bytes, 2 ** 31 - 1) } }), to)
    const list = { format: FORMAT, version: 1, name, bytes: seen.bytes, sha256: seen.sum(), packed: 'brotli', parts: to.list }
    fs.writeFileSync(path.join(fresh, LIST), JSON.stringify(list, null, 1) + '\n')
    await unpackTo(fresh, read(fresh), new Writable({ write(_, __, done) { done() } }))      // read once more from the drive before it takes the place of an older one
    fs.rmSync(folder, { recursive: true, force: true }); fs.renameSync(fresh, folder); return list
  } catch (e) { fs.rmSync(fresh, { recursive: true, force: true }); throw e }
}

/** The file appears under its name only when it is complete and right. */
async function unpack(folder, file) {
  const list = read(folder), fresh = file + '.new'
  fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true })
  try { await unpackTo(folder, list, fs.createWriteStream(fresh)); fs.renameSync(fresh, file); return list } catch (e) { fs.rmSync(fresh, { force: true }); throw e }
}

module.exports = { pack, unpack, read, LIST, PART }

if (require.main === module) {
  const [what, from, to, ...more] = process.argv.slice(2), work = { pack, unpack }[what]
  if (!work || !to || more.length) { console.error('usage: node tools/strategy.js pack <file> <folder> | unpack <folder> <file>'); process.exit(2) }
  work(from, to).then((l) => console.log(what + 'ed ' + l.name + ': ' + size(l.bytes) + ', SHA-256 ' + l.sha256 + ', in ' + l.parts.length + (l.parts.length === 1 ? ' part' : ' parts') + ' with ' + size(l.parts.reduce((n, p) => n + p.bytes, 0))),
    (e) => { console.error('strategy: ' + e.message); process.exit(1) })
}
