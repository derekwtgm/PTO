'use strict';
// EightMax Test Workbench 0.37.0 Milestone 6.5: isolation of the engine architecture (design 0.3, 0.4 and 2.3 - 2.5).
//  - The Milestone 6.4 manifest is frozen in evidence/0.37.0-m65/milestone-6.4-SHA256SUMS.txt (pinned here by its SHA-256): "new" and
//    "changed" below are measured against it, so a file added later by another 6.5 package is covered too.
//  - No gameplay, capture, input, simulator or desktop-host file changes, and none refers to an analysis module, the analysis folder or a
//    Milestone 6.5 name (the engine manager, its tools, its data files, the 6.5 entry points).
//  - Only analysis/mwcli-bridge.cjs starts a process: the engine manager and every other Node analysis module go through the bridge; the
//    Milestone 6.5 tools start nothing; nothing starts a process through a shell.
//  - New browser modules are pure. New programs: only the fake engines in tests/fixtures/m65/fake-engines/ (tests) and a solver program
//    pinned in the tests (tests/fixtures/m65/pinned-engines-0370m65.cjs) and named by a trusted engine manifest in solvers/; the only new
//    launcher is ENGINES.cmd. Native decision execution stays off; no GTO claim.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const ROOT = path.join(__dirname, '..'), rd = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8'), sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, f))).digest('hex');
const code = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"\\])\/\/.*$/gm, '$1');
// a process started through a shell: child_process.exec / execSync (RegExp.prototype.exec is fine), or spawn with shell: true
const SHELL = /\b(?:cp|child_process|childProcess|proc)\.exec(?:Sync)?\s*\(|\{[^}]*\bexec(?:Sync)?\b[^}]*\}\s*=\s*require\(\s*['"](?:node:)?child_process|shell\s*:\s*true/;
const M64_SUMS = 'evidence/0.37.0-m65/milestone-6.4-SHA256SUMS.txt', M64_SUMS_SHA = 'e1de5c745ecab1832fb27adddd955903d96c53dffe854f74dcf7f53e1d3b9ad4';
const m64 = () => new Map(rd(M64_SUMS).split('\n').filter(Boolean).map((l) => [l.slice(66), l.slice(0, 64)]));
function treeFiles() {
  const out = [];
  const walk = (d) => { for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) { const p = d ? d + '/' + e.name : e.name; if (e.isDirectory()) { if (!/^(\.git|node_modules|test-results)$/.test(e.name)) walk(p); } else out.push(p); } };
  walk(''); return out;
}
// 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md): a file moved byte for byte from its Milestone 6.4 path (ZIP entries at most
// 120 characters; evidence/RELOCATED-PATHS-0370m65.json, accepted only by tests/fixtures/m65/relocated-0370m65.cjs) is that 6.4 file, not a new one
const newFiles = () => { const old = m64(), moved = require('./fixtures/m65/relocated-0370m65.cjs').accepted(ROOT, old).ok; return treeFiles().filter((f) => !old.has(f) && !moved.has(f) && f !== 'SHA256SUMS.txt'); };   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
// design 0.3 item 4: the gameplay, capture, input, simulator and desktop-host modules (none may change in Milestone 6.5)
const PROTECTED = /^(src\/(engine\.js|sim-[^/]+\.js|fixture-dealer\.js|hand-ledger\.js|game-state\.js|input-[^/]+\.js|simulator-[^/]+\.js|capture-[^/]+\.js|desktop-host\.js)|desktop\/.+|windows\/.+)$/;
const PIN = require('./fixtures/m65/pinned-engines-0370m65.cjs');   // engine and test programs pinned in the tests, not by the trust store
const FAKE_DIR = 'tests/fixtures/m65/fake-engines/', WIN_FAKE = PIN.WIN_FAKE.path, WIN_FAKE_SHA = PIN.WIN_FAKE.sha256;

test('M6.5 isolation: the frozen Milestone 6.4 manifest; no gameplay, capture, input, simulator or desktop-host file changed', () => {
  assert.equal(sha(M64_SUMS), M64_SUMS_SHA, 'the frozen Milestone 6.4 manifest (SHA256SUMS.txt of the 6.4 release) is unchanged');
  const old = m64(), prot = [...old.keys()].filter((f) => PROTECTED.test(f));
  assert.ok(prot.length >= 60, 'the protected set is found (' + prot.length + ')');
  for (const f of ['src/engine.js', 'src/sim-cash.js', 'src/fixture-dealer.js', 'src/hand-ledger.js', 'src/game-state.js', 'src/input-motion.js', 'src/simulator-controls.js', 'desktop/DesktopHost.cs']) assert.ok(prot.includes(f), f);
  const changed = prot.filter((f) => !fs.existsSync(path.join(ROOT, f)) || sha(f) !== old.get(f));
  assert.deepEqual(changed, [], 'every gameplay / capture / input / simulator / host file is byte-identical to Milestone 6.4');
  assert.deepEqual(newFiles().filter((f) => PROTECTED.test(f)), [], 'no new file in the protected areas');
});

test('M6.5 isolation: no Milestone 6.4 application file outside the analysis refers to the analysis or to a Milestone 6.5 name', () => {
  const marks = ['engine-manager', 'engine-manifest-0370m65', 'trusted-engines-0370m65', 'engine-manager-0370m65', 'ENGINE-MANIFEST', 'TRUSTED-ENGINES', 'engine-selection',
    'createAnalyzer65', 'createService65', 'analyze65', 'EIGHTMAX_M65_MWCLI', 'EIGHTMAX_WB_DATA', 'fake-engines', 'mwcli-bridge', 'solver-identity', 'chart-source',
    'linked-analyzer', 'analyzeLinked', 'analyze536', 'translate536', 'analyze-hand-0370m65', 'standalone-spec-0370m65', 'hu-dcfr', 'mw-mccfr-postflop',
    'quality.cjs', 'convergence-0370m65', 'reference-games-0370m65'];   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md): package Q, stricter
  const re = new RegExp('(^|[^A-Za-z0-9_-])(' + marks.map((m) => m.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&')).join('|') + ')([^A-Za-z0-9_-]|$)');
  const FOLDER = /(['"`])analysis\1|(?:^|[^A-Za-z0-9_.-])analysis[\\/]/m;
  // the Milestone 6.4 analysis surface itself (analysis/, its browser modules and tools, its launchers) may name the analysis
  const ANALYSIS_SURFACE = /^(analysis\/|tools\/([^/]*0370m64[^/]*|m64-0370-tests\.cjs)$|src\/(recorded-hand|hand-replay|solver-translate-535|decision-validator|solver-analysis-result|solver-analysis-ui)\.js$|RUN-SOLVER-ANALYSIS\.cmd$|STANDALONE-SOLVER-CHECK\.cmd$|RUN-0370-MILESTONE6\.4-TESTS\.cmd$)/;
  const users = [];
  for (const f of m64().keys()) {
    if (ANALYSIS_SURFACE.test(f) || !/\.(js|cjs|cs|ps1|cmd|py|html)$/.test(f) || !fs.existsSync(path.join(ROOT, f))) continue;
    if (f.startsWith('evidence/') || f.startsWith('tests/') || f.startsWith('source-') || f === 'START.html' || f === 'dashboard.html') continue;   // records, earlier tests, the built page
    const c = code(rd(f)), m = c.match(re), mf = m ? null : c.match(FOLDER);
    if (m) users.push(f + ' -> ' + m[2]); else if (mf) users.push(f + ' -> the analysis folder (' + mf[0].trim() + ')');
  }
  assert.deepEqual(users, [], 'no gameplay, capture, input, simulator, host or earlier tool refers to the analysis or to Milestone 6.5');
  // the pages load no Node-only module and no 6.5 tool
  // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md): the substring rule is kept; only the
  // one explained reason code engine-selection-write-failed of the 6.6 explanation table (a code, not the selection file) is whitelisted
  const EXPLAINED_CODES = ['engine-selection-write-failed'];
  for (const page of ['dashboard.html', 'START.html']) { const c = EXPLAINED_CODES.reduce((t, x) => t.split(x).join(''), rd(page)); for (const n of ['engine-manager', 'ENGINE-MANIFEST', 'TRUSTED-ENGINES', 'engine-selection']) assert.ok(!c.includes(n), page + ' does not name ' + n); }
  // nothing outside tests/ names the fake engines; the shipped trust store trusts no fake build
  // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md): the release record release-0370-m65.json lists every new
  // file of the package by name (the test fixtures included); it is read only by the release tool and the release tests, never by the engine manager
  for (const f of treeFiles().filter((x) => /\.(js|cjs|cs|ps1|cmd|py|json|html)$/.test(x) && !x.startsWith('tests/') && !x.startsWith('docs/') && !x.startsWith('evidence/') && x !== 'release-0370-m65.json' && x !== 'release-0370-m66.json')) {   // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md): the 6.6 release record lists every new file by name, as the 6.5 one does
      // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
    assert.ok(!/fake-engines|536fa4e000000001|536fbad000000002/.test(rd(f)), f + ' does not name the fake engines');
  }
});

// 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md): how the 6.5 test runner
// tools/m65-0370-tests.cjs may start processes. Review finding R-7: EVERY child_process function counts (spawn, spawnSync, execFile,
// execFileSync, fork, exec, execSync, also destructured or through another name): child_process is required exactly once, as cp; cp is
// used only as cp.spawn( / cp.spawnSync(; no other process function is called; and the three calls are the ones pinned below.
const PROC_FN = /(?<![\w$.])(spawn|spawnSync|execFile|execFileSync|fork|exec|execSync)\s*\(/g;   // a bare call (destructured or imported by name)
// 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md): the Milestone 6.6 PC test runner tools/m66-0370-tests.cjs (behind
// RUN-0370-MILESTONE6.6-TESTS.cmd, package R-W2) starts processes too: the bundled Node.js (process.execPath) with a test suite, a tool or the
// unchanged 6.5 runner, and on Windows %SystemRoot%\System32\cmd.exe /d /c with a launcher of the application folder (ENGINES.cmd,
// RUN-SOLVER-ANALYSIS.cmd) and fixed arguments, because the compatibility cells test those launchers; never a solver program, never with shell: true
function runner66ProcessProblems(c) {
  const out = [], req = [...c.matchAll(/require\(\s*['"](?:node:)?child_process['"]\s*\)/g)];
  if (req.length !== 1 || !/\bcp = require\('node:child_process'\)/.test(c)) out.push("child_process must be required exactly once, as cp = require('node:child_process')");
  if (/worker_threads|\bprocess\.binding\b|\bprocess\.dlopen\b|\bimport\s*\(/.test(c)) out.push('no worker threads, bindings or dynamic import');
  const members = [...c.matchAll(/\bcp\s*\.\s*(\w+)/g)].map((m) => m[1]), calls = [...c.matchAll(/\bcp\.spawnSync\(([^,]+),/g)].map((m) => m[1].trim());
  if ([...c.matchAll(/\bcp\b(?!\s*=\s*require\('node:child_process'\))(?!\.spawnSync\()/g)].length) out.push('a use of cp other than cp.spawnSync(');
  if ([...c.matchAll(PROC_FN)].length) out.push('bare process function calls');
  if (JSON.stringify(members) !== JSON.stringify(['spawnSync', 'spawnSync']) || JSON.stringify(calls.sort()) !== JSON.stringify(['argv[0]', 'process.execPath'])) out.push('expected exactly two calls: cp.spawnSync(argv[0], ...) in runToFiles and cp.spawnSync(process.execPath, ...): ' + members.join(', ') + ' / ' + calls.join(', '));
  const firsts = [...c.matchAll(/runToFiles\(\[([^,\]]+)/g)].map((m) => m[1].trim()).filter((x) => x !== 'argv');
  if (!firsts.length || !firsts.every((x) => x === 'process.execPath' || x === 'cmd')) out.push('every child of runToFiles is the bundled Node.js or cmd: ' + firsts.join(', '));
  if (!/cmd = path\.join\(process\.env\.SystemRoot \|\| 'C:\\\\Windows', 'System32', 'cmd\.exe'\)/.test(c)) out.push('cmd is %SystemRoot%\\System32\\cmd.exe');
  if (c.split('\n').some((l) => /mwcli/i.test(l) && /spawn|runToFiles/.test(l))) out.push('no solver program is started by the runner');
  if (SHELL.test(c)) out.push('nothing with shell: true or exec');
  return out;
}

function runnerProcessProblems(c) {
  const out = [], req = [...c.matchAll(/require\(\s*['"](?:node:)?child_process['"]\s*\)/g)];
  if (req.length !== 1 || !/\bcp = require\('node:child_process'\)/.test(c)) out.push('child_process must be required exactly once, as cp = require(\'node:child_process\')');
  if (/worker_threads|\bprocess\.binding\b|\bprocess\.dlopen\b|\bimport\s*\(/.test(c)) out.push('no worker threads, bindings or dynamic import');
  const uses = [...c.matchAll(/\bcp\b(?!\s*=\s*require\('node:child_process'\))(?!\.(?:spawn|spawnSync)\()/g)];
  if (uses.length) out.push(uses.length + ' use(s) of cp other than cp.spawn( / cp.spawnSync(');
  const fns = [...c.matchAll(PROC_FN)].map((m) => m[1]), members = [...c.matchAll(/\bcp\s*\.\s*(\w+)/g)].map((m) => m[1]), calls = [...c.matchAll(/\bcp\.(spawn|spawnSync)\(([^,]+),/g)].map((m) => m[2].trim());
  if (fns.length) out.push('bare process function calls: ' + fns.join(', '));
  if (members.length !== 3 || !members.every((x) => x === 'spawn' || x === 'spawnSync')) out.push('child_process members used: ' + members.join(', ') + ' (expected exactly the three pinned cp.spawn / cp.spawnSync calls)');
  if (JSON.stringify(calls.sort()) !== JSON.stringify(['argv[0]', 'argv[0]', 'file'])) out.push('the three calls are two with the argv the runner builds from process.execPath and one Python probe: ' + calls.join(', '));
  if (![...c.matchAll(/runChildToFile\(\[([^,\]]+)/g)].every((m) => m[1].trim() === 'process.execPath')) out.push('every child started through runChildToFile is the bundled Node.js');
  if (!/const argv = \[process\.execPath, path\.join\(APP, 'tools', 'm64-0370-tests\.cjs'\)/.test(c)) out.push('the 6.4 runner is started with the bundled Node.js');
  const mw = c.split('\n').filter((l) => /mwcli/i.test(l));
  if (!(mw.length === 1 && mw[0].includes("sha256(path.join(APP, 'native', 'mwcli.exe')) === MW51"))) out.push('a solver program is named only to check the SHA-256 of EightMax 5.1');
  if (SHELL.test(c)) out.push('nothing through a shell');
  return out;
}

test('M6.5 isolation: the runner check refuses every other way to start a process (execFile, execFileSync, fork, exec, destructuring, an alias)', () => {   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
  const c = code(rd('tools/m65-0370-tests.cjs'));
  assert.deepEqual(runnerProcessProblems(c), []);
  const bad = {
    execFileSync: c + "\ncp.execFileSync('mwcli', ['--build-id']);",
    execFile: c + "\ncp.execFile(process.execPath, []);",
    fork: c + "\ncp.fork('x.cjs');",
    destructured: c + "\nconst { execFileSync } = require('node:child_process'); execFileSync('x');",
    alias: c + "\nconst k = cp; k.spawnSync('x', []);",
    member: c + "\ncp['spawn']('x', []);",
    extraSpawn: c + "\ncp.spawnSync(other, []);",
    bareExec: c + "\nexecSync('x');",
    otherName: c + "\nconst q = require('child_process'); q.execFileSync('x');",
  };
  for (const [k, v] of Object.entries(bad)) assert.ok(runnerProcessProblems(v).length > 0, k + ' must be refused');
});

test('M6.5 isolation: only analysis/mwcli-bridge.cjs starts a process; the engine manager uses the bridge; the 6.5 tools start nothing; no shell', () => {
  const nodeMods = treeFiles().filter((f) => /^analysis\/[^/]+\.cjs$/.test(f));
  for (const f of nodeMods) {
    const c = code(rd(f));
    assert.doesNotMatch(c, SHELL, f + ' starts nothing through a shell');
    for (const w of ['48713', '/api/input', '/api/native', '/api/simulator', '/api/desktop', '/api/capture']) assert.ok(!c.includes(w), f + ' must not contain ' + w);
    if (f !== 'analysis/mwcli-bridge.cjs') {
      assert.ok(!/child_process|worker_threads|\bprocess\.binding\b|\bprocess\.dlopen\b/.test(c), f + ' starts no process (it uses the bridge)');
      assert.doesNotMatch(c, /\b(spawn|spawnSync|execFile|execFileSync|fork)\s*\(/, f + ' calls no process function');
    }
  }
  const em = code(rd('analysis/engine-manager.cjs'));
  assert.match(em, /require\(\s*['"]\.\/mwcli-bridge\.cjs['"]\s*\)/, 'the engine manager requires the bridge');
  assert.match(em, /MB\.create\(/, 'and starts engines through bridge instances (MB.create(...).run / .buildId / .capabilities / .hardware)');
  // the bridge: no shell; the 6.4 verb list unchanged, the 6.5 verbs listed separately
  const br = code(rd('analysis/mwcli-bridge.cjs')); assert.doesNotMatch(br, SHELL); assert.match(br, /shell:\s*false/);
  const MB = require('../analysis/mwcli-bridge.cjs');
  assert.deepEqual(MB.VERBS, ['buildId', 'train', 'node', 'ev', 'gain', 'cudaInfo', 'stateInfo']); assert.deepEqual(MB.VERBS_65, ['capabilities', 'hardware', 'ranges']);
  // the Milestone 6.5 tools start no process (they verify through the manager or run the program through the bridge)
  const tools65 = newFiles().filter((f) => /^tools\/.*\.(cjs|js)$/.test(f));
  for (const f of ['tools/engine-manifest-0370m65.cjs', 'tools/trusted-engines-0370m65.cjs', 'tools/engine-manager-0370m65.cjs']) assert.ok(tools65.includes(f), f);
  // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md): the Milestone 6.5 test runner behind
  // RUN-0370-MILESTONE6.5-TESTS.cmd starts processes, as the Milestone 6.4 runner tools/m64-0370-tests.cjs does: the bundled Node.js
  // (process.execPath) with a test suite or a 6.5 tool, the unchanged 6.4 runner, and, for the informational Python status only,
  // "py -3 --version" / "python --version" through tools/standalone-run-0370m64.cjs; never a solver program and never through a shell
  const RUNNER65 = 'tools/m65-0370-tests.cjs';   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
  for (const f of tools65) {
    const c = code(rd(f));
    if (f === 'tools/m66-0370-tests.cjs') { assert.deepEqual(runner66ProcessProblems(c), [], f); continue; }   // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md)
    if (f === RUNNER65) {   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
      assert.deepEqual(runnerProcessProblems(c), [], f);   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
      continue;
    }
    assert.ok(!/child_process/.test(c), f + ' starts no process');
    assert.doesNotMatch(c, SHELL, f);
  }
  // the analysis service still binds the loopback address on its own port (Milestone 6.4) and its engine endpoints sit under api/analysis/
  const sv = code(rd('analysis/service.cjs'));
  assert.ok(sv.includes('127.0.0.1') && sv.includes('48764') && !sv.includes('48713') && !/['"]0\.0\.0\.0['"]/.test(sv), 'the service binds 127.0.0.1:48764');
  for (const m of sv.matchAll(/['"`](\/?api\/[^'"`]*)['"`]/g)) assert.match(m[1], /^\/?api\/analysis\//, 'service path ' + m[1]);
});

test('M6.5 isolation: new browser modules are pure; new programs are only the fake engines and trusted solver programs; one new launcher', () => {
  const nf = newFiles();
  const FORBIDDEN = ['child_process', 'spawn(', 'execFile', 'execSync', "require('fs')", 'require("fs")', "require('node:", 'writeFile', 'appendFile', 'mkdirSync', 'unlink', 'rmSync',
    "require('net')", "require('http", "require('https", 'XMLHttpRequest', 'WebSocket', 'EventSource', 'sendBeacon', 'eval(', 'new Function', 'localhost', '127.0.0.1', '48713', '/api/input', '/api/native', '/api/simulator', '/api/desktop', '/api/capture'];
  for (const f of nf.filter((x) => /^src\/[^/]+\.js$/.test(x))) {
    const c = code(rd(f));
    for (const w of FORBIDDEN) assert.ok(!c.includes(w), f + ' must not contain ' + w);
    for (const m of c.matchAll(/require\(\s*['"]([^'"]+)['"]\s*\)/g)) assert.match(m[1], /^\.\/[a-z0-9-]+\.js$/, f + ' requires only Workbench browser modules (' + m[1] + ')');
  }
  // programs: the fake engines (POSIX shell scripts, tests only) and solver programs pinned in the tests
  // (tests/fixtures/m65/pinned-engines-0370m65.cjs); every trust store entry must be such a pinned engine (a trust entry made by the
  // shipped tools for another program does not make that program acceptable)
  const EM = require('../analysis/engine-manager.cjs'), trust = JSON.parse(rd(EM.TRUST_FILE));
  assert.deepEqual(PIN.trustProblems(trust), [], 'every shipped trust entry is a pinned engine');
  const trustedPrograms = new Map(), pinnedPrograms = PIN.programs();
  for (const e of trust.engines) {
    const mf = 'solvers/' + e.engineId + '/' + EM.MANIFEST_FILE; assert.equal(sha(mf), e.manifestSha256, mf + ' is the trusted manifest');
    const m = JSON.parse(rd(mf)), rel = m.filesRelativeTo === 'application' ? m.program : 'solvers/' + e.engineId + '/' + m.program;
    trustedPrograms.set(rel, m.files.find((x) => x.path === m.program).sha256);
  }
  const PROGRAM = /\.(exe|dll|sys|com|scr|msi|node|wasm|jar|pyc|bat|vbs|ps1|psm1|sh|lnk|url|reg|hta|so|dylib)$/i;
  const elf = (f) => { const b = fs.readFileSync(path.join(ROOT, f)); return b.length >= 4 && b[0] === 0x7f && b[1] === 0x45 && b[2] === 0x4c && b[3] === 0x46; };
  const progs = nf.filter((f) => PROGRAM.test(f) || elf(f) || (fs.statSync(path.join(ROOT, f)).mode & 0o111 && !f.startsWith('.git')));
  const stray = [];
  for (const f of progs) {
    if (f.startsWith(FAKE_DIR) && /^[a-z0-9-]+\.sh$/.test(path.basename(f))) { assert.match(rd(f), /^#!\/bin\/sh\n/, f + ' is a POSIX shell script'); continue; }
    if (f === WIN_FAKE && sha(f) === WIN_FAKE_SHA) continue;   // the Windows fake engine (design 2.5), the reproducible build of fake-engine.c
    if (trustedPrograms.has(f) && pinnedPrograms.get(f) === trustedPrograms.get(f) && sha(f) === pinnedPrograms.get(f)) continue;
    stray.push(f);
  }
  assert.deepEqual(stray, [], 'no other new program: only the test fake engines and solver programs pinned in the tests (and by a trusted manifest)');
  const fakes = nf.filter((f) => f.startsWith(FAKE_DIR)).sort();
  for (const n of ['fake-536.sh', 'wrong-build.sh', 'wrong-api.sh', 'bad-caps.sh', 'extra-output.sh', 'extra-buildid.sh', 'crash-exit.sh', 'crash-signal.sh', 'hang.sh']) assert.ok(fakes.includes(FAKE_DIR + n), n);
  // the fake engines never escape: they write only the pid file the test names, and start nothing but sleep
  for (const f of fakes.filter((x) => x.endsWith('.sh'))) { const c = rd(f); assert.ok(!/\b(curl|wget|nc|rm|mv|cp|chmod|dd)\b/.test(c), f + ' does nothing but answer'); }
  // launchers: the only new .cmd is ENGINES.cmd (CRLF, ASCII, the bundled node, the 6.5 CLI only)
  // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md): and the Milestone 6.5 test launcher
  // RUN-0370-MILESTONE6.5-TESTS.cmd (design: the PC launcher of package R), checked below and by tests/runner-0370m65.test.cjs
  // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md): RUN-ENDURANCE-0370M66.cmd is the Milestone 6.6 PC launcher of the endurance run (package E, design 8.2; checked by tests/endurance-0370m66.test.cjs)
  // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md): RUN-0370-MILESTONE6.6-TESTS.cmd is the Milestone 6.6 PC test launcher (package R-W2; checked by tests/release-0370m66.test.cjs)
  assert.deepEqual(nf.filter((f) => /\.cmd$/i.test(f) && f !== 'RUN-ENDURANCE-0370M66.cmd' && f !== 'RUN-0370-MILESTONE6.6-TESTS.cmd').sort(), ['ENGINES.cmd', 'RUN-0370-MILESTONE6.5-TESTS.cmd']);   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
  {   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
    const b = fs.readFileSync(path.join(ROOT, 'RUN-0370-MILESTONE6.5-TESTS.cmd')), t = b.toString('latin1'), cmdCode = t.replace(/^\s*(rem|::).*$/gim, '');
    assert.ok([...b].every((x) => x < 0x80) && !/[^\r]\n/.test(t), 'RUN-0370-MILESTONE6.5-TESTS.cmd is ASCII with CRLF line ends');
    assert.ok(t.includes('runtime\\node\\node.exe') && t.includes('tools\\m65-0370-tests.cjs'), 'it runs the bundled node with the 6.5 runner');
    // like STANDALONE-SOLVER-CHECK.cmd (Milestone 6.4), its standalone choice starts a solver program alone: only solvers\eightmax-5.36\mwcli.exe
    const progs = [...cmdCode.matchAll(/set\s+"[A-Z0-9_]+=([^"]*\.exe)"/gi)].map((m) => m[1]);
    assert.deepEqual(progs, ['%EM_APP%\\runtime\\node\\node.exe', '%EM_APP%\\solvers\\eightmax-5.36\\mwcli.exe'], 'the programs it names: the bundled node and solvers\\eightmax-5.36\\mwcli.exe');
    // no command starts a program named mwcli directly: the 5.36 program runs only as "%EM_EXE%" (set above)
    const starters = cmdCode.split(/\r\n|&&?|\|\|?|\(|\bdo\b/i).map((x) => x.trim().replace(/^@/, '').replace(/^call\s+/i, '')).filter((x) => /^"?[^\s"]*mwcli/i.test(x));
    assert.deepEqual(starters, [], 'no command starts mwcli by its name');
  }
  const cmd = fs.readFileSync(path.join(ROOT, 'ENGINES.cmd'));
  assert.ok([...cmd].every((b) => b < 0x80), 'ENGINES.cmd is ASCII'); assert.ok(!/[^\r]\n/.test(cmd.toString('latin1')), 'ENGINES.cmd has CRLF line ends');
  const ct = cmd.toString('latin1'); assert.ok(ct.includes('runtime\\node\\node.exe') && ct.includes('tools\\engine-manager-0370m65.cjs'), 'ENGINES.cmd runs the bundled node with the engine manager CLI');
  assert.ok(!/mwcli/i.test(ct.replace(/^\s*(rem|::).*$/gim, '')), 'ENGINES.cmd starts no solver program itself');
  // no selection or user trust store inside the package (they live in the data dir)
  assert.deepEqual(treeFiles().filter((f) => /(^|\/)(engine-selection\.json|TRUSTED-ENGINES\.user\.json)$/.test(f)), []);
  // ASCII sources for the 6.5 Node files and tests (design 0.4)
  for (const f of nf.filter((x) => /\.(cjs|js|sh|c)$/.test(x))) assert.ok([...fs.readFileSync(path.join(ROOT, f))].every((b) => b < 0x80), f + ' is ASCII');
});

test('M6.5 isolation: native decision execution stays off; no GTO claim; the 5.1 rollback program stays byte-identical in place', () => {
  assert.equal(require('../src/engine-adapter.js').NATIVE_DECISION_EXECUTION, false); assert.equal(require('../src/engine-compat.js').NATIVE_DECISION_EXECUTION, false);
  const src = code(rd('src/solver-analysis-result.js')); assert.ok(/gtoClaim\s*:\s*false/.test(src) && /accuracyVerified\s*:\s*false/.test(src));
  for (const f of newFiles().filter((x) => /\.(cjs|js)$/.test(x))) {
    const c = code(rd(f));
    assert.doesNotMatch(c, /gtoClaim\s*:\s*true|accuracyVerified\s*:\s*true|NATIVE_DECISION_EXECUTION\s*=\s*true/, f + ' makes no GTO claim and enables no native decision execution');
  }
  const old = m64(); assert.equal(sha('native/mwcli.exe'), old.get('native/mwcli.exe'), 'native/mwcli.exe (EightMax 5.1) unchanged');
  assert.equal(sha('solvers/eightmax-5.35/mwcli.exe'), old.get('solvers/eightmax-5.35/mwcli.exe'), 'the bundled 5.35 program unchanged');
  for (const f of [...old.keys()].filter((x) => x.startsWith('solvers/'))) assert.equal(sha(f), old.get(f), f + ' unchanged (Milestone 6.5 only adds manifests next to it)');
});
