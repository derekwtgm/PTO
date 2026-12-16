'use strict';
// 0.37.0 Milestone 6.4: release wiring - the release record (NO executable rebuilt: every Milestone 6.3 executable byte-identical; EightMax
// 5.1 and the embedded rules engine unchanged; one program added: the EightMax 5.35 solver solvers/eightmax-5.35/mwcli.exe, pinned by
// SHA-256 and used ONLY by the offline solver analysis), every Milestone 6.3 file unchanged except the few the record names, the version
// strings, the separation of gameplay and analysis, the acceptance limits (unchanged) and the documents. The launcher and the runner are
// checked by tests/runner-0370m64.test.cjs; the isolation rules by tests/isolation-0370m64.test.cjs.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const ROOT = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8'), exists = (f) => fs.existsSync(path.join(ROOT, f));
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, f))).digest('hex');
const json = (f) => JSON.parse(read(f).replace(/^﻿/, ''));
const M63_ZIP = '9c2d82436d2128357b3865316766fada9a5f64ca4d14c84eed452eb69cb5acf5', MWCLI51 = 'b3e675bfe2ae231e7d637de07886af6b511905d5225db96fe12ce2c3ccab2f72';
const MW535 = '621f81b13ddfd69b30ad144f3a6f83dabadb167b578ef6352e1704f6cf43a841', BUILD535 = '2e68f567199245a4';
const ARCHIVE535 = '62a8789ae4afeecdd7bb9dd3f065a0494c75be374d51c2fa5f207d7d9bc75a21';
const M63_SUMS = 'evidence/0.37.0-m64/milestone-6.3-SHA256SUMS.txt', M63_SUMS_SHA = 'c5a977d4e2451d4262a6db45267673857b4b60a284706f2daae9b6d3efb20c37';
const MARK = '0.37.0 Milestone 6.4 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.4.md)';
// the Milestone 6.3 files Milestone 6.4 may change: the dashboard (one nav button, one panel, the script tags), the build tuple and START.html
// built from it, the two documents that start with the newest milestone, and the manifest; plus the tests listed (with the marker comment)
// in docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.4.md
const CHANGED_SOURCES = ['dashboard.html', 'tools/build.py', 'START.html', 'READ-ME-FIRST.txt', 'docs/CHANGELOG.md', 'SHA256SUMS.txt'];
const m63Sums = () => new Map(read(M63_SUMS).split('\n').filter(Boolean).map((l) => [l.slice(66), l.slice(0, 64)]));
const justified = () => [...read('docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.4.md').matchAll(/`((?:tests|tools|windows)\/[^`]+)`/g)].map((m) => m[1]);

test('release record: Milestone 6.4 rebuilds no executable; every Milestone 6.3 executable is byte-identical; EightMax 5.1 unchanged', () => {
  const r = json('release-0370-m64.json'), m63 = json('release-0370-m63.json');
  assert.equal(r.release, '0.37.0 Milestone 6.4'); assert.equal(r.applicationVersionString, '0.37.0'); assert.equal(r.windowsBinariesRebuilt, false);
  assert.deepEqual(r.rebuiltExecutables, {}); assert.equal(r.releaseCandidate, undefined);
  assert.deepEqual(Object.keys(r.executables).sort(), Object.keys(m63.executables).sort(), 'the same executables as Milestone 6.3');
  for (const [k, v] of Object.entries(r.executables)) {
    assert.equal(v.rebuiltForMilestone64, false, k); assert.equal(v.sha256, sha(k), k + ' is the recorded file');
    assert.equal(v.milestone63Sha256, m63.executables[k].sha256, k); assert.equal(v.sha256, v.milestone63Sha256, k + ' unchanged since Milestone 6.3');
  }
  assert.equal(r.nativeEngine.sha256, MWCLI51); assert.equal(sha('native/mwcli.exe'), MWCLI51); assert.equal(r.nativeEngine.changed, false);
  assert.equal(r.nativeEngine.version, '5.1'); assert.equal(r.nativeEngine.build, '7d08acc7eb4577ee');
  assert.equal(r.previousMilestone.sha256, M63_ZIP); assert.equal(r.previousMilestone.archive, 'EightMax-Test-Workbench-0.37.0-Milestone-6.3.zip'); assert.equal(r.previousMilestone.branch, 'workbench-0370-milestone-6.3');
  const eng = read('src/engine.js'), vl = eng.match(/^const VERSION='([^']*)';$/m); assert.equal(vl[1], '0.37.0');
  assert.equal(crypto.createHash('sha256').update(eng.replace(vl[0], "const VERSION='0.36.2-dev';")).digest('hex'), 'bde720f4e15acdc97b9468abf24cea0f082f1867044dbf5e6dad2f1b959fa71a', 'src/engine.js unchanged');
});

test('every Milestone 6.3 file is present and unchanged, except the files the record names (dashboard, build, START.html, documents, justified test changes)', () => {
  assert.equal(sha(M63_SUMS), M63_SUMS_SHA, 'the Milestone 6.3 manifest is the one inside the Milestone 6.3 ZIP (SHA-256 ' + M63_ZIP.slice(0, 12) + '...)');
  const sums = m63Sums(), allowed = new Set([...CHANGED_SOURCES, ...justified()]), changed = [], missing = [];
  assert.ok(sums.size > 1500, 'the whole Milestone 6.3 payload is listed');
  // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md): this test checks the Milestone 6.4 release against Milestone 6.3, so it now reads
  // the Milestone 6.4 payload from the frozen Milestone 6.4 manifest (the SHA256SUMS.txt of the 6.4 ZIP, pinned by SHA-256 here and in
  // tests/isolation-0370m65.test.cjs) instead of the working tree, which is Milestone 6.5; the 6.5 tree is checked against that manifest by
  // tests/release-0370m65.test.cjs (every 6.4 file present and unchanged, relocated byte for byte, or named by the 6.5 record)
  const M64_SUMS = 'evidence/0.37.0-m65/milestone-6.4-SHA256SUMS.txt';   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
  assert.equal(sha(M64_SUMS), 'e1de5c745ecab1832fb27adddd955903d96c53dffe854f74dcf7f53e1d3b9ad4', 'the frozen Milestone 6.4 manifest');   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
  const m64 = new Map(read(M64_SUMS).split('\n').filter(Boolean).map((l) => [l.slice(66), l.slice(0, 64)]));   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
  for (const [f, h] of sums) { if (!m64.has(f)) missing.push(f); else if (m64.get(f) !== h) changed.push(f); }   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
  assert.deepEqual(missing, [], 'no Milestone 6.3 file is removed');
  assert.deepEqual(changed.filter((f) => !allowed.has(f)), [], 'no other Milestone 6.3 file changed');
  // and in the WORKING TREE (review finding R-1): every Milestone 6.3 file is as in Milestone 6.4, moved byte for byte (120-character
  // limit), or a Milestone 6.5 change on the hand-written list tests/fixtures/m65/allowed-changes-0370m65.cjs (never generated)   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
  const ALLOWED65 = require('./fixtures/m65/allowed-changes-0370m65.cjs'), RELOC65 = require('./fixtures/m65/relocated-0370m65.cjs');   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
  const moved65 = RELOC65.accepted(ROOT, m64), movedFrom65 = new Set(moved65.ok.values()), tree65 = [], tests65 = ALLOWED65.justifiedTests(ROOT);   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
  assert.deepEqual(moved65.problems, [], 'every relocation is accepted');   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
  // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md): a file that differs from Milestone 6.4 is judged by the hand-written list of the
  // milestone that changed it: a change made in 6.5 (the frozen 6.5 manifest differs from 6.4) by the 6.5 list, a change made since 6.5
  // (the working tree differs from the frozen 6.5 manifest) by the 6.6 list tests/fixtures/m66/allowed-changes-0370m66.cjs
  const A66 = require('./fixtures/m66/allowed-changes-0370m66.cjs'), m65 = A66.m65Sums(ROOT), tests66 = A66.justifiedTests(ROOT);   // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md)
  for (const f of sums.keys()) { if (!exists(f)) { if (!movedFrom65.has(f)) tree65.push(f + ': removed'); } else if (sha(f) !== m64.get(f)) { const h65 = m65.has(f) ? m65.get(f) : m64.get(f); if (h65 !== m64.get(f)) tree65.push(...ALLOWED65.fileProblems(ROOT, f, tests65)); if (sha(f) !== h65) tree65.push(...A66.fileProblems(ROOT, f, tests66)); } }   // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md)
  assert.deepEqual(tree65, [], 'no Milestone 6.3 file of the working tree changed since Milestone 6.4 unless the hand-written Milestone 6.5 list allows it');   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
  const r = json('release-0370-m64.json');
  assert.deepEqual([...r.changedModules].sort(), [...changed].sort(), 'the record lists exactly the changed Milestone 6.3 files');
  for (const f of changed.filter((x) => x.startsWith('tests/') || x.startsWith('tools/') || x.startsWith('windows/'))) {
    if (CHANGED_SOURCES.includes(f)) continue;
    assert.ok(read(f).includes(MARK), f + ' carries the justified-expectation-change comment');
  }
  // every file that is new in Milestone 6.4 is named by the record
  const named = new Set(['release-0370-m64.json', ...r.newModules, ...r.newTools, ...r.newTests, ...r.newTestFixtures, ...r.newData, ...r.otherNewFiles]);
  const now = [...m64.keys()];   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
  assert.deepEqual(now.filter((f) => !sums.has(f) && !named.has(f)), [], 'every new file is named by the release record');
  for (const f of named) assert.ok(m64.has(f), f + ' (named by the record) is in the Milestone 6.4 manifest');   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
});

test('the bundled EightMax 5.35 solver: the pinned program, the identity record and the chart libraries; the archive and source recorded', () => {
  const r = json('release-0370-m64.json'), s = r.offlineSolverAnalysis.solver, id = json('solvers/eightmax-5.35/IDENTITY.json');
  assert.equal(sha('solvers/eightmax-5.35/mwcli.exe'), MW535); assert.equal(s.programSha256, MW535); assert.equal(s.program, 'solvers/eightmax-5.35/mwcli.exe');
  assert.equal(s.version, '5.35'); assert.equal(s.build, BUILD535); assert.equal(String(id.version), '5.35'); assert.equal(id.build, BUILD535);
  assert.equal(s.archive.sha256, ARCHIVE535); assert.equal(s.archive.name, 'EightMax-Windows-5.35.zip'); assert.equal(s.source.branchHead, '391449c111c0ba7901674abf3d6a97929a2a6e02'); assert.match(s.source.repository, /not modified/);
  assert.deepEqual(Object.keys(r.bundledSolverProgram), ['solvers/eightmax-5.35/mwcli.exe']); assert.equal(r.bundledSolverProgram['solvers/eightmax-5.35/mwcli.exe'].sha256, MW535);
  let files = id.bundledFiles || id.files; if (Array.isArray(files)) files = Object.fromEntries(files.map((x) => [x.path, x]));
  const names = Object.keys(files); assert.ok(names.length >= 2, 'the identity record names the bundled files');
  for (const [rel, info] of Object.entries(files)) { const p = rel.startsWith('solvers/') ? rel : 'solvers/eightmax-5.35/' + rel; assert.equal(sha(p), typeof info === 'string' ? info : info.sha256, p); }
  const inFolder = []; const walk = (d) => { for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) { const p = d + '/' + e.name; if (e.isDirectory()) walk(p); else inFolder.push(p); } }; walk('solvers');
  const known = new Set(names.map((n) => (n.startsWith('solvers/') ? n : 'solvers/eightmax-5.35/' + n)));
  // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md): Milestone 6.5 adds the engine trust store
  // solvers/TRUSTED-ENGINES.json and one ENGINE-MANIFEST.json per engine folder; an engine added as data files (design 2.3) is accepted
  // only with exactly the files its trusted manifest lists (each SHA-256 checked here), and only when its engineId, manifest SHA-256 and
  // program SHA-256 are pinned in the tests (tests/fixtures/m65/pinned-engines-0370m65.cjs), not merely named by the trust store
  const TRUST = fs.existsSync(path.join(ROOT, 'solvers/TRUSTED-ENGINES.json')) ? json('solvers/TRUSTED-ENGINES.json') : { engines: [] };   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
  assert.deepEqual(require('./fixtures/m65/pinned-engines-0370m65.cjs').trustProblems(TRUST), [], 'every trust store entry is an engine pinned in the tests (engineId, manifest and program SHA-256)');   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
  for (const e of TRUST.engines) { const mf = 'solvers/' + e.engineId + '/ENGINE-MANIFEST.json'; assert.equal(sha(mf), e.manifestSha256, mf); known.add(mf); const m = json(mf); if (m.filesRelativeTo !== 'application') for (const x of m.files) { assert.equal(sha('solvers/' + e.engineId + '/' + x.path), x.sha256); known.add('solvers/' + e.engineId + '/' + x.path); } }   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
  assert.deepEqual(inFolder.filter((p) => !known.has(p) && p !== 'solvers/TRUSTED-ENGINES.json' && !/\/(IDENTITY\.json|README\.txt)$/.test(p)), [], 'nothing else in solvers/');   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
  assert.equal(r.offlineSolverAnalysis.processStartedOnlyBy, 'analysis/mwcli-bridge.cjs');
});

test('versions: host 0.37.0 (assembly 0.37.0.9, 0.37.0-m6.3), driver 0.37.0-m6.2; first READ-ME-FIRST / CHANGELOG entry is Milestone 6.4; START.html is built from the sources', () => {
  const h = read('desktop/DesktopHost.cs'); assert.match(h, /AssemblyFileVersion\("0\.37\.0\.9"\)/); assert.match(h, /AssemblyInformationalVersion\("0\.37\.0-m6\.3"\)/);
  assert.match(read('desktop/input/Driver.cs'), /public const string Version = "0\.37\.0-m6\.2";/);
  // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md): the Milestone 6.4 entries are kept, now below the newer ones (6.6, 6.5): the
  // first entry was 6.4 (the stale texts of design 5.3); tests/version-0370m66.test.cjs checks that the first entry is Milestone 6.6
  const RM = read('READ-ME-FIRST.txt'), i64 = RM.search(/^EIGHTMAX TEST WORKBENCH 0\.37\.0 MILESTONE 6\.4\b/m); assert.ok(i64 >= 0, 'the Milestone 6.4 entry of READ-ME-FIRST.txt');   // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md)
  assert.match(read('docs/CHANGELOG.md'), /^# 0\.37\.0 Milestone 6\.4\b/m);   // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md)
  const rm = RM.slice(i64).split(/\n(?=EIGHTMAX TEST WORKBENCH 0\.37\.0 MILESTONE 6\.3)/)[0];   // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md)
  assert.match(rm, /offline/i); assert.match(rm, /gameplay[^.]*(no|never|does not use)[^.]*solver|solver[^.]*never[^.]*(gameplay|simulator|table)/i, 'the 6.4 entry says gameplay does not use the solver');
  const html = read('START.html'), built = (m) => read(m).replace(/<\/script/g, '<\\/script');
  for (const m of ['src/engine.js', 'src/simulator-controls.js', 'src/hand-state.js']) assert.ok(html.includes(built(m)), 'START.html embeds the current ' + m);
  const ui = 'src/solver-analysis-ui.js'; assert.ok(exists(ui)); assert.ok(html.includes(built(ui)), 'START.html embeds the Solver Analysis section');
  assert.ok(read('dashboard.html').includes('<script src="src/solver-analysis-ui.js"></script>'), 'dashboard.html loads the Solver Analysis section');
});

test('solver separation and safety: gameplay uses no solver, no native decision execution, acceptance limits and memory limits unchanged, no GTO claim', () => {
  const r = json('release-0370-m64.json'), m63 = json('release-0370-m63.json');
  assert.equal(r.nativeDecisionExecution, false); assert.equal(r.acceptanceLimitsChanged, false);
  assert.deepEqual(r.solverConnection, { simulatorUsesSolver: false, importedStrategiesConnectedToGameplay: false, newerEnginesConnected: false, nativeDecisionExecution: false, icmUsedInDecisions: false });
  assert.equal(r.offlineSolverAnalysis.connected, true); assert.equal(r.offlineSolverAnalysis.gtoClaim, false); assert.equal(r.offlineSolverAnalysis.accuracyVerified, false);
  assert.deepEqual(r.safetyUnchanged, m63.safetyUnchanged); assert.deepEqual(r.hostConnections, m63.hostConnections);
  const S = read('tools/resource-sampler-040.cjs'); assert.match(S, /allowedMB = first \* 0\.25 \+ 64/); assert.match(S, /slopeLimitMBPerMin: 2, ok: growthMB <= allowedMB && slope < 2/);
  assert.match(r.memoryJudgement.limits, /^unchanged: growth <= 25 % of the first third \+ 64 MB, slope < 2 MB\/min over the second half/);
  const M = require('../tools/m63-0370-tests.cjs'); assert.equal(M.RELEASE_FILE, 'release-0370-m63.json', 'the Milestone 6.3 runner is unchanged');
  const drvSrc = read('desktop/input/Driver.cs'); for (const k of ['press-interlock', 'not-bundled-simulator', 'raise-unsettled']) assert.ok(drvSrc.includes(k), k);
});

test('documents: the Milestone 6.4 read-me, test-expectation changes, launchers and the Milestone 6.3 records ship with the release', () => {
  for (const f of ['READ-ME-MILESTONE-0.37.0-M6.4-TESTS.txt', 'docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.4.md', 'RUN-0370-MILESTONE6.4-TESTS.cmd', 'tools/m64-0370-tests.cjs', 'tools/make-release-0370m64.py', M63_SUMS,
    'RUN-SOLVER-ANALYSIS.cmd', 'STANDALONE-SOLVER-CHECK.cmd', 'docs/SOLVER-ANALYSIS-0.37.0-M6.4.md']) assert.ok(exists(f), f);
  assert.match(read('READ-ME-MILESTONE-0.37.0-M6.4-TESTS.txt'), /RUN-0370-MILESTONE6\.4-TESTS\.cmd/);
  const x = read('docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.4.md'); assert.match(x, /No acceptance threshold/i);
  for (const f of justified()) assert.ok(exists(f), f + ' (listed as changed) exists');
  for (const f of ['release-0370-m63.json', 'release-0370-m62.json', 'release-0370-m61.json', 'release-0370-m6.json', 'READ-ME-MILESTONE-0.37.0-M6.3-TESTS.txt', 'RUN-0370-MILESTONE6.3-TESTS.cmd', 'docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.3.md', 'tools/m63-0370-tests.cjs']) assert.ok(exists(f), f + ' kept');
});
