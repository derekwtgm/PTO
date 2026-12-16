'use strict';
// 0.37.0 M6.6 package SP: test-side cleanup of a spawned input driver (docs/SOLVER-POOL-TIMEOUT-0.37.0-M6.6.md).
// DriverSession.close() asks the driver to shut down and then ends its stdin (spawnTransport.close). A driver that does not end on
// stdin EOF (hung, or still starting under load) stays alive, its pipes keep Node's event loop alive, and a test file whose first
// request timed out then hangs until the runner's file timeout. src/windows-input-driver.js is an input module (bundled into
// START.html) that Milestone 6.6 does not change, so the tests end the process themselves: close the session, wait up to graceMs
// for the exit, then kill the process and wait up to killWaitMs. Resolves { killed, leftover }; never rejects; its timers are unref'd.
function waitExit(t, ms) {
  return new Promise((res) => {
    if (t.exited) { res(true); return; }
    const timer = setTimeout(() => res(!!t.exited), ms); if (timer.unref) timer.unref();
    t.onExit(() => { clearTimeout(timer); res(true); });
  });
}
async function closeDriver(s, t, o = {}) {
  try { await s.close(); } catch (e) { /* the session is gone: the process is checked below */ }
  if (await waitExit(t, o.graceMs != null ? o.graceMs : 2000)) return { killed: false, leftover: false };
  try { t.child.kill('SIGKILL'); } catch (e) { /* already gone */ }
  const gone = await waitExit(t, o.killWaitMs != null ? o.killWaitMs : 2000);
  return { killed: true, leftover: !gone };
}
module.exports = { closeDriver, waitExit };
