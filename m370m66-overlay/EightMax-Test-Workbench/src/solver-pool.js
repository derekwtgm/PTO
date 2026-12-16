/* EightMax Test Workbench 0.24: solver decisions on real OS threads (Node worker_threads).
 *
 * The 0.23 scheduler ran everything cooperatively on one thread: a solver call that never yielded (a runaway
 * synchronous computation) froze every table and could not even be timed out. Here each decision runs in a worker
 * thread, so (a) several decisions run in parallel on several cores, (b) a stalled or crashed worker is terminated and
 * replaced without touching other workers, and (c) a decision that became stale (the table moved on) can really be killed,
 * not just ignored. Used from Node (tools, tests, benchmark); the browser dashboard keeps its Web Worker + native-CLI route.
 */
'use strict';
const { Worker } = require('node:worker_threads'), path = require('node:path');

class WorkerThreadSource {
  /** options: factory (absolute module path exporting createSource(options)), factoryOptions, size, maxQueue, jobTimeoutMs, killStale (default true),
   *  replacementInitRetries (default 2: how many consecutive initialisation failures of a REPLACEMENT worker in one slot are respawned
   *  before the slot counts as failed; the FIRST worker of a slot is never retried) */
  constructor(o) {
    if (!o || !o.factory) throw new Error('A worker factory module is required');
    this.o = { size: 2, maxQueue: 64, jobTimeoutMs: 30000, killStale: true, replacementInitRetries: 2, ...o };
    this.slotInitFails = new Array(this.o.size).fill(0); this.workers = []; this.queue = []; this.closed = false; this.nextId = 0;
    this.stats = { submitted: 0, completed: 0, failed: 0, timeouts: 0, crashes: 0, respawns: 0, killedStale: 0, rejectedFull: 0, busyMs: 0, initFailures: 0 };
    for (let i = 0; i < this.o.size; i++) this.workers.push(this._spawn(i, false));
  }
  _spawn(slot, replacement = true) {
    const W = this.o.Worker || Worker;   // 0.37.0 M6.6: injectable for deterministic tests (a fake worker with the same events)
    const w = { slot, worker: new W(path.join(__dirname, 'solver-worker.js'), { workerData: { factory: this.o.factory, options: this.o.factoryOptions || {} } }), job: null, ready: false, dead: false, started: 0, replacement };
    w.readyPromise = new Promise((res) => { w.markReady = res; });
    w.worker.on('message', (m) => {
      if (w.dead) return;
      if (m.type === 'ready') { w.ready = true; this.slotInitFails[slot] = 0; w.markReady(); this._pump(); return; }
      // 0.37.0 M6.6: an initialisation failure of the FIRST worker of a slot is fatal for the pool and is recorded on the POOL (not
      // only on this record), the worker is not respawned (respawning a deterministic failure was an endless respawn loop that kept
      // the process alive), and every waiting job is answered (a replacement worker gets a bounded number of retries, _initFailed). Before, the worker's normal exit after initError was counted as a crash and respawned; when
      // the 'message' and 'exit' events arrived in the same turn (main thread busy), ready() then read the respawned record and
      // resolved although initialisation had failed.
      if (m.type === 'initError') { this._initFailed(w, m.error); return; }
      const j = w.job; if (!j || j.id !== m.id) return;
      w.job = null; clearTimeout(j.timer); this.stats.busyMs += Date.now() - w.started;
      if (m.error) { this.stats.failed++; j.resolve({ status: 'error', reason: m.error }); } else { this.stats.completed++; j.resolve(m.decision); }
      this._pump();
    });
    const die = (why) => {
      if (w.dead) return;
      if (!w.ready) { this._initFailed(w, why + ' during initialisation'); return; }   // never became ready: an initialisation failure, not a crash to respawn
      w.dead = true; this.stats.crashes++; const j = w.job; w.job = null; if (j) { clearTimeout(j.timer); j.resolve({ status: 'error', reason: why }); }
      if (!this.closed) { this.stats.respawns++; this.workers[slot] = this._spawn(slot); this._pump(); }
    };
    // 0.37.0 M6.6: stats.crashes counts only workers that had become ready; an end before 'ready' counts in stats.initFailures only.
    w.worker.on('error', (e) => die('Worker crashed: ' + e.message));
    w.worker.on('exit', (code) => die('Worker exited with code ' + code));
    w.kill = (why) => { const j = w.job; if (j) clearTimeout(j.timer); w.dead = true; w.job = null; if (j) j.resolve({ status: 'cancelled', reason: why }); w.worker.terminate(); if (!this.closed) { this.stats.respawns++; this.workers[slot] = this._spawn(slot); this._pump(); } };
    return w;
  }
  _initFailed(w, error) {
    if (w.dead) return;
    w.dead = true; w.initError = error; this.stats.initFailures++;
    w.markReady(); try { w.worker.terminate(); } catch (e) { /* already gone */ }
    // A REPLACEMENT (after a crash, timeout or stale kill of a ready worker) that fails before it is ready is respawned up to
    // replacementInitRetries consecutive times (a transient failure must not shrink the pool for good); the first worker of a slot,
    // or a replacement past that bound, is a failure of the pool: no respawn loop, ready() rejects from then on.
    if (w.replacement && !this.closed && ++this.slotInitFails[w.slot] <= this.o.replacementInitRetries) {
      this.stats.respawns++; this.workers[w.slot] = this._spawn(w.slot); this._pump(); return;
    }
    if (!this.initError) this.initError = error;
    if (!this.workers.some((x) => !x.dead)) for (const j of this.queue.splice(0)) j.resolve({ status: 'error', reason: 'Worker failed to initialise: ' + this.initError });
  }
  /** Shape expected by SolverService: decide(req, ctx) -> decision | {status:'error'}. */
  decide(req, ctx) {
    if (this.closed) return Promise.resolve({ status: 'error', reason: 'Pool closed' });
    if (this.initError && !this.workers.some((x) => !x.dead)) return Promise.resolve({ status: 'error', reason: 'Worker failed to initialise: ' + this.initError });
    if (this.queue.length >= this.o.maxQueue) { this.stats.rejectedFull++; return Promise.resolve({ status: 'error', reason: 'Worker queue full' }); }
    this.stats.submitted++;
    return new Promise((resolve) => {
      const job = { id: ++this.nextId, req, resolve, ctx, timer: null, poll: null };
      if (ctx && typeof ctx.cancelled === 'function') job.poll = setInterval(() => { if (ctx.cancelled()) { clearInterval(job.poll); const i = this.queue.indexOf(job); if (i >= 0) { this.queue.splice(i, 1); resolve({ status: 'cancelled', reason: 'Cancelled before start' }); return; } const w = this.workers.find((x) => x.job === job); if (w && this.o.killStale) { this.stats.killedStale++; w.kill('Cancelled: the table moved on'); } } }, 20);
      if (job.poll && job.poll.unref) job.poll.unref();
      const done = resolve; job.resolve = (v) => { if (job.poll) clearInterval(job.poll); done(v); };
      this.queue.push(job); this._pump();
    });
  }
  _pump() {
    for (const w of this.workers) {
      if (!this.queue.length) return;
      if (w.dead || !w.ready || w.job) continue;
      const j = this.queue.shift(); w.job = j; w.started = Date.now();
      j.timer = setTimeout(() => { this.stats.timeouts++; if (w.job === j) { w.job = null; j.resolve({ status: 'error', reason: 'Worker exceeded ' + this.o.jobTimeoutMs + ' ms and was terminated' }); w.dead = true; w.worker.terminate(); this.stats.respawns++; this.workers[w.slot] = this._spawn(w.slot); this._pump(); } }, this.o.jobTimeoutMs);
      w.worker.postMessage({ id: j.id, req: j.req });
    }
  }
  /** Resolves when every worker is ready; rejects when any worker failed to initialise or the pool was closed. Never hangs on a
   *  worker that died: die()/close() settle its readyPromise and the loop re-reads the CURRENT records. */
  async ready() {
    for (;;) {
      if (this.initError) throw new Error('Worker failed to initialise: ' + this.initError);
      if (this.closed) throw new Error('Pool closed before it was ready');
      const waiting = this.workers.filter((w) => !w.ready);
      if (!waiting.length) return;
      await Promise.all(waiting.map((w) => w.readyPromise));
    }
  }
  /** size = configured slots; alive = workers not ended (a slot whose worker failed to initialise stays dead and is not counted). */
  info() { return { size: this.workers.length, alive: this.workers.filter((w) => !w.dead).length, busy: this.workers.filter((w) => w.job).length, queued: this.queue.length, ...this.stats }; }
  /** 0.37.0 M6.6: also answers RUNNING jobs (their timers were left armed before) and marks the workers dead first so their exits are
   *  not counted as crashes; idempotent. */
  async close() {
    this.closed = true;
    for (const j of this.queue.splice(0)) j.resolve({ status: 'cancelled', reason: 'Pool closed' });
    const ws = this.workers.slice();
    for (const w of ws) { const j = w.job; w.job = null; w.dead = true; if (j) { clearTimeout(j.timer); j.resolve({ status: 'cancelled', reason: 'Pool closed' }); } w.markReady(); }
    await Promise.all(ws.map((w) => w.worker.terminate()));
  }
}
module.exports = { WorkerThreadSource };
