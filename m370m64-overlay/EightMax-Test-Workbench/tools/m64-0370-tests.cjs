'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.4 - the test runner behind RUN-0370-MILESTONE6.4-TESTS.cmd (also runs on Linux for CI).
 * Milestone 6.4 adds offline solver analysis (EightMax 5.35, bundled as solvers\eightmax-5.35\mwcli.exe) and changes nothing in gameplay,
 * input, capture, the simulator or the desktop host. This runner therefore:
 *   - runs the Milestone 6.4 parts itself (startup checks of 6.4, the solver analysis tests, the expanded validation, the solver
 *     performance and reliability measurements), and
 *   - runs every Milestone 6.3 part UNCHANGED through tools/m63-0370-tests.cjs (same invocations, same limits, same judgements). The 6.3
 *     runner writes its own results folder (Milestone0.37.0-M6.3-...) INSIDE this run's results folder; its result is part of this one.
 *
 *   node tools/m64-0370-tests.cjs --mode startup|solver|coverage|solverperf|regression|<every Milestone 6.3 mode>|all
 *        [--out <results root>] [--mouse-speed normal|fast|custom] [--speed 400-2800] [--tables 1,2,5,8,10] [--minutes 10]
 *        [--table-format tournament-8max|...] [--display-target 3840x2160@125] [--part-timeout-min 45]
 *
 *   startup     the Milestone 6.4 checks (files, release record, the bundled 5.35 program: SHA-256 and build id, the pinned chart files,
 *               the 5.1 rollback program unchanged, gameplay never references the analysis modules) and every Milestone 6.3 startup check
 *   solver      (option N) the Milestone 6.4 test suites (recorded hands, replay, translation, decision validation, the bridge with its
 *               faults, charts, results, analyzer, service, user interface, isolation, release), then the first integration test
 *               (8-max tournament, 25 bb, BB facing a raise) with the standalone solver comparison, then every recorded example re-verified
 *   coverage    (option U) the expanded validation matrix: formats, positions, stacks 5-100 bb, streets, heads-up / multiway, all-in, 3-bet /
 *               4-bet pots, ICM; every situation classified exact, approximate or unsupported (coverage report)
 *   solverperf  (option W) solver performance and reliability: start-up, calculation and lookup times, CPU, memory, memory growth over
 *               repeated calculations, repeat stability, crashes, timeouts, missing or corrupt files, invalid hands, corrupted output
 *   regression  the Milestone 6.4 release test, then Milestone 6.3 regression (unchanged)
 *   safety, state, faults, performance, targeted, windows, sustained, memory, memory1, heavy, capacity, endurance, display
 *               exactly as Milestone 6.3 (options B to E, G, H, J to M, P, R, S, T, V)
 *   all         startup, solver, then Milestone 6.3 "all" (targeted, safety, state, faults, performance, regression, windows)
 *
 * Results folder: Milestone0.37.0-M6.4-<date>-<time>-<mode> (never inside the application folder) with SUMMARY.txt, results.json,
 * progress.log and a diagnostic ZIP of the whole folder. NOT RUN, TIMED OUT, SKIPPED and INTERRUPTED are never a pass.
 * Exit codes: 0 PASS, 1 FAIL, 2 runner error, interrupted or refused setting.
 */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), cp = require('node:child_process'), crypto = require('node:crypto');
const M63 = require('./m63-0370-tests.cjs');

const APP = path.resolve(__dirname, '..');
const RELEASE_FILE = 'release-0370-m64.json';
const MW51 = 'b3e675bfe2ae231e7d637de07886af6b511905d5225db96fe12ce2c3ccab2f72';
const MW535 = '621f81b13ddfd69b30ad144f3a6f83dabadb167b578ef6352e1704f6cf43a841';
const BUILD535 = '2e68f567199245a4';
const SOLVER_DIR = 'solvers/eightmax-5.35';
const M63_MODES = ['safety', 'state', 'faults', 'performance', 'targeted', 'windows', 'sustained', 'memory', 'memory1', 'heavy', 'capacity', 'endurance', 'display'];
const RELEASE_TESTS_64 = ['tests/release-0370m64.test.cjs'];
const MODES = { startup: ['startup'], solver: ['solver'], coverage: ['coverage'], solverperf: ['solverperf'], regression: ['release64', 'm63:regression'],
  all: ['startup', 'solver', 'm63:all'] };
for (const m of M63_MODES) MODES[m] = ['m63:' + m];
const LABEL = { solver: 'Milestone 6.4 solver analysis tests', release64: 'Milestone 6.4 release test' };

function args() {
  const a = process.argv.slice(2), o = { mode: 'all', out: null, mouse: 'normal', speed: null, tables: null, minutes: null, tableFormat: null, partTimeoutMin: 45, displayTarget: null, passThrough: [] };
  for (let i = 0; i < a.length; i++) {
    const k = a[i], v = () => a[++i];
    if (k === '--mode') o.mode = v(); else if (k === '--out') o.out = v();
    else if (k === '--mouse-speed') { o.mouse = String(v()).toLowerCase(); o.passThrough.push(k, o.mouse); }
    else if (k === '--speed') { o.speed = Number(v()); o.passThrough.push(k, String(o.speed)); }
    else if (k === '--tables') { o.tables = v(); o.passThrough.push(k, o.tables); }
    else if (k === '--minutes') { o.minutes = Number(v()); o.passThrough.push(k, String(o.minutes)); }
    else if (k === '--table-format') { o.tableFormat = v(); o.passThrough.push(k, o.tableFormat); }
    else if (k === '--part-timeout-min') { o.partTimeoutMin = Number(v()); o.passThrough.push(k, String(o.partTimeoutMin)); }
    else if (k === '--display-target') { const t = v(); o.displayTarget = M63.parseDisplayTarget(t); if (!o.displayTarget) { console.error('--display-target must be WIDTHxHEIGHT@SCALE (for example 3840x2160@125)'); process.exit(2); } o.passThrough.push(k, t); }
    else { console.error('Unknown option ' + k); process.exit(2); }
  }
  const envSpeed = process.env.EIGHTMAX_MOUSE_SPEED;
  if (!a.includes('--mouse-speed') && !a.includes('--speed') && envSpeed !== undefined && String(envSpeed).trim() !== '') {
    const t = String(envSpeed).trim().toLowerCase();
    if (t === 'normal' || t === 'fast') o.mouse = t;
    else if (/^\d{3,4}$/.test(t)) { o.mouse = 'custom'; o.speed = Number(t); }
    else { console.error('Mouse speed: "' + String(envSpeed).slice(0, 40).replace(/[^\x20-\x7e]/g, '?') + '" is not normal, fast or a whole number of pixels per second (400-2800). Nothing was run.'); process.exit(2); }
  }
  if (o.mouse !== 'custom' && o.speed !== null && a.includes('--speed') && !a.includes('--mouse-speed')) o.mouse = 'custom';
  if (!MODES[o.mode]) { console.error('Unknown mode ' + o.mode + ' (' + Object.keys(MODES).join(', ') + ')'); process.exit(2); }
  const P = require(path.join(APP, 'src', 'input-presets.js'));
  if (o.mouse === 'custom') { const acc = Math.min(30000, Math.max(2000, Math.round((o.speed || 0) * 7.5))), v = P.validate(o.speed, acc); if (!v.ok) { console.error('Mouse speed (custom): ' + v.reason + '. Nothing was run.'); process.exit(2); } o.mouseInfo = { preset: 'custom', name: 'Custom', maxSpeed: o.speed, maxAccel: acc }; }
  else if (o.mouse === 'normal' || o.mouse === 'fast') o.mouseInfo = { preset: o.mouse, name: P.PRESETS[o.mouse].label, maxSpeed: P.PRESETS[o.mouse].maxSpeed, maxAccel: P.PRESETS[o.mouse].maxAccel };
  else { console.error('Mouse speed: unknown setting "' + o.mouse + '" - use normal, fast or custom (with --speed 400-2800). Nothing was run.'); process.exit(2); }
  o.mouseInfo.baseline = o.mouseInfo.preset === 'normal'; o.mouseInfo.scope = 'bundled simulator test operations only';
  if (o.tables !== null && !/^([1-9]|10)(,([1-9]|10))*$/.test(o.tables)) { console.error('--tables must be a list of 1 to 10 (for example 1,2,5,8,10)'); process.exit(2); }
  if (o.minutes !== null && !(o.minutes >= 1 && o.minutes <= 240)) { console.error('--minutes must be 1 to 240'); process.exit(2); }
  if (!(o.partTimeoutMin >= 1)) { console.error('--part-timeout-min must be 1 or more'); process.exit(2); }
  return o;
}
function stampNow() { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()); }
function defaultRoot() { return process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'EightMax-Test-Workbench', 'TestResults') : path.join(os.tmpdir(), 'EightMax-Test-Workbench', 'TestResults'); }
function childEnv() { const e = { ...process.env, NODE_OPTIONS: '' }; delete e.NODE_TEST_CONTEXT; return e; }
const sha256 = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));

/** The solver program for this machine: the bundled Windows program, or (other systems, CI) EIGHTMAX_M64_MWCLI. */
function solverProgram() {
  if (process.platform === 'win32') return { file: path.join(APP, ...SOLVER_DIR.split('/'), 'mwcli.exe'), bundled: true };
  const e = process.env.EIGHTMAX_M64_MWCLI; return e ? { file: e, bundled: false } : null;
}

function runChildToFile(argv, timeoutMs, file, extraEnv) {
  const fd = fs.openSync(file, 'w');
  try {
    const r = cp.spawnSync(argv[0], argv.slice(1), { cwd: APP, stdio: ['ignore', fd, fd], env: { ...childEnv(), ...(extraEnv || {}) }, timeout: timeoutMs, killSignal: 'SIGTERM', windowsHide: true });
    const timedOut = !!(r.error && /ETIMEDOUT/.test(String(r.error.code || r.error))) || (r.signal === 'SIGTERM' && r.status === null);
    return { ...r, timedOut };
  } finally { fs.closeSync(fd); }
}
function tailOf(file, bytes = 65536) { try { const st = fs.statSync(file), n = Math.min(bytes, st.size), b = Buffer.alloc(n), fd = fs.openSync(file, 'r'); try { fs.readSync(fd, b, 0, n, st.size - n); } finally { fs.closeSync(fd); } return b.toString('utf8'); } catch (e) { return ''; } }

function runSuite(file, dir, o) {
  const t0 = Date.now(), name = path.basename(file).replace(/\.test\.cjs$/, ''), tapFile = path.join(dir, 'tap-' + name + '.tap');
  const r = runChildToFile([process.execPath, '--test', '--test-reporter=tap', '--test-timeout=900000', file], o.partTimeoutMin * 60000, tapFile);
  if (r.timedOut) fs.appendFileSync(tapFile, '\n# TIMED OUT after ' + o.partTimeoutMin + ' min: stopped by the runner\n');
  const out = fs.readFileSync(tapFile, 'utf8');
  const num = (k) => { const m = new RegExp('^# ' + k + ' (\\d+)$', 'm').exec(out); return m ? Number(m[1]) : null; };
  const failed = [...out.matchAll(/^not ok \d+ - (.*)$/gm)].map((m) => m[1]);
  const skippedTests = [...out.matchAll(/^\s*ok \d+ - (.*) # SKIP(.*)$/gm)].map((m) => m[1] + ' (' + m[2].trim() + ')');
  return { file, tests: num('tests'), pass: num('pass'), fail: r.timedOut ? Math.max(1, num('fail') || 0) : num('fail'), skipped: num('skipped'), cancelled: num('cancelled'), exitCode: r.status, timedOut: r.timedOut, seconds: (Date.now() - t0) / 1000, failedTests: r.timedOut ? [...failed, 'TIMED OUT'] : failed, skippedTests };
}
function suitesList(part, list, dir, log, o) {
  log('[' + part + '] ' + (LABEL[part] || part) + ': ' + list.length + ' suites'); const suites = [];
  for (let i = 0; i < list.length; i++) {
    if (INTERRUPTED) break; const f = list[i];
    if (!fs.existsSync(path.join(APP, f))) { suites.push({ file: f, missing: true, fail: 1 }); log('  (' + (i + 1) + '/' + list.length + ') MISSING ' + f); continue; }
    log('  (' + (i + 1) + '/' + list.length + ') ' + f + ' ...'); const r = runSuite(f, dir, o); suites.push(r);
    log('      ' + (r.timedOut ? 'TIMED OUT' : r.fail === 0 && r.exitCode === 0 ? 'PASS' : 'FAIL') + '  ' + r.pass + ' passed, ' + r.fail + ' failed, ' + r.skipped + ' skipped (' + r.seconds.toFixed(1) + ' s)' + (r.failedTests.length ? '\n      failed: ' + r.failedTests.join('\n      failed: ') : '') + (r.skippedTests.length ? '\n      skipped: ' + r.skippedTests.join('\n      skipped: ') : ''));
  }
  const sum = (k) => suites.reduce((a, s) => a + (s[k] || 0), 0);
  return { ok: suites.length === list.length && suites.every((s) => !s.missing && !s.timedOut && s.fail === 0 && s.exitCode === 0), suites, tests: sum('tests'), pass: sum('pass'), fail: sum('fail'), skipped: sum('skipped') };
}
/** One Milestone 6.4 tool run (its output goes to <name>.log); judged by its exit code and, when given, by judge(). */
function toolPart(name, argv, dir, log, o, judge, limitMin, extraEnv) {
  const lim = limitMin || o.partTimeoutMin, t0 = Date.now(), logFile = path.join(dir, name + '.log'), r = runChildToFile(argv, lim * 60000, logFile, extraEnv);
  if (r.timedOut) fs.appendFileSync(logFile, '\nTIMED OUT after ' + lim + ' min: stopped by the runner\n');
  let judged = null; try { judged = judge ? judge() : null; } catch (e) { judged = { ok: false, reason: e.message }; }
  const ok = !r.timedOut && r.status === 0 && (!judge || (judged && judged.ok));
  const tail = tailOf(logFile).trim().split('\n').filter((l) => /PASS|FAIL|NOT RUN|SKIP|RESULT|=>/.test(l)).slice(-16);
  log('      ' + (r.timedOut ? 'TIMED OUT' : ok ? 'PASS' : 'FAIL') + ' ' + name + ' (exit ' + r.status + ', ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s)' + (judged && judged.reason ? ' - ' + judged.reason : '') + (tail.length ? '\n' + tail.map((l) => '        ' + l.trim().slice(0, 220)).join('\n') : ''));
  return { name, ok, exitCode: r.status, timedOut: r.timedOut, seconds: (Date.now() - t0) / 1000, limitMin: lim, judged };
}

// ---------------------------------------------------------------------------------------- isolation of the analysis (option A)
// No Milestone 6.3 file (gameplay, input, capture, simulator, desktop host, earlier tools and pages) may refer to a Milestone 6.4 analysis
// module. The marks: a browser module by its file name (hand-replay or hand-replay.js), the UMD global a browser module publishes
// (WorkbenchHandReplay), a Node-only module by its file name WITH its extension (service.cjs: 'service' alone is an ordinary word, and
// Milestone 6.3 has solver-service.js and CaptureService.cs), and the analysis folder itself: a string that is exactly "analysis" (as in
// path.join(root, 'analysis', 'service') or Path.Combine(root, "analysis", ...)) or analysis/ or analysis\ after a path boundary. A mark
// counts only as a whole word: solver-service.cjs, my-hand-replay-notes and solver-analysis/ are not references. No Milestone 6.3 code
// file contains any of these marks (tests/runner-0370m64.test.cjs checks the rule on planted files).
const M63_SUMS = 'evidence/0.37.0-m64/milestone-6.3-SHA256SUMS.txt';
const UI_WIRING = ['dashboard.html', 'tools/build.py', 'START.html'];   // the 6.3 files 6.4 changes to show the Solver Analysis section
function isolationMarks(rec, appRoot) {
  const nm = (rec && rec.newModules) || [];
  const browser = nm.filter((f) => /^src\/[^/]+\.js$/.test(f)), nodeOnly = nm.filter((f) => /^analysis\/[^/]+\.cjs$/.test(f));
  const globals = browser.flatMap((f) => { let t = ''; try { t = fs.readFileSync(path.join(appRoot, f), 'utf8'); } catch (e) { /* listed but missing: 'files present' reports it */ } return [...t.matchAll(/root\.(Workbench[A-Za-z0-9]+|EightMax[A-Za-z0-9]+)\s*=/g)].map((m) => m[1]); });
  return { names: [...new Set([...browser.map((f) => path.basename(f, '.js')), ...globals])], files: nodeOnly.map((f) => path.basename(f)), folder: 'analysis' };
}
function isolationRegexes(marks) {
  const esc = (x) => x.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&'), B = '[^A-Za-z0-9_-]';
  const word = new RegExp('(?:^|' + B + ')(' + [...marks.names.map((n) => esc(n) + '(?:\\.c?js)?'), ...marks.files.map(esc)].join('|') + ')(?=' + B + '|$)', 'm');
  const folder = new RegExp("(['\"`])(" + esc(marks.folder) + ")\\1|(?:^|[^A-Za-z0-9_.-])(" + esc(marks.folder) + "[\\\\/])", 'm');
  return { word, folder };
}
/** The Milestone 6.3 code files of a package: the 6.3 file list kept in the package, minus the pages and build script 6.4 rewires, the
 *  earlier tests and evidence records; only those present. Without the list (a damaged package): src/*.js and desktop/**\/*.cs. */
function isolationFiles(appRoot) {
  let listed = null; try { listed = fs.readFileSync(path.join(appRoot, M63_SUMS), 'utf8').split('\n').filter(Boolean).map((l) => l.slice(66).trim()); } catch (e) { listed = null; }
  if (!listed) {
    const out = [], walk = (d) => { for (const e of fs.readdirSync(path.join(appRoot, d), { withFileTypes: true })) { const p = d + '/' + e.name; if (e.isDirectory()) { if (!/^(bin|obj)$/.test(e.name)) walk(p); } else if (/\.(js|cs)$/.test(e.name)) out.push(p); } };
    for (const d of ['src', 'desktop']) if (fs.existsSync(path.join(appRoot, d))) walk(d);
    return out;
  }
  return listed.filter((f) => /\.(js|cjs|cs|ps1|cmd|py|html)$/.test(f) && !UI_WIRING.includes(f) && !f.startsWith('evidence/') && !f.startsWith('tests/') && fs.existsSync(path.join(appRoot, f)));
}
/** Every reference: 'file -> mark'. */
function isolationHits(appRoot, files, marks) {
  const { word, folder } = isolationRegexes(marks), hits = [];
  for (const f of files) {
    let t = ''; try { t = fs.readFileSync(path.join(appRoot, f), 'utf8'); } catch (e) { hits.push(f + ' -> unreadable'); continue; }
    const m = t.match(word) || t.match(folder); if (m) hits.push(f + ' -> ' + (m[1] && m[1].length > 1 ? m[1] : (m[2] || m[3] || m[0]).trim()));
  }
  return hits;
}

function startupChecks64(o) {
  const checks = [], check = (name, fn) => { try { const d = fn(); checks.push({ name, ok: true, detail: d || '' }); } catch (e) { checks.push({ name, ok: false, detail: e.message }); } };
  const must = (x, m) => { if (!x) throw new Error(m); };
  const rel = () => readJson(path.join(APP, RELEASE_FILE));
  check('Milestone 6.4 files present', () => {
    const r = rel(), need = [RELEASE_FILE, 'RUN-0370-MILESTONE6.4-TESTS.cmd', 'tools/m64-0370-tests.cjs', SOLVER_DIR + '/mwcli.exe', SOLVER_DIR + '/IDENTITY.json', SOLVER_DIR + '/README.txt',
      ...(r.newModules || []), ...(r.newTools || []), ...(r.newTests || [])];
    const miss = need.filter((f) => !fs.existsSync(path.join(APP, f))); must(!miss.length, 'missing: ' + miss.join(', ')); return need.length + ' files';
  });
  check('release record: 0.37.0 Milestone 6.4, every executable of Milestone 6.3 unchanged, gameplay never connected to a solver', () => {
    const r = rel(), r63 = readJson(path.join(APP, 'release-0370-m63.json'));
    must(r.release === '0.37.0 Milestone 6.4' && r.applicationVersionString === '0.37.0', 'release ' + r.release + ' / ' + r.applicationVersionString);
    must(r.nativeDecisionExecution === false, 'nativeDecisionExecution must stay false');
    must(Object.values(r.solverConnection || {}).every((v) => v === false), 'gameplay solver connection ' + JSON.stringify(r.solverConnection));
    const bad = []; for (const [f, v] of Object.entries(r63.executables)) { if (sha256(path.join(APP, f)) !== v.sha256) bad.push(f); }
    must(!bad.length, 'differs from Milestone 6.3: ' + bad.join(', '));
    return Object.keys(r63.executables).length + ' executables identical to Milestone 6.3; native decision execution disabled; offline analysis only';
  });
  check('bundled EightMax 5.35 solver program: SHA-256 and build id', () => {
    const f = path.join(APP, ...SOLVER_DIR.split('/'), 'mwcli.exe'), h = sha256(f); must(h === MW535, 'solvers/eightmax-5.35/mwcli.exe sha256 ' + h);
    const id = readJson(path.join(APP, ...SOLVER_DIR.split('/'), 'IDENTITY.json')); must(id.build === BUILD535 && String(id.version) === '5.35', 'IDENTITY.json ' + id.version + ' ' + id.build);
    const p = solverProgram(); if (!p) return 'sha256 ' + h.slice(0, 16) + '...; build id not run here (not Windows and EIGHTMAX_M64_MWCLI not set)';
    const r = cp.spawnSync(p.file, ['--build-id'], { encoding: 'utf8', timeout: 60000, windowsHide: true });
    must(r.status === 0 && String(r.stdout).includes('EightMaxBuild=' + BUILD535), (p.bundled ? 'bundled' : 'EIGHTMAX_M64_MWCLI') + ' program --build-id: exit ' + r.status + ' ' + String(r.stdout || r.stderr || r.error).trim().slice(0, 200));
    return 'sha256 ' + h.slice(0, 16) + '...; ' + (p.bundled ? 'bundled program' : 'EIGHTMAX_M64_MWCLI program') + ' reports EightMaxBuild=' + BUILD535;
  });
  check('pinned EightMax 5.35 chart files unchanged', () => {
    const id = readJson(path.join(APP, ...SOLVER_DIR.split('/'), 'IDENTITY.json')), files = id.bundledFiles || id.files || {}, list = Array.isArray(files) ? files : Object.entries(files).map(([p, v]) => ({ path: p, ...(typeof v === 'string' ? { sha256: v } : v) }));
    const bad = list.filter((x) => { const p = String(x.path || x.file || ''), full = path.join(APP, ...(p.startsWith('solvers/') ? p : SOLVER_DIR + '/' + p).split('/')); return !fs.existsSync(full) || sha256(full) !== x.sha256; });
    must(list.length >= 10, 'IDENTITY.json lists ' + list.length + ' files'); must(!bad.length, 'differ: ' + bad.map((x) => x.path || x.file).join(', ')); return list.length + ' files';
  });
  check('rollback: the embedded EightMax 5.1 program unchanged', () => { const h = sha256(path.join(APP, 'native', 'mwcli.exe')); must(h === MW51, 'native/mwcli.exe changed: ' + h); return 'native/mwcli.exe ' + h.slice(0, 16) + '...'; });
  check('analysis isolated from gameplay: no Milestone 6.3 file (gameplay, input, capture, simulator, desktop host, earlier tools) refers to a Milestone 6.4 analysis module', () => {
    const marks = isolationMarks(rel(), APP), files = isolationFiles(APP);
    must(marks.names.length >= 11 && marks.files.length >= 5, 'only ' + marks.names.length + ' browser module names and ' + marks.files.length + ' Node-only module files found in the release record');
    must(files.length >= 300, 'only ' + files.length + ' Milestone 6.3 files found to check (' + M63_SUMS + ' missing?)');
    const hits = isolationHits(APP, files, marks);
    must(!hits.length, hits.join('; ')); return files.length + ' Milestone 6.3 files checked against ' + (marks.names.length + marks.files.length) + ' analysis module names and the analysis folder';
  });
  for (const c of M63.startupChecks(o)) checks.push({ ...c, name: '(Milestone 6.3) ' + c.name });
  return checks;
}

function solverSuites() {
  const r = readJson(path.join(APP, RELEASE_FILE)), listed = (r.newTests || []).filter((f) => /^tests\/.*-0370m64\.test\.cjs$/.test(f));
  const found = fs.readdirSync(path.join(APP, 'tests')).filter((f) => /-0370m64\.test\.cjs$/.test(f)).map((f) => 'tests/' + f);
  return [...new Set([...listed, ...found])].sort((a, b) => (a.includes('release-') ? 1 : 0) - (b.includes('release-') ? 1 : 0) || a.localeCompare(b));
}
function solverEnv() { const p = solverProgram(); return p && !p.bundled ? { EIGHTMAX_M64_MWCLI: p.file } : {}; }

function solverPart(dir, log, o) {
  const tests = suitesList('solver', solverSuites(), dir, log, o), runs = [], node = process.execPath, env = solverEnv();
  const p = solverProgram();
  if (!p) { log('[solver] the first integration test needs the solver program: NOT RUN here (not Windows and EIGHTMAX_M64_MWCLI not set). This is not a pass.'); return { ...tests, ok: false, notRunParts: ['first integration (no solver program on this machine)'], runs }; }
  log('[solver] First integration test: recorded 8-max tournament hand, 25 bb, BB facing a raise; Workbench result vs the standalone solver ...');
  const fi = path.join(dir, 'first-integration'); fs.mkdirSync(fi, { recursive: true });
  runs.push(toolPart('first-integration', [node, path.join(APP, 'tools', 'first-integration-0370m64.cjs'), '--out', fi], dir, log, o, () => {
    const f = path.join(fi, 'first-integration.json'); if (!fs.existsSync(f)) return { ok: false, reason: 'first-integration.json not written' };
    const j = readJson(f); return { ok: j.ok === true, reason: j.summary || (j.ok ? 'identical' : 'differences: ' + JSON.stringify(j.differences || j.problems || []).slice(0, 300)) };
  }, 30, env));
  log('[solver] Recorded examples: every saved analysis re-verified (replay, decision point, legality, hashes) ...');
  runs.push(toolPart('verify-examples', [node, path.join(APP, 'tools', 'solver-analysis-0370m64.cjs'), 'verify-examples', '--out', path.join(dir, 'examples')], dir, log, o, null, 20, env));
  return { ...tests, ok: tests.ok && runs.every((x) => x.ok), runs };
}
function coveragePart(dir, log, o) {
  const out = path.join(dir, 'coverage'); fs.mkdirSync(out, { recursive: true });
  if (!solverProgram()) { log('[coverage] NOT RUN here: no solver program (not Windows and EIGHTMAX_M64_MWCLI not set). This is not a pass.'); return { ok: false, notRun: true, reason: 'no solver program on this machine' }; }
  log('[coverage] Expanded validation: formats, positions, stacks, streets, pot types, ICM; exact / approximate / unsupported ...');
  const r = toolPart('solver-coverage', [process.execPath, path.join(APP, 'tools', 'solver-coverage-0370m64.cjs'), '--out', out], dir, log, o, null, 120, solverEnv());
  return { ok: r.ok, runs: [r] };
}
function solverPerfPart(dir, log, o) {
  const out = path.join(dir, 'solver-performance'); fs.mkdirSync(out, { recursive: true });
  if (!solverProgram()) { log('[solverperf] NOT RUN here: no solver program (not Windows and EIGHTMAX_M64_MWCLI not set). This is not a pass.'); return { ok: false, notRun: true, reason: 'no solver program on this machine' }; }
  log('[solverperf] Solver performance and reliability: times, CPU, memory, repeated calculations, faults ...');
  const r = toolPart('solver-performance', [process.execPath, path.join(APP, 'tools', 'solver-perf-0370m64.cjs'), '--out', out], dir, log, o, null, 90, solverEnv());
  return { ok: r.ok, runs: [r] };
}
/** A Milestone 6.3 mode, run by the unchanged Milestone 6.3 runner with this run's options; its results folder lies inside this one. */
function m63Part(mode, dir, log, o) {
  const t0 = Date.now(); log('[6.3 ' + mode + '] tools/m63-0370-tests.cjs --mode ' + mode + ' (unchanged Milestone 6.3 test; results folder inside this one) ...');
  const argv = [process.execPath, path.join(APP, 'tools', 'm63-0370-tests.cjs'), '--mode', mode, '--out', dir, ...o.passThrough];
  const logFile = path.join(dir, 'm63-' + mode + '.log');
  const child = cp.spawn(argv[0], argv.slice(1), { cwd: APP, env: { ...childEnv(), EIGHTMAX_MOUSE_SPEED: o.mouseInfo.preset === 'custom' ? String(o.mouseInfo.maxSpeed) : o.mouseInfo.preset }, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  const fd = fs.openSync(logFile, 'w');
  return new Promise((resolve) => {
    const relay = (b) => { fs.writeSync(fd, b); process.stdout.write(b.toString('utf8').split('\n').map((l) => (l ? '   | ' + l : l)).join('\n')); };
    child.stdout.on('data', relay); child.stderr.on('data', relay);
    child.on('close', (code) => {
      fs.closeSync(fd);
      let last = null; try { last = fs.readFileSync(path.join(dir, 'last-0370m63-run.txt'), 'utf8').split(/\r?\n/).filter(Boolean); } catch (e) { /* none */ }
      let r63 = null; try { r63 = readJson(path.join(last[0], 'results.json')); } catch (e) { /* none */ }
      if (last && last[1] && fs.existsSync(last[1])) try { fs.unlinkSync(last[1]); } catch (e) { /* the folder itself is in this run's ZIP */ }
      const ok = code === 0 && !!r63 && r63.result === 'PASS';
      log('      ' + (ok ? 'PASS' : 'FAIL') + ' Milestone 6.3 ' + mode + ' (exit ' + code + ', ' + Math.round((Date.now() - t0) / 1000) + ' s)' + (r63 ? ' - result ' + r63.result + (r63.notRun && r63.notRun.length ? '; not run: ' + r63.notRun.join('; ') : '') : ' - no 6.3 results.json'));
      resolve({ ok, mode, exitCode: code, seconds: (Date.now() - t0) / 1000, folder: last ? path.relative(dir, last[0]) : null, result: r63 ? r63.result : null, notRun: r63 ? r63.notRun : null, skipped: r63 ? r63.skipped : null, timedOut: r63 ? r63.timedOut : null, parts: r63 ? Object.fromEntries(Object.entries(r63.parts).map(([k, p]) => [k, { ok: p.ok, notRun: !!p.notRun, pass: p.pass, fail: p.fail, skipped: p.skipped, reason: p.reason }])) : null });
    });
  });
}

let INTERRUPTED = false, LOG = null;
process.on('SIGINT', () => { INTERRUPTED = true; if (LOG) try { LOG('INTERRUPTED by Ctrl+C: finishing the report and the diagnostic ZIP ...'); } catch (e) { /* closing */ } });

function zipIdentity() {
  const r = rel(); return r ? { release: r.release, sha256sumsSha256: fs.existsSync(path.join(APP, 'SHA256SUMS.txt')) ? sha256(path.join(APP, 'SHA256SUMS.txt')) : null } : null;
  function rel() { try { return readJson(path.join(APP, RELEASE_FILE)); } catch (e) { return null; } }
}

async function main() {
  const o = args(); const root = o.out || defaultRoot();
  const base = path.join(root, 'Milestone0.37.0-M6.4-' + stampNow() + '-' + o.mode); let dir = base; for (let n = 2; fs.existsSync(dir); n++) dir = base + '-' + n;
  fs.mkdirSync(dir, { recursive: true });
  const relp = path.relative(APP, dir); if (!relp.startsWith('..') && !path.isAbsolute(relp)) { console.error('Refusing to write results inside the application folder: ' + dir); process.exit(2); }
  const p = solverProgram();
  const res = { format: 'eightmax-0370m64-test-results', version: 1, release: '0.37.0 Milestone 6.4', mode: o.mode, started: new Date().toISOString(), app: APP, package: zipIdentity(), platform: process.platform + ' ' + os.release() + ' ' + process.arch, node: process.version, cpus: os.cpus().length, cpu: (os.cpus()[0] || {}).model, memoryGiB: +(os.totalmem() / 2 ** 30).toFixed(1), mouseSpeed: o.mouseInfo, solver: { version: '5.35', build: BUILD535, program: p ? p.file : null, bundled: p ? p.bundled : null }, options: { tables: o.tables, minutes: o.minutes, tableFormat: o.tableFormat, partTimeoutMin: o.partTimeoutMin, displayTarget: o.displayTarget }, parts: {}, gtoClaim: false };
  fs.writeFileSync(path.join(dir, 'environment.txt'), ['application ' + APP, 'package ' + JSON.stringify(res.package), 'platform ' + res.platform, 'node ' + process.execPath + ' ' + process.version, 'cpus ' + res.cpus + ' (' + res.cpu + ')', 'memory ' + res.memoryGiB + ' GiB', 'mode ' + o.mode, 'solver EightMax 5.35 build ' + BUILD535 + ' program ' + (p ? p.file : 'none on this machine'), 'mouse speed ' + o.mouseInfo.name + ' ' + o.mouseInfo.maxSpeed + ' px/s (simulator test operations only)', ''].join('\r\n'));
  const log = LOG = (t) => { process.stdout.write(t + '\n'); fs.appendFileSync(path.join(dir, 'progress.log'), new Date().toISOString() + ' ' + t + '\n'); };
  log('EightMax Test Workbench 0.37.0 Milestone 6.4 tests (' + o.mode + '); results: ' + dir);
  let runnerError = null;
  try {
    for (const part of MODES[o.mode]) {
      if (INTERRUPTED) { res.parts[part] = { ok: false, notRun: true, reason: 'interrupted before this part' }; continue; }
      if (part === 'startup') { log('[startup] Startup verification (Milestone 6.4 and 6.3) ...'); const c = startupChecks64(o); res.parts.startup = { ok: c.every((x) => x.ok), checks: c }; for (const x of c) log('  ' + (x.ok ? 'PASS ' : 'FAIL ') + x.name + (x.detail ? ' - ' + x.detail : '')); }
      else if (part === 'solver') res.parts.solver = solverPart(dir, log, o);
      else if (part === 'coverage') res.parts.coverage = coveragePart(dir, log, o);
      else if (part === 'solverperf') res.parts.solverperf = solverPerfPart(dir, log, o);
      else if (part === 'release64') res.parts.release64 = suitesList('release64', RELEASE_TESTS_64, dir, log, o);
      else if (part.startsWith('m63:')) res.parts[part] = await m63Part(part.slice(4), dir, log, o);
    }
  } catch (e) { runnerError = e.stack || String(e); log('RUNNER ERROR: ' + runnerError); }
  res.finished = new Date().toISOString(); res.runnerError = runnerError; res.interrupted = INTERRUPTED;
  res.result = runnerError ? 'ERROR' : INTERRUPTED ? 'INTERRUPTED' : Object.values(res.parts).every((x) => x.ok) ? 'PASS' : 'FAIL';
  res.notRun = Object.entries(res.parts).flatMap(([k, x]) => [...(x.notRun === true ? [k + ': ' + x.reason] : []), ...(x.notRunParts || []).map((n) => k + ': ' + n), ...(Array.isArray(x.notRun) ? x.notRun.map((n) => k + ' -> ' + n) : [])]);
  res.skipped = Object.entries(res.parts).flatMap(([k, x]) => [...(x.suites || []).flatMap((s) => (s.skippedTests || []).map((t) => s.file + ': ' + t)), ...((x.skipped && Array.isArray(x.skipped)) ? x.skipped.map((s) => k + ' -> ' + s) : [])]);
  fs.writeFileSync(path.join(dir, 'results.json'), JSON.stringify(res, null, 1) + '\n');
  const lines = ['EightMax Test Workbench 0.37.0 Milestone 6.4 - test results (' + o.mode + ')', '', 'RESULT: ' + res.result, 'Package: ' + JSON.stringify(res.package), 'Solver: EightMax 5.35 build ' + BUILD535 + ' (' + (p ? p.file : 'no solver program on this machine') + ')', 'Machine: ' + res.platform + ', ' + res.cpus + ' logical processors (' + res.cpu + '), ' + res.memoryGiB + ' GiB', ''];
  if (res.notRun.length) lines.push('NOT RUN (not a pass): ' + res.notRun.join('; '), '');
  for (const [k, x] of Object.entries(res.parts)) {
    if (x.notRun === true) { lines.push(k + ': NOT RUN (' + x.reason + ')', ''); continue; }
    if (k === 'startup') { lines.push('Startup verification: ' + (x.ok ? 'PASS' : 'FAIL')); for (const c of x.checks) lines.push('  ' + (c.ok ? 'PASS ' : 'FAIL ') + c.name + (c.ok ? '' : ': ' + c.detail)); }
    else if (k.startsWith('m63:')) { lines.push('Milestone 6.3 ' + k.slice(4) + ' (unchanged 6.3 runner): ' + (x.ok ? 'PASS' : 'FAIL') + ' - result ' + x.result + ', folder ' + x.folder); for (const [pk, pv] of Object.entries(x.parts || {})) lines.push('  ' + pk + ': ' + (pv.notRun ? 'NOT RUN (' + pv.reason + ')' : (pv.ok ? 'PASS' : 'FAIL') + (pv.pass != null ? ' - ' + pv.pass + ' passed, ' + pv.fail + ' failed, ' + pv.skipped + ' skipped' : ''))); }
    else { if (x.suites) { lines.push((LABEL[k] || k) + ': ' + (x.ok ? 'PASS' : 'FAIL') + ' - ' + x.pass + ' passed, ' + x.fail + ' failed, ' + x.skipped + ' skipped in ' + x.suites.length + ' suites'); for (const s of x.suites.filter((y) => y.missing || y.fail || y.exitCode || y.timedOut)) lines.push('  FAIL ' + s.file + (s.missing ? ' (missing)' : s.timedOut ? ' (TIMED OUT)' : ': ' + (s.failedTests || []).join('; '))); } else lines.push(k + ': ' + (x.ok ? 'PASS' : 'FAIL')); for (const r of x.runs || []) lines.push('  ' + (r.timedOut ? 'TIMED OUT ' : r.ok ? 'PASS ' : 'FAIL ') + r.name + ' (exit ' + r.exitCode + ', ' + Math.round(r.seconds) + ' s)' + (r.judged && r.judged.reason ? ': ' + r.judged.reason : '')); }
    lines.push('');
  }
  if (res.skipped.length) lines.push('Skipped tests (not passed):', ...res.skipped.map((s) => '  ' + s), '');
  if (runnerError) lines.push('The test runner itself failed: ' + runnerError.split('\n')[0], '');
  if (INTERRUPTED) lines.push('The run was INTERRUPTED (Ctrl+C). Parts after the interruption did not run; nothing here is a pass for them.', '');
  lines.push('Solver analysis is offline: recorded hands are replayed and analysed; nothing is sent to a table and gameplay never uses a solver.', 'No percentage of GTO is stated; solver results are labelled with their source (native calculation, precomputed strategy or approximation).', 'Results folder:', '  ' + dir);
  fs.writeFileSync(path.join(dir, 'SUMMARY.txt'), lines.join('\r\n') + '\r\n');
  const zip = dir + '.zip'; try { const z = M63.writeZipTree(zip, dir); log('Diagnostic ZIP: ' + zip + ' (' + z.files + ' files' + (z.omitted ? '; ' + z.omitted + ' too large, named in ZIP-OMITTED.txt' : '') + ')'); } catch (e) { log('The diagnostic ZIP could not be written: ' + e.message); }
  fs.writeFileSync(path.join(root, 'last-0370m64-run.txt'), dir + '\r\n' + zip + '\r\n' + res.result + '\r\n');
  log('RESULT: ' + res.result + (res.notRun.length ? ' (not run here: ' + res.notRun.join('; ') + ')' : ''));
  process.exit(res.result === 'PASS' ? 0 : res.result === 'FAIL' ? 1 : 2);
}

if (require.main === module) main().catch((e) => { console.error(e.stack || e); process.exit(2); });
// HARNESS_NODE_FLAGS: the Milestone 6.3 harness flags, which this runner uses for every harness it starts (through the 6.3 parts); the
// release workflow reads them from here to start a sustained harness the same way
module.exports = { MODES, M63_MODES, RELEASE_FILE, RELEASE_TESTS_64, MW51, MW535, BUILD535, SOLVER_DIR, HARNESS_NODE_FLAGS: M63.HARNESS_NODE_FLAGS, startupChecks64, solverSuites, solverProgram,
  isolationMarks, isolationRegexes, isolationFiles, isolationHits };
