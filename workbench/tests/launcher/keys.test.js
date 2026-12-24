// Everything that needs the keyboard of the virtual screen for itself.
'use strict'
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { BUTTON, sleep, until, read, probeStart, type, processesOf } = require('./bench.js')

const running = async (t) => { const folder = await t.folder(), l = t.start(folder); await l.ready(); return l }
const focus = (w) => w.shown.find((p) => p.focus)?.id

module.exports = [
  ['the Exit button, the Enter key and the Tab key', async (t) => {
    const l = await running(t), at = async (id) => l.until('the keyboard is on ' + id, (w) => focus(w) === BUTTON[id], 3000)
    await at('open'); type('Tab'); await at('emergency'); type('Tab', 'Tab'); await at('exit'); type('Tab'); await at('open'); type('Shift_L+Tab'); await at('exit'); type('Left'); await at('repair'); type('Right'); await at('exit')
    type('c', 'x', 'e', 'o'); await sleep(700); assert.equal(l.code, undefined); assert.ok(!/click|Emergency stop/.test(l.log()) && l.log().match(/Files: /g).length === 1, 'a letter alone does nothing')
    type('Alt_L+c'); await until('Alt with a letter works', 5000, () => l.log().match(/Files: /g).length === 2)
    await at('open')                    // the pressed button was switched off during the check, so the keyboard went to the gold one
    type('Shift_L+Tab'); await at('exit'); type('Return')
    assert.equal(await l.end(), 0); assert.match(l.log(), /Closing: the user clicked Exit/); assert.deepEqual(processesOf(t.home), [])
  }],

  ['emergency stop with Ctrl + Alt + F12 while another window is in front', async (t) => {
    const l = await running(t); await l.state({ state: 'running', text: '3 tables playing', playing: true })
    const drop = await l.dashboard(); await l.until('playing', (w) => w.headline === '3 tables playing')
    const other = await probeStart('front', 6000); await l.until('behind', (w) => !w.front)
    type('a', 'Control_L+Alt_L+F12')
    await until('the message', 5000, () => l.received('emergency').length === 1); assert.equal(l.received('emergency')[0].source, 'hotkey')
    const v = await l.until('the window shows it', (w) => !w.minimised && w.headline === 'Emergency stop: all play has stopped'); assert.ok(!v.front, 'visible, but the user keeps typing where he was')
    // Windows sends typed text to the window in front. Wine without a window manager sends it to the window that was shown
    // last, so the text itself proves nothing here; that a stray letter does no harm can be tested.
    type('Escape', 'x', 'c'); await other.ended; assert.equal(l.code, undefined); assert.equal(l.log().match(/Files: /g).length, 1)
    drop()
    assert.equal(await l.end(9000), 0, 'the dashboard is closed and nothing plays: the program ends')
  }],

  ['Ctrl + Alt + F12 when the program that owned it has ended', async (t) => {
    const owner = async () => { const other = await probeStart('own-key', 60000), free = async () => { other.child.kill('SIGKILL'); await other.ended; await sleep(500) }; t.after.push(free); assert.equal(other.first, '1'); return free }
    const told = (l) => l.received('hotkey').map((m) => m.works), play = { state: 'running', text: '3 tables playing', playing: true }, works = /Ctrl \+ Alt \+ F12 stops all play/
    let free = await owner(); const l = await running(t), drop = await l.dashboard(); await l.until('out of the way, although the key does not work', (w) => w.minimised && /Another program uses Ctrl \+ Alt \+ F12/.test(w.all))
    await l.state(play); type('Control_L+Alt_L+F12'); await sleep(500); assert.deepEqual([told(l), l.received('emergency')], [[false], []])
    await l.state({ state: 'stopped', text: 'Stopped', playing: false }); await free(); assert.deepEqual(told(l), [false], 'nothing has happened yet that makes it try again')
    await l.state(play); await l.until('it tries again when a session starts', (w) => w.minimised && works.test(w.all)); assert.deepEqual(told(l), [false, true])
    type('Control_L+Alt_L+F12'); await l.until('play has stopped', (w) => !w.minimised && w.headline === 'Emergency stop: all play has stopped'); assert.deepEqual(l.received('emergency'), [{ op: 'emergency', source: 'hotkey' }])
    drop(); await l.close(); assert.equal(await l.end(), 0)

    free = await owner(); const options = { data: path.join(t.home, 'other data') }, again = t.start(l.folder, undefined, options); await again.ready()
    const front = await probeStart('front', 20000); await again.until('behind', (w) => !w.front); await free(); assert.deepEqual(told(again), [false])
    assert.equal(await t.start(l.folder, undefined, options).end(), 0)               // a second start brings the window to the front
    await again.until('it tries again when the window is used', (w) => w.front && works.test(w.all)); assert.deepEqual(told(again), [false, true]); front.child.kill('SIGKILL'); await again.close(); assert.equal(await again.end(), 0)
  }],

  ['a file problem during play does not come to the front', async (t) => {
    const l = await running(t), solver = path.join(l.folder, 'app/solver/mwcli.exe'), other = await probeStart('front', 20000); await l.state({ state: 'running', text: '3 tables playing', playing: true }); await l.until('behind another window', (w) => !w.front && !w.minimised)
    fs.rmSync(solver); await l.say({ ev: 'request', what: 'check-files' }); const v = await l.until('it says what is wrong', (w) => w.headline === 'A program file is missing or damaged'); assert.ok(!v.front)
    await l.say({ ev: 'request', what: 'repair-files' }); const w = await l.until('all is well again', (x) => x.headline === 'Ready' && x.all.includes('Repaired.')); assert.ok(!w.front && fs.existsSync(solver))
    other.child.kill('SIGKILL'); await l.close(); assert.equal(await l.end(), 0)
  }],

  ['a second start', async (t) => {
    const folder = await t.folder(), first = t.start(folder); await first.ready()
    const close = await first.dashboard(); await first.state({ state: 'paused' }); close(); await first.until('shown', (w) => /paused because the dashboard was closed/.test(w.headline), 8000)
    const other = await probeStart('front', 4000); await first.until('behind', (w) => !w.front)
    const second = t.start(folder); assert.equal(await second.end(), 0); assert.equal(first.code, undefined)
    await first.until('in front again', (w) => w.front, 4000); assert.equal(first.services().length, 1); assert.equal(read(second.urlFile), ''); await other.ended
    await first.close(); assert.equal(await first.end(), 0)
    return 'the second one ended after ' + Math.round(second.lasted) + ' ms'
  }],
]
