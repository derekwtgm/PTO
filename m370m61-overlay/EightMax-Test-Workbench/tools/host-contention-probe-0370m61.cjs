'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.1: desktop-host connection contention probe (Windows; read-only requests).
 *
 * Starts the packaged desktop host headless (a process this probe creates and owns; it is stopped through the host's own shutdown route
 * and only then, if still running, terminated by the handle this probe holds), then keeps N concurrent clients sending the read-only
 * GET /api/desktop/health for a few seconds at each N (default 6, 7, 8, 9, 12). Every request goes through the Milestone 6.1 host trace,
 * so each level reports: completed, host-busy (a 503 the client could read), "fetch failed" with the network cause, the client's peak
 * occupancy, and the host's own connection counters (Milestone 6.1 host only).
 *
 * Questions it answers on the real host: is a request refused while the client has fewer than 8 open (the slot held through the drain)?
 * Does a refused connection reach the client as a readable 503 or as a reset ("fetch failed")? No input is sent; no window is touched.
 *
 *   node tools/host-contention-probe-0370m61.cjs [--exe desktop\bin\EightMaxWorkbench.exe] [--levels 6,7,8,9,12] [--seconds 8] [--out probe.json]
 *   node tools/host-contention-probe-0370m61.cjs --url http://127.0.0.1:PORT --token HEX     (an already running host; used by the tests)
 */
const fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process'), os = require('node:os');
const HT = require('./host-trace-0370m61.cjs');
const ROOT = path.join(__dirname, '..');
const argv = process.argv.slice(2), arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : d; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function level(origin, token, n, seconds) {
  const t = new HT.HostTrace({ maxSnapshots: 20, hostLogEveryMs: 1e9 }), f = t.wrap(fetch, {}), end = Date.now() + seconds * 1000;
  const worker = async () => { while (Date.now() < end) { try { const r = await f(origin + '/api/desktop/health', { method: 'GET', headers: { 'X-EightMax-Session': token }, cache: 'no-store' }); await r.text(); } catch (e) { /* recorded by the trace */ } } };
  await Promise.all(Array.from({ length: n }, worker));
  let host = null; try { const r = await fetch(origin + '/api/desktop/requests', { headers: { 'X-EightMax-Session': token }, cache: 'no-store' }); const v = JSON.parse(await r.text()); host = { version: v.version, connections: v.connections || null, busyLines: (v.entries || []).filter((l) => /host-busy/.test(l)).length, lastBusy: (v.entries || []).filter((l) => /host-busy/.test(l)).slice(-3) }; } catch (e) { host = { error: String(e.message || e) }; }
  const s = t.summary(); return { clients: n, seconds, requests: s.requests, outcomes: s.outcomes, networkCauses: s.networkCauses, peakOpen: s.peakOpen, durationsMs: s.durationsMs.other || null, host, firstFailures: t.snapshots.slice(0, 3).map((x) => ({ outcome: x.failure.outcome, code: x.failure.code, error: x.failure.error, openNow: x.openNow.length, openAtStart: x.failure.openAtStart })) };
}

async function main() {
  const levels = arg('levels', '6,7,8,9,12').split(',').map(Number).filter((x) => x > 0), seconds = Number(arg('seconds', '8')), out = arg('out', null);
  let origin = arg('url', null), token = arg('token', null), child = null, exe = null; const result = { format: 'eightmax-m61-host-contention-probe', version: 1, at: new Date().toISOString(), node: process.version, platform: process.platform, levels: [] };
  if (!origin) {
    if (process.platform !== 'win32') throw new Error('the probe starts the packaged host on Windows; elsewhere pass --url and --token');
    exe = path.resolve(arg('exe', path.join(ROOT, 'desktop', 'bin', 'EightMaxWorkbench.exe'))); const work = fs.mkdtempSync(path.join(os.tmpdir(), 'em-probe-')), ready = path.join(work, 'host-ready.json');
    child = cp.spawn(exe, ['--root', path.resolve(arg('root', ROOT)), '--ready', ready, '--headless'], { stdio: 'ignore' }); result.host = { exe: path.basename(exe), pid: child.pid };
    let exited = null; child.once('exit', (code) => { exited = code; });
    const t0 = Date.now(); let info = null; while (Date.now() - t0 < 60000 && exited === null) { try { info = JSON.parse(fs.readFileSync(ready, 'utf8')); if (info.token) break; } catch (e) { /* not yet */ } await sleep(250); }
    if (!info || !info.token) throw new Error('the desktop host did not become ready' + (exited !== null ? ' (exit ' + exited + ')' : ''));
    origin = 'http://127.0.0.1:' + (info.port || 48713); token = info.token;
    try { const h = JSON.parse(await (await fetch(origin + '/api/desktop/health', { headers: { 'X-EightMax-Session': token } })).text()); result.host.appVersion = h.appVersion; result.host.build = h.build; } catch (e) { result.host.healthError = e.message; }
  }
  try { for (const n of levels) { result.levels.push(await level(origin, token, n, seconds)); await sleep(1000); } }
  finally {
    if (child) {
      try { await fetch(origin + '/api/desktop/shutdown', { method: 'POST', headers: { 'X-EightMax-Session': token } }); } catch (e) { /* closing */ }
      const t0 = Date.now(); while (child.exitCode === null && Date.now() - t0 < 15000) await sleep(200);
      if (child.exitCode === null) { try { child.kill(); result.host.terminated = true; } catch (e) { /* gone */ } }   // only the process this probe started
      result.host.exitCode = child.exitCode;
    }
  }
  result.verdict = result.levels.map((l) => ({ clients: l.clients, refusedBelowEight: l.clients < 8 && ((l.outcomes['host-busy'] || 0) + (l.outcomes['fetch-failed'] || 0)) > 0, busy: l.outcomes['host-busy'] || 0, fetchFailed: l.outcomes['fetch-failed'] || 0, causes: l.networkCauses }));
  const text = JSON.stringify(result, null, 1); if (out) fs.writeFileSync(out, text + '\n'); console.log(text);
}
if (require.main === module) main().catch((e) => { console.error(e && e.stack || e); process.exit(1); });
module.exports = { level };
