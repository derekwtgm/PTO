'use strict'
// The window of the app while the long run plays: its real page in a real browser that nobody sees, Microsoft Edge on Windows and Chromium on Linux. It draws all tables the whole time, as it does for
// a user, so the processor time it takes is part of the run. About once a minute it is asked what it shows and what it needs: a page that needs more and more would be noticed nowhere else.
const { browser } = require('../windows/native.js'), { wait } = require('./stability-host.js')

const PATIENCE = 15000, SIZE = { width: 1920, height: 1080 }, OTHERS = ['performance', 'history', 'library', 'platform', 'study', 'repair', 'help'], MIB = 2 ** 20, one = (x) => Math.round(x * 10) / 10
/** What the page shows: the words beside "Simulator", and which hands the tables play. */
const shown = () => ({ says: document.querySelector('#s-play dd span')?.textContent ?? 'nothing', hands: [...document.querySelectorAll('#grid .table-hand')].map((x) => x.textContent).join(' ') })
/** A page that does not answer at all must not hold up the run. */
const within = (ms, promise, what) => { let timer; return Promise.race([promise, new Promise((_, no) => { timer = setTimeout(() => no(new Error(what + ' within ' + Math.round(ms / 1000) + ' s')), ms) })]).finally(() => clearTimeout(timer)) }

class Window {
  #browser = null; #page = null; #its = null; #whole = null; #address = null; #opened = 0; #looks = 0
  faults = []; name = null
  get page() { return this.#page }

  /** slower: everything may take so many times as long. size(pids): the memory of these processes, or null when nobody can say it here. */
  constructor({ slower = 1, size = async () => null } = {}) { this.patience = PATIENCE * slower; this.size = size }

  async open() {
    this.#browser = await within(60000, browser({ handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false }), 'the browser did not start');      // how the run is stopped is a matter of the run
     this.name = (process.platform === 'win32' ? 'Microsoft Edge ' : 'Chromium ') + this.#browser.version(); this.#whole = await this.#browser.newBrowserCDPSession()
    const page = this.#page = await (await this.#browser.newContext({ viewport: SIZE })).newPage(); page.setDefaultTimeout(this.patience); page.on('pageerror', (e) => this.faults.push('an error in the page: ' + e.message.slice(0, 300))); page.on('crash', () => this.faults.push('the page crashed'))
  }

  /** The app is at this address now. A new one: the page is opened there, as after a double-click on the app. The same one as before: the page has to find back to the app by itself. */
  async at(address) {
    if (address === this.#address) return
    await this.#page.goto(address); this.#address = address; this.#opened = Date.now(); await this.#its?.detach().catch(() => {}); this.#its = await this.#page.context().newCDPSession(this.#page); await this.#its.send('Performance.enable')
  }
  /** The window is closed; at() opens it again. */
  async away() { this.#address = null; await this.#page.goto('about:blank') }

  /**
   * Opens one of the other pages for a moment, as somebody does who looks around, and goes back to the tables. Then: what the page shows, and what it needs after unused memory was given
   * back. words(): what the app itself says at this moment. right: the page says the same, and the hands at its tables change, which they do several times a second; a page that has
   * stopped drawing would show the same ones for ever.
   */
  async look(words) {
    await this.#page.click('#t-' + OTHERS[this.#looks++ % OTHERS.length]); await wait(2000); await this.#page.click('#t-play')
    const ask = () => within(this.patience, this.#page.evaluate(shown), 'the page gave no answer'), end = performance.now() + this.patience, before = await ask(); let now = before, told = await words()
    while (performance.now() < end && (now.says !== told || now.hands === before.hands)) { await wait(250); now = await ask(); told = await words() }
    await within(this.patience, this.#its.send('HeapProfiler.collectGarbage'), 'the page did not give back its unused memory'); const { metrics } = await this.#its.send('Performance.getMetrics'), of = (name) => metrics.find((x) => x.name === name)?.value ?? 0
    const { processInfo } = await this.#whole.send('SystemInfo.getProcessInfo'), size = await this.size(processInfo.map((x) => x.id))
    return { opened: this.#opened, right: now.says === told && now.hands !== before.hands, ...(now.says === told ? {} : { says: now.says, told }), heapMB: one(of('JSHeapUsedSize') / MIB), elements: of('Nodes'), listeners: of('JSEventListeners'), cpuS: one(processInfo.reduce((n, x) => n + x.cpuTime, 0)), ...(size || {}), ...(this.faults.length ? { faults: this.faults.splice(0) } : {}) }
  }

  async close() { const b = this.#browser; this.#browser = null; if (b) await within(10000, b.close(), 'the browser did not end').catch(() => {}) }
}

module.exports = { Window }
