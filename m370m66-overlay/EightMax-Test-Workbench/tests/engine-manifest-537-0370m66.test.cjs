'use strict';
// EightMax Test Workbench 0.37.0 Milestone 6.6 (package H, P1 leftover): tools/engine-manifest-0370m65.cjs builds a 5.37 manifest stamped
// with --workbench 0.37.0-m6.6. The manifests made on the development machine from a TEMPORARY copy of the 5.37 build (no binary is
// committed) are in evidence/0.37.0-m66/engine-manifest-537/; this test checks them and, when EIGHTMAX_M66_MWCLI_537 names a Linux 5.37
// mwcli, makes the Linux manifest again from a temporary copy of it (the program is run through analysis/mwcli-bridge.cjs) and compares.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');

const ROOT = path.resolve(__dirname, '..');
const MF = require('../tools/engine-manifest-0370m65.cjs'), EM = require('../analysis/engine-manager.cjs'), R = require('../src/solver-analysis-result.js');
const EVID = path.join(ROOT, 'evidence/0.37.0-m66/engine-manifest-537');
const P537 = process.env.EIGHTMAX_M66_MWCLI_537 || '';
// the final 5.37 build 7f6da16c6019e6a4 (package I): the programs the evidence manifests were made from
const SHA537 = { 'linux-x64': 'f2ba4d200cd11e94f20f7e4a723a721d7e3c6463713f90dadcfa6cf819c26ec3', 'windows-x64': '15082670bc3ca20870bc347dfdda3f2222a06a97040b5b1f5ad2b901fc2c8f96' };
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

test('M6.6 H P1: the 5.37 manifests of the evidence are valid and stamped 0.37.0-m6.6', () => {
  for (const [f, platform, program] of [['linux-x64.ENGINE-MANIFEST.json', 'linux-x64', 'mwcli'], ['windows-x64.ENGINE-MANIFEST.json', 'windows-x64', 'mwcli.exe']]) {
    const m = JSON.parse(fs.readFileSync(path.join(EVID, f), 'utf8'));
    assert.deepEqual(EM.checkManifest(m), [], f);
    assert.equal(m.engineId, 'eightmax-5.37'); assert.equal(m.engineVersion, '5.37'); assert.equal(m.build, '7f6da16c6019e6a4'); assert.equal(m.apiVersion, '1.2.0');
    assert.equal(m.platform, platform); assert.equal(m.program, program); assert.equal(m.files.length, 1); assert.equal(m.files[0].path, program);
    assert.equal(m.createdBy.workbench, R.WORKBENCH_CURRENT); assert.equal(m.createdBy.workbench, '0.37.0-m6.6');
    assert.deepEqual(m.resultCompatibleWith, ['7f8469d8a33cab7f', '2e68f567199245a4'], 'the list --capabilities of the 5.37 build prints');
    assert.equal(m.files[0].sha256, SHA537[platform], 'the program of the final 5.37 build ' + platform);
  }
  // review finding 8: the Windows build id was checked statically in mwcli.exe (the program cannot run on Linux)
  const w = JSON.parse(fs.readFileSync(path.join(EVID, 'windows-x64.ENGINE-MANIFEST.json'), 'utf8'));
  assert.match(w.source.buildEmbeddedCheck, /EightMaxBuild=7f6da16c6019e6a4/);
});

test('M6.6 H P1: --workbench is parsed; the manifest of a 5.37 folder (stub program, not run) carries it', async () => {
  assert.equal(MF.parseArgs(['x', '--engine-id', 'eightmax-5.37', '--version', '5.37', '--workbench', '0.37.0-m6.6']).workbench, '0.37.0-m6.6');
  assert.throws(() => MF.parseArgs(['x', '--engine-id', 'e', '--version', '1', '--workbench', 'six']), /--workbench/);
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'm66-mf537-')), folder = path.join(d, 'eightmax-5.37');
  try {
    fs.mkdirSync(folder); fs.writeFileSync(path.join(folder, 'mwcli.exe'), 'stub, not a program');
    const r = await MF.makeManifest(folder, { engineId: 'eightmax-5.37', engineVersion: '5.37', program: 'mwcli.exe', platform: 'windows-x64', build: '7f6da16c6019e6a4', apiVersion: '1.2.0', resultCompatibleWith: ['7f8469d8a33cab7f', '2e68f567199245a4'], run: false, workbench: '0.37.0-m6.6' });
    assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(r.manifest.createdBy.workbench, '0.37.0-m6.6'); assert.equal(r.manifest.files[0].sha256, sha(Buffer.from('stub, not a program')));
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

test('M6.6 H P1: a REAL 5.37 Linux mwcli (temporary copy) gives the committed Linux manifest byte for byte', { skip: !P537 || process.platform !== 'linux' ? 'set EIGHTMAX_M66_MWCLI_537 to a Linux 5.37 mwcli' : false }, async (t) => {
  const committed = fs.readFileSync(path.join(EVID, 'linux-x64.ENGINE-MANIFEST.json'), 'utf8'), m = JSON.parse(committed);
  if (sha(fs.readFileSync(P537)) !== m.files[0].sha256) { t.skip('EIGHTMAX_M66_MWCLI_537 is another binary than the one of the evidence (SHA-256 ' + m.files[0].sha256.slice(0, 12) + '...): nothing to compare byte for byte'); return; }
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'm66-mf537-')), folder = path.join(d, 'eightmax-5.37');
  try {
    fs.mkdirSync(folder); fs.copyFileSync(P537, path.join(folder, 'mwcli')); fs.chmodSync(path.join(folder, 'mwcli'), 0o755);
    const r = await MF.makeManifest(folder, { engineId: 'eightmax-5.37', engineVersion: '5.37', program: 'mwcli', platform: 'linux-x64', workbench: '0.37.0-m6.6' });
    assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(r.text, committed);
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

test('M6.6 H review finding 8: --check-embedded-build scans a program that is not started for EightMaxBuild=<hex16>', async () => {
  assert.equal(MF.parseArgs(['x', '--engine-id', 'e', '--version', '1', '--check-embedded-build']).checkEmbeddedBuild, true);
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'm66-mfemb-')), folder = path.join(d, 'eightmax-5.37');
  const opts = { engineId: 'eightmax-5.37', engineVersion: '5.37', program: 'mwcli.exe', platform: 'windows-x64', build: '7f6da16c6019e6a4', apiVersion: '1.2.0', resultCompatibleWith: ['7f8469d8a33cab7f', '2e68f567199245a4'], run: false, workbench: '0.37.0-m6.6', checkEmbeddedBuild: true };
  const put = (txt) => fs.writeFileSync(path.join(folder, 'mwcli.exe'), Buffer.concat([Buffer.from([0, 1, 2]), Buffer.from(txt, 'latin1'), Buffer.from([0])]));
  try {
    fs.mkdirSync(folder);
    put('stub EightMaxBuild=7f6da16c6019e6a4\0'); let r = await MF.makeManifest(folder, opts);
    assert.equal(r.ok, true, JSON.stringify(r)); assert.match(r.manifest.source.buildEmbeddedCheck, /EightMaxBuild=7f6da16c6019e6a4/);
    put('stub EightMaxBuild=9b2a6872974ce265\0'); r = await MF.makeManifest(folder, opts); assert.equal(r.code, 'build-mismatch');
    put('stub EightMaxBuild=7f6da16c6019e6a4 EightMaxBuild=9b2a6872974ce265'); r = await MF.makeManifest(folder, opts); assert.equal(r.code, 'build-mismatch', 'two ids: ambiguous');
    put('stub without a build string'); r = await MF.makeManifest(folder, opts); assert.equal(r.code, 'build-not-embedded');
    r = await MF.makeManifest(folder, Object.assign({}, opts, { checkEmbeddedBuild: false })); assert.equal(r.ok, true); assert.equal(r.manifest.source.buildEmbeddedCheck, undefined, 'opt-in: the bundled manifests keep their bytes');
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});
