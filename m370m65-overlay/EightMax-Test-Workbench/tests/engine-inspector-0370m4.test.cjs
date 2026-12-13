'use strict';
// EightMax Test Workbench 0.37.0 Milestone 4: static engine-folder inspection (src/engine-inspector.js) and the engine register
// (src/engine-registry.js). Synthetic folders are virtual file lists; the shipped identity-only folders are real 5.25 / 5.24 release files
// without programs; the Workbench's own native folder holds the real embedded 5.1 mwcli.exe. A real unpacked 5.25 release folder is
// inspected when EIGHTMAX_525_DIR names one (reported as skipped otherwise - never as passed).
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const EC = require('../src/engine-compat.js'), EI = require('../src/engine-inspector.js'), ER = require('../src/engine-registry.js');
const PROFILES = fs.readdirSync(path.join(ROOT, 'engine-profiles')).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'engine-profiles', f), 'utf8')));
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const enc = (s) => new Uint8Array(Buffer.from(s));
const vfile = (p, bytes) => ({ path: p, size: bytes.length, read: async () => bytes });
const FX = path.join(ROOT, 'examples', 'engine-fixtures', 'engine-folders');

/** A synthetic engine release folder: programs with an MZ header and a build string, BUILD-INFO.json, source/VERSION, SHA256SUMS.txt. */
function syntheticFolder(version, build, opts = {}) {
  const prog = (n) => enc('MZ' + '\0'.repeat(60) + 'synthetic ' + n + ' EightMaxBuild=' + (opts.buildIn && opts.buildIn[n] || build) + '\0tail');
  const files = { 'EightMax.exe': prog('EightMax.exe'), 'mwcli.exe': prog('mwcli.exe'), 'eqtime.exe': prog('eqtime.exe'), 'gpustress.exe': prog('gpustress.exe'),
    'BUILD-INFO.json': enc(JSON.stringify({ version, build, files: ['VERSION'] })), 'source/VERSION': enc(version + '\n'), 'studies/x.emfix.json': enc('{"format":"EightMax study fixture","formatVersion":1}') };
  Object.assign(files, opts.extra || {});
  const sums = Object.entries(files).map(([p, b]) => sha(b) + '  ' + p).join('\n') + '\n';
  for (const d of opts.drop || []) delete files[d];
  for (const [p, b] of Object.entries(opts.replace || {})) files[p] = b;
  files['SHA256SUMS.txt'] = enc(opts.sums || sums);
  return { list: Object.entries(files).map(([p, b]) => vfile('Engine-' + version + '/' + p, b)), files };
}
function profileFor(version, build, files) {
  const p = JSON.parse(JSON.stringify(PROFILES.find((x) => x.profileId === 'eightmax-5.25')));
  p.profileId = 'synthetic-' + version; p.engine.version = version; p.provenance = 'SYNTHETIC';
  p.engine.builds = [{ build, identityStatus: 'synthetic', programs: Object.fromEntries(['EightMax.exe', 'mwcli.exe', 'eqtime.exe', 'gpustress.exe'].map((n) => [n, { bytes: files[n].length, sha256: sha(files[n]) }])), archive: null, source: {} }];
  return p;
}
async function inspect(list, cat, deep) { return EI.inspectFolder(list, { sha256: async (b) => sha(b), catalog: cat, deep }); }

test('a synthetic engine of a version the Workbench has never seen is verified once its profile is imported (no rebuild), and rejected without it', async () => {
  const f = syntheticFolder('7.1', '1234567890abcdef'), cat = EC.catalogFrom(PROFILES);
  let r = await inspect(f.list, cat); assert.equal(r.verdict, 'rejected'); assert.equal(r.identity.code, 'unsupported-engine-version'); assert.equal(r.layout, 'windows-release');
  assert.equal(r.executed, false); assert.equal(r.executionEnabled, false);
  cat.add(profileFor('7.1', '1234567890abcdef', f.files), 'imported');
  r = await inspect(f.list, cat, true);
  assert.equal(r.verdict, 'verified', JSON.stringify(r.problems)); assert.equal(r.identity.version, '7.1'); assert.equal(r.integrity.ok, r.integrity.checked); assert.equal(r.integrity.deep, true);
  assert.equal(r.programs.length, 4); assert.ok(r.programs.every((p) => p.isPE && p.buildStrings[0] === '1234567890abcdef'));
  assert.deepEqual(r.strategyDatabases.map((d) => d.kind), ['study-fixture']); assert.equal(r.folderName, 'Engine-7.1');
  assert.ok(r.profile && r.profile.seatCounts.length === 7);
});

test('missing files, corrupted programs, corrupted identity files, integrity mismatches and conflicting build strings are reported', async () => {
  const base = syntheticFolder('7.1', '1234567890abcdef'), cat = EC.catalogFrom(PROFILES); cat.add(profileFor('7.1', '1234567890abcdef', base.files), 'imported');
  let r = await inspect(syntheticFolder('7.1', '1234567890abcdef', { drop: ['eqtime.exe'] }).list, cat);
  assert.equal(r.verdict, 'verified-with-problems'); assert.ok(r.problems.some((p) => p.code === 'missing-file' && /eqtime/.test(p.message))); assert.ok(r.warnings.some((w) => /eqtime\.exe is missing/.test(w.message)));
  const broken = enc('XX' + 'not a program EightMaxBuild=1234567890abcdef');
  r = await inspect(syntheticFolder('7.1', '1234567890abcdef', { replace: { 'gpustress.exe': broken } }).list, cat);
  assert.equal(r.verdict, 'rejected', 'a program that differs from the verified build is rejected'); assert.equal(r.identity.code, 'program-hash-mismatch'); assert.ok(r.problems.some((p) => p.code === 'corrupted-program')); assert.ok(r.problems.some((p) => p.code === 'integrity-mismatch'));
  r = await inspect(syntheticFolder('7.1', '1234567890abcdef', { replace: { 'BUILD-INFO.json': enc('{"version": "7.1", "build": ') } }).list, cat);
  assert.ok(r.problems.some((p) => p.code === 'corrupted-file' && /BUILD-INFO/.test(p.message)));
  r = await inspect(syntheticFolder('7.1', '1234567890abcdef', { buildIn: { 'eqtime.exe': 'ffffffffffffffff' } }).list, cat);
  assert.equal(r.verdict, 'rejected'); assert.equal(r.identity.code, 'conflicting-identity');
  r = await inspect(syntheticFolder('7.1', '1234567890abcdef', { replace: { 'source/VERSION': enc('7.2\n') } }).list, cat);
  assert.equal(r.identity.code, 'conflicting-identity');
  r = await inspect(syntheticFolder('7.1', '1234567890abcdef', { sums: 'garbage line\n' }).list, cat);
  assert.ok(r.problems.some((p) => /malformed/.test(p.message)));
  r = await inspect([], cat); assert.equal(r.verdict, 'rejected'); assert.ok(r.problems.some((p) => p.code === 'empty-folder'));
  r = await inspect([vfile('Docs/readme.txt', enc('hello'))], cat); assert.ok(r.problems.some((p) => p.code === 'not-an-engine-folder')); assert.equal(r.identity.code, 'no-identity');
});

test('shipped identity-only folders: the real 5.25 release identity files and the real 5.24 repository identity record', async () => {
  const cat = EC.catalogFrom(PROFILES);
  const r525 = await inspect(EI.nodeFileList(path.join(FX, 'eightmax-5.25-identity-only')), cat);
  assert.equal(r525.identity.status, 'verified'); assert.equal(r525.identity.version, '5.25'); assert.equal(r525.identity.build, '4479fa8a974291e7');
  assert.equal(r525.verdict, 'verified-with-problems', 'the programs are not shipped, so SHA256SUMS lists missing files'); assert.ok(r525.problems.every((p) => p.code === 'missing-file'));
  assert.ok(r525.integrity.listed > 7000); assert.equal(r525.integrity.mismatched.length, 0); assert.equal(r525.buildInfo.sourceFiles, 1114);
  const r524 = await inspect(EI.nodeFileList(path.join(FX, 'eightmax-5.24-repo')), cat);   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md): folder eightmax-5.24-repository-identity-only renamed eightmax-5.24-repo (ZIP entries <= 120 characters)
  assert.equal(r524.layout, 'repository-release'); assert.equal(r524.identity.status, 'verified'); assert.equal(r524.identity.profileId, 'eightmax-5.24');
  assert.ok(r524.problems.some((p) => p.code === 'missing-file' && /EightMax-Windows-5\.24\.zip/.test(p.message)));
});

test('the Workbench\'s own native folder: the embedded EightMax 5.1 engine is identified and verified (it is still shipped and unchanged)', async () => {
  const r = await inspect(EI.nodeFileList(path.join(ROOT, 'native')), EC.catalogFrom(PROFILES));
  assert.equal(r.layout, 'embedded-native'); assert.equal(r.verdict, 'verified'); assert.equal(r.identity.profileId, 'eightmax-5.1-embedded');
  assert.equal(r.programs[0].sha256, 'b3e675bfe2ae231e7d637de07886af6b511905d5225db96fe12ce2c3ccab2f72');
});

test('a real unpacked EightMax 5.25 release folder (EIGHTMAX_525_DIR) is verified by static inspection', { skip: process.env.EIGHTMAX_525_DIR && fs.existsSync(process.env.EIGHTMAX_525_DIR) ? false : 'EIGHTMAX_525_DIR does not name an unpacked 5.25 release folder here (the release is not part of the Workbench package)' }, async () => {
  const r = await inspect(EI.nodeFileList(process.env.EIGHTMAX_525_DIR), EC.catalogFrom(PROFILES), true);
  assert.equal(r.verdict, 'verified', JSON.stringify(r.problems.slice(0, 3))); assert.equal(r.identity.version, '5.25'); assert.equal(r.integrity.mismatched.length, 0); assert.ok(r.strategyDatabases.length > 50);
});

test('build strings are found across chunk boundaries; paths are normalised', () => {
  const big = new Uint8Array((1 << 20) + 100); const s = Buffer.from('EightMaxBuild=0123456789abcdef'); big.set(s, (1 << 20) - 10);
  assert.deepEqual(EI.buildStrings(big), ['0123456789abcdef']);
  const n = EI.normalise([{ path: 'A\\B\\c.txt' }, { path: 'A\\d.txt' }]); assert.equal(n.folderName, 'A'); assert.deepEqual(n.files.map((f) => f.rel), ['B/c.txt', 'd.txt']);
});

test('the engine register: several versions, select for study inspection, remove; registration never enables execution', async () => {
  const store = new Map(), storage = { getItem: (k) => store.get(k) || null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
  const reg = new ER.EngineRegistry(storage, { now: () => '2026-12-04T00:00:00Z' });
  assert.deepEqual(reg.list(), [], 'the Workbench starts with no registered engine'); assert.equal(reg.selected(), null);
  const cat = EC.catalogFrom(PROFILES);
  const i525 = await inspect(EI.nodeFileList(path.join(FX, 'eightmax-5.25-identity-only')), cat), i524 = await inspect(EI.nodeFileList(path.join(FX, 'eightmax-5.24-repo')), cat), i51 = await inspect(EI.nodeFileList(path.join(ROOT, 'native')), cat);   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md): folder eightmax-5.24-repository-identity-only renamed eightmax-5.24-repo (ZIP entries <= 120 characters)
  const a = reg.register(i525), b = reg.register(i524), c = reg.register(i51, { label: 'embedded 5.1' });
  assert.deepEqual(reg.list().map((x) => x.version), ['5.25', '5.24', '5.1']); assert.ok(reg.list().every((x) => x.executionEnabled === false));
  assert.throws(() => reg.register(i525), { code: 'already-registered' });
  const s = reg.selectForStudy(b.id); assert.equal(s.executionEnabled, false); assert.equal(s.purpose, 'offline-study-inspection'); assert.equal(reg.selected().profileId, 'eightmax-5.24');
  assert.equal(reg.executionEnabled, false); assert.equal(JSON.parse(store.get(ER.STORAGE_KEY)).executionEnabled, false);
  // persisted and reloaded
  const again = new ER.EngineRegistry(storage); assert.equal(again.list().length, 3); assert.equal(again.selected().id, b.id);
  assert.ok(again.remove(b.id)); assert.equal(again.selected(), null, 'removing the selected installation clears the selection'); assert.equal(again.list().length, 2);
  assert.throws(() => again.selectForStudy('eng-99'), { code: 'unknown-installation' });
  // a rejected inspection cannot be registered
  const rej = await inspect(syntheticFolder('7.1', '1234567890abcdef').list, cat); assert.throws(() => again.register(rej), { code: 'engine-not-verified' });
  assert.throws(() => again.register({}), { code: 'not-an-inspection' });
  // a stored document claiming execution is repaired on load and reported
  const doc = JSON.parse(store.get(ER.STORAGE_KEY)); doc.executionEnabled = true; doc.installations[0].executionEnabled = true; store.set(ER.STORAGE_KEY, JSON.stringify(doc));
  const rep = new ER.EngineRegistry(storage); assert.equal(rep.toJSON().executionEnabled, false); assert.ok(rep.notices.some((n) => n.code === 'execution-flag-repaired')); assert.ok(rep.list().every((x) => x.executionEnabled === false));
  // corrupted and unknown stored documents are reset, with a notice
  store.set(ER.STORAGE_KEY, '{oops'); const bad = new ER.EngineRegistry(storage); assert.deepEqual(bad.list(), []); assert.equal(bad.notices[0].code, 'registry-corrupted');
  store.set(ER.STORAGE_KEY, JSON.stringify({ schema: 'other' })); assert.equal(new ER.EngineRegistry(storage).notices[0].code, 'registry-unsupported');
  // no storage at all (private mode): works in memory
  const mem = new ER.EngineRegistry(null); mem.register(i51); assert.equal(mem.list().length, 1); void a; void c;
});

test('imported engine profiles are stored with the register and removing one removes the installations that use it', async () => {
  const store = new Map(), storage = { getItem: (k) => store.get(k) || null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
  const f = syntheticFolder('7.1', '1234567890abcdef'), prof = profileFor('7.1', '1234567890abcdef', f.files), reg = new ER.EngineRegistry(storage);
  reg.storeImportedProfile(prof); assert.throws(() => reg.storeImportedProfile(prof), { code: 'duplicate-profile' });
  const cat = EC.catalogFrom(PROFILES); for (const p of new ER.EngineRegistry(storage).importedProfiles()) cat.add(p, 'imported');
  const ins = await inspect(f.list, cat); reg.register(ins); reg.selectForStudy(reg.list()[0].id);
  const r = reg.removeImportedProfile('synthetic-7.1'); assert.equal(r.removed, true); assert.equal(r.installationsRemoved, 1); assert.equal(reg.list().length, 0); assert.equal(reg.selected(), null);
});
