'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.5 (package E): ENDURANCE HARNESS for the offline solver analysis (design section 6).
 *
 *   node tools/endurance-0370m65.cjs --duration 1h|4h|8h|<N>m|<N>s --out DIR [--interval-s 10] [--threads 1] [--mem-mib 1024]
 *        [--engine /abs/mwcli (Linux development override)] [--engine-sha256 HEX] [--max-deals 80000] [--keep-temp] [--quiet]
 *   node tools/endurance-0370m65.cjs --judge DIR      judges the files of a finished or INTERRUPTED run again (judgement.json, summary.md)
 *
 * 0.37.0 Milestone 6.6 (package E, design sections 7 and 8.2; tools/endurance-kinds-0370m66.cjs, docs/ENDURANCE-0.37.0-M6.6.md):
 *   [--suite m65|m66] [--profile 1h|4h|8h] [--kinds K1,K2,...] [--engine-b /abs/mwcli (Linux: the second engine of engine-switch)]
 *   --suite m66 adds the Milestone 6.6 job kinds (postflop-root MCCFR, heads-up DCFR small tree, 3-way postflop, linked, cached vs
 *   uncached, engine switch, checkpoint resume, cancel, memory pressure) to the 6.5 cycle; --profile sets the duration, the sample
 *   interval and the suite m66 (1h / 4h on CI, 8h on the PC); --kinds runs only the named kinds of the cycle (short smoke runs). Every run
 *   gets a per-kind verdict table (judgement.json kinds, summary.md). The default (suite m65, no --kinds) is the 6.5 workload unchanged.
 *
 * Exit codes: 0 PASS (every rule judged and passed), 1 FAIL (a judged rule failed), 2 usage, 3 BLOCKED (no usable engine, the service
 * did not start), 5 NOT JUDGED (no judged rule failed, but a rule was only recorded: a run shorter than 10 minutes, a skipped job, too few probes or
 * reference jobs in a third; judgement.json notJudged lists them).
 *
 * What runs. ONE service process (this file with --host, started through the bridge's runner analysis/mwcli-bridge.cjs runProcess, like
 * every process here): the analysis service of analysis/service.cjs (createService with the engine manager, 127.0.0.1, an ephemeral
 * port, stopped at the end of every run), the strategy store and the training runner (package P). This harness drives a fixed, cyclic
 * mixed workload against it, one job at a time (never two engine runs at once):
 *   calc-ref       the reference calculation: one recorded decision, fixed budget, a new seed each cycle (always uncached; the time drift probe)
 *   calc-cached    the same request again (must be a state-cache hit)
 *   calc-hand      different recorded hands (every translatable preflop decision of examples/solver-analysis/hands/sample-8max-..., in turn)
 *   calc-budget    increasing budgets on one decision (5k, 10k, 20k, 40k, 80k deals, capped by --max-deals), again from the start
 *   calc-cancel    a 400k-deal calculation cancelled while it trains (the engine process tree must be gone)
 *   calc-memory    memory pressure: a 64 MiB memory argument (the engine stops at its table limit: a clean refusal, never a result)
 *   engine-restart the engine is checked again (POST identity: --build-id / --capabilities run again; engines list; select + rollback
 *                  when two selectable engines are usable)
 *   engine-broken  failed engine initialisation: a fake broken engine (a copy of the Node runtime named as the engine program, trusted by a
 *                  user trust store of a separate data dir and selected there) -> rejected engine-not-runnable, the analysis refused
 *   train-interrupt checkpointed training stopped in its 2nd chunk (the chunk's process killed), then resumed to completion (store entry)
 *   train-corrupt  a paused training whose checkpoint is corrupted (resume refused run-checkpoint-corrupt, run discarded), and a stored
 *                  entry whose state is corrupted (get refused cache-corrupt, entry deleted)
 *   train-cancel   a training cancelled in its 2nd chunk (the run folder is removed)
 * Sampling (every --interval-s, and after every job when the service is idle): the service process and every process below it -
 *   Linux /proc: VmRSS, Private_Clean + Private_Dirty of smaps_rollup, open fds, threads, children; Windows: ONE Windows PowerShell 5.1
 *   process (Get-CimInstance Win32_Process: WorkingSetSize, PrivatePageCount, HandleCount, ThreadCount, ParentProcessId); GPU memory by
 *   nvidia-smi when it exists (missing = not available, never zero); the temp folder and work folders of the run; orphaned processes
 *   (processes of this run outside the service process) after each job and at the end; the time of every job.
 * Files (DIR): run.json (configuration), events.jsonl, samples.jsonl, jobs.jsonl (appended line by line: an interrupted run keeps every
 *   sample and job taken so far), status.json (rewritten each sample), host.log, and at the end judgement.json and summary.md.
 * Judgement: RULES below (docs/ENDURANCE-0.37.0-M6.5.md states them): the Milestone 6 / 6.3 memory rule of tools/resource-sampler-040.cjs
 *   growthOf UNCHANGED (growth <= 25 % of the first third + 64 MB and slope over the second half < 2 MB/min; runs under 10 minutes are
 *   recorded, not judged), applied to the service working set / RSS and to its private bytes; plus no orphan process, no temp file left,
 *   fds / handles / threads bounded, every job with its expected outcome, per-job time drift.
 * Temp files of the run live in their own folder (os.tmpdir()/em-endurance-<runId>/: tmp = TMP/TEMP/TMPDIR of the service, data =
 * EIGHTMAX_WB_DATA); it is removed at the end (--keep-temp keeps it). Measurement only: nothing here changes how the Workbench runs.
 * Gameplay, capture, input, the simulator and the desktop host are not used. Results stay offline analysis results (gtoClaim false). */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto'), http = require('node:http');
const MB = require('../analysis/mwcli-bridge.cjs'), RS = require('./resource-sampler-040.cjs');

const APP = path.resolve(__dirname, '..');
const K66 = () => require('./endurance-kinds-0370m66.cjs');   // 0.37.0 Milestone 6.6 (package E): the 6.6 job kinds, profiles, per-kind table
const TOOL = 'tools/endurance-0370m65.cjs', FORMAT = 'eightmax-endurance-0370m65', VERSION = 1;
const HANDS_FILE = 'examples/solver-analysis/hands/sample-8max-25bb-independent-mixed-seed21-50.jsonl';
const MARK_ENV = 'EIGHTMAX_ENDURANCE_MARK';
const BROKEN_ID = 'eightmax-broken-endurance', BROKEN_BUILD = 'badbadbadbad0001';
const DEFAULTS = Object.freeze({ intervalS: 10, threads: 1, memMiB: 1024, maxDeals: 80000, evSamples: 2000, refDeals: 20000, handDeals: 10000, cancelDeals: 400000,
  pressureMemMiB: 64, pressureDeals: 100000, trainChunk: 5000, cacheMaxEntries: 4, cacheMaxBytes: 512 * 1024 * 1024, storeMaxEntries: 4, storeMaxBytes: 256 * 1024 * 1024,
  jobTimeoutMs: 600000, settleMs: 5000 });
// the reference decision (record index, action index) and the budget-ladder decision of HANDS_FILE (translatable preflop decisions)
const REF = Object.freeze({ record: 3, k: 2 }), LADDER = Object.freeze({ record: 2, k: 4 }), LADDER_DEALS = Object.freeze([5000, 10000, 20000, 40000, 80000]);
const CYCLE = Object.freeze(['calc-ref', 'calc-cached', 'calc-hand', 'calc-budget', 'calc-cancel', 'calc-hand', 'engine-restart', 'train-interrupt', 'calc-memory',
  'calc-hand', 'train-corrupt', 'engine-broken', 'train-cancel']);
const LEGIT_REFUSALS = Object.freeze(['no-strategy-row', 'strategy-not-trained']);   // analysis answers "no strategy" (not a harness failure)

/** The judgement rules with their numbers (docs/ENDURANCE-0.37.0-M6.5.md). memory: tools/resource-sampler-040.cjs growthOf, unchanged. */
const RULES = Object.freeze({
  minJudgedRunMs: 600000,
  memory: Object.freeze({ rule: 'tools/resource-sampler-040.cjs growthOf (Milestone 6 criteria C, Milestone 6.3 windows), unchanged', growthAllowed: '25 % of the first-third mean + 64 MB', slopeLimitMBPerMin: 2,
    series: Object.freeze(['service working set (Windows) / RSS (Linux)', 'service private bytes (Windows PrivatePageCount) / Private_Clean + Private_Dirty (Linux smaps_rollup)']) }),
  counts: Object.freeze({ basis: 'service process after each job, idle (no engine running)', windows: 'time thirds of the run', fds: Object.freeze({ min: 8, share: 0.10 }), handles: Object.freeze({ min: 64, share: 0.10 }),
    threads: Object.freeze({ min: 4, share: 0.10 }), minProbesPerThird: 3 }),
  orphans: Object.freeze({ settleMs: 5000, allowed: 0 }),
  temp: Object.freeze({ allowedLeftovers: 0 }),
  drift: Object.freeze({ kind: 'calc-ref', ratio: 1.5, plusMs: 250, minJobsPerThird: 3 }),
});

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const msgOf = (e) => (e && e.message ? e.message : String(e));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mono = () => performance.now();
const r1 = (x) => (Number.isFinite(x) ? Math.round(x * 10) / 10 : null), r3 = (x) => (Number.isFinite(x) ? Math.round(x * 1000) / 1000 : null);
const MiB = (b) => (Number.isFinite(b) ? b / 1048576 : null);
const median = (a) => { const v = a.filter(Number.isFinite).sort((x, y) => x - y); if (!v.length) return null; const m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
function writeAtomic(file, text) { const tmp = file + '.' + process.pid + '.tmp'; fs.writeFileSync(tmp, text); fs.renameSync(tmp, file); }
function readJsonl(file) { let t = ''; try { t = fs.readFileSync(file, 'utf8'); } catch (e) { return []; } const out = []; for (const l of t.split('\n')) { if (!l.trim()) continue; try { out.push(JSON.parse(l)); } catch (e) { /* a line cut by an interruption */ } } return out; }
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };

// ------------------------------------------------------------------------------------------------------------- arguments
/** '1h' | '4h' | '8h' | '<N>h' | '<N>m' | '<N>s' -> ms (null when invalid). */
function parseDuration(s) { const m = /^(\d+(?:\.\d+)?)(h|m|s)$/.exec(String(s || '')); if (!m) return null; const v = Number(m[1]) * (m[2] === 'h' ? 3600000 : m[2] === 'm' ? 60000 : 1000); return v >= 10000 && v <= 24 * 3600000 ? Math.round(v) : null; }
const USAGE = 'usage: node tools/endurance-0370m65.cjs --duration 1h|4h|8h|<N>m|<N>s --out DIR [--interval-s N] [--threads N] [--mem-mib N] [--engine /abs/mwcli] [--engine-sha256 HEX] [--max-deals N] [--keep-temp] [--quiet]\n'
  + '       [--suite m65|m66] [--profile 1h|4h|8h (duration, interval, suite m66)] [--kinds K1,K2,...] [--engine-b /abs/mwcli]\n'
  + '       node tools/endurance-0370m65.cjs --judge DIR';
function parseArgs(argv) {
  const o = { flags: {} }, a = argv.slice();
  const num = { '--interval-s': [1, 3600], '--threads': [1, 64], '--mem-mib': [64, 16384], '--max-deals': [5000, 10000000] };
  while (a.length) {
    const k = a.shift();
    if (k === '--keep-temp' || k === '--quiet') { o.flags[k] = true; continue; }
    if (!['--duration', '--out', '--judge', '--host', '--engine', '--engine-sha256', '--suite', '--profile', '--kinds', '--engine-b', ...Object.keys(num)].includes(k)) return { ok: false, message: 'unknown argument ' + k };
    if (!a.length) return { ok: false, message: k + ' needs a value' };
    const v = a.shift();
    if (num[k]) { const n = Number(v); if (!Number.isInteger(n) || n < num[k][0] || n > num[k][1]) return { ok: false, message: k + ' must be a whole number ' + num[k][0] + '..' + num[k][1] }; o.flags[k] = n; }
    else o.flags[k] = v;
  }
  if (o.flags['--host']) return { ok: true, mode: 'host', ctl: o.flags['--host'] };
  if (o.flags['--judge']) return { ok: true, mode: 'judge', dir: path.resolve(o.flags['--judge']) };
  // 0.37.0 Milestone 6.6 (package E): profile, suite, kinds, the second engine of engine-switch
  let prof = null;
  if (o.flags['--profile'] !== undefined) { prof = K66().PROFILES[o.flags['--profile']]; if (!prof) return { ok: false, message: '--profile must be ' + Object.keys(K66().PROFILES).join(', ') }; }
  if (prof) { if (o.flags['--duration'] === undefined) o.flags['--duration'] = prof.duration; if (o.flags['--interval-s'] === undefined) o.flags['--interval-s'] = prof.intervalS; }
  const suite = o.flags['--suite'] !== undefined ? o.flags['--suite'] : prof ? prof.suite : 'm65';
  if (!['m65', 'm66'].includes(suite)) return { ok: false, message: '--suite must be m65 or m66' };
  if (prof && suite !== prof.suite) return { ok: false, message: '--profile ' + o.flags['--profile'] + ' runs the suite ' + prof.suite };
  if (prof && o.flags['--kinds'] !== undefined) return { ok: false, message: '--profile runs the whole cycle of its suite; --kinds is for short smoke runs (use --suite m66 --duration)' };
  const cycleAll = suite === 'm66' ? K66().CYCLE66 : CYCLE;
  let kinds = null;
  if (o.flags['--kinds'] !== undefined) {
    kinds = String(o.flags['--kinds']).split(',').map((x) => x.trim()).filter(Boolean);
    const bad = kinds.filter((x) => !cycleAll.includes(x));
    if (!kinds.length || bad.length) return { ok: false, message: '--kinds: ' + (bad.length ? 'not a kind of the suite ' + suite + ': ' + bad.join(', ') : 'none given') + ' (kinds: ' + [...new Set(cycleAll)].join(', ') + ')' };
  }
  if (o.flags['--engine-b'] !== undefined && !path.isAbsolute(o.flags['--engine-b'])) return { ok: false, message: '--engine-b must be an absolute path' };
  const d = parseDuration(o.flags['--duration']);
  if (d === null) return { ok: false, message: '--duration must be 1h, 4h, 8h or <N>h/<N>m/<N>s (10 s .. 24 h)' };
  if (!o.flags['--out']) return { ok: false, message: '--out DIR is required' };
  if (o.flags['--engine'] !== undefined && !path.isAbsolute(o.flags['--engine'])) return { ok: false, message: '--engine must be an absolute path' };
  if (o.flags['--engine-sha256'] !== undefined && !/^[0-9a-f]{64}$/.test(o.flags['--engine-sha256'])) return { ok: false, message: '--engine-sha256 must be 64 hex digits' };
  return { ok: true, mode: 'run', durationMs: d, durationText: o.flags['--duration'], out: path.resolve(o.flags['--out']), intervalMs: (o.flags['--interval-s'] || DEFAULTS.intervalS) * 1000,
    threads: o.flags['--threads'] || DEFAULTS.threads, memMiB: o.flags['--mem-mib'] || DEFAULTS.memMiB, maxDeals: o.flags['--max-deals'] || DEFAULTS.maxDeals,
    engine: o.flags['--engine'] || null, engineSha256: o.flags['--engine-sha256'] || null, keepTemp: !!o.flags['--keep-temp'], quiet: !!o.flags['--quiet'],
    suite, profile: o.flags['--profile'] || null, cycle: kinds ? cycleAll.filter((x) => kinds.includes(x)) : cycleAll.slice(), kinds, engineB: o.flags['--engine-b'] || null };
}

// ------------------------------------------------------------------------------------------------------------- Linux /proc
/** Every process: pid -> {pid, ppid, comm, state, start (clock ticks since boot)}. Linux only ({} elsewhere). */
function procTable() {
  const out = new Map(); let names = []; try { names = fs.readdirSync('/proc'); } catch (e) { return out; }
  for (const n of names) {
    if (!/^\d+$/.test(n)) continue;
    try { const t = fs.readFileSync('/proc/' + n + '/stat', 'utf8'), i = t.lastIndexOf(')'), f = t.slice(i + 2).split(' ');
      out.set(Number(n), { pid: Number(n), comm: t.slice(t.indexOf('(') + 1, i), state: f[0], ppid: Number(f[1]), start: Number(f[19]) }); } catch (e) { /* gone */ }
  }
  return out;
}
/** Descendants of pid in a process table (children before grandchildren). */
function treeOf(table, pid) {
  const kids = new Map(); for (const p of table.values()) { if (!kids.has(p.ppid)) kids.set(p.ppid, []); kids.get(p.ppid).push(p.pid); }
  const out = [], q = [pid]; while (q.length) { const x = q.shift(); for (const k of kids.get(x) || []) if (!out.includes(k)) { out.push(k); q.push(k); } }
  return out;
}
/** One process from /proc: RSS and private memory (MB), threads, open fds. null when it is gone. */
function procDetail(pid) {
  try {
    const st = fs.readFileSync('/proc/' + pid + '/status', 'utf8'), g = (k) => { const m = new RegExp('^' + k + ':\\s+(\\d+)', 'm').exec(st); return m ? Number(m[1]) : null; };
    let priv = null; try { const sr = fs.readFileSync('/proc/' + pid + '/smaps_rollup', 'utf8'), pc = /^Private_Clean:\s+(\d+) kB/m.exec(sr), pd = /^Private_Dirty:\s+(\d+) kB/m.exec(sr); if (pc && pd) priv = (Number(pc[1]) + Number(pd[1])) / 1024; } catch (e) { /* not readable */ }
    let fds = null; try { fds = fs.readdirSync('/proc/' + pid + '/fd').length; } catch (e) { /* not readable */ }
    const name = (/^Name:\s+(.*)$/m.exec(st) || [])[1] || null, rss = g('VmRSS');
    return { pid, name, rssMB: rss === null ? 0 : r1(rss / 1024), privateMB: r1(priv), threads: g('Threads'), fds };
  } catch (e) { return null; }
}
/** pids whose environment carries the run mark or whose command line names the run folder (same user only; others are unreadable). */
function markedLinux(table, mark, tempRoot) {
  const out = new Set(), needle = Buffer.from(MARK_ENV + '=' + mark + '\0');
  for (const p of table.values()) {
    if (p.pid === process.pid) continue;
    try { const e = Buffer.concat([Buffer.from('\0'), fs.readFileSync('/proc/' + p.pid + '/environ'), Buffer.from('\0')]); if (e.indexOf(Buffer.concat([Buffer.from('\0'), needle])) >= 0) { out.add(p.pid); continue; } } catch (e) { /* not ours or gone */ }
    try { const c = fs.readFileSync('/proc/' + p.pid + '/cmdline', 'utf8'); if (tempRoot && c.includes(tempRoot)) out.add(p.pid); } catch (e) { /* gone */ }
  }
  return out;
}

// ------------------------------------------------------------------------------------------------------------- Windows sampler
// ONE Windows PowerShell 5.1 process, started through the bridge's runner. The harness asks for a sample by writing req.txt (atomically);
// PowerShell answers with res-<seq>.json (written to a .tmp and moved). Every process with its parent, memory, handles and threads; m = its
// command line names the run folder (the service and every engine training of the run do).
const PS_SAMPLER = [
  "$ErrorActionPreference='SilentlyContinue'; $emxTag='eightmax-endurance-sampler'; $dir=$env:EMX_DIR; $mark=$env:EMX_MARK; $parent=[int]$env:EMX_PARENT; $epoch=New-Object DateTime(1970,1,1,0,0,0,([DateTimeKind]::Utc)); $req=Join-Path $dir 'req.txt'; $n=0",
  'while ($true) {',
  // the harness is gone (killed) or its run folder was removed: end, never stay behind (checked about once a second)
  '  $n++; if (($n % 10) -eq 0) { if (-not (Test-Path -LiteralPath $dir)) { break }; if ($parent -gt 0 -and -not (Get-Process -Id $parent -ErrorAction SilentlyContinue)) { break } }',
  '  if (-not (Test-Path -LiteralPath $req)) { Start-Sleep -Milliseconds 100; continue }',
  '  $seq=([IO.File]::ReadAllText($req)).Trim(); Remove-Item -LiteralPath $req -Force',
  "  if ($seq -eq 'quit') { break }",
  '  $a=@(Get-CimInstance Win32_Process | ForEach-Object { $cl=[string]$_.CommandLine; $c=$null; if ($_.CreationDate) { $c=[int64](($_.CreationDate.ToUniversalTime() - $epoch).TotalMilliseconds) }; [ordered]@{ i=[int]$_.ProcessId; pp=[int]$_.ParentProcessId; n=[string]$_.Name; ws=[int64]$_.WorkingSetSize; pr=[int64]$_.PrivatePageCount; h=[int]$_.HandleCount; t=[int]$_.ThreadCount; c=$c; m=[bool]($mark -and $cl.Contains($mark)) } })',
  '  $o=[ordered]@{ seq=$seq; t=[DateTime]::UtcNow.ToString(\'o\'); procs=$a }',
  "  $tmp=Join-Path $dir ('res-' + $seq + '.tmp'); [IO.File]::WriteAllText($tmp, ($o | ConvertTo-Json -Compress -Depth 4)); Move-Item -LiteralPath $tmp -Destination (Join-Path $dir ('res-' + $seq + '.json')) -Force",
  '}'].join('\n');
/** Parses one PowerShell answer into the process list the harness uses. */
function parseWinSample(text) {
  const v = JSON.parse(String(text).replace(/^\uFEFF/, '')), arr = Array.isArray(v.procs) ? v.procs : v.procs ? [v.procs] : [];
  return arr.filter(isObj).map((p) => ({ pid: Number(p.i), ppid: Number(p.pp), name: String(p.n || ''), wsMB: r1(MiB(Number(p.ws))), privateMB: r1(MiB(Number(p.pr))), handles: Number.isFinite(Number(p.h)) ? Number(p.h) : null,
    threads: Number.isFinite(Number(p.t)) ? Number(p.t) : null, createdMs: Number.isFinite(Number(p.c)) && p.c !== null ? Number(p.c) : null, marked: p.m === true }));
}
/** Windows: the service process tree from one sampler answer. A console host (conhost.exe) that Windows starts for a hidden console
 *  child (windowsHide: CREATE_NO_WINDOW gives every child its own console) and whose parent is the service or a process of the tree is
 *  not an engine process: it is listed in consoleHosts, never in tree, lingering or foreign. A console host whose parent is gone is
 *  judged like any other process of the tree (seenTree). seenTree (pid -> creation ms) is updated with every process of the tree.
 *  Identity is the process id AND its creation time (Windows reuses ids quickly): a seen id now held by a process with another creation
 *  time is no longer of the run, so it is dropped from seenTree and a child of that new process is not an orphan of the run (6.5 CI run
 *  49540279653: system processes started by reused ids were counted as orphans). */
// 0.37.0 Milestone 6.6 (endurance round e3, run 49928377328): pid -> the time a seen process of the tree was first found gone, per seenTree
const GONE = new WeakMap();
function winTree(procs, hostPid, seenTree, startedMs, selfPid, nowMs) {
  for (const p of procs) if (seenTree.has(p.pid) && p.pid !== hostPid && p.createdMs !== null && seenTree.get(p.pid) !== null && seenTree.get(p.pid) !== undefined && seenTree.get(p.pid) !== p.createdMs) seenTree.delete(p.pid);
  // A seen process that is gone ended at or before nowMs (the time this sample was in hand). A process created AFTER that moment cannot
  // be its child, even when its ParentProcessId names the old id: Windows reuses ids, and a process whose parent has exited keeps the
  // parent's id (round e3: a CI helper's sleep.exe, whose parent - an MSYS process that had exited - held the id of a console host of
  // the run seen earlier, was counted as an orphan 228 times). A real orphan of the run is created while its parent is alive, so it is
  // still found. Without nowMs (older callers) nothing is recorded and the rule is as before.
  let gone = GONE.get(seenTree); if (!gone) { gone = new Map(); GONE.set(seenTree, gone); }
  if (Number.isFinite(nowMs)) { const live = new Set(procs.map((p) => p.pid)); for (const pid of seenTree.keys()) if (!live.has(pid) && !gone.has(pid)) gone.set(pid, nowMs); for (const pid of [...gone.keys()]) if (live.has(pid) || !seenTree.has(pid)) gone.delete(pid); }
  const bornAfterParentGone = (p) => gone.has(p.ppid) && p.createdMs !== null && p.createdMs > gone.get(p.ppid);
  const isCon = (p) => /^conhost\.exe$/i.test(p.name || ''), hp = procs.find((p) => p.pid === hostPid) || null;
  const all = [], q = hp ? [hp] : [];
  while (q.length) { const x = q.shift(); for (const c of procs) if (c.ppid === x.pid && c.pid !== x.pid && (c.createdMs === null || x.createdMs === null || c.createdMs >= x.createdMs) && !all.includes(c)) { all.push(c); q.push(c); } }
  const consoleHosts = all.filter((p) => isCon(p) && (p.ppid === hostPid || all.some((x) => x.pid === p.ppid && !isCon(x)))), tree = all.filter((p) => !consoleHosts.includes(p));
  for (const c of all) seenTree.set(c.pid, c.createdMs);
  if (hp) seenTree.set(hostPid, hp.createdMs);
  const foreign = procs.filter((p) => p.pid !== hostPid && !all.includes(p) && p.pid !== selfPid && (p.marked || (seenTree.has(p.ppid) && p.createdMs !== null && p.createdMs >= (seenTree.get(p.ppid) || 0) && p.createdMs >= startedMs && !seenTree.has(p.pid) && !bornAfterParentGone(p))));
  return { host: hp, tree, consoleHosts, foreign };
}
function createWinSampler(dir, mark, timeoutMs) {
  fs.mkdirSync(dir, { recursive: true });
  const ps = path.join(process.env.SystemRoot || process.env.windir || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const ac = new AbortController(); let seq = 0, chain = Promise.resolve(), alive = true;
  const env = Object.assign({}, process.env, { EMX_DIR: dir, EMX_MARK: mark, EMX_PARENT: String(process.pid) });
  const done = MB.runProcess({ program: ps, args: ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', PS_SAMPLER], env, timeoutMs, signal: ac.signal }).then((r) => { alive = false; return r; });
  function sample() {
    const run = async () => {
      if (!alive) return { ok: false, message: 'the PowerShell sampler ended' };
      const s = String(++seq), res = path.join(dir, 'res-' + s + '.json');
      writeAtomic(path.join(dir, 'req.txt'), s);
      const until = Date.now() + 30000;
      while (Date.now() < until && alive) { if (fs.existsSync(res)) { try { const p = parseWinSample(fs.readFileSync(res, 'utf8')); fs.rmSync(res, { force: true }); return { ok: true, procs: p }; } catch (e) { await sleep(50); continue; } } await sleep(50); }
      return { ok: false, message: 'no answer from the PowerShell sampler within 30 s' };
    };
    const p = chain.then(run, run); chain = p.catch(() => {}); return p;
  }
  async function stop() { if (alive) { try { writeAtomic(path.join(dir, 'req.txt'), 'quit'); } catch (e) { /* gone */ } const t = setTimeout(() => ac.abort(), 5000); await done; clearTimeout(t); } return done; }
  return { sample, stop };
}

// ------------------------------------------------------------------------------------------------------------- GPU
function findNvidiaSmi() {
  const c = [];
  if (process.platform === 'win32') { c.push(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'nvidia-smi.exe')); c.push(path.join(process.env.ProgramFiles || 'C:\\Program Files', 'NVIDIA Corporation', 'NVSMI', 'nvidia-smi.exe')); }
  else for (const d of String(process.env.PATH || '').split(path.delimiter)) if (d && path.isAbsolute(d)) c.push(path.join(d, 'nvidia-smi'));
  return c.find((f) => { try { return fs.statSync(f).isFile(); } catch (e) { return false; } }) || null;
}
/** nvidia-smi CSV of the GPUs and of the compute processes -> {gpus:[{index, usedMB, totalMB, utilPct}], apps:[{pid, usedMB}]}. */
function parseNvidia(gpuCsv, appCsv) {
  const rows = (t) => String(t || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => l.split(',').map((x) => x.trim()));
  const n = (x) => (Number.isFinite(Number(x)) ? Number(x) : null);
  return { gpus: rows(gpuCsv).map((r) => ({ index: n(r[0]), usedMB: n(r[1]), totalMB: n(r[2]), utilPct: n(r[3]) })), apps: rows(appCsv).map((r) => ({ pid: n(r[0]), usedMB: n(r[1]) })) };
}
async function sampleGpu(smi) {
  if (!smi) return null;
  const a = await MB.runProcess({ program: smi, args: ['--query-gpu=index,memory.used,memory.total,utilization.gpu', '--format=csv,noheader,nounits'], timeoutMs: 8000 });
  if (!a.ok) return { ok: false, code: a.code };
  const b = await MB.runProcess({ program: smi, args: ['--query-compute-apps=pid,used_memory', '--format=csv,noheader,nounits'], timeoutMs: 8000 });
  return Object.assign({ ok: true }, parseNvidia(a.stdout, b.ok ? b.stdout : ''));
}

// ------------------------------------------------------------------------------------------------------------- temp folders
function walkDir(d) { let files = 0, bytes = 0, dirs = 0; const w = (x) => { let es = []; try { es = fs.readdirSync(x, { withFileTypes: true }); } catch (e) { return; } for (const e of es) { const p = path.join(x, e.name); if (e.isDirectory()) { dirs++; w(p); } else { files++; try { bytes += fs.statSync(p).size; } catch (e2) { /* gone */ } } } }; w(d); return { files, bytes, dirs }; }
const ls = (d) => { try { return fs.readdirSync(d); } catch (e) { return []; } };
/** 0.37.0 Milestone 6.6 (Windows CI round e4, diagnostics only: no rule reads them): the records of the store index (index.json read
 *  as it is, without the lock: null when it cannot be read) and the entry folders that have no record (unindexed: their names). */
function storeIndexDiag(st) {
  let idx = null; try { const v = JSON.parse(fs.readFileSync(path.join(st, 'index.json'), 'utf8')); if (v && typeof v.entries === 'object' && v.entries) idx = Object.keys(v.entries); } catch (e) { /* none or being replaced */ }
  return { indexEntries: idx ? idx.length : null, unindexed: idx ? ls(path.join(st, 'entries')).filter((n) => /^[0-9a-f]{64}$/.test(n) && !idx.includes(n)) : null };
}
/** 0.37.0 Milestone 6.6 (Windows CI round e4, diagnostics only): what the store put of a completed training did to the limits. */
const putDiag = (r) => ({ evicted: Array.isArray(r && r.evicted) ? r.evicted.length : null, notRemoved: Array.isArray(r && r.notRemoved) ? r.notRemoved.map((x) => ({ key: String(x.key).slice(0, 16), code: x.code, retries: x.retries })) : null,
  overLimit: r && typeof r.overLimit === 'boolean' ? r.overLimit : null, evictRetries: Array.isArray(r && r.evicted) ? r.evicted.reduce((a, x) => a + (x.retries || 0), 0) : null });
/** 0.37.0 Milestone 6.6 (Windows CI round e4, diagnostics only): the removal of an entry that failed its check in store.get. */
const removalDiag = (g) => ({ removed: g && typeof g.removed === 'boolean' ? g.removed : null, removeCode: (g && g.removeCode) || null, retries: (g && g.removeRetries) || 0 });

/** The run's temp and work folders. leftovers = what must not exist while the service is idle. */
function tempScan(L) {
  const work = path.join(L.tmp, MB.WORK_DIR_NAME), cacheDir = path.join(work, 'state-cache'), out = { leftovers: [], jobDirs: 0, stateCache: { entries: 0, files: 0, bytes: 0 }, store: null, tmpFiles: 0, tmpBytes: 0 };
  const all = walkDir(L.tmp); out.tmpFiles = all.files; out.tmpBytes = all.bytes;
  for (const n of ls(L.tmp)) if (n !== MB.WORK_DIR_NAME) out.leftovers.push('tmp/' + n);
  for (const n of ls(work)) {
    if (n === 'state-cache') continue;
    // 0.37.0 Milestone 6.6 (package E): the 6.5 run jobs' base folder m65-jobs stays (empty); a run folder in it while the service is idle is a leftover
    if (n === 'm65-jobs') { for (const r of ls(path.join(work, n))) out.leftovers.push('tmp/' + MB.WORK_DIR_NAME + '/m65-jobs/' + r); continue; }
    if (/^job-/.test(n)) out.jobDirs++;
    out.leftovers.push('tmp/' + MB.WORK_DIR_NAME + '/' + n);
  }
  const sc = walkDir(cacheDir); out.stateCache = { entries: ls(cacheDir).filter((n) => n.endsWith('.json')).length, files: sc.files, bytes: sc.bytes };
  for (const n of ls(cacheDir)) if (!/^[0-9a-f]{64}-\d+(-deal\d+)?(-b[0-9a-f]{16})?\.(state|json)$/.test(n)) out.leftovers.push('tmp/' + MB.WORK_DIR_NAME + '/state-cache/' + n);
  const st = path.join(L.data, 'strategy-store');
  if (fs.existsSync(st)) {
    const e = walkDir(path.join(st, 'entries'));
    out.store = { entries: ls(path.join(st, 'entries')).length, bytes: e.bytes, tmp: ls(path.join(st, 'tmp')).length, trash: ls(path.join(st, 'trash')).length, leases: ls(path.join(st, 'leases')).reduce((a, k) => a + ls(path.join(st, 'leases', k)).length, 0), runs: ls(path.join(st, 'runs')).length };
    Object.assign(out.store, storeIndexDiag(st));   // 0.37.0 Milestone 6.6 (Windows CI round e4): diagnostics only, judged by no rule
    for (const k of ['tmp', 'trash', 'runs']) for (const n of ls(path.join(st, k))) out.leftovers.push('data/strategy-store/' + k + '/' + n);
    for (const k of ls(path.join(st, 'leases'))) for (const n of ls(path.join(st, 'leases', k))) out.leftovers.push('data/strategy-store/leases/' + k + '/' + n);
  }
  for (const n of ls(L.data)) if (!['strategy-store', 'engine-selection.json'].includes(n)) out.leftovers.push('data/' + n);
  // 0.37.0 Milestone 6.6 (package E): the data dir of engine-switch (suite m66) holds only engines/<switch id>/{program, manifest}, the
  // user trust store and the selection file; anything else (a selection temp file, an analyzer or install leftover) is a leftover
  if (L.switch && fs.existsSync(L.switch)) {
    const K = K66(), EM = require('../analysis/engine-manager.cjs'), ids = Object.values(K.SWITCH_IDS), progs = ['mwcli', 'mwcli.exe', EM.MANIFEST_FILE];
    for (const n of ls(L.switch)) {
      if (n === EM.USER_TRUST_FILE || n === EM.SELECTION_FILE) continue;
      if (n !== EM.USER_ENGINES_DIR) { out.leftovers.push('switch-data/' + n); continue; }
      for (const e of ls(path.join(L.switch, n))) {
        if (!ids.includes(e)) { out.leftovers.push('switch-data/' + n + '/' + e); continue; }
        for (const f of ls(path.join(L.switch, n, e))) if (!progs.includes(f)) out.leftovers.push('switch-data/' + n + '/' + e + '/' + f);
      }
    }
  }
  return out;
}

// ------------------------------------------------------------------------------------------------------------- judgement (pure)
/** fds / handles / threads of the service after each job: time-weighted thirds of the run. */
function countGrowth(points, runMs, rule) {
  const v = points.filter((x) => Number.isFinite(x.t) && Number.isFinite(x.n)).sort((a, b) => a.t - b.t);
  const first = v.filter((x) => x.t <= runMs / 3), last = v.filter((x) => x.t >= runMs * 2 / 3);
  const mean = (a) => (a.length ? a.reduce((s, x) => s + x.n, 0) / a.length : null);
  const f = mean(first), l = mean(last), allowed = f === null ? null : Math.max(rule.min, rule.share * f), growth = f === null || l === null ? null : l - f;
  const enough = first.length >= RULES.counts.minProbesPerThird && last.length >= RULES.counts.minProbesPerThird;
  const judged = runMs >= RULES.minJudgedRunMs && enough;
  return { judged, probes: v.length, firstThirdMean: r1(f), lastThirdMean: r1(l), growth: r1(growth), allowed: r1(allowed), max: v.length ? Math.max(...v.map((x) => x.n)) : null, min: v.length ? Math.min(...v.map((x) => x.n)) : null,
    ok: judged ? growth <= allowed : null, note: runMs < RULES.minJudgedRunMs ? 'run shorter than 10 minutes: recorded, not judged' : !enough ? 'fewer than ' + RULES.counts.minProbesPerThird + ' probes in a third: recorded, not judged' : null };
}
/** Median job time of the first and last third of the run (by job start). */
function driftOf(jobs, runMs, key) {
  const v = jobs.filter((j) => Number.isFinite(j[key]) && Number.isFinite(j.startT));
  const first = v.filter((j) => j.startT <= runMs / 3).map((j) => j[key]), last = v.filter((j) => j.startT >= runMs * 2 / 3).map((j) => j[key]);
  const f = median(first), l = median(last), limit = f === null ? null : RULES.drift.ratio * f + RULES.drift.plusMs;
  const enough = first.length >= RULES.drift.minJobsPerThird && last.length >= RULES.drift.minJobsPerThird, judged = runMs >= RULES.minJudgedRunMs && enough;
  return { judged, jobs: v.length, firstThird: { jobs: first.length, medianMs: r1(f) }, lastThird: { jobs: last.length, medianMs: r1(l) }, limitMs: r1(limit), ratio: f > 0 && l !== null ? r3(l / f) : null,
    ok: judged ? l <= limit : null, note: runMs < RULES.minJudgedRunMs ? 'run shorter than 10 minutes: recorded, not judged' : !enough ? 'fewer than ' + RULES.drift.minJobsPerThird + ' reference jobs in a third: recorded, not judged' : null };
}
/** The judgement of a run from its files' contents. */
function judge(run, samples, jobs, events) {
  const periodic = samples.filter((s) => s.kind === 'periodic' || s.kind === 'final').filter((s) => s.host && Number.isFinite(s.t));
  const t0 = periodic.length ? periodic[0].t : 0, runMs = periodic.length ? periodic[periodic.length - 1].t - t0 : 0;
  const ended = events.some((e) => e.event === 'end'), interrupted = !ended;
  const series = (k) => periodic.filter((s) => Number.isFinite(s.host[k])).map((s) => ({ t: s.t - t0, mb: s.host[k] }));
  const memKey = run && run.platform === 'win32' ? 'wsMB' : 'rssMB';
  const opt = { intervalMs: run && run.intervalMs, from: 0, to: runMs };
  const memory = { workingSetOrRss: Object.assign({ series: memKey, samples: series(memKey).length }, RS.growthOf(series(memKey), runMs, opt)), privateBytes: Object.assign({ series: 'privateMB', samples: series('privateMB').length }, RS.growthOf(series('privateMB'), runMs, opt)) };
  // informational (never judged): the lowest idle value of each minute of the run (idle periodic and post-job samples), a slow creep of
  // the floor shows here before the growth rule sees it
  const floors = new Map();
  for (const s of samples) {
    if (s.idle !== true || !s.host || !Number.isFinite(s.t) || (s.kind !== 'periodic' && s.kind !== 'post-job')) continue;
    const m = Math.floor((s.t - t0) / 60000); if (m < 0) continue;
    const f = floors.get(m) || { minute: m, minMB: null, privateMinMB: null, samples: 0 }; f.samples++;
    if (Number.isFinite(s.host[memKey]) && (f.minMB === null || s.host[memKey] < f.minMB)) f.minMB = s.host[memKey];
    if (Number.isFinite(s.host.privateMB) && (f.privateMinMB === null || s.host.privateMB < f.privateMinMB)) f.privateMinMB = s.host.privateMB;
    floors.set(m, f);
  }
  memory.idleFloorPerMinute = { judged: false, note: 'information only (no rule)', series: memKey, minutes: [...floors.values()].sort((a, b) => a.minute - b.minute) };
  const post = samples.filter((s) => s.kind === 'post-job' && s.host && s.idle === true).map((s) => Object.assign({}, s, { t: s.t - t0 }));
  const cnt = (k) => post.filter((s) => Number.isFinite(s.host[k])).map((s) => ({ t: s.t, n: s.host[k] }));
  const counts = {};
  if (cnt('fds').length) counts.fds = countGrowth(cnt('fds'), runMs, RULES.counts.fds);
  if (cnt('handles').length) counts.handles = countGrowth(cnt('handles'), runMs, RULES.counts.handles);
  if (cnt('threads').length) counts.threads = countGrowth(cnt('threads'), runMs, RULES.counts.threads);
  // exact checks (every run, whatever its length)
  const orphanFindings = [], tempFindings = [];
  for (const s of samples) {
    if ((s.kind === 'post-job' || s.kind === 'end') && s.orphans && (s.orphans.orphans.length || s.orphans.lingering.length)) orphanFindings.push({ kind: s.kind, job: s.job, t: s.t, orphans: s.orphans.orphans, lingering: s.orphans.lingering });
    if ((s.kind === 'post-job' && s.idle === true || s.kind === 'end') && s.temp && s.temp.leftovers.length) tempFindings.push({ kind: s.kind, job: s.job, t: s.t, leftovers: s.temp.leftovers.slice(0, 20) });
  }
  const endS = samples.find((s) => s.kind === 'end') || null;
  const cfg = run || {};
  const bounded = [];
  for (const s of samples) {
    if (!s.temp || s.idle !== true) continue;   // while a job runs a put briefly holds one entry more (evicted right after it)
    if (s.temp.stateCache && s.temp.stateCache.entries > (cfg.cacheMaxEntries || DEFAULTS.cacheMaxEntries)) bounded.push({ t: s.t, what: 'state cache entries ' + s.temp.stateCache.entries + ' > ' + (cfg.cacheMaxEntries || DEFAULTS.cacheMaxEntries) });
    if (s.temp.stateCache && s.temp.stateCache.bytes > (cfg.cacheMaxBytes || DEFAULTS.cacheMaxBytes)) bounded.push({ t: s.t, what: 'state cache bytes ' + s.temp.stateCache.bytes + ' > ' + (cfg.cacheMaxBytes || DEFAULTS.cacheMaxBytes) });
    if (s.temp.store && s.temp.store.entries > (cfg.storeMaxEntries || DEFAULTS.storeMaxEntries)) bounded.push({ t: s.t, what: 'store entries ' + s.temp.store.entries + ' > ' + (cfg.storeMaxEntries || DEFAULTS.storeMaxEntries) });
    if (s.temp.store && Number.isFinite(s.temp.store.bytes) && s.temp.store.bytes > (cfg.storeMaxBytes || DEFAULTS.storeMaxBytes)) bounded.push({ t: s.t, what: 'store bytes ' + s.temp.store.bytes + ' > ' + (cfg.storeMaxBytes || DEFAULTS.storeMaxBytes) });
  }
  const isSkip = (j) => j.skipped === true && j.ok === null;   // a skipped job: never counted as passed, never as failed
  const skippedJobs = jobs.filter(isSkip).map((j) => ({ seq: j.seq, kind: j.kind, outcome: j.outcome }));
  const jobFindings = jobs.filter((j) => j.ok !== true && !isSkip(j)).map((j) => ({ seq: j.seq, kind: j.kind, outcome: j.outcome, expected: j.expected, problem: j.problem || null }));
  const pingFindings = jobs.filter((j) => j.pingAfter === false).map((j) => ({ seq: j.seq, kind: j.kind }));
  const byKind = {};
  for (const j of jobs) { const b = byKind[j.kind] || (byKind[j.kind] = { jobs: 0, ok: 0, skipped: 0, outcomes: {}, medianMs: null, ms: [] }); b.jobs++; if (j.ok === true) b.ok++; if (isSkip(j)) b.skipped++; b.outcomes[j.outcome] = (b.outcomes[j.outcome] || 0) + 1; b.ms.push(j.ms); }
  for (const b of Object.values(byKind)) { b.medianMs = r1(median(b.ms)); delete b.ms; }
  const ref = jobs.filter((j) => j.kind === RULES.drift.kind && j.native === true).map((j) => Object.assign({}, j, { startT: j.startT - t0 }));
  const drift = { totalMs: driftOf(ref, runMs, 'ms'), workbenchMs: driftOf(ref, runMs, 'workbenchMs') };
  // engine children (informational): the largest engine process sampled during each job, by kind, first vs last third
  const eng = {};
  for (const s of samples) { if (!Array.isArray(s.engines) || !s.engines.length || s.job === null || s.job === undefined) continue; const pk = Math.max(...s.engines.map((e) => e.rssMB || e.wsMB || 0)); const k = s.jobKind || '?'; const e = eng[k] || (eng[k] = { samples: 0, maxMB: 0, maxThreads: 0, firstThird: [], lastThird: [] }); e.samples++; e.maxMB = Math.max(e.maxMB, pk); e.maxThreads = Math.max(e.maxThreads, ...s.engines.map((x) => x.threads || 0)); if (s.t - t0 <= runMs / 3) e.firstThird.push(pk); else if (s.t - t0 >= runMs * 2 / 3) e.lastThird.push(pk); }
  for (const e of Object.values(eng)) { e.firstThirdMedianMB = r1(median(e.firstThird)); e.lastThirdMedianMB = r1(median(e.lastThird)); delete e.firstThird; delete e.lastThird; }
  const rules = [];
  const add = (name, judged, ok, detail) => rules.push({ rule: name, judged, ok: judged ? ok : null, detail });
  add('memory: service working set / RSS (growthOf, unchanged)', memory.workingSetOrRss.judged === true, memory.workingSetOrRss.ok === true, memory.workingSetOrRss.note || memory.workingSetOrRss.reason || (memory.workingSetOrRss.growthMB + ' MB growth (allowed ' + memory.workingSetOrRss.allowedMB + '), slope ' + memory.workingSetOrRss.slopeMBPerMin + ' MB/min'));
  add('memory: service private bytes (growthOf, unchanged)', memory.privateBytes.judged === true, memory.privateBytes.ok === true, memory.privateBytes.note || memory.privateBytes.reason || (memory.privateBytes.growthMB + ' MB growth (allowed ' + memory.privateBytes.allowedMB + '), slope ' + memory.privateBytes.slopeMBPerMin + ' MB/min'));
  for (const [k, g] of Object.entries(counts)) add(k + ' of the service bounded', g.judged, g.ok === true, g.note || (g.growth + ' (allowed ' + g.allowed + ', first third ' + g.firstThirdMean + ', last third ' + g.lastThirdMean + ')'));
  if (!Object.keys(counts).length) add('fds / handles / threads of the service bounded', false, null, 'no idle probe recorded');
  add('no orphan process (after every job and at the end)', true, orphanFindings.length === 0 && !!endS, endS ? orphanFindings.length + ' finding(s)' : 'the end check is missing (interrupted run)');
  add('no temp file left (after every job and at the end)', true, tempFindings.length === 0 && !!endS, endS ? tempFindings.length + ' finding(s)' : 'the end check is missing (interrupted run)');
  add('caches and the store within their limits', true, bounded.length === 0, bounded.length + ' finding(s)');
  add('every job with its expected outcome; the service answers after every job', true, jobFindings.length === 0 && pingFindings.length === 0 && jobs.length > 0, jobs.length + ' jobs, ' + jobFindings.length + ' unexpected, ' + pingFindings.length + ' without an answer');
  add('no skipped job (a skipped job is never counted as passed)', skippedJobs.length === 0, true, skippedJobs.length ? skippedJobs.length + ' skipped job(s): ' + [...new Set(skippedJobs.map((j) => j.kind + ' ' + j.outcome))].join(', ') + ': recorded, not judged' : '0 skipped');
  add('per-job time drift (calc-ref total)', drift.totalMs.judged, drift.totalMs.ok === true, drift.totalMs.note || (drift.totalMs.firstThird.medianMs + ' -> ' + drift.totalMs.lastThird.medianMs + ' ms (limit ' + drift.totalMs.limitMs + ')'));
  // 0.37.0 Milestone 6.6 (package E): suite m66 - every kind of the cycle must have run (a kind that never ran is not covered: not judged)
  const cyc = run && Array.isArray(run.cycle) ? run.cycle : CYCLE;
  const kindRows = K66().kindTable(cyc, jobs, samples, runMs, t0);
  // a run limited by --kinds never covers the whole cycle: recorded, not judged (such a run is NOT JUDGED at best, never PASS)
  if (run && Array.isArray(run.kindsOnly) && run.kindsOnly.length) add('the whole cycle of the suite ran (no --kinds limit)', false, true, 'limited by --kinds to ' + run.kindsOnly.join(',') + ': recorded, not judged');
  if (run && run.suite === 'm66') { const nr = kindRows.filter((k) => k.verdict === 'NOT RUN').map((k) => k.kind); add('every job kind of the cycle ran (suite m66)', nr.length === 0, true, nr.length ? 'not run: ' + nr.join(', ') + ': recorded, not judged' : kindRows.length + ' kinds ran'); }
  add('per-job time drift (calc-ref Workbench side)', drift.workbenchMs.judged, drift.workbenchMs.ok === true, drift.workbenchMs.note || (drift.workbenchMs.firstThird.medianMs + ' -> ' + drift.workbenchMs.lastThird.medianMs + ' ms (limit ' + drift.workbenchMs.limitMs + ')'));
  const failing = rules.filter((r) => r.judged && r.ok === false), notJudged = rules.filter((r) => !r.judged);
  const verdict = failing.length ? 'FAIL' : notJudged.length ? 'NOT JUDGED' : 'PASS';
  const kinds = cyc.filter((k, i) => cyc.indexOf(k) === i);
  return { format: FORMAT + '-judgement', version: VERSION, tool: TOOL, verdict, interrupted, runMs: Math.round(runMs), runMinutes: r1(runMs / 60000), judgedRunMinMs: RULES.minJudgedRunMs,
    note: runMs < RULES.minJudgedRunMs ? 'run shorter than 10 minutes: the trend rules are recorded, not judged (tools/resource-sampler-040.cjs rule)' : null,
    platform: run ? run.platform : null, engine: run ? run.engine || null : null, rules, failing: failing.map((r) => r.rule + ': ' + r.detail), notJudged: notJudged.map((r) => r.rule + ': ' + r.detail),
    memory, counts, drift, orphans: { findings: orphanFindings.slice(0, 50), count: orphanFindings.length }, temp: { findings: tempFindings.slice(0, 50), count: tempFindings.length, end: endS ? endS.temp : null }, bounded: bounded.slice(0, 50),
    jobs: { total: jobs.length, unexpected: jobFindings.slice(0, 50), skipped: skippedJobs.slice(0, 50), skippedCount: skippedJobs.length, withoutAnswer: pingFindings.slice(0, 50), byKind, kindsMissing: kinds.filter((k) => !byKind[k]) }, engineChildren: eng,
    suite: run && run.suite ? run.suite : 'm65', profile: run && run.profile ? run.profile : null, kindsOnly: run && Array.isArray(run.kindsOnly) && run.kindsOnly.length ? run.kindsOnly : null, kinds: kindRows,
    samples: { total: samples.length, periodic: periodic.length, postJob: post.length },
    criteria: RULES };   // not 'RULES': next to 'rules', Windows PowerShell 5.1 ConvertFrom-Json refuses keys that differ only in case
}
function summaryMd(j, run) {
  const L = ['# Endurance run (' + TOOL + ')', '', '- verdict: **' + j.verdict + '**' + (j.interrupted ? ' (interrupted run: judged from the files written so far)' : ''), '- run: ' + j.runMinutes + ' min of samples, platform ' + j.platform + ', engine ' + (run && run.engine ? run.engine.label + ' ' + run.engine.version + ' build ' + run.engine.build : '?'),
    '- jobs: ' + j.jobs.total + ', unexpected ' + j.jobs.unexpected.length + ', skipped ' + (j.jobs.skippedCount || 0) + (j.jobs.kindsMissing.length ? ', kinds not run: ' + j.jobs.kindsMissing.join(', ') : ''),
    '- suite ' + (j.suite || 'm65') + (j.profile ? ', profile ' + j.profile : '') + (j.kindsOnly ? ', LIMITED by --kinds to ' + j.kindsOnly.join(',') + ' (not the whole cycle)' : ''), j.note ? '- ' + j.note : null, '', '| rule | judged | result | detail |', '|---|---|---|---|'];
  for (const r of j.rules) L.push('| ' + r.rule + ' | ' + (r.judged ? 'yes' : 'no') + ' | ' + (r.judged ? (r.ok ? 'PASS' : 'FAIL') : 'recorded') + ' | ' + String(r.detail).replace(/\|/g, '/') + ' |');
  L.push('', '| job kind | jobs | ok | median ms | outcomes |', '|---|---|---|---|---|');
  for (const [k, b] of Object.entries(j.jobs.byKind)) L.push('| ' + k + ' | ' + b.jobs + ' | ' + b.ok + ' | ' + b.medianMs + ' | ' + Object.entries(b.outcomes).map(([o, n]) => o + ' x' + n).join(', ') + ' |');
  if (Array.isArray(j.kinds)) L.push('', '## Per-kind verdicts (suite ' + (j.suite || 'm65') + (j.profile ? ', profile ' + j.profile : '') + (j.kindsOnly ? ', LIMITED by --kinds to ' + j.kindsOnly.join(',') : '') + ')', '', K66().kindTableMd(j.kinds));   // 0.37.0 Milestone 6.6 (package E)
  return L.filter((x) => x !== null).join('\n') + '\n';
}
function judgeDir(dir) {
  const run = readJson(path.join(dir, 'run.json'));
  const j = judge(run, readJsonl(path.join(dir, 'samples.jsonl')), readJsonl(path.join(dir, 'jobs.jsonl')), readJsonl(path.join(dir, 'events.jsonl')));
  writeAtomic(path.join(dir, 'judgement.json'), JSON.stringify(j, null, 1) + '\n'); writeAtomic(path.join(dir, 'summary.md'), summaryMd(j, run));
  return j;
}
const exitOf = (j) => (j.verdict === 'PASS' ? 0 : j.verdict === 'FAIL' ? 1 : 5);

// ------------------------------------------------------------------------------------------------------------- the service process
async function hostMain(ctl) {
  const cfg = readJson(path.join(ctl, 'config.json'));
  const EM = require('../analysis/engine-manager.cjs'), SV = require('../analysis/service.cjs'), A = require('../analysis/analyzer.cjs');
  const SS = require('../analysis/strategy-store.cjs'), TR = require('../analysis/training-runner.cjs');
  const HR = require('../src/hand-replay.js'), T = require('../src/solver-translate-535.js');
  const logFile = cfg.logFile, log = (m) => { try { fs.appendFileSync(logFile, new Date().toISOString() + ' ' + m + '\n'); } catch (e) { /* out dir gone */ } };
  const mgr = EM.createManager({ root: cfg.root, dataDir: cfg.dataDir });
  const svc = SV.createService({ port: 0, root: cfg.root, engineManager: mgr, analyzerConfig: { cacheMaxBytes: cfg.cacheMaxBytes, cacheMaxEntries: cfg.cacheMaxEntries }, log: (m) => log('service: ' + m) });
  const st = await svc.start();
  if (!st.ok) { writeAtomic(path.join(ctl, 'ready.json'), JSON.stringify({ ok: false, code: st.code, message: st.message })); return 3; }
  const store = SS.createStore({ dataDir: cfg.dataDir, appRoot: cfg.root }); store.ensure(); store.setLimits({ maxEntries: cfg.storeMaxEntries, maxBytes: cfg.storeMaxBytes });
  const runner = TR.createRunner({ store, appRoot: cfg.root });
  const cur = await mgr.current();
  writeAtomic(path.join(ctl, 'ready.json'), JSON.stringify({ ok: true, port: st.port, token: st.token, pid: process.pid, engine: cur.ok ? cur.engine.summary() : null, engineCode: cur.ok ? null : cur.code, engineMessage: cur.ok ? null : cur.message }));
  log('ready on port ' + st.port + ', engine ' + (cur.ok ? cur.engine.engineId + ' ' + cur.engine.build : cur.code));
  const lines = fs.readFileSync(path.join(cfg.root, HANDS_FILE), 'utf8').split('\n').filter(Boolean);
  const specOf = (seed) => { const RH = require('../src/recorded-hand.js'); const rec = RH.parseJsonl(lines[REF.record], { validate: false }).records[0]; const dp = HR.decisionPoint(rec, REF.k); const tr = T.translate(dp, { menus: T.MENU_PRESETS.light, seed }); return JSON.stringify(tr.spec); };
  const engineNow = async () => { const c = await mgr.current(); return c.ok ? c.engine : null; };
  const until = (h, pred) => (ev) => { if (pred(ev)) h(); };
  const live = new Set();   // runner handles of trainings in progress (stopped by the watchdog when the harness is gone)
  const track = (h) => { if (h && h.ok && h.done) { live.add(h); h.done.then(() => live.delete(h), () => live.delete(h)); if (stopping) h.cancel(); } return h; };   // started while stopping: cancelled at once
  const ops = {
    async 'train-interrupt'(a) {
      const engine = await engineNow(); if (!engine) return { outcome: 'engine-unavailable' };
      let handle = null, stopAt = null; const t0 = mono();
      handle = track(await runner.start({ engine, specText: specOf(a.seed), deals: 3 * cfg.trainChunk, chunkDeals: cfg.trainChunk, threads: cfg.threads, memMiB: cfg.memMiB,
        onProgress: until(() => { if (!stopAt) stopAt = setTimeout(() => handle && handle.stop(), 150); }, (ev) => ev.event === 'chunk-start' && ev.chunkIndex === 1) }));
      if (!handle.ok) return { outcome: 'start-refused:' + handle.code };
      const r1x = await handle.done; if (stopAt) clearTimeout(stopAt);
      const h2 = track(await runner.resume(handle.runId, { engine })); if (!h2.ok) return { outcome: 'resume-refused:' + h2.code, first: r1x.status };
      const r2x = await h2.done;
      let got = null; if (r2x.status === 'completed') { const g = await store.get(r2x.key, { engine }); got = g.ok; if (g.ok) g.release(); }
      return { outcome: r1x.status + '>' + r2x.status + (got === true ? '>stored' : got === false ? '>store-get-failed' : ''), chunkLost: !!r1x.chunkLost, engineMs: [].concat(r1x.chunks || [], r2x.chunks || []).reduce((s, x) => s + (x.ms || 0), 0), ms: mono() - t0,
        storePut: r2x.status === 'completed' ? putDiag(r2x) : null };   // 0.37.0 Milestone 6.6 (Windows CI round e4): diagnostics only
    },
    async 'train-corrupt'(a) {
      const engine = await engineNow(); if (!engine) return { outcome: 'engine-unavailable' };
      let handle = null; const t0 = mono();
      handle = track(await runner.start({ engine, specText: specOf(a.seed), deals: 2 * cfg.trainChunk, chunkDeals: cfg.trainChunk, threads: cfg.threads, memMiB: cfg.memMiB,
        onProgress: until(() => handle && handle.pause(), (ev) => ev.event === 'chunk' && ev.chunkIndex === 1) }));
      if (!handle.ok) return { outcome: 'start-refused:' + handle.code };
      const r = await handle.done; if (r.status !== 'paused' || !r.checkpoint) { runner.discard(handle.runId); return { outcome: 'not-paused:' + r.status }; }
      const fd = fs.openSync(r.checkpoint.path, 'r+'); try { fs.writeSync(fd, Buffer.alloc(64, 0xa5), 0, 64, Math.floor(r.checkpoint.bytes / 2)); } finally { fs.closeSync(fd); }
      const h2 = track(await runner.resume(handle.runId, { engine })); let resumeCode = h2.ok ? 'resumed' : h2.code;
      if (h2.ok) { await h2.done; resumeCode = 'resumed-corrupt-checkpoint'; }
      const d = runner.discard(handle.runId);
      // a stored entry with a corrupted state: the least recently used one that is not in use
      const l = store.list(); let entryCode = 'no-entry', entryRemoval = null;
      const victim = l.ok ? l.entries.filter((e) => !e.inUse).slice(-1)[0] : null;
      if (victim) { const f = path.join(store.paths.entries, victim.key, 'state.bin'); try { const fd2 = fs.openSync(f, 'r+'); try { fs.writeSync(fd2, Buffer.alloc(64, 0x5a), 0, 64, 0); } finally { fs.closeSync(fd2); } } catch (e) { entryCode = 'corrupt-write-failed'; }
        if (entryCode === 'no-entry') { const g = await store.get(victim.key, { engine }); entryCode = g.ok ? 'served-corrupt-entry' : g.code; if (g.ok) g.release(); else entryRemoval = Object.assign({ key: victim.key.slice(0, 16) }, removalDiag(g)); const l2 = store.list(); if (l2.ok && l2.entries.some((e) => e.key === victim.key)) entryCode += '+kept'; } }
      return { outcome: 'checkpoint:' + resumeCode + ',discard:' + (d.ok ? 'removed' : d.code) + ',entry:' + entryCode, engineMs: (r.chunks || []).reduce((s, x) => s + (x.ms || 0), 0), ms: mono() - t0,
        entryRemoval };   // 0.37.0 Milestone 6.6 (Windows CI round e4): diagnostics only
    },
    async 'train-cancel'(a) {
      const engine = await engineNow(); if (!engine) return { outcome: 'engine-unavailable' };
      let handle = null, tm = null; const t0 = mono();
      handle = track(await runner.start({ engine, specText: specOf(a.seed), deals: 4 * cfg.trainChunk, chunkDeals: cfg.trainChunk, threads: cfg.threads, memMiB: cfg.memMiB,
        onProgress: until(() => { if (!tm) tm = setTimeout(() => handle && handle.cancel(), 150); }, (ev) => ev.event === 'chunk-start' && ev.chunkIndex === 1) }));
      if (!handle.ok) return { outcome: 'start-refused:' + handle.code };
      const r = await handle.done; if (tm) clearTimeout(tm);
      return { outcome: r.status + (fs.existsSync(path.join(store.paths.runs, handle.runId)) ? '+run-folder-kept' : ''), ms: mono() - t0 };
    },
    // 0.37.0 Milestone 6.6 (package E): engine-switch on a second engine manager (cfg.switchDataDir), tools/endurance-kinds-0370m66.cjs
    async 'engine-switch'(a) { if (!cfg.switchDataDir) return { outcome: 'skipped-no-switch-dir', skipped: true, why: 'suite m65 has no switch data dir' }; return K66().engineSwitchOp(cfg, a, { EM, A, lines, REF, evSamples: DEFAULTS.evSamples }); },
    async 'engine-broken'(a) {
      const t0 = mono();
      const bm = EM.createManager({ root: cfg.root, dataDir: cfg.brokenDataDir, env: {} });
      const v = await bm.verify(BROKEN_ID);
      const an = A.createAnalyzer65({ root: cfg.root, engineManager: bm, cache: false });
      let res; try { res = await an.analyze(lines[a.record], a.k, { source: 'native', menus: 'light', limits: { deals: 5000, threads: cfg.threads, memMiB: cfg.memMiB, evSamples: DEFAULTS.evSamples, timeoutMs: 120000 } }); } finally { an.close(); }
      const codes = (res.errors || []).map((e) => e.code);
      return { outcome: 'verify:' + (v.ok ? 'usable' : (v.rejection && v.rejection.code) || v.code) + ',analysis:' + res.source.kind + ':' + (codes[0] || 'none'), ms: mono() - t0 };
    },
  };
  let busy = false, stopping = false, timer = null;
  // a terminal Ctrl+C is for the harness, which finishes the job in progress and then sends 'stop' (the service runs in its own process
  // group on POSIX, so this is a second line of defence: a SIGINT that reaches this process anyway is logged, not obeyed)
  process.on('SIGINT', () => log('SIGINT ignored: the harness stops the service'));
  const watchdog = setInterval(() => {
    // the harness that started this process is gone (killed): cancel the trainings in progress, stop the service, remove the run's temp
    // folder (unless --keep-temp) and end, never stay behind
    let gone = !fs.existsSync(ctl); if (!gone && cfg.harnessPid) { try { process.kill(cfg.harnessPid, 0); } catch (e) { gone = e.code !== 'EPERM'; } }
    if (!gone || stopping) return;
    stopping = true; if (timer) clearInterval(timer); clearInterval(watchdog); log('the harness is gone: stopping');
    (async () => {
      for (const h of live) { try { h.cancel(); } catch (e) { /* ended */ } }
      for (let i = 0; i < 150 && live.size; i++) await sleep(100);   // every training ended (one started meanwhile is cancelled by track)
      try { await svc.stop(); } catch (e) { log('service stop error ' + msgOf(e)); }
      for (let i = 0; i < 100 && svc.busy(); i++) await sleep(100);   // the cancelled calculation's engine has ended
      if (cfg.tempRoot && !cfg.keepTemp) { try { fs.rmSync(cfg.tempRoot, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); log('temp folder removed'); } catch (e) { log('temp folder not removed: ' + msgOf(e)); } }
    })().finally(() => process.exit(4));
  }, 2000);
  return new Promise((resolve) => {
    const tick = async () => {
      if (busy || stopping) return; busy = true;
      try {
        const cmds = ls(ctl).filter((n) => /^cmd-\d+\.json$/.test(n)).sort((x, y) => Number(x.slice(4, -5)) - Number(y.slice(4, -5)));
        for (const n of cmds) {
          const c = readJson(path.join(ctl, n)); fs.rmSync(path.join(ctl, n), { force: true }); if (!c) continue;
          if (c.op === 'stop') {
            stopping = true; clearInterval(timer); clearInterval(watchdog);
            await svc.stop(); log('stopped');
            writeAtomic(path.join(ctl, 'res-' + c.id + '.json'), JSON.stringify({ ok: true, outcome: 'stopped' })); resolve(0); return;
          }
          let out; try { out = ops[c.op] ? await ops[c.op](c) : { outcome: 'unknown-op' }; } catch (e) { out = { outcome: 'error', message: msgOf(e) }; }
          log(c.op + ' ' + out.outcome);
          writeAtomic(path.join(ctl, 'res-' + c.id + '.json'), JSON.stringify(Object.assign({ ok: true }, out)));
        }
      } catch (e) { log('control error ' + msgOf(e)); } finally { busy = false; }
    };
    timer = setInterval(tick, 100);
  });
}

// ------------------------------------------------------------------------------------------------------------- the harness
const pidAlive = (pid) => { if (!Number.isInteger(pid) || pid <= 0) return false; try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
/** Removes the temp folders (em-endurance-<runId>) of earlier runs that were killed: neither their harness nor their service process is
 *  alive. A folder without its control files is removed only when it is older than an hour (a run that is just starting). -> [names] */
function sweepStale(tmpDir, o) {
  const alive = (o && o.alive) || pidAlive, now = (o && o.now) || Date.now(), out = [];
  for (const n of ls(tmpDir)) {
    if (!/^em-endurance-\d{14}-[0-9a-f]{8}$/.test(n)) continue;
    const d = path.join(tmpDir, n), cfg = readJson(path.join(d, 'ctl', 'config.json')), ready = readJson(path.join(d, 'ctl', 'ready.json'));
    let st = null; try { st = fs.statSync(d); } catch (e) { continue; }
    const pids = [cfg && cfg.harnessPid, ready && ready.pid].filter((x) => Number.isInteger(x));
    if (pids.some(alive)) continue;
    if (!pids.length && now - st.mtimeMs < 3600000) continue;
    try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); out.push(n); } catch (e) { /* in use: kept */ }
  }
  return out;
}
function discoverDecisions() {
  const RH = require('../src/recorded-hand.js'), HR = require('../src/hand-replay.js'), T = require('../src/solver-translate-535.js');
  const lines = fs.readFileSync(path.join(APP, HANDS_FILE), 'utf8').split('\n').filter(Boolean), out = [];
  lines.forEach((line, i) => { const rec = RH.parseJsonl(line, { validate: false }).records[0]; if (!rec) return;
    for (let k = 0; k < (rec.actions || []).length; k++) { const dp = HR.decisionPoint(rec, k); if (!dp.ok || dp.street !== 'preflop') continue; const tr = T.translate(dp, { menus: T.MENU_PRESETS.light }); if (tr.ok) out.push({ record: i, k, n: tr.spec.n, position: dp.hero.position }); } });
  // every 5th decision: different hands, seats and table sizes in turn
  return { lines, decisions: out.filter((x, i) => i % 5 === 0) };
}
/** Builds the broken engine of a separate data dir: a copy of the Node runtime named as the engine program (it does not answer --build-id). */
async function makeBrokenEngine(brokenData) {
  const MF = require('./engine-manifest-0370m65.cjs'), TE = require('./trusted-engines-0370m65.cjs'), EM = require('../analysis/engine-manager.cjs');
  const folder = path.join(brokenData, 'engines', BROKEN_ID), prog = process.platform === 'win32' ? 'mwcli.exe' : 'mwcli';
  fs.mkdirSync(folder, { recursive: true });
  try { fs.linkSync(process.execPath, path.join(folder, prog)); } catch (e) { fs.copyFileSync(process.execPath, path.join(folder, prog)); }
  if (process.platform !== 'win32') fs.chmodSync(path.join(folder, prog), 0o755);
  const m = await MF.makeManifest(folder, { engineId: BROKEN_ID, engineVersion: '5.36', program: prog, platform: EM.hostPlatform(), build: BROKEN_BUILD, apiVersion: '1.0.0', resultCompatibleWith: [], run: false,
    source: { kind: 'endurance fault injection', note: 'a copy of the Node runtime named as the engine program: it does not answer --build-id' } });
  if (!m.ok) return m;
  fs.writeFileSync(path.join(folder, EM.MANIFEST_FILE), m.text);
  const t = await TE.makeTrust([{ manifest: path.join(folder, EM.MANIFEST_FILE), status: 'supported' }]); if (!t.ok) return t;
  fs.writeFileSync(path.join(brokenData, EM.USER_TRUST_FILE), t.text);
  fs.writeFileSync(path.join(brokenData, 'engine-selection.json'), JSON.stringify({ format: 'eightmax-engine-selection', version: 1, selected: BROKEN_ID, previous: null, history: [] }));
  return { ok: true };
}
function apiClient(port, token) {
  return function api(method, p, body) {
    return new Promise((resolve) => {
      const data = body === undefined ? null : Buffer.from(JSON.stringify(body));
      const headers = Object.assign({ Host: '127.0.0.1:' + port, 'X-EightMax-Analysis': token }, data ? { 'Content-Type': 'application/json', 'Content-Length': data.length } : {});
      const r = http.request({ host: '127.0.0.1', port, method, path: p, headers, setHost: false, agent: false }, (res) => {
        const ch = []; res.on('data', (c) => ch.push(c)); res.on('end', () => { let json = null; try { json = JSON.parse(Buffer.concat(ch).toString('utf8')); } catch (e) { /* not json */ } resolve({ status: res.statusCode, json }); });
      });
      r.setTimeout(120000, () => r.destroy(new Error('timeout')));
      r.on('error', (e) => resolve({ status: 0, error: msgOf(e), json: null }));
      if (data) r.write(data); r.end();
    });
  };
}

async function runMain(o) {
  const say = (m) => { if (!o.quiet) process.stdout.write(m + '\n'); };
  if (fs.existsSync(path.join(o.out, 'run.json'))) { process.stderr.write('refused: ' + o.out + ' already holds a run (run.json); choose a new folder\n'); return 2; }
  fs.mkdirSync(o.out, { recursive: true });
  const runId = new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14) + '-' + crypto.randomBytes(4).toString('hex');
  const swept = sweepStale(os.tmpdir());
  const tempRoot = path.join(os.tmpdir(), 'em-endurance-' + runId), L = { root: tempRoot, tmp: path.join(tempRoot, 'tmp'), data: path.join(tempRoot, 'data'), broken: path.join(tempRoot, 'broken-data'), ctl: path.join(tempRoot, 'ctl'), win: path.join(tempRoot, 'win'), switch: path.join(tempRoot, 'switch-data') };
  for (const d of [L.tmp, L.data, L.broken, L.ctl].concat(o.suite === 'm66' ? [L.switch] : [])) fs.mkdirSync(d, { recursive: true, mode: 0o700 });
  const F = { events: path.join(o.out, 'events.jsonl'), samples: path.join(o.out, 'samples.jsonl'), jobs: path.join(o.out, 'jobs.jsonl'), status: path.join(o.out, 'status.json'), log: path.join(o.out, 'host.log') };
  const event = (e, x) => fs.appendFileSync(F.events, JSON.stringify(Object.assign({ at: new Date().toISOString(), event: e }, x || {})) + '\n');
  const mark = runId;
  // the engine: Linux development override (--engine, else EIGHTMAX_M65_MWCLI, else EIGHTMAX_M64_MWCLI); Windows: the engine manager default
  const engPath = process.platform === 'win32' ? null : (o.engine || process.env.EIGHTMAX_M65_MWCLI || process.env.EIGHTMAX_M64_MWCLI || null);
  let engSha = null; if (engPath) { const h = await MB.sha256File(engPath); engSha = h.ok ? h.sha256 : null; }
  const hostEnv = Object.assign({}, process.env, { TMP: L.tmp, TEMP: L.tmp, TMPDIR: L.tmp, EIGHTMAX_WB_DATA: L.data, [MARK_ENV]: mark });
  delete hostEnv.EIGHTMAX_M65_MWCLI; delete hostEnv.EIGHTMAX_M65_MWCLI_SHA256;
  // the pin: --engine-sha256, else EIGHTMAX_M65_MWCLI_SHA256 only when the program IS EIGHTMAX_M65_MWCLI (the pin of one program never checks another:
  // --engine or EIGHTMAX_M64_MWCLI with a 5.36 pin in the environment was refused as engine-file-mismatch)
  const envPin = process.env.EIGHTMAX_M65_MWCLI_SHA256 && process.env.EIGHTMAX_M65_MWCLI && engPath && path.resolve(engPath) === path.resolve(process.env.EIGHTMAX_M65_MWCLI) ? process.env.EIGHTMAX_M65_MWCLI_SHA256 : null;
  if (engPath) { hostEnv.EIGHTMAX_M65_MWCLI = engPath; if (o.engineSha256 || envPin) hostEnv.EIGHTMAX_M65_MWCLI_SHA256 = o.engineSha256 || envPin; }
  const cfg = { root: APP, dataDir: L.data, brokenDataDir: L.broken, logFile: F.log, harnessPid: process.pid, tempRoot, keepTemp: o.keepTemp, threads: o.threads, memMiB: o.memMiB, trainChunk: DEFAULTS.trainChunk,
    cacheMaxBytes: DEFAULTS.cacheMaxBytes, cacheMaxEntries: DEFAULTS.cacheMaxEntries, storeMaxEntries: DEFAULTS.storeMaxEntries, storeMaxBytes: DEFAULTS.storeMaxBytes, switchDataDir: o.suite === 'm66' ? L.switch : null };
  writeAtomic(path.join(L.ctl, 'config.json'), JSON.stringify(cfg));
  const run = { format: FORMAT, version: VERSION, tool: TOOL, runId, startedAt: new Date().toISOString(), duration: o.durationText, durationMs: o.durationMs, intervalMs: o.intervalMs, platform: process.platform, arch: process.arch,
    node: process.version, cpus: os.cpus().length, ramGiB: r1(os.totalmem() / 2 ** 30), threads: o.threads, memMiB: o.memMiB, maxDeals: o.maxDeals, tempRoot, enginePath: engPath, engineSha256: engSha,
    cacheMaxEntries: cfg.cacheMaxEntries, cacheMaxBytes: cfg.cacheMaxBytes, storeMaxEntries: cfg.storeMaxEntries, storeMaxBytes: cfg.storeMaxBytes, cycle: o.cycle || CYCLE, rules: RULES, engine: null,
    suite: o.suite || 'm65', profile: o.profile || null, kindsOnly: o.kinds || null, enginePathB: null, engineSha256B: null, switchEngines: null };
  writeAtomic(path.join(o.out, 'run.json'), JSON.stringify(run, null, 1) + '\n');
  event('start', { runId, tempRoot });
  if (swept.length) event('stale-temp-removed', { folders: swept });
  const bk = await makeBrokenEngine(L.broken); if (!bk.ok) event('broken-engine-setup-failed', { code: bk.code, message: bk.message });
  // 0.37.0 Milestone 6.6 (package E): the engines of engine-switch (Linux: --engine and --engine-b as user engines of the switch data dir;
  // Windows: the package's engines, nothing to prepare)
  if (o.suite === 'm66' && process.platform !== 'win32') {
    const progs = [engPath, o.engineB].filter(Boolean);
    if (o.engineB) { const hb = await MB.sha256File(o.engineB); run.enginePathB = o.engineB; run.engineSha256B = hb.ok ? hb.sha256 : null; }
    if (progs.length) { const sw = await K66().makeSwitchEngines(L.switch, progs); if (!sw.ok) event('switch-engines-setup-failed', { code: sw.code, message: sw.message }); else run.switchEngines = sw.engines; }
    writeAtomic(path.join(o.out, 'run.json'), JSON.stringify(run, null, 1) + '\n');
  }
  const { lines, decisions } = discoverDecisions();
  say('endurance ' + runId + ': ' + o.durationText + ', suite ' + (o.suite || 'm65') + (o.kinds ? ' (kinds ' + o.kinds.join(',') + ')' : '') + ', ' + decisions.length + ' decisions, out ' + o.out);
  // the service process (through the bridge's runner; its tree is killed on abort)
  const hostAc = new AbortController(); let hostExit = null, ready = null;
  const hostDone = MB.runProcess({ program: process.execPath, args: [__filename, '--host', L.ctl], env: hostEnv, timeoutMs: o.durationMs + 3600000, signal: hostAc.signal, maxStdoutBytes: 1024 * 1024, ownProcessGroup: true }).then((r) => { hostExit = r; return r; });
  for (const until = Date.now() + 120000; Date.now() < until && !hostExit;) { ready = readJson(path.join(L.ctl, 'ready.json')); if (ready) break; await sleep(100); }
  const blocked = async (why) => { event('blocked', { why }); hostAc.abort(); await hostDone; if (!o.keepTemp) fs.rmSync(tempRoot, { recursive: true, force: true }); process.stderr.write('BLOCKED: ' + why + '\n'); return 3; };
  if (!ready) return blocked('the service process did not start' + (hostExit ? ' (' + hostExit.code + ': ' + String(hostExit.stderr || '').slice(0, 400) + ')' : ''));
  if (!ready.ok) return blocked('the service did not start: ' + ready.code + ' ' + ready.message);
  if (!ready.engine) return blocked('no usable engine: ' + ready.engineCode + ' ' + ready.engineMessage);
  run.engine = { engineId: ready.engine.engineId, label: ready.engine.label, version: ready.engine.engineVersion, build: ready.engine.build, identityVerified: ready.engine.identityVerified, programSha256: ready.engine.programSha256 };
  run.servicePid = ready.pid; run.port = ready.port;
  writeAtomic(path.join(o.out, 'run.json'), JSON.stringify(run, null, 1) + '\n');
  if (ready.engine.identityVerified !== true) return blocked('the engine ' + ready.engine.engineId + ' has no verified identity (pin it with --engine-sha256 or EIGHTMAX_M65_MWCLI_SHA256)');
  const api = apiClient(ready.port, ready.token), hostPid = ready.pid;
  const win = process.platform === 'win32' ? createWinSampler(L.win, tempRoot, o.durationMs + 3600000) : null;
  const smi = findNvidiaSmi();
  let cmdSeq = 0;
  async function host(op, args, timeoutMs) {
    const id = ++cmdSeq; writeAtomic(path.join(L.ctl, 'cmd-' + id + '.json'), JSON.stringify(Object.assign({ id, op }, args || {})));
    const f = path.join(L.ctl, 'res-' + id + '.json');
    for (const until = Date.now() + (timeoutMs || DEFAULTS.jobTimeoutMs); Date.now() < until && !hostExit;) { const r = readJson(f); if (r) { fs.rmSync(f, { force: true }); return r; } await sleep(100); }
    const last = readJson(f); if (last) { fs.rmSync(f, { force: true }); return last; }   // written just before the service ended (the 'stop' answer)
    return { ok: false, outcome: hostExit ? 'service-process-ended' : 'control-timeout' };
  }
  // ---------------------------------------------------------------- sampling
  const T0 = mono(), t = () => Math.round(mono() - T0);
  const seenTree = new Map();   // Windows: pid -> creation ms of every process ever seen below the service
  let curJob = null, sampleSeq = 0, chain = Promise.resolve();
  async function snapshot() {
    if (process.platform === 'linux') {
      const table = procTable(), alive = table.has(hostPid) && table.get(hostPid).state !== 'Z';
      const tree = alive ? treeOf(table, hostPid).filter((p) => table.get(p) && table.get(p).state !== 'Z') : [];
      const marked = markedLinux(table, mark, tempRoot);
      const hd = alive ? procDetail(hostPid) : null, children = alive ? [...table.values()].filter((p) => p.ppid === hostPid && p.state !== 'Z').length : 0;
      return { ok: true, alive, host: hd ? { pid: hostPid, rssMB: hd.rssMB, privateMB: hd.privateMB, fds: hd.fds, threads: hd.threads, children } : null,
        engines: tree.map(procDetail).filter(Boolean).map((d) => Object.assign(d, { ppid: table.get(d.pid) ? table.get(d.pid).ppid : null })),
        foreign: [...marked].filter((p) => p !== hostPid && !tree.includes(p) && table.get(p) && table.get(p).state !== 'Z').map((p) => ({ pid: p, name: table.get(p).comm, ppid: table.get(p).ppid })), tree };
    }
    if (win) {
      const s = await win.sample(); if (!s.ok) return { ok: false, message: s.message };
      const w = winTree(s.procs, hostPid, seenTree, Date.parse(run.startedAt), process.pid, Date.now()), hp = w.host, alive = !!hp, tree = w.tree;
      const foreign = w.foreign;
      return { ok: true, alive, host: hp ? { pid: hostPid, wsMB: hp.wsMB, privateMB: hp.privateMB, handles: hp.handles, threads: hp.threads, children: s.procs.filter((p) => p.ppid === hostPid && !w.consoleHosts.includes(p)).length } : null,
        engines: tree.map((p) => ({ pid: p.pid, name: p.name, wsMB: p.wsMB, privateMB: p.privateMB, handles: p.handles, threads: p.threads, ppid: p.ppid })), foreign: foreign.map((p) => ({ pid: p.pid, name: p.name, ppid: p.ppid })), tree: tree.map((p) => p.pid),
        consoleHosts: w.consoleHosts.map((p) => ({ pid: p.pid, ppid: p.ppid, wsMB: p.wsMB, handles: p.handles })) };
    }
    const m = process.memoryUsage(); return { ok: true, alive: !hostExit, host: null, engines: [], foreign: [], tree: [], note: 'no process sampler on ' + process.platform + ' (only Linux and Windows): recorded as missing', harness: r1(MiB(m.rss)) };
  }
  function takeSample(kind, extra) {
    const run1 = async () => {
      const at = t(), snap = await snapshot(), job = curJob;
      const s = Object.assign({ type: 'sample', kind, seq: ++sampleSeq, t: at, at: new Date().toISOString(), job: job ? job.seq : null, jobKind: job ? job.kind : null, idle: !job,
        host: snap.host || null, engines: snap.engines || [], temp: tempScan(L), gpu: smi ? await sampleGpu(smi) : null, load: process.platform === 'linux' ? os.loadavg().map(r1) : null,
        harness: { rssMB: r1(MiB(process.memoryUsage().rss)) }, samplerProblem: snap.ok ? null : snap.message }, snap.consoleHosts ? { consoleHosts: snap.consoleHosts } : {}, extra || {});
      if (kind === 'post-job' || kind === 'end') s.orphans = { orphans: snap.foreign || [], lingering: s.idle && snap.alive ? (snap.engines || []).map((e) => ({ pid: e.pid, name: e.name })) : [] };
      fs.appendFileSync(F.samples, JSON.stringify(s) + '\n');
      return { s, snap };
    };
    const p = chain.then(run1, run1); chain = p.catch(() => {}); return p;
  }
  let stopSampling = false;
  let firstPeriodicT = null;
  const periodic = (async () => {
    let next = 0;
    while (!stopSampling) {
      const s = await takeSample('periodic'); if (firstPeriodicT === null) firstPeriodicT = s.s.t;
      writeAtomic(F.status, JSON.stringify({ runId, t: s.s.t, elapsedMin: r1(s.s.t / 60000), durationMs: o.durationMs, jobs: jobSeq, unexpected: unexpected, host: s.s.host, at: s.s.at }) + '\n');
      next += o.intervalMs; const wait = next - t();
      if (wait > 0) { for (let w = 0; w < wait && !stopSampling; w += 200) await sleep(Math.min(200, wait - w)); } else next = t();
    }
  })();
  /** After a job: poll until no process of the run is outside the service and no child is left (RULES.orphans.settleMs), then record. */
  async function postJob(job) {
    const t1 = mono();
    for (;;) {
      const snap = await snapshot(), temp = tempScan(L);
      const clean = snap.ok && snap.alive && !(snap.foreign || []).length && !(snap.engines || []).length && !temp.leftovers.length;
      if (clean || mono() - t1 > RULES.orphans.settleMs) break;
      await sleep(250);
    }
    curJob = null;
    return takeSample('post-job', { job: job.seq, jobKind: job.kind, settleMs: Math.round(mono() - t1) });
  }
  // ---------------------------------------------------------------- jobs
  let jobSeq = 0, unexpected = 0, lastRef = null, ladder = 0, handIdx = 0, stopRequested = false;
  const onSig = () => { if (stopRequested) { hostAc.abort(); } stopRequested = true; event('stop-requested'); };
  process.on('SIGINT', onSig); process.on('SIGTERM', onSig);
  const lim = (deals, mem) => ({ deals, threads: o.threads, memMiB: mem || o.memMiB, evSamples: DEFAULTS.evSamples, timeoutMs: DEFAULTS.jobTimeoutMs });
  async function analyzeJob(job, rq, cancelAfterMs) {
    const t1 = mono(), post = await api('POST', '/api/analysis/analyze', rq);
    if (post.status !== 202) return { outcome: 'http-' + post.status + (post.json && post.json.code ? ':' + post.json.code : ''), ms: mono() - t1 };
    const id = post.json.jobId; let cancelled = false, j = null;
    for (const until = Date.now() + DEFAULTS.jobTimeoutMs + 60000; Date.now() < until;) {
      const g = await api('GET', '/api/analysis/jobs/' + id); j = g.json;
      if (!j || g.status !== 200) return { outcome: 'http-' + g.status, ms: mono() - t1 };
      if (j.state !== 'running') break;
      if (cancelAfterMs !== undefined && !cancelled && j.stage === 'train' && (await engineRunning())) { await sleep(cancelAfterMs); const c = await api('POST', '/api/analysis/jobs/' + id + '/cancel', {}); cancelled = c.status === 202; }
      await sleep(200);
    }
    const ms = mono() - t1, res = j && j.result;
    if (!res) return { outcome: 'no-result:' + (j ? j.state : '?'), ms };
    const codes = (res.errors || []).map((e) => e.code), warns = ((res.coverage && res.coverage.warnings) || res.warnings || []).map((w) => w.code), tm = res.timing || {};
    const engineMs = ['trainMs', 'nodeMs', 'evMs'].reduce((s, k) => s + (Number.isFinite(tm[k]) ? tm[k] : 0), 0);
    return { outcome: j.state + ':' + res.source.kind + (codes.length ? ':' + codes[0] : ''), state: j.state, native: res.source.kind === 'native-calculation', codes, cacheHit: warns.includes('cache-hit'), ms, engineMs, workbenchMs: Number.isFinite(tm.totalMs) ? tm.totalMs - engineMs : null,
      trainMs: tm.trainMs === undefined ? null : tm.trainMs, peakRssMiB: res.resources ? res.resources.peakRssMiB : null, stateBytes: res.resources ? res.resources.stateBytes : null, deals: rq.request.limits.deals, cancelSent: cancelled };
  }
  async function engineRunning() { const s = await snapshot(); return s.ok && (s.engines || []).length > 0; }
  const rqOf = (d, deals, seed, mem) => ({ record: lines[d.record], actionIndex: d.k, request: { source: 'native', menus: 'light', seed, limits: lim(deals, mem) } });
  const okCalc = (r) => r.state === 'done' && (r.native || LEGIT_REFUSALS.includes(r.codes[0]));
  // 0.37.0 Milestone 6.6 (package E): the 6.6 kinds (tools/endurance-kinds-0370m66.cjs), their records and the state kept across jobs
  const HK = o.suite === 'm66' ? K66().harnessKinds() : {}, recs66 = o.suite === 'm66' ? K66().recordsOf(APP) : null, state66 = {};
  const R66 = o.suite === 'm66' ? require('../src/solver-analysis-result.js') : null;
  async function runJob(kind, cycle) {
    const job = { seq: ++jobSeq, kind, cycle }; curJob = job; const startT = t(), t1 = mono(); let r, expected, ok;
    if (kind === 'calc-ref') { const rq = rqOf(REF, DEFAULTS.refDeals, 1000 + cycle); r = await analyzeJob(job, rq); lastRef = { rq, r }; expected = 'done (native-calculation or ' + LEGIT_REFUSALS.join('/') + ')'; ok = okCalc(r); }
    else if (kind === 'calc-cached') {
      if (!lastRef || !Number.isFinite(lastRef.r.trainMs)) { r = { outcome: 'skipped-no-trained-reference', ms: 0, skipped: true }; expected = 'done with a cache hit (skipped: the reference did not train; a skipped job is never counted as passed)'; ok = null; }
      else { r = await analyzeJob(job, lastRef.rq); expected = 'done with a cache hit'; ok = r.state === 'done' && r.cacheHit === true && r.trainMs === null; }
    } else if (kind === 'calc-hand') { const d = decisions[handIdx++ % decisions.length]; r = await analyzeJob(job, rqOf(d, DEFAULTS.handDeals, 7)); r.decision = d; expected = 'done (native-calculation or ' + LEGIT_REFUSALS.join('/') + ')'; ok = okCalc(r); }
    else if (kind === 'calc-budget') { const deals = Math.min(LADDER_DEALS[ladder++ % LADDER_DEALS.length], o.maxDeals); r = await analyzeJob(job, rqOf(LADDER, deals, 11)); expected = 'done (native-calculation or ' + LEGIT_REFUSALS.join('/') + ')'; ok = okCalc(r); }
    else if (kind === 'calc-cancel') { r = await analyzeJob(job, rqOf(REF, DEFAULTS.cancelDeals, 5000 + cycle), 1000 + (cycle % 5) * 300); expected = 'cancelled:none:analysis-cancelled'; ok = r.outcome === expected; }
    else if (kind === 'calc-memory') { r = await analyzeJob(job, rqOf(REF, DEFAULTS.pressureDeals, 9000 + cycle, DEFAULTS.pressureMemMiB)); expected = 'done:none:solver-training-incomplete (or a completed result: an engine with reserved tables)'; ok = r.outcome === 'done:none:solver-training-incomplete' || (r.state === 'done' && r.native); }
    else if (kind === 'engine-restart') {
      const a = await api('POST', '/api/analysis/identity', {}), b = await api('GET', '/api/analysis/engines'), c = await api('GET', '/api/analysis/status');
      let sel = 'not-tried';
      // select another usable engine and roll back (only when the engine in effect is a selectable one: never with the development override)
      const cur = b.json && b.json.current ? b.json.current : null, usable = b.json && Array.isArray(b.json.usable) ? b.json.usable.filter((id) => id !== 'dev-override' && cur && id !== cur.engineId) : [];
      if (usable.length && cur && cur.label !== 'dev-override') { const s1 = await api('POST', '/api/analysis/engines/select', { engineId: usable[0] }), s2 = await api('POST', '/api/analysis/engines/rollback', {}); sel = s1.status + '/' + s2.status; }
      r = { outcome: 'identity:' + a.status + (a.json && a.json.ok ? ':ok' : ':refused') + ',engines:' + b.status + ',status:' + c.status + ',select:' + sel, ms: mono() - t1 };
      expected = 'identity:200:ok,engines:200,status:200'; ok = r.outcome.startsWith(expected) && (sel === 'not-tried' || sel === '200/200');
    } else if (kind === 'engine-broken') { const d = decisions[handIdx % decisions.length]; r = await host('engine-broken', d); expected = 'verify:engine-not-runnable,analysis:none:engine-selected-rejected'; ok = r.outcome === expected; }
    else if (kind === 'train-interrupt') { r = await host('train-interrupt', { seed: 2000 + cycle }); expected = 'paused>completed>stored'; ok = r.outcome === expected; }
    else if (kind === 'train-corrupt') { r = await host('train-corrupt', { seed: 3000 + cycle }); expected = 'checkpoint:run-checkpoint-corrupt,discard:removed,entry:cache-corrupt (or entry:no-entry)'; ok = /^checkpoint:run-checkpoint-corrupt,discard:removed,entry:(cache-corrupt|no-entry)$/.test(r.outcome); }
    else if (kind === 'train-cancel') { r = await host('train-cancel', { seed: 4000 + cycle }); expected = 'cancelled'; ok = r.outcome === expected; }
    else if (HK[kind]) {   // 0.37.0 Milestone 6.6 (package E)
      const x = await HK[kind]({ api, host: (op, args) => host(op, args, DEFAULTS.jobTimeoutMs), engineRunning, recs: recs66, threads: o.threads, memMiB: o.memMiB, timeoutMs: DEFAULTS.jobTimeoutMs, cycle, state: state66, R: R66 });
      r = x.r; expected = x.expected; ok = x.ok;
    }
    const ping = await api('GET', '/api/analysis/ping');
    const ps = await postJob(job);
    // the judged fields come LAST: a host reply carries its own ok (true when the host answered), which must never stand for the judgement
    // (Windows CI endurance round 1: 'failed>failed' was recorded ok:true against the expected 'paused>completed>stored')
    const rec = jobRecord({ type: 'job', seq: job.seq, kind, cycle, startT, endT: t() }, r, { expected, ok, pingStatus: ping.status, settleMs: ps.s.settleMs, ms: r1(r.ms !== undefined ? r.ms : mono() - t1) });
    if (rec.ok === null && ping.status !== 200) rec.ok = false;
    if (rec.ok === false) { unexpected++; rec.problem = ok === false ? 'outcome ' + r.outcome + ' (expected ' + expected + ')' : 'the service did not answer ping'; }
    fs.appendFileSync(F.jobs, JSON.stringify(rec) + '\n');
    if (!o.quiet && (rec.ok !== true || job.seq % 13 === 1)) say('[' + r1(t() / 60000) + ' min] job ' + job.seq + ' ' + kind + ' ' + rec.outcome + ' ' + Math.round(rec.ms) + ' ms' + (rec.ok === true ? '' : rec.ok === null ? '  SKIPPED (not counted as passed)' : '  UNEXPECTED: ' + rec.problem));
    return rec;
  }
  let cycle = 0;
  try {
    while (!stopRequested && t() < o.durationMs && !hostExit) {
      for (const kind of (o.cycle || CYCLE)) { if (stopRequested || t() >= o.durationMs || hostExit) break; await runJob(kind, cycle); }
      cycle++;
    }
  } catch (e) { event('harness-error', { message: msgOf(e), stack: String(e && e.stack || '').slice(0, 2000) }); }
  // the sampled span (first periodic sample -> final sample) must cover the whole duration, so a 10-minute run is judged: wait, idle,
  // until it does (periodic samples continue meanwhile); not after a stop request or when the service ended
  if (!stopRequested && !hostExit) { const endAt = (firstPeriodicT || 0) + o.durationMs + 1000; while (t() < endAt && !stopRequested && !hostExit) await sleep(Math.min(200, Math.max(1, endAt - t()))); }
  // ---------------------------------------------------------------- end
  stopSampling = true; await periodic; await takeSample('final');
  const st = await host('stop', {}, 120000);
  const hx = await Promise.race([hostDone, sleep(60000).then(() => null)]);
  if (!hx) { event('service-process-killed', { why: 'it did not end within 60 s of the stop' }); hostAc.abort(); await hostDone; }
  // the end check: nothing of the run is left (processes after RULES.orphans.settleMs; temp folders)
  let endSnap = null; for (const t1 = mono(); ;) { endSnap = await snapshot(); if ((endSnap.ok && !(endSnap.foreign || []).length && !endSnap.alive) || mono() - t1 > RULES.orphans.settleMs) break; await sleep(250); }
  const endTemp = tempScan(L);
  fs.appendFileSync(F.samples, JSON.stringify({ type: 'sample', kind: 'end', seq: ++sampleSeq, t: t(), at: new Date().toISOString(), job: null, idle: true, host: null, engines: [], serviceStop: st.outcome, serviceExit: hostExit ? { code: hostExit.code, exitCode: hostExit.exitCode, signal: hostExit.signal } : null,
    serviceAliveAfterStop: !!endSnap.alive, orphans: { orphans: endSnap.foreign || [], lingering: endSnap.alive ? [{ pid: hostPid, name: 'service process still running' }] : [] }, temp: endTemp }) + '\n');
  // never leave a process behind: whatever the end check found is killed (and reported above)
  for (const p of endSnap.foreign || []) { try { process.kill(p.pid, 'SIGKILL'); } catch (e) { /* gone */ } }
  if (win) await win.stop();
  process.removeListener('SIGINT', onSig); process.removeListener('SIGTERM', onSig);
  event('end', { jobs: jobSeq, cycles: cycle, unexpected, stopRequested });
  const j = judgeDir(o.out);
  if (!o.keepTemp) { try { fs.rmSync(tempRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (e) { event('temp-root-not-removed', { message: msgOf(e) }); } }
  say('verdict ' + j.verdict + ' (' + j.runMinutes + ' min, ' + jobSeq + ' jobs, ' + unexpected + ' unexpected)' + (j.failing.length ? '\n  ' + j.failing.join('\n  ') : '') + '\nfiles: ' + o.out);
  return exitOf(j);
}

async function main(argv) {
  const a = parseArgs(argv);
  if (!a.ok) { process.stderr.write(a.message + '\n' + USAGE + '\n'); return 2; }
  if (a.mode === 'host') return hostMain(a.ctl);
  if (a.mode === 'judge') { if (!fs.existsSync(path.join(a.dir, 'run.json'))) { process.stderr.write('no run.json in ' + a.dir + '\n'); return 2; } const j = judgeDir(a.dir); process.stdout.write('verdict ' + j.verdict + (j.interrupted ? ' (interrupted run)' : '') + '\n'); return exitOf(j); }
  return runMain(a);
}

/** One job record of jobs.jsonl: the job's identity, then the reply r of the job (outcome and details), then the JUDGED fields, last, so a
 * reply can never stand for the judgement (a host reply carries its own ok: true when the host answered; it is kept as hostOk). ok: true
 * only when the outcome was the expected one AND the service answered ping afterwards; null (skipped) stays null. */
function jobRecord(base, r, j) {
  const { ok: hostOk, ...rest } = r || {};
  return Object.assign({}, base, rest, { hostOk: hostOk === undefined ? null : hostOk, expected: j.expected,
    ok: j.ok === null ? null : !!j.ok && j.pingStatus === 200, pingAfter: j.pingStatus === 200, settleMs: j.settleMs, ms: j.ms });
}
module.exports = Object.freeze({ TOOL, FORMAT, RULES, DEFAULTS, CYCLE, LEGIT_REFUSALS, PS_SAMPLER, parseDuration, parseArgs, procTable, treeOf, procDetail, parseWinSample, winTree, sweepStale, parseNvidia, tempScan, countGrowth, driftOf, judge, judgeDir, summaryMd, exitOf, jobRecord, storeIndexDiag, putDiag, removalDiag });

if (require.main === module) main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (e) => { process.stderr.write('endurance error: ' + (e && e.stack || e) + '\n'); process.exitCode = 1; });
