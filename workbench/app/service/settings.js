// What the program remembers between two starts: settings.json in the data folder.
'use strict'
const fs = require('node:fs'), path = require('node:path')
const { setTimeout: delay } = require('node:timers/promises')
const { UserError } = require('./errors.js')

const PROFILES = 30, NAME = 40           // how many settings can be saved with a name, and how long a name can be
const VERSION = 2                        // of the file. 1: until 0.36, whose newest solver was 5.40
const KEPT = /^settings\.(not-opened|newer)-\d{4}-\d\d-\d\d(-\d+)?\.json$/      // an earlier file that was not replaced but kept: why, and since when
const TRIES = 6, BUSY = ['EPERM', 'EACCES', 'EBUSY']
const isObject = (x) => x !== null && typeof x === 'object' && !Array.isArray(x)
const isName = (x) => typeof x === 'string' && x === x.trim() && x !== '' && [...x].length <= NAME && !/\p{Cc}/u.test(x)
const same = (a, b) => a.normalize().toLowerCase() === b.normalize().toLowerCase()

/** Tries again for a moment: on Windows a virus scanner may hold a file. */
async function patiently(work) {
  for (let tries = 1; ; tries++) {
    try { return await work() } catch (e) {
      if (tries === TRIES || !BUSY.includes(e.code)) throw e
      await delay(60 * tries)
    }
  }
}
/** The same for the start of the program: everything waits, less than a second, because nothing can begin without it. */
function patientlySync(work) {
  for (let tries = 1; ; tries++) {
    try { return work() } catch (e) {
      if (tries === TRIES || !BUSY.includes(e.code)) throw e
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 60 * tries)
    }
  }
}

/** Writes a second file and swaps it in, so that a power cut leaves either the old or the new one. aside: the path under which the old one is kept; without it the old one is replaced. */
async function swapIn(file, text, aside = null) {
  const temporary = file + '.new', move = (from, to) => patiently(() => fs.promises.rename(from, to)); let moved = false
  try {
    const handle = await fs.promises.open(temporary, 'w')
    try { await handle.writeFile(text); await handle.sync() } finally { await handle.close() }
    if (aside) moved = await move(file, aside).then(() => true, (e) => { if (e.code !== 'ENOENT') throw e })
    await move(temporary, file)
  } catch (e) { if (moved) await move(aside, file).catch(() => {}); await fs.promises.unlink(temporary).catch(() => {}); throw e }
}

class Settings {
  /** o: { dir, defaults (config object), validateConfig (returns the clean config or throws), log } */
  constructor(o) {
    this.dir = o.dir; this.file = path.join(o.dir, 'settings.json'); this.damaged = path.join(o.dir, 'settings.damaged.json')
    this.log = o.log; this.valid = o.validateConfig; this.standard = () => ({ last: { ...o.defaults }, showCards: true, profiles: [] })
    this.values = this.standard()
    this.readProblem = null; this.saveProblem = null      // { text, fix } for the diagnostics
    this.news = {}                       // what the user has to know until the next game is started, also after a restart. solver: this program has changed it. kept: the name of an earlier file
    this.unread = null                   // the file is there but could not be opened: the changes that the user has made since then
    this.aside = null                    // the file must be kept under another name before a new one is written: 'not-opened', or 'newer' when a newer version has written it
    this.saving = Promise.resolve()
    this.load()
  }

  view() { const { last, showCards, profiles } = this.values; return { last: { ...last }, showCards, profiles: profiles.map((p) => ({ ...p })), notice: this.notice } }

  get problem() { return this.saveProblem || this.readProblem }

  /** The news in sentences, or null. */
  get notice() {
    const { solver, kept } = this.news, again = (what) => ' was kept as ' + path.join(this.dir, kept) + '. To use it again' + what + ', close this program, delete settings.json in the same folder and give the old file this name.'
    return [solver ? 'The table settings now use the new solver ' + solver + '. If you want to play with an older solver again, you can choose it there. Settings that you saved with a name were not changed.' : '',
      !kept ? '' : KEPT.exec(kept)[1] === 'newer' ? 'Your earlier settings were saved by a newer version of the program, and this version does not use what it does not know. The old file' + again(' with the newer version')
        : 'The file with your earlier settings could not be opened, so a new one was begun. The old file' + again('')].filter(Boolean).join(' ') || null
  }

  load() {
    let text
    try { text = patientlySync(() => fs.readFileSync(this.file, 'utf8')) } catch (e) {
      if (e.code === 'ENOENT') return
      this.log('The settings could not be opened: ' + e.code); this.unread = []
      this.readProblem = { text: 'The saved settings could not be opened, so the standard settings are used.',
        fix: 'The file was not changed, and it is read again before anything is saved. Close other programs that may be using it, then start this program again. If it happens again, restart the PC.' }
      return
    }
    if (this.take(text)) this.update({})      // written anew at once, so that whoever chooses 5.40 again keeps it
  }

  /** Takes over what stands in the file. Returns whether it comes from an earlier version and is whole. Nothing that stands there may stop the start: whatever goes wrong with it, the file counts as damaged. */
  take(text) {
    try {
      const saved = JSON.parse(text.replace(/^\uFEFF/, '')); if (isObject(saved)) return this.takeOver(saved)
    } catch (e) { if (!(e instanceof SyntaxError)) this.log('settings.json could not be taken over: ' + (e?.stack || e)) }
    this.values = this.standard(); this.news = {}; this.aside = null; this.setAside(); return false
  }

  takeOver(saved) {
    const v = typeof saved.v === 'number' ? saved.v : 0, older = v < VERSION, newer = v > VERSION; if (older && isObject(saved.last)) this.renew(saved.last)      // {"toString":1} cannot be compared with a number
    const wrong = [], lost = this.takeProfiles(saved.profiles)
    if (typeof saved.showCards === 'boolean') this.values.showCards = saved.showCards
    else if (saved.showCards !== undefined) wrong.push('showCards')
    if (isObject(saved.last)) wrong.push(...this.takeConfig(saved.last))
    else if (saved.last !== undefined) wrong.push('last')
    if (wrong.length) this.log('Settings that were not usable and got their standard value: ' + wrong.join(', '))
    if (lost) this.log('Settings with a name that were not usable and were left out: ' + lost)
    if (newer) { this.aside = 'newer'; this.log('settings.json was saved by a newer version of the program') } else if (!older && isObject(saved.news)) this.recall(saved.news)
    const told = newer ? [['Your settings were saved by a newer version of the program. What this version does not know got its standard value or was left out.', 'Look at the table settings before you press Start. The file is kept under another name before this version saves anything, so the newer version can use it again.']] : [...(wrong.length ? [['Some saved settings were not usable and got their standard value again.', 'Look at the table settings before you press Start. They are saved again when you start.']] : []),
      ...(lost ? [['Some of the settings that you saved with a name were damaged and were left out.', 'Look which names are missing in your list, and save those settings again.']] : [])]
    if (told.length) this.readProblem = { text: told.map(([text]) => text).join(' '), fix: told.map(([, fix]) => fix).join(' ') }
    return older && !told.length
  }

  /** What was told when the program was closed, and is still true. */
  recall({ solver, kept }) {
    if (solver === '5.41' && this.values.last.solver === solver) this.news.solver = solver
    if (typeof kept === 'string' && KEPT.test(kept) && fs.existsSync(path.join(this.dir, kept))) this.news.kept = kept
  }

  /** Settings of an earlier version: who has played with its newest solver goes on with the newest one. 5.39 was chosen on purpose and stays. */
  renew(last) {
    if (last.solver !== undefined && last.solver !== '5.40') return      // before 5.40 there was no choice, and nothing about it stands in the file
    last.solver = this.news.solver = '5.41'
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
    try { patientlySync(() => fs.renameSync(this.file, this.damaged)) } catch (e) { kept = false; this.log('The damaged settings file could not be renamed: ' + e.code) }
    this.log('settings.json was damaged. The standard settings are used.')
    this.readProblem = { text: 'The saved settings were damaged, so the standard settings are used.' + (kept ? ' The damaged file was kept as settings.damaged.json.' : ''),
      fix: 'Choose your table settings again; they are saved when you press Start. Settings that you saved with a name have to be saved again too.' }
  }

  /** One change by the user. last: a game was started with it, so there are no news any more. profiles: (list) -> the new list, or it throws a UserError */
  apply({ last, speed, showCards, profiles }) {
    const { values } = this
    if (isObject(last)) { values.last = { ...last }; this.news = {} }
    if (speed !== undefined) values.last = { ...values.last, speed }
    if (typeof showCards === 'boolean') values.showCards = showCards
    if (profiles) values.profiles = profiles(values.profiles)
  }

  update(changes) {
    const told = this.readProblem; this.apply(changes); this.unread?.push(changes)
    this.saving = this.saving.then(() => this.write()).then(() => { this.saveProblem = null; if (this.readProblem === told) this.readProblem = null }, (e) => {      // what was found only now has not been told yet
      this.log('The settings could not be saved: ' + (e.code || e.message))
      this.saveProblem = BUSY.includes(e.code) ? { text: 'Your settings could not be saved, because the file settings.json is protected or used by another program.', fix: 'Close other programs that may be using it. The program works, and it tries to save again at your next change. Until then the file stays as it is.' }
        : { text: 'Your settings could not be saved.', fix: 'Check that the disk is not full. The program works, but it will not remember your settings next time.' }
    })
    return this.saving
  }

  async write() {
    if (this.unread) await this.readAgain()
    const kept = this.aside && this.freeName(), place = kept && path.join(this.dir, kept), news = kept ? { ...this.news, kept } : this.news
    try { await swapIn(this.file, JSON.stringify({ v: VERSION, ...this.values, ...(Object.keys(news).length ? { news } : {}) }, null, 2) + '\n', place); this.unread = this.aside = null } finally {
      if (kept && fs.existsSync(place)) { this.unread = this.aside = null; this.news = { ...this.news, kept }; this.log('The earlier settings were kept as ' + kept) }
    }
  }

  /** Before a file that could not be opened would be replaced: what stands in it counts, and the changes of the user come on top. */
  async readAgain() {
    let text = null
    try { text = await patiently(() => fs.promises.readFile(this.file, 'utf8')) } catch (e) { if (e.code !== 'ENOENT') { this.aside = 'not-opened'; return } }
    const changes = this.unread; this.unread = this.aside = this.readProblem = null; this.news = {}; this.values = this.standard()
    if (text !== null) { this.log('The settings could be opened now'); this.take(text) }
    for (const change of changes) try { this.apply(change) } catch (e) { change.refused = e }
  }

  /** A name with the date of today that no other file has. */
  freeName() {
    const now = new Date(), two = (n) => String(n).padStart(2, '0'), name = 'settings.' + this.aside + '-' + now.getFullYear() + '-' + two(now.getMonth() + 1) + '-' + two(now.getDate())
    for (let n = 1; ; n++) { const file = name + (n > 1 ? '-' + n : '') + '.json'; if (!fs.existsSync(path.join(this.dir, file))) return file }
  }

  /** Saves settings under a name. The same name, also in other letters, replaces the earlier ones. */
  saveProfile(name, config) {
    if (!isName(name = typeof name === 'string' ? name.trim() : name)) throw new UserError('bad-name', 'Give the settings a name with 1 to ' + NAME + ' characters.')
    const clean = this.valid(config)
    return this.keep((list) => {
      const others = list.filter((p) => !same(p.name, name))
      if (others.length === PROFILES) throw new UserError('too-many', 'There is room for ' + PROFILES + ' saved settings. Delete one that you do not need any more.')
      return [...others, { name, config: clean }]
    })
  }

  deleteProfile(name) {
    return this.keep((list) => {
      const others = list.filter((p) => typeof name !== 'string' || !same(p.name, name.trim()))
      if (others.length === list.length) throw new UserError('no-profile', 'These settings do not exist any more.')
      return others
    })
  }

  /** Whoever has pressed "Save" is told when it did not work. */
  keep(profiles) {
    const change = { profiles }
    return this.update(change).then(() => {
      if (change.refused) throw change.refused
      if (this.saveProblem) throw new UserError('not-saved', this.saveProblem.text + ' ' + this.saveProblem.fix)
    })
  }

  /** Resolves when everything is on the disk. */
  flush() { return this.saving }
}

module.exports = { Settings, swapIn, patiently, patientlySync }
