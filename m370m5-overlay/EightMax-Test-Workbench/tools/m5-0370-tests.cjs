'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 5 - the test runner behind RUN-0370-MILESTONE5-TESTS.cmd (also runs on Linux for CI).
 *
 *   node tools/m5-0370-tests.cjs --mode startup|tournament|icm|campaign|regression|windows|all [--out <results root>] [--per-format N]
 *
 *   startup     startup verification: application files and SHA-256 (tools/release-integrity.cjs), bundled Node.js, the Milestone 5
 *               modules load, every built-in structure preset and payout preset validates, the fixed-blind tournament is unchanged
 *               (default 0.5 / 1 BB, individual ante 0.1 BB), ICM is analysis only (not used by any gameplay, capture or input module),
 *               no solver connected, decision execution disabled, the embedded EightMax 5.1 unchanged. About 1 min.
 *   tournament  blind structures, antes, breaks, presets, payouts, finishing places, the tournament session (clock, pause, resume,
 *               restart, versioned save / load, corrupted and incompatible saves refused), the Workbench's hand tracking across blind
 *               levels and the release wiring.
 *   icm         the offline ICM calculator against the exact reference cases (examples/icm/icm-reference-0370m5.json) and its isolation.
 *   campaign    complete deterministic HEADLESS tournaments: --per-format (default 1000) for six-max AND eight-max, every hand, level,
 *               break, place and prize checked by the independent audit (tools/tournament-campaign-0370m5.cjs). About 1 min.
 *   regression  Milestones 4, 3, 2, 1 and 4.0 (the Milestone 4 runner's lists), unchanged. About 10-15 minutes.
 *   windows     Windows only: a tournament session in a REAL simulator window for six-max and eight-max (progressive blinds, payouts,
 *               pause, resume, save, a new simulator process resumed from the save and played to the end; tools/
 *               tournament-session-windows-0370m5.cjs), then the Milestone 3 regression with real windows. Windows open and close by
 *               themselves; no input is sent and the mouse is not moved.
 *   all         every part above (windows only on Windows).
 *
 * Results go OUTSIDE the application folder (default %LOCALAPPDATA%\EightMax-Test-Workbench\TestResults on Windows, the OS temp folder
 * elsewhere): Milestone0.37.0-M5-<date>-<time>-<mode> with SUMMARY.txt, results.json, progress.log, TAP files, environment.txt, the
 * campaign and window reports, and a diagnostic ZIP beside them. A part that cannot run here is NOT RUN, never passed.
 * Exit codes: 0 PASS, 1 FAIL, 2 runner error.
 */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), cp = require('node:child_process'), crypto = require('node:crypto');
const M1 = require('./m1-0370-tests.cjs'), M4 = require('./m4-0370-tests.cjs');

const APP = path.resolve(__dirname, '..');
const RELEASE_FILE = 'release-0370-m5.json';
const MW51 = 'b3e675bfe2ae231e7d637de07886af6b511905d5225db96fe12ce2c3ccab2f72';
const TOURNAMENT = ['tests/tournament-structure-0370m5.test.cjs', 'tests/tournament-session-0370m5.test.cjs', 'tests/tournament-tracking-0370m5.test.cjs', 'tests/tournament-ui-0370m5.test.cjs', 'tests/release-0370m5.test.cjs'];
const ICM = ['tests/icm-0370m5.test.cjs'];
const CAMPAIGN_TEST = ['tests/tournament-campaign-0370m5.test.cjs'];
const REGRESSION = [...M4.ENGINE, ...M4.STRATEGY, ...M4.INTERFACE, ...M4.REGRESSION].filter((f, i, a) => a.indexOf(f) === i && !TOURNAMENT.includes(f));
const MODES = { startup: ['startup'], tournament: ['tournament'], icm: ['icm'], campaign: ['campaign'], regression: ['regression'], windows: ['windows'],
  all: ['startup', 'tournament', 'icm', 'campaign', 'regression', 'windows'] };   // windows is reported NOT RUN off Windows
const LABEL = { tournament: 'Tournament structures, antes, payouts, session, save / load, tracking', icm: 'Offline ICM calculator (reference cases, isolation)', regression: 'Milestone 4, 3, 2, 1 and 4.0 regression' };
const LISTS = { tournament: TOURNAMENT, icm: ICM, regression: REGRESSION };
// the modules that decide, capture or send input: none of them may refer to the ICM calculator
const GAMEPLAY_MODULES = ['src/engine.js', 'src/sim-tournament.js', 'src/sim-cash.js', 'src/fixture-dealer.js', 'src/hand-state.js', 'src/simulator-controls.js', 'src/sim-audit.js', 'src/hand-ledger.js', 'tools/test-table-035.cjs'];

function args() {
  const a = process.argv.slice(2), o = { mode: 'all', out: null, perFormat: 1000 };
  for (let i = 0; i < a.length; i++) { if (a[i] === '--mode') o.mode = a[++i]; else if (a[i] === '--out') o.out = a[++i]; else if (a[i] === '--per-format') o.perFormat = Number(a[++i]); }
  if (!MODES[o.mode]) { console.error('Unknown mode ' + o.mode + ' (' + Object.keys(MODES).join(', ') + ')'); process.exit(2); }
  if (!(o.perFormat >= 1)) { console.error('--per-format must be 1 or more'); process.exit(2); }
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
  const skippedTests = [...(r.stdout || '').matchAll(/^ok \d+ - (.*) # SKIP(.*)$/gm)].map((m) => m[1] + ' (' + m[2].trim() + ')');
  return { file, tests: num('tests'), pass: num('pass'), fail: num('fail'), skipped: num('skipped'), cancelled: num('cancelled'), exitCode: r.status, error: r.error ? String(r.error) : null, seconds: (Date.now() - t0) / 1000, failedTests: failed, skippedTests };
}

function startupChecks() {
  const checks = [], check = (name, fn) => { try { const d = fn(); checks.push({ name, ok: true, detail: d || '' }); } catch (e) { checks.push({ name, ok: false, detail: e.message }); } };
  const must = (x, m) => { if (!x) throw new Error(m); };
  check('application files present', () => { const need = ['START.html', 'dashboard.html', 'SHA256SUMS.txt', 'release-integrity-policy.json', RELEASE_FILE, 'src/tournament-structure.js', 'src/icm.js', 'src/tournament-ui.js', 'src/sim-tournament.js', 'src/sim-audit.js', 'src/hand-ledger.js', 'src/fixture-dealer.js', 'tools/test-table-035.cjs', 'tools/tournament-campaign-0370m5.cjs', 'tools/tournament-session-windows-0370m5.cjs', 'examples/icm/icm-reference-0370m5.json', 'windows/Configure-Simulator.ps1', 'desktop/bin/EightMaxTestTable.exe', 'native/mwcli.exe']; const miss = need.filter((f) => !fs.existsSync(path.join(APP, f))); must(!miss.length, 'missing: ' + miss.join(', ')); return need.length + ' files'; });
  check('package integrity (SHA256SUMS.txt, tools/release-integrity.cjs)', () => { const r = cp.spawnSync(process.execPath, [path.join(APP, 'tools', 'release-integrity.cjs'), '--root', APP], { encoding: 'utf8' }); must(r.status === 0, 'release-integrity exit ' + r.status + ': ' + (r.stdout + r.stderr).slice(-600)); return (r.stdout || '').trim().split('\n').slice(-1)[0]; });
  check('bundled Node.js runtime', () => { const n = path.join(APP, 'runtime', 'node', 'node.exe'); must(fs.existsSync(n), 'runtime\\node\\node.exe missing'); return 'this run uses Node ' + process.version; });
  check('the Milestone 5 modules load; every structure preset and payout preset validates', () => {
    const TS = require(path.join(APP, 'src', 'tournament-structure.js')); require(path.join(APP, 'src', 'icm.js')); require(path.join(APP, 'src', 'sim-tournament.js'));
    for (const id of Object.keys(TS.PRESETS)) TS.assertStructure(TS.preset(id));
    for (const id of Object.keys(TS.PAYOUT_PRESETS)) TS.assertPayouts(TS.payoutPreset(id, 1000), 8);
    return Object.keys(TS.PRESETS).length + ' structure presets, ' + Object.keys(TS.PAYOUT_PRESETS).length + ' payout presets';
  });
  check('the default tournament is unchanged: fixed blinds 0.5 / 1 BB, individual ante 0.1 BB', () => {
    const ST = require(path.join(APP, 'src', 'sim-tournament.js')), TS = require(path.join(APP, 'src', 'tournament-structure.js'));
    for (const f of ST.SIMULATOR_FORMATS) { const s = ST.setupFromOptions({ format: f }).setup; must(s.blinds.sb * 2 === s.blinds.bb && s.blinds.ante * 10 === s.blinds.bb, f + ' blinds ' + JSON.stringify(s.blinds)); must(s.structure.progression === 'fixed' && s.structure.anteType === 'individual', f + ' structure'); }
    must(TS.DEFAULT_PRESET === 'fixed-25bb', 'default preset'); return ST.SIMULATOR_FORMATS.join(', ') + ': 50 / 100, ante 10, fixed';
  });
  check('ICM is analysis only: no gameplay, capture or input module refers to it', () => {
    const hits = GAMEPLAY_MODULES.filter((f) => /require\([^)]*icm|WorkbenchICM/.test(fs.readFileSync(path.join(APP, f), 'utf8'))); must(!hits.length, 'refers to ICM: ' + hits.join(', '));
    const icm = require(path.join(APP, 'src', 'icm.js')).report([3000, 2000, 1000], [500, 300, 200]); must(icm.analyticalOnly === true && icm.connectedToGameplay === false, 'report flags'); return GAMEPLAY_MODULES.length + ' modules checked';
  });
  check('no solver connected, decision execution disabled, the embedded EightMax 5.1 unchanged', () => {
    const rel = JSON.parse(fs.readFileSync(path.join(APP, RELEASE_FILE), 'utf8')); must(rel.nativeDecisionExecution === false && rel.icm.connectedToGameplay === false, 'release record');
    must(Object.values(rel.solverConnection).every((v) => v === false), 'solver connection ' + JSON.stringify(rel.solverConnection));
    const h = crypto.createHash('sha256').update(fs.readFileSync(path.join(APP, 'native', 'mwcli.exe'))).digest('hex'); must(h === MW51, 'native/mwcli.exe changed'); return 'EightMax 5.1 ' + h.slice(0, 16) + '...';
  });
  check('dashboard embeds the Tournament structure and ICM section (START.html)', () => { const h = fs.readFileSync(path.join(APP, 'START.html'), 'utf8'); for (const id of ['ts-nav', 'ts-panel']) must(h.includes('id="' + id + '"'), id); return 'present'; });
  return checks;
}

function campaignPart(dir, per, log) {
  const t0 = Date.now(), r = cp.spawnSync(process.execPath, [path.join(APP, 'tools', 'tournament-campaign-0370m5.cjs'), '--per-format', String(per), '--out', dir], { cwd: APP, encoding: 'utf8', maxBuffer: 64 << 20, env: childEnv(), timeout: 3600000 });
  fs.writeFileSync(path.join(dir, 'campaign.log'), (r.stdout || '') + (r.stderr || ''));
  let rep = null; try { rep = JSON.parse(fs.readFileSync(path.join(dir, 'campaign-0370m5.json'), 'utf8')); } catch (e) { /* none */ }
  const formats = rep ? Object.fromEntries(Object.entries(rep.formats).map(([k, f]) => [k, { tournaments: f.tournaments, complete: f.complete, auditProblems: f.auditProblems, hands: f.hands, savedAndResumed: f.savedAndResumed, levelChanges: f.levelChanges, breaks: f.breaks }])) : null;
  const ok = r.status === 0 && !!rep && Object.values(rep.formats).every((f) => f.tournaments === per && f.complete === per && f.auditProblems === 0);
  for (const [k, f] of Object.entries(formats || {})) log('  ' + (f.complete === per && f.auditProblems === 0 ? 'PASS ' : 'FAIL ') + k + ': ' + f.complete + ' / ' + f.tournaments + ' complete, ' + f.hands + ' hands, ' + f.auditProblems + ' audit problems, ' + f.savedAndResumed + ' saved and resumed, ' + f.levelChanges + ' level changes, ' + f.breaks + ' breaks');
  return { ok, perFormat: per, exitCode: r.status, formats, failures: rep ? rep.failures.slice(0, 20) : null, seconds: (Date.now() - t0) / 1000 };
}

function windowsPart(dir, log) {
  const runs = [];
  for (const f of ['tournament-6max', 'tournament-8max']) {
    log('  tournament session in a real window: ' + f + ' (turbo by hands, big-blind ante, 3 places paid; pause, resume, save, a new process resumed from the save) ...');
    const out = path.join(dir, 'tournament-session-' + f + '.json');
    const r = cp.spawnSync(process.execPath, [path.join(APP, 'tools', 'tournament-session-windows-0370m5.cjs'), '--format', f, '--out', out, '--work', path.join(dir, 'session-work-' + f)], { cwd: APP, encoding: 'utf8', maxBuffer: 64 << 20, env: childEnv(), timeout: 1800000 });
    fs.writeFileSync(path.join(dir, 'tournament-session-' + f + '.log'), (r.stdout || '') + (r.stderr || ''));
    runs.push({ name: 'tournament session ' + f, ok: r.status === 0, exitCode: r.status }); log('      ' + (r.status === 0 ? 'PASS' : 'FAIL') + ' (exit ' + r.status + ')\n' + (r.stdout || '').trim().split('\n').slice(-12).map((l) => '      ' + l).join('\n'));
  }
  log('  Milestone 3 regression with real simulator windows (tools/m3-0370-tests.cjs --mode windows; autoplay, no input) ...');
  const r = cp.spawnSync(process.execPath, [path.join(APP, 'tools', 'm3-0370-tests.cjs'), '--mode', 'windows', '--out', path.join(dir, 'm3-windows')], { cwd: APP, encoding: 'utf8', maxBuffer: 64 << 20, env: childEnv(), timeout: 3600000 });
  fs.writeFileSync(path.join(dir, 'm3-windows.log'), (r.stdout || '') + (r.stderr || '')); runs.push({ name: 'Milestone 3 windows regression', ok: r.status === 0, exitCode: r.status });
  log('      ' + (r.status === 0 ? 'PASS' : 'FAIL') + ' (exit ' + r.status + ')');
  return { ok: runs.every((x) => x.ok), runs };
}

async function main() {
  const o = args(); const root = o.out || defaultRoot();
  const dir = path.join(root, 'Milestone0.37.0-M5-' + stampNow() + '-' + o.mode); fs.mkdirSync(dir, { recursive: true });
  const rel = path.relative(APP, dir); if (!rel.startsWith('..') && !path.isAbsolute(rel)) { console.error('Refusing to write results inside the application folder: ' + dir); process.exit(2); }
  const res = { format: 'eightmax-0370m5-test-results', version: 1, release: '0.37.0 Milestone 5', mode: o.mode, started: new Date().toISOString(), app: APP, platform: process.platform + ' ' + os.release() + ' ' + process.arch, node: process.version, cpus: os.cpus().length, memoryGiB: +(os.totalmem() / 2 ** 30).toFixed(1), parts: {} };
  fs.writeFileSync(path.join(dir, 'environment.txt'), ['application ' + APP, 'platform ' + res.platform, 'node ' + process.execPath + ' ' + process.version, 'cpus ' + res.cpus + ' (' + (os.cpus()[0] || {}).model + ')', 'memory ' + res.memoryGiB + ' GiB', 'mode ' + o.mode, 'campaign per format ' + o.perFormat, ''].join('\r\n'));
  const log = (t) => { process.stdout.write(t + '\n'); fs.appendFileSync(path.join(dir, 'progress.log'), new Date().toISOString() + ' ' + t + '\n'); };
  const logChecks = (c) => { for (const x of c) log('  ' + (x.ok ? 'PASS ' : 'FAIL ') + x.name + (x.detail ? ' - ' + x.detail : '')); };
  const suitesPart = (part, list) => {
    log('[' + part + '] ' + (LABEL[part] || part) + ': ' + list.length + ' suites'); const suites = [];
    list.forEach((f, i) => {
      if (!fs.existsSync(path.join(APP, f))) { suites.push({ file: f, missing: true, fail: 1 }); log('  (' + (i + 1) + '/' + list.length + ') MISSING ' + f); return; }
      log('  (' + (i + 1) + '/' + list.length + ') ' + f + ' ...'); const r = runSuite(f, dir); suites.push(r);
      log('      ' + (r.fail === 0 && r.exitCode === 0 ? 'PASS' : 'FAIL') + '  ' + r.pass + ' passed, ' + r.fail + ' failed, ' + r.skipped + ' skipped (' + r.seconds.toFixed(1) + ' s)' + (r.failedTests.length ? '\n      failed: ' + r.failedTests.join('\n      failed: ') : ''));
    });
    const sum = (k) => suites.reduce((a, s) => a + (s[k] || 0), 0);
    return { ok: suites.every((s) => !s.missing && s.fail === 0 && s.exitCode === 0), suites, tests: sum('tests'), pass: sum('pass'), fail: sum('fail'), skipped: sum('skipped') };
  };
  let runnerError = null;
  try {
    for (const part of MODES[o.mode]) {
      if (part === 'startup') { log('[startup] Startup verification ...'); const c = startupChecks(); res.parts.startup = { ok: c.every((x) => x.ok), checks: c }; logChecks(c); }
      else if (part === 'campaign') {
        log('[campaign] ' + o.perFormat + ' complete headless tournaments per format (six-max, eight-max), every hand audited ...');
        const c = campaignPart(dir, o.perFormat, log); const t = o.perFormat === 1000 ? suitesPart('campaign', CAMPAIGN_TEST) : null;
        res.parts.campaign = { ...c, ok: c.ok && (!t || t.ok), ...(t ? { suites: t.suites, tests: t.tests, pass: t.pass, fail: t.fail, skipped: t.skipped } : {}) };
      } else if (part === 'windows') {
        if (process.platform !== 'win32') { res.parts.windows = { ok: true, notRun: true, reason: 'needs Windows (real simulator windows)' }; log('[windows] NOT RUN: needs Windows (real simulator windows). This is not a pass.'); continue; }
        log('[windows] Real simulator windows (autoplay: no input, the mouse is not moved) ...'); res.parts.windows = windowsPart(dir, log);
      } else res.parts[part] = suitesPart(part, LISTS[part]);
    }
  } catch (e) { runnerError = e.stack || String(e); log('RUNNER ERROR: ' + runnerError); }
  res.finished = new Date().toISOString(); res.runnerError = runnerError;
  res.result = runnerError ? 'ERROR' : Object.values(res.parts).every((p) => p.ok) ? 'PASS' : 'FAIL';
  res.notRun = Object.entries(res.parts).filter(([, p]) => p.notRun).map(([k, p]) => k + ': ' + p.reason);
  res.skipped = Object.values(res.parts).flatMap((p) => (p.suites || []).flatMap((s) => (s.skippedTests || []).map((t) => s.file + ': ' + t)));
  fs.writeFileSync(path.join(dir, 'results.json'), JSON.stringify(res, null, 1) + '\n');
  const lines = ['EightMax Test Workbench 0.37.0 Milestone 5 - test results (' + o.mode + ')', '', 'RESULT: ' + res.result + (res.notRun.length ? ' (parts not run here: ' + res.notRun.join('; ') + ')' : ''), ''];
  for (const [k, p] of Object.entries(res.parts)) {
    if (k === 'startup') { lines.push('Startup verification: ' + (p.ok ? 'PASS' : 'FAIL')); for (const c of p.checks) lines.push('  ' + (c.ok ? 'PASS ' : 'FAIL ') + c.name + (c.ok ? '' : ': ' + c.detail)); }
    else if (k === 'campaign') { lines.push('Headless tournament campaign (' + p.perFormat + ' per format): ' + (p.ok ? 'PASS' : 'FAIL')); for (const [f, x] of Object.entries(p.formats || {})) lines.push('  ' + f + ': ' + x.complete + ' / ' + x.tournaments + ' complete, ' + x.hands + ' hands, ' + x.auditProblems + ' audit problems'); }
    else if (k === 'windows') { if (p.notRun) lines.push('Simulator windows: NOT RUN (' + p.reason + ')'); else { lines.push('Simulator windows (autoplay, no input): ' + (p.ok ? 'PASS' : 'FAIL')); for (const r of p.runs) lines.push('  ' + (r.ok ? 'PASS ' : 'FAIL ') + r.name + ' (exit ' + r.exitCode + ')'); } }
    else { lines.push(LABEL[k] + ': ' + (p.ok ? 'PASS' : 'FAIL') + ' - ' + p.pass + ' passed, ' + p.fail + ' failed, ' + p.skipped + ' skipped in ' + p.suites.length + ' suites'); for (const s of p.suites.filter((x) => x.missing || x.fail || x.exitCode)) lines.push('  FAIL ' + s.file + (s.missing ? ' (missing)' : ': ' + (s.failedTests || []).join('; '))); }
    lines.push('');
  }
  if (res.skipped.length) lines.push('Skipped tests (not passed):', ...res.skipped.map((s) => '  ' + s), '');
  if (runnerError) lines.push('The test runner itself failed: ' + runnerError.split('\n')[0], '');
  lines.push('What this tested: blind structures (time and hand-count levels, breaks, turbo / hyper-turbo / custom presets), antes (none,', 'individual, big-blind), payouts and finishing places, the tournament session (clock, pause, resume, restart, versioned save / load),', 'the offline ICM calculator (analysis only, never used by gameplay), complete headless tournaments with an independent audit, and the', 'Milestone 4 / 3 / 2 / 1 / 4.0 regression. Decisions are scripted test decisions: no solver is connected. Results folder:', '  ' + dir);
  fs.writeFileSync(path.join(dir, 'SUMMARY.txt'), lines.join('\r\n') + '\r\n');
  const zip = dir + '.zip'; try { M1.writeZip(zip, dir); log('Diagnostic ZIP: ' + zip); } catch (e) { log('The diagnostic ZIP could not be written: ' + e.message); }
  fs.writeFileSync(path.join(root, 'last-0370m5-run.txt'), dir + '\r\n' + zip + '\r\n' + res.result + '\r\n');
  log('RESULT: ' + res.result + (res.notRun.length ? ' (not run here: ' + res.notRun.join('; ') + ')' : ''));
  process.exit(res.result === 'PASS' ? 0 : res.result === 'FAIL' ? 1 : 2);
}

if (require.main === module) main().catch((e) => { console.error(e.stack || e); process.exit(2); });
module.exports = { TOURNAMENT, ICM, CAMPAIGN_TEST, REGRESSION, MODES, GAMEPLAY_MODULES, startupChecks, RELEASE_FILE };
