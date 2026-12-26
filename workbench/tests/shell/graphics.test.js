'use strict'
// "Compare graphics card and processor": what the self test of the full solver can say, programs that misbehave, the last result, and the
// comparison in the whole service. No computer of these tests has a graphics card, so stand-ins say what the program would say; its real Linux
// build is asked once. (Linux)
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { createHash } = require('node:crypto')
const { SERVICE, INPUTS, ROOT, folder, until, wait, processes, programFolder, withFakePlatform, Service } = require('./helpers.js')
const { Comparison, TEXT, understand, told, NOTHING } = require(path.join(SERVICE, 'graphics.js'))

const SENTENCE = /^[A-Z0-9"].*[.…]$/, USES = 'Solver study uses a graphics card only for calculations on the flop and the turn between two players. The live solver and the tables never use it.'
const PIN = require(path.join(ROOT, 'tools/inputs.json')).linux['solver/eightmax'].sha256, alive = (pid) => fs.existsSync('/proc/' + pid), sum = (file) => createHash('sha256').update(fs.readFileSync(file)).digest('hex')

// ---- what the program prints, as its source has it (native/selftest.c)

const CARD = 'NVIDIA GeForce RTX 4060 Ti', HEAD = '\n  EightMax GPU self-test\n  ----------------------\n  GPU: ', PASS = '\n  PASS: the GPU engine agrees with the CPU engine.\n', FAIL = '\n  FAIL: the GPU results differ. Solve with "CPU only" and please report this output.\n'
const two = (word) => '    after 2 iterations:  CPU 71.20466%  GPU ' + (word === 'ok' ? '71.20471%  (difference 0.0001%) ' : '64.90312%  (difference 8.8499%) ') + word + '\n', many = (word) => '    after 60 iterations: CPU 0.6121%  GPU ' + (word === 'ok' ? '0.6119%' : '3.0480%') + '  ' + word + '\n'
const FIRST = '\n  1. Accuracy (turn spot, river on the GPU)\n', SECOND = '\n  1b. Accuracy with 16-bit storage\n', THIRD = '\n  2. Speed (flop spot, 40bb, one bet size and one raise per street)\n    tree: 1617 MB\n'
/** words: the four checks; unused: why the large calculation did not run on the card; small: does it also run with the short numbers? */
const answer = ({ card = CARD, mb = 8188, words = ['ok', 'ok', 'ok', 'ok'], cpu = 5.21, gpu = 0.84, unused = null, small = true } = {}) => HEAD + card + ' (' + mb + ' MB)\n' + FIRST + two(words[0]) + many(words[1]) + SECOND + two(words[2]) + many(words[3]) +
  THIRD + '    CPU ' + cpu.toFixed(2) + ' s per iteration, GPU ' + gpu.toFixed(2) + ' s per iteration' + (unused ? ' (GPU not used)\n    The GPU was not used: ' + unused + '\n' : '\n    speed-up ' + (cpu / gpu).toFixed(1) + 'x\n' + (small ? '    GPU with 16-bit storage ' + (gpu * 0.9).toFixed(2) + ' s per iteration (half the memory)\n' : '')) + (words.every((w) => w === 'ok') ? PASS : FAIL)
const none = (why) => HEAD + 'none\n  No usable GPU: ' + why + '\n  The solver will use the CPU engine.\n', unbuilt = '    could not build the spot: out of memory\n', opening = HEAD + CARD + ' (8188 MB)\n'

/** Every way in which it can end: [what it prints, beside it, exit code, kind, the sentence, what stands in the advice]. */
const ENDS = {
  'passed and faster': [answer(), '', 0, 'measured', 'The graphics card helps: with it a large calculation on the flop was 6.2 times as fast as with the processor alone. Both came to the same result.', /^You do not have to change anything\. This was one calculation, measured on this PC\./],
  'passed and a little faster': [answer({ cpu: 1.12, gpu: 1 }), '', 0, 'measured', 'The graphics card helps a little: with it a large calculation on the flop was 1.1 times as fast as with the processor alone. Both came to the same result.', /^You do not have to change anything\./],
  'passed and much faster': [answer({ cpu: 9.14, gpu: 0.33 }), '', 0, 'measured', 'The graphics card helps: with it a large calculation on the flop was 28 times as fast as with the processor alone. Both came to the same result.', /^You do not/],
  'passed but slower': [answer({ cpu: 1.6, gpu: 4 }), '', 0, 'measured', 'The graphics card does not help, it is slower: with it a large calculation on the flop took 2.5 times as long as with the processor alone. Both came to the same result.', /^In Solver study choose "CPU only" under "Graphics card"\. On this PC it is faster without the card\./],
  'passed but a little slower': [answer({ cpu: 1, gpu: 1.06 }), '', 0, 'measured', 'The graphics card does not help, it is slower: with it a large calculation on the flop took 1.1 times as long as with the processor alone. Both came to the same result.', /"CPU only"/],
  'passed and as fast': [answer({ cpu: 1, gpu: 1.02 }), '', 0, 'measured', 'The graphics card makes no difference: with it a large calculation on the flop took about as long as with the processor alone. Both came to the same result.', /^You do not have to change anything\./],
  'passed, the last run with short numbers failed': [answer({ small: false }), '  GPU not used: out of memory\n', 0, 'measured', 'The graphics card helps: with it a large calculation on the flop was 6.2 times as fast as with the processor alone. Both came to the same result.', /^You do not/],
  'another result after 2 rounds': [answer({ words: ['MISMATCH', 'ok', 'ok', 'ok'] }), '', 1, 'differs', 'The graphics card did not come to the same result as the processor, so its results cannot be trusted.', /^In Solver study choose "CPU only" under "Graphics card"\. A new driver may solve the problem/],
  'another result after 60 rounds with short numbers': [answer({ words: ['ok', 'ok', 'ok', 'MISMATCH'], cpu: 9 }), '', 1, 'differs', 'The graphics card did not come to the same result as the processor, so its results cannot be trusted.', /"CPU only"/],
  'another result, then the card stopped': [answer({ words: ['ok', 'MISMATCH', 'ok', 'ok'] }), '  GPU stopped (clFinish: error -5), continuing on the CPU\n', 1, 'differs', 'The graphics card did not come to the same result as the processor, so its results cannot be trusted.', /"CPU only"/],
  'another result, then no memory': [opening + FIRST + two('MISMATCH') + many('ok') + SECOND + unbuilt + two('MISMATCH') + many('ok') + THIRD + unbuilt, '', 1, 'differs', 'The graphics card did not come to the same result as the processor, so its results cannot be trusted.', /"CPU only"/],
  'the large calculation did not run on the card': [answer({ unused: 'needs 1700 MB on the card, only 900 MB can be used' }), '', 0, 'unused', 'It is not known whether the graphics card is faster: the large calculation did not run on it, so no time was measured. In small calculations it came to the same result as the processor.', /^Often the memory of the card is too small/],
  'the card stopped, and the processor was compared with itself': [answer({ cpu: 5, gpu: 5 }), '  GPU stopped (clEnqueueNDRangeKernel: error -36), continuing on the CPU\n', 0, 'broke', 'The graphics card stopped in the middle of the comparison, and the processor went on alone. So nothing is known about its speed and its results.', /^Install the newest driver .* If it happens again, do not use the card: in Solver study choose "CPU only"/],
  'the card stopped in the large calculation': [answer({ unused: 'GPU stopped (clFinish: error -5), continuing on the CPU' }), '  GPU stopped (clFinish: error -5), continuing on the CPU\n', 0, 'broke', 'The graphics card stopped in the middle of the comparison, and the processor went on alone. So nothing is known about its speed and its results.', /newest driver/],
  'the card could not be used again after the first rounds': [answer(), '  GPU not used: clCreateBuffer: error -61\n', 0, 'broke', 'The graphics card stopped in the middle of the comparison, and the processor went on alone. So nothing is known about its speed and its results.', /newest driver/],
  'the card was not used with short numbers': [opening + FIRST + two('ok') + many('ok') + SECOND + '    The GPU was not used: clCreateBuffer: error -61\n' + THIRD + '    CPU 5.21 s per iteration, GPU 5.18 s per iteration (GPU not used)\n    The GPU was not used: clCreateBuffer: error -61\n' + FAIL, '  GPU not used: clCreateBuffer: error -61\n'.repeat(2), 1, 'broke', 'The graphics card stopped in the middle of the comparison, and the processor went on alone. So nothing is known about its speed and its results.', /newest driver/],
  'no card': [none('no OpenCL GPU found'), '', 2, 'none', 'No graphics card was found that can be used for calculations, so there is nothing to compare.', /^This is no fault: Solver study calculates with the processor\./],
  'no driver': [none('no OpenCL driver found'), '', 2, 'driver', 'No graphics card can be used, because this PC has no driver for calculations on one. So there is nothing to compare.', /^If your PC has a graphics card, install the newest driver from the maker of the card, restart the PC, then compare again\. Without a card this is no fault/],
  'no driver, exactly what the real Windows program said here in Wine': [none('no OpenCL platform (GPU driver missing?)'), '', 2, 'driver', 'No graphics card can be used, because this PC has no driver for calculations on one. So there is nothing to compare.', /newest driver/],
  'an old driver': [none('OpenCL driver lacks clCreateKernel'), '', 2, 'driver', 'No graphics card can be used, because this PC has no driver for calculations on one. So there is nothing to compare.', /newest driver/],
  'a card without enough memory of its own': [none(CARD + ' has too little local memory'), '', 2, 'unfit', 'The graphics card was found, but the solver cannot calculate on it. So there is nothing to compare.', /^Install the newest driver .* If that does not help, this is no fault/],
  'a card whose driver cannot translate the program': [none(CARD + ': kernel build failed (-11)'), '', 2, 'unfit', 'The graphics card was found, but the solver cannot calculate on it. So there is nothing to compare.', /newest driver/],
  'a card that cannot calculate this': [opening + FIRST + '    The GPU was not used: too many bet sizes for the GPU\n', '', 1, 'unfit', 'The graphics card was found, but the solver cannot calculate on it. So there is nothing to compare.', /newest driver/],
  'no memory at the start': [opening + FIRST + unbuilt, '', 1, 'memory', 'Graphics card and processor could not be compared, because there was not enough free memory.', /^Close other programs, for example browser windows, then compare again\./],
  'no memory in the middle: the program goes on and compares old numbers': [opening + FIRST + two('ok') + unbuilt + many('MISMATCH') + SECOND + two('ok') + many('ok') + THIRD + '    CPU 5.21 s per iteration, GPU 0.84 s per iteration\n    speed-up 6.2x\n' + FAIL, '', 1, 'memory', 'Graphics card and processor could not be compared, because there was not enough free memory.', /Close other programs/],
  'no memory for the large calculation': [opening + FIRST + two('ok') + many('ok') + SECOND + two('ok') + many('ok') + THIRD.replace(/ +tree.*\n/, '') + unbuilt, '', 1, 'memory', 'Graphics card and processor could not be compared, because there was not enough free memory.', /Close other programs/],
  'cut off': [answer().slice(0, -120), '', 0, 'unclear', 'The comparison of graphics card and processor has no result, because the answer of the test program could not be understood.', /^Compare again\. If that does not help, send the files from the log folder/],
  'nothing at all': ['', '', 0, 'unclear', 'The comparison of graphics card and processor has no result, because the answer of the test program could not be understood.', /^Compare again/],
  'another reason why there is no card': [none('something new'), '', 2, 'unclear', 'The comparison of graphics card and processor has no result, because the answer of the test program could not be understood.', /^Compare again/],
}
/** What must be true for every result, whatever it is: sentences, no number that was not measured, what the card is used for at all. */
function honest(r, what) {
  for (const text of [r.text, r.meaning]) { assert.match(text, SENTENCE, what); assert.doesNotMatch(text, /undefined|null|NaN|Infinity|GTO|optimal|guarant|OpenCL|kernel|iteration/i, what) }
  assert.ok(r.meaning.endsWith(' ' + USES), what); assert.equal(/(faster|slower|as fast|as long|no difference|helps)/.test(r.text.replace('not known whether the graphics card is faster', '')), r.kind === 'measured', what + ': ' + r.text)
  assert.deepEqual([r.times, r.processorSeconds, r.cardSeconds].map((x) => x === null), Array(3).fill(r.kind !== 'measured'), what); assert.equal(r.agreed, { measured: true, unused: true, differs: false }[r.kind] ?? null, what)
}

test('every way in which it can end has its own honest sentence', () => {
  for (const [what, [out, err, code, kind, text, advice]] of Object.entries(ENDS)) for (const lines of [out, out.replaceAll('\n', '\r\n') + '\r\n  Press Enter to close.\r\n']) {
    const r = told({ ...NOTHING, seconds: 65, ...understand(lines, err, code) }); assert.deepEqual([r.kind, r.text], [kind, text], what); assert.match(r.meaning, advice, what); honest(r, what)
  }
  const { text, meaning, seconds, ...facts } = told({ ...NOTHING, seconds: 65, ...understand(answer(), '', 0) }); assert.deepEqual(facts, { ...NOTHING, kind: 'measured', card: CARD, memoryMB: 8188, agreed: true, processorSeconds: 5.21, cardSeconds: 0.84, times: 6.2 })
  for (const kind of ['slow', 'crashed']) honest(told({ ...NOTHING, seconds: 1200, kind }), kind); assert.match(told({ ...NOTHING, seconds: 1200, kind: 'slow' }).text, /was not finished after 20 minutes, so it was ended\. It has no result\.$/)
})

test('an answer that is not whole, or whose numbers do not fit together, is no result', () => {
  const good = answer(), lines = good.split('\n'), end = good.indexOf('PASS'), kind = (out, code = 0) => understand(out, '', code).kind
  for (let i = 0; i < end; i++) assert.equal(kind(good.slice(0, i)), 'unclear', 'cut off after ' + i + ' characters')
  const needed = [/^ {2}GPU: /, /after 2/, /after 60/, /per iteration, GPU/, /speed-up/, /PASS/]
  lines.forEach((l, i) => { if (!needed.some((re) => re.test(l))) return; assert.equal(kind(lines.toSpliced(i, 1).join('\n')), 'unclear', 'without: ' + l); assert.equal(kind(lines.toSpliced(i, 0, l).join('\n')), 'unclear', 'twice: ' + l) })
  for (const [from, to] of [['speed-up 6.2x', 'speed-up 0.2x'], ['speed-up 6.2x', 'speed-up 62.0x'], ['speed-up 6.2x', 'speed-up infx'], ['CPU 5.21 s', 'CPU 0.00 s'], ['CPU 5.21 s', 'CPU nan s'], ['GPU 0.84 s', 'GPU -0.84 s'], ['PASS', 'FAIL'], ['8188 MB', '8188 KB'], ['0.6119%  ok', '0.6119%  so-so']]) { assert.ok(good.includes(from)); assert.equal(kind(good.replace(from, to)), 'unclear', from + ' -> ' + to) }
  for (const code of [1, 2]) assert.equal(kind(good, code), 'unclear', 'exit code ' + code); assert.equal(kind(answer({ words: ['ok', 'ok', 'ok', 'MISMATCH'] })), 'unclear', 'another result, but exit code 0')
  // The program divides before it rounds. Whatever it measures, its three numbers fit, and what is told is not further from the truth than their last digit.
  for (let i = 0; i < 4000; i++) {
    const cpu = 0.01 * 3000 ** Math.random(), gpu = cpu / (0.02 * 5000 ** Math.random()), r = understand(answer({ cpu, gpu }), '', 0)
    assert.equal(r.kind, 'measured', cpu + ' ' + gpu); const x = cpu / gpu; if (gpu > 0.5) assert.ok(Math.abs(r.times - x) <= Math.max(0.06, x * 0.02), x + ' became ' + r.times); assert.equal(r.times > 1, Number(x.toFixed(1)) > 1); assert.ok(r.times > 0); honest(told({ ...NOTHING, seconds: 9, ...r }), cpu + ' ' + gpu)
  }
})

test('the name of the card is only text, on one line and not too long; another card than the NVIDIA one is named', () => {
  const name = (card) => understand(answer({ card }), '', 0).card
  assert.equal(name('  Radeon(TM)   RX 7600  '), 'Radeon(TM) RX 7600'); assert.equal(name('<img src=x onerror=alert(1)> & "Card"'), '<img src=x onerror=alert(1)> & "Card"'); assert.equal(name('A\u0007B\u202eC\u200bD\u2028E\u0000F'), 'A B C D E F'); assert.equal([...name('💥'.repeat(300))].length, 80)
  assert.equal(name('Card (2) (8188 MB)'), 'Card (2) (8188 MB)'); assert.equal(understand(answer({ card: '\u200b' }), '', 0).kind, 'unclear', 'a card without a name')
  const r = told({ ...NOTHING, seconds: 1, ...understand(answer({ card: 'Intel(R) UHD Graphics 770' }), '', 0), instead: CARD }); assert.ok(r.text.endsWith(' This was the Intel(R) UHD Graphics 770, not your ' + CARD + '. Solver study takes the same one, because it reports more memory.'), r.text)
})

// ---- the program

/** A stand-in program with its own hash. */
const script = (text) => { const exe = path.join(folder('graphics'), 'eightmax'); fs.writeFileSync(exe, '#!' + process.execPath + '\n' + text, { mode: 0o755 }); return { exe, sha256: sum(exe) } }
/** Says something and ends. Like the Windows program it first waits for the Enter key. */
const says = (out, err = '', code = 0) => script('process.stdout.write(' + JSON.stringify(out) + '); process.stderr.write(' + JSON.stringify(err) + "); try { require('node:fs').readSync(0, Buffer.alloc(1)) } catch {} process.exitCode = " + code), WAITS = 'setInterval(() => {}, 1000)'
const all = []
function make(o) { const log = [], dir = folder('reports'), c = Object.assign(new Comparison({ exe: '/nowhere', sha256: PIN, threads: 3, cwd: folder('data'), dir, log: (t) => log.push(t), ...o }), { lines: log, seen: [] }); c.on('change', () => c.seen.push(c.view())); all.push(c); return c }
test.afterEach(async () => { for (const c of all.splice(0)) await c.stop() })
const over = (c, ms = 30000) => until('the comparison is over (' + c.view().text + ')', () => !c.running, ms), kept = (c) => { try { return JSON.parse(fs.readFileSync(c.file, 'utf8')) } catch { return null } }

test('from the start to the result', async () => {
  const c = make({ ...says(answer(), 'something for the log\n'), nvidia: () => CARD }); assert.deepEqual(c.view(), { status: 'off', text: 'Graphics card and processor were not compared yet.', result: null }); assert.equal(c.running, false)
  const began = Date.now(); c.start(); c.start(); assert.equal(c.running, true); assert.deepEqual(c.view(), { status: 'running', text: 'The comparison has been running for 0 seconds. How long it takes is different on every PC. After 20 minutes it ends by itself.', result: null })
  await over(c); const { status, text, result } = c.view(), { at, seconds, meaning, ...facts } = result
  assert.equal(status, 'done'); assert.equal(text, result.text); assert.ok(at >= began && at <= Date.now()); assert.ok(seconds >= 0 && seconds < 30); honest(result, 'result')
  assert.deepEqual(facts, { threads: 3, kind: 'measured', card: CARD, memoryMB: 8188, processorSeconds: 5.21, cardSeconds: 0.84, times: 6.2, agreed: true, instead: null, detail: null, text: ENDS['passed and faster'][4] })
  assert.deepEqual([...new Set(c.seen.map((v) => v.status))], ['running', 'done']); assert.equal(c.seen.at(-1).result, result); await c.stop(); assert.equal(c.view().status, 'done', 'nothing runs, so there is nothing to stop')
  assert.equal(c.lines.length, 1); assert.match(c.lines[0], /^Comparison of graphics card and processor: measured, ended with code 0\nEightMax GPU self-test/); for (const x of ['speed-up 6.2x', 'PASS', 'something for the log']) assert.ok(c.lines[0].includes(x), x); assert.deepEqual(processes(c.o.exe), [])
})

test('the program is started without a window for typing, with the threads of Solver study, and without anything that was set for trying out', async () => {
  const set = { EIGHTMAX_GPU: 'emu', EIGHTMAX_SELFTEST_QUICK: '1', eightmax_selftest_small: '1', EIGHTMAX_THREADS: '64', EM_GPU_PREWARM: '1', KEEPS_THIS: 'yes' }; Object.assign(process.env, set)
  try {
    const cwd = folder('data'), file = path.join(cwd, 'seen.json'), c = make({ cwd, ...script("require('node:fs').writeFileSync('seen.json', JSON.stringify({ args: process.argv.slice(2), env: process.env, input: require('node:fs').readFileSync(0, 'utf8') })); process.exitCode = 9") }); c.start(); await over(c)
    const { args, env, input } = JSON.parse(fs.readFileSync(file, 'utf8')); assert.deepEqual(args, ['--gpu-test']); assert.equal(input, ''); assert.deepEqual(Object.keys(env).filter((k) => /^(eightmax|em)_/i.test(k)), ['EIGHTMAX_THREADS']); assert.equal(env.EIGHTMAX_THREADS, '3'); assert.equal(env.KEEPS_THIS, 'yes'); assert.equal(env.PATH, process.env.PATH)
  } finally { for (const name of Object.keys(set)) delete process.env[name] }
})

test('programs that misbehave: crash, no end, far too much output', async () => {
  const cases = [
    ['crashes', says(answer(), '', 3), {}, 'crashed', 'ended with code 3'], ['is ended from outside', script("process.kill(process.pid, 'SIGSEGV'); " + WAITS), {}, 'crashed', 'ended by SIGSEGV'], ['Windows names a crash with a large number', script('process.reallyExit(0xC0000005)'), {}, 'crashed', 'ended with code 5'], ['says nothing', says('', 'x', 1), {}, 'crashed', 'ended with code 1'],
    ['never ends', script('process.stdout.write(' + JSON.stringify(answer()) + '); ' + WAITS), { limitMs: 1500 }, 'slow', null], ['does not even want to end', script("process.on('SIGTERM', () => {}); " + WAITS), { limitMs: 1500 }, 'slow', null],
    ['talks without end', script("const say = () => { process.stdout.write('y'.repeat(100000)); process.stderr.write('z'.repeat(100000)); setTimeout(say, 5) }; say()"), {}, 'unclear', null], ['a good answer with far too much around it', says(answer() + 'x'.repeat(70000)), {}, 'unclear', null], ['no text at all', script('process.stdout.write(Buffer.from([255, 254, 0, 200, 10, 0]))'), {}, 'unclear', null],
  ]
  await Promise.all(cases.map(async ([what, program, o, kind, detail]) => {
    const c = make({ ...program, ...o }), before = process.memoryUsage().rss; c.start(); await over(c); const { status, text, result } = c.view(); assert.deepEqual([status, result.kind, result.detail, result.card], ['done', kind, detail, null], what); assert.equal(text, result.text); honest(result, what)
    await c.stop(); assert.deepEqual(processes(program.exe), [], what + ': ended when stop() resolves'); assert.ok(c.lines.join('').length < 3300, 'the log does not get everything'); assert.ok(process.memoryUsage().rss - before < 150e6, what); assert.equal(kept(c).result.kind, kind, 'kept')
  }))
})

test('missing, changed or not allowed: nothing is started, a sentence says what to do, and the last result stays', async () => {
  const started = path.join(folder('started'), 'yes'), text = "require('node:fs').writeFileSync(" + JSON.stringify(started) + ", '')"
  for (const [what, sentence, spoil] of [['missing', TEXT.missing, (exe) => fs.unlinkSync(exe)], ['changed', TEXT.changed, (exe) => fs.appendFileSync(exe, '\n')], ['blocked', TEXT.blocked, (exe) => fs.chmodSync(exe, 0o644)]]) {
    const dir = folder('reports'), program = script(text), first = make({ ...program, dir }); fs.writeFileSync(path.join(dir, 'graphics-comparison.json'), JSON.stringify({ format: 'eightmax-graphics', version: 1, sha256: program.sha256, result: { at: 5, seconds: 60, threads: 3, kind: 'none' } })); assert.equal(first.view().result, null)
    const c = make({ ...program, dir }); assert.equal(c.view().status, 'done'); spoil(program.exe); c.start(); await over(c); const v = c.view(); assert.deepEqual([v.status, v.text, v.result.kind, v.result.at], ['failed', sentence, 'none', 5], what); assert.match(v.text, SENTENCE); assert.match(v.text, /compare again\.$/); assert.equal(fs.existsSync(started), false, what); assert.equal(kept(c).result.at, 5); assert.equal(c.lines.length, 1)
  }
})

test('stop: at any moment, and a new start right after it. Two programs never run at the same time', async () => {
  const file = path.join(folder('times'), 'log'), note = "const fs = require('node:fs'), note = (t) => fs.appendFileSync(" + JSON.stringify(file) + ", t + '\\n'); "
  const c = make(script(note + "note('begins'); process.on('SIGTERM', () => setTimeout(() => { note('ends'); process.exit() }, 200)); " + WAITS))
  for (let turns = 0; turns < 60; turns++) { c.start(); for (let i = 0; i < turns; i++) await new Promise(setImmediate); c.stop(); assert.deepEqual([c.view().status, c.view().text, c.view().result], ['stopped', 'You stopped the comparison, so it has no result.', null]) }
  await c.stop(); assert.deepEqual(processes(c.o.exe), []); fs.rmSync(file, { force: true })
  c.start(); await until('it runs', () => fs.existsSync(file), 20000); c.stop('Ended for a reason.'); assert.equal(c.view().text, 'Ended for a reason.'); c.start(); c.stop(); c.start(); await until('the second one runs', () => fs.readFileSync(file, 'utf8').split('\n').length > 3, 20000); await wait(200)
  assert.deepEqual(fs.readFileSync(file, 'utf8').trim().split('\n'), ['begins', 'ends', 'begins']); const [pid] = processes(c.o.exe); assert.equal(processes(c.o.exe).length, 1); assert.equal(c.view().status, 'running'); await c.stop(); assert.equal(alive(pid), false, 'gone when stop() resolves'); assert.equal(kept(c), null, 'a comparison that was stopped is no result')
  const stubborn = make(script("process.on('SIGTERM', () => {}); process.stdout.write('here'); " + WAITS)); stubborn.start(); await until('runs', () => processes(stubborn.o.exe).length, 20000); await wait(1500); const began = performance.now(); await stubborn.stop(); assert.ok(performance.now() - began < 5000); assert.deepEqual(processes(stubborn.o.exe), [])
})

test('a PC that was asleep in between: the times would be wrong, so there is no result', async () => {
  const c = make(script(WAITS)), now = performance.now; let asleep = 0; performance.now = () => now.call(performance) + asleep
  try { c.start(); await until('it runs', () => processes(c.o.exe).length, 20000); asleep = 6000; await until('some seconds are told', () => /for \d+ seconds/.test(c.seen.at(-1).text) && !/for 0 seconds/.test(c.seen.at(-1).text), 5000); assert.equal(c.running, true, 'a PC that is busy for some seconds is no reason'); asleep += 65000; await over(c, 5000) } finally { performance.now = now }
  assert.deepEqual([c.view().status, c.view().text, c.view().result], ['stopped', TEXT.asleep, null]); assert.match(TEXT.asleep, SENTENCE); await c.stop(); assert.deepEqual(processes(c.o.exe), [])
})

test('while it runs the time goes on, and no end is promised', async () => {
  const c = make({ ...script(WAITS), limitMs: 65000 }), now = performance.now; let more = 0; performance.now = () => now.call(performance) + more
  try { c.start(); more = 5500; assert.match(c.view().text, /^The comparison has been running for 5 seconds\. How long it takes is different on every PC\. After 1 minute 5 seconds it ends by itself\.$/); more = 61200; assert.match(c.view().text, /running for 1 minute 1 second\./); more = 0 } finally { performance.now = now }
})

// ---- the last result

test('the last result is there after a new start of the program; a file that does not fit is not used', async () => {
  const dir = folder('reports'), program = says(answer()), c = make({ ...program, dir }); c.start(); await over(c); await c.stop(); const again = make({ ...program, dir }); assert.deepEqual(again.view(), { status: 'done', text: c.view().text, result: c.view().result })
  again.start(); assert.deepEqual([again.view().status, again.view().result], ['running', c.view().result], 'it stays while the next comparison runs'); const gone = again.stop(); assert.deepEqual(again.view(), { status: 'stopped', text: TEXT.stopped, result: c.view().result }, 'and when that one is stopped'); await gone; assert.deepEqual(make({ ...program, dir }).view().result, c.view().result, 'also in the file')
  assert.deepEqual(fs.readdirSync(dir), ['graphics-comparison.json']); const good = kept(c), reads = (change) => { const x = structuredClone(good); change(x); fs.writeFileSync(c.file, typeof x.raw === 'string' ? x.raw : JSON.stringify(x)); return make({ ...program, dir }).view().result }
  assert.deepEqual(Object.keys(good), ['format', 'version', 'sha256', 'result']); assert.equal(make({ ...program, sha256: 'ab'.repeat(32), dir }).view().result, null, 'measured with another program')
  const wrong = { 'not JSON': (x) => { x.raw = '{"format":' }, empty: (x) => { x.raw = '' }, null: (x) => { x.raw = 'null' }, 'another format': (x) => { x.format = 'x' }, 'a later version': (x) => { x.version = 2 }, 'no result': (x) => { delete x.result }, 'a kind that is not known': (x) => { x.result.kind = 'constructor' }, 'a list as kind': (x) => { x.result.kind = ['measured'] }, 'a text as number': (x) => { x.result.times = '6.2' }, 'no time': (x) => { x.result.at = null }, 'less than nothing': (x) => { x.result.cardSeconds = -1 }, 'never faster than nothing': (x) => { x.result.times = 0 }, 'no card': (x) => { x.result.card = null } }
  for (const [what, change] of Object.entries(wrong)) assert.equal(reads(change), null, what)
  const odd = reads((x) => { Object.assign(x.result, { text: 'The card is a hundred times as fast.', meaning: 'Buy more.', detail: 7, agreed: 'yes', extra: 1 }) }); assert.equal(odd.text, c.view().text); assert.equal(odd.meaning, c.view().result.meaning); assert.deepEqual([odd.agreed, odd.extra], [null, undefined]); honest({ ...odd, agreed: true }, 'the words are made again')
  const none = reads((x) => { Object.assign(x.result, { kind: 'none' }) }); assert.deepEqual([none.kind, none.times], ['none', null], 'a number without a measurement is not taken')
})

test('the reports folder cannot be used: the result is shown all the same', async () => {
  const dir = path.join(folder('x'), 'reports'); fs.writeFileSync(dir, 'a file in the way'); const c = make({ ...says(none('no OpenCL GPU found'), '', 2), dir }); c.start(); await over(c); await c.stop(); assert.equal(c.view().result.kind, 'none'); assert.match(c.lines.at(-1), /^The result of the comparison could not be saved: E/)
})

test('the solver took a built-in card: the NVIDIA card of this PC is named', async () => {
  for (const [card, nvidia, instead] of [['Intel(R) UHD Graphics 770', CARD, CARD], ['Intel(R) UHD Graphics 770', null, null], [CARD, CARD, null], ['GeForce GTX 1650', 'NVIDIA GeForce GTX 1650', null]]) {
    const c = make({ ...says(answer({ card })), nvidia: () => nvidia }); c.start(); await over(c); await c.stop(); const { result } = c.view(); assert.equal(result.instead, instead, card); assert.equal(result.text.includes('not your'), !!instead); honest(result, card); assert.deepEqual(make({ ...c.o }).view().result, result, 'also after a new start')
  }
})

// ---- the real program

test('the real program on a computer without a graphics card: no fault, and the solver calculates with the processor', async () => {
  const exe = path.join(folder('real'), 'eightmax'); fs.copyFileSync(path.join(INPUTS, 'linux/eightmax'), exe); fs.chmodSync(exe, 0o755); const c = make({ exe, sha256: PIN }); c.start(); await over(c); const { status, result } = c.view()
  assert.equal(status, 'done'); assert.ok(['none', 'driver'].includes(result.kind), result.text); assert.match(result.text, /^No graphics card .* there is nothing to compare\.$/); assert.match(result.meaning, /this is no fault: Solver study calculates with the processor\./i); honest(result, 'real'); await c.stop(); assert.deepEqual(processes(exe), [])
})

// ---- in the whole service

/** Stands in for both uses of the program: Solver study with a page, and the comparison, which goes on until the test writes down what it says. */
const BOTH = "const fs = require('node:fs'), port = process.argv.find((a) => a.startsWith('--port='))?.slice(7)\n" +
  "if (port) require('node:http').createServer((q, r) => r.end('page')).listen(port, '127.0.0.1', () => console.log('  Open:     http://127.0.0.1:' + port + '/ '))\n" +
  "else setInterval(() => { if (!fs.existsSync(__filename + '.says')) return; const { out, code } = JSON.parse(fs.readFileSync(__filename + '.says', 'utf8')); fs.writeSync(1, out); process.exit(code) }, 50)\n"
const app = programFolder((a) => {
  withFakePlatform(a); const exe = path.join(a, 'solver/eightmax'), file = path.join(a, 'build.json'), info = JSON.parse(fs.readFileSync(file, 'utf8')); fs.writeFileSync(exe, '#!' + process.execPath + '\n' + BOTH); info.study.sha256 = sum(exe); fs.writeFileSync(file, JSON.stringify(info))
  const checks = path.join(a, 'service/checks.js'), text = fs.readFileSync(checks, 'utf8'), short = text.replace('[1, 2, 4, 6, 8, 10].map((tables) => ({ tables, ms: 12000 }))', '[{ tables: 1, ms: 300 }]'); assert.notEqual(text, short, 'the test of this PC is short here'); fs.writeFileSync(checks, short)
})
const EXE = path.join(app, 'solver/eightmax'), SAYS = EXE + '.says', open = [], FAST = { tables: 1, mode: 'practice', seats: 6, stackBB: 20, speed: 'fast', blinds: 'fixed', payouts: 'winner', seed: 77 }, key = 'a-good-key-123', CHART = '/api/library/chart?players=6&depthBB=20&position=BTN&version=5.39'      // the chart is one that takes a while
const start = async (o = {}) => { const s = await Service.start({ app, ...o }); open.push(s); return s }
test.afterEach(async () => { for (const s of open.splice(0)) if (!s.exit) { s.child.stdin.end(); await s.ended } fs.rmSync(SAYS, { force: true }) })
/** Starts the comparison and waits for its program. */
const compare = async (s) => { await s.good('/api/graphics/run'); await until('the program runs', () => processes(EXE).length === 1, 20000) }
const refused = async (s, where, code, body) => { const r = await s.post(where, body); assert.equal(r.status, 409, where + ' ' + r.text); assert.equal(r.json.code, code, where); assert.match(r.json.message, SENTENCE); return r.json.message }
const gone = () => until('no program is left', () => !processes(EXE).length, 3000)

test('the comparison starts only when nothing else plays or calculates, and the page knows the reason before', async () => {
  const s = await start(); await s.stream(); assert.deepEqual((await s.state()).graphics, { status: 'off', text: TEXT.off, result: null, waits: null })
  const not = async (code) => { const { waits, status } = (await s.state()).graphics; assert.equal(waits, await refused(s, '/api/graphics/run', code), 'the same sentence'); assert.equal(status, 'off'); assert.deepEqual(processes(EXE + '\0--gpu-test'), []) }
  await s.good('/api/session/start', { config: FAST }); await not('session-playing'); await s.good('/api/session/pause'); assert.equal((await s.state()).graphics.waits, null, 'paused tables do not calculate'); await s.good('/api/session/stop')
  await s.good('/api/platform/connect', { key }); await not('platform-connected'); await s.good('/api/platform/disconnect')
  await s.good('/api/check/run', { length: 'quick' }); await not('test-running'); await s.good('/api/check/cancel')
  await s.good('/api/study/start'); await not('study-running'); await until('Solver study', async () => (await s.state()).study.status === 'running', 20000); await not('study-running'); await s.good('/api/study/stop'); await gone()
  const { job } = (await s.get(CHART)).json; await not('library-busy'); await s.good('/api/library/job/cancel', { id: job }); await until('the library is done', async () => !(await s.state()).library.job, 20000)
  await s.good('/api/session/emergency'); await not('emergency'); await s.good('/api/session/reset'); assert.equal((await s.state()).graphics.waits, null)
})

test('while it runs nothing else starts: tables, a paused game, a saved one, the test of this PC, a platform, Solver study, the study library', async () => {
  const s = await start(); await s.stream(); await s.good('/api/session/start', { config: { ...FAST, mode: 'cash' } }); await until('a hand is over', async () => (await s.state()).session.totals.hands > 0, 60000); await s.good('/api/session/pause'); const [{ id }] = await until('saved', async () => { const { saves } = (await s.get('/api/saves')).json; return saves.length && saves })
  await compare(s); const { graphics, session } = await s.state(); assert.equal(graphics.status, 'running'); assert.equal(session.waits, graphics.waits); assert.deepEqual([session.can.start, session.can.resume], [false, false])
  await s.event('status', (e) => e.text === 'Testing the graphics card' && e.playing && e.state === 'paused')      // for the small window: with playing it keeps the PC awake
  for (const [where, body] of [['/api/graphics/run'], ['/api/session/resume'], ['/api/session/start', { config: FAST }], ['/api/save/continue', { id }], ['/api/check/run', { length: 'quick' }], ['/api/platform/connect', { key }], ['/api/study/start'], ['/api/library/compare'], ['/api/library/answer'], ['/api/library/training/start']]) assert.equal(await refused(s, where, 'comparing', body), session.waits, where)
  assert.equal(session.waits, 'Graphics card and processor are being compared. Wait until that is finished, or press "Stop the comparison" on the page "Check & repair" first.'); assert.equal((await s.get(CHART)).json.code, 'comparing'); assert.equal((await s.get('/api/library')).status, 200, 'looking at the library is possible')
  const after = await s.state(); assert.equal(after.graphics.status, 'running'); assert.equal(after.study.status, 'off'); assert.equal(after.session.totals.decisions, session.totals.decisions); assert.equal(processes(EXE).length, 1)
  await s.good('/api/graphics/stop'); await gone(); await until('the small window knows', () => { const e = s.events.findLast((x) => x.ev === 'status'); return !e.playing && e.text === session.text }); await s.good('/api/graphics/stop'); const end = await s.state(); assert.deepEqual([end.graphics.status, end.graphics.text, end.graphics.waits, end.session.waits, end.session.can.resume], ['stopped', TEXT.stopped, null, null, true]); await s.good('/api/session/resume')
  // Two at the same moment: exactly one may win.
  await s.good('/api/session/stop'); const both = await Promise.all([s.post('/api/graphics/run'), s.post('/api/session/start', { config: FAST }), s.post('/api/graphics/run'), s.post('/api/check/run', { length: 'quick' })]); assert.equal(both.filter((r) => r.status === 200).length, 1, both.map((r) => r.text).join('\n'))
})

test('the result: in the state, in the list of checks, in the report of "Test this PC", and after a new start', async () => {
  const s = await start(), stream = await s.stream(), row = async () => { const r = (await s.state()).diagnostics.find((d) => d.id === 'graphics'); assert.match(r.text, SENTENCE); return r }
  await s.good('/api/diagnostics/run'); await until('checked', async () => (await row()).status === 'ok', 30000); assert.match((await row()).text, /Graphics card and processor were not compared yet\.$/)
  const report = async () => { await s.good('/api/check/run', { length: 'quick' }); await until('tested', async () => (await s.state()).check.state === 'done', 100000, 100); return (await s.get('/api/check/report')).json }, before = await report(); assert.equal(before.graphicsComparison, null); assert.ok(before.readable.includes('Comparison:     graphics card and processor not compared yet'))
  await compare(s); await stream.when('runs', (v) => v.graphics.status === 'running' && v.graphics.result === null); fs.writeFileSync(SAYS + '.new', JSON.stringify({ out: answer({ words: ['ok', 'ok', 'MISMATCH', 'ok'] }), code: 1 })); fs.renameSync(SAYS + '.new', SAYS)
  const { graphics } = await stream.when('done', (v) => v.graphics.status === 'done', 20000); assert.equal(graphics.result.kind, 'differs'); assert.equal(graphics.text, ENDS['another result after 2 rounds'][4]); assert.equal(graphics.waits, null); assert.equal(graphics.result.threads, Math.max(1, Math.floor(require('node:os').availableParallelism() / 2)), 'as many threads as Solver study')
  const r = await row(); assert.equal(r.status, 'warn'); assert.ok(r.text.endsWith(graphics.text)); assert.equal(r.fix, graphics.result.meaning); await gone()
  const after = await report(), { text, at, card } = after.graphicsComparison; assert.deepEqual([text, card, Date.parse(at)], [graphics.text, CARD, graphics.result.at]); assert.ok(after.readable.some((l) => l.startsWith('Comparison:     graphics card and processor compared ') && l.endsWith(', ' + CARD + '. ' + graphics.text))); assert.deepEqual(Object.keys(before), Object.keys(after))
  s.send({ op: 'quit' }); assert.equal((await s.ended).code, 0); const again = await start({ data: s.data }); assert.deepEqual((await again.state()).graphics, graphics); assert.ok(fs.existsSync(path.join(s.data, 'reports/graphics-comparison.json')))
})

test('the emergency stop, the end of the program and a crash end it; no program is left', async () => {
  const s = await start(); await s.stream()
  for (const stop of [() => s.good('/api/session/emergency'), async () => s.send({ op: 'emergency', source: 'hotkey' })]) {
    await compare(s); await stop(); await until('stopped', async () => (await s.state()).graphics.status === 'stopped', 2000); await gone(); const v = await s.state(); assert.equal(v.session.state, 'emergency'); assert.equal(v.graphics.text, 'The emergency stop ended the comparison, so it has no result.'); assert.equal(v.graphics.result, null); await s.good('/api/session/reset')
  }
  for (const [what, end] of [['quit', (x) => x.send({ op: 'quit' })], ['the launcher is gone', (x) => x.child.stdin.end()], ['a crash', (x) => x.post('/api/platform/test', { key: 'throw-in-timer-9Zx' })]]) {
    const x = await start(); await x.stream(); await compare(x); const began = performance.now(); end(x); const { at } = await x.ended; assert.ok(at - began < 2500, what + ' took ' + (at - began)); await gone(); assert.equal(fs.existsSync(path.join(x.data, 'reports/graphics-comparison.json')), false, what)
  }
})

test('a page that has given up waiting: its late request does not start a comparison behind the back of the user, and Stop works also then', async () => {
  const s = await start(); await s.stream(); const send = async (where) => { const socket = require('node:net').connect(s.port, '127.0.0.1'); await new Promise((r) => socket.on('connect', r)); await s.state(); s.child.kill('SIGSTOP'); socket.end('POST ' + where + ' HTTP/1.1\r\nHost: 127.0.0.1:' + s.port + '\r\nAuthorization: Bearer ' + s.token + '\r\nContent-Length: 2\r\n\r\n{}'); await wait(300); s.child.kill('SIGCONT'); await s.state(); await wait(300) }
  await send('/api/graphics/run'); assert.equal((await s.state()).graphics.status, 'off'); await until('told in the log', () => s.log.includes('given up waiting for an answer: /api/graphics/run\n')); assert.deepEqual(processes(EXE), [])
  await compare(s); await send('/api/graphics/stop'); assert.equal((await s.state()).graphics.status, 'stopped'); await gone()
})

test('the dashboard is closed: the comparison ends after five seconds, as everything else', async () => {
  const s = await start(), stream = await s.stream(); await compare(s); await wait(1000); assert.equal((await s.state()).graphics.status, 'running'); stream.close(); const closed = performance.now(); await wait(2000); assert.equal((await s.state()).graphics.status, 'running', 'a page that is loaded again takes a moment')
  await until('ended', async () => (await s.state()).graphics.status === 'stopped', 6000); const took = performance.now() - closed; assert.ok(took > 4400 && took < 6500, 'after ' + took); assert.equal((await s.state()).graphics.text, 'The dashboard was closed, so the comparison was ended. It has no result.'); await gone()
})
