'use strict';
// 0.37.0 Milestone 6.5: release wiring (package R) - the release record (no executable rebuilt; every Milestone 6.4 executable, EightMax
// 5.1 and the embedded rules engine unchanged), every Milestone 6.4 file present and unchanged unless the record names it (or it was moved
// byte for byte to keep every ZIP entry at most 120 characters), every new file named by the record, the ZIP limits, the manifest, the
// separation of gameplay and analysis and the documents. The frozen Milestone 6.4 manifest is
// evidence/0.37.0-m65/milestone-6.4-SHA256SUMS.txt (the SHA256SUMS.txt of the 6.4 ZIP adb50299...).
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto'), cp = require('node:child_process');
const ROOT = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8'), exists = (f) => fs.existsSync(path.join(ROOT, f));
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, f))).digest('hex');
const json = (f) => JSON.parse(read(f).replace(/^\uFEFF/, ''));
const RELOC = require('./fixtures/m65/relocated-0370m65.cjs'), ALLOWED = require('./fixtures/m65/allowed-changes-0370m65.cjs');
const M64_ZIP = 'adb50299cfc19cf6a51db3b472bff413de1e2fd3e53883e051844b52ee4b2fe2', MWCLI51 = 'b3e675bfe2ae231e7d637de07886af6b511905d5225db96fe12ce2c3ccab2f72';
const M64_SUMS = 'evidence/0.37.0-m65/milestone-6.4-SHA256SUMS.txt', M64_SUMS_SHA = 'e1de5c745ecab1832fb27adddd955903d96c53dffe854f74dcf7f53e1d3b9ad4';
const MARK = '0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)';
const PROTECTED = /^(src\/(engine\.js|sim-[^/]+\.js|fixture-dealer\.js|hand-ledger\.js|game-state\.js|input-[^/]+\.js|simulator-[^/]+\.js|capture-[^/]+\.js|desktop-host\.js)|desktop\/.+|windows\/.+)$/;
const sumsOf = (f) => new Map(read(f).split('\n').filter(Boolean).map((l) => [l.slice(66), l.slice(0, 64)]));
const GROUPS = ['newModules', 'newTools', 'newTests', 'newTestFixtures', 'newData', 'newDocuments', 'newLaunchers', 'relocatedFiles', 'otherNewFiles'];
function python() { for (const p of ['python3', 'python']) { const r = cp.spawnSync(p, ['--version'], { encoding: 'utf8' }); if (r.status === 0 && /Python 3\./.test(r.stdout + r.stderr)) return p; } return null; }

test('M6.5 release record: no executable rebuilt; every Milestone 6.4 executable byte-identical; EightMax 5.1 and src/engine.js unchanged', () => {
  const r = json('release-0370-m65.json'), m64 = json('release-0370-m64.json');
  assert.equal(r.release, '0.37.0 Milestone 6.5'); assert.equal(r.applicationVersionString, '0.37.0'); assert.equal(r.windowsBinariesRebuilt, false); assert.deepEqual(r.rebuiltExecutables, {});
  assert.deepEqual(Object.keys(r.executables).sort(), Object.keys(m64.executables).sort(), 'the same executables as Milestone 6.4');
  for (const [k, v] of Object.entries(r.executables)) {
    assert.equal(v.rebuiltForMilestone65, false, k); assert.equal(v.sha256, sha(k), k + ' is the recorded file');
    assert.equal(v.milestone64Sha256, m64.executables[k].sha256, k); assert.equal(v.sha256, v.milestone64Sha256, k + ' unchanged since Milestone 6.4');
  }
  assert.equal(r.nativeEngine.sha256, MWCLI51); assert.equal(sha('native/mwcli.exe'), MWCLI51); assert.equal(r.nativeEngine.changed, false);
  assert.equal(r.previousMilestone.sha256, M64_ZIP); assert.equal(r.previousMilestone.archive, 'EightMax-Test-Workbench-0.37.0-Milestone-6.4.zip'); assert.equal(r.previousMilestone.manifestSha256, M64_SUMS_SHA);
  const eng = read('src/engine.js'), vl = eng.match(/^const VERSION='([^']*)';$/m); assert.equal(vl[1], '0.37.0');
  assert.equal(crypto.createHash('sha256').update(eng.replace(vl[0], "const VERSION='0.36.2-dev';")).digest('hex'), 'bde720f4e15acdc97b9468abf24cea0f082f1867044dbf5e6dad2f1b959fa71a', 'src/engine.js unchanged');
});

test('M6.5 release: every Milestone 6.4 file is present and unchanged, relocated byte for byte, or named by the record; every new file is named', () => {
  assert.equal(sha(M64_SUMS), M64_SUMS_SHA, 'the frozen Milestone 6.4 manifest');
  // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md): this test checks the Milestone 6.5 release against Milestone 6.4, so it
  // reads the Milestone 6.5 payload from the frozen Milestone 6.5 manifest (the SHA256SUMS.txt of the 6.5 ZIP 441582d5..., pinned by
  // tests/fixtures/m66/allowed-changes-0370m66.cjs) instead of the working tree, which is Milestone 6.6; the working tree is checked
  // against that manifest and the hand-written Milestone 6.6 list at the end of this test
  const A66 = require('./fixtures/m66/allowed-changes-0370m66.cjs'), m65 = A66.m65Sums(ROOT);   // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md)
  const old = sumsOf(M64_SUMS), r = json('release-0370-m65.json'), { ok: moved, problems } = RELOC.accepted(ROOT, old);
  assert.ok(old.size > 1800, 'the whole Milestone 6.4 payload is listed');
  assert.deepEqual(problems, [], 'every relocation is accepted (original in the 6.4 manifest with the same SHA-256, moved byte for byte)');
  const movedFrom = new Set(moved.values()), changed = [], missing = [];
  for (const [f, h] of old) { if (!m65.has(f)) { if (!movedFrom.has(f)) missing.push(f); } else if (m65.get(f) !== h) changed.push(f); }   // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md)
  assert.deepEqual(missing, [], 'no Milestone 6.4 file is removed (the relocated ones are moved, not removed)');
  // the guard (review finding R-1): the actual changes against the HAND-WRITTEN list, not against the record (which `record` generates
  // from the same difference); the record must then name them too
  assert.deepEqual(ALLOWED.problems(ROOT, changed, old), [], 'every changed Milestone 6.4 file is on the hand-written list (tests/fixtures/m65/allowed-changes-0370m65.cjs) or a documented test change');
  assert.deepEqual([...r.changedModules].sort(), changed.sort(), 'the record lists exactly the changed Milestone 6.4 files');
  assert.deepEqual([...r.removedFiles].sort(), [...movedFrom].sort(), 'the record lists the relocated originals as removed');
  assert.deepEqual([...r.relocatedFiles].sort(), [...moved.keys()].sort(), 'the record lists the relocated files');
  assert.deepEqual(changed.filter((f) => PROTECTED.test(f)), [], 'no gameplay, capture, input, simulator or desktop-host file changed');
  for (const f of changed.filter((x) => x.startsWith('tests/'))) assert.ok(read(f).includes(MARK), f + ' carries the justified-expectation-change comment');
  const named = new Set(['release-0370-m65.json', ...GROUPS.flatMap((g) => r[g])]);
  const now = [...m65.keys()];   // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md)
  assert.deepEqual(now.filter((f) => !old.has(f) && !named.has(f)), [], 'every new file is named by the release record');
  for (const f of named) assert.ok(m65.has(f), f + ' (named by the record) is in the Milestone 6.5 manifest');   // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md)
  // and in the WORKING TREE: every Milestone 6.5 file is present and unchanged, or a Milestone 6.6 change on the hand-written list   // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md)
  const t66 = A66.treeProblems(ROOT);   // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md)
  assert.deepEqual(t66.problems, [], 'no Milestone 6.5 file of the working tree is removed or changed unless the hand-written Milestone 6.6 list allows it');   // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md)
  for (const g of GROUPS) assert.ok(Array.isArray(r[g]), g);
});

test('M6.5 release: the hand-written list refuses an unlisted change of a Milestone 6.3 or 6.4 file and a change of the 535 translation', () => {
  const old = sumsOf(M64_SUMS), changed = [...old.keys()].filter((f) => exists(f) && sha(f) !== old.get(f));
  assert.equal(old.get('src/solver-translate-535.js'), ALLOWED.UNCHANGED['src/solver-translate-535.js'], 'the pin is the Milestone 6.4 SHA-256');
  assert.equal(sha('src/solver-translate-535.js'), ALLOWED.UNCHANGED['src/solver-translate-535.js'], 'src/solver-translate-535.js is unchanged (design section 3)');
  // the cases of the review: a 6.3 tool, the 535 translation and a 6.4 tool changed, and record/manifest re-run (the record then names them)
  const p = ALLOWED.problems(ROOT, [...changed, 'tools/m63-0370-tests.cjs', 'src/solver-translate-535.js', 'tools/m64-0370-tests.cjs'], old);
  assert.ok(p.some((x) => x.startsWith('tools/m63-0370-tests.cjs: a changed Milestone 6.4 file that is not on the hand-written list')), p.join('; '));
  assert.ok(p.some((x) => x.startsWith('tools/m64-0370-tests.cjs: a changed Milestone 6.4 file that is not on the hand-written list')), p.join('; '));
  assert.ok(p.some((x) => x.startsWith('src/solver-translate-535.js: must stay byte-identical')), p.join('; '));
  // a test changed without being documented; a gameplay file; a stale list entry
  assert.ok(ALLOWED.problems(ROOT, [...changed, 'tests/release-033.test.cjs'], old).some((x) => x.startsWith('tests/release-033.test.cjs: a changed test that')));
  assert.ok(ALLOWED.problems(ROOT, [...changed, 'src/engine.js'], old).some((x) => /src\/engine\.js: a gameplay/.test(x)));
  assert.ok(ALLOWED.problems(ROOT, changed.filter((f) => f !== 'dashboard.html'), old).some((x) => x.startsWith('dashboard.html: listed, but not changed')));
  for (const f of Object.keys(ALLOWED.SOURCES)) assert.ok(!f.startsWith('tests/') && !ALLOWED.PROTECTED.test(f), f);
});

test('M6.5 release: the ZIP limits - every entry at most 120 characters with the top folder, every file under 100 MiB; the manifest verifies', () => {
  const sums = sumsOf('SHA256SUMS.txt'), r = json('release-0370-m65.json');
  assert.ok(sums.size > 1900, 'the whole payload is listed');
  const long = [...sums.keys()].filter((f) => ('EightMax-Test-Workbench/' + f).length > 120), big = [...sums.keys()].filter((f) => fs.statSync(path.join(ROOT, f)).size >= 100 * 1024 * 1024);
  assert.deepEqual(long, [], 'every entry fits'); assert.deepEqual(big, [], 'no file of 100 MiB or more');
  const bad = [...sums].filter(([f, h]) => sha(f) !== h).map(([f]) => f); assert.deepEqual(bad, [], 'every listed file has its SHA-256');
  assert.equal(r.zipLimits.maxEntryChars, 120); assert.equal(r.zipLimits.maxFileBytes, 104857600); assert.equal(r.relocation.limitEntryChars, 120);
  const map = RELOC.load(ROOT); assert.equal(r.relocation.files, map.entries.length); assert.equal(r.relocation.mapping, RELOC.MAPPING);
  for (const e of map.entries) { assert.ok(e.originalEntryChars > 120, e.original + ' was too long'); assert.equal(e.relocatedEntryChars, ('EightMax-Test-Workbench/' + e.relocated).length); }
  assert.ok(!exists('examples/engine-fixtures/engine-folders/eightmax-5.24-repository-identity-only'), 'the long engine fixture folder is renamed');
});

test('M6.5 release: bundled solver programs are the trusted and pinned ones; gameplay never uses a solver; no GTO claim; safety unchanged', () => {
  const r = json('release-0370-m65.json'), m64 = json('release-0370-m64.json'), PIN = require('./fixtures/m65/pinned-engines-0370m65.cjs'), trust = json('solvers/TRUSTED-ENGINES.json');
  assert.deepEqual(PIN.trustProblems(trust), []);
  const pinned = PIN.programs(), progs = r.bundledSolverPrograms;
  assert.ok(Object.keys(progs).length >= 2, 'at least EightMax 5.35 and the 5.1 rollback');
  for (const [p, v] of Object.entries(progs)) { assert.equal(sha(p), v.sha256, p); assert.equal(pinned.get(p), v.sha256, p + ' is pinned in the tests'); assert.ok(trust.engines.some((e) => e.engineId === v.engineId && e.programSha256 === v.sha256), p + ' is trusted'); }
  assert.equal(r.nativeDecisionExecution, false); assert.equal(r.acceptanceLimitsChanged, false);
  assert.deepEqual(r.solverConnection, { simulatorUsesSolver: false, importedStrategiesConnectedToGameplay: false, newerEnginesConnected: false, nativeDecisionExecution: false, icmUsedInDecisions: false });
  assert.equal(r.offlineSolverAnalysis.gtoClaim, false); assert.equal(r.offlineSolverAnalysis.accuracyVerified, false); assert.equal(r.offlineSolverAnalysis.processStartedOnlyBy, 'analysis/mwcli-bridge.cjs');
  assert.deepEqual(r.safetyUnchanged, m64.safetyUnchanged); assert.deepEqual(r.hostConnections, m64.hostConnections); assert.deepEqual(r.memoryJudgement, m64.memoryJudgement);
});

test('M6.5 release: documents, launchers and records ship; the expectation changes are documented; the Milestone 6.4 records are kept', () => {
  for (const f of ['READ-ME-MILESTONE-0.37.0-M6.5-TESTS.txt', 'RUN-0370-MILESTONE6.5-TESTS.cmd', 'tools/m65-0370-tests.cjs', 'tools/make-release-0370m65.py', 'docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md', RELOC.MAPPING, M64_SUMS, 'ENGINES.cmd']) assert.ok(exists(f), f);
  assert.match(read('READ-ME-MILESTONE-0.37.0-M6.5-TESTS.txt'), /RUN-0370-MILESTONE6\.5-TESTS\.cmd/); assert.match(read('READ-ME-MILESTONE-0.37.0-M6.5-TESTS.txt'), /Python is NOT needed/);
  const x = read('docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md'), r = json('release-0370-m65.json');
  assert.match(x, /no acceptance threshold changed/i);
  for (const f of r.changedModules.filter((t) => t.startsWith('tests/'))) assert.ok(x.includes('`' + f + '`'), f + ' is listed in the test-expectation changes');
  assert.equal(r.testModes.launcher, 'RUN-0370-MILESTONE6.5-TESTS.cmd'); assert.equal(r.testModes.runner, 'tools/m65-0370-tests.cjs');
  for (const f of ['release-0370-m64.json', 'release-0370-m63.json', 'READ-ME-MILESTONE-0.37.0-M6.4-TESTS.txt', 'RUN-0370-MILESTONE6.4-TESTS.cmd', 'tools/m64-0370-tests.cjs', 'tools/make-release-0370m64.py', 'STANDALONE-SOLVER-CHECK.cmd']) assert.ok(exists(f), f + ' kept');
});

test('M6.5 release tool: the path check of tools/make-release-0370m65.py agrees (Python 3 of the build machine; the PC needs no Python)', (t) => {
  const py = python(); if (!py) { t.skip('NOT RUN: no Python 3 on this machine (the release tool runs on the build machine and in CI only)'); return; }
  const r = cp.spawnSync(py, ['-I', path.join(ROOT, 'tools', 'make-release-0370m65.py'), 'paths'], { encoding: 'utf8', cwd: ROOT, timeout: 120000 });
  assert.equal(r.status, 0, r.stdout + r.stderr); assert.match(r.stdout, /longest entry (\d+)/); assert.ok(Number(/longest entry (\d+)/.exec(r.stdout)[1]) <= 120, r.stdout);
});

test('M6.5 release tool: verify accepts an evidence EightMaxWorkbench.exe only at a mapped path with its recorded SHA-256; --base is a real 6.4 + changes check', (t) => {
  const py = python(); if (!py) { t.skip('NOT RUN: no Python 3 on this machine (the release tool runs on the build machine and in CI only)'); return; }
  const d = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'em65-rel-')), map = RELOC.load(ROOT), e0 = map.entries.find((e) => e.relocated.endsWith('/EightMaxWorkbench.exe'));
  try {
    for (const f of [M64_SUMS, RELOC.MAPPING, e0.relocated]) { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.copyFileSync(path.join(ROOT, f), path.join(d, f)); }
    const e1 = map.entries.find((e) => e.relocated.endsWith('/EightMaxWorkbench.exe') && e.relocated !== e0.relocated);
    fs.mkdirSync(path.dirname(path.join(d, e1.relocated)), { recursive: true }); fs.writeFileSync(path.join(d, e1.relocated), Buffer.concat([fs.readFileSync(path.join(ROOT, e1.relocated)), Buffer.from([0])]));   // one byte added
    fs.mkdirSync(path.join(d, 'evidence', 'planted'), { recursive: true }); fs.writeFileSync(path.join(d, 'evidence', 'planted', 'EightMaxWorkbench.exe'), 'MZ planted');
    const script = [
      'import importlib.util, json, sys, zipfile, zlib',
      "s = importlib.util.spec_from_file_location('mr65', sys.argv[1]); m = importlib.util.module_from_spec(s); s.loader.exec_module(m)",
      'from pathlib import Path',
      "names = [sys.argv[3], sys.argv[4], 'evidence/planted/EightMaxWorkbench.exe', 'desktop/bin/EightMaxWorkbench.exe']",
      "u = m.unexpected_executables(Path(sys.argv[2]), names, {'desktop/bin/EightMaxWorkbench.exe'}, {'path': 'x', 'sha256': 'y'})",
      'zi = lambda b: type("I", (), {"file_size": len(b), "CRC": zlib.crc32(b) & 0xffffffff})()',
      "tree = {'a.txt': b'same', 'b.txt': b'changed', 'n.txt': b'new', 'x.txt': b'silently changed'}",
      "base = {'a.txt': zi(b'same'), 'b.txt': zi(b'old'), 'x.txt': zi(b'old x'), 'gone.txt': zi(b'g'), 'r.txt': zi(b'r')}",
      "rec = {'changedModules': ['b.txt'], 'removedFiles': ['r.txt'], 'newData': ['n.txt']}",
      "p = m.base_problems(sorted(tree), base, lambda n: tree[n], rec)",
      "ok = m.base_problems(['a.txt', 'b.txt', 'n.txt', 'x.txt', 'gone.txt'], base, lambda n: {**tree, 'x.txt': b'old x', 'gone.txt': b'g'}[n], rec)",
      "print(json.dumps({'unexpected': u, 'problems': p, 'clean': ok}))"].join('\n');
    const r = cp.spawnSync(py, ['-I', '-B', '-c', script, path.join(ROOT, 'tools', 'make-release-0370m65.py'), d, e0.relocated, e1.relocated], { encoding: 'utf8', timeout: 60000 });
    assert.equal(r.status, 0, r.stdout + r.stderr); const o = JSON.parse(r.stdout.trim().split('\n').pop());
    assert.deepEqual(o.unexpected, [e1.relocated, 'evidence/planted/EightMaxWorkbench.exe'].sort(), 'a changed relocated copy and a planted evidence program are unexpected; the mapped copy and the Workbench program are not');
    assert.ok(o.problems.some((x) => x.startsWith('x.txt: differs from the 6.4 ZIP')), o.problems.join('; '));
    assert.ok(o.problems.some((x) => x.startsWith('gone.txt: in the 6.4 ZIP, missing')), o.problems.join('; '));
    assert.equal(o.problems.length, 2, o.problems.join('; '));
    assert.deepEqual(o.clean, [], 'the 6.4 entries unchanged, the recorded change different, the removed one absent, the new one named');
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});
