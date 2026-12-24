#!/usr/bin/env node
// Assembles the program folder: node tools/tree.js <windows|linux> <output folder> [--inputs <folder>]
// The Linux tree is for development and tests; only the Windows tree is shipped.
'use strict'
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto')

const ROOT = path.resolve(__dirname, '..')
const IDENTITY = { name: 'EightMax Workbench', version: '0.37.0', milestone: '6.13' }
const NODE = { name: 'Node.js', version: '22.23.5' }
const STAMP = new Date('2026-12-24T00:00:00Z')      // every shipped file gets this time, so two builds are identical

const sha256 = (data) => crypto.createHash('sha256').update(data).digest('hex')
const fail = (text) => { console.error('tree: ' + text); process.exit(1) }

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
  for (const [hash, name] of want) if (sha256(fs.readFileSync(path.join(ROOT, 'app/engine', name))) !== hash) fail('app/engine/' + name + ' is not the unchanged 6.6 module')
}

function build(platform, out, inputs) {
  const { [platform]: pins, solver, study } = require('./inputs.json')
  if (!pins) fail('platform must be windows or linux')
  checkEngine()
  const app = path.join(out, 'app')
  if (fs.existsSync(app)) fail(app + ' already exists')
  const put = (rel, data, mode = 0o644) => {
    const to = path.join(app, rel)
    fs.mkdirSync(path.dirname(to), { recursive: true })
    fs.writeFileSync(to, data, { mode }); fs.utimesSync(to, STAMP, STAMP)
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
    const data = fs.readFileSync(from)
    if (sha256(data) !== pin.sha256) fail(pin.from + ' is not the pinned file (SHA-256 differs)')
    put(rel, data, /\.exe$|solver\/[a-z]+$/.test(rel) ? 0o755 : 0o644)
  }
  const id = sha256(list(app).map((rel) => sha256(fs.readFileSync(path.join(app, rel))) + ' ' + rel + '\n').join('')).slice(0, 16)
  const program = (re) => { const file = Object.keys(pins).find((k) => re.test(k)); return { file, sha256: pins[file].sha256 } }
  const info = { ...IDENTITY, build: id,
    solver: { ...solver, ...program(/mwcli/), data: program(/live540\.dat$/) },
    study: { version: study.version, ...program(/eightmax/i) } }
  if (platform === 'windows') info.runtime = { ...NODE, ...program(/node\.exe$/) }
  put('build.json', JSON.stringify(info, null, 2) + '\n')
  return info
}

module.exports = { build, list, sha256, IDENTITY, STAMP }

if (require.main === module) {
  const args = process.argv.slice(2), at = args.indexOf('--inputs')
  const inputs = at >= 0 ? args.splice(at, 2)[1] : process.env.EMW_INPUTS || path.join(ROOT, '..', '..', 'inputs')
  if (args.length !== 2) fail('usage: node tools/tree.js <windows|linux> <output folder> [--inputs <folder>]')
  const info = build(args[0], path.resolve(args[1]), path.resolve(inputs))
  console.log(JSON.stringify(info))
}
