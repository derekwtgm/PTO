'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.4: the process bridge to the native solver (mwcli of EightMax 5.35).
 *
 * OFFLINE replay analysis only. This is the ONLY Workbench module that starts a process for solver analysis
 * (isolation test). Nothing in gameplay, capture, input, the simulator or the desktop host uses it.
 *
 * Rules:
 *  - child_process.spawn with an absolute program path and an argument ARRAY, never a shell;
 *  - every job writes its files in its own work dir under os.tmpdir()/EightMax-Workbench-Analysis/ (a work dir inside the
 *    application folder is refused) and the dir is removed afterwards unless keep:true; on POSIX the work base is created with mode
 *    0700 and refused when it belongs to another user or is writable by group or others (a shared temp dir);
 *  - timeout and AbortSignal cancellation kill the process tree (Windows: taskkill /T /F, spawned without a shell; Linux: SIGKILL to
 *    every descendant found in /proc, then to mwcli; other POSIX systems: SIGKILL to mwcli, which runs as one process);
 *    (0.37.0 Milestone 6.6: the call resolves only after every killed process has terminated - gone or a zombie - or 2 s passed;
 *    the ones still running are reported in leftoverPids);
 *  - stdout is capped (solver-output-too-large), stderr is truncated;
 *  - exit codes: 0 ok, 1 refused, 2 usage, 3 checkpoint unreadable, 4 save failed, any other code or a signal = crashed;
 *  - stdout is parsed strictly (one JSON object, nothing else) and checked per verb (solver-output-corrupt);
 *  - one job at a time per bridge instance (FIFO queue, or refuse with solver-busy);
 *  - every call resolves to {ok, code?, message?, ms, ...} and never throws.
 * Training is never time-limited: a fixed deal count is passed; a timeout is a failure, not a result.
 * Milestone 6.5 adds (without changing any 6.4 behaviour) the instance verbs capabilities(), hardware() and ranges() of the EightMax
 * Solver API 1.0 (design 2.2) and VERBS_65; analysis/engine-manager.cjs starts engines only through runProcess / create() of this module. */
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), cp = require('node:child_process'), crypto = require('node:crypto');

const BRIDGE_VERSION = 1;
const APP_ROOT = path.resolve(__dirname, '..');
const WORK_DIR_NAME = 'EightMax-Workbench-Analysis';
const CPU_COUNT = Math.max(1, (os.cpus() || []).length || 1);

const LIMITS = Object.freeze({
  deals: Object.freeze({ min: 1000, max: 10000000 }),
  threads: Object.freeze({ min: 1, max: CPU_COUNT }),
  memMiB: Object.freeze({ min: 64, max: 16384 }),
  timeoutMs: Object.freeze({ min: 1000, max: 7200000 }),
});
const DEFAULTS = Object.freeze({
  memMiB: 2048,                          // node/ev/gain state-load budget (mwcli's own default would be 4096)
  threads: 1,                            // ev/gain request threads when the request names none
  timeoutMs: Object.freeze({ buildId: 10000, cudaInfo: 20000, stateInfo: 120000, train: 3600000, node: 600000, ev: 600000, gain: 600000 }),
  maxStdoutBytes: 32 * 1024 * 1024,
  maxStderrBytes: 256 * 1024,
  maxQueue: 16,
  killGraceMs: 3000,
});

const CODES = Object.freeze({
  timeout: 'solver-timeout', cancelled: 'solver-cancelled', outputTooLarge: 'solver-output-too-large', crashed: 'solver-crashed',
  corrupt: 'solver-output-corrupt', refused: 'solver-refused', usage: 'solver-usage-error', checkpointUnreadable: 'solver-checkpoint-unreadable',
  saveFailed: 'solver-save-failed', spawnFailed: 'solver-spawn-failed', badProgram: 'solver-program-invalid', limits: 'solver-limits-refused',
  busy: 'solver-busy', workDir: 'solver-workdir-refused', badRequest: 'solver-bad-request', incomplete: 'solver-training-incomplete',
  internal: 'solver-bridge-error',
});
const EXIT_CODES = Object.freeze({ 0: 'ok', 1: CODES.refused, 2: CODES.usage, 3: CODES.checkpointUnreadable, 4: CODES.saveFailed });
const VERBS = Object.freeze(['buildId', 'train', 'node', 'ev', 'gain', 'cudaInfo', 'stateInfo']);
const VERBS_65 = Object.freeze(['capabilities', 'hardware', 'ranges']);   // 0.37.0 Milestone 6.5: Solver API 1.0 verbs (5.36+)
// 0.37.0 Milestone 6.5 (package T, design 7.1): the heads-up DCFR verbs of mwcli 5.36 (capabilities.huSolver; never sent to an engine without it)
const VERBS_HU = Object.freeze(['huEstimate', 'huSolve', 'huNode', 'huCheck64']);
const HU_DEFAULTS = Object.freeze({
  timeoutMs: Object.freeze({ huEstimate: 300000, huSolve: 3600000, huNode: 600000, huCheck64: 1800000 }),
  // 0.37.0 Milestone 6.6 (package H, design 4 item 6): the linked analyzer sets the --hu-solve limit from a measured time model
  // (analysis/hu-time-limit-0370m66.cjs: floor 3,600 s, ceiling 4 h); the bridge accepts a --hu-solve timeout up to that ceiling (every other
  // verb keeps LIMITS.timeoutMs, at most 2 h). timeoutMs.huSolve (3,600 s, the floor) applies only to a direct caller that passes none.
  solveTimeoutMaxMs: 14400000,
  maxIter: Object.freeze({ min: 1, max: 49000 }), targetPct: Object.freeze({ min: 0.001, max: 100 }),
  cores: Object.freeze(['auto', 'avx2', 'sse', 'gen']),
});
// 0.37.0 Milestone 6.5 package M2: the DCFR solver's own allocation guard (5.36 solver.c memory_limit_mb, 5.35 code: the environment
// variable EIGHTMAX_MEMORY_MIB, default 4096, accepted 32..8192; it compares the compressed solve estimate, i.e. --hu-estimate memMB, before
// allocating and refuses above it). A heads-up verb given a memory argument memMiB sets the guard to min(memMiB, 8192) for its own child,
// so the guard and memMiB= agree up to 8192 MiB; a tree above 8192 MiB cannot be solved by 5.36 (refused before allocating, labelled by the
// linked analyzer). A caller's own EIGHTMAX_MEMORY_MIB (opts.env) is kept.
const HU_GUARD = Object.freeze({ env: 'EIGHTMAX_MEMORY_MIB', defaultMiB: 4096, minMiB: 32, maxMiB: 8192 });
const huGuardMiB = (memMiB) => Math.max(HU_GUARD.minMiB, Math.min(HU_GUARD.maxMiB, Math.floor(memMiB)));
function huGuardEnv(memMiB, env) {
  if (!fin(memMiB) || (isObj(env) && env[HU_GUARD.env] !== undefined)) return env;
  return Object.assign({}, env || {}, { [HU_GUARD.env]: String(huGuardMiB(memMiB)) });
}
const BUILD_LINE = /^EightMaxBuild=([0-9a-f]{16})$/;
const HEX16 = /^[0-9a-f]{16}$/, HEX64 = /^[0-9a-f]{64}$/;

// ---------------------------------------------------------------------------------------------------------------- helpers
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isInt = (v) => Number.isInteger(v);
const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const oneLine = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n || 400);
const sha256Text = (b) => crypto.createHash('sha256').update(b).digest('hex');
function fail(code, message, extra) { return Object.assign({ ok: false, code, message: String(message || code), ms: 0 }, extra || {}); }

/** SHA-256 of a file, streamed. Resolves {ok, sha256, bytes} or {ok:false, code, message}; never rejects. */
function sha256File(file) {
  return new Promise((resolve) => {
    let bytes = 0; const h = crypto.createHash('sha256');
    let s; try { s = fs.createReadStream(file); } catch (e) { resolve({ ok: false, code: 'file-unreadable', message: e.message }); return; }
    s.on('data', (b) => { bytes += b.length; h.update(b); });
    s.on('error', (e) => resolve({ ok: false, code: 'file-unreadable', message: e.message }));
    s.on('end', () => resolve({ ok: true, sha256: h.digest('hex'), bytes }));
  });
}

/** IEEE-754 bits of a double as 16 hex digits (big-endian), the format of mwcli evBits/gainBits. */
function bitsOf(x) { const b = Buffer.alloc(8); b.writeDoubleBE(x); return b.toString('hex'); }

/** Limits check. Only the fields present are checked unless `required` names them. */
function validateLimits(v, required) {
  const problems = [], o = v || {};
  for (const k of required || []) if (o[k] === undefined || o[k] === null) problems.push(k + ' is required');
  const chk = (k, integer) => {
    if (o[k] === undefined || o[k] === null) return;
    const x = o[k], L = LIMITS[k];
    if (typeof x !== 'number' || !Number.isFinite(x) || (integer && !Number.isInteger(x))) problems.push(k + ' must be a ' + (integer ? 'whole' : 'finite') + ' number');
    else if (x < L.min || x > L.max) problems.push(k + ' ' + x + ' is outside ' + L.min + '..' + L.max);
  };
  chk('deals', true); chk('threads', true); chk('memMiB', true); chk('timeoutMs', true);
  return { ok: problems.length === 0, problems };
}

// ------------------------------------------------------------------------------------------------------------- work dirs
function realOrResolved(p) {
  // realpath of the longest existing ancestor + the rest (so a symlinked tmp cannot hide a dir inside the app folder)
  let cur = path.resolve(p); const rest = [];
  for (;;) {
    try { return path.join(fs.realpathSync.native(cur), ...rest.reverse()); } catch (e) { /* walk up */ }
    const up = path.dirname(cur); if (up === cur) return path.resolve(p);
    rest.push(path.basename(cur)); cur = up;
  }
}
function isInside(child, parent) {
  const a = realOrResolved(parent), b = realOrResolved(child);
  const rel = path.relative(process.platform === 'win32' ? a.toLowerCase() : a, process.platform === 'win32' ? b.toLowerCase() : b);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}
function defaultWorkBase() { return path.join(os.tmpdir(), WORK_DIR_NAME); }

/** POSIX: why a dir is not private to this user (null when it is): another owner, or writable by group / others. Windows: null. */
function privateDirProblem(dir) {
  if (process.platform === 'win32' || typeof process.getuid !== 'function') return null;
  try {
    const st = fs.statSync(dir);
    if (!st.isDirectory()) return dir + ' is not a directory';
    if (st.uid !== process.getuid()) return dir + ' belongs to another user (uid ' + st.uid + ', this process runs as uid ' + process.getuid() + ')';
    if (st.mode & 0o022) return dir + ' is writable by group or others (mode ' + (st.mode & 0o777).toString(8) + ')';
    return null;
  } catch (e) { return 'cannot check ' + dir + ': ' + e.message; }
}

/** Creates a fresh job dir under the work base. {ok, dir} or {ok:false, code:'solver-workdir-refused'}. */
function makeJobDir(cfg) {
  const base = path.resolve((cfg && cfg.workBase) || defaultWorkBase()), app = (cfg && cfg.appRoot) || APP_ROOT;
  if (isInside(base, app)) return fail(CODES.workDir, 'Refused: the analysis work dir ' + base + ' is inside the application folder ' + app);
  try {
    fs.mkdirSync(base, { recursive: true, mode: 0o700 });
    if (isInside(base, app)) return fail(CODES.workDir, 'Refused: the analysis work dir resolves inside the application folder');
    const pp = privateDirProblem(base);
    if (pp) return fail(CODES.workDir, 'Refused: the analysis work base is not private to this user: ' + pp + ' (remove it or choose another work dir)');
    const dir = fs.mkdtempSync(path.join(base, 'job-' + process.pid + '-'));
    return { ok: true, dir };
  } catch (e) { return fail(CODES.workDir, 'Cannot create the analysis work dir under ' + base + ': ' + e.message); }
}

/** Removes a job dir; only dirs strictly inside the work base are touched. Returns true when it is gone. */
function removeJobDir(dir, cfg) {
  if (typeof dir !== 'string' || !dir) return false;
  const base = path.resolve((cfg && cfg.workBase) || defaultWorkBase());
  if (!isInside(dir, base) || realOrResolved(dir) === realOrResolved(base)) return false;
  try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }); } catch (e) { /* reported below */ }
  return !fs.existsSync(dir);
}

// ------------------------------------------------------------------------------------------------------------ processes
function childEnv(base, extra) {
  const env = {};
  for (const [k, v] of Object.entries(base || process.env)) if (!/^EM_/.test(k)) env[k] = v;   // EM_* are engine test hooks (cancel timers...)
  return Object.assign(env, extra || {});
}

/** Linux: every descendant of pid (from /proc/<n>/stat), children before grandchildren. Elsewhere: []. */
function descendantsOf(pid) {
  if (process.platform !== 'linux') return [];
  let names; try { names = fs.readdirSync('/proc'); } catch (e) { return []; }
  const kids = new Map();
  for (const n of names) {
    if (!/^\d+$/.test(n)) continue;
    try { const t = fs.readFileSync('/proc/' + n + '/stat', 'utf8'), f = t.slice(t.lastIndexOf(')') + 2).split(' '), pp = Number(f[1]); if (!kids.has(pp)) kids.set(pp, []); kids.get(pp).push(Number(n)); } catch (e) { /* gone */ }
  }
  const out = [], q = [pid];
  while (q.length) { const p = q.shift(); for (const k of kids.get(p) || []) if (!out.includes(k)) { out.push(k); q.push(k); } }
  return out;
}

/** Parses "pid ppid" lines (the Windows process list) and returns every descendant of pid, children before grandchildren. */
function descendantsFromTable(text, pid) {
  const kids = new Map();
  for (const line of String(text || '').split(/\r?\n/)) {
    const m = /^\s*(\d+)\s+(\d+)\s*$/.exec(line); if (!m) continue;
    const c = Number(m[1]), pp = Number(m[2]); if (c === pp) continue;
    if (!kids.has(pp)) kids.set(pp, []); kids.get(pp).push(c);
  }
  const out = [], q = [pid];
  while (q.length) { const p = q.shift(); for (const k of kids.get(p) || []) if (k !== pid && !out.includes(k)) { out.push(k); q.push(k); } }
  return out;
}

/** Windows: every descendant of pid from one Win32_Process listing (PowerShell, at most 3 s); [] elsewhere or on any failure. */
function windowsDescendants(pid) {
  if (process.platform !== 'win32') return Promise.resolve([]);
  const ps = path.join(process.env.SystemRoot || process.env.windir || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  return new Promise((res) => {
    try {
      cp.execFile(ps, ['-NoProfile', '-NonInteractive', '-Command', "Get-CimInstance Win32_Process | ForEach-Object { '{0} {1}' -f $_.ProcessId, $_.ParentProcessId }"],
        { windowsHide: true, timeout: 3000, maxBuffer: 4 * 1024 * 1024 }, (e, out) => res(e && !out ? [] : descendantsFromTable(out, pid)));
    } catch (e) { res([]); }
  });
}

// 0.37.0 M6.6 fix pass (review m2): every run's process gets a run tag in its environment (RUN_TAG_VAR, not an EM_* hook, no effect on
// the engine); its helpers inherit it. When the engine itself has ended but its output pipes are still held open (a grandchild that
// inherited them, now re-parented, so no longer below the engine's pid) and a timeout or cancel fires, the processes carrying the tag
// are found from /proc/<n>/environ and killed (Linux). Node's stdio pipes are socketpairs, so the holders cannot be matched by inode.
const RUN_TAG_VAR = 'EIGHTMAX_BRIDGE_RUN';
let runSeq = 0;
const newRunTag = () => process.pid + '-' + (++runSeq) + '-' + crypto.randomBytes(6).toString('hex');

/** Linux: the processes other than this one whose environment carries RUN_TAG_VAR=tag. Elsewhere, or for no tag: []. */
function taggedProcesses(tag) {
  if (process.platform !== 'linux' || typeof tag !== 'string' || !tag) return [];
  const needle = Buffer.from(RUN_TAG_VAR + '=' + tag + '\0');
  let names; try { names = fs.readdirSync('/proc'); } catch (e) { return []; }
  const out = [];
  for (const n of names) {
    if (!/^\d+$/.test(n) || Number(n) === process.pid) continue;
    try { const env = fs.readFileSync('/proc/' + n + '/environ'); const i = env.indexOf(needle); if (i === 0 || (i > 0 && env[i - 1] === 0)) out.push(Number(n)); } catch (e) { /* gone or not ours */ }
  }
  return out.sort((x, y) => x - y);
}

/** After the engine itself ended: kills the processes of its run that are still running (they hold its output open) and resolves
 *  {leftoverPids} like killTree. Linux only; elsewhere resolves {leftoverPids: []} (documented limit, docs/TEST-EXPECTATION-CHANGES). */
function killRunLeftovers(tag) {
  const procs = taggedProcesses(tag).filter((p) => !terminated(p));
  if (!procs.length) return Promise.resolve({ leftoverPids: [] });
  for (const p of procs) { try { process.kill(p, 'SIGKILL'); } catch (e) { /* gone */ } }
  return waitTerminated(procs, terminated, KILL_WAIT.capMs).then((left) => ({ leftoverPids: left }), () => ({ leftoverPids: procs }));
}

// 0.37.0 Milestone 6.6 (package W1, design 5.2): killTree waits until every killed process has terminated (gone, or a zombie that
// only its parent can reap: a re-parented grandchild cannot be reaped by this process), polling every 25 ms for at most 2 s, and
// reports the pids still running then. runProcess awaits it before it resolves, so a caller that removes the job's files or starts
// another engine right after a timeout or a cancel never races a process that is still being torn down.
const KILL_WAIT = Object.freeze({ capMs: 2000, stepMs: 25 });
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

/** True when pid has terminated: no such process (ESRCH), or (Linux) /proc shows it a zombie or dead, or its /proc entry is gone
 *  (ENOENT: reaped between kill(pid, 0) and the read). EPERM = a process of another user holds the pid: not ours, treated as running. */
function terminated(pid) {
  try { process.kill(pid, 0); } catch (e) { return e.code === 'ESRCH'; }
  if (process.platform !== 'linux') return false;
  try { const t = fs.readFileSync('/proc/' + pid + '/stat', 'utf8'), st = t.charAt(t.lastIndexOf(')') + 2); return st === 'Z' || st === 'X' || st === 'x'; }
  catch (e) { return e.code === 'ENOENT' || e.code === 'ESRCH'; }
}

/** Polls until every pid of `pids` has terminated (isDone(pid)) or capMs passed; resolves the pids still running (ascending). */
async function waitTerminated(pids, isDone, capMs) {
  const end = Date.now() + capMs;
  let left = pids.filter((p) => !isDone(p));
  while (left.length && Date.now() < end) { await pause(KILL_WAIT.stepMs); left = left.filter((p) => !isDone(p)); }
  return left.sort((a, b) => a - b);
}

/** Kills the process tree of child and resolves {leftoverPids:[...]} once every killed process has terminated or the 2 s cap passed
 *  (Windows: the tree is listed first (PowerShell, at most 3 s), then taskkill /T /F (at most 5 s), then every listed pid is polled the
 *  same way; NOT RUN on Windows in this tree's checks - the Windows CI job runs tests/mwcli-bridge-0370m66.test.cjs).
 *  POSIX: the kill signals are sent synchronously, before the first await (the process 'exit' handler relies on that). Never rejects. */
function killTree(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return Promise.resolve({ leftoverPids: [] });
  const childDone = (p) => child.exitCode !== null || child.signalCode !== null || terminated(p);
  if (process.platform === 'win32') {
    // 0.37.0 M6.6 fix pass (review m1): the tree is listed BEFORE taskkill runs (a Windows process keeps its ParentProcessId after its
    // parent died), and every listed pid is polled afterwards, not only mwcli: taskkill /F ends processes asynchronously.
    const tk = path.join(process.env.SystemRoot || process.env.windir || 'C:\\Windows', 'System32', 'taskkill.exe');
    const sigkill = (p) => { try { if (p === child.pid ? child.exitCode === null && child.signalCode === null : !terminated(p)) process.kill(p, 'SIGKILL'); } catch (e) { /* gone */ } };
    return windowsDescendants(child.pid).then((below) => new Promise((res) => {
      try {
        const k = cp.spawn(tk, ['/PID', String(child.pid), '/T', '/F'], { shell: false, windowsHide: true, stdio: 'ignore' });
        const cap = setTimeout(res, 5000);
        k.on('error', () => { clearTimeout(cap); sigkill(child.pid); for (const p of below) sigkill(p); res(); });
        k.on('exit', () => { clearTimeout(cap); res(); });
      } catch (e) { sigkill(child.pid); for (const p of below) sigkill(p); res(); }
    }).then(async () => {
      const mine = new Set([child.pid]), done = (p) => (mine.has(p) ? childDone(p) : terminated(p));
      let left = await waitTerminated([child.pid, ...below], done, 500);
      if (left.length) { for (const p of left) sigkill(p); left = await waitTerminated(left, done, KILL_WAIT.capMs); }
      return { leftoverPids: left };
    })).catch(() => ({ leftoverPids: [child.pid] }));
  }
  const below = descendantsOf(child.pid);   // taken before mwcli dies (its helpers would be re-parented)
  try { child.kill('SIGKILL'); } catch (e) { /* gone */ }
  for (const p of below.slice().reverse()) { try { process.kill(p, 'SIGKILL'); } catch (e) { /* gone */ } }
  const mine = new Set([child.pid]);
  return waitTerminated([child.pid, ...below], (p) => (mine.has(p) ? childDone(p) : terminated(p)), KILL_WAIT.capMs)
    .then((left) => ({ leftoverPids: left }), () => ({ leftoverPids: [child.pid, ...below] }));
}

/** Runs one process. o: {program, args[], runner?, programArgsPrefix?, cwd?, env?, timeoutMs, signal?, maxStdoutBytes?, maxStderrBytes?, ownProcessGroup?}.
 *  ownProcessGroup (0.37.0 M6.5 package P, opt-in; POSIX only): the child gets its own process group, so a terminal Ctrl+C (SIGINT to the
 *  foreground group) reaches only the caller, which decides (the training runner pauses at the next chunk boundary); the child is killed
 *  when this process exits. Windows: unchanged (NOT RUN there).
 *  With `runner` (tests: process.execPath) the spawned file is the runner and the program goes first in the arguments.
 *  Resolves {ok, code, message, exitCode, signal, stdout, stdoutBytes, stdoutSha256, stderr, stderrTruncated, ms, pid, killedFor, leftoverPids}.
 *  0.37.0 Milestone 6.6: after a kill (timeout, cancel, too much output) it resolves only once killTree has seen every killed process
 *  terminate (cap 2 s); leftoverPids lists the ones still running then ([] normally, and always [] when nothing was killed). */
function runProcess(o) {
  return new Promise((resolve) => {
    const t0 = process.hrtime.bigint(), elapsed = () => Math.round(Number(process.hrtime.bigint() - t0) / 1e4) / 100;
    const exe = o.runner || o.program;
    if (typeof exe !== 'string' || !path.isAbsolute(exe)) { resolve(fail(CODES.badProgram, 'The solver program must be an absolute path')); return; }
    if (o.runner && (typeof o.program !== 'string' || !path.isAbsolute(o.program))) { resolve(fail(CODES.badProgram, 'The solver program must be an absolute path')); return; }
    const prefix = o.programArgsPrefix ? o.programArgsPrefix.slice() : (o.runner ? [o.program] : []);
    const argv = prefix.concat(o.args || []);
    if (!argv.every((a) => typeof a === 'string' && !a.includes('\0'))) { resolve(fail(CODES.badRequest, 'Every solver argument must be a string')); return; }
    if (o.signal && o.signal.aborted) { resolve(fail(CODES.cancelled, 'Cancelled before the solver started', { spawned: false })); return; }
    const maxOut = o.maxStdoutBytes || DEFAULTS.maxStdoutBytes, maxErr = o.maxStderrBytes || DEFAULTS.maxStderrBytes;
    let child; const runTag = newRunTag();
    try {
      child = cp.spawn(exe, argv, { shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], cwd: o.cwd || undefined, env: Object.assign({}, o.env || childEnv(), { [RUN_TAG_VAR]: runTag }), detached: o.ownProcessGroup === true && process.platform !== 'win32' });
    } catch (e) { resolve(fail(CODES.spawnFailed, 'Could not start the solver: ' + e.message, { ms: elapsed() })); return; }
    const out = [], err = []; let outBytes = 0, errBytes = 0, errTrunc = false, tooLarge = false, killedFor = null, spawnError = null, done = false, exitInfo = null, graceTimer = null;
    let killing = null;
    // a process that already ended is not 'killed' (killedFor stays null); 0.37.0 M6.6 fix pass (review m2): if its output pipes are
    // still held open then (a grandchild that inherited them), a timeout or cancel kills those holders (Linux) and the answer waits for them
    const kill = (why) => {
      if (killedFor || killing || done) return;
      if (exitInfo) { killing = killRunLeftovers(runTag); return; }
      killedFor = why; killing = killTree(child);
    };
    const timer = setTimeout(() => kill('timeout'), o.timeoutMs);
    const onParentExit = () => killTree(child);   // own process group: no terminal signal ends the child with this process
    if (o.ownProcessGroup === true && process.platform !== 'win32') process.once('exit', onParentExit);
    const onAbort = () => kill('cancel');
    if (o.signal) o.signal.addEventListener('abort', onAbort, { once: true });
    child.stdout.on('data', (b) => {
      if (tooLarge) return;
      outBytes += b.length;
      if (outBytes > maxOut) { tooLarge = true; out.length = 0; kill('output'); return; }
      out.push(b);
    });
    child.stderr.on('data', (b) => {
      if (errBytes >= maxErr) { errTrunc = true; return; }
      const room = maxErr - errBytes; if (b.length > room) { b = b.subarray(0, room); errTrunc = true; }
      errBytes += b.length; err.push(b);
    });
    const finish = () => {
      if (done) return; done = true;
      clearTimeout(timer); if (graceTimer) clearTimeout(graceTimer); process.removeListener('exit', onParentExit);
      if (o.signal) o.signal.removeEventListener('abort', onAbort);
      const ms = elapsed(), code = exitInfo ? exitInfo.code : null, sig = exitInfo ? exitInfo.signal : null;
      const stdoutBuf = Buffer.concat(out), stderr = Buffer.concat(err).toString('utf8');
      const base = { ms, exitCode: code, signal: sig, stdout: tooLarge ? '' : stdoutBuf.toString('utf8'), stdoutBytes: outBytes,
        stdoutSha256: killedFor || tooLarge ? null : sha256Text(stdoutBuf), stderr, stderrTruncated: errTrunc, pid: child.pid || null, killedFor, leftoverPids: [] };
      let r;
      if (tooLarge) r = fail(CODES.outputTooLarge, 'The solver printed more than ' + maxOut + ' bytes' + (killedFor === 'output' ? ' and was stopped' : ''), base);
      else if (killedFor === 'timeout') r = fail(CODES.timeout, 'The solver exceeded ' + o.timeoutMs + ' ms and was stopped', base);
      else if (killedFor === 'cancel') r = fail(CODES.cancelled, 'The solver run was cancelled and stopped', base);
      else if (spawnError) r = fail(CODES.spawnFailed, 'Could not start the solver: ' + spawnError.message, base);
      else if (sig) r = fail(CODES.crashed, 'The solver ended by signal ' + sig, base);
      else if (code === 0) r = Object.assign({ ok: true, code: 'ok', message: 'ok' }, base);
      else if (EXIT_CODES[code]) r = fail(EXIT_CODES[code], 'mwcli exit ' + code + ': ' + (oneLine(stderr) || 'no message'), base);
      else r = fail(CODES.crashed, 'The solver ended with exit code ' + code + (oneLine(stderr) ? ': ' + oneLine(stderr) : ''), base);
      if (!killing) { resolve(r); return; }
      killing.then((k) => {
        const left = k && Array.isArray(k.leftoverPids) ? k.leftoverPids : [];
        r.leftoverPids = left;
        if (left.length) r.message += ' (' + left.length + ' process(es) still running ' + KILL_WAIT.capMs + ' ms after the kill: pid ' + left.join(', ') + ')';
        resolve(r);
      }, () => resolve(r));
    };
    child.on('error', (e) => { if (!spawnError) spawnError = e; if (child.pid === undefined) { exitInfo = { code: null, signal: null }; finish(); } });
    child.on('exit', (code, signal) => { exitInfo = { code, signal }; graceTimer = setTimeout(finish, DEFAULTS.killGraceMs); });
    child.on('close', (code, signal) => { if (!exitInfo) exitInfo = { code, signal }; finish(); });
  });
}

// -------------------------------------------------------------------------------------------------------- parse + schema
/** Strict parse: the whole stdout must be exactly one JSON object. */
function parseStrict(text) {
  const raw = String(text || ''), t = raw.trim();
  if (raw.charCodeAt(0) === 0xfeff) return { ok: false, problems: ['output starts with a byte order mark'] };
  if (!t) return { ok: false, problems: ['empty output'] };
  if (t[0] !== '{') return { ok: false, problems: ['output is not a JSON object'] };
  try { const v = JSON.parse(t); return isObj(v) ? { ok: true, value: v } : { ok: false, problems: ['output is not a JSON object'] }; }
  catch (e) { return { ok: false, problems: ['invalid JSON: ' + oneLine(e.message, 160)] }; }
}

function checkFreqs(arr, n, label, problems, needSum) {
  if (arr === null || arr === undefined) return;
  if (!Array.isArray(arr) || arr.length !== n) { problems.push(label + ' must be an array of ' + n); return; }
  let s = 0;
  for (const x of arr) { if (!fin(x) || x < 0 || x > 1) { problems.push(label + ' has a value that is not a finite frequency in [0,1]'); return; } s += x; }
  if (needSum && Math.abs(s - 1) > 1e-6) problems.push(label + ' sums to ' + s + ', not 1');
}
function checkEvRow(h, n, label, problems) {
  if (!isObj(h)) { problems.push(label + ' is not an object'); return; }
  if (h.ev !== undefined && h.ev !== null) {
    if (!Array.isArray(h.ev) || h.ev.length !== n) { problems.push(label + '.ev must be an array of ' + n); return; }
    if (h.ev.some((x) => x !== null && !fin(x))) problems.push(label + '.ev has a non-number');
    if (h.available === true && h.ev.some((x) => !fin(x))) problems.push(label + '.ev has a missing value although the hand is available');
    if (h.evBits !== undefined && h.evBits !== null) {
      if (!Array.isArray(h.evBits) || h.evBits.length !== n) problems.push(label + '.evBits must be an array of ' + n);
      else h.evBits.forEach((b, i) => {
        if (b === null) { if (h.ev[i] !== null) problems.push(label + '.evBits[' + i + '] is null for a number'); return; }
        if (typeof b !== 'string' || !HEX16.test(b)) problems.push(label + '.evBits[' + i + '] is not 16 hex digits');
        else if (fin(h.ev[i]) && bitsOf(h.ev[i]) !== b) problems.push(label + '.evBits[' + i + '] does not match ev[' + i + ']');
      });
    }
  }
  if (h.strategy !== undefined && h.strategy !== null) checkFreqs(h.strategy, n, label + '.strategy', problems, true);
}

const SCHEMA = Object.freeze({
  train(v) {
    const p = [];
    for (const k of ['protocol', 'iterations', 'trainingDeals', 'rows', 'states', 'threads']) if (!isInt(v[k]) || v[k] < 0) p.push(k + ' must be a whole number >= 0');
    for (const k of ['wallSeconds', 'processPeakRssMiB']) if (!fin(v[k]) || v[k] < 0) p.push(k + ' must be a finite number >= 0');
    if (typeof v.cancelled !== 'boolean') p.push('cancelled must be a boolean');
    if (!isObj(v.trainer)) p.push('trainer must be an object');
    if (v.attemptedDealsThisSession !== undefined && !isInt(v.attemptedDealsThisSession)) p.push('attemptedDealsThisSession must be a whole number');
    return p;
  },
  node(v) {
    const p = [];
    if (typeof v.engine !== 'string') p.push('engine must be a string');
    if (!isObj(v.study)) p.push('study must be an object');
    const n = v.node;
    if (!isObj(n)) { p.push('node must be an object'); return p; }
    if (typeof n.kind !== 'string' || typeof n.street !== 'string') p.push('node.kind/street must be strings');
    if (!isInt(n.stateId)) p.push('node.stateId must be a whole number');
    if (!fin(n.pot) || !fin(n.price)) p.push('node.pot/price must be finite numbers');
    if (n.kind === 'decision' && !isInt(n.actor)) p.push('node.actor must be a whole number');
    if (!Array.isArray(v.history) || v.history.some((h) => !isObj(h))) p.push('history must be an array of objects');
    if (!Array.isArray(v.actions) || v.actions.length > 8) { p.push('actions must be an array of at most 8'); return p; }
    v.actions.forEach((a, i) => { if (!isObj(a) || !isInt(a.slot) || a.slot < 0 || a.slot > 7 || typeof a.name !== 'string' || !fin(a.to)) p.push('actions[' + i + '] must be {slot 0..7, name, to}'); });
    const k = v.actions.length;
    if (v.hands !== undefined) {
      if (!isObj(v.hands) || !Array.isArray(v.hands.items)) p.push('hands.items must be an array');
      else v.hands.items.forEach((it, i) => {
        if (!isObj(it) || !isInt(it.i) || !Array.isArray(it.cards) || it.cards.length !== 2 || it.cards.some((c) => !isInt(c) || c < 0 || c > 51)) { p.push('hands.items[' + i + '] must be {i, cards[2]}'); return; }
        checkFreqs(it.average, k, 'hands.items[' + i + '].average', p, true);
        checkFreqs(it.current, k, 'hands.items[' + i + '].current', p, true);
      });
    }
    if (v.aggregate !== undefined && isObj(v.aggregate)) checkFreqs(v.aggregate.average, k, 'aggregate.average', p, true);
    return p;
  },
  ev(v) {
    const p = [];
    if (typeof v.engine !== 'string') p.push('engine must be a string');
    if (!isObj(v.node) || !isInt(v.node.stateId)) p.push('node.stateId must be a whole number');
    if (v.status !== 'completed' && v.status !== 'partial') p.push('status must be completed or partial');
    if (typeof v.method !== 'string') p.push('method must be a string');
    if (!Array.isArray(v.actions) || v.actions.length > 8 || v.actions.some((a) => !isObj(a) || !isInt(a.slot) || !fin(a.to))) { p.push('actions must be an array of {slot, to}'); return p; }
    const k = v.actions.length;
    if (!Array.isArray(v.hands)) p.push('hands must be an array');
    else v.hands.forEach((h, i) => checkEvRow(h, k, 'hands[' + i + ']', p));
    if (v.range !== undefined && v.range !== null) checkEvRow(v.range, k, 'range', p);
    return p;
  },
  gain(v) {
    const p = [];
    if (typeof v.engine !== 'string') p.push('engine must be a string');
    if (!Array.isArray(v.seats)) { p.push('seats must be an array'); return p; }
    v.seats.forEach((s, i) => {
      if (!isObj(s) || !isInt(s.seat)) { p.push('seats[' + i + '].seat must be a whole number'); return; }
      // exact/restricted: gain is a number (or null); sampled one-decision deviation: {mean, stdErr, ci95}
      if (isObj(s.gain)) { if (s.gain.mean !== null && !fin(s.gain.mean)) p.push('seats[' + i + '].gain.mean must be a finite number or null'); }
      else if (s.gain !== null && s.gain !== undefined && !fin(s.gain)) p.push('seats[' + i + '].gain must be a finite number, an object or null');
      if (s.gainBits !== undefined && s.gainBits !== null && s.gainBits !== '' && (typeof s.gainBits !== 'string' || !HEX16.test(s.gainBits))) p.push('seats[' + i + '].gainBits is not 16 hex digits');
      else if (fin(s.gain) && typeof s.gainBits === 'string' && HEX16.test(s.gainBits) && bitsOf(s.gain) !== s.gainBits) p.push('seats[' + i + '].gainBits does not match gain');
    });
    if (v.nashConv !== undefined && v.nashConv !== null && !fin(v.nashConv)) p.push('nashConv must be a finite number or null');
    return p;
  },
  cudaInfo(v) { return typeof v.available === 'boolean' ? [] : ['available must be a boolean']; },
  // 0.37.0 Milestone 6.5 (EightMax Solver API 1.0, design 2.2): --capabilities, --hardware, --ranges (5.36 and later; never sent to 5.35)
  capabilities(v) {
    const p = [];
    if (v.format !== 'eightmax-solver-capabilities') p.push('format must be eightmax-solver-capabilities');
    if (typeof v.apiVersion !== 'string' || !/^\d+\.\d+\.\d+$/.test(v.apiVersion)) p.push('apiVersion must be MAJOR.MINOR.PATCH');
    if (typeof v.build !== 'string' || !HEX16.test(v.build)) p.push('build must be 16 hex digits');
    if (typeof v.version !== 'string') p.push('version must be a string');
    if (typeof v.platform !== 'string') p.push('platform must be a string');
    if (!Array.isArray(v.resultCompatibleWith) || v.resultCompatibleWith.some((b) => typeof b !== 'string' || !HEX16.test(b))) p.push('resultCompatibleWith must be a list of builds');
    if (!Array.isArray(v.verbs) || v.verbs.some((x) => typeof x !== 'string')) p.push('verbs must be a list of strings');
    if (!isObj(v.features)) p.push('features must be an object');
    if (v.protocols !== undefined && !(isObj(v.protocols) && Array.isArray(v.protocols.spec) && v.protocols.spec.every(isInt))) p.push('protocols.spec must be a list of whole numbers');
    if (v.limits !== undefined && !isObj(v.limits)) p.push('limits must be an object');
    return p;
  },
  hardware(v) {
    const p = [];
    if (v.format !== 'eightmax-hardware') p.push('format must be eightmax-hardware');
    for (const k of ['logicalProcessors', 'physicalMemoryMiB', 'availableMemoryMiB']) if (!fin(v[k]) || v[k] < 0) p.push(k + ' must be a finite number >= 0');
    if (!isObj(v.recommended)) p.push('recommended must be an object');
    return p;
  },
  ranges(v) {
    const p = [];
    if (v.format !== 'eightmax-ranges') p.push('format must be eightmax-ranges');
    if (!isObj(v.node)) p.push('node must be an object');
    if (!Array.isArray(v.seats)) { p.push('seats must be an array'); return p; }
    v.seats.forEach((s, i) => {
      if (!isObj(s) || !isInt(s.seat) || !isInt(s.total) || s.total < 0) { p.push('seats[' + i + '] must be {seat, total}'); return; }
      if (!Array.isArray(s.reach) || s.reach.length !== s.total || s.reach.some((x) => !fin(x) || x < 0)) p.push('seats[' + i + '].reach must be ' + s.total + ' finite numbers >= 0');
      if (s.usesUniform !== undefined && (!Array.isArray(s.usesUniform) || s.usesUniform.some((x) => !isInt(x) || x < 0 || x >= s.total))) p.push('seats[' + i + '].usesUniform must be range indices');
    });
    return p;
  },
  // 0.37.0 Milestone 6.5 (package T, design 7.1): heads-up DCFR verbs
  huEstimate(v) {
    const p = [];
    if (v.format !== 'eightmax-hu-estimate') p.push('format must be eightmax-hu-estimate');
    if (!isObj(v.stats)) p.push('stats must be an object');
    return p;
  },
  huSolve(v) {
    const p = [];
    if (v.format !== 'eightmax-hu-solve') p.push('format must be eightmax-hu-solve');
    if (!isInt(v.iterations) || v.iterations < 0) p.push('iterations must be a whole number >= 0');
    for (const k of ['exploitabilityPct', 'exploitabilityChips']) if (!fin(v[k]) || v[k] < -1e-9) p.push(k + ' must be a finite number >= 0');
    if (typeof v.targetReached !== 'boolean') p.push('targetReached must be a boolean');
    return p;
  },
  huNode(v) {
    const p = [];
    if (typeof v.type !== 'string') p.push('type must be a string');
    if (!isInt(v.street) || v.street < 0 || v.street > 2) p.push('street must be 0..2');
    if (!fin(v.pot)) p.push('pot must be a finite number');
    if (!Array.isArray(v.board) || v.board.some((c) => !isInt(c) || c < 0 || c > 51)) p.push('board must be cards 0..51');
    if (v.type === 'player') {
      if (!isInt(v.player) || (v.player !== 0 && v.player !== 1)) p.push('player must be 0 or 1');
      if (!Array.isArray(v.actions) || !v.actions.length || v.actions.some((a) => !isObj(a) || !isInt(a.kind) || !fin(a.amt))) p.push('actions must be {kind, amt} items');
      if (v.strategy !== undefined && (!Array.isArray(v.strategy) || v.strategy.some((x) => !fin(x) || x < -1e-9 || x > 1 + 1e-9))) p.push('strategy must be probabilities');
    }
    return p;
  },
  huCheck64(v) { return isObj(v) ? [] : ['the check64 output must be an object']; },
  stateInfo(v) {
    const p = [];
    if (typeof v.path !== 'string') p.push('path must be a string');
    if (!isObj(v.state) || typeof v.state.exists !== 'boolean') { p.push('state.exists must be a boolean'); return p; }
    if (v.state.exists && v.state.sha256 !== undefined && !(typeof v.state.sha256 === 'string' && HEX64.test(v.state.sha256))) p.push('state.sha256 must be 64 hex digits');
    return p;
  },
});

/** Checks a parsed verb output; returns problems[] (empty = fine). */
function checkSchema(verb, value) { return SCHEMA[verb] ? SCHEMA[verb](value) : ['unknown verb ' + verb]; }

function parseVerb(verb, text) {
  const parsed = parseStrict(text);
  if (!parsed.ok) return parsed;
  const problems = checkSchema(verb, parsed.value);
  return problems.length ? { ok: false, problems } : parsed;
}

// ------------------------------------------------------------------------------------------------------- spec / request
function specSource(spec) {
  if (isObj(spec) && typeof spec.specPath === 'string' && spec.protocol === undefined) {
    if (!path.isAbsolute(spec.specPath)) return fail(CODES.badRequest, 'specPath must be absolute');
    let text; try { text = fs.readFileSync(spec.specPath, 'utf8'); } catch (e) { return fail(CODES.badRequest, 'Cannot read the spec: ' + e.message); }
    const p = parseStrict(text); if (!p.ok) return fail(CODES.badRequest, 'The spec file is not a JSON object');
    return { ok: true, path: spec.specPath, text, value: p.value };
  }
  if (isObj(spec) && typeof spec.specText === 'string' && spec.protocol === undefined) {
    const p = parseStrict(spec.specText); if (!p.ok) return fail(CODES.badRequest, 'specText is not a JSON object');
    return { ok: true, path: null, text: spec.specText, value: p.value };
  }
  if (isObj(spec)) {
    let text; try { text = JSON.stringify(spec); } catch (e) { return fail(CODES.badRequest, 'The spec cannot be serialised: ' + e.message); }
    return { ok: true, path: null, text, value: spec };
  }
  return fail(CODES.badRequest, 'spec must be an object, {specText} or {specPath}');
}
function checkSpecShape(v) {
  const p = [];
  if (!isInt(v.protocol)) p.push('spec.protocol must be a whole number');
  if (!isInt(v.n) || v.n < 2 || v.n > 8) p.push('spec.n must be 2..8');
  if (!Array.isArray(v.hands)) p.push('spec.hands must be an array');
  return p;
}
function checkRequest(verb, req) {
  const p = [];
  if (!isObj(req)) return ['request must be an object'];
  if (req.path !== undefined && (!Array.isArray(req.path) || req.path.length > 480 || req.path.some((s) => !isInt(s) || s < 0 || s > 7))) p.push('request.path must be up to 480 slots 0..7');
  if (req.board !== undefined && (!Array.isArray(req.board) || req.board.length > 5 || req.board.some((c) => !isInt(c) || c < 0 || c > 51))) p.push('request.board must be up to 5 cards 0..51');
  if ((verb === 'ev' || verb === 'gain') && req.threads !== undefined && (!isInt(req.threads) || req.threads < LIMITS.threads.min || req.threads > LIMITS.threads.max)) p.push('request.threads must be ' + LIMITS.threads.min + '..' + LIMITS.threads.max);
  if (verb === 'ev' && req.hands !== undefined && (!Array.isArray(req.hands) || req.hands.length > 64 || req.hands.some((h) => !isInt(h) || h < 0))) p.push('request.hands must be up to 64 range indices');
  return p;
}

// ------------------------------------------------------------------------------------------------------------- instance
/** create(options) -> a bridge bound to one program.
 *  options: {program (absolute path), runner?, programArgsPrefix? (tests only: a fake script run by process.execPath),
 *            env? (extra child env), workBase?, appRoot?, whenBusy:'queue'|'refuse' (default queue), maxQueue?, maxStdoutBytes?, maxStderrBytes?} */
function create(options) {
  const o = options || {};
  const cfg = Object.freeze({
    program: o.program, runner: o.runner || null, programArgsPrefix: o.programArgsPrefix ? Object.freeze(o.programArgsPrefix.slice()) : null,
    env: Object.freeze(Object.assign({}, o.env || {})), workBase: path.resolve(o.workBase || defaultWorkBase()), appRoot: path.resolve(o.appRoot || APP_ROOT),
    whenBusy: o.whenBusy === 'refuse' ? 'refuse' : 'queue', maxQueue: isInt(o.maxQueue) && o.maxQueue >= 0 ? o.maxQueue : DEFAULTS.maxQueue,
    maxStdoutBytes: isInt(o.maxStdoutBytes) && o.maxStdoutBytes > 0 ? o.maxStdoutBytes : DEFAULTS.maxStdoutBytes,
    maxStderrBytes: isInt(o.maxStderrBytes) && o.maxStderrBytes > 0 ? o.maxStderrBytes : DEFAULTS.maxStderrBytes,
    ownProcessGroup: o.ownProcessGroup === true,   // package P (training runner): see runProcess
  });
  const queue = []; let active = null; const kept = new Set(); let jobs = 0;

  function exclusive(signal, fn) {
    return new Promise((resolve) => {
      if (active && cfg.whenBusy === 'refuse') { resolve(fail(CODES.busy, 'The solver bridge is busy with another job')); return; }
      if (active && queue.length >= cfg.maxQueue) { resolve(fail(CODES.busy, 'The solver queue is full')); return; }
      const job = { fn, signal, resolve, onAbort: null };
      if (signal) {
        job.onAbort = () => { const i = queue.indexOf(job); if (i >= 0) { queue.splice(i, 1); resolve(fail(CODES.cancelled, 'Cancelled while waiting for the solver', { spawned: false })); } };
        signal.addEventListener('abort', job.onAbort, { once: true });
      }
      queue.push(job); pump();
    });
  }
  function pump() {
    if (active || !queue.length) return;
    const job = queue.shift(); active = job;
    if (job.signal && job.onAbort) job.signal.removeEventListener('abort', job.onAbort);
    Promise.resolve()
      .then(() => (job.signal && job.signal.aborted ? fail(CODES.cancelled, 'Cancelled before the solver started', { spawned: false }) : job.fn()))
      .catch((e) => fail(CODES.internal, 'Bridge error: ' + (e && e.message ? e.message : String(e))))
      .then((r) => { active = null; jobs++; job.resolve(r); pump(); });
  }

  function proc(args, cwd, timeoutMs, signal, extraEnv) {
    return runProcess({ program: cfg.program, runner: cfg.runner, programArgsPrefix: cfg.programArgsPrefix, args, cwd,
      env: childEnv(process.env, Object.assign({}, cfg.env, extraEnv || {})), timeoutMs, signal, maxStdoutBytes: cfg.maxStdoutBytes, maxStderrBytes: cfg.maxStderrBytes, ownProcessGroup: cfg.ownProcessGroup });
  }
  function timeoutOf(verb, opts) {
    const t = opts && opts.timeoutMs !== undefined ? opts.timeoutMs : DEFAULTS.timeoutMs[verb];
    const v = validateLimits({ timeoutMs: t });
    return v.ok ? { ok: true, timeoutMs: t } : fail(CODES.limits, v.problems.join('; '), { problems: v.problems });
  }
  const strip = (r) => { const x = Object.assign({}, r); delete x.stdout; return x; };
  const corrupt = (verb, r, problems) => Object.assign(strip(r), { ok: false, code: CODES.corrupt, message: 'mwcli ' + verb + ' output failed the checks: ' + problems.slice(0, 5).join('; '), problems });

  // --build-id
  function buildId(opts) {
    const op = opts || {}, to = timeoutOf('buildId', op); if (!to.ok) return Promise.resolve(to);
    return exclusive(op.signal, async () => {
      const r = await proc(['--build-id'], undefined, to.timeoutMs, op.signal, op.env);
      if (!r.ok) return Object.assign(strip(r), { verb: 'buildId' });
      const line = r.stdout.trim(), m = BUILD_LINE.exec(line);
      if (!m) return corrupt('buildId', r, ['the output is not one line EightMaxBuild=<16 hex digits>']);
      return Object.assign(strip(r), { verb: 'buildId', buildIdLine: line, build: m[1] });
    });
  }
  // --cuda-info
  function cudaInfo(opts) {
    const op = opts || {}, to = timeoutOf('cudaInfo', op); if (!to.ok) return Promise.resolve(to);
    return exclusive(op.signal, async () => {
      const r = await proc(['--cuda-info'], undefined, to.timeoutMs, op.signal, op.env);
      if (!r.ok) return Object.assign(strip(r), { verb: 'cudaInfo' });
      const p = parseVerb('cudaInfo', r.stdout); if (!p.ok) return corrupt('cudaInfo', r, p.problems);
      return Object.assign(strip(r), { verb: 'cudaInfo', info: p.value });
    });
  }
  // --state-info (exit 1 with JSON = the state is missing or unreadable)
  function stateInfo(statePath, opts) {
    const op = opts || {}, to = timeoutOf('stateInfo', op); if (!to.ok) return Promise.resolve(to);
    if (typeof statePath !== 'string' || !path.isAbsolute(statePath)) return Promise.resolve(fail(CODES.badRequest, 'statePath must be an absolute path'));
    return exclusive(op.signal, async () => {
      const r = await proc(['--state-info', statePath], undefined, to.timeoutMs, op.signal, op.env);
      if (!r.ok && r.code !== CODES.refused) return Object.assign(strip(r), { verb: 'stateInfo' });
      const p = parseVerb('stateInfo', r.stdout); if (!p.ok) return corrupt('stateInfo', r, p.problems);
      return Object.assign(strip(r), { verb: 'stateInfo', info: p.value });
    });
  }

  // training: mwcli spec.json ITER THREADS out.state memMiB [in.state]; on resume ITER are ADDITIONAL iterations.
  // ITER counts BATCHES when the spec has actionStreams "deal" with batchDeals B > 1 (measured: ITER 1250 x B 8 = trainingDeals
  // 10000): ITER = ceil(deals / B) and the deals trained are ITER x B (reported by mwcli as trainingDeals).
  function train(spec, opts) {
    const op = opts || {}, to = timeoutOf('train', op); if (!to.ok) return Promise.resolve(to);
    const lim = validateLimits({ deals: op.deals, threads: op.threads, memMiB: op.memMiB }, ['deals', 'threads', 'memMiB']);
    if (!lim.ok) return Promise.resolve(fail(CODES.limits, 'Training limits refused: ' + lim.problems.join('; '), { problems: lim.problems }));
    const src = specSource(spec); if (!src.ok) return Promise.resolve(src);
    const sp = checkSpecShape(src.value); if (sp.length) return Promise.resolve(fail(CODES.badRequest, sp.join('; '), { problems: sp }));
    if (op.resumeFrom !== undefined && (typeof op.resumeFrom !== 'string' || !path.isAbsolute(op.resumeFrom))) return Promise.resolve(fail(CODES.badRequest, 'resumeFrom must be an absolute path'));
    const B = src.value.batchDeals === undefined ? 1 : src.value.batchDeals, streams = src.value.actionStreams === undefined ? 'shared' : src.value.actionStreams;
    if (!(isInt(B) && B >= 1 && B <= 64)) return Promise.resolve(fail(CODES.badRequest, 'spec.batchDeals must be 1..64'));
    if (B > 1 && streams !== 'deal') return Promise.resolve(fail(CODES.badRequest, 'spec.batchDeals > 1 is used here only with actionStreams "deal"'));
    const iterations = Math.ceil(op.deals / B), expectDeals = iterations * B;
    return exclusive(op.signal, async () => {
      const jd = makeJobDir(cfg); if (!jd.ok) return jd;
      const dir = jd.dir, specFile = path.join(dir, 'spec.json'), stateFile = path.join(dir, 'state.state');
      let keep = false;
      try {
        fs.writeFileSync(specFile, src.text);
        const args = [specFile, String(iterations), String(op.threads), stateFile, String(op.memMiB)].concat(op.resumeFrom ? [op.resumeFrom] : []);
        const r = await proc(args, dir, to.timeoutMs, op.signal, op.env);
        const common = { verb: 'train', deals: op.deals, threads: op.threads, memMiB: op.memMiB, actionStreams: streams, batchDeals: B, iterationsArgument: iterations,
          resumedFrom: op.resumeFrom || null, specSha256: sha256Text(src.text) };
        if (!r.ok) return Object.assign(strip(r), common);
        const p = parseVerb('train', r.stdout); if (!p.ok) return Object.assign(corrupt('train', r, p.problems), common);
        const info = p.value, bad = [];
        if (info.cancelled) return Object.assign(strip(r), common, { ok: false, code: CODES.cancelled, message: 'mwcli reported the training as cancelled', info });
        if (info.limitReached === true) return Object.assign(strip(r), common, { ok: false, code: CODES.incomplete, message: 'mwcli reached its table limit before the requested deals', info });
        if (info.threads < 1 || info.threads > op.threads) bad.push('threads used ' + info.threads + ' outside 1..' + op.threads);   // mwcli may use fewer
        if (info.attemptedDealsThisSession !== undefined && info.attemptedDealsThisSession !== expectDeals) bad.push('attemptedDealsThisSession ' + info.attemptedDealsThisSession + ' != ' + expectDeals);
        if (!op.resumeFrom && info.iterations !== iterations) bad.push('iterations ' + info.iterations + ' != ' + iterations + (B > 1 ? ' (batches of ' + B + ')' : ''));
        if (!op.resumeFrom && info.trainingDeals !== expectDeals) bad.push('trainingDeals ' + info.trainingDeals + ' != ' + expectDeals);
        if (op.resumeFrom && info.iterations < iterations) bad.push('iterations ' + info.iterations + ' < ' + iterations);
        if (bad.length) return Object.assign(corrupt('train', r, bad), common);
        const h = await sha256File(stateFile);
        if (!h.ok) return Object.assign(corrupt('train', r, ['mwcli exited 0 but wrote no readable state file']), common);
        keep = op.keep === true;
        return Object.assign(strip(r), common, {
          totalDeals: info.trainingDeals, totalIterations: info.iterations, threadsUsed: info.threads, info, wallSeconds: info.wallSeconds, peakRssMiB: info.processPeakRssMiB,
          stateSha256: h.sha256, stateBytes: h.bytes, kept: keep,
          jobDir: keep ? dir : null, specPath: keep ? specFile : null, statePath: keep ? stateFile : null,
        });
      } catch (e) {
        return fail(CODES.internal, 'Bridge error: ' + e.message);
      } finally {
        if (keep) kept.add(dir); else removeJobDir(dir, cfg);
      }
    });
  }

  // --node / --ev / --gain spec state request memMiB
  function query(verb, spec, statePath, request, opts) {
    const op = opts || {}, to = timeoutOf(verb, op); if (!to.ok) return Promise.resolve(to);
    const memMiB = op.memMiB === undefined ? DEFAULTS.memMiB : op.memMiB;
    const lim = validateLimits({ memMiB, threads: op.threads });
    if (!lim.ok) return Promise.resolve(fail(CODES.limits, 'Limits refused: ' + lim.problems.join('; '), { problems: lim.problems }));
    const src = specSource(spec); if (!src.ok) return Promise.resolve(src);
    if (typeof statePath !== 'string' || !path.isAbsolute(statePath)) return Promise.resolve(fail(CODES.badRequest, 'statePath must be an absolute path'));
    if (request !== undefined && request !== null && !isObj(request)) return Promise.resolve(fail(CODES.badRequest, 'request must be an object'));
    const req = Object.assign({}, request || {});
    if ((verb === 'ev' || verb === 'gain') && req.threads === undefined) req.threads = op.threads || DEFAULTS.threads;
    const rp = checkRequest(verb, req); if (rp.length) return Promise.resolve(fail(CODES.badRequest, rp.join('; '), { problems: rp }));
    return exclusive(op.signal, async () => {
      const jd = makeJobDir(cfg); if (!jd.ok) return jd;
      const dir = jd.dir;
      try {
        const specFile = src.path || path.join(dir, 'spec.json'), reqFile = path.join(dir, verb + '-request.json'), reqText = JSON.stringify(req);
        if (!src.path) fs.writeFileSync(specFile, src.text);
        fs.writeFileSync(reqFile, reqText);
        const r = await proc(['--' + verb, specFile, statePath, reqFile, String(memMiB)], dir, to.timeoutMs, op.signal, op.env);
        const common = { verb, memMiB, request: req, requestSha256: sha256Text(reqText), specSha256: sha256Text(src.text), statePath };
        if (!r.ok) return Object.assign(strip(r), common);
        const p = parseVerb(verb, r.stdout); if (!p.ok) return Object.assign(corrupt(verb, r, p.problems), common);
        // outputSha256Lf: the same output with LF line ends (mwcli.exe writes CRLF, the Linux build LF): equal on every platform
        const res = Object.assign(strip(r), common, { output: p.value, outputSha256: r.stdoutSha256, outputSha256Lf: typeof r.stdout === 'string' ? lineEndHashes(r.stdout).lf : null });
        if (verb === 'ev') { res.status = p.value.status; res.evBits = p.value.hands.map((h) => h.evBits || null); res.rangeEvBits = p.value.range ? p.value.range.evBits || null : null; }
        if (verb === 'gain') { res.gainBits = p.value.seats.map((s) => s.gainBits || null); res.nashConv = p.value.nashConv === undefined ? null : p.value.nashConv; }
        return res;
      } catch (e) {
        return fail(CODES.internal, 'Bridge error: ' + e.message);
      } finally { removeJobDir(dir, cfg); }
    });
  }

  // 0.37.0 Milestone 6.5: --capabilities and --hardware (one JSON line, no arguments). Call them only for an engine whose capabilities
  // list the verb (analysis/engine-manager.cjs decides; 5.35 has neither verb).
  function infoVerb(verb, flag, opts) {
    const op = opts || {}, t = op.timeoutMs !== undefined ? op.timeoutMs : DEFAULTS.timeoutMs.buildId, v = validateLimits({ timeoutMs: t });
    if (!v.ok) return Promise.resolve(fail(CODES.limits, v.problems.join('; '), { problems: v.problems }));
    return exclusive(op.signal, async () => {
      const r = await proc([flag], undefined, t, op.signal, op.env);
      if (!r.ok) return Object.assign(strip(r), { verb });
      const p = parseVerb(verb, r.stdout); if (!p.ok) return corrupt(verb, r, p.problems);
      return Object.assign(strip(r), { verb, info: p.value, outputSha256: r.stdoutSha256 });
    });
  }
  // --ranges spec state request [memMiB]: per-seat reach at one node (5.36). memMiB is passed only when the caller gives it.
  function ranges(spec, statePath, request, opts) {
    const op = opts || {}, to = timeoutOf('node', op); if (!to.ok) return Promise.resolve(to);
    if (op.memMiB !== undefined) { const lim = validateLimits({ memMiB: op.memMiB }); if (!lim.ok) return Promise.resolve(fail(CODES.limits, 'Limits refused: ' + lim.problems.join('; '), { problems: lim.problems })); }
    const src = specSource(spec); if (!src.ok) return Promise.resolve(src);
    if (typeof statePath !== 'string' || !path.isAbsolute(statePath)) return Promise.resolve(fail(CODES.badRequest, 'statePath must be an absolute path'));
    if (!isObj(request)) return Promise.resolve(fail(CODES.badRequest, 'request must be an object'));
    const req = Object.assign({}, request), rp = checkRequest('ranges', req);
    if (req.seats !== undefined && (!Array.isArray(req.seats) || req.seats.some((x) => !isInt(x) || x < 0 || x > 7))) rp.push('request.seats must be seat numbers 0..7');
    if (rp.length) return Promise.resolve(fail(CODES.badRequest, rp.join('; '), { problems: rp }));
    return exclusive(op.signal, async () => {
      const jd = makeJobDir(cfg); if (!jd.ok) return jd;
      const dir = jd.dir;
      try {
        const specFile = src.path || path.join(dir, 'spec.json'), reqFile = path.join(dir, 'ranges-request.json'), reqText = JSON.stringify(req);
        if (!src.path) fs.writeFileSync(specFile, src.text);
        fs.writeFileSync(reqFile, reqText);
        const r = await proc(['--ranges', specFile, statePath, reqFile].concat(op.memMiB !== undefined ? [String(op.memMiB)] : []), dir, to.timeoutMs, op.signal, op.env);
        const common = { verb: 'ranges', memMiB: op.memMiB === undefined ? null : op.memMiB, request: req, requestSha256: sha256Text(reqText), specSha256: sha256Text(src.text), statePath };
        if (!r.ok) return Object.assign(strip(r), common);
        const p = parseVerb('ranges', r.stdout); if (!p.ok) return Object.assign(corrupt('ranges', r, p.problems), common);
        return Object.assign(strip(r), common, { output: p.value, outputSha256: r.stdoutSha256, outputSha256Lf: lineEndHashes(r.stdout).lf });
      } catch (e) {
        return fail(CODES.internal, 'Bridge error: ' + e.message);
      } finally { removeJobDir(dir, cfg); }
    });
  }

  // 0.37.0 Milestone 6.5 (package T, design 7.1): heads-up DCFR verbs. cfg is a cfg.c JSON object (src/solver-translate-536.js huCfg) or
  // {cfgText}; the solution file (.husol) is written in a job dir that is kept only with opts.keep (cleanup(jobDir) removes it).
  function huTimeout(verb, op) {
    const t = op.timeoutMs !== undefined ? op.timeoutMs : HU_DEFAULTS.timeoutMs[verb];
    // package H: --hu-solve up to HU_DEFAULTS.solveTimeoutMaxMs (4 h); the other verbs as before (LIMITS.timeoutMs)
    if (verb === 'huSolve' && Number.isInteger(t) && t > LIMITS.timeoutMs.max && t <= HU_DEFAULTS.solveTimeoutMaxMs) return { ok: true, timeoutMs: t };
    const v = validateLimits({ timeoutMs: t });
    return v.ok ? { ok: true, timeoutMs: t } : fail(CODES.limits, v.problems.join('; ') + (verb === 'huSolve' ? ' (--hu-solve: up to ' + HU_DEFAULTS.solveTimeoutMaxMs + ')' : ''), { problems: v.problems });
  }
  function huCfgSource(c) {
    if (isObj(c) && typeof c.cfgText === 'string') { const p = parseStrict(c.cfgText); return p.ok ? { ok: true, text: c.cfgText, value: p.value } : fail(CODES.badRequest, 'cfgText is not a JSON object'); }
    if (!isObj(c)) return fail(CODES.badRequest, 'cfg must be an object or {cfgText}');
    let text; try { text = JSON.stringify(c); } catch (e) { return fail(CODES.badRequest, 'The cfg cannot be serialised: ' + e.message); }
    return { ok: true, text, value: c };
  }
  function huCfgShape(v) {
    const p = [];
    if (!Array.isArray(v.board) || v.board.length < 3 || v.board.length > 5) p.push('cfg.board must be 3..5 cards');
    if (!fin(v.pot) || v.pot <= 0) p.push('cfg.pot must be > 0');
    if (!fin(v.stack) || v.stack < 0) p.push('cfg.stack must be >= 0');
    if (!Array.isArray(v.ranges) || v.ranges.length !== 2) p.push('cfg.ranges must be [OOP, IP]');
    return p;
  }
  function huEstimate(cfgIn, opts) {
    const op = opts || {}, to = huTimeout('huEstimate', op); if (!to.ok) return Promise.resolve(to);
    const src = huCfgSource(cfgIn); if (!src.ok) return Promise.resolve(src);
    const sp = huCfgShape(src.value); if (sp.length) return Promise.resolve(fail(CODES.badRequest, sp.join('; '), { problems: sp }));
    return exclusive(op.signal, async () => {
      const jd = makeJobDir(cfg); if (!jd.ok) return jd;
      const dir = jd.dir;
      try {
        const f = path.join(dir, 'cfg.json'); fs.writeFileSync(f, src.text);
        const r = await proc(['--hu-estimate', f], dir, to.timeoutMs, op.signal, op.env);
        const common = { verb: 'huEstimate', cfgSha256: sha256Text(src.text) };
        if (!r.ok) return Object.assign(strip(r), common);
        const p = parseVerb('huEstimate', r.stdout); if (!p.ok) return Object.assign(corrupt('huEstimate', r, p.problems), common);
        return Object.assign(strip(r), common, { output: p.value, outputSha256: r.stdoutSha256 });
      } catch (e) { return fail(CODES.internal, 'Bridge error: ' + e.message); } finally { removeJobDir(dir, cfg); }
    });
  }
  function huSolve(cfgIn, opts) {
    const op = opts || {}, to = huTimeout('huSolve', op); if (!to.ok) return Promise.resolve(to);
    const lim = validateLimits({ threads: op.threads, memMiB: op.memMiB }, ['threads']);
    if (!lim.ok) return Promise.resolve(fail(CODES.limits, 'Limits refused: ' + lim.problems.join('; '), { problems: lim.problems }));
    const mi = op.maxIter === undefined ? 1000 : op.maxIter, tg = op.targetPct === undefined ? 0.5 : op.targetPct, core = op.core === undefined ? 'auto' : op.core;
    const bad = [];
    if (!isInt(mi) || mi < HU_DEFAULTS.maxIter.min || mi > HU_DEFAULTS.maxIter.max) bad.push('maxIter must be ' + HU_DEFAULTS.maxIter.min + '..' + HU_DEFAULTS.maxIter.max);
    if (!fin(tg) || tg < HU_DEFAULTS.targetPct.min || tg > HU_DEFAULTS.targetPct.max) bad.push('targetPct must be ' + HU_DEFAULTS.targetPct.min + '..' + HU_DEFAULTS.targetPct.max);
    if (!HU_DEFAULTS.cores.includes(core)) bad.push('core must be one of ' + HU_DEFAULTS.cores.join(', '));
    if (op.checkEvery !== undefined && !(isInt(op.checkEvery) && op.checkEvery >= 1 && op.checkEvery <= 49000)) bad.push('checkEvery must be 1..49000');
    if (bad.length) return Promise.resolve(fail(CODES.limits, bad.join('; '), { problems: bad }));
    const src = huCfgSource(cfgIn); if (!src.ok) return Promise.resolve(src);
    const sp = huCfgShape(src.value); if (sp.length) return Promise.resolve(fail(CODES.badRequest, sp.join('; '), { problems: sp }));
    return exclusive(op.signal, async () => {
      const jd = makeJobDir(cfg); if (!jd.ok) return jd;
      const dir = jd.dir; let keep = false;
      try {
        const f = path.join(dir, 'cfg.json'), sol = path.join(dir, 'solution.husol'); fs.writeFileSync(f, src.text);
        const args = ['--hu-solve', f, sol, 'target=' + tg, 'maxIter=' + mi, 'threads=' + op.threads, 'core=' + core]
          .concat(op.memMiB !== undefined ? ['memoryMiB=' + op.memMiB] : []).concat(op.checkEvery !== undefined ? ['checkEvery=' + op.checkEvery] : []);
        const env = huGuardEnv(op.memMiB, op.env);
        const r = await proc(args, dir, to.timeoutMs, op.signal, env);
        const common = { verb: 'huSolve', cfgSha256: sha256Text(src.text), maxIter: mi, targetPct: tg, threads: op.threads, core, memMiB: op.memMiB === undefined ? null : op.memMiB,
          engineGuardMiB: env && env[HU_GUARD.env] !== undefined ? Number(env[HU_GUARD.env]) : HU_GUARD.defaultMiB };
        if (!r.ok) return Object.assign(strip(r), common);
        const p = parseVerb('huSolve', r.stdout); if (!p.ok) return Object.assign(corrupt('huSolve', r, p.problems), common);
        if (p.value.iterations > mi) return Object.assign(corrupt('huSolve', r, ['iterations ' + p.value.iterations + ' > maxIter ' + mi]), common);
        const h = await sha256File(sol);
        if (!h.ok) return Object.assign(corrupt('huSolve', r, ['mwcli exited 0 but wrote no readable solution file']), common);
        keep = op.keep === true;
        return Object.assign(strip(r), common, { output: p.value, outputSha256: r.stdoutSha256, iterations: p.value.iterations, exploitabilityPct: p.value.exploitabilityPct,
          exploitabilityChips: p.value.exploitabilityChips, targetReached: p.value.targetReached, solutionSha256: h.sha256, solutionBytes: h.bytes, kept: keep,
          jobDir: keep ? dir : null, solutionPath: keep ? sol : null });
      } catch (e) { return fail(CODES.internal, 'Bridge error: ' + e.message); } finally { if (keep) kept.add(dir); else removeJobDir(dir, cfg); }
    });
  }
  function huQuery(verb, flag, solutionPath, request, opts) {
    const op = opts || {}, to = huTimeout(verb, op); if (!to.ok) return Promise.resolve(to);
    // package M2: opts.memMiB (optional) sets only the solver's load guard (HU_GUARD) of this child: a solution solved under a guard
    // above the default 4096 must be loaded under the same guard
    if (op.memMiB !== undefined) { const lim = validateLimits({ memMiB: op.memMiB }); if (!lim.ok) return Promise.resolve(fail(CODES.limits, 'Limits refused: ' + lim.problems.join('; '), { problems: lim.problems })); }
    if (typeof solutionPath !== 'string' || !path.isAbsolute(solutionPath)) return Promise.resolve(fail(CODES.badRequest, 'solutionPath must be an absolute path'));
    if (verb === 'huNode' && !(isObj(request) && Array.isArray(request.path) && request.path.length <= 480 && request.path.every((x) => isInt(x) && x >= 0 && x <= 51)))
      return Promise.resolve(fail(CODES.badRequest, 'request.path must be up to 480 action indices / cards 0..51'));
    return exclusive(op.signal, async () => {
      const jd = makeJobDir(cfg); if (!jd.ok) return jd;
      const dir = jd.dir;
      try {
        let args = [flag, solutionPath], reqText = null;
        if (verb === 'huNode') { reqText = JSON.stringify({ path: request.path }); const rf = path.join(dir, 'hu-node-request.json'); fs.writeFileSync(rf, reqText); args = args.concat([rf]); }
        const r = await proc(args, dir, to.timeoutMs, op.signal, huGuardEnv(op.memMiB, op.env));
        const common = { verb, solutionPath, request: reqText ? JSON.parse(reqText) : null, requestSha256: reqText ? sha256Text(reqText) : null };
        if (!r.ok) return Object.assign(strip(r), common);
        const p = parseVerb(verb, r.stdout); if (!p.ok) return Object.assign(corrupt(verb, r, p.problems), common);
        return Object.assign(strip(r), common, { output: p.value, outputSha256: r.stdoutSha256, outputSha256Lf: lineEndHashes(r.stdout).lf });
      } catch (e) { return fail(CODES.internal, 'Bridge error: ' + e.message); } finally { removeJobDir(dir, cfg); }
    });
  }

  function cleanup(dir) { const ok = removeJobDir(dir, cfg); if (ok) kept.delete(dir); return ok; }
  function cleanupAll() { let n = 0; for (const d of [...kept]) if (cleanup(d)) n++; return n; }

  return Object.freeze({
    config: cfg,
    buildId, cudaInfo, stateInfo, train,
    // 0.37.0 Milestone 6.5 (additive): the EightMax Solver API 1.0 verbs
    capabilities: (opts) => infoVerb('capabilities', '--capabilities', opts), hardware: (opts) => infoVerb('hardware', '--hardware', opts), ranges,
    // 0.37.0 Milestone 6.5 (package T, additive): heads-up DCFR verbs (engines whose capabilities name huSolver)
    huEstimate, huSolve,
    huNode: (solutionPath, request, opts) => huQuery('huNode', '--hu-node', solutionPath, request, opts),
    huCheck64: (solutionPath, opts) => huQuery('huCheck64', '--hu-check64', solutionPath, null, opts),
    node: (spec, statePath, request, opts) => query('node', spec, statePath, request, opts),
    ev: (spec, statePath, request, opts) => query('ev', spec, statePath, request, opts),
    gain: (spec, statePath, request, opts) => query('gain', spec, statePath, request, opts),
    /** Raw access for other mwcli verbs (argument array only, no work dir management). */
    run: (args, opts) => { const op = opts || {}; const t = validateLimits({ timeoutMs: op.timeoutMs }, ['timeoutMs']); if (!t.ok) return Promise.resolve(fail(CODES.limits, t.problems.join('; '))); return exclusive(op.signal, () => proc(args, op.cwd, op.timeoutMs, op.signal, op.env)); },
    busy: () => !!active, queued: () => queue.length, jobsDone: () => jobs, keptDirs: () => [...kept],
    cleanup, cleanupAll,
  });
}

/** Fields of the --ev output that change from run to run while every EV number stays bit-identical: run times (elapsedMs, deadline,
 *  execution) and the work counters (work.treeVisits and the others depend on the thread scheduling). Any byte or field comparison of
 *  --ev outputs leaves them out (evOutputStable). */
const EV_VOLATILE_FIELDS = Object.freeze(['elapsedMs', 'deadline', 'execution', 'work']);
function evOutputStable(out) { const x = Object.assign({}, out || {}); for (const k of EV_VOLATILE_FIELDS) delete x[k]; return x; }
/** Per-hand fields of the --ev output that hold the solver's INFERENCE statistics (simultaneous intervals, p-values, critical values and
 *  the empirical-Bernstein bounds). mwcli computes them through erfc, pow, log, sin and cos of the C library, which are not correctly
 *  rounded: the same program can print them with a different last binary place on another CPU or C library (Milestone 6.4 round 7: the
 *  Linux build on a GitHub runner printed one Holm-adjusted p-value 0.006107846109778493 where this machine prints ...494, every EV bit
 *  identical). evOutputCompare accepts such a difference ONLY inside these fields, only up to EV_LIBM_REL_TOLERANCE, and lists each one. */
const EV_LIBM_FIELDS = Object.freeze(['multipleComparisons', 'bounded']);
const EV_LIBM_REL_TOLERANCE = 1e-12;
/** Compares two --ev outputs (volatile fields removed): { identical, withinRounding, differences:[{path,a,b}], rounding:[{path,a,b,rel}],
 *  maxRel }. Every value outside hands[i].multipleComparisons / hands[i].bounded (every EV, EV bit, strategy, count and text) must be
 *  identical; a number inside them may differ by at most EV_LIBM_REL_TOLERANCE relative. */
function evOutputCompare(a, b) {
  const differences = [], rounding = [];
  const walk = (x, y, p, libm) => {
    if (typeof x === 'number' && typeof y === 'number') {
      if (Object.is(x, y)) return;
      const rel = Math.abs(x - y) / Math.max(Math.abs(x), Math.abs(y));
      if (libm && Number.isFinite(x) && Number.isFinite(y) && rel <= EV_LIBM_REL_TOLERANCE) rounding.push({ path: p, a: x, b: y, rel });
      else differences.push({ path: p, a: x, b: y });
      return;
    }
    if (Array.isArray(x) && Array.isArray(y)) {
      if (x.length !== y.length) { differences.push({ path: p + '.length', a: x.length, b: y.length }); return; }
      for (let i = 0; i < x.length; i++) walk(x[i], y[i], p + '[' + i + ']', libm);
      return;
    }
    if (x && y && typeof x === 'object' && typeof y === 'object' && !Array.isArray(x) && !Array.isArray(y)) {
      const keys = new Set(Object.keys(x).concat(Object.keys(y)));
      for (const k of keys) {
        if (!(k in x) || !(k in y)) { differences.push({ path: p + '.' + k, a: k in x ? 'present' : 'absent', b: k in y ? 'present' : 'absent' }); continue; }
        walk(x[k], y[k], p + '.' + k, libm || (/^\.hands\[\d+\]$/.test(p) && EV_LIBM_FIELDS.includes(k)));
      }
      return;
    }
    if (x !== y) differences.push({ path: p, a: x, b: y });
  };
  walk(evOutputStable(a), evOutputStable(b), '', false);
  return { identical: differences.length === 0 && rounding.length === 0, withinRounding: differences.length === 0, differences, rounding,
    maxRel: rounding.reduce((m, r) => Math.max(m, r.rel), 0) };
}
/** SHA-256 of a text output with LF line ends and with CRLF line ends (mwcli.exe on Windows writes CRLF, the Linux build LF). */
function lineEndHashes(text) { const lf = String(text).replace(/\r\n/g, '\n'); return { lf: sha256Text(lf), crlf: sha256Text(lf.replace(/\n/g, '\r\n')) }; }

/** Tests only: a fake CLI named by EIGHTMAX_M64_TEST_CLI, run with process.execPath. Production code never calls this. */
function testProgramFromEnv(env) {
  const f = (env || process.env).EIGHTMAX_M64_TEST_CLI;
  if (!f || !path.isAbsolute(f)) return null;
  return Object.freeze({ program: f, runner: process.execPath, programArgsPrefix: Object.freeze([f]) });
}

module.exports = Object.freeze({
  BRIDGE_VERSION, APP_ROOT, WORK_DIR_NAME, LIMITS, DEFAULTS, CODES, EXIT_CODES, VERBS, VERBS_65, VERBS_HU, HU_DEFAULTS, HU_GUARD, huGuardEnv,
  create, runProcess, validateLimits, parseStrict, checkSchema, sha256File, bitsOf,
  defaultWorkBase, makeJobDir, removeJobDir, isInside, testProgramFromEnv, killTree, terminated, KILL_WAIT, EV_VOLATILE_FIELDS, evOutputStable, EV_LIBM_FIELDS, EV_LIBM_REL_TOLERANCE, evOutputCompare, lineEndHashes, privateDirProblem, descendantsOf,
  descendantsFromTable, windowsDescendants, RUN_TAG_VAR, taggedProcesses, killRunLeftovers,
});
