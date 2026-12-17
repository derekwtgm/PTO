'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.5 (package P): the strategy store command line (design section 5).
 * Starts no process itself: a resumed training runs mwcli through analysis/training-runner.cjs -> the engine's bridge.
 *
 *   node tools/strategy-store-0370m65.cjs <verb> [--store DIR | --data-dir DIR] [--json]
 *     list                                   entries (key, deals, build, bytes, last use, in use), limits, runs
 *     verify [KEY ...]                       full check of every entry (or the keys); failures are removed and listed
 *     export OUT.emstore [--keys K1,K2]      a bundle folder (MANIFEST.json + SHA-256); entries are verified first
 *     import BUNDLE.emstore [--all]          verifies the whole bundle first; entries the current engine cannot reuse are skipped unless --all
 *     prune [--max-bytes N] [--max-entries N] [--incompatible] [--key K]...
 *                                            removes requested entries, entries no usable engine can reuse, then least recently used ones
 *     limits [--max-bytes N] [--max-entries N]  shows / sets the stored limits (then applies them)
 *     runs                                   checkpointed trainings (running, paused, failed, interrupted)
 *     resume RUNID [--threads N] [--mem MiB]  continues a paused / failed / interrupted run from its last complete chunk
 *     resume --entry KEY --deals D [--chunk C] [--threads N] [--mem MiB]   continues a stored state to a larger budget (a new run)
 *     discard RUNID                          removes a run that is not running (its checkpoint and partial files)
 *     show KEY                               0.37.0 M6.6 (package P): one entry, fully verified (a read-only peek), with its training history
 *                                            (segments: deals and engine build of each) and its chunk states
 *     compare KEY_A KEY_B                    0.37.0 M6.6 (package P): read-only comparison (key fields, state SHA-256, histories, relation);
 *                                            exit 0 when both entries pass their checks
 *   --engine ID picks the engine for resume / import / prune --incompatible (default: the current engine of the engine manager).
 *   During resume: Ctrl+C pauses at the next chunk boundary (exit 0, the run stays resumable); Ctrl+C again after more than 1 s, SIGTERM
 *   or SIGHUP stops now: the running chunk is discarded, the last complete checkpoint is kept (status paused).
 * Exit codes: 0 ok, 1 refused or a check failed, 2 usage, 3 no usable engine. */
const path = require('node:path');
const SS = require('../analysis/strategy-store.cjs'), TR = require('../analysis/training-runner.cjs'), EM = require('../analysis/engine-manager.cjs');

const APP = path.resolve(__dirname, '..');
const USAGE = 'usage: node tools/strategy-store-0370m65.cjs list|verify [KEY..]|export OUT.emstore [--keys K,K]|import BUNDLE.emstore [--all]|'
  + 'prune [--max-bytes N] [--max-entries N] [--incompatible] [--key K]|limits [--max-bytes N] [--max-entries N]|runs|'
  + 'resume RUNID [--threads N] [--mem MiB] | resume --entry KEY --deals D [--chunk C] [--threads N] [--mem MiB]|discard RUNID|show KEY|compare KEY_A KEY_B'
  + '  [--store DIR | --data-dir DIR] [--engine ID] [--json]';
const BOOL = new Set(['--json', '--all', '--incompatible']);
const VAL = new Set(['--store', '--data-dir', '--engine', '--keys', '--key', '--max-bytes', '--max-entries', '--threads', '--mem', '--entry', '--deals', '--chunk']);

function parse(argv) {
  const o = { verb: null, pos: [], flags: {}, keys: [] }, bad = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (BOOL.has(a)) o.flags[a] = true;
    else if (VAL.has(a)) { const v = argv[++i]; if (v === undefined) bad.push(a + ' needs a value'); else if (a === '--key') o.keys.push(v); else o.flags[a] = v; }
    else if (a.startsWith('--')) bad.push('unknown option ' + a);
    else if (!o.verb) o.verb = a; else o.pos.push(a);
  }
  const int = (k) => { if (o.flags[k] === undefined) return undefined; const n = Number(o.flags[k]); if (!Number.isSafeInteger(n) || n <= 0) { bad.push(k + ' must be a whole number > 0'); return undefined; } return n; };
  o.num = { maxBytes: int('--max-bytes'), maxEntries: int('--max-entries'), threads: int('--threads'), mem: int('--mem'), deals: int('--deals'), chunk: int('--chunk') };
  return { o, bad };
}

async function main(argv, io) {
  const x = io || {}, out = x.out || ((s) => process.stdout.write(s)), err = x.err || ((s) => process.stderr.write(s)), env = x.env || process.env;
  const { o, bad } = parse(argv || []);
  const json = !!o.flags['--json'];
  const say = (v, text) => { out(json ? JSON.stringify(v) + '\n' : text + '\n'); };
  const VERBS = ['list', 'verify', 'export', 'import', 'prune', 'limits', 'runs', 'resume', 'discard', 'show', 'compare'];
  if (bad.length || !VERBS.includes(o.verb)) { err((bad.length ? bad.join('; ') + '\n' : '') + USAGE + '\n'); return 2; }
  if (o.flags['--store'] && !path.isAbsolute(o.flags['--store'])) { err('--store must be an absolute path\n'); return 2; }
  // io.storeOptions (tests, Windows endurance round e4): only the folder rename injection of createStore (rename, platform, removeRetryDelaysMs)
  const inj = Object.fromEntries(Object.entries(x.storeOptions || {}).filter(([k]) => ['rename', 'platform', 'removeRetryDelaysMs'].includes(k)));
  const store = SS.createStore(Object.assign(o.flags['--store'] ? { dir: o.flags['--store'], appRoot: x.appRoot || APP } : { dataDir: o.flags['--data-dir'], env, appRoot: x.appRoot || APP }, inj));
  const en = store.ensure();
  if (!en.ok) { say(en, 'refused: ' + en.code + ': ' + en.message); return 1; }
  const manager = () => x.manager || EM.createManager({ root: x.appRoot || APP, dataDir: o.flags['--data-dir'], env });
  async function engine() {
    if (x.engine) return { ok: true, engine: x.engine };
    const m = manager(), r = o.flags['--engine'] ? await m.verify(o.flags['--engine']) : await m.current({});
    return r && r.ok ? { ok: true, engine: r.engine } : { ok: false, code: (r && r.code) || 'engine-none-usable', message: (r && r.message) || 'no usable engine' };
  }
  const fmtB = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MiB' : n + ' B');

  const histText = (h) => (Array.isArray(h) ? h.map((g) => '    segment ' + g.index + ': ' + g.fromDeals + '..' + g.toDeals + ' (' + g.deals + ' deals) ' + g.how + ' by build ' + g.engineBuild
    + (g.engineVersion ? ' (' + g.engineVersion + ')' : '') + (g.chunks ? ', ' + g.chunks + ' chunk(s)' : '') + (g.compatibility ? '; ' + g.compatibility : '') + (g.note ? '; ' + g.note : '')).join('\n') : '    no training history recorded (an entry of Milestone 6.5)');
  switch (o.verb) {
    case 'show': {
      if (o.pos.length !== 1) { err(USAGE + '\n'); return 2; }
      const g = await store.get(o.pos[0], { readOnly: true });
      if (!g.ok) { say(g, 'refused: ' + g.code + ': ' + g.message); return 1; }
      const e = g.entry, v = { ok: true, key: g.key, origin: g.origin, keyFields: e.keyFields, stateSha256: e.stateSha256, stateBytes: e.stateBytes, created: e.created, engine: e.engine, resultCompatibleWith: e.resultCompatibleWith,
        resumed: e.resumed || null, history: e.history || null, mixedBuilds: e.mixedBuilds === true, chunks: e.chunks || null, train: e.train || null };
      say(v, ['entry ' + g.key + ' (' + g.origin + '; checked now: state SHA-256 ' + e.stateSha256 + ', ' + e.stateBytes + ' bytes)', '  ' + e.keyFields.deals + ' deals, key build ' + e.keyFields.engineBuild + ', ' + e.keyFields.actionStreams
        + (e.keyFields.batchDeals > 1 ? ' x' + e.keyFields.batchDeals : '') + ', training streams ' + e.keyFields.trainingStreams + (e.mixedBuilds ? ', MIXED BUILDS (each allowed by resultCompatibleWith, listed per segment)' : ''), '  training history:', histText(e.history)].join('\n'));
      return 0;
    }
    case 'compare': {
      if (o.pos.length !== 2) { err(USAGE + '\n'); return 2; }
      const en2 = o.flags['--engine'] ? await engine() : { ok: false };
      const c = await store.compare(o.pos[0], o.pos[1], { engine: en2.ok ? en2.engine : undefined });
      if (!c.ok) { say(c, 'refused: ' + c.code + ': ' + c.message); return 1; }
      const sd = (n, x) => (x.ok ? '  ' + n + ' ' + x.key + ': ' + x.keyFields.deals + ' deals, build ' + x.keyFields.engineBuild + ', state ' + x.stateSha256 + (x.reusableByEngine === null ? '' : ', reusable by the engine: ' + (x.reusableByEngine ? 'yes' : 'no')) + '\n' + histText(x.history)
        : '  ' + n + ' ' + x.key + ': FAILED its check: ' + x.code + ': ' + x.message);
      say(c, ['compare (read-only): states ' + (c.statesIdentical === null ? '-' : c.statesIdentical ? 'IDENTICAL (bit for bit)' : 'different') + '; same spec: ' + (c.sameSpec === null ? '-' : c.sameSpec ? 'yes' : 'no')
        + '; key fields that differ: ' + (c.keyFieldsDiffering.join(', ') || 'none') + '; relation: ' + (c.relation || '-'), sd('A', c.a), sd('B', c.b)].join('\n'));
      return c.a.ok && c.b.ok ? 0 : 1;
    }
    case 'list': {
      const l = store.list(); if (!l.ok) { say(l, 'refused: ' + l.message); return 1; }
      say(l, ['strategy store ' + l.dir, 'limits: ' + fmtB(l.limits.maxBytes) + ', ' + l.limits.maxEntries + ' entries; used ' + fmtB(l.totalBytes) + ' in ' + l.entries.length + ' entries' + (l.indexRebuilt ? ' (index rebuilt)' : '')]
        .concat(l.entries.map((e) => '  ' + e.key + '  ' + e.keyFields.deals + ' deals  build ' + e.keyFields.engineBuild + '  ' + e.keyFields.actionStreams + (e.keyFields.batchDeals > 1 ? ' x' + e.keyFields.batchDeals : '') + '  ' + fmtB(e.bytes) + '  last use ' + e.lastUsed + (e.inUse ? '  IN USE' : '') + (e.resumed ? '  resumed from ' + e.resumed.fromDeals : '') + (e.segments ? '  ' + e.segments + ' segment(s), build(s) ' + e.historyBuilds.join('+') : e.segments === null ? '  no history (6.5 entry)' : '')))
        .concat(['runs: ' + (l.runs.length ? l.runs.join(', ') : 'none')]).join('\n'));
      return 0;
    }
    case 'verify': {
      const v = await store.verify({ keys: o.pos });
      say(v, 'checked ' + v.checked + ': ' + v.good.length + ' good, ' + v.removed.length + ' removed' + (v.kept && v.kept.length ? ', ' + v.kept.length + ' failed but kept (in use, not removable now, or reusable by another engine)' : '')
        + v.removed.map((r) => '\n  removed ' + r.key + ': ' + r.code + ': ' + r.message).join('') + (v.kept || []).map((r) => '\n  kept ' + r.key + ': ' + r.code + ': ' + r.message).join('') + (v.swept && v.swept.length ? '\n  swept ' + v.swept.join(', ') : ''));
      return v.ok ? 0 : 1;
    }
    case 'export': {
      if (o.pos.length !== 1) { err(USAGE + '\n'); return 2; }
      const r = await store.exportBundle(path.resolve(o.pos[0]), { keys: o.flags['--keys'] ? o.flags['--keys'].split(',') : undefined });
      say(r, r.ok ? 'exported ' + r.entries.length + ' entries to ' + r.bundle + ' (manifest ' + r.manifestSha256 + ')' : 'refused: ' + r.code + ': ' + r.message);
      return r.ok ? 0 : 1;
    }
    case 'import': {
      if (o.pos.length !== 1) { err(USAGE + '\n'); return 2; }
      const e = o.flags['--all'] ? { ok: false } : await engine();
      const r = await store.importBundle(path.resolve(o.pos[0]), { engine: e.ok ? e.engine : undefined, all: !!o.flags['--all'] });
      say(r, r.ok ? 'imported ' + r.imported.length + ', already present ' + r.existed.length + ', skipped ' + r.skipped.length + (e.ok ? ' (engine ' + e.engine.engineId + ')' : ' (no engine check)')
        + r.skipped.map((s) => '\n  skipped ' + s.key + ': ' + s.code + ' (build ' + s.build + ')').join('') : 'refused: ' + r.code + ': ' + r.message + (r.problems ? r.problems.map((p) => '\n  ' + p).join('') : ''));
      return r.ok ? 0 : 1;
    }
    case 'prune': {
      let engines;
      if (o.flags['--incompatible']) {
        if (x.engine) engines = [x.engine];
        else { const all = await manager().verifyAll(); engines = all.filter((v) => v && v.ok && v.engine).map((v) => v.engine); }
        if (!engines.length) { say({ ok: false, code: 'engine-none-usable' }, 'refused: no usable engine to judge compatibility (nothing removed)'); return 3; }
      }
      const r = store.prune({ keys: o.keys, incompatibleWith: engines, maxBytes: o.num.maxBytes, maxEntries: o.num.maxEntries });
      say(r, r.ok ? 'removed ' + r.removed.length + r.removed.map((z) => '\n  ' + z.key + ': ' + z.reason).join('') + (r.skipped.length ? '\nskipped ' + r.skipped.map((z) => z.key + ' (' + z.reason + ')').join(', ') : '')
        + '\nnow ' + fmtB(r.totalBytes) + ' in ' + r.entries + ' entries' + (r.overLimit ? ' (still over the limits: entries in use or not removable)' : '') + (r.notRemoved && r.notRemoved.length ? '\nnot removed (kept in the index; a later prune or put tries again): ' + r.notRemoved.map((z) => z.key + ' (' + (z.code === 'EINUSE' ? 'EINUSE: a reader started using it while the removal was being retried' : z.code) + ')').join(', ') : '') : 'refused: ' + r.message);
      return r.ok ? 0 : 1;
    }
    case 'limits': {
      if (o.num.maxBytes === undefined && o.num.maxEntries === undefined) { const l = store.limits(); say({ ok: true, limits: l }, 'limits: ' + l.maxBytes + ' bytes, ' + l.maxEntries + ' entries'); return 0; }
      const r = store.setLimits({ maxBytes: o.num.maxBytes, maxEntries: o.num.maxEntries });
      say(r, r.ok ? 'limits set: ' + JSON.stringify(r.limitsSet) + '; removed ' + r.removed.length : 'refused: ' + r.message);
      return r.ok ? 0 : 1;
    }
    case 'runs': case 'resume': case 'discard': {
      const runner = TR.createRunner({ store, appRoot: x.appRoot || APP });
      if (o.verb === 'runs') { const l = runner.list(); say({ ok: true, runs: l }, l.length ? l.map((r) => r.runId + '  ' + r.status + '  ' + r.dealsDone + '/' + r.dealsTarget + ' deals' + (r.error ? '  ' + r.error.code : '')).join('\n') : 'no runs'); return 0; }
      if (o.verb === 'discard') { if (o.pos.length !== 1) { err(USAGE + '\n'); return 2; } const r = runner.discard(o.pos[0]); say(r, r.ok ? 'discarded ' + o.pos[0] : 'refused: ' + r.code + ': ' + r.message); return r.ok ? 0 : 1; }
      const byEntry = o.flags['--entry'] !== undefined;
      if (byEntry ? o.pos.length !== 0 || o.num.deals === undefined : o.pos.length !== 1) { err(USAGE + '\n'); return 2; }
      const e = await engine(); if (!e.ok) { say(e, 'no usable engine: ' + e.code + ': ' + e.message); return 3; }
      const onProgress = json ? undefined : (p) => { if (p.event === 'chunk' || p.event === 'paused' || p.event === 'completed' || p.event === 'failed') out(p.event + ' ' + p.dealsDone + '/' + p.dealsTarget + ' deals, ' + Math.round(p.elapsedMs) + ' ms, peak RSS ' + p.peakRssMiB + ' MiB, threads ' + p.threadsUsed + '/' + p.threadsRequested + '\n'); };
      let h;
      if (byEntry) {
        const g = await store.get(o.flags['--entry'], { engine: e.engine });
        if (!g.ok) { say(g, 'refused: ' + g.code + ': ' + g.message); return 1; }
        g.release();
        const t = g.entry.train || {};
        h = await runner.start({ engine: e.engine, specText: g.specText, deals: o.num.deals, chunkDeals: o.num.chunk || Math.max(g.entry.keyFields.batchDeals * Math.ceil(1000 / g.entry.keyFields.batchDeals), o.num.deals - g.entry.keyFields.deals),
          threads: o.num.threads || t.threadsRequested || 1, memMiB: o.num.mem || t.memMiB || 2048, fromEntry: g.key, upstream: g.entry.upstream, onProgress });
      } else h = await runner.resume(o.pos[0], { engine: e.engine, threads: o.num.threads, memMiB: o.num.mem, onProgress });
      if (!h.ok) { say(h, 'refused: ' + h.code + ': ' + h.message); return 1; }
      // Ctrl+C (SIGINT): pause at the next chunk boundary (mwcli runs in its own process group, so it does not see the terminal's signal);
      // Ctrl+C again (more than 1 s later: `timeout` and some shells pass one Ctrl+C on as a second SIGINT) or SIGTERM / SIGHUP: stop now
      // (the running chunk's mwcli is killed, the last complete checkpoint is kept, the run is paused). The handlers stay until the run ends.
      let firstInt = 0;
      const onInt = () => {
        const now = Date.now();
        if (!firstInt) { firstInt = now; h.pause(); err('pausing at the next chunk boundary (Ctrl+C again stops now and keeps the last checkpoint)\n'); }
        else if (now - firstInt > 1000) { h.stop(); err('stopping now: the running chunk is discarded, the last checkpoint is kept\n'); }
      };
      const onTerm = () => { h.stop(); err('stopping now (signal): the running chunk is discarded, the last checkpoint is kept\n'); };
      if (!x.noSignals) { process.on('SIGINT', onInt); process.on('SIGTERM', onTerm); process.on('SIGHUP', onTerm); }
      const r = await h.done;
      if (!x.noSignals) { process.removeListener('SIGINT', onInt); process.removeListener('SIGTERM', onTerm); process.removeListener('SIGHUP', onTerm); }
      say(r, r.status + ': ' + r.dealsDone + '/' + r.dealsTarget + ' deals' + (r.key ? ', stored as ' + r.key : '') + (r.code ? ' (' + r.code + ': ' + r.message + ')' : '') + (r.chunkLost ? ' (the running chunk of ' + r.chunkLost.deals + ' deals was discarded: ' + r.chunkLost.code + ')' : '') + (r.status === 'paused' ? ' (resume ' + r.runId + ')' : ''));
      return r.status === 'completed' || r.status === 'paused' ? 0 : 1;
    }
    default: err(USAGE + '\n'); return 2;
  }
}

if (require.main === module) main(process.argv.slice(2)).then((c) => { process.exitCode = c; }, (e) => { process.stderr.write(String(e && e.stack || e) + '\n'); process.exitCode = 2; });
module.exports = Object.freeze({ main, USAGE });
