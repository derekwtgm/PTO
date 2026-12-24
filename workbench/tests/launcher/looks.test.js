// Every state of the window at 100, 150, 200 and 300 % scaling: everything visible is inside the window, nothing lies on
// top of something else, and the keyboard is on the main button. With --shots <folder> it also takes pictures to look at.
'use strict'
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { execFileSync } = require('node:child_process')
const bench = require('./bench.js'), { EXE, BUTTON, SCREEN, template, sleep, until, win, wine, probe, probeStart } = bench

const inside = (a, b) => a[0] >= b[0] && a[1] >= b[1] && a[2] <= b[2] && a[3] <= b[3]
const apart = (a, b) => a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1]

/** Looks at the window in all scalings. `main` is the button that has the keyboard. */
async function look(l, name, main, scalings = [96, 144, 192, 288]) {
  const key = name === 'zip' ? 'Incomplete' : l.key, process_ = (await l.view(key)).process
  for (const dpi of scalings) {
    await probe('dpi', process_, dpi)
    await sleep(250)
    const v = await l.view(key), where = name + ' at ' + dpi, client = [0, 0, ...v.client]
    assert.ok(v.visible && !v.minimised, where)
    for (const p of v.shown) { assert.ok(inside(p.rect, client), where + ': outside: ' + p.text); assert.ok(p.rect[2] > p.rect[0] && p.rect[3] > p.rect[1], where + ': no size: ' + p.text) }
    // The buttons have a margin of 4 for the frame of the keyboard focus. These margins may touch.
    const margin = Math.round(dpi / 24), solid = v.shown.map((p) => (p.id ? [p.rect[0] + margin, p.rect[1] + margin, p.rect[2] - margin, p.rect[3] - margin] : p.rect))
    solid.forEach((a, i) => solid.slice(0, i).forEach((b, k) => assert.ok(apart(a, b), where + ': "' + v.shown[i].text + '" lies on "' + v.shown[k].text + '"')))
    if (main) assert.equal(v.shown.find((p) => p.focus)?.id, BUTTON[main], where + ': the keyboard')
    if (bench.shots) {
      const [x, y, right, bottom] = v.rect, file = path.join(bench.shots, name + '-' + dpi + '.png')
      execFileSync('import', ['-display', SCREEN, '-window', 'root', '-crop', (right - x) + 'x' + (bottom - y) + '+' + x + '+' + y, '+repage', file])
    }
  }
}
const finish = async (l) => { await l.close(); assert.equal(await l.end(9000), 0) }
const running = async (t, args) => { const l = t.start(await t.folder(), args); await l.ready(); return l }

module.exports = [
  ['zip', async (t) => { const folder = path.join(t.home, 'zip'); fs.mkdirSync(folder); fs.linkSync(path.join(template, EXE), path.join(folder, EXE)); const l = t.start(folder, []); await until('the message', 8000, () => l.view('Incomplete')); await look(l, 'zip', 'exit') }],

  ['ready, playing, emergency stop, closed in play', async (t) => {
    const l = await running(t); await l.until('ready', (w) => w.headline === 'Ready'); await look(l, 'ready', 'open')
    const close = await l.dashboard(); await l.state({ state: 'running', text: '10 tables playing', playing: true }); await l.until('playing', (w) => w.headline === '10 tables playing')
    const again = t.start(l.folder); assert.equal(await again.end(), 0); await look(l, 'playing', 'open')                              // the second start brings the window back
    close(); await l.until('closed', (w) => /paused because the dashboard was closed/.test(w.headline), 8000); await look(l, 'closed-in-play', 'open')
    await l.click('emergency'); await l.until('stopped', (w) => /all play has stopped/.test(w.headline)); await look(l, 'emergency', null); await finish(l)
  }],

  ['starting, stopping again and again', async (t) => {
    t.mode('never-ready'); const l = t.start(await t.folder()); await l.until('starting', (w) => w.headline === 'Starting the poker service'); await look(l, 'starting', null, [96])
    await l.until('slow', (w) => /longer than usual/.test(w.body), 12000); await look(l, 'slow', null); await finish(l)
    t.mode('crash-once'); fs.rmSync(path.join(t.data, 'fake-service.jsonl')); const once = t.start(l.folder); await once.until('started again', (w) => w.headline === 'The poker service was started again', 15000); await look(once, 'restarted', 'open')
    t.mode('crash-always'); await once.crash(); await once.until('giving up', (w) => w.headline === 'The poker service keeps stopping', 30000); await look(once, 'keeps-stopping', 'retry'); await finish(once)
  }],

  ['the service cannot start, or hears nothing', async (t) => {
    t.mode('fatal'); const l = t.start(await t.folder()); await l.until('the reason', (w) => w.headline === 'The poker service cannot start', 20000); await look(l, 'cannot-start', 'retry')
    t.mode('deaf'); await l.click('retry'); await l.ready(); await l.state({ state: 'running', text: '3 tables playing', playing: true }); await l.click('emergency'); await l.until('forced', (w) => /ended by force/.test(w.body), 6000); await look(l, 'emergency-forced', 'retry')
    await l.click('retry'); await l.until('running', (w) => w.all.includes('Poker service\nRunning'), 15000); await l.close(); await l.until('closing', (w) => w.headline === 'Closing EightMax Workbench'); await look(l, 'closing', null, [192]); assert.equal(await l.end(9000), 0)
  }],

  ['damaged files', async (t) => {
    const folder = await t.folder(); fs.rmSync(path.join(folder, 'app'), { recursive: true }); const l = t.start(folder); await l.until('repairing', (w) => /Restoring/.test(w.all)); await look(l, 'repairing', null, [96]); await l.ready(); await look(l, 'repaired', 'open'); await finish(l)
    fs.renameSync(path.join(folder, 'repair.dat'), path.join(t.home, 'kept')); fs.rmSync(path.join(folder, 'User Manual.pdf')); fs.rmSync(l.urlFile); const some = t.start(folder); await some.ready(); await some.until('told', (w) => /missing or changed/.test(w.body)); await look(some, 'manual-missing', 'open'); await finish(some)
    fs.rmSync(path.join(folder, 'app/service/main.js')); const bad = t.start(folder); await bad.until('bad', (w) => w.headline === 'Some program files are missing or damaged'); await look(bad, 'files-bad', 'repair'); await finish(bad)
  }],

  ['a file taken away by the virus scanner', async (t) => {
    const folder = await t.folder(), solver = path.join(folder, 'app/solver/mwcli.exe'); fs.rmSync(solver); const scanner = await probeStart('eat', win(solver), 5000), l = t.start(folder)
    await l.until('the explanation', (w) => /probably removed/.test(w.headline)); await look(l, 'antivirus', 'security'); await scanner.ended; await l.click('repair'); await l.ready()
    const close = await l.dashboard(); fs.rmSync(solver); const again = await probeStart('eat', win(solver), 6000); await l.say({ ev: 'request', what: 'repair-files' }); await l.until('told', (w) => /probably removed/.test(w.headline), 8000)
    const second = t.start(folder); await second.end(); await look(l, 'antivirus-running', 'security'); close(); await again.ended; assert.equal(await l.end(9000), 0)
  }],

  ['a small screen with large letters', async (t) => {
    // 1600 x 1300 points at 400 % leave as little room as 400 x 325 at 100 %.
    const folder = await t.folder(), solver = path.join(folder, 'app/solver/mwcli.exe'); fs.rmSync(solver); const scanner = await probeStart('eat', win(solver), 5000), l = t.start(folder)
    await l.until('the explanation', (w) => /probably removed/.test(w.headline)); await look(l, 'small-screen', 'security', [384]); const v = await l.view(); assert.ok(inside(v.rect, [0, 0, 1600, 1300]), JSON.stringify(v.rect)); await scanner.ended; await finish(l)
  }],
]
