// How busy the PC is: processor, memory, NVIDIA graphics card, decision times. One sample every 2 seconds.
'use strict'
const os = require('node:os'), fs = require('node:fs'), path = require('node:path')
const { spawn } = require('node:child_process'), { EventEmitter } = require('node:events')

const POINTS = 150, MIB = 1024 * 1024
const SMI_ARGS = ['--query-gpu=name,utilization.gpu,memory.used,memory.total,temperature.gpu', '--format=csv,noheader,nounits']
const TIMES = { everyMs: 2000, silentMs: 20000, singleMs: 10000, retryMs: 10 * 60 * 1000, steadyMs: 60000 }
const AT_ONCE = 3                        // so often in a row a report program that has fallen silent is started again without waiting
const USE = 'This is only information: the live solver runs on the processor. Solver study can use the graphics card for some calculations.'
const GPU_TEXT = {
  looking: 'Looking for an NVIDIA graphics card. ' + USE,
  none: 'The load of the graphics card cannot be shown on this PC. That needs an NVIDIA card and its driver. ' + USE,
  ended: 'The graphics card does not report its load at the moment. The program tries again every 10 minutes. ' + USE,
  unreadable: 'The NVIDIA driver answered in a way this program does not understand, so the load of the graphics card cannot be shown. ' + USE,
}

/** Where the NVIDIA driver puts its report program: System32 since 2016, its own folder before. */
function smiPlaces(env = process.env) {
  if (process.platform !== 'win32') return ['/usr/bin/nvidia-smi']
  const system = env.SystemRoot || env.windir || 'C:\\Windows', programs = [env.ProgramW6432, env.ProgramFiles, 'C:\\Program Files']
  return [path.join(system, 'System32', 'nvidia-smi.exe'), ...programs.filter(Boolean).map((p) => path.join(p, 'NVIDIA Corporation', 'NVSMI', 'nvidia-smi.exe'))]
}

/** One line of the report program: { name, percent|null, memoryUsedMB, memoryTotalMB, temperatureC|null }, or null when it is something else. */
function parseSmi(line) {
  const parts = line.split(',').map((x) => x.trim())
  if (parts.length < 5) return null
  const number = (x, max) => (/^\d{1,8}(\.\d+)?$/.test(x) && Number(x) <= max ? Math.round(Number(x)) : null)
  const [percent, used, total, temperature] = parts.slice(-4)
  const card = { name: parts.slice(0, -4).join(', ').slice(0, 80), percent: number(percent, 100), memoryUsedMB: number(used, 1e8), memoryTotalMB: number(total, 1e8), temperatureC: number(temperature, 200) }
  return card.name && card.memoryUsedMB !== null && card.memoryTotalMB > 0 ? card : null
}

const whole = (x) => (x === null ? null : Math.round(x))

function processorTimes() {
  let idle = 0, total = 0
  for (const { times } of os.cpus()) { idle += times.idle; for (const k in times) total += times[k] }
  return { idle, total }
}

class Monitor extends EventEmitter {
  /** o: { latency() -> { of (whose decisions), count, last, p50, p95, max, over, late, lighter, limit, recent }, log, places (where to look for nvidia-smi), times } */
  constructor(o) {
    super()
    this.latency = o.latency; this.log = o.log; this.places = o.places || smiPlaces(); this.times = { ...TIMES, ...o.times }
    const cpus = os.cpus()
    this.processor = { name: ((cpus[0] && cpus[0].model) || 'Unknown processor').replace(/\s+/g, ' ').trim(), threads: cpus.length || os.availableParallelism() }
    this.percent = 0; this.gpu = { available: false, text: GPU_TEXT.looking }; this.card = null      // card: the last one seen, for the report
    this.loop = true                                      // one report program that goes on, or a new one for every question
    this.again = 0
    this.series = { cpu: [], memory: [], gpu: [], p50: [], p95: [] }
    this.before = processorTimes(); this.counted = { of: null, count: 0 }
  }

  start() {
    this.timer = setInterval(() => this.sample(), this.times.everyMs)
    this.watchCard()
  }

  stop() {
    this.stopped = true
    clearInterval(this.timer); clearTimeout(this.retry); clearTimeout(this.silence)
    if (this.child) this.child.kill()
  }

  memory() {
    const total = os.totalmem(), used = total - os.freemem()
    return { percent: Math.round(used / total * 100), usedMB: Math.round(used / MIB), totalMB: Math.round(total / MIB), appMB: Math.round(process.memoryUsage.rss() / MIB) }
  }

  view() {
    const { count, last, p50, p95, max, over, late, lighter, limit } = this.latency()
    return { cpu: { percent: this.percent, ...this.processor }, memory: this.memory(), gpu: this.gpu,
      latency: { count, last: whole(last), p50: whole(p50), p95: whole(p95), max: whole(max), over, late, lighter, limit }, series: { everyMs: this.times.everyMs, ...this.series } }
  }

  sample() {
    const now = processorTimes(), total = now.total - this.before.total
    if (total > 0) this.percent = Math.min(100, Math.max(0, Math.round((1 - (now.idle - this.before.idle) / total) * 100)))
    this.before = now
    const point = { cpu: this.percent, memory: this.memory().percent, gpu: this.gpu.available ? this.gpu.percent : null, ...this.newDecisions() }
    for (const name in point) { this.series[name].push(point[name]); if (this.series[name].length > POINTS) this.series[name].shift() }
    this.emit('sample', { ...point, appMB: Math.round(process.memoryUsage.rss() / MIB) })
  }

  /** Times of the decisions since the last sample, so that the chart shows how it is now. */
  newDecisions() {
    const { of, count, recent } = this.latency(), before = of !== this.counted.of ? count : count < this.counted.count ? 0 : this.counted.count
    this.counted = { of, count }
    const fresh = count > before ? recent.slice(before - count).sort((a, b) => a - b) : [], at = (share) => (fresh.length ? whole(fresh[Math.floor(fresh.length * share)]) : null)
    return { p50: at(0.5), p95: at(0.95) }
  }

  // ------------------------------------------------------------------ graphics card

  watchCard() {
    if (this.stopped) return
    const file = this.places.find((p) => fs.existsSync(p))
    if (!file) return this.noCard('none')
    const { loop } = this
    let child
    try { child = spawn(file, loop ? [...SMI_ARGS, '-l', '2'] : SMI_ARGS, { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }) } catch (e) { return this.noCard('ended', e.code || e.message) }
    this.child = child
    const since = performance.now()
    let rest = '', heard = false, strange = 0, cards = [], timer = null
    const over = () => { if (this.child !== child) return false; this.child = null; clearTimeout(this.silence); clearTimeout(timer); child.kill(); return true }
    const give = (why, detail) => { if (over()) this.noCard(why, detail) }
    // A program that has worked is started again at once: after the PC has slept, its time is up before the next line can come.
    const lost = (detail) => {
      if (heard && performance.now() - since > this.times.steadyMs) this.again = 0
      if (!heard || !loop || this.again >= AT_ONCE) return give('ended', detail)
      if (over()) { this.again++; this.gpu = { available: false, text: GPU_TEXT.looking }; this.watchCard() }
    }
    const silent = () => {
      if (!loop || heard) return lost('no answer')
      // Perhaps it keeps its lines back until many have come together. A program that ends has to hand them over.
      if (over()) { this.loop = false; this.watchCard() }
    }
    const listen = () => { clearTimeout(this.silence); this.silence = setTimeout(silent, this.times.silentMs) }
    listen()
    child.on('error', (e) => give('ended', e.code || e.message))
    child.on('close', (code) => {
      if (loop || !cards.length) return strange ? give('unreadable', 'ended with code ' + code) : lost('ended with code ' + code)
      if (over()) { this.showCard(cards); this.retry = setTimeout(() => this.watchCard(), this.times.singleMs).unref() }
    })
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', (text) => {
      if (this.child !== child) return                    // it has been given up; its last words are no news
      const lines = (rest + text).split('\n')
      rest = lines.pop().slice(-1000)
      for (const line of lines) {
        if (!line.trim()) continue
        heard = true
        const card = parseSmi(line)
        if (!card) { if (++strange >= 3) return give('unreadable', 'strange answer'); continue }
        strange = 0; cards.push(card)
      }
      if (!cards.length || !loop) return
      listen()
      // A PC with several cards prints one line for each at the same moment.
      clearTimeout(timer); timer = setTimeout(() => { this.showCard(cards); cards = [] }, 100)
    })
  }

  /** The card with the most memory is the one Solver study would use. */
  showCard(cards) {
    const { percent, ...card } = cards.reduce((a, b) => (b.memoryTotalMB > a.memoryTotalMB ? b : a))
    this.card = card
    this.gpu = percent === null
      ? { available: false, text: 'The graphics card (' + card.name + ') does not report its load. ' + USE }
      : { available: true, name: card.name, percent, memoryUsedMB: card.memoryUsedMB, memoryTotalMB: card.memoryTotalMB, temperatureC: card.temperatureC, text: USE }
  }

  noCard(why, detail) {
    if (this.stopped) return
    if (detail) this.log('Graphics card monitor: ' + detail)
    this.gpu = { available: false, text: GPU_TEXT[why] }
    clearTimeout(this.retry); this.retry = setTimeout(() => this.watchCard(), this.times.retryMs)
    this.retry.unref()
  }
}

module.exports = { Monitor, parseSmi, smiPlaces, GPU_TEXT }
