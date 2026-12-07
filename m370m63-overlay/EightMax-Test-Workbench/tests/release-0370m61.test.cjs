'use strict';
// 0.37.0 Milestone 6.1: release wiring - the release record (the desktop host, the input driver and the controlled test table rebuilt ON
// WINDOWS from the shipped sources with their CI build record, every other executable byte-identical to Milestone 6; EightMax 5.1 and the
// embedded rules engine unchanged; no solver connected), the version strings of the rebuilt executables, the host connection policy, the
// acceptance limits (unchanged) and the documents. The launcher and the runner are checked by tests/m61-runner-0370.test.cjs.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const ROOT = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8'), sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, f))).digest('hex');
const json = (f) => JSON.parse(read(f).replace(/^﻿/, ''));
const REBUILT = ['desktop/bin/EightMaxWorkbench.exe', 'desktop/bin/EightMaxInput.exe', 'desktop/bin/EightMaxTestTable.exe'];
const M6_ZIP = '28f366cb211f1df545428ad7eebbe7f85bcc8b84ea91664602f9e469cdd43947', MWCLI = 'b3e675bfe2ae231e7d637de07886af6b511905d5225db96fe12ce2c3ccab2f72';

test('release record: three executables rebuilt on Windows from the shipped sources (CI build record), the others identical to Milestone 6', () => {
  const r = json('release-0370-m61.json'), m6 = json('release-0370-m6.json'), b = json('evidence/0.37.0-m61/build/m61-build.json'), ev = json('evidence/build-evidence.json');
  assert.equal(r.release, '0.37.0 Milestone 6.1'); assert.equal(r.applicationVersionString, '0.37.0'); assert.equal(r.windowsBinariesRebuilt, true);
  assert.deepEqual(Object.keys(r.rebuiltExecutables).sort(), [...REBUILT].sort()); assert.deepEqual([...b.shippedFromThisBuild].sort(), [...REBUILT].sort());
  assert.deepEqual(Object.keys(r.executables).sort(), Object.keys(m6.executables).sort(), 'the same seven executables');
  assert.match(b.buildHost, /^Windows/); assert.equal(b.format, 'eightmax-0370m61-build');
  // 0.37.0 Milestone 6.2 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.2.md): Milestone 6.2 rebuilt the same three
  // executables on Windows (release-0370-m62.json rebuiltExecutables). For those, this test checks the chain - the Milestone 6.2 rebuild
  // replaced exactly the binary Milestone 6.1 shipped, and that binary is the one the Milestone 6.1 CI build produced - and leaves the file
  // on disk, the build evidence and the sources (which changed) to tests/release-0370m62.test.cjs. Every other executable is checked on
  // disk exactly as before.
  const later = require('./release-chain.cjs').laterRebuilds('release-0370-m61.json');
  for (const [k, v] of Object.entries(r.executables)) {
    // 0.37.0 Milestone 6.3 (justified expectation change): a later milestone may rebuild an executable that Milestone 6.1 did not (the capture
    // tool, rebuilt in Milestone 6.3): its later rebuild replaced exactly the binary Milestone 6.1 recorded, which is the Milestone 6 binary
    if (later[k] && !REBUILT.includes(k)) { assert.equal(later[k].replaces, v.sha256, k + ': the later rebuild (' + later[k].milestone + ') replaced exactly the Milestone 6.1 binary'); assert.equal(v.rebuiltForMilestone61, false); assert.equal(v.sha256, m6.executables[k].sha256, k + ' unchanged in Milestone 6.1'); continue; }
    if (later[k]) { assert.equal(later[k].replaces, v.sha256, k + ': the later rebuild (' + later[k].milestone + ') replaced exactly the Milestone 6.1 binary'); assert.ok(REBUILT.includes(k)); assert.equal(b.executables[k].sha256, v.sha256, k + ' was produced by the Milestone 6.1 Windows CI build'); assert.equal(b.executables[k].fileVersion, '0.37.0.7'); assert.equal(r.rebuiltExecutables[k].sha256, v.sha256); assert.equal(v.milestone6Sha256, m6.executables[k].sha256, k); continue; }
    assert.equal(v.sha256, sha(k), k + ' is the recorded file'); assert.equal(v.milestone6Sha256, m6.executables[k].sha256, k);
    if (!REBUILT.includes(k)) { assert.equal(v.rebuiltForMilestone61, false); assert.equal(sha(k), m6.executables[k].sha256, k + ' unchanged since Milestone 6'); continue; }
    const rb = r.rebuiltExecutables[k], e = ev.outputs[k];
    assert.equal(v.rebuiltForMilestone61, true); assert.notEqual(sha(k), m6.executables[k].sha256, k + ' was rebuilt');
    assert.equal(rb.replaces, m6.executables[k].sha256, k + ' replaces exactly the Milestone 6 binary'); assert.equal(rb.sha256, sha(k));
    assert.equal(b.executables[k].sha256, sha(k), k + ' is the binary the Windows CI build produced'); assert.equal(String(rb.ciRun), String(b.ci.runId));
    assert.equal(b.executables[k].fileVersion, '0.37.0.7', k + ' file version'); assert.equal(rb.fileVersion, '0.37.0.7');
    assert.equal(e.sha256, sha(k)); assert.equal(e.crossCompiled, false); assert.match(e.compiler, /Visual C# Compiler version 4\.8/);
    assert.equal(e.rebuiltIn.milestone, '0.37.0-milestone-6.1'); assert.equal(String(e.rebuiltIn.ci.runId), String(b.ci.runId));
    assert.deepEqual(Object.keys(e.sourceHashes).sort(), [...rb.sources].sort(), k + ' sources');
    for (const [s, h] of Object.entries(e.sourceHashes)) { assert.equal(sha(s), h, s + ' is the source the Windows build compiled'); assert.equal(b.sourceHashes[s], h, s); }
  }
  if (!later['desktop/bin/EightMaxInput.exe']) assert.deepEqual(Object.keys(ev.outputs['desktop/bin/EightMaxInput.exe'].sourceHashes).sort(), fs.readdirSync(path.join(ROOT, 'desktop/input')).filter((x) => x.endsWith('.cs')).map((x) => 'desktop/input/' + x).sort(), 'the driver was built from every input-driver source');
  assert.equal(b.executables['desktop/bin/EightMaxInput.exe'].versionOutput.split(' ')[1], '0.37.0-m6.1');
  assert.match(b.executables['desktop/bin/EightMaxTestTable.exe'].versionOutput, /^EightMaxTestTable 0\.37\.0 /);
  assert.equal(b.executables['desktop/bin/EightMaxWorkbench.exe'].productVersion, '0.37.0-m6.1');
  assert.equal(r.nativeEngine.sha256, MWCLI); assert.equal(sha('native/mwcli.exe'), MWCLI); assert.equal(r.nativeEngine.changed, false);
  assert.equal(r.previousMilestone.sha256, M6_ZIP); assert.equal(r.previousMilestone.branch, 'workbench-0370-milestone-6');
  assert.match(r.previousMilestone.ciRun, /actions\/runs\/47435354153$/);
});

test('the rebuild chain: Milestone 6.1 replaced exactly the binaries Milestone 6 recorded, and the chain helper finds them', () => {
  const later = require('./release-chain.cjs').laterRebuilds('release-0370-m6.json'), m6 = json('release-0370-m6.json');
  // 0.37.0 Milestone 6.3 (justified expectation change): besides the three Milestone 6.1 rebuilt, a later milestone may have rebuilt an
  // executable Milestone 6.1 left unchanged (the capture tool, Milestone 6.3); its first rebuild replaced exactly the Milestone 6 binary too
  for (const k of REBUILT) { assert.ok(later[k], k); assert.equal(later[k].milestone, 'release-0370-m61.json', k + ': first rebuilt after Milestone 6 by Milestone 6.1'); }
  for (const k of Object.keys(later).filter((x) => !REBUILT.includes(x))) assert.notEqual(later[k].milestone, 'release-0370-m61.json', k + ' was not rebuilt by Milestone 6.1');
  for (const k of Object.keys(later)) assert.equal(later[k].replaces, m6.executables[k].sha256, k);
  // 0.37.0 Milestone 6.2 (justified expectation change): a newer milestone record (release-0370-m62.json) may come before the Milestone 6.1 one
  // 0.37.0 Milestone 6.3 (justified expectation change): so may several newer records, newest first (release-0370-m63.json, release-0370-m62.json)
  assert.match(read('windows/Test-Milestone31.ps1'), /foreach \(\$rr in @\((?:'release-0370-m6[2-9]\.json', )*'release-0370-m61\.json', 'release-0370-m6\.json'/, 'the Milestone 3.1 identity check reads the newest record first');
});

test('the embedded rules engine and EightMax 5.1 are unchanged: src/engine.js is identical to Milestone 6', () => {
  const v = require('../src/engine.js').VERSION; assert.equal(v, '0.37.0');
  assert.match(read('release-0370-m61.json'), /"file": "src\/engine\.js"/);
  const m6 = json('release-0370-m6.json'); assert.equal(m6.nativeEngine.sha256, MWCLI);
  // src/engine.js of Milestone 6 = the Milestone 4/5 file with VERSION 0.37.0 (tests/release-0370m6.test.cjs); Milestone 6.1 did not touch it
  const eng = read('src/engine.js'), vl = eng.match(/^const VERSION='([^']*)';$/m);
  assert.equal(crypto.createHash('sha256').update(eng.replace(vl[0], "const VERSION='0.36.2-dev';")).digest('hex'), 'bde720f4e15acdc97b9468abf24cea0f082f1867044dbf5e6dad2f1b959fa71a');
});

test('versions: host 0.37.0 (assembly 0.37.0.7, 0.37.0-m6.1), driver 0.37.0-m6.1, test table 0.37.0; first READ-ME-FIRST / CHANGELOG entry is Milestone 6.1', () => {
  // 0.37.0 Milestone 6.2 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.2.md): the assembly / driver version of a
  // later 0.37.0 milestone (0.37.0.8, 0.37.0-m6.2) is accepted and its READ-ME-FIRST / CHANGELOG entry comes first; the application version
  // stays 0.37.0
  const h = read('desktop/DesktopHost.cs'); assert.match(h, /Version="0\.37\.0", Build=/); assert.match(h, /AssemblyFileVersion\("0\.37\.0\.[7-9]"\)/); assert.match(h, /AssemblyInformationalVersion\("0\.37\.0-m6\.[1-9]"\)/);
  assert.match(read('desktop/input/Driver.cs'), /public const string Version = "0\.37\.0-m6\.[1-9]";/);
  assert.match(read('desktop/testtable/EightMaxTestTable.cs'), /EightMaxTestTable 0\.37\.0 \(controlled/);
  assert.match(read('READ-ME-FIRST.txt'), /^EIGHTMAX TEST WORKBENCH 0\.37\.0 MILESTONE 6\.[1-9]\b/); assert.match(read('docs/CHANGELOG.md'), /^# 0\.37\.0 Milestone 6\.[1-9]\b/);
  const html = read('START.html');
  for (const m of ['simulator-controls.js', 'execution-adapters.js', 'windows-input-driver.js', 'engine.js']) assert.ok(html.includes(read('src/' + m).replace(/<\/script/g, '<\\/script')), 'START.html embeds the current src/' + m);
});

test('solver separation and safety: no native decision execution, no solver connected, acceptance limits unchanged', () => {
  const r = json('release-0370-m61.json'); assert.equal(r.nativeDecisionExecution, false); assert.equal(r.acceptanceLimitsChanged, false);
  assert.deepEqual(r.solverConnection, { simulatorUsesSolver: false, importedStrategiesConnectedToGameplay: false, newerEnginesConnected: false, nativeDecisionExecution: false, icmUsedInDecisions: false });
  for (const e of r.newerEngines) { assert.equal(e.shipped, false); assert.equal(e.connected, false); }
  for (const f of ['tools/m61-0370-tests.cjs', 'tools/host-trace-0370m61.cjs', 'tools/host-contention-probe-0370m61.cjs', 'src/boundary-trace.js']) {
    const s = read(f); assert.doesNotMatch(s, /require\([^)]*(engine-registry|engine-inspector|strategy-import|strategy-validate|solver-interface|native-jobs|study-)/, f); for (const l of s.split('\n').filter((x) => /mwcli/i.test(x))) { assert.doesNotMatch(l, /spawn|exec|fork|child_process/, f + ': a line naming mwcli starts no process'); assert.match(l, /existsSync|createHash\('sha256'\)/, f + ': mwcli is only checked for presence and hashed'); }
  }
  // the memory limits are the Milestone 6 limits
  const S = read('tools/resource-sampler-040.cjs'); assert.match(S, /allowedMB = first \* 0\.25 \+ 64/); assert.match(S, /slopeLimitMBPerMin: 2, ok: growthMB <= allowedMB && slope < 2/);
});

test('host connections: 8 slots, a readable 503 instead of a reset, never executed; a slot is released when the reply is sent', () => {
  const r = json('release-0370-m61.json'), h = read('desktop/DesktopHost.cs');
  assert.equal(r.hostConnections.slots, 8); assert.equal(r.hostConnections.backlog, 32);
  assert.match(h, /new Semaphore\(8,8\)/); assert.match(h, /listener\.Start\(32\)/); assert.match(h, /WaitOne\(250\)/); assert.match(h, /\(request read, not executed\)/);
  assert.match(h, /Shutdown\(SocketShutdown\.Send\);\s*release\(\);/, 'the slot is released once the reply has been sent, before the drain');
});

test('documents: the Milestone 6.1 read-me, test-expectation changes and build evidence ship with the release', () => {
  for (const f of ['READ-ME-MILESTONE-0.37.0-M6.1-TESTS.txt', 'docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.1.md', 'RUN-0370-MILESTONE6.1-TESTS.cmd', 'evidence/0.37.0-m61/build/m61-build.json', 'evidence/0.37.0-m61/build/build-evidence-ci.json']) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
  assert.match(read('READ-ME-MILESTONE-0.37.0-M6.1-TESTS.txt'), /RUN-0370-MILESTONE6\.1-TESTS\.cmd/);
  const x = read('docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.1.md'); for (const t of ['tests/release-0370m6.test.cjs', 'tests/release-chain.cjs', 'tests/windows-findings-0362m3.test.cjs', 'tests/input-driver-0362m40.test.cjs']) assert.ok(x.includes(t), t + ' listed');
});
