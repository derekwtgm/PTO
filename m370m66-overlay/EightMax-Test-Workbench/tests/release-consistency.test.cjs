'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const root = path.join(__dirname, '..'), read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const EM = require('../src/engine.js');

test('one application version everywhere', () => {
  const v = EM.VERSION, re = (x) => new RegExp(x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  // 0.28: every Windows component was rebuilt from source and must identify itself with the application version.
  const comp = JSON.parse(read('desktop/COMPONENT-VERSIONS.json'));
  assert.equal(comp.appVersion, v);
  // 0.30: statuses come from evidence (tools/make-components.py); a Windows claim needs an evidence record naming the exact SHA-256.
  const ev = JSON.parse(read('evidence/windows-ci-runs.json')), shaOf = (p) => require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(__dirname, '..', p))).digest('hex');
  for (const [name, c] of Object.entries(comp.components)) { assert.equal(c.sha256, shaOf(name), name); const seen = ev.runs.some((r) => r.executables[name] === c.sha256); assert.equal(c.status.validatedInWindowsCI, seen, name); if (c.status.builtFromSourceForThisRelease) { const b = JSON.parse(read('evidence/build-evidence.json')); assert.equal(b.appVersion, v); assert.equal(b.outputs[name].sha256, c.sha256); for (const [s, h] of Object.entries(b.outputs[name].sourceHashes)) assert.equal(shaOf(s), h, s); } }
  assert.match(read('desktop/DesktopHost.cs'), new RegExp('Version="' + v.replace(/\./g, '\\.') + '"'));
  assert.match(read('windows/Common.ps1'), re("$WorkbenchVersion = '" + v + "'"));
  for (const f of ['windows/Install-Workbench.ps1', 'windows/Start-Workbench.ps1', 'windows/Test-Desktop.ps1']) assert.match(read(f), /\$WorkbenchVersion/, f);
  assert.match(read('START.html'), new RegExp("VERSION='" + v.replace(/\./g, '\\.') + "'"));
  assert.match(read('READ-ME-FIRST.txt'), re(v));
  assert.match(read('docs/CHANGELOG.md'), new RegExp('^# ' + v.replace(/\./g, '\\.'), 'm'));
});

test('engine identity is unchanged: vendor files and native build match the provenance record', () => {
  const prov = JSON.parse(read('vendor/eightmax-5.1/provenance.json'));
  assert.equal(prov.build, '7d08acc7eb4577ee');
  for (const f of prov.files) assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(root, f.path))).digest('hex'), f.sha256, f.path);
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(root, 'native/mwcli.exe'))).digest('hex'), 'b3e675bfe2ae231e7d637de07886af6b511905d5225db96fe12ce2c3ccab2f72');
});

test('every new module is wired into the standalone build and the dashboard', () => {
  const build = read('tools/build.py'), dash = read('dashboard.html'), html = read('START.html');
  for (const m of ['hand-ledger', 'hand-state', 'solver-service', 'test-executor', 'multitable', 'vision-ocr', 'hardware-report', 'multitable-ui', 'image-codec', 'solver-tree', 'screen-capture', 'sim-display', 'vision-track', 'vision-metrics', 'full-hand', 'capture-ui', 'resource-monitor', 'platform-profile', 'calibration', 'capture-manager', 'execution-adapters', 'platform-ui']) {
    assert.ok(build.includes("'" + m + ".js'"), m + ' missing from build.py');
    assert.ok(dash.includes('src/' + m + '.js'), m + ' missing from dashboard.html');
    assert.ok(fs.existsSync(path.join(root, 'src', m + '.js')));
  }
  assert.ok(html.includes('id="mt-panel"') && html.includes('WorkbenchMultiTable'), 'START.html is rebuilt with the panel');
  assert.ok(!/<script[^>]+src=/i.test(html), 'standalone page has no external scripts');
});

test('standalone START.html is exactly what tools/build.py produces from the sources', (t) => {
  const cp = require('node:child_process');
  // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md): release CI run 49925284770, clean folder: tools/build.py is a build-machine tool. On a machine without
  // Python 3 (the clean-folder job of the release CI hides it on purpose) this check cannot run: NOT RUN, recorded as a skip, never a
  // pass. Where Python 3 exists (development machines, the dev CI jobs) it runs exactly as before.
  const py = ['python3', 'python'].find((p) => { const r = cp.spawnSync(p, ['--version'], { encoding: 'utf8' }); return r.status === 0 && /Python 3\./.test(String(r.stdout) + String(r.stderr)); });
  if (!py) { t.skip('NOT RUN: no Python 3 on this machine (tools/build.py runs on the build machine; this check runs in the development suite and the dev CI)'); return; }
  const before = fs.readFileSync(path.join(root, 'START.html'));
  const tmp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'em-build-'));
  // M3.1: a plain recursive copy instead of fs.cpSync, which stopped Node.js 22 on Windows (exit 0xC0000409) when the application folder
  // path has a non-ASCII character (Windows CI, a folder name ending in an e with an acute accent).
  const copyTree = (a, b) => { fs.mkdirSync(b, { recursive: true }); for (const e of fs.readdirSync(a, { withFileTypes: true })) { const s = path.join(a, e.name), t = path.join(b, e.name); if (e.isDirectory()) copyTree(s, t); else if (e.isFile()) fs.copyFileSync(s, t); } };
  // 0.37.0 Milestone 4 (justified expectation change): the build also embeds engine-profiles/*.json, so they are part of its input
  for (const d of ['src', 'vendor', 'tools', 'engine-profiles']) copyTree(path.join(root, d), path.join(tmp, d));
  fs.copyFileSync(path.join(root, 'dashboard.html'), path.join(tmp, 'dashboard.html'));
  cp.execFileSync(py, [path.join(tmp, 'tools/build.py')], { cwd: tmp });
  assert.ok(before.equals(fs.readFileSync(path.join(tmp, 'START.html'))), 'START.html is stale: run python3 tools/build.py');
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('Windows scripts and launchers exist; prebuilt host is a 64-bit PE and is referenced by the launcher', () => {
  for (const f of ['START-DESKTOP.cmd', 'INSTALL-WINDOWS.cmd', 'UNINSTALL-WINDOWS.cmd', 'ROLLBACK-WINDOWS.cmd', 'RUN-DESKTOP-CHECKS.cmd', 'RUN-HARDWARE-CHECK.cmd', 'windows/Test-Hardware.ps1', 'windows/Rollback-Workbench.ps1']) assert.ok(fs.existsSync(path.join(root, f)), f);
  const exe = fs.readFileSync(path.join(root, 'desktop/bin/EightMaxWorkbench.exe'));
  assert.equal(exe.slice(0, 2).toString(), 'MZ'); const pe = exe.readUInt32LE(0x3c); assert.equal(exe.slice(pe, pe + 4).toString('latin1'), 'PE\0\0'); assert.equal(exe.readUInt16LE(pe + 4), 0x8664, 'x64 machine type');
  assert.match(read('windows/Start-Desktop.ps1'), /desktop\\bin\\EightMaxWorkbench\.exe/);
  assert.match(read('windows/Start-Desktop.ps1'), /ForceCompile/);
});

test('no module in the new code references live-client interaction, process memory or evasion', () => {
  const banned = /OpenProcess|ReadProcessMemory|SetWindowsHookEx|keybd_event|SendInput|mouse_event|anti-?cheat bypass|FindWindow/i;
  for (const m of ['hand-ledger', 'hand-state', 'solver-service', 'test-executor', 'multitable', 'vision-ocr', 'hardware-report', 'multitable-ui', 'image-codec', 'solver-tree', 'screen-capture', 'sim-display', 'vision-track', 'vision-metrics', 'full-hand', 'capture-ui']) assert.ok(!banned.test(read('src/' + m + '.js')), m);
});
