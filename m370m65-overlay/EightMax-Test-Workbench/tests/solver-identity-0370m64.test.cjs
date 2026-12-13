'use strict';
// 0.37.0 Milestone 6.4: identity of the bundled EightMax 5.35 solver (analysis/solver-identity.cjs, solvers/eightmax-5.35/IDENTITY.json).
// Hashes are checked before anything runs; a changed file or a wrong build id is refused. The real build-id check runs when locate()
// finds a runnable 5.35 mwcli (bundled exe on Windows, EIGHTMAX_M64_MWCLI elsewhere) and is skipped otherwise.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const SI = require('../analysis/solver-identity.cjs');

const ROOT = path.join(__dirname, '..'), FOLDER = path.join(ROOT, 'solvers', 'eightmax-5.35'), FAKE = path.join(__dirname, 'fixtures', 'm64-fake-mwcli.cjs');
const shaOf = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const tmp = (p) => fs.mkdtempSync(path.join(os.tmpdir(), p));
function walk(dir, rel) { let out = []; for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const r = rel ? rel + '/' + e.name : e.name; out = out.concat(e.isDirectory() ? walk(path.join(dir, e.name), r) : [r]); } return out; }
function copyRecordRoot(mutate) {
  const root = tmp('m64-ident-root-'), dst = path.join(root, 'solvers', 'eightmax-5.35'); fs.mkdirSync(dst, { recursive: true });
  const rec = JSON.parse(fs.readFileSync(path.join(FOLDER, 'IDENTITY.json'), 'utf8')); if (mutate) mutate(rec);
  fs.writeFileSync(path.join(dst, 'IDENTITY.json'), JSON.stringify(rec, null, 1)); return root;
}

test('M6.4 identity: the pinned constants and IDENTITY.json agree (version, build, archive, repository, every bundled file, Linux and rollback hashes)', () => {
  const r = SI.readIdentityRecord();
  assert.equal(r.ok, true, r.message); assert.deepEqual(r.problems, []);
  const rec = r.record, P = SI.PINNED;
  assert.equal(rec.version, '5.35'); assert.equal(rec.build, '2e68f567199245a4'); assert.equal(rec.solver.version, '5.35'); assert.equal(rec.solver.build, '2e68f567199245a4'); assert.equal(P.buildIdLine, 'EightMaxBuild=2e68f567199245a4');
  assert.equal(rec.archive.name, 'EightMax-Windows-5.35.zip'); assert.equal(rec.archive.sha256, '62a8789ae4afeecdd7bb9dd3f065a0494c75be374d51c2fa5f207d7d9bc75a21'); assert.equal(rec.archive.bytes, 103834382);
  assert.deepEqual([rec.repository.name, rec.repository.branch, rec.repository.head.slice(0, 7), rec.repository.buildCommit], ['derekwtgm/pie', 'ccr-41954eea-d8hzru', '391449c', 'c70092b']);
  assert.deepEqual(rec.bundledFiles.map((b) => [b.path, b.bytes, b.sha256]), P.bundled.map((b) => [b.path, b.bytes, b.sha256]));
  assert.equal(P.windowsMwcli.sha256, '621f81b13ddfd69b30ad144f3a6f83dabadb167b578ef6352e1704f6cf43a841'); assert.equal(P.windowsMwcli.bytes, 4821504);
  assert.equal(rec.linuxReproducibleBuild.sha256, '28c32ebe60e17a069703a3502ea8eb2b56022e5b7c9e30ac14907d0651666e58'); assert.equal(rec.linuxReproducibleBuild.bundled, false);
  assert.deepEqual(rec.notBundled.map((x) => x.path), ['EightMax/EightMax.exe', 'EightMax/eqtime.exe', 'EightMax/gpustress.exe', 'EightMax/source/']);
  assert.equal(rec.rollback.sha256, 'b3e675bfe2ae231e7d637de07886af6b511905d5225db96fe12ce2c3ccab2f72');
  assert.equal(rec.gtoClaim, false); assert.equal(rec.accuracyVerified, false);
  assert.ok(Object.isFrozen(SI) && Object.isFrozen(SI.PINNED) && Object.isFrozen(SI.PINNED.bundled) && Object.isFrozen(SI.PINNED.bundled[0]));
});

test('M6.4 identity: a changed or missing IDENTITY.json is refused (and nothing is hashed or started)', async () => {
  const roots = [];
  try {
    for (const [what, mutate] of [['build', (r) => { r.build = '7d08acc7eb4577ee'; }], ['solver.build', (r) => { r.solver.build = '7d08acc7eb4577ee'; }], ['mwcli sha', (r) => { r.bundledFiles[0].sha256 = '0'.repeat(64); }],
      ['a dropped file', (r) => { r.bundledFiles.pop(); }], ['version', (r) => { r.version = '5.34'; }], ['linux sha', (r) => { r.linuxReproducibleBuild.sha256 = 'f'.repeat(64); }], ['archive', (r) => { r.archive.bytes += 1; }],
      ['repository', (r) => { r.repository.head = 'deadbeef'; }]]) {
      const root = copyRecordRoot(mutate); roots.push(root);
      const r = SI.readIdentityRecord({ root });
      assert.equal(r.ok, false, what); assert.equal(r.code, 'identity-record-mismatch', what); assert.ok(r.problems.length >= 1);
      const v = await SI.verify(path.join(FOLDER, 'mwcli.exe'), { root });
      assert.equal(v.ok, false); assert.equal(v.code, 'identity-record-mismatch'); assert.equal(v.checks.sha256, 'not-run'); assert.equal(v.checks.buildId, 'not-run');
    }
    const empty = tmp('m64-ident-empty-'); roots.push(empty);
    assert.equal(SI.readIdentityRecord({ root: empty }).code, 'identity-record-missing');
    assert.equal((await SI.verify(path.join(FOLDER, 'mwcli.exe'), { root: empty })).code, 'identity-record-missing');
    assert.deepEqual(SI.crossCheck(null), ['the record is not an object']);
  } finally { for (const r of roots) fs.rmSync(r, { recursive: true, force: true }); }
});

test('M6.4 identity: every bundled file has its pinned size and SHA-256 and equals the record; the folder holds nothing else', async () => {
  const c = await SI.checkBundledFiles();
  assert.equal(c.ok, true, c.problems.join('; ')); assert.equal(c.files.length, 16); assert.ok(c.files.every((x) => x.ok));
  // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md): Milestone 6.5 adds the engine manifest
  // ENGINE-MANIFEST.json to this folder (design 2.3); it is accepted only as the manifest pinned by the shipped trust store, and it must
  // list exactly the other files of the folder with their SHA-256
  let present = walk(FOLDER).sort();   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
  if (present.includes('ENGINE-MANIFEST.json')) {   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
    const te = JSON.parse(fs.readFileSync(path.join(ROOT, 'solvers', 'TRUSTED-ENGINES.json'), 'utf8')).engines.find((e) => e.engineId === 'eightmax-5.35');
    assert.ok(te, 'the 5.35 manifest is in the trust store'); assert.equal(shaOf(path.join(FOLDER, 'ENGINE-MANIFEST.json')), te.manifestSha256);
    present = present.filter((f) => f !== 'ENGINE-MANIFEST.json');
    const mf = JSON.parse(fs.readFileSync(path.join(FOLDER, 'ENGINE-MANIFEST.json'), 'utf8'));
    assert.deepEqual(mf.files.map((x) => x.path).sort(), present); for (const x of mf.files) assert.equal(shaOf(path.join(FOLDER, x.path)), x.sha256, x.path);
  }
  assert.deepEqual(present, SI.PINNED.bundled.map((b) => b.path).concat(SI.PINNED.recordFiles).sort());
  for (const b of SI.PINNED.bundled) assert.equal(shaOf(path.join(FOLDER, b.path)), b.sha256, b.path);
  const exes = present.filter((p) => /\.exe$/i.test(p)); assert.deepEqual(exes, ['mwcli.exe'], 'only mwcli.exe is bundled (no EightMax.exe, eqtime.exe, gpustress.exe)');
});

test('M6.4 identity: IDENTITY.json and README.txt are plain ASCII; the README is short and names the rollback and the user-folder option', () => {
  for (const f of ['IDENTITY.json', 'README.txt']) { const b = fs.readFileSync(path.join(FOLDER, f)); assert.ok(b.every((x) => x < 0x80), f + ' is ASCII'); }
  const t = fs.readFileSync(path.join(FOLDER, 'README.txt'), 'utf8');
  assert.ok(t.split('\n').length <= 60); assert.match(t, /Rollback/); assert.match(t, /native\\mwcli\.exe/); assert.match(t, /EightMax\\mwcli\.exe/); assert.match(t, /2e68f567199245a4/);
});

test('M6.4 identity: the 5.1 native/mwcli.exe (rollback) is unchanged', () => {
  const f = path.join(ROOT, 'native', 'mwcli.exe');
  assert.equal(fs.statSync(f).size, SI.PINNED.rollback51.bytes); assert.equal(shaOf(f), SI.PINNED.rollback51.sha256);
});

test('M6.4 identity: locate() - bundled exe on Windows, EIGHTMAX_M64_MWCLI elsewhere, a user 5.35 folder, never the test CLI', () => {
  const w = SI.locate({ platform: 'win32', env: {} });
  assert.equal(w.ok, true); assert.equal(w.kind, 'bundled-windows'); assert.equal(w.program, path.join(FOLDER, 'mwcli.exe')); assert.equal(w.expectedSha256, SI.PINNED.windowsMwcli.sha256);
  const w2 = SI.locate({ platform: 'win32', env: { EIGHTMAX_M64_MWCLI: process.execPath } }); assert.equal(w2.kind, 'bundled-windows', 'Windows ignores the Linux variable');
  const none = SI.locate({ platform: 'linux', env: {} });
  assert.equal(none.ok, false); assert.equal(none.code, 'solver-not-available'); assert.match(none.message, /EIGHTMAX_M64_MWCLI/);
  assert.equal(SI.locate({ platform: 'linux', env: { EIGHTMAX_M64_TEST_CLI: FAKE } }).ok, false, 'the test CLI is never located');
  assert.equal(SI.locate({ platform: 'linux', env: { EIGHTMAX_M64_MWCLI: 'mwcli' } }).ok, false, 'relative path refused');
  assert.equal(SI.locate({ platform: 'linux', env: { EIGHTMAX_M64_MWCLI: path.join(os.tmpdir(), 'm64-none', 'mwcli') } }).ok, false);
  const l = SI.locate({ platform: 'linux', env: { EIGHTMAX_M64_MWCLI: FAKE } });
  assert.equal(l.ok, true); assert.equal(l.kind, 'linux-reproducible-build'); assert.equal(l.expectedSha256, SI.PINNED.linuxMwcli.sha256, 'located, but verify() will refuse its hash');
  const user = tmp('m64-ident-user-');
  try {
    assert.equal(SI.locate({ userFolder: user }).code, 'solver-not-available');
    assert.equal(SI.locate({ userFolder: 'relative/folder' }).ok, false);
    fs.mkdirSync(path.join(user, 'EightMax')); fs.copyFileSync(path.join(FOLDER, 'mwcli.exe'), path.join(user, 'EightMax', 'mwcli.exe'));
    const u = SI.locate({ userFolder: user, platform: 'win32' });
    assert.equal(u.ok, true); assert.equal(u.kind, 'external-5.35-folder'); assert.equal(u.program, path.join(user, 'EightMax', 'mwcli.exe')); assert.equal(u.runnable, true);
    assert.equal(SI.locate({ userFolder: path.join(user, 'EightMax'), platform: 'linux' }).runnable, false);
  } finally { fs.rmSync(user, { recursive: true, force: true }); }
});

test('M6.4 identity: verify() - the bundled exe and a user copy pass the hash check; one changed byte is refused and never started', async () => {
  const b = await SI.verify(path.join(FOLDER, 'mwcli.exe'), { platform: 'linux' });
  assert.equal(b.ok, false); assert.equal(b.code, 'solver-not-runnable-here'); assert.equal(b.checks.sha256, 'ok'); assert.equal(b.checks.buildId, 'not-run');
  assert.equal(b.kind, 'windows-5.35'); assert.equal(b.sha256, SI.PINNED.windowsMwcli.sha256); assert.equal(b.identityVerified, false);
  const user = tmp('m64-ident-copy-');
  try {
    const exe = path.join(user, 'EightMax', 'mwcli.exe'); fs.mkdirSync(path.dirname(exe)); fs.copyFileSync(path.join(FOLDER, 'mwcli.exe'), exe);
    const loc = SI.locate({ userFolder: user });
    const same = await SI.verify(loc, { platform: 'linux' }); assert.equal(same.checks.sha256, 'ok'); assert.equal(same.code, 'solver-not-runnable-here');
    const buf = fs.readFileSync(exe); buf[1000] ^= 0x01; fs.writeFileSync(exe, buf);
    for (const platform of ['linux', 'win32']) {
      const v = await SI.verify(loc, { platform });
      assert.equal(v.ok, false); assert.equal(v.code, 'solver-sha256-mismatch', platform); assert.equal(v.checks.sha256, 'failed'); assert.equal(v.checks.buildId, 'not-run', 'never started');
      assert.notEqual(v.sha256, SI.PINNED.windowsMwcli.sha256); assert.equal(v.bytes, SI.PINNED.windowsMwcli.bytes);
    }
  } finally { fs.rmSync(user, { recursive: true, force: true }); }
});

test('M6.4 identity: verify() refuses a wrong build id (fake CLI), a hanging build-id run times out, an unexpected hash is never started', async () => {
  const fakeSha = shaOf(FAKE), dir = tmp('m64-ident-fake-'), pidFile = path.join(dir, 'pid');
  const opts = (mode, extra) => Object.assign({ testProgram: true, expectedSha256: fakeSha, runner: process.execPath, env: { M64_FAKE_MODE: mode, M64_FAKE_PIDFILE: pidFile } }, extra || {});
  try {
    const wrong = await SI.verify(FAKE, opts('wrong-build'));
    assert.equal(wrong.ok, false); assert.equal(wrong.code, 'solver-build-mismatch'); assert.equal(wrong.build, '7d08acc7eb4577ee'); assert.equal(wrong.checks.buildId, 'failed');
    const ok = await SI.verify(FAKE, opts('ok-canned'));
    assert.equal(ok.ok, true); assert.equal(ok.identityVerified, false, 'a test program is never an identity-verified solver'); assert.equal(ok.testProgram, true); assert.equal(ok.build, '2e68f567199245a4');
    assert.ok(ok.ms.sha256 >= 0 && ok.ms.buildId > 0 && ok.ms.total >= ok.ms.sha256);
    const hang = await SI.verify(FAKE, opts('hang', { timeoutMs: 1000 }));
    assert.equal(hang.code, 'solver-timeout'); assert.ok(hang.ms.buildId >= 950 && hang.ms.buildId < 6000);
    for (const mode of ['corrupt-json', 'truncated-json', 'wrong-schema']) assert.equal((await SI.verify(FAKE, opts(mode))).code, 'solver-output-corrupt', mode);
    assert.equal((await SI.verify(FAKE, opts('crash-signal'))).code, 'solver-crashed');
    fs.rmSync(pidFile, { force: true });
    const bad = await SI.verify(FAKE, opts('ok-canned', { expectedSha256: '0'.repeat(64) }));
    assert.equal(bad.code, 'solver-sha256-mismatch'); assert.equal(fs.existsSync(pidFile), false, 'never started');
    const noTest = await SI.verify(FAKE, { runner: process.execPath, env: { M64_FAKE_MODE: 'ok-canned', M64_FAKE_PIDFILE: pidFile } });
    assert.equal(noTest.code, 'solver-sha256-mismatch', 'without testProgram the fake is just an unknown program'); assert.equal(fs.existsSync(pidFile), false);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('M6.4 identity: verify(), locate() and checkBundledFiles() never throw', async () => {
  for (const p of [null, undefined, '', 'relative/mwcli', path.join(os.tmpdir(), 'm64-no-such', 'mwcli'), FOLDER, 42, {}]) {
    const v = await SI.verify(p);
    assert.equal(v.ok, false); assert.equal(v.code, 'solver-program-missing', String(p)); assert.equal(v.identityVerified, false);
  }
  assert.equal(SI.locate({ userFolder: 5 }).ok, false); assert.equal(SI.locate(null).ok !== undefined, true);
  const c = await SI.checkBundledFiles({ root: path.join(os.tmpdir(), 'm64-no-such-root') });
  assert.equal(c.ok, false); assert.equal(c.code, 'bundled-file-mismatch'); assert.ok(c.problems.length >= 17);
  const s = SI.summary(null); assert.equal(s.identityVerified, false); assert.equal(s.version, '5.35');
});

const LOC = SI.locate();
test('M6.4 identity (real mwcli): the located 5.35 mwcli passes hash + build id; a one-byte-changed copy is refused', { skip: LOC.ok ? false : 'no runnable EightMax 5.35 mwcli here (' + LOC.message + ')' }, async (t) => {
  const v = await SI.verify(LOC);
  assert.equal(v.ok, true, v.message); assert.equal(v.identityVerified, true); assert.equal(v.sha256, LOC.expectedSha256);
  assert.equal(v.build, '2e68f567199245a4'); assert.equal(v.buildIdLine, 'EightMaxBuild=2e68f567199245a4'); assert.deepEqual(v.checks, { record: 'ok', sha256: 'ok', buildId: 'ok' });
  const s = SI.summary(v); assert.equal(s.identityVerified, true); assert.equal(s.programSha256, LOC.expectedSha256);
  const dir = tmp('m64-ident-real-');
  try {
    const copy = path.join(dir, path.basename(LOC.program)); fs.copyFileSync(LOC.program, copy); fs.chmodSync(copy, 0o755);
    // The exact copy is identified by its content and NOT started: a solver process started from a temporary folder that is deleted
    // straight after cannot be identified by the release CI's engine-process watch (path AND SHA-256 of the file), which then fails
    // the job (release run 4, option N). A copy in a user folder passing the hash check is the verify() test above.
    assert.equal(shaOf(copy), LOC.expectedSha256, 'an exact copy has the pinned hash');
    const buf = fs.readFileSync(copy); buf[buf.length - 100] ^= 0x01; fs.writeFileSync(copy, buf);
    const r = await SI.verify(copy); assert.equal(r.code, 'solver-sha256-mismatch'); assert.equal(r.checks.buildId, 'not-run');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  t.diagnostic('identity ms: sha256 ' + v.ms.sha256 + ', build-id ' + v.ms.buildId + ', total ' + v.ms.total + ' (' + LOC.kind + ', ' + v.bytes + ' bytes)');
});

test('results show the program relative to the application folder, never an absolute machine path', () => {
  const root = path.resolve(os.tmpdir(), 'EightMax Test \u00e9', 'app');
  assert.equal(SI.displayProgram(path.join(root, 'solvers', 'eightmax-5.35', 'mwcli.exe'), root), 'solvers/eightmax-5.35/mwcli.exe');
  assert.equal(SI.displayProgram(path.join(os.tmpdir(), 'elsewhere', 'mwcli'), root), '<outside the application folder>/mwcli');
  assert.equal(SI.displayProgram(path.join(root, '..', 'app-other', 'mwcli.exe'), root), '<outside the application folder>/mwcli.exe');
  assert.equal(SI.displayProgram(null, root), null);
  const s = SI.summary({ program: path.join(root, 'solvers', 'eightmax-5.35', 'mwcli.exe'), sha256: 'ab', kind: 'bundled-windows', identityVerified: true }, root);
  assert.equal(s.program, 'solvers/eightmax-5.35/mwcli.exe'); assert.equal(s.identityVerified, true);
  assert.doesNotMatch(JSON.stringify(s), new RegExp(os.tmpdir().replace(/[\\^$.*+?()[\]{}|]/g, '\\$&').replace(/\\\\/g, '[\\\\/]+')));
});
