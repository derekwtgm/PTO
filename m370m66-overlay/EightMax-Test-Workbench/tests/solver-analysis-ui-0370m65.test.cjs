'use strict';
// EightMax Test Workbench 0.37.0 Milestone 6.5 package U: section 7 of the "Solver analysis" panel (src/solver-analysis-ui-0370m65.js,
// src/solver-analysis-report-0370m65.js) and the 6.5 endpoints of the analysis service (analysis/service-0370m65.cjs, design section 6).
//  - helpers (no browser, no engine): report, strategy source, 95 % intervals, limitations, compare, the offline HTML report, the run
//    form, the convergence block (analysis/quality.cjs) on the committed example; the new browser modules make no request of their own
//    and use textContent only; the pages load them;
//  - endpoints with fake engines (tests/fixtures/m65/fake-engines, Linux): token, origin, engines/compatibility with a rejected
//    engine and its code, hardware with the GPU statement, run checks, the heads-up DCFR refusal engine-feature-missing (nothing
//    trained), unknown paths;
//  - one engine run at a time (fake engine whose training never ends): while a 6.5 run trains, analyze (6.4), engines/select,
//    engines/rollback, runs and hardware answer 409; while a 6.4 analyze job trains, runs, select, rollback and hardware answer 409;
//  - the 6.5 jobs object with a gated engine manager: a hardware probe blocks runs and a second probe; the hardware cache is per
//    engine identity, expires and is refreshed on request; a pause with no training running is reported and not left pending;
//    the 6.4 job flag (busy64) blocks runs and probes;
//  - REAL engines in the browser at 3072 x 1728 CSS px, device scale 1.25 (= 3840 x 2160 at 125 %): the Linux mwcli of EightMax 5.35
//    (EIGHTMAX_M64_MWCLI, pinned) as a legacy engine and of 5.36 (EIGHTMAX_M65_MWCLI_536 or EIGHTMAX_M65_MWCLI) as the supported one
//    in a temporary application root; engines, hardware, a preflop run paused and resumed through the training runner, the result,
//    the linked flop analysis with its stages, the heads-up decision (5.35: engine-feature-missing; 5.36 by its --capabilities: without
//    huSolver the same refusal, with huSolver the DCFR stage or its labelled refusal), the store, select / roll back, compare two engines and two budgets, a cancelled run,
//    the report export (JSON + offline HTML). The quality gate is always 'enforce' in a UI run: the preflop-rooted runs are
//    insufficiently-trained (asserted: class, failing checks, no strategy, no recommendation, figures only WITHHELD); the linked flop
//    decision passes the gate and carries the recommended-result steps (native / store-hit sources, budget stability). Every screen is checked for horizontal scroll, controls of at least 24 CSS px and
//    clipped text. Screenshots (PNG < 2 MB) and the measured runs are written ONLY when EIGHTMAX_M65_UI_SHOTS names a directory.
// The service listens on 127.0.0.1 with an ephemeral port (port 0) only while a test runs (allowed for package U UI tests) and is
// stopped in finally. Threads 1, memory <= 2048 MiB, one engine run at a time. Without Playwright or the engines the tests are SKIPPED.
const test = require('node:test'), assert = require('node:assert/strict'), path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto'), url = require('url');
let chromium = null; try { ({ chromium } = require('playwright')); } catch (e) { /* not installed */ }
const ROOT = path.join(__dirname, '..');
const REP = require('../src/solver-analysis-report-0370m65.js'), U65 = require('../src/solver-analysis-ui-0370m65.js'), U64 = require('../src/solver-analysis-ui.js');
const R = require('../src/solver-analysis-result.js'), RH = require('../src/recorded-hand.js');
const J65 = require('../analysis/service-0370m65.cjs'), S = require('../analysis/service.cjs'), EM = require('../analysis/engine-manager.cjs'), Q = require('../analysis/quality.cjs');
const MF = require('../tools/engine-manifest-0370m65.cjs'), TE = require('../tools/trusted-engines-0370m65.cjs'), SI = require('../analysis/solver-identity.cjs');
const REC = require('../tools/record-hands-0370m64.cjs');

const FI = path.join(ROOT, 'examples', 'solver-analysis', 'first-integration'), H25 = path.join(ROOT, 'examples', 'solver-analysis', 'hands', 'first-integration-bb-vs-co-open-2.5.jsonl');
const FAKES = path.join(__dirname, 'fixtures', 'm65', 'fake-engines'), HOST = EM.hostPlatform();
const SCEN = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/m64/translate/scenarios.json'), 'utf8')).scenarios;
const record = (name) => { const s = SCEN.find((x) => x.name === name); return REC.runScenario(Object.assign({ label: s.name }, s.script)).record; };
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex'), shaFile = (f) => sha(fs.readFileSync(f));
const tmp = (p) => fs.mkdtempSync(path.join(os.tmpdir(), p)), rm = (d) => fs.rmSync(d, { recursive: true, force: true });
const NO_SH = process.platform !== 'linux' ? 'the fake engines are /bin/sh scripts (Linux)' : false;
const B535 = '2e68f567199245a4';
// the real engines (Linux builds): 5.35 pinned; 5.36 any build that answers --capabilities 5.36 (its SHA-256 and build are recorded)
const MW35 = process.env.EIGHTMAX_M64_MWCLI ? path.resolve(process.env.EIGHTMAX_M64_MWCLI) : null;
const MW36 = process.env.EIGHTMAX_M65_MWCLI_536 ? path.resolve(process.env.EIGHTMAX_M65_MWCLI_536) : process.env.EIGHTMAX_M65_MWCLI ? path.resolve(process.env.EIGHTMAX_M65_MWCLI) : null;
const REAL35 = !!(MW35 && fs.existsSync(MW35) && process.platform === 'linux' && shaFile(MW35) === SI.PINNED.linuxMwcli.sha256);
const REAL36 = !!(MW36 && fs.existsSync(MW36) && process.platform === 'linux');
const NO_BROWSER = chromium && fs.existsSync(path.join(ROOT, 'START.html')) ? false : 'needs Playwright and START.html';
const NO_REAL = NO_BROWSER || (REAL35 && REAL36 ? false : 'needs EIGHTMAX_M64_MWCLI (pinned Linux 5.35 mwcli) and EIGHTMAX_M65_MWCLI_536 / EIGHTMAX_M65_MWCLI (Linux 5.36 mwcli)');
// evidence only on request (a directory; never written by default, so a suite run changes no tracked file)
const SHOTS = process.env.EIGHTMAX_M65_UI_SHOTS && process.env.EIGHTMAX_M65_UI_SHOTS !== '0' ? path.resolve(process.env.EIGHTMAX_M65_UI_SHOTS) : null;
const VIEW = { width: 3072, height: 1728 }, DSF = 1.25;

// ---------------------------------------------------------------------------------------------------- temporary worlds
/** A temporary application root (solvers/<id>/mwcli + manifest, TRUSTED-ENGINES.json), a data dir and a work dir. */
async function world(engines) {
  const base = tmp('m65-ui-'), root = path.join(base, 'app'), data = path.join(base, 'data'), work = path.join(base, 'work');
  fs.mkdirSync(path.join(root, 'solvers'), { recursive: true }); fs.mkdirSync(data); fs.mkdirSync(work);
  const items = [];
  for (const e of engines) {
    const folder = path.join(root, 'solvers', e.id); fs.mkdirSync(folder); fs.copyFileSync(e.program, path.join(folder, 'mwcli')); fs.chmodSync(path.join(folder, 'mwcli'), 0o755);
    const r = await MF.makeManifest(folder, Object.assign({ engineId: e.id, engineVersion: e.version, program: 'mwcli', platform: HOST, source: { kind: 'test: package U world' } }, e.manifest || {}));
    assert.equal(r.ok, true, JSON.stringify(r));
    fs.writeFileSync(path.join(folder, EM.MANIFEST_FILE), r.text);
    if (e.status) items.push({ manifest: path.join(folder, EM.MANIFEST_FILE), status: e.status });
  }
  const t = await TE.makeTrust(items); assert.equal(t.ok, true, JSON.stringify(t));
  fs.writeFileSync(path.join(root, 'solvers', 'TRUSTED-ENGINES.json'), t.text);
  const manager = EM.createManager({ root, dataDir: data, env: {}, buildIdTimeoutMs: 8000, capabilitiesTimeoutMs: 8000 });
  return { base, root, data, work, manager, done: () => rm(base) };
}
/** The analysis service on 127.0.0.1, ephemeral port (stopped by the caller). */
async function service(w, extra) {
  const svc = S.createService65(Object.assign({ port: 0, root: ROOT, engineManager: w.manager, analyzerConfig: { workBase: w.work }, maxLimits: { threads: 1, memMiB: 2048 } }, extra || {}));
  const st = await svc.start(); assert.equal(st.ok, true, JSON.stringify(st));
  assert.equal(new URL(st.url).hostname, '127.0.0.1');
  const call = async (rel, method, body, headers) => {
    const r = await fetch(st.url + 'api/analysis/' + rel, { method: method || 'GET', headers: Object.assign({ 'X-EightMax-Analysis': st.token }, body ? { 'Content-Type': 'application/json' } : {}, headers || {}), body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, body: await r.json() };
  };
  const waitRun = async (id, every) => { for (;;) { await new Promise((x) => setTimeout(x, 200)); const r = await call('runs/' + id); if (every) await every(r.body); if (r.body.state !== 'running') return r.body; } };
  return { svc, st, call, waitRun };
}

// ---------------------------------------------------------------------------------------------------- helpers (no browser)
test('M6.5 U helpers: report, strategy source, intervals, limitations, compare, offline HTML, run form, convergence; pure modules', () => {
  const r = readJson(path.join(FI, 'workbench-result.json'));
  assert.equal(R.validate(r).ok, true);
  // strategy source: native / store hit / imported / precomputed chart / none
  assert.equal(REP.strategySource(r, { origin: 'job', job: { trainings: [{ key: 'k', how: 'trained' }] } }).kind, 'native-calculation');
  assert.equal(REP.strategySource(r, { origin: 'job', job: { trainings: [{ key: 'k', how: 'store-hit' }] } }).kind, 'store-hit');
  assert.equal(REP.strategySource(r, { origin: 'file' }).kind, 'imported');
  assert.equal(REP.strategySource(readJson(path.join(FI, 'precomputed-2.0-result.json')), {}).kind, 'precomputed-chart');
  assert.equal(REP.strategySource(readJson(path.join(FI, 'chart-refusal-2.5-result.json')), {}).kind, 'none');
  assert.deepEqual([...REP.SOURCE_KINDS], ['native-calculation', 'precomputed-chart', 'store-hit', 'saved-result', 'imported', 'approximation', 'none']);
  // a saved result (a file in <data dir>/analysis-results) is a store hit only when every strategy-store state it kept is present and intact
  const K1 = 'a'.repeat(64), K2 = 'b'.repeat(64);
  const sav = (storeKeys, storeChecks) => REP.strategySource(r, { origin: 'saved', saved: { storeKeys, storeChecks } });
  assert.equal(sav([K1, K2], [{ key: K1, ok: true }, { key: K2, ok: true }]).kind, 'store-hit');
  assert.match(sav([K1, K2], [{ key: K1, ok: true }, { key: K2, ok: true }]).text, /^store hit: a saved result whose 2 strategy-store state\(s\) are present and intact/);
  const scr = sav([], []); assert.equal(scr.kind, 'saved-result'); assert.match(scr.text, /^saved result: .*kept no strategy-store state \(scratch store\)/);
  const miss = sav([K1, K2], [{ key: K1, ok: true }, { key: K2, ok: false, code: 'cache-corrupt' }]); assert.equal(miss.kind, 'saved-result'); assert.match(miss.text, /1 of its 2 strategy-store state\(s\) missing or failed \(bbbbbbbbbbbb\.\.\. cache-corrupt\)/);
  assert.equal(sav([K1], []).kind, 'saved-result', 'not checked is no store hit'); assert.equal(REP.strategySource(r, { origin: 'saved' }).kind, 'saved-result');
  assert.equal(REP.buildReport({ result: r, origin: 'saved', saved: { storeKeys: [], storeChecks: [] } }).strategySource.kind, 'saved-result');
  // budget stability shown as text: per-action frequencies with fixed decimals, never raw JSON
  const bst = U65.budgetStabilityText(Q.checkBudgetStability([0.19371760121245812, 0.4266, 0.37968239878754185], [0.182, 0.3229, 0.4951], { budget: 20000, budget2: 40000 }));
  assert.match(bst, /^Budget stability \(analysis\/quality\.cjs\): FAIL - largest change of an action frequency 11\.54 % \(threshold 5\.00 %\); B 20,000 deals, 2B 40,000 deals; action frequency at B -> 2B: action 1 19\.37 % -> 18\.20 %, action 2 42\.66 % -> 32\.29 %, action 3 37\.97 % -> 49\.51 %$/);
  const bsx = Q.checkBudgetStability([0.5, 0.5], [0.52, 0.48], { budget: 10000, budget2: 20000 }); bsx.detail.actions = ['fold', 'all-in'];
  assert.match(U65.budgetStabilityText(bsx), /PASS - .*fold 50\.00 % -> 52\.00 %, all-in 50\.00 % -> 48\.00 %$/); assert.ok(!/[{}\[\]"]/.test(U65.budgetStabilityText(bsx)), 'no JSON');
  assert.equal(U65.budgetStabilityText({ id: 'budget-stability', status: 'NOT RUN', detail: 'needs B and 2B' }), 'Budget stability (analysis/quality.cjs): NOT RUN - needs B and 2B');
  // evidence files are written only on request (EIGHTMAX_M65_UI_SHOTS names a directory)
  if (!process.env.EIGHTMAX_M65_UI_SHOTS) assert.equal(SHOTS, null);
  // 95 % interval: EV +- 1.96 x standard error; none without a standard error
  const a = r.actions.find((x) => fin(x.evStdErr) && x.evStdErr > 0), iv = REP.evInterval(a);
  assert.ok(Math.abs(iv[0] - (a.evBB - 1.959963984540054 * a.evStdErr)) < 1e-12 && Math.abs(iv[1] - (a.evBB + 1.959963984540054 * a.evStdErr)) < 1e-12);
  assert.equal(REP.evInterval({ evBB: 1 }), null);
  // limitations: the model assumptions of the result, refusals with codes, NOT RUN items (quality checks, GPU, not checkable)
  const lim = REP.limitations(r, { gpu: { used: false, text: 'CPU-only' }, verification: { checks: [{ name: 'engine output recomputed', notCheckable: true, detail: 'needs the solver' }] } });
  assert.ok(lim.assumptions.length >= 3); assert.deepEqual(lim.refusals, []);
  assert.ok(lim.notRun.some((x) => /quality checks.*NOT RUN/.test(x)) && lim.notRun.some((x) => /^GPU: not used/.test(x)) && lim.notRun.some((x) => /engine output recomputed/.test(x)));
  const ref = REP.limitations(readJson(path.join(FI, 'chart-refusal-2.5-result.json')), {});
  assert.ok(ref.refusals.length >= 1 && ref.refusals.every((x) => typeof x.code === 'string' && x.code.length));
  // compare: identical / different / other decision
  const same = REP.compareResults(r, r, ['A', 'B']);
  assert.equal(same.ok, true); assert.equal(same.sameDecision, true); assert.deepEqual(same.differences, []); assert.equal(same.statesIdentical, true); assert.equal(same.maxFreqDiff, 0);
  const r2 = JSON.parse(JSON.stringify(r)); r2.actions[0].frequency += 0.01; r2.actions[1].frequency -= 0.01; r2.solver.build = '0123456789abcdef'; r2.reproducibility.stateSha256 = 'f'.repeat(64);
  const diff = REP.compareResults(r, r2, ['A', 'B']);
  assert.equal(diff.statesIdentical, false); assert.ok(Math.abs(diff.maxFreqDiff - 0.01) < 1e-12);
  assert.ok(diff.differences.some((d) => d.what === 'engine') && diff.differences.some((d) => /state SHA-256/.test(d.what)) && diff.differences.some((d) => /largest action frequency difference/.test(d.what)));
  const other = JSON.parse(JSON.stringify(r)); other.input.actionIndex = 3;
  assert.equal(REP.compareResults(r, other).sameDecision, false); assert.equal(REP.compareResults(r, other).ok, false);
  assert.equal(REP.compareResults(null, r).ok, false);
  // the report document and its HTML page: offline, self-contained, no script, no external asset, no link; text escaped
  const rep = REP.buildReport({ result: r, compare: same, createdAt: '2026-12-12T00:00:00.000Z' });
  assert.equal(rep.format, 'eightmax-workbench-analysis-report'); assert.equal(rep.version, 1); assert.equal(rep.gtoClaim, false); assert.equal(rep.accuracyVerified, false);
  assert.equal(rep.decision.recordKey, r.input.recordKey); assert.equal(rep.stages.length, 1); assert.ok(rep.limitations.assumptions.length >= 3);
  const evil = JSON.parse(JSON.stringify(r)); evil.source.label = '<script>alert(1)</script><img src="http://x/y.png">';
  const html = REP.reportHtml(REP.buildReport({ result: evil }));
  const tags = (h) => h.match(/<[^>]*>/g) || [], OFFLINE = (h) => !tags(h).some((t) => /^<\/?(script|link|img|iframe|object|embed|base|form|a)\b|\s(src|href|action|srcset)\s*=|https?:/i.test(t)) && !/url\(|@import/i.test(h);
  assert.match(html, /^<!DOCTYPE html>/); assert.ok(OFFLINE(html), 'no script, no external asset, no link (tags)');
  const plain = REP.reportHtml(REP.buildReport({ result: r, compare: same })); assert.ok(OFFLINE(plain) && !/<script|src=|href=|https?:\/\//i.test(plain), 'the report of the committed example: no script, no reference at all');
  assert.match(html, /&lt;script&gt;/); assert.match(html, /no claim of game-theory-optimal play/);
  assert.ok(!/\bGTO\b[^-]*%|\d+(\.\d+)?\s*%\s*GTO/i.test(html), 'no GTO percentage');
  // the run form
  const max = { threads: 1, memMiB: 2048, deals: 2000000, timeoutMs: 1800000, evSamples: 200000 };
  const good = { mode: 'preflop-rooted', budgets: { preflop: '20000', flop: '20000', turn: '20000', river: '20000' }, threads: '1', memMiB: '2048', timeoutS: '600', evSamples: '2000', chunkDeals: '5000', store: 'scratch', huFallback: 'refuse' };
  const rr = U65.readRun(good, max); assert.equal(rr.ok, true, rr.problems.join('; '));
  assert.deepEqual(rr.body, { mode: 'preflop-rooted', budgets: { preflop: 20000, flop: 20000, turn: 20000, river: 20000 }, threads: 1, memMiB: 2048, timeoutMs: 600000, evSamples: 2000, chunkDeals: 5000, store: 'scratch', huFallback: 'refuse' });
  for (const [k, v] of [['threads', '2'], ['memMiB', '4096'], ['chunkDeals', '999'], ['mode', 'guess'], ['timeoutS', '0'], ['evSamples', 'x']]) assert.equal(U65.readRun(Object.assign({}, good, { [k]: v }), max).ok, false, k + ' ' + v);
  assert.equal(U65.readRun(Object.assign({}, good, { budgets: Object.assign({}, good.budgets, { flop: '2000001' }) }), max).ok, false, 'above the service maximum');
  assert.equal(U65.readRun(Object.assign({}, good, { streams: 'deal', batchDeals: '8', chunkDeals: '5004' }), max).ok, false, 'chunk not a multiple of the batch');
  assert.deepEqual(U65.progressRows({ state: 'running', progress: { dealsCompleted: 5000, run: { dealsDone: 5000, dealsTarget: 20000, chunkIndex: 1, chunkCount: 4, chunkDeals: 5000 }, threadsRequested: 1, threadsUsed: 1, memMiB: 1024, peakRssMiB: 62.3, elapsedMs: 1500 } }).map((x) => x[0]),
    ['State', 'Stage', 'Deals completed (this job)', 'Training run', 'Elapsed time', 'Threads requested / used', 'Solver memory (peak of the last chunk) / budget', 'CPU busy (whole computer, all processes)', 'GPU', 'Free memory (computer) / service process']);
  assert.equal(U65.progressFraction({ state: 'running', progress: { run: { dealsDone: 5000, dealsTarget: 20000 } } }), 0.25);
  assert.equal(U65.progressRows({ state: 'running', progress: {} })[8][1], 'not used (CPU-only calculation)');
  // the convergence block: analysis/quality.cjs checks on the result's figures; NOT RUN never counted as passed
  const cv = J65.convergenceOf(r);
  assert.deepEqual(cv.checks.map((c) => c.id), ['row-trained', 'visits', 'ev-ci95', 'continuation-fallback', 'range-fallback', 'hu-exploitability', 'seed-stability', 'budget-stability', 'multiway-deviation-gain']);
  assert.ok(cv.checks.every((c) => [Q.STATUS.PASS, Q.STATUS.FAIL, Q.STATUS.NOT_RUN].includes(c.status)));
  assert.ok(Q.RESULT_CLASSES.includes(cv.classification.resultClass)); assert.equal(cv.gtoClaim, false); assert.equal(cv.accuracyVerified, false);
  assert.equal(cv.checks.find((c) => c.id === 'seed-stability').status, 'NOT RUN');
  const bs = J65.convergenceOf(r, { budgetPair: { freqB: [0.5, 0.5], freq2B: [0.5, 0.5], budget: 10000, budget2: 20000 } }).checks.find((c) => c.id === 'budget-stability');
  assert.equal(bs.status, 'PASS');
  assert.equal(J65.convergenceOf(readJson(path.join(FI, 'chart-refusal-2.5-result.json'))).classification.resultClass, 'unsupported');
  // 0.37.0 Milestone 6.5 (quality gate enforce, new check of the product fix, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md) G-9: verification verdict of a refusal: 'verified' only when it carries no numbers (the 6.4 rule); an insufficiently
  // trained result (qualityGate enforce) keeps its figures in source.detail.withheld and section 7.5 shows them labelled WITHHELD, so its
  // verdict is at most 'structure-verified' and the withheld figures are listed as not checkable here (docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
  {
    const recs = RH.parseJsonl(fs.readFileSync(H25, 'utf8')).records, findRecord = (k) => recs.find((x) => RH.recordKey(x) === k) || null;
    const ref = readJson(path.join(FI, 'chart-refusal-2.5-result.json')), wh = JSON.parse(JSON.stringify(ref));
    wh.source.detail = Object.assign({}, wh.source.detail, { withheld: { actions: JSON.parse(JSON.stringify(r.actions)) } }); assert.equal(R.validate(wh).ok, true);
    const v0 = U65.verifyResult65(ref, U64.verifyResult, { findRecord }), v1 = U65.verifyResult65(wh, U64.verifyResult, { findRecord });
    assert.equal(v0.ok, true); assert.equal(v0.verdict, 'verified', 'a refusal with no numbers');
    assert.equal(v1.ok, true); assert.equal(v1.verdict, 'structure-verified', 'withheld numbers are shown: not verified here'); assert.equal(v1.numbersVerified, false);
    assert.ok(v1.checks.some((c) => c.notCheckable && /^withheld figures/.test(c.name)));
    assert.ok(!v0.checks.some((c) => /^withheld figures/.test(c.name)));
  }
  // run requests (service side): the maximum, modes, budgets
  assert.equal(J65.normaliseRun({ mode: 'quick' }, max).run.budgets.flop, 20000);
  assert.equal(J65.normaliseRun({ threads: 2 }, max).ok, false); assert.equal(J65.normaliseRun({ memMiB: 4096 }, max).ok, false); assert.equal(J65.normaliseRun({ mode: 'x' }, max).ok, false);
  assert.equal(J65.normaliseRun({ budgets: { river: 999 } }, max).ok, false); assert.equal(J65.normaliseRun({ huFallback: 'yes' }, max).ok, false);
  assert.equal(J65.normaliseRun({ streams: 'deal', batchDeals: 8, chunkDeals: 5000 }, max).ok, true);
  assert.equal(J65.normaliseRun({ streams: 'deal', batchDeals: 8, chunkDeals: 5001 }, max).ok, false);
  // the new browser modules are pure: no request of their own (the 6.4 panel's same-origin function only), textContent only
  const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"\\])\/\/.*$/gm, '$1');
  for (const f of ['src/solver-analysis-ui-0370m65.js', 'src/solver-analysis-report-0370m65.js']) {
    const c = strip(fs.readFileSync(path.join(ROOT, f), 'utf8'));
    for (const w of ['fetch(', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'sendBeacon', 'innerHTML', 'outerHTML', 'insertAdjacentHTML', 'document.write', 'localStorage', 'sessionStorage', 'indexedDB', 'eval(', 'new Function', 'http://', 'https://',
      'simulator-controls', 'WorkbenchSimulator', 'simulatorControls', 'input-scheduler', 'WorkbenchInput', 'windows-input-driver', 'desktop-host', 'WorkbenchDesktop', 'simc-', 'estop', 'capture-manager', 'executeDecision', 'engine-manager', 'TRUSTED-ENGINES'])
      assert.ok(!c.includes(w), f + ' must not contain ' + w);
    assert.ok([...fs.readFileSync(path.join(ROOT, f))].every((b) => b < 0x80), f + ' is ASCII');
  }
  assert.ok(!/['"`]api\//.test(strip(fs.readFileSync(path.join(ROOT, 'src/solver-analysis-ui-0370m65.js'), 'utf8')).replace(/call\('[^']*'/g, '')), 'paths are relative to api/analysis/ (the 6.4 request function adds the prefix)');
  // the pages load both modules after the 6.4 section
  const dash = fs.readFileSync(path.join(ROOT, 'dashboard.html'), 'utf8'), start = fs.readFileSync(path.join(ROOT, 'START.html'), 'utf8');
  const i64 = dash.indexOf('<script src="src/solver-analysis-ui.js"></script>'), ir = dash.indexOf('<script src="src/solver-analysis-report-0370m65.js"></script>'), iu = dash.indexOf('<script src="src/solver-analysis-ui-0370m65.js"></script>');
  assert.ok(i64 > 0 && ir > i64 && iu > ir, 'dashboard.html loads the report and section 7 after the 6.4 section');
  for (const f of ['src/solver-analysis-report-0370m65.js', 'src/solver-analysis-ui-0370m65.js']) assert.ok(start.includes(fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/<\/script/g, '<\\/script')), 'START.html embeds the current ' + f);
  assert.equal(U64.HONESTY.length > 0, true);
});
const fin = (v) => typeof v === 'number' && Number.isFinite(v);

// ---------------------------------------------------------------------------------------------------- endpoints, fake engines
// 0.37.0 Milestone 6.5 (quality gate enforce, new check of the product fix, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md) G-10: the Node verifier
// (analysis/analyzer.cjs verifyResult and tools/solver-analysis-0370m64.cjs verify-result) agrees with the browser (G-9): a refusal with no numbers is
// VERIFIED (exit 0); the same refusal carrying WITHHELD figures (source.detail.withheld.actions) is STRUCTURE VERIFIED (exit 3), numbersVerified false,
// with the withheld figures listed as NOT CHECKED (no tool re-checks them, --recompute included)
test('M6.5 U Node verifier agrees with the browser: withheld figures make a refusal structure-verified only (G-10)', async () => {
  const A = require('../analysis/analyzer.cjs'), cp = require('node:child_process');
  const FI2 = path.join(ROOT, 'examples', 'solver-analysis', 'first-integration');
  const ref = readJson(path.join(FI2, 'chart-refusal-2.5-result.json')), ap = readJson(path.join(FI2, 'approximation-2.5-result.json')), wh = JSON.parse(JSON.stringify(ref));
  assert.ok(ap.actions.length > 0);
  wh.source.detail = Object.assign({}, wh.source.detail, { withheld: { actions: JSON.parse(JSON.stringify(ap.actions)) } }); assert.equal(R.validate(wh).ok, true);
  const wb = tmp('m65-g10-');
  try {
    const an = A.createAnalyzer({ root: ROOT, workBase: wb, cache: false, env: {}, platform: 'linux' });
    try {
      const v0 = await an.verifyResult(ref), v1 = await an.verifyResult(wh), v2 = await an.verifyResult(wh, { recompute: true });
      assert.equal(v0.ok, true, JSON.stringify(v0.checks)); assert.equal(v0.verdict, 'verified', 'a refusal with no numbers'); assert.equal(v0.numbersVerified, null);
      assert.ok(!v0.checks.some((c) => /^withheld figures/.test(c.name)));
      for (const v of [v1, v2]) {
        assert.equal(v.ok, true, JSON.stringify(v.checks)); assert.equal(v.verdict, 'structure-verified', 'withheld numbers are carried: not verified'); assert.equal(v.numbersVerified, false);
        assert.ok(v.checks.some((c) => c.notChecked && /^withheld figures \(\d+ action\(s\)/.test(c.name)), JSON.stringify(v.checks));
      }
    } finally { an.close(); }
    const f0 = path.join(wb, 'ref.json'), f1 = path.join(wb, 'wh.json'); fs.writeFileSync(f0, JSON.stringify(ref)); fs.writeFileSync(f1, JSON.stringify(wh));
    const run = (f) => cp.spawnSync(process.execPath, [path.join(ROOT, 'tools', 'solver-analysis-0370m64.cjs'), 'verify-result', f], { encoding: 'utf8', timeout: 60000 });
    const r0 = run(f0), r1 = run(f1);
    assert.equal(r0.status, 0, r0.stdout + r0.stderr); assert.match(r0.stdout, /^VERIFIED /m);
    assert.equal(r1.status, 3, r1.stdout + r1.stderr); assert.match(r1.stdout, /^STRUCTURE VERIFIED - withheld figures NOT verified \(not re-checked by this tool, also not with --recompute\) /m); assert.match(r1.stdout, /^NOT CHECKED withheld figures/m);
  } finally { rm(wb); }
});

test('M6.5 U endpoints (fake engines): token, compatibility with a rejected engine, hardware and GPU, run checks, heads-up DCFR refusal, one run at a time', { skip: NO_SH, timeout: 120000 }, async () => {
  const w = await world([{ id: 'eightmax-5.36-fake', program: path.join(FAKES, 'fake-536.sh'), version: '5.36', status: 'supported', manifest: { build: '536fa4e000000001', apiVersion: '1.0.0', resultCompatibleWith: [B535], run: false } },
    { id: 'eightmax-5.36-wrong', program: path.join(FAKES, 'wrong-build.sh'), version: '5.36', status: 'supported', manifest: { build: '536fa4e000000001', apiVersion: '1.0.0', resultCompatibleWith: [B535], run: false } }]);
  const { svc, st, call } = await service(w);
  try {
    // the token and the origin rules apply to every 6.5 path
    for (const p of ['engines/compatibility', 'hardware', 'runs', 'store', 'store/results']) {
      const r = await fetch(st.url + 'api/analysis/' + p); assert.equal(r.status, 403, p); assert.equal((await r.json()).code, 'token-refused', p);
    }
    assert.equal((await call('runs', 'GET', null, { Origin: 'http://example.com' })).status, 403, 'another origin');
    assert.equal((await call('runs', 'GET', null, { 'Sec-Fetch-Site': 'cross-site' })).status, 403, 'cross-site');
    const stat = (await call('status')).body; assert.equal(stat.runs65.api, 'api/analysis/runs'); assert.equal(stat.runs65.busy, false);
    // engines/compatibility: the usable engine with its routes, the rejected one with its code
    const c = await call('engines/compatibility'); assert.equal(c.status, 200, JSON.stringify(c.body));
    const ok = c.body.engines.find((e) => e.engineId === 'eightmax-5.36-fake'), bad = c.body.engines.find((e) => e.engineId === 'eightmax-5.36-wrong');
    assert.equal(ok.usable, true); assert.equal(ok.active, true); assert.equal(ok.routes['preflop-mccfr'].ok, true); assert.equal(ok.routes['mw-mccfr-postflop'].ok, true);
    assert.deepEqual(ok.routes['hu-dcfr'], { ok: false, missing: ['huSolver'], code: 'engine-feature-missing' }, 'no heads-up DCFR until S2 lands');
    assert.equal(ok.ranges, '--ranges (one state load)'); assert.equal(ok.gpuTraining, false);
    assert.equal(bad.usable, false); assert.equal(bad.code, 'engine-build-mismatch');
    const rows = U65.engineRows(c.body); assert.match(rows.find((x) => x[0] === 'eightmax-5.36-wrong')[4], /^REJECTED engine-build-mismatch/);
    assert.match(rows.find((x) => x[0] === 'eightmax-5.36-fake')[5], /heads-up DCFR: no \(engine-feature-missing: huSolver\)/);
    // hardware: the fake refuses --hardware (usage) -> the code is shown, the Workbench defaults labelled, GPU not used
    const h = await call('hardware'); assert.equal(h.status, 200, JSON.stringify(h.body));
    assert.equal(h.body.hardware, null); assert.ok(h.body.hardwareCode); assert.match(h.body.recommendation.source, /no engine recommendation/);
    assert.equal(h.body.gpu.used, false); assert.match(h.body.gpu.text, /^not used: the calculation is CPU-only/);
    assert.equal(h.body.workbench.logicalProcessors, os.cpus().length); assert.equal((await call('hardware?engineId=BAD id')).status, 400);
    assert.equal((await call('hardware?engineId=eightmax-5.36-wrong')).body.engineCode, 'engine-build-mismatch');
    // run checks (400) before anything starts
    const rec = record('bb-vs-co-2.5');
    for (const [body, code] of [[{}, 'invalid-request'], [{ record: rec, actionIndex: -1 }, 'invalid-request'], [{ record: { x: 1 }, actionIndex: 0 }, 'invalid-record'], [{ record: rec, actionIndex: 999 }, 'invalid-decision-point'],
      [{ record: rec, actionIndex: 12, threads: 2 }, 'invalid-request'], [{ record: rec, actionIndex: 12, memMiB: 4096 }, 'invalid-request'], [{ record: rec, actionIndex: 12, mode: 'x' }, 'invalid-request']]) {
      const r = await call('runs', 'POST', body); assert.equal(r.status, 400, JSON.stringify(body).slice(0, 80)); assert.equal(r.body.code, code);
    }
    // the heads-up river decision: DCFR needed, the engine lists no huSolver -> engine-feature-missing, nothing trained, no store entry
    const r = await call('runs', 'POST', { record: rec, actionIndex: 12, mode: 'linked-postflop', budgets: { preflop: 20000, flop: 20000, turn: 20000, river: 20000 }, threads: 1, memMiB: 2048, chunkDeals: 10000, store: 'scratch' });
    assert.equal(r.status, 202, JSON.stringify(r.body));
    let v; for (;;) { await new Promise((x) => setTimeout(x, 100)); v = (await call('runs/' + r.body.runId)).body; if (v.state !== 'running') break; }
    assert.equal(v.state, 'done'); assert.equal(v.result.source.kind, 'none'); assert.equal(v.result.resultClass, 'unsupported'); assert.equal(v.result.errors[0].code, 'engine-feature-missing');
    assert.deepEqual(v.trainings, []); assert.equal(v.progress.dealsCompleted, 0); assert.equal(v.strategySource.kind, 'none');
    assert.ok(v.limitations.refusals.some((x) => x.code === 'engine-feature-missing')); assert.equal(v.convergence.classification.resultClass, 'unsupported');
    assert.equal((await call('runs/' + r.body.runId + '/pause', 'POST', {})).status, 409, 'a finished run cannot be paused');
    assert.equal((await call('runs/' + r.body.runId + '/resume', 'POST', {})).body.code, 'job-not-paused');
    assert.equal((await call('runs/' + r.body.runId + '/cancel', 'POST', {})).body.code, 'job-finished');
    const rp = await call('runs/' + r.body.runId + '/report'); assert.equal(rp.status, 200); assert.equal(rp.body.report.format, REP.REPORT_FORMAT); assert.equal(rp.body.report.limitations.refusals[0].code, 'engine-feature-missing');
    // saved results and the store listing
    const sv = await call('store/results', 'POST', { runId: r.body.runId }); assert.equal(sv.status, 200, JSON.stringify(sv.body)); assert.deepEqual(sv.body.storeKeys, []);
    assert.ok(sv.body.file.startsWith(w.data), 'saved in the data dir, never in the application folder');
    const ld = await call('store/results/' + sv.body.id); assert.equal(ld.status, 200); assert.equal(ld.body.saved.result.errors[0].code, 'engine-feature-missing');
    assert.equal((await call('store/results/nope')).status, 404); assert.equal((await call('store/results', 'POST', { runId: 'nope' })).status, 404);
    const sl = await call('store'); assert.equal(sl.status, 200); assert.equal(sl.body.results.length, 1); assert.deepEqual(sl.body.persistent.entries, []);
    assert.ok(sl.body.persistent.dir.startsWith(w.data));
    // compare a run with a saved result; unknown references and paths
    assert.equal((await call('compare', 'POST', { a: { runId: r.body.runId }, b: { savedId: sv.body.id } })).body.compare.sameDecision, true);
    assert.equal((await call('compare', 'POST', { a: { runId: 'x' } })).status, 404);
    assert.equal((await call('nothing-here')).status, 404); assert.equal((await call('runs', 'PUT')).status, 405);
  } finally { await svc.stop(); w.done(); }
});

// ---------------------------------------------------------------------------------------------------- one engine run at a time
/** A fake 5.36 (fake-536.sh) whose training never ends within a test: a training call (first argument not a verb) sleeps. */
function slowFake(dir) {
  const f = path.join(dir, 'slow-536.sh'), t = fs.readFileSync(path.join(FAKES, 'fake-536.sh'), 'utf8');
  const s = t.replace(/\n  \*\) echo "usage/, '\n  [!-]*) exec sleep 120 ;;\n  *) echo "usage'); assert.notEqual(s, t); fs.writeFileSync(f, s, { mode: 0o755 }); return f;
}
test('M6.5 U one engine run at a time (fake engine whose training never ends): 409 for analyze, select, rollback, runs and hardware in both directions', { skip: NO_SH, timeout: 120000 }, async () => {
  const fdir = tmp('m65-ui-slow-'), slow = slowFake(fdir), mf = { build: '536fa4e000000001', apiVersion: '1.0.0', resultCompatibleWith: [B535], run: false };
  const w = await world([{ id: 'eightmax-5.36-slow', program: slow, version: '5.36', status: 'supported', manifest: mf }, { id: 'eightmax-5.36-slow2', program: slow, version: '5.36', status: 'supported', manifest: mf }]);
  const { svc, call } = await service(w), rec = record('bb-vs-co-2.5');
  const analyze = { record: rec, actionIndex: 0, request: { source: 'native', limits: { deals: 20000, threads: 1 } } };
  const run = { record: rec, actionIndex: 0, mode: 'preflop-rooted', budgets: { preflop: 20000, flop: 20000, turn: 20000, river: 20000 }, threads: 1, memMiB: 1024, chunkDeals: 10000, store: 'scratch' };
  const until = async (f, what) => { for (let i = 0; i < 200; i++) { const v = await f(); if (v) return v; await new Promise((x) => setTimeout(x, 100)); } assert.fail('timed out: ' + what); };
  const busy = (r, what) => { assert.equal(r.status, 409, what + ' ' + JSON.stringify(r.body)); assert.equal(r.body.code, 'busy', what); };
  try {
    assert.equal((await call('engines/select', 'POST', { engineId: 'eightmax-5.36-slow2' })).status, 200);   // previous = slow: rollback has a target
    // 6.5 run training -> the 6.4 path, engine changes, a second run and the hardware probe are refused
    const r = await call('runs', 'POST', run); assert.equal(r.status, 202, JSON.stringify(r.body));
    await until(async () => { const v = (await call('runs/' + r.body.runId)).body; assert.equal(v.state, 'running', JSON.stringify(v.error)); return v.progress.run && v.phase === 'train'; }, '6.5 training');
    busy(await call('analyze', 'POST', analyze), '6.5 -> analyze');
    busy(await call('engines/select', 'POST', { engineId: 'eightmax-5.36-slow' }), '6.5 -> select');
    busy(await call('engines/rollback', 'POST', {}), '6.5 -> rollback');
    busy(await call('runs', 'POST', run), '6.5 -> runs');
    busy(await call('hardware?refresh=1'), '6.5 -> hardware');
    assert.equal((await call('status')).body.runs65.busy, true);
    assert.equal((await call('runs/' + r.body.runId + '/cancel', 'POST', {})).status, 202);
    assert.equal((await until(async () => { const v = (await call('runs/' + r.body.runId)).body; return v.state !== 'running' && v; }, '6.5 cancel')).state, 'cancelled');
    // 6.4 analyze job training -> a 6.5 run, engine changes and the hardware probe are refused
    const a = await call('analyze', 'POST', analyze); assert.equal(a.status, 202, JSON.stringify(a.body));
    await until(async () => { const v = (await call('jobs/' + a.body.jobId)).body; assert.equal(v.state, 'running'); return v.progress.some((x) => x.stage === 'train'); }, '6.4 training');
    busy(await call('runs', 'POST', run), '6.4 -> runs');
    busy(await call('engines/select', 'POST', { engineId: 'eightmax-5.36-slow' }), '6.4 -> select');
    busy(await call('engines/rollback', 'POST', {}), '6.4 -> rollback');
    busy(await call('hardware?refresh=1'), '6.4 -> hardware');
    busy(await call('analyze', 'POST', analyze), '6.4 -> analyze');
    assert.equal((await call('jobs/' + a.body.jobId + '/cancel', 'POST', {})).status, 202);
    assert.equal((await until(async () => { const v = (await call('jobs/' + a.body.jobId)).body; return v.state !== 'running' && v; }, '6.4 cancel')).state, 'cancelled');
    // idle again: the same requests are accepted (the 409s above came from the running job)
    assert.equal((await call('engines/rollback', 'POST', {})).status, 200);
    assert.equal((await call('hardware?refresh=1')).status, 200);
  } finally { await svc.stop(); w.done(); rm(fdir); }
});

// ---------------------------------------------------------------------------------------------------- jobs object, gated engine manager
test('M6.5 U jobs (gated engine manager): a hardware probe blocks runs and probes; the probe cache per engine identity, its expiry and refresh; busy64; a pause with no training', { timeout: 60000 }, async () => {
  const gate = () => { let open; const p = new Promise((r) => { open = r; }); return { p, open }; };
  let identity = { programSha256: 'a'.repeat(64), manifestSha256: 'b'.repeat(64) }, hwGate = null, curGate = null, probes = 0, is64 = false;
  const engine = () => ({ engineId: 'eightmax-5.36-gated', engineVersion: '5.36', build: '536fa4e000000001', capabilities: { features: { gpu: { training: false } } },
    summary: () => Object.assign({ engineId: 'eightmax-5.36-gated', build: '536fa4e000000001' }, identity), has: () => false, compatible: () => ({ ok: true, missing: [] }),
    bridge: () => ({ cudaInfo: async () => ({ ok: false, code: 'no-cuda', message: 'none (test)' }) }) });
  const mgr = { config: {}, verify: async () => ({ ok: true, engine: engine() }),
    current: async () => { if (curGate) return curGate.p; return { ok: true, engine: engine() }; },
    hardware: async () => { probes++; if (hwGate) await hwGate.p; return { ok: true, hardware: { recommended: { threadsShared: 1, threadsDeal: 4, batchDeals: 8, memoryMiB: 8192 }, basis: 'test' } }; } };
  const base = tmp('m65-ui-jobs-');
  const mk = (ms) => J65.createJobs65({ root: ROOT, engineManager: mgr, workBase: path.join(base, 'work'), dataDir: path.join(base, 'data'), maxLimits: { threads: 1, memMiB: 2048 }, hardwareCacheMs: ms, busy64: () => is64 });
  const J = mk(60000), hw = (j, q) => j.handle('hardware', 'GET', null, new URLSearchParams(q || ''));
  const rec = record('bb-vs-co-2.5'), runBody = { record: rec, actionIndex: 12, mode: 'linked-postflop', threads: 1, memMiB: 1024, store: 'scratch' };
  try {
    // a probe in flight: a run and a second probe are refused (busy), the 6.4 side sees busy() too
    hwGate = gate(); const p1 = hw(J); await new Promise((x) => setImmediate(x));
    assert.equal(J.busy(), true, 'a probe counts as an engine run');
    const rr = await J.handle('runs', 'POST', runBody); assert.equal(rr.status, 409); assert.equal(rr.body.code, 'busy'); assert.match(rr.body.message, /hardware probe/);
    assert.equal((await hw(J, 'refresh=1')).status, 409, 'a second probe');
    hwGate.open(); hwGate = null;
    const h1 = await p1; assert.equal(h1.status, 200); assert.equal(h1.body.cached, false); assert.equal(probes, 1); assert.equal(J.busy(), false);
    assert.equal(h1.body.recommendation.threadsDeal, 1); assert.equal(h1.body.recommendation.memMiB, 2048); assert.equal(h1.body.recommendation.cappedByService, true);
    assert.match(h1.body.gpu.text, /^not used: .*no CUDA device detected \(none \(test\)\)/); assert.ok(h1.body.probedAt);
    // kept per engine identity: the same engine -> kept; refresh=1 -> probed again; another program SHA-256 -> probed again
    const h2 = await hw(J); assert.equal(h2.body.cached, true); assert.equal(probes, 1); assert.equal(h2.body.probedAt, h1.body.probedAt); assert.ok(h2.body.cachedAgeMs >= 0);
    assert.equal((await hw(J, 'refresh=1')).body.cached, false); assert.equal(probes, 2);
    identity = Object.assign({}, identity, { programSha256: 'c'.repeat(64) });
    assert.equal((await hw(J)).body.cached, false, 'a replaced program is another engine identity'); assert.equal(probes, 3);
    assert.equal((await hw(J)).body.cached, true); assert.equal(probes, 3);
    assert.equal((await hw(J, 'refresh=2')).status, 400);
    // expiry: hardwareCacheMs 0 keeps nothing; 50 ms expires
    const J0 = mk(0); await hw(J0); await hw(J0); assert.equal(probes, 5, 'hardwareCacheMs 0: probed every time');
    const J50 = mk(50); await hw(J50); assert.equal((await hw(J50)).body.cached, true); await new Promise((x) => setTimeout(x, 80));
    assert.equal((await hw(J50)).body.cached, false, 'expired'); assert.equal(probes, 7);
    // a 6.4 job (busy64): runs and probes refused
    is64 = true;
    assert.equal((await J.handle('runs', 'POST', runBody)).body.code, 'busy'); assert.equal((await hw(J, 'refresh=1')).status, 409);
    is64 = false;
    // a pause while no training runs (the job waits for its engine): accepted with the note, then reported as not applied when the job ends
    curGate = gate();
    const st = await J.handle('runs', 'POST', runBody); assert.equal(st.status, 202, JSON.stringify(st.body));
    await new Promise((x) => setImmediate(x));
    const pz = await J.handle('runs/' + st.body.runId + '/pause', 'POST', {}); assert.equal(pz.status, 202); assert.equal(pz.body.trainingRunning, false); assert.match(pz.body.note, /^no training is running now/);
    assert.equal((await J.handle('runs/' + st.body.runId, 'GET')).body.progress.pauseRequested, true);
    assert.equal((await hw(J)).status, 409, 'a probe while the job runs (even a kept one)');
    curGate.open({ ok: false, code: 'engine-unknown', message: 'gone (test)' }); curGate = null;
    assert.equal(await J.waitIdle(10000), true);
    const fv = (await J.handle('runs/' + st.body.runId, 'GET')).body;
    assert.equal(fv.state, 'failed'); assert.equal(fv.error.code, 'engine-unknown'); assert.equal(fv.progress.pauseRequested, false, 'no pause left pending');
    assert.match(fv.progress.pauseOutcome, /^not applied: the job failed/); assert.ok(fv.events.some((e) => e.stage === 'pause' && /not applied/.test(e.message)));
  } finally { J.close(); rm(base); }
});

// ---------------------------------------------------------------------------------------------------- browser checks
async function launch() {
  const browser = await chromium.launch(), context = await browser.newContext({ acceptDownloads: true, viewport: VIEW, deviceScaleFactor: DSF }), page = await context.newPage();
  const errors = [], requests = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); page.on('dialog', (d) => d.accept());
  page.on('request', (r) => requests.push(r.url()));
  return { browser, context, page, errors, requests };
}
/** No horizontal scroll; every visible control of the panel at least 24 x 24 CSS px; no clipped text in section 7. -> problems[] */
async function layoutProblems(page) {
  return page.evaluate(() => {
    const out = [], se = document.scrollingElement;
    if (se.scrollWidth > se.clientWidth + 1) out.push('horizontal scroll: ' + se.scrollWidth + ' > ' + se.clientWidth);
    for (const n of document.querySelectorAll('#sa-panel button, #sa-panel select, #sa-panel input:not([type=file]), #sa-panel summary')) {
      const b = n.getBoundingClientRect(); if (!b.width && !b.height) continue;   // not shown
      if (b.height < 24 || b.width < 24) out.push('control below 24 px: ' + (n.id || n.tagName) + ' ' + b.width.toFixed(1) + 'x' + b.height.toFixed(1));
    }
    for (const n of document.querySelectorAll('#sa65 p, #sa65 li, #sa65 td, #sa65 th, #sa65 label, #sa65 button, #sa65 h4, #sa65 option')) {
      const b = n.getBoundingClientRect(); if (!b.width && !b.height) continue;
      if (n.scrollWidth > n.clientWidth + 1 && getComputedStyle(n).overflowX !== 'visible') out.push('clipped text: ' + (n.id || n.tagName) + ' ' + n.textContent.slice(0, 40));
      if (b.right > document.documentElement.clientWidth + 1) out.push('outside the page: ' + (n.id || n.tagName) + ' ' + n.textContent.slice(0, 40));
    }
    for (const n of document.querySelectorAll('#sa65 button')) { if (n.scrollWidth > n.clientWidth + 1) out.push('button text clipped: ' + n.id); }
    if (/\[object Object\]|undefined|NaN/.test(document.getElementById('sa65').textContent)) out.push('a value shown as [object Object], undefined or NaN');
    return out;
  });
}
const shots = [];
async function shot(page, name, selectors) {
  assert.deepEqual(await layoutProblems(page), [], name + ': layout');
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  const f = path.join(SHOTS, name + '.png'), sels = [].concat(selectors);
  // the page y range of the named parts (document coordinates); at most one screen (3072 x 1728 CSS px) per picture: PNG < 2 MB
  const box = await page.evaluate((list) => { let top = Infinity, bottom = -Infinity; for (const s of list) { const n = document.querySelector(s); const b = n.getBoundingClientRect(); top = Math.min(top, b.top + window.scrollY); bottom = Math.max(bottom, b.bottom + window.scrollY); } return { top, bottom }; }, sels);
  const clip = { x: 0, y: Math.max(0, box.top - 8), width: VIEW.width, height: Math.min(box.bottom - box.top + 16, VIEW.height) };
  await page.screenshot({ path: f, clip, fullPage: true });
  const bytes = fs.statSync(f).size; assert.ok(bytes < 2 * 1024 * 1024, name + '.png is ' + bytes + ' bytes (< 2 MB)');
  const png = fs.readFileSync(f); shots.push({ file: path.relative(ROOT, f).replace(/\\/g, '/'), bytes, width: png.readUInt32BE(16), height: png.readUInt32BE(20), sha256: sha(png) });
}
async function waitText(page, sel, re, ms) { await page.waitForFunction(([s, src]) => { const n = document.querySelector(s); return n && new RegExp(src).test(n.textContent); }, [sel, re.source], { timeout: ms || 60000 }); }
/** Clicks a start button and waits for the NEW run to reach the state (running / paused count only once reached). */
async function runAndWait(page, button, re, ms) {
  const prev = await page.evaluate(() => { const v = window.solverAnalysisPanel65.state.view; return v ? v.id : null; });
  await page.click(button);
  await page.waitForFunction(([p, src]) => { const v = window.solverAnalysisPanel65.state.view; return v && v.id !== p && v.state && new RegExp(src).test(v.state) && (v.state === 'running' || v.state === 'paused' || !!v.finishedAt || !!v.result); }, [prev, re.source], { timeout: ms || 300000 });
  return viewOf(page);
}
// 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md) Q-1b: the default wait was 120,000 ms.
// A preflop-rooted run now includes the two-stage EV: measured with 5.36 at 1 thread, its second EV run (714,856 samples) took 116 s,
// and the wait for the resumed run 117.5 s; the first run of this test after package Q timed out at the 120 s wait while that EV
// was still running. 300,000 ms is the default of runAndWait (the other preflop-rooted runs took 120.5 to 138.8 s).
async function waitRunState(page, re, ms) { await page.waitForFunction((src) => { const v = window.solverAnalysisPanel65 && window.solverAnalysisPanel65.state.view; return v && new RegExp(src).test(v.state) && (v.state === 'running' || v.state === 'paused' || !!v.finishedAt); }, re.source, { timeout: ms || 300000 }); }
async function loadHands(page, recs, dir, name) {
  const f = path.join(dir, name + '.jsonl'); fs.writeFileSync(f, RH.toJsonl(recs));
  await page.evaluate(() => { document.getElementById('sa-status').textContent = ''; });
  await page.setInputFiles('#sa-hands-file', f);
  await page.waitForFunction(() => /Imported \d+ recorded hand/.test(document.getElementById('sa-status').textContent), null, { timeout: 30000 });
}
async function choose(page, rec, k) {
  const key = RH.recordKey(rec);
  const v = await page.$$eval('#sa-hand option', (o, kk) => o.find((x) => x.textContent.includes(kk)).value, key);
  await page.selectOption('#sa-hand', v); await page.selectOption('#sa-dp', String(k));
  await waitText(page, '#sa65-decision', new RegExp(key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ', action ' + k));
}
async function setRun(page, o) {
  if (o.mode) await page.selectOption('#sa65-mode', o.mode);
  if (o.engine !== undefined) await page.selectOption('#sa65-run-engine', o.engine);
  for (const s of ['preflop', 'flop', 'turn', 'river']) if (o.budgets && o.budgets[s] !== undefined) await page.fill('#sa65-b-' + s, String(o.budgets[s]));
  for (const [id, v] of [['#sa65-threads', o.threads], ['#sa65-mem', o.memMiB], ['#sa65-timeout', o.timeoutS], ['#sa65-ev', o.evSamples], ['#sa65-chunk', o.chunkDeals]]) if (v !== undefined) await page.fill(id, String(v));
  if (o.store) await page.selectOption('#sa65-store', o.store);
  if (o.huFallback) await page.selectOption('#sa65-hufb', o.huFallback);
}
const viewOf = (page) => page.evaluate(() => window.solverAnalysisPanel65.state.view);

test('M6.5 U real engines in the browser (3840 x 2160 at 125 %): engines, hardware, pause / resume, result, linked stages, heads-up (by capabilities), store, select / roll back, compare, cancel, export', { skip: NO_REAL, timeout: 1800000 /* Q-1b: was 900000 (the four preflop-rooted runs add about 2 min each with the two-stage EV; measured total 1,115 s) */ }, async () => {
  const w = await world([{ id: 'eightmax-5.35-linux', program: MW35, version: '5.35', status: 'legacy', manifest: { resultCompatibleWith: [] } }, { id: 'eightmax-5.36-linux', program: MW36, version: '5.36', status: 'supported' }]);
  const { svc, st, call } = await service(w), dir = tmp('m65-ui-files-');
  const s = await launch(), page = s.page;
  await page.route(/^https?:\/\//, (route) => (new URL(route.request().url()).host === '127.0.0.1:' + st.port ? route.continue() : route.abort()));
  const v36 = await w.manager.verify('eightmax-5.36-linux'); assert.equal(v36.ok, true, JSON.stringify(v36));
  const caps = v36.engine.capabilities; assert.equal(caps.version, '5.36');   // the 5.36 build used is recorded with the evidence
  const measures = { engine536: { sha256: shaFile(MW36), build: caps.build, version: caps.version }, engine535: { sha256: shaFile(MW35), build: B535 }, runs: [] };
  try {
    await page.goto(st.url); await page.click('#sa-nav');
    await page.waitForFunction(() => { const c = document.getElementById('sa-connection'); return c && c.dataset.state === 'service-connected'; }, null, { timeout: 30000 });
    await page.waitForFunction(() => document.getElementById('sa65-note').dataset.state === 'engines' && document.querySelector('#sa65-engine-table'), null, { timeout: 30000 });
    // ---- 7.1 engines, 7.2 hardware
    assert.match(await page.textContent('#sa65-active'), /^Active engine: eightmax-5\.36-linux \(EightMax 5\.36, build [0-9a-f]{16}, supported, trusted\) - default/);
    const et = await page.textContent('#sa65-engine-table');
    assert.match(et, /eightmax-5\.35-linux5\.352e68f567199245a4legacycompatible \(identity verified, built-in legacy profile\)/); assert.match(et, /heads-up DCFR: no \(engine-feature-missing: huSolver\)/);
    assert.match(et, /--node per seat \(fallback\)/); assert.match(et, /--ranges \(one state load\)ACTIVE/);
    await page.click('#sa65-hw-probe'); await waitText(page, '#sa65-hardware', /Engine --hardware\d+ logical processors/);
    const hw = await page.textContent('#sa65-hardware');
    assert.match(hw, /Recommendation \(advice\)threads 1 \(shared streams\) \/ 1 \(deal streams\), batch deals 8, memory [\d,]+ MiB/); assert.match(hw, /GPUnot used: the calculation is CPU-only/);
    assert.match(hw, /CPU and memory \(service computer\)\d+ logical processors/); assert.match(hw, /Service maximumthreads 1, memory 2,048 MiB/);
    await page.click('#sa65-hw-apply'); assert.equal(await page.inputValue('#sa65-threads'), '1'); assert.equal(await page.inputValue('#sa65-mem'), '2048');
    await shot(page, '01-engines-hardware', ['#sa65-s-engines', '#sa65-s-hardware']);
    // ---- 7.3 / 7.4 a preflop-rooted run paused after its first chunk and resumed (the training runner)
    const rec25 = RH.parseJsonl(fs.readFileSync(H25, 'utf8')).records[0];
    await loadHands(page, [rec25, record('first-in-CO'), record('bb-vs-co-2.5')], dir, 'hands');
    await choose(page, rec25, 7);
    await setRun(page, { mode: 'preflop-rooted', budgets: { preflop: 20000, flop: 20000, turn: 20000, river: 20000 }, threads: 1, memMiB: 1024, timeoutS: 600, evSamples: 2000, chunkDeals: 5000, store: 'persistent' });
    await page.click('#sa65-run');
    await page.waitForFunction(() => { const v = window.solverAnalysisPanel65.state.view; return v && v.progress && v.progress.run && v.progress.run.chunkIndex >= 1; }, null, { timeout: 60000 });
    await page.click('#sa65-pause');
    await waitRunState(page, /^paused$/);
    let v = await viewOf(page);
    assert.equal(v.state, 'paused'); assert.ok(v.progress.dealsCompleted >= 5000 && v.progress.dealsCompleted < 20000, 'paused between chunks: ' + v.progress.dealsCompleted);
    assert.equal(v.progress.threadsRequested, 1); assert.equal(v.progress.threadsUsed, 1); assert.ok(v.progress.peakRssMiB > 0 && v.progress.peakRssMiB <= 1024);
    assert.equal(v.pausedRuns.length, 1);
    const pt = await page.textContent('#sa65-progress');
    assert.match(pt, /Statepaused/); assert.match(pt, /Training run[\d,]+ \/ 20,000 deals, chunk \d of 4/); assert.match(pt, /Threads requested \/ used1 \/ 1/); assert.match(pt, /GPUnot used/);
    assert.equal(await page.isDisabled('#sa65-resume'), false); assert.equal(await page.isDisabled('#sa65-run'), true);
    await shot(page, '02-run-paused-progress', ['#sa65-s-run', '#sa65-s-progress']);
    await page.click('#sa65-resume'); await waitRunState(page, /^done$/);
    v = await viewOf(page);
    assert.equal(v.progress.dealsCompleted, 20000); assert.equal(v.progress.sessions, 2); assert.equal(v.trainings.length, 1); assert.equal(v.trainings[0].how, 'continued');
    // the paused and resumed state is the same state as one unbroken 20,000-deal training (the 6.4 measured state)
    assert.equal(v.trainings[0].stateSha256, '7aae9b2937628123dc08142c2915fee6215bdf4b4a59d9ab83fc67421535f48a');
    // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md) G-1: was result source and strategy
    // source 'native-calculation'. The quality gate is 'enforce' (package C, the default; neither the service nor the UI exposes it): this
    // preflop-rooted 20,000-deal result fails ev-ci95 and continuation-fallback, so it is insufficiently-trained (R4), its source is none, no
    // action is recommended and the trained figures are kept only as source.detail.withheld. No preflop-rooted budget passed these checks in
    // the 62-decision study (docs/DECISIONS62-0.37.0-M6.5.md), so a passing result is tested on the linked flop decision below.
    const gated = (res, what, fails) => {
      assert.equal(res.resultClass, 'insufficiently-trained', what); assert.equal(res.coverage.status, 'insufficiently-trained', what); assert.equal(res.source.kind, 'none', what);
      assert.deepEqual(res.actions, [], what + ': no action is recommended'); assert.ok(res.source.detail.withheld.actions.length >= 2, what + ': the trained figures are withheld');
      assert.equal(res.coverage.quality.gate, 'enforce', what); assert.equal(res.errors[0].code, 'insufficiently-trained', what);
      const failed = res.coverage.quality.checks.filter((c) => c.status === 'FAIL').map((c) => c.id);
      if (fails) assert.deepEqual(failed.slice().sort(), fails.slice().sort(), what); else assert.ok(failed.length >= 1, what + ': a quality check failed');
      assert.match(res.errors[0].message, /^The quality checks failed: quality check failed \(analysis\/quality\.cjs\): .*\. No recommendation is shown/, what);
      for (const id of failed) assert.ok(res.errors[0].message.includes(id + ' (measured '), what + ': ' + id + ' named with its measured value');
    };
    // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md) Q-1: was ['ev-ci95', 'continuation-fallback'] always. The
    // service runs the linked analyzer, whose EV is two-stage in 6.6 (design 3.2 item 1): stage 1 (2,000 samples) fails ev-ci95, so an
    // independent second run is made when the needed samples fit the cap, and it ALONE is judged. ev-ci95 is then FAIL or PASS by that run
    // (measured with the 5.37 WIP build at 2 threads: PASS, 0.0422 vs 0.046 bb, 1,329,320 samples); continuation-fallback still fails.
    // Review m5: the expected set is derived from the judged run, so the judged run is checked against the gate itself: ev-ci95 is PASS
    // exactly when the judged run's half width is within its threshold, the check's measured value and threshold are the judged run's,
    // and a FAIL names that measured value (rounded to 6 decimals as analysis/linked-analyzer.cjs failedChecks) in the gate message.
    const evFailsOf = (res) => { const q = res.coverage.quality, j = (q.evRuns || []).find((x) => x.judged);
      assert.ok(q.evTwoStage && ['secondRun', 'capped', 'secondFailed'].includes(q.evTwoStage.decision), 'stage 1 fails ev-ci95 at 2,000 samples, so the two-stage EV acts: ' + (q.evTwoStage && q.evTwoStage.decision));
      assert.ok(j, 'one EV run is judged'); assert.equal(j.role, q.evTwoStage.judged);
      const ev = q.checks.find((c) => c.id === 'ev-ci95'), r6 = (x) => Math.round(x * 1e6) / 1e6;
      assert.equal(ev.measured, j.halfWidthBB, 'ev-ci95 measures the judged run'); assert.equal(ev.threshold, j.thresholdBB);
      assert.equal(ev.status === 'PASS', j.halfWidthBB <= j.thresholdBB, 'PASS exactly when the judged half width is within the threshold');
      assert.equal(ev.status, j.evCi95);
      if (ev.status === 'FAIL') assert.ok(res.errors[0].message.includes('ev-ci95 (measured ' + r6(j.halfWidthBB) + ', threshold ' + r6(j.thresholdBB) + ' bb)'), 'the gate message names the judged measurement');
      return ev.status !== 'PASS'; };
    const preFails = (res) => (evFailsOf(res) ? ['ev-ci95', 'continuation-fallback'] : ['continuation-fallback']);
    gated(v.result, 'preflop-rooted 20,000 deals, paused and resumed', preFails(v.result));
    if (evFailsOf(v.result)) assert.match(v.result.errors[0].message, /ev-ci95 \(measured [\d.]+, threshold [\d.]+ bb\); continuation-fallback \(measured [\d.]+, threshold 0\.25 share of EV mass\)/);
    else assert.match(v.result.errors[0].message, /continuation-fallback \(measured [\d.]+, threshold 0\.25 share of EV mass\)/);
    const preEvFails = evFailsOf(v.result);
    assert.equal(v.strategySource.kind, 'none'); assert.equal(v.strategySource.text, 'no strategy (insufficiently trained)');
    measures.runs.push({ what: 'preflop-rooted 20,000 deals, chunks of 5,000, paused and resumed', engine: v.engine.engineId, ms: v.progress.elapsedMs, peakRssMiB: v.progress.peakRssMiB, threadsUsed: v.progress.threadsUsed, stateSha256: v.trainings[0].stateSha256, resultClass: v.result.resultClass });
    const runPre = v.id;
    // ---- 7.5 the result: an insufficiently trained result is shown with its reasons, its figures only labelled WITHHELD, never as a recommendation
    // (the verdict is 'structure-verified': withheld numbers are shown and are not verified in a browser - verifyResult65, product fix of this change)
    await waitText(page, '#sa65-verdict', /verified in this browser: structure-verified/);
    // G-2: was /^Strategy source: native calculation \(1 training in this job\)/ (now checked on the linked flop result, which passes the gate)
    assert.equal(await page.textContent('#sa65-source'), 'Strategy source: no strategy (insufficiently trained) - Insufficiently trained: insufficiently-trained');
    assert.equal(await page.getAttribute('#sa65-source', 'data-kind'), 'none');
    const sum = await page.textContent('#sa65-summary'); assert.match(sum, /Result class \(analyzer\)insufficiently-trained/); assert.match(sum, /Coverage statusinsufficiently-trained/);
    const at = await page.textContent('#sa65-actions'); assert.match(at, /95 % interval \(bb\)/); assert.match(at, /\[-?\d+\.\d{3}, -?\d+\.\d{3}\]/);
    assert.equal(await page.$eval('#sa65-actions', (t) => (t.previousElementSibling ? t.previousElementSibling.textContent : null)), 'WITHHELD: the quality checks failed; these figures are shown for inspection only and are no recommendation.');
    assert.match(await page.textContent('#sa65-fallback'), /^Fallback influence on the EVs: \w+/);
    const cvt = await page.textContent('#sa65-convergence'); for (const c of ['row-trained', 'visits', 'ev-ci95', 'continuation-fallback', 'seed-stability', 'budget-stability']) assert.ok(cvt.includes(c), c);
    // G-3: was /^Result class: (approximate|insufficiently-trained) \(R\d/ - now exactly the gate's class with the failing checks named
    // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md) Q-1: the ev-ci95 part only when the judged EV run failed it
    assert.match(cvt, /NOT RUN/); assert.match(await page.textContent('#sa65-class'), preEvFails ? /^Result class: insufficiently-trained \(R4 .* - check ev-ci95 FAIL; check continuation-fallback FAIL$/ : /^Result class: insufficiently-trained \(R4 .* - check continuation-fallback FAIL$/);
    assert.match(await page.textContent('#sa65-refusals'), preEvFails ? /^insufficiently-trained: The quality checks failed: .*ev-ci95 \(measured .*continuation-fallback \(measured .*\. No recommendation is shown/ : /^insufficiently-trained: The quality checks failed: .*continuation-fallback \(measured .*\. No recommendation is shown/);
    assert.ok((await page.$$('#sa65-assumptions li')).length >= 3); assert.match(await page.textContent('#sa65-notrun'), /seed-stability: NOT RUN/); assert.match(await page.textContent('#sa65-notrun'), /GPU: not used/);
    // (fix pass R-1: the detail no longer says the Node tool verifies the withheld figures; it says neither re-checks them)
    assert.match(await page.textContent('#sa65-notrun'), /verification: withheld figures .* - not re-checked in a browser, and not by node tools\/solver-analysis-0370m64\.cjs verify-result either \(it also reports such a result as STRUCTURE VERIFIED/);
    assert.match(await page.textContent('#sa65-stages'), /0 \(final\)preflopMCCFR \(preflop root\)20,00020,000/);
    await shot(page, '03-result-preflop', '#sa65-s-result');
    // ---- 7.6 store: save, load
    await page.click('#sa65-save'); await waitText(page, '#sa65-status', /Saved as res-/);
    await waitText(page, '#sa65-store-entries', /20,000ef359583d4288fdc|20,000[0-9a-f]{16}shared/);
    const savedId = (await page.textContent('#sa65-status')).match(/res-[0-9a-f-]+/)[0];
    await page.click('#sa65-load-' + savedId); await waitText(page, '#sa65-status', /present and intact/);
    assert.match(await page.textContent('#sa65-verdict'), /^Shown: saved result res-.*structure-verified$/);
    // G-4: was /^Strategy source: store hit: a saved result whose 1 strategy-store state\(s\) are present and intact/ - a saved insufficiently trained
    // result stays a result with no strategy (the store hit of a saved result is checked on the linked flop result below)
    assert.match(await page.textContent('#sa65-source'), /^Strategy source: no strategy \(insufficiently trained\)/);
    assert.match(await page.textContent('#sa65-saved'), new RegExp(savedId + '.*insufficiently-trained'));
    await shot(page, '04-store-saved-results', '#sa65-s-store');
    // the same decision again on 5.36 with the persistent store: a store hit, nothing trained
    v = await runAndWait(page, '#sa65-run', /^done$/);
    assert.deepEqual(v.trainings.map((x) => x.how), ['store-hit']); assert.equal(v.progress.dealsCompleted, 0);
    assert.equal(v.result.reproducibility.stateSha256, '7aae9b2937628123dc08142c2915fee6215bdf4b4a59d9ab83fc67421535f48a');
    // G-5: was strategySource.kind 'store-hit' and the source text 'store hit (trained states reused ...)': the reused state is the same state and
    // is gated in the same way (the store-hit source text is checked on the linked flop result below)
    gated(v.result, 'store hit of the 20,000-deal state', preFails(v.result)); assert.equal(v.strategySource.kind, 'none');   // 0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md) Q-1
    await waitText(page, '#sa65-verdict', new RegExp('^Shown: run ' + v.id + ' '));
    assert.match(await page.textContent('#sa65-source'), /^Strategy source: no strategy \(insufficiently trained\)/);
    await shot(page, '15-store-hit-insufficiently-trained', '#sa65-s-result');
    // ---- the same decision on the 5.35 engine (for this run) and at twice the budgets (5.36)
    await page.selectOption('#sa65-run-engine', 'eightmax-5.35-linux'); await setRun(page, { mode: 'preflop-rooted' });
    v = await runAndWait(page, '#sa65-run', /^done$/); assert.equal(v.engine.engineId, 'eightmax-5.35-linux'); const run35 = v.id;
    assert.equal(v.trainings[0].how, 'trained', '5.35 cannot reuse a 5.36 state (resultCompatibleWith)');
    gated(v.result, 'preflop-rooted 20,000 deals on 5.35');   // G-1 (the same gate on the legacy engine)
    measures.runs.push({ what: 'preflop-rooted 20,000 deals on 5.35', engine: v.engine.engineId, ms: v.progress.elapsedMs, peakRssMiB: v.progress.peakRssMiB, threadsUsed: v.progress.threadsUsed, stateSha256: v.trainings[0].stateSha256, resultClass: v.result.resultClass });
    await page.selectOption('#sa65-cmp-a', 'run:' + runPre); await page.selectOption('#sa65-cmp-b', 'run:' + run35);
    await page.click('#sa65-compare'); await waitText(page, '#sa65-status', /Compared: same decision/);
    assert.match(await page.textContent('#sa65-compare-sides'), /eightmax-5\.36-linux 5\.36 build [0-9a-f]{16}eightmax-5\.35-linux 5\.35 build 2e68f567199245a4/);
    assert.match(await page.textContent('#sa65-compare-summary'), /^States identical: yes \(bit for bit\); specs identical: yes; largest frequency difference 0\.00 %/);
    assert.match(await page.textContent('#sa65-differences'), /engine: A eightmax-5\.36-linux/);
    await shot(page, '05-compare-engines', '#sa65-s-compare');
    // budgets B and 2B on 5.36: the 2B run continues the stored 20,000-deal state (resumed through the store)
    await page.selectOption('#sa65-cmp-a', 'run:' + runPre);
    v = await runAndWait(page, '#sa65-run-2b', /^done$/); const run2b = v.id; assert.equal(v.request.budgets.preflop, 40000); assert.equal(v.engine.engineId, 'eightmax-5.36-linux');
    assert.equal(v.trainings[0].how, 'resumed'); assert.equal(v.progress.dealsCompleted, 20000, '20,000 new deals'); assert.equal(v.trainings[0].resumedFromStoredDeals, 20000, 'continued from the stored 20,000-deal state');
    gated(v.result, 'preflop-rooted 40,000 deals on 5.36');   // G-1
    measures.runs.push({ what: 'preflop-rooted 40,000 deals on 5.36 (resumed from the stored 20,000)', engine: v.engine.engineId, ms: v.progress.elapsedMs, peakRssMiB: v.progress.peakRssMiB, threadsUsed: v.progress.threadsUsed, stateSha256: v.trainings[0].stateSha256, resultClass: v.result.resultClass });
    await page.selectOption('#sa65-cmp-a', 'run:' + runPre); await page.selectOption('#sa65-cmp-b', 'run:' + run2b);
    await page.click('#sa65-compare'); await waitText(page, '#sa65-status', /Compared: same decision/);
    // G-6: was /^Budget stability \(analysis\/quality\.cjs\): (PASS|FAIL)/. Both results are insufficiently trained and recommend no action; the service
    // runs the check only on recommended frequencies, never on withheld ones, and says so (NOT RUN with the reason). PASS / FAIL is asserted on
    // the linked flop results (B and 2B) below.
    assert.equal(await page.textContent('#sa65-budget-stability'), 'Budget stability (analysis/quality.cjs): NOT RUN - needs the same decision and engine at budgets B and 2B (every stage), both with action frequencies');
    assert.match(await page.textContent('#sa65-differences'), /budgets \(deals per stage\): A \["preflop 20000"\], B \["preflop 40000"\]/);
    await shot(page, '06-compare-budgets', '#sa65-s-compare');
    // ---- export: JSON and the offline HTML page (opened with every request blocked)
    const [dj] = await Promise.all([page.waitForEvent('download'), page.click('#sa65-export-json')]);
    const rep = JSON.parse(fs.readFileSync(await dj.path(), 'utf8'));
    assert.equal(rep.format, REP.REPORT_FORMAT); assert.equal(rep.gtoClaim, false); assert.equal(rep.accuracyVerified, false);
    for (const k of ['decision', 'engine', 'engines', 'hardware', 'gpu', 'job', 'strategySource', 'stages', 'convergence', 'verification', 'limitations', 'compare', 'result']) assert.ok(rep[k] !== undefined && rep[k] !== null, 'report.' + k);
    assert.equal(rep.compare.budgetStability.id, 'budget-stability');
    // the exported result of an insufficiently trained run: no strategy, no recommended action, the refusal with its reason
    assert.equal(rep.strategySource.kind, 'none'); assert.equal(rep.result.resultClass, 'insufficiently-trained'); assert.deepEqual(rep.result.actions, []);
    assert.ok(rep.limitations.refusals.some((x) => x.code === 'insufficiently-trained' && /No recommendation is shown/.test(x.message))); assert.equal(rep.verification.verdict, 'structure-verified');
    const [dh] = await Promise.all([page.waitForEvent('download'), page.click('#sa65-export-html')]);
    const hf = path.join(dir, 'report.html'); fs.copyFileSync(await dh.path(), hf);
    const html = fs.readFileSync(hf, 'utf8'); assert.ok(!/<script|<link|<img|src=|href=|url\(|@import|https?:\/\//i.test(html), 'offline report'); assert.ok(!/\[object Object\]/.test(html));
    assert.ok(html.includes('No action frequencies: insufficiently-trained (no recommendation is shown).'), 'the HTML report shows no recommendation');
    const p2 = await s.context.newPage(), req2 = []; p2.on('request', (r) => req2.push(r.url()));
    await p2.route(/^https?:\/\//, (route) => route.abort()); await p2.goto(url.pathToFileURL(hf).href);
    assert.deepEqual(req2.filter((u) => !u.startsWith('file:')), [], 'the HTML report loads nothing');
    if (SHOTS) { const f = path.join(SHOTS, '07-report-html.png'); await p2.screenshot({ path: f, clip: { x: 0, y: 0, width: VIEW.width, height: VIEW.height } }); assert.ok(fs.statSync(f).size < 2 * 1024 * 1024); shots.push({ file: path.relative(ROOT, f), bytes: fs.statSync(f).size }); }
    await p2.close();
    // ---- linked flop analysis (first-in-CO action 8): the preflop stage and the flop stage, each with its route and figures. This result PASSES
    // the quality gate (measured with 5.36 build 7f8469d8a33cab7f: approximate at 20,000 deals per stage in about 3 s, and at 100,000), so the
    // display of a recommended strategy, its strategy sources (native, saved store hit, store hit) and budget stability are checked here.
    // G-7: the EV samples were the 2,000 of the preflop runs above (left in the form); with 2,000 samples ev-ci95 fails here (measured 1.001 bb
    // against 0.166 bb), so this step uses the route default 200,000 (analysis/service-0370m65.cjs DEFAULTS.evSamples) that the gate is designed for.
    await choose(page, record('first-in-CO'), 8);
    await setRun(page, { mode: 'linked-postflop', engine: '', budgets: { preflop: 20000, flop: 20000, turn: 20000, river: 20000 }, evSamples: 200000, chunkDeals: 10000, store: 'scratch' });
    v = await runAndWait(page, '#sa65-run', /^done$/, 300000); const runFlop = v.id;
    assert.equal(v.result.route, 'mw-mccfr-postflop', JSON.stringify(v.result.errors)); assert.deepEqual(v.result.linked.stages.map((x) => [x.street, x.route]), [['preflop', 'preflop-mccfr'], ['flop', 'mw-mccfr-postflop']]);
    assert.equal(v.trainings.length, 2); assert.equal(v.progress.dealsCompleted, 40000);
    const passes = (res, what) => {
      assert.equal(res.resultClass, 'approximate', what + ': ' + JSON.stringify(res.errors)); assert.equal(res.source.kind, 'native-calculation', what); assert.ok(res.actions.length >= 2, what + ': recommended actions');
      assert.equal(res.coverage.quality.gate, 'enforce', what); assert.deepEqual(res.coverage.quality.checks.filter((c) => c.status === 'FAIL').map((c) => c.id), [], what + ': no quality check failed');
      assert.deepEqual(res.errors, [], what); assert.ok(!(res.source.detail && res.source.detail.withheld), what + ': nothing withheld');
    };
    passes(v.result, 'linked flop 20,000 deals per stage'); assert.equal(v.strategySource.kind, 'native-calculation'); assert.equal(v.convergence.classification.resultClass, 'approximate');
    measures.runs.push({ what: 'linked flop (first-in-CO action 8), 20,000 deals per stage, 5.36', engine: v.engine.engineId, ms: v.progress.elapsedMs, peakRssMiB: v.progress.peakRssMiB, threadsUsed: v.progress.threadsUsed, resultClass: v.result.resultClass });
    await waitText(page, '#sa65-verdict', new RegExp('^Shown: run ' + v.id + ' .*verified in this browser: structure-verified$'));
    assert.match(await page.textContent('#sa65-source'), /^Strategy source: native calculation \(2 trainings in this job\)/); assert.equal(await page.getAttribute('#sa65-source', 'data-kind'), 'native-calculation');
    const atf = await page.textContent('#sa65-actions'); assert.match(atf, /95 % interval \(bb\)/); assert.match(atf, /\[-?\d+\.\d{3}, -?\d+\.\d{3}\]/);
    assert.ok(!/^WITHHELD/.test(await page.$eval('#sa65-actions', (t) => (t.previousElementSibling ? t.previousElementSibling.textContent : ''))), 'a recommendation is not labelled WITHHELD');
    assert.match(await page.textContent('#sa65-class'), /^Result class: approximate \(R5 /); assert.ok(!/insufficiently-trained/.test(await page.textContent('#sa65-refusals')));
    const stt = await page.textContent('#sa65-stages');
    assert.match(stt, /0preflopMCCFR \(preflop root\)20,000/); assert.match(stt, /1 \(final\)flopMCCFR \(postflop root, multiway\)20,000/);
    assert.ok((await page.$$('#sa65-stages tr')).length === 3);
    assert.match(await page.textContent('#sa65-convergence'), /range-fallback(PASS|FAIL)/);
    await shot(page, '08-linked-flop-stages', '#sa65-s-result');
    // the store with a result that passes the gate: the same decision with the persistent store (its preflop stage has the spec of the stored
    // preflop-rooted state above), saved and loaded (a store hit of a saved result), then the same decision again (store hit of both stages)
    await setRun(page, { store: 'persistent' });
    v = await runAndWait(page, '#sa65-run', /^done$/, 300000);
    assert.deepEqual(v.trainings.map((x) => x.how), ['store-hit', 'trained']); assert.equal(v.progress.dealsCompleted, 20000);
    passes(v.result, 'linked flop, persistent store'); assert.equal(v.strategySource.kind, 'native-calculation');
    await waitText(page, '#sa65-source', /^Strategy source: native calculation \(1 training in this job, 1 state\(s\) from the strategy store\)/);
    await page.click('#sa65-save'); await waitText(page, '#sa65-status', /Saved as res-/);
    const savedFlop = (await page.textContent('#sa65-status')).match(/res-[0-9a-f-]+/)[0];
    await page.click('#sa65-load-' + savedFlop); await waitText(page, '#sa65-status', /present and intact/);
    assert.match(await page.textContent('#sa65-verdict'), /^Shown: saved result res-/);
    assert.match(await page.textContent('#sa65-source'), /^Strategy source: store hit: a saved result whose 2 strategy-store state\(s\) are present and intact \(SHA-256 checked when loaded/);
    await shot(page, '16-store-saved-linked', '#sa65-s-store');
    v = await runAndWait(page, '#sa65-run', /^done$/);
    assert.deepEqual(v.trainings.map((x) => x.how), ['store-hit', 'store-hit']); assert.equal(v.progress.dealsCompleted, 0); assert.equal(v.strategySource.kind, 'store-hit');
    passes(v.result, 'linked flop, store hit');
    await waitText(page, '#sa65-source', /^Strategy source: store hit \(trained states reused from the strategy store; nothing trained now\)/);
    await shot(page, '12-strategy-source-store-hit', '#sa65-s-result');
    // budgets B and 2B of the linked flop analysis (every stage doubled): budget stability PASS or FAIL on recommended frequencies
    await page.selectOption('#sa65-cmp-a', 'run:' + runFlop);
    v = await runAndWait(page, '#sa65-run-2b', /^done$/, 300000); const runFlop2b = v.id; assert.equal(v.request.budgets.preflop, 40000); assert.equal(v.request.budgets.flop, 40000);
    passes(v.result, 'linked flop 40,000 deals per stage');
    measures.runs.push({ what: 'linked flop (first-in-CO action 8), 40,000 deals per stage, 5.36', engine: v.engine.engineId, ms: v.progress.elapsedMs, peakRssMiB: v.progress.peakRssMiB, threadsUsed: v.progress.threadsUsed, resultClass: v.result.resultClass, trainings: v.trainings.map((x) => x.how) });
    await page.selectOption('#sa65-cmp-a', 'run:' + runFlop); await page.selectOption('#sa65-cmp-b', 'run:' + runFlop2b);
    await page.click('#sa65-compare'); await waitText(page, '#sa65-status', /Compared: same decision/);
    assert.match(await page.textContent('#sa65-budget-stability'), /^Budget stability \(analysis\/quality\.cjs\): (PASS|FAIL) - largest change of an action frequency [\d.]+ % \(threshold 5\.00 %\); B 20,000 deals, 2B 40,000 deals; action frequency at B -> 2B: /);
    assert.match(await page.textContent('#sa65-differences'), /budgets \(deals per stage\): A \["preflop 20000","flop 20000"\], B \["preflop 40000","flop 40000"\]/);
    await shot(page, '17-compare-budgets-linked', '#sa65-s-compare');
    await setRun(page, { evSamples: 2000 });   // G-7: the later steps run with the EV samples they ran with before this change
    // ---- the heads-up river decision (design 7.1 / 7.2): the route follows the engine's capabilities, never a hard-coded build
    // 5.35 (no capabilities.huSolver): engine-feature-missing, nothing trained, no recommendation
    await choose(page, record('bb-vs-co-2.5'), 12);
    await setRun(page, { mode: 'linked-postflop', engine: 'eightmax-5.35-linux', huFallback: 'refuse' });
    v = await runAndWait(page, '#sa65-run', /^done$/); assert.equal(v.engine.engineId, 'eightmax-5.35-linux');
    assert.equal(v.result.errors[0].code, 'engine-feature-missing'); assert.deepEqual(v.trainings, []);
    assert.match(await page.textContent('#sa65-refusals'), /^engine-feature-missing: The \w+ is heads-up: it needs the DCFR solver \(capabilities\.huSolver\)/);
    assert.match(await page.textContent('#sa65-source'), /^Strategy source: no strategy \(unsupported\)/);
    assert.match(await page.textContent('#sa65-convergence'), /^Convergence checks: none applies - the result has no strategy\. Result class: unsupported \(R1/); assert.equal(await page.$('#sa65-actions'), null, 'no recommendation');
    await shot(page, '09-heads-up-refusal', '#sa65-s-result');
    // 5.36: by its --capabilities. Without huSolver: the same refusal. With huSolver: the DCFR route - a DCFR stage with its
    // exploitability within the solved bet-size tree, or a labelled refusal of that stage with its code (never engine-feature-missing)
    const hu36 = !!(caps.huSolver && Array.isArray(caps.huSolver.verbs) && caps.huSolver.verbs.includes('--hu-solve'));
    await setRun(page, { mode: 'quick', engine: 'eightmax-5.36-linux', memMiB: 2048, timeoutS: 600, huFallback: 'refuse' });
    v = await runAndWait(page, '#sa65-run', /^(done|failed)$/, 700000); assert.equal(v.engine.engineId, 'eightmax-5.36-linux');
    const huRec = { what: 'heads-up river decision (bb-vs-co-2.5 action 12), quick mode, memory 2048 MiB, 5.36', engine: v.engine.engineId, huSolver: hu36, state: v.state, ms: v.progress.elapsedMs,
      route: v.result ? v.result.route || null : null, code: v.result && v.result.errors && v.result.errors[0] ? v.result.errors[0].code : null, message: v.result && v.result.errors && v.result.errors[0] ? String(v.result.errors[0].message).slice(0, 300) : null, trainings: v.trainings.map((x) => x.how) };
    if (!hu36) {
      assert.equal(huRec.code, 'engine-feature-missing'); assert.deepEqual(v.trainings, []);
    } else {
      const stages = v.result.linked && Array.isArray(v.result.linked.stages) ? v.result.linked.stages : [];
      huRec.stages = stages.map((x) => [x.street, x.route, x.exploitabilityPct === undefined ? null : x.exploitabilityPct]);
      assert.notEqual(huRec.code, 'engine-feature-missing', 'an engine with huSolver is not refused for a missing feature');
      if (v.result.source && v.result.source.kind === 'native-calculation') {
        assert.equal(v.result.route, 'hu-dcfr'); assert.ok(stages.some((x) => x.route === 'hu-dcfr'), JSON.stringify(huRec.stages));
        assert.match(await page.textContent('#sa65-stages'), /DCFR \(heads-up postflop\)/); assert.ok(await page.$('#sa65-actions'));
      } else {
        assert.equal(v.result.source.kind, 'none'); assert.ok(typeof huRec.code === 'string' && huRec.code.length, 'a refusal has a code');
        const rt = await page.textContent('#sa65-refusals'); assert.ok(rt.startsWith(huRec.code + ': '), rt.slice(0, 200));
        assert.match(await page.textContent('#sa65-source'), /^Strategy source: no strategy/); assert.deepEqual(v.result.actions, [], 'no recommendation');
        // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md) G-8: was "#sa65-actions absent" for every
        // refusal. Under the enforced quality gate a refusal 'insufficiently-trained' keeps its trained figures as withheld detail and section 7.5
        // shows them only under the WITHHELD label (no recommendation): the table must be there and directly preceded by the WITHHELD line;
        // every other refusal still shows no table. (Not exercised while the heads-up 5.36 run ends with solver-timeout.)
        if (huRec.code === 'insufficiently-trained') assert.ok(await page.$('#sa65-actions'), 'an insufficiently trained refusal shows its withheld figures (labelled WITHHELD)');
        if (huRec.code === 'insufficiently-trained') assert.equal(await page.$eval('#sa65-actions', (t) => (t.previousElementSibling ? t.previousElementSibling.textContent : null)), 'WITHHELD: the quality checks failed; these figures are shown for inspection only and are no recommendation.');
        else assert.equal(await page.$('#sa65-actions'), null, 'no recommendation');
      }
    }
    measures.runs.push(huRec);
    await shot(page, '14-heads-up-536', '#sa65-s-result');
    // ---- cancel a run during its training (chunks of 10,000 of 200,000 deals)
    await choose(page, rec25, 7);
    await setRun(page, { mode: 'preflop-rooted', engine: '', budgets: { preflop: 200000 }, memMiB: 1024, chunkDeals: 10000, store: 'scratch' });
    await page.click('#sa65-run');
    await page.waitForFunction(() => { const v = window.solverAnalysisPanel65.state.view; return v && v.progress && v.progress.dealsCompleted >= 10000; }, null, { timeout: 60000 });
    await page.click('#sa65-cancel'); await waitRunState(page, /^cancelled$/);
    v = await viewOf(page); assert.equal(v.state, 'cancelled'); assert.ok(v.progress.dealsCompleted < 200000); assert.deepEqual(v.pausedRuns, []);
    assert.deepEqual(fs.readdirSync(path.join(w.work, 'm65-jobs')).filter((x) => x.startsWith('run-')), [], 'the cancelled job left no files');
    // ---- select and roll back (refused while a run is active: the buttons are disabled; the service answers 409)
    await page.selectOption('#sa65-engine-choice', 'eightmax-5.35-linux'); await page.click('#sa65-engine-select');
    await waitText(page, '#sa65-active', /^Active engine: eightmax-5\.35-linux .* - selected/);
    await shot(page, '10-engine-selected', '#sa65-s-engines');
    await page.click('#sa65-engine-rollback'); await waitText(page, '#sa65-active', /^Active engine: eightmax-5\.36-linux .* - selected/);
    assert.match(await page.textContent('#sa65-status'), /^Rolled back to eightmax-5\.36-linux \(previous eightmax-5\.35-linux\)/);
    // one engine run at a time: while a run is active the 6.4 path and engine changes are refused
    await setRun(page, { budgets: { preflop: 200000 } }); await page.click('#sa65-run');
    await page.waitForFunction(() => { const v = window.solverAnalysisPanel65.state.view; return v && v.state === 'running' && v.progress.run; }, null, { timeout: 60000 });
    assert.equal(await page.isDisabled('#sa65-engine-select'), true);
    assert.equal((await call('engines/select', 'POST', { engineId: 'eightmax-5.35-linux' })).status, 409);
    assert.equal((await call('analyze', 'POST', { record: rec25, actionIndex: 7, request: { source: 'native', limits: { deals: 20000, threads: 1 } } })).body.code, 'busy');
    assert.equal((await call('runs', 'POST', { record: rec25, actionIndex: 7 })).body.code, 'busy');
    await page.click('#sa65-cancel'); await waitRunState(page, /^cancelled$/);
    // nothing but the service was asked; no error in the page; the 6.4 sections still work (connection, decision node)
    assert.deepEqual(s.requests.filter((u) => /^https?:/.test(u)).map((u) => new URL(u)).filter((x) => !(x.host === '127.0.0.1:' + st.port && (x.pathname === '/' || x.pathname === '/favicon.ico' || x.pathname.startsWith('/api/analysis/')))), []);
    assert.deepEqual(s.errors, []);
    assert.match(await page.textContent('#sa-solver'), /Identity verificationverified: program SHA-256 and --build-id match engine eightmax-5\.36-linux \(trusted, EightMax 5\.36\)/, 'the 6.4 section names the 6.5 engine in effect');
    assert.equal(await page.getAttribute('#sa-connection', 'data-state'), 'service-connected'); assert.match(await page.textContent('#sa-node'), /Preflop: BB \(seat 2\) with 5d 5h to act/);
    await shot(page, '11-panel-6.4-sections', '#sa-panel');
    // a result imported from a file (6.4 section 6) shown in section 7: strategy source imported
    await page.evaluate(() => { document.getElementById('sa-status').textContent = ''; });
    await page.setInputFiles('#sa-result-file', path.join(FI, 'workbench-result.json')); await waitText(page, '#sa-status', /Imported workbench-result\.json/);
    await page.click('#sa65-store-refresh'); await page.waitForTimeout(300);
    const entryVal = await page.$$eval('#sa65-cmp-a option', (o) => o.find((x) => x.value.startsWith('entry:')).value);
    await page.selectOption('#sa65-cmp-a', entryVal); await page.click('#sa65-show-a');
    await waitText(page, '#sa65-source', /^Strategy source: imported/);
    assert.match(await page.textContent('#sa65-verdict'), /session result #\d+ \(file workbench-result\.json\).*structure-verified/);
    await shot(page, '13-strategy-source-imported', '#sa65-s-result');
    measures.shots = shots;
    if (SHOTS) fs.writeFileSync(path.join(SHOTS, 'ui-run-0370m65.json'), JSON.stringify({ format: 'eightmax-workbench-ui-evidence', version: 1, viewport: VIEW, deviceScaleFactor: DSF, physical: { width: VIEW.width * DSF, height: VIEW.height * DSF },
      threads: 1, memMiBMax: 2048, measures, note: 'Measured by tests/solver-analysis-ui-0370m65.test.cjs on Linux; timings depend on the shared machine.' }, null, 1) + '\n');
  } finally { await s.browser.close(); await svc.stop(); w.done(); rm(dir); }
});
