#!/usr/bin/env node
// After the solver was built anew: writes its build and the check sums of its files into tools/inputs.json, and its build into
// installer/solver-readme.txt.   node tools/pin.js <inputs folder> <build of the solver>
'use strict'
const fs = require('node:fs'), path = require('node:path'), { sha256 } = require('./tree.js')

const [folder, build] = process.argv.slice(2), file = path.join(__dirname, 'inputs.json'), readme = path.join(__dirname, '../installer/solver-readme.txt')
if (!folder || !/^[0-9a-f]{16}$/.test(build || '')) { console.error('usage: node tools/pin.js <inputs folder> <build of the solver>'); process.exit(1) }
let text = fs.readFileSync(file, 'utf8')
const now = JSON.parse(text)
for (const [platform, name] of [['windows', 'solver/mwcli.exe'], ['windows', 'solver/live540.dat'], ['linux', 'solver/mwcli'], ['linux', 'solver/live540.dat']]) {
  const from = path.join(folder, platform, now[platform][name].from), at = text.indexOf(`"${name}"`, text.indexOf(`"${platform}": {`))
  if (!fs.existsSync(from)) { console.log(from + ' is not there: its check sum stays'); continue }
  text = text.slice(0, at) + text.slice(at).replace(/"sha256": "[0-9a-f]{64}"/, `"sha256": "${sha256(fs.readFileSync(from))}"`)
}
fs.writeFileSync(file, text.replace(/("solver": \{"version": "[\d.]+", "build": ")[0-9a-f]{16}/, '$1' + build))
fs.writeFileSync(readme, fs.readFileSync(readme, 'utf8').replace(/(5\.40, build )[0-9a-f]{16}/, '$1' + build))
console.log('solver ' + build + ' is pinned')
