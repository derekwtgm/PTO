'use strict';
// 0.37.0 Milestone 6.3: the Milestone 6.3 runner and launcher. Every Milestone 6.2 option keeps its invocation (H, J, K, L, M: the same
// workloads, durations and limits); the new choices are P (capacity: 1, 2, 5, 8 and 10 tables of the four formats), R (endurance), S (the
// one-table workloads for 60 minutes: with L and M the 10, 20 and 60-minute comparison) and V (the target display, 3840 x 2160 at 125 %,
// which must be the display Windows reports before anything is played). The targeted part runs the Milestone 6.3 regressions first.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process');
const ROOT = path.join(__dirname, '..'), M63 = require('../tools/m63-0370-tests.cjs'), M62 = require('../tools/m62-0370-tests.cjs'), CAP = require('../tools/capacity-0370m63.cjs');
const val = (a, k) => a[a.indexOf(k) + 1];

test('M6.3 options H, J, K, L and M are unchanged: every sustained invocation is exactly the Milestone 6.2 one; the Node flags of the harness too', () => {
  for (const f of ['tournament-8max', 'tournament-6max', 'cash-6max', 'cash-8max']) for (const n of [1, 2, 5, 8]) for (const m of [2, 10, 20, 30, 60]) assert.deepEqual(M63.sustainedArgs(f, n, m), M62.sustainedArgs(f, n, m), f + ' ' + n + ' x ' + m);
  for (const n of [1, 2, 5, 8]) assert.deepEqual(M63.CASH_MIN_HANDS[n], M62.CASH_MIN_HANDS[n], 'cash minimum hands for ' + n + ' table(s) unchanged');
  assert.equal(M62.CASH_MIN_HANDS[10], undefined); assert.deepEqual(M63.CASH_MIN_HANDS[10], M63.CASH_MIN_HANDS[8], 'ten tables (option P only): the eight-table minimum');
  assert.deepEqual([...M63.HARNESS_NODE_FLAGS], [...M62.HARNESS_NODE_FLAGS]);
  const src = fs.readFileSync(path.join(ROOT, 'tools', 'm63-0370-tests.cjs'), 'utf8');
  assert.match(src, /const min = o\.minutes \|\| 10, formats = o\.tableFormat \? \[o\.tableFormat\] : \['tournament-8max', 'cash-6max'\]/, 'memory1: the two one-table workloads of option H');
  assert.match(src, /runs\.push\(gameplay\('memory1-' \+ f \+ '-1-table-' \+ min \+ 'min', sustainedArgs\(f, 1, min\)/, 'memory1: one table, the option H invocation');
  assert.match(src, /n >= 8 \? 'tournament-8max' : 'tournament-6max'/, 'heavy unchanged'); assert.match(src, /const min = o\.minutes \|\| 20, runs = \[gameplay\('memory-tournament-8max-2-tables-'/, 'memory (option J) unchanged');
  assert.match(src, /w\.serialized === true && w\.count > 0 && w\.failed === 0 && w\.notApplied === 0/, 'targeted: every window change serialized and applied');
});

test('M6.3 runner: modes (capacity, endurance, display added), release record, Milestone 6.3 suites first in targeted, earlier regressions kept, refusals before anything runs', () => {
  assert.deepEqual(Object.keys(M63.MODES).sort(), ['all', 'capacity', 'display', 'endurance', 'faults', 'heavy', 'memory', 'memory1', 'performance', 'regression', 'safety', 'startup', 'state', 'sustained', 'targeted', 'windows'].sort());
  assert.deepEqual(M63.MODES.all, M62.MODES.all, 'everything: the same parts as Milestone 6.2 (the long Windows parts stay separate)');
  assert.equal(M63.RELEASE_FILE, 'release-0370-m63.json');
  for (const f of [...M63.TARGETED, ...M63.RELEASE_TESTS]) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
  assert.deepEqual(M63.TARGETED.slice(0, 5), ['tests/m63-runner-0370.test.cjs', 'tests/confirmation-journal-0370m63.test.cjs', 'tests/memory-judgement-0370m63.test.cjs', 'tests/raw-transport-0370m63.test.cjs', 'tests/capture-scenarios-0370m63.test.cjs'], 'the Milestone 6.3 regressions run first');
  for (const f of M62.TARGETED) assert.ok(M63.TARGETED.includes(f), 'the Milestone 6.2 and 6.1 regressions still run: ' + f);
  // the whole-log cross-check of a long-lived window (development run 47888449702, m63-c6-1x60) and the log bound it relies on
  for (const f of ['tests/action-log-0370m63.test.cjs', 'tests/dealer-record-0370m63.test.cjs', 'tests/fixture-buffers-0370m63.test.cjs', 'tests/cross-check-0370m6.test.cjs', 'tests/log-compaction-0370m62.test.cjs']) assert.ok(M63.TARGETED.includes(f), f);
  assert.equal(new Set(M63.TARGETED).size, M63.TARGETED.length, 'no suite twice');
  for (const f of ['tests/release-0370m63.test.cjs', 'tests/release-0370m62.test.cjs', 'tests/release-0370m61.test.cjs', 'tests/release-0370m6.test.cjs']) assert.ok(M63.REGRESSION.includes(f), f);
  const run = (...a) => cp.spawnSync(process.execPath, [path.join(ROOT, 'tools', 'm63-0370-tests.cjs'), ...a], { encoding: 'utf8', env: { ...process.env, EIGHTMAX_MOUSE_SPEED: '' } });
  let r = run('--mode', 'bogus'); assert.equal(r.status, 2); assert.match(r.stderr, /Unknown mode bogus/);
  r = run('--mode', 'capacity', '--tables', '1,11'); assert.equal(r.status, 2); assert.match(r.stderr, /--tables must be a list of 1 to 10/);
  r = run('--mode', 'display', '--display-target', '4k'); assert.equal(r.status, 2); assert.match(r.stderr, /--display-target must be WIDTHxHEIGHT@SCALE/);
  r = run('--mode', 'endurance', '--minutes', '241'); assert.equal(r.status, 2); assert.match(r.stderr, /--minutes must be 1 to 240/);
  const src = fs.readFileSync(path.join(ROOT, 'tools', 'm63-0370-tests.cjs'), 'utf8');
  assert.match(src, /'Milestone0\.37\.0-M6\.3-'/); assert.match(src, /last-0370m63-run\.txt/); assert.match(src, /format: 'eightmax-0370m63-test-results'/);
  assert.match(src, /part === 'capacity' \|\| part === 'endurance' \|\| part === 'display'\) \{\n\s+if \(process\.platform !== 'win32'\) \{ res\.parts\[part\] = \{ ok: true, notRun: true/, 'the new parts need real windows: NOT RUN elsewhere, never a pass');
});

test('M6.3 capacity and endurance: 1 to 10 tables, four formats, every fault kind fits even a 5-minute run, cash plays the whole run with the CI minimum hands', () => {
  assert.deepEqual([...M63.CAPACITY.tables], [1, 2, 5, 8, 10]); assert.deepEqual([...M63.CAPACITY.formats], ['tournament-6max', 'tournament-8max', 'cash-6max', 'cash-8max']); assert.equal(M63.CAPACITY.minutes, 5);
  assert.deepEqual({ ...M63.ENDURANCE }, { format: 'tournament-8max', tables: 1, minutes: 120 });
  // the harness spreads the requested fault kinds over the run when no interval is given: one every max(10, run / (kinds + 1)) seconds
  const ga = fs.readFileSync(path.join(ROOT, 'tools', 'gameplay-acceptance-0362m3.cjs'), 'utf8');
  assert.ok(ga.includes("const spreadFaults = (secs) => Math.max(10, Math.round(secs / ((FAULT_KINDS ? FAULT_KINDS.length : 0) + 1)));"), 'the harness fault spread');
  assert.ok(ga.includes("const FAULT_KINDS = arg('faults', '') === 'all' ? ['close-reopen', 'estop', 'minimize', 'move-resize', 'focus-loss', 'host-outage']"), 'six fault kinds');
  for (const f of M63.CAPACITY.formats) for (const n of [...M63.CAPACITY.tables, 3]) for (const m of [5, 15, 120]) {
    const a = M63.capacityArgs(f, n, m);
    assert.ok(!a.includes('--fault-every-s'), 'no fixed interval: the harness spreads the faults'); assert.equal(val(a, '--faults'), 'all'); assert.equal(val(a, '--format'), f); assert.equal(val(a, '--tables'), String(n));
    const secs = m * 60, every = Math.max(10, Math.round(secs / 7)); assert.ok(every * 6 < secs, f + ' ' + n + ' x ' + m + ': six faults fit (' + every + ' s apart)');
    if (f.startsWith('cash')) { assert.equal(val(a, '--suite'), 'cash'); assert.ok(a.includes('--full-duration')); assert.equal(val(a, '--max-minutes'), String(m)); assert.equal(val(a, '--hands'), String(M63.cashMinHands(n, m))); }
    else { assert.equal(val(a, '--suite'), n >= 5 ? 'sustained' : 'stability'); assert.equal(val(a, '--seconds'), String(secs)); }
  }
  // option H's own invocation would leave a 5-minute run short of fault kinds (one every 60 s at least): capacity does not use it
  assert.equal(val(M63.sustainedArgs('tournament-8max', 2, 5), '--fault-every-s'), '60');
  // ten tables: the eight-table minimum. Final run 47927965823 (option P, 5 minutes per run): the one-table rate times ten asked for 20
  // hands; five and eight tables completed 19 and 19 (cash 6-max), 17 and 15 (cash 8-max) with the same one mouse, ten tables 19 and 12
  for (const m of [5, 15, 30, 120]) assert.equal(M63.cashMinHands(10, m), M63.cashMinHands(8, m), 'ten tables x ' + m + ' min: as eight tables');
  assert.equal(M63.cashMinHands(10, 5), 7); assert.equal(M63.cashMinHands(10, 15), 20); assert.equal(M63.cashMinHands(10, 30), 40, 'ten tables, 30 minutes: 40, as before');
  assert.equal(M63.cashMinHands(8, 15), 20); assert.equal(M63.cashMinHands(5, 15), 15); assert.equal(M63.cashMinHands(8, 5), 7); assert.equal(M63.cashMinHands(5, 5), 5);
  assert.equal(M63.cashMinHands(3, 10), 12, 'a table count without an entry keeps the fallback'); assert.equal(M63.cashMinHands(1, 10), 4); assert.equal(M63.cashMinHands(2, 10), 8);
});

test('M6.3 run time limit: a run planned for longer than the part limit gets 1.25 times its planned minutes plus 15 (option R, 120 minutes, was stopped after 45 in Windows CI run 47913764494); every shorter run keeps the part limit', () => {
  const o = { partTimeoutMin: 45 };
  // the planned minutes come from the run's own arguments: --max-minutes (cash), --seconds (tournaments); a run without either keeps the part limit
  assert.equal(M63.plannedMinutesOf(M63.capacityArgs('tournament-8max', 1, 120)), 120); assert.equal(M63.plannedMinutesOf(M63.capacityArgs('cash-8max', 1, 120)), 120);
  assert.equal(M63.plannedMinutesOf(M63.sustainedArgs('tournament-8max', 1, 60)), 60); assert.equal(M63.plannedMinutesOf(M63.sustainedArgs('cash-6max', 1, 60)), 60);
  assert.equal(M63.plannedMinutesOf(['--suite', 'stability', '--seconds', '90']), 1.5); assert.equal(M63.plannedMinutesOf(['--suite', 'stability']), null); assert.equal(M63.plannedMinutesOf(['--seconds', 'x']), null);
  assert.equal(M63.runLimitMin(o, null), 45, 'no planned length: the part limit');
  // option R (endurance 120 min), option S (60 min), option K (30 min), options J and M (20 min), options H, L, V (10 min), P (5 min), the fake-desktop parts
  assert.equal(M63.runLimitMin(o, 120), 165); assert.equal(M63.runLimitMin(o, 60), 90); assert.equal(M63.runLimitMin(o, 30), 53);
  for (const m of [20, 10, 5, 3, 2, 1.5, 1]) assert.equal(M63.runLimitMin(o, m), 45, m + ' min: the part limit as in Milestone 6.2');
  // never shorter than the run it guards, with room for start and end (CI runs took 1.00 to 1.01 times their planned minutes); a larger
  // --part-timeout-min is kept
  for (let m = 1; m <= 240; m++) { assert.ok(M63.runLimitMin(o, m) >= m * 1.25 + 15 || M63.runLimitMin(o, m) === 45, String(m)); assert.ok(M63.runLimitMin(o, m) > m + 10, String(m)); }
  assert.equal(M63.runLimitMin({ partTimeoutMin: 200 }, 120), 200);
  const src = fs.readFileSync(path.join(ROOT, 'tools', 'm63-0370-tests.cjs'), 'utf8');
  assert.match(src, /partTimeoutMin: 45, displayTarget/, 'the part limit is unchanged');
  assert.match(src, /const lim = runLimitMin\(o, plannedMinutesOf\(extra\)\);/, 'every gameplay run gets its limit from its own arguments');
  assert.match(src, /r = runChildToFile\(argv, o, lim \* 60000, logFile\);/, 'the child is stopped at that limit');
  assert.match(src, /ok = !r\.timedOut && r\.status === 0/, 'a run stopped by the limit is never a pass');
});

test('M6.3 display check (option V): only the target display plays; another display, or none reported, is refused with the reason and is not a pass', () => {
  const T = M63.DISPLAY_TARGET; assert.deepEqual({ ...T }, { width: 3840, height: 2160, scalePercent: 125 });
  assert.deepEqual({ ...M63.parseDisplayTarget('2560x1440@150') }, { width: 2560, height: 1440, scalePercent: 150 }); assert.equal(M63.parseDisplayTarget('3840x2160'), null); assert.equal(M63.parseDisplayTarget('x@'), null);
  const disp = (w, h, s, sys = 120, more = []) => ({ reported: true, systemDpi: sys, monitors: [{ device: '\\\\.\\DISPLAY1', primary: true, width: w, height: h, scalePercent: s }, ...more] });
  let m = M63.displayMatches(disp(3840, 2160, 125), T); assert.equal(m.ok, true, m.reason); assert.match(m.reason, /3840 x 2160 at 125 %, the target/); assert.doesNotMatch(m.reason, /system DPI/);
  m = M63.displayMatches(disp(3840, 2160, 125, 96), T); assert.equal(m.ok, true); assert.match(m.reason, /system DPI 96 \(100 %\)/, 'scaling changed without signing out: said, not hidden');
  m = M63.displayMatches(disp(3840, 2160, 150), T); assert.equal(m.ok, false); assert.match(m.reason, /not the target 3840 x 2160 at 125 %/);
  m = M63.displayMatches(disp(1920, 1080, 125), T); assert.equal(m.ok, false);
  m = M63.displayMatches({ reported: true, monitors: [{ primary: false, width: 3840, height: 2160, scalePercent: 125 }, { primary: true, width: 1920, height: 1080, scalePercent: 100 }] }, T); assert.equal(m.ok, false, 'the primary monitor is judged: the tables open there');
  m = M63.displayMatches({ reported: false, reason: 'not Windows' }, T); assert.equal(m.ok, false); assert.match(m.reason, /not reported \(not Windows\)/);
  const src = fs.readFileSync(path.join(ROOT, 'tools', 'm63-0370-tests.cjs'), 'utf8');
  assert.match(src, /return \{ ok: false, runs: \[\], display: m\.reason, displayMatch: m, note: 'the display did not match the target; nothing was played' \}/);
  assert.match(src, /for \(const \[f, n\] of \[\['tournament-8max', 1\], \['cash-6max', 1\], \['tournament-8max', 2\]\]\)/, 'the one-table workloads of option H (failed at 4K in Milestone 6.2) and a two-table tournament');
  assert.match(src, /sawIt = !!\(mon && mon\.bounds && mon\.bounds\.w === t\.width && mon\.bounds\.h === t\.height && Math\.round\(\(mon\.dpiScale \|\| 0\) \* 100\) === t\.scalePercent\)/, 'the Workbench host must report the same monitor');
});

test('M6.3 startup: the Milestone 6.3 repairs are checked and present in this tree; the Milestone 6.2 check is kept', () => {
  const checks = M63.startupChecks({ mouseInfo: { name: 'Normal', maxSpeed: 1200, maxAccel: 9000 } });
  const c63 = checks.find((c) => /Milestone 6\.3 repairs are present/.test(c.name)); assert.ok(c63, 'check present'); assert.equal(c63.ok, true, c63.detail);
  assert.ok(checks.some((c) => /Milestone 6\.2 repairs are present/.test(c.name)), 'the Milestone 6.2 check is kept');
  assert.ok(checks.find((c) => /no solver connected/.test(c.name)), 'solver check kept');
});

test('M6.3 capacity summary (tools/capacity-0370m63.cjs): actions per table per minute, latency, CPU and memory by role from the report and its raw samples; measurement only', () => {
  const MB = 2 ** 20, S = [], node = [];
  for (let t = 0; t <= 660000; t += 5000) {
    S.push({ rel: t, cpuPct: 20 + (t % 30000 === 0 ? 30 : 0), freeMB: 9000 - t / 100000, totalMB: 16384, cores: 4, procs: [{ name: 'node', id: 10, cpuS: t / 1000 * 0.25, ws: 150 * MB, priv: 140 * MB }, { name: 'EightMaxTestTable', id: 20, cpuS: t / 1000 * 0.1, ws: 60 * MB, priv: 50 * MB }] });
    node.push({ t, rssMB: 150, heapMB: 40 });
  }
  const raw = { samples: S, node, harnessPid: 10, intervalMs: 5000, roles: [[10, 'gameplay harness'], [20, 'simulator table 1 window (fx-1)']] };
  const report = { scenarios: [{ id: 'S2', status: 'pass', checks: [{ name: 'a', pass: true }, { name: 'every captured frame was returned to the frame pool when the tables were stopped', pass: true, detail: { outstanding: 0, acquired: 9, released: 9 } }],
    metrics: { tables: 2, actionsConfirmed: 1100, actionsAttempted: 1104, completedHands: 80, outcomes: { confirmed: 1100, 'safety-refusal': 4 }, hostCommunicationFailures: 0, measurements: { seconds: 660, actionLatencyMs: { p50: 600.12, p95: 1900.5, max: 4000 }, schedulingDelayMs: { p50: 30, p95: 900, max: 2000 }, confirmationMs: { p50: 20, p95: 50, max: 90 } },
      m63: { confirmedBy: { 'state+journal': 1100 }, confirmedAfterHandEnd: 2, lateEvidence: { 'not-applied': 1 }, unaccountedInputs: 0, stateJournalDisagreements: 0, frameStamp: { seen: true, tornFrames: 0, damaged: 0, missing: 0 }, transport: { raw: true, rawFrames: 5000, fallbacks: [] } } } }] };
  const row = CAP.summarizeRun(report, raw, 'synthetic');
  assert.equal(row.status, 'pass'); assert.equal(row.tables, 2); assert.equal(row.minutes, 11); assert.equal(row.actionsPerTablePerMinute, 50);
  assert.deepEqual(row.latencyMs.action, { p50: 600.1, p95: 1900.5, max: 4000 });
  assert.equal(row.cpuMachinePercent.cores, 4); assert.equal(row.cpuMachinePercent.max, 50); assert.equal(row.memoryMachineMB.freeMin, 9000 - 6.6);
  assert.equal(row.byRole['gameplay harness'].cpuPercentOfOneCore, 25); assert.equal(row.byRole['simulator table window'].cpuPercentOfOneCore, 10); assert.equal(row.byRole['simulator table window'].workingSetMB, 60);
  assert.equal(row.memoryJudgement.ok, true); assert.ok(row.memoryJudgement.judged >= 1); assert.equal(row.memoryJudgement.harness.growthMB, 0);
  assert.deepEqual(row.framePool, { pass: true, outstanding: 0, acquired: 9, released: 9 }); assert.equal(row.m63.confirmedAfterHandEnd, 2); assert.deepEqual(row.m63.lateEvidence, { 'not-applied': 1 });
  const lines = CAP.lines([row]).join('\n'); assert.match(lines, /50 per table per minute/); assert.match(lines, /every judged process within the limits/); assert.match(lines, /late journal evidence not-applied 1/); assert.match(lines, /every frame returned/);
  // a run without raw samples (the in-process fixture) is summarised without resources, never with invented ones
  const noRaw = CAP.summarizeRun(report, null, 'fixture'); assert.equal(noRaw.cpuMachinePercent, undefined); assert.equal(noRaw.memoryJudgement, undefined);
  // the format of a run is its table format (the capacity comparison of option P printed the report's own format name)
  assert.equal(CAP.summarizeRun({ ...report, format: 'eightmax-m3-gameplay-acceptance', tableFormat: 'cash-8max' }, null, 'f').format, 'cash-8max');
  assert.equal(CAP.summarizeRun({ ...report, format: 'eightmax-m3-gameplay-acceptance' }, null, 'f').format, 'eightmax-m3-gameplay-acceptance', 'no table format: the report format');
});

test('M6.3 capacity summary by role: processes that follow one another are not added up (peak working set at one moment, CPU over the run; final run 47904944269 printed 11 tournament windows as 501 MB)', () => {
  // 0..600 s, one sample every 5 s. Table windows one after another (a tournament that ends, the close / reopen fault): 21 from 0 to
  // 195 s, 22 from 200 to 395 s, 23 from 400 to 600 s, each 50 MB and 0.3 s of CPU per second; 24 overlaps 22 from 300 to 310 s
  // (45 MB). The harness (10) runs through the run at 0.25 s per second.
  const MB = 2 ** 20, S = [], node = [], win = [[21, 0, 195000, 50], [22, 200000, 395000, 50], [23, 400000, 600000, 50], [24, 300000, 310000, 45]];
  for (let t = 0; t <= 600000; t += 5000) {
    const procs = [{ name: 'node', id: 10, cpuS: t / 1000 * 0.25, ws: 150 * MB, priv: 140 * MB }];
    for (const [id, a, b, ws] of win) if (t >= a && t <= b) procs.push({ name: 'EightMaxTestTable', id, cpuS: (t - a) / 1000 * 0.3, ws: ws * MB, priv: (ws - 10) * MB });
    S.push({ rel: t, cpuPct: 20, freeMB: 9000, totalMB: 16384, cores: 4, procs }); node.push({ t, rssMB: 150, heapMB: 40 });
  }
  const roles = [[10, 'gameplay harness'], [21, 'simulator table 1 window (fx-1)'], [22, 'simulator table 1 window (fx-1)'], [23, 'simulator table 1 window (fx-1)'], [24, 'simulator table 1 window (fx-1)']];
  const report = { scenarios: [{ id: 'S1', status: 'pass', checks: [], metrics: { tables: 1, actionsConfirmed: 500, actionsAttempted: 500, measurements: { seconds: 600 } } }] };
  const row = CAP.summarizeRun(report, { samples: S, node, harnessPid: 10, intervalMs: 5000, roles }, 'sequential'), w = row.byRole['simulator table window'];
  assert.equal(w.processes, 4); assert.equal(w.atOnce, 2);
  assert.equal(w.workingSetMB, 95, 'peak at one moment: 22 and 24 together (50 + 45), never 50 + 50 + 50 + 45 = 195');
  assert.equal(w.privateMB, 75);
  assert.equal(w.cpuSeconds, 180); assert.equal(w.cpuPercentOfOneCore, 30, '(58.5 + 58.5 + 60 + 3) s over 600 s, not 30 + 30 + 30 + 30 = 120 % of rates over different lifetimes');
  assert.equal(row.byRole['gameplay harness'].cpuPercentOfOneCore, 25); assert.equal(row.byRole['gameplay harness'].workingSetMB, 150); assert.equal(row.byRole['gameplay harness'].atOnce, 1);
  const text = CAP.lines([row]).join('\n');
  assert.match(text, /by role \(CPU % of one core over the run, peak working set MB at one moment\): gameplay harness 25 % 150 MB; simulator table window 30 % 95 MB \(4 processes over the run, at most 2 at once\)/);
  // a run too short to give a rate prints none rather than an invented one
  const short = CAP.summarizeRun(report, { samples: S.slice(0, 3), node: node.slice(0, 3), harnessPid: 10, intervalMs: 5000, roles }, 'short');
  assert.equal(short.byRole['gameplay harness'].cpuPercentOfOneCore, null); assert.match(CAP.lines([short]).join('\n'), /gameplay harness - % 150 MB/);
});

test('M6.3 launcher: ASCII with CRLF; A to M, T and I as Milestone 6.2; P capacity, R endurance, S 60-minute one-table memory, V display; through the Milestone 6.3 runner', () => {
  const b = fs.readFileSync(path.join(ROOT, 'RUN-0370-MILESTONE6.3-TESTS.cmd')); assert.ok([...b].every((c) => c < 128), 'ASCII'); const s = b.toString('latin1');
  assert.ok(!/[^\r]\n/.test(s), 'CRLF line ends');
  for (const [k, m] of [['A', 'startup'], ['B', 'safety'], ['C', 'state'], ['D', 'faults'], ['E', 'performance'], ['F', 'regression'], ['G', 'windows'], ['H', 'sustained'], ['I', 'all'], ['J', 'memory'], ['K', 'heavy'], ['L', 'memory1'], ['M', 'memory1'], ['P', 'capacity'], ['R', 'endurance'], ['S', 'memory1'], ['T', 'targeted'], ['V', 'display']]) assert.ok(s.includes('if /i "%EM_KEY%"=="' + k + '" set "EM_MODE=' + m + '"'), k + ' -> ' + m);
  assert.ok(s.includes('if /i "%EM_KEY%"=="M" set "EM_MINUTES=20"'), 'M: 20 minutes'); assert.ok(s.includes('if /i "%EM_KEY%"=="S" set "EM_MINUTES=60"'), 'S: 60 minutes');
  assert.ok(s.includes(':have_key\r\nset "EM_MODE="\r\nset "EM_MINUTES="\r\n'), 'EM_MINUTES is cleared for every choice (never inherited from a previous choice or the environment)');
  assert.ok(s.includes('choice /c ABCDEFGHIJKLMPRSTVQ'));
  const order = 'ABCDEFGHIJKLMPRSTVQ'; for (let i = 0; i < order.length; i++) assert.ok(s.includes('if "%EM_K%"=="' + (i + 1) + '" set "EM_KEY=' + order[i] + '"'), 'choice ' + (i + 1) + ' -> ' + order[i]);
  assert.ok(s.includes('"%EM_NODE%" "%EM_APP%\\tools\\m63-0370-tests.cjs" --mode %EM_MODE% --out "%EM_OUTROOT%"'));
  assert.ok(s.includes('"%EM_NODE%" "%EM_APP%\\tools\\m63-0370-tests.cjs" --mode %EM_MODE% --minutes %EM_MINUTES% --out "%EM_OUTROOT%"'));
  assert.ok(s.includes('last-0370m63-run.txt')); assert.ok(s.includes('if not defined EM_INTERACTIVE set "EM_KEY=I"'), 'non-interactive default: I');
  for (const f of ['tools\\m63-0370-tests.cjs', 'tools\\capacity-0370m63.cjs', 'desktop\\bin\\EightMaxCapture.exe', 'src\\frame-stamp.js']) assert.ok(s.includes('"' + f + '"'), 'the launcher checks that ' + f + ' is present');
  assert.ok(s.includes('125 %% scaling'), 'a percent sign in an echo is doubled'); assert.ok(!/%~[^0-9fdpnxsatz]/i.test(s.replace(/%~[0-9]/g, '').replace(/%%~F/g, '')), 'no stray %~ in the file');
});
