'use strict';
// 0.37.0 Milestone 6.6 (package W1, design 5.1): RUN-SOLVER-ANALYSIS.cmd starts the engine-managed analysis by default and keeps a
// 5.35 choice; the window prints the engine in effect (id, version, build, how chosen); tools/solver-analysis-0370m64.cjs identity
// names the ACTIVE engine with --engine-manager (the 6.5 tool printed the pinned 5.35 program whatever engine was active).
// The identity checks use a fake engine (Linux /bin/sh script, tests/fixtures/m65/fake-engines/fake-536.sh) in a temporary data dir,
// trusted through a user trust store there; the package's own solvers/ are read, never changed.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), cp = require('node:child_process');
const EM = require('../analysis/engine-manager.cjs'), SI = require('../analysis/solver-identity.cjs');
const MF = require('../tools/engine-manifest-0370m65.cjs'), TE = require('../tools/trusted-engines-0370m65.cjs');

const ROOT = path.join(__dirname, '..'), TOOL = path.join(ROOT, 'tools', 'solver-analysis-0370m64.cjs'), FAKES = path.join(__dirname, 'fixtures', 'm65', 'fake-engines');
const NO_SH = process.platform === 'win32' ? 'the fake engines are /bin/sh scripts (Linux CI)' : false;
const FAKE_BUILD = '536fa4e000000001';

test('M6.6 RUN-SOLVER-ANALYSIS.cmd: engine manager by default on serve, analyze, identity and verify; a 5.35 choice; the engine printed; ASCII CRLF', () => {
  const t = fs.readFileSync(path.join(ROOT, 'RUN-SOLVER-ANALYSIS.cmd'), 'latin1');
  assert.ok(/^[\x09\x0a\x0d\x20-\x7e]*$/.test(t), 'ASCII'); assert.equal((t.match(/\n/g) || []).length, (t.match(/\r\n/g) || []).length, 'CRLF only');
  const lines = t.split('\r\n'), code = lines.filter((l) => !/^\s*rem\b/i.test(l));
  assert.match(lines[2], /^rem EightMax Test Workbench 0\.37\.0 Milestone 6\.6 - SOLVER ANALYSIS/);
  assert.ok(!/Milestone 6\.4 - SOLVER ANALYSIS|analysed with the bundled EightMax 5\.35/.test(t), 'no 6.4 heading');
  // the default: --engine-manager; the choice 5.35 (first argument) empties it and is shifted away
  assert.ok(code.includes('set "EM_MGR=--engine-manager"'));
  assert.ok(code.includes('if /i "%~1"=="5.35" set "EM_MGR="')); assert.ok(code.includes('if /i "%~1"=="5.35" shift'));
  assert.ok(code.indexOf('if /i "%~1"=="5.35" shift') < code.indexOf('set "EM_VERB=%~1"'), 'the choice is read before the verb');
  const serve = code.find((l) => /^start "EightMax solver analysis service/.test(l)); assert.match(serve, /"%EM_TOOL%" serve --port %EM_PORT% %EM_MGR%$/);
  assert.ok(code.some((l) => /"%EM_TOOL%" analyze .* %EM_MGR% %5 %6 %7 %8 %9$/.test(l)));
  assert.equal(code.filter((l) => l === '"%EM_NODE%" "%EM_TOOL%" identity %EM_MGR%').length, 2, 'identity verb, and before the service starts');
  assert.ok(code.indexOf('"%EM_NODE%" "%EM_TOOL%" identity %EM_MGR%') < code.indexOf(serve), 'the engine is printed before the service starts');
  assert.ok(code.some((l) => /"%EM_TOOL%" verify-result "%~2" %EM_MGR% %3$/.test(l)));
  assert.equal(code.filter((l) => l === 'echo Engine choice: %EM_HOW%').length, 2);
  // 0.37.0 M6.6 fix pass (review n2, m5): analyze and verify print the engine choice too, on stderr (their stdout stays the tool's own);
  // verify with the engine manager names the 5.35 way for a saved 6.4 result
  const at = (label) => code.indexOf(label);
  assert.equal(code.filter((l) => l === 'echo Engine choice: %EM_HOW% 1>&2').length, 2, 'analyze and verify');
  const errEcho = code.reduce((a, l, i) => (l === 'echo Engine choice: %EM_HOW% 1>&2' ? a.concat(i) : a), []);
  assert.ok(errEcho[0] > at(':analyze') && errEcho[0] < at(':firsttest') && errEcho[1] > at(':verify'), 'one in :analyze, one in :verify');
  assert.ok(code.some((l) => /^if defined EM_MGR echo .*RUN-SOLVER-ANALYSIS\.cmd 5\.35 verify FILE\.json --recompute 1>&2$/.test(l)), 'verify names the 5.35 recompute');
  // what 6.4 pinned stays (tests/first-integration-0370m64.test.cjs): verbs, port, wait-ready, browser, the standalone 5.35 check
  for (const v of ['serve', 'analyze', 'first-test', 'standalone', 'identity', 'verify']) assert.ok(code.includes('if /i "%EM_VERB%"=="' + v + '" goto ' + v.replace('-', '')));
  assert.ok(code.includes('call "%EM_APP%\\STANDALONE-SOLVER-CHECK.cmd" %2'));
});

/** A temporary data dir with a trusted fake 5.36 engine (linux-x64) in its engines/ folder and a user trust store naming it. */
async function fakeData(status) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'm66-launch-')), data = path.join(base, 'data'), folder = path.join(data, 'engines', 'fake-5.36');
  fs.mkdirSync(path.join(folder, 'data'), { recursive: true });
  fs.copyFileSync(path.join(FAKES, 'fake-536.sh'), path.join(folder, 'mwcli')); fs.chmodSync(path.join(folder, 'mwcli'), 0o755);
  fs.writeFileSync(path.join(folder, 'data', 'notes.txt'), 'fake engine data file\n');
  const r = await MF.makeManifest(folder, { engineId: 'fake-5.36', engineVersion: '5.36', program: 'mwcli', platform: EM.hostPlatform(), build: FAKE_BUILD, apiVersion: '1.0.0',
    resultCompatibleWith: ['2e68f567199245a4'], run: false, source: { kind: 'test fixture', script: 'fake-536.sh' } });
  assert.equal(r.ok, true, JSON.stringify(r)); fs.writeFileSync(path.join(folder, EM.MANIFEST_FILE), r.text);
  const t = await TE.makeTrust([{ manifest: path.join(folder, EM.MANIFEST_FILE), status: status || 'supported' }]); assert.equal(t.ok, true, JSON.stringify(t));
  fs.writeFileSync(path.join(data, EM.USER_TRUST_FILE || 'TRUSTED-ENGINES.user.json'), t.text);
  return { base, data, done: () => fs.rmSync(base, { recursive: true, force: true }) };
}
function tool(args, data) {
  const env = Object.assign({}, process.env); for (const k of Object.keys(env)) if (/^EIGHTMAX_/.test(k)) delete env[k];
  if (data) env.EIGHTMAX_WB_DATA = data;
  return cp.spawnSync(process.execPath, [TOOL, ...args], { encoding: 'utf8', env, timeout: 60000 });
}

test('M6.6 identity --engine-manager names the active engine (id, version, build, how chosen), default and selected', { skip: NO_SH }, async () => {
  const w = await fakeData();
  try {
    let r = tool(['identity', '--engine-manager', '--data-dir', w.data]);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, new RegExp('^VERIFIED EightMax 5\\.36 build ' + FAKE_BUILD + ' - '));
    assert.match(r.stdout, new RegExp('^Active engine: fake-5\\.36 \\(EightMax 5\\.36, build ' + FAKE_BUILD + ', supported, trusted\\) - chosen: the default engine', 'm'));
    assert.ok(!/5\.35|2e68f567199245a4/.test(r.stdout.split('\n')[0]), 'the first line no longer names the pinned 5.35 program');
    const j = JSON.parse(tool(['identity', '--engine-manager', '--data-dir', w.data, '--json']).stdout);
    assert.deepEqual([j.ok, j.engine.engineId, j.engine.version, j.engine.build, j.engine.how, j.solver.build], [true, 'fake-5.36', '5.36', FAKE_BUILD, 'default', FAKE_BUILD]);
    // selected with the engine manager (what ENGINES.cmd select does)
    const m = EM.createManager({ root: ROOT, dataDir: w.data, env: {} }); const s = await m.select('fake-5.36'); assert.equal(s.ok, true, JSON.stringify(s));
    r = tool(['identity', '--engine-manager', '--data-dir', w.data]);
    assert.equal(r.status, 0, r.stdout + r.stderr); assert.match(r.stdout, /^Active engine: fake-5\.36 \(EightMax 5\.36, build 536fa4e000000001, supported, trusted\) - chosen: selected with ENGINES\.cmd$/m);
  } finally { w.done(); }
});

test('M6.6 identity: without --engine-manager the 6.4 line (the pinned 5.35 program); with it and no usable engine no version is named', { skip: NO_SH }, async () => {
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'm66-launch-'));
  try {
    let r = tool(['identity', '--solver-folder', empty]);
    assert.equal(r.status, 1); assert.match(r.stdout, new RegExp('^NOT AVAILABLE EightMax ' + SI.PINNED.version.replace('.', '\\.') + ' build ' + SI.PINNED.build));
    if (process.platform !== 'win32') {
      // the package engines are windows-x64 programs: on Linux none is usable (no dev override in the environment)
      r = tool(['identity', '--engine-manager', '--data-dir', empty]);
      assert.equal(r.status, 1, r.stdout); assert.match(r.stdout, /^NOT AVAILABLE engine manager: no engine - /); assert.ok(!/EightMax 5\.35 build/.test(r.stdout));
      assert.match(r.stdout, /^Active engine: none usable \(engine-none-usable\)/m);
      const j = JSON.parse(tool(['identity', '--engine-manager', '--data-dir', empty, '--json']).stdout);
      assert.equal(j.ok, false); assert.equal(j.solver, null, 'no engine, no solver block'); assert.equal(j.engine.engineId, null);
    }
  } finally { fs.rmSync(empty, { recursive: true, force: true }); }
});

test('M6.6 serve --engine-manager prints the engine in effect in the service window', { skip: NO_SH }, async () => {
  const w = await fakeData();
  const env = Object.assign({}, process.env); for (const k of Object.keys(env)) if (/^EIGHTMAX_/.test(k)) delete env[k];
  const c = cp.spawn(process.execPath, [TOOL, 'serve', '--port', '0', '--engine-manager', '--data-dir', w.data], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    let out = ''; c.stdout.on('data', (b) => { out += b; });
    const end = Date.now() + 30000; while (!/Active engine: /.test(out) && Date.now() < end && c.exitCode === null) await new Promise((r) => setTimeout(r, 50));
    assert.match(out, /^Active engine: fake-5\.36 \(EightMax 5\.36, build 536fa4e000000001, supported, trusted\) - chosen: the default engine/m, out);
  } finally { c.kill('SIGTERM'); await new Promise((r) => (c.exitCode !== null ? r() : c.on('exit', r))); w.done(); }
});
