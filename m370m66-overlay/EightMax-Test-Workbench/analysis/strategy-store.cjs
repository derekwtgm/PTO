'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.5 (package P): PERSISTENT STRATEGY STORE (design section 5, reuse rule 2.4). Node only,
 * OFFLINE replay analysis only. Starts no process (the training runner trains through the bridge); gameplay never uses it.
 *
 * Content-addressed store of trained mwcli states in the user data dir: <data>/strategy-store/ (data dir as the engine manager:
 * option dataDir, env EIGHTMAX_WB_DATA, %LOCALAPPDATA%, $XDG_DATA_HOME, ~/.local/share; never inside the application folder).
 *   STORE.json                    {format eightmax-strategy-store, version 1, limits {maxBytes, maxEntries}}
 *   index.json                    {format eightmax-strategy-store-index, seq, entries {key: {keyFields, bytes, ..., useSeq, lastUsed}}}
 *                                 (a rebuildable summary of entries/; never evicted; rebuilt from entries/ when missing or invalid)
 *   entries/<key>/state.bin       the mwcli state (raw; EMZ1 compression is not used, see docs/STRATEGY-STORE-0.37.0-M6.5.md)
 *   entries/<key>/spec.json       the spec text exactly as trained (needed to verify the key and to resume)
 *   entries/<key>/entry.json      key fields, stateSha256, bytes, created, engine, resultCompatibleWith, resumed, chunks, upstream keys
 *   entries/<key>/imported.json   import provenance (importBundle): time, bundle manifest SHA-256, the producing engine; bound to entry.json
 *   leases/<key>/<pid>-<n>-<rnd>  an entry in use ({pid, start}: a holder that ended, or whose pid now names another process, is ignored
 *                                 and its lease removed); never evicted, never deleted or replaced while held (this process included)
 *   index.lock                    {pid, start, nonce}: linked into place complete; taken over only from an ended holder
 *   runs/<runId>/                 checkpointed trainings of analysis/training-runner.cjs (not entries; never evicted)
 *   tmp/, trash/                  staging and deletion (rename first, then remove: no half entry is ever visible under entries/)
 * Key = SHA-256 of the canonical (sorted-key) JSON of
 *   {specSha256, engineBuild, deals, actionStreams, batchDeals, trainingStreams, seeds}
 *   specSha256 = SHA-256 of the canonical JSON of the parsed spec; deals = the deals trained (ceil(deals / batchDeals) x batchDeals);
 *   actionStreams 'shared'|'deal'; batchDeals (1 default); trainingStreams 'default'|'philox64'; seeds {actionSeed, rng, actionRng,
 *   trainingSeed} (null when the spec has none). The spec carries the abstraction, the menus and (postflop roots) the ranges, so derived
 *   ranges are pinned by specSha256; the upstream keys of linked stages are recorded as well.
 * Load (get) verifies entry.json, the key, the spec hash and the state SHA-256 (full read) and the engine compatibility (2.4: the entry's
 * build equals the engine's or is listed in its resultCompatibleWith). A failed check deletes the entry (unless another process holds it)
 * and answers cache-corrupt / cache-incompatible. Lookups by spec try only builds the engine can reuse.
 * Limits (STORE.json, overridable per store): maxBytes (default 8 GiB) and maxEntries (default 1000); least-recently-used entries are
 * evicted after each put / import; the index, entries in use and the entry just written are never evicted.
 * Bundles: one folder NAME.emstore with MANIFEST.json {format eightmax-strategy-store-bundle, files [{path, sha256, bytes}], entries},
 * MANIFEST.json.sha256, index.json and entries/<key>/...; import verifies the manifest hash, every file, that there is no other file,
 * every key and state hash, and (with an engine) the compatibility, before anything is copied.
 * API: createStore(opts) -> store; fieldsFromSpec; keyOf; canonicalJson; analysisHook(store, opts) (the linked analyzer's opts.store);
 *      CODES, FORMATS, DEFAULTS. Every store method resolves to {ok, code?, message?, ...} and never throws.
 * 0.37.0 Milestone 6.6 (package P, design 8.4):
 *   TRAINING HISTORY: entry.json `history` = the training segments of the stored state, in order: [{index, fromDeals, toDeals, deals,
 *     engineBuild, engineVersion, engineId, how ('trained' | 'continued'), chunks (count or null), compatibility}]. A continued state
 *     (resumed from a stored entry, or a run resumed by another build) carries the segments of its parent first. put() takes q.history
 *     (the training runner) or derives it (a fresh training: one segment; q.resumed.fromKey: the parent entry's history + one segment).
 *     Entries of Milestone 6.5 have no history (history null, historyNote says so); nothing is guessed for them.
 *   MIXED BUILDS: a state is stored only when EVERY segment build is reusable by the engine that stores it (the same build, or listed in
 *     its resultCompatibleWith, design 2.4); otherwise put refuses `cache-mixed-builds` and stores nothing. Each segment records why it
 *     was accepted (compatibility 'same build' | 'listed in resultCompatibleWith of <build>').
 *   compare(a, b, {engine}): a read-only comparison of two entries (key fields, state SHA-256 (fully re-hashed), histories, and whether
 *     one state is a recorded intermediate state of the other's training: relation); the service and the CLI use it.
 *   FAILED REMOVALS (Windows endurance round e4, docs/STRATEGY-STORE-0.37.0-M6.6.md): the folder renames of the store (entries/<key> ->
 *     trash/, tmp/<stage> -> entries/<key>) retry a Windows sharing error (EPERM, EACCES, EBUSY) a bounded number of times (opts.rename,
 *     opts.platform, opts.removeRetryDelaysMs; about 1.6 s in all); an entry whose folder could not be moved away KEEPS its index record
 *     (it was dropped before, leaving a folder no limit counted) and every caller reports it (get: removed false + removeCode; enforce:
 *     notRemoved + an honest overLimit, the next least recently used entry is tried; verify: kept; prune: skipped; remove: store-io-error;
 *     put / import: the damaged entry is not replaced); enforce first indexes entry folders that have no index record (orphans of older
 *     versions), as the least recently used; a new folder is renamed into entries/ under the index lock; hashFile resolves once its file
 *     is closed. */
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto'), os = require('node:os');
const MB = require('./mwcli-bridge.cjs'), EM = require('./engine-manager.cjs');

const STORE_VERSION = 1;
const WORKBENCH = require('../src/solver-analysis-result.js').WORKBENCH_CURRENT;   // 0.37.0 Milestone 6.6: the current Workbench version (was a literal of the 6.5 version)
const STORE_DIR_NAME = 'strategy-store';
const FORMATS = Object.freeze({ store: 'eightmax-strategy-store', index: 'eightmax-strategy-store-index', entry: 'eightmax-strategy-store-entry',
  bundle: 'eightmax-strategy-store-bundle', imported: 'eightmax-strategy-store-import' });
const FILES = Object.freeze({ store: 'STORE.json', index: 'index.json', entries: 'entries', leases: 'leases', tmp: 'tmp', trash: 'trash', runs: 'runs', lock: 'index.lock',
  state: 'state.bin', spec: 'spec.json', entry: 'entry.json', imported: 'imported.json', manifest: 'MANIFEST.json', manifestSha: 'MANIFEST.json.sha256', bundleExt: '.emstore' });
const DEFAULTS = Object.freeze({ maxBytes: 8 * 1024 * 1024 * 1024, maxEntries: 1000, lockStaleMs: 30000, lockWaitMs: 15000, minResumeDeals: MB.LIMITS.deals.min });
const CODES = Object.freeze({
  corrupt: 'cache-corrupt', incompatible: 'cache-incompatible', miss: 'cache-miss', conflict: 'cache-conflict', inUse: 'cache-in-use', unverified: 'cache-engine-unverified',
  dealsMismatch: 'cache-deals-mismatch', badRequest: 'store-bad-request', dataDir: 'store-data-dir-refused', io: 'store-io-error', locked: 'store-locked', invalid: 'store-invalid',
  bundleInvalid: 'bundle-invalid', bundleExists: 'bundle-exists',
  mixedBuilds: 'cache-mixed-builds',   // 0.37.0 Milestone 6.6 (package P): a segment build the storing engine cannot reuse
});
const HEX64 = /^[0-9a-f]{64}$/, HEX16 = /^[0-9a-f]{16}$/;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isInt = (v) => Number.isSafeInteger(v);
const msgOf = (e) => (e && e.message ? e.message : String(e));
const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');
const no = (code, message, extra) => Object.assign({ ok: false, code, message: String(message || code) }, extra || {});
const rnd = () => crypto.randomBytes(6).toString('hex');
/** An exception as an answer: store-locked when the index lock could not be taken, store-io-error otherwise. */
const ioNo = (e, prefix, extra) => no(e && e.code === CODES.locked ? CODES.locked : CODES.io, prefix + msgOf(e), extra);
/** 0.37.0 Milestone 6.6 (Windows endurance round e4): the Windows sharing errors a store folder rename retries, and the waits between tries. */
const RENAME_RETRY_CODES = Object.freeze(['EPERM', 'EACCES', 'EBUSY']), REMOVE_RETRY_DELAYS_MS = Object.freeze([20, 50, 100, 200, 400, 800]);
const sleepSync = (ms) => { try { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); } catch (e) { /* no wait available */ } };

/** Sorted-key JSON (numbers and strings as JSON.stringify writes them). */
function canonicalJson(v) {
  if (Array.isArray(v)) return '[' + v.map((x) => (x === undefined ? 'null' : canonicalJson(x))).join(',') + ']';
  if (isObj(v)) return '{' + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ':' + canonicalJson(v[k])).join(',') + '}';
  return JSON.stringify(v === undefined ? null : v);
}
const KEY_FIELDS = Object.freeze(['specSha256', 'engineBuild', 'deals', 'actionStreams', 'batchDeals', 'trainingStreams', 'seeds']);
const SEED_FIELDS = Object.freeze(['actionSeed', 'rng', 'actionRng', 'trainingSeed']);

/** Key fields of a spec text at an engine build and a deal count. {ok, fields, spec} or {ok:false}. */
function fieldsFromSpec(specText, o) {
  const x = o || {};
  let spec;
  try { spec = typeof specText === 'string' ? JSON.parse(specText) : null; } catch (e) { return no(CODES.badRequest, 'The spec is not JSON: ' + msgOf(e)); }
  if (!isObj(spec)) return no(CODES.badRequest, 'The spec must be a JSON object text');
  const B = spec.batchDeals === undefined ? 1 : spec.batchDeals;
  if (!(isInt(B) && B >= 1 && B <= 64)) return no(CODES.badRequest, 'spec.batchDeals must be 1..64');
  if (x.engineBuild !== undefined && !(typeof x.engineBuild === 'string' && HEX16.test(x.engineBuild))) return no(CODES.badRequest, 'engineBuild must be 16 hex digits');
  if (x.deals !== undefined && !(isInt(x.deals) && x.deals >= 1)) return no(CODES.badRequest, 'deals must be a whole number >= 1');
  const st = isObj(spec.state) ? spec.state : {};
  const val = (v) => (v === undefined ? null : v);
  const fields = {
    specSha256: sha256(canonicalJson(spec)), engineBuild: x.engineBuild === undefined ? null : x.engineBuild,
    deals: x.deals === undefined ? null : Math.ceil(x.deals / B) * B,
    actionStreams: spec.actionStreams === undefined ? 'shared' : spec.actionStreams, batchDeals: B,
    trainingStreams: spec.trainingStreams === undefined ? 'default' : spec.trainingStreams,
    seeds: { actionSeed: val(spec.actionSeed), rng: val(st.rng), actionRng: val(st.actionRng), trainingSeed: val(spec.trainingSeed) },
  };
  return { ok: true, fields, spec };
}
function fieldProblems(f) {
  const p = [];
  if (!isObj(f)) return ['key fields must be an object'];
  for (const k of Object.keys(f)) if (!KEY_FIELDS.includes(k)) p.push('unknown key field ' + k);
  if (!(typeof f.specSha256 === 'string' && HEX64.test(f.specSha256))) p.push('specSha256 must be 64 hex digits');
  if (!(typeof f.engineBuild === 'string' && HEX16.test(f.engineBuild))) p.push('engineBuild must be 16 hex digits');
  if (!(isInt(f.deals) && f.deals >= 1)) p.push('deals must be a whole number >= 1');
  if (!['shared', 'deal'].includes(f.actionStreams)) p.push('actionStreams must be shared or deal');
  if (!(isInt(f.batchDeals) && f.batchDeals >= 1 && f.batchDeals <= 64)) p.push('batchDeals must be 1..64');
  else if (isInt(f.deals) && f.deals % f.batchDeals !== 0) p.push('deals must be a multiple of batchDeals');
  if (typeof f.trainingStreams !== 'string') p.push('trainingStreams must be a string');
  if (!isObj(f.seeds) || Object.keys(f.seeds).sort().join() !== [...SEED_FIELDS].sort().join()) p.push('seeds must be {' + SEED_FIELDS.join(', ') + '}');
  return p;
}
/** The store key of complete key fields: {ok, key} or {ok:false, problems}. */
function keyOf(fields) {
  const p = fieldProblems(fields);
  if (p.length) return no(CODES.badRequest, 'Invalid key fields: ' + p.join('; '), { problems: p });
  return { ok: true, key: sha256(canonicalJson(Object.fromEntries(KEY_FIELDS.map((k) => [k, fields[k]])))) };
}
const sameExceptDeals = (a, b) => canonicalJson(Object.assign({}, a, { deals: 0, engineBuild: '' })) === canonicalJson(Object.assign({}, b, { deals: 0, engineBuild: '' }));

/** What an entry records of the engine that trained it. */
function engineRecord(e) {
  return { engineId: e.engineId || null, engineVersion: e.engineVersion || null, build: e.build, label: e.label || null, identityVerified: e.identityVerified === true,
    programSha256: e.programSha256 || null, manifestSha256: e.manifestSha256 || null };
}
const reusable = (engine, build) => !!engine && (typeof engine.canReuse === 'function' ? engine.canReuse(build) : build === engine.build || (engine.resultCompatibleWith || []).includes(build));
/** 0.37.0 Milestone 6.6 (package P): the builds an entry depends on (its key build and every build of its training history; an entry.json
 *  or an index row) and whether the engine can reuse ALL of them (an entry trained in part by a build the engine cannot reuse is not reused). */
const buildsOfEntry = (e) => [...new Set([e.keyFields && e.keyFields.engineBuild].concat(Array.isArray(e.history) ? e.history.map((g) => g.engineBuild) : Array.isArray(e.historyBuilds) ? e.historyBuilds : []).filter(Boolean))];
const entryReusable = (engine, e) => buildsOfEntry(e).every((b) => reusable(engine, b));
const buildsFor = (engine) => [engine.build].concat((engine.resultCompatibleWith || []).filter((b) => b !== engine.build));

// ------------------------------------------------------------------------------------------------- training history (0.37.0 M6.6, package P)
const HOW = Object.freeze(['trained', 'continued']);
/** Structural problems of a history for a state of `deals` deals (contiguous segments from 0 to deals, builds of 16 hex digits). */
function historyProblems(h, deals) {
  if (!Array.isArray(h) || !h.length) return ['history must be a non-empty array'];
  const p = []; let at = 0;
  h.forEach((g, i) => {
    if (!isObj(g)) { p.push('segment ' + i + ' is not an object'); return; }
    if (g.index !== i) p.push('segment ' + i + ': index ' + g.index);
    if (!(isInt(g.fromDeals) && isInt(g.toDeals) && g.fromDeals === at && g.toDeals > g.fromDeals)) p.push('segment ' + i + ': deals ' + g.fromDeals + '..' + g.toDeals + ' do not continue at ' + at);
    if (g.deals !== g.toDeals - g.fromDeals) p.push('segment ' + i + ': deals is not toDeals - fromDeals');
    if (!(typeof g.engineBuild === 'string' && HEX16.test(g.engineBuild))) p.push('segment ' + i + ': engineBuild must be 16 hex digits');
    if (!HOW.includes(g.how)) p.push('segment ' + i + ': how must be ' + HOW.join(' or '));
    if (isInt(g.toDeals)) at = g.toDeals;
  });
  if (isInt(deals) && at !== deals) p.push('the segments end at ' + at + ' deals, the state has ' + deals);
  return p;
}
/** Review finding 9 (package P review): a structurally valid history must also agree with the rest of entry.json, so that a hand-edited
 *  history cannot drop a build (entry.json is not covered by the state SHA-256): the last segment is the key build (the build that wrote the
 *  state), mixedBuilds is (more than one build), and every recorded chunk lies in a segment of its own build. */
function historyConsistency(e) {
  const p = [], h = e.history, last = h[h.length - 1];
  if (last.engineBuild !== e.keyFields.engineBuild) p.push('the last segment was trained by ' + last.engineBuild + ', the state is keyed to build ' + e.keyFields.engineBuild);
  const mixed = new Set(h.map((g) => g.engineBuild)).size > 1;
  if (e.mixedBuilds !== mixed) p.push('mixedBuilds is ' + e.mixedBuilds + ', the segments name ' + new Set(h.map((g) => g.engineBuild)).size + ' build(s)');
  const ch = isObj(e.chunks) && Array.isArray(e.chunks.chunks) ? e.chunks.chunks : [];
  ch.forEach((c, i) => {
    if (!isObj(c) || !isInt(c.totalDeals) || typeof c.engineBuild !== 'string') return;   // chunks without a build (Milestone 6.5 shape): nothing to compare
    const g = h.find((x) => c.totalDeals > x.fromDeals && c.totalDeals <= x.toDeals);
    if (!g) p.push('chunk ' + (i + 1) + ' (' + c.totalDeals + ' deals) lies in no segment');
    else if (g.engineBuild !== c.engineBuild) p.push('chunk ' + (i + 1) + ' (' + c.totalDeals + ' deals) was trained by ' + c.engineBuild + ', its segment names ' + g.engineBuild);
  });
  return p;
}
/** One segment record (engine: an engine object or {build, engineVersion, engineId}). */
function segmentOf(index, fromDeals, toDeals, engine, how, chunks) {
  const e = engine || {};
  return { index, fromDeals, toDeals, deals: toDeals - fromDeals, engineBuild: e.build || e.engineBuild, engineVersion: e.engineVersion || e.version || null, engineId: e.engineId || null,
    how: how || (fromDeals === 0 ? 'trained' : 'continued'), chunks: isInt(chunks) ? chunks : null };
}
/** Appends segments to a parent history (renumbered; adjacent segments of one build stay separate: each is a training session). */
function joinHistory(parent, more) { return (parent || []).concat(more || []).map((g, i) => Object.assign({}, g, { index: i })); }
/** The builds of a history the engine cannot reuse (design 2.4): [] when mixing is allowed. Each kept segment gets its compatibility basis. */
function judgeHistory(h, engine) {
  const bad = [], out = h.map((g) => {
    const same = g.engineBuild === engine.build, ok = same || reusable(engine, g.engineBuild);
    if (!ok) bad.push(g.engineBuild);
    return Object.assign({}, g, { compatibility: same ? 'same build' : ok ? 'listed in resultCompatibleWith of ' + engine.build : 'NOT reusable by ' + engine.build });
  });
  return { history: out, notReusable: [...new Set(bad)], mixed: new Set(h.map((g) => g.engineBuild)).size > 1 };
}

/** SHA-256 and size of a file. 0.37.0 Milestone 6.6 (Windows endurance round e4): resolves once the file is CLOSED ('close'), not at
 *  'end' (the close then still ran in the background: on Windows a folder cannot be renamed while a file in it is open). */
async function hashFile(file) {
  return new Promise((resolve) => {
    const h = crypto.createHash('sha256'); let bytes = 0, res = null, done = false;
    const fin = (v) => { if (!done) { done = true; resolve(v); } };
    const s = fs.createReadStream(file, { highWaterMark: 4 * 1024 * 1024 });
    s.on('data', (b) => { bytes += b.length; h.update(b); });
    s.on('error', (e) => { if (!res) res = { ok: false, message: msgOf(e) }; if (typeof s.fd !== 'number') fin(res); });   // never opened: nothing to close
    s.on('end', () => { if (!res) res = { ok: true, sha256: h.digest('hex'), bytes }; });
    s.on('close', () => fin(res || { ok: false, message: 'the file was closed before it was read to its end' }));
  });
}
function writeAtomic(file, text) {
  const t = file + '.tmp-' + process.pid + '-' + rnd();
  const fd = fs.openSync(t, 'w', 0o600);
  try { fs.writeSync(fd, text); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(t, file);
}
// 'r+': Windows FlushFileBuffers needs write access (with 'r' it failed with EPERM, silently: the flush never happened on Windows)
function fsyncFile(file) { try { const fd = fs.openSync(file, 'r+'); try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); } } catch (e) { /* best effort */ } }
/** rename, or copy when the source is on another file system (move) / copy (no move). */
function placeFile(src, dst, move) {
  if (move) { try { fs.renameSync(src, dst); return; } catch (e) { if (e.code !== 'EXDEV') throw e; } }
  fs.copyFileSync(src, dst, fs.constants.COPYFILE_EXCL);
  fsyncFile(dst);
  if (move) fs.rmSync(src, { force: true });
}
/** The start identity of a process: Linux '<boot id>:<start time in clock ticks>' (/proc/<pid>/stat field 22), so a pid reused after
 *  the holder ended, or after a reboot, is not taken for the holder. null where it cannot be read (other systems: pid only). */
let bootId;
function procIdentity(pid) {
  if (process.platform !== 'linux' || !isInt(pid) || pid <= 0) return null;
  try {
    if (bootId === undefined) { try { bootId = fs.readFileSync('/proc/sys/kernel/random/boot_id', 'utf8').trim(); } catch (e) { bootId = ''; } }
    const t = fs.readFileSync('/proc/' + pid + '/stat', 'utf8'), f = t.slice(t.lastIndexOf(')') + 2).split(' ');
    return /^\d+$/.test(f[19] || '') ? bootId + ':' + f[19] : null;   // f[0] is field 3 (state), so field 22 is f[19]
  } catch (e) { return null; }
}
const SELF_IDENTITY = procIdentity(process.pid);
/** Is process pid (started as `start`, when given: procIdentity of the holder) alive? A zombie or another process with that pid is not. */
function pidAlive(pid, start) {
  if (!isInt(pid) || pid <= 0) return false;
  if (pid === process.pid) return !start || !SELF_IDENTITY || start === SELF_IDENTITY;
  try { process.kill(pid, 0); } catch (e) { if (e.code !== 'EPERM') return false; }
  try { if (/^\S+ \(.*\) Z/.test(fs.readFileSync('/proc/' + pid + '/stat', 'utf8'))) return false; } catch (e) { /* not linux or gone */ }
  if (start) { const now = procIdentity(pid); if (now && now !== start) return false; }
  return true;
}
/** The owner record of this process (leases, the index lock, run owners). */
const selfOwner = () => ({ pid: process.pid, start: SELF_IDENTITY });
function dirSize(d) { let n = 0; try { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); n += e.isDirectory() ? dirSize(p) : fs.lstatSync(p).size; } } catch (e) { /* gone */ } return n; }

/** Checks an entry folder: entry.json, key, spec hash, state size + SHA-256. {ok, entry, bytes} or {ok:false, code, problems}. */
async function checkEntryDir(dir, key, o) {
  const opts = o || {}, problems = [];
  let entry, specText, entryText;
  try { entryText = fs.readFileSync(path.join(dir, FILES.entry), 'utf8'); entry = JSON.parse(entryText); } catch (e) { return no(CODES.corrupt, 'entry.json unreadable: ' + msgOf(e), { problems: ['entry.json unreadable'] }); }
  if (!isObj(entry) || entry.format !== FORMATS.entry) return no(CODES.corrupt, 'entry.json has another format', { problems: ['format'] });
  if (entry.version !== STORE_VERSION) return no(CODES.incompatible, 'entry.json version ' + entry.version + ' is not ' + STORE_VERSION, { problems: ['version'], entry });
  const k = keyOf(entry.keyFields);
  if (!k.ok) problems.push(...k.problems);
  else if (k.key !== key || entry.key !== key) problems.push('the key fields give ' + k.key.slice(0, 12) + '..., the folder is ' + String(key).slice(0, 12) + '...');
  try { specText = fs.readFileSync(path.join(dir, FILES.spec), 'utf8'); } catch (e) { problems.push('spec.json unreadable'); }
  if (specText !== undefined) {
    if (sha256(specText) !== entry.specTextSha256) problems.push('spec.json SHA-256 differs from entry.json');
    const f = fieldsFromSpec(specText, { engineBuild: k.ok ? entry.keyFields.engineBuild : undefined, deals: k.ok ? entry.keyFields.deals : undefined });
    if (!f.ok) problems.push('spec.json: ' + f.message);
    else if (k.ok && canonicalJson(f.fields) !== canonicalJson(entry.keyFields)) problems.push('the key fields do not match spec.json');
  }
  if (!(typeof entry.stateSha256 === 'string' && HEX64.test(entry.stateSha256)) || !isInt(entry.stateBytes)) problems.push('stateSha256 / stateBytes missing');
  // 0.37.0 Milestone 6.6 (package P): a recorded history must be complete (Milestone 6.5 entries have none: allowed)
  if (entry.history !== undefined && entry.history !== null) {
    const hps = historyProblems(entry.history, k.ok ? entry.keyFields.deals : undefined);
    for (const hp of hps) problems.push('history: ' + hp);
    if (!hps.length && k.ok) for (const hp of historyConsistency(entry)) problems.push('history: ' + hp);
  }
  const sp = path.join(dir, FILES.state);
  let st = null; try { st = fs.lstatSync(sp); } catch (e) { problems.push('state.bin missing'); }
  if (st && !st.isFile()) problems.push('state.bin is not a regular file');
  if (st && st.isFile() && st.size !== entry.stateBytes) problems.push('state.bin has ' + st.size + ' bytes, entry.json ' + entry.stateBytes);
  // import provenance (imported.json, written by importBundle beside the bundle's entry.json): bound to that entry.json by its SHA-256
  let imported = null;
  if (fs.existsSync(path.join(dir, FILES.imported))) {
    try { imported = JSON.parse(fs.readFileSync(path.join(dir, FILES.imported), 'utf8')); } catch (e) { imported = null; }
    if (!isObj(imported) || imported.format !== FORMATS.imported || imported.version !== STORE_VERSION || imported.key !== key || imported.entryJsonSha256 !== sha256(entryText)) { problems.push('imported.json is invalid or does not belong to entry.json'); imported = null; }
  }
  if (problems.length) return no(CODES.corrupt, 'Entry ' + String(key).slice(0, 12) + '... failed its checks: ' + problems.join('; '), { problems, entry });
  if (opts.hash !== false) {
    const h = await hashFile(sp);
    if (!h.ok) return no(CODES.corrupt, 'state.bin unreadable: ' + h.message, { problems: ['state.bin unreadable'], entry });
    if (h.sha256 !== entry.stateSha256) return no(CODES.corrupt, 'state.bin SHA-256 ' + h.sha256.slice(0, 12) + '... differs from entry.json ' + entry.stateSha256.slice(0, 12) + '...', { problems: ['state SHA-256 mismatch'], entry });
  }
  return { ok: true, entry, specText, bytes: dirSize(dir), origin: imported ? 'imported' : entry.origin || 'trained', imported };
}
/** trained | imported, from the entry folder (imported.json present) without the full check (index rows). */
function originOfDir(dir, e) { return fs.existsSync(path.join(dir, FILES.imported)) ? 'imported' : (e && e.origin) || 'trained'; }

/** createStore(opts) -> store. opts: {dir (absolute store dir) | dataDir, env, platform, appRoot, maxBytes, maxEntries, lockWaitMs,
 *  rename (default fs.renameSync), removeRetryDelaysMs (default REMOVE_RETRY_DELAYS_MS; the folder rename retry, win32 only)}. */
function createStore(opts) {
  const o = isObj(opts) ? opts : {};
  const appRoot = path.resolve(o.appRoot || MB.APP_ROOT);
  let dir = null, problem = null;
  if (o.dir !== undefined) { if (typeof o.dir === 'string' && path.isAbsolute(o.dir)) dir = path.resolve(o.dir); else problem = 'the store dir must be an absolute path'; }
  else { const dd = EM.dataDirOf({ dataDir: o.dataDir, env: o.env, platform: o.platform, root: appRoot }); if (dd.ok) dir = path.join(dd.dir, STORE_DIR_NAME); else problem = dd.message; }
  if (dir && MB.isInside(dir, appRoot)) problem = 'Refused: the strategy store ' + dir + ' is inside the application folder ' + appRoot;
  const P = dir ? {
    store: path.join(dir, FILES.store), index: path.join(dir, FILES.index), entries: path.join(dir, FILES.entries), leases: path.join(dir, FILES.leases),
    tmp: path.join(dir, FILES.tmp), trash: path.join(dir, FILES.trash), runs: path.join(dir, FILES.runs), lock: path.join(dir, FILES.lock),
  } : null;
  const held = new Map();   // key -> count of leases held by this store object
  let leaseSeq = 0, ready = false;
  // 0.37.0 Milestone 6.6 (Windows endurance round e4): the folder renames, injectable (tests run the Windows retry on any system)
  const renameFn = typeof o.rename === 'function' ? o.rename : (a, b) => fs.renameSync(a, b);
  const platformOf = typeof o.platform === 'string' ? o.platform : process.platform;
  const retryDelays = Array.isArray(o.removeRetryDelaysMs) && o.removeRetryDelaysMs.every((v) => isInt(v) && v >= 0) ? o.removeRetryDelaysMs.slice() : REMOVE_RETRY_DELAYS_MS.slice();
  // The retry budget of one index lock hold (set by withIndex): the retries stop at retryDeadline (a quarter of lockWaitMs after the lock
  // was taken, so a waiter in another process gets the lock in time), and once one folder has failed after its retries (retrySpent)
  // every further folder of the same hold gets one try only. Outside the lock: no deadline (one folder, about 1.6 s at most).
  let retryDeadline = Infinity, retrySpent = false;

  function ensure() {
    if (problem) return no(CODES.dataDir, problem);
    if (ready) return { ok: true };
    try {
      for (const d of [dir, P.entries, P.leases, P.tmp, P.trash, P.runs]) fs.mkdirSync(d, { recursive: true, mode: 0o700 });
      const pp = MB.privateDirProblem(dir); if (pp) return no(CODES.dataDir, 'The strategy store is not private to this user: ' + pp);
      if (!fs.existsSync(P.store)) writeAtomic(P.store, JSON.stringify({ format: FORMATS.store, version: STORE_VERSION, limits: { maxBytes: DEFAULTS.maxBytes, maxEntries: DEFAULTS.maxEntries } }, null, 1) + '\n');
      const s = readJson(P.store);
      if (!s || s.format !== FORMATS.store) return no(CODES.invalid, P.store + ' is not a strategy store file');
      if (s.version !== STORE_VERSION) return no(CODES.incompatible, 'The strategy store version ' + s.version + ' is not ' + STORE_VERSION);
      ready = true; return { ok: true };
    } catch (e) { return no(CODES.io, 'Cannot open the strategy store ' + dir + ': ' + msgOf(e)); }
  }
  function readJson(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } }
  function limits(over) {
    const s = readJson(P.store) || {}, l = isObj(s.limits) ? s.limits : {}, x = over || {};
    const pick = (k) => [x[k], o[k], l[k], DEFAULTS[k]].find((v) => isInt(v) && v > 0);
    return { maxBytes: pick('maxBytes'), maxEntries: pick('maxEntries') };
  }
  const validKey = (k) => typeof k === 'string' && HEX64.test(k);
  const entryDir = (k) => path.join(P.entries, k);

  // ------------------------------------------------------------------------------------------------- index (lock + atomic write)
  // The lock file appears complete or not at all: its text ({pid, start, nonce}) is written to a temp file that is hard-linked into place
  // (link fails with EEXIST when a lock exists). It is taken over only when its holder has ended (pid + start identity); a lock that cannot
  // be read (no hard links: an 'wx' lock being written) counts as held until it is older than lockStaleMs. A lock of a live holder is never
  // taken over (the waiter gives up with store-locked after lockWaitMs). Takeover renames the stale lock away and checks that it renamed
  // the lock it judged; unlock removes the lock only while it is still this holder's.
  let lockNonce = null;
  const lockedError = (m) => { const err = new Error(m || 'the store index is locked by another process'); err.code = CODES.locked; return err; };
  function tryCreateLock(text) {
    const t = P.lock + '.new-' + process.pid + '-' + rnd();
    fs.writeFileSync(t, text, { mode: 0o600 });
    try { fs.linkSync(t, P.lock); return true; } catch (e) {
      if (e.code === 'EEXIST') return false;
      if (!['EPERM', 'ENOTSUP', 'EOPNOTSUPP', 'ENOSYS', 'EXDEV', 'EMLINK'].includes(e.code)) throw e;
      let fd; try { fd = fs.openSync(P.lock, 'wx', 0o600); } catch (e2) { if (e2.code === 'EEXIST') return false; throw e2; }   // no hard links here
      try { fs.writeSync(fd, text); } finally { fs.closeSync(fd); } return true;
    } finally { try { fs.unlinkSync(t); } catch (e) { /* gone */ } }
  }
  function lockIsStale(text, mtimeMs) {
    let v = null; try { v = JSON.parse(text); } catch (e) { /* being written, or garbage */ }
    if (!isObj(v) || !isInt(v.pid)) return Date.now() - mtimeMs > DEFAULTS.lockStaleMs;
    return !pidAlive(v.pid, v.start || null) || (!v.start && !procIdentity(v.pid) && Date.now() - mtimeMs > DEFAULTS.lockStaleMs * 10);   // pid only: a very old lock
  }
  function lock() {
    const t0 = Date.now(), nonce = rnd() + rnd(), text = JSON.stringify(Object.assign(selfOwner(), { nonce, at: new Date().toISOString() }));
    for (;;) {
      if (tryCreateLock(text)) { lockNonce = nonce; return true; }
      let cur = null, st = null;
      try { cur = fs.readFileSync(P.lock, 'utf8'); st = fs.statSync(P.lock); } catch (e) { if (e.code === 'ENOENT') continue; throw e; }
      if (lockIsStale(cur, st.mtimeMs)) {
        const away = P.lock + '.stale-' + process.pid + '-' + rnd();
        try { fs.renameSync(P.lock, away); } catch (e) { continue; }   // another waiter took it over first
        let got = null; try { got = fs.readFileSync(away, 'utf8'); } catch (e) { /* gone */ }
        if (got !== cur) { try { fs.linkSync(away, P.lock); } catch (e) { /* a new lock exists: that holder keeps it */ } }   // renamed a fresh lock: put it back
        try { fs.unlinkSync(away); } catch (e) { /* gone */ }
        continue;
      }
      if (Date.now() - t0 > (o.lockWaitMs || DEFAULTS.lockWaitMs)) throw lockedError();
      sleepSync(15);
    }
  }
  function unlock() {
    const n = lockNonce; lockNonce = null;
    let v = null; try { v = JSON.parse(fs.readFileSync(P.lock, 'utf8')); } catch (e) { return; }
    if (isObj(v) && v.nonce === n) { try { fs.unlinkSync(P.lock); } catch (e) { /* gone */ } }
  }
  function scanIndex() {
    const idx = { format: FORMATS.index, version: STORE_VERSION, seq: 0, entries: {} };
    let names = []; try { names = fs.readdirSync(P.entries); } catch (e) { /* none */ }
    for (const k of names.filter(validKey)) {
      const e = readJson(path.join(entryDir(k), FILES.entry));
      if (!isObj(e) || e.key !== k) continue;
      idx.entries[k] = summaryOf(e, dirSize(entryDir(k)), 0, originOfDir(entryDir(k), e));
    }
    return idx;
  }
  function loadIndex() {
    const v = readJson(P.index);
    if (isObj(v) && v.format === FORMATS.index && v.version === STORE_VERSION && isObj(v.entries) && isInt(v.seq)) return { index: v, rebuilt: false };
    return { index: scanIndex(), rebuilt: true };
  }
  function withIndex(fn) {
    lock();
    retryDeadline = Date.now() + Math.floor((o.lockWaitMs || DEFAULTS.lockWaitMs) / 4); retrySpent = false;
    try { const li = loadIndex(), r = fn(li.index, li.rebuilt); writeAtomic(P.index, JSON.stringify(li.index) + '\n'); return r; } finally { retryDeadline = Infinity; retrySpent = false; unlock(); }
  }
  function summaryOf(e, bytes, useSeq, origin) {
    return { keyFields: e.keyFields, bytes, stateBytes: e.stateBytes, stateSha256: e.stateSha256, created: e.created, lastUsed: e.created, useSeq, origin: origin || e.origin || null,
      engineId: e.engine ? e.engine.engineId : null, resumed: e.resumed ? { fromKey: e.resumed.fromKey, fromDeals: e.resumed.fromDeals } : null,
      segments: Array.isArray(e.history) ? e.history.length : null, historyBuilds: Array.isArray(e.history) ? [...new Set(e.history.map((g) => g.engineBuild))] : null };
  }

  // ------------------------------------------------------------------------------------------------- leases (entries in use)
  function leasesOf(k) {
    const d = path.join(P.leases, k); let n = 0;
    let names = []; try { names = fs.readdirSync(d); } catch (e) { return 0; }
    for (const f of names) {
      const pid = Number(f.split('-')[0]);
      let start = null; try { const v = JSON.parse(fs.readFileSync(path.join(d, f), 'utf8')); if (isObj(v) && typeof v.start === 'string') start = v.start; } catch (e) { /* older lease text: pid only */ }
      if (pidAlive(pid, start)) n++;
      else { try { fs.unlinkSync(path.join(d, f)); } catch (e) { /* gone */ } }
    }
    return n;
  }
  const inUse = (k) => leasesOf(k) > 0;
  function acquire(k) {
    const d = path.join(P.leases, k); fs.mkdirSync(d, { recursive: true, mode: 0o700 });
    const f = path.join(d, process.pid + '-' + (++leaseSeq) + '-' + rnd());
    fs.writeFileSync(f, JSON.stringify(Object.assign(selfOwner(), { at: new Date().toISOString() })) + '\n', { mode: 0o600 });
    held.set(k, (held.get(k) || 0) + 1);
    let done = false;
    return () => { if (done) return; done = true; try { fs.unlinkSync(f); } catch (e) { /* gone */ } const n = (held.get(k) || 1) - 1; if (n > 0) held.set(k, n); else held.delete(k); try { fs.rmdirSync(d); } catch (e) { /* other leases */ } };
  }

  // ------------------------------------------------------------------------------------------------- removal
  /** 0.37.0 Milestone 6.6 (Windows endurance round e4): renames a store folder; on Windows a sharing error (EPERM, EACCES, EBUSY: a file
   *  in the folder still open, e.g. by a virus scanner) is retried after each of the retryDelays. Under the index lock the retries are
   *  bounded by the hold's budget (retryDeadline, retrySpent). Any other error, an error on another platform, or the last failure is
   *  thrown (err.retries = the retries made). -> {retries} */
  function retryWaitOf(e, i) {   // ms to wait before the next try, or -1: give up
    if (platformOf !== 'win32' || !RENAME_RETRY_CODES.includes(e && e.code)) return -1;
    if (retrySpent || i >= retryDelays.length || Date.now() + retryDelays[i] > retryDeadline) { if (retryDeadline !== Infinity) retrySpent = true; return -1; }
    return retryDelays[i];
  }
  /** guard (the removal of an entry folder only; review of round e4): () => true while the entry is held or leased. A reader may take a
   *  lease while a removal waits to retry (on Windows its open state.bin is a common cause of the sharing error), so the guard runs
   *  before every wait and again just before every retried rename; when it is true the removal stops with code EINUSE (err.retries =
   *  the retries made) and the folder stays. The stage renames of put and import (tmp/ -> entries/) have no guard. */
  function leasedMeanwhile(guard, from, i) {
    if (!guard || !guard()) return;
    const err = new Error('entry ' + path.basename(from) + ' was leased by a reader during the removal retry: not removed (it is removed once no process holds it)');
    err.code = 'EINUSE'; err.retries = i; throw err;
  }
  function renameRetrySync(from, to, guard) {
    for (let i = 0; ; i++) {
      try { renameFn(from, to); return { retries: i }; } catch (e) {
        const w = retryWaitOf(e, i); if (w < 0) { if (e && typeof e === 'object') e.retries = i; throw e; }
        leasedMeanwhile(guard, from, i);
        sleepSync(w);
        leasedMeanwhile(guard, from, i);
      }
    }
  }
  /** The same outside the index lock in the async operations (get, put, verify, import): the wait does not block the event loop. */
  async function renameRetryAsync(from, to, guard) {
    for (let i = 0; ; i++) {
      try { renameFn(from, to); return { retries: i }; } catch (e) {
        const w = retryWaitOf(e, i); if (w < 0) { if (e && typeof e === 'object') e.retries = i; throw e; }
        leasedMeanwhile(guard, from, i);
        await new Promise((r) => setTimeout(r, w));
        leasedMeanwhile(guard, from, i);
      }
    }
  }
  /** Moves the entry folder to trash/ and removes it. -> {ok, retries} | {ok:false, code (the rename error code, or EINUSE: leased during
   *  the retry), message, retries}.
   *  A folder that is gone (before or during the rename) counts as removed; a trash copy that cannot be deleted is swept by verify.
   *  removeEntryFilesAsync: the same with renameRetryAsync. */
  const trashOf = (k) => path.join(P.trash, k + '-' + process.pid + '-' + rnd());
  function removalFailed(e, d) {
    const n = e && isInt(e.retries) ? e.retries : 0;
    if (e && e.code === 'ENOENT' && !fs.existsSync(d)) return { ok: true, retries: n };
    return { ok: false, code: (e && e.code) || 'EUNKNOWN', message: msgOf(e), retries: n };
  }
  function removalDone(t, retries) { try { fs.rmSync(t, { recursive: true, force: true, maxRetries: 3 }); } catch (e) { /* trash is swept by verify */ } return { ok: true, retries }; }
  const guardOf = (k) => () => held.has(k) || inUse(k);
  /** A removal code in a message: EINUSE (a reader leased the entry while the removal was being retried) in plain words. */
  const removeWhy = (code) => (code === 'EINUSE' ? 'EINUSE (a reader started using the entry while the removal was being retried)' : code);
  function removeEntryFiles(k) {
    const d = entryDir(k); if (!fs.existsSync(d)) return { ok: true, retries: 0 };
    const t = trashOf(k); let retries = 0;
    try { retries = renameRetrySync(d, t, guardOf(k)).retries; } catch (e) { return removalFailed(e, d); }
    return removalDone(t, retries);
  }
  async function removeEntryFilesAsync(k) {
    const d = entryDir(k); if (!fs.existsSync(d)) return { ok: true, retries: 0 };
    const t = trashOf(k); let retries = 0;
    try { retries = (await renameRetryAsync(d, t, guardOf(k))).retries; } catch (e) { return removalFailed(e, d); }
    return removalDone(t, retries);
  }
  /** Indexes the entry folder k (entry.json readable and naming k) when idx has no record of it: least recently used (useSeq 0). */
  function indexDir(idx, k) {
    if (idx.entries[k]) return false;
    const e = readJson(path.join(entryDir(k), FILES.entry));
    if (!isObj(e) || e.key !== k) return false;
    idx.entries[k] = summaryOf(e, dirSize(entryDir(k)), 0, originOfDir(entryDir(k), e));
    return true;
  }
  const unindexedDirs = (idx) => { let names = []; try { names = fs.readdirSync(P.entries); } catch (e) { return []; } return names.filter((k) => validKey(k) && !idx.entries[k]); };
  /** Indexes every entry folder without an index record (verify's reconcile; enforce, Windows endurance round e4). -> the keys added */
  function indexOrphans(idx) { return unindexedDirs(idx).filter((k) => indexDir(idx, k)); }
  /** An entry folder indexDir cannot index: entry.json missing, or readable but not an object naming its key (it is never served: get
   *  checks every entry). A read error other than ENOENT / ENOTDIR (e.g. a Windows sharing error) does NOT make it junk. */
  function junkDir(k) {
    let text; try { text = fs.readFileSync(path.join(entryDir(k), FILES.entry), 'utf8'); } catch (e) { return !!e && (e.code === 'ENOENT' || e.code === 'ENOTDIR'); }
    let v = null; try { v = JSON.parse(text); } catch (e) { return true; }
    return !isObj(v) || v.key !== k;
  }
  /** Removes an entry (folder, then index record; idx given: inside withIndex). 0.37.0 Milestone 6.6 (Windows endurance round e4): the
   *  index record is dropped ONLY when the folder was removed; a folder that stays keeps (or gets) its record, so the limits count it.
   *  Outside the lock the record is dropped only while no folder of that key exists (another process may have placed a new one since).
   *  -> the result of removeEntryFiles. removeEntryAsync (outside the lock only): the same with the async retry. */
  function indexAfterRemoval(k, idx, r) {
    if (r.ok) { if (idx) delete idx.entries[k]; else withIndex((ix) => { if (!fs.existsSync(entryDir(k))) delete ix.entries[k]; else indexDir(ix, k); }); }
    else if (idx) indexDir(idx, k);
    else { try { withIndex((ix) => { indexDir(ix, k); }); } catch (e) { /* the index is rebuilt or reconciled later */ } }
    return r;
  }
  function removeEntry(k, idx) { return indexAfterRemoval(k, idx, removeEntryFiles(k)); }
  async function removeEntryAsync(k) { return indexAfterRemoval(k, null, await removeEntryFilesAsync(k)); }

  /** The removal fields of a result: removeCode (a removal that failed) and removeRetries (Windows sharing retries made). */
  const removalOf = (rr) => Object.assign({}, rr && !rr.ok ? { removeCode: rr.code } : {}, rr && rr.retries ? { removeRetries: rr.retries } : {});

  // ------------------------------------------------------------------------------------------------- limits / LRU
  /** Applies the limits (inside withIndex). 0.37.0 Milestone 6.6 (Windows endurance round e4): entry folders without an index record are
   *  indexed first (as the least recently used: recovered); an entry whose folder cannot be removed keeps its record, is listed in
   *  notRemoved {key, code, retries, bytes}, and the next least recently used entry is tried; overLimit is judged on what remains.
   *  An unindexed folder that cannot be indexed (junkDir: no valid entry.json; never served) is removed (discarded {key, bytes}); one that
   *  cannot be removed is listed in notRemoved (unindexed: true) and counted in the totals, so the limits still hold for the folders. */
  function enforce(idx, protect, over) {
    const lim = limits(over), evicted = [], notRemoved = [], discarded = [], keep = new Set(protect || []);
    const recovered = indexOrphans(idx);
    let stuckN = 0, stuckBytes = 0;
    for (const k of unindexedDirs(idx)) {
      if (keep.has(k) || held.has(k) || inUse(k) || !junkDir(k)) continue;
      const b = dirSize(entryDir(k)), r = removeEntryFiles(k);
      if (r.ok) discarded.push({ key: k, bytes: b });
      else { stuckN += 1; stuckBytes += b; notRemoved.push({ key: k, code: r.code, retries: r.retries, bytes: b, unindexed: true }); }
    }
    const total = () => Object.values(idx.entries).reduce((a, x) => a + (x.bytes || 0), 0) + stuckBytes, count = () => Object.keys(idx.entries).length + stuckN;
    const order = Object.entries(idx.entries).sort((a, b) => (a[1].useSeq - b[1].useSeq) || String(a[1].lastUsed).localeCompare(String(b[1].lastUsed)) || a[0].localeCompare(b[0]));
    for (const [k, x] of order) {
      if (total() <= lim.maxBytes && count() <= lim.maxEntries) break;
      if (keep.has(k) || held.has(k) || inUse(k)) continue;
      const r = removeEntry(k, idx);
      if (r.ok) evicted.push(Object.assign({ key: k, bytes: x.bytes, lastUsed: x.lastUsed }, r.retries ? { retries: r.retries } : {}));
      else notRemoved.push({ key: k, code: r.code, retries: r.retries, bytes: x.bytes });
    }
    const t = total(), n = count();
    return { evicted, notRemoved, recovered, discarded, totalBytes: t, entries: n, limits: lim, overLimit: t > lim.maxBytes || n > lim.maxEntries };
  }
  function touch(k) {
    withIndex((idx) => {
      if (!idx.entries[k]) { const e = readJson(path.join(entryDir(k), FILES.entry)); if (e) idx.entries[k] = summaryOf(e, dirSize(entryDir(k)), 0, originOfDir(entryDir(k), e)); }
      if (idx.entries[k]) { idx.seq += 1; idx.entries[k].useSeq = idx.seq; idx.entries[k].lastUsed = new Date().toISOString(); }
    });
  }

  /** The checked entry e is still the one in folder d (get, after taking the lease): state.bin present and entry.json the same entry. */
  function sameEntryOnDisk(d, e) {
    if (!fs.existsSync(path.join(d, FILES.state))) return false;
    const now = readJson(path.join(d, FILES.entry));
    return isObj(now) && now.key === e.key && now.stateSha256 === e.stateSha256 && now.created === e.created;
  }

  // ------------------------------------------------------------------------------------------------- public API
  /** Loads an entry by key: full verification; on failure the entry is deleted (unless in use elsewhere). opts: {engine, lease (default true),
   *  readOnly (0.37.0 M6.6: a PEEK - full verification, but nothing is written: no lease, no lastUsed / LRU update, an entry that fails
   *  its check is reported and NOT removed, a missing entry stays in the index until a normal get or verify)}. */
  async function get(key, opts) {
    const x = opts || {}, en = ensure(); if (!en.ok) return en;
    if (!validKey(key)) return no(CODES.badRequest, 'key must be 64 hex digits');
    const ro = x.readOnly === true;
    try {
      const d = entryDir(key);
      if (!fs.existsSync(d)) { if (!ro) withIndex((idx) => { delete idx.entries[key]; }); return no(CODES.miss, 'No entry ' + key.slice(0, 12) + '...'); }
      const chk = await checkEntryDir(d, key);
      if (!chk.ok && ro) return Object.assign(chk, { code: chk.code === CODES.incompatible ? CODES.incompatible : CODES.corrupt, key, removed: false, message: chk.message + ' (read-only check: not removed; Verify removes it)' });
      if (!chk.ok) {
        // 0.37.0 Milestone 6.6 (Windows endurance round e4): a folder that could not be removed keeps its index record and is reported
        const busy = held.has(key) || inUse(key), rr = busy ? null : (await removeEntryAsync(key)), removed = !!(rr && rr.ok);
        return Object.assign(chk, { code: chk.code === CODES.incompatible ? CODES.incompatible : CODES.corrupt, key, removed, message: chk.message + (removed ? ' (entry removed)' : busy ? ' (in use: not removed; it is removed once no process holds it)' : ' (not removed: ' + removeWhy(rr.code) + '; a later get or Verify removes it)') },
          removalOf(rr));
      }
      const e = chk.entry;
      if (x.engine && !entryReusable(x.engine, e)) {
        // 0.37.0 M6.6: an entry whose KEY build this engine can reuse but whose history has another build it cannot is refused and KEPT
        // (another engine may reuse it); only a key build the engine cannot reuse removes it, as in Milestone 6.5
        const keyOk = reusable(x.engine, e.keyFields.engineBuild);
        const busy = held.has(key) || inUse(key), rr = ro || keyOk || x.removeIncompatible === false || busy ? null : (await removeEntryAsync(key)), removed = !!(rr && rr.ok);
        return no(CODES.incompatible, 'Entry ' + key.slice(0, 12) + '... was trained by build ' + e.keyFields.engineBuild + ', which engine ' + (x.engine.engineId || '?') + ' (build ' + x.engine.build
          + ') cannot reuse (design 2.4: same build or listed in resultCompatibleWith)' + (buildsOfEntry(e).length > 1 ? ' (builds of its training history: ' + buildsOfEntry(e).join(', ') + ')' : '') + (removed ? ' (entry removed)' : rr ? ' (not removed: ' + removeWhy(rr.code) + '; a later get or Verify removes it)' : ''),
          Object.assign({ key, removed, entryBuild: e.keyFields.engineBuild }, removalOf(rr)));
      }
      if (ro) return { ok: true, key, entry: e, specText: chk.specText, statePath: path.join(d, FILES.state), specPath: path.join(d, FILES.spec), release: () => {}, origin: chk.origin, imported: chk.imported, readOnly: true };
      const release = x.lease === false ? () => {} : acquire(key);
      // 0.37.0 M6.6 (review of round e4): a remover of another process may move the folder away between the check above and the lease
      // (it saw no lease yet). Under the lease the folder can no longer go: if it is gone, or another entry folder of the key was placed
      // meanwhile, the lease is released and the get is a miss (as for an absent entry); a statePath that is gone is never returned.
      if (x.lease !== false && !sameEntryOnDisk(d, e)) {
        release();
        if (!fs.existsSync(d)) withIndex((idx) => { if (!fs.existsSync(d)) delete idx.entries[key]; });
        return no(CODES.miss, 'No entry ' + key.slice(0, 12) + '... (removed or replaced by another process while it was being opened)');
      }
      touch(key);
      return { ok: true, key, entry: e, specText: chk.specText, statePath: path.join(d, FILES.state), specPath: path.join(d, FILES.spec), release, origin: chk.origin, imported: chk.imported };
    } catch (e) { return ioNo(e, 'Store get failed: '); }
  }
  /** Exact lookup by spec + deals for an engine: tries the engine's build, then every build it lists in resultCompatibleWith. */
  async function lookup(q) {
    const x = q || {}, en = ensure(); if (!en.ok) return en;
    if (!x.engine || !HEX16.test(String(x.engine.build))) return no(CODES.badRequest, 'lookup needs an engine with a build');
    const removed = [];
    for (const b of buildsFor(x.engine)) {
      const f = fieldsFromSpec(x.specText, { engineBuild: b, deals: x.deals }); if (!f.ok) return f;
      const k = keyOf(f.fields); if (!k.ok) return k;
      if (!fs.existsSync(entryDir(k.key))) continue;
      const g = await get(k.key, { engine: x.engine, lease: x.lease });
      if (g.ok) return Object.assign(g, { hit: 'exact' });
      removed.push({ key: k.key, code: g.code, message: g.message, removed: g.removed });
    }
    return no(CODES.miss, 'No stored state for this spec and ' + x.deals + ' deals', { removed });
  }
  /** The stored state with the most deals below the target (same spec, streams, seeds; a build the engine can reuse) to resume from. */
  async function findResumable(q) {
    const x = q || {}, en = ensure(); if (!en.ok) return en;
    if (!x.engine) return no(CODES.badRequest, 'findResumable needs an engine');
    const f = fieldsFromSpec(x.specText, { engineBuild: x.engine.build, deals: x.deals }); if (!f.ok) return f;
    const min = isInt(x.minRemainder) ? x.minRemainder : DEFAULTS.minResumeDeals, target = f.fields.deals, removed = [];
    const idx = loadIndex().index;
    const cands = Object.entries(idx.entries).filter(([, s]) => isObj(s.keyFields) && sameExceptDeals(s.keyFields, f.fields) && entryReusable(x.engine, s)
      && s.keyFields.deals < target && target - s.keyFields.deals >= min).sort((a, b) => b[1].keyFields.deals - a[1].keyFields.deals);
    for (const [k] of cands) {
      const g = await get(k, { engine: x.engine, lease: x.lease });
      if (g.ok) return Object.assign(g, { hit: 'resumable', deals: g.entry.keyFields.deals, targetDeals: target });
      removed.push({ key: k, code: g.code, removed: g.removed });
    }
    return no(CODES.miss, 'No stored state to resume from', { removed });
  }
  /** Stores a trained state. q: {specText, deals (the deals TRAINED), engine (identityVerified), statePath, move, stateSha256?, train?, resumed?,
   *  chunks?, upstream?, origin?, protect?}. -> {ok, key, entry, existed, evicted, statePath} */
  async function put(q) {
    const x = q || {}, en = ensure(); if (!en.ok) return en;
    const eng = x.engine;
    if (!eng || !HEX16.test(String(eng.build))) return no(CODES.badRequest, 'put needs an engine with a build');
    if (eng.identityVerified !== true) return no(CODES.unverified, 'Only states of an engine with a verified identity are stored (engine ' + (eng.engineId || '?') + ' is not verified)');
    if (typeof x.statePath !== 'string' || !path.isAbsolute(x.statePath)) return no(CODES.badRequest, 'statePath must be an absolute path');
    const f = fieldsFromSpec(x.specText, { engineBuild: eng.build, deals: x.deals }); if (!f.ok) return f;
    if (f.fields.deals !== x.deals) return no(CODES.dealsMismatch, 'deals ' + x.deals + ' is not a multiple of batchDeals ' + f.fields.batchDeals + ' (pass the deals trained)');
    const k = keyOf(f.fields); if (!k.ok) return k;
    // 0.37.0 Milestone 6.6 (package P): the training history and the mixed-build rule (nothing is written when it refuses)
    // entry.resumed keeps its 6.5 shape {fromKey, fromDeals}; the parent's state SHA-256 (compare: relation) is entry.parentStateSha256
    let hist, resumedRec = x.resumed ? Object.assign({}, x.resumed) : null, parentSha = null;
    if (resumedRec) delete resumedRec.fromStateSha256;
    if (x.resumed && HEX64.test(String(x.resumed.fromStateSha256))) parentSha = x.resumed.fromStateSha256;
    else if (resumedRec && validKey(resumedRec.fromKey)) {
      const pe = readJson(path.join(entryDir(resumedRec.fromKey), FILES.entry));
      if (isObj(pe) && pe.key === resumedRec.fromKey && typeof pe.stateSha256 === 'string') parentSha = pe.stateSha256;
    }
    if (x.history !== undefined && x.history !== null) hist = x.history;
    else if (x.resumed && validKey(x.resumed.fromKey)) {
      const pe = readJson(path.join(entryDir(x.resumed.fromKey), FILES.entry));
      if (!isObj(pe) || pe.key !== x.resumed.fromKey) return no(CODES.badRequest, 'The parent entry ' + String(x.resumed.fromKey).slice(0, 12) + '... of a continued state is not in the store: its history cannot be recorded (pass history)');
      const ph = Array.isArray(pe.history) ? pe.history : [segmentOf(0, 0, pe.keyFields.deals, { build: pe.keyFields.engineBuild, engineVersion: pe.engine && pe.engine.engineVersion, engineId: pe.engine && pe.engine.engineId }, 'trained', null)];
      hist = joinHistory(ph.map((g) => { const c = Object.assign({}, g); delete c.compatibility; return c; }), [segmentOf(0, pe.keyFields.deals, x.deals, eng, 'continued', x.chunks && isInt(x.chunks.count) ? x.chunks.count : null)]);
      if (!Array.isArray(pe.history)) hist[0].note = 'parent entry of Milestone 6.5 (no history recorded): one segment of its build assumed for its ' + pe.keyFields.deals + ' deals';
    } else hist = [segmentOf(0, 0, x.deals, eng, 'trained', x.chunks && isInt(x.chunks.count) ? x.chunks.count : null)];
    const hp = historyProblems(hist, x.deals);
    if (hp.length) return no(CODES.badRequest, 'Invalid training history: ' + hp.join('; '), { problems: hp });
    const jh = judgeHistory(hist, eng);
    if (jh.notReusable.length) return no(CODES.mixedBuilds, 'Refused: the state was trained in part by build(s) ' + jh.notReusable.join(', ') + ', which engine ' + (eng.engineId || '?') + ' (build ' + eng.build
      + ') cannot reuse (design 2.4: mixing engine builds only where resultCompatibleWith allows it); nothing stored', { builds: jh.notReusable });
    const key = k.key, stage = path.join(P.tmp, 'put-' + process.pid + '-' + rnd());
    try {
      fs.mkdirSync(stage, { mode: 0o700 });
      placeFile(x.statePath, path.join(stage, FILES.state), x.move === true);
      fs.writeFileSync(path.join(stage, FILES.spec), x.specText, { mode: 0o600 });
      const h = await hashFile(path.join(stage, FILES.state));
      if (!h.ok) throw new Error('cannot hash the state: ' + h.message);
      if (x.stateSha256 !== undefined && x.stateSha256 !== h.sha256) { fs.rmSync(stage, { recursive: true, force: true }); return no(CODES.corrupt, 'The state SHA-256 ' + h.sha256.slice(0, 12) + '... differs from the training output ' + String(x.stateSha256).slice(0, 12) + '...'); }
      const entry = {
        format: FORMATS.entry, version: STORE_VERSION, key, keyFields: f.fields, stateFile: FILES.state, encoding: 'raw', stateSha256: h.sha256, stateBytes: h.bytes,
        specFile: FILES.spec, specTextSha256: sha256(x.specText), specBytes: Buffer.byteLength(x.specText), created: new Date().toISOString(),
        engine: engineRecord(eng), resultCompatibleWith: (eng.resultCompatibleWith || []).slice(), origin: x.origin || 'trained',
        resumed: resumedRec, parentStateSha256: parentSha, chunks: x.chunks || null, upstream: Array.isArray(x.upstream) ? x.upstream.filter(validKey) : [], train: x.train || null,
        history: jh.history, mixedBuilds: jh.mixed,
        createdBy: { tool: 'analysis/strategy-store.cjs', workbench: WORKBENCH },
      };
      writeAtomic(path.join(stage, FILES.entry), JSON.stringify(entry, null, 1) + '\n');
      const d = entryDir(key);
      if (fs.existsSync(d)) {
        const chk = await checkEntryDir(d, key);
        if (chk.ok && chk.entry.stateSha256 === h.sha256) { fs.rmSync(stage, { recursive: true, force: true }); touch(key); return { ok: true, key, entry: chk.entry, existed: true, evicted: [], statePath: path.join(d, FILES.state) }; }
        if (chk.ok) { fs.rmSync(stage, { recursive: true, force: true }); return no(CODES.conflict, 'Entry ' + key.slice(0, 12) + '... already holds state ' + chk.entry.stateSha256.slice(0, 12) + '..., the new training gave ' + h.sha256.slice(0, 12) + '... (a determinism failure: both kept out of reuse is not possible; the stored one is kept)', { key, storedSha256: chk.entry.stateSha256, newSha256: h.sha256 }); }
        if (held.has(key) || inUse(key)) { fs.rmSync(stage, { recursive: true, force: true }); return no(CODES.inUse, 'Entry ' + key.slice(0, 12) + '... failed its checks but is in use: not replaced now (' + chk.message + ')', { key }); }
        // 0.37.0 Milestone 6.6 (Windows endurance round e4): a damaged entry that cannot be moved away is not replaced (it keeps its record)
        const rr = await removeEntryFilesAsync(key);   // outside the lock: the retry waits asynchronously (as in get, verify, import)
        if (!rr.ok) { fs.rmSync(stage, { recursive: true, force: true }); return no(CODES.io, 'The damaged entry ' + key.slice(0, 12) + '... could not be replaced: ' + removeWhy(rr.code) + ' (' + chk.message + ')', { key, removeCode: rr.code, removeRetries: rr.retries }); }
      }
      // the new folder appears under the index lock (an enforce of another process never takes it for an orphan)
      // (a folder of this key placed by another process since the check above is not renamed onto: it is checked like an existing one)
      let placed = 0;
      const lim = withIndex((idx) => {
        if (fs.existsSync(d)) return null;
        placed = renameRetrySync(stage, d).retries; idx.seq += 1; idx.entries[key] = Object.assign(summaryOf(entry, dirSize(d), idx.seq), { lastUsed: entry.created }); return enforce(idx, [key].concat(x.protect || []));
      });
      if (!lim) {
        fs.rmSync(stage, { recursive: true, force: true });
        const chk = await checkEntryDir(d, key);
        if (chk.ok && chk.entry.stateSha256 === h.sha256) { touch(key); return { ok: true, key, entry: chk.entry, existed: true, evicted: [], statePath: path.join(d, FILES.state) }; }
        if (chk.ok) return no(CODES.conflict, 'Entry ' + key.slice(0, 12) + '... was stored meanwhile with state ' + chk.entry.stateSha256.slice(0, 12) + '..., this training gave ' + h.sha256.slice(0, 12) + '... (a determinism failure; the stored one is kept)', { key, storedSha256: chk.entry.stateSha256, newSha256: h.sha256 });
        return no(CODES.io, 'Entry ' + key.slice(0, 12) + '... appeared meanwhile (another process) and fails its checks: not replaced now (' + chk.message + ')', { key });
      }
      return Object.assign({ ok: true, key, entry, existed: false, evicted: lim.evicted, notRemoved: lim.notRemoved, overLimit: lim.overLimit, statePath: path.join(d, FILES.state) }, placed ? { renameRetries: placed } : {}, lim.discarded.length ? { discarded: lim.discarded } : {});
    } catch (e) {
      try { fs.rmSync(stage, { recursive: true, force: true }); } catch (e2) { /* gone */ }
      return ioNo(e, 'Store put failed: ');
    }
  }
  /** Index summary (no hashing). */
  function list() {
    const en = ensure(); if (!en.ok) return en;
    try {
      const idx = withIndex((ix, rebuilt) => { ix._rebuilt = rebuilt; return ix; }), rebuilt = idx._rebuilt; delete idx._rebuilt;
      const entries = Object.entries(idx.entries).map(([k, s]) => Object.assign({ key: k, inUse: inUse(k) }, s)).sort((a, b) => b.useSeq - a.useSeq);
      let runs = []; try { runs = fs.readdirSync(P.runs).filter((n) => /^[A-Za-z0-9_-]{1,64}$/.test(n)); } catch (e) { /* none */ }
      return { ok: true, dir, limits: limits(), entries, totalBytes: entries.reduce((a, x) => a + x.bytes, 0), runs, runsBytes: dirSize(P.runs), indexRebuilt: rebuilt };
    } catch (e) { return ioNo(e, 'list failed: '); }
  }
  /** Verifies entries (all, or the keys given) with full hashing; removes failures; reconciles the index; sweeps tmp/ and trash/. */
  async function verify(opts) {
    const x = opts || {}, en = ensure(); if (!en.ok) return en;
    const out = { ok: true, checked: 0, good: [], removed: [], kept: [], swept: [] };
    let names = []; try { names = fs.readdirSync(P.entries); } catch (e) { /* none */ }
    for (const n of names) if (!validKey(n)) { const t = path.join(P.trash, 'stray-' + rnd()); try { fs.renameSync(path.join(P.entries, n), t); fs.rmSync(t, { recursive: true, force: true }); out.swept.push('entries/' + n); } catch (e) { /* ignore */ } }
    const keys = Array.isArray(x.keys) && x.keys.length ? x.keys : names.filter(validKey);
    for (const k of keys) {
      if (!validKey(k)) { out.removed.push({ key: k, code: CODES.badRequest, message: 'not a key' }); continue; }
      if (!fs.existsSync(entryDir(k))) { out.removed.push({ key: k, code: CODES.miss, message: 'no such entry' }); continue; }
      out.checked++;
      let chk = await checkEntryDir(entryDir(k), k);
      if (chk.ok && x.engine && !entryReusable(x.engine, chk.entry)) {
        const bs = buildsOfEntry(chk.entry);
        // the keep rule of get (review finding 8): an intact entry whose KEY build the engine can reuse, refused only because of an older
        // history build, is reported as incompatible but KEPT (another engine may reuse it); only a key build the engine cannot reuse removes it
        if (reusable(x.engine, chk.entry.keyFields.engineBuild)) { out.kept.push({ key: k, code: CODES.incompatible, message: 'the builds ' + bs.join(', ') + ' of its training history are not all reusable by ' + x.engine.engineId + ' (intact; its key build is reusable: kept, another engine may reuse it)' }); continue; }
        chk = no(CODES.incompatible, bs.length === 1 ? 'build ' + bs[0] + ' is not reusable by ' + x.engine.engineId : 'the builds ' + bs.join(', ') + ' of its training history are not all reusable by ' + x.engine.engineId);
      }
      if (chk.ok) { out.good.push(k); continue; }
      if (held.has(k) || inUse(k)) { out.kept.push({ key: k, code: chk.code, message: chk.message + ' (in use: not removed)' }); continue; }
      const rr = await removeEntryAsync(k), code = chk.code === CODES.incompatible ? CODES.incompatible : CODES.corrupt;
      if (rr.ok) out.removed.push({ key: k, code, message: chk.message });
      else out.kept.push({ key: k, code, message: chk.message + ' (not removed: ' + removeWhy(rr.code) + ')', removeCode: rr.code });   // Windows endurance round e4
    }
    try {
      withIndex((idx) => {   // reconcile: drop index rows without a folder; add folders missing from the index
        for (const k of Object.keys(idx.entries)) if (!fs.existsSync(entryDir(k))) delete idx.entries[k];
        for (const k of fs.readdirSync(P.entries).filter(validKey)) indexDir(idx, k);
      });
      for (const n of fs.readdirSync(dir)) {   // index.lock.new-<pid>-* / index.lock.stale-<pid>-* of ended processes
        const m = /^index\.lock\.(?:new|stale)-(\d+)-/.exec(n);
        if (m && !pidAlive(Number(m[1]))) { fs.rmSync(path.join(dir, n), { force: true }); out.swept.push(n); }
      }
      for (const base of [P.tmp, P.trash]) for (const n of fs.readdirSync(base)) {
        const pid = Number((/^(?:put|imp|exp)-(\d+)-/.exec(n) || /^[0-9a-f]{64}-(\d+)-/.exec(n) || [])[1]);
        if (pid && pidAlive(pid)) continue;
        fs.rmSync(path.join(base, n), { recursive: true, force: true }); out.swept.push(path.basename(base) + '/' + n);
      }
    } catch (e) { return ioNo(e, 'verify failed: ', out); }
    out.ok = out.removed.length === 0 && out.kept.length === 0;
    return out;
  }
  /** Removes entries: {keys}, {incompatibleWith: [engines]} (no engine of the list can reuse the build), and/or applies limits {maxBytes, maxEntries}. */
  function prune(opts) {
    const x = opts || {}, en = ensure(); if (!en.ok) return en;
    try {
      return withIndex((idx) => {
        const removed = [], skipped = [];
        const drop = (k, why) => {
          if (held.has(k) || inUse(k)) { skipped.push({ key: k, reason: 'in use' }); return; }
          const rr = removeEntry(k, idx);
          if (rr.ok) removed.push({ key: k, reason: why }); else skipped.push({ key: k, reason: 'not removed: ' + removeWhy(rr.code), code: rr.code });   // Windows endurance round e4
        };
        for (const k of x.keys || []) { if (!validKey(k)) skipped.push({ key: k, reason: 'not a key' }); else if (idx.entries[k] || fs.existsSync(entryDir(k))) drop(k, 'requested'); else skipped.push({ key: k, reason: 'no such entry' }); }
        if (Array.isArray(x.incompatibleWith)) for (const [k, s] of Object.entries(idx.entries)) {
          const bs = buildsOfEntry(s), by = x.incompatibleWith.map((e) => e.engineId + ' (' + e.build + ')').join(', ');
          if (!x.incompatibleWith.some((e) => entryReusable(e, s))) drop(k, bs.length === 1 ? 'incompatible: build ' + bs[0] + ' is reusable by none of ' + by
            : 'incompatible: the builds ' + bs.join(', ') + ' of its training history are not all reusable by any of ' + by);
        }
        const lim = enforce(idx, [], { maxBytes: x.maxBytes, maxEntries: x.maxEntries });
        for (const ev of lim.evicted) removed.push({ key: ev.key, reason: 'least recently used (limits)' });
        for (const dz of lim.discarded) removed.push({ key: dz.key, reason: 'unindexed folder without a valid entry.json' });
        return { ok: true, removed, skipped, notRemoved: lim.notRemoved, totalBytes: lim.totalBytes, entries: lim.entries, limits: lim.limits, overLimit: lim.overLimit };
      });
    } catch (e) { return ioNo(e, 'prune failed: '); }
  }
  /** Sets the stored limits (STORE.json) and applies them. */
  function setLimits(l) {
    const en = ensure(); if (!en.ok) return en;
    const x = l || {}, bad = ['maxBytes', 'maxEntries'].filter((k) => x[k] !== undefined && !(isInt(x[k]) && x[k] > 0));
    if (bad.length) return no(CODES.badRequest, bad.join(', ') + ' must be whole numbers > 0');
    try {
      const s = readJson(P.store); s.limits = Object.assign({}, s.limits, Object.fromEntries(Object.entries(x).filter(([k, v]) => ['maxBytes', 'maxEntries'].includes(k) && v !== undefined)));
      writeAtomic(P.store, JSON.stringify(s, null, 1) + '\n');
      return Object.assign(prune({}), { limitsSet: s.limits });
    } catch (e) { return ioNo(e, 'setLimits failed: '); }
  }

  // ------------------------------------------------------------------------------------------------- bundles
  /** Exports entries (all, or keys) to a NEW folder out (ending .emstore). Every entry is verified first. */
  async function exportBundle(out, opts) {
    const x = opts || {}, en = ensure(); if (!en.ok) return en;
    if (typeof out !== 'string' || !path.isAbsolute(out) || !out.endsWith(FILES.bundleExt)) return no(CODES.badRequest, 'The bundle must be an absolute path ending ' + FILES.bundleExt);
    if (fs.existsSync(out)) return no(CODES.bundleExists, out + ' exists already');
    if (MB.isInside(out, dir) || MB.isInside(dir, out)) return no(CODES.badRequest, 'The bundle must be outside the store');
    const keys = Array.isArray(x.keys) && x.keys.length ? x.keys : fs.readdirSync(P.entries).filter(validKey).sort();
    const tmpOut = out + '.tmp-' + process.pid + '-' + rnd(), files = [], ents = [], idx = { format: FORMATS.index, version: STORE_VERSION, seq: 0, entries: {} }, releases = [];
    try {
      for (const k of keys) {
        const g = await get(k, { engine: x.engine });
        if (!g.ok) return no(g.code, 'Export refused: entry ' + String(k).slice(0, 12) + '...: ' + g.message, { key: k });
        releases.push(g.release);
      }
      fs.mkdirSync(path.join(tmpOut, FILES.entries), { recursive: true, mode: 0o700 });
      for (const k of keys) {
        const dd = path.join(tmpOut, FILES.entries, k); fs.mkdirSync(dd);
        for (const n of [FILES.state, FILES.spec, FILES.entry]) {
          fs.copyFileSync(path.join(entryDir(k), n), path.join(dd, n));
          const h = await hashFile(path.join(dd, n)); if (!h.ok) throw new Error('cannot hash the copy of ' + n);
          files.push({ path: FILES.entries + '/' + k + '/' + n, sha256: h.sha256, bytes: h.bytes });
        }
        const e = readJson(path.join(dd, FILES.entry)); ents.push({ key: k, deals: e.keyFields.deals, engineBuild: e.keyFields.engineBuild, stateSha256: e.stateSha256 });
        idx.entries[k] = summaryOf(e, dirSize(dd), 0);
      }
      const it = JSON.stringify(idx, null, 1) + '\n'; fs.writeFileSync(path.join(tmpOut, FILES.index), it);
      files.push({ path: FILES.index, sha256: sha256(it), bytes: Buffer.byteLength(it) });
      const man = JSON.stringify({ format: FORMATS.bundle, version: STORE_VERSION, created: new Date().toISOString(), createdBy: { tool: 'analysis/strategy-store.cjs', workbench: WORKBENCH },
        entries: ents, files: files.sort((a, b) => a.path.localeCompare(b.path)) }, null, 1) + '\n';
      fs.writeFileSync(path.join(tmpOut, FILES.manifest), man);
      fs.writeFileSync(path.join(tmpOut, FILES.manifestSha), sha256(man) + '  ' + FILES.manifest + '\n');
      fs.renameSync(tmpOut, out);
      return { ok: true, bundle: out, entries: ents, files: files.length, manifestSha256: sha256(man), bytes: dirSize(out) };
    } catch (e) {
      try { fs.rmSync(tmpOut, { recursive: true, force: true }); } catch (e2) { /* gone */ }
      return no(CODES.io, 'Export failed: ' + msgOf(e));
    } finally { for (const r of releases) r(); }
  }
  /** Verifies a bundle completely (no copy). {ok, manifest, entries} or {ok:false, code:'bundle-invalid', problems}. */
  async function checkBundle(bundle, opts) {
    const x = opts || {}, problems = [];
    if (typeof bundle !== 'string' || !path.isAbsolute(bundle)) return no(CODES.badRequest, 'The bundle must be an absolute path');
    let st; try { st = fs.lstatSync(bundle); } catch (e) { return no(CODES.bundleInvalid, 'Cannot read the bundle: ' + msgOf(e), { problems: ['unreadable'] }); }
    if (!st.isDirectory()) return no(CODES.bundleInvalid, 'The bundle is not a folder', { problems: ['not a folder'] });
    let manText; try { manText = fs.readFileSync(path.join(bundle, FILES.manifest), 'utf8'); } catch (e) { return no(CODES.bundleInvalid, 'MANIFEST.json missing', { problems: ['MANIFEST.json missing'] }); }
    let shaLine = ''; try { shaLine = fs.readFileSync(path.join(bundle, FILES.manifestSha), 'utf8'); } catch (e) { problems.push('MANIFEST.json.sha256 missing'); }
    if (shaLine && shaLine !== sha256(manText) + '  ' + FILES.manifest + '\n') problems.push('MANIFEST.json does not match MANIFEST.json.sha256');
    let man; try { man = JSON.parse(manText); } catch (e) { problems.push('MANIFEST.json is not JSON'); }
    if (!isObj(man) || man.format !== FORMATS.bundle || man.version !== STORE_VERSION || !Array.isArray(man.files) || !Array.isArray(man.entries)) { problems.push('MANIFEST.json has another format'); return no(CODES.bundleInvalid, 'Bundle refused: ' + problems.join('; '), { problems }); }
    // every file on disk is listed (no symlink, nothing extra); every listed file matches
    const onDisk = [];
    const walk = (rel) => { for (const e of fs.readdirSync(path.join(bundle, rel), { withFileTypes: true })) { const r = rel ? rel + '/' + e.name : e.name; if (e.isSymbolicLink()) problems.push(r + ' is a link'); else if (e.isDirectory()) walk(r); else if (e.isFile()) onDisk.push(r); else problems.push(r + ' is not a file'); } };
    try { walk(''); } catch (e) { problems.push('cannot list the bundle: ' + msgOf(e)); }
    const listed = new Map();
    for (const f of man.files) {
      if (!isObj(f) || !EM.safeRel(f.path) || !(typeof f.sha256 === 'string' && HEX64.test(f.sha256)) || !isInt(f.bytes)) { problems.push('bad file entry ' + JSON.stringify(f).slice(0, 80)); continue; }
      if (listed.has(f.path)) problems.push('listed twice: ' + f.path); listed.set(f.path, f);
      if (!/^(index\.json|entries\/[0-9a-f]{64}\/(state\.bin|spec\.json|entry\.json))$/.test(f.path)) problems.push('unexpected path ' + f.path);
    }
    for (const r of onDisk) if (r !== FILES.manifest && r !== FILES.manifestSha && !listed.has(r)) problems.push('file not in the manifest: ' + r);
    for (const [r, f] of listed) {
      if (!onDisk.includes(r)) { problems.push('missing ' + r); continue; }
      const h = await hashFile(path.join(bundle, r));
      if (!h.ok || h.bytes !== f.bytes || h.sha256 !== f.sha256) problems.push(r + ': size or SHA-256 differs from the manifest');
    }
    const ents = [];
    for (const me of man.entries) {
      if (!isObj(me) || !validKey(me.key)) { problems.push('bad manifest entry'); continue; }
      for (const n of [FILES.state, FILES.spec, FILES.entry]) if (!listed.has(FILES.entries + '/' + me.key + '/' + n)) problems.push('entry ' + me.key.slice(0, 12) + '... lacks ' + n);
      const chk = await checkEntryDir(path.join(bundle, FILES.entries, me.key), me.key);
      if (!chk.ok) { problems.push('entry ' + me.key.slice(0, 12) + '...: ' + chk.message); continue; }
      if (chk.entry.stateSha256 !== me.stateSha256 || chk.entry.keyFields.deals !== me.deals || chk.entry.keyFields.engineBuild !== me.engineBuild) problems.push('entry ' + me.key.slice(0, 12) + '... disagrees with the manifest');
      ents.push({ key: me.key, entry: chk.entry, compatible: x.engine ? entryReusable(x.engine, chk.entry) : null });
    }
    const keyDirs = new Set(onDisk.filter((r) => r.startsWith(FILES.entries + '/')).map((r) => r.split('/')[1]));
    for (const k of keyDirs) if (!man.entries.some((e) => isObj(e) && e.key === k)) problems.push('entry folder ' + k.slice(0, 12) + '... not named in the manifest entries');
    if (problems.length) return no(CODES.bundleInvalid, 'Bundle refused: ' + problems.slice(0, 6).join('; ') + (problems.length > 6 ? ' (+' + (problems.length - 6) + ')' : ''), { problems });
    return { ok: true, manifest: man, manifestSha256: sha256(manText), entries: ents };
  }
  /** Imports a bundle: verifies everything first; with opts.engine, entries the engine cannot reuse are skipped (cache-incompatible) unless opts.all. */
  async function importBundle(bundle, opts) {
    const x = opts || {}, en = ensure(); if (!en.ok) return en;
    const cb = await checkBundle(bundle, x); if (!cb.ok) return cb;
    const imported = [], existed = [], skipped = [];
    try {
      for (const it of cb.entries) {
        if (x.engine && !it.compatible && !x.all) { skipped.push({ key: it.key, code: CODES.incompatible, build: it.entry.keyFields.engineBuild }); continue; }
        const d = entryDir(it.key);
        if (fs.existsSync(d)) {
          const chk = await checkEntryDir(d, it.key); if (chk.ok) { existed.push(it.key); continue; }
          // 0.37.0 Milestone 6.6 (Windows endurance round e4): a damaged entry that cannot be moved away is not overwritten
          const rr = await removeEntryAsync(it.key);
          if (!rr.ok) { skipped.push({ key: it.key, code: CODES.io, removeCode: rr.code, build: it.entry.keyFields.engineBuild, message: 'the damaged stored entry could not be removed: ' + removeWhy(rr.code) }); continue; }
        }
        const stage = path.join(P.tmp, 'imp-' + process.pid + '-' + rnd()); fs.mkdirSync(stage, { mode: 0o700 });
        for (const n of [FILES.state, FILES.spec, FILES.entry]) fs.copyFileSync(path.join(bundle, FILES.entries, it.key, n), path.join(stage, n));
        // durable provenance: the entry.json of the bundle is kept as it is (its engine record describes the PRODUCING machine)
        const at = new Date().toISOString();
        writeAtomic(path.join(stage, FILES.imported), JSON.stringify({ format: FORMATS.imported, version: STORE_VERSION, key: it.key, importedAt: at, bundleManifestSha256: cb.manifestSha256,
          entryJsonSha256: sha256(fs.readFileSync(path.join(stage, FILES.entry))), sourceOrigin: it.entry.origin || 'trained', sourceEngine: it.entry.engine || null,
          identityVerifiedHere: false, importedBy: { tool: 'analysis/strategy-store.cjs', workbench: WORKBENCH } }, null, 1) + '\n');
        const again = await checkEntryDir(stage, it.key);   // the copy is checked again before it becomes visible
        if (!again.ok || again.origin !== 'imported') { fs.rmSync(stage, { recursive: true, force: true }); return no(CODES.io, 'The copy of ' + it.key.slice(0, 12) + '... failed its check: ' + (again.message || 'provenance'), { imported }); }
        const placed = withIndex((idx) => { if (fs.existsSync(d)) return false; renameRetrySync(stage, d); idx.seq += 1; idx.entries[it.key] = Object.assign(summaryOf(again.entry, dirSize(d), idx.seq, 'imported'), { lastUsed: at }); return true; });
        if (!placed) {   // placed by another process since the check above: checked like an existing one, never renamed onto
          fs.rmSync(stage, { recursive: true, force: true });
          const now = await checkEntryDir(d, it.key);
          if (now.ok) existed.push(it.key); else skipped.push({ key: it.key, code: CODES.io, build: it.entry.keyFields.engineBuild, message: 'an entry of this key appeared meanwhile and fails its checks: ' + now.message });
          continue;
        }
        imported.push(it.key);
      }
      const lim = withIndex((idx) => enforce(idx, imported.concat(existed)));
      return { ok: true, imported, existed, skipped, evicted: lim.evicted, notRemoved: lim.notRemoved, overLimit: lim.overLimit, manifestSha256: cb.manifestSha256 };
    } catch (e) { return ioNo(e, 'Import failed: ', { imported }); }
  }
  /** 0.37.0 Milestone 6.6 (package P): read-only comparison of two entries (no lease, no LRU update, nothing removed). opts: {engine}.
   *  Each side is fully verified (state SHA-256 re-hashed). relation: 'same-state' | 'a-is-intermediate-of-b' | 'b-is-intermediate-of-a'
   *  (the earlier state's SHA-256 is recorded in the other's training at the same deal count: a chunk state, or the stored state it was
   *  continued from) | 'unrelated' (no such record; NOT a proof that the trainings differ) | null (a side failed its check). */
  async function compare(a, b, opts) {
    const x = opts || {}, en = ensure(); if (!en.ok) return en;
    if (!validKey(a) || !validKey(b)) return no(CODES.badRequest, 'a and b must be 64-hex-digit state keys');
    const side = async (k) => {
      const g = await get(k, { readOnly: true });
      if (!g.ok) return { key: k, ok: false, code: g.code, message: g.message };
      const e = g.entry, bld = e.keyFields.engineBuild;
      return { key: k, ok: true, keyFields: e.keyFields, stateSha256: e.stateSha256, stateBytes: e.stateBytes, specTextSha256: e.specTextSha256, created: e.created, origin: g.origin || e.origin || 'trained',
        engine: e.engine || null, train: e.train || null, history: Array.isArray(e.history) ? e.history : null, historyNote: Array.isArray(e.history) ? null : 'no training history recorded (an entry of Milestone 6.5)',
        mixedBuilds: e.mixedBuilds === true, resumed: e.resumed || null, parentStateSha256: e.parentStateSha256 || null, chunkStates: e.chunks && Array.isArray(e.chunks.chunks) ? e.chunks.chunks.map((c) => ({ totalDeals: c.totalDeals, stateSha256: c.stateSha256 })) : [],
        reusableByEngine: x.engine ? entryReusable(x.engine, e) : null, builds: buildsOfEntry(e), keyBuild: bld };
    };
    const A = await side(a), B = await side(b), both = A.ok && B.ok;
    const fields = both ? [...new Set(Object.keys(A.keyFields).concat(Object.keys(B.keyFields)))].sort().filter((k) => JSON.stringify(A.keyFields[k]) !== JSON.stringify(B.keyFields[k])) : [];
    const inter = (lo, hi) => sameExceptDeals(lo.keyFields, hi.keyFields) && lo.keyFields.deals < hi.keyFields.deals
      && (hi.chunkStates.some((c) => c.totalDeals === lo.keyFields.deals && c.stateSha256 === lo.stateSha256)
        || !!(hi.resumed && hi.resumed.fromDeals === lo.keyFields.deals && hi.parentStateSha256 === lo.stateSha256));
    const relation = !both ? null : A.stateSha256 === B.stateSha256 ? 'same-state' : inter(A, B) ? 'a-is-intermediate-of-b' : inter(B, A) ? 'b-is-intermediate-of-a' : 'unrelated';
    for (const s of [A, B]) delete s.chunkStates;
    return { ok: true, a: A, b: B, keyFieldsDiffering: fields, sameSpec: both ? A.keyFields.specSha256 === B.keyFields.specSha256 : null, statesIdentical: both ? A.stateSha256 === B.stateSha256 : null, relation,
      note: 'metadata of the two stored states (key fields, state SHA-256 re-hashed now, origin, engine, training history); the strategies themselves are compared through two results of the same decision (7.7)' };
  }
  function remove(key) {
    const en = ensure(); if (!en.ok) return en;
    if (!validKey(key)) return no(CODES.badRequest, 'key must be 64 hex digits');
    if (held.has(key) || inUse(key)) return no(CODES.inUse, 'Entry ' + key.slice(0, 12) + '... is in use');
    try {
      const rr = removeEntry(key);   // Windows endurance round e4: a folder that stays keeps its index record
      return rr.ok ? { ok: true, key } : no(CODES.io, 'Entry ' + key.slice(0, 12) + '... could not be removed: ' + removeWhy(rr.code) + ' (kept in the index)', { key, removeCode: rr.code, removeRetries: rr.retries });
    } catch (e) { return ioNo(e, 'remove failed: '); }
  }

  return Object.freeze({
    dir, problem, paths: P ? Object.freeze(Object.assign({}, P)) : null, ensure, limits: () => (ensure().ok ? limits() : null),
    get, lookup, findResumable, put, list, verify, prune, setLimits, remove, inUse: (k) => validKey(k) && (held.has(k) || inUse(k)), acquire: (k) => (validKey(k) ? acquire(k) : null),
    exportBundle, checkBundle, importBundle, compare,
  });
}

/** The linked analyzer's hook (analysis/linked-analyzer.cjs opts.store): get / put by key fields.
 *   get({specText, deals, engine}) -> {ok:true, hit:'exact', key, statePath, train, release} | {ok:true, hit:'resumable', key, deals, statePath, release}
 *                                     | {ok:false, code} (a miss, or an entry that failed its checks and was removed)
 *   put({specText, deals, engine, statePath, train, resumedFrom, upstream}) -> {ok, key, code?, fatal?}
 *     (the state is COPIED: the analyzer keeps using its own file; fatal when a resumed training did not reach the deals asked)
 * opts: {resume (default true): resume a smaller stored state to the deals asked}. */
function analysisHook(store, opts) {
  const o = opts || {};
  return Object.freeze({
    store,
    async get(q) {
      const x = q || {};
      const g = await store.lookup({ specText: x.specText, deals: x.deals, engine: x.engine });
      if (g.ok) {
        const t = g.entry.train || {};
        return { ok: true, hit: 'exact', key: g.key, statePath: g.statePath, release: g.release, deals: g.entry.keyFields.deals, origin: g.origin, entryBuild: g.entry.keyFields.engineBuild,
          stored: { threadsRequested: t.threadsRequested === undefined ? null : t.threadsRequested, threadsUsed: t.threadsUsed === undefined ? null : t.threadsUsed, wallSeconds: t.wallSeconds === undefined ? null : t.wallSeconds,
            peakRssMiB: t.peakRssMiB === undefined ? null : t.peakRssMiB, created: g.entry.created || null, importedAt: g.imported ? g.imported.importedAt : null },
          train: { stateSha256: g.entry.stateSha256, stateBytes: g.entry.stateBytes, totalDeals: g.entry.keyFields.deals, totalIterations: t.totalIterations === undefined ? null : t.totalIterations,
            threadsUsed: t.threadsUsed === undefined ? null : t.threadsUsed, wallSeconds: t.wallSeconds === undefined ? null : t.wallSeconds, peakRssMiB: t.peakRssMiB === undefined ? null : t.peakRssMiB,
            info: { rows: t.rows === undefined ? null : t.rows, states: t.states === undefined ? null : t.states, tableMiB: t.tableMiB === undefined ? null : t.tableMiB } } };
      }
      if (o.resume === false || ![CODES.miss].includes(g.code)) return g;
      const r = await store.findResumable({ specText: x.specText, deals: x.deals, engine: x.engine });
      return r.ok ? { ok: true, hit: 'resumable', key: r.key, deals: r.deals, statePath: r.statePath, release: r.release, origin: r.origin, entryBuild: r.entry.keyFields.engineBuild } : g;
    },
    async put(q) {
      const x = q || {}, t = x.train || {}, info = t.info || {};
      const f = fieldsFromSpec(x.specText, { engineBuild: x.engine && x.engine.build, deals: x.deals });
      if (!f.ok) return f;
      if (t.totalDeals !== f.fields.deals) return no(CODES.dealsMismatch, 'The training reports ' + t.totalDeals + ' deals, expected ' + f.fields.deals, { fatal: !!x.resumedFrom });
      const p = await store.put({ specText: x.specText, deals: t.totalDeals, engine: x.engine, statePath: x.statePath, move: false, stateSha256: t.stateSha256, upstream: x.upstream,
        resumed: x.resumedFrom ? { fromKey: x.resumedFrom.key, fromDeals: x.resumedFrom.deals } : null,
        train: { totalIterations: t.totalIterations, threadsUsed: t.threadsUsed, threadsRequested: x.threads === undefined ? null : x.threads, wallSeconds: t.wallSeconds, peakRssMiB: t.peakRssMiB,
          rows: info.rows, states: info.states, tableMiB: info.tableMiB, memMiB: x.memMiB === undefined ? null : x.memMiB } });
      return p.ok ? { ok: true, key: p.key, existed: p.existed, evicted: p.evicted } : p;
    },
  });
}

module.exports = Object.freeze({ STORE_VERSION, STORE_DIR_NAME, FORMATS, FILES, DEFAULTS, CODES, KEY_FIELDS, RENAME_RETRY_CODES, REMOVE_RETRY_DELAYS_MS, canonicalJson, fieldsFromSpec, keyOf, checkEntryDir, hashFile, createStore, analysisHook, pidAlive, procIdentity, selfOwner, writeAtomic,
  historyProblems, historyConsistency, segmentOf, joinHistory, judgeHistory, buildsOfEntry, entryReusable });
