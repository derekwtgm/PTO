'use strict'
// Processor, memory and graphics card display, with stand-ins for nvidia-smi. (Linux; no real graphics card here)
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { SERVICE, folder, until, wait, processes } = require('./helpers.js')
const { Monitor, parseSmi, smiPlaces, GPU_TEXT } = require(path.join(SERVICE, 'monitor.js'))

const latency = { count: 0, last: null, p50: null, p95: null, max: null, over: 0, late: 0, lighter: 0, limit: 1500 }, all = []
function make(script, times = {}) {
  const log = [], file = path.join(folder('smi'), 'nvidia-smi')
  if (script) fs.writeFileSync(file, '#!/bin/sh\n' + script, { mode: 0o755 })
  const m = new Monitor({ latency: () => latency, log: (t) => log.push(t), places: ['/nowhere/nvidia-smi', file], times: { everyMs: 50, silentMs: 400, retryMs: 300, ...times } })
  m.file = file; m.lines = log; all.push(m)
  return m
}
test.afterEach(() => { for (const m of all.splice(0)) m.stop() })

test('lines of nvidia-smi', () => {
  assert.deepEqual(parseSmi('NVIDIA GeForce RTX 4070 Laptop GPU, 7, 812, 8188, 41'), { name: 'NVIDIA GeForce RTX 4070 Laptop GPU', percent: 7, memoryUsedMB: 812, memoryTotalMB: 8188, temperatureC: 41 })
  assert.deepEqual(parseSmi('Quadro K600, [N/A], 100, 1024, [Not Supported]\r'), { name: 'Quadro K600', percent: null, memoryUsedMB: 100, memoryTotalMB: 1024, temperatureC: null })
  assert.equal(parseSmi('Card, with comma, 1, 2, 3, 4').name, 'Card, with comma')
  for (const bad of ['', 'x', 'NVIDIA-SMI has failed because it couldn\'t communicate with the NVIDIA driver, really, so, sad, bye', 'a, b, c, d, e', 'Name, 5, [N/A], 100, 40', 'Name, 5, 10, 0, 40', ', 1, 2, 3, 4', 'name, utilization.gpu [%], memory.used [MiB], memory.total [MiB], temperature.gpu']) assert.equal(parseSmi(bad), null, bad)
  assert.equal(parseSmi('Name, 500, 1, 2, 3').percent, null)
})

test('processor and memory look plausible, the series keep 150 points', async () => {
  const m = make(null, { everyMs: 5 })
  m.start(); const busy = performance.now() + 400; while (performance.now() < busy) await new Promise(setImmediate)
  await until('enough points', () => m.series.cpu.length === 150, 5000); await wait(100)
  const v = m.view()
  for (const k of ['cpu', 'memory', 'gpu', 'p50', 'p95']) assert.equal(v.series[k].length, 150, k)
  assert.ok(v.series.cpu.every((x) => Number.isInteger(x) && x >= 0 && x <= 100)); assert.ok(v.series.gpu.every((x) => x === null)); assert.ok(v.series.p95.every((x) => x === null))
  assert.ok(v.cpu.name.length > 3 && v.cpu.threads >= 1); assert.ok(v.memory.totalMB > v.memory.usedMB && v.memory.usedMB > 100 && v.memory.appMB > 10 && v.memory.percent > 0)
  assert.deepEqual(v.gpu, { available: false, text: GPU_TEXT.none }); assert.match(v.gpu.text, /live solver runs on the processor.*Solver study/)
})

test('decision times appear only for samples with new decisions', () => {
  const m = make(null), one = {}, other = {}; let now = { of: one, ...latency, recent: [] }; m.latency = () => now
  m.sample(); now = { ...now, count: 3, last: 100.4, p50: 90.2, p95: 200, max: 200, over: 2, late: 5, recent: [90, 200, 100.4] }; m.sample(); m.sample(); now = { ...now, count: 4, recent: [90, 200, 100, 300] }; m.sample()
  now = { ...now, count: 1, recent: [50] }; m.sample()                                      // the same session started again
  now = { ...now, of: other, count: 900, recent: new Array(900).fill(700) }; m.sample()     // another session: its old decisions are not new
  now = { ...now, count: 901, recent: [...new Array(900).fill(700), 20] }; m.sample()
  assert.deepEqual(m.series.p50, [null, 100, null, 300, 50, null, 20]); assert.deepEqual(m.series.p95, [null, 200, null, 300, 50, null, 20])
  assert.deepEqual(m.view().latency, { ...latency, count: 901, last: 100, p50: 90, p95: 200, max: 200, over: 2, late: 5 })
})

test('a graphics card that reports', async () => {
  const m = make('echo "$@" > "$0.args"; echo "RTX 4070, 12, 1000, 8000, 50"; echo "RTX 4090, 55, 2000, 24000, 60"; echo "RTX 4070, 13, 1000, 8000, 50"; exec sleep 5'); m.start()
  await until('available', () => m.gpu.available, 1000)
  const { text, ...gpu } = m.gpu
  assert.deepEqual(gpu, { available: true, name: 'RTX 4090', percent: 55, memoryUsedMB: 2000, memoryTotalMB: 24000, temperatureC: 60 }); assert.match(text, /live solver runs on the processor/)
  assert.equal(fs.readFileSync(m.file + '.args', 'utf8').trim(), '--query-gpu=name,utilization.gpu,memory.used,memory.total,temperature.gpu --format=csv,noheader,nounits -l 2')
  m.sample(); assert.equal(m.series.gpu.at(-1), 55)
  const pid = m.child.pid; m.stop(); await until('the report program ends with the monitor', () => !fs.existsSync('/proc/' + pid) || fs.readFileSync('/proc/' + pid + '/stat', 'utf8').includes(' Z '), 1000)
})

test('a card without a load value is named, but shows no number', async () => {
  const m = make('echo "Quadro K600, [N/A], 100, 1024, 40"; exec sleep 5'); m.start()
  await until('answer', () => m.gpu.text !== GPU_TEXT.looking, 1000)
  assert.equal(m.gpu.available, false); assert.match(m.gpu.text, /Quadro K600.*does not report its load/); assert.equal(m.card.name, 'Quadro K600')
})

test('driver problems: a friendly text, no crash, and only slow new tries', async () => {
  for (const [what, script, text] of [['failed driver', 'echo "NVIDIA-SMI has failed because it could not communicate"; exit 9', GPU_TEXT.unreadable], ['ends at once', 'exit 1', GPU_TEXT.ended], ['silent', 'exec sleep 60', GPU_TEXT.ended],
    ['nonsense without end', 'while :; do echo "a, b, c, d, e"; sleep 0.02; done', GPU_TEXT.unreadable], ['no line breaks', 'while :; do printf xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx; done', GPU_TEXT.ended]]) {
    const m = make('echo x >> "$0.starts"\n' + script, { retryMs: 1500 }); m.start()
    await until(what, () => m.gpu.text === text, 1500)
    await wait(200); assert.equal(m.gpu.available, false); assert.equal(fs.readFileSync(m.file + '.starts', 'utf8').length, /silent|breaks/.test(what) ? 4 : 2, what + ': one start, or two when nothing was heard')
    assert.equal(m.child, null); m.stop(); assert.deepEqual(processes(m.file), [], what)
  }
})

test('a report program that keeps its lines back is asked again and again instead', async () => {
  const m = make('echo "$*" >> "$0.starts"\ncase "$*" in *-l*) echo "RTX, 1, 2, 3, 4" > /dev/null; exec sleep 60;; esac\necho "RTX 4060, $(wc -l < "$0.starts"), 20, 8188, 40"', { singleMs: 150 }); m.start()
  await until('shown', () => m.gpu.available, 2500); const first = m.gpu.percent; assert.equal(m.gpu.name, 'RTX 4060'); await until('goes on', () => m.gpu.percent > first + 1, 2000)
  const starts = fs.readFileSync(m.file + '.starts', 'utf8').trim().split('\n'); assert.match(starts[0], / -l 2$/); assert.ok(starts.slice(1).every((l) => !/ -l /.test(l)))
  fs.writeFileSync(m.file, '#!/bin/sh\nexit 9\n'); await until('gone', () => m.gpu.text === GPU_TEXT.ended, 1000); m.stop(); assert.deepEqual(processes(m.file), [])
})

const count = (m) => { try { return fs.readFileSync(m.file + '.starts', 'utf8').length / 2 } catch { return 0 } }

test('a card that works later is found again; one that stops is no longer shown', async () => {
  const m = make(null, { retryMs: 400 }); m.start(); assert.equal(m.gpu.text, GPU_TEXT.none)
  fs.writeFileSync(m.file, '#!/bin/sh\necho x >> "$0.starts"\necho "RTX, 1, 2, 3, 4"\nsleep 0.15\n', { mode: 0o755 })
  await until('found', () => m.gpu.available, 2000); await until('given up', () => m.gpu.text === GPU_TEXT.ended, 2000); assert.equal(count(m), 4, 'three quick new starts, then it waits')
  await wait(200); assert.equal(count(m), 4); await until('found again', () => m.gpu.available, 2000)
})

// After the PC has slept, the time for the next line is up before the report program can print it.
test('a report program that falls silent is started again at once, and its last words are no news', async () => {
  const m = make('echo x >> "$0.starts"\nif [ $(wc -l < "$0.starts") = 1 ]; then trap "" TERM; echo "RTX, 10, 2, 3, 4"; sleep 0.7; echo "RTX, 99, 2, 3, 4"; sleep 0.1; exit; fi\nn=20; while :; do echo "RTX, $n, 2, 3, 4"; n=$((n + 1)); sleep 0.1; done', { retryMs: 60000 }), seen = new Set(); m.start()
  await until('the first program', () => m.gpu.percent === 10, 1000); const start = performance.now(), more = () => [...seen].filter((x) => x >= 20).length     // a busy computer needs longer, but the last words of the old one come within 1.5 s
  while (performance.now() < start + 1500 || (more() <= 8 && performance.now() < start + 20000)) { seen.add(m.gpu.available ? m.gpu.percent : m.gpu.text); await wait(5) }
  assert.equal(count(m), 2); assert.ok(!seen.has(99), 'the old program'); assert.ok(!seen.has(GPU_TEXT.ended)); assert.ok(more() > 8, 'the new one goes on: ' + [...seen]); assert.equal(m.child.exitCode, null)
})

test('one that works for a while each time is started again each time', async () => {
  const m = make('echo x >> "$0.starts"\nfor i in 1 2 3; do echo "RTX, 10, 2, 3, 4"; sleep 0.1; done', { retryMs: 60000, steadyMs: 200 }); m.start(); await until('many starts', () => count(m) >= 7, 6000); assert.notEqual(m.gpu.text, GPU_TEXT.ended)
})

test('a file that cannot be started', async () => {
  const m = make('x'); fs.chmodSync(m.file, 0o644); m.start(); await until('told', () => m.gpu.text === GPU_TEXT.ended, 1000)
})

test('places on Windows', () => {
  const real = Object.getOwnPropertyDescriptor(process, 'platform')
  Object.defineProperty(process, 'platform', { value: 'win32' })
  try { const p = smiPlaces({ SystemRoot: 'D:\\Win', ProgramFiles: 'D:\\Prog' }); assert.ok(p.some((x) => x.includes('D:\\Win') && x.includes('System32') && x.endsWith('nvidia-smi.exe'))); assert.ok(p.some((x) => x.includes('NVSMI'))) } finally { Object.defineProperty(process, 'platform', real) }
})
