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
 *
 * 0.37.0 Milestone 6.2 (retest of the 6.1 fix under load): the desktop host is single-instance (a session mutex and the fixed port 48713),
 * so the probe cannot start its own host while another one runs - Windows CI run 47751370319 tried it beside a five-table workload and
 * wrote nothing. Now: (1) before starting a host the probe asks whether one already answers on port 48713 and, if so, records
 * error "another-host-running" instead of starting a second one (exit 3); (2) the result file is written whatever happens, with the
 * error, so a failed probe leaves evidence; (3) each level records the machine's CPU use while it ran (all cores, from os.cpus()) and the
 * probe's own CPU time, so a result says how loaded the machine was; --load "TEXT" records what loaded it (for example the simulator-only
 * workload the CI job runs beside the probe). The levels, requests and verdict are unchanged.
 */
const fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process'), os = require('node:os');
const HT = require('./host-trace-0370m61.cjs');
const ROOT = path.join(__dirname, '..');
const argv = process.argv.slice(2), arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : d; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 0.37.0 M6.2: machine CPU use between two os.cpus() readings (all cores; idle share subtracted), in percent
const cpuTimes = () => os.cpus().reduce((a, c) => { const t = c.times; a.idle += t.idle; a.total += t.user + t.nice + t.sys + t.idle + t.irq; return a; }, { idle: 0, total: 0 });
const cpuPct = (a, b) => { const total = b.total - a.total; return total > 0 ? +(100 * (1 - (b.idle - a.idle) / total)).toFixed(1) : null; };

async function level(origin, token, n, seconds) {
  const c0 = cpuTimes(), p0 = process.cpuUsage();
  const t = new HT.HostTrace({ maxSnapshots: 20, hostLogEveryMs: 1e9 }), f = t.wrap(fetch, {}), end = Date.now() + seconds * 1000;
  const worker = async () => { while (Date.now() < end) { try { const r = await f(origin + '/api/desktop/health', { method: 'GET', headers: { 'X-EightMax-Session': token }, cache: 'no-store' }); await r.text(); } catch (e) { /* recorded by the trace */ } } };
  await Promise.all(Array.from({ length: n }, worker));
  let host = null; try { const r = await fetch(origin + '/api/desktop/requests', { headers: { 'X-EightMax-Session': token }, cache: 'no-store' }); const v = JSON.parse(await r.text()); host = { version: v.version, connections: v.connections || null, busyLines: (v.entries || []).filter((l) => /host-busy/.test(l)).length, lastBusy: (v.entries || []).filter((l) => /host-busy/.test(l)).slice(-3) }; } catch (e) { host = { error: String(e.message || e) }; }
  const c1 = cpuTimes(), p1 = process.cpuUsage(p0);
  const s = t.summary(); return { clients: n, seconds, machineCpuPct: cpuPct(c0, c1), probeCpuS: +((p1.user + p1.system) / 1e6).toFixed(2), requests: s.requests, outcomes: s.outcomes, networkCauses: s.networkCauses, peakOpen: s.peakOpen, durationsMs: s.durationsMs.other || null, host, firstFailures: t.snapshots.slice(0, 3).map((x) => ({ outcome: x.failure.outcome, code: x.failure.code, error: x.failure.error, openNow: x.openNow.length, openAtStart: x.failure.openAtStart })) };
}

// 0.37.0 M6.2: does a desktop host already answer on its fixed port? (any HTTP reply - even a refusal without the session token - means yes)
async function hostListening(port) {
  const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 1500);
  try { const r = await fetch('http://127.0.0.1:' + port + '/api/desktop/health', { cache: 'no-store', signal: ac.signal }); await r.text(); return { listening: true, status: r.status }; }
  catch (e) { return { listening: false, error: String(e && e.cause && e.cause.code || e && e.name || e).slice(0, 60) }; }
  finally { clearTimeout(tm); }
}

async function main() {
  const levels = arg('levels', '6,7,8,9,12').split(',').map(Number).filter((x) => x > 0), seconds = Number(arg('seconds', '8')), out = arg('out', null);
  let origin = arg('url', null), token = arg('token', null), child = null, exe = null; const result = { format: 'eightmax-m61-host-contention-probe', version: 2, at: new Date().toISOString(), node: process.version, platform: process.platform, cores: os.cpus().length, load: arg('load', null), levels: [] };
  const write = () => { const text = JSON.stringify(result, null, 1); if (out) { try { fs.writeFileSync(out, text + '\n'); } catch (e) { console.error('could not write ' + out + ': ' + e.message); } } console.log(text); };
  try { await run(); } catch (e) { result.error = result.error || 'probe-failed'; result.errorDetail = String(e && e.message || e).slice(0, 300); write(); return result.error === 'another-host-running' ? 3 : 1; }
  write(); return 0;

  async function run() {
  if (!origin) {
    if (process.platform !== 'win32') throw new Error('the probe starts the packaged host on Windows; elsewhere pass --url and --token');
    const before = await hostListening(48713); result.portBefore = before;
    if (before.listening) { result.error = 'another-host-running'; throw new Error('a desktop host already answers on port 48713 (HTTP ' + before.status + '); the host is single-instance, so the probe does not start a second one'); }
    exe = path.resolve(arg('exe', path.join(ROOT, 'desktop', 'bin', 'EightMaxWorkbench.exe'))); const work = fs.mkdtempSync(path.join(os.tmpdir(), 'em-probe-')), ready = path.join(work, 'host-ready.json');
    child = cp.spawn(exe, ['--root', path.resolve(arg('root', ROOT)), '--ready', ready, '--headless'], { stdio: 'ignore' }); result.host = { exe: path.basename(exe), pid: child.pid };
    let exited = null; child.once('exit', (code) => { exited = code; });
    const t0 = Date.now(); let info = null; while (Date.now() - t0 < 60000 && exited === null) { try { info = JSON.parse(fs.readFileSync(ready, 'utf8')); if (info.token) break; } catch (e) { /* not yet */ } await sleep(250); }
    if (!info || !info.token) {   // 0.37.0 M6.2: a host this probe started that never became ready is stopped (only that process: the handle this probe holds)
      if (exited === null) { try { child.kill(); result.host.terminated = true; } catch (e) { /* gone */ } }
      throw new Error('the desktop host did not become ready' + (exited !== null ? ' (exit ' + exited + ')' : ''));
    }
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
  result.verdict = result.levels.map((l) => ({ clients: l.clients, machineCpuPct: l.machineCpuPct, refusedBelowEight: l.clients < 8 && ((l.outcomes['host-busy'] || 0) + (l.outcomes['fetch-failed'] || 0)) > 0, busy: l.outcomes['host-busy'] || 0, fetchFailed: l.outcomes['fetch-failed'] || 0, causes: l.networkCauses }));
  }
}
if (require.main === module) main().then((code) => { process.exitCode = code; }, (e) => { console.error(e && e.stack || e); process.exit(1); });
module.exports = { level, hostListening, cpuPct, main };
