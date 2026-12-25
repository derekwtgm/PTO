#!/usr/bin/env node
// After the solver was built anew: writes its build and the check sums of its files into tools/inputs.json, and its build into
// installer/solver-readme.txt.   node tools/pin.js <inputs folder> <build of the solver>
'use strict'
const fs = require('node:fs'), path = require('node:path'), { sumOf } = require('./tree.js')

const [folder, build] = process.argv.slice(2), file = path.join(__dirname, 'inputs.json'), readme = path.join(__dirname, '../installer/solver-readme.txt')
const stop = (text) => { console.error('pin: ' + text); process.exit(1) }
if (!folder || !/^[0-9a-f]{16}$/.test(build || '')) stop('usage: node tools/pin.js <inputs folder> <build of the solver>')
let text = fs.readFileSync(file, 'utf8'), about = fs.readFileSync(readme, 'utf8')
const now = JSON.parse(text), { version } = now.solver
/** Puts something new in one place of a text. A place that is not there must not go unnoticed: the build would stop later, without saying why. */
const change = (all, place, by, what) => { if (!place.test(all)) stop('there is no place for ' + what); return all.replace(place, by) }

// the program and everything it has learned; the program of 5.39 and Node.js stay as they are
for (const platform of ['windows', 'linux']) for (const [name, pin] of Object.entries(now[platform])) {
  if (!/mwcli/.test(name) && !pin.strategy) continue
  const from = path.join(folder, platform, pin.from), at = text.indexOf(`"${name}"`, text.indexOf(`"${platform}": {`))
  if (!fs.existsSync(from)) { console.log(from + ' is not there: its check sum stays'); continue }
  text = text.slice(0, at) + change(text.slice(at), /"sha256": "[0-9a-f]{64}"/, `"sha256": "${sumOf(from)}"`, 'the check sum of ' + name)
}
text = change(text, /("solver": \{"version": "[\d.]+", "build": ")[0-9a-f]{16}/, '$1' + build, 'the build in inputs.json')
about = change(about, new RegExp('(' + version.replace('.', '\\.') + ', build )[0-9a-f]{16}'), '$1' + build, 'solver ' + version + ' in solver-readme.txt')
fs.writeFileSync(file, text); fs.writeFileSync(readme, about)
console.log('solver ' + version + ', build ' + build + ' is pinned')
