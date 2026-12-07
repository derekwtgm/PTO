'use strict';
/* EightMax Test Workbench 0.36.2 Milestone 4.0: RESOURCE SAMPLER for performance runs - CPU and memory of the processes that take part
 * (desktop host, input driver, test tables, Node) and of the whole machine, plus GPU engine utilisation where Windows exposes it.
 *
 *   const S = require('./resource-sampler-040.cjs').start({ intervalMs: 5000 }); ... const summary = await S.stop();
 *
 * Windows: ONE long-running Windows PowerShell 5.1 process prints a JSON line per interval (Get-Process for the EightMax processes and
 * node, Win32_PerfFormattedData_PerfOS_Processor for the machine, the "GPU Engine" performance counters when they exist). Other
 * platforms: Node's own process only. Measurement only - nothing here changes how the Workbench runs. A sample that cannot be taken is
 * recorded as missing (null), never estimated.
 */
const cp = require('child_process'), os = require('os'), v8 = require('v8'), PH = require('perf_hooks'), fs = require('fs'), path = require('path');
let SPILL_SEQ = 0;
const mono = () => performance.now();
const PS = [
  "$ErrorActionPreference='SilentlyContinue'; $n=[Environment]::ProcessorCount; $seen=@{}; $sw=[Diagnostics.Stopwatch]::StartNew(); $k=0; $skipped=0; $epoch=New-Object DateTime(1970,1,1,0,0,0,[DateTimeKind]::Utc)",
  "while ($true) {",
  // 0.37.0 M6.3: the time of the PROCESS sample (t, and lagMs: how long before the line was written it was taken). Before, t was taken
  // after the machine counters (the GPU counter alone waits about a second), so per-process CPU % used the wrong interval and every sample
  // was placed up to a second or two late on the run's time axis.
  "  $t1=$sw.ElapsedMilliseconds; $ts=[DateTime]::UtcNow.ToString('o')",
  // 0.37.0 M6.1: every node process is labelled once with its parent process id and the NAME of the script it runs (the file name only -
  // never the path or the rest of the command line), so each sampled process can be given its role
    // 0.37.0 M6.3: and its START time (startMs, ms since 1970 UTC): Windows reuses process ids, and a table window reopened late in a run
  // got the id of one closed in its first minutes - one series then joined two processes (Milestone 6.2 run 47796892409, t6-1x10-b)
  "  $p=@(Get-Process -Name EightMaxWorkbench,EightMaxInput,EightMaxTestTable,EightMaxWgc,node | ForEach-Object { $st=$null; try { $st=[int64](($_.StartTime.ToUniversalTime() - $epoch).TotalMilliseconds) } catch { $st=$null }; $key=('' + $_.Id + ':' + $st); $h=[ordered]@{ name=$_.ProcessName; id=$_.Id; startMs=$st; cpuS=[math]::Round([double]$_.TotalProcessorTime.TotalSeconds,3); ws=[int64]$_.WorkingSet64; priv=[int64]$_.PrivateMemorySize64 }; if (-not $seen.ContainsKey($key)) { $w=Get-CimInstance Win32_Process -Filter ('ProcessId=' + $_.Id); $m=[regex]::Match(('' + $w.CommandLine), '([A-Za-z0-9_.-]+[.]c?js)'); $seen[$key]=@{ ppid=[int]$w.ParentProcessId; script=$(if ($m.Success) { $m.Groups[1].Value } else { '' }) } }; $h.ppid=$seen[$key].ppid; $h.script=$seen[$key].script; $h })",
  "  $c=(Get-CimInstance Win32_PerfFormattedData_PerfOS_Processor -Filter \"Name='_Total'\").PercentProcessorTime",
  "  $m=Get-CimInstance Win32_OperatingSystem; $g=$null",
  "  try { $s=(Get-Counter '\\GPU Engine(*engtype_3D)\\Utilization Percentage' -ErrorAction Stop).CounterSamples; if ($s) { $g=[math]::Round(($s | Measure-Object -Property CookedValue -Sum).Sum,2) } } catch { $g=$null }",
  "  $o=[ordered]@{ t=$ts; cpuPct=$c; freeMB=[int64]($m.FreePhysicalMemory/1024); totalMB=[int64]($m.TotalVisibleMemorySize/1024); gpu3dPct=$g; cores=$n; procs=$p; tick=$k; skipped=$skipped; lagMs=($sw.ElapsedMilliseconds - $t1) }",
  // 0.37.0 M6.3: a FIXED cadence. Before, the loop slept INTERVAL after its own work, so a sample came every INTERVAL + 1-2 s (about 100
  // samples in a 10-minute run instead of 120) and the cadence drifted with the machine's load. Now sample k is taken at k x INTERVAL on
  // the sampler's stopwatch; a sample that would be late is skipped and counted (skipped), never taken twice.
  "  [Console]::Out.WriteLine(($o | ConvertTo-Json -Compress -Depth 4)); [Console]::Out.Flush()",
  "  $k++; $now=$sw.ElapsedMilliseconds; $next=$k*INTERVAL; if ($next -le $now) { $kk=[math]::Floor($now/INTERVAL)+1; $skipped+=($kk-$k); $k=$kk; $next=$k*INTERVAL }; Start-Sleep -Milliseconds ([int]($next-$now))",
  "}"].join('\n');

/**
 * 0.37.0 M6.2: the V8 heap configuration of this process, recorded with its samples (measurement context only; nothing is judged on it):
 * the heap-size flags it was started with and the size of its young generation when sampling began. The Milestone 6.2 runners start the
 * gameplay harness with its young generation pinned at V8's default maximum (m62-0370-tests.cjs HARNESS_NODE_FLAGS), so a quiet fault
 * period no longer shrinks it and the judged second half no longer sees it grow back.
 */
function runtimeInfo() {
  const flags = process.execArgv.filter((x) => /^--(min-semi-space-size|max-semi-space-size|max-old-space-size)=/.test(x)); let ns = null;
  try { const s = v8.getHeapSpaceStatistics().find((x) => x.space_name === 'new_space'); ns = s ? +(s.space_size / 2 ** 20).toFixed(1) : null; } catch (e) { /* not available */ }
  return { node: process.version, v8Flags: flags, youngGenerationPinned: flags.some((f) => f.startsWith('--min-semi-space-size=')), newSpaceMBAtStart: ns };
}
function start(o = {}) {
  const runtime = runtimeInfo();
  // 0.37.0 M6.2 (round 7): with o.spillDir each system sample is appended to a file there (one JSON line, exactly the object kept before)
  // instead of being kept in this process for the whole run; summary() and raw() read them back, so the raw samples and every number
  // derived from them are unchanged. A sample that cannot be written stays in memory (never lost); discardSpill() removes the file once the
  // caller has saved the raw samples.
  let spill = null; if (o.spillDir) { try { fs.mkdirSync(o.spillDir, { recursive: true }); spill = { file: path.join(o.spillDir, 'resource-samples-' + process.pid + '-' + (++SPILL_SEQ) + '.jsonl'), lines: 0, failed: false }; fs.writeFileSync(spill.file, ''); } catch (e) { spill = null; } }
  const intervalMs = Math.max(1000, o.intervalMs || 5000), samples = [], node = [], startedAt = new Date().toISOString(); let t0 = mono(), child = null, buf = '', stopped = false, lastCpu = process.cpuUsage(), lastT = mono();
  // 0.37.0 M6.2: the harness's own samples also say WHERE its memory is (measurement only; the judgement below still uses rssMB and heapMB
  // exactly as before): the V8 heap committed (heapTotalMB) and its spaces, memory outside the heap (externalMB, of it arrayBuffersMB: decoded
  // frames, PNG and base64 buffers), the garbage collections since the start (count and pause time by kind) and, when the caller names them,
  // the sizes of the stores it keeps (o.retained() -> { name: count }).
  const gc = { minor: 0, major: 0, incremental: 0, weakcb: 0, ms: 0 }, MB = (x) => +(x / 2 ** 20).toFixed(1); let gcObs = null;
  // 0.37.0 M6.2: the memory just after each MAJOR collection (the garbage of the frames decoded since the previous one is gone): its trend
  // is the trend of what the harness really keeps, without the collection sawtooth the interval samples see. Diagnostic only (gcFloor in
  // raw(), floor in growthReport); bounded: past FLOOR_MAX records every other one is dropped and only every 2nd, 4th ... is kept after.
  const floor = [], FLOOR_MAX = 4000; let floorStride = 1, floorSeen = 0;
  const floorAdd = () => { if (stopped || ++floorSeen % floorStride) return; const m = process.memoryUsage(); floor.push({ t: Math.floor(mono() - t0), rssMB: MB(m.rss), heapMB: MB(m.heapUsed), heapTotalMB: MB(m.heapTotal), externalMB: MB(m.external), arrayBuffersMB: MB(m.arrayBuffers || 0) });
    if (floor.length >= FLOOR_MAX) { const kept = floor.filter((x, i) => i % 2 === 0); floor.length = 0; for (const x of kept) floor.push(x); floorStride *= 2; } };
  try { const K = PH.constants; gcObs = new PH.PerformanceObserver((list) => { let major = false; for (const e of list.getEntries()) { const k = e.detail && e.detail.kind !== undefined ? e.detail.kind : e.kind; gc[k === K.NODE_PERFORMANCE_GC_MAJOR ? 'major' : k === K.NODE_PERFORMANCE_GC_MINOR ? 'minor' : k === K.NODE_PERFORMANCE_GC_INCREMENTAL ? 'incremental' : 'weakcb']++; gc.ms += e.duration; if (k === K.NODE_PERFORMANCE_GC_MAJOR) major = true; } if (major) floorAdd(); }); gcObs.observe({ entryTypes: ['gc'] }); } catch (e) { gcObs = null; }
  const detail = (mem) => { const d = { heapTotalMB: MB(mem.heapTotal), externalMB: MB(mem.external), arrayBuffersMB: MB(mem.arrayBuffers || 0) };
    try { const sp = {}; for (const x of v8.getHeapSpaceStatistics()) sp[x.space_name] = x; d.spacesMB = { old: MB((sp.old_space || {}).space_used_size || 0), large: MB((sp.large_object_space || {}).space_used_size || 0), young: MB((sp.new_space || {}).space_used_size || 0), code: MB((sp.code_space || {}).space_used_size || 0) }; } catch (e) { /* not available */ }
    // 0.37.0 M6.2 (round 7, diagnostic only): what V8 has COMMITTED per space (space_size) beside what it uses, and V8's own malloc'd memory
    // and the physical size of its heap - where the harness's committed growth is when its live data does not grow
    try { const sp = {}; for (const x of v8.getHeapSpaceStatistics()) sp[x.space_name] = x; const c = (k) => MB((sp[k] || {}).space_size || 0); d.committedMB = { old: c('old_space'), large: c('large_object_space'), young: c('new_space'), newLarge: c('new_large_object_space'), code: c('code_space'), other: MB(Object.values(sp).reduce((a, x) => a + (/^(old_space|large_object_space|new_space|new_large_object_space|code_space)$/.test(x.space_name) ? 0 : x.space_size), 0)) };
      const h = v8.getHeapStatistics(); d.v8 = { physicalMB: MB(h.total_physical_size), mallocedMB: MB(h.malloced_memory), peakMallocedMB: MB(h.peak_malloced_memory), externalMB: MB(h.external_memory || 0), contexts: h.number_of_native_contexts }; } catch (e) { /* not available */ }
    d.gc = { minor: gc.minor, major: gc.major, incremental: gc.incremental, ms: +gc.ms.toFixed(1) };
    if (typeof o.retained === 'function') { try { d.retained = o.retained(); } catch (e) { d.retained = { error: String(e && e.message || e).slice(0, 80) }; } }
    return d; };
  const keep = (s) => {
    if (spill && !spill.failed && !samples.length) { try { fs.appendFileSync(spill.file, JSON.stringify(s) + '\n'); spill.lines++; return; } catch (e) { spill.failed = true; } }
    samples.push(s); if (samples.length > 20000) samples.shift(); };
  // every system sample in order: the spilled ones (read back) then those kept in memory, at most the newest 20,000 as before
  const allSamples = () => { if (!spill) return samples; let a = []; try { a = fs.readFileSync(spill.file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch (e) { a = []; } a = a.concat(samples); return a.length > 20000 ? a.slice(a.length - 20000) : a; };
  const nodeTick = () => { const now = mono(), c = process.cpuUsage(), mem = process.memoryUsage(); if (!node.length) t0 = now;   /* the first sample defines t = 0 */ node.push({ t: Math.floor(now - t0), cpuPct: +(((c.user - lastCpu.user + c.system - lastCpu.system) / 1000) / Math.max(1, now - lastT) * 100).toFixed(2), rssMB: +(mem.rss / 2 ** 20).toFixed(1), heapMB: +(mem.heapUsed / 2 ** 20).toFixed(1), ...detail(mem) }); lastCpu = c; lastT = now; if (node.length > 20000) node.shift(); };
  nodeTick();   // 0.37.0 M6.1: the harness's own first sample at t = 0 (it began at the first interval: a 10-minute run spanned 9.9 minutes and was not judged)
  const timer = setInterval(nodeTick, intervalMs); if (timer.unref) timer.unref();
  if (process.platform === 'win32' && o.system !== false) {
    try {
      child = cp.spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', PS.split('INTERVAL').join(String(intervalMs))], { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
      child.stdout.setEncoding('utf8'); child.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!l) continue; try { const s = JSON.parse(l); const lag = Number(s.lagMs); s.rel = +(mono() - t0 - (Number.isFinite(lag) && lag > 0 && lag < intervalMs * 4 ? lag : 0)).toFixed(0); keep(s); } catch (e) { /* partial line */ } } });
      child.on('error', () => { child = null; });
    } catch (e) { child = null; }
  }
  async function stop() {
    if (stopped) return summary(); stopped = true; clearInterval(timer); nodeTick(); if (gcObs) { try { gcObs.disconnect(); } catch (e) { /* gone */ } }
    // the guard timer is cleared as soon as the sampler process has exited (a pending timer would outlive the run: cleanup checks count it)
    if (child) { try { child.kill(); } catch (e) { /* gone */ } await new Promise((r) => { if (!child || child.exitCode !== null) return r(); const tm = setTimeout(r, 3000); if (tm.unref) tm.unref(); child.once('exit', () => { clearTimeout(tm); r(); }); }); }
    return summary();
  }
  function summary() {
    const samples = allSamples();
    const st = (a) => { const v = a.filter(Number.isFinite).sort((x, y) => x - y); if (!v.length) return null; const q = (p) => v[Math.min(v.length - 1, Math.max(0, Math.ceil(p / 100 * v.length) - 1))]; return { n: v.length, mean: +(v.reduce((x, y) => x + y, 0) / v.length).toFixed(2), p50: +q(50).toFixed(2), p95: +q(95).toFixed(2), max: +v[v.length - 1].toFixed(2) }; };
    // per process name: CPU % of ONE core between consecutive samples (sum over processes of that name) and the working set
    const byName = {}; for (let i = 1; i < samples.length; i++) {
      const a = samples[i - 1], b = samples[i], dt = (Date.parse(b.t) - Date.parse(a.t)) / 1000; if (!(dt > 0)) continue; const prev = new Map((a.procs || []).map((p) => [p.id, p]));
      const agg = {}; for (const p of b.procs || []) { const q = prev.get(p.id), x = agg[p.name] || (agg[p.name] = { cpu: 0, ws: 0, count: 0 }); if (q) x.cpu += Math.max(0, p.cpuS - q.cpuS) / dt * 100; x.ws += p.ws; x.count++; }
      for (const [k, x] of Object.entries(agg)) { const r = byName[k] || (byName[k] = { cpuPctOfOneCore: [], workingSetMB: [], processes: [] }); r.cpuPctOfOneCore.push(x.cpu); r.workingSetMB.push(x.ws / 2 ** 20); r.processes.push(x.count); }
    }
    const procs = {}; for (const [k, r] of Object.entries(byName)) procs[k] = { cpuPctOfOneCore: st(r.cpuPctOfOneCore), workingSetMB: st(r.workingSetMB), processes: st(r.processes) };
    const gpu = samples.map((s) => s.gpu3dPct).filter((x) => x !== null && x !== undefined);
    return { format: 'eightmax-resource-samples', version: 1, intervalMs, platform: process.platform, cores: os.cpus().length, ramGiB: +(os.totalmem() / 2 ** 30).toFixed(1), systemSamples: samples.length,
      machineCpuPct: st(samples.map((s) => Number(s.cpuPct))), machineUsedMemoryMB: st(samples.map((s) => s.totalMB - s.freeMB)), gpu3dPct: gpu.length ? st(gpu) : null, gpuNote: gpu.length ? 'GPU Engine 3D utilisation (sum over engines)' : 'no GPU Engine counters on this machine (not available - not zero)',
      processes: procs, node: { cpuPctOfOneCore: st(node.map((x) => x.cpuPct)), rssMB: st(node.map((x) => x.rssMB)), heapMB: st(node.map((x) => x.heapMB)) } };
  }
  return { stop, summary, discardSpill: () => { if (spill && stopped) { try { fs.unlinkSync(spill.file); } catch (e) { /* kept */ } } }, spillFile: () => (spill ? spill.file : null), raw: () => ({ samples: allSamples(), node, intervalMs, startedAt, harnessPid: process.pid, harnessParentPid: process.ppid, gcFloor: floor.slice(), gcFloorStride: floorStride, runtime }) };
}
/**
 * 0.37.0 Milestone 6 (acceptance criteria C): memory growth of each LONG-LIVED process of a sustained run. series: [{t (ms), mb}].
 * growth = mean of the last third - mean of the first third; allowed = 25 % of the first third + 64 MB; slope = least-squares MB/min over
 * the second half (limit 2 MB/min). A run too short to judge says so (judged:false) - it is never reported as a pass.
 *
 * 0.37.0 M6.3: WHICH series are judged, and over WHICH minutes, no longer depends on when a sampler happened to take its samples (the
 * limits are unchanged):
 *   - the RUN decides: a run of at least 10 minutes (runMs) is judged; a shorter one is recorded, not judged.
 *   - a process that was present for the WHOLE sampled run - in the sampler's first and last samples, within o.toleranceMs (default two
 *     sample intervals, at least 10 s) - is judged. Before, a process was judged only if ITS samples spanned 600,000 ms, so a 10-minute
 *     run judged six processes in one run and none in another (Milestone 6.2 report, section 4.8). A process that came or went during the
 *     run is judged as before: when its samples span at least half the run and at least 10 minutes.
 *   - the thirds and the second half are TIME windows of the run (0 .. runMs), the same for every process that was present throughout and
 *     for both samplers of the harness (they measured 1.587 and 2.676 MB/min for "the same" minutes because each split its own samples
 *     by count); for a process that came or went they are windows of its own lifetime, as before. The mean of a third is the TIME-weighted
 *     mean of its samples (each sample stands for the time to its neighbours), so a stretch sampled more densely does not weigh more.
 *     o.from / o.to: the period the sampler itself covered (its first and last sample), against which "present throughout" is decided.
 *   - reported as well (not judged): the slope's standard error, the windows used and the samples in each.
 */
function growthOf(series, runMs, o = {}) {
  const v = series.filter((x) => Number.isFinite(x.mb) && Number.isFinite(x.t)).sort((a, b) => a.t - b.t);
  const n = v.length, interval = o.intervalMs > 0 ? o.intervalMs : 5000, tol = Number.isFinite(o.toleranceMs) ? o.toleranceMs : Math.max(10000, 2 * interval);
  const from = Number.isFinite(o.from) ? o.from : 0, to = Number.isFinite(o.to) ? o.to : runMs;
  const spanMs = n ? v[n - 1].t - v[0].t : 0;
  if (n < 6 || !(runMs > 0) || spanMs < runMs * 0.5) return { judged: false, samples: n, firstMs: n ? Math.round(v[0].t) : null, lastMs: n ? Math.round(v[n - 1].t) : null, spanMs: Math.round(spanMs), reason: 'too few samples or too short a lifetime to judge growth' };
  const coversRun = v[0].t <= from + tol && v[n - 1].t >= to - tol;
  // the windows: the run's (0 .. runMs) for a process present throughout, else the process's own lifetime
  const a = coversRun ? Math.min(0, v[0].t) : v[0].t, b = coversRun ? Math.max(runMs, v[n - 1].t) : v[n - 1].t, len = b - a;
  const firstW = v.filter((x) => x.t <= a + len / 3), lastW = v.filter((x) => x.t >= b - len / 3), h = v.filter((x) => x.t >= a + len / 2);
  // time-weighted mean: each sample weighs half the time to its previous and next sample in the window (one sample: itself)
  const mean = (arr) => { if (arr.length < 2) return arr.length ? arr[0].mb : NaN; let sw = 0, sy = 0; for (let i = 0; i < arr.length; i++) { const w = ((i + 1 < arr.length ? arr[i + 1].t : arr[i].t) - (i > 0 ? arr[i - 1].t : arr[i].t)) / 2; sw += w; sy += w * arr[i].mb; } return sw > 0 ? sy / sw : arr.reduce((x, y) => x + y.mb, 0) / arr.length; };
  const plainMean = (arr) => arr.reduce((x, y) => x + y.mb, 0) / arr.length;
  if (!firstW.length || !lastW.length || h.length < 3) return { judged: false, samples: n, firstMs: Math.round(v[0].t), lastMs: Math.round(v[n - 1].t), spanMs: Math.round(spanMs), coversRun, reason: 'a sampling gap left a window of the run without samples (first third ' + firstW.length + ', last third ' + lastW.length + ', second half ' + h.length + ')' };
  const first = mean(firstW), last = mean(lastW), growthMB = last - first, allowedMB = first * 0.25 + 64;
  const mt = h.reduce((s, x) => s + x.t, 0) / h.length, mm = plainMean(h), den = h.reduce((s, x) => s + (x.t - mt) ** 2, 0);   // least squares: plain means
  const perMs = den > 0 ? h.reduce((s, x) => s + (x.t - mt) * (x.mb - mm), 0) / den : 0, slope = perMs * 60000;
  const ssr = h.reduce((s, x) => s + (x.mb - mm - perMs * (x.t - mt)) ** 2, 0), se = den > 0 && h.length > 2 ? Math.sqrt(ssr / (h.length - 2) / den) * 60000 : null;
  const spanMin = spanMs / 60000;
  let maxGapMs = 0; for (let i = 1; i < n; i++) maxGapMs = Math.max(maxGapMs, v[i].t - v[i - 1].t);   // 0.37.0 M6.1: the exact sampled span and the largest gap
  // criteria C applies to SUSTAINED workloads: under 10 minutes the numbers are recorded but not judged (a garbage-collection sawtooth
  // over one minute is not a leak, and a flat minute is not proof of none)
  const longRun = runMs >= 600000, judged = longRun && (coversRun || spanMs >= 600000);
  const r2 = (x) => +x.toFixed(1);
  return { judged, samples: n, spanMin: +spanMin.toFixed(1), firstMs: Math.round(v[0].t), lastMs: Math.round(v[n - 1].t), spanMs: Math.round(spanMs), maxGapMs: Math.round(maxGapMs), minSpanMsToJudge: 600000, coversRun,
    windows: { basis: coversRun ? 'the run (present throughout)' : 'the process lifetime', fromMs: Math.round(a), toMs: Math.round(b), firstThird: [Math.round(a), Math.round(a + len / 3)], lastThird: [Math.round(b - len / 3), Math.round(b)], secondHalf: [Math.round(a + len / 2), Math.round(b)], samples: { firstThird: firstW.length, lastThird: lastW.length, secondHalf: h.length } },
    firstThirdMB: r2(first), lastThirdMB: r2(last), growthMB: r2(growthMB), allowedMB: r2(allowedMB),
    slopeMBPerMin: +slope.toFixed(3), slopeStdErrMBPerMin: se === null ? null : +se.toFixed(3), slopeLimitMBPerMin: 2, ok: growthMB <= allowedMB && slope < 2,
    note: !longRun ? 'run shorter than 10 minutes: recorded, not judged' : !judged ? 'present for ' + spanMin.toFixed(1) + ' minutes of the run (not throughout, under 10 minutes): recorded, not judged' : null };
}
/** 0.37.0 M6.3: a signed figure for a report line (-29.8, +3.2, 0); before, negative growth was printed "+-29.8". */
const signed = (x) => (x > 0 ? '+' : '') + x;
/**
 * 0.37.0 M6.3 (diagnostic only): working-set TRIMS of one process - Windows taking pages out of its working set while the process keeps
 * them committed (private bytes do not fall). The trim probe of run 47875774403 showed it on the hosted runner: an idle process's working
 * set fell from 77 to 14 MB between 2 and 8 minutes after it started while its private bytes stayed; a process that keeps touching its
 * memory is trimmed and then refills. A trim lowers the first third of a run and a refill raises the second half, so each trim is reported
 * next to the judgement (which is unchanged). ws, priv: [{t, mb}] of one process.
 */
function trimsOf(ws, priv) {
  if (!ws || ws.length < 3 || !priv || priv.length < 3) return null;
  const P = new Map(priv.map((x) => [x.t, x.mb])); let peak = null, peakPriv = null, firstAt = null, deepest = null, events = 0, inTrim = false;
  for (const x of ws.slice().sort((p, q) => p.t - q.t)) {
    const pv = P.get(x.t); if (!Number.isFinite(pv)) continue;
    if (peak === null || x.mb > peak.mb) { peak = x; peakPriv = pv; inTrim = false; continue; }
    const drop = peak.mb - x.mb, privDrop = peakPriv - pv;
    if (drop >= Math.max(16, 0.2 * peak.mb) && privDrop < 0.5 * drop) {
      if (!inTrim) { events++; inTrim = true; if (firstAt === null) firstAt = Math.round(x.t); }
      if (!deepest || drop > deepest.dropMB) deepest = { atMs: Math.round(x.t), fromMB: +peak.mb.toFixed(1), toMB: +x.mb.toFixed(1), dropMB: +drop.toFixed(1), privateBytesChangeMB: +(pv - peakPriv).toFixed(1) };
    }
  }
  return { informational: true, detected: events > 0, events, firstAtMs: firstAt, deepest };
}
/** 0.37.0 M6.1: the role of a sampled process. roles: Map pid -> role from the harness (lifecycle-acceptance ROLES: the harness, the
 *  process that started it, the simulator fixture, each simulator window); otherwise the script a node process runs, the executable's name
 *  for the Workbench processes, else "unlabelled". */
const SCRIPT_ROLES = Object.freeze({ 'gameplay-acceptance-0362m3.cjs': 'harness (gameplay acceptance)', 'lifecycle-acceptance-0362m2.cjs': 'harness (lifecycle acceptance)', 'm6-0370-tests.cjs': 'test runner (Milestone 6)', 'm61-0370-tests.cjs': 'test runner (Milestone 6.1)', 'test-table-035.cjs': 'simulator fixture (dealer, test-table-035)' });
const NAME_ROLES = Object.freeze({ EightMaxWorkbench: 'desktop host', EightMaxInput: 'input driver', EightMaxWgc: 'capture helper', EightMaxTestTable: 'simulator window' });
function roleOf(p, roles, raw) {
  const r = roles && (roles.get ? roles.get(p.id) : roles[p.id]); if (r) return r;
  if (raw && p.id === raw.harnessPid) return 'harness (this process)'; if (raw && p.id === raw.harnessParentPid) return 'parent of the harness (test runner)';
  if (p.script && SCRIPT_ROLES[p.script]) return SCRIPT_ROLES[p.script]; if (NAME_ROLES[p.name]) return NAME_ROLES[p.name];
  return 'unlabelled ' + p.name + (p.script ? ' (' + p.script + ')' : '');
}
/** Growth of every long-lived process in a sampler's raw samples (Windows) and of this Node process; each process with its role. */
function growthReport(raw, runMs, roles) {
  // 0.37.0 M6.3: one series per process LIFETIME. A process is its name, id and start time (when the sampler recorded it); without a start
  // time (older samples) an id that was missing from two or more samples in a row and then came back is taken as a new process (Windows
  // reuses process ids). Each lifetime is judged on its own; lifetime > 0 marks a reused id.
  const per = new Map(), info = new Map(), priv = new Map(), lastAt = new Map(), lifeOf = new Map(), S = raw.samples || [];
  for (let i = 0; i < S.length; i++) for (const p of S[i].procs || []) {
    const base = p.name + ':' + p.id + (Number.isFinite(p.startMs) ? ':' + p.startMs : ''), li = lastAt.get(base); let life = lifeOf.get(base) || 0;
    if (li !== undefined && i - li > 2) { life++; lifeOf.set(base, life); } lastAt.set(base, i);
    const k = base + '#' + life, a = per.get(k) || []; a.push({ t: S[i].rel, mb: p.ws / 2 ** 20 }); per.set(k, a); if (!info.has(k)) info.set(k, { ...p, lifetime: life });
    if (Number.isFinite(p.priv)) { const b = priv.get(k) || []; b.push({ t: S[i].rel, mb: p.priv / 2 ** 20 }); priv.set(k, b); } }
  // 0.37.0 M6.3: the period each sampler covered (its first and last sample): a process in both is present for the whole sampled run
  const iv = raw.intervalMs || 5000, sys = (raw.samples || []).map((s) => s.rel).filter(Number.isFinite), nodeT = (raw.node || []).map((x) => x.t).filter(Number.isFinite);
  const sysWin = { from: sys.length ? Math.min(...sys) : 0, to: sys.length ? Math.max(...sys) : runMs, intervalMs: iv };
  const nodeWin = { from: nodeT.length ? Math.min(...nodeT) : 0, to: nodeT.length ? Math.max(...nodeT) : runMs, intervalMs: iv };
  // 0.37.0 M6.2: each process's COMMITTED private memory as well (Windows private bytes): the working set it is judged on can be trimmed by
  // Windows and hide (or exaggerate) what the process keeps. Informational - the judgement below is unchanged (working set).
  const info2 = (g) => (g ? { growthMB: g.growthMB === undefined ? null : g.growthMB, slopeMBPerMin: g.slopeMBPerMin === undefined ? null : g.slopeMBPerMin, slopeStdErrMBPerMin: g.slopeStdErrMBPerMin === undefined ? null : g.slopeStdErrMBPerMin, firstThirdMB: g.firstThirdMB === undefined ? null : g.firstThirdMB, lastThirdMB: g.lastThirdMB === undefined ? null : g.lastThirdMB, samples: g.samples } : null);
  const processes = []; for (const [k, ser] of per) { const p = info.get(k), g = growthOf(ser, runMs, sysWin), pv = priv.get(k); processes.push({ process: p.name, id: p.id, ...(Number.isFinite(p.startMs) ? { startMs: p.startMs } : {}), ...(p.lifetime ? { lifetime: p.lifetime } : {}), role: roleOf(p, roles, raw) + (p.lifetime ? ' (process id reused: lifetime ' + (p.lifetime + 1) + ')' : ''), script: p.script || null, parentId: p.ppid || null, ...g, privateBytes: pv ? { informational: true, ...info2(growthOf(pv, runMs, sysWin)) } : null, workingSetTrims: pv ? trimsOf(ser, pv) : null }); }
  const node = growthOf((raw.node || []).map((x) => ({ t: x.t, mb: x.rssMB })), runMs, nodeWin), heap = growthOf((raw.node || []).map((x) => ({ t: x.t, mb: x.heapMB })), runMs, nodeWin);
  const fl = raw.gcFloor || [], fseries = (k) => fl.filter((x) => Number.isFinite(x[k])).map((x) => ({ t: x.t, mb: x[k] }));
  const floorView = fl.length >= 6 ? { informational: true, note: 'memory just after each major garbage collection (diagnostic; not judged)', records: fl.length, stride: raw.gcFloorStride || 1,
    heapUsed: info2(growthOf(fseries('heapMB'), runMs, nodeWin)), heapTotal: info2(growthOf(fseries('heapTotalMB'), runMs, nodeWin)), arrayBuffers: info2(growthOf(fseries('arrayBuffersMB'), runMs, nodeWin)), external: info2(growthOf(fseries('externalMB'), runMs, nodeWin)), rss: info2(growthOf(fseries('rssMB'), runMs, nodeWin)) } : null;
  // 0.37.0 M6.3: the harness's working set as BOTH samplers measured it, over the same windows (they should now agree within sampling noise)
  const hp = raw.harnessPid ? processes.find((p) => p.id === raw.harnessPid && p.process === 'node') : null;
  const agreement = hp && hp.growthMB !== undefined && node.growthMB !== undefined ? { informational: true, systemSampler: { growthMB: hp.growthMB, slopeMBPerMin: hp.slopeMBPerMin, slopeStdErrMBPerMin: hp.slopeStdErrMBPerMin, samples: hp.samples, windows: hp.windows },
    ownSampler: { growthMB: node.growthMB, slopeMBPerMin: node.slopeMBPerMin, slopeStdErrMBPerMin: node.slopeStdErrMBPerMin, samples: node.samples, windows: node.windows }, slopeDifferenceMBPerMin: +(hp.slopeMBPerMin - node.slopeMBPerMin).toFixed(3), growthDifferenceMB: +(hp.growthMB - node.growthMB).toFixed(1) } : null;
  // 0.37.0 M6.3: the system sampler's cadence (samples expected at the interval, taken, skipped because the machine was too busy, lag)
  const lags = (raw.samples || []).map((s) => Number(s.lagMs)).filter(Number.isFinite).sort((x, y) => x - y), lastS = (raw.samples || [])[(raw.samples || []).length - 1];
  const cadence = sys.length ? { samples: sys.length, coveredMs: Math.round(sysWin.to - sysWin.from), expected: Math.floor((sysWin.to - sysWin.from) / iv) + 1, skipped: lastS && Number.isFinite(lastS.skipped) ? lastS.skipped : null, lagMsP50: lags.length ? lags[Math.floor(lags.length / 2)] : null, lagMsMax: lags.length ? lags[lags.length - 1] : null } : null;
  const judged = processes.filter((p) => p.judged);
  return { format: 'eightmax-m6-memory-growth', version: 3, criteria: 'growth <= 25 % of the first third + 64 MB, and slope over the second half < 2 MB/min', runMinutes: +(runMs / 60000).toFixed(1), runMs: Math.round(runMs),
    judgement: 'judged when the run lasts at least 10 minutes: every process present for the whole sampled run, over the same time windows; a process that came or went when its samples span at least half the run and 10 minutes',
    intervalMs: raw.intervalMs || null, harnessPid: raw.harnessPid || null, systemSampler: cadence, processes, harnessNodeRss: node, harnessNodeHeap: heap, harnessNodeAfterMajorGc: floorView, harnessSamplers: agreement, harnessRuntime: raw.runtime || null, judgedProcesses: judged.length,
    notJudged: processes.filter((p) => !p.judged).map((p) => p.role + ' ' + p.id + ' (' + (p.reason || p.note || 'not judged') + ', span ' + p.spanMs + ' ms)'),
    failing: judged.filter((p) => !p.ok).map((p) => p.process + ' ' + p.id + ' [' + p.role + ']: ' + signed(p.growthMB) + ' MB (allowed ' + p.allowedMB + '), ' + p.slopeMBPerMin + ' MB/min over ' + p.spanMs + ' ms').concat(node.judged && !node.ok ? ['harness (own samples) ' + (raw.harnessPid || '') + ': ' + signed(node.growthMB) + ' MB (allowed ' + node.allowedMB + '), ' + node.slopeMBPerMin + ' MB/min over ' + node.spanMs + ' ms'] : []),
    ok: judged.every((p) => p.ok) && (node.judged ? node.ok : true) };
}
module.exports = { start, growthOf, growthReport, roleOf, trimsOf, signed, SCRIPT_ROLES, NAME_ROLES };
