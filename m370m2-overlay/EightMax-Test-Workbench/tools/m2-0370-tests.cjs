'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 2 - the test runner behind RUN-0370-MILESTONE2-TESTS.cmd (also runs on Linux for CI).
 *
 *   node tools/m2-0370-tests.cjs --mode startup|gameplay|workbench|regression|windows|all [--out <results root>] [--tournaments N]
 *
 *   startup     startup verification: the application files and their SHA-256 (tools/release-integrity.cjs), the bundled Node.js, the
 *               Milestone 2 modules load, a six-max and an eight-max setup validate through the simulator launcher (--check-setup), one
 *               headless tournament per format under the independent audit, the dashboard embeds the table-format selection, and
 *               EightMax 5.24 is absent and not needed. About 1 minute. No window opens; the mouse does not move.
 *   gameplay    the simulator rules and window tests: complete six-max and eight-max tournaments (scripted decisions), chip
 *               conservation, side pots, split pots, eliminations, heads-up, empty seats, positions and action order, all checked by the
 *               independent audit; the audit's own mutation tests; the table pictures read back by the Workbench recognition.
 *               About 1-2 minutes. No window opens; the mouse does not move.
 *   workbench   the Workbench controller plays six-max and eight-max tables (production table controller, fake desktop host). About
 *               2 minutes. No window opens; the mouse does not move.
 *   regression  the Milestone 1 architecture suites and the Milestone 4.0 regression suites of the areas Milestone 2 touches. About
 *               3-6 minutes. No window opens; the mouse does not move.
 *   windows     Windows only: real simulator windows (desktop\bin\EightMaxTestTable.exe) in six-max and eight-max, every seat played
 *               by the simulator itself (autoplay), until every tournament is complete; the oracle and the audit are checked and every
 *               window must close. Windows open and close on their own; the mouse is NOT moved and no input is sent. About 2-5 minutes.
 *   all         startup + gameplay + workbench + regression (+ windows on Windows).
 *
 * Results go OUTSIDE the application folder (default %LOCALAPPDATA%\EightMax-Test-Workbench\TestResults on Windows, the OS temp folder
 * elsewhere): a folder Milestone0.37.0-M2-<date>-<time>-<mode> with SUMMARY.txt, results.json, one TAP file per suite, environment.txt,
 * the simulator oracles of the windows part, and a diagnostic ZIP beside them - written also when a test fails or the runner fails.
 * A part that cannot run here (windows on Linux) is reported as NOT RUN, never as passed.
 * Exit codes: 0 PASS, 1 FAIL, 2 runner error.
 */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), cp = require('node:child_process');
const M1 = require('./m1-0370-tests.cjs');

const APP = path.resolve(__dirname, '..');
const GAMEPLAY = ['tests/sim-tournament-0370m2.test.cjs', 'tests/sim-window-0370m2.test.cjs'];
const WORKBENCH = ['tests/workbench-6max-0370m2.test.cjs'];
const REGRESSION = [...M1.ARCH, ...M1.COMPAT, 'tests/release-0370m2.test.cjs', 'tests/simulator-controls-035.test.cjs', 'tests/lifecycle-0362m2.test.cjs', 'tests/release-035.test.cjs'];
const MODES = { startup: ['startup'], gameplay: ['gameplay'], workbench: ['workbench'], regression: ['regression'], windows: ['windows'],
  all: ['startup', 'gameplay', 'workbench', 'regression', 'windows'] };   // windows is reported NOT RUN off Windows
const LABEL = { gameplay: 'Simulator gameplay (six-max and eight-max, offline)', workbench: 'Workbench plays six-max and eight-max tables (fake host)', regression: 'Milestone 1 and Milestone 4.0 regression' };
const LISTS = { gameplay: GAMEPLAY, workbench: WORKBENCH, regression: REGRESSION };

function args() {
  const a = process.argv.slice(2), o = { mode: 'all', out: null, tournaments: 2 };
  for (let i = 0; i < a.length; i++) { if (a[i] === '--mode') o.mode = a[++i]; else if (a[i] === '--out') o.out = a[++i]; else if (a[i] === '--tournaments') o.tournaments = Math.max(1, Math.min(10, Number(a[++i]) || 2)); }
  if (!MODES[o.mode]) { console.error('Unknown mode ' + o.mode + ' (startup, gameplay, workbench, regression, windows, all)'); process.exit(2); }
  return o;
}
function stampNow() { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()); }
function defaultRoot() { return process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'EightMax-Test-Workbench', 'TestResults') : path.join(os.tmpdir(), 'EightMax-Test-Workbench', 'TestResults'); }
function childEnv() { const e = { ...process.env, NODE_OPTIONS: '' }; delete e.NODE_TEST_CONTEXT; return e; }

function runSuite(file, dir) {
  const t0 = Date.now(), name = path.basename(file).replace(/\.test\.cjs$/, '');
  const r = cp.spawnSync(process.execPath, ['--test', '--test-reporter=tap', '--test-timeout=900000', file], { cwd: APP, encoding: 'utf8', maxBuffer: 64 << 20, env: childEnv() });
  const tap = (r.stdout || '') + (r.stderr ? '\n# stderr\n' + r.stderr.split('\n').map((l) => '# ' + l).join('\n') : '');
  fs.writeFileSync(path.join(dir, 'tap-' + name + '.tap'), tap);
  const num = (k) => { const m = new RegExp('^# ' + k + ' (\\d+)$', 'm').exec(r.stdout || ''); return m ? Number(m[1]) : null; };
  const failed = [...(r.stdout || '').matchAll(/^not ok \d+ - (.*)$/gm)].map((m) => m[1]);
  return { file, tests: num('tests'), pass: num('pass'), fail: num('fail'), skipped: num('skipped'), cancelled: num('cancelled'), exitCode: r.status, error: r.error ? String(r.error) : null, seconds: (Date.now() - t0) / 1000, failedTests: failed };
}

function startupChecks() {
  const checks = [], check = (name, fn) => { try { const d = fn(); checks.push({ name, ok: true, detail: d || '' }); } catch (e) { checks.push({ name, ok: false, detail: e.message }); } };
  const must = (x, m) => { if (!x) throw new Error(m); };
  check('application files present', () => { const need = ['START.html', 'dashboard.html', 'SHA256SUMS.txt', 'release-integrity-policy.json', 'release-0370-m2.json', 'src/sim-tournament.js', 'src/sim-audit.js', 'src/sim-display.js', 'src/fixture-dealer.js', 'tools/test-table-035.cjs', 'windows/Configure-Simulator.ps1', 'START-POKER-SIMULATOR.cmd', 'desktop/bin/EightMaxTestTable.exe', 'native/mwcli.exe']; const miss = need.filter((f) => !fs.existsSync(path.join(APP, f))); must(!miss.length, 'missing: ' + miss.join(', ')); return need.length + ' files'; });
  check('package integrity (SHA256SUMS.txt, tools/release-integrity.cjs)', () => { const r = cp.spawnSync(process.execPath, [path.join(APP, 'tools', 'release-integrity.cjs'), '--root', APP], { encoding: 'utf8' }); must(r.status === 0, 'release-integrity exit ' + r.status + ': ' + (r.stdout || r.stderr || '').trim().split('\n').slice(0, 3).join(' | ')); return (r.stdout || '').trim().split('\n')[0]; });
  check('bundled Node.js runtime', () => { const n = path.join(APP, 'runtime', 'node', 'node.exe'); must(fs.existsSync(n), 'runtime\\node\\node.exe missing'); return 'this run uses ' + process.execPath + ' (Node ' + process.version + ')'; });
  check('simulator launcher validates a six-max and an eight-max setup (--check-setup, no window)', () => {
    const out = [];
    for (const [f, n] of [['tournament-6max', 6], ['tournament-8max', 8]]) {
      const r = cp.spawnSync(process.execPath, [path.join(APP, 'tools', 'test-table-035.cjs'), '--check-setup', '--format', f, '--stack-chips', '2500', '--sb-chips', '50', '--bb-chips', '100', '--ante-chips', '10'], { encoding: 'utf8', timeout: 30000 });
      const j = JSON.parse((r.stdout || '').trim() || '{}'); must(r.status === 0 && j.ok && j.seats === n, f + ': ' + (j.error || r.stderr)); out.push(f + ' ' + n + ' seats, starting pot ' + j.startingPot);
    }
    return out.join('; ');
  });
  check('one headless tournament per format under the independent audit', () => {
    const ST = require(path.join(APP, 'src', 'sim-tournament.js')), out = [];
    for (const f of ['tournament-6max', 'tournament-8max']) { const r = ST.runTournament({ setup: ST.setupFromOptions({ format: f, stack: 2000 }).setup, seed: 2 }); must(r.complete && r.audit.problems === 0, f + ': ' + JSON.stringify(r.audit.firstProblems.slice(0, 2))); out.push(f + ' ' + r.hands + ' hands, winner seat ' + (r.winner + 1)); }
    return out.join('; ');
  });
  check('dashboard embeds the table-format selection and the simulator modules (START.html)', () => { const h = fs.readFileSync(path.join(APP, 'START.html'), 'utf8'); must(h.includes('id="simc-format"') && h.includes('WorkbenchSimTournament') && h.includes('WorkbenchSimAudit') && h.includes('id="gf-panel"'), 'missing in START.html'); return 'present'; });
  check('EightMax 5.24 absent and not needed; EightMax 5.1 unchanged; solver not connected to the simulator', () => {
    const rel = JSON.parse(fs.readFileSync(path.join(APP, 'release-0370-m2.json'), 'utf8')); must(rel.eightMax524.shipped === false && rel.eightMax524.connected === false, 'release record');
    const h = require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(APP, 'native', 'mwcli.exe'))).digest('hex'); must(h === 'b3e675bfe2ae231e7d637de07886af6b511905d5225db96fe12ce2c3ccab2f72', 'native/mwcli.exe changed');
    for (const f of ['src/sim-tournament.js', 'src/sim-audit.js']) { const c = fs.readFileSync(path.join(APP, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, ''); must(!/solver|mwcli|child_process|require\(['"]fs|native/.test(c), f + ' references a solver, a process or files'); }
    return 'EightMax 5.1 byte-identical; 5.24 not shipped; the simulator modules use no solver, process or file';
  });
  return checks;
}

/** Windows only: real simulator windows play complete tournaments by themselves (autoplay: no input, no mouse). */
async function windowsTables(dir, count) {
  const exe = path.join(APP, 'desktop', 'bin', 'EightMaxTestTable.exe'), runs = [];
  for (const format of ['tournament-6max', 'tournament-8max']) {
    const odir = path.join(dir, 'oracle-' + format); fs.mkdirSync(odir, { recursive: true });
    const child = cp.spawn(process.execPath, [path.join(APP, 'tools', 'test-table-035.cjs'), '--tables', String(count), '--format', format, '--autoplay', '--bot-think-ms', '60', '--hand-gap', '150', '--stack-chips', '1500', '--width', '800', '--layout', 'grid', '--oracle-dir', odir, '--exe', exe], { cwd: APP, stdio: ['pipe', 'pipe', 'pipe'], env: childEnv() });
    const msgs = []; let buf = '', err = ''; child.stdout.setEncoding('utf8'); child.stdout.on('data', (d) => { buf += d; let k; while ((k = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, k); buf = buf.slice(k + 1); try { msgs.push(JSON.parse(l)); } catch (e) { /* not json */ } } }); child.stderr.on('data', (d) => { err += d; });
    const exited = new Promise((r) => child.on('exit', (code) => r(code))), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), t0 = Date.now();
    const run = { format, tables: count, ready: false, complete: false, summaries: null, exitCode: null, problems: [] };
    while (Date.now() - t0 < 30000 && !msgs.some((m) => m.type === 'ready' || m.type === 'error')) await sleep(100);
    const ready = msgs.find((m) => m.type === 'ready'); run.ready = !!ready; if (ready) { run.windows = ready.tables.map((t) => ({ table: t.table, client: t.client, dpi: t.dpi })); run.seats = ready.seats; run.autoplay = ready.autoplay; }
    let q = 0; const ask = async () => { const id = ++q; child.stdin.write(JSON.stringify({ cmd: 'summary', id }) + '\n'); const s = Date.now(); while (Date.now() - s < 10000) { const m = msgs.find((x) => x.type === 'summary' && x.id === id); if (m) return m.tables; await sleep(50); } return null; };
    while (run.ready && Date.now() - t0 < 600000) { await sleep(1000); const s = await ask(); if (s) { run.summaries = s; if (s.every((t) => t.state && t.state.tournamentComplete)) { run.complete = true; break; } } }
    try { child.stdin.write('{"cmd":"stop"}\n'); child.stdin.end(); } catch (e) { /* gone */ }
    const code = await Promise.race([exited, sleep(20000).then(() => 'timeout')]); if (code === 'timeout') { try { child.kill(); } catch (e) { /* gone */ } run.problems.push('the simulator did not exit within 20 s after stop'); }
    run.exitCode = code; run.seconds = Math.round((Date.now() - t0) / 1000); if (err.trim()) run.stderr = err.slice(-2000);
    if (!run.ready) run.problems.push('the windows did not open: ' + JSON.stringify(msgs.slice(-2)) + ' ' + err.slice(-300));
    if (run.ready && !run.complete) run.problems.push('not every tournament finished within 10 minutes');
    for (const t of run.summaries || []) {
      if (!t.audit || t.audit.problems !== 0) run.problems.push('table ' + t.table + ': audit ' + JSON.stringify(t.audit && t.audit.firstProblems ? t.audit.firstProblems.slice(0, 2) : t.audit));
      if (t.seats !== (format === 'tournament-6max' ? 6 : 8) || t.format !== format) run.problems.push('table ' + t.table + ': format ' + t.format + ' / ' + t.seats + ' seats');
      const st = t.state && t.state.stacks; if (Array.isArray(st) && st.reduce((a, b) => a + b, 0) !== 1500 * st.length) run.problems.push('table ' + t.table + ': chips not conserved');
      if (run.complete && Array.isArray(st) && st.filter((x) => x > 0).length !== 1) run.problems.push('table ' + t.table + ': ' + st.filter((x) => x > 0).length + ' players with chips at the end');
    }
    for (const f of fs.readdirSync(odir)) { const lines = fs.readFileSync(path.join(odir, f), 'utf8').split('\n').filter(Boolean); const bad = lines.filter((l) => l.includes('"kind":"audit-problem"')); if (bad.length) run.problems.push(f + ': ' + bad.length + ' audit problems in the oracle'); run.oracleLines = (run.oracleLines || 0) + lines.length; fs.renameSync(path.join(odir, f), path.join(dir, format + '-' + f)); }
    try { fs.rmdirSync(odir); } catch (e) { /* not empty */ }
    run.hands = (run.summaries || []).map((t) => t.hands); run.ok = run.problems.length === 0; runs.push(run);
  }
  return { ok: runs.every((r) => r.ok), runs };
}

async function main() {
  const o = args(); const root = o.out || defaultRoot();
  const dir = path.join(root, 'Milestone0.37.0-M2-' + stampNow() + '-' + o.mode); fs.mkdirSync(dir, { recursive: true });
  const rel = path.relative(APP, dir); if (!rel.startsWith('..') && !path.isAbsolute(rel)) { console.error('Refusing to write results inside the application folder: ' + dir); process.exit(2); }
  const res = { format: 'eightmax-0370m2-test-results', version: 1, release: '0.37.0 Milestone 2', mode: o.mode, started: new Date().toISOString(), app: APP, platform: process.platform + ' ' + os.release() + ' ' + process.arch, node: process.version, cpus: os.cpus().length, memoryGiB: +(os.totalmem() / 2 ** 30).toFixed(1), parts: {} };
  fs.writeFileSync(path.join(dir, 'environment.txt'), ['application ' + APP, 'platform ' + res.platform, 'node ' + process.execPath + ' ' + process.version, 'cpus ' + res.cpus + ' (' + (os.cpus()[0] || {}).model + ')', 'memory ' + res.memoryGiB + ' GiB', 'started ' + res.started].join('\n') + '\n');
  const log = (t) => { process.stdout.write(t + '\n'); fs.appendFileSync(path.join(dir, 'progress.log'), new Date().toISOString() + ' ' + t + '\n'); };
  let runnerError = null;
  try {
    for (const part of MODES[o.mode]) {
      if (part === 'startup') {
        log('[startup] Startup verification ...');
        const c = startupChecks(); res.parts.startup = { ok: c.every((x) => x.ok), checks: c };
        for (const x of c) log('  ' + (x.ok ? 'PASS ' : 'FAIL ') + x.name + (x.detail ? ' - ' + x.detail : ''));
      } else if (part === 'windows') {
        if (process.platform !== 'win32') { res.parts.windows = { ok: true, notRun: true, reason: 'needs Windows (real simulator windows)' }; log('[windows] NOT RUN: needs Windows (real simulator windows). This is not a pass.'); continue; }
        log('[windows] Real simulator windows, six-max and eight-max, ' + o.tournaments + ' tables each, autoplay (no input, the mouse is not moved) ...');
        const w = await windowsTables(dir, o.tournaments); res.parts.windows = w;
        for (const r of w.runs) log('  ' + (r.ok ? 'PASS ' : 'FAIL ') + r.format + ': ' + r.tables + ' windows, hands ' + JSON.stringify(r.hands) + ', ' + r.seconds + ' s' + (r.problems.length ? '\n      ' + r.problems.join('\n      ') : ''));
      } else {
        const list = LISTS[part]; log('[' + part + '] ' + LABEL[part] + ': ' + list.length + ' suites'); const suites = [];
        list.forEach((f, i) => {
          if (!fs.existsSync(path.join(APP, f))) { suites.push({ file: f, missing: true, fail: 1 }); log('  (' + (i + 1) + '/' + list.length + ') MISSING ' + f); return; }
          log('  (' + (i + 1) + '/' + list.length + ') ' + f + ' ...');
          const r = runSuite(f, dir); suites.push(r);
          log('      ' + (r.fail === 0 && r.exitCode === 0 ? 'PASS' : 'FAIL') + '  ' + r.pass + ' passed, ' + r.fail + ' failed, ' + r.skipped + ' skipped (' + r.seconds.toFixed(1) + ' s)' + (r.failedTests.length ? '\n      failed: ' + r.failedTests.join('\n              ') : ''));
        });
        const sum = (k) => suites.reduce((a, s) => a + (s[k] || 0), 0);
        res.parts[part] = { ok: suites.every((s) => !s.missing && s.fail === 0 && s.exitCode === 0), suites, tests: sum('tests'), pass: sum('pass'), fail: sum('fail'), skipped: sum('skipped') };
      }
    }
  } catch (e) { runnerError = e.stack || String(e); log('RUNNER ERROR: ' + runnerError); }
  res.finished = new Date().toISOString(); res.runnerError = runnerError;
  res.result = runnerError ? 'ERROR' : Object.values(res.parts).every((p) => p.ok) ? 'PASS' : 'FAIL';
  res.notRun = Object.entries(res.parts).filter(([, p]) => p.notRun).map(([k, p]) => k + ': ' + p.reason);
  fs.writeFileSync(path.join(dir, 'results.json'), JSON.stringify(res, null, 1) + '\n');
  const lines = ['EightMax Test Workbench 0.37.0 Milestone 2 - test results (' + o.mode + ')', '', 'RESULT: ' + res.result + (res.notRun.length ? ' (parts not run here: ' + res.notRun.join('; ') + ')' : ''), ''];
  for (const [k, p] of Object.entries(res.parts)) {
    if (k === 'startup') { lines.push('Startup verification: ' + (p.ok ? 'PASS' : 'FAIL')); for (const c of p.checks) lines.push('  ' + (c.ok ? 'PASS ' : 'FAIL ') + c.name + (c.ok ? '' : ': ' + c.detail)); }
    else if (k === 'windows') { if (p.notRun) lines.push('Simulator windows: NOT RUN (' + p.reason + ')'); else { lines.push('Simulator windows (autoplay, no input): ' + (p.ok ? 'PASS' : 'FAIL')); for (const r of p.runs) lines.push('  ' + (r.ok ? 'PASS ' : 'FAIL ') + r.format + ': hands per table ' + JSON.stringify(r.hands) + (r.problems.length ? ' - ' + r.problems.join('; ') : '')); } }
    else { lines.push(LABEL[k] + ': ' + (p.ok ? 'PASS' : 'FAIL') + ' - ' + p.pass + ' passed, ' + p.fail + ' failed, ' + p.skipped + ' skipped in ' + p.suites.length + ' suites'); for (const s of p.suites.filter((x) => x.missing || x.fail || x.exitCode)) lines.push('  FAILED ' + s.file + (s.failedTests ? ': ' + s.failedTests.join('; ') : ' (missing)')); }
    lines.push('');
  }
  if (runnerError) lines.push('The test runner itself failed: ' + runnerError.split('\n')[0], '');
  lines.push('What this tested: six-max and eight-max tournament simulation (setup, rules, side pots, eliminations, positions, action order,', 'chip conservation) checked by an independent audit, the Workbench reading and playing those tables, and the Milestone 1 / 4.0 regression.', 'No solver was used. Input is only ever sent to the bundled simulator. Results folder:', '  ' + dir);
  fs.writeFileSync(path.join(dir, 'SUMMARY.txt'), lines.join('\r\n') + '\r\n');
  const zip = dir + '.zip'; try { M1.writeZip(zip, dir); log('Diagnostic ZIP: ' + zip); } catch (e) { log('The diagnostic ZIP could not be written: ' + e.message); }
  fs.writeFileSync(path.join(root, 'last-0370m2-run.txt'), dir + '\r\n' + zip + '\r\n' + res.result + '\r\n');
  log('RESULT: ' + res.result + (res.notRun.length ? ' (not run here: ' + res.notRun.join('; ') + ')' : ''));
  process.exit(res.result === 'PASS' ? 0 : res.result === 'FAIL' ? 1 : 2);
}

if (require.main === module) main().catch((e) => { console.error(e.stack || e); process.exit(2); });
module.exports = { GAMEPLAY, WORKBENCH, REGRESSION, MODES, startupChecks };
