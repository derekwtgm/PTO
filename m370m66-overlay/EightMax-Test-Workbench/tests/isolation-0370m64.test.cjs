'use strict';
// EightMax Test Workbench 0.37.0 Milestone 6.4: isolation of the offline solver analysis.
//  - No Milestone 6.3 file (gameplay, capture, recognition, input, the simulator, the desktop host, the earlier tools) refers to any
//    Milestone 6.4 analysis module: the analysis can only be reached from the Solver Analysis section, its own tools and its own tests.
//  - The new browser modules are pure: they start no process, open no connection, read and write no file (the Solver Analysis section
//    alone may fetch, and only same-origin relative api/analysis/ URLs of the local analysis service, and only when that service serves it).
//  - Only analysis/mwcli-bridge.cjs starts the solver program; the standalone check (tools/standalone-run-0370m64.cjs) starts it directly
//    on purpose, because it must not use any Workbench module. No Milestone 6.4 file talks to the desktop host or the input path.
//  - The bundled EightMax 5.35 program is exactly the pinned one; no other new program is shipped; native decision execution stays off.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const ROOT = path.join(__dirname, '..'), rd = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8'), sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, f))).digest('hex');
const code = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"\\])\/\/.*$/gm, '$1');
// a process started through a shell: child_process.exec / execSync (RegExp.prototype.exec is fine), or spawn with shell: true
const SHELL = /\b(?:cp|child_process|childProcess|proc)\.exec(?:Sync)?\s*\(|\{[^}]*\bexec(?:Sync)?\b[^}]*\}\s*=\s*require\(\s*['"](?:node:)?child_process|shell\s*:\s*true/;
const M63_SUMS = 'evidence/0.37.0-m64/milestone-6.3-SHA256SUMS.txt', MW535 = '621f81b13ddfd69b30ad144f3a6f83dabadb167b578ef6352e1704f6cf43a841';
const m63 = () => new Map(rd(M63_SUMS).split('\n').filter(Boolean).map((l) => [l.slice(66), l.slice(0, 64)]));
function treeFiles() {
  const out = [];
  const walk = (d) => { for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) { const p = d ? d + '/' + e.name : e.name; if (e.isDirectory()) { if (!/^(\.git|node_modules|test-results)$/.test(e.name)) walk(p); } else out.push(p); } };
  walk(''); return out;
}
// 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md): a file Milestone 6.5 moved byte for byte to keep every ZIP entry at most 120
// characters (evidence/RELOCATED-PATHS-0370m65.json; the original listed in the Milestone 6.3 manifest with the same SHA-256 and gone) is that
// same 6.3 file, not a new one (tests/fixtures/m65/relocated-0370m65.cjs accepts nothing else)
const newFiles = () => { const old = m63(), moved = require('./fixtures/m65/relocated-0370m65.cjs').accepted(ROOT, old).ok; return treeFiles().filter((f) => !old.has(f) && !moved.has(f)); };   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
// the Milestone 6.4 modules (browser: src/*.js; Node only: analysis/*.cjs), found on disk so that a module added later is covered too
const newBrowser = () => newFiles().filter((f) => /^src\/[^/]+\.js$/.test(f));
const newNode = () => newFiles().filter((f) => /^analysis\/[^/]+\.cjs$/.test(f));
// (the Node-only modules are named with their folder or with their extension: 'service' and 'analyzer' alone are ordinary words; the
// folder itself is a mark too, so path.join(root, 'analysis', 'service') and Path.Combine(root, "analysis", ...) are found)
const names = () => [...newBrowser().map((f) => path.basename(f, '.js')), ...newNode().map((f) => 'analysis/' + path.basename(f, '.cjs')), ...newNode().map((f) => path.basename(f))];
const FOLDER = /(['"`])analysis\1|(?:^|[^A-Za-z0-9_.-])analysis[\\/]/m;
// the UMD global names the new browser modules publish (root.X = ...): a Milestone 6.3 file that names one would be using it
const globals = () => newBrowser().flatMap((f) => [...code(rd(f)).matchAll(/root\.(Workbench[A-Za-z0-9]+|EightMax[A-Za-z0-9]+)\s*=/g)].map((m) => m[1]));
// the Milestone 6.3 files Milestone 6.4 may change in order to show the Solver Analysis section (tests/release-0370m64.test.cjs proves
// that nothing else of Milestone 6.3 changed)
const UI_WIRING = ['dashboard.html', 'tools/build.py', 'START.html'];

test('the Milestone 6.4 modules exist; no Milestone 6.3 file (gameplay, capture, input, simulator, desktop host, earlier tools) refers to them', () => {
  const b = newBrowser(), n = newNode();
  for (const f of ['src/recorded-hand.js', 'src/hand-replay.js', 'src/solver-translate-535.js', 'src/decision-validator.js', 'src/solver-analysis-result.js', 'src/solver-analysis-ui.js']) assert.ok(b.includes(f), f);
  for (const f of ['analysis/solver-identity.cjs', 'analysis/mwcli-bridge.cjs', 'analysis/chart-source.cjs', 'analysis/analyzer.cjs', 'analysis/service.cjs']) assert.ok(n.includes(f), f);
  const marks = [...new Set([...names(), ...globals()])]; assert.ok(marks.length >= 11);
  const re = new RegExp('(^|[^A-Za-z0-9_-])(' + marks.map((m) => m.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&')).join('|') + ')(\\.c?js)?([^A-Za-z0-9_-]|$)');
  const users = [];
  for (const f of m63().keys()) {
    if (UI_WIRING.includes(f) || !/\.(js|cjs|cs|ps1|cmd|py|html)$/.test(f) || !fs.existsSync(path.join(ROOT, f))) continue;
    if (f.startsWith('evidence/') || f.startsWith('tests/')) continue;   // records and earlier tests are not code paths of the application
    const c = code(rd(f)), m = c.match(re), mf = m ? null : c.match(FOLDER); if (m) users.push(f + ' -> ' + m[2]); else if (mf) users.push(f + ' -> the analysis folder (' + mf[0].trim() + ')');
  }
  assert.deepEqual(users, [], 'no Milestone 6.3 module, tool, script or page refers to a Milestone 6.4 analysis module');
  // the wiring: the dashboard only loads the browser modules and adds one section; the build only adds them to the module tuple
  const dash = rd('dashboard.html'); for (const f of b) assert.ok(dash.includes('<script src="' + f + '"></script>'), 'dashboard.html loads ' + f);
  assert.ok(dash.includes('id="sa-nav"') && dash.includes('id="sa-panel"'), 'one nav button and one panel');
  for (const f of n) assert.ok(!dash.includes(path.basename(f)) && !rd('START.html').includes("require('./" + path.basename(f)), 'the page never loads the Node-only ' + f);
});

test('the new browser modules start nothing, read and write no file and connect nowhere (the Solver Analysis section: same-origin api/analysis/ only)', () => {
  const FORBIDDEN = ['child_process', 'spawn(', 'execFile', 'execSync', "require('fs')", 'require("fs")', "require('node:fs')", 'writeFile', 'appendFile', 'mkdirSync', 'unlink', 'rmSync',
    "require('net')", "require('http", "require('https", "require('node:", 'XMLHttpRequest', 'WebSocket', 'EventSource', 'sendBeacon', 'eval(', 'new Function', 'localhost', '127.0.0.1', '48713', '/api/input', '/api/native', '/api/simulator', '/api/desktop', '/api/capture'];
  for (const f of newBrowser()) {
    const c = code(rd(f));
    for (const w of FORBIDDEN) assert.ok(!c.includes(w), f + ' must not contain ' + w);
    for (const m of c.matchAll(/require\(\s*['"]([^'"]+)['"]\s*\)/g)) assert.match(m[1], /^\.\/[a-z0-9-]+\.js$/, f + ' requires only Workbench browser modules (' + m[1] + ')');
    if (f === 'src/solver-analysis-ui.js') {
      assert.ok(c.includes('EIGHTMAX_ANALYSIS_SERVICE'), 'the section talks to the service only when the service serves the page');
      const urls = [...c.matchAll(/fetch\(\s*([^,)]+)/g)].map((m) => m[1].trim()); assert.ok(urls.length >= 1, 'the section uses the service');
      for (const u of urls) assert.doesNotMatch(u, /^['"`](https?:|\/\/|\/)/, 'a relative same-origin URL: ' + u);
      for (const lit of c.match(/['"`][^'"`\n]*api\/[^'"`\n]*['"`]/g) || []) assert.match(lit, /^['"`]api\/analysis\//, 'only api/analysis/ (' + lit + ')');
      assert.ok(!/innerHTML\s*=/.test(c.replace(/innerHTML\s*=\s*''/g, '')), 'text from hands and results is shown with textContent only');
    } else assert.ok(!c.includes('fetch('), f + ' must not fetch');
  }
});

test('only analysis/mwcli-bridge.cjs starts the solver; Node-only analysis modules use no shell and never touch the desktop host or the input path', () => {
  const spawners = [];
  for (const f of [...newNode(), ...newFiles().filter((x) => /^tools\/.*\.(cjs|js)$/.test(x))]) {
    const c = code(rd(f)); if (/child_process/.test(c)) spawners.push(f);
    for (const w of ['48713', '/api/input', '/api/native', '/api/simulator', '/api/desktop', '/api/capture']) assert.ok(!c.includes(w), f + ' must not contain ' + w);
    assert.doesNotMatch(c, SHELL, f + ' starts nothing through a shell');
  }
  // tools that start processes: the runner (Node test suites, the Milestone 6.3 runner), the standalone check (the solver directly, on
  // purpose, and python3), the first integration test (the standalone check and the Python reference), and the analysis CLI's service;
  // every other process start goes through the bridge
  const ALLOWED = ['analysis/mwcli-bridge.cjs', 'tools/m64-0370-tests.cjs', 'tools/standalone-run-0370m64.cjs', 'tools/first-integration-0370m64.cjs'];
  const extra = spawners.filter((f) => !ALLOWED.includes(f));
  for (const f of extra) {
    // any other tool may start only Node (process.execPath) or python3 - never the solver program itself
    const c = code(rd(f)); assert.doesNotMatch(c, /spawn(Sync)?\(\s*(prog|program|mwcli|exe|solver)/i, f + ' starts the solver directly');
    for (const l of c.split('\n').filter((x) => /mwcli/i.test(x))) assert.doesNotMatch(l, /\b(spawn|spawnSync|execFile|execFileSync|fork)\(/, f + ': a line naming mwcli starts no process');
  }
  assert.ok(spawners.includes('analysis/mwcli-bridge.cjs'));
  for (const f of newNode().filter((x) => x !== 'analysis/mwcli-bridge.cjs')) assert.ok(!/child_process/.test(code(rd(f))), f + ' starts no process (it uses the bridge)');
  const br = code(rd('analysis/mwcli-bridge.cjs')); assert.doesNotMatch(br, SHELL, 'the bridge starts the program without a shell'); assert.match(br, /shell:\s*false/);
  // the analysis service listens on the loopback address only, on its own port, never the desktop host port
  const sv = code(rd('analysis/service.cjs')); assert.ok(sv.includes('127.0.0.1') && sv.includes('48764') && !sv.includes('48713') && !/['"]0\.0\.0\.0['"]/.test(sv) && !/['"]::['"]/.test(sv), 'the service binds 127.0.0.1:48764');
});

test('the bundled EightMax 5.35 program is exactly the pinned one; no other new program or script type ships; native decision execution stays off', () => {
  assert.equal(sha('solvers/eightmax-5.35/mwcli.exe'), MW535);
  const exe = newFiles().filter((f) => /\.(exe|dll|sys|com|scr|msi|node|wasm|jar|pyc|bat|vbs|ps1|psm1|sh|lnk|url|reg|hta)$/i.test(f));
  // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md): the engine manager's tests use fake engines,
  // POSIX shell scripts in tests/fixtures/m65/fake-engines/ and the pinned Windows fake win/fake-engine.exe (tests only, never a solver),
  // and an engine added as data files (design 2.3) ships its program in solvers/<id>/; such a program is accepted only with the path and
  // SHA-256 pinned IN THE TESTS (tests/fixtures/m65/pinned-engines-0370m65.cjs), never because the trust store names it; nothing else is accepted
  const PIN65 = require('./fixtures/m65/pinned-engines-0370m65.cjs'), pinned = PIN65.programs();   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
  const exe65 = exe.filter((f) => !(/^tests\/fixtures\/m65\/fake-engines\/[a-z0-9-]+\.sh$/.test(f) && /^#!\/bin\/sh\n/.test(rd(f)))
    && !(f === PIN65.WIN_FAKE.path && sha(f) === PIN65.WIN_FAKE.sha256) && !(f !== 'solvers/eightmax-5.35/mwcli.exe' && pinned.has(f) && sha(f) === pinned.get(f)));   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
  assert.deepEqual(exe65, ['solvers/eightmax-5.35/mwcli.exe'], 'the only new program is the bundled EightMax 5.35 solver');   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
  // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md): RUN-ENDURANCE-0370M66.cmd is the Milestone 6.6 PC launcher of the endurance run (package E, design 8.2; checked by tests/endurance-0370m66.test.cjs)
  // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md): RUN-0370-MILESTONE6.6-TESTS.cmd is the Milestone 6.6 PC test launcher (package R-W2; checked by tests/release-0370m66.test.cjs and tests/isolation-0370m65.test.cjs)
  const cmd = newFiles().filter((f) => /\.cmd$/i.test(f) && f !== 'ENGINES.cmd' && f !== 'RUN-0370-MILESTONE6.5-TESTS.cmd' && f !== 'RUN-ENDURANCE-0370M66.cmd' && f !== 'RUN-0370-MILESTONE6.6-TESTS.cmd').sort(); assert.deepEqual(cmd, ['RUN-0370-MILESTONE6.4-TESTS.cmd', 'RUN-SOLVER-ANALYSIS.cmd', 'STANDALONE-SOLVER-CHECK.cmd']);   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md): ENGINES.cmd is the Milestone 6.5 engine launcher and RUN-0370-MILESTONE6.5-TESTS.cmd the Milestone 6.5 test launcher (tests/isolation-0370m65.test.cjs checks both)
  // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md): tools/make-release-0370m66.py is the Milestone 6.6 release tool (package R-W2; run by the developer and CI only, never by a launcher)
  const py = newFiles().filter((f) => /\.py$/i.test(f)).sort(); assert.deepEqual(py, ['tools/make-release-0370m64.py', 'tools/make-release-0370m65.py', 'tools/make-release-0370m66.py', 'tools/standalone-spec-0370m64.py', 'tools/standalone-spec-0370m65.py']);   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md): the independent Python reference of the 6.5 postflop root (package T); the 6.5 release tool (package R, run by the developer and CI only, never by a launcher)
  // the solver's own JavaScript (the chart libraries) is data: it is loaded only by analysis/chart-source.cjs in a vm context, after its SHA-256 check
  for (const f of newFiles().filter((x) => /^solvers\/.*\.js$/.test(x))) assert.match(path.basename(f), /^lib_[a-z0-9_]+\.js$/i, f);
  assert.equal(require('../src/engine-adapter.js').NATIVE_DECISION_EXECUTION, false); assert.equal(require('../src/engine-compat.js').NATIVE_DECISION_EXECUTION, false);
  const r = JSON.parse(rd('release-0370-m64.json')); assert.equal(r.nativeDecisionExecution, false); assert.equal(r.solverConnection.simulatorUsesSolver, false);
  // the analysis result format never claims GTO accuracy
  const R = require('../src/solver-analysis-result.js'); const src = code(rd('src/solver-analysis-result.js'));
  assert.ok(/gtoClaim\s*:\s*false/.test(src) && /accuracyVerified\s*:\s*false/.test(src)); assert.ok(R && typeof R.validate === 'function');
});
