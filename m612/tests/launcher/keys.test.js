// Everything that needs the keyboard of the virtual screen for itself.
'use strict'
const assert = require('node:assert/strict')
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
    const v = await l.until('the window shows it', (w) => w.headline === 'Emergency stop: all play has stopped'); assert.ok(!v.minimised && !v.front, 'visible, but the user keeps typing where he was')
    // Windows sends typed text to the window in front. Wine without a window manager sends it to the window that was shown
    // last, so the text itself proves nothing here; that a stray letter does no harm can be tested.
    type('Escape', 'x', 'c'); await other.ended; assert.equal(l.code, undefined); assert.equal(l.log().match(/Files: /g).length, 1)
    drop()
    assert.equal(await l.end(9000), 0, 'the dashboard is closed and nothing plays: the program ends')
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
