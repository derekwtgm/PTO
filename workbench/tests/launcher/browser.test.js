// The dashboard window: which browser, how it is called, and what happens when it is closed. The browsers are stand-ins.
'use strict'
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { EXE, WIN, SLOWER, tools, place, sleep, until, win, wine, read, probe, registry, processesOf } = require('./bench.js')

const APPS = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\App Paths\\'
/** Installs a stand-in under the name of a browser. Its folder has a space and brackets, like the real ones. */
async function browser(t, name, { mode = '', works = true } = {}) {
  const folder = path.join(t.home, 'Program Files (x86)', name), exe = path.join(folder, name + '.exe'); fs.mkdirSync(folder, { recursive: true })
  if (works) place(path.join(tools, 'fake-browser.exe'), exe); else fs.writeFileSync(exe, 'no program')
  if (mode) fs.writeFileSync(exe + '.mode', mode)
  return { exe, calls: () => read(exe + '.log').split('\n').filter(Boolean).map((l) => ({ process: Number(l.slice(0, l.indexOf(' '))), line: l.slice(l.indexOf(' ') + 1) })), register: () => registry(t, APPS + name + '.exe', null, '"' + win(exe) + '"') }
}
const BESIDES = ' --no-first-run --no-default-browser-check --disable-component-update --disable-sync --disable-features=AutofillServerCommunication,AimEnabled,Prewarm'
/** How the launcher hands over the folder for the data of the browser: in quotes when there is a space in it. */
const store = (t, name) => { const a = '--user-data-dir=' + win(path.join(t.data, 'browser', name)); return ' ' + (a.includes(' ') ? '"' + a + '"' : a) }
const open = async () => (await probe('browsers')).json
const connected = (l) => l.until('the dashboard is there and the window out of the way', (w) => w.minimised && /Dashboard\nOpen/.test(w.all))

module.exports = [
  ['Microsoft Edge in a window of its own', async (t) => {
    const edge = await browser(t, 'msedge'), chrome = await browser(t, 'chrome'); await edge.register(); await chrome.register()
    const l = t.start(await t.folder(), []); await l.ready(); const v = await connected(l)
    assert.match(v.all, /Dashboard\nOpen in Microsoft Edge\n/); assert.equal(chrome.calls().length, 0)
    assert.deepEqual(l.received().map((m) => m.op || 'a dashboard'), ['hello', 'hotkey', 'a dashboard'], 'the first dashboard already knows whether the key works')
    const [call] = edge.calls(); assert.equal(edge.calls().length, 1)
    assert.equal(call.line, '"' + win(edge.exe) + '" --app=' + read(l.urlFile) + store(t, 'edge') + BESIDES)
    assert.doesNotMatch(BESIDES, /sandbox|web-security|certificate|isolation|safe-?browsing|background-networking|proxy|remote-debugging/i, 'every protection of the browser stays on')
    assert.deepEqual(await open(), [call.process]); assert.ok(!l.log().includes(l.url.hash.slice(1)), 'the address is in no log')
    await sleep(2700); assert.ok(!read(path.join(t.data, 'browser/dashboard.json')).includes('#') && JSON.parse(read(path.join(t.data, 'browser/dashboard.json'))).process === call.process)
    await l.state({ state: 'running', text: '10 tables playing', playing: true }); await l.close()
    assert.equal(await l.end(), 0); await until('its window is closed too', 3000, async () => !(await open()).length); assert.deepEqual(processesOf(t.home).map((p) => p.line), [])
  }],

  ['Google Chrome when Edge is missing or does not start', async (t) => {
    const chrome = await browser(t, 'chrome'); await chrome.register(); const folder = await t.folder()
    if (!WIN) {                                                                // Windows always has the real Edge
      const l = t.start(folder, []); await l.ready(); assert.match((await connected(l)).all, /Open in Google Chrome/)
      assert.ok(chrome.calls()[0].line.endsWith(store(t, 'chrome') + BESIDES)); await l.close(); await l.end(); fs.rmSync(l.urlFile)
    }
    const edge = await browser(t, 'msedge', { works: false }); await edge.register()
    const again = t.start(folder, []); await again.ready(); assert.match((await connected(again)).all, /Open in Google Chrome/); assert.match(again.log(), /Microsoft Edge did not start/)
    await again.close(); assert.equal(await again.end(), 0)
  }],

  ['the standard browser when neither is there, and none at all', async (t) => {
    if (WIN) return { skipped: 'Microsoft Edge and Google Chrome are installed here' }
    const other = await browser(t, 'other'), key = 'HKLM\\Software\\Classes\\http\\shell\\open\\command', before = /REG_\w+\s+(.*\S)/.exec((await wine('reg', ['query', key, '/ve'])).out)?.[1]
    await registry(t, key, null, '"' + win(other.exe) + '" "%1"'); if (before) t.after.unshift(() => wine('reg', ['add', key, '/ve', '/d', before, '/f']))     // Wine looks only here
    const l = t.start(await t.folder(), []); await l.ready(); const v = await connected(l); assert.match(v.all, /Open in your browser/)
    assert.ok(other.calls()[0].line.endsWith(' "' + read(l.urlFile) + '"')); await l.close(); assert.equal(await l.end(), 0)
    for (const id of await open()) await probe('close-browser', id)
    fs.rmSync(other.exe); fs.rmSync(l.urlFile)
    const none = t.start(path.join(t.home, 'EightMax Workbench'), []); await none.ready()
    const w = await none.until('the advice', (x) => x.headline === 'The dashboard did not open', 15000); assert.match(w.body, /Windows could not start a browser\. Install or repair Microsoft Edge or Google Chrome, then click Open dashboard\./)
    await none.close(); assert.equal(await none.end(), 0)
  }],

  ['the dashboard is closed and nothing plays', async (t) => {
    const edge = await browser(t, 'msedge'); await edge.register(); const l = t.start(await t.folder(), []); await l.ready(); await connected(l)
    const from = performance.now(); await probe('close-browser', edge.calls()[0].process); assert.equal(await l.end(9000), 0); const took = performance.now() - from
    assert.ok(took > 4900 && took < 7500 * SLOWER, took + ' ms'); assert.match(l.log(), /Closing: the dashboard was closed/); assert.deepEqual(processesOf(t.home).map((p) => p.line), [])
    return 'the program ended after ' + (took / 1000).toFixed(1) + ' s'
  }],

  ['the dashboard is closed during a session', async (t) => {
    const edge = await browser(t, 'msedge'); await edge.register(); const l = t.start(await t.folder(), []); await l.ready(); await connected(l)
    await l.state({ state: 'running', text: '10 tables playing', playing: true }); await probe('close-browser', edge.calls()[0].process)
    const v = await l.until('the question', (w) => !w.minimised && w.headline === 'Play is paused because the dashboard was closed', 8000)
    assert.match(v.body, /Click Open dashboard to go on with this session, or Exit to end it\./); assert.match(v.all, /Dashboard\nClosed/)
    await l.click('open'); await connected(l); assert.equal(edge.calls().length, 2)
    await l.click('open'); await sleep(1000); assert.equal(edge.calls().length, 2, 'an open dashboard is brought to the front, not opened twice')
    await l.close(); assert.equal(await l.end(), 0); await until('closed', 3000, async () => !(await open()).length)
  }],

  ['the service starts again under an open dashboard', async (t) => {
    const edge = await browser(t, 'msedge'); await edge.register(); const l = t.start(await t.folder(), []); await l.ready(); await connected(l); await l.crash()
    await until('the second start', 8000, () => l.services().length === 2)
    await l.until('told', (w) => !w.minimised && w.headline === 'The poker service was started again' && /Dashboard\nOpen/.test(w.all)); await sleep(1500)
    assert.equal(edge.calls().length, 1, 'the same window goes on'); await l.close(); assert.equal(await l.end(), 0)
  }],

  ['the window of a launcher that was ended by force', async (t) => {
    const edge = await browser(t, 'msedge'); await edge.register(); const folder = await t.folder(), l = t.start(folder, []); await l.ready(); await connected(l); await sleep(2600)
    process.kill(processesOf(folder).find((p) => p.line.includes(EXE)).id, 'SIGKILL'); await l.ended; assert.equal((await open()).length, 1, 'the browser is still there'); fs.rmSync(l.urlFile)
    const next = t.start(folder, []); await next.ready(); await connected(next); assert.equal(edge.calls().length, 2); assert.deepEqual(await open(), [edge.calls()[1].process], 'the dead window is gone')
    await next.close(); assert.equal(await next.end(), 0)
  }],

  ['a browser that shows nothing', async (t) => {
    const edge = await browser(t, 'msedge', { mode: 'silent' }), chrome = await browser(t, 'chrome'); await edge.register(); await chrome.register()
    const l = t.start(await t.folder(), []); await l.ready()
    const v = await l.until('the advice', (w) => !w.minimised && w.headline === 'The dashboard did not open', 26000); assert.match(v.body, /Click Open dashboard to try again/)
    await l.click('open'); await connected(l); assert.equal(chrome.calls().length, 1, 'then the next browser gets its turn'); await l.close(); assert.equal(await l.end(), 0)
  }],
]
