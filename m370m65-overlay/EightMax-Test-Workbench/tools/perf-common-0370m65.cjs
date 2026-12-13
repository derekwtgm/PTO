'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.5 (package M): helpers shared by the performance tools
 * (tools/thread-sweep-0370m65.cjs, tools/memory-bench-0370m65.cjs, tools/gpu-bench-0370m65.cjs). Node only, OFFLINE analysis.
 *
 *   locateEngines(o)    the EightMax engines to measure: explicit paths (--engine536 / --engine535), else env EIGHTMAX_M65_MWCLI (5.36) and
 *                       EIGHTMAX_M64_MWCLI (5.35), else the usable engines of the engine manager (solvers/eightmax-5.36, solvers/eightmax-5.35).
 *                       Every engine: SHA-256, bytes and `--build-id` (through the bridge).
 *   conditions()        the machine at one moment: 1-minute load average (Linux; null on Windows), the number of OTHER mwcli / node processes
 *                       (Linux /proc; null on Windows), and the CPU busy share of the last 1 s from os.cpus() (every platform).
 *   childCpuSeconds()   user + system seconds of every waited-for child of this process (Linux /proc/self/stat cutime + cstime, USER_HZ 100);
 *                       null elsewhere. A delta around one engine run (one child at a time) is that run's CPU time.
 *   waitQuiet(o)        COOL-DOWN before a timed run (review finding M1-R6): polls conditions() until the 1-minute load average and the
 *                       busy CPUs are both <= maxLoad, or maxWaitMs has passed. The load average includes this tool's own earlier runs, so
 *                       without a cool-down a back-to-back sweep labels its own residue 'under load'.
 *   timingLabel(...)    the TIMING RULE of this round: a timing taken with a load average above maxLoad beyond the run's own threads
 *                       (before the run, after the cool-down: load > maxLoad; after: load - min(threads, logical) > maxLoad), with more than
 *                       maxLoad CPUs busy before it (other work: this tool runs nothing then), or with more than maxLoad CPUs busy with OTHER
 *                       work during it (all busy CPU seconds minus the run's own user+sys seconds, over its wall time; Linux) is
 *                       'under load' and never used for a scaling claim or a recommendation.
 * This module starts no process itself: --build-id runs through analysis/mwcli-bridge.cjs. */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto');
const MB = require('../analysis/mwcli-bridge.cjs');

const ROOT = path.join(__dirname, '..');
const KNOWN_BUILDS = Object.freeze({ '2e68f567199245a4': '5.35' });
const MAX_LOAD = 1.5;
const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');
const nowMs = () => Number(process.hrtime.bigint()) / 1e6;
const r2 = (x) => (Number.isFinite(x) ? Math.round(x * 100) / 100 : null);
const r3 = (x) => (Number.isFinite(x) ? Math.round(x * 1000) / 1000 : null);
const r4 = (x) => (Number.isFinite(x) ? Math.round(x * 1e4) / 1e4 : null);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function median(xs) { const a = xs.filter(Number.isFinite).slice().sort((x, y) => x - y), n = a.length; return n ? (n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2) : null; }
function stats(xs) {
  const a = xs.filter(Number.isFinite).slice().sort((x, y) => x - y), n = a.length;
  if (!n) return { n: 0 };
  return { n, median: r3(median(a)), min: r3(a[0]), max: r3(a[n - 1]), mean: r3(a.reduce((s, x) => s + x, 0) / n) };
}
/** The command line options of a tool: --key value pairs and bare --flags (flags listed in `flags`). */
function parseArgs(argv, flags) {
  const o = {}, a = argv.slice();
  for (let i = 0; i < a.length; i++) {
    const k = a[i];
    if (!k.startsWith('--')) throw new Error('Unexpected argument ' + k);
    const name = k.slice(2).replace(/-([a-z0-9])/g, (m, c) => c.toUpperCase());
    if ((flags || []).includes(name)) { o[name] = true; continue; }
    const v = a[++i]; if (v === undefined) throw new Error(k + ' needs a value');
    o[name] = v;
  }
  return o;
}
const intList = (s, def) => (s === undefined || s === null ? def.slice() : String(s).split(',').map((x) => Number(x.trim())).filter((x) => Number.isSafeInteger(x) && x > 0));

// ------------------------------------------------------------------------------------------------------------------- machine
function cpuModel() {
  try { const m = /model name\s*:\s*(.+)/.exec(fs.readFileSync('/proc/cpuinfo', 'utf8')); if (m) return m[1].trim(); } catch (e) { /* not Linux */ }
  return (os.cpus()[0] && os.cpus()[0].model) || 'unknown';
}
/** Physical cores (Linux /proc/cpuinfo "core id" per "physical id"); null when not readable. */
function physicalCores() {
  try {
    const t = fs.readFileSync('/proc/cpuinfo', 'utf8'), set = new Set(); let phys = '0';
    for (const line of t.split('\n')) { let m = /^physical id\s*:\s*(\d+)/.exec(line); if (m) phys = m[1]; m = /^core id\s*:\s*(\d+)/.exec(line); if (m) set.add(phys + ':' + m[1]); }
    return set.size || null;
  } catch (e) { return null; }
}
function memAvailableMiB() { try { const m = /MemAvailable:\s*(\d+) kB/.exec(fs.readFileSync('/proc/meminfo', 'utf8')); return m ? Math.round(Number(m[1]) / 1024) : null; } catch (e) { return Math.round(os.freemem() / 1048576); } }
function machineInfo(note) {
  return { description: note || ('this ' + (process.platform === 'win32' ? 'Windows PC' : process.platform + ' machine')), cpuModel: cpuModel(), logicalCpus: os.cpus().length, physicalCores: physicalCores(),
    ramMiB: Math.round(os.totalmem() / 1048576), memAvailableMiB: memAvailableMiB(), platform: process.platform, release: os.release(), arch: process.arch, node: process.version, hostnameHash: sha256(os.hostname()).slice(0, 12) };
}
function cpuSample() { let idle = 0, total = 0; for (const c of os.cpus() || []) { const t = c.times; idle += t.idle; total += t.user + t.nice + t.sys + t.idle + t.irq; } return { idle, total }; }
/** Other mwcli / node / eightmax processes (Linux /proc comm); excludes this process and its children. null where /proc is missing. */
function otherProcesses() {
  let ents; try { ents = fs.readdirSync('/proc'); } catch (e) { return null; }
  const out = { mwcli: 0, node: 0, eightmax: 0 };
  for (const e of ents) {
    if (!/^\d+$/.test(e) || Number(e) === process.pid) continue;
    let comm = '', ppid = null;
    try { comm = fs.readFileSync('/proc/' + e + '/comm', 'utf8').trim(); const st = fs.readFileSync('/proc/' + e + '/stat', 'utf8'); ppid = Number(st.slice(st.lastIndexOf(')') + 2).split(' ')[1]); } catch (er) { continue; }
    if (ppid === process.pid) continue;
    if (/^mwcli/.test(comm)) out.mwcli++; else if (/^node/.test(comm)) out.node++; else if (/^eightmax/i.test(comm)) out.eightmax++;
  }
  return out;
}
/** The machine at one moment. busyCores = busy share of every logical CPU over `sampleMs` times the logical CPU count (all processes). */
async function conditions(sampleMs) {
  const a = cpuSample(); await sleep(sampleMs === undefined ? 1000 : sampleMs); const b = cpuSample();
  const busy = b.total > a.total ? Math.max(0, Math.min(1, 1 - (b.idle - a.idle) / (b.total - a.total))) : null;
  return { at: new Date().toISOString(), loadAvg1: process.platform === 'win32' ? null : r2(os.loadavg()[0]), loadAvgSource: process.platform === 'win32' ? 'not available on Windows' : 'os.loadavg (/proc/loadavg)',
    busyCores: busy === null ? null : r2(busy * os.cpus().length), others: otherProcesses() };
}
/** user+sys seconds of waited-for children (Linux). */
function childCpuSeconds() {
  try { const st = fs.readFileSync('/proc/self/stat', 'utf8'); const f = st.slice(st.lastIndexOf(')') + 2).split(' '); return (Number(f[13]) + Number(f[14])) / 100; } catch (e) { return null; }
}
/** 'clean' or 'under load' (with the reasons). before/after: conditions(); threads: the run's own threads; logical: CPU count;
 *  during: {otherBusyCores} of the run (null where the run's CPU time is not known). */
function timingLabel(before, after, threads, logical, maxLoad, during) {
  const lim = Number.isFinite(maxLoad) ? maxLoad : MAX_LOAD, own = Math.min(threads || 1, logical || 1), why = [];
  if (before && Number.isFinite(before.loadAvg1) && before.loadAvg1 > lim) why.push('load average ' + before.loadAvg1 + ' > ' + lim + ' before the run' + (before.cooldown && !before.cooldown.quiet ? ' (cool-down of ' + Math.round(before.cooldown.waitedMs / 1000) + ' s did not reach it)' : ''));
  if (after && Number.isFinite(after.loadAvg1) && after.loadAvg1 - own > lim) why.push('load average ' + after.loadAvg1 + ' after the run exceeds its own ' + own + ' thread(s) by more than ' + lim);
  if (before && Number.isFinite(before.busyCores) && before.busyCores > lim) why.push(before.busyCores + ' CPUs busy with other work before the run (> ' + lim + ')');
  if (during && Number.isFinite(during.otherBusyCores) && during.otherBusyCores > lim) why.push(during.otherBusyCores + ' CPUs busy with other work during the run (> ' + lim + ')');
  return { label: why.length ? 'under load' : 'clean', reasons: why };
}
/** Busy CPU seconds (all logical CPUs) between two cpuSample()s. */
function busySeconds(a, b) { return a && b && b.total >= a.total ? Math.max(0, ((b.total - a.total) - (b.idle - a.idle)) / 1000) : null; }
/** Cool-down: waits until load average and busy CPUs are <= maxLoad (each where measurable) or maxWaitMs passed. Returns conditions()
 *  with cooldown {quiet, waitedMs, polls}. maxWaitMs 0: no wait (one sample). */
async function waitQuiet(o) {
  const x = o || {}, lim = Number.isFinite(x.maxLoad) ? x.maxLoad : MAX_LOAD, maxWait = Number.isFinite(x.maxWaitMs) ? x.maxWaitMs : 120000, poll = Number.isFinite(x.pollMs) ? x.pollMs : 4000;
  const t0 = Date.now(); let polls = 0;
  for (;;) {
    const c = await conditions(x.sampleMs === undefined ? 1000 : x.sampleMs); polls++;
    const quiet = (!Number.isFinite(c.loadAvg1) || c.loadAvg1 <= lim) && (!Number.isFinite(c.busyCores) || c.busyCores <= lim);
    const waited = Date.now() - t0;
    if (quiet || waited >= maxWait) { c.cooldown = { quiet, waitedMs: waited, polls, maxWaitMs: maxWait, maxLoad: lim }; return c; }
    await sleep(Math.min(poll, Math.max(0, maxWait - waited)));
  }
}

// ------------------------------------------------------------------------------------------------------------------- engines
async function identify(program, workBase) {
  const out = { program, ok: false };
  try { const b = fs.readFileSync(program); out.sha256 = sha256(b); out.bytes = b.length; } catch (e) { out.code = 'engine-missing'; out.message = e.message; return out; }
  const br = MB.create({ program, workBase, appRoot: ROOT });
  const r = await br.run(['--build-id'], { timeoutMs: 20000 });
  const m = r.ok ? /EightMaxBuild=([0-9a-f]{16})/.exec(r.stdout || '') : null;
  if (!m) { out.code = r.ok ? 'engine-build-unreadable' : r.code; out.message = r.message || 'no EightMaxBuild line'; return out; }
  out.build = m[1]; out.ok = true;
  const c = await br.run(['--capabilities'], { timeoutMs: 20000 });
  let caps = null; if (c.ok) { const p = MB.parseStrict(c.stdout); if (p.ok && p.value.format === 'eightmax-solver-capabilities') caps = p.value; }
  out.version = caps ? caps.version : KNOWN_BUILDS[out.build] || null;
  out.capabilities = caps ? { apiVersion: caps.apiVersion, platform: caps.platform, resultCompatibleWith: caps.resultCompatibleWith, huSolver: !!caps.huSolver, reservedTables: !!(caps.features && caps.features.reservedTables) } : null;
  return out;
}
/** [{id:'5.36'|'5.35', program, source}] from options, env, the engine manager. wanted: ['5.35','5.36']. */
async function locateEngines(o) {
  const want = (o.engines ? String(o.engines).split(',') : ['5.35', '5.36']).map((s) => s.trim()).filter(Boolean);
  const found = {}, notes = [];
  const put = (id, program, source) => { if (!found[id] && program) found[id] = { id, program: path.resolve(program), source }; };
  if (o.engine536) put('5.36', o.engine536, '--engine536'); if (o.engine535) put('5.35', o.engine535, '--engine535');
  const env = o.env || process.env;
  if (env.EIGHTMAX_M65_MWCLI && path.isAbsolute(env.EIGHTMAX_M65_MWCLI)) put('5.36', env.EIGHTMAX_M65_MWCLI, 'env EIGHTMAX_M65_MWCLI');
  if (env.EIGHTMAX_M64_MWCLI && path.isAbsolute(env.EIGHTMAX_M64_MWCLI)) put('5.35', env.EIGHTMAX_M64_MWCLI, 'env EIGHTMAX_M64_MWCLI');
  if (want.some((w) => !found[w]) && o.useManager !== false) {
    try {
      const EM = require('../analysis/engine-manager.cjs');
      const mgr = EM.createManager({ root: o.root || ROOT, devOverride: false, dataDir: o.dataDir, workBase: o.workBase });
      const l = await mgr.list();
      for (const s of (l && l.engines) || []) {
        if (!s.usable) { notes.push(s.engineId + ': ' + s.code); continue; }
        const v = await mgr.verify(s.engineId);
        if (v && v.ok && (v.engine.engineVersion === '5.36' || v.engine.engineVersion === '5.35')) put(v.engine.engineVersion, v.engine.program, 'engine manager (' + s.engineId + ')');
      }
    } catch (e) { notes.push('engine manager: ' + e.message); }
  }
  const out = [];
  for (const w of want) {
    if (!found[w]) { out.push({ id: w, ok: false, code: 'engine-not-found', message: 'EightMax ' + w + ' not found (options, env, engine manager' + (notes.length ? ': ' + notes.join('; ') : '') + ')' }); continue; }
    const idn = await identify(found[w].program, o.workBase);
    const e = Object.assign({ id: w, source: found[w].source }, idn);
    if (e.ok && w === '5.35' && e.build !== '2e68f567199245a4') { e.ok = false; e.code = 'engine-build-mismatch'; e.message = '5.35 must be build 2e68f567199245a4, got ' + e.build; }
    if (e.ok && w === '5.36' && e.version !== '5.36') { e.ok = false; e.code = 'engine-version-mismatch'; e.message = '--capabilities version ' + e.version; }
    out.push(e);
  }
  return out;
}

/** One mwcli run through the bridge with the machine conditions and the CPU time around it. opts.cooldown {maxLoad, maxWaitMs}: wait
 *  for a quiet machine first (waitQuiet). during.otherBusyCores = (busy CPU seconds of every CPU - the run's user+sys) / wall seconds. */
async function timedRun(bridge, args, opts) {
  const o = opts || {};
  const before = o.skipConditions ? null : o.cooldown ? await waitQuiet(Object.assign({ sampleMs: o.sampleMs }, o.cooldown)) : await conditions(o.sampleMs);
  const s0 = cpuSample(), c0 = childCpuSeconds(), t0 = nowMs();
  const r = await bridge.run(args, { timeoutMs: o.timeoutMs || 3600000, cwd: o.cwd, env: o.env });
  const wallMs = nowMs() - t0, c1 = childCpuSeconds(), s1 = cpuSample();
  const after = o.skipConditions ? null : await conditions(o.sampleMs === undefined ? 0 : o.sampleMs);
  const cpuSeconds = c0 !== null && c1 !== null ? r2(c1 - c0) : null, busy = busySeconds(s0, s1);
  const during = { busyCores: busy !== null && wallMs > 0 ? r2(busy / (wallMs / 1000)) : null,
    otherBusyCores: busy !== null && cpuSeconds !== null && wallMs > 0 ? r2(Math.max(0, busy - cpuSeconds) / (wallMs / 1000)) : null,
    basis: cpuSeconds === null ? 'the run\'s own CPU time is not known on this platform: other work during the run is not measured' : 'busy CPU seconds of every logical CPU (os.cpus) minus the run\'s user+sys seconds, over its wall seconds' };
  return { r, wallMs, cpuSeconds, before, after, during };
}

/** Total variation distance between two frequency vectors. */
function tv(a, b) { let s = 0; const n = Math.max(a.length, b.length); for (let i = 0; i < n; i++) s += Math.abs((a[i] || 0) - (b[i] || 0)); return s / 2; }
/** Reach-weighted mean TV distance of --node outputs (hands.items[].average), weights = the reference's reach. */
function nodeDistance(out, ref) {
  const A = out && out.hands && out.hands.items, B = ref && ref.hands && ref.hands.items;
  if (!Array.isArray(A) || !Array.isArray(B) || A.length !== B.length) return null;
  let w = 0, s = 0, mx = 0;
  for (let i = 0; i < B.length; i++) { const rw = B[i].reach; if (!(rw > 0) || !Array.isArray(B[i].average) || !Array.isArray(A[i].average)) continue; const d = tv(A[i].average, B[i].average); s += rw * d; w += rw; if (d > mx) mx = d; }
  return w > 0 ? { mean: s / w, max: mx, hands: B.length, weight: w } : null;
}
/** The uniform strategy's distance to the reference (each hand: every legal action equally likely). */
function uniformDistance(ref) {
  const B = ref && ref.hands && ref.hands.items; if (!Array.isArray(B)) return null;
  let w = 0, s = 0;
  for (const it of B) { if (!(it.reach > 0) || !Array.isArray(it.average) || !it.average.length) continue; const u = it.average.map(() => 1 / it.average.length); s += it.reach * tv(u, it.average); w += it.reach; }
  return w > 0 ? s / w : null;
}

/** Work bases removed when the tool is stopped (SIGINT / SIGTERM / SIGHUP): the running engine is killed by the bridge's own exit hook
 *  or ends with its parent; its state files are removed with the work base. */
const CLEAN = new Set(); let hooked = false;
function removeOnExit(dir) {
  CLEAN.add(dir);
  if (hooked) return; hooked = true;
  const go = (sig) => {
    try { for (const pid of MB.descendantsOf(process.pid) || []) { try { process.kill(pid, 'SIGKILL'); } catch (e) { /* gone */ } } } catch (e) { /* not Linux */ }
    for (const d of CLEAN) { try { fs.rmSync(d, { recursive: true, force: true }); } catch (e) { /* gone */ } } process.exit(sig === 'SIGINT' ? 130 : 143); };
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => go(sig));
}

module.exports = Object.freeze({ removeOnExit, ROOT, KNOWN_BUILDS, MAX_LOAD, sha256, nowMs, r2, r3, r4, sleep, isObj, median, stats, parseArgs, intList, cpuModel, physicalCores, memAvailableMiB, machineInfo,
  otherProcesses, conditions, childCpuSeconds, timingLabel, busySeconds, waitQuiet, cpuSample, identify, locateEngines, timedRun, tv, nodeDistance, uniformDistance });
