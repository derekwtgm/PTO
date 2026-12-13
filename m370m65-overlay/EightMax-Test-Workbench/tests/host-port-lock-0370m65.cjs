'use strict';
// EightMax Test Workbench 0.37.0 Milestone 6.5 (package R) TEST HELPER: one test file at a time binds the desktop host port 48713.
//
// The intermittent failure of the Mono host check in tests/host-slots-0370m62.test.cjs (Linux CI, the parallel complete suite
// node --test --test-concurrency=4: Milestone 6.2 RC1, 6.3, and 6.4 release run 5; alone it passed 3 of 3 each time): "condition not
// reached" after 21.1 s (release run 5), "the host it started wrote no ready file within 20 s" (6.2 RC1). Its cause was NEVER OBSERVED (the
// old test discarded the host's stderr). HYPOTHESIS: three test files bind the FIXED port 48713 of the real DesktopHost.cs under Mono -
// host-slots-0370m62 (the real host process), windows-repairs-028 (four host processes in a row, and the protocol harness), and http-029
// (the corpus replay); host-slots checked that the port was free and then started its host, and a host of another file could take the
// port in between (the DesktopHost then stops at once: "Port 48713 on 127.0.0.1 is already in use", exit 1). A slow start under load is
// the other candidate; host-slots now keeps the host's stderr and reports the time to ready, so a Mono/CI run can tell them apart.
//
// This lock serialises those files across processes: an exclusive lock file in the temporary folder, created atomically ('wx'); its
// holder's process id is in it, and a lock whose holder no longer runs is taken over. Waiting is bounded; a holder releases it in finally
// (and at process exit). It changes no assertion of any test.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');

const PORT = 48713;
const FILE = path.join(os.tmpdir(), 'eightmax-test-port-' + PORT + '.lock');
const held = new Map();   // token -> lock file

function alive(pid) { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } }

/** One attempt: true when this process now holds the lock (file names it), false when another live process holds it. */
function tryOnce(file, token) {
  try {
    const fd = fs.openSync(file, 'wx');
    try { fs.writeSync(fd, JSON.stringify({ pid: process.pid, token, at: new Date().toISOString(), argv: process.argv.slice(1, 3) })); } finally { fs.closeSync(fd); }
    return true;
  } catch (e) { if (e.code !== 'EEXIST') throw e; }
  let info = null; try { info = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return false; }   // being written: try again
  if (info && Number.isInteger(info.pid) && !alive(info.pid)) {
    // its holder has gone (a crashed test): take it over, but only if it is still the same lock
    try { const again = JSON.parse(fs.readFileSync(file, 'utf8')); if (again.token === info.token) fs.unlinkSync(file); } catch (e) { /* another process took it over */ }
  }
  return false;
}

function release(lock) {
  if (!lock || !held.has(lock.token)) return;
  held.delete(lock.token);
  try { const info = JSON.parse(fs.readFileSync(lock.file, 'utf8')); if (info.token === lock.token) fs.unlinkSync(lock.file); } catch (e) { /* already gone */ }
}
process.on('exit', () => { for (const [token, file] of [...held]) release({ token, file }); });

/** Wait (bounded) for the lock. Resolves { file, token, waitedMs, release() } or null when waitMs passed. */
async function acquire(opts = {}) {
  const file = opts.file || FILE, waitMs = opts.waitMs == null ? 120000 : opts.waitMs, token = crypto.randomBytes(12).toString('hex'), t0 = Date.now();
  for (;;) {
    if (tryOnce(file, token)) { held.set(token, file); const lock = { file, token, waitedMs: Date.now() - t0 }; lock.release = () => release(lock); return lock; }
    if (Date.now() - t0 >= waitMs) return null;
    await new Promise((r) => setTimeout(r, 100));
  }
}

/** The same, synchronous (for tests that run the harness with execFileSync). */
function acquireSync(opts = {}) {
  const file = opts.file || FILE, waitMs = opts.waitMs == null ? 120000 : opts.waitMs, token = crypto.randomBytes(12).toString('hex'), t0 = Date.now();
  const nap = new Int32Array(new SharedArrayBuffer(4));
  for (;;) {
    if (tryOnce(file, token)) { held.set(token, file); const lock = { file, token, waitedMs: Date.now() - t0 }; lock.release = () => release(lock); return lock; }
    if (Date.now() - t0 >= waitMs) return null;
    Atomics.wait(nap, 0, 0, 100);
  }
}

module.exports = { PORT, FILE, acquire, acquireSync, alive };
