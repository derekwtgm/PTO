'use strict'
// The tiny Setups of upgrade.test.js and windows.test.js: the real setup.nsi around a program folder of a few files.
// On Linux each is made when a test asks for it. Windows has no NSIS, so there they are made before, on Linux:
//   PACKAGE_WORK=<folder with standin.exe> node tests/package/smalls.js <new folder>
const fs = require('node:fs'), path = require('node:path')

/** Sizes in MB that a Setup believes in. The test about free space takes those that fit the computer it runs on: each is half as large again as the one before. */
const SIZES = [1500, 2200, 3300, 5000, 7500, 11000, 17000, 25000, 38000, 57000, 85000, 130000, 190000, 290000, 430000, 650000, 970000, 1500000]
const sizeName = (mb, version) => 'mb' + mb + '-' + version
const SMALLS = {
  // for upgrade.test.js
  before: { version: '0.36.0', files: { 'app/service/gone.js': '// only in the old version', 'app/old/deeper/gone.js': '// a folder only the old version has' } },
  now: { version: '0.37.0', files: { 'app/service/new.js': '// only in the new version' } },
  first: { version: '0.37.0', files: { 'app/service/main.js': '// main 0.37.1', 'app/solver/mwcli.exe': 'solver of the first build', 'app/service/first.js': '// only in the first build' } },
  // for windows.test.js
  old: { version: '0.36.0' }, new: { version: '0.37.0' },
}
const SIZED = Object.fromEntries(SIZES.flatMap((mb) => ['0.36.0', '0.37.0'].map((version) => [sizeName(mb, version), { version, mb }])))

module.exports = { SMALLS, SIZES, sizeName }

if (require.main === module) {
  const h = require('./helpers.js'), to = path.resolve(process.argv[2]), all = Object.entries({ ...SMALLS, ...SIZED })
  for (const [name, o] of all) {
    const { program, setup } = h.small(name, o)
    fs.cpSync(program, path.join(to, name, 'program'), { recursive: true, preserveTimestamps: true }); fs.copyFileSync(setup, path.join(to, name, path.basename(setup)))
    fs.rmSync(path.dirname(setup), { recursive: true })
  }
  console.log(all.length + ' tiny Setups')
}
