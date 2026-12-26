#!/usr/bin/env node
// Assembles the program folder: node tools/tree.js <windows|linux> <output folder> [--inputs <folder>]
// The Linux tree is for development and tests; only the Windows tree is shipped.
'use strict'
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto')

const ROOT = path.resolve(__dirname, '..')
const IDENTITY = { name: 'EightMax Workbench', version: '0.37.0', milestone: '6.14' }
const NODE = { name: 'Node.js', version: '22.23.5' }
const STAMP = new Date('2026-12-24T00:00:00Z')      // every shipped file gets this time, so two builds are identical

const sha256 = (data) => crypto.createHash('sha256').update(data).digest('hex')
const fail = (text) => { console.error('tree: ' + text); process.exit(1) }

/** The check sum of a file, read in pieces: a strategy file can have hundreds of megabytes. to: an open file that gets the same bytes. */
function sumOf(file, to = null) {
  const hash = crypto.createHash('sha256'), piece = Buffer.allocUnsafe(4 << 20), from = fs.openSync(file, 'r')
  try {
    for (let n; (n = fs.readSync(from, piece, 0, piece.length, null)) > 0;) { hash.update(piece.subarray(0, n)); if (to !== null) fs.writeFileSync(to, piece.subarray(0, n)) }
  } finally { fs.closeSync(from) }
  return hash.digest('hex')
}

/** Every file below dir as sorted forward-slash paths relative to dir (byte order). */
function list(dir) {
  const out = []
  const walk = (at, rel) => {
    for (const e of fs.readdirSync(at, { withFileTypes: true })) {
      const r = rel ? rel + '/' + e.name : e.name
      if (e.isDirectory()) walk(path.join(at, e.name), r)
      else if (e.isFile()) out.push(r)
      else throw new Error('Neither a file nor a folder: ' + r)
    }
  }
  walk(dir, '')
  return out.sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)))
}

function checkEngine() {
  const want = fs.readFileSync(path.join(ROOT, 'app/engine/HASHES.txt'), 'utf8').trim().split('\n').map((l) => l.split(/\s+/))
  for (const [hash, name] of want) if (sumOf(path.join(ROOT, 'app/engine', name)) !== hash) fail('app/engine/' + name + ' is not the unchanged 6.6 module')
}

function build(platform, out, inputs) {
  const { [platform]: pins, solver, study } = require('./inputs.json')
  if (!pins) fail('platform must be windows or linux')
  checkEngine()
  const app = path.join(out, 'app')
  if (fs.existsSync(app)) fail(app + ' already exists')
  /** Writes one file; from: another file to copy. Returns the check sum. */
  const put = (rel, data, { mode = 0o644, from } = {}) => {
    const to = path.join(app, rel); let sum
    fs.mkdirSync(path.dirname(to), { recursive: true })
    const file = fs.openSync(to, 'w', mode)
    try { if (from) sum = sumOf(from, file); else fs.writeFileSync(file, data) } finally { fs.closeSync(file) }
    fs.utimesSync(to, STAMP, STAMP); return sum
  }
  // package.json belongs to it: without one, Node.js takes the first one in a folder above the program, and a strange one there could keep the app from starting.
  for (const rel of list(path.join(ROOT, 'app'))) put(rel, fs.readFileSync(path.join(ROOT, 'app', rel)))
  // Notepad on older Windows versions needs CRLF line ends.
  const readme = fs.readFileSync(path.join(ROOT, 'installer/solver-readme.txt'), 'utf8')
  for (const { version, build } of [solver, study]) if (!readme.includes(version + ', build ' + build)) fail('installer/solver-readme.txt does not name solver ' + version + ', build ' + build)
  put('solver/README.txt', readme.replace(/\r?\n/g, '\r\n'))
  for (const [rel, pin] of Object.entries(pins)) {
    const from = path.join(inputs, platform, pin.from)
    if (!fs.existsSync(from)) fail('the input file ' + from + ' is missing. docs/BUILD.md says where the inputs come from')
    if (put(rel, null, { from, mode: /\.exe$|solver\/[a-z]+$/.test(rel) ? 0o755 : 0o644 }) !== pin.sha256) fail(pin.from + ' is not the pinned file (SHA-256 differs)')
  }
  const id = sha256(list(app).map((rel) => sumOf(path.join(app, rel)) + ' ' + rel + '\n').join('')).slice(0, 16)
  const program = (re) => { const file = Object.keys(pins).find((k) => re.test(k)); return { file, sha256: pins[file].sha256 } }
  // what each version of the live solver has learned, the newest one first; the program checks these files at every start
  const data = Object.entries(pins).filter(([, pin]) => pin.strategy).map(([file, pin]) => ({ version: pin.strategy, file, sha256: pin.sha256 }))
  if (!data.length || data[0].version !== solver.version) fail('tools/inputs.json does not name the strategy file of solver ' + solver.version + ' first')
  const info = { ...IDENTITY, build: id,
    solver: { ...solver, ...program(/mwcli/), data },
    study: { version: study.version, ...program(/eightmax/i) } }
  if (platform === 'windows') info.runtime = { ...NODE, ...program(/node\.exe$/) }
  put('build.json', JSON.stringify(info, null, 2) + '\n')
  return info
}

module.exports = { build, list, sha256, sumOf, IDENTITY, STAMP }

if (require.main === module) {
  const args = process.argv.slice(2), at = args.indexOf('--inputs')
  const inputs = at >= 0 ? args.splice(at, 2)[1] : process.env.EMW_INPUTS || path.join(ROOT, '..', '..', 'inputs')
  if (args.length !== 2) fail('usage: node tools/tree.js <windows|linux> <output folder> [--inputs <folder>]')
  const info = build(args[0], path.resolve(args[1]), path.resolve(inputs))
  console.log(JSON.stringify(info))
}
