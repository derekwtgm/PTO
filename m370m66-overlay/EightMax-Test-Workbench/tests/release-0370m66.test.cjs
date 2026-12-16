'use strict';
// 0.37.0 Milestone 6.6 (package R-W2): the release record, the evidence-beside split, the documents and launchers of the milestone, and
// the release tool tools/make-release-0370m66.py (structure, determinism, limits, the identity file against the bytes, refusal when a
// named input is missing). The tool needs Python 3 (build machine and CI only; the PC needs no Python): without it those tests are SKIPPED
// with that reason (never a pass). The tests hold in the development tree and in an extracted release ZIP (where the evidence-beside
// files are absent and SHA256SUMS.txt does not list them).
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto'), cp = require('node:child_process'), zlib = require('node:zlib');
const ROOT = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8'), exists = (f) => fs.existsSync(path.join(ROOT, f));
const shaB = (b) => crypto.createHash('sha256').update(b).digest('hex'), sha = (f) => shaB(fs.readFileSync(path.join(ROOT, f)));
const json = (f) => JSON.parse(read(f).replace(/^\uFEFF/, ''));
const A66 = require('./fixtures/m66/allowed-changes-0370m66.cjs'), PIN = require('./fixtures/m65/pinned-engines-0370m65.cjs');
const TOOL = path.join(ROOT, 'tools', 'make-release-0370m66.py'), TOP = 'EightMax-Test-Workbench/';
const ZIP = 'EightMax-Test-Workbench-0.37.0-Milestone-6.6.zip', IDENT = 'BUILD-IDENTITY-0.37.0-Milestone-6.6.json', COMBINED = 'EightMax-Workbench-0.37.0-M6.6-with-EightMax-5.37.zip';
const BESIDE = 'EightMax-Test-Workbench-0.37.0-Milestone-6.6-evidence-beside.zip';
const STAMP = '2026-12-15 12:00:00', MAX_FILE = 100 * 1024 * 1024;
const GROUPS = ['newModules', 'newTools', 'newTests', 'newTestFixtures', 'newData', 'newDocuments', 'newLaunchers', 'newCiDrafts', 'otherNewFiles'];
const sumsOf = (f) => new Map(read(f).split('\n').filter(Boolean).map((l) => [l.slice(66), l.slice(0, 64)]));
function python() { for (const p of ['python3', 'python']) { const r = cp.spawnSync(p, ['--version'], { encoding: 'utf8' }); if (r.status === 0 && /Python 3\./.test(r.stdout + r.stderr)) return p; } return null; }
function gitHead() { const r = cp.spawnSync('git', ['-C', ROOT, 'rev-parse', 'HEAD'], { encoding: 'utf8' }); return r.status === 0 && /^[0-9a-f]{40}$/.test(r.stdout.trim()) ? r.stdout.trim() : null; }
const runTool = (py, args, timeout = 600000) => cp.spawnSync(py, ['-I', TOOL, ...args], { encoding: 'utf8', cwd: ROOT, timeout, env: { ...process.env, EIGHTMAX_NODE: process.execPath } });

/** A minimal ZIP central-directory reader (names, sizes, CRC-32, times, attributes) and a reader of one stored/deflated entry. */
function zipEntries(file) {
  const b = fs.readFileSync(file); let e = b.length - 22; while (e >= 0 && b.readUInt32LE(e) !== 0x06054b50) e--;
  assert.ok(e >= 0, 'end of central directory');
  const n = b.readUInt16LE(e + 10); let p = b.readUInt32LE(e + 16); const out = [];
  for (let i = 0; i < n; i++) {
    assert.equal(b.readUInt32LE(p), 0x02014b50);
    const method = b.readUInt16LE(p + 10), time = b.readUInt16LE(p + 12), date = b.readUInt16LE(p + 14), crc = b.readUInt32LE(p + 16), csize = b.readUInt32LE(p + 20), size = b.readUInt32LE(p + 24);
    const nl = b.readUInt16LE(p + 28), xl = b.readUInt16LE(p + 30), cl = b.readUInt16LE(p + 32), attr = b.readUInt32LE(p + 38), off = b.readUInt32LE(p + 42), name = b.toString('utf8', p + 46, p + 46 + nl);
    const when = `${(date >> 9) + 1980}-${String((date >> 5) & 15).padStart(2, '0')}-${String(date & 31).padStart(2, '0')} ${String(time >> 11).padStart(2, '0')}:${String((time >> 5) & 63).padStart(2, '0')}:${String((time & 31) * 2).padStart(2, '0')}`;
    out.push({ name, method, crc, csize, size, when, mode: (attr >>> 16) & 0o777, off });
    p += 46 + nl + xl + cl;
  }
  return { buf: b, entries: out };
}
function entryData(z, e) { const b = z.buf, p = e.off, nl = b.readUInt16LE(p + 26), xl = b.readUInt16LE(p + 28), d = b.subarray(p + 30 + nl + xl, p + 30 + nl + xl + e.csize); return e.method === 0 ? d : zlib.inflateRawSync(d); }

test('M6.6 release record: no executable rebuilt (all seven byte-identical to Milestone 6.5); EightMax 5.1 and src/engine.js unchanged; 5.37 the default engine', () => {
  const r = json('release-0370-m66.json'), m65 = json('release-0370-m65.json');
  assert.equal(r.release, '0.37.0 Milestone 6.6'); assert.equal(r.applicationVersionString, '0.37.0'); assert.equal(r.windowsBinariesRebuilt, false); assert.deepEqual(r.rebuiltExecutables, {});
  assert.deepEqual(Object.keys(r.executables).sort(), Object.keys(m65.executables).sort());
  for (const [k, v] of Object.entries(r.executables)) { assert.equal(v.sha256, sha(k), k); assert.equal(v.sha256, m65.executables[k].sha256, k + ' unchanged since Milestone 6.5'); assert.equal(v.rebuiltForMilestone66, false); }
  assert.equal(r.nativeEngine.sha256, 'b3e675bfe2ae231e7d637de07886af6b511905d5225db96fe12ce2c3ccab2f72'); assert.equal(r.previousMilestone.sha256, A66.M65_ZIP.sha256); assert.equal(r.previousMilestone.manifestSha256, A66.M65_SUMS_SHA);
  const eng = read('src/engine.js'), vl = eng.match(/^const VERSION='([^']*)';$/m); assert.equal(vl[1], '0.37.0');
  assert.equal(shaB(eng.replace(vl[0], "const VERSION='0.36.2-dev';")), 'bde720f4e15acdc97b9468abf24cea0f082f1867044dbf5e6dad2f1b959fa71a', 'src/engine.js unchanged');
  // the bundled programs: exactly the pinned ones, 5.37 the default (the newest supported engine)
  const progs = r.bundledSolverPrograms, pinned = PIN.programs();
  assert.deepEqual(Object.keys(progs).sort(), [...pinned.keys()].sort());
  for (const [p, v] of Object.entries(progs)) { assert.equal(v.sha256, sha(p), p); assert.equal(pinned.get(p), v.sha256, p); }
  assert.deepEqual(Object.entries(progs).filter(([, v]) => v.default).map(([p, v]) => [p, v.engineId, v.build]), [['solvers/eightmax-5.37/mwcli.exe', 'eightmax-5.37', '7f6da16c6019e6a4']]);
  assert.deepEqual(r.solverConnection, m65.solverConnection); assert.equal(r.offlineSolverAnalysis.gtoClaim, false); assert.equal(r.offlineSolverAnalysis.accuracyVerified, false);
  assert.deepEqual(r.safetyUnchanged, m65.safetyUnchanged); assert.equal(r.acceptanceLimitsChanged, false);
});

test('M6.6 release record: it names exactly the changes against the frozen Milestone 6.5 manifest (development tree and release ZIP alike)', () => {
  const r = json('release-0370-m66.json'), m65 = A66.m65Sums(ROOT), tree = sumsOf('SHA256SUMS.txt'), beside = A66.besideAccepted(ROOT, m65);
  const changed = [...m65].filter(([f, h]) => exists(f) && sha(f) !== h).map(([f]) => f).sort();
  assert.deepEqual([...r.changedModules].sort(), changed, 'changedModules');
  assert.deepEqual(r.removedFiles, []);
  // in the release ZIP the evidence-beside files are neither present nor listed: the record still names them (they ship beside the ZIP)
  const besideNamed = new Set(r.evidenceBeside.files.map((f) => f.path));
  const now = [...tree.keys()].filter((f) => !m65.has(f) && f !== 'release-0370-m66.json').sort(), named = GROUPS.flatMap((g) => r[g]).filter((f) => tree.has(f) || !besideNamed.has(f)).sort();
  assert.deepEqual(named, now, 'every new file of the manifest is named by one group of the record, and only those (evidence-beside files aside)');
  for (const f of besideNamed) assert.ok(tree.has(f) || !exists(f), f + ': an evidence-beside file is either listed or absent');
  assert.deepEqual(A66.treeProblems(ROOT).problems, [], 'the hand-written Milestone 6.6 list accepts every change');
  // the release ZIP form: every absent Milestone 6.5 file is an accepted evidence-beside file
  for (const f of m65.keys()) if (!exists(f)) assert.ok(beside.has(f), f + ' is absent and not an accepted evidence-beside file');
  for (const f of ['tools/make-release-0370m66.py', 'tools/ci-verdict-0370m66.cjs', 'tools/m66-0370-tests.cjs']) assert.ok(r.newTools.includes(f), f);
  assert.ok(r.newLaunchers.includes('RUN-0370-MILESTONE6.6-TESTS.cmd')); assert.ok(r.newDocuments.includes('READ-ME-MILESTONE-0.37.0-M6.6-TESTS.txt'));
  assert.ok(r.newCiDrafts.includes('ci-drafts/windows-0370-m66.yml')); assert.ok(r.newTests.includes('tests/release-0370m66.test.cjs'));
});

test('M6.6 evidence beside the ZIP: only screenshots and compressed logs of the 6.5 / 6.6 evidence; read by no program, test or tool; listed with their SHA-256', () => {
  const r = json('release-0370-m66.json'), eb = r.evidenceBeside, tree = sumsOf('SHA256SUMS.txt'), m65 = A66.m65Sums(ROOT);
  assert.equal(eb.archive, 'EightMax-Test-Workbench-0.37.0-Milestone-6.6-evidence-beside.zip'); assert.ok(eb.files.length >= 1);
  const zipForm = eb.files.some((f) => !tree.has(f.path));
  for (const f of eb.files) {
    assert.match(f.path, A66.BESIDE_RULE, f.path + ' is development evidence');
    if (m65.has(f.path)) assert.equal(m65.get(f.path), f.sha256, f.path + ': the Milestone 6.5 bytes');
    if (zipForm) { assert.ok(!tree.has(f.path) && !exists(f.path), f.path + ' is neither listed nor present in the release ZIP'); }
    else { assert.equal(tree.get(f.path), f.sha256, f.path + ' listed with its SHA-256'); assert.equal(sha(f.path), f.sha256, f.path); assert.equal(fs.statSync(path.join(ROOT, f.path)).size, f.bytes); }
  }
  if (!zipForm) assert.deepEqual([...tree.keys()].filter((f) => A66.BESIDE_RULE.test(f)).sort(), eb.files.map((f) => f.path).sort(), 'the record names every file of the rule');
  // no code reads them: no .js/.cjs/.py/.cmd/.ps1/.html file outside evidence/ names one by its file name (documents may cite them)
  const names = new Set(eb.files.map((f) => path.basename(f.path)).filter((n) => n !== 'shards.log.gz')), hits = [];
  for (const f of tree.keys()) {
    if (!/\.(js|cjs|py|cmd|ps1|html)$/.test(f) || f.startsWith('evidence/') || f === 'tests/release-0370m66.test.cjs' || !exists(f)) continue;
    const c = read(f); for (const n of names) if (c.includes(n) && !(f === 'tests/solver-analysis-ui-0370m65.test.cjs' && n === '07-report-html.png')) hits.push(f + ' names ' + n);
  }
  assert.deepEqual(hits, [], 'evidence-beside files named by code (tests/solver-analysis-ui-0370m65 WRITES 07-report-html.png into its own screenshot folder; it does not read it)');
  const hw = read('analysis/hardware-rule-0370m65.cjs'); assert.ok(!/readFileSync\([^)]*shards\.log\.gz/.test(hw), 'the hardware rule only cites the m2-study log as its evidence');
});

test('M6.6 release: ZIP limits of the manifest - every entry at most 120 characters with the top folder, every file under 100 MiB, every SHA-256 right', () => {
  const sums = sumsOf('SHA256SUMS.txt'), r = json('release-0370-m66.json');
  assert.ok(sums.size > 2500);
  assert.deepEqual([...sums.keys()].filter((f) => (TOP + f).length > 120), []);
  assert.deepEqual([...sums.keys()].filter((f) => fs.statSync(path.join(ROOT, f)).size >= MAX_FILE), []);
  assert.deepEqual([...sums].filter(([f, h]) => sha(f) !== h).map(([f]) => f), []);
  assert.deepEqual([...sums.keys()].filter((f) => /^(test-results|release)\//.test(f)), [], 'no runtime output and no built archive is payload');
  for (const f of ['runtime/node/node.exe', 'runtime/node/LICENSE', 'runtime/node/PROVENANCE.json']) assert.ok(sums.has(f), f + ': the bundled runtime ships (nothing to install)');
  assert.equal(r.zipLimits.maxEntryChars, 120); assert.equal(r.zipLimits.maxFileBytes, MAX_FILE); assert.deepEqual(r.zipLimits.excluded, ['test-results/', 'release/']);
});

test('M6.6 release: documents and launchers - the 6.6 PC tests use only the bundled Node.js; choice S pins the 5.37 program; the 6.5 menu is kept', () => {
  const rd = read('READ-ME-MILESTONE-0.37.0-M6.6-TESTS.txt'), cmd = read('RUN-0370-MILESTONE6.6-TESTS.cmd'), r = json('release-0370-m66.json');
  assert.match(rd, /RUN-0370-MILESTONE6\.6-TESTS\.cmd/); assert.match(rd, /Python is NOT needed/); assert.match(rd, /never\s+a pass/); assert.doesNotMatch(rd, /GTO accuracy (is|of) \d/);
  assert.ok(/\r\n/.test(fs.readFileSync(path.join(ROOT, 'RUN-0370-MILESTONE6.6-TESTS.cmd'), 'latin1')), 'CRLF line ends (cmd.exe)');
  assert.match(cmd, /set "EM_PIN537=15082670bc3ca20870bc347dfdda3f2222a06a97040b5b1f5ad2b901fc2c8f96"/); assert.equal(PIN.ENGINES['eightmax-5.37'].programSha256, '15082670bc3ca20870bc347dfdda3f2222a06a97040b5b1f5ad2b901fc2c8f96');
  assert.match(cmd, /set "EM_BUILD537=7f6da16c6019e6a4"/); assert.match(cmd, /tools\\m66-0370-tests\.cjs/); assert.match(cmd, /RUN-0370-MILESTONE6\.5-TESTS\.cmd/); assert.match(cmd, /RUN-ENDURANCE-0370M66\.cmd" 8h/);
  const M65 = require('../tools/m65-0370-tests.cjs'); assert.deepEqual(M65.launcherRuntimeProblems(ROOT), [], 'every launcher runs only the bundled Node.js');
  assert.deepEqual(r.testModes, { launcher: 'RUN-0370-MILESTONE6.6-TESTS.cmd', runner: 'tools/m66-0370-tests.cjs', instructions: 'READ-ME-MILESTONE-0.37.0-M6.6-TESTS.txt', milestone65: r.testModes.milestone65 });
  for (const f of ['release-0370-m65.json', 'RUN-0370-MILESTONE6.5-TESTS.cmd', 'READ-ME-MILESTONE-0.37.0-M6.5-TESTS.txt', 'tools/m65-0370-tests.cjs', 'tools/make-release-0370m65.py']) assert.ok(exists(f), f + ' kept');
  // the expected-results file of choice S is the committed 5.36 / 5.35 first-integration expectation (5.37 must reproduce it: m66-design 0.4)
  assert.match(read('examples/solver-analysis/first-integration/expected-sha256.txt'), /^state f69a794b/m);
});

test('M6.6 PC test runner: modes, cells and the Linux behaviour (startup checks pass here; the Windows engines are NOT RUN, never a pass)', () => {
  const R = require('../tools/m66-0370-tests.cjs');
  assert.deepEqual(R.MODES['all-short'], ['startup', 'suites', 'engines']);
  assert.deepEqual(R.CELLS.map((c) => [c.engineId, c.expect]), [['eightmax-5.37', 'result'], ['eightmax-5.36', 'result'], ['eightmax-5.35', 'result'], ['eightmax-5.1-rollback', 'result-or-refusal']]);
  assert.throws(() => R.args(['--mode', 'nope']), /Unknown mode/); assert.throws(() => R.args(['--bogus']), /Unknown option/);
  for (const f of R.FILES66) assert.ok(exists(f), f);
  assert.equal(R.cmdLine('ENGINES.cmd', ['select', 'eightmax-5.37']), '/d /c ""' + path.join(ROOT, 'ENGINES.cmd') + '" select eightmax-5.37"');
  const bad = R.startupChecks().filter((c) => !c.ok); assert.deepEqual(bad, [], 'startup checks on this tree');
  const r = R.resultLine([{ name: 'a', class: 'PASS' }, { name: 'b', class: 'NOT RUN' }]); assert.equal(r.class, 'NOT RUN'); assert.match(r.line, /b NOT RUN/);
  assert.equal(R.resultLine([{ name: 'a', class: 'PASS' }, { name: 'b', class: 'TIMED OUT' }]).class, 'NOT RUN', 'TIMED OUT is never a pass');
  if (process.platform !== 'win32') {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'em66-runner-'));
    try {
      const p = cp.spawnSync(process.execPath, [path.join(ROOT, 'tools', 'm66-0370-tests.cjs'), '--mode', 'engines', '--out', out], { encoding: 'utf8', timeout: 120000 });
      assert.equal(p.status, 1, p.stdout + p.stderr); assert.match(p.stdout, /RESULT: NOT RUN/);
      const run = fs.readFileSync(path.join(out, 'last-0370m66-run.txt'), 'utf8').trim(), res = JSON.parse(fs.readFileSync(path.join(run, 'results.json'), 'utf8'));
      assert.equal(res.parts[0].class, 'NOT RUN'); assert.equal(res.parts[0].cells.length, 4); assert.ok(res.parts[0].cells.every((c) => c.class === 'NOT RUN' && /windows-x64/.test(c.detail)));
    } finally { fs.rmSync(out, { recursive: true, force: true }); }
  }
});

test('M6.6 release tool: refusals on a small tree - missing runtime, unlisted file, test-results/ content, a 121-character entry, a wrong evidence-beside entry', (t) => {
  const py = python(); if (!py) { t.skip('NOT RUN: no Python 3 on this machine (the release tool runs on the build machine and in CI only)'); return; }
  const script = [
    'import importlib.util, json, sys, hashlib, shutil, tempfile',
    'from pathlib import Path',
    "s = importlib.util.spec_from_file_location('mr66', sys.argv[1]); m = importlib.util.module_from_spec(s); s.loader.exec_module(m)",
    'base = Path(tempfile.mkdtemp())',
    'def tree(files, sums_extra=None, record=None):',
    "    r = base / ('t%d' % len(list(base.iterdir()))); r.mkdir()",
    "    files = dict(files); files.setdefault('release-integrity-policy.json', Path(sys.argv[2]).read_text()); files.setdefault('release-0370-m66.json', json.dumps(record or {'evidenceBeside': {'files': []}}))",
    '    for k, v in files.items(): (r / k).parent.mkdir(parents=True, exist_ok=True); (r / k).write_text(v)',
    "    rows = [(hashlib.sha256((r / k).read_bytes()).hexdigest(), k) for k in sorted(files) if not k.startswith('test-results/')] + list(sums_extra or [])",
    "    (r / 'SHA256SUMS.txt').write_text(''.join(h + '  ' + n + '\\n' for h, n in sorted(rows, key=lambda x: x[1])))",
    '    return r',
    "rt = {'runtime/node/node.exe': 'n', 'runtime/node/LICENSE': 'l', 'runtime/node/PROVENANCE.json': '{}'}",
    'out = {}',
    'def attempt(key, r):',
    '    try: m.checked_names(r); out[key] = "accepted"',
    '    except SystemExit as e: out[key] = str(e)',
    "attempt('ok', tree(dict(rt, **{'a.txt': 'x'})))",
    "attempt('noRuntime', tree({'a.txt': 'x', 'runtime/node/node.exe': 'n'}))",
    "r = tree(dict(rt, **{'a.txt': 'x'})); (r / 'b.txt').write_text('unlisted'); attempt('unlisted', r)",
    "attempt('testResults', tree(dict(rt, **{'a.txt': 'x'}), sums_extra=[('0' * 64, 'test-results/x.txt')]))",
    "attempt('releaseDir', tree(dict(rt, **{'release/x.zip': 'z'})))",
    "attempt('long', tree(dict(rt, **{'d/' + 'x' * (120 - len('EightMax-Test-Workbench/d/') + 1): 'y'})))",
    "attempt('besideOutsideRule', tree(dict(rt, **{'a.txt': 'x'}), record={'evidenceBeside': {'files': [{'path': 'a.txt', 'sha256': hashlib.sha256(b'x').hexdigest()}]}}))",
    "attempt('besideNotNamed', tree(dict(rt, **{'evidence/0.37.0-m66/ui/s.png': 'p'})))",
    'names, bes, sums = m.checked_names(tree(dict(rt, **{"evidence/0.37.0-m66/ui/s.png": "p", "a.txt": "x"}), record={"evidenceBeside": {"files": [{"path": "evidence/0.37.0-m66/ui/s.png", "sha256": hashlib.sha256(b"p").hexdigest()}]}}))',
    "out['split'] = {'names': names, 'beside': bes, 'sums': sums.decode()}",
    'items = [("EightMax-Test-Workbench/a.txt", b"x" * 1000), ("EightMax-Test-Workbench/s.sh", b"#!/bin/sh\\n")]',
    "z1, z2 = base / 'z1.zip', base / 'z2.zip'; a = m.write_zip(z1, items); b = m.write_zip(z2, items)",
    "out['det'] = [a['sha256'] == b['sha256'], z1.read_bytes() == z2.read_bytes(), a['entryTime'], a['longestEntryChars']]",
    "try: m.write_zip(base / 'z3.zip', [('x' * 121, b'')]); out['zipLong'] = 'accepted'",
    'except SystemExit as e: out["zipLong"] = str(e)',
    "out['local'] = [bool(m.LOCAL_PATH.search(x)) for x in ['/home/someone/x', '<home>/x', 'C:\\\\Users\\\\me\\\\x', '%LOCALAPPDATA%\\\\x', '/tmp/claude-0/x', 'C:\\\\EightMax\\\\']]",
    'shutil.rmtree(base)',
    'print(json.dumps(out))'].join('\n');
  const r = cp.spawnSync(py, ['-I', '-B', '-c', script, TOOL, path.join(ROOT, 'release-integrity-policy.json')], { encoding: 'utf8', timeout: 60000 });
  assert.equal(r.status, 0, r.stdout + r.stderr); const o = JSON.parse(r.stdout.trim().split('\n').pop());
  assert.equal(o.ok, 'accepted', 'a well-formed small tree passes checked_names');
  assert.match(o.noRuntime, /^REFUSED: the bundled runtime is incomplete.*runtime\/node\/LICENSE/);
  assert.match(o.unlisted, /^REFUSED: payload files not in SHA256SUMS.txt: b\.txt/);
  assert.match(o.testResults, /^REFUSED: .*(test-results|manifest mismatch)/);
  assert.match(o.releaseDir, /^REFUSED: test-results\/ or release\/ content listed: release\/x\.zip/);
  assert.match(o.long, /^REFUSED: entries longer than 120 characters/);
  assert.match(o.besideOutsideRule, /^REFUSED: evidenceBeside names a\.txt, which is not development evidence/);
  assert.match(o.besideNotNamed, /^REFUSED: evidenceBeside of release-0370-m66\.json does not name exactly the files of its rule/);
  assert.deepEqual(o.split.beside, ['evidence/0.37.0-m66/ui/s.png']); assert.ok(!o.split.names.includes('evidence/0.37.0-m66/ui/s.png')); assert.ok(o.split.names.includes('SHA256SUMS.txt'));
  assert.doesNotMatch(o.split.sums, /s\.png/, 'the ZIP manifest does not list the beside file'); assert.match(o.split.sums, /  a\.txt\n/);
  assert.deepEqual(o.det, [true, true, STAMP, 'EightMax-Test-Workbench/a.txt'.length]);
  assert.match(o.zipLong, /^REFUSED: entry longer than 120 characters/);
  assert.deepEqual(o.local, [true, false, true, false, true, false]);
});

test('M6.6 release tool: the ZIP twice from this tree - byte-identical, every limit, the identity file against the bytes, verify; the evidence-beside archive', (t) => {
  const py = python(); if (!py) { t.skip('NOT RUN: no Python 3 on this machine (the release tool runs on the build machine and in CI only)'); return; }
  if (!sumsOf('SHA256SUMS.txt').has('evidence/0.37.0-m66/milestone-6.5-SHA256SUMS.txt') || json('release-0370-m66.json').evidenceBeside.files.some((f) => !exists(f.path))) { t.skip('NOT RUN: this is an extracted release ZIP (its evidence-beside files are not here); the ZIP is built from the development or assembled tree'); return; }
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'em66-rel-')), head = gitHead() || '0'.repeat(40);
  try {
    const ids = [];
    for (const k of ['a', 'b']) {
      const r = runTool(py, ['package', path.join(d, k, ZIP), '--tree', ROOT, '--workbench-commit', head]);
      assert.equal(r.status, 0, r.stdout + r.stderr); ids.push(fs.readFileSync(path.join(d, k, IDENT)));
    }
    const za = fs.readFileSync(path.join(d, 'a', ZIP)), zb = fs.readFileSync(path.join(d, 'b', ZIP));
    assert.ok(za.equals(zb), 'two builds from the same tree are byte-identical'); assert.ok(ids[0].equals(ids[1]), 'and so are the identity files');
    assert.ok(fs.readFileSync(path.join(d, 'a', BESIDE)).equals(fs.readFileSync(path.join(d, 'b', BESIDE))), 'and the evidence-beside archives');
    const id = JSON.parse(ids[0]), z = zipEntries(path.join(d, 'a', ZIP)), names = z.entries.map((e) => e.name);
    // the identity file against the bytes
    assert.equal(id.zip.sha256, shaB(za)); assert.equal(id.zip.bytes, za.length); assert.equal(id.zip.entries, names.length); assert.equal(id.zip.longestEntryChars, Math.max(...names.map((n) => n.length)));
    assert.equal(id.workbench.commit, head); assert.equal(id.workbench.source, 'assembled-tree'); assert.equal(id.workbench.version, '0.37.0-m6.6');
    const trust = json('solvers/TRUSTED-ENGINES.json').engines;
    assert.deepEqual(id.engines.map((e) => e.engineId), ['eightmax-5.37', 'eightmax-5.36', 'eightmax-5.35', 'eightmax-5.1-rollback']); assert.equal(id.defaultEngine, 'eightmax-5.37');
    for (const e of id.engines) {
      const tr = trust.find((x) => x.engineId === e.engineId); assert.deepEqual([e.build, e.programSha256, e.manifestSha256, e.status], [tr.build, tr.programSha256, tr.manifestSha256, tr.status], e.engineId);
      const ze = z.entries.find((x) => x.name === TOP + e.program); assert.ok(ze, e.program + ' is in the ZIP'); assert.equal(shaB(entryData(z, ze)), e.programSha256, e.program + ' bytes in the ZIP'); assert.equal(ze.size, e.programBytes);
    }
    for (const [k, v] of Object.entries(id.executables)) assert.equal(shaB(entryData(z, z.entries.find((x) => x.name === TOP + k))), v, k);
    assert.equal(id.runtime.node.sha256, json('release-0370-m65.json').executables['runtime/node/node.exe'].sha256);
    // structure and limits
    assert.ok(names.every((n) => n.startsWith(TOP)), 'one top folder'); assert.ok(names.every((n) => n.length <= 120)); assert.ok(z.entries.every((e) => e.size < MAX_FILE)); assert.ok(za.length < MAX_FILE);
    assert.ok(z.entries.every((e) => e.when === STAMP), 'every entry has the fixed time'); assert.ok(z.entries.every((e) => e.mode === (e.name.endsWith('.sh') ? 0o755 : 0o644)));
    assert.deepEqual(names, [...names].sort(), 'sorted entries');
    assert.deepEqual(names.filter((n) => /^EightMax-Test-Workbench\/(test-results|release|\.git)\//.test(n)), []);
    for (const f of ['runtime/node/node.exe', 'runtime/node/LICENSE', 'runtime/node/PROVENANCE.json', 'release-0370-m66.json', 'RUN-0370-MILESTONE6.6-TESTS.cmd', 'READ-ME-MILESTONE-0.37.0-M6.6-TESTS.txt']) assert.ok(names.includes(TOP + f), f);
    const zs = entryData(z, z.entries.find((e) => e.name === TOP + 'SHA256SUMS.txt')).toString('utf8'), listed = zs.split('\n').filter(Boolean).map((l) => l.slice(66));
    assert.equal(shaB(Buffer.from(zs)), id.workbench.manifest.sha256); assert.equal(id.workbench.manifest.treeManifestSha256, sha('SHA256SUMS.txt'));
    assert.deepEqual([...listed, 'SHA256SUMS.txt'].sort(), names.map((n) => n.slice(TOP.length)).sort(), 'the ZIP manifest lists exactly the ZIP payload');
    const eb = json('release-0370-m66.json').evidenceBeside.files.map((f) => f.path);
    assert.deepEqual(eb.filter((f) => names.includes(TOP + f) || listed.includes(f)), [], 'no evidence-beside file in the ZIP or its manifest');
    const bz = zipEntries(path.join(d, 'a', BESIDE)), bnames = bz.entries.map((e) => e.name);
    assert.deepEqual(bnames, ['EVIDENCE-BESIDE-SHA256SUMS.txt', ...eb.sort().map((f) => TOP + f)]); assert.equal(id.evidenceBeside.sha256, shaB(fs.readFileSync(path.join(d, 'a', BESIDE))));
    for (const e of bz.entries.slice(1)) assert.equal(shaB(entryData(bz, e)), sha(e.name.slice(TOP.length)), e.name);
    assert.doesNotMatch(ids[0].toString(), /\/home\/|\/tmp\/|\/root\/|[A-Z]:\\\\/, 'the identity file names no local path');
    const v = runTool(py, ['verify', path.join(d, 'a', ZIP), path.join(d, 'a', IDENT), path.join(d, 'verify.json')]);
    assert.equal(v.status, 0, v.stdout.slice(-3000) + v.stderr); const vr = JSON.parse(fs.readFileSync(path.join(d, 'verify.json'), 'utf8'));
    assert.equal(vr.ok, true); assert.ok(Object.entries(vr.identity).every(([k, x]) => k === 'file' || x === true)); assert.equal(vr.releaseIntegrity.exitCode, 0);
    // a changed identity file is caught by verify
    const bad = JSON.parse(ids[0]); bad.engines[0].programSha256 = '0'.repeat(64); fs.writeFileSync(path.join(d, 'bad.json'), JSON.stringify(bad));
    const v2 = runTool(py, ['verify', path.join(d, 'a', ZIP), path.join(d, 'bad.json')]); assert.equal(v2.status, 1); assert.match(v2.stdout, /"engines": false/);
    // the evidence-beside archive against the ZIP and the identity (review R-W2 MINOR-4): ZIP + beside archive = the tree manifest
    const vb = runTool(py, ['verify-beside', path.join(d, 'a', BESIDE), path.join(d, 'a', ZIP), path.join(d, 'a', IDENT), path.join(d, 'vb.json')]);
    assert.equal(vb.status, 0, vb.stdout.slice(-3000) + vb.stderr); const vbr = JSON.parse(fs.readFileSync(path.join(d, 'vb.json'), 'utf8'));
    assert.equal(vbr.ok, true); assert.equal(vbr.unionManifestSha256, sha('SHA256SUMS.txt')); assert.equal(vbr.treeManifestSha256, sha('SHA256SUMS.txt')); assert.equal(vbr.named, eb.length);
    assert.deepEqual([vbr.missing, vbr.notNamed, vbr.sha256Mismatches, vbr.alsoInZip, vbr.otherEntries], [[], [], [], [], []]); assert.equal(vbr.listOk, true);
    // ... and it fails on a beside archive without one of its files, and on an identity whose tree manifest is another
    const cut = cp.spawnSync(py, ['-I', '-c', "import zipfile,sys\nzi=zipfile.ZipFile(sys.argv[1]); zo=zipfile.ZipFile(sys.argv[2],'w',zipfile.ZIP_DEFLATED)\nfor i in zi.infolist()[:-1]: zo.writestr(i, zi.read(i))\nzo.close()", path.join(d, 'a', BESIDE), path.join(d, 'cut.zip')], { encoding: 'utf8' });
    assert.equal(cut.status, 0, cut.stderr);
    const vb2 = runTool(py, ['verify-beside', path.join(d, 'cut.zip'), path.join(d, 'a', ZIP), path.join(d, 'a', IDENT)]); assert.equal(vb2.status, 1); assert.match(vb2.stdout, /"missing": \[\n\s+"evidence\//);
    const bad2 = JSON.parse(ids[0]); bad2.workbench.manifest.treeManifestSha256 = '0'.repeat(64); fs.writeFileSync(path.join(d, 'bad2.json'), JSON.stringify(bad2));
    const vb3 = runTool(py, ['verify-beside', path.join(d, 'a', BESIDE), path.join(d, 'a', ZIP), path.join(d, 'bad2.json')]); assert.equal(vb3.status, 1); assert.match(vb3.stdout, /"ok": false/);
    const dirty = gitHead() ? cp.spawnSync('git', ['-C', ROOT, 'status', '--porcelain'], { encoding: 'utf8' }).stdout.trim() : 'no git';
    if (dirty) t.diagnostic('the build from the committed tree (--commit HEAD) is NOT RUN here: ' + (gitHead() ? 'the working tree has uncommitted changes' : 'not a git checkout'));
    else {
      // the committed tree (git archive of HEAD): the identity names the commit and the source kind; the same ZIP as from the clean tree
      const g = runTool(py, ['package', path.join(d, 'g', ZIP), '--commit', 'HEAD']); assert.equal(g.status, 0, g.stdout + g.stderr);
      const gi = JSON.parse(fs.readFileSync(path.join(d, 'g', IDENT), 'utf8')); assert.equal(gi.workbench.commit, head); assert.equal(gi.workbench.source, 'git-commit');
      assert.deepEqual(gi.engines, id.engines); assert.ok(fs.readFileSync(path.join(d, 'g', ZIP)).equals(za), 'a clean checkout gives the same ZIP as its commit');
    }
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

test('M6.6 release tool: the combined standalone package - layout, the same Workbench entries, the 5.37 documents; refused when a named document is missing', (t) => {
  const py = python(); if (!py) { t.skip('NOT RUN: no Python 3 on this machine (the release tool runs on the build machine and in CI only)'); return; }
  if (json('release-0370-m66.json').evidenceBeside.files.some((f) => !exists(f.path))) { t.skip('NOT RUN: this is an extracted release ZIP; the combined package is built from the development or assembled tree'); return; }
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'em66-comb-')), docs = path.join(d, 'em537 docs'), head = gitHead() || '0'.repeat(40);
  const DOCS = ['README.txt', 'RELEASE-5.37.md', 'BUILD-IDENTITY-5.37.md', 'API-COMPATIBILITY-5.37.md', 'PC-TESTS-5.37.md'];
  try {
    fs.mkdirSync(docs);
    // stand-in documents (the real ones are in the 5.37 tree, outside this package); the build identity must name the bundled build and program
    for (const n of DOCS) fs.writeFileSync(path.join(docs, n), n === 'BUILD-IDENTITY-5.37.md' ? 'build 7f6da16c6019e6a4\nmwcli.exe 15082670bc3ca20870bc347dfdda3f2222a06a97040b5b1f5ad2b901fc2c8f96\n' : 'EightMax 5.37 ' + n + '\n');
    const c = runTool(py, ['combined', path.join(d, 'out', COMBINED), '--solver-docs', docs, '--tree', ROOT, '--workbench-commit', head]);
    assert.equal(c.status, 0, c.stdout + c.stderr);
    const z = zipEntries(path.join(d, 'out', COMBINED)), names = z.entries.map((e) => e.name), id = JSON.parse(fs.readFileSync(path.join(d, 'out', COMBINED.replace(/\.zip$/, '.identity.json')), 'utf8'));
    assert.deepEqual([...new Set(names.map((n) => n.split('/')[0]))].sort(), ['EightMax-5.37', 'EightMax-Test-Workbench', 'READ-ME.txt']);
    assert.deepEqual(names.filter((n) => n.startsWith('EightMax-5.37/')).sort(), DOCS.map((n) => 'EightMax-5.37/' + n).sort());
    assert.ok(names.every((n) => n.length <= 120)); assert.ok(fs.statSync(path.join(d, 'out', COMBINED)).size < MAX_FILE); assert.ok(z.entries.every((e) => e.when === STAMP));
    assert.equal(id.zip.sha256, shaB(fs.readFileSync(path.join(d, 'out', COMBINED)))); assert.equal(id.kind, 'combined-standalone-package'); assert.equal(id.defaultEngine, 'eightmax-5.37');
    for (const s of id.solverDocuments) assert.equal(s.sha256, shaB(fs.readFileSync(path.join(docs, s.name))), s.name);
    const readme = entryData(z, z.entries.find((e) => e.name === 'READ-ME.txt')).toString('utf8');
    assert.match(readme, /Nothing needs to be installed/); assert.match(readme, /7f6da16c6019e6a4/); assert.match(readme, /15082670bc3ca20870bc347dfdda3f2222a06a97040b5b1f5ad2b901fc2c8f96/); assert.match(readme, new RegExp(head));
    assert.match(readme, /evidence-beside/); assert.match(readme, /into its OWN new folder, never over EightMax-Test-Workbench\\/); assert.match(readme, /\r\n/); assert.doesNotMatch(readme, /\/home\/|\/tmp\//);
    // the Workbench entries are those of the Workbench ZIP: the same names, sizes and CRC-32
    const p = runTool(py, ['package', path.join(d, 'wb', ZIP), '--tree', ROOT, '--workbench-commit', head]); assert.equal(p.status, 0, p.stdout + p.stderr);
    const w = zipEntries(path.join(d, 'wb', ZIP)).entries.map((e) => [e.name, e.size, e.crc]);
    assert.deepEqual(z.entries.filter((e) => e.name.startsWith(TOP)).map((e) => [e.name, e.size, e.crc]), w);
    const v = runTool(py, ['verify', path.join(d, 'out', COMBINED), path.join(d, 'out', COMBINED.replace(/\.zip$/, '.identity.json')), path.join(d, 'cv.json')]);
    assert.equal(v.status, 0, v.stdout.slice(-3000)); const cv = JSON.parse(fs.readFileSync(path.join(d, 'cv.json'), 'utf8'));
    assert.equal(cv.solverDocumentsOk, true); assert.equal(cv.identity.solverDocuments, true, 'each 5.37 document in the ZIP has the SHA-256 the identity names');
    // a 5.37 document SHA-256 of the identity that is not that of the ZIP's document is caught by verify (review R-W2 NIT-8)
    const idc = JSON.parse(fs.readFileSync(path.join(d, 'out', COMBINED.replace(/\.zip$/, '.identity.json')), 'utf8')); idc.solverDocuments[1].sha256 = '0'.repeat(64);
    fs.writeFileSync(path.join(d, 'badc.json'), JSON.stringify(idc));
    const vc = runTool(py, ['verify', path.join(d, 'out', COMBINED), path.join(d, 'badc.json')]); assert.equal(vc.status, 1); assert.match(vc.stdout, /"solverDocuments": false/);
    // refusals: a named document missing (nothing is skipped), a build identity of another build, a local path in a document
    fs.renameSync(path.join(docs, 'PC-TESTS-5.37.md'), path.join(d, 'moved.md'));
    const m = runTool(py, ['combined', path.join(d, 'r1', COMBINED), '--solver-docs', docs, '--tree', ROOT, '--workbench-commit', head]);
    assert.equal(m.status, 1); assert.match(m.stderr, /REFUSED: named 5\.37 document\(s\) missing from the solver folder: PC-TESTS-5\.37\.md/); assert.ok(!fs.existsSync(path.join(d, 'r1', COMBINED)), 'no ZIP written');
    fs.renameSync(path.join(d, 'moved.md'), path.join(docs, 'PC-TESTS-5.37.md'));
    fs.writeFileSync(path.join(docs, 'BUILD-IDENTITY-5.37.md'), 'build e8192df0b53af998\n');
    const b = runTool(py, ['combined', path.join(d, 'r2', COMBINED), '--solver-docs', docs, '--tree', ROOT, '--workbench-commit', head]);
    assert.equal(b.status, 1); assert.match(b.stderr, /REFUSED: BUILD-IDENTITY-5\.37\.md does not name 7f6da16c6019e6a4/);
    fs.writeFileSync(path.join(docs, 'BUILD-IDENTITY-5.37.md'), 'build 7f6da16c6019e6a4 15082670bc3ca20870bc347dfdda3f2222a06a97040b5b1f5ad2b901fc2c8f96\n'); fs.writeFileSync(path.join(docs, 'README.txt'), 'built in /home/someone/em537\n');
    const l = runTool(py, ['combined', path.join(d, 'r3', COMBINED), '--solver-docs', docs, '--tree', ROOT, '--workbench-commit', head]);
    assert.equal(l.status, 1); assert.match(l.stderr, /REFUSED: README\.txt names a local path/);
    const n = runTool(py, ['combined', path.join(d, 'r4', COMBINED), '--tree', ROOT, '--workbench-commit', head]); assert.equal(n.status, 1); assert.match(n.stderr, /REFUSED: combined needs --solver-docs/);
    const s = runTool(py, ['package', path.join(d, 'r5', ZIP), '--tree', ROOT]); assert.equal(s.status, 1); assert.match(s.stderr, /--workbench-commit/);
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

test('M6.6 evidence beside the ZIP: it is extracted into its own folder, never over the Workbench folder (review R-W2 MAJOR-1); the size behind the split is measured', () => {
  // the ZIP's SHA256SUMS.txt lists exactly the ZIP's files: beside files extracted into the Workbench folder would be unlisted there
  // (release-integrity WARNINGs, and this file's and manifest-0370m66's "listed or absent" checks FAIL), so no text may tell users to
  const r = json('release-0370-m66.json'), tool = read('tools/make-release-0370m66.py');
  for (const [name, text] of [['release-0370-m66.json evidenceBeside', JSON.stringify(r.evidenceBeside)], ['tools/make-release-0370m66.py', tool], ['READ-ME-MILESTONE-0.37.0-M6.6-TESTS.txt', read('READ-ME-MILESTONE-0.37.0-M6.6-TESTS.txt')]]) {
    assert.doesNotMatch(text, /extract(s|ed|ing)? (it |that archive )?over|restores? the complete tree/i, name + ' tells users to extract the beside archive over the Workbench folder');
  }
  assert.match(r.evidenceBeside.why, /extract it into its own folder, never over the Workbench folder/);
  // the measurement (tools/make-release-0370m66.py fullsize): one ZIP of the whole payload is 100 MiB or more, so the split is needed
  const m = json('evidence/0.37.0-m66/release-full-payload-size.json');
  assert.equal(m.format, 'eightmax-release-full-payload-size'); assert.equal(m.tool, 'tools/make-release-0370m66.py fullsize'); assert.ok(/^[0-9a-f]{40}$/.test(m.workbenchCommit));
  assert.equal(m.limitBytes, MAX_FILE); assert.ok(m.fullZipBytes >= MAX_FILE); assert.equal(m.splitNeeded, true); assert.equal(m.fullZipBelowLimit, false);
  assert.equal(m.evidenceBesideFiles, r.evidenceBeside.files.length);
  const cited = m.fullZipBytes.toLocaleString('en-US');
  assert.match(read('docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md'), new RegExp(cited.replace(/,/g, ',') + ' bytes'), 'the document cites the measured size ' + cited);
  assert.doesNotMatch(tool, /108,853,976/, 'the tool no longer states an unmeasured size');
});
