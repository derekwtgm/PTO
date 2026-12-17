'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.5 (package P): CHECKPOINTED TRAINING (design section 5, panel needs of section 6 U).
 * Node only, OFFLINE replay analysis only. Starts no process itself: every chunk is one mwcli training through the bridge
 * (engine.bridge() -> analysis/mwcli-bridge.cjs train with resumeFrom), which kills the whole process tree on cancel or timeout.
 *
 * A run trains a spec to a fixed deal count in chunks of C deals (never time-limited). After each chunk the state is a checkpoint:
 *   <store>/runs/<runId>/run.json             {format eightmax-training-run, status, dealsDone, dealsTarget, chunkDeals, checkpoint, chunks[]...}
 *   <store>/runs/<runId>/spec.json            the spec text exactly as trained
 *   <store>/runs/<runId>/checkpoint-<D>.state the state after D deals (written, synced, then named in run.json, then the older one removed)
 *   <store>/runs/<runId>/work/                the bridge job dirs of this run (removed after every chunk; swept on recovery)
 * Order of a chunk: mwcli trains C more deals from the checkpoint -> the new state is moved next to run.json and hashed (it must equal
 * the bridge's SHA-256) -> run.json names it (atomic rename) -> the old checkpoint is removed. A crash at any point leaves run.json
 * naming a complete checkpoint; recovery (resume) removes every file run.json does not name and continues from that checkpoint.
 * Statuses: running | paused | failed (a chunk failed; the checkpoint is kept) | interrupted (status running, owner process gone or not
 * this runner) | completed (the final state is put into the store; the run folder is removed) | cancelled (the child is killed, the run
 * folder with every partial file is removed).
 *   pause()   stops at the next chunk boundary and keeps the checkpoint (the running chunk finishes); mwcli runs in its own process group
 *             (POSIX), so a terminal Ctrl+C reaches only the caller (tools/strategy-store-0370m65.cjs: Ctrl+C = pause);
 *   stop()    kills the running chunk now and keeps the last complete checkpoint (status paused, run.json lostChunks; resume repeats it);
 *   cancel()  kills the child now (bridge AbortSignal) and removes the run folder;
 *   resume(runId) continues a paused, failed or interrupted run; start({fromEntry}) continues a STORED state to a larger budget.
 * Progress events (onProgress): {event: start|chunk-start|heartbeat|chunk|paused|completed|cancelled|failed, runId, status, dealsDone,
 *   dealsTarget, chunkIndex, chunkCount, chunkDeals, elapsedMs (all sessions), sessionMs, chunkMs, dealsPerSecond, memMiB (the budget
 *   argument), peakRssMiB (mwcli processPeakRssMiB of the last chunk), threadsRequested, threadsUsed, stateSha256, stateBytes, key?}.
 * Chunks are multiples of batchDeals (deal streams) and >= the bridge minimum (1000); a short last remainder joins the chunk before it.
 * Equality: mwcli training continues from a state's own counters, so C + C + ... from checkpoints gives the same state bytes as one run
 * of the same total (tests/strategy-store-0370m65.test.cjs proves it with the real engine for shared and deal streams).
 * 0.37.0 Milestone 6.6 (package P, design 8.4): every chunk records the engine build that trained it (chunks[].engineBuild); the stored
 * state carries its TRAINING HISTORY (analysis/strategy-store.cjs entry.history: the segments of a stored parent first, then one segment
 * per training session of this run, with deals and engine build). Mixing engine builds: resume() and start({fromEntry}) refuse
 * (run-engine-incompatible) unless the engine can reuse EVERY build that trained the checkpoint (same build or listed in its
 * resultCompatibleWith); the store applies the same rule when the final state is put (cache-mixed-builds). Continuing a state needs an
 * engine that loads a state (capability verb 'train', the positional training form with [in.state]); an engine object that declares
 * capabilities without it is refused engine-feature-missing.
 * API: createRunner({store, appRoot, heartbeatMs}) -> {start(o), resume(runId, o), list(), read(runId), discard(runId), active()}.
 *   start o: {engine, specText, deals, chunkDeals, threads, memMiB, timeoutMs (per chunk), fromEntry (key) | fromEntry:'auto', upstream,
 *            onProgress, runId?}; returns a handle {runId, done (Promise of the final report), pause(), cancel(), status()} or {ok:false}. */
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const MB = require('./mwcli-bridge.cjs'), SS = require('./strategy-store.cjs');

const RUN_FORMAT = 'eightmax-training-run', RUN_VERSION = 1;
const CODES = Object.freeze({ badRequest: 'run-bad-request', unknown: 'run-unknown', active: 'run-active', notResumable: 'run-not-resumable', checkpoint: 'run-checkpoint-corrupt',
  deals: 'run-deals-mismatch', store: 'run-store-failed', engine: 'run-engine-incompatible', io: 'run-io-error', feature: 'engine-feature-missing' });
const RUN_ID = /^[A-Za-z0-9_-]{1,64}$/;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isInt = (v) => Number.isSafeInteger(v);
const msgOf = (e) => (e && e.message ? e.message : String(e));
const no = (code, message, extra) => Object.assign({ ok: false, code, message: String(message || code) }, extra || {});
const nowMs = () => Number(process.hrtime.bigint()) / 1e6;
const r2 = (x) => Math.round(x * 100) / 100;
const instanceToken = () => process.pid + '-' + crypto.randomBytes(6).toString('hex');

/** Chunk plan: sizes from dealsDone to target (multiples of B, each >= minDeals; the remainder joins the last chunk). */
function chunkPlan(done, target, C, B, minDeals) {
  const out = []; let d = done;
  while (d < target) {
    let n = Math.min(C, target - d);
    const rest = target - d - n;
    if (rest > 0 && rest < minDeals) n += rest;
    out.push(n); d += n;
  }
  return out;
}

function createRunner(cfg) {
  const c = isObj(cfg) ? cfg : {};
  const store = c.store;
  if (!store || typeof store.put !== 'function') throw new Error('createRunner needs a strategy store');
  const appRoot = path.resolve(c.appRoot || MB.APP_ROOT), token = instanceToken();
  const live = new Map();   // runId -> handle state of runs active in this runner
  const runsDir = () => store.paths.runs;
  const runDir = (id) => path.join(runsDir(), id);
  const runFile = (id) => path.join(runDir(id), 'run.json');
  const readRun = (id) => { try { const v = JSON.parse(fs.readFileSync(runFile(id), 'utf8')); return isObj(v) && v.format === RUN_FORMAT ? v : null; } catch (e) { return null; } };
  const writeRun = (r) => { r.updated = new Date().toISOString(); SS.writeAtomic(runFile(r.runId), JSON.stringify(r, null, 1) + '\n'); };
  function effectiveStatus(r) {
    if (r.status !== 'running') return r.status;
    if (live.has(r.runId)) return 'running';
    if (r.owner && r.owner.token !== token && SS.pidAlive(r.owner.pid, r.owner.start || null)) return 'running';   // another runner (this or another live process; pid + start identity)
    return 'interrupted';
  }
  /** Removes every file of a run folder that run.json does not name (partial chunk outputs, temp files, work dirs). */
  function sweep(r) {
    const d = runDir(r.runId), keep = new Set(['run.json', 'spec.json', r.checkpoint ? r.checkpoint.file : null]), removed = [];
    for (const n of fs.readdirSync(d)) if (!keep.has(n)) { fs.rmSync(path.join(d, n), { recursive: true, force: true }); removed.push(n); }
    return removed;
  }
  function emit(h, event, extra) {
    if (typeof h.onProgress !== 'function') return;
    const r = h.run, last = r.chunks.length ? r.chunks[r.chunks.length - 1] : null;
    const ev = Object.assign({ event, runId: r.runId, status: r.status, dealsDone: r.dealsDone, dealsTarget: r.dealsTarget, chunkIndex: r.chunks.length, chunkCount: r.chunks.length + chunkPlan(r.dealsDone, r.dealsTarget, r.chunkDeals, r.batchDeals, MB.LIMITS.deals.min).length,
      chunkDeals: r.chunkDeals, elapsedMs: r2(r.elapsedMs + (h.sessionT0 ? nowMs() - h.sessionT0 : 0)), sessionMs: h.sessionT0 ? r2(nowMs() - h.sessionT0) : 0, memMiB: r.memMiB,
      peakRssMiB: last ? last.peakRssMiB : null, threadsRequested: r.threads, threadsUsed: last ? last.threadsUsed : null, stateSha256: r.checkpoint ? r.checkpoint.sha256 : null,
      stateBytes: r.checkpoint ? r.checkpoint.bytes : null, dealsPerSecond: last && last.ms > 0 ? Math.round(last.deals / (last.ms / 1000)) : null }, extra || {});
    try { h.onProgress(ev); } catch (e) { /* a listener never breaks the run */ }
  }

  function checkEngine(engine) {
    if (!engine || typeof engine.bridge !== 'function' || !/^[0-9a-f]{16}$/.test(String(engine.build))) return no(CODES.badRequest, 'an engine (from the engine manager) is required');
    if (engine.identityVerified !== true) return no(SS.CODES.unverified, 'The engine ' + (engine.engineId || '?') + ' has no verified identity; nothing is trained with it');
    return { ok: true };
  }
  /** 0.37.0 Milestone 6.6: an engine that continues a state must load one (capability verb 'train' = mwcli spec deals threads out [mem] [in.state]). */
  function checkStateLoad(engine) {
    if (typeof engine.has === 'function' && !engine.has('train')) return no(CODES.feature, 'Engine ' + (engine.engineId || '?') + ' (build ' + engine.build + ') does not list the training verb that loads a state (capabilities verb train): a stored state cannot be continued with it');
    return { ok: true };
  }
  /** The builds a run's checkpoint depends on: the stored parent's history, every chunk's build (chunks of Milestone 6.5 runs: the run's starting build). */
  const runBuilds = (r) => [...new Set([r.engine.build].concat(((r.start && r.start.parentHistory) || []).map((g) => g.engineBuild), r.chunks.map((c) => c.engineBuild || r.engine.build)))];
  /** The training history of a run's final state: the parent's segments, then one segment per session and build of this run's chunks. */
  function historyOfRun(r) {
    const segs = [];
    for (const c of r.chunks) {
      const b = c.engineBuild || r.engine.build, last = segs[segs.length - 1];
      if (last && last.session === c.session && last.build === b) { last.toDeals = c.totalDeals; last.chunks++; continue; }
      segs.push({ session: c.session, build: b, version: c.engineBuild ? c.engineVersion : r.engine.engineVersion, id: c.engineBuild ? c.engineId : r.engine.engineId, fromDeals: c.totalDeals - c.deals, toDeals: c.totalDeals, chunks: 1, legacy: !c.engineBuild });
    }
    const own = segs.map((g) => Object.assign(SS.segmentOf(0, g.fromDeals, g.toDeals, { build: g.build, engineVersion: g.version, engineId: g.id }, g.fromDeals === 0 ? 'trained' : 'continued', g.chunks), { session: g.session },
      g.legacy ? { note: 'chunks of a run started before Milestone 6.6 recorded no build per chunk: the run\'s starting build is listed' } : {}));
    return SS.joinHistory(((r.start && r.start.parentHistory) || []).map((g) => Object.assign({}, g)), own);
  }

  /** Runs the chunk loop of a prepared run (h.run on disk, status running). Resolves the final report. */
  async function loop(h) {
    const r = h.run, engine = h.engine;
    // ownProcessGroup: a terminal Ctrl+C reaches this process only, never mwcli, so pause() can let the running chunk finish (POSIX)
    const bridge = engine.bridge({ workBase: path.join(runDir(r.runId), 'work'), appRoot, ownProcessGroup: true });
    h.bridge = bridge; h.sessionT0 = nowMs();
    let hb = null;
    await new Promise((r) => setImmediate(r));   // the caller has its handle before the first event (pause / cancel from a listener)
    const finish = (status, extra) => {
      if (hb) clearInterval(hb);
      if (h.sessionT0) { r.elapsedMs = r2(r.elapsedMs + nowMs() - h.sessionT0); h.sessionT0 = 0; }
      const report = Object.assign({ ok: status === 'completed' || status === 'paused', status, runId: r.runId, dealsDone: r.dealsDone, dealsTarget: r.dealsTarget, chunks: r.chunks.slice(), elapsedMs: r.elapsedMs,
        checkpoint: r.checkpoint ? Object.assign({}, r.checkpoint, { path: path.join(runDir(r.runId), r.checkpoint.file) }) : null }, extra || {});
      live.delete(r.runId);
      return report;
    };
    try {
      emit(h, 'start');
      if (c.heartbeatMs > 0) hb = setInterval(() => emit(h, 'heartbeat'), c.heartbeatMs);
      for (;;) {
        if (h.cancelRequested) return cancelNow(h, finish);
        if (r.dealsDone >= r.dealsTarget) break;
        if (h.pauseRequested) { r.status = 'paused'; writeRun(r); sweep(r); emit(h, 'paused'); return finish('paused'); }   // sweep: the empty work dir
        const n = chunkPlan(r.dealsDone, r.dealsTarget, r.chunkDeals, r.batchDeals, MB.LIMITS.deals.min)[0];
        emit(h, 'chunk-start', { chunkDealsNow: n });
        const t0 = nowMs(), from = r.checkpoint ? path.join(runDir(r.runId), r.checkpoint.file) : undefined;
        const t = await bridge.train({ specText: h.specText }, { deals: n, threads: r.threads, memMiB: r.memMiB, resumeFrom: from, keep: true, signal: h.ac.signal, timeoutMs: r.timeoutMs });
        if (h.cancelRequested) { if (t.ok && t.jobDir) bridge.cleanup(t.jobDir); return cancelNow(h, finish); }
        if (!t.ok && (h.stopRequested || h.pauseRequested)) {
          // stop() (or a pause during which the chunk ended early, e.g. Windows: a console Ctrl+C reaches mwcli.exe as well): the running
          // chunk is lost, the last complete checkpoint is kept, and the run is paused there (labelled; resume repeats the chunk)
          r.status = 'paused'; r.error = null;
          r.lostChunks = (r.lostChunks || []).concat([{ at: new Date().toISOString(), deals: n, fromDeals: r.dealsDone, code: t.code, message: t.message, by: h.stopRequested ? 'stop' : 'pause' }]);
          writeRun(r); sweep(r);
          emit(h, 'paused', { chunkLost: { deals: n, code: t.code } });
          return finish('paused', { chunkLost: { deals: n, code: t.code, message: t.message } });
        }
        if (!t.ok) {
          r.status = 'failed'; r.error = { code: t.code, message: t.message, at: new Date().toISOString() }; writeRun(r); sweep(r);
          emit(h, 'failed', { code: t.code, message: t.message });
          return finish('failed', { ok: false, code: t.code, message: 'Chunk ' + (r.chunks.length + 1) + ' failed: ' + t.message });
        }
        const total = r.dealsDone + n;
        if (t.totalDeals !== total) {
          bridge.cleanup(t.jobDir); r.status = 'failed'; r.error = { code: CODES.deals, message: 'mwcli reports ' + t.totalDeals + ' deals after the chunk, expected ' + total }; writeRun(r);
          emit(h, 'failed', r.error); return finish('failed', Object.assign({ ok: false }, r.error));
        }
        // the new checkpoint: move, hash (must equal the bridge's hash), name it in run.json, then remove the old one
        const file = 'checkpoint-' + total + '.state', dst = path.join(runDir(r.runId), file), tmp = dst + '.tmp';
        try { fs.renameSync(t.statePath, tmp); } catch (e) { if (e.code !== 'EXDEV') throw e; fs.copyFileSync(t.statePath, tmp); }
        bridge.cleanup(t.jobDir);
        // 'r+': Windows FlushFileBuffers needs write access (a read-only handle fails with EPERM; found by the Windows CI round 1)
        const fd = fs.openSync(tmp, 'r+'); try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
        const hh = await SS.hashFile(tmp);
        if (!hh.ok || hh.sha256 !== t.stateSha256) { fs.rmSync(tmp, { force: true }); r.status = 'failed'; r.error = { code: CODES.checkpoint, message: 'the moved checkpoint does not hash as the training output' }; writeRun(r); emit(h, 'failed', r.error); return finish('failed', Object.assign({ ok: false }, r.error)); }
        fs.renameSync(tmp, dst);
        const old = r.checkpoint;
        r.checkpoint = { file, deals: total, sha256: hh.sha256, bytes: hh.bytes };
        r.dealsDone = total;
        const info = t.info || {};
        r.chunks.push({ index: r.chunks.length + 1, deals: n, totalDeals: total, ms: r2(nowMs() - t0), wallSeconds: t.wallSeconds, peakRssMiB: t.peakRssMiB, threadsRequested: r.threads, threadsUsed: t.threadsUsed,
          memMiB: r.memMiB, iterations: t.totalIterations, rows: info.rows === undefined ? null : info.rows, states: info.states === undefined ? null : info.states, tableMiB: info.tableMiB === undefined ? null : info.tableMiB,
          stateSha256: hh.sha256, stateBytes: hh.bytes, session: h.session, engineBuild: engine.build, engineVersion: engine.engineVersion || null, engineId: engine.engineId || null });
        writeRun(r);
        if (old && old.file !== file) fs.rmSync(path.join(runDir(r.runId), old.file), { force: true });
        emit(h, 'chunk');
      }
      // complete: the final state goes into the store (moved), keyed by the total deals, recorded as resumed when it continued a stored state
      const last = r.chunks[r.chunks.length - 1] || {};
      const p = await store.put({ specText: h.specText, deals: r.dealsDone, engine, statePath: path.join(runDir(r.runId), r.checkpoint.file), move: true, stateSha256: r.checkpoint.sha256,
        upstream: r.upstream, resumed: r.start.fromKey ? { fromKey: r.start.fromKey, fromDeals: r.start.fromDeals, fromStateSha256: r.start.fromStateSha256 || null } : null, history: historyOfRun(r),
        chunks: { size: r.chunkDeals, count: r.chunks.length, sessions: h.session, chunks: r.chunks.map((x) => ({ deals: x.deals, totalDeals: x.totalDeals, stateSha256: x.stateSha256, ms: x.ms, engineBuild: x.engineBuild || r.engine.build })) },
        train: { totalIterations: last.iterations, threadsUsed: last.threadsUsed, threadsRequested: r.threads, wallSeconds: r.chunks.reduce((a, x) => a + (x.wallSeconds || 0), 0), peakRssMiB: Math.max(0, ...r.chunks.map((x) => x.peakRssMiB || 0)),
          rows: last.rows, states: last.states, tableMiB: last.tableMiB, memMiB: r.memMiB, chunked: true } });
      if (!p.ok) {
        r.status = 'failed'; r.error = { code: CODES.store, message: 'The final state could not be stored: ' + p.message, storeCode: p.code };
        if (!fs.existsSync(path.join(runDir(r.runId), r.checkpoint.file))) r.checkpoint = null;
        writeRun(r); emit(h, 'failed', r.error); return finish('failed', Object.assign({ ok: false }, r.error));
      }
      r.status = 'completed';
      // 0.37.0 Milestone 6.6 (Windows endurance round e4): the put's failed evictions and its limit state are passed on (endurance records them)
      const final = { key: p.key, existed: p.existed, stateSha256: r.checkpoint.sha256, stateBytes: r.checkpoint.bytes, evicted: p.evicted || [], notRemoved: p.notRemoved || [], overLimit: p.overLimit === true };
      emit(h, 'completed', { key: p.key });
      fs.rmSync(runDir(r.runId), { recursive: true, force: true });
      return finish('completed', Object.assign(final, { checkpoint: null }));
    } catch (e) {
      try { r.status = 'failed'; r.error = { code: CODES.io, message: msgOf(e) }; writeRun(r); } catch (e2) { /* run dir gone */ }
      emit(h, 'failed', { code: CODES.io, message: msgOf(e) });
      return finish('failed', { ok: false, code: CODES.io, message: 'Run error: ' + msgOf(e) });
    }
  }
  function cancelNow(h, finish) {
    const r = h.run;
    if (h.bridge) h.bridge.cleanupAll();
    r.status = 'cancelled';
    fs.rmSync(runDir(r.runId), { recursive: true, force: true });
    emit(h, 'cancelled');
    return finish('cancelled', { ok: true, checkpoint: null, removed: true });
  }
  function handleOf(h) {
    h.done = loop(h);
    return Object.freeze({
      ok: true, runId: h.run.runId, done: h.done,
      pause: () => { h.pauseRequested = true; return true; },
      // stop now: kills the running chunk's process tree, keeps the last complete checkpoint, status paused (the chunk is repeated on resume)
      stop: () => { if (h.cancelRequested) return false; h.stopRequested = true; h.pauseRequested = true; h.ac.abort(); return true; },
      cancel: () => { h.cancelRequested = true; h.ac.abort(); return true; },
      status: () => ({ runId: h.run.runId, status: h.run.status, dealsDone: h.run.dealsDone, dealsTarget: h.run.dealsTarget, pauseRequested: !!h.pauseRequested, stopRequested: !!h.stopRequested, cancelRequested: !!h.cancelRequested }),
    });
  }

  /** The history of a stored parent entry (without its compatibility judgement, which the store makes again for the new engine). */
  function parentHistoryOf(e) {
    if (Array.isArray(e.history)) return e.history.map((g) => { const c = Object.assign({}, g); delete c.compatibility; return c; });
    return [Object.assign(SS.segmentOf(0, 0, e.keyFields.deals, { build: e.keyFields.engineBuild, engineVersion: e.engine && e.engine.engineVersion, engineId: e.engine && e.engine.engineId }, 'trained', null),
      { note: 'parent entry of Milestone 6.5 (no history recorded): one segment of its build assumed for its ' + e.keyFields.deals + ' deals' })];
  }
  /** Starts a run (see the header). */
  async function start(opts) {
    const o = isObj(opts) ? opts : {};
    const ce = checkEngine(o.engine); if (!ce.ok) return ce;
    const en = store.ensure(); if (!en.ok) return en;
    const f = SS.fieldsFromSpec(o.specText, { engineBuild: o.engine.build, deals: o.deals }); if (!f.ok) return f;
    const B = f.fields.batchDeals, target = f.fields.deals;
    const lim = MB.validateLimits({ threads: o.threads, memMiB: o.memMiB }, ['threads', 'memMiB']);
    if (!lim.ok) return no(CODES.badRequest, lim.problems.join('; '));
    if (!(isInt(o.chunkDeals) && o.chunkDeals >= MB.LIMITS.deals.min && o.chunkDeals <= MB.LIMITS.deals.max)) return no(CODES.badRequest, 'chunkDeals must be ' + MB.LIMITS.deals.min + '..' + MB.LIMITS.deals.max);
    if (o.chunkDeals % B !== 0) return no(CODES.badRequest, 'chunkDeals must be a multiple of batchDeals ' + B);
    if (o.runId !== undefined && !(typeof o.runId === 'string' && RUN_ID.test(o.runId))) return no(CODES.badRequest, 'runId must be 1..64 letters, digits, _ or -');
    const timeoutMs = o.timeoutMs === undefined ? MB.DEFAULTS.timeoutMs.train : o.timeoutMs;
    if (!MB.validateLimits({ timeoutMs }).ok) return no(CODES.badRequest, 'timeoutMs out of range');
    // a stored state to continue (resume to a larger budget)
    let from = null;
    if (o.fromEntry === 'auto' && checkStateLoad(o.engine).ok) { const g = await store.findResumable({ specText: o.specText, deals: target, engine: o.engine }); if (g.ok) from = g; }
    else if (o.fromEntry !== undefined && o.fromEntry !== null) {
      const sl = checkStateLoad(o.engine); if (!sl.ok) return sl;
      const g = await store.get(o.fromEntry, { engine: o.engine });
      if (!g.ok) return g;
      const ff = SS.fieldsFromSpec(o.specText, { engineBuild: g.entry.keyFields.engineBuild, deals: g.entry.keyFields.deals });
      if (!ff.ok || SS.canonicalJson(ff.fields) !== SS.canonicalJson(g.entry.keyFields)) { g.release(); return no(CODES.badRequest, 'The stored entry was trained from another spec, stream or seed'); }
      if (g.entry.keyFields.deals >= target) { g.release(); return no(CODES.badRequest, 'The stored entry has ' + g.entry.keyFields.deals + ' deals, not fewer than ' + target); }
      if (target - g.entry.keyFields.deals < MB.LIMITS.deals.min) { g.release(); return no(CODES.badRequest, 'At least ' + MB.LIMITS.deals.min + ' more deals are needed'); }
      from = g;
    }
    const runId = o.runId || ('run-' + new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14) + '-' + crypto.randomBytes(4).toString('hex'));
    const d = runDir(runId);
    if (fs.existsSync(d)) { if (from) from.release(); return no(CODES.active, 'A run ' + runId + ' exists already'); }
    try {
      fs.mkdirSync(d, { mode: 0o700 });
      fs.writeFileSync(path.join(d, 'spec.json'), o.specText, { mode: 0o600 });
      const run = { format: RUN_FORMAT, version: RUN_VERSION, runId, status: 'running', created: new Date().toISOString(), updated: null, owner: Object.assign(SS.selfOwner(), { token }),
        engine: { engineId: o.engine.engineId || null, engineVersion: o.engine.engineVersion || null, build: o.engine.build, label: o.engine.label || null },
        keyFields: f.fields, specTextSha256: crypto.createHash('sha256').update(o.specText).digest('hex'), batchDeals: B, dealsTarget: target, chunkDeals: o.chunkDeals,
        threads: o.threads, memMiB: o.memMiB, timeoutMs, start: { fromKey: from ? from.key : null, fromDeals: from ? from.entry.keyFields.deals : 0, fromStateSha256: from ? from.entry.stateSha256 : null, parentHistory: from ? parentHistoryOf(from.entry) : [] }, upstream: Array.isArray(o.upstream) ? o.upstream.slice() : [],
        dealsDone: 0, checkpoint: null, chunks: [], elapsedMs: 0, sessions: 1, error: null };
      if (from) {   // the stored state becomes the first checkpoint (a copy: the run does not depend on the entry staying in the store)
        const file = 'checkpoint-' + from.entry.keyFields.deals + '.state';
        fs.copyFileSync(from.statePath, path.join(d, file + '.tmp')); fs.renameSync(path.join(d, file + '.tmp'), path.join(d, file));
        const hh = await SS.hashFile(path.join(d, file)); from.release();
        if (!hh.ok || hh.sha256 !== from.entry.stateSha256) { fs.rmSync(d, { recursive: true, force: true }); return no(CODES.checkpoint, 'The copy of the stored state does not hash as the entry'); }
        run.checkpoint = { file, deals: from.entry.keyFields.deals, sha256: hh.sha256, bytes: hh.bytes }; run.dealsDone = from.entry.keyFields.deals;
      }
      writeRun(run);
      const h = { run, engine: o.engine, specText: o.specText, onProgress: o.onProgress, ac: new AbortController(), session: 1 };
      live.set(runId, h);
      return handleOf(h);
    } catch (e) { if (from) from.release(); try { fs.rmSync(d, { recursive: true, force: true }); } catch (e2) { /* gone */ } return no(CODES.io, 'Cannot start the run: ' + msgOf(e)); }
  }

  /** Continues a paused, failed or interrupted run from its last complete chunk. o: {engine, onProgress, threads?, memMiB?, timeoutMs?}. */
  async function resume(runId, opts) {
    const o = isObj(opts) ? opts : {};
    if (!(typeof runId === 'string' && RUN_ID.test(runId))) return no(CODES.badRequest, 'runId is invalid');
    const ce = checkEngine(o.engine); if (!ce.ok) return ce;
    const en = store.ensure(); if (!en.ok) return en;
    const r = readRun(runId); if (!r) return no(CODES.unknown, 'No run ' + runId);
    const st = effectiveStatus(r);
    if (st === 'running') return no(CODES.active, 'Run ' + runId + ' is running (process ' + (r.owner && r.owner.pid) + ')');
    if (!['paused', 'failed', 'interrupted'].includes(st)) return no(CODES.notResumable, 'Run ' + runId + ' is ' + st);
    if (!o.engine.canReuse(r.engine.build)) return no(CODES.engine, 'Run ' + runId + ' was trained by build ' + r.engine.build + ', which engine ' + o.engine.engineId + ' (' + o.engine.build + ') cannot continue (design 2.4)');
    // 0.37.0 Milestone 6.6 (package P): every build that trained the checkpoint (earlier resumes, the stored parent) must be reusable too
    const foreign = runBuilds(r).filter((b) => !o.engine.canReuse(b));
    if (foreign.length) return no(CODES.engine, 'Run ' + runId + ' was trained in part by build(s) ' + foreign.join(', ') + ', which engine ' + o.engine.engineId + ' (' + o.engine.build + ') cannot reuse: mixing engine builds only where resultCompatibleWith allows it (design 2.4)', { builds: foreign });
    if (r.checkpoint) { const sl = checkStateLoad(o.engine); if (!sl.ok) return sl; }
    let specText; try { specText = fs.readFileSync(path.join(runDir(runId), 'spec.json'), 'utf8'); } catch (e) { return no(CODES.checkpoint, 'spec.json missing'); }
    if (crypto.createHash('sha256').update(specText).digest('hex') !== r.specTextSha256) return no(CODES.checkpoint, 'spec.json does not match run.json');
    const removed = sweep(r);
    if (r.checkpoint) {
      const hh = await SS.hashFile(path.join(runDir(runId), r.checkpoint.file));
      if (!hh.ok || hh.sha256 !== r.checkpoint.sha256 || hh.bytes !== r.checkpoint.bytes) return no(CODES.checkpoint, 'The checkpoint ' + r.checkpoint.file + ' is missing or corrupt (discard the run)', { swept: removed });
    } else if (r.dealsDone !== 0) return no(CODES.checkpoint, 'run.json has deals but no checkpoint');
    for (const k of ['threads', 'memMiB', 'timeoutMs']) if (o[k] !== undefined) r[k] = o[k];
    const lim = MB.validateLimits({ threads: r.threads, memMiB: r.memMiB, timeoutMs: r.timeoutMs }, ['threads', 'memMiB']);
    if (!lim.ok) return no(CODES.badRequest, lim.problems.join('; '));
    r.recovered = (r.recovered || []).concat([{ at: new Date().toISOString(), from: st, dealsDone: r.dealsDone, swept: removed }]);
    r.status = 'running'; r.owner = Object.assign(SS.selfOwner(), { token }); r.error = null; r.sessions = (r.sessions || 1) + 1; r.engine.resumedBy = o.engine.build;
    writeRun(r);
    const h = { run: r, engine: o.engine, specText, onProgress: o.onProgress, ac: new AbortController(), session: r.sessions };
    live.set(runId, h);
    return handleOf(h);
  }
  function list() {
    let names = []; try { names = fs.readdirSync(runsDir()).filter((n) => RUN_ID.test(n)); } catch (e) { /* none */ }
    return names.map((n) => { const r = readRun(n); return r ? { runId: n, status: effectiveStatus(r), dealsDone: r.dealsDone, dealsTarget: r.dealsTarget, chunkDeals: r.chunkDeals, build: r.engine.build, updated: r.updated, error: r.error }
      : { runId: n, status: 'invalid' }; });
  }
  function read(runId) { const r = RUN_ID.test(String(runId)) ? readRun(runId) : null; return r ? Object.assign({ ok: true, effectiveStatus: effectiveStatus(r) }, r) : no(CODES.unknown, 'No run ' + runId); }
  /** Removes a run that is not running here or in another live process (its checkpoint and every partial file). */
  function discard(runId) {
    if (!(typeof runId === 'string' && RUN_ID.test(runId))) return no(CODES.badRequest, 'runId is invalid');
    if (!fs.existsSync(runDir(runId))) return no(CODES.unknown, 'No run ' + runId);
    const r = readRun(runId);
    if (r && effectiveStatus(r) === 'running') return no(CODES.active, 'Run ' + runId + ' is running: cancel it');
    fs.rmSync(runDir(runId), { recursive: true, force: true });
    return { ok: true, runId, removed: true };
  }
  return Object.freeze({ start, resume, list, read, discard, active: () => [...live.keys()], CODES });
}

module.exports = Object.freeze({ RUN_FORMAT, RUN_VERSION, CODES, chunkPlan, createRunner });
