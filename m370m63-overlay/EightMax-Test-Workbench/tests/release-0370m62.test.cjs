'use strict';
// 0.37.0 Milestone 6.2: release wiring - the release record (the desktop host, the input driver and the controlled test table rebuilt ON
// WINDOWS from the shipped sources with their CI build record, every other executable byte-identical to Milestone 6.1; EightMax 5.1 and the
// embedded rules engine unchanged; no solver connected), the version strings of the rebuilt executables, the input and memory repairs the
// record states (and the code has), the acceptance limits (unchanged) and the documents. The launcher and the runner are checked by
// tests/m62-runner-0370.test.cjs.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const ROOT = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8'), sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, f))).digest('hex');
const json = (f) => JSON.parse(read(f).replace(/^﻿/, ''));
const REBUILT = ['desktop/bin/EightMaxWorkbench.exe', 'desktop/bin/EightMaxInput.exe', 'desktop/bin/EightMaxTestTable.exe'];
const M61_ZIP = '3fec6b614a1bd889970398f699ac59869684a553970bcc655861f9e36de2b47c', MWCLI = 'b3e675bfe2ae231e7d637de07886af6b511905d5225db96fe12ce2c3ccab2f72';

test('release record: three executables rebuilt on Windows from the shipped sources (CI build record), the others identical to Milestone 6.1', () => {
  const r = json('release-0370-m62.json'), m61 = json('release-0370-m61.json'), b = json('evidence/0.37.0-m62/build/m62-build.json'), ev = json('evidence/build-evidence.json');
  assert.equal(r.release, '0.37.0 Milestone 6.2'); assert.equal(r.applicationVersionString, '0.37.0'); assert.equal(r.windowsBinariesRebuilt, true);
  assert.deepEqual(Object.keys(r.rebuiltExecutables).sort(), [...REBUILT].sort()); assert.deepEqual([...b.shippedFromThisBuild].sort(), [...REBUILT].sort());
  assert.deepEqual(Object.keys(r.executables).sort(), Object.keys(m61.executables).sort(), 'the same seven executables');
  assert.match(b.buildHost, /^Windows/); assert.equal(b.format, 'eightmax-0370m62-build');
  const later = require('./release-chain.cjs').laterRebuilds('release-0370-m62.json');
  for (const [k, v] of Object.entries(r.executables)) {
    // 0.37.0 Milestone 6.3 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.3.md): a later milestone may rebuild an
    // executable that Milestone 6.2 did not (the capture tool, which compiles desktop/CaptureService.cs, rebuilt in Milestone 6.3): its later
    // rebuild replaced exactly the binary Milestone 6.2 recorded, which is the Milestone 6.1 binary, unchanged in Milestone 6.2
    if (later[k] && !REBUILT.includes(k)) { assert.equal(later[k].replaces, v.sha256, k + ': the later rebuild (' + later[k].milestone + ') replaced exactly the Milestone 6.2 binary'); assert.equal(v.rebuiltForMilestone62, false); assert.equal(v.sha256, m61.executables[k].sha256, k + ' unchanged in Milestone 6.2'); assert.equal(v.milestone61Sha256, m61.executables[k].sha256, k); continue; }
    if (later[k]) { assert.equal(later[k].replaces, v.sha256, k + ': the later rebuild (' + later[k].milestone + ') replaced exactly the Milestone 6.2 binary'); assert.ok(REBUILT.includes(k)); assert.equal(b.executables[k].sha256, v.sha256, k + ' was produced by the Milestone 6.2 Windows CI build'); continue; }
    assert.equal(v.sha256, sha(k), k + ' is the recorded file'); assert.equal(v.milestone61Sha256, m61.executables[k].sha256, k);
    if (!REBUILT.includes(k)) { assert.equal(v.rebuiltForMilestone62, false); assert.equal(sha(k), m61.executables[k].sha256, k + ' unchanged since Milestone 6.1'); continue; }
    const rb = r.rebuiltExecutables[k], e = ev.outputs[k];
    assert.equal(v.rebuiltForMilestone62, true); assert.notEqual(sha(k), m61.executables[k].sha256, k + ' was rebuilt');
    assert.equal(rb.replaces, m61.executables[k].sha256, k + ' replaces exactly the Milestone 6.1 binary'); assert.equal(rb.sha256, sha(k));
    assert.equal(b.executables[k].sha256, sha(k), k + ' is the binary the Windows CI build produced'); assert.equal(String(rb.ciRun), String(b.ci.runId));
    assert.equal(b.executables[k].fileVersion, '0.37.0.8', k + ' file version'); assert.equal(rb.fileVersion, '0.37.0.8');
    assert.equal(e.sha256, sha(k)); assert.equal(e.crossCompiled, false); assert.match(e.compiler, /Visual C# Compiler version 4\.8/);
    assert.equal(e.rebuiltIn.milestone, '0.37.0-milestone-6.2'); assert.equal(String(e.rebuiltIn.ci.runId), String(b.ci.runId));
    assert.deepEqual(Object.keys(e.sourceHashes).sort(), [...rb.sources].sort(), k + ' sources');
    for (const [s, h] of Object.entries(e.sourceHashes)) { assert.equal(sha(s), h, s + ' is the source the Windows build compiled'); assert.equal(b.sourceHashes[s], h, s); }
  }
  if (!later['desktop/bin/EightMaxInput.exe']) assert.deepEqual(Object.keys(ev.outputs['desktop/bin/EightMaxInput.exe'].sourceHashes).sort(), fs.readdirSync(path.join(ROOT, 'desktop/input')).filter((x) => x.endsWith('.cs')).map((x) => 'desktop/input/' + x).sort(), 'the driver was built from every input-driver source');
  assert.equal(b.executables['desktop/bin/EightMaxInput.exe'].versionOutput.split(' ')[1], '0.37.0-m6.2');
  assert.match(b.executables['desktop/bin/EightMaxTestTable.exe'].versionOutput, /^EightMaxTestTable 0\.37\.0 /);
  assert.equal(b.executables['desktop/bin/EightMaxWorkbench.exe'].productVersion, '0.37.0-m6.2');
  assert.equal(r.nativeEngine.sha256, MWCLI); assert.equal(sha('native/mwcli.exe'), MWCLI); assert.equal(r.nativeEngine.changed, false);
  assert.equal(r.previousMilestone.sha256, M61_ZIP); assert.equal(r.previousMilestone.archive, 'EightMax-Test-Workbench-0.37.0-Milestone-6.1.zip'); assert.equal(r.previousMilestone.branch, 'workbench-0370-milestone-6.1');
  assert.match(r.previousMilestone.ciRun, /actions\/runs\/47720783184$/);
});

test('the rebuild chain: Milestone 6.2 replaced exactly the binaries Milestone 6.1 recorded, and the chain helper finds them', () => {
  const later = require('./release-chain.cjs').laterRebuilds('release-0370-m61.json'), m61 = json('release-0370-m61.json');
  // 0.37.0 Milestone 6.3 (justified expectation change): besides the three Milestone 6.2 rebuilt, a later milestone may have rebuilt an
  // executable Milestone 6.2 left unchanged (the capture tool, Milestone 6.3); its first rebuild replaced exactly the Milestone 6.1 binary too.
  // A newer record (release-0370-m63.json) may come before the Milestone 6.2 one in the Milestone 3.1 identity check.
  for (const k of REBUILT) { assert.ok(later[k], k); assert.equal(later[k].milestone, 'release-0370-m62.json', k + ': first rebuilt after Milestone 6.1 by Milestone 6.2'); }
  for (const k of Object.keys(later).filter((x) => !REBUILT.includes(x))) assert.notEqual(later[k].milestone, 'release-0370-m62.json', k + ' was not rebuilt by Milestone 6.2');
  for (const k of Object.keys(later)) assert.equal(later[k].replaces, m61.executables[k].sha256, k);
  assert.match(read('windows/Test-Milestone31.ps1'), /foreach \(\$rr in @\((?:'release-0370-m6[3-9]\.json', )?'release-0370-m62\.json', 'release-0370-m61\.json', 'release-0370-m6\.json'/, 'the Milestone 3.1 identity check reads the newest record first');
});

test('the embedded rules engine and EightMax 5.1 are unchanged: src/engine.js is identical to Milestone 6.1', () => {
  const v = require('../src/engine.js').VERSION; assert.equal(v, '0.37.0');
  assert.match(read('release-0370-m62.json'), /"file": "src\/engine\.js"/);
  const eng = read('src/engine.js'), vl = eng.match(/^const VERSION='([^']*)';$/m);
  assert.equal(crypto.createHash('sha256').update(eng.replace(vl[0], "const VERSION='0.36.2-dev';")).digest('hex'), 'bde720f4e15acdc97b9468abf24cea0f082f1867044dbf5e6dad2f1b959fa71a');
});

test('versions: host 0.37.0 (assembly 0.37.0.8, 0.37.0-m6.2), driver 0.37.0-m6.2, test table 0.37.0; first READ-ME-FIRST / CHANGELOG entry is Milestone 6.2', () => {
  // 0.37.0 Milestone 6.3 (justified expectation change): the host of a later 0.37.0 milestone (0.37.0.9, 0.37.0-m6.3) is accepted and its
  // READ-ME-FIRST / CHANGELOG entry comes first; the application version stays 0.37.0 and the Milestone 6.2 driver and test table are unchanged
  const h = read('desktop/DesktopHost.cs'); assert.match(h, /Version="0\.37\.0", Build=/); assert.match(h, /AssemblyFileVersion\("0\.37\.0\.[89]"\)/); assert.match(h, /AssemblyInformationalVersion\("0\.37\.0-m6\.[2-9]"\)/);
  assert.match(read('desktop/input/Driver.cs'), /public const string Version = "0\.37\.0-m6\.2";/);
  assert.match(read('desktop/testtable/EightMaxTestTable.cs'), /EightMaxTestTable 0\.37\.0 \(controlled/);
  assert.match(read('READ-ME-FIRST.txt'), /^EIGHTMAX TEST WORKBENCH 0\.37\.0 MILESTONE 6\.[2-9]\b/); assert.match(read('docs/CHANGELOG.md'), /^# 0\.37\.0 Milestone 6\.[2-9]\b/);
  const html = read('START.html');
  for (const m of ['simulator-controls.js', 'execution-adapters.js', 'windows-input-driver.js', 'hand-state.js', 'input-scheduler.js', 'engine.js']) assert.ok(html.includes(read('src/' + m).replace(/<\/script/g, '<\\/script')), 'START.html embeds the current src/' + m);
});

test('the repairs the record states are the ones in the code: raise mode await by default, exclusive window changes, frame identity, harness memory', () => {
  const r = json('release-0370-m62.json');
  assert.equal(r.inputDelivery.raiseModeDefault, 'await'); assert.equal(r.inputDelivery.raiseModeControl, 'fallback'); assert.equal(r.inputDelivery.windowChanges, 'exclusive');
  const D = require('../src/windows-input-driver.js'), drv = new D.WindowsUiDriver({ session: { request: async () => { throw new Error('not used'); } }, hwnd: '0x0', dryRun: true });
  assert.equal(drv.raiseMode, r.inputDelivery.raiseModeDefault, 'a driver client without options asks for the recorded default');
  assert.equal(drv.raiseBeforeMove, r.inputDelivery.raiseBeforeMove, 'raise before the pointer moves: the recorded default'); assert.equal(drv.raiseRearrive, r.inputDelivery.raiseRearrive, 're-arrival: the recorded default');
  assert.equal(typeof require('../src/input-scheduler.js').InputScheduler.prototype.exclusive, 'function');
  assert.equal(r.inputDelivery.pressGuardReleaseCommanded, true); assert.ok(read('desktop/input/Driver.cs').includes('os.MoveAbsolute(ax, ay); os.GetCursor(out ax, out ay); cmdX = ax; cmdY = ay;'), 'the press guard records its own release move');
  assert.ok(read('src/hand-state.js').includes('frame-mismatch')); assert.equal(r.seating.refusal, 'frame-mismatch');
  const M = require('../tools/m62-0370-tests.cjs'), EF = require('../tools/evidence-frames-0370m62.cjs');
  assert.deepEqual(r.harnessMemory.nodeFlags, [...M.HARNESS_NODE_FLAGS]); assert.equal(r.harnessMemory.diagnosticsRecorderKeep, EF.DIAG_KEEP); assert.equal(r.harnessMemory.evidenceFrames, 'png');
  // the press interlock, the emergency stop, process ownership and the rule that a rejected or uncertain press is never repeated are kept
  const drvSrc = read('desktop/input/Driver.cs'); for (const k of ['press-interlock', 'not-bundled-simulator', 'raise-unsettled']) assert.ok(drvSrc.includes(k), k);
  assert.deepEqual(r.safetyUnchanged, ['press-interlock', 'emergency-stop', 'process-ownership', 'no-automatic-repeat-of-rejected-or-uncertain-input', 'bundled-simulator-only']);
});

test('solver separation and safety: no native decision execution, no solver connected, acceptance limits unchanged', () => {
  const r = json('release-0370-m62.json'); assert.equal(r.nativeDecisionExecution, false); assert.equal(r.acceptanceLimitsChanged, false);
  assert.deepEqual(r.solverConnection, { simulatorUsesSolver: false, importedStrategiesConnectedToGameplay: false, newerEnginesConnected: false, nativeDecisionExecution: false, icmUsedInDecisions: false });
  for (const e of r.newerEngines) { assert.equal(e.shipped, false); assert.equal(e.connected, false); }
  for (const f of ['tools/m62-0370-tests.cjs', 'tools/tear-probe-0370m62.cjs', 'tools/boundary-replay-0370m62.cjs', 'tools/evidence-frames-0370m62.cjs', 'tools/host-contention-probe-0370m61.cjs']) {
    const s = read(f); assert.doesNotMatch(s, /require\([^)]*(engine-registry|engine-inspector|strategy-import|strategy-validate|solver-interface|native-jobs|study-)/, f);
    for (const l of s.split('\n').filter((x) => /mwcli/i.test(x))) assert.doesNotMatch(l, /spawn|exec|fork|child_process/, f + ': a line naming mwcli starts no process');
  }
  // the memory limits are the Milestone 6 limits
  const S = read('tools/resource-sampler-040.cjs'); assert.match(S, /allowedMB = first \* 0\.25 \+ 64/); assert.match(S, /slopeLimitMBPerMin: 2, ok: growthMB <= allowedMB && slope < 2/);
});

test('host connections: 8 slots, a readable 503 instead of a reset, never executed; a slot is released when the reply is sent (unchanged); at least 32 pool threads (Milestone 6.2)', () => {
  const r = json('release-0370-m62.json'), h = read('desktop/DesktopHost.cs');
  assert.equal(r.hostConnections.slots, 8); assert.equal(r.hostConnections.backlog, 32);
  assert.match(h, /new Semaphore\(8,8\)/); assert.match(h, /listener\.Start\(32\)/); assert.match(h, /WaitOne\(250\)/); assert.match(h, /\(request read, not executed\)/);
  assert.match(h, /Shutdown\(SocketShutdown\.Send\);\s*release\(\);/, 'the slot is released once the reply has been sent, before the drain');
  assert.equal(r.hostConnections.poolMinThreads, 32); assert.match(h, /const int PoolMin=32;/, 'the recorded pool minimum is the one the host sets');
});

test('documents: the Milestone 6.2 read-me, test-expectation changes, launcher and build evidence ship with the release', () => {
  for (const f of ['READ-ME-MILESTONE-0.37.0-M6.2-TESTS.txt', 'docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.2.md', 'RUN-0370-MILESTONE6.2-TESTS.cmd', 'evidence/0.37.0-m62/build/m62-build.json', 'evidence/0.37.0-m62/build/build-evidence-ci.json']) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
  assert.match(read('READ-ME-MILESTONE-0.37.0-M6.2-TESTS.txt'), /RUN-0370-MILESTONE6\.2-TESTS\.cmd/);
  const x = read('docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.2.md'); for (const t of ['tests/release-0370m61.test.cjs', 'tests/release-chain.cjs', 'tests/hand-state.test.cjs', 'tests/raise-modes-0370m62.test.cjs', 'tools/host-contention-probe-0370m61.cjs']) assert.ok(x.includes(t), t + ' listed');
});
