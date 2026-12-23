#!/usr/bin/env node
// The file list the launcher carries and the packed copy it repairs from (SPEC.md section 7).
//   node tools/pack.js manifest <program folder> <manifest.txt>
//   node tools/pack.js repair   <program folder> <manifest.txt> <repair.dat>
'use strict'
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib')
const { list, sha256 } = require('./tree.js')

const COVERED = (rel) => rel.startsWith('app/') || rel === 'User Manual.pdf' || rel === 'READ ME FIRST.txt'
const SAFE = /^[A-Za-z0-9 ._-]+$/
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
    const blob = zlib.deflateSync(data, { level: 9 })
    index.push(f.sha256 + ' ' + f.size + ' ' + offset + ' ' + blob.length + ' ' + f.path + '\n')
    blobs.push(blob); offset += blob.length
  }
  const head = Buffer.from(index.join(''))
  return Buffer.concat([Buffer.from('EMWREP1\n' + head.length + '\n'), head, ...blobs])
}

module.exports = { manifest, parse, repair }

if (require.main === module) {
  const [what, root, list1, out] = process.argv.slice(2)
  if (what === 'manifest' && list1) fs.writeFileSync(list1, manifest(root))
  else if (what === 'repair' && out) fs.writeFileSync(out, repair(root, fs.readFileSync(list1, 'utf8')))
  else { console.error('usage: node tools/pack.js manifest <folder> <manifest.txt> | repair <folder> <manifest.txt> <repair.dat>'); process.exit(1) }
}
