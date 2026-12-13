'use strict';
// 0.37.0 Milestone 1: engine separation. The Workbench works without EightMax 5.24; adapters detect versions and builds from offline
// identity records, check compatibility with mock and described profiles, reject unknown versions, builds and formats, never execute a
// native decision, never start a process and never touch solver files.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto'), Module = require('node:module');
const ROOT = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const NEW = ['src/game-format.js', 'src/seat-model.js', 'src/position-map.js', 'src/game-state.js', 'src/engine-adapter.js', 'src/game-format-ui.js'];
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, f))).digest('hex');

test('the new modules load with nothing but each other: no process, file, network or engine access in their code', () => {
  const banned = /require\(['"](?:node:)?(?:child_process|fs|net|http|https|dgram|worker_threads|cluster)['"]\)|\bspawn\(|\bexecFile\(|\bfork\(|\bfetch\(|XMLHttpRequest|WebSocket|ActiveXObject|SendInput|mouse_event/;
  for (const f of NEW) { const t = read(f).replace(/'(?:[^'\\]|\\.)*'/g, "''"); const code = t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, ''); assert.ok(!banned.test(code), f + ' must not reach processes, files, the network, the engine or input: ' + (code.match(banned) || [])[0]); }
  for (const f of NEW.filter((x) => !x.endsWith('-ui.js'))) { const req = [...read(f).matchAll(/require\('([^']+)'\)/g)].map((m) => m[1]); assert.ok(req.every((r) => /^\.\/(game-format|seat-model|position-map)\.js$/.test(r)), f + ' requires ' + req.join(', ')); }
});

test('startup without EightMax 5.24: no 5.24 file in the application, the registry and every check work offline, no process is started', () => {
  const cp = require('node:child_process'), saved = {}, launched = [];
  for (const k of ['spawn', 'spawnSync', 'exec', 'execSync', 'execFile', 'execFileSync', 'fork']) { saved[k] = cp[k]; cp[k] = (...a) => { launched.push(k + ' ' + a[0]); throw new Error('process launch refused by the test'); }; }
  const origLoad = Module._load, loaded = [];
  Module._load = function (req, ...rest) { loaded.push(req); return origLoad.call(this, req, ...rest); };
  try {
    for (const f of NEW.filter((x) => !x.endsWith('-ui.js'))) delete require.cache[require.resolve('../' + f)];
    const GF = require('../src/game-format.js'), EA = require('../src/engine-adapter.js'), GS = require('../src/game-state.js');
    const reg = EA.defaultRegistry();
    assert.deepEqual(reg.list().map((x) => [x.engineVersion, x.connection]), [['5.1', 'legacy-unchanged'], ['5.24', 'disabled']]);
    for (const id of GF.FORMAT_IDS) { const c = GF.defaults(id); reg.list(); EA.checkCompatibility(EA.PROFILE_EIGHTMAX_524, c); EA.describeStudyTable(EA.PROFILE_EIGHTMAX_524, c); GF.load(GF.save(c)); }
    void GS;
    assert.deepEqual(launched, [], 'no engine or other process was started');
    assert.ok(!loaded.some((r) => /child_process|^(node:)?(fs|net|http)$/.test(r)), 'the modules loaded only each other: ' + loaded.join(', '));
  } finally { Module._load = origLoad; Object.assign(cp, saved); }
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.name === '.git' || e.name === 'test-results' ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  const files = walk(ROOT).map((f) => path.relative(ROOT, f).split(path.sep).join('/'));
  // 0.37.0 Milestone 4 (justified expectation change): the 5.24 IDENTITY RECORD (EightMax-Windows-5.24.identity.json, hashes only) ships as an
  // offline inspection fixture under examples/engine-fixtures/; the archive itself and every program of it are still refused.
  assert.ok(!files.some((f) => /EightMax-Windows-5\.24(?!\.identity\.json$)|release-5\.24/i.test(f)), 'the 5.24 archive is not shipped');
  assert.deepEqual(files.filter((f) => /EightMax-Windows-5\.24\.identity\.json$/.test(f)), ['examples/engine-fixtures/engine-folders/eightmax-5.24-repo/EightMax-Windows-5.24.identity.json'], 'only the identity fixture');   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md): folder eightmax-5.24-repository-identity-only renamed eightmax-5.24-repo (ZIP entries <= 120 characters)
  for (const h of ['47bfda80cc6cd2ff90b249ef828887633dea2f34bfc6166dfc5c77908b0d8c03', 'cc0ba06c1516f344055d45f52981abe6564981e5b42eb7884b3c48839e289946'])   // 5.24 mwcli.exe, EightMax.exe
    assert.ok(!files.filter((f) => f.endsWith('.exe')).some((f) => sha(f) === h), 'no EightMax 5.24 executable is shipped');
});

test('native decision execution is disabled and cannot be switched on', () => {
  const EA = require('../src/engine-adapter.js');
  assert.equal(EA.NATIVE_DECISION_EXECUTION, false);
  assert.throws(() => { 'use strict'; EA.NATIVE_DECISION_EXECUTION = true; }, TypeError, 'the export object is not writable through the module');
  assert.ok(Object.isFrozen(EA.PROFILE_EIGHTMAX_524) && Object.isFrozen(EA.PROFILE_EIGHTMAX_524.protocol) && Object.isFrozen(EA.PROFILE_LEGACY_51));
  for (const a of [...EA.defaultRegistry().byKey.values(), EA.mockAdapter()]) {
    const r = a.requestDecision({ state: {} }); assert.deepEqual([r.ok, r.code], [false, 'native-decision-execution-disabled']);
    assert.equal(a.capabilities().nativeDecisionExecution, false);
  }
  assert.equal(EA.PROFILE_EIGHTMAX_524.connection, 'disabled');
});

test('engine version detection and build identity verification from offline identity records', () => {
  const EA = require('../src/engine-adapter.js'), reg = EA.defaultRegistry();
  const ok = reg.select('EightMaxBuild=78d3759b04b55a3b'); assert.equal(ok.ok, true); assert.equal(ok.adapter.profile.engineVersion, '5.24'); assert.equal(ok.identity.origin, 'mwcli --build-id');
  assert.equal(reg.select({ version: '5.24', build: '78d3759b04b55a3b', files: [] }).ok, true, 'BUILD-INFO.json');
  assert.equal(reg.select(JSON.stringify({ version: '5.24', build: '78d3759b04b55a3b', multiwayProtocol: 1 })).ok, true, '/api/info document');
  assert.equal(reg.select({ version: '5.1', build: '7d08acc7eb4577ee' }).adapter.profile.role, 'legacy-embedded', 'the legacy engine is never reported as 5.24');
  assert.equal(reg.select({ version: '5.25', build: '1111111111111111' }).code, 'unsupported-engine-version');
  assert.equal(reg.select({ version: '5.23', build: 'c456acab1e2a9979' }).code, 'unsupported-engine-version', 'an older solver is not substituted for 5.24');
  assert.equal(reg.select({ version: '5.24', build: '2d032b5108d89ea4' }).code, 'build-identity-mismatch', 'the unreleased 5.24 candidate build is refused');
  assert.equal(reg.select({ version: '5.1', build: '78d3759b04b55a3b' }).code, 'build-identity-mismatch', 'a version that does not own the build');
  for (const bad of ['EightMaxBuild=xyz', '', 'garbage', null, { version: 'five', build: '78d3759b04b55a3b' }, { version: '5.24' }]) assert.equal(reg.select(bad).code, 'unrecognised-identity', JSON.stringify(bad));
  assert.throws(() => new EA.AdapterRegistry().register({ profile: {} }), { code: 'invalid-adapter' });
  assert.throws(() => EA.defaultRegistry().register(new EA.EngineAdapter(EA.PROFILE_EIGHTMAX_524)), { code: 'duplicate-adapter' });
  assert.throws(() => new EA.EngineAdapter({ ...EA.PROFILE_EIGHTMAX_524, adapterApi: 2 }), { code: 'adapter-api-mismatch' });
});

test('mock engine compatibility checks; unsupported game formats and player counts are rejected with reasons', () => {
  const EA = require('../src/engine-adapter.js'), GF = require('../src/game-format.js');
  const only8 = EA.mockAdapter({ formats: { 'tournament-8max': 'engine-supports-not-verified' }, playerCounts: [8] });
  const t8 = only8.checkCompatibility(GF.defaults('tournament-8max')); assert.equal(t8.compatible, true); assert.equal(t8.verified, false); assert.ok(t8.reasons.some((r) => r.code === 'engine-connection-disabled'));
  const t6 = only8.checkCompatibility(GF.defaults('tournament-6max')); assert.equal(t6.compatible, false); assert.deepEqual(t6.reasons.map((r) => r.code).filter((c) => c !== 'engine-connection-disabled'), ['unsupported-game-format', 'unsupported-player-count']);
  const c8 = only8.checkCompatibility(GF.defaults('cash-8max')); assert.equal(c8.compatible, false); assert.ok(c8.reasons.some((r) => r.code === 'unsupported-game-format'));
  const noAnte = EA.mockAdapter({ anteTypes: ['bba'] }); assert.ok(noAnte.checkCompatibility(GF.defaults('tournament-8max')).reasons.some((r) => r.code === 'unsupported-ante'));
  const bad = GF.defaults('tournament-8max'); bad.rake.enabled = true; assert.equal(only8.checkCompatibility(bad).reasons[0].code, 'invalid-configuration');
  assert.deepEqual(only8.calls, ['checkCompatibility', 'checkCompatibility', 'checkCompatibility', 'checkCompatibility']);
  // the described 5.24 profile: tournaments covered by the engine's rules, cash present but out of scope, nothing verified
  for (const id of GF.FORMAT_IDS) {
    const r = EA.checkCompatibility(EA.PROFILE_EIGHTMAX_524, GF.defaults(id)); assert.equal(r.verified, false);
    assert.equal(r.compatible, id.startsWith('tournament'), id); if (id.startsWith('cash')) assert.ok(r.reasons.some((x) => x.code === 'engine-format-out-of-scope'));
  }
  // the legacy embedded engine only ever played eight-seat tournaments
  assert.equal(EA.checkCompatibility(EA.PROFILE_LEGACY_51, GF.defaults('tournament-8max')).compatible, true);
  assert.equal(EA.checkCompatibility(EA.PROFILE_LEGACY_51, GF.defaults('tournament-6max')).compatible, false);
});

test('study-table description for an engine: big-blind units, ante type and position names translated by relative position', () => {
  const EA = require('../src/engine-adapter.js'), GF = require('../src/game-format.js');
  const d8 = EA.describeStudyTable(EA.PROFILE_EIGHTMAX_524, GF.defaults('tournament-8max'));
  assert.deepEqual([d8.players, d8.unit, d8.smallBlind, d8.bigBlind, d8.anteType, d8.antePerPlayer, d8.startingPotBB], [8, 'BB', 0.5, 1, 'classic', 0.1, 2.3]);
  assert.deepEqual(d8.seatsInPreflopOrder.map((s) => s.enginePosition), ['UTG', 'UTG+1', 'MP', 'HJ', 'CO', 'BTN', 'SB', 'BB']);
  const five = GF.defaults('tournament-6max'); five.seats[4] = { seatId: 4, occupied: false, stack: 0, sittingOut: false };
  const d5 = EA.describeStudyTable(EA.PROFILE_EIGHTMAX_524, five);
  assert.deepEqual(d5.seatsInPreflopOrder.map((s) => [s.workbenchPosition, s.enginePosition]), [['UTG', 'HJ'], ['CO', 'CO'], ['BTN', 'BTN'], ['SB', 'SB'], ['BB', 'BB']]);
  assert.equal(d5.startingPotBB, 2);
});

test('no solver files are modified: the embedded EightMax 5.1 engine and its vendor files keep their recorded hashes', () => {
  assert.equal(sha('native/mwcli.exe'), 'b3e675bfe2ae231e7d637de07886af6b511905d5225db96fe12ce2c3ccab2f72');
  const prov = JSON.parse(read('vendor/eightmax-5.1/provenance.json')); assert.equal(prov.build, '7d08acc7eb4577ee');
  for (const f of prov.files) assert.equal(sha(f.path), f.sha256, f.path);
  const rel = JSON.parse(read('release-0370-m1.json'));
  assert.equal(rel.nativeEngine.changed, false); assert.equal(rel.eightMax524.connected, false); assert.equal(rel.eightMax524.shipped, false);
  // 0.37.0 M6: an executable a LATER milestone rebuilt on Windows CI is followed through its recorded rebuild chain - the first rebuild
  // replaced exactly the Milestone 4.0 binary, each next one its predecessor, and the file on disk is exactly the last rebuild
  const { rebuildChain } = require('./release-chain.cjs');
  for (const [k, v] of Object.entries(rel.executables)) {
    const chain = rebuildChain(k, 'release-0370-m1.json'); let want = v.sha256;
    for (const r of chain) { assert.equal(r.replaces, want, k + ': ' + r.milestone + ' replaced the binary shipped before it'); want = r.sha256; }
    assert.equal(sha(k), want, k + (chain.length ? ' is exactly the binary of its last recorded rebuild (' + chain[chain.length - 1].milestone + ')' : ' is exactly the Milestone 4.0 executable'));
  }
});
