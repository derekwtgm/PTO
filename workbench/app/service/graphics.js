// "Compare graphics card and processor" on the page Check & repair: the self test of the full solver, the program behind "Solver study". It solves the same
// situations with the processor alone and with the help of the card, looks whether both come to the same result, and measures the time of a large one.
'use strict'
const fs = require('node:fs'), path = require('node:path'), { spawn } = require('node:child_process'), { EventEmitter } = require('node:events')
const { sha256Of } = require('./solver.js'), { swapIn } = require('./settings.js'), { startProblem, endOf } = require('./study.js')

const LIMIT_MS = 20 * 60000              // the test has no limit of its own, and a driver can hang
const ASLEEP_MS = 10000                  // longer than any busy PC lets a timer wait
const MOST = 64 * 1024                   // so much output is read; a whole test says less than 2 KB
const KEPT = 'graphics-comparison.json', FORMAT = 'eightmax-graphics'

const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's'), factor = (x) => (x < 10 ? x.toFixed(1) : String(Math.round(x))) + ' times', capital = (text) => text[0].toUpperCase() + text.slice(1)
/** "45 seconds", "1 minute 5 seconds", "20 minutes" */
const duration = (seconds) => { const m = Math.floor(seconds / 60), s = Math.floor(seconds % 60); return [m && plural(m, 'minute'), (s || !m) && plural(s, 'second')].filter(Boolean).join(' ') }

const REPAIR = 'Press "Repair files" on this page, then compare again.', PROTECTION = 'Open Windows Security, look under "Protection history" and allow the file. ' + REPAIR
const TEXT = {
  off: 'Graphics card and processor were not compared yet.',
  missing: 'The comparison could not start because the program file of Solver study is missing. Windows Security may have removed it. ' + PROTECTION,
  changed: 'The comparison was not started because the program file of Solver study is not the original one. ' + REPAIR,
  blocked: 'Windows did not allow the comparison to start. ' + PROTECTION,
  ended: 'The comparison could not be started. Restart the PC, then compare again.',
  stopped: 'You stopped the comparison, so it has no result.',
  asleep: 'The PC was asleep or did not react for a while. The measured times would be wrong, so the comparison was ended. Please start it again.',
}

// ------------------------------------------------------------------ the words for a result

const USES = 'Solver study can use a graphics card for calculations on the flop and the turn between two players. The live solver and the tables never use one.'      // not "only": with three or more players it can use an NVIDIA card too, in another way that this test does not look at
const WITHOUT = 'in Solver study choose "CPU only" under "Graphics card".', RENEW = 'install the newest driver from the maker of the card, restart the PC, then compare again.', NO_FAULT = 'this is no fault: Solver study calculates with the processor.'
/** For every way a comparison can end: what came out, and what to do now. A speed is only told when it was measured and both came to the same result. */
const SAYS = {
  measured: ({ times, processorSeconds, cardSeconds }) => {
    const says = (what, how, advice) => ['The graphics card ' + what + ': with it a large calculation on the flop ' + how + ' as with the processor alone. Both came to the same result.', advice]
    if (times > 1) return says(times < 1.2 ? 'helps a little' : 'helps', 'was ' + factor(times) + ' as fast', 'You do not have to change anything. This was one calculation, measured on this PC. Others can gain more or less.')
    if (times < 1) return says('does not help, it is slower', 'took ' + factor(Math.max(1.1, cardSeconds / processorSeconds)) + ' as long', capital(WITHOUT) + ' On this PC it is faster without the card.')
    return says('makes no difference', 'took about as long', 'You do not have to change anything.')
  },
  differs: () => ['The graphics card did not come to the same result as the processor, so its results cannot be trusted.', capital(WITHOUT) + ' A new driver may solve the problem: ' + RENEW],
  unused: () => ['It is not known whether the graphics card is faster: the large calculation did not run on it, so no time was measured. In small calculations it came to the same result as the processor.', 'Often the memory of the card is too small, or other programs use it. Close other programs, then compare again.'],
  broke: () => ['The graphics card stopped in the middle of the comparison, and the processor went on alone. So nothing is known about its speed and its results.', capital(RENEW) + ' If it happens again, do not use the card: ' + WITHOUT],
  none: () => ['No graphics card was found that can be used for calculations, so there is nothing to compare.', capital(NO_FAULT)],
  driver: () => ['No graphics card can be used, because this PC has no driver for calculations on one. So there is nothing to compare.', 'If your PC has a graphics card, ' + RENEW + ' Without a card ' + NO_FAULT],
  unfit: () => ['The graphics card was found, but the solver cannot calculate on it. So there is nothing to compare.', capital(RENEW) + ' If that does not help, ' + NO_FAULT],
  memory: () => ['Graphics card and processor could not be compared, because there was not enough free memory.', 'Close other programs, for example browser windows, then compare again.'],
  crashed: () => ['The comparison of graphics card and processor ended unexpectedly before it was finished. It has no result.', 'The driver of the graphics card can be the reason: ' + RENEW],
  slow: ({ seconds }) => ['The comparison of graphics card and processor was not finished after ' + duration(seconds) + ', so it was ended. It has no result.', 'Close other programs, restart the PC, then compare again.'],
  unclear: () => ['The comparison of graphics card and processor has no result, because the answer of the test program could not be understood.', 'Compare again. If that does not help, send the files from the log folder to the person who helps you.'],
}
const NOTHING = { card: null, memoryMB: null, processorSeconds: null, cardSeconds: null, times: null, agreed: null, instead: null, detail: null }

/** A result with its words. instead: the NVIDIA card that was not used. The solver takes the card that reports the most memory, and that can be a built-in one. */
function told(r) {
  const [text, advice] = SAYS[r.kind](r), other = r.instead ? ' This was the ' + r.card + ', not your ' + r.instead + '. Solver study takes the same one, because it reports more memory.' : ''
  return { ...r, text: text + other, meaning: advice + ' ' + USES }
}

// ------------------------------------------------------------------ what the program says

const LINE = {
  card: /^ {2}GPU: (.+) \((\d{1,8}) MB\)$/s, none: /^ {2}No usable GPU: (.+)$/s, unbuilt: /^ {4}could not build the spot: (.*)$/s, unused: /^ {4}The GPU was not used: ?(.*)$/s,
  check: /^ {4}after \d{1,4} iterations: +CPU \S+%  GPU \S+%  (?:\(difference \S+%\) )?(ok|MISMATCH)$/,
  speed: /^ {4}CPU (\d{1,7}\.\d\d) s per iteration, GPU (\d{1,7}\.\d\d) s per iteration( \(GPU not used\))?$/, times: /^ {4}speed-up (\d{1,7}\.\d)x$/, small: /^ {4}GPU with 16-bit storage \d+\.\d\d s per iteration /,
  end: /^ {2}(PASS|FAIL): /,
}
/** The name comes from the driver of the card. Only what can be shown on one line is taken from it. */
const nameOf = (text) => [...String(text).replace(/[\p{C}\p{Z}\s]+/gu, ' ').trim()].slice(0, 80).join('').trim()
/** A reason in the words of the program, for the log and the report. */
const reason = (text) => String(text || '').replace(/[^\x20-\x7e]+/g, ' ').trim().slice(0, 200)

/** Makes a result of the output and the exit code. All lines must fit together; what does not fit is no result. */
function understand(out, err, code) {
  const lines = out.replace(/\r/g, '').split('\n'), every = (name, from = lines) => from.map((l) => LINE[name].exec(l)).filter(Boolean), upTo = (name) => { const at = lines.findIndex((l) => LINE[name].test(l)); return at < 0 ? lines : lines.slice(0, at) }, unclear = { kind: 'unclear' }
  if (code === 2) {
    const detail = reason(every('none')[0]?.[1]), named = /^(.+?)(?:: (?:cannot |kernel build failed|work-group too small)| has too little local memory)/.exec(detail)
    if (detail === 'no OpenCL GPU found') return { kind: 'none', detail }
    if (/^(?:no OpenCL (?:driver|platform)|OpenCL driver lacks)\b/.test(detail)) return { kind: 'driver', detail }
    return named ? { kind: 'unfit', card: nameOf(named[1]), detail } : unclear
  }
  const cards = every('card'), ends = every('end'), before = upTo('speed'), after = lines.slice(before.length), checks = every('check', before), [unbuilt] = every('unbuilt', before), [unused] = every('unused', before), [speed, second] = every('speed')
  const found = { card: nameOf(cards[0]?.[1] || ''), memoryMB: Number(cards[0]?.[2]) }
  if (cards.length !== 1 || !found.card || second) return unclear
  if (code === 1 && unused && !checks.length) return { kind: 'unfit', ...found, detail: reason(unused[1]) }
  // Without memory for one of two calculations the program goes on and compares the other one with an older number. What it says after that means nothing.
  const wrong = every('check', upTo('unbuilt')).some((c) => c[1] === 'MISMATCH')
  if (code === 1 && wrong) return { kind: 'differs', ...found, agreed: false }
  // When the card gives up in the middle, the processor goes on alone, and then it is compared with itself. The program tells that only beside its answer. One line
  // of the second kind belongs to the part about the speed, when the card is missing there.
  const says = (what) => err.split('\n').filter((l) => l.includes(what)), stops = says('GPU stopped ('), not = says('GPU not used: '), expected = speed && (speed[3] || !every('small', after).length) ? 1 : 0
  if (stops.length || not.length > expected || unused) return { kind: 'broke', ...found, detail: reason(stops[0] || not[0] || unused[1]) }
  if (unbuilt) return { kind: 'memory', ...found, detail: reason(unbuilt[1]) }
  if (code !== 0 || wrong || checks.length !== 4 || !speed || ends.length !== 1 || ends[0][1] !== 'PASS') return unclear
  if (speed[3]) return { kind: 'unused', ...found, agreed: true, detail: reason(every('unused', after)[0]?.[1]) }
  const processorSeconds = Number(speed[1]), cardSeconds = Number(speed[2]), said = every('times', after), x = Number(said[0]?.[1])
  // The three numbers are rounded. More than that they must not differ.
  const least = (processorSeconds - 0.006) / (cardSeconds + 0.006) - 0.06, most = (processorSeconds + 0.006) / Math.max(cardSeconds - 0.006, 0.0001) + 0.06
  if (said.length !== 1 || !(processorSeconds > 0) || !(x >= least && x <= most)) return unclear
  return { kind: 'measured', ...found, agreed: true, processorSeconds, cardSeconds, times: x >= 1 ? x : Math.max(0.01, Math.round(processorSeconds / cardSeconds * 100) / 100) }
}

// ------------------------------------------------------------------ the last result, kept for the next start of the program

/** Only the facts are kept, the words are made again. Another program has another speed, so a result belongs to one program file. */
function read(file, program) {
  try {
    const { format, version, sha256, result: r } = JSON.parse(fs.readFileSync(file, 'utf8')), number = (x) => Number.isFinite(x) && x >= 0, name = (x) => (typeof x === 'string' && nameOf(x)) || null, card = name(r.card), measured = r.kind === 'measured'
    if (format !== FORMAT || version !== 1 || sha256 !== program || typeof r.kind !== 'string' || !Object.hasOwn(SAYS, r.kind) || ![r.at, r.seconds, r.threads].every(number)) return null
    if (measured && !(card && [r.memoryMB, r.processorSeconds, r.cardSeconds, r.times].every(number) && r.processorSeconds > 0 && r.times > 0)) return null
    return told({ at: r.at, seconds: r.seconds, threads: r.threads, kind: r.kind, ...NOTHING, card, memoryMB: number(r.memoryMB) ? r.memoryMB : null, ...(measured && { processorSeconds: r.processorSeconds, cardSeconds: r.cardSeconds, times: r.times }),
      agreed: typeof r.agreed === 'boolean' ? r.agreed : null, instead: card && name(r.instead), detail: reason(r.detail) || null })
  } catch { return null }
}

const NVIDIA = /nvidia|geforce|quadro|tesla|\b[rg]tx\b/i

class Comparison extends EventEmitter {
  #job = null                            // what runs now: { child, since, looked, ticker, limit, out, err, size }
  #gone = Promise.resolve()              // resolves when the programs of all comparisons before have ended
  #saving = Promise.resolve()

  /** o: { exe, sha256, threads, cwd, dir (reports folder), log, nvidia() -> name of the NVIDIA card in this PC or null, limitMs, asleepMs } */
  constructor(o) {
    super()
    this.o = { nvidia: () => null, limitMs: LIMIT_MS, asleepMs: ASLEEP_MS, ...o }; this.file = path.join(o.dir, KEPT)
    this.last = read(this.file, o.sha256); this.now = this.last ? { status: 'done', text: this.last.text } : { status: 'off', text: TEXT.off }
  }

  get running() { return this.#job !== null }

  /** result: the last comparison that came to an end by itself, also one of an earlier start of the program, or null. */
  view() {
    const job = this.#job
    if (!job) return { ...this.now, result: this.last }
    return { status: 'running', text: 'The comparison has been running for ' + duration((performance.now() - job.since) / 1000) + '. How long it takes is different on every PC. After ' + duration(this.o.limitMs / 1000) + ' it ends by itself.', result: this.last }
  }

  /** Returns at once; the state shows how it goes. Starting twice does nothing. */
  start() {
    if (this.#job) return
    const now = performance.now(), { limitMs, asleepMs } = this.o, job = this.#job = { child: null, since: now, looked: now, out: '', err: '', size: 0 }
    job.limit = setTimeout(() => this.#found(job, { kind: 'slow' }, 'ended after ' + limitMs + ' ms'), limitMs)
    job.ticker = setInterval(() => {
      // The clock goes on while the PC sleeps, also that of the program: a time measured across it is wrong.
      const gap = performance.now() - job.looked; job.looked += gap
      if (gap > asleepMs) this.stop(TEXT.asleep); else this.emit('change')
    }, 1000)
    this.emit('change')
    this.#run(job).catch((e) => { if (this.#job === job) this.#over('failed', TEXT.ended, 'not started, ' + (e.stack || e)) })
  }

  async #run(job) {
    const { exe, sha256, threads, cwd } = this.o, here = () => this.#job === job, no = (e) => { if (here()) this.#over('failed', TEXT[startProblem(e.code)], 'not started, ' + (e.code || e.message)) }
    await this.#gone                     // the program of a comparison that was just stopped would disturb this one
    let sum, child
    try { sum = await sha256Of(exe) } catch (e) { return no(e) }
    if (!here()) return
    if (sum !== sha256) return this.#over('failed', TEXT.changed, 'not started, wrong SHA-256')
    // Whatever somebody has set for trying out the solver must not change the answer; one of these variables even puts an emulator in the place of the card.
    const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(eightmax|em)_/i.test(name)))
    // Without an input the question "Press Enter to close" at the end of the Windows program is answered at once.
    try { child = job.child = spawn(exe, ['--gpu-test'], { cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...env, EIGHTMAX_THREADS: String(threads) } }) } catch (e) { return no(e) }
    child.on('error', no)
    child.on('close', (code, signal) => {
      // The program says everything at its end. When it says nothing, it has crashed or was ended from outside.
      const how = signal ? 'ended by ' + signal : 'ended with code ' + code, crashed = signal || ![0, 1, 2].includes(code) || (code === 1 && !job.out.trim())
      if (here()) this.#found(job, crashed ? { kind: 'crashed', detail: how } : understand(job.out, job.err, code), how)
    })
    for (const [stream, name] of [[child.stdout, 'out'], [child.stderr, 'err']]) stream.setEncoding('utf8').on('data', (d) => {
      if (!here()) return
      if ((job.size += d.length) > MOST) this.#found(job, { kind: 'unclear' }, 'too much output'); else job[name] += d
    })
  }

  /** The comparison came to an end by itself, well or not: this is the last result from now on. */
  #found(job, facts, how) {
    const nvidia = nameOf(this.o.nvidia() || ''), r = { at: Date.now(), seconds: Math.round((performance.now() - job.since) / 1000), threads: this.o.threads, ...NOTHING, ...facts }
    if (r.card && nvidia && !NVIDIA.test(r.card)) r.instead = nvidia
    this.last = told(r); this.#over('done', this.last.text, r.kind + ', ' + how + '\n' + (job.out + '\n' + job.err).trim().slice(0, 3000))
    this.#saving = this.#saving.then(async () => { await fs.promises.mkdir(this.o.dir, { recursive: true }); await swapIn(this.file, JSON.stringify({ format: FORMAT, version: 1, sha256: this.o.sha256, result: r }, null, 2) + '\n') })
      .catch((e) => this.o.log('The result of the comparison could not be saved: ' + (e.code || e.message)))
  }

  #over(status, text, detail) {
    const { child, ticker, limit } = this.#job
    this.#job = null; clearInterval(ticker); clearTimeout(limit); this.#gone = Promise.all([this.#gone, endOf(child)])
    this.o.log('Comparison of graphics card and processor: ' + detail)
    this.now = { status, text }; this.emit('change')
  }

  /** Ends a comparison that runs; the result of an earlier one stays. Resolves when its program is gone and the last result is written. */
  stop(text = TEXT.stopped) {
    if (this.#job) this.#over('stopped', text, 'stopped. ' + text)
    return Promise.all([this.#gone, this.#saving])
  }
}

module.exports = { Comparison, TEXT, understand, told, NOTHING }
