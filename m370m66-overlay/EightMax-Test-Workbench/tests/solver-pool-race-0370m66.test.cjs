'use strict';
// 0.37.0 M6.6 package SP: regression tests for the solver-pool defects found under load (docs/SOLVER-POOL-TIMEOUT-0.37.0-M6.6.md).
// The event orders that load produced by chance are produced here on purpose with a fake worker (same events as node:worker_threads
// Worker: 'message', 'error', 'exit'; terminate() returns a promise), so every test is deterministic and needs no CPU load.
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), { EventEmitter } = require('node:events');
const { WorkerThreadSource } = require('../src/solver-pool.js');

/** A controllable stand-in for a worker thread. Every instance is recorded in `made` so a test can drive it. */
function fakeWorkers() {
  const made = [];
  class FakeWorker extends EventEmitter {
    constructor(file, opts) { super(); this.file = file; this.opts = opts; this.posted = []; this.terminated = false; made.push(this); }
    postMessage(m) { this.posted.push(m); }
    terminate() { if (!this.terminated) { this.terminated = true; setImmediate(() => this.emit('exit', 1)); } return Promise.resolve(1); }
  }
  return { FakeWorker, made };
}
const tick = () => new Promise((r) => setImmediate(r));
const withTimeout = (p, ms, what) => Promise.race([p, new Promise((_, rej) => { const t = setTimeout(() => rej(new Error(what + ' did not settle within ' + ms + ' ms')), ms); t.unref(); })]);

test('initError and the worker exit in the SAME turn (main thread busy): ready() rejects, nothing is respawned', async () => {
  const { FakeWorker, made } = fakeWorkers();
  const p = new WorkerThreadSource({ factory: 'x', size: 1, Worker: FakeWorker });
  try {
    const r = p.ready();
    // what node:worker_threads does when the main thread was busy while the worker failed: both events from one native callback,
    // no microtask in between (shown by the order probe in the doc). The old code respawned here and ready() then read the respawn.
    made[0].emit('message', { type: 'initError', error: "Cannot find module 'does-not-exist.cjs'" }); made[0].emit('exit', 0);
    await assert.rejects(withTimeout(r, 2000, 'ready()'), /failed to initialise: Cannot find module/);
    assert.equal(made.length, 1, 'no replacement worker was started for a failed initialisation');
    const i = p.info(); assert.equal(i.respawns, 0); assert.equal(i.crashes, 0); assert.equal(i.initFailures, 1);
    await assert.rejects(p.ready(), /failed to initialise/, 'a second ready() rejects too');
  } finally { await p.close(); }
});

test('initError handled first, exit later: same verdict, still no respawn (the old code respawned endlessly here)', async () => {
  const { FakeWorker, made } = fakeWorkers();
  const p = new WorkerThreadSource({ factory: 'x', size: 2, Worker: FakeWorker });
  try {
    made[0].emit('message', { type: 'initError', error: 'boom' }); await tick(); made[0].emit('exit', 0); await tick();
    made[1].emit('message', { type: 'ready' });
    await assert.rejects(withTimeout(p.ready(), 2000, 'ready()'), /failed to initialise: boom/);
    assert.equal(made.length, 2); assert.equal(p.info().respawns, 0);
  } finally { await p.close(); }
});

test('a worker that exits during initialisation without an initError message: ready() rejects instead of hanging', async () => {
  const { FakeWorker, made } = fakeWorkers();
  const p = new WorkerThreadSource({ factory: 'x', size: 1, Worker: FakeWorker });
  try {
    const r = p.ready(); made[0].emit('exit', 7);
    await assert.rejects(withTimeout(r, 2000, 'ready()'), /failed to initialise: Worker exited with code 7 during initialisation/);
    assert.equal(made.length, 1); assert.equal(p.info().respawns, 0);
    // review finding 2: an end before 'ready' is an initialisation failure, not a crash (counted once, in initFailures only)
    assert.equal(p.info().crashes, 0); assert.equal(p.info().initFailures, 1); assert.equal(p.info().alive, 0);
  } finally { await p.close(); }
});

test('jobs never wait forever on a pool whose workers failed to initialise', async () => {
  const { FakeWorker, made } = fakeWorkers();
  const p = new WorkerThreadSource({ factory: 'x', size: 1, Worker: FakeWorker });
  try {
    const queued = p.decide({ stateKey: 'a' });   // submitted before the failure: queued, no ready worker
    made[0].emit('message', { type: 'initError', error: 'bad factory' });
    const q = await withTimeout(queued, 2000, 'queued job'); assert.equal(q.status, 'error'); assert.match(q.reason, /failed to initialise: bad factory/);
    const later = await withTimeout(p.decide({ stateKey: 'b' }), 2000, 'later job'); assert.equal(later.status, 'error'); assert.match(later.reason, /failed to initialise/);
  } finally { await p.close(); }
});

test('close() settles a pending ready(), answers RUNNING jobs and clears their timers; a crash after ready is still respawned', async () => {
  const { FakeWorker, made } = fakeWorkers();
  const p = new WorkerThreadSource({ factory: 'x', size: 1, Worker: FakeWorker, jobTimeoutMs: 600000 });
  made[0].emit('message', { type: 'ready' }); await p.ready();
  // a crash of a READY worker keeps the 6.4 behaviour: the job fails, the worker is replaced
  const crashed = p.decide({ stateKey: 'c' }); made[0].emit('exit', 3);
  const c = await crashed; assert.equal(c.status, 'error'); assert.match(c.reason, /exited with code 3/); assert.equal(p.info().respawns, 1); assert.equal(made.length, 2);
  const pendingReady = p.ready();   // the replacement is not ready yet
  made[1].emit('message', { type: 'ready' }); await pendingReady;
  const running = p.decide({ stateKey: 'r' }); assert.equal(p.info().busy, 1, 'the job runs (its 600 s timer is armed)');
  const q = new WorkerThreadSource({ factory: 'x', size: 1, Worker: FakeWorker }); const neverReady = q.ready();
  await p.close(); await q.close();
  const r = await withTimeout(running, 2000, 'running job'); assert.equal(r.status, 'cancelled'); assert.match(r.reason, /Pool closed/);
  await assert.rejects(withTimeout(neverReady, 2000, 'ready() of a closed pool'), /closed/);
  assert.equal(p.info().crashes, 1, 'the exits caused by close() are not counted as crashes');
  assert.ok(made.slice(1).every((w) => w.terminated), 'every live worker was terminated (made[0] had already exited)');
  // a 600 s job timer left armed would keep this file alive; node --test would then hit its file timeout (the observed hang)
});

test('real worker threads: a failing factory is not respawned in a loop, even when the main thread is busy while it fails', async () => {
  const p = new WorkerThreadSource({ factory: path.join(__dirname, 'does-not-exist.cjs'), size: 1 });
  try {
    const end = Date.now() + 400; while (Date.now() < end) { /* keep the main thread busy, as a loaded machine does */ }
    await assert.rejects(withTimeout(p.ready(), 20000, 'ready()'), /failed to initialise/);
    await new Promise((r) => setTimeout(r, 300));
    assert.equal(p.info().respawns, 0, 'no respawn of a failed initialisation'); assert.equal(p.info().crashes, 0);
  } finally { await p.close(); }
});

// review finding 1: a REPLACEMENT worker (after a crash of a ready worker) that dies before it is ready must not shrink the pool for
// good; it is respawned a bounded number of times (replacementInitRetries, default 2), and only then does the slot count as failed.
test('a replacement worker that dies before it is ready is respawned (bounded); the pool recovers its full size', async () => {
  const { FakeWorker, made } = fakeWorkers();
  const p = new WorkerThreadSource({ factory: 'x', size: 2, Worker: FakeWorker });
  try {
    made[0].emit('message', { type: 'ready' }); made[1].emit('message', { type: 'ready' }); await p.ready();
    const job = p.decide({ stateKey: 'c' }); const busy = made.findIndex((w) => w.posted.length === 1); made[busy].emit('exit', 3);
    assert.match((await job).reason, /exited with code 3/);
    assert.equal(made.length, 3); made[2].emit('exit', 134);   // the replacement dies before it is ready (the reviewer's probe)
    assert.equal(made.length, 4, 'the slot is respawned once more'); const r = p.ready();
    made[3].emit('message', { type: 'ready' }); await withTimeout(r, 2000, 'ready()');
    const i = p.info(); assert.equal(i.size, 2); assert.equal(i.alive, 2); assert.equal(i.crashes, 1); assert.equal(i.initFailures, 1); assert.equal(i.respawns, 2);
    const ok = p.decide({ stateKey: 'd' }); const w = made.find((x) => !x.terminated && x.posted.length && x.posted[x.posted.length - 1].req.stateKey === 'd');
    w.emit('message', { id: w.posted[w.posted.length - 1].id, decision: { status: 'ok' } }); assert.equal((await ok).status, 'ok');
  } finally { await p.close(); }
});

test('a replacement that keeps failing before it is ready: bounded retries, then ready() rejects, no respawn loop, other slots still serve', async () => {
  const { FakeWorker, made } = fakeWorkers();
  const p = new WorkerThreadSource({ factory: 'x', size: 2, Worker: FakeWorker });
  try {
    made[0].emit('message', { type: 'ready' }); made[1].emit('message', { type: 'ready' }); await p.ready();
    const job = p.decide({ stateKey: 'c' }); const busy = made.findIndex((w) => w.posted.length === 1); made[busy].emit('exit', 3); await job;
    // replacement + 2 retries all fail: same turn initError + exit, as under load
    for (let k = 0; k < 3; k++) { const w = made[made.length - 1]; w.emit('message', { type: 'initError', error: 'factory gone' }); w.emit('exit', 0); }
    await tick(); await tick();
    assert.equal(made.length, 5, '2 initial + 1 replacement + 2 retries, then no more');
    await assert.rejects(withTimeout(p.ready(), 2000, 'ready()'), /failed to initialise: factory gone/);
    const i = p.info(); assert.equal(i.alive, 1); assert.equal(i.initFailures, 3); assert.equal(i.crashes, 1); assert.equal(i.respawns, 3);
    const ok = p.decide({ stateKey: 'd' }); const w = made[1 - busy];
    assert.equal(w.posted[w.posted.length - 1].req.stateKey, 'd', 'the remaining ready worker still takes jobs');
    w.emit('message', { id: w.posted[w.posted.length - 1].id, decision: { status: 'ok' } }); assert.equal((await withTimeout(ok, 2000, 'job')).status, 'ok');
  } finally { await p.close(); }
});

test('the retry count of a slot is reset once a replacement becomes ready', async () => {
  const { FakeWorker, made } = fakeWorkers();
  const p = new WorkerThreadSource({ factory: 'x', size: 1, Worker: FakeWorker, replacementInitRetries: 1 });
  try {
    made[0].emit('message', { type: 'ready' }); await p.ready();
    for (let round = 0; round < 3; round++) {
      const job = p.decide({ stateKey: 'c' + round }); made[made.length - 1].emit('exit', 3); await job;   // crash of a ready worker
      made[made.length - 1].emit('exit', 134);                                                             // its replacement fails once
      made[made.length - 1].emit('message', { type: 'ready' });                                            // the retry succeeds
      await withTimeout(p.ready(), 2000, 'ready() round ' + round);
    }
    const i = p.info(); assert.equal(i.alive, 1); assert.equal(i.crashes, 3); assert.equal(i.initFailures, 3); assert.equal(i.respawns, 6);
  } finally { await p.close(); }
});
