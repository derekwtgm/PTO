'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.5: the ENGINE MANAGER (Node only, offline analysis; design 2.3 and 2.4).
 *
 * Engines are data, not code: each engine folder solvers/<engineId>/ (or <data dir>/engines/<engineId>/ for an engine installed while
 * the package folder is read-only) holds ENGINE-MANIFEST.json. An engine is USABLE only when
 *   1. the SHA-256 of its manifest file is in the trust store (solvers/TRUSTED-ENGINES.json shipped with the Workbench, plus entries the
 *      user added explicitly by install() from a trust file they chose: <data dir>/TRUSTED-ENGINES.user.json) and the trust entry agrees
 *      with the manifest (engineId, build, platform, apiVersion, program SHA-256)                              else engine-untrusted
 *   2. every listed file has the listed size and SHA-256 (paths stay inside the folder)                        else engine-file-mismatch
 *   3. the manifest platform is this computer's platform (checked before anything is started)                 else engine-platform-mismatch
 *   4. `program --build-id` (through analysis/mwcli-bridge.cjs, with a timeout) runs                           else engine-not-runnable
 *      and prints EightMaxBuild=<manifest build>                                                               else engine-build-mismatch
 *   5. capabilities: apiVersion 1.x engines answer `--capabilities` (format, apiVersion = manifest, major 1, build, platform,
 *      resultCompatibleWith = manifest); apiVersion null is accepted only for a known legacy build (built-in profiles: 5.35
 *      2e68f567199245a4, 5.1 7d08acc7eb4577ee)                                                                else engine-api-incompatible
 *      (a crash, a signal, a hang killed by the timeout or too much output of --capabilities is engine-not-runnable)
 * Rejected engines are listed with the code and the reason and are never used. Nothing is ever started before checks 1 to 3 passed.
 *
 * Selection (outside the package): <data dir>/engine-selection.json {selected, previous, history}; data dir = env EIGHTMAX_WB_DATA, else
 * %LOCALAPPDATA%\EightMax-Test-Workbench (Windows), $XDG_DATA_HOME/EightMax-Test-Workbench or ~/.local/share/EightMax-Test-Workbench.
 * A data dir inside the application folder is refused. Default (nothing selected) = the newest usable engine with status supported, else
 * the newest usable legacy engine (a rollback engine is used only when selected). A selected engine that fails verification is reported
 * (engine-selected-rejected) and NOT replaced by another engine silently.
 *
 * Development override (Linux CI, never on Windows): env EIGHTMAX_M65_MWCLI = absolute path of a solver program. It is not in the trust
 * store; it still must pass --build-id and capabilities (legacy profile by build, else --capabilities 1.x). Its engine and every result
 * made with it carry label 'dev-override'. identityVerified is true only when its SHA-256 is pinned: the 5.35 Linux reproducible build,
 * a programSha256 of the trust store, or env EIGHTMAX_M65_MWCLI_SHA256 (a mismatch with that env value is engine-file-mismatch).
 *
 * Feature use (design 2.3): engine.ranges() asks --ranges when the capabilities list it, else one --node call per seat (5.35), and
 * returns the same eightmax-ranges document either way. An invalid or missing shipped trust store trusts nothing (no user entry either).
 * Processes: started ONLY through analysis/mwcli-bridge.cjs (create().run / .node / .ranges / .hardware), argument arrays, no
 * shell, timeouts that kill the process tree. Every exported function returns or resolves an object and never throws. */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto');
const MB = require('./mwcli-bridge.cjs'), SI = require('./solver-identity.cjs');

const MANAGER_VERSION = 1, ENGINE_API = 1;
const APP_ROOT = path.resolve(__dirname, '..');
const SOLVERS_DIR = 'solvers', MANIFEST_FILE = 'ENGINE-MANIFEST.json', TRUST_FILE = 'solvers/TRUSTED-ENGINES.json';
const DATA_DIR_NAME = 'EightMax-Test-Workbench', SELECTION_FILE = 'engine-selection.json', USER_TRUST_FILE = 'TRUSTED-ENGINES.user.json', USER_ENGINES_DIR = 'engines';
const ENV = Object.freeze({ data: 'EIGHTMAX_WB_DATA', dev: 'EIGHTMAX_M65_MWCLI', devSha: 'EIGHTMAX_M65_MWCLI_SHA256' });
const FORMATS = Object.freeze({ manifest: 'eightmax-engine-manifest', trust: 'eightmax-trusted-engines', selection: 'eightmax-engine-selection', capabilities: 'eightmax-solver-capabilities' });
const STATUSES = Object.freeze(['supported', 'rollback', 'legacy']);
const PLATFORMS = Object.freeze(['windows-x64', 'linux-x64', 'windows-arm64', 'linux-arm64', 'darwin-x64', 'darwin-arm64']);
const DEV_OVERRIDE_ID = 'dev-override', DEV_LABEL = 'dev-override';
const CODES = Object.freeze({
  // rejection codes (design 2.3)
  untrusted: 'engine-untrusted', fileMismatch: 'engine-file-mismatch', buildMismatch: 'engine-build-mismatch', apiIncompatible: 'engine-api-incompatible',
  notRunnable: 'engine-not-runnable', platformMismatch: 'engine-platform-mismatch',
  // manager codes
  duplicate: 'engine-duplicate', unknown: 'engine-unknown', noneUsable: 'engine-none-usable', selectedRejected: 'engine-selected-rejected', featureMissing: 'engine-feature-missing',
  noPrevious: 'engine-no-previous', dataDir: 'engine-data-dir-refused', selectionWrite: 'engine-selection-write-failed', notSelectable: 'engine-not-selectable',
  installExists: 'engine-already-installed', installFailed: 'engine-install-failed', trustFile: 'engine-trust-file-invalid', badRequest: 'engine-bad-request',
});
const REJECTION_CODES = Object.freeze([CODES.untrusted, CODES.fileMismatch, CODES.buildMismatch, CODES.apiIncompatible, CODES.notRunnable, CODES.platformMismatch, CODES.duplicate]);
const DEFAULTS = Object.freeze({ buildIdTimeoutMs: 10000, capabilitiesTimeoutMs: 10000, hardwareTimeoutMs: 20000, historyMax: 50, probeMaxStdoutBytes: 1024 * 1024 });
const HEX16 = /^[0-9a-f]{16}$/, HEX64 = /^[0-9a-f]{64}$/, SEMVER = /^(\d+)\.(\d+)\.(\d+)$/, ENGINE_ID = /^[a-z0-9][a-z0-9.-]{0,63}$/;

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isInt = (v) => Number.isSafeInteger(v);
const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');
const msgOf = (e) => (e && e.message ? e.message : String(e));
const no = (code, message, extra) => Object.assign({ ok: false, code, message: String(message || code) }, extra || {});
const deepFreeze = (o) => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); for (const v of Object.values(o)) deepFreeze(v); } return o; };
const clone = (o) => JSON.parse(JSON.stringify(o));

// ----------------------------------------------------------------------------------------------------------- legacy profiles
// Built-in capability profiles of engines that have no --capabilities verb (design 2.3). The verb lists are the usage lists of the
// programs (5.35: notes A verbs535.txt, 46 verbs; 5.1: verbs51.txt, 21 verbs) plus 'train' (the positional training form).
const VERBS_51 = ['--build-id', '--compare', '--compress', '--continuation-suite', '--cuda-info', '--decompress', '--equity', '--ev', '--gain', '--ieee', '--ieee-sweep',
  '--ieee-verify', '--monitor', '--node', '--restore', '--selftest47', '--selftest48', '--selftest49', '--session', '--state-info', '--verify'];
const VERBS_535 = VERBS_51.concat(['--estimator-check', '--memory523', '--offtree', '--opencl-info', '--response', '--satfield', '--selftest510', '--selftest511', '--selftest512',
  '--selftest513', '--selftest514', '--selftest515', '--selftest516', '--selftest517', '--selftest518', '--selftest520', '--selftest57', '--selftest571', '--selftest58',
  '--selftest59', '--streams511', '--streams59', '--study', '--tour515', '--translate']).sort();
const LEGACY_PROFILES = deepFreeze({
  '2e68f567199245a4': {
    format: FORMATS.capabilities, apiVersion: null, engine: 'EightMax', version: '5.35', build: '2e68f567199245a4', resultCompatibleWith: [],
    profileSource: 'built-in legacy profile (Workbench 0.37.0 M6.5): the 5.35 usage verb list; spec protocols 1, 3, 4, 5 as mw.cpp parseRules of 5.35 accepts them; no --capabilities, --ranges or --hardware; reservedTables false',
    protocols: { spec: [1, 3, 4, 5] }, verbs: ['train'].concat(VERBS_535),
    features: { preflopRoot: true, postflopRoot: true, weightedRanges: true, maxSeats: 8, actionStreams: ['shared', 'deal'], trainingStreams: ['default', 'philox64'],
      abstractions: ['exact', 'compact', 'detailed', 'ranked'], gainMethods: ['exact', 'sampled', 'restricted', 'exact-hu'], evMethods: ['auto', 'exact', 'sampled'],
      reservedTables: false, rangesVerb: false, hardwareVerb: false, icm: true },
    limits: { maxSizesPerList: 5, maxCap: 8, maxActionsPerNode: 8, maxDealsDefaultStream: 10000000 },
  },
  '7d08acc7eb4577ee': {
    format: FORMATS.capabilities, apiVersion: null, engine: 'EightMax', version: '5.1', build: '7d08acc7eb4577ee', resultCompatibleWith: [],
    profileSource: 'built-in legacy profile (Workbench 0.37.0 M6.5): the 5.1 usage verb list (rollback engine of the 6.3 tools); spec protocols 1, 3, 4 as mw.cpp parseRules of 5.1 (native/source/mw.cpp) accepts them; no --capabilities, --ranges or --hardware',
    protocols: { spec: [1, 3, 4] }, verbs: ['train'].concat(VERBS_51),
    features: { preflopRoot: true, maxSeats: 8, reservedTables: false, rangesVerb: false, hardwareVerb: false },
    limits: {},
  },
});

// feature names for engine.has(name): verbs, booleans and list members of the capabilities
const VERB_FEATURES = Object.freeze({ ranges: '--ranges', hardware: '--hardware', capabilities: '--capabilities', buildId: '--build-id', node: '--node', ev: '--ev', gain: '--gain',
  train: 'train', stateInfo: '--state-info', compress: '--compress', offtree: '--offtree', equity: '--equity', cudaInfo: '--cuda-info', openclInfo: '--opencl-info', verify: '--verify' });
const BOOL_FEATURES = Object.freeze(['preflopRoot', 'postflopRoot', 'weightedRanges', 'reservedTables', 'rangesVerb', 'hardwareVerb', 'icm']);
const LIST_PREFIX = Object.freeze({ abstraction: 'abstractions', gain: 'gainMethods', ev: 'evMethods', actionStream: 'actionStreams', trainingStream: 'trainingStreams' });

/** {known, has, detail} of one feature name for a capabilities object. */
function featureOf(caps, name) {
  const c = isObj(caps) ? caps : {}, f = isObj(c.features) ? c.features : {}, verbs = Array.isArray(c.verbs) ? c.verbs : [];
  if (typeof name !== 'string' || !name) return { known: false, has: false, detail: 'not a feature name' };
  if (VERB_FEATURES[name]) {
    const v = VERB_FEATURES[name], has = verbs.includes(v) && !(name === 'ranges' && f.rangesVerb === false) && !(name === 'hardware' && f.hardwareVerb === false);
    return { known: true, has, detail: 'verb ' + v };
  }
  if (BOOL_FEATURES.includes(name)) return { known: true, has: f[name] === true, detail: 'features.' + name };
  if (name === 'dealStreams') return { known: true, has: Array.isArray(f.actionStreams) && f.actionStreams.includes('deal'), detail: 'features.actionStreams deal' };
  if (name === 'philox64') return { known: true, has: Array.isArray(f.trainingStreams) && f.trainingStreams.includes('philox64'), detail: 'features.trainingStreams philox64' };
  if (name === 'cash') return { known: true, has: isObj(f.cash), detail: 'features.cash' };
  // design addendum A 7.1: the heads-up DCFR verbs of 5.36 (capabilities.huSolver); 5.35 has none
  if (name === 'huSolver') return { known: true, has: isObj(c.huSolver) && Array.isArray(c.huSolver.verbs) && c.huSolver.verbs.includes('--hu-solve'), detail: 'capabilities.huSolver' };
  let m = /^spec:(\d+)$/.exec(name);
  if (m) return { known: true, has: !!(isObj(c.protocols) && Array.isArray(c.protocols.spec) && c.protocols.spec.includes(Number(m[1]))), detail: 'protocols.spec ' + m[1] };
  m = /^maxSeats:(\d+)$/.exec(name);
  if (m) return { known: true, has: isInt(f.maxSeats) && f.maxSeats >= Number(m[1]), detail: 'features.maxSeats >= ' + m[1] };
  m = /^([a-zA-Z]+):([a-z0-9-]+)$/.exec(name);
  if (m && LIST_PREFIX[m[1]]) { const l = f[LIST_PREFIX[m[1]]]; return { known: true, has: Array.isArray(l) && l.includes(m[2]), detail: 'features.' + LIST_PREFIX[m[1]] + ' ' + m[2] }; }
  return { known: false, has: false, detail: 'unknown feature name' };
}
/** Compatibility of a capabilities object with a requested feature set: {ok, code?, missing[], unknown[]}. */
function compatibility(caps, features) {
  const want = Array.isArray(features) ? features : [], missing = [], unknown = [];
  for (const n of want) { const x = featureOf(caps, n); if (!x.known) unknown.push(n); else if (!x.has) missing.push(n); }
  const ok = !missing.length && !unknown.length;
  return ok ? { ok: true, missing, unknown } : { ok: false, code: CODES.featureMissing, message: 'The engine lacks ' + missing.concat(unknown.map((u) => u + ' (unknown feature)')).join(', '), missing, unknown };
}

// ----------------------------------------------------------------------------------------------------------- small helpers
function hostPlatform(platform, arch) {
  const p = platform || process.platform, a = arch || process.arch;
  const os2 = p === 'win32' ? 'windows' : p;
  return os2 + '-' + (a === 'x64' ? 'x64' : a === 'arm64' ? 'arm64' : a);
}
function versionCompare(a, b) {
  const x = String(a || '').split('.').map(Number), y = String(b || '').split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d > 0 ? 1 : -1; }
  return 0;
}
function readJsonBytes(file) {
  let bytes; try { bytes = fs.readFileSync(file); } catch (e) { return { ok: false, message: 'cannot read ' + file + ': ' + msgOf(e) }; }
  const text = bytes.toString('utf8');
  if (text.charCodeAt(0) === 0xfeff) return { ok: false, bytes, sha256: sha256(bytes), message: file + ' starts with a byte order mark' };
  try { return { ok: true, bytes, sha256: sha256(bytes), value: JSON.parse(text) }; } catch (e) { return { ok: false, bytes, sha256: sha256(bytes), message: file + ' is not JSON: ' + msgOf(e) }; }
}
function writeJsonAtomic(file, value) {
  const tmp = file + '.' + process.pid + '.' + crypto.randomBytes(4).toString('hex') + '.tmp';
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify(value, null, 1) + '\n'); fs.renameSync(tmp, file); return { ok: true };
  } catch (e) { try { fs.rmSync(tmp, { force: true }); } catch (e2) { /* gone */ } return { ok: false, message: msgOf(e) }; }
}
const stampOf = (f) => { try { const st = fs.statSync(f); return st.size + ':' + st.mtimeMs + ':' + st.ino; } catch (e) { return null; } };
/** A manifest file path is relative, uses '/', has no '.', '..' or empty parts and no drive or backslash. */
function safeRel(p) { return typeof p === 'string' && p.length > 0 && p.length <= 200 && !p.includes('\\') && !p.includes('\0') && !/^[A-Za-z]:/.test(p) && !p.startsWith('/') && p.split('/').every((x) => x && x !== '.' && x !== '..'); }
function insideDir(child, parent) { const rel = path.relative(path.resolve(parent), path.resolve(child)); return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel)); }

/** The user data dir: {ok, dir, source} or {ok:false, code}. Never inside the application folder. */
function dataDirOf(o) {
  const c = o || {}, env = c.env || process.env, platform = c.platform || process.platform, root = path.resolve(c.root || APP_ROOT);
  let dir, source;
  if (c.dataDir) { dir = c.dataDir; source = 'option'; }
  else if (env[ENV.data]) { dir = env[ENV.data]; source = ENV.data; }
  else if (platform === 'win32') { if (!env.LOCALAPPDATA) return no(CODES.dataDir, 'LOCALAPPDATA is not set and ' + ENV.data + ' is not given'); dir = path.join(env.LOCALAPPDATA, DATA_DIR_NAME); source = 'LOCALAPPDATA'; }
  else if (env.XDG_DATA_HOME && path.isAbsolute(env.XDG_DATA_HOME)) { dir = path.join(env.XDG_DATA_HOME, DATA_DIR_NAME); source = 'XDG_DATA_HOME'; }
  else { const h = env.HOME || os.homedir(); if (!h) return no(CODES.dataDir, 'No home directory and ' + ENV.data + ' is not given'); dir = path.join(h, '.local', 'share', DATA_DIR_NAME); source = 'HOME'; }
  if (!path.isAbsolute(dir)) return no(CODES.dataDir, 'The data dir must be an absolute path (' + source + ')');
  dir = path.resolve(dir);
  if (MB.isInside(dir, root)) return no(CODES.dataDir, 'Refused: the data dir ' + dir + ' is inside the application folder ' + root + ' (the selection is kept outside the package)');
  return { ok: true, dir, source };
}

// ----------------------------------------------------------------------------------------------------------- manifests, trust
/** Problems of a parsed manifest (empty = well formed). */
function checkManifest(m) {
  const p = [];
  if (!isObj(m)) return ['the manifest is not an object'];
  if (m.format !== FORMATS.manifest) p.push('format must be ' + FORMATS.manifest);
  if (m.version !== 1) p.push('version must be 1');
  if (typeof m.engineId !== 'string' || !ENGINE_ID.test(m.engineId) || m.engineId === DEV_OVERRIDE_ID) p.push('engineId must match ' + ENGINE_ID + ' (and not be ' + DEV_OVERRIDE_ID + ')');
  if (typeof m.engineVersion !== 'string' || !/^\d+(\.\d+)*$/.test(m.engineVersion)) p.push('engineVersion must be digits and dots');
  if (typeof m.build !== 'string' || !HEX16.test(m.build)) p.push('build must be 16 hex digits');
  if (!(m.apiVersion === null || (typeof m.apiVersion === 'string' && SEMVER.test(m.apiVersion)))) p.push('apiVersion must be MAJOR.MINOR.PATCH or null');
  if (!safeRel(m.program)) p.push('program must be a safe relative path');
  if (typeof m.platform !== 'string' || !PLATFORMS.includes(m.platform)) p.push('platform must be one of ' + PLATFORMS.join(', '));
  if (m.filesRelativeTo !== undefined && m.filesRelativeTo !== 'folder' && m.filesRelativeTo !== 'application') p.push('filesRelativeTo must be folder or application');
  if (!Array.isArray(m.files) || !m.files.length) p.push('files must be a non-empty list');
  else {
    const seen = new Set();
    m.files.forEach((f, i) => {
      if (!isObj(f) || !safeRel(f.path) || typeof f.sha256 !== 'string' || !HEX64.test(f.sha256) || !isInt(f.bytes) || f.bytes < 0) { p.push('files[' + i + '] must be {path (safe relative), sha256, bytes}'); return; }
      if (f.path === MANIFEST_FILE) p.push('files[' + i + '] must not list the manifest itself');
      if (seen.has(f.path)) p.push('files lists ' + f.path + ' twice'); seen.add(f.path);
    });
    if (safeRel(m.program) && !m.files.some((f) => isObj(f) && f.path === m.program)) p.push('the program ' + m.program + ' is not in files');
  }
  if (!Array.isArray(m.resultCompatibleWith) || m.resultCompatibleWith.some((b) => typeof b !== 'string' || !HEX16.test(b))) p.push('resultCompatibleWith must be a list of 16-hex builds');
  if (m.source !== undefined && !isObj(m.source)) p.push('source must be an object');
  return p;
}
/** Problems of a parsed trust store / trust addition (empty = well formed). */
function checkTrust(t, kind) {
  const p = [];
  if (!isObj(t)) return [(kind || 'the trust store') + ' is not an object'];
  if (t.format !== FORMATS.trust) p.push('format must be ' + FORMATS.trust);
  if (t.version !== 1) p.push('version must be 1');
  if (!Array.isArray(t.engines)) { p.push('engines must be a list'); return p; }
  t.engines.forEach((e, i) => {
    if (!isObj(e)) { p.push('engines[' + i + '] is not an object'); return; }
    if (typeof e.engineId !== 'string' || !ENGINE_ID.test(e.engineId)) p.push('engines[' + i + '].engineId');
    if (typeof e.build !== 'string' || !HEX16.test(e.build)) p.push('engines[' + i + '].build');
    if (typeof e.manifestSha256 !== 'string' || !HEX64.test(e.manifestSha256)) p.push('engines[' + i + '].manifestSha256');
    if (typeof e.programSha256 !== 'string' || !HEX64.test(e.programSha256)) p.push('engines[' + i + '].programSha256');
    if (typeof e.platform !== 'string' || !PLATFORMS.includes(e.platform)) p.push('engines[' + i + '].platform');
    if (!(e.apiVersion === null || (typeof e.apiVersion === 'string' && SEMVER.test(e.apiVersion)))) p.push('engines[' + i + '].apiVersion');
    if (!STATUSES.includes(e.status)) p.push('engines[' + i + '].status must be ' + STATUSES.join('|'));
  });
  return p;
}
/** The trust entry for a manifest (the manifest's own fields): null when it agrees, else the problems. */
function trustDisagrees(entry, m) {
  const p = [], prog = (m.files || []).find((f) => isObj(f) && f.path === m.program);
  if (entry.engineId !== m.engineId) p.push('engineId ' + entry.engineId + ' != manifest ' + m.engineId);
  if (entry.build !== m.build) p.push('build ' + entry.build + ' != manifest ' + m.build);
  if (entry.platform !== m.platform) p.push('platform ' + entry.platform + ' != manifest ' + m.platform);
  if (entry.apiVersion !== m.apiVersion) p.push('apiVersion ' + entry.apiVersion + ' != manifest ' + m.apiVersion);
  if (!prog || entry.programSha256 !== prog.sha256) p.push('programSha256 ' + entry.programSha256 + ' != manifest program ' + (prog ? prog.sha256 : 'none'));
  return p.length ? p : null;
}
/** A trust entry made from a manifest (used by tools/trusted-engines-0370m65.cjs). */
function trustEntryFor(manifest, manifestSha256, status, extra) {
  const prog = (manifest.files || []).find((f) => f.path === manifest.program);
  return Object.assign({ engineId: manifest.engineId, engineVersion: manifest.engineVersion, build: manifest.build, manifestSha256, programSha256: prog ? prog.sha256 : null,
    platform: manifest.platform, apiVersion: manifest.apiVersion, status }, extra || {});
}

/** Hashes every listed file. {ok, files[], problems[]}. */
async function checkFiles(base, m) {
  const files = [], problems = [];
  for (const f of m.files) {
    const abs = path.resolve(base, ...f.path.split('/'));
    if (!insideDir(abs, base)) { problems.push(f.path + ' is outside the engine folder'); files.push({ path: f.path, ok: false }); continue; }
    let real = abs; try { real = fs.realpathSync.native(abs); } catch (e) { /* missing: reported below */ }
    if (real !== abs && !insideDir(real, fs.existsSync(base) ? fs.realpathSync.native(base) : base)) { problems.push(f.path + ' resolves outside the engine folder (link)'); files.push({ path: f.path, ok: false }); continue; }
    const h = await MB.sha256File(abs);
    const ok = h.ok && h.sha256 === f.sha256 && h.bytes === f.bytes;
    files.push({ path: f.path, ok, bytes: h.ok ? h.bytes : null, sha256: h.ok ? h.sha256 : null });
    if (!ok) problems.push(h.ok ? f.path + ': ' + h.bytes + ' bytes, SHA-256 ' + h.sha256 + ' (manifest: ' + f.bytes + ' bytes, ' + f.sha256 + ')' : f.path + ' is missing or unreadable');
  }
  return { ok: problems.length === 0, files, problems };
}

/** Maps a failed bridge run of --build-id / --capabilities to a rejection code (crash, signal, hang, spawn failure, output). */
function runFailure(r, what) {
  const how = r.code === MB.CODES.timeout ? 'did not answer in time and was stopped (process tree killed)' : r.code === MB.CODES.crashed ? 'crashed (' + r.message + ')'
    : r.code === MB.CODES.spawnFailed ? 'could not be started (' + r.message + ')' : r.code === MB.CODES.outputTooLarge ? 'printed too much output' : r.message;
  return { code: CODES.notRunnable, reason: what + ' ' + how, bridgeCode: r.code, exitCode: r.exitCode === undefined ? null : r.exitCode, signal: r.signal || null, killedFor: r.killedFor || null, pid: r.pid || null,
    leftoverPids: Array.isArray(r.leftoverPids) ? r.leftoverPids : [] };   // 0.37.0 Milestone 6.6 (W1): processes still running after the kill
}

/** 0.37.0 Milestone 6.6 (release CI r4): renames a folder; on Windows a sharing error (EPERM, EACCES, EBUSY: a file of the folder
 *  still open, e.g. by a virus scanner reading a program just copied) is retried a bounded number of times (about 6 s in all), and
 *  every retry is reported through onRetry. Any other error, an error on another platform, or the last failure is thrown unchanged. */
const RENAME_RETRY_CODES = ['EPERM', 'EACCES', 'EBUSY'], RENAME_RETRY_DELAYS_MS = [50, 100, 200, 400, 800, 1000, 1500, 2000];
async function renameDir(from, to, opts) {
  const o = opts || {}, rename = o.rename || fs.renameSync, platform = o.platform || process.platform, delays = o.delays || RENAME_RETRY_DELAYS_MS;
  for (let i = 0; ; i++) {
    try { rename(from, to); return { retries: i }; }
    catch (e) {
      if (platform !== 'win32' || !RENAME_RETRY_CODES.includes(e && e.code) || i >= delays.length) throw e;
      if (typeof o.onRetry === 'function') o.onRetry(i + 1, e.code, delays[i]);
      await new Promise((r) => setTimeout(r, delays[i]));
    }
  }
}

/** Runs --build-id and checks it. {ok, build, buildIdLine} or {ok:false, code, reason}. */
async function probeBuild(program, expected, o) {
  const b = MB.create({ program, env: o.childEnv || {}, workBase: o.workBase, appRoot: o.root, maxStdoutBytes: DEFAULTS.probeMaxStdoutBytes });
  const r = await b.run(['--build-id'], { timeoutMs: o.buildIdTimeoutMs || DEFAULTS.buildIdTimeoutMs });
  if (!r.ok) {
    // a 5.x engine answers --build-id with exit 0; any other end (exit code, signal, timeout) means the program cannot be used
    return Object.assign({ ok: false }, runFailure(r, '--build-id'));
  }
  const text = String(r.stdout || ''), line = text.trim(), m = /^EightMaxBuild=([0-9a-f]{16})$/.exec(line);
  if (!m) return { ok: false, code: CODES.buildMismatch, reason: '--build-id did not print exactly one line EightMaxBuild=<16 hex> (got ' + JSON.stringify(text.slice(0, 120)) + ')', pid: r.pid };
  if (expected && m[1] !== expected) return { ok: false, code: CODES.buildMismatch, reason: '--build-id printed build ' + m[1] + ', the manifest says ' + expected, build: m[1], pid: r.pid };
  return { ok: true, build: m[1], buildIdLine: line, pid: r.pid, ms: r.ms };
}
/** Runs --capabilities and checks it against the expected values. {ok, capabilities, sha256} or {ok:false, code, reason}. */
async function probeCapabilities(program, want, o) {
  const b = MB.create({ program, env: o.childEnv || {}, workBase: o.workBase, appRoot: o.root, maxStdoutBytes: DEFAULTS.probeMaxStdoutBytes });
  const r = await b.run(['--capabilities'], { timeoutMs: o.capabilitiesTimeoutMs || DEFAULTS.capabilitiesTimeoutMs });
  if (!r.ok) {
    if (r.code === MB.CODES.usage || r.code === MB.CODES.refused) return { ok: false, code: CODES.apiIncompatible, reason: '--capabilities is not understood (exit ' + r.exitCode + ')', exitCode: r.exitCode };
    return Object.assign({ ok: false }, runFailure(r, '--capabilities'));
  }
  const text = String(r.stdout || '');
  if (text.trim().split(/\r?\n/).length !== 1) return { ok: false, code: CODES.apiIncompatible, reason: '--capabilities printed more than one line' };
  const p = MB.parseStrict(text);
  if (!p.ok) return { ok: false, code: CODES.apiIncompatible, reason: '--capabilities output is not one JSON object: ' + p.problems.join('; ') };
  const c = p.value, sp = MB.checkSchema('capabilities', c);
  if (sp.length) return { ok: false, code: CODES.apiIncompatible, reason: '--capabilities output fails the format: ' + sp.slice(0, 5).join('; ') };
  const mj = SEMVER.exec(c.apiVersion);
  if (!mj || Number(mj[1]) !== ENGINE_API) return { ok: false, code: CODES.apiIncompatible, reason: 'apiVersion ' + c.apiVersion + ' has major ' + (mj ? mj[1] : '?') + '; this Workbench speaks EightMax Solver API ' + ENGINE_API + '.x' };
  const bad = [];
  if (want.apiVersion !== undefined && c.apiVersion !== want.apiVersion) bad.push('apiVersion ' + c.apiVersion + ' != manifest ' + want.apiVersion);
  if (want.build && c.build !== want.build) bad.push('build ' + c.build + ' != ' + want.build);
  if (want.platform && c.platform !== want.platform) bad.push('platform ' + c.platform + ' != manifest ' + want.platform);
  if (want.engineVersion && c.version !== want.engineVersion) bad.push('version ' + c.version + ' != manifest ' + want.engineVersion);
  if (Array.isArray(want.resultCompatibleWith) && JSON.stringify([...c.resultCompatibleWith].sort()) !== JSON.stringify([...want.resultCompatibleWith].sort())) bad.push('resultCompatibleWith ' + JSON.stringify(c.resultCompatibleWith) + ' != manifest ' + JSON.stringify(want.resultCompatibleWith));
  if (bad.length) return { ok: false, code: CODES.apiIncompatible, reason: '--capabilities disagrees with the manifest: ' + bad.join('; ') };
  if (!c.verbs.includes('--capabilities') || !c.verbs.includes('--build-id')) return { ok: false, code: CODES.apiIncompatible, reason: '--capabilities does not list --capabilities and --build-id among its verbs' };
  return { ok: true, capabilities: c, sha256: r.stdoutSha256 };
}

// ----------------------------------------------------------------------------------------------------------- engine objects
function makeEngine(d, mgr) {
  const caps = deepFreeze(clone(d.capabilities)), rcw = Object.freeze((d.resultCompatibleWith || []).slice());
  const e = {
    usable: true, engineId: d.engineId, engineVersion: d.engineVersion, version: d.engineVersion, build: d.build, apiVersion: d.apiVersion, platform: d.platform, status: d.status,
    origin: d.origin, label: d.devOverride ? DEV_LABEL : 'trusted', devOverride: !!d.devOverride, trusted: !d.devOverride, identityVerified: !!d.identityVerified,
    identityBasis: d.identityBasis, program: d.program, programDisplay: d.programDisplay, programSha256: d.programSha256, programBytes: d.programBytes, folder: d.folder,
    manifestFile: d.manifestFile || null, manifestSha256: d.manifestSha256 || null, buildIdLine: d.buildIdLine, capabilities: caps, capabilitiesSource: d.capabilitiesSource,
    resultCompatibleWith: rcw, checks: deepFreeze(clone(d.checks)), verifiedAt: d.verifiedAt, stamps: Object.freeze(Object.assign({}, d.stamps)),
    has: (name) => featureOf(caps, name).has,
    feature: (name) => featureOf(caps, name),
    compatible: (features) => compatibility(caps, features),
    /** a stored result or state of build b may be reused by this engine (design 2.4) */
    canReuse: (b) => typeof b === 'string' && (b === d.build || rcw.includes(b)),
    /** a bridge bound to this engine's program (opts: workBase, appRoot, env, whenBusy, ...) */
    bridge: (opts) => MB.create(Object.assign({}, opts || {}, { program: d.program, env: Object.assign({}, mgr.childEnv, (opts && opts.env) || {}) })),
    /** per-seat reach at one node: --ranges when the engine has it, else one --node call per seat (design 2.3 feature use) */
    ranges: (spec, statePath, request, opts) => rangesOf(e, spec, statePath, request, opts),
    /** true when the program, the manifest files and the trust stores are unchanged since the verification (size, mtime, inode) */
    unchanged: () => Object.entries(d.stamps).every(([f, s]) => stampOf(f) === s),
    /** re-verifies when a stamp changed: {ok, engine} (the same object when unchanged) or a rejection */
    recheck: async () => { if (Object.entries(d.stamps).every(([f, s]) => stampOf(f) === s)) return { ok: true, engine: e, changed: false };
      const v = d.devOverride ? await mgr.devOverride({ refresh: true }) : await mgr.verify(d.engineId, { refresh: true });
      return v && v.ok ? { ok: true, engine: v.engine, changed: true } : Object.assign({ changed: true }, v || no(CODES.unknown, 'not found')); },
    summary: () => engineSummary(e),
  };
  return Object.freeze(e);
}
/** Per-seat reach at one node (design 2.2 item 2, 2.3 "feature use follows capabilities"). With --ranges (5.36+) one call; without it
 *  (5.35) one --node call per seat {path, board, rangeSeat, offset 0, limit 1326}, assembled into the same eightmax-ranges document:
 *  reach[i] = hands.items[i].reach, usesUniform = the items with reachUsesUniform, blockedCount = the blocked items, mass and uniformMass
 *  summed in range order as mw_ranges_query sums them (5.36 explorer.hpp; both print reach with %.17g, so the numbers agree bit for bit).
 *  request {path, board, seats? (default every seat)}; opts {method:'auto'|'ranges'|'node', memMiB, timeoutMs, signal, workBase, appRoot}.
 *  Resolves {ok, method:'--ranges'|'--node', calls, output, outputSha256s[]} or {ok:false, code, message}; never rejects. */
async function rangesOf(e, spec, statePath, request, opts) {
  try {
    const o = isObj(opts) ? opts : {}, want = o.method || 'auto';
    if (!['auto', 'ranges', 'node'].includes(want)) return no(CODES.badRequest, 'method must be auto, ranges or node');
    if (!isObj(request)) return no(CODES.badRequest, 'request must be an object');
    const useRanges = want === 'ranges' || (want === 'auto' && e.has('ranges'));
    if (want === 'ranges' && !e.has('ranges')) return no(CODES.featureMissing, 'Engine ' + e.engineId + ' (' + e.engineVersion + ') has no --ranges verb (' + e.capabilitiesSource + ')');
    const b = e.bridge({ workBase: o.workBase, appRoot: o.appRoot }), q = { memMiB: o.memMiB, timeoutMs: o.timeoutMs, signal: o.signal };
    if (useRanges) {
      const r = await b.ranges(spec, statePath, request, q);
      if (!r.ok) return Object.assign({ method: '--ranges' }, r);
      return { ok: true, method: '--ranges', calls: 1, output: r.output, outputSha256s: [r.outputSha256], requestSha256: r.requestSha256, specSha256: r.specSha256 };
    }
    if (!e.has('node')) return no(CODES.featureMissing, 'Engine ' + e.engineId + ' has neither --ranges nor --node');
    const base = { path: Array.isArray(request.path) ? request.path.slice() : [], board: Array.isArray(request.board) ? request.board.slice() : [] };
    let seats = request.seats === undefined ? null : request.seats;
    if (seats !== null && (!Array.isArray(seats) || !seats.length || seats.some((x) => !isInt(x) || x < 0 || x > 7) || new Set(seats).size !== seats.length)) return no(CODES.badRequest, 'request.seats must be distinct seat numbers 0..7 (omit it for every seat)');
    const out = { format: 'eightmax-ranges', node: null, seats: [] }, shas = [];
    let nodeText = null;
    for (let k = 0; seats === null || k < seats.length; k++) {
      const seat = seats === null ? k : seats[k];
      const r = await b.node(spec, statePath, Object.assign({}, base, { rangeSeat: seat, offset: 0, limit: 1326 }), q);
      if (!r.ok) return Object.assign({ method: '--node', seat }, r);
      const v = r.output, h = v.hands;
      if (seats === null) { const n = isObj(v.study) ? v.study.players : null; if (!isInt(n) || n < 2 || n > 8) return no(MB.CODES.corrupt, '--node did not name the number of players (study.players)'); seats = Array.from({ length: n }, (x, i) => i); }
      if (!isObj(h) || h.seat !== seat || !isInt(h.total) || h.offset !== 0 || !Array.isArray(h.items) || h.items.length !== h.total || h.items.some((it, i) => !isObj(it) || it.i !== i || typeof it.reach !== 'number' || !Number.isFinite(it.reach)))
        return no(MB.CODES.corrupt, '--node for seat ' + seat + ' did not return every hand of the range with its reach', { method: '--node', seat });
      const t = JSON.stringify(v.node);
      if (nodeText === null) { nodeText = t; out.node = v.node; } else if (t !== nodeText) return no(MB.CODES.corrupt, '--node returned another node for seat ' + seat, { method: '--node', seat });
      let mass = 0, uniformMass = 0, blocked = 0; const reach = [], uses = [];
      for (const it of h.items) { reach.push(it.reach); mass += it.reach; if (it.reachUsesUniform === true) { uniformMass += it.reach; uses.push(it.i); } if (it.blocked === true) blocked++; }
      out.seats.push({ seat, total: h.total, mass, uniformMass, blockedCount: blocked, reach, usesUniform: uses });
      shas.push(r.outputSha256);
    }
    const sp = MB.checkSchema('ranges', out);
    if (sp.length) return no(MB.CODES.corrupt, 'The assembled ranges fail the format: ' + sp.slice(0, 3).join('; '), { method: '--node' });
    return { ok: true, method: '--node', calls: shas.length, output: out, outputSha256s: shas };
  } catch (err) { return no(CODES.unknown, 'ranges failed: ' + msgOf(err)); }
}

/** Plain (JSON) view of a usable engine or a rejection. */
function engineSummary(r) {
  if (!r) return null;
  const x = r.ok && r.engine ? r.engine : r;   // a verification result {ok, engine} or the engine itself
  if (x.usable) return { engineId: x.engineId, usable: true, engineVersion: x.engineVersion, build: x.build, apiVersion: x.apiVersion, platform: x.platform, status: x.status, origin: x.origin,
    label: x.label, devOverride: x.devOverride, trusted: x.trusted, identityVerified: x.identityVerified, identityBasis: x.identityBasis, program: x.programDisplay, programSha256: x.programSha256,
    manifestSha256: x.manifestSha256, capabilitiesSource: x.capabilitiesSource, resultCompatibleWith: x.resultCompatibleWith.slice(), buildIdLine: x.buildIdLine,
    features: { ranges: x.has('ranges'), hardware: x.has('hardware'), capabilities: x.has('capabilities'), reservedTables: x.has('reservedTables'), postflopRoot: x.has('postflopRoot'), dealStreams: x.has('dealStreams'), huSolver: x.has('huSolver') },
    checks: clone(x.checks), verifiedAt: x.verifiedAt };
  return { engineId: x.engineId, usable: false, code: x.code, reason: x.reason, origin: x.origin || null, engineVersion: x.engineVersion || null, build: x.build || null, platform: x.platform || null,
    status: x.status || null, label: x.label || null, devOverride: !!x.devOverride, folder: x.folderDisplay || null, checks: x.checks ? clone(x.checks) : null, problems: x.problems || [] };
}

// ----------------------------------------------------------------------------------------------------------- manager
/** createManager(cfg) -> engine manager.
 *  cfg: {root (application folder), dataDir (else env/OS default), env (default process.env), platform/arch (tests), childEnv (extra env
 *  for engine processes: tests' fake engines), workBase, buildIdTimeoutMs, capabilitiesTimeoutMs, hardwareTimeoutMs, devOverride:false
 *  (ignore EIGHTMAX_M65_MWCLI), packageWritable (tests: force the install target decision)} */
function createManager(cfg) {
  const c = isObj(cfg) ? cfg : {};
  const root = path.resolve(c.root || APP_ROOT), env = c.env || process.env, platform = c.platform || process.platform, host = hostPlatform(platform, c.arch);
  const dd = dataDirOf({ dataDir: c.dataDir, env, platform, root });
  const o = { root, workBase: c.workBase, childEnv: Object.assign({}, c.childEnv || {}), buildIdTimeoutMs: c.buildIdTimeoutMs, capabilitiesTimeoutMs: c.capabilitiesTimeoutMs };
  const cache = new Map();        // engineId -> {stamps, value}
  let devCache = null;
  const mgr = { childEnv: o.childEnv };
  const display = (p) => SI.displayProgram(p, root);

  const paths = Object.freeze({ root, solvers: path.join(root, SOLVERS_DIR), trustFile: path.join(root, ...TRUST_FILE.split('/')), dataDir: dd.ok ? dd.dir : null,
    selectionFile: dd.ok ? path.join(dd.dir, SELECTION_FILE) : null, userTrustFile: dd.ok ? path.join(dd.dir, USER_TRUST_FILE) : null, userEngines: dd.ok ? path.join(dd.dir, USER_ENGINES_DIR) : null });

  // ---------------------------------------------------------------------------------------------- discovery and trust
  /** Engine folders: package solvers/<id>/ENGINE-MANIFEST.json, then user <data>/engines/<id>/ENGINE-MANIFEST.json (names starting with '.' are skipped). */
  function discover() {
    const out = [];
    const scan = (dir, origin) => {
      let names = []; try { names = fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith('.')).map((d) => d.name).sort(); } catch (e) { return; }   // .install-* / .replaced-* : an install in progress
      for (const n of names) { const mf = path.join(dir, n, MANIFEST_FILE); if (fs.existsSync(mf)) out.push({ folderName: n, folder: path.join(dir, n), manifestFile: mf, origin }); }
    };
    scan(paths.solvers, 'package');
    if (paths.userEngines) scan(paths.userEngines, 'user');
    return out;
  }
  /** The effective trust store: the shipped one plus the user's additions. {ok, engines[], problems[], files{}} */
  function trustStore() {
    const res = { ok: true, engines: [], problems: [], shipped: null, user: null };
    const t = readJsonBytes(paths.trustFile);
    if (!t.ok) { res.ok = false; res.problems.push('shipped trust store: ' + t.message); }
    else { const p = checkTrust(t.value); if (p.length) { res.ok = false; res.problems.push('shipped trust store ' + TRUST_FILE + ': ' + p.slice(0, 5).join('; ')); } else { res.shipped = { sha256: t.sha256, entries: t.value.engines.length }; for (const e of t.value.engines) res.engines.push(Object.assign({ trustSource: 'shipped' }, e)); } }
    if (paths.userTrustFile && fs.existsSync(paths.userTrustFile)) {
      const u = readJsonBytes(paths.userTrustFile);
      const p = u.ok ? checkTrust(u.value, 'the user trust store') : [u.message];
      if (p.length) res.problems.push('user trust store ' + paths.userTrustFile + ' ignored: ' + p.slice(0, 5).join('; '));
      else { res.user = { sha256: u.sha256, entries: u.value.engines.length }; for (const e of u.value.engines) res.engines.push(Object.assign({ trustSource: 'user' }, e)); }
    }
    return res;
  }

  /** stamps of the trust stores (shipped and user; a missing file has stamp null) */
  function trustStamps() { const s = { [paths.trustFile]: stampOf(paths.trustFile) }; if (paths.userTrustFile) s[paths.userTrustFile] = stampOf(paths.userTrustFile); return s; }

  // ---------------------------------------------------------------------------------------------- verification
  async function verifyFolder(dsc, trust, dupOf) {
    const t0 = Date.now(), checks = { manifest: 'not-run', trust: 'not-run', files: 'not-run', platform: 'not-run', buildId: 'not-run', capabilities: 'not-run' };
    const reject = (code, reason, extra) => Object.assign({ ok: false, usable: false, code, message: reason, reason, engineId: dsc.folderName, origin: dsc.origin, folderDisplay: display(dsc.folder), checks, ms: Date.now() - t0 }, extra || {});
    const mr = readJsonBytes(dsc.manifestFile);
    if (!mr.ok) { checks.manifest = 'failed'; return reject(CODES.untrusted, 'The manifest cannot be read: ' + mr.message); }
    const m = mr.value, mp = checkManifest(m);
    if (mp.length) { checks.manifest = 'failed'; return reject(CODES.untrusted, 'The manifest is not a valid engine manifest: ' + mp.slice(0, 4).join('; '), { problems: mp }); }
    checks.manifest = 'ok';
    const ident = { engineId: m.engineId, engineVersion: m.engineVersion, build: m.build, platform: m.platform, apiVersion: m.apiVersion, manifestSha256: mr.sha256 };
    if (m.engineId !== dsc.folderName) { checks.manifest = 'failed'; return reject(CODES.untrusted, 'The manifest engineId ' + m.engineId + ' is not the folder name ' + dsc.folderName, Object.assign({}, ident, { engineId: dsc.folderName, manifestEngineId: m.engineId })); }
    if (dupOf) return reject(CODES.duplicate, 'Another engine folder with engineId ' + m.engineId + ' was found first (' + dupOf + '); this one is not used', ident);
    if (m.filesRelativeTo === 'application' && dsc.origin !== 'package') { checks.manifest = 'failed'; return reject(CODES.untrusted, 'filesRelativeTo application is allowed only for engines shipped in the package', ident); }
    // 1. trust
    // an invalid or missing shipped trust store trusts nothing, also not the entries of the user trust store (they extend a valid store only)
    if (!trust.ok) { checks.trust = 'failed'; return reject(CODES.untrusted, 'The trust store is missing or invalid (nothing is trusted, also no user trust entry): ' + trust.problems.join('; '), ident); }
    const entry = trust.engines.find((e) => e.manifestSha256 === mr.sha256);
    if (!entry) { checks.trust = 'failed'; return reject(CODES.untrusted, 'The manifest SHA-256 ' + mr.sha256 + ' is not in the trust store' + (trust.problems.length ? ' (' + trust.problems.join('; ') + ')' : ''), ident); }
    const dis = trustDisagrees(entry, m);
    if (dis) { checks.trust = 'failed'; return reject(CODES.untrusted, 'The trust entry does not match the manifest: ' + dis.join('; '), Object.assign(ident, { problems: dis })); }
    checks.trust = 'ok (' + entry.trustSource + ')';
    Object.assign(ident, { status: entry.status });
    // 2. files
    const base = m.filesRelativeTo === 'application' ? root : dsc.folder;
    const fc = await checkFiles(base, m);
    if (!fc.ok) { checks.files = 'failed'; return reject(CODES.fileMismatch, 'File check failed: ' + fc.problems.slice(0, 4).join('; '), Object.assign(ident, { problems: fc.problems, files: fc.files })); }
    checks.files = 'ok (' + fc.files.length + ' files)';
    const program = path.resolve(base, ...m.program.split('/')), progFile = m.files.find((f) => f.path === m.program);
    // 3. platform (before anything is started)
    if (m.platform !== host) { checks.platform = 'failed'; return reject(CODES.platformMismatch, 'The engine is for ' + m.platform + '; this computer is ' + host + ' (not started)', ident); }
    checks.platform = 'ok';
    // 4. build id
    const bi = await probeBuild(program, m.build, o);
    if (!bi.ok) { checks.buildId = 'failed'; return reject(bi.code, bi.reason, Object.assign(ident, { run: bi })); }
    checks.buildId = 'ok';
    // 5. capabilities
    let caps, capsSource;
    if (m.apiVersion === null) {
      const lp = LEGACY_PROFILES[m.build];
      if (!lp) { checks.capabilities = 'failed'; return reject(CODES.apiIncompatible, 'The manifest names no apiVersion and build ' + m.build + ' is not a known legacy build (' + Object.keys(LEGACY_PROFILES).join(', ') + ')', ident); }
      if (lp.version !== m.engineVersion) { checks.capabilities = 'failed'; return reject(CODES.apiIncompatible, 'The legacy build ' + m.build + ' is EightMax ' + lp.version + ', the manifest says ' + m.engineVersion, ident); }
      caps = Object.assign(clone(lp), { platform: m.platform }); capsSource = 'built-in legacy profile'; checks.capabilities = 'ok (built-in legacy profile ' + lp.version + ')';
    } else {
      const pc = await probeCapabilities(program, { apiVersion: m.apiVersion, build: m.build, platform: m.platform, engineVersion: m.engineVersion, resultCompatibleWith: m.resultCompatibleWith }, o);
      if (!pc.ok) { checks.capabilities = 'failed'; return reject(pc.code, pc.reason, Object.assign(ident, { run: pc })); }
      caps = pc.capabilities; capsSource = '--capabilities'; checks.capabilities = 'ok (--capabilities ' + caps.apiVersion + ')';
    }
    const stamps = { [program]: stampOf(program), [dsc.manifestFile]: stampOf(dsc.manifestFile) };
    for (const f of m.files) { const a = path.resolve(base, ...f.path.split('/')); stamps[a] = stampOf(a); }
    Object.assign(stamps, trustStamps());   // a changed trust store (an entry removed or changed) also needs a new verification
    const engine = makeEngine({ engineId: m.engineId, engineVersion: m.engineVersion, build: m.build, apiVersion: m.apiVersion, platform: m.platform, status: entry.status, origin: dsc.origin,
      devOverride: false, identityVerified: true, identityBasis: 'trusted manifest ' + mr.sha256.slice(0, 16) + '... (' + entry.trustSource + ' trust store), every file SHA-256, --build-id, ' + capsSource,
      program, programDisplay: display(program), programSha256: progFile.sha256, programBytes: progFile.bytes, folder: dsc.folder, manifestFile: dsc.manifestFile, manifestSha256: mr.sha256,
      buildIdLine: bi.buildIdLine, capabilities: caps, capabilitiesSource: capsSource, resultCompatibleWith: m.resultCompatibleWith, checks, verifiedAt: new Date().toISOString(), stamps }, mgr);
    return { ok: true, usable: true, engineId: m.engineId, engine, ms: Date.now() - t0 };
  }

  function folderStamp(dsc, trust) {
    // the cached verification stays valid while the manifest, the trust stores and every file the manifest lists keep their stamps
    // (size, modification time, inode); a rejected engine is checked again as soon as one of them changes
    const files = [];
    try {
      const m = JSON.parse(fs.readFileSync(dsc.manifestFile, 'utf8')), base = m && m.filesRelativeTo === 'application' ? root : dsc.folder;
      if (m && Array.isArray(m.files)) for (const f of m.files) if (isObj(f) && safeRel(f.path)) files.push(stampOf(path.resolve(base, ...f.path.split('/'))));
    } catch (e) { /* an invalid manifest: its own stamp decides */ }
    return JSON.stringify([stampOf(dsc.manifestFile), stampOf(paths.trustFile), paths.userTrustFile ? stampOf(paths.userTrustFile) : null, trust.engines.length, files]);
  }
  /** Verifies every discovered engine (cached until a file stamp changes). Resolves [{...result}] in discovery order. */
  async function verifyAll(opts) {
    const refresh = !!(opts && opts.refresh), trust = trustStore(), seen = new Map(), out = [];
    for (const dsc of discover()) {
      const key = dsc.origin + ':' + dsc.folderName, st = folderStamp(dsc, trust), hit = cache.get(key);
      let firstFolder = null;
      try { const mid = JSON.parse(fs.readFileSync(dsc.manifestFile, 'utf8')).engineId; if (typeof mid === 'string' && seen.has(mid)) firstFolder = seen.get(mid); if (typeof mid === 'string' && !seen.has(mid)) seen.set(mid, display(dsc.folder)); } catch (e) { /* invalid manifest: reported by verifyFolder */ }
      let v;
      if (!refresh && hit && hit.stamp === st && !firstFolder && (!hit.value.ok || hit.value.engine.unchanged())) v = hit.value;
      else { v = await verifyFolder(dsc, trust, firstFolder); cache.set(key, { stamp: st, value: v }); }
      out.push(v);
    }
    return out;
  }
  /** verify(engineId, {refresh}) -> {ok, engine} or a rejection {ok:false, code, reason, ...}. */
  async function verify(id, opts) {
    try {
      if (id === DEV_OVERRIDE_ID) return devOverride(opts);
      const all = await verifyAll(opts), hit = all.find((x) => x.engineId === id && x.code !== CODES.duplicate) || all.find((x) => x.engineId === id);
      return hit || no(CODES.unknown, 'No engine folder ' + id + ' (looked in ' + display(paths.solvers) + (paths.userEngines ? ' and the user engines dir' : '') + ')');
    } catch (e) { return no(CODES.unknown, 'verify failed: ' + msgOf(e)); }
  }

  // ---------------------------------------------------------------------------------------------- development override
  function devPath() { if (c.devOverride === false || platform === 'win32') return null; const p = env[ENV.dev]; return p ? String(p) : null; }
  async function devOverride(opts) {
    const p = devPath();
    if (!p) return no(CODES.unknown, ENV.dev + ' is not set' + (platform === 'win32' ? ' (the development override is not available on Windows)' : ''));
    const st = stampOf(p);
    if (devCache && !(opts && opts.refresh) && devCache.path === p && devCache.stamp === st) return devCache.value;
    const t0 = Date.now(), checks = { manifest: 'none (development override)', trust: 'none (development override)', files: 'not-run', platform: 'host', buildId: 'not-run', capabilities: 'not-run' };
    const reject = (code, reason, extra) => Object.assign({ ok: false, usable: false, code, message: reason, reason, engineId: DEV_OVERRIDE_ID, origin: DEV_OVERRIDE_ID, label: DEV_LABEL, devOverride: true, checks, ms: Date.now() - t0 }, extra || {});
    let value;
    if (!path.isAbsolute(p)) value = reject(CODES.notRunnable, ENV.dev + ' must be an absolute path');
    else if (!fs.existsSync(p) || !fs.statSync(p).isFile()) value = reject(CODES.notRunnable, ENV.dev + ' does not name a file: ' + p);
    else {
      const h = await MB.sha256File(p), pin = env[ENV.devSha];
      if (!h.ok) value = reject(CODES.notRunnable, 'Cannot read ' + p + ': ' + h.message);
      else if (pin && pin.toLowerCase() !== h.sha256) { checks.files = 'failed'; value = reject(CODES.fileMismatch, 'The program SHA-256 ' + h.sha256 + ' is not ' + ENV.devSha + ' ' + pin); }
      else {
        checks.files = 'sha256 ' + h.sha256;
        const bi = await probeBuild(p, null, o);
        if (!bi.ok) { checks.buildId = 'failed'; value = reject(bi.code, bi.reason, { run: bi }); }
        else {
          checks.buildId = 'ok (' + bi.build + ')';
          let caps = null, src = null, fail = null;
          const lp = LEGACY_PROFILES[bi.build];
          if (lp) { caps = Object.assign(clone(lp), { platform: host }); src = 'built-in legacy profile'; checks.capabilities = 'ok (built-in legacy profile ' + lp.version + ')'; }
          else {
            const pc = await probeCapabilities(p, { build: bi.build, platform: host }, o);
            if (!pc.ok) { checks.capabilities = 'failed'; fail = reject(pc.code, pc.reason, { build: bi.build, run: pc }); }
            else { caps = pc.capabilities; src = '--capabilities'; checks.capabilities = 'ok (--capabilities ' + caps.apiVersion + ')'; }
          }
          if (fail) value = fail;
          else {
            const ts = trustStore(), trusted = ts.ok && ts.engines.some((e) => e.programSha256 === h.sha256);
            const pinned = h.sha256 === SI.PINNED.linuxMwcli.sha256 && bi.build === SI.PINNED.build;
            const idv = pinned || trusted || (!!pin && pin.toLowerCase() === h.sha256);
            const basis = 'development override ' + ENV.dev + ': --build-id and ' + src + ' checked; SHA-256 ' + (pinned ? 'is the pinned EightMax 5.35 Linux reproducible build' : trusted ? 'is a programSha256 of the trust store' : pin ? 'equals ' + ENV.devSha : 'NOT pinned (identity not verified)');
            const engine = makeEngine({ engineId: DEV_OVERRIDE_ID, engineVersion: caps.version, build: bi.build, apiVersion: caps.apiVersion, platform: host, status: DEV_OVERRIDE_ID, origin: DEV_OVERRIDE_ID,
              devOverride: true, identityVerified: idv, identityBasis: basis, program: p, programDisplay: display(p), programSha256: h.sha256, programBytes: h.bytes, folder: path.dirname(p),
              buildIdLine: bi.buildIdLine, capabilities: caps, capabilitiesSource: src, resultCompatibleWith: caps.resultCompatibleWith || [], checks, verifiedAt: new Date().toISOString(), stamps: Object.assign({ [p]: st }, trustStamps()) }, mgr);
            value = { ok: true, usable: true, engineId: DEV_OVERRIDE_ID, engine, ms: Date.now() - t0 };
          }
        }
      }
    }
    devCache = { path: p, stamp: st, value };
    return value;
  }

  // ---------------------------------------------------------------------------------------------- selection
  function readSelection() {
    const empty = { format: FORMATS.selection, version: 1, selected: null, previous: null, history: [] };
    if (!paths.selectionFile || !fs.existsSync(paths.selectionFile)) return { ok: true, exists: false, value: empty };
    const r = readJsonBytes(paths.selectionFile);
    if (!r.ok || !isObj(r.value) || r.value.format !== FORMATS.selection || r.value.version !== 1) return { ok: false, exists: true, value: empty, problem: 'the selection file ' + paths.selectionFile + ' is not valid; it is treated as empty' + (r.ok ? '' : ': ' + r.message) };
    const v = r.value, s = (x) => (typeof x === 'string' && (ENGINE_ID.test(x)) ? x : null);
    return { ok: true, exists: true, value: { format: FORMATS.selection, version: 1, selected: s(v.selected), previous: s(v.previous), history: Array.isArray(v.history) ? v.history.filter(isObj).slice(-DEFAULTS.historyMax) : [] } };
  }
  function writeSelection(value) {
    if (!dd.ok) return dd;
    const w = writeJsonAtomic(paths.selectionFile, value);
    return w.ok ? { ok: true, file: paths.selectionFile } : no(CODES.selectionWrite, 'Cannot write ' + paths.selectionFile + ': ' + w.message);
  }
  /** The default engine among verified results: newest usable supported, else newest usable legacy. */
  function defaultOf(all) {
    for (const st of ['supported', 'legacy']) {
      const u = all.filter((x) => x.ok && x.engine.status === st).sort((a, b) => versionCompare(b.engine.engineVersion, a.engine.engineVersion) || a.engineId.localeCompare(b.engineId));
      if (u.length) return u[0];
    }
    return null;
  }
  /** The engine to use now: {ok, engine, how:'dev-override'|'selected'|'default'} or {ok:false, code, message}. */
  async function current(opts) {
    try {
      if (devPath()) { const d = await devOverride(opts); return d.ok ? { ok: true, engine: d.engine, how: 'dev-override' } : Object.assign({}, d, { how: 'dev-override' }); }
      if (!dd.ok) return dd;
      const sel = readSelection(), all = await verifyAll(opts);
      if (sel.value.selected) {
        const v = all.find((x) => x.engineId === sel.value.selected && x.code !== CODES.duplicate);
        if (v && v.ok) return { ok: true, engine: v.engine, how: 'selected', selection: sel.value };
        return no(CODES.selectedRejected, 'The selected engine ' + sel.value.selected + ' is not usable (' + (v ? v.code + ': ' + v.reason : 'not found') + '); it is not replaced by another engine. Select another engine or roll back.',
          { selected: sel.value.selected, rejection: v ? engineSummary(v) : null, how: 'selected' });
      }
      const d = defaultOf(all);
      if (d) return { ok: true, engine: d.engine, how: 'default', selection: sel.value };
      return no(CODES.noneUsable, 'No usable engine: ' + (all.length ? all.map((x) => x.engineId + ' ' + (x.ok ? 'usable (' + x.engine.status + ', not a default)' : x.code)).join('; ') : 'no engine folder found'), { how: 'default' });
    } catch (e) { return no(CODES.unknown, 'current failed: ' + msgOf(e)); }
  }
  async function changeSelection(id, action) {
    if (!dd.ok) return dd;
    if (typeof id !== 'string' || !ENGINE_ID.test(id) || id === DEV_OVERRIDE_ID) return no(CODES.notSelectable, 'Not a selectable engine id: ' + JSON.stringify(id));
    const all = await verifyAll(), target = all.find((x) => x.engineId === id && x.code !== CODES.duplicate);
    if (!target) return no(CODES.unknown, 'No engine ' + id);
    if (!target.ok) return Object.assign(no(target.code, 'Refused: ' + id + ' is not usable: ' + target.reason), { rejection: engineSummary(target) });
    const sel = readSelection().value;
    // previous = the engine in effect before the change, if it passed verification (an explicit selection, else the default)
    const before = sel.selected ? all.find((x) => x.engineId === sel.selected && x.ok) : defaultOf(all);
    const prev = before && before.engineId !== id ? before.engineId : sel.previous && sel.previous !== id ? sel.previous : null;
    const next = { format: FORMATS.selection, version: 1, selected: id, previous: prev,
      history: sel.history.concat([{ at: new Date().toISOString(), action, from: sel.selected || (before ? before.engineId + ' (default)' : null), to: id, build: target.engine.build, engineVersion: target.engine.engineVersion }]).slice(-DEFAULTS.historyMax) };
    const w = writeSelection(next); if (!w.ok) return w;
    return { ok: true, action, selected: id, previous: prev, engine: target.engine, selection: next, file: paths.selectionFile };
  }
  const select = (id) => changeSelection(id, 'select').catch((e) => no(CODES.unknown, msgOf(e)));
  async function rollback() {
    try {
      if (!dd.ok) return dd;
      const sel = readSelection().value;
      if (!sel.previous) return no(CODES.noPrevious, 'There is no previous engine to roll back to (select an engine first, or select a rollback engine by its id)');
      return await changeSelection(sel.previous, 'rollback');
    } catch (e) { return no(CODES.unknown, msgOf(e)); }
  }
  /** list() -> {ok, platform, dataDir, selection, current, devOverride, engines[], usable[], rejected[], trust} */
  async function list(opts) {
    try {
      const all = await verifyAll(opts), sel = readSelection(), cur = await current();
      const dev = devPath() ? await devOverride() : null, engines = all.map(engineSummary);
      if (dev) engines.push(engineSummary(dev.ok ? dev.engine : dev));
      const t = trustStore();
      return { ok: true, managerVersion: MANAGER_VERSION, platform: host, dataDir: paths.dataDir, dataDirProblem: dd.ok ? null : dd.message, selectionFile: paths.selectionFile,
        selection: sel.value, selectionProblem: sel.problem || null, current: cur.ok ? { engineId: cur.engine.engineId, how: cur.how, label: cur.engine.label } : { code: cur.code, message: cur.message },
        devOverride: dev ? { set: true, usable: !!dev.ok, label: DEV_LABEL } : { set: false }, engines, usable: engines.filter((x) => x.usable).map((x) => x.engineId),
        rejected: engines.filter((x) => !x.usable).map((x) => ({ engineId: x.engineId, code: x.code, reason: x.reason })),
        trust: { ok: t.ok, shipped: t.shipped, user: t.user, problems: t.problems } };
    } catch (e) { return no(CODES.unknown, 'list failed: ' + msgOf(e)); }
  }
  async function compatible(idOrEngine, features) {
    const v = typeof idOrEngine === 'string' ? await verify(idOrEngine) : { ok: true, engine: idOrEngine };
    if (!v.ok) return v;
    return Object.assign({ engineId: v.engine.engineId }, v.engine.compatible(features));
  }
  async function hardware(id) {
    const v = id ? await verify(id) : await current();
    if (!v.ok) return v;
    const e = v.engine;
    if (!e.has('hardware')) return no(CODES.featureMissing, 'Engine ' + e.engineId + ' (' + e.engineVersion + ') has no --hardware verb (' + e.capabilitiesSource + ')', { engineId: e.engineId });
    const r = await e.bridge({ workBase: c.workBase, appRoot: root }).hardware({ timeoutMs: c.hardwareTimeoutMs || DEFAULTS.hardwareTimeoutMs });
    if (!r.ok) return Object.assign(no(r.code, '--hardware failed: ' + r.message), { engineId: e.engineId, label: e.label });
    return { ok: true, engineId: e.engineId, label: e.label, devOverride: e.devOverride, hardware: r.info, note: 'recommendations are advice; nothing is applied' };
  }

  // ---------------------------------------------------------------------------------------------- install
  function packageWritable() {
    if (typeof c.packageWritable === 'boolean') return c.packageWritable;
    try { fs.accessSync(paths.solvers, fs.constants.W_OK); const t = fs.mkdtempSync(path.join(paths.solvers, '.write-test-')); fs.rmSync(t, { recursive: true, force: true }); return true; } catch (e) { return false; }
  }
  /** install(sourceFolder, trustAdditionFile, {to:'auto'|'package'|'user', replace:false}) - verifies the source BEFORE copying, copies
   *  into a temporary folder next to the target, checks the copy, renames it into place, adds the trust entry to the user trust store,
   *  verifies the installed engine through the manager and rolls everything back on any failure. */
  async function install(sourceFolder, trustAdditionFile, opts) {
    const op = opts || {}, steps = [];
    const step = (s) => steps.push(s);
    const refuse = (code, message, extra) => Object.assign(no(code, message), { steps }, extra || {});
    try {
      if (!dd.ok) return refuse(dd.code, dd.message);
      if (typeof sourceFolder !== 'string' || !path.isAbsolute(sourceFolder)) return refuse(CODES.badRequest, 'The engine folder must be an absolute path');
      if (typeof trustAdditionFile !== 'string' || !path.isAbsolute(trustAdditionFile)) return refuse(CODES.trustFile, 'The trust file must be given explicitly as an absolute path (the release\'s TRUSTED-ENGINES-ADDITION.json); an engine folder never trusts itself');
      const src = path.resolve(sourceFolder), mf = path.join(src, MANIFEST_FILE);
      if (insideDir(path.resolve(trustAdditionFile), src)) return refuse(CODES.trustFile, 'The trust file lies inside the engine folder: an engine never vouches for itself (design 2.3); give the release\'s TRUSTED-ENGINES-ADDITION.json from outside the folder');
      const mr = readJsonBytes(mf);
      if (!mr.ok) return refuse(CODES.untrusted, 'The source has no readable ' + MANIFEST_FILE + ': ' + mr.message);
      const m = mr.value, mp = checkManifest(m);
      if (mp.length) return refuse(CODES.untrusted, 'The source manifest is invalid: ' + mp.slice(0, 4).join('; '));
      if (m.filesRelativeTo === 'application') return refuse(CODES.untrusted, 'An installable engine lists its files relative to its own folder');
      const tr = readJsonBytes(trustAdditionFile);
      const tp = tr.ok ? checkTrust(tr.value, 'the trust file') : [tr.message];
      if (tp.length) return refuse(CODES.trustFile, 'The trust file is invalid: ' + tp.slice(0, 4).join('; '));
      const entry = tr.value.engines.find((e) => e.manifestSha256 === mr.sha256);
      if (!entry) return refuse(CODES.untrusted, 'The trust file has no entry for manifest SHA-256 ' + mr.sha256);
      const dis = trustDisagrees(entry, m); if (dis) return refuse(CODES.untrusted, 'The trust entry does not match the manifest: ' + dis.join('; '));
      step('manifest ' + m.engineId + ' ' + m.engineVersion + ' build ' + m.build + ' trusted by the given trust file (status ' + entry.status + ')');
      // verify the source in place (files, platform, build id, capabilities) - nothing is copied before this passed
      const fc = await checkFiles(src, m); if (!fc.ok) return refuse(CODES.fileMismatch, 'Source file check failed: ' + fc.problems.slice(0, 4).join('; '));
      step('source files verified (' + fc.files.length + ')');
      if (m.platform !== host) return refuse(CODES.platformMismatch, 'The engine is for ' + m.platform + '; this computer is ' + host);
      const program = path.resolve(src, ...m.program.split('/'));
      const bi = await probeBuild(program, m.build, o); if (!bi.ok) return refuse(bi.code, 'Source: ' + bi.reason);
      if (m.apiVersion === null) { if (!LEGACY_PROFILES[m.build]) return refuse(CODES.apiIncompatible, 'Source: no apiVersion and not a known legacy build'); }
      else { const pc = await probeCapabilities(program, { apiVersion: m.apiVersion, build: m.build, platform: m.platform, engineVersion: m.engineVersion, resultCompatibleWith: m.resultCompatibleWith }, o); if (!pc.ok) return refuse(pc.code, 'Source: ' + pc.reason); }
      step('source program verified (--build-id ' + bi.build + (m.apiVersion ? ', --capabilities ' + m.apiVersion : ', legacy profile') + ')');
      // target
      const want = op.to || 'auto';
      if (!['auto', 'package', 'user'].includes(want)) return refuse(CODES.badRequest, 'to must be auto, package or user');
      const pkgOk = packageWritable(), toPkg = want === 'package' || (want === 'auto' && pkgOk);
      if (want === 'package' && !pkgOk) return refuse(CODES.installFailed, 'The package folder ' + display(paths.solvers) + ' is not writable');
      const parent = toPkg ? paths.solvers : paths.userEngines, dest = path.join(parent, m.engineId);
      if (insideDir(dest, src) || insideDir(src, dest)) return refuse(CODES.badRequest, 'The source folder and the target folder overlap');
      const existing = discover().filter((x) => x.folderName === m.engineId);
      const other = existing.find((x) => path.resolve(x.folder) !== path.resolve(dest));
      if (other) return refuse(CODES.installExists, 'An engine ' + m.engineId + ' already exists in the ' + other.origin + ' engines (' + display(other.folder) + ')');
      if (fs.existsSync(dest) && !op.replace) return refuse(CODES.installExists, 'The engine ' + m.engineId + ' is already installed at ' + display(dest) + ' (use replace)');
      step('target ' + (toPkg ? 'package' : 'user') + ' engines: ' + dest);
      fs.mkdirSync(parent, { recursive: true });
      const tmp = fs.mkdtempSync(path.join(parent, '.install-' + m.engineId + '-'));
      let backup = null, moved = false;
      const userTrustBefore = fs.existsSync(paths.userTrustFile) ? fs.readFileSync(paths.userTrustFile) : null;
      const undo = (why) => {
        const u = [];
        try { if (moved) { fs.rmSync(dest, { recursive: true, force: true }); u.push('removed ' + dest); } } catch (e) { u.push('could not remove ' + dest + ': ' + msgOf(e)); }
        try { if (backup && fs.existsSync(backup)) { fs.renameSync(backup, dest); u.push('restored the previous folder'); } } catch (e) { u.push('could not restore the previous folder from ' + backup + ': ' + msgOf(e)); }
        try { if (fs.existsSync(tmp)) fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { u.push('could not remove ' + tmp); }
        try { if (userTrustBefore === null) fs.rmSync(paths.userTrustFile, { force: true }); else fs.writeFileSync(paths.userTrustFile, userTrustBefore); u.push('user trust store restored'); } catch (e) { u.push('could not restore the user trust store: ' + msgOf(e)); }
        cache.clear();
        return refuse(CODES.installFailed, 'Install failed and was rolled back: ' + why, { rolledBack: u });
      };
      try {
        for (const f of m.files) {
          const from = path.resolve(src, ...f.path.split('/')), to = path.resolve(tmp, ...f.path.split('/'));
          fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to);
          try { fs.chmodSync(to, fs.statSync(from).mode & 0o777); } catch (e) { /* Windows */ }
        }
        fs.copyFileSync(mf, path.join(tmp, MANIFEST_FILE));
        if (typeof op.testHook === 'function') await op.testHook('copied', { tmp, dest });
        const cc = await checkFiles(tmp, m), mc = await MB.sha256File(path.join(tmp, MANIFEST_FILE));
        if (!cc.ok || !mc.ok || mc.sha256 !== mr.sha256) return undo('the copy does not match the manifest: ' + cc.problems.concat(mc.ok && mc.sha256 === mr.sha256 ? [] : ['manifest copy differs']).slice(0, 3).join('; '));
        step('copy verified');
        const rt = op.renameForTest || {};   // tests only: { rename, platform, delays }
        const retried = (what) => (n, code, ms) => step(what + ': rename attempt ' + n + ' failed with ' + code + ' (a file still in use); retrying in ' + ms + ' ms');
        if (fs.existsSync(dest)) { backup = path.join(parent, '.replaced-' + m.engineId + '-' + crypto.randomBytes(4).toString('hex')); await renameDir(dest, backup, { rename: rt.rename, platform: rt.platform, delays: rt.delays, onRetry: retried('previous folder') }); step('previous folder moved aside'); }
        await renameDir(tmp, dest, { rename: rt.rename, platform: rt.platform, delays: rt.delays, onRetry: retried('new folder') }); moved = true; step('renamed into place');
        // trust entry -> user trust store (the shipped trust store is never changed)
        const ut = userTrustBefore ? (() => { try { const v = JSON.parse(userTrustBefore.toString('utf8')); return checkTrust(v).length ? null : v; } catch (e) { return null; } })() : null;
        const store = ut || { format: FORMATS.trust, version: 1, engines: [] };
        store.engines = store.engines.filter((e) => e.engineId !== m.engineId).concat([Object.assign({}, entry, { addedFrom: path.basename(trustAdditionFile), addedAt: new Date().toISOString() })]);
        const w = writeJsonAtomic(paths.userTrustFile, store); if (!w.ok) return undo('cannot write the user trust store: ' + w.message);
        step('trust entry added to ' + paths.userTrustFile);
        if (typeof op.testHook === 'function') await op.testHook('trusted', { dest });
        cache.clear();
        const v = await verify(m.engineId, { refresh: true });
        if (!v.ok) return undo('the installed engine failed verification: ' + v.code + ' ' + v.reason);
        step('installed engine verified');
        if (backup) { try { fs.rmSync(backup, { recursive: true, force: true }); } catch (e) { step('note: could not remove ' + backup); } }
        const sel = readSelection().value;
        if (dd.ok) { sel.history = sel.history.concat([{ at: new Date().toISOString(), action: 'install', engineId: m.engineId, build: m.build, to: toPkg ? 'package' : 'user', replaced: !!backup }]).slice(-DEFAULTS.historyMax); writeSelection(sel); }
        return { ok: true, engineId: m.engineId, engineVersion: m.engineVersion, build: m.build, folder: dest, target: toPkg ? 'package' : 'user', replaced: !!backup, trustFile: paths.userTrustFile, engine: v.engine, steps };
      } catch (e) { return undo(msgOf(e)); }
    } catch (e) { return refuse(CODES.installFailed, 'Install failed: ' + msgOf(e)); }
  }

  Object.assign(mgr, { config: Object.freeze({ root, platform: host, dataDir: paths.dataDir, dataDirSource: dd.ok ? dd.source : null }), paths, dataDirProblem: dd.ok ? null : dd,
    discover, trustStore, verifyAll, verify, devOverride, current, select, rollback, list, compatible, hardware, install,
    selection: () => readSelection().value, previous: () => readSelection().value.previous, clearCache: () => { cache.clear(); devCache = null; } });
  return Object.freeze(mgr);
}

module.exports = Object.freeze({
  MANAGER_VERSION, ENGINE_API, APP_ROOT, SOLVERS_DIR, MANIFEST_FILE, TRUST_FILE, USER_TRUST_FILE, SELECTION_FILE, USER_ENGINES_DIR, DATA_DIR_NAME, ENV, FORMATS, STATUSES, PLATFORMS,
  CODES, REJECTION_CODES, DEFAULTS, LEGACY_PROFILES, DEV_OVERRIDE_ID, DEV_LABEL,
  createManager, renameDir, RENAME_RETRY_CODES, dataDirOf, hostPlatform, versionCompare, checkManifest, checkTrust, trustDisagrees, trustEntryFor, featureOf, compatibility, engineSummary, safeRel,
});
