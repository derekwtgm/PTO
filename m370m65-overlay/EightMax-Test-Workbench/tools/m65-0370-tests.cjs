'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.5 - the test runner behind RUN-0370-MILESTONE6.5-TESTS.cmd (also runs on Linux for CI).
 * It brings together the tests of Milestone 6.5 that need the target PC's hardware, and runs every Milestone 6.4 mode unchanged.
 * It needs only the bundled Node.js (runtime\node\node.exe on Windows): no Python, no other runtime, nothing installed.
 *
 *   node tools/m65-0370-tests.cjs --mode <mode> [--out <results root>] [--engine-folder DIR [--engine-trust FILE]] [--part-timeout-min 45]
 *        [any Milestone 6.4 option: --mouse-speed, --speed, --tables, --minutes, --table-format, --display-target]
 *
 *   startup     Milestone 6.5 checks (files, release record, every executable identical to Milestone 6.4, the engine folders and the trust
 *               store, the launchers use only the bundled Node.js, the Python status - never required), then the Milestone 6.4 startup
 *   suites      every Milestone 6.5 test suite (tests/*-0370m65.test.cjs), the release test last
 *   engines     the engine manager on this computer, in a data folder of its own inside the results folder (the operator's selection is
 *               never touched): list, verify every engine, select each usable engine, rollback; install DIR when --engine-folder is given
 *   threads     thread sweep 1, 2, 4, 6, 8, 12, 16, 24 threads (package M tool)            - TODO-MERGE, see TOOLS below
 *   gpu         GPU equity benchmark CPU / CUDA / OpenCL with agreement checks (package M) - TODO-MERGE
 *   endurance8  8-hour endurance with resource sampling and fault injection (package E)   - TODO-MERGE
 *   ui4k        the Milestone 6.4 4K display check (6.4 mode display at 3840x2160 @ 125 %); the 6.5 Solver Analysis panel at 4K is
 *               package U's check (TODO-MERGE: not in this package yet)
 *   m64:<mode>  a Milestone 6.4 mode, run by the unchanged runner tools/m64-0370-tests.cjs (its results folder lies inside this one)
 *   all         startup, suites, engines, then Milestone 6.4 "all"
 * The standalone solver checks (EightMax 5.36 and 5.35 alone, no Node.js) are run by RUN-0370-MILESTONE6.5-TESTS.cmd itself (choice S).
 *
 * Results folder: Milestone0.37.0-M6.5-<date>-<time>-<mode> (never inside the application folder): SUMMARY.txt, results.json,
 * progress.log and a diagnostic ZIP. NOT RUN, TIMED OUT, SKIPPED and INTERRUPTED are never a pass; a part whose tool another
 * package has not delivered yet is NOT RUN with the label TODO-MERGE.
 * Exit codes: 0 PASS, 1 FAIL (or something NOT RUN), 2 runner error, interrupted or refused setting.
 * This runner starts processes (the bundled Node.js with a test or a tool, nothing else, never through a shell); solver engines are
 * started only by the tools it runs, through analysis/mwcli-bridge.cjs. */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), cp = require('node:child_process'), crypto = require('node:crypto');

const APP = path.resolve(__dirname, '..');
const RELEASE_FILE = 'release-0370-m65.json', PREVIOUS_RELEASE = 'release-0370-m64.json';
const MW51 = 'b3e675bfe2ae231e7d637de07886af6b511905d5225db96fe12ce2c3ccab2f72';
// the tools of other Milestone 6.5 packages this runner calls. todoMerge: the tool was still being written when this runner was made;
// its arguments are the ones the design names and must be confirmed when the tool is merged. A missing tool is NOT RUN, never a pass.
const TOOLS = Object.freeze({
  threads: { tool: 'tools/thread-sweep-0370m65.cjs', pkg: 'M', args: ['--threads', '1,2,4,6,8,12,16,24'], limitMin: 360, todoMerge: false, what: 'thread sweep 1 to 24 threads' },
  gpu: { tool: 'tools/gpu-bench-0370m65.cjs', pkg: 'M', args: [], limitMin: 120, todoMerge: false, what: 'GPU equity benchmark (CPU, CUDA, OpenCL)' },
  endurance8: { tool: 'tools/endurance-0370m65.cjs', pkg: 'E', args: ['--hours', '8'], limitMin: 9 * 60, todoMerge: true, what: '8-hour endurance' },
});
// other Milestone 6.5 tools named in the PC instructions (packages P and Q); this runner does not call them
const OTHER_TODO_MERGE = Object.freeze(['tools/strategy-store-0370m65.cjs (P)', 'tools/convergence-0370m65.cjs (Q)', 'tools/reference-games-0370m65.cjs (Q)']);
const ENGINE_TOOLS = Object.freeze(['tools/engine-manager-0370m65.cjs', 'tools/engine-manifest-0370m65.cjs', 'tools/trusted-engines-0370m65.cjs']);
const M64_MODES = ['startup', 'solver', 'coverage', 'solverperf', 'regression', 'safety', 'state', 'faults', 'performance', 'targeted', 'windows', 'sustained', 'memory', 'memory1', 'heavy', 'capacity', 'endurance', 'display', 'all'];
const MODES = { startup: ['startup', 'm64:startup'], suites: ['suites'], engines: ['engines'], threads: ['threads'], gpu: ['gpu'], endurance8: ['endurance8'],
  ui4k: ['m64:display', 'ui65'], all: ['startup', 'suites', 'engines', 'm64:all'] };
for (const m of M64_MODES) MODES['m64:' + m] = ['m64:' + m];
const LAUNCHERS = ['RUN-0370-MILESTONE6.5-TESTS.cmd', 'ENGINES.cmd', 'RUN-0370-MILESTONE6.4-TESTS.cmd', 'RUN-SOLVER-ANALYSIS.cmd', 'STANDALONE-SOLVER-CHECK.cmd'];

function args(argv) {
  const a = argv.slice(), o = { mode: 'all', out: null, engineFolder: null, engineTrust: null, partTimeoutMin: 45, passThrough: [] };
  for (let i = 0; i < a.length; i++) {
    const k = a[i], v = () => { const x = a[++i]; if (x === undefined) throw new Error(k + ' needs a value'); return x; };
    if (k === '--mode') o.mode = v(); else if (k === '--out') o.out = path.resolve(v());
    else if (k === '--engine-folder') o.engineFolder = path.resolve(v()); else if (k === '--engine-trust') o.engineTrust = path.resolve(v());
    else if (k === '--part-timeout-min') { o.partTimeoutMin = Number(v()); o.passThrough.push(k, String(o.partTimeoutMin)); }
    else if (['--mouse-speed', '--speed', '--tables', '--minutes', '--table-format', '--display-target'].includes(k)) o.passThrough.push(k, v());
    else throw new Error('Unknown option ' + k);
  }
  if (!MODES[o.mode]) throw new Error('Unknown mode ' + o.mode + ' (' + Object.keys(MODES).join(', ') + ')');
  if (!(o.partTimeoutMin >= 1)) throw new Error('--part-timeout-min must be 1 or more');
  // the launcher passes a typed folder in EIGHTMAX_M65_ENGINE_FOLDER (never expanded on a command line)
  if (!o.engineFolder && process.env.EIGHTMAX_M65_ENGINE_FOLDER && process.env.EIGHTMAX_M65_ENGINE_FOLDER.trim()) o.engineFolder = path.resolve(process.env.EIGHTMAX_M65_ENGINE_FOLDER.trim().replace(/^"|"$/g, ''));
  if (o.engineTrust && !o.engineFolder) throw new Error('--engine-trust needs --engine-folder');
  return o;
}
function stampNow() { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()); }
function defaultRoot() { return process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'EightMax-Test-Workbench', 'TestResults') : path.join(os.tmpdir(), 'EightMax-Test-Workbench', 'TestResults'); }
function childEnv(extra) { const e = { ...process.env, NODE_OPTIONS: '', ...(extra || {}) }; delete e.NODE_TEST_CONTEXT; return e; }
const sha256 = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, ''));
const exists = (rel) => fs.existsSync(path.join(APP, ...rel.split('/')));

function runChildToFile(argv, timeoutMs, file, extraEnv) {
  const fd = fs.openSync(file, 'w');
  try {
    const r = cp.spawnSync(argv[0], argv.slice(1), { cwd: APP, stdio: ['ignore', fd, fd], env: childEnv(extraEnv), timeout: timeoutMs, killSignal: 'SIGTERM', windowsHide: true, shell: false });
    return { status: r.status, error: r.error ? String(r.error.message || r.error) : null, timedOut: !!(r.error && /ETIMEDOUT/.test(String(r.error.code || r.error))) || (r.signal === 'SIGTERM' && r.status === null) };
  } finally { fs.closeSync(fd); }
}
function tailOf(file, bytes = 65536) { try { const st = fs.statSync(file), n = Math.min(bytes, st.size), b = Buffer.alloc(n), fd = fs.openSync(file, 'r'); try { fs.readSync(fd, b, 0, n, st.size - n); } finally { fs.closeSync(fd); } return b.toString('utf8'); } catch (e) { return ''; } }

// ------------------------------------------------------------------------------------------------------------------------ parts
/** The Python status: informational only. No test of this package needs Python (the standalone run uses the committed reference). */
function pythonStatus() {
  const SR = require('./standalone-run-0370m64.cjs');
  const runner = (file, argv, _o, _e, timeoutMs) => { const r = cp.spawnSync(file, argv, { shell: false, windowsHide: true, timeout: timeoutMs, stdio: ['ignore', 'pipe', 'pipe'] }); return { status: r.status, error: r.error ? String(r.error.message || r.error) : null, stdout: r.stdout || Buffer.alloc(0), stderr: r.stderr ? r.stderr.toString('utf8') : '' }; };
  const f = SR.findPython({}, runner);
  return f.missing || f.unusable ? (f.missing || f.unusable) + ' - not needed: every test here runs with the bundled Node.js only' : 'Python found (' + f.name + ', ' + f.version + ') - not used: every test here runs with the bundled Node.js only';
}
/** Every launcher (every .cmd of the application folder; LAUNCHERS must exist) runs the bundled Node.js only (runtime\node\node.exe) or no runtime at all; none starts Python or a node from PATH. */
function launcherRuntimeProblems(root) {
  const bad = [], all = fs.readdirSync(root).filter((f) => /\.cmd$/i.test(f));
  for (const f of [...new Set([...LAUNCHERS, ...all])].sort()) {
    const p = path.join(root, f); if (!fs.existsSync(p)) { bad.push(f + ': missing'); continue; }
    const t = fs.readFileSync(p, 'latin1').split(/\r?\n/).filter((l) => !/^\s*(rem\b|::|echo\b)/i.test(l)).join('\n');
    if (/(^|[\s"'(&|])(py|python3?|pythonw)(\.exe)?([\s"')&|]|$)/im.test(t)) bad.push(f + ': starts Python');
    // the program of every command (line start, after & | ( do, without call / @): a node that is not the bundled one is refused, and a
    // node.exe path must end in runtime\\node\\node.exe ("%EM_NODE%" is set to that path in the launcher itself)
    for (const cmd of t.split(/\r?\n|&&?|\|\|?|\(|\bdo\b/i)) {
      const c = cmd.trim().replace(/^@/, '').replace(/^call\s+/i, ''), m = /^("([^"]*)"|[^\s]+)/.exec(c); if (!m) continue;
      const prog = (m[2] !== undefined ? m[2] : m[1]), base = prog.split(/[\\/]/).pop();
      if (/^node(\.exe)?$/i.test(base) && !/(^|\\|%|~dp0)runtime\\node\\node\.exe$/i.test(prog)) bad.push(f + ': starts ' + prog);
    }
    for (const m of t.matchAll(/set\s+"?([A-Z_]+)=([^"\r\n]*node\.exe)"?/gi)) if (!/(^|\\|%|~dp0)runtime\\node\\node\.exe$/i.test(m[2])) bad.push(f + ': ' + m[1] + ' names ' + m[2]);
  }
  return bad;
}
function startupChecks(o) {
  const checks = [], check = (name, fn) => { try { const d = fn(); checks.push({ name, ok: true, detail: d || '' }); } catch (e) { checks.push({ name, ok: false, detail: e.message }); } };
  const must = (x, m) => { if (!x) throw new Error(m); };
  check('Milestone 6.5 files present', () => {
    const need = [RELEASE_FILE, 'RUN-0370-MILESTONE6.5-TESTS.cmd', 'READ-ME-MILESTONE-0.37.0-M6.5-TESTS.txt', 'tools/m65-0370-tests.cjs', 'ENGINES.cmd', ...ENGINE_TOOLS, 'analysis/engine-manager.cjs',
      'solvers/TRUSTED-ENGINES.json', 'evidence/RELOCATED-PATHS-0370m65.json', 'evidence/0.37.0-m65/milestone-6.4-SHA256SUMS.txt', 'runtime/node/node.exe'];
    const miss = need.filter((f) => !exists(f)); must(!miss.length, 'missing: ' + miss.join(', ')); return need.length + ' files';
  });
  check('release record: 0.37.0 Milestone 6.5; every executable identical to Milestone 6.4; gameplay never connected to a solver', () => {
    const r = readJson(path.join(APP, RELEASE_FILE)), prev = readJson(path.join(APP, PREVIOUS_RELEASE));
    must(r.release === '0.37.0 Milestone 6.5' && r.applicationVersionString === '0.37.0', 'release ' + r.release + ' / ' + r.applicationVersionString);
    must(r.nativeDecisionExecution === false && Object.values(r.solverConnection || {}).every((v) => v === false), 'solver connection ' + JSON.stringify(r.solverConnection));
    must(r.offlineSolverAnalysis && r.offlineSolverAnalysis.gtoClaim === false, 'gtoClaim must be false');
    const bad = Object.entries(prev.executables).filter(([f, v]) => sha256(path.join(APP, f)) !== v.sha256).map(([f]) => f);
    must(!bad.length, 'differs from Milestone 6.4: ' + bad.join(', ')); must(sha256(path.join(APP, 'native', 'mwcli.exe')) === MW51, 'native/mwcli.exe (EightMax 5.1) changed');
    return Object.keys(prev.executables).length + ' executables identical to Milestone 6.4; offline analysis only';
  });
  check('the launchers need only the bundled Node.js (no Python, no other runtime)', () => {
    const bad = launcherRuntimeProblems(APP); must(!bad.length, bad.join('; '));
    const own = process.platform === 'win32' ? path.resolve(process.execPath).toLowerCase() === path.join(APP, 'runtime', 'node', 'node.exe').toLowerCase() : null;
    return fs.readdirSync(APP).filter((f) => /\.cmd$/i.test(f)).length + ' launchers checked' + (own === null ? '' : own ? '; this run uses the bundled runtime\\node\\node.exe' : '; NOTE this run was started with ' + process.execPath);
  });
  check('Python (informational: never required)', () => pythonStatus());
  check('the ZIP limits: every file path at most 120 characters with the top folder, every file under 100 MiB', () => {
    const lines = fs.readFileSync(path.join(APP, 'SHA256SUMS.txt'), 'utf8').split('\n').filter(Boolean).map((l) => l.slice(66));
    const long = lines.filter((f) => ('EightMax-Test-Workbench/' + f).length > 120), big = lines.filter((f) => exists(f) && fs.statSync(path.join(APP, f)).size >= 100 * 1024 * 1024);
    must(!long.length && !big.length, (long.length ? long.length + ' paths too long (' + long[0] + ')' : '') + (big.length ? ' ' + big.length + ' files of 100 MiB or more (' + big[0] + ')' : ''));
    return lines.length + ' files';
  });
  return checks;
}

function runSuite(file, dir, o) {
  const t0 = Date.now(), name = path.basename(file).replace(/\.test\.cjs$/, ''), tapFile = path.join(dir, 'tap-' + name + '.tap');
  const r = runChildToFile([process.execPath, '--test', '--test-reporter=tap', '--test-timeout=900000', file], o.partTimeoutMin * 60000, tapFile);
  if (r.timedOut) fs.appendFileSync(tapFile, '\n# TIMED OUT after ' + o.partTimeoutMin + ' min: stopped by the runner\n');
  const out = fs.readFileSync(tapFile, 'utf8'), num = (k) => { const m = new RegExp('^# ' + k + ' (\\d+)$', 'm').exec(out); return m ? Number(m[1]) : null; };
  const failed = [...out.matchAll(/^not ok \d+ - (.*)$/gm)].map((m) => m[1]), skippedTests = [...out.matchAll(/^\s*ok \d+ - (.*) # SKIP(.*)$/gm)].map((m) => m[1] + ' (' + m[2].trim() + ')');
  return { file, tests: num('tests'), pass: num('pass'), fail: r.timedOut ? Math.max(1, num('fail') || 0) : num('fail'), skipped: num('skipped'), exitCode: r.status, timedOut: r.timedOut, seconds: (Date.now() - t0) / 1000, failedTests: r.timedOut ? [...failed, 'TIMED OUT'] : failed, skippedTests };
}
function suites65(root) {
  const found = fs.readdirSync(path.join(root, 'tests')).filter((f) => /-0370m65\.test\.cjs$/.test(f)).map((f) => 'tests/' + f);
  return found.sort((a, b) => (a.includes('release-') ? 1 : 0) - (b.includes('release-') ? 1 : 0) || a.localeCompare(b));
}
function suitesPart(dir, log, o) {
  const list = suites65(APP), suites = []; log('[suites] Milestone 6.5 test suites: ' + list.length);
  for (let i = 0; i < list.length && !INTERRUPTED; i++) {
    log('  (' + (i + 1) + '/' + list.length + ') ' + list[i] + ' ...'); const r = runSuite(list[i], dir, o); suites.push(r);
    log('      ' + (r.timedOut ? 'TIMED OUT' : r.fail === 0 && r.exitCode === 0 ? 'PASS' : 'FAIL') + '  ' + r.pass + ' passed, ' + r.fail + ' failed, ' + r.skipped + ' skipped (' + r.seconds.toFixed(1) + ' s)' + (r.failedTests.length ? '\n      failed: ' + r.failedTests.join('\n      failed: ') : '') + (r.skippedTests.length ? '\n      skipped: ' + r.skippedTests.join('\n      skipped: ') : ''));
  }
  const sum = (k) => suites.reduce((a, s) => a + (s[k] || 0), 0);
  return { ok: suites.length === list.length && list.length > 0 && suites.every((s) => !s.timedOut && s.fail === 0 && s.exitCode === 0), suites, tests: sum('tests'), pass: sum('pass'), fail: sum('fail'), skipped: sum('skipped') };
}

/** One engine-manager command (the shipped CLI, bundled Node.js) with its own data folder; returns the parsed --json document. */
function em(verbArgs, dataDir, dir, name, o) {
  const f = path.join(dir, 'engines-' + name + '.json');
  const r = runChildToFile([process.execPath, path.join(APP, 'tools', 'engine-manager-0370m65.cjs'), ...verbArgs, '--json', '--data-dir', dataDir], Math.min(o.partTimeoutMin, 15) * 60000, f);
  let doc = null; try { doc = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { doc = null; }
  return { exitCode: r.status, timedOut: r.timedOut, doc, file: path.basename(f) };
}
function enginesPart(dir, log, o) {
  const data = path.join(dir, 'engine-data'); fs.mkdirSync(data, { recursive: true });
  const steps = [], step = (name, ok, detail, notRun) => { steps.push({ name, ok: !!ok, notRun: !!notRun, detail }); log('  ' + (notRun ? 'NOT RUN ' : ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' - ' + detail : '')); };
  log('[engines] engine manager on this computer (data folder ' + data + '; the operator selection is not touched) ...');
  const list = em(['list'], data, dir, 'list', o), engines = (list.doc && list.doc.engines) || [];
  step('list', list.exitCode === 0 && engines.length > 0, engines.map((x) => x.engineId + (x.usable ? ' usable' : ' REJECTED ' + x.code)).join('; ') || 'no list');
  const shipped = engines.filter((x) => x.origin === 'package');
  const ver = em(['verify'], data, dir, 'verify', o), vdoc = ver.doc || {};
  const unusable = shipped.filter((x) => !x.usable);
  step('verify every shipped engine', ver.exitCode === 0 && shipped.length >= 2 && !unusable.length, unusable.length ? unusable.map((x) => x.engineId + ': ' + x.code + ' ' + x.reason).join('; ') : shipped.length + ' shipped engines usable' + (vdoc.ok === false ? ' (verify reported a problem)' : ''));
  const usable = engines.filter((x) => x.usable).map((x) => x.engineId);
  if (usable.length < 2) step('select and rollback', false, 'needs two usable engines; usable here: ' + (usable.join(', ') || 'none') + (process.platform === 'win32' ? '' : ' (the shipped engines are Windows programs)'), process.platform !== 'win32');
  else {
    for (const id of usable) { const s = em(['select', id], data, dir, 'select-' + id, o), l = em(['list'], data, dir, 'list-after-' + id, o), sel = l.doc && l.doc.selection && l.doc.selection.selected; step('select ' + id, s.exitCode === 0 && sel === id, 'selected ' + sel); }
    const before = em(['list'], data, dir, 'list-before-rollback', o).doc.selection, rb = em(['rollback'], data, dir, 'rollback', o), after = em(['list'], data, dir, 'list-after-rollback', o).doc.selection;
    step('rollback to the previous engine', rb.exitCode === 0 && after.selected === before.previous, before.selected + ' -> ' + after.selected + ' (previous was ' + before.previous + ')');
  }
  const inPackage = ['engine-selection.json', 'TRUSTED-ENGINES.user.json'].filter((n) => fs.existsSync(path.join(APP, n)) || fs.existsSync(path.join(APP, 'solvers', n)));
  step('the selection is kept outside the application folder', !inPackage.length, inPackage.length ? 'found in the package: ' + inPackage.join(', ') : 'selection file ' + ((list.doc && list.doc.selectionFile) || '?'));
  if (!o.engineFolder) step('install an engine folder', false, 'no --engine-folder given (on the PC: the extracted EightMax 5.36 release folder; TODO-MERGE: package S names its TRUSTED-ENGINES-ADDITION.json)', true);
  else {
    const trust = o.engineTrust || path.join(o.engineFolder, 'TRUSTED-ENGINES-ADDITION.json');
    if (!fs.existsSync(trust)) step('install ' + o.engineFolder, false, 'no trust file ' + trust);
    else {
      const ins = em(['install', o.engineFolder, '--trust', trust, '--to', 'user'], data, dir, 'install', o), id = ins.doc && (ins.doc.engineId || (ins.doc.engine && ins.doc.engine.engineId));
      step('install ' + path.basename(o.engineFolder) + ' (to the user engine folder of this run)', ins.exitCode === 0, id ? 'installed ' + id : 'exit ' + ins.exitCode);
      if (ins.exitCode === 0 && id) {
        const v = em(['verify', id], data, dir, 'verify-installed', o); step('verify the installed engine', v.exitCode === 0, id);
        const s = em(['select', id], data, dir, 'select-installed', o), rb = em(['rollback'], data, dir, 'rollback-installed', o), sel = em(['list'], data, dir, 'list-final', o).doc.selection;
        step('select the installed engine, then roll back', s.exitCode === 0 && rb.exitCode === 0 && sel.selected !== id, 'now ' + sel.selected);
      }
    }
  }
  // a NOT RUN step (no engine folder given; select/rollback where the shipped engines cannot run) keeps the part from passing, but the
  // part is then reported as NOT RUN, not as FAIL, when every step that ran passed (review finding R-8)
  const notRunParts = steps.filter((s) => s.notRun).map((s) => s.name + ': ' + s.detail), ran = steps.filter((s) => !s.notRun);
  return { ok: steps.every((s) => s.ok), ranOk: ran.length > 0 && ran.every((s) => s.ok), steps, notRunParts };
}

/** A part run by a tool of another Milestone 6.5 package (TOOLS): NOT RUN with TODO-MERGE while the tool is not in this package. */
function toolPart(key, dir, log, o) {
  const t = TOOLS[key]; log('[' + key + '] ' + t.what + ' (' + t.tool + ', package ' + t.pkg + ') ...');
  if (!exists(t.tool)) { const reason = 'TODO-MERGE: ' + t.tool + ' (package ' + t.pkg + ') is not in this package yet'; log('      NOT RUN - ' + reason + '. This is not a pass.'); return { ok: false, notRun: true, reason, todoMerge: true }; }
  const out = path.join(dir, key); fs.mkdirSync(out, { recursive: true });
  const t0 = Date.now(), logFile = path.join(dir, key + '.log'), r = runChildToFile([process.execPath, path.join(APP, ...t.tool.split('/')), ...t.args, '--out', out], t.limitMin * 60000, logFile);
  if (r.timedOut) fs.appendFileSync(logFile, '\nTIMED OUT after ' + t.limitMin + ' min: stopped by the runner\n');
  const ok = !r.timedOut && r.status === 0, tail = tailOf(logFile).trim().split('\n').slice(-12);
  log('      ' + (r.timedOut ? 'TIMED OUT' : ok ? 'PASS' : 'FAIL') + ' (exit ' + r.status + ', ' + Math.round((Date.now() - t0) / 1000) + ' s)' + (tail.length ? '\n' + tail.map((l) => '        ' + l.trim().slice(0, 220)).join('\n') : ''));
  return { ok, exitCode: r.status, timedOut: r.timedOut, seconds: (Date.now() - t0) / 1000, argsToConfirm: t.todoMerge ? t.args : [] };
}
function ui65Part(log) {
  const reason = 'TODO-MERGE: the Milestone 6.5 Solver Analysis panel check at 3840 x 2160 @ 125 % is package U\'s and is not in this package yet';
  log('[ui65] NOT RUN - ' + reason + '. This is not a pass.'); return { ok: false, notRun: true, reason, todoMerge: true };
}
/** A Milestone 6.4 mode, run by the unchanged Milestone 6.4 runner; its results folder lies inside this one. */
function m64Part(mode, dir, log, o) {
  const t0 = Date.now(); log('[6.4 ' + mode + '] tools/m64-0370-tests.cjs --mode ' + mode + ' (unchanged Milestone 6.4 runner) ...');
  const argv = [process.execPath, path.join(APP, 'tools', 'm64-0370-tests.cjs'), '--mode', mode, '--out', dir, ...o.passThrough, ...(mode === 'display' && !o.passThrough.includes('--display-target') ? ['--display-target', '3840x2160@125'] : [])];
  const logFile = path.join(dir, 'm64-' + mode + '.log');
  return new Promise((resolve) => {
    const child = cp.spawn(argv[0], argv.slice(1), { cwd: APP, env: childEnv(), stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, shell: false }), fd = fs.openSync(logFile, 'w');
    const relay = (b) => { fs.writeSync(fd, b); process.stdout.write(b.toString('utf8').split('\n').map((l) => (l ? '   | ' + l : l)).join('\n')); };
    child.stdout.on('data', relay); child.stderr.on('data', relay);
    child.on('close', (code) => {
      fs.closeSync(fd);
      let last = null, r64 = null; try { last = fs.readFileSync(path.join(dir, 'last-0370m64-run.txt'), 'utf8').split(/\r?\n/).filter(Boolean); r64 = readJson(path.join(last[0], 'results.json')); } catch (e) { /* none */ }
      if (last && last[1] && fs.existsSync(last[1])) try { fs.unlinkSync(last[1]); } catch (e) { /* its folder is in this run's ZIP */ }
      const ok = code === 0 && !!r64 && r64.result === 'PASS';
      log('      ' + (ok ? 'PASS' : 'FAIL') + ' Milestone 6.4 ' + mode + ' (exit ' + code + ', ' + Math.round((Date.now() - t0) / 1000) + ' s)' + (r64 ? ' - result ' + r64.result + (r64.notRun && r64.notRun.length ? '; not run: ' + r64.notRun.join('; ') : '') : ' - no 6.4 results.json'));
      resolve({ ok, mode, exitCode: code, seconds: (Date.now() - t0) / 1000, folder: last ? path.relative(dir, last[0]) : null, result: r64 ? r64.result : null, notRun: r64 ? r64.notRun : null });
    });
  });
}

/** The RESULT line: PASS only for the parts that ran; SKIPPED tests and NOT RUN items are counted next to it, never as passes. */
function resultLine(res) {
  const extra = [res.skipped.length ? res.skipped.length + ' tests SKIPPED' : '', res.notRun.length ? res.notRun.length + ' items NOT RUN' : ''].filter(Boolean);
  return res.result + (extra.length ? ' (' + (res.result === 'PASS' ? 'the tests that ran passed; ' : '') + extra.join(', ') + ' - not passes)' : '');
}

let INTERRUPTED = false, LOG = null;
process.on('SIGINT', () => { INTERRUPTED = true; if (LOG) try { LOG('INTERRUPTED by Ctrl+C: finishing the report and the diagnostic ZIP ...'); } catch (e) { /* closing */ } });

async function main() {
  let o; try { o = args(process.argv.slice(2)); } catch (e) { console.error(e.message + '. Nothing was run.'); process.exit(2); }
  const root = o.out || defaultRoot(), base = path.join(root, 'Milestone0.37.0-M6.5-' + stampNow() + '-' + o.mode.replace(/[^a-z0-9]/gi, '-'));
  let dir = base; for (let n = 2; fs.existsSync(dir); n++) dir = base + '-' + n;
  const relp = path.relative(APP, dir); if (!relp.startsWith('..') && !path.isAbsolute(relp)) { console.error('Refusing to write results inside the application folder: ' + dir); process.exit(2); }
  fs.mkdirSync(dir, { recursive: true });
  let pkg = null; try { pkg = { release: readJson(path.join(APP, RELEASE_FILE)).release, sha256sumsSha256: sha256(path.join(APP, 'SHA256SUMS.txt')) }; } catch (e) { pkg = null; }
  const res = { format: 'eightmax-0370m65-test-results', version: 1, release: '0.37.0 Milestone 6.5', mode: o.mode, started: new Date().toISOString(), app: APP, package: pkg, platform: process.platform + ' ' + os.release() + ' ' + process.arch, node: process.execPath + ' ' + process.version, cpus: os.cpus().length, cpu: (os.cpus()[0] || {}).model, memoryGiB: +(os.totalmem() / 2 ** 30).toFixed(1), parts: {}, gtoClaim: false };
  const log = LOG = (t) => { process.stdout.write(t + '\n'); fs.appendFileSync(path.join(dir, 'progress.log'), new Date().toISOString() + ' ' + t + '\n'); };
  log('EightMax Test Workbench 0.37.0 Milestone 6.5 tests (' + o.mode + '); results: ' + dir);
  let runnerError = null;
  try {
    for (const part of MODES[o.mode]) {
      if (INTERRUPTED) { res.parts[part] = { ok: false, notRun: true, reason: 'interrupted before this part' }; continue; }
      if (part === 'startup') { log('[startup] Milestone 6.5 startup checks ...'); const c = startupChecks(o); res.parts.startup = { ok: c.every((x) => x.ok), checks: c }; for (const x of c) log('  ' + (x.ok ? 'PASS ' : 'FAIL ') + x.name + (x.detail ? ' - ' + x.detail : '')); }
      else if (part === 'suites') res.parts.suites = suitesPart(dir, log, o);
      else if (part === 'engines') res.parts.engines = enginesPart(dir, log, o);
      else if (TOOLS[part]) res.parts[part] = toolPart(part, dir, log, o);
      else if (part === 'ui65') res.parts.ui65 = ui65Part(log);
      else if (part.startsWith('m64:')) res.parts[part] = await m64Part(part.slice(4), dir, log, o);
    }
  } catch (e) { runnerError = e.stack || String(e); log('RUNNER ERROR: ' + runnerError); }
  res.finished = new Date().toISOString(); res.runnerError = runnerError; res.interrupted = INTERRUPTED;
  res.notRun = Object.entries(res.parts).flatMap(([k, x]) => [...(x.notRun === true ? [k + ': ' + x.reason] : []), ...(x.notRunParts || []).map((n) => k + ': ' + n), ...(Array.isArray(x.notRun) ? x.notRun.map((n) => k + ' -> ' + n) : [])]);
  // FAIL when something that ran failed; NOT RUN when nothing failed but an item did not run (exit 1 either way: neither is a pass)
  const failedPart = (x) => (x.notRun === true ? false : x.ranOk !== undefined ? !x.ranOk : !x.ok);
  res.result = runnerError ? 'ERROR' : INTERRUPTED ? 'INTERRUPTED' : Object.values(res.parts).some(failedPart) ? 'FAIL' : Object.values(res.parts).every((x) => x.ok) ? 'PASS' : 'NOT RUN';
  res.skipped = Object.values(res.parts).flatMap((x) => (x.suites || []).flatMap((s) => (s.skippedTests || []).map((t) => s.file + ': ' + t)));
  // review finding R-11: SKIPPED tests and NOT RUN items are never a pass; the RESULT line says how many there were (results.json keeps
  // result PASS / FAIL / ERROR / INTERRUPTED for the parts that ran, resultLine is what SUMMARY.txt, the log and the launcher show)
  res.resultLine = resultLine(res);
  fs.writeFileSync(path.join(dir, 'results.json'), JSON.stringify(res, null, 1) + '\n');
  const lines = ['EightMax Test Workbench 0.37.0 Milestone 6.5 - test results (' + o.mode + ')', '', 'RESULT: ' + res.resultLine, 'Package: ' + JSON.stringify(res.package), 'Machine: ' + res.platform + ', ' + res.cpus + ' logical processors (' + res.cpu + '), ' + res.memoryGiB + ' GiB', 'Node.js: ' + res.node, ''];
  if (res.notRun.length) lines.push('NOT RUN (not a pass): ' + res.notRun.join('; '), '');
  for (const [k, x] of Object.entries(res.parts)) {
    if (x.notRun === true) { lines.push(k + ': NOT RUN (' + x.reason + ')', ''); continue; }
    if (k === 'startup') { lines.push('Startup checks: ' + (x.ok ? 'PASS' : 'FAIL')); for (const c of x.checks) lines.push('  ' + (c.ok ? 'PASS ' : 'FAIL ') + c.name + ' - ' + c.detail); }
    else if (k === 'suites') { lines.push('Milestone 6.5 suites: ' + (x.ok ? (x.skipped ? 'PASS with ' + x.skipped + ' SKIPPED (not passed)' : 'PASS') : 'FAIL') + ' - ' + x.pass + ' passed, ' + x.fail + ' failed, ' + x.skipped + ' skipped in ' + x.suites.length + ' suites'); for (const s of x.suites.filter((y) => y.fail || y.exitCode || y.timedOut)) lines.push('  FAIL ' + s.file + ': ' + s.failedTests.join('; ')); }
    else if (k === 'engines') { lines.push('Engines: ' + (x.ok ? 'PASS' : x.ranOk ? 'NOT RUN (every step that ran passed; ' + x.notRunParts.length + ' NOT RUN)' : 'FAIL')); for (const s of x.steps) lines.push('  ' + (s.notRun ? 'NOT RUN ' : s.ok ? 'PASS ' : 'FAIL ') + s.name + ' - ' + s.detail); }
    else if (k.startsWith('m64:')) lines.push('Milestone 6.4 ' + k.slice(4) + ' (unchanged 6.4 runner): ' + (x.ok ? 'PASS' : 'FAIL') + ' - result ' + x.result + ', folder ' + x.folder);
    else lines.push(k + ': ' + (x.timedOut ? 'TIMED OUT' : x.ok ? 'PASS' : 'FAIL') + ' (exit ' + x.exitCode + ')' + (x.argsToConfirm && x.argsToConfirm.length ? ' arguments ' + x.argsToConfirm.join(' ') : ''));
    lines.push('');
  }
  if (res.skipped.length) lines.push('Skipped tests (not passed):', ...res.skipped.map((s) => '  ' + s), '');
  if (runnerError) lines.push('The test runner itself failed: ' + runnerError.split('\n')[0], '');
  if (INTERRUPTED) lines.push('The run was INTERRUPTED (Ctrl+C). Parts after the interruption did not run; nothing here is a pass for them.', '');
  lines.push('Solver analysis is offline: nothing is sent to a table and gameplay never uses a solver. No percentage of GTO is stated.', 'Results folder:', '  ' + dir);
  fs.writeFileSync(path.join(dir, 'SUMMARY.txt'), lines.join('\r\n') + '\r\n');
  const zip = dir + '.zip'; try { const z = require('./m63-0370-tests.cjs').writeZipTree(zip, dir); log('Diagnostic ZIP: ' + zip + ' (' + z.files + ' files)'); } catch (e) { log('The diagnostic ZIP could not be written: ' + e.message); }
  fs.writeFileSync(path.join(root, 'last-0370m65-run.txt'), dir + '\r\n' + zip + '\r\n' + res.resultLine.replace(/[^A-Za-z0-9 .,:;()+\-\/=]/g, ' ') + '\r\n');
  log('RESULT: ' + res.resultLine + (res.notRun.length ? ' (not run here: ' + res.notRun.join('; ') + ')' : ''));
  process.exit(res.result === 'PASS' ? 0 : res.result === 'FAIL' || res.result === 'NOT RUN' ? 1 : 2);
}

if (require.main === module) main().catch((e) => { console.error(e.stack || e); process.exit(2); });
module.exports = { MODES, TOOLS, OTHER_TODO_MERGE, ENGINE_TOOLS, LAUNCHERS, RELEASE_FILE, M64_MODES, args, suites65, launcherRuntimeProblems, startupChecks, resultLine };
