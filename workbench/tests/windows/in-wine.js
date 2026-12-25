'use strict'
// Only for in-wine.sh, loaded before the tests: stands in for what Wine does not have. PowerShell does nothing in Wine, so the few things
// the tests ask of it are done here; and the browser of the tests is a Chromium for Linux that already runs.
const child = require('node:child_process'), fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib'), Module = require('node:module')

/** Unpacks a ZIP: names, folders and contents, nothing else. */
function unzip(zip, to) {
  const d = fs.readFileSync(zip); let at = d.length - 22; while (d.readUInt32LE(at) !== 0x06054b50) at--
  for (let n = d.readUInt16LE(at + 10), p = d.readUInt32LE(at + 16); n--;) {
    const method = d.readUInt16LE(p + 10), size = d.readUInt32LE(p + 20), long = d.readUInt16LE(p + 28), name = d.toString('utf8', p + 46, p + 46 + long), head = d.readUInt32LE(p + 42), begin = head + 30 + d.readUInt16LE(head + 26) + d.readUInt16LE(head + 28), file = path.join(to, name)
    p += 46 + long + d.readUInt16LE(p + 30) + d.readUInt16LE(p + 32); if (name.endsWith('/')) { fs.mkdirSync(file, { recursive: true }); continue }
    const data = d.subarray(begin, begin + size); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, method === 8 ? zlib.inflateRawSync(data) : data)
  }
}
/** What powershell.exe would have done. */
function shell(args, env) {
  const out = args[args.indexOf('-Out') + 1], put = (name, x) => fs.writeFileSync(name, '\ufeff' + JSON.stringify(x)), script = path.basename(args[args.indexOf('-File') + 1] || '')
  if (args.some((a) => a.includes('ExtractToDirectory'))) unzip(env.EMW_FROM, env.EMW_TO)
  else if (script === 'machine.ps1') put(out, { system: 'Wine', processor: 'not asked' })
  else if (script === 'display.ps1') put(out, { requested: {}, before: {}, after: {}, scaleResult: [] })
  else if (script === 'defender.ps1') put(path.join(out, 'defender-scan.json'), { scans: ['A', 'B'].flatMap((pass) => ['Setup', 'ZIP', 'unpacked program'].map((target) => ({ pass, target, exit: 0, threatsFound: 0, threats: [] }))), attachment: [{ file: 'Setup.exe', presentAfterWrite: true, presentAfterSave: true, saveHresult: '0x00000000' }], detections: [] })
  else throw new Error('in-wine.js does not know this: powershell ' + args.join(' '))
}
const isShell = (file) => /powershell\.exe$/i.test(String(file)), node = process.execPath, { spawn, spawnSync } = child
child.spawnSync = (file, args, options = {}) => { if (!isShell(file)) return spawnSync(file, args, options); try { shell(args, options.env || process.env); return { status: 0, stdout: '', stderr: '' } } catch (error) { return { status: 1, stdout: '', stderr: String(error.stack) } } }
child.spawn = (file, args, options = {}) => { if (!isShell(file)) return spawn(file, args, options); return spawn(node, [__filename, ...args], options) }
if (path.resolve(process.argv[1] || '') === __filename) { shell(process.argv.slice(2), process.env); process.exit(0) }      // not require.main: it was loaded before already

// Playwright: connect instead of start.
const load = Module._load
Module._load = function (name, ...rest) {
  const x = load.call(this, name, ...rest)
  if (/^playwright(-core)?$/.test(name) && !x.chromium.standIn) { x.chromium.standIn = true; x.chromium.launch = () => x.chromium.connect(fs.readFileSync(process.env.EMW_STANDIN, 'utf8').trim()) }
  return x
}
