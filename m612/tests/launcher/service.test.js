// The launcher with its window and a fake service: start, restarts, emergency stop, exit. No browser here.
'use strict'
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { EXE, BUTTON, template, sleep, until, win, read, probeStart, processesOf } = require('./bench.js')

const gone = async (t, l) => { await sleep(100); assert.deepEqual(processesOf(t.home).map((p) => p.line), [], 'no process is left'); assert.ok(!l.log().includes(l.url.hash.slice(1)) && !l.serviceLog().includes(l.url.hash.slice(1)), 'the secret is in no log') }
const running = async (t, options) => { const folder = await t.folder(), l = t.start(folder, ['--no-browser'], options); await l.ready(); return l }

module.exports = [
  ['a normal start and a clean end', async (t) => {
    const l = await running(t, { env: { NODE_OPTIONS: '--no-such-option', NODE_PATH: '/x', OPENSSL_CONF: 'x' } }), ready = Math.round(performance.now() - l.began)
    assert.match(read(l.urlFile), /^http:\/\/127\.0\.0\.1:\d+\/#[0-9a-f]{64}$/)
    const [s] = l.services()
    assert.deepEqual([s.hello.op, s.hello.v, s.hello.port, s.hello.restarted, s.hello.data], ['hello', 1, 0, 0, win(t.data)])
    assert.equal(s.hello.token, l.url.hash.slice(1)); assert.equal(s.hello.files.ok, true); assert.equal(s.hello.files.count, 12)
    assert.deepEqual(s.argv, [win(path.join(l.folder, 'app/runtime/node.exe')), win(path.join(l.folder, 'app/service/main.js')), '--launcher'])
    assert.equal(s.cwd, win(t.data)); assert.deepEqual(s.env, [])
    const v = await l.until('the window is ready', (w) => w.headline === 'Ready')
    assert.equal(v.title, 'EightMax Workbench'); assert.deepEqual(v.buttons, [BUTTON.open, BUTTON.emergency, BUTTON.repair, BUTTON.exit])
    assert.match(v.all, /Program folder\n.*\nProgram files\nAll 12 program files are complete\.\nPoker service\nRunning\nDashboard\nNot opened yet\nEmergency key\nCtrl \+ Alt \+ F12 stops all play/)
    const from = performance.now(); await l.close()
    assert.equal(await l.end(), 0); const took = Math.round(performance.now() - from)
    assert.deepEqual(l.received().map((m) => m.op), ['hello', 'quit']); assert.match(l.serviceLog(), /fake service: started\n.*exit 0/s); await gone(t, l)
    return 'ready after ' + ready + ' ms, closed in ' + took + ' ms'
  }],

  ['the service stops once', async (t) => {
    t.mode('crash-once')
    const l = await running(t), first = new URL(read(l.urlFile))
    await until('the second start', 15000, () => l.services().length === 2)
    const v = await l.until('running again', (w) => w.headline === 'The poker service was started again')
    assert.match(v.body, /ended unexpectedly, so play has stopped\. Hands that were finished are saved/)
    const [a, b] = l.services().map((s) => s.hello)
    assert.equal(a.token, b.token); assert.equal(b.port, Number(first.port)); assert.equal(b.restarted, 1); assert.equal(read(l.urlFile), first.href)
    await l.click('exit'); assert.equal(await l.end(), 0); await gone(t, l)
  }],

  ['program files disappear while it runs', async (t) => {
    const l = await running(t); fs.rmSync(path.join(l.folder, 'app/service/main.js')); fs.rmSync(path.join(l.folder, 'app/ui/app.js'))
    await l.crash(1); await until('started again', 15000, () => l.services().length === 2)
    assert.deepEqual(l.services()[1].hello.files.restored, ['app/service/main.js', 'app/ui/app.js'], 'repaired on the way')
    const page = path.join(l.folder, 'app/ui/app.js'), wrong = 'someone else wrote this'
    await until('ready again', 5000, () => l.request('GET', '/received').catch(() => null))
    t.replace(page, wrong); await l.say({ ev: 'request', what: 'check-files' })
    await until('the answer', 8000, () => l.received('files').some((m) => m.result.state === 'done' && !m.result.ok))
    assert.equal(read(page), wrong, 'checking changes nothing'); assert.deepEqual(l.received('files').at(-1).result.problems.map((p) => [p.path, p.problem]), [['app/ui/app.js', 'changed']])
    await l.until('the window says so', (w) => /1 of 12 program files is missing or changed\. Click Check & repair\./.test(w.body))
    await sleep(1000); await l.say({ ev: 'request', what: 'repair-files' })
    await until('repaired', 8000, () => l.received('files').some((m) => m.result.state === 'done' && m.result.restored.length === 1))
    assert.equal(read(page), read(path.join(template, 'app/ui/app.js'))); assert.ok(l.received('files').some((m) => m.result.state === 'repairing') && l.received('files').some((m) => m.result.state === 'checking'), 'progress is told')
    await l.click('exit'); assert.equal(await l.end(), 0)
  }],

  ['emergency stop with the button', async (t) => {
    const l = await running(t); await l.state({ state: 'running', text: '3 tables playing', playing: true })
    await l.until('playing', (w) => w.all.includes('Poker service\nRunning')); await l.click('emergency')
    const v = await l.until('stopped', (w) => w.headline === 'Emergency stop: all play has stopped')
    assert.deepEqual(l.received('emergency'), [{ op: 'emergency', source: 'launcher' }]); assert.match(v.body, /reset the emergency stop there/); assert.match(l.log(), /Emergency stop confirmed/)
    await l.click('exit'); assert.equal(await l.end(), 0)
  }],

  ['the emergency key belongs to another program', async (t) => {
    const other = await probeStart('own-key', 6000); assert.equal(other.first, '1')
    const l = await running(t), v = await l.view()
    assert.match(v.all, /Another program uses Ctrl \+ Alt \+ F12\. Use the red button\./)
    other.child.kill('SIGKILL'); await other.ended; await l.close(); assert.equal(await l.end(), 0)
  }],

  ['the launcher is ended by force', async (t) => {
    const l = await running(t); assert.ok(processesOf(t.home).some((p) => p.line.includes('node.exe')))
    process.kill(processesOf(t.home).find((p) => p.line.includes(EXE)).id, 'SIGKILL')
    await until('the service is gone too', 5000, () => !processesOf(t.home).length)
  }],

  ['exit from the dashboard, and unknown or repeated wishes', async (t) => {
    const l = await running(t)
    for (const what of ['format-disk', '', 'EXIT', 'x'.repeat(5000), 'check-files ']) await l.say({ ev: 'request', what })
    for (let i = 0; i < 300; i++) l.say({ ev: 'request', what: 'check-files' }).catch(() => {})
    await until('one check', 8000, () => l.received('files').some((m) => m.result.state === 'done')); await sleep(500)
    assert.equal(l.received('files').filter((m) => m.result.state === 'done').length, 1, 'a storm of wishes is one wish')
    await l.say({ ev: 'request', what: 'exit' }); assert.equal(await l.end(), 0); assert.match(l.log(), /Closing: the dashboard asked for it/); await gone(t, l)
  }],
]
