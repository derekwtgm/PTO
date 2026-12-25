'use strict'
// The files of the long run (stability.js). The run can be cut off at any moment, also in the middle of a write: by a power cut, a restart of
// the computer, or somebody who ends the program. So there is one file that is only ever added to, line by line, each line safely on the disk
// before the run goes on: journal.jsonl. Everything the run knows can be worked out from it again. The other files are replaced as a whole.
const fs = require('node:fs'), path = require('node:path')

const AGAIN = ['EBUSY', 'EPERM', 'EACCES']      // Windows: another program (virus scanner, backup) looks at the file just now
const still = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
/** Does something with a file, and tries again for a short time when another program holds it. */
function patiently(work, tries = 40) {
  for (let i = 1; ; i++) try { return work() } catch (e) { if (i >= tries || !AGAIN.includes(e.code)) throw e; still(50) }
}

/** Replaces a file as a whole: whoever reads it finds the old contents or the new ones, never a part. */
function put(file, data) {
  const fresh = file + '.new', text = typeof data === 'string' ? data : JSON.stringify(data, null, 1) + '\n', fd = fs.openSync(fresh, 'w')
  try { fs.writeFileSync(fd, text); fs.fsyncSync(fd) } finally { fs.closeSync(fd) }
  patiently(() => fs.renameSync(fresh, file))
}
/** The contents of such a file, or null when it is not there or not whole. */
function get(file) { try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch { return null } }

/** lines: what was written before, oldest first. broken: lines that were cut off in the middle; nothing depends on them, because the run had not gone on yet. */
class Journal {
  #fd
  constructor(file) {
    this.file = file; this.broken = 0; this.lines = []
    let text = ''
    try { text = fs.readFileSync(file, 'utf8') } catch (e) { if (e.code !== 'ENOENT') throw e }
    for (const line of text.split('\n')) if (line) { const x = parsed(line); if (x) this.lines.push(x); else this.broken++ }
    this.#fd = fs.openSync(file, 'a'); if (text && !text.endsWith('\n')) fs.writeSync(this.#fd, '\n')      // so that the half line stays alone
  }
  /** Writes a line and waits until it is on the disk. */
  add(t, more = {}) {
    const x = { t, at: Date.now(), ...more }
    fs.writeSync(this.#fd, JSON.stringify(x) + '\n'); fs.fsyncSync(this.#fd); this.lines.push(x)
    return x
  }
  of(...kinds) { return this.lines.filter((x) => kinds.includes(x.t)) }
  close() { fs.closeSync(this.#fd) }
}
const parsed = (line) => { try { const x = JSON.parse(line); return x && typeof x.t === 'string' ? x : null } catch { return null } }

/**
 * Keeps a second name for a history file of the app, so that it is still there when the app removes its oldest files. Nothing is copied. Only
 * where the disk cannot do that, the file is copied; then it must be called again when the file has grown.
 */
function hold(file, folder) {
  const to = path.join(folder, path.basename(file))
  try { fs.linkSync(file, to) } catch (e) {
    if (e.code === 'ENOENT') return null
    if (e.code !== 'EEXIST') fs.copyFileSync(file, to); else if (fs.statSync(file).ino !== fs.statSync(to).ino && fs.statSync(file).size > fs.statSync(to).size) fs.copyFileSync(file, to)
  }
  return to
}

/** Copies a folder with everything in it. Not fs.cpSync: that of Node.js 22 for Windows spoils letters like \u00eb in the names of folders. */
function copy(from, to) {
  fs.mkdirSync(to, { recursive: true })
  for (const x of fs.readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, x.name), b = path.join(to, x.name)
    if (x.isDirectory()) copy(a, b); else if (x.isSymbolicLink()) fs.symlinkSync(fs.readlinkSync(a), b); else fs.copyFileSync(a, b)
  }
}

module.exports = { Journal, put, get, hold, copy, patiently }
