#!/usr/bin/env node
// Writes ZIP files whose bytes depend only on what is packed: names in byte order, one fixed time, no paths of this PC.
//   node tools/zip.js <new.zip> <folder> <name of the one top folder inside the ZIP>
'use strict'
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib')
const { list, STAMP } = require('./tree.js')

const LIMIT = 0xffffffff
const byBytes = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b))

function checkName(name) {
  const parts = name.split('/')
  if (/^[A-Za-z]:|[\\\0-\x1f]/.test(name) || parts.some((p) => p === '' || p === '.' || p === '..')) throw new Error('Name not allowed in a ZIP: ' + JSON.stringify(name))
}

/** entries: [{name, data: Buffer, mode: 0o644}]. Returns the ZIP as one Buffer. */
function zip(entries, stamp = STAMP) {
  const time = (stamp.getUTCHours() << 11) | (stamp.getUTCMinutes() << 5) | (stamp.getUTCSeconds() >> 1)
  const date = ((stamp.getUTCFullYear() - 1980) << 9) | ((stamp.getUTCMonth() + 1) << 5) | stamp.getUTCDate()
  const seen = new Set(), body = [], directory = []
  let offset = 0
  for (const e of [...entries].sort((a, b) => byBytes(a.name, b.name))) {
    checkName(e.name)
    // Windows does not tell "A.txt" from "a.txt": the second one would silently replace the first.
    if (seen.has(e.name.toLowerCase())) throw new Error('Two entries with the same name: ' + e.name)
    seen.add(e.name.toLowerCase())
    const name = Buffer.from(e.name), packed = zlib.deflateRawSync(e.data, { level: 9 })
    const stored = packed.length >= e.data.length, data = stored ? e.data : packed
    const common = Buffer.alloc(26)
    common.writeUInt16LE(20, 0)                                   // version 2.0: folders and deflate, nothing newer
    common.writeUInt16LE(/[^\x20-\x7e]/.test(e.name) ? 0x800 : 0, 2)   // the name is UTF-8
    common.writeUInt16LE(stored ? 0 : 8, 4)
    common.writeUInt16LE(time, 6); common.writeUInt16LE(date, 8)
    common.writeUInt32LE(zlib.crc32(e.data), 10)
    common.writeUInt32LE(data.length, 14); common.writeUInt32LE(e.data.length, 18)
    common.writeUInt16LE(name.length, 22)
    const local = Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), common, name])
    const central = Buffer.alloc(14)
    central.writeUInt32LE(((0o100000 | (e.mode || 0o644)) << 16) >>> 0, 6)
    central.writeUInt32LE(offset, 10)
    directory.push(Buffer.from('PK\x01\x02\x14\x03', 'latin1'), common, central, name)
    body.push(local, data)
    offset += local.length + data.length
    if (offset > LIMIT || e.data.length > LIMIT) throw new Error('Too large for a plain ZIP')
  }
  const index = Buffer.concat(directory), end = Buffer.alloc(22)
  if (seen.size > 0xfffe || offset + index.length > LIMIT) throw new Error('Too large for a plain ZIP')
  end.write('PK\x05\x06', 0, 'latin1')
  end.writeUInt16LE(seen.size, 8); end.writeUInt16LE(seen.size, 10)
  end.writeUInt32LE(index.length, 12); end.writeUInt32LE(offset, 16)
  return Buffer.concat([...body, index, end])
}

/** Every file below folder, under one top folder. */
const folderEntries = (folder, top, names = list(folder)) => names.map((rel) => ({ name: top + '/' + rel, data: fs.readFileSync(path.join(folder, rel)) }))

module.exports = { zip, folderEntries }

if (require.main === module) {
  const [out, folder, top] = process.argv.slice(2)
  if (!top) { console.error('usage: node tools/zip.js <new.zip> <folder> <top folder in the ZIP>'); process.exit(1) }
  fs.writeFileSync(out, zip(folderEntries(folder, top)))
}
