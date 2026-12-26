// What the program remembers between two starts: settings.json in the data folder.
'use strict'
const fs = require('node:fs'), path = require('node:path')
const { setTimeout: delay } = require('node:timers/promises')
const { UserError } = require('./errors.js')

const PROFILES = 30, NAME = 40           // how many settings can be saved with a name, and how long a name can be
const VERSION = 2                        // of the file. 1: until 0.36, whose newest solver was 5.40
const isObject = (x) => x !== null && typeof x === 'object' && !Array.isArray(x)
const isName = (x) => typeof x === 'string' && x === x.trim() && x !== '' && [...x].length <= NAME && !/\p{Cc}/u.test(x)
const same = (a, b) => a.normalize().toLowerCase() === b.normalize().toLowerCase()

/** Tries again for a moment: on Windows a virus scanner may hold a file. */
async function patiently(work) {
  for (let tries = 1; ; tries++) {
    try { return await work() } catch (e) {
      if (tries === 6 || !['EPERM', 'EACCES', 'EBUSY'].includes(e.code)) throw e
      await delay(60 * tries)
    }
  }
}

/** Writes a second file and swaps it in, so that a power cut leaves either the old or the new one. */
async function swapIn(file, text) {
  const temporary = file + '.new'
  try {
    const handle = await fs.promises.open(temporary, 'w')
    try { await handle.writeFile(text); await handle.sync() } finally { await handle.close() }
    await patiently(() => fs.promises.rename(temporary, file))
  } catch (e) { await fs.promises.unlink(temporary).catch(() => {}); throw e }
}

class Settings {
  /** o: { dir, defaults (config object), validateConfig (returns the clean config or throws), log } */
  constructor(o) {
    this.file = path.join(o.dir, 'settings.json'); this.damaged = path.join(o.dir, 'settings.damaged.json')
    this.log = o.log; this.valid = o.validateConfig
    this.values = { last: { ...o.defaults }, showCards: true, profiles: [] }
    this.readProblem = null; this.saveProblem = null      // { text, fix } for the diagnostics
    this.notice = null                   // what this program has changed in the settings of the user: a sentence, until the next game is started
    this.saving = Promise.resolve()
    this.load()
  }

  view() { const { last, showCards, profiles } = this.values; return { last: { ...last }, showCards, profiles: profiles.map((p) => ({ ...p })), notice: this.notice } }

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
    const older = !(saved.v >= VERSION); if (older && isObject(saved.last)) this.renew(saved.last)
    const wrong = [], lost = this.takeProfiles(saved.profiles)
    if (typeof saved.showCards === 'boolean') this.values.showCards = saved.showCards
    else if (saved.showCards !== undefined) wrong.push('showCards')
    if (isObject(saved.last)) wrong.push(...this.takeConfig(saved.last))
    else if (saved.last !== undefined) wrong.push('last')
    if (wrong.length) this.log('Settings that were not usable and got their standard value: ' + wrong.join(', '))
    if (lost) this.log('Settings with a name that were not usable and were left out: ' + lost)
    const told = [...(wrong.length ? [['Some saved settings were not usable and got their standard value again.', 'Look at the table settings before you press Start. They are saved again when you start.']] : []),
      ...(lost ? [['Some of the settings that you saved with a name were damaged and were left out.', 'Look which names are missing in your list, and save those settings again.']] : [])]
    if (told.length) this.readProblem = { text: told.map(([text]) => text).join(' '), fix: told.map(([, fix]) => fix).join(' ') }
    else if (older) this.update({})      // written anew at once, so that whoever chooses 5.40 again keeps it
  }

  /** Settings of an earlier version: who has played with its newest solver goes on with the newest one. 5.39 was chosen on purpose and stays. */
  renew(last) {
    if (last.solver !== undefined && last.solver !== '5.40') return      // before 5.40 there was no choice, and nothing about it stands in the file
    last.solver = '5.41'
    this.notice = 'The table settings now use the new solver 5.41. If you want to play with an older solver again, you can choose it there. Settings that you saved with a name were not changed.'
  }

  /** Takes over everything, or else every field that is possible together with the ones before it. Returns the names of the others. */
  takeConfig(saved) {
    try { this.values.last = this.valid(saved); return [] } catch { /* then one by one */ }
    const wrong = []
    for (const name of Object.keys(this.values.last)) {      // in the order of the core: a field that needs another one comes after it
      if (!Object.hasOwn(saved, name)) continue
      try { this.values.last = this.valid({ ...this.values.last, [name]: saved[name] }) } catch { wrong.push(name) }
    }
    return wrong
  }

  /** Takes over the settings with a name that are whole. Returns the number of the others. */
  takeProfiles(saved = []) {
    if (!Array.isArray(saved)) return 1
    const { profiles } = this.values
    for (const p of saved) {
      if (profiles.length === PROFILES || !isObject(p) || !isName(p.name) || !isObject(p.config) || profiles.some((x) => same(x.name, p.name))) continue
      try { profiles.push({ name: p.name, config: this.valid(p.config) }) } catch { /* counted below */ }
    }
    return saved.length - profiles.length
  }

  setAside() {
    let kept = true
    try { fs.renameSync(this.file, this.damaged) } catch (e) { kept = false; this.log('The damaged settings file could not be renamed: ' + e.code) }
    this.log('settings.json was damaged. The standard settings are used.')
    this.readProblem = { text: 'The saved settings were damaged, so the standard settings are used.' + (kept ? ' The damaged file was kept as settings.damaged.json.' : ''),
      fix: 'Choose your table settings again; they are saved when you press Start. Settings that you saved with a name have to be saved again too.' }
  }

  update(changes) {
    if (isObject(changes.last)) { this.values.last = { ...changes.last }; this.notice = null }
    if (typeof changes.showCards === 'boolean') this.values.showCards = changes.showCards
    if (Array.isArray(changes.profiles)) this.values.profiles = changes.profiles
    const text = JSON.stringify({ v: VERSION, ...this.values }, null, 2) + '\n'
    this.saving = this.saving.then(() => swapIn(this.file, text)).then(() => { this.saveProblem = null; this.readProblem = null }, (e) => {
      this.log('The settings could not be saved: ' + (e.code || e.message))
      this.saveProblem = { text: 'Your settings could not be saved.', fix: 'Check that the disk is not full. The program works, but it will not remember your settings next time.' }
    })
    return this.saving
  }

  /** Saves settings under a name. The same name, also in other letters, replaces the earlier ones. */
  saveProfile(name, config) {
    if (!isName(name = typeof name === 'string' ? name.trim() : name)) throw new UserError('bad-name', 'Give the settings a name with 1 to ' + NAME + ' characters.')
    const clean = this.valid(config), others = this.values.profiles.filter((p) => !same(p.name, name))
    if (others.length === PROFILES) throw new UserError('too-many', 'There is room for ' + PROFILES + ' saved settings. Delete one that you do not need any more.')
    return this.keep([...others, { name, config: clean }])
  }

  deleteProfile(name) {
    const { profiles } = this.values, others = profiles.filter((p) => typeof name !== 'string' || !same(p.name, name.trim()))
    if (others.length === profiles.length) throw new UserError('no-profile', 'These settings do not exist any more.')
    return this.keep(others)
  }

  /** Whoever has pressed "Save" is told when it did not work. */
  async keep(profiles) {
    await this.update({ profiles })
    if (this.saveProblem) throw new UserError('not-saved', this.saveProblem.text + ' ' + this.saveProblem.fix)
  }

  /** Resolves when everything is on the disk. */
  flush() { return this.saving }
}

module.exports = { Settings, swapIn, patiently }
