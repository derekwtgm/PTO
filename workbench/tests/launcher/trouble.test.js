// The launcher with a fake service that misbehaves.
'use strict'
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { EXE, BUTTON, SLOWER, template, sleep, until, win, sha256, read, probe, probeStart, type, processesOf, memoryOf } = require('./bench.js')

const gone = async (t, l) => { await sleep(100); assert.deepEqual(processesOf(t.home).map((p) => p.line), [], 'no process is left'); assert.ok(!l.log().includes(l.url.hash.slice(1)) && !l.serviceLog().includes(l.url.hash.slice(1)), 'the secret is in no log') }
const running = async (t, options) => { const folder = await t.folder(), l = t.start(folder, ['--no-browser'], options); await l.ready(); return l }

module.exports = [
  ['the service stops again and again', async (t) => {
    t.mode('crash-ready')
    const l = await running(t)
    const v = await l.until('giving up', (w) => w.headline === 'The poker service keeps stopping', 30000)
    assert.equal(l.services().length, 4, 'one start and three more'); assert.deepEqual(v.buttons, [BUTTON.retry, BUTTON.logs, BUTTON.repair, BUTTON.exit])
    await sleep(1500); assert.equal(l.services().length, 4, 'and no more by itself')
    t.mode(''); await l.click('retry')
    await l.until('running after Try again', (w) => w.all.includes('Poker service\nRunning'), 15000)
    assert.equal(l.services().length, 5); assert.equal(l.services()[4].hello.port, l.services()[3].hello.port)
    await l.click('exit'); assert.equal(await l.end(), 0); await gone(t, l)
  }],

  ['garbage and endless lines from the service', async (t) => {
    t.mode('garbage')
    const l = await running(t)
    const v = await l.until('the window is ready', (w) => w.headline === 'Ready')
    assert.ok(v); assert.equal(l.services().length, 1)
    for (let i = 0; i < 10; i++) await l.say('{"ev":"status","state":"dancing","text":"' + 'x'.repeat(500) + '","dashboards":0}\nnonsense\n'.repeat(500))
    await l.say('z'.repeat(5e6)); await l.say('\n{"ev":"status","state":"stopped","text":"Fine\\n again \\u202e","dashboards":1,"playing":false}\n')
    const after = await l.until('messages still arrive', (w) => w.headline === 'Fine again')
    const memory = memoryOf(processesOf(l.folder).find((p) => p.line.includes(EXE)).id)
    assert.ok(memory < 120, memory + ' MB'); assert.ok(after && l.log().length < 6000, 'the log stays short: ' + l.log().length)
    await l.close(); assert.equal(await l.end(), 0); assert.match(l.log(), /Ignored from the service: \d+ unknown lines, 3 lines that were too long/); await gone(t, l)
    return memory + ' MB of memory afterwards'
  }],

  ['the service says why it cannot go on', async (t) => {
    t.mode('fatal'); const l = t.start(await t.folder())
    const v = await l.until('the reason', (w) => w.headline === 'The poker service cannot start', 20000)
    assert.match(v.body, /^The data folder cannot be used\. Restart the PC\./); assert.equal(l.services().length, 4)
    t.mode('fatal-stays'); await l.click('retry')                            // it says so, but does not end by itself
    await until('it is ended', 10000, () => /The service gave up but did not end/.test(l.log()))
    t.mode(''); await l.ready(); await l.click('exit'); assert.equal(await l.end(), 0); await gone(t, l)
  }],

  ['the port is taken after a restart', async (t) => {
    t.mode('port-taken')
    const l = await running(t), first = read(l.urlFile); await l.crash()
    await until('a new address', 15000, () => read(l.urlFile) !== first && l.services().length === 3)
    assert.deepEqual(l.services().map((s) => s.hello.port), [0, Number(new URL(first).port), 0]); assert.equal(new URL(read(l.urlFile)).hash, new URL(first).hash)
    await l.click('exit'); assert.equal(await l.end(), 0)
  }],

  ['a service that hears nothing any more', async (t) => {
    t.mode('deaf'); const l = await running(t); await l.state({ state: 'running', text: '3 tables playing', playing: true })
    await l.click('emergency')
    await l.until('ended by force', (w) => w.headline === 'Emergency stop: all play has stopped' && /did not answer, so it was ended by force/.test(w.body), 6000)
    assert.equal(processesOf(t.home).filter((p) => p.line.includes('node.exe')).length, 0); assert.equal(l.services().length, 1, 'no restart by itself')
    await l.click('retry'); await until('started', 15000, () => l.services().length === 2); await l.until('running', (w) => w.all.includes('Poker service\nRunning'))
    const from = performance.now(); await l.click('exit'); assert.equal(await l.end(9000), 0); const took = performance.now() - from
    assert.ok(took > 3500 && took < 6000, took + ' ms'); await gone(t, { ...l, url: l.url, log: () => l.log(), serviceLog: () => l.serviceLog() })
    return 'closed after ' + Math.round(took) + ' ms'
  }],

  ['a file that disappears behind a running check', async (t) => {
    const l = await running(t), page = path.join(l.folder, 'app/ui/index.html'), results = () => l.received('files').map((m) => m.result)
    t.replace(page, fs.readFileSync(page)); const busy = await probeStart('hold', win(page), 20000)                 // the last file of the list, so the solver has already been looked at
    await l.click('repair'); await until('it is past the solver', 9000, () => results().at(-1)?.state === 'repairing')
    fs.rmSync(path.join(l.folder, 'app/solver/mwcli.exe')); await l.say({ ev: 'request', what: 'check-files' }); busy.child.kill('SIGKILL')
    await until('the service is told in the end', 9000, () => results().at(-1).problems.some((p) => p.path === 'app/solver/mwcli.exe' && p.problem === 'missing'))
    assert.equal(results().filter((r) => r.state === 'done').length, 2); await l.until('and so is the user', (w) => w.headline === 'A program file is missing or damaged'); await l.close(); assert.equal(await l.end(), 0)
  }],

  ['a file that cannot stay, asked for again and again', async (t) => {
    const l = await running(t), solver = path.join(l.folder, 'app/solver/mwcli.exe'); fs.rmSync(solver)
    const scanner = await probeStart('eat', win(solver), 12000 * SLOWER)      // longer than one round can take
    for (let i = 1; i <= 6; i++) {
      await l.say({ ev: 'request', what: 'repair-files' })
      await until('answer ' + i, 9000, () => l.received('files').filter((m) => m.result.state === 'done').length === i); await sleep(1050)
    }
    const v = await l.view(); assert.equal(v.headline, 'Windows Security probably removed a program file'); assert.match(v.body, /^It concerns the poker solver \(mwcli\.exe\)\. The file was restored, but it was taken away again at once\./)
    const [, eaten] = await scanner.ended; assert.equal(eaten, '6', 'every press of "Repair files" repairs once, and nothing repairs by itself')
    await l.click('exit'); assert.equal(await l.end(), 0)
  }],
]
