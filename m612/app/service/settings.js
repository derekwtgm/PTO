// What the program remembers between two starts: settings.json in the data folder.
'use strict'
const fs = require('node:fs'), path = require('node:path')
const { setTimeout: delay } = require('node:timers/promises')

const isObject = (x) => x !== null && typeof x === 'object' && !Array.isArray(x)

class Settings {
  /** o: { dir, defaults (config object), validateConfig (returns the clean config or throws), log } */
  constructor(o) {
    this.file = path.join(o.dir, 'settings.json'); this.damaged = path.join(o.dir, 'settings.damaged.json')
    this.log = o.log; this.valid = o.validateConfig
    this.values = { last: { ...o.defaults }, showCards: true }
    this.readProblem = null; this.saveProblem = null      // { text, fix } for the diagnostics
    this.saving = Promise.resolve()
    this.load()
  }

  view() { return { last: { ...this.values.last }, showCards: this.values.showCards } }

  get problem() { return this.saveProblem || this.readProblem }

  load() {
    let text
    try { text = fs.readFileSync(this.file, 'utf8') } catch (e) {
      if (e.code === 'ENOENT') return
      this.log('The settings could not be opened: ' + e.code)
      this.readProblem = { text: 'The saved settings could not be opened, so the standard settings are used.', fix: 'Close other programs that may be using the file, then start this program again. If it happens again, restart the PC.' }
      return
    }
    let saved = null
    try { saved = JSON.parse(text.replace(/^\uFEFF/, '')) } catch { /* told below */ }
    if (!isObject(saved)) return this.setAside()
    const wrong = []
    if (typeof saved.showCards === 'boolean') this.values.showCards = saved.showCards
    else if (saved.showCards !== undefined) wrong.push('showCards')
    if (isObject(saved.last)) wrong.push(...this.takeConfig(saved.last))
    else if (saved.last !== undefined) wrong.push('last')
    if (!wrong.length) return
    this.log('Settings that were not usable and got their standard value: ' + wrong.join(', '))
    this.readProblem = { text: 'Some saved settings were not usable and got their standard value again.', fix: 'Look at the table settings before you press Start. They are saved again when you start.' }
  }

  /** Takes over every field that is possible together with the ones before it. Returns the names of the others. */
  takeConfig(saved) {
    const wrong = [], names = Object.keys(this.values.last)
    names.sort((a, b) => (b === 'mode') - (a === 'mode'))      // the mode decides which stacks are possible
    for (const name of names) {
      if (!Object.hasOwn(saved, name)) continue
      try { this.values.last = this.valid({ ...this.values.last, [name]: saved[name] }) } catch { wrong.push(name) }
    }
    return wrong
  }

  setAside() {
    let kept = true
    try { fs.renameSync(this.file, this.damaged) } catch (e) { kept = false; this.log('The damaged settings file could not be renamed: ' + e.code) }
    this.log('settings.json was damaged. The standard settings are used.')
    this.readProblem = { text: 'The saved settings were damaged, so the standard settings are used.' + (kept ? ' The damaged file was kept as settings.damaged.json.' : ''),
      fix: 'Nothing is lost except your last table settings. Choose them again; they are saved when you press Start.' }
  }

  update(changes) {
    if (isObject(changes.last)) this.values.last = { ...changes.last }
    if (typeof changes.showCards === 'boolean') this.values.showCards = changes.showCards
    const text = JSON.stringify({ v: 1, ...this.values }, null, 2) + '\n'
    this.saving = this.saving.then(() => this.write(text)).then(() => { this.saveProblem = null; this.readProblem = null }, (e) => {
      this.log('The settings could not be saved: ' + (e.code || e.message))
      this.saveProblem = { text: 'Your settings could not be saved.', fix: 'Check that the disk is not full. The program works, but it will not remember your settings next time.' }
    })
    return this.saving
  }

  /** Resolves when everything is on the disk. */
  flush() { return this.saving }

  /** Writes a second file and swaps it in, so that a power cut leaves either the old or the new settings. */
  async write(text) {
    const temporary = this.file + '.new', handle = await fs.promises.open(temporary, 'w')
    try { await handle.writeFile(text); await handle.sync() } finally { await handle.close() }
    for (let tries = 1; ; tries++) {
      try { return await fs.promises.rename(temporary, this.file) } catch (e) {
        // On Windows a virus scanner may hold the old file for a moment.
        if (tries < 6 && ['EPERM', 'EACCES', 'EBUSY'].includes(e.code)) { await delay(60 * tries); continue }
        await fs.promises.unlink(temporary).catch(() => {})
        throw e
      }
    }
  }
}

module.exports = { Settings }
