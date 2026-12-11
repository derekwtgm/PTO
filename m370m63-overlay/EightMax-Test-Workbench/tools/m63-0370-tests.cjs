'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.3 - the test runner behind RUN-0370-MILESTONE6.3-TESTS.cmd (also runs on Linux for CI).
 * Milestone 6.3 is a stability, reliability and performance release: this runner keeps every Milestone 6, 6.1 and 6.2 part unchanged
 * (tools/m62-0370-tests.cjs, same invocations, same limits) and adds the Milestone 6.3 parts.
 *
 *   node tools/m63-0370-tests.cjs --mode startup|safety|state|faults|performance|regression|targeted|windows|sustained|memory|memory1|heavy|
 *                                        capacity|endurance|display|all
 *        [--out <results root>] [--mouse-speed normal|fast|custom] [--speed 400-2800] [--tables 1,2,5,8,10] [--minutes 10]
 *        [--table-format tournament-8max|cash-6max|...] [--display-target 3840x2160@125] [--part-timeout-min 45]
 *
 *   startup ... heavy  as Milestone 6.2 (options A to M and T), with the Milestone 6.3 regressions first in targeted and the Milestone 6.3
 *                release tests in regression; startup also checks that the Milestone 6.3 repairs are present.
 *   targeted     the Milestone 6.3 regressions: journal confirmation of actions that end a hand (before the next hand begins) and the late
 *                journal evidence of an action left unconfirmed (recorded only: the pause stays until Resume and nothing is repeated), the
 *                consistent memory judgement, the raw frame route with its frame pool (chunked, cut and refused transfers), whole capture
 *                scenarios with every fault (eliminations, seat changes, side pots, hand transitions, interrupted captures), the tests of
 *                the capture modules Milestone 6.3 changed; then the Milestone 6.2 and 6.1 regressions and their fixture runs. No windows.
 *   memory1      as Milestone 6.2 (options L, M); option S runs it for 60 minutes: the 10, 20 and 60-minute one-table comparison.
 *   capacity     Windows only (option P): 1, 2, 5, 8 and 10 tables (or --tables) of tournament six-max, tournament eight-max, cash six-max
 *                and cash eight-max (or --table-format), --minutes each (default 5), every fault kind spread over the run; per run the
 *                CPU (machine and per role), memory (free memory, per role working set and private bytes, the unchanged judgement),
 *                latency (decision to confirmed action, waiting for the one mouse, press to confirmation), confirmations and errors.
 *   endurance    Windows only (option R): --tables (default 1) of --table-format (default tournament eight-max) for --minutes (default
 *                120), every fault kind spread over the run, every process judged with the unchanged limits.
 *   display      Windows only (option V): the display must be --display-target (default 3840 x 2160 at 125 %, the target computer);
 *                then the two one-table workloads of option H and a two-table tournament, --minutes each (default 10). The Workbench
 *                host must report the same monitor. On another display nothing is played and the part is NOT a pass.
 *   all          startup, targeted, safety, state, faults, performance, regression, windows (windows only on Windows; sustained,
 *                memory, memory1, heavy, capacity, endurance and display are separate because they are long).
 *
 * Mouse speed, results folder (Milestone0.37.0-M6.3-<date>-<time>-<mode>), diagnostic ZIP (the whole results folder), NOT RUN / TIMED OUT /
 * INTERRUPTED and exit codes as in Milestone 6.2. environment.txt and display.json record the display settings Windows reports (resolution
 * of every monitor, scaling, the Windows pointer speed) - recorded as reported, never assumed.
 */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), cp = require('node:child_process'), crypto = require('node:crypto');
const M1 = require('./m1-0370-tests.cjs'), M5 = require('./m5-0370-tests.cjs'), CAP = require('./capacity-0370m63.cjs');

const APP = path.resolve(__dirname, '..');
const RELEASE_FILE = 'release-0370-m63.json';
const MW51 = 'b3e675bfe2ae231e7d637de07886af6b511905d5225db96fe12ce2c3ccab2f72';
const SAFETY = ['tests/input-safety-0370m6.test.cjs', 'tests/outcome-classes-0370m6.test.cjs', 'tests/http-029.test.cjs', 'tests/input-driver-035.test.cjs', 'tests/input-driver-0362m40.test.cjs', 'tests/windows-findings-0362m3.test.cjs',
  'tests/paused-window-0362m32.test.cjs', 'tests/paused-window-optimized-0362m40.test.cjs', 'tests/lifecycle-0362m2.test.cjs', 'tests/recovery-0362m3.test.cjs', 'tests/simulator-controls-035.test.cjs'];
const STATE = ['tests/state-oracle-0370m6.test.cjs', 'tests/ocr-cache-0370m6.test.cjs', 'tests/late-frame-0370m6.test.cjs', 'tests/cross-check-0370m6.test.cjs', 'tests/negative-0362m3.test.cjs'];
const PERFORMANCE = ['tests/memory-growth-0370m6.test.cjs'];
const RELEASE_TESTS = ['tests/release-0370m63.test.cjs', 'tests/release-0370m62.test.cjs', 'tests/release-0370m61.test.cjs', 'tests/release-0370m6.test.cjs'];
// 0.37.0 M6.2: the Milestone 6.2 regressions, then the Milestone 6.1 regressions (run first by mode targeted, and inside all)
const TARGETED_M62 = ['tests/m62-runner-0370.test.cjs', 'tests/seating-replay-0370m62.test.cjs', 'tests/memory-retention-0370m62.test.cjs', 'tests/tear-probe-0370m62.test.cjs', 'tests/raise-modes-0370m62.test.cjs', 'tests/exclusive-window-0370m62.test.cjs',
  'tests/host-probe-0370m62.test.cjs', 'tests/host-slots-0370m62.test.cjs', 'tests/hand-state.test.cjs', 'tests/windows-findings-0362m3.test.cjs',
  'tests/memory-compaction-0370m62.test.cjs', 'tests/log-compaction-0370m62.test.cjs'];
// 0.37.0 M6.3: the Milestone 6.3 regressions first (journal confirmation and late journal evidence, the consistent memory judgement, the raw
// frame route with its frame pool, the capture scenarios with every fault), then the tests of the modules Milestone 6.3 changed
const TARGETED_M63 = ['tests/m63-runner-0370.test.cjs', 'tests/confirmation-journal-0370m63.test.cjs', 'tests/memory-judgement-0370m63.test.cjs', 'tests/raw-transport-0370m63.test.cjs', 'tests/capture-scenarios-0370m63.test.cjs',
  'tests/action-log-0370m63.test.cjs', 'tests/dealer-record-0370m63.test.cjs', 'tests/fixture-buffers-0370m63.test.cjs', 'tests/cross-check-0370m6.test.cjs', 'tests/log-compaction-0370m62.test.cjs', 'tests/image-codec.test.cjs', 'tests/screen-capture.test.cjs', 'tests/capture-manager.test.cjs', 'tests/fixture-dealer-0362m40.test.cjs', 'tests/recognition-check-0362m40.test.cjs', 'tests/sim-window-0370m2.test.cjs', 'tests/sim-window-0370m3.test.cjs', 'tests/release-035.test.cjs'];
const TARGETED = [...TARGETED_M63, ...TARGETED_M62.filter((f) => !TARGETED_M63.includes(f)), 'tests/m61-runner-0370.test.cjs', 'tests/run-abort-0370m61.test.cjs', 'tests/press-trace-0370m61.test.cjs', 'tests/dealer-trace-0370m61.test.cjs', 'tests/boundary-trace-0370m61.test.cjs', 'tests/memory-roles-0370m61.test.cjs', 'tests/host-trace-0370m61.test.cjs'];
const M6_SUITES = [...SAFETY, ...STATE, ...PERFORMANCE, ...RELEASE_TESTS, ...TARGETED];
// the regression part also runs the Milestone 6.2, 6.1 and 6 release tests (version, rebuilt executables, launchers, documents)
const REGRESSION = [...RELEASE_TESTS, ...[...M5.TOURNAMENT, ...M5.ICM, ...M5.REGRESSION].filter((f, i, a) => a.indexOf(f) === i && !M6_SUITES.includes(f))];
const MODES = { startup: ['startup'], safety: ['safety'], state: ['state'], faults: ['faults'], performance: ['performance'], regression: ['regression'], targeted: ['targeted'], windows: ['windows'], sustained: ['sustained'],
  memory: ['memory'], memory1: ['memory1'], heavy: ['heavy'], capacity: ['capacity'], endurance: ['endurance'], display: ['display'], all: ['startup', 'targeted', 'safety', 'state', 'faults', 'performance', 'regression', 'windows'] };
const LABEL = { safety: 'Input safety, outcome classes, window lifecycle, recovery', state: 'Hand-state reconstruction against the simulator oracle', performance: 'Performance profile and memory growth', regression: 'Milestone 6.3, 6.2, 6.1 and 6 releases and the Milestone 5, 4, 3, 2, 1 and 4.0 regression', targeted: 'Milestone 6.3 regressions (journal confirmation and late journal evidence, memory judgement, raw frames and the frame pool, capture scenarios with every fault, the changed capture modules), then the Milestone 6.2 and 6.1 regressions' };
const LISTS = { safety: SAFETY, state: STATE, performance: PERFORMANCE, regression: REGRESSION, targeted: TARGETED };

function args() {
  const a = process.argv.slice(2), o = { mode: 'all', out: null, mouse: 'normal', speed: null, tables: null, minutes: null, tableFormat: null, partTimeoutMin: 45, displayTarget: DISPLAY_TARGET };
  for (let i = 0; i < a.length; i++) {
    const k = a[i], v = () => a[++i];
    if (k === '--mode') o.mode = v(); else if (k === '--out') o.out = v(); else if (k === '--mouse-speed') o.mouse = String(v()).toLowerCase(); else if (k === '--speed') o.speed = Number(v());
    else if (k === '--tables') o.tables = v(); else if (k === '--minutes') o.minutes = Number(v()); else if (k === '--table-format') o.tableFormat = v(); else if (k === '--part-timeout-min') o.partTimeoutMin = Number(v());
    else if (k === '--display-target') { o.displayTarget = parseDisplayTarget(v()); if (!o.displayTarget) { console.error('--display-target must be WIDTHxHEIGHT@SCALE (for example 3840x2160@125)'); process.exit(2); } }
    else { console.error('Unknown option ' + k); process.exit(2); }
  }
  // The launcher passes the operator's mouse-speed choice in EIGHTMAX_MOUSE_SPEED (normal, fast or a whole number 400-2800 = custom); an
  // explicit --mouse-speed / --speed wins. The text is only parsed here, never run.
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
  if (o.tableFormat !== null && !['tournament-6max', 'tournament-8max', 'cash-6max', 'cash-8max'].includes(o.tableFormat)) { console.error('--table-format must be tournament-6max, tournament-8max, cash-6max or cash-8max'); process.exit(2); }
  if (!(o.partTimeoutMin >= 1)) { console.error('--part-timeout-min must be 1 or more'); process.exit(2); }
  return o;
}
function stampNow() { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()); }
function defaultRoot() { return process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'EightMax-Test-Workbench', 'TestResults') : path.join(os.tmpdir(), 'EightMax-Test-Workbench', 'TestResults'); }
function childEnv() { const e = { ...process.env, NODE_OPTIONS: '' }; delete e.NODE_TEST_CONTEXT; return e; }
const mouseArgs = (o) => ['--mouse-speed', o.mouseInfo.preset === 'custom' ? 'custom' : o.mouseInfo.preset, ...(o.mouseInfo.preset === 'custom' ? ['--speed', String(o.mouseInfo.maxSpeed)] : [])];

/** One child process with a time limit; a limit reached is TIMED OUT (the child is stopped - it is this run's own child), never a pass. */
function runChild(argv, o, timeoutMs) {
  const r = cp.spawnSync(argv[0], argv.slice(1), { cwd: APP, encoding: 'utf8', maxBuffer: 256 << 20, env: childEnv(), timeout: timeoutMs, killSignal: 'SIGTERM' });
  const timedOut = !!(r.error && /ETIMEDOUT/.test(String(r.error.code || r.error))) || (r.signal === 'SIGTERM' && r.status === null);
  return { ...r, timedOut };
}
function runSuite(file, dir, o) {
  const t0 = Date.now(), name = path.basename(file).replace(/\.test\.cjs$/, '');
  const r = runChild([process.execPath, '--test', '--test-reporter=tap', '--test-timeout=900000', file], o, o.partTimeoutMin * 60000);
  const tap = (r.stdout || '') + (r.stderr ? '\n# stderr\n' + r.stderr.split('\n').map((l) => '# ' + l).join('\n') : '') + (r.timedOut ? '\n# TIMED OUT after ' + o.partTimeoutMin + ' min: stopped by the runner\n' : '');
  fs.writeFileSync(path.join(dir, 'tap-' + name + '.tap'), tap);
  const num = (k) => { const m = new RegExp('^# ' + k + ' (\\d+)$', 'm').exec(r.stdout || ''); return m ? Number(m[1]) : null; };
  const failed = [...(r.stdout || '').matchAll(/^not ok \d+ - (.*)$/gm)].map((m) => m[1]);
  const skippedTests = [...(r.stdout || '').matchAll(/^ok \d+ - (.*) # SKIP(.*)$/gm)].map((m) => m[1] + ' (' + m[2].trim() + ')');
  return { file, tests: num('tests'), pass: num('pass'), fail: r.timedOut ? Math.max(1, num('fail') || 0) : num('fail'), skipped: num('skipped'), cancelled: num('cancelled'), exitCode: r.status, timedOut: r.timedOut, error: r.error ? String(r.error) : null, seconds: (Date.now() - t0) / 1000, failedTests: r.timedOut ? [...failed, 'TIMED OUT'] : failed, skippedTests };
}

function startupChecks(o) {
  const checks = [], check = (name, fn) => { try { const d = fn(); checks.push({ name, ok: true, detail: d || '' }); } catch (e) { checks.push({ name, ok: false, detail: e.message }); } };
  const must = (x, m) => { if (!x) throw new Error(m); };
  check('application files present', () => { const need = ['START.html', 'dashboard.html', 'SHA256SUMS.txt', 'release-integrity-policy.json', RELEASE_FILE, 'src/hand-state.js', 'src/vision-ocr.js', 'src/simulator-controls.js', 'src/input-presets.js', 'tools/state-oracle-0370m6.cjs', 'tools/profile-0370m6.cjs', 'tools/gameplay-acceptance-0362m3.cjs', 'tools/resource-sampler-040.cjs', 'tools/capacity-0370m63.cjs', 'src/raw-capture.js', 'src/frame-pool.js', 'src/frame-stamp.js', 'desktop/bin/EightMaxWorkbench.exe', 'desktop/bin/EightMaxCapture.exe', 'windows/Configure-Simulator.ps1', 'windows/M31-Lib.ps1', 'tests/windows/M6-Process-Ownership.ps1', 'desktop/bin/EightMaxInput.exe', 'desktop/bin/EightMaxTestTable.exe', 'native/mwcli.exe']; const miss = need.filter((f) => !fs.existsSync(path.join(APP, f))); must(!miss.length, 'missing: ' + miss.join(', ')); return need.length + ' files'; });
  check('package integrity (SHA256SUMS.txt, tools/release-integrity.cjs)', () => { const r = cp.spawnSync(process.execPath, [path.join(APP, 'tools', 'release-integrity.cjs'), '--root', APP], { encoding: 'utf8' }); must(r.status === 0, 'release-integrity exit ' + r.status + ': ' + (r.stdout + r.stderr).slice(-600)); return (r.stdout || '').trim().split('\n').slice(-1)[0]; });
  check('bundled Node.js runtime', () => { const n = path.join(APP, 'runtime', 'node', 'node.exe'); must(fs.existsSync(n), 'runtime\\node\\node.exe missing'); return 'this run uses Node ' + process.version; });
  check('one application version: 0.37.0 everywhere', () => { const v = require(path.join(APP, 'src', 'engine.js')).VERSION, cv = JSON.parse(fs.readFileSync(path.join(APP, 'desktop', 'COMPONENT-VERSIONS.json'), 'utf8')).appVersion, rel = JSON.parse(fs.readFileSync(path.join(APP, RELEASE_FILE), 'utf8')); must(v === '0.37.0' && cv === '0.37.0' && rel.applicationVersionString === '0.37.0', 'engine ' + v + ', components ' + cv + ', release ' + rel.applicationVersionString); return v + ' (' + rel.release + ')'; });
  check('every executable is the one recorded (Milestone 6.1, or rebuilt on Windows for Milestone 6.2 or 6.3 with its CI build)', () => { const rel = JSON.parse(fs.readFileSync(path.join(APP, RELEASE_FILE), 'utf8')), bad = []; for (const [f, v] of Object.entries(rel.executables)) { const h = crypto.createHash('sha256').update(fs.readFileSync(path.join(APP, f))).digest('hex'); if (h !== v.sha256) bad.push(f); } must(!bad.length, 'differs from the release record: ' + bad.join(', ')); const rb = Object.keys(rel.rebuiltExecutables || {}); return Object.keys(rel.executables).length + ' executables; rebuilt on Windows (CI run ' + (rel.windowsBuild || {}).ciRun + '): ' + rb.map((f) => path.basename(f)).join(', '); });
  check('the input driver source has the press interlock and refuses any program but the bundled simulator', () => { const d = fs.readFileSync(path.join(APP, 'desktop', 'input', 'Driver.cs'), 'utf8'); for (const k of ['press-interlock', 'not-bundled-simulator', 'pressInterlock', 'BundledSimulatorSha']) must(d.includes(k), k + ' missing'); return 'press interlock, bundled simulator only'; });
  check('mouse speed for this run is inside the validated limits (400-2800 px/s)', () => { const P = require(path.join(APP, 'src', 'input-presets.js')); const v = P.validate(o.mouseInfo.maxSpeed, o.mouseInfo.maxAccel); must(v.ok, v.reason); return o.mouseInfo.name + ' ' + o.mouseInfo.maxSpeed + ' px/s'; });
  check('the Milestone 6 modules load (hand state, OCR with its exact cache, oracle, profiler)', () => { const HS = require(path.join(APP, 'src', 'hand-state.js')); must(HS.SEAT_STATUS.NOT_DEALT_IN === 'not-dealt-in', 'hand state'); const OCR = require(path.join(APP, 'src', 'vision-ocr.js')); must(OCR.TemplateSet.cache === true, 'OCR cache'); require(path.join(APP, 'tools', 'state-oracle-0370m6.cjs')); require(path.join(APP, 'tools', 'profile-0370m6.cjs')); return 'loaded'; });
  check('the Milestone 6.2 repairs are present (frame identity, exclusive window changes, raise mode await, raise before the pointer moves, activation trace, harness memory)', () => {
    const HS = fs.readFileSync(path.join(APP, 'src', 'hand-state.js'), 'utf8'), SC = require(path.join(APP, 'src', 'input-scheduler.js')), D = fs.readFileSync(path.join(APP, 'desktop', 'input', 'Driver.cs'), 'utf8');
    must(HS.includes('frame-mismatch'), 'hand-state: frame identity (frame-mismatch) missing'); must(typeof SC.InputScheduler === 'function' && typeof SC.InputScheduler.prototype.exclusive === 'function', 'input scheduler: exclusive window changes missing');
    for (const k of ['raise-unsettled', 'activation-lost', 'raiseBeforeMove', 'raiseRearrive']) must(D.includes(k), 'input driver: ' + k + ' missing');
    const WD = require(path.join(APP, 'src', 'windows-input-driver.js')), drv = new WD.WindowsUiDriver({ session: { request: async () => { throw new Error('not used'); } }, hwnd: '0x0', dryRun: true });   // constructing it sends nothing
    must(drv.raiseMode === 'await', 'input driver client: default raise mode ' + drv.raiseMode + ' (await expected)');
    must(drv.raiseBeforeMove === true && drv.raiseRearrive === false, 'input driver client: the target is not raised before the pointer moves by default (or the re-arrival is on)');
    const EF = require(path.join(APP, 'tools', 'evidence-frames-0370m62.cjs')); must(typeof EF.keepEvidenceFrames === 'function' && EF.DIAG_KEEP === 2000, 'evidence frames / recorder bound missing');
    must(HARNESS_NODE_FLAGS.join(' ') === '--min-semi-space-size=16 --max-semi-space-size=16', 'harness Node flags ' + HARNESS_NODE_FLAGS.join(' '));
    return 'frame-mismatch refusal, exclusive window changes, raise mode await and raise before the pointer moves by default, activation trace, evidence frames kept as PNG, recorder bound ' + EF.DIAG_KEEP + ', harness young generation pinned (' + HARNESS_NODE_FLAGS.join(' ') + ')';
  });
  check('the Milestone 6.3 repairs are present (raw frames with the frame pool, frame stamp and action journal, journal confirmation across hand ends, late journal evidence, consistent memory judgement)', () => {
    const FS = require(path.join(APP, 'src', 'frame-stamp.js')), FP = require(path.join(APP, 'src', 'frame-pool.js')), RC = require(path.join(APP, 'src', 'raw-capture.js'));
    must(FS.MIN_WIDTH === 540 && typeof FS.read === 'function' && typeof FS.compare === 'function', 'frame stamp missing or changed (MIN_WIDTH ' + FS.MIN_WIDTH + ')');
    must(typeof FP.FramePool === 'function' && FP.shared && typeof FP.shared.stats === 'function', 'frame pool missing');
    must(typeof RC.rawFetch === 'function' && typeof RC.decodeRawFrame === 'function' && !!RC.MAGIC, 'raw frame client missing');
    const SCt = fs.readFileSync(path.join(APP, 'src', 'simulator-controls.js'), 'utf8'); for (const k of ['_noteLate', '_armLate', 'journal-late', 'stateJournalDisagreements', 'confirmedAfterHandEnd']) must(SCt.includes(k), 'simulator controls: ' + k + ' missing');
    const H = fs.readFileSync(path.join(APP, 'desktop', 'DesktopHost.cs'), 'utf8'), CS = fs.readFileSync(path.join(APP, 'desktop', 'CaptureService.cs'), 'utf8'); must(H.includes('/api/capture/raw') && H.includes('waitChange') && CS.includes('RAW FRAMES'), 'desktop host: raw frame route missing');
    const RSt = fs.readFileSync(path.join(APP, 'tools', 'resource-sampler-040.cjs'), 'utf8'); must(RSt.includes('one series per process LIFETIME') && RSt.includes('judged when the run lasts at least 10 minutes'), 'resource sampler: the Milestone 6.3 judgement missing');
    must(RSt.includes("criteria: 'growth <= 25 % of the first third + 64 MB, and slope over the second half < 2 MB/min'"), 'resource sampler: the memory limits are not the unchanged ones');
    return 'raw frames (POST /api/capture/raw with waitChange) and the frame pool, frame stamp from ' + FS.MIN_WIDTH + ' px, journal confirmation and late journal evidence (recorded only), every process judged over the same windows with the unchanged limits';
  });
  check('no solver connected, decision execution disabled, the embedded EightMax 5.1 unchanged', () => {
    const rel = JSON.parse(fs.readFileSync(path.join(APP, RELEASE_FILE), 'utf8')); must(rel.nativeDecisionExecution === false, 'release record'); must(Object.values(rel.solverConnection).every((v) => v === false), 'solver connection ' + JSON.stringify(rel.solverConnection));
    const h = crypto.createHash('sha256').update(fs.readFileSync(path.join(APP, 'native', 'mwcli.exe'))).digest('hex'); must(h === MW51, 'native/mwcli.exe changed'); return 'EightMax 5.1 ' + h.slice(0, 16) + '...';
  });
  return checks;
}

/** 0.37.0 M6.1: a long tool (gameplay, oracle matrix, profile) writes its output straight into its log file. Milestone 6 collected it
 *  in this runner's memory (spawnSync with a 256 MB buffer), so the runner's own Node process grew with the length of a sustained run and
 *  was sampled as an unlabelled Node process next to the harness (local run of 6 December 2026: +23.5 MB, 2.975 MB/min). */
function runChildToFile(argv, o, timeoutMs, file) {
  const fd = fs.openSync(file, 'w');
  try {
    const r = cp.spawnSync(argv[0], argv.slice(1), { cwd: APP, stdio: ['ignore', fd, fd], env: childEnv(), timeout: timeoutMs, killSignal: 'SIGTERM' });
    const timedOut = !!(r.error && /ETIMEDOUT/.test(String(r.error.code || r.error))) || (r.signal === 'SIGTERM' && r.status === null);
    return { ...r, timedOut };
  } finally { fs.closeSync(fd); }
}
function tailOf(file, bytes = 65536) { try { const st = fs.statSync(file), n = Math.min(bytes, st.size), b = Buffer.alloc(n), fd = fs.openSync(file, 'r'); try { fs.readSync(fd, b, 0, n, st.size - n); } finally { fs.closeSync(fd); } return b.toString('utf8'); } catch (e) { return ''; } }
/**
 * 0.37.0 M6.3: the time limit of one gameplay run. The limit stops a run that hangs (a run stopped by it is TIMED OUT, never a pass). Every
 * run had the part limit (--part-timeout-min, default 45 minutes), so a run planned for longer could never finish: option R (endurance,
 * 120 minutes) was stopped after 45 minutes in Windows CI run 47913764494, and option S (60 minutes) would have been. A run planned for
 * longer gets 1.25 times its planned minutes plus 15 minutes (the Windows CI gameplay runs took 1.00 to 1.01 times their planned minutes);
 * every shorter run keeps the part limit, and a run whose length the arguments do not give keeps it too.
 */
function plannedMinutesOf(argv) {
  const i = argv.indexOf('--max-minutes'), j = argv.indexOf('--seconds'), v = i >= 0 ? Number(argv[i + 1]) : j >= 0 ? Number(argv[j + 1]) / 60 : NaN;
  return Number.isFinite(v) && v > 0 ? v : null;
}
function runLimitMin(o, plannedMin) { return plannedMin ? Math.max(o.partTimeoutMin, Math.ceil(plannedMin * 1.25) + 15) : o.partTimeoutMin; }
function toolPart(name, argv, dir, log, o, judge, limitMin) {
  const lim = limitMin || o.partTimeoutMin, t0 = Date.now(), logFile = path.join(dir, name + '.log'), r = runChildToFile(argv, o, lim * 60000, logFile);
  if (r.timedOut) fs.appendFileSync(logFile, '\nTIMED OUT after ' + lim + ' min: stopped by the runner\n');
  const out = tailOf(logFile), ok = !r.timedOut && r.status === 0 && (!judge || judge()), tail = out.trim().split('\n').filter((l) => /PASS|FAIL|WARN|=>|RESULT/.test(l)).slice(-14);
  log('      ' + (r.timedOut ? 'TIMED OUT' : ok ? 'PASS' : 'FAIL') + ' (exit ' + r.status + ', ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s)' + (tail.length ? '\n' + tail.map((l) => '        ' + l.trim().slice(0, 220)).join('\n') : ''));
  return { name, ok, exitCode: r.status, timedOut: r.timedOut, seconds: (Date.now() - t0) / 1000, limitMin: lim };
}
/**
 * 0.37.0 M6.2 (one-table memory slope): the gameplay harness runs with its V8 young generation pinned at V8's default maximum (16 MB per
 * semi-space, the size it has during play anyway). The harness frees the young generation in its frequent full collections (decoded frames
 * are external memory), so scavenges are rare; when a fault leaves a one-table run quiet for about 10 s (the minimised window is not
 * captured), V8 measures a low allocation rate and shrinks the young generation (32 MB -> 1 MB committed) at the next collection, then
 * grows it back over about a minute. Windows CI run 47751370319: in both failing 10-minute one-table runs the heap shrank by 33-35 MB at
 * the first collection after the minimise fault (225 s) and its regrowth fell into the judged second half (2.405 and 2.067 MB/min), while
 * what the harness keeps (old space) grew 0.5 MB/min. Pinned, V8 cannot shrink it, so the working set the judgement samples follows what
 * the harness keeps. Nothing about the judgement, its limits or the raw samples changes; the flags are recorded in the report
 * (memoryGrowth.harnessRuntime). A retained-memory growth is still measured as before (old space and external memory are not pinned).
 */
const HARNESS_NODE_FLAGS = Object.freeze(['--min-semi-space-size=16', '--max-semi-space-size=16']);
function gameplay(name, extra, dir, log, o, fake) {
  const work = path.join(dir, 'work-' + name); fs.mkdirSync(work, { recursive: true });
  const lim = runLimitMin(o, plannedMinutesOf(extra));
  log('  ' + name + ' ...' + (lim !== o.partTimeoutMin ? ' (time limit ' + lim + ' min)' : ''));
  const run = toolPart(name, [process.execPath, ...HARNESS_NODE_FLAGS, path.join(APP, 'tools', 'gameplay-acceptance-0362m3.cjs'), ...(fake ? ['--fake'] : []), ...extra, ...mouseArgs(o), '--out', path.join(dir, name + '.json'), '--work', work], dir, log, o, null, lim);
  let rep = null; try { rep = JSON.parse(fs.readFileSync(path.join(dir, name + '.json'), 'utf8')); } catch (e) { /* none */ }
  run.mouseSpeed = rep && rep.mouseSpeed || null; run.report = name + '.json';
  // 0.37.0 M6.3: CPU, memory, latency, confirmations and errors of every run with real windows (measurement only; tools/capacity-0370m63.cjs)
  if (rep && !fake) { try { run.capacity = CAP.summarizeRun(rep, CAP.rawSamples(work), name); for (const l of CAP.lines([run.capacity]).slice(1)) log('    ' + l.trim()); } catch (e) { run.capacity = { error: String(e.message || e).slice(0, 200) }; } }
  // 0.37.0 M6.1: an aborted run is named with its diagnosis (the abort record and the work folder are inside the results folder and its ZIP)
  for (const sc of (rep && rep.scenarios) || []) { const ab = sc.metrics && sc.metrics.aborted; if (!ab) continue; run.aborted = { scenario: sc.id, error: ab.error, atRunS: ab.atRunS, awaiting: ab.fixture && ab.fixture.awaiting, activeFault: ab.activeFault }; log('      ABORTED after ' + ab.atRunS + ' s: ' + ab.error + (ab.activeFault ? ' (active fault: ' + ab.activeFault.kind + ' on table ' + ab.activeFault.table + ')' : '') + '; abort record in ' + path.relative(dir, work)); }
  return run;
}

function faultsPart(dir, log, o) {
  const runs = [];
  runs.push(gameplay('faults-tournament-2-tables', ['--suite', 'stability', '--tables', '2', '--seconds', '90', '--faults', 'all', '--fault-every-s', '8'], dir, log, o, true));
  runs.push(gameplay('faults-tournament-6max-1-table', ['--suite', 'stability', '--format', 'tournament-6max', '--tables', '1', '--seconds', '60', '--faults', 'close-reopen,estop,minimize,move-resize,host-outage', '--fault-every-s', '8'], dir, log, o, true));
  runs.push(gameplay('faults-cash-6max-2-tables', ['--suite', 'cash', '--format', 'cash-6max', '--tables', '2', '--hands', '20', '--max-minutes', '2', '--full-duration', '--faults', 'close-reopen,minimize,move-resize,focus-loss,host-outage', '--fault-every-s', '10'], dir, log, o, true));
  return { ok: runs.every((r) => r.ok), runs, note: 'in-process simulator fixture (fake desktop host): fault handling logic; the same faults run with real windows in the windows / sustained parts' };
}
function performancePart(dir, log, o) {
  log('  per-frame profile on offline fixtures (tools/profile-0370m6.cjs) ...');
  const prof = toolPart('profile', [process.execPath, path.join(APP, 'tools', 'profile-0370m6.cjs'), '--frames', '600', '--out', path.join(dir, 'profile-0370m6.json')], dir, log, o, () => fs.existsSync(path.join(dir, 'profile-0370m6.json')));
  const t = suitesList('performance', PERFORMANCE, dir, log, o);
  return { ok: prof.ok && t.ok, profile: prof, ...t };
}
function statePart(dir, log, o) {
  const t = suitesList('state', STATE, dir, log, o);
  log('  oracle matrix (tools/state-oracle-0370m6.cjs --quick: 120 cases, four formats, five sampling modes) ...');
  const m = toolPart('state-oracle', [process.execPath, path.join(APP, 'tools', 'state-oracle-0370m6.cjs'), '--quick', '--out', path.join(dir, 'state-oracle-0370m6.json')], dir, log, o, () => true);
  let sum = null, bys = null; try { const rep = JSON.parse(fs.readFileSync(path.join(dir, 'state-oracle-0370m6.json'), 'utf8')); sum = rep.summary; bys = rep.bySampling; } catch (e) { /* none */ }
  // the matrix judges silent contradictions (must be 0), untracked hands whose opening WAS read (must be 0) and - 0.37.0 M6 - persistent
  // stalls when every frame or late frames are read (must be 0: no opening is missed there); untracked hands under
  // missed frames are reported (the tracker refuses instead of guessing), as are the persistent stalls they cause
  const fullView = Object.entries(bys || {}).filter(([k]) => /:(every|late)$/.test(k)).reduce((n, [, v]) => n + v.persistentStalls, 0);   // every frame read, or late frames: no hand opening is missed
  const ok = !m.timedOut && !!sum && !!bys && sum.silentContradictions === 0 && sum.untrackedDespiteOpening === 0 && sum.oracleAuditProblems === 0 && fullView === 0;
  // 0.37.0 M6: the tool's own exit code also counts persistent stalls (3+ untracked hands in a row), which deliberately dropped frames
  // cause (the tracker refuses a hand whose opening it never saw). Say so next to the tool's 'FAIL (exit 1)' line, with where they occurred,
  // so the report never shows an unexplained FAIL above a PASS verdict.
  if (sum && m.exitCode !== 0) log('      the tool exit ' + m.exitCode + ' counts persistent stalls: ' + sum.persistentStalls + ' (' + Object.entries(bys || {}).filter(([, v]) => v.persistentStalls).map(([k, v]) => k + ' ' + v.persistentStalls).join(', ') + '); with every frame or late frames read (judged: must be 0): ' + fullView + '; under deliberately dropped frames: reported, not judged (see the Milestone 6 validation report)');
  if (sum) log('      silent contradictions ' + sum.silentContradictions + ', untracked although the opening was read ' + sum.untrackedDespiteOpening + ', untracked hands (missed openings) ' + sum.untrackedHands + ' of ' + sum.hands + ', audit problems ' + sum.oracleAuditProblems);
  return { ok: t.ok && ok, ...t, oracle: { ok, summary: sum, exitCode: m.exitCode } };
}
function windowsPart(dir, log, o) {
  const runs = [], ps = path.join(process.env.WINDIR || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  log('  process ownership with real processes (tests\\windows\\M6-Process-Ownership.ps1) ...');
  runs.push(toolPart('process-ownership', [ps, '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(APP, 'tests', 'windows', 'M6-Process-Ownership.ps1'), '-Root', APP, '-Out', path.join(dir, 'process-ownership')], dir, log, o));
  const min = o.minutes || 3;
  runs.push(gameplay('windows-faults-2-tables', ['--suite', 'stability', '--tables', '2', '--seconds', String(min * 60), '--faults', 'all', '--fault-every-s', '25'], dir, log, o, false));
  return { ok: runs.every((r) => r.ok), runs };
}
// 0.37.0 M6.1 (local acceptance of 6 December 2026, option H): the sustained cash invocation asked for 1,000,000 hands WITHOUT
// --full-duration, so the session ended at --max-minutes with its hand target missed (the one failed check of the one-table cash run), and
// the harness polled the simulator's hand count every 2 s for a target it could never reach. Now it is exactly the Windows CI invocation:
// --full-duration (the whole --max-minutes is played) and --hands = the CI matrix's MINIMUM for that table count (ci-request: 1 table 4,
// 2 tables 8 in 10 minutes; 5 tables 30, 8 tables 40 in 30 minutes), scaled down only for a shorter run.
// 0.37.0 M6.3 (final run 47927965823, option P): ten tables had no entry and took the fallback below, the one-table rate times ten
// (4 hands per table per 10 minutes): 20 hands in a 5-minute run, while five and eight tables are asked for 5 and 7, and they completed
// with the same one mouse cash 6-max 19 and 19 hands, cash 8-max 17 and 15 (ten tables: 19 and 12). From five tables up the one mouse
// bounds the total (about 1,250 confirmed actions per 15 minutes at 5, 8 and 10 tables, development round 2), so ten tables get the
// eight-table minimum. The entries for 1, 2, 5 and 8 tables (options H, J, K, L, M) and the fallback are unchanged; a run of 30 minutes or
// more still needs 40 hands at ten tables, as before.
const CASH_MIN_HANDS = Object.freeze({ 1: { hands: 4, minutes: 10 }, 2: { hands: 8, minutes: 10 }, 5: { hands: 30, minutes: 30 }, 8: { hands: 40, minutes: 30 }, 10: { hands: 40, minutes: 30 } });
function cashMinHands(tables, minutes) {
  const ref = CASH_MIN_HANDS[tables] || { hands: 4 * tables, minutes: 10 };
  return Math.max(1, Math.round(ref.hands * Math.min(1, minutes / ref.minutes)));
}
function sustainedArgs(format, tables, minutes) {
  const every = String(Math.max(60, Math.round(minutes * 60 / 8)));
  if (format.startsWith('cash')) return ['--suite', 'cash', '--format', format, '--tables', String(tables), '--hands', String(cashMinHands(tables, minutes)), '--max-minutes', String(minutes), '--full-duration', '--faults', 'all', '--fault-every-s', every];
  return ['--suite', tables >= 5 ? 'sustained' : 'stability', '--format', format, '--tables', String(tables), '--seconds', String(minutes * 60), '--faults', 'all', '--fault-every-s', every];
}
// 0.37.0 M6.1 targeted: the suites, then the two option H cash invocations on the in-process fixture (no windows): the OLD one (1,000,000
// hands, no --full-duration: the harness polls the simulator's hand count) with a fixture timeout injected at 50 s - the run must be kept as
// a failed run with its diagnosis and abort record - and the CORRECTED one, which must reach its planned end.
function targetedPart(dir, log, o) {
  const t = suitesList('targeted', TARGETED, dir, log, o), runs = [];
  const old = gameplay('targeted-old-option-h-cash-2-tables-injected-timeout', ['--suite', 'cash', '--format', 'cash-6max', '--tables', '2', '--hands', '1000000', '--max-minutes', '2', '--faults', 'all', '--fault-every-s', '20', '--inject-fixture-timeout-s', '50'], dir, log, o, true);
  let rep = null; try { rep = JSON.parse(fs.readFileSync(path.join(dir, old.report), 'utf8')); } catch (e) { /* none */ }
  const sc = rep && rep.scenarios && rep.scenarios[0], ab = sc && sc.metrics && sc.metrics.aborted, abortFile = fs.existsSync(path.join(dir, 'work-' + old.name)) && fs.readdirSync(path.join(dir, 'work-' + old.name)).some((f) => /^abort-.*\.json$/.test(f));
  const keptOk = !!(ab && ab.code === 'EFIXTURETIMEOUT' && ab.fixture && ab.fixture.awaiting && sc.status === 'fail' && abortFile && sc.metrics.completedHands !== undefined);
  log('      ' + (keptOk ? 'PASS' : 'FAIL') + ' the aborted run was kept as a FAILED run with its diagnosis (awaited event, tables, fixture output, active fault), its abort record and its metrics');
  runs.push({ name: old.name, ok: keptOk, exitCode: old.exitCode, timedOut: old.timedOut, seconds: old.seconds, expectation: 'a failed run with its diagnosis (the injected timeout must NOT pass)' });
  // the corrected invocation (--full-duration with the CI minimum hand count), shortened to 2 minutes for this self-check; its faults every
  // 15 s so that every fault kind is injected within the 2 minutes (the full 10-minute option H spaces them over the run)
  const corrected = sustainedArgs('cash-6max', 2, 2); corrected[corrected.indexOf('--fault-every-s') + 1] = '15';
  runs.push(gameplay('targeted-corrected-option-h-cash-2-tables', corrected, dir, log, o, true));
  // 0.37.0 M6.2: the fault variant of the lost release - a restore / reopen activated a window while another table's press was held, and the
  // fixture answered before the window applied the change. Every harness window change now runs alone (no input in flight) and waits for the
  // window's own applied report: on the in-process fixture every change must be serialized and none may fail.
  const wc = gameplay('targeted-window-changes-2-tables', ['--suite', 'stability', '--tables', '2', '--seconds', '90', '--faults', 'close-reopen,minimize,move-resize,focus-loss', '--fault-every-s', '8'], dir, log, o, true);
  let wrep = null; try { wrep = JSON.parse(fs.readFileSync(path.join(dir, wc.report), 'utf8')); } catch (e) { /* none */ }
  const w = wrep && wrep.scenarios && wrep.scenarios[0] && wrep.scenarios[0].metrics && wrep.scenarios[0].metrics.windowChanges;
  const wcOk = wc.ok && !!w && w.serialized === true && w.count > 0 && w.failed === 0 && w.notApplied === 0;
  log('      ' + (wcOk ? 'PASS' : 'FAIL') + ' window changes: ' + (w ? w.count + ' serialized, ' + w.notApplied + ' not applied, ' + w.failed + ' failed' : 'not reported'));
  runs.push({ name: wc.name, ok: wcOk, exitCode: wc.exitCode, timedOut: wc.timedOut, seconds: wc.seconds, windowChanges: w || null });
  return { ok: t.ok && runs.every((r) => r.ok), ...t, runs };
}
// 0.37.0 M6.1 memory: the two-table eight-max tournament long enough to judge every long-lived process (Milestone 6 local run: the harness was
// sampled for 9.9 min of a 10-minute run and was not judged; a second Node process reached 2.975 MB/min)
function memoryPart(dir, log, o) {
  const min = o.minutes || 20, runs = [gameplay('memory-tournament-8max-2-tables-' + min + 'min', sustainedArgs(o.tableFormat || 'tournament-8max', 2, min), dir, log, o, false)];
  return { ok: runs.every((r) => r.ok), runs, note: 'every process labelled by role; raw samples kept; limits unchanged (growth <= 25 % + 64 MB, slope < 2 MB/min)' };
}
// 0.37.0 M6.2 memory1 (options L and M): the two one-table workloads of option H that exceeded the harness slope limit at 3840 x 2160 and 125 %
// (tournament 4.581 MB/min, cash 4.777 MB/min). 10 minutes is the judged run, exactly as option H; 20 minutes is the diagnosis next to it.
function memory1Part(dir, log, o) {
  const min = o.minutes || 10, formats = o.tableFormat ? [o.tableFormat] : ['tournament-8max', 'cash-6max'], runs = [];
  for (const f of formats) runs.push(gameplay('memory1-' + f + '-1-table-' + min + 'min', sustainedArgs(f, 1, min), dir, log, o, false));
  return { ok: runs.every((r) => r.ok), runs, note: 'the one-table workloads of option H; every process labelled by role; raw samples kept; limits unchanged (growth <= 25 % + 64 MB, slope < 2 MB/min)' };
}
// 0.37.0 M6.1 heavy: the Milestone 6 CI failures under load (root cause 16), with the press trace in every click reply
function heavyPart(dir, log, o) {
  const min = o.minutes || 30, tables = (o.tables || '5,8').split(',').map(Number), runs = [];
  for (const n of tables) { const f = o.tableFormat || (n >= 8 ? 'tournament-8max' : 'tournament-6max'); runs.push(gameplay('heavy-' + f + '-' + n + '-tables-' + min + 'min', sustainedArgs(f, n, min), dir, log, o, false)); }
  return { ok: runs.every((r) => r.ok), runs, note: 'press and activation trace on; a lost press is classified rejected, reconciled with the simulator, never repeated' };
}
function sustainedPart(dir, log, o) {
  const runs = [], min = o.minutes || 10, tables = (o.tables || '1,2').split(',').map(Number), formats = o.tableFormat ? [o.tableFormat] : ['tournament-8max', 'cash-6max'];
  for (const f of formats) for (const n of tables) runs.push(gameplay('sustained-' + f + '-' + n + '-tables-' + min + 'min', sustainedArgs(f, n, min), dir, log, o, false));
  return { ok: runs.every((r) => r.ok), runs, note: 'cash runs play the whole --minutes (--full-duration) with the Windows CI minimum hand count; every Milestone 6 check applies' };
}
// 0.37.0 M6.3 capacity and endurance: the invocation of the Windows CI capacity and endurance runs (development rounds 2 and 3). Cash plays
// the whole run (--full-duration) with the CI minimum hand count; tournaments of 5 or more tables use the sustained suite. No
// --fault-every-s: the harness spreads every fault kind over the run (one every run / 7, at least 10 s), so a 5-minute run still injects
// each kind - the 60 s floor of sustainedArgs (option H) would leave a 5-minute run with only four or five of the six kinds.
const CAPACITY = Object.freeze({ formats: Object.freeze(['tournament-6max', 'tournament-8max', 'cash-6max', 'cash-8max']), tables: Object.freeze([1, 2, 5, 8, 10]), minutes: 5 });
const ENDURANCE = Object.freeze({ format: 'tournament-8max', tables: 1, minutes: 120 });
function capacityArgs(format, tables, minutes) {
  if (format.startsWith('cash')) return ['--suite', 'cash', '--format', format, '--tables', String(tables), '--hands', String(cashMinHands(tables, minutes)), '--max-minutes', String(minutes), '--full-duration', '--faults', 'all'];
  return ['--suite', tables >= 5 ? 'sustained' : 'stability', '--format', format, '--tables', String(tables), '--seconds', String(Math.round(minutes * 60)), '--faults', 'all'];
}
/** The capacity comparison: one line per run, in the order run (format, then tables). */
function capacityTable(runs) {
  const f = (v) => (v === null || v === undefined ? '-' : String(v)), out = ['format            tables  result   actions/table/min  decision to confirmed p50/p95 ms  waiting for the mouse p50 ms  CPU mean/max %  free memory lowest MB  memory (6.3 judgement)'];
  for (const r of runs) {
    const c = r.capacity || {}, L = (c.latencyMs || {}), mj = c.memoryJudgement || {};
    out.push(f(c.format || r.name).padEnd(18) + f(c.tables).padEnd(8) + (r.timedOut ? 'TIMEOUT' : r.ok ? 'PASS' : 'FAIL').padEnd(9) + f(c.actionsPerTablePerMinute).padEnd(19) + (L.action ? f(L.action.p50) + ' / ' + f(L.action.p95) : '-').padEnd(34) + (L.scheduling ? f(L.scheduling.p50) : '-').padEnd(30)
      + (c.cpuMachinePercent ? c.cpuMachinePercent.mean + ' / ' + c.cpuMachinePercent.max : '-').padEnd(16) + f(c.memoryMachineMB && c.memoryMachineMB.freeMin).padEnd(23) + (mj.judged === undefined ? 'not measured' : mj.ok ? 'within the limits (' + mj.judged + ' judged)' : 'OVER THE LIMIT'));
  }
  return out;
}
function capacityPart(dir, log, o) {
  const min = o.minutes || CAPACITY.minutes, tables = o.tables ? o.tables.split(',').map(Number) : CAPACITY.tables.slice(), formats = o.tableFormat ? [o.tableFormat] : CAPACITY.formats.slice(), runs = [];
  log('  ' + formats.length + ' format(s) x ' + tables.length + ' table count(s), ' + min + ' min each (' + formats.join(', ') + '; ' + tables.join(', ') + ' tables)');
  for (const f of formats) for (const n of tables) { if (INTERRUPTED) break; runs.push(gameplay('capacity-' + f + '-' + n + '-tables-' + min + 'min', capacityArgs(f, n, min), dir, log, o, false)); }
  const comparison = capacityTable(runs); for (const l of comparison) log('  ' + l);
  return { ok: runs.length === formats.length * tables.length && runs.every((r) => r.ok), runs, comparison, note: 'every fault kind spread over each run; CPU, memory, latency, confirmations and errors per run; every Milestone 6 check and the unchanged memory limits apply' };
}
function endurancePart(dir, log, o) {
  const min = o.minutes || ENDURANCE.minutes, tables = o.tables ? o.tables.split(',').map(Number) : [ENDURANCE.tables], formats = o.tableFormat ? [o.tableFormat] : [ENDURANCE.format], runs = [];
  for (const f of formats) for (const n of tables) { if (INTERRUPTED) break; runs.push(gameplay('endurance-' + f + '-' + n + '-tables-' + min + 'min', capacityArgs(f, n, min), dir, log, o, false)); }
  return { ok: runs.length === formats.length * tables.length && runs.every((r) => r.ok), runs, note: 'every fault kind spread over the run; every process judged over the whole run with the unchanged limits' };
}
// 0.37.0 M6.3 display (option V): the target computer's display, 3840 x 2160 at 125 %. Milestone 6.2's acceptance on that display failed the
// harness memory slope in both one-table workloads of option H (tournament 4.581, cash 4.777 MB/min): the same two workloads run first.
const DISPLAY_TARGET = Object.freeze({ width: 3840, height: 2160, scalePercent: 125 });
function parseDisplayTarget(t) { const m = /^(\d{3,5})x(\d{3,5})@(\d{2,3})$/i.exec(String(t || '').trim()); return m ? Object.freeze({ width: +m[1], height: +m[2], scalePercent: +m[3] }) : null; }
/** Does the display Windows reports (display.json) match the target? The primary monitor is judged: the simulator tables open on it. */
function displayMatches(d, t) {
  if (!d || !d.reported) return { ok: false, reason: 'the display settings were not reported (' + ((d && d.reason) || 'unknown') + ')' };
  const mons = [].concat(d.monitors || []), p = mons.find((m) => m.primary) || mons[0];
  if (!p) return { ok: false, reason: 'Windows reported no monitor' };
  const ok = Number(p.width) === t.width && Number(p.height) === t.height && Number(p.scalePercent) === t.scalePercent, sys = Number(d.systemDpi), want = Math.round(t.scalePercent * 96 / 100);
  const sysNote = ok && Number.isFinite(sys) && sys !== want ? '; Windows system DPI ' + sys + ' (' + Math.round(sys * 100 / 96) + ' %): programs that are not DPI-aware use it until you sign out and in again (the Workbench, the simulator and the input driver are DPI-aware)' : '';
  return { ok, primary: { device: p.device || null, width: Number(p.width), height: Number(p.height), scalePercent: Number(p.scalePercent) }, systemDpi: Number.isFinite(sys) ? sys : null,
    reason: 'the primary monitor is ' + p.width + ' x ' + p.height + ' at ' + p.scalePercent + ' %' + (ok ? ', the target' : ', not the target ' + t.width + ' x ' + t.height + ' at ' + t.scalePercent + ' %') + sysNote };
}
function displayPart(dir, log, o, display) {
  const t = o.displayTarget || DISPLAY_TARGET, m = displayMatches(display, t), label = t.width + 'x' + t.height + '-' + t.scalePercent;
  log('  display: ' + m.reason);
  if (!m.ok) {
    log('  NOT PLAYED: these runs would not test the ' + t.width + ' x ' + t.height + ' at ' + t.scalePercent + ' % display. Set it in Windows Settings > System > Display, sign out and in, and run this choice again. This is not a pass.');
    return { ok: false, runs: [], display: m.reason, displayMatch: m, note: 'the display did not match the target; nothing was played' };
  }
  const min = o.minutes || 10, runs = [];
  for (const [f, n] of [['tournament-8max', 1], ['cash-6max', 1], ['tournament-8max', 2]]) { if (INTERRUPTED) break; runs.push(gameplay('display-' + label + '-' + f + '-' + n + '-table' + (n > 1 ? 's' : '') + '-' + min + 'min', sustainedArgs(f, n, min), dir, log, o, false)); }
  // the Workbench host must have seen the same monitor (its own DPI-aware query, in each report): a run on another monitor is not this test
  for (const r of runs) {
    let host = null; try { host = JSON.parse(fs.readFileSync(path.join(dir, r.report), 'utf8')).host; } catch (e) { /* none */ }
    const mon = host && [].concat(host.monitors || []).find((x) => x.primary), sawIt = !!(mon && mon.bounds && mon.bounds.w === t.width && mon.bounds.h === t.height && Math.round((mon.dpiScale || 0) * 100) === t.scalePercent);
    r.hostMonitor = mon ? { name: mon.name || null, width: mon.bounds && mon.bounds.w, height: mon.bounds && mon.bounds.h, scalePercent: Math.round((mon.dpiScale || 0) * 100) } : null;
    if (!sawIt) { r.ok = false; log('      FAIL the Workbench host reported ' + (mon ? mon.bounds.w + ' x ' + mon.bounds.h + ' at ' + Math.round((mon.dpiScale || 0) * 100) + ' %' : 'no primary monitor') + ' for ' + r.name + ', not the target'); }
  }
  return { ok: runs.length === 3 && runs.every((r) => r.ok), runs, display: m.reason, displayMatch: m, note: 'the one-table workloads of option H and a two-table tournament on the target display; every Milestone 6 check and the unchanged memory limits apply' };
}
/** 0.37.0 M6.1: the display settings as Windows reports them (Windows only; read-only queries, nothing is changed): every monitor's
 *  physical resolution and effective DPI (scaling = DPI / 96), the desktop's applied DPI, the Windows pointer speed. Written to display.json. */
const DISPLAY_PS = [
  "$ErrorActionPreference = 'SilentlyContinue'",
  "Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public static class EmDpi { [DllImport(\"user32.dll\")] public static extern bool SetProcessDpiAwarenessContext(IntPtr v); [DllImport(\"user32.dll\")] public static extern uint GetDpiForSystem(); [DllImport(\"shcore.dll\")] public static extern int GetDpiForMonitor(IntPtr m, int t, out uint x, out uint y); [DllImport(\"user32.dll\")] public static extern IntPtr MonitorFromPoint(System.Drawing.Point p, uint f); }' -ReferencedAssemblies System.Drawing",
  "$null = [EmDpi]::SetProcessDpiAwarenessContext([IntPtr](-4))",
  "Add-Type -AssemblyName System.Windows.Forms",
  "$mons = @(); foreach ($s in [System.Windows.Forms.Screen]::AllScreens) { $x = 0; $y = 0; $h = [EmDpi]::MonitorFromPoint((New-Object System.Drawing.Point(($s.Bounds.X + 1), ($s.Bounds.Y + 1))), 2); $null = [EmDpi]::GetDpiForMonitor($h, 0, [ref]$x, [ref]$y); $mons += [ordered]@{ device = $s.DeviceName; primary = $s.Primary; width = $s.Bounds.Width; height = $s.Bounds.Height; x = $s.Bounds.X; y = $s.Bounds.Y; dpi = $x; scalePercent = [int][math]::Round($x * 100 / 96) } }",
  "$m = Get-ItemProperty 'HKCU:\\Control Panel\\Mouse'; $d = Get-ItemProperty 'HKCU:\\Control Panel\\Desktop'; $wm = Get-ItemProperty 'HKCU:\\Control Panel\\Desktop\\WindowMetrics'",
  "$o = [ordered]@{ monitors = $mons; systemDpi = [EmDpi]::GetDpiForSystem(); appliedDpi = $wm.AppliedDPI; logPixels = $d.LogPixels; pointerSpeed = $m.MouseSensitivity; enhancePointerPrecision = $m.MouseSpeed; video = @(Get-CimInstance Win32_VideoController | ForEach-Object { [ordered]@{ name = $_.Name; width = $_.CurrentHorizontalResolution; height = $_.CurrentVerticalResolution; refresh = $_.CurrentRefreshRate } }) }",
  "ConvertTo-Json -InputObject $o -Depth 5 -Compress"].join('; ');
function displaySettings(dir) {
  if (process.platform !== 'win32') return { reported: false, reason: 'not Windows' };
  try {
    const ps = path.join(process.env.WINDIR || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    const r = cp.spawnSync(ps, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', DISPLAY_PS], { encoding: 'utf8', timeout: 60000, windowsHide: true });
    const d = JSON.parse(String(r.stdout || '').trim()); d.reported = true; fs.writeFileSync(path.join(dir, 'display.json'), JSON.stringify(d, null, 1) + '\n'); return d;
  } catch (e) { return { reported: false, reason: 'the display query failed: ' + String(e.message || e).slice(0, 200) }; }
}
/** 0.37.0 M6.1: the diagnostic ZIP holds the WHOLE results folder, subfolders included (each gameplay run's work folder: run-abort record,
 *  hand-boundary traces with their frames, raw memory samples by role, host request trace, unconfirmed-press evidence). The Milestone 6
 *  runner zipped only the top-level files. A file over 32 MB, or past 1.5 GB in total, is left out and named in ZIP-OMITTED.txt. */
function writeZipTree(zipPath, dir) {
  const zlib = require('node:zlib'), crc32 = (b) => { if (zlib.crc32) return zlib.crc32(b) >>> 0; let c, crc = 0xffffffff; for (let n = 0; n < b.length; n++) { c = (crc ^ b[n]) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; } return (crc ^ 0xffffffff) >>> 0; };
  const files = [], omitted = []; let total = 0;
  const walk = (d, rel) => { for (const f of fs.readdirSync(d).sort()) { const full = path.join(d, f), r = rel ? rel + '/' + f : f, st = fs.statSync(full); if (st.isDirectory()) walk(full, r); else if (st.isFile()) { if (st.size > 32 * 2 ** 20 || total + st.size > 1.5 * 2 ** 30) omitted.push(r + ' (' + st.size + ' bytes)'); else { files.push([full, r]); total += st.size; } } } };
  walk(dir, '');
  if (omitted.length) { const f = path.join(dir, 'ZIP-OMITTED.txt'); fs.writeFileSync(f, 'Files left out of the diagnostic ZIP (size limits); they are still in the results folder:\r\n' + omitted.join('\r\n') + '\r\n'); files.push([f, 'ZIP-OMITTED.txt']); }
  const fd = fs.openSync(zipPath, 'w'), central = []; let off = 0;
  try {
    for (const [full, r] of files) {
      const data = fs.readFileSync(full), comp = zlib.deflateRawSync(data, { level: 6 }), name = Buffer.from(path.basename(dir) + '/' + r, 'utf8'), crc = crc32(data);
      const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(8, 8); h.writeUInt32LE(0, 10); h.writeUInt32LE(crc, 14); h.writeUInt32LE(comp.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(name.length, 26); h.writeUInt16LE(0, 28);
      fs.writeSync(fd, h); fs.writeSync(fd, name); fs.writeSync(fd, comp);
      const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(8, 10); c.writeUInt32LE(0, 12); c.writeUInt32LE(crc, 16); c.writeUInt32LE(comp.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(name.length, 28); c.writeUInt32LE(off, 42);
      central.push(c, name); off += 30 + name.length + comp.length;
    }
    const cd = Buffer.concat(central), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16);
    fs.writeSync(fd, cd); fs.writeSync(fd, e);
  } finally { fs.closeSync(fd); }
  return { files: files.length, omitted: omitted.length };
}
function displayLine(d) {
  if (!d || !d.reported) return 'not reported (' + ((d && d.reason) || 'unknown') + ')';
  const mons = [].concat(d.monitors || []).map((m) => m.width + ' x ' + m.height + ' at ' + m.scalePercent + ' %' + (m.primary ? ' (primary)' : '')).join('; ');
  return mons + '; Windows pointer speed ' + d.pointerSpeed + (String(d.enhancePointerPrecision) === '1' ? ', enhance pointer precision on' : ', enhance pointer precision off');
}
let LOG = null;
function suitesList(part, list, dir, log, o) {
  log('[' + part + '] ' + (LABEL[part] || part) + ': ' + list.length + ' suites'); const suites = [];
  for (let i = 0; i < list.length; i++) {
    if (INTERRUPTED) break; const f = list[i];
    if (!fs.existsSync(path.join(APP, f))) { suites.push({ file: f, missing: true, fail: 1 }); log('  (' + (i + 1) + '/' + list.length + ') MISSING ' + f); continue; }
    log('  (' + (i + 1) + '/' + list.length + ') ' + f + ' ...'); const r = runSuite(f, dir, o); suites.push(r);
    log('      ' + (r.timedOut ? 'TIMED OUT' : r.fail === 0 && r.exitCode === 0 ? 'PASS' : 'FAIL') + '  ' + r.pass + ' passed, ' + r.fail + ' failed, ' + r.skipped + ' skipped (' + r.seconds.toFixed(1) + ' s)' + (r.failedTests.length ? '\n      failed: ' + r.failedTests.join('\n      failed: ') : ''));
  }
  const sum = (k) => suites.reduce((a, s) => a + (s[k] || 0), 0);
  return { ok: suites.length === list.length && suites.every((s) => !s.missing && !s.timedOut && s.fail === 0 && s.exitCode === 0), suites, tests: sum('tests'), pass: sum('pass'), fail: sum('fail'), skipped: sum('skipped') };
}

// Ctrl+C: the child running at that moment receives it too and ends; this process then stops after that step and still writes the report
let INTERRUPTED = false;
process.on('SIGINT', () => { INTERRUPTED = true; if (LOG) try { LOG('INTERRUPTED by Ctrl+C: finishing the report and the diagnostic ZIP ...'); } catch (e) { /* closing */ } });

async function main() {
  const o = args(); const root = o.out || defaultRoot();
  const base = path.join(root, 'Milestone0.37.0-M6.3-' + stampNow() + '-' + o.mode); let dir = base; for (let n = 2; fs.existsSync(dir); n++) dir = base + '-' + n;   // never reuse a folder
  fs.mkdirSync(dir, { recursive: true });
  const rel = path.relative(APP, dir); if (!rel.startsWith('..') && !path.isAbsolute(rel)) { console.error('Refusing to write results inside the application folder: ' + dir); process.exit(2); }
  const res = { format: 'eightmax-0370m63-test-results', version: 1, release: '0.37.0 Milestone 6.3', mode: o.mode, started: new Date().toISOString(), app: APP, platform: process.platform + ' ' + os.release() + ' ' + process.arch, node: process.version, cpus: os.cpus().length, cpu: (os.cpus()[0] || {}).model, memoryGiB: +(os.totalmem() / 2 ** 30).toFixed(1), mouseSpeed: o.mouseInfo, options: { tables: o.tables, minutes: o.minutes, tableFormat: o.tableFormat, partTimeoutMin: o.partTimeoutMin, displayTarget: o.displayTarget }, parts: {} };
  fs.writeFileSync(path.join(dir, 'environment.txt'), ['application ' + APP, 'platform ' + res.platform, 'node ' + process.execPath + ' ' + process.version, 'cpus ' + res.cpus + ' (' + res.cpu + ')', 'memory ' + res.memoryGiB + ' GiB', 'mode ' + o.mode, 'mouse speed ' + o.mouseInfo.name + ' ' + o.mouseInfo.maxSpeed + ' px/s (simulator test operations only)', ''].join('\r\n'));
  const log = LOG = (t) => { process.stdout.write(t + '\n'); fs.appendFileSync(path.join(dir, 'progress.log'), new Date().toISOString() + ' ' + t + '\n'); };
  res.display = displaySettings(dir); fs.appendFileSync(path.join(dir, 'environment.txt'), 'display (as Windows reports it) ' + JSON.stringify(res.display) + '\n');
  log('EightMax Test Workbench 0.37.0 Milestone 6.3 tests (' + o.mode + '); mouse speed ' + o.mouseInfo.name + ' ' + o.mouseInfo.maxSpeed + ' px/s; results: ' + dir);
  const logChecks = (c) => { for (const x of c) log('  ' + (x.ok ? 'PASS ' : 'FAIL ') + x.name + (x.detail ? ' - ' + x.detail : '')); };
  let runnerError = null;
  try {
    for (const part of MODES[o.mode]) {
      if (INTERRUPTED) { res.parts[part] = { ok: false, notRun: true, reason: 'interrupted before this part' }; continue; }
      if (part === 'startup') { log('[startup] Startup verification ...'); const c = startupChecks(o); res.parts.startup = { ok: c.every((x) => x.ok), checks: c }; logChecks(c); }
      else if (part === 'state') res.parts.state = statePart(dir, log, o);
      else if (part === 'faults') { log('[faults] Fault injection with the simulator fixture (tournament and cash) ...'); res.parts.faults = faultsPart(dir, log, o); }
      else if (part === 'performance') { log('[performance] Profile on offline fixtures, memory growth ...'); res.parts.performance = performancePart(dir, log, o); }
      else if (part === 'targeted') { log('[targeted] ' + LABEL.targeted + ' ...'); res.parts.targeted = targetedPart(dir, log, o); }
      else if (part === 'windows' || part === 'sustained' || part === 'memory' || part === 'memory1' || part === 'heavy' || part === 'capacity' || part === 'endurance' || part === 'display') {
        if (process.platform !== 'win32') { res.parts[part] = { ok: true, notRun: true, reason: 'needs Windows (real simulator windows)' }; log('[' + part + '] NOT RUN: needs Windows (real simulator windows). This is not a pass.'); continue; }
        log('[' + part + '] REAL simulator windows: the mouse moves (' + o.mouseInfo.name + ' ' + o.mouseInfo.maxSpeed + ' px/s). Do not use the computer; Ctrl+Alt+Shift+F12 stops all input.');
        res.parts[part] = part === 'capacity' ? capacityPart(dir, log, o) : part === 'endurance' ? endurancePart(dir, log, o) : part === 'display' ? displayPart(dir, log, o, res.display) : part === 'windows' ? windowsPart(dir, log, o) : part === 'memory' ? memoryPart(dir, log, o) : part === 'memory1' ? memory1Part(dir, log, o) : part === 'heavy' ? heavyPart(dir, log, o) : sustainedPart(dir, log, o);
      } else res.parts[part] = suitesList(part, LISTS[part], dir, log, o);
    }
  } catch (e) { runnerError = e.stack || String(e); log('RUNNER ERROR: ' + runnerError); }
  res.finished = new Date().toISOString(); res.runnerError = runnerError; res.interrupted = INTERRUPTED;
  res.result = runnerError ? 'ERROR' : INTERRUPTED ? 'INTERRUPTED' : Object.values(res.parts).every((p) => p.ok) ? 'PASS' : 'FAIL';
  res.notRun = Object.entries(res.parts).filter(([, p]) => p.notRun).map(([k, p]) => k + ': ' + p.reason);
  res.timedOut = Object.values(res.parts).flatMap((p) => [...(p.suites || []).filter((s) => s.timedOut).map((s) => s.file), ...(p.runs || []).filter((r) => r.timedOut).map((r) => r.name)]);
  res.skipped = Object.values(res.parts).flatMap((p) => (p.suites || []).flatMap((s) => (s.skippedTests || []).map((t) => s.file + ': ' + t)));
  fs.writeFileSync(path.join(dir, 'results.json'), JSON.stringify(res, null, 1) + '\n');
  const lines = ['EightMax Test Workbench 0.37.0 Milestone 6.3 - test results (' + o.mode + ')', '', 'Display as Windows reports it: ' + displayLine(res.display), 'RESULT: ' + res.result + (res.notRun.length ? ' (parts not run here: ' + res.notRun.join('; ') + ')' : ''), 'Mouse speed: ' + o.mouseInfo.name + ', ' + o.mouseInfo.maxSpeed + ' px/s' + (o.mouseInfo.baseline ? ' (the baseline speed)' : ' (NOT the baseline speed of earlier runs)') + ' - simulator test operations only', 'Machine: ' + res.platform + ', ' + res.cpus + ' cores (' + res.cpu + '), ' + res.memoryGiB + ' GiB', ''];
  if (res.timedOut.length) lines.push('TIMED OUT (stopped by the runner, not passed): ' + res.timedOut.join(', '), '');
  for (const [k, p] of Object.entries(res.parts)) {
    if (p.notRun) { lines.push(k + ': NOT RUN (' + p.reason + ')', ''); continue; }
    if (k === 'startup') { lines.push('Startup verification: ' + (p.ok ? 'PASS' : 'FAIL')); for (const c of p.checks) lines.push('  ' + (c.ok ? 'PASS ' : 'FAIL ') + c.name + (c.ok ? '' : ': ' + c.detail)); }
    else if (p.runs) { lines.push(k + ': ' + (p.ok ? 'PASS' : 'FAIL') + (p.note ? ' (' + p.note + ')' : '')); if (p.display) lines.push('  display: ' + p.display); for (const r of p.runs) { lines.push('  ' + (r.timedOut ? 'TIMED OUT ' : r.ok ? 'PASS ' : 'FAIL ') + r.name + ' (exit ' + r.exitCode + ', ' + Math.round(r.seconds) + ' s' + (r.timedOut && r.limitMin ? ', time limit ' + r.limitMin + ' min' : '') + ')'); if (r.capacity && !r.capacity.error) lines.push(...CAP.lines([r.capacity]).slice(1).map((l) => '  ' + l)); } if (p.comparison) lines.push(...p.comparison.map((l) => '  ' + l)); }
    else { lines.push((LABEL[k] || k) + ': ' + (p.ok ? 'PASS' : 'FAIL') + ' - ' + p.pass + ' passed, ' + p.fail + ' failed, ' + p.skipped + ' skipped in ' + p.suites.length + ' suites'); for (const s of p.suites.filter((x) => x.missing || x.fail || x.exitCode || x.timedOut)) lines.push('  FAIL ' + s.file + (s.missing ? ' (missing)' : s.timedOut ? ' (TIMED OUT)' : ': ' + (s.failedTests || []).join('; '))); if (p.oracle) lines.push('  oracle matrix: ' + (p.oracle.ok ? 'PASS' : 'FAIL') + (p.oracle.summary ? ' - silent contradictions ' + p.oracle.summary.silentContradictions + ', untracked although the opening was read ' + p.oracle.summary.untrackedDespiteOpening : '')); if (p.profile) lines.push('  profile: ' + (p.profile.ok ? 'written' : 'FAILED') + ' (profile-0370m6.json)'); }
    lines.push('');
  }
  if (res.skipped.length) lines.push('Skipped tests (not passed):', ...res.skipped.map((s) => '  ' + s), '');
  if (runnerError) lines.push('The test runner itself failed: ' + runnerError.split('\n')[0], '');
  if (INTERRUPTED) lines.push('The run was INTERRUPTED (Ctrl+C). Parts after the interruption did not run; nothing here is a pass for them.', '');
  lines.push('What this tested: input only to registered bundled simulator windows (press interlock, emergency stop, refusals), one outcome class', 'per operation, actions confirmed by the table state and the frame-stamp action journal (late journal evidence recorded only),', 'raw frames returned to the frame pool, process ownership, hand-state reconstruction against the simulator oracle, fault injection and recovery, the per-frame', 'profile and memory growth, and the Milestone 5 / 4 / 3 / 2 / 1 / 4.0 regression. Decisions are scripted test decisions: no solver is', 'connected. Results folder:', '  ' + dir);
  fs.writeFileSync(path.join(dir, 'SUMMARY.txt'), lines.join('\r\n') + '\r\n');
  const zip = dir + '.zip'; try { const z = writeZipTree(zip, dir); log('Diagnostic ZIP: ' + zip + ' (' + z.files + ' files, subfolders included' + (z.omitted ? '; ' + z.omitted + ' too large, named in ZIP-OMITTED.txt' : '') + ')'); } catch (e) { log('The diagnostic ZIP could not be written: ' + e.message); }
  fs.writeFileSync(path.join(root, 'last-0370m63-run.txt'), dir + '\r\n' + zip + '\r\n' + res.result + '\r\n');
  log('RESULT: ' + res.result + (res.notRun.length ? ' (not run here: ' + res.notRun.join('; ') + ')' : ''));
  process.exit(res.result === 'PASS' ? 0 : res.result === 'FAIL' ? 1 : 2);
}

if (require.main === module) main().catch((e) => { console.error(e.stack || e); process.exit(2); });
module.exports = { writeZipTree, SAFETY, STATE, PERFORMANCE, RELEASE_TESTS, REGRESSION, TARGETED, TARGETED_M62, TARGETED_M63, MODES, startupChecks, RELEASE_FILE, CASH_MIN_HANDS, cashMinHands, sustainedArgs, capacityArgs, CAPACITY, ENDURANCE, DISPLAY_TARGET, parseDisplayTarget, displayMatches, displayLine, HARNESS_NODE_FLAGS, plannedMinutesOf, runLimitMin };
