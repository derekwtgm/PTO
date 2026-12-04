'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 4 - the test runner behind RUN-0370-MILESTONE4-TESTS.cmd (also runs on Linux for CI).
 *
 *   node tools/m4-0370-tests.cjs --mode startup|engine|strategy|interface|regression|folder|windows|all [--out <results root>]
 *                                [--engine-dir <unpacked EightMax release folder>]
 *
 *   startup     startup verification: application files and SHA-256 (tools/release-integrity.cjs), bundled Node.js, the Milestone 4
 *               modules load, the engine profiles validate, the Workbench starts with NO engine registered and WITHOUT EightMax 5.25,
 *               the embedded EightMax 5.1 is unchanged and verified by static inspection, decision execution is disabled. About 1 min.
 *   engine      engine compatibility: identification, build verification, unsupported versions, missing / corrupted files, several
 *               versions, engine replacement without a rebuild (imported profile), the register, isolation, the dashboard section.
 *   strategy    offline strategy import and structural validation of the shipped 5.25 / 5.24 / older fixtures, corrupted and
 *               incompatible files; the import tool copies every original byte for byte into a library in the results folder.
 *   interface   the solver interface 1.0: synthetic requests (including future interface versions), negotiation, offline responses.
 *   regression  Milestones 3, 2 and 1 and the Milestone 4.0 suites (the Milestone 3 runner's lists), unchanged. About 5-10 minutes.
 *   folder      static inspection of a REAL engine folder given with --engine-dir (or EIGHTMAX_525_DIR): identity, build, integrity
 *               against its SHA256SUMS.txt, strategy databases. Read only: nothing in the folder is started or changed. NOT RUN without
 *               a folder.
 *   windows     Windows only: the Milestone 3 runner's real simulator windows (regression; windows open and close by themselves, no input).
 *   all         startup + engine + strategy + interface + regression (+ folder when a folder is given, + windows on Windows).
 *
 * Results go OUTSIDE the application folder (default %LOCALAPPDATA%\EightMax-Test-Workbench\TestResults on Windows, the OS temp folder
 * elsewhere): Milestone0.37.0-M4-<date>-<time>-<mode> with SUMMARY.txt, results.json, progress.log, TAP files, environment.txt, the
 * validation reports and the strategy library, and a diagnostic ZIP beside them. A part that cannot run here is NOT RUN, never passed.
 * Exit codes: 0 PASS, 1 FAIL, 2 runner error.
 */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), cp = require('node:child_process'), crypto = require('node:crypto');
const M1 = require('./m1-0370-tests.cjs'), M3 = require('./m3-0370-tests.cjs');

const APP = path.resolve(__dirname, '..');
const RELEASE_FILE = 'release-0370-m4.json';
const MW51 = 'b3e675bfe2ae231e7d637de07886af6b511905d5225db96fe12ce2c3ccab2f72';
const ENGINE = ['tests/engine-compat-0370m4.test.cjs', 'tests/engine-inspector-0370m4.test.cjs', 'tests/isolation-0370m4.test.cjs', 'tests/engine-management-ui-0370m4.test.cjs'];
const STRATEGY = ['tests/strategy-import-0370m4.test.cjs'];
const INTERFACE = ['tests/solver-interface-0370m4.test.cjs'];
const REGRESSION = [...M3.CASH, ...M3.WORKBENCH, ...M3.REGRESSION, 'tests/release-0370m4.test.cjs'].filter((f, i, a) => a.indexOf(f) === i);
const MODES = { startup: ['startup'], engine: ['engine'], strategy: ['strategy'], interface: ['interface'], regression: ['regression'], folder: ['folder'], windows: ['windows'],
  all: ['startup', 'engine', 'strategy', 'interface', 'regression', 'folder', 'windows'] };
const LABEL = { engine: 'Engine compatibility, register, isolation, dashboard section', strategy: 'Offline strategy import and structural validation', interface: 'Solver interface 1.0 (synthetic and offline fixtures)', regression: 'Milestone 3, 2, 1 and 4.0 regression' };
const LISTS = { engine: ENGINE, strategy: STRATEGY, interface: INTERFACE, regression: REGRESSION };

function args() {
  const a = process.argv.slice(2), o = { mode: 'all', out: null, engineDir: process.env.EIGHTMAX_525_DIR || null };
  for (let i = 0; i < a.length; i++) { if (a[i] === '--mode') o.mode = a[++i]; else if (a[i] === '--out') o.out = a[++i]; else if (a[i] === '--engine-dir') o.engineDir = a[++i]; }
  if (!MODES[o.mode]) { console.error('Unknown mode ' + o.mode + ' (' + Object.keys(MODES).join(', ') + ')'); process.exit(2); }
  if (o.engineDir === '') o.engineDir = null;
  return o;
}
function stampNow() { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()); }
function defaultRoot() { return process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'EightMax-Test-Workbench', 'TestResults') : path.join(os.tmpdir(), 'EightMax-Test-Workbench', 'TestResults'); }
function childEnv() { const e = { ...process.env, NODE_OPTIONS: '' }; delete e.NODE_TEST_CONTEXT; return e; }
const tool = (a, opts = {}) => cp.spawnSync(process.execPath, [path.join(APP, 'tools', 'engine-tools-0370m4.cjs'), ...a], { encoding: 'utf8', timeout: 600000, maxBuffer: 64 << 20, env: childEnv(), ...opts });

function runSuite(file, dir) {
  const t0 = Date.now(), name = path.basename(file).replace(/\.test\.cjs$/, '');
  const r = cp.spawnSync(process.execPath, ['--test', '--test-reporter=tap', '--test-timeout=900000', file], { cwd: APP, encoding: 'utf8', maxBuffer: 64 << 20, env: childEnv() });
  const tap = (r.stdout || '') + (r.stderr ? '\n# stderr\n' + r.stderr.split('\n').map((l) => '# ' + l).join('\n') : '');
  fs.writeFileSync(path.join(dir, 'tap-' + name + '.tap'), tap);
  const num = (k) => { const m = new RegExp('^# ' + k + ' (\\d+)$', 'm').exec(r.stdout || ''); return m ? Number(m[1]) : null; };
  const failed = [...(r.stdout || '').matchAll(/^not ok \d+ - (.*)$/gm)].map((m) => m[1]);
  const skippedTests = [...(r.stdout || '').matchAll(/^ok \d+ - (.*) # SKIP(.*)$/gm)].map((m) => m[1] + ' (' + m[2].trim() + ')');
  return { file, tests: num('tests'), pass: num('pass'), fail: num('fail'), skipped: num('skipped'), cancelled: num('cancelled'), exitCode: r.status, error: r.error ? String(r.error) : null, seconds: (Date.now() - t0) / 1000, failedTests: failed, skippedTests };
}

function startupChecks(dir) {
  const checks = [], check = (name, fn) => { try { const d = fn(); checks.push({ name, ok: true, detail: d || '' }); } catch (e) { checks.push({ name, ok: false, detail: e.message }); } };
  const must = (x, m) => { if (!x) throw new Error(m); };
  check('application files present', () => { const need = ['START.html', 'dashboard.html', 'SHA256SUMS.txt', 'release-integrity-policy.json', RELEASE_FILE, 'src/engine-compat.js', 'src/engine-inspector.js', 'src/engine-registry.js', 'src/strategy-import.js', 'src/strategy-validate.js', 'src/solver-interface.js', 'src/engine-management-ui.js', 'engine-profiles/eightmax-5.25.json', 'engine-profiles/eightmax-5.24.json', 'engine-profiles/eightmax-5.1-embedded.json', 'tools/engine-tools-0370m4.cjs', 'native/mwcli.exe', 'docs/USER-GUIDE-0.37.0-Milestone-4.md', 'docs/ENGINE-ADAPTER-INTERFACE-0.37.0-M4.md', 'docs/STRATEGY-IMPORT-FORMATS-0.37.0-M4.md', 'docs/SOLVER-INTERFACE-0.37.0-M4.md']; const miss = need.filter((f) => !fs.existsSync(path.join(APP, f))); must(!miss.length, 'missing: ' + miss.join(', ')); return need.length + ' files'; });
  check('package integrity (SHA256SUMS.txt, tools/release-integrity.cjs)', () => { const r = cp.spawnSync(process.execPath, [path.join(APP, 'tools', 'release-integrity.cjs'), '--root', APP], { encoding: 'utf8' }); must(r.status === 0, 'release-integrity exit ' + r.status + ': ' + (r.stdout || r.stderr || '').trim().split('\n').slice(0, 3).join(' | ')); return (r.stdout || '').trim().split('\n')[0]; });
  check('bundled Node.js runtime', () => { const n = path.join(APP, 'runtime', 'node', 'node.exe'); must(fs.existsSync(n), 'runtime\\node\\node.exe missing'); return 'this run uses ' + process.execPath + ' (Node ' + process.version + ')'; });
  check('the Milestone 4 modules load and the shipped engine profiles validate (several versions side by side)', () => {
    const EC = require(path.join(APP, 'src', 'engine-compat.js')); for (const m of ['engine-inspector', 'engine-registry', 'strategy-import', 'strategy-validate', 'solver-interface']) require(path.join(APP, 'src', m + '.js'));
    const docs = fs.readdirSync(path.join(APP, 'engine-profiles')).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(APP, 'engine-profiles', f), 'utf8')));
    const cat = EC.catalogFrom(docs); return cat.list().map((p) => p.family + ' ' + p.version + ' (' + p.adapterKind + ')').join(', ');
  });
  check('starts with no engine registered and without EightMax 5.24 / 5.25; decision execution disabled', () => {
    const ER = require(path.join(APP, 'src', 'engine-registry.js')), EC = require(path.join(APP, 'src', 'engine-compat.js')), r = new ER.EngineRegistry(null);
    must(r.list().length === 0 && r.selected() === null && r.executionEnabled === false, 'register not empty'); must(EC.NATIVE_DECISION_EXECUTION === false, 'execution flag');
    const rel = JSON.parse(fs.readFileSync(path.join(APP, RELEASE_FILE), 'utf8')); must(rel.newerEngines.every((e) => e.shipped === false && e.connected === false) && rel.nativeDecisionExecution === false, 'release record');
    return 'register empty; ' + rel.newerEngines.map((e) => 'EightMax ' + e.version + ' not shipped, not connected').join('; ');
  });
  check('embedded EightMax 5.1 unchanged and verified by static inspection (nothing executed)', () => {
    const h = crypto.createHash('sha256').update(fs.readFileSync(path.join(APP, 'native', 'mwcli.exe'))).digest('hex'); must(h === MW51, 'native/mwcli.exe changed');
    const out = path.join(dir, 'inspection-embedded-5.1.json'), r = tool(['inspect-engine', path.join(APP, 'native'), '--out', out]); must(r.status === 0, 'inspect-engine exit ' + r.status + ' ' + (r.stdout + r.stderr).slice(0, 400));
    const rep = JSON.parse(fs.readFileSync(out, 'utf8')); must(rep.identity.status === 'verified' && rep.identity.version === '5.1' && rep.executed === false, rep.summary); return rep.summary;
  });
  check('dashboard embeds the Engine management section and the engine profiles (START.html)', () => { const h = fs.readFileSync(path.join(APP, 'START.html'), 'utf8'); for (const id of ['em-nav', 'em-panel', 'em-folder', 'em-registered', 'em-strategy-file']) must(h.includes('id="' + id + '"'), id + ' missing'); must(h.includes('window.EIGHTMAX_ENGINE_PROFILES') && h.includes('WorkbenchEngineCompat') && h.includes('WorkbenchSolverInterface'), 'modules not embedded'); return 'present'; });
  return checks;
}

function strategyChecks(dir) {
  const checks = [], check = (name, fn) => { try { const d = fn(); checks.push({ name, ok: true, detail: d || '' }); } catch (e) { checks.push({ name, ok: false, detail: e.message }); } };
  const must = (x, m) => { if (!x) throw new Error(m); };
  const FX = path.join(APP, 'examples', 'engine-fixtures', 'strategies');
  check('import the shipped strategy fixtures into a library (originals copied byte for byte, reports written)', () => {
    const lib = path.join(dir, 'strategy-library');
    const before = new Map(); const walk = (p) => { for (const e of fs.readdirSync(p, { withFileTypes: true })) { const q = path.join(p, e.name); if (e.isDirectory()) walk(q); else before.set(q, crypto.createHash('sha256').update(fs.readFileSync(q)).digest('hex')); } }; walk(FX);
    const files = [...before.keys()].filter((q) => !/\.node-oracle\.json$/.test(q)).sort();   // the oracles are test data (engine node queries), not strategy files
    const r = tool(['import-strategies', ...files, '--library', lib]); fs.writeFileSync(path.join(dir, 'import-strategies.log'), r.stdout + r.stderr);
    for (const [q, h] of before) must(crypto.createHash('sha256').update(fs.readFileSync(q)).digest('hex') === h, 'source changed: ' + q);
    const idx = JSON.parse(fs.readFileSync(path.join(lib, 'index.json'), 'utf8'));
    for (const e of idx.entries) must(crypto.createHash('sha256').update(fs.readFileSync(path.join(lib, e.original))).digest('hex') === e.sha256, 'copy differs: ' + e.original);
    const verdicts = {}; for (const e of idx.entries) verdicts[e.verdict] = (verdicts[e.verdict] || 0) + 1;
    must(r.status === 0 && !verdicts['structurally-invalid'], 'import exit ' + r.status + ': ' + (r.stderr || r.stdout).slice(-400));
    return idx.entries.length + ' originals preserved; verdicts ' + JSON.stringify(verdicts) + ' (exit ' + r.status + ')';
  });
  check('a corrupted copy of a native state is reported as structurally invalid and never repaired', () => {
    const src = path.join(FX, '5.25', 'states', 'known-akq-river.state'), bad = path.join(dir, 'corrupted-copy.state'), b = fs.readFileSync(src); b[b.length - 20] ^= 0xff; fs.writeFileSync(bad, b);
    fs.copyFileSync(path.join(FX, '5.25', 'states', 'known-akq-river.spec.json'), path.join(dir, 'corrupted-copy.spec.json'));
    const r = tool(['validate', bad, path.join(dir, 'corrupted-copy.spec.json'), '--out', path.join(dir, 'corrupted-report')]); must(r.status === 1 && /structurally-invalid\s+corrupted-copy\.state/.test(r.stdout), 'exit ' + r.status + ' ' + r.stdout.slice(0, 300));
    return 'detected (exit 1)';
  });
  return checks;
}

function folderCheck(dir, engineDir) {
  const out = path.join(dir, 'inspection-engine-folder.json'), r = tool(['inspect-engine', engineDir, '--out', out]);
  fs.writeFileSync(path.join(dir, 'inspect-engine-folder.log'), r.stdout + r.stderr);
  let rep = null; try { rep = JSON.parse(fs.readFileSync(out, 'utf8')); } catch (e) { /* none */ }
  return { ok: r.status === 0 && !!rep && rep.identity.status === 'verified' && rep.executed === false, folder: engineDir, exitCode: r.status, verdict: rep && rep.verdict, version: rep && rep.identity.version, build: rep && rep.identity.build, integrity: rep && rep.integrity ? { checked: rep.integrity.checked, ok: rep.integrity.ok, mismatched: rep.integrity.mismatched.length, missing: (rep.integrity.missing || []).length } : null, strategyDatabases: rep ? rep.strategyDatabases.length : null, summary: rep ? rep.summary : (r.stderr || r.stdout).slice(0, 400) };
}

async function main() {
  const o = args(); const root = o.out || defaultRoot();
  const dir = path.join(root, 'Milestone0.37.0-M4-' + stampNow() + '-' + o.mode); fs.mkdirSync(dir, { recursive: true });
  const rel = path.relative(APP, dir); if (!rel.startsWith('..') && !path.isAbsolute(rel)) { console.error('Refusing to write results inside the application folder: ' + dir); process.exit(2); }
  const res = { format: 'eightmax-0370m4-test-results', version: 1, release: '0.37.0 Milestone 4', mode: o.mode, started: new Date().toISOString(), app: APP, platform: process.platform + ' ' + os.release() + ' ' + process.arch, node: process.version, cpus: os.cpus().length, memoryGiB: +(os.totalmem() / 2 ** 30).toFixed(1), parts: {} };
  fs.writeFileSync(path.join(dir, 'environment.txt'), ['application ' + APP, 'platform ' + res.platform, 'node ' + process.execPath + ' ' + process.version, 'cpus ' + res.cpus + ' (' + (os.cpus()[0] || {}).model + ')', 'memory ' + res.memoryGiB + ' GiB', 'engine folder ' + (o.engineDir || '(none given)'), 'started ' + res.started].join('\n') + '\n');
  const log = (t) => { process.stdout.write(t + '\n'); fs.appendFileSync(path.join(dir, 'progress.log'), new Date().toISOString() + ' ' + t + '\n'); };
  const logChecks = (c) => { for (const x of c) log('  ' + (x.ok ? 'PASS ' : 'FAIL ') + x.name + (x.detail ? ' - ' + x.detail : '')); };
  let runnerError = null;
  try {
    for (const part of MODES[o.mode]) {
      if (part === 'startup') { log('[startup] Startup verification ...'); const c = startupChecks(dir); res.parts.startup = { ok: c.every((x) => x.ok), checks: c }; logChecks(c); }
      else if (part === 'folder') {
        if (!o.engineDir) { res.parts.folder = { ok: true, notRun: true, reason: 'no engine folder given (--engine-dir or EIGHTMAX_525_DIR)' }; log('[folder] NOT RUN: no engine folder given. This is not a pass.'); continue; }
        log('[folder] Static inspection of ' + o.engineDir + ' (read only; nothing is started) ...'); const f = folderCheck(dir, o.engineDir); res.parts.folder = f;
        log('  ' + (f.ok ? 'PASS ' : 'FAIL ') + (f.summary || '') + (f.integrity ? ' | integrity ' + JSON.stringify(f.integrity) : '') + ' | ' + f.strategyDatabases + ' strategy database(s)');
      } else if (part === 'windows') {
        if (process.platform !== 'win32') { res.parts.windows = { ok: true, notRun: true, reason: 'needs Windows (real simulator windows)' }; log('[windows] NOT RUN: needs Windows (real simulator windows). This is not a pass.'); continue; }
        log('[windows] Milestone 3 regression with real simulator windows (tools/m3-0370-tests.cjs --mode windows; autoplay, no input) ...');
        const r = cp.spawnSync(process.execPath, [path.join(APP, 'tools', 'm3-0370-tests.cjs'), '--mode', 'windows', '--out', path.join(dir, 'm3-windows')], { cwd: APP, encoding: 'utf8', maxBuffer: 64 << 20, env: childEnv(), timeout: 3600000 });
        fs.writeFileSync(path.join(dir, 'm3-windows.log'), (r.stdout || '') + (r.stderr || '')); res.parts.windows = { ok: r.status === 0, exitCode: r.status };
        log('  ' + (r.status === 0 ? 'PASS' : 'FAIL') + ' (exit ' + r.status + ')' + '\n' + (r.stdout || '').trim().split('\n').slice(-8).map((l) => '      ' + l).join('\n'));
      } else {
        const list = LISTS[part]; log('[' + part + '] ' + LABEL[part] + ': ' + list.length + ' suites'); const suites = [];
        list.forEach((f, i) => {
          if (!fs.existsSync(path.join(APP, f))) { suites.push({ file: f, missing: true, fail: 1 }); log('  (' + (i + 1) + '/' + list.length + ') MISSING ' + f); return; }
          log('  (' + (i + 1) + '/' + list.length + ') ' + f + ' ...'); const r = runSuite(f, dir); suites.push(r);
          log('      ' + (r.fail === 0 && r.exitCode === 0 ? 'PASS' : 'FAIL') + '  ' + r.pass + ' passed, ' + r.fail + ' failed, ' + r.skipped + ' skipped (' + r.seconds.toFixed(1) + ' s)' + (r.failedTests.length ? '\n      failed: ' + r.failedTests.join('\n              ') : '') + (r.skippedTests.length ? '\n      skipped: ' + r.skippedTests.join('\n               ') : ''));
        });
        const sum = (k) => suites.reduce((a, s) => a + (s[k] || 0), 0);
        res.parts[part] = { ok: suites.every((s) => !s.missing && s.fail === 0 && s.exitCode === 0), suites, tests: sum('tests'), pass: sum('pass'), fail: sum('fail'), skipped: sum('skipped') };
        if (part === 'strategy') { log('  Import tool checks:'); const c = strategyChecks(dir); res.parts.strategy.checks = c; res.parts.strategy.ok = res.parts.strategy.ok && c.every((x) => x.ok); logChecks(c); }
      }
    }
  } catch (e) { runnerError = e.stack || String(e); log('RUNNER ERROR: ' + runnerError); }
  res.finished = new Date().toISOString(); res.runnerError = runnerError;
  res.result = runnerError ? 'ERROR' : Object.values(res.parts).every((p) => p.ok) ? 'PASS' : 'FAIL';
  res.notRun = Object.entries(res.parts).filter(([, p]) => p.notRun).map(([k, p]) => k + ': ' + p.reason);
  res.skipped = Object.values(res.parts).flatMap((p) => (p.suites || []).flatMap((s) => (s.skippedTests || []).map((t) => s.file + ': ' + t)));
  fs.writeFileSync(path.join(dir, 'results.json'), JSON.stringify(res, null, 1) + '\n');
  const lines = ['EightMax Test Workbench 0.37.0 Milestone 4 - test results (' + o.mode + ')', '', 'RESULT: ' + res.result + (res.notRun.length ? ' (parts not run here: ' + res.notRun.join('; ') + ')' : ''), ''];
  for (const [k, p] of Object.entries(res.parts)) {
    if (k === 'startup') { lines.push('Startup verification: ' + (p.ok ? 'PASS' : 'FAIL')); for (const c of p.checks) lines.push('  ' + (c.ok ? 'PASS ' : 'FAIL ') + c.name + (c.ok ? '' : ': ' + c.detail)); }
    else if (k === 'folder') lines.push(p.notRun ? 'Engine folder inspection: NOT RUN (' + p.reason + ')' : 'Engine folder inspection: ' + (p.ok ? 'PASS' : 'FAIL') + ' - ' + p.summary);
    else if (k === 'windows') lines.push(p.notRun ? 'Simulator windows (Milestone 3 regression): NOT RUN (' + p.reason + ')' : 'Simulator windows (Milestone 3 regression): ' + (p.ok ? 'PASS' : 'FAIL') + ' (exit ' + p.exitCode + ')');
    else { lines.push(LABEL[k] + ': ' + (p.ok ? 'PASS' : 'FAIL') + ' - ' + p.pass + ' passed, ' + p.fail + ' failed, ' + p.skipped + ' skipped in ' + p.suites.length + ' suites'); for (const s of p.suites.filter((x) => x.missing || x.fail || x.exitCode)) lines.push('  FAILED ' + s.file + (s.failedTests ? ': ' + s.failedTests.join('; ') : ' (missing)')); for (const c of p.checks || []) lines.push('  ' + (c.ok ? 'PASS ' : 'FAIL ') + c.name + (c.ok ? '' : ': ' + c.detail)); }
    lines.push('');
  }
  if (res.skipped.length) lines.push('Skipped tests (not passed): ', ...res.skipped.map((s) => '  ' + s), '');
  if (runnerError) lines.push('The test runner itself failed: ' + runnerError.split('\n')[0], '');
  lines.push('What this tested: engine identification and build verification, capabilities, the engine register, offline strategy import', 'and STRUCTURAL validation (not a measure of accuracy and not a claim that any strategy is GTO), the solver interface 1.0 with', 'synthetic and offline fixtures, isolation from gameplay, capture and input, and the Milestone 3 / 2 / 1 / 4.0 regression.', 'No engine was started by the Milestone 4 tests and decision execution stayed disabled. Results folder:', '  ' + dir);
  fs.writeFileSync(path.join(dir, 'SUMMARY.txt'), lines.join('\r\n') + '\r\n');
  const zip = dir + '.zip'; try { M1.writeZip(zip, dir); log('Diagnostic ZIP: ' + zip); } catch (e) { log('The diagnostic ZIP could not be written: ' + e.message); }
  fs.writeFileSync(path.join(root, 'last-0370m4-run.txt'), dir + '\r\n' + zip + '\r\n' + res.result + '\r\n');
  log('RESULT: ' + res.result + (res.notRun.length ? ' (not run here: ' + res.notRun.join('; ') + ')' : ''));
  process.exit(res.result === 'PASS' ? 0 : res.result === 'FAIL' ? 1 : 2);
}

if (require.main === module) main().catch((e) => { console.error(e.stack || e); process.exit(2); });
module.exports = { ENGINE, STRATEGY, INTERFACE, REGRESSION, MODES, startupChecks, RELEASE_FILE };
