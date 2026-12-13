'use strict';
// EightMax Test Workbench 0.37.0 Milestone 4: isolation. The compatibility layer, the engine register, strategy import / validation and
// the solver interface are OFFLINE: nothing in gameplay, capture, recognition, input, the simulator or the desktop host uses them; they
// start no process, open no connection and write no file (the inspector's command-line folder reader only reads); the embedded
// EightMax 5.1 engine and the Milestone 1 adapters are unchanged; the Workbench starts with no engine registered and without EightMax 5.25.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..'), rd = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const NEW = ['src/engine-compat.js', 'src/engine-inspector.js', 'src/engine-registry.js', 'src/strategy-import.js', 'src/strategy-validate.js', 'src/solver-interface.js', 'src/engine-management-ui.js'];
const MARKERS = /engine-compat|engine-inspector|engine-registry|strategy-import\.js|strategy-validate|solver-interface|engine-management-ui|WorkbenchEngineCompat|WorkbenchEngineInspector|WorkbenchEngineRegistry|WorkbenchStrategyImport|WorkbenchStrategyValidate|WorkbenchSolverInterface|engineManagementPanel|EIGHTMAX_ENGINE_PROFILES/;
const code = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"\\])\/\/.*$/gm, '$1');

test('no gameplay, capture, recognition, input, simulator, solver-service or desktop-host module refers to the Milestone 4 modules', () => {
  const allowed = new Set([...NEW, 'src/game-format.js']);   // game-format.js only exports constants that engine-compat reads
  const users = [];
  for (const dir of ['src', 'desktop', 'windows', 'tools']) {
    const walk = (d) => { for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) { const p = d + '/' + e.name; if (e.isDirectory()) { if (!/^(bin|obj|node_modules|wgc-png-check)$/.test(e.name)) walk(p); } else if (/\.(js|cjs|cs|ps1|cmd|py)$/.test(e.name) && !allowed.has(p) && MARKERS.test(code(fs.readFileSync(path.join(ROOT, p), 'utf8')))) users.push(p); } };
    walk(dir);
  }
  const expected = ['tools/build.py', 'tools/engine-tools-0370m4.cjs', 'tools/m4-0370-tests.cjs', 'tools/make-release-0370m4.py', 'tools/make-solver-interface-fixtures-0370m4.cjs'];
  assert.deepEqual(users.filter((u) => !expected.includes(u)), [], 'only the build, the offline tools, the runner and the packager may use the Milestone 4 modules');
  for (const f of ['src/app.js', 'src/capture-manager.js', 'src/screen-capture.js', 'src/vision.js', 'src/execution-adapters.js', 'src/windows-input-driver.js', 'src/simulator-controls.js', 'src/simulator-decision-source.js', 'src/desktop-host.js', 'src/solver-service.js', 'src/engine-adapter.js', 'src/test-executor.js'])
    assert.ok(!MARKERS.test(code(rd(f))), f);
});

test('the Milestone 4 modules start nothing, connect nothing and write nothing', () => {
  for (const f of NEW) {
    const c = code(rd(f));
    for (const w of ['child_process', 'spawn(', 'execFile', 'fetch(', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'sendBeacon', 'writeFile', 'appendFile', 'mkdirSync', 'unlink', 'rmSync', 'renameSync', 'copyFile', "require('net')", "require('http", "require('https", 'eval(', 'new Function', '127.0.0.1', 'localhost', '/api/'])
      assert.ok(!c.includes(w), f + ' must not contain ' + w);
    for (const m of c.matchAll(/require\('([^']+)'\)/g)) assert.ok(/^\.\/(engine-compat|game-format|position-map|strategy-import)\.js$|^(fs|path|crypto)$/.test(m[1]), f + ' requires ' + m[1]);
    if (/require\('fs'\)/.test(c)) { assert.equal(f, 'src/engine-inspector.js'); assert.ok(!/fs\.(write|append|mkdir|rm|unlink|rename|copy|open)/.test(c), 'the folder reader only reads'); }
  }
  const ui = code(rd('src/engine-management-ui.js')); assert.ok(!/innerHTML\s*=/.test(ui), 'file text is shown with textContent only');
});

test('decision execution is off in every layer and cannot be switched on by registration or by a stored register', () => {
  const EC = require('../src/engine-compat.js'), ER = require('../src/engine-registry.js'), SIF = require('../src/solver-interface.js'), EA = require('../src/engine-adapter.js');
  assert.equal(EC.NATIVE_DECISION_EXECUTION, false); assert.equal(EA.NATIVE_DECISION_EXECUTION, false);
  const mem = new Map(), storage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  mem.set('eightmax.workbench.engineRegistry.v1', JSON.stringify({ schema: 'eightmax-engine-registry', schemaVersion: 1, executionEnabled: true, installations: [{ id: 'x', profileId: 'eightmax-5.25', executionEnabled: true, inspection: { verdict: 'verified' } }], selectedForStudy: 'x' }));
  const r = new ER.EngineRegistry(storage); assert.equal(r.executionEnabled, false); assert.ok(r.list().every((i) => i.executionEnabled === false));
  assert.equal(JSON.parse(mem.get('eightmax.workbench.engineRegistry.v1')).executionEnabled, false, 'the stored flag is repaired');
  const caps = SIF.capabilitiesMessage(EC.catalogFrom(fs.readdirSync(path.join(ROOT, 'engine-profiles')).map((f) => JSON.parse(rd('engine-profiles/' + f)))).get('eightmax-5.25'));
  assert.equal(caps.decisionExecution, false);
  for (const f of fs.readdirSync(path.join(ROOT, 'engine-profiles'))) { const p = JSON.parse(rd('engine-profiles/' + f)); assert.ok(['disabled', 'legacy-unchanged'].includes(p.connection), f); }
});

test('the embedded EightMax 5.1 engine and the Milestone 1 adapters are unchanged; EightMax 5.24 / 5.25 programs are not shipped', () => {
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, 'native', 'mwcli.exe'))).digest('hex'), 'b3e675bfe2ae231e7d637de07886af6b511905d5225db96fe12ce2c3ccab2f72');
  const EA = require('../src/engine-adapter.js'); assert.ok(EA.AdapterRegistry || EA.defaultRegistry || EA.EngineAdapter, 'the Milestone 1 adapter module still loads');
  const exes = []; const walk = (d) => { for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) { const p = d + '/' + e.name; if (e.isDirectory()) walk(p); else if (/\.exe$/i.test(e.name)) exes.push(p); } }; walk('.');
  // 0.37.0 Milestone 6.4 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.4.md): Milestone 6.4 ships ONE solver program for the offline solver
  // analysis, solvers/eightmax-5.35/mwcli.exe, pinned by SHA-256 below (tests/isolation-0370m64.test.cjs proves that nothing else starts it but
  // analysis/mwcli-bridge.cjs and that gameplay never refers to it). Every other program is refused exactly as before; 5.24 / 5.25 are still not shipped.
  const allowed = /^\.\/(native\/mwcli\.exe|runtime\/node\/node\.exe|desktop\/bin\/EightMax(Workbench|Input|TestTable|Capture|Wgc)\.exe|solvers\/eightmax-5\.35\/mwcli\.exe)$/;
  if (exes.includes('./solvers/eightmax-5.35/mwcli.exe')) assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, 'solvers', 'eightmax-5.35', 'mwcli.exe'))).digest('hex'), '621f81b13ddfd69b30ad144f3a6f83dabadb167b578ef6352e1704f6cf43a841', 'the bundled EightMax 5.35 program is exactly the pinned one');
  const evidenceHost = /^\.\/evidence\/.*\/EightMaxWorkbench\.exe$/;   // desktop-host copies recorded as earlier CI evidence, not engines
  // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md): the engine manager's Windows test fixture
  // tests/fixtures/m65/fake-engines/win/fake-engine.exe (a FAKE engine, the reproducible build of fake-engine.c) and an engine program in
  // solvers/<id>/ are accepted only with the path and SHA-256 pinned IN THE TESTS (tests/fixtures/m65/pinned-engines-0370m65.cjs), never
  // because a trust store or a manifest (data files the shipped tools write) names them
  const sha65 = (p) => crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, p))).digest('hex'), PIN65 = require('./fixtures/m65/pinned-engines-0370m65.cjs');   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
  const pinned65 = new Map([['./' + PIN65.WIN_FAKE.path, PIN65.WIN_FAKE.sha256]].concat([...PIN65.programs()].map(([f, h]) => ['./' + f, h])));   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
  assert.deepEqual(exes.filter((p) => !allowed.test(p) && !evidenceHost.test(p) && !(pinned65.has(p) && sha65(p.slice(2)) === pinned65.get(p))), [], 'no other engine program is in the package');   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
  const fx = []; const w2 = (d) => { for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) { const p = d + '/' + e.name; if (e.isDirectory()) w2(p); else fx.push(p); } }; w2('examples/engine-fixtures');
  for (const p of fx) { const b = fs.readFileSync(path.join(ROOT, p)); assert.ok(!(b[0] === 0x4d && b[1] === 0x5a), p + ' is a program'); }
});

test('startup without a registered engine and without EightMax 5.25: the catalogue loads, the register is empty, nothing is selected', () => {
  const EC = require('../src/engine-compat.js'), ER = require('../src/engine-registry.js');
  const r = new ER.EngineRegistry(null); assert.deepEqual(r.list(), []); assert.equal(r.selected(), null);
  const html = rd('START.html'); assert.ok(html.includes('window.EIGHTMAX_ENGINE_PROFILES') && html.includes('id="em-panel"'));
  const cat = EC.catalogFrom(fs.readdirSync(path.join(ROOT, 'engine-profiles')).map((f) => JSON.parse(rd('engine-profiles/' + f)))); assert.ok(cat.list().length >= 3);
  assert.ok(!fs.existsSync(path.join(ROOT, 'EightMax')) && !fs.readdirSync(ROOT).some((f) => /^EightMax-Windows-5\.2\d/.test(f)), 'no newer engine is bundled');
});
