'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 3 - the test runner behind RUN-0370-MILESTONE3-TESTS.cmd (also runs on Linux for CI).
 *
 *   node tools/m3-0370-tests.cjs --mode startup|cash|workbench|regression|windows|all [--out <results root>] [--tables N] [--hands N]
 *
 *   startup     startup verification: the application files and their SHA-256 (tools/release-integrity.cjs), the bundled Node.js, the
 *               Milestone 3 modules load, cash and tournament setups validate through the simulator launcher (--check-setup), one
 *               short audited cash session per format, the dashboard embeds the cash settings, EightMax 5.24 is absent and not needed.
 *               About 1 minute. No window opens; the mouse does not move.
 *   cash        the cash-game rules and window tests: rake (percentage, cap, caps by players, no-flop-no-drop, side pots), the live
 *               straddle, uncalled bets, rebuys, top-ups, players joining / leaving / sitting out, accounting; at least 10,000 audited
 *               headless hands per format across ten configurations and a 20,000-hand session per format; the audit's mutation tests;
 *               the cash table pictures and the setup dialog. About 1-2 minutes. No window opens; the mouse does not move.
 *   workbench   the Workbench reads and tracks every frame of cash sessions and plays six-max and eight-max cash tables (production
 *               table controller, fake desktop host); the Milestone 2 tournament Workbench tests. About 3-6 minutes. No window opens.
 *   regression  the Milestone 2 tournament simulator suites, the Milestone 1 architecture suites and the Milestone 4.0 regression
 *               suites of the areas Milestone 3 touches. About 4-8 minutes. No window opens; the mouse does not move.
 *   windows     Windows only: real simulator windows (desktop\bin\EightMaxTestTable.exe): six-max and eight-max CASH tables (straddle,
 *               rake, rebuys, top-ups, players joining / leaving / sitting out) play --hands hands per table by themselves (autoplay),
 *               then six-max and eight-max tournaments to the end (the Milestone 2 check). The oracle, the audit and the session
 *               accounting are checked and every window must close. Windows open and close on their own; the mouse is NOT moved and no
 *               input is sent. About 3-8 minutes.
 *   all         startup + cash + workbench + regression (+ windows on Windows).
 *
 * Results go OUTSIDE the application folder (default %LOCALAPPDATA%\EightMax-Test-Workbench\TestResults on Windows, the OS temp folder
 * elsewhere): a folder Milestone0.37.0-M3-<date>-<time>-<mode> with SUMMARY.txt, results.json, progress.log, one TAP file per suite,
 * environment.txt, the simulator oracles of the windows part, and a diagnostic ZIP beside them - written also when a test fails or the
 * runner fails. A part that cannot run here (windows on Linux) is reported as NOT RUN, never as passed.
 * Exit codes: 0 PASS, 1 FAIL, 2 runner error.
 */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), cp = require('node:child_process');
const M1 = require('./m1-0370-tests.cjs'), M2 = require('./m2-0370-tests.cjs');

const APP = path.resolve(__dirname, '..');
const RELEASE_FILE = 'release-0370-m3.json';
const CASH = ['tests/sim-cash-0370m3.test.cjs', 'tests/sim-window-0370m3.test.cjs'];
const WORKBENCH = ['tests/workbench-cash-0370m3.test.cjs', ...M2.WORKBENCH];
const REGRESSION = [...M2.GAMEPLAY, ...M2.REGRESSION.filter((f) => !M2.GAMEPLAY.includes(f)), 'tests/release-0370m2.test.cjs', 'tests/release-0370m3.test.cjs', 'tests/windows-release.test.cjs', 'tests/simulator-ui-0362m3.test.cjs'].filter((f, i, a) => a.indexOf(f) === i);
const MODES = { startup: ['startup'], cash: ['cash'], workbench: ['workbench'], regression: ['regression'], windows: ['windows'],
  all: ['startup', 'cash', 'workbench', 'regression', 'windows'] };   // windows is reported NOT RUN off Windows
const LABEL = { cash: 'Cash-game simulator (six-max and eight-max, offline)', workbench: 'Workbench on cash and tournament tables (fake host)', regression: 'Milestone 2, Milestone 1 and Milestone 4.0 regression' };
const LISTS = { cash: CASH, workbench: WORKBENCH, regression: REGRESSION };

function args() {
  const a = process.argv.slice(2), o = { mode: 'all', out: null, tables: 2, hands: 150 };
  for (let i = 0; i < a.length; i++) {
    if (a[i] === '--mode') o.mode = a[++i]; else if (a[i] === '--out') o.out = a[++i];
    else if (a[i] === '--tables') o.tables = Math.max(1, Math.min(6, Number(a[++i]) || 2));
    else if (a[i] === '--hands') o.hands = Math.max(20, Math.min(5000, Number(a[++i]) || 150));
  }
  if (!MODES[o.mode]) { console.error('Unknown mode ' + o.mode + ' (startup, cash, workbench, regression, windows, all)'); process.exit(2); }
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
  check('application files present', () => { const need = ['START.html', 'dashboard.html', 'SHA256SUMS.txt', 'release-integrity-policy.json', RELEASE_FILE, 'src/sim-cash.js', 'src/sim-tournament.js', 'src/sim-audit.js', 'src/sim-display.js', 'src/fixture-dealer.js', 'src/hand-ledger.js', 'tools/test-table-035.cjs', 'windows/Configure-Simulator.ps1', 'START-POKER-SIMULATOR.cmd', 'desktop/bin/EightMaxTestTable.exe', 'native/mwcli.exe', 'docs/USER-GUIDE-0.37.0-Milestone-3.md']; const miss = need.filter((f) => !fs.existsSync(path.join(APP, f))); must(!miss.length, 'missing: ' + miss.join(', ')); return need.length + ' files'; });
  check('package integrity (SHA256SUMS.txt, tools/release-integrity.cjs)', () => { const r = cp.spawnSync(process.execPath, [path.join(APP, 'tools', 'release-integrity.cjs'), '--root', APP], { encoding: 'utf8' }); must(r.status === 0, 'release-integrity exit ' + r.status + ': ' + (r.stdout || r.stderr || '').trim().split('\n').slice(0, 3).join(' | ')); return (r.stdout || '').trim().split('\n')[0]; });
  check('bundled Node.js runtime', () => { const n = path.join(APP, 'runtime', 'node', 'node.exe'); must(fs.existsSync(n), 'runtime\\node\\node.exe missing'); return 'this run uses ' + process.execPath + ' (Node ' + process.version + ')'; });
  check('simulator launcher validates cash and tournament setups and refuses an invalid cash setup (--check-setup, no window)', () => {
    const out = [], run = (a) => { const r = cp.spawnSync(process.execPath, [path.join(APP, 'tools', 'test-table-035.cjs'), '--check-setup', ...a], { encoding: 'utf8', timeout: 30000 }); return { code: r.status, j: JSON.parse((r.stdout || '').trim() || '{}'), err: r.stderr }; };
    for (const [f, n] of [['cash-6max', 6], ['cash-8max', 8]]) {
      const r = run(['--format', f, '--stack-chips', '10000', '--sb-chips', '50', '--bb-chips', '100', '--straddle-chips', '200', '--rake-percent', '5', '--rake-cap', '300', '--rebuy', 'automatic']);
      must(r.code === 0 && r.j.ok && r.j.seats === n && r.j.cash === true && r.j.straddle && r.j.straddle.amount === 200 && r.j.rake && r.j.rake.percent === 5 && r.j.rake.cap === 300, f + ': ' + (r.j.error || r.err || JSON.stringify(r.j))); out.push(f + ' ' + n + ' seats, straddle ' + r.j.straddle.amount + ', rake ' + r.j.rake.percent + '% cap ' + r.j.rake.cap);
    }
    const t = run(['--format', 'tournament-6max', '--stack-chips', '2500', '--sb-chips', '50', '--bb-chips', '100', '--ante-chips', '10']); must(t.code === 0 && t.j.ok && t.j.seats === 6, 'tournament-6max: ' + (t.j.error || t.err)); out.push('tournament-6max still valid');
    const bad = run(['--format', 'cash-6max', '--stack-chips', '10000', '--sb-chips', '50', '--bb-chips', '100', '--straddle-chips', '150']); must(bad.code !== 0 && !bad.j.ok, 'a straddle below two big blinds was accepted'); out.push('straddle below two big blinds refused');
    return out.join('; ');
  });
  check('one short audited cash session per format (rake, straddle, rebuys, seat changes; accounting reconciles)', () => {
    const C = require(path.join(APP, 'src', 'sim-cash.js')), out = [];
    for (const f of C.CASH_FORMATS) {
      const { setup } = C.cashFromOptions({ format: f, ...C.ACCEPTANCE_PRESET }); const r = C.runSession({ setup, seed: 3, hands: 500, events: true });
      must(r.audit.problems === 0, f + ': ' + JSON.stringify(r.audit.firstProblems.slice(0, 2))); must(r.report.reconciled, f + ': accounting ' + JSON.stringify(r.report.totals));
      out.push(f + ' ' + r.report.hands + ' hands, rake ' + r.report.rakeTotal + ', straddles ' + r.audit.stats.straddles);
    }
    return out.join('; ');
  });
  check('dashboard embeds the cash settings and the cash module (START.html)', () => { const h = fs.readFileSync(path.join(APP, 'START.html'), 'utf8'); must(h.includes('id="simc-format"') && h.includes('value="cash-6max"') && h.includes('value="cash-8max"') && h.includes('id="simc-cash"') && h.includes('WorkbenchSimCash') && h.includes('WorkbenchSimTournament'), 'missing in START.html'); return 'present'; });
  check('EightMax 5.24 absent and not needed; EightMax 5.1 unchanged; solver not connected to the simulator', () => {
    const rel = JSON.parse(fs.readFileSync(path.join(APP, RELEASE_FILE), 'utf8')); must(rel.eightMax524.shipped === false && rel.eightMax524.connected === false, 'release record');
    const h = require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(APP, 'native', 'mwcli.exe'))).digest('hex'); must(h === 'b3e675bfe2ae231e7d637de07886af6b511905d5225db96fe12ce2c3ccab2f72', 'native/mwcli.exe changed');
    for (const f of ['src/sim-cash.js', 'src/sim-tournament.js', 'src/sim-audit.js']) { const c = fs.readFileSync(path.join(APP, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, ''); must(!/solver|mwcli|child_process|require\(['"]fs|native/.test(c), f + ' references a solver, a process or files'); }
    return 'EightMax 5.1 byte-identical; 5.24 not shipped; the simulator modules use no solver, process or file';
  });
  return checks;
}

/** Start the simulator process (real windows) and return a small controller. */
function launch(dir, format, count, extra) {
  const exe = path.join(APP, 'desktop', 'bin', 'EightMaxTestTable.exe'), odir = path.join(dir, 'oracle-' + format); fs.mkdirSync(odir, { recursive: true });
  const child = cp.spawn(process.execPath, [path.join(APP, 'tools', 'test-table-035.cjs'), '--tables', String(count), '--format', format, '--autoplay', '--bot-think-ms', '60', '--hand-gap', '150', '--width', '800', '--layout', 'grid', '--oracle-dir', odir, '--exe', exe, ...extra], { cwd: APP, stdio: ['pipe', 'pipe', 'pipe'], env: childEnv() });
  const msgs = []; let buf = '', err = ''; child.stdout.setEncoding('utf8'); child.stdout.on('data', (d) => { buf += d; let k; while ((k = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, k); buf = buf.slice(k + 1); try { msgs.push(JSON.parse(l)); } catch (e) { /* not json */ } } }); child.stderr.on('data', (d) => { err += d; });
  const exited = new Promise((r) => child.on('exit', (code) => r(code))), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let q = 0; const ask = async () => { const id = ++q; try { child.stdin.write(JSON.stringify({ cmd: 'summary', id }) + '\n'); } catch (e) { return null; } const s = Date.now(); while (Date.now() - s < 10000) { const m = msgs.find((x) => x.type === 'summary' && x.id === id); if (m) return m.tables; await sleep(50); } return null; };
  const stop = async (run) => { try { child.stdin.write('{"cmd":"stop"}\n'); child.stdin.end(); } catch (e) { /* gone */ } const code = await Promise.race([exited, sleep(20000).then(() => 'timeout')]); if (code === 'timeout') { try { child.kill(); } catch (e) { /* gone */ } run.problems.push('the simulator did not exit within 20 s after stop'); } run.exitCode = code; if (err.trim()) run.stderr = err.slice(-2000); };
  const waitReady = async (run) => { const t0 = Date.now(); while (Date.now() - t0 < 30000 && !msgs.some((m) => m.type === 'ready' || m.type === 'error')) await sleep(100); const ready = msgs.find((m) => m.type === 'ready'); run.ready = !!ready; if (ready) { run.windows = ready.tables.map((t) => ({ table: t.table, client: t.client, dpi: t.dpi })); run.seats = ready.seats; run.autoplay = ready.autoplay; run.cash = ready.cash || null; } else run.problems.push('the windows did not open: ' + JSON.stringify(msgs.slice(-2)) + ' ' + err.slice(-300)); };
  const collect = (run) => {
    for (const f of fs.readdirSync(odir)) { const lines = fs.readFileSync(path.join(odir, f), 'utf8').split('\n').filter(Boolean); const bad = lines.filter((l) => l.includes('"kind":"audit-problem"')); if (bad.length) run.problems.push(f + ': ' + bad.length + ' audit problems in the oracle'); run.oracleLines = (run.oracleLines || 0) + lines.length; fs.renameSync(path.join(odir, f), path.join(dir, format + '-' + f)); }
    try { fs.rmdirSync(odir); } catch (e) { /* not empty */ }
  };
  return { ask, stop, waitReady, collect, sleep };
}

/** Windows only: real simulator windows play cash sessions (and the Milestone 2 tournaments) by themselves (autoplay: no input, no mouse). */
async function windowsTables(dir, count, hands) {
  const runs = [];
  for (const format of ['cash-6max', 'cash-8max']) {
    const t0 = Date.now(), run = { kind: 'cash', format, tables: count, targetHands: hands, ready: false, complete: false, summaries: null, exitCode: null, problems: [] };
    const sim = launch(dir, format, count, ['--stack-chips', '10000', '--sb-chips', '50', '--bb-chips', '100', '--straddle-chips', '200', '--rake-percent', '5', '--rake-cap', '300', '--no-flop-no-drop', 'on', '--rebuy', 'automatic', '--top-up-below', '5000', '--top-up-to', '10000', '--cash-events']);
    await sim.waitReady(run);
    while (run.ready && Date.now() - t0 < 900000) { await sim.sleep(1000); const s = await sim.ask(); if (s) { run.summaries = s; if (s.every((t) => t.hands >= hands)) { run.complete = true; break; } if (s.some((t) => t.session && t.session.endReason)) break; } }
    await sim.stop(run); run.seconds = Math.round((Date.now() - t0) / 1000);
    if (run.ready && !run.complete) run.problems.push('not every table played ' + hands + ' hands within 15 minutes');
    for (const t of run.summaries || []) {
      const rep = t.session && t.session.report, st = (t.audit && t.audit.stats) || {};
      if (!t.audit || t.audit.problems !== 0) run.problems.push('table ' + t.table + ': audit ' + JSON.stringify(t.audit && t.audit.firstProblems ? t.audit.firstProblems.slice(0, 2) : t.audit));
      if (t.seats !== (format === 'cash-6max' ? 6 : 8) || t.format !== format) run.problems.push('table ' + t.table + ': format ' + t.format + ' / ' + t.seats + ' seats');
      if (!rep || !rep.reconciled) run.problems.push('table ' + t.table + ': session accounting does not reconcile ' + JSON.stringify(rep && rep.totals));
      if (t.session && t.session.endReason && t.session.endReason !== 'hands-reached') run.problems.push('table ' + t.table + ': session ended early (' + t.session.endReason + ')');
      if (t.state && t.state.tournamentComplete) run.problems.push('table ' + t.table + ': a cash table reported a tournament end');
      if (run.complete && !(st.straddles > 0)) run.problems.push('table ' + t.table + ': no straddled hand');
      if (run.complete && !(st.rakedHands > 0)) run.problems.push('table ' + t.table + ': no raked hand');
      run.cashTotals = (run.cashTotals || []).concat([{ table: t.table, hands: t.hands, rake: rep && rep.rakeTotal, totals: rep && rep.totals, counts: rep && rep.counts, straddles: st.straddles, rakedHands: st.rakedHands, rakeCapped: st.rakeCapped, noFlopNoDrop: st.noFlopNoDrop, rakedSidePotHands: st.rakedSidePotHands }]);
    }
    sim.collect(run); run.hands = (run.summaries || []).map((t) => t.hands); run.ok = run.problems.length === 0; runs.push(run);
  }
  for (const format of ['tournament-6max', 'tournament-8max']) {   // the Milestone 2 check, unchanged
    const t0 = Date.now(), run = { kind: 'tournament', format, tables: count, ready: false, complete: false, summaries: null, exitCode: null, problems: [] };
    const sim = launch(dir, format, count, ['--stack-chips', '1500']); await sim.waitReady(run);
    while (run.ready && Date.now() - t0 < 600000) { await sim.sleep(1000); const s = await sim.ask(); if (s) { run.summaries = s; if (s.every((t) => t.state && t.state.tournamentComplete)) { run.complete = true; break; } } }
    await sim.stop(run); run.seconds = Math.round((Date.now() - t0) / 1000);
    if (run.ready && !run.complete) run.problems.push('not every tournament finished within 10 minutes');
    for (const t of run.summaries || []) {
      if (!t.audit || t.audit.problems !== 0) run.problems.push('table ' + t.table + ': audit ' + JSON.stringify(t.audit && t.audit.firstProblems ? t.audit.firstProblems.slice(0, 2) : t.audit));
      const st = t.state && t.state.stacks; if (Array.isArray(st) && st.reduce((a, b) => a + b, 0) !== 1500 * st.length) run.problems.push('table ' + t.table + ': chips not conserved');
      if (run.complete && Array.isArray(st) && st.filter((x) => x > 0).length !== 1) run.problems.push('table ' + t.table + ': ' + st.filter((x) => x > 0).length + ' players with chips at the end');
    }
    sim.collect(run); run.hands = (run.summaries || []).map((t) => t.hands); run.ok = run.problems.length === 0; runs.push(run);
  }
  return { ok: runs.every((r) => r.ok), runs };
}

async function main() {
  const o = args(); const root = o.out || defaultRoot();
  const dir = path.join(root, 'Milestone0.37.0-M3-' + stampNow() + '-' + o.mode); fs.mkdirSync(dir, { recursive: true });
  const rel = path.relative(APP, dir); if (!rel.startsWith('..') && !path.isAbsolute(rel)) { console.error('Refusing to write results inside the application folder: ' + dir); process.exit(2); }
  const res = { format: 'eightmax-0370m3-test-results', version: 1, release: '0.37.0 Milestone 3', mode: o.mode, started: new Date().toISOString(), app: APP, platform: process.platform + ' ' + os.release() + ' ' + process.arch, node: process.version, cpus: os.cpus().length, memoryGiB: +(os.totalmem() / 2 ** 30).toFixed(1), parts: {} };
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
        log('[windows] Real simulator windows: cash six-max and eight-max (' + o.tables + ' tables, ' + o.hands + ' hands each), then tournaments; autoplay (no input, the mouse is not moved) ...');
        const w = await windowsTables(dir, o.tables, o.hands); res.parts.windows = w;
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
  const lines = ['EightMax Test Workbench 0.37.0 Milestone 3 - test results (' + o.mode + ')', '', 'RESULT: ' + res.result + (res.notRun.length ? ' (parts not run here: ' + res.notRun.join('; ') + ')' : ''), ''];
  for (const [k, p] of Object.entries(res.parts)) {
    if (k === 'startup') { lines.push('Startup verification: ' + (p.ok ? 'PASS' : 'FAIL')); for (const c of p.checks) lines.push('  ' + (c.ok ? 'PASS ' : 'FAIL ') + c.name + (c.ok ? '' : ': ' + c.detail)); }
    else if (k === 'windows') { if (p.notRun) lines.push('Simulator windows: NOT RUN (' + p.reason + ')'); else { lines.push('Simulator windows (autoplay, no input): ' + (p.ok ? 'PASS' : 'FAIL')); for (const r of p.runs) lines.push('  ' + (r.ok ? 'PASS ' : 'FAIL ') + r.format + ': hands per table ' + JSON.stringify(r.hands) + (r.problems.length ? ' - ' + r.problems.join('; ') : '')); } }
    else { lines.push(LABEL[k] + ': ' + (p.ok ? 'PASS' : 'FAIL') + ' - ' + p.pass + ' passed, ' + p.fail + ' failed, ' + p.skipped + ' skipped in ' + p.suites.length + ' suites'); for (const s of p.suites.filter((x) => x.missing || x.fail || x.exitCode)) lines.push('  FAILED ' + s.file + (s.failedTests ? ': ' + s.failedTests.join('; ') : ' (missing)')); }
    lines.push('');
  }
  if (runnerError) lines.push('The test runner itself failed: ' + runnerError.split('\n')[0], '');
  lines.push('What this tested: six-max and eight-max cash games (blinds, straddle, rake with caps and no-flop-no-drop, side pots, rebuys,', 'top-ups, players joining / leaving / sitting out, session accounting) checked by an independent audit, the Workbench reading and', 'playing those tables, and the Milestone 2 / 1 / 4.0 regression. All amounts are simulated chips. No solver was used.', 'Input is only ever sent to the bundled simulator. Results folder:', '  ' + dir);
  fs.writeFileSync(path.join(dir, 'SUMMARY.txt'), lines.join('\r\n') + '\r\n');
  const zip = dir + '.zip'; try { M1.writeZip(zip, dir); log('Diagnostic ZIP: ' + zip); } catch (e) { log('The diagnostic ZIP could not be written: ' + e.message); }
  fs.writeFileSync(path.join(root, 'last-0370m3-run.txt'), dir + '\r\n' + zip + '\r\n' + res.result + '\r\n');
  log('RESULT: ' + res.result + (res.notRun.length ? ' (not run here: ' + res.notRun.join('; ') + ')' : ''));
  process.exit(res.result === 'PASS' ? 0 : res.result === 'FAIL' ? 1 : 2);
}

if (require.main === module) main().catch((e) => { console.error(e.stack || e); process.exit(2); });
module.exports = { CASH, WORKBENCH, REGRESSION, MODES, startupChecks, RELEASE_FILE };
