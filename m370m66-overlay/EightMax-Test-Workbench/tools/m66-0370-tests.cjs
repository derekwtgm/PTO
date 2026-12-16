'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.6 - the test runner behind RUN-0370-MILESTONE6.6-TESTS.cmd (package R-W2; also runs on
 * Linux, where the Windows engine programs cannot start and the engine part is NOT RUN). It needs only the bundled Node.js
 * (runtime\node\node.exe on Windows): no Python, nothing installed.
 *
 *   node tools/m66-0370-tests.cjs --mode <mode> [--out <results root>] [--part-timeout-min 45]
 *
 *   startup     Milestone 6.6 checks: the files of the milestone, the release record (every executable identical to Milestone 6.5, the
 *               bundled engine programs = the trust store = the record), every manifest entry at most 120 characters, the release
 *               integrity check (tools/release-integrity.cjs) and that every launcher uses only the bundled Node.js
 *   suites      every Milestone 6.6 test suite (tests/*-0370m66.test.cjs) with the bundled Node.js
 *   engines     the compatibility cells of this PC, one per bundled engine (5.37, 5.36, 5.35 legacy, 5.1 rollback): ENGINES.cmd select ID
 *               in a data folder of the run (the operator's selection is never touched), RUN-SOLVER-ANALYSIS.cmd identity, and a short
 *               analysis (the first-integration decision, 20,000 deals, 2 threads) through RUN-SOLVER-ANALYSIS.cmd analyze; each cell is
 *               judged by tools/ci-verdict-0370m66.cjs cell (the same judge as the release CI)
 *   all-short   startup, suites, engines
 *   m65:<mode>  a Milestone 6.5 mode, run by the unchanged runner tools/m65-0370-tests.cjs (its results folder lies inside this one)
 * Results folder: Milestone0.37.0-M6.6-<date>-<time>-<mode> (never inside the application folder): SUMMARY.txt, results.json,
 * progress.log and one folder per part. NOT RUN, TIMED OUT, SKIPPED and CANCELLED are never a pass.
 * Exit codes: 0 PASS, 1 FAIL (or something NOT RUN), 2 runner error or refused setting.
 * Processes started: the bundled Node.js with a test or a tool, and on Windows cmd.exe with a launcher of this folder (never a shell
 * command line built from user input); solver engines are started only by those tools, through analysis/mwcli-bridge.cjs. */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), cp = require('node:child_process'), crypto = require('node:crypto');
const V = require('./ci-verdict-0370m66.cjs');

const APP = path.resolve(__dirname, '..');
const RELEASE_FILE = 'release-0370-m66.json', PREVIOUS_RELEASE = 'release-0370-m65.json';
const FILES66 = Object.freeze([RELEASE_FILE, 'RUN-0370-MILESTONE6.6-TESTS.cmd', 'READ-ME-MILESTONE-0.37.0-M6.6-TESTS.txt', 'tools/m66-0370-tests.cjs', 'tools/ci-verdict-0370m66.cjs',
  'tools/make-release-0370m66.py', 'ENGINES.cmd', 'RUN-SOLVER-ANALYSIS.cmd', 'RUN-ENDURANCE-0370M66.cmd', 'solvers/TRUSTED-ENGINES.json', 'solvers/eightmax-5.37/ENGINE-MANIFEST.json',
  'solvers/eightmax-5.37/mwcli.exe', 'docs/ENGINES-0.37.0-M6.6.md', 'evidence/0.37.0-m66/milestone-6.5-SHA256SUMS.txt', 'runtime/node/node.exe']);
// the short analysis of every cell: the Milestone 6.4 first-integration decision (BB facing a 2.5 bb CO open, hand 1, action 7)
const SHORT = Object.freeze({ hands: 'examples/solver-analysis/hands/first-integration-bb-vs-co-open-2.5.jsonl', hand: 1, action: 7, deals: 20000, threads: 2 });
// the cells: the engine and what the analysis must give. The 5.1 rollback may be refused by the Workbench with an engine-* code (a
// feature it lacks is refused, never emulated: m66-design 0.4); the judge reports that as "PASS (refused as designed: CODE)"
const CELLS = Object.freeze([
  { item: 'wb66-537', engineId: 'eightmax-5.37', expect: 'result' },
  { item: 'wb66-536', engineId: 'eightmax-5.36', expect: 'result' },
  { item: 'wb66-535', engineId: 'eightmax-5.35', expect: 'result' },
  { item: 'wb66-51', engineId: 'eightmax-5.1-rollback', expect: 'result-or-refusal' },
]);
const MODES = { startup: ['startup'], suites: ['suites'], engines: ['engines'], 'all-short': ['startup', 'suites', 'engines'] };
const M65_MODES = ['startup', 'suites', 'engines', 'threads', 'gpu', 'endurance8', 'ui4k', 'ui65', 'all'];
for (const m of M65_MODES) MODES['m65:' + m] = ['m65:' + m];

function args(argv) {
  const a = argv.slice(), o = { mode: 'all-short', out: null, partTimeoutMin: 45 };
  for (let i = 0; i < a.length; i++) {
    const k = a[i], v = () => { const x = a[++i]; if (x === undefined) throw new Error(k + ' needs a value'); return x; };
    if (k === '--mode') o.mode = v(); else if (k === '--out') o.out = path.resolve(v()); else if (k === '--part-timeout-min') o.partTimeoutMin = Number(v());
    else throw new Error('Unknown option ' + k);
  }
  if (!MODES[o.mode]) throw new Error('Unknown mode ' + o.mode + ' (' + Object.keys(MODES).join(', ') + ')');
  if (!(o.partTimeoutMin >= 1)) throw new Error('--part-timeout-min must be 1 or more');
  return o;
}
function stampNow() { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()); }
function defaultRoot() { return process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'EightMax-Test-Workbench', 'TestResults') : path.join(os.tmpdir(), 'EightMax-Test-Workbench', 'TestResults'); }
function childEnv(extra) { const e = { ...process.env, NODE_OPTIONS: '', ...(extra || {}) }; delete e.NODE_TEST_CONTEXT; return e; }
const sha256 = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, ''));
const exists = (rel) => fs.existsSync(path.join(APP, ...rel.split('/')));

/** Run argv with stdout (and stderr) to files; {status, timedOut, error}. */
function runToFiles(argv, timeoutMs, outFile, errFile, extraEnv, verbatim) {
  const fo = fs.openSync(outFile, 'w'), fe = errFile ? fs.openSync(errFile, 'w') : fo;
  try {
    const r = cp.spawnSync(argv[0], argv.slice(1), { cwd: APP, stdio: ['ignore', fo, fe], env: childEnv(extraEnv), timeout: timeoutMs, killSignal: 'SIGTERM', windowsHide: true, shell: false, windowsVerbatimArguments: !!verbatim });
    return { status: r.status, error: r.error ? String(r.error.message || r.error) : null, timedOut: !!(r.error && /ETIMEDOUT/.test(String(r.error.code || r.error))) };
  } finally { fs.closeSync(fo); if (errFile) fs.closeSync(fe); }
}

// ------------------------------------------------------------------------------------------------------------------------ parts
function startupChecks() {
  const checks = [], check = (name, fn) => { try { checks.push({ name, ok: true, detail: fn() || '' }); } catch (e) { checks.push({ name, ok: false, detail: e.message }); } };
  const must = (x, m) => { if (!x) throw new Error(m); };
  check('Milestone 6.6 files present', () => { const miss = FILES66.filter((f) => !exists(f)); must(!miss.length, 'missing: ' + miss.join(', ')); return FILES66.length + ' files'; });
  check('release record: 0.37.0 Milestone 6.6; every executable identical to Milestone 6.5; gameplay never connected to a solver', () => {
    const r = readJson(path.join(APP, RELEASE_FILE)), prev = readJson(path.join(APP, PREVIOUS_RELEASE)).executables;
    must(r.release === '0.37.0 Milestone 6.6' && r.applicationVersionString === '0.37.0', 'release ' + r.release);
    const bad = Object.entries(r.executables || {}).filter(([k, v]) => !exists(k) || sha256(path.join(APP, k)) !== v.sha256 || v.sha256 !== (prev[k] || {}).sha256).map(([k]) => k);
    must(Object.keys(r.executables || {}).length === 7 && !bad.length, 'differs: ' + bad.join(', '));
    must(Object.values(r.solverConnection || {}).every((x) => x === false), 'solverConnection');
    return '7 executables identical to Milestone 6.5';
  });
  check('bundled engine programs: the trust store, the manifests and the release record agree with the bytes', () => {
    const t = readJson(path.join(APP, 'solvers/TRUSTED-ENGINES.json')), r = readJson(path.join(APP, RELEASE_FILE)).bundledSolverPrograms || {}, out = [];
    for (const e of t.engines) {
      const m = readJson(path.join(APP, 'solvers', e.engineId, 'ENGINE-MANIFEST.json')), prog = (m.filesRelativeTo === 'application' ? '' : 'solvers/' + e.engineId + '/') + m.program;
      must(sha256(path.join(APP, 'solvers', e.engineId, 'ENGINE-MANIFEST.json')) === e.manifestSha256, e.engineId + ': manifest SHA-256');
      must(exists(prog) && sha256(path.join(APP, prog)) === e.programSha256 && (r[prog] || {}).sha256 === e.programSha256, e.engineId + ': program ' + prog);
      out.push(e.engineId + ' ' + e.build);
    }
    must(t.engines.some((e) => e.engineId === 'eightmax-5.37' && e.status === 'supported'), 'EightMax 5.37 is not in the trust store');
    return out.join(', ');
  });
  check('every manifest entry at most 120 characters with the top folder', () => {
    const rows = fs.readFileSync(path.join(APP, 'SHA256SUMS.txt'), 'utf8').split('\n').filter(Boolean).map((l) => l.slice(66));
    const long = rows.filter((f) => ('EightMax-Test-Workbench/' + f).length > 120); must(!long.length, long.slice(0, 5).join(', ')); return rows.length + ' entries';
  });
  check('release integrity (tools/release-integrity.cjs: every file against SHA256SUMS.txt)', () => {
    const r = cp.spawnSync(process.execPath, [path.join(APP, 'tools', 'release-integrity.cjs'), '--root', APP], { encoding: 'utf8', timeout: 600000, env: childEnv(), windowsHide: true, shell: false });
    must(r.status === 0, 'exit ' + r.status + ': ' + String(r.stdout || r.stderr).trim().split('\n')[0]); return String(r.stdout).trim().split('\n')[0];
  });
  check('every launcher uses only the bundled Node.js (no Python, no node from PATH)', () => {
    const M65 = require('./m65-0370-tests.cjs'), bad = M65.launcherRuntimeProblems(APP); must(!bad.length, bad.join('; ')); return 'ok';
  });
  return checks;
}

function partStartup(dir) {
  const checks = startupChecks(); fs.writeFileSync(path.join(dir, 'checks.json'), JSON.stringify(checks, null, 1) + '\n');
  const bad = checks.filter((c) => !c.ok);
  return { class: bad.length ? 'FAIL' : 'PASS', detail: bad.length ? bad.map((c) => c.name + ': ' + c.detail).join(' | ') : checks.length + ' checks passed', checks };
}

function partSuites(dir, o) {
  const files = fs.readdirSync(path.join(APP, 'tests')).filter((f) => /-0370m66\.test\.cjs$/.test(f)).sort().map((f) => path.join('tests', f));
  if (!files.length) return { class: 'NOT RUN', detail: 'no tests/*-0370m66.test.cjs in this folder (an incomplete copy)' };
  const r = runToFiles([process.execPath, '--test', '--test-reporter=tap', '--test-concurrency=2', '--test-timeout=1800000', ...files], o.partTimeoutMin * 60000, path.join(dir, 'tests.tap'), path.join(dir, 'tests.stderr.txt'));
  fs.writeFileSync(path.join(dir, 'tests.exit'), String(r.status === null ? -1 : r.status) + '\n');
  if (r.timedOut) fs.writeFileSync(path.join(dir, 'timeout.txt'), 'the Milestone 6.6 suites ran longer than ' + o.partTimeoutMin + ' minutes\n');
  const j = V.judgeSuite(dir, 'Milestone 6.6 test suites'); fs.writeFileSync(path.join(dir, 'suite-result.json'), JSON.stringify(j, null, 1) + '\n');
  return { class: j.class, detail: (j.details.totals ? 'tests ' + j.details.totals.tests + ', pass ' + j.details.totals.pass + ', fail ' + j.details.totals.fail + ', skipped ' + j.details.totals.skipped + '; ' : '') + j.reasons.join('; ') };
}

function cmdLine(launcher, rest) { return '/d /c ""' + path.join(APP, launcher) + '" ' + rest.join(' ') + '"'; }

function partEngines(dir, o) {
  const trust = readJson(path.join(APP, 'solvers/TRUSTED-ENGINES.json')).engines, cells = [];
  for (const c of CELLS) {
    const e = trust.find((x) => x.engineId === c.engineId), cd = path.join(dir, c.item); fs.mkdirSync(cd, { recursive: true });
    if (!e) { cells.push({ item: c.item, class: 'NOT RUN', detail: c.engineId + ' is not in this package' }); continue; }
    fs.writeFileSync(path.join(cd, 'params.json'), JSON.stringify({ item: c.item, workbench: '6.6', engineId: c.engineId, build: e.build, expect: c.expect, identityFrom: 'launcher' }, null, 1) + '\n');
    if (process.platform !== 'win32') { cells.push({ item: c.item, class: 'NOT RUN', detail: 'the bundled engines are windows-x64 programs (this computer is ' + process.platform + ')' }); continue; }
    const env = { EIGHTMAX_WB_DATA: path.join(cd, 'data'), LOCALAPPDATA: path.join(cd, 'localappdata'), EIGHTMAX_NONINTERACTIVE: '1' }, ms = Math.min(o.partTimeoutMin, 30) * 60000, cmd = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'cmd.exe');
    const steps = [['select', 'ENGINES.cmd', ['select', c.engineId]], ['identity', 'RUN-SOLVER-ANALYSIS.cmd', ['identity']],
      ['analyze', 'RUN-SOLVER-ANALYSIS.cmd', ['analyze', '"' + path.join(APP, ...SHORT.hands.split('/')) + '"', String(SHORT.hand), String(SHORT.action), '--deals', String(SHORT.deals), '--threads', String(SHORT.threads), '--json']]];
    for (const [name, launcher, rest] of steps) {
      const outF = path.join(cd, name === 'analyze' ? 'analyze.json' : name + '.out.txt'), r = runToFiles([cmd, cmdLine(launcher, rest)], ms, outF, path.join(cd, name + '.err.txt'), env, true);
      if (r.timedOut) { fs.appendFileSync(path.join(cd, 'timeout.txt'), name + ' ran longer than ' + ms / 60000 + ' minutes\n'); break; }
      fs.writeFileSync(path.join(cd, name + '.exit'), String(r.status === null ? -1 : r.status) + '\n');
      if (name === 'select' && r.status !== 0) break;
    }
    const j = V.judgeCell(cd); fs.writeFileSync(path.join(cd, 'cell-result.json'), JSON.stringify(j, null, 1) + '\n');
    cells.push({ item: c.item, class: j.class, detail: j.reasons.join('; ') });
  }
  const cls = cells.every((x) => x.class === 'PASS') ? 'PASS' : cells.some((x) => x.class === 'FAIL') ? 'FAIL' : cells.some((x) => x.class === 'TIMED OUT') ? 'TIMED OUT' : 'NOT RUN';
  return { class: cls, detail: cells.map((x) => x.item + ' ' + x.class + (x.detail ? ' (' + x.detail + ')' : '')).join(' | '), cells };
}

function partM65(dir, o, mode) {
  if (!exists('tools/m65-0370-tests.cjs')) return { class: 'NOT RUN', detail: 'tools/m65-0370-tests.cjs is missing (an incomplete copy)' };
  const r = runToFiles([process.execPath, path.join(APP, 'tools', 'm65-0370-tests.cjs'), '--mode', mode, '--out', dir], 10 * 3600000, path.join(dir, 'm65-runner.log'), null);
  return { class: r.timedOut ? 'TIMED OUT' : r.status === 0 ? 'PASS' : r.status === 1 ? 'FAIL' : 'FAIL', detail: 'Milestone 6.5 runner mode ' + mode + ' exit ' + r.status + ' (its SUMMARY.txt is in ' + path.basename(dir) + ')' };
}

function resultLine(parts) {
  const cls = parts.every((p) => p.class === 'PASS') ? 'PASS' : parts.some((p) => p.class === 'FAIL') ? 'FAIL' : 'NOT RUN';
  const notPass = parts.filter((p) => p.class !== 'PASS').map((p) => p.name + ' ' + p.class);
  return { class: cls, line: 'RESULT: ' + cls + (notPass.length ? ' (' + notPass.join(', ') + ')' : '') };
}

function main(argv) {
  let o; try { o = args(argv); } catch (e) { process.stderr.write(e.message + '\n'); return 2; }
  const root = o.out || defaultRoot(), run = path.join(root, 'Milestone0.37.0-M6.6-' + stampNow() + '-' + o.mode.replace(':', '-'));
  if (run === APP || run.startsWith(APP + path.sep)) { process.stderr.write('The results folder must be outside the application folder\n'); return 2; }
  fs.mkdirSync(run, { recursive: true });
  const log = (m) => { const l = new Date().toISOString() + ' ' + m; process.stdout.write(m + '\n'); fs.appendFileSync(path.join(run, 'progress.log'), l + '\n'); };
  log('EightMax Test Workbench 0.37.0 Milestone 6.6 tests, mode ' + o.mode + '; results ' + run);
  const parts = [];
  for (const p of MODES[o.mode]) {
    const dir = path.join(run, p.replace(':', '-')); fs.mkdirSync(dir, { recursive: true }); log('[' + p + '] ...');
    let r;
    try { r = p === 'startup' ? partStartup(dir) : p === 'suites' ? partSuites(dir, o) : p === 'engines' ? partEngines(dir, o) : partM65(dir, o, p.slice(4)); }
    catch (e) { r = { class: 'FAIL', detail: 'runner error: ' + (e.stack || e.message) }; }
    parts.push(Object.assign({ name: p }, r)); log('[' + p + '] ' + r.class + ' - ' + r.detail);
  }
  const res = resultLine(parts);
  fs.writeFileSync(path.join(run, 'results.json'), JSON.stringify({ format: 'eightmax-m66-tests', version: 1, mode: o.mode, result: res.class, resultLine: res.line, parts }, null, 1) + '\n');
  fs.writeFileSync(path.join(run, 'SUMMARY.txt'), ['EightMax Test Workbench 0.37.0 Milestone 6.6 tests, mode ' + o.mode, ...parts.map((p) => p.name + ': ' + p.class + ' - ' + p.detail), res.line, 'Only PASS is a pass: NOT RUN, SKIPPED, TIMED OUT, CANCELLED and BLOCKED are not.', ''].join('\r\n'));
  fs.writeFileSync(path.join(root, 'last-0370m66-run.txt'), run + '\n');
  log(res.line);
  return res.class === 'PASS' ? 0 : 1;
}

module.exports = { MODES, CELLS, SHORT, FILES66, args, startupChecks, resultLine, cmdLine };
if (require.main === module) process.exitCode = main(process.argv.slice(2));
