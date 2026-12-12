'use strict';
// 0.37.0 Milestone 6.3: release wiring - the release record (the desktop host and the capture tool rebuilt ON WINDOWS from the shipped
// sources with their CI build record, because both compile desktop/CaptureService.cs, which gained the raw frame route; every other
// executable byte-identical to Milestone 6.2; EightMax 5.1 and the embedded rules engine unchanged; no solver connected), the version
// strings, the capture / confirmation / memory-judgement changes the record states (and the code has), the acceptance limits (unchanged),
// the host connection rules (unchanged) and the documents. The launcher and the runner are checked by tests/m63-runner-0370.test.cjs.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const ROOT = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8'), sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, f))).digest('hex');
const json = (f) => JSON.parse(read(f).replace(/^﻿/, ''));
const REBUILT = ['desktop/bin/EightMaxWorkbench.exe', 'desktop/bin/EightMaxCapture.exe'];
const NOT_SHIPPED = ['desktop/bin/EightMaxInput.exe', 'desktop/bin/EightMaxTestTable.exe'];   // the build script builds them too; sources unchanged, the 6.2 binaries stay
const M62_ZIP = '2cc004723445d39b213f8c5c816a3f29ac9a0cc112e8aeca4366cc6be45aefed', MWCLI = 'b3e675bfe2ae231e7d637de07886af6b511905d5225db96fe12ce2c3ccab2f72';
const BUILD = 'evidence/0.37.0-m63/build/m63-build.json', BUILD_CI = 'evidence/0.37.0-m63/build/build-evidence-ci.json';

test('release record: the desktop host and the capture tool rebuilt on Windows from the shipped sources (CI build record), the others identical to Milestone 6.2', () => {
  const r = json('release-0370-m63.json'), m62 = json('release-0370-m62.json'), b = json(BUILD), bci = json(BUILD_CI), ev = json('evidence/build-evidence.json');
  assert.equal(r.release, '0.37.0 Milestone 6.3'); assert.equal(r.applicationVersionString, '0.37.0'); assert.equal(r.windowsBinariesRebuilt, true); assert.equal(r.releaseCandidate, undefined);
  assert.deepEqual(Object.keys(r.rebuiltExecutables).sort(), [...REBUILT].sort()); assert.deepEqual([...b.shippedFromThisBuild].sort(), [...REBUILT].sort());
  assert.deepEqual(Object.keys(r.executables).sort(), Object.keys(m62.executables).sort(), 'the same seven executables');
  assert.match(b.buildHost, /^Windows/); assert.equal(b.format, 'eightmax-0370m63-build'); assert.equal(String(bci.ci.runId), String(b.ci.runId));
  // the build found exactly the two changed sources, and they are changed since the Milestone 6.2 build
  const m62b = json('evidence/0.37.0-m62/build/m62-build.json');
  assert.deepEqual([...b.changedSources].sort(), ['desktop/CaptureService.cs', 'desktop/DesktopHost.cs']);
  for (const s of b.changedSources) assert.notEqual(sha(s), m62b.sourceHashes[s], s + ' changed since Milestone 6.2');
  const later = require('./release-chain.cjs').laterRebuilds('release-0370-m63.json');
  for (const [k, v] of Object.entries(r.executables)) {
    if (later[k]) { assert.equal(later[k].replaces, v.sha256, k + ': the later rebuild (' + later[k].milestone + ') replaced exactly the Milestone 6.3 binary'); continue; }
    assert.equal(v.sha256, sha(k), k + ' is the recorded file'); assert.equal(v.milestone62Sha256, m62.executables[k].sha256, k);
    if (!REBUILT.includes(k)) { assert.equal(v.rebuiltForMilestone63, false); assert.equal(sha(k), m62.executables[k].sha256, k + ' unchanged since Milestone 6.2'); continue; }
    const rb = r.rebuiltExecutables[k], e = ev.outputs[k];
    assert.equal(v.rebuiltForMilestone63, true); assert.notEqual(sha(k), m62.executables[k].sha256, k + ' was rebuilt');
    assert.equal(rb.replaces, m62.executables[k].sha256, k + ' replaces exactly the Milestone 6.2 binary'); assert.equal(rb.sha256, sha(k));
    assert.equal(b.executables[k].sha256, sha(k), k + ' is the binary the Windows CI build produced'); assert.equal(b.executables[k].rebuilt, true); assert.equal(b.executables[k].m62Sha256, m62.executables[k].sha256);
    assert.equal(String(rb.ciRun), String(b.ci.runId)); assert.equal(rb.fileVersion, b.executables[k].fileVersion);
    assert.equal(e.sha256, sha(k)); assert.equal(e.crossCompiled, false); assert.match(e.compiler, /Visual C# Compiler version 4\.8/);
    assert.equal(e.rebuiltIn.milestone, '0.37.0-milestone-6.3'); assert.equal(String(e.rebuiltIn.ci.runId), String(b.ci.runId)); assert.equal(bci.outputs[k].sha256, sha(k));
    assert.deepEqual(Object.keys(e.sourceHashes).sort(), [...rb.sources].sort(), k + ' sources'); assert.ok(rb.sources.includes('desktop/CaptureService.cs'), k + ' compiles the capture service');
    for (const [s, h] of Object.entries(e.sourceHashes)) { assert.equal(sha(s), h, s + ' is the source the Windows build compiled'); assert.equal(bci.outputs[k].sourceHashes[s], h, s); }
  }
  // the driver and the test table: the CI build compiled them from the sources on disk and found them unchanged; their Milestone 6.2 binaries ship
  for (const k of NOT_SHIPPED) {
    if (later[k]) continue;
    assert.equal(b.executables[k].rebuilt, false, k); assert.deepEqual(b.executables[k].changedSources, [], k); assert.equal(sha(k), m62.executables[k].sha256, k);
    for (const [s, h] of Object.entries(bci.outputs[k].sourceHashes)) { assert.equal(sha(s), h, s + ' unchanged'); assert.equal(ev.outputs[k].sourceHashes[s], h, s + ' is the source of the shipped Milestone 6.2 binary'); }
  }
  assert.equal(b.executables['desktop/bin/EightMaxWorkbench.exe'].fileVersion, '0.37.0.9'); assert.equal(b.executables['desktop/bin/EightMaxWorkbench.exe'].productVersion, '0.37.0-m6.3');
  assert.equal(b.executables['desktop/bin/EightMaxCapture.exe'].fileVersion, '0.35.0.0'); assert.equal(JSON.parse(b.executables['desktop/bin/EightMaxCapture.exe'].versionOutput).version, '0.35.0', 'the capture tool keeps its own version');
  assert.equal(b.executables['desktop/bin/EightMaxInput.exe'].versionOutput.split(' ')[1], '0.37.0-m6.2', 'the driver is the Milestone 6.2 driver');
  assert.equal(r.nativeEngine.sha256, MWCLI); assert.equal(sha('native/mwcli.exe'), MWCLI); assert.equal(r.nativeEngine.changed, false);
  assert.equal(r.previousMilestone.sha256, M62_ZIP); assert.equal(r.previousMilestone.archive, 'EightMax-Test-Workbench-0.37.0-Milestone-6.2.zip'); assert.equal(r.previousMilestone.branch, 'workbench-0370-milestone-6.2');
  assert.match(r.previousMilestone.ciRun, /actions\/runs\/47805938096$/); assert.equal(r.previousMilestone.releaseCandidate, 2);
  assert.equal(r.windowsBuild.record, BUILD); assert.equal(String(r.windowsBuild.ciRun), String(b.ci.runId));
});

test('the rebuild chain: Milestone 6.3 replaced exactly the binaries Milestone 6.2 recorded; every runner and the Milestone 3.1 identity check read the 6.3 record first', () => {
  const later = require('./release-chain.cjs').laterRebuilds('release-0370-m62.json'), m62 = json('release-0370-m62.json');
  for (const k of REBUILT) { assert.ok(later[k], k); assert.equal(later[k].milestone, 'release-0370-m63.json', k + ': first rebuilt after Milestone 6.2 by Milestone 6.3'); assert.equal(later[k].replaces, m62.executables[k].sha256, k); }
  for (const k of Object.keys(later).filter((x) => !REBUILT.includes(x))) assert.notEqual(later[k].milestone, 'release-0370-m63.json', k + ' was not rebuilt by Milestone 6.3');
  assert.match(read('windows/Test-Milestone31.ps1'), /foreach \(\$rr in @\((?:'release-0370-m6[4-9]\.json', )*'release-0370-m63\.json', 'release-0370-m62\.json', 'release-0370-m61\.json', 'release-0370-m6\.json'/, 'the Milestone 3.1 identity check reads the newest record first');
  assert.equal(require('../tools/m63-0370-tests.cjs').RELEASE_FILE, 'release-0370-m63.json');
  for (const f of ['tools/m6-0370-tests.cjs', 'tools/m61-0370-tests.cjs', 'tools/m62-0370-tests.cjs']) assert.ok(read(f).includes("'release-0370-m63.json'"), f + ' checks the executables against the newest record');
  const order = read('tests/release-chain.cjs'); assert.ok(order.indexOf("'release-0370-m63.json'") > order.indexOf("'release-0370-m62.json'"), 'the chain helper knows the 6.3 record after the 6.2 one');
});

test('the embedded rules engine and EightMax 5.1 are unchanged: src/engine.js is identical to Milestone 6.2', () => {
  const v = require('../src/engine.js').VERSION; assert.equal(v, '0.37.0');
  assert.match(read('release-0370-m63.json'), /"file": "src\/engine\.js"/);
  const eng = read('src/engine.js'), vl = eng.match(/^const VERSION='([^']*)';$/m);
  assert.equal(crypto.createHash('sha256').update(eng.replace(vl[0], "const VERSION='0.36.2-dev';")).digest('hex'), 'bde720f4e15acdc97b9468abf24cea0f082f1867044dbf5e6dad2f1b959fa71a');
  const r = json('release-0370-m63.json'); assert.equal(r.nativeEngine.version, '5.1'); assert.equal(r.nativeEngine.build, '7d08acc7eb4577ee');
});

test('versions: host 0.37.0 (assembly 0.37.0.9, 0.37.0-m6.3), capture tool 0.35.0, driver 0.37.0-m6.2, test table 0.37.0; first READ-ME-FIRST / CHANGELOG entry is Milestone 6.3', () => {
  const h = read('desktop/DesktopHost.cs'); assert.match(h, /Version="0\.37\.0", Build="7d08acc7eb4577ee"/); assert.match(h, /AssemblyFileVersion\("0\.37\.0\.9"\)/); assert.match(h, /AssemblyInformationalVersion\("0\.37\.0-m6\.3"\)/);
  const c = read('desktop/capture/EightMaxCapture.cs'); assert.match(c, /AssemblyFileVersion\("0\.35\.0\.0"\)/); assert.match(c, /ToolVersion = "0\.35\.0"/);
  assert.match(read('desktop/input/Driver.cs'), /public const string Version = "0\.37\.0-m6\.2";/);
  assert.match(read('desktop/testtable/EightMaxTestTable.cs'), /EightMaxTestTable 0\.37\.0 \(controlled/);
  // 0.37.0 Milestone 6.4 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.4.md): the newest milestone's entry comes first in both documents; from Milestone 6.4 on that is a
  // later milestone (6.4 to 6.9), exactly as the Milestone 6, 6.1 and 6.2 tests already allow. The Milestone 6.3 entries stay in both documents.
  assert.match(read('READ-ME-FIRST.txt'), /^EIGHTMAX TEST WORKBENCH 0\.37\.0 MILESTONE 6\.[3-9]\b/); assert.match(read('docs/CHANGELOG.md'), /^# 0\.37\.0 Milestone 6\.[3-9]\b/);
  assert.match(read('READ-ME-FIRST.txt'), /^EIGHTMAX TEST WORKBENCH 0\.37\.0 MILESTONE 6\.3\b/m); assert.match(read('docs/CHANGELOG.md'), /^# 0\.37\.0 Milestone 6\.3\b/m);
  const html = read('START.html');
  // (src/boundary-trace.js, also changed, is loaded only by the test harness and is not part of START.html)
  for (const m of ['raw-capture.js', 'frame-pool.js', 'frame-stamp.js', 'simulator-controls.js', 'fixture-dealer.js', 'image-codec.js', 'sim-display.js', 'hand-state.js', 'engine.js']) assert.ok(html.includes(read('src/' + m).replace(/<\/script/g, '<\\/script')), 'START.html embeds the current src/' + m);
  const dash = read('dashboard.html'); for (const m of ['frame-pool.js', 'raw-capture.js', 'frame-stamp.js']) assert.ok(dash.includes('<script src="src/' + m + '"></script>'), 'dashboard.html loads src/' + m);
});

test('the changes the record states are the ones in the code: raw frames with a pool, wait-for-change, frame stamp and journal, late evidence, memory judgement', () => {
  const r = json('release-0370-m63.json');
  const RC = require('../src/raw-capture.js'), FP = require('../src/frame-pool.js'), FS = require('../src/frame-stamp.js');
  assert.equal(RC.MAGIC, 'EMR1'); assert.equal(RC.HEADER, 32); assert.equal(typeof RC.rawFetch, 'function'); assert.match(r.capture.rawFormat, /^EMR1: 32-byte header/);
  assert.ok(read('desktop/DesktopHost.cs').includes('r.Path=="/api/capture/raw"'), 'the host serves the raw route'); assert.equal(r.capture.rawRoute, 'POST /api/capture/raw');
  assert.ok(read('desktop/CaptureService.cs').includes('RAW FRAMES') && read('desktop/DesktopHost.cs').includes('waitChange'), 'wait-for-change is in the host');
  assert.ok(read('desktop/DesktopHost.cs').includes('r.Path=="/api/capture/frame"'), 'the Milestone 6.2 PNG route is kept');
  // a released pooled frame is detached: a stale reference reads nothing
  const pool = new FP.FramePool({ name: 'release-test' }), img = pool.acquire(4, 3); assert.equal(img.data.length, 48); FP.unref(img);
  if (FP.CAN_DETACH) assert.equal(img.data.length, 0, 'a released frame reads nothing'); assert.equal(pool.stats().outstanding, 0);
  assert.deepEqual(r.capture.frameStamp.region, { ...FS.REGION }); assert.equal(r.capture.frameStamp.minClientWidth, FS.MIN_WIDTH); assert.equal(FS.MIN_WIDTH, 540);
  const sc = read('src/simulator-controls.js'); for (const k of ['journal-late', 'stateJournalDisagreements', 'confirmedAfterHandEnd', 'unaccountedInputs', '_noteLate']) assert.ok(sc.includes(k), 'simulator-controls: ' + k);
  assert.match(r.confirmation.unchanged, /no automatic repeat/);
  // the whole-log cross-check (development run 47888449702, m63-c6-1x60): the bound is unchanged, the table counts and hands on what it lets go,
  // every harness table keeps it, the cross-check reads the whole log and a gap is still counted
  const SCM = require('../src/simulator-controls.js'), CC = require('../tools/cross-check-0370m6.cjs');
  assert.equal(SCM.LOG_KEEP, 3000); assert.equal(typeof SCM.SimulatorTable.prototype._appendLog, 'function'); assert.ok(sc.includes('this.logDropped++') && sc.includes('this.onLogDrop(old, this)'), 'the table counts and hands on what it lets go');
  for (const k of ['fullLog', 'keepDroppedLogEntry', 'compactLogEntry', 'logGap']) assert.equal(typeof CC[k], 'function', 'cross-check: ' + k);
  assert.match(read('tools/lifecycle-acceptance-0362m2.cjs'), /onLogDrop: CC\.keepDroppedLogEntry/); assert.match(read('tools/cross-check-0370m6.cjs'), /const L = fullLog\(t\), conf = L\.filter/);
  assert.ok(r.changedModules.includes('tools/cross-check-0370m6.cjs')); assert.match(r.actionLog.bound, /3,000/); assert.match(r.actionLog.harness, /never a pass/); assert.match(r.actionLog.found, /47888449702/);
  // 0.37.0 M6.3: the whole dealer record (development run 47893586525, m63-c6-1x120)
  assert.ok(r.changedModules.includes('tools/test-table-035.cjs')); assert.match(r.dealerRecord.bound, /5,000/); assert.match(r.dealerRecord.harness, /never a pass/); assert.match(r.dealerRecord.found, /47893586525/); assert.match(r.dealerRecord.testOption, /--dealer-keep/);
  // 0.37.0 M6.3: the reconciliation of an action left unconfirmed (final run 47913764494, c6-1x10)
  assert.match(r.unconfirmedReconciliation.match, /applied after the frame the decision read/); assert.match(r.unconfirmedReconciliation.found, /47913764494/);
  // 0.37.0 M6.3: the time limit of a long run (final run 47913764494, launcher option R stopped after 45 of its 120 minutes)
  { const M = require('../tools/m63-0370-tests.cjs'); assert.match(r.runTimeLimit.rule, /never a pass/); assert.match(r.runTimeLimit.found, /47913764494/); assert.equal(M.runLimitMin({ partTimeoutMin: 45 }, 120), 165); assert.equal(M.runLimitMin({ partTimeoutMin: 45 }, 10), 45); }
  { const M = require('../tools/m63-0370-tests.cjs'); const c = r.cashMinimumHandsTenTables; assert.match(c.rule, /eight-table minimum/); assert.match(c.found, /47927965823/); assert.match(c.found, /check itself is unchanged/);
    assert.equal(M.cashMinHands(10, 5), 7); assert.equal(M.cashMinHands(10, 30), 40); assert.deepEqual(M.CASH_MIN_HANDS[10], M.CASH_MIN_HANDS[8]); }
  // 0.37.0 M6.3: the simulator fixture's frame buffers when a table window is replaced (PC run L of 10 December 2026)
  { const f = r.fixtureFrameBuffers; assert.match(f.found, /3\.893 MB\/min/); assert.match(f.rule, /memory limits are unchanged/); assert.match(f.alsoRepaired, /oracle file is closed/); assert.match(f.test, /tests\/fixture-buffers-0370m63\.test\.cjs/);
    assert.equal(typeof require('../src/fixture-dealer.js').TableDealer.prototype.adoptFrameBuffers, 'function'); assert.match(read('tools/test-table-035.cjs'), /rec\.dealer\.adoptFrameBuffers\(prev\.dealer\)/); assert.ok(fs.existsSync(path.join(ROOT, 'tests', 'stand-in-table-window-0370m63.cjs'))); }
  const RS = require('../tools/resource-sampler-040.cjs'), S = read('tools/resource-sampler-040.cjs');
  assert.equal(r.memoryJudgement.growthReportVersion, 3); assert.match(S, /format: 'eightmax-m6-memory-growth', version: 3/); assert.equal(typeof RS.trimsOf, 'function');
  const M = require('../tools/m63-0370-tests.cjs'); assert.deepEqual(r.harnessMemory.nodeFlags, [...M.HARNESS_NODE_FLAGS], 'the harness flags of Milestone 6.2, unchanged');
  // the press interlock, the emergency stop, process ownership and the rule that a rejected or uncertain press is never repeated are kept
  const drvSrc = read('desktop/input/Driver.cs'); for (const k of ['press-interlock', 'not-bundled-simulator', 'raise-unsettled']) assert.ok(drvSrc.includes(k), k);
  assert.deepEqual(r.safetyUnchanged, ['press-interlock', 'emergency-stop', 'process-ownership', 'no-automatic-repeat-of-rejected-or-uncertain-input', 'bundled-simulator-only']);
  assert.deepEqual(r.inputDelivery, json('release-0370-m62.json').inputDelivery, 'input delivery unchanged since Milestone 6.2');
});

test('solver separation and safety: no native decision execution, no solver connected, acceptance limits unchanged', () => {
  const r = json('release-0370-m63.json'); assert.equal(r.nativeDecisionExecution, false); assert.equal(r.acceptanceLimitsChanged, false);
  assert.deepEqual(r.solverConnection, { simulatorUsesSolver: false, importedStrategiesConnectedToGameplay: false, newerEnginesConnected: false, nativeDecisionExecution: false, icmUsedInDecisions: false });
  for (const e of r.newerEngines) { assert.equal(e.shipped, false); assert.equal(e.connected, false); }
  for (const f of ['tools/m63-0370-tests.cjs', 'tools/capacity-0370m63.cjs', 'src/raw-capture.js', 'src/frame-pool.js', 'src/frame-stamp.js']) {
    const s = read(f); assert.doesNotMatch(s, /require\([^)]*(engine-registry|engine-inspector|strategy-import|strategy-validate|solver-interface|native-jobs|study-)/, f);
    for (const l of s.split('\n').filter((x) => /mwcli/i.test(x))) assert.doesNotMatch(l, /spawn|exec|fork|child_process/, f + ': a line naming mwcli starts no process');
  }
  // the memory limits are the Milestone 6 limits
  const S = read('tools/resource-sampler-040.cjs'); assert.match(S, /allowedMB = first \* 0\.25 \+ 64/); assert.match(S, /slopeLimitMBPerMin: 2, ok: growthMB <= allowedMB && slope < 2/);
  assert.match(json('release-0370-m63.json').memoryJudgement.limits, /^unchanged: growth <= 25 % of the first third \+ 64 MB, slope < 2 MB\/min over the second half/);
});

test('host connections: unchanged since Milestone 6.2 - 8 slots, a readable 503, released when the reply is sent, at least 32 pool threads; the raw route uses the same slots', () => {
  const r = json('release-0370-m63.json'), h = read('desktop/DesktopHost.cs');
  assert.deepEqual(r.hostConnections, json('release-0370-m62.json').hostConnections);
  assert.match(h, /new Semaphore\(8,8\)/); assert.match(h, /listener\.Start\(32\)/); assert.match(h, /WaitOne\(250\)/); assert.match(h, /\(request read, not executed\)/);
  assert.match(h, /Shutdown\(SocketShutdown\.Send\);\s*release\(\);/); assert.match(h, /const int PoolMin=32;/);
});

test('documents: the Milestone 6.3 read-me, test-expectation changes, launcher and build evidence ship with the release', () => {
  for (const f of ['READ-ME-MILESTONE-0.37.0-M6.3-TESTS.txt', 'docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.3.md', 'RUN-0370-MILESTONE6.3-TESTS.cmd', BUILD, BUILD_CI, 'evidence/0.37.0-m63/build/build.log', 'tools/make-release-0370m63.py']) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
  assert.match(read('READ-ME-MILESTONE-0.37.0-M6.3-TESTS.txt'), /RUN-0370-MILESTONE6\.3-TESTS\.cmd/);
  const x = read('docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.3.md');
  for (const t of ['tests/release-0370m6.test.cjs', 'tests/release-0370m61.test.cjs', 'tests/release-0370m62.test.cjs', 'tests/release-chain.cjs', 'windows/Test-Milestone31.ps1', 'tools/m6-0370-tests.cjs', 'tools/m61-0370-tests.cjs', 'tools/m62-0370-tests.cjs',
    'tests/release-035.test.cjs', 'tests/negative-0362m3.test.cjs', 'tests/memory-roles-0370m61.test.cjs', 'tests/fixture-dealer-0362m40.test.cjs', 'tests/lifecycle-host-fixture.cjs',
    'tools/cross-check-0370m6.cjs', 'tests/action-log-0370m63.test.cjs', 'tests/dealer-record-0370m63.test.cjs', 'src/fixture-dealer.js', 'tools/test-table-035.cjs', 'tests/fixture-buffers-0370m63.test.cjs']) assert.ok(x.includes(t), t + ' listed');
  // every earlier release record and development record is kept
  for (const f of ['release-0370-m62.json', 'release-0370-m61.json', 'release-0370-m6.json', 'evidence/0.37.0-m62/build/m62-build.json', 'READ-ME-MILESTONE-0.37.0-M6.2-TESTS.txt', 'RUN-0370-MILESTONE6.2-TESTS.cmd', 'docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.2.md']) assert.ok(fs.existsSync(path.join(ROOT, f)), f + ' kept');
});
