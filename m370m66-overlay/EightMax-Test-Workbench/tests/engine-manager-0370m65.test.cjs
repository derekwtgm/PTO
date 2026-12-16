'use strict';
// 0.37.0 Milestone 6.5: the engine manager (analysis/engine-manager.cjs), its manifests, trust store, selection and install, the tools
// (engine-manifest, trusted-engines, engine-manager CLI) and the analyzer / service wiring. Fake engines: Linux shell scripts in
// tests/fixtures/m65/fake-engines/ (skipped on Windows, which has no /bin/sh). Real engine: the EightMax 5.35 Linux mwcli named by
// EIGHTMAX_M64_MWCLI (skipped when absent). Every test works in temporary application roots and data dirs, never in the package.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const EM = require('../analysis/engine-manager.cjs'), MB = require('../analysis/mwcli-bridge.cjs'), SI = require('../analysis/solver-identity.cjs'), A = require('../analysis/analyzer.cjs');
const MF = require('../tools/engine-manifest-0370m65.cjs'), TE = require('../tools/trusted-engines-0370m65.cjs'), CLI = require('../tools/engine-manager-0370m65.cjs');
const R = require('../src/solver-analysis-result.js');

const ROOT = path.join(__dirname, '..'), FAKES = path.join(__dirname, 'fixtures', 'm65', 'fake-engines');
const HOST = EM.hostPlatform(), FAKE_BUILD = '536fa4e000000001', B535 = '2e68f567199245a4', B536 = '7f8469d8a33cab7f';
const NO_SH = process.platform === 'win32' ? 'the fake engines are /bin/sh scripts (Linux CI)' : false;
const MW = process.env.EIGHTMAX_M64_MWCLI ? path.resolve(process.env.EIGHTMAX_M64_MWCLI) : null;
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex'), shaFile = (f) => sha(fs.readFileSync(f));
const REAL = !!(MW && fs.existsSync(MW) && process.platform === 'linux' && shaFile(MW) === SI.PINNED.linuxMwcli.sha256);
const NO_REAL = REAL ? false : 'EIGHTMAX_M64_MWCLI is not set to the pinned Linux mwcli build of EightMax 5.35 (' + SI.PINNED.linuxMwcli.sha256.slice(0, 12) + '...)';
const tmp = (p) => fs.mkdtempSync(path.join(os.tmpdir(), p)), rm = (d) => fs.rmSync(d, { recursive: true, force: true });
// a killed process re-parented to an init that does not reap (some containers) stays a zombie (state Z): it has terminated
const zombie = (pid) => { try { return /^\S+ \(.*\) Z/.test(fs.readFileSync('/proc/' + pid + '/stat', 'utf8')); } catch (e) { return false; } };
// 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md): a pid that kill(pid, 0) still found but whose /proc entry is gone (ENOENT) was
// reaped between the two calls: it is gone, not alive (the 6.5 helper reported it alive)
const alive = (pid) => { try { process.kill(pid, 0); } catch (e) { return e.code === 'EPERM'; } if (process.platform !== 'linux') return true; try { return !/^\S+ \(.*\) [ZX]/.test(fs.readFileSync('/proc/' + pid + '/stat', 'utf8')); } catch (e) { return e.code !== 'ENOENT'; } };   // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md)
const walk = (d) => { const out = []; const w = (x) => { for (const e of fs.readdirSync(x, { withFileTypes: true })) { const p = path.join(x, e.name); if (e.isDirectory()) w(p); else out.push(path.relative(d, p) + ':' + fs.statSync(p).size); } }; if (fs.existsSync(d)) w(d); return out.sort(); };

// ------------------------------------------------------------------------------------------------ temporary application roots
/** A temporary application root with solvers/ and a data dir outside it. */
function world() {
  const base = tmp('m65-em-'), root = path.join(base, 'app'), data = path.join(base, 'data');
  fs.mkdirSync(path.join(root, 'solvers'), { recursive: true }); fs.mkdirSync(data);
  return { base, root, data, solvers: path.join(root, 'solvers'), done: () => rm(base) };
}
/** Puts a fake engine into <dir>/<id>/ (program 'mwcli' + one data file) and writes its manifest (the tool, without running it). */
async function addEngine(dir, id, script, o) {
  const x = o || {}, folder = path.join(dir, id);
  fs.mkdirSync(path.join(folder, 'data'), { recursive: true });
  fs.copyFileSync(path.join(FAKES, script), path.join(folder, 'mwcli')); fs.chmodSync(path.join(folder, 'mwcli'), 0o755);
  fs.writeFileSync(path.join(folder, 'data', 'notes.txt'), 'fake engine data file ' + id + '\n');
  for (const [name, text] of Object.entries(x.files || {})) fs.writeFileSync(path.join(folder, name), text);   // e.g. variant.txt of fake-536-variant.sh
  const r = await MF.makeManifest(folder, { engineId: id, engineVersion: x.version || '5.36', program: 'mwcli', platform: x.platform || HOST, build: x.build || FAKE_BUILD,
    apiVersion: x.apiVersion === undefined ? '1.0.0' : x.apiVersion, resultCompatibleWith: x.rcw || [B535], run: false, source: { kind: 'test fixture', script } });
  assert.equal(r.ok, true, JSON.stringify(r));
  fs.writeFileSync(path.join(folder, EM.MANIFEST_FILE), r.text);
  return path.join(folder, EM.MANIFEST_FILE);
}
async function trust(file, items) { const r = await TE.makeTrust(items); assert.equal(r.ok, true, JSON.stringify(r)); fs.writeFileSync(file, r.text); return r.value; }
function manager(w, extra) {
  return EM.createManager(Object.assign({ root: w.root, dataDir: w.data, env: {}, buildIdTimeoutMs: 4000, capabilitiesTimeoutMs: 4000 }, extra || {}));
}
const trustFile = (w) => path.join(w.solvers, 'TRUSTED-ENGINES.json');
// the first-integration decision record (hoisted: used by tests above its 6.4 reference numbers further down)
function firstRecord() { return fs.readFileSync(path.join(ROOT, 'examples', 'solver-analysis', 'hands', 'first-integration-bb-vs-co-open-2.5.jsonl'), 'utf8').split('\n').filter(Boolean)[0]; }

// ------------------------------------------------------------------------------------------------ shipped data
test('M6.5 shipped engines: trust store, 5.35 manifest, 5.1 rollback manifest (native/mwcli.exe in place), regenerated by the tool', async () => {
  const t = JSON.parse(fs.readFileSync(path.join(ROOT, EM.TRUST_FILE), 'utf8'));
  assert.deepEqual(EM.checkTrust(t), []);
  const byId = Object.fromEntries(t.engines.map((e) => [e.engineId, e]));
  assert.equal(byId['eightmax-5.35'].status, 'legacy'); assert.equal(byId['eightmax-5.1-rollback'].status, 'rollback');
  // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md) - 5.36 bundled: the shipped store
  // also has the final EightMax 5.36 (supported, API 1.0.0, results compatible with 5.35), with the program and manifest pinned in the tests
  // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md) - 5.37 bundled: the shipped store also has
  // the final EightMax 5.37 (supported, the newest supported engine = the default), pinned in the tests like 5.36
  assert.deepEqual(t.engines.map((e) => e.engineId).sort(), ['eightmax-5.1-rollback', 'eightmax-5.35', 'eightmax-5.36', 'eightmax-5.37']);   // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md)
  const PIN65 = require('./fixtures/m65/pinned-engines-0370m65.cjs'); assert.deepEqual(PIN65.trustProblems(t), []);
  assert.deepEqual([byId['eightmax-5.36'].status, byId['eightmax-5.36'].build, byId['eightmax-5.36'].apiVersion, byId['eightmax-5.36'].platform], ['supported', B536, '1.0.0', 'windows-x64']);
  // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md): two supported engines (5.36 and 5.37); the default is the
  // newest supported one (design 2.3), 5.37; 5.36 stays supported and selectable (m66-design 0.4)
  assert.deepEqual(t.engines.filter((e) => e.status === 'supported').map((e) => e.engineId).sort(), ['eightmax-5.36', 'eightmax-5.37'], 'the supported engines');   // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md)
  assert.equal(t.engines.filter((e) => e.status === 'supported').sort((a, b) => EM.versionCompare(b.engineVersion, a.engineVersion))[0].engineId, 'eightmax-5.37', 'the newest supported engine is 5.37');   // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md)
  for (const e of t.engines) {
    const mf = path.join(ROOT, 'solvers', e.engineId, EM.MANIFEST_FILE); assert.equal(shaFile(mf), e.manifestSha256, e.engineId + ': the trust entry pins its manifest');
    const m = JSON.parse(fs.readFileSync(mf, 'utf8')); assert.deepEqual(EM.checkManifest(m), [], e.engineId); assert.equal(EM.trustDisagrees(e, m), null, e.engineId);
  }
  const m35 = JSON.parse(fs.readFileSync(path.join(ROOT, 'solvers/eightmax-5.35', EM.MANIFEST_FILE), 'utf8'));
  assert.deepEqual([m35.build, m35.apiVersion, m35.program, m35.platform, m35.engineVersion], [B535, null, 'mwcli.exe', 'windows-x64', '5.35']);
  const files = Object.fromEntries(m35.files.map((f) => [f.path, f]));
  assert.equal(files['mwcli.exe'].sha256, SI.PINNED.windowsMwcli.sha256); assert.equal(files['mwcli.exe'].bytes, SI.PINNED.windowsMwcli.bytes);
  for (const b of SI.PINNED.bundled) assert.equal(files[b.path].sha256, b.sha256, b.path);
  assert.ok(files['IDENTITY.json'] && files['README.txt'], 'the identity record and the read-me are listed too');
  assert.equal(m35.files.length, SI.PINNED.bundled.length + 2);
  const m51 = JSON.parse(fs.readFileSync(path.join(ROOT, 'solvers/eightmax-5.1-rollback', EM.MANIFEST_FILE), 'utf8'));
  assert.deepEqual([m51.build, m51.program, m51.filesRelativeTo, m51.files.length], ['7d08acc7eb4577ee', 'native/mwcli.exe', 'application', 1]);
  assert.equal(m51.files[0].sha256, SI.PINNED.rollback51.sha256); assert.equal(shaFile(path.join(ROOT, 'native/mwcli.exe')), SI.PINNED.rollback51.sha256, 'native/mwcli.exe unchanged');
  // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md) - 5.36 bundled: the 5.36 manifest
  const m36 = JSON.parse(fs.readFileSync(path.join(ROOT, 'solvers/eightmax-5.36', EM.MANIFEST_FILE), 'utf8'));
  assert.deepEqual([m36.build, m36.apiVersion, m36.program, m36.platform, m36.engineVersion, m36.resultCompatibleWith], [B536, '1.0.0', 'mwcli.exe', 'windows-x64', '5.36', [B535]]);
  assert.deepEqual(m36.files.map((f) => f.path), ['IDENTITY.json', 'README.txt', 'mwcli.exe'], 'the program, its identity record and its read-me (no web libraries: identical to the 5.35 copies)');
  const f36 = m36.files.find((f) => f.path === 'mwcli.exe'); assert.deepEqual([f36.sha256, f36.bytes], [PIN65.ENGINES['eightmax-5.36'].programSha256, 5188608]);
  assert.equal(shaFile(path.join(ROOT, 'solvers/eightmax-5.36/mwcli.exe')), f36.sha256);
  const id36 = JSON.parse(fs.readFileSync(path.join(ROOT, 'solvers/eightmax-5.36/IDENTITY.json'), 'utf8'));
  assert.deepEqual([id36.build, id36.solver.apiVersion, id36.bundledFiles[0].sha256, id36.linuxReproducibleBuild.bundled, id36.gtoClaim, id36.accuracyVerified], [B536, '1.0.0', f36.sha256, false, false, false]);
  {
    const src = Object.assign({}, m36.source); delete src.buildIdFrom; delete src.apiVersionFrom;
    const r = await MF.makeManifest(path.join(ROOT, 'solvers/eightmax-5.36'), { engineId: 'eightmax-5.36', engineVersion: '5.36', program: 'mwcli.exe', platform: 'windows-x64', build: B536, apiVersion: '1.0.0',
      resultCompatibleWith: [B535], source: src, run: false });
    assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(r.text, fs.readFileSync(path.join(ROOT, 'solvers/eightmax-5.36', EM.MANIFEST_FILE), 'utf8'), 'solvers/eightmax-5.36');
  }
  // the tool regenerates both manifests byte for byte (same arguments, same source block)
  for (const [m, dir, extra] of [[m35, 'solvers/eightmax-5.35', {}], [m51, 'solvers/eightmax-5.1-rollback', { filesRelativeTo: 'application', files: ['native/mwcli.exe'] }]]) {
    const src = Object.assign({}, m.source); delete src.buildIdFrom; delete src.apiVersionFrom;
    const r = await MF.makeManifest(path.join(ROOT, dir), Object.assign({ engineId: m.engineId, engineVersion: m.engineVersion, program: m.program, platform: m.platform, build: m.build, apiVersion: null,
      resultCompatibleWith: [], source: src, run: false }, extra));
    assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(r.text, fs.readFileSync(path.join(ROOT, dir, EM.MANIFEST_FILE), 'utf8'), dir);
  }
  // the legacy profiles: 5.35 has no --ranges / --hardware / --capabilities and no reserved tables
  const L = EM.LEGACY_PROFILES[B535];
  for (const f of ['ranges', 'hardware', 'capabilities', 'reservedTables', 'huSolver']) assert.equal(EM.featureOf(L, f).has, false, f);
  for (const f of ['node', 'ev', 'gain', 'train', 'buildId', 'postflopRoot', 'dealStreams', 'philox64', 'spec:4', 'abstraction:compact', 'gain:exact-hu']) assert.equal(EM.featureOf(L, f).has, true, f);
  assert.equal(L.verbs.length, 47); assert.equal(EM.LEGACY_PROFILES['7d08acc7eb4577ee'].verbs.length, 22);
  assert.deepEqual(EM.compatibility(L, ['ranges', 'node']).missing, ['ranges']); assert.equal(EM.compatibility(L, ['ranges']).code, 'engine-feature-missing');
  assert.deepEqual(EM.compatibility(L, ['no-such-thing']).unknown, ['no-such-thing']);
});

test('M6.5 shipped engines on this computer: listed, files checked, never started on another platform; the selection is outside the package', async () => {
  const data = tmp('m65-data-');
  try {
    const before = walk(path.join(ROOT, 'solvers'));
    const m = EM.createManager({ root: ROOT, dataDir: data, env: {} }), l = await m.list();
    assert.equal(l.ok, true);
    const byId = Object.fromEntries(l.engines.map((e) => [e.engineId, e]));
    assert.ok(byId['eightmax-5.35'] && byId['eightmax-5.1-rollback']);
    assert.ok(byId['eightmax-5.36'], 'the bundled 5.36 is listed');   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md) - 5.36 bundled
    assert.ok(byId['eightmax-5.37'], 'the bundled 5.37 is listed');   // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md) - 5.37 bundled
    if (HOST !== 'windows-x64') {
      for (const id of ['eightmax-5.35', 'eightmax-5.1-rollback', 'eightmax-5.36', 'eightmax-5.37']) {   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md) - 5.36 bundled; 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md) - 5.37 bundled
        assert.equal(byId[id].code, 'engine-platform-mismatch', id); assert.match(byId[id].checks.files, /^ok/, id + ': the files are verified first');
        assert.equal(byId[id].checks.buildId, 'not-run', id + ': a Windows program is never started here');
      }
      assert.equal(l.current.code, 'engine-none-usable');
    } else {
      // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md) - 5.36 bundled: on Windows the three
      // shipped engines verified and the default was 5.36 (then the only supported engine). Replaced in Milestone 6.6:
      // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md) - 5.37 bundled: the four shipped engines verify;
      // nothing selected -> the default is 5.37 (the newest supported engine); 5.36 (supported), 5.35 (legacy) and 5.1 (rollback) stay usable
      for (const id of ['eightmax-5.37', 'eightmax-5.36', 'eightmax-5.35', 'eightmax-5.1-rollback']) assert.equal(byId[id].usable, true, id + ' ' + JSON.stringify(byId[id].code));   // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md)
      assert.deepEqual([l.current.engineId, l.current.how], ['eightmax-5.37', 'default']);   // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md)
    }
    assert.equal(l.selectionFile, path.join(data, 'engine-selection.json')); assert.ok(!MB.isInside(l.selectionFile, ROOT));
    assert.deepEqual(walk(path.join(ROOT, 'solvers')), before, 'nothing written into the package');
  } finally { rm(data); }
});

// ------------------------------------------------------------------------------------------------ data dir
test('M6.5 data dir: EIGHTMAX_WB_DATA, LOCALAPPDATA (Windows), XDG_DATA_HOME, ~/.local/share; never inside the application folder', () => {
  const root = path.resolve(os.tmpdir(), 'm65-app-x'), w = path.resolve(os.tmpdir(), 'm65-wb-data');
  assert.equal(EM.dataDirOf({ root, env: { EIGHTMAX_WB_DATA: w }, platform: 'linux' }).dir, w);
  assert.equal(EM.dataDirOf({ root, env: { LOCALAPPDATA: path.resolve(os.tmpdir(), 'lad') }, platform: 'win32' }).dir, path.join(path.resolve(os.tmpdir(), 'lad'), 'EightMax-Test-Workbench'));
  assert.equal(EM.dataDirOf({ root, env: { XDG_DATA_HOME: '/srv/xdg', HOME: '/home/u' }, platform: 'linux' }).dir, path.resolve('/srv/xdg/EightMax-Test-Workbench'));
  assert.equal(EM.dataDirOf({ root, env: { HOME: '/home/u' }, platform: 'linux' }).dir, path.resolve('/home/u/.local/share/EightMax-Test-Workbench'));
  assert.equal(EM.dataDirOf({ root, env: { EIGHTMAX_WB_DATA: path.join(root, 'data') }, platform: 'linux' }).code, 'engine-data-dir-refused');
  assert.equal(EM.dataDirOf({ root, env: { EIGHTMAX_WB_DATA: 'relative/dir' }, platform: 'linux' }).code, 'engine-data-dir-refused');
  assert.equal(EM.dataDirOf({ root, env: {}, platform: 'win32' }).code, 'engine-data-dir-refused');
});

// ------------------------------------------------------------------------------------------------ fake engines
test('M6.5 fake 5.36: usable through --build-id + --capabilities; feature checks; the bridge runner refuses nothing it should run', { skip: NO_SH }, async () => {
  const w = world();
  try {
    const mf = await addEngine(w.solvers, 'eightmax-5.36', 'fake-536.sh');
    await trust(trustFile(w), [{ manifest: mf, status: 'supported' }]);
    const m = manager(w), v = await m.verify('eightmax-5.36');
    assert.equal(v.ok, true, JSON.stringify(v));
    const e = v.engine;
    assert.deepEqual([e.engineId, e.engineVersion, e.build, e.apiVersion, e.status, e.label, e.trusted, e.identityVerified, e.capabilitiesSource], ['eightmax-5.36', '5.36', FAKE_BUILD, '1.0.0', 'supported', 'trusted', true, true, '--capabilities']);
    assert.equal(e.program, path.join(w.solvers, 'eightmax-5.36', 'mwcli')); assert.equal(e.programDisplay, 'solvers/eightmax-5.36/mwcli');
    for (const f of ['ranges', 'hardware', 'capabilities', 'reservedTables', 'postflopRoot', 'weightedRanges', 'spec:5', 'maxSeats:8']) assert.equal(e.has(f), true, f);
    assert.equal(e.has('huSolver'), false); assert.equal(e.has('nonsense'), false); assert.equal(e.feature('nonsense').known, false);
    assert.deepEqual(e.resultCompatibleWith, [B535]); assert.equal(e.canReuse(B535), true); assert.equal(e.canReuse(FAKE_BUILD), true); assert.equal(e.canReuse('7d08acc7eb4577ee'), false);
    assert.equal(e.compatible(['ranges', 'postflopRoot']).ok, true); assert.equal((await m.compatible('eightmax-5.36', ['huSolver'])).code, 'engine-feature-missing');
    assert.equal(Object.isFrozen(e) && Object.isFrozen(e.capabilities) && Object.isFrozen(e.capabilities.features), true, 'the engine and its capabilities are frozen');
    assert.equal(e.capabilities.format, 'eightmax-solver-capabilities'); assert.equal(e.checks.capabilities, 'ok (--capabilities 1.0.0)');
    const cur = await m.current(); assert.equal(cur.ok, true); assert.equal(cur.how, 'default'); assert.equal(cur.engine.engineId, 'eightmax-5.36');
    // the fake refuses every other verb (a 5.36 verb the Workbench must not assume): --hardware is listed but answers usage -> a bridge error code
    const h = await m.hardware('eightmax-5.36'); assert.equal(h.ok, false); assert.equal(h.code, 'solver-usage-error');
    const bc = await e.bridge().capabilities({ timeoutMs: 4000 }); assert.equal(bc.ok, true); assert.equal(bc.info.build, FAKE_BUILD);
    assert.deepEqual(MB.VERBS, ['buildId', 'train', 'node', 'ev', 'gain', 'cudaInfo', 'stateInfo'], 'the 6.4 verb list is unchanged'); assert.deepEqual(MB.VERBS_65, ['capabilities', 'hardware', 'ranges']);
    assert.deepEqual(MB.checkSchema('ranges', { format: 'eightmax-ranges', node: {}, seats: [{ seat: 0, total: 2, reach: [0.5, 0], usesUniform: [1] }] }), []);
    assert.ok(MB.checkSchema('ranges', { format: 'eightmax-ranges', node: {}, seats: [{ seat: 0, total: 2, reach: [0.5] }] }).length > 0);
    assert.deepEqual(walk(w.data).filter((f) => !f.startsWith('engine-selection')), [], 'verification writes nothing into the data dir');
  } finally { w.done(); }
});

test('M6.5 rejection codes: every broken engine is rejected with its code, listed with the reason and never used', { skip: NO_SH }, async () => {
  const w = world();
  try {
    const pidFile = path.join(w.base, 'hang.pids');
    const cases = [
      ['wrong-build', 'wrong-build.sh', {}, 'engine-build-mismatch', /printed build 536fbad000000002/],
      ['extra-buildid', 'extra-buildid.sh', {}, 'engine-build-mismatch', /exactly one line/],
      ['wrong-api', 'wrong-api.sh', { apiVersion: '2.0.0' }, 'engine-api-incompatible', /major 2/],
      ['wrong-api-1', 'wrong-api.sh', {}, 'engine-api-incompatible', /major 2/],
      ['bad-caps', 'bad-caps.sh', {}, 'engine-api-incompatible', /not one JSON object/],
      ['extra-output', 'extra-output.sh', {}, 'engine-api-incompatible', /more than one line/],
      ['crash-exit', 'crash-exit.sh', {}, 'engine-not-runnable', /--build-id crashed/],
      ['crash-signal', 'crash-signal.sh', {}, 'engine-not-runnable', /--capabilities crashed .*signal SIGSEGV/],
      ['hang', 'hang.sh', {}, 'engine-not-runnable', /did not answer in time/],
      ['legacy-unknown', 'fake-536.sh', { apiVersion: null }, 'engine-api-incompatible', /not a known legacy build/],
      ['caps-disagree', 'fake-536.sh', { rcw: [] }, 'engine-api-incompatible', /resultCompatibleWith/],
      ['other-platform', 'hang.sh', { platform: HOST === 'windows-x64' ? 'linux-x64' : 'windows-x64' }, 'engine-platform-mismatch', /not started/],
    ];
    const items = [];
    for (const [id, script, o] of cases) items.push({ manifest: await addEngine(w.solvers, id, script, o), status: 'supported' });
    // untrusted: a valid engine whose manifest is not in the trust store (its program would hang: it must never be started)
    await addEngine(w.solvers, 'not-trusted', 'hang.sh');
    // file mismatch: a trusted engine whose data file changed afterwards (hang program: must never be started)
    items.push({ manifest: await addEngine(w.solvers, 'tampered', 'hang.sh'), status: 'supported' });
    await trust(trustFile(w), items);
    fs.appendFileSync(path.join(w.solvers, 'tampered', 'data', 'notes.txt'), 'x');
    const m = manager(w, { childEnv: { M65_FAKE_PIDFILE: pidFile }, buildIdTimeoutMs: 1500 });
    const t0 = Date.now(), l = await m.list();
    const byId = Object.fromEntries(l.engines.map((e) => [e.engineId, e]));
    for (const [id, , , code, re] of cases) { assert.equal(byId[id].usable, false, id); assert.equal(byId[id].code, code, id + ': ' + byId[id].reason); assert.match(byId[id].reason, re, id); }
    assert.equal(byId['not-trusted'].code, 'engine-untrusted'); assert.match(byId['not-trusted'].reason, /not in the trust store/);
    assert.equal(byId.tampered.code, 'engine-file-mismatch'); assert.match(byId.tampered.reason, /data\/notes\.txt/);
    assert.deepEqual(l.usable, []); assert.equal(l.rejected.length, cases.length + 2);
    assert.equal(l.current.code, 'engine-none-usable', 'no rejected engine is ever used');
    // the hanging engine was started once (by its verification) and killed with its child; the untrusted, tampered and other-platform
    // engines with the same program were never started
    const pids = fs.readFileSync(pidFile, 'utf8').split('\n').filter(Boolean).map(Number);
    assert.equal(pids.length, 2, 'one hang.sh and its sleep child: only the trusted, matching, same-platform hang engine ran');
    for (const p of pids) assert.equal(alive(p), false, 'process ' + p + ' was killed');
    assert.equal(byId.hang.checks.buildId, 'failed');
    assert.ok(Date.now() - t0 < 30000);
    for (const [id, , , code] of cases.slice(0, 3)) { const s = await m.select(id); assert.equal(s.ok, false); assert.equal(s.code, code, 'select ' + id + ' refused'); }
    assert.equal(fs.existsSync(path.join(w.data, 'engine-selection.json')), false, 'a refused selection writes nothing');
    // a second list uses the cached verdicts (no new start of the hanging program)
    await m.list(); assert.equal(fs.readFileSync(pidFile, 'utf8').split('\n').filter(Boolean).length, 2);
  } finally { w.done(); }
});

test('M6.5 capabilities checks and Solver API 1.0 verbs through fakes: build, platform, verbs, output size; --hardware, --ranges, the --node fallback', { skip: NO_SH }, async () => {
  const w = world();
  try {
    const cases = [
      ['caps-build', 'engine-api-incompatible', /build 536fbad000000002 != 536fa4e000000001/],
      ['caps-platform', 'engine-api-incompatible', new RegExp('platform windows-arm64 != manifest ' + HOST)],
      ['caps-no-verbs', 'engine-api-incompatible', /does not list --capabilities and --build-id/],
      ['caps-huge', 'engine-not-runnable', /--capabilities printed too much output/],
    ];
    const items = [];
    for (const [v] of cases) items.push({ manifest: await addEngine(w.solvers, v, 'fake-536-variant.sh', { files: { 'variant.txt': v + '\n' } }), status: 'supported' });
    items.push({ manifest: await addEngine(w.solvers, 'eightmax-5.36', 'fake-536-variant.sh', { files: { 'variant.txt': 'full\n' } }), status: 'supported' });
    await trust(trustFile(w), items);
    const m = manager(w), l = await m.list(), byId = Object.fromEntries(l.engines.map((e) => [e.engineId, e]));
    for (const [id, code, re] of cases) { assert.equal(byId[id].usable, false, id); assert.equal(byId[id].code, code, id + ': ' + byId[id].reason); assert.match(byId[id].reason, re, id); assert.equal(byId[id].checks.capabilities, 'failed', id); }
    assert.deepEqual(l.usable, ['eightmax-5.36']);
    const e = (await m.verify('eightmax-5.36')).engine, wb = path.join(w.base, 'wb');
    assert.equal(e.has('ranges'), true); assert.equal(e.has('hardware'), true);
    // --hardware: advice only
    const h = await m.hardware('eightmax-5.36'); assert.equal(h.ok, true, JSON.stringify(h));
    assert.deepEqual(h.hardware.recommended, { threadsShared: 1, threadsDeal: 4, batchDeals: 8, memoryMiB: 4000 }); assert.match(h.note, /advice/);
    // --ranges when the capabilities list it (one call); the memory argument only when given
    const spec = { protocol: 4, n: 2, hands: [[], []] }, st = path.join(w.base, 'x.state');
    let r = await e.ranges(spec, st, { path: [1], board: [] }, { workBase: wb });
    assert.equal(r.ok, true, JSON.stringify(r)); assert.deepEqual([r.method, r.calls, r.output.fakeArgc], ['--ranges', 1, 4]);
    assert.deepEqual(r.output.seats.map((x) => [x.seat, x.total, x.reach, x.usesUniform, x.blockedCount]), [[0, 3, [0.5, 0.25, 0], [1], 1], [1, 2, [0.5, 0.5], [], 0]]);
    r = await e.ranges(spec, st, { path: [1] }, { memMiB: 512, workBase: wb }); assert.equal(r.ok, true); assert.equal(r.output.fakeArgc, 5, '--ranges spec state request 512');
    // the --node fallback when forced: this fake refuses --node (usage), and the error is passed on with the method
    r = await e.ranges(spec, st, { path: [1] }, { method: 'node', workBase: wb }); assert.deepEqual([r.ok, r.method, r.code], [false, '--node', 'solver-usage-error']);
    assert.equal((await e.ranges(spec, st, { path: [1], seats: [0, 0] }, { method: 'node', workBase: wb })).code, 'engine-bad-request');
    assert.equal((await e.ranges(spec, st, { path: [1] }, { method: 'other' })).code, 'engine-bad-request');
    // the legacy profiles: no --ranges (the real 5.35 test below uses the --node fallback); the spec protocols mw.cpp accepts
    assert.equal(EM.featureOf(EM.LEGACY_PROFILES[B535], 'ranges').has, false); assert.equal(EM.featureOf(EM.LEGACY_PROFILES[B535], 'spec:1').has, true); assert.equal(EM.featureOf(EM.LEGACY_PROFILES[B535], 'spec:5').has, true);
    assert.equal(EM.featureOf(EM.LEGACY_PROFILES['7d08acc7eb4577ee'], 'spec:3').has, true); assert.equal(EM.featureOf(EM.LEGACY_PROFILES['7d08acc7eb4577ee'], 'spec:5').has, false);
    // CLI hardware: exit 0 with the advice
    const o = []; const res = await CLI.run(['hardware', 'eightmax-5.36', '--root', w.root, '--data-dir', w.data, '--json'], (x) => o.push(x));
    assert.equal(res.code, 0); assert.equal(JSON.parse(o.join('')).hardware.logicalProcessors, 4);
  } finally { w.done(); }
});

// the Windows fake engine (design 2.5: a tiny C console program cross-compiled for Windows; source and build line in
// tests/fixtures/m65/fake-engines/win/fake-engine.c, reproducible bytes pinned here); its behaviour comes from fake-mode.txt next to it
const WIN_FAKE = path.join(FAKES, 'win', 'fake-engine.exe'), WIN_FAKE_SHA = require('./fixtures/m65/pinned-engines-0370m65.cjs').WIN_FAKE.sha256;
const NO_WIN = process.platform === 'win32' ? false : 'the Windows fake engine runs on Windows only (Linux CI uses the shell fakes; Wine was used as functional evidence)';
test('M6.5 Windows fake engine: the pinned test program; rejection codes on Windows (wrong build, API, capabilities, crash, hang)', async (t) => {
  assert.equal(shaFile(WIN_FAKE), WIN_FAKE_SHA, 'the committed fake-engine.exe is the reproducible build of fake-engine.c');
  const src = fs.readFileSync(path.join(FAKES, 'win', 'fake-engine.c'), 'utf8'); assert.match(src, /TEST FIXTURE - a FAKE engine/); assert.match(src, /-Wl,--no-insert-timestamp/);
  await t.test('Windows run', { skip: NO_WIN }, async () => {
    const w = world();
    try {
      const pidFile = path.join(w.base, 'pids'), items = [];
      const cases = [['ok', null, null], ['wrong-build', 'engine-build-mismatch', /printed build 536fbad000000002/], ['extra-buildid', 'engine-build-mismatch', /exactly one line/],
        ['wrong-api', 'engine-api-incompatible', /major 2/], ['bad-caps', 'engine-api-incompatible', /not one JSON object/], ['extra-output', 'engine-api-incompatible', /more than one line/],
        ['crash-exit', 'engine-not-runnable', /crashed/], ['crash-signal', 'engine-not-runnable', /--capabilities crashed/], ['hang', 'engine-not-runnable', /did not answer in time/]];
      for (const [mode] of cases) {
        const id = 'win-' + mode, folder = path.join(w.solvers, id); fs.mkdirSync(folder, { recursive: true });
        fs.copyFileSync(WIN_FAKE, path.join(folder, 'mwcli.exe')); fs.writeFileSync(path.join(folder, 'fake-mode.txt'), mode + '\n');
        const r = await MF.makeManifest(folder, { engineId: id, engineVersion: '5.36', program: 'mwcli.exe', platform: 'windows-x64', build: FAKE_BUILD, apiVersion: '1.0.0', resultCompatibleWith: [B535], run: false });
        assert.equal(r.ok, true, JSON.stringify(r)); fs.writeFileSync(path.join(folder, EM.MANIFEST_FILE), r.text); items.push({ manifest: path.join(folder, EM.MANIFEST_FILE), status: 'supported' });
      }
      await trust(trustFile(w), items);
      const m = manager(w, { childEnv: { M65_FAKE_PIDFILE: pidFile }, buildIdTimeoutMs: 3000 }), l = await m.list();
      const byId = Object.fromEntries(l.engines.map((e) => [e.engineId, e]));
      assert.equal(byId['win-ok'].usable, true, JSON.stringify(byId['win-ok'])); assert.equal(byId['win-ok'].capabilitiesSource, '--capabilities');
      for (const [mode, code, re] of cases.slice(1)) { assert.equal(byId['win-' + mode].code, code, mode + ': ' + byId['win-' + mode].reason); assert.match(byId['win-' + mode].reason, re, mode); }
      for (const p of fs.readFileSync(pidFile, 'utf8').split(/\r?\n/).filter(Boolean).map(Number)) assert.equal(alive(p), false, 'process ' + p + ' is gone');
    } finally { w.done(); }
  });
});

test('M6.5 timeout: a hanging engine and its child are killed by the bridge runner; no process is left', { skip: NO_SH }, async () => {
  const w = world();
  try {
    const pidFile = path.join(w.base, 'pids'), env = { EIGHTMAX_M65_MWCLI: path.join(FAKES, 'hang.sh') };
    const m = manager(w, { env, childEnv: { M65_FAKE_PIDFILE: pidFile }, buildIdTimeoutMs: 1200 });
    const t0 = Date.now(), d = await m.devOverride();
    assert.equal(d.ok, false); assert.equal(d.code, 'engine-not-runnable'); assert.equal(d.run.killedFor, 'timeout'); assert.equal(d.label, 'dev-override');
    assert.ok(Date.now() - t0 < 10000, 'stopped by the timeout');
    const pids = fs.readFileSync(pidFile, 'utf8').split('\n').filter(Boolean).map(Number);
    assert.equal(pids.length, 2);
    assert.deepEqual(d.run.leftoverPids, [], 'the bridge saw every killed process terminate before it answered');   // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md)
    for (const p of pids) assert.equal(alive(p), false, 'pid ' + p + ' has terminated when the manager answers (the bridge awaits the kill)');   // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md)
    assert.deepEqual(MB.descendantsOf(process.pid).filter((p) => { try { return /hang\.sh|sleep/.test(fs.readFileSync('/proc/' + p + '/cmdline', 'utf8')); } catch (e) { return false; } }), []);
  } finally { w.done(); }
});

test('M6.5 trust store tamper and manifest tamper: untrusted; a broken trust store trusts nothing; an invalid user trust store is ignored', { skip: NO_SH }, async () => {
  const w = world();
  try {
    const mf = await addEngine(w.solvers, 'eightmax-5.36', 'fake-536.sh'), tf = trustFile(w);
    const good = await trust(tf, [{ manifest: mf, status: 'supported' }]);
    const m = manager(w);
    assert.equal((await m.verify('eightmax-5.36')).ok, true);
    // an entry changed (another program SHA-256)
    const t1 = JSON.parse(JSON.stringify(good)); t1.engines[0].programSha256 = 'f'.repeat(64); fs.writeFileSync(tf, JSON.stringify(t1));
    let v = await m.verify('eightmax-5.36'); assert.equal(v.code, 'engine-untrusted'); assert.match(v.reason, /programSha256/);
    // the platform or build of the entry changed
    const t2 = JSON.parse(JSON.stringify(good)); t2.engines[0].build = '0000000000000000'; fs.writeFileSync(tf, JSON.stringify(t2));
    v = await m.verify('eightmax-5.36'); assert.equal(v.code, 'engine-untrusted'); assert.match(v.reason, /build/);
    // garbage and a wrong format: nothing is trusted
    fs.writeFileSync(tf, '{"format":"eightmax-trusted-engines","version":1,"engines":[');
    v = await m.verify('eightmax-5.36'); assert.equal(v.code, 'engine-untrusted'); assert.match(v.reason, /trust store is missing or invalid/);
    fs.writeFileSync(tf, JSON.stringify({ format: 'something-else', version: 1, engines: good.engines }));
    v = await m.verify('eightmax-5.36'); assert.equal(v.code, 'engine-untrusted');
    fs.rmSync(tf); v = await m.verify('eightmax-5.36'); assert.equal(v.code, 'engine-untrusted');
    // an invalid shipped store trusts nothing, also not an entry of a valid user trust store
    fs.writeFileSync(path.join(w.data, EM.USER_TRUST_FILE), JSON.stringify(good)); fs.writeFileSync(tf, 'not json');
    v = await m.verify('eightmax-5.36'); assert.equal(v.code, 'engine-untrusted'); assert.match(v.reason, /nothing is trusted, also no user trust entry/);
    fs.rmSync(tf); v = await m.verify('eightmax-5.36'); assert.equal(v.code, 'engine-untrusted', 'a missing shipped store: the user entry is not used either');
    fs.rmSync(path.join(w.data, EM.USER_TRUST_FILE));
    // the trust store restored; then the manifest changed by one field: its SHA-256 is no longer trusted
    fs.writeFileSync(tf, JSON.stringify(good)); assert.equal((await m.verify('eightmax-5.36')).ok, true);
    const mj = JSON.parse(fs.readFileSync(mf, 'utf8')); mj.resultCompatibleWith = []; fs.writeFileSync(mf, JSON.stringify(mj, null, 1) + '\n');
    v = await m.verify('eightmax-5.36'); assert.equal(v.code, 'engine-untrusted'); assert.match(v.reason, /not in the trust store/);
    // a manifest whose files escape the folder is not a valid manifest (even when its SHA-256 were trusted)
    mj.files.push({ path: '../outside.txt', sha256: 'a'.repeat(64), bytes: 1 }); fs.writeFileSync(mf, JSON.stringify(mj));
    v = await m.verify('eightmax-5.36'); assert.equal(v.code, 'engine-untrusted'); assert.match(v.reason, /not a valid engine manifest/);
    // an invalid user trust store is ignored with a problem (the shipped one still counts)
    const mf2 = await addEngine(w.solvers, 'eightmax-5.37', 'fake-536.sh', { version: '5.36' });
    await trust(tf, [{ manifest: mf2, status: 'supported' }]);
    fs.writeFileSync(path.join(w.data, EM.USER_TRUST_FILE), 'not json');
    const l = await m.list(); assert.ok(l.trust.problems.some((p) => /user trust store .* ignored/.test(p)));
    assert.equal(l.engines.find((e) => e.engineId === 'eightmax-5.37').usable, true);
  } finally { w.done(); }
});

test('M6.5 file tamper: program bytes, sizes, a missing file; the program is never started; folder name must match the engine id', { skip: NO_SH }, async () => {
  const w = world();
  try {
    const mf = await addEngine(w.solvers, 'eightmax-5.36', 'fake-536.sh');
    await trust(trustFile(w), [{ manifest: mf, status: 'supported' }]);
    const m = manager(w), prog = path.join(w.solvers, 'eightmax-5.36', 'mwcli'), orig = fs.readFileSync(prog);
    assert.equal((await m.verify('eightmax-5.36')).ok, true);
    // same size, one byte changed (a program that would print a marker if started)
    const marker = path.join(w.base, 'started');
    const evil = Buffer.from(orig.toString('utf8').replace('case "$1" in', 'touch ' + marker + '; case "$1" in').slice(0, orig.length));
    fs.writeFileSync(prog, evil.length === orig.length ? evil : Buffer.concat([evil, Buffer.alloc(orig.length - evil.length, 0x20)]).subarray(0, orig.length));
    let v = await m.verify('eightmax-5.36'); assert.equal(v.code, 'engine-file-mismatch'); assert.match(v.reason, /mwcli: \d+ bytes, SHA-256/);
    assert.equal(fs.existsSync(marker), false, 'a changed program is never started');
    fs.writeFileSync(prog, Buffer.concat([orig, Buffer.from('\n')])); v = await m.verify('eightmax-5.36'); assert.equal(v.code, 'engine-file-mismatch');
    fs.writeFileSync(prog, orig); fs.chmodSync(prog, 0o755); assert.equal((await m.verify('eightmax-5.36')).ok, true, 'restored: usable again');
    fs.rmSync(path.join(w.solvers, 'eightmax-5.36', 'data', 'notes.txt')); v = await m.verify('eightmax-5.36'); assert.equal(v.code, 'engine-file-mismatch'); assert.match(v.reason, /missing/);
    // the engine object notices a change after its verification (time of check vs time of use)
    fs.writeFileSync(path.join(w.solvers, 'eightmax-5.36', 'data', 'notes.txt'), 'fake engine data file eightmax-5.36\n');
    const ok = await m.verify('eightmax-5.36', { refresh: true }); assert.equal(ok.ok, true);
    assert.equal(ok.engine.unchanged(), true);
    fs.appendFileSync(prog, ' '); assert.equal(ok.engine.unchanged(), false);
    const rc = await ok.engine.recheck(); assert.equal(rc.ok, false); assert.equal(rc.code, 'engine-file-mismatch');
    // a folder whose name is not the manifest's engine id
    fs.renameSync(path.join(w.solvers, 'eightmax-5.36'), path.join(w.solvers, 'renamed'));
    v = await m.verify('renamed'); assert.equal(v.code, 'engine-untrusted'); assert.match(v.reason, /not the folder name/);
  } finally { w.done(); }
});

test('M6.5 selection: default newest supported, select / previous / rollback, history, no silent substitution, selection outside the package', { skip: NO_SH }, async () => {
  const w = world();
  try {
    const a = await addEngine(w.solvers, 'eightmax-5.36', 'fake-536.sh'), b = await addEngine(w.solvers, 'eightmax-5.37', 'fake-536.sh', { version: '5.36' });
    const r = await addEngine(w.solvers, 'eightmax-5.1-rb', 'fake-536.sh', { version: '5.36' }), lg = await addEngine(w.solvers, 'eightmax-6.0-legacy', 'fake-536.sh', { version: '5.36' });
    // b: same version 5.36, so the default is decided by the version and then the id (eightmax-5.36 < eightmax-5.37); make b newer by its version
    const bj = JSON.parse(fs.readFileSync(b, 'utf8')); bj.engineVersion = '5.37'; fs.writeFileSync(b, JSON.stringify(bj, null, 1) + '\n');
    await trust(trustFile(w), [{ manifest: a, status: 'supported' }, { manifest: r, status: 'rollback' }, { manifest: lg, status: 'legacy' }]);
    const pkgBefore = walk(w.root);
    const m = manager(w);
    let v = await m.verify('eightmax-5.37'); assert.equal(v.code, 'engine-untrusted', 'b is not trusted yet');
    // fake --capabilities says version 5.36: b with engineVersion 5.37 must be rejected once trusted (capabilities disagree)
    await trust(trustFile(w), [{ manifest: a, status: 'supported' }, { manifest: b, status: 'supported' }, { manifest: r, status: 'rollback' }, { manifest: lg, status: 'legacy' }]);
    v = await m.verify('eightmax-5.37'); assert.equal(v.code, 'engine-api-incompatible'); assert.match(v.reason, /version 5.36 != manifest 5.37/);
    bj.engineVersion = '5.36'; fs.writeFileSync(b, JSON.stringify(bj, null, 1) + '\n');
    await trust(trustFile(w), [{ manifest: a, status: 'supported' }, { manifest: b, status: 'supported' }, { manifest: r, status: 'rollback' }, { manifest: lg, status: 'legacy' }]);
    let c = await m.current(); assert.equal(c.ok, true); assert.equal(c.how, 'default'); assert.equal(c.engine.engineId, 'eightmax-5.36', 'same version: the first id');
    assert.equal(m.previous(), null);
    assert.equal((await m.rollback()).code, 'engine-no-previous');
    // select b: previous = the default in effect before (a)
    let s = await m.select('eightmax-5.37'); assert.equal(s.ok, true, JSON.stringify(s)); assert.deepEqual([s.selected, s.previous], ['eightmax-5.37', 'eightmax-5.36']);
    c = await m.current(); assert.equal(c.how, 'selected'); assert.equal(c.engine.engineId, 'eightmax-5.37');
    s = await m.select('eightmax-5.1-rb'); assert.deepEqual([s.selected, s.previous], ['eightmax-5.1-rb', 'eightmax-5.37']);
    // rollback = select previous; rolling back again returns
    s = await m.rollback(); assert.deepEqual([s.ok, s.action, s.selected, s.previous], [true, 'rollback', 'eightmax-5.37', 'eightmax-5.1-rb']);
    s = await m.rollback(); assert.deepEqual([s.selected, s.previous], ['eightmax-5.1-rb', 'eightmax-5.37']);
    const sel = JSON.parse(fs.readFileSync(path.join(w.data, 'engine-selection.json'), 'utf8'));
    assert.equal(sel.format, 'eightmax-engine-selection'); assert.deepEqual(sel.history.map((h) => h.action), ['select', 'select', 'rollback', 'rollback']);
    assert.equal(sel.history[0].from, 'eightmax-5.36 (default)'); assert.ok(sel.history.every((h) => h.build === FAKE_BUILD && typeof h.at === 'string'));
    // refusals
    assert.equal((await m.select('no-such-engine')).code, 'engine-unknown'); assert.equal((await m.select('dev-override')).code, 'engine-not-selectable'); assert.equal((await m.select('../x')).code, 'engine-not-selectable');
    // the selected engine breaks: reported, NOT replaced by another engine
    fs.appendFileSync(path.join(w.solvers, 'eightmax-5.1-rb', 'mwcli'), '#');
    c = await m.current(); assert.equal(c.ok, false); assert.equal(c.code, 'engine-selected-rejected'); assert.equal(c.rejection.code, 'engine-file-mismatch'); assert.equal(c.engine, undefined);
    // rollback to the previous (usable) engine works; previous then is null because the broken one did not pass verification
    s = await m.rollback(); assert.equal(s.ok, true); assert.equal(s.selected, 'eightmax-5.37'); assert.equal(s.previous, null);
    // a rollback engine is never a default; a legacy one only when no supported engine is usable
    fs.rmSync(path.join(w.data, 'engine-selection.json'));
    for (const id of ['eightmax-5.36', 'eightmax-5.37']) fs.appendFileSync(path.join(w.solvers, id, 'mwcli'), '#');
    c = await m.current(); assert.equal(c.ok, true); assert.equal(c.engine.engineId, 'eightmax-6.0-legacy'); assert.equal(c.engine.status, 'legacy');
    fs.appendFileSync(path.join(w.solvers, 'eightmax-6.0-legacy', 'mwcli'), '#');
    c = await m.current(); assert.equal(c.code, 'engine-none-usable', 'the rollback engine is not chosen by default');
    // nothing of this was written into the application folder
    const after = walk(w.root).filter((f) => !/mwcli:/.test(f) && !/ENGINE-MANIFEST|TRUSTED-ENGINES/.test(f));
    assert.deepEqual(after, pkgBefore.filter((f) => !/mwcli:/.test(f) && !/ENGINE-MANIFEST|TRUSTED-ENGINES/.test(f)));
    // an invalid selection file is treated as empty (and reported)
    fs.writeFileSync(path.join(w.data, 'engine-selection.json'), '{broken'); const l = await m.list(); assert.match(l.selectionProblem, /not valid/);
    // a data dir inside the application folder is refused for every change
    const bad = EM.createManager({ root: w.root, dataDir: path.join(w.root, 'data'), env: {} });
    assert.equal((await bad.select('eightmax-5.36')).code, 'engine-data-dir-refused'); assert.equal((await bad.rollback()).code, 'engine-data-dir-refused');
    assert.equal(fs.existsSync(path.join(w.root, 'data')), false);
  } finally { w.done(); }
});

test('M6.5 install: verified before copying, atomic, trust entry in the user trust store, replace, rollback on every failure', { skip: NO_SH }, async () => {
  const w = world();
  try {
    const shipped = await trust(trustFile(w), [{ manifest: await addEngine(w.solvers, 'eightmax-5.35-fake', 'fake-536.sh'), status: 'legacy' }]);
    const shippedSha = shaFile(trustFile(w));
    // the release folder (outside the package) and its TRUSTED-ENGINES-ADDITION.json
    const rel = path.join(w.base, 'release'); fs.mkdirSync(rel);
    const mf = await addEngine(rel, 'eightmax-5.36', 'fake-536.sh'), addition = path.join(rel, 'TRUSTED-ENGINES-ADDITION.json');
    await trust(addition, [{ manifest: mf, status: 'supported' }]);
    fs.writeFileSync(path.join(rel, 'eightmax-5.36', 'EXTRA-NOT-LISTED.txt'), 'not in the manifest');
    const m = manager(w), src = path.join(rel, 'eightmax-5.36');
    // refusals before anything is copied
    assert.equal((await m.install(src, path.join(rel, 'missing.json'))).code, 'engine-trust-file-invalid');
    assert.equal((await m.install(src, 'relative.json')).code, 'engine-trust-file-invalid');
    const inside = path.join(src, 'data', 'trust.json'); fs.copyFileSync(addition, inside);
    assert.equal((await m.install(src, inside)).code, 'engine-trust-file-invalid', 'a trust file inside the engine folder is refused (an engine never vouches for itself)'); fs.rmSync(inside);
    const other = path.join(w.base, 'other-trust.json'); fs.writeFileSync(other, JSON.stringify(shipped));
    assert.equal((await m.install(src, other)).code, 'engine-untrusted', 'a trust file without this manifest');
    fs.appendFileSync(path.join(src, 'data', 'notes.txt'), 'x');
    assert.equal((await m.install(src, addition)).code, 'engine-file-mismatch');
    fs.writeFileSync(path.join(src, 'data', 'notes.txt'), 'fake engine data file eightmax-5.36\n');
    assert.deepEqual(fs.readdirSync(w.solvers).sort(), ['TRUSTED-ENGINES.json', 'eightmax-5.35-fake'], 'nothing copied by a refused install');
    // a source whose program does not prove its build: refused before copying
    const rel2 = path.join(w.base, 'release2'); fs.mkdirSync(rel2);
    const mfw = await addEngine(rel2, 'eightmax-5.36', 'wrong-build.sh'), add2 = path.join(rel2, 'add.json'); await trust(add2, [{ manifest: mfw, status: 'supported' }]);
    assert.equal((await m.install(path.join(rel2, 'eightmax-5.36'), add2)).code, 'engine-build-mismatch');
    assert.equal(fs.existsSync(path.join(w.solvers, 'eightmax-5.36')), false);
    // failure after the copy (the trust entry was written): everything rolled back
    let f = await m.install(src, addition, { testHook: (stage) => { if (stage === 'trusted') throw new Error('simulated failure after the trust entry'); } });
    assert.equal(f.ok, false); assert.equal(f.code, 'engine-install-failed'); assert.ok(f.rolledBack.some((x) => /user trust store restored/.test(x)));
    assert.equal(fs.existsSync(path.join(w.solvers, 'eightmax-5.36')), false); assert.equal(fs.existsSync(path.join(w.data, EM.USER_TRUST_FILE)), false);
    assert.deepEqual(fs.readdirSync(w.solvers).filter((x) => x.startsWith('.')), [], 'no temporary folder left');
    // a corrupted copy: refused and rolled back
    f = await m.install(src, addition, { testHook: (stage, x) => { if (stage === 'copied') fs.appendFileSync(path.join(x.tmp, 'mwcli'), '#'); } });
    assert.equal(f.code, 'engine-install-failed'); assert.match(f.message, /copy does not match/); assert.equal(fs.existsSync(path.join(w.solvers, 'eightmax-5.36')), false);
    // success
    const ok = await m.install(src, addition);
    assert.equal(ok.ok, true, JSON.stringify(ok)); assert.equal(ok.target, 'package'); assert.equal(ok.folder, path.join(w.solvers, 'eightmax-5.36')); assert.equal(ok.replaced, false);
    assert.deepEqual(fs.readdirSync(ok.folder).sort(), ['ENGINE-MANIFEST.json', 'data', 'mwcli'], 'only the listed files and the manifest are copied');
    assert.equal(shaFile(trustFile(w)), shippedSha, 'the shipped trust store is never changed');
    const ut = JSON.parse(fs.readFileSync(path.join(w.data, EM.USER_TRUST_FILE), 'utf8')); assert.deepEqual(ut.engines.map((e) => [e.engineId, e.status, e.addedFrom]), [['eightmax-5.36', 'supported', 'TRUSTED-ENGINES-ADDITION.json']]);
    const v = await m.verify('eightmax-5.36'); assert.equal(v.ok, true); assert.match(v.engine.checks.trust, /user/);
    assert.equal((await m.current()).engine.engineId, 'eightmax-5.36', 'the new supported engine is the default; selecting needs no rebuild');
    assert.equal((await m.install(src, addition)).code, 'engine-already-installed');
    const rp = await m.install(src, addition, { replace: true }); assert.equal(rp.ok, true, JSON.stringify(rp)); assert.equal(rp.replaced, true);
    assert.deepEqual(fs.readdirSync(w.solvers).filter((x) => x.startsWith('.')), []);
    // replace failing: the previous folder comes back
    const beforeFiles = walk(path.join(w.solvers, 'eightmax-5.36'));
    f = await m.install(src, addition, { replace: true, testHook: (stage) => { if (stage === 'trusted') throw new Error('boom'); } });
    assert.equal(f.ok, false); assert.ok(f.rolledBack.includes('restored the previous folder')); assert.deepEqual(walk(path.join(w.solvers, 'eightmax-5.36')), beforeFiles);
    assert.equal((await m.verify('eightmax-5.36', { refresh: true })).ok, true, 'the restored engine is usable');
    const hist = m.selection().history; assert.ok(hist.filter((h) => h.action === 'install').length >= 2);
    // read-only package (decided by packageWritable): the user engines dir in the data dir
    const w2 = world();
    try {
      await trust(trustFile(w2), [{ manifest: await addEngine(w2.solvers, 'eightmax-5.35-fake', 'fake-536.sh'), status: 'legacy' }]);
      const m2 = manager(w2, { packageWritable: false });
      const u = await m2.install(src, addition); assert.equal(u.ok, true, JSON.stringify(u)); assert.equal(u.target, 'user'); assert.equal(u.folder, path.join(w2.data, 'engines', 'eightmax-5.36'));
      const v2 = await m2.verify('eightmax-5.36'); assert.equal(v2.ok, true); assert.equal(v2.engine.origin, 'user');
      assert.equal((await m2.install(src, addition, { to: 'package' })).code, 'engine-install-failed', 'the package folder is not writable');
      // the same id in the package now as well: the user copy is a duplicate
      fs.cpSync(path.join(w2.data, 'engines', 'eightmax-5.36'), path.join(w2.solvers, 'eightmax-5.36'), { recursive: true });
      const l = await m2.list(); const d = l.engines.filter((e) => e.engineId === 'eightmax-5.36');
      assert.deepEqual(d.map((e) => [e.origin, e.usable, e.code || null]), [['package', true, null], ['user', false, 'engine-duplicate']]);
    } finally { w2.done(); }
  } finally { w.done(); }
});

test('M6.5 development override: labelled dev-override everywhere, still checked (build id, capabilities, optional SHA-256 pin), never on Windows', { skip: NO_SH }, async () => {
  const w = world();
  try {
    const fake = path.join(FAKES, 'fake-536.sh'), fsha = shaFile(fake);
    let m = manager(w, { env: { EIGHTMAX_M65_MWCLI: fake } });
    let c = await m.current(); assert.equal(c.ok, true); assert.equal(c.how, 'dev-override');
    const e = c.engine;
    assert.deepEqual([e.engineId, e.label, e.devOverride, e.trusted, e.identityVerified, e.status, e.build, e.capabilitiesSource], ['dev-override', 'dev-override', true, false, false, 'dev-override', FAKE_BUILD, '--capabilities']);
    assert.match(e.identityBasis, /NOT pinned/); assert.equal(e.has('ranges'), true);
    const l = await m.list(); assert.deepEqual(l.devOverride, { set: true, usable: true, label: 'dev-override' }); assert.equal(l.current.label, 'dev-override');
    assert.equal(l.engines.find((x) => x.engineId === 'dev-override').label, 'dev-override');
    // pinned by EIGHTMAX_M65_MWCLI_SHA256: identity verified; another value: refused
    m = manager(w, { env: { EIGHTMAX_M65_MWCLI: fake, EIGHTMAX_M65_MWCLI_SHA256: fsha } }); c = await m.current(); assert.equal(c.engine.identityVerified, true); assert.match(c.engine.identityBasis, /equals EIGHTMAX_M65_MWCLI_SHA256/);
    m = manager(w, { env: { EIGHTMAX_M65_MWCLI: fake, EIGHTMAX_M65_MWCLI_SHA256: '0'.repeat(64) } }); c = await m.current(); assert.equal(c.ok, false); assert.equal(c.code, 'engine-file-mismatch'); assert.equal(c.how, 'dev-override');
    // still checked: capabilities and the build line
    for (const [s, code] of [['bad-caps.sh', 'engine-api-incompatible'], ['wrong-api.sh', 'engine-api-incompatible'], ['extra-buildid.sh', 'engine-build-mismatch'], ['crash-exit.sh', 'engine-not-runnable']]) {
      m = manager(w, { env: { EIGHTMAX_M65_MWCLI: path.join(FAKES, s) } }); c = await m.current(); assert.equal(c.ok, false, s); assert.equal(c.code, code, s); assert.equal(c.label, 'dev-override');
    }
    m = manager(w, { env: { EIGHTMAX_M65_MWCLI: 'relative/mwcli' } }); assert.equal((await m.current()).code, 'engine-not-runnable');
    // Windows: the override is ignored (only trusted engines)
    m = manager(w, { env: { EIGHTMAX_M65_MWCLI: fake, LOCALAPPDATA: w.data }, platform: 'win32' }); c = await m.current(); assert.notEqual(c.how, 'dev-override');
    // the analyzer and its results carry the label
    m = manager(w, { env: { EIGHTMAX_M65_MWCLI: fake } });
    const an = A.createAnalyzer65({ root: ROOT, engineManager: m, cache: false, workBase: path.join(w.base, 'wb') });
    const id = await an.identity(); assert.equal(id.ok, true); assert.equal(id.summary.label, 'dev-override'); assert.equal(id.summary.kind, 'dev-override'); assert.equal(id.summary.version, '5.36');
    assert.equal(id.summary.program, 'tests/fixtures/m65/fake-engines/fake-536.sh'); assert.equal(an.config.engineMode, true);
    an.close();
    // an engine without a verified identity trains nothing: refused before the training (this fake would answer it with usage), nothing cached
    const an3 = A.createAnalyzer65({ root: ROOT, engineManager: m, workBase: path.join(w.base, 'wb3') });
    const rr = await an3.analyze(firstRecord(), 7, { source: 'native', limits: { deals: 20000, threads: 1, memMiB: 256, timeoutMs: 60000 } });
    assert.equal(rr.source.kind, 'none'); assert.deepEqual(rr.errors.map((x) => x.code), ['identity-not-verified']); assert.match(rr.errors[0].message, /nothing is trained/);
    assert.equal(rr.solver.identityVerified, false); assert.deepEqual(an3.cache.list(), []); an3.close();
    // the CLI shows the dev-override label once (its status and its way of selection are dev-override already)
    const saved = process.env.EIGHTMAX_M65_MWCLI, savedSha = process.env.EIGHTMAX_M65_MWCLI_SHA256; process.env.EIGHTMAX_M65_MWCLI = fake; delete process.env.EIGHTMAX_M65_MWCLI_SHA256; // a CI pin of the real engine is not the fake's
    try {
      const o = []; const res = await CLI.run(['list', '--root', w.root, '--data-dir', w.data], (x) => o.push(x)); const txt = o.join('');
      assert.equal(res.code, 0); const ln = txt.split('\n').find((x) => /^USABLE +dev-override /.test(x));
      assert.ok(ln, txt); assert.equal((ln.match(/\[dev-override\]/g) || []).length, 1, ln); assert.match(txt, /^In effect: dev-override \(dev-override\)$/m);
    } finally { if (saved === undefined) delete process.env.EIGHTMAX_M65_MWCLI; else process.env.EIGHTMAX_M65_MWCLI = saved; if (savedSha !== undefined) process.env.EIGHTMAX_M65_MWCLI_SHA256 = savedSha; }
  } finally { w.done(); }
});

test('M6.5 analyzer and service wiring: 6.4 entry points unchanged; engine mode re-checks the program; service engine API', { skip: NO_SH }, async () => {
  const w = world();
  try {
    const mf = await addEngine(w.solvers, 'eightmax-5.36', 'fake-536.sh'), mf2 = await addEngine(w.solvers, 'eightmax-5.36b', 'fake-536.sh');
    await trust(trustFile(w), [{ manifest: mf, status: 'supported' }, { manifest: mf2, status: 'rollback' }]);
    const m = manager(w), wb = path.join(w.base, 'wb');
    // 6.4 path: no engine option -> no engine mode, the 6.4 identity (no Linux program named here: solver-not-available)
    const a64 = A.createAnalyzer({ root: ROOT, workBase: wb, cache: false, env: {}, platform: 'linux' }); assert.equal(a64.config.engineMode, false);
    const i64 = await a64.identity(); assert.equal(i64.ok, false); assert.equal(i64.code, 'solver-not-available'); a64.close();
    // engine given directly
    const e = (await m.verify('eightmax-5.36')).engine;
    const an = A.createAnalyzer({ root: ROOT, workBase: wb, cache: false, engine: e });
    let id = await an.identity(); assert.equal(id.ok, true); assert.deepEqual([id.summary.engineId, id.summary.label, id.summary.version, id.summary.build, id.summary.identityVerified], ['eightmax-5.36', 'trusted', '5.36', FAKE_BUILD, true]);
    assert.equal(id.summary.program, '<outside the application folder>/mwcli');
    // the program changes after the verification: the next identity check re-verifies and refuses
    fs.appendFileSync(e.program, '#'); id = await an.identity(); assert.equal(id.ok, false); assert.equal(id.code, 'engine-file-mismatch'); an.close();
    fs.writeFileSync(e.program, fs.readFileSync(path.join(FAKES, 'fake-536.sh'))); fs.chmodSync(e.program, 0o755);
    // a listed data file or the trust store changes after the verification: the next identity check verifies again and refuses
    const e2 = (await m.verify('eightmax-5.36', { refresh: true })).engine, an2 = A.createAnalyzer({ root: ROOT, workBase: wb, cache: false, engine: e2 });
    assert.equal((await an2.identity()).ok, true);
    const notes = path.join(w.solvers, 'eightmax-5.36', 'data', 'notes.txt'), notesText = fs.readFileSync(notes, 'utf8');
    fs.appendFileSync(notes, 'x'); id = await an2.identity(); assert.equal(id.ok, false); assert.equal(id.code, 'engine-file-mismatch');
    fs.writeFileSync(notes, notesText); id = await an2.identity(); assert.equal(id.ok, true, 'restored: verified again');
    const tsaved = fs.readFileSync(trustFile(w)); await trust(trustFile(w), [{ manifest: mf2, status: 'rollback' }]);
    id = await an2.identity(); assert.equal(id.ok, false); assert.equal(id.code, 'engine-untrusted', 'the trust entry was removed'); an2.close();
    fs.writeFileSync(trustFile(w), tsaved);
    // through the manager: the selection decides; a change of the selection is picked up
    const am = A.createAnalyzer65({ root: ROOT, workBase: wb, cache: false, engineManager: m });
    id = await am.identity(); assert.equal(id.summary.engineId, 'eightmax-5.36');
    assert.equal((await m.select('eightmax-5.36b')).ok, true); id = await am.identity(); assert.equal(id.summary.engineId, 'eightmax-5.36b'); assert.equal(id.summary.status, 'rollback');
    am.close();
    // service: engines API only with a manager
    const S = require('../analysis/service.cjs');
    const s = S.createService65({ port: 0, root: ROOT, engineManager: m, analyzerConfig: { workBase: wb, cache: false } }), st = await s.start();
    try {
      assert.equal(st.ok, true);
      const call = async (p, method, body) => { const r = await fetch(st.url + 'api/analysis/' + p, { method: method || 'GET', headers: Object.assign({ 'X-EightMax-Analysis': st.token }, body ? { 'Content-Type': 'application/json' } : {}), body: body ? JSON.stringify(body) : undefined }); return { status: r.status, json: await r.json() }; };
      let r = await call('engines'); assert.equal(r.status, 200); assert.deepEqual(r.json.usable.sort(), ['eightmax-5.36', 'eightmax-5.36b']); assert.equal(r.json.current.engineId, 'eightmax-5.36b');
      r = await call('engines/select', 'POST', { engineId: 'eightmax-5.36' }); assert.equal(r.status, 200); assert.deepEqual([r.json.selected, r.json.previous], ['eightmax-5.36', 'eightmax-5.36b']); assert.equal(r.json.identity.solver.engineId, 'eightmax-5.36');
      r = await call('engines/rollback', 'POST', {}); assert.equal(r.status, 200); assert.equal(r.json.selected, 'eightmax-5.36b');
      r = await call('engines/select', 'POST', { engineId: 'nope' }); assert.equal(r.status, 409); assert.equal(r.json.code, 'engine-unknown');
      r = await call('engines/select', 'POST', {}); assert.equal(r.status, 400);
      r = await call('status'); assert.deepEqual(r.json.engines, { configured: true, api: 'api/analysis/engines' });
      const nf = await fetch(st.url + 'api/analysis/engines'); assert.equal(nf.status, 403, 'the token is required');
    } finally { await s.stop(); }
    const s64 = S.createService({ port: 0, root: ROOT, analyzerConfig: { workBase: wb, cache: false, env: {}, platform: 'linux' } }), st64 = await s64.start();
    try {
      const r = await fetch(st64.url + 'api/analysis/engines', { headers: { 'X-EightMax-Analysis': st64.token } }); assert.equal(r.status, 404); assert.equal((await r.json()).code, 'engines-not-configured');
      const sj = await (await fetch(st64.url + 'api/analysis/status', { headers: { 'X-EightMax-Analysis': st64.token } })).json(); assert.equal('engines' in sj, false, 'the 6.4 status is unchanged');
    } finally { await s64.stop(); }
  } finally { w.done(); }
});

test('M6.5 tools: manifest tool on a fixture folder (runs the program when it can), trust tool, engine manager CLI exit codes', { skip: NO_SH }, async () => {
  const w = world(), saved = process.env.EIGHTMAX_M65_MWCLI;
  delete process.env.EIGHTMAX_M65_MWCLI;
  try {
    const folder = path.join(w.solvers, 'eightmax-5.36'); fs.mkdirSync(path.join(folder, 'web'), { recursive: true });
    fs.copyFileSync(path.join(FAKES, 'fake-536.sh'), path.join(folder, 'mwcli')); fs.chmodSync(path.join(folder, 'mwcli'), 0o755);
    fs.writeFileSync(path.join(folder, 'web', 'lib_x.js'), '// data\n'); fs.writeFileSync(path.join(folder, 'IDENTITY.json'), '{}\n');
    // runnable here: build from --build-id, apiVersion and resultCompatibleWith from --capabilities
    let r = await MF.makeManifest(folder, { engineId: 'eightmax-5.36', engineVersion: '5.36', program: 'mwcli', platform: HOST, source: { kind: 'fixture' } });
    assert.equal(r.ok, true, JSON.stringify(r)); assert.deepEqual([r.manifest.build, r.manifest.apiVersion, r.manifest.resultCompatibleWith], [FAKE_BUILD, '1.0.0', [B535]]);
    assert.match(r.buildSource, /^program --build-id/); assert.equal(r.apiSource, 'program --capabilities');
    assert.deepEqual(r.manifest.files.map((f) => f.path), ['IDENTITY.json', 'mwcli', 'web/lib_x.js']);
    const r2 = await MF.makeManifest(folder, { engineId: 'eightmax-5.36', engineVersion: '5.36', program: 'mwcli', platform: HOST, source: { kind: 'fixture' } }); assert.equal(r2.text, r.text, 'deterministic');
    assert.equal((await MF.makeManifest(folder, { engineId: 'eightmax-5.36', engineVersion: '5.36', program: 'mwcli', platform: HOST, build: '0123456789abcdef' })).code, 'build-mismatch');
    assert.equal((await MF.makeManifest(folder, { engineId: 'eightmax-5.36', engineVersion: '5.37', program: 'mwcli', platform: HOST })).code, 'capabilities-mismatch');
    assert.equal((await MF.makeManifest(folder, { engineId: 'eightmax-5.36', engineVersion: '5.36', program: 'mwcli', platform: 'windows-x64' })).code, 'build-required', 'not runnable: --build needed');
    // an API engine whose resultCompatibleWith was not read from the program must name it (never [] silently: the manager compares it)
    const noRun = { engineId: 'eightmax-5.36', engineVersion: '5.36', program: 'mwcli', platform: 'windows-x64', build: FAKE_BUILD, apiVersion: '1.0.0' };
    let rq = await MF.makeManifest(folder, noRun); assert.equal(rq.code, 'rcw-required'); assert.match(rq.message, /--result-compatible-with/);
    assert.equal((await MF.makeManifest(folder, { engineId: 'eightmax-5.36', engineVersion: '5.36', program: 'mwcli', platform: HOST, apiVersion: '1.0.0' })).code, 'rcw-required', 'runnable, --api-version given: --capabilities not read');
    rq = await MF.makeManifest(folder, Object.assign({ resultCompatibleWith: [] }, noRun)); assert.equal(rq.ok, true); assert.deepEqual(rq.manifest.resultCompatibleWith, [], 'an explicit empty list');
    rq = await MF.makeManifest(folder, Object.assign({ resultCompatibleWith: [B535] }, noRun)); assert.deepEqual(rq.manifest.resultCompatibleWith, [B535]);
    assert.equal((await MF.makeManifest(path.join(ROOT, 'solvers', 'eightmax-5.35'), { engineId: 'eightmax-5.35', engineVersion: '5.35', program: 'mwcli.exe', platform: 'windows-x64', build: B535, apiVersion: null, run: false })).ok, true, 'a legacy engine (apiVersion null) needs no list');
    assert.equal((await MF.makeManifest(folder, { engineId: 'other-id', engineVersion: '5.36', program: 'mwcli', platform: HOST })).code, 'manifest-invalid', 'engineId = folder name');
    assert.equal((await MF.makeManifest(folder, { engineId: 'eightmax-5.36', engineVersion: '5.36', program: 'nope.exe', platform: HOST })).code, 'bad-program');
    // the CLI of the tool writes the manifest
    const out = []; const ow = process.stdout.write; process.stdout.write = (s) => { out.push(String(s)); return true; };
    let code; try { code = await MF.main([folder, '--engine-id', 'eightmax-5.36', '--version', '5.36', '--program', 'mwcli', '--platform', HOST, '--source-note', 'fixture', '--json']); } finally { process.stdout.write = ow; }
    assert.equal(code, 0); const wrote = JSON.parse(out.join('')); assert.equal(wrote.manifestSha256, shaFile(path.join(folder, EM.MANIFEST_FILE)));
    // trust tool: entries, merge, mismatch refused
    const tf = trustFile(w);
    let t = await TE.makeTrust([{ manifest: path.join(folder, EM.MANIFEST_FILE), status: 'supported' }]); assert.equal(t.ok, true);
    assert.deepEqual(Object.keys(t.value.engines[0]), ['engineId', 'engineVersion', 'build', 'manifestSha256', 'programSha256', 'platform', 'apiVersion', 'status']);
    assert.equal(t.value.engines[0].manifestSha256, wrote.manifestSha256); assert.equal(t.value.engines[0].programSha256, shaFile(path.join(folder, 'mwcli')));
    fs.writeFileSync(tf, t.text);
    const kept = Object.assign({}, t.value.engines[0], { engineId: 'kept', status: 'rollback' });
    const t2 = await TE.makeTrust([{ manifest: path.join(folder, EM.MANIFEST_FILE), status: 'legacy' }], { merge: { engines: [kept, t.value.engines[0]] } });
    assert.equal(t2.ok, true); assert.deepEqual(t2.value.engines.map((e) => e.engineId + ':' + e.status), ['kept:rollback', 'eightmax-5.36:legacy'], 'merge keeps other ids, replaces the same id');
    assert.equal(t2.value.note, undefined, 'no note given and none merged: no note');
    const t3 = await TE.makeTrust([{ manifest: path.join(folder, EM.MANIFEST_FILE), status: 'legacy' }], { merge: { note: 'old note', engines: [kept] } });
    assert.equal(t3.ok, true); assert.equal(t3.value.note, 'old note', 'merge keeps the note of the merged store when no note is given');
    const t4 = await TE.makeTrust([{ manifest: path.join(folder, EM.MANIFEST_FILE), status: 'legacy' }], { merge: { note: 'old note', engines: [kept] }, note: 'new note' });
    assert.equal(t4.ok, true); assert.equal(t4.value.note, 'new note', 'an explicit note replaces the merged one');
    assert.equal((await TE.makeTrust([{ manifest: path.join(folder, EM.MANIFEST_FILE), status: 'best' }])).code, 'usage');
    fs.appendFileSync(path.join(folder, 'web', 'lib_x.js'), '//');
    assert.equal((await TE.makeTrust([{ manifest: path.join(folder, EM.MANIFEST_FILE), status: 'supported' }])).code, 'file-mismatch');
    fs.writeFileSync(path.join(folder, 'web', 'lib_x.js'), '// data\n');
    // CLI (in process): --json documents and exit codes
    const cli = async (...args) => { const o = []; const res = await CLI.run(args.concat(['--root', w.root, '--data-dir', w.data, '--json']), (s) => o.push(s)); return { code: res.code, doc: JSON.parse(o.join('')) }; };
    let x = await cli('list'); assert.equal(x.code, 0); assert.equal(x.doc.current.engineId, 'eightmax-5.36');
    x = await cli('verify'); assert.equal(x.code, 0); assert.equal(x.doc.engines[0].usable, true);
    x = await cli('verify', 'eightmax-5.36'); assert.equal(x.code, 0); assert.equal(x.doc.usable, true);
    x = await cli('capabilities'); assert.equal(x.code, 0); assert.equal(x.doc.capabilities.apiVersion, '1.0.0');
    x = await cli('select', 'eightmax-5.36'); assert.equal(x.code, 0); assert.equal(x.doc.selected, 'eightmax-5.36');
    x = await cli('rollback'); assert.equal(x.code, 1); assert.equal(x.doc.code, 'engine-no-previous');
    x = await cli('select', 'nope'); assert.equal(x.code, 1);
    x = await cli('hardware'); assert.equal(x.code, 1, 'the fake refuses --hardware');
    fs.appendFileSync(path.join(folder, 'mwcli'), '#');
    x = await cli('verify', 'eightmax-5.36'); assert.equal(x.code, 1); assert.equal(x.doc.code, 'engine-file-mismatch');
    x = await cli('list'); assert.equal(x.code, 3, 'no usable engine');
    // the solver analysis tool with --engine-manager (0.37.0 M6.5, opt-in): the engine of the manager (here the pinned development override)
    {
      const cp = require('node:child_process'), tool = path.join(ROOT, 'tools', 'solver-analysis-0370m64.cjs'), fake = path.join(FAKES, 'fake-536.sh');
      const env = Object.assign({}, process.env, { EIGHTMAX_M65_MWCLI: fake, EIGHTMAX_M65_MWCLI_SHA256: shaFile(fake) });
      const runTool = (...a) => cp.spawnSync(process.execPath, [tool, ...a], { encoding: 'utf8', timeout: 60000, env });
      let t = runTool('identity', '--engine-manager', '--data-dir', w.data, '--json'); assert.equal(t.status, 0, t.stdout + t.stderr);
      const j = JSON.parse(t.stdout); assert.deepEqual([j.ok, j.solver.engineId, j.solver.label, j.solver.version, j.solver.identityVerified], [true, 'dev-override', 'dev-override', '5.36', true]);
      t = runTool('identity', '--engine-manager', '--solver-folder', w.base); assert.equal(t.status, 2); assert.match(t.stderr, /exclude each other/);
      t = runTool('identity', '--data-dir', w.data); assert.equal(t.status, 2); assert.match(t.stderr, /--data-dir needs --engine-manager/);
      t = runTool('identity', '--engine-manager', '--data-dir', 'relative'); assert.equal(t.status, 2);
    }
    assert.equal((await CLI.run(['bogus'], () => {})).code, 2); assert.equal((await CLI.run(['select'], () => {})).code, 2); assert.equal((await CLI.run(['install', 'x'], () => {})).code, 2);
  } finally { if (saved !== undefined) process.env.EIGHTMAX_M65_MWCLI = saved; w.done(); }
});

// ------------------------------------------------------------------------------------------------ real EightMax 5.35 (Linux build)
// The first-integration decision at 20,000 deals (threads 2, 2048 MiB): the same numbers as the 6.4 analyzer test measured with this
// program (tests/analyzer-0370m64.test.cjs AT20K), now with the engine obtained through the manager.
const AT20K = { stateSha256: '7aae9b2937628123dc08142c2915fee6215bdf4b4a59d9ab83fc67421535f48a', nodeOutputSha256: 'a4e5df6019d4db1d68381d0e648becf967dbb415dc77a11968ea35f1c1f18270',
  evBits: ['bff1999999999992', '3ff90567156271e3', '40018017393edce4', '4009314382c1d366'] };
const REC25 = () => fs.readFileSync(path.join(ROOT, 'examples', 'solver-analysis', 'hands', 'first-integration-bb-vs-co-open-2.5.jsonl'), 'utf8').split('\n').filter(Boolean)[0];

test('M6.5 integration: a real training through the manager (5.35 Linux mwcli as a trusted linux-x64 engine and as the dev override)', { skip: NO_REAL }, async () => {
  const w = world();
  try {
    const folder = path.join(w.solvers, 'eightmax-5.35-linux'); fs.mkdirSync(folder); fs.copyFileSync(MW, path.join(folder, 'mwcli')); fs.chmodSync(path.join(folder, 'mwcli'), 0o755);
    const mr = await MF.makeManifest(folder, { engineId: 'eightmax-5.35-linux', engineVersion: '5.35', program: 'mwcli', platform: HOST, resultCompatibleWith: [], source: { kind: 'test: Linux reproducible build of 5.35' } });
    assert.equal(mr.ok, true, JSON.stringify(mr)); assert.equal(mr.manifest.build, B535); assert.equal(mr.manifest.apiVersion, null); assert.match(mr.apiSource, /known legacy build/);
    fs.writeFileSync(path.join(folder, EM.MANIFEST_FILE), mr.text);
    await trust(trustFile(w), [{ manifest: path.join(folder, EM.MANIFEST_FILE), status: 'legacy' }]);
    const m = manager(w), v = await m.verify('eightmax-5.35-linux');
    assert.equal(v.ok, true, JSON.stringify(v)); const e = v.engine;
    assert.equal(e.capabilitiesSource, 'built-in legacy profile'); assert.equal(e.has('ranges'), false); assert.equal(e.has('node'), true); assert.equal(e.buildIdLine, 'EightMaxBuild=' + B535);
    // a tiny training through the engine's bridge: AKQ river 100,000 deals (the 6.4 bridge fixture state)
    const spec = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'm64', 'akq-baseline.spec.json'), 'utf8'));
    const b0 = e.bridge({ workBase: path.join(w.base, 'wb0') }), tr = await b0.train(spec, { deals: 100000, threads: 1, memMiB: 64, timeoutMs: 120000, keep: true });
    assert.equal(tr.ok, true, tr.message); assert.equal(tr.stateSha256, '21a82c95d1f1d5b9abe467bc0e534f0e641d6ab27959c7d6d382d1758768411c');
    // per-seat reach without --ranges (5.35): one --node call per seat, assembled into the eightmax-ranges document (design 2.3)
    const rg = await e.ranges(spec, tr.statePath, { path: [1], board: [] }, { workBase: path.join(w.base, 'wb0'), memMiB: 64 });
    assert.equal(rg.ok, true, JSON.stringify(rg)); assert.deepEqual([rg.method, rg.calls, rg.output.seats.map((x) => x.seat)], ['--node', 2, [0, 1]]);
    assert.deepEqual(MB.checkSchema('ranges', rg.output), []);
    for (const seat of [0, 1]) {
      const nd = await b0.node(spec, tr.statePath, { path: [1], board: [], rangeSeat: seat, offset: 0, limit: 1326 }, { memMiB: 64 }); assert.equal(nd.ok, true, nd.message);
      const x = rg.output.seats[seat], items = nd.output.hands.items;
      assert.deepEqual(rg.output.node, nd.output.node); assert.equal(x.total, nd.output.hands.total);
      assert.deepEqual(x.reach.map(MB.bitsOf), items.map((it) => MB.bitsOf(it.reach)), 'seat ' + seat + ': reach bit for bit = --node');
      assert.deepEqual(x.usesUniform, items.filter((it) => it.reachUsesUniform).map((it) => it.i)); assert.equal(x.blockedCount, items.filter((it) => it.blocked).length);
    }
    assert.equal(rg.output.seats[1].reach[0], 1, 'the second seat has not acted on the path: its reach is its combo weight');
    assert.ok(rg.output.seats[0].reach.every((r) => r >= 0 && r <= 1) && rg.output.seats[0].reach.some((r) => r < 1), 'the first seat bet: its reach is its bet probability');
    assert.equal((await e.ranges(spec, tr.statePath, { path: [1] }, { method: 'ranges' })).code, 'engine-feature-missing', '5.35 has no --ranges');
    b0.cleanup(tr.jobDir);
    // the analyzer through the manager: the 6.4 numbers, the 5.35 engine named
    const wb = path.join(w.base, 'wb'), an = A.createAnalyzer65({ root: ROOT, engineManager: m, workBase: wb, cacheMaxEntries: 2 });
    try {
      const req = { source: 'native', limits: { deals: 20000, threads: 2, memMiB: 2048, timeoutMs: 600000 } };
      const r = await an.analyze(REC25(), 7, req);
      assert.equal(R.validate(r).ok, true, JSON.stringify(R.validate(r).problems)); assert.equal(r.source.kind, 'native-calculation', JSON.stringify(r.errors));
      assert.equal(r.reproducibility.stateSha256, AT20K.stateSha256); assert.equal(r.reproducibility.nodeOutputSha256, AT20K.nodeOutputSha256); assert.deepEqual(r.reproducibility.evBits, AT20K.evBits);
      assert.deepEqual([r.solver.engineId, r.solver.label, r.solver.version, r.solver.build, r.solver.identityVerified], ['eightmax-5.35-linux', 'trusted', '5.35', B535, true]);
      assert.match(r.source.label, /^EightMax 5\.35 native calculation \(engine eightmax-5\.35-linux, mwcli build 2e68f567199245a4\)/);
      assert.equal(r.source.detail.engine, 'EightMax 5.35 multiway (mwcli spec protocol 4)');
      assert.equal(r.reproducibility.engine.capabilitiesSource, 'built-in legacy profile');
      // cached per engine build: a second analysis is a cache hit
      const c = await an.analyze(REC25(), 7, req); assert.equal(c.source.detail.cacheHit, true); assert.equal(c.reproducibility.stateSha256, AT20K.stateSha256);
      assert.ok(an.cache.list().every((x) => /-b2e68f567199245a4$/.test(x.key)), 'engine-mode cache keys carry the build');
      assert.deepEqual([c.reproducibility.stateTrainedByEngine.engineId, c.reproducibility.stateTrainedByEngine.identityVerified], ['eightmax-5.35-linux', true]);
      // a cached state is reused only when its record names a verified trainer of that build: without the record, or with an
      // unverified trainer, the state is trained again (and the new record replaces it)
      const metaOf = () => path.join(an.cache.dir, an.cache.list()[0].key + '.json');
      for (const change of [(mj) => { delete mj.trainedBy; }, (mj) => { mj.trainedBy.identityVerified = false; }, (mj) => { mj.trainedBy.build = '0000000000000000'; }]) {
        const mj = JSON.parse(fs.readFileSync(metaOf(), 'utf8')); change(mj); fs.writeFileSync(metaOf(), JSON.stringify(mj));
        const again = await an.analyze(REC25(), 7, req); assert.equal(again.source.kind, 'native-calculation'); assert.equal(again.source.detail.cacheHit, false); assert.equal(again.reproducibility.stateSha256, AT20K.stateSha256);
        assert.equal(JSON.parse(fs.readFileSync(metaOf(), 'utf8')).trainedBy.identityVerified, true);
      }
    } finally { an.close(); }
    // the same through the development override: same numbers, labelled dev-override, identity pinned (the 5.35 Linux SHA-256)
    const md = manager(w, { env: { EIGHTMAX_M65_MWCLI: MW } }), ad = A.createAnalyzer65({ root: ROOT, engineManager: md, workBase: path.join(w.base, 'wb2'), cache: false });
    try {
      const r = await ad.analyze(REC25(), 7, { source: 'native', limits: { deals: 20000, threads: 2, memMiB: 2048, timeoutMs: 600000 } });
      assert.equal(r.source.kind, 'native-calculation', JSON.stringify(r.errors)); assert.equal(r.reproducibility.stateSha256, AT20K.stateSha256); assert.deepEqual(r.reproducibility.evBits, AT20K.evBits);
      assert.deepEqual([r.solver.label, r.solver.devOverride, r.solver.kind, r.solver.identityVerified], ['dev-override', true, 'dev-override', true]);
      assert.match(r.source.label, /\(dev-override, engine dev-override, mwcli build/); assert.equal(r.reproducibility.engine.label, 'dev-override');
    } finally { ad.close(); }
    // an UNPINNED program that forwards to the real 5.35 (claims its build): refused before training, nothing enters the cache (design 2.4:
    // a state is trusted only from an engine with a verified identity)
    const wrap = path.join(w.base, 'wrapper.sh'); fs.writeFileSync(wrap, '#!/bin/sh\nexec "' + MW + '" "$@"\n'); fs.chmodSync(wrap, 0o755);
    const mu = manager(w, { env: { EIGHTMAX_M65_MWCLI: wrap } }), au = A.createAnalyzer65({ root: ROOT, engineManager: mu, workBase: path.join(w.base, 'wb') });
    try {
      const r = await au.analyze(REC25(), 7, { source: 'native', limits: { deals: 20000, threads: 2, memMiB: 2048, timeoutMs: 600000 } });
      assert.deepEqual(r.errors.map((x) => x.code), ['identity-not-verified']); assert.equal(r.solver.identityVerified, false); assert.equal(r.solver.build, B535);
    } finally { au.close(); }
  } finally { w.done(); }
});

// ------------------------------------------------------------------------------------------------ EightMax 5.36 (Linux build, optional)
// EIGHTMAX_M65_MWCLI = a Linux 5.36 mwcli (design 0.4). As a trusted linux-x64 engine through the manager: --capabilities, --hardware,
// --ranges equal to the --node fallback bit for bit, and the analysis numbers of 5.35 (result compatibility, design 2.1 / 2.4).
const MW65 = process.env.EIGHTMAX_M65_MWCLI ? path.resolve(process.env.EIGHTMAX_M65_MWCLI) : null;
const NO_536 = MW65 && fs.existsSync(MW65) && process.platform === 'linux' ? false : 'EIGHTMAX_M65_MWCLI is not set to a Linux 5.36 mwcli';
test('M6.5 integration 5.36: a trusted 5.36 engine (--capabilities); --ranges = the --node fallback bit for bit; the 5.35 numbers', { skip: NO_536 }, async () => {
  const w = world();
  try {
    const folder = path.join(w.solvers, 'eightmax-5.36-linux'); fs.mkdirSync(folder); fs.copyFileSync(MW65, path.join(folder, 'mwcli')); fs.chmodSync(path.join(folder, 'mwcli'), 0o755);
    const mr = await MF.makeManifest(folder, { engineId: 'eightmax-5.36-linux', engineVersion: '5.36', program: 'mwcli', platform: HOST, source: { kind: 'test: Linux build of 5.36' } });
    assert.equal(mr.ok, true, JSON.stringify(mr)); assert.equal(mr.manifest.apiVersion.split('.')[0], '1'); assert.equal(mr.apiSource, 'program --capabilities');
    assert.ok(mr.manifest.resultCompatibleWith.includes(B535), 'resultCompatibleWith from --capabilities names 5.35');
    fs.writeFileSync(path.join(folder, EM.MANIFEST_FILE), mr.text);
    await trust(trustFile(w), [{ manifest: path.join(folder, EM.MANIFEST_FILE), status: 'supported' }]);
    const m = manager(w), v = await m.verify('eightmax-5.36-linux'); assert.equal(v.ok, true, JSON.stringify(v)); const e = v.engine;
    assert.deepEqual([e.capabilitiesSource, e.has('ranges'), e.has('hardware'), e.has('reservedTables'), e.canReuse(B535)], ['--capabilities', true, true, true, true]);
    const h = await m.hardware('eightmax-5.36-linux'); assert.equal(h.ok, true, JSON.stringify(h)); assert.ok(h.hardware.logicalProcessors >= 1);
    const spec = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'm64', 'akq-baseline.spec.json'), 'utf8')), wb0 = path.join(w.base, 'wb0');
    const b0 = e.bridge({ workBase: wb0 }), tr = await b0.train(spec, { deals: 100000, threads: 1, memMiB: 64, timeoutMs: 120000, keep: true });
    assert.equal(tr.ok, true, tr.message); assert.equal(tr.stateSha256, '21a82c95d1f1d5b9abe467bc0e534f0e641d6ab27959c7d6d382d1758768411c', 'the 5.35 state bytes');
    for (const p of [[], [1], [0]]) {
      const a = await e.ranges(spec, tr.statePath, { path: p, board: [] }, { workBase: wb0, memMiB: 64 }), b = await e.ranges(spec, tr.statePath, { path: p, board: [] }, { workBase: wb0, memMiB: 64, method: 'node' });
      assert.equal(a.ok, true, JSON.stringify(a)); assert.equal(b.ok, true, JSON.stringify(b)); assert.deepEqual([a.method, b.method], ['--ranges', '--node']);
      assert.deepEqual(a.output.node, b.output.node, 'path ' + p + ': the same node object');
      const bits = (o) => o.seats.map((x) => [x.seat, x.total, MB.bitsOf(x.mass), MB.bitsOf(x.uniformMass), x.blockedCount, x.reach.map(MB.bitsOf), x.usesUniform]);
      assert.deepEqual(bits(a.output), bits(b.output), 'path ' + p + ': --ranges = N --node calls, bit for bit');
    }
    b0.cleanup(tr.jobDir);
    const an = A.createAnalyzer65({ root: ROOT, engineManager: m, workBase: path.join(w.base, 'wb'), cache: false });
    try {
      const r = await an.analyze(firstRecord(), 7, { source: 'native', limits: { deals: 20000, threads: 2, memMiB: 2048, timeoutMs: 600000 } });
      assert.equal(r.source.kind, 'native-calculation', JSON.stringify(r.errors)); assert.equal(r.reproducibility.stateSha256, AT20K.stateSha256); assert.deepEqual(r.reproducibility.evBits, AT20K.evBits);
      assert.equal(r.source.detail.engine, 'EightMax 5.36 multiway (mwcli spec protocol 4)'); assert.deepEqual([r.solver.engineId, r.solver.version, r.solver.label, r.solver.identityVerified], ['eightmax-5.36-linux', '5.36', 'trusted', true]);
    } finally { an.close(); }
  } finally { w.done(); }
});
