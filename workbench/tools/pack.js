#!/usr/bin/env node
// The file list the launcher carries and the packed copy it repairs from (SPEC.md section 7).
//   node tools/pack.js manifest <program folder> <manifest.txt>
//   node tools/pack.js repair   <program folder> <manifest.txt> <repair.dat>
//   node tools/pack.js complete <unpacked portable ZIP>      puts in the files that are only in its repair.dat, like the launcher at the first start
'use strict'
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib')
const { list, sha256 } = require('./tree.js')

const COVERED = (rel) => rel.startsWith('app/') || rel === 'User Manual.pdf' || rel === 'READ ME FIRST.txt'
const SAFE = /^[A-Za-z0-9 ._-]+$/
/** What the solver versions have learned. In Setup and in the portable ZIP these files are only in repair.dat, or both would be twice as large. The launcher
    puts them into the program folder at the first start, as it does with every missing file. `unpackedLater` in launcher/src/files.cpp is the same rule. */
const LATER = (rel) => /^app\/solver\/live[^\/]*\.dat$/.test(rel)
const checkPath = (rel) => { for (const part of rel.split('/')) if (!SAFE.test(part) || part === '.' || part === '..') throw new Error('Path not allowed in the file list: ' + rel) }

function manifest(root) {
  const build = JSON.parse(fs.readFileSync(path.join(root, 'app/build.json'), 'utf8')).build
  const lines = list(root).filter(COVERED).map((rel) => {
    checkPath(rel)
    const data = fs.readFileSync(path.join(root, rel))
    return sha256(data) + ' ' + data.length + ' ' + rel
  })
  return 'EMWMAN1 ' + build + ' ' + lines.length + '\n' + lines.join('\n') + '\n'
}

function parse(text) {
  const [head, ...rows] = text.replace(/\n$/, '').split('\n'), [magic, build, count] = head.split(' ')
  if (magic !== 'EMWMAN1' || rows.length !== Number(count)) throw new Error('Not a file list')
  return { build, files: rows.map((r) => { const m = /^([0-9a-f]{64}) (\d+) (.+)$/.exec(r); if (!m) throw new Error('Bad line: ' + r); checkPath(m[3]); return { sha256: m[1], size: Number(m[2]), path: m[3] } }) }
}

function repair(root, text) {
  const blobs = [], index = []
  let offset = 0
  for (const f of parse(text).files) {
    const data = fs.readFileSync(path.join(root, f.path))
    if (data.length !== f.size || sha256(data) !== f.sha256) throw new Error(f.path + ' is not the file of the list')
    const blob = zlib.deflateSync(data, { level: LATER(f.path) ? 0 : 9 })      // not packed here: Setup and the ZIP pack these large files themselves, and Setup does it far better
    index.push(f.sha256 + ' ' + f.size + ' ' + offset + ' ' + blob.length + ' ' + f.path + '\n')
    blobs.push(blob); offset += blob.length
  }
  const head = Buffer.from(index.join(''))
  return Buffer.concat([Buffer.from('EMWREP1\n' + head.length + '\n'), head, ...blobs])
}

/** Puts the files that are only in repair.dat into the program folder. Returns their names. */
function complete(root) {
  const file = path.join(root, 'repair.dat'), from = fs.openSync(file, 'r')
  try {
    const part = (at, size) => { const b = Buffer.alloc(size); if (fs.readSync(from, b, 0, size, at) !== size) throw new Error(file + ' is cut off'); return b }
    const [magic, length] = part(0, 40).toString('latin1').split('\n'), start = magic.length + length.length + 2; if (magic !== 'EMWREP1') throw new Error(file + ' is not a repair file')
    const rows = part(start, Number(length)).toString().trimEnd().split('\n').map((r) => /^([0-9a-f]{64}) \d+ (\d+) (\d+) (.+)$/.exec(r)).filter((r) => LATER(r[4]) && !fs.existsSync(path.join(root, r[4])))
    return rows.map(([, sum, offset, size, rel]) => {
      const data = zlib.inflateSync(part(start + Number(length) + Number(offset), Number(size))); if (sha256(data) !== sum) throw new Error(rel + ' in ' + file + ' is damaged')
      checkPath(rel); fs.writeFileSync(path.join(root, rel), data); return rel
    })
  } finally { fs.closeSync(from) }
}

module.exports = { manifest, parse, repair, complete, LATER }

if (require.main === module) {
  const [what, root, list1, out] = process.argv.slice(2)
  if (what === 'manifest' && list1) fs.writeFileSync(list1, manifest(root))
  else if (what === 'repair' && out) fs.writeFileSync(out, repair(root, fs.readFileSync(list1, 'utf8')))
  else if (what === 'complete' && root) console.log(complete(root).join('\n') || 'Nothing was missing.')
  else { console.error('usage: node tools/pack.js manifest <folder> <manifest.txt> | repair <folder> <manifest.txt> <repair.dat> | complete <folder>'); process.exit(1) }
}
