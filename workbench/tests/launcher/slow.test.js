// Cases that mostly wait. They run at the same time.
'use strict'
const assert = require('node:assert/strict')
const { EXE, BUTTON, sleep, until, dialog, read, processesOf, freeze, thaw } = require('./bench.js')

module.exports = [
  ['the service never gets ready', async (t) => {
    t.mode('never-ready'); const l = t.start(await t.folder())
    const slow = await l.until('a first word', (w) => /This takes longer than usual/.test(w.body), 14000); assert.match(slow.all, /Poker service\nStarting/)
    const v = await l.until('the end of the patience', (w) => w.headline === 'The poker service did not start in time', 40000), log = l.log(), at = (what) => Date.parse(new RegExp('^(.{23})  ' + what, 'm').exec(log)[1].replace(' ', 'T'))
    const waited = (at('The service did not get ready in time') - at('Service started')) / 1000      // the check of the files before that takes long on a busy computer
    assert.ok(waited > 39.9 && waited < 43, waited + ' s'); assert.match(v.body, /ended after 40 seconds\. The PC may be very busy\./); assert.deepEqual(v.buttons, [BUTTON.retry, BUTTON.logs, BUTTON.repair, BUTTON.exit]); assert.equal(l.services().length, 1)
    assert.equal(processesOf(t.home).filter((p) => p.line.includes('node.exe')).length, 0)
    t.mode(''); await l.click('retry'); await l.ready(); await l.close(); assert.equal(await l.end(), 0)
    return waited.toFixed(1) + ' s'
  }],

  ['a running copy that does not answer', async (t) => {
    const folder = await t.folder(), first = t.start(folder); await first.ready()
    const hung = processesOf(folder).find((p) => p.line.includes(EXE)).id; freeze(hung)
    try {
      const no = t.start(folder), box = await dialog(folder, 7, 15000); assert.match(box.text, /already open, but it does not answer\.\n\nClick Yes to close it and start it again\.\nClick No to leave it as it is\./); assert.equal(await no.end(), 0)
      const yes = t.start(folder); await dialog(folder, 6, 15000)
      await until('the new one', 15000, () => yes.services().length === 2); await yes.ready(); assert.ok(!processesOf(folder).some((p) => p.id === hung)); await yes.close(); assert.equal(await yes.end(), 0)
    } finally { thaw(hung) }      // usually it has ended, as it should
  }],

  ['a flood of log lines', async (t) => {
    const l = t.start(await t.folder()); await l.ready(); const line = 'x'.repeat(99) + '\n'
    for (let i = 0; i < 5; i++) await l.request('POST', '/errors', line.repeat(10000))
    await sleep(500); const now = l.serviceLog().length, old = read(l.data + '/logs/service.old.log').length
    assert.ok(now <= 2 * 1024 * 1024 && old <= 2 * 1024 * 1024 && now + old > 2 * 1024 * 1024, now + ' and ' + old); await l.close(); assert.equal(await l.end(), 0)
  }],
]
module.exports.waiting = true
