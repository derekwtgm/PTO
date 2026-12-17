'use strict';
// 0.37.0 Milestone 6.5 (package E): the endurance harness tools/endurance-0370m65.cjs. Pure parts on every platform (arguments, the
// judgement with the Milestone 6 / 6.3 memory rule of tools/resource-sampler-040.cjs unchanged, counts, drift, orphans, temp files,
// interrupted runs, the Windows sampler and nvidia-smi parsers); the Linux /proc sampler on this process; and a REAL 2-minute run with
// the Linux mwcli (EIGHTMAX_M64_MWCLI = the pinned 5.35 build, or EIGHTMAX_M65_MWCLI with EIGHTMAX_M65_MWCLI_SHA256; skipped otherwise):
// every job kind with its expected outcome, no orphan, no temp file, the trend rules recorded but not judged (under 10 minutes).
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const cp = require('node:child_process');
const E = require('../tools/endurance-0370m65.cjs'), RS = require('../tools/resource-sampler-040.cjs'), SI = require('../analysis/solver-identity.cjs'), MB = require('../analysis/mwcli-bridge.cjs');

const ROOT = path.join(__dirname, '..'), TOOL = path.join(ROOT, 'tools', 'endurance-0370m65.cjs');
const tmp = (p) => fs.mkdtempSync(path.join(os.tmpdir(), p)), rm = (d) => fs.rmSync(d, { recursive: true, force: true });
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const M64 = process.env.EIGHTMAX_M64_MWCLI ? path.resolve(process.env.EIGHTMAX_M64_MWCLI) : null, M65 = process.env.EIGHTMAX_M65_MWCLI ? path.resolve(process.env.EIGHTMAX_M65_MWCLI) : null;
const ENGINE = process.platform !== 'linux' ? null
  : M64 && fs.existsSync(M64) && sha(M64) === SI.PINNED.linuxMwcli.sha256 ? { args: ['--engine', M64] }
    : M65 && fs.existsSync(M65) && /^[0-9a-f]{64}$/.test(process.env.EIGHTMAX_M65_MWCLI_SHA256 || '') && sha(M65) === process.env.EIGHTMAX_M65_MWCLI_SHA256 ? { args: ['--engine', M65, '--engine-sha256', process.env.EIGHTMAX_M65_MWCLI_SHA256] } : null;
const NO_ENGINE = ENGINE ? false : 'needs Linux and EIGHTMAX_M64_MWCLI = the pinned 5.35 Linux mwcli (or EIGHTMAX_M65_MWCLI with a matching EIGHTMAX_M65_MWCLI_SHA256)';

// a synthetic run: periodic samples every 10 s for runMs, one idle post-job probe per job every 15 s, flat unless told otherwise
function synth(o) {
  const x = Object.assign({ runMs: 12 * 60000, rss: () => 100, priv: () => 60, fds: () => 22, threads: () => 11, jobMs: () => 1500, wbMs: () => 50 }, o || {});
  const samples = [], jobs = [], temp = { leftovers: [], jobDirs: 0, stateCache: { entries: 2, files: 4, bytes: 1000 }, store: { entries: 1, bytes: 10, tmp: 0, trash: 0, leases: 0, runs: 0 } };
  for (let t = 0; t <= x.runMs; t += 10000) samples.push({ kind: 'periodic', t, idle: true, host: { rssMB: x.rss(t), privateMB: x.priv(t), fds: 24, threads: 11 }, engines: [], temp, job: null });
  let seq = 0;
  for (let t = 5000; t < x.runMs; t += 15000) {
    seq++; jobs.push({ seq, kind: 'calc-ref', ok: true, native: true, outcome: 'done:native-calculation', startT: t, ms: x.jobMs(t), workbenchMs: x.wbMs(t), pingAfter: true });
    samples.push({ kind: 'post-job', t: t + 2000, idle: true, job: seq, host: { rssMB: x.rss(t), privateMB: x.priv(t), fds: x.fds(t), threads: x.threads(t) }, engines: [], temp: x.temp ? x.temp(t, temp) : temp, orphans: { orphans: x.orphan && x.orphan(t) ? [{ pid: 4242, name: 'mwcli' }] : [], lingering: [] } });
  }
  const end = { kind: 'end', t: x.runMs + 1000, idle: true, job: null, host: null, engines: [], temp, orphans: { orphans: [], lingering: [] } };
  if (!x.interrupted) samples.push(end);
  const events = [{ event: 'start' }].concat(x.interrupted ? [] : [{ event: 'end' }]);
  return { run: { platform: 'linux', intervalMs: 10000 }, samples, jobs, events };
}
const J = (s) => E.judge(s.run, s.samples, s.jobs, s.events);
const rule = (j, prefix) => j.rules.find((r) => r.rule.startsWith(prefix));

test('M6.5 endurance: the rules and their numbers; the memory rule is tools/resource-sampler-040.cjs growthOf unchanged', () => {
  assert.equal(E.RULES.minJudgedRunMs, 600000);
  assert.equal(E.RULES.memory.slopeLimitMBPerMin, 2); assert.match(E.RULES.memory.growthAllowed, /25 % of the first-third mean \+ 64 MB/);
  assert.deepEqual([E.RULES.counts.fds.min, E.RULES.counts.fds.share, E.RULES.counts.handles.min, E.RULES.counts.threads.min], [8, 0.1, 64, 4]);
  assert.deepEqual([E.RULES.orphans.allowed, E.RULES.temp.allowedLeftovers, E.RULES.drift.ratio, E.RULES.drift.plusMs], [0, 0, 1.5, 250]);
  // the judgement's memory entries are exactly growthOf of the series (no own thresholds)
  const s = synth({ rss: (t) => 100 + t / 60000 * 3 });
  const j = J(s), ser = s.samples.filter((x) => x.kind === 'periodic').map((x) => ({ t: x.t, mb: x.host.rssMB }));
  const g = RS.growthOf(ser, 12 * 60000, { intervalMs: 10000, from: 0, to: 12 * 60000 });
  for (const k of ['judged', 'growthMB', 'allowedMB', 'slopeMBPerMin', 'ok']) assert.deepEqual(j.memory.workingSetOrRss[k], g[k], k);
  assert.equal(j.memory.workingSetOrRss.ok, false, '3 MB/min is above the 2 MB/min slope limit'); assert.equal(j.verdict, 'FAIL');
  assert.ok(j.failing.some((f) => /working set \/ RSS/.test(f)));
  // the doc states every number
  const doc = fs.readFileSync(path.join(ROOT, 'docs', 'ENDURANCE-0.37.0-M6.5.md'), 'utf8');
  for (const w of ['25 % of the first-third mean + 64 MB', '2 MB/min', '10 minutes', 'max(8, 10 %', 'max(64, 10 %', 'max(4, 10 %', '1.5', '250 ms', '5 s']) assert.ok(doc.includes(w), 'the doc states ' + w);
});

test('M6.5 endurance: a clean 12-minute run passes; under 10 minutes the trend rules are recorded, not judged (NOT JUDGED, exit 5)', () => {
  const j = J(synth());
  assert.equal(j.verdict, 'PASS', JSON.stringify(j.failing.concat(j.notJudged))); assert.equal(E.exitOf(j), 0);
  assert.ok(j.rules.every((r) => r.judged && r.ok), JSON.stringify(j.rules));
  const s = J(synth({ runMs: 9 * 60000, rss: (t) => 100 + t / 1000 }));   // a steep rise, but 9 minutes
  assert.equal(s.verdict, 'NOT JUDGED'); assert.equal(E.exitOf(s), 5);
  for (const p of ['memory: service working set', 'memory: service private', 'fds of', 'threads of', 'per-job time drift (calc-ref total)', 'per-job time drift (calc-ref Workbench']) {
    const r = rule(s, p); assert.ok(r, p); assert.equal(r.judged, false, p); assert.match(r.detail, /shorter than 10 minutes: recorded, not judged/, p);
  }
  for (const p of ['no orphan', 'no temp file', 'every job', 'caches and the store']) assert.equal(rule(s, p).judged, true, p + ' is an exact check on every run');
});

test('M6.5 endurance: private bytes, fds / threads, orphans, temp files, unexpected outcomes and time drift each fail the run', () => {
  assert.equal(rule(J(synth({ priv: (t) => 60 + t / 60000 * 2.5 })), 'memory: service private').ok, false, 'private bytes: same growthOf rule');
  const f = J(synth({ fds: (t) => 22 + Math.floor(t / 30000) }));   // +24 over the run: above max(8, 10 %)
  assert.equal(rule(f, 'fds of').ok, false); assert.equal(f.verdict, 'FAIL');
  assert.equal(rule(J(synth({ fds: (t) => 22 + (t > 400000 ? 6 : 0) })), 'fds of').ok, true, '+6 fds is within max(8, 10 %)');
  assert.equal(rule(J(synth({ threads: (t) => 11 + Math.floor(t / 100000) })), 'threads of').ok, false);
  const o = J(synth({ orphan: (t) => t > 300000 && t < 320000 }));
  assert.equal(rule(o, 'no orphan').ok, false); assert.equal(o.orphans.count, 1); assert.equal(o.orphans.findings[0].orphans[0].pid, 4242);
  const tl = J(synth({ temp: (t, base) => (t > 200000 && t < 220000 ? Object.assign({}, base, { leftovers: ['tmp/EightMax-Workbench-Analysis/job-1-abc'], jobDirs: 1 }) : base) }));
  assert.equal(rule(tl, 'no temp file').ok, false); assert.deepEqual(tl.temp.findings[0].leftovers, ['tmp/EightMax-Workbench-Analysis/job-1-abc']);
  const s = synth(); s.jobs[3].ok = false; s.jobs[3].outcome = 'done:none:solver-crashed'; s.jobs[3].expected = 'done (native-calculation ...)';
  const u = J(s); assert.equal(rule(u, 'every job').ok, false); assert.equal(u.jobs.unexpected[0].outcome, 'done:none:solver-crashed');
  const s2 = synth(); s2.jobs[5].pingAfter = false; assert.equal(rule(J(s2), 'every job').ok, false, 'the service must answer after every job');
  const d = J(synth({ jobMs: (t) => (t > 480000 ? 3000 : 1500) }));   // last third median 3000 > 1.5 x 1500 + 250
  assert.equal(rule(d, 'per-job time drift (calc-ref total)').ok, false); assert.equal(d.drift.totalMs.limitMs, 2500);
  assert.equal(rule(J(synth({ jobMs: (t) => (t > 480000 ? 2400 : 1500) })), 'per-job time drift (calc-ref total)').ok, true, '2400 <= 2500');
  assert.equal(rule(J(synth({ wbMs: (t) => (t > 480000 ? 400 : 50) })), 'per-job time drift (calc-ref Workbench').ok, false, '400 > 1.5 x 50 + 250');
  // bounded caches: judged on idle samples
  const b = synth(); b.samples[4] = Object.assign({}, b.samples[4], { temp: Object.assign({}, b.samples[4].temp, { stateCache: { entries: 9, files: 18, bytes: 1 } }) });
  assert.equal(rule(J(b), 'caches and the store').ok, false);
});

test('M6.5 endurance: an interrupted run is judged from its files (cut last line; no end check -> the exact checks fail)', () => {
  const d = tmp('m65-endur-j-');
  try {
    const s = synth({ interrupted: true });
    fs.writeFileSync(path.join(d, 'run.json'), JSON.stringify(Object.assign({ format: E.FORMAT, engine: { label: 'x', version: '5.35', build: '2e68f567199245a4' } }, s.run)));
    fs.writeFileSync(path.join(d, 'samples.jsonl'), s.samples.map((x) => JSON.stringify(x)).join('\n') + '\n{"kind":"periodic","t":7');   // cut by the kill
    fs.writeFileSync(path.join(d, 'jobs.jsonl'), s.jobs.map((x) => JSON.stringify(x)).join('\n') + '\n');
    fs.writeFileSync(path.join(d, 'events.jsonl'), JSON.stringify({ event: 'start' }) + '\n');
    const r = cp.spawnSync(process.execPath, [TOOL, '--judge', d], { encoding: 'utf8', timeout: 60000 });
    assert.equal(r.status, 1, r.stdout + r.stderr); assert.match(r.stdout, /verdict FAIL \(interrupted run\)/);
    const j = JSON.parse(fs.readFileSync(path.join(d, 'judgement.json'), 'utf8'));
    assert.equal(j.interrupted, true); assert.equal(j.samples.periodic, s.samples.filter((x) => x.kind === 'periodic').length, 'every complete sample line is used');
    assert.equal(rule(j, 'no orphan').ok, false); assert.match(rule(j, 'no orphan').detail, /end check is missing/);
    assert.equal(rule(j, 'memory: service working set').ok, true, 'the trend rules are still judged on the samples taken');
    assert.match(fs.readFileSync(path.join(d, 'summary.md'), 'utf8'), /interrupted run/);
  } finally { rm(d); }
});

test('M6.5 endurance: arguments (1h / 4h / 8h, minutes, seconds), usage errors exit 2, an existing run folder is refused', () => {
  assert.deepEqual(['1h', '4h', '8h', '10m', '2m', '90s'].map(E.parseDuration), [3600000, 14400000, 28800000, 600000, 120000, 90000]);
  for (const b of ['', '1d', '5s', '25h', 'h', '-1h']) assert.equal(E.parseDuration(b), null, b);
  const a = E.parseArgs(['--duration', '4h', '--out', 'x', '--interval-s', '30', '--mem-mib', '1024', '--threads', '1']);
  assert.deepEqual([a.ok, a.durationMs, a.intervalMs, a.memMiB, a.threads, a.maxDeals], [true, 14400000, 30000, 1024, 1, 80000]);
  assert.equal(E.parseArgs(['--duration', '1h']).ok, false); assert.equal(E.parseArgs(['--duration', '1h', '--out', 'x', '--engine', 'rel/mwcli']).ok, false);
  for (const bad of [[], ['--duration', 'x', '--out', 'y'], ['--bogus']]) { const r = cp.spawnSync(process.execPath, [TOOL, ...bad], { encoding: 'utf8', timeout: 30000 }); assert.equal(r.status, 2, bad.join(' ')); assert.match(r.stderr, /usage:/); }
  const d = tmp('m65-endur-o-');
  try { fs.writeFileSync(path.join(d, 'run.json'), '{}'); const r = cp.spawnSync(process.execPath, [TOOL, '--duration', '1m', '--out', d], { encoding: 'utf8', timeout: 30000 }); assert.equal(r.status, 2); assert.match(r.stderr, /already holds a run/); }
  finally { rm(d); }
});

test('M6.5 endurance: Windows sampler answer and nvidia-smi parsing (canned output); the PowerShell sampler reads Win32_Process', () => {
  const t = '\uFEFF' + JSON.stringify({ seq: '3', t: '2026-12-12T10:00:00Z', procs: [{ i: 100, pp: 4, n: 'node.exe', ws: 104857600, pr: 52428800, h: 412, t: 14, c: 1765533600000, m: true }, { i: 200, pp: 100, n: 'mwcli.exe', ws: 1048576, pr: 2097152, h: 30, t: 1, c: null, m: false }] });
  assert.deepEqual(E.parseWinSample(t), [{ pid: 100, ppid: 4, name: 'node.exe', wsMB: 100, privateMB: 50, handles: 412, threads: 14, createdMs: 1765533600000, marked: true },
    { pid: 200, ppid: 100, name: 'mwcli.exe', wsMB: 1, privateMB: 2, handles: 30, threads: 1, createdMs: null, marked: false }]);
  assert.equal(E.parseWinSample(JSON.stringify({ seq: '1', procs: { i: 7, pp: 1, n: 'x', ws: 0, pr: 0, h: 1, t: 1, c: 5, m: false } })).length, 1, 'ConvertTo-Json of a single process');
  for (const w of ['Get-CimInstance Win32_Process', 'WorkingSetSize', 'PrivatePageCount', 'HandleCount', 'ThreadCount', 'ParentProcessId', 'CreationDate']) assert.ok(E.PS_SAMPLER.includes(w), w);
  assert.deepEqual(E.parseNvidia('0, 1234, 8192, 17\r\n1, 10, 4096, 0\n', '4242, 300\n'), { gpus: [{ index: 0, usedMB: 1234, totalMB: 8192, utilPct: 17 }, { index: 1, usedMB: 10, totalMB: 4096, utilPct: 0 }], apps: [{ pid: 4242, usedMB: 300 }] });
  assert.deepEqual(E.parseNvidia('', ''), { gpus: [], apps: [] });
});

test('M6.5 endurance (fix E-1): Windows tree - console hosts (conhost.exe) of the service and of engines are not engines, not lingering, not orphans', () => {
  const T0 = 1765533600000, P = (pid, ppid, name, c, m) => ({ pid, ppid, name, wsMB: 5, privateMB: 2, handles: 50, threads: 2, createdMs: T0 + c, marked: !!m });
  const procs = [P(10, 1, 'node.exe', 0), P(100, 10, 'node.exe', 100, true), P(101, 100, 'conhost.exe', 110), P(200, 100, 'mwcli.exe', 500, true), P(201, 200, 'conhost.exe', 510),
    P(300, 10, 'powershell.exe', 120), P(301, 300, 'conhost.exe', 130), P(999, 4, 'conhost.exe', 50)];
  const seen = new Map(), w = E.winTree(procs, 100, seen, T0, 10);
  assert.deepEqual(w.tree.map((p) => p.pid), [200], 'only the engine is in the tree');
  assert.deepEqual(w.consoleHosts.map((p) => p.pid).sort(), [101, 201], 'the console hosts of the service and of the engine');
  assert.deepEqual(w.foreign, [], 'no orphan: the harness, the sampler and their console hosts are not of the service');
  assert.equal(w.host.pid, 100);
  // the engine ended (and its console host with it): the service idle with only its own console host -> nothing lingering
  const idle = E.winTree(procs.filter((p) => p.pid !== 200 && p.pid !== 201), 100, seen, T0, 10);
  assert.deepEqual(idle.tree, []); assert.deepEqual(idle.consoleHosts.map((p) => p.pid), [101]);
  // a real orphan: a marked engine whose service is gone is still found; a conhost.exe that a tree process started as a CHILD PROCESS of
  // a console host is not a console host of the tree
  const orphan = E.winTree([P(10, 1, 'node.exe', 0), P(200, 100, 'mwcli.exe', 500, true), P(201, 200, 'conhost.exe', 510)], 100, new Map(), T0, 10);
  assert.equal(orphan.host, null); assert.deepEqual(orphan.foreign.map((p) => p.pid), [200]);
  const nested = E.winTree([P(100, 10, 'node.exe', 100), P(101, 100, 'conhost.exe', 110), P(102, 101, 'conhost.exe', 120)], 100, new Map(), T0, 10);
  assert.deepEqual(nested.consoleHosts.map((p) => p.pid), [101]); assert.deepEqual(nested.tree.map((p) => p.pid), [102]);
});

test('M6.5 endurance (CI run 49540279653): a process id of the tree that Windows reuses is not of the run; a real orphan of an ended engine is still found', () => {
  const T0 = 1765533600000, P = (pid, ppid, name, c, m) => ({ pid, ppid, name, wsMB: 5, privateMB: 2, handles: 50, threads: 2, createdMs: T0 + c, marked: !!m });
  const seen = new Map();
  // an engine (pid 1444, not marked) is part of the tree
  let w = E.winTree([P(10, 1, 'node.exe', 0), P(100, 10, 'node.exe', 100, true), P(1444, 100, 'mwcli.exe', 500)], 100, seen, T0, 10);
  assert.deepEqual(w.tree.map((p) => p.pid), [1444]); assert.equal(seen.get(1444), T0 + 500);
  // it ended; Windows gives id 1444 to a system process, which starts a child: neither is an orphan of the run
  w = E.winTree([P(10, 1, 'node.exe', 0), P(100, 10, 'node.exe', 100, true), P(1444, 4, 'svchost.exe', 9000), P(6280, 1444, 'crashhelper.exe', 9100)], 100, seen, T0, 10);
  assert.deepEqual(w.foreign, [], 'a reused id is a different process'); assert.equal(seen.has(1444), false, 'the reused id leaves seenTree');
  // ... also after that system process has ended (the id stays out of seenTree)
  w = E.winTree([P(10, 1, 'node.exe', 0), P(100, 10, 'node.exe', 100, true), P(6280, 1444, 'crashhelper.exe', 9100)], 100, seen, T0, 10);
  assert.deepEqual(w.foreign, []);
  // a real orphan: an engine (2000) starts a child (2001) and ends; its id is not reused: the child is still found
  const seen2 = new Map();
  E.winTree([P(10, 1, 'node.exe', 0), P(100, 10, 'node.exe', 100, true), P(2000, 100, 'mwcli.exe', 500), P(2001, 2000, 'helper.exe', 600)], 100, seen2, T0, 10);
  w = E.winTree([P(10, 1, 'node.exe', 0), P(100, 10, 'node.exe', 100, true), P(2001, 2000, 'helper.exe', 600)], 100, seen2, T0, 10);
  assert.deepEqual(w.foreign, [], 'a child seen in the tree is lingering, judged by the tree, never by parentage');
  const seen3 = new Map();
  E.winTree([P(10, 1, 'node.exe', 0), P(100, 10, 'node.exe', 100, true), P(2000, 100, 'mwcli.exe', 500)], 100, seen3, T0, 10);
  w = E.winTree([P(10, 1, 'node.exe', 0), P(100, 10, 'node.exe', 100, true), P(2002, 2000, 'helper.exe', 700)], 100, seen3, T0, 10);
  assert.deepEqual(w.foreign.map((p) => p.pid), [2002], 'a child of an ended engine (id not reused) that the tree never saw is an orphan');
});

test('0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md): endurance round e3 - a process born after its parent id was seen gone is not an orphan of the run; a real orphan still is', () => {
  const T0 = 1765533600000, P = (pid, ppid, name, c, m) => ({ pid, ppid, name, wsMB: 5, privateMB: 2, handles: 50, threads: 2, createdMs: T0 + c, marked: !!m });
  const base = [P(10, 1, 'node.exe', 0), P(100, 10, 'node.exe', 100, true)];
  // round e3: a console host of the run (5508) is seen, then ends; long after, an unrelated sleep.exe appears whose ParentProcessId is
  // 5508 (its real parent, an MSYS process holding the reused id, had already exited)
  const seen = new Map();
  let w = E.winTree([...base, P(5508, 100, 'conhost.exe', 500)], 100, seen, T0, 10, T0 + 600);
  assert.equal(seen.has(5508), true);
  w = E.winTree(base, 100, seen, T0, 10, T0 + 1000);                       // 5508 found gone at T0 + 1000
  assert.deepEqual(w.foreign, []);
  w = E.winTree([...base, P(6420, 5508, 'sleep.exe', 300000)], 100, seen, T0, 10, T0 + 300500);
  assert.deepEqual(w.foreign, [], 'created long after id 5508 was seen gone: not of the run');
  // a real orphan: an engine (2000) starts a child (2002) and ends; the child was created while the engine was alive
  const seen2 = new Map();
  E.winTree([...base, P(2000, 100, 'mwcli.exe', 500), P(2002, 2000, 'helper.exe', 700)], 100, seen2, T0, 10, T0 + 650);   // sample before the child shows
  w = E.winTree([...base, P(2002, 2000, 'helper.exe', 700)], 100, seen2, T0, 10, T0 + 900);
  assert.deepEqual(w.foreign, [], 'the child was in the tree at the first sample: judged as lingering by the tree, as before');
  const seen3 = new Map();
  E.winTree([...base, P(2000, 100, 'mwcli.exe', 500)], 100, seen3, T0, 10, T0 + 600);
  w = E.winTree([...base, P(2003, 2000, 'helper.exe', 700)], 100, seen3, T0, 10, T0 + 900);   // engine gone at the 900 sample; child born at 700
  assert.deepEqual(w.foreign.map((p) => p.pid), [2003], 'born before its parent was seen gone: still an orphan');
  w = E.winTree([...base, P(2003, 2000, 'helper.exe', 700)], 100, seen3, T0, 10, T0 + 5000);
  assert.deepEqual(w.foreign.map((p) => p.pid), [2003], 'and it stays one in later samples');
  // the same id reused by a LIVE process (the 6.5 rule) is still handled first; without nowMs the 6.5 rule is unchanged
  const seen4 = new Map();
  E.winTree([...base, P(2000, 100, 'mwcli.exe', 500)], 100, seen4, T0, 10);
  w = E.winTree([...base, P(2004, 2000, 'helper.exe', 9000)], 100, seen4, T0, 10);
  assert.deepEqual(w.foreign.map((p) => p.pid), [2004], 'without nowMs: as in Milestone 6.5');
  const src = fs.readFileSync(TOOL, 'utf8'); assert.ok(src.includes('process.pid, Date.now())'), 'the harness passes the sample time');
});

test('M6.5 endurance (fix E-2): the PowerShell sampler ends when the harness or its run folder is gone; the CI cleanup finds it', () => {
  for (const w of ['$env:EMX_PARENT', 'Get-Process -Id $parent', 'Test-Path -LiteralPath $dir)) { break }', "$emxTag='eightmax-endurance-sampler'"]) assert.ok(E.PS_SAMPLER.includes(w), w);
  const src = fs.readFileSync(TOOL, 'utf8'); assert.ok(src.includes('EMX_PARENT: String(process.pid)'), 'the harness pid is passed to the sampler');
  const ci = path.join(ROOT, 'docs', 'ENDURANCE-0.37.0-M6.5.md'); assert.match(fs.readFileSync(ci, 'utf8'), /eightmax-endurance-sampler/, 'the doc names the tag the CI cleanup matches');
});

test('M6.5 endurance (fix E-3): stale temp folders of killed runs are removed; live, young or foreign folders are kept', () => {
  const d = tmp('m65-endur-s-');
  try {
    const mk = (n, cfg, ready) => { fs.mkdirSync(path.join(d, n, 'ctl'), { recursive: true }); if (cfg) fs.writeFileSync(path.join(d, n, 'ctl', 'config.json'), JSON.stringify(cfg)); if (ready) fs.writeFileSync(path.join(d, n, 'ctl', 'ready.json'), JSON.stringify(ready)); };
    mk('em-endurance-20261213000000-0000000a', { harnessPid: 11 }, { pid: 12 });   // both dead -> removed
    mk('em-endurance-20261213000000-0000000b', { harnessPid: 21 }, { pid: 22 });   // the service alive -> kept
    mk('em-endurance-20261213000000-0000000c', { harnessPid: 31 }, null);          // harness alive -> kept
    mk('em-endurance-20261213000000-0000000d', null, null);                        // no control files, young -> kept
    mk('em-endurance-20261213000000-0000000e', null, null);                        // no control files, old -> removed
    mk('not-ours', { harnessPid: 11 }, null);
    const old = new Date(Date.now() - 2 * 3600000); fs.utimesSync(path.join(d, 'em-endurance-20261213000000-0000000e'), old, old);
    const alive = (p) => [22, 31].includes(p);
    assert.deepEqual(E.sweepStale(d, { alive }).sort(), ['em-endurance-20261213000000-0000000a', 'em-endurance-20261213000000-0000000e']);
    assert.deepEqual(fs.readdirSync(d).sort(), ['em-endurance-20261213000000-0000000b', 'em-endurance-20261213000000-0000000c', 'em-endurance-20261213000000-0000000d', 'not-ours']);
  } finally { rm(d); }
});

test('M6.5 endurance (fixes E-8, E-10, E-13): a skipped job is never a pass; store bytes are bounded; growthOf reasons are shown; idle floor per minute', () => {
  const s = synth(); s.jobs[2] = Object.assign({}, s.jobs[2], { kind: 'calc-cached', ok: null, skipped: true, outcome: 'skipped-no-trained-reference' });
  const j = J(s);
  assert.equal(j.verdict, 'NOT JUDGED', 'a skipped job keeps the run from PASS'); assert.equal(E.exitOf(j), 5);
  const r = rule(j, 'no skipped job'); assert.equal(r.judged, false); assert.match(r.detail, /1 skipped job\(s\): calc-cached skipped-no-trained-reference/);
  assert.equal(rule(j, 'every job').ok, true, 'the skip is not an unexpected outcome either'); assert.equal(j.jobs.skippedCount, 1); assert.equal(j.jobs.byKind['calc-cached'].skipped, 1);
  assert.equal(rule(J(synth()), 'no skipped job').ok, true);
  const b = synth(); b.samples[3] = Object.assign({}, b.samples[3], { temp: Object.assign({}, b.samples[3].temp, { store: { entries: 2, bytes: 300 * 1024 * 1024, tmp: 0, trash: 0, leases: 0, runs: 0 } }) });
  const jb = J(b); assert.equal(rule(jb, 'caches and the store').ok, false); assert.match(jb.bounded[0].what, /^store bytes 314572800 > 268435456$/);
  // a sampling gap: growthOf answers with a reason (not judged); the rule detail and summary show it, never 'undefined'
  const g = synth(); g.samples = g.samples.filter((x) => !(x.kind === 'periodic' && x.t > 200000 && x.t < 715000));
  const jg = J(g), mr = rule(jg, 'memory: service working set');
  assert.equal(mr.judged, false); assert.match(mr.detail, /gap|too few/); assert.ok(!/undefined/.test(E.summaryMd(jg, null)), E.summaryMd(jg, null));
  const fl = J(synth({ rss: (t) => 100 + Math.floor(t / 60000) })).memory.idleFloorPerMinute;
  assert.equal(fl.judged, false); assert.equal(fl.minutes[0].minute, 0); assert.equal(fl.minutes[0].minMB, 100); assert.equal(fl.minutes[5].minMB, 105);
});

test('M6.5 endurance: temp scan - job dirs, stray files, store tmp / runs / leases are leftovers; the bounded state cache is not', () => {
  const d = tmp('m65-endur-t-'), L = { tmp: path.join(d, 'tmp'), data: path.join(d, 'data') }, work = path.join(L.tmp, MB.WORK_DIR_NAME);
  try {
    fs.mkdirSync(path.join(work, 'state-cache'), { recursive: true }); fs.mkdirSync(path.join(L.data, 'strategy-store', 'entries', 'k1'), { recursive: true });
    for (const k of ['tmp', 'trash', 'runs', 'leases']) fs.mkdirSync(path.join(L.data, 'strategy-store', k), { recursive: true });
    const key = 'a'.repeat(64) + '-20000-b2e68f567199245a4';
    fs.writeFileSync(path.join(work, 'state-cache', key + '.state'), 'x'); fs.writeFileSync(path.join(work, 'state-cache', key + '.json'), '{}');
    fs.writeFileSync(path.join(L.data, 'strategy-store', 'entries', 'k1', 'state.bin'), 'yy');
    let s = E.tempScan(L);
    assert.deepEqual(s.leftovers, []); assert.deepEqual(s.stateCache, { entries: 1, files: 2, bytes: 3 }); assert.equal(s.store.entries, 1);
    fs.mkdirSync(path.join(work, 'job-1-abc')); fs.writeFileSync(path.join(L.tmp, 'stray.txt'), 'z'); fs.mkdirSync(path.join(L.data, 'strategy-store', 'runs', 'run-1'));
    fs.mkdirSync(path.join(L.data, 'strategy-store', 'leases', 'k1')); fs.writeFileSync(path.join(L.data, 'strategy-store', 'leases', 'k1', '1-1-a'), '{}');
    fs.writeFileSync(path.join(work, 'state-cache', 'junk.tmp'), 'j');
    s = E.tempScan(L);
    assert.deepEqual(s.leftovers.sort(), ['data/strategy-store/leases/k1/1-1-a', 'data/strategy-store/runs/run-1', 'tmp/' + MB.WORK_DIR_NAME + '/job-1-abc', 'tmp/' + MB.WORK_DIR_NAME + '/state-cache/junk.tmp', 'tmp/stray.txt']);
    assert.equal(s.jobDirs, 1);
  } finally { rm(d); }
});

test('M6.5 endurance: the Linux /proc sampler (RSS, private, fds, threads) on this process and its child; the tool starts processes only through the bridge', { skip: process.platform === 'linux' ? false : 'Linux /proc' }, async () => {
  const me = E.procDetail(process.pid);
  assert.ok(me.rssMB > 10 && me.privateMB > 1 && me.fds >= 3 && me.threads >= 1, JSON.stringify(me));
  const ch = cp.spawn(process.execPath, ['-e', 'setTimeout(() => {}, 20000)'], { stdio: 'ignore' });
  try {
    await new Promise((r) => setTimeout(r, 300));
    const t = E.procTable(); assert.equal(t.get(process.pid).ppid, process.ppid); assert.ok(E.treeOf(t, process.pid).includes(ch.pid));
    assert.equal(E.procDetail(ch.pid).name, 'node');
  } finally { ch.kill('SIGKILL'); }
  const src = fs.readFileSync(TOOL, 'utf8');
  assert.ok(!/child_process/.test(src), 'no child_process: the service process, PowerShell and nvidia-smi start through MB.runProcess');
  assert.ok([...src].every((c) => c.charCodeAt(0) < 128), 'ASCII source');
  assert.ok(!/fake-engines|536fa4e000000001|536fbad000000002/.test(src), 'the broken engine is made at run time, not taken from the test fixtures');
});

test('M6.5 endurance: a REAL 2-minute run (Linux mwcli): every job kind as expected, no orphan, no temp file, trend rules recorded only', { skip: NO_ENGINE, timeout: 600000 }, async () => {
  const out = path.join(tmp('m65-endur-run-'), 'out');
  try {
    const r = await new Promise((resolve) => {
      const c = cp.spawn(process.execPath, [TOOL, '--duration', '2m', '--interval-s', '2', '--out', out, '--quiet', ...ENGINE.args], { stdio: ['ignore', 'pipe', 'pipe'] });
      let so = '', se = ''; c.stdout.on('data', (b) => { so += b; }); c.stderr.on('data', (b) => { se += b; });
      const k = setTimeout(() => c.kill('SIGKILL'), 540000); c.on('close', (code) => { clearTimeout(k); resolve({ code, so, se }); });
    });
    const j = JSON.parse(fs.readFileSync(path.join(out, 'judgement.json'), 'utf8')), run = JSON.parse(fs.readFileSync(path.join(out, 'run.json'), 'utf8'));
    assert.equal(r.code, 5, 'NOT JUDGED (exit 5): ' + r.se + ' ' + JSON.stringify(j.failing));
    assert.equal(j.verdict, 'NOT JUDGED'); assert.equal(j.interrupted, false); assert.ok(j.runMs >= 120000 && j.runMs < 600000, String(j.runMs));
    assert.equal(run.engine.identityVerified, true);
    for (const p of ['memory: service working set', 'memory: service private', 'fds of', 'threads of', 'per-job time drift']) { const x = rule(j, p); assert.equal(x.judged, false, p); assert.match(x.detail, /recorded, not judged/); }
    for (const p of ['no orphan', 'no temp file', 'every job', 'caches and the store']) assert.equal(rule(j, p).ok, true, p + ': ' + rule(j, p).detail + ' ' + JSON.stringify(j.jobs.unexpected.concat(j.orphans.findings, j.temp.findings, j.bounded)).slice(0, 2000));
    assert.deepEqual(j.jobs.kindsMissing, [], 'every job kind of the cycle ran');
    assert.ok(j.jobs.byKind['calc-cached'].outcomes['done:native-calculation'] >= 1);
    assert.ok(j.jobs.byKind['calc-cancel'].outcomes['cancelled:none:analysis-cancelled'] >= 1);
    assert.ok(j.jobs.byKind['engine-broken'].outcomes['verify:engine-not-runnable,analysis:none:engine-selected-rejected'] >= 1);
    assert.ok(j.jobs.byKind['train-interrupt'].outcomes['paused>completed>stored'] >= 1);
    // samples: the service process with every measure, engine children seen, the files are line-by-line JSON
    const S = fs.readFileSync(path.join(out, 'samples.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
    const h = S.find((s) => s.kind === 'periodic').host; for (const k of ['rssMB', 'privateMB', 'fds', 'threads', 'children']) assert.ok(Number.isFinite(h[k]), k);
    assert.ok(S.some((s) => s.engines.some((e) => /mwcli/.test(e.name) && e.rssMB > 0)), 'an engine child was sampled');
    assert.ok(S.filter((s) => s.kind === 'periodic').length >= 50, 'about one periodic sample every 2 s');
    assert.equal(S[S.length - 1].kind, 'end'); assert.equal(S[S.length - 1].serviceAliveAfterStop, false);
    assert.equal(S[S.length - 1].serviceStop, 'stopped', 'the stop answer is read (fix E-6)'); assert.equal(S[S.length - 1].serviceExit.exitCode, 0);
    assert.ok(j.runMs >= 120000 + 1000, 'the sampled span covers the duration (fix E-7): ' + j.runMs);
    for (const f of ['jobs.jsonl', 'host.log', 'events.jsonl', 'samples.jsonl']) assert.ok(fs.statSync(path.join(out, f)).size > 0, f);
    assert.ok(!fs.existsSync(run.tempRoot), 'the run temp folder is removed');
    // no process of the run is left anywhere (environment mark)
    const mark = Buffer.from('EIGHTMAX_ENDURANCE_MARK=' + run.runId + '\0'), left = [];
    for (const n of fs.readdirSync('/proc').filter((x) => /^\d+$/.test(x))) { try { if (fs.readFileSync('/proc/' + n + '/environ').includes(mark)) left.push(n); } catch (e) { /* not ours */ } }
    assert.deepEqual(left, []);
    for (const f of fs.readdirSync(out)) assert.ok(fs.statSync(path.join(out, f)).size < 50 * 1024 * 1024, f + ' is small (no state file in the results)');
  } finally { rm(path.dirname(out)); }
});

// a real run that is interrupted: start the harness in its own process group (as a terminal starts a command), wait for its first jobs
function startRun(out, extra) {
  const c = cp.spawn(process.execPath, [TOOL, '--duration', '1m', '--interval-s', '2', '--out', out, '--quiet', ...ENGINE.args, ...(extra || [])], { stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  let so = '', se = ''; c.stdout.on('data', (b) => { so += b; }); c.stderr.on('data', (b) => { se += b; });
  const closed = new Promise((resolve) => c.on('close', (code, sig) => resolve({ code, sig, so: () => so, se: () => se })));
  return { c, closed };
}
async function waitFor(pred, ms) { for (const until = Date.now() + ms; Date.now() < until;) { if (pred()) return true; await new Promise((r) => setTimeout(r, 200)); } return pred(); }
const jobLines = (out) => { try { return fs.readFileSync(path.join(out, 'jobs.jsonl'), 'utf8').split('\n').filter(Boolean).length; } catch (e) { return 0; } };
function marked(runId) {
  const mark = Buffer.from('EIGHTMAX_ENDURANCE_MARK=' + runId + '\0'), left = [];
  for (const n of fs.readdirSync('/proc').filter((x) => /^\d+$/.test(x))) { try { if (fs.readFileSync('/proc/' + n + '/environ').includes(mark)) left.push(n); } catch (e) { /* not ours */ } }
  return left;
}

test('M6.5 endurance (fix E-3): a KILLED harness leaves no process and no temp folder (the service watchdog cancels, stops and removes it)', { skip: NO_ENGINE, timeout: 300000 }, async () => {
  const out = path.join(tmp('m65-endur-kill-'), 'out'); let r = null;
  try {
    r = startRun(out);
    assert.ok(await waitFor(() => jobLines(out) >= 7, 150000), 'the run reached its training jobs');   // job 8 of the cycle is train-interrupt
    const run = JSON.parse(fs.readFileSync(path.join(out, 'run.json'), 'utf8'));
    assert.ok(fs.existsSync(run.tempRoot));
    process.kill(r.c.pid, 'SIGKILL'); await r.closed;
    assert.ok(await waitFor(() => marked(run.runId).length === 0 && !fs.existsSync(run.tempRoot), 40000), 'left: ' + marked(run.runId).join(',') + ' temp ' + fs.existsSync(run.tempRoot));
    assert.match(fs.readFileSync(path.join(out, 'host.log'), 'utf8'), /the harness is gone: stopping[\s\S]*temp folder removed/);
    // the files of the interrupted run are judged: FAIL (no end check), samples kept
    const jr = cp.spawnSync(process.execPath, [TOOL, '--judge', out], { encoding: 'utf8', timeout: 60000 });
    assert.equal(jr.status, 1); assert.match(jr.stdout, /verdict FAIL \(interrupted run\)/);
  } finally { if (r) { try { process.kill(-r.c.pid, 'SIGKILL'); } catch (e) { /* gone */ } } rm(path.dirname(out)); }
});

test('M6.5 endurance (fix E-4): Ctrl+C (SIGINT to the foreground process group) is a graceful stop: the service is not hit, the end check runs', { skip: NO_ENGINE, timeout: 300000 }, async () => {
  const out = path.join(tmp('m65-endur-int-'), 'out'); let r = null;
  try {
    r = startRun(out);
    assert.ok(await waitFor(() => jobLines(out) >= 4, 150000), 'the run started its jobs');
    const run = JSON.parse(fs.readFileSync(path.join(out, 'run.json'), 'utf8'));
    process.kill(-r.c.pid, 'SIGINT');   // what a terminal sends on Ctrl+C: the whole foreground process group
    const x = await r.closed;
    assert.equal(x.code, 5, 'NOT JUDGED (a short run), not FAIL: ' + x.se());
    const S = fs.readFileSync(path.join(out, 'samples.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)), end = S[S.length - 1];
    assert.equal(end.kind, 'end'); assert.equal(end.serviceStop, 'stopped'); assert.equal(end.serviceExit.exitCode, 0); assert.equal(end.serviceExit.signal, null);
    const ev = fs.readFileSync(path.join(out, 'events.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
    assert.equal(ev.filter((e) => e.event === 'stop-requested').length, 1); assert.equal(ev[ev.length - 1].event, 'end');
    const j = JSON.parse(fs.readFileSync(path.join(out, 'judgement.json'), 'utf8'));
    for (const p of ['no orphan', 'no temp file', 'every job', 'caches and the store']) assert.equal(rule(j, p).ok, true, p + ': ' + rule(j, p).detail + ' ' + JSON.stringify(j.jobs.unexpected.concat(j.orphans.findings, j.temp.findings)).slice(0, 1500));
    assert.deepEqual(marked(run.runId), []); assert.ok(!fs.existsSync(run.tempRoot));
  } finally { if (r) { try { process.kill(-r.c.pid, 'SIGKILL'); } catch (e) { /* gone */ } } rm(path.dirname(out)); }
});

// Windows CI endurance round 1 (run 49074434066): a host reply {ok: true, outcome: 'failed>failed'} was recorded ok: true, because the reply
// was merged after the judged fields. The judged fields now come last (jobRecord).
test('M6.5 E: a job record keeps the judgement - a reply with ok: true and the wrong outcome is NOT ok; ping and skipped are kept', () => {
  const base = { type: 'job', seq: 8, kind: 'train-interrupt', cycle: 0, startT: 1, endT: 2 };
  const bad = E.jobRecord(base, { ok: true, outcome: 'failed>failed', ms: 777 }, { expected: 'paused>completed>stored', ok: false, pingStatus: 200, settleMs: 5, ms: 777 });
  assert.equal(bad.ok, false); assert.equal(bad.hostOk, true); assert.equal(bad.outcome, 'failed>failed'); assert.equal(bad.expected, 'paused>completed>stored'); assert.equal(bad.kind, 'train-interrupt');
  const good = E.jobRecord(base, { ok: true, outcome: 'paused>completed>stored' }, { expected: 'paused>completed>stored', ok: true, pingStatus: 200, settleMs: 5, ms: 1 });
  assert.equal(good.ok, true);
  const noPing = E.jobRecord(base, { outcome: 'x' }, { expected: 'x', ok: true, pingStatus: 0, settleMs: 5, ms: 1 });
  assert.equal(noPing.ok, false); assert.equal(noPing.pingAfter, false); assert.equal(noPing.hostOk, null);
  const skipped = E.jobRecord(base, { skipped: true, outcome: 'skipped' }, { expected: 'x', ok: null, pingStatus: 200, settleMs: 5, ms: 1 });
  assert.equal(skipped.ok, null); assert.equal(skipped.skipped, true);
  // a reply cannot overwrite the job identity's judged fields either
  const forged = E.jobRecord(base, { ok: true, expected: 'forged', pingAfter: true, outcome: 'y' }, { expected: 'x', ok: false, pingStatus: 500, settleMs: 5, ms: 1 });
  assert.equal(forged.ok, false); assert.equal(forged.expected, 'x'); assert.equal(forged.pingAfter, false);
});

// Windows CI endurance round 1: judgement.json had both 'rules' and 'RULES'; Windows PowerShell 5.1 (ConvertFrom-Json) refuses keys that
// differ only in case (DuplicateKeysInJsonString), so the CI step could not read the judgement. No two keys of a judgement may do that.
test('M6.5 E: judgement.json has no two keys that differ only in case (Windows PowerShell 5.1 ConvertFrom-Json)', () => {
  const j = E.judge({ durationMs: 60000, platform: 'linux', startedAt: 0 }, [], [], []);
  const dup = []; const walk = (o, p) => { if (o && typeof o === 'object' && !Array.isArray(o)) { const seen = new Map(); for (const k of Object.keys(o)) { const l = k.toLowerCase(); if (seen.has(l)) dup.push(p + ':' + seen.get(l) + '/' + k); seen.set(l, k); walk(o[k], p + '/' + k); } } else if (Array.isArray(o)) o.forEach((v, i) => walk(v, p + '[' + i + ']')); };
  walk(j, ''); assert.deepEqual(dup, []); assert.ok(j.criteria && j.criteria.minJudgedRunMs === E.RULES.minJudgedRunMs);
});
