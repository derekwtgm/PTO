'use strict';
// EightMax Test Workbench 0.37.0 Milestone 4: the version-independent compatibility layer (src/engine-compat.js) and the engine profiles.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const EC = require('../src/engine-compat.js'), GF = require('../src/game-format.js'), EA = require('../src/engine-adapter.js');
const PROFILES = fs.readdirSync(path.join(ROOT, 'engine-profiles')).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'engine-profiles', f), 'utf8')));
const clone = (x) => JSON.parse(JSON.stringify(x));
const byId = (id) => clone(PROFILES.find((p) => p.profileId === id));
/** A synthetic profile of a version this release has never seen (5.26), built from the 5.25 profile with its own build and hashes. */
function synthetic(version, build, over = {}) { const p = byId('eightmax-5.25'); p.profileId = 'eightmax-' + version; p.engine.version = version; p.engine.builds = [{ build, identityStatus: 'synthetic-test', programs: { 'mwcli.exe': { bytes: 10, sha256: crypto.createHash('sha256').update('mwcli ' + build).digest('hex') } }, archive: null, source: { repository: 'synthetic' } }]; p.provenance = 'SYNTHETIC test profile'; return Object.assign(p, over); }
const evidenceFor = (version, build, programs) => ({ family: 'EightMax', versions: version ? [{ source: 'source/VERSION', value: version }] : [], builds: [{ source: 'mwcli.exe', value: build }], programs: programs || {} });

test('every shipped engine profile validates, and the catalogue holds several versions side by side', () => {
  assert.deepEqual(PROFILES.map((p) => p.profileId).sort(), ['eightmax-5.1-embedded', 'eightmax-5.24', 'eightmax-5.25']);
  for (const p of PROFILES) { const v = EC.validateProfile(p); assert.ok(v.ok, p.profileId + ': ' + JSON.stringify(v.errors)); assert.deepEqual(v.warnings, [], p.profileId + ' uses only known capabilities and readers'); }
  const cat = EC.catalogFrom(PROFILES);
  assert.deepEqual(cat.list().map((x) => x.version), ['5.25', '5.24', '5.1'], 'listed newest first (numeric version order)');
  assert.equal(EC.compareVersions('5.9', '5.25'), -1); assert.equal(EC.compareVersions('5.25', '5.25.0'), 0);
});

test('the new layer has no hard-coded engine versions, build ids or program hashes (they live in engine-profiles/*.json)', () => {
  const ids = PROFILES.flatMap((p) => [p.engine.version, ...p.engine.builds.flatMap((b) => [b.build, ...Object.values(b.programs || {}).map((x) => x.sha256), b.archive && b.archive.sha256].filter(Boolean))]);
  for (const f of ['engine-compat.js', 'engine-inspector.js', 'engine-registry.js', 'strategy-import.js', 'strategy-validate.js', 'solver-interface.js', 'engine-management-ui.js']) {
    const src = fs.readFileSync(path.join(ROOT, 'src', f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    for (const id of ids) { if (/^\d+\.\d+$/.test(id)) assert.ok(!new RegExp("['\"]" + id.replace('.', '\\.') + "['\"]").test(src), f + ' must not name version ' + id + ' in code'); else assert.ok(!src.includes(id), f + ' must not contain ' + id); }
  }
});

test('build identity verification: verified, unknown version, unknown build of a known version, wrong version, conflicting sources, modified programs', () => {
  const cat = EC.catalogFrom(PROFILES), p525 = byId('eightmax-5.25'), b = p525.engine.builds[0], progs = {}; for (const [n, x] of Object.entries(b.programs)) progs[n] = { sha256: x.sha256, buildString: b.build };
  const ok = EC.identify(evidenceFor('5.25', b.build, progs), cat);
  assert.equal(ok.status, 'verified'); assert.equal(ok.profileId, 'eightmax-5.25'); assert.ok(ok.checks.every((c) => c.ok));
  const v524 = EC.identify(evidenceFor('5.24', '78d3759b04b55a3b'), cat); assert.equal(v524.status, 'verified'); assert.equal(v524.profileId, 'eightmax-5.24');
  assert.ok(v524.warnings.some((w) => w.code === 'program-missing'), 'programs absent from the evidence are reported');
  let r = EC.identify(evidenceFor('5.26', 'aaaaaaaaaaaaaaaa'), cat); assert.equal(r.status, 'rejected'); assert.equal(r.code, 'unsupported-engine-version');
  r = EC.identify(evidenceFor('5.25', 'bbbbbbbbbbbbbbbb'), cat); assert.equal(r.code, 'build-identity-mismatch', 'an unknown build of a known version');
  r = EC.identify(evidenceFor('5.24', b.build), cat); assert.equal(r.code, 'build-identity-mismatch', 'the 5.25 build presented as 5.24');
  r = EC.identify({ versions: [{ source: 'VERSION', value: '5.25' }], builds: [{ source: 'BUILD-INFO.json', value: b.build }, { source: 'mwcli.exe', value: '78d3759b04b55a3b' }] }, cat); assert.equal(r.code, 'conflicting-identity');
  r = EC.identify({ versions: [{ source: 'VERSION', value: '5.25' }, { source: 'BUILD-INFO.json', value: '5.24' }], builds: [{ source: 'x', value: b.build }] }, cat); assert.equal(r.code, 'conflicting-identity');
  const bad = clone(progs); bad['mwcli.exe'].sha256 = '0'.repeat(64);
  r = EC.identify(evidenceFor('5.25', b.build, bad), cat); assert.equal(r.code, 'program-hash-mismatch'); assert.match(r.message, /mwcli\.exe/);
  r = EC.identify({ versions: [{ source: 'VERSION', value: '5.25' }], builds: [] }, cat); assert.equal(r.code, 'no-identity');
});

test('explicit rejection of unsupported profiles: schema, schema version, adapter API, connection or execution flags, missing evidence, duplicate builds', () => {
  const t = (mut, code) => { const p = byId('eightmax-5.25'); mut(p); const v = EC.validateProfile(p); assert.equal(v.ok, false, code); assert.equal(v.errors[0].code, code); };
  t((p) => { p.schema = 'other'; }, 'profile-schema-unsupported');
  t((p) => { p.schemaVersion = 2; }, 'profile-schema-unsupported');
  t((p) => { p.adapterApi = 3; }, 'adapter-api-mismatch');
  t((p) => { p.connection = 'enabled'; }, 'profile-connection-refused');
  t((p) => { p.nativeDecisionExecution = true; }, 'profile-connection-refused');
  t((p) => { p.capabilities['payoff.icm'] = { status: 'supported' }; }, 'profile-invalid');
  t((p) => { p.capabilities['payoff.icm'] = { status: 'maybe', evidence: 'x' }; }, 'profile-invalid');
  t((p) => { p.engine.builds[0].build = 'XYZ'; }, 'profile-invalid');
  t((p) => { p.backwardCompatibility.push({ with: 'x', basis: 'hearsay' }); }, 'profile-invalid');
  assert.equal(EC.validateProfile('{not json').errors[0].code, 'profile-not-json');
  const cat = EC.catalogFrom(PROFILES);
  assert.throws(() => cat.add(byId('eightmax-5.25')), { code: 'duplicate-profile' });
  const dupBuild = synthetic('5.99', '4479fa8a974291e7'); assert.throws(() => cat.add(dupBuild), { code: 'duplicate-build' });
  assert.throws(() => cat.remove('eightmax-5.25'), { code: 'embedded-profile' });
});

test('engine replacement without a rebuild: a profile imported at run time (synthetic 5.26) is identified, assessed and adapted; START.html is unchanged', () => {
  const before = crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, 'START.html'))).digest('hex');
  const cat = EC.catalogFrom(PROFILES), p = synthetic('5.26', 'c0ffee00c0ffee00');
  cat.add(JSON.stringify(p), 'imported');
  assert.deepEqual(cat.list().map((x) => x.version), ['5.26', '5.25', '5.24', '5.1']);
  const prog = { 'mwcli.exe': { sha256: p.engine.builds[0].programs['mwcli.exe'].sha256, buildString: 'c0ffee00c0ffee00' } };
  const id = EC.identify(evidenceFor('5.26', 'c0ffee00c0ffee00', prog), cat); assert.equal(id.status, 'verified'); assert.equal(id.profileId, 'eightmax-5.26');
  const a = EC.defaultFactory().create(cat.get('eightmax-5.26'));
  assert.ok(a instanceof EC.EightMaxFamilyAdapter); assert.equal(a.assess(GF.defaults('tournament-6max')).compatible, true);
  assert.equal(a.requestDecision().code, 'native-decision-execution-disabled'); assert.equal(a.start().code, 'native-decision-execution-disabled');
  assert.ok(cat.remove('eightmax-5.26')); assert.equal(EC.identify(evidenceFor('5.26', 'c0ffee00c0ffee00', prog), cat).code, 'unsupported-engine-version', 'removing the profile removes support');
  // a profile needing an adapter kind this Workbench does not have is refused with adapter-not-available (a newer Workbench is needed)
  const q = synthetic('6.0', 'deadbeefdeadbeef', { adapterKind: 'eightmax-6-protocol' }); cat.add(q, 'imported');
  assert.throws(() => EC.defaultFactory().create(cat.get('eightmax-6.0')), { code: 'adapter-not-available' });
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, 'START.html'))).digest('hex'), before);
});

test('capability discovery and assessment: engine support is kept apart from what the Workbench represents; nothing unsupported is advertised', () => {
  const cat = EC.catalogFrom(PROFILES), f = EC.defaultFactory(), a525 = f.create(cat.get('eightmax-5.25')), legacy = f.create(cat.get('eightmax-5.1-embedded'));
  for (const id of ['tournament-6max', 'tournament-8max']) { const r = a525.assess(GF.defaults(id)); assert.equal(r.compatible, true, id); assert.equal(r.inScope, true, id); assert.equal(r.verifiedThroughWorkbench, false); assert.equal(r.connection, 'disabled'); }
  for (const id of ['cash-6max', 'cash-8max']) { const r = a525.assess(GF.defaults(id)); assert.equal(r.compatible, true); assert.equal(r.inScope, false, 'cash is present but out of scope of the 5.25 release'); assert.ok(r.reasons.some((x) => x.code === 'engine-capability-out-of-scope')); }
  // rake caps by players and a 3 BB straddle: the Workbench represents them, EightMax does not
  const cash = GF.defaults('cash-6max'); cash.rake = { enabled: true, percent: 5, cap: 300, capsByPlayers: { 2: 100 } }; cash.straddle = { enabled: true, type: 'utg-live', amount: 300 };
  const r = a525.assess(cash); assert.equal(r.compatible, false); assert.deepEqual(r.missing.sort(), ['rake.caps-by-players', 'straddle.utg-live-other-amounts']);
  const w = r.items.find((i) => i.id === 'rake.caps-by-players'); assert.equal(w.workbench.represents, true); assert.equal(w.engine.status, 'not-supported');
  // ICM / big-blind ante: the engine supports them. Until Milestone 4 the Workbench's configuration did not represent them (2 reasons
  // 'workbench-cannot-represent'); 0.37.0 Milestone 5 implements both in tournament configurations (game-format.js), so the Workbench
  // now represents them: no such reason, the big-blind ante is played by the simulator, ICM stays offline analysis (not played).
  // (Milestone 5 expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M5.md)
  const icm = EC.assess(cat.get('eightmax-5.25'), ['payoff.icm', 'ante.big-blind']); assert.equal(icm.compatible, true); assert.equal(icm.reasons.filter((x) => x.code === 'workbench-cannot-represent').length, 0);
  assert.equal(EC.WORKBENCH_REPRESENTS['ante.big-blind'].plays, true); assert.equal(EC.WORKBENCH_REPRESENTS['payoff.icm'].plays, false);
  assert.equal(EC.WORKBENCH_REPRESENTS['payoff.icm'].represents, GF.PAYOFF_MODELS.tournament.includes('icm'));
  assert.equal(EC.WORKBENCH_REPRESENTS['ante.big-blind'].represents, GF.ANTE_TYPES.includes('big-blind-ante'));
  for (const id of GF.FORMAT_IDS) assert.equal(EC.WORKBENCH_REPRESENTS['format.' + id].plays, GF.FEATURE_STATUS[id].simulatorImplemented);
  // the legacy engine: 8-max only, not six-max
  assert.equal(legacy.assess(GF.defaults('tournament-6max')).compatible, false); assert.ok(legacy.assess(GF.defaults('tournament-6max')).missing.includes('format.tournament-6max'));
  // capabilities not stated are unknown (unavailable), never assumed
  assert.equal(EC.capability(cat.get('eightmax-5.1-embedded'), 'payoff.bounty').status, 'unknown');
  const s = EC.summarize(cat.get('eightmax-5.25'));
  assert.deepEqual(s.seatCounts, [2, 3, 4, 5, 6, 7, 8]); assert.ok(s.missing.includes('rake.caps-by-players')); assert.ok(s.outOfScope.includes('format.cash-8max'));
  assert.equal(a525.capabilities().nativeDecisionExecution, false);
});

test('interface and protocol versions, strategy formats, backward compatibility statements', () => {
  const cat = EC.catalogFrom(PROFILES), p = cat.get('eightmax-5.25'), l = cat.get('eightmax-5.1-embedded');
  assert.equal(EC.checkProtocol(p, 'specProtocol', 4).ok, true);
  const five = EC.checkProtocol(p, 'specProtocol', 5); assert.equal(five.ok, true); assert.match(five.note, /although protocol 5 \(cash\) is accepted/);
  assert.equal(EC.checkProtocol(p, 'specProtocol', 6).code, 'unsupported-protocol');
  assert.equal(EC.checkProtocol(l, 'studyResult', 1).code, 'unsupported-protocol', 'the 5.1 engine writes no study results');
  assert.equal(EC.checkProtocol(p, 'nonsense', 1).code, 'unsupported-protocol');
  assert.equal(EC.strategyFormatStatus(p, 'eightmax-native-state-emmw4').workbenchReader, true);
  assert.equal(EC.strategyFormatStatus(l, 'eightmax-study-result-v1').engine, 'unknown');
  const bc = EC.backwardCompatibility(p); assert.equal(bc.verified[0].with, 'eightmax-5.24'); assert.ok(bc.claimed.length >= 1);
});

test('replaceable adapters: the factory maps kinds to classes and refuses non-adapters; positions map onto the Workbench\'s', () => {
  const cat = EC.catalogFrom(PROFILES), f = EC.defaultFactory();
  assert.deepEqual(f.list().sort(), ['eightmax-family', 'eightmax-legacy-embedded']);
  class Custom extends EC.OfflineEngineAdapter {} f.register('custom', Custom); assert.ok(f.has('custom'));
  assert.throws(() => f.register('bad', class {}), { code: 'invalid-adapter' });
  assert.throws(() => f.create({ schema: 'x' }), { code: 'profile-schema-unsupported' });
  const a = f.create(cat.get('eightmax-5.25'));
  assert.equal(a.positions(5).toWorkbench.HJ, 'UTG'); assert.equal(a.positions(2).toWorkbench.SB, 'BTN/SB');
  assert.throws(() => f.create(cat.get('eightmax-5.1-embedded')).positions(6), { code: 'unmapped-positions' });
  assert.equal(a.studyTable(GF.defaults('tournament-8max')).seatsInPreflopOrder.map((s) => s.enginePosition).join(), 'UTG,UTG+1,MP,HJ,CO,BTN,SB,BB');
});

test('decision execution stays disabled and frozen in both the Milestone 1 and the Milestone 4 layers', () => {
  assert.equal(EC.NATIVE_DECISION_EXECUTION, false); assert.equal(EA.NATIVE_DECISION_EXECUTION, false);
  assert.ok(Object.isFrozen(EC)); assert.ok(Object.isFrozen(EA));
  assert.throws(() => { 'use strict'; EC.NATIVE_DECISION_EXECUTION = true; });
  // the Milestone 1 registry keeps working for back-compatibility
  assert.equal(EA.defaultRegistry().select('EightMaxBuild=78d3759b04b55a3b').ok, true);
});
